/**
 * Покупки в приложении через RevenueCat: цены и оплата — App Store и Google Play. Нет ключа платформы (config.ts) или магазин
 * не ответил — покупок просто нет, игра работает. «Без рекламы» решает право no_ads из ответа, а не отметка в сохранении.
 */

import type { CustomerInfo, PurchasesStoreProduct } from '@revenuecat/purchases-capacitor';
import { Account } from '../cloud/account';
import { GOODS } from '../core/goods';
import { isNative, platform } from '../platform';
import { NO_ADS, REVENUECAT, productId, type Os } from './config';
import { Store, setStoreProvider, type Owned, type StoreProvider } from './store';

type Sdk = typeof import('@revenuecat/purchases-capacitor');
type Info = Pick<CustomerInfo, 'entitlements' | 'nonSubscriptionTransactions'>;

const RETRY = 60_000;

/** Google Play добавляет к товару вариант: «….noads:base». */
const goodFrom = (product: string): string | null => GOODS.find((g) => productId(g.id) === product.split(':')[0])?.id ?? null;

export const ownedFrom = (info: Info): Owned => ({
  noAds: !!info.entitlements.active[NO_ADS],
  list: info.nonSubscriptionTransactions.flatMap((x) => {
    const id = goodFrom(x.productIdentifier);
    return id ? [{ id, tx: x.transactionIdentifier }] : [];
  }),
});

export function revenueCat(m: Sdk): StoreProvider & { refresh(): Promise<void> } {
  let list: PurchasesStoreProduct[] = [];
  const find = (id: string): PurchasesStoreProduct | undefined => list.find((p) => goodFrom(p.identifier) === id);
  return {
    async refresh() {
      list = (await m.Purchases.getProducts({ productIdentifiers: GOODS.map((g) => productId(g.id)), type: m.PRODUCT_CATEGORY.NON_SUBSCRIPTION })).products;
    },
    sells: (id) => !!find(id),
    price: (id) => find(id)?.priceString ?? null,
    async buy(id) {
      const product = find(id);
      if (!product) return { ok: false, reason: 'failed' };
      try {
        const r = await m.Purchases.purchaseStoreProduct({ product });
        const owned = ownedFrom(r.customerInfo);
        const tx = r.transaction?.transactionIdentifier;
        // Список операций у RevenueCat иногда отстаёт на секунду, а номер этой уже известен.
        if (tx && !owned.list.some((x) => x.tx === tx)) owned.list.push({ id, tx });
        return { ok: true, owned };
      } catch (e) {
        const err = e as { code?: string; userCancelled?: boolean | null };
        if (err.code === m.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { ok: false, reason: 'pending' };
        return { ok: false, reason: err.userCancelled || err.code === m.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR ? 'cancelled' : 'failed' };
      }
    },
    restore: async () => ownedFrom((await m.Purchases.restorePurchases()).customerInfo),
  };
}

/** Покупки числятся за аккаунтом игры: вошёл на другом телефоне — они уже там. */
function follow(m: Sdk): void {
  let last: string | null = null;
  const sync = async (): Promise<void> => {
    const id = Account.user?.id ?? null;
    if (id === last) return;
    const was = last;
    last = id;
    try {
      if (id) Store.owned(ownedFrom((await m.Purchases.logIn({ appUserID: id })).customerInfo));
      // Гость при запуске остаётся как есть: выходим, только если игрок вышел сам.
      else if (!(await m.Purchases.isAnonymous()).isAnonymous) Store.owned(ownedFrom((await m.Purchases.logOut()).customerInfo));
    } catch {
      // Не вышло — повторим при следующем событии аккаунта.
      last = was;
    }
  };
  Account.on((e) => e.type === 'changed' && void sync());
  void sync();
}

/** Звать после загрузки мира и Account.init(). */
export async function startStore(): Promise<void> {
  const apiKey = isNative() ? REVENUECAT[platform() as Os] : undefined;
  if (!apiKey) return;
  try {
    const m = await import('@revenuecat/purchases-capacitor');
    await m.Purchases.configure({ apiKey });
    await m.Purchases.addCustomerInfoUpdateListener((info) => Store.owned(ownedFrom(info)));
    void m.Purchases.getCustomerInfo().then((r) => Store.owned(ownedFrom(r.customerInfo))).catch(() => undefined);
    follow(m);
    const p = revenueCat(m);
    setStoreProvider(p);
    // Товаров нет: нет сети или они ещё не заведены. Лавка скрыта, спрашиваем снова.
    const ask = async (): Promise<void> => {
      await p.refresh().catch(() => undefined);
      if (Store.available()) Store.owned(ownedFrom((await m.Purchases.getCustomerInfo()).customerInfo));
      else setTimeout(() => void ask(), RETRY);
    };
    await ask();
  } catch {
    // Магазин не запустился — игра без покупок.
  }
}

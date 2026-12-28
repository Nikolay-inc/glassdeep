/**
 * Покупки. Игра знает только Store, продаёт «поставщик» — RevenueCat в приложении (revenuecat.ts). В браузере и без ответа
 * магазина ничего платного игрок не видит. В разработке ?store=fake — заглушка: покупка сразу подтверждена, денег не берёт.
 *
 * Выдаёт всё мир (World.buy) по номеру операции. Магазин помнит все операции игрока, поэтому оплаченное не теряется: если
 * приложение закрыли во время оплаты, её подтвердили позже или мир начали заново, выдаём при следующем ответе магазина.
 */

import { GOODS, goodOf } from '../core/goods';
import type { Loot } from '../core/rewards';
import { track } from '../stats';
import { productId } from './config';
import { keep, purse } from './purse';

/** pending — оплату подтвердят позже: наличные или разрешение родителей. */
export type Fail = 'cancelled' | 'pending' | 'failed';
export interface Tx {
  /** Товар из GOODS. */
  id: string;
  tx: string;
}
export interface Owned {
  noAds: boolean;
  list: Tx[];
}

export interface StoreProvider {
  sells(id: string): boolean;
  /** Цена в валюте игрока. null — магазин её ещё не прислал. */
  price(id: string): string | null;
  buy(id: string): Promise<{ ok: true; owned: Owned } | { ok: false; reason: Fail }>;
  restore(): Promise<Owned>;
}

/** Кому выдавать: мир текущей игры. */
export interface Buyer {
  buy(good: number, tx: string): Loot | null;
  readonly paid: readonly (readonly [number, string])[];
}

let buyer: Buyer | null = null;
let provider: StoreProvider | null = null;
export const setStoreProvider = (p: StoreProvider | null): void => void (provider = p);

const changed = new Set<() => void>();
const gave = new Set<(loot: Loot) => void>();

export const Store = {
  busy: false,

  /** Мир, которому выдавать, и что сделать, когда покупка пришла. */
  open(b: Buyer, given: (loot: Loot) => void): void {
    buyer = b;
    gave.clear();
    gave.add(given);
  },

  /** Магазин ответил, и в нём что-то есть. */
  available: (): boolean => GOODS.some((g) => Store.sells(g.id)),

  /** Продаётся ли сейчас. Разовое второй раз не предлагаем. «Без рекламы» не нужна тому, у кого рекламы уже нет. */
  sells(id: string): boolean {
    const n = goodOf(id);
    const g = GOODS[n];
    if (!g || !provider?.sells(id)) return false;
    if (g.once && buyer?.paid.some(([k]) => k === n)) return false;
    return !(id === 'noads' && purse().noAds);
  },

  price: (id: string): string => provider?.price(id) ?? `$${GOODS[goodOf(id)].usd}`,

  onChange: (f: () => void): void => void changed.add(f),

  /** Ответ магазина: права и все операции игрока. Чего мир ещё не выдал — выдаёт. Возвращает, сколько выдано. */
  owned({ noAds, list }: Owned): number {
    if (purse().noAds !== noAds) keep({ ...purse(), noAds });
    let n = 0;
    for (const { id, tx } of list) {
      const loot = buyer?.buy(goodOf(id), tx);
      if (!loot) continue;
      n++;
      track('buy_done', { good: id });
      for (const f of gave) f(loot);
    }
    for (const f of changed) f();
    return n;
  },

  async buy(id: string): Promise<{ ok: true } | { ok: false; reason: Fail }> {
    if (!provider || Store.busy) return { ok: false, reason: 'cancelled' };
    Store.busy = true;
    track('buy_start', { good: id });
    try {
      const r = await provider.buy(id);
      if (!r.ok) {
        track('buy_fail', { good: id, reason: r.reason });
        return r;
      }
      Store.owned(r.owned);
      return { ok: true };
    } catch {
      track('buy_fail', { good: id, reason: 'failed' });
      return { ok: false, reason: 'failed' };
    } finally {
      Store.busy = false;
    }
  },

  /** Вернуть покупки. null — магазин не ответил. */
  async restore(): Promise<{ given: number; noAds: boolean } | null> {
    if (!provider) return null;
    try {
      const o = await provider.restore();
      return { given: Store.owned(o), noAds: o.noAds };
    } catch {
      return null;
    }
  },
};

/** Заглушка для разработки. Операции помнит, как настоящий магазин. */
export function fakeStore(): StoreProvider {
  const list: Tx[] = [];
  const owned = (): Owned => ({ noAds: list.some(({ id }) => GOODS[goodOf(id)].noAds), list: [...list] });
  return {
    sells: () => true,
    price: () => null,
    buy: async (id) => (list.push({ id, tx: `fake-${Date.now()}-${list.length}` }), { ok: true, owned: owned() }),
    restore: async () => owned(),
  };
}
if (import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('store') === 'fake') setStoreProvider(fakeStore());

export { productId };

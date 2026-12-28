import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { GOODS, goodOf } from '../src/core/goods';
import { World, replay } from '../src/core/world';
import { keeps } from '../src/core/town';
import { Ads, setAdProvider } from '../src/money/ads';
import { TEST, units } from '../src/money/config';
import { needsConsent, personal, statsAllowed } from '../src/money/consent';
import { Store, fakeStore, setStoreProvider, type StoreProvider } from '../src/money/store';
import { ownedFrom } from '../src/money/revenuecat';
import { purse } from '../src/money/purse';
import { RULES, due, left, parsePurse, watched } from '../src/money/rules';

const at = (n: number): World => World.at(n);

describe('ролики по кнопке в мире', () => {
  it('чинят кирку только на своём участке и попадают в запись', () => {
    const w = new World();
    w.record = [];
    expect(w.mend()).toBe(false);
    const d = w.here.plan.deposits[0];
    w.dig(d.cx, d.cy + 30, d.cx + 40, d.cy + 30);
    expect(w.here.pickLeft).toBeLessThan(1);
    expect(w.mend()).toBe(true);
    expect(w.here.pickLeft).toBe(1);
    expect(replay(w.record, w.step).hash()).toBe(w.hash());
  });

  it('удваивают слитки один раз и только до следующей плавки', () => {
    const w = new World();
    w.here.fillAndMelt();
    while (w.current < 1) w.tick();
    const before = { ...w.stock };
    const got = w.twice();
    expect(got.length).toBeGreaterThan(0);
    for (const { of, n } of got) expect(w.stock[of]).toBe(before[of]! + n);
    expect(w.twice()).toEqual([]);
  });

  it('наполняют кассы домов', () => {
    const w = at(4);
    w.stock = { quartz: 40 };
    expect(w.rush()).toBe(false);
    w.record = [];
    w.build(0);
    expect(w.slack).toBe(8);
    expect(w.rush()).toBe(true);
    expect(w.till(0)).toMatchObject({ full: 1, coins: (keeps(w.built) * 2) / 3600 });
    expect(w.slack).toBe(0);
    expect(w.rush()).toBe(false);
  });
});

describe('правила рекламы', () => {
  const MIN = 60_000;
  const now = 1e12;

  it('между участками — после десятого и не чаще раза в четыре минуты', () => {
    const p = parsePurse(null);
    const opened = now - 60 * MIN;
    expect(due(p, 9, now, opened)).toBe(false);
    expect(due(p, 10, now, opened)).toBe(true);
    expect(due({ ...p, inter: now - 3.9 * MIN }, 20, now, opened)).toBe(false);
    expect(due({ ...p, inter: now - 4 * MIN }, 20, now, opened)).toBe(true);
    expect(due({ ...p, video: now - MIN }, 20, now, opened)).toBe(false);
    expect(due(p, 20, now, now - 2 * MIN)).toBe(false);
    expect(due({ ...p, noAds: true }, 20, now, opened)).toBe(false);
  });

  it('роликов в день не больше положенного, назавтра счёт с нуля', () => {
    let p = parsePurse('{"seen":{"mend":"x"}}');
    for (let i = RULES.daily.mend; i > 0; i--) {
      expect(left(p, 'mend', 5)).toBe(i);
      p = watched(p, 'mend', 5, now);
    }
    expect(left(p, 'mend', 5)).toBe(0);
    expect(left(p, 'twice', 5)).toBe(RULES.daily.twice);
    expect(left(p, 'mend', 6)).toBe(RULES.daily.mend);
    expect(parsePurse('мусор')).toEqual(parsePurse(null));
  });

  it('без поставщика кнопок нет, недосмотренный ролик награды не даёт', async () => {
    expect(Ads.ready('mend')).toBe(false);
    const shown: boolean[] = [];
    Ads.onShow((on) => shown.push(on));
    const showVideo = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('нет показа')).mockResolvedValue(true);
    setAdProvider({ videoLoaded: () => true, showVideo, interLoaded: () => false, showInter: async () => true });
    const before = left(parsePurse(null), 'mend', 0);
    expect(await Ads.video('mend')).toBe(false);
    expect(await Ads.video('mend')).toBe(false);
    expect(await Ads.video('mend')).toBe(true);
    expect(shown).toEqual([true, false, true, false, true, false]);
    for (let i = 1; i < before; i++) await Ads.video('mend');
    expect(Ads.ready('mend')).toBe(false);
    expect(await Ads.deeper(30)).toBe(false);
    setAdProvider(null);
  });

  it('SDK промолчал — касание отпускает игру', async () => {
    setAdProvider({ videoLoaded: () => true, showVideo: () => new Promise(() => undefined), interLoaded: () => false, showInter: async () => true });
    const wait = Ads.video('twice');
    Ads.touched();
    expect(Ads.busy).toBe(true);
    Ads.touched(Date.now() + 6000);
    expect(await wait).toBe(false);
    expect(Ads.busy).toBe(false);
    setAdProvider(null);
  });
});

describe('согласие', () => {
  it('спрашивают в Евросоюзе и там, где пояс неизвестен', () => {
    expect(['Europe/Berlin', 'Atlantic/Madeira', 'Etc/UTC', undefined].map(needsConsent)).toEqual([true, true, true, true]);
    expect(['Europe/Kyiv', 'Europe/Moscow', 'America/New_York'].map(needsConsent)).toEqual([false, false, false]);
  });

  it('статистика — только с целями 1 и 8', () => {
    expect(statsAllowed({ purposeConsents: '', gdprApplies: 0 })).toBe(true);
    expect(statsAllowed({ purposeConsents: '1000000100', gdprApplies: 1 })).toBe(true);
    expect(statsAllowed({ purposeConsents: '1000000000', gdprApplies: 1 })).toBe(false);
    expect(statsAllowed({ purposeConsents: '', gdprApplies: -1 })).toBeNull();
  });

  it('после отказа в форме iPhone про отслеживание не спрашивает', () => {
    expect(personal({ purposeConsents: '', gdprApplies: 0 })).toBe(true);
    expect(personal({ purposeConsents: '1111111111', gdprApplies: 1 })).toBe(true);
    expect(personal({ purposeConsents: '0000000000', gdprApplies: 1 })).toBe(false);
  });
});

it('ID приложений AdMob в нативных проектах те же, что в коде', () => {
  expect(readFileSync('ios/App/App/Info.plist', 'utf8')).toContain(units('ios').app);
  expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).toContain(units('android').app);
  expect(units('ios')).toEqual(TEST.ios);
});

describe('покупки', () => {
  const N = goodOf;

  it('одна операция выдаётся один раз, переживает сохранение и попадает в запись', () => {
    const w = new World();
    w.record = [];
    expect(w.buy(N('starter'), 'a')).toEqual(GOODS[0].loot);
    expect(w.buy(N('starter'), 'a')).toBeNull();
    expect(w.buy(N('coins_s'), 'b')).toEqual({ coins: 250 });
    expect(w.buy(99, 'c')).toBeNull();
    expect(w.buy(N('coins_s'), '')).toBeNull();
    expect([w.coins, w.tools]).toEqual([750, { prop: 1, charge: 1, pick: 1 }]);
    expect(replay(w.record, w.step).hash()).toBe(w.hash());
    const again = World.load(JSON.parse(JSON.stringify(w.save())));
    expect(again.buy(N('coins_s'), 'b')).toBeNull();
    expect(again.hash()).toBe(w.hash());
  });

  it('товаров шесть, порядок их номеров не меняется', () => {
    expect(GOODS.map((g) => g.id)).toEqual(['starter', 'noads', 'coins_s', 'coins_m', 'coins_l', 'tools']);
  });

  it('разовое второй раз не предлагают, «Без рекламы» — только тем, у кого она есть', async () => {
    const w = new World();
    const came: unknown[] = [];
    Store.open(w, (loot) => came.push(loot));
    expect(Store.available()).toBe(false);
    setStoreProvider(fakeStore());
    expect(GOODS.every((g) => Store.sells(g.id))).toBe(true);
    expect(await Store.buy('starter')).toEqual({ ok: true });
    expect(came).toEqual([GOODS[0].loot]);
    expect([purse().noAds, Store.sells('starter'), Store.sells('noads'), Store.sells('tools')]).toEqual([true, false, false, true]);
    await Store.buy('tools');
    await Store.buy('tools');
    expect(w.tools).toEqual({ prop: 5, charge: 5, pick: 5 });
    // Мир начали заново: магазин помнит оплаченное, и оно возвращается.
    const fresh = new World();
    Store.open(fresh, () => undefined);
    expect(await Store.restore()).toEqual({ given: 3, noAds: true });
    expect(await Store.restore()).toEqual({ given: 0, noAds: true });
    expect([fresh.coins, fresh.tools]).toEqual([w.coins, w.tools]);
    setStoreProvider(null);
    expect(await Store.restore()).toBeNull();
  });

  it('отказ и ошибка ничего не выдают, отложенная оплата приходит позже', async () => {
    const w = new World();
    Store.open(w, () => undefined);
    const buy = vi.fn<StoreProvider['buy']>().mockResolvedValueOnce({ ok: false, reason: 'cancelled' }).mockResolvedValueOnce({ ok: false, reason: 'pending' }).mockRejectedValueOnce(new Error('сеть'));
    setStoreProvider({ sells: () => true, price: () => '3,99 €', buy, restore: async () => ({ noAds: false, list: [] }) });
    expect(Store.price('starter')).toBe('3,99 €');
    expect(await Store.buy('coins_m')).toEqual({ ok: false, reason: 'cancelled' });
    expect(await Store.buy('coins_m')).toEqual({ ok: false, reason: 'pending' });
    expect(await Store.buy('coins_m')).toEqual({ ok: false, reason: 'failed' });
    expect(w.coins).toBe(0);
    expect(Store.owned({ noAds: false, list: [{ id: 'coins_m', tx: 'late' }] })).toBe(1);
    expect(w.coins).toBe(900);
    setStoreProvider(null);
  });

  it('ответ RevenueCat разбирается, чужие товары пропускаются', () => {
    const info = {
      entitlements: { active: { no_ads: {} } },
      nonSubscriptionTransactions: [
        { productIdentifier: 'com.severgames.glassdeep.noads:base', transactionIdentifier: 't1' },
        { productIdentifier: 'com.severgames.other.coins', transactionIdentifier: 't2' },
      ],
    };
    expect(ownedFrom(info as unknown as Parameters<typeof ownedFrom>[0])).toEqual({ noAds: true, list: [{ id: 'noads', tx: 't1' }] });
  });
});

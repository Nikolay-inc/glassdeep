/** Что внутри покупок за деньги. Цены здесь примерные: настоящие, в валюте игрока, присылает магазин. */

import type { Loot } from './rewards';

export interface Good {
  id: string;
  /** Цена в долларах, пока магазин не ответил. */
  usd: number;
  loot: Loot;
  /** Покупается один раз. */
  once?: boolean;
  /** Убирает рекламу между участками. */
  noAds?: boolean;
}

/** Порядок — это номер товара в записи ввода и в сохранении, поэтому новые только в конец. */
export const GOODS: readonly Good[] = [
  { id: 'starter', usd: 3.99, once: true, noAds: true, loot: { coins: 500, tools: { prop: 1, charge: 1, pick: 1 } } },
  { id: 'noads', usd: 4.99, once: true, noAds: true, loot: {} },
  { id: 'coins_s', usd: 0.99, loot: { coins: 250 } },
  { id: 'coins_m', usd: 2.99, loot: { coins: 900 } },
  { id: 'coins_l', usd: 6.99, loot: { coins: 2500 } },
  { id: 'tools', usd: 1.99, loot: { tools: { prop: 2, charge: 2, pick: 2 } } },
];
export const goodOf = (id: string): number => GOODS.findIndex((g) => g.id === id);

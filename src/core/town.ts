/** Город: что можно построить, с какого участка и за сколько слитков. Порядок — порядок стройки. */

import type { Material } from './materials';

/** Сколько слитков какого металла. Стекло плавят из песка, поэтому оно значится как quartz. */
export type Price = Partial<Record<Material, number>>;

export interface Building {
  /** Имя картинки без b_. */
  id: string;
  name: string;
  /** Участок, считая с единицы, на котором постройка открывается. */
  from: number;
  price: Price;
}

export const BUILDINGS: readonly Building[] = [
  { id: 'house', name: 'Дом шахтёра', from: 2, price: { quartz: 4 } },
  { id: 'canteen', name: 'Столовая', from: 5, price: { quartz: 10 } },
  { id: 'workshop', name: 'Мастерская', from: 9, price: { quartz: 18 } },
  { id: 'store', name: 'Лавка', from: 14, price: { quartz: 28 } },
  { id: 'station', name: 'Вокзал', from: 18, price: { quartz: 26 } },
  { id: 'forge', name: 'Кузница', from: 23, price: { iron: 14 } },
  { id: 'watertower', name: 'Водонапорная башня', from: 28, price: { quartz: 14, iron: 22 } },
  { id: 'bank', name: 'Банк', from: 33, price: { quartz: 16, iron: 24 } },
  { id: 'school', name: 'Школа', from: 39, price: { quartz: 14, copper: 10 } },
  { id: 'museum', name: 'Музей', from: 44, price: { iron: 22, copper: 20 } },
  { id: 'power', name: 'Электростанция', from: 49, price: { iron: 16, copper: 20 } },
  { id: 'headframe', name: 'Большой копёр', from: 54, price: { iron: 12, copper: 22 } },
];

const place = (id: string): number => BUILDINGS.findIndex((b) => b.id === id);
/** Кузница делает кирку на десятую часть прочнее. */
export const FORGE = place('forge');

/** built — стоит, closed — ещё не открылась, poor — не хватает слитков, ready — можно строить. */
export type Lot = 'built' | 'closed' | 'poor' | 'ready';

export const affords = (stock: Price, price: Price): boolean => Object.entries(price).every(([of, n]) => (stock[of as Material] ?? 0) >= n);

/** Монеты в час у домов, которые их приносят. */
export const INCOME: Readonly<Record<number, number>> = { [place('house')]: 2, [place('canteen')]: 3, [place('store')]: 4 };
/** Сколько часов дом копит монеты, пока их не забрали. С банком дольше. */
const KEEP = 4;
const KEEP_BANK = 8;
const BANK = place('bank');

/** Сколько секунд идут в дело: дальше касса дома полна. */
export const keeps = (built: readonly number[]): number => (built.includes(BANK) ? KEEP_BANK : KEEP) * 3600;

/** Заказ поезда: сколько слитков шахта должна выдать, сколько уже выдала и сколько монет за это заплатят. */
export interface Order {
  of: Material;
  need: number;
  got: number;
  pay: number;
}

/** Место под заказ: сам заказ или время, когда придёт следующий поезд. */
export type Berth = { order: Order } | { until: number };

/** Второй заказ даёт водонапорная башня: паровозу нужна вода. */
export const BERTHS = [place('station'), place('watertower')] as const;
/** Через сколько секунд после отправки приходит следующий поезд. */
export const NEXT_TRAIN = 1200;
/** На сколько участков вперёд смотрит заказ на каждом месте. */
const AHEAD = [2, 4] as const;
/** Монет за слиток. */
const PAY: Price = { quartz: 4, iron: 5, copper: 7, gold: 10 };

/**
 * Заказ составлен из того, что даст шахта на ближайших участках, поэтому выполнить его можно всегда,
 * даже если плавки вышли грязными. gains — слитки участков впереди, n — какой это заказ по счёту.
 */
export function orderFor(berth: number, gains: readonly { of: Material; n: number }[][], n: number, taken?: Material): Order | null {
  const near = new Map<Material, number>();
  for (const g of gains.slice(0, AHEAD[berth])) for (const { of, n: k } of g) near.set(of, (near.get(of) ?? 0) + k);
  const free = [...near].filter(([of]) => of !== taken);
  const list = free.length ? free : [...near];
  if (!list.length) return null;
  const [of, sum] = list[n % list.length];
  const need = Math.max(2, Math.floor((sum * 3) / 4));
  return { of, need, got: 0, pay: need * (PAY[of] ?? 5) };
}

export const WORKSHOP = place('workshop');
export const MUSEUM = place('museum');
/** Монеты за полный набор находок. */
export const SET_PRIZE = 100;

/** Инструменты за монеты. from — с какого участка их продают. */
export const TOOLS = {
  prop: { name: 'Крепь', from: 9, price: 80 },
  charge: { name: 'Динамит', from: 19, price: 120 },
  pick: { name: 'Крепкая кирка', from: 12, price: 100 },
} as const;

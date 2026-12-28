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
  { id: 'house', name: 'Дом шахтёра', from: 2, price: { quartz: 6 } },
  { id: 'canteen', name: 'Столовая', from: 5, price: { quartz: 14 } },
  { id: 'workshop', name: 'Мастерская', from: 9, price: { quartz: 22 } },
  { id: 'store', name: 'Лавка', from: 14, price: { quartz: 30 } },
  { id: 'station', name: 'Вокзал', from: 18, price: { quartz: 30 } },
  { id: 'forge', name: 'Кузница', from: 23, price: { iron: 14 } },
  { id: 'watertower', name: 'Водонапорная башня', from: 28, price: { quartz: 10, iron: 22 } },
  { id: 'bank', name: 'Банк', from: 33, price: { quartz: 16, iron: 28 } },
  { id: 'school', name: 'Школа', from: 39, price: { quartz: 14, copper: 12 } },
  { id: 'museum', name: 'Музей', from: 44, price: { iron: 20, copper: 22 } },
  { id: 'power', name: 'Электростанция', from: 49, price: { iron: 30, copper: 28 } },
  { id: 'headframe', name: 'Большой копёр', from: 54, price: { iron: 14, copper: 22 } },
];

const place = (id: string): number => BUILDINGS.findIndex((b) => b.id === id);
/** Кузница делает кирку на десятую часть прочнее. */
export const FORGE = place('forge');

/** built — стоит, closed — ещё не открылась, poor — не хватает слитков, ready — можно строить. */
export type Lot = 'built' | 'closed' | 'poor' | 'ready';

export const affords = (stock: Price, price: Price): boolean => Object.entries(price).every(([of, n]) => (stock[of as Material] ?? 0) >= n);

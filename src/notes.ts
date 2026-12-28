/** Напоминания: что и когда. Не чаще одного в день и только днём. Ставит их notify.ts, здесь только расчёт. */

import { BOARD_FROM } from './core/rewards';
import { INCOME, keeps } from './core/town';
import type { World } from './core/world';
import { today } from './storage';

export type NoteKind = 'till' | 'train' | 'gift';
export interface Note {
  kind: NoteKind;
  /** Когда показать, мс. */
  at: number;
}

const [MORNING, EVENING] = [10, 20];
/** Раньше этого игрок и сам ещё помнит. */
const SOON = 45 * 60_000;
export const MOST = 3;

const hour = (at: number, h: number, days = 0): number => {
  const d = new Date(at);
  d.setDate(d.getDate() + days);
  return d.setHours(h, 0, 0, 0);
};

/** Ночное напоминание переносится на утро. */
const daytime = (at: number): number => {
  const h = new Date(at).getHours();
  return h < MORNING ? hour(at, MORNING) : h >= EVENING ? hour(at, MORNING, 1) : at;
};

/** last — день, когда уже напоминали. */
export function planNotes(w: World, now: number, last = 0): Note[] {
  const out: Note[] = [];
  const put = (kind: NoteKind, at: number): void => {
    const t = daytime(at);
    const day = today(t);
    if (t >= now + SOON && day > last && !out.some((n) => today(n.at) === day)) out.push({ kind, at: t });
  };
  const houses = w.built.filter((i) => INCOME[i]);
  // Кассы наполняются вразнобой, зовём к последней.
  if (houses.length) put('till', now + Math.max(...houses.map((i) => (1 - w.till(i).full) * keeps(w.built))) * 1000);
  const trains = w.berths.flatMap((b) => ('until' in b && b.until > w.clock ? [now + (b.until - w.clock) * 1000] : []));
  if (trains.length) put('train', Math.max(...trains));
  if (w.current + 1 >= BOARD_FROM) for (let d = 1; d <= MOST; d++) put('gift', hour(now, 12, d));
  return out.sort((a, b) => a.at - b.at).slice(0, MOST);
}

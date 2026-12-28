/** Находка на экране: блестит в породе от фонаря, показывается, когда её очистили, и улетает в клеть. */

import { FIND, ROWS, type MineSection } from '../../core/mine';
import type { Lamp, Thing } from './renderer';

type Tint = NonNullable<Thing['tint']>;

/** Размер картинки в клетках. Берётся у картинок, когда они загрузятся. */
export type Size = (name: string) => readonly [number, number];
/** Время полёта, секунды: вещь поднялась к игроку, долетела до клети. */
const RISE = 0.75;
export const FLIGHT = 1.6;
const GOLD: Tint = [2.6, 2.1, 1.3, 1];

/** Четырёхлучевая искра: два вытянутых пятна крест-накрест и середина. */
function spark(x: number, y: number, k: number, out: Thing[]): void {
  const put = (w: number, h: number, a: number): void => void out.push({ name: 'dot', x: x - w / 2, y: y - h / 2, w, h, self: 1, tint: [GOLD[0], GOLD[1], GOLD[2], a] });
  put(18 * k, 1.7, k);
  put(1.7, 18 * k, k);
  put(7 * k, 7 * k, 0.8 * k);
}

/** Ещё не откопанная находка. lamp — фонарь игрока и его сила. */
export function hidden(s: MineSection, lamp: { x: number; y: number; power: number }, time: number, size: Size, out: Thing[]): void {
  const f = s.plan.find;
  if (!f || s.found || s.phase === 'fall') return;
  const [x, y] = [f.cx + 0.5, s.index * ROWS + f.cy + 0.5];
  const [w, h] = size(f.of);
  // Лежит за породой: видно ровно столько, сколько расчистили.
  if (s.bared > 0) out.push({ name: f.of, x: x - w / 2, y: y - h / 2, w, h, behind: true, relief: 0.8, tint: [2, 1.8, 1.6, 1] });
  const far = (lamp.x - x) ** 2 + (lamp.y - y) ** 2;
  const lit = lamp.power * Math.exp(-far / (2 * 40 * 40));
  // Блики вспыхивают по очереди в разных местах: так блестят грани, а не лампочка.
  for (let i = 0; i < 3; i++) {
    const beat = Math.max(0, Math.sin(time * 2.3 + i * 2.1)) ** 8 * lit;
    if (beat > 0.04) spark(x + Math.sin(i * 2.4 + f.cx) * FIND * 0.8, y + Math.cos(i * 2.4 + f.cy) * FIND * 0.7, Math.min(1, beat * 1.3), out);
  }
}

export interface Flying {
  name: string;
  x: number;
  y: number;
  t: number;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

/** Вещь в полёте. to — где клеть. */
export function flying(f: Flying, to: { x: number; y: number }, time: number, size: Size): { things: Thing[]; lamp: Lamp } {
  const [w, h] = size(f.name);
  const up = ease(Math.min(1, f.t / RISE));
  const go = ease(Math.max(0, (f.t - RISE) / (FLIGHT - RISE)));
  const [x0, y0] = [Math.max(20, Math.min(150, f.x)), f.y - 12 * up];
  const [x, y] = [f.x + (x0 - f.x) * up + (to.x - x0) * go, y0 + (to.y - y0) * go - 16 * go * (1 - go)];
  const k = (1 + 1.1 * up) * (1 - 0.62 * go);
  const things: Thing[] = [{ name: 'dot', x: x - 19 * k, y: y - 19 * k, w: 38 * k, h: 38 * k, self: 1, tint: [0.9, 0.55, 0.22, 0.3 * up * (1 - go)] }];
  things.push({ name: f.name, x: x - (w * k) / 2, y: y - (h * k) / 2, w: w * k, h: h * k, relief: 0.6, tint: [0.62, 0.6, 0.56, 1] });
  for (let i = 0; i < 3; i++) {
    const beat = Math.max(0, Math.sin(time * 5 + i * 2.1)) ** 4 * (1 - go);
    if (beat > 0.05) spark(x + Math.sin(i * 2.4 + 1) * w * k * 0.45, y + Math.cos(i * 2.4 + 1) * h * k * 0.4, beat * 0.8, things);
  }
  return { things, lamp: { x, y, z: 14, radius: 46, face: 1, color: [0.95 * up, 0.72 * up, 0.42 * up] } };
}

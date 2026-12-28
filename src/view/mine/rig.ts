/** Устройства участка на экране: люк в полке, динамит, разделитель. Только читает состояние. */

import { BEAM, BLAST, FUSE, HATCH, PROP, SPENT, SPLIT, type Device } from '../../core/devices';
import { ROWS, type MineSection } from '../../core/mine';
import { LOOSE, W } from '../../core/sand';
import type { Fx } from './fx';
import type { Lamp, Thing } from './renderer';

/** Размер картинок в клетках. */
const GATE = { w: 24, h: 18.25 } as const;
const GIRDER = { w: 97, h: 6.4 } as const;
const SPLITTER = { w: 24, h: 20.7 } as const;
const STICKS = { w: 9.5, h: 14 } as const;
const IRON = [2.7, 2.5, 2.35, 1] as const;

export interface Drawn {
  front: Thing[];
  lamps: Lamp[];
}

/** Лежит ли на закрытом люке груз: тогда фонарь люка мигает и просит тапа. */
function loaded(s: MineSection, d: Extract<Device, { kind: 'gate' }>): boolean {
  let n = 0;
  for (let x = d.cx - HATCH; x < d.cx + HATCH; x++) if (s.grid.g[(d.y - 1) * W + x] >= LOOSE) n++;
  return n > HATCH / 2;
}

/** Рисует устройства в строках участка. */
export function rig(s: MineSection, time: number, dt: number, fx: Fx, out: Drawn): void {
  s.plan.devices?.forEach((d, i) => {
    const state = s.devices[i];
    if (d.kind === 'gate') gate(s, d, !!state, time, out);
    else if (d.kind === 'split') split(d, state, out);
    else if (state !== SPENT) charge(s, d, state, time, dt, fx, out);
  });
  for (const [cx, y, left] of s.bombs) charge(s, { cx, y }, left, time, dt, fx, out);
  for (const [cx, y] of s.props) {
    out.front.push({ name: 'shadow', x: cx - PROP.half - 2, y: y - 3, w: PROP.half * 2 + 4, h: 9, tint: [1, 1, 1, 0.7] });
    out.front.push({ name: 'beam', x: cx - PROP.half - 0.5, y: y - 1.6, w: PROP.half * 2 + 1, h: 4.2, part: [0, 0, 0.16, 1], tint: [1.5, 1.35, 1.2, 1], relief: 0.8, gloss: 0.1 });
  }
}

function gate(s: MineSection, d: Extract<Device, { kind: 'gate' }>, open: boolean, time: number, { front, lamps }: Drawn): void {
  const mid = d.y + BEAM / 2;
  // Полок: стальная балка слева и справа от люка, лишняя длина срезана.
  for (const [from, to, side] of [[d.from, d.cx - 8, 0], [d.cx + 8, d.to, 1]] as const) {
    const w = to - from;
    if (w <= 0) continue;
    front.push({ name: 'shadow', x: from - 2, y: mid - 5, w: w + 4, h: 14, tint: [1, 1, 1, 0.7] });
    const k = Math.min(1, w / GIRDER.w);
    front.push({ name: 'girder', x: from, y: mid - GIRDER.h / 2, w, h: GIRDER.h, part: [side ? 1 - k : 0, 0, k, 1], tint: IRON, relief: 0.7, gloss: 0.3 });
  }
  const waits = !open && s.phase === 'play' && loaded(s, d);
  const beat = waits ? 0.55 + 0.45 * Math.sin(time * 6) : 0.75;
  front.push({ name: open ? 'gate_open' : 'gate_closed', x: d.cx - GATE.w / 2, y: mid - GATE.h / 2, w: GATE.w, h: GATE.h, tint: IRON, relief: 0.7, gloss: 0.35, glow: open ? 0 : 1.6 * beat });
  if (!open) lamps.push({ x: d.cx - 10, y: mid, z: 8, radius: waits ? 36 : 24, face: 1, color: [1.7 * beat, 0.3 * beat, 0.11 * beat] });
}

function split(d: Device, side: number, { front }: Drawn): void {
  // На картинке створка наклонена вправо, влево — её отражение.
  front.push({ name: 'splitter', x: d.cx - SPLITTER.w / 2, y: d.y + SPLIT.axis - SPLITTER.h / 2, w: SPLITTER.w, h: SPLITTER.h, part: side ? [1, 0, -1, 1] : undefined, tint: IRON, relief: 0.7, gloss: 0.35 });
}

function charge(s: MineSection, d: { cx: number; y: number }, left: number, time: number, dt: number, fx: Fx, { front, lamps }: Drawn): void {
  front.push({ name: 'shadow', x: d.cx - 7.5, y: d.y - 8.5, w: 17, h: 20, tint: [1, 1, 1, 0.75] });
  front.push({ name: 'dynamite', x: d.cx - STICKS.w / 2, y: d.y - STICKS.h / 2, w: STICKS.w, h: STICKS.h, tint: [1.9, 1.7, 1.55, 1], relief: 0.6, gloss: 0.3 });
  if (!left) {
    const r = BLAST * (128 / 120);
    front.push({ name: 'chalk', x: d.cx - r, y: d.y - r, w: r * 2, h: r * 2, tint: [0.95, 0.9, 0.8, 0.85], relief: 0, gloss: 0 });
    return;
  }
  // Фитиль догорает к запалу.
  const k = left / FUSE;
  const [x, y] = [d.cx - 0.2 + 2.6 * k, d.y - 3.4 - 3 * k];
  const flash = 0.7 + 0.3 * Math.sin(time * 70);
  front.push({ name: 'dot', x: x - 3.5, y: y - 3.5, w: 7, h: 7, self: 1, tint: [1.4, 1.1, 0.7, flash] });
  lamps.unshift({ x, y, z: 7, radius: 40, face: 1, color: [2.6 * flash, 1.4 * flash, 0.45 * flash] });
  if (dt > 0) for (let i = 0; i < 2; i++) fx.spark(x, s.index * ROWS + y, 24);
}

/**
 * Генератор участков. Идёт от решения: ставит бункеры и залежи, преграждает короткий путь валунами и устройствами,
 * затем прокладывает ходы не положе 45°. Проверяют его боты, см. bots.ts. Без Phaser и DOM.
 */

import { dice } from './bots';
import { BEAM, BLAST, HATCH, POCKET, SPLIT, type Device } from './devices';
import { PARTS, type Load, type Material } from './materials';
import { CAVE, SHAFT, depositShapes, isSlab, type Plan, type Point, type Step } from './mine';

export interface Recipe {
  /** Что плавим, кроме угля для топки: по бункеру на каждое. */
  takes: readonly Load[];
  boulders: number;
  gates?: number;
  /** Плита гранита с динамитом поперёк хода. */
  charges?: number;
  /** Пласт твёрдой породы на всю ширину; decoys — лишние заряды в нём. */
  band?: { decoys: number };
  /** Одна залежь на два бункера одного материала: через разделитель или двумя ходами. */
  one?: 'split' | 'fork';
  /** Какую долю прочности кирки съедает решение: 0,5 — просторно, 0,75 — впритык. */
  effort: number;
}

type Rows = readonly (readonly [number, number, number])[];
/** Преграда: зазор до точки в клетках, внутри — ноль и меньше. */
type Block = (x: number, y: number) => number;

const COL = 3;
const ROW = 4;
const COLS = Math.floor(SHAFT / COL);
const LAST = Math.floor((CAVE + 2) / ROW);
/** Зазоры от оси хода: до чужой залежи, камня, чужого хода. Рука дрожит на 4 клетки, кисть ещё 4,6. */
const GAP = { deposit: 10, stone: 7, path: 16, twin: 12 } as const;

const ofRows = (rows: Rows): Block => {
  const top = rows[rows.length - 1][0];
  const bottom = rows[0][0];
  return (x, y) => {
    const near = Math.max(top, Math.min(bottom, Math.round(y)));
    let best = 1e9;
    for (const k of [near, Math.max(top, near - 9), Math.min(bottom, near + 9)]) {
      const [, l, r] = rows[bottom - k];
      const dx = Math.max(l - x, x - r, 0);
      best = Math.min(best, Math.sqrt(dx * dx + (y - k) ** 2));
    }
    return best;
  };
};
const ofEllipse = (b: { cx: number; cy: number; rx: number; ry: number }): Block => (x, y) => {
  const d = Math.sqrt(((x - b.cx) / b.rx) ** 2 + ((y - b.cy) / b.ry) ** 2);
  return (d - 1) * Math.min(b.rx, b.ry);
};
const ofBox = (x0: number, x1: number, y0: number, y1: number): Block => (x, y) => {
  const [dx, dy] = [Math.max(x0 - x, x - x1, 0), Math.max(y0 - y, y - y1, 0)];
  return Math.sqrt(dx * dx + dy * dy);
};
const ofStone = (b: { cx: number; cy: number; rx: number; ry: number }): Block => (isSlab(b) ? ofBox(b.cx - b.rx, b.cx + b.rx, b.cy - b.ry, b.cy + b.ry) : ofEllipse(b));
const ofLine = (pts: readonly Point[]): Block => (x, y) => {
  let best = 1e9;
  for (let i = 1; i < pts.length; i++) {
    const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]];
    const [vx, vy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / Math.max(1e-6, vx * vx + vy * vy)));
    best = Math.min(best, Math.sqrt((x - ax - vx * t) ** 2 + (y - ay - vy * t) ** 2));
  }
  return best;
};

interface Wall {
  block: Block;
  gap: number;
}

/** Самый дешёвый путь сверху вниз. Шаг — 4 строки вниз и до 3 клеток вбок, поэтому положе 45° не бывает. */
function route(from: Point, to: Point, walls: readonly Wall[], taste: (c: number, r: number) => number): Point[] | null {
  const [r0, r1] = [Math.ceil(from[1] / ROW), Math.min(LAST, Math.floor(to[1] / ROW))];
  if (r1 - r0 < 2) return Math.abs(from[0] - to[0]) <= Math.abs(to[1] - from[1]) * 0.6 && to[1] > from[1] ? [from, to] : null;
  const n = COLS * 3;
  const c0 = Math.round(from[0] / COL);
  const [cl, cr] = [Math.floor(to[0] / COL), Math.ceil(to[0] / COL)];
  let cost = new Float64Array(n).fill(1e9);
  const back: Int16Array[] = [];
  for (let d = 0; d < 3; d++) cost[c0 * 3 + d] = 0;
  for (let r = r0 + 1; r <= r1; r++) {
    const next = new Float64Array(n).fill(1e9);
    const from = new Int16Array(n).fill(-1);
    for (let c = 3; c < COLS - 3; c++) {
      const [x, y] = [c * COL, r * ROW];
      let tight = 0;
      for (const w of walls) {
        const spare = w.block(x, y) - w.gap;
        if (spare < 0) tight = 1e9;
        else if (spare < 6) tight += (6 - spare) * 0.12;
      }
      if (tight >= 1e9) continue;
      for (let d = 0; d < 3; d++) {
        const was = c - (d - 1);
        if (was < 0 || was >= COLS) continue;
        for (let e = 0; e < 3; e++) {
          const v = cost[was * 3 + e] + 1 + Math.abs(d - 1) * 0.12 + Math.abs(d - e) * 0.9 + tight + taste(c, r);
          if (v >= next[c * 3 + d]) continue;
          next[c * 3 + d] = v;
          from[c * 3 + d] = was * 3 + e;
        }
      }
    }
    cost = next;
    back.push(from);
  }
  let end = -1;
  for (let c = cl; c <= cr; c++) for (let d = 0; d < 3; d++) if (end < 0 || cost[c * 3 + d] < cost[end]) end = c * 3 + d;
  if (end < 0 || cost[end] >= 1e9) return null;
  const pts: Point[] = [];
  for (let r = r1, k = end; r > r0; r--) {
    pts.push([Math.floor(k / 3) * COL, r * ROW]);
    k = back[r - r0 - 1][k];
  }
  return thin([from, ...pts.reverse().slice(0, -1), to]);
}

/** Убирает точки, без которых линия почти не меняется. */
function thin(pts: Point[]): Point[] {
  let [far, at] = [2.4, -1];
  const [[ax, ay], [bx, by]] = [pts[0], pts[pts.length - 1]];
  const len = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((bx - ax) * (pts[i][1] - ay) - (by - ay) * (pts[i][0] - ax)) / len;
    if (d > far) [far, at] = [d, i];
  }
  return at < 0 ? [pts[0], pts[pts.length - 1]] : [...thin(pts.slice(0, at + 1)).slice(0, -1), ...thin(pts.slice(at))];
}

interface Job {
  deposit: number;
  hopper: number;
  from: Point;
  /** Участки пути между устройствами. */
  legs: { from: Point; to: Point }[];
  taps: number[];
}

/** Почему попытки не сошлись: видно, какой рецепт слишком тесный. */
export const misses: Record<string, number> = {};
const miss = (why: string): null => {
  misses[why] = (misses[why] ?? 0) + 1;
  return null;
};

/** Одна попытка собрать участок. null — не сошлось, пробуйте другое зерно. */
export function sketch(recipe: Recipe, seed: number): Plan | null {
  const rnd = dice(seed);
  const range = (a: number, b: number): number => Math.round(a + (b - a) * rnd());
  const shuffle = <T>(list: T[]): T[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };

  // Бункеры.
  // Два бункера из одной залежи стоят рядом: топке между ними не достался бы ход.
  const loads: Load[] = !recipe.one ? shuffle(['coal', ...recipe.takes]) : rnd() < 0.5 ? ['coal', ...recipe.takes] : [...recipe.takes, 'coal'];
  let at: number[];
  if (loads.length === 3) at = [range(28, 30), 85, range(140, 142)];
  else {
    const gap = range(58, 84);
    const left = range(32, 140 - gap);
    at = [left, left + gap];
  }
  const hoppers = loads.map((takes, i) => ({ cx: at[i], takes }));

  // Залежи: кто куда сыплется.
  const deposits: Plan['deposits'][number][] = [];
  const pairs: { deposit: number; hopper: number; twin?: number }[] = [];
  const add = (of: Material, rx: number, ry: number, part?: number): number =>
    deposits.push({ of, cx: 0, cy: 0, rx, ry, lean: range(-12, 12) / 50, ...(part ? { part } : {}) }) - 1;
  const twins = recipe.one ? hoppers.map((_, i) => i).filter((i) => hoppers[i].takes === recipe.takes[0]) : [];
  if (twins.length === 2) pairs.push({ deposit: add(recipe.takes[0] as Material, range(42, 48), range(18, 21)), hopper: twins[0], twin: twins[1] });
  hoppers.forEach(({ takes }, hopper) => {
    if (twins.length === 2 && twins.includes(hopper)) return;
    if (takes === 'steel') pairs.push({ deposit: add('coal', 15, 11, 0.37), hopper });
    const of = PARTS[takes][PARTS[takes].length - 1][0];
    pairs.push({ deposit: add(of, range(25, 30), range(16, 19)), hopper });
  });

  // Место залежей: не касаются друг друга, уголь для стали выше своего железа.
  const many = deposits.length > 2;
  const band = recipe.band ? { y: many ? range(84, 94) : range(98, 118), h: range(15, 18) } : null;
  /** Сколько залежей лежит под пластом. */
  const under = band && many ? deposits.length - 2 : 0;
  let shapes: Rows[] = [];
  const plan = { hoppers, deposits, seed: Math.floor(rnd() * 9000) + 1 };
  let placed = false;
  // Дотянется ли ход до своего бункера, не ложась положе 45°.
  const reach = pairs.map(({ deposit, hopper, twin }) => ({ deposit, x: twin === undefined ? hoppers[hopper].cx : (hoppers[hopper].cx + hoppers[twin].cx) / 2, k: twin === undefined ? 0.6 : 0.42 }));
  for (let n = 0; n < 400 && !placed; n++) {
    const steps = shuffle(deposits.map((_, i) => i));
    deposits.forEach((d, i) => {
      const { rx, ry } = d;
      const cx = range(rx + 10, SHAFT - rx - 10);
      if (band) {
        const [top, bottom] = steps[i] < under ? [band.y + band.h / 2 + ry + 9, 146 - ry] : [ry + 10, band.y - band.h / 2 - ry - 14];
        deposits[i] = { ...d, cx, cy: range(top, Math.max(top, bottom)) };
        return;
      }
      const room = ((many ? 118 : 110) - ry - 26) / Math.max(1, deposits.length - 1);
      // Залежь на два бункера лежит выше всех: под ней нужно место разойтись.
      const step = twins.length !== 2 ? steps[i] : i ? 1 + (steps[i] % (deposits.length - 1)) : 0;
      deposits[i] = { ...d, cx, cy: Math.max(ry + (twins.length === 2 && !i ? 19 : 13), Math.round(26 + room * step + range(-8, 8))) };
    });
    // Сначала дешёвая проверка по овалам, потом по настоящим очертаниям.
    if (deposits.some((a, i) => deposits.some((b, j) => j > i && ((a.cx - b.cx) / (a.rx + b.rx + 4)) ** 2 + ((a.cy - b.cy) / (a.ry + b.ry + 4)) ** 2 < 1))) continue;
    if (reach.some(({ deposit, x, k }) => Math.abs(deposits[deposit].cx - x) > k * (CAVE - deposits[deposit].cy - deposits[deposit].ry))) continue;
    shapes = depositShapes(plan);
    placed = shapes.every((a, i) => {
      if (a[0][0] > 146 || a[a.length - 1][0] < 9) return false;
      return shapes.every((b, j) => j <= i || a.every(([y, l, r]) => y % 3 || (ofRows(b)(l, y) > 9 && ofRows(b)(r, y) > 9 && ofRows(b)((l + r) / 2, y) > 9)));
    });
  }
  if (!placed) return miss('залежи');
  const solid = shapes.map(ofRows);
  const mouth = (i: number): Point => [Math.round((shapes[i][0][1] + shapes[i][0][2]) / 2), shapes[i][0][0] - 5];

  const boulders: Plan['boulders'][number][] = [];
  const devices: Device[] = [];
  const walls: Wall[] = [];
  const free = (block: Block, box: [number, number, number, number], own = -1): boolean => {
    for (let y = box[2]; y <= box[3]; y += 3) for (let x = box[0]; x <= box[1]; x += 3) {
      if (block(x, y) > 0) continue;
      if (solid.some((s, i) => s(x, y) < (i === own ? 5 : 6)) || walls.some((w) => w.block(x, y) < 5)) return false;
    }
    return true;
  };

  const jobs: Job[] = pairs.map(({ deposit, hopper }) => ({ deposit, hopper, from: mouth(deposit), legs: [], taps: [] }));
  const goal = (h: number): Point => [hoppers[h].cx, CAVE + 2];
  /** Точка на прямой от залежи к бункеру, в стороне от неё. */
  const beside = (from: Point, to: Point, t: number, off: number): Point => [Math.round(from[0] + (to[0] - from[0]) * t + off), Math.round(from[1] + (to[1] - from[1]) * t)];
  const ends = new Map<Job, Point>(jobs.map((j) => [j, j.from]));
  const order: { job: Job; steps: Step[] }[] = [];

  // Разделитель стоит первым: от него зависят два пути.
  let fork: Job | null = null;
  if (twins.length === 2) {
    const job = jobs[0];
    if (recipe.one === 'split') {
      const mid = (hoppers[twins[0]].cx + hoppers[twins[1]].cx) / 2;
      const y = range(job.from[1] + 16, Math.min(120, job.from[1] + 46));
      const swing = (y - job.from[1]) * 0.55;
      const cx = Math.round(Math.max(22, Math.min(SHAFT - 22, Math.max(job.from[0] - swing, Math.min(job.from[0] + swing, mid + range(-24, 24))))));
      if (y + SPLIT.h > 142) return miss('разделитель глубоко');
      const box = [cx - SPLIT.half - 2, cx + SPLIT.half + 2, y - 4, y + SPLIT.h + 2] as const;
      const block = ofBox(...box);
      if (!free(block, [...box])) return miss('разделитель тесно');
      devices.push({ kind: 'split', cx, y });
      walls.push({ block, gap: GAP.stone });
      job.legs.push({ from: job.from, to: [cx, y + 2] }, { from: [cx - 6, y + SPLIT.h], to: goal(twins[0]) });
      fork = { deposit: job.deposit, hopper: twins[1], from: [cx + 6, y + SPLIT.h], legs: [{ from: [cx + 6, y + SPLIT.h], to: goal(twins[1]) }], taps: [] };
    } else {
      const [x, y] = job.from;
      job.from = [x - 8, y - 6];
      ends.set(job, job.from);
      fork = { deposit: job.deposit, hopper: twins[1], from: [x + 8, y - 6], legs: [], taps: [] };
      ends.set(fork, fork.from);
    }
    jobs.push(fork);
  }

  // Пласт твёрдой породы: каждый путь идёт через свой заряд.
  if (band) {
    walls.push({ block: ofBox(0, SHAFT, band.y - band.h / 2 - 2, band.y + band.h / 2 + 2), gap: 0 });
    const holes: number[] = [];
    const drill = (cx: number): boolean => {
      if (cx < 18 || cx > SHAFT - 18 || holes.some((h) => Math.abs(h - cx) < BLAST * 2 + 8)) return false;
      holes.push(cx);
      devices.push({ kind: 'charge', cx, y: band.y });
      return true;
    };
    const [top, bottom] = [band.y - band.h / 2 - 3, band.y + band.h / 2 + 1];
    for (const job of jobs) {
      const from = ends.get(job)!;
      if (from[1] > band.y) continue;
      const same = jobs.find((o) => o !== job && o.hopper === job.hopper && o.taps.length);
      // Скважина в стороне от прямой, но так, чтобы дотянуться и до неё, и от неё.
      const to = hoppers[job.hopper].cx;
      const [a, b] = [(top - from[1]) * 0.6, (CAVE - bottom) * 0.6 + 8];
      const [lo, hi] = [Math.max(20, from[0] - a, to - b), Math.min(SHAFT - 20, from[0] + a, to + b)];
      let cx = same ? (devices[same.taps[0]] as { cx: number }).cx : -1;
      for (let n = 0; n < 12 && cx < 0; n++) {
        const x = range(lo, hi);
        const line = from[0] + ((to - from[0]) * (band.y - from[1])) / (CAVE - from[1]);
        if (hi > lo && (n > 7 || Math.abs(x - line) > 11) && drill(x)) cx = x;
      }
      if (cx < 0) return miss('скважины');
      const tap = same ? same.taps[0] : devices.length - 1;
      job.taps.push(tap);
      job.legs.push({ from, to: [cx, top] });
      ends.set(job, [cx, bottom]);
    }
    for (let n = 0, k = 0; n < 40 && k < recipe.band!.decoys; n++) if (drill(range(20, SHAFT - 20))) k++;
  }

  // Полки с люком и гранитные плиты с динамитом: каждое на пути своей залежи.
  const open = shuffle(jobs.filter((j) => j !== fork && !(recipe.one === 'split' && j === jobs[0]) && !deposits[j.deposit].part));
  const need = [...Array.from({ length: recipe.gates ?? 0 }, () => 'gate' as const), ...Array.from({ length: recipe.charges ?? 0 }, () => 'charge' as const)];
  for (const [k, kind] of need.entries()) {
    let done = false;
    for (let n = 0; n < 30 && !done; n++) {
      const job = open[(k + n) % open.length];
      if (!job) return null;
      const from = ends.get(job)!;
      const to = goal(job.hopper);
      const low = CAVE - 34;
      if (low - from[1] < 26) continue;
      const y = range(from[1] + 24, low);
      const [cx] = beside(from, to, (y - from[1]) / (to[1] - from[1]), range(8, 26) * (rnd() < 0.5 ? -1 : 1));
      if (cx < 26 || cx > SHAFT - 26 || Math.abs(cx - from[0]) > (y - from[1]) * 0.58 || Math.abs(cx - to[0]) > (to[1] - y) * 0.58 + 10) continue;
      if (kind === 'gate') {
        const [x0, x1] = [Math.max(2, cx - range(18, 44)), Math.min(SHAFT, cx + range(18, 44))];
        const block = ofBox(x0, x1, y - 2, y + BEAM + 2);
        const pocket = ofBox(cx - HATCH, cx + HATCH, y - POCKET, y + BEAM + POCKET);
        if (!free(block, [x0, x1, y - 2, y + BEAM + 2]) || !free(pocket, [cx - HATCH, cx + HATCH, y - POCKET, y + BEAM + POCKET])) continue;
        devices.push({ kind: 'gate', cx, y, from: x0, to: x1 });
        walls.push({ block, gap: GAP.stone });
        job.legs.push({ from, to: [cx, y - 4] });
        ends.set(job, [cx, y + BEAM + 3]);
      } else {
        const slab = { cx: cx + range(-6, 6), cy: y + range(-1, 1), rx: range(27, 38), ry: range(10, 12) };
        const block = ofStone(slab);
        if (slab.cx - slab.rx < -4 || slab.cx + slab.rx > SHAFT + 2 || !free(block, [slab.cx - slab.rx, slab.cx + slab.rx, slab.cy - slab.ry, slab.cy + slab.ry])) continue;
        boulders.push(slab);
        devices.push({ kind: 'charge', cx, y });
        walls.push({ block, gap: GAP.stone });
        job.legs.push({ from, to: [cx, y - 9] });
        ends.set(job, [cx, y + 9]);
      }
      job.taps.push(devices.length - 1);
      done = true;
    }
    if (!done) return miss(kind);
  }
  for (const job of jobs) if (!job.legs.length || job.legs[job.legs.length - 1].to[1] < CAVE) job.legs.push({ from: ends.get(job)!, to: goal(job.hopper) });

  // Валуны: сначала поперёк коротких путей, потом где придётся.
  const straight = shuffle(jobs.flatMap((j) => j.legs));
  for (let n = 0, k = 0; n < 120 && k < recipe.boulders; n++) {
    const rx = range(13, 23);
    const ry = Math.round(rx * (0.68 + 0.16 * rnd()));
    const leg = straight[n % straight.length];
    const [cx, cy] = n < 80 ? beside(leg.from, leg.to, 0.25 + 0.5 * rnd(), range(-9, 9)) : [range(20, SHAFT - 20), range(30, 160)];
    if (cx < rx + 1 || cx > SHAFT - rx - 1 || cy < ry + 10 || cy > CAVE - ry - 14) continue;
    const b = { cx, cy, rx, ry };
    if (!free(ofEllipse(b), [cx - rx, cx + rx, cy - ry, cy + ry])) continue;
    boulders.push(b);
    walls.push({ block: ofEllipse(b), gap: GAP.stone });
    k++;
  }
  if (boulders.length < recipe.boulders + (recipe.charges ?? 0)) return miss('валуны');

  // Ходы. Чужие залежи и чужие ходы обходим далеко, свои — близко.
  const spice = Array.from({ length: 400 }, () => rnd() * 0.5);
  const taste = (c: number, r: number): number => spice[(c >> 2) * 20 + (r >> 2)] ?? 0;
  for (let n = 0; n < 6; n++) {
    order.length = 0;
    const lines: { of: number; block: Block; hopper: number }[] = [];
    const fits = shuffle([...jobs]).every((job) => {
      const steps: Step[] = [];
      for (const [i, leg] of job.legs.entries()) {
        const around: Wall[] = [
          ...walls.filter((w) => i === 0 || w.block(...leg.from) > 1 || w.block(leg.from[0], leg.from[1] + 14) > 0).map((w) => (w.block(...leg.from) <= w.gap || w.block(...leg.to) <= w.gap ? { ...w, gap: 0 } : w)),
          ...solid.flatMap((block, d) => (d === job.deposit ? [] : [{ block, gap: GAP.deposit }])),
          ...lines.map((l) => ({ block: l.block, gap: l.hopper === job.hopper ? 0 : l.of === job.deposit ? GAP.twin : GAP.path })),
        ];
        // Ходы из одной воронки начинаются рядом: первые строки друг другу не мешают.
        const line = route(leg.from, leg.to, around.map((w) => ({ ...w, block: (x: number, y: number) => (y < leg.from[1] + 12 && w.gap === GAP.twin ? 1e9 : w.block(x, y)) })), taste);
        if (!line) return false;
        steps.push(line);
        lines.push({ of: job.deposit, block: ofLine(line), hopper: job.hopper });
        if (i < job.legs.length - 1 && job.taps[i] !== undefined) steps.push({ tap: job.taps[i] });
      }
      order.push({ job, steps });
      return true;
    });
    if (!fits) continue;
    // Уголь для стали сыплем раньше железа: иначе бункер наполнится одним железом.
    order.sort((a, b) => +!!deposits[b.job.deposit].part - +!!deposits[a.job.deposit].part);
    const seen = new Set<number>();
    const solution = order.flatMap((o) => [...o.steps, ...(deposits[o.job.deposit].part ? [{ wait: 2 }] : [])]).filter((s) => !('tap' in s) || (!seen.has(s.tap) && seen.add(s.tap)));
    miss('готово');
    return { ...plan, boulders, ...(band ? { bands: [band] } : {}), ...(devices.length ? { devices } : {}), solution, pick: 1e6 };
  }
  return miss('ходы');
}

/** Прочность кирки под найденное решение. */
export const pickFor = (dug: number, effort: number): number => Math.ceil(dug / effort / 50) * 50;

/** Сколько прямых путей перекрыто: чем больше, тем меньше шансов у бездумного копания. */
export function blocked(plan: Plan): number {
  const shapes = depositShapes(plan);
  return plan.hoppers.filter((h) => {
    const [of] = PARTS[h.takes][PARTS[h.takes].length - 1];
    return plan.deposits.every((d, i) => {
      if (d.of !== of || d.part) return true;
      const [x0, y0] = [(shapes[i][0][1] + shapes[i][0][2]) / 2, shapes[i][0][0]];
      if (Math.abs(h.cx - x0) > (CAVE - y0) * 0.95) return true;
      for (let k = 0; k <= 40; k++) {
        const [x, y] = [x0 + ((h.cx - x0) * k) / 40, y0 + ((CAVE - y0) * k) / 40];
        if (plan.boulders.some((b) => ofStone(b)(x, y) <= 0) || shapes.some((s, j) => j !== i && ofRows(s)(x, y) < 4)) return true;
        if (plan.devices?.some((q) => q.kind === 'gate' && ofBox(q.from, q.to, q.y, q.y + BEAM)(x, y) <= 0 && Math.abs(x - q.cx) > HATCH)) return true;
        if (plan.bands?.some((b) => Math.abs(y - b.y) < b.h / 2) && !plan.devices?.some((q) => q.kind === 'charge' && Math.abs(q.cx - x) < BLAST - 4)) return true;
      }
      return false;
    });
  }).length;
}

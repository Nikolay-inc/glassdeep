/** Участок шахты 180×272: залежи неправильной формы, бункеры, валуны, пещера с плавильней. Без Phaser и DOM. */

import { MATERIALS, cellOf, materialOf, type Material } from './materials';
import { DIRT, EMPTY, STEPS_PER_SECOND, STONE, SandGrid, W, WALL, type GridSize } from './sand';

export const ROWS = 272;
/** Верх пещеры с плавильней: ниже не копают. */
export const CAVE = 188;
export const HOPPER_TOP = 194;
export const HOPPER_H = 44;
/** Верх печи. Всё, что просыпалось мимо бункеров, сгорает здесь. */
export const FURNACE_TOP = 240;
export const FURNACE_H = 17;
/** Галерея под печью: жёлоб, форма для слитка и рельсы. */
export const GALLERY_FLOOR = 269;
/** С этой колонки и до правого края идёт ствол с клетью. */
export const SHAFT = 170;
export const SIZE: GridSize = { h: ROWS, dig: CAVE, sink: FURNACE_TOP - 1 };

/** До какой доли объёма засыпать и во сколько раз материала больше нужного. */
export const FILL = 0.65;
export const SPARE = 1.5;

export type Point = readonly [number, number];

export interface Plan {
  /** Центр бункера и что он принимает. Уголь идёт в топку. */
  hoppers: readonly { cx: number; takes: Material }[];
  /** Залежи: примерный центр и полуоси; настоящий размер подгоняется под нужный объём. lean — наклон жилы. */
  deposits: readonly { of: Material; cx: number; cy: number; rx: number; ry: number; lean?: number }[];
  boulders: readonly { cx: number; cy: number; rx: number; ry: number }[];
  solution: readonly (readonly Point[])[];
  seed: number;
}

export interface Hopper {
  cx: number;
  takes: Material;
  /** Клетки полости сверху вниз и стенки. */
  cells: number[];
  walls: number[];
  need: number;
  /** Строка латунной риски. */
  line: number;
  good: number;
  bad: number;
  full: boolean;
}

/** Полуширина полости бункера по картинке: у кромки 24 клетки, книзу стенки сходятся до 12. */
export function hopperHalf(row: number): number {
  return 24 - 12 * Math.max(0, Math.min(1, (row - 6) / 27));
}

function seeded(a: number): () => number {
  return () => ((a = (Math.imul(a ^ (a >>> 15), 2246822519) + 0x9e3779b9) | 0), ((a ^ (a >>> 13)) >>> 0) / 4294967296);
}

/** Гладкий шум по одной оси, −1..1. Только сложение и умножение: в любом браузере одинаково. */
function ripple(seed: number): (v: number) => number {
  const at = (i: number): number => {
    let h = Math.imul(i ^ seed, 0x27d4eb2d);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return ((h ^ (h >>> 13)) >>> 0) / 2147483648 - 1;
  };
  return (v) => {
    const i = Math.floor(v);
    const t = v - i;
    const k = t * t * (3 - 2 * t);
    return at(i) * (1 - k) + at(i + 1) * k;
  };
}

/** Строки залежи: [y, слева, справа]. Книзу сходится воронкой не положе 45°, поэтому высыпается целиком. */
export function depositRows(d: Plan['deposits'][number], scale: number, seed: number): [number, number, number][] {
  const [a, b, c] = [ripple(seed), ripple(seed + 101), ripple(seed + 202)];
  const rx = d.rx * scale;
  const ry = d.ry * scale;
  const top = Math.max(6, Math.round(d.cy - ry));
  const bottom = Math.round(d.cy + ry);
  const rows: [number, number, number][] = [];
  for (let y = bottom; y >= top; y--) {
    const t = (y + 0.5 - d.cy) / ry;
    const half = rx * Math.sqrt(Math.max(0, 1 - t * t * Math.abs(t)));
    const mid = d.cx + (d.lean ?? 0) * (y - d.cy) + 2.5 * c(y * 0.07);
    let l = mid - half * (1 + 0.26 * a(y * 0.11)) - 1.6 * a(y * 0.6 + 50);
    let r = mid + half * (1 + 0.26 * b(y * 0.11)) + 1.6 * b(y * 0.6 + 50);
    const below = rows[rows.length - 1];
    if (below) {
      l = Math.max(l, below[1] - 1);
      r = Math.min(r, below[2] + 1);
      // Перетяжка не уже горла, иначе куски застрянут.
      if (r - l < 6) [l, r] = [(l + r) / 2 - 3, (l + r) / 2 + 3];
    } else [l, r] = [mid - 3, mid + 3];
    rows.push([y, Math.round(Math.max(3, l)), Math.round(Math.min(SHAFT - 4, r))]);
  }
  return rows;
}

const area = (rows: [number, number, number][]): number => rows.reduce((n, [, l, r]) => n + Math.max(0, r - l), 0);

/** Вкрапление: кусок руды, вросший в породу у края залежи. Только для картинки, в бункер он не идёт. */
export interface Vein {
  of: Material;
  x: number;
  y: number;
  size: number;
}

export interface Built {
  g: Uint8Array;
  hoppers: Hopper[];
  veins: Vein[];
}

export function build(plan: Plan): Built {
  const g = new Uint8Array(W * ROWS);
  const rnd = seeded(plan.seed * 77 + 5);
  const [roof, wall] = [ripple(plan.seed + 11), ripple(plan.seed + 12)];

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < W; x++) {
      let c = DIRT;
      const ceiling = CAVE - 3 + 2.2 * roof(x * 0.11);
      const left = 2.5 + 1.4 * wall(y * 0.16);
      // Копать ниже CAVE нельзя, поэтому потолок пещеры волнистый только вверх.
      if (y >= Math.min(CAVE, ceiling) && y < GALLERY_FLOOR && x >= left) c = EMPTY;
      else if (y >= CAVE) c = STONE;
      if (x >= SHAFT) c = WALL;
      g[y * W + x] = c;
    }
  }

  for (const { cx, cy, rx, ry } of plan.boulders) {
    for (let y = 0; y < CAVE - 4; y++) {
      for (let x = 0; x < SHAFT; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) g[y * W + x] = STONE;
    }
  }

  const hoppers = plan.hoppers.map(({ cx, takes }): Hopper => {
    const cells: number[] = [];
    const walls: number[] = [];
    for (let r = 0; r < HOPPER_H + 2; r++) {
      const half = hopperHalf(Math.min(r, HOPPER_H - 1));
      for (let x = 0; x < SHAFT; x++) {
        const d = Math.abs(x + 0.5 - cx);
        const k = (HOPPER_TOP + r) * W + x;
        if (r < HOPPER_H && d < half) cells.push(k);
        else if (d < half + 2) {
          g[k] = WALL;
          walls.push(k);
        }
      }
    }
    const need = Math.floor(cells.length * FILL);
    return { cx, takes, cells, walls, need, line: Math.floor(cells[cells.length - need] / W), good: 0, bad: 0, full: false };
  });

  const veins: Vein[] = [];
  plan.deposits.forEach((d, i) => {
    const share = plan.deposits.filter((o) => o.of === d.of).reduce((n, o) => n + o.rx * o.ry, 0);
    const need = hoppers.reduce((n, h) => n + (h.takes === d.of ? h.need : 0), 0) * SPARE * ((d.rx * d.ry) / share);
    // Подбираем размер так, чтобы материала было ровно с нужным запасом.
    let [lo, hi] = [0.3, 2.5];
    for (let n = 0; n < 18; n++) {
      const mid = (lo + hi) / 2;
      if (area(depositRows(d, mid, plan.seed * 31 + i)) < need) lo = mid;
      else hi = mid;
    }
    const rows = depositRows(d, hi, plan.seed * 31 + i);
    for (const [y, l, r] of rows) {
      for (let x = l; x < r; x++) if (y < CAVE - 6 && g[y * W + x] === DIRT) g[y * W + x] = cellOf(d.of, (rnd() * 32) | 0);
    }
    // Край залежи рассыпается в породу: чем дальше, тем реже и мельче.
    const spot = seeded(plan.seed * 53 + i);
    const put = (x: number, y: number, far: number): void => {
      veins.push({ of: d.of, x: Math.round(x), y: Math.round(y), size: 4.2 - far * 0.24 + spot() * 1.6 });
    };
    const reach = (): number => 0.5 + spot() ** 2 * 10;
    for (const [y, l, r] of rows) {
      if (spot() < 0.42) { const far = reach(); put(l - far, y + spot() * 4 - 2, far); }
      if (spot() < 0.42) { const far = reach(); put(r + far, y + spot() * 4 - 2, far); }
    }
    const [top, left, right] = rows[rows.length - 1];
    for (let x = left; x < right; x++) if (spot() < 0.4) { const far = reach(); put(x, top - far, far); }
  });
  return { g, hoppers, veins: veins.filter((v) => v.x > 3 && v.x < SHAFT - 4 && v.y > 3 && v.y < CAVE - 9 && g[v.y * W + v.x] === DIRT) };
}

const sec = (t: number): number => Math.round(t * STEPS_PER_SECOND);
/** Плавка по шагам: печь разгорелась, бункеры опускаются, металл потёк, остыл, вагонетка поехала. */
export const MELT = { drain: sec(0.55), pour: sec(1.15), cool: sec(2.25), end: sec(3) } as const;

export type MinePhase = 'play' | 'melt' | 'done';

/** Живой участок: физика, счёт бункеров и плавка. */
export class MineSection {
  readonly grid: SandGrid;
  readonly veins: readonly Vein[];
  readonly hoppers: Hopper[];
  phase: MinePhase = 'play';
  /** Шаги с начала фазы. */
  t = 0;

  constructor(readonly plan: Plan) {
    const b = build(plan);
    this.grid = new SandGrid(b.g, SIZE);
    this.hoppers = b.hoppers;
    this.veins = b.veins;
  }

  tick(): void {
    this.grid.tick();
    this.t++;
    if (this.phase === 'play') {
      if (this.grid.step % 8 === 0) this.judge();
    } else if (this.phase === 'melt') {
      if (this.t >= MELT.drain && this.t < MELT.end && this.t % 5 === 0) this.drain();
      if (this.t >= MELT.end) this.enter('done');
    }
  }

  dig(x0: number, y0: number, x1: number, y1: number): number {
    if (this.phase === 'melt') return 0;
    const [ax, ay, bx, by] = [x0, y0, x1, y1].map((v) => Math.round(v * 16) / 16);
    return this.grid.carve(ax, ay, bx, by, 1e9);
  }

  /** Досыпать бункеры до риски и начать плавку. Кнопка стенда. */
  fillAndMelt(): void {
    if (this.phase === 'melt') return;
    const rnd = seeded(this.grid.step + 1);
    for (const h of this.hoppers) {
      for (const k of h.cells) if (k >= h.line * W && !this.grid.g[k]) this.grid.g[k] = cellOf(h.takes, (rnd() * 32) | 0);
    }
    this.grid.wakeAll();
    this.enter('melt');
  }

  private enter(phase: MinePhase): void {
    this.phase = phase;
    this.t = 0;
  }

  private judge(): void {
    const g = this.grid.g;
    for (const h of this.hoppers) {
      const want = MATERIALS.indexOf(h.takes);
      h.good = 0;
      h.bad = 0;
      for (const k of h.cells) {
        const m = materialOf(g[k]);
        if (m < 0) continue;
        if (m === want) h.good++;
        else h.bad++;
      }
      if (h.good + h.bad >= h.need) h.full = true;
    }
    if (this.hoppers.every((h) => h.full)) this.enter('melt');
  }

  /** Дно бункера открыто: нижний ряд уходит в печь, а насыпь оседает сама по физике. */
  private drain(): void {
    const g = this.grid.g;
    for (const h of this.hoppers) {
      for (let n = h.cells.length - 1; n >= 0 && h.cells[n] >= (HOPPER_TOP + HOPPER_H - 1) * W; n--) {
        const k = h.cells[n];
        if (!g[k]) continue;
        g[k] = EMPTY;
        this.grid.freed(k % W, HOPPER_TOP + HOPPER_H - 1);
      }
    }
    this.grid.changes++;
  }
}

/** Участок для стенда: уголь, песок, железо и валун. */
export const LAB_PLAN: Plan = {
  hoppers: [
    { cx: 30, takes: 'coal' },
    { cx: 85, takes: 'quartz' },
    { cx: 140, takes: 'iron' },
  ],
  deposits: [
    { of: 'coal', cx: 42, cy: 40, rx: 30, ry: 17, lean: 0.25 },
    { of: 'iron', cx: 122, cy: 52, rx: 27, ry: 20, lean: -0.2 },
    { of: 'quartz', cx: 66, cy: 118, rx: 27, ry: 19, lean: 0.1 },
  ],
  boulders: [{ cx: 118, cy: 124, rx: 19, ry: 14 }],
  solution: [
    [[46, 56], [20, 104], [22, 146], [30, 190]],
    [[118, 72], [146, 104], [148, 146], [140, 190]],
    [[68, 136], [78, 160], [85, 190]],
  ],
  seed: 4,
};

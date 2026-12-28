/** Участок шахты 180×272: залежи неправильной формы, бункеры, валуны, пещера с плавильней, плавка и обвал. Без Phaser и DOM. */

import { FUSE, HATCH, PROP, SPENT, SPLIT, blast, fits, flip, flowing, initial, place, shore, swing, type Device } from './devices';
import { MATERIALS, PARTS, SLACK, cellOf, materialOf, type Load, type Material } from './materials';
import { DIRT, EMPTY, HARD, LOOSE, STEPS_PER_SECOND, STONE, SandGrid, W, WALL, type GridSize } from './sand';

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
/** Шаг решения: ход киркой, тап по устройству или пауза в секундах. */
export type Step = readonly Point[] | { tap: number } | { wait: number };
/** Только ходы, без тапов: для подсказок и показа. */
export const linesOf = (steps: readonly Step[]): (readonly Point[])[] => steps.filter((s): s is readonly Point[] => Array.isArray(s));

export interface Plan {
  /** Центр бункера и что он принимает. Уголь идёт в топку. filled — уже засыпан до риски: образец для новичка. */
  hoppers: readonly { cx: number; takes: Load; filled?: boolean }[];
  /**
   * Залежи: примерный центр и полуоси; настоящий размер подгоняется под нужный объём. lean — наклон жилы.
   * part — точный объём в долях одного бункера: так отмеряют уголь для стали.
   */
  deposits: readonly { of: Material; cx: number; cy: number; rx: number; ry: number; lean?: number; part?: number }[];
  boulders: readonly { cx: number; cy: number; rx: number; ry: number }[];
  /** Прочность кирки: сколько клеток породы она выдержит. */
  pick: number;
  /** Пласты твёрдой породы на всю ширину: середина и толщина. */
  bands?: readonly { y: number; h: number }[];
  devices?: readonly Device[];
  /** Вещь, спрятанная в породе: имя картинки и место. На клетки не влияет. */
  find?: { of: string; cx: number; cy: number };
  solution: readonly Step[];
  seed: number;
}

/** Плоский валун — это гранитная плита: такие ставят поперёк хода вместе с динамитом. */
export const isSlab = (b: { rx: number; ry: number }): boolean => b.rx / b.ry > 1.9;

export interface Hopper {
  cx: number;
  takes: Load;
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

/** Сколько клеток в полости бункера и сколько из них засыпать. */
export const HOPPER_CELLS = Array.from({ length: HOPPER_H }, (_, r) => 2 * Math.ceil(hopperHalf(r) - 0.5)).reduce((a, b) => a + b, 0);
export const NEED = Math.floor(HOPPER_CELLS * FILL);

/** Очертания всех залежей участка: размер подобран так, чтобы материала было с нужным запасом. */
export function depositShapes(plan: Pick<Plan, 'hoppers' | 'deposits' | 'seed'>): [number, number, number][][] {
  return plan.deposits.map((d, i) => {
    const rest = plan.deposits.filter((o) => o.of === d.of && !o.part);
    const share = rest.reduce((n, o) => n + o.rx * o.ry, 0);
    const parts = plan.hoppers.filter((h) => !h.filled).flatMap((h) => PARTS[h.takes]).reduce((n, [of, k]) => n + (of === d.of ? k : 0), 0);
    const measured = plan.deposits.reduce((n, o) => n + (o.of === d.of ? (o.part ?? 0) : 0), 0);
    const need = d.part ? NEED * d.part : NEED * (parts - (measured ? 1 / 3 : 0)) * SPARE * ((d.rx * d.ry) / share);
    let [lo, hi] = [0.3, 2.5];
    for (let n = 0; n < 18; n++) {
      const mid = (lo + hi) / 2;
      if (area(depositRows(d, mid, plan.seed * 31 + i)) < need) lo = mid;
      else hi = mid;
    }
    return depositRows(d, hi, plan.seed * 31 + i);
  });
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

  plan.boulders.forEach((b, i) => {
    const { cx, cy, rx, ry } = b;
    const [a, c] = [ripple(plan.seed + 51 + i), ripple(plan.seed + 61 + i)];
    for (let x = 0; x < SHAFT; x++) {
      const t = (x + 0.5 - cx) / rx;
      if (t * t >= 1) continue;
      // Валун — эллипс, плита — обломок пласта с тупыми концами и неровными кромками.
      const h = ry * Math.sqrt(1 - (isSlab(b) ? t * t * t * t : t * t));
      const [up, down] = isSlab(b) ? [0.82 + 0.18 * a(x * 0.13), 0.82 + 0.18 * c(x * 0.13)] : [1, 1];
      for (let y = 0; y < CAVE - 4; y++) if (y + 0.5 > cy - h * up && y + 0.5 < cy + h * down) g[y * W + x] = STONE;
    }
  });

  plan.bands?.forEach(({ y, h }, i) => {
    const [a, b] = [ripple(plan.seed + 31 + i), ripple(plan.seed + 41 + i)];
    for (let x = 0; x < SHAFT; x++) {
      const [top, bottom] = [y - h / 2 + 1.8 * a(x * 0.09), y + h / 2 + 1.8 * b(x * 0.09)];
      for (let row = Math.max(0, Math.ceil(top)); row < bottom; row++) if (g[row * W + x] === DIRT) g[row * W + x] = HARD;
    }
  });

  const hoppers = plan.hoppers.map(({ cx, takes, filled }): Hopper => {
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
    if (filled && takes !== 'steel') for (const k of cells.slice(-need)) g[k] = cellOf(takes, (rnd() * 32) | 0);
    return { cx, takes, cells, walls, need, line: Math.floor(cells[cells.length - need] / W), good: 0, bad: 0, full: false };
  });

  const veins: Vein[] = [];
  const shapes = depositShapes(plan);
  plan.deposits.forEach((d, i) => {
    const rows = shapes[i];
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
  for (const d of plan.devices ?? []) place(g, d);
  return { g, hoppers, veins: veins.filter((v) => v.x > 3 && v.x < SHAFT - 4 && v.y > 3 && v.y < CAVE - 9 && g[v.y * W + v.x] === DIRT) };
}

const sec = (t: number): number => Math.round(t * STEPS_PER_SECOND);
/** Плавка по шагам: печь разгорелась, бункеры опускаются, металл потёк, остыл, вагонетка поехала. */
export const MELT = { drain: sec(0.55), pour: sec(1.15), cool: sec(2.25), end: sec(3) } as const;

/** Радиус находки в клетках. */
export const FIND = 5;

/** Пауза перед обвалом, чтобы игрок увидел причину. */
export const FAIL = sec(0.9);
/** Обвал: сколько всего и за сколько волна породы проходит участок сверху вниз. */
export const FALL = sec(1.7);
export const FALL_SWEEP = sec(1.2);

/** Доля чужих кусков: до первой — чистая плавка, до второй — похуже, дальше — брак. */
export const CLEAN = 0.05;
export const SPOILED = 0.15;
/** Сколько слитков даёт бункер при чистой плавке и при грязной. */
export const GAIN = { clean: 4, dirty: 3 } as const;
/** Сталь идёт в запас железа. */
const metalOf = (takes: Plan['hoppers'][number]['takes']): Material => (takes === 'steel' ? 'iron' : takes);
/** Что участок даст при чистой плавке. */
export const promise = (p: Plan): { of: Material; n: number }[] => p.hoppers.filter((h) => h.takes !== 'coal').map((h) => ({ of: metalOf(h.takes), n: GAIN.clean }));
/** Столько шагов ничего не движется — значит, всё улеглось. */
const SETTLED = 70;
/** С устройствами игра ждёт дольше: вдруг игрок ещё думает, что взорвать. */
const PONDER = sec(6);

export const PHASES = ['play', 'fail', 'fall', 'melt', 'done'] as const;
export type MinePhase = (typeof PHASES)[number];
/** Почему обвал: кнопка, не хватит материала, брак в бункере, сломалась кирка. */
export type Reason = 'button' | 'short' | 'spoiled' | 'pick';

export type MineEvent =
  | { type: 'full'; section: number; hopper: number }
  /** first — слиток отсюда ещё не уезжал: награда даётся один раз. */
  | { type: 'done'; section: number; first: boolean }
  | { type: 'gate' | 'fuse' | 'blast'; section: number; device: number }
  /** Свой инструмент игрока: крепь встала, заряд подожжён, заряд взорван. Место — в клетках участка. */
  | { type: 'shore' | 'lit' | 'boom'; section: number; x: number; y: number }
  | { type: 'find'; section: number; of: string }
  | { type: 'fail' | 'fall' | 'ready' | 'melt'; section: number };

export interface SavedSection {
  cells: string;
  step: number;
  phase: MinePhase;
  t: number;
  still: number;
  dug: number;
  reason: Reason;
  won: boolean;
  found?: boolean;
  hoppers: [full: boolean, good: number, bad: number][];
  devices?: number[];
  props?: [x: number, y: number][];
  bombs?: [x: number, y: number, left: number][];
  tough?: boolean;
  /** Отпечаток раскладки. Участок в игре переделали — старые клетки к нему не подходят. */
  plan?: number;
}

/** Отпечаток всего, что влияет на клетки участка. */
function stamp({ hoppers, deposits, boulders, bands, devices, seed }: Plan): number {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify([hoppers, deposits, boulders, bands, devices, seed])) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

/** Живой участок: физика, счёт бункеров, плавка и обвал. */
export class MineSection {
  readonly grid: SandGrid;
  readonly veins: readonly Vein[];
  readonly hoppers: Hopper[];
  /** Состояние устройств: люк 0 или 1, у динамита — сколько ещё горит фитиль, у разделителя — куда наклонена створка. */
  readonly devices: number[];
  phase: MinePhase = 'play';
  /** Шаги с начала фазы. */
  t = 0;
  /** Сколько клеток породы выбито с последнего обвала. */
  dug = 0;
  reason: Reason = 'button';
  /** Слиток отсюда уже уехал наверх. Остаётся и после нового обвала. */
  won = false;
  /** Находка откопана. Обвал её обратно не прячет. */
  found = false;
  /** Прибавка к прочности кирки в процентах. Её даёт кузница. */
  boost = 0;
  /** Крепкая кирка: держит на половину дольше, пока участок не пройден. */
  tough = false;
  /** Крепи, которые поставил игрок. */
  props: [x: number, y: number][] = [];
  /** Его заряды и сколько им гореть. */
  bombs: [x: number, y: number, left: number][] = [];
  private still = 0;
  /** Нетронутый участок: им обвал засыпает поле. */
  private fresh: Uint8Array | null = null;
  private packed: { at: number; text: string } | null = null;

  constructor(
    readonly plan: Plan,
    readonly index = 0,
    private readonly emit: (e: MineEvent) => void = () => undefined,
  ) {
    const b = build(plan);
    this.grid = new SandGrid(b.g, SIZE);
    this.hoppers = b.hoppers;
    this.veins = b.veins;
    this.devices = (plan.devices ?? []).map(initial);
    this.count();
    for (const h of this.hoppers) h.full = h.good >= h.need;
  }

  /** Сколько клеток берёт кирка вместе с прибавкой кузницы. */
  get pick(): number {
    return this.plan.pick + Math.floor((this.plan.pick * (this.boost + (this.tough ? 50 : 0))) / 100);
  }

  /** Сколько прочности осталось у кирки, 0..1. */
  get pickLeft(): number {
    return Math.max(0, 1 - this.dug / this.pick);
  }

  /** Кирка снова целая. */
  mend(): boolean {
    if (this.phase !== 'play' || this.won || !this.dug) return false;
    this.dug = 0;
    return true;
  }

  tick(): void {
    this.t++;
    if (this.devices.length && this.phase !== 'fall') this.work();
    if (this.bombs.length && this.phase !== 'fall') this.burn();
    switch (this.phase) {
      case 'play':
        this.grid.tick();
        this.still = this.grid.moved < 2 ? this.still + 1 : 0;
        if (this.grid.step % 8 === 0) this.judge();
        break;
      case 'fail':
        this.grid.tick();
        if (this.t >= FAIL) this.enter('fall');
        break;
      case 'fall':
        this.fall();
        break;
      case 'melt':
        this.grid.tick();
        if (this.t >= MELT.drain && this.t % 5 === 0) this.drain();
        if (this.t >= MELT.end) this.enter('done');
        break;
      case 'done':
        this.grid.tick();
        // Дно бункеров открыто: остатки из ходов досыпаются в печь и не копятся.
        if (this.t % 5 === 0) this.drain();
        break;
    }
  }

  /** Возвращает, сколько клеток породы выбито. */
  dig(x0: number, y0: number, x1: number, y1: number): number {
    if (this.phase !== 'play' && this.phase !== 'done') return 0;
    const [ax, ay, bx, by] = [x0, y0, x1, y1].map((v) => Math.round(v * 16) / 16);
    const n = this.grid.carve(ax, ay, bx, by, this.phase === 'done' ? 1e9 : this.pick - this.dug);
    if (n) this.still = 0;
    if (this.phase === 'play') this.dug += n;
    if (n) this.look();
    return n;
  }

  /** Насколько находка очищена от породы, 0..1. */
  get bared(): number {
    const f = this.plan.find;
    if (!f) return 0;
    let [all, open] = [0, 0];
    for (let y = -FIND; y <= FIND; y++) {
      for (let x = -FIND; x <= FIND; x++) {
        if (x * x + y * y > FIND * FIND) continue;
        all++;
        if (this.grid.g[(f.cy + y) * W + f.cx + x] !== DIRT) open++;
      }
    }
    return open / all;
  }

  /** Не показалась ли находка? Хватит, если её очистили наполовину. */
  private look(): void {
    if (!this.plan.find || this.found || this.bared < 0.5) return;
    this.found = true;
    this.emit({ type: 'find', section: this.index, of: this.plan.find.of });
  }

  /** Тап по устройству. Люк открывается и закрывается, у динамита загорается фитиль. */
  tap(i: number): boolean {
    const d = this.plan.devices?.[i];
    if (!d || d.kind === 'split' || this.phase !== 'play') return false;
    if (d.kind === 'gate') {
      this.devices[i] = 1 - this.devices[i];
      swing(this.grid, d, !!this.devices[i]);
    } else {
      if (this.devices[i]) return false;
      this.devices[i] = FUSE;
    }
    this.still = 0;
    this.emit({ type: d.kind === 'gate' ? 'gate' : 'fuse', section: this.index, device: i });
    return true;
  }

  /** Устройство под пальцем: ближайшее, но не дальше near клеток. */
  deviceAt(x: number, y: number, near = 13): number {
    let [best, at] = [near, -1];
    this.plan.devices?.forEach((d, i) => {
      if (d.kind === 'split' || this.devices[i] === SPENT) return;
      // По люку удобно попадать и вдоль полка.
      const dx = Math.max(0, Math.abs(x - d.cx) - (d.kind === 'gate' ? HATCH : 0));
      const far = Math.sqrt(dx * dx + (y - d.y) ** 2);
      if (far < best) [best, at] = [far, i];
    });
    return at;
  }

  /** Встанет ли здесь крепь или заряд. */
  fits(tool: 'prop' | 'charge' | 'pick', x: number, y: number): boolean {
    if (this.phase !== 'play') return false;
    if (tool === 'charge') return y >= 6 && y <= CAVE - 12 && x >= 6 && x <= SHAFT - 6;
    return tool === 'pick' || (y >= 6 && y <= CAVE - 10 && x >= PROP.half + 2 && x <= SHAFT - PROP.half - 2 && fits(this.grid.g, x, y));
  }

  /** Поставить крепь поперёк хода. */
  shore(x: number, y: number): boolean {
    if (!this.fits('prop', x, y)) return false;
    shore(this.grid, x, y);
    this.props.push([x, y]);
    this.still = 0;
    this.emit({ type: 'shore', section: this.index, x, y });
    return true;
  }

  /** Заложить свой заряд. */
  charge(x: number, y: number): boolean {
    if (!this.fits('charge', x, y)) return false;
    this.bombs.push([x, y, FUSE]);
    this.still = 0;
    this.emit({ type: 'lit', section: this.index, x, y });
    return true;
  }

  private burn(): void {
    this.still = 0;
    for (const b of this.bombs) {
      if (--b[2]) continue;
      blast(this.grid, b[0], b[1], CAVE - 6);
      this.emit({ type: 'boom', section: this.index, x: b[0], y: b[1] });
      this.look();
    }
    this.bombs = this.bombs.filter((b) => b[2] > 0);
  }

  private work(): void {
    this.plan.devices!.forEach((d, i) => {
      if (d.kind === 'charge' && this.devices[i] > 0) {
        this.still = 0;
        if (--this.devices[i]) return;
        this.devices[i] = SPENT;
        blast(this.grid, d.cx, d.y, CAVE - 6);
        this.emit({ type: 'blast', section: this.index, device: i });
        this.look();
      }
      if (d.kind === 'split' && this.grid.step % SPLIT.swing === 0 && flowing(this.grid.g, d.cx, d.y)) {
        flip(this.grid, d.cx, d.y, this.devices[i]);
        this.devices[i] = 1 - this.devices[i];
      }
    });
  }

  /** Засыпать участок заново. Во время плавки нельзя: слиток уже льётся. */
  collapse(): boolean {
    if (this.phase === 'melt' || this.phase === 'fall') return false;
    this.reason = 'button';
    this.enter('fall');
    return true;
  }

  /** Тап во время плавки: сразу к готовому слитку. */
  skip(): boolean {
    if (this.phase !== 'melt') return false;
    this.t = Math.max(this.t, MELT.end - 1);
    return true;
  }

  /** Сколько слитков дал участок: по одному числу на бункер, топка не считается. Сталь идёт в запас железа. */
  gains(): { of: Material; n: number }[] {
    return this.hoppers.filter((h) => h.takes !== 'coal').map((h) => ({ of: metalOf(h.takes), n: h.bad <= h.need * CLEAN ? GAIN.clean : GAIN.dirty }));
  }

  /** Досыпать бункеры до риски и начать плавку. Кнопка стенда. */
  fillAndMelt(): void {
    if (this.phase === 'melt') return;
    const rnd = seeded(this.grid.step + 1);
    for (const h of this.hoppers) {
      const parts = PARTS[h.takes];
      for (const k of h.cells) if (k >= h.line * W && !this.grid.g[k]) this.grid.g[k] = cellOf(parts[rnd() < parts[0][1] ? 0 : 1][0], (rnd() * 32) | 0);
      h.full = true;
    }
    this.grid.wakeAll();
    this.count();
    this.enter('melt');
  }

  private enter(phase: MinePhase): void {
    this.phase = phase;
    this.t = 0;
    this.still = 0;
    const section = this.index;
    if (phase === 'done') {
      const first = !this.won;
      this.won = true;
      this.tough = false;
      this.emit({ type: 'done', section, first });
    } else this.emit({ type: phase === 'play' ? 'ready' : phase, section });
  }

  private lose(reason: Reason): void {
    this.reason = reason;
    this.enter('fail');
  }

  private count(): void {
    const g = this.grid.g;
    for (const h of this.hoppers) {
      const have = MATERIALS.map(() => 0);
      let all = 0;
      for (const k of h.cells) {
        const m = materialOf(g[k]);
        if (m < 0) continue;
        have[m]++;
        all++;
      }
      h.good = 0;
      const parts = PARTS[h.takes];
      // В шихте материал, которого больше положенной доли, — уже брак. Долю считаем от полного бункера.
      for (const [of, k] of parts) {
        const n = have[MATERIALS.indexOf(of)];
        h.good += parts.length > 1 ? Math.min(n, Math.floor(Math.max(h.need, all) * Math.min(1, k * SLACK))) : n;
      }
      h.bad = all - h.good;
    }
  }

  private judge(): void {
    this.count();
    this.hoppers.forEach((h, i) => {
      if (h.full || h.good + h.bad < h.need) return;
      h.full = true;
      this.emit({ type: 'full', section: this.index, hopper: i });
    });
    if (this.hoppers.some((h) => h.bad > h.need * SPOILED)) return this.lose('spoiled');
    // Печь разгорается от угля, поэтому без полной топки плавки нет.
    if (this.hoppers.every((h) => h.full)) return this.enter('melt');
    if (this.still <= SETTLED) return;
    if (this.short()) return this.lose('short');
    if (this.dug >= this.pick && (this.still > PONDER || !this.idle())) this.lose('pick');
  }

  /** Осталось ли что нажать: нетронутый динамит или закрытый люк. */
  private idle(): boolean {
    return !!this.plan.devices?.some((d, i) => d.kind !== 'split' && this.devices[i] === 0);
  }

  /** В породе осталось меньше, чем ещё нужно бункерам. */
  private short(): boolean {
    const g = this.grid.g;
    const have = MATERIALS.map(() => 0);
    for (let k = 0; k < CAVE * W; k++) if (g[k] >= LOOSE) have[materialOf(g[k])]++;
    return MATERIALS.some((name, m) => {
      const want = this.hoppers.reduce((n, h) => {
        if (h.full) return n;
        if (h.takes === name) return n + h.need - h.good - h.bad;
        if (h.takes !== 'steel') return n;
        // Шихте хватит и меньшей доли: остальное доберёт второй материал.
        const other = PARTS.steel.find(([of]) => of !== name);
        const part = PARTS.steel.find(([of]) => of === name);
        if (!part || !other) return n;
        const got = h.cells.reduce((k, c) => k + (materialOf(g[c]) === m ? 1 : 0), 0);
        return n + Math.max(0, Math.floor(h.need * (1 - other[1] * SLACK - SPOILED)) - got);
      }, 0);
      return want > have[m];
    });
  }

  /** Порода осыпается волной сверху вниз: за фронтом участок уже такой, каким был. */
  private fall(): void {
    if (!this.fresh) {
      this.fresh = build(this.plan).g;
      this.props = [];
      this.bombs = [];
      this.plan.devices?.forEach((d, i) => (this.devices[i] = initial(d)));
    }
    const row = (t: number): number => Math.min(ROWS, Math.floor((t * ROWS) / FALL_SWEEP));
    const [from, to] = [row(this.t - 1), row(this.t)];
    if (to > from) {
      this.grid.g.set(this.fresh.subarray(from * W, to * W), from * W);
      this.grid.wakeAll();
    }
    if (this.t < FALL) return;
    this.fresh = null;
    this.dug = 0;
    this.count();
    for (const h of this.hoppers) h.full = h.good >= h.need;
    this.enter('play');
  }

  /** Строка, до которой дошёл обвал. */
  get front(): number {
    return this.phase === 'fall' ? Math.min(ROWS, (this.t * ROWS) / FALL_SWEEP) : 0;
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
        this.grid.changes++;
      }
    }
  }

  /** Всё, кроме клеток, что отличает участок от нетронутого. */
  get marks(): number[] {
    return [this.grid.step, this.dug, this.t, this.still, +this.won, PHASES.indexOf(this.phase), ...this.hoppers.flatMap((h) => [+h.full, h.good, h.bad]), ...this.devices, ...this.props.flat(), ...this.bombs.flat(), ...(this.tough ? [1] : [])];
  }

  save(): SavedSection {
    // Старые участки спят и не меняются: сжимаем их один раз.
    if (this.packed?.at !== this.grid.changes) this.packed = { at: this.grid.changes, text: pack(this.grid.g) };
    return {
      cells: this.packed.text,
      step: this.grid.step,
      phase: this.phase,
      t: this.t,
      still: this.still,
      dug: this.dug,
      reason: this.reason,
      won: this.won,
      ...(this.found ? { found: true } : {}),
      hoppers: this.hoppers.map((h) => [h.full, h.good, h.bad]),
      ...(this.devices.length ? { devices: [...this.devices] } : {}),
      ...(this.props.length ? { props: structuredClone(this.props) } : {}),
      ...(this.bombs.length ? { bombs: structuredClone(this.bombs) } : {}),
      ...(this.tough ? { tough: true } : {}),
      plan: stamp(this.plan),
    };
  }

  /** Участок переделали после сохранения? В старых сохранениях отпечатка нет, там сверяем стенки бункеров и валуны. */
  private changed(d: SavedSection, saved: Uint8Array): boolean {
    if (d.plan !== undefined) return d.plan !== stamp(this.plan);
    if (d.hoppers.length !== this.hoppers.length || this.devices.length) return true;
    return this.grid.g.some((c, k) => (c === STONE || c === WALL) !== (saved[k] === STONE || saved[k] === WALL));
  }

  /** Если участок с тех пор переделали, он остаётся нетронутым, но слиток второй раз не даёт. */
  restore(d: SavedSection): void {
    this.won = d.won;
    this.found = !!d.found;
    const cells = new Uint8Array(this.grid.g.length);
    if (!PHASES.includes(d.phase)) throw new Error('Битое сохранение');
    unpack(d.cells, cells);
    if (this.changed(d, cells)) return;
    this.grid.g.set(cells);
    this.grid.step = d.step;
    this.grid.wakeAll();
    this.phase = d.phase;
    this.t = d.t;
    this.still = d.still;
    this.dug = d.dug;
    this.reason = d.reason;
    this.hoppers.forEach((h, i) => ([h.full, h.good, h.bad] = d.hoppers[i]));
    d.devices?.forEach((v, i) => (this.devices[i] = v));
    this.props = structuredClone(d.props ?? []);
    this.bombs = structuredClone(d.bombs ?? []);
    this.tough = !!d.tough;
  }
}

// Клетки сжимаются парами «сколько подряд, значение» и кодируются в base64.
function pack(g: Uint8Array): string {
  let out = '';
  for (let i = 0; i < g.length; ) {
    let n = 1;
    while (n < 255 && i + n < g.length && g[i + n] === g[i]) n++;
    out += String.fromCharCode(n, g[i]);
    i += n;
  }
  return btoa(out);
}

function unpack(text: string, g: Uint8Array): void {
  const raw = atob(text);
  let i = 0;
  for (let k = 0; k < raw.length; k += 2) {
    const n = raw.charCodeAt(k);
    if (i + n > g.length) throw new Error('Битое сохранение');
    g.fill(raw.charCodeAt(k + 1), i, i + n);
    i += n;
  }
  if (i !== g.length) throw new Error('Битое сохранение');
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
  pick: 9000,
  solution: [
    [[46, 56], [20, 104], [22, 146], [30, 190]],
    [[118, 72], [146, 104], [148, 146], [140, 190]],
    [[68, 136], [78, 160], [85, 190]],
  ],
  seed: 4,
};

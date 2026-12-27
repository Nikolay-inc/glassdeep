/** Непрерывный мир: участки один под другим, сон, прилив, плавка, сохранение. */

import { SECTIONS, buildSection, type Mould, type Pocket } from './layouts';
import { DIG_BOTTOM, EMPTY, H, SAND, STEPS_PER_SECOND, SandGrid, W, WALL, sandColor } from './sand';

export const WORLD_H = H * SECTIONS;
export const CELLS_PER_METRE = 10;

const sec = (t: number): number => Math.round(t * STEPS_PER_SECOND);
/** Плавка: сколько всего и когда песок становится стеклом. */
export const MELT = sec(2.3);
export const MELT_GLASS = sec(1.2);
/** Пауза перед приливом, чтобы игрок увидел причину. */
export const FAIL = sec(0.9);
/** Прилив: сколько всего и когда вода накрыла участок целиком. */
export const TIDE = sec(1.6);
export const TIDE_PEAK = sec(0.8);

export const CLEAN = 0.05;
export const CLOUDY = 0.15;
const SETTLED = 70;

const PHASES = ['play', 'fail', 'melt', 'tide', 'done'] as const;
export type Phase = (typeof PHASES)[number];
/** Почему пришёл прилив: кнопка, не хватит песка, мутное стекло, кончилась лопата. */
export type Reason = 'button' | 'sand' | 'cloudy' | 'shovel';

export type WorldEvent =
  | { type: 'full'; section: number; mould: number }
  | { type: 'fail' | 'tide' | 'refilled' | 'melt' | 'glass' | 'done'; section: number };

/** Запись ввода: [шаг, команда, ...числа]. */
export type Op =
  | [step: number, op: 'dig', x0: number, y0: number, x1: number, y1: number]
  | [step: number, op: 'tide']
  | [step: number, op: 'skip']
  | [step: number, op: 'awake', mask: number];

export class Section {
  readonly grid: SandGrid;
  moulds: Mould[];
  pockets: Pocket[];
  caveLeft: number;
  /** Запас лопаты и сколько потрачено, в клетках. */
  shovel: number;
  dug = 0;
  phase: Phase = 'play';
  /** Шаги с начала фазы. */
  t = 0;
  still = 0;
  reason: Reason = 'button';
  /** Стекло отсюда уже уехало в город. Остаётся и после повторного прилива. */
  won = false;

  constructor(
    readonly index: number,
    cells: Uint8Array,
    private readonly emit: (e: WorldEvent) => void,
  ) {
    const b = buildSection(index);
    cells.set(b.g);
    this.grid = new SandGrid(cells);
    this.moulds = b.moulds;
    this.pockets = b.pockets;
    this.shovel = b.shovel;
    this.caveLeft = b.caveLeft;
  }

  get shovelLeft(): number {
    return Math.max(0, 1 - this.dug / this.shovel);
  }

  tick(): void {
    this.grid.tick();
    this.t++;
    switch (this.phase) {
      case 'play':
        this.still = this.grid.moved < 2 ? this.still + 1 : 0;
        if (this.grid.step % 8 === 0) this.judge();
        break;
      case 'fail':
        if (this.t >= FAIL) this.enter('tide');
        break;
      case 'tide':
        if (this.t === TIDE_PEAK) this.refill();
        if (this.t >= TIDE) this.enter('play');
        break;
      case 'melt':
        if (this.t === MELT_GLASS) this.glass();
        if (this.t >= MELT) this.finish();
        break;
      case 'done':
        break;
    }
  }

  enter(phase: Phase, reason?: Reason): void {
    this.phase = phase;
    this.t = 0;
    this.still = 0;
    if (reason) this.reason = reason;
    if (phase === 'fail' || phase === 'tide' || phase === 'melt') this.emit({ type: phase, section: this.index });
  }

  count(): void {
    const g = this.grid.g;
    for (const m of this.moulds) {
      let good = 0;
      let bad = 0;
      for (const k of m.cells) {
        const c = g[k];
        if (c < SAND) continue;
        if (sandColor(c) === m.color) good++;
        else bad++;
      }
      m.good = good;
      m.bad = bad;
    }
  }

  private judge(): void {
    this.count();
    this.moulds.forEach((m, i) => {
      if (m.full || m.good + m.bad < m.need) return;
      m.full = true;
      this.emit({ type: 'full', section: this.index, mould: i });
    });
    if (this.moulds.some((m) => m.bad > m.need * CLOUDY)) return this.enter('fail', 'cloudy');
    if (this.moulds.every((m) => m.full)) return this.enter('melt');
    if (this.still <= SETTLED) return;
    if (this.sandIsShort()) return this.enter('fail', 'sand');
    if (this.dug >= this.shovel) this.enter('fail', 'shovel');
  }

  private sandIsShort(): boolean {
    const g = this.grid.g;
    const have = [0, 0, 0];
    for (let k = 0; k < DIG_BOTTOM * W; k++) if (g[k] >= SAND) have[sandColor(g[k])]++;
    return have.some((n, color) => {
      const want = this.moulds.reduce((a, m) => a + (m.color === color && !m.full ? m.need - m.good - m.bad : 0), 0);
      return want > n;
    });
  }

  /** Песок в формах стал стеклом: полость твёрдая, пока стекло не уедет. */
  private glass(): void {
    for (const m of this.moulds) for (const k of m.cells) this.grid.g[k] = WALL;
    this.grid.wakeAll();
    this.emit({ type: 'glass', section: this.index });
  }

  private finish(): void {
    const g = this.grid.g;
    for (const m of this.moulds) for (const k of [...m.cells, ...m.walls]) g[k] = EMPTY;
    this.grid.wakeAll();
    this.won = true;
    this.enter('done');
    this.emit({ type: 'done', section: this.index });
  }

  private refill(): void {
    const b = buildSection(this.index);
    this.grid.g.set(b.g);
    this.grid.wakeAll();
    this.moulds = b.moulds;
    this.pockets = b.pockets;
    this.dug = 0;
    this.emit({ type: 'refilled', section: this.index });
  }
}

interface SavedSection {
  cells: string;
  step: number;
  phase: Phase;
  t: number;
  still: number;
  dug: number;
  reason: Reason;
  won: boolean;
  full: boolean[];
}

export interface SavedWorld {
  v: 1;
  step: number;
  awake: number;
  deep: number;
  sections: SavedSection[];
}

export class World {
  /** Все участки подряд: одна текстура на весь мир. */
  readonly cells = new Uint8Array(W * WORLD_H);
  readonly sections: Section[];
  step = 0;
  /** Битовая маска участков, которые считаются. Остальные спят. */
  awake = 1;
  /** Самая нижняя достигнутая строка мира. */
  deep = 0;
  events: WorldEvent[] = [];
  /** Если задан, сюда пишется весь ввод. */
  record: Op[] | null = null;

  constructor() {
    this.sections = Array.from(
      { length: SECTIONS },
      (_, i) => new Section(i, this.cells.subarray(i * W * H, (i + 1) * W * H), (e) => this.onEvent(e)),
    );
  }

  /** Самый глубокий открытый участок: на нём сейчас работает игрок. */
  get current(): number {
    const i = this.sections.findIndex((s) => !s.won);
    return i < 0 ? SECTIONS - 1 : i;
  }

  get allWon(): boolean {
    return this.sections.every((s) => s.won);
  }

  get depthMetres(): number {
    return Math.floor(this.deep / CELLS_PER_METRE);
  }

  isAwake(i: number): boolean {
    return (this.awake >> i & 1) === 1;
  }

  get moved(): number {
    return this.sections.reduce((a, s) => a + (this.isAwake(s.index) ? s.grid.moved : 0), 0);
  }

  get activeBlocks(): number {
    return this.sections.reduce((a, s) => a + (this.isAwake(s.index) ? s.grid.activeBlocks : 0), 0);
  }

  tick(): void {
    this.step++;
    for (const s of this.sections) if (this.isAwake(s.index)) s.tick();
  }

  setAwake(mask: number): void {
    if (mask === this.awake) return;
    this.awake = mask;
    this.record?.push([this.step, 'awake', mask]);
  }

  /** Копает линию в клетках мира. Возвращает, сколько клеток вынуто. */
  dig(x0: number, y0: number, x1: number, y1: number): number {
    // Шестнадцатые доли клетки: запись короче, а результат тот же при повторе.
    const [ax, ay, bx, by] = [x0, y0, x1, y1].map((v) => Math.round(v * 16) / 16);
    this.record?.push([this.step, 'dig', ax, ay, bx, by]);
    let total = 0;
    for (let i = 0; i <= this.current; i++) {
      const s = this.sections[i];
      if (s.phase !== 'play' && s.phase !== 'done') continue;
      const n = s.grid.carve(ax, ay - i * H, bx, by - i * H, s.shovel - s.dug);
      if (!n) continue;
      s.dug += n;
      s.still = 0;
      total += n;
      this.deep = Math.max(this.deep, i * H + s.grid.lowest + 1);
    }
    return total;
  }

  /** Прилив по кнопке: всегда на текущем участке, пройденные ходы не трогает. */
  tide(): boolean {
    const s = this.sections[this.current];
    if (s.phase === 'melt' || s.phase === 'tide') return false;
    this.record?.push([this.step, 'tide']);
    s.enter('tide', 'button');
    return true;
  }

  /** Тап во время плавки: первый — сразу к стеклу, второй — сразу к отправке. */
  skipMelt(): void {
    const s = this.sections[this.current];
    if (s.phase !== 'melt') return;
    this.record?.push([this.step, 'skip']);
    s.t = (s.t < MELT_GLASS ? MELT_GLASS : MELT) - 1;
  }

  takeEvents(): WorldEvent[] {
    const e = this.events;
    if (e.length) this.events = [];
    return e;
  }

  private onEvent(e: WorldEvent): void {
    this.events.push(e);
    if (e.type === 'done') this.deep = Math.max(this.deep, (e.section + 1) * H);
  }

  /** Отпечаток всего состояния мира. */
  hash(): string {
    let h = 0x811c9dc5;
    const mix = (v: number): void => {
      h = Math.imul(h ^ (v & 255), 0x01000193);
      h = Math.imul(h ^ (v >>> 8 & 0xffff), 0x01000193);
    };
    for (const c of this.cells) h = Math.imul(h ^ c, 0x01000193);
    for (const s of this.sections) {
      for (const v of [s.grid.step, s.dug, s.t, s.still, s.won ? 1 : 0, PHASES.indexOf(s.phase), ...s.moulds.map((m) => (m.full ? 1 : 0))]) mix(v);
    }
    for (const v of [this.step, this.deep, this.awake]) mix(v);
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  save(): SavedWorld {
    return {
      v: 1,
      step: this.step,
      awake: this.awake,
      deep: this.deep,
      sections: this.sections.map((s) => ({
        cells: pack(s.grid.g),
        step: s.grid.step,
        phase: s.phase,
        t: s.t,
        still: s.still,
        dug: s.dug,
        reason: s.reason,
        won: s.won,
        full: s.moulds.map((m) => m.full),
      })),
    };
  }

  /** Восстанавливает мир. Чужой или битый файл — ошибка, вызывающий начинает мир заново. */
  static load(d: SavedWorld): World {
    if (d?.v !== 1 || d.sections?.length !== SECTIONS) throw new Error('Неизвестный формат мира');
    const w = new World();
    w.step = d.step;
    w.awake = d.awake;
    w.deep = d.deep;
    d.sections.forEach((q, i) => {
      const s = w.sections[i];
      unpack(q.cells, s.grid.g);
      s.grid.step = q.step;
      s.phase = q.phase;
      s.t = q.t;
      s.still = q.still;
      s.dug = q.dug;
      s.reason = q.reason;
      s.won = q.won;
      s.moulds.forEach((m, j) => (m.full = q.full[j]));
      s.count();
    });
    return w;
  }
}

/** Повторяет запись ввода на новом мире до шага until. */
export function replay(ops: readonly Op[], until: number, world = new World()): World {
  let i = 0;
  while (world.step < until || (i < ops.length && ops[i][0] <= world.step)) {
    for (; i < ops.length && ops[i][0] <= world.step; i++) {
      const o = ops[i];
      if (o[1] === 'dig') world.dig(o[2], o[3], o[4], o[5]);
      else if (o[1] === 'tide') world.tide();
      else if (o[1] === 'skip') world.skipMelt();
      else world.setAwake(o[2]);
    }
    if (world.step < until) world.tick();
  }
  return world;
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

/** Непрерывный мир: участки один под другим, сон, запись ввода, сохранение. Длина не ограничена. */

import { SETS } from './finds';
import type { Material } from './materials';
import { MineSection, ROWS, promise, type MineEvent, type Plan, type SavedSection } from './mine';
import { BRUSH, STEPS_PER_SECOND } from './sand';
import { planAt } from './sections';
import { BERTHS, BUILDINGS, FORGE, INCOME, MUSEUM, NEXT_TRAIN, SET_PRIZE, affords, keeps, orderFor, type Berth, type Lot } from './town';

/** Участок — это 25 метров на счётчике. */
export const METRES = 25;

/** Запись ввода: [шаг, команда, ...числа]. */
export type Op =
  | [step: number, op: 'dig', x0: number, y0: number, x1: number, y1: number]
  | [step: number, op: 'fall']
  | [step: number, op: 'skip']
  | [step: number, op: 'tap', device: number]
  | [step: number, op: 'build', building: number]
  | [step: number, op: 'pass', seconds: number]
  | [step: number, op: 'collect', building: number]
  | [step: number, op: 'ship', berth: number]
  | [step: number, op: 'claim', set: number]
  | [step: number, op: 'awake', from: number, to: number];

export type Stock = Partial<Record<Material, number>>;

export interface SavedWorld {
  v: 2;
  step: number;
  awake: [number, number];
  deep: number;
  stock: Stock;
  finds?: string[];
  built?: number[];
  coins?: number;
  away?: number;
  since?: Record<number, number>;
  berths?: Berth[];
  sent?: number;
  claimed?: number[];
  /** Только открытые участки: остальные такие же, как в файлах. */
  sections: SavedSection[];
}

export class World {
  step = 0;
  /** Первый и последний участок, которые считаются. Остальные спят. */
  awake: [number, number] = [0, 0];
  /** Самая нижняя достигнутая строка мира. */
  deep = 0;
  /** Сколько слитков уехало наверх. */
  stock: Stock = {};
  /** Что откопано и уехало наверх, по порядку. */
  finds: string[] = [];
  /** Построенное в городе: номера из BUILDINGS в порядке стройки. */
  built: number[] = [];
  coins = 0;
  /** Сколько секунд прошло, пока игра была закрыта. */
  away = 0;
  /** Когда у каждого дома в последний раз забрали монеты. */
  since: Record<number, number> = {};
  /** Заказы у вокзала. */
  berths: Berth[] = [];
  /** Сколько поездов уже ушло. */
  sent = 0;
  /** За какие наборы находок награда уже получена. */
  claimed: number[] = [];
  events: MineEvent[] = [];
  /** Если задан, сюда пишется весь ввод. */
  record: Op[] | null = null;
  /** Самый глубокий открытый участок: на нём сейчас работает игрок. */
  current = 0;
  private readonly made: MineSection[] = [];
  /** Участки из сохранения, которые ещё не понадобились: разворачиваем их по одному, чтобы игра открывалась сразу. */
  private readonly kept: (SavedSection | undefined)[] = [];

  constructor(private readonly plans: (i: number) => Plan | null = planAt) {
    this.section(0);
  }

  /** Участок строится, когда понадобился. Ниже последнего плана — null, там сплошная порода. */
  section(i: number): MineSection | null {
    if (this.made[i]) return this.made[i];
    const plan = i < 0 ? null : this.plans(i);
    if (!plan) return null;
    const s = (this.made[i] = new MineSection(plan, i, (e) => this.on(e)));
    s.boost = this.boost;
    const q = this.kept[i];
    this.kept[i] = undefined;
    if (q) s.restore(q);
    return s;
  }

  /** Прибавка к прочности кирки в процентах. */
  private get boost(): number {
    return this.built?.includes(FORGE) ? 10 : 0;
  }

  /** Участок, на котором сейчас работает игрок. */
  get here(): MineSection {
    return this.section(this.current)!;
  }

  get metres(): number {
    return Math.floor((this.deep * METRES) / ROWS);
  }

  private get live(): MineSection[] {
    const out: MineSection[] = [];
    for (let i = Math.max(0, this.awake[0]); i <= Math.min(this.current, this.awake[1]); i++) out.push(this.section(i)!);
    return out;
  }

  get moved(): number {
    return this.live.reduce((n, s) => n + s.grid.moved, 0);
  }

  tick(): void {
    this.step++;
    for (const s of this.live) s.tick();
    if (this.berths.length && this.step % STEPS_PER_SECOND === 0) this.trains();
  }

  setAwake(from: number, to: number): void {
    if (from === this.awake[0] && to === this.awake[1]) return;
    this.awake = [from, to];
    this.record?.push([this.step, 'awake', from, to]);
  }

  /** Копает линию в клетках мира. Возвращает, сколько клеток вынуто. */
  dig(x0: number, y0: number, x1: number, y1: number): number {
    // Шестнадцатые доли клетки: запись короче, а результат тот же при повторе.
    const [ax, ay, bx, by] = [x0, y0, x1, y1].map((v) => Math.round(v * 16) / 16);
    this.record?.push([this.step, 'dig', ax, ay, bx, by]);
    let total = 0;
    const from = Math.max(0, Math.floor((Math.min(ay, by) - BRUSH) / ROWS));
    const to = Math.min(this.current, Math.floor((Math.max(ay, by) + BRUSH) / ROWS));
    for (let i = from; i <= to; i++) {
      const s = this.section(i)!;
      const n = s.dig(ax, ay - i * ROWS, bx, by - i * ROWS);
      total += n;
      if (n) this.deep = Math.max(this.deep, i * ROWS + s.grid.lowest + 1);
    }
    return total;
  }

  /** Обвал по кнопке: всегда на текущем участке, пройденные ходы не трогает. */
  collapse(): boolean {
    const step = this.step;
    if (!this.here.collapse()) return false;
    this.record?.push([step, 'fall']);
    return true;
  }

  /** Тап по устройству текущего участка. */
  tap(device: number): boolean {
    if (!this.here.tap(device)) return false;
    this.record?.push([this.step, 'tap', device]);
    return true;
  }

  /** Что с местом под постройку. */
  lot(i: number): Lot {
    if (this.built.includes(i)) return 'built';
    if (this.current + 1 < BUILDINGS[i].from) return 'closed';
    return affords(this.stock, BUILDINGS[i].price) ? 'ready' : 'poor';
  }

  /** Построить: слитки списываются сразу. */
  build(i: number): boolean {
    if (this.lot(i) !== 'ready') return false;
    this.record?.push([this.step, 'build', i]);
    for (const [of, n] of Object.entries(BUILDINGS[i].price) as [Material, number][]) this.stock[of] = this.stock[of]! - n;
    this.built.push(i);
    for (const s of this.made) if (s) s.boost = this.boost;
    if (INCOME[i]) this.since[i] = this.clock;
    this.trains();
    return true;
  }

  /** Часы мира в секундах: время игры и время без неё. */
  get clock(): number {
    return Math.floor(this.step / STEPS_PER_SECOND) + this.away;
  }

  /** Игра была закрыта столько секунд. Само ядро времени не знает, его сообщают снаружи. */
  pass(seconds: number): void {
    const s = Math.floor(seconds);
    if (!(s > 0)) return;
    this.record?.push([this.step, 'pass', s]);
    this.away += s;
    this.trains();
  }

  /** Сколько монет накопил дом и какая доля кассы полна. */
  till(i: number): { coins: number; full: number } {
    const rate = this.built.includes(i) ? (INCOME[i] ?? 0) : 0;
    const max = keeps(this.built);
    const t = Math.min(max, this.clock - (this.since[i] ?? 0));
    return { coins: Math.floor((t * rate) / 3600), full: rate ? t / max : 0 };
  }

  /** Забрать монеты у дома. Возвращает, сколько забрали. */
  collect(i: number): number {
    const { coins, full } = this.till(i);
    if (!coins) return 0;
    this.record?.push([this.step, 'collect', i]);
    this.coins += coins;
    // Недокопленная монета остаётся в кассе.
    this.since[i] = full >= 1 ? this.clock : this.since[i] + Math.ceil((coins * 3600) / INCOME[i]);
    return coins;
  }

  /** Отправить поезд с готовым заказом. Возвращает плату. */
  ship(berth: number): number {
    const b = this.berths[berth];
    if (!b || !('order' in b) || b.order.got < b.order.need) return 0;
    this.record?.push([this.step, 'ship', berth]);
    this.coins += b.order.pay;
    this.sent++;
    this.berths[berth] = { until: this.clock + NEXT_TRAIN };
    return b.order.pay;
  }

  /** Набор собран, музей стоит, а награду ещё не забрали. */
  prize(set: number): boolean {
    const { id, items } = SETS[set];
    return this.built.includes(MUSEUM) && !this.claimed.includes(set) && items.every((_, i) => this.finds.includes(`${id}_${i + 1}`));
  }

  /** Награда за полный набор. Возвращает монеты. */
  claim(set: number): number {
    if (!this.prize(set)) return 0;
    this.record?.push([this.step, 'claim', set]);
    this.claimed.push(set);
    this.coins += SET_PRIZE;
    return SET_PRIZE;
  }

  /** Поезда приходят по часам, но только если шахте ещё есть что выдать. */
  private trains(): void {
    BERTHS.forEach((of, i) => {
      if (!this.built.includes(of)) return;
      const b = (this.berths[i] ??= { until: 0 });
      if ('order' in b || b.until > this.clock) return;
      const other = this.berths[1 - i];
      const order = orderFor(i, this.ahead(), this.sent + i, other && 'order' in other ? other.order.of : undefined);
      if (order) this.berths[i] = { order };
    });
  }

  /** Слитки, которые дадут ближайшие четыре участка, если плавить чисто. */
  private ahead(): ReturnType<MineSection['gains']>[] {
    const from = this.current + +this.here.won;
    return [0, 1, 2, 3].map((k) => this.plans(from + k)).flatMap((p) => (p ? [promise(p)] : []));
  }

  /** Тап во время плавки. */
  skip(): boolean {
    if (!this.here.skip()) return false;
    this.record?.push([this.step, 'skip']);
    return true;
  }

  takeEvents(): MineEvent[] {
    const e = this.events;
    if (e.length) this.events = [];
    return e;
  }

  private on(e: MineEvent): void {
    this.events.push(e);
    if (e.type === 'find' && !this.finds.includes(e.of)) this.finds.push(e.of);
    if (e.type !== 'done' || !e.first) return;
    for (const { of, n } of this.made[e.section].gains()) {
      this.stock[of] = (this.stock[of] ?? 0) + n;
      // Слиток идёт в счёт первого заказа, которому он нужен. Город при этом ничего не теряет.
      let left = n;
      for (const b of this.berths) {
        if (!('order' in b) || b.order.of !== of) continue;
        const take = Math.min(left, b.order.need - b.order.got);
        b.order.got += take;
        left -= take;
      }
    }
    this.deep = Math.max(this.deep, (e.section + 1) * ROWS);
    if (this.plans(e.section + 1)) this.current++;
  }

  /** Отпечаток всего состояния мира. */
  hash(): string {
    let h = 0x811c9dc5;
    const mix = (v: number): void => {
      h = Math.imul(h ^ (v & 255), 0x01000193);
      h = Math.imul(h ^ (v >>> 8 & 0xffff), 0x01000193);
    };
    for (let i = 0; i <= this.current; i++) {
      const s = this.section(i)!;
      for (const c of s.grid.g) h = Math.imul(h ^ c, 0x01000193);
      s.marks.forEach(mix);
    }
    for (const v of [this.step, this.deep, this.current, ...this.awake, ...Object.entries(this.stock).sort().map(([, n]) => n)]) mix(v);
    for (const c of this.finds.join()) mix(c.charCodeAt(0));
    for (const b of this.built) mix(b + 1);
    if (this.coins || this.away || this.berths.length) for (const c of JSON.stringify([this.coins, this.away, this.since, this.berths, this.sent, this.claimed])) mix(c.charCodeAt(0));
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  save(): SavedWorld {
    return {
      v: 2,
      step: this.step,
      awake: [...this.awake],
      deep: this.deep,
      stock: { ...this.stock },
      finds: [...this.finds],
      built: [...this.built],
      coins: this.coins,
      away: this.away,
      since: { ...this.since },
      berths: structuredClone(this.berths),
      sent: this.sent,
      claimed: [...this.claimed],
      sections: Array.from({ length: this.current + 1 }, (_, i) => this.kept[i] ?? this.section(i)!.save()),
    };
  }

  /** Новый мир сразу с участка n, считая с нуля. Верхние будто уже пройдены. Для стенда и тестов. */
  static at(n: number, plans?: (i: number) => Plan | null): World {
    const w = new World(plans);
    for (let i = 0; i < n && w.section(i + 1); i++) {
      w.section(i)!.won = true;
      w.current = i + 1;
    }
    w.deep = w.current * ROWS;
    w.awake = [w.current, w.current];
    return w;
  }

  /** Восстанавливает мир. Чужой или битый файл — ошибка, вызывающий начинает мир заново. */
  static load(d: SavedWorld, plans?: (i: number) => Plan | null): World {
    if (d?.v !== 2 || !d.sections?.length) throw new Error('Неизвестный формат мира');
    const w = new World(plans);
    w.step = d.step;
    w.awake = [...d.awake];
    w.deep = d.deep;
    w.stock = { ...d.stock };
    w.finds = [...(d.finds ?? [])];
    w.built = [...(d.built ?? [])];
    w.coins = d.coins ?? 0;
    w.away = d.away ?? 0;
    w.since = { ...d.since };
    w.berths = structuredClone(d.berths ?? []);
    w.sent = d.sent ?? 0;
    w.claimed = [...(d.claimed ?? [])];
    w.made.length = 0;
    w.kept.splice(0, w.kept.length, ...d.sections);
    w.current = d.sections.length - 1;
    // Текущий участок разворачиваем сразу: если он битый, лучше узнать об этом до начала игры.
    if (!w.section(w.current)) throw new Error('Участков в игре меньше, чем в сохранении');
    // Раньше участков было меньше, и последний уже пройден: спускаемся к новому.
    if (w.here.won && w.section(w.current + 1)) w.current++;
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
      else if (o[1] === 'fall') world.collapse();
      else if (o[1] === 'skip') world.skip();
      else if (o[1] === 'tap') world.tap(o[2]);
      else if (o[1] === 'build') world.build(o[2]);
      else if (o[1] === 'pass') world.pass(o[2]);
      else if (o[1] === 'collect') world.collect(o[2]);
      else if (o[1] === 'ship') world.ship(o[2]);
      else if (o[1] === 'claim') world.claim(o[2]);
      else world.setAwake(o[2], o[3]);
    }
    if (world.step < until) world.tick();
  }
  return world;
}

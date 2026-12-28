/** Непрерывный мир: участки один под другим, сон, запись ввода, сохранение. Длина не ограничена. */

import { SETS } from './finds';
import { GOODS } from './goods';
import type { Material } from './materials';
import { GAIN, MineSection, ROWS, promise, type MineEvent, type Plan, type SavedSection } from './mine';
import { BRUSH, STEPS_PER_SECOND } from './sand';
import { CHEST_EVERY, DRIFT_FROM, DRIFT_PRIZE, GIFTS, TASK_PRIZE, TOOL_LIST, chestLoot, tasksFor, type Job, type Loot, type Task, type Tool } from './rewards';
import { dailyAt, planAt } from './sections';
import { BERTHS, BUILDINGS, FORGE, INCOME, MUSEUM, NEXT_TRAIN, SET_PRIZE, TOOLS, WORKSHOP, affords, keeps, orderFor, type Berth, type Lot } from './town';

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
  | [step: number, op: 'use', tool: number, x: number, y: number]
  | [step: number, op: 'chest']
  | [step: number, op: 'dawn', day: number]
  | [step: number, op: 'gift']
  | [step: number, op: 'reward', task: number]
  | [step: number, op: 'enter']
  | [step: number, op: 'mend']
  | [step: number, op: 'twice']
  | [step: number, op: 'rush']
  | [step: number, op: 'paid', good: number, tx: string]
  | [step: number, op: 'leave']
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
  tools?: Partial<Record<Tool, number>>;
  chests?: number;
  day?: number;
  gifts?: number;
  gifted?: boolean;
  tasks?: Task[];
  drifted?: number;
  drift?: SavedSection;
  paid?: [good: number, tx: string][];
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
  /** Инструменты в запасе. */
  tools: Partial<Record<Tool, number>> = {};
  /** Сколько сундуков уже открыто. */
  chests = 0;
  /** Какой сегодня день. Ноль — ядру ещё не сказали. */
  day = 0;
  /** Сколько наград дня уже забрали и забрали ли сегодняшнюю. */
  gifts = 0;
  gifted = false;
  tasks: Task[] = [];
  /** В какой день последний раз пройден участок дня. */
  drifted = 0;
  /** Участок дня, если игрок сейчас в нём. Он стоит на месте текущего, а тот спит. */
  drift: MineSection | null = null;
  /** Выданные покупки: товар и номер операции в магазине. По номеру видно, что одно и то же не выдаётся дважды. */
  paid: [good: number, tx: string][] = [];
  /** Слитки только что пройденного участка: их можно удвоить один раз. */
  fresh: ReturnType<MineSection['gains']> = [];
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
    return this.drift && i === this.current ? this.drift : this.own(i);
  }

  /** Участок самой шахты, даже если на его месте сейчас участок дня. */
  private own(i: number): MineSection | null {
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

  /** Сколько кусков каждого материала сдвинулось с прошлого вопроса. Нужно звуку. */
  stirred(): number[] {
    const sum = [0, 0, 0, 0, 0];
    for (const s of this.live) {
      sum.forEach((_, i) => (sum[i] += s.grid.stir[i + 1]));
      s.grid.stir.fill(0);
    }
    return sum;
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
      if (n && s !== this.drift) this.deep = Math.max(this.deep, i * ROWS + s.grid.lowest + 1);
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
    this.work('till');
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
    this.work('ship');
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

  /** Продают ли уже этот инструмент. Крепи делает мастерская. */
  sells(tool: Tool): boolean {
    return tool === 'prop' ? this.built.includes(WORKSHOP) : this.current + 1 >= TOOLS[tool].from;
  }

  /** Есть ли инструмент в запасе или хватает ли на него монет. */
  can(tool: Tool): boolean {
    return !!this.tools[tool] || (this.sells(tool) && this.coins >= TOOLS[tool].price);
  }

  /** Пустить инструмент в дело на текущем участке. x и y — клетки мира, кирке они не нужны. Нет в запасе — покупается сразу. */
  use(tool: Tool, x = 0, y = 0): boolean {
    if (!this.can(tool)) return false;
    const s = this.here;
    const [cx, cy] = [Math.round(x), Math.round(y) - this.current * ROWS];
    if (tool === 'pick') {
      if (s.tough || s.won || s.phase !== 'play') return false;
      s.tough = true;
    } else if (!(tool === 'prop' ? s.shore(cx, cy) : s.charge(cx, cy))) return false;
    this.record?.push([this.step, 'use', TOOL_LIST.indexOf(tool), Math.round(x), Math.round(y)]);
    if (this.tools[tool]) this.tools[tool]!--;
    else this.coins -= TOOLS[tool].price;
    return true;
  }

  /** Починить кирку на текущем участке. */
  mend(): boolean {
    if (!this.here.mend()) return false;
    this.record?.push([this.step, 'mend']);
    return true;
  }

  /** Удвоить слитки последней плавки. В счёт заказов вторая половина не идёт: поезд ждёт выплавленного. */
  twice(): ReturnType<MineSection['gains']> {
    const { fresh } = this;
    if (!fresh.length) return [];
    this.record?.push([this.step, 'twice']);
    for (const { of, n } of fresh) this.stock[of] = (this.stock[of] ?? 0) + n;
    this.fresh = [];
    return fresh;
  }

  /** Сколько монет не хватает кассам до полных. */
  get slack(): number {
    return this.built.reduce((n, i) => n + (INCOME[i] ? Math.floor((keeps(this.built) * INCOME[i]) / 3600) - this.till(i).coins : 0), 0);
  }

  /** Наполнить кассы всех домов. */
  rush(): boolean {
    if (!this.slack) return false;
    this.record?.push([this.step, 'rush']);
    for (const i of this.built) if (INCOME[i]) this.since[i] = this.clock - keeps(this.built);
    return true;
  }

  /** Выдать оплаченное. Эту операцию уже выдавали или товара больше нет — null. */
  buy(good: number, tx: string): Loot | null {
    const g = GOODS[good];
    if (!g || !tx || this.paid.some(([, t]) => t === tx)) return null;
    this.record?.push([this.step, 'paid', good, tx]);
    this.paid.push([good, tx]);
    this.take(g.loot);
    return g.loot;
  }

  private take({ coins = 0, tools = {} }: Loot): void {
    this.coins += coins;
    for (const [t, n] of Object.entries(tools) as [Tool, number][]) this.tools[t] = (this.tools[t] ?? 0) + n;
  }

  /** Номер сундука, который ждёт игрока, или −1. */
  get chest(): number {
    const passed = this.current + +this.own(this.current)!.won;
    return Math.floor(passed / CHEST_EVERY) > this.chests ? this.chests : -1;
  }

  openChest(): Loot | null {
    const n = this.chest;
    if (n < 0) return null;
    this.record?.push([this.step, 'chest']);
    this.chests++;
    this.take(chestLoot(n));
    return chestLoot(n);
  }

  /** Наступил день. Если часы перевели назад, ничего не меняется. */
  dawn(day: number): boolean {
    if (!(day > this.day)) return false;
    this.record?.push([this.step, 'dawn', day]);
    this.day = day;
    this.gifted = false;
    let left = 0;
    for (let i = this.current + +this.own(this.current)!.won; left < 4 && this.plans(i); i++) left++;
    this.tasks = tasksFor(day, this.built, this.current + 1, left);
    return true;
  }

  takeGift(): Loot | null {
    if (!this.day || this.gifted) return null;
    this.record?.push([this.step, 'gift']);
    const loot = GIFTS[this.gifts % GIFTS.length];
    this.gifted = true;
    this.gifts++;
    this.take(loot);
    return loot;
  }

  /** Сделано ли задание, за которое ещё не заплатили. */
  due(i: number): boolean {
    const t = this.tasks[i];
    return !!t && !t.paid && t.got >= t.need;
  }

  /** Плата за задание. Возвращает монеты. */
  reward(i: number): number {
    if (!this.due(i)) return 0;
    this.record?.push([this.step, 'reward', i]);
    const t = this.tasks[i];
    t.paid = true;
    this.coins += TASK_PRIZE[t.job];
    return TASK_PRIZE[t.job];
  }

  private work(job: Job): void {
    for (const t of this.tasks) if (t.job === job) t.got = Math.min(t.need, t.got + 1);
  }

  /** Открыт ли сегодня участок дня. */
  get drifts(): boolean {
    return this.day > 0 && this.current + 1 >= DRIFT_FROM && this.drifted !== this.day;
  }

  /** Уйти в участок дня. Свой участок засыпает как есть. */
  enter(): boolean {
    if (this.drift || !this.drifts || this.here.phase === 'melt') return false;
    this.record?.push([this.step, 'enter']);
    this.drift = this.side();
    return true;
  }

  leave(): boolean {
    if (!this.drift) return false;
    this.record?.push([this.step, 'leave']);
    this.drift = null;
    return true;
  }

  private side(): MineSection {
    const s = new MineSection(dailyAt(this.day), this.current, (e) => {
      this.events.push(e);
      if (e.type !== 'done' || !e.first) return;
      this.drifted = this.day;
      this.coins += DRIFT_PRIZE;
      this.work('drift');
    });
    s.boost = this.boost;
    return s;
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
    const from = this.current + +this.own(this.current)!.won;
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
    this.work('mine');
    const gains = (this.fresh = this.made[e.section].gains());
    if (gains.every(({ n }) => n === GAIN.clean)) this.work('clean');
    for (const { of, n } of gains) {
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
    // Сундук всегда кладёт инструмент, поэтому отдельно спрашивать про него не нужно.
    if (this.day || Object.keys(this.tools).length) for (const c of JSON.stringify([this.tools, this.chests, this.day, this.gifts, this.gifted, this.tasks, this.drifted, !!this.drift])) mix(c.charCodeAt(0));
    for (const c of this.paid.join()) mix(c.charCodeAt(0));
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
      tools: { ...this.tools },
      chests: this.chests,
      day: this.day,
      gifts: this.gifts,
      gifted: this.gifted,
      tasks: structuredClone(this.tasks),
      drifted: this.drifted,
      ...(this.paid.length ? { paid: this.paid.map(([g, tx]) => [g, tx] as [number, string]) } : {}),
      ...(this.drift ? { drift: this.drift.save() } : {}),
      sections: Array.from({ length: this.current + 1 }, (_, i) => this.kept[i] ?? this.own(i)!.save()),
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
    w.chests = Math.floor(w.current / CHEST_EVERY);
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
    w.tools = { ...d.tools };
    w.day = d.day ?? 0;
    w.gifts = d.gifts ?? 0;
    w.gifted = !!d.gifted;
    w.tasks = structuredClone(d.tasks ?? []);
    w.drifted = d.drifted ?? 0;
    w.paid = (d.paid ?? []).map(([g, tx]) => [g, tx]);
    w.made.length = 0;
    w.kept.splice(0, w.kept.length, ...d.sections);
    w.current = d.sections.length - 1;
    // Текущий участок разворачиваем сразу: если он битый, лучше узнать об этом до начала игры.
    if (!w.section(w.current)) throw new Error('Участков в игре меньше, чем в сохранении');
    // Раньше участков было меньше, и последний уже пройден: спускаемся к новому.
    if (w.here.won && w.section(w.current + 1)) w.current++;
    w.chests = d.chests ?? 0;
    if (d.drift) {
      w.drift = w.side();
      w.drift.restore(d.drift);
    }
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
      else if (o[1] === 'use') world.use(TOOL_LIST[o[2]], o[3], o[4]);
      else if (o[1] === 'chest') world.openChest();
      else if (o[1] === 'dawn') world.dawn(o[2]);
      else if (o[1] === 'gift') world.takeGift();
      else if (o[1] === 'reward') world.reward(o[2]);
      else if (o[1] === 'enter') world.enter();
      else if (o[1] === 'leave') world.leave();
      else if (o[1] === 'mend') world.mend();
      else if (o[1] === 'twice') world.twice();
      else if (o[1] === 'rush') world.rush();
      else if (o[1] === 'paid') world.buy(o[2], o[3]);
      else world.setAwake(o[2], o[3]);
    }
    if (world.step < until) world.tick();
  }
  return world;
}

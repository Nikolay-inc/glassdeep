import { SHAFT } from '../../core/mine';
import { BUILDINGS } from '../../core/town';
import type { World } from '../../core/world';
import { ART } from '../art';
import type { Fx, Weather } from './fx';
import type { Lamp, Thing } from './renderer';
import { INGOT } from './smelter';

type Tint = NonNullable<Thing['tint']>;

const flicker = (time: number, n: number): number => 0.94 + 0.04 * Math.sin(time * 9.1 + n * 5) + 0.03 * Math.sin(time * 14.7 + n * 11);
const LAMP = [1.75, 0.86, 0.3] as const;
/** Сумерки: дома темнее и холоднее, чем на картинке. */
const DUSK: Tint = [0.6, 0.57, 0.66, 1];

/** Копёр относительно земли. Ось шахты проходит через просвет между передними ногами. */
export const HEADFRAME = { x: SHAFT + 5 - 32.9, y: -82, w: 62.8, h: 84 } as const;

/** Дальний ряд стоит выше по склону и едет медленнее ближнего. */
const FAR = { up: 31, slow: 0.16, k: 1 } as const;

interface Site {
  /** Левый край и ширина в клетках. Город занимает от −120 до 300. */
  x: number;
  w: number;
  far?: boolean;
  tint?: Tint;
  /** Фонарь у дома: место в долях картинки и радиус света. */
  lamp?: readonly [number, number, number];
  /** Устья труб в долях картинки. */
  smoke?: readonly (readonly [number, number])[];
}

const STUB: Tint = [1.25, 1.15, 1.15, 1];
/** Где стоят постройки, по порядку из BUILDINGS. */
const SITES: Record<string, Site> = {
  house: { x: 22.5, w: 54, tint: [0.82, 0.76, 0.8, 1], lamp: [0.08, 0.56, 30], smoke: [[0.66, 0.02]] },
  canteen: { x: -31, w: 54, tint: STUB, lamp: [0.4, 0.62, 34], smoke: [[0.77, 0]] },
  workshop: { x: 208, w: 48, tint: STUB, lamp: [0.42, 0.5, 34], smoke: [[0.245, 0]] },
  store: { x: -104, w: 44, far: true, tint: STUB, lamp: [0.5, 0.6, 30] },
  station: { x: -120, w: 58, tint: STUB, lamp: [0.5, 0.2, 30] },
  forge: { x: -63, w: 40, tint: STUB, lamp: [0.4, 0.78, 34], smoke: [[0.78, 0]] },
  watertower: { x: 95, w: 34, far: true, tint: STUB, lamp: [0.5, 0.8, 26] },
  bank: { x: -4, w: 42, far: true, tint: [1.05, 0.98, 1, 1], lamp: [0.5, 0.5, 30] },
  school: { x: -54, w: 44, far: true, tint: [0.95, 0.9, 0.95, 1], lamp: [0.5, 0.66, 30] },
  museum: { x: 204, w: 46, far: true, tint: STUB, lamp: [0.5, 0.5, 34] },
  power: { x: 256, w: 52, far: true, tint: STUB, lamp: [0.5, 0.7, 40], smoke: [[0.17, 0], [0.37, 0], [0.57, 0]] },
  headframe: { x: 247, w: 54, tint: STUB, lamp: [0.5, 0.18, 46] },
};

/** Вечер и ночь сменяют друг друга за столько секунд. */
const DAY = 600;
/** Осадки: раз в сколько секунд и сколько идут. */
const FALL = { every: 540, from: 210, last: 80 } as const;
/** Огни нового копра и электростанции: номера построек. */
const [POWER, GIANT] = ['power', 'headframe'].map((id) => BUILDINGS.findIndex((b) => b.id === id));

/** Поезд стоит у вокзала носом к выезду. x — левый край. */
const TRAIN = { x: -117, w: 60, away: 100, leave: 4.2, come: 3.6, pause: 1.6 } as const;

/** Стройка по секундам: леса встали, дом поднялся, леса убрали, окна зажглись. */
export const RAISE = { frame: 0.5, walls: 3.1, clear: 3.7, end: 5 } as const;

const step = (t: number, a: number, b: number): number => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Поверхность над шахтой: небо, склон, старый копёр, плавильня, постройки в два ряда и бригадир. */
export class Town {
  things: Thing[] = [];
  lamps: Lamp[] = [];
  /** Куда ставить таблички построек: середина основания и крыша. */
  readonly tags: { x: number; y: number }[] = BUILDINGS.map(() => ({ x: 0, y: 0 }));
  /** Стук молотка: сцена озвучивает. */
  knock: () => void = () => undefined;
  /** Что сейчас строится и сколько секунд. */
  private readonly raising = new Map<number, number>();
  /** Поезд: 0 — у вокзала, 1 — уехал. to — куда он едет, wait — сколько ещё его нет. */
  private train = { at: 1, to: 1, wait: 0 };
  private smoke = 0;
  /** 0 — закат, 1 — глубокая ночь. */
  private night = 0;
  /** Снег зимой, дождь в остальное время. */
  private readonly snow = [11, 0, 1].includes(new Date().getMonth());
  private beat = 0;

  constructor(private readonly world: World, private readonly has: (name: string) => boolean) {}

  /** Началась стройка. */
  raise(i: number): void {
    this.raising.set(i, 0);
  }

  /** Поезд с заказом ушёл. Если у вокзала остался второй заказ, он вернётся. */
  depart(): void {
    this.train = { ...this.train, to: 1, wait: TRAIN.leave + TRAIN.pause };
  }

  /** 1 — глубокая ночь. */
  get dark(): number {
    return this.night;
  }

  get busy(): boolean {
    return this.raising.size > 0;
  }

  /** ground — строка земли, left — левый край экрана в клетках. */
  update(ground: number, left: number, time: number, dt: number, fx: Fx): void {
    const g = ground;
    for (const [i, t] of this.raising) {
      if (t + dt >= RAISE.end) this.raising.delete(i);
      else this.raising.set(i, t + dt);
    }
    this.smoke += dt * 11;
    const puff = Math.floor(this.smoke);
    this.smoke -= puff;

    const night = (this.night = step(0.5 - 0.5 * Math.cos((time * Math.PI * 2) / DAY), 0.1, 0.9));
    const mix = (a: number, b: number): number => a + (b - a) * night;
    // Небо почти стоит на месте: сдвигается вдесятеро медленнее города.
    this.things = [{ name: 'sky', x: left * 0.9 - 20, y: g - 262, w: 228, h: 342, self: 1, tint: [mix(1.12, 0.13), mix(1.1, 0.2), mix(1.1, 0.42), 1] }];
    // Закат светит слева, ночью вместо него луна.
    this.lamps = [{ x: left - 60, y: g - 78 - 60 * night, z: 46, radius: 250, face: 0, color: [mix(0.72, 0.09), mix(0.31, 0.13), mix(0.1, 0.24)] }];

    const off = left * FAR.slow;
    this.things.push({ name: 'slope', x: -150 + off, y: g - FAR.up - 7, w: 480, h: FAR.up + 14, tint: this.dusk([1, 1, 1, 1]), relief: 0, gloss: 0 });
    if (this.has('prop_poplar')) for (const [x, h] of [[-150, 44], [-138, 38], [41, 36], [132, 38], [139, 32], [197, 40]] as const) this.prop('prop_poplar', x + off, g - FAR.up + 2, h);
    if (this.has('prop_bush')) for (const [x, h] of [[-62, 15], [48, 13], [78, 16], [250, 14]] as const) this.prop('prop_bush', x + off, g - FAR.up + 2, h);
    BUILDINGS.forEach((_, i) => this.lot(i, true, g, off, time, dt, puff, fx));
    this.things.push({ name: 'slope', x: -170, y: g - 12, w: 520, h: 20, tint: this.dusk([0.62, 0.6, 0.62, 1]), relief: 0, gloss: 0 });

    const works = this.house('b_smelter', { x: 57, w: 88, h: 88 * ratio('b_smelter') }, g + 1.5, [1.2, 1.02, 1.02, 1], time, 1, 1);
    this.lamps.push(this.lamp(works.x + works.w * 0.46, g - 26, 2, 44, time));
    for (let n = 0; n < puff; n++) {
      // Устья труб на картинке плавильни.
      const [px, py] = Math.random() < 0.55 ? [0.228, 0.02] : [0.868, 0.005];
      fx.smoke(works.x + works.w * px, works.y + works.h * py);
    }
    BUILDINGS.forEach((_, i) => this.lot(i, false, g, 0, time, dt, puff, fx));

    // Копёр стоит над шахтой: клеть ходит между его передними ногами. Два его фонаря нарисованы на картинке, здесь только их свет.
    const { x, y, w, h } = HEADFRAME;
    this.things.push({ name: 'headframe', x, y: g + y, w, h, tint: this.dusk([0.78, 0.72, 0.76, 1]), relief: 0.8, gloss: 0.12, glow: 1.5 });
    this.lamps.push(this.lamp(x + w * 0.235, g + y + h * 0.12, 3, 30, time), this.lamp(x + w * 0.77, g + y + h * 0.12, 4, 24, time), this.lamp(x + w * 0.4, g - 30, 9, 46, time));
    for (let x0 = -122; x0 < 146; x0 += 118) {
      const k = Math.min(1, (146 - x0) / 120);
      this.things.push({ name: 'rails', x: x0, y: g - 4.6, w: 120 * k, h: 7, part: [0, 0, k, 1], tint: this.dusk(DUSK) });
    }
    this.engine(g, time, dt, puff, fx);
    this.things.push({ name: 'minecart', x: 88, y: g - 21, w: 16.8, h: 19.2, tint: [0.85, 0.76, 0.76, 1], relief: 0.7, gloss: 0.2 });
    // Бригадир ждёт у копра и дышит.
    const breath = Math.sin(time * 1.7) * 0.12;
    this.things.push({ name: 'foreman', x: 129, y: g - 21.5 - breath, w: 10.4, h: 22 + breath, tint: [1.7, 1.5, 1.45, 1], relief: 0.7, gloss: 0.1 });
    for (const [px, n] of [[79, 7], [124, 8]] as const) {
      this.things.push({ name: 'post', x: px, y: g - 27, w: 2, h: 29, part: [0, 0, 1, 0.3], tint: [0.7, 0.66, 0.66, 1] });
      this.lantern(px - 2, g - 33, n, time, 27);
    }
  }

  /** Поезд у вокзала: приезжает, ждёт заказ и увозит его. */
  private engine(g: number, time: number, dt: number, puff: number, fx: Fx): void {
    const t = this.train;
    const orders = this.world.berths.flatMap((b) => ('order' in b ? [b.order] : []));
    t.wait = Math.max(0, t.wait - dt);
    if (!t.wait) t.to = orders.length ? 0 : 1;
    const going = t.at !== t.to;
    t.at = t.to ? Math.min(1, t.at + dt / TRAIN.leave) : Math.max(0, t.at - dt / TRAIN.come);
    if (t.at >= 1 || !this.has('train')) return;
    const h = TRAIN.w * ratio('train');
    // Трогается медленно и так же плавно подъезжает.
    const x = TRAIN.x - TRAIN.away * t.at * t.at;
    const y = g - h - 2.4 + (going ? Math.sin(time * 26) * 0.12 : 0);
    // Готовый груз лежит в вагоне горкой.
    for (const o of orders) if (this.has(`ingot_${INGOT[o.of]}`)) for (let k = 0; k < Math.min(5, o.got); k++) this.things.push({ name: `ingot_${INGOT[o.of]}`, x: x + TRAIN.w * (0.61 + 0.07 * k), y: y + h * 0.24 - (k % 2) * 1.6, w: 6.4, h: 3.7, tint: this.dusk([0.9, 0.86, 0.84, 1]), relief: 0.7, gloss: 0.3 });
    this.things.push({ name: 'train', x, y, w: TRAIN.w, h, tint: this.dusk([0.72, 0.7, 0.72, 1]), relief: 0.8, gloss: 0.25, glow: 1.5 });
    this.lamps.push(this.dim(this.lamp(x - 2, y + h * 0.23, 60, 26, time), 0.6));
    if (puff && (going || Math.random() < 0.3)) fx.smoke(x + TRAIN.w * 0.125, y);
  }

  /** Что сейчас с погодой. Возвращает null, когда рисовать нечего. */
  sky(left: number, top: number, ground: number, time: number): Weather {
    const t = (time % FALL.every) - FALL.from;
    const lights = this.raising.has(GIANT) ? step(this.raising.get(GIANT)!, RAISE.clear, RAISE.end) : +this.world.built.includes(GIANT);
    return { left, top, ground, night: this.night, fall: step(t, 0, 9) * (1 - step(t, FALL.last - 12, FALL.last)), snow: this.snow, lights };
  }

  /** Ночью всё, на что не светит лампа, темнее и синее. */
  private dusk([r, g, b, a]: Tint): Tint {
    const n = this.night;
    return [r * (1 - 0.42 * n), g * (1 - 0.34 * n), b * (1 - 0.14 * n), a];
  }

  private prop(name: string, x: number, base: number, h: number): void {
    const w = h / ratio(name);
    this.things.push({ name, x: x - w / 2, y: base - h, w, h, tint: this.dusk([1.1, 1.05, 1, 1]), relief: 0.8, gloss: 0.05 });
  }

  /** Место под постройку: дом, стройка или вбитые колышки. */
  private lot(i: number, far: boolean, ground: number, off: number, time: number, dt: number, puff: number, fx: Fx): void {
    const { id } = BUILDINGS[i];
    const site = SITES[id];
    if (!!site.far !== far) return;
    const name = `b_${id}`;
    const base = far ? ground - FAR.up : ground + 1.5;
    const box = { x: site.x + off, w: site.w, h: site.w * ratio(name) };
    const state = this.world.lot(i);
    this.tags[i] = { x: box.x + box.w / 2, y: state === 'built' ? base - box.h : base - 17 };
    if (state === 'closed') return;
    const t = this.raising.get(i) ?? (state === 'built' ? Infinity : -1);
    if (t < 0) {
      // Свободный участок: брёвна и колышки ждут стройки.
      const mid = box.x + box.w / 2;
      if (this.has('prop_logs')) this.things.push({ name: 'prop_logs', x: mid - 9, y: base - 13, w: 18, h: 18 * ratio('prop_logs'), tint: STUB, relief: 0.8, gloss: 0.1 });
      for (const k of [0.08, 0.92]) this.things.push({ name: 'post', x: box.x + box.w * k - 0.7, y: base - 8, w: 1.4, h: 9, part: [0, 0, 1, 0.12], tint: [0.8, 0.75, 0.7, 1] });
      return;
    }
    if (!this.has(name)) return;
    const up = step(t, RAISE.frame, RAISE.walls);
    const dim: Tint = far ? [0.8, 0.8, 0.88, 1] : [1, 1, 1, 1];
    const tint = (site.tint ?? STUB).map((v, k) => v * dim[k]) as unknown as Tint;
    const lit = step(t, RAISE.clear, RAISE.end - 0.5);
    const at = this.house(name, box, base, tint, time, i + 10, up, lit);
    if (t < RAISE.clear + 0.4) this.scaffold(at, base, step(t, 0, RAISE.frame), 1 - step(t, RAISE.walls + 0.2, RAISE.clear + 0.4));
    if (t < RAISE.walls) this.work(at, base, up, dt, fx);
    if (site.lamp && lit > 0) {
      const [px, py, radius] = site.lamp;
      const l = this.lamp(at.x + at.w * px, at.y + at.h * py, i + 20, radius, time);
      this.lamps.push(this.dim(l, lit));
    }
    // У каждого дома свой уличный фонарь: город светлеет с каждой стройкой.
    if (lit > 0 && this.has('prop_lamp')) {
      const h = far ? 19 : 25;
      const post = box.x + box.w + (far ? 2 : 1);
      this.things.push({ name: 'prop_lamp', x: post - h / ratio('prop_lamp') / 2, y: base - h, w: h / ratio('prop_lamp'), h, tint: this.dusk([1.3, 1.2, 1.1, 1]), relief: 0.6, glow: 2.4 * lit });
      const l = this.lamp(post, base - h * 0.84, i + 40, far ? 22 : 27, time);
      this.lamps.push(this.dim(l, 0.8 * lit));
    }
    if (t === Infinity) for (const [px, py] of site.smoke ?? []) if (puff && Math.random() < 0.35) fx.smoke(at.x + at.w * px, at.y + at.h * py);
  }

  /** Леса: стойки и доски, растут снизу вверх, потом уходят вниз. */
  private scaffold({ x, w, h }: Box, base: number, grow: number, stay: number): void {
    const tall = (h + 5) * grow * stay;
    if (tall < 1) return;
    const tint: Tint = [1.05, 0.95, 0.85, 1];
    const n = Math.max(2, Math.round(w / 13));
    for (let k = 0; k <= n; k++) this.things.push({ name: 'post', x: x - 1.5 + ((w + 1) * k) / n, y: base - tall, w: 2, h: tall, part: [0, 0, 1, tall / 120], tint, relief: 0.8 });
    for (let y = 9; y < tall; y += 11) this.things.push({ name: 'beam', x: x - 4, y: base - y, w: w + 8, h: 2, part: [0, 0, (w + 8) / 120, 1], tint, relief: 0.8 });
  }

  /** Пыль, щепки и стук, пока дом растёт. */
  private work({ x, w, h }: Box, base: number, up: number, dt: number, fx: Fx): void {
    this.beat += dt;
    if (this.beat < 0.17) return;
    this.beat = 0;
    this.knock();
    const at = x + Math.random() * w;
    const y = base - h * up;
    fx.puff(at, y, 6, 0.25);
    fx.puff(x + Math.random() * w, base - 2, 7, 0.3);
    for (let i = 0; i < 3; i++) fx.spark(at, y, 26);
  }

  private lamp(x: number, y: number, n: number, radius: number, time: number): Lamp {
    // С электростанцией свет ровнее, белее и сильнее.
    const electric = this.world.built.includes(POWER) && !this.raising.has(POWER);
    const k = electric ? 1.15 : flicker(time, n);
    return { x, y, z: 10, radius: radius * (electric ? 1.15 : 1), face: 0, color: electric ? [LAMP[0] * k, 1.12 * k, 0.58 * k] : [LAMP[0] * k, LAMP[1] * k, LAMP[2] * k] };
  }

  private dim(l: Lamp, k: number): Lamp {
    return { ...l, color: [l.color[0] * k, l.color[1] * k, l.color[2] * k] };
  }

  private lantern(x: number, y: number, n: number, time: number, radius: number): void {
    this.things.push({ name: 'lantern', x: x + 0.4, y: y - 1.2, w: 4.9, h: 13, tint: [1.3, 1.25, 1.2, 1], gloss: 0.7, glow: 3 });
    this.lamps.push(this.lamp(x + 3, y + 6, n, radius, time));
  }

  /** up — какая доля дома уже стоит, снизу вверх. lit — горят ли окна. */
  private house(name: string, { x, w, h }: Omit<Box, 'y'>, base: number, tint: Tint, time: number, n: number, up = 1, lit = 1): Box {
    const box = { x, y: base - h, w, h };
    if (up <= 0.01) return box;
    this.things.push({ name, x, y: base - h * up, w, h: h * up, part: [0, 1 - up, 1, up], tint: this.dusk(tint), relief: 0.8, gloss: 0.15, glow: lit * 0.9 });
    const cell = w / (ART[name]?.w ?? 1);
    const panes = ART[`${name}.win`]?.windows ?? [];
    if (!panes.length || lit <= 0) return box;
    const k = flicker(time, n) * lit;
    this.things.push({ name: `${name}.win`, ...box, self: 2, tint: [1.0 * k, 0.5 * k, 0.15 * k, 0.94 * lit] });
    // Переплёт: на картинке стёкла пустые, без него окно — просто светлый прямоугольник.
    for (const [x0, y0, x1, y1] of panes) {
      const [ww, wh] = [(x1 - x0) * cell, (y1 - y0) * cell];
      const [cols, rows] = [Math.max(2, Math.round(ww / 3)), Math.max(2, Math.round(wh / 3.4))];
      for (let i = 1; i < cols; i++) this.things.push({ name: 'dark', x: x + x0 * cell + (ww * i) / cols - 0.2, y: box.y + y0 * cell, w: 0.4, h: wh });
      for (let i = 1; i < rows; i++) this.things.push({ name: 'dark', x: x + x0 * cell, y: box.y + y0 * cell + (wh * i) / rows - 0.2, w: ww, h: 0.4 });
    }
    return box;
  }
}

/** Высота картинки в долях её ширины. */
const ratio = (name: string): number => (ART[name]?.h ?? 1) / (ART[name]?.w ?? 1);

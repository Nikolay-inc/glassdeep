import { SPENT } from '../../core/devices';
import { isSlab, FURNACE_TOP, HOPPER_TOP, MELT, ROWS, SHAFT, CLEAN, SPOILED, type MineSection } from '../../core/mine';
import type { Load, Material } from '../../core/materials';
import { STEPS_PER_SECOND } from '../../core/sand';
import type { Fx } from './fx';
import { CABIN, type Lift } from './lift';
import type { Lamp, Metal, Thing } from './renderer';
import { rig } from './rig';

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const ease = (v: number): number => ((v = clamp(v)), v * v * (3 - 2 * v));
/** Доля пути между двумя шагами плавки. */
const part = (t: number, from: number, to: number): number => clamp((t - from) / (to - from));

const LAMP = [1.9, 1.12, 0.46] as const;
const FIRE = [2.3, 0.92, 0.22] as const;
const MOULD = { x: 60, y: 256, w: 36, h: 13.4 } as const;
const SPOUT = { x: 69.5, y: 241.5, w: 17, h: 17 } as const;
const CART = { x: 105, y: 250.3, w: 18.6, h: 21.2 } as const;
const HOPPER = { w: 57, h: 47 } as const;

/** Что лежит образцом в пустом бункере. Для стали снизу уголь, сверху железо: в таком порядке их и сыпать. */
const sample = (takes: Load, n: number): Material => (takes === 'steel' ? (n === 1 ? 'coal' : 'iron') : takes);
/** Образцы в тени: на настоящую засыпку не похожи. */
const DIM: Record<Material, NonNullable<Thing['tint']>> = { coal: [0.26, 0.28, 0.34, 1], quartz: [0.36, 0.35, 0.34, 1], iron: [0.6, 0.6, 0.62, 1], copper: [0.5, 0.52, 0.52, 1], gold: [0.5, 0.5, 0.5, 1] };

/** Качание пламени: у каждой лампы своё. */
export const flicker = (time: number, n: number): number =>
  1 + 0.05 * Math.sin(time * 9.7 + n * 2.1) + 0.04 * Math.sin(time * 15.1 + n * 4.7) + 0.05 * Math.sin(time * 3.1 + n);

/** Чем становится руда в форме. */
export const INGOT = { coal: 'coal', quartz: 'glass', iron: 'iron', copper: 'copper', gold: 'gold' } as const;

/** Добыча участка по видам слитков: два бункера песка — одно число. */
export function haul(s: MineSection): { icon: string; n: number }[] {
  const sum = new Map<string, number>();
  for (const { of, n } of s.gains()) sum.set(`ingot_${INGOT[of]}`, (sum.get(`ingot_${INGOT[of]}`) ?? 0) + n);
  return [...sum].map(([icon, n]) => ({ icon, n }));
}

/** Через сколько секунд после плавки слиток лежит в клети и она может ехать. */
export const LOADED = 1.9;

/** Один участок на экране: крепи, валуны, пещера с плавильней. Читает участок, сам ничего в нём не меняет. */
export class Smelter {
  back: Thing[] = [];
  front: Thing[] = [];
  lamps: Lamp[] = [];
  metal: Metal[] = [];
  heat = 0;
  /** Жар печи 0..1. */
  fire = 0.08;
  /** Верхняя строка участка в мире. */
  readonly y0: number;
  /** Сколько прошло после плавки, секунды. */
  private after = 0;
  private readonly fixed: Thing[];
  /** Где висят лампы пещеры: между бункерами. */
  private readonly posts: number[];
  private readonly wall: { right: number; left: number };

  constructor(readonly s: MineSection) {
    this.y0 = s.index * ROWS;
    const seed = s.plan.seed + s.index * 7;
    const spot = (n: number): number => {
      const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    this.wall = { right: 60 + spot(1) * 60, left: 100 + spot(2) * 50 };
    // По лампе между соседними бункерами и у крайних, если хватает места: каждый бункер освещён.
    const at = s.hoppers.map((h) => h.cx).sort((p, q) => p - q);
    this.posts = [at[0] - 28, ...at.slice(1).map((x, i) => (x + at[i]) / 2), at[at.length - 1] + 28].filter((x) => x > 14 && x < SHAFT - 11);

    const wood = [0.62, 0.6, 0.6, 1] as const;
    this.fixed = [];
    // Крепи и цепи за породой: их видно там, где игрок прорыл ход.
    for (let i = 0; i < 6; i++) this.fixed.push({ name: 'support', x: (i % 2 ? 84 : 2) + spot(i + 10) * 30, y: 12 + i * 27 + spot(i + 20) * 12, w: 50, h: 50, behind: true, tint: wood, relief: 0.7 });
    for (let i = 0; i < 4; i++) this.fixed.push({ name: 'chain', x: 14 + ((i * 47 + spot(i + 30) * 40) % 145), y: -4 + i * 38 + spot(i + 40) * 16, w: 2.6, h: 41, behind: true, tint: wood });
    // Стойки пещеры стоят за бункерами.
    for (const x of [1, 56, 111]) this.fixed.push({ name: 'support', x, y: 189, w: 58, h: 58, tint: [0.5, 0.46, 0.43, 1], relief: 0.6, gloss: 0.1 });
    for (const h of s.hoppers) this.fixed.push({ name: h.takes === 'coal' ? 'firebox.back' : 'hopper.back', x: h.cx - HOPPER.w / 2, y: HOPPER_TOP - 1, w: HOPPER.w, h: HOPPER.h, relief: 0.5, gloss: 0, tint: [0.72, 0.66, 0.6, 1] });
    // Три куска на задней стенке пустого бункера: сразу видно, что сюда сыпать. Материал их засыпает.
    for (const h of s.hoppers) {
            for (const [n, dx, dy, size] of [[2, -8.4, 13, 11], [3, 8.2, 13.4, 11], [1, 0, 19.5, 13]] as const) {
        this.fixed.push({ name: 'shadow', x: h.cx + dx - size * 0.75, y: HOPPER_TOP + dy - size * 0.68, w: size * 1.5, h: size * 1.5 });
        this.fixed.push({ name: `lump_${sample(h.takes, n)}_${n}`, x: h.cx + dx - size / 2, y: HOPPER_TOP + dy - size / 2, w: size, h: size, tint: DIM[sample(h.takes, n)], relief: 0.8, gloss: 0.1 });
      }
    }
  }

  get done(): boolean {
    return this.s.phase === 'done';
  }

  /** Топка полна угля — печь горит. */
  get lit(): boolean {
    return this.s.hoppers.every((h) => h.takes !== 'coal' || h.full);
  }

  update(time: number, dt: number, fx: Fx, lift: Lift): void {
    const { s, y0 } = this;
    const melting = s.phase === 'melt';
    const done = s.phase === 'done';
    const t = melting ? s.t : done ? MELT.end : 0;
    this.after = done ? s.t / STEPS_PER_SECOND : 0;
    // Без угля печь чуть тлеет, с углём горит, на плавке ревёт.
    const want = melting ? 0.6 + 0.4 * ease(part(t, 0, MELT.drain)) : done ? 0.34 : this.lit ? 0.44 : 0.08;
    this.fire += (want - this.fire) * Math.min(1, dt * (want > this.fire ? 3.5 : 1.5));
    this.heat = melting ? ease(part(t, MELT.drain * 0.3, MELT.pour)) : 0;

    this.lamps = [];
    this.back = [...this.fixed];
    this.front = [];
    this.metal = [];
    this.boulders();
    rig(s, time, dt, fx, this);
    this.hang(time);
    this.furnace(s, time);
    this.casting(t, melting, done, time, fx, lift);
    if (melting && t > MELT.drain * 0.5) for (const h of s.hoppers) if (Math.random() < dt * 9) fx.ember(h.cx + Math.random() * 26 - 13, y0 + FURNACE_TOP - 6 - Math.random() * 20);
    if (Math.random() < dt * this.fire * 6) fx.ember(10 + Math.random() * 150, y0 + FURNACE_TOP + 4 + Math.random() * 8);
    // Дальше всё считалось в строках участка, а рисуется в строках мира.
    this.back = this.back.map((v) => ({ ...v, y: v.y + y0 }));
    this.front = this.front.map((v) => ({ ...v, y: v.y + y0 }));
    for (const v of [...this.lamps, ...this.metal]) v.y += y0;
  }

  private boulders(): void {
    const blown = this.s.devices.includes(SPENT);
    this.s.plan.boulders.forEach((b, i) => {
      if (isSlab(b)) return;
      this.front.push({ name: 'shadow', x: b.cx - b.rx * 1.3, y: b.cy - b.ry * 1.25, w: b.rx * 2.6, h: b.ry * 2.6 });
      // Картинку берём по пропорциям валуна: лежачие для широких, круглые для остальных. Тогда её почти не растягивает.
      const shapes = b.rx / b.ry > 1.24 ? [5, 6, 2] : [1, 4];
      this.front.push({ name: `boulder_${shapes[(this.s.plan.seed + i) % shapes.length]}`, x: b.cx - b.rx * 1.1, y: b.cy - b.ry * 1.13, w: b.rx * 2.2, h: b.ry * 2.26, relief: 0.8, gloss: 0.14, set: true, cut: blown, tint: [1.05, 0.98, 0.92, 1] });
    });
  }

  /** Лампы пещеры и две на стенах участка. */
  private hang(time: number): void {
    const lamp = (x: number, y: number, n: number, radius: number, power: number, z = 9): void => {
      const k = flicker(time, n + this.s.index * 3) * power;
      this.lamps.push({ x, y, z, radius, face: 1, color: [LAMP[0] * k, LAMP[1] * k, LAMP[2] * k] });
    };
    const bright = this.posts.length > 2 ? 0.75 : 0.95;
    this.posts.forEach((x, i) => lamp(x, 199, i + 1, 70, bright, 12));
    lamp(SHAFT - 4, this.wall.right + 8, 5, 58, 0.95, 11);
    lamp(5, this.wall.left + 8, 6, 54, 0.8, 11);
  }

  private furnace(s: MineSection, time: number): void {
    const f = this.fire;
    const pulse = 1 + 0.07 * Math.sin(time * 7.3) + 0.05 * Math.sin(time * 12.9);
    this.front.push({ name: 'furnace', x: 3, y: 236.5, w: 164, h: 33.2, relief: 0.6, tint: [1.6, 1.45, 1.38, 1], gloss: 0.2, glow: f * f * 2.6 * pulse - 0.96 * (1 - ease((f - 0.1) / 0.2)) });
    for (const x of [40, 85, 130]) this.lamps.push({ x, y: 254, z: 7, radius: 24 + 22 * f, face: 1, color: [FIRE[0] * f * f * pulse, FIRE[1] * f * f * pulse * 0.85, FIRE[2] * f * f * 0.7] });
    for (const h of s.hoppers) {
      const name = h.takes === 'coal' ? 'firebox' : 'hopper';
      // Нижний просвет рамы: там темно, материал сквозь опоры не виден. У топки опоры глухие.
      if (name === 'hopper') this.front.push({ name: 'dark', x: h.cx - 17, y: HOPPER_TOP + 36.6, w: 34, h: 8.5 });
      this.front.push({ name, x: h.cx - HOPPER.w / 2, y: HOPPER_TOP - 1, w: HOPPER.w, h: HOPPER.h, relief: 0.5, gloss: 0.22, tint: [1.55, 1.5, 1.45, 1] });
      // Латунные риски на обеих щеках показывают, докуда засыпать.
      const y = h.line - 0.7;
      const half = name === 'hopper' ? 17.2 : 20.4;
      // Полный бункер — риски горят. Чужие куски — тускло краснеют, а виновник обвала мигает.
      const lost = s.phase === 'fail' || s.phase === 'fall';
      const guilty = lost && (s.reason === 'spoiled' ? h.bad > h.need * SPOILED : s.reason === 'short' && !h.full);
      const dirty = !lost && h.bad > h.need * CLEAN;
      const blink = guilty ? 0.55 + 0.45 * Math.sin(time * 17) : 1;
      const shine: Thing['tint'] = guilty ? [2.4 * blink, 0.3, 0.16, 1] : dirty ? [1.5, 0.5, 0.25, 1] : h.full ? [1.5, 1.35, 1, 1] : [0.62, 0.58, 0.5, 1];
      const glow = guilty ? blink * 1.6 : h.full || dirty ? 1 : 0;
      if (guilty) this.lamps.unshift({ x: h.cx, y: HOPPER_TOP + 14, z: 12, radius: 46, face: 1, color: [4.2 * blink, 0.32 * blink, 0.14 * blink] });
      this.front.push({ name: 'mark', x: h.cx - half - 5.4, y, w: 6, h: 1.8, tint: shine, gloss: 1.2, glow });
      this.front.push({ name: 'mark', x: h.cx + half - 0.6, y, w: 6, h: 1.8, part: [1, 0, -1, 1], tint: shine, gloss: 1.2, glow });
      // Значок материала на бляхе у дна.
      this.front.push({ name: 'badge', x: h.cx - 5, y: 229.2, w: 10, h: 10, gloss: 0.9 });
      if (h.takes === 'steel') {
        this.front.push({ name: 'lump_iron_1', x: h.cx - 4, y: 230.6, w: 5, h: 5, tint: [1.7, 1.7, 1.7, 1], gloss: 0.5 }, { name: 'lump_coal_1', x: h.cx - 0.6, y: 233.2, w: 4.6, h: 4.6, tint: [1.7, 1.7, 1.7, 1], gloss: 0.5 });
      } else this.front.push({ name: `lump_${h.takes}_1`, x: h.cx - 3, y: 231.2, w: 6, h: 6, tint: [1.7, 1.7, 1.7, 1], gloss: 0.5 });
    }
    for (const x of this.posts) this.front.push({ name: 'lantern', x: x - 3.2, y: 186.4, w: 6.4, h: 17, tint: [1.2, 1.15, 1.1, 1], gloss: 0.7, glow: 3 });
    for (const [x, y] of [[SHAFT - 4, this.wall.right], [5, this.wall.left]] as const) this.front.push({ name: 'lantern', x: x - 2.5, y: y - 1.4, w: 4.9, h: 13, tint: [1.2, 1.15, 1.1, 1], gloss: 0.7, glow: 3 });
  }

  private casting(t: number, melting: boolean, done: boolean, time: number, fx: Fx, lift: Lift): void {
    const { after, y0 } = this;
    const pour = melting ? ease(part(t, MELT.pour - 30, MELT.pour + 20)) * (1 - ease(part(t, MELT.cool - 70, MELT.cool))) : 0;
    const level = done ? 0 : ease(part(t, MELT.pour + 20, MELT.cool));
    // Слиток остывает от белого к вишнёвому и прыгает в вагонетку.
    const cool = melting ? part(t, MELT.cool - 20, MELT.end) : done ? clamp(1 + after / 3) : 0;
    const hop = ease(part(t, MELT.cool + 60, MELT.end - 40));
    const roll = done ? ease(after / 1.4) : 0;
    const away = done && after > 2.6 ? 1 - ease((after - 2.6) / 1.4) : roll;

    this.front.push({ name: 'rails', x: -2, y: 266.5, w: 120, h: 8 }, { name: 'rails', x: 100, y: 266.5, w: 120, h: 8 });
    this.front.push({ name: 'spout', ...SPOUT, relief: 0.6, gloss: 0.2, tint: [0.75, 0.66, 0.6, 1] });
    this.front.push({ name: 'mould', ...MOULD, relief: 0.6, gloss: 0.2, tint: [0.75, 0.66, 0.6, 1] });
    const mid = SPOUT.x + SPOUT.w / 2;
    if (pour > 0.01) {
      const top = SPOUT.y + 5.2;
      const bottom = MOULD.y + 3.4;
      const reach = ease(part(t, MELT.pour - 30, MELT.pour + 30));
      this.metal.push({ x: mid - 3.6, y: top, w: 7.2, h: (bottom - top) * reach, flow: [0.35, 0.9, 0, 0.5 + 0.52 * pour] });
      this.lamps.unshift({ x: mid, y: 256, z: 8, radius: 58, face: 1, color: [2.5 * pour, 1.05 * pour, 0.22 * pour] });
      for (let i = 0; i < 3; i++) if (Math.random() < pour * 0.75) fx.spark(mid + Math.random() * 6 - 3, y0 + bottom, 46);
    }
    if (level > 0.02 && hop < 1) {
      const glow = 1.05 - 0.5 * cool;
      const y = MOULD.y + 3.6 - 0.9 * level;
      this.metal.push({ x: MOULD.x + 2.4, y: y - 2.2, w: MOULD.w - 4.8, h: 3, flow: [1, 0.12 * (1 - cool), 1, glow * (hop > 0 ? 1 - hop : 1)] });
    }
    const goal = SHAFT - CART.w + 1;
    const cx = CART.x + away * (goal - CART.x);
    const jolt = roll > 0 && roll < 1 ? Math.sin(time * 38) * 0.12 : 0;
    // Слитки ложатся поверх: на картинке вагонетка открыта, и видно её нутро.
    this.front.push({ name: 'minecart', x: cx, y: CART.y + jolt, w: CART.w, h: CART.h, relief: 0.6, gloss: 0.2, tint: [1.25, 1.12, 1.02, 1] });
    // Вагонетка подъехала, слитки переходят в клеть. Дальше их везёт она сама.
    const load = done ? ease((after - 1.5) / 0.35) : 0;
    if (hop > 0 && load < 1) {
      const inCart = [cx + 2.3, CART.y - 1.9] as const;
      const from = load > 0 ? inCart : ([MOULD.x + 11, MOULD.y - 1] as const);
      const to = load > 0 ? ([CABIN.x - 1.6, lift.y - y0 + CABIN.h - 6.4] as const) : inCart;
      const k = load > 0 ? load : hop;
      const x = from[0] + (to[0] - from[0]) * k;
      const y = from[1] + (to[1] - from[1]) * k - Math.sin(k * Math.PI) * (load > 0 ? 4 : 12);
      const heat = done ? 0.62 * Math.exp(-after * 0.45) : 0.86 - 0.24 * cool;
      this.s.gains().forEach(({ of }, i) => this.front.push({ name: `ingot_${INGOT[of]}`, x: x + i * 1.6, y: y + jolt - i * 3.4, w: 14, h: 5.6, heat, relief: 0.8 }));
      this.lamps.unshift({ x: x + 7, y, z: 8, radius: 42, face: 1, color: [1.3 * heat, 0.52 * heat, 0.12 * heat] });
    }
  }
}

/** Мелочи, которых нет в списке картинок: латунная риска, бляха, стойка ствола. */
type Picture = (CanvasImageSource & { width: number; height: number }) | null;

export function drawn(beam: Picture, stone: Picture): { name: string; image: HTMLCanvasElement }[] {
  const make = (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [w, h];
    paint(canvas.getContext('2d')!);
    return canvas;
  };
  const brass = (c: CanvasRenderingContext2D, x: number, y: number, h: number): CanvasGradient => {
    const g = c.createLinearGradient(x, y, x + h * 0.35, y + h);
    [[0, '#f3d591'], [0.25, '#c99a4c'], [0.6, '#8d6429'], [1, '#4a3113']].forEach(([at, color]) => g.addColorStop(at as number, color as string));
    return g;
  };
  const mark = make(72, 22, (c) => {
    c.fillStyle = '#170f08';
    c.fillRect(0, 2, 70, 20);
    c.fillStyle = brass(c, 0, 0, 18);
    c.beginPath();
    c.moveTo(0, 1);
    c.lineTo(58, 1);
    c.lineTo(71, 10);
    c.lineTo(58, 19);
    c.lineTo(0, 19);
    c.fill();
    c.fillStyle = '#3a2610';
    c.beginPath();
    c.arc(14, 10, 4, 0, 7);
    c.fill();
  });
  const badge = make(120, 120, (c) => {
    c.fillStyle = '#0d0906';
    c.beginPath();
    c.arc(61, 63, 57, 0, 7);
    c.fill();
    c.fillStyle = brass(c, 10, 5, 110);
    c.beginPath();
    c.arc(60, 60, 55, 0, 7);
    c.fill();
    const g = c.createRadialGradient(50, 44, 6, 60, 60, 46);
    g.addColorStop(0, '#4b4540');
    g.addColorStop(1, '#1d1916');
    c.fillStyle = g;
    c.beginPath();
    c.arc(60, 60, 44, 0, 7);
    c.fill();
    c.fillStyle = '#5a3c18';
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.arc(60 + Math.cos(i * 0.785 + 0.39) * 49.5, 60 + Math.sin(i * 0.785 + 0.39) * 49.5, 2.6, 0, 7);
      c.fill();
    }
  });
  const dark = make(8, 8, (c) => {
    c.fillStyle = '#0c0907';
    c.fillRect(0, 0, 8, 8);
  });
  const shadow = make(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 30, 64, 64, 64);
    g.addColorStop(0, 'rgba(4,3,2,.95)');
    g.addColorStop(0.55, 'rgba(4,3,2,.62)');
    g.addColorStop(1, 'rgba(4,3,2,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  // Точка пунктира, которым кирка-призрак показывает путь.
  const dot = make(48, 48, (c) => {
    const g = c.createRadialGradient(24, 24, 4, 24, 24, 24);
    g.addColorStop(0, 'rgba(255,238,196,1)');
    g.addColorStop(0.34, 'rgba(255,214,128,.95)');
    g.addColorStop(0.42, 'rgba(255,170,60,.35)');
    g.addColorStop(1, 'rgba(255,150,40,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 48, 48);
  });
  // Меловой круг вокруг динамита: докуда достанет взрыв.
  const chalk = make(256, 256, (c) => {
    c.strokeStyle = 'rgba(236,228,210,.95)';
    c.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      c.lineWidth = 5 + 2.5 * Math.sin(i * 2.7);
      c.beginPath();
      c.arc(128 + Math.sin(i * 5.1) * 1.6, 128 + Math.cos(i * 3.3) * 1.6, 120, a, a + 0.19 + 0.04 * Math.sin(i * 4.1));
      c.stroke();
    }
  });
  // Склон за городом: тёмная трава, по верхней кромке — кочки и последний свет.
  const slope = make(1024, 96, (c) => {
    const top = (x: number): number => 13 + 5 * Math.sin(x * 0.0123) + 3 * Math.sin(x * 0.031 + 2) + 1.6 * Math.sin(x * 0.17) * Math.sin(x * 0.053);
    const g = c.createLinearGradient(0, 8, 0, 96);
    g.addColorStop(0, '#4a4132');
    g.addColorStop(0.16, '#2c2a22');
    g.addColorStop(1, '#16150f');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 96);
    for (let x = 0; x <= 1024; x += 2) c.lineTo(x, top(x) + ((x * 7919) % 13) * 0.18);
    c.lineTo(1024, 96);
    c.fill();
    for (let i = 0; i < 2600; i++) {
      const x = (i * 397) % 1024;
      const y = top(x) + (((i * 7207) % 1000) / 1000) ** 1.6 * 80;
      c.strokeStyle = i % 3 ? 'rgba(96,86,58,.20)' : 'rgba(8,8,6,.32)';
      c.beginPath();
      c.moveTo(x, y + 2);
      c.lineTo(x + ((i * 31) % 5) - 2, y - 2 - ((i * 17) % 4));
      c.stroke();
    }
  });
  const out = [{ name: 'dot', image: dot }, { name: 'slope', image: slope }, { name: 'chalk', image: chalk }, { name: 'mark', image: mark }, { name: 'badge', image: badge }, { name: 'dark', image: dark }, { name: 'shadow', image: shadow }];
  if (stone) {
    // Не в фокусе: сжимаем в крошку и растягиваем обратно.
    const tiny = make(30, 24, (c) => {
      c.drawImage(stone, 5, 4, 20, 16);
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(7,5,4,.8)';
      c.fillRect(0, 0, 30, 24);
    });
    const half = make(90, 72, (c) => {
      c.imageSmoothingQuality = 'high';
      c.drawImage(tiny, 0, 0, 90, 72);
    });
    out.push({
      name: 'near',
      image: make(360, 288, (c) => {
        c.imageSmoothingQuality = 'high';
        c.drawImage(half, 0, 0, 360, 288);
      }),
    });
  }
  if (beam) {
    out.push({
      name: 'post',
      image: make(beam.height, beam.width, (c) => {
        c.translate(beam.height, 0);
        c.rotate(Math.PI / 2);
        c.drawImage(beam, 0, 0);
      }),
    });
  }
  return out;
}

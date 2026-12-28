import { FURNACE_TOP, HOPPER_TOP, MELT, SHAFT, type MineSection } from '../../core/mine';
import { STEPS_PER_SECOND } from '../../core/sand';
import type { Fx } from './fx';
import type { Lamp, Metal, Thing } from './renderer';

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const ease = (v: number): number => ((v = clamp(v)), v * v * (3 - 2 * v));
/** Доля пути между двумя шагами плавки. */
const part = (t: number, from: number, to: number): number => clamp((t - from) / (to - from));

const LAMP = [1.9, 1.12, 0.46] as const;
const FIRE = [2.3, 0.92, 0.22] as const;
const MOULD = { x: 60, y: 256, w: 36, h: 13.4 } as const;
const SPOUT = { x: 69.5, y: 241.5, w: 17, h: 17 } as const;
const CART = { x: 104, y: 250.5, w: 21, h: 21 } as const;
const LIFT = { x: SHAFT - 0.4, y: 244.5, w: 10.8, h: 25 } as const;
const HOPPER = { w: 57, h: 47 } as const;

/** Качание пламени: у каждой лампы своё. */
const flicker = (time: number, n: number): number =>
  1 + 0.05 * Math.sin(time * 9.7 + n * 2.1) + 0.04 * Math.sin(time * 15.1 + n * 4.7) + 0.05 * Math.sin(time * 3.1 + n);

/** Пещера с плавильней: где что стоит и что светится. Читает участок, сам ничего в нём не меняет. */
export class Smelter {
  back: Thing[] = [];
  front: Thing[] = [];
  lamps: Lamp[] = [];
  metal: Metal[] = [];
  heat = 0;
  /** Жар печи 0..1. */
  fire = 0.25;
  /** Сколько прошло после плавки, секунды. */
  private after = 0;

  update(s: MineSection, time: number, dt: number, fx: Fx): void {
    const melting = s.phase === 'melt';
    const t = s.phase === 'play' ? 0 : melting ? s.t : MELT.end;
    this.after = s.phase === 'done' ? s.t / STEPS_PER_SECOND : 0;
    const full = s.hoppers.filter((h) => h.full).length / s.hoppers.length;
    // Уголь в топке — печь тлеет ярче, а на плавке ревёт.
    const want = melting ? 0.55 + 0.45 * ease(part(t, 0, MELT.drain)) : s.phase === 'done' ? 0.35 : 0.22 + 0.16 * full;
    this.fire += (want - this.fire) * Math.min(1, dt * 5);
    this.heat = melting ? ease(part(t, MELT.drain * 0.3, MELT.pour)) : 0;

    this.lamps = [];
    this.back = [];
    this.front = [];
    this.metal = [];
    this.scenery(s, time);
    this.furnace(s, time);
    this.casting(t, melting, s.phase === 'done', time, fx);
    if (melting && t > MELT.drain * 0.5) for (const h of s.hoppers) if (Math.random() < dt * 9) fx.ember(h.cx + Math.random() * 26 - 13, FURNACE_TOP - 6 - Math.random() * 20);
    if (Math.random() < dt * (0.8 + this.fire * 5)) fx.ember(10 + Math.random() * 150, FURNACE_TOP + 4 + Math.random() * 8);
  }

  private scenery(s: MineSection, time: number): void {
    const wood = [0.62, 0.6, 0.6, 1] as const;
    // Крепи и цепи за породой: их видно там, где игрок прорыл ход.
    for (const [x, y] of [[4, 26], [96, 18], [58, 84], [112, 96], [8, 132], [96, 150]] as const) this.back.push({ name: 'support', x, y, w: 50, h: 50, behind: true, tint: wood, relief: 0.7 });
    for (const [x, y] of [[74, -30], [150, 40], [36, 60], [88, 110]] as const) this.back.push({ name: 'chain', x, y, w: 2.6, h: 41, behind: true, tint: wood });
    // Стойки пещеры стоят за бункерами.
    for (const x of [1, 56, 111]) this.back.push({ name: 'support', x, y: 189, w: 58, h: 58, tint: [0.5, 0.46, 0.43, 1], relief: 0.6, gloss: 0.1 });
    // Ствол: брусья, трос и клеть.
    for (const x of [SHAFT - 1.4, 178.2]) for (let y = -128; y < 300; y += 120) this.back.push({ name: 'post', x, y, w: 3.4, h: 120, tint: [0.75, 0.72, 0.7, 1] });
    for (const h of s.hoppers) this.back.push({ name: h.takes === 'coal' ? 'firebox.back' : 'hopper.back', x: h.cx - HOPPER.w / 2, y: HOPPER_TOP - 1, w: HOPPER.w, h: HOPPER.h, relief: 0.5, gloss: 0, tint: [0.72, 0.66, 0.6, 1] });

    const lamp = (x: number, y: number, n: number, radius: number, power: number, z = 9, face = 1): void => {
      const k = flicker(time, n) * power;
      this.lamps.push({ x, y, z, radius, face, color: [LAMP[0] * k, LAMP[1] * k, LAMP[2] * k] });
    };
    lamp(57.5, 199, 1, 70, 0.95, 12);
    lamp(112.5, 199, 2, 70, 0.95, 12);
    lamp(SHAFT - 4, 74, 3, 58, 0.95, 11);
    lamp(5, 132, 4, 54, 0.8, 11);
  }

  private furnace(s: MineSection, time: number): void {
    const f = this.fire;
    const pulse = 1 + 0.07 * Math.sin(time * 7.3) + 0.05 * Math.sin(time * 12.9);
    this.front.push({ name: 'furnace', x: 3, y: 236.5, w: 164, h: 33.2, relief: 0.6, tint: [1.6, 1.45, 1.38, 1], gloss: 0.2, glow: f * f * 2.6 * pulse });
    for (const x of [40, 85, 130]) this.lamps.push({ x, y: 254, z: 7, radius: 24 + 22 * f, face: 1, color: [FIRE[0] * f * f * pulse, FIRE[1] * f * f * pulse * 0.85, FIRE[2] * f * f * 0.7] });
    for (const h of s.hoppers) {
      const name = h.takes === 'coal' ? 'firebox' : 'hopper';
      // Нижний просвет рамы: там темно, материал сквозь опоры не виден.
      this.front.push({ name: 'dark', x: h.cx - 17, y: HOPPER_TOP + 36.6, w: 34, h: 8.5 });
      this.front.push({ name, x: h.cx - HOPPER.w / 2, y: HOPPER_TOP - 1, w: HOPPER.w, h: HOPPER.h, relief: 0.5, gloss: 0.22, tint: [1.55, 1.5, 1.45, 1] });
      // Латунные риски на обеих щеках показывают, докуда засыпать.
      const y = h.line - 0.7;
      const half = 17.2;
      const shine: Thing['tint'] = h.full ? [1.5, 1.35, 1, 1] : [0.62, 0.58, 0.5, 1];
      this.front.push({ name: 'mark', x: h.cx - half - 5.4, y, w: 6, h: 1.8, tint: shine, gloss: 1.2, glow: h.full ? 1 : 0 });
      this.front.push({ name: 'mark', x: h.cx + half - 0.6, y, w: 6, h: 1.8, part: [1, 0, -1, 1], tint: shine, gloss: 1.2, glow: h.full ? 1 : 0 });
      // Значок материала на бляхе у дна.
      this.front.push({ name: 'badge', x: h.cx - 5, y: 229.2, w: 10, h: 10, gloss: 0.9 });
      this.front.push({ name: `lump_${h.takes}_1`, x: h.cx - 3, y: 231.2, w: 6, h: 6, tint: [1.7, 1.7, 1.7, 1], gloss: 0.5 });
    }
    for (const [x, y] of [[57.5, 188], [112.5, 188]] as const) this.front.push({ name: 'lantern', x: x - 3.7, y, w: 7.4, h: 13.4, gloss: 0.7, glow: 1.6 });
    for (const [x, y] of [[SHAFT - 4, 66], [5, 124]] as const) this.front.push({ name: 'lantern', x: x - 3, y, w: 6, h: 10.8, gloss: 0.7, glow: 1.6 });
  }

  private casting(t: number, melting: boolean, done: boolean, time: number, fx: Fx): void {
    const pour = melting ? ease(part(t, MELT.pour - 30, MELT.pour + 20)) * (1 - ease(part(t, MELT.cool - 70, MELT.cool))) : 0;
    const level = done ? 0 : ease(part(t, MELT.pour + 20, MELT.cool));
    // Слиток остывает от белого к вишнёвому и прыгает в вагонетку.
    const cool = melting ? part(t, MELT.cool - 20, MELT.end) : done ? clamp(1 + this.after / 3) : 0;
    const hop = ease(part(t, MELT.cool + 60, MELT.end - 40));
    const roll = done ? ease(this.after / 1.5) : 0;
    const away = done && this.after > 2.6 ? 1 - ease((this.after - 2.6) / 1.4) : roll;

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
      for (let i = 0; i < 3; i++) if (Math.random() < pour * 0.75) fx.spark(mid + Math.random() * 6 - 3, bottom, 46);
    }
    if (level > 0.02 && hop < 1) {
      const glow = 1.05 - 0.5 * cool;
      const y = MOULD.y + 3.6 - 0.9 * level;
      this.metal.push({ x: MOULD.x + 2.4, y: y - 2.2, w: MOULD.w - 4.8, h: 3, flow: [1, 0.12 * (1 - cool), 1, glow * (hop > 0 ? 1 - hop : 1)] });
    }
    const goal = SHAFT - CART.w + 1;
    const cx = CART.x + away * (goal - CART.x);
    const jolt = roll > 0 && roll < 1 ? Math.sin(time * 38) * 0.12 : 0;
    // Вагонетка подъехала, слиток переходит в клеть, и она уходит наверх.
    const load = done ? ease((this.after - 1.5) / 0.35) : 0;
    const climb = done ? Math.max(0, this.after - 2) ** 2 * 26 : 0;
    const lift = climb < 330 ? LIFT.y - climb : LIFT.y + 60 * (1 - ease((this.after - 5.6) / 1.6));
    if (hop > 0 && climb < 330) {
      const inCart = [CART.x + 3.5 + away * (goal - CART.x), CART.y - 2.2] as const;
      const from = load > 0 ? inCart : ([MOULD.x + 11, MOULD.y - 1] as const);
      const to = load > 0 ? ([LIFT.x - 1.6, lift + LIFT.h - 6.4] as const) : inCart;
      const k = load > 0 ? load : hop;
      const x = from[0] + (to[0] - from[0]) * k;
      const y = from[1] + (to[1] - from[1]) * k - Math.sin(k * Math.PI) * (load > 0 ? 4 : 12);
      const heat = done ? 0.62 * Math.exp(-this.after * 0.45) : 0.86 - 0.24 * cool;
      this.front.push({ name: 'ingot_iron', x, y: y + jolt, w: 14, h: 5.6, heat, relief: 0.8 });
      this.lamps.unshift({ x: x + 7, y, z: 8, radius: 42, face: 1, color: [1.3 * heat, 0.52 * heat, 0.12 * heat] });
    }
    this.front.push({ name: 'minecart', x: cx, y: CART.y + jolt, w: CART.w, h: CART.h, relief: 0.6, gloss: 0.2, tint: [0.8, 0.68, 0.6, 1] });
    this.front.push({ name: 'dark', x: LIFT.x + LIFT.w / 2 - 0.25, y: -215, w: 0.5, h: lift + 217 });
    this.front.push({ name: 'lift', x: LIFT.x, y: lift, w: LIFT.w, h: LIFT.h, relief: 0.8, tint: [1.3, 1.25, 1.2, 1] });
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
  const out = [{ name: 'mark', image: mark }, { name: 'badge', image: badge }, { name: 'dark', image: dark }, { name: 'shadow', image: shadow }];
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

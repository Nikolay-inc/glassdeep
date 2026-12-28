/** Ствол и клеть: возит слитки наверх, а в остальное время ждёт у плавильни или едет за пальцем. */

import { ROWS, SHAFT } from '../../core/mine';
import { flicker } from './smelter';
import type { Lamp, Thing } from './renderer';

export const CABIN = { x: SHAFT - 0.4, w: 10.8, h: 25 } as const;
/** Строка участка, на которой клеть стоит вровень с рельсами. */
const DOCK = 244.5;
const WOOD: Thing['tint'] = [0.75, 0.72, 0.7, 1];

/** Слиток или находка: картинка, размер в клетках, раскалён ли. */
export interface Cargo {
  name: string;
  w: number;
  h: number;
  hot?: boolean;
}

export class Lift {
  /** Верх клети в строках мира. */
  y: number;
  /** Что лежит в клети. */
  cargo: Cargo[] = [];
  /** Клеть доехала до поверхности со слитками. */
  arrived: () => void = () => undefined;
  /** Скорость, клеток в секунду. */
  speed = 0;
  private v = 0;
  private sending = false;
  private wait = 0;

  constructor(private readonly ground: number) {
    this.y = this.home;
  }

  /** Место клети под копром. */
  private get home(): number {
    return this.ground - 26;
  }

  dock(section: number): number {
    return section * ROWS + DOCK;
  }

  /** Клеть уже едет — вещь кладут к остальным. */
  send(cargo: Cargo[]): void {
    this.cargo = this.sending ? [...this.cargo, ...cargo] : cargo;
    if (this.sending) return;
    this.wait = 0;
    this.sending = true;
    this.v = 0;
  }

  /** goal — где клети стоять: у плавильни участка, под копром или под пальцем. */
  update(goal: number | null, held: number | null, dt: number): void {
    const from = this.y;
    this.move(goal, held, dt);
    this.speed = dt > 0 ? (this.y - from) / dt : 0;
  }

  private move(goal: number | null, held: number | null, dt: number): void {
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.cargo = [];
      return;
    }
    if (this.sending) {
      this.v = Math.max(-900, this.v - 260 * dt);
      this.y += this.v * dt;
      if (this.y > this.home) return;
      this.y = this.home;
      this.v = 0;
      this.sending = false;
      this.wait = 0.8;
      this.arrived();
      return;
    }
    const to = Math.max(this.home, held !== null ? held - CABIN.h / 2 : (goal ?? this.home));
    const k = held !== null ? 18 : 5;
    const step = (to - this.y) * Math.min(1, dt * k);
    this.y += Math.sign(step) * Math.min(Math.abs(step), 1400 * dt);
  }

  /** Стойки, трос и клеть в окне экрана. */
  draw(top: number, bottom: number, time: number): { back: Thing[]; front: Thing[]; lamps: Lamp[] } {
    const back: Thing[] = [];
    const front: Thing[] = [];
    for (let y = Math.max(this.ground + 1, Math.floor(top / 120) * 120); y < bottom; y = Math.floor(y / 120) * 120 + 120) {
      const h = Math.floor(y / 120) * 120 + 120 - y;
      for (const x of [SHAFT - 1.4, 178.2]) back.push({ name: 'post', x, y, w: 3.4, h, part: [0, 0, 1, h / 120], tint: WOOD });
    }
    const x = CABIN.x + CABIN.w / 2;
    // Трос идёт от колеса копра.
    front.push({ name: 'dark', x: x - 0.25, y: this.ground - 68, w: 0.5, h: this.y - this.ground + 70 });
    let floor = this.y + CABIN.h - 0.8;
    this.cargo.forEach(({ name, w, h, hot }, i) => {
      front.push({ name, x: hot ? CABIN.x - 1.6 + i * 1.2 : x - w / 2, y: floor - h, w, h, heat: hot ? 0.22 : 0, relief: 0.8, tint: hot ? undefined : [2.2, 2, 1.8, 1] });
      floor -= hot ? 3.4 : h;
    });
    front.push({ name: 'lift', x: CABIN.x, y: this.y, w: CABIN.w, h: CABIN.h, relief: 0.8, tint: [1.3, 1.25, 1.2, 1] });
    const k = 0.55 * flicker(time, 9);
    return { back, front, lamps: [{ x, y: this.y + 6, z: 9, radius: 30, face: 1, color: [1.9 * k, 1.12 * k, 0.46 * k] }] };
  }
}

/** Камера: положение по глубине, плавные переезды, инерция. */

import { ROWS } from '../core/mine';
import type { World } from '../core/world';

/** Точек на клетку при ширине экрана 1080. */
export const CELL = 6;
/** Строка, где кончается порода и начинается небо. */
export const GROUND = -6;
/** Сколько клеток снизу занимает панель. */
const PANEL = 34;
/** На поверхности камера чуть правее, чтобы копёр был виден целиком. */
const TOWN_SHIFT = 18;

const ease = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const smooth = (k: number): number => ((k = Math.max(0, Math.min(1, k))), k * k * (3 - 2 * k));

export class Camera {
  /** Строка мира в центре экрана. */
  cy = 0;
  /** Скорость прокрутки по инерции, клеток в секунду. */
  velocity = 0;
  width = 1080;
  height = 1920;
  private anim: { from: number; to: number; t: number; time: number } | null = null;

  constructor(private readonly world: World) {}

  get rows(): number {
    return this.height / CELL;
  }
  get top(): number {
    return this.cy - this.rows / 2;
  }
  get left(): number {
    const start = this.frame(0);
    return TOWN_SHIFT * smooth((start - this.cy) / (start - this.town));
  }
  get moving(): boolean {
    return this.anim !== null || Math.abs(this.velocity) > 20;
  }

  /** Центр кадра, в котором участок виден целиком, а печь не закрыта панелью. */
  frame(section: number): number {
    return section * ROWS + Math.max((ROWS - this.rows) * 0.62, ROWS - this.rows + PANEL) + this.rows / 2;
  }

  get town(): number {
    return GROUND - this.rows * 0.16;
  }

  /** Участок, на который смотрит игрок. */
  get focus(): number {
    return Math.max(0, Math.min(this.world.current, Math.floor((this.cy + 20) / ROWS)));
  }

  goTo(cy: number, time: number): void {
    this.velocity = 0;
    this.anim = { from: this.cy, to: this.clamp(cy), t: 0, time };
  }

  jump(cy: number): void {
    this.anim = null;
    this.velocity = 0;
    this.cy = this.clamp(cy);
  }

  pan(cells: number): void {
    this.anim = null;
    this.cy = this.clamp(this.cy + cells);
  }

  update(dt: number): void {
    const a = this.anim;
    if (a) {
      a.t = Math.min(a.time, a.t + dt);
      this.cy = a.from + (a.to - a.from) * ease(a.t / a.time);
      if (a.t >= a.time) this.anim = null;
      return;
    }
    if (Math.abs(this.velocity) < 1) return;
    this.cy = this.clamp(this.cy + this.velocity * dt);
    this.velocity *= Math.exp(-dt * 4);
  }

  private clamp(cy: number): number {
    return Math.max(this.town, Math.min(this.frame(this.world.current) + 14, cy));
  }
}

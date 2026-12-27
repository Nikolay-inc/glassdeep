/** Камера мира: положение по глубине, плавные переезды, инерция, вид на весь мир. */

import { H } from '../core/sand';
import { WORLD_H, type World } from '../core/world';
import { CELL, TOWN_TOP } from './paint';

/** Сколько клеток снизу занимает панель с лопатой и кнопками. */
const HUD_BOTTOM = 34;
const HUD_TOP = 20;
/** Отступ сверху на общем плане, чтобы цифра глубины не закрывала город. */
const MAP_TOP = 24;
const SKY = TOWN_TOP - 40;

const ease = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export class WorldCamera {
  /** Строка мира в центре экрана и масштаб: 1 — ширина мира равна ширине экрана. */
  cy = 0;
  zoom = 1;
  /** Скорость прокрутки по инерции, клеток в секунду. */
  velocity = 0;
  overview = false;

  width = 1080;
  height = 1920;
  private backTo = 0;
  private anim: { cy0: number; cy1: number; s0: number; s1: number; t: number; time: number } | null = null;

  constructor(private readonly world: World) {}

  get rows(): number {
    return this.height / CELL;
  }
  get top(): number {
    return this.cy - this.rows / 2 / this.zoom;
  }
  get left(): number {
    return 90 - 90 / this.zoom;
  }
  get moving(): boolean {
    return this.anim !== null;
  }

  /** Центр кадра, в котором участок виден целиком и не закрыт панелью. */
  frame(section: number): number {
    const spare = this.rows - H;
    const above = HUD_TOP + Math.max(0, spare - HUD_TOP - HUD_BOTTOM) * 0.55;
    return section * H - above + this.rows / 2;
  }

  get town(): number {
    return SKY + this.rows / 2;
  }

  /** Участок, на который смотрит игрок. */
  get focus(): number {
    return Math.max(0, Math.min(this.world.current, Math.floor(this.cy / H)));
  }

  goTo(cy: number, time: number, zoom = 1): void {
    this.velocity = 0;
    this.anim = { cy0: this.cy, cy1: cy, s0: 1 / this.zoom, s1: 1 / zoom, t: 0, time };
  }

  jump(cy: number): void {
    this.anim = null;
    this.velocity = 0;
    this.zoom = 1;
    this.overview = false;
    this.cy = this.clamp(cy);
  }

  pan(cells: number): void {
    if (this.overview) return;
    this.anim = null;
    this.zoom = 1;
    this.cy = this.clamp(this.cy + cells);
  }

  toggleOverview(): void {
    if (this.overview) return this.leaveOverview(this.backTo);
    this.backTo = this.anim ? this.anim.cy1 : this.cy;
    this.overview = true;
    // Весь мир помещается между цифрой глубины и панелью: сверху город, снизу последняя печь.
    const zoom = (this.rows - MAP_TOP - HUD_BOTTOM) / (WORLD_H + 6 - TOWN_TOP);
    this.goTo(TOWN_TOP + (this.rows / 2 - MAP_TOP) / zoom, 0.7, zoom);
  }

  /** Тап по карте: участок показываем целиком, город — вместе с небом. */
  pick(y: number): void {
    if (y < -4) return this.leaveOverview(this.town);
    this.leaveOverview(this.frame(Math.max(0, Math.min(this.world.current, Math.floor(y / H)))));
  }

  private leaveOverview(cy: number): void {
    this.overview = false;
    this.goTo(this.clamp(cy), 0.7);
  }

  update(dt: number): void {
    const a = this.anim;
    if (a) {
      a.t = Math.min(a.time, a.t + dt);
      const k = ease(a.t / a.time);
      const s = a.s0 * (a.s1 / a.s0) ** k;
      // При смене масштаба приближаемся к точке, а не едем мимо неё.
      const m = Math.abs(a.s1 - a.s0) > 0.01 ? (s - a.s0) / (a.s1 - a.s0) : k;
      this.zoom = 1 / s;
      this.cy = a.cy0 + (a.cy1 - a.cy0) * m;
      if (a.t >= a.time) this.anim = null;
      return;
    }
    if (this.overview || Math.abs(this.velocity) < 1) return;
    this.cy = this.clamp(this.cy + this.velocity * dt);
    this.velocity *= Math.exp(-dt * 4);
  }

  private clamp(cy: number): number {
    return Math.max(this.town, Math.min(this.frame(this.world.current) + 14, cy));
  }
}

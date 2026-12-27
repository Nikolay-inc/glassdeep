/** Касания и мышь: один палец копает, два пальца или шахта двигают мир, колесо прокручивает. */

import { SHAFT_X } from '../core/layouts';
import type { WorldCamera } from './camera';
import { CELL } from './paint';

/** Шахта на экране узкая, поэтому ловим её с запасом слева. */
const SHAFT_GRAB = SHAFT_X - 8;
/** Столько ждём второй палец, прежде чем начать копать. */
const SECOND_FINGER = 80;
const MOVED = 3;

interface Point {
  x: number;
  y: number;
}

export interface ControlsHost {
  dig(x0: number, y0: number, x1: number, y1: number): void;
  /** Нажатие в мир до копания: true — его забрали, копать не надо. */
  press(): boolean;
  pick(y: number): void;
}

export class Controls {
  /** Где сейчас кисть, в клетках мира. Для кольца на экране. */
  brush: Point | null = null;
  digging = false;

  private readonly fingers = new Map<number, Point>();
  private mode: 'idle' | 'wait' | 'dig' | 'pan' | 'map' | 'dead' = 'idle';
  private stroke: Point[] = [];
  private deadline = 0;
  private start: Point = { x: 0, y: 0 };
  private lastMove = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: WorldCamera,
    private readonly host: ControlsHost,
  ) {
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    for (const n of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(n, (e) => this.up(e));
    canvas.addEventListener('pointerleave', () => {
      if (!this.fingers.size) this.brush = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    // Safari на iPhone иначе увеличивает страницу двумя пальцами.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  /** Раз в кадр: второй палец не пришёл — значит, копаем. */
  update(now: number): void {
    if (this.mode === 'wait' && now >= this.deadline) this.begin();
  }

  /** Прервать копание до следующего касания: участок сменился или пришёл прилив. */
  cancel(): void {
    if (this.mode === 'dig' || this.mode === 'wait') this.mode = 'dead';
    this.digging = false;
  }

  private cssPerCell(): number {
    return (this.canvas.getBoundingClientRect().width / this.camera.width) * CELL * this.camera.zoom;
  }

  private at(e: { clientX: number; clientY: number }): Point {
    const r = this.canvas.getBoundingClientRect();
    const k = this.cssPerCell();
    return { x: this.camera.left + (e.clientX - r.left) / k, y: this.camera.top + (e.clientY - r.top) / k };
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* указатель уже отпустили */
    }
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = this.at(e);

    if (this.fingers.size > 1) {
      if (this.mode === 'wait' || this.mode === 'dig') this.pan();
      return;
    }
    this.start = { x: e.clientX, y: e.clientY };
    if (this.camera.overview) {
      this.mode = 'map';
    } else if (p.x >= SHAFT_GRAB) {
      this.pan();
    } else if (this.host.press()) {
      this.mode = 'dead';
    } else {
      this.camera.velocity = 0;
      this.mode = 'wait';
      this.stroke = [p];
      this.brush = p;
      this.deadline = performance.now() + SECOND_FINGER;
      if (e.pointerType === 'mouse') this.begin();
    }
  }

  private move(e: PointerEvent): void {
    const before = this.fingers.get(e.pointerId);
    if (!before) {
      this.brush = e.pointerType === 'mouse' && !this.camera.overview ? this.at(e) : null;
      this.canvas.style.cursor = this.camera.overview ? 'pointer' : this.brush && this.brush.x >= SHAFT_GRAB ? 'grab' : 'crosshair';
      return;
    }
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.mode === 'pan') {
      const now = performance.now();
      // Средняя точка пальцев сдвинулась на долю пути одного из них.
      const cells = (before.y - e.clientY) / this.cssPerCell() / this.fingers.size;
      this.camera.pan(cells);
      const dt = Math.max(8, now - this.lastMove) / 1000;
      this.camera.velocity = this.camera.velocity * 0.7 + (cells / dt) * 0.3;
      this.lastMove = now;
      return;
    }
    if (this.mode !== 'wait' && this.mode !== 'dig') return;
    const steps = e.getCoalescedEvents?.() ?? [];
    for (const q of steps.length ? steps : [e]) this.point(this.at(q));
  }

  private point(p: Point): void {
    this.brush = p;
    const last = this.stroke[this.stroke.length - 1];
    this.stroke.push(p);
    if (this.mode === 'dig') {
      this.host.dig(last.x, last.y, p.x, p.y);
      this.stroke = [p];
    } else if (Math.hypot(p.x - this.stroke[0].x, p.y - this.stroke[0].y) > MOVED) this.begin();
  }

  private begin(): void {
    this.mode = 'dig';
    this.digging = true;
    const s = this.stroke;
    this.host.dig(s[0].x, s[0].y, s[0].x, s[0].y);
    for (let i = 1; i < s.length; i++) this.host.dig(s[i - 1].x, s[i - 1].y, s[i].x, s[i].y);
    this.stroke = [s[s.length - 1]];
  }

  private pan(): void {
    this.mode = 'pan';
    this.digging = false;
    this.brush = null;
    this.camera.velocity = 0;
    this.lastMove = performance.now();
  }

  private up(e: PointerEvent): void {
    if (!this.fingers.delete(e.pointerId)) return;
    if (this.mode === 'wait') this.begin();
    if (this.fingers.size) return;
    if (this.mode === 'map' && e.type === 'pointerup' && Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) < 14) {
      this.host.pick(this.at(e).y);
    }
    // Палец остановился перед отпусканием — инерции нет.
    if (this.mode === 'pan' && performance.now() - this.lastMove > 80) this.camera.velocity = 0;
    this.mode = 'idle';
    this.digging = false;
    if (e.pointerType !== 'mouse') this.brush = null;
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    if (e.ctrlKey || this.camera.overview) return;
    const px = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    this.camera.velocity = 0;
    this.camera.pan(px / this.cssPerCell());
  }
}

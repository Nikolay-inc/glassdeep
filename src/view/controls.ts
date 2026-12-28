/** Касания и мышь: один палец копает, в городе — двигает его, тап по устройству включает его, два пальца или клеть двигают мир, колесо прокручивает. */

import { SHAFT } from '../core/mine';
import { CELL, type Camera } from './camera';

/** Ствол на экране узкий, поэтому ловим его с запасом слева. */
const GRAB = SHAFT - 8;
/** Столько ждём второй палец, прежде чем начать копать. */
const SECOND_FINGER = 80;
const MOVED = 3;
/** Палец на устройстве дрожит сильнее: пока он не ушёл дальше, это тап, а не копание. */
const TREMBLE = 5;

interface Point {
  x: number;
  y: number;
}

export interface ControlsHost {
  dig(x0: number, y0: number, x1: number, y1: number): void;
  /** Нажатие в мир до копания: true — его забрали, копать не надо. */
  press(): boolean;
  /** Устройство под пальцем или −1. */
  device(x: number, y: number): number;
  tap(device: number): void;
  /** Игрок держит крепь или динамит: палец ставит его, а не копает. */
  placing(): boolean;
  aim(x: number, y: number, finger: boolean): void;
  place(): void;
}

export class Controls {
  /** Где сейчас кирка, в клетках мира. */
  brush: Point | null = null;
  digging = false;
  /** Строка мира, за которую игрок держит клеть. */
  held: number | null = null;

  private readonly fingers = new Map<number, Point>();
  private mode: 'idle' | 'wait' | 'touch' | 'dig' | 'aim' | 'pan' | 'dead' = 'idle';
  /** Устройство, на котором стоит палец. */
  private target = -1;
  private stroke: Point[] = [];
  private deadline = 0;
  private lastMove = 0;
  /** Город двигают либо вбок, либо вниз: иначе он уезжает наискосок. */
  private axis: 'x' | 'y' | null = null;
  private way: Point = { x: 0, y: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly host: ControlsHost,
  ) {
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    for (const n of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(n, (e) => this.up(e));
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
    if (this.mode === 'dig' || this.mode === 'wait' || this.mode === 'touch' || this.mode === 'aim') this.mode = 'dead';
    this.digging = false;
    this.brush = null;
  }

  private cssPerCell(): number {
    return (this.canvas.getBoundingClientRect().width / this.camera.width) * CELL;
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
      if (this.mode === 'wait' || this.mode === 'touch' || this.mode === 'dig' || this.mode === 'aim') this.pan();
      return;
    }
    if (this.camera.inTown) this.pan();
    else if (p.x >= GRAB) {
      this.pan();
      this.held = p.y;
    } else if (this.host.placing()) {
      this.camera.velocity = 0;
      this.mode = 'aim';
      this.host.aim(p.x, p.y, e.pointerType !== 'mouse');
    } else if (this.host.press()) {
      this.mode = 'dead';
    } else {
      this.camera.velocity = 0;
      this.stroke = [p];
      this.target = this.host.device(p.x, p.y);
      if (this.target >= 0) {
        this.mode = 'touch';
        return;
      }
      this.mode = 'wait';
      this.brush = p;
      this.deadline = performance.now() + SECOND_FINGER;
      if (e.pointerType === 'mouse') this.begin();
    }
  }

  private move(e: PointerEvent): void {
    const before = this.fingers.get(e.pointerId);
    if (!before) {
      this.canvas.style.cursor = this.camera.inTown || this.at(e).x >= GRAB ? 'grab' : 'crosshair';
      return;
    }
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.mode === 'pan') {
      const now = performance.now();
      // Средняя точка пальцев сдвинулась на долю пути одного из них.
      let cells = (before.y - e.clientY) / this.cssPerCell() / this.fingers.size;
      let aside = (before.x - e.clientX) / this.cssPerCell() / this.fingers.size;
      if (this.camera.inTown) {
        this.way = { x: this.way.x + aside, y: this.way.y + cells };
        if (!this.axis && Math.hypot(this.way.x, this.way.y) > MOVED) this.axis = Math.abs(this.way.x) > Math.abs(this.way.y) ? 'x' : 'y';
      } else this.axis = 'y';
      if (this.axis !== 'x') aside = 0;
      if (this.axis !== 'y') cells = 0;
      this.camera.pan(cells);
      this.camera.slide(aside);
      const dt = Math.max(8, now - this.lastMove) / 1000;
      this.camera.velocity = this.camera.velocity * 0.7 + (cells / dt) * 0.3;
      this.camera.drift = this.camera.inTown ? this.camera.drift * 0.7 + (aside / dt) * 0.3 : 0;
      this.lastMove = now;
      if (this.held !== null) this.held = this.at(e).y;
      return;
    }
    if (this.mode === 'aim') {
      const p = this.at(e);
      return this.host.aim(p.x, p.y, e.pointerType !== 'mouse');
    }
    if (this.mode !== 'wait' && this.mode !== 'touch' && this.mode !== 'dig') return;
    const steps = e.getCoalescedEvents?.() ?? [];
    for (const q of steps.length ? steps : [e]) this.point(this.at(q));
  }

  private point(p: Point): void {
    if (this.mode !== 'touch') this.brush = p;
    const last = this.stroke[this.stroke.length - 1];
    this.stroke.push(p);
    if (this.mode === 'dig') {
      this.host.dig(last.x, last.y, p.x, p.y);
      this.stroke = [p];
    } else if (Math.hypot(p.x - this.stroke[0].x, p.y - this.stroke[0].y) > (this.mode === 'touch' ? TREMBLE : MOVED)) this.begin();
  }

  private begin(): void {
    this.mode = 'dig';
    this.digging = true;
    const s = this.stroke;
    this.brush = s[s.length - 1];
    this.host.dig(s[0].x, s[0].y, s[0].x, s[0].y);
    for (let i = 1; i < s.length; i++) this.host.dig(s[i - 1].x, s[i - 1].y, s[i].x, s[i].y);
    this.stroke = [s[s.length - 1]];
  }

  private pan(): void {
    this.mode = 'pan';
    this.digging = false;
    this.brush = null;
    this.camera.velocity = 0;
    this.camera.drift = 0;
    this.axis = null;
    this.way = { x: 0, y: 0 };
    this.lastMove = performance.now();
  }

  private up(e: PointerEvent): void {
    if (!this.fingers.delete(e.pointerId)) return;
    if (this.mode === 'wait') this.begin();
    if (this.mode === 'touch') this.host.tap(this.target);
    if (this.mode === 'aim' && e.type === 'pointerup') this.host.place();
    if (this.fingers.size) return;
    // Палец остановился перед отпусканием — инерции нет.
    if (this.mode === 'pan' && performance.now() - this.lastMove > 80) this.camera.velocity = this.camera.drift = 0;
    this.mode = 'idle';
    this.digging = false;
    this.brush = null;
    this.held = null;
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    if (e.ctrlKey) return;
    const px = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    this.camera.velocity = 0;
    this.camera.pan(px / this.cssPerCell());
    if (this.camera.inTown) this.camera.slide((e.deltaMode === 1 ? e.deltaX * 32 : e.deltaX) / this.cssPerCell());
  }
}

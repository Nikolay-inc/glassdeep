/** Замеры для ?perf=1 и подстройка чёткости породы под скорость телефона. */

import type { World } from '../core/world';
import type { Terrain } from './terrain';

const MIN_QUALITY = 0.5;

export class Perf {
  fps = 0;
  /** Среднее и худшее время симуляции на кадр за последнюю секунду, мс. */
  simAvg = 0;
  simMax = 0;
  /** Самый долгий кадр за последнюю секунду, мс. */
  worst = 0;

  private readonly box: HTMLElement | null;
  private frames = 0;
  private since = performance.now();
  private simSum = 0;
  private simTop = 0;
  private worstNow = 0;
  private slow = 0;
  private drops: number[] = [];

  constructor(
    show: boolean,
    private readonly terrain: Terrain,
    private readonly cssWidth: () => number,
  ) {
    this.box = show ? document.getElementById('perf') : null;
    if (this.box) this.box.hidden = false;
    this.terrain.quality = this.base;
  }

  /** Рисовать точнее, чем пиксели экрана, незачем. */
  private get base(): number {
    return Math.min(1, (this.cssWidth() * (window.devicePixelRatio || 1)) / 1080);
  }

  frame(ms: number): void {
    this.frames++;
    this.worstNow = Math.max(this.worstNow, ms);
  }

  simulated(ms: number): void {
    this.simSum += ms;
    this.simTop = Math.max(this.simTop, ms);
  }

  show(now: number, world: World): void {
    const span = now - this.since;
    if (span < 1000) return;
    this.fps = (this.frames * 1000) / span;
    this.simAvg = this.simSum / this.frames;
    this.simMax = this.simTop;
    this.worst = this.worstNow;
    this.frames = 0;
    this.simSum = 0;
    this.simTop = 0;
    this.worstNow = 0;
    this.since = now;
    // Вкладка спала: такая секунда ни о чём не говорит.
    if (span < 1500) this.adapt();
    if (!this.box) return;
    this.box.textContent = [
      `${this.fps.toFixed(0)} кадр/с, худший кадр ${this.worst.toFixed(1)} мс`,
      `симуляция ${this.simAvg.toFixed(2)} мс, пик ${this.simMax.toFixed(2)} мс`,
      `активных клеток ${world.moved}, блоков ${world.activeBlocks}`,
      `участки: ${world.sections.map((s) => (world.isAwake(s.index) ? '●' : '○')).join('')}, чёткость ${this.terrain.quality.toFixed(2)}`,
    ].join('\n');
  }

  /** Две медленные секунды подряд — порода считается грубее. Не помогло — значит, дело не в ней. */
  private adapt(): void {
    if (this.drops.length > 3) return;
    this.slow = this.fps < 50 ? this.slow + 1 : 0;
    if (this.slow < 2) return;
    this.slow = 0;
    this.drops.push(this.fps);
    if (this.drops.length > 2 && this.fps < this.drops[0] * 1.1) {
      this.terrain.quality = this.base;
      this.drops = [0, 0, 0, 0];
    } else this.terrain.quality = Math.max(MIN_QUALITY, this.terrain.quality * 0.8);
  }
}

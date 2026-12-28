/** Уровни качества картинки и выбор уровня по времени кадра. */

export interface Quality {
  /** Во сколько раз проход света мельче кадра. */
  light: number;
  /** Рельеф. Без него шейдеры идут короткой дорогой: меньше чтений текстур. */
  normals: boolean;
  haze: boolean;
  shimmer: boolean;
  glow: boolean;
  /** Доля полного разрешения, в которой рисуется сцена. */
  scale: number;
  pieces: number;
}

export type Level = 'high' | 'medium' | 'low';

export const LEVELS: readonly Level[] = ['high', 'medium', 'low'];
export const LEVEL_NAMES: Record<Level, string> = { high: 'высокое', medium: 'среднее', low: 'простое' };
export const QUALITY: Record<Level, Quality> = {
  high: { light: 4, normals: true, haze: true, shimmer: true, glow: true, scale: 1, pieces: 3600 },
  medium: { light: 6, normals: true, haze: false, shimmer: false, glow: true, scale: 0.85, pieces: 2600 },
  low: { light: 6, normals: false, haze: false, shimmer: false, glow: false, scale: 0.6, pieces: 1400 },
};

/** Первые кадры собирают шейдеры и к делу не относятся. */
const SKIP = 10;
const PROBE = 24;
/** Кадр высокого уровня вместе с видеокартой, мс: до первого порога остаёмся, до второго — средний, дальше — простой. */
const LIMITS = [12, 24] as const;
/** Окно слежения и средний кадр, после которого пора вниз: 19 мс — это 52 кадра в секунду. */
const WINDOW = 2000;
const SLOW = 19;

/**
 * Сначала меряет несколько кадров высокого уровня целиком, потом следит за частотой.
 * Вниз ступает после двух плохих окон подряд, вверх сам не возвращается, чтобы картинка не прыгала.
 */
export class QualityPicker {
  level: Level;
  private seen = 0;
  private probes: number[] = [];
  private span = 0;
  private frames = 0;
  private bad = 0;
  private fixed: boolean;

  constructor(fixed: Level | null = null) {
    this.level = fixed ?? 'high';
    this.fixed = fixed !== null;
  }

  /** Нужен честный замер: после кадра подождать видеокарту и сообщить время в probe. */
  get probing(): boolean {
    return !this.fixed && this.probes.length < PROBE;
  }

  /** Выбрано вручную: больше не вмешиваемся. */
  fix(level: Level): void {
    this.level = level;
    this.fixed = true;
  }

  probe(ms: number): void {
    if (!this.probing || this.seen++ < SKIP) return;
    this.probes.push(ms);
    if (this.probes.length < PROBE) return;
    const mid = [...this.probes].sort((a, b) => a - b)[PROBE >> 1];
    this.level = LEVELS[mid <= LIMITS[0] ? 0 : mid <= LIMITS[1] ? 1 : 2];
  }

  /** Время от кадра до кадра. */
  frame(ms: number): void {
    // Провал в четверть секунды — это свёрнутая вкладка, а не слабая видеокарта.
    if (this.fixed || this.probing || ms > 250) return;
    this.span += ms;
    this.frames++;
    if (this.span < WINDOW) return;
    this.bad = this.span / this.frames > SLOW ? this.bad + 1 : 0;
    this.span = this.frames = 0;
    if (this.bad < 2) return;
    this.bad = 0;
    this.level = LEVELS[Math.min(LEVELS.length - 1, LEVELS.indexOf(this.level) + 1)];
  }
}

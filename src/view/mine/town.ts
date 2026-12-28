import { SHAFT } from '../../core/mine';
import { ART } from '../art';
import type { Fx } from './fx';
import type { Lamp, Thing } from './renderer';

type Tint = Thing['tint'];

const flicker = (time: number, n: number): number => 0.94 + 0.04 * Math.sin(time * 9.1 + n * 5) + 0.03 * Math.sin(time * 14.7 + n * 11);
const LAMP = [1.75, 0.86, 0.3] as const;
/** Сумерки: дома темнее и холоднее, чем на картинке. */
const DUSK: Tint = [0.6, 0.57, 0.66, 1];

/** Копёр относительно земли. Ось шахты проходит через просвет между передними ногами. */
export const HEADFRAME = { x: SHAFT + 5 - 32.9, y: -82, w: 62.8, h: 84 } as const;

/** Поверхность над шахтой: небо, старый копёр, плавильня, дом шахтёра и бригадир. */
export class Town {
  things: Thing[] = [];
  lamps: Lamp[] = [];
  private smoke = 0;

  /** ground — строка земли, left — левый край экрана в клетках. */
  update(ground: number, left: number, time: number, dt: number, fx: Fx): void {
    const g = ground;
    // Небо почти стоит на месте: сдвигается вдесятеро медленнее города.
    this.things = [{ name: 'sky', x: left * 0.9 - 20, y: g - 262, w: 228, h: 342, self: 1, tint: [1.12, 1.1, 1.1, 1] }];
    this.lamps = [{ x: left - 60, y: g - 78, z: 46, radius: 250, face: 0, color: [0.72, 0.31, 0.1] }];

    const works = this.house('b_smelter', 57, g + 1.5, 88, [1.2, 1.02, 1.02, 1], time, 1);
    const home = this.house('b_house', 22.5, g + 2, 54, [0.82, 0.76, 0.8, 1], time, 2);
    // Свет крыльца и ворот плавильни.
    this.lamps.push(this.lamp(home.x + home.w * 0.08, home.y + home.h * 0.56, 1, 30, time), this.lamp(works.x + works.w * 0.46, g - 26, 2, 44, time));

    // Копёр стоит над шахтой: клеть ходит между его передними ногами. Два его фонаря нарисованы на картинке, здесь только их свет.
    const { x, y, w, h } = HEADFRAME;
    this.things.push({ name: 'headframe', x, y: g + y, w, h, tint: [0.78, 0.72, 0.76, 1], relief: 0.8, gloss: 0.12, glow: 1.5 });
    this.lamps.push(this.lamp(x + w * 0.235, g + y + h * 0.12, 3, 30, time), this.lamp(x + w * 0.77, g + y + h * 0.12, 4, 24, time), this.lamp(x + w * 0.4, g - 30, 9, 46, time));
    this.things.push({ name: 'rails', x: 0, y: g - 4.6, w: 120, h: 7, tint: DUSK }, { name: 'rails', x: 118, y: g - 4.6, w: 28, h: 7, part: [0, 0, 0.233, 1], tint: DUSK });
    this.things.push({ name: 'minecart', x: 88, y: g - 21, w: 16.8, h: 19.2, tint: [0.85, 0.76, 0.76, 1], relief: 0.7, gloss: 0.2 });
    // Бригадир ждёт у копра и дышит.
    const breath = Math.sin(time * 1.7) * 0.12;
    this.things.push({ name: 'foreman', x: 129, y: g - 21.5 - breath, w: 10.4, h: 22 + breath, tint: [1.7, 1.5, 1.45, 1], relief: 0.7, gloss: 0.1 });
    for (const [x, n] of [[79, 7], [124, 8]] as const) {
      this.things.push({ name: 'post', x, y: g - 27, w: 2, h: 29, part: [0, 0, 1, 0.3], tint: [0.7, 0.66, 0.66, 1] });
      this.lantern(x - 2, g - 33, n, time, 27);
    }

    this.smoke += dt * 11;
    for (; this.smoke > 1; this.smoke--) {
      // Устья труб на картинке плавильни.
      const [px, py] = Math.random() < 0.55 ? [0.228, 0.02] : [0.868, 0.005];
      fx.smoke(works.x + works.w * px, works.y + works.h * py);
    }
  }

  private lamp(x: number, y: number, n: number, radius: number, time: number): Lamp {
    const k = flicker(time, n);
    return { x, y, z: 10, radius, face: 0, color: [LAMP[0] * k, LAMP[1] * k, LAMP[2] * k] };
  }

  private lantern(x: number, y: number, n: number, time: number, radius: number): void {
    this.things.push({ name: 'lantern', x: x + 0.4, y: y - 1.2, w: 4.9, h: 13, tint: [1.3, 1.25, 1.2, 1], gloss: 0.7, glow: 3 });
    this.lamps.push(this.lamp(x + 3, y + 6, n, radius, time));
  }

  private house(name: string, x: number, base: number, w: number, tint: Tint, time: number, n: number): { x: number; y: number; w: number; h: number } {
    const h = (w * (ART[name]?.h ?? 1)) / (ART[name]?.w ?? 1);
    const box = { x, y: base - h, w, h };
    this.things.push({ name, ...box, tint, relief: 0.8, gloss: 0.15 });
    const k = flicker(time, n);
    this.things.push({ name: `${name}.win`, ...box, self: 2, tint: [1.0 * k, 0.5 * k, 0.15 * k, 0.94] });
    // Переплёт: на картинке стёкла пустые, без него окно — просто светлый прямоугольник.
    const cell = w / (ART[name]?.w ?? 1);
    for (const [x0, y0, x1, y1] of ART[`${name}.win`]?.windows ?? []) {
      const [ww, wh] = [(x1 - x0) * cell, (y1 - y0) * cell];
      const [cols, rows] = [Math.max(2, Math.round(ww / 3)), Math.max(2, Math.round(wh / 3.4))];
      for (let i = 1; i < cols; i++) this.things.push({ name: 'dark', x: x + x0 * cell + (ww * i) / cols - 0.2, y: box.y + y0 * cell, w: 0.4, h: wh });
      for (let i = 1; i < rows; i++) this.things.push({ name: 'dark', x: x + x0 * cell, y: box.y + y0 * cell + (wh * i) / rows - 0.2, w: ww, h: 0.4 });
    }
    return box;
  }
}

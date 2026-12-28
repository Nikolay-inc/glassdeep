/** Частицы: камешки с края хода, пыль от кирки, пылинки в луче, искры. Только картинка, на мир не влияет. */

interface Bit {
  kind: 'stone' | 'puff' | 'spark' | 'ember';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  /** Возраст и срок жизни, секунды. */
  t: number;
  life: number;
  spin: number;
  seed: number;
  tone: readonly [number, number, number];
  /** Плотность клуба. */
  thick: number;
}

const MAX = 640;
const MOTES = 260;
/** Пылинки живут в полосе такой высоты, она повторяется по всей шахте. */
const MOTE_BOX = 420;
const SANDY = [0.36, 0.26, 0.19] as const;
const FIRE = [1, 0.62, 0.2] as const;
const SOOT = [0.055, 0.05, 0.055] as const;

/** Небо над городом: звёзды ночью, дождь или снег, огни вдали. */
export interface Weather {
  left: number;
  top: number;
  ground: number;
  night: number;
  /** Сила осадков 0..1 и что идёт. */
  fall: number;
  snow: boolean;
  /** Огни до горизонта: 0..1. */
  lights: number;
}

/** Число от 0 до 1, своё у каждой капли и звезды. */
const own = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export class Fx {
  weather: Weather | null = null;
  private bits: Bit[] = [];
  private readonly motes = Array.from({ length: MOTES }, () => ({ x: Math.random() * 180, y: Math.random() * MOTE_BOX, vx: 0, vy: 0, s: Math.random(), p: Math.random() * 6.3 }));
  /** Закрыта ли клетка: камешки отскакивают от породы. */
  solid: (x: number, y: number) => boolean = () => false;
  dust = true;

  private add(b: Partial<Bit> & Pick<Bit, 'kind' | 'x' | 'y' | 'life' | 'size'>): void {
    if (this.bits.length >= MAX) this.bits.splice(0, 20);
    this.bits.push({ vx: 0, vy: 0, t: 0, spin: 0, seed: Math.random() * 100, tone: SANDY, thick: 1, ...b });
  }

  /** Удар кирки: n — сколько клеток выбито. */
  dig(x: number, y: number, n: number): void {
    const count = Math.min(7, 1 + n / 9);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      this.add({ kind: 'stone', x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 4, vx: Math.cos(a) * 9 * Math.random(), vy: -8 * Math.random(), size: 0.7 + Math.random() ** 3 * 2.4, life: 0.9 + Math.random() * 1.4, spin: Math.random() * 14 - 7 });
    }
    if (Math.random() < 0.55) this.puff(x + Math.random() * 6 - 3, y + Math.random() * 4 - 1, 4 + Math.random() * 5, 0.5);
  }

  puff(x: number, y: number, size: number, up: number): void {
    this.add({ kind: 'puff', x, y, vx: Math.random() * 6 - 3, vy: -up * (2 + Math.random() * 4), size, life: 1.4 + Math.random() * 1.6 });
  }

  /** Обвал: вдоль фронта сыплются камни и клубится пыль. */
  fall(y: number): void {
    for (let i = 0; i < 5; i++) {
      const x = 3 + Math.random() * 164;
      this.add({ kind: 'stone', x, y: y - 3 - Math.random() * 8, vx: Math.random() * 16 - 8, vy: 20 + Math.random() * 50, size: 1 + Math.random() ** 2 * 4.5, life: 0.5 + Math.random() * 0.7, spin: Math.random() * 14 - 7 });
      if (i < 4) this.add({ kind: 'puff', x: Math.random() * 176, y: y + Math.random() * 10 - 6, vx: Math.random() * 20 - 10, vy: 6 - Math.random() * 16, size: 7 + Math.random() * 9, life: 1.1 + Math.random() * 1.3, thick: 2.6 });
    }
  }

  /** Взрыв: осколки во все стороны, искры и густой дым. */
  blast(x: number, y: number, r: number): void {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const from = r * Math.sqrt(Math.random()) * 0.9;
      const v = 30 + Math.random() * 90;
      const at = { x: x + Math.cos(a) * from, y: y + Math.sin(a) * from, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20 };
      this.add({ kind: 'stone', ...at, size: 0.9 + Math.random() ** 2 * 4.2, life: 0.9 + Math.random() * 1.5, spin: Math.random() * 20 - 10 });
      if (i % 2) this.spark(at.x, at.y, 90);
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const from = r * Math.random();
      this.add({ kind: 'puff', x: x + Math.cos(a) * from, y: y + Math.sin(a) * from, vx: Math.cos(a) * 26, vy: Math.sin(a) * 22 - 8, size: 5 + Math.random() * 6, life: 1.6 + Math.random() * 1.8, tone: i % 3 ? SANDY : SOOT, thick: 2.8 });
    }
  }

  /** Кирка высекает искры из валуна. */
  strike(x: number, y: number): void {
    for (let i = 0; i < 3; i++) this.spark(x + Math.random() * 3 - 1.5, y + Math.random() * 3 - 1.5, 34);
  }

  /** Брак в бункере дымит. */
  fume(x: number, y: number): void {
    this.add({ kind: 'puff', x, y, vx: Math.random() * 6 - 3, vy: -14 - Math.random() * 8, size: 4, life: 1.3 + Math.random(), tone: SOOT });
  }

  /** Дым из трубы: растёт, светлеет и уходит вправо по ветру. */
  smoke(x: number, y: number): void {
    this.add({ kind: 'puff', x, y, vx: 3.5 + Math.random() * 3, vy: -13 - Math.random() * 5, size: 3, life: 7 + Math.random() * 3, tone: SOOT });
  }

  spark(x: number, y: number, power: number): void {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const v = power * (0.4 + Math.random());
    this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 0.25 + Math.random() * 0.3, life: 0.35 + Math.random() * 0.8, tone: FIRE });
  }

  ember(x: number, y: number): void {
    this.add({ kind: 'ember', x, y, vx: Math.random() * 4 - 2, vy: -6 - Math.random() * 9, size: 0.22 + Math.random() * 0.25, life: 1.5 + Math.random() * 2, tone: FIRE });
  }

  step(dt: number, time: number): void {
    for (const b of this.bits) {
      b.t += dt;
      if (b.kind === 'puff') {
        const slow = b.tone === SOOT ? 0.18 : 1;
        b.vx *= 1 - 1.6 * dt * slow;
        b.vy *= 1 - 1.2 * dt * slow;
        b.size += dt * (b.tone === SOOT ? 2.6 : 4.5);
      } else if (b.kind === 'ember') {
        b.vx += Math.sin(time * 3 + b.seed) * 14 * dt;
      } else {
        b.vy += (b.kind === 'stone' ? 130 : 90) * dt;
        const [nx, ny] = [b.x + b.vx * dt, b.y + b.vy * dt];
        if (this.solid(nx, ny)) {
          if (this.solid(b.x, ny)) b.vy *= -0.28;
          else b.vx *= -0.4;
          b.vx *= 0.75;
          b.spin *= 0.6;
          if (this.solid(b.x, b.y)) b.t = b.life;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.t < b.life);
    for (const m of this.motes) {
      m.vx += (Math.sin(time * 0.5 + m.p + m.y * 0.05) * 1.6 - m.vx) * dt;
      m.vy += (Math.cos(time * 0.4 + m.p * 2 + m.x * 0.05) * 1.1 - 0.3 - m.vy) * dt;
      m.x = (m.x + m.vx * dt + 180) % 180;
      m.y = (m.y + m.vy * dt + MOTE_BOX) % MOTE_BOX;
    }
  }

  stones(each: (x: number, y: number, size: number, angle: number, column: number, bright: number) => void): void {
    for (const b of this.bits) {
      if (b.kind !== 'stone') continue;
      const fade = Math.min(1, (b.life - b.t) * 4);
      each(b.x, b.y, b.size * fade, b.seed + b.spin * b.t, Math.floor(b.seed) % 6, 0.75);
    }
  }

  /** soft < 0 — клуб пыли, иначе точка: чем больше число, тем резче спадает. */
  dots(each: (x: number, y: number, rx: number, ry: number, angle: number, r: number, g: number, b: number, a: number, soft: number) => void): void {
    if (this.weather) this.sky(this.weather, performance.now() / 1000, each);
    for (const b of this.bits) {
      const k = 1 - b.t / b.life;
      if (b.kind === 'puff') each(b.x, b.y, b.size, b.size, 0, ...b.tone, Math.min(1, b.t * 8) * k * k * (b.tone === SOOT ? 0.95 : 0.2 * b.thick), -1 - (b.seed % 50));
      else if (b.kind === 'spark') {
        const v = Math.hypot(b.vx, b.vy);
        each(b.x, b.y, b.size * (1 + v * 0.05), b.size, Math.atan2(b.vy, b.vx), b.tone[0] * k * 2, b.tone[1] * k * k * 2, b.tone[2] * k * k, 0, 0.6);
      } else if (b.kind === 'ember') {
        const f = k * (0.6 + 0.4 * Math.sin(b.t * 17 + b.seed));
        each(b.x, b.y, b.size * 1.6, b.size * 1.6, 0, b.tone[0] * f, b.tone[1] * f * 0.8, b.tone[2] * f * 0.6, 0, 1.2);
      }
    }
  }

  private sky(w: Weather, time: number, each: Parameters<Fx['dots']>[0]): void {
    const high = w.ground - w.top;
    // Звёзды — только выше террикона, иначе они проступят на склоне.
    if (w.night > 0.05) {
      for (let i = 0; i < 70; i++) {
        const k = w.night * (0.35 + 0.65 * own(i, 3) ** 2) * (0.75 + 0.25 * Math.sin(time * (0.6 + own(i, 4)) + i));
        const r = 0.25 + 0.4 * own(i, 5) ** 3;
        each(w.left + own(i, 1) * 180, w.ground - 158 - own(i, 2) * 110, r, r, 0, 0.85 * k, 0.9 * k, k, 0, 0.7);
      }
    }
    if (w.lights > 0) {
      for (let i = 0; i < 60; i++) {
        const k = w.lights * (0.35 + 0.65 * w.night) * (0.7 + 0.3 * Math.sin(time * 1.3 + i * 2.7));
        each(w.left * 0.8 + own(i, 6) * 340 - 100, w.ground - 42 - own(i, 7) ** 2 * 26, 0.55, 0.4, 0, k, 0.66 * k, 0.26 * k, 0, 0.9);
      }
    }
    if (w.fall <= 0) return;
    const n = Math.floor((w.snow ? 190 : 150) * w.fall);
    for (let i = 0; i < n; i++) {
      const near = 0.45 + 0.55 * own(i, 8);
      const v = w.snow ? 13 * near : 210 * near;
      const wind = w.snow ? 5 : 26;
      const y = (own(i, 9) * high + time * v) % high;
      const x = (((own(i, 10) * 200 + time * wind * near + (w.snow ? Math.sin(time * 0.9 + i) * 3 : 0)) % 200) + 200) % 200;
      if (w.snow) each(w.left + x - 10, w.top + y, 0.62 * near, 0.62 * near, 0, 0.5 * near, 0.54 * near, 0.62 * near, 0, 0.4);
      else each(w.left + x - 10, w.top + y, 4.6 * near, 0.16, Math.atan2(210, 26), 0.17 * near, 0.2 * near, 0.25 * near, 0, 0.3);
    }
  }

  /** Пылинки видны только на свету, поэтому их яркость считает тот, кто знает лампы. */
  drift(top: number, each: (x: number, y: number, size: number, shine: number) => void): void {
    if (this.dust) for (const m of this.motes) each(m.x, m.y + Math.ceil((top - m.y) / MOTE_BOX) * MOTE_BOX, 0.2 + m.s ** 3 * 0.55, (0.55 - 0.3 * m.s) * (0.6 + 0.4 * Math.sin(m.p + performance.now() * 0.0011)));
  }
}

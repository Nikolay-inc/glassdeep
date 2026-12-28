import Phaser from 'phaser';
import { STEPS_PER_SECOND, W, WALL } from '../core/sand';
import { LAB_PLAN, MineSection, SHAFT, ROWS, type Point } from '../core/mine';
import type { Art } from './art';
import { Fx } from './mine/fx';
import { LEVELS, LEVEL_NAMES, QUALITY, QualityPicker } from './mine/quality';
import { MineRenderer, type Frame, type Lamp } from './mine/renderer';
import { Panel } from './mine/panel';
import { Smelter, drawn } from './mine/smelter';
import { Town } from './mine/town';

const MAX_STEPS = 8;
const CELL = 6;
/** Участок в 272 клетки — это 25 метров глубины. */
const METRE = ROWS / 25;
/** Сколько клеток породы выдерживает кирка на стенде. Настоящая прочность появится в пункте 2.4. */
const STRENGTH = 9000;
/** Земля стоит выше участка, между ними глина: сверху вниз мир непрерывный. */
const GROUND = -130;
/** Где на стенде проходит граница глины и бурого камня. */
const BORDER = { clay: 900, both: 104, rock: -200 } as const;

/** Стенд ?lab=1: поверхность, один участок под ней, панель и переключатели картинки. */
export class LabScene extends Phaser.Scene {
  section = new MineSection(LAB_PLAN);
  mine!: MineRenderer;
  readonly fx = new Fx();
  readonly smelter = new Smelter();
  border: number = BORDER.both;
  /** Время кадра и доля подготовки картинки, мс. */
  readonly times = { frame: 0, sim: 0, draw: 0 };
  /** Для замеров: ждать, пока видеокарта закончит кадр. */
  sync = false;
  private picker = new QualityPicker(LEVELS.find((l) => l === new URLSearchParams(location.search).get('q')) ?? null);

  private last = 0;
  private debt = 0;
  private finger: { x: number; y: number } | null = null;
  private lamp = { x: 88, y: 92, power: 0.3, dx: 0, dy: 1, focus: 0 };
  private shake = 0;
  readonly town = new Town();
  /** Камера: 0 — у шахты, 1 — на поверхности. */
  private lift = 0;
  up = false;
  private hud!: Panel;
  private worn = 0;
  private show: { path: Point[]; at: number } | null = null;
  private counters = { since: 0, frames: 0, sim: 0, draw: 0, worst: 0 };

  constructor(private readonly art: Art, private readonly perf: boolean) {
    super('lab');
  }

  create(): void {
    const renderer = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const init = (): void => {
      const hidden: number[] = this.section.hoppers.flatMap((h) => h.walls);
      for (let y = 0; y < ROWS; y++) for (let x = SHAFT; x < W; x++) if (this.section.grid.g[y * W + x] === WALL) hidden.push(y * W + x);
      this.mine = new MineRenderer(renderer.gl, this.art, hidden);
      for (const { name, image } of drawn(this.art.image('beam'), this.art.image('boulder_2'))) this.mine.assets.add(name, image, 1, 1);
    };
    init();
    renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, init);
    this.fx.solid = (x, y) => {
      const c = this.section.grid.g[Math.floor(y) * W + Math.floor(x)];
      return x < 1 || x > W - 1 || y < 0 || y > ROWS - 4 || (c > 0 && c <= WALL);
    };
    const ext = this.add.extern() as Phaser.GameObjects.Extern & { render: () => void };
    ext.render = () => this.paint();
    this.touch();
    this.hud = new Panel(this.art, () => this.collapse(), () => (this.up = !this.up));
    this.switches();
    this.last = performance.now();
  }

  /** Верхняя строка экрана: участок стоит чуть ниже середины, лишнее место — порода. */
  private get top(): number {
    const tall = this.scale.height / CELL;
    // На коротком экране печь поднимается над панелью: панель занимает снизу около 34 клеток.
    const mine = Math.max((ROWS - tall) * 0.62, ROWS - tall + 34);
    return mine + (GROUND - tall * 0.66 - mine) * this.lift * this.lift * (3 - 2 * this.lift);
  }

  /** На поверхности камера чуть правее, чтобы копёр был виден целиком. */
  private get left(): number {
    return 18 * this.lift * this.lift * (3 - 2 * this.lift);
  }

  private touch(): void {
    const canvas = this.game.canvas;
    const at = (e: PointerEvent): { x: number; y: number } => {
      const r = canvas.getBoundingClientRect();
      return { x: this.left + ((e.clientX - r.left) / r.width) * W, y: this.top + ((e.clientY - r.top) / r.height) * (this.scale.height / CELL) };
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.show = null;
      this.finger = at(e);
      this.dig(this.finger, this.finger);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.finger) return;
      const p = at(e);
      this.dig(this.finger, p);
      this.finger = p;
    });
    for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, () => (this.finger = null));
  }

  private dig(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const n = this.section.dig(a.x, a.y, b.x, b.y);
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const d = Math.hypot(dx, dy);
    if (d > 0.4) {
      this.lamp.dx += (dx / d - this.lamp.dx) * 0.25;
      this.lamp.dy += (dy / d - this.lamp.dy) * 0.25;
    }
    if (n > 0) {
      this.worn += n;
      this.fx.dig(b.x, b.y, n);
      this.shake = Math.min(1, this.shake + n * 0.006);
    }
  }

  restart(): void {
    this.section = new MineSection(LAB_PLAN);
    this.show = null;
    this.worn = 0;
  }

  /** Обвал: участок вздрагивает и засыпается заново. */
  private collapse(): void {
    this.restart();
    this.finger = null;
    this.shake = 1;
  }

  /** Прокопать участок по решению: удобно смотреть и снимать, не водя пальцем. */
  demo(): void {
    this.restart();
    this.show = { path: LAB_PLAN.solution.flatMap((line) => [...line]), at: 0 };
  }

  private playDemo(dt: number): void {
    const s = this.show;
    if (!s) return;
    const lines = LAB_PLAN.solution;
    let left = dt * 62;
    while (left > 0) {
      const i = Math.floor(s.at);
      const a = s.path[i];
      const b = s.path[i + 1];
      if (!b) {
        this.show = null;
        this.finger = null;
        return;
      }
      const jump = lines.some((l) => l[0] === b);
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const step = jump ? 1 : Math.min(left / span, 1 - (s.at - i));
      const [p, q] = [s.at - i, s.at - i + step];
      const from = { x: a[0] + (b[0] - a[0]) * p, y: a[1] + (b[1] - a[1]) * p };
      const to = { x: a[0] + (b[0] - a[0]) * q, y: a[1] + (b[1] - a[1]) * q };
      if (!jump) this.dig(from, to);
      this.finger = to;
      s.at = q >= 1 - 1e-9 ? i + 1 : s.at + step;
      left -= jump ? 0 : Math.max(0.05, step * span);
    }
  }

  update(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.counters.worst = Math.max(this.counters.worst, now - this.last);
    this.picker.frame(now - this.last);
    this.mine.quality = QUALITY[this.picker.level];
    this.last = now;
    this.playDemo(dt);
    const t0 = performance.now();
    this.debt = Math.min(this.debt + dt * STEPS_PER_SECOND, MAX_STEPS);
    for (; this.debt >= 1; this.debt--) this.section.tick();
    this.counters.sim += performance.now() - t0;

    const l = this.lamp;
    if (this.finger) {
      l.x += (this.finger.x - l.x) * Math.min(1, dt * 16);
      l.y += (this.finger.y - l.y) * Math.min(1, dt * 16);
    }
    l.power += ((this.finger ? 1 : 0.28) - l.power) * Math.min(1, dt * (this.finger ? 9 : 1.6));
    l.focus += ((this.finger ? 1 : 0) - l.focus) * Math.min(1, dt * 4);
    this.lift = Math.max(0, Math.min(1, this.lift + (this.up ? dt : -dt) / 1.6));
    this.town.update(GROUND, this.left, now / 1000, dt, this.fx);
    this.shake *= Math.exp(-dt * 7);
    if (this.section.phase === 'melt') this.shake = Math.max(this.shake, 0.16 * this.smelter.fire);
    this.fx.step(dt, now / 1000);
    this.smelter.update(this.section, now / 1000, dt, this.fx);
    const middle = this.top + this.scale.height / CELL / 2;
    this.hud.update(Math.max(0, (middle - GROUND) / METRE), Math.max(0, 1 - this.worn / STRENGTH), this.up);
    this.measure(now);
  }

  private paint(): void {
    const t0 = performance.now();
    const time = t0 / 1000;
    const { smelter, lamp: l } = this;
    const k = l.power * (1 + 0.04 * Math.sin(time * 11) + 0.03 * Math.sin(time * 17.3));
    const f: Frame = {
      time,
      section: this.section,
      lamps: this.seen([{ x: l.x, y: l.y, z: 8, radius: 66, face: 1, color: [3.7 * k, 2.35 * k, 1.1 * k] }, ...smelter.lamps, ...this.town.lamps]),
      beam: [l.dx, l.dy, l.focus],
      back: smelter.back,
      front: [...smelter.front, ...this.boulders(), ...this.near()],
      metal: smelter.metal,
      ground: GROUND,
      town: this.top < GROUND + 4 ? this.town.things : [],
      heat: smelter.heat,
      shimmer: [232, 34, 0.35 + smelter.fire * 1.4],
      border: this.border,
      shake: [Math.sin(time * 61) * this.shake * 0.5, Math.cos(time * 53) * this.shake * 0.5],
      fx: this.fx,
    };
    this.mine.draw({ left: this.left, top: this.top, cellsPerPixel: 1 / CELL, width: this.scale.width, height: this.scale.height }, f);
    if (this.sync) this.mine.wait();
    this.counters.draw += performance.now() - t0;
    if (this.picker.probing) {
      this.mine.wait();
      this.picker.probe(performance.now() - t0);
    }
  }

  /** Лампы, чей свет попадает на экран: место в шейдере только на дюжину. */
  private seen(lamps: Lamp[]): Lamp[] {
    const bottom = this.top + this.scale.height / CELL;
    // Первым всегда идёт фонарь: только у него есть луч.
    return lamps.filter((l, i) => !i || (l.y + l.radius > this.top && l.y - l.radius < bottom));
  }

  private boulders(): Frame['front'] {
    return LAB_PLAN.boulders.flatMap((b, i) => [
      { name: 'shadow', x: b.cx - b.rx * 1.3, y: b.cy - b.ry * 1.25, w: b.rx * 2.6, h: b.ry * 2.6 },
      { name: `boulder_${i * 2 + 3}`, x: b.cx - b.rx * 1.1, y: b.cy - b.ry * 1.13, w: b.rx * 2.2, h: b.ry * 2.26, relief: 0.9, gloss: 0.16, set: true, tint: [1.55, 1.25, 0.98, 1] },
    ]);
  }

  /** Камни у самой камеры: тёмные, не в фокусе, чуть сдвигаются вслед за фонарём. */
  private near(): Frame['front'] {
    const bottom = this.top + this.scale.height / CELL;
    const [dx, dy] = [(90 - this.lamp.x) * 0.05, (136 - this.lamp.y) * 0.03];
    return [
      { name: 'near', x: -27 + dx, y: bottom - 27 + dy, w: 58, h: 46, relief: 0, gloss: 0 },
      // На поверхности верхний камень висел бы в небе.
      { name: 'near', x: -24 + dx - 60 * this.lift, y: this.top - 20 + dy, w: 42, h: 36, part: [1, 0, -1, 1], relief: 0, gloss: 0 },
    ];
  }

  private measure(now: number): void {
    const c = this.counters;
    c.frames++;
    if (now - c.since < 1000) return;
    const span = now - c.since;
    if (span < 2000) Object.assign(this.times, { frame: span / c.frames, sim: c.sim / c.frames, draw: c.draw / c.frames });
    const box = document.getElementById('perf')!;
    if (this.perf && span < 2000) {
      box.hidden = false;
      box.textContent = [
        `${((c.frames * 1000) / span).toFixed(0)} кадр/с, худший кадр ${c.worst.toFixed(1)} мс`,
        `симуляция ${this.times.sim.toFixed(2)} мс, картинка ${this.times.draw.toFixed(2)} мс`,
        `качество ${LEVEL_NAMES[this.picker.level]}`,
        `кусков ${this.mine.pieceCount}, клеток в движении ${this.section.grid.moved}`,
      ].join('\n');
    }
    this.counters = { since: now, frames: 0, sim: 0, draw: 0, worst: 0 };
  }

  /** Переключатели стенда спрятаны за одной кнопкой, чтобы не закрывать картинку. */
  private switches(): void {
    const box = document.createElement('div');
    box.id = 'lab';
    document.getElementById('game')!.append(box);
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = 'Стенд';
    open.setAttribute('aria-expanded', 'false');
    open.addEventListener('click', () => open.setAttribute('aria-expanded', String(box.classList.toggle('open'))));
    box.append(open);
    const button = (label: () => string, click: () => void): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label();
      b.addEventListener('click', () => {
        click();
        b.textContent = label();
      });
      box.append(b);
    };
    const rocks = ['both', 'clay', 'rock'] as const;
    const rockNames = { both: 'стык', clay: 'глина', rock: 'бурая' };
    let rock = 0;
    button(() => `Свет: ${this.mine.lit ? 'есть' : 'нет'}`, () => (this.mine.lit = !this.mine.lit));
    button(() => `Качество: ${LEVEL_NAMES[this.picker.level]}`, () => this.picker.fix(LEVELS[(LEVELS.indexOf(this.picker.level) + 1) % 3]));
    button(() => `Материалы: ${this.mine.materials ? 'есть' : 'нет'}`, () => (this.mine.materials = !this.mine.materials));
    button(() => `Порода: ${rockNames[rocks[rock]]}`, () => (this.border = BORDER[rocks[(rock = (rock + 1) % 3)]]));
    button(() => 'Плавка', () => this.section.fillAndMelt());
    button(() => 'Показ', () => this.demo());
    button(() => 'Заново', () => this.restart());
  }
}

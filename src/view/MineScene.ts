import Phaser from 'phaser';
import { CAVE, FALL_SWEEP, HOPPER_TOP, ROWS, SPOILED, type MineEvent, type Point } from '../core/mine';
import { DIRT, EMPTY, STEPS_PER_SECOND, STONE, W, WALL } from '../core/sand';
import type { World } from '../core/world';
import type { Art } from './art';
import { CELL, Camera, GROUND } from './camera';
import { Controls } from './controls';
import { Fx } from './mine/fx';
import { Lift } from './mine/lift';
import { Panel } from './mine/panel';
import { LEVELS, LEVEL_NAMES, QUALITY, QualityPicker } from './mine/quality';
import { MineRenderer, type Frame, type Lamp, type Thing } from './mine/renderer';
import { LIGHTS } from './mine/shaders';
import { INGOT, LOADED, Smelter, drawn } from './mine/smelter';
import { Sound } from './mine/sound';
import { layerNear } from './mine/strata';
import { Switches } from './mine/switches';
import { Town } from './mine/town';

/** За кадр не больше стольких шагов: дальше мир замедляется, но не пропускает шаги. */
const MAX_STEPS = 8;
/** Участок просыпается чуть раньше, чем попадает на экран. */
const WAKE = 20;
const SAVE_EVERY = 3;

export interface Start {
  world: World;
  art: Art;
  /** Строка мира в центре экрана из сохранения. */
  cy: number | null;
  perf: boolean;
  /** Стенд: переключатели картинки, мир не сохраняется. */
  lab: boolean;
  save: (cy: number) => void;
}

/** Игра: город, шахта под ним и панель. Картинка только читает мир, меняют его команды World. */
export class MineScene extends Phaser.Scene {
  mine!: MineRenderer;
  view!: Camera;
  controls!: Controls;
  readonly fx = new Fx();
  readonly town = new Town();
  readonly lift = new Lift(GROUND);
  private readonly audio = new Sound();
  /** Время кадра и доля подготовки картинки, мс. */
  readonly times = { frame: 0, sim: 0, draw: 0 };
  /** Для замеров: ждать, пока видеокарта закончит кадр. */
  sync = false;
  readonly picker = new QualityPicker(LEVELS.find((l) => l === new URLSearchParams(location.search).get('q')) ?? null);
  private readonly smelters = new Map<number, Smelter>();
  private hud!: Panel;
  private last = 0;
  private debt = 0;
  private savedAt = 0;
  private savedStamp = '';
  private lamp = { x: 88, y: 92, power: 0.3, dx: 0, dy: 1, focus: 0 };
  private shake = 0;
  /** Слиток готов: сколько секунд прошло и с какого участка. */
  private leaving: { section: number; t: number; sent: boolean } | null = null;
  private show: { lines: Point[][]; line: number; at: number } | null = null;
  private counters = { since: 0, frames: 0, sim: 0, draw: 0, worst: 0 };

  constructor(private readonly start: Start) {
    super('mine');
  }

  get world(): World {
    return this.start.world;
  }

  create(): void {
    const { world, art } = this.start;
    this.view = new Camera(world);
    this.resize();
    this.view.jump(this.start.cy ?? this.view.frame(world.current));
    const renderer = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const init = (): void => {
      this.mine = new MineRenderer(renderer.gl, art);
      for (const { name, image } of drawn(art.image('beam'), art.image('boulder_2'))) this.mine.assets.add(name, image, 1, 1);
    };
    init();
    renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, init);
    this.fx.solid = (x, y) => {
      if (x < 1 || x > W - 1) return true;
      const c = this.cell(x, y);
      return c > EMPTY && c <= WALL;
    };
    const ext = this.add.extern() as Phaser.GameObjects.Extern & { render: () => void };
    ext.render = () => this.paint();

    this.controls = new Controls(this.game.canvas, this.view, {
      dig: (x0, y0, x1, y1) => {
        this.show = null;
        this.dig(x0, y0, x1, y1);
      },
      press: () => world.skip(),
    });
    this.hud = new Panel(art, () => this.collapse(), () => this.view.goTo(this.view.cy < this.view.frame(0) - 20 ? this.view.frame(world.current) : this.view.town, 1.2));
    if (this.start.lab) new Switches(this);
    this.resetLamp();
    this.lift.y = this.lift.dock(world.current);

    this.scale.on(Phaser.Scale.Events.RESIZE, () => {
      this.resize();
      this.view.jump(this.view.cy);
    });
    const save = (): void => this.save(true);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && save());
    this.last = performance.now();
  }

  private resize(): void {
    this.view.width = this.scale.width;
    this.view.height = this.scale.height;
  }

  /** Клетка мира. Над землёй пусто, ниже последнего участка — порода. */
  private cell(x: number, y: number): number {
    if (y < 0) return y < GROUND ? EMPTY : DIRT;
    const i = Math.floor(y / ROWS);
    const s = this.world.section(i);
    return s ? s.grid.g[Math.floor(y - i * ROWS) * W + Math.floor(x)] : DIRT;
  }

  private dig(x0: number, y0: number, x1: number, y1: number): void {
    const n = this.world.dig(x0, y0, x1, y1);
    const [dx, dy] = [x1 - x0, y1 - y0];
    const d = Math.hypot(dx, dy);
    const l = this.lamp;
    if (d > 0.4) {
      l.dx += (dx / d - l.dx) * 0.25;
      l.dy += (dy / d - l.dy) * 0.25;
    }
    if (n > 0) {
      this.fx.dig(x1, y1, n);
      this.audio.dig(n);
      this.shake = Math.min(1, this.shake + n * 0.006);
    } else if (d > 0.4 && this.world.here.phase === 'play' && this.cell(x1, y1) === STONE && y1 % ROWS < CAVE) {
      this.fx.strike(x1 - (dx / d) * 2, y1 - (dy / d) * 2);
      this.audio.stone();
    }
  }

  collapse(): void {
    const { view, world } = this;
    const cy = view.frame(world.current);
    // Обвал должен быть виден: если игрок смотрит в другое место, возвращаем его.
    if (Math.abs(view.cy - cy) > 60) view.goTo(cy, 0.6);
    this.show = null;
    world.collapse();
  }

  /** Фонарь ждёт у верхней залежи участка. */
  private resetLamp(): void {
    const s = this.world.here;
    const first = s.plan.deposits.reduce((a, b) => (b.cy < a.cy ? b : a));
    Object.assign(this.lamp, { x: first.cx, y: s.index * ROWS + first.cy + 10, dx: 0, dy: 1 });
  }

  /** Прокопать участок по решению: удобно смотреть и снимать, не водя пальцем. */
  demo(): void {
    const y0 = this.world.current * ROWS;
    this.show = { lines: this.world.here.plan.solution.map((l) => l.map(([x, y]) => [x, y + y0] as const)), line: 0, at: 0 };
  }

  private playDemo(dt: number): void {
    const s = this.show;
    if (!s) return;
    let left = dt * 62;
    while (left > 0) {
      const line = s.lines[s.line];
      if (!line) return void (this.show = null);
      const i = Math.floor(s.at);
      const [a, b] = [line[i], line[i + 1]];
      if (!b) {
        s.line++;
        s.at = 0;
        continue;
      }
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const from = s.at - i;
      const to = Math.min(1, from + left / span);
      const at = (k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      this.dig(...at(from), ...at(to));
      const [x, y] = at(to);
      this.controls.brush = { x, y };
      s.at = to >= 1 - 1e-9 ? i + 1 : i + to;
      left -= Math.max(0.05, (to - from) * span);
    }
    if (!s.lines[s.line]) {
      this.show = null;
      this.controls.brush = null;
    }
  }

  update(): void {
    const now = performance.now();
    const gap = now - this.last;
    const dt = Math.min(0.05, gap / 1000);
    const { world, view, fx, controls } = this;
    this.last = now;
    this.counters.worst = Math.max(this.counters.worst, gap);
    this.picker.frame(gap);
    this.mine.quality = QUALITY[this.picker.level];

    controls.update(now);
    this.playDemo(dt);
    view.update(dt);
    const seen = [Math.floor((view.top - WAKE) / ROWS), Math.floor((view.top + view.rows + WAKE) / ROWS)].map((i) => Math.max(0, Math.min(world.current, i)));
    world.setAwake(seen[0], seen[1]);

    this.debt = Math.min(this.debt + dt * STEPS_PER_SECOND, MAX_STEPS);
    const t0 = performance.now();
    for (; this.debt >= 1; this.debt--) world.tick();
    this.counters.sim += performance.now() - t0;
    for (const e of world.takeEvents()) this.on(e);

    this.carry(dt);
    this.light(dt);
    this.town.update(GROUND, view.left, now / 1000, dt, fx);
    this.stage(now / 1000, dt);
    this.shake *= Math.exp(-dt * 7);
    fx.step(dt, now / 1000);
    this.hud.update(world.metres, world.section(view.focus)!.pickLeft, view.cy < view.frame(0) - 20);
    this.measure(now);
    if (now - this.savedAt > SAVE_EVERY * 1000) this.save(false);
  }

  private light(dt: number): void {
    const l = this.lamp;
    const at = this.controls.brush;
    if (at) {
      l.x += (at.x - l.x) * Math.min(1, dt * 16);
      l.y += (at.y - l.y) * Math.min(1, dt * 16);
    }
    l.power += ((at ? 1 : 0.28) - l.power) * Math.min(1, dt * (at ? 9 : 1.6));
    l.focus += ((at ? 1 : 0) - l.focus) * Math.min(1, dt * 4);
  }

  /** Участки на экране: у каждого своя плавильня. */
  private stage(time: number, dt: number): void {
    const { view, world, smelters, lift } = this;
    const [from, to] = [Math.max(0, Math.floor(view.top / ROWS)), Math.floor((view.top + view.rows) / ROWS)];
    for (const i of smelters.keys()) if (i < from || i > to) smelters.delete(i);
    for (let i = from; i <= to; i++) {
      const s = world.section(i);
      if (!s) continue;
      if (!smelters.has(i)) smelters.set(i, new Smelter(s));
      const m = smelters.get(i)!;
      m.update(time, dt, this.fx, lift);
      if (s.phase === 'melt') this.shake = Math.max(this.shake, 0.16 * m.fire);
      if (s.phase === 'fall' && s.t < FALL_SWEEP) {
        this.shake = 1.5;
        this.fx.fall(i * ROWS + s.front);
      }
      if (s.phase === 'fail' && s.reason === 'spoiled') for (const h of s.hoppers) if (h.bad > h.need * SPOILED && Math.random() < 0.4) this.fx.fume(h.cx + Math.random() * 20 - 10, i * ROWS + HOPPER_TOP + 12);
    }
    const s = world.section(view.focus)!;
    this.audio.update(world.moved / 90, s.phase === 'fall' ? 1 - s.t / FALL_SWEEP / 1.4 : s.phase === 'fail' ? 0.25 : 0, s.phase === 'melt' ? 1 : (smelters.get(s.index)?.fire ?? 0) * 0.12);
    const inTown = view.cy < view.frame(0) - 20;
    lift.update(inTown ? null : lift.dock(this.leaving?.section ?? view.focus), this.controls.held, dt);
  }

  /** После плавки: слиток едет в клеть, клеть — наверх, а камера опускается к следующему участку. */
  private carry(dt: number): void {
    const l = this.leaving;
    if (!l) return;
    l.t += dt;
    if (!l.sent && l.t >= LOADED) {
      l.sent = true;
      this.lift.send(this.world.section(l.section)!.gains().map(({ of }) => `ingot_${INGOT[of]}`));
    }
    if (l.t < LOADED + 0.55) return;
    this.leaving = null;
    if (Math.abs(this.view.cy - this.view.frame(l.section)) > 60) return;
    if (this.world.current > l.section) {
      this.view.goTo(this.view.frame(this.world.current), 1.8);
      this.resetLamp();
    } else this.view.goTo(this.view.town, 2.6);
  }

  private on(e: MineEvent): void {
    const s = this.world.section(e.section)!;
    const y0 = e.section * ROWS;
    if (e.type === 'fall' || e.type === 'melt' || e.type === 'fail') this.controls.cancel();
    if (e.type === 'full') {
      const h = s.hoppers[e.hopper];
      this.audio.full(h.takes === 'coal');
      for (let i = 0; i < 14; i++) this.fx.ember(h.cx + Math.random() * 40 - 20, y0 + h.line + Math.random() * 6);
    }
    if (e.type === 'fail' && s.reason === 'pick') {
      this.hud.snap();
      this.audio.snap();
    }
    if (e.type === 'done') {
      this.leaving = e.first ? { section: e.section, t: 0, sent: false } : null;
      if (e.first) {
        this.audio.ingot();
        const { left, top } = this.view;
        this.hud.gain(s.gains().map(({ of, n }) => ({ icon: `ingot_${INGOT[of]}`, n })), (112 - left) / W, (y0 + 232 - top) / W);
      }
      this.save(true);
    }
  }

  private paint(): void {
    const t0 = performance.now();
    const time = t0 / 1000;
    const { view: v, lamp: l, smelters } = this;
    const k = l.power * (1 + 0.04 * Math.sin(time * 11) + 0.03 * Math.sin(time * 17.3));
    const shown = [...smelters.values()];
    const bottom = v.top + v.rows;
    const shaft = this.lift.draw(v.top, bottom, time);
    const main = smelters.get(v.focus);
    const f: Frame = {
      time,
      section: (i) => this.world.section(i),
      heat: (i) => smelters.get(i)?.heat ?? 0,
      lamps: this.seen([{ x: l.x, y: l.y, z: 8, radius: 66, face: 1, color: [3.7 * k, 2.35 * k, 1.1 * k] }, ...shown.flatMap((m) => m.lamps), ...shaft.lamps, ...this.town.lamps]),
      beam: [l.dx, l.dy, l.focus],
      back: [...shown.flatMap((m) => m.back), ...shaft.back],
      front: [...shown.flatMap((m) => m.front), ...shaft.front, ...this.near(shown)],
      metal: shown.flatMap((m) => m.metal),
      ground: GROUND,
      town: v.top < GROUND + 4 ? this.town.things : [],
      shimmer: [(main?.y0 ?? 0) + 232, 34, main ? 0.2 + main.fire * 1.5 : 0],
      layer: layerNear(v.cy),
      shake: [Math.sin(time * 61) * this.shake * 0.5, Math.cos(time * 53) * this.shake * 0.5],
      fx: this.fx,
    };
    this.mine.draw({ left: v.left, top: v.top, cellsPerPixel: 1 / CELL, width: v.width, height: v.height }, f);
    if (this.sync) this.mine.wait();
    this.counters.draw += performance.now() - t0;
    if (this.picker.probing) {
      this.mine.wait();
      this.picker.probe(performance.now() - t0);
    }
  }

  /** Лампы, чей свет попадает на экран. Мест в шейдере дюжина, поэтому берём ближние к середине. */
  private seen(lamps: Lamp[]): Lamp[] {
    const { top, rows, cy } = this.view;
    const [first, ...rest] = lamps;
    // Первым всегда идёт фонарь: только у него есть луч.
    return [first, ...rest.filter((l) => l.y + l.radius > top && l.y - l.radius < top + rows).sort((a, b) => Math.abs(a.y - cy) - Math.abs(b.y - cy))].slice(0, LIGHTS);
  }

  /** Камни у самой камеры: тёмные, не в фокусе, чуть сдвигаются вслед за фонарём и прокруткой. */
  private near(shown: Smelter[]): Thing[] {
    const dx = (90 - this.lamp.x) * 0.05;
    return shown.map(({ y0 }, i) => {
      const y = y0 + ROWS + 6;
      const drift = (y - this.view.cy) * 0.12;
      return (y0 / ROWS + i) % 2
        ? { name: 'near', x: 146 + dx, y: y - 20 + drift, w: 58, h: 44, part: [1, 0, -1, 1] as const, relief: 0, gloss: 0 }
        : { name: 'near', x: -28 + dx, y: y - 16 + drift, w: 58, h: 46, relief: 0, gloss: 0 };
    });
  }

  private measure(now: number): void {
    const c = this.counters;
    c.frames++;
    if (now - c.since < 1000) return;
    const span = now - c.since;
    if (span < 2000) Object.assign(this.times, { frame: span / c.frames, sim: c.sim / c.frames, draw: c.draw / c.frames });
    const box = document.getElementById('perf')!;
    if (this.start.perf && span < 2000) {
      box.hidden = false;
      box.textContent = [
        `${((c.frames * 1000) / span).toFixed(0)} кадр/с, худший кадр ${c.worst.toFixed(1)} мс`,
        `симуляция ${this.times.sim.toFixed(2)} мс, картинка ${this.times.draw.toFixed(2)} мс`,
        `качество ${LEVEL_NAMES[this.picker.level]}`,
        `кусков ${this.mine.pieceCount}, клеток в движении ${this.world.moved}`,
        `участок ${this.world.current + 1}, считаются ${this.world.awake.map((i) => i + 1).join('–')}`,
      ].join('\n');
    }
    this.counters = { since: now, frames: 0, sim: 0, draw: 0, worst: 0 };
  }

  private save(force: boolean): void {
    this.savedAt = performance.now();
    const w = this.world;
    const stamp = [w.current, w.here.grid.changes, w.here.phase, Math.round(this.view.cy)].join();
    if (!force && stamp === this.savedStamp) return;
    this.savedStamp = stamp;
    this.start.save(this.view.cy);
  }
}

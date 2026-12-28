import Phaser from 'phaser';
import { CAVE, FALL_SWEEP, HOPPER_TOP, ROWS, SPOILED, type MineEvent, type Point, type Step } from '../core/mine';
import { BLAST } from '../core/devices';
import { DIRT, EMPTY, HARD, LOOSE, STEPS_PER_SECOND, STONE, W } from '../core/sand';
import { BUILDINGS } from '../core/town';
import { METRES, type World } from '../core/world';
import { DRIFT_PRIZE, type Loot } from '../core/rewards';
import { t, tk } from '../i18n';
import { Ads } from '../money/ads';
import { Store } from '../money/store';
import { onSettings } from '../settings';
import { track } from '../stats';
import type { Journal } from '../stats/journal';
import { Watch } from '../stats/watch';
import { since, today } from '../storage';
import type { Art, Pictures } from './art';
import { CELL, Camera, GROUND } from './camera';
import { Controls } from './controls';
import { Board } from './mine/board';
import { Chest } from './mine/chest';
import { items } from './mine/dom';
import { Fx } from './mine/fx';
import { Guide } from './mine/guide';
import { buzz, vibration } from './mine/haptic';
import { CABIN, Lift } from './mine/lift';
import { MineMap } from './mine/map';
import { Museum } from './mine/museum';
import { Offers } from './mine/offers';
import { Options } from './mine/options';
import { Panel } from './mine/panel';
import { LEVELS, LEVEL_NAMES, QUALITY, QualityPicker } from './mine/quality';
import { MineRenderer, type Frame, type Lamp, type Thing } from './mine/renderer';
import { LIGHTS } from './mine/shaders';
import { INGOT, LOADED, Smelter, drawn, haul } from './mine/smelter';
import { Shop } from './mine/shop';
import { Sound } from './mine/sound';
import { strataNear } from './mine/strata';
import { Switches } from './mine/switches';
import { Tags, calls } from './mine/tags';
import { Tools } from './mine/tools';
import { RAISE, Town } from './mine/town';
import { FLIGHT, flying, hidden, type Flying } from './mine/treasure';

/** За кадр не больше стольких шагов: дальше мир замедляется, но не пропускает шаги. */
const MAX_STEPS = 8;
/** Участок просыпается чуть раньше, чем попадает на экран. */
const WAKE = 20;
const SAVE_EVERY = 3;
/** В каком порядке показывать запасы. */
const METALS = ['quartz', 'iron', 'copper', 'gold'] as const;

export interface Start {
  world: World;
  art: Art;
  /** Строка мира в центре экрана из сохранения. */
  cy: number | null;
  perf: boolean;
  /** Стенд: переключатели картинки, мир не сохраняется. */
  lab: boolean;
  /** Какие подсказки бригадир уже дал. */
  seen: Set<string>;
  save: (cy: number) => void;
  /** Вкладку спрятали: мир уже сохранён. */
  onAway?: () => void;
  /** Игрок стоит без дела в шахте: можно показать системные окна. Зовём раз в секунду. */
  onCalm?: () => void;
  version: string;
  /** Журнал для теста на людях. На стенде и в гостях его нет. */
  journal?: Journal;
}

/** Игра: город, шахта под ним и панель. Картинка только читает мир, меняют его команды World. */
export class MineScene extends Phaser.Scene {
  mine!: MineRenderer;
  view!: Camera;
  controls!: Controls;
  readonly fx = new Fx();
  town!: Town;
  private tags!: Tags;
  private museum!: Museum;
  private board!: Board;
  private options!: Options;
  private shop!: Shop;
  private chest!: Chest;
  private offers!: Offers;
  tools!: Tools;
  /** Чёрный занавес на входе в штрек дня и выходе из него. */
  private readonly veil = document.createElement('div');
  readonly lift = new Lift(GROUND);
  private readonly audio = new Sound();
  /** Время кадра и доля подготовки картинки, мс. */
  readonly times = { frame: 0, sim: 0, draw: 0 };
  /** Для замеров: ждать, пока видеокарта закончит кадр. */
  sync = false;
  readonly picker = new QualityPicker(LEVELS.find((l) => l === new URLSearchParams(location.search).get('q')) ?? null);
  private readonly smelters = new Map<number, Smelter>();
  private hud!: Panel;
  map!: MineMap;
  private last = 0;
  private debt = 0;
  private savedAt = 0;
  private savedStamp = '';
  private lamp = { x: 88, y: 92, power: 0.3, dx: 0, dy: 1, focus: 0 };
  private shake = 0;
  /** Картинки, которые догрузились и ждут начала кадра. */
  private late: Pictures | null = null;
  /** Видеокарта потеряла картинки, они грузятся заново. */
  private dark = false;
  /** Что взлетит, если слитки удвоят роликом. */
  private doubled: { icon: string; n: number }[] = [];
  /** Слиток готов: сколько секунд прошло и с какого участка. */
  private leaving: { section: number; t: number; sent: boolean } | null = null;
  private show: { steps: readonly Step[]; step: number; at: number; rest: number; y0: number } | null = null;
  /** Вспышка взрыва: место и сколько прошло. */
  private flash: { x: number; y: number; t: number } | null = null;
  /** Находка летит в клеть. */
  private loot: Flying | null = null;
  private guide!: Guide;
  private watch: Watch | null = null;
  /** Первый дом построен: через сколько секунд спускаться обратно. */
  private descend = 0;
  /** Струя каждого материала для звука и шаг, на котором её считали. */
  private flow: number[] = [];
  private heardAt = 0;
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
    this.town = new Town(world, (n) => art.has(n));
    this.town.knock = () => this.audio.hammer();
    this.lift.arrived = () => this.audio.dock();
    this.resize();
    this.view.jump(this.start.cy ?? this.view.frame(world.current));
    const renderer = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const init = (): void => {
      this.mine = new MineRenderer(renderer.gl, art);
      for (const { name, image } of drawn(art.image('beam'), art.image('boulder_2'))) this.mine.assets.add(name, image, 1, 1);
      art.release();
    };
    init();
    void art.later().then((more) => (this.late = more));
    renderer.on(Phaser.Renderer.Events.LOSE_WEBGL, () => {
      this.dark = true;
      track('picture_lost');
    });
    renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, () => void art.refill().then(init).then(() => (this.dark = false)));
    this.fx.solid = (x, y) => {
      if (x < 1 || x > W - 1) return true;
      const c = this.cell(x, y);
      return c > EMPTY && c < LOOSE;
    };
    const ext = this.add.extern() as Phaser.GameObjects.Extern & { render: () => void };
    ext.render = () => this.paint();

    this.controls = new Controls(this.game.canvas, this.view, {
      dig: (x0, y0, x1, y1) => {
        this.show = null;
        this.dig(x0, y0, x1, y1);
      },
      press: () => world.skip(),
      device: (x, y) => (world.here.phase === 'play' ? world.here.deviceAt(x, y - world.current * ROWS) : -1),
      tap: (i) => void world.tap(i),
      placing: () => this.tools.placing,
      aim: (x, y, finger) => this.tools.move(x, y, finger),
      place: () => this.tools.place(),
    });
    this.hud = new Panel(art, () => this.collapse(), () => this.ride(), () => this.options.show(), () => this.shop.show());
    this.tags = new Tags(world, art, {
      build: (i) => this.build(i),
      collect: (i, x, y) => this.earn(world.collect(i), x, y),
      ship: (k, x, y) => {
        const pay = world.ship(k);
        if (!pay) return;
        track('train');
        this.audio.train();
        this.town.depart();
        this.earn(pay, x, y);
      },
      museum: () => this.museum.show(),
      board: () => this.board.show(),
    });
    this.guide = new Guide(world, art, this.start.seen);
    if (this.start.journal) {
      this.watch = new Watch(world, this.start.journal);
      window.addEventListener('pointerdown', () => this.watch!.touch(), { capture: true, passive: true });
      window.addEventListener('pointermove', () => this.watch!.touch(), { capture: true, passive: true });
    }
    const covered = (on: boolean): void => {
      this.controls.cancel();
      this.hud.mapped(on);
    };
    this.museum = new Museum(world, art, (set, y) => {
      track('museum_set', { set });
      this.earn(world.claim(set), 0.5, y);
    }, covered);
    this.map = new MineMap(this.mapHost(), covered);
    this.board = new Board(world, art, { gain: (loot, y) => this.reap(loot, y), drift: () => this.drift(true), toggled: covered });
    this.shop = new Shop(art, covered);
    // Оплаченное приходит от магазина в любой момент, а не только из лавки.
    if (!this.start.lab) Store.open(world, (loot) => this.reap(loot, 0.9));
    Store.onChange(() => this.hud.shop(Store.available()));
    this.hud.shop(Store.available());
    this.options = new Options(world, {
      shop: () => this.shop.show(),
      toggled: covered,
      restart: () => {
        this.save(true);
        location.reload();
      },
      version: this.start.version,
    });
    onSettings((s) => {
      this.audio.mix(s.effects, s.music);
      vibration(s.vibration);
    });
    this.chest = new Chest(world, art, () => {
      track('chest');
      this.audio.find();
      this.audio.coins();
      buzz('prize');
      this.save(true);
    });
    this.tools = new Tools(world, art, {
      used: (tool) => {
        track('tool_use', { tool, section: world.current + 1 });
        if (tool === 'pick') {
          this.audio.ingot();
          this.guide.say(t('say_tough'), 3);
        }
        this.save(true);
      },
      say: (line) => this.guide.say(line, 4),
    });
    this.offers = new Offers(world, {
      given: (place, y) => {
        this.audio.coins();
        buzz('prize');
        if (place === 'twice') this.hud.gain(this.doubled, 0.5, y);
        if (place === 'mend') this.guide.say(t('say_mended'), 3);
        this.save(true);
      },
    });
    // Под рекламой мир стоит, а звук молчит.
    Ads.onShow((on) => {
      this.controls.cancel();
      this.audio.hold(on);
    });
    this.veil.id = 'veil';
    document.getElementById('game')!.append(this.veil);
    world.dawn(today());
    if (world.drift) this.hud.name(t('ui_return'));
    if (this.start.lab) new Switches(this);
    this.resetLamp();
    this.lift.y = this.lift.dock(world.current);

    this.scale.on(Phaser.Scale.Events.RESIZE, () => {
      this.resize();
      this.view.jump(this.view.cy);
    });
    const save = (): void => this.save(true);
    window.addEventListener('pagehide', save);
    // Пока вкладка скрыта, шаги не идут, а город работает дальше.
    let hidden = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        hidden = Date.now();
        save();
        this.watch?.leave(this.view.inTown ? 'town' : 'mine');
        this.start.onAway?.();
      } else {
        world.pass(since(hidden));
        world.dawn(today());
        hidden = 0;
      }
    });
    this.last = performance.now();
  }

  private mapHost(): ConstructorParameters<typeof MineMap>[0] {
    const { world, view, start } = this;
    const at = (): number => (view.cy < view.frame(0) - 20 ? -1 : view.focus);
    return {
      get open() {
        return world.current + 1;
      },
      get at() {
        return at();
      },
      stamp: (i) => (i < 0 ? 'town' : `${world.section(i)!.grid.changes}/${world.section(i)!.phase}`),
      picture: (i) => this.picture(i),
      icon: (name) => start.art.image(name),
      loot: (i) => {
        const s = world.section(i)!;
        return s.won ? haul(s).map(({ icon, n }) => ({ icon: start.art.image(icon), n })) : [];
      },
      go: (i) => {
        const to = i < 0 ? view.town : view.frame(i);
        // Издалека летим быстрее, но не дольше пары секунд.
        view.goTo(to, Math.min(1.8, 0.5 + Math.abs(to - view.cy) / 900));
      },
    };
  }

  /** Снимок города (−1) или участка для «Всей шахты». */
  private picture(i: number): HTMLCanvasElement {
    const { world, town, lift, fx } = this;
    const time = performance.now() / 1000;
    const [left, top, rows] = i < 0 ? [18, -112, 112] : [0, i * ROWS, ROWS];
    // Сверху заглядывает низ соседнего участка: рельсы и свет.
    const shown = i < 0 ? [] : [i - 1, i].map((k) => world.section(k)).filter((s) => s !== null).map((s) => new Smelter(s));
    for (const m of shown) {
      m.fire = m.lit || m.done ? 0.4 : 0.08;
      m.update(time, 0, fx, lift);
    }
    if (i < 0) town.update(GROUND, left, time, 0, fx);
    const shaft = lift.draw(top, top + rows, time);
    fx.weather = null;
    const f: Frame = {
      ...this.frame(time, top, rows, shown, shaft),
      heat: () => 0,
      town: i > 0 ? [] : town.things,
      shimmer: [0, 34, 0],
      shake: [0, 0],
    };
    return this.mine.snapshot({ left, top, cellsPerPixel: 0.5, width: W * 2, height: rows * 2 }, f);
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
    const pan = this.pan(x1);
    const [dx, dy] = [x1 - x0, y1 - y0];
    const d = Math.hypot(dx, dy);
    const l = this.lamp;
    if (d > 0.4) {
      l.dx += (dx / d - l.dx) * 0.25;
      l.dy += (dy / d - l.dy) * 0.25;
    }
    if (n > 0) {
      this.fx.dig(x1, y1, n);
      this.audio.dig(n, pan);
      this.shake = Math.min(1, this.shake + n * 0.006);
    } else if (d > 0.4 && this.world.here.phase === 'play' && (this.cell(x1, y1) === STONE || this.cell(x1, y1) === HARD) && y1 % ROWS < CAVE) {
      this.fx.strike(x1 - (dx / d) * 2, y1 - (dy / d) * 2);
      this.audio.stone(pan);
      buzz('stone');
    }
  }

  /** Где звук слева направо: у края экрана он почти весь в одном ухе. */
  private pan(x: number): number {
    return Math.max(-0.8, Math.min(0.8, ((x - this.view.left) / W - 0.5) * 1.6));
  }

  /** Монеты в кошелёк: x и y — откуда взлетает прибавка, в долях ширины экрана. */
  private earn(n: number, x: number, y: number): void {
    if (!n) return;
    this.audio.coins();
    this.hud.gain([{ icon: 'ic_coin', n }], x, y);
    this.save(true);
  }

  /** Награда с доски: монеты и инструменты взлетают с того места, где их взяли. */
  private reap(loot: Loot, y: number): void {
    if (loot.coins || loot.tools) this.audio.coins();
    this.hud.gain(items(loot), 0.5, y);
    this.save(true);
  }

  /** Правая кнопка панели: закрывает то, что открыто, выводит из штрека дня или показывает всю шахту. */
  private ride(): void {
    if (this.shop.shown) this.shop.close();
    else if (this.options.shown) this.options.close();
    else if (this.museum.shown) this.museum.close();
    else if (this.board.shown) this.board.close();
    else if (this.world.drift) this.drift(false);
    else this.map.toggle();
  }

  /** Кнопка «Назад» на Android. false — закрывать нечего, игру можно свернуть. */
  back(): boolean {
    const { account } = this.options;
    if (account.shown) account.close();
    else if (this.shop.shown || this.options.shown || this.museum.shown || this.board.shown || this.map.shown) this.ride();
    else return false;
    return true;
  }

  /** Открыто окно поверх шахты: подсказки и таблички ждут. */
  private get covered(): boolean {
    return this.map.shown || this.museum.shown || this.board.shown || this.options.shown || this.options.account.shown || this.shop.shown;
  }

  /** Войти в штрек дня или выйти из него. Участок меняется, пока экран закрыт. */
  private drift(on: boolean): void {
    if (this.veil.classList.contains('on')) return;
    this.veil.classList.add('on');
    this.controls.cancel();
    this.tools.drop();
    this.audio.gate(true);
    window.setTimeout(() => {
      const { world, view } = this;
      if (this.board.shown) this.board.close();
      if (on) world.enter();
      else world.leave();
      this.leaving = null;
      this.show = null;
      this.smelters.clear();
      this.hud.name(t(world.drift ? 'ui_return' : 'ui_map'));
      view.jump(view.frame(world.current));
      this.lift.y = this.lift.dock(world.current);
      this.resetLamp();
      this.save(true);
      this.veil.classList.remove('on');
    }, 420);
  }

  /** Построить: слитки ушли, дом растёт на глазах. */
  private build(i: number): void {
    if (this.town.busy || !this.world.build(i)) return;
    track('build', { building: BUILDINGS[i].id });
    this.town.raise(i);
    this.guide.hush();
    if (this.world.built.length === 1 && this.world.current < 5) this.descend = RAISE.end + 0.6;
    this.view.lookAt(this.town.tags[i].x);
    this.audio.gate(true);
    window.setTimeout(() => this.audio.ingot(), RAISE.clear * 1000);
    this.save(true);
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
    this.show = { steps: this.world.here.plan.solution, step: 0, at: 0, rest: 0, y0: this.world.current * ROWS };
  }

  private playDemo(dt: number): void {
    const s = this.show;
    if (!s) return;
    let left = dt * 62;
    while (left > 0) {
      const step = s.steps[s.step];
      if (!step) {
        this.show = null;
        this.controls.brush = null;
        return;
      }
      if (s.rest > 0) return void (s.rest -= dt);
      if (!Array.isArray(step)) {
        if ('tap' in step) this.world.tap(step.tap);
        s.rest = 'wait' in step ? step.wait : 0.4;
        s.step++;
        continue;
      }
      const line = step as readonly Point[];
      const i = Math.floor(s.at);
      const [a, b] = [line[i], line[i + 1]];
      if (!b) {
        s.step++;
        s.at = 0;
        continue;
      }
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const from = s.at - i;
      const to = Math.min(1, from + left / span);
      const at = (k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + s.y0];
      this.dig(...at(from), ...at(to));
      const [x, y] = at(to);
      this.controls.brush = { x, y };
      s.at = to >= 1 - 1e-9 ? i + 1 : i + to;
      left -= Math.max(0.05, (to - from) * span);
    }
  }

  update(): void {
    const now = performance.now();
    const gap = now - this.last;
    const dt = Math.min(0.05, gap / 1000);
    const { world, view, fx, controls } = this;
    this.last = now;
    this.counters.worst = Math.max(this.counters.worst, gap);
    const level = this.picker.level;
    this.picker.frame(gap);
    if (this.picker.level !== level) track('quality', { level: this.picker.level });
    this.mine.quality = QUALITY[this.picker.level];

    controls.update(now);
    this.playDemo(dt);
    view.update(dt);
    const seen = [Math.floor((view.top - WAKE) / ROWS), Math.floor((view.top + view.rows + WAKE) / ROWS)].map((i) => Math.max(0, Math.min(world.current, i)));
    world.setAwake(seen[0], seen[1]);

    this.debt = Ads.busy ? 0 : Math.min(this.debt + dt * STEPS_PER_SECOND, MAX_STEPS);
    const t0 = performance.now();
    for (; this.debt >= 1; this.debt--) world.tick();
    this.counters.sim += performance.now() - t0;
    for (const e of world.takeEvents()) this.on(e);

    this.carry(dt);
    if (this.loot && (this.loot.t += dt) >= FLIGHT) {
      const [w, h] = this.size(this.loot.name);
      this.lift.send([{ name: this.loot.name, w: w * 0.8, h: h * 0.8 }]);
      this.loot = null;
    }
    this.guide.update(dt, { away: this.covered || this.chest.shown || this.start.lab, inTown: view.inTown, here: Math.abs(view.cy - view.frame(world.current)) < 60, digging: !!controls.brush });
    this.watch?.update(dt, { mine: !this.covered && !view.inTown && !Ads.busy && world.here.phase !== 'melt', help: this.guide.help });
    if (this.descend > 0 && (this.descend -= dt) <= 0) {
      this.guide.say(t('say_rest'));
      view.goTo(view.frame(world.current), 2.4);
    }
    this.light(dt);
    this.town.update(GROUND, view.left, now / 1000, dt, fx);
    this.stage(now / 1000, dt);
    this.shake *= Math.exp(-dt * (this.shake > 1.6 ? 4 : 7));
    if (this.flash && (this.flash.t += dt) > 0.5) this.flash = null;
    fx.step(dt, now / 1000);
    fx.weather = view.top < GROUND ? this.town.sky(view.left, view.top, GROUND, now / 1000) : null;
    this.hud.update(world.drift ? t('ui_drift') : world.metres, world.here.pickLeft);
    this.tools.update();
    this.offers.update(dt, { free: !this.covered && !this.chest.shown && !world.drift && !this.start.lab, inTown: view.inTown });
    // Сундук ждёт, пока камера не доедет: он награда за спуск.
    if (!this.leaving && !view.flying && !view.inTown && !world.drift && !this.start.lab) this.chest.offer();
    const inTown = view.inTown && !this.covered;
    const coins = world.coins || world.built.length ? [{ icon: 'ic_coin', n: world.coins }] : [];
    this.hud.town(inTown, [...coins, ...METALS.filter((m) => m in world.stock).map((m) => ({ icon: `ingot_${INGOT[m]}`, n: world.stock[m]! }))]);
    this.hud.call(!view.inTown && !world.drift && calls(world));
    this.tags.update(this.town.tags.map(({ x, y }) => ({ x: (x - view.left) / W, y: (y - view.top) / W })), { x: (134 - view.left) / W, y: (GROUND - 24 - view.top) / W }, (GROUND + 21 - view.top) / W, inTown);
    this.measure(now);
    if (now - this.savedAt > SAVE_EVERY * 1000) {
      world.dawn(today());
      this.save(false);
    }
  }

  private light(dt: number): void {
    const l = this.lamp;
    const at = this.controls.brush ?? this.guide.hint;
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
    // Шум струи — это куски, сдвинувшиеся с прошлого кадра. Кадр без шагов ничего не меняет.
    const steps = world.step - this.heardAt;
    this.heardAt = world.step;
    if (steps > 0) this.flow = world.stirred().map((n, i) => (this.flow[i] ?? 0) * 0.6 + (n / steps / 90) * 0.4);
    this.audio.update({
      flow: this.flow,
      rumble: s.phase === 'fall' ? 1 - s.t / FALL_SWEEP / 1.4 : s.phase === 'fail' ? 0.25 : 0,
      roar: s.phase === 'melt' ? 1 : (smelters.get(s.index)?.fire ?? 0) * 0.12,
      metres: (Math.max(0, view.cy) * METRES) / ROWS,
      town: Math.max(0, Math.min(1, (view.frame(0) - view.cy) / (view.frame(0) - view.town))),
      night: this.town.dark,
      lift: lift.speed,
    });
    lift.update(view.inTown ? null : lift.dock(this.leaving?.section ?? view.focus), this.controls.held, dt);
  }

  /** После плавки: слиток едет в клеть, клеть — наверх, а камера опускается к следующему участку. */
  private carry(dt: number): void {
    const l = this.leaving;
    if (!l) return;
    l.t += dt;
    if (!l.sent && l.t >= LOADED) {
      l.sent = true;
      this.lift.send(this.world.section(l.section)!.gains().map(({ of }) => ({ name: `ingot_${INGOT[of]}`, w: 14, h: 5.6, hot: true })));
    }
    if (l.t < LOADED + 0.55) return;
    this.leaving = null;
    if (this.world.drift) return this.drift(false);
    if (Math.abs(this.view.cy - this.view.frame(l.section)) > 60) return;
    if (this.world.current > l.section && this.world.lot(0) === 'ready') {
      // Первый дом: камера сама показывает, зачем нужны слитки.
      this.view.goTo(this.view.town, 2.6);
      this.view.lookAt(this.town.tags[0].x);
      this.resetLamp();
    } else if (this.world.current > l.section) {
      this.view.goTo(this.view.frame(this.world.current), 1.8);
      this.resetLamp();
      void Ads.deeper(l.section + 1);
    } else this.view.goTo(this.view.town, 2.6);
  }

  /** Размер находки на экране, клетки. */
  private readonly size = (name: string): readonly [number, number] => (this.start.art.has(name) ? this.start.art.cells(name) : [12, 12]);

  private explode(x: number, y: number): void {
    this.audio.blast(this.pan(x));
    buzz('blast');
    this.fx.blast(x, y, BLAST);
    this.shake = 3.2;
    this.flash = { x, y, t: 0 };
  }

  private on(e: MineEvent): void {
    const s = this.world.section(e.section)!;
    const y0 = e.section * ROWS;
    this.guide.on(e);
    this.watch?.on(e);
    if (e.type === 'fall' || e.type === 'melt' || e.type === 'fail') this.controls.cancel();
    if (e.type === 'fall') {
      this.audio.fall();
      buzz('fall');
    }
    if (e.type === 'melt') {
      this.audio.melt();
      buzz('melt');
    }
    if (e.type === 'full') {
      const h = s.hoppers[e.hopper];
      this.audio.full(h.takes === 'coal', this.pan(h.cx));
      buzz('full');
      for (let i = 0; i < 14; i++) this.fx.ember(h.cx + Math.random() * 40 - 20, y0 + h.line + Math.random() * 6);
    }
    if (e.type === 'gate' || e.type === 'fuse' || e.type === 'blast') {
      const d = s.plan.devices![e.device];
      const y = y0 + d.y;
      if (e.type === 'gate') {
        this.audio.gate(!!s.devices[e.device], this.pan(d.cx));
        buzz('tap');
        this.shake = Math.max(this.shake, 0.35);
        for (const dx of [-6, 0, 6]) this.fx.puff(d.cx + dx, y + 3, 5, 0.2);
      } else if (e.type === 'fuse') this.audio.fuse(this.pan(d.cx));
      else this.explode(d.cx, y);
    }
    if (e.type === 'shore') {
      this.audio.hammer();
      for (const dx of [-8, 0, 8]) this.fx.puff(e.x + dx, y0 + e.y, 5, 0.25);
    }
    if (e.type === 'lit') this.audio.fuse(this.pan(e.x));
    if (e.type === 'boom') this.explode(e.x, y0 + e.y);
    if (e.type === 'find') {
      const { cx, cy } = s.plan.find!;
      this.audio.find();
      buzz('prize');
      this.hud.found(e.of, tk(`find_${e.of}`));
      for (let i = 0; i < 16; i++) this.fx.ember(cx + Math.random() * 12 - 6, y0 + cy + Math.random() * 12 - 6);
      this.loot = { name: e.of, x: cx + 0.5, y: y0 + cy + 0.5, t: 0 };
      this.save(true);
    }
    if (e.type === 'fail' && s.reason === 'pick') {
      this.hud.snap();
      this.audio.snap();
    }
    if (e.type === 'done') {
      this.leaving = e.first ? { section: e.section, t: 0, sent: false } : null;
      if (e.first) {
        this.audio.ingot();
        if (!this.world.drift) {
          this.doubled = haul(s);
          this.offers.won();
        }
        const { left, top } = this.view;
        // Слитки из штрека дня забирает контора и платит монетами.
        this.hud.gain(this.world.drift ? [{ icon: 'ic_coin', n: DRIFT_PRIZE }] : haul(s), (112 - left) / W, (y0 + 232 - top) / W);
      }
      this.save(true);
    }
  }

  /** Кадр мира между строками top и top + rows. */
  private frame(time: number, top: number, rows: number, shown: Smelter[], shaft: ReturnType<Lift['draw']>): Frame {
    const l = this.lamp;
    const k = l.power * (1 + 0.04 * Math.sin(time * 11) + 0.03 * Math.sin(time * 17.3));
    const lamp: Lamp = { x: l.x, y: l.y, z: 8, radius: 66, face: 1, color: [3.7 * k, 2.35 * k, 1.1 * k] };
    const lamps = [...shown.flatMap((m) => m.lamps), ...shaft.lamps, ...this.town.lamps];
    if (this.flash) {
      const b = (1 - this.flash.t / 0.5) ** 2;
      lamps.push({ x: this.flash.x, y: this.flash.y, z: 14, radius: 150, face: 1, color: [6 * b, 3.1 * b, 1.05 * b] });
    }
    return {
      time,
      section: (i) => this.world.section(i),
      heat: (i) => this.smelters.get(i)?.heat ?? 0,
      lamps: this.near(lamp, lamps, top, rows),
      beam: [l.dx, l.dy, l.focus],
      back: [...shown.flatMap((m) => m.back), ...shaft.back],
      front: [...shown.flatMap((m) => m.front), ...shaft.front],
      metal: shown.flatMap((m) => m.metal),
      ground: GROUND,
      town: top < GROUND + 4 ? this.town.things : [],
      shimmer: [0, 34, 0],
      strata: strataNear(top + rows / 2),
      shake: [Math.sin(time * 61) * this.shake * 0.5, Math.cos(time * 53) * this.shake * 0.5],
      fx: this.fx,
    };
  }

  private paint(): void {
    if (this.dark) return;
    // Мир закрыт лентой: видеокарта занята её снимками.
    if (this.map.shown) return void this.map.update();
    const t0 = performance.now();
    const time = t0 / 1000;
    const { view: v, smelters } = this;
    if (this.late) {
      this.mine.assets.adopt(this.late);
      this.start.art.release();
      this.tags.renew();
      this.hud.renew();
      this.tools.renew();
      this.chest.renew();
    }
    this.late = null;
    const shown = [...smelters.values()];
    const f = this.frame(time, v.top, v.rows, shown, this.lift.draw(v.top, v.top + v.rows, time));
    if (this.guide.hint) {
      const { x, y, alpha, trail, ring } = this.guide.hint;
      const r = 7 + ring * 16;
      if (ring > 0) f.front.push({ name: 'dot', x: x - 2 - r, y: y + 2 - r, w: r * 2, h: r * 2, self: 1, tint: [1, 1, 1, alpha * (1 - ring) * 0.9] });
      for (const [dx, dy] of trail) f.front.push({ name: 'dot', x: dx - 3, y: dy - 3, w: 6, h: 6, self: 1, tint: [1, 1, 1, alpha] });
      f.front.push({ name: 'ic_pickaxe', x: x - 8, y: y - 9, w: 32, h: 32, self: 1, tint: [2.7, 2.5, 2.2, alpha] });
    }
    f.front.push(...this.tools.ghost(time));
    for (const { s } of shown) hidden(s, this.lamp, time, this.size, f.front);
    if (this.loot) {
      const { things, lamp } = flying(this.loot, { x: CABIN.x + CABIN.w / 2, y: this.lift.y + CABIN.h - 6 }, time, this.size);
      f.front.push(...things);
      f.lamps.splice(1, 0, lamp);
      f.lamps.length = Math.min(f.lamps.length, LIGHTS);
    }
    f.front.push(...this.blurred(shown));
    const main = smelters.get(v.focus);
    if (main) f.shimmer = [main.y0 + 232, 34, 0.2 + main.fire * 1.5];
    this.mine.draw({ left: v.left, top: v.top, cellsPerPixel: 1 / CELL, width: v.width, height: v.height }, f);
    if (this.sync) this.mine.wait();
    this.counters.draw += performance.now() - t0;
    if (this.picker.probing) {
      this.mine.wait();
      this.picker.probe(performance.now() - t0);
    }
  }

  /** Лампы, чей свет попадает в кадр. Мест в шейдере дюжина, поэтому берём ближние к середине. */
  private near(lamp: Lamp, rest: Lamp[], top: number, rows: number): Lamp[] {
    const mid = top + rows / 2;
    const { left } = this.view;
    // В городе ламп больше, чем мест: далёкие вбок не видны, а закат нужен всегда.
    const far = (l: Lamp): number => (l.radius > 200 ? 0 : Math.abs(l.y - mid) + (top < GROUND ? Math.abs(l.x - left - W / 2) * 0.6 : 0));
    // Первым всегда идёт фонарь: только у него есть луч.
    return [lamp, ...rest.filter((l) => l.y + l.radius > top && l.y - l.radius < top + rows && l.x + l.radius > left && l.x - l.radius < left + W).sort((a, b) => far(a) - far(b))].slice(0, LIGHTS);
  }

  /** Камни у самой камеры: тёмные, не в фокусе, чуть сдвигаются вслед за фонарём и прокруткой. */
  private blurred(shown: Smelter[]): Thing[] {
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
    const { view, world } = this;
    if (!this.controls.brush && !this.covered && !this.chest.shown && !view.flying && !view.inTown && !this.leaving && world.here.phase === 'play') this.start.onCalm?.();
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

  /** Сохранить мир сейчас: приложение сворачивают. */
  store(): void {
    this.save(true);
  }

  private save(force: boolean): void {
    this.savedAt = performance.now();
    const w = this.world;
    const stamp = [w.current, w.coins, w.built.length, w.here.grid.changes, w.here.phase, w.day, Math.round(this.view.cy)].join();
    if (!force && stamp === this.savedStamp) return;
    this.savedStamp = stamp;
    this.start.save(this.view.cy);
  }
}

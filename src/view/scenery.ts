/** Всё, что стоит в мире поверх породы: город, формы, печи, люки, подъёмник и стекло в пути. */

import Phaser from 'phaser';
import { HATCH_X0, HATCH_X1, LAYOUTS, MOULD_H, MOULD_TOP, SECTIONS } from '../core/layouts';
import { H, SAND, W } from '../core/sand';
import { CLEAN, MELT, MELT_GLASS, TIDE, TIDE_PEAK, type Section, type World } from '../core/world';
import {
  CELL,
  MOULD_HALF,
  PAD,
  WHEEL,
  addStone,
  cutWheel,
  dyeGlass,
  furnace as furnaceTexture,
  paintBadge,
  paintCabin,
  paintCheck,
  paintDoor,
  paintGlow,
  paintLine,
  paintMask,
  paintMolten,
  paintMould,
  paintSpark,
  pictureKey,
  tint,
  type Glass,
} from './paint';
import type { Art } from './art';
import { CRYSTALS, footprint, isRock } from './crystals';
import type { Veil } from './terrain';
import { Town } from './town';

type Image = Phaser.GameObjects.Image;

interface MouldView {
  x: number;
  y: number;
  parts: Image[];
  body: Image;
  line: Image;
  badge: Image;
  check: Image;
  murk: Image;
  molten: Image;
  glass: Image;
  heat: Image;
  glow: Image;
  thing: Glass;
  /** Низ готовой вещи в точках мира. */
  floor: number;
  pop: number;
}

interface SectionView {
  moulds: MouldView[];
  badges: { image: Image; cell: number }[];
  furnace: Image;
  doors: Image[];
  /** Круглый люк картинкой: крышка и колесо. */
  hatch: { door: Image; wheel: Image; left: number } | null;
  crystals: { image: Image; glow: Image; cells: number[]; alpha: number }[];
  /** 0 — закрыт, 1 — открыт. Первую половину крутится колесо. */
  open: number;
}

/** Номер первого окна каждого участка: окон столько же, сколько вещей из печей. */
const FIRST_WINDOW = LAYOUTS.map((_, i) => LAYOUTS.slice(0, i).reduce((a, l) => a + l.moulds.length, 0));
const FLOOR = 232;
const CABIN_X = 175;
/** Середина круглого люка: ниже печи, на ходе в следующий участок. */
const HATCH_Y = 252;
/** Насколько пол кабины выше её низа и как далеко от середины проём, в долях размера картинки. */
const CABIN_FLOOR = 0.115;
const CABIN_DOOR = -0.03;
/** Темнота начинается чуть ниже границы участка, чтобы люк был виден. */
const LOCK_BELOW = 9;
const ease3 = (k: number): number => 1 - (1 - k) ** 3;

export class Scenery {
  /** Сила огня в печах, идёт в шейдер. */
  readonly fire = new Float32Array(SECTIONS);
  /** Насколько открыт люк под каждой печью: через него жар светит вниз. */
  readonly open = new Float32Array(SECTIONS);
  private lock: number;
  private readonly views: SectionView[];
  private readonly cabin: Image;
  private readonly cabinGlow: Image;
  private readonly town: Town;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
    private readonly art: Art,
  ) {
    const t = scene.textures;
    paintGlow(t);
    paintSpark(t);
    paintCheck(t);
    this.town = new Town(scene, art);
    this.cabin = scene.add.image(CABIN_X * CELL, 0, art.has('lift') ? pictureKey(t, art, 'lift') : paintCabin(t)).setOrigin(0.5, 1).setDepth(8);
    if (art.has('lift')) this.cabin.setDisplaySize(...(art.cells('lift').map((v) => v * CELL) as [number, number]));
    this.cabinGlow = scene.add.image(this.cabin.x, 0, 'glow').setDepth(7.9).setBlendMode(Phaser.BlendModes.ADD).setScale(1.15).setAlpha(0);
    this.cabin.y = this.cabinHome(world.current);

    this.views = world.sections.map((s) => this.build(s));
    world.sections.forEach((s, i) => {
      this.fire[i] = this.fireTarget(s);
      if (!s.won) return;
      s.moulds.forEach((m, j) => this.town.light(FIRST_WINDOW[i] + j, m.color, false));
      this.views[i].open = i < SECTIONS - 1 ? 1 : 0;
    });
    this.lock = this.lockTarget;
  }

  private get lockTarget(): number {
    return (this.world.current + 1) * H + LOCK_BELOW;
  }

  private cabinHome(section: number): number {
    return (section * H + FLOOR + 2) * CELL;
  }

  private fireTarget(s: Section): number {
    if (s.phase === 'melt') return 1.9;
    return s.won && s.phase === 'done' ? 0.22 : 1;
  }

  private build(s: Section): SectionView {
    const { scene } = this;
    const t = scene.textures;
    const top = s.index * H;
    const moulds = s.moulds.map((m): MouldView => {
      const x = m.cx * CELL;
      const y = (top + MOULD_TOP) * CELL;
      const at = (key: string, depth: number): Image =>
        scene.add.image(x, y - PAD * CELL, key).setOrigin(0.5, 0).setDepth(depth).setVisible(false);
      const thing = dyeGlass(t, this.art, m.shape, m.color);
      const floor = (top + MOULD_TOP + MOULD_H + 1 + thing.under) * CELL;
      const ready = (): Image => scene.add.image(x, floor, thing.key).setOrigin(0.5, 1).setScale(thing.scale).setDepth(12).setVisible(false);
      const v = {
        x,
        y: y - PAD * CELL,
        body: at(paintMould(t, this.art, m), 10),
        murk: at(paintMask(t, m.shape), 11).setTint(0x4b3a4a),
        line: at(paintLine(t, m), 11),
        molten: at(paintMolten(t, m), 12),
        glow: scene.add.image(x, y + 22 * CELL, 'glow').setDepth(11).setBlendMode(Phaser.BlendModes.ADD).setTint(tint(m.color)).setScale(2.6).setVisible(false),
        glass: ready(),
        heat: ready().setDepth(13).setTintFill(0xfff0b8),
        badge: scene.add.image(x, y + (MOULD_H - 9) * CELL, paintBadge(t, m.color)).setDepth(12).setVisible(false),
        check: scene.add.image(x, y + 22 * CELL, 'check').setDepth(12).setVisible(false),
        thing,
        floor,
        pop: 0,
      };
      return { ...v, parts: [v.body, v.murk, v.line, v.molten, v.glow, v.glass, v.heat, v.badge, v.check] };
    });

    for (const [cx, cy, rx, ry] of LAYOUTS[s.index].stones ?? []) {
      addStone(scene, this.art, cx, top + cy, rx, ry).setDepth(3);
    }

    const badges = s.pockets.map((p) => ({
      image: scene.add.image(p.cx * CELL, (top + p.badge) * CELL, paintBadge(t, p.color)).setDepth(10),
      cell: p.badge * W + p.cx,
    }));

    const crystals = CRYSTALS.filter((c) => c.section === s.index && this.art.has(c.name)).map((c) => {
      const y = (top + c.y) * CELL;
      const [w, h] = this.art.cells(c.name);
      const glow = scene.add
        .image(c.x * CELL, y - c.h * 0.5 * CELL, 'glow')
        .setDepth(2.8)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(c.color)
        .setScale(c.h / 15);
      // Основание чуть утоплено в породу.
      const image = scene.add.image(c.x * CELL, y + CELL, pictureKey(t, this.art, c.name)).setOrigin(0.5, 1).setDepth(2.9);
      image.setDisplaySize(((c.h * w) / h) * CELL, c.h * CELL);
      return { image, glow, cells: footprint(c), alpha: 1 };
    });

    const last = s.index === SECTIONS - 1;
    const round = !last && this.art.has('hatch') ? this.roundHatch(top) : null;
    const hatch = !last && !round;
    const left = Math.round(s.caveLeft - 3);
    const brick = furnaceTexture(t, this.art, left, hatch);
    const furnace = scene.add.image(left * CELL, (top + FLOOR + 1) * CELL, brick.key).setOrigin(0).setScale(brick.scale).setDepth(15);
    const doors = hatch
      ? [0, 1].map(() => scene.add.image(0, (top + FLOOR + 1) * CELL, paintDoor(t)).setOrigin(0).setDepth(14))
      : [];
    return { moulds, badges, furnace, doors, hatch: round, crystals, open: 0 };
  }

  private roundHatch(top: number): SectionView['hatch'] {
    const t = this.scene.textures;
    const [w, h] = this.art.cells('hatch').map((v) => v * CELL);
    const left = ((HATCH_X0 + HATCH_X1) / 2) * CELL - w / 2;
    const y = (top + HATCH_Y) * CELL;
    const door = this.scene.add.image(left, y, pictureKey(t, this.art, 'hatch')).setOrigin(0, 0.5).setDepth(14).setDisplaySize(w, h);
    const wheel = this.scene.add.image(left + WHEEL.x * w, y + (WHEEL.y - 0.5) * h, cutWheel(t, this.art)).setDepth(14.1);
    wheel.setDisplaySize(WHEEL.r * 2 * w, WHEEL.r * 2 * w);
    return { door, wheel, left };
  }

  /** Темнота и прилив для второго прохода шейдера. */
  veil(): Veil {
    const s = this.world.sections[this.world.current];
    const top = s.index * H;
    let tide: Veil['tide'] = [0, 0, 0, 0];
    if (s.phase === 'tide') {
      const up = s.t < TIDE_PEAK ? s.t / TIDE_PEAK : (TIDE - s.t) / (TIDE - TIDE_PEAK);
      const k = 1 - (1 - up) ** 2;
      tide = [top, top + H, top + H + 6 - k * (H + 22), Math.min(1, up * 6)];
    }
    return { lock: this.lock, tide };
  }

  update(time: number, dt: number): void {
    this.cabinGlow.y = this.cabin.y - this.cabin.displayHeight * 0.42;
    const far = Math.abs(this.lockTarget - this.lock);
    this.lock = far < 0.2 ? this.lockTarget : this.lock + (this.lockTarget - this.lock) * (1 - Math.exp(-dt * 2));
    this.world.sections.forEach((s, i) => {
      this.open[i] = this.views[i].hatch ? Math.max(0, this.views[i].open * 2 - 1) : this.views[i].open;
      this.fire[i] += (this.fireTarget(s) - this.fire[i]) * (1 - Math.exp(-dt * 3));
      this.syncSection(s, this.views[i], time, dt);
    });
  }

  private syncSection(s: Section, v: SectionView, time: number, dt: number): void {
    v.furnace.setTint(s.phase === 'done' ? 0x9a8792 : 0xffffff);
    v.doors.forEach((d, k) => {
      const half = (HATCH_X1 - HATCH_X0) / 2;
      d.x = (HATCH_X0 + k * half + (k ? 1 : -1) * v.open * half) * CELL;
    });
    if (v.hatch) {
      const { door, wheel, left } = v.hatch;
      const [w] = this.art.cells('hatch').map((c) => c * CELL);
      // Сначала колесо делает полтора оборота, потом крышка отворачивается к левому краю.
      const turn = Math.min(1, v.open * 2);
      const swing = Math.max(0.1, Math.cos((this.open[s.index] * Math.PI) / 2));
      const shade = Math.round(150 + 105 * swing) * 0x010101;
      door.setTint(shade).displayWidth = w * swing;
      wheel.setTint(shade).setAngle(turn * 540).x = left + WHEEL.x * w * swing;
      wheel.setVisible(this.open[s.index] === 0);
    }
    for (const c of v.crystals) {
      const alive = c.cells.every((k) => isRock(s.grid.g[k]));
      c.alpha += ((alive ? 1 : 0) - c.alpha) * (1 - Math.exp(-dt * 6));
      c.image.setAlpha(c.alpha);
      c.glow.setAlpha(c.alpha * (0.52 + 0.1 * Math.sin(time * 1.3 + c.image.x)));
    }
    for (const b of v.badges) {
      const has = s.grid.g[b.cell] >= SAND;
      b.image.alpha += ((has ? 1 : 0) - b.image.alpha) * (1 - Math.exp(-dt * 8));
    }
    s.moulds.forEach((m, j) => {
      const q = v.moulds[j];
      if (s.phase === 'done') {
        for (const p of q.parts) p.setVisible(false);
        return;
      }
      const melt = s.phase === 'melt';
      const isGlass = melt && s.t >= MELT_GLASS;
      const blink = s.phase === 'fail' ? 0.35 + 0.65 * Math.abs(Math.sin(time * 9)) : 1;
      const lost = s.phase === 'fail' && s.reason === 'sand' && !m.full;
      const cloudy = m.bad > m.need * CLEAN;
      const shake = s.phase === 'fail' && s.reason === 'cloudy' && cloudy ? Math.sin(time * 55) * 3 : 0;

      // Форма держит лишний песок, пока вещь остывает, поэтому видна до самого конца.
      q.body.setAlpha(isGlass ? 0.55 : 1).x = q.x + shake;
      q.body.setVisible(true);
      q.line.setVisible(!m.full).setAlpha(lost ? blink : 1);
      q.badge.setVisible(!m.full).setScale(lost ? 1 + 0.25 * blink : 1);
      q.pop = Math.max(0, q.pop - dt * 2.2);
      q.check.setVisible(m.full && !melt).setScale(1 + q.pop * 0.7);
      q.murk.setVisible(cloudy && !melt).setAlpha(s.phase === 'fail' ? 0.45 + 0.4 * blink : 0.6).x = q.x + shake;

      q.molten.setVisible(melt && !isGlass);
      if (melt && !isGlass) {
        const h = q.molten.height;
        const cut = h * (1 - s.t / MELT_GLASS);
        q.molten.setCrop(0, cut, MOULD_HALF * 2 * CELL, h - cut);
      }
      const k = isGlass ? Math.min(1, (s.t - MELT_GLASS) / (MELT - MELT_GLASS)) : 0;
      const lift = q.floor - ease3(k) * 5 * CELL;
      q.glass.setVisible(isGlass).y = lift;
      q.heat.setVisible(isGlass).setAlpha((1 - k) ** 1.5).y = lift;
      q.glow.setVisible(melt).setAlpha(isGlass ? 0.9 : 0.5 * (s.t / MELT_GLASS));
    });
  }

  full(section: number, mould: number): void {
    this.views[section].moulds[mould].pop = 1;
  }

  /** Песок стал стеклом: искры вокруг каждой вещи. */
  glass(section: number): void {
    for (const q of this.views[section].moulds) {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + q.x;
        const s = this.scene.add
          .image(q.x + Math.cos(a) * 60, q.y + 150 + Math.sin(a) * 70, 'spark')
          .setDepth(20)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.4);
        this.scene.tweens.add({
          targets: s,
          x: q.x + Math.cos(a) * 190,
          y: q.y + 150 + Math.sin(a) * 190,
          scale: { from: 1.7, to: 0.2 },
          alpha: { from: 1, to: 0 },
          duration: 700 + (i % 3) * 180,
          ease: 'Cubic.out',
          onComplete: () => s.destroy(),
        });
      }
    }
  }

  /** Стекло уезжает: формы → кабина → башня → окна. Под печью открывается люк. */
  send(section: number): void {
    const { scene } = this;
    const v = this.views[section];
    const colors = this.world.sections[section].moulds.map((m) => m.color);
    const home = this.cabinHome(section);
    scene.tweens.killTweensOf(this.cabin);
    this.cabin.y = home;

    if (section < SECTIONS - 1) {
      const round = v.hatch !== null;
      scene.tweens.add({ targets: v, open: 1, delay: round ? 100 : 350, duration: round ? 1300 : 600, ease: round ? 'Sine.inOut' : 'Cubic.inOut' });
    }

    const items = v.moulds.map((q) =>
      scene.add.image(q.x, q.floor - 5 * CELL - q.glass.displayHeight / 2, q.thing.key).setScale(q.thing.scale).setDepth(20),
    );
    // В кабине вещи стоят на полу рядом, поэтому чем их больше, тем они меньше.
    const n = items.length;
    const room = [8, 6.6, 5.6][n - 1] * CELL;
    const small = items.map((g) => Math.min(room / g.height, ((n > 1 ? 3.7 : 5.4) * CELL) / g.width));
    const floor = (j: number): number => this.cabin.y - this.cabin.displayHeight * CABIN_FLOOR - (items[j].height * small[j]) / 2;
    items.forEach((g, j) => {
      scene.tweens.add({
        targets: g,
        x: this.cabin.x + this.cabin.displayWidth * CABIN_DOOR + (j - (n - 1) / 2) * (n > 2 ? 1.8 : 2.8) * CELL,
        y: floor(j),
        scale: small[j],
        delay: (n - 1 - j) * 110,
        duration: 480,
        ease: 'Cubic.inOut',
        onComplete: () => g.setDepth(8.1 + j * 0.01),
      });
    });

    const boarding = 480 + n * 110;
    this.cabinGlow.setTint(tint(colors[0]), tint(colors[n - 1]), tint(colors[0]), tint(colors[n - 1]));
    scene.tweens.add({ targets: this.cabinGlow, alpha: 0.85, delay: boarding - 200, duration: 400 });
    const end = this.town.stop * CELL;
    scene.tweens.add({
      targets: this.cabin,
      y: end,
      delay: boarding,
      duration: 700 + section * 380,
      ease: 'Cubic.in',
      onUpdate: () => items.forEach((g, j) => (g.y = floor(j))),
      onComplete: () => {
        scene.tweens.add({ targets: this.cabinGlow, alpha: 0, duration: 700 });
        items.forEach((g, j) => this.deliver(g, FIRST_WINDOW[section] + j, colors[j], j * 160));
        scene.tweens.add({ targets: this.cabin, y: this.cabinHome(this.world.current), delay: 700, duration: 1600, ease: 'Sine.inOut' });
      },
    });
  }

  private deliver(g: Image, window: number, color: number, delay: number): void {
    const o = this.town.window(window);
    g.setDepth(20);
    const x0 = g.x;
    const y0 = g.y;
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      delay,
      duration: 620,
      ease: 'Sine.inOut',
      onUpdate: (t) => {
        const k = t.getValue() ?? 0;
        g.x = x0 + (o.x * CELL - x0) * k;
        g.y = y0 + (o.y * CELL - y0) * k - Math.sin(k * Math.PI) * 20 * CELL;
      },
      onComplete: () => {
        g.destroy();
        this.town.light(window, color, true);
      },
    });
  }
}

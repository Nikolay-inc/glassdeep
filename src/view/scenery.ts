/** Всё, что стоит в мире поверх породы: город, формы, печи, люки, подъёмник и стекло в пути. */

import Phaser from 'phaser';
import { HATCH_X0, HATCH_X1, LAYOUTS, MOULD_H, MOULD_TOP, SECTIONS } from '../core/layouts';
import { H, SAND, W } from '../core/sand';
import { CLEAN, MELT, MELT_GLASS, TIDE, TIDE_PEAK, type Section, type World } from '../core/world';
import {
  CELL,
  MOULD_HALF,
  PAD,
  TOWN_TOP,
  WINDOWS,
  paintBadge,
  paintCabin,
  paintCheck,
  paintDoor,
  paintFurnace,
  paintGlass,
  paintGlow,
  paintLine,
  paintMask,
  paintMolten,
  paintMould,
  paintPane,
  paintSpark,
  paintStone,
  paintTown,
  tint,
} from './paint';
import type { Veil } from './terrain';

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
  glassKey: string;
  pop: number;
}

interface SectionView {
  moulds: MouldView[];
  badges: { image: Image; cell: number }[];
  furnace: Image;
  doors: Image[];
  open: number;
}

/** Номер первого окна каждого участка: окон столько же, сколько вещей из печей. */
const FIRST_WINDOW = LAYOUTS.map((_, i) => LAYOUTS.slice(0, i).reduce((a, l) => a + l.moulds.length, 0));
const FLOOR = 232;
const CABIN_X = 175;
const ease3 = (k: number): number => 1 - (1 - k) ** 3;

export class Scenery {
  /** Сила огня в печах, идёт в шейдер. */
  readonly fire = new Float32Array(SECTIONS);
  /** Насколько открыт люк под каждой печью: через него жар светит вниз. */
  readonly open = new Float32Array(SECTIONS);
  private lock: number;
  private readonly views: SectionView[];
  private readonly cabin: Image;
  private readonly lit: boolean[] = WINDOWS.map(() => false);

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
  ) {
    const t = scene.textures;
    scene.add.image(0, TOWN_TOP * CELL, paintTown(t)).setOrigin(0).setDepth(5);
    this.cabin = scene.add.image(CABIN_X * CELL, 0, paintCabin(t)).setOrigin(0.5, 1).setDepth(8);
    this.cabin.y = this.cabinHome(world.current);
    paintGlow(t);
    paintSpark(t);
    paintCheck(t);

    this.views = world.sections.map((s) => this.build(s));
    world.sections.forEach((s, i) => {
      this.fire[i] = this.fireTarget(s);
      if (!s.won) return;
      s.moulds.forEach((m, j) => this.light(FIRST_WINDOW[i] + j, m.color, false));
      this.views[i].open = i < SECTIONS - 1 ? 1 : 0;
    });
    this.lock = this.lockTarget;
  }

  private get lockTarget(): number {
    return (this.world.current + 1) * H;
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
      const v = {
        x,
        y: y - PAD * CELL,
        body: at(paintMould(t, m), 10),
        murk: at(paintMask(t, m.shape), 11).setTint(0x4b3a4a),
        line: at(paintLine(t, m), 11),
        molten: at(paintMolten(t, m), 12),
        glow: scene.add.image(x, y + 22 * CELL, 'glow').setDepth(11).setBlendMode(Phaser.BlendModes.ADD).setTint(tint(m.color)).setScale(2.6).setVisible(false),
        glass: at(paintGlass(t, m.shape, m.color), 12),
        heat: at(paintMask(t, m.shape), 13).setTint(0xfff0b8),
        badge: scene.add.image(x, y + (MOULD_H - 9) * CELL, paintBadge(t, m.color)).setDepth(12).setVisible(false),
        check: scene.add.image(x, y + 22 * CELL, 'check').setDepth(12).setVisible(false),
        glassKey: paintGlass(t, m.shape, m.color),
        pop: 0,
      };
      return { ...v, parts: [v.body, v.murk, v.line, v.molten, v.glow, v.glass, v.heat, v.badge, v.check] };
    });

    for (const [cx, cy, rx, ry] of LAYOUTS[s.index].stones ?? []) {
      scene.add.image(cx * CELL, (top + cy) * CELL, paintStone(t, rx, ry)).setDepth(3);
    }

    const badges = s.pockets.map((p) => ({
      image: scene.add.image(p.cx * CELL, (top + p.badge) * CELL, paintBadge(t, p.color)).setDepth(10),
      cell: p.badge * W + p.cx,
    }));

    const hatch = s.index < SECTIONS - 1;
    const left = Math.round(s.caveLeft - 3);
    const furnace = scene.add.image(left * CELL, (top + FLOOR + 1) * CELL, paintFurnace(t, left, hatch)).setOrigin(0).setDepth(15);
    const doors = hatch
      ? [0, 1].map(() => scene.add.image(0, (top + FLOOR + 1) * CELL, paintDoor(t)).setOrigin(0).setDepth(14))
      : [];
    return { moulds, badges, furnace, doors, open: 0 };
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
    const far = Math.abs(this.lockTarget - this.lock);
    this.lock = far < 0.2 ? this.lockTarget : this.lock + (this.lockTarget - this.lock) * (1 - Math.exp(-dt * 2));
    this.world.sections.forEach((s, i) => {
      this.open[i] = this.views[i].open;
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

      q.body.setVisible(!isGlass).x = q.x + shake;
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
      const lift = q.y - ease3(k) * 5 * CELL;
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
      scene.tweens.add({ targets: v, open: 1, delay: 350, duration: 600, ease: 'Cubic.inOut' });
    }

    const items = v.moulds.map((q) =>
      scene.add.image(q.x, q.y - 5 * CELL + q.glass.height / 2, q.glassKey).setDepth(20),
    );
    items.forEach((g, j) => {
      scene.tweens.add({
        targets: g,
        x: (CABIN_X + (j - (items.length - 1) / 2) * 2.2) * CELL,
        y: home - 6 * CELL,
        scale: 0.17,
        delay: (items.length - 1 - j) * 110,
        duration: 480,
        ease: 'Cubic.inOut',
      });
    });

    const boarding = 480 + items.length * 110;
    const end = -9 * CELL;
    scene.tweens.add({
      targets: this.cabin,
      y: end,
      delay: boarding,
      duration: 700 + section * 380,
      ease: 'Cubic.in',
      onUpdate: () => items.forEach((g) => (g.y = this.cabin.y - 6 * CELL)),
      onComplete: () => {
        items.forEach((g, j) => this.deliver(g, FIRST_WINDOW[section] + j, colors[j], j * 160));
        scene.tweens.add({ targets: this.cabin, y: this.cabinHome(this.world.current), delay: 700, duration: 1600, ease: 'Sine.inOut' });
      },
    });
  }

  private deliver(g: Image, window: number, color: number, delay: number): void {
    const o = WINDOWS[window];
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
        this.light(window, color, true);
      },
    });
  }

  /** Зажигает окно города. */
  private light(window: number, color: number, animate: boolean): void {
    if (this.lit[window]) return;
    this.lit[window] = true;
    const { scene } = this;
    const o = WINDOWS[window];
    const beacon = window === WINDOWS.length - 1;
    const pane = scene.add.image(o.x * CELL, o.y * CELL, paintPane(scene.textures, window)).setDepth(6).setTint(tint(color));
    const glow = scene.add
      .image(o.x * CELL, o.y * CELL, 'glow')
      .setDepth(7)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint(color))
      .setAlpha(0.45);
    const size = beacon ? 1.3 : 0.5;
    glow.setScale(size);
    if (!animate) return;
    scene.tweens.add({ targets: pane, alpha: { from: 0, to: 1 }, duration: 200 });
    scene.tweens.add({ targets: glow, scale: { from: size * 4, to: size }, alpha: { from: 1, to: 0.45 }, duration: 1100, ease: 'Cubic.out' });
  }
}


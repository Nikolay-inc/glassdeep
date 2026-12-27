import Phaser from 'phaser';
import { SECTIONS } from '../core/layouts';
import { BRUSH, H, STEPS_PER_SECOND } from '../core/sand';
import type { World, WorldEvent } from '../core/world';
import { saveWorld } from '../storage';
import type { Art } from './art';
import { WorldCamera } from './camera';
import { Controls } from './controls';
import { Hud } from './hud';
import { CELL } from './paint';
import { Perf } from './perf';
import { Scenery } from './scenery';
import { Terrain, type View } from './terrain';

/** За кадр не больше стольких шагов: дальше мир замедляется, но не пропускает шаги. */
const MAX_STEPS = 8;
/** Участок просыпается чуть раньше, чем попадает на экран. */
const WAKE_MARGIN = 20;
const SAVE_EVERY = 3;

export interface Start {
  world: World;
  cy: number | null;
  perf: boolean;
  art: Art;
}

export class WorldScene extends Phaser.Scene {
  world!: World;
  view!: WorldCamera;
  perf!: Perf;
  private terrain = new Terrain();
  private scenery!: Scenery;
  private controls!: Controls;
  private hud!: Hud;
  private ring!: Phaser.GameObjects.Arc;
  private readonly uploaded: number[] = Array(SECTIONS).fill(-1);
  private last = 0;
  private debt = 0;
  private savedAt = 0;
  private savedStamp = '';

  constructor(private readonly begin: Start) {
    super('world');
  }

  create(): void {
    this.world = this.begin.world;
    this.view = new WorldCamera(this.world);
    this.resize();
    this.view.jump(this.begin.cy ?? this.view.frame(this.world.current));

    const renderer = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const init = (): void => this.terrain.init(renderer.gl, this.world, this.begin.art);
    init();
    renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, init);

    this.scenery = new Scenery(this, this.world, this.begin.art);
    this.pass(0, (view, t) => this.terrain.draw(view, t, this.scenery.fire, this.scenery.open));
    this.pass(50, (view, t) => this.terrain.drawVeil(view, t, this.scenery.veil()));
    this.ring = this.add.circle(0, 0, (BRUSH + 1) * CELL).setStrokeStyle(6, 0xffffff, 0.9).setDepth(60).setVisible(false);

    this.controls = new Controls(this.game.canvas, this.view, {
      dig: (x0, y0, x1, y1) => {
        this.world.dig(x0, y0, x1, y1);
      },
      press: () => {
        if (this.world.sections[this.world.current].phase !== 'melt') return false;
        this.world.skipMelt();
        return true;
      },
      pick: (y) => {
        this.view.pick(y);
        this.hud.overview(false);
      },
    });

    this.hud = new Hud(
      this.begin.art,
      () => this.callTide(),
      () => {
        this.view.toggleOverview();
        this.hud.overview(this.view.overview);
      },
    );

    this.perf = new Perf(this.begin.perf, this.terrain, () => this.game.canvas.getBoundingClientRect().width);
    this.scale.on(Phaser.Scale.Events.RESIZE, () => {
      this.resize();
      if (!this.view.overview) this.view.jump(this.view.cy);
    });
    const save = (): void => this.save(true);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && save());
    this.last = performance.now();
  }

  private pass(depth: number, draw: (view: View, time: number) => void): void {
    const ext = this.add.extern().setDepth(depth) as Phaser.GameObjects.Extern & { render: () => void };
    ext.render = () => {
      const v = this.view;
      draw(
        { left: v.left, top: v.top, cellsPerPixel: 1 / (CELL * v.zoom), width: v.width, height: v.height },
        performance.now() / 1000,
      );
    };
  }

  private resize(): void {
    this.view.width = this.scale.width;
    this.view.height = this.scale.height;
  }

  private callTide(): void {
    const v = this.view;
    if (v.overview) this.hud.overview(false);
    const cy = v.frame(this.world.current);
    // Прилив должен быть виден: если игрок смотрит в другое место, возвращаем его.
    if (v.overview || Math.abs(v.cy - cy) > 60) {
      v.overview = false;
      v.goTo(cy, 0.6);
    }
    this.world.tide();
  }

  update(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.perf.frame(now - this.last);
    this.last = now;
    const time = now / 1000;

    this.controls.update(now);
    this.view.update(dt);
    this.world.setAwake(this.awakeMask());

    this.debt = Math.min(this.debt + dt * STEPS_PER_SECOND, MAX_STEPS);
    const t0 = performance.now();
    while (this.debt >= 1) {
      this.world.tick();
      this.debt--;
    }
    this.perf.simulated(performance.now() - t0);
    for (const e of this.world.takeEvents()) this.on(e);

    this.world.sections.forEach((s, i) => {
      if (this.uploaded[i] === s.grid.changes) return;
      this.uploaded[i] = s.grid.changes;
      this.terrain.upload(i, s.grid.g);
    });

    const cam = this.cameras.main;
    cam.setOrigin(0, 0).setZoom(this.view.zoom).setScroll(this.view.left * CELL, this.view.top * CELL);
    this.scenery.update(time, dt);
    this.drawRing();
    this.hud.update(this.world.depthMetres, this.world.sections[this.view.focus].shovelLeft, dt);
    this.perf.show(now, this.world);
    if (now - this.savedAt > SAVE_EVERY * 1000) this.save(false);
  }

  private awakeMask(): number {
    // На общем плане видно всё, но считаем по-прежнему только то, что было рядом.
    if (this.view.overview || this.view.zoom < 0.99) return this.world.awake;
    const top = this.view.top - WAKE_MARGIN;
    const bottom = this.view.top + this.view.rows + WAKE_MARGIN;
    let mask = 0;
    for (let i = 0; i <= this.world.current; i++) if ((i + 1) * H > top && i * H < bottom) mask |= 1 << i;
    return mask;
  }

  private on(e: WorldEvent): void {
    switch (e.type) {
      case 'full':
        this.scenery.full(e.section, e.mould);
        break;
      case 'fail':
        if (this.world.sections[e.section].reason === 'shovel') this.hud.noShovel();
        break;
      case 'tide':
        this.controls.cancel();
        break;
      case 'glass':
        this.scenery.glass(e.section);
        break;
      case 'done':
        this.controls.cancel();
        this.scenery.send(e.section);
        this.time.delayedCall(850, () => this.follow(e.section));
        this.save(true);
        break;
      default:
        break;
    }
  }

  /** После плавки камера уходит в люк, а с последним стеклом поднимается в город. */
  private follow(section: number): void {
    if (this.view.overview) return;
    if (section < SECTIONS - 1) this.view.goTo(this.view.frame(section + 1), 1.7);
    else this.view.goTo(this.view.town, 2.6);
  }

  private drawRing(): void {
    const b = this.controls.brush;
    const s = this.world.sections[this.view.focus];
    this.ring.setVisible(b !== null && b.y > 0 && !this.view.overview);
    if (!b) return;
    this.ring.setPosition(b.x * CELL, b.y * CELL).setStrokeStyle(6, s.shovelLeft > 0 ? 0xffffff : 0xff5f57, 0.9);
  }

  private save(force: boolean): void {
    this.savedAt = performance.now();
    const w = this.world;
    const stamp = [...w.sections.map((s) => `${s.grid.changes}:${s.phase}`), Math.round(this.view.cy)].join();
    if (!force && stamp === this.savedStamp) return;
    this.savedStamp = stamp;
    saveWorld(w, this.view.overview ? this.view.frame(this.view.focus) : this.view.cy);
  }
}

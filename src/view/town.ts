/** Город на гребне дюны: дома, выдра и окна, которые загораются цветом привезённого стекла. */

import type Phaser from 'phaser';
import { surface } from '../core/layouts';
import { ART, type Art } from './art';
import { CELL, CODE_TOWN_TOP, WINDOWS, paintPane, paintTower, paintTown, tint } from './paint';

/** Дома от дальнего к ближнему: середина в клетках. */
const HOUSES = [
  { name: 'b_lighthouse', x: 146 },
  { name: 'b_cottage', x: 79 },
  { name: 'b_cafe', x: 114 },
  { name: 'b_workshop', x: 32 },
] as const;
const OTTER_X = 62;
/** Насколько ниже гребня дюны стоят основания: дома стоят на песке, а не на самом краю. */
const LIP = 3.4;
/** Насколько основание утоплено в песок. */
const SINK_IN = 0.9;

/** Порядок, в котором загораются окна: дом и номер окна сверху вниз. Десятым вспыхивает фонарь маяка. */
const LIGHTS: readonly (readonly [string, number])[] = [
  ['b_workshop', 1], ['b_workshop', 0], ['b_workshop', 2],
  ['b_cottage', 0], ['b_cottage', 1], ['b_cottage', 2], ['b_cottage', 3],
  ['b_cafe', 1], ['b_cafe', 0],
  ['b_lighthouse', 0],
];

interface Pane {
  /** Середина в клетках мира и больший размер. */
  x: number;
  y: number;
  size: number;
  image: Phaser.GameObjects.Image;
}

type Ctx = CanvasRenderingContext2D;

export class Town {
  /** Строка, на которой кабина останавливается наверху. */
  readonly stop: number;
  private readonly panes: Pane[] = [];
  private readonly lit = new Set<number>();

  constructor(
    private readonly scene: Phaser.Scene,
    art: Art,
  ) {
    const t = scene.textures;
    if (!art.has(...HOUSES.flatMap((h) => [h.name, `${h.name}.win`]))) {
      scene.add.image(0, CODE_TOWN_TOP * CELL, paintTown(t)).setOrigin(0).setDepth(5);
      WINDOWS.forEach((o, i) => this.addPane(o.x, o.y, Math.max(o.w, o.h), paintPane(t, i), 1, 6));
      this.stop = -9;
      return;
    }
    this.stop = 13;
    const tower = paintTower(t);
    scene.add.image(tower.x * CELL, tower.y * CELL, tower.key).setOrigin(0).setDepth(4.9);
    const found = new Map<string, Pane[]>();
    HOUSES.forEach((h, i) => found.set(h.name, this.house(art, h.name, h.x, 5 + i * 0.1)));
    if (art.has('otter')) this.stand(art, 'otter', OTTER_X, 5.6, 1.6);
    const order = LIGHTS.map(([name, i]) => found.get(name)?.[i]).filter((p) => p !== undefined);
    // Остальные окна ждут стекла из следующих участков.
    this.panes.push(...order, ...[...found.values()].flat().filter((p) => !order.includes(p)));
  }

  /** Куда летит стекло, в клетках. */
  window(i: number): { x: number; y: number } {
    return this.panes[i];
  }

  light(i: number, color: number, animate: boolean): void {
    if (this.lit.has(i)) return;
    this.lit.add(i);
    const { scene } = this;
    const p = this.panes[i];
    const size = 0.2 + p.size * 0.07;
    p.image.setVisible(true).setTint(tint(color));
    const glow = scene.add
      .image(p.x * CELL, p.y * CELL, 'glow')
      .setDepth(p.image.depth + 0.02)
      .setBlendMode('ADD')
      .setTint(tint(color))
      .setAlpha(0.55)
      .setScale(size);
    if (!animate) return;
    scene.tweens.add({ targets: p.image, alpha: { from: 0, to: 1 }, duration: 260 });
    scene.tweens.add({ targets: glow, scale: { from: size * 3.4, to: size }, alpha: { from: 1, to: 0.55 }, duration: 1100, ease: 'Cubic.out' });
  }

  private addPane(x: number, y: number, size: number, key: string, scale: number, depth: number): Pane {
    const image = this.scene.add.image(x * CELL, y * CELL, key).setScale(scale).setDepth(depth).setVisible(false);
    const pane = { x, y, size, image };
    this.panes.push(pane);
    return pane;
  }

  /** Дом с тёмными окнами и отдельные светлые стёкла к нему. */
  private house(art: Art, name: string, x: number, depth: number): Pane[] {
    const mask = art.image(`${name}.win`)!;
    const w = mask.naturalWidth;
    const h = mask.naturalHeight;
    // Маска чёрно-белая, а холсту нужна прозрачность.
    const glass = canvas(w, h);
    glass.drawImage(mask, 0, 0);
    const alpha = glass.getImageData(0, 0, w, h);
    for (let i = 0; i < alpha.data.length; i += 4) alpha.data[i + 3] = alpha.data[i];
    glass.putImageData(alpha, 0, 0);

    const at = this.stand(art, name, x, depth, 0, (c) => {
      const dark = canvas(w, h);
      dark.drawImage(glass.canvas, 0, 0);
      dark.globalCompositeOperation = 'source-in';
      dark.fillStyle = '#2b2047';
      dark.fillRect(0, 0, w, h);
      c.globalAlpha = 0.9;
      c.drawImage(dark.canvas, 0, 0);
      c.globalAlpha = 1;
    });

    const picture = canvas(w, h);
    picture.drawImage(art.image(name)!, 0, 0);
    const k = at.cellsPerPixel;
    return (ART[`${name}.win`].windows ?? []).map(([x0, y0, x1, y1], i) => {
      const pw = x1 - x0;
      const ph = y1 - y0;
      const key = `${name}_pane_${i}`;
      const src = picture.getImageData(x0, y0, pw, ph).data;
      const cut = glass.getImageData(x0, y0, pw, ph).data;
      const pane = this.scene.textures.createCanvas(key, pw, ph)!;
      const c = pane.getContext();
      const out = c.createImageData(pw, ph);
      // Блики настоящего стекла остаются, к низу окно светлее, как от лампы внутри.
      for (let n = 0; n < pw * ph; n++) {
        const light = src[n * 4] * 0.3 + src[n * 4 + 1] * 0.6 + src[n * 4 + 2] * 0.1;
        const v = 205 + (light - 215) * 1.1 + 45 * (Math.floor(n / pw) / ph);
        out.data[n * 4] = out.data[n * 4 + 1] = out.data[n * 4 + 2] = Math.min(255, v);
        out.data[n * 4 + 3] = cut[n * 4 + 3];
      }
      c.putImageData(out, 0, 0);
      pane.refresh();
      return {
        x: at.x + ((x0 + x1) / 2) * k,
        y: at.y + ((y0 + y1) / 2) * k,
        size: Math.max(pw, ph) * k,
        image: this.scene.add
          .image((at.x + ((x0 + x1) / 2) * k) * CELL, (at.y + ((y0 + y1) / 2) * k) * CELL, key)
          .setScale(k * CELL)
          .setDepth(depth + 0.05)
          .setVisible(false),
      };
    });
  }

  /**
   * Ставит картинку на дюну: низ срезан по линии песка, под ним мягкая тень.
   * Возвращает левый верхний угол в клетках и масштаб.
   */
  private stand(art: Art, name: string, x: number, depth: number, closer: number, retouch?: (c: Ctx) => void): { x: number; y: number; cellsPerPixel: number } {
    const image = art.image(name)!;
    const [cw, ch] = art.cells(name);
    const k = cw / image.naturalWidth;
    const left = x - cw / 2;
    const lip = LIP + closer;
    let mean = 0;
    for (let i = 0; i <= 20; i++) mean += surface(left + cw * (0.1 + 0.04 * i)) / 21;
    const base = mean + lip + SINK_IN;
    const top = base - ch;
    const margin = Math.ceil(6 / k);
    const w = image.naturalWidth;
    const h = image.naturalHeight + margin;
    const texture = this.scene.textures.createCanvas(`town_${name}`, w, h)!;
    const c = texture.getContext();
    c.drawImage(image, 0, 0);
    retouch?.(c);

    /** Линия песка перед домом в точках картинки; чуть неровная. */
    const sandLine = (px: number): number => {
      const wx = left + px * k;
      return (surface(wx) + lip + 0.35 * Math.sin(wx * 0.9 + x) + 0.2 * Math.sin(wx * 2.3) - top) / k;
    };
    const line = (edge: (px: number) => number): Path2D => {
      const p = new Path2D();
      for (let px = 0; px <= w; px += 4) p.lineTo(px, edge(px));
      return p;
    };
    const above = line(sandLine);
    above.lineTo(w, 0);
    above.lineTo(0, 0);
    c.globalCompositeOperation = 'destination-in';
    c.fill(above);

    // Тень на песке: только ниже гребня, чтобы не темнить небо, и к краям сходит на нет.
    c.globalCompositeOperation = 'destination-over';
    const ground = line((px) => (surface(left + px * k) + 0.6 - top) / k);
    ground.lineTo(w, h);
    ground.lineTo(0, h);
    c.clip(ground);
    const foot = line((px) => Math.min(sandLine(px), image.naturalHeight - 2));
    const fade = c.createLinearGradient(0, 0, w, 0);
    for (const [at, a] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]) fade.addColorStop(at, `rgba(92,34,22,${a * 0.17})`);
    c.strokeStyle = fade;
    for (const width of [1.4, 2.8, 4.6, 7]) {
      c.lineWidth = width / k;
      c.stroke(foot);
    }
    texture.refresh();
    this.scene.add.image(left * CELL, top * CELL, `town_${name}`).setOrigin(0).setScale(k * CELL).setDepth(depth);
    return { x: left, y: top, cellsPerPixel: k };
  }
}

function canvas(w: number, h: number): Ctx {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el.getContext('2d', { willReadFrequently: true })!;
}

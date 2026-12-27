/** Текстуры, нарисованные кодом: формы, стекло, печь, город. 6 точек на клетку. */

import type Phaser from 'phaser';
import { HATCH_X0, HATCH_X1, MOULD_H, MOULD_TOP, SHAFT_X, halfWidth, surface, type Mould, type ShapeName } from '../core/layouts';
import { W } from '../core/sand';
import type { Art } from './art';

export const CELL = 6;
export const COLORS = ['#f0524f', '#ffc933', '#3e8bff'] as const;
export const tint = (color: number): number => parseInt(COLORS[color].slice(1), 16);

/** Отступ вокруг формы на текстуре, в клетках. */
export const PAD = 4;
/** Полуширина текстуры формы: самая широкая форма — 19 клеток. */
export const MOULD_HALF = 24;
/** Самая высокая точка города: шпиль маяка. */
export const TOWN_TOP = -90;
/** Верх и низ города, нарисованного кодом. */
export const CODE_TOWN_TOP = -40;
const CODE_TOWN_BOTTOM = 26;

type Ctx = CanvasRenderingContext2D;

function make(textures: Phaser.Textures.TextureManager, key: string, w: number, h: number, draw: (c: Ctx) => void): string {
  if (textures.exists(key)) return key;
  const t = textures.createCanvas(key, Math.ceil(w * CELL), Math.ceil(h * CELL))!;
  const c = t.getContext();
  c.scale(CELL, CELL);
  c.lineJoin = c.lineCap = 'round';
  draw(c);
  t.refresh();
  return key;
}

function outline(shape: ShapeName, closed = true): Path2D {
  const p = new Path2D();
  const N = 22;
  for (let i = 0; i <= N; i++) p.lineTo(-halfWidth(shape, i / N) - 1, (MOULD_H * i) / N + (i === N ? 1 : 0));
  for (let i = N; i >= 0; i--) p.lineTo(halfWidth(shape, i / N) + 1, (MOULD_H * i) / N + (i === N ? 1 : 0));
  if (closed) p.closePath();
  return p;
}

const mouldSpace = (c: Ctx): void => c.translate(MOULD_HALF, PAD);
const mouldTexture = (t: Phaser.Textures.TextureManager, key: string, draw: (c: Ctx) => void): string =>
  make(t, key, MOULD_HALF * 2, MOULD_H + PAD * 2, (c) => {
    mouldSpace(c);
    draw(c);
  });

/**
 * Пустая форма из картинки v_*.png. Песок держит не картинка, а профиль из раскладки, поэтому каждая строка картинки
 * растягивается до ширины профиля: любая новая картинка сядет точно, песок не вылезет за стекло.
 */
function fitVessel(t: Phaser.Textures.TextureManager, art: Art, shape: ShapeName): string {
  const name = `v_${shape}`;
  const key = `fit_${name}`;
  if (t.exists(key)) return key;
  const image = art.image(name)!;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const p = probe.getContext('2d', { willReadFrequently: true })!;
  const mask = art.image(`${name}.shape`);
  p.drawImage(mask ?? image, 0, 0, w, h);
  const data = p.getImageData(0, 0, w, h).data;
  const inside = (i: number): boolean => (mask ? data[i * 4] : data[i * 4 + 3]) > 100;
  const half: number[] = [];
  const middle: number[] = [];
  for (let y = 0; y < h; y++) {
    let l = 0;
    let r = w - 1;
    while (l < r && !inside(y * w + l)) l++;
    while (r > l && !inside(y * w + r)) r--;
    half.push((r - l) / 2);
    middle.push((r + l) / 2);
  }
  // Сверху и снизу картинки — овалы горлышка и дна. Их растягиваем так же, как соседние строки, иначе они станут плоскими.
  const cap = Math.round(h * 0.09);
  const rim = Math.max(...half.slice(0, cap));
  const foot = half[h - 1 - cap];
  const wide = half.map((v, y) => (y < cap ? rim : y >= h - cap ? foot : v));
  const centre = middle[h >> 1];
  const first = -2;
  const last = MOULD_H + 2;
  const stretch = wide.map((v, y) => {
    const k = Math.max(0, Math.min(1, (first + ((last - first) * y) / h) / MOULD_H));
    return (halfWidth(shape, k) + 1.5) / Math.max(1, v);
  });
  // Сначала тянем строки только вширь, точка в точку по высоте: стекло прозрачное, и наложение строк дало бы полосы.
  const rows = document.createElement('canvas');
  rows.width = MOULD_HALF * 4 * CELL;
  rows.height = h;
  const r = rows.getContext('2d')!;
  r.imageSmoothingQuality = 'high';
  for (let y = 0; y < h; y++) {
    // Сглаживаем растяжение, чтобы излом профиля не резал блики.
    const near = stretch.slice(Math.max(0, y - 6), y + 7);
    const k = (near.reduce((a, v) => a + v, 0) / near.length) * CELL * 2;
    r.drawImage(image, 0, y, w, 1, rows.width / 2 - centre * k, y, w * k, 1);
  }
  const texture = t.createCanvas(key, MOULD_HALF * 2 * CELL, (MOULD_H + PAD * 2) * CELL)!;
  const c = texture.getContext();
  c.imageSmoothingQuality = 'high';
  c.drawImage(rows, 0, (first + PAD) * CELL, texture.width, (last - first) * CELL);
  texture.refresh();
  return key;
}

/** Пустая форма: лёгкий отсвет цвета, блики и толстая стеклянная стенка с открытым верхом. */
export function paintMould(t: Phaser.Textures.TextureManager, art: Art, m: Mould): string {
  if (art.has(`v_${m.shape}`)) return fitVessel(t, art, m.shape);
  return mouldTexture(t, `mould_${m.shape}_${m.color}`, (c) => {
    const p = outline(m.shape);
    const wall = outline(m.shape, false);
    const top = halfWidth(m.shape, 0) + 1;
    const g = c.createLinearGradient(-20, 0, 20, 0);
    g.addColorStop(0, '#ffffff3a');
    g.addColorStop(0.25, `${COLORS[m.color]}20`);
    g.addColorStop(0.75, `${COLORS[m.color]}20`);
    g.addColorStop(1, '#ffffff2c');
    c.fillStyle = g;
    c.fill(p);
    c.save();
    c.clip(p);
    c.filter = 'blur(3px)';
    c.fillStyle = '#ffffff66';
    c.beginPath();
    c.ellipse(-top * 0.55, 24, 1.3, 12, 0.05, 0, 7);
    c.fill();
    c.fillStyle = '#ffffff3a';
    c.beginPath();
    c.ellipse(top * 0.62, 28, 0.9, 9, -0.05, 0, 7);
    c.fill();
    c.restore();
    // Стенка: широкая полупрозрачная, поверх неё тонкий яркий край.
    c.strokeStyle = '#dff2ff5c';
    c.lineWidth = 2.6;
    c.stroke(wall);
    c.strokeStyle = '#ffffffe0';
    c.lineWidth = 0.8;
    c.stroke(wall);
    // Горлышко
    c.beginPath();
    c.ellipse(0, 0, top + 0.6, 1.7, 0, 0, 7);
    c.fillStyle = '#ffffff24';
    c.fill();
    c.strokeStyle = '#ffffffd0';
    c.lineWidth = 0.75;
    c.stroke();
  });
}

/** Пунктир — линия наполнения. */
export function paintLine(t: Phaser.Textures.TextureManager, m: Mould): string {
  return mouldTexture(t, `line_${m.shape}`, (c) => {
    const y = m.line - MOULD_TOP;
    const hw = halfWidth(m.shape, y / MOULD_H);
    c.strokeStyle = '#fff';
    c.lineWidth = 0.9;
    c.setLineDash([2.5, 2.5]);
    c.beginPath();
    c.moveTo(-hw, y);
    c.lineTo(hw, y);
    c.stroke();
  });
}

/** Белый силуэт полости: из него делаются муть и вспышка. */
export function paintMask(t: Phaser.Textures.TextureManager, shape: ShapeName): string {
  return mouldTexture(t, `mask_${shape}`, (c) => {
    c.fillStyle = '#fff';
    c.fill(outline(shape));
  });
}

/** Расплав: снизу почти белый, сверху оранжевый. */
export function paintMolten(t: Phaser.Textures.TextureManager, m: Mould): string {
  return mouldTexture(t, `molten_${m.shape}`, (c) => {
    c.clip(outline(m.shape));
    const top = m.line - MOULD_TOP - 3;
    const g = c.createLinearGradient(0, top, 0, MOULD_H);
    g.addColorStop(0, '#ff6a1a');
    g.addColorStop(0.45, '#ffa42e');
    g.addColorStop(1, '#fff0b0');
    c.fillStyle = g;
    c.fillRect(-MOULD_HALF, top, MOULD_HALF * 2, MOULD_H);
  });
}

/** Готовая вещь из толстого цветного стекла. */
export function paintGlass(t: Phaser.Textures.TextureManager, shape: ShapeName, color: number): string {
  return mouldTexture(t, `glass_${shape}_${color}`, (c) => {
    const p = outline(shape);
    const g = c.createLinearGradient(-18, 0, 18, 0);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.14, COLORS[color]);
    g.addColorStop(0.7, COLORS[color]);
    g.addColorStop(1, '#2a1030');
    c.fillStyle = g;
    c.fill(p);
    c.clip(p);
    c.fillStyle = '#ffffff66';
    c.beginPath();
    c.ellipse(-6, 20, 2.6, 17, 0.06, 0, 7);
    c.fill();
    c.fillStyle = '#ffffff40';
    c.beginPath();
    c.ellipse(7, 34, 1.5, 9, 0, 0, 7);
    c.fill();
    c.fillStyle = '#ffffff55';
    c.fillRect(-22, 0, 44, 2.2);
  });
}

/** Какой вещью становится песок из каждой формы. */
const THINGS: Record<ShapeName, string> = { vase: 'glass_vase', jar: 'glass_jar', tumbler: 'glass_lantern', bowl: 'glass_flask' };

/** Готовое стекло: картинка и сколько клеток в её точке. Низ картинки — низ вещи. */
export interface Glass {
  key: string;
  scale: number;
  /** Клетки от низа картинки до низа вещи. */
  under: number;
}

/** Готовая вещь из картинки, окрашенная в цвет песка. Нет картинки — толстое стекло, нарисованное кодом. */
export function dyeGlass(t: Phaser.Textures.TextureManager, art: Art, shape: ShapeName, color: number): Glass {
  const name = THINGS[shape];
  const image = art.image(name);
  if (!image) return { key: paintGlass(t, shape, color), scale: 1, under: PAD };
  const key = `${name}_${color}`;
  const scale = (art.cells(name)[0] * CELL) / image.naturalWidth;
  if (t.exists(key)) return { key, scale, under: 0 };
  const texture = t.createCanvas(key, image.naturalWidth, image.naturalHeight)!;
  const c = texture.getContext();
  c.drawImage(image, 0, 0);
  const data = c.getImageData(0, 0, texture.width, texture.height);
  const rgb = [16, 8, 0].map((shift) => (tint(color) >> shift) & 255);
  for (let i = 0; i < data.data.length; i += 4) {
    const light = data.data[i] * 0.3 + data.data[i + 1] * 0.6 + data.data[i + 2] * 0.1;
    // Тени — тёмный оттенок цвета, середина — сам цвет, блики остаются белыми.
    const k = Math.max(0, Math.min(1, (light - 95) / 150));
    for (let j = 0; j < 3; j++) {
      const v = k < 0.62 ? rgb[j] * (0.34 + (0.66 * k) / 0.62) : rgb[j] + ((255 - rgb[j]) * (k - 0.62) * 0.9) / 0.38;
      data.data[i + j] = v;
    }
  }
  c.putImageData(data, 0, 0);
  texture.refresh();
  return { key, scale, under: 0 };
}

/** Картинка как текстура Phaser. */
export function pictureKey(t: Phaser.Textures.TextureManager, art: Art, name: string): string {
  if (!t.exists(name)) t.addImage(name, art.image(name)!);
  return name;
}

/** Где на картинке люка колесо: середина и радиус в долях ширины. */
export const WHEEL = { x: 0.48, y: 0.486, r: 0.255 };

/** Колесо люка, вырезанное из его картинки: крутится поверх неподвижной крышки. */
export function cutWheel(t: Phaser.Textures.TextureManager, art: Art): string {
  const key = 'hatch_wheel';
  if (t.exists(key)) return key;
  const image = art.image('hatch')!;
  const w = image.naturalWidth;
  const r = WHEEL.r * w;
  const texture = t.createCanvas(key, Math.ceil(r * 2), Math.ceil(r * 2))!;
  const c = texture.getContext();
  const soft = c.createRadialGradient(r, r, r * 0.86, r, r, r);
  soft.addColorStop(0, '#fff');
  soft.addColorStop(1, '#fff0');
  c.fillStyle = soft;
  c.fillRect(0, 0, r * 2, r * 2);
  c.globalCompositeOperation = 'source-in';
  c.drawImage(image, r - WHEEL.x * w, r - WHEEL.y * image.naturalHeight);
  texture.refresh();
  return key;
}

/** Значок цвета: у каждого цвета своя фигура, чтобы различали и дальтоники. */
export function paintBadge(t: Phaser.Textures.TextureManager, color: number): string {
  return make(t, `badge_${color}`, 14, 14, (c) => {
    c.translate(7, 7);
    c.fillStyle = '#fff1da';
    c.beginPath();
    c.arc(0, 0, 6, 0, 7);
    c.fill();
    c.fillStyle = COLORS[color];
    c.beginPath();
    const q = 3.7;
    if (color === 0) {
      c.moveTo(0, -q);
      c.lineTo(q, q * 0.75);
      c.lineTo(-q, q * 0.75);
    } else if (color === 1) c.arc(0, 0, q * 0.85, 0, 7);
    else {
      c.moveTo(0, -q * 1.1);
      c.lineTo(q, 0);
      c.lineTo(0, q * 1.1);
      c.lineTo(-q, 0);
    }
    c.fill();
  });
}

/** Запас вокруг камня на текстуре: тень и грани выступают за эллипс. */
const STONE_PAD = 4;

/** Картинка камня с самыми близкими пропорциями. Имя любое: stone_*.png. */
function stonePicture(art: Art, rx: number, ry: number): string | null {
  const off = (name: string): number => {
    const [w, h] = art.cells(name);
    return Math.abs(Math.log((w / h) * (ry / rx)));
  };
  return art.names('stone_').sort((a, b) => off(a) - off(b))[0] ?? null;
}

/** Камень на месте эллипса, по которому он держит песок. Эллипс всегда закрыт целиком. */
export function addStone(scene: Phaser.Scene, art: Art, x: number, y: number, rx: number, ry: number): Phaser.GameObjects.Image {
  const name = stonePicture(art, rx, ry);
  if (!name) return scene.add.image(x * CELL, y * CELL, paintStone(scene.textures, rx, ry));
  return scene.add.image(x * CELL, y * CELL, pictureKey(scene.textures, art, name)).setDisplaySize(rx * 2.14 * CELL, ry * 2.18 * CELL);
}

/** Гранёный валун. */
function paintStone(t: Phaser.Textures.TextureManager, rx: number, ry: number): string {
  return make(t, `stone_${rx}_${ry}`, (rx + STONE_PAD) * 2, (ry + STONE_PAD) * 2, (c) => {
    c.translate(rx + STONE_PAD, ry + STONE_PAD);
    // Своя таблица случайных чисел: камень всегда один и тот же.
    let seed = Math.round(rx * 131 + ry * 17);
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const N = 14;
    const ring = (n: number, lo: number, hi: number, dx: number, dy: number): [number, number][] =>
      Array.from({ length: n }, (_, i) => {
        const a = ((i + (rnd() - 0.5) * 0.5) / n) * Math.PI * 2;
        const r = lo + rnd() * (hi - lo);
        return [Math.cos(a) * rx * r + dx * rx, Math.sin(a) * ry * r + dy * ry];
      });
    const outer = ring(N, 1.05, 1.12, 0, 0);
    const inner = ring(N / 2, 0.46, 0.68, -0.05, -0.1);
    const path = (pts: readonly (readonly [number, number])[]): void => {
      c.beginPath();
      for (const [x, y] of pts) c.lineTo(x, y);
      c.closePath();
    };
    const grey = (k: number): string => `rgb(${[0.98, 0.97, 1].map((v) => Math.round(v * (72 + 118 * k))).join()})`;

    c.save();
    c.shadowColor = '#1a0c1c90';
    c.shadowBlur = 2.2 * CELL;
    c.shadowOffsetX = 0.7 * CELL;
    c.shadowOffsetY = 1.1 * CELL;
    c.fillStyle = '#6d6a70';
    path(outer);
    c.fill();
    c.restore();
    c.save();
    path(outer);
    c.clip();
    for (let j = 0; j < N / 2; j++) {
      const a = ((j + 0.5) / (N / 2)) * Math.PI * 2;
      const light = 0.5 + 0.5 * (Math.cos(a) * -0.55 + Math.sin(a) * -0.83);
      const o = [0, 1, 2].map((k) => outer[(j * 2 + k) % N]);
      const near = inner[j];
      const next = inner[(j + 1) % (N / 2)];
      for (const [pts, d] of [[[o[0], o[1], near], 0.05], [[o[1], next, near], -0.03], [[o[1], o[2], next], 0]] as const) {
        c.fillStyle = c.strokeStyle = grey(Math.max(0, light * 0.82 + d + (rnd() - 0.5) * 0.1));
        c.lineWidth = 0.3;
        path(pts);
        c.fill();
        c.stroke();
      }
    }
    const top = c.createLinearGradient(-rx * 0.5, -ry * 0.6, rx * 0.4, ry * 0.5);
    top.addColorStop(0, grey(0.92));
    top.addColorStop(1, grey(0.55));
    c.fillStyle = top;
    path(inner);
    c.fill();
    c.strokeStyle = '#ffffff30';
    c.lineWidth = 0.45;
    c.stroke();
    // Крапинки и трещины
    for (let i = 0; i < rx * ry * 1.1; i++) {
      c.fillStyle = i % 2 ? '#ffffff20' : '#1c182428';
      c.fillRect((rnd() * 2 - 1) * rx * 1.1, (rnd() * 2 - 1) * ry * 1.1, 0.25 + rnd() * 0.5, 0.25 + rnd() * 0.4);
    }
    for (const [x0, y0, turn] of [[-0.35, -0.75, 0.5], [0.45, 0.05, 2.1]]) {
      let x = x0 * rx;
      let y = y0 * ry;
      const line = new Path2D();
      line.moveTo(x, y);
      for (let i = 0; i < 5; i++) {
        const a = turn + 0.6 + (rnd() - 0.5) * 1.7;
        x += Math.cos(a) * rx * 0.13;
        y += Math.sin(a) * ry * 0.2;
        line.lineTo(x, y);
      }
      c.lineWidth = 0.75;
      c.strokeStyle = '#2f2b36b0';
      c.stroke(line);
      c.translate(0.35, 0.4);
      c.lineWidth = 0.3;
      c.strokeStyle = '#ffffff50';
      c.stroke(line);
      c.translate(-0.35, -0.4);
    }
    c.restore();
  });
}

export function paintCheck(t: Phaser.Textures.TextureManager): string {
  return make(t, 'check', 16, 16, (c) => {
    c.translate(8, 8);
    c.fillStyle = '#2fae5d';
    c.beginPath();
    c.arc(0, 0, 7, 0, 7);
    c.fill();
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-3, 0);
    c.lineTo(-0.8, 2.5);
    c.lineTo(3.5, -3);
    c.stroke();
  });
}

export function paintGlow(t: Phaser.Textures.TextureManager): string {
  return make(t, 'glow', 40, 40, (c) => {
    const g = c.createRadialGradient(20, 20, 1, 20, 20, 20);
    g.addColorStop(0, '#ffffffcc');
    g.addColorStop(0.35, '#ffffff55');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 40, 40);
  });
}

export function paintSpark(t: Phaser.Textures.TextureManager): string {
  return make(t, 'spark', 8, 8, (c) => {
    c.translate(4, 4);
    c.fillStyle = '#fffbe0';
    for (const [a, b] of [[0.7, 4], [4, 0.7]]) {
      c.beginPath();
      c.moveTo(0, -b);
      c.lineTo(a, 0);
      c.lineTo(0, b);
      c.lineTo(-a, 0);
      c.fill();
    }
  });
}

/** Высота печи в клетках. */
export const FURNACE_H = 12;

/** Печь из картинки furnace.png: целые секции одна за другой, чуть сжатые до ширины пещеры. */
function furnacePicture(t: Phaser.Textures.TextureManager, art: Art, w: number): { key: string; scale: number } {
  const key = `furnace_picture_${w}`;
  const [cw, ch] = art.cells('furnace');
  const image = art.image('furnace')!;
  const density = image.naturalWidth / cw;
  if (!t.exists(key)) {
    const n = Math.max(1, Math.round(w / cw));
    const texture = t.createCanvas(key, Math.round(w * density), Math.round(ch * density))!;
    const c = texture.getContext();
    c.imageSmoothingQuality = 'high';
    for (let i = 0; i < n; i++) c.drawImage(image, (i * texture.width) / n, 0, texture.width / n, texture.height);
    texture.refresh();
  }
  return { key, scale: CELL / density };
}

/** Печь под формами. hatch — оставить посередине место под люк, нарисованный кодом. */
export function furnace(t: Phaser.Textures.TextureManager, art: Art, left: number, hatch: boolean): { key: string; scale: number } {
  const w = SHAFT_X - left;
  if (art.has('furnace') && !hatch) return furnacePicture(t, art, w);
  return { key: paintFurnace(t, left, hatch), scale: 1 };
}

/** Кирпичная кладка между латунными полками, в круглых топках огонь. */
function paintFurnace(t: Phaser.Textures.TextureManager, left: number, hatch: boolean): string {
  const w = SHAFT_X - left;
  const h = FURNACE_H;
  return make(t, `furnace_${left}_${hatch}`, w, h, (c) => {
    const hx = HATCH_X0 - left;
    const hw = HATCH_X1 - HATCH_X0;
    const parts: [number, number][] = hatch ? [[0, hx], [hx + hw, w]] : [[0, w]];
    const brass = (y: number, height: number, a: number, b: number): void => {
      const g = c.createLinearGradient(0, y, 0, y + height);
      g.addColorStop(0, '#ffe7a6');
      g.addColorStop(0.3, '#dca445');
      g.addColorStop(1, '#8a5522');
      c.fillStyle = g;
      c.fillRect(a, y, b - a, height);
    };
    for (const [a, b] of parts) {
      c.save();
      c.beginPath();
      c.roundRect(a, 0, b - a, h, 0.8);
      c.clip();
      c.fillStyle = '#5a2a22';
      c.fillRect(a, 0, b - a, h);
      // Кирпичи: у каждого свой оттенок, светлая верхняя грань и тёмный шов.
      for (let r = 0; r < 4; r++) {
        for (let x = a - (r % 2) * 3.2, i = 0; x < b; x += 6.4, i++) {
          const y = 1.5 + r * 2.35;
          const tone = ((i * 7 + r * 5) % 5) * 5;
          const g = c.createLinearGradient(0, y, 0, y + 2.2);
          g.addColorStop(0, `rgb(${212 - tone},${112 - tone},${72 - tone})`);
          g.addColorStop(1, `rgb(${158 - tone},${70 - tone},${46 - tone})`);
          c.fillStyle = g;
          c.beginPath();
          c.roundRect(x + 0.15, y + 0.1, 6.1, 2.1, 0.4);
          c.fill();
        }
      }
      const n = Math.max(1, Math.round((b - a) / 17));
      for (let i = 0; i < n; i++) {
        const x = a + ((i + 0.5) * (b - a)) / n;
        const y = h / 2 + 0.1;
        const ring = c.createLinearGradient(x - 3, y - 3.6, x + 3, y + 3.6);
        ring.addColorStop(0, '#ffeab0');
        ring.addColorStop(0.45, '#d9a03f');
        ring.addColorStop(1, '#7d4a1d');
        c.fillStyle = '#3a171580';
        c.beginPath();
        c.arc(x + 0.2, y + 0.4, 4.1, 0, 7);
        c.fill();
        c.fillStyle = ring;
        c.beginPath();
        c.arc(x, y, 3.9, 0, 7);
        c.fill();
        const fire = c.createRadialGradient(x, y + 1.7, 0.2, x, y + 0.6, 3.4);
        fire.addColorStop(0, '#fff3b0');
        fire.addColorStop(0.35, '#ffb53a');
        fire.addColorStop(0.7, '#e2561b');
        fire.addColorStop(1, '#5a1710');
        c.fillStyle = fire;
        c.beginPath();
        c.arc(x, y, 2.8, 0, 7);
        c.fill();
        // Язычки пламени
        c.fillStyle = '#ffe58a';
        for (const [dx, tall] of [[-1, 1.7], [0.1, 2.7], [1.1, 1.9]]) {
          c.beginPath();
          c.moveTo(x + dx - 0.65, y + 2.2);
          c.quadraticCurveTo(x + dx - 0.6, y + 2.2 - tall * 0.6, x + dx, y + 2.2 - tall);
          c.quadraticCurveTo(x + dx + 0.6, y + 2.2 - tall * 0.6, x + dx + 0.65, y + 2.2);
          c.fill();
        }
      }
      brass(0, 1.7, a, b);
      brass(h - 1.3, 1.3, a, b);
      c.fillStyle = '#fff0c0';
      for (let x = a + 3; x < b - 1; x += 8.5) {
        c.beginPath();
        c.arc(x, h - 0.7, 0.32, 0, 7);
        c.fill();
      }
      c.restore();
    }
  });
}

/** Одна створка люка: латунная плита с заклёпками. */
export function paintDoor(t: Phaser.Textures.TextureManager): string {
  const w = (HATCH_X1 - HATCH_X0) / 2;
  return make(t, 'door', w, FURNACE_H, (c) => {
    const h = FURNACE_H;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f2bd57');
    g.addColorStop(0.5, '#c98d38');
    g.addColorStop(1, '#8a5524');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#6b3f1c';
    c.lineWidth = 0.5;
    c.strokeRect(0.25, 0.25, w - 0.5, h - 0.5);
    c.fillStyle = '#ffe6a3';
    for (const x of [1.5, w - 1.5]) for (const y of [1.8, h - 1.8]) c.fillRect(x - 0.4, y - 0.4, 0.8, 0.8);
  });
}

/** Кабина подъёмника. */
export function paintCabin(t: Phaser.Textures.TextureManager): string {
  return make(t, 'cabin', 10, 15, (c) => {
    c.fillStyle = '#2b1c33cc';
    c.fillRect(1, 3, 8, 10);
    c.fillStyle = '#d9a441';
    c.beginPath();
    c.moveTo(0.3, 3.4);
    c.lineTo(5, 0.4);
    c.lineTo(9.7, 3.4);
    c.fill();
    c.fillRect(0.5, 12.6, 9, 1.8);
    c.fillStyle = '#ffe6a3';
    c.fillRect(0.5, 12.6, 9, 0.5);
    c.fillStyle = '#b57f30';
    c.fillRect(0.8, 3, 0.9, 10);
    c.fillRect(8.3, 3, 0.9, 10);
  });
}

/** Кран над шахтой: деревянная стойка, стрела с укосиной и латунное колесо с канатом. */
export function paintTower(t: Phaser.Textures.TextureManager): { key: string; x: number; y: number } {
  const X = 158;
  const Y = -22;
  const key = make(t, 'tower', W - X, 46, (c) => {
    c.translate(-X, -Y);
    /** Круглое бревно: свет сверху и слева, торцы скруглены. */
    const log = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
      const length = Math.hypot(x1 - x0, y1 - y0);
      c.save();
      c.translate(x0, y0);
      c.rotate(Math.atan2(y1 - y0, x1 - x0));
      const g = c.createLinearGradient(0, -w / 2, 0, w / 2);
      g.addColorStop(0, '#c98a58');
      g.addColorStop(0.3, '#b87344');
      g.addColorStop(0.75, '#7f4527');
      g.addColorStop(1, '#542a1b');
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(-0.4, -w / 2, length + 0.8, w, w * 0.32);
      c.fill();
      // Волокна дерева
      c.strokeStyle = '#4a231740';
      c.lineWidth = 0.22;
      for (const k of [-0.22, 0.05, 0.28]) {
        c.beginPath();
        c.moveTo(0.6, k * w);
        c.lineTo(length - 0.6, k * w + 0.12);
        c.stroke();
      }
      c.restore();
    };
    const brass = c.createRadialGradient(173.6, -10.4, 0.3, 175, -8, 5.4);
    brass.addColorStop(0, '#fff0bd');
    brass.addColorStop(0.35, '#e2ac49');
    brass.addColorStop(1, '#8a5722');
    const band = (x: number, y: number, w: number, h: number): void => {
      const g = c.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#ffe39a');
      g.addColorStop(0.4, '#d29a3c');
      g.addColorStop(1, '#875321');
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(x, y, w, h, 0.4);
      c.fill();
    };
    const foot = surface(166.5) + 2.4;
    log(166.5, -1, 174, -13, 1.7);
    log(166.5, foot, 166.5, -15, 3);
    log(163, -13.4, 179, -13.4, 3);
    band(164.6, -10.6, 3.8, 1.3);
    band(164.6, foot - 3.4, 3.8, 1.3);
    band(162.6, -15.1, 1.2, 3.4);
    // Канат до шахты, дальше его рисует шейдер
    const rope = c.createLinearGradient(174.4, 0, 175.6, 0);
    rope.addColorStop(0, '#8d6236');
    rope.addColorStop(0.5, '#ecc27a');
    rope.addColorStop(1, '#8d6236');
    c.fillStyle = rope;
    c.fillRect(174.5, -6, 1, surface(175) + 7.2);
    // Подвес и колесо
    band(174.3, -13, 1.4, 4.6);
    c.lineCap = 'butt';
    for (const [dx, dy, style] of [[0.35, 0.5, '#3a1f1a70'], [0, 0, brass]] as const) {
      c.strokeStyle = c.fillStyle = style;
      c.lineWidth = 1.35;
      c.beginPath();
      c.arc(175 + dx, -7.6 + dy, 3.5, 0, 7);
      c.stroke();
      c.lineWidth = 0.65;
      for (let a = 0; a < 5; a++) {
        c.beginPath();
        c.moveTo(175 + dx, -7.6 + dy);
        c.lineTo(175 + dx + 3 * Math.cos(a * 1.257 + 0.3), -7.6 + dy + 3 * Math.sin(a * 1.257 + 0.3));
        c.stroke();
      }
      c.beginPath();
      c.arc(175 + dx, -7.6 + dy, 1.15, 0, 7);
      c.fill();
    }
  });
  return { key, x: X, y: Y };
}

/** Окна города, нарисованного кодом, в порядке, в котором они загораются. Последнее — фонарь маяка. */
export const WINDOWS: readonly { x: number; y: number; w: number; h: number; round?: boolean }[] = [
  { x: 14, y: -3, w: 5, h: 6 },
  { x: 24, y: -3, w: 5, h: 6 },
  { x: 47, y: -4, w: 6, h: 6.5, round: true },
  { x: 72, y: -2, w: 5, h: 6 },
  { x: 83, y: -2, w: 5, h: 6 },
  { x: 104, y: -1, w: 5, h: 5.5 },
  { x: 114, y: -1, w: 5, h: 5.5 },
  { x: 137, y: -5, w: 5, h: 6 },
  { x: 137, y: 4.5, w: 5, h: 5 },
  { x: 157.5, y: -18.2, w: 6, h: 5.6 },
];

export function paintTown(t: Phaser.Textures.TextureManager): string {
  return make(t, 'town', W, CODE_TOWN_BOTTOM - CODE_TOWN_TOP, (c) => {
    c.translate(0, -CODE_TOWN_TOP);

    const shade = (a: string, b: string, y0: number, y1: number): CanvasGradient => {
      const g = c.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      return g;
    };
    const poly = (fill: string | CanvasGradient, pts: number[][]): void => {
      c.fillStyle = fill;
      c.beginPath();
      for (const [x, y] of pts) c.lineTo(x, y);
      c.fill();
    };
    /** Дом: стены до земли по кривой дюны, каменный цоколь, тень справа. */
    const house = (x: number, w: number, top: number, wall: [string, string]): void => {
      const pts: number[][] = [[x, top], [x + w, top]];
      for (let i = w; i >= 0; i--) pts.push([x + i, surface(x + i) + 1.6]);
      poly(shade(wall[0], wall[1], top, 18), pts);
      const base: number[][] = [];
      for (let i = 0; i <= w; i++) base.push([x + i, surface(x + i) - 1.2]);
      for (let i = w; i >= 0; i--) base.push([x + i, surface(x + i) + 1.8]);
      poly('#7a5a6b', base);
      c.fillStyle = '#4a254030';
      c.fillRect(x + w - 2.5, top, 2.5, 14);
    };
    const gable = (x: number, w: number, y: number, h: number, a: string, b: string): void => {
      poly(shade(a, b, y - h, y), [[x - 2, y + 0.6], [x + w / 2, y - h], [x + w + 2, y + 0.6]]);
      c.fillStyle = '#ffe2b04d';
      c.beginPath();
      c.moveTo(x - 2, y + 0.6);
      c.lineTo(x + w / 2, y - h);
      c.lineTo(x + w / 2, y - h + 1.1);
      c.lineTo(x + 0.4, y + 0.6);
      c.fill();
    };
    const door = (x: number, w: number, h: number): void => {
      const y = surface(x + w / 2);
      c.fillStyle = '#6a3b35';
      c.beginPath();
      c.roundRect(x, y - h, w, h, [w / 2, w / 2, 0, 0]);
      c.fill();
      c.fillStyle = '#e0a94e';
      c.fillRect(x + w - 1.3, y - h * 0.45, 0.6, 0.6);
    };

    // Домик рыбака
    c.fillStyle = '#8b4a3f';
    c.fillRect(27, -16, 3.4, 9);
    house(10, 23, -6, ['#fbe3bd', '#d8a884']);
    gable(10, 23, -6, 12, '#d9825b', '#a8513f');
    door(19.5, 4, 7.5);

    // Мастерская стеклодува с большой трубой
    poly(shade('#c9744d', '#8b4038', -30, 0), [[60, -28], [65, -28], [66.5, 0], [58.5, 0]]);
    c.fillStyle = '#e0a94e';
    c.fillRect(59.2, -29, 6.6, 1.6);
    house(38, 25, -7, ['#e9b48a', '#b9735a']);
    poly(shade('#7c5a92', '#543a6d', -16, -6), [[36, -6.4], [40, -15], [61, -15], [65, -6.4]]);
    door(54.5, 5.5, 9);

    // Кафе: низкое, с полосатым навесом
    house(69, 23, -5, ['#fff0d2', '#dcae8b']);
    poly('#8a4a55', [[67.5, -4.6], [70, -8.5], [91, -8.5], [93.5, -4.6]]);
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? '#fff1da' : '#f0705a';
      c.fillRect(68 + i * 2.8, -4.6, 2.8, 2.2);
    }
    door(78.2, 4, 8);

    // Лавка фонарей: узкая и высокая
    house(130, 14, -10, ['#f3c795', '#bf7f63']);
    gable(130, 14, -10, 13, '#5b7f8c', '#36566a');

    // Дом у моря
    house(98, 22, -4, ['#fbdcc0', '#cf9a86']);
    gable(98, 22, -4, 8, '#c9654f', '#963f3f');
    door(107, 4, 7);

    // Маяк
    const f = surface(157) + 1.4;
    poly(shade('#fff4de', '#d9a98f', -14, f), [[153.3, -12], [161.7, -12], [163.6, f], [151.4, f]]);
    poly('#e0665a', [[152.9, -7], [162.1, -7], [162.8, -1.5], [152.2, -1.5]]);
    poly('#e0665a', [[152.1, 4], [162.9, 4], [163.4, 9.5], [151.6, 9.5]]);
    c.fillStyle = '#d9a441';
    c.fillRect(152, -12.6, 11, 1.4);
    c.fillStyle = '#4a3a58';
    c.fillRect(153.8, -18.8, 7.4, 6.4);
    gable(154, 7, -18.6, 6, '#d9825b', '#a8513f');

    // Башня подъёмника
    const s = surface(175) + 2;
    c.strokeStyle = '#7a4a2c';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(168.5, s);
    c.lineTo(171.5, -20);
    c.lineTo(178, -20);
    c.lineTo(179.3, s);
    c.stroke();
    c.lineWidth = 0.7;
    for (let y = -14; y < 10; y += 8) {
      c.beginPath();
      c.moveTo(171, y);
      c.lineTo(178.6, y + 8);
      c.moveTo(178.4, y);
      c.lineTo(170, y + 8);
      c.stroke();
    }
    c.strokeStyle = '#d9a441';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(174.8, -22, 4.2, 0, 7);
    c.stroke();
    c.lineWidth = 0.5;
    for (let a = 0; a < 6; a++) {
      c.beginPath();
      c.moveTo(174.8, -22);
      c.lineTo(174.8 + 4 * Math.cos(a * 1.047), -22 + 4 * Math.sin(a * 1.047));
      c.stroke();
    }

    // Тёмные окна: ждут стекла
    for (const o of WINDOWS) {
      c.fillStyle = '#3b2a48';
      c.strokeStyle = '#7a4a3c';
      c.lineWidth = 0.7;
      c.beginPath();
      if (o.round) c.ellipse(o.x, o.y, o.w / 2, o.h / 2, 0, 0, 7);
      else c.roundRect(o.x - o.w / 2, o.y - o.h / 2, o.w, o.h, 1);
      c.fill();
      c.stroke();
    }
  });
}

/** Стекло окна: белое, цвет даёт игра. */
export function paintPane(t: Phaser.Textures.TextureManager, i: number): string {
  const o = WINDOWS[i];
  return make(t, `pane_${i}`, o.w, o.h, (c) => {
    c.fillStyle = '#fff';
    c.beginPath();
    if (o.round) c.ellipse(o.w / 2, o.h / 2, o.w / 2, o.h / 2, 0, 0, 7);
    else c.roundRect(0, 0, o.w, o.h, 1);
    c.fill();
    c.fillStyle = '#0003';
    c.fillRect(o.w / 2 - 0.25, 0, 0.5, o.h);
    c.fillRect(0, o.h / 2 - 0.25, o.w, 0.5);
  });
}

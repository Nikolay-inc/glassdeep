// npm run art: art-src/cut/*.png → public/art/*.webp и список src/view/art.json, по которому игра их находит.
//
//   npm run art                  — пересобрать все картинки
//   npm run art -- --temporary   — подключить и временные (art-src/temporary.json), чтобы примерить место под новые
//
// Размер на экране берётся из art-src/screen.json, картинка уменьшается до него с запасом ×2 и никогда не растягивается.
// Файлы *.win.png (стёкла окон) и *.shape.png (силуэт сосуда) — маски, они сохраняются без потерь.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = 'art-src/cut';
const OUT = 'public/art';
const LIST = 'src/view/art.json';
const PX_PER_CELL = 6;
const DENSITY = 2;
/** Сторона плитки породы. Степень двойки нужна видеокарте, чтобы плитка повторялась и не рябила вдали. */
const TILE = 1024;

const withTemporary = process.argv.includes('--temporary');
const screen = JSON.parse(readFileSync('art-src/screen.json', 'utf8'));
const temporary = JSON.parse(readFileSync('art-src/temporary.json', 'utf8')).files;
const print = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);

function rule(name) {
  const { sizes } = screen;
  if (sizes[name]) return sizes[name];
  const key = Object.keys(sizes).find((k) => k.endsWith('*') && name.startsWith(k.slice(0, -1)));
  if (!key) throw new Error(`Нет размера для ${name}: добавь его в art-src/screen.json`);
  return sizes[key];
}

/** Размер в клетках и в точках готового файла. */
function fit(name, w, h) {
  const r = rule(name);
  const cells = r.w ? [r.w, (r.w * h) / w] : [(r.h * w) / h, r.h];
  const k = Math.min(1, (cells[0] * PX_PER_CELL * DENSITY) / w);
  return { cells: cells.map((v) => Math.round(v * 100) / 100), w: Math.round(w * k), h: Math.round(h * k) };
}

/** Плитка: увеличиваем с запасом за края, иначе на стыке появился бы шов. */
async function tile(file, w, h) {
  const pad = 32;
  const wide = await sharp(file).removeAlpha().extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'repeat' }).png().toBuffer();
  const fw = Math.round(((w + pad * 2) * TILE) / w);
  const fh = Math.round(((h + pad * 2) * TILE) / h);
  const big = await sharp(wide).resize(fw, fh, { fit: 'fill', kernel: 'cubic' }).png().toBuffer();
  return sharp(big).extract({ left: Math.round((fw - TILE) / 2), top: Math.round((fh - TILE) / 2), width: TILE, height: TILE });
}

/** Связные области, где test истинно: для каждой — сколько точек, рамка и номера точек. */
function areas(w, h, test) {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const found = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !test(start)) continue;
    let end = 1;
    const box = [w, h, 0, 0];
    const add = (j) => {
      if (seen[j] || !test(j)) return;
      seen[j] = 1;
      queue[end++] = j;
    };
    queue[0] = start;
    seen[start] = 1;
    for (let n = 0; n < end; n++) {
      const i = queue[n];
      const x = i % w;
      const y = (i - x) / w;
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
      if (x > 0) add(i - 1);
      if (x < w - 1) add(i + 1);
      if (y > 0) add(i - w);
      if (y < h - 1) add(i + w);
    }
    found.push({ box, points: queue.slice(0, end) });
  }
  return found;
}

/** Убирает белый пол со съёмки: он яркий и без цвета, а мебель, камень и латунь — с оттенком. */
async function withoutFloor(name, file) {
  const from = screen.floor[name];
  if (!from) return sharp(file);
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const white = (i, spread, light) => {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    return Math.max(r, g, b) - Math.min(r, g, b) < spread && Math.min(r, g, b) > light;
  };
  const start = Math.floor(from * h) * w;
  const gone = new Uint8Array(w * h);
  for (const { points } of areas(w, h, (i) => i >= start && data[i * 4 + 3] > 0 && white(i, 13, 176))) {
    if (points.length > 25) for (const i of points) gone[i] = 1;
  }
  // Светлая кайма в две точки вокруг убранного — смесь пола с краем предмета.
  for (let pass = 0; pass < 2; pass++) {
    const edge = [];
    for (let i = start; i < w * h; i++) {
      if (!gone[i] && white(i, 34, 150) && (gone[i - 1] || gone[i + 1] || gone[i - w] || gone[i + w])) edge.push(i);
    }
    for (const i of edge) gone[i] = 1;
  }
  for (let i = start; i < w * h; i++) if (gone[i]) data[i * 4 + 3] = 0;
  return sharp(data, { raw: { width: w, height: h, channels: 4 } });
}

/**
 * Маска окон вырезана по цвету и местами рваная: на бликах дыры, у мастерской не хватает верха стекла.
 * Достраиваем каждое окно вверх и в стороны по голубому стеклу картинки, но не ниже маски: там стоят вазы.
 */
async function windowMask(name, art) {
  const { data: m, info } = await sharp(join(SRC, `${name}.win.png`)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const rgb = await sharp(art).ensureAlpha().raw().toBuffer();
  const glass = (i) => rgb[i * 4 + 2] - rgb[i * 4] > 8 && rgb[i * 4 + 1] > 130 && rgb[i * 4 + 3] > 200;
  const mask = new Uint8Array(w * h);
  for (const { box, points } of areas(w, h, (i) => m[i] > 127)) {
    const [x0, , x1, y1] = box;
    const near = (i) => i % w >= x0 - 4 && i % w <= x1 + 4 && i < (y1 + 1) * w;
    for (const i of points) mask[i] = 1;
    for (const grown of areas(w, h, (i) => mask[i] === 1 || (near(i) && glass(i)))) {
      if (grown.points.includes(points[0])) for (const i of grown.points) mask[i] = 1;
    }
  }
  // Дыра — область без стекла, которая не касается края картинки.
  for (const { box: b, points } of areas(w, h, (i) => !mask[i])) {
    if (b[0] > 0 && b[1] > 0 && b[2] < w - 1 && b[3] < h - 1) for (const i of points) mask[i] = 1;
  }
  const soft = await sharp(Buffer.from(mask.map((v) => v * 255)), { raw: { width: w, height: h, channels: 1 } }).blur(2.2).linear(2.6, -204).raw().toBuffer({ resolveWithObject: true });
  const one = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) one[i] = soft.data[i * soft.info.channels];

  const boxes = areas(w, h, (i) => one[i] > 127).filter((a) => a.points.length > 60).map((a) => a.box);
  for (const [fx0, fy0, fx1, fy1] of screen.windows[name] ?? []) {
    const inside = (b) => b[0] >= fx0 * w && b[2] <= fx1 * w && b[1] >= fy0 * h && b[3] <= fy1 * h;
    const group = boxes.filter(inside);
    if (!group.length) continue;
    for (const b of group) boxes.splice(boxes.indexOf(b), 1);
    boxes.push([0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...group.map((b) => b[k]))));
  }
  boxes.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { w, h, one, boxes };
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const list = {};
const skipped = [];
const names = readdirSync(SRC).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).sort();

// Усилие 6 сжимает на 2 % лучше, но в сорок раз дольше.
async function save(name, image, webp, extra) {
  const data = await image.webp({ effort: 5, ...webp }).toBuffer();
  const meta = await sharp(data).metadata();
  writeFileSync(join(OUT, `${name}.webp`), data);
  list[name] = { v: print(data).slice(0, 8), bytes: data.length, w: meta.width, h: meta.height, ...extra };
}

async function convert(name) {
  const file = join(SRC, `${name}.png`);
  if (!withTemporary && temporary[`${name}.png`] === print(readFileSync(file))) {
    skipped.push(name);
    return;
  }
  const { width, height } = await sharp(file).metadata();
  const r = rule(name);
  if (r.tile) {
    const cells = [width / r.tile, height / r.tile].map((v) => Math.round(v * 100) / 100);
    await save(name, await tile(file, width, height), { quality: 88 }, { cells });
    return;
  }
  const size = fit(name, width, height);
  await save(name, (await withoutFloor(name, file)).resize(size.w, size.h, { fit: 'fill' }), { quality: 92, alphaQuality: 100 }, { cells: size.cells });
  if (names.includes(`${name}.win`)) {
    const { w, h, one, boxes } = await windowMask(name, file);
    const k = size.w / w;
    const mask = sharp(Buffer.from(one), { raw: { width: w, height: h, channels: 1 } }).resize(size.w, size.h, { fit: 'fill' });
    await save(`${name}.win`, mask, { lossless: true }, {
      windows: boxes.map(([x0, y0, x1, y1]) => [Math.floor(x0 * k) - 1, Math.floor(y0 * k) - 1, Math.ceil((x1 + 1) * k) + 1, Math.ceil((y1 + 1) * k) + 1]),
    });
  }
  if (names.includes(`${name}.shape`)) {
    await save(`${name}.shape`, sharp(join(SRC, `${name}.shape.png`)).resize(size.w, size.h, { fit: 'fill' }), { lossless: true });
  }
}

await Promise.all(names.filter((n) => !/\.(win|shape)$/.test(n)).map(convert));

const rows = Object.entries(list).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
writeFileSync(LIST, `{\n${rows.join(',\n')}\n}\n`);
for (const [k, v] of Object.entries(list).sort()) console.log(`${k.padEnd(20)} ${`${v.w}×${v.h}`.padEnd(10)} ${(v.bytes / 1024).toFixed(0).padStart(4)} КБ${v.windows ? `  окон: ${v.windows.length}` : ''}`);
console.log(`Итого ${(Object.values(list).reduce((a, v) => a + v.bytes, 0) / 1048576).toFixed(2)} МБ, ${rows.length} файлов.`);
if (skipped.length) console.log(`Временные, рисует код: ${skipped.sort().join(', ')}.`);

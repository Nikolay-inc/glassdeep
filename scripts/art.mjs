// npm run art: art-src/cut/*.png → public/art/*.webp и список src/view/art.json, по которому игра их находит.
//
// Правило одно: файл есть — он используется. Пока картинки от владельца нет, берётся временная замена
// с тем же именем из art-src/stub/, а если нет и её, предмет не рисуется.
//
// Размер на экране берётся из art-src/screen.json, картинка уменьшается до него с запасом ×2 и никогда не растягивается.
// К картинке с рельефом добавляется <имя>.n.webp: серая лента из карт «наклон по X, наклон по Y, высота» одна под другой.
// В сером виде WebP хранит их без потери цветности, а игра собирает обратно в одну текстуру.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { artList } from './art-list.mjs';
import { blur, regions } from './cut.mjs';

const PX_PER_CELL = 6;
const DENSITY = 2;
/** Сторона плитки. Степень двойки нужна видеокарте, чтобы плитка повторялась и не рябила вдали. */
const TILE = { tex: 1024, pile: 512 };

const print = (data) => createHash('sha256').update(data).digest('hex').slice(0, 8);
const pngs = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)) : []);

export function rule(sizes, name) {
  if (sizes[name]) return sizes[name];
  const key = Object.keys(sizes).filter((k) => k.endsWith('*') && name.startsWith(k.slice(0, -1))).sort((a, b) => b.length - a.length)[0];
  if (!key) throw new Error(`Нет размера для ${name}: добавь его в art-src/screen.json`);
  return sizes[key];
}

/** Плитка нужного размера. Увеличиваем с запасом за края, иначе на стыке появился бы шов. */
async function tile(file, side) {
  const { width: w, height: h } = await sharp(file).metadata();
  const pad = 32;
  const wide = await sharp(file).removeAlpha().extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'repeat' }).png().toBuffer();
  const fw = Math.round(((w + pad * 2) * side) / w);
  const fh = Math.round(((h + pad * 2) * side) / h);
  const big = await sharp(wide).resize(fw, fh, { fit: 'fill', kernel: 'cubic' }).png().toBuffer();
  return sharp(big).extract({ left: Math.round((fw - side) / 2), top: Math.round((fh - side) / 2), width: side, height: side }).png().toBuffer();
}

/**
 * Делает длинный предмет ещё длиннее: доходит до второй отметки, зеркально возвращается к первой и идёт дальше.
 * На стыках картинка продолжает сама себя, поэтому шва нет. Отметки — доли ширины, лучше всего по осям стоек.
 */
async function fold(file, [from, to]) {
  const { width: w, height: h } = await sharp(file).metadata();
  const [a, b] = [Math.round(w * from), Math.round(w * to)];
  const piece = (left, right) => sharp(file).extract({ left, top: 0, width: right - left, height: h });
  const mirror = await piece(a, b).flop().png().toBuffer();
  return sharp({ create: { width: w + (b - a) * 2, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: await piece(0, b).png().toBuffer(), left: 0, top: 0 },
      { input: mirror, left: b, top: 0 },
      { input: await piece(a, w).png().toBuffer(), left: b * 2 - a, top: 0 },
    ])
    .png()
    .toBuffer();
}

/**
 * Выпрямляет предмет, нарисованный в перспективе: четыре точки передней грани (from) встают на новые места (to).
 * Точки — доли ширины и высоты вырезанной картинки, по часовой стрелке от левой нижней.
 */
async function level(file, { from, to }) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  // Ищем обратное преобразование: по точке результата — точку исходной картинки.
  const m = [];
  to.forEach(([x, y], i) => {
    const [u, v] = from[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c++) {
    const best = m.slice(c).reduce((b, r, i) => (Math.abs(r[c]) > Math.abs(m[b][c]) ? i + c : b), c);
    [m[c], m[best]] = [m[best], m[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      for (let j = c; j < 9; j++) m[r][j] -= m[c][j] * k;
    }
  }
  const t = m.map((r, i) => r[8] / r[i]);
  // Поле с запасом: края могут выйти за прежнюю рамку. Лишнее потом обрежем.
  const [pw, ph] = [Math.round(w * 0.2), Math.round(h * 0.1)];
  const [W, H] = [w + pw * 2, h + ph * 2];
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [X, Y] = [(x - pw) / w, (y - ph) / h];
      const d = t[6] * X + t[7] * Y + 1;
      const [u, v] = [((t[0] * X + t[1] * Y + t[2]) / d) * w, ((t[3] * X + t[4] * Y + t[5]) / d) * h];
      const [x0, y0] = [Math.floor(u), Math.floor(v)];
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
      const sum = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const o = ((y0 + dy) * w + x0 + dx) * 4;
        const a = data[o + 3] * (dx ? u - x0 : 1 - u + x0) * (dy ? v - y0 : 1 - v + y0);
        for (let c = 0; c < 3; c++) sum[c] += data[o + c] * a;
        sum[3] += a;
      }
      const o = (y * W + x) * 4;
      if (sum[3] > 0) for (let c = 0; c < 3; c++) out[o + c] = Math.round(sum[c] / sum[3]);
      out[o + 3] = Math.round(sum[3]);
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 }).png().toBuffer();
}

/** Кладёт стоячий предмет набок. Зеркало по диагонали, а не поворот: нарисованный свет остаётся слева сверху. */
const lay = async (file) => sharp(await sharp(file).rotate(90).png().toBuffer()).flop().png().toBuffer();

/**
 * Рельеф по картинке: тёмные щели глубже, светлые грани выше. Складываем мелкие, средние и крупные формы.
 * У вырезанного предмета добавляем округлость: к краю поверхность уходит назад.
 */
async function relief(image, power, wrap) {
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  // Для плитки считаем с полями, продолженными с другой стороны: тогда и рельеф без швов.
  const m = wrap ? 48 : 0;
  const [W, H] = [w + m * 2, h + m * 2];
  const light = new Float32Array(W * H);
  const solid = new Float32Array(W * H);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < 128) continue;
    sum += 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
    count++;
  }
  const mean = sum / Math.max(1, count);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (((y - m + h) % h) * w + ((x - m + w) % w)) * 4;
      const a = data[i + 3] / 255;
      light[y * W + x] = ((0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]) * a + mean * (1 - a)) / 255;
      solid[y * W + x] = a;
    }
  }
  const unit = Math.max(w, h) / 512;
  const [fine, middle, broad, wide] = [0.8, 2.4, 7, 20].map((s) => blur(light, W, H, Math.max(0.6, s * unit)));
  const round = wrap ? null : blur(solid, W, H, Math.max(1, Math.min(w, h) * 0.07));
  const height = light.map((_, i) => (fine[i] - middle[i]) * 0.5 + (middle[i] - broad[i]) * 1.5 + (broad[i] - wide[i]) * 2.4 + (round ? Math.min(1, round[i]) * 0.55 : 0));
  const slope = 38 * power * unit ** -0.15;
  const strip = Buffer.alloc(w * h * 3);
  let [min, max] = [Infinity, -Infinity];
  for (const v of height) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  // Крайние значения редки: растягиваем высоту по основной массе.
  const sorted = Float32Array.from(height).sort();
  [min, max] = [sorted[Math.floor(sorted.length * 0.01)], sorted[Math.floor(sorted.length * 0.99)]];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y + m) * W + x + m;
      const dx = ((height[i + (x + m < W - 1 ? 1 : 0)] - height[i - (x + m > 0 ? 1 : 0)]) / 2) * slope;
      const dy = ((height[i + (y + m < H - 1 ? W : 0)] - height[i - (y + m > 0 ? W : 0)]) / 2) * slope;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const o = y * w + x;
      strip[o] = Math.round((-dx / len) * 127 + 128);
      strip[o + w * h] = Math.round((-dy / len) * 127 + 128);
      strip[o + w * h * 2] = Math.max(0, Math.min(255, Math.round(((height[i] - min) / (max - min)) * 255)));
    }
  }
  return sharp(strip, { raw: { width: w, height: h * 3, channels: 1 } }).toColourspace('b-w');
}

/** Рамки окон в маске, сверху вниз. */
async function windowBoxes(mask) {
  const { data, info } = await sharp(mask).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const { list } = regions(Uint8Array.from(data, (v) => +(v > 127)), info.width, info.height, 8);
  return list.slice(1).filter((r) => r.area > 60).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map((r) => [r.x0 - 1, r.y0 - 1, r.x1 + 2, r.y1 + 2]);
}

export async function build({ root = '.', quiet = false } = {}) {
  const at = (...p) => join(root, ...p);
  const { sizes } = JSON.parse(readFileSync(at('art-src/screen.json'), 'utf8'));
  const own = new Set(pngs(at('art-src/cut')));
  const whole = (n) => n.split('.')[0];
  // Замена уходит целиком вместе со своими масками, как только у картинки появился настоящий файл.
  const stubs = pngs(at('art-src/stub')).filter((n) => !own.has(whole(n)));
  const files = new Map([...stubs.map((n) => [n, at('art-src/stub', `${n}.png`)]), ...[...own].map((n) => [n, at('art-src/cut', `${n}.png`)])]);
  // Вырезки: портрет бригадира берётся с той же картинки, что и он сам.
  for (const [name, { crop }] of Object.entries(sizes)) {
    const from = crop && files.get(crop[0]);
    if (!from) continue;
    const { width: w, height: h } = await sharp(from).metadata();
    const [x0, y0, x1, y1] = [crop[1] * w, crop[2] * h, crop[3] * w, crop[4] * h].map(Math.round);
    const file = at('node_modules/.cache', `${name}.png`);
    mkdirSync(at('node_modules/.cache'), { recursive: true });
    await sharp(from).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png().toFile(file);
    files.set(name, file);
  }
  const out = at('public/art');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const list = {};
  // Рельеф считается долго, поэтому готовое лежит в кеше. Ключ — сами картинки, их правило и этот скрипт.
  const cache = at('node_modules/.cache/art');
  mkdirSync(cache, { recursive: true });
  const script = readFileSync(new URL(import.meta.url));

  // Усилие 6 сжимает на 2 % лучше, но в сорок раз дольше.
  const save = async (name, image, webp, extra) => {
    const data = await image.webp({ effort: 5, ...webp }).toBuffer();
    const meta = await sharp(data).metadata();
    writeFileSync(join(out, `${name}.webp`), data);
    list[name] = { v: print(data), bytes: data.length, w: meta.width, h: meta.height, ...extra };
  };

  const convert = async (name) => {
    const r = rule(sizes, name);
    if (r.off) return;
    // Правила сделаны под картинку владельца, временной замене они не нужны.
    const real = own.has(name);
    let file = files.get(name);
    if (r.fold) file = await fold(file, r.fold);
    if (r.level && real) file = await level(file, r.level);
    if (r.lay && real) file = await lay(file);
    if (r.tile) {
      const side = TILE[name.split('_')[0]] ?? 1024;
      const image = await tile(file, side);
      // Вытянутую плитку храним квадратной, а на экране она занимает столько, сколько нарисовано.
      const { width: tw, height: th } = await sharp(file).metadata();
      await save(name, sharp(image), { quality: r.q ?? 80 }, { cells: [r.tile, Math.round((r.tile * th) / tw)] });
      // Рельефу хватает трёх четвертей размера: мельче зерна всё равно не видно.
      const fine = Math.round(side * 0.75);
      const base = await sharp(image).resize(fine, fine, { fit: 'fill' }).png().toBuffer();
      if (r.relief) await save(`${name}.n`, await relief(base, r.relief * 0.72, true), { quality: r.qn ?? 56 });
      return;
    }
    const { width: w, height: h } = await sharp(file).metadata();
    const cells = r.w ? [r.w, (r.w * h) / w] : [(r.h * w) / h, r.h];
    const k = Math.min(1, (cells[0] * PX_PER_CELL * DENSITY) / w);
    const [sw, sh] = [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
    const image = await sharp(file).resize(sw, sh, { fit: 'fill' }).png().toBuffer();
    await save(name, sharp(image), { quality: r.q ?? 90, alphaQuality: 100 }, { cells: cells.map((v) => Math.round(v * 100) / 100) });
    if (r.relief) await save(`${name}.n`, await relief(image, r.relief, false), { quality: r.qn ?? 62 });
    // Нутро бункера: лежит за материалом, сама рама — перед ним.
    if (files.has(`${name}.back`)) await save(`${name}.back`, sharp(files.get(`${name}.back`)).resize(sw, sh, { fit: 'fill' }), { quality: 86, alphaQuality: 100 });
    if (files.has(`${name}.win`)) {
      const mask = await sharp(files.get(`${name}.win`)).resize(sw, sh, { fit: 'fill' }).png().toBuffer();
      await save(`${name}.win`, sharp(mask), { lossless: true }, { windows: await windowBoxes(mask) });
    }
    if (files.has(`${name}.hole`)) await save(`${name}.hole`, sharp(files.get(`${name}.hole`)).resize(sw, sh, { fit: 'fill' }), { lossless: true });
  };

  // По четыре сразу: быстрее, но компьютер не захлёбывается.
  const queue = [...files.keys()].filter((n) => !n.includes('.')).sort();
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let n = queue.shift(); n; n = queue.shift()) {
      const hash = createHash('sha256').update(script).update(JSON.stringify(rule(sizes, n))).update(`${own.has(n)}`);
      for (const f of [...files.keys()].filter((f) => whole(f) === n).sort()) hash.update(f).update(readFileSync(files.get(f)));
      const box = join(cache, hash.digest('hex').slice(0, 24));
      if (existsSync(`${box}.json`)) {
        const had = JSON.parse(readFileSync(`${box}.json`, 'utf8'));
        for (const k of Object.keys(had)) copyFileSync(`${box}.${k}.webp`, join(out, `${k}.webp`));
        Object.assign(list, had);
        continue;
      }
      await convert(n);
      const made = Object.fromEntries(Object.entries(list).filter(([k]) => whole(k) === n));
      for (const k of Object.keys(made)) copyFileSync(join(out, `${k}.webp`), `${box}.${k}.webp`);
      writeFileSync(`${box}.json`, JSON.stringify(made));
    }
  }));

  const rows = Object.entries(list).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  writeFileSync(at('src/view/art.json'), rows.length ? `{\n${rows.join(',\n')}\n}\n` : '{}\n');
  if (!quiet) {
    for (const [k, v] of Object.entries(list).sort()) console.log(`${k.padEnd(20)} ${`${v.w}×${v.h}`.padEnd(10)} ${(v.bytes / 1024).toFixed(0).padStart(4)} КБ${v.windows ? `  окон: ${v.windows.length}` : ''}`);
    console.log(`Итого ${(Object.values(list).reduce((a, v) => a + v.bytes, 0) / 1048576).toFixed(2)} МБ, ${rows.length} файлов.`);
    const missing = artList(at('ART.md')).filter((e) => !e.name.startsWith('ref_')).filter((e) => (e.parts.length ? e.parts : [e.name]).some((n) => !own.has(n)));
    console.log(`Ждём от владельца: ${missing.length} (${missing.slice(0, 12).map((e) => e.name).join(', ')}${missing.length > 12 ? '…' : ''}).`);
  }
  return list;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await build();

// node scripts/stub/from-real.mjs
//
// Временные замены из уже принятых картинок: руда, песок и валуны — перекрашенный уголь, россыпи — набросанные куски,
// задняя стена — потемневший камень, топка — почерневший бункер. Настоящий файл в art-src/cut/ всегда важнее.

import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { blur } from '../cut.mjs';

const CUT = 'art-src/cut';
const STUB = 'art-src/stub';
let seed = 7;
const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) | 0), ((seed ^ (seed >>> 13)) >>> 0) / 4294967296);

/** Опорные цвета от щели к блику. */
const RAMP = {
  iron: [[20, 11, 8], [78, 40, 26], [128, 70, 42], [176, 114, 78], [236, 204, 178]],
  quartz: [[74, 58, 42], [150, 126, 92], [192, 170, 130], [224, 208, 176], [255, 250, 238]],
  boulder: [[24, 24, 27], [70, 70, 73], [108, 106, 104], [150, 146, 140], [226, 220, 208]],
};
const pick = (ramp, t) => {
  const v = Math.max(0, Math.min(ramp.length - 1.001, t * (ramp.length - 1)));
  const i = Math.floor(v);
  return ramp[i].map((a, c) => a + (ramp[i + 1][c] - a) * (v - i));
};
const raw = async (img) => {
  const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const png = ({ data, w, h }) => sharp(data, { raw: { width: w, height: h, channels: 4 } }).png();

/** Уголь → другая порода: рисунок граней остаётся, цвет берётся по светлоте. */
async function recolor(file, ramp, spots) {
  const p = await raw(file);
  const n = p.w * p.h;
  const light = new Float32Array(n);
  for (let i = 0; i < n; i++) light[i] = Math.sqrt((0.3 * p.data[i * 4] + 0.59 * p.data[i * 4 + 1] + 0.11 * p.data[i * 4 + 2]) / 255);
  const broad = blur(light, p.w, p.h, p.w * 0.12);
  const noise = blur(Float32Array.from({ length: n }, rnd), p.w, p.h, p.w * 0.035);
  for (let i = 0; i < n; i++) {
    const t = 0.36 + (light[i] - broad[i]) * 1.25 + (broad[i] - 0.36) * 0.75;
    const c = pick(ramp, t);
    const s = spots ? Math.max(0, Math.min(1, (noise[i] - 0.503) * 120)) * 0.55 : 0;
    for (let k = 0; k < 3; k++) p.data[i * 4 + k] = c[k] * (1 - s) + (spots?.[k] ?? 0) * (0.35 + t) * s;
  }
  return p;
}

/** Россыпь без швов: мелкие куски снизу, крупные сверху, у каждого тень. */
async function pile(name, lumps, ground, [small, large], count) {
  const side = 1024;
  const ready = [];
  for (let i = 0; i < 40; i++) {
    const size = Math.round(small + (large - small) * (i / 39) ** 1.6);
    const turned = await sharp(lumps[Math.floor(rnd() * 6)]).flop(rnd() < 0.5).rotate(Math.round(rnd() * 80 - 40), { background: '#0000' }).resize(size, size, { fit: 'inside' }).png().toBuffer();
    const m = await sharp(turned).metadata();
    const pad = 10;
    const wide = await sharp(turned).extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#0000' }).png().toBuffer();
    const dark = await sharp(wide).ensureAlpha().linear([0, 0, 0, 0.75], [0, 0, 0, 0]).blur(4).png().toBuffer();
    ready.push({ w: m.width + pad * 2, h: m.height + pad * 2, data: await sharp(dark).composite([{ input: wide, left: 0, top: 0 }]).png().toBuffer() });
  }
  const list = [];
  for (let i = 0; i < count; i++) {
    const p = ready[Math.min(39, Math.floor((i / count) * 30 + rnd() * 10))];
    const [x, y] = [Math.floor(rnd() * side), Math.floor(rnd() * side)];
    // Поле с запасом: сначала рисуем на холсте 3×3 со сдвигом, потом вырезаем середину.
    for (const dx of [0, side]) for (const dy of [0, side]) {
      const [left, top] = [x + dx, y + dy];
      if (left < side + 200 && top < side + 200) list.push({ input: p.data, left, top });
      if (left > side && left < side * 2) list.push({ input: p.data, left: left - side, top });
    }
  }
  const [r, g, b] = ground;
  const big = await sharp({ create: { width: side * 2 + 200, height: side * 2 + 200, channels: 3, background: { r, g, b } } }).composite(list).png().toBuffer();
  await sharp(big).extract({ left: 200, top: 200, width: side, height: side }).png().toFile(`${STUB}/${name}.png`);
}

const coal = [1, 2, 3, 4, 5, 6].map((i) => `${CUT}/lump_coal_${i}.png`);
if (coal.some((f) => !existsSync(f))) throw new Error('Сначала нужна картинка lumps_coal');
await Promise.all(
  [['iron', 'lump_iron', [150, 146, 148]], ['quartz', 'lump_quartz', null], ['boulder', 'boulder', [96, 84, 60]]].flatMap(([ramp, to, spots]) =>
    coal.map(async (f, i) => {
      const p = await recolor(f, RAMP[ramp], spots);
      const k = 0.82 + 0.36 * (((i * 7 + ramp.length) % 5) / 4);
      await png(p).flop(i % 2 === (ramp === 'boulder' ? 1 : 0)).resize(p.w, Math.round(p.h * k), { fit: 'fill' }).toFile(`${STUB}/${to}_${i + 1}.png`);
    }),
  ),
);
// Россыпь собираем из настоящих кусков, если владелец их уже прислал: куча и залежь должны быть из одного камня.
const lumps = (name) => coal.map((_, i) => [`${CUT}/${name}_${i + 1}.png`, `${STUB}/${name}_${i + 1}.png`].find((f) => existsSync(f)));
await pile('pile_coal', coal, [9, 9, 10], [60, 150], 900);
await pile('pile_iron', lumps('lump_iron'), [30, 14, 10], [60, 150], 900);
await pile('pile_quartz', lumps('lump_quartz'), [120, 100, 74], [34, 90], 2200);

const wall = await sharp(`${CUT}/tex_rock.png`).flop().modulate({ saturation: 0.62, brightness: 0.82 }).linear([1.18, 1.18, 1.18], [-14, -15, -15]).png().toBuffer();
await sharp(wall).toFile(`${STUB}/tex_wall.png`);

// Топка: тот же бункер из чёрного чугуна.
for (const part of ['', '.back']) await sharp(`${CUT}/hopper${part}.png`).modulate({ saturation: 0.35, brightness: 0.72 }).toFile(`${STUB}/firebox${part}.png`);
await sharp(`${CUT}/hopper.hole.png`).toFile(`${STUB}/firebox.hole.png`);

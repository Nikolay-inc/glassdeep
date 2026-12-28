// Вырезание картинок по типам из ART.md. Логика перенесена с Python: образец — scripts/cut-reference.py.

import sharp from 'sharp';

/** Картинка в памяти: точки подряд, по три байта. */
export async function read(file) {
  const { data, info } = await sharp(file).flatten({ background: '#ffffff' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, rgb: data };
}

/** Размытие по Гауссу для одного слоя. Большие радиусы считаем тремя проходами средним — глазу разницы нет. */
export function blur(src, w, h, sigma) {
  if (sigma > 12) {
    let a = Float32Array.from(src);
    const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
    for (let pass = 0; pass < 3; pass++) a = boxV(boxH(a, w, h, r), w, h, r);
    return a;
  }
  const r = Math.max(1, Math.ceil(sigma * 3));
  const kernel = Array.from({ length: r * 2 + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sum = kernel.reduce((a, v) => a + v, 0);
  const k = kernel.map((v) => v / sum);
  const t = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let j = -r; j <= r; j++) v += k[j + r] * src[y * w + mirror(x + j, w)];
      t[y * w + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    const rows = k.map((_, j) => mirror(y + j - r, h) * w);
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let j = 0; j < k.length; j++) v += k[j] * t[rows[j] + x];
      out[y * w + x] = v;
    }
  }
  return out;
}

const mirror = (i, n) => (i < 0 ? Math.min(n - 1, -i) : i >= n ? Math.max(0, 2 * n - 2 - i) : i);

function boxH(a, w, h, r) {
  const out = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let j = -r; j <= r; j++) sum += a[y * w + mirror(j, w)];
    for (let x = 0; x < w; x++) {
      out[y * w + x] = sum / (2 * r + 1);
      sum += a[y * w + mirror(x + r + 1, w)] - a[y * w + mirror(x - r, w)];
    }
  }
  return out;
}

function boxV(a, w, h, r) {
  const out = new Float32Array(a.length);
  const sum = new Float32Array(w);
  for (let j = -r; j <= r; j++) for (let x = 0; x < w; x++) sum[x] += a[mirror(j, h) * w + x];
  for (let y = 0; y < h; y++) {
    const add = mirror(y + r + 1, h) * w;
    const sub = mirror(y - r, h) * w;
    for (let x = 0; x < w; x++) {
      out[y * w + x] = sum[x] / (2 * r + 1);
      sum[x] += a[add + x] - a[sub + x];
    }
  }
  return out;
}

/** Связные области маски. near — 4 или 8 соседей. label: 0 — вне маски, дальше номер области, с единицы. */
export function regions(mask, w, h, near = 8) {
  const label = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  const list = [null];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s]) continue;
    const id = list.length;
    const r = { id, area: 0, x0: w, y0: h, x1: 0, y1: 0, cx: 0, cy: 0 };
    let end = 1;
    queue[0] = s;
    label[s] = id;
    for (let n = 0; n < end; n++) {
      const i = queue[n];
      const x = i % w;
      const y = (i - x) / w;
      r.cx += x;
      r.cy += y;
      if (x < r.x0) r.x0 = x;
      if (x > r.x1) r.x1 = x;
      if (y < r.y0) r.y0 = y;
      if (y > r.y1) r.y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || (near === 4 && dx && dy)) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (mask[j] && !label[j]) {
            label[j] = id;
            queue[end++] = j;
          }
        }
      }
    }
    r.area = end;
    r.cx /= end;
    r.cy /= end;
    list.push(r);
  }
  return { label, list };
}

/** Расширяет (grow = true) или сужает маску квадратом со стороной 2r + 1. */
export function morph(mask, w, h, r, grow) {
  const want = grow ? 1 : 0;
  const pass = (src, step, count, line, lines) => {
    const out = new Uint8Array(src.length);
    for (let l = 0; l < lines; l++) {
      for (let i = 0; i < count; i++) {
        let v = 1 - want;
        for (let j = Math.max(0, i - r); j <= Math.min(count - 1, i + r); j++) if (src[l * line + j * step] === want) v = want;
        out[l * line + i * step] = v;
      }
    }
    return out;
  };
  return pass(pass(mask, 1, w, w, h), w, h, 1, w);
}

const low = (rgb, i) => Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
const high = (rgb, i) => Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);

/** Прозрачность предмета на белом или чёрном фоне. Мягкая серая тень под ним уходит вместе с фоном. */
export function alphaOf({ w, h, rgb }, { black = false, t = 236, shadow = true, smoke = false } = {}) {
  const n = w * h;
  const plain = new Uint8Array(n);
  for (let i = 0; i < n; i++) plain[i] = black ? +(high(rgb, i) < t) : +(low(rgb, i) > t && high(rgb, i) - low(rgb, i) < 14);
  const { label, list } = regions(plain, w, h, 4);
  const edge = new Uint8Array(list.length);
  for (let x = 0; x < w; x++) edge[label[x]] = edge[label[(h - 1) * w + x]] = 1;
  for (let y = 0; y < h; y++) edge[label[y * w]] = edge[label[y * w + w - 1]] = 1;
  edge[0] = 0;
  const back = new Uint8Array(n);
  for (let i = 0; i < n; i++) back[i] = edge[label[i]];

  if (!black && shadow) {
    // Тень светлая, серая, без деталей и продолжает фон. Ищем её только в нижней половине предмета.
    const gray = new Float32Array(n);
    for (let i = 0; i < n; i++) gray[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
    const g = blur(gray, w, h, 1.2);
    const soft = new Uint8Array(n);
    let top = h;
    let bottom = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!back[i]) {
          top = Math.min(top, y);
          bottom = y;
        }
        const lap = g[y * w + mirror(x - 1, w)] + g[y * w + mirror(x + 1, w)] + g[mirror(y - 1, h) * w + x] + g[mirror(y + 1, h) * w + x] - 4 * g[i];
        soft[i] = +(back[i] || (low(rgb, i) > 168 && high(rgb, i) - low(rgb, i) < 13 && Math.abs(lap) < 2.2));
      }
    }
    const from = Math.floor(top + (bottom - top) * 0.55) * w;
    const wide = regions(soft, w, h, 4);
    const joined = new Uint8Array(wide.list.length);
    for (let i = 0; i < n; i++) if (back[i]) joined[wide.label[i]] = 1;
    joined[0] = 0;
    for (let i = from; i < n; i++) if (joined[wide.label[i]]) back[i] = 1;
    // Дым над трубами такой же: серый, без деталей. Свой дым игра рисует сама.
    const roof = smoke ? Math.floor(top + (bottom - top) * 0.3) * w : 0;
    for (let i = 0; i < roof; i++) if (joined[wide.label[i]]) back[i] = 1;
  }

  const front = new Uint8Array(n);
  for (let i = 0; i < n; i++) front[i] = 1 - back[i];
  const open = morph(morph(front, w, h, 1, false), w, h, 1, true);
  const parts = regions(open, w, h, 8);
  const big = Math.max(0, ...parts.list.slice(1).map((r) => r.area));
  if (!big) throw new Error('На картинке не нашлось предмета');
  const keep = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (parts.label[i] && parts.list[parts.label[i]].area > big * 0.0006 + 30) keep[i] = 1;
  return blur(morph(keep, w, h, 1, false), w, h, 0.9);
}

/** Убирает фон внутри колец, рам и дужек. */
export function holes({ w, h, rgb }, alpha, { black = false, min = 120, white = 246, tint = 256 } = {}) {
  const n = w * h;
  const bare = new Uint8Array(n);
  for (let i = 0; i < n; i++) bare[i] = +(alpha[i] > 0.9 && (black ? high(rgb, i) < 20 : low(rgb, i) > white && high(rgb, i) - low(rgb, i) < tint));
  const { label, list } = regions(bare, w, h, 4);
  // Белое пламя в фонаре — не дыра: у него тёплый светлый ободок, а у просвета край тёмный.
  const ring = list.map(() => [0, 0]);
  for (let i = w; i < n - w; i++) {
    if (label[i]) continue;
    const warm = +(rgb[i * 3] > 200 && rgb[i * 3] - rgb[i * 3 + 2] > 20);
    for (const j of [i - 1, i + 1, i - w, i + w]) if (label[j]) ring[label[j]] = [ring[label[j]][0] + 1, ring[label[j]][1] + warm];
  }
  const hole = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (label[i] && list[label[i]].area > min && ring[label[i]][1] <= ring[label[i]][0] * 0.8) hole[i] = 1;
  return cutOut(alpha, hole, w, h, 2);
}

/**
 * Доедает белое и светло-серое у края предмета: остатки тени под колёсами и фона в узких просветах.
 * Идёт от прозрачного внутрь не глубже deep точек, поэтому блики внутри предмета не трогает.
 */
export function peel({ w, h, rgb }, alpha, deep = 14) {
  // У самого низа тень темнее: там предмет стоит на полу.
  let floor = 0;
  for (let i = 0; i < w * h; i++) if (alpha[i] >= 0.5) floor = Math.floor(i / w);
  const pale = (i) => (i > (floor - h * 0.016) * w ? low(rgb, i) > 78 && high(rgb, i) - low(rgb, i) < 30 : low(rgb, i) > 172 && high(rgb, i) - low(rgb, i) < 20);
  const gone = Uint8Array.from(alpha, (a) => +(a < 0.5));
  for (let step = 0; step < deep; step++) {
    const next = [];
    for (let i = 0; i < w * h; i++) {
      if (gone[i] || !pale(i)) continue;
      const x = i % w;
      if ((x > 0 && gone[i - 1]) || (x < w - 1 && gone[i + 1]) || (i >= w && gone[i - w]) || (i < w * (h - 1) && gone[i + w])) next.push(i);
    }
    if (!next.length) break;
    for (const i of next) gone[i] = 1;
  }
  const added = Uint8Array.from(gone, (g, i) => +(g && alpha[i] >= 0.5));
  return cutOut(alpha, added, w, h, 1);
}

/** Вычитает маску из прозрачности с мягким краем. grow — на сколько точек маску расширить. */
function cutOut(alpha, hole, w, h, grow) {
  const soft = blur(grow ? morph(hole, w, h, grow, true) : hole, w, h, 0.9);
  return alpha.map((a, i) => a * (1 - soft[i]));
}

/** Собирает RGBA. Цвет полупрозрачного края берём у ближайшей точки внутри, иначе остаётся кайма фона. */
export function compose({ w, h, rgb }, alpha) {
  const n = w * h;
  const from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (alpha[i] > 0.97) from[i] = i;
  const look = (i, x, y, dx, dy) => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
    const s = from[ny * w + nx];
    if (s < 0) return;
    const dist = (k) => (k < 0 ? Infinity : (x - (k % w)) ** 2 + (y - Math.floor(k / w)) ** 2);
    if (dist(s) < dist(from[i])) from[i] = s;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) look(y * w + x, x, y, dx, dy);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) look(y * w + x, x, y, dx, dy);
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const s = from[i] < 0 ? i : from[i];
    out[i * 4] = rgb[s * 3];
    out[i * 4 + 1] = rgb[s * 3 + 1];
    out[i * 4 + 2] = rgb[s * 3 + 2];
    out[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, alpha[i])) * 255);
  }
  return { w, h, rgba: out };
}

/** Рамка непрозрачной части с полями. */
function bounds({ w, h, rgba }, pad = 4) {
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] <= 8) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  const left = Math.max(0, x0 - pad);
  const top = Math.max(0, y0 - pad);
  return { left, top, width: Math.min(w, x1 + pad) - left, height: Math.min(h, y1 + pad) - top };
}

const png = (data, w, h, channels) => sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width: w, height: h, channels } });
const cropped = (pic, box) => png(pic.rgba, pic.w, pic.h, 4).extract(box).png().toBuffer();

/** Режет лист на предметы: слева направо, сверху вниз. Мелкие осколки уходят к ближайшему крупному. */
export function split(pic, names) {
  const { w, h, rgba } = pic;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = +(rgba[i * 4 + 3] > 40);
  // Осколки рядом с предметом считаем его частью. Если соседи стоят тесно и слиплись, ищем осколки ближе.
  let label, list, main;
  for (let r = 4; r >= 0; r--) {
    ({ label, list } = regions(r ? morph(solid, w, h, r, true) : solid, w, h, 8));
    main = list.slice(1).sort((a, b) => b.area - a.area).slice(0, names.length);
    if (main.length === names.length && main.at(-1).area >= main[0].area * 0.03) break;
  }
  if (main.length < names.length) throw new Error(`Предметов ${main.length}, а нужно ${names.length}: они слиплись или их не хватает`);
  if (main.at(-1).area < main[0].area * 0.03) throw new Error('Один из предметов слишком мелкий: похоже, часть слиплась');
  const rows = names.length > 4 ? 2 : 1;
  const row = (r) => (rows === 2 && r.cy > h / 2 ? 1 : 0);
  main.sort((a, b) => row(a) - row(b) || a.cx - b.cx);
  if (rows === 2 && main.filter((r) => !row(r)).length !== names.length / 2) throw new Error('Предметы стоят не сеткой 3×2');
  const owner = list.map((r) => {
    if (!r) return -1;
    if (main.includes(r)) return main.indexOf(r);
    let best = 0;
    main.forEach((m, i) => {
      if (Math.hypot(m.cx - r.cx, m.cy - r.cy) < Math.hypot(main[best].cx - r.cx, main[best].cy - r.cy)) best = i;
    });
    return best;
  });
  return names.map((name, k) => {
    const own = Uint8Array.from(rgba);
    for (let i = 0; i < w * h; i++) if (owner[label[i]] !== k) own[i * 4 + 3] = 0;
    return { name, pic: { w, h, rgba: own } };
  });
}

/** Окна дома: бледно-голубые плоские стёкла. Маска белая там, где стекло. */
export function windows({ w, h, rgba }) {
  const n = w * h;
  const cyan = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const [r, g, b, a] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], rgba[i * 4 + 3]];
    const max = Math.max(r, g, b);
    const range = max - Math.min(r, g, b);
    if (a <= 200 || max <= 165 || !range) continue;
    const hue = max === r ? (((g - b) / range + 6) % 6) * 60 : max === g ? ((b - r) / range + 2) * 60 : ((r - g) / range + 4) * 60;
    const sat = (range / max) * 255;
    cyan[i] = +(hue > 164 && hue < 208 && sat > 24 && sat < 125);
  }
  const clean = morph(morph(cyan, w, h, 2, false), w, h, 2, true);
  const { label, list } = regions(clean, w, h, 8);
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = list[label[i]];
    if (r && r.area > 350 && r.area / ((r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)) > 0.55) mask[i] = 1;
  }
  return Uint8Array.from(blur(morph(mask, w, h, 1, true), w, h, 0.8), (v) => Math.round(v * 255));
}

/**
 * Бункер с зелёным нутром. Возвращает три слоя: раму спереди (зелёное прозрачно), задний слой (нутро темнеет до железа)
 * и маску проёма. Всё, что в столбце выше зелёного, — задняя кромка: она должна быть за материалом, а не перед ним.
 */
export function cavity(pic, alpha) {
  const { w, h, rgb } = pic;
  const n = w * h;
  const green = new Uint8Array(n);
  // Внутри бывают тени, поэтому смотрим не на яркость, а на перевес зелёного.
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    green[i] = +(g > 34 && g > r * 1.28 && g > b * 1.28 && g - Math.max(r, b) > 12);
  }
  // Дно бункера почти чёрное, но всё равно с перевесом зелёного: добираем его от яркой заливки вниз.
  const dim = new Uint8Array(n);
  const soft = [0, 1, 2].map((c) => blur(Float32Array.from({ length: n }, (_, i) => rgb[i * 3 + c]), w, h, 1.5));
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [soft[0][i], soft[1][i], soft[2][i]];
    dim[i] = +(g > 10 && g > r * 1.12 && g > b * 1.2 && g - Math.max(r, b) > 3);
  }
  const weak = regions(morph(morph(dim, w, h, 2, false), w, h, 2, true), w, h, 4);
  const touched = new Uint8Array(weak.list.length);
  for (let i = 0; i < n; i++) if (green[i]) touched[weak.label[i]] = 1;
  for (let i = 0; i < n; i++) if (weak.label[i] > 0 && touched[weak.label[i]] && weak.list[weak.label[i]].area > n * 0.004) green[i] = 1;
  const { label, list } = regions(morph(morph(green, w, h, 1, false), w, h, 3, true), w, h, 4);
  const main = list.slice(1).sort((a, b) => b.area - a.area)[0];
  if (!main || main.area < n * 0.03) throw new Error('Внутри нет ровной зелёной заливки');
  const inner = new Uint8Array(n);
  for (let i = 0; i < n; i++) inner[i] = +(label[i] > 0 && list[label[i]].area > main.area * 0.02);
  // Тонкие заусенцы рамы, торчащие в проём, убираем.
  const smooth = morph(morph(inner, w, h, 7, true), w, h, 7, false);
  // Кромку проёма выравниваем: в JPEG граница зелёного дрожит.
  const even = blur(smooth, w, h, 3);
  for (let i = 0; i < n; i++) inner[i] = +(even[i] > 0.5);
  const mask = Uint8Array.from(inner);
  for (let x = main.x0; x <= main.x1; x++) {
    let y = 0;
    while (y < h && !inner[y * w + x]) y++;
    if (y < h * 0.45) for (; y >= 0; y--) mask[y * w + x] = 1;
  }
  // Зелёный отсвет на стенках гасим, а само нутро перекрашиваем в тёмное железо с теми же тенями.
  const clean = Uint8Array.from(rgb);
  const back = Uint8Array.from(rgb);
  const wide = morph(inner, w, h, 2, true);
  let top = 1;
  for (let i = 0; i < n; i++) if (inner[i]) top = Math.max(top, rgb[i * 3 + 1]);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    clean[i * 3 + 1] = back[i * 3 + 1] = Math.min(g, Math.max((r + b) / 2 + 6, Math.min(r, b)));
    if (!wide[i]) continue;
    [92, 66, 50].forEach((v, k) => (back[i * 3 + k] = Math.round(v * (g / top))));
  }
  return {
    front: { pic: { w, h, rgb: clean }, alpha: cutOut(alpha, mask, w, h, 1) },
    back: { pic: { w, h, rgb: back }, alpha },
    mask: Uint8Array.from(blur(mask, w, h, 0.8), (v, i) => Math.round(v * 255 * Math.min(1, alpha[i] + (mask[i] ? 1 : 0)))),
  };
}

/** Плитка без швов: выравниваем яркость и сводим противоположные края внахлёст. */
export function seamless({ w, h, rgb }, overlap = 0.12) {
  // Длинную сторону не обрезаем: чем больше плитка, тем реже виден повтор. Но не длиннее 3:2.
  const [sw, sh] = [Math.min(w, Math.round(h * 1.5)), Math.min(h, Math.round(w * 1.5))];
  const [ox, oy] = [(w - sw) >> 1, (h - sh) >> 1];
  let planes = [0, 1, 2].map((c) => {
    const p = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) p[y * sw + x] = rgb[((y + oy) * w + x + ox) * 3 + c];
    const light = blur(p, sw, sh, Math.min(sw, sh) / 13);
    const mean = light.reduce((a, v) => a + v, 0) / light.length;
    return p.map((v, i) => v - (light[i] - mean) * 0.8);
  });
  const lap = Math.round(Math.min(sw, sh) * overlap);
  const [tw, th] = [sw - lap, sh - lap];
  const weight = Array.from({ length: lap }, (_, i) => {
    const t = i / (lap - 1);
    return t * t * (3 - 2 * t);
  });
  planes = planes.map((p) => {
    const a = new Float32Array(sw * th);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < sw; x++) {
        const v = p[y * sw + x];
        a[y * sw + x] = y < lap ? v * weight[y] + p[(y + th) * sw + x] * (1 - weight[y]) : v;
      }
    }
    const b = new Float32Array(tw * th);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const v = a[y * sw + x];
        b[y * tw + x] = x < lap ? v * weight[x] + a[y * sw + x + tw] * (1 - weight[x]) : v;
      }
    }
    return b;
  });
  const out = new Uint8Array(tw * th * 3);
  for (let i = 0; i < tw * th; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.max(0, Math.min(255, Math.round(planes[c][i])));
  return { w: tw, h: th, rgb: out };
}

/**
 * Главная функция: файл → готовые PNG. Возвращает [{ name, data }], где name без расширения.
 * parts — имена предметов на листе, если его надо нарезать.
 */
export async function cut(file, type, name, parts = []) {
  if (type === 'full') return [{ name, data: await sharp(file).png().toBuffer() }];
  const pic = await read(file);
  if (type === 'texture') {
    const t = seamless(pic);
    return [{ name, data: await png(t.rgb, t.w, t.h, 3).png().toBuffer() }];
  }
  const black = type === 'black';
  const house = name.startsWith('b_');
  let alpha = alphaOf(pic, black ? { black, t: 26 } : { smoke: house });
  if (type === 'green') {
    alpha = holes(pic, alpha);
    const c = cavity(pic, alpha);
    const back = compose(c.back.pic, c.back.alpha);
    const box = bounds(back);
    return [
      { name, data: await cropped(compose(c.front.pic, c.front.alpha), box) },
      { name: `${name}.back`, data: await cropped(back, box) },
      { name: `${name}.hole`, data: await png(c.mask, pic.w, pic.h, 1).extract(box).png().toBuffer() },
    ];
  }
  if (type !== 'white' && !black) throw new Error(`Неизвестный тип «${type}»`);
  // У домов и людей белое внутри — краска и рубашки, а не дыры.
  // Просветы крыльца — чистый белый фон без оттенка, краска и рубашки до него не дотягивают.
  if (house) alpha = holes(pic, alpha, { min: 60, white: 247, tint: 7 });
  if (!house && !/^(foreman|guests)$/.test(name)) {
    // У машин и вышек просветы мелкие и с тенью: ищем их строже. У россыпи камней белые блики — часть камня.
    const machine = !parts.length && !black;
    alpha = holes(pic, alpha, machine ? { min: 16, white: 205, tint: 30 } : { black });
    if (machine) alpha = peel(pic, alpha);
  }
  const whole = compose(pic, alpha);
  if (parts.length) return Promise.all(split(whole, parts).map(async (p) => ({ name: p.name, data: await cropped(p.pic, bounds(p.pic)) })));
  const box = bounds(whole);
  const out = [{ name, data: await cropped(whole, box) }];
  if (house) out.push({ name: `${name}.win`, data: await png(windows(whole), pic.w, pic.h, 1).extract(box).png().toBuffer() });
  return out;
}

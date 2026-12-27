/** Пять участков мира: раскладки уровней 2, 3, 5, 6 и 8 из prototype.html. */

import { DIG_BOTTOM, DIRT, EMPTY, H, SAND, STONE, SandGrid, W, WALL } from './sand';

export type ShapeName = 'tumbler' | 'vase' | 'jar' | 'bowl';
export type Point = readonly [number, number];
type Profile = readonly (readonly [number, number])[];

export const MOULD_TOP = 188;
export const MOULD_H = 44;
/** С этой колонки и до правого края идёт шахта подъёмника. */
export const SHAFT_X = 170;
/** Люк под печью: такой же ширины ход есть в верхних строках следующего участка. */
export const HATCH_X0 = 81;
export const HATCH_X1 = 99;
const HATCH_DEPTH = 15;

/** Профили форм: [доля высоты, полуширина в клетках]. */
export const SHAPES: Record<ShapeName, Profile> = {
  tumbler: [[0, 16], [1, 13]],
  vase: [[0, 14], [0.16, 10], [0.6, 17], [1, 10]],
  jar: [[0, 13], [0.12, 13], [0.3, 17], [0.88, 17], [1, 14]],
  bowl: [[0, 19], [0.45, 17], [0.8, 11], [1, 9]],
};

export function halfWidth(shape: ShapeName, t: number): number {
  const p = SHAPES[shape];
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i][0]) {
      const a = p[i - 1];
      const b = p[i];
      return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
    }
  }
  return p[p.length - 1][1];
}

export interface Layout {
  /** Центр, цвет, форма. */
  moulds: readonly (readonly [number, number, ShapeName])[];
  /** Центр, верх, полуширина, цвет, запас песка относительно нужного. */
  pockets: readonly (readonly [number, number, number, number, number])[];
  /** Камни-эллипсы: центр и полуоси. */
  stones?: readonly (readonly [number, number, number, number])[];
  /** Запас лопаты относительно длины решения. */
  shovel: number;
  /** Решение: линии копания. По нему считается запас лопаты. */
  solution: readonly (readonly Point[])[];
}

export const LAYOUTS: readonly Layout[] = [
  {
    moulds: [[45, 0, 'vase'], [135, 1, 'jar']],
    pockets: [[58, 24, 16, 0, 1.35], [122, 24, 16, 1, 1.35]],
    shovel: 2.2,
    solution: [[[58, 60], [45, 186]], [[122, 60], [135, 186]]],
  },
  {
    moulds: [[90, 2, 'bowl']],
    pockets: [[90, 24, 16, 2, 1.35]],
    stones: [[90, 112, 32, 17]],
    shovel: 1.8,
    solution: [[[90, 58], [130, 106], [130, 132], [94, 186]]],
  },
  {
    moulds: [[45, 1, 'jar'], [137, 0, 'tumbler']],
    pockets: [[75, 22, 16, 0, 1.35], [60, 88, 14, 1, 1.35]],
    shovel: 1.5,
    solution: [[[75, 58], [105, 94], [137, 186]], [[60, 130], [45, 186]]],
  },
  {
    moulds: [[47, 2, 'vase'], [133, 2, 'vase']],
    pockets: [[90, 22, 24, 2, 1.45]],
    shovel: 1.35,
    solution: [[[90, 82], [90, 110], [47, 186]], [[90, 110], [133, 186]]],
  },
  {
    moulds: [[35, 1, 'tumbler'], [90, 0, 'vase'], [146, 2, 'bowl']],
    pockets: [[46, 20, 16, 0, 1.3], [40, 90, 13, 1, 1.3], [146, 22, 15, 2, 1.3]],
    stones: [[146, 116, 19, 15]],
    shovel: 1.4,
    solution: [
      [[46, 56], [78, 94], [90, 186]],
      [[40, 132], [35, 186]],
      [[146, 62], [119, 96], [119, 140], [142, 186]],
    ],
  },
];

export const SECTIONS = LAYOUTS.length;

export interface Mould {
  cx: number;
  color: number;
  shape: ShapeName;
  /** Клетки полости сверху вниз. */
  cells: number[];
  walls: number[];
  /** Сколько песка нужно и на какой строке линия наполнения. */
  need: number;
  line: number;
  good: number;
  bad: number;
  full: boolean;
}

export interface Pocket {
  cx: number;
  color: number;
  /** Строка, на которой висит значок цвета. */
  badge: number;
}

export interface Built {
  g: Uint8Array;
  moulds: Mould[];
  pockets: Pocket[];
  /** Запас лопаты в клетках. */
  shovel: number;
  /** Левый край пещеры с печью. Правый всегда выходит к шахте. */
  caveLeft: number;
}

// Синус в разных браузерах может отличаться в последнем знаке, округление это убирает.
const wave = (v: number): number => Math.round(v * 64) / 64;

/** Линия поверхности дюны. Та же формула — в шейдере. */
export const surface = (x: number): number => wave(13 + 4 * Math.sin(x * 0.035 + 0.6) + 2 * Math.sin(x * 0.09));

function seeded(a: number): () => number {
  return () => (a = (Math.imul(a ^ (a >>> 15), 2246822519) + 0x9e3779b9) | 0, ((a ^ (a >>> 13)) >>> 0) / 4294967296);
}

export function buildSection(index: number): Built {
  const L = LAYOUTS[index];
  const g = new Uint8Array(W * H);
  const rnd = seeded(index * 77 + 5);

  const caveLeft = Math.min(...L.moulds.map(([cx, , s]) => cx - Math.max(...SHAPES[s].map((p) => p[1])))) - 8;

  for (let x = 0; x < W; x++) {
    const top = index === 0 ? surface(x) : 0;
    // Пласт вокруг печи: неровный сверху и заходит в следующий участок неровным низом.
    const rockTop = wave(180 + 2.5 * Math.sin(x * 0.13 + index * 2.1) + 1.4 * Math.sin(x * 0.31 + index));
    const rockTail = index === 0 ? -1 : wave(5 + 2.5 * Math.sin(x * 0.09 + index * 1.7) + 1.5 * Math.sin(x * 0.23));
    // Потолок пещеры волнистый, но только вверх: ниже DIG_BOTTOM грунт уже не вынуть.
    const ceiling = wave(181 + 1.8 * Math.sin(x * 0.08 + index * 1.3) + 1.1 * Math.sin(x * 0.19 + index));
    const inLeft = x + 0.5 - caveLeft;
    for (let y = 0; y < H; y++) {
      let c = y < top ? EMPTY : DIRT;
      if (y < rockTail || (y >= rockTop && x < caveLeft - 3) || y >= DIG_BOTTOM) c = STONE;
      if (y >= DIG_BOTTOM && y < 238) {
        // Пещера: стена слева чуть волнистая, верхний угол скруглён.
        const wall = inLeft - wave(1.5 * Math.sin(y * 0.21 + index));
        const corner = y - DIG_BOTTOM < 8 ? 8 - Math.sqrt(64 - (8 - (y - DIG_BOTTOM + 0.5)) ** 2) : 0;
        if (wall > corner) c = EMPTY;
      } else if (y >= ceiling && y < DIG_BOTTOM && inLeft > 10) c = EMPTY;
      if (x >= HATCH_X0 && x < HATCH_X1) {
        if (y >= 237 && index < SECTIONS - 1) c = EMPTY;
        const r = (HATCH_X1 - HATCH_X0) / 2;
        const dx = x + 0.5 - (HATCH_X0 + HATCH_X1) / 2;
        if (index > 0 && y < HATCH_DEPTH - r + Math.sqrt(r * r - dx * dx)) c = EMPTY;
      }
      if (x >= SHAFT_X && y >= top) c = WALL;
      g[y * W + x] = c;
    }
  }

  for (const [cx, cy, rx, ry] of L.stones ?? []) {
    for (let y = 0; y < DIG_BOTTOM; y++) {
      for (let x = 0; x < SHAFT_X; x++) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) g[y * W + x] = STONE;
      }
    }
  }

  const moulds = L.moulds.map(([cx, color, shape]): Mould => {
    const cells: number[] = [];
    const walls: number[] = [];
    for (let r = 0; r < MOULD_H + 2; r++) {
      const hw = halfWidth(shape, Math.min(1, r / (MOULD_H - 1)));
      for (let x = 0; x < W; x++) {
        const d = Math.abs(x + 0.5 - cx);
        const k = (MOULD_TOP + r) * W + x;
        if (r < MOULD_H && d < hw) cells.push(k);
        else if (d < hw + 2) {
          g[k] = WALL;
          walls.push(k);
        }
      }
    }
    const need = Math.floor(cells.length * 0.8);
    const line = Math.floor(cells[cells.length - need] / W);
    return { cx, color, shape, cells, walls, need, line, good: 0, bad: 0, full: false };
  });

  const pockets = L.pockets.map(([cx, y0, R, color, k]): Pocket => {
    const need = moulds.reduce((a, m) => a + (m.color === color ? m.need : 0), 0) * k;
    const h = Math.max(8, Math.round((need - R * R) / (2 * R)));
    for (let y = 0; y < h + R; y++) {
      // Верх кармана скруглён, дно — воронка под 45°: с ней песок вытекает целиком.
      const lim = y < 5 ? R - (5 - y) * 0.9 : y < h ? R : R - (y - h);
      for (let x = 0; x < W; x++) {
        if (Math.abs(x + 0.5 - cx) < lim) g[(y0 + y) * W + x] = SAND * (color + 1) + ((rnd() * 16) | 0);
      }
    }
    return { cx, color, badge: Math.round(y0 + h * 0.55 - 6) };
  });

  let cost = 0;
  const trial = new SandGrid(g.slice());
  for (const line of L.solution) {
    for (let j = 1; j < line.length; j++) cost += trial.carve(...line[j - 1], ...line[j], 1e9);
  }
  return { g, moulds, pockets, shovel: Math.round(cost * L.shovel), caveLeft };
}

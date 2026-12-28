import { CAVE, ROWS, SIZE, type Plan, type Point } from '../src/core/mine';
import { DIRT, EMPTY, LOOSE, SandGrid, W } from '../src/core/sand';
import type { World } from '../src/core/world';

/** Ведёт «палец» по линиям на текущем участке: 90 клеток в секунду, 60 касаний в секунду. */
export function drag(world: World, lines: readonly (readonly Point[])[], shift: () => [number, number] = () => [0, 0]): void {
  const i = world.current;
  const section = world.here;
  for (const line of lines) {
    const pts = line.map(([x, y]) => {
      const [dx, dy] = shift();
      return [x + dx, y + dy + i * ROWS];
    });
    let [px, py] = pts[0];
    for (const [x, y] of pts.slice(1)) {
      const n = Math.max(1, Math.round(Math.hypot(x - px, y - py) / 1.5));
      const [sx, sy] = [px, py];
      for (let j = 1; j <= n && section.phase === 'play'; j++) {
        const [nx, ny] = [sx + ((x - sx) * j) / n, sy + ((y - sy) * j) / n];
        world.dig(px, py, nx, ny);
        [px, py] = [nx, ny];
        for (let t = 0; t < 4 && section.phase === 'play'; t++) world.tick();
      }
    }
  }
}

/** Крутит мир, пока условие не выполнится. */
export function runUntil(world: World, done: () => boolean, maxSteps = 240 * 60): boolean {
  for (let i = 0; i < maxSteps; i++) {
    if (done()) return true;
    world.tick();
  }
  return done();
}

/** Проходит текущий участок по решению из его файла. */
export function pass(w: World, shift?: () => [number, number]): boolean {
  const s = w.here;
  w.setAwake(s.index, s.index);
  drag(w, s.plan.solution, shift);
  return runUntil(w, () => s.phase !== 'play') && s.phase === 'melt' && runUntil(w, () => s.won);
}

/** Простой участок для тестов: уголь слева, песок справа, прямые ходы. */
export const EASY: Plan = {
  hoppers: [{ cx: 57, takes: 'coal' }, { cx: 113, takes: 'quartz' }],
  deposits: [{ of: 'coal', cx: 50, cy: 48, rx: 28, ry: 18 }, { of: 'quartz', cx: 122, cy: 82, rx: 29, ry: 17 }],
  boulders: [],
  pick: 3600,
  solution: [[[50, 64], [57, 190]], [[122, 98], [113, 190]]],
  seed: 3,
};
/** Мир из одинаковых простых участков. */
export const easy = (n: number) => (i: number): Plan | null => (i < n ? { ...EASY, seed: EASY.seed + i } : null);

export const loose = (g: Uint8Array): number => g.reduce((a, c) => a + (c >= LOOSE ? 1 : 0), 0);

/** Сплошная порода с карманом-воронкой: верх 20, полуширина r. */
export function pocketGrid(cx: number, r: number): SandGrid {
  const g = new Uint8Array(W * ROWS).fill(DIRT);
  for (let y = 0; y < 40 + r; y++) {
    const lim = y < 40 ? r : r - (y - 40);
    for (let x = 0; x < W; x++) if (Math.abs(x + 0.5 - cx) < lim) g[(20 + y) * W + x] = LOOSE + ((x * 7 + y * 3) % 32);
  }
  return new SandGrid(g, SIZE);
}

/** Вместо пещеры — пустота: всё, что вытекло, сгорает. */
export function openCave(s: SandGrid): void {
  s.g.fill(EMPTY, (CAVE - 1) * W);
}

/** Полный обход всего поля: с ним сверяем быстрый обход по блокам. */
export function naiveTick(g: Uint8Array, step: number): void {
  const odd = step & 1;
  const st = Math.imul(step + 1, 83492791);
  for (let y = ROWS - 2; y >= 0; y--) {
    for (let k = 0; k < W; k++) {
      const x = odd ? k : W - 1 - k;
      const i = y * W + x;
      const c = g[i];
      if (c < LOOSE) continue;
      if (y >= SIZE.sink) {
        g[i] = EMPTY;
        continue;
      }
      if (!g[i + W]) {
        g[i + W] = c;
        g[i] = EMPTY;
        continue;
      }
      const h = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ st) >>> 7) & 1 ? 1 : -1;
      for (const d of [h, -h]) {
        const nx = x + d;
        if (nx < 0 || nx >= W || g[i + W + d] || g[i + d]) continue;
        g[i + W + d] = c;
        g[i] = EMPTY;
        break;
      }
    }
  }
}

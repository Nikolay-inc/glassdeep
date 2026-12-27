import { LAYOUTS } from '../src/core/layouts';
import { DIRT, EMPTY, H, SAND, SandGrid, W } from '../src/core/sand';
import type { World } from '../src/core/world';

/** Ведёт «палец» по решению текущего участка: 90 клеток в секунду, 60 касаний в секунду. */
export function digSolution(world: World, shift: (n: number) => [number, number] = () => [0, 0]): void {
  const i = world.current;
  const section = world.sections[i];
  let k = 0;
  for (const line of LAYOUTS[i].solution) {
    const pts = line.map(([x, y]) => {
      const [dx, dy] = shift(k++);
      return [x + dx, y + dy + i * H];
    });
    let [px, py] = pts[0];
    for (const [x, y] of pts.slice(1)) {
      const n = Math.max(1, Math.round(Math.hypot(x - px, y - py) / 1.5));
      const [sx, sy] = [px, py];
      for (let j = 1; j <= n; j++) {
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

export const grains = (g: Uint8Array): number => g.reduce((a, c) => a + (c >= SAND ? 1 : 0), 0);

/** Пустой грунт с карманом-воронкой: верх 20, полуширина r. */
export function pocketGrid(cx: number, r: number): SandGrid {
  const g = new Uint8Array(W * H).fill(DIRT);
  for (let y = 0; y < 40 + r; y++) {
    const lim = y < 40 ? r : r - (y - 40);
    for (let x = 0; x < W; x++) if (Math.abs(x + 0.5 - cx) < lim) g[(20 + y) * W + x] = SAND + ((x * 7 + y * 3) % 16);
  }
  return new SandGrid(g);
}

/** Полный обход всего поля, как в prototype.html: с ним сверяем обход по блокам. */
export function naiveTick(g: Uint8Array, step: number): void {
  const odd = step & 1;
  const st = Math.imul(step + 1, 83492791);
  for (let y = H - 2; y >= 0; y--) {
    for (let k = 0; k < W; k++) {
      const x = odd ? k : W - 1 - k;
      const i = y * W + x;
      const c = g[i];
      if (c < SAND) continue;
      if (y >= 237) {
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

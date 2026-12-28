import { describe, expect, it } from 'vitest';
import { materialOf } from '../src/core/materials';
import { CAVE, LAB_PLAN, MineSection, ROWS, SIZE, SPARE, build, depositRows, linesOf } from '../src/core/mine';
import { EMPTY, SandGrid, W } from '../src/core/sand';

const grains = (g: Uint8Array, m: number): number => g.reduce((n, c) => n + (materialOf(c) === m ? 1 : 0), 0);

describe('участок шахты', () => {
  it('материала в залежах в полтора раза больше нужного', () => {
    const { g, hoppers } = build(LAB_PLAN);
    for (const [m, name] of [[0, 'coal'], [1, 'quartz'], [2, 'iron']] as const) {
      const need = hoppers.filter((h) => h.takes === name).reduce((n, h) => n + h.need, 0);
      expect(grains(g, m) / need, name).toBeGreaterThan(SPARE - 0.03);
      expect(grains(g, m) / need, name).toBeLessThan(SPARE + 0.06);
    }
  });

  it('дно залежи не положе 45° и сама залежь не симметрична', () => {
    LAB_PLAN.deposits.forEach((d, i) => {
      const rows = depositRows(d, 1, LAB_PLAN.seed * 31 + i);
      rows.slice(1).forEach(([, l, r], n) => {
        expect(l).toBeGreaterThanOrEqual(rows[n][1] - 1);
        expect(r).toBeLessThanOrEqual(rows[n][2] + 1);
      });
      const skew = rows.map(([, l, r]) => (l + r) / 2);
      expect(Math.max(...skew) - Math.min(...skew)).toBeGreaterThan(3);
    });
  });

  it('залежь высыпается целиком через ход под дном', () => {
    LAB_PLAN.deposits.forEach((d, i) => {
      const g = new Uint8Array(W * ROWS).fill(2);
      const rows = depositRows(d, 1, LAB_PLAN.seed * 31 + i);
      for (const [y, l, r] of rows) for (let x = l; x < r; x++) g[y * W + x] = 40;
      const grid = new SandGrid(g, SIZE);
      const [y, l, r] = rows[0];
      grid.carve((l + r) / 2, y - 1, (l + r) / 2, CAVE - 1, 1e9);
      for (let k = 0; k < W; k++) for (let row = CAVE; row < ROWS; row++) g[row * W + k] = EMPTY;
      for (let n = 0; n < 9000; n++) grid.tick();
      expect(grains(g, 0), d.of).toBe(0);
    });
  });

  it('по решению наполняются все бункеры, плавка опустошает их', () => {
    const s = new MineSection(LAB_PLAN);
    for (const line of linesOf(LAB_PLAN.solution)) for (let j = 1; j < line.length; j++) s.dig(...line[j - 1], ...line[j]);
    let steps = 0;
    while (s.phase === 'play' && steps++ < 240 * 40) s.tick();
    expect(s.phase, JSON.stringify(s.hoppers.map((h) => [h.takes, h.good, h.bad, h.need]))).toBe('melt');
    expect(s.hoppers.every((h) => h.bad <= h.need * 0.05)).toBe(true);
    while (s.phase === 'melt') s.tick();
    for (const h of s.hoppers) expect(h.cells.filter((k) => s.grid.g[k]).length / h.need, h.takes).toBeLessThan(0.05);
  });

  it('одинаковый ввод даёт одинаковый участок', () => {
    const run = (): string => {
      const s = new MineSection(LAB_PLAN);
      s.dig(46, 56, 20, 104);
      for (let n = 0; n < 900; n++) s.tick();
      return Buffer.from(s.grid.g).toString('base64');
    };
    expect(run()).toBe(run());
  });
});

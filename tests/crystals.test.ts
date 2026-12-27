import { describe, expect, it } from 'vitest';
import { LAYOUTS, SHAFT_X, buildSection } from '../src/core/layouts';
import { SandGrid } from '../src/core/sand';
import { CRYSTALS, footprint, isRock } from '../src/view/crystals';

describe('кристаллы', () => {
  it.each(CRYSTALS.map((c) => [`${c.section}: ${c.x}, ${c.y}`, c] as const))('стоит в породе и не на пути песка — %s', (_, c) => {
    const { g } = buildSection(c.section);
    expect(footprint(c).every((k) => isRock(g[k]))).toBe(true);
    expect(c.x + c.h * 0.3).toBeLessThan(SHAFT_X);
    // Решение, прорытое неровной рукой: кристалл остаётся на месте.
    for (const shift of [-5, 0, 5]) {
      const grid = new SandGrid(g.slice());
      for (const line of LAYOUTS[c.section].solution) {
        for (let j = 1; j < line.length; j++) {
          grid.carve(line[j - 1][0] + shift, line[j - 1][1], line[j][0] + shift, line[j][1], 1e9);
        }
      }
      expect(footprint(c).every((k) => isRock(grid.g[k])), `сдвиг ${shift}`).toBe(true);
    }
  });
});

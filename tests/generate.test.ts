import { describe, expect, it } from 'vitest';
import { attempt, faults, inspect } from '../src/core/bots';
import { pickFor, sketch, type Recipe } from '../src/core/generate';
import { linesOf, type Plan } from '../src/core/mine';
import { problems } from '../src/core/sections';

const find = (r: Recipe, from = 1): Plan => {
  for (let seed = from; seed < from + 600; seed++) {
    const p = sketch(r, seed);
    if (p && attempt(p, 'plan').clean) return p;
  }
  throw new Error('Генератор ничего не нашёл');
};

const RECIPES: [string, Recipe][] = [
  ['валуны', { takes: ['quartz'], boulders: 2, effort: 0.65 }],
  ['люк', { takes: ['quartz', 'quartz'], boulders: 1, gates: 1, effort: 0.65 }],
  ['динамит', { takes: ['iron', 'quartz'], boulders: 0, charges: 1, effort: 0.65 }],
  ['разделитель', { takes: ['iron', 'iron'], boulders: 0, one: 'split', effort: 0.6 }],
  ['пласт', { takes: ['copper'], boulders: 0, band: { decoys: 1 }, effort: 0.6 }],
  ['сталь', { takes: ['steel'], boulders: 0, effort: 0.6 }],
];

describe('генератор участков', () => {
  it.each(RECIPES)('%s: участок верный и проходится чисто', (_, r) => {
    const p = find(r);
    expect(problems({ ...p, pick: pickFor(1, 1) })).toEqual([]);
    expect(p.hoppers.map((h) => h.takes).sort()).toEqual(['coal', ...r.takes].sort());
    // Ходы не положе 45°, иначе материал застрянет.
    for (const line of linesOf(p.solution)) line.slice(1).forEach(([x, y], i) => expect(Math.abs(x - line[i][0])).toBeLessThanOrEqual(y - line[i][1]));
  });

  it('одно зерно — один участок', () => {
    const [, r] = RECIPES[1];
    const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
    expect(seeds.map((s) => JSON.stringify(sketch(r, s)))).toEqual(seeds.map((s) => JSON.stringify(sketch(r, s))));
  });

  it('боты отличают участок, где копать можно не думая', () => {
    const p = find(RECIPES[0][1]);
    const easy: Plan = {
      ...p,
      hoppers: [{ cx: 57, takes: 'coal' }, { cx: 113, takes: 'quartz' }],
      deposits: [{ of: 'coal', cx: 50, cy: 90, rx: 28, ry: 18 }, { of: 'quartz', cx: 120, cy: 90, rx: 28, ry: 18 }],
      boulders: [],
      solution: [[[50, 106], [57, 190]], [[120, 106], [113, 190]]],
      pick: 4000,
    };
    const r = inspect(easy, 6);
    expect(r.clean).toBe(true);
    expect(r.direct).toBe(1);
    expect(faults(r, 0)).toEqual([]);
    expect(faults(r, 20).join()).toContain('прямой');
  });
});

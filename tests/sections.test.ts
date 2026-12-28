import { describe, expect, it } from 'vitest';
import { build } from '../src/core/mine';
import { LOOSE } from '../src/core/sand';
import { PLANS, problems } from '../src/core/sections';

describe('участки из файлов', () => {
  it('зоны целые, и в каждом файле всё на месте', () => {
    expect(PLANS.length % 18).toBe(0);
    PLANS.forEach((p, i) => expect(problems(p), `участок ${i + 1}`).toEqual([]));
  });

  it('проверка ловит ошибки в файле', () => {
    const p = PLANS[1];
    expect(problems({ ...p, hoppers: p.hoppers.filter((h) => h.takes !== 'coal') })).toContain('нет топки: без угля печь не разгорится');
    expect(problems({ ...p, deposits: p.deposits.slice(0, 1) }).length).toBeGreaterThan(0);
  });

  it('валуны не съедают залежи', () => {
    PLANS.forEach((p, i) => {
      const count = (q: typeof p): number => build(q).g.reduce((n, c) => n + (c >= LOOSE ? 1 : 0), 0);
      expect(count(p) / count({ ...p, boulders: [] }), `участок ${i + 1}`).toBeGreaterThan(0.97);
    });
  });
});

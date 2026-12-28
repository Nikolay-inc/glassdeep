import { describe, expect, it } from 'vitest';
import { build } from '../src/core/mine';
import { LOOSE } from '../src/core/sand';
import { PLANS, problems } from '../src/core/sections';
import { World } from '../src/core/world';
import { pass } from './helpers';

const only = (i: number): World => new World((k) => (k ? null : PLANS[i]));

describe('участки из файлов', () => {
  it('их не меньше десяти, и в каждом файле всё на месте', () => {
    expect(PLANS.length).toBeGreaterThanOrEqual(10);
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

  it.each(PLANS.map((_, i) => i + 1))('участок %i проходится по решению без обвала и дочиста', (n) => {
    const w = only(n - 1);
    expect(pass(w)).toBe(true);
    const s = w.here;
    expect(s.gains().every((g) => g.n === 4)).toBe(true);
    expect(s.pickLeft).toBeGreaterThan(0.2);
  });

  it.each(PLANS.map((_, i) => i + 1))('участок %i прощает неточную руку', (n) => {
    // Свой генератор: Math.random дал бы каждый раз другой результат.
    let seed = n * 7919;
    const rnd = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
    const tries = 20;
    let ok = 0;
    for (let k = 0; k < tries; k++) if (pass(only(n - 1), () => [rnd() * 8 - 4, rnd() * 8 - 4])) ok++;
    expect(ok / tries).toBeGreaterThanOrEqual(0.8);
  });
});

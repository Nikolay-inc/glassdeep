import { describe, expect, it } from 'vitest';
import { PLANS } from '../src/core/sections';
import { World } from '../src/core/world';
import { pass } from './helpers';

const only = (i: number): World => new World((k) => (k ? null : PLANS[i]));

/** Проверка участков from–to. На каждую зону свой файл с тестом: так они идут параллельно. */
export function zone(from: number, to: number): void {
  const list = PLANS.map((_, i) => i + 1).filter((n) => n >= from && n <= to);
  describe.runIf(list.length).each(list)('участок %i', (n) => {
    it('проходится по решению без обвала и дочиста', () => {
      const w = only(n - 1);
      expect(pass(w)).toBe(true);
      const s = w.here;
      expect(s.gains().every((g) => g.n === 4)).toBe(true);
      expect(s.pickLeft).toBeGreaterThan(0.2);
    });

    it('прощает неточную руку', () => {
      // Свой генератор: Math.random дал бы каждый раз другой результат.
      let seed = n * 7919;
      const rnd = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
      const tries = 20;
      let ok = 0;
      for (let k = 0; k < tries; k++) if (pass(only(n - 1), () => [rnd() * 8 - 4, rnd() * 8 - 4])) ok++;
      expect(ok / tries).toBeGreaterThanOrEqual(0.8);
    });
  });
}

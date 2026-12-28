import { describe, expect, it } from 'vitest';
import { play } from '../src/core/bots';
import { nextStep } from '../src/core/hints';
import { STEPS_PER_SECOND } from '../src/core/sand';
import { PLANS } from '../src/core/sections';
import { World } from '../src/core/world';

describe('подсказки', () => {
  it('ни одно устройство в решениях не нажимают дважды', () => {
    PLANS.forEach((p, i) => {
      const taps = p.solution.flatMap((s) => ('tap' in s ? [s.tap] : []));
      expect(new Set(taps).size, `участок ${i + 1}`).toBe(taps.length);
    });
  });

  it('кто только слушает подсказки, проходит каждый участок', () => {
    const failed: number[] = [];
    PLANS.forEach((plan, n) => {
      const w = new World((i) => (i ? null : plan));
      const s = w.here;
      const wait = (steps: number, still = 0): void => {
        let calm = 0;
        for (let k = 0; k < steps && s.phase === 'play' && (!still || calm < still); k++) {
          w.tick();
          calm = s.grid.moved < 2 ? calm + 1 : 0;
        }
      };
      for (let k = 0; k < 20 && s.phase === 'play'; k++) {
        const next = nextStep(s);
        if (!next) break;
        // Новичок смотрит на подсказку четыре секунды, а перед тапом ждёт, пока всё уляжется.
        if (k) wait(STEPS_PER_SECOND * 4);
        if ('tap' in next.step) wait(STEPS_PER_SECOND * 40, 120);
        play(w, [next.step]);
      }
      wait(STEPS_PER_SECOND * 25);
      if (s.phase !== 'melt') failed.push(n + 1);
    });
    expect(failed).toEqual([]);
  });
});

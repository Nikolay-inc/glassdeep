import { describe, expect, it } from 'vitest';
import type { Plan } from '../src/core/mine';
import { planAt } from '../src/core/sections';
import { World, replay, type Op } from '../src/core/world';

interface Run {
  /** С какого участка начата запись, считая с единицы. */
  from: number;
  /** Сколько участков было тогда в игре: от этого зависит, куда мир спустится после последнего. */
  plans: number;
  ops: Op[];
  steps: number;
  hash: string;
}

// Записи сделаны в браузере настоящими касаниями (?rec=1). hash — отпечаток мира в браузере:
// совпал, значит, в Node и в браузере мир один и тот же до куска.
const runs = Object.entries(import.meta.glob<Run>('./fixtures/*.json', { eager: true, import: 'default' }));

describe.runIf(runs.length).each(runs)('записанное прохождение %s', (_, run) => {
  const plans = (i: number): Plan | null => (i < run.plans ? planAt(i) : null);
  const start = (): World => World.at(run.from - 1, plans);

  it('проходит зону без обвала и совпадает с браузером', () => {
    const w = replay(run.ops, run.steps, start());
    expect(run.ops.some((o) => o[1] === 'fall')).toBe(false);
    for (let i = 0; i < run.from + 17; i++) expect(w.section(i)!.won, `участок ${i + 1}`).toBe(true);
    expect(w.metres).toBe((run.from + 17) * 25);
    expect(w.hash()).toBe(run.hash);
  });

  it('с перезагрузкой посередине приходит туда же', () => {
    const half = Math.floor(run.steps / 2);
    const before = replay(run.ops.filter((o) => o[0] <= half), half, start());
    const after = World.load(JSON.parse(JSON.stringify(before.save())), plans);
    expect(replay(run.ops.filter((o) => o[0] > half), run.steps, after).hash()).toBe(run.hash);
  });
});

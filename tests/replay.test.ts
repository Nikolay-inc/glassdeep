import { describe, expect, it } from 'vitest';
import { World, replay, type Op } from '../src/core/world';

interface Run {
  ops: Op[];
  steps: number;
  hash: string;
}

// Записи сделаны в браузере настоящими касаниями (?rec=1). hash — отпечаток мира в браузере:
// совпал, значит, в Node и в браузере мир один и тот же до куска.
const runs = Object.entries(import.meta.glob<Run>('./fixtures/run-*.json', { eager: true, import: 'default' }));

describe.runIf(runs.length).each(runs)('записанное прохождение %s', (_, run) => {
  it('проходит десять участков без обвала и совпадает с браузером', () => {
    const w = replay(run.ops, run.steps);
    expect(run.ops.some((o) => o[1] === 'fall')).toBe(false);
    for (let i = 0; i < 10; i++) expect(w.section(i)!.won, `участок ${i + 1}`).toBe(true);
    expect(w.metres).toBe(250);
    expect(w.hash()).toBe(run.hash);
  });

  it('с перезагрузкой посередине приходит туда же', () => {
    const half = Math.floor(run.steps / 2);
    const before = replay(run.ops.filter((o) => o[0] <= half), half);
    const after = World.load(JSON.parse(JSON.stringify(before.save())));
    expect(replay(run.ops.filter((o) => o[0] > half), run.steps, after).hash()).toBe(run.hash);
  });
});

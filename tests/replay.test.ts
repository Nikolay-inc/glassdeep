import { describe, expect, it } from 'vitest';
import big from './fixtures/run-430x932.json';
import small from './fixtures/run-375x667.json';
import { World, replay, type Op } from '../src/core/world';

// Записи сделаны в браузере настоящими касаниями (?rec=1). hash — отпечаток мира в браузере:
// совпал, значит, в Node и в браузере мир один и тот же до песчинки.
describe.each([
  ['430×932', big],
  ['375×667', small],
])('записанное прохождение %s', (_, run) => {
  const ops = run.ops as Op[];

  it('проходит все 5 участков без прилива и совпадает с браузером', () => {
    const w = replay(ops, run.steps);
    expect(w.sections.map((s) => s.won)).toEqual([true, true, true, true, true]);
    expect(w.sections.every((s) => s.shovelLeft > 0)).toBe(true);
    expect(w.depthMetres).toBe(120);
    expect(w.hash()).toBe(run.hash);
  });

  it('с перезагрузкой посередине приходит туда же', () => {
    const half = Math.floor(run.steps / 2);
    const before = replay(ops.filter((o) => o[0] <= half), half);
    const after = World.load(JSON.parse(JSON.stringify(before.save())));
    expect(replay(ops.filter((o) => o[0] > half), run.steps, after).hash()).toBe(run.hash);
  });
});

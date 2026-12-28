import { describe, expect, it } from 'vitest';
import { CAVE, LAB_PLAN, SIZE, build, linesOf } from '../src/core/mine';
import { DIRT, LOOSE, STONE, SandGrid, W } from '../src/core/sand';
import { PLANS } from '../src/core/sections';
import { loose, naiveTick, openCave, pocketGrid } from './helpers';

const settle = (s: SandGrid, max = 240 * 40): void => {
  let still = 0;
  for (let i = 0; i < max && still < 5; i++) {
    s.tick();
    still = s.moved ? 0 : still + 1;
  }
};

describe('физика сыпучего', () => {
  it.each([LAB_PLAN, PLANS[3], PLANS[8]].map((p) => [p.seed, p] as const))('обход по блокам совпадает с обходом всего поля, участок %i', (_, plan) => {
    const s = new SandGrid(build(plan).g, SIZE);
    const g = s.g.slice();
    const naive = new SandGrid(g, SIZE);
    for (const line of linesOf(plan.solution)) {
      for (let j = 1; j < line.length; j++) {
        s.carve(...line[j - 1], ...line[j], 1e9);
        naive.carve(...line[j - 1], ...line[j], 1e9);
        for (let k = 0; k < 200; k++) {
          naiveTick(g, s.step);
          s.tick();
        }
        expect(Buffer.compare(s.g, g)).toBe(0);
      }
    }
  });

  it('куски не пропадают и не появляются, пока не дошли до печи', () => {
    const s = pocketGrid(90, 16);
    const before = loose(s.g);
    s.carve(90, 70, 120, 150, 1e9);
    settle(s);
    expect(loose(s.g)).toBe(before);
  });

  it('карман с воронкой вытекает полностью через ход под 45°', () => {
    const s = pocketGrid(60, 16);
    s.carve(60, 70, 140, 150, 1e9);
    s.carve(140, 150, 140, CAVE - 1, 1e9);
    openCave(s);
    settle(s);
    expect(loose(s.g)).toBe(0);
  });

  it('ход положе 45° останавливает поток', () => {
    const s = pocketGrid(40, 16);
    const before = loose(s.g);
    s.carve(40, 72, 160, 112, 1e9);
    s.carve(160, 112, 160, CAVE - 1, 1e9);
    openCave(s);
    settle(s);
    expect(loose(s.g)).toBeGreaterThan(before * 0.5);
  });

  it('копается только порода, не ниже пещеры и не больше, чем выдержит кирка', () => {
    const plan = PLANS.find((p) => p.boulders.length)!;
    const s = new SandGrid(build(plan).g, SIZE);
    const stones = s.g.filter((c) => c === STONE).length;
    const b = plan.boulders[0];
    expect(s.carve(b.cx - b.rx - 12, b.cy, b.cx + b.rx + 12, b.cy, 60)).toBe(60);
    s.carve(b.cx - b.rx - 12, b.cy, b.cx + b.rx + 12, b.cy, 1e9);
    expect(s.g.filter((c) => c === STONE).length).toBe(stones);
    expect(s.carve(20, CAVE + 20, 150, CAVE + 20, 1e9)).toBe(0);
  });

  it('под печью сыпучего нет, порода кончается над пещерой', () => {
    for (const plan of PLANS) {
      const { g } = build(plan);
      expect(g.subarray(SIZE.sink * W).some((c) => c >= LOOSE)).toBe(false);
      expect(g.subarray(CAVE * W).some((c) => c === DIRT)).toBe(false);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { SECTIONS, buildSection } from '../src/core/layouts';
import { DIG_BOTTOM, DIRT, EMPTY, H, SAND, SINK, SandGrid, W } from '../src/core/sand';
import { grains, naiveTick, pocketGrid } from './helpers';

const settle = (s: SandGrid, max = 240 * 40): void => {
  let still = 0;
  for (let i = 0; i < max && still < 5; i++) {
    s.tick();
    still = s.moved ? 0 : still + 1;
  }
};

describe('физика песка', () => {
  it.each([0, 1, 2, 3, 4])('обход по блокам совпадает с обходом всего поля, участок %i', (i) => {
    const s = new SandGrid(buildSection(i).g);
    const g = s.g.slice();
    const naive = new SandGrid(g);
    for (const [x0, y0, x1, y1] of [[70, 50, 100, 120], [100, 120, 60, 183], [40, 120, 40, 183]]) {
      s.carve(x0, y0, x1, y1, 1e9);
      naive.carve(x0, y0, x1, y1, 1e9);
      for (let k = 0; k < 300; k++) {
        naiveTick(g, s.step);
        s.tick();
      }
      expect(Buffer.compare(s.g, g)).toBe(0);
    }
  });

  it('песчинки не пропадают и не появляются, пока не дошли до печи', () => {
    const s = pocketGrid(90, 16);
    const before = grains(s.g);
    s.carve(90, 70, 120, 150, 1e9);
    settle(s);
    expect(grains(s.g)).toBe(before);
  });

  it('карман с воронкой вытекает полностью через ход под 45°', () => {
    const s = pocketGrid(60, 16);
    s.carve(60, 70, 140, 150, 1e9);
    s.carve(140, 150, 140, 183, 1e9);
    for (let y = DIG_BOTTOM - 1; y < H; y++) for (let x = 0; x < W; x++) s.g[y * W + x] = EMPTY;
    settle(s);
    expect(grains(s.g)).toBe(0);
  });

  it('ход положе 45° останавливает песок', () => {
    const s = pocketGrid(40, 16);
    const before = grains(s.g);
    s.carve(40, 72, 160, 112, 1e9);
    s.carve(160, 112, 160, 183, 1e9);
    for (let y = DIG_BOTTOM - 1; y < H; y++) for (let x = 0; x < W; x++) s.g[y * W + x] = EMPTY;
    settle(s);
    expect(grains(s.g)).toBeGreaterThan(before * 0.5);
  });

  it('копается только грунт и не больше, чем осталось в лопате', () => {
    const s = new SandGrid(buildSection(1).g);
    const stones = s.g.filter((c) => c === 1).length;
    expect(s.carve(20, 112, 160, 112, 100)).toBe(100);
    s.carve(20, 112, 160, 112, 1e9);
    expect(s.g.filter((c) => c === 1).length).toBe(stones);
    expect(s.carve(20, 112, 30, 112, 1e9)).toBe(0);
  });
});

describe('раскладки', () => {
  it('под печью нет выхода песка в следующий участок', () => {
    for (let i = 0; i < SECTIONS; i++) {
      const { g } = buildSection(i);
      expect(g.subarray(SINK * W).some((c) => c >= SAND)).toBe(false);
      expect(g.subarray(DIG_BOTTOM * W).some((c) => c === DIRT)).toBe(false);
    }
  });

  it('порода по обе стороны стыка одинаковая', () => {
    for (let i = 0; i < SECTIONS - 1; i++) {
      const a = buildSection(i).g.subarray((H - 1) * W);
      const b = buildSection(i + 1).g.subarray(0, W);
      expect(Buffer.compare(a, b)).toBe(0);
    }
  });
});

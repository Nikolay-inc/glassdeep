import { describe, expect, it } from 'vitest';
import { FINDS, FIND_SECTIONS, findOf, hide } from '../src/core/finds';
import { FIND, ROWS, type Point } from '../src/core/mine';
import { PLANS } from '../src/core/sections';
import { World } from '../src/core/world';
import { drag, pass } from './helpers';

const only = (n: number): World => new World((k) => (k ? null : PLANS[n - 1]));
/** Ход от верного пути к находке и немного вокруг неё. */
const detour = (n: number): Point[] => {
  const { cx, cy } = PLANS[n - 1].find!;
  return [hide(PLANS[n - 1])!.from, [cx, cy], [cx - 2, cy - 3], [cx + 3, cy + 2]];
};

describe('находки', () => {
  it('все 24 лежат на своих участках, каждая один раз', () => {
    expect(FINDS.size).toBe(24);
    expect(FIND_SECTIONS.length).toBe(24);
    PLANS.forEach((p, i) => expect(p.find?.of ?? null, `участок ${i + 1}`).toBe(findOf(i + 1)));
  });

  it.each([...FIND_SECTIONS])('участок %i: можно забрать вещь и всё равно пройти дочиста', (n) => {
    const w = only(n);
    drag(w, [detour(n)]);
    expect(w.finds).toEqual([findOf(n)]);
    expect(w.takeEvents().filter((e) => e.type === 'find').length).toBe(1);
    expect(pass(w)).toBe(true);
    expect(w.here.gains().every((g) => g.n === 4)).toBe(true);
  });

  it('пока вещь не очищена наполовину, она не найдена', () => {
    const w = only(4);
    const { cx, cy } = PLANS[3].find!;
    w.dig(cx + FIND + 5, cy, cx + FIND + 3, cy);
    expect(w.here.found).toBe(false);
    w.dig(cx, cy, cx, cy);
    expect(w.here.found).toBe(true);
  });

  it('после обвала и перезагрузки вещь второй раз не находится', () => {
    let w = only(4);
    const { cx, cy } = PLANS[3].find!;
    w.dig(cx - 3, cy, cx + 3, cy);
    w.collapse();
    for (let i = 0; i < 600; i++) w.tick();
    w = World.load(JSON.parse(JSON.stringify(w.save())), (k) => (k ? null : PLANS[3]));
    expect(w.finds).toEqual(['thing_1']);
    w.dig(cx - 3, cy, cx + 3, cy);
    expect(w.takeEvents()).toEqual([]);
    expect(w.finds).toEqual(['thing_1']);
  });

  it('забытую вещь можно забрать и после плавки', () => {
    const w = new World((k) => PLANS[3 + k] ?? null);
    const { cx, cy } = PLANS[3].find!;
    expect(pass(w)).toBe(true);
    expect(w.current).toBe(1);
    expect(w.finds).toEqual([]);
    w.setAwake(0, 1);
    w.dig(cx - 3, cy, cx + 3, cy);
    expect(w.finds).toEqual(['thing_1']);
    expect(w.section(0)!.plan.find!.cy).toBeLessThan(ROWS);
  });
});

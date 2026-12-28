import { describe, expect, it } from 'vitest';
import { FUSE, SPENT } from '../src/core/devices';
import { CAVE, MineSection, NEED, ROWS, type Plan } from '../src/core/mine';
import { DIRT, EMPTY, HARD, LOOSE, STONE, W, WALL } from '../src/core/sand';
import { World, replay } from '../src/core/world';
import { EASY, drag, loose, runUntil } from './helpers';

const solo = (p: Plan): World => new World((i) => (i ? null : p));
const run = (s: MineSection, n: number): void => {
  for (let i = 0; i < n; i++) s.tick();
};
/** Сколько материала лежит между строками. */
const between = (s: MineSection, a: number, b: number): number => loose(s.grid.g.slice(a * W, b * W));

const GATE: Plan = { ...EASY, devices: [{ kind: 'gate', cx: 113, y: 140, from: 85, to: 141 }], solution: [EASY.solution[0], [[122, 98], [113, 137]], { tap: 0 }, [[113, 146], [113, 190]]] };
const SLAB: Plan = { ...EASY, boulders: [{ cx: 113, cy: 140, rx: 32, ry: 11 }], devices: [{ kind: 'charge', cx: 113, y: 140 }], solution: [EASY.solution[0], [[122, 98], [113, 131]], { tap: 0 }, [[113, 149], [113, 190]]] };

describe('люк', () => {
  it('закрытый держит материал, открытый пропускает, закрывается без потерь', () => {
    const w = solo(GATE);
    const s = w.here;
    drag(w, [[[122, 98], [113, 137]], [[113, 146], [113, 190]]]);
    run(s, 1200);
    expect(between(s, 143, CAVE)).toBe(0);
    expect(s.phase).toBe('play');
    const all = loose(s.grid.g);
    expect(w.tap(0)).toBe(true);
    run(s, 60);
    expect(between(s, 143, CAVE)).toBeGreaterThan(50);
    w.tap(0);
    expect(loose(s.grid.g)).toBe(all);
    run(s, 1500);
    expect(between(s, 143, CAVE - 9)).toBe(0);
    expect(between(s, 100, 140)).toBeGreaterThan(0);
  });

  it('участок проходится по решению с тапом', () => {
    const w = solo(GATE);
    drag(w, GATE.solution);
    expect(runUntil(w, () => w.here.phase !== 'play') && w.here.phase).toBe('melt');
  });
});

describe('динамит', () => {
  it('фитиль горит, потом дыра в граните; бункеры и руда целы', () => {
    const s = new MineSection(SLAB);
    const [ore, walls] = [loose(s.grid.g), s.grid.g.filter((c) => c === WALL).length];
    expect(s.grid.g[140 * W + 113]).toBe(STONE);
    expect(s.tap(0)).toBe(true);
    expect(s.tap(0)).toBe(false);
    run(s, FUSE - 1);
    expect(s.grid.g[140 * W + 113]).toBe(STONE);
    run(s, 1);
    expect(s.devices[0]).toBe(SPENT);
    for (const [dx, dy, was] of [[0, 0, EMPTY], [0, -13, EMPTY], [13, 0, EMPTY], [15, 0, STONE], [0, 16, DIRT]]) expect(s.grid.g[(140 + dy) * W + 113 + dx], `${dx},${dy}`).toBe(was);
    expect(loose(s.grid.g)).toBe(ore);
    expect(s.grid.g.filter((c) => c === WALL).length).toBe(walls);
  });

  it('после обвала заряд снова на месте', () => {
    const w = solo(SLAB);
    w.tap(0);
    run(w.here, FUSE + 5);
    w.collapse();
    expect(runUntil(w, () => w.here.phase === 'play')).toBe(true);
    expect(w.here.devices[0]).toBe(0);
    expect(w.here.grid.g[140 * W + 113]).toBe(STONE);
  });

  it('твёрдый пласт киркой не берётся, а динамитом — да', () => {
    const p: Plan = { ...EASY, bands: [{ y: 130, h: 16 }], devices: [{ kind: 'charge', cx: 80, y: 130 }] };
    const s = new MineSection(p);
    expect(s.grid.g[130 * W + 80]).toBe(HARD);
    s.dig(80, 110, 80, 150);
    expect(s.grid.g[130 * W + 80]).toBe(HARD);
    s.tap(0);
    run(s, FUSE);
    expect(s.grid.g[130 * W + 80]).toBe(EMPTY);
  });

  it('сломанная кирка не вызывает обвал, пока есть что взорвать', () => {
    const s = new MineSection({ ...SLAB, pick: 300 });
    s.dig(60, 130, 60, 180);
    expect(s.pickLeft).toBe(0);
    run(s, 240);
    expect(s.phase).toBe('play');
    run(s, 240 * 7);
    expect(s.reason).toBe('pick');
  });
});

describe('разделитель', () => {
  it('делит струю почти поровну и не теряет кусков', () => {
    const p: Plan = { ...EASY, deposits: [{ of: 'quartz', cx: 85, cy: 45, rx: 40, ry: 20 }, { of: 'coal', cx: 24, cy: 150, rx: 10, ry: 8, part: 0.2 }], devices: [{ kind: 'split', cx: 85, y: 100 }], pick: 9000 };
    const s = new MineSection(p);
    const all = loose(s.grid.g);
    s.dig(85, 60, 85, 100);
    s.dig(79, 122, 60, 170);
    s.dig(91, 122, 110, 170);
    let [left, right] = [0, 0];
    for (let n = 0; n < 900; n++) {
      s.tick();
      expect(loose(s.grid.g)).toBe(all);
    }
    for (let y = 124; y < CAVE; y++) for (let x = 40; x < 130; x++) if (s.grid.g[y * W + x] >= LOOSE) x < 85 ? left++ : right++;
    expect(left + right).toBeGreaterThan(400);
    expect(Math.abs(left - right) / (left + right)).toBeLessThan(0.15);
  });
});

describe('сталь', () => {
  const STEEL: Plan = {
    ...EASY,
    hoppers: [{ cx: 57, takes: 'coal' }, { cx: 113, takes: 'steel' }],
    deposits: [EASY.deposits[0], { of: 'iron', cx: 130, cy: 60, rx: 28, ry: 18 }, { of: 'coal', cx: 98, cy: 116, rx: 15, ry: 11, part: 0.37 }],
    solution: [EASY.solution[0], [[98, 124], [108, 190]], { wait: 2 }, [[130, 76], [128, 140], [118, 190]]],
    pick: 6000,
  };

  it('треть угля и две трети железа дают чистую плавку, в запас идёт железо', () => {
    const w = solo(STEEL);
    drag(w, STEEL.solution);
    expect(runUntil(w, () => w.here.phase !== 'play') && w.here.phase).toBe('melt');
    expect(w.here.gains()).toEqual([{ of: 'iron', n: 4 }]);
  });

  it('одно железо без угля — брак', () => {
    const w = solo(STEEL);
    drag(w, [EASY.solution[0], STEEL.solution[3]]);
    expect(runUntil(w, () => w.here.phase !== 'play')).toBe(true);
    expect(w.here.reason).toBe('spoiled');
  });

  it('угля для стали ровно по мерке, для топки — с обычным запасом', () => {
    const s = new MineSection(STEEL);
    const coal = s.grid.g.filter((c) => c >= 32 && c < 64).length;
    expect(coal / NEED).toBeGreaterThan(1.82);
    expect(coal / NEED).toBeLessThan(1.95);
  });
});

describe('тапы в записи и сохранении', () => {
  it('повтор записи приходит в то же место, сохранение посреди фитиля тоже', () => {
    const w = solo(SLAB);
    w.record = [];
    drag(w, SLAB.solution.slice(0, 3));
    const mid = w.save();
    const after = World.load(JSON.parse(JSON.stringify(mid)), (i) => (i ? null : SLAB));
    expect(after.here.devices[0]).toBeGreaterThan(0);
    for (const q of [w, after]) for (let n = 0; n < 900; n++) q.tick();
    expect(after.hash()).toBe(w.hash());
    expect(replay(w.record, w.step, solo(SLAB)).hash()).toBe(w.hash());
  });

  it('под пальцем находится ближайшее устройство', () => {
    const s = new MineSection(SLAB);
    expect(s.deviceAt(116, 143)).toBe(0);
    expect(s.deviceAt(60, 143)).toBe(-1);
    expect(ROWS).toBe(272);
  });
});

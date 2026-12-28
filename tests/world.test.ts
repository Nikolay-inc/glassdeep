import { describe, expect, it } from 'vitest';
import { ROWS, type Plan } from '../src/core/mine';
import { EMPTY, W } from '../src/core/sand';
import { World, replay, type Op } from '../src/core/world';
import { EASY, drag, easy, pass, runUntil } from './helpers';

const cellsOf = (w: World, i: number): string => Buffer.from(w.section(i)!.grid.g).toString('base64');
const world = (n = 3): World => new World(easy(n));
const turn = (w: World, steps: number): void => {
  for (let i = 0; i < steps; i++) w.tick();
};

describe('мир', () => {
  it('одинаковый ввод даёт одинаковый мир', () => {
    const run = (): string => {
      const w = world();
      drag(w, EASY.solution);
      turn(w, 500);
      return w.hash();
    };
    expect(run()).toBe(run());
  });

  it('запись ввода повторяется один в один', () => {
    const w = world();
    const ops: Op[] = (w.record = []);
    pass(w);
    w.setAwake(0, 1);
    w.dig(50, ROWS + 64, 57, ROWS + 150);
    turn(w, 200);
    w.collapse();
    turn(w, 100);
    expect(replay(ops, w.step, world()).hash()).toBe(w.hash());
  });

  it('спящий участок хранит состояние и потом продолжает с того же места', () => {
    const w = world();
    w.dig(50, 64, 57, 186);
    turn(w, 100);
    const before = cellsOf(w, 0);
    w.setAwake(1, 1);
    turn(w, 500);
    expect(cellsOf(w, 0)).toBe(before);
    w.setAwake(0, 0);
    w.tick();
    expect(cellsOf(w, 0)).not.toBe(before);
  });

  it('закрытую глубину копать нельзя, а ниже последнего участка — сплошная порода', () => {
    const w = world(1);
    expect(w.dig(90, ROWS + 40, 90, ROWS + 100)).toBe(0);
    expect(w.section(1)).toBeNull();
    expect(pass(w)).toBe(true);
    expect(w.current).toBe(0);
    expect(w.metres).toBe(25);
  });

  it('ходы пройденного участка остаются навсегда, у нового целая кирка', () => {
    const w = world();
    expect(pass(w)).toBe(true);
    expect(w.current).toBe(1);
    expect(w.metres).toBe(25);
    expect(w.here.pickLeft).toBe(1);
    const hole = (): number[] => [90, 120, 150, 180].map((y) => w.section(0)!.grid.g[y * W + Math.round(50 + ((y - 64) * 7) / 126)]);
    turn(w, 2400);
    expect(hole()).toEqual([EMPTY, EMPTY, EMPTY, EMPTY]);
    w.setAwake(0, 1);
    w.collapse();
    turn(w, 1000);
    expect(hole()).toEqual([EMPTY, EMPTY, EMPTY, EMPTY]);
  });

  it('длина мира не ограничена: участки строятся по мере спуска', () => {
    const w = world(40);
    for (let i = 0; i < 6; i++) expect(pass(w)).toBe(true);
    expect(w.current).toBe(6);
    expect(w.metres).toBe(150);
  });
});

describe('плавка', () => {
  it('без угля печь не разгорается', () => {
    const w = world();
    drag(w, [EASY.solution[1]]);
    turn(w, 240 * 12);
    const [coal, quartz] = w.here.hoppers;
    expect(quartz.full).toBe(true);
    expect(coal.full).toBe(false);
    expect(w.here.phase).toBe('play');
    drag(w, [EASY.solution[0]]);
    expect(runUntil(w, () => w.section(0)!.phase === 'melt')).toBe(true);
  });

  it('идёт не дольше трёх секунд, а тап сразу даёт слиток', () => {
    const w = world();
    drag(w, EASY.solution);
    runUntil(w, () => w.here.phase === 'melt');
    const from = w.step;
    const copy = World.load(JSON.parse(JSON.stringify(w.save())), easy(3));
    runUntil(w, () => w.current === 1);
    expect(w.step - from).toBeLessThanOrEqual(240 * 3);
    expect(copy.skip()).toBe(true);
    copy.tick();
    expect(copy.current).toBe(1);
    expect(copy.stock).toEqual(w.stock);
  });

  // Чужие куски кладём прямо в бункер песка: доля выходит точной.
  it.each([
    [0.03, 'done', 4],
    [0.1, 'done', 3],
    [0.2, 'fall', 0],
  ] as const)('чужих кусков %f — фаза %s, слитков %i', (share, phase, gain) => {
    const w = world();
    const s = w.here;
    const h = s.hoppers[1];
    for (const k of h.cells.slice(-Math.round(h.need * share))) s.grid.g[k] = 33;
    drag(w, EASY.solution);
    expect(runUntil(w, () => s.phase === 'done' || s.phase === 'fall')).toBe(true);
    expect(s.phase).toBe(phase);
    if (phase === 'fall') expect(s.reason).toBe('spoiled');
    expect(w.stock.quartz ?? 0).toBe(gain);
  });

  it('награда за участок даётся один раз', () => {
    const w = world(1);
    expect(pass(w)).toBe(true);
    const stock = { ...w.stock };
    w.collapse();
    runUntil(w, () => w.here.phase === 'play');
    drag(w, EASY.solution);
    expect(runUntil(w, () => w.here.phase === 'done')).toBe(true);
    expect(w.stock).toEqual(stock);
  });
});

describe('обвал', () => {
  it('по кнопке засыпает заново только текущий участок', () => {
    const [w, fresh] = [world(), world()];
    pass(w);
    w.setAwake(0, 1);
    turn(w, 2400);
    const upper = cellsOf(w, 0);
    drag(w, [EASY.solution[0]]);
    turn(w, 300);
    expect(cellsOf(w, 1)).not.toBe(cellsOf(fresh, 1));
    expect(w.collapse()).toBe(true);
    expect(runUntil(w, () => w.here.phase === 'play')).toBe(true);
    expect(cellsOf(w, 1)).toBe(cellsOf(fresh, 1));
    expect(w.here.pickLeft).toBe(1);
    expect(cellsOf(w, 0)).toBe(upper);
  });

  const cases: [string, (w: World) => void, string][] = [
    ['материала не хватит', (w) => drag(w, [[[50, 64], [85, 110], [85, 186]]]), 'short'],
    ['брак в бункере', (w) => drag(w, [[[122, 98], [60, 160], [57, 190]]]), 'spoiled'],
    ['сломалась кирка', (w) => drag(w, Array.from({ length: 9 }, (_, k) => [[8, 104 + k * 9], [160, 104 + k * 9]] as const)), 'pick'],
  ];
  for (const [name, play, reason] of cases) {
    it(`приходит сам: ${name}`, () => {
      const w = world();
      play(w);
      expect(runUntil(w, () => w.here.phase === 'fall')).toBe(true);
      expect(w.here.reason).toBe(reason);
      expect(runUntil(w, () => w.here.phase === 'play')).toBe(true);
      expect(cellsOf(w, 0)).toBe(cellsOf(world(), 0));
      expect(w.here.pickLeft).toBe(1);
    });
  }
});

describe('сохранение', () => {
  it('мир после загрузки совпадает и дальше живёт так же', () => {
    const w = world();
    pass(w);
    w.setAwake(0, 1);
    w.dig(50, ROWS + 64, 57, ROWS + 186);
    // Куски в полёте, посреди фазы: самый неудобный момент для сохранения.
    turn(w, 150);
    const copy = World.load(JSON.parse(JSON.stringify(w.save())), easy(3));
    expect(copy.hash()).toBe(w.hash());
    for (const v of [w, copy]) {
      v.dig(122, ROWS + 98, 113, ROWS + 186);
      turn(v, 3400);
    }
    expect(copy.hash()).toBe(w.hash());
    expect(copy.section(1)!.won).toBe(true);
  });

  it('сохраняется и посреди обвала', () => {
    const w = world();
    drag(w, [EASY.solution[0]]);
    w.collapse();
    turn(w, 120);
    const copy = World.load(JSON.parse(JSON.stringify(w.save())), easy(3));
    turn(w, 600);
    turn(copy, 600);
    expect(copy.hash()).toBe(w.hash());
  });

  it('участок переделали после сохранения: он снова целый, но слиток второй раз не даёт', () => {
    const w = world();
    pass(w);
    w.setAwake(1, 1);
    w.dig(50, ROWS + 64, 57, ROWS + 100);
    const saved = JSON.parse(JSON.stringify(w.save()));
    const moved = (i: number): Plan | null => (i < 3 ? { ...EASY, hoppers: [{ cx: 50, takes: 'coal' }, EASY.hoppers[1]], seed: EASY.seed + i } : null);
    // Со старыми сохранениями то же самое: отпечатка раскладки в них ещё не было.
    for (const old of [false, true]) {
      const d = structuredClone(saved);
      if (old) for (const s of d.sections) delete s.plan;
      const copy = World.load(d, moved);
      expect(copy.section(0)!.won).toBe(true);
      expect(copy.section(0)!.phase).toBe('play');
      expect(copy.here.dug).toBe(0);
      expect(cellsOf(copy, 1)).toBe(cellsOf(new World(moved), 1));
      expect(World.load(structuredClone(d), easy(3)).here.dug, 'та же раскладка — тот же участок').toBe(w.here.dug);
    }
  });

  it('в игре появились новые участки: мир продолжается с них', () => {
    const w = new World(easy(1));
    pass(w);
    expect(w.current).toBe(0);
    const copy = World.load(JSON.parse(JSON.stringify(w.save())), easy(2));
    expect(copy.current).toBe(1);
    expect(copy.section(0)!.won).toBe(true);
    expect(copy.here.phase).toBe('play');
  });

  it('старое и битое сохранение не загружаются', () => {
    const d = world().save();
    expect(() => World.load({ ...d, v: 1 } as never)).toThrow();
    d.sections[0].cells = d.sections[0].cells.slice(0, 40);
    expect(() => World.load(d)).toThrow();
  });
});

it('счёт осыпи по материалам нужен только звуку и мир не меняет', () => {
  const [a, b] = [new World(), new World()];
  const s = a.here.plan.deposits[0];
  for (const w of [a, b]) w.dig(s.cx, s.cy, s.cx, s.cy + 60);
  let sum = 0;
  for (let i = 0; i < 240; i++) {
    a.tick();
    b.tick();
    sum += a.stirred().reduce((x, y) => x + y);
  }
  expect(sum).toBeGreaterThan(100);
  expect(a.stirred().every((n) => n === 0)).toBe(true);
  expect(a.hash()).toBe(b.hash());
});

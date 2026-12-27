import { describe, expect, it } from 'vitest';
import { SECTIONS } from '../src/core/layouts';
import { H, W } from '../src/core/sand';
import { World, replay, type Op } from '../src/core/world';
import { digSolution, runUntil } from './helpers';

const cellsOf = (w: World, i: number): string => Buffer.from(w.sections[i].grid.g).toString('base64');
const pass = (w: World): boolean => {
  const s = w.sections[w.current];
  w.setAwake(1 << s.index);
  digSolution(w);
  return runUntil(w, () => s.won);
};

describe('мир', () => {
  it('одинаковый ввод даёт одинаковый мир', () => {
    const run = (): string => {
      const w = new World();
      digSolution(w);
      for (let i = 0; i < 500; i++) w.tick();
      return w.hash();
    };
    expect(run()).toBe(run());
  });

  it('запись ввода повторяется один в один', () => {
    const w = new World();
    const ops: Op[] = (w.record = []);
    pass(w);
    w.setAwake(0b11);
    w.dig(90, H + 60, 130, H + 106);
    for (let i = 0; i < 200; i++) w.tick();
    w.tide();
    for (let i = 0; i < 100; i++) w.tick();
    expect(replay(ops, w.step).hash()).toBe(w.hash());
  });

  it('спящий участок хранит состояние и потом продолжает с того же места', () => {
    const w = new World();
    w.dig(58, 60, 45, 186);
    for (let i = 0; i < 100; i++) w.tick();
    const before = cellsOf(w, 0);
    w.setAwake(0b10);
    for (let i = 0; i < 500; i++) w.tick();
    expect(cellsOf(w, 0)).toBe(before);
    w.setAwake(0b01);
    w.tick();
    expect(cellsOf(w, 0)).not.toBe(before);
  });

  it('закрытую глубину копать нельзя', () => {
    const w = new World();
    expect(w.dig(90, H + 40, 90, H + 100)).toBe(0);
  });

  it('ходы пройденного участка остаются навсегда, у нового полная лопата', () => {
    const w = new World();
    expect(pass(w)).toBe(true);
    expect(w.current).toBe(1);
    expect(w.sections[1].shovelLeft).toBe(1);
    // Ход из решения: красный карман → форма.
    const hole = (): number[] => [80, 110, 140, 170].map((y) => w.cells[y * W + Math.round(58 - ((y - 60) * 13) / 126)]);
    for (let i = 0; i < 2000; i++) w.tick();
    expect(hole()).toEqual([0, 0, 0, 0]);
    w.setAwake(0b11);
    w.tide();
    for (let i = 0; i < 1000; i++) w.tick();
    expect(hole()).toEqual([0, 0, 0, 0]);
  });
});

describe('прилив', () => {
  const fresh = new World();

  it('по кнопке засыпает заново только текущий участок', () => {
    const w = new World();
    pass(w);
    w.setAwake(0b11);
    for (let i = 0; i < 2000; i++) w.tick();
    const upper = cellsOf(w, 0);
    w.dig(90, H + 58, 130, H + 106);
    for (let i = 0; i < 300; i++) w.tick();
    expect(cellsOf(w, 1)).not.toBe(cellsOf(fresh, 1));
    expect(w.tide()).toBe(true);
    expect(runUntil(w, () => w.sections[1].phase === 'play')).toBe(true);
    expect(cellsOf(w, 1)).toBe(cellsOf(fresh, 1));
    expect(w.sections[1].shovelLeft).toBe(1);
    expect(cellsOf(w, 0)).toBe(upper);
  });

  const cases: [string, (w: World) => void, string][] = [
    ['песка не хватит', (w) => w.dig(58, 60, 90, 186), 'sand'],
    ['стекло помутнело', (w) => { w.dig(122, 60, 90, 110); w.dig(90, 110, 45, 186); }, 'cloudy'],
    ['кончилась лопата', (w) => { for (let y = 100; y < 170; y += 4) w.dig(80, y, 160, y); }, 'shovel'],
  ];
  for (const [name, play, reason] of cases) {
    it(`приходит сам: ${name}`, () => {
      const w = new World();
      play(w);
      expect(runUntil(w, () => w.sections[0].phase === 'tide')).toBe(true);
      expect(w.sections[0].reason).toBe(reason);
      expect(runUntil(w, () => w.sections[0].phase === 'play')).toBe(true);
      expect(cellsOf(w, 0)).toBe(cellsOf(fresh, 0));
      expect(w.sections[0].shovelLeft).toBe(1);
    });
  }

  it('доступен и после последнего участка, стекло при этом не отбирает', () => {
    const w = new World();
    for (let i = 0; i < SECTIONS; i++) expect(pass(w)).toBe(true);
    expect(w.allWon).toBe(true);
    expect(w.depthMetres).toBe(120);
    expect(w.tide()).toBe(true);
    expect(runUntil(w, () => w.sections[SECTIONS - 1].phase === 'play')).toBe(true);
    expect(w.allWon).toBe(true);
  });
});

describe('сохранение', () => {
  it('мир после загрузки совпадает и дальше живёт так же', () => {
    const w = new World();
    pass(w);
    w.setAwake(0b11);
    w.dig(90, H + 58, 130, H + 106);
    // Песок в полёте, посреди фазы: самый неудобный момент для сохранения.
    for (let i = 0; i < 150; i++) w.tick();
    const copy = World.load(JSON.parse(JSON.stringify(w.save())));
    expect(copy.hash()).toBe(w.hash());
    for (const v of [w, copy]) {
      v.dig(130, H + 106, 130, H + 132);
      v.dig(130, H + 132, 94, H + 186);
      for (let i = 0; i < 3000; i++) v.tick();
    }
    expect(copy.hash()).toBe(w.hash());
    expect(copy.sections[1].won).toBe(true);
  });

  it('битое сохранение не загружается', () => {
    const d = new World().save();
    expect(() => World.load({ ...d, v: 2 } as never)).toThrow();
    d.sections[0].cells = d.sections[0].cells.slice(0, 40);
    expect(() => World.load(d)).toThrow();
  });
});

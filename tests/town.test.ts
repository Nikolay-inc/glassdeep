import { describe, expect, it } from 'vitest';
import { BUILDINGS, FORGE } from '../src/core/town';
import { World, replay, type Op } from '../src/core/world';
import { easy } from './helpers';

const deep = (n: number): World => World.at(n - 1, easy(60));

describe('город', () => {
  it('двенадцать построек открываются по порядку глубины', () => {
    expect(BUILDINGS).toHaveLength(12);
    const from = BUILDINGS.map((b) => b.from);
    expect(from).toEqual([...from].sort((a, b) => a - b));
    expect(from.at(-1)).toBe(54);
    expect(new Set(BUILDINGS.map((b) => b.id)).size).toBe(12);
  });

  it('место закрыто, пока не дошли, и ждёт слитков, пока их мало', () => {
    const w = deep(1);
    expect(w.lot(0)).toBe('closed');
    const v = deep(2);
    expect(v.lot(0)).toBe('poor');
    v.stock = { quartz: 5 };
    expect(v.build(0)).toBe(false);
    v.stock = { quartz: 7 };
    expect(v.lot(0)).toBe('ready');
    expect(v.build(0)).toBe(true);
    expect(v.stock.quartz).toBe(1);
    expect(v.lot(0)).toBe('built');
    expect(v.build(0)).toBe(false);
    expect(v.stock.quartz).toBe(1);
  });

  it('платят всеми металлами из цены', () => {
    const w = deep(28);
    const tower = BUILDINGS.findIndex((b) => b.id === 'watertower');
    w.stock = { quartz: 50, iron: 21 };
    expect(w.build(tower)).toBe(false);
    w.stock = { quartz: 50, iron: 25 };
    expect(w.build(tower)).toBe(true);
    expect(w.stock).toEqual({ quartz: 40, iron: 3 });
  });

  it('стройка попадает в запись и в сохранение', () => {
    const w = deep(9);
    w.stock = { quartz: 60 };
    const ops: Op[] = (w.record = []);
    w.tick();
    w.build(1);
    w.tick();
    w.build(0);
    const again = deep(9);
    again.stock = { quartz: 60 };
    expect(replay(ops, w.step, again).hash()).toBe(w.hash());
    const loaded = World.load(JSON.parse(JSON.stringify(w.save())), easy(60));
    expect(loaded.built).toEqual([1, 0]);
    expect(loaded.hash()).toBe(w.hash());
  });

  it('кузница делает кирку на десятую часть прочнее, в том числе после перезагрузки', () => {
    const w = deep(23);
    const before = w.here.pick;
    w.stock = { iron: 14 };
    expect(w.build(FORGE)).toBe(true);
    expect(w.here.pick).toBe(Math.floor(before * 1.1));
    const loaded = World.load(JSON.parse(JSON.stringify(w.save())), easy(60));
    expect(loaded.here.pick).toBe(w.here.pick);
    expect(loaded.section(5)!.pick).toBe(w.here.pick);
  });
});

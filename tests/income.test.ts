import { describe, expect, it } from 'vitest';
import { SETS } from '../src/core/finds';
import { BUILDINGS, INCOME, NEXT_TRAIN, SET_PRIZE, orderFor } from '../src/core/town';
import { World, replay, type Op } from '../src/core/world';
import { easy, pass } from './helpers';

const HOUR = 3600;
const at = (id: string): number => BUILDINGS.findIndex((b) => b.id === id);
/** Мир на участке n, где уже стоят эти дома. */
const town = (n: number, ...ids: string[]): World => {
  const w = World.at(n - 1, easy(60));
  w.stock = { quartz: 500, iron: 500, copper: 500 };
  for (const id of ids) expect(w.build(at(id))).toBe(true);
  return w;
};
const loaded = (w: World): World => World.load(JSON.parse(JSON.stringify(w.save())), easy(60));

describe('доход города', () => {
  it('дом копит монеты, пока игра закрыта, но не дольше четырёх часов', () => {
    const w = town(5, 'house');
    const i = at('house');
    expect(w.collect(i)).toBe(0);
    w.pass(HOUR);
    expect(w.till(i).coins).toBe(INCOME[i]);
    w.pass(HOUR * 30);
    expect(w.till(i)).toEqual({ coins: INCOME[i] * 4, full: 1 });
    expect(w.collect(i)).toBe(INCOME[i] * 4);
    expect(w.coins).toBe(INCOME[i] * 4);
    expect(w.till(i).coins).toBe(0);
  });

  it('частые сборы не теряют и не прибавляют монет', () => {
    const w = town(5, 'house');
    const i = at('house');
    for (let k = 0; k < 40; k++) {
      w.pass(HOUR / 10);
      w.collect(i);
    }
    expect(w.coins).toBeGreaterThanOrEqual(INCOME[i] * 4 - 1);
    expect(w.coins).toBeLessThanOrEqual(INCOME[i] * 4);
  });

  it('с банком дома копят двенадцать часов', () => {
    const w = town(33, 'house', 'bank');
    w.pass(HOUR * 30);
    expect(w.till(at('house')).coins).toBe(INCOME[at('house')] * 12);
  });

  it('часы назад не идут, и дома без дохода монет не дают', () => {
    const w = town(9, 'workshop');
    w.pass(-500);
    w.pass(NaN);
    expect(w.away).toBe(0);
    w.pass(HOUR);
    expect(w.collect(at('workshop'))).toBe(0);
  });
});

describe('заказы', () => {
  const order = (w: World, k = 0): { need: number; got: number; pay: number } => {
    const b = w.berths[k];
    if (!b || !('order' in b)) throw new Error('заказа нет');
    return b.order;
  };

  it('первый поезд приходит, как только построен вокзал', () => {
    expect(town(17).berths).toEqual([]);
    const w = town(18, 'station');
    expect(order(w)).toMatchObject({ of: 'quartz', got: 0 });
    expect(w.berths).toHaveLength(1);
  });

  it('слитки идут в счёт заказа, а запас города не убывает', () => {
    const w = town(18, 'station');
    const { need, pay } = order(w);
    const before = w.stock.quartz!;
    expect(w.ship(0)).toBe(0);
    let n = 0;
    while (order(w).got < need && n++ < 4) expect(pass(w)).toBe(true);
    // Заказ рассчитан на два участка впереди.
    expect(n).toBeLessThanOrEqual(2);
    expect(w.stock.quartz!).toBeGreaterThan(before);
    expect(w.ship(0)).toBe(pay);
    expect(w.coins).toBe(pay);
    expect(w.ship(0)).toBe(0);
    w.pass(NEXT_TRAIN - 60);
    expect('until' in w.berths[0]).toBe(true);
    w.pass(60);
    expect(order(w).got).toBe(0);
  });

  it('второй заказ даёт водонапорная башня', () => {
    const w = town(28, 'station', 'watertower');
    expect(w.berths).toHaveLength(2);
    expect(order(w, 1).need).toBeGreaterThan(order(w, 0).need);
  });

  it('когда шахта пройдена, поездам нечего возить', () => {
    const w = World.at(27, easy(28));
    w.stock = { quartz: 500 };
    expect(pass(w)).toBe(true);
    expect(w.build(at('station'))).toBe(true);
    expect(w.berths).toEqual([{ until: 0 }]);
    w.pass(HOUR);
    expect(w.berths).toEqual([{ until: 0 }]);
  });

  it('второй заказ просит другой металл, если он есть', () => {
    const gains = [[{ of: 'iron' as const, n: 4 }, { of: 'quartz' as const, n: 4 }]];
    for (let n = 0; n < 4; n++) expect(orderFor(1, gains, n, 'iron')!.of).toBe('quartz');
    expect(orderFor(0, [], 0)).toBeNull();
  });
});

describe('музей', () => {
  const whole = (set: number): string[] => SETS[set].items.map((_, i) => `${SETS[set].id}_${i + 1}`);

  it('награду за полный набор дают один раз и только в музее', () => {
    const w = town(43, 'house');
    w.finds = whole(1);
    expect(w.claim(1)).toBe(0);
    const v = town(44, 'museum');
    v.finds = whole(1).slice(1);
    expect(v.claim(1)).toBe(0);
    v.finds = [...whole(1), 'gem_1'];
    expect([0, 1, 2, 3].map((k) => v.prize(k))).toEqual([false, true, false, false]);
    const ops: Op[] = (v.record = []);
    const from = loaded(v);
    expect(v.claim(1)).toBe(SET_PRIZE);
    expect(v.claim(1)).toBe(0);
    expect(v.coins).toBe(SET_PRIZE);
    expect(replay(ops, v.step, from).hash()).toBe(v.hash());
    expect(loaded(v).claimed).toEqual([1]);
  });
});

it('деньги и заказы повторяются по записи и переживают перезагрузку', () => {
  const run = (w: World): void => {
    w.pass(HOUR * 2);
    w.collect(at('house'));
    pass(w);
    w.pass(100);
  };
  const w = town(18, 'house', 'station');
  const ops: Op[] = (w.record = []);
  const from = loaded(w);
  run(w);
  w.collect(at('house'));
  expect(w.coins).toBeGreaterThan(0);
  expect(replay(ops, w.step, from).hash()).toBe(w.hash());
  expect(loaded(w).hash()).toBe(w.hash());
});

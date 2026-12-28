import { describe, expect, it } from 'vitest';
import { attempt, faults, inspect, play } from '../src/core/bots';
import { BLAST, PROP } from '../src/core/devices';
import { ROWS } from '../src/core/mine';
import { CHEST_EVERY, DRIFT_FROM, DRIFT_PRIZE, GIFTS, TASK_PRIZE, chestLoot, tasksFor } from '../src/core/rewards';
import { DIRT, EMPTY, LOOSE, STEPS_PER_SECOND, W, WALL } from '../src/core/sand';
import { DAILY, PLANS, dailyAt, problems } from '../src/core/sections';
import { BUILDINGS, TOOLS, WORKSHOP } from '../src/core/town';
import { World, replay } from '../src/core/world';

/** Пройти участок, на котором сейчас игрок. */
function pass(w: World): void {
  const s = w.here;
  w.setAwake(w.current, w.current);
  play(w, s.plan.solution);
  for (let k = 0; k < STEPS_PER_SECOND * 40 && s.phase !== 'done'; k++) w.tick();
  expect(s.phase).toBe('done');
}

describe('участки дня', () => {
  it('их четыре недели, и в файлах нет ошибок', () => {
    expect(DAILY.length).toBe(28);
    DAILY.forEach((p, i) => expect(problems(p), `день ${i + 1}`).toEqual([]));
  });

  it('каждый проходится по решению чисто', () => {
    expect(DAILY.flatMap((p, i) => (attempt(p, 'plan').clean ? [] : [i + 1]))).toEqual([]);
  });

  it.each([7, 14, 21, 28])('воскресенье %i годится для ботов', (n) => {
    expect(faults(inspect(DAILY[n - 1], 12), DRIFT_FROM)).toEqual([]);
  });

  it('понедельник начинает список, воскресенье — самое трудное', () => {
    // 5 января 1970 года — понедельник, это четвёртый день от начала счёта.
    expect(dailyAt(4 + 28 * 700)).toBe(DAILY[0 + 7]);
    expect((4 + 3) % 7).toBe(0);
    expect(DAILY[6]).toBe(dailyAt(3));
  });

  it('пройденный платит один раз, а свой участок ждёт как был', () => {
    const w = World.at(DRIFT_FROM - 1);
    w.dig(60, w.current * ROWS + 20, 60, w.current * ROWS + 60);
    const mine = w.here;
    const cells = mine.grid.g.slice();
    expect(w.enter()).toBe(false);
    w.dawn(20000);
    expect(w.enter()).toBe(true);
    expect(w.here).not.toBe(mine);
    const [deep, stock] = [w.deep, JSON.stringify(w.stock)];
    pass(w);
    expect(w.coins).toBe(DRIFT_PRIZE);
    expect(JSON.stringify(w.stock)).toBe(stock);
    expect(w.deep).toBe(deep);
    expect(w.leave()).toBe(true);
    expect(w.here).toBe(mine);
    expect(mine.grid.g).toEqual(cells);
    expect(w.enter()).toBe(false);
    w.dawn(20001);
    expect(w.enter()).toBe(true);
  });

  it('начатый штрек переживает перезагрузку', () => {
    const w = World.at(DRIFT_FROM - 1);
    w.dawn(20003);
    w.enter();
    w.dig(60, w.current * ROWS + 20, 60, w.current * ROWS + 60);
    for (let i = 0; i < 200; i++) w.tick();
    const again = World.load(JSON.parse(JSON.stringify(w.save())));
    expect(again.drift).not.toBeNull();
    expect(again.hash()).toBe(w.hash());
  });
});

describe('награды', () => {
  it('сундук стоит через каждые 225 метров и открывается один раз', () => {
    const w = World.at(CHEST_EVERY - 1);
    expect(w.chest).toBe(-1);
    pass(w);
    expect(w.chest).toBe(0);
    expect(w.openChest()).toEqual(chestLoot(0));
    expect(w.coins).toBe(chestLoot(0).coins);
    expect(w.tools.prop).toBe(1);
    expect(w.openChest()).toBeNull();
  });

  it('награда дня одна на день, пропуск ничего не отнимает', () => {
    const w = new World();
    expect(w.takeGift()).toBeNull();
    w.dawn(100);
    expect(w.takeGift()).toEqual(GIFTS[0]);
    expect(w.takeGift()).toBeNull();
    w.dawn(105);
    expect(w.takeGift()).toEqual(GIFTS[1]);
    expect(w.dawn(104)).toBe(false);
    expect(w.takeGift()).toBeNull();
  });

  it('задания каждый день можно выполнить, и они меняются', () => {
    const all = BUILDINGS.map((_, i) => i);
    for (let d = 0; d < 10; d++) {
      expect(tasksFor(d, all, 30, 4).length).toBe(3);
      expect(tasksFor(d, all, 54, 0).every((t) => t.job === 'till' || t.job === 'drift')).toBe(true);
      expect(tasksFor(d, [], 1, 4).some((t) => t.job === 'till' || t.job === 'ship' || t.job === 'drift')).toBe(false);
    }
    expect(tasksFor(1, all, 30, 4)[0].job).not.toBe(tasksFor(2, all, 30, 4)[0].job);
  });

  it('за сделанное задание платят один раз', () => {
    const w = new World();
    w.dawn(2);
    const i = w.tasks.findIndex((t) => t.job === 'clean');
    expect(w.reward(i)).toBe(0);
    pass(w);
    expect(w.reward(i)).toBe(TASK_PRIZE.clean);
    expect(w.reward(i)).toBe(0);
  });
});

describe('инструменты', () => {
  const at = (n: number): World => {
    const w = World.at(n - 1);
    w.coins = 1000;
    return w;
  };

  it('крепь перекрывает ход, и материал ложится на неё', () => {
    const w = at(12);
    w.built.push(WORKSHOP);
    const d = w.here.plan.deposits[0];
    const y0 = w.current * ROWS;
    w.dig(d.cx, y0 + d.cy, d.cx, y0 + d.cy + 60);
    expect(w.use('prop', d.cx, y0 + d.cy + 55)).toBe(true);
    expect(w.coins).toBe(1000 - TOOLS.prop.price);
    const { g } = w.here.grid;
    const under = g.slice((d.cy + 57) * W, (d.cy + 70) * W);
    for (let i = 0; i < STEPS_PER_SECOND * 3; i++) w.tick();
    const row = (y: number): number[] => Array.from({ length: PROP.half * 2 }, (_, i) => g[y * W + d.cx - PROP.half + i]);
    expect(row(d.cy + 55).every((c) => c === WALL)).toBe(true);
    expect(row(d.cy + 53).some((c) => c >= LOOSE)).toBe(true);
    // Под щитом ничего не прибавилось.
    expect(g.slice((d.cy + 57) * W, (d.cy + 70) * W).filter((c) => c >= LOOSE).length).toBeLessThanOrEqual(under.filter((c) => c >= LOOSE).length);
  });

  it('в сплошную породу крепь не ставится, и монеты целы', () => {
    const w = at(12);
    w.built.push(WORKSHOP);
    expect(w.use('prop', 20, w.current * ROWS + 150)).toBe(false);
    expect(w.coins).toBe(1000);
  });

  it('свой динамит взрывает породу, а подарок тратится раньше монет', () => {
    const w = at(20);
    w.tools.charge = 1;
    expect(w.use('charge', 100, w.current * ROWS + 150)).toBe(true);
    expect([w.tools.charge, w.coins]).toEqual([0, 1000]);
    expect(w.here.grid.g[150 * W + 100]).toBe(DIRT);
    for (let i = 0; i < STEPS_PER_SECOND * 4; i++) w.tick();
    expect(w.here.grid.g[150 * W + 100]).toBe(EMPTY);
    expect(w.here.grid.g[(150 + BLAST + 2) * W + 100]).toBe(DIRT);
  });

  it('крепкая кирка держит в полтора раза дольше, и обвал её не снимает', () => {
    const w = at(12);
    const was = w.here.pick;
    expect(w.use('pick')).toBe(true);
    expect(w.here.pick).toBe(Math.floor(was * 1.5));
    expect(w.use('pick')).toBe(false);
    w.collapse();
    for (let i = 0; i < STEPS_PER_SECOND * 4; i++) w.tick();
    expect(w.here.tough).toBe(true);
    pass(w);
    expect(w.section(11)!.tough).toBe(false);
  });

  it('без монет и без запаса инструмента нет', () => {
    const w = World.at(19);
    expect(w.use('charge', 40, w.current * ROWS + 150)).toBe(false);
  });
});

it('всё это попадает в запись, повторяется и сохраняется', () => {
  const plans = (i: number): (typeof PLANS)[number] | null => (i < 20 ? PLANS[0] : null);
  const w = new World(plans);
  w.record = [];
  w.dawn(9);
  w.takeGift();
  for (let i = 0; i < 9; i++) pass(w);
  w.openChest();
  w.tasks.forEach((_, i) => w.reward(i));
  const y0 = w.current * ROWS;
  w.dig(80, y0 + 60, 80, y0 + 110);
  expect(w.use('prop', 80, y0 + 100)).toBe(true);
  w.tick();
  const again = replay(w.record, w.step, new World(plans));
  expect(again.hash()).toBe(w.hash());
  expect(World.load(JSON.parse(JSON.stringify(w.save())), plans).hash()).toBe(w.hash());
});

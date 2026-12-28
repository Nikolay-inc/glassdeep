/** Боты: проверяют, что участок проходится, прощает неточную руку и не проходится бездумно. Без Phaser и DOM. */

import { CAVE, GAIN, ROWS, depositShapes, type Plan, type Point, type Step } from './mine';
import { STEPS_PER_SECOND } from './sand';
import { World } from './world';

/** Случайность со своим зерном: бот каждый раз играет одинаково. */
export function dice(seed: number): () => number {
  let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Проходит шаги на текущем участке: 90 клеток в секунду, 60 касаний в секунду. */
export function play(world: World, steps: readonly Step[], shift: () => readonly [number, number] = () => [0, 0]): void {
  const y0 = world.current * ROWS;
  const section = world.here;
  const run = (n: number): void => {
    for (let t = 0; t < n && section.phase === 'play'; t++) world.tick();
  };
  for (const step of steps) {
    if ('tap' in step) {
      world.tap(step.tap);
      run(24);
      continue;
    }
    if ('wait' in step) {
      run(step.wait * STEPS_PER_SECOND);
      continue;
    }
    const pts = step.map(([x, y]) => {
      const [dx, dy] = shift();
      return [x + dx, y + dy + y0];
    });
    let [px, py] = pts[0];
    for (const [x, y] of pts.slice(1)) {
      const n = Math.max(1, Math.round(Math.sqrt((x - px) ** 2 + (y - py) ** 2) / 1.5));
      const [sx, sy] = [px, py];
      for (let j = 1; j <= n && section.phase === 'play'; j++) {
        const [nx, ny] = [sx + ((x - sx) * j) / n, sy + ((y - sy) * j) / n];
        world.dig(px, py, nx, ny);
        [px, py] = [nx, ny];
        run(4);
      }
    }
  }
}

/** Крутит мир, пока условие не выполнится. */
export function runUntil(world: World, done: () => boolean, maxSteps = STEPS_PER_SECOND * 60): boolean {
  for (let i = 0; i < maxSteps; i++) {
    if (done()) return true;
    world.tick();
  }
  return done();
}

export type Bot = 'plan' | 'shaky' | 'direct' | 'random';
export interface Result {
  ok: boolean;
  /** Каждый бункер дал чистую плавку. */
  clean: boolean;
  /** Сколько клеток породы выбито. */
  dug: number;
  why: string;
  /** Доля грязных бункеров. */
  dirt: number;
}

const jitter = (rnd: () => number, by: number) => (): [number, number] => [(rnd() * 2 - 1) * by, (rnd() * 2 - 1) * by];

/** Дно каждой залежи: отсюда начинают копать. */
const bottoms = (plan: Plan): Point[] => depositShapes(plan).map((rows) => [(rows[0][1] + rows[0][2]) / 2, rows[0][0] - 4]);

/** Прямой: жмёт на всё подряд и копает по прямой от залежи к своему бункеру. */
function direct(plan: Plan, rnd: () => number): Step[] {
  const from = bottoms(plan);
  const taken = new Set<number>();
  const lines = plan.hoppers.flatMap((h): Step[] => {
    if (h.filled) return [];
    const wants = h.takes === 'steel' ? ['coal', 'iron'] : [h.takes];
    return wants.map((of) => {
      // Из подходящих залежей берёт ближайшую. Одна на два бункера — копает из неё дважды.
      const near = plan.deposits.map((d, i) => ({ d, i })).filter(({ d }) => d.of === of && (h.takes === 'steel' && of === 'coal' ? !!d.part : !d.part));
      const { i } = near.sort((a, b) => +taken.has(a.i) - +taken.has(b.i) || Math.abs(a.d.cx - h.cx) - Math.abs(b.d.cx - h.cx))[0];
      taken.add(i);
      return [from[i], [h.cx, CAVE + 2]];
    });
  });
  for (let i = lines.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [lines[i], lines[j]] = [lines[j], lines[i]];
  }
  return [...(plan.devices ?? []).map((_, i) => ({ tap: i })), ...lines];
}

/** Случайный: ломаные от залежей куда попало, иногда тап. */
function random(plan: Plan, rnd: () => number): Step[] {
  const from = bottoms(plan);
  const steps: Step[] = [];
  for (let n = 0; n < 6; n++) {
    const devices = plan.devices?.length ?? 0;
    if (devices && rnd() < 0.5) steps.push({ tap: Math.floor(rnd() * devices) });
    let [x, y] = from[Math.floor(rnd() * from.length)];
    const line: [number, number][] = [[x, y]];
    while (y < CAVE) {
      y = Math.min(CAVE + 2, y + 25 + rnd() * 40);
      x = Math.max(8, Math.min(160, x + (rnd() * 2 - 1) * 45));
      line.push([x, y]);
    }
    steps.push(line);
  }
  return steps;
}

/** Одна попытка бота на отдельном участке. */
export function attempt(plan: Plan, bot: Bot, seed = 1): Result {
  const world = new World((i) => (i ? null : plan));
  const s = world.here;
  const rnd = dice(seed);
  if (bot === 'plan') play(world, plan.solution);
  else if (bot === 'shaky') play(world, plan.solution, jitter(rnd, 4));
  else if (bot === 'direct') play(world, direct(plan, rnd), jitter(rnd, 3));
  else play(world, random(plan, rnd));
  // Всё легло и три секунды не движется — дальше ничего не будет.
  let still = 0;
  for (let n = 0; n < STEPS_PER_SECOND * 50 && s.phase === 'play' && still < STEPS_PER_SECOND * 3; n++) {
    world.tick();
    still = s.grid.moved < 2 ? still + 1 : 0;
  }
  const ok = s.phase === 'melt';
  const why = ok ? '' : s.phase === 'play' ? 'застрял' : s.reason;
  const gains = s.gains();
  const dirt = gains.filter((g) => g.n < GAIN.clean).length / gains.length;
  return { ok, clean: ok && !dirt, dug: s.dug, why, dirt };
}

export const rate = (plan: Plan, bot: Bot, tries: number, seed = 1): number => {
  let ok = 0;
  for (let i = 0; i < tries; i++) ok += +attempt(plan, bot, seed * 1000 + i).ok;
  return ok / tries;
};

/** С какого участка бездумная игра уже не должна проходить: 225 и 150 метров. */
export const STRICT = { direct: 9, random: 6 } as const;

export interface Report {
  clean: boolean;
  shaky: number;
  direct: number;
  random: number;
  dug: number;
}

/** Полная проверка участка четырьмя ботами. */
export function inspect(plan: Plan, tries = 20): Report {
  const { clean, dug } = attempt(plan, 'plan');
  return { clean, dug, shaky: rate(plan, 'shaky', tries), direct: rate(plan, 'direct', tries), random: rate(plan, 'random', tries) };
}

/** Что не так с участком номер i по отчёту ботов. Пусто — годен. */
export function faults(r: Report, i: number): string[] {
  const bad: string[] = [];
  if (!r.clean) bad.push('по решению не проходится чисто');
  if (r.shaky < 0.8) bad.push(`неточная рука проходит ${Math.round(r.shaky * 100)} %, нужно 80`);
  if (i >= STRICT.direct && r.direct > 0.5) bad.push(`прямой проходит ${Math.round(r.direct * 100)} %, можно 50`);
  if (i >= STRICT.random && r.random > 0.1) bad.push(`случайный проходит ${Math.round(r.random * 100)} %, можно 10`);
  return bad;
}

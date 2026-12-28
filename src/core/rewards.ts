/** Удержание: сундуки за глубину, награда дня, задания и участок дня. Какой сегодня день, ядру говорят снаружи. */

import { BUILDINGS, INCOME, TOOLS } from './town';

export type Tool = keyof typeof TOOLS;
/** Порядок инструментов в записи ввода. */
export const TOOL_LIST = Object.keys(TOOLS) as Tool[];

export interface Loot {
  coins?: number;
  tools?: Partial<Record<Tool, number>>;
}

/** Сундук стоит через каждые столько участков: это 225 м. */
export const CHEST_EVERY = 9;
const CHESTS: readonly Loot[] = [
  { coins: 20, tools: { prop: 1 } },
  { coins: 20, tools: { charge: 1 } },
  { coins: 30, tools: { pick: 1 } },
  { coins: 30, tools: { charge: 1 } },
  { coins: 40, tools: { pick: 1 } },
  { coins: 60, tools: { prop: 1, charge: 1, pick: 1 } },
];
export const chestLoot = (n: number): Loot => CHESTS[Math.min(n, CHESTS.length - 1)];

/** Награда дня идёт по кругу из семи. Пропущенный день ничего не отнимает: следующая просто ждёт. */
export const GIFTS: readonly Loot[] = [{ coins: 10 }, { coins: 15 }, { tools: { pick: 1 } }, { coins: 15 }, { tools: { prop: 1 } }, { coins: 20 }, { coins: 20, tools: { charge: 1 } }];

/** Участок дня открывается, когда игрок уже знает и люк, и динамит. */
export const DRIFT_FROM = 20;
export const DRIFT_PRIZE = 15;
/** Доска с наградой и заданиями появляется, когда игрок освоился. */
export const BOARD_FROM = 4;

export type Job = 'mine' | 'clean' | 'till' | 'ship' | 'drift';
export interface Task {
  job: Job;
  need: number;
  got: number;
  /** Награду уже забрали. */
  paid?: boolean;
}
export const TASK_PRIZE: Readonly<Record<Job, number>> = { mine: 6, clean: 5, till: 4, ship: 6, drift: 6 };
const STATION = BUILDINGS.findIndex((b) => b.id === 'station');

/** Три задания на день: только то, что сегодня точно можно сделать. left — сколько участков ещё впереди, open — номер текущего с единицы. */
export function tasksFor(day: number, built: readonly number[], open: number, left: number): Task[] {
  const all: Task[] = [];
  const add = (can: boolean, job: Job, need: number): void => void (can && all.push({ job, need, got: 0 }));
  add(left >= 2, 'mine', 2);
  add(built.some((i) => INCOME[i]), 'till', 2);
  add(left >= 1, 'clean', 1);
  add(open >= DRIFT_FROM, 'drift', 1);
  add(built.includes(STATION) && left >= 4, 'ship', 1);
  // Каждый день список начинается с другого места, поэтому наборы не повторяются подряд.
  return all.map((_, i) => all[(i + day) % all.length]).slice(0, 3);
}

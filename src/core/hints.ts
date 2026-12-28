/** Подсказка: что по решению делать дальше. Смотрит только на клетки, поэтому понимает и то, что игрок уже сделал сам. */

import { SPLIT } from './devices';
import { CAVE, type MineSection, type Plan, type Point, type Step } from './mine';
import { DIRT, HARD, STONE, W } from './sand';

/** Ход считается прорытым, если породы на нём осталось не больше такой доли. */
const LEFT = 0.12;

/** Доля ещё не выбитой породы вдоль ломаной. */
function buried(s: MineSection, line: readonly Point[]): number {
  let [rock, all] = [0, 0];
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const n = Math.max(1, Math.round(Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2)));
    for (let k = 0; k < n; k++) {
      const y = Math.floor(ay + ((by - ay) * k) / n);
      if (y < 0 || y >= CAVE) continue;
      const c = s.grid.g[y * W + Math.floor(ax + ((bx - ax) * k) / n)];
      all++;
      rock += +(c === DIRT || c === HARD || c === STONE);
    }
  }
  return all ? rock / all : 0;
}

/**
 * Порядок шагов для того, кто копает не спеша: сначала оба выхода из разделителя, потом ход к нему.
 * Иначе вся руда уйдёт в тот выход, который открыли первым.
 */
function order(plan: Plan): number[] {
  const all = plan.solution.map((_, i) => i);
  for (const d of plan.devices ?? []) {
    if (d.kind !== 'split') continue;
    const near = ([x, y]: Point, from: number, to: number): boolean => Math.abs(x - d.cx) <= SPLIT.half + 4 && y >= d.y + from && y <= d.y + to;
    const line = (i: number): readonly Point[] | null => (Array.isArray(plan.solution[i]) ? (plan.solution[i] as readonly Point[]) : null);
    const into = all.filter((i) => line(i) && near(line(i)!.at(-1)!, -12, SPLIT.axis + 2));
    const out = all.filter((i) => line(i) && !into.includes(i) && near(line(i)![0], SPLIT.axis, SPLIT.h + 12));
    if (!out.length) continue;
    for (const i of into) all.splice(all.indexOf(i), 1);
    all.splice(all.indexOf(out.at(-1)!) + 1, 0, ...into);
  }
  return all;
}

/** Первый несделанный шаг решения или null, если всё сделано. */
export function nextStep(s: MineSection): { step: Exclude<Step, { wait: number }>; i: number } | null {
  const { solution, devices = [] } = s.plan;
  for (const i of order(s.plan)) {
    const step = solution[i];
    if ('wait' in step) continue;
    if ('tap' in step) {
      const d = devices[step.tap];
      const before = d.kind === 'gate' ? +!!d.open : 0;
      if (s.devices[step.tap] === before) return { step, i };
    } else if (buried(s, step) > LEFT) return { step, i };
  }
  return null;
}

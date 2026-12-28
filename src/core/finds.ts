/** Находки: 24 вещи в четырёх наборах, по восемь на зону. Лежат в породе в стороне от верного пути, поэтому за каждой надо свернуть. */

import { BLAST } from './devices';
import { CAVE, SHAFT, build, linesOf, type Plan } from './mine';
import { BRUSH, DIRT, W } from './sand';

export const SETS = [
  { id: 'thing', name: 'Вещи шахтёров', items: ['Карманные часы', 'Разбитый фонарь', 'Старая каска', 'Жестяная кружка', 'Железный ключ', 'Запертый сундучок'] },
  { id: 'relic', name: 'Древности степи', items: ['Золотой гребень', 'Бронзовое зеркало', 'Глиняная амфора', 'Серебряная монета', 'Наконечник стрелы', 'Каменная баба'] },
  { id: 'fossil', name: 'Окаменелости', items: ['Аммонит', 'Трилобит', 'Скелет рыбы', 'Зуб ящера', 'Отпечаток папоротника', 'Муха в янтаре'] },
  { id: 'gem', name: 'Самоцветы', items: ['Рубин', 'Сапфир', 'Изумруд', 'Аметист', 'Топаз', 'Алмаз'] },
] as const;

/** Имя картинки находки → как она называется. Порядок — сверху вниз по шахте. */
export const FINDS: ReadonlyMap<string, string> = new Map(SETS.flatMap(({ id, items }) => items.map((name, i) => [`${id}_${i + 1}`, name] as const)));

/** На каких участках они лежат, считая с единицы. Уроков и испытаний тут нет: там и без находок есть о чём думать. */
export const FIND_SECTIONS = [4, 5, 7, 8, 12, 13, 15, 17, 20, 22, 24, 26, 29, 31, 33, 35, 38, 40, 42, 44, 47, 49, 51, 53] as const;

/** Что лежит на участке n, считая с единицы. */
export const findOf = (n: number): string | null => [...FINDS.keys()][(FIND_SECTIONS as readonly number[]).indexOf(n)] ?? null;

/** Ближайшая к точке точка ломаной и расстояние до неё. */
function nearest(lines: ReturnType<typeof linesOf>, x: number, y: number): [far: number, px: number, py: number] {
  let best: [number, number, number] = [Infinity, 0, 0];
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
      const [dx, dy] = [bx - ax, by - ay];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const [px, py] = [ax + dx * t, ay + dy * t];
      const far = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
      if (far < best[0]) best = [far, px, py];
    }
  }
  return best;
}

/**
 * Место для находки: сплошная порода в 14–32 клетках от верного хода, до неё можно докопаться напрямик.
 * Она не ниже этого хода, иначе в боковой лаз утечёт руда. from — откуда сворачивать.
 */
export function hide(plan: Plan): { cx: number; cy: number; from: [number, number] } | null {
  const { g } = build(plan);
  const lines = linesOf(plan.solution);
  const rock = (x: number, y: number): boolean => x > 3 && x < SHAFT - 3 && y > 3 && y < CAVE - 8 && g[Math.round(y) * W + Math.round(x)] === DIRT;
  let [best, at] = [-1, null as ReturnType<typeof hide>];
  for (let y = 16; y < CAVE - 20; y += 2) {
    for (let x = 14; x < SHAFT - 14; x += 2) {
      const [far, px, py] = nearest(lines, x, y);
      if (far < 14 || far > 32 || y > py + 1) continue;
      if (plan.devices?.some((d) => (d.cx - x) ** 2 + (d.y - y) ** 2 < (BLAST + 10) ** 2)) continue;
      let clear = true;
      for (let a = 0; a < 16 && clear; a++) clear = rock(x + 9 * Math.cos((a * Math.PI) / 8), y + 9 * Math.sin((a * Math.PI) / 8)) && rock(x + 4 * Math.cos((a * Math.PI) / 8), y + 4 * Math.sin((a * Math.PI) / 8));
      const [ux, uy] = [(x - px) / far, (y - py) / far];
      for (let k = BRUSH + 2; k < far && clear; k++) clear = [-BRUSH - 1, 0, BRUSH + 1].every((w) => rock(px + ux * k - uy * w, py + uy * k + ux * w));
      if (!clear) continue;
      // Средняя даль лучше всего, а дальше решает зерно участка.
      const luck = ((Math.imul((x * 73 + y * 151) ^ plan.seed, 0x27d4eb2d) >>> 8) & 1023) / 1023;
      const score = 1 + luck - Math.abs(far - 22) / 20;
      if (score > best) [best, at] = [score, { cx: x, cy: y, from: [Math.round(px), Math.round(py)] }];
    }
  }
  return at;
}

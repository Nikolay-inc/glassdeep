/** Участки из файлов sections/*.json. Номер файла — порядок сверху вниз. */

import { BLAST, HATCH, POCKET, SPLIT } from './devices';
import { FINDS } from './finds';
import { MATERIALS, PARTS } from './materials';
import { CAVE, SHAFT, linesOf, type Plan } from './mine';

const files = import.meta.glob<Plan>('../../sections/*.json', { eager: true, import: 'default' });

/** Ошибки в файле участка словами. Пустой список — всё в порядке. */
export function problems(p: Plan): string[] {
  const bad: string[] = [];
  const need = (ok: boolean, text: string): void => void (ok || bad.push(text));
  need(p.hoppers?.length >= 1 && p.hoppers.length <= 3, 'бункеров должно быть от одного до трёх');
  need(p.hoppers?.some((h) => h.takes === 'coal'), 'нет топки: без угля печь не разгорится');
  need(p.hoppers?.some((h) => h.takes !== 'coal'), 'нечего плавить: только топка');
  need(p.pick > 0, 'не указана прочность кирки');
  need(p.solution?.length > 0, 'нет решения');
  const at = [...(p.hoppers ?? [])].sort((a, b) => a.cx - b.cx);
  at.forEach((h, i) => {
    need(h.cx >= 28 && h.cx <= SHAFT - 28, `бункер ${h.takes} на ${h.cx} не помещается`);
    need(!i || h.cx - at[i - 1].cx >= 55, `бункеры на ${at[i - 1]?.cx} и ${h.cx} стоят внахлёст`);
  });
  for (const h of p.hoppers ?? []) for (const [of] of PARTS[h.takes] ?? []) need(!!h.filled || p.deposits.some((d) => d.of === of), `для бункера ${h.takes} нет залежи`);
  for (const d of p.deposits ?? []) {
    need(MATERIALS.includes(d.of), `неизвестный материал ${d.of}`);
    need(p.hoppers.some((h) => !h.filled && PARTS[h.takes].some(([of]) => of === d.of)), `залежь ${d.of} некуда сыпать`);
  }
  for (const line of linesOf(p.solution ?? [])) for (const [x, y] of line) need(x > 4 && x < SHAFT - 4 && y > 0 && y <= CAVE + 6, `точка решения ${x},${y} вне участка`);
  for (const step of p.solution ?? []) if ('tap' in step) need(!!p.devices?.[step.tap], `в решении тап по устройству ${step.tap}, а его нет`);
  for (const d of p.devices ?? []) {
    if (d.kind === 'gate') {
      need(d.from >= 0 && d.to <= SHAFT && d.cx - HATCH >= d.from && d.cx + HATCH <= d.to, `люк на ${d.cx} шире своего полка`);
      need(d.y - POCKET > 0 && d.y + POCKET < CAVE - 8, `полок на строке ${d.y} не помещается`);
    } else if (d.kind === 'charge') need(d.y - BLAST > 0 && d.y + BLAST < CAVE, `динамит на строке ${d.y} достанет до пещеры`);
    else need(d.cx - SPLIT.half > 4 && d.cx + SPLIT.half < SHAFT - 4 && d.y > 8 && d.y + SPLIT.h < CAVE - 12, `разделитель на ${d.cx},${d.y} не помещается`);
  }
  if (p.find) {
    need(FINDS.has(p.find.of), `неизвестная находка ${p.find.of}`);
    need(p.find.cx > 12 && p.find.cx < SHAFT - 12 && p.find.cy > 12 && p.find.cy < CAVE - 12, `находка на ${p.find.cx},${p.find.cy} у самого края`);
  }
  return bad;
}

export const PLANS: readonly Plan[] = Object.keys(files).sort().map((k) => files[k]);

const days = import.meta.glob<Plan>('../../daily/*.json', { eager: true, import: 'default' });
/** Участки дня: четыре недели по кругу. */
export const DAILY: readonly Plan[] = Object.keys(days).sort().map((k) => days[k]);

/** Участок дня. day — дней с начала 1970 года по местным часам. Список начинается с понедельника, а то был четверг. */
export const dailyAt = (day: number): Plan => DAILY[(day + 3) % DAILY.length];

/** План участка по порядку. Ниже последнего файла — null. */
export const planAt = (i: number): Plan | null => PLANS[i] ?? null;

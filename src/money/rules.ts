/** Правила рекламы без SDK: сколько роликов в день и когда можно показать рекламу между участками. */

/** Ролики по кнопке: починить кирку, удвоить слитки, наполнить кассы домов. */
export type Place = 'mend' | 'twice' | 'rush';
export const PLACES: readonly Place[] = ['mend', 'twice', 'rush'];

const MIN = 60_000;
export const RULES = {
  /** Межуровневая: после этого участка, не чаще раза в gap. */
  from: 10,
  gap: 4 * MIN,
  /** После ролика по кнопке и в начале захода её не бывает. */
  afterVideo: 2 * MIN,
  grace: 3 * MIN,
  /** С какого участка запускать рекламу и спрашивать согласие: раньше окна мешали бы обучению. */
  ask: 5,
  /** Роликов в день. */
  daily: { mend: 5, twice: 5, rush: 2 } as Readonly<Record<Place, number>>,
} as const;

export interface Purse {
  day: number;
  /** Сколько роликов досмотрено сегодня. */
  seen: Partial<Record<Place, number>>;
  /** Когда последний раз смотрели ролик и рекламу между участками, мс. */
  video: number;
  inter: number;
  /** «Без рекламы» по последнему ответу магазина. */
  noAds: boolean;
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export function parsePurse(raw: string | null): Purse {
  let d: Partial<Record<keyof Purse, unknown>> = {};
  try {
    d = JSON.parse(raw ?? '{}') ?? {};
  } catch {
    /* битая запись — считаем с начала */
  }
  const seen = (d.seen ?? {}) as Record<string, unknown>;
  return { day: count(d.day), seen: Object.fromEntries(PLACES.map((p) => [p, count(seen[p])])), video: count(d.video), inter: count(d.inter), noAds: d.noAds === true };
}

/** Сколько роликов ещё можно сегодня. */
export const left = (p: Purse, place: Place, day: number): number => Math.max(0, RULES.daily[place] - (p.day === day ? (p.seen[place] ?? 0) : 0));

export const watched = (p: Purse, place: Place, day: number, now: number): Purse => ({ ...p, day, video: now, seen: { ...(p.day === day ? p.seen : {}), [place]: (p.day === day ? (p.seen[place] ?? 0) : 0) + 1 } });

/** Пора ли показать рекламу между участками. section — номер пройденного с единицы, opened — когда открыли игру. */
export const due = (p: Purse, section: number, now: number, opened: number): boolean =>
  !p.noAds && section >= RULES.from && now - p.inter >= RULES.gap && now - p.video >= RULES.afterVideo && now - opened >= RULES.grace;

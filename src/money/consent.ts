/** Согласие на рекламу и статистику: где оно нужно и что игрок ответил в форме Google. */

/** Пояса Europe/* вне Евросоюза, Британии и Швейцарии. Остальные Europe/* требуют согласия. */
const EUROPE_FREE = new Set(
  'Astrakhan Belgrade Chisinau Istanbul Kaliningrad Kiev Kirov Kyiv Minsk Moscow Podgorica Samara Sarajevo Saratov Simferopol Skopje Tirane Tiraspol Ulyanovsk Uzhgorod Volgograd Zaporozhye'.split(' ').map((c) => `Europe/${c}`),
);
/** Части Евросоюза с поясами вне Europe/*. */
const EU_ELSEWHERE = new Set([
  'Africa/Ceuta', 'America/Cayenne', 'America/Guadeloupe', 'America/Marigot', 'America/Martinique', 'Arctic/Longyearbyen', 'Asia/Famagusta', 'Asia/Nicosia',
  'Atlantic/Azores', 'Atlantic/Canary', 'Atlantic/Jan_Mayen', 'Atlantic/Madeira', 'Atlantic/Reykjavik', 'Indian/Mayotte', 'Indian/Reunion',
]);

/** Нужно ли согласие. Страну берём по часовому поясу. Пояс неизвестен — считаем, что нужно. */
export function needsConsent(zone: string | undefined): boolean {
  if (!zone || !zone.includes('/') || zone.startsWith('Etc/')) return true;
  return zone.startsWith('Europe/') ? !EUROPE_FREE.has(zone) : EU_ELSEWHERE.has(zone);
}

/** Ответ формы Google, как она хранит его на устройстве. */
export interface Tcf {
  /** «0101…»: символ i−1 — согласие на цель i. */
  purposeConsents: string;
  /** 1 — правила Евросоюза действуют, 0 — нет, −1 — форма ещё не спрашивала. */
  gdprApplies: number;
}

/** Можно ли собирать статистику. null — форма об этом ещё не знает. Нужны цели 1 (хранение на устройстве) и 8 (измерение). */
export function statsAllowed({ purposeConsents, gdprApplies }: Tcf): boolean | null {
  if (gdprApplies === 0) return true;
  if (gdprApplies !== 1 || !/^[01]+$/.test(purposeConsents)) return null;
  return purposeConsents[0] === '1' && purposeConsents[7] === '1';
}

/** Не отказался ли игрок от рекламы под него: цели 1, 3 и 4. Отказался — запрос отслеживания на iPhone уже ни к чему. */
export const personal = ({ purposeConsents, gdprApplies }: Tcf): boolean => gdprApplies !== 1 || [0, 2, 3].every((i) => purposeConsents[i] === '1');

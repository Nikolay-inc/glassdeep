/**
 * Аналитика. Игра пишет события через track(), отправляет их «поставщик» — Firebase в приложении (firebase.ts). В браузере
 * ничего никуда не уходит. Для теста на людях есть журнал на самом устройстве (journal.ts), его показывает ?stats=1.
 */

export type Params = Record<string, string | number | boolean>;

/** Все события. Новое сначала сюда: чужое имя не пропустит проверка типов, забытое — tests/stats.test.ts. */
export const EVENTS = {
  session_start: 'игру открыли',
  session_day: 'первый запуск за день: day — который день от установки, с нуля',
  section_start: 'участок открылся: section',
  section_done: 'участок пройден: section, seconds — сколько копали, falls — обвалов, help — вёл ли бригадир, clean — без примесей',
  section_fall: 'обвал: section, reason, seconds — сколько копали к этому времени',
  section_leave: 'игру свернули: section, seconds, place — в шахте или в городе',
  help: 'бригадир повёл по решению: section',
  tool_use: 'свой инструмент: tool, section',
  find: 'находка: name',
  drift_done: 'штрек дня пройден',
  build: 'постройка: building',
  train: 'поезд ушёл с заказом',
  museum_set: 'набор в музее собран: set',
  gift: 'награда дня: day — которая по счёту',
  job: 'задание сдано: job',
  chest: 'сундук открыт',
  ad_video: 'ролик досмотрен: place',
  ad_skip: 'ролик закрыли раньше: place',
  ad_between: 'реклама между участками: section',
  shop_open: 'лавку открыли',
  buy_start: 'нажали цену: good',
  buy_done: 'покупка выдана: good',
  buy_fail: 'не купили: good, reason',
  language: 'язык поменяли: lang',
  picture_lost: 'видеокарта потеряла картинки',
  quality: 'картинка упрощена: level',
} as const;
export type EventName = keyof typeof EVENTS;
export type Provider = (name: EventName, params: Params) => void;

const MAX = 200;
const last: { name: EventName; params: Params }[] = [];
let provider: Provider | null = null;
/** Пока согласие проверяется, события ждут здесь, а не пропадают. */
let waiting: { name: EventName; params: Params }[] | null = [];

/** null — не отправлять: нет согласия или игра в браузере. */
export function setProvider(p: Provider | null): void {
  provider = p;
  if (p) for (const e of waiting ?? []) send(e.name, e.params);
  waiting = null;
}

function send(name: EventName, params: Params): void {
  try {
    provider?.(name, params);
  } catch {
    // Аналитика не мешает игре.
  }
}

export function track(name: EventName, params: Params = {}): void {
  last.push({ name, params });
  if (last.length > MAX) last.shift();
  if (waiting) {
    if (waiting.length < MAX) waiting.push({ name, params });
  } else send(name, params);
}

/** Последние события: для тестов и отладки. */
export const recent = (): readonly { name: EventName; params: Params }[] => last;

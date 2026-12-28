/**
 * Переводы: все тексты игрока лежат по ключам в src/i18n/<язык>.json. Строки — шаблоны с подстановками, множественное
 * число — `{n, plural, one {# монета} few {…} …}` по Intl.PluralRules. Псевдо-язык «qps» для проверки вёрстки:
 * английская строка, длиннее на 40 %, с акцентами и в [скобках]. Перенесено из Hay Wagon.
 */

import en from './en.json';
import ru from './ru.json';

export type StringKey = keyof typeof en;
/** en и ru лежат в основном файле игры, остальные языки загружаются по требованию. */
export const LANGS = [
  'en', 'ru', 'uk', 'de', 'fr', 'es', 'it', 'pt-BR', 'pt-PT', 'pl', 'nl', 'tr', 'cs', 'sk', 'ro', 'hu', 'bg', 'hr', 'sl', 'el', 'sv', 'da', 'nb', 'fi',
  'lt', 'lv', 'et', 'kk', 'uz', 'az', 'ka', 'hy', 'be',
] as const;
export type Lang = (typeof LANGS)[number];
export type Locale = Lang | 'qps';
export const isLang = (s: unknown): s is Lang => typeof s === 'string' && (LANGS as readonly string[]).includes(s);

const TABLES: Partial<Record<Lang, Record<string, string>>> = { en, ru };
const LOADERS = import.meta.glob<{ default: Record<string, string> }>('./*.json');

/** Загрузить таблицу языка — до `setLocale`; не вышло — строки покажутся по-английски. */
export async function loadLang(l: Locale): Promise<void> {
  if (l === 'qps' || TABLES[l]) return;
  const load = LOADERS[`./${l}.json`];
  if (load) TABLES[l] = (await load()).default;
}

let locale: Locale = 'en';

/** Язык системы: первый из предпочтений, который есть в игре (другой pt — бразильский, no/nn — букмол), иначе английский. */
export function systemLang(langs: readonly string[] = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []): Lang {
  for (const raw of langs) {
    const l = raw.toLowerCase().replace('_', '-');
    const p = l.split('-')[0];
    const name = p === 'pt' ? (/-(pt|ao|mz|cv|gw|st|tl|mo)\b/.test(l) ? 'pt-PT' : 'pt-BR') : p === 'no' || p === 'nn' ? 'nb' : p;
    const hit = LANGS.find((x) => x === name);
    if (hit) return hit;
  }
  return 'en';
}

export function setLocale(l: Locale) {
  if (l === locale) return;
  locale = l;
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = l === 'qps' ? 'en' : l;
}

export const getLocale = () => locale;

/** Язык для Intl (псевдо-язык форматирует как английский). */
const intlLang = () => (locale === 'qps' ? 'en' : locale);

const nfCache = new Map<string, Intl.NumberFormat>();
const prCache = new Map<string, Intl.PluralRules>();

/** Число по правилам языка: 1 234 / 1,234. */
export function fmt(n: number): string {
  const l = intlLang();
  let f = nfCache.get(l);
  if (!f) nfCache.set(l, (f = new Intl.NumberFormat(l)));
  return f.format(n);
}

function pluralCat(n: number): string {
  const l = intlLang();
  let r = prCache.get(l);
  if (!r) prCache.set(l, (r = new Intl.PluralRules(l)));
  return r.select(n);
}

export type Params = Record<string, string | number>;

/** Подстановка в шаблон: {name}, {n, plural, one {...} other {...}} (с # — число). Числа форматируются. */
export function format(tpl: string, params: Params = {}): string {
  let out = '';
  let i = 0;
  while (i < tpl.length) {
    const ch = tpl[i];
    if (ch !== '{') {
      out += ch;
      i++;
      continue;
    }
    const end = matchBrace(tpl, i);
    if (end < 0) {
      out += tpl.slice(i);
      break;
    }
    const body = tpl.slice(i + 1, end);
    i = end + 1;
    const m = /^\s*(\w+)\s*(?:,\s*plural\s*,(.*))?$/s.exec(body);
    if (!m) {
      out += `{${body}}`;
      continue;
    }
    const [, name, forms] = m;
    if (forms === undefined) {
      if (!(name in params)) out += `{${name}}`;
      else out += typeof params[name] === 'number' ? fmt(params[name] as number) : String(params[name]);
      continue;
    }
    const n = Number(params[name] ?? 0);
    const options = parseForms(forms);
    const exact = options[`=${n}`];
    const chosen = exact ?? options[pluralCat(n)] ?? options.other ?? '';
    out += format(chosen, params).replace(/#/g, fmt(n));
  }
  return out;
}

function matchBrace(s: string, start: number): number {
  let depth = 0;
  for (let j = start; j < s.length; j++) {
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return j;
  }
  return -1;
}

function parseForms(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < s.length) {
    const m = /^\s*(=?\w+)\s*\{/.exec(s.slice(i));
    if (!m) break;
    const open = i + m[0].length - 1;
    const close = matchBrace(s, open);
    if (close < 0) break;
    out[m[1]] = s.slice(open + 1, close);
    i = close + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Псевдо-язык

const ACCENTS: Record<string, string> = {
  a: 'á', b: 'ƀ', c: 'ç', d: 'ď', e: 'é', f: 'ƒ', g: 'ğ', h: 'ĥ', i: 'í', j: 'ĵ', k: 'ķ', l: 'ĺ', m: 'ɱ', n: 'ñ', o: 'ó', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'ú', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'Á', B: 'Ɓ', C: 'Ç', D: 'Ď', E: 'É', F: 'Ƒ', G: 'Ğ', H: 'Ĥ', I: 'Í', J: 'Ĵ', K: 'Ķ', L: 'Ĺ', M: 'Ṁ', N: 'Ñ', O: 'Ó', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Ú', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
};
const PAD = 'ļőŕéɱ íþšúɱ ďőĺőŕ šíţ áɱéţ çőñšéçţéţúŕ';

/** «Settings» → «[Šéţţíñğš ļőŕé]». */
export function pseudo(s: string): string {
  const extra = Math.ceil(s.length * 0.4);
  return `[${[...s].map((c) => ACCENTS[c] ?? c).join('')} ${PAD.repeat(Math.ceil(extra / PAD.length)).slice(0, Math.max(1, extra - 1))}]`;
}

// ---------------------------------------------------------------------------
// Перевод

/** Текст по ключу с подстановкой параметров. */
export function t(key: StringKey, params: Params = {}): string {
  return tk(key, params);
}

/** То же для ключей, собранных из данных: `b_${id}`. */
export function tk(key: string, params: Params = {}): string {
  const lang: Lang = locale === 'qps' ? 'en' : locale;
  const found = TABLES[lang]?.[key] ?? en[key as StringKey];
  const raw = found ?? key;
  let out = format(raw, params);
  if (locale === 'qps') out = pseudo(out);
  return out;
}

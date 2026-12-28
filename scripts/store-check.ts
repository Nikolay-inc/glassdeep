/** npm run store-check [-- de fr] — тексты для магазинов в docs/store: все поля на месте и влезают в лимиты App Store и Google Play. */

import { existsSync, readFileSync } from 'node:fs';
import { LANGS } from '../src/i18n';

const LIMITS = { name: 30, subtitle: 30, short: 80, promo: 170, keywords: 100, full: 4000 } as const;
const only = process.argv.slice(2);
const errors: string[] = [];
const bullets = (s: string): number => s.split('•').length;
const read = (l: string): Record<string, string> => JSON.parse(readFileSync(`docs/store/${l}.json`, 'utf8'));
const base = read('en');
let n = 0;
for (const l of LANGS) {
  if (only.length && !only.includes(l)) continue;
  if (!existsSync(`docs/store/${l}.json`)) {
    errors.push(`${l}: нет файла`);
    continue;
  }
  n++;
  const d = read(l);
  if (Object.keys(d).join() !== Object.keys(LIMITS).join()) errors.push(`${l}: поля ${Object.keys(d).join()} вместо ${Object.keys(LIMITS).join()}`);
  for (const [k, max] of Object.entries(LIMITS)) {
    const size = [...(d[k] ?? '')].length;
    if (!size || size > max) errors.push(`${l}: ${k} — ${size} из ${max}`);
  }
  if (!d.name?.startsWith('Glassdeep: ')) errors.push(`${l}: name без «Glassdeep: »`);
  if (/,\s/.test(d.keywords ?? '')) errors.push(`${l}: в keywords пробел после запятой`);
  if (d.full && (bullets(d.full) !== bullets(base.full) || d.full.split('\n\n').length !== base.full.split('\n\n').length)) errors.push(`${l}: в full другое число абзацев или пунктов`);
}
console.log(errors.length ? errors.join('\n') : `Тексты магазинов в порядке: ${n} яз. ✓`);
process.exit(errors.length ? 1 : 0);

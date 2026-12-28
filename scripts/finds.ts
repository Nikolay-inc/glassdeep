/** npm run finds: прячет находки в готовых участках. Клетки и решение не меняются, правится одна строка файла. */
import { readFileSync, writeFileSync } from 'node:fs';
import { FIND_SECTIONS, FINDS, findOf, hide } from '../src/core/finds';
import type { Plan } from '../src/core/mine';

for (const n of FIND_SECTIONS) {
  const file = `sections/${String(n).padStart(2, '0')}.json`;
  const text = readFileSync(file, 'utf8').replace(/^ {2}"find": .*\n/m, '');
  const of = findOf(n)!;
  const spot = hide(JSON.parse(text) as Plan);
  if (!spot) {
    console.log(`${n}  нет места для «${FINDS.get(of)}»`);
    process.exitCode = 1;
    continue;
  }
  writeFileSync(file, text.replace(/^ {2}"solution":/m, `  "find": { "of": "${of}", "cx": ${spot.cx}, "cy": ${spot.cy} },\n  "solution":`));
  console.log(`${n}  ${FINDS.get(of)}: ${spot.cx},${spot.cy}, свернуть на ${spot.from.join()}`);
}

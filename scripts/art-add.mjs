// npm run art:add -- <файл> <имя из ART.md>
//
// Принимает картинку владельца: копирует оригинал в art-src/raw/, вырезает по типу из ART.md в art-src/cut/,
// пересобирает public/art/ и ставит галочку. Исходный файл не трогает. Образцы ref_* уходят в docs/art-ref/.
// Перед запуском посмотри на картинку глазами: тот ли предмет, ракурс и фон (PLAN.md, «Приём картинок»).

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { artList, tick } from './art-list.mjs';
import { build } from './art.mjs';
import { cut } from './cut.mjs';

const [file, name] = process.argv.slice(2);
const list = artList();
const stop = (text) => {
  console.error(text);
  process.exit(1);
};
if (!file || !name) stop('Нужны файл и имя: npm run art:add -- ~/Downloads/картинка.jpg hopper');
if (!existsSync(file)) stop(`Нет файла ${file}`);
const entry = list.find((e) => e.name === name);
if (!entry) stop(`В ART.md нет картинки «${name}». Есть: ${list.map((e) => e.name).join(', ')}`);

// Сначала читаем: файл может лежать в той же папке raw, которую мы ниже чистим.
const original = readFileSync(file);
const ext = extname(file).toLowerCase().replace('.jpeg', '.jpg');
if (name.startsWith('ref_')) {
  mkdirSync('docs/art-ref', { recursive: true });
  writeFileSync(join('docs/art-ref', name + ext), original);
  tick(name);
  console.log(`${name}: образец лежит в docs/art-ref/`);
  process.exit(0);
}

let parts;
try {
  parts = await cut(file, entry.type, name, entry.parts);
} catch (e) {
  stop(`${name}: ${e.message}. Картинка не принята, в папках ничего не изменилось.`);
}
for (const dir of ['art-src/raw', 'art-src/cut']) mkdirSync(dir, { recursive: true });
for (const other of ['.jpg', '.png', '.webp']) rmSync(join('art-src/raw', name + other), { force: true });
writeFileSync(join('art-src/raw', name + ext), original);
for (const p of parts) {
  writeFileSync(join('art-src/cut', `${p.name}.png`), p.data);
  console.log(`вырезано: ${p.name}`);
}
await build();
tick(name);

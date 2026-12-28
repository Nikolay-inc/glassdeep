// Ужимает временные замены до размера, который берёт игра, чтобы не раздувать репозиторий.
// Запуск после любого скрипта замен: node scripts/stub/shrink.mjs [начало имени…]. Без имён — все.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { rule } from '../art.mjs';

const DIR = 'art-src/stub';
const { sizes } = JSON.parse(readFileSync('art-src/screen.json', 'utf8'));
const only = process.argv.slice(2);
const files = readdirSync(DIR).filter((f) => f.endsWith('.png') && (!only.length || only.some((n) => f.startsWith(n))));
let [before, after] = [0, 0];
for (const name of new Set(files.map((f) => f.split('.')[0]))) {
  const r = rule(sizes, name);
  const main = await sharp(`${DIR}/${name}.png`).metadata();
  // Запас в десятую долю: повторное уменьшение не должно мылить.
  const need = r.tile ? (name.startsWith('pile') ? 512 : 1024) / Math.min(main.width, main.height) : ((r.w ? r.w / main.width : r.h / main.height) * 12) * 1.1;
  const k = Math.min(1, need);
  for (const f of files.filter((f) => f.split('.')[0] === name)) {
    const old = readFileSync(`${DIR}/${f}`);
    const made = await sharp(old).resize(Math.round(main.width * k), Math.round(main.height * k), { fit: 'fill' }).png({ compressionLevel: 9 }).toBuffer();
    before += old.length;
    after += Math.min(old.length, made.length);
    if (made.length < old.length) writeFileSync(`${DIR}/${f}`, made);
  }
}
console.log(`${(before / 1048576).toFixed(1)} → ${(after / 1048576).toFixed(1)} МБ`);

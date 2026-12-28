// Список картинок из ART.md: имя, тип вырезания, пропорции, имена предметов на листе.

import { readFileSync, writeFileSync } from 'node:fs';

const LINE = /^- \[( |x)\] \*\*(\w+)\*\* · `(\w+)` · (\S+) · (.+)$/;

/** «lump_coal_1..6» → шесть имён, «a, b, c» → три. */
function names(text) {
  return text.split(',').flatMap((part) => {
    const s = part.trim();
    const m = /^(.*?)(\d+)\.\.(\d+)$/.exec(s);
    if (!m) return s ? [s] : [];
    return Array.from({ length: m[3] - m[2] + 1 }, (_, i) => `${m[1]}${+m[2] + i}`);
  });
}

export function artList(file = 'ART.md') {
  return readFileSync(file, 'utf8').split('\n').flatMap((line) => {
    const m = LINE.exec(line);
    if (!m) return [];
    const [about, sheet] = m[5].split(' · нарезать: ');
    return [{ done: m[1] === 'x', name: m[2], type: m[3], ratio: m[4], about, parts: sheet ? names(sheet) : [] }];
  });
}

/** Ставит галочку у принятой картинки. */
export function tick(name, file = 'ART.md') {
  const text = readFileSync(file, 'utf8');
  writeFileSync(file, text.replace(`- [ ] **${name}** ·`, `- [x] **${name}** ·`));
}

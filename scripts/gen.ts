/** npm run gen -- 13 15-18: собирает участки по рецептам и пишет их в sections/. Без номеров — все, что есть в рецептах. 101-128 — участки дня в daily/. */
import { existsSync, writeFileSync } from 'node:fs';
import { attempt, faults, inspect, rate, STRICT } from '../src/core/bots';
import { blocked, misses, pickFor, sketch } from '../src/core/generate';
import { findOf, hide } from '../src/core/finds';
import { linesOf, type Plan } from '../src/core/mine';
import { problems } from '../src/core/sections';
import { numbers, pool, single } from './pool';
import { DAILY, RECIPES } from './recipes';

/** Сколько искать, мс, и сколько годных сравнить. */
const LIMIT = 40_000;
const ENOUGH = 6;

/** Чем участок интереснее: перекрытые прямые пути и повороты, но без лишней ломаности. */
const taste = (p: Plan): number => blocked(p) + Math.min(9, linesOf(p.solution).reduce((n, l) => n + l.length - 2, 0)) * 0.12;

/** JSON, где точки и бункеры стоят в одну строку: так файл можно читать и править руками. */
function print(p: Plan & { note: string }): string {
  const flat = (v: unknown): string => JSON.stringify(v).replace(/([,:])/g, '$1 ').replace(/([{])/g, '$1 ').replace(/([}])/g, ' $1');
  const rows = (list: readonly unknown[]): string => (list.length ? `[\n${list.map((v) => `    ${flat(v)}`).join(',\n')}\n  ]` : '[]');
  return `{\n${Object.entries(p).map(([k, v]) => `  "${k}": ${Array.isArray(v) ? rows(v) : typeof v === 'object' ? flat(v) : JSON.stringify(v)}`).join(',\n')}\n}\n`;
}

const one = single();
if (one === null) {
  const args = process.argv.slice(2).filter((a) => /^\d/.test(a));
  const list = numbers(args, Object.keys(args.length ? { ...RECIPES, ...DAILY } : RECIPES).map(Number));
  let bad = 0;
  await pool('scripts/gen.ts', list, (n, line) => {
    console.log(`${String(n).padStart(2)}  ${line}`);
    if (line.startsWith('нет')) bad++;
  });
  if (bad) process.exitCode = 1;
} else {
  const { note, ...recipe } = RECIPES[one] ?? DAILY[one];
  const t0 = performance.now();
  const found: { plan: Plan; score: number }[] = [];
  let seed = one * 10_000;
  let made = 0;
  for (; performance.now() - t0 < LIMIT && found.length < ENOUGH; seed++) {
    const raw = sketch(recipe, seed);
    if (!raw) continue;
    made++;
    const a = attempt(raw, 'plan');
    if (!a.clean) continue;
    const plan = { ...raw, pick: pickFor(a.dug, recipe.effort) };
    // Быстрый отсев, полная проверка — у победителя.
    if (problems(plan).length || rate(plan, 'shaky', 8) < 0.99) continue;
    if (one > STRICT.direct && rate(plan, 'direct', 8) > 0.3) continue;
    if (one > STRICT.random && rate(plan, 'random', 10) > 0) continue;
    found.push({ plan, score: taste(plan) });
  }
  found.sort((a, b) => b.score - a.score);
  let line = `нет: попыток ${seed - one * 10_000}, собрано ${made}, ${JSON.stringify(misses)}`;
  for (const { plan, score } of found) {
    // Столько же попыток, сколько у verify, и с запасом: на границе участок то годен, то нет.
    const r = inspect(plan, 40);
    if (faults(r, one - 1).length || r.shaky < 0.9 || (one > STRICT.direct && r.direct > 0.35)) continue;
    const file = one > 100 ? `daily/${String(one - 100).padStart(2, '0')}.json` : `sections/${String(one).padStart(2, '0')}.json`;
    const was = existsSync(file) ? 'заменён' : 'создан';
    const { seed: grain, hoppers, deposits, boulders, bands, devices, solution, pick } = plan;
    const of = findOf(one);
    const spot = of ? hide(plan) : null;
    if (of && !spot) continue;
    writeFileSync(file, print({ note, seed: grain, hoppers, deposits, boulders, ...(bands ? { bands } : {}), ...(devices ? { devices } : {}), ...(of && spot ? { find: { of, cx: spot.cx, cy: spot.cy } } : {}), solution, pick }));
    line = `${was}, выбран из ${found.length}, оценка ${score.toFixed(1)}, неточный ${r.shaky * 100} %, прямой ${r.direct * 100} %, случайный ${r.random * 100} %, ${((performance.now() - t0) / 1000).toFixed(0)} с`;
    break;
  }
  console.log(line);
}

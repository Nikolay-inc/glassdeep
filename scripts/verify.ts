/** npm run verify -- 10-18: четыре бота играют участки из sections/. Ошибка, если хоть один не годен. */
import { faults, inspect, type Report } from '../src/core/bots';
import { PLANS, problems } from '../src/core/sections';
import { numbers, pool, single } from './pool';

const TRIES = 40;
const one = single();
if (one !== null) console.log(JSON.stringify(inspect(PLANS[one - 1], TRIES)));
else {
  const list = numbers(process.argv.slice(2).filter((a) => /^\d/.test(a)), PLANS.map((_, i) => i + 1));
  const lines = new Map<number, string>();
  let bad = 0;
  const pc = (v: number): string => `${Math.round(v * 100)} %`.padStart(6);
  await pool('scripts/verify.ts', list, (n, line) => {
    const r = JSON.parse(line) as Report;
    const wrong = [...problems(PLANS[n - 1]), ...faults(r, n - 1)];
    bad += +!!wrong.length;
    const left = `${Math.round((1 - r.dug / PLANS[n - 1].pick) * 100)} %`.padStart(5);
    lines.set(n, `${String(n).padStart(3)} ${String(n * 25).padStart(5)} м  ${r.clean ? '  да' : ' НЕТ'} ${pc(r.shaky)} ${pc(r.direct)}  ${pc(r.random)}   ${left}  ${wrong.join('; ')}`);
  });
  console.log('  №  глубина чисто неточн прямой случайн  кирка');
  for (const n of list) console.log(lines.get(n));
  console.log(bad ? `Не годны: ${bad}` : `Все ${list.length} годны.`);
  if (bad) process.exitCode = 1;
}

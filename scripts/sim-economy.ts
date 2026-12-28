/**
 * npm run sim-economy — три игрока проходят 54 участка за 14 дней: чистый, с неточной рукой и неряха,
 * у которого каждый третий бункер с грязью. Неточного играет бот на настоящих участках. Ошибка, если постройка опаздывает или монеты копятся без дела.
 */
import { attempt, dice } from '../src/core/bots';
import { PLANS, planAt } from '../src/core/sections';
import { BOARD_FROM, TOOL_LIST } from '../src/core/rewards';
import { BUILDINGS, INCOME, TOOLS } from '../src/core/town';
import { World } from '../src/core/world';
import { pool, single } from './pool';

const TRIES = 8;
/** Сколько раз проигрываем две недели за каждого: судим по девяти из десяти. */
const LIVES = 40;
const DAYS = 14;
/** Во сколько игрок открывает игру. */
const VISITS = [8, 13, 20];
/** На сколько участков может опоздать постройка. */
const LATE = { clean: 0, shaky: 2, messy: 3 } as const;
/** Доля грязных бункеров у неряхи. */
const MESS = 0.35;
/** Больше стольких инструментов в кошельке — монеты лежат без дела. */
const IDLE = 10;

type Hand = keyof typeof LATE;
/** Попытки неточной руки на участке: доля грязных бункеров или обвал. */
type Melts = (number | null)[];

interface Row {
  day: number;
  section: number;
  coins: number;
  built: number;
}

/** Сколько участков пройдёт игрок за каждый из заходов: в первые дни больше. */
function pace(): number[] {
  const visits = DAYS * VISITS.length;
  const weight = Array.from({ length: visits }, (_, i): number => (i < 3 ? 3 : i < 9 ? 1.6 : 1));
  const all = weight.reduce((a, b) => a + b);
  let [sum, done] = [0, 0];
  return weight.map((v) => {
    sum += v;
    const to = Math.round((sum / all) * PLANS.length);
    const n = to - done;
    done = to;
    return n;
  });
}

function play(hand: Hand, melts: Melts[], seed: number): { late: number[]; rows: Row[]; earned: number; from: Record<string, number>; spent: number; tools: number; peak: number; orders: number } {
  const w = new World(planAt);
  const rnd = dice(seed);
  const late = BUILDINGS.map(() => Infinity);
  const rows: Row[] = [];
  let [earned, spent, tools, peak, orders, clock] = [0, 0, 0, 0, 0, 0];
  /** Откуда пришли монеты. */
  const from: Record<string, number> = { дома: 0, поезда: 0, музей: 0, сундуки: 0, доска: 0, штрек: 0 };
  const mean = Object.values(TOOLS).reduce((a, t) => a + t.price, 0) / Object.keys(TOOLS).length;
  const town = (): void => {
    BUILDINGS.forEach((b, i) => {
      if (w.build(i)) late[i] = w.current + 1 + +w.here.won - b.from;
    });
    for (const i of Object.keys(INCOME).map(Number)) from.дома += w.collect(i);
    for (const i of w.berths.keys()) {
      const pay = w.ship(i);
      from.поезда += pay;
      orders += +!!pay;
    }
    for (let s = 0; s < 4; s++) from.музей += w.claim(s);
    while (w.chest >= 0) from.сундуки += w.openChest()!.coins ?? 0;
    if (w.current + 1 >= BOARD_FROM) {
      from.доска += w.takeGift()?.coins ?? 0;
      w.tasks.forEach((_, i) => (from.доска += w.reward(i)));
    }
  };
  const buy = (): void => {
    // Сперва в дело идёт то, что подарили.
    const gift = TOOL_LIST.find((t) => w.tools[t]);
    if (gift) {
      w.tools[gift]!--;
      return;
    }
    const can = Object.values(TOOLS).filter((t) => w.current + 1 >= t.from && t.price <= w.coins);
    if (!can.length) return;
    const t = can[Math.floor(rnd() * can.length)];
    w.coins -= t.price;
    spent += t.price;
    tools++;
  };
  /** Участок пройден: слитки уезжают так же, как в игре. */
  const melt = (dirt: number): void => {
    const s = w.here;
    for (const h of s.hoppers) h.bad = rnd() < dirt ? h.need : 0;
    s.won = true;
    (w as unknown as { on(e: object): void }).on({ type: 'done', section: s.index, first: true });
  };
  const speed = pace();
  for (let v = 0; v < speed.length; v++) {
    const day = Math.floor(v / VISITS.length);
    const at = (day * 24 + VISITS[v % VISITS.length]) * 3600;
    if (v) w.pass(at - clock);
    clock = at;
    w.dawn(day + 1);
    town();
    // Штрек дня проходят один раз за день, вечером.
    if (v % VISITS.length === 2 && w.drifts && w.enter()) {
      const before = w.coins;
      w.setAwake(w.current, w.current);
      w.here.fillAndMelt();
      while (w.here.phase !== 'done') w.tick();
      w.leave();
      from.штрек += w.coins - before;
      town();
    }
    for (let k = 0; k < speed[v] && !w.here.won; k++) {
      const n = w.current;
      const row = melts[n];
      // Инструмент берут на трудном участке, а после обвала — почти всегда.
      const hard = row.some((m) => m === null);
      if (rnd() < (hard ? 0.8 : 0.45)) buy();
      // Чем толще кошелёк, тем охотнее берут второй, просто для удобства.
      if (rnd() < Math.min(0.9, w.coins / 700)) buy();
      let dirt = hand === 'clean' ? 0 : hand === 'messy' ? MESS : row[Math.floor(rnd() * row.length)];
      if (dirt === null) {
        if (rnd() < 0.7) buy();
        dirt = row.find((m) => m !== null) ?? 0;
      }
      melt(dirt);
      w.pass(150);
      clock += 150;
      town();
    }
    peak = Math.max(peak, w.coins / mean);
    if (v % VISITS.length === VISITS.length - 1) rows.push({ day: day + 1, section: w.current + 1, coins: w.coins, built: w.built.length });
  }
  earned = Object.values(from).reduce((a, b) => a + b);
  if (late.includes(Infinity)) from.нехватка = JSON.stringify(w.stock) as unknown as number;
  return { late, rows, earned, from, spent, tools, peak, orders };
}

const one = single();
if (one !== null) {
  const plan = PLANS[one - 1];
  const melts: Melts = Array.from({ length: TRIES }, (_, i) => {
    const r = attempt(plan, 'shaky', 7000 + i);
    return r.ok ? r.dirt : null;
  });
  console.log(JSON.stringify(melts));
} else {
  const melts: Melts[] = [];
  await pool('scripts/sim-economy.ts', PLANS.map((_, i) => i + 1), (n, line) => void (melts[n - 1] = JSON.parse(line)));
  const wrong: string[] = [];
  for (const [hand, name] of [['clean', 'Чистый игрок'], ['shaky', 'Неточный игрок'], ['messy', 'Неряха']] as const) {
    const lives = Array.from({ length: LIVES }, (_, i) => play(hand, melts, i + 1));
    /** Значение, хуже которого только один из десяти. */
    const nine = (of: (l: (typeof lives)[number]) => number): number => lives.map(of).sort((a, b) => a - b)[Math.floor(LIVES * 0.9) - 1];
    console.log(`\n${name}`);
    console.log('  постройка            с участка  опоздание');
    BUILDINGS.forEach((b, i) => {
      const late = nine((l) => l.late[i]);
      const bad = late > LATE[hand];
      if (bad) wrong.push(`${name}: ${b.name} — ${late === Infinity ? 'не построена' : `опоздала на ${late}`}`);
      console.log(`  ${b.name.padEnd(22)} ${String(b.from).padStart(5)} ${(late === Infinity ? 'нет' : String(late)).padStart(9)}${bad ? '  !' : ''}`);
    });
    const [one] = lives;
    console.log('  день  участок  монеты  построек');
    for (const d of one.rows) console.log(`  ${String(d.day).padStart(4)} ${String(d.section).padStart(8)} ${String(d.coins).padStart(7)} ${String(d.built).padStart(9)}`);
    const peak = nine((l) => l.peak);
    const tools = -nine((l) => -l.tools);
    console.log(`  ${Object.entries(one.from).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    console.log(`  заработал ${one.earned}, потратил ${one.spent}, инструментов ${one.tools}, поездов ${one.orders}; в кошельке бывало до ${peak.toFixed(1)} инструментов`);
    if (peak > IDLE) wrong.push(`${name}: монеты копятся, до ${peak.toFixed(1)} инструментов`);
    if (tools < PLANS.length / 3) wrong.push(`${name}: денег мало, всего ${tools} инструментов`);
  }
  console.log(wrong.length ? `\nНе сходится:\n${wrong.map((s) => `  ${s}`).join('\n')}` : '\nЭкономика сходится.');
  if (wrong.length) process.exitCode = 1;
}

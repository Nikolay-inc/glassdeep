/**
 * Журнал на устройстве: сколько копали каждый участок, сколько было обвалов и почему, где закрывали игру. Никуда не уходит.
 * Каждый новый мир (?new=1) — новый игрок, поэтому после теста на людях один телефон показывает всех сразу.
 */

import type { Reason } from '../core/mine';
import { DAYS, STATS, disk } from '../disk';
import { today } from '../storage';
import { track } from '.';

export const REASONS: readonly Reason[] = ['short', 'spoiled', 'pick', 'button'];
/** Помним стольких последних игроков. */
const PLAYERS = 30;

export interface Row {
  seconds: number;
  /** Обвалы по причинам, в порядке REASONS. */
  falls: number[];
  /** Бригадир вёл по решению. */
  help: boolean;
  /** Сколько раз закрывали игру на этом участке. */
  leaves: number;
  done: boolean;
}
/** Номер участка с единицы → что на нём было. */
export type Player = Record<number, Row>;

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export function parsePlayers(raw: string | null): Player[] {
  try {
    const d: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(d)) return [];
    return d.map((p) =>
      Object.fromEntries(
        Object.entries((p ?? {}) as Record<string, Partial<Row>>)
          .filter(([n, r]) => Number(n) > 0 && r)
          .map(([n, r]) => [n, { seconds: num(r.seconds), falls: REASONS.map((_, i) => num(r.falls?.[i])), help: r.help === true, leaves: num(r.leaves), done: r.done === true }]),
      ),
    );
  } catch {
    return [];
  }
}

export const falls = (r: Row): number => r.falls.reduce((a, b) => a + b, 0);

export class Journal {
  constructor(readonly players: Player[]) {}

  static open(): Journal {
    return new Journal(parsePlayers(disk.read(STATS)));
  }

  /** Сел следующий игрок. */
  next(): void {
    if (this.players.length && !Object.keys(this.players.at(-1)!).length) return;
    this.players.push({});
    this.players.splice(0, this.players.length - PLAYERS);
  }

  row(section: number): Row {
    if (!this.players.length) this.players.push({});
    return (this.players.at(-1)![section] ??= { seconds: 0, falls: REASONS.map(() => 0), help: false, leaves: 0, done: false });
  }

  keep(): void {
    for (const p of this.players) for (const r of Object.values(p)) r.seconds = Math.round(r.seconds);
    disk.write(STATS, JSON.stringify(this.players));
  }
}

export interface Line {
  section: number;
  /** Сколько игроков сюда дошли, прошли дальше и остановились здесь. */
  came: number;
  done: number;
  stopped: number;
  /** Медиана времени и обвалов на игрока. */
  seconds: number;
  falls: number;
  /** Самая частая причина обвала. */
  reason: Reason | null;
  help: number;
}

const middle = (list: number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** Сводка по участкам. Остановился — это последний участок игрока, который он не прошёл. */
export function summary(players: readonly Player[]): Line[] {
  const all = [...new Set(players.flatMap((p) => Object.keys(p).map(Number)))].sort((a, b) => a - b);
  return all.map((section) => {
    const here = players.filter((p) => p[section]);
    const rows = here.map((p) => p[section]);
    const why = REASONS.map((_, i) => rows.reduce((n, r) => n + r.falls[i], 0));
    const most = Math.max(...why);
    return {
      section,
      came: rows.length,
      done: rows.filter((r) => r.done).length,
      stopped: here.filter((p) => !p[section].done && Math.max(...Object.keys(p).map(Number)) === section).length,
      seconds: middle(rows.map((r) => r.seconds)),
      falls: middle(rows.map(falls)),
      reason: most ? REASONS[why.indexOf(most)] : null,
      help: rows.filter((r) => r.help).length,
    };
  });
}

/** Таблица для вставки в Google Таблицы: строка — один участок одного игрока. */
export const table = (players: readonly Player[]): string =>
  [['player', 'section', 'seconds', ...REASONS, 'help', 'leaves', 'done'], ...players.flatMap((p, i) => Object.entries(p).map(([n, r]) => [i + 1, n, Math.round(r.seconds), ...r.falls, Number(r.help), r.leaves, Number(r.done)]))].map((r) => r.join('\t')).join('\n');

/** Игру открыли. Первый раз за день — ещё и какой это день от установки: так видно, на какой день уходят. */
export function sessionStart(day = today()): void {
  track('session_start');
  const [first, last] = (disk.read(DAYS) ?? `${day},-1`).split(',').map(Number);
  if (last === day) return;
  const from = Number.isFinite(first) ? Math.min(first, day) : day;
  disk.write(DAYS, `${from},${day}`);
  track('session_day', { day: day - from });
}

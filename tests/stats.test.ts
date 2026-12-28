import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { World } from '../src/core/world';
import { EVENTS, recent, setProvider, track } from '../src/stats';
import { toFirebase } from '../src/stats/firebase';
import { Journal, parsePlayers, summary, table, type Player, type Row } from '../src/stats/journal';
import { Watch } from '../src/stats/watch';

const row = (r: Partial<Row>): Row => ({ seconds: 0, falls: [0, 0, 0, 0], help: false, leaves: 0, done: false, ...r });
/** Участок живёт сам: шаги до нужного события. */
const run = (w: World, watch: Watch, seconds: number): void => {
  for (let i = 0; i < seconds * 240; i++) {
    w.tick();
    for (const e of w.takeEvents()) watch.on(e);
  }
};

describe('аналитика', () => {
  it('каждое событие из таблицы где-то пишется', () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
    const code = walk('src').filter((f) => f.endsWith('.ts') && !f.endsWith('stats/index.ts')).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(Object.keys(EVENTS).filter((e) => !new RegExp(`track\\([^)]*'${e}'`).test(code))).toEqual([]);
    for (const e of Object.keys(EVENTS)) expect(e).toMatch(/^[a-z][a-z_]{1,39}$/);
  });

  it('до ответа о согласии события ждут, после отказа не уходят', () => {
    const got: string[] = [];
    track('chest');
    setProvider((name) => got.push(name));
    expect(got).toContain('chest');
    setProvider(null);
    track('train');
    setProvider((name) => got.push(name));
    expect(got).not.toContain('train');
    setProvider(() => {
      throw new Error('SDK');
    });
    expect(() => track('train')).not.toThrow();
    setProvider(null);
  });

  it('Firebase не понимает флагов и длинных строк', () => {
    expect(toFirebase('session_start', {})).toBeNull();
    expect(toFirebase('section_done', { clean: true, section: 3 })).toEqual({ name: 'section_done', params: { clean: 1, section: 3 } });
    expect(toFirebase('build', { building: 'x'.repeat(200) })!.params.building).toHaveLength(100);
  });

  it('обвал и плавка попадают в журнал, время без касаний не идёт', () => {
    const w = new World();
    const j = new Journal([]);
    const watch = new Watch(w, j);
    for (let i = 0; i < 100; i++) watch.update(1, { mine: true, help: false });
    expect(j.row(1).seconds).toBeLessThan(31);
    watch.touch();
    watch.update(1, { mine: false, help: true });
    w.collapse();
    run(w, watch, 6);
    expect(j.row(1)).toMatchObject({ falls: [0, 0, 0, 1], help: true, done: false });
    watch.leave('mine');
    expect(j.row(1).leaves).toBe(1);
    w.here.fillAndMelt();
    run(w, watch, 6);
    watch.update(0.1, { mine: true, help: false });
    expect(j.row(1).done).toBe(true);
    expect(Object.keys(j.players[0])).toEqual(['1', '2']);
    const names = recent().map((e) => e.name);
    for (const n of ['section_fall', 'section_leave', 'help', 'section_done']) expect(names).toContain(n);
    expect(recent().filter((e) => e.name === 'section_start').map((e) => e.params.section)).toEqual([1, 2]);
  });

  it('сводка показывает, где застряли и где остановились', () => {
    const players: Player[] = [
      { 1: row({ seconds: 20, done: true }), 2: row({ seconds: 90, falls: [3, 0, 1, 0], help: true }) },
      { 1: row({ seconds: 30, done: true }), 2: row({ seconds: 40, falls: [2, 0, 0, 0], done: true }), 3: row({ seconds: 5 }) },
      { 1: row({ seconds: 25, done: true }), 2: row({ seconds: 50, falls: [0, 1, 0, 0], done: true }), 3: row({ seconds: 9 }) },
    ];
    expect(summary(players)).toEqual([
      { section: 1, came: 3, done: 3, stopped: 0, seconds: 25, falls: 0, reason: null, help: 0 },
      { section: 2, came: 3, done: 2, stopped: 1, seconds: 50, falls: 2, reason: 'short', help: 1 },
      { section: 3, came: 2, done: 0, stopped: 2, seconds: 9, falls: 0, reason: null, help: 0 },
    ]);
    expect(table(players).split('\n')).toHaveLength(9);
    expect(parsePlayers(JSON.stringify(players))).toEqual(players);
  });

  it('битый журнал не мешает игре, новый игрок пишется отдельно', () => {
    expect(parsePlayers('{')).toEqual([]);
    expect(parsePlayers('[{"1":{"seconds":"x","falls":[2]},"y":1},null]')).toEqual([{ 1: row({ falls: [2, 0, 0, 0] }) }, {}]);
    const j = new Journal([]);
    j.next();
    j.next();
    expect(j.players).toHaveLength(1);
    j.row(1).done = true;
    for (let i = 0; i < 40; i++) {
      j.next();
      j.row(1);
    }
    expect(j.players).toHaveLength(30);
  });
});

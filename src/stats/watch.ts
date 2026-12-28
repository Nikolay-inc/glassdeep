/** Наблюдатель: смотрит на события шахты и пишет их в журнал и в аналитику. На игру не влияет. */

import { GAIN, type MineEvent } from '../core/mine';
import type { World } from '../core/world';
import { track } from '.';
import { REASONS, falls, type Journal } from './journal';

/** Дольше этого без касаний — игрок отошёл, время не идёт. */
const AWAY = 30;

export class Watch {
  private section = 0;
  private idle = 0;

  constructor(private readonly world: World, private readonly journal: Journal) {}

  /** mine — на экране шахта и её ничто не закрывает, help — бригадир ведёт по решению. */
  update(dt: number, { mine, help }: { mine: boolean; help: boolean }): void {
    const { world, journal } = this;
    if (world.drift) return;
    const n = world.current + 1;
    if (n !== this.section) {
      // Первый кадр после запуска: участок мог быть начат раньше.
      if (!this.section ? world.here.dug === 0 && !journal.players.at(-1)?.[n] : true) track('section_start', { section: n });
      this.section = n;
      journal.row(n);
      this.idle = 0;
    }
    if (world.here.won) return;
    this.idle += dt;
    const row = journal.row(n);
    if (mine && this.idle < AWAY) row.seconds += dt;
    if (help && !row.help) {
      row.help = true;
      track('help', { section: n });
    }
  }

  /** Игрок коснулся экрана. */
  touch(): void {
    this.idle = 0;
  }

  on(e: MineEvent): void {
    const { world, journal } = this;
    if (e.type === 'find') track('find', { name: e.of });
    if (world.drift) {
      if (e.type === 'done' && e.first) track('drift_done');
      return;
    }
    const n = e.section + 1;
    const s = world.section(e.section);
    if (!s) return;
    if (e.type === 'fall' && !s.won) {
      const row = journal.row(n);
      row.falls[REASONS.indexOf(s.reason)]++;
      track('section_fall', { section: n, reason: s.reason, seconds: Math.round(row.seconds) });
    }
    if (e.type === 'done' && e.first) {
      const row = journal.row(n);
      row.done = true;
      track('section_done', { section: n, seconds: Math.round(row.seconds), falls: falls(row), help: row.help, clean: s.gains().every((g) => g.n >= GAIN.clean) });
      journal.keep();
    }
  }

  /** Игру свернули или закрыли. */
  leave(place: 'mine' | 'town'): void {
    const { world, journal } = this;
    const n = world.current + 1;
    if (!world.drift && !world.here.won) {
      const row = journal.row(n);
      row.leaves++;
      track('section_leave', { section: n, seconds: Math.round(row.seconds), place });
    }
    journal.keep();
  }
}

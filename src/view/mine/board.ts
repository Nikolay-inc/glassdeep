/** Доска бригадира в городе: награда дня, три задания и спуск в штрек дня. */

import { DRIFT_FROM, DRIFT_PRIZE, GIFTS, TASK_PRIZE, type Job, type Loot } from '../../core/rewards';
import { METRES, type World } from '../../core/world';
import type { Art } from '../art';
import { button, icon, items, make } from './dom';

const JOBS: Readonly<Record<Job, string>> = {
  mine: 'Пройти два участка',
  clean: 'Выплавить чисто, без сора',
  till: 'Дважды забрать монеты у домов',
  ship: 'Отправить поезд',
  drift: 'Пройти штрек дня',
};

/** Ждёт ли что-то игрока на доске. */
export const waits = (w: World): boolean => (w.day > 0 && !w.gifted) || w.tasks.some((_, i) => w.due(i));

export interface BoardHost {
  /** Награда получена. y — место на экране в долях ширины. */
  gain(loot: Loot, y: number): void;
  drift(): void;
  toggled(shown: boolean): void;
}

export class Board {
  shown = false;
  private readonly box = make('div', 'wall');

  constructor(private readonly world: World, private readonly art: Art, private readonly host: BoardHost) {
    this.box.id = 'board';
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'Доска бригадира');
    document.getElementById('game')!.insertBefore(this.box, document.getElementById('mine-hud'));
  }

  show(): void {
    this.shown = true;
    this.box.hidden = false;
    this.fill();
    this.box.scrollTop = 0;
    this.host.toggled(true);
  }

  close(): void {
    this.shown = false;
    this.box.hidden = true;
    this.host.toggled(false);
  }

  private at(b: HTMLElement): number {
    return (b.getBoundingClientRect().top - this.box.getBoundingClientRect().top) / this.box.clientWidth;
  }

  private loot(loot: Loot): HTMLElement[] {
    return items(loot).map(({ icon: name, n }) => make('span', '', ...icon(this.art, name), name === 'ic_coin' ? `${n}` : `×${n}`));
  }

  private case(title: string, side: string, ...inside: Node[]): HTMLElement {
    return make('section', 'case', make('header', '', make('b', '', title), make('span', '', side)), ...inside);
  }

  private fill(): void {
    this.box.replaceChildren(this.gift(), this.jobs(), this.drift());
  }

  private gift(): HTMLElement {
    const { world } = this;
    const now = world.gifted ? (world.gifts - 1) % GIFTS.length : world.gifts % GIFTS.length;
    const row = make('div', 'week');
    GIFTS.forEach((g, i) => {
      const past = i < now || (i === now && world.gifted);
      const ready = i === now && !world.gifted && world.day > 0;
      const slot = button('slot', (b) => {
        const y = this.at(b);
        const loot = world.takeGift();
        if (!loot) return;
        this.host.gain(loot, y);
        this.fill();
      }, make('small', '', `${i + 1}`), ...this.loot(g));
      slot.disabled = !ready;
      slot.classList.toggle('past', past);
      slot.classList.toggle('ready', ready);
      row.append(slot);
    });
    return this.case('Награда дня', world.gifted ? 'Следующая завтра' : 'Забирай', row);
  }

  private jobs(): HTMLElement {
    const { world } = this;
    const rows = world.tasks.map((t, i) => {
      const due = world.due(i);
      const pay = button(due ? 'pay ready' : 'pay', (b) => {
        const y = this.at(b);
        const coins = world.reward(i);
        if (!coins) return;
        this.host.gain({ coins }, y);
        this.fill();
      }, ...(t.paid ? ['Готово'] : this.loot({ coins: TASK_PRIZE[t.job] })));
      pay.disabled = !due;
      return make('div', t.paid ? 'job past' : 'job', make('p', '', JOBS[t.job]), make('small', '', `${t.got}/${t.need}`), pay);
    });
    return this.case('Наряд на сегодня', `${world.tasks.filter((t) => t.got >= t.need).length}/${rows.length}`, ...rows);
  }

  private drift(): HTMLElement {
    const { world } = this;
    const open = world.current + 1 >= DRIFT_FROM;
    const text = !open ? `Откроется на ${(DRIFT_FROM - 1) * METRES} м` : world.drifts ? 'Один участок на всех, каждый день новый' : 'Сегодня пройден, завтра будет новый';
    const inside: Node[] = [make('p', open ? '' : 'dim', text)];
    if (world.drifts) inside.push(button('go', () => this.host.drift(), 'Спуститься'));
    const box = this.case('Штрек дня', '', ...inside);
    if (open) box.querySelector('header span')!.replaceChildren(...this.loot({ coins: DRIFT_PRIZE }));
    return box;
  }
}

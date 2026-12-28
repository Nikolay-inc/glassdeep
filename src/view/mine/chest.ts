/** Сундук за каждые 225 метров: стоит посреди экрана, пока по нему не тапнут. */

import { CHEST_EVERY, type Loot } from '../../core/rewards';
import { METRES, type World } from '../../core/world';
import { t } from '../../i18n';
import type { Art } from '../art';
import { button, icon, items, make } from './dom';

export class Chest {
  private readonly box: HTMLButtonElement;
  private busy = false;

  constructor(private readonly world: World, private readonly art: Art, private readonly opened: (loot: Loot) => void) {
    this.box = button('', () => this.open());
    this.box.id = 'chest';
    this.box.hidden = true;
    document.getElementById('game')!.append(this.box);
  }

  get shown(): boolean {
    return !this.box.hidden;
  }

  /** Догрузились картинки: у сундука появился вид. */
  renew(): void {
    if (!this.shown || this.busy) return;
    this.box.hidden = true;
    this.offer();
  }

  /** Поставить, если сундук заслужен. */
  offer(): void {
    const n = this.world.chest;
    if (n < 0 || this.shown) return;
    this.box.replaceChildren(make('div', 'chest-glow'), ...icon(this.art, 'thing_6'), make('b', '', t('chest_depth', { n: (n + 1) * CHEST_EVERY * METRES })), make('small', '', t('chest_open')));
    this.box.className = '';
    this.box.hidden = false;
  }

  private open(): void {
    if (this.busy) return;
    const loot = this.world.openChest();
    if (!loot) return void (this.box.hidden = true);
    this.busy = true;
    this.opened(loot);
    this.box.replaceChildren(make('div', 'chest-glow'), make('div', 'chest-loot', ...items(loot).map(({ icon: name, n }) => make('span', '', ...icon(this.art, name), name === 'ic_coin' ? `+${n}` : `×${n}`))));
    this.box.className = 'open';
    window.setTimeout(() => {
      this.box.hidden = true;
      this.busy = false;
    }, 1900);
  }
}

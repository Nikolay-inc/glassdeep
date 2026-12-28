/** Лавка: наборы и монеты за деньги. Открыта, только когда магазин телефона ответил. */

import { GOODS, type Good } from '../../core/goods';
import { t, tk } from '../../i18n';
import { Store } from '../../money/store';
import { track } from '../../stats';
import type { Art } from '../art';
import { button, icon, items, make } from './dom';

export class Shop {
  shown = false;
  private readonly box = make('div', 'wall');
  private note = '';

  constructor(private readonly art: Art, private readonly toggled: (shown: boolean) => void) {
    this.box.id = 'shop';
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', t('shop'));
    document.getElementById('game')!.insertBefore(this.box, document.getElementById('mine-hud'));
    Store.onChange(() => this.shown && this.fill());
  }

  show(): void {
    this.shown = true;
    track('shop_open');
    this.note = '';
    this.box.hidden = false;
    this.fill();
    this.box.scrollTop = 0;
    this.toggled(true);
  }

  close(): void {
    this.shown = false;
    this.box.hidden = true;
    this.toggled(false);
  }

  private fill(): void {
    const [sets, coins] = [GOODS.filter((g) => !g.id.startsWith('coins')), GOODS.filter((g) => g.id.startsWith('coins'))].map((list) => list.filter((g) => Store.sells(g.id)));
    const note = make('p', 'refusal', this.note);
    note.setAttribute('role', 'status');
    this.box.replaceChildren(
      ...sets.map((g) => this.set(g)),
      ...(coins.length ? [make('section', 'case', make('header', '', make('b', '', t('shop_coins'))), make('div', 'bags', ...coins.map((g) => this.bag(g))))] : []),
      make('section', 'case', make('p', 'dim', t('shop_why')), note, button('go quiet', () => void this.restore(), t('shop_restore'))),
    );
  }

  private set(g: Good): HTMLElement {
    const inside = [...items(g.loot).map(({ icon: name, n }) => make('span', '', ...icon(this.art, name), name === 'ic_coin' ? `${n}` : `×${n}`)), ...(g.noAds ? [make('b', 'noads', t(g.id === 'noads' ? 'shop_videos' : 'shop_noads'))] : [])];
    return make('section', g.id === 'starter' ? 'case full' : 'case', make('header', '', make('b', '', tk(`good_${g.id}`))), make('div', 'offer', make('div', 'inside', ...inside), this.price(g)));
  }

  private bag(g: Good): HTMLElement {
    return make('div', 'bag', ...icon(this.art, 'ic_coin'), make('b', '', `${g.loot.coins}`), this.price(g));
  }

  private price(g: Good): HTMLButtonElement {
    const b = button('pay ready', () => void this.buy(g), Store.price(g.id));
    b.setAttribute('aria-label', `${tk(`good_${g.id}`)}, ${Store.price(g.id)}`);
    b.disabled = Store.busy;
    return b;
  }

  private async buy(g: Good): Promise<void> {
    const wait = Store.buy(g.id);
    this.say('');
    const r = await wait;
    this.say(r.ok ? t('shop_thanks') : r.reason === 'cancelled' ? '' : t(r.reason === 'pending' ? 'shop_pending' : 'shop_failed'));
  }

  private async restore(): Promise<void> {
    const r = await Store.restore();
    this.say(t(!r ? 'shop_failed' : r.given || r.noAds ? 'shop_restored' : 'shop_nothing'));
  }

  private say(text: string): void {
    this.note = text;
    if (this.shown) this.fill();
  }
}

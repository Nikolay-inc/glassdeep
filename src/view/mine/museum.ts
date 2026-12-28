/** Музей: четыре витрины по шесть находок. Чего ещё нет, стоит тёмным силуэтом. За полный набор — награда. */

import { FINDS, SETS } from '../../core/finds';
import { SET_PRIZE } from '../../core/town';
import type { World } from '../../core/world';
import type { Art } from '../art';

const el = (tag: string, kind: string, ...inside: (Node | string)[]): HTMLElement => {
  const e = document.createElement(tag);
  if (kind) e.className = kind;
  e.append(...inside);
  return e;
};

export class Museum {
  shown = false;
  private readonly box = document.createElement('div');
  /** Какая вещь выбрана: её имя написано под полкой. */
  private picked: string | null = null;

  constructor(private readonly world: World, private readonly art: Art, private readonly claim: (set: number, y: number) => void, private readonly toggled: (shown: boolean) => void) {
    this.box.id = 'museum';
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'Музей');
    document.getElementById('game')!.insertBefore(this.box, document.getElementById('mine-hud'));
  }

  show(): void {
    this.shown = true;
    this.box.hidden = false;
    this.picked = this.world.finds.at(-1) ?? null;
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
    const found = new Set(this.world.finds);
    this.box.replaceChildren(
      ...SETS.map(({ id, name, items }, s) => {
        const have = items.filter((_, i) => found.has(`${id}_${i + 1}`)).length;
        const shelf = el('div', 'shelf', ...items.map((_, i) => this.item(`${id}_${i + 1}`, found.has(`${id}_${i + 1}`))));
        const case_ = el('section', 'case', el('header', '', el('b', '', name), el('span', '', `${have}/${items.length}`)), shelf, this.note(s, have, items.length, id));
        if (have === items.length) case_.classList.add('full');
        return case_;
      }),
    );
  }

  private item(of: string, found: boolean): HTMLElement {
    const root = document.createElement('button');
    root.type = 'button';
    root.className = found ? 'item' : 'item empty';
    root.classList.toggle('picked', this.picked === of);
    root.setAttribute('aria-label', found ? FINDS.get(of)! : 'Ещё не найдено');
    const image = this.art.image(of)?.cloneNode() as HTMLImageElement | undefined;
    if (image) {
      image.alt = '';
      image.draggable = false;
      root.append(image);
    }
    root.addEventListener('click', () => {
      this.picked = of;
      this.fill();
    });
    return root;
  }

  /** Строка под полкой: имя выбранной вещи или награда за набор. */
  private note(set: number, have: number, all: number, id: string): HTMLElement {
    if (have === all && !this.world.claimed.includes(set)) {
      const b = el('button', 'tag prize', 'Забрать награду ') as HTMLButtonElement;
      b.type = 'button';
      b.dataset.lot = 'ready';
      const coin = this.art.image('ic_coin')?.cloneNode() as HTMLImageElement | undefined;
      if (coin) {
        coin.className = 'icon';
        coin.alt = '';
        b.append(coin);
      }
      b.append(`${SET_PRIZE}`);
      b.addEventListener('click', () => {
        const r = b.getBoundingClientRect();
        this.claim(set, (r.top - this.box.getBoundingClientRect().top) / this.box.clientWidth);
        this.fill();
      });
      return b;
    }
    if (this.picked?.startsWith(id)) return el('p', '', this.world.finds.includes(this.picked) ? FINDS.get(this.picked)! : 'Ещё лежит в породе');
    return el('p', 'dim', have === all ? 'Набор собран' : `Осталось найти: ${all - have}`);
  }
}

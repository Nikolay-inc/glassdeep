/** Таблички построек в городе: название и цена. Готова к стройке — нажми, и дом встанет. */

import { BUILDINGS } from '../../core/town';
import type { Material } from '../../core/materials';
import type { World } from '../../core/world';
import type { Art } from '../art';
import { INGOT } from './smelter';

export class Tags {
  private readonly box = document.createElement('div');
  private readonly list: { root: HTMLButtonElement; stamp: string }[];

  constructor(private readonly world: World, private readonly art: Art, build: (i: number) => void) {
    this.box.id = 'tags';
    this.list = BUILDINGS.map((b, i) => {
      const root = document.createElement('button');
      root.type = 'button';
      root.className = 'tag iron';
      root.setAttribute('aria-label', b.name);
      root.addEventListener('click', () => build(i));
      this.box.append(root);
      return { root, stamp: '' };
    });
    document.getElementById('game')!.insertBefore(this.box, document.getElementById('mine-hud'));
  }

  /** at — где основание каждого места, в долях ширины экрана. shown — город сейчас на экране. */
  update(at: readonly { x: number; y: number }[], shown: boolean): void {
    this.box.hidden = !shown;
    if (!shown) return;
    const { world } = this;
    // Из закрытых показываем только ближайшую: дальше игрок узнает, когда дойдёт.
    const next = BUILDINGS.findIndex((_, i) => world.lot(i) === 'closed');
    const across = this.box.clientWidth;
    this.list.forEach((tag, i) => {
      const lot = world.lot(i);
      const show = lot === 'ready' || lot === 'poor' || i === next;
      tag.root.hidden = !show;
      if (!show) return;
      // Место на экране, а табличка не влезает: держим её у края.
      const half = (tag.root.offsetWidth / across || 0) / 2 + 0.012;
      const x = at[i].x > 0.03 && at[i].x < 0.97 ? Math.max(half, Math.min(1 - half, at[i].x)) : at[i].x;
      tag.root.style.transform = `translate(${(x * 100).toFixed(2)}cqw, ${(at[i].y * 100).toFixed(2)}cqw) translate(-50%, -100%)`;
      const stamp = `${lot}/${Object.entries(BUILDINGS[i].price).map(([of]) => world.stock[of as Material] ?? 0)}`;
      if (stamp !== tag.stamp) this.fill(i, (tag.stamp = stamp));
    });
  }

  private fill(i: number, stamp: string): void {
    const { root } = this.list[i];
    const b = BUILDINGS[i];
    const lot = stamp.split('/')[0];
    root.disabled = lot !== 'ready';
    root.dataset.lot = lot;
    const name = document.createElement('b');
    name.textContent = b.name;
    const price = document.createElement('span');
    if (lot === 'closed') price.textContent = `откроется на ${(b.from - 1) * 25} м`;
    else {
      for (const [of, n] of Object.entries(b.price) as [Material, number][]) {
        const image = this.art.image(`ingot_${INGOT[of]}`)?.cloneNode() as HTMLImageElement | undefined;
        if (image) {
          image.className = 'icon';
          image.alt = '';
          price.append(image);
        }
        const have = Math.min(n, this.world.stock[of] ?? 0);
        price.append(lot === 'ready' ? `${n}` : `${have}/${n}`);
      }
    }
    root.replaceChildren(name, price);
  }
}

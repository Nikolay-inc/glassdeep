/** «Вся шахта»: город и пройденные участки одной лентой. Тап по месту возвращает туда. */

import { METRES } from '../../core/world';
import { t } from '../../i18n';

/** Ширина ленты в долях ширины экрана: пока мир короткий, он крупнее и помещается целиком. */
const [NARROW, WIDE] = [33, 58];
/** Высота города и участка в ширинах ленты. */
const TOWN = 118 / 180;
const SECTION = 272 / 180;

export interface MapHost {
  /** Сколько участков открыто. */
  readonly open: number;
  /** Место, на которое смотрит камера: −1 — город. */
  readonly at: number;
  /** Меняется, когда снимок устарел. */
  stamp(i: number): string;
  picture(i: number): HTMLCanvasElement;
  /** Слитки, добытые на участке: имена картинок и числа. */
  loot(i: number): { icon: HTMLImageElement | null; n: number }[];
  icon(name: string): HTMLImageElement | null;
  go(i: number): void;
}

export class MineMap {
  shown = false;
  private readonly box = document.createElement('div');
  private readonly world = document.createElement('div');
  private readonly cards = new Map<number, { root: HTMLButtonElement; stamp: string }>();
  private queue: number[] = [];

  constructor(private readonly host: MapHost, private readonly toggled: (shown: boolean) => void) {
    this.box.id = 'map';
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', t('ui_map'));
    this.world.id = 'map-world';
    this.box.append(this.world);
    document.getElementById('game')!.insertBefore(this.box, document.getElementById('mine-hud'));
  }

  toggle(): void {
    if (this.shown) this.close();
    else this.show();
  }

  close(): void {
    this.shown = false;
    this.box.hidden = true;
    this.queue = [];
    this.toggled(false);
  }

  private show(): void {
    const { host, box, world } = this;
    this.shown = true;
    box.hidden = false;
    const n = host.open;
    // Место между табличкой глубины и кнопкой, в ширинах экрана.
    const room = (box.clientHeight / box.clientWidth) * 100 - 44;
    world.style.setProperty('--ribbon', `${Math.max(NARROW, Math.min(WIDE, room / (TOWN + SECTION * n))).toFixed(2)}cqw`);
    for (let i = -1; i < n; i++) this.card(i);
    // Сначала то, на что смотрят: снимки готовятся по одному за кадр.
    this.queue = [...this.cards.keys()].filter((i) => this.cards.get(i)!.stamp !== host.stamp(i)).sort((a, b) => Math.abs(a - host.at) - Math.abs(b - host.at));
    this.cards.get(host.at)?.root.scrollIntoView({ block: 'center' });
    this.toggled(true);
  }

  /** Раз в кадр, пока лента открыта. */
  update(): void {
    const i = this.queue.shift();
    if (i === undefined) return;
    const card = this.cards.get(i)!;
    card.stamp = this.host.stamp(i);
    card.root.querySelector('canvas')?.remove();
    card.root.prepend(this.host.picture(i));
  }

  private card(i: number): void {
    const { host } = this;
    let card = this.cards.get(i);
    if (!card) {
      const root = document.createElement('button');
      root.type = 'button';
      root.className = i < 0 ? 'map-town' : 'map-section';
      root.setAttribute('aria-label', i < 0 ? t('ui_town') : t('ui_section', { a: i * METRES, b: (i + 1) * METRES }));
      root.addEventListener('click', () => {
        this.close();
        host.go(i);
      });
      this.world.append(root);
      this.cards.set(i, (card = { root, stamp: '' }));
    }
    card.root.classList.toggle('here', i === host.at);
    if (i < 0) return;
    card.root.querySelectorAll('span').forEach((e) => e.remove());
    const depth = document.createElement('span');
    depth.className = 'map-depth';
    depth.textContent = t('ui_m', { n: (i + 1) * METRES });
    const side = document.createElement('span');
    side.className = 'map-loot';
    const loot = host.loot(i);
    const put = (image: HTMLImageElement | null, text: string): void => {
      if (image) {
        const copy = image.cloneNode() as HTMLImageElement;
        copy.className = 'icon';
        copy.alt = '';
        side.append(copy);
      }
      side.append(text);
    };
    if (loot.length) loot.forEach(({ icon, n }) => put(icon, `${n}`));
    else {
      put(host.icon('ic_pickaxe'), '');
      side.classList.add('work');
    }
    card.root.append(depth, side);
  }
}

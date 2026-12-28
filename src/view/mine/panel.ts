/** Панель из железа и латуни: глубина сверху, внизу «Обвал», прочность кирки и «Вся шахта». */

import { t } from '../../i18n';
import { ART, artUrl, type Art } from '../art';
import { fit } from './dom';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, id: string, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.id = id;
  e.append(...inside);
  return e;
};

/** Шестерня: восемь зубьев и отверстие. */
const GEAR = `<svg viewBox="-12 -12 24 24" aria-hidden="true">${[0, 45, 90, 135].map((a) => `<rect x="-2.2" y="-10.5" width="4.4" height="21" rx="1" transform="rotate(${a})"/>`).join('')}<circle r="7.4"/><circle class="hole" r="3.1"/></svg>`;

export class Panel {
  private readonly depth = el('span', 'mine-depth-value');
  private readonly fill = el('div', 'pick-fill');
  private readonly pick: HTMLElement;
  private readonly ride: HTMLButtonElement;
  private readonly rideName = document.createElement('span');
  private readonly store = el('div', 'stock');
  private sells = false;
  private stamp = '';
  private shown = '';
  private left = '';

  constructor(private readonly art: Art, onCollapse: () => void, onMap: () => void, onGear: () => void, onShop: () => void) {
    const depth = el('div', 'mine-depth', ...this.icon('ic_depth'), this.depth);
    depth.setAttribute('role', 'status');
    depth.setAttribute('aria-label', t('ui_depth'));
    this.frame(depth, 'ui_plate', 0.36);

    const name = document.createElement('span');
    const collapse = el('button', 'collapse', ...this.icon('ic_collapse'), name);
    this.frame(collapse, 'ui_button_red', 0.3);
    this.ride = el('button', 'ride', ...this.icon('ic_mine'), this.rideName);
    this.frame(this.ride, 'ui_button', 0.3);
    // Обвал стирает работу, поэтому первый тап только спрашивает.
    let armed = 0;
    const calm = (): void => {
      clearTimeout(armed);
      armed = 0;
      fit(name, t('ui_fall'));
      collapse.classList.remove('armed');
    };
    const ask = (): void => {
      if (armed) {
        calm();
        onCollapse();
        return;
      }
      fit(name, t('ui_sure'));
      collapse.classList.add('armed');
      armed = window.setTimeout(calm, 2500);
    };
    for (const [b, click] of [[collapse, ask], [this.ride, onMap]] as const) {
      b.type = 'button';
      b.addEventListener('click', click);
    }

    const tube = el('div', 'pick-tube', el('div', 'pick-track', this.fill));
    this.frame(tube, 'ui_tube', 0);
    this.pick = el('div', 'pick', tube, ...this.icon('ic_pickaxe'));
    this.pick.setAttribute('role', 'progressbar');
    this.pick.setAttribute('aria-label', t('ui_pick'));
    this.pick.setAttribute('aria-valuemin', '0');
    this.pick.setAttribute('aria-valuemax', '100');

    // Тап по запасам открывает лавку. Без магазина это просто табличка.
    this.store.addEventListener('click', () => this.sells && onShop());
    this.store.addEventListener('keydown', (e) => this.sells && e.key === 'Enter' && onShop());

    const gear = el('button', 'gear');
    gear.type = 'button';
    gear.setAttribute('aria-label', t('ui_settings'));
    gear.innerHTML = GEAR;
    gear.addEventListener('click', onGear);

    document.getElementById('game')!.append(el('div', 'mine-hud', depth, gear, el('div', 'mine-bar', collapse, this.pick, this.store, this.ride)));
    this.frame(this.store, 'ui_plate', 0.36);
    calm();
    this.name(t('ui_map'));
  }

  /**
   * Картинка становится рамкой: углы с заклёпками не тянутся, тянется только середина.
   * corner — доля высоты картинки, которую занимает угол. Ноль — у трубы тянется только длина.
   */
  private frame(e: HTMLElement, name: string, corner: number): void {
    e.classList.add('iron');
    if (!this.art.has(name)) return;
    const { w, h } = ART[name];
    e.style.borderImage = `url("${artUrl(name)}") ${corner ? Math.round(h * corner) : `0 ${Math.round(w * 0.075)}`} fill stretch`;
    e.classList.add('real');
  }

  private icon(name: string): HTMLImageElement[] {
    const image = this.art.image(name);
    if (!image) return [];
    image.className = 'icon';
    image.alt = '';
    image.draggable = false;
    return [image];
  }

  /** Кирка сломалась: трубка дёргается и краснеет. */
  snap(): void {
    this.pick.animate([0, -1.4, 1.2, -0.9, 0.6, 0].map((x) => ({ transform: `translateX(${x}cqw) rotate(${x}deg)` })), { duration: 520 });
  }

  /** Награда взлетает над слитком. x и y — доли ширины экрана. */
  gain(items: readonly { icon: string; n: number }[], x: number, y: number): void {
    const box = document.createElement('div');
    box.className = 'gain';
    box.style.left = `${x * 100}cqw`;
    box.style.top = `${y * 100}cqw`;
    for (const { icon, n } of items) {
      const span = document.createElement('span');
      span.textContent = `+${n}`;
      const image = this.art.image(icon)?.cloneNode() as HTMLImageElement | undefined;
      if (image) image.className = 'icon';
      const row = document.createElement('div');
      row.append(...(image ? [image] : []), span);
      box.append(row);
    }
    document.getElementById('mine-hud')!.append(box);
    box.addEventListener('animationend', () => box.remove());
  }

  /** Табличка с находкой: появляется под глубиной и сама уходит. */
  found(icon: string, title: string): void {
    document.getElementById('found')?.remove();
    const text = document.createElement('div');
    const head = document.createElement('small');
    head.textContent = t('ui_find');
    text.append(head, title);
    const image = this.art.image(icon)?.cloneNode() as HTMLImageElement | undefined;
    if (image) {
      image.className = 'icon';
      image.alt = '';
    }
    const box = el('div', 'found', ...(image ? [image] : []), text);
    box.setAttribute('role', 'status');
    this.frame(box, 'ui_plate', 0.36);
    document.getElementById('mine-hud')!.append(box);
    box.addEventListener('animationend', () => box.remove());
  }

  /** В городе вместо кирки и обвала видны запасы. Металл появляется, когда его выплавили впервые. */
  town(on: boolean, stock: readonly { icon: string; n: number }[]): void {
    document.getElementById('mine-hud')!.classList.toggle('town', on);
    if (!on) return;
    const stamp = stock.map(({ icon, n }) => `${icon}${n}`).join();
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.store.replaceChildren(
      ...stock.map(({ icon, n }) => {
        const row = document.createElement('span');
        const image = this.art.image(icon)?.cloneNode() as HTMLImageElement | undefined;
        if (image) image.className = 'icon';
        row.append(...(image ? [image] : []), String(n));
        if (this.sells && icon === 'ic_coin') row.classList.add('plus');
        return row;
      }),
    );
  }

  /** Открыта ли лавка: у монет появляется плюс. */
  shop(open: boolean): void {
    this.sells = open;
    this.store.classList.toggle('sells', open);
    if (open) for (const [k, v] of [['role', 'button'], ['tabindex', '0'], ['aria-label', t('shop')]]) this.store.setAttribute(k, v);
    this.stamp = '';
  }

  /** Догрузились картинки: запасы собираем заново, уже со значками. */
  renew(): void {
    this.stamp = '';
  }

  /** В городе есть дело: на кнопке загорается латунный огонёк. */
  call(on: boolean): void {
    this.ride.classList.toggle('call', on);
  }

  /** Открыта «Вся шахта»: на панели остаётся только глубина и возврат. */
  mapped(on: boolean): void {
    document.getElementById('mine-hud')!.classList.toggle('mapped', on);
    this.name(t(on ? 'ui_back' : 'ui_map'));
  }

  /** Надпись на правой кнопке. */
  name(text: string): void {
    fit(this.rideName, text);
  }

  /** metres — глубина, pick — сколько прочности осталось от 0 до 1. */
  update(metres: number | string, pick: number): void {
    const depth = typeof metres === 'string' ? metres : t('ui_m', { n: Math.round(metres) });
    if (depth !== this.shown) this.depth.textContent = this.shown = depth;
    const left = `${(pick * 100).toFixed(1)}%`;
    if (left === this.left) return;
    this.fill.style.width = this.left = left;
    this.fill.classList.toggle('low', pick < 0.2);
    this.pick.setAttribute('aria-valuenow', String(Math.round(pick * 100)));
  }
}

/** Таблички города: цены построек, кассы домов и заказы поезда. Светится та, которую можно нажать. */

import { FINDS, SETS } from '../../core/finds';
import { BUILDINGS, INCOME, MUSEUM, type Price } from '../../core/town';
import type { Material } from '../../core/materials';
import { METRES, type World } from '../../core/world';
import { t, tk } from '../../i18n';
import type { Art } from '../art';
import { BOARD_FROM } from '../../core/rewards';
import { waits } from './board';
import { INGOT } from './smelter';

const STATION = BUILDINGS.findIndex((b) => b.id === 'station');
/** Ряд табличек под землёй: заказы поезда, под ними — что откроется дальше. Доли ширины экрана. */
const ROW = 0.128;
/** Ближе этого таблички заказа и закрытой постройки не помещаются рядом. */
const CLOSE = 0.36;

/** Касса просится в руки, когда полна хотя бы на такую долю. */
const RIPE = 0.12;

export interface Actions {
  build: (i: number) => void;
  collect: (i: number, x: number, y: number) => void;
  ship: (berth: number, x: number, y: number) => void;
  museum: () => void;
  board: () => void;
}

interface Tag {
  root: HTMLButtonElement;
  stamp: string;
}

/** Есть ли в городе то, что можно нажать прямо сейчас. */
export const calls = (world: World): boolean =>
  BUILDINGS.some((_, i) => world.lot(i) === 'ready' || world.till(i).full >= 1) || SETS.some((_, i) => world.prize(i)) || (world.current + 1 >= BOARD_FROM && waits(world)) || world.berths.some((b) => 'order' in b && b.order.got >= b.order.need);

export class Tags {
  private readonly box = document.createElement('div');
  private readonly lots: Tag[];
  private readonly tills = new Map<number, Tag>();
  private readonly orders: Tag[];
  private readonly museum: Tag;
  private readonly board: Tag;
  private at: readonly { x: number; y: number }[] = [];

  constructor(private readonly world: World, private readonly art: Art, act: Actions) {
    this.box.id = 'tags';
    this.lots = BUILDINGS.map((b, i) => this.tag('tag iron', tk(`b_${b.id}`), () => act.build(i)));
    for (const i of Object.keys(INCOME).map(Number)) this.tills.set(i, this.tag('tag till', t('tag_collect', { what: tk(`b_${BUILDINGS[i].id}`) }), () => act.collect(i, this.at[i].x, this.at[i].y)));
    this.museum = this.tag('tag iron', t('b_museum'), act.museum);
    this.board = this.tag('tag iron', t('tag_board'), act.board);
    this.orders = [0, 1].map((k) => this.tag('tag iron order', t('tag_ship'), () => act.ship(k, this.at[STATION].x, this.at[STATION].y + 0.1)));
    document.getElementById('game')!.insertBefore(this.box, document.getElementById('mine-hud'));
  }

  private tag(kind: string, label: string, click: () => void): Tag {
    const root = document.createElement('button');
    root.type = 'button';
    root.className = kind;
    root.setAttribute('aria-label', label);
    root.addEventListener('click', click);
    this.box.append(root);
    return { root, stamp: '' };
  }

  /** Догрузились картинки: таблички собираем заново, уже со значками. */
  renew(): void {
    for (const tag of [...this.lots, ...this.tills.values(), ...this.orders, this.museum, this.board]) tag.stamp = '';
  }

  /** at — где табличка каждого места, man — где бригадир, soil — где таблички под землёй, в долях ширины экрана. shown — город сейчас на экране. */
  update(at: readonly { x: number; y: number }[], man: { x: number; y: number }, soil: number, shown: boolean): void {
    this.box.hidden = !shown;
    this.at = at;
    if (!shown) return;
    const { world } = this;
    // Из закрытых показываем только ближайшую: дальше игрок узнает, когда дойдёт.
    const next = BUILDINGS.findIndex((_, i) => world.lot(i) === 'closed');
    const trains = [0, 1].map((k) => {
      const b = world.berths[k];
      return b && ('order' in b || b.until > world.clock) ? b : null;
    });
    this.lots.forEach((tag, i) => {
      const lot = world.lot(i);
      const { price } = BUILDINGS[i];
      const metals = Object.keys(price) as Material[];
      const under = Math.abs(at[i].x - at[STATION].x) < CLOSE ? trains.filter(Boolean).length : 0;
      const spot = lot === 'closed' ? { x: at[i].x, y: soil + under * ROW } : at[i];
      this.put(tag, lot === 'ready' || lot === 'poor' || i === next, spot, `${lot}/${metals.map((of) => world.stock[of] ?? 0)}`, () => {
        tag.root.disabled = lot !== 'ready';
        tag.root.dataset.lot = lot;
        return [this.title(tk(`b_${BUILDINGS[i].id}`)), lot === 'closed' ? this.line(t('tag_opens', { n: (BUILDINGS[i].from - 1) * METRES })) : this.price(price, lot === 'ready')];
      });
    });
    for (const [i, tag] of this.tills) {
      const { coins, full } = world.till(i);
      this.put(tag, coins > 0 && full >= RIPE, at[i], `${coins}`, () => {
        tag.root.dataset.lot = 'ready';
        return [this.line(...this.icon('ic_coin'), `${coins}`)];
      });
    }
    const prize = SETS.some((_, i) => world.prize(i));
    this.put(this.museum, world.lot(MUSEUM) === 'built', at[MUSEUM], `${world.finds.length}${prize}`, () => {
      this.museum.root.dataset.lot = prize ? 'ready' : 'open';
      return [this.title(t('b_museum')), this.line(prize ? t('tag_set') : t('tag_of', { n: world.finds.length, all: FINDS.size }))];
    });
    const done = world.tasks.filter((j) => j.got >= j.need).length;
    const call = waits(world);
    this.put(this.board, world.day > 0 && world.current + 1 >= BOARD_FROM, man, `${call}${done}/${world.tasks.length}`, () => {
      this.board.root.dataset.lot = call ? 'ready' : 'open';
      return [this.title(t('tag_jobs')), this.line(world.gifted ? `${done}/${world.tasks.length}` : t('tag_gift'))];
    });
    let up = 0;
    this.orders.forEach((tag, k) => {
      const b = trains[k];
      const o = b && 'order' in b ? b.order : null;
      const wait = b && 'until' in b ? Math.ceil((b.until - world.clock) / 60) : 0;
      this.put(tag, !!b, { x: at[STATION].x, y: soil + (b ? up++ : 0) * ROW }, o ? `${o.of}${o.got}/${o.need}` : `${wait}`, () => {
        const full = !!o && o.got >= o.need;
        tag.root.disabled = !full;
        tag.root.dataset.lot = full ? 'ready' : o ? 'poor' : 'closed';
        if (!o) return [this.line(t('tag_train', { n: wait }))];
        return [this.title(t(full ? 'tag_ship' : 'tag_order')), this.line(...this.icon(`ingot_${INGOT[o.of]}`), `${o.got}/${o.need}`, '→', ...this.icon('ic_coin'), `${o.pay}`)];
      });
    });
  }

  /** Ставит табличку на место, а внутренности меняет, только когда они устарели. */
  private put(tag: Tag, show: boolean, at: { x: number; y: number }, stamp: string, fill: () => HTMLElement[]): void {
    const { root } = tag;
    root.hidden = !show;
    if (!show) return;
    if (stamp !== tag.stamp) {
      tag.stamp = stamp;
      root.replaceChildren(...fill());
    }
    // Место на экране, а табличка не влезает: держим её у края.
    const half = root.offsetWidth / (this.box.clientWidth || 1) / 2 + 0.012;
    const x = at.x > 0.03 && at.x < 0.97 ? Math.max(half, Math.min(1 - half, at.x)) : at.x;
    root.style.transform = `translate(${(x * 100).toFixed(2)}cqw, ${(at.y * 100).toFixed(2)}cqw) translate(-50%, -100%)`;
  }

  private title(text: string): HTMLElement {
    const b = document.createElement('b');
    b.textContent = text;
    return b;
  }

  private line(...inside: (Node | string)[]): HTMLElement {
    const span = document.createElement('span');
    span.append(...inside);
    return span;
  }

  private price(price: Price, ready: boolean): HTMLElement {
    return this.line(
      ...(Object.entries(price) as [Material, number][]).flatMap(([of, n]) => [...this.icon(`ingot_${INGOT[of]}`), ready ? `${n}` : `${Math.min(n, this.world.stock[of] ?? 0)}/${n}`]),
    );
  }

  private icon(name: string): HTMLImageElement[] {
    const image = this.art.image(name)?.cloneNode() as HTMLImageElement | undefined;
    if (!image) return [];
    image.className = 'icon';
    image.alt = '';
    return [image];
  }
}

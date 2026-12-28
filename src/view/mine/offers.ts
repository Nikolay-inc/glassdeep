/** Кнопка ролика над панелью. Она одна на экран и появляется, только когда ролик кстати и уже загружен. */

import type { World } from '../../core/world';
import { t, tk } from '../../i18n';
import { Ads } from '../../money/ads';
import type { Place } from '../../money/rules';
import { button, make } from './dom';

/** Кирке осталось меньше этого — пора чинить. */
const WORN = 0.25;
/** Меньше стольких монет кассам не хватает — ролик того не стоит. */
const WORTH = 8;
/** Сколько секунд после плавки предлагаем удвоить слитки. */
const WAIT = 10;

export interface OffersHost {
  /** Ролик досмотрен, награда уже в мире. y — где кнопка, в долях ширины экрана. */
  given(place: Place, y: number): void;
}

export class Offers {
  private readonly box: HTMLButtonElement;
  private readonly name = make('span');
  private place: Place | null = null;
  private left = 0;

  constructor(private readonly world: World, private readonly host: OffersHost) {
    this.box = button('', () => void this.play(), this.name);
    this.box.id = 'offer';
    this.box.hidden = true;
    document.getElementById('mine-hud')!.append(this.box);
  }

  /** Слиток готов: его можно удвоить. */
  won(): void {
    this.left = WAIT;
  }

  /** free — поверх игры ничего не открыто. */
  update(dt: number, { free, inTown }: { free: boolean; inTown: boolean }): void {
    if (this.left > 0) this.left -= dt;
    const want = free ? this.want(inTown) : null;
    const place = want && Ads.ready(want) ? want : null;
    if (place === this.place) return;
    this.place = place;
    this.box.hidden = !place;
    if (!place) return;
    this.name.textContent = tk(`ad_${place}`);
    this.box.setAttribute('aria-label', `${tk(`ad_${place}`)}. ${t('ad_watch')}`);
  }

  private want(inTown: boolean): Place | null {
    const { world } = this;
    if (inTown) return world.slack >= WORTH ? 'rush' : null;
    if (this.left > 0 && world.fresh.length) return 'twice';
    return world.here.phase === 'play' && !world.here.won && world.here.pickLeft < WORN ? 'mend' : null;
  }

  private async play(): Promise<void> {
    const { place, world } = this;
    if (!place) return;
    const y = (this.box.getBoundingClientRect().top - this.box.parentElement!.getBoundingClientRect().top) / (this.box.parentElement!.clientWidth || 1);
    if (!(await Ads.video(place))) return;
    const ok = place === 'mend' ? world.mend() : place === 'rush' ? world.rush() : world.twice().length > 0;
    if (ok) this.host.given(place, y);
  }
}

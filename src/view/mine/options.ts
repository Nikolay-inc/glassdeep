/** Настройки: чего добился мир, звук, язык, напоминания и аккаунт. */

import { FINDS } from '../../core/finds';
import { BUILDINGS } from '../../core/town';
import type { World } from '../../core/world';
import { Account } from '../../cloud/account';
import { getLocale, LANGS, t, type Lang } from '../../i18n';
import { askNotify, refusal } from '../../notify';
import { isNative, LEGAL_URL } from '../../platform';
import { canChoose, choose } from '../../money/admob';
import { Store } from '../../money/store';
import { track } from '../../stats';
import { change, settings } from '../../settings';
import { AccountWindow } from './account';
import { button, make } from './dom';

type Toggle = 'effects' | 'music' | 'vibration' | 'notify';

/** Название языка на нём самом: «Deutsch», а не «немецкий». */
const nameOf = (l: Lang): string => {
  const s = new Intl.DisplayNames([l], { type: 'language' }).of(l) ?? l;
  return s[0].toLocaleUpperCase(l) + s.slice(1);
};

export interface OptionsHost {
  toggled(shown: boolean): void;
  shop(): void;
  /** Язык сменился: мир сохранить и начать страницу заново. */
  restart(): void;
  version: string;
}

export class Options {
  shown = false;
  readonly account: AccountWindow;
  private readonly box = make('div', 'wall');

  constructor(private readonly world: World, private readonly host: OptionsHost) {
    this.box.id = 'options';
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', t('ui_settings'));
    document.getElementById('game')!.insertBefore(this.box, document.getElementById('mine-hud'));
    this.account = new AccountWindow((on) => {
      if (!on && this.shown) this.fill();
      host.toggled(on || this.shown);
    });
    Account.on((e) => {
      if (e.type === 'changed' && this.shown) this.fill();
    });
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

  private case(title: string, ...inside: Node[]): HTMLElement {
    return make('section', 'case', make('header', '', make('b', '', title)), ...inside);
  }

  private fill(): void {
    const shop = Store.available() ? [this.case(t('shop'), button('go', () => this.leave(), t('shop_open')))] : [];
    // Пока облако не подключено, входить некуда.
    this.box.replaceChildren(this.mine(), ...shop, this.switches(), ...(Account.configured ? [this.profile()] : []), this.papers(), make('p', 'version', this.host.version));
  }

  /** Конфиденциальность и условия: оба магазина требуют их внутри игры. */
  private papers(): HTMLElement {
    const link = (page: string, name: string): HTMLElement => {
      const a = make('a', '', name);
      // Страницы на двух языках: русским сразу показываем русскую часть.
      a.href = `${LEGAL_URL}${page}.html#${getLocale() === 'ru' ? 'ru' : 'en'}`;
      a.target = '_blank';
      a.rel = 'noopener';
      return a;
    };
    return make('p', 'papers', link('privacy', t('set_privacy')), link('terms', t('set_terms')));
  }

  /** Из настроек в лавку. */
  private leave(): void {
    this.close();
    this.host.shop();
  }

  /** Чего добился мир. */
  private mine(): HTMLElement {
    const { world } = this;
    const facts: [string, string][] = [
      [t('set_depth'), t('ui_m', { n: Math.round(world.metres) })],
      [t('set_built'), t('tag_of', { n: world.built.length, all: BUILDINGS.length })],
      [t('set_finds'), t('tag_of', { n: world.finds.length, all: FINDS.size })],
    ];
    return this.case(t('set_mine'), make('div', 'facts', ...facts.map(([name, value]) => make('div', '', make('b', '', value), make('small', '', name)))));
  }

  private toggle(key: Toggle, name: string): HTMLElement {
    const b = button('switch', () => {
      const on = !settings[key];
      if (key === 'notify' && on) return void askNotify().then((ok) => {
        this.fill();
        if (!ok) this.box.querySelector('.refusal')!.textContent = refusal();
      });
      change({ [key]: on });
      b.setAttribute('aria-checked', String(on));
    });
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(settings[key]));
    b.setAttribute('aria-label', name);
    return make('div', 'row', make('span', '', name), b);
  }

  private switches(): HTMLElement {
    // На iPhone в браузере вибрации нет, там и переключатель ни к чему.
    const buzz = isNative() || 'vibrate' in navigator;
    return this.case(
      t('ui_settings'),
      this.toggle('effects', t('set_effects')),
      this.toggle('music', t('set_music')),
      ...(buzz ? [this.toggle('vibration', t('set_vibration'))] : []),
      ...(isNative() ? [this.toggle('notify', t('set_notify')), make('p', 'dim refusal')] : []),
      this.languages(),
      ...(canChoose() ? [button('go quiet', () => void choose(), t('ad_choice'))] : []),
    );
  }

  private languages(): HTMLElement {
    const list = make('select');
    list.setAttribute('aria-label', t('set_language'));
    list.append(new Option(t('set_system'), ''), ...LANGS.map((l) => new Option(nameOf(l), l)));
    list.value = settings.lang ?? '';
    list.addEventListener('change', () => {
      change({ lang: (list.value || null) as Lang | null });
      track('language', { lang: list.value || 'system' });
      this.host.restart();
    });
    return make('div', 'row', make('span', '', t('set_language')), list);
  }

  private profile(): HTMLElement {
    const { user } = Account;
    return this.case(t('account'), make('p', user ? '' : 'dim', user ? user.email : t('auth_why')), button(user ? 'go quiet' : 'go', () => this.account.show(), t(user ? 'account' : 'auth_enter')));
  }
}

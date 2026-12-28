/** Окно аккаунта: вход, регистрация, новый пароль, удаление. Обычные HTML-формы: так работают менеджеры паролей и клавиатура телефона. */

import { Account, AccountError } from '../../cloud/account';
import { RESET_BY_MAIL } from '../../cloud/config';
import { PASSWORD_MIN, validateEmail, validatePassword, validatePasswordPair } from '../../cloud/validate';
import { t } from '../../i18n';
import { button, make } from './dom';

type Mode = 'login' | 'register' | 'forgot' | 'password' | 'account' | 'delete';

/** Поле с подписью. name нужен менеджеру паролей. */
function field(label: string, name: string, type: string, autocomplete: string, value = ''): { root: HTMLElement; input: HTMLInputElement } {
  const input = make('input');
  Object.assign(input, { name, type, value, maxLength: type === 'email' ? 254 : 72, required: true });
  input.setAttribute('autocomplete', autocomplete);
  const root = make('label', 'field', make('span', '', label), input);
  if (type === 'password') {
    const eye = button('eye', () => {
      const open = input.type === 'password';
      input.type = open ? 'text' : 'password';
      eye.textContent = t(open ? 'pw_hide' : 'pw_show');
    }, t('pw_show'));
    root.append(eye);
  }
  return { root, input };
}

export class AccountWindow {
  private readonly box = make('div');
  private readonly card = make('section', 'case');
  private note = make('p', 'note');

  constructor(private readonly toggled: (shown: boolean) => void) {
    this.box.id = 'account';
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-modal', 'true');
    this.box.setAttribute('aria-label', t('account'));
    this.box.append(this.card);
    document.getElementById('game')!.append(this.box);
    Account.on((e) => {
      if (e.type === 'recovery') this.show('password');
      if (e.type === 'link') {
        this.show('login');
        this.say(e.message);
      }
      if (e.type === 'sync' && this.shown && Account.user) this.box.querySelector('.sync')?.replaceChildren(this.status());
    });
  }

  get shown(): boolean {
    return !this.box.hidden;
  }

  show(mode: Mode = Account.user ? 'account' : 'login'): void {
    this.box.hidden = false;
    this.fill(mode);
    this.toggled(true);
  }

  close(): void {
    this.box.hidden = true;
    this.toggled(false);
  }

  private say(text: string, ok = false): void {
    this.note.textContent = text;
    this.note.classList.toggle('ok', ok);
  }

  private status(): string {
    const s = Account.status;
    return s === 'off' ? '' : t(s === 'synced' ? 'sync_synced' : s === 'syncing' ? 'sync_syncing' : 'sync_offline');
  }

  /** Кнопка с работой по сети: второй раз не нажать, ошибку покажем под формой. */
  private async run(b: HTMLButtonElement, job: () => Promise<void>): Promise<void> {
    b.disabled = true;
    this.say('');
    try {
      await job();
    } catch (e) {
      this.say(e instanceof AccountError ? e.message : t('e_generic'));
    } finally {
      b.disabled = false;
    }
  }

  private put(title: string, ...inside: Node[]): void {
    const close = button('shut', () => this.close(), '×');
    close.setAttribute('aria-label', t('ui_close'));
    this.card.replaceChildren(make('header', '', make('b', '', title), close), ...inside);
  }

  private form(submit: string, check: () => string | null, job: () => Promise<void>, ...fields: Node[]): HTMLFormElement {
    const b = make('button', 'go', submit);
    b.type = 'submit';
    const form = make('form', '', ...fields, b, this.note);
    form.noValidate = true;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const wrong = check();
      if (wrong) this.say(wrong);
      else void this.run(b, job);
    });
    return form;
  }

  private fill(mode: Mode, email = ''): void {
    this.note = make('p', 'note');
    this.note.setAttribute('role', 'status');
    if (!Account.configured) return this.put(t('account'), make('p', '', t('auth_no_server')), button('go', () => this.close(), t('ui_ok')));
    if (mode === 'account' && !Account.user) mode = 'login';

    if (mode === 'login' || mode === 'register') {
      const fresh = mode === 'register';
      const mail = field(t('auth_email'), 'email', 'email', 'username', email);
      const pw = field(t('auth_password'), 'password', 'password', fresh ? 'new-password' : 'current-password');
      const again = fresh ? field(t('auth_password_again'), 'again', 'password', 'new-password') : null;
      const tab = (to: 'login' | 'register', name: string): HTMLButtonElement => {
        const b = button('', () => this.fill(to, mail.input.value), name);
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(to === mode));
        return b;
      };
      const tabs = make('div', 'tabs', tab('login', t('auth_login_tab')), tab('register', t('auth_register_tab')));
      tabs.setAttribute('role', 'tablist');
      const form = this.form(
        t(fresh ? 'auth_register' : 'login'),
        () => validateEmail(mail.input.value) ?? (again ? validatePasswordPair(pw.input.value, again.input.value) : validatePassword(pw.input.value)),
        async () => {
          if (!fresh) await Account.signIn(mail.input.value, pw.input.value);
          else if ((await Account.signUp(mail.input.value, pw.input.value)) === 'confirm') {
            const to = mail.input.value.trim();
            this.fill('login', to);
            return this.say(t('auth_mail_sent', { email: to }), true);
          }
          this.close();
        },
        mail.root,
        pw.root,
        ...(again ? [again.root, make('small', '', t('auth_pw_min', { n: PASSWORD_MIN }))] : []),
      );
      this.put(t('account'), make('p', '', t('auth_why')), tabs, form, make('p', 'dim', t('auth_deeper')));
      if (!fresh && RESET_BY_MAIL) this.card.append(button('link', () => this.fill('forgot', mail.input.value), t('auth_forgot')));
      return;
    }
    if (mode === 'forgot') {
      const mail = field(t('auth_email'), 'email', 'email', 'username', email);
      const form = this.form(t('auth_send_link'), () => validateEmail(mail.input.value), async () => {
        await Account.askReset(mail.input.value);
        this.say(t('auth_reset_sent'), true);
      }, mail.root);
      return this.put(t('auth_new_password'), make('p', '', t('auth_reset_note')), form, button('link', () => this.fill('login', mail.input.value), t('auth_back_login')));
    }
    if (mode === 'password') {
      const pw = field(t('auth_new_password'), 'password', 'password', 'new-password');
      const again = field(t('auth_again'), 'again', 'password', 'new-password');
      const form = this.form(t('auth_save_password'), () => validatePasswordPair(pw.input.value, again.input.value), async () => {
        await Account.setPassword(pw.input.value);
        this.fill('account');
        this.say(t('auth_pw_updated'), true);
      }, pw.root, again.root, make('small', '', t('auth_pw_min', { n: PASSWORD_MIN })));
      return this.put(t('auth_set_new_password'), form);
    }
    const user = Account.user!;
    if (mode === 'delete') {
      const sure = button('go danger', (b) => void this.run(b, () => Account.remove()), t('auth_delete_forever'));
      return this.put(t('auth_delete_q'), make('p', '', t('auth_delete_text', { email: user.email })), sure, button('go quiet', () => this.fill('account'), t('auth_keep')), this.note);
    }
    this.put(
      t('account'),
      make('p', '', t('auth_logged_as', { email: user.email || t('auth_player') })),
      make('p', 'dim sync', this.status()),
      button('go quiet', () => this.fill('password'), t('auth_change_password')),
      button('go quiet', (b) => void this.run(b, () => Account.signOut()), t('auth_logout')),
      this.note,
      button('link', () => this.fill('delete'), t('auth_delete')),
    );
  }
}

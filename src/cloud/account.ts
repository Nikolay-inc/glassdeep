/** Аккаунт на Supabase: вход и регистрация по почте и паролю, выход, удаление. Играть можно и без него. Перенесено из Hay Wagon. */

import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { WORLD, disk } from '../disk';
import { t } from '../i18n';
import { isNative } from '../platform';
import { openedAt, swapWorld } from '../storage';
import { KEY, URL_, cloudReady, returnTo } from './config';
import { CloudSync, type CloudStore, type SyncStatus } from './sync';
import type { Payload } from './payload';
import { authErrorMessage, normalizeEmail } from './validate';

export interface User {
  id: string;
  email: string;
}

/** changed — вошёл или вышел, recovery — пришёл по ссылке из письма, link — ссылка не сработала, sync — облако. */
export type AccountEvent = { type: 'changed' | 'recovery' | 'sync' } | { type: 'link'; message: string };

/** Ошибка с текстом, который можно показать игроку. */
export class AccountError extends Error {}

/** Таблица public.saves из supabase/001_init.sql: одна строка на игрока, доступ только к своей. */
const table = (client: SupabaseClient): CloudStore => ({
  async load(user) {
    const { data, error } = await client.from('saves').select('data').eq('user_id', user).maybeSingle();
    if (error) throw error;
    return (data?.data as Payload | undefined) ?? null;
  },
  async peek(user) {
    const { data, error } = await client.from('saves').select('v:data->v,at:data->at,rank:data->rank').eq('user_id', user).maybeSingle();
    if (error) throw error;
    return data as unknown as Payload | null;
  },
  async save(user, p) {
    const { error } = await client.from('saves').upsert({ user_id: user, version: p.v, data: p, updated_at: new Date(p.at).toISOString() });
    if (error) throw error;
  },
});

class AccountService {
  user: User | null = null;
  private client: SupabaseClient | null = null;
  private sync: CloudSync | null = null;
  private readonly listeners = new Set<(e: AccountEvent) => void>();

  readonly configured = cloudReady();

  get status(): SyncStatus {
    return this.sync?.status ?? 'off';
  }

  on(f: (e: AccountEvent) => void): void {
    this.listeners.add(f);
  }

  private emit(e: AccountEvent): void {
    for (const f of this.listeners) f(e);
  }

  /** Библиотека Supabase большая, поэтому грузится отдельно и только с ключами. Прошлый вход восстанавливается сам. */
  async init(): Promise<void> {
    if (this.client || !this.configured) return;
    const params = new URLSearchParams(location.hash.replace(/^#/, '') || location.search);
    const code = params.get('error_code') ?? params.get('error');
    if (code) this.emit({ type: 'link', message: authErrorMessage({ code }) });
    const { createClient } = await import('@supabase/supabase-js');
    const prefs = isNative() ? (await import('@capacitor/preferences')).Preferences : null;
    this.client = createClient(URL_, KEY, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: !prefs,
        storage: prefs ? { getItem: async (key) => (await prefs.get({ key })).value, setItem: (key, value) => prefs.set({ key, value }), removeItem: (key) => prefs.remove({ key }) } : undefined,
      },
    });
    this.sync = new CloudSync(table(this.client), { raw: () => disk.read(WORLD), adopt: (raw) => void swapWorld(raw) });
    this.sync.onStatus = () => this.emit({ type: 'sync' });
    this.client.auth.onAuthStateChange((event, session) => {
      this.enter(session, event === 'INITIAL_SESSION');
      if (event === 'PASSWORD_RECOVERY') this.emit({ type: 'recovery' });
      this.cleanUrl();
    });
  }

  /** restored — вход с прошлого раза, а не сейчас. */
  private enter(session: Session | null, restored: boolean): void {
    const u = session?.user;
    this.user = u ? { id: u.id, email: u.email ?? '' } : null;
    // Ждать Supabase внутри его же обработчика нельзя: он встанет намертво.
    setTimeout(() => (this.user ? void this.sync!.start(this.user.id, restored ? openedAt : null) : this.sync!.stop()), 0);
    this.emit({ type: 'changed' });
  }

  private get api(): SupabaseClient {
    if (!this.client) throw new AccountError(t('auth_not_configured'));
    return this.client;
  }

  /** Мир на устройстве сохранился. */
  touch(): void {
    this.sync?.touch();
  }

  /** Игру сворачивают: отправить мир сейчас. */
  async flush(): Promise<void> {
    await this.sync?.push();
  }

  /** confirm — запасной путь, если в Supabase включат подтверждение почты. */
  async signUp(email: string, password: string): Promise<'in' | 'confirm'> {
    const { data, error } = await this.api.auth.signUp({ email: normalizeEmail(email), password, options: { emailRedirectTo: returnTo() } });
    if (error) throw new AccountError(authErrorMessage(error));
    // О занятой почте Supabase прямо не говорит: присылает игрока без способов входа.
    if (data.user?.identities?.length === 0) throw new AccountError(authErrorMessage({ code: 'user_already_exists' }));
    return data.session ? 'in' : 'confirm';
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await this.api.auth.signInWithPassword({ email: normalizeEmail(email), password });
    if (error) throw new AccountError(authErrorMessage(error));
  }

  /** Выйти. Сначала мир уходит в облако: не дошёл — не выходим, иначе он пропадёт. На устройстве начинается новый. */
  async signOut(): Promise<void> {
    if (this.sync && !(await this.sync.push())) throw new AccountError(t('e_network'));
    this.sync?.stop();
    await this.api.auth.signOut({ scope: 'local' });
    await swapWorld(null);
  }

  async askReset(email: string): Promise<void> {
    const { error } = await this.api.auth.resetPasswordForEmail(normalizeEmail(email), { redirectTo: returnTo() });
    if (error) throw new AccountError(authErrorMessage(error));
  }

  async setPassword(password: string): Promise<void> {
    const { error } = await this.api.auth.updateUser({ password });
    if (error) throw new AccountError(authErrorMessage(error));
  }

  /** Удалить аккаунт вместе с миром в облаке. На устройстве игра начинается заново. */
  async remove(): Promise<void> {
    const { error } = await this.api.rpc('delete_my_account');
    if (error) throw new AccountError(authErrorMessage(error));
    this.sync?.stop();
    await this.api.auth.signOut({ scope: 'local' });
    await swapWorld(null);
  }

  /** Убрать из адреса следы ссылки из письма, остальные параметры оставить. */
  private cleanUrl(): void {
    const url = new URL(location.href);
    for (const k of ['code', 'error', 'error_code', 'error_description', 'type']) url.searchParams.delete(k);
    if (/error|access_token/.test(url.hash)) url.hash = '';
    if (url.href !== location.href) history.replaceState(null, '', url);
  }
}

export const Account = new AccountService();

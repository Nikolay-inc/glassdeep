/**
 * Облако, пока игрок вошёл в аккаунт. Мир — это ходы, прорытые рукой, поэтому два мира не смешать: побеждает целиком тот,
 * что глубже, а при равной глубине — более новый.
 */

import { further, rankOf, unwrap, wrap, type Payload } from './payload';

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'offline';

export interface CloudStore {
  load(user: string): Promise<Payload | null>;
  /** Только вес и время: сравнить, не скачивая мир. */
  peek(user: string): Promise<Pick<Payload, 'v' | 'at' | 'rank'> | null>;
  save(user: string, p: Payload): Promise<void>;
}

export interface SyncHost {
  /** Сохранение этого устройства. */
  raw(): string | null;
  /** В облаке мир дальше: поставить его. */
  adopt(raw: string): void;
}

export class CloudSync {
  status: SyncStatus = 'off';
  onStatus: (s: SyncStatus) => void = () => undefined;
  private user: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sent = 0;
  /** Когда на этом устройстве играли в прошлый раз. Нужно один раз, при запуске: сохранения этого запуска новее любого облака. */
  private before: number | null = null;
  private busy: Promise<boolean> = Promise.resolve(true);

  constructor(private readonly store: CloudStore, private readonly host: SyncHost, private readonly every = 60_000) {}

  private set(s: SyncStatus): void {
    if (s === this.status) return;
    this.status = s;
    this.onStatus(s);
  }

  async start(user: string, before: number | null = null): Promise<void> {
    if (this.user === user) return;
    this.stop();
    this.user = user;
    this.before = before;
    await this.push();
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.user = null;
    this.sent = 0;
    this.set('off');
  }

  /** Мир на устройстве изменился. В облако он уйдёт не чаще раза в every. */
  touch(): void {
    if (this.user) this.timer ??= setTimeout(() => void this.push(), this.every);
  }

  /** Отправить сейчас. false — не вышло, в облаке старый мир. */
  push(): Promise<boolean> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    return (this.busy = this.busy.then(() => this.send()));
  }

  private async send(): Promise<boolean> {
    const { user } = this;
    if (!user) return true;
    this.set('syncing');
    try {
      const raw = this.host.raw();
      const there = await this.store.peek(user);
      if (this.user !== user) return true;
      // На другом устройстве игра новее, её мир здесь не прочесть. Не трогаем.
      if (there && there.v > 1) return this.fail();
      const at = raw ? Number(JSON.parse(raw).at) || 0 : 0;
      const d = there ? further(there.rank, rankOf(raw)) || (this.sent ? 0 : there.at - (this.before ?? at)) : 0;
      if (there && d > 0) {
        const cloud = await this.store.load(user);
        if (this.user !== user || !cloud) return true;
        const text = await unwrap(cloud);
        // Битый мир ничего не весит: такой не ставим.
        if (rankOf(text).length) {
          this.set('synced');
          this.host.adopt(text);
          return true;
        }
      }
      if (raw && at !== this.sent) {
        await this.store.save(user, await wrap(raw));
        this.sent = at;
      }
      if (this.user === user) this.set('synced');
      return true;
    } catch {
      return this.fail();
    }
  }

  private fail(): boolean {
    if (this.user) this.set('offline');
    return false;
  }
}

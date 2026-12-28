/**
 * Firebase Analytics в приложении. Сбор выключен в Info.plist и AndroidManifest.xml, включает его только этот файл: где
 * согласие не нужно — сразу, в Евросоюзе — после «да» в форме Google (money/admob.ts). Пакет Firebase ставим вместе с ключами
 * владельца: без GoogleService-Info.plist приложение с ним падает при запуске. Пакета нет — события просто никуда не уходят.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { onAnswer, statsAnswer } from '../money/admob';
import { needsConsent } from '../money/consent';
import { isNative } from '../platform';
import { setProvider, type EventName, type Params } from '.';

interface Plugin {
  setEnabled(o: { enabled: boolean }): Promise<void>;
  logEvent(o: { name: string; params?: Record<string, string | number> }): Promise<void>;
}

/** Событие игры → событие Firebase. session_start Firebase считает сама, имя занято. Флагов у неё нет, строки — до 100 знаков. */
export function toFirebase(name: EventName, params: Params): { name: string; params: Record<string, string | number> } | null {
  if (name === 'session_start') return null;
  return { name, params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === 'boolean' ? Number(v) : typeof v === 'string' ? v.slice(0, 100) : v])) };
}

/** Звать один раз при запуске. */
export function startStats(zone = Intl.DateTimeFormat().resolvedOptions().timeZone): void {
  if (!isNative() || !Capacitor.isPluginAvailable('FirebaseAnalytics')) return setProvider(null);
  const plugin = registerPlugin<Plugin>('FirebaseAnalytics');
  let on: boolean | null = null;
  const sync = async (): Promise<void> => {
    // Формы ещё не было — решает часовой пояс.
    const allowed = (await statsAnswer().catch(() => null)) ?? !needsConsent(zone);
    if (allowed === on) return;
    on = allowed;
    await plugin.setEnabled({ enabled: allowed }).catch(() => undefined);
    setProvider(
      allowed
        ? (name, params) => {
            const e = toFirebase(name, params);
            if (e) void plugin.logEvent(e).catch(() => undefined);
          }
        : null,
    );
  };
  onAnswer(() => void sync());
  void sync();
}

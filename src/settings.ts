/** Настройки устройства. В облако не уходят: на телефоне и на компьютере они свои. */

import { SETTINGS, disk } from './disk';
import { isLang, type Lang } from './i18n';

export interface Settings {
  /** null — как на устройстве. */
  lang: Lang | null;
  effects: boolean;
  music: boolean;
  vibration: boolean;
  /** Напоминания: игрок разрешил их и системе, и игре. */
  notify: boolean;
  /** Систему уже спрашивали про уведомления: второй раз сами не спрашиваем. */
  asked: boolean;
}

/** Чинит каждое поле отдельно: одно битое значение не сбрасывает остальные. */
export function parseSettings(raw: string | null): Settings {
  let d: Partial<Record<keyof Settings, unknown>> = {};
  try {
    d = JSON.parse(raw ?? '{}') ?? {};
  } catch {
    /* битые настройки — берём обычные */
  }
  return { lang: isLang(d.lang) ? d.lang : null, effects: d.effects !== false, music: d.music !== false, vibration: d.vibration !== false, notify: d.notify === true, asked: d.asked === true };
}

export const settings: Settings = parseSettings(null);
const listeners = new Set<(s: Settings) => void>();

export function loadSettings(): Settings {
  return Object.assign(settings, parseSettings(disk.read(SETTINGS)));
}

export function change(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  disk.write(SETTINGS, JSON.stringify(settings));
  for (const f of listeners) f(settings);
}

export function onSettings(f: (s: Settings) => void): void {
  listeners.add(f);
  f(settings);
}

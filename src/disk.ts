/**
 * Память устройства. В браузере это localStorage, в приложении — Preferences: localStorage внутри приложения система
 * может очистить. Читаем сразу всё в память, поэтому игра работает с диском без ожидания, а записи уходят с задержкой.
 */

import { isNative } from './platform';

/** То, что нужно от Preferences. В тестах — заглушка. */
export interface Prefs {
  get(o: { key: string }): Promise<{ value: string | null }>;
  set(o: { key: string; value: string }): Promise<void>;
  remove(o: { key: string }): Promise<void>;
}

export interface Disk {
  read(key: string): string | null;
  /** false — память занята или закрыта. */
  write(key: string, value: string): boolean;
  remove(key: string): void;
  /** Дописать отложенное прямо сейчас: игру сворачивают. */
  flush(): Promise<void>;
}

export const WORLD = 'glassdeep.world';
export const SETTINGS = 'glassdeep.settings';
/** Показанная реклама и право «Без рекламы». */
export const MONEY = 'glassdeep.money';
/** День последнего напоминания. */
export const NOTE = 'glassdeep.note';
/** Журнал: сколько копали каждый участок и где были обвалы. */
export const STATS = 'glassdeep.stats';
/** Первый и последний день игры на этом устройстве. */
export const DAYS = 'glassdeep.days';

const browser: Disk = {
  read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* память недоступна, стирать нечего */
    }
  },
  flush: async () => undefined,
};

/** Мир весит сотни килобайт, поэтому несколько сохранений подряд сливаются в одну запись. */
export async function prefsDisk(prefs: Prefs, keys: readonly string[] = [WORLD, SETTINGS, MONEY, NOTE, STATS, DAYS], delay = 2000): Promise<Disk> {
  const memory = new Map<string, string>();
  for (const key of keys) {
    const { value } = await prefs.get({ key });
    if (value !== null) memory.set(key, value);
  }
  const dirty = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let chain = Promise.resolve();
  const out = (): Promise<void> => {
    if (timer) clearTimeout(timer);
    timer = null;
    const batch = [...dirty];
    dirty.clear();
    chain = chain.then(async () => {
      for (const key of batch) {
        const value = memory.get(key);
        // Запись не удалась — попробуем вместе со следующей.
        await (value === undefined ? prefs.remove({ key }) : prefs.set({ key, value })).catch(() => void dirty.add(key));
      }
    });
    return chain;
  };
  const later = (key: string): void => {
    dirty.add(key);
    timer ??= setTimeout(() => void out(), delay);
  };
  return {
    read: (key) => memory.get(key) ?? null,
    write(key, value) {
      memory.set(key, value);
      later(key);
      return true;
    },
    remove(key) {
      memory.delete(key);
      later(key);
    },
    flush: out,
  };
}

export let disk: Disk = browser;

/** Открыть память до начала игры. */
export async function openDisk(): Promise<void> {
  if (isNative()) disk = await prefsDisk((await import('@capacitor/preferences')).Preferences);
}

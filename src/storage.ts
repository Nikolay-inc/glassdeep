/** Сохранение мира на устройстве. */

import { World } from './core/world';
import { WORLD, disk } from './disk';

export interface Saved {
  world: World;
  /** Строка мира в центре экрана. */
  cy: number;
  /** Сколько секунд игра была закрыта. */
  away: number;
  /** Какие подсказки бригадир уже дал. */
  seen: string[];
}

/** Секунды с момента at. Если часы на телефоне перевели назад — ноль, если вперёд — не больше месяца. */
export const since = (at: number): number => (at > 0 ? Math.max(0, Math.min(30 * 86400, (Date.now() - at) / 1000)) : 0);

/** Какой сегодня день: дней с начала 1970 года по местным часам. */
export const today = (now = Date.now()): number => Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);

/** Мир подменили целиком (облако, выход из аккаунта), страница перезагружается: старый поверх не пишем. */
let frozen = false;
/** Когда в эту игру играли в прошлый раз, мс. */
export let openedAt = 0;

export function loadWorld(): Saved | null {
  try {
    const raw = disk.read(WORLD);
    if (!raw) return null;
    const d = JSON.parse(raw);
    openedAt = Number(d.at) || 0;
    return { world: World.load(d.world), cy: Number(d.cy) || 0, away: since(Number(d.at)), seen: Array.isArray(d.seen) ? d.seen : [] };
  } catch (e) {
    console.warn('Сохранение не прочиталось, мир начинается заново', e);
    return null;
  }
}

export function saveWorld(world: World, cy: number, seen: Iterable<string> = []): boolean {
  // Память занята — играть можно, но мир не переживёт перезагрузку.
  return !frozen && disk.write(WORLD, JSON.stringify({ world: world.save(), cy, at: Date.now(), seen: [...seen] }));
}

export function clearWorld(): void {
  disk.remove(WORLD);
}

/** Поставить другой мир вместо этого и начать с него. null — новый мир. */
export async function swapWorld(raw: string | null): Promise<void> {
  frozen = true;
  if (raw === null) clearWorld();
  else disk.write(WORLD, raw);
  await disk.flush();
  location.reload();
}

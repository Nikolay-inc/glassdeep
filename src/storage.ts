/** Сохранение мира на устройстве. */

import { World } from './core/world';

const KEY = 'glassdeep.world';

export interface Saved {
  world: World;
  /** Строка мира в центре экрана. */
  cy: number;
  /** Сколько секунд игра была закрыта. */
  away: number;
}

/** Секунды с момента at. Если часы на телефоне перевели назад — ноль, если вперёд — не больше месяца. */
export const since = (at: number): number => (at > 0 ? Math.max(0, Math.min(30 * 86400, (Date.now() - at) / 1000)) : 0);

export function loadWorld(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return { world: World.load(d.world), cy: Number(d.cy) || 0, away: since(Number(d.at)) };
  } catch (e) {
    console.warn('Сохранение не прочиталось, мир начинается заново', e);
    return null;
  }
}

export function saveWorld(world: World, cy: number): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ world: world.save(), cy, at: Date.now() }));
    return true;
  } catch {
    // Память занята или закрыта: играть можно, но мир не переживёт перезагрузку.
    return false;
  }
}

export function clearWorld(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* хранилище недоступно, стирать нечего */
  }
}

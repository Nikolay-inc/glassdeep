/** Сохранение мира на устройстве. */

import { World } from './core/world';

const KEY = 'glassdeep.world';

export interface Saved {
  world: World;
  /** Строка мира в центре экрана. */
  cy: number;
}

export function loadWorld(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return { world: World.load(d.world), cy: Number(d.cy) || 0 };
  } catch (e) {
    console.warn('Сохранение не прочиталось, мир начинается заново', e);
    return null;
  }
}

export function saveWorld(world: World, cy: number): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ world: world.save(), cy }));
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

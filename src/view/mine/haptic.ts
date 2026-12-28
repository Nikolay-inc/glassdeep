/** Вибрация: короткие толчки на удары, долгий — на обвал и взрыв. Там, где телефон не умеет, ничего не происходит. */

export const BUZZ = { tap: 12, stone: 8, full: 18, fall: [40, 30, 90, 40, 120], blast: [120, 40, 60], melt: [20, 60, 30], prize: [15, 50, 25] } as const;

let on = true;
/** Не чаще: иначе частые удары сливаются в гул. */
const GAP = 90;
let last = 0;

export const vibration = (enabled: boolean): void => void (on = enabled);

export function buzz(kind: keyof typeof BUZZ): void {
  const now = performance.now();
  if (!on || now - last < GAP) return;
  last = now;
  const p = BUZZ[kind];
  // В Safari вибрации нет вовсе.
  navigator.vibrate?.(typeof p === 'number' ? p : [...p]);
}

/** Вибрация: короткие толчки на удары, долгий — на обвал и взрыв. Там, где телефон не умеет, ничего не происходит. */

import { isNative } from '../../platform';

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
  if (isNative()) return void native(kind);
  const p = BUZZ[kind];
  // В Safari вибрации нет вовсе.
  navigator.vibrate?.(typeof p === 'number' ? p : [...p]);
}

/** В приложении — настоящая отдача телефона. Долгие толчки складываем из нескольких ударов. */
async function native(kind: keyof typeof BUZZ): Promise<void> {
  const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
  const hit = (style: 'Light' | 'Medium' | 'Heavy') => Haptics.impact({ style: ImpactStyle[style] });
  if (kind === 'prize') return Haptics.notification({ type: NotificationType.Success });
  if (kind === 'tap' || kind === 'stone') return hit('Light');
  if (kind === 'full') return hit('Medium');
  const beats = kind === 'blast' ? [0, 90] : kind === 'fall' ? [0, 80, 190, 330] : [0, 80];
  for (const at of beats) setTimeout(() => void hit(kind === 'melt' ? 'Medium' : 'Heavy').catch(() => undefined), at);
}

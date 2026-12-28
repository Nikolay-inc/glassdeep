/** Напоминания в приложении: ставятся, когда игру свернули, и снимаются, когда вернулись. В браузере их нет. */

import type { World } from './core/world';
import { disk } from './disk';
import { t, tk } from './i18n';
import { planNotes } from './notes';
import { isNative } from './platform';
import { change, settings } from './settings';
import { today } from './storage';

const IDS = [101, 102, 103];
const LAST = 'glassdeep.note';
/** Когда сработает поставленное. */
let planned: number[] = [];
let away = false;
/** К системе обращаемся по одному: снять можно только то, что уже поставлено. */
let queue: Promise<void> = Promise.resolve();
const inTurn = (job: () => Promise<void>): Promise<void> => (queue = queue.then(job).catch(() => undefined));
// Сам плагин из async-функции возвращать нельзя: у него «есть» любой метод, и промис принял бы его за другой промис и завис.
const load = () => import('@capacitor/local-notifications');

async function drop(): Promise<void> {
  const { LocalNotifications: notes } = await load();
  await notes.cancel({ notifications: IDS.map((id) => ({ id })) });
  await notes.removeAllDeliveredNotifications();
}

/** Спросить разрешение у системы. */
export async function askNotify(): Promise<boolean> {
  if (!isNative()) return false;
  const { LocalNotifications } = await load();
  const ok = await LocalNotifications.requestPermissions().then(
    (r) => r.display === 'granted',
    () => false,
  );
  change({ notify: ok, asked: true });
  return ok;
}

/** Первый подарок дня взят — самое время предложить напоминание. Спрашиваем один раз, дальше решает переключатель. */
export const offerNotify = (): void => {
  if (isNative() && !settings.asked && !settings.notify) void askNotify();
};

export async function scheduleNotes(world: World, now = Date.now()): Promise<void> {
  if (!isNative()) return;
  away = true;
  if (!settings.notify) return;
  const list = planNotes(world, now, Number(disk.read(LAST)) || 0);
  planned = list.map((n) => n.at);
  await inTurn(async () => {
    if (!away) return;
    const { LocalNotifications } = await load();
    await LocalNotifications.schedule({ notifications: list.map((n, i) => ({ id: IDS[i], title: 'Glassdeep', body: tk(`note_${n.kind}`), schedule: { at: new Date(n.at) } })) });
    // Вернулись, пока ставили.
    if (!away) await drop();
  });
}

export async function clearNotes(now = Date.now()): Promise<void> {
  if (!isNative()) return;
  away = false;
  // Сегодня уже напоминали — до завтра молчим.
  if (planned.some((at) => at <= now && today(at) === today(now))) disk.write(LAST, String(today(now)));
  planned = [];
  await inTurn(async () => {
    if (!away) await drop();
  });
}

/** Чем объяснить игроку, что система не пускает. */
export const refusal = (): string => t('set_notify_off');

/**
 * Реклама. Игра знает только Ads, показывает её «поставщик» — AdMob в приложении (admob.ts). Пока он не запущен, и всегда
 * в браузере, кнопок роликов нет. В разработке ?ads=fake — заглушка: ролик сразу досмотрен.
 */

import { today } from '../storage';
import { track } from '../stats';
import { keep, purse } from './purse';
import { due, left, watched, type Place } from './rules';

export interface AdProvider {
  videoLoaded(): boolean;
  /** true — досмотрен до награды. */
  showVideo(): Promise<boolean>;
  interLoaded(): boolean;
  showInter(): Promise<boolean>;
}

const FAKE: AdProvider = { videoLoaded: () => true, showVideo: async () => true, interLoaded: () => true, showInter: async () => true };
const fake = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ads') === 'fake';

let provider: AdProvider | null = fake ? FAKE : null;
export const setAdProvider = (p: AdProvider | null): void => void (provider = p);

const opened = Date.now();
/** Ролик закрывает игру целиком. Касание игры позже этого срока значит, что ролика на экране нет, а SDK промолчал. */
const STUCK = 5000;
let shownAt = 0;
let giveUp: (() => void) | null = null;
const listeners = new Set<(on: boolean) => void>();

async function show(run: () => Promise<boolean>): Promise<boolean> {
  if (Ads.busy) return false;
  Ads.busy = true;
  shownAt = Date.now();
  for (const f of listeners) f(true);
  try {
    return await Promise.race([run(), new Promise<boolean>((done) => (giveUp = () => done(false)))]);
  } catch {
    return false;
  } finally {
    Ads.busy = false;
    giveUp = null;
    for (const f of listeners) f(false);
  }
}

export const Ads = {
  /** Реклама на экране: мир стоит, звук молчит. */
  busy: false,

  /** Есть ли ролик для этого места. Нет — кнопку не показываем. */
  ready: (place: Place): boolean => !!provider?.videoLoaded() && !Ads.busy && left(purse(), place, today()) > 0,

  /** Показать ролик. true — награда положена. */
  async video(place: Place): Promise<boolean> {
    if (!Ads.ready(place)) return false;
    const ok = await show(() => provider!.showVideo());
    if (ok) keep(watched(purse(), place, today(), Date.now()));
    track(ok ? 'ad_video' : 'ad_skip', { place });
    return ok;
  },

  /** Игрок спускается глубже. section — номер пройденного участка с единицы. */
  async deeper(section: number): Promise<boolean> {
    if (!provider?.interLoaded() || !due(purse(), section, Date.now(), opened)) return false;
    const ok = await show(() => provider!.showInter());
    if (ok) keep({ ...purse(), inter: Date.now() });
    if (ok) track('ad_between', { section });
    return ok;
  },

  /** Реклама открылась или закрылась. */
  onShow: (f: (on: boolean) => void): void => void listeners.add(f),

  /** Игрок коснулся игры, а ответа от SDK нет: ролика уже не видно, отпускаем игру. */
  touched(now = Date.now()): void {
    if (giveUp && now - shownAt > STUCK) giveUp();
  },
};

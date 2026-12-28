/**
 * AdMob в приложении. Порядок запуска: согласие Google (Евросоюз) → на iPhone системный запрос отслеживания → SDK → загрузка
 * роликов. До ответа о согласии ни одного рекламного запроса не уходит. Правила показа — ads.ts и rules.ts.
 */

import type { AdMobPlugin } from '@capacitor-community/admob';
import { isNative, platform } from '../platform';
import { setAdProvider, type AdProvider } from './ads';
import { debugBuild, units, type Os } from './config';
import { needsConsent, personal, statsAllowed, type Tcf } from './consent';

type Sdk = typeof import('@capacitor-community/admob');

/** Сколько ждём ответ о согласии: без сети запрос может висеть. Саму форму не торопим, игрок её читает. */
const ANSWER = 10_000;
/** Повтор после неудачи: загрузка ролика и сам запуск. */
const RETRY = 45_000;

/** Плагин лежит внутри объекта: у «голого» await спросит .then, и ответа не будет никогда. */
let sdk: Promise<{ m: Sdk; a: AdMobPlugin }> | null = null;
const load = (): Promise<{ m: Sdk; a: AdMobPlugin }> => (sdk ??= import('@capacitor-community/admob').then((m) => ({ m, a: m.AdMob })));

const within = <T>(p: Promise<T>, ms: number): Promise<T> => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

const zoneNow = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Системные окна отбирают у игры звук: просим приложение вернуть сессию, а звук соберётся заново при касании. */
function soundBack(): void {
  const w = window as { webkit?: { messageHandlers?: { gameAudio?: { postMessage(m: string): Promise<unknown> } } } };
  void w.webkit?.messageHandlers?.gameAudio?.postMessage('restore').catch(() => undefined);
  window.dispatchEvent(new Event('audio-reset'));
}

let again = false;
/** Нужна ли в настройках кнопка «Выбор рекламы»: Google требует её там, где показывали форму согласия. */
export const canChoose = (): boolean => again;

const heard = new Set<() => void>();
/** Игрок ответил в форме согласия: статистику пора включить или выключить. */
export const onAnswer = (f: () => void): void => void heard.add(f);

/** Ответ формы о статистике, лежит на устройстве. null — форма ещё не спрашивала. */
export async function statsAnswer(): Promise<boolean | null> {
  if (!isNative()) return null;
  return statsAllowed(await answer());
}

async function answer(): Promise<Tcf> {
  const { a } = await load();
  return (a as unknown as { getTcfConsent(): Promise<Tcf> }).getTcfConsent();
}

/** Согласие. true — рекламу можно запрашивать. */
async function consent(zone: string | undefined): Promise<boolean> {
  const { m, a } = await load();
  try {
    const info = await within(a.requestConsentInfo(debugBuild() ? { debugGeography: m.AdmobConsentDebugGeography.EEA } : {}), ANSWER);
    again = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
    if (!info.isConsentFormAvailable || info.status !== m.AdmobConsentStatus.REQUIRED) return info.canRequestAds;
    const after = await a.showConsentForm().finally(soundBack);
    again = String(after.privacyOptionsRequirementStatus) === 'REQUIRED';
    for (const f of heard) f();
    return after.canRequestAds;
  } catch {
    // Ответа нет. Где согласие не нужно, реклама возможна и так, в Евросоюзе ждём следующей попытки.
    return !needsConsent(zone);
  }
}

/** Системный запрос отслеживания на iPhone, после формы согласия. Отказ рекламу не выключает, только подбор под игрока. */
async function askTracking(): Promise<void> {
  if (platform() !== 'ios') return;
  const { a } = await load();
  try {
    if (personal(await answer()) && (await a.trackingAuthorizationStatus()).status === 'notDetermined') await a.requestTrackingAuthorization().finally(soundBack);
  } catch {
    // Запроса нет — считаем, что не разрешено.
  }
}

/** Один вид рекламы: держит загруженный ролик, после показа и неудачи грузит следующий. */
function slot(prepare: () => Promise<unknown>): { ready: () => boolean; warm: () => Promise<void>; used: () => void } {
  let loaded = false;
  let loading = false;
  const warm = async (): Promise<void> => {
    if (loaded || loading) return;
    loading = true;
    try {
      await prepare();
      loaded = true;
    } catch {
      setTimeout(() => void warm(), RETRY);
    } finally {
      loading = false;
    }
  };
  return { ready: () => loaded, warm, used: () => void (loaded = false) };
}

/** Показать и дождаться закрытия. Слушатели снимаются в любом случае. */
async function played(events: { closed: string; failed: string; reward?: string }, run: (a: AdMobPlugin) => Promise<unknown>): Promise<boolean> {
  const { a } = await load();
  const listen = a.addListener.bind(a) as unknown as (e: string, f: () => void) => Promise<{ remove(): Promise<void> }>;
  const handles: Promise<{ remove(): Promise<void> }>[] = [];
  let ok = !events.reward;
  try {
    return await new Promise<boolean>((done) => {
      if (events.reward) handles.push(listen(events.reward, () => (ok = true)));
      // Награда иногда приходит чуть позже закрытия.
      handles.push(listen(events.closed, () => setTimeout(() => done(ok), events.reward ? 300 : 0)));
      handles.push(listen(events.failed, () => done(false)));
      void Promise.all(handles).then(() => run(a)).catch(() => done(false));
    });
  } finally {
    for (const h of handles) void h.then((x) => x.remove()).catch(() => undefined);
    soundBack();
  }
}

async function provider(os: Os): Promise<AdProvider> {
  const { m, a } = await load();
  await a.initialize({ maxAdContentRating: m.MaxAdContentRating.ParentalGuidance, tagForChildDirectedTreatment: false, tagForUnderAgeOfConsent: false });
  const unit = units(os);
  const video = slot(() => a.prepareRewardVideoAd({ adId: unit.video }));
  const inter = slot(() => a.prepareInterstitial({ adId: unit.inter }));
  void video.warm();
  void inter.warm();
  const show = async (s: typeof video, run: () => Promise<boolean>): Promise<boolean> => {
    s.used();
    try {
      return await run();
    } finally {
      void s.warm();
    }
  };
  const R = m.RewardAdPluginEvents;
  const I = m.InterstitialAdPluginEvents;
  return {
    videoLoaded: video.ready,
    interLoaded: inter.ready,
    showVideo: () => show(video, () => played({ closed: R.Dismissed, failed: R.FailedToShow, reward: R.Rewarded }, (x) => x.showRewardVideoAd())),
    showInter: () => show(inter, () => played({ closed: I.Dismissed, failed: I.FailedToShow }, (x) => x.showInterstitial())),
  };
}

let state: 'off' | 'busy' | 'on' = 'off';
let retryAt = 0;

/** Запустить рекламу. Зовём, когда обучение позади и игрок не копает. Повторный вызов ничего не делает, после неудачи ждём RETRY. */
export async function startAds(now = Date.now(), zone = zoneNow()): Promise<void> {
  if (!isNative() || state !== 'off' || now < retryAt) return;
  state = 'busy';
  try {
    if (!(await consent(zone))) throw new Error('no consent');
    await askTracking();
    setAdProvider(await provider(platform() as Os));
    state = 'on';
  } catch {
    state = 'off';
    retryAt = Date.now() + RETRY;
  }
}

/** «Выбор рекламы» в настройках: снова форма Google. false — не открылась. */
export async function choose(): Promise<boolean> {
  try {
    const { a } = await load();
    await a.showPrivacyOptionsForm().finally(soundBack);
    for (const f of heard) f();
    return true;
  } catch {
    return false;
  }
}

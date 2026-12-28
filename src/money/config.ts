/**
 * Публичные идентификаторы рекламы и покупок. Их можно хранить в коде: они и так лежат внутри приложения. Секретные ключи
 * (sk_…, .p8, файл сервисного аккаунта) сюда не класть. ID приложений AdMob стоят ещё в AndroidManifest.xml и Info.plist,
 * tests/money.test.ts сверяет их с этим файлом.
 */

import { Capacitor } from '@capacitor/core';

export type Os = 'android' | 'ios';
interface Units {
  app: string;
  video: string;
  inter: string;
}

/** Тестовые блоки Google: https://developers.google.com/admob/android/test-ads и …/ios/test-ads. */
export const TEST: Readonly<Record<Os, Units>> = {
  android: { app: 'ca-app-pub-3940256099942544~3347511713', video: 'ca-app-pub-3940256099942544/5224354917', inter: 'ca-app-pub-3940256099942544/1033173712' },
  ios: { app: 'ca-app-pub-3940256099942544~1458002511', video: 'ca-app-pub-3940256099942544/1712485313', inter: 'ca-app-pub-3940256099942544/4411468910' },
};

/** Боевые блоки. Пусто, пока владелец не завёл приложение в AdMob: до этого идёт тестовая реклама. */
export const LIVE: Partial<Readonly<Record<Os, Units>>> = {};

/** Публичные ключи RevenueCat. Пусто, пока владелец не завёл проект: тогда покупок просто нет, остальное работает. */
export const REVENUECAT: Partial<Readonly<Record<Os, string>>> = {};
/** Право в RevenueCat, которое дают starter и noads. */
export const NO_ADS = 'no_ads';
export const productId = (id: string): string => `com.severgames.glassdeep.${id}`;

/**
 * Сборка для разработки. Веб-часть у Debug и Release одна, поэтому спрашиваем само приложение. Боевая реклама в такой сборке —
 * риск блокировки аккаунта за «свои» показы.
 */
export const debugBuild = (): boolean => Capacitor.DEBUG !== false;

/** Тестовая реклама идёт везде, кроме сборки для магазина (VITE_LIVE_ADS=1): тестировщики нажимают на ролики, а Google считает это обманом. */
export const testAds = (): boolean => import.meta.env.VITE_LIVE_ADS !== '1' || debugBuild();

export const units = (os: Os, test = testAds()): Units => (test ? TEST[os] : (LIVE[os] ?? TEST[os]));

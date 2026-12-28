/** Где запущена игра: в приложении (Capacitor) или в браузере. */

import { Capacitor } from '@capacitor/core';

export const isNative = (): boolean => Capacitor.isNativePlatform();
export const platform = (): 'ios' | 'android' | 'web' => Capacitor.getPlatform() as 'ios' | 'android' | 'web';

/** Адрес игры в браузере: ссылки из писем в приложении ведут сюда. */
export const WEB_URL = 'https://nikolay-inc.github.io/glassdeep/';
/** Страницы из папки public/legal/. В приложении открываются в браузере телефона. */
export const LEGAL_URL = `${WEB_URL}legal/`;

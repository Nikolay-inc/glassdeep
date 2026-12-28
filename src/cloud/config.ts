/** Ключи Supabase приходят при сборке. Без них облако выключено, мир живёт на устройстве. */

import { WEB_URL, isNative } from '../platform';

export const URL_: string = import.meta.env.VITE_SUPABASE_URL ?? '';
export const KEY: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';

export const cloudReady = (): boolean => URL_.startsWith('https://') && KEY.length > 20;

/** Куда вернуть игрока по ссылке из письма. */
export const returnTo = (): string => (isNative() ? WEB_URL : `${location.origin}${import.meta.env.BASE_URL}`);

/**
 * «Забыли пароль?» показываем, только когда у Supabase настроена своя почта (SMTP): встроенная до игроков письма
 * не доставляет.
 */
export const RESET_BY_MAIL = false;

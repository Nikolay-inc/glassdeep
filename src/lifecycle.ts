/** Приложение свернули — дописать мир на диск и в облако, поставить напоминания. Вернулись — снять их. В браузере то же делает сама сцена. */

import { Account } from './cloud/account';
import type { World } from './core/world';
import { disk } from './disk';
import { clearNotes, scheduleNotes } from './notify';
import { isNative } from './platform';
import type { MineScene } from './view/MineScene';

/** Отступы от системных панелей Android: «верх,право,низ,лево» от MainActivity.java. */
export function insets(text: string | undefined): [top: number, bottom: number] {
  const [top, , bottom] = (text ?? '').split(',').map((v) => Math.max(0, parseFloat(v) || 0));
  return [top ?? 0, bottom ?? 0];
}

function fitPanels(): void {
  const api = (window as { AndroidInsets?: { get(): string } }).AndroidInsets;
  if (!api) return;
  const put = (): void => {
    const [top, bottom] = insets(api.get());
    document.documentElement.style.setProperty('--top', `${top}px`);
    document.documentElement.style.setProperty('--bottom', `${bottom}px`);
  };
  put();
  window.addEventListener('androidinsets', put);
}

export function watchApp(scene: MineScene, world: World): void {
  if (!isNative()) return;
  fitPanels();
  void clearNotes();
  // Заставка держится, пока не готов первый кадр.
  requestAnimationFrame(() => requestAnimationFrame(() => void import('@capacitor/splash-screen').then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 250 }))));
  void import('@capacitor/app').then(({ App }) => {
    // pause — игры на экране уже нет. Под рекламой, окном покупки и шторкой на iPhone он не приходит, и это верно.
    void App.addListener('pause', () => {
      scene.store();
      void disk.flush();
      void Account.flush();
      void scheduleNotes(world);
    });
    void App.addListener('resume', () => void clearNotes());
    void App.addListener('backButton', () => {
      if (!scene.back()) void App.minimizeApp();
    });
  });
}

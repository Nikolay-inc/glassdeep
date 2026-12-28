/** Приложение свернули — дописать мир на диск и в облако, поставить напоминания. Вернулись — снять их. В браузере то же делает сама сцена. */

import { Account } from './cloud/account';
import type { World } from './core/world';
import { disk } from './disk';
import { clearNotes, scheduleNotes } from './notify';
import { isNative } from './platform';
import type { MineScene } from './view/MineScene';

export function watchApp(scene: MineScene, world: World): void {
  if (!isNative()) return;
  void clearNotes();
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

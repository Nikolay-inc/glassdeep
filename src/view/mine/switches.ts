/** Переключатели стенда ?lab=1. Спрятаны за одной кнопкой, чтобы не закрывать картинку. */

import type { MineScene } from '../MineScene';
import { LEVELS, LEVEL_NAMES } from './quality';

export class Switches {
  constructor(scene: MineScene) {
    const box = document.createElement('div');
    box.id = 'lab';
    document.getElementById('game')!.append(box);
    const button = (label: () => string, click: () => void): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label();
      b.addEventListener('click', () => {
        click();
        b.textContent = label();
      });
      box.append(b);
      return b;
    };
    const { picker } = scene;
    const open = button(() => 'Стенд', () => open.setAttribute('aria-expanded', String(box.classList.toggle('open'))));
    button(() => `Свет: ${scene.mine.lit ? 'есть' : 'нет'}`, () => (scene.mine.lit = !scene.mine.lit));
    button(() => `Качество: ${LEVEL_NAMES[picker.level]}`, () => picker.fix(LEVELS[(LEVELS.indexOf(picker.level) + 1) % 3]));
    button(() => `Материалы: ${scene.mine.materials ? 'есть' : 'нет'}`, () => (scene.mine.materials = !scene.mine.materials));
    button(() => 'Плавка', () => scene.world.here.fillAndMelt());
    button(() => 'Показ', () => scene.demo());
    button(() => 'Обвал', () => scene.collapse());
  }
}

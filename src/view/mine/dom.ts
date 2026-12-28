/** Мелочи для окон и табличек поверх картинки. */

import type { Loot, Tool } from '../../core/rewards';
import type { Art } from '../art';

export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, kind = '', ...inside: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (kind) e.className = kind;
  e.append(...inside);
  return e;
};

export const button = (kind: string, click: (b: HTMLButtonElement) => void, ...inside: (Node | string)[]): HTMLButtonElement => {
  const b = make('button', kind, ...inside);
  b.type = 'button';
  b.addEventListener('click', () => click(b));
  return b;
};

/** Надпись в узкой кнопке. Длинное слово на другом языке не режется, а становится мельче. */
export function fit(e: HTMLElement, text: string): void {
  e.textContent = text;
  e.style.fontSize = '';
  const room = e.parentElement?.clientWidth ?? 0;
  const wide = e.offsetWidth;
  if (room && wide > room) e.style.fontSize = `${Math.max(0.6, room / wide).toFixed(3)}em`;
}

/** Картинка-значок. Не загрузилась — пустой список, рядом всё равно есть надпись. */
export function icon(art: Art, name: string): HTMLImageElement[] {
  const image = art.image(name)?.cloneNode() as HTMLImageElement | undefined;
  if (!image) return [];
  image.className = 'icon';
  image.alt = '';
  image.draggable = false;
  return [image];
}

export const TOOL_ICON: Readonly<Record<Tool, string>> = { prop: 'support', charge: 'dynamite', pick: 'ic_pickaxe' };

/** Содержимое награды: значок и число. */
export const items = ({ coins, tools = {} }: Loot): { icon: string; n: number }[] => [
  ...(coins ? [{ icon: 'ic_coin', n: coins }] : []),
  ...(Object.entries(tools) as [Tool, number][]).map(([t, n]) => ({ icon: TOOL_ICON[t], n })),
];

/** Кристаллы в глубокой породе. Стоят в стороне от песка; если игрок всё же подкопал — гаснут. */

import { DIRT, STONE, W } from '../core/sand';

export interface Crystal {
  section: number;
  /** Середина основания в клетках участка. */
  x: number;
  y: number;
  /** Высота в клетках. */
  h: number;
  name: string;
  color: number;
}

const COLORS = { cr_purple: 0xb06cff, cr_blue: 0x4f9dff, cr_teal: 0x3fe6cf, cr_pink: 0xff6cc4 };
const at = (section: number, x: number, y: number, h: number, name: keyof typeof COLORS): Crystal => ({
  section, x, y, h, name, color: COLORS[name],
});

export const CRYSTALS: readonly Crystal[] = [
  at(2, 92, 171, 22, 'cr_teal'),
  at(2, 157, 128, 24, 'cr_purple'),
  at(3, 24, 78, 28, 'cr_purple'),
  at(3, 152, 62, 23, 'cr_teal'),
  at(3, 90, 169, 21, 'cr_pink'),
  at(3, 30, 148, 21, 'cr_blue'),
  at(3, 155, 152, 26, 'cr_blue'),
  at(4, 100, 66, 27, 'cr_purple'),
  at(4, 15, 74, 21, 'cr_teal'),
  at(4, 62, 170, 20, 'cr_pink'),
  at(4, 160, 166, 19, 'cr_blue'),
];

/** Клетки, на которых держится кристалл: основание и ствол. */
export function footprint(c: Crystal): number[] {
  const cells: number[] = [];
  for (const [dx, dy] of [[-0.18, 0], [0, 0], [0.18, 0], [-0.2, 0.25], [0.2, 0.25], [0, 0.5], [0, 0.9]]) {
    cells.push(Math.round(c.y - dy * c.h) * W + Math.round(c.x + dx * c.h));
  }
  return cells;
}

export const isRock = (cell: number): boolean => cell === DIRT || cell === STONE;

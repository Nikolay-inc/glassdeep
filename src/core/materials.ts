/** Материалы шахты. Клетка материала: 32 × (номер + 1) + оттенок 0..31. */

export const MATERIALS = ['coal', 'quartz', 'iron', 'copper', 'gold'] as const;
export type Material = (typeof MATERIALS)[number];

const SHADES = 32;
/** Клетки с такими оттенками везут на себе крупный кусок: примерно каждая десятая. */
export const LUMP_SHADE = 29;

export const cellOf = (m: Material, shade: number): number => SHADES * (MATERIALS.indexOf(m) + 1) + shade;
/** Номер материала или -1, если в клетке порода или пустота. */
export const materialOf = (cell: number): number => (cell >> 5) - 1;
export const shadeOf = (cell: number): number => cell & (SHADES - 1);
export const isLump = (cell: number): boolean => cell >= SHADES && shadeOf(cell) >= LUMP_SHADE;

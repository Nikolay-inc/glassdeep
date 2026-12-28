/** Материалы шахты. Клетка материала: 32 × (номер + 1) + оттенок 0..31. */

export const MATERIALS = ['coal', 'quartz', 'iron', 'copper', 'gold'] as const;
export type Material = (typeof MATERIALS)[number];

/** Что принимает бункер: один материал или шихту для стали, уголь с железом один к двум. */
export type Load = Material | 'steel';
/** Из чего состоит загрузка бункера и какая доля объёма нужна. */
export const PARTS: Record<Load, readonly (readonly [Material, number])[]> = {
  coal: [['coal', 1]],
  quartz: [['quartz', 1]],
  iron: [['iron', 1]],
  copper: [['copper', 1]],
  gold: [['gold', 1]],
  steel: [['coal', 1 / 3], ['iron', 2 / 3]],
};
/** Доля сверх этой в шихте уже лишняя: считается чужим куском. */
export const SLACK = 1.2;

const SHADES = 32;
/** Клетки с такими оттенками везут на себе крупный кусок: примерно каждая десятая. */
export const LUMP_SHADE = 29;

export const cellOf = (m: Material, shade: number): number => SHADES * (MATERIALS.indexOf(m) + 1) + shade;
/** Номер материала или -1, если в клетке порода или пустота. */
export const materialOf = (cell: number): number => (cell >> 5) - 1;
export const shadeOf = (cell: number): number => cell & (SHADES - 1);
export const isLump = (cell: number): boolean => cell >= SHADES && shadeOf(cell) >= LUMP_SHADE;

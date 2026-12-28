/** Пласты породы: где в глине лежит бурый камень, с какой глубины он сплошной и где начинается гранит. Строки мира. */

/** Вторая зона, 450 метров, и третья, 900 метров. */
const ROCK = 4896;
export const GRANITE = 9792;

const LAYERS: readonly (readonly [number, number])[] = [
  [104, 330],
  [1010, 1240],
  [1830, 2190],
  [2830, 3110],
  [3760, 4200],
  [ROCK, 1e6],
];
/** Прослойки гранита в буром камне, а с третьей зоны он сплошной. */
const DEEP: readonly (readonly [number, number])[] = [
  [8020, 8190],
  [8960, 9200],
  [GRANITE, 1e6],
];

export interface Strata {
  /** false — глина с пластами камня, true — камень с пластами гранита. */
  deep: boolean;
  /** Верхняя и нижняя строка ближайшего пласта. */
  layer: readonly [number, number];
}

/** Ближайший к середине экрана пласт. Между пластами больше экрана, поэтому второй в кадр не попадает. */
export function strataNear(y: number): Strata {
  const deep = y > (ROCK + DEEP[0][0]) / 2;
  const far = ([a, b]: readonly [number, number]): number => Math.max(a - y, y - b, 0);
  return { deep, layer: (deep ? DEEP : LAYERS).reduce((best, l) => (far(l) < far(best) ? l : best)) };
}

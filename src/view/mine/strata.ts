/** Пласты породы: где в глине лежит бурый камень, а с какой глубины он сплошной. Строки мира. */

const LAYERS: readonly (readonly [number, number])[] = [
  [104, 330],
  [1010, 1240],
  [1830, 2190],
  [2830, 3110],
  [3760, 4200],
  // Вторая зона, 450 метров и глубже.
  [4896, 1e6],
];

/** Ближайший к середине экрана пласт. Между пластами больше экрана, поэтому второй в кадр не попадает. */
export const layerNear = (y: number): readonly [number, number] => {
  const far = ([a, b]: readonly [number, number]): number => Math.max(a - y, y - b, 0);
  return LAYERS.reduce((best, l) => (far(l) < far(best) ? l : best));
};

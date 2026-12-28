/**
 * Рецепты участков для генератора. Ритм каждой девятки: урок, два лёгких, четыре с ростом, передышка, испытание.
 * Число бункеров каждого вида подогнано под цены построек, см. раздел 5 PLAN.md.
 */
import type { Recipe } from '../src/core/generate';

export const RECIPES: Record<number, Recipe & { note: string }> = {
  10: { note: 'Урок: люк в полке открывается тапом', takes: ['quartz'], boulders: 0, gates: 1, effort: 0.55 },
  11: { note: 'Люк и валун', takes: ['quartz'], boulders: 1, gates: 1, effort: 0.58 },
  13: { note: 'Три бункера и один люк', takes: ['quartz', 'quartz'], boulders: 1, gates: 1, effort: 0.64 },
  14: { note: 'Люк между валунами', takes: ['quartz', 'quartz'], boulders: 2, gates: 1, effort: 0.66 },
  15: { note: 'Три валуна, без устройств', takes: ['quartz', 'quartz'], boulders: 3, effort: 0.68 },
  16: { note: 'Два люка', takes: ['quartz', 'quartz'], boulders: 1, gates: 2, effort: 0.7 },
  17: { note: 'Передышка', takes: ['quartz'], boulders: 1, gates: 1, effort: 0.52 },
  18: { note: 'Испытание: два люка и два валуна', takes: ['quartz', 'quartz'], boulders: 2, gates: 2, effort: 0.72 },

  19: { note: 'Урок: динамит в граните, первое железо', takes: ['iron'], boulders: 0, charges: 1, effort: 0.55 },
  20: { note: 'Динамит и валун', takes: ['iron'], boulders: 1, charges: 1, effort: 0.58 },
  21: { note: 'Уголь, железо и песок сразу', takes: ['iron', 'quartz'], boulders: 2, effort: 0.6 },
  22: { note: 'Три материала и плита', takes: ['iron', 'quartz'], boulders: 1, charges: 1, effort: 0.65 },
  23: { note: 'Два бункера железа', takes: ['iron', 'iron'], boulders: 1, charges: 1, effort: 0.67 },
  24: { note: 'Люк и динамит', takes: ['iron', 'quartz'], boulders: 0, gates: 1, charges: 1, effort: 0.68 },
  25: { note: 'Две плиты', takes: ['iron', 'iron'], boulders: 0, charges: 2, effort: 0.7 },
  26: { note: 'Передышка', takes: ['iron'], boulders: 2, effort: 0.52 },
  27: { note: 'Испытание: две плиты и валун', takes: ['iron', 'quartz'], boulders: 1, charges: 2, effort: 0.73 },
  28: { note: 'Урок: разделитель делит струю пополам', takes: ['iron', 'iron'], boulders: 0, one: 'split', effort: 0.55 },
  29: { note: 'Лёгкий: люк и валун', takes: ['quartz'], boulders: 2, gates: 1, effort: 0.58 },
  30: { note: 'Динамит между залежами', takes: ['iron', 'quartz'], boulders: 1, charges: 1, effort: 0.62 },
  31: { note: 'Разделитель и валун', takes: ['iron', 'iron'], boulders: 1, one: 'split', effort: 0.66 },
  32: { note: 'Люк, динамит и валун', takes: ['iron', 'quartz'], boulders: 1, gates: 1, charges: 1, effort: 0.69 },
  33: { note: 'Две плиты, три материала', takes: ['iron', 'quartz'], boulders: 0, charges: 2, effort: 0.7 },
  34: { note: 'Разделитель и два валуна', takes: ['iron', 'iron'], boulders: 2, one: 'split', effort: 0.7 },
  35: { note: 'Передышка', takes: ['quartz'], boulders: 1, charges: 1, effort: 0.52 },
  36: { note: 'Испытание: люк, динамит, два валуна', takes: ['iron', 'quartz'], boulders: 2, gates: 1, charges: 1, effort: 0.74 },

  37: { note: 'Урок: твёрдый пласт берёт только динамит, первая медь', takes: ['copper'], boulders: 0, band: { decoys: 0 }, effort: 0.55 },
  38: { note: 'Пласт и лишний заряд', takes: ['copper', 'copper'], boulders: 0, band: { decoys: 1 }, effort: 0.58 },
  39: { note: 'Медь и песок между валунами', takes: ['copper', 'quartz'], boulders: 2, effort: 0.6 },
  40: { note: 'Медь и железо под пластом', takes: ['copper', 'iron'], boulders: 0, band: { decoys: 1 }, effort: 0.66 },
  41: { note: 'Разделитель для меди', takes: ['copper', 'copper'], boulders: 1, one: 'split', effort: 0.68 },
  42: { note: 'Пласт и валун', takes: ['copper', 'iron'], boulders: 1, band: { decoys: 0 }, effort: 0.7 },
  43: { note: 'Люк и плита', takes: ['copper', 'iron'], boulders: 1, gates: 1, charges: 1, effort: 0.7 },
  44: { note: 'Передышка', takes: ['copper'], boulders: 0, band: { decoys: 1 }, effort: 0.52 },
  45: { note: 'Испытание: пласт, лишний заряд, валун', takes: ['copper', 'copper'], boulders: 1, band: { decoys: 1 }, effort: 0.74 },
  46: { note: 'Урок: сталь, уголь и железо в одном бункере', takes: ['steel'], boulders: 0, effort: 0.55 },
  47: { note: 'Лёгкий: пласт', takes: ['copper', 'iron'], boulders: 0, band: { decoys: 0 }, effort: 0.6 },
  48: { note: 'Сталь и медь', takes: ['copper', 'steel'], boulders: 0, effort: 0.64 },
  49: { note: 'Пласт и люк', takes: ['copper', 'iron'], boulders: 0, gates: 1, band: { decoys: 0 }, effort: 0.68 },
  50: { note: 'Две плиты', takes: ['copper', 'iron'], boulders: 1, charges: 2, effort: 0.7 },
  51: { note: 'Сталь и медь между валунами', takes: ['copper', 'steel'], boulders: 1, effort: 0.7 },
  52: { note: 'Одна жила на два бункера', takes: ['copper', 'copper'], boulders: 2, one: 'split', effort: 0.72 },
  53: { note: 'Передышка', takes: ['copper'], boulders: 1, charges: 1, effort: 0.52 },
  54: { note: 'Испытание: сталь, медь и плита', takes: ['copper', 'steel'], boulders: 0, charges: 1, effort: 0.74 },
};

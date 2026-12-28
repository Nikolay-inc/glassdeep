/** Картинки из public/art. Чего нет в списке или не загрузилось, то игра рисует кодом. */

import list from './art.json';

export interface Entry {
  /** Отпечаток файла: с ним браузер не возьмёт из кеша старую картинку. */
  v: string;
  bytes: number;
  /** Размер файла в точках. */
  w: number;
  h: number;
  /** Размер на экране в клетках мира. У породы — период повтора. */
  cells?: [number, number];
  /** Окна дома сверху вниз: левый верхний и правый нижний углы в точках файла. */
  windows?: [number, number, number, number][];
}

export const ART = list as unknown as Record<string, Entry>;

/** Что нужно игре на старте: первая зона и поверхность. Остальное догружается, когда понадобится. */
const START =
  /^(tex_(clay|rock|wall)|(lump|pile)_(coal|iron|quartz)|hopper|firebox|furnace|minecart|mould|lantern|support|spout|beam|rails|chain|boulder|sky|headframe|b_smelter|foreman|face|lift|hatch|ui_(button|plate|tube)|ic_(pickaxe|collapse|mine|depth)|ingot)([._]|$)/;
/** Что появляется глубже: номер участка с нуля, к которому картинки должны быть готовы. */
const LATER: readonly (readonly [number, RegExp])[] = [
  [9, /^(gate_|girder)/],
  [18, /^(dynamite|splitter|tex_granite)/],
  [36, /^(lump|pile)_copper/],
  // Находки игру не держат: без картинки вместо вещи просто блестит порода.
  [Infinity, /^(thing|relic|fossil|gem)_/],
  // Город тоже достраивается на глазах: дома встают, как только загрузятся.
  [Infinity, /^(b_|prop_|train|ic_coin)/],
];
/** Картинки, без которых участок section не показать. */
export const startNames = (section = 0): string[] =>
  Object.keys(ART).filter((n) => START.test(n) || LATER.some(([from, names]) => from <= section && names.test(n)));

export const artUrl = (name: string): string => `${import.meta.env.BASE_URL}art/${name}.webp?v=${ART[name].v}`;

export type Pictures = Map<string, HTMLImageElement>;

export class Art {
  /** null — картинка уже на видеокарте, распакованная копия отпущена: вместе они заняли бы сотни мегабайт. */
  private readonly images: Map<string, HTMLImageElement | null>;

  constructor(images: Pictures) {
    this.images = images;
  }

  /** Всё, что понадобится глубже и ещё не загружено. Картинки встанут на место, когда их отдадут в add. */
  later(): Promise<Pictures> {
    return load(startNames(Infinity).filter((n) => !this.images.has(n)));
  }

  add(more: Pictures): void {
    for (const [name, image] of more) this.images.set(name, image);
  }

  /** Всё на видеокарте: распакованные копии больше не нужны. */
  release(): void {
    for (const name of this.images.keys()) this.images.set(name, null);
  }

  /** Видеокарта забыла картинки, например iPhone отобрал память у свёрнутой игры. Загружаем их снова. */
  async refill(): Promise<void> {
    this.add(await load([...this.images.keys()]));
  }

  has(...names: string[]): boolean {
    return names.every((n) => this.images.has(n));
  }

  image(name: string): HTMLImageElement | null {
    const had = this.images.get(name);
    if (had !== null) return had ?? null;
    // Значок для таблички. Файл браузер помнит, поэтому он появляется сразу.
    const image = new Image();
    image.src = artUrl(name);
    this.images.set(name, image);
    return image;
  }

  /** Все загруженные картинки с таким началом имени, например все камни. */
  names(prefix: string): string[] {
    return [...this.images.keys()].filter((n) => n.startsWith(prefix) && !n.includes('.'));
  }

  /** Размер на экране в клетках. */
  cells(name: string): [number, number] {
    return ART[name].cells ?? [ART[name].w / 12, ART[name].h / 12];
  }
}

/** Загружает картинки пачкой. Какая не пришла, вместо той игра рисует кодом. */
async function load(names: readonly string[]): Promise<Pictures> {
  const images: Pictures = new Map();
  await Promise.all(
    names.map(async (name) => {
      const image = new Image();
      image.src = artUrl(name);
      try {
        await image.decode();
        images.set(name, image);
      } catch {
        /* рисунок кодом уже есть */
      }
    }),
  );
  return images;
}

export const loadArt = async (section: number): Promise<Art> => new Art(await load(startNames(section)));

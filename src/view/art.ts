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
  /^(tex_(clay|rock|wall)|(lump|pile)_(coal|iron|quartz)|hopper|firebox|furnace|minecart|mould|lantern|support|spout|beam|rails|chain|boulder|sky|headframe|b_(smelter|house)|foreman|lift|hatch|ui_(button|plate|tube)|ic_(pickaxe|collapse|mine|depth)|ingot)([._]|$)/;
export const startNames = (): string[] => Object.keys(ART).filter((n) => START.test(n));

export const artUrl = (name: string): string => `${import.meta.env.BASE_URL}art/${name}.webp?v=${ART[name].v}`;

export class Art {
  constructor(private readonly images: ReadonlyMap<string, HTMLImageElement>) {}

  has(...names: string[]): boolean {
    return names.every((n) => this.images.has(n));
  }

  image(name: string): HTMLImageElement | null {
    return this.images.get(name) ?? null;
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

export async function loadArt(): Promise<Art> {
  const images = new Map<string, HTMLImageElement>();
  await Promise.all(
    startNames().map(async (name) => {
      const image = new Image();
      image.src = artUrl(name);
      try {
        await image.decode();
        images.set(name, image);
      } catch {
        // Картинка не пришла — на её месте останется рисунок кодом.
      }
    }),
  );
  return new Art(images);
}

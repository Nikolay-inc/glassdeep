/** Мир для облака: сжатая копия и её вес, чтобы сравнивать миры, не распаковывая. */

export interface Payload {
  v: 1;
  /** Когда сохранили, мс. */
  at: number;
  /** Насколько далеко зашёл мир: участки, постройки, находки. Сравнивается слева направо. */
  rank: number[];
  /** Сохранение целиком: gzip и base64. */
  gz: string;
}

/** Вес мира из строки сохранения. Пустой или битый мир весит меньше любого. */
export function rankOf(raw: string | null): number[] {
  try {
    const w = JSON.parse(raw ?? '').world;
    return [w.sections.length, w.sections.at(-1).won ? 1 : 0, w.built.length, w.finds.length];
  } catch {
    return [];
  }
}

/** Больше нуля — a дальше, чем b. */
export function further(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

const pipe = (bytes: BlobPart, by: GenericTransformStream): Response => new Response(new Blob([bytes]).stream().pipeThrough(by as ReadableWritablePair<Uint8Array, Uint8Array>));

export async function wrap(raw: string): Promise<Payload> {
  const bytes = new Uint8Array(await pipe(raw, new CompressionStream('gzip')).arrayBuffer());
  let text = '';
  // Кусками: слишком длинный список аргументов роняет браузер.
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { v: 1, at: Number(JSON.parse(raw).at) || 0, rank: rankOf(raw), gz: btoa(text) };
}

export const unwrap = (p: Payload): Promise<string> => pipe(Uint8Array.from(atob(p.gz), (c) => c.charCodeAt(0)), new DecompressionStream('gzip')).text();

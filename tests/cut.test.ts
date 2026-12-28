import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — скрипт без типов
import { artList } from '../scripts/art-list.mjs';
// @ts-expect-error — скрипт без типов
import { cut } from '../scripts/cut.mjs';

const draw = (body: string, w = 600, h = 400): Buffer =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`);
const jpg = (body: string, w?: number, h?: number): Promise<Buffer> => sharp(draw(body, w, h)).jpeg({ quality: 95 }).toBuffer();

async function pixel(data: Buffer, fx: number, fy: number): Promise<number[]> {
  const { data: raw, info } = await sharp(data).raw().toBuffer({ resolveWithObject: true });
  const i = (Math.floor(fy * (info.height - 1)) * info.width + Math.floor(fx * (info.width - 1))) * info.channels;
  return [...raw.subarray(i, i + info.channels)];
}

describe('вырезание', () => {
  it('white: фон, тень снизу и белое внутри кольца становятся прозрачными', async () => {
    const ring = '<filter id="b"><feGaussianBlur stdDeviation="9"/></filter><ellipse cx="300" cy="334" rx="150" ry="14" fill="#c8c8c8" filter="url(#b)"/><circle cx="300" cy="200" r="110" fill="none" stroke="#8a5a30" stroke-width="40"/>';
    const [r] = await cut(await jpg(ring), 'white', 'hatch');
    const { width, height } = await sharp(r.data).metadata();
    expect(Math.abs(width! - height!)).toBeLessThan(12);
    expect((await pixel(r.data, 0.5, 0.5))[3]).toBe(0);
    expect((await pixel(r.data, 0.5, 0.08))[3]).toBe(255);
    expect((await pixel(r.data, 0, 0))[3]).toBe(0);
  });

  it('лист нарезается слева направо, сверху вниз', async () => {
    const colors = ['#c02020', '#20c020', '#2020c0', '#c0c020', '#c020c0', '#208080'];
    const sheet = colors.map((c, i) => `<circle cx="${100 + (i % 3) * 200}" cy="${100 + Math.floor(i / 3) * 200}" r="${40 + i * 4}" fill="${c}"/>`).join('');
    const parts = await cut(await jpg(sheet), 'white', 'boulders', ['a', 'b', 'c', 'd', 'e', 'f']);
    expect(parts.map((p: { name: string }) => p.name)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    for (const [i, p] of parts.entries()) {
      const [r, g, b] = await pixel(p.data, 0.5, 0.5);
      const want = [1, 3, 5].map((k) => parseInt(colors[i].slice(k, k + 2), 16));
      [r, g, b].forEach((v, k) => expect(Math.abs(v - want[k])).toBeLessThan(12));
    }
  });

  it('тесно стоящие предметы всё равно разрезаются', async () => {
    const parts = await cut(await jpg('<rect x="60" y="80" width="150" height="240" fill="#666"/><rect x="217" y="80" width="150" height="240" fill="#844"/><rect x="374" y="80" width="150" height="240" fill="#484"/>'), 'white', 'boulders', ['a', 'b', 'c']);
    for (const p of parts) expect(Math.abs((await sharp(p.data).metadata()).width! - 158)).toBeLessThan(6);
  });

  it('просвет в раме вырезается, а белое пламя в фонаре остаётся', async () => {
    const frame = '<rect x="100" y="60" width="400" height="280" fill="#4a3522"/><rect x="140" y="100" width="100" height="200" fill="#fff"/>';
    const lamp = '<defs><radialGradient id="g"><stop offset=".45" stop-color="#fffdf6"/><stop offset=".8" stop-color="#ffc860"/><stop offset="1" stop-color="#4a3522"/></radialGradient></defs><circle cx="390" cy="200" r="46" fill="url(#g)"/>';
    const [r] = await cut(await jpg(frame + lamp), 'white', 'headframe');
    expect((await pixel(r.data, 0.225, 0.5))[3]).toBe(0);
    expect((await pixel(r.data, 0.725, 0.5))[3]).toBe(255);
  });

  it('слипшиеся предметы не принимаются', async () => {
    await expect(cut(await jpg('<rect x="50" y="50" width="500" height="300" fill="#555"/>'), 'white', 'boulders', ['a', 'b', 'c'])).rejects.toThrow('слиплись');
  });

  it('green: полость прозрачная, маска её повторяет', async () => {
    const [art, back, hole] = await cut(await jpg('<path d="M80 60H520L420 350H180Z" fill="#705030"/><path d="M120 60H480L390 320H210Z" fill="#10f020"/>'), 'green', 'hopper');
    expect([art.name, back.name, hole.name]).toEqual(['hopper', 'hopper.back', 'hopper.hole']);
    expect((await pixel(art.data, 0.5, 0.5))[3]).toBe(0);
    const inside = await pixel(back.data, 0.5, 0.5);
    expect(inside[3]).toBe(255);
    expect(inside[0]).toBeGreaterThan(inside[1]);
    expect((await pixel(hole.data, 0.5, 0.5))[0]).toBe(255);
    expect((await pixel(hole.data, 0.5, 0.98))[0]).toBe(0);
    const [r, g, b, a] = await pixel(art.data, 0.5, 0.955);
    expect(a).toBe(255);
    expect(g).toBeLessThanOrEqual(Math.max(r, b));
    await expect(cut(await jpg('<circle cx="300" cy="200" r="90" fill="#705030"/>'), 'green', 'hopper')).rejects.toThrow('зелёной');
  });

  it('texture: противоположные края сходятся', async () => {
    const noise = '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="4"/></filter><rect width="500" height="500" filter="url(#n)"/>';
    const [t] = await cut(await jpg(noise, 500, 500), 'texture', 'tex_clay');
    const { data, info } = await sharp(t.data).raw().toBuffer({ resolveWithObject: true });
    const gap = (ax: number, bx: number): number => {
      let sum = 0;
      for (let y = 0; y < info.height; y++) sum += Math.abs(data[(y * info.width + ax) * 3] - data[(y * info.width + bx) * 3]);
      return sum / info.height;
    };
    // Переход через край не заметнее, чем между соседними столбцами внутри.
    expect(gap(0, info.width - 1)).toBeLessThan(gap(200, 201) * 1.6 + 1);
  });
});

it('ART.md: у каждой картинки свой тип, а имена не повторяются', () => {
  const list = artList();
  expect(list.length).toBeGreaterThan(50);
  for (const e of list) expect(['white', 'black', 'green', 'texture', 'full'], e.name).toContain(e.type);
  const names = list.flatMap((e: { name: string; parts: string[] }) => (e.parts.length ? e.parts : [e.name]));
  expect(new Set(names).size).toBe(names.length);
});

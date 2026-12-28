import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART, startNames } from '../src/view/art';

const files = readdirSync('public/art').sort();

describe('картинки', () => {
  it('список совпадает с файлами в public/art', () => {
    expect(files).toEqual(Object.keys(ART).map((n) => `${n}.webp`).sort());
    for (const [name, e] of Object.entries(ART)) {
      const data = readFileSync(`public/art/${name}.webp`);
      expect(data.length, name).toBe(e.bytes);
      expect(createHash('sha256').update(data).digest('hex').startsWith(e.v), name).toBe(true);
    }
  });

  it('на старте загружается не больше 4 МБ', () => {
    const total = startNames().reduce((a, n) => a + ART[n].bytes, 0);
    expect(total).toBeLessThanOrEqual(4 * 1024 * 1024);
  });

  it('у каждой маски и карты рельефа есть своя картинка', () => {
    for (const [name, e] of Object.entries(ART)) {
      const [base, kind] = name.split('.');
      if (!kind) continue;
      expect(ART[base], name).toBeDefined();
      if (kind === 'n') {
        // Рельеф — лента из трёх карт одна под другой. У больших плиток он мельче картинки, но пропорции те же.
        expect(e.h % 3, name).toBe(0);
        expect(e.w / (e.h / 3), name).toBeCloseTo(ART[base].w / ART[base].h, 2);
        expect(e.w, name).toBeGreaterThanOrEqual(ART[base].w * 0.75);
      } else expect([e.w, e.h], name).toEqual([ART[base].w, ART[base].h]);
    }
  });
});

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../src/core/layouts';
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

  it('на старте загружается не больше 3 МБ', () => {
    const total = startNames().reduce((a, n) => a + ART[n].bytes, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(3 * 1024 * 1024);
  });

  it('у каждой маски есть картинка того же размера', () => {
    for (const [name, e] of Object.entries(ART)) {
      if (!name.includes('.')) continue;
      const base = ART[name.split('.')[0]];
      expect([e.w, e.h], name).toEqual([base.w, base.h]);
    }
  });

  it('окон в городе хватает на всё стекло участков', () => {
    const windows = Object.values(ART).reduce((a, e) => a + (e.windows?.length ?? 0), 0);
    expect(windows).toBeGreaterThanOrEqual(LAYOUTS.reduce((a, l) => a + l.moulds.length, 0));
  });
});

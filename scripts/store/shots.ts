/**
 * npm run store-shots [-- en iphone67 3] — скриншоты для магазинов: 6 кадров с подписью на английском и русском для каждого
 * устройства → artifacts/store/<язык>/<устройство>/N.png. Кадры — настоящая игра, подпись — страница в том же браузере.
 */

import { mkdirSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { openGame, openStage, run, until, worldAt, type Size } from './stage';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Размеры, которые принимают магазины. */
const DEVICES: Record<string, Size> = {
  iphone67: { width: 430, height: 932, dpr: 3 }, // 1290×2796
  iphone63: { width: 402, height: 874, dpr: 3 }, // 1206×2622
  iphone65: { width: 414, height: 896, dpr: 3 }, // 1242×2688
  ipad129: { width: 1024, height: 1366, dpr: 2 }, // 2048×2732
  android: { width: 360, height: 640, dpr: 3 }, // 1080×1920
};
type Lang = 'en' | 'ru';
const FINDS = ['thing', 'relic', 'fossil', 'gem'].flatMap((s, k) => [1, 2, 3, 4, 5, 6].filter((i) => (i + k) % 5).map((i) => `${s}_${i}`));
const game = (page: Page, f: (g: any) => void): Promise<void> => page.evaluate(`(${f.toString()})(window.glassdeep)`);

const stage = await openStage();
const SHOTS: { text: Record<Lang, string>; make: (size: Size, lang: Lang) => Promise<Page> }[] = [
  {
    text: { en: 'Dig by lantern light', ru: 'Копай при свете фонаря' },
    make: async (size, lang) => {
      const page = await openGame(stage, size, worldAt(8, 2, { coins: 64, stock: { quartz: 12 } }), lang);
      await game(page, ({ scene }) => scene.demo());
      await run(page, 5.2);
      return page;
    },
  },
  {
    text: { en: 'Melt ore into glowing metal', ru: 'Плавь руду в горячий металл' },
    make: async (size, lang) => {
      const page = await openGame(stage, size, worldAt(24, 5, { coins: 120, stock: { quartz: 8, iron: 14 } }), lang);
      await game(page, ({ scene }) => scene.demo());
      await until(page, "g.world.here.phase === 'melt'");
      await run(page, 1.7);
      return page;
    },
  },
  {
    text: { en: 'Light up a town above', ru: 'Зажигай огни в городе' },
    make: async (size, lang) => {
      const page = await openGame(stage, size, worldAt(54, 11, { coins: 1240, stock: { quartz: 31, iron: 26, copper: 18 } }), lang);
      await game(page, ({ scene }) => scene.view.jump(scene.view.town));
      await page.addStyleTag({ content: '.tag{display:none!important}' });
      await run(page, 2);
      return page;
    },
  },
  {
    text: { en: 'Blast through the hard rock', ru: 'Взрывай твёрдый пласт' },
    make: async (size, lang) => {
      const page = await openGame(stage, size, worldAt(38, 8, { coins: 210, stock: { quartz: 9, iron: 21, copper: 6 } }), lang);
      await game(page, ({ world }) => world.here.plan.devices.forEach((d: any, i: number) => d.kind === 'charge' && world.tap(i)));
      await until(page, 'g.scene.flash');
      await run(page, 0.14);
      return page;
    },
  },
  {
    text: { en: 'One endless mine, no levels', ru: 'Одна шахта, никаких уровней' },
    make: async (size, lang) => {
      const page = await openGame(stage, size, worldAt(30, 7, { coins: 300, stock: { quartz: 9, iron: 21 } }), lang);
      await game(page, ({ scene }) => scene.map.toggle());
      for (let i = 0; i < 40; i++) await run(page, 0.1);
      await page.waitForTimeout(600);
      return page;
    },
  },
  {
    text: { en: 'Find what the rock hides', ru: 'Находи то, что скрыто в породе' },
    make: async (size, lang) => {
      const page = await openGame(stage, size, worldAt(50, 10, { finds: FINDS }), lang);
      await game(page, ({ scene }) => scene.museum.show());
      await run(page, 0.5);
      await page.waitForTimeout(500);
      return page;
    },
  },
];

/** Подпись сверху, кадр ниже в латунной рамке, низ уходит за край. */
async function frame(size: Size, png: Buffer, text: string, path: string): Promise<void> {
  const context = await stage.browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr });
  const page = await context.newPage();
  await page.goto(`${stage.url}favicon.svg`).catch(() => undefined);
  const top = Math.round(size.height * 0.16);
  const w = Math.round(Math.min(size.width * 0.86, (size.height - top) * 0.62));
  const big = Math.round(Math.min(size.width * 0.095, size.height * 0.05));
  await page.setContent(`<style>
    @font-face{font-family:Shot;font-weight:900;src:url(${stage.url}node_modules/@fontsource/nunito/files/nunito-latin-900-normal.woff2);unicode-range:U+0-2FF}
    @font-face{font-family:Shot;font-weight:900;src:url(${stage.url}node_modules/@fontsource/nunito/files/nunito-cyrillic-900-normal.woff2);unicode-range:U+400-4FF}
    body{margin:0;overflow:hidden;text-align:center;background:radial-gradient(ellipse 90% 46% at 50% 6%,#a4561a,#3c1f0e 60%,#120b07)}
    h1{height:${top}px;margin:0;padding:0 5%;display:flex;align-items:center;justify-content:center;font:900 ${big}px/1.08 Shot;color:#ffe9c4;text-shadow:0 .05em 0 #4a2208,0 .1em .3em #000b;text-wrap:balance}
    img{width:${w}px;box-sizing:border-box;border:${Math.round(w * 0.016)}px solid #b98238;border-radius:${Math.round(w * 0.06)}px;box-shadow:0 0 ${Math.round(w * 0.16)}px #ff9a3a66,0 ${Math.round(w * 0.03)}px ${Math.round(w * 0.1)}px #000c}
    </style><h1></h1><img src="data:image/png;base64,${png.toString('base64')}">`);
  await page.evaluate(async (text) => {
    document.querySelector('h1')!.textContent = text;
    await document.fonts.load('900 40px Shot', text);
    await document.querySelector('img')!.decode();
  }, text);
  await page.screenshot({ path });
  await context.close();
}

const args = process.argv.slice(2);
const langs = (['en', 'ru'] as const).filter((l) => args.includes(l) || !args.some((a) => a === 'en' || a === 'ru'));
const devices = Object.keys(DEVICES).filter((d) => args.includes(d) || !args.some((a) => a in DEVICES));
const numbers = args.map(Number).filter((n) => n > 0);
try {
  for (const lang of langs)
    for (const name of devices) {
      const size = DEVICES[name];
      const dir = `artifacts/store/${lang}/${name}`;
      mkdirSync(dir, { recursive: true });
      for (const [i, s] of SHOTS.entries()) {
        if (numbers.length && !numbers.includes(i + 1)) continue;
        const page = await s.make(size, lang);
        // На iPad по бокам игры пустые поля: в рамку идёт только она сама.
        const png = await page.locator('#game').screenshot();
        await page.context().close();
        await frame(size, png, s.text[lang], `${dir}/${i + 1}.png`);
      }
      console.log(`✓ ${dir}: ${size.width * size.dpr}×${size.height * size.dpr}`);
    }
} finally {
  await stage.close();
}

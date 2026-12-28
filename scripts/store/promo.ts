/**
 * npm run promo [-- ru melt] — три рекламных ролика, 1080×1920, 30 кадров в секунду, без звука → artifacts/store/<язык>/<имя>.mp4.
 * Это три момента из раздела 4 плана: фонарь и жила, печь и металл, клеть и новый дом. Кадры — настоящая игра, кодирует Chrome.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { openGame, openStage, run, until, worldAt } from './stage';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Lang = 'en' | 'ru';
/** Камера: во сколько раз ближе и на что смотрит — строка от верха участка. x — от 0 до 180. */
type Look = [zoom: number, x: number, y: number];
interface Clip {
  name: string;
  world: Parameters<typeof worldAt>;
  clock?: number;
  /** До первого кадра. */
  ready: (page: Page) => Promise<void>;
  seconds: number;
  /** С какой секунды что написано. */
  lines: [at: number, text: Record<Lang, string>][];
  /** Ключевые кадры камеры. lamp — следить за фонарём. */
  looks: [at: number, look: Look | 'lamp'][];
  /** Замедление: с какой секунды сколько секунд игры идёт за секунду ролика. */
  pace?: [at: number, speed: number][];
  /** Что сделать на такой-то секунде. Строка — код с g = window.glassdeep. */
  acts?: [at: number, code: string][];
}

const CLIPS: Clip[] = [
  {
    name: 'dig',
    world: [8, 2, {}],
    ready: async (page) => void (await page.evaluate('window.glassdeep.scene.demo()')),
    seconds: 11,
    looks: [[0, 'lamp'], [3.4, 'lamp'], [6, [1, 90, 136]], [8.5, [1.45, 62, 205]], [11, [1.45, 62, 205]]],
    lines: [
      [0.3, { en: 'Dig by lantern light', ru: 'Копай при свете фонаря' }],
      [4.6, { en: 'Every piece falls for real', ru: 'Каждый кусок падает сам' }],
      [8.2, { en: 'Fill the furnace', ru: 'Наполни печь' }],
    ],
  },
  {
    name: 'melt',
    world: [24, 5, {}],
    ready: async (page) => {
      await page.evaluate('window.glassdeep.scene.demo()');
      await until(page, "g.world.here.phase === 'melt' || g.world.here.hoppers.filter((h) => h.full).length >= g.world.here.hoppers.length - 1");
      // Форма стоит у самого низа кадра: опускаем игру, чтобы было куда приблизиться.
      await page.evaluate('(() => { const v = window.glassdeep.scene.view; v.jump(v.cy + 44); })()');
    },
    seconds: 11,
    pace: [[1.6, 0.42], [9, 0.8]],
    looks: [[0, [1.25, 100, 180]], [2.6, [1.8, 90, 226]], [5, [2.1, 84, 244]], [7.5, [2.1, 118, 244]], [11, [1.5, 132, 236]]],
    lines: [
      [0.3, { en: 'Coal in, ore on top', ru: 'Уголь в топку, руду сверху' }],
      [2.8, { en: 'Wake up the furnace', ru: 'Разбуди печь' }],
      [5.8, { en: 'Pour your own metal', ru: 'Лей свой металл' }],
    ],
  },
  {
    name: 'town',
    world: [54, 11, { stock: { quartz: 60, iron: 60, copper: 60 } }],
    clock: 285,
    ready: async (page) => {
      await page.evaluate("(() => { const g = window.glassdeep; g.scene.view.jump(g.scene.view.town); g.scene.view.side = 0; })()");
      await run(page, 1);
    },
    seconds: 12,
    acts: [[2, 'g.scene.build(11)']],
    looks: [[0, [1.3, 70, -34]], [1.8, [1.25, 90, -38]], [4, [1.75, 160, -50]], [7, [1.7, 160, -52]], [10, [1.22, 140, -62]], [12, [1.18, 140, -62]]],
    lines: [
      [0.3, { en: 'A town above the mine', ru: 'Над шахтой стоит город' }],
      [3, { en: 'Build it from your ingots', ru: 'Строй его из своих слитков' }],
      [6.6, { en: 'Light every window', ru: 'Зажги каждое окно' }],
    ],
  },
];
/** Концовка: игра темнеет, название по центру. */
const END = 2.4;
const TITLE: Record<Lang, [string, string]> = { en: ['Glassdeep', 'Mine & Smelt'], ru: ['Glassdeep', 'Шахта и плавильня'] };

async function film(page: Page, clip: Clip, lang: Lang): Promise<Buffer> {
  const data = await page.evaluate(
    async ({ looks, lines, acts, pace, seconds, end, title }) => {
      const w = window as any;
      const g = w.glassdeep;
      const { Muxer, ArrayBufferTarget } = await (0, eval)(`import('/node_modules/mp4-muxer/build/mp4-muxer.mjs')`);
      for (const [part, range] of [['latin', 'U+0-2FF'], ['cyrillic', 'U+400-4FF']]) document.fonts.add(await new FontFace('Shot', `url(/node_modules/@fontsource/nunito/files/nunito-${part}-900-normal.woff2)`, { weight: '900', unicodeRange: range }).load());
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({ target, video: { codec: 'avc', width: 1080, height: 1920, frameRate: 30 }, fastStart: 'in-memory' });
      let failed = '';
      const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (failed = String(e)) });
      enc.configure({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 12_000_000, framerate: 30 });
      const canvas = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 });
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      const soft = (k: number): number => k * k * (3 - 2 * k);
      const now = (at: (typeof looks)[number][1]): number[] => (at === 'lamp' ? [1.75, g.scene.lamp.x, g.scene.lamp.y - g.world.current * 272] : [...at]);
      let cam = now(looks[0][1]);
      const say = (text: string, size: number, y: number, alpha: number, color: string): void => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${size}px Shot`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        const words = text.split(' ');
        const rows: string[] = [''];
        for (const word of words) ctx.measureText(`${rows.at(-1)} ${word}`).width > 940 ? rows.push(word) : (rows[rows.length - 1] += `${rows.at(-1) ? ' ' : ''}${word}`);
        rows.forEach((row, i) => {
          const at = y + (i - (rows.length - 1) / 2) * size * 1.1;
          ctx.lineWidth = size * 0.24;
          ctx.strokeStyle = '#1c0f07';
          ctx.strokeText(row, 540, at);
          ctx.fillStyle = color;
          ctx.fillText(row, 540, at);
        });
        ctx.restore();
      };
      const left = [...(acts ?? [])];
      const frames = Math.round((seconds + end) * 30);
      for (let n = 0; n < frames; n++) {
        const t = n / 30;
        while (left.length && t >= left[0][0]) new Function('g', left.shift()![1])(g);
        const c = g.game.canvas as HTMLCanvasElement;
        const i = Math.max(0, looks.filter(([at]) => at <= t).length - 1);
        const [from, to] = [looks[i], looks[Math.min(looks.length - 1, i + 1)]];
        const k = to[0] > from[0] ? soft(Math.min(1, (t - from[0]) / (to[0] - from[0]))) : 1;
        const [a, b] = [now(from[1]), now(to[1])];
        const goal = a.map((v, j) => v + (b[j] - v) * k);
        // Камера чуть запаздывает: рывков нет, даже когда фонарь прыгает.
        cam = cam.map((v, j) => v + (goal[j] - v) * 0.12);
        const v = g.scene.view;
        const cell = c.width / 180;
        // Нижняя треть занята подписью, поэтому кадр поднимаем.
        // Замедленная съёмка: игра проживает кадр короче обычного.
        w.gdRun(1 / 30, undefined, (pace ?? []).filter(([at]) => at <= t).at(-1)?.[1] ?? 1);
        const scale = (1080 / c.width) * cam[0];
        const x = Math.min(0, Math.max(1080 - c.width * scale, 540 - (cam[1] - 0) * cell * scale));
        const y0 = g.world.current * 272 + cam[2];
        const y = Math.min(0, Math.max(1920 - c.height * scale, 900 - ((v.inTown ? cam[2] : y0) - v.top) * cell * scale));
        ctx.drawImage(c, x, y, c.width * scale, c.height * scale);
        const shade = ctx.createLinearGradient(0, 1300, 0, 1920);
        shade.addColorStop(0, '#0d070400');
        shade.addColorStop(1, '#0d0704d0');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 1300, 1080, 620);
        if (t < seconds) {
          const j = lines.filter(([at]) => at <= t).length - 1;
          const out = j >= 0 ? Math.min(1, ((lines[j + 1]?.[0] ?? seconds) - t) * 5) : 0;
          if (j >= 0) say(lines[j][1], 92, 1600, Math.min(1, (t - lines[j][0]) * 5, out), '#ffe9c4');
        } else {
          const q = Math.min(1, (t - seconds) * 2.5);
          ctx.fillStyle = `rgba(13,7,4,${0.72 * q})`;
          ctx.fillRect(0, 0, 1080, 1920);
          say(title[0], 176, 880, q, '#ffc864');
          say(title[1], 84, 1040, q, '#ffe9c4');
        }
        const f = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / 30), duration: Math.round(1e6 / 30) });
        enc.encode(f, { keyFrame: n % 60 === 0 });
        f.close();
        while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
        if (failed) throw new Error(failed);
      }
      await enc.flush();
      muxer.finalize();
      const bytes = new Uint8Array(target.buffer);
      let s = '';
      for (let i = 0; i < bytes.length; i += 32_768) s += String.fromCharCode(...bytes.subarray(i, i + 32_768));
      return btoa(s);
    },
    { looks: clip.looks, lines: clip.lines.map(([at, text]) => [at, text[lang]] as [number, string]), acts: clip.acts, pace: clip.pace, seconds: clip.seconds, end: END, title: TITLE[lang] },
  );
  return Buffer.from(data, 'base64');
}

const args = process.argv.slice(2);
const langs = (['en', 'ru'] as const).filter((l) => args.includes(l) || !args.some((a) => a === 'en' || a === 'ru'));
const stage = await openStage(5195);
try {
  for (const lang of langs)
    for (const clip of CLIPS) {
      if (args.some((a) => CLIPS.some((c) => c.name === a)) && !args.includes(clip.name)) continue;
      const page = await openGame(stage, { width: 360, height: 640, dpr: 1 }, worldAt(...clip.world), lang, clip.clock);
      await clip.ready(page);
      const mp4 = await film(page, clip, lang);
      await page.context().close();
      mkdirSync(`artifacts/store/${lang}`, { recursive: true });
      writeFileSync(`artifacts/store/${lang}/${clip.name}.mp4`, mp4);
      console.log(`✓ artifacts/store/${lang}/${clip.name}.mp4: ${(clip.seconds + END).toFixed(1)} с, ${(mp4.length / 1e6).toFixed(1)} МБ`);
    }
} finally {
  await stage.close();
}

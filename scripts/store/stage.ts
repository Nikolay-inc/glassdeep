/** Съёмочная площадка для скриншотов и роликов: настоящая игра в Chrome, но часы в ней стоят и идут только по команде. */

import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';
import { World } from '../../src/core/world';

export interface Size {
  width: number;
  height: number;
  dpr: number;
}
export interface Stage {
  server: ViteDevServer;
  browser: Browser;
  url: string;
  close(): Promise<void>;
}

export async function openStage(port = 5196): Promise<Stage> {
  // За файлами не следим: правка кода посреди съёмки перезагрузила бы игру.
  const server = await createServer({ server: { port, strictPort: true, watch: null, hmr: false }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  return {
    server,
    browser,
    url: `http://localhost:${port}/`,
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

/** Мир для съёмки: участок section, первые houses построек, запасы и находки. */
export function worldAt(section: number, houses = 0, more: Partial<Pick<World, 'coins' | 'stock' | 'finds'>> = {}): World {
  const w = World.at(section - 1);
  w.built = Array.from({ length: houses }, (_, i) => i);
  w.chests = Math.floor((section - 1) / 9);
  w.dawn(20_000);
  w.gifted = true;
  Object.assign(w, more);
  return w;
}

/** Всё, что бригадир мог бы сказать, уже сказано: в кадре только игра. */
const SEEN = ['ingot', 'drift', 'prop', 'house', 'order', 'till', 'board', 'stroll', ...Array.from({ length: 54 }, (_, i) => `s${i + 1}`), ...Array.from({ length: 12 }, (_, i) => `ready${i}`)];

export async function openGame({ browser, url }: Stage, size: Size, world: World, lang: string, clock = 1): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('ошибка в игре:', e.message));
  const save = JSON.stringify({ world: world.save(), cy: world.current * 272 + 136, at: Date.now(), seen: SEEN });
  // clock — который час в игре, секунды: 300 — глубокая ночь.
  await page.addInitScript(({ save, clock }) => {
    localStorage.setItem('glassdeep.world', save);
    // Часы и кадры — по команде: gdRun(секунды, что делать перед каждым кадром, замедление).
    const w = window as unknown as { gdRun(seconds: number, each?: () => void, speed?: number): void };
    let now = clock * 1000;
    let queue: FrameRequestCallback[] = [];
    performance.now = () => now;
    window.requestAnimationFrame = (f) => queue.push(f);
    w.gdRun = (seconds, each, speed = 1) => {
      for (let i = Math.max(1, Math.round(seconds * 30)); i > 0; i--) {
        now += (1000 / 30) * speed;
        each?.();
        const run = queue;
        queue = [];
        for (const f of run) f(now);
      }
    };
    // Пока игра грузится, кадры идут сами.
    const timer = setInterval(() => ((window as { glassdeep?: { scene?: { mine?: unknown } } }).glassdeep?.scene?.mine ? clearInterval(timer) : w.gdRun(0.03)), 30);
  }, { save, clock });
  await page.goto(`${url}?perf=1&q=high&lang=${lang}`);
  await page.waitForFunction(() => (window as unknown as { glassdeep?: { scene?: { mine?: unknown } } }).glassdeep?.scene?.mine, null, { polling: 100 });
  await page.addStyleTag({ content: '#perf{display:none!important}' });
  // Картинки глубоких зон догружаются в фоне.
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
  await run(page, 0.3);
  return page;
}

/** Крутить игру, пока условие не выполнится. */
export async function until(page: Page, test: string, max = 60): Promise<void> {
  const ok = await page.evaluate(`(() => { const g = window.glassdeep; for (let i = 0; i < ${max * 30}; i++) { if (${test}) return true; window.gdRun(0.03); } return false; })()`);
  if (!ok) throw new Error(`не дождались: ${test}`);
}

/** Прокрутить игру на seconds секунд. */
export const run = (page: Page, seconds: number): Promise<void> => page.evaluate((s) => (window as unknown as { gdRun(s: number): void }).gdRun(s), seconds);

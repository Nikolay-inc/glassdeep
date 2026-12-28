/**
 * npm run store-banner — картинка для Google Play 1024×500 и иконка 512×512 → artifacts/store/.
 * Баннер — ночной город из самой игры, поверх — название. Буквы на нём не переводят.
 */

import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { openGame, openStage, run, worldAt } from './stage';

const [W, H] = [1024, 500];
const stage = await openStage();
try {
  // Игра всегда портретная: растягиваем холст вширь, пока хватает неба, и срезаем лишнюю землю снизу.
  const [w, h] = [1224, 860];
  const height = Math.round((h * W) / w);
  const page = await openGame(stage, { width: W, height, dpr: 1 }, worldAt(54, 12, {}), 'en');
  await page.addStyleTag({ content: `#game{width:${W}px!important} #game > :not(canvas){display:none!important} canvas{width:${W}px!important;height:${height}px!important;margin:0!important}` });
  await page.evaluate(`(() => {
    const { game, scene } = window.glassdeep;
    game.scale.scaleMode = 0;
    game.scale.resize(${w}, ${h});
    Object.assign(scene.view, { width: ${w}, height: ${h} });
    scene.view.jump(scene.view.town);
  })()`);
  await run(page, 2);
  mkdirSync('artifacts/store', { recursive: true });
  const town = await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } });
  await page.context().close();

  const context = await stage.browser.newContext({ viewport: { width: W, height: H } });
  const sheet = await context.newPage();
  await sheet.goto(`${stage.url}favicon.svg`).catch(() => undefined);
  await sheet.setContent(`<style>
    @font-face{font-family:Shot;font-weight:900;src:url(${stage.url}node_modules/@fontsource/nunito/files/nunito-latin-900-normal.woff2)}
    body{margin:0;overflow:hidden;font:900 118px/1 Shot;text-align:center;color:#ffc864}
    img,div{position:absolute;left:0;top:0;width:100%}
    .shade{height:100%;background:radial-gradient(ellipse 62% 60% at 50% 26%,#0b0604cc,#0b060400)}
    h1{margin:0;padding-top:48px;font:inherit;text-shadow:0 5px 0 #4a2208,0 10px 26px #000c}
    p{margin:10px 0 0;font-size:44px;color:#ffe9c4;text-shadow:0 3px 0 #4a2208,0 6px 16px #000c}
    </style><img src="data:image/png;base64,${town.toString('base64')}"><div class="shade"></div><div><h1>Glassdeep</h1><p>Mine &amp; Smelt</p></div>`);
  await sheet.evaluate(() => Promise.all([document.fonts.load('900 40px Shot'), document.querySelector('img')!.decode()]).then(() => undefined));
  // Google Play не принимает прозрачность.
  await sharp(await sheet.screenshot()).flatten({ background: '#120d0a' }).png().toFile('artifacts/store/feature-1024x500.png');
  await sharp('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png').resize(512, 512).png().toFile('artifacts/store/icon-512.png');
  console.log('✓ artifacts/store/feature-1024x500.png, icon-512.png');
} finally {
  await stage.close();
}

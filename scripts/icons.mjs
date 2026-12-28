/**
 * npm run icons — иконка и заставка приложений. Берёт art-src/cut/app_icon.png и splash.png, а пока их нет — собирает
 * временные из картинок игры. Кладёт в ios/, android/ и public/ (иконка вкладки).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const DARK = '#120d0a';
const cut = (name) => `art-src/cut/${name}.png`;
const glow = (size, r, color, a) => Buffer.from(`<svg width="${size}" height="${size}"><defs><radialGradient id="g"><stop offset="0" stop-color="${color}" stop-opacity="${a}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="url(#g)"/></svg>`);
const fit = (name, box) => sharp(name).trim().resize(box, box, { fit: 'inside' });

/** Временная иконка: лампа и кирка на тёмной породе. */
async function stubIcon() {
  const S = 1024;
  const rock = await sharp('art-src/cut/tex_rock.png').resize(S, S, { fit: 'cover' }).modulate({ brightness: 0.62 }).toBuffer();
  const pick = await fit(existsSync(cut('ic_pickaxe')) ? cut('ic_pickaxe') : 'art-src/stub/ic_pickaxe.png', 780).toBuffer();
  const lamp = await fit(cut('lantern'), 640).toBuffer();
  const lit = await sharp(rock).composite([{ input: glow(S, 620, '#ff9a2c', 0.85), blend: 'screen' }]).toBuffer();
  const [p, l] = await Promise.all([pick, lamp].map((b) => sharp(b).metadata()));
  return sharp(lit)
    .composite([
      { input: pick, left: Math.round((S - p.width) / 2 - 70), top: Math.round((S - p.height) / 2 + 30) },
      { input: lamp, left: Math.round((S - l.width) / 2 + 150), top: Math.round((S - l.height) / 2 - 10) },
      { input: glow(S, 260, '#ffd27a', 0.5), left: 0, top: 0, blend: 'screen' },
    ])
    .png()
    .toBuffer();
}

const icon = existsSync(cut('app_icon')) ? await sharp(cut('app_icon')).resize(1024, 1024, { fit: 'cover' }).flatten({ background: DARK }).png().toBuffer() : await stubIcon();
const save = (buffer, path, size) => sharp(buffer).resize(size, size).flatten({ background: DARK }).png({ compressionLevel: 9 }).toFile(path);

await save(icon, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024);
await save(icon, 'public/icon.png', 180);

// Android: у новых версий иконка из двух слоёв, видна средняя часть 72 из 108. Картинка стоит на ней целиком, дальше — её размытый край.
const RES = 'android/app/src/main/res';
for (const [name, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const dir = `${RES}/mipmap-${name}`;
  mkdirSync(dir, { recursive: true });
  const [flat, layer] = [48 * k, 108 * k];
  const inner = Math.round(80 * k);
  await save(icon, `${dir}/ic_launcher.png`, flat);
  const round = Buffer.from(`<svg width="${flat}" height="${flat}"><circle cx="${flat / 2}" cy="${flat / 2}" r="${flat / 2}"/></svg>`);
  await sharp(icon).resize(flat, flat).composite([{ input: round, blend: 'dest-in' }]).png().toFile(`${dir}/ic_launcher_round.png`);
  await sharp(icon).resize(layer, layer).blur(8 * k).png().toFile(`${dir}/ic_launcher_background.png`);
  const soft = Buffer.from(`<svg width="${inner}" height="${inner}"><defs><radialGradient id="g"><stop offset=".86" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  const middle = await sharp(icon).resize(inner, inner).composite([{ input: soft, blend: 'dest-in' }]).png().toBuffer();
  await sharp({ create: { width: layer, height: layer, channels: 4, background: '#0000' } }).composite([{ input: middle }]).png().toFile(`${dir}/ic_launcher_foreground.png`);
}

// Заставка: картинка владельца или лампа в темноте. На iPhone она квадратная и обрезается по экрану.
const splash = async (w, h) => {
  if (existsSync(cut('splash'))) return sharp(cut('splash')).resize(w, h, { fit: 'cover' }).flatten({ background: DARK });
  const box = Math.round(Math.min(w, h) * 0.2);
  const lamp = await fit(cut('lantern'), box).toBuffer();
  const light = Math.round(Math.min(w, h) * 0.8);
  return sharp({ create: { width: w, height: h, channels: 3, background: DARK } }).composite([{ input: glow(light, light / 2, '#ff9a2c', 0.4) }, { input: lamp }]);
};
await (await splash(2048, 2048)).png({ palette: true, quality: 90 }).toFile('ios/App/App/Assets.xcassets/Splash.imageset/splash.png');
await (await splash(1080, 1920)).png({ palette: true, quality: 90 }).toFile(`${RES}/drawable/splash.png`);
writeFileSync('ios/App/App/Assets.xcassets/Splash.imageset/Contents.json', `${JSON.stringify({ images: [{ idiom: 'universal', filename: 'splash.png' }], info: { version: 1, author: 'xcode' } }, null, 2)}\n`);
console.log(`Иконка: ${existsSync(cut('app_icon')) ? 'настоящая' : 'временная'}, заставка: ${existsSync(cut('splash')) ? 'настоящая' : 'временная'}`);

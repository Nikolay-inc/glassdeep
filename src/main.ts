import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import '@fontsource/noto-sans/greek-800.css';
import '@fontsource/noto-sans/greek-900.css';
import '@fontsource/noto-sans-armenian/armenian-800.css';
import '@fontsource/noto-sans-armenian/armenian-900.css';
import '@fontsource/noto-sans-georgian/georgian-800.css';
import '@fontsource/noto-sans-georgian/georgian-900.css';
import './style.css';
import Phaser from 'phaser';
import { LAB_PLAN } from './core/mine';
import { World } from './core/world';
import { Account } from './cloud/account';
import { openDisk } from './disk';
import { isLang, loadLang, setLocale, systemLang } from './i18n';
import { watchApp } from './lifecycle';
import { loadSettings } from './settings';
import { startStats } from './stats/firebase';
import { Journal, sessionStart } from './stats/journal';
import { showStats } from './stats/overlay';
import { clearWorld, loadWorld, saveWorld } from './storage';
import { startAds } from './money/admob';
import { Ads } from './money/ads';
import { startStore } from './money/revenuecat';
import { RULES } from './money/rules';
import { loadArt } from './view/art';
import { MineScene } from './view/MineScene';

const params = new URLSearchParams(location.search);

const config = (scene: Phaser.Scene): Phaser.Types.Core.GameConfig => ({
  type: Phaser.WEBGL,
  parent: 'game',
  backgroundColor: '#120d0a',
  banner: false,
  scale: { mode: Phaser.Scale.EXPAND, width: 1080, height: 1920 },
  render: { antialiasGL: false, powerPreference: 'high-performance' },
  // Касания обрабатывает сама сцена, звук синтезирует sound.ts.
  input: { mouse: false, touch: false, keyboard: false },
  audio: { noAudio: true },
  scene,
});

/** ?lab=1 — стенд: один участок со всеми материалами и переключатели картинки. */
async function begin(): Promise<void> {
  await openDisk();
  const journal = Journal.open();
  // ?new=1 — начать мир заново, например для следующего участника теста.
  // Из адреса сразу убираем, иначе мир сбрасывался бы при каждой перезагрузке.
  if (params.has('new')) {
    clearWorld();
    journal.next();
    params.delete('new');
    history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : ''));
  }
  // ?lang=en — язык на один раз, qps — псевдо-язык для проверки вёрстки.
  const asked = params.get('lang');
  const lang = asked === 'qps' || isLang(asked) ? asked : (loadSettings().lang ?? systemLang());
  await loadLang(lang).catch(() => undefined);
  setLocale(lang);
  const lab = params.has('lab');
  document.body.classList.toggle('lab', lab);
  // ?at=19 — посмотреть участок 19. Свой мир при этом не трогаем: ничего не читаем и не сохраняем.
  const at = Number(params.get('at')) || 0;
  const guest = lab || at > 0;
  const saved = guest ? null : loadWorld();
  // Город работал, пока игра была закрыта.
  if (saved) saved.world.pass(saved.away);
  const world = saved?.world ?? (lab ? new World((i) => (i ? null : LAB_PLAN)) : World.at(at - 1));
  // ?rec=1 — записывать ввод. Запись повторяется только с начала, поэтому на новом мире.
  if (params.has('rec') && !saved) world.record = [];
  const perf = params.get('perf') === '1';
  const seen = new Set(saved?.seen);
  const save = (cy: number): void => {
    if (!guest && saveWorld(world, cy, seen)) Account.touch();
  };
  const scene = new MineScene({ world, art: await loadArt(world.current), cy: saved?.cy ?? null, perf, lab, seen, save, journal: guest ? undefined : journal, version: `Glassdeep ${__VERSION__}`, onAway: () => void Account.flush(), onCalm: () => void (!guest && world.current + 1 >= RULES.ask && startAds()) });
  window.addEventListener('pointerdown', () => Ads.touched(), { capture: true, passive: true });
  const game = new Phaser.Game(config(scene));
  watchApp(scene, world);
  startStats();
  if (!guest) sessionStart();
  if (params.get('stats') === '1') showStats(journal);
  if (!guest) void Account.init().catch(() => undefined).then(startStore);
  if (lab || perf || world.record) Object.assign(window, { glassdeep: { world, scene, game } });
}

void begin();

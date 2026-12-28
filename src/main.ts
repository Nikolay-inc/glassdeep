import '@fontsource/nunito/cyrillic-800.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';
import Phaser from 'phaser';
import { LAB_PLAN } from './core/mine';
import { World } from './core/world';
import { clearWorld, loadWorld, saveWorld } from './storage';
import { loadArt } from './view/art';
import { MineScene } from './view/MineScene';

const params = new URLSearchParams(location.search);

// ?new=1 — начать мир заново, например для следующего участника теста.
// Из адреса сразу убираем, иначе мир сбрасывался бы при каждой перезагрузке.
if (params.has('new')) {
  clearWorld();
  params.delete('new');
  history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : ''));
}

const config = (scene: Phaser.Scene): Phaser.Types.Core.GameConfig => ({
  type: Phaser.WEBGL,
  parent: 'game',
  backgroundColor: '#120d0a',
  banner: false,
  scale: { mode: Phaser.Scale.EXPAND, width: 1080, height: 1920 },
  render: { antialiasGL: false, powerPreference: 'high-performance' },
  // Касания обрабатывают сами сцены, звука в прототипе нет.
  input: { mouse: false, touch: false, keyboard: false },
  audio: { noAudio: true },
  scene,
});

/** ?lab=1 — стенд: один участок со всеми материалами и переключатели картинки. */
async function begin(): Promise<void> {
  const lab = params.has('lab');
  document.body.classList.toggle('lab', lab);
  const saved = lab ? null : loadWorld();
  const world = saved?.world ?? new World(lab ? (i) => (i ? null : LAB_PLAN) : undefined);
  // ?rec=1 — записывать ввод. Запись повторяется только с начала, поэтому на новом мире.
  if (params.has('rec') && !saved) world.record = [];
  const perf = params.get('perf') === '1';
  const scene = new MineScene({ world, art: await loadArt(world.current), cy: saved?.cy ?? null, perf, lab, save: (cy) => void (lab || saveWorld(world, cy)) });
  const game = new Phaser.Game(config(scene));
  if (lab || perf || world.record) Object.assign(window, { glassdeep: { world, scene, game } });
}

void begin();

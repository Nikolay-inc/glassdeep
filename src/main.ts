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
  const scene = new MineScene({ world, art: await loadArt(world.current), cy: saved?.cy ?? null, perf, lab, seen, save: (cy) => void (guest || saveWorld(world, cy, seen)) });
  const game = new Phaser.Game(config(scene));
  if (lab || perf || world.record) Object.assign(window, { glassdeep: { world, scene, game } });
}

void begin();

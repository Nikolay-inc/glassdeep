import '@fontsource/nunito/cyrillic-800.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';
import Phaser from 'phaser';
import { World } from './core/world';
import { clearWorld, loadWorld } from './storage';
import { Art, loadArt } from './view/art';
import { LabScene } from './view/LabScene';
import { WorldScene } from './view/WorldScene';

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

/** Стенд новой картинки. Пока этап 1 не готов, он и открывается сам, а старый мир живёт по ?world=1. */
async function lab(): Promise<void> {
  document.body.classList.add('lab');
  const scene = new LabScene(await loadArt(), params.get('perf') === '1');
  const game = new Phaser.Game(config(scene));
  Object.assign(window, { glassdeep: { scene, game } });
}

function oldWorld(): void {
  const saved = loadWorld();
  const world = saved?.world ?? new World();
  // ?rec=1 — записывать ввод. Запись повторяется только с начала, поэтому на новом мире.
  if (params.has('rec') && !saved) world.record = [];

  // Старый прототип мира рисуется кодом: его картинки убраны вместе с прежней темой.
  const art = new Art(new Map());
  const scene = new WorldScene({ world, cy: saved?.cy ?? null, perf: params.get('perf') === '1', art });

  const game = new Phaser.Game(config(scene));

  if (params.has('perf') || params.has('rec')) Object.assign(window, { glassdeep: { world, scene, game } });
}

if (params.has('world')) oldWorld();
else void lab();

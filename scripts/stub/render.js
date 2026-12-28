import common from './common.glsl?raw';
import objects from './objects.glsl?raw';

/** Имя → [вариант, ширина, высота, половина высоты кадра, только окна]. */
const JOBS = {
  lantern: [0, 420, 560, 1.02],
  support: [1, 1000, 1000, 1.0],
  minecart: [2, 640, 640, 1.05],
  mould: [3, 900, 420, 0.72],
  spout: [4, 420, 420, 1.0],
  lift: [5, 420, 900, 1.68],
  beam: [6, 1600, 140, 0.36],
  rails: [7, 1600, 130, 0.36],
  chain: [8, 60, 960, 2.0],
  headframe: [9, 900, 1600, 1.95],
  b_smelter: [10, 1000, 1000, 1.12],
  'b_smelter.win': [10, 1000, 1000, 1.12, 1],
  b_house: [11, 1000, 1000, 1.02],
  'b_house.win': [11, 1000, 1000, 1.02, 1],
  b_canteen: [70, 1000, 1000, 1.06],
  'b_canteen.win': [70, 1000, 1000, 1.06, 1],
  b_workshop: [71, 1000, 1000, 1.04],
  'b_workshop.win': [71, 1000, 1000, 1.04, 1],
  b_store: [72, 1000, 1000, 1.04],
  'b_store.win': [72, 1000, 1000, 1.04, 1],
  b_station: [73, 1000, 1000, 1.06],
  'b_station.win': [73, 1000, 1000, 1.06, 1],
  b_forge: [74, 1000, 1000, 1.06],
  'b_forge.win': [74, 1000, 1000, 1.06, 1],
  b_watertower: [75, 1000, 1000, 1.2],
  'b_watertower.win': [75, 1000, 1000, 1.2, 1],
  b_bank: [76, 1000, 1000, 1.04],
  'b_bank.win': [76, 1000, 1000, 1.04, 1],
  b_school: [77, 1000, 1000, 1.08],
  'b_school.win': [77, 1000, 1000, 1.08, 1],
  b_museum: [78, 1000, 1000, 1.02],
  'b_museum.win': [78, 1000, 1000, 1.02, 1],
  b_power: [79, 1000, 1000, 1.12],
  'b_power.win': [79, 1000, 1000, 1.12, 1],
  b_headframe: [80, 900, 1600, 1.85],
  'b_headframe.win': [80, 900, 1600, 1.85, 1],
  ...Object.fromEntries(['lamp', 'barrels', 'logs', 'fence', 'bush', 'poplar'].map((k, i) => [`prop_${k}`, [90 + i, k === 'poplar' ? 400 : 640, 640, 1.1]])),
  train: [96, 1240, 520, 1.02],
  foreman: [12, 640, 960, 1.52],
  hatch: [13, 480, 480, 1.05],
  gate_closed: [14, 640, 480, 0.8],
  gate_open: [15, 640, 480, 0.8],
  girder: [60, 1600, 110, 0.28],
  splitter: [16, 640, 540, 0.88],
  dynamite: [17, 480, 560, 1.06],
  detonator: [18, 480, 560, 1.06],
  chute: [19, 640, 560, 0.95],
  ...Object.fromEntries(['thing', 'relic', 'fossil', 'gem'].flatMap((set, s) => [1, 2, 3, 4, 5, 6].map((n) => [`${set}_${n}`, [100 + s * 6 + n - 1, 420, 420, 1.12]]))),
  sky: [50, 1080, 1620, 1],
  ui_button: [30, 1000, 400, 0.48],
  ui_button_red: [31, 1000, 400, 0.48],
  ui_round: [32, 500, 500, 1.02],
  ui_panel: [33, 700, 700, 1.02],
  ui_plate: [34, 1200, 300, 0.4],
  ui_tube: [35, 1400, 200, 0.29],
  ...Object.fromEntries(['pickaxe', 'collapse', 'mine', 'coin', 'depth', 'lock'].map((k, i) => [`ic_${k}`, [40 + i, 320, 320, 1.08]])),
  ...Object.fromEntries(['glass', 'iron', 'copper', 'steel', 'gold', 'coal'].map((k, i) => [`ingot_${k}`, [20 + i, 420, 260, 0.72]])),
};
/** Рамка обрезки берётся с самой картинки, чтобы маска окон легла точно. */
const boxes = new Map();

const canvas = document.createElement('canvas');
const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
gl.getExtension('EXT_color_buffer_float');
const programs = new Map();

function program(source) {
  if (programs.has(source)) return programs.get(source);
  const p = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, common + source]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  programs.set(source, p);
  return p;
}

const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

window.names = Object.keys(JOBS);
window.render = (name) => {
  const [variant, w, h, zoom, win = 0] = JOBS[name];
  const n = 3;
  if (win && !boxes.has(name.split('.')[0])) window.render(name.split('.')[0]);
  canvas.width = w;
  canvas.height = h;
  const p = program(objects);
  gl.useProgram(p);
  const a = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(gl.getUniformLocation(p, 'R'), w, h);
  gl.uniform1i(gl.getUniformLocation(p, 'K'), variant);
  gl.uniform1f(gl.getUniformLocation(p, 'ZOOM'), zoom);
  gl.uniform1f(gl.getUniformLocation(p, 'WIN'), win);
  // Копим подточки в вещественной текстуре: у краёв не остаётся лесенки.
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = 0; i < n * n; i++) {
    gl.uniform2f(gl.getUniformLocation(p, 'S'), ((i % n) + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
  }
  const sum = new Float32Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, sum);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(f);
  gl.deleteTexture(t);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const c = out.getContext('2d');
  const image = c.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4;
      const o = (y * w + x) * 4;
      const alpha = sum[i + 3];
      for (let k = 0; k < 3; k++) image.data[o + k] = alpha > 0 ? Math.min(255, (sum[i + k] / alpha) * 255) : 0;
      image.data[o + 3] = Math.min(255, (alpha / (n * n)) * 255);
    }
  }
  c.putImageData(image, 0, 0);
  // Предмет обрезаем по краям, как это делает вырезание настоящих картинок.
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let i = 0; i < w * h; i++) {
    if (image.data[i * 4 + 3] <= 8) continue;
    x0 = Math.min(x0, i % w);
    x1 = Math.max(x1, i % w);
    y0 = Math.min(y0, Math.floor(i / w));
    y1 = Math.max(y1, Math.floor(i / w));
  }
  if (win) [x0, y0, x1, y1] = boxes.get(name.split('.')[0]);
  else boxes.set(name, [x0, y0, x1, y1]);
  const cut = document.createElement('canvas');
  cut.width = x1 - x0 + 9;
  cut.height = y1 - y0 + 9;
  const to = cut.getContext('2d');
  if (win) to.fillRect(0, 0, cut.width, cut.height);
  to.drawImage(out, 4 - x0, 4 - y0);
  return cut.toDataURL('image/png');
};
document.title = 'готово';

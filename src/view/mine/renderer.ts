import { LUMP_SHADE, MATERIALS, shadeOf } from '../../core/materials';
import { ROWS, type MineSection } from '../../core/mine';
import { DIRT, EMPTY, W } from '../../core/sand';
import type { Art } from '../art';
import { Assets, SHEET, type Surface } from './assets';
import { Batch } from './batch';
import type { Fx } from './fx';
import { Gl, type Program, type Target, type Uniforms } from './gl';
import { QUALITY, type Quality } from './quality';
import * as S from './shaders';

export interface View {
  left: number;
  top: number;
  cellsPerPixel: number;
  width: number;
  height: number;
}

export interface Lamp {
  x: number;
  y: number;
  /** На сколько клеток лампа ближе к игроку, чем плоскость разреза. */
  z: number;
  radius: number;
  color: readonly [number, number, number];
  /** 1 — светит и на лицевую сторону породы, 0 — только внутрь хода. */
  face: number;
}

export interface Thing {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Часть картинки: слева, сверху, ширина, высота в долях. */
  part?: readonly [number, number, number, number];
  tint?: readonly [number, number, number, number];
  relief?: number;
  gloss?: number;
  /** За породой: видно только там, где прорыто. */
  behind?: boolean;
  /** Вмурован в породу: она неровно находит на край. */
  set?: boolean;
  /** Насколько светятся сами собой яркие места картинки. */
  glow?: number;
  /** Раскалён: 0 — холодный, 1 — белый. */
  heat?: number;
  /** 1 — светится сама (небо), 2 — маска окон: горят белые места. */
  self?: number;
}

export interface Metal {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Растянутость ряби, скорость, сплошная ли заливка, жар 0..1. */
  flow: readonly [number, number, number, number];
}

export interface Frame {
  time: number;
  section: MineSection;
  lamps: Lamp[];
  /** Куда смотрит фонарь и насколько собран луч. */
  beam: readonly [number, number, number];
  back: Thing[];
  front: Thing[];
  /** Поверхность: строка земли, небо и город. Город стоит за кромкой земли. */
  ground: number;
  town: Thing[];
  metal: Metal[];
  /** Жар материала в бункерах, 0..1. */
  heat: number;
  /** Дрожание воздуха: строка, размах, сила. */
  shimmer: readonly [number, number, number];
  /** Строка, где глина переходит в бурый камень. */
  border: number;
  shake: readonly [number, number];
  fx: Fx;
}

/** Что рисовать. Стенд переключает это кнопками, игра — по скорости телефона. */
const [BW, BH] = [15, 16];
const [COLS, LINES] = [W / BW, ROWS / BH];
/** Блик, острота, доля искрящихся точек. */
const GLOSS: Record<string, [number, number, number]> = {
  coal: [0.85, 30, 0.035],
  quartz: [0.1, 10, 0.07],
  iron: [0.3, 16, 0.012],
  copper: [0.4, 18, 0.02],
  gold: [0.6, 22, 0.05],
};

/** Песок мельче угля и руды. */
const SCALE = [1, 0.62, 1.06, 1, 0.9];
/** Яркость материала: уголь и железо должны различаться и без цвета. */
const GAIN = [0.78, 0.85, 1.75, 1.4, 1.1];

export class MineRenderer {
  readonly assets: Assets;
  quality: Quality = { ...QUALITY.high };
  /** Свет выключен — всё освещено ровно. Для стенда. */
  lit = true;
  materials = true;
  /** Окружающий свет без ламп. */
  ambient: [number, number, number] = [0.225, 0.22, 0.228];
  pieceCount = 0;

  private readonly g: Gl;
  private readonly p: Record<'field' | 'wide' | 'light' | 'terrain' | 'pile' | 'piece' | 'thing' | 'fx' | 'metal' | 'bright' | 'final', Program>;
  private readonly cells: WebGLTexture;
  private readonly bytes = new Uint8Array(W * ROWS);
  private readonly field: Target;
  private readonly wide: [Target, Target];
  private readonly pieces: Batch;
  private readonly fx: Batch;
  private readonly blocks: Batch;
  private readonly corner: WebGLBuffer;
  private readonly bits = new Uint8Array(COLS * LINES);
  private readonly hidden: Int32Array;
  private scene: Target | null = null;
  private light: [Target, Target] | null = null;
  private glow: Target[] = [];
  private seen = -1;
  private seenSection: MineSection | null = null;
  private v!: View;
  private f!: Frame;

  constructor(gl: WebGLRenderingContext, art: Art, hidden: number[]) {
    const g = (this.g = new Gl(gl));
    this.hidden = Int32Array.from(hidden);
    this.assets = new Assets(g, art);
    this.p = {
      field: g.program(S.FIELD),
      wide: g.program(S.WIDE),
      light: g.program(S.LIGHT),
      terrain: g.program(S.TERRAIN),
      pile: g.program(S.PILE, S.BLOCK_VERTEX),
      piece: g.program(S.PIECE, S.PIECE_VERTEX, ['a', 'uv0', 'spin']),
      thing: g.program(S.THING, S.THING_VERTEX),
      fx: g.program(S.FX, S.FX_VERTEX, ['a', 'uv0', 'color']),
      metal: g.program(S.METAL, S.THING_VERTEX),
      bright: g.program(S.BRIGHT),
      final: g.program(S.FINAL),
    };
    this.cells = g.texture(gl.NEAREST);
    g.unpack();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, W, ROWS, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, this.bytes);
    this.field = g.target(W * 2, ROWS * 2);
    this.wide = [g.target(W / 2, ROWS / 2), g.target(W / 2, ROWS / 2)];
    this.pieces = new Batch(g, [2, 2, 4], QUALITY.high.pieces + 400);
    this.fx = new Batch(g, [2, 3, 4], 900);
    this.blocks = new Batch(g, [2], COLS * LINES);
    this.corner = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  }

  private size(): void {
    const { g, v } = this;
    const gl = g.gl;
    const [w, h] = [Math.round(v.width * this.quality.scale), Math.round(v.height * this.quality.scale)];
    const [lw, lh] = [Math.ceil(w / this.quality.light), Math.ceil(h / this.quality.light)];
    if (this.scene?.w !== w || this.scene.h !== h) {
      g.drop(this.scene);
      this.glow.forEach((t) => g.drop(t));
      this.scene = g.target(w, h);
      const [a, b] = [[w >> 2, h >> 2], [w >> 4, h >> 4]] as const;
      this.glow = [g.target(...a), g.target(...a), g.target(...b), g.target(...b)];
    }
    if (this.light?.[0].w !== lw || this.light[0].h !== lh) {
      this.light?.forEach((t) => g.drop(t));
      this.light = [g.target(lw, lh, gl.LINEAR), g.target(lw, lh, gl.LINEAR)];
    }
  }

  /** Общие для всех шейдеров числа и текстуры. Свободные места начинаются с unit 5. */
  private common(p: Program, to: { w: number; h: number }): Uniforms {
    const { g, v, f } = this;
    const gl = g.gl;
    const u = g.use(p);
    gl.uniform4f(u.V, v.left + f.shake[0], v.top + f.shake[1], v.width * v.cellsPerPixel, v.height * v.cellsPerPixel);
    gl.uniform2f(u.Z, to.w, to.h);
    gl.uniform2f(u.N, W, ROWS);
    gl.uniform1f(u.T, 0);
    gl.uniform1f(u.time, f.time);
    g.bind(0, this.field.texture, u.field);
    g.bind(1, this.wide[0].texture, u.wide);
    g.bind(2, this.assets.tile('tex_wall').relief, u.wallN);
    if (u.light) g.bind(3, this.light![0].texture, u.light);
    if (u.aim) g.bind(4, this.light![1].texture, u.aim);
    if (u.ambient) {
      const [r, gr, b] = this.lit ? this.ambient : [0.62, 0.6, 0.57];
      gl.uniform3f(u.ambient, r, gr, b);
    }
    if (u.normals) gl.uniform1f(u.normals, +this.quality.normals);
    return u;
  }

  private surface(unit: number, s: Surface, color: WebGLUniformLocation | null, relief: WebGLUniformLocation | null): void {
    this.g.bind(unit, s.color, color);
    this.g.bind(unit + 1, s.relief, relief);
  }

  draw(v: View, f: Frame): void {
    this.v = v;
    this.f = f;
    const { g } = this;
    const gl = g.gl;
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    this.size();
    this.upload();
    this.lights();

    const scene = this.scene!;
    g.into(scene);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (f.town.length) {
      gl.enable(gl.BLEND);
      this.things(f.town);
    }
    this.terrain(scene);
    gl.enable(gl.BLEND);
    this.things(f.back);
    if (this.materials) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.piles(scene);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.lumps(scene);
    }
    this.things(f.front);
    this.metal(scene);
    this.particles(scene);
    gl.disable(gl.BLEND);
    this.finish(scene);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Дождаться видеокарты: только для замеров, в игре это тормозило бы. */
  wait(): void {
    this.g.gl.readPixels(0, 0, 1, 1, this.g.gl.RGBA, this.g.gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Клетки в видеопамять, сглаженное поле, список кусков и блоков с материалом. */
  private upload(): void {
    const { g, f, bytes, bits } = this;
    const gl = g.gl;
    const s = f.section;
    if (this.seen === s.grid.changes && this.seenSection === s) return;
    this.seen = s.grid.changes;
    this.seenSection = s;
    bytes.set(s.grid.g);
    for (const k of this.hidden) bytes[k] = EMPTY;

    bits.fill(0);
    this.pieces.clear();
    const top = this.quality.pieces;
    s.veins.forEach((v, i) => {
      const row = MATERIALS.indexOf(v.of);
      if (bytes[v.y * W + v.x] === DIRT) this.stamp(this.pieces, v.x + 0.5, v.y + 0.5, v.size * SCALE[row], Math.sin(i * 2.4) * 0.75, row, i % 6, (0.72 + (i % 5) * 0.05) * GAIN[row], 0.85);
    });
    for (let y = 0, k = 0; y < ROWS; y++) {
      const line = ((y / BH) | 0) * COLS;
      for (let x = 0; x < W; x++, k++) {
        const c = bytes[k];
        if (c < 32) continue;
        bits[line + ((x / BW) | 0)] |= 1 << ((c >> 5) - 1);
        const shade = c & 31;
        const open = bytes[k - W] === EMPTY || bytes[k + W] === EMPTY || (x > 0 && bytes[k - 1] === EMPTY) || (x < W - 1 && bytes[k + 1] === EMPTY);
        if (shade >= LUMP_SHADE) this.piece(x, y, c, 5 + (shade - LUMP_SHADE) * 1.1, top);
        else if (open) this.piece(x, y, c, 2 + (shade % 7) * 0.2, top);
      }
    }
    this.pieceCount = this.pieces.count;

    g.bind(0, this.cells, g.use(this.p.field).cells);
    g.unpack();
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, ROWS, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
    g.into(this.field);
    gl.uniform2f(this.p.field.u.N, W, ROWS);
    g.fill();
    const [a, b] = this.wide;
    const u = g.use(this.p.wide);
    gl.uniform2f(u.size, a.w, a.h);
    for (const [src, to, dx, dy] of [[this.field, b, 1.25, 0], [b, a, 0, 1.25]] as const) {
      g.into(to);
      g.bind(0, src.texture, u.src);
      gl.uniform2f(u.dir, dx / a.w, dy / a.h);
      g.fill();
    }
  }

  private piece(x: number, y: number, cell: number, size: number, top: number): void {
    if (this.pieces.count >= top) return;
    const shade = shadeOf(cell);
    // Место и поворот постоянны, пока кусок лежит, а на ходу он качается.
    // Свет на картинке нарисован слева сверху, поэтому далеко не поворачиваем.
    const angle = Math.sin(shade * 2.4 + x * 0.9 + y * 0.6) * 0.75;
    const kind = (cell >> 5) - 1;
    this.stamp(this.pieces, x + 0.5 + ((shade * 7) % 5) * 0.12 - 0.24, y + 0.5 + ((shade * 3) % 5) * 0.1 - 0.2, size * SCALE[kind], angle, kind, (shade * 5) % 6, (0.8 + (shade % 9) * 0.05) * GAIN[kind], shade >= LUMP_SHADE ? 1 : 0.6);
  }

  stamp(batch: Batch, x: number, y: number, size: number, angle: number, row: number, column: number, bright: number, shadow: number): void {
    const q = batch.next();
    if (!q) return;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const half = (size * SHEET.slot) / SHEET.inner / 2;
    const { d } = q;
    let { o } = q;
    for (let i = 0; i < 4; i++) {
      const [ux, uy] = [i & 1, i >> 1];
      const [px, py] = [(ux * 2 - 1) * half, (uy * 2 - 1) * half];
      d[o] = x + px * c - py * s;
      d[o + 1] = y + px * s + py * c;
      d[o + 2] = ((column + ux) * SHEET.slot) / SHEET.w;
      d[o + 3] = ((row + uy) * SHEET.slot) / SHEET.h;
      d[o + 4] = c;
      d[o + 5] = s;
      d[o + 6] = bright;
      d[o + 7] = shadow;
      o += q.s;
    }
  }

  private lights(): void {
    const { g, f, p } = this;
    const gl = g.gl;
    const lamps = this.lit ? f.lamps.slice(0, S.LIGHTS) : [];
    const at = new Float32Array(S.LIGHTS * 4);
    const tone = new Float32Array(S.LIGHTS * 4);
    lamps.forEach((l, i) => {
      at.set([l.x, l.y, l.z, l.radius], i * 4);
      tone.set([...l.color, l.face], i * 4);
    });
    const [a, b] = this.light!;
    const u = this.common(p.light, a);
    gl.uniform4fv(u.lamp, at);
    gl.uniform4fv(u.tone, tone);
    gl.uniform3f(u.beam, ...f.beam);
    gl.uniform1f(u.count, lamps.length);
    for (const [i, to] of [a, b].entries()) {
      g.into(to);
      gl.uniform1f(u.part, i);
      g.fill();
    }
  }

  private terrain(to: Target): void {
    const { g, assets } = this;
    const u = this.common(this.p.terrain, to);
    const [a, b, w] = ['tex_clay', 'tex_rock', 'tex_wall'].map((n) => assets.tile(n));
    this.surface(5, a, u.rockA, u.rockAN);
    this.surface(7, b, u.rockB, u.rockBN);
    g.bind(9, w.color, u.wall);
    g.gl.uniform2f(u.sizeA, a.w, a.h);
    g.gl.uniform2f(u.sizeB, b.w, b.h);
    g.gl.uniform2f(u.sizeW, w.w * 0.9, w.h * 0.9);
    g.gl.uniform1f(u.border, this.f.border);
    g.gl.uniform1f(u.ground, this.f.ground);
    g.fill();
  }

  private piles(to: Target): void {
    const { g, assets, bits, blocks, f } = this;
    const gl = g.gl;
    const u = this.common(this.p.pile, to);
    g.bind(7, this.cells, u.cells);
    MATERIALS.forEach((name, id) => {
      blocks.clear();
      for (let line = 0; line < LINES; line++) {
        for (let x = 0; x < COLS; x++) {
          if (!(bits[line * COLS + x] & (1 << id))) continue;
          let end = x;
          while (end + 1 < COLS && bits[line * COLS + end + 1] & (1 << id)) end++;
          const q = blocks.next()!;
          const [l, r, t, b] = [x * BW - 2, (end + 1) * BW + 2, line * BH - 2, (line + 1) * BH + 2];
          q.d.set([l, t, r, t, l, b, r, b], q.o);
          x = end;
        }
      }
      if (!blocks.count) return;
      const s = assets.tile(`pile_${name}`);
      this.surface(5, s, u.pile, u.pileN);
      gl.uniform2f(u.sizeP, s.w, s.h);
      gl.uniform1f(u.id, id + 1);
      gl.uniform3f(u.gloss, ...GLOSS[name]);
      gl.uniform1f(u.gain, GAIN[MATERIALS.indexOf(name)]);
      gl.uniform4f(u.heat, f.heat, 196, 236, 0);
      blocks.draw();
    });
  }

  private lumps(to: Target): void {
    const { g, assets, pieces, f } = this;
    const still = pieces.count;
    f.fx.stones((x, y, size, angle, column, bright) => this.stamp(pieces, x, y, size, angle, 5, column, bright, 0.5));
    const u = this.common(this.p.piece, to);
    g.bind(5, assets.sheet, u.sheet);
    g.bind(6, assets.sheetN, u.sheetN);
    g.gl.uniform1f(u.gloss, 0.4);
    g.gl.uniform4f(u.heat, f.heat, 196, 236, 0);
    pieces.draw();
    pieces.count = still;
  }

  private things(list: Thing[]): void {
    if (!list.length) return;
    const { g, assets } = this;
    const gl = g.gl;
    const u = this.common(this.p.thing, this.scene!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    g.arrays(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const t of list) {
      const s = assets.thing(t.name);
      if (!s) continue;
      this.surface(5, s, u.tex, u.texN);
      gl.uniform4f(u.box, t.x, t.y, t.w, t.h);
      const part = t.part ?? [0, 0, 1, 1];
      gl.uniform4f(u.part, ...part);
      gl.uniform1f(u.flip, part[2] < 0 ? -1 : 1);
      gl.uniform4f(u.tint, ...(t.tint ?? [1, 1, 1, 1]));
      gl.uniform4f(u.look, t.relief ?? 1.3, t.gloss ?? 0.35, t.set ? 2 : t.behind ? 1 : 0, t.glow ?? 0);
      gl.uniform1f(u.heat, t.heat ?? 0);
      gl.uniform1f(u.self, t.self ?? 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  private metal(to: Target): void {
    const { g, f } = this;
    if (!f.metal.length) return;
    const gl = g.gl;
    const u = this.common(this.p.metal, to);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
    g.arrays(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform4f(u.part, 0, 0, 1, 1);
    for (const m of f.metal) {
      gl.uniform4f(u.box, m.x, m.y, m.w, m.h);
      gl.uniform4f(u.flow, ...m.flow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  private particles(to: Target): void {
    const { fx, f } = this;
    fx.clear();
    const dot: Parameters<Fx['dots']>[0] = (x, y, rx, ry, angle, r, g, b, a, soft) => {
      const q = fx.next();
      if (!q) return;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      let { o } = q;
      for (let i = 0; i < 4; i++) {
        const [ux, uy] = [(i & 1) * 2 - 1, (i >> 1) * 2 - 1];
        q.d.set([x + ux * rx * c - uy * ry * s, y + ux * rx * s + uy * ry * c, ux, uy, soft, r, g, b, a], o);
        o += q.s;
      }
    };
    f.fx.dots(dot);
    if (this.quality.haze && this.lit) f.fx.drift((x, y, size, shine) => dot(x, y, size, size, 0, shine, shine, shine, 0, 9));
    if (!fx.count) return;
    this.common(this.p.fx, to);
    fx.draw();
  }

  private finish(scene: Target): void {
    const { g, glow, quality, f, v } = this;
    const gl = g.gl;
    if (quality.glow) {
      const [a, a2, b, b2] = glow;
      let u = g.use(this.p.bright);
      g.into(a2);
      gl.uniform2f(u.size, a.w, a.h);
      gl.uniform2f(u.dir, 1 / scene.w, 1 / scene.h);
      g.bind(0, scene.texture, u.src);
      g.fill();
      u = g.use(this.p.wide);
      for (const [src, to, dx, dy] of [[a2, a, 1.3, 0], [a, a2, 0, 1.3], [a2, b2, 1.2, 0], [b2, b, 0, 1.2], [b, b2, 2.6, 0], [b2, b, 0, 2.6]] as const) {
        g.into(to);
        gl.uniform2f(u.size, to.w, to.h);
        gl.uniform2f(u.dir, dx / to.w, dy / to.h);
        g.bind(0, src.texture, u.src);
        g.fill();
      }
    }
    g.into(null, v.width, v.height);
    const u = this.common(this.p.final, { w: v.width, h: v.height });
    g.bind(0, scene.texture, u.src);
    g.bind(1, glow[1].texture, u.glow);
    g.bind(5, glow[2].texture, u.glow2);
    gl.uniform4f(u.screen, v.width, v.height, 0, 0);
    gl.uniform4f(u.air, +(quality.shimmer && f.shimmer[2] > 0), +(quality.haze && this.lit), +quality.glow, 0.62);
    gl.uniform4f(u.hot, 0, ...f.shimmer);
    g.fill();
  }
}

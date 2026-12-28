import type { Art, Pictures } from '../art';
import type { Gl, Program, Target } from './gl';

const TILE = /^(tex|pile)_/;
const LUMP = /^(lump|boulder)_/;

export interface Surface {
  color: WebGLTexture;
  /** Наклоны и высота. */
  relief: WebGLTexture;
  /** Размер на экране в клетках. */
  w: number;
  h: number;
}

/** Лист кусков: по строке на материал, в строке шесть вариантов. */
export const SHEET = { w: 1024, h: 1024, slot: 128, inner: 112, rows: ['coal', 'quartz', 'iron', 'copper', 'gold', 'boulder'] as const };

const COPY = `
precision highp float;
uniform sampler2D src;uniform vec4 area;uniform float strip;
void main(){
  vec2 uv=(gl_FragCoord.xy-area.xy)/area.zw;
  if(strip<.5){gl_FragColor=texture2D(src,uv);return;}
  // Карты рельефа лежат в серой ленте одна под другой.
  vec2 t=vec2(uv.x,clamp(uv.y,.0008,.9992)/3.);
  gl_FragColor=vec4(texture2D(src,t).r,texture2D(src,t+vec2(0.,1./3.)).r,texture2D(src,t+vec2(0.,2./3.)).r,1.);
}`;

export class Assets {
  readonly sheet: WebGLTexture;
  readonly sheetN: WebGLTexture;
  readonly flat: WebGLTexture;
  readonly blank: WebGLTexture;
  private readonly copy: Program;
  /** Лист кусков: цвет и рельеф. */
  private readonly frames: readonly [Target, Target];
  private readonly ready = new Map<string, Surface | null>();

  constructor(private readonly g: Gl, private readonly art: Art) {
    const gl = g.gl;
    // Phaser включает обрезку по размеру экрана, а листы бывают больше него.
    gl.disable(gl.SCISSOR_TEST);
    this.copy = g.program(COPY);
    const dot = (rgba: number[]): WebGLTexture => {
      const t = g.texture(gl.NEAREST);
      g.unpack();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      return t;
    };
    this.flat = dot([128, 128, 128, 255]);
    this.blank = dot([90, 74, 60, 255]);

    this.frames = [g.target(SHEET.w, SHEET.h, gl.LINEAR), g.target(SHEET.w, SHEET.h, gl.LINEAR)];
    gl.disable(gl.BLEND);
    for (const [target, clear] of [[this.frames[0], [0, 0, 0, 0]], [this.frames[1], [0.5, 0.5, 0.5, 1]]] as const) {
      g.into(target);
      gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    [this.sheet, this.sheetN] = this.frames.map((t) => t.texture);
    this.lumps(() => true);
    // Всё готовим заранее: посреди кадра это сбило бы текущий шейдер.
    for (const name of art.names('')) this.surface(name, TILE.test(name));
    for (const name of ['hopper.back', 'firebox.back', 'b_house.win', 'b_smelter.win']) this.surface(name, false);
  }

  /** Картинки догрузились: ставим их на место. Звать до рисования кадра. */
  adopt(more: Pictures): void {
    this.art.add(more);
    const names = [...more.keys()];
    const { gl } = this.g;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    if (names.some((n) => LUMP.test(n))) this.lumps((n) => names.includes(n));
    for (const name of names) {
      if (/\.n$/.test(name)) continue;
      this.ready.delete(name);
      this.surface(name, TILE.test(name));
    }
  }

  /** Раскладывает куски руды и валуны по листу. */
  private lumps(wanted: (name: string) => boolean): void {
    const { art, g } = this;
    const { gl } = g;
    const [color, relief] = this.frames;
    SHEET.rows.forEach((kind, row) => {
      for (let i = 0; i < 6; i++) {
        const name = kind === 'boulder' ? `boulder_${i + 1}` : `lump_${kind}_${i + 1}`;
        const image = art.image(name);
        if (!image || !wanted(name)) continue;
        const k = SHEET.inner / Math.max(image.width, image.height);
        const [w, h] = [Math.round(image.width * k), Math.round(image.height * k)];
        const area = [i * SHEET.slot + ((SHEET.slot - w) >> 1), row * SHEET.slot + ((SHEET.slot - h) >> 1), w, h] as const;
        this.stamp(image, color, area, false);
        const strip = art.image(`${name}.n`);
        if (strip) this.stamp(strip, relief, area, true);
      }
    });
    for (const t of this.frames) {
      gl.bindTexture(gl.TEXTURE_2D, t.texture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    }
  }

  private stamp(image: TexImageSource, to: { frame: WebGLFramebuffer; w: number; h: number }, area: readonly [number, number, number, number], strip: boolean): void {
    const { g } = this;
    const gl = g.gl;
    const src = g.picture(image);
    const u = g.use(this.copy);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(...area);
    gl.uniform4f(u.area, ...area);
    gl.uniform1f(u.strip, +strip);
    g.bind(0, src, u.src);
    g.fill();
    gl.deleteTexture(src);
  }

  /** Плитка породы или россыпи. Пока картинки нет, на её месте ровный бурый цвет. */
  tile(name: string): Surface {
    return this.surface(name, true) ?? { color: this.blank, relief: this.flat, w: 128, h: 128 };
  }

  thing(name: string): Surface | null {
    return this.surface(name, false);
  }

  /** Своя картинка, нарисованная кодом. */
  add(name: string, image: HTMLCanvasElement, w: number, h: number): void {
    this.ready.set(name, { color: this.g.picture(image), relief: this.flat, w, h });
  }

  private surface(name: string, tile: boolean): Surface | null {
    const had = this.ready.get(name);
    if (had !== undefined) return had;
    const image = this.art.image(name);
    let made: Surface | null = null;
    if (image) {
      const [w, h] = this.art.cells(name);
      const strip = this.art.image(`${name}.n`);
      made = { color: this.g.picture(image, tile), relief: this.flat, w, h };
      if (strip) {
        const gl = this.g.gl;
        const t = this.g.target(image.width, image.height, gl.LINEAR, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.disable(gl.BLEND);
        this.stamp(strip, t, [0, 0, t.w, t.h], true);
        gl.bindTexture(gl.TEXTURE_2D, t.texture);
        if (tile) {
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        }
        gl.deleteFramebuffer(t.frame);
        made.relief = t.texture;
      }
    }
    this.ready.set(name, made);
    return made;
  }
}

/** Тонкая обёртка над WebGL: программы, текстуры, цели отрисовки. */

export type Uniforms = Record<string, WebGLUniformLocation | null>;
export interface Program {
  program: WebGLProgram;
  u: Uniforms;
}
export interface Target {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  w: number;
  h: number;
}

const VERTEX = `
attribute vec2 a;
void main(){gl_Position=vec4(a,0.,1.);}`;

export class Gl {
  private readonly triangle: WebGLBuffer;

  constructor(readonly gl: WebGLRenderingContext) {
    this.triangle = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.triangle);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  }

  /** attributes — имена атрибутов по порядку номеров. Без вершинного шейдера рисуется весь экран. */
  program(fragment: string, vertex = VERTEX, attributes: string[] = ['a']): Program {
    const gl = this.gl;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'Шейдер не собрался');
      gl.attachShader(program, s);
    }
    attributes.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Шейдер не собрался');
    const u: Uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(program, i)!.name.replace('[0]', '');
      u[name] = gl.getUniformLocation(program, name);
    }
    return { program, u };
  }

  /** Phaser оставляет эти настройки включёнными после своих текстур. */
  unpack(premultiply = false): void {
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
  }

  texture(filter: number, wrap: number = this.gl.CLAMP_TO_EDGE): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }

  /** Картинка в видеопамяти. tile — повторяющаяся плитка с уменьшенными копиями. */
  picture(image: TexImageSource, tile = false): WebGLTexture {
    const gl = this.gl;
    const t = this.texture(tile ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    this.unpack(!tile);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (tile) gl.generateMipmap(gl.TEXTURE_2D);
    this.unpack();
    return t;
  }

  target(w: number, h: number, filter: number = this.gl.LINEAR, wrap?: number): Target {
    const gl = this.gl;
    const texture = this.texture(filter, wrap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, frame, w, h };
  }

  drop(t: Target | null): void {
    if (!t) return;
    this.gl.deleteFramebuffer(t.frame);
    this.gl.deleteTexture(t.texture);
  }

  into(t: Target | null, w = t?.w ?? 1, h = t?.h ?? 1): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.frame : null);
    gl.viewport(0, 0, w, h);
  }

  use(p: Program): Uniforms {
    this.gl.useProgram(p.program);
    return p.u;
  }

  bind(unit: number, texture: WebGLTexture, uniform: WebGLUniformLocation | null): void {
    const gl = this.gl;
    if (!uniform) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniform, unit);
  }

  /** Рисует текущей программой на всю цель. */
  fill(): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.triangle);
    this.arrays(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Включает ровно n атрибутов: Phaser и мы делим один контекст. */
  arrays(n: number): void {
    const gl = this.gl;
    for (let i = 0; i < 8; i++) {
      if (i < n) gl.enableVertexAttribArray(i);
      else gl.disableVertexAttribArray(i);
    }
  }
}

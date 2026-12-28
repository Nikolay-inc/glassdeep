import type { Gl } from './gl';

/** Пачка четырёхугольников: копим вершины в массиве, рисуем одним вызовом. */
export class Batch {
  count = 0;
  private readonly data: Float32Array;
  private readonly buffer: WebGLBuffer;
  private readonly index: WebGLBuffer;
  private readonly stride: number;

  /** sizes — сколько чисел в каждом атрибуте вершины. */
  constructor(private readonly g: Gl, private readonly sizes: number[], readonly max: number) {
    const gl = g.gl;
    this.stride = sizes.reduce((a, b) => a + b, 0);
    this.data = new Float32Array(max * 4 * this.stride);
    this.buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const order = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) order.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    this.index = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
  }

  clear(): void {
    this.count = 0;
  }

  /** Место под следующий четырёхугольник или null, если пачка полна. */
  next(): { d: Float32Array; o: number; s: number } | null {
    if (this.count >= this.max) return null;
    return { d: this.data, o: this.count++ * 4 * this.stride, s: this.stride };
  }

  draw(): void {
    if (!this.count) return;
    const gl = this.g.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.count * 4 * this.stride));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    this.g.arrays(this.sizes.length);
    let at = 0;
    this.sizes.forEach((n, i) => {
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, this.stride * 4, at * 4);
      at += n;
    });
    gl.drawElements(gl.TRIANGLES, this.count * 6, gl.UNSIGNED_SHORT, 0);
  }
}

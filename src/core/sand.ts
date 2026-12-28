/** Физика сыпучего на одном участке. Без Phaser и без DOM. */

export const W = 180;

export const EMPTY = 0;
export const STONE = 1;
export const DIRT = 2;
/** Невидимая на картинке стенка: бункеры и ствол. */
export const WALL = 3;
/** Твёрдая порода: сплошной пласт, киркой не берётся, только динамитом. */
export const HARD = 4;
/** С этого числа начинаются материалы, см. materials.ts. */
export const LOOSE = 32;

export const BRUSH = 4.6;

export const STEPS_PER_SECOND = 240;

const BW = 15;
const BX = W / BW;

/** Размеры участка: высота (кратна 16), докуда копают и с какой строки всё сгорает в печи. */
export interface GridSize {
  h: number;
  dig: number;
  sink: number;
}

export class SandGrid {
  /** Номер шага этого участка: от него зависит порядок обхода и хеш. */
  step = 0;
  /** Сколько песчинок сдвинулось на последнем шаге. */
  moved = 0;
  /** Сколько кусков каждого вида сдвинулось: место — номер цвета, cell >> 5. Копит шаги, обнуляет тот, кто читает. Только для звука. */
  readonly stir = new Uint32Array(8);
  /** Растёт при каждом изменении поля: по нему видно, что пора обновить картинку и сохранение. */
  changes = 0;
  /** Самая нижняя строка, вырытая последним вызовом carve, или -1. */
  lowest = -1;

  // Блоки 15×16, которые надо обойти на этом и на следующем шаге. Песчинка в покое
  // может сдвинуться, только если рядом освободилась клетка, поэтому обход одних
  // разбуженных блоков даёт тот же результат, что и обход всего поля.
  private cur: Uint8Array;
  private next: Uint8Array;

  constructor(
    readonly g: Uint8Array,
    readonly size: GridSize,
  ) {
    if (g.length !== W * size.h || size.h % 16) throw new Error('Неверный размер поля');
    this.cur = new Uint8Array((BX * size.h) / 16);
    this.next = new Uint8Array((BX * size.h) / 16).fill(1);
  }

  /** Поле поменяли снаружи: обойти его целиком. */
  wakeAll(): void {
    this.next.fill(1);
    this.changes++;
  }

  /** Разбудить соседей освободившейся клетки перед следующим шагом. */
  freed(x: number, y: number): void {
    const a = Math.max(0, x - 1) / BW | 0;
    const b = Math.min(W - 1, x + 1) / BW | 0;
    const r = (y >> 4) * BX;
    const q = (Math.max(0, y - 1) >> 4) * BX;
    const n = this.next;
    n[r + a] = n[r + b] = n[q + a] = n[q + b] = 1;
  }

  get activeBlocks(): number {
    let n = 0;
    for (const b of this.next) n += b;
    return n;
  }

  /** Один шаг: песок падает вниз, затем по диагонали, если свободны и диагональ, и бок. */
  tick(): void {
    const g = this.g;
    const cur = this.next;
    const next = this.cur;
    this.cur = cur;
    this.next = next;
    next.fill(0);
    const odd = this.step++ & 1;
    const st = Math.imul(this.step, 83492791);
    const { h: rows, sink } = this.size;
    let m = 0;
    for (let y = rows - 2; y >= 0; y--) {
      const row = (y >> 4) * BX;
      const up = (y > 0 ? (y - 1) >> 4 : 0) * BX;
      const down = ((y + 1) >> 4) * BX;
      for (let k = 0; k < BX; k++) {
        const bx = odd ? k : BX - 1 - k;
        if (!cur[row + bx]) continue;
        for (let j = 0; j < BW; j++) {
          const x = bx * BW + (odd ? j : BW - 1 - j);
          const i = y * W + x;
          const c = g[i];
          if (c < LOOSE) continue;
          let to = bx;
          if (y >= sink) {
            g[i] = EMPTY;
          } else if (!g[i + W]) {
            g[i + W] = c;
            g[i] = EMPTY;
          } else {
            const h = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ st) >>> 7) & 1 ? 1 : -1;
            let d = h;
            if (!this.slide(i, x, d)) {
              d = -h;
              if (!this.slide(i, x, d)) continue;
            }
            g[i + W + d] = c;
            g[i] = EMPTY;
            to = ((x + d) / BW) | 0;
          }
          m++;
          this.stir[c >> 5]++;
          const a = x > 0 ? ((x - 1) / BW) | 0 : bx;
          const b = x < W - 1 ? ((x + 1) / BW) | 0 : bx;
          // Соседи сверху и сбоку могут двинуться ещё на этом шаге, поэтому будим и текущий обход.
          cur[row + a] = cur[row + b] = cur[up + a] = cur[up + b] = 1;
          next[row + a] = next[row + b] = next[up + a] = next[up + b] = 1;
          next[down + to] = 1;
        }
      }
    }
    this.moved = m;
    this.changes += m;
  }

  private slide(i: number, x: number, d: number): boolean {
    const nx = x + d;
    return nx >= 0 && nx < W && !this.g[i + W + d] && !this.g[i + d];
  }

  /** Копает линию круглой кистью, вынимает не больше left клеток, возвращает сколько вынул. */
  carve(x0: number, y0: number, x1: number, y1: number, left: number): number {
    const g = this.g;
    const { dig } = this.size;
    let n = 0;
    this.lowest = -1;
    if (left <= 0 || Math.max(y0, y1) < -BRUSH || Math.min(y0, y1) > dig + BRUSH) return 0;
    // Math.hypot в разных браузерах округляет по-разному, Math.sqrt — одинаково.
    const len = Math.max(1, Math.ceil(Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2)));
    for (let i = 0; i <= len; i++) {
      const cx = x0 + ((x1 - x0) * i) / len;
      const cy = y0 + ((y1 - y0) * i) / len;
      for (let y = Math.max(0, Math.trunc(cy - BRUSH)); y <= Math.min(dig - 1, cy + BRUSH); y++) {
        for (let x = Math.max(0, Math.trunc(cx - BRUSH)); x <= Math.min(W - 1, cx + BRUSH); x++) {
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 >= BRUSH * BRUSH || g[y * W + x] !== DIRT) continue;
          if (n >= left) return n;
          g[y * W + x] = EMPTY;
          this.freed(x, y);
          if (y > this.lowest) this.lowest = y;
          this.changes++;
          n++;
        }
      }
    }
    return n;
  }
}

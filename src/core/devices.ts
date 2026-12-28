/** Устройства в породе: заслонка, динамит, разделитель потока. Игрок управляет ими тапом. Без Phaser и DOM. */

import { DIRT, EMPTY, HARD, LOOSE, STEPS_PER_SECOND, STONE, W, WALL, type SandGrid } from './sand';

export type Device =
  /** Стальной полок от колонки from до to с люком посередине cx. Пока люк закрыт, материал ждёт сверху. */
  | { kind: 'gate'; cx: number; y: number; from: number; to: number; open?: boolean }
  /** Динамит: тап, фитиль, дыра и в граните. */
  | { kind: 'charge'; cx: number; y: number }
  /** Воронка с качающейся створкой: делит струю на две равные. */
  | { kind: 'split'; cx: number; y: number };

const sec = (t: number): number => Math.round(t * STEPS_PER_SECOND);

/** Полуширина люка, толщина полка, запас пустоты над и под люком. */
export const HATCH = 6;
export const BEAM = 3;
export const POCKET = 8;
/** Радиус дыры от взрыва и сколько горит фитиль. */
export const BLAST = 14;
export const FUSE = sec(0.8);
/** Разделитель: полуширина, высота воронки до оси, полная высота, как часто перекидывается створка. */
export const SPLIT = { half: 11, axis: 10, h: 20, swing: sec(0.4) } as const;
/** Заряд взорван. */
export const SPENT = -1;

/** Начальное состояние: люк закрыт или открыт, фитиль не горит, створка наклонена вправо. */
export const initial = (d: Device): number => +(d.kind === 'gate' && !!d.open);

const rock = (c: number): boolean => c === DIRT || c === STONE || c === HARD;

/** Клетки створки, наклонённой вправо (side 0) или влево (side 1). Две клетки толщиной. */
function flap(cx: number, y: number, side: number): number[] {
  const out: number[] = [];
  // Самый низ занимает верх перегородки: его створка не трогает.
  for (let i = 1; i < SPLIT.axis; i++) {
    for (const dy of [0, 1]) out.push((y + SPLIT.axis - i + dy) * W + (side ? cx - 1 - i : cx + i));
  }
  return out;
}

/** Встраивает устройство в клетки нового участка. */
export function place(g: Uint8Array, d: Device): void {
  const clear = (x0: number, x1: number, y0: number, y1: number): void => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (rock(g[y * W + x])) g[y * W + x] = EMPTY;
  };
  if (d.kind === 'gate') {
    clear(d.cx - HATCH, d.cx + HATCH, d.y - POCKET, d.y + BEAM + POCKET);
    for (let y = d.y; y < d.y + BEAM; y++) for (let x = d.from; x < d.to; x++) if (d.open && Math.abs(x + 0.5 - d.cx) < HATCH) g[y * W + x] = EMPTY;
    else g[y * W + x] = WALL;
  }
  if (d.kind === 'split') {
    const { half, axis, h } = SPLIT;
    clear(d.cx - half, d.cx + half, d.y - 4, d.y + h + 4);
    for (let y = d.y; y < d.y + h; y++) for (const x of [d.cx - half - 1, d.cx - half, d.cx + half - 1, d.cx + half]) g[y * W + x] = WALL;
    // Под осью перегородка: левая и правая струи больше не встретятся.
    for (let y = d.y + axis; y < d.y + h; y++) g[y * W + d.cx - 1] = g[y * W + d.cx] = WALL;
    for (const k of flap(d.cx, d.y, 0)) g[k] = WALL;
  }
}

/** Открыть или закрыть люк. Что попало под створку, выталкивается вверх. */
export function swing(grid: SandGrid, d: Extract<Device, { kind: 'gate' }>, open: boolean): void {
  const { g } = grid;
  for (let y = d.y; y < d.y + BEAM; y++) {
    for (let x = d.cx - HATCH; x < d.cx + HATCH; x++) {
      const k = y * W + x;
      if (open) g[k] = EMPTY;
      else {
        const c = g[k];
        g[k] = WALL;
        if (c < LOOSE) continue;
        for (let up = d.y - 1; up > 0; up--) {
          if (g[up * W + x]) continue;
          g[up * W + x] = c;
          break;
        }
      }
    }
  }
  grid.wakeAll();
}

/** Дыра в породе и граните. Уголь и руда целы: они просто падают. */
export function blast(grid: SandGrid, cx: number, cy: number, bottom: number): void {
  const { g } = grid;
  for (let y = Math.max(1, cy - BLAST); y <= Math.min(bottom, cy + BLAST); y++) {
    for (let x = Math.max(1, cx - BLAST); x <= cx + BLAST; x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 < BLAST * BLAST && rock(g[y * W + x])) g[y * W + x] = EMPTY;
    }
  }
  grid.wakeAll();
}

/** Крепь: щит из бревна, который перекрывает ход. Полуширина и толщина. */
export const PROP = { half: 9, h: 3 } as const;

/** Встаёт ли здесь крепь: нужен пустой ход, а не сплошная порода, и под щит не должно попасть железо или камень. */
export function fits(g: Uint8Array, cx: number, cy: number): boolean {
  let open = 0;
  for (let y = cy - 1; y < cy - 1 + PROP.h; y++) {
    for (let x = cx - PROP.half; x < cx + PROP.half; x++) {
      const c = g[y * W + x];
      if (c === WALL) return false;
      if (c === EMPTY || c >= LOOSE) open++;
    }
  }
  return open >= PROP.h * 5;
}

/** Поставить щит. Что под ним лежало, выталкивается вверх. */
export function shore(grid: SandGrid, cx: number, cy: number): void {
  const { g } = grid;
  for (let y = cy - 1; y < cy - 1 + PROP.h; y++) {
    for (let x = cx - PROP.half; x < cx + PROP.half; x++) {
      const k = y * W + x;
      const c = g[k];
      if (c === STONE || c === HARD) continue;
      g[k] = WALL;
      if (c < LOOSE) continue;
      for (let up = cy - 2; up > 0; up--) {
        if (g[up * W + x]) continue;
        g[up * W + x] = c;
        break;
      }
    }
  }
  grid.wakeAll();
}

/** Есть ли что делить: створка качается только под струёй. */
export function flowing(g: Uint8Array, cx: number, y: number): boolean {
  for (let row = y; row < y + SPLIT.axis; row++) for (let x = cx - SPLIT.half + 1; x < cx + SPLIT.half - 1; x++) if (g[row * W + x] >= LOOSE) return true;
  return false;
}

/** Перекинуть створку. Материал с новой стороны переезжает на место старой: ни куска не теряется. */
export function flip(grid: SandGrid, cx: number, y: number, side: number): void {
  const { g } = grid;
  const [from, to] = [flap(cx, y, side), flap(cx, y, 1 - side)];
  from.forEach((k, i) => {
    g[k] = g[to[i]] === WALL ? EMPTY : g[to[i]];
    g[to[i]] = WALL;
  });
  grid.wakeAll();
}

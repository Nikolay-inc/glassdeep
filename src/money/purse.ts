/** Счёт показанной рекламы на этом устройстве. В облако не уходит. */

import { MONEY, disk } from '../disk';
import { parsePurse, type Purse } from './rules';

let now: Purse | null = null;

export const purse = (): Purse => (now ??= parsePurse(disk.read(MONEY)));

export function keep(next: Purse): void {
  now = next;
  disk.write(MONEY, JSON.stringify(next));
}

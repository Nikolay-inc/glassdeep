/** Раздаёт номера участков нескольким процессам: ботам нужно много счёта. */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

/** Номера из командной строки: «11 14-18». Пусто — все из списка. */
export function numbers(args: string[], all: number[]): number[] {
  if (!args.length) return all;
  const want = args.flatMap((a) => {
    const [from, to = from] = a.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
  return all.filter((n) => want.includes(n));
}

/** Запускает файл заново для каждого номера и собирает его последнюю строку вывода. */
export async function pool(file: string, list: number[], done: (n: number, line: string) => void): Promise<void> {
  const queue = [...list];
  const worker = async (): Promise<void> => {
    for (let n = queue.shift(); n !== undefined; n = queue.shift()) {
      const line = await new Promise<string>((ok, fail) => {
        const child = spawn('npx', ['vite-node', file, `one=${n}`], { stdio: ['ignore', 'pipe', 'inherit'] });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.on('close', (code) => (code ? fail(new Error(`Участок ${n}: процесс упал`)) : ok(out.trim().split('\n').pop() ?? '')));
      });
      done(n, line);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(list.length, availableParallelism() - 3)) }, worker));
}

/** Номер, если этот процесс считает один участок. */
export const single = (): number | null => {
  const a = process.argv.find((v) => v.startsWith('one='));
  return a ? Number(a.slice(4)) : null;
};

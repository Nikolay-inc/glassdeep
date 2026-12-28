import { describe, expect, it } from 'vitest';
import { further, rankOf, unwrap, wrap, type Payload } from '../src/cloud/payload';
import { CloudSync, type CloudStore } from '../src/cloud/sync';
import { validateEmail, validatePasswordPair } from '../src/cloud/validate';
import { World } from '../src/core/world';

const save = (deep: number, at: number, coins = 0): string => {
  const w = World.at(deep);
  w.coins = coins;
  return JSON.stringify({ world: w.save(), cy: 0, at, seen: ['s4'] });
};

/** Облако в памяти. down — сети нет. */
const cloud = (first: Payload | null = null) => {
  const s = { row: first, down: false, saves: 0 };
  const check = (): void => {
    if (s.down) throw new Error('Failed to fetch');
  };
  const store: CloudStore = {
    load: async () => (check(), s.row),
    peek: async () => (check(), s.row && { v: s.row.v, at: s.row.at, rank: s.row.rank }),
    save: async (_, p) => {
      check();
      s.saves++;
      s.row = p;
    },
  };
  return Object.assign(s, { store });
};

const device = (raw: string | null) => {
  const d = { raw, adopted: null as string | null };
  return Object.assign(d, { host: { raw: () => d.raw, adopt: (r: string) => void (d.raw = d.adopted = r) } });
};

describe('мир для облака', () => {
  it('сжимается и возвращается тем же', async () => {
    const raw = save(5, 1000);
    const p = await wrap(raw);
    expect(await unwrap(p)).toBe(raw);
    expect(p.gz.length).toBeLessThan(raw.length * 0.6);
    expect(p).toMatchObject({ v: 1, at: 1000, rank: [6, 0, 0, 0] });
  });

  it('весит тем больше, чем глубже, а битый не весит ничего', () => {
    expect(further(rankOf(save(7, 1)), rankOf(save(3, 9)))).toBeGreaterThan(0);
    expect(rankOf('{"world":')).toEqual([]);
    expect(rankOf(null)).toEqual([]);
    expect(further(rankOf(save(0, 1)), [])).toBeGreaterThan(0);
  });
});

describe('синхронизация', () => {
  it('первый вход отправляет мир в облако', async () => {
    const [c, d] = [cloud(), device(save(2, 1000))];
    const s = new CloudSync(c.store, d.host);
    await s.start('u');
    expect(s.status).toBe('synced');
    expect(await unwrap(c.row!)).toBe(d.raw);
    expect(d.adopted).toBeNull();
  });

  it('берёт из облака мир, который глубже, даже если он старше', async () => {
    const deep = save(9, 1000);
    const [c, d] = [cloud(await wrap(deep)), device(save(1, 5000))];
    await new CloudSync(c.store, d.host).start('u');
    expect(d.adopted).toBe(deep);
    expect(c.saves).toBe(0);
  });

  it('при равной глубине берёт более новый, считая по прошлому запуску', async () => {
    const other = save(3, 4000, 50);
    const c = cloud(await wrap(other));
    // Игра уже успела сохраниться после запуска, но играли здесь раньше, чем на другом устройстве.
    const d = device(save(3, 9000));
    await new CloudSync(c.store, d.host).start('u', 2000);
    expect(d.adopted).toBe(other);
    // А если вошли только что, здешний мир новее.
    const mine = device(save(3, 9000));
    await new CloudSync(c.store, mine.host).start('u');
    expect(mine.adopted).toBeNull();
    expect(c.row!.at).toBe(9000);
  });

  it('без сети ничего не теряет и отправляет потом', async () => {
    const [c, d] = [cloud(), device(save(2, 1000))];
    c.down = true;
    const s = new CloudSync(c.store, d.host);
    await s.start('u');
    expect(s.status).toBe('offline');
    expect(await s.push()).toBe(false);
    c.down = false;
    expect(await s.push()).toBe(true);
    expect(c.row!.at).toBe(1000);
  });

  it('пишет не чаще раза в минуту', async () => {
    const [c, d] = [cloud(), device(save(2, 1000))];
    const s = new CloudSync(c.store, d.host, 50);
    await s.start('u');
    for (let i = 1; i <= 5; i++) {
      d.raw = save(2, 1000 + i);
      s.touch();
    }
    await new Promise((r) => setTimeout(r, 200));
    expect(c.saves).toBe(2);
    expect(c.row!.at).toBe(1005);
    s.stop();
  });

  it('мир из более новой игры не трогает', async () => {
    const newer = { ...(await wrap(save(3, 9000))), v: 2 } as unknown as Payload;
    const [c, d] = [cloud(newer), device(save(9, 9999))];
    const s = new CloudSync(c.store, d.host);
    await s.start('u');
    expect(s.status).toBe('offline');
    expect(c.row).toBe(newer);
  });

  it('битый мир из облака не ставит, а заменяет своим', async () => {
    const bad = { ...(await wrap(JSON.stringify({ world: {}, at: 5 }))), rank: [40, 1, 1, 1] };
    const [c, d] = [cloud(bad), device(save(2, 1000))];
    await new CloudSync(c.store, d.host).start('u');
    expect(d.adopted).toBeNull();
    expect(c.row!.rank).toEqual([3, 0, 0, 0]);
  });
});

it('почта и пароль проверяются до отправки', () => {
  expect(validateEmail(' A@b.ru ')).toBeNull();
  expect(validateEmail('a@b')).not.toBeNull();
  expect(validatePasswordPair('12345678', '12345678')).toBeNull();
  expect(validatePasswordPair('12345678', '12345679')).not.toBeNull();
  expect(validatePasswordPair('123', '123')).not.toBeNull();
});

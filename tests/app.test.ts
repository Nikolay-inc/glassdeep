import { describe, expect, it } from 'vitest';
import { BUILDINGS, INCOME } from '../src/core/town';
import { World } from '../src/core/world';
import { prefsDisk } from '../src/disk';
import { LANGS, format, pseudo, setLocale, systemLang, t } from '../src/i18n';
import { insets } from '../src/lifecycle';
import { MOST, planNotes } from '../src/notes';
import { parseSettings } from '../src/settings';
import { today } from '../src/storage';

describe('языки', () => {
  it('подставляют числа и формы', () => {
    setLocale('ru');
    expect(t('ui_m', { n: 1350 }).replace(/\s/g, ' ')).toBe('1 350 м');
    const tpl = '{n, plural, one {# слиток} few {# слитка} many {# слитков} other {# слитка}}';
    expect([1, 3, 5, 21].map((n) => format(tpl, { n }))).toEqual(['1 слиток', '3 слитка', '5 слитков', '21 слиток']);
    setLocale('en');
    expect(t('ui_m', { n: 1350 })).toBe('1,350 m');
    expect(pseudo('Back')).toMatch(/^\[Ɓáçķ .+\]$/);
  });

  it('берутся из системы, а незнакомый — английский', () => {
    expect(systemLang(['xx-YY', 'ru-RU'])).toBe('ru');
    expect(systemLang(['zz'])).toBe('en');
    expect(LANGS).toContain('ru');
  });
});

it('битые настройки чинятся по одной', () => {
  expect(parseSettings('{{')).toMatchObject({ lang: null, effects: true, music: true, vibration: true, notify: false });
  expect(parseSettings('{"music":false,"lang":"xx","effects":3}')).toMatchObject({ lang: null, effects: true, music: false });
  expect(parseSettings('null').music).toBe(true);
});

describe('память приложения', () => {
  const prefs = (start: Record<string, string> = {}) => {
    const data = new Map(Object.entries(start));
    const s = { data, writes: 0, broken: false };
    return Object.assign(s, {
      get: async ({ key }: { key: string }) => ({ value: data.get(key) ?? null }),
      set: async ({ key, value }: { key: string; value: string }) => {
        if (s.broken) throw new Error('нет места');
        s.writes++;
        data.set(key, value);
      },
      remove: async ({ key }: { key: string }) => void data.delete(key),
    });
  };

  it('читает сразу, пишет пачкой', async () => {
    const p = prefs({ a: '1' });
    const d = await prefsDisk(p, ['a', 'b'], 1000);
    expect(d.read('a')).toBe('1');
    for (let i = 0; i < 9; i++) d.write('b', `${i}`);
    expect(d.read('b')).toBe('8');
    expect(p.writes).toBe(0);
    await d.flush();
    expect(p.writes).toBe(1);
    expect(p.data.get('b')).toBe('8');
    d.remove('a');
    await d.flush();
    expect(p.data.has('a')).toBe(false);
  });

  it('неудачную запись повторяет', async () => {
    const p = prefs();
    const d = await prefsDisk(p, ['a'], 1000);
    p.broken = true;
    d.write('a', 'мир');
    await d.flush();
    p.broken = false;
    await d.flush();
    expect(p.data.get('a')).toBe('мир');
  });
});

describe('напоминания', () => {
  const town = (n: number): World => {
    const w = World.at(n);
    w.built = Object.keys(INCOME).map(Number).filter((i) => BUILDINGS[i].from <= n);
    return w;
  };
  const noon = new Date(2026, 5, 10, 12).getTime();

  it('не чаще одного в день, только днём и не раньше чем через полчаса', () => {
    for (let h = 0; h < 24; h++) {
      const now = new Date(2026, 5, 10, h, 20).getTime();
      const list = planNotes(town(20), now);
      expect(list.length).toBeLessThanOrEqual(MOST);
      expect(new Set(list.map((n) => today(n.at))).size).toBe(list.length);
      for (const n of list) {
        expect(n.at - now).toBeGreaterThan(30 * 60_000);
        const at = new Date(n.at).getHours();
        expect(at >= 10 && at < 20).toBe(true);
      }
    }
  });

  it('зовёт к полным кассам, а сегодня второй раз молчит', () => {
    expect(planNotes(town(20), noon)[0]).toEqual({ kind: 'till', at: noon + 4 * 3600_000 });
    const again = planNotes(town(20), noon, today(noon));
    expect(again.every((n) => today(n.at) > today(noon))).toBe(true);
  });

  it('новичка не трогает', () => {
    expect(planNotes(World.at(1), noon)).toEqual([]);
  });
});

it('отступы Android читаются из строки, а мусор — это ноль', () => {
  expect(insets('24,0,48,0')).toEqual([24, 48]);
  expect(insets('24.5')).toEqual([24.5, 0]);
  expect([insets(undefined), insets('a,b,-3,c')]).toEqual([[0, 0], [0, 0]]);
});

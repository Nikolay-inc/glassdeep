/** ?stats=1 — сводка журнала поверх игры: где застревают, где обвал, где уходят. Для владельца, не для игрока, поэтому только по-русски. */

import { button, make } from '../view/mine/dom';
import { summary, table, type Journal } from './journal';

const WHY = { short: 'не хватит руды', spoiled: 'порча', pick: 'кирка', button: 'сам' } as const;
const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export function showStats(journal: Journal): void {
  const box = make('div');
  box.id = 'stats';
  const lines = summary(journal.players);
  const head = make('tr', '', ...['Участок', 'Дошли', 'Прошли', 'Встали', 'Время', 'Обвалы', 'Чаще всего', 'Помощь'].map((h) => make('th', '', h)));
  const rows = lines.map((l) => {
    const row = make('tr', '', ...[l.section, l.came, l.done, l.stopped || '', time(l.seconds), l.falls || '', l.reason ? WHY[l.reason] : '', l.help || ''].map((v) => make('td', '', `${v}`)));
    // Тяжёлое место: половина игроков обрушила участок дважды или кто-то на нём остановился.
    row.classList.toggle('hard', l.falls >= 2 || l.stopped * 4 >= l.came);
    return row;
  });
  const copy = button('', async (b) => {
    const text = table(journal.players);
    b.textContent = await navigator.clipboard.writeText(text).then(() => 'Скопировано', () => 'Не вышло скопировать');
  }, 'Скопировать для таблицы');
  box.append(
    make('p', '', `Игроков на этом устройстве: ${journal.players.length}. Новый игрок начинается с адреса ?new=1.`),
    make('table', '', head, ...rows),
    make('div', '', copy, button('', () => box.remove(), 'Закрыть')),
  );
  document.getElementById('game')!.append(box);
}

/** Бригадир: показывает рукой прямо в породе и говорит короткими фразами. Окон нет, игру он не останавливает. */

import { nextStep } from '../../core/hints';
import { ROWS, type MineEvent, type MineSection, type Point } from '../../core/mine';
import { BOARD_FROM } from '../../core/rewards';
import { BUILDINGS } from '../../core/town';
import type { World } from '../../core/world';
import { artUrl, type Art } from '../art';

/** Сколько ждать, сколько кирка едет и сколько отдыхает, секунды. Со школой и после обвалов ждём дольше: пусть сперва подумает. */
const TIME = { wait: 1.6, think: 9, move: 2.4, tap: 1.3, pause: 1, step: 8, say: 5 } as const;
/** После стольких обвалов на одном участке показываем дорогу и без школы. */
const STUCK = 3;
const SCHOOL = BUILDINGS.findIndex((b) => b.id === 'school');
const STATION = BUILDINGS.findIndex((b) => b.id === 'station');

interface Lesson {
  /** Фраза при спуске на участок. */
  start?: string;
  /** Фразы к шагам решения: номер шага → что сказать, когда до него дошло. Рука показывает только эти шаги. */
  steps?: Record<number, string>;
}

/** Участок, считая с единицы → чему он учит. */
export const LESSONS: Readonly<Record<number, Lesson>> = {
  1: { steps: { 0: 'Веди пальцем от песка прямо в бункер' } },
  2: { steps: { 0: 'Сперва уголь в топку: без огня не плавится', 1: 'Теперь песок в свой бункер' } },
  3: { steps: { 0: 'Валун кирке не по зубам. Обойди', 1: 'И уголь туда же, в топку' } },
  4: { start: 'Видишь, блестит? Там что-то лежит' },
  6: { start: 'Три бункера. Смотри, кому что сыпать' },
  10: { steps: { 2: 'Руда легла на люк. Тапни по нему' } },
  19: { start: 'Пошло железо!', steps: { 2: 'Плиту не прокопать. Тапни по динамиту' } },
  28: { start: 'Разделитель сыплет поровну. Сперва пророй оба выхода' },
  37: { start: 'Чёрный пласт берёт только динамит', steps: { 1: 'Тапни по динамиту и смотри' } },
  46: { start: 'Варим сталь: сперва уголь, сверху железо' },
};

const FAILS: Record<string, string> = {
  short: 'Руды не хватило. Попробуй ещё раз',
  spoiled: 'В бункер попало чужое. Давай заново',
  pick: 'Кирка сломалась. Копай короче',
};

export interface Hint {
  x: number;
  y: number;
  alpha: number;
  trail: Point[];
  /** Круг от стука по устройству: 0..1. */
  ring: number;
}

/** Что сейчас делает игрок. */
export interface Scene {
  /** Открыта карта или музей, или это стенд. */
  away: boolean;
  inTown: boolean;
  /** Камера стоит на текущем участке. */
  here: boolean;
  digging: boolean;
}

export class Guide {
  hint: Hint | null = null;
  private readonly box = document.createElement('div');
  private readonly text = document.createElement('p');
  private idle = 0;
  private left = 0;
  private line = '';
  /** Участок, фразу которого уже сказали, и сколько на нём было обвалов. */
  private greeted: unknown = null;
  private falls = 0;

  constructor(private readonly world: World, art: Art, private readonly seen: Set<string>) {
    this.box.id = 'say';
    this.box.setAttribute('role', 'status');
    if (art.has('face')) {
      const face = document.createElement('div');
      face.id = 'say-face';
      face.style.backgroundImage = `url("${artUrl('face')}")`;
      this.box.append(face);
    }
    this.box.append(this.text);
    document.getElementById('mine-hud')!.append(this.box);
  }

  /** Сказать фразу. Новая перебивает старую. */
  say(line: string, seconds: number = TIME.say): void {
    if (line !== this.line) {
      this.text.textContent = this.line = line;
      this.box.classList.remove('on');
      // Перезапускаем появление.
      void this.box.offsetWidth;
      this.box.classList.add('on');
    }
    this.left = seconds;
  }

  hush(): void {
    this.left = 0;
  }

  /** Один раз за всю игру. */
  once(key: string, line: string, seconds?: number): boolean {
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.say(line, seconds);
    return true;
  }

  on(e: MineEvent): void {
    const s = this.world.section(e.section);
    if (!s) return;
    if (e.type === 'fail') {
      this.falls++;
      const line = FAILS[s.reason];
      if (line) this.say(line, 3.5);
    }
    if (e.type === 'melt' || e.type === 'find') this.hush();
    if (e.type === 'done' && e.first) this.once('ingot', 'Есть первое стекло!', 2.6);
  }

  update(dt: number, at: Scene): void {
    const { world } = this;
    const s = world.here;
    this.left = Math.max(0, this.left - dt);
    if (this.greeted !== s) {
      this.greeted = s;
      this.falls = 0;
    }
    if (!at.away && at.inTown) this.town();
    if (!at.away && at.here && s.phase === 'play' && !s.won) this.mine(s, at);
    this.show(dt, s, at);
    const shown = this.left > 0 && !at.away;
    this.box.classList.toggle('on', shown);
    if (!this.left) this.line = '';
  }

  /** В шахте: чему учит участок и не пора ли в город. */
  private mine(s: MineSection, at: Scene): void {
    const n = s.index + 1;
    if (this.left > 0 || at.digging) return;
    if (this.world.drift) return void this.once('drift', 'Это штрек дня. Он сегодня один на всех');
    if (LESSONS[n]?.start && this.once(`s${n}`, LESSONS[n].start!)) return;
    // Первый дом строят сразу, туда ведёт камера. Про остальные бригадир напоминает по одному разу.
    const ready = BUILDINGS.findIndex((_, i) => i > 0 && this.world.lot(i) === 'ready');
    if (s.dug === 0 && this.world.sells('prop') && this.once('prop', 'Мастерская делает крепи: вон, в углу. Перекроют любой ход')) return;
    if (ready > 0 && s.dug === 0) this.once(`ready${ready}`, ready === 1 ? 'Хватает на столовую. Жми «Вся шахта», там город' : `Наверху можно строить: ${BUILDINGS[ready].name.toLowerCase()}`);
  }

  /** В городе: первая касса, первый поезд, длинная улица. */
  private town(): void {
    const { world } = this;
    if (this.left > 0) return;
    if (world.lot(0) === 'ready') return void this.once('house', 'Стекла как раз на дом. Строй!', 60);
    if (world.berths.some((b) => 'order' in b) && this.once('order', 'Поезд ждёт слитков. Наплавим — заплатят')) return;
    if (world.till(0).full >= 0.12 && this.once('till', 'Дома копят монеты. Забирай!')) return;
    if (world.day && !world.gifted && world.current + 1 >= BOARD_FROM && this.once('board', 'Загляни на мою доску: там награда и наряд')) return;
    if (world.built.length >= 2 && !world.built.includes(STATION)) this.once('stroll', 'Веди пальцем вбок: улица длинная');
  }

  /** Рука в породе: ведёт по ходу или стучит по устройству. */
  private show(dt: number, s: MineSection, at: Scene): void {
    this.hint = null;
    const n = s.index + 1;
    const free = !at.away && at.here && !s.won && s.phase === 'play' && !at.digging;
    this.idle = free ? this.idle + dt : 0;
    if (!free || this.idle < TIME.wait) return;
    const next = nextStep(s);
    if (!next) return;
    const line = this.world.drift ? undefined : LESSONS[n]?.steps?.[next.i];
    const helped = this.world.built.includes(SCHOOL) || this.falls >= STUCK;
    if (!line && !helped) return;
    const wait = line ? TIME.wait : TIME.think;
    const tap = 'tap' in next.step;
    // Тап показываем, только когда всё улеглось: иначе руда посыплется мимо.
    if (this.idle < wait || (tap && s.grid.moved > 2)) return;
    if (line && this.left <= 0) this.say(line, 4);
    const y0 = s.index * ROWS;
    const move = tap ? TIME.tap : TIME.move;
    const t = (this.idle - wait) % (move + TIME.pause);
    if (t > move) return;
    const alpha = Math.min(1, t * 4, (move - t) * 4);
    if ('tap' in next.step) {
      const d = s.plan.devices![next.step.tap];
      // Замах, удар и круг от него.
      const k = t / move;
      const lift = k < 0.45 ? 9 * (1 - (k / 0.45) ** 3) : 9 * Math.min(1, (k - 0.45) * 1.6);
      this.hint = { x: d.cx + lift * 0.5, y: y0 + d.y + 2 - lift, alpha, trail: [], ring: Math.max(0, (k - 0.42) / 0.58) };
      return;
    }
    const path = next.step;
    const spans = path.slice(1).map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
    const on = (way: number): Point => {
      let i = 0;
      while (i < spans.length - 1 && way > spans[i]) way -= spans[i++];
      const [[ax, ay], [bx, by]] = [path[i], path[i + 1]];
      const q = Math.min(1, way / spans[i]);
      return [ax + (bx - ax) * q, y0 + ay + (by - ay) * q];
    };
    const k = t / move;
    const gone = k * k * (3 - 2 * k) * spans.reduce((a, b) => a + b, 0);
    const [x, y] = on(gone);
    this.hint = { x, y, alpha, trail: Array.from({ length: Math.floor(gone / TIME.step) }, (_, i) => on(i * TIME.step)), ring: 0 };
  }
}

/** Инструменты в углах экрана: крепь, крепкая кирка и свой динамит. Крепь и динамит ставят пальцем, кирку подтверждают вторым тапом. */

import { BLAST, PROP } from '../../core/devices';
import { ROWS } from '../../core/mine';
import type { Tool } from '../../core/rewards';
import { TOOLS } from '../../core/town';
import type { World } from '../../core/world';
import type { Art } from '../art';
import { TOOL_ICON, button, icon, make } from './dom';
import type { Thing } from './renderer';

/** Над пальцем, а не под ним: иначе место не видно. */
const LIFT = 15;
const ORDER: readonly Tool[] = ['prop', 'pick', 'charge'];

export interface ToolsHost {
  /** Инструмент пошёл в дело. */
  used(tool: Tool): void;
  /** Подсказка бригадира. */
  say(line: string): void;
}

const HELP: Readonly<Record<Tool, string>> = {
  prop: 'Веди крепь к ходу и отпусти: она его перекроет',
  charge: 'Веди заряд, куда надо, и отпусти. Бахнет быстро!',
  pick: 'Кирка станет крепче наполовину. Тапни ещё раз',
};

export class Tools {
  /** Инструмент в руке: следующее касание породы его поставит. */
  armed: Tool | null = null;
  /** Куда встанет, клетки мира. */
  private aim: { x: number; y: number } | null = null;
  private readonly buttons = new Map<Tool, { root: HTMLButtonElement; count: HTMLElement; stamp: string }>();

  constructor(private readonly world: World, private readonly art: Art, private readonly host: ToolsHost) {
    const box = make('div');
    box.id = 'tools';
    for (const tool of ORDER) {
      const count = make('span');
      const root = button(`tool ${tool}`, () => this.press(tool), ...icon(art, TOOL_ICON[tool]), count);
      root.setAttribute('aria-label', TOOLS[tool].name);
      this.buttons.set(tool, { root, count, stamp: '' });
      box.append(root);
    }
    document.getElementById('mine-hud')!.append(box);
  }

  private press(tool: Tool): void {
    const s = this.world.here;
    if (this.armed === tool) {
      if (tool === 'pick') this.apply(0, 0);
      return this.drop();
    }
    this.drop();
    if (s.phase !== 'play' || s.won) return;
    if (tool === 'pick' && s.tough) return this.host.say('Кирка уже крепкая');
    if (!this.world.can(tool)) return this.host.say('Монет не хватает. Город ещё накопит');
    this.armed = tool;
    this.host.say(HELP[tool]);
  }

  /** Убрать инструмент обратно. */
  drop(): void {
    this.armed = null;
    this.aim = null;
  }

  /** Ставит ли палец сейчас крепь или динамит. */
  get placing(): boolean {
    return this.armed === 'prop' || this.armed === 'charge';
  }

  /** Палец ведёт инструмент. finger — это палец, а не мышь. */
  move(x: number, y: number, finger: boolean): void {
    this.aim = { x: Math.max(PROP.half + 2, Math.min(170 - PROP.half - 2, Math.round(x))), y: Math.round(y - (finger ? LIFT : 0)) };
  }

  place(): void {
    const { aim } = this;
    if (!aim || !this.placing) return;
    if (!this.fits()) {
      this.host.say(this.armed === 'prop' ? 'Крепь ставят в прорытый ход' : 'Здесь заряд не заложить');
      this.aim = null;
      return;
    }
    this.apply(aim.x, aim.y);
    this.drop();
  }

  private apply(x: number, y: number): void {
    const tool = this.armed!;
    if (this.world.use(tool, x, y)) this.host.used(tool);
  }

  private fits(): boolean {
    const { aim, world } = this;
    return !!aim && !!this.armed && world.here.fits(this.armed, aim.x, aim.y - world.current * ROWS);
  }

  /** Призрак инструмента под пальцем. */
  ghost(time: number): Thing[] {
    const { aim } = this;
    if (!aim || !this.placing) return [];
    const ok = this.fits();
    const a = 0.75 + 0.2 * Math.sin(time * 8);
    const tint = ok ? ([1.5, 1.4, 1.1, a] as const) : ([1.6, 0.35, 0.25, a] as const);
    if (this.armed === 'prop') return [{ name: 'beam', x: aim.x - PROP.half, y: aim.y - 1.5, w: PROP.half * 2, h: 4, part: [0, 0, 0.16, 1], self: 1, tint }];
    const r = BLAST * (128 / 120);
    return [
      { name: 'chalk', x: aim.x - r, y: aim.y - r, w: r * 2, h: r * 2, self: 1, tint },
      { name: 'dynamite', x: aim.x - 4.7, y: aim.y - 7, w: 9.5, h: 14, self: 1, tint },
    ];
  }

  /** Догрузились картинки: у динамита мог появиться значок. */
  renew(): void {
    for (const [tool, { root, count }] of this.buttons) root.replaceChildren(...icon(this.art, TOOL_ICON[tool]), count);
  }

  update(): void {
    const { world } = this;
    const s = world.here;
    if (this.armed && (s.phase !== 'play' || s.won)) this.drop();
    for (const [tool, b] of this.buttons) {
      const have = world.tools[tool] ?? 0;
      const on = tool === 'pick' && s.tough;
      const stamp = [have, world.sells(tool), world.can(tool), this.armed === tool, on].join();
      if (stamp === b.stamp) continue;
      b.stamp = stamp;
      b.root.hidden = !have && !world.sells(tool) && !on;
      b.root.classList.toggle('armed', this.armed === tool);
      b.root.classList.toggle('on', on);
      b.root.classList.toggle('poor', !on && !world.can(tool));
      b.count.replaceChildren(...(on ? ['+50%'] : have ? [`×${have}`] : [...icon(this.art, 'ic_coin'), `${TOOLS[tool].price}`]));
    }
  }
}

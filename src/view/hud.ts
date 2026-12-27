/** Панель поверх мира: глубина, лопата и две кнопки. Больше на экране ничего нет. */

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export class Hud {
  private readonly depth = el('depth');
  private readonly fill = el('fill');
  private readonly shovel = el('shovel');
  private readonly map = el<HTMLButtonElement>('map');
  private shown = -1;

  constructor(onTide: () => void, onMap: () => void) {
    el('tide').addEventListener('click', onTide);
    this.map.addEventListener('click', onMap);
  }

  update(metres: number, shovel: number, dt: number): void {
    // Цифра догоняет глубину, а не прыгает.
    const next = this.shown < 0 ? metres : this.shown + (metres - this.shown) * (1 - Math.exp(-dt * 5));
    this.shown = Math.abs(metres - next) < 0.5 ? metres : next;
    const text = `${Math.round(this.shown)} м`;
    if (this.depth.textContent !== text) this.depth.textContent = text;
    const left = `${(shovel * 100).toFixed(1)}%`;
    if (this.fill.style.width !== left) {
      this.fill.style.width = left;
      this.fill.classList.toggle('low', shovel < 0.2);
      this.shovel.setAttribute('aria-valuenow', String(Math.round(shovel * 100)));
    }
  }

  overview(on: boolean): void {
    this.map.textContent = on ? 'Назад' : 'Весь мир';
    this.map.setAttribute('aria-pressed', String(on));
  }

  /** Лопата кончилась: полоса вздрагивает перед приливом. */
  noShovel(): void {
    this.shovel.classList.remove('shake');
    void this.shovel.offsetWidth;
    this.shovel.classList.add('shake');
  }
}

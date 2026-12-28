/** Звук шахты: удары кирки, осыпь, гул обвала, печь. Синтез через WebAudio, без файлов. Полный звук — этап 7. */

/** Удары чаще этого сливаются в треск, секунды. */
const GAP = 0.06;

export class Sound {
  private c: AudioContext | null = null;
  private bus!: GainNode;
  private noise!: AudioBuffer;
  /** Длинные шумы: осыпь, гул породы, рёв печи. */
  private loops: { flow: GainNode; rumble: GainNode; roar: GainNode } | null = null;
  private last = 0;

  constructor() {
    // На iPhone жестом считается конец касания, поэтому слушаем и его.
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(e, () => this.wake(), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => void (document.hidden ? this.c?.suspend() : this.c?.resume()));
  }

  private wake(): void {
    if (this.c) {
      if (this.c.state === 'suspended' && !document.hidden) void this.c.resume();
      return;
    }
    if (!window.AudioContext) return;
    const c = (this.c = new AudioContext());
    this.bus = c.createGain();
    this.bus.gain.value = 0.8;
    this.bus.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.loops = { flow: this.loop('bandpass', 2600, 0.6), rumble: this.loop('lowpass', 130, 0.8), roar: this.loop('lowpass', 420, 0.5) };
  }

  private filter(type: BiquadFilterType, f: number, q: number): BiquadFilterNode {
    const b = this.c!.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  private loop(type: BiquadFilterType, f: number, q: number): GainNode {
    const s = this.c!.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const g = this.c!.createGain();
    g.gain.value = 0;
    s.connect(this.filter(type, f, q)).connect(g).connect(this.bus);
    s.start();
    return g;
  }

  /** Короткий шум через фильтр: стук, хруст, шорох. */
  private knock(f: number, time: number, volume: number, delay = 0, q = 2, type: BiquadFilterType = 'bandpass'): void {
    const c = this.c!;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const g = c.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(this.filter(type, f, q)).connect(g).connect(this.bus);
    s.start(t, Math.random() * 1.5);
    s.stop(t + time + 0.02);
    s.onended = () => g.disconnect();
  }

  private tone(f: number, time: number, volume: number, delay = 0, type: OscillatorType = 'triangle', to = f): void {
    const c = this.c!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + time + 0.05);
    o.onended = () => g.disconnect();
  }

  private get ready(): boolean {
    return this.c?.state === 'running';
  }

  /** Не чаще одного удара за GAP. */
  private beat(): boolean {
    if (!this.ready || this.c!.currentTime - this.last < GAP) return false;
    this.last = this.c!.currentTime;
    return true;
  }

  /** Кирка крошит породу. */
  dig(cells: number): void {
    if (!this.beat()) return;
    const k = Math.min(1, cells / 24);
    this.knock(500 + Math.random() * 500, 0.07 + 0.05 * k, 0.16 + 0.26 * k, 0, 1.2);
    this.knock(2400 + Math.random() * 1400, 0.035, 0.07 + 0.08 * k, 0.004, 2);
  }

  /** Кирка звякает о валун. */
  stone(): void {
    if (!this.beat()) return;
    this.tone(1900 + Math.random() * 500, 0.16, 0.035, 0, 'triangle');
    this.knock(3600, 0.03, 0.2, 0, 4);
  }

  /** Бункер полон: два латунных удара. Уголь в топке — печь ещё и выдыхает. */
  full(coal: boolean): void {
    if (!this.ready) return;
    [659, 988].forEach((f, i) => this.tone(f, 0.5, 0.075, i * 0.09));
    if (coal) this.knock(360, 0.7, 0.55, 0.05, 0.6, 'lowpass');
  }

  /** Монеты в кошелёк. */
  coins(): void {
    if (!this.ready) return;
    [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.22, 0.05, i * 0.055));
    this.knock(5200, 0.05, 0.12, 0.02, 5);
  }

  /** Паровоз трогается: гудок и всё более частое пыхтение. */
  train(): void {
    if (!this.ready) return;
    for (const f of [440, 554, 659]) this.tone(f, 0.9, 0.05, 0, 'triangle', f * 0.97);
    let t = 0.7;
    for (let i = 0; i < 13; i++) {
      this.knock(700, 0.16, 0.5 - i * 0.03, t, 0.8);
      t += 0.42 - i * 0.022;
    }
  }

  /** Молоток на стройке. */
  hammer(): void {
    if (!this.ready) return;
    this.knock(1300 + Math.random() * 500, 0.05, 0.16, 0, 2);
  }

  /** Находка: звон стекла вверх по нотам. */
  find(): void {
    if (!this.ready) return;
    [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.9, 0.045, i * 0.11));
  }

  /** Слиток готов: звон и стук о вагонетку. */
  ingot(): void {
    if (!this.ready) return;
    this.knock(900, 0.09, 0.4, 0, 1.5);
    [523, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.7, 0.06, 0.05 + i * 0.07));
  }

  /** Люк лязгнул: удар железа и короткий звон. */
  gate(open: boolean): void {
    if (!this.ready) return;
    this.knock(420, 0.12, 0.7, 0, 1.6);
    this.knock(1900, 0.05, 0.3, 0.02, 3);
    this.tone(open ? 246 : 196, 0.35, 0.09, 0.02, 'triangle');
    this.tone(open ? 587 : 466, 0.25, 0.04, 0.03, 'triangle');
  }

  /** Фитиль шипит, пока горит. */
  fuse(): void {
    if (this.ready) this.knock(5200, 0.85, 0.28, 0, 0.8, 'highpass');
  }

  /** Взрыв в породе: глухой удар, раскат и осыпь. */
  blast(): void {
    if (!this.ready) return;
    this.tone(92, 0.55, 0.5, 0, 'sine', 34);
    this.knock(150, 1.3, 2.2, 0, 0.6, 'lowpass');
    this.knock(900, 0.22, 0.9, 0, 0.7);
    this.knock(2300, 0.9, 0.16, 0.18, 0.8);
  }

  /** Кирка сломалась. */
  snap(): void {
    if (!this.ready) return;
    this.knock(1500, 0.09, 0.7, 0, 1.4);
    this.tone(210, 0.3, 0.12, 0.02, 'triangle', 90);
  }

  /** Раз в кадр: сила осыпи, гула и печи от 0 до 1. */
  update(flow: number, rumble: number, roar: number): void {
    if (!this.ready || !this.loops) return;
    const t = this.c!.currentTime;
    this.loops.flow.gain.setTargetAtTime(0.13 * Math.min(1, flow), t, 0.08);
    this.loops.rumble.gain.setTargetAtTime(1.6 * Math.min(1, rumble), t, 0.09);
    this.loops.roar.gain.setTargetAtTime(0.4 * Math.min(1, roar), t, 0.15);
  }
}

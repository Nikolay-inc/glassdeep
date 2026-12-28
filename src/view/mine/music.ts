/** Музыка: наверху спокойная гитара, внизу гул и редкие ноты. Одно перетекает в другое вслед за камерой. */

/** Перебор: четыре аккорда ля минора, снизу вверх. Числа — полутоны от ля большой октавы. */
const CHORDS = [
  [0, 7, 12, 15, 19],
  [-4, 8, 12, 15, 20],
  [3, 7, 10, 15, 19],
  [-2, 5, 10, 14, 17],
] as const;
/** В каком порядке берут струны и когда, доли такта. */
const PICKING = [
  [0, 0],
  [2, 1],
  [3, 2],
  [4, 3],
  [3, 4.5],
  [2, 6],
] as const;
const EIGHTH = 0.36;
/** Восемь тактов звучит, потом столько же тишины. */
const PLAY = 8;
const REST = 6;
/** Ноты глубины: ля-минорная пентатоника. */
const DEEP = [12, 15, 17, 19, 22, 24, 27] as const;
/** Музыка всегда тише дела. */
const LEVEL = 0.5;
const A2 = 110;
const pitch = (semi: number): number => A2 * 2 ** (semi / 12);

export class Music {
  private readonly bus: GainNode;
  private readonly top: GainNode;
  private readonly low: GainNode;
  /** Струна на каждую ноту считается один раз. */
  private readonly strings = new Map<number, AudioBuffer>();
  private bar = 0;
  private at = 0;
  private bell = 0;

  constructor(private readonly c: BaseAudioContext, out: AudioNode, hall: AudioNode) {
    this.bus = c.createGain();
    this.bus.gain.value = LEVEL;
    this.bus.connect(out);
    [this.top, this.low] = [c.createGain(), c.createGain()];
    this.top.gain.value = this.low.gain.value = 0;
    this.top.connect(this.bus);
    this.low.connect(this.bus);
    // Немного зала и гитаре, и нотам глубины.
    const room = c.createGain();
    room.gain.value = 0.35;
    this.bus.connect(room).connect(hall);
    this.drone();
  }

  mute(on: boolean): void {
    this.bus.gain.setTargetAtTime(on ? 0 : LEVEL, this.c.currentTime, 0.2);
  }

  /** Гул породы: две низкие ноты дышат вразнобой. */
  private drone(): void {
    const { c } = this;
    for (const [f, level, slow] of [[55, 0.03, 0.07], [55.4, 0.03, 0.05], [82.4, 0.018, 0.11]] as const) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const soft = c.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 210;
      const g = c.createGain();
      g.gain.value = level;
      const wave = c.createOscillator();
      wave.frequency.value = slow;
      const deep = c.createGain();
      deep.gain.value = level * 0.6;
      wave.connect(deep).connect(g.gain);
      o.connect(soft).connect(g).connect(this.low);
      o.start();
      wave.start();
    }
  }

  /** Щипок струны по Карплусу — Стронгу: шум бегает по кольцу и глохнет. */
  private string(semi: number): AudioBuffer {
    const had = this.strings.get(semi);
    if (had) return had;
    const { sampleRate: rate } = this.c;
    const period = Math.round(rate / pitch(semi));
    const b = this.c.createBuffer(1, Math.round(rate * 2.8), rate);
    const d = b.getChannelData(0);
    let soft = 0;
    for (let i = 0; i < period; i++) {
      // Щипок пальцем, а не медиатором: верх заранее срезан.
      soft += (Math.random() * 2 - 1 - soft) * 0.42;
      d[i] = soft;
    }
    const keep = 0.9965;
    for (let i = period + 1; i < d.length; i++) d[i] = keep * 0.5 * (d[i - period] + d[i - period - 1]);
    const fade = Math.round(rate * 0.4);
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
    this.strings.set(semi, b);
    return b;
  }

  private pluck(semi: number, t: number, volume: number): void {
    const s = this.c.createBufferSource();
    s.buffer = this.string(semi);
    const g = this.c.createGain();
    g.gain.value = volume;
    s.connect(g).connect(this.top);
    s.start(t);
    s.onended = () => g.disconnect();
  }

  /** Далёкая нота: тянется и гаснет в темноте. */
  private toll(semi: number, t: number): void {
    const { c } = this;
    for (const [k, level] of [[1, 0.055], [2.01, 0.018], [3.98, 0.006]] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = pitch(semi) * k;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5 / k);
      o.connect(g).connect(this.low);
      o.start(t);
      o.stop(t + 4.6 / k);
      o.onended = () => g.disconnect();
    }
  }

  /** Раз в кадр. town — насколько мы в городе, 0..1. */
  update(town: number, metres: number): void {
    const { c } = this;
    const t = c.currentTime;
    this.top.gain.setTargetAtTime(town, t, 0.8);
    // На первых метрах гул едва слышен, к километру он уже хозяин.
    this.low.gain.setTargetAtTime((1 - town) * (0.35 + 0.65 * Math.min(1, metres / 900)), t, 0.8);
    if (town > 0.05) {
      if (this.at < t) this.at = t + 0.1;
      // Ставим ноты на такт вперёд: кадр может и опоздать.
      while (this.at < t + 0.6) {
        const chord = CHORDS[this.bar % CHORDS.length];
        if (this.bar % (PLAY + REST) < PLAY) for (const [string, beat] of PICKING) this.pluck(chord[string], this.at + beat * EIGHTH + Math.random() * 0.018, (string ? 0.17 : 0.24) * (0.85 + Math.random() * 0.3));
        this.bar++;
        this.at += 8 * EIGHTH;
      }
    }
    if (town < 0.5 && t > this.bell) {
      if (this.bell) {
        const n = Math.floor(Math.random() * (DEEP.length - 1));
        this.toll(DEEP[n], t);
        if (Math.random() < 0.45) this.toll(DEEP[n + 1], t + 0.7 + Math.random() * 0.5);
      }
      this.bell = t + 6 + Math.random() * 9;
    }
  }
}

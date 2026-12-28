/** Звук шахты и города. Всё синтезируется через WebAudio, файлов нет. */

import { Music } from './music';

/** Удары чаще этого сливаются в треск, секунды. */
const GAP = 0.06;
/** Общая громкость ударов и звонов. Подобрана замером: удар кирки слышен поверх осыпи, взрыв громче всех. */
const HIT = 3.2;
const RING = 1.7;
/** Как шуршит каждый материал: частота, острота, громкость. Порядок как в MATERIALS: уголь, кварц, железо, медь, золото. */
const RUSTLE = [
  [1150, 0.7, 0.15],
  [3900, 0.6, 0.085],
  [1900, 0.9, 0.13],
  [2500, 1.1, 0.115],
  [3000, 1.4, 0.1],
] as const;

export interface Heard {
  /** Доля полной струи по каждому материалу, 0..1. */
  flow: readonly number[];
  /** Гул обвала и рёв печи, 0..1. */
  rumble: number;
  roar: number;
  /** Глубина места на экране, метры: чем глубже, тем длиннее эхо. */
  metres: number;
  /** 1 — в кадре город, 0 — шахта. */
  town: number;
  /** 1 — ночь. */
  night: number;
  /** Скорость клети, клеток в секунду. */
  lift: number;
}

interface Loop {
  gain: GainNode;
  filter: BiquadFilterNode;
}

export class Sound {
  private c: BaseAudioContext | null = null;
  /** Сюда идут все звуки, а отсюда часть — в эхо. */
  private bus!: GainNode;
  private wet!: GainNode;
  private noise!: AudioBuffer;
  private loops: { flow: Loop[]; rumble: Loop; roar: Loop; chain: Loop; wind: Loop } | null = null;
  private music: Music | null = null;
  private last = 0;
  /** Когда снова капнет вода, скрипнет крепь, запоёт сверчок, секунды по часам звука. */
  private next = { drip: 0, creak: 0, cricket: 0, link: 0 };
  private heard: Heard = { flow: [], rumble: 0, roar: 0, metres: 0, town: 0, night: 0, lift: 0 };
  /** Что игрок оставил включённым. */
  private on = { effects: true, music: true };
  private held = false;

  constructor() {
    // На iPhone жестом считается конец касания, поэтому слушаем и его.
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(e, () => this.wake(), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (this.c instanceof AudioContext) void (document.hidden || this.held ? this.c.suspend() : this.c.resume());
    });
    // Звонок или Siri на iPhone отбирают звук насовсем: старый контекст молчит. Новый соберётся при первом касании.
    window.addEventListener('audio-reset', () => {
      if (this.c instanceof AudioContext) void this.c.close();
      this.c = this.loops = this.music = null;
    });
    // Беззвучный режим телефона глушит и игру, а чужую музыку игра не прерывает.
    const { audioSession } = navigator as { audioSession?: { type: string } };
    if (audioSession) audioSession.type = 'ambient';
  }

  private wake(): void {
    if (this.c) {
      if (this.c instanceof AudioContext && this.c.state === 'suspended' && !document.hidden && !this.held) void this.c.resume();
      return;
    }
    if (window.AudioContext) this.start(new AudioContext());
  }

  /** Собрать всё на этом контексте. Для проверки громкости сюда дают OfflineAudioContext. */
  start(c: BaseAudioContext): void {
    this.c = c;
    // Общий ограничитель: взрыв поверх обвала не хрипит.
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -10;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.18;
    limit.connect(c.destination);
    this.bus = c.createGain();
    this.bus.connect(limit);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const hall = c.createConvolver();
    hall.buffer = this.hall(2.6);
    this.wet = c.createGain();
    this.wet.gain.value = 0;
    this.bus.connect(this.wet).connect(hall).connect(limit);

    this.loops = {
      flow: RUSTLE.map(([f, q]) => this.loop('bandpass', f, q)),
      rumble: this.loop('lowpass', 130, 0.8),
      roar: this.loop('lowpass', 420, 0.5),
      chain: this.loop('bandpass', 1500, 3),
      wind: this.loop('bandpass', 380, 0.7),
    };
    this.music = new Music(c, limit, hall);
    this.mix(this.on.effects, this.on.music);
  }

  /** Поверх игры идёт реклама: звук замирает. */
  hold(on: boolean): void {
    this.held = on;
    if (this.c instanceof AudioContext) void (on ? this.c.suspend() : this.c.resume());
  }

  /** Включить и выключить звуки и музыку. */
  mix(effects: boolean, music: boolean): void {
    this.on = { effects, music };
    if (!this.c) return;
    this.bus.gain.setTargetAtTime(effects ? 0.8 : 0, this.c.currentTime, 0.05);
    this.music?.mute(!music);
  }

  /** Отзвук забоя: шум, который гаснет и глохнет. */
  private hall(time: number): AudioBuffer {
    const c = this.c!;
    const n = Math.round(c.sampleRate * time);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        // Дальние отражения глуше ближних.
        low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * k);
        d[i] = low * (1 - k) ** 3.2 * (i < c.sampleRate * 0.018 ? 0 : 1);
      }
    }
    return b;
  }

  private filter(type: BiquadFilterType, f: number, q: number): BiquadFilterNode {
    const b = this.c!.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  private loop(type: BiquadFilterType, f: number, q: number): Loop {
    const s = this.c!.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const gain = this.c!.createGain();
    gain.gain.value = 0;
    const filter = this.filter(type, f, q);
    s.connect(filter).connect(gain).connect(this.bus);
    s.start(0, Math.random() * 1.9);
    return { gain, filter };
  }

  /** Место звука слева направо, −1..1. */
  private place(g: GainNode, pan: number): void {
    const p = this.c!.createStereoPanner?.();
    if (!p || !pan) return void g.connect(this.bus);
    p.pan.value = pan;
    g.connect(p).connect(this.bus);
  }

  /** Короткий шум через фильтр: стук, хруст, шорох. */
  private knock(f: number, time: number, volume: number, delay = 0, q = 2, type: BiquadFilterType = 'bandpass', pan = 0): void {
    const c = this.c!;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const g = c.createGain();
    // Удар короткий, но не щелчок: гаснет на 40 дБ за отведённое время.
    g.gain.setValueAtTime(volume * HIT, t);
    g.gain.exponentialRampToValueAtTime(volume * HIT * 0.01, t + time);
    g.gain.linearRampToValueAtTime(0, t + time + 0.02);
    s.connect(this.filter(type, f, q)).connect(g);
    this.place(g, pan);
    s.start(t, Math.random() * 1.5);
    s.stop(t + time + 0.03);
    s.onended = () => g.disconnect();
  }

  private tone(f: number, time: number, volume: number, delay = 0, type: OscillatorType = 'triangle', to = f, pan = 0): void {
    const c = this.c!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume * RING, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g);
    this.place(g, pan);
    o.start(t);
    o.stop(t + time + 0.05);
    o.onended = () => g.disconnect();
  }

  private get ready(): boolean {
    return !!this.c && (this.c.state === 'running' || !(this.c instanceof AudioContext));
  }

  /** Не чаще одного удара за GAP. */
  private beat(): boolean {
    if (!this.ready || this.c!.currentTime - this.last < GAP) return false;
    this.last = this.c!.currentTime;
    return true;
  }

  /** Кирка крошит породу. Глубже порода плотнее, и удар ниже. */
  dig(cells: number, pan = 0): void {
    if (!this.beat()) return;
    const k = Math.min(1, cells / 24);
    const deep = 1 - 0.35 * Math.min(1, this.heard.metres / 1350);
    this.knock((520 + Math.random() * 480) * deep, 0.07 + 0.05 * k, 0.16 + 0.26 * k, 0, 1.2, 'bandpass', pan);
    this.knock((2400 + Math.random() * 1400) * deep, 0.035, 0.07 + 0.08 * k, 0.004, 2, 'bandpass', pan);
    // Отколотые крошки сыплются следом.
    if (Math.random() < 0.5) this.knock(3000 + Math.random() * 2500, 0.03, 0.05 * k, 0.07 + Math.random() * 0.12, 5, 'bandpass', pan);
  }

  /** Кирка звякает о валун. */
  stone(pan = 0): void {
    if (!this.beat()) return;
    this.tone(1900 + Math.random() * 500, 0.16, 0.035, 0, 'triangle', undefined, pan);
    this.knock(3600, 0.03, 0.2, 0, 4, 'bandpass', pan);
  }

  /** Бункер полон: два латунных удара. Уголь в топке — печь ещё и выдыхает. */
  full(coal: boolean, pan = 0): void {
    if (!this.ready) return;
    [659, 988].forEach((f, i) => this.tone(f, 0.5, 0.075, i * 0.09, 'triangle', f, pan));
    if (coal) this.knock(360, 0.7, 0.55, 0.05, 0.6, 'lowpass', pan);
  }

  /** Плавка пошла: печь вдохнула, металл потёк с шипением. */
  melt(): void {
    if (!this.ready) return;
    this.knock(240, 1.6, 0.9, 0, 0.6, 'lowpass');
    this.knock(5200, 1.3, 0.07, 0.75, 0.6, 'highpass');
    for (let i = 0; i < 9; i++) this.knock(1500 + Math.random() * 2600, 0.04, 0.14, 0.15 + Math.random() * 1.7, 4, 'bandpass', Math.random() * 1.2 - 0.6);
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
    for (const f of [440, 554, 659]) this.tone(f, 0.9, 0.05, 0, 'triangle', f * 0.97, -0.4);
    let t = 0.7;
    for (let i = 0; i < 13; i++) {
      this.knock(700, 0.16, 0.5 - i * 0.03, t, 0.8, 'bandpass', -0.4 - i * 0.04);
      t += 0.42 - i * 0.022;
    }
  }

  /** Молоток на стройке. */
  hammer(): void {
    if (!this.ready) return;
    this.knock(1300 + Math.random() * 500, 0.05, 0.16, 0, 2);
    this.knock(420, 0.06, 0.12, 0, 2);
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

  /** Клеть встала: рама стукнула о раму. */
  dock(): void {
    if (!this.ready) return;
    this.knock(260, 0.16, 0.6, 0, 1.4, 'bandpass', 0.6);
    this.knock(1700, 0.05, 0.16, 0.03, 3, 'bandpass', 0.6);
  }

  /** Люк лязгнул: удар железа и короткий звон. */
  gate(open: boolean, pan = 0): void {
    if (!this.ready) return;
    this.knock(420, 0.12, 0.7, 0, 1.6, 'bandpass', pan);
    this.knock(1900, 0.05, 0.3, 0.02, 3, 'bandpass', pan);
    this.tone(open ? 246 : 196, 0.35, 0.09, 0.02, 'triangle', undefined, pan);
    this.tone(open ? 587 : 466, 0.25, 0.04, 0.03, 'triangle', undefined, pan);
  }

  /** Фитиль шипит, пока горит. */
  fuse(pan = 0): void {
    if (this.ready) this.knock(5200, 0.85, 0.28, 0, 0.8, 'highpass', pan);
  }

  /** Взрыв в породе: глухой удар, раскат и осыпь. */
  blast(pan = 0): void {
    if (!this.ready) return;
    this.tone(92, 0.55, 0.5, 0, 'sine', 34);
    this.knock(150, 1.3, 1.6, 0, 0.6, 'lowpass');
    this.knock(900, 0.22, 0.9, 0, 0.7, 'bandpass', pan);
    this.knock(2300, 0.9, 0.16, 0.18, 0.8, 'bandpass', pan);
  }

  /** Обвал: треск крепей, удар и камни вразнобой. */
  fall(): void {
    if (!this.ready) return;
    this.creak(0.5);
    this.tone(70, 0.9, 0.4, 0.1, 'sine', 30);
    for (let i = 0; i < 16; i++) this.knock(260 + Math.random() * 900, 0.08 + Math.random() * 0.12, 0.35, 0.1 + Math.random() * 1.3, 1.6, 'bandpass', Math.random() * 1.6 - 0.8);
  }

  /** Кирка сломалась. */
  snap(): void {
    if (!this.ready) return;
    this.knock(1500, 0.09, 0.7, 0, 1.4);
    this.tone(210, 0.3, 0.12, 0.02, 'triangle', 90);
  }

  /** Крепь скрипнула: дерево трётся рывками. */
  private creak(volume: number): void {
    const pan = Math.random() * 1.4 - 0.7;
    let t = 0;
    const base = 260 + Math.random() * 160;
    for (let i = 0; i < 9; i++) {
      this.knock(base * (1 + i * 0.045), 0.035, volume * (0.4 + 0.6 * Math.sin((i / 8) * Math.PI)), t, 9, 'bandpass', pan);
      t += 0.035 + Math.random() * 0.03;
    }
  }

  /** Капля упала в лужу. */
  private drip(): void {
    const pan = Math.random() * 1.6 - 0.8;
    const f = 900 + Math.random() * 700;
    this.tone(f, 0.07, 0.05, 0, 'sine', f * 1.9, pan);
    if (Math.random() < 0.4) this.tone(f * 1.2, 0.06, 0.025, 0.13, 'sine', f * 2.2, pan);
  }

  private cricket(): void {
    const pan = Math.random() * 1.8 - 0.9;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.tone(4300 + Math.random() * 60, 0.045, 0.011, i * 0.075, 'sine', undefined, pan);
  }

  /** Раз в кадр: чем занята шахта и куда смотрит игрок. */
  update(h: Heard): void {
    this.heard = h;
    if (!this.ready || !this.loops) return;
    const t = this.c!.currentTime;
    const mine = 1 - h.town;
    const { flow, rumble, roar, chain, wind } = this.loops;
    flow.forEach(({ gain, filter }, i) => {
      const k = Math.min(1, h.flow[i] ?? 0);
      gain.gain.setTargetAtTime(RUSTLE[i][2] * Math.sqrt(k) * mine, t, 0.08);
      // Толстая струя шумит ниже тонкой.
      filter.frequency.setTargetAtTime(RUSTLE[i][0] * (1.15 - 0.4 * k), t, 0.1);
    });
    rumble.gain.gain.setTargetAtTime(1.6 * Math.min(1, h.rumble), t, 0.09);
    roar.gain.gain.setTargetAtTime(0.4 * Math.min(1, h.roar) * mine, t, 0.15);
    const lift = Math.min(1, Math.abs(h.lift) / 500);
    chain.gain.gain.setTargetAtTime(0.16 * lift, t, 0.1);
    wind.gain.gain.setTargetAtTime((0.045 + 0.02 * Math.sin(t * 0.37) + 0.014 * Math.sin(t * 0.93)) * h.town, t, 0.4);
    wind.filter.frequency.setTargetAtTime(360 + 130 * Math.sin(t * 0.23), t, 0.4);
    this.wet.gain.setTargetAtTime(mine * (0.16 + 0.34 * Math.min(1, h.metres / 1000)), t, 0.3);

    const n = this.next;
    if (lift > 0.05 && t > n.link) {
      n.link = t + 0.05 + 0.09 / (0.3 + lift);
      this.knock(1700 + Math.random() * 1100, 0.03, 0.1 * lift, 0, 6, 'bandpass', 0.6);
    }
    if (t > n.drip) {
      if (n.drip && mine > 0.5) this.drip();
      n.drip = t + 2.5 + Math.random() * 7;
    }
    if (t > n.creak) {
      if (n.creak && mine > 0.5) this.creak(0.12);
      n.creak = t + 14 + Math.random() * 22;
    }
    if (t > n.cricket) {
      if (n.cricket && h.town > 0.5 && h.night > 0.4) this.cricket();
      n.cricket = t + 0.7 + Math.random() * 1.6;
    }
    this.music?.update(h.town, h.metres);
  }
}

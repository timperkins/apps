// All sounds are synthesised, no audio files.

const KEY = 'bounty-hunter-muted';

function readMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export class Sfx {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private humGain?: GainNode;
  private humOsc?: OscillatorNode;
  muted = readMuted();

  /** Browsers only allow sound after a tap or key press. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.45;
    this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    this.humOsc = ctx.createOscillator();
    this.humOsc.type = 'sawtooth';
    this.humOsc.frequency.value = 92;
    this.humOsc.connect(f).connect(this.humGain).connect(this.master);
    this.humOsc.start();
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem(KEY, m ? '1' : '0');
    } catch {
      // no storage: the choice lasts until the page closes
    }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.45, this.ctx.currentTime, 0.02);
    if (m) window.speechSynthesis?.cancel();
  }

  /** Lightsaber hum or engine drone: level 0..1. */
  hum(level: number, pitch = 92) {
    if (!this.ctx || !this.humGain || !this.humOsc) return;
    this.humGain.gain.setTargetAtTime(level * 0.12, this.ctx.currentTime, 0.06);
    this.humOsc.frequency.setTargetAtTime(pitch, this.ctx.currentTime, 0.05);
  }

  /** Reads a line out loud, for players who can't read yet. deep: slow and low, for the scary ones. */
  speak(text: string, deep = false) {
    const s = window.speechSynthesis;
    if (!s || this.muted) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = deep ? 0.68 : 1;
    u.pitch = deep ? 0.1 : 1;
    s.speak(u);
  }

  private env(gain: number, decay: number, at: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const t = ctx.currentTime + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.005 + decay);
    g.connect(this.master!);
    return { g, t, end: t + decay + 0.05 };
  }
  private tone(type: OscillatorType, f0: number, f1: number, gain: number, decay: number, at = 0) {
    if (!this.ctx) return;
    const { g, t, end } = this.env(gain, decay, at);
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + decay);
    o.connect(g);
    o.start(t);
    o.stop(end);
  }
  private hiss(freq: number, q: number, gain: number, decay: number, type: BiquadFilterType = 'bandpass', at = 0) {
    if (!this.ctx || !this.noise) return;
    const { g, t, end } = this.env(gain, decay, at);
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    s.connect(f).connect(g);
    s.start(t, Math.random() * 0.5);
    s.stop(end);
  }

  hit() { this.hiss(1300, 1.4, 0.6, 0.12); this.tone('square', 190, 80, 0.2, 0.12); }
  hurt() { this.tone('sawtooth', 220, 70, 0.35, 0.28); }
  boom(big = false) {
    this.hiss(big ? 260 : 480, 0.6, big ? 1.4 : 0.8, big ? 1.4 : 0.45, 'lowpass');
    this.tone('sine', big ? 90 : 130, 28, 0.6, big ? 1.1 : 0.35);
  }
  /** Your own guns: 0 blaster to 3 star cannon. */
  gun(kind: number) {
    if (kind === 3) {
      this.tone('sawtooth', 420, 60, 0.2, 0.3);
      this.hiss(500, 0.7, 0.5, 0.22, 'lowpass');
    } else this.tone(kind === 2 ? 'sawtooth' : 'square', [980, 1250, 1500][kind], [180, 260, 420][kind], kind === 2 ? 0.055 : 0.085, 0.12);
    this.hiss(2400, 0.8, 0.12, 0.05);
  }
  laser() { this.tone('square', 560, 170, 0.07, 0.16); }
  coin(i = 0) { this.tone('triangle', 1320 + i * 60, 1320 + i * 60, 0.16, 0.07); this.tone('triangle', 1760 + i * 60, 1760 + i * 60, 0.16, 0.16, 0.05); }
  /** A sparkle that climbs, for the special gem. */
  gem() { [784, 988, 1175, 1568, 1976, 2349, 3136].forEach((f, i) => { this.tone('triangle', f, f, 0.2, 0.5, i * 0.07); this.tone('sine', f * 2, f * 2, 0.06, 0.6, i * 0.07 + 0.03); }); }
  roar() { this.tone('sawtooth', 130, 48, 0.45, 0.9); this.tone('sawtooth', 87, 40, 0.35, 1.1); this.hiss(320, 0.7, 0.9, 0.9, 'lowpass'); }
  slug() { this.tone('sawtooth', 70, 96, 0.35, 0.35); this.tone('sawtooth', 96, 58, 0.35, 0.5, 0.3); this.hiss(200, 1, 0.5, 0.7, 'lowpass'); }
  dodge() { this.hiss(1500, 0.7, 0.4, 0.2, 'highpass'); }
  warn() { this.tone('square', 700, 700, 0.09, 0.07); }
  slam() { this.tone('sine', 110, 30, 0.7, 0.5); this.hiss(300, 0.8, 0.9, 0.4, 'lowpass'); }
  pickup() { this.tone('triangle', 660, 660, 0.25, 0.12); this.tone('triangle', 990, 990, 0.25, 0.2, 0.08); }
  good() { [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.24, 0.22, i * 0.07)); }

  // ---------- creepy sounds ----------

  /** Which side the next creepy sound comes from, -1 to 1. Best with headphones. */
  private ear = 0;
  private from(ear: number, play: () => void) {
    this.ear = ear;
    play();
    this.ear = 0;
  }
  /** Plays through the big empty echo, with a slow start if you want one. */
  private far(gain: number, rise: number, len: number, at = 0) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const t = ctx.currentTime + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, this.ear));
    g.connect(p).connect(this.room());
    return { g, t, end: t + len + 0.05 };
  }
  /** A voice: a buzz bent through two mouth-like filters. freqs: pitch over time. */
  private voice(freqs: number[], mouth: [number, number], gain: number, rise: number, len: number, at = 0, rough = 0) {
    if (!this.ctx) return;
    const { g, t, end } = this.far(gain, rise, len, at);
    for (const k of [1, 1.018]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      freqs.forEach((f, i) => (i ? o.frequency.linearRampToValueAtTime(f * k, t + (len * i) / (freqs.length - 1)) : o.frequency.setValueAtTime(f * k, t)));
      if (rough) {
        const l = this.ctx.createOscillator();
        const lg = this.ctx.createGain();
        l.frequency.value = 27 + k * 8;
        lg.gain.value = freqs[0] * rough;
        l.connect(lg).connect(o.frequency);
        l.start(t);
        l.stop(end);
      }
      for (const m of mouth) {
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = m;
        f.Q.value = 4;
        o.connect(f).connect(g);
      }
      o.start(t);
      o.stop(end);
    }
  }
  private breath(from: number, to: number, q: number, gain: number, rise: number, len: number, at = 0, type: BiquadFilterType = 'bandpass') {
    if (!this.ctx || !this.noise) return;
    const { g, t, end } = this.far(gain, rise, len, at);
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    s.connect(f).connect(g);
    s.start(t, Math.random() * 2);
    s.stop(end);
  }
  thunder(near = false) {
    const at = near ? 0 : 0.5 + Math.random() * 0.8;
    if (near) this.breath(2400, 500, 0.5, 0.7, 0.01, 0.5);
    this.breath(near ? 420 : 240, 50, 0.5, near ? 2 : 1.2, 0.05, 3.2, at, 'lowpass');
    this.breath(160, 45, 0.5, near ? 1.5 : 1, 0.5, 4, at + 0.5, 'lowpass');
  }
  /** Words you can't quite make out. */
  whisper() {
    this.from(Math.random() < 0.5 ? -0.95 : 0.95, () => this.words());
  }
  private words() {
    for (let i = 0, at = 0; i < 6; i++) {
      const len = 0.12 + Math.random() * 0.22;
      const f = 1500 + Math.random() * 2600;
      this.breath(f, f * (0.6 + Math.random() * 0.7), 5, 1.3, len * 0.4, len, at);
      at += len * (0.8 + Math.random() * 0.5);
    }
  }
  howl() { this.voice([190, 330, 380, 360, 300, 170], [520, 900], 0.55, 0.6, 2.9); }
  growl() { this.voice([62, 74, 58, 48], [260, 620], 0.9, 0.25, 1.5, 0, 0.5); this.breath(500, 200, 1.5, 0.4, 0.3, 1.3); }
  /** A door that should have been shut. */
  creak() { for (let i = 0; i < 3; i++) this.voice([300 + i * 50, 420 + i * 40, 350], [1100, 2100], 0.5, 0.1, 0.55, i * 0.42, 0.35); }
  shriek() { this.voice([520, 980, 1240, 700], [1500, 2900], 1.2, 0.03, 0.65, 0, 0.16); this.breath(3600, 1700, 2, 0.8, 0.02, 0.5); }
  /** A boss. */
  scream() { this.voice([110, 210, 180, 60], [480, 1250], 2.2, 0.05, 1.9, 0, 0.42); this.voice([440, 830, 700, 240], [1400, 2600], 0.9, 0.06, 1.6, 0, 0.3); this.breath(1400, 260, 0.8, 0.9, 0.04, 1.7); }
  /** One heavy foot in the dark. */
  step() { this.tone('sine', 72, 26, 0.9, 0.6); this.breath(220, 60, 0.7, 1, 0.01, 0.8, 0, 'lowpass'); }
  /** A child humming the music box song, somewhere out there. */
  sing() {
    this.from(Math.random() * 1.6 - 0.8, () => {
      for (const [at, m] of Object.entries(LULLABY).slice(0, 9)) {
        const f = 440 * 2 ** ((m - 69) / 12);
        this.voice([f * 0.96, f, f * 1.006, f * 0.985], [f, 1150], 0.2, 0.18, 0.95, Number(at) * 0.42);
      }
    });
  }
  giggle(ear = 0) {
    this.from(ear, () => {
      for (let i = 0; i < 7; i++) this.voice([690 - i * 28, 760 - i * 34, 560 - i * 24], [900, 2300], 1.25 - i * 0.1, 0.02, 0.17, i * 0.135 + (i > 3 ? 0.12 : 0));
    });
  }
  /** Feet that aren't yours. */
  behind(ear: number, loud: number) {
    this.from(ear, () => {
      this.breath(900, 260, 1, 3.4 * loud, 0.008, 0.16);
      this.breath(190, 70, 0.8, 3.6 * loud, 0.006, 0.26, 0, 'lowpass');
    });
  }
  /** In, and out. Right by your ear. */
  breathing() {
    this.from(Math.random() < 0.5 ? -1 : 1, () => {
      this.breath(700, 1500, 2.2, 0.85, 0.55, 0.75);
      this.breath(1100, 380, 2, 1.1, 0.25, 1.1, 0.85);
    });
  }
  /** The lamp buzzes and goes. */
  flick() {
    for (let i = 0; i < 5; i++) {
      this.tone('square', 118, 120, 0.07, 0.04, i * 0.1);
      this.hiss(5200, 3, 0.16, 0.03, 'bandpass', i * 0.1 + 0.02);
    }
  }
  /** The ghost: two voices that slide past each other. */
  moan() {
    this.voice([92, 128, 117, 150, 84], [330, 760], 1.3, 0.7, 3.6, 0, 0.1);
    this.from(0.7, () => this.voice([392, 370, 440, 415, 311], [620, 1180], 0.3, 1, 3.6, 0.15));
    this.from(-0.7, () => this.voice([415, 440, 392, 349, 330], [700, 1300], 0.26, 1.2, 3.6));
  }
  /** Bones cracking into new places, while the voice changes from one throat to another. */
  shift() {
    this.voice([70, 340, 95, 520, 130, 760, 60], [420, 1350], 1.5, 0.08, 1.45, 0, 0.5);
    this.voice([880, 420, 990, 300, 640], [1000, 2500], 0.45, 0.3, 1.35, 0.05, 0.25);
    this.breath(260, 3800, 1.4, 0.9, 1.1, 1.3);
    for (let i = 0; i < 12; i++) {
      this.from(Math.random() * 1.6 - 0.8, () => this.breath(1400 + Math.random() * 1800, 500, 3.5, 2, 0.002, 0.05 + Math.random() * 0.04, 0.08 + i * 0.095 + Math.random() * 0.05));
    }
  }
  /** The one that makes you jump. */
  pounce(k = 1) {
    for (const f of [932, 988, 1397, 1480]) this.voice([f, f * 1.35, f * 1.22, f * 0.8], [f * 1.2, 3100], 0.75 * k, 0.012, 1.15, 0, 0.12);
    this.voice([150, 290, 210, 70], [620, 1500], 2.4 * k, 0.015, 1.3, 0, 0.5);
    this.breath(3400, 700, 0.7, 1.1 * k, 0.01, 0.9);
    this.breath(140, 40, 0.6, 2 * k, 0.01, 1.4, 0, 'lowpass');
  }
  heart() { this.tone('sine', 62, 38, 0.75, 0.16); this.tone('sine', 54, 34, 0.55, 0.2, 0.2); }
  /** High strings that don't agree with each other. */
  sting(hard = false) { if (hard) { this.pounce(0.45); return; } for (const f of [740, 784, 1109, 1175]) this.voice([f, f * 1.004, f * 0.99], [f, f * 2], 0.1, 0.5, 2.3); }

  fanfare() {
    [392, 523, 659, 784, 1047].forEach((f, i) => {
      this.tone('square', f, f, 0.12, 0.35, i * 0.13);
      this.tone('triangle', f / 2, f / 2, 0.2, 0.4, i * 0.13);
    });
  }
  lose() { [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.25, 0.4, i * 0.2)); }

  // ---------- music ----------

  private tune: Tune = 'off';
  private beat = 0;
  private at = 0;
  private timer = 0;
  private band?: GainNode;
  private hall?: GainNode;
  private hot = false;
  private wind?: GainNode;

  /** Drums join in while someone is after you. */
  heat(on: boolean) {
    this.hot = on;
  }
  /** An empty hall with a long echo, made from fading noise. */
  private room(): GainNode {
    if (this.hall) return this.hall;
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * 2.6);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let low = 0;
      for (let i = 0; i < n; i++) {
        // the echo gets duller as it fades
        const k = i / n;
        low += (Math.random() * 2 - 1 - low) * (0.75 - k * 0.6);
        d[i] = low * (1 - k) ** 2.6;
      }
    }
    const echo = ctx.createConvolver();
    echo.buffer = b;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    const dry = ctx.createGain();
    dry.gain.value = 0.6;
    this.hall = ctx.createGain();
    this.hall.connect(dry).connect(this.master!);
    this.hall.connect(echo).connect(wet).connect(this.master!);
    return this.hall;
  }
  /** Wind that moans up and down, under everything. */
  private blow() {
    const ctx = this.ctx!;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    for (const [hz, q, slow, vol] of [[260, 3, 0.07, 0.5], [620, 9, 0.11, 0.32]] as const) {
      const s = ctx.createBufferSource();
      s.buffer = this.noise!;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hz;
      f.Q.value = q;
      const l = ctx.createOscillator();
      const lg = ctx.createGain();
      l.frequency.value = slow;
      lg.gain.value = hz * 0.4;
      l.connect(lg).connect(f.frequency);
      const g = ctx.createGain();
      g.gain.value = vol;
      s.connect(f).connect(g).connect(this.wind);
      s.start();
      l.start();
    }
    this.wind.connect(this.master!);
  }

  /** Camp: a broken music box. Hunt: a heartbeat in the dark. Boss: war drums and a low growling string. */
  music(tune: Tune) {
    if (tune === this.tune) return;
    this.tune = tune;
    this.beat = 0;
    this.at = 0;
    if (!this.timer) this.timer = window.setInterval(() => this.playAhead(), 90);
  }
  private playAhead() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.wind) this.blow();
    this.wind!.gain.setTargetAtTime(this.tune === 'hunt' ? 0.55 : this.tune === 'off' ? 0.3 : 0.25, ctx.currentTime, 0.8);
    if (this.tune === 'off' || this.muted) {
      this.at = 0;
      return;
    }
    const step = STEP[this.tune];
    if (this.at < ctx.currentTime) this.at = ctx.currentTime + 0.05;
    while (this.at < ctx.currentTime + 0.25) {
      this.bar(this.beat++, this.at, step);
      this.at += step;
    }
  }
  private out(): GainNode {
    if (!this.band) {
      this.band = this.ctx!.createGain();
      this.band.gain.value = 0.62;
      this.band.connect(this.room());
    }
    return this.band;
  }
  /** A music box comb: a clear note with a glassy ring on top, never quite in tune. */
  private chime(midi: number, vol: number, len: number, t: number) {
    const ctx = this.ctx!;
    const f = 440 * 2 ** ((midi - 69) / 12) * (1 + Math.sin(midi * 7.3 + this.beat) * 0.006);
    for (const [k, v, l] of [[1, 1, 1], [2.01, 0.35, 0.6], [5.42, 0.16, 0.22]]) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len * l);
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(f * k, t);
      // the spring is winding down
      o.frequency.linearRampToValueAtTime(f * k * 0.991, t + len);
      o.connect(g).connect(this.out());
      o.start(t);
      o.stop(t + len);
    }
  }
  /** Long notes that swell and fade. cut: how bright. */
  private strings(midis: number[], vol: number, len: number, t: number, cut: number, shiver = 0) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + len * 0.45);
    g.gain.linearRampToValueAtTime(0, t + len);
    const l = ctx.createBiquadFilter();
    l.type = 'lowpass';
    l.frequency.setValueAtTime(cut * 0.5, t);
    l.frequency.linearRampToValueAtTime(cut, t + len * 0.5);
    l.frequency.linearRampToValueAtTime(cut * 0.4, t + len);
    l.connect(g);
    if (shiver) {
      const a = ctx.createOscillator();
      const ag = ctx.createGain();
      const shake = ctx.createGain();
      a.frequency.value = shiver;
      ag.gain.value = 0.45;
      shake.gain.value = 0.55;
      a.connect(ag).connect(shake.gain);
      g.connect(shake).connect(this.out());
      a.start(t);
      a.stop(t + len);
    } else g.connect(this.out());
    for (const m of midis) for (const d of [-0.09, 0.08]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 440 * 2 ** ((m + d - 69) / 12);
      o.connect(l);
      o.start(t);
      o.stop(t + len);
    }
  }
  /** A short hard bow stroke. */
  private stab(midi: number, vol: number, len: number, t: number, cut: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const l = ctx.createBiquadFilter();
    l.type = 'lowpass';
    l.Q.value = 4;
    l.frequency.setValueAtTime(cut, t);
    l.frequency.exponentialRampToValueAtTime(180, t + len);
    l.connect(g).connect(this.out());
    for (const d of [-0.07, 0.07]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 440 * 2 ** ((midi + d - 69) / 12);
      o.connect(l);
      o.start(t);
      o.stop(t + len);
    }
  }
  private drum(vol: number, f: number, t: number, len = 0.3) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.45, t + len * 0.6);
    o.connect(g).connect(this.out());
    o.start(t);
    o.stop(t + len);
  }
  /** Something dry scratching: bones, or fingernails. */
  private scratch(vol: number, hz: number, t: number, len = 0.05) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise!;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 7;
    f.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.out());
    s.start(t, Math.random() * 2, len + 0.02);
  }
  private bar(n: number, t: number, step: number) {
    if (this.tune === 'camp') {
      // a slow waltz on a music box, with a few notes that are wrong on purpose
      const m = LULLABY[n % 96];
      // now and then a tooth of the comb is missing
      if (m && (n * 7) % 31 !== 3) this.chime(m, 0.26, 2.2, t);
      if (n % 6 === 0) this.chime([57, 57, 53, 52, 57, 56, 53, 52][Math.floor(n / 12) % 8], 0.15, 2.4, t);
      if (n % 24 === 0) this.strings([[33, 40], [29, 41], [32, 38], [33, 39]][Math.floor(n / 24) % 4], 0.07, step * 30, t, 420);
      return;
    }
    const i = n % 16;
    const line = Math.floor(n / 32) % 8;
    if (this.tune === 'hunt') {
      const root = [33, 33, 34, 33, 33, 29, 32, 33][line];
      if (i === 0 || i === 2 || (this.hot && (i === 8 || i === 10))) this.drum(i % 8 ? 0.6 : 0.95, 58, t, 0.4);
      if (n % 32 === 0) this.strings([root, root + 6, root + 13], 0.1, step * 38, t, 420);
      // swells up out of nothing, and stops dead
      if (n % 128 === 84) this.strings([57, 58, 63, 64, 69], 0.055, step * 22, t, 1900, 9);
      // far too high, and a half step apart
      if (n % 128 === 32) this.strings([81, 82, 87, 88], 0.02, step * 44, t, 2600, 6.5);
      // the music box from camp followed you here, slower and out of tune
      const bell = n % 2 || this.hot ? 0 : LULLABY[(n >> 1) % 96];
      if (bell) this.chime(bell - 5 + Math.sin(n * 0.37) * 0.45, 0.15, 3, t);
      if ((n * 13) % 29 === 5) for (let k = 0; k < 5; k++) this.scratch(0.16, 1900 + k * 260, t + k * 0.045);
      if (this.hot) {
        if ([0, 3, 6, 11, 14].includes(i)) this.drum(0.5, 96, t, 0.24);
        if (i % 2 === 0) this.stab(root + 12 + [0, 0, 1, 0, 0, 6, 1, 0][i >> 1], 0.13, step * 1.6, t, 800);
        if (i % 4 === 2) this.scratch(0.28, 3100, t, 0.07);
      }
      return;
    }
    // boss: two notes a half step apart, getting closer and closer together
    const root = [28, 28, 29, 28, 31, 30, 29, 28][line];
    if ([0, 3, 6, 8, 11, 14].includes(i)) this.drum(i % 8 ? 0.7 : 1.1, i % 8 ? 88 : 62, t, 0.42);
    if (i % 2) this.drum(0.2, 170, t, 0.09);
    if (i === 4 || i === 12) this.scratch(0.7, 1500, t, 0.16);
    this.stab(root + 12 + [0, 0, 1, 0, 0, 1, 0, 6, 0, 0, 1, 0, 7, 6, 1, 0][i], i % 4 ? 0.16 : 0.24, step * 1.5, t, i % 4 ? 900 : 1700);
    if (n % 32 === 0) this.strings([root + 24, root + 31, root + 36], 0.07, step * 34, t, 900, 0);
    if (n % 64 === 48) this.strings([79, 80, 85, 86], 0.022, step * 17, t, 5200, 13);
    // screeching bows at the end of a line
    if (n % 64 > 55 && i % 2 === 0) this.stab(88 + (i % 4 ? 1 : 0), 0.06, 0.16, t, 6000);
    if (line > 3 && n % 32 < 8 && n % 2 === 0) this.chime([88, 87, 82, 81][(n % 8) >> 1], 0.14, 1.2, t);
  }
}

type Tune = 'off' | 'camp' | 'hunt' | 'boss';
const STEP = { camp: 0.3, hunt: 0.19, boss: 0.135 };
const LULLABY: Record<number, number> = {
  0: 76, 2: 81, 4: 80, 6: 81, 10: 76, 12: 77, 14: 76, 16: 75, 18: 76,
  24: 72, 26: 77, 28: 76, 30: 77, 34: 72, 36: 71, 38: 72, 40: 68, 42: 71,
  48: 76, 50: 81, 52: 83, 54: 84, 58: 83, 60: 81, 62: 78, 64: 77, 66: 76,
  72: 75, 73: 76, 74: 75, 76: 72, 78: 71, 82: 65, 84: 64, 90: 82,
};

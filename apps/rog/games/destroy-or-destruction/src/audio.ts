// All sounds are synthesised, no audio files.

const KEY = 'destroy-or-destruction-muted';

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
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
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

  /** Reads a line out loud, for players who can't read yet. */
  speak(text: string) {
    const s = window.speechSynthesis;
    if (!s || this.muted) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 1.02;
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

  swing(saber: boolean) {
    if (saber) {
      this.tone('sawtooth', 150, 320, 0.16, 0.12);
      this.tone('sawtooth', 320, 110, 0.14, 0.2, 0.08);
    }
    this.hiss(saber ? 900 : 1600, 1.2, 0.3, 0.16);
  }
  ignite() { this.tone('sawtooth', 60, 260, 0.3, 0.5); this.hiss(2200, 0.8, 0.5, 0.4); }
  block() { this.hiss(3200, 4, 0.6, 0.12); this.tone('square', 520, 260, 0.14, 0.12); }
  perfect() {
    this.hiss(5200, 2, 0.6, 0.25);
    [880, 1320, 1760].forEach((f, i) => this.tone('triangle', f, f, 0.24, 0.3, i * 0.035));
  }
  hit() { this.hiss(1300, 1.4, 0.6, 0.12); this.tone('square', 190, 80, 0.2, 0.12); }
  hurt() { this.tone('sawtooth', 220, 70, 0.35, 0.28); }
  boom(big = false) {
    this.hiss(big ? 260 : 480, 0.6, big ? 1.4 : 0.8, big ? 1.4 : 0.45, 'lowpass');
    this.tone('sine', big ? 90 : 130, 28, 0.6, big ? 1.1 : 0.35);
  }
  laser(enemy = false) { this.tone('square', enemy ? 620 : 1250, enemy ? 180 : 240, 0.1, 0.15); }
  dodge() { this.hiss(1500, 0.7, 0.4, 0.2, 'highpass'); }
  warn() { this.tone('square', 700, 700, 0.09, 0.07); }
  slam() { this.tone('sine', 110, 30, 0.7, 0.5); this.hiss(300, 0.8, 0.9, 0.4, 'lowpass'); }
  step() { this.hiss(420, 1.6, 0.13, 0.07); this.tone('sine', 95, 60, 0.07, 0.06); }
  hop() { this.hiss(900, 0.8, 0.22, 0.14); this.tone('sine', 170, 330, 0.14, 0.14); }
  /** The deep whoosh of the Force. */
  force() { this.tone('sine', 52, 170, 0.6, 0.45); this.hiss(330, 0.7, 1, 0.6, 'lowpass'); this.hiss(1500, 0.5, 0.3, 0.35); }
  /** Metal brakes biting on a rail. */
  brake() { this.hiss(2600, 7, 0.55, 0.28); this.tone('sawtooth', 760, 420, 0.1, 0.24); }
  /** Hot metal being cut. */
  sizzle() { this.hiss(4200, 1.2, 0.5, 0.35); this.tone('sawtooth', 240, 120, 0.16, 0.25); }
  crystal() { [1047, 1319, 1568, 2093].forEach((f, i) => this.tone('sine', f, f, 0.2, 0.8, i * 0.09)); }
  door() { this.hiss(700, 0.8, 0.5, 0.5); this.tone('sine', 120, 210, 0.2, 0.4); }
  /** The long rising howl of a jump to light speed. */
  jump() { this.tone('sawtooth', 45, 420, 0.22, 1.3); this.hiss(500, 0.6, 0.7, 1.4); this.hiss(2600, 0.6, 0.25, 1.2); }
  /** Brass and drums for the opening. */
  theme() {
    const beat = 0.42;
    const line: [number, number, number][] = [[196, 0, 1], [294, 1, 1.5], [349, 2.5, 0.5], [330, 3, 0.5], [262, 3.5, 0.5], [392, 4, 2], [349, 6, 0.6], [330, 6.7, 0.6], [294, 7.4, 0.6], [440, 8, 3], [392, 11, 0.5], [349, 11.5, 0.5], [294, 12, 3.4]];
    for (const [f, at, len] of line) for (const [type, m, v] of [['sawtooth', 1, 0.11], ['sawtooth', 1.005, 0.08], ['triangle', 0.5, 0.2], ['triangle', 1.5, 0.05]] as const) this.tone(type, f * m, f * m, v, len * beat * 1.5, at * beat);
    for (let i = 0; i < 8; i++) {
      this.tone('sine', 82, 48, 0.4, 0.4, i * beat * 2);
      this.hiss(220, 0.8, 0.3, 0.25, 'lowpass', i * beat * 2);
    }
  }
  pickup() { this.tone('triangle', 660, 660, 0.25, 0.12); this.tone('triangle', 990, 990, 0.25, 0.2, 0.08); }
  good() { [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.24, 0.22, i * 0.07)); }
  fanfare() {
    [392, 523, 659, 784, 1047].forEach((f, i) => {
      this.tone('square', f, f, 0.12, 0.35, i * 0.13);
      this.tone('triangle', f / 2, f / 2, 0.2, 0.4, i * 0.13);
    });
  }
  lose() { [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.25, 0.4, i * 0.2)); }
}

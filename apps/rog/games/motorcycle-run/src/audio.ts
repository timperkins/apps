// All sounds are made in code, no audio files.
const KEY = 'motorcycle-run-muted';

export class Sfx {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private motor?: { a: OscillatorNode; b: OscillatorNode; low: BiquadFilterNode; gain: GainNode };
  private rumble?: GainNode;
  muted = read();

  /** Browsers only allow sound after a tap or key press. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // engine: two low buzzes, a little out of tune, through a filter that opens with the throttle
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 300;
    low.Q.value = 2.5;
    const shape = ctx.createWaveShaper();
    shape.curve = new Float32Array(257).map((_, i) => Math.tanh(((i - 128) / 128) * 3.2));
    const osc = (type: OscillatorType) => { const o = ctx.createOscillator(); o.type = type; o.connect(shape); o.start(); return o; };
    shape.connect(low).connect(gain).connect(this.master);
    this.motor = { a: osc('sawtooth'), b: osc('square'), low, gain };
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 130;
    this.rumble = ctx.createGain();
    this.rumble.gain.value = 0;
    src.connect(f).connect(this.rumble).connect(this.master);
    src.start();
  }
  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* lasts until the page closes */ }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
    if (m) window.speechSynthesis?.cancel();
  }
  /** speed 0 to 1, gas on or off, level 0 to be silent */
  engine(speed: number, gas: boolean, level: number) {
    if (!this.ctx || !this.motor) return;
    const t = this.ctx.currentTime;
    // three gears, so the sound climbs and drops like a real one
    const gear = Math.min(2, Math.floor(speed * 3));
    const rev = Math.min(1.25, speed * 3 - gear);
    const f = 42 + rev * 62 + gear * 14 + (gas ? 10 : 0);
    this.motor.a.frequency.setTargetAtTime(f, t, 0.07);
    this.motor.b.frequency.setTargetAtTime(f * 0.503, t, 0.07);
    this.motor.low.frequency.setTargetAtTime((gas ? 620 : 260) + rev * 700, t, 0.08);
    this.motor.gain.gain.setTargetAtTime(level * (gas ? 0.17 : 0.09), t, 0.06);
  }
  /** The boulder: louder the closer it is. */
  roll(level: number) { if (this.ctx && this.rumble) this.rumble.gain.setTargetAtTime(level * 1.5, this.ctx.currentTime, 0.1); }

  /** Reads a line out loud, for players who can't read yet. */
  speak(text: string) {
    const s = window.speechSynthesis;
    if (!s || this.muted) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    s.speak(u);
  }
  private env(gain: number, decay: number, at: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const t = ctx.currentTime + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.006 + decay);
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
  jump() { this.hiss(900, 0.8, 0.3, 0.18); this.tone('sine', 180, 420, 0.18, 0.18); }
  land(hard: number) { this.tone('sine', 120, 42, Math.min(0.7, hard * 0.04), 0.18); this.hiss(500, 0.7, Math.min(0.6, hard * 0.035), 0.16, 'lowpass'); }
  coin(n: number) { const f = 880 * 2 ** (Math.min(n, 12) / 12); this.tone('triangle', f, f, 0.2, 0.1); this.tone('triangle', f * 1.5, f * 1.5, 0.2, 0.22, 0.05); }
  boost() { this.hiss(700, 0.7, 0.7, 0.8); this.tone('sawtooth', 120, 620, 0.16, 0.5); }
  spring() { this.tone('sine', 160, 700, 0.4, 0.35); this.tone('triangle', 320, 900, 0.15, 0.3, 0.04); }
  tube() { this.hiss(1500, 2.5, 0.4, 0.7); this.tone('sine', 300, 150, 0.2, 0.5); }
  check() { [523, 784].forEach((f, i) => this.tone('triangle', f, f, 0.26, 0.25, i * 0.1)); }
  flip(n: number) { [659, 784, 988, 1319].slice(0, 2 + n).forEach((f, i) => this.tone('square', f, f, 0.09, 0.18, i * 0.06)); }
  crash() { this.hiss(1100, 0.6, 1, 0.45); this.tone('square', 170, 45, 0.3, 0.35); this.hiss(3400, 5, 0.4, 0.5, 'bandpass', 0.06); }
  splash() { this.hiss(900, 0.5, 1, 0.9, 'lowpass'); this.hiss(2600, 0.7, 0.4, 0.7); }
  chomp() { this.tone('square', 260, 60, 0.35, 0.12); this.hiss(2200, 2, 0.8, 0.08); this.tone('sine', 90, 40, 0.6, 0.3, 0.1); }
  boom() { this.hiss(240, 0.6, 2, 1.6, 'lowpass'); this.hiss(1200, 0.5, 0.9, 0.5); this.tone('sine', 110, 26, 0.9, 1.1); }
  thunder() { this.hiss(140, 0.7, 1, 2.6, 'lowpass', 0.4); }
  tick() { this.tone('square', 1100, 1100, 0.07, 0.05); }
  click() { this.tone('triangle', 520, 700, 0.16, 0.07); }
  win() { [523, 659, 784, 1047].forEach((f, i) => { this.tone('square', f, f, 0.1, 0.3, i * 0.12); this.tone('triangle', f / 2, f / 2, 0.24, 0.4, i * 0.12); }); }
  star(i: number) { const f = [784, 988, 1175][i]; this.tone('triangle', f, f, 0.3, 0.4); this.hiss(5000, 2, 0.12, 0.2); }
}
function read() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }

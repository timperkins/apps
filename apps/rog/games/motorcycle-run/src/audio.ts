// All sounds are made in code, no audio files.
const KEY = 'motorcycle-run-muted';

export class Sfx {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private motor?: { a: OscillatorNode; b: OscillatorNode; low: BiquadFilterNode; gain: GainNode };
  private rumble?: GainNode;
  private band?: GainNode;
  private wet?: BiquadFilterNode;
  private beat = 0;
  private nextBeat = 0;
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
    this.band = ctx.createGain();
    this.band.gain.value = 0;
    this.wet = ctx.createBiquadFilter();
    this.wet.type = 'lowpass';
    this.wet.frequency.value = 18000;
    this.band.connect(this.wet).connect(this.master);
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

  /** Rock music, one sixteenth note at a time. Call it every frame; level 0 stops it. */
  music(level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.band || ctx.state !== 'running') return;
    this.band.gain.setTargetAtTime(level, ctx.currentTime, 0.15);
    if (level <= 0) { this.beat = this.nextBeat = 0; return; }
    if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.05;
    while (this.nextBeat < ctx.currentTime + 0.15) {
      this.note(this.beat++, this.nextBeat);
      this.nextBeat += 60 / 152 / 4;
    }
  }
  private note(n: number, t: number) {
    const i = n % 16;
    const bar = Math.floor(n / 16);
    const root = [40, 40, 43, 45, 40, 40, 48, 47][bar % 8];
    const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
    const play = (type: OscillatorType, f: number, gain: number, len: number, cut: number, to = f) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      const low = this.ctx!.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = cut;
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(low).connect(g).connect(this.band!);
      o.start(t);
      o.stop(t + len + 0.02);
    };
    const hit = (freq: number, gain: number, len: number, type: BiquadFilterType) => {
      const b = this.ctx!.createBufferSource();
      b.buffer = this.noise!;
      const f = this.ctx!.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      b.connect(f).connect(g).connect(this.band!);
      b.start(t, Math.random() * 0.5);
      b.stop(t + len + 0.02);
    };
    // drums
    if (i === 0 || i === 6 || i === 8 || (i === 11 && bar % 2)) play('sine', 150, 0.9, 0.16, 900, 42);
    if (i === 4 || i === 12 || (bar % 8 === 7 && i > 12)) { hit(1700, 0.5, 0.14, 'bandpass'); play('triangle', 210, 0.3, 0.09, 1500, 120); }
    if (i % 2 === 0) hit(7500, i % 4 === 2 ? 0.16 : 0.09, 0.05, 'highpass');
    if (n % 128 === 0) hit(5200, 0.3, 0.9, 'highpass');
    // bass, and guitar chords that chug
    if (i % 2 === 0) play('sawtooth', hz(root - 12), 0.34, 0.15, 420);
    if ([0, 3, 6, 8, 10, 11, 14].includes(i)) for (const k of [0, 7, 12]) play('sawtooth', hz(root + k) * (1 + k * 0.0004), 0.085, i === 0 || i === 8 ? 0.26 : 0.1, 1900);
    // the tune comes in after a while
    if (bar % 16 >= 4) {
      const tune = [[12, 0, 15, 0, 17, 0, 15, 12, 0, 0, 10, 0, 12, 0, 0, 0], [12, 0, 15, 0, 17, 0, 19, 22, 0, 0, 19, 0, 17, 0, 15, 0]][bar % 2][i];
      if (tune) play('square', hz(52 + tune), 0.09, 0.2, 2600);
    }
  }
  /** Under water the music sounds far away. */
  under(on: boolean) { if (this.ctx && this.wet) this.wet.frequency.setTargetAtTime(on ? 420 : 18000, this.ctx.currentTime, 0.12); }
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
  bounce() { this.tone('sine', 220, 620, 0.35, 0.22); this.tone('triangle', 440, 1100, 0.12, 0.18, 0.02); }
  slam(level: number) { this.hiss(180, 0.7, 1.4 * level, 0.5, 'lowpass'); this.tone('sine', 90, 30, 0.8 * level, 0.45); this.hiss(2600, 4, 0.3 * level, 0.25); }
  motor2() { this.tone('sawtooth', 70, 150, 0.14, 1.3); this.tone('square', 105, 220, 0.06, 1.3); }
  zip() { this.hiss(3200, 5, 0.5, 2, 'bandpass'); this.tone('sawtooth', 300, 900, 0.07, 1.6); }
  smash() { this.hiss(700, 0.8, 1, 0.22); this.hiss(2300, 2, 0.5, 0.12, 'bandpass', 0.03); this.tone('triangle', 240, 90, 0.3, 0.12); }
  ring(n: number) { const f = 988 * 2 ** (n / 6); this.tone('sine', f, f, 0.25, 0.3); this.tone('sine', f * 1.5, f * 1.5, 0.18, 0.4, 0.05); }
  close() { this.hiss(3000, 3, 0.5, 0.25); this.tone('sine', 900, 300, 0.15, 0.25); }
  load() { this.tone('sawtooth', 70, 420, 0.22, 0.7); this.hiss(4200, 2, 0.35, 0.7); }
  crumble() { for (let i = 0; i < 6; i++) this.hiss(500 + Math.random() * 500, 2, 0.5, 0.1, 'bandpass', 0.3 + i * 0.17); }
  chomp() { this.tone('square', 260, 60, 0.35, 0.12); this.hiss(2200, 2, 0.8, 0.08); this.tone('sine', 90, 40, 0.6, 0.3, 0.1); }
  boom() { this.hiss(240, 0.6, 2, 1.6, 'lowpass'); this.hiss(1200, 0.5, 0.9, 0.5); this.tone('sine', 110, 26, 0.9, 1.1); }
  thunder() { this.hiss(140, 0.7, 1, 2.6, 'lowpass', 0.4); }
  tick() { this.tone('square', 1100, 1100, 0.07, 0.05); }
  click() { this.tone('triangle', 520, 700, 0.16, 0.07); }
  win() { [523, 659, 784, 1047].forEach((f, i) => { this.tone('square', f, f, 0.1, 0.3, i * 0.12); this.tone('triangle', f / 2, f / 2, 0.24, 0.4, i * 0.12); }); }
  star(i: number) { const f = [784, 988, 1175][i]; this.tone('triangle', f, f, 0.3, 0.4); this.hiss(5000, 2, 0.12, 0.2); }
}
function read() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }

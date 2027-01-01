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
  fanfare() {
    [392, 523, 659, 784, 1047].forEach((f, i) => {
      this.tone('square', f, f, 0.12, 0.35, i * 0.13);
      this.tone('triangle', f / 2, f / 2, 0.2, 0.4, i * 0.13);
    });
  }
  lose() { [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.25, 0.4, i * 0.2)); }

  // ---------- music ----------

  private tune: 'off' | 'camp' | 'hunt' | 'boss' = 'off';
  private beat = 0;
  private at = 0;
  private timer = 0;
  private band?: GainNode;

  /** Drums, a plucked string and a lonely whistle. Each place has its own version of the same song. */
  music(tune: 'off' | 'camp' | 'hunt' | 'boss') {
    if (tune === this.tune) return;
    this.tune = tune;
    this.beat = 0;
    this.at = 0;
    if (!this.timer) this.timer = window.setInterval(() => this.playAhead(), 90);
  }
  private playAhead() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.tune === 'off' || this.muted) {
      this.at = 0;
      return;
    }
    this.band ??= (() => {
      const g = ctx.createGain();
      g.gain.value = 0.5;
      g.connect(this.master!);
      return g;
    })();
    const step = this.tune === 'boss' ? 0.135 : this.tune === 'hunt' ? 0.175 : 0.23;
    if (this.at < ctx.currentTime) this.at = ctx.currentTime + 0.05;
    while (this.at < ctx.currentTime + 0.25) {
      this.bar(this.beat++, this.at, step);
      this.at += step;
    }
  }
  private note(type: OscillatorType, midi: number, vol: number, len: number, t: number, cut = 0, wobble = 0) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + (wobble ? 0.06 : 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const o = ctx.createOscillator();
    o.type = type;
    const f = 440 * 2 ** ((midi - 69) / 12);
    o.frequency.setValueAtTime(wobble ? f * 0.97 : f, t);
    if (wobble) {
      o.frequency.linearRampToValueAtTime(f, t + 0.08);
      const v = ctx.createOscillator();
      const vg = ctx.createGain();
      v.frequency.value = 5.2;
      vg.gain.value = f * wobble;
      v.connect(vg).connect(o.frequency);
      v.start(t + 0.12);
      v.stop(t + len);
    }
    if (cut) {
      const l = ctx.createBiquadFilter();
      l.type = 'lowpass';
      l.Q.value = 3;
      l.frequency.setValueAtTime(cut, t);
      l.frequency.exponentialRampToValueAtTime(220, t + len);
      o.connect(l).connect(g);
    } else o.connect(g);
    g.connect(this.band!);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  private drum(vol: number, f: number, t: number, len = 0.3) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.45, t + len * 0.6);
    o.connect(g).connect(this.band!);
    o.start(t);
    o.stop(t + len);
  }
  private shaker(vol: number, t: number, len = 0.05) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise!;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.band!);
    s.start(t, Math.random() * 0.8, len + 0.02);
  }
  private bar(n: number, t: number, step: number) {
    const i = n % 16;
    const chord = Math.floor(n / 16) % 8;
    // E minor, C, D, E minor, then down to B
    const root = [40, 40, 36, 38, 40, 43, 36, 35][chord];
    const boss = this.tune === 'boss';
    const camp = this.tune === 'camp';
    if (!camp) {
      if ([0, 3, 6, 10, 12].includes(i)) this.drum(i ? 0.55 : 0.85, boss ? 105 : 92, t);
      if (i === 4 || i === 12) this.drum(0.42, 210, t, 0.16);
      if (boss && i % 2) this.drum(0.22, 150, t, 0.1);
      this.shaker(i % 4 === 2 ? 0.14 : 0.06, t);
      if (i % 2 === 0) this.note('sawtooth', root + (i === 6 || i === 14 ? 7 : 0), 0.2, step * 1.7, t, boss ? 900 : 560);
    } else {
      if (i === 0 || i === 7) this.drum(0.35, 80, t, 0.4);
      if (i % 4 === 2) this.shaker(0.05, t);
    }
    // plucked string
    const pick = [0, 7, 12, 15, 19, 15, 12, 7];
    if (camp ? i % 2 === 0 : [0, 3, 5, 8, 11, 13].includes(i)) this.note('triangle', root + 12 + pick[(i + chord) % 8], camp ? 0.2 : 0.15, 0.5, t, 2600);
    // whistle: plays for two lines, then rests
    const song = Math.floor(n / 64) % 3;
    if (song < 2) {
      const tune = ([
        { 0: [76, 6], 6: [79, 2], 8: [83, 8], 18: [81, 2], 20: [79, 4], 24: [78, 4], 28: [74, 4], 32: [76, 10], 44: [74, 2], 46: [76, 2], 48: [71, 14] },
        { 0: [83, 6], 6: [86, 2], 8: [88, 8], 18: [86, 2], 20: [83, 4], 24: [79, 4], 28: [81, 4], 32: [83, 6], 38: [79, 2], 40: [78, 6], 48: [76, 15] },
      ] as Record<number, [number, number]>[])[song];
      const m = tune[n % 64];
      if (m) this.note(boss ? 'square' : 'sine', m[0] - (boss ? 12 : 0), boss ? 0.045 : 0.13, m[1] * step * 1.05, t, boss ? 1800 : 0, 0.008);
    }
  }
}

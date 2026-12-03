// Thunder Drift sounds, all made with Web Audio (no files): engine hum, tyre screech, boosts,
// bumps, coins, countdown beeps and a little racing tune.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem('thunder-drift-muted') === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem('thunder-drift-muted', m ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.05);
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function getNoise() {
  if (!ctx) return null;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function noise(dur: number, vol: number, freq: number, type: BiquadFilterType = 'lowpass', delay = 0, sweep = 0) {
  if (!ctx || !master) return;
  const buf = getNoise();
  if (!buf) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

export type Sfx = 'beep' | 'go' | 'boost' | 'turbo1' | 'turbo2' | 'turbo3' | 'wall' | 'bump' | 'land' | 'coin' | 'lap' | 'win' | 'lose' | 'click' | 'charge' | 'whoosh';

export function sfx(kind: Sfx, power = 1) {
  if (!ctx) return;
  switch (kind) {
    case 'beep': tone(520, 0.25, 'square', 0.18); break;
    case 'go': tone(1040, 0.6, 'square', 0.2); tone(1560, 0.6, 'sine', 0.12); break;
    case 'click': tone(700, 0.06, 'square', 0.08); break;
    case 'boost': noise(0.8, 0.35, 600, 'bandpass', 0, 2400); tone(180, 0.6, 'sawtooth', 0.1, 400); break;
    case 'turbo1': noise(0.5, 0.3, 900, 'bandpass', 0, 1800); tone(400, 0.25, 'square', 0.08, 300); break;
    case 'turbo2': noise(0.7, 0.35, 900, 'bandpass', 0, 2600); tone(500, 0.3, 'square', 0.1, 400); break;
    case 'turbo3': noise(0.9, 0.4, 900, 'bandpass', 0, 3400); tone(600, 0.35, 'square', 0.12, 600); tone(900, 0.35, 'sine', 0.1, 600, 0.05); break;
    case 'charge': tone(600 + power * 220, 0.12, 'triangle', 0.12); tone(900 + power * 300, 0.12, 'triangle', 0.08, 0, 0.06); break;
    case 'whoosh': noise(0.4, 0.2, 400, 'bandpass', 0, 1500); break;
    case 'wall': noise(0.25, Math.min(0.5, 0.12 + power * 0.02), 1800, 'bandpass'); tone(90, 0.18, 'square', 0.12, -40); break;
    case 'bump': noise(0.2, Math.min(0.5, 0.15 + power * 0.03), 600); tone(120, 0.15, 'sine', 0.2, -50); break;
    case 'land': noise(0.3, Math.min(0.5, 0.1 + power * 0.02), 300); tone(70, 0.25, 'sine', 0.3, -30); break;
    case 'coin': tone(1320, 0.08, 'square', 0.08); tone(1980, 0.18, 'square', 0.08, 0, 0.07); break;
    case 'lap': [660, 880, 1100].forEach((f, i) => tone(f, 0.18, 'square', 0.1, 0, i * 0.1)); break;
    case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.8 : 0.2, 'square', 0.12, 0, i * 0.14)); break;
    case 'lose': [440, 392, 349, 330].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, 0, i * 0.2)); break;
  }
}

// The player's engine and tyre screech run all the time while racing.
let eng: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode; sk: GainNode; skf: BiquadFilterNode; src: AudioBufferSourceNode } | null = null;

export function engineOn() {
  if (!ctx || !master || eng) return;
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'square';
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 900;
  const g = ctx.createGain();
  g.gain.value = 0;
  o1.connect(f);
  o2.connect(f);
  f.connect(g).connect(master);
  const src = ctx.createBufferSource();
  src.buffer = getNoise();
  src.loop = true;
  const skf = ctx.createBiquadFilter();
  skf.type = 'bandpass';
  skf.frequency.value = 2200;
  skf.Q.value = 3;
  const sk = ctx.createGain();
  sk.gain.value = 0;
  src.connect(skf).connect(sk).connect(master);
  o1.start();
  o2.start();
  src.start();
  eng = { o1, o2, f, g, sk, skf, src };
}

/** speed 0..1+, gas on/off, screech 0..1 */
export function engineSet(speed: number, gas: boolean, screech: number, boost: boolean) {
  if (!ctx || !eng) return;
  const t = ctx.currentTime;
  // Fake gears: the pitch climbs, then drops a bit at each shift.
  const gears = [0, 0.18, 0.36, 0.56, 0.78, 1.0, 1.4];
  let gi = 0;
  while (gi < gears.length - 2 && speed > gears[gi + 1]) gi++;
  const inGear = (speed - gears[gi]) / (gears[gi + 1] - gears[gi]);
  const rpm = 0.35 + Math.min(1.2, inGear) * 0.65 + gi * 0.05;
  const base = 38 + rpm * 85 + (boost ? 25 : 0);
  eng.o1.frequency.setTargetAtTime(base, t, 0.05);
  eng.o2.frequency.setTargetAtTime(base * 1.505, t, 0.05);
  eng.f.frequency.setTargetAtTime(500 + rpm * 1400 + (gas ? 600 : 0), t, 0.08);
  eng.g.gain.setTargetAtTime(0.05 + (gas ? 0.06 : 0.02) + Math.min(1, speed) * 0.03, t, 0.1);
  eng.sk.gain.setTargetAtTime(screech * 0.16, t, 0.05);
  eng.skf.frequency.setTargetAtTime(1800 + screech * 900, t, 0.1);
}

export function engineOff() {
  if (!eng || !ctx) return;
  const e = eng;
  eng = null;
  e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  e.sk.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => {
    try { e.o1.stop(); e.o2.stop(); e.src.stop(); } catch { /* already stopped */ }
  }, 300);
}

// A small looping tune: bass line plus arpeggio, scheduled a bar ahead.
let musicTimer = 0;
let musicNext = 0;
let musicStep = 0;
const BASS = [40, 40, 52, 40, 43, 43, 55, 43, 38, 38, 50, 38, 45, 45, 57, 47];
const ARP = [0, 7, 12, 7, 3, 10, 15, 10, 0, 7, 12, 7, 5, 12, 17, 12];
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function musicOn() {
  if (!ctx || musicTimer) return;
  musicNext = ctx.currentTime + 0.1;
  musicStep = 0;
  musicTimer = window.setInterval(() => {
    if (!ctx) return;
    while (musicNext < ctx.currentTime + 0.3) {
      const s = musicStep % 16;
      const bar = Math.floor(musicStep / 16) % 4;
      const root = BASS[(bar * 4 + Math.floor(s / 4)) % 16];
      const at = musicNext - ctx.currentTime;
      if (s % 2 === 0) tone(midi(root), 0.16, 'sawtooth', 0.045, 0, at);
      tone(midi(root + 24 + ARP[s]), 0.09, 'square', 0.018, 0, at);
      if (s % 4 === 0) noise(0.08, 0.05, 120, 'lowpass', at);
      if (s % 8 === 4) noise(0.1, 0.035, 3000, 'highpass', at);
      musicNext += 0.125;
      musicStep++;
    }
  }, 100);
}

export function musicOff() {
  clearInterval(musicTimer);
  musicTimer = 0;
}

export function stopAll() {
  engineOff();
  musicOff();
}

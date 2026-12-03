// Soft made-up sounds for Fold & Float (Web Audio, no files): a water hush, gentle plucked
// music, chimes for collecting, and little quacks and ribbits.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let water: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem('fold-and-float-muted') === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem('fold-and-float-muted', m ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.05);
}

/** Starts audio after the first tap (browsers need a user gesture). */
export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    // a looping brown-noise river hush
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    water = ctx.createGain();
    water.gain.value = 0;
    src.connect(lp).connect(water).connect(master);
    src.start();
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

/** River hush volume, 0..1. */
export function setWater(v: number) {
  if (water && ctx) water.gain.setTargetAtTime(v * 0.16, ctx.currentTime, 0.4);
}

function tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', when = 0, slideTo?: number) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur: number, vol: number, freq: number, q = 1, when = 0, slideTo?: number) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(freq, t);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.2);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

// C major pentatonic, a few octaves
const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5];

/** A collect chime that climbs the scale as you keep collecting. */
export function chime(step: number) {
  const f = SCALE[Math.min(SCALE.length - 1, 4 + (step % 9))];
  tone(f, 0.35, 0.09, 'triangle');
  tone(f * 2, 0.25, 0.025, 'sine', 0.01);
}
export function bigChime() {
  [5, 7, 9, 12].forEach((s, i) => tone(SCALE[s], 0.5, 0.08, 'triangle', i * 0.07));
}
export function flowerChime() {
  tone(SCALE[7], 0.4, 0.08, 'triangle');
  tone(SCALE[9], 0.5, 0.07, 'triangle', 0.08);
}
export function bump() {
  tone(150, 0.25, 0.18, 'sine', 0, 60);
  noise(0.2, 0.08, 400, 1);
}
export function bankBrush() {
  noise(0.25, 0.05, 1200, 0.7);
}
export function quack() {
  for (const w of [0, 0.16]) {
    tone(620, 0.1, 0.05, 'sawtooth', w, 420);
    noise(0.08, 0.03, 900, 3, w);
  }
}
export function ribbit() {
  tone(180, 0.07, 0.07, 'square', 0, 140);
  tone(200, 0.09, 0.07, 'square', 0.1, 150);
}
export function whoosh() {
  noise(0.7, 0.12, 300, 1.2, 0, 2000);
}
export function splash() {
  noise(0.35, 0.06, 1500, 0.8, 0, 500);
}
export function regionChime() {
  [0, 2, 4, 7].forEach((s, i) => tone(SCALE[s + 2], 0.9, 0.06, 'sine', i * 0.18));
}
export function click() {
  tone(880, 0.08, 0.05, 'triangle');
}

let noteIdx = 4;
/** One soft plucked note of the wandering background tune. */
export function musicNote(root: number) {
  noteIdx = Math.max(0, Math.min(SCALE.length - 3, noteIdx + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]));
  const f = SCALE[noteIdx] * root;
  tone(f, 1.4, 0.035, 'sine');
  tone(f / 2, 1.6, 0.02, 'triangle');
}

// Mine sounds, made on the spot with Web Audio (no sound files): digging, breaking, building, swords, bows,
// TNT, coins, and in the knocked-out room the vending machine, sipping and slurping soda and crunching chips.
let ctx: AudioContext | null = null;
const last = new Map<string, number>();

function ac() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** A burst of filtered noise. shape lets a sound swell (sips) instead of only fading. */
function noise(dur: number, vol: number, freq = 800, type: BiquadFilterType = 'lowpass', delay = 0, shape: (k: number) => number = (k) => (1 - k) ** 2, q = 1) {
  const a = ac();
  if (!a) return;
  const n = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * shape(i / n);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + delay);
}

/** Sucking through a straw: a breathy swell with little bubbles in it. */
function sip(vol: number, slurp: boolean) {
  const dur = slurp ? 0.75 : 0.42;
  noise(dur, vol * (slurp ? 1.3 : 0.9), slurp ? 1200 : 900, 'bandpass', 0, (k) => Math.sin(Math.PI * k) * (0.6 + 0.4 * Math.sin(k * (slurp ? 70 : 40))), 2.5);
  const bubbles = slurp ? 9 : 3;
  for (let i = 0; i < bubbles; i++) tone(500 + Math.random() * 700, 0.04, 'sine', vol * 0.25, 1.6, 0.05 + Math.random() * (dur - 0.1));
  if (!slurp) tone(180, 0.08, 'sine', vol * 0.25, 0.7, dur); // the gulp
}

/** Biting a chip: a few sharp crackly snaps. */
function crunch(vol: number) {
  const bites = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < bites; i++) {
    const at = i * (0.07 + Math.random() * 0.05);
    noise(0.05 + Math.random() * 0.05, vol * (1 - i * 0.12), 2500 + Math.random() * 3000, 'highpass', at, (k) => (Math.random() < 0.35 ? 1 : 0.2) * (1 - k));
    noise(0.04, vol * 0.5, 600, 'lowpass', at);
  }
}

export function sound(name: string, vol = 1) {
  const t = performance.now();
  if (t - (last.get(name) ?? 0) < 45) return;
  last.set(name, t);
  switch (name) {
    case 'dig': noise(0.06, 0.12 * vol, 1400); break;
    case 'dig-soft': noise(0.07, 0.1 * vol, 500); break;
    case 'break': noise(0.22, 0.28 * vol, 900); tone(120, 0.12, 'triangle', 0.08 * vol, 0.6); break;
    case 'ore': noise(0.2, 0.25 * vol, 1200); tone(880, 0.08, 'square', 0.05 * vol); tone(1320, 0.1, 'square', 0.05 * vol, 1, 0.06); break;
    case 'place': tone(150, 0.08, 'square', 0.08 * vol, 0.7); noise(0.08, 0.14 * vol, 700); break;
    case 'swing': noise(0.12, 0.12 * vol, 2400); break;
    case 'hit': tone(170, 0.1, 'triangle', 0.25 * vol, 0.5); noise(0.08, 0.2 * vol, 1000); break;
    case 'hurt': tone(210, 0.18, 'sawtooth', 0.12 * vol, 0.5); break;
    case 'bow': tone(330, 0.16, 'triangle', 0.14 * vol, 0.55); noise(0.05, 0.08 * vol, 3500); break;
    case 'boom': noise(1, 0.7 * vol, 350); tone(55, 0.8, 'sine', 0.45 * vol, 0.5); break;
    case 'fuse': noise(0.5, 0.08 * vol, 4000, 'highpass'); break;
    case 'coin': tone(900, 0.05, 'square', 0.05); tone(1350, 0.09, 'square', 0.05, 1, 0.05); break;
    case 'buy': [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.06, 1, i * 0.06)); break;
    case 'eat': for (let i = 0; i < 3; i++) noise(0.07, 0.18, 1500, 'bandpass', i * 0.13); break;
    case 'tick': tone(660, 0.12, 'sine', 0.12); break;
    case 'go': tone(523, 0.15, 'sine', 0.14); tone(784, 0.35, 'sine', 0.14, 1, 0.12); break;
    case 'portal': tone(220, 0.8, 'sine', 0.08, 2.5); tone(330, 0.8, 'sine', 0.06, 2.5, 0.1); break;
    case 'shrink': tone(140, 0.6, 'sawtooth', 0.1, 0.6); tone(100, 0.8, 'sawtooth', 0.08, 0.6, 0.3); break;
    case 'ko': tone(300, 0.6, 'sawtooth', 0.12, 0.3); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 1, i * 0.12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, 1, i * 0.2)); break;
    // the knocked-out room
    case 'vend':
      tone(1200, 0.05, 'square', 0.04 * vol); tone(900, 0.05, 'square', 0.04 * vol, 1, 0.05); // the coin
      noise(0.5, 0.08 * vol, 300, 'lowpass', 0.15, (k) => 0.5 + 0.5 * Math.sin(k * 60)); // the motor whirring
      noise(0.18, 0.4 * vol, 500, 'lowpass', 0.75); tone(90, 0.15, 'triangle', 0.25 * vol, 0.6, 0.75); // clunk!
      break;
    case 'open-can': noise(0.08, 0.3 * vol, 3000, 'highpass'); noise(0.35, 0.12 * vol, 5000, 'highpass', 0.06, (k) => 1 - k); break;
    case 'open-bag': for (let i = 0; i < 6; i++) noise(0.05, 0.14 * vol, 3500, 'bandpass', i * 0.05); break;
    case 'sip': sip(0.35 * vol, false); break;
    case 'slurp': sip(0.4 * vol, true); break;
    case 'crunch': crunch(0.45 * vol); break;
    case 'click': tone(1500, 0.03, 'square', 0.04 * vol); break;
    case 'beep': tone(880, 0.07, 'square', 0.05 * vol); tone(1320, 0.09, 'square', 0.05 * vol, 1, 0.08); break;
    case 'whoosh': noise(0.3, 0.12 * vol, 1500, 'bandpass', 0, (k) => Math.sin(Math.PI * k)); break;
  }
}

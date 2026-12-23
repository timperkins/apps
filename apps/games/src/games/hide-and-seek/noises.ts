// H&S noises (Tim's pick from the hooks list): now and then every hider has to make a noise, and they pick which one.
// A tiny squeak is safe. A giant burp tells everybody where you are, and it's worth way more points. No page code here.

export interface Noise {
  icon: string; name: string; pts: number; note: string;
  /** How far away seekers can hear it, in tiles. */ hear: number;
  /** The ring they see is this big, with the hider somewhere inside. 0 is the exact spot. */ r: number;
  say: string; color: string;
}
/** 0 is what comes out by itself when you don't pick in time. */
export const NOISES: Noise[] = [
  { icon: '😳', name: 'Hiccup', pts: 0, note: 'Oops!', hear: 24, r: 2.5, say: 'HIC!', color: '#ff9ff3' },
  { icon: '🐭', name: 'Tiny squeak', pts: 1, note: 'Pretty safe', hear: 12, r: 5, say: 'eek', color: '#c8d6e5' },
  { icon: '🦆', name: 'Quack', pts: 3, note: 'Risky', hear: 26, r: 3, say: 'QUACK!', color: '#ffd23f' },
  { icon: '💨', name: 'GIANT BURP', pts: 10, note: 'Everybody hears it!', hear: 999, r: 0, say: 'BUUURRRP!!!', color: '#9be15d' },
];
export const HICCUP = 0, SQUEAK = 1, QUACK = 2, BURP = 3;

/** Seconds of seeking before the first noise, seconds to pick, and seconds from one noise to the next. */
export const FIRST_NOISE = 12, PICK_TIME = 8, NOISE_EVERY = 22;
/** Noise points count double if nobody ever finds you. */
export const NEVER_FOUND = 2;

/** Where the ring goes: a bit off, with you still inside it. */
export function ringAt(x: number, y: number, n: number, rnd = Math.random) {
  const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * NOISES[n].r * 0.85;
  return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
}

/** What a bot picks: braver when the seekers are far away. */
export function botNoise(nearestSeeker: number, rnd = Math.random) {
  const r = rnd();
  if (nearestSeeker > 24) return r < 0.5 ? BURP : r < 0.9 ? QUACK : SQUEAK;
  if (nearestSeeker > 13) return r < 0.12 ? BURP : r < 0.6 ? QUACK : SQUEAK;
  return r < 0.04 ? BURP : r < 0.12 ? QUACK : SQUEAK;
}

/** The noises themselves, made on the spot. vol is 0 to 1 (farther away is quieter). */
export function playNoise(a: AudioContext, n: number, vol: number) {
  const t = a.currentTime;
  const v = (type: OscillatorType, f0: number, f1: number, at: number, len: number, loud: number, wobble = 0) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t + at);
    o.frequency.exponentialRampToValueAtTime(f1, t + at + len);
    g.gain.setValueAtTime(0.0001, t + at);
    g.gain.linearRampToValueAtTime(loud * vol, t + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + at + len);
    o.connect(g).connect(a.destination);
    if (wobble) {
      const l = a.createOscillator(), lg = a.createGain();
      l.type = 'square'; l.frequency.setValueAtTime(wobble, t + at); l.frequency.linearRampToValueAtTime(wobble * 0.6, t + at + len);
      lg.gain.value = f0 * 0.35;
      l.connect(lg).connect(o.frequency); l.start(t + at); l.stop(t + at + len);
    }
    o.start(t + at); o.stop(t + at + len + 0.02);
  };
  if (n === SQUEAK) { v('sine', 1700, 2500, 0, 0.1, 0.12); v('sine', 1900, 2700, 0.14, 0.09, 0.1); }
  else if (n === QUACK) for (const at of [0, 0.24]) v('sawtooth', 420, 210, at, 0.2, 0.16, 38);
  else if (n === BURP) { v('sawtooth', 130, 52, 0, 1.3, 0.4, 24); v('square', 98, 44, 0.05, 1.2, 0.18, 17); }
  else v('triangle', 420, 1100, 0, 0.12, 0.2);
}

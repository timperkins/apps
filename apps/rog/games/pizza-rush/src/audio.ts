// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
const KEY = 'pizza-rush:muted';
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? '1' : '0');
  } catch {
    // fine
  }
}

/** Call from a tap so phones let sound play. */
export function unlockAudio() {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    // no audio
  }
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType, vol = 0.12, delay = 0) {
  if (muted || !ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  plop: () => tone(300, 160, 0.09, 'sine', 0.18),
  oven: () => tone(140, 90, 0.25, 'sawtooth', 0.05),
  ding: () => {
    tone(1320, 1320, 0.25, 'triangle', 0.1);
    tone(1760, 1760, 0.3, 'triangle', 0.08, 0.08);
  },
  cash: () => {
    tone(880, 880, 0.08, 'square', 0.05);
    tone(1175, 1175, 0.08, 'square', 0.05, 0.07);
    tone(1568, 1568, 0.18, 'square', 0.05, 0.14);
  },
  buy: () => {
    tone(523, 523, 0.1, 'triangle', 0.1);
    tone(659, 659, 0.1, 'triangle', 0.1, 0.08);
    tone(784, 784, 0.2, 'triangle', 0.1, 0.16);
  },
  sad: () => tone(400, 200, 0.4, 'triangle', 0.08),
  burnt: () => tone(200, 60, 0.5, 'sawtooth', 0.06),
  no: () => tone(180, 150, 0.15, 'square', 0.05),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.4 : 0.12, 'square', 0.06),
};

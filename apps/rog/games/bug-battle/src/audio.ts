// Little synth blips, so the game needs no sound files.
let ac: AudioContext | null = null;
let muted = localStorage.getItem('bug-battle-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  localStorage.setItem('bug-battle-muted', m ? '1' : '0');
}

function ctx(): AudioContext | null {
  if (muted) return null;
  if (!ac) {
    try {
      ac = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, delay = 0, slide = 0): void {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  tap: () => tone(660, 0.07, 'triangle', 0.1),
  bite: () => tone(260, 0.06, 'square', 0.06, 0, -80),
  hit: () => tone(200, 0.12, 'sawtooth', 0.1, 0, -120),
  bigHit: () => {
    tone(130, 0.25, 'sawtooth', 0.15, 0, -80);
    tone(80, 0.3, 'square', 0.1, 0.03);
  },
  special: () => tone(420, 0.18, 'triangle', 0.12, 0, 500),
  block: () => tone(1200, 0.08, 'sine', 0.08),
  ko: () => [500, 380, 260, 160].forEach((f, i) => tone(f, 0.12, 'square', 0.08, i * 0.07)),
  heal: () => [600, 800, 1000].forEach((f, i) => tone(f, 0.1, 'sine', 0.08, i * 0.06)),
  crunch: () => {
    tone(900, 0.05, 'square', 0.06);
    tone(1300, 0.06, 'triangle', 0.08, 0.04);
  },
  count: () => tone(523, 0.15, 'triangle', 0.12),
  go: () => tone(1047, 0.3, 'triangle', 0.15),
  win: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.14, i * 0.11)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, i * 0.18)),
  level: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.14, 'square', 0.07, i * 0.08)),
  hatch: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, i * 0.09)),
  bad: () => tone(160, 0.15, 'square', 0.07),
};

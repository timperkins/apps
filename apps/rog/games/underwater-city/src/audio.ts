// Little synth blips, so the game needs no sound files.
let ac: AudioContext | null = null;
let muted = localStorage.getItem('underwater-city-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  localStorage.setItem('underwater-city-muted', m ? '1' : '0');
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
  build: () => {
    tone(420, 0.08, 'triangle', 0.12);
    tone(630, 0.1, 'triangle', 0.1, 0.07);
  },
  bubble: () => tone(500, 0.12, 'sine', 0.12, 0, 600),
  coins: () => [988, 1319].forEach((f, i) => tone(f, 0.1, 'triangle', 0.1, i * 0.07)),
  rock: () => tone(140, 0.15, 'square', 0.08, 0, -60),
  shark: () => [196, 208, 196, 208].forEach((f, i) => tone(f, 0.18, 'sawtooth', 0.07, i * 0.2)),
  scared: () => [523, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, i * 0.07)),
  bite: () => tone(180, 0.3, 'sawtooth', 0.14, 0, -120),
  star: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.14, i * 0.11)),
  bad: () => tone(160, 0.15, 'square', 0.07),
};

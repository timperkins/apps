// Little synth sounds, no audio files.
let ac: AudioContext | null = null;
let muted = localStorage.getItem('snatchlings-muted') === '1';

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  localStorage.setItem('snatchlings-muted', muted ? '1' : '0');
  return muted;
}

function tone(freq: number, len: number, type: OscillatorType = 'square', vol = 0.08, at = 0, slide = 0) {
  if (muted) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') void ac.resume();
    const t0 = ac.currentTime + at;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + len);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g).connect(ac.destination);
    o.start(t0);
    o.stop(t0 + len + 0.02);
  } catch { /* no sound on this device */ }
}

export const sfx = {
  buy: () => { tone(988, 0.08, 'square', 0.06); tone(1319, 0.18, 'square', 0.06, 0.08); },
  steal: () => { tone(330, 0.08, 'triangle', 0.1); tone(262, 0.08, 'triangle', 0.1, 0.1); tone(392, 0.15, 'triangle', 0.1, 0.2); },
  alarm: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 660 : 880, 0.14, 'sawtooth', 0.05, i * 0.15); },
  stolen: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'square', 0.06, i * 0.08)); },
  sad: () => { tone(392, 0.2, 'triangle', 0.1); tone(311, 0.35, 'triangle', 0.1, 0.2); },
  bonk: () => tone(180, 0.15, 'square', 0.12, 0, -120),
  lock: () => { tone(220, 0.1, 'sawtooth', 0.06); tone(440, 0.2, 'sawtooth', 0.06, 0.1); },
  sell: () => tone(700, 0.12, 'triangle', 0.08, 0, -300),
  rare: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'triangle', 0.08, i * 0.1)); },
  nope: () => tone(140, 0.12, 'square', 0.06),
};

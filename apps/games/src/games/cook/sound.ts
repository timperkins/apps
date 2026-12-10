// Little synth sounds for Cook, no audio files.
let ac: AudioContext | null = null;
let muted = (() => { try { return localStorage.getItem('cook-muted') === '1'; } catch { return false; } })();

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('cook-muted', muted ? '1' : '0'); } catch { /* ignore */ }
  return muted;
}

function tone(freq: number, len: number, type: OscillatorType = 'square', vol = 0.07, at = 0, slide = 0) {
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

export function sfx(name: string) {
  switch (name) {
    case 'coins': tone(988, 0.07, 'square', 0.05); tone(1319, 0.14, 'square', 0.05, 0.07); break;
    case 'ding': tone(1568, 0.25, 'triangle', 0.08); break;
    case 'steal': [330, 262, 392].forEach((f, i) => tone(f, 0.1, 'triangle', 0.09, i * 0.1)); break;
    case 'alarm': for (let i = 0; i < 4; i++) tone(i % 2 ? 660 : 880, 0.13, 'sawtooth', 0.045, i * 0.14); break;
    case 'caught': tone(392, 0.2, 'triangle', 0.1); tone(262, 0.35, 'triangle', 0.1, 0.2); break;
    case 'hire': [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.05, i * 0.08)); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, 'triangle', 0.08, i * 0.1)); break;
    case 'go': [440, 660].forEach((f, i) => tone(f, 0.15, 'square', 0.05, i * 0.12)); break;
    case 'place': tone(220, 0.05, 'square', 0.04, 0, -60); break;
    case 'break': tone(160, 0.06, 'square', 0.05, 0, -80); break;
    case 'click': tone(700, 0.04, 'square', 0.03); break;
    case 'no': tone(140, 0.12, 'square', 0.05); break;
    case 'swing': tone(500, 0.08, 'sawtooth', 0.025, 0, -300); break;
    case 'bonk': tone(300, 0.06, 'square', 0.08, 0, 200); tone(900, 0.2, 'triangle', 0.05, 0.06, -400); break;
    case 'pie': tone(240, 0.12, 'triangle', 0.08, 0, -150); tone(120, 0.15, 'square', 0.04, 0.1); break;
  }
}

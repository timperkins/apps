// Little sound effects made with Web Audio (no files).
let ac: AudioContext | null = null;
let muted = localStorage.getItem('catch-it-mute') === '1';
export const isMuted = () => muted;
export function setMuted(m: boolean) { muted = m; localStorage.setItem('catch-it-mute', m ? '1' : '0'); }
function tone(freq: number, len: number, type: OscillatorType = 'square', vol = 0.06, slide = 0, delay = 0) {
  if (muted) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') void ac.resume();
    const t0 = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + len);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g).connect(ac.destination);
    o.start(t0);
    o.stop(t0 + len + 0.02);
  } catch { /* no sound */ }
}
export type Sfx = 'select' | 'hit' | 'super' | 'weak' | 'faint' | 'throw' | 'wobble' | 'catch' | 'fail' | 'level' | 'heal' | 'coin' | 'bump' | 'encounter' | 'win' | 'door';
export function sfx(name: Sfx) {
  switch (name) {
    case 'select': tone(880, 0.06, 'square', 0.04); break;
    case 'bump': tone(120, 0.08, 'square', 0.04); break;
    case 'hit': tone(220, 0.15, 'sawtooth', 0.07, -150); break;
    case 'super': tone(330, 0.12, 'sawtooth', 0.08, -200); tone(180, 0.2, 'square', 0.06, -100, 0.08); break;
    case 'weak': tone(160, 0.12, 'triangle', 0.06, -60); break;
    case 'faint': tone(500, 0.6, 'triangle', 0.07, -420); break;
    case 'throw': tone(400, 0.25, 'sine', 0.06, 500); break;
    case 'wobble': tone(300, 0.08, 'square', 0.05); tone(240, 0.08, 'square', 0.05, 0, 0.1); break;
    case 'catch': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'square', 0.05, 0, i * 0.11)); break;
    case 'fail': tone(300, 0.3, 'square', 0.05, -200); break;
    case 'level': [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.045, 0, i * 0.08)); break;
    case 'heal': [523, 659, 784].forEach((f, i) => tone(f, 0.25, 'sine', 0.06, 0, i * 0.12)); break;
    case 'coin': tone(988, 0.07, 'square', 0.04); tone(1319, 0.15, 'square', 0.04, 0, 0.07); break;
    case 'encounter': [660, 550, 660, 880].forEach((f, i) => tone(f, 0.09, 'square', 0.05, 0, i * 0.07)); break;
    case 'win': [523, 523, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.05, 0, i * 0.12)); break;
    case 'door': tone(600, 0.08, 'triangle', 0.05); tone(800, 0.1, 'triangle', 0.05, 0, 0.08); break;
  }
}
export function closeAudio() { void ac?.close(); ac = null; }

// Little synth sounds, made on the fly so there are no files to load.
const MUTE = 'diamond-mine-mute';
let ac: AudioContext | null = null, master: GainNode | null = null, muted = localStorage.getItem(MUTE) === '1';
const last = new Map<string, number>();
function ctx() {
  if (!ac) { try { ac = new AudioContext(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination); } catch { return null; } }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}
export function unlock() { ctx(); }
export const isMuted = () => muted;
export function setMuted(m: boolean) { muted = m; localStorage.setItem(MUTE, m ? '1' : '0'); if (master) master.gain.value = m ? 0 : 0.5; }
export function close() { void ac?.close(); ac = null; master = null; }

function tone(freq: number, len: number, type: OscillatorType, vol: number, slide = 1, delay = 0) {
  const a = ctx(); if (!a || !master || muted) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  o.connect(g).connect(master); o.start(t); o.stop(t + len + 0.02);
}
let buf: AudioBuffer | null = null;
function noise(len: number, vol: number, freq: number, slide = 1) {
  const a = ctx(); if (!a || !master || muted) return;
  if (!buf) { buf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t);
  if (slide !== 1) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.4); s.stop(t + len);
}
const song = (l: number[], step: number, len: number, vol: number) => l.forEach((f, i) => tone(f, len, 'triangle', vol, 1, i * step));

/** `v` is how loud, 0 to 1 (things far away are quieter). */
export function sfx(name: string, v = 1) {
  const now = performance.now();
  if (now - (last.get(name) ?? 0) < 45 || v < 0.05) return;
  last.set(name, now);
  switch (name) {
    case 'swing': noise(0.09, 0.08 * v, 1600, 0.4); break;
    case 'dig': noise(0.07, 0.3 * v, 2200, 0.4); tone(170 + Math.random() * 40, 0.05, 'square', 0.07 * v, 0.6); break;
    case 'far': noise(0.05, 0.12 * v, 1400, 0.5); break;
    case 'break': noise(0.2, 0.4 * v, 1500, 0.2); break;
    case 'ting': tone(1500 + Math.random() * 300, 0.12, 'triangle', 0.12 * v); break;
    case 'gem': song([1319, 1760, 2637], 0.05, 0.22, 0.12 * v); break;
    case 'hit': noise(0.08, 0.35 * v, 900, 0.4); tone(130, 0.09, 'square', 0.1 * v, 0.5); break;
    case 'ko': tone(500, 0.35, 'triangle', 0.16 * v, 0.2); break;
    case 'ouch': tone(240, 0.16, 'sawtooth', 0.14, 0.5); break;
    case 'wood': noise(0.07, 0.3 * v, 700, 0.6); tone(210, 0.06, 'triangle', 0.16 * v, 0.7); break;
    case 'crash': noise(0.35, 0.45 * v, 1100, 0.2); break;
    case 'knock': [0, 0.14, 0.28].forEach((d) => tone(190, 0.07, 'triangle', 0.2 * v, 0.7, d)); break;
    case 'cash': song([988, 1319, 1568, 1976], 0.06, 0.16, 0.11); break;
    case 'buy': song([784, 1175], 0.07, 0.14, 0.11); break;
    case 'no': tone(170, 0.14, 'square', 0.06, 0.8); break;
    case 'good': song([659, 880, 1109], 0.07, 0.18, 0.1); break;
    case 'bad': song([392, 330, 262], 0.12, 0.25, 0.13); break;
    case 'alert': tone(880, 0.1, 'square', 0.07); tone(880, 0.1, 'square', 0.07, 1, 0.14); break;
    case 'hmm': tone(300, 0.2, 'sine', 0.13 * v, 1.4); break;
    case 'angry': tone(180, 0.25, 'sawtooth', 0.09 * v, 0.7); break;
    case 'horn': tone(196, 0.5, 'sawtooth', 0.09); tone(294, 0.8, 'sawtooth', 0.09, 1, 0.45); break;
    case 'win': song([523, 659, 784, 1047, 1319], 0.1, 0.32, 0.13); break;
    case 'build': noise(0.12, 0.3, 800, 0.5); tone(330, 0.1, 'triangle', 0.14, 1.3, 0.05); break;
    case 'pop': tone(520, 0.08, 'sine', 0.12, 1.6); break;
    case 'bow': noise(0.08, 0.14, 3000, 0.3); break;
    case 'anvil': tone(1900, 0.3, 'triangle', 0.09); tone(2850, 0.2, 'sine', 0.05); break;
    case 'throw': tone(420, 0.14, 'sine', 0.06, 1.8); break;
    case 'eat': noise(0.06, 0.25, 1500); tone(700, 0.12, 'sine', 0.1, 1.4, 0.06); break;
    case 'door': tone(260, 0.12, 'triangle', 0.13, 0.7); break;
    case 'lift': tone(110, 0.9, 'triangle', 0.16, 2.2); break;
  }
}

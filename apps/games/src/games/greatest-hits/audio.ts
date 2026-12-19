// Little synth sounds, made on the fly so there are no files to load.
let ac: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('greatest-hits-mute') === '1';
const last = new Map<string, number>();

function ctx() {
  if (!ac) {
    try {
      ac = new AudioContext();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ac.destination);
    } catch { return null; }
  }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

export function unlock() { ctx(); }
export function isMuted() { return muted; }
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('greatest-hits-mute', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 0.5;
}
export function close() { void ac?.close(); ac = null; master = null; }

function tone(freq: number, len: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const a = ctx(); if (!a || !master || muted) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  o.connect(g).connect(master); o.start(t); o.stop(t + len + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(len: number, vol: number, freq: number, q = 1, slide = 1) {
  const a = ctx(); if (!a || !master || muted) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime;
  const s = a.createBufferSource(); s.buffer = noiseBuf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (slide !== 1) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + len);
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + len);
}

/** Plays a sound unless the same one just played (so 30 hits at once don't get loud). */
export function sfx(name: string) {
  const now = performance.now();
  const gap: Record<string, number> = { shot: 45, hit: 40, coin: 40, xp: 35, mine: 50, flame: 90, kill: 50, hurt: 120, block: 60, rail: 60, boom: 70, turret: 80 };
  if (now - (last.get(name) ?? 0) < (gap[name] ?? 0)) return;
  last.set(name, now);
  switch (name) {
    case 'shot': tone(220, 0.09, 'square', 0.09, 0.4); noise(0.06, 0.12, 2400); break;
    case 'shotgun': noise(0.18, 0.35, 1800, 1, 0.3); tone(120, 0.12, 'square', 0.12, 0.5); break;
    case 'flame': noise(0.15, 0.12, 900, 2); break;
    case 'bazooka': noise(0.3, 0.2, 700, 1, 0.4); tone(90, 0.25, 'sawtooth', 0.1, 0.5); break;
    case 'laser': tone(1400, 0.12, 'sawtooth', 0.07, 0.3); break;
    case 'minigun': noise(0.04, 0.12, 3000); tone(300, 0.04, 'square', 0.05); break;
    case 'rail': tone(1800, 0.25, 'sawtooth', 0.08, 0.15); noise(0.2, 0.15, 5000, 1, 0.2); break;
    case 'turret': tone(500, 0.05, 'triangle', 0.05, 0.6); break;
    case 'hit': tone(180 + Math.random() * 80, 0.05, 'square', 0.05, 0.6); break;
    case 'kill': noise(0.12, 0.15, 900, 1, 0.4); tone(160, 0.12, 'triangle', 0.1, 0.5); break;
    case 'block': noise(0.14, 0.2, 1400, 1, 0.3); break;
    case 'boom': noise(0.6, 0.5, 900, 0.7, 0.12); tone(70, 0.5, 'sine', 0.35, 0.4); break;
    case 'coin': tone(1320, 0.07, 'square', 0.05); tone(1760, 0.1, 'square', 0.05, 1, 0.05); break;
    case 'xp': tone(880 + Math.random() * 300, 0.05, 'sine', 0.06); break;
    case 'mine': tone(1050 + Math.random() * 200, 0.08, 'triangle', 0.1); tone(2100, 0.05, 'sine', 0.04, 1, 0.03); break;
    case 'level': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.08, 1, i * 0.08)); break;
    case 'hurt': tone(140, 0.15, 'sawtooth', 0.12, 0.5); break;
    case 'dead': tone(300, 0.8, 'sawtooth', 0.15, 0.2); noise(0.5, 0.3, 600, 1, 0.2); break;
    case 'night': [196, 185, 175].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.09, 1, i * 0.35)); break;
    case 'dawn': [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 1, i * 0.12)); break;
    case 'boss': tone(80, 1.4, 'sawtooth', 0.25, 0.5); noise(1.2, 0.3, 400, 3, 0.4); break;
    case 'mega': tone(110, 1, 'sawtooth', 0.25, 0.4); tone(55, 1.2, 'square', 0.18, 0.6); noise(0.9, 0.3, 500, 2, 0.3); break;
    case 'stomp': noise(0.3, 0.35, 300, 1, 0.3); tone(50, 0.3, 'sine', 0.3, 0.5); break;
    case 'buy': tone(660, 0.08, 'square', 0.07); tone(990, 0.12, 'square', 0.07, 1, 0.07); break;
    case 'nope': tone(200, 0.15, 'square', 0.08, 0.7); break;
    case 'weapon': [440, 660, 880].forEach((f, i) => tone(f, 0.12, 'square', 0.07, 1, i * 0.06)); break;
    case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 1, i * 0.13)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, 1, i * 0.25)); break;
    case 'click': tone(900, 0.04, 'square', 0.04); break;
  }
}

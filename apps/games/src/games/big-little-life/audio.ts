// Big Little Life's sounds, made on the spot with Web Audio (no sound files). Everyone has their own mumbly voice.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const last = new Map<string, number>();

function ac() {
  if (!ctx) { try { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination); } catch { return null; } }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
export function closeSound() { void ctx?.close(); ctx = null; master = null; }

function tone(f: number, dur: number, type: OscillatorType, vol: number, slide = 1, delay = 0) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(master!); o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur: number, vol: number, low: number, delay = 0) {
  const a = ac(); if (!a) return;
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = low; g.gain.value = vol; s.connect(f).connect(g).connect(master!); s.start(a.currentTime + delay);
}
const run = (fs: number[], step: number, dur: number, type: OscillatorType, vol: number) => fs.forEach((f, i) => tone(f, dur, type, vol, 1, i * step));

/** One syllable of mumbling. Pitch comes from who's talking. */
export function mumble(pitch: number) { tone(pitch * (0.88 + Math.random() * 0.3), 0.07, 'triangle', 0.05, 0.92); }

export function sound(name: string) {
  const t = performance.now();
  if (t - (last.get(name) ?? 0) < 60) return;
  last.set(name, t);
  switch (name) {
    case 'pick': run([523, 784], 0.07, 0.14, 'triangle', 0.1); break;
    case 'pop': tone(420, 0.09, 'sine', 0.14, 1.8); break;
    case 'open': run([392, 523, 659], 0.08, 0.2, 'triangle', 0.09); break;
    case 'jump': tone(280, 0.16, 'sine', 0.1, 1.9); break;
    case 'boing': tone(160, 0.35, 'sine', 0.18, 3); break;
    case 'step': noise(0.05, 0.035, 700); break;
    case 'kick': tone(150, 0.12, 'sine', 0.25, 0.6); noise(0.05, 0.1, 1500); break;
    case 'goal': run([523, 659, 784, 1047, 784, 1047], 0.1, 0.22, 'square', 0.05); noise(1.2, 0.12, 1600); break;
    case 'photo': noise(0.05, 0.2, 6000); noise(0.07, 0.16, 4000, 0.09); break;
    case 'new': run([659, 784, 988, 1319], 0.06, 0.18, 'triangle', 0.09); break;
    case 'birthday': run([392, 392, 440, 392, 523, 494], 0.17, 0.26, 'triangle', 0.12); break;
    case 'cheer': run([523, 659, 784, 1047], 0.08, 0.2, 'triangle', 0.1); break;
    case 'dash': noise(0.5, 0.14, 1900); tone(300, 0.4, 'sawtooth', 0.03, 2.4); break;
    case 'spin': [0, 1, 2, 3, 4, 5].forEach((i) => tone(500 + i * 90, 0.08, 'sine', 0.08, 1.3, i * 0.08)); break;
    case 'sit': tone(200, 0.2, 'sine', 0.1, 0.7); break;
    case 'think': run([440, 554, 494], 0.18, 0.3, 'sine', 0.08); break;
    case 'sleep': [0, 1, 2].forEach((i) => tone(150, 0.6, 'triangle', 0.07, i % 2 ? 0.8 : 1.25, i * 0.8)); break;
    case 'boom': noise(0.8, 0.5, 420); tone(70, 0.6, 'sine', 0.35, 0.5); break;
    case 'flop': tone(420, 0.5, 'sine', 0.11, 0.3); noise(0.12, 0.2, 500, 0.42); break;
    case 'splash': noise(0.6, 0.3, 2600, 0.15); tone(700, 0.2, 'sine', 0.07, 0.4, 0.15); break;
    case 'dance': [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => { tone([262, 330, 392, 330, 294, 349, 440, 349][i], 0.14, 'square', 0.04, 1, i * 0.2); if (i % 2 === 0) tone(90, 0.12, 'sine', 0.2, 0.5, i * 0.2); else noise(0.05, 0.07, 6000, i * 0.2); }); break;
    case 'float': run([392, 494, 587, 740, 880], 0.16, 0.5, 'sine', 0.06); break;
    case 'build': [0, 1, 2, 3, 4].forEach((i) => { noise(0.05, 0.22, 2400, i * 0.33); tone(240, 0.06, 'square', 0.05, 0.8, i * 0.33); }); break;
    case 'plant': run([330, 392, 494, 659], 0.18, 0.35, 'sine', 0.08); break;
    case 'grow': tone(110, 1.3, 'sawtooth', 0.05, 4); break;
    case 'fireworks': [0, 0.5, 1, 1.5, 2].forEach((d) => { tone(500, 0.3, 'sine', 0.05, 3, d); noise(0.5, 0.22, 900, d + 0.3); }); break;
    case 'ufo': [0, 1, 2, 3, 4, 5, 6].forEach((i) => tone(i % 2 ? 620 : 440, 0.35, 'sine', 0.06, 1.15, i * 0.3)); break;
    case 'wave': tone(600, 0.1, 'sine', 0.09, 1.4); break;
    default: break;
  }
}

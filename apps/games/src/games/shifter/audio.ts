// Shifter's sounds and its calm background tune, all made with Web Audio.
import { musicOn } from '../../hub/music';
import { ownMusic } from '../../hub/ownmusic';

export function makeAudio(muted: () => boolean) {
  let ac: AudioContext | null = null, out: GainNode | null = null, noiseBuf: AudioBuffer | null = null;
  let mood: 'land' | 'sea' | 'sky' | 'cave' | 'danger' | 'boss' | 'off' = 'off';
  let next = 0, beat = 0;
  function unlock() {
    try {
      if (!ac) {
        ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') void ac.resume();
    } catch { /* no sound here */ }
  }
  function tone(f: number, d: number, type: OscillatorType = 'sine', v = 0.1, to = 0, delay = 0) {
    if (!ac || !out || muted()) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(25, to), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, d / 4)); g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.03);
  }
  function hiss(d: number, v: number, f: number, to = f, delay = 0) {
    if (!ac || !out || !noiseBuf || muted()) return;
    const t = ac.currentTime + delay, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; b.type = 'bandpass'; b.Q.value = 0.8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + d);
  }
  const chime = (notes: number[], gap = 0.08, v = 0.09, type: OscillatorType = 'triangle') => notes.forEach((n, i) => tone(n, 0.4, type, v, 0, i * gap));
  const SOUNDS: Record<string, () => void> = {
    shift: () => { chime([523, 659, 784, 1047, 1319], 0.045, 0.08); hiss(0.4, 0.09, 900, 5000); },
    wand: () => tone(1200, 0.16, 'triangle', 0.08, 2200), shoot: () => { tone(520, 0.13, 'square', 0.04, 260); hiss(0.1, 0.06, 2000, 900); },
    fire: () => { hiss(0.4, 0.2, 500, 1600); tone(140, 0.3, 'sawtooth', 0.06, 70); },
    dash: () => hiss(0.25, 0.18, 700, 3200), speed: () => { hiss(0.5, 0.14, 500, 4200); tone(300, 0.4, 'triangle', 0.08, 900); },
    leap: () => tone(260, 0.3, 'triangle', 0.13, 860), jump: () => tone(330, 0.13, 'sine', 0.07, 520), flap: () => hiss(0.14, 0.08, 400, 700),
    roar: () => { tone(150, 0.55, 'sawtooth', 0.12, 60); hiss(0.5, 0.16, 300, 140); }, stomp: () => { tone(90, 0.4, 'sine', 0.35, 32); hiss(0.3, 0.2, 200, 90); },
    zap: () => { for (let i = 0; i < 4; i++) tone(900 + Math.random() * 1200, 0.07, 'square', 0.05, 200, i * 0.05); },
    shield: () => chime([440, 660, 990], 0.05, 0.07, 'sine'), block: () => tone(1500, 0.18, 'triangle', 0.12, 700), hide: () => { hiss(0.5, 0.1, 3000, 500); tone(500, 0.4, 'sine', 0.06, 180); },
    heal: () => chime([523, 659, 880], 0.09, 0.08, 'sine'), sonar: () => { tone(1700, 0.7, 'sine', 0.1, 1500); tone(1700, 0.7, 'sine', 0.04, 1500, 0.28); },
    dig: () => hiss(0.09, 0.1, 380, 180), smash: () => { hiss(0.45, 0.3, 700, 120); tone(110, 0.35, 'square', 0.1, 40); }, hit: () => { tone(300, 0.1, 'square', 0.09, 110); hiss(0.08, 0.12, 1500, 600); },
    ko: () => chime([392, 523, 659, 784], 0.06, 0.09), hurt: () => tone(420, 0.28, 'sawtooth', 0.1, 130), bite: () => hiss(0.1, 0.22, 1200, 400), poof: () => { hiss(0.6, 0.18, 2400, 300); chime([784, 587, 440], 0.12, 0.07); },
    danger: () => { for (const d of [0, 0.22]) { tone(196, 0.2, 'sawtooth', 0.09, 0, d); tone(208, 0.2, 'sawtooth', 0.07, 0, d); } }, growl: () => tone(110, 0.3, 'sawtooth', 0.07, 80), escape: () => chime([659, 784, 1047], 0.07, 0.08),
    eat: () => { tone(620, 0.07, 'square', 0.05, 820); tone(760, 0.08, 'square', 0.05, 1000, 0.07); }, gem: () => chime([659, 784, 988, 1319, 1568, 2093], 0.075, 0.1), star: () => chime([784, 988, 1175, 1568], 0.08, 0.1),
    gate: () => { tone(80, 1.1, 'sawtooth', 0.12, 50); chime([392, 523, 784], 0.18, 0.09); }, camp: () => { hiss(0.5, 0.12, 800, 2000); chime([392, 494, 587], 0.1, 0.07); }, splash: () => hiss(0.28, 0.14, 1600, 500),
    warn: () => { tone(880, 0.12, 'square', 0.05); tone(880, 0.12, 'square', 0.05, 0, 0.18); }, nope: () => tone(200, 0.16, 'square', 0.05, 150), win: () => chime([523, 659, 784, 1047, 784, 1047, 1319, 1568], 0.13, 0.12), bossshift: () => { tone(80, 0.8, 'sawtooth', 0.14, 320); hiss(0.7, 0.14, 300, 3000); },
    click: () => tone(700, 0.05, 'triangle', 0.06),
  };
  const last: Record<string, number> = {};
  // ---------- the tune ----------
  const N = (s: number) => 220 * Math.pow(2, s / 12);
  const TUNES = {
    land: { bpm: 96, bass: [0, 0, 5, 5, -4, -4, 3, 3], lead: [12, 0, 16, 19, 0, 16, 14, 0, 17, 0, 21, 17, 0, 14, 12, 0, 8, 0, 12, 15, 0, 12, 10, 0, 15, 14, 0, 10, 0, 7, 10, 0], type: 'triangle' as OscillatorType },
    sea: { bpm: 72, bass: [0, 0, -4, -4, 5, 5, 3, 3], lead: [12, 0, 0, 15, 0, 19, 0, 0, 8, 0, 12, 0, 0, 15, 0, 0, 17, 0, 0, 12, 0, 20, 0, 0, 15, 0, 10, 0, 0, 14, 0, 0], type: 'sine' as OscillatorType },
    sky: { bpm: 88, bass: [5, 5, 7, 7, 4, 4, 0, 0], lead: [17, 0, 21, 0, 24, 0, 0, 21, 19, 0, 23, 0, 26, 0, 0, 0, 16, 0, 19, 0, 23, 0, 0, 19, 24, 0, 0, 19, 0, 16, 0, 0], type: 'sine' as OscillatorType },
    cave: { bpm: 66, bass: [0, 0, 1, 1, 0, 0, -2, -2], lead: [12, 0, 0, 0, 0, 13, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 15, 0, 0, 0, 12, 0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 0], type: 'sine' as OscillatorType },
    danger: { bpm: 150, bass: [0, 0, 1, 1, 0, 0, 3, 1], lead: [12, 12, 0, 13, 0, 12, 0, 0, 12, 12, 0, 15, 0, 13, 0, 0, 12, 12, 0, 13, 0, 12, 0, 0, 18, 0, 15, 0, 13, 0, 12, 0], type: 'square' as OscillatorType },
    boss: { bpm: 158, bass: [0, 0, 3, 3, -4, -4, -2, -1], lead: [12, 0, 15, 12, 19, 0, 18, 0, 15, 0, 19, 15, 22, 0, 19, 0, 8, 0, 12, 15, 20, 0, 19, 0, 14, 0, 17, 0, 19, 18, 17, 14], type: 'square' as OscillatorType },
  };
  const timer = setInterval(() => {
    ownMusic(!!ac && mood !== 'off' && ac.state === 'running'); // even when muted: that means quiet
    if (!ac || mood === 'off' || muted() || !musicOn() || document.hidden || ac.state !== 'running') { next = 0; return; }
    const tn = TUNES[mood], len = 30 / tn.bpm;
    if (next < ac.currentTime) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.3) {
      const i = beat % 32, d = next - ac.currentTime, l = tn.lead[i], b = tn.bass[Math.floor(i / 4)], loud = mood === 'danger' || mood === 'boss' ? 0.02 : 0.034;
      if (l) tone(N(l), len * 2.4, tn.type, loud, 0, d);
      if (i % 4 === 0) tone(N(b - 12), len * 3.6, 'triangle', 0.06, 0, d);
      if (i % 4 === 2) tone(N(b + 7), len * 1.6, 'sine', 0.02, 0, d);
      if ((mood === 'danger' || mood === 'boss') && i % 2 === 0) hiss(0.05, i % 8 === 4 ? 0.07 : 0.035, i % 8 === 4 ? 1800 : 5000, i % 8 === 4 ? 900 : 5000, d);
      next += len; beat++;
    }
  }, 90);
  return {
    unlock,
    play(id: string) { const now = performance.now(); if (now - (last[id] ?? -999) < 45) return; last[id] = now; SOUNDS[id]?.(); },
    setMood(m: typeof mood) { if (m !== mood) { mood = m; } },
    stop() { clearInterval(timer); ownMusic(false); void ac?.close().catch(() => {}); ac = null; },
  };
}

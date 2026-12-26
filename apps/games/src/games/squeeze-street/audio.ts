// Squeeze Street's sounds, made with Web Audio. The hub plays the music.
export function makeAudio(muted: () => boolean) {
  let ac: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
  function unlock() {
    try {
      if (!ac) {
        ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') void ac.resume();
    } catch { /* no sound here */ }
  }
  function tone(f: number, d: number, type: OscillatorType = 'sine', v = 0.1, to = 0, delay = 0) {
    if (!ac || !out || muted()) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(25, to), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.015, d / 4)); g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.03);
  }
  function hiss(d: number, v: number, f: number, to = f, delay = 0) {
    if (!ac || !out || !noise || muted()) return;
    const t = ac.currentTime + delay, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = d > 0.6; b.type = 'bandpass'; b.Q.value = 0.8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + d);
  }
  const chime = (n: number[], gap = 0.08, v = 0.09, type: OscillatorType = 'triangle') => n.forEach((f, i) => tone(f, 0.35, type, v, 0, i * gap));
  let step = 0; // picks and coins climb a little tune while they keep coming
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];
  const SOUNDS = {
    pick: () => tone(SCALE[step++ % 8] * 0.75, 0.09, 'triangle', 0.09, SCALE[step % 8]),
    drop: () => tone(300, 0.08, 'sine', 0.12, 160),
    cash: () => { tone(988, 0.06, 'square', 0.028); tone(1319, 0.16, 'square', 0.028, 0, 0.05); },
    collect: () => chime([784, 988, 1175, 1568], 0.045, 0.07),
    pay: () => tone(500 + Math.random() * 250, 0.05, 'triangle', 0.06),
    built: () => { chime([523, 659, 784, 1047, 1319], 0.08, 0.11); hiss(0.35, 0.12, 600, 3500); tone(130, 0.25, 'sine', 0.25, 60); },
    up: () => chime([659, 880, 1175], 0.06, 0.09),
    nope: () => tone(210, 0.15, 'square', 0.04, 150),
    work: () => { hiss(0.09, 0.05, 1800, 700); tone(180, 0.07, 'triangle', 0.05, 120); },
    truck: () => { tone(392, 0.16, 'square', 0.04); tone(392, 0.22, 'square', 0.04, 0, 0.2); chime([784, 1047, 1319], 0.07, 0.07); },
    bus: () => { tone(330, 0.18, 'square', 0.045); tone(415, 0.18, 'square', 0.045); tone(330, 0.3, 'square', 0.045, 0, 0.24); tone(415, 0.3, 'square', 0.045, 0, 0.24); },
    count: () => tone(440, 0.25, 'square', 0.07), launch: () => { tone(880, 0.6, 'square', 0.07); hiss(5.5, 0.5, 200, 900); tone(60, 4, 'sawtooth', 0.12, 160); },
    moon: () => chime([523, 659, 784, 1047, 784, 1047, 1319, 1568], 0.12, 0.12),
    raccoon: () => { tone(900, 0.12, 'square', 0.05, 400); tone(700, 0.16, 'square', 0.05, 300, 0.12); }, tap: () => tone(700, 0.05, 'triangle', 0.06),
  };
  const last: Record<string, number> = {};
  return {
    unlock,
    play(k: keyof typeof SOUNDS) { const n = performance.now(); if (n - (last[k] ?? 0) < 45) return; last[k] = n; SOUNDS[k](); },
    close() { void ac?.close(); ac = null; },
  };
}

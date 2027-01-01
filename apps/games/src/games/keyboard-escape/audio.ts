// Keyboard Escape's sounds, made with Web Audio. The hub plays the music.
export function makeAudio(muted: () => boolean) {
  let ac: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null, rumble: GainNode | null = null, wind: GainNode | null = null;
  function unlock() {
    try {
      if (!ac) {
        ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // the boulder and the wind are always there, turned up when you need them
        const loop = (type: BiquadFilterType, f: number) => { const s = ac!.createBufferSource(), b = ac!.createBiquadFilter(), g = ac!.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; g.gain.value = 0; s.connect(b).connect(g).connect(out!); s.start(); return g; };
        rumble = loop('lowpass', 130); wind = loop('bandpass', 1100);
      }
      if (ac.state === 'suspended') void ac.resume();
    } catch { /* no sound here */ }
  }
  function tone(f: number, d: number, type: OscillatorType = 'sine', v = 0.1, to = 0, delay = 0) {
    if (!ac || !out || muted()) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(25, to), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.012, d / 4)); g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.03);
  }
  function hiss(d: number, v: number, f: number, to = f, delay = 0) {
    if (!ac || !out || !noise || muted()) return;
    const t = ac.currentTime + delay, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 0.9; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + d);
  }
  const chime = (n: number[], gap = 0.07, v = 0.09, type: OscillatorType = 'triangle') => n.forEach((f, i) => tone(f, 0.32, type, v, 0, i * gap));
  const clack = (v: number) => { hiss(0.035, v, 2600 + Math.random() * 900); tone(190 + Math.random() * 40, 0.05, 'triangle', v * 0.7, 90); };
  const SOUNDS = {
    key: () => clack(0.16), land: () => clack(0.34), jump: () => { clack(0.12); tone(330, 0.16, 'sine', 0.09, 620); }, cap: () => chime([988, 1319], 0.05, 0.08),
    stage: () => chime([523, 659, 784], 0.06, 0.09), esc: () => { clack(0.5); chime([523, 659, 784, 1047, 1319, 1568], 0.09, 0.12); }, out: () => { tone(420, 0.4, 'square', 0.06, 70); hiss(0.4, 0.2, 1400, 200); },
    sizzle: () => { hiss(0.7, 0.26, 3200, 700); tone(300, 0.35, 'sine', 0.13, 60); }, saved: () => chime([392, 784, 1175], 0.05, 0.1), chase: () => { tone(70, 0.9, 'sawtooth', 0.1, 45); hiss(0.8, 0.25, 260, 120); }, away: () => { hiss(0.9, 0.3, 900, 160); chime([659, 880], 0.1, 0.08); },
    boing: () => { tone(150, 0.42, 'sine', 0.24, 620); tone(300, 0.3, 'triangle', 0.08, 1100, 0.03); },
    slam: () => { hiss(0.16, 0.24, 700, 200); tone(95, 0.2, 'sine', 0.22, 40); }, click: () => { clack(0.28); tone(700, 0.07, 'triangle', 0.07, 1000); }, buy: () => chime([659, 988, 1319], 0.05, 0.1), no: () => tone(190, 0.18, 'square', 0.05, 130), tap: () => clack(0.2), start: () => chime([392, 523, 784], 0.07, 0.1, 'square'),
  };
  const last: Record<string, number> = {};
  return {
    unlock,
    play(k: keyof typeof SOUNDS) { const n = performance.now(); if (n - (last[k] ?? 0) < 45) return; last[k] = n; SOUNDS[k](); },
    /** 0 to 1 each: how close the boulder is, and how fast you go. */
    loops(boulder: number, speed: number) { if (!ac || !rumble || !wind) return; const m = muted() ? 0 : 1; rumble.gain.setTargetAtTime(m * boulder * 0.9, ac.currentTime, 0.08); wind.gain.setTargetAtTime(m * speed * 0.07, ac.currentTime, 0.1); },
    close() { void ac?.close(); ac = null; },
  };
}

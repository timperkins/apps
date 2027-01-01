// Snowball Town's sounds, made with Web Audio. The hub plays the music.
export function makeAudio(muted: () => boolean) {
  let ac: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null, rumble: GainNode | null = null, tilt: BiquadFilterNode | null = null;
  function unlock() {
    try {
      if (!ac) {
        ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // the crunch of rolling snow, always there and turned up while you move
        const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; tilt = ac.createBiquadFilter(); tilt.type = 'lowpass'; tilt.frequency.value = 500; rumble = ac.createGain(); rumble.gain.value = 0; s.connect(tilt).connect(rumble).connect(out); s.start();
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
    s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 0.8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + d);
  }
  const chime = (n: number[], gap = 0.08, v = 0.09, type: OscillatorType = 'triangle') => n.forEach((f, i) => tone(f, 0.35, type, v, 0, i * gap));
  let step = 0, lastPick = 0;
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];
  const SOUNDS = {
    // picking things up climbs a little tune while you keep going; big things thump
    pick: (size: number) => { const n = performance.now(); step = n - lastPick < 900 ? Math.min(8, step + 1) : 0; lastPick = n; tone(SCALE[step] * (size > 1.2 ? 0.5 : 1), 0.1, 'triangle', 0.08); if (size > 0.7) { tone(150 / size + 50, 0.22, 'sine', 0.22, 45); hiss(0.18, 0.1, 900, 300); } if (size > 2.5) { hiss(0.5, 0.3, 500, 120); chime([523, 659, 784], 0.05, 0.08); } },
    bump: () => { tone(160, 0.14, 'sine', 0.2, 60); hiss(0.1, 0.12, 700, 300); }, dash: () => hiss(0.4, 0.2, 500, 2600),
    over: () => { tone(220, 0.4, 'sine', 0.28, 50); hiss(0.5, 0.3, 1400, 200); chime([659, 784, 988, 1319], 0.06, 0.09); }, squashed: () => { tone(700, 0.6, 'square', 0.05, 90); hiss(0.6, 0.3, 1800, 160); },
    throw: () => { hiss(0.22, 0.13, 700, 2200); tone(300, 0.16, 'sine', 0.08, 620); }, splat: () => { hiss(0.2, 0.26, 1500, 350); tone(130, 0.14, 'sine', 0.18, 55); },
    ko: () => { hiss(0.9, 0.35, 900, 110); tone(260, 0.7, 'triangle', 0.13, 45); }, count: () => tone(440, 0.22, 'square', 0.06), go: () => chime([523, 784, 1047], 0.05, 0.1, 'square'),
    fight: () => { chime([262, 330, 392, 523, 659, 784], 0.11, 0.11); tone(65, 1.1, 'sawtooth', 0.08, 130); }, win: () => chime([523, 659, 784, 1047, 784, 1047, 1319, 1568], 0.12, 0.12), lose: () => chime([523, 494, 440, 392], 0.16, 0.08), tap: () => tone(700, 0.05, 'triangle', 0.06),
  };
  const last: Record<string, number> = {};
  return {
    unlock,
    play(k: keyof typeof SOUNDS, size = 1) { const n = performance.now(); if (n - (last[k] ?? 0) < 40) return; last[k] = n; SOUNDS[k](size); },
    /** 0 to 1: how fast you roll, and how big you are. */
    roll(v: number, r: number) { if (!ac || !rumble || !tilt) return; rumble.gain.setTargetAtTime(muted() ? 0 : v * 0.09, ac.currentTime, 0.08); tilt.frequency.setTargetAtTime(700 / (0.6 + r * 0.35), ac.currentTime, 0.2); },
    close() { void ac?.close(); ac = null; },
  };
}

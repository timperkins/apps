// Zero to King's sounds, made from tones (no files).
export function makeSounds(muted: () => boolean) {
  let ac: AudioContext | null = null;
  const last: Record<string, number> = {};
  const tone = (f: number, d: number, type: OscillatorType = 'sine', v = 0.07, slide = 0, delay = 0) => {
    if (!ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
  };
  const run = (n: number[], d: number, type: OscillatorType = 'triangle', v = 0.08) => n.forEach((f, i) => tone(f, d * 1.6, type, v, 0, i * d));
  const S: Record<string, () => void> = {
    coin: () => { tone(1180, 0.07, 'square', 0.03); tone(1580, 0.1, 'square', 0.03, 0, 0.06); },
    swing: () => tone(420, 0.12, 'triangle', 0.05, -260), bonk: () => tone(190, 0.12, 'square', 0.06, -90),
    catch: () => { tone(620, 0.07, 'triangle', 0.09); tone(930, 0.1, 'triangle', 0.09, 0, 0.06); }, pick: () => tone(760, 0.07, 'triangle', 0.05),
    throw: () => tone(300, 0.2, 'sine', 0.045, 320), splat: () => tone(160, 0.14, 'sawtooth', 0.035, -100),
    hit: () => { tone(230, 0.22, 'sawtooth', 0.09, -170); tone(90, 0.2, 'square', 0.06, -40); }, no: () => { tone(210, 0.12, 'square', 0.05); tone(160, 0.16, 'square', 0.05, 0, 0.11); },
    water: () => { for (let i = 0; i < 5; i++) tone(500 + Math.random() * 700, 0.09, 'sine', 0.05, 200, i * 0.05); }, talk: () => { tone(330, 0.07, 'triangle', 0.06, 60); tone(410, 0.08, 'triangle', 0.06, 40, 0.08); },
    good: () => run([523, 659, 784], 0.09), buy: () => run([660, 880], 0.08, 'square', 0.04), build: () => { tone(150, 0.1, 'square', 0.08, -40); tone(240, 0.1, 'square', 0.05, -40, 0.1); tone(180, 0.12, 'square', 0.07, -40, 0.2); },
    win: () => run([523, 659, 784, 1046, 1318], 0.11, 'triangle', 0.1), cheer: () => { run([784, 988, 1175, 1568], 0.08); for (let i = 0; i < 12; i++) tone(500 + Math.random() * 500, 0.16, 'triangle', 0.02, 200, 0.2 + i * 0.05); },
    horn: () => { tone(196, 0.35, 'sawtooth', 0.07); tone(262, 0.6, 'sawtooth', 0.07, 0, 0.36); }, door: () => { tone(200, 0.12, 'triangle', 0.08, 80); tone(320, 0.18, 'triangle', 0.07, 60, 0.12); },
    pig: () => { tone(150, 0.12, 'sawtooth', 0.06, 80); tone(130, 0.18, 'sawtooth', 0.06, 90, 0.16); }, chicken: () => { tone(700, 0.07, 'square', 0.04, 300); tone(620, 0.07, 'square', 0.04, 200, 0.1); tone(900, 0.18, 'square', 0.04, -300, 0.2); },
    show: () => run([392, 523, 659], 0.12), n0: () => tone(523, 0.25, 'triangle', 0.1), n1: () => tone(659, 0.25, 'triangle', 0.1), n2: () => tone(784, 0.25, 'triangle', 0.1), n3: () => tone(1046, 0.25, 'triangle', 0.1),
  };
  return {
    unlock() { try { ac ??= new AudioContext(); if (ac.state === 'suspended') void ac.resume(); } catch { /* no sound here */ } },
    play(id: string) { const now = performance.now(); if (muted() || !ac || now - (last[id] ?? -99) < 45) return; last[id] = now; S[id]?.(); },
    close() { void ac?.close(); ac = null; },
  };
}

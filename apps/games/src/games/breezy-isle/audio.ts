// Breezy Isle sounds: soft plucks on a happy scale, made with Web Audio.
let ac: AudioContext | null = null;
let muted = localStorage.getItem('breezy-isle-muted') === '1';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // major pentatonic

function ctx() {
  if (!ac) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

function note(semi: number, when: number, dur: number, type: OscillatorType, vol: number) {
  const a = ctx();
  if (!a || muted) return;
  const t0 = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = 440 * Math.pow(2, (semi - 9) / 12);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/** A little plip when something is placed. `n` picks the note. */
export function plop(n: number) {
  note(SCALE[((n % SCALE.length) + SCALE.length) % SCALE.length], 0, 0.35, 'triangle', 0.18);
  note(SCALE[((n % SCALE.length) + SCALE.length) % SCALE.length] + 12, 0, 0.12, 'sine', 0.06);
}

export function swish() {
  note(-5, 0, 0.18, 'sine', 0.12);
  note(-8, 0.05, 0.18, 'sine', 0.1);
}

export function chime() {
  [0, 4, 7, 12, 16].forEach((s, i) => note(s + 12, i * 0.09, 0.6, 'triangle', 0.14));
}

export function isMuted() { return muted; }
export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem('breezy-isle-muted', m ? '1' : '0'); } catch { /* ignore */ }
}

// Soft wind-chime sounds made with Web Audio, no files needed.
let ctx: AudioContext | null = null;
let muted = false;
try { muted = localStorage.getItem('skystitch-muted') === '1'; } catch { /* private mode */ }

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem('skystitch-muted', m ? '1' : '0'); } catch { /* ignore */ }
}

export function unlockAudio() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

// C major pentatonic, so every note sounds nice next to every other one.
const NOTES = [392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];

function bell(freq: number, delay = 0, vol = 0.12, dur = 1.6) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  for (const [mult, v] of [[1, 1], [2.01, 0.25], [3, 0.08]] as const) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur / mult);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

/** A chime that climbs higher with each line you find. */
export function chime(step: number) {
  bell(NOTES[Math.min(step, NOTES.length - 1)]);
}

export function tap() {
  bell(1568, 0, 0.03, 0.4);
}

export function nope() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(260, t);
  o.frequency.exponentialRampToValueAtTime(200, t + 0.25);
  g.gain.setValueAtTime(0.06, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + 0.35);
}

export function finish() {
  [523.3, 659.3, 784, 1046.5, 1318.5, 1568].forEach((f, i) => bell(f, i * 0.12, 0.1, 2.4));
}

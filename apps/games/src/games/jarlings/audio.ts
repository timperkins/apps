// Tiny made-up sound effects (Web Audio beeps), no sound files needed.
export type Sound = 'step' | 'bump' | 'encounter' | 'hit' | 'superHit' | 'weakHit' | 'miss' | 'faint' | 'jar' | 'wobble' | 'caught' | 'escape' | 'levelUp' | 'heal' | 'buy' | 'tap' | 'win' | 'lose' | 'evolve';

const MUTE_KEY = 'jarlings-muted';
let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.08, delay = 0, slideTo?: number) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function notes(list: number[], step: number, type: OscillatorType = 'square', vol = 0.07) {
  list.forEach((f, i) => tone(f, step * 1.3, type, vol, i * step));
}

export function play(s: Sound) {
  switch (s) {
    case 'step': return tone(180, 0.03, 'triangle', 0.03);
    case 'bump': return tone(90, 0.08, 'square', 0.05);
    case 'tap': return tone(660, 0.05, 'square', 0.04);
    case 'encounter': return notes([392, 523, 392, 523, 659, 784], 0.07);
    case 'hit': return tone(220, 0.15, 'sawtooth', 0.09, 0, 80);
    case 'superHit': tone(330, 0.2, 'sawtooth', 0.1, 0, 60); return tone(660, 0.12, 'square', 0.06, 0.05, 200);
    case 'weakHit': return tone(160, 0.1, 'triangle', 0.08, 0, 100);
    case 'miss': return tone(500, 0.15, 'sine', 0.06, 0, 900);
    case 'faint': return tone(440, 0.6, 'triangle', 0.09, 0, 60);
    case 'jar': return tone(300, 0.25, 'sine', 0.08, 0, 900);
    case 'wobble': return tone(240, 0.08, 'triangle', 0.07);
    case 'caught': return notes([523, 659, 784, 1047], 0.09);
    case 'escape': return notes([400, 300], 0.1);
    case 'levelUp': return notes([523, 659, 784, 659, 1047], 0.08, 'triangle', 0.09);
    case 'heal': return notes([392, 523, 659, 784, 1047], 0.09, 'sine', 0.09);
    case 'buy': return notes([880, 1320], 0.05);
    case 'win': return notes([523, 523, 523, 659, 784, 659, 784, 1047], 0.11, 'triangle', 0.1);
    case 'lose': return notes([392, 349, 330, 262], 0.18, 'triangle', 0.09);
    case 'evolve': return notes([262, 330, 392, 523, 659, 784, 1047, 1319], 0.1, 'sine', 0.1);
  }
}

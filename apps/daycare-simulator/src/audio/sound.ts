// Every sound is synthesized with the Web Audio API: no files. The ambient noises (phone,
// crying, flies, delivery truck) get louder and faster the longer their chore is ignored.
import { isDirty } from '../game/actions';
import type { GameEvent, GameState } from '../game/types';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('daycare-muted') === '1';

// Must be called from a tap or click; browsers keep audio locked until then.
export function unlockAudio(): void {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function setMuted(value: boolean): void {
  muted = value;
  localStorage.setItem('daycare-muted', value ? '1' : '0');
  if (master) master.gain.value = value ? 0 : 0.9;
}

export function isMuted(): boolean {
  return muted;
}

function audio(): AudioContext | null {
  return ctx && master && ctx.state === 'running' ? ctx : null;
}

function tone(freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'sine', endFreq?: number) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.015);
  g.gain.setValueAtTime(vol, start + Math.max(0.02, dur - 0.04));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(master!);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function noise(start: number, dur: number, vol: number, filterFreq = 1200) {
  const ac = audio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master!);
  src.start(start);
}

// An old-fashioned bell phone: two close tones warbling at 20 Hz.
function ring(start: number, dur: number, vol: number) {
  const ac = audio();
  if (!ac) return;
  const g = ac.createGain();
  g.gain.value = 0;
  const lfo = ac.createOscillator();
  lfo.frequency.value = 20;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = vol;
  lfo.connect(lfoGain).connect(g.gain);
  for (const f of [440, 480]) {
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f * 2;
    o.connect(g);
    o.start(start);
    o.stop(start + dur);
  }
  g.connect(master!);
  lfo.start(start);
  lfo.stop(start + dur);
}

// "Waaah": a sawtooth through a vowel-ish band-pass, pitch rising then falling.
function cry(start: number, intensity: number) {
  const ac = audio();
  if (!ac) return;
  const dur = 0.5 + Math.random() * 0.4;
  const base = 420 + Math.random() * 160 + intensity * 120;
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(base * 0.8, start);
  o.frequency.linearRampToValueAtTime(base * 1.35, start + dur * 0.3);
  o.frequency.linearRampToValueAtTime(base * 0.7, start + dur);
  const vib = ac.createOscillator();
  vib.frequency.value = 7 + Math.random() * 4;
  const vibGain = ac.createGain();
  vibGain.gain.value = 18;
  vib.connect(vibGain).connect(o.frequency);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1100 + intensity * 500;
  f.Q.value = 2.2;
  const g = ac.createGain();
  const vol = 0.05 + intensity * 0.09;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.06);
  g.gain.setValueAtTime(vol, start + dur - 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(f).connect(g).connect(master!);
  o.start(start);
  vib.start(start);
  o.stop(start + dur + 0.05);
  vib.stop(start + dur + 0.05);
}

let buzz: { osc: OscillatorNode; gain: GainNode; lfo: OscillatorNode } | null = null;

function setBuzz(level: number) {
  const ac = audio();
  if (!ac) return;
  if (!buzz) {
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 170;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 3.3;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 40;
    lfo.connect(lfoGain).connect(osc.frequency);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const gain = ac.createGain();
    gain.gain.value = 0;
    osc.connect(f).connect(gain).connect(master!);
    osc.start();
    lfo.start();
    buzz = { osc, gain, lfo };
  }
  buzz.gain.gain.setTargetAtTime(Math.min(0.06, level * 0.02), ac.currentTime, 0.3);
}

const EVENT_SOUNDS: Record<string, () => void> = {
  fed: () => chime([660, 880]),
  calmed: () => chime([784, 988], 0.07),
  changed: () => chime([523, 659, 784]),
  nap: () => chime([784, 659, 523, 392], 0.12, 'triangle'),
  clean: () => chime([1200], 0.05),
  bottle: () => chime([880, 1320], 0.07),
  bin: () => tone(300, now(), 0.08, 0.08, 'square', 150),
  call: () => tone(900, now(), 0.06, 0.06, 'square'),
  unpacked: () => chime([523, 784, 1046]),
  pickup: () => chime([659, 784]),
  dropoff: () => tone(200, now(), 0.15, 0.1, 'triangle', 120),
  burnt: () => {
    for (let i = 0; i < 6; i++) tone(3100, now() + i * 0.22, 0.12, 0.08, 'square');
  },
  woken: () => {
    const t = now();
    cry(t, 1);
    cry(t + 0.5, 1);
  },
  blowout: () => {
    noise(now(), 0.5, 0.5, 300);
    tone(90, now(), 0.4, 0.15, 'sawtooth', 50);
  },
  leak: () => noise(now(), 0.18, 0.15, 500),
  spit: () => noise(now(), 0.2, 0.2, 800),
  angry: () => tone(220, now(), 0.35, 0.1, 'sawtooth', 150),
  impatient: () => {
    const t = now();
    for (const d of [0, 0.32]) {
      tone(392, t + d, 0.25, 0.07, 'square');
      tone(494, t + d, 0.25, 0.05, 'square');
    }
  },
  stormed: () => {
    noise(now(), 0.25, 0.8, 400);
    tone(60, now(), 0.3, 0.3, 'sine', 40);
  },
  missed: () => tone(1400, now(), 0.4, 0.06, 'sine'),
  taunt: () => {
    const t = now();
    [784, 659, 880, 784, 659].forEach((f, i) => tone(f, t + i * 0.13, 0.12, 0.06, 'triangle'));
  },
  delivery: () => {
    const t = now();
    for (let i = 0; i < 4; i++) tone(1000, t + i * 0.5, 0.25, 0.06, 'square');
  },
  nope: () => tone(160, now(), 0.25, 0.1, 'square'),
  arrive: () => {
    const t = now();
    tone(659, t, 0.25, 0.05, 'sine');
    tone(523, t + 0.25, 0.4, 0.05, 'sine');
  },
  open: () => chime([392, 523, 659, 784], 0.1, 'square'),
  review: () => {
    const t = now();
    for (let i = 0; i < 12; i++) noise(t + i * 0.06, 0.05, 0.25, 2000);
  },
  won: () => chime([523, 659, 784, 1046, 784, 1046], 0.16, 'square'),
  closed: () => {
    const t = now();
    [392, 370, 349, 330].forEach((f, i) =>
      tone(f, t + i * 0.45, i === 3 ? 1.2 : 0.42, 0.1, 'sawtooth', i === 3 ? 300 : undefined),
    );
  },
  steal: () => tone(500, now(), 0.1, 0.07, 'triangle', 900),
  glass: () => {
    // A crash, then tinkling shards.
    const t = now();
    noise(t, 0.35, 0.5, 4000);
    for (let i = 0; i < 9; i++)
      tone(2200 + Math.random() * 2600, t + 0.08 + i * 0.05 + Math.random() * 0.04, 0.12, 0.04, 'triangle');
  },
};

const now = () => (ctx ? ctx.currentTime : 0);

function chime(freqs: number[], step = 0.09, type: OscillatorType = 'triangle') {
  const t = now();
  freqs.forEach((f, i) => tone(f, t + i * step, step * 1.6, 0.08, type));
}

export function playEvent(e: GameEvent, myId: string) {
  // Personal confirmations only play for the player who did the thing.
  if (['clean', 'bin', 'bottle', 'nope'].includes(e.kind) && e.pid && e.pid !== myId) return;
  EVENT_SOUNDS[e.kind]?.();
}

// Ambient scheduler, called every animation frame with the newest state.
let nextRing = 0;
let ringBurst = 0;
const nextCry = new Map<number, number>();
let nextTruck = 0;

export function ambient(s: GameState) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  if (s.phase !== 'day') {
    setBuzz(0);
    return;
  }

  // Phone: ring-ring... pause, with the pause shrinking and the volume growing.
  if (s.phone.ringing && t >= nextRing) {
    const age = s.phone.age;
    const vol = Math.min(0.16, 0.05 + age * 0.006);
    ring(t, 0.4, vol);
    ringBurst += 1;
    if (ringBurst % 2 === 1) nextRing = t + 0.6;
    else nextRing = t + Math.max(0.25, 2.2 - age * 0.1);
  }
  if (!s.phone.ringing) ringBurst = 0;

  // Crying babies, loudest first, at most four at once.
  const crying = s.babies
    .filter((b) => b.cry > 0.25 && !b.asleep)
    .sort((a, b) => b.cry - a.cry)
    .slice(0, 4);
  for (const b of crying) {
    const due = nextCry.get(b.id) ?? 0;
    if (t >= due) {
      cry(t, b.cry);
      nextCry.set(b.id, t + 0.7 + (1 - b.cry) * 2.5 + Math.random() * 0.6);
    }
  }

  // Flies around overdue diapers.
  let stink = 0;
  for (const b of s.babies) if (isDirty(b) && b.dirtySince >= 0) stink += Math.min(2, (s.t - b.dirtySince) / 20);
  setBuzz(stink);

  // The delivery truck keeps backing up until someone unpacks the box.
  if (s.crate.present && t >= nextTruck) {
    tone(1000, t, 0.25, Math.min(0.08, 0.03 + s.crate.age * 0.002), 'square');
    nextTruck = t + Math.max(0.5, 1.2 - s.crate.age * 0.01);
  }
}

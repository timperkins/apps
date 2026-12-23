// The living flags (Tim's pick, "the flag is alive"): run with one and it wakes up and screams, and the other team sees
// exactly where you are. Tiptoe and it stays asleep. No DOM here, so the host's rules and the tests can use it.

/** Tiptoeing never goes faster than this (tiles a second). */
export const TIPTOE_SPEED = 2.1;
/** Faster than this shakes the flag awake. */
const SHAKY = 2.6;
/** Seconds of running until it screams, and of tiptoeing until it nods off again. */
const WAKE_SECS = 2.2, SLEEP_SECS = 2.6;
/** Once it's screaming it keeps going until it has calmed down this much. */
const CALM = 0.4;

/** What every flag knows about itself. */
export interface Mood {
  /** 0 fast asleep, 1 wide awake. */ wake: number;
  /** Screaming right now. */ loud: boolean;
  /** Screamed at least once since it was picked up. */ screamed: boolean;
}
export const asleep = (): Mood => ({ wake: 0, loud: false, screamed: false });

/** How a carried flag's mood changes. Returns true the moment it starts to scream. */
export function shake(m: Mood, speed: number, dt: number) {
  m.wake = Math.max(0, Math.min(1, m.wake + (speed > SHAKY ? dt / WAKE_SECS : -dt / SLEEP_SECS)));
  if (!m.loud && m.wake >= 1) { m.loud = true; m.screamed = true; return true; }
  if (m.loud && m.wake <= CALM) m.loud = false;
  return false;
}

/** How fast somebody is really going, worked out from where they were a moment ago (friends' spots arrive in little jumps). */
export class Speedo {
  private at = new Map<number, { x: number; y: number; d: number; t: number; v: number }>();
  read(id: number, x: number, y: number, t: number) {
    const o = this.at.get(id);
    if (!o || t - o.t > 1) { this.at.set(id, { x, y, d: 0, t, v: 0 }); return 0; }
    // add up the whole path, so running in circles counts as running
    o.d += Math.hypot(x - o.x, y - o.y); o.x = x; o.y = y;
    if (t - o.t >= 0.25) { o.v = o.d / (t - o.t); o.d = 0; o.t = t; }
    return o.v;
  }
  forget(id: number) { this.at.delete(id); }
}

export const SCREAMS = ['HELP! I\'m being stolen!', 'STRANGER! STRANGER!', 'PUT ME DOWN!', 'I want my pole!', 'THIEF! OVER HERE!', 'I get FLAG-SICK!', 'My team will hear about this!'];
const SLEEPY = ['zzz…', 'five more minutes…', 'zzz… cookies…', 'mmm… breezy…'];
const STIRRING = ['huh? what?', 'who\'s there?', 'why so bumpy?'];
const DROPPED = ['Ow.', 'Hello? Anybody?', 'I live here now.', 'Pick me up!'];
/** What a flag is saying. `n` changes slowly, so it doesn't chatter. */
export function says(m: Mood, carried: boolean, home: boolean, n: number) {
  const pick = (l: string[]) => l[Math.abs(n) % l.length];
  if (carried) return m.loud ? pick(SCREAMS) : m.wake > 0.5 ? pick(STIRRING) : pick(SLEEPY);
  return home ? '' : pick(DROPPED);
}

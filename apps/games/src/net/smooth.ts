// Shared netcode for the "host runs the real game" multiplayer games (Snatchlings, H&S, Stick Man Wars, ...).
//
// Why friends saw lag: every friend drew only what the host last sent. Your own moves made a full round trip
// (your input -> host -> next snapshot -> you) before you saw them, snapshots rode an ordered, reliable channel
// (one lost packet froze everything behind it until it was resent), and the drawing slid between the last two
// snapshots by when they *arrived*, so any wobble in the network showed up as stutter.
//
// The fix, in four parts, all here:
// 1. Fast lane: snapshots and inputs go on a second, unordered channel that never resends (FAST_CHANNEL).
//    A late snapshot is useless anyway; the next one replaces it.
// 2. Inputs: friends stamp every tick's input with a number and resend the last few each packet (InputSender),
//    so a lost packet costs nothing. The host applies them one per tick (InputQueue) and tells the friend
//    the number of the last one it used.
// 3. Prediction: a friend moves their own player right away with the game's own movement code, and when a
//    snapshot says where the host had them after input N, shifts by the difference and eases it away (Predictor).
// 4. Snapshot buffer: everyone else is drawn a little in the past (about two snapshots) on the host's clock,
//    between the two snapshots around that moment (SnapBuffer). Wobbly arrival times no longer show.
//
// Testing without a real network: add ?lag=80&jitter=30&loss=3 to the address (one way delay in ms, extra random
// delay in ms, percent of packets lost) on any device to feel a bad connection. scripts/netsim.ts measures it.

export const FAST_CHANNEL: RTCDataChannelInit = { ordered: false, maxRetransmits: 0 };
/** Fast lane messages bigger than this go on the reliable channel: losing any piece of a big one loses all of it. */
export const FAST_MAX = 12000;

const nowS = () => performance.now() / 1000;

// ---------- snapshot buffer ----------

export interface Sample<T> {
  /** The snapshots either side of the moment being drawn, and how far (0 to 1) between them it is. */
  a: T;
  b: T;
  f: number;
  /** The newest snapshot, for things that should not lag (scores, buttons). */
  latest: T;
  /** The host time being drawn. */
  t: number;
}

export class SnapBuffer<T> {
  private snaps: { t: number; s: T }[] = [];
  /** Host time minus local time, taken from the quickest recent arrival. */
  private offset = NaN;
  private late = 0.02;
  private interval = 0.05;
  private renderT = NaN;
  private lastAt = 0;
  /** How far in the past things are drawn, in seconds. Adapts to the connection. */
  delay = 0.1;

  constructor(private minDelay = 0.05, private maxDelay = 0.35) {}

  /** Add a snapshot stamped with the host's game time `t` (seconds). Late or repeated ones are ignored. */
  push(t: number, s: T, at = nowS()): boolean {
    const last = this.snaps[this.snaps.length - 1];
    if (last && t <= last.t) return false;
    if (last) this.interval += (Math.min(0.5, t - last.t) - this.interval) * 0.1;
    const o = t - at;
    if (Number.isNaN(this.offset) || o > this.offset) this.offset = o;
    else this.offset -= 0.0005; // let go slowly, so one lucky quick packet doesn't pin it
    const lateBy = this.offset - o;
    // rises fast, falls slow, so the buffer grows at the first sign of trouble
    this.late += (lateBy - this.late) * (lateBy > this.late ? 0.3 : 0.02);
    this.delay = Math.max(this.minDelay, Math.min(this.maxDelay, this.interval * 1.1 + this.late * 1.5 + 0.01));
    this.snaps.push({ t, s });
    if (this.snaps.length > 64) this.snaps.splice(0, this.snaps.length - 64);
    return true;
  }

  get size() {
    return this.snaps.length;
  }

  /** What to draw now. */
  sample(at = nowS()): Sample<T> | null {
    const n = this.snaps.length;
    if (!n) return null;
    const target = at + this.offset - this.delay;
    if (Number.isNaN(this.renderT) || Math.abs(target - this.renderT) > 0.3) this.renderT = target;
    else {
      // the drawing clock runs at real speed and is nudged toward the target, so it never jumps
      const dt = Math.max(0, at - this.lastAt);
      this.renderT += dt + (target - this.renderT) * Math.min(1, dt * 4);
    }
    this.lastAt = at;
    const t = this.renderT, latest = this.snaps[n - 1].s;
    if (t >= this.snaps[n - 1].t) return { a: latest, b: latest, f: 0, latest, t };
    if (t <= this.snaps[0].t) return { a: this.snaps[0].s, b: this.snaps[0].s, f: 0, latest, t };
    let i = n - 2;
    while (i > 0 && this.snaps[i].t > t) i--;
    const A = this.snaps[i], B = this.snaps[i + 1];
    // keep a little history behind the drawing point
    if (i > 4) this.snaps.splice(0, i - 4);
    return { a: A.s, b: B.s, f: (t - A.t) / (B.t - A.t), latest, t };
  }
}

export const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/** Eases between two lists of things that carry an id. Things only in `b` are drawn as they are in `b`. */
export function lerpById<E>(a: E[], b: E[], f: number, id: (e: E) => unknown, mix: (from: E, to: E, f: number) => E): E[] {
  const old = new Map(a.map((e) => [id(e), e]));
  return b.map((e) => {
    const o = old.get(id(e));
    return o ? mix(o, e, f) : e;
  });
}

// ---------- inputs ----------

export type Stamped<I> = [seq: number, input: I];

/** Friend side: numbers each tick's input and keeps the recent ones to resend. */
export class InputSender<I> {
  seq = 0;
  private recent: Stamped<I>[] = [];
  constructor(private keep = 8) {}

  /** Record this tick's input and get its number. */
  push(input: I): number {
    this.recent.push([++this.seq, input]);
    if (this.recent.length > this.keep) this.recent.shift();
    return this.seq;
  }

  /** The inputs to send now: the newest few, so a lost packet is covered by the next. */
  packet(): Stamped<I>[] {
    return this.recent.slice();
  }
}

/**
 * Host side, one per friend: hands out one input per game tick, in order. Inputs arrive in clumps, so it keeps
 * a small cushion (a few ticks, more if they keep running out) and replays every input exactly as the friend
 * pressed it, which is what lets the friend's own prediction line up with the host.
 *
 * `idle` turns an input into "stand still, keep holding the buttons": used for a tick with no input to hand
 * out, so the friend waits a tick on the host instead of walking a step their own screen never took.
 * After `maxIdle` such ticks in a row (the friend's connection has stalled) the last input carries on instead.
 */
export class InputQueue<I> {
  /** Number of the last input used: send it back to the friend in each snapshot. */
  ack = 0;
  /** How many inputs to have waiting before using them. */
  cushion = 2;
  private q: Stamped<I>[] = [];
  private newest = 0;
  private waiting = true;
  private calm = 0;
  private idleRun = 0;
  constructor(public current: I, private idle: (last: I) => I = (last) => last, private maxCushion = 10, private maxIdle = 15) {}

  receive(list: Stamped<I>[]) {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!Array.isArray(item) || typeof item[0] !== 'number' || item[0] <= this.newest) continue;
      this.newest = item[0];
      this.q.push(item);
    }
  }

  /** The input for one host tick. If they've run out, the last one carries on while the cushion refills. */
  next(): I {
    if (this.waiting) {
      if (this.q.length < this.cushion) return this.wait();
      this.waiting = false;
    }
    // far more than the cushion waiting (the friend's clock runs fast, or a hiccup cleared): drop one to catch up
    if (this.q.length > this.cushion * 2 + 2) this.q.shift();
    const n = this.q.shift();
    if (!n) {
      this.cushion = Math.min(this.maxCushion, this.cushion + 1);
      this.waiting = true;
      this.calm = 0;
      return this.wait();
    }
    this.idleRun = 0;
    // a long calm spell: try a smaller cushion
    if (++this.calm > 600 && this.cushion > 1) {
      this.cushion--;
      this.calm = 0;
    }
    this.current = n[1];
    this.ack = n[0];
    return this.current;
  }

  private wait(): I {
    return ++this.idleRun > this.maxIdle ? this.current : this.idle(this.current);
  }
}

// ---------- prediction ----------

/** Friend side: keeps your own player where your inputs put it, corrected gently by the host. */
export class Predictor {
  private hist: { seq: number; x: number; y: number }[] = [];
  /** Drawn on top of the predicted position and eased to zero, so a correction glides instead of snapping. */
  ox = 0;
  oy = 0;
  /** Corrections bigger than this (a knock back, a respawn) snap straight there. */
  constructor(private snapDist = 120) {}

  /** After moving your player for input `seq`, note where it ended up. */
  record(seq: number, x: number, y: number) {
    this.hist.push({ seq, x, y });
    if (this.hist.length > 240) this.hist.shift();
  }

  /**
   * The host had you at (sx, sy) after input `ack`. Give your current predicted position; get it back corrected.
   * Inputs the host hasn't used yet stay applied on top.
   */
  reconcile(ack: number, sx: number, sy: number, x: number, y: number): { x: number; y: number } {
    // the host hasn't reached the inputs you've noted yet (it hasn't used any, or you just reset): wait
    if (this.hist.length && ack < this.hist[0].seq) return { x, y };
    while (this.hist.length && this.hist[0].seq < ack) this.hist.shift();
    const h = this.hist[0];
    let ex: number, ey: number;
    if (h && h.seq === ack) {
      ex = sx - h.x;
      ey = sy - h.y;
    } else {
      // nothing to compare with (nothing noted yet, or way behind): go where the host says
      this.hist.length = 0;
      ex = sx - x;
      ey = sy - y;
    }
    const d = Math.hypot(ex, ey);
    if (d < 0.01) return { x, y };
    for (const e of this.hist) {
      e.x += ex;
      e.y += ey;
    }
    if (d > this.snapDist) {
      this.ox = 0;
      this.oy = 0;
    } else {
      this.ox -= ex;
      this.oy -= ey;
    }
    return { x: x + ex, y: y + ey };
  }

  /** Call once a frame. */
  ease(dt: number) {
    const k = Math.exp(-dt * 10);
    this.ox *= k;
    this.oy *= k;
  }

  reset() {
    this.hist.length = 0;
    this.ox = 0;
    this.oy = 0;
  }
}

// ---------- pretend bad network, for testing ----------

export interface LagOpts {
  /** One way delay, ms. */
  ms: number;
  /** Extra random delay, 0 to this many ms. */
  jitter: number;
  /** Chance a packet is lost, 0 to 1. */
  loss: number;
}

/** ?lag=80&jitter=30&loss=3 in the address. */
export function lagFromUrl(): LagOpts | null {
  if (typeof location === 'undefined') return null;
  const q = new URLSearchParams(location.search);
  const ms = Number(q.get('lag'));
  if (!q.has('lag') || !(ms >= 0)) return null;
  return { ms, jitter: Number(q.get('jitter')) || 0, loss: Math.min(0.5, (Number(q.get('loss')) || 0) / 100) };
}

/**
 * When a packet sent at `sendAt` (ms) arrives, or null if it's lost. A reliable, ordered channel never loses
 * one: it resends it (about a round trip plus a few packets later) and holds back everything behind it.
 */
export class LagLine {
  private lastDeliver = 0;
  constructor(private o: LagOpts, private reliable: boolean, private rand = Math.random) {}

  deliverAt(sendAt: number): number | null {
    let d = this.o.ms + this.rand() * this.o.jitter;
    if (this.rand() < this.o.loss) {
      if (!this.reliable) return null;
      d += 2 * this.o.ms + 100 + this.rand() * this.o.jitter;
    }
    if (!this.reliable) return sendAt + d;
    this.lastDeliver = Math.max(this.lastDeliver, sendAt + d);
    return this.lastDeliver;
  }
}

/** Wraps a message handler so messages arrive as if over a bad network (only when ?lag= is set). */
export function lagged<T>(deliver: (m: T) => void, reliable: boolean): (m: T) => void {
  const o = lagFromUrl();
  if (!o) return deliver;
  const line = new LagLine(o, reliable);
  return (m) => {
    const now = performance.now();
    const at = line.deliverAt(now);
    if (at !== null) setTimeout(() => deliver(m), at - now);
  };
}

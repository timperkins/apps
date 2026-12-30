// Castle Wars 2 player (Tim: "CASTLE WARS 2 PLAYER !"): two friends each bring the castle they built and battle live.
// The player who asked runs the real battle (the physics) and sends what it looks like about 15 times a second.
// The other player sees the same battle turned around, so their own castle is on the left, and sends their shots back.
// No DOM here, so the check script can play a duel headless.
import { Vec2 } from 'planck';
import { WEAPONS, type Design, type WeaponKind } from './data';
import { Battle, type Shot, type SimEvent, type Side } from './sim';

const KINDS: WeaponKind[] = ['cannon', 'catapult', 'mortar'];

/** Everything the friend needs to draw the battle right now. */
export interface Snap {
  id: number; // which duel
  t: number; // battle time
  w: number; // winner, -1 while the battle goes on
  p: number[]; // 5 numbers per part: x, y (cm), angle (milliradians), hp (-1 = gone), reload (tenths)
  s: number[]; // 5 numbers per shot: id, kind, x, y (cm), angle (centiradians)
  e: { n: number; ev: SimEvent }[]; // recent things that happened (sparks, booms, sounds)
}

/** The host's side of a duel: wraps the real battle and remembers recent events to pass on. */
export class DuelHost {
  battle: Battle;
  private seq = 0;
  private recent: { n: number; at: number; ev: SimEvent }[] = [];

  constructor(public id: number, mine: Design, mineW: number, theirs: Design, theirsW: number, seed: number) {
    this.battle = new Battle(mine, mineW, theirs, theirsW, 0, seed);
    this.battle.duel = true;
  }

  /** Call with the events the battle made this frame (before they're drawn). */
  remember(evs: SimEvent[]) {
    const now = this.battle.time;
    for (const ev of evs) this.recent.push({ n: ++this.seq, at: now, ev });
    this.recent = this.recent.filter((r) => now - r.at < 1.2).slice(-40);
  }

  snap(): Snap {
    const b = this.battle;
    const p: number[] = [];
    for (const q of b.parts) {
      if (q.gone || q.dead) { p.push(0, 0, 0, -1, 0); continue; }
      const pos = q.body.getPosition();
      p.push(Math.round(pos.x * 100), Math.round(pos.y * 100), Math.round(q.body.getAngle() * 1000), Math.max(0, Math.round(q.hp)), Math.max(0, Math.round(q.reload * 10)));
    }
    const s: number[] = [];
    for (const sh of b.shots) {
      const pos = sh.body.getPosition();
      s.push(sh.id, KINDS.indexOf(sh.kind), Math.round(pos.x * 100), Math.round(pos.y * 100), Math.round(sh.body.getAngle() * 100));
    }
    return { id: this.id, t: Math.round(b.time * 100) / 100, w: b.over ? b.winner ?? 1 : -1, p, s, e: this.recent.map((r) => ({ n: r.n, ev: r.ev })) };
  }

  /** The friend fired: `i` is the weapon's place in the host's part list, `angle` as the friend saw it. */
  friendFires(i: number, angle: number, power: number) {
    const part = this.battle.parts[i];
    if (!part || part.side !== 1 || !Number.isFinite(angle) || !Number.isFinite(power)) return false;
    return this.battle.fire(part, Math.PI - angle, Math.max(0, Math.min(1, power)));
  }
}

interface Ghost { id: number; kind: WeaponKind; x: number; y: number; a: number; trail: { x: number; y: number }[] }

/** The friend's side: a copy of the battle that never runs its own physics, only follows the host's snaps. */
export class DuelGuest {
  battle: Battle;
  /** How many parts the host's castle has (they come first in the host's list). */
  private nHost: number;
  private nMine: number;
  private target: { x: number; y: number; a: number }[] = [];
  private seen = 0;
  private ghosts = new Map<number, Ghost>();
  lastSnapAt = 0;

  constructor(public id: number, mine: Design, mineW: number, host: Design, hostW: number, seed: number) {
    this.battle = new Battle(mine, mineW, host, hostW, 0, seed);
    this.battle.duel = true;
    this.nMine = mine.length;
    this.nHost = host.length;
    this.target = this.battle.parts.map((q) => {
      const pos = q.body.getPosition();
      return { x: pos.x, y: pos.y, a: q.body.getAngle() };
    });
  }

  /** My part number for the host's part number. */
  mine(i: number) {
    return i < this.nHost ? this.nMine + i : i - this.nHost;
  }
  /** The host's part number for one of my parts. */
  hostIndex(myIndex: number) {
    return myIndex < this.nMine ? this.nHost + myIndex : myIndex - this.nMine;
  }

  apply(s: Snap, now: number) {
    if (s.id !== this.id || !Array.isArray(s.p)) return;
    this.lastSnapAt = now;
    const b = this.battle, W = b.fieldW;
    b.time = s.t;
    const n = Math.min(this.nHost + this.nMine, Math.floor(s.p.length / 5));
    for (let i = 0; i < n; i++) {
      const q = b.parts[this.mine(i)];
      if (!q) continue;
      const hp = s.p[i * 5 + 3];
      if (hp < 0) {
        if (!q.dead) { q.dead = true; q.gone = true; b.broken[q.side]++; }
        continue;
      }
      if (hp < q.hp - 0.5) q.hurtT = 0;
      q.hp = hp;
      q.reload = s.p[i * 5 + 4] / 10;
      this.target[this.mine(i)] = { x: W - s.p[i * 5] / 100, y: s.p[i * 5 + 1] / 100, a: -s.p[i * 5 + 2] / 1000 };
    }
    // shots
    const alive = new Set<number>();
    for (let i = 0; i + 4 < s.s.length; i += 5) {
      const id = s.s[i];
      alive.add(id);
      const x = W - s.s[i + 2] / 100, y = s.s[i + 3] / 100, a = -s.s[i + 4] / 100;
      const g = this.ghosts.get(id) ?? { id, kind: KINDS[s.s[i + 1]] ?? 'cannon', x, y, a, trail: [] };
      const last = g.trail[g.trail.length - 1];
      if (!last || Math.hypot(last.x - x, last.y - y) > 0.3) { g.trail.push({ x, y }); if (g.trail.length > 14) g.trail.shift(); }
      g.x = x; g.y = y; g.a = a;
      this.ghosts.set(id, g);
    }
    for (const id of [...this.ghosts.keys()]) if (!alive.has(id)) this.ghosts.delete(id);
    b.shots = [...this.ghosts.values()].map((g) => ({
      id: g.id, side: 0, kind: g.kind, age: 0, slow: 0, dead: false, trail: g.trail,
      body: { getPosition: () => ({ x: g.x, y: g.y }), getAngle: () => g.a },
    }) as unknown as Shot);
    // things that happened, turned around
    for (const { n: seq, ev } of s.e ?? []) {
      if (seq <= this.seen) continue;
      this.seen = seq;
      b.events.push(flip(ev, W));
    }
    if (s.w >= 0 && !b.over) b.end((1 - s.w) as Side);
  }

  /** Slide every piece toward where the host says it is. */
  ease(dt: number) {
    const k = 1 - Math.exp(-dt * 18);
    this.battle.parts.forEach((q, i) => {
      if (q.gone) return;
      const tg = this.target[i];
      const pos = q.body.getPosition();
      const far = Math.hypot(tg.x - pos.x, tg.y - pos.y) > 3;
      const x = far ? tg.x : pos.x + (tg.x - pos.x) * k;
      const y = far ? tg.y : pos.y + (tg.y - pos.y) * k;
      const a = far ? tg.a : q.body.getAngle() + (tg.a - q.body.getAngle()) * k;
      q.body.setTransform(new Vec2(x, y), a);
    });
  }

  /** How long a weapon takes to reload, for the reload ring. */
  static reloadOf(kind: WeaponKind) {
    return WEAPONS[kind].reload;
  }
}

function flip(ev: SimEvent, W: number): SimEvent {
  const e = { ...ev } as SimEvent & { x?: number; side?: Side };
  if (typeof e.x === 'number') e.x = W - e.x;
  if (e.side === 0 || e.side === 1) e.side = (1 - e.side) as Side;
  return e as SimEvent;
}

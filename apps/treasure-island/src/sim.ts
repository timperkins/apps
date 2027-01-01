import { CX, CY, ISLE, Island, PIRATE_R, PLAYER_R, ROUND, rng } from './world';

// The game rules. Only the host's device (or yours, playing solo) runs this: the pirates,
// where the treasure is buried, who picked up what, and the clock. Each player moves their
// own explorer and tells the host where they are.

/** The map's circle around each treasure. */
export const HINT_R = 75;
/** Dig this close to the real spot to find the chest. */
const FIND_R = 30;
const DIG_TIME = 0.7;
const STUN = 1.6;
const SAFE_AFTER = 3;
const CHASE_SPEED = 122;
const CAPTAIN_SPEED = 146;
/** Seconds that magic boots last, and between things washing ashore. */
export const BOOTS_TIME = 14;
const GIFT_EVERY = 24;
const WANDER_SPEED = 55;
const SEE = 210;
const MAX_COINS = 80;

export type Heat = 'hot' | 'warm' | 'cold';

export type Ev =
  | { e: 'hole'; x: number; y: number }
  | { e: 'found'; id: number; v: number; x: number; y: number; big: boolean }
  | { e: 'miss'; id: number; h: Heat }
  | { e: 'hit'; id: number; lost: number; x: number; y: number }
  | { e: 'bank'; id: number; v: number }
  | { e: 'coin'; id: number; v: number }
  | { e: 'item'; id: number; k: Gift }
  | { e: 'saved'; id: number }
  | { e: 'pirates'; n: number };

/** Boots make you fast, a shield stops one pirate, a spyglass shows where the nearest chest really is. */
export type Gift = 'boots' | 'shield' | 'glass';
const GIFTS: Gift[] = ['boots', 'shield', 'glass'];

/** id, x, y, carrying, banked, stunned (0/1), digging (0/1) */
export type PSnap = [number, number, number, number, number, number, number];
/** x, y, chasing (0/1), captain (0/1) */
export type RSnap = [number, number, number, number];

export interface Snap {
  time: number;
  P: PSnap[];
  R: RSnap[];
  /** treasure id, map circle x, y */
  T: [number, number, number][];
  /** coin id, x, y */
  C: [number, number, number][];
  /** gift id, x, y, kind */
  G: [number, number, number, Gift][];
}

interface Player {
  id: number;
  x: number;
  y: number;
  carry: number;
  bank: number;
  stun: number;
  safe: number;
  dig: number;
  digX: number;
  digY: number;
  shield: boolean;
}

interface Pirate {
  x: number;
  y: number;
  tx: number;
  ty: number;
  pause: number;
  chase: number;
  captain: boolean;
}

interface Treasure {
  id: number;
  x: number;
  y: number;
  hx: number;
  hy: number;
  v: number;
  big: boolean;
}

/** Where the i-th of n players starts: on the dock. */
export function startPos(island: Island, i: number, n: number) {
  const d = island.dock;
  const a = Math.PI + ((i + 0.5) / n) * Math.PI;
  return { x: d.x + Math.cos(a) * 45, y: d.y + Math.sin(a) * 40 };
}

export class Sim {
  island: Island;
  time = 0;
  players = new Map<number, Player>();
  pirates: Pirate[] = [];
  treasures: Treasure[] = [];
  coins: { id: number; x: number; y: number; v: number }[] = [];
  events: Ev[] = [];
  over = false;
  private r: () => number;
  private nextT = 1;
  private nextC = 1;
  gifts: { id: number; x: number; y: number; k: Gift }[] = [];
  private nextGift = 12;
  private extra = [ROUND * 0.4, ROUND * 0.7];

  constructor(seed: number, ids: number[]) {
    this.island = new Island(seed);
    this.r = rng(seed ^ 0x5eed);
    ids.forEach((id, i) => {
      const s = startPos(this.island, i, ids.length);
      this.players.set(id, {
        id,
        x: s.x,
        y: s.y,
        carry: 0,
        bank: 0,
        stun: 0,
        safe: 0,
        dig: 0,
        digX: 0,
        digY: 0,
        shield: false,
      });
    });
    const n = Math.min(9, ISLE.pirates + Math.ceil(ids.length / 2));
    for (let i = 0; i < n; i++) this.addPirate();
    for (let i = 0; i < (ISLE.captains ?? 0); i++) this.addPirate(true);
    const nt = Math.min(6, 3 + Math.floor(ids.length / 2));
    for (let i = 0; i < nt; i++) this.bury();
  }

  private addPirate(captain = false) {
    const a = this.r() * Math.PI * 2;
    const x = CX + Math.cos(a) * 50,
      y = CY + Math.sin(a) * 50;
    this.pirates.push({ x, y, tx: x, ty: y, pause: 0.5 + this.r() + (captain ? 6 : 0), chase: -1, captain });
  }

  private bury() {
    const s = this.island.spot(this.r);
    const big = this.r() < 0.18;
    // the map's circle is near the chest, not on it
    const a = this.r() * Math.PI * 2,
      off = this.r() * (HINT_R - FIND_R);
    this.treasures.push({
      id: this.nextT++,
      x: s.x,
      y: s.y,
      hx: s.x + Math.cos(a) * off,
      hy: s.y + Math.sin(a) * off,
      v: Math.round((big ? 60 + Math.floor(this.r() * 41) : 15 + Math.floor(this.r() * 26)) * (ISLE.rich ?? 1)),
      big,
    });
  }

  private drop(x: number, y: number, total: number) {
    let left = total;
    while (left > 0 && this.coins.length < MAX_COINS) {
      const v = Math.min(left, 5);
      left -= v;
      for (let k = 0; k < 10; k++) {
        const a = this.r() * Math.PI * 2,
          d = 30 + this.r() * 50;
        const cx = x + Math.cos(a) * d,
          cy = y + Math.sin(a) * d;
        if (this.island.free(cx, cy, 6) && !this.island.inSafe(cx, cy)) {
          this.coins.push({ id: this.nextC++, x: cx, y: cy, v });
          break;
        }
      }
    }
  }

  /** Where a player says they are. */
  setPos(id: number, x: number, y: number) {
    const p = this.players.get(id);
    if (!p || p.stun > 0 || p.dig > 0) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    p.x = x;
    p.y = y;
  }

  dig(id: number, x: number, y: number) {
    const p = this.players.get(id);
    if (!p || p.stun > 0 || p.dig > 0 || this.over) return;
    if (this.island.inSafe(x, y) || !this.island.isLand(x, y)) return;
    p.x = x;
    p.y = y;
    p.dig = DIG_TIME;
    p.digX = x;
    p.digY = y;
  }

  removePlayer(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.carry) this.drop(p.x, p.y, p.carry);
    this.players.delete(id);
    for (const r of this.pirates) if (r.chase === id) r.chase = -1;
  }

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    if (this.extra.length && this.time >= this.extra[0]) {
      this.extra.shift();
      this.addPirate();
      this.events.push({ e: 'pirates', n: this.pirates.length });
    }
    const isl = this.island;
    if (this.time > this.nextGift && this.gifts.length < 3) {
      this.nextGift = this.time + GIFT_EVERY;
      const s = isl.spot(this.r);
      this.gifts.push({ id: this.nextC++, x: s.x, y: s.y, k: GIFTS[Math.floor(this.r() * GIFTS.length)] });
    }

    for (const p of this.players.values()) {
      p.stun = Math.max(0, p.stun - dt);
      p.safe = Math.max(0, p.safe - dt);
      if (p.dig > 0) {
        p.dig -= dt;
        if (p.dig <= 0) {
          p.dig = 0;
          this.resolveDig(p);
        }
      }
      if (isl.inSafe(p.x, p.y) && p.carry > 0) {
        this.events.push({ e: 'bank', id: p.id, v: p.carry });
        p.bank += p.carry;
        p.carry = 0;
      }
      for (let i = this.gifts.length - 1; i >= 0; i--) {
        const g = this.gifts[i];
        if (p.stun > 0 || Math.hypot(g.x - p.x, g.y - p.y) > PLAYER_R + 18) continue;
        this.gifts.splice(i, 1);
        if (g.k === 'shield') p.shield = true;
        if (g.k === 'glass') {
          const t = [...this.treasures].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
          // a new circle right on top of the chest
          if (t) Object.assign(t, { id: this.nextT++, hx: t.x, hy: t.y });
        }
        this.events.push({ e: 'item', id: p.id, k: g.k });
      }
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        if (p.stun === 0 && Math.hypot(c.x - p.x, c.y - p.y) < PLAYER_R + 12) {
          p.carry += c.v;
          this.coins.splice(i, 1);
          this.events.push({ e: 'coin', id: p.id, v: c.v });
        }
      }
    }

    for (const r of this.pirates) this.stepPirate(r, dt);

    if (this.time >= ROUND) this.over = true;
  }

  private resolveDig(p: Player) {
    const x = p.digX,
      y = p.digY;
    let best: Treasure | null = null,
      bestD = Infinity;
    for (const t of this.treasures) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (best && bestD < FIND_R) {
      this.treasures.splice(this.treasures.indexOf(best), 1);
      p.carry += best.v;
      this.events.push({ e: 'found', id: p.id, v: best.v, x: best.x, y: best.y, big: best.big });
      this.bury();
    } else {
      this.events.push({ e: 'hole', x, y });
      this.events.push({ e: 'miss', id: p.id, h: bestD < 70 ? 'hot' : bestD < 150 ? 'warm' : 'cold' });
    }
  }

  private stepPirate(r: Pirate, dt: number) {
    const isl = this.island;
    if (r.pause > 0) {
      r.pause -= dt;
      return;
    }
    // pick who to chase: the nearest explorer it can see, off the dock and not just hit
    let target: Player | null = null,
      td = Infinity;
    for (const p of this.players.values()) {
      if (p.stun > 0 || p.safe > 0 || isl.inSafe(p.x, p.y, 10)) continue;
      const d = Math.hypot(p.x - r.x, p.y - r.y);
      const eyes = SEE * (ISLE.see ?? 1) * (r.captain ? 1.25 : 1);
      const sight = r.chase === p.id ? eyes * 1.5 : eyes + (p.carry > 0 ? 40 : 0);
      if (d < sight && d < td) {
        td = d;
        target = p;
      }
    }
    r.chase = target ? target.id : -1;
    let gx: number, gy: number, speed: number;
    if (target) {
      gx = target.x;
      gy = target.y;
      speed = (r.captain ? CAPTAIN_SPEED : CHASE_SPEED) * (ISLE.speed ?? 1);
    } else {
      if (Math.hypot(r.tx - r.x, r.ty - r.y) < 12) {
        const s = isl.spot(this.r, 40);
        r.tx = s.x;
        r.ty = s.y;
        r.pause = this.r() * 1.5;
        return;
      }
      gx = r.tx;
      gy = r.ty;
      speed = WANDER_SPEED;
    }
    const dx = gx - r.x,
      dy = gy - r.y,
      d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, speed * isl.pace(r.x, r.y) * dt);
    const m = isl.move(r.x, r.y, (dx / d) * step, (dy / d) * step, PIRATE_R, true);
    r.x = m.x;
    r.y = m.y;
    if (m.hit && !target) {
      // stuck on a tree: head somewhere else
      const s = isl.spot(this.r, 40);
      r.tx = s.x;
      r.ty = s.y;
    }
    if (target && Math.hypot(target.x - r.x, target.y - r.y) < PLAYER_R + PIRATE_R) {
      r.chase = -1;
      r.pause = 1.4;
      if (target.shield) {
        target.shield = false;
        target.safe = SAFE_AFTER;
        this.events.push({ e: 'saved', id: target.id });
        return;
      }
      const lost = r.captain ? target.carry : Math.ceil(target.carry / 2);
      target.carry -= lost;
      target.stun = STUN;
      target.safe = STUN + SAFE_AFTER;
      target.dig = 0;
      if (lost) this.drop(target.x, target.y, lost);
      this.events.push({ e: 'hit', id: target.id, lost, x: target.x, y: target.y });
    }
  }

  snapshot(): Snap {
    return {
      time: this.time,
      P: [...this.players.values()].map(p => [
        p.id,
        Math.round(p.x),
        Math.round(p.y),
        p.carry,
        p.bank,
        p.stun > 0 ? 1 : 0,
        p.dig > 0 ? 1 : 0,
      ]),
      R: this.pirates.map(r => [Math.round(r.x), Math.round(r.y), r.chase >= 0 ? 1 : 0, r.captain ? 1 : 0]),
      T: this.treasures.map(t => [t.id, Math.round(t.hx), Math.round(t.hy)]),
      C: this.coins.map(c => [c.id, Math.round(c.x), Math.round(c.y)]),
      G: this.gifts.map(g => [g.id, Math.round(g.x), Math.round(g.y), g.k]),
    };
  }

  /** Final gold: id, carrying, banked. */
  results(): [number, number, number][] {
    return [...this.players.values()].map(p => [p.id, p.carry, p.bank]);
  }

  takeEvents() {
    return this.events.splice(0);
  }
}

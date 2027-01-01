// Plaque Invader's rules, with no DOM, so the host (and the balance check) can run it anywhere.
//
// Tim's ask: one person is a toothbrush brushing a tooth, everyone else is plaque trying to break the tooth and
// give it cavities. The toothbrush clicks the right spots on the plaque to damage them. Dead plaque respawns
// after 10 seconds. A part of the tooth that gets brushed has a shield for 10 seconds and takes 90% less damage.

export const W = 1200;
export const H = 800;
/** Seconds in a round. The toothbrush wins if the tooth lasts this long. */
export const ROUND = 150;
export const RESPAWN = 10;
export const SHIELD_TIME = 10;
/** A shielded spot takes 90% less damage. */
export const SHIELD_CUT = 0.9;
export const ZONE_HP = 100;
export const ZONE_R = 62;
/** Cavities the plaque needs to break the tooth. */
export const CAVITIES_TO_WIN = 4;
/** Damage a second from one plaque chewing on a spot. */
export let BITE_DPS = 7;
export const setBiteDps = (v: number) => { BITE_DPS = v; };
export let BITE_SCALE = 1.7;
/** Bots fill the plaque team up to this many. */
export const MIN_PLAQUE = 3;
export const MAX_PLAQUE = 6;
export const setBiteScale = (v: number) => { BITE_SCALE = v; };
export const PLAQUE_R = 34;
export const PLAQUE_HP = 3;
export const SPOTS = 3;
/** How close a click has to be to a weak spot's middle. */
export const SPOT_HIT = 14;
/** Weak spots move to new places this often. */
export const SPOT_SHUFFLE = 2.4;
export const SPEED = 165;
export const DASH_SPEED = 560;
export const DASH_TIME = 0.22;
export const DASH_CD = 4;
/** Pixels of brushing it takes to shield a spot. */
export const SCRUB_NEED = 650;

/** Mods and cards for the player on their own (index.ts fills these in; the balance check leaves them alone). */
export interface Boost {
  side: '' | Side;
  /** You can't lose: spots never go under 5 (toothbrush), or nobody can hit you (plaque). */
  god: boolean;
  speed: number; bite: number; respawn: number; dash: number;
  /** Chance that a hit on you does nothing. */
  tough: number;
  /** Extra pixels around a weak spot. */
  wide: number;
  /** Extra weak spots each hit takes. */
  strong: number;
  scrub: number; shield: number;
  /** How fast the bots go. */
  foes: number;
}
export const noBoost = (): Boost => ({ side: '', god: false, speed: 1, bite: 1, respawn: 1, dash: 1, tough: 0, wide: 0, strong: 0, scrub: 1, shield: 1, foes: 1 });

export type Side = 'brush' | 'plaque';
export interface Member { id: number; name: string; bot: boolean }
export interface Spot { k: number; a: number; d: number }
export interface Zone { x: number; y: number; hp: number; shield: number; scrub: number }
export interface Plaque {
  id: number; name: string; color: string; bot: boolean;
  x: number; y: number; hp: number; dead: boolean; respawn: number;
  spots: Spot[]; gen: number; spotT: number; shuffledAt: number;
  dashCd: number; dashT: number; dx: number; dy: number;
  /** The way it last moved. */
  fx: number; fy: number;
  /** The zone it's chewing on, or -1. */
  bite: number;
  mx: number; my: number; wantDash: boolean;
  ai: { zone: number; wob: number; think: number };
}
export interface Brush {
  id: number; name: string; bot: boolean;
  x: number; y: number; down: boolean; lx: number; ly: number;
  ai: { tx: number; ty: number; cd: number; react: number; target: number; err: [number, number]; circ: number };
}
export type FxKind = 'hit' | 'miss' | 'kill' | 'shield' | 'cavity' | 'spawn';
export interface Fx { k: FxKind; x: number; y: number }

export const COLORS = ['#c8d84a', '#e0b83a', '#9ed65a', '#d6c25e', '#b4e05a', '#e8a03c', '#a8c84a'];

const ZONE_X = [390, 530, 670, 810];
const ZONE_Y = [300, 470];

export function makeZones(): Zone[] {
  const z: Zone[] = [];
  for (const y of ZONE_Y) for (const x of ZONE_X) z.push({ x, y, hp: ZONE_HP, shield: 0, scrub: 0 });
  return z;
}

export function newSpots(): Spot[] {
  return Array.from({ length: SPOTS }, (_, k) => ({ k, a: 0, d: 0 }));
}

/** Moves the weak spots to new places, spread out around the blob. */
export function shuffleSpots(spots: Spot[]) {
  const base = Math.random() * Math.PI * 2;
  spots.forEach((s, i) => {
    s.a = base + (i * Math.PI * 2) / spots.length + (Math.random() - 0.5) * 1.2;
    s.d = PLAQUE_R * (0.3 + Math.random() * 0.42);
  });
}

export const spotPos = (p: { x: number; y: number }, s: { a: number; d: number }) => ({ x: p.x + Math.cos(s.a) * s.d, y: p.y + Math.sin(s.a) * s.d });

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.4;

export class Game {
  zones = makeZones();
  plaques: Plaque[] = [];
  brush: Brush;
  time = ROUND;
  over: '' | Side = '';
  fx: Fx[] = [];
  kills = 0;
  shields = 0;
  /** Bot toothbrush skill, 0 (slow) to 1 (sharp). */
  botSkill = 0.5;
  boost = noBoost();
  /** Seconds of sugar rush left (Advanced mode): the plaque bots go faster. */
  rush = 0;
  private isMe = (p: Plaque) => this.boost.side === 'plaque' && !p.bot;

  constructor(brush: Member, plaques: Member[]) {
    this.brush = {
      id: brush.id, name: brush.name, bot: brush.bot, x: W / 2, y: H / 2, down: false, lx: W / 2, ly: H / 2,
      ai: { tx: W / 2, ty: H / 2, cd: 0, react: 0, target: -1, err: [0, 0], circ: 0 },
    };
    plaques.forEach((m) => this.addPlaque(m));
  }

  /** More plaque each chew a bit slower, so 2 or 6 plaque is still a fair fight. */
  get biteDps() { return BITE_DPS * Math.pow(3 / Math.max(1, this.plaques.length), BITE_SCALE); }

  get cavities() { return this.zones.filter((z) => z.hp <= 0).length; }

  addPlaque(m: Member) {
    const p: Plaque = {
      id: m.id, name: m.name, bot: m.bot, color: COLORS[this.plaques.length % COLORS.length],
      x: 0, y: 0, hp: PLAQUE_HP, dead: false, respawn: 0, spots: newSpots(), gen: 0, spotT: SPOT_SHUFFLE, shuffledAt: 0,
      dashCd: 0, dashT: 0, dx: 0, dy: 0, fx: 1, fy: 0, bite: -1, mx: 0, my: 0, wantDash: false, ai: { zone: -1, wob: Math.random() * 9, think: 0 },
    };
    this.spawn(p);
    this.plaques.push(p);
    return p;
  }

  private spawn(p: Plaque) {
    const side = Math.floor(Math.random() * 3);
    if (side === 0) { p.x = 50; p.y = rnd(90, 650); }
    else if (side === 1) { p.x = W - 50; p.y = rnd(90, 650); }
    else { p.x = rnd(120, W - 120); p.y = 50; }
    p.hp = PLAQUE_HP; p.dead = false; p.spots = newSpots(); shuffleSpots(p.spots); p.gen++; p.spotT = SPOT_SHUFFLE;
    p.dashCd = 1; p.dashT = 0; p.bite = -1;
    this.fx.push({ k: 'spawn', x: p.x, y: p.y });
  }

  plaque(id: number) { return this.plaques.find((p) => p.id === id); }

  inputPlaque(id: number, mx: number, my: number, dash: boolean) {
    const p = this.plaque(id);
    if (!p) return;
    const l = Math.hypot(mx, my);
    p.mx = l > 1 ? mx / l : mx; p.my = l > 1 ? my / l : my;
    if (dash) p.wantDash = true;
  }

  inputBrush(x: number, y: number, down: boolean) {
    const b = this.brush;
    b.x = Math.max(0, Math.min(W, x)); b.y = Math.max(0, Math.min(H, y)); b.down = down;
  }

  /** The toothbrush clicked weak spot k of plaque pid (as it saw it, shuffle number gen). */
  hit(pid: number, k: number, gen: number): boolean {
    const p = this.plaque(pid);
    if (!p || p.dead || this.over) return false;
    // the friend saw it a moment ago: a click just before a shuffle still counts
    if (gen !== p.gen && !(gen === p.gen - 1 && ROUND - this.time - p.shuffledAt < 0.4)) return false;
    const i = p.spots.findIndex((s) => s.k === k);
    if (i < 0) return false;
    if (this.isMe(p) && (this.boost.god || Math.random() < this.boost.tough)) { this.miss(p.x, p.y); return false; }
    const at = spotPos(p, p.spots[i]);
    const took = p.spots.splice(i, 1).length + (this.boost.side === 'brush' ? p.spots.splice(0, this.boost.strong).length : 0);
    p.hp -= took;
    if (p.hp <= 0) {
      p.dead = true; p.respawn = RESPAWN * (this.isMe(p) ? this.boost.respawn : 1); p.bite = -1; this.kills++;
      this.fx.push({ k: 'kill', x: p.x, y: p.y });
    } else this.fx.push({ k: 'hit', x: at.x, y: at.y });
    return true;
  }

  miss(x: number, y: number) { this.fx.push({ k: 'miss', x, y }); }

  /** Click at x, y with the true positions (the host's own toothbrush and the bot). */
  clickAt(x: number, y: number) {
    for (const p of this.plaques) {
      if (p.dead) continue;
      for (const s of p.spots) {
        const q = spotPos(p, s);
        if (Math.hypot(q.x - x, q.y - y) < SPOT_HIT + (this.boost.side === 'brush' ? this.boost.wide : 0)) return this.hit(p.id, s.k, p.gen);
      }
    }
    if (this.plaques.some((p) => !p.dead && Math.hypot(p.x - x, p.y - y) < PLAQUE_R + 6)) this.miss(x, y);
    return false;
  }

  /** The more people on the plaque team, the stronger the toothbrush: shields last longer and build up faster. Bots don't count. */
  private crowd() { return 1 + 0.12 * Math.max(0, this.plaques.filter((p) => !p.bot).length - 1); }

  step(dt: number) {
    if (this.over) return;
    this.time -= dt;
    this.rush = Math.max(0, this.rush - dt);
    const now = ROUND - this.time;
    if (this.brush.bot) this.brushBot(dt);
    // brushing builds up a shield on the spot under the brush (it's one against everybody: see crowd())
    const b = this.brush;
    const moved = Math.hypot(b.x - b.lx, b.y - b.ly);
    b.lx = b.x; b.ly = b.y;
    for (const z of this.zones) {
      if (z.shield > 0) z.shield = Math.max(0, z.shield - dt);
      const under = b.down && Math.hypot(b.x - z.x, b.y - z.y) < ZONE_R + 8;
      if (under && z.hp > 0 && z.shield <= 0) {
        const mine = this.boost.side === 'brush';
        z.scrub += (Math.min(moved, 60) / SCRUB_NEED) * this.crowd() * (mine ? this.boost.scrub : 1);
        if (z.scrub >= 1) { z.scrub = 0; z.shield = SHIELD_TIME * this.crowd() * (mine ? this.boost.shield : 1); this.shields++; this.fx.push({ k: 'shield', x: z.x, y: z.y }); }
      } else if (!under) z.scrub = Math.max(0, z.scrub - dt * 0.08);
    }
    for (const p of this.plaques) {
      if (p.dead) {
        p.respawn -= dt;
        if (p.respawn <= 0) this.spawn(p);
        continue;
      }
      if (p.bot) this.plaqueBot(p, dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      const l = Math.hypot(p.mx, p.my);
      if (l > 0.1) { p.fx = p.mx / l; p.fy = p.my / l; }
      // standing still dashes the way it last moved
      const sp = SPEED * (this.isMe(p) ? this.boost.speed : p.bot ? this.boost.foes * (this.rush > 0 ? 1.6 : 1) : 1);
      if (p.wantDash && p.dashCd <= 0) { p.dashT = DASH_TIME; p.dashCd = DASH_CD * (this.isMe(p) ? this.boost.dash : 1); p.dx = p.fx; p.dy = p.fy; }
      p.wantDash = false;
      if (p.dashT > 0) { p.dashT -= dt; p.x += p.dx * DASH_SPEED * dt; p.y += p.dy * DASH_SPEED * dt; }
      else { p.x += p.mx * sp * dt; p.y += p.my * sp * dt; }
      p.x = Math.max(PLAQUE_R, Math.min(W - PLAQUE_R, p.x));
      p.y = Math.max(PLAQUE_R, Math.min(H - PLAQUE_R, p.y));
      p.spotT -= dt;
      if (p.spotT <= 0) { p.spotT = SPOT_SHUFFLE; shuffleSpots(p.spots); p.gen++; p.shuffledAt = now; }
      // chew on the spot it's sitting on
      p.bite = -1;
      let best = ZONE_R;
      this.zones.forEach((z, i) => {
        const d = Math.hypot(p.x - z.x, p.y - z.y);
        if (z.hp > 0 && d < best) { best = d; p.bite = i; }
      });
      if (p.bite >= 0) {
        const z = this.zones[p.bite];
        z.hp -= this.biteDps * dt * (z.shield > 0 ? 1 - SHIELD_CUT : 1) * (this.isMe(p) ? this.boost.bite : 1);
        if (this.boost.side === 'brush' && this.boost.god) z.hp = Math.max(5, z.hp);
        if (z.hp <= 0) { z.hp = 0; z.shield = 0; z.scrub = 0; this.fx.push({ k: 'cavity', x: z.x, y: z.y }); }
      }
    }
    // plaque blobs push each other apart a little
    for (let i = 0; i < this.plaques.length; i++) for (let j = i + 1; j < this.plaques.length; j++) {
      const a = this.plaques[i], c = this.plaques[j];
      if (a.dead || c.dead) continue;
      const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1, o = PLAQUE_R * 1.3 - d;
      if (o > 0) { a.x -= (dx / d) * o / 2; a.y -= (dy / d) * o / 2; c.x += (dx / d) * o / 2; c.y += (dy / d) * o / 2; }
    }
    if (this.cavities >= CAVITIES_TO_WIN) this.over = 'plaque';
    else if (this.time <= 0) { this.time = 0; this.over = 'brush'; }
  }

  // ---------- bots ----------

  private plaqueBot(p: Plaque, dt: number) {
    const ai = p.ai;
    ai.think -= dt;
    ai.wob += dt;
    if (ai.think <= 0 || ai.zone < 0 || this.zones[ai.zone].hp <= 0) {
      ai.think = rnd(2, 4);
      // weakest unshielded spot, not too far, and not where the others already are
      let best = -1, bestScore = Infinity;
      this.zones.forEach((z, i) => {
        if (z.hp <= 0) return;
        const crowd = this.plaques.filter((o) => o !== p && !o.dead && o.ai.zone === i).length;
        const s = z.hp + (z.shield > 0 ? 70 : 0) + Math.hypot(p.x - z.x, p.y - z.y) * 0.08 + crowd * 25 + Math.random() * 30;
        if (s < bestScore) { bestScore = s; best = i; }
      });
      ai.zone = best;
    }
    const z = this.zones[Math.max(0, ai.zone)];
    const tx = z.x + Math.cos(ai.wob * 1.3) * 22, ty = z.y + Math.sin(ai.wob * 1.7) * 22;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    p.mx = d > 6 ? dx / d : 0; p.my = d > 6 ? dy / d : 0;
    // the brush is right on top of me: dash away
    const b = this.brush, bd = Math.hypot(b.x - p.x, b.y - p.y);
    if (bd < 55 && p.dashCd <= 0 && p.hp < PLAQUE_HP && Math.random() < dt * 3) {
      const ax = (p.x - b.x) / (bd || 1), ay = (p.y - b.y) / (bd || 1);
      p.mx = ax - ay * 0.6; p.my = ay + ax * 0.6; p.wantDash = true;
    }
  }

  private brushBot(dt: number) {
    const b = this.brush, ai = b.ai, sk = this.botSkill;
    ai.cd -= dt; ai.react -= dt;
    // pick a plaque that is chewing (the one on the weakest spot first)
    let target: Plaque | undefined = this.plaque(ai.target);
    if (!target || target.dead || target.bite < 0) {
      const chewing = this.plaques.filter((p) => !p.dead && p.bite >= 0);
      chewing.sort((a, c) => this.zones[a.bite].hp - this.zones[c.bite].hp);
      const next = chewing[0];
      if (next) ai.react = 0.7 - sk * 0.45; // takes a moment to notice
      ai.target = next ? next.id : -1;
      target = next;
    }
    let tx = b.x, ty = b.y, down = false;
    if (target && ai.react <= 0) {
      const s = target.spots[0];
      if (s) {
        const q = spotPos(target, s);
        tx = q.x + ai.err[0]; ty = q.y + ai.err[1];
      }
    } else {
      // nothing to swat: brush the most chewed-on spot that has no shield
      let z: Zone | undefined;
      for (const c of this.zones) if (c.hp > 0 && c.shield <= 0 && (!z || c.hp < z.hp)) z = c;
      if (z) {
        ai.circ += dt * 7;
        tx = z.x + Math.cos(ai.circ) * 34; ty = z.y + Math.sin(ai.circ * 1.3) * 28; down = true;
      }
    }
    const speed = 650 + sk * 700, dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), step = speed * dt;
    const nx = d <= step ? tx : b.x + (dx / d) * step, ny = d <= step ? ty : b.y + (dy / d) * step;
    this.inputBrush(nx, ny, down);
    if (target && !down && d < 6 && ai.cd <= 0) {
      ai.cd = 0.75 - sk * 0.4;
      this.clickAt(b.x, b.y);
      const spread = 10 - sk * 6;
      ai.err = [gauss() * spread, gauss() * spread];
    }
  }
}

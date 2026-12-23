// The yard simulation. The host's game (or a solo game) runs this; friends get snapshots of it.
import { advanced, gameEvent, modOn, perk, type Card } from '../../hub/mods/state';
import {
  ABILITIES, CALM_TIME, CHASE_TIME, DASH_TIME, JUMP_TIME, MAGNET_TIME, type AbilityKey,
  DEATH_DROP, FOOD, FOOD_KINDS, FOOD_TARGET, HEAL_PER_SEC, MAX_LEVEL, NPC_TARGET, STAGES, WORLD,
  foodNeeded, meatFor, power, type FoodKind,
} from './data';
import { collide, makeWorld, openSpot, wetness, type World } from './world';

/** Advanced mode's power cards. */
export const CARDS: Card[] = [
  { id: 'jaws', icon: '🦷', name: 'Sharp jaws', note: 'Bite and slam a fifth harder.' },
  { id: 'shell', icon: '🛡️', name: 'Thick shell', note: 'Bites hurt you 15% less.' },
  { id: 'legs', icon: '🦵', name: 'Long legs', note: 'Walk 8% faster.' },
  { id: 'belly', icon: '🍪', name: 'Good chewing', note: 'Food fills you up a quarter more.' },
  { id: 'nose', icon: '👃', name: 'Super nose', note: 'Food near you slides into your mouth.' },
  { id: 'heal', icon: '💚', name: 'Quick healing', note: 'You heal twice as fast, then more.' },
  { id: 'cool', icon: '⏱️', name: 'More powers', note: 'Your abilities come back a fifth faster.' },
];
/** Mods and cards work for the ant of whoever's yard this is (slot 0). */
const mod = (a: { slot: number }, id: string) => a.slot === 0 && modOn(id);
const card = (a: { slot: number }, id: string) => (a.slot === 0 ? perk(id) : 0);

export interface Ant {
  id: number;
  /** player slot (0 is the host), or -1 for wild ants */
  slot: number;
  name: string;
  level: number;
  rebirths: number;
  food: number;
  hp: number;
  x: number;
  y: number;
  a: number;
  moving: boolean;
  cool: number;
  /** counts down after a bite, for the jaw animation */
  bite: number;
  /** counts down after getting hurt, for the flash */
  hurt: number;
  /** players: seconds until they hatch again after dying */
  dead: number;
  /** abilities: seconds left of a dash, of the magnet, and of a jump (slam lands when it runs out) */
  dash: number;
  magnet: number;
  jump: number;
  jumpKind: 'e' | 'r';
  cd: Record<AbilityKey, number>;
  // wild ant brain
  target: number;
  /** seconds spent chasing the current target, and seconds left of staying calm after giving up */
  chaseT: number;
  calm: number;
  wanderA: number;
  wanderT: number;
  lastHitBy: number;
  /** goes up each time a player hatches somewhere new, so friends know to jump there */
  spawn: number;
}

export interface Food { id: number; x: number; y: number; k: FoodKind; v: number }

export interface Input { mx: number; my: number; bite: boolean }

export type GameEvent =
  | { e: 'eat'; slot: number; v: number; x: number; y: number; pull?: boolean }
  | { e: 'news'; text: string }
  | { e: 'slam'; x: number; y: number; r: number; big: boolean }
  | { e: 'ability'; slot: number; k: AbilityKey }
  | { e: 'bite'; x: number; y: number; big: boolean }
  | { e: 'hurt'; slot: number }
  | { e: 'kill'; x: number; y: number; level: number; by: number }
  | { e: 'die'; slot: number; by: string; level: number }
  | { e: 'evolve'; slot: number; level: number }
  | { e: 'rebirth'; slot: number; rebirths: number };

export const maxHp = (a: { level: number; rebirths: number }) => STAGES[a.level].hp * power(a.rebirths);
export const reachOf = (a: Ant) => STAGES[a.level].size * 0.62 + 8;
export const radiusOf = (level: number) => STAGES[level].size * 0.32;

/** Move an ant by a stick direction. Used by the host for every ant and by friends for their own ant. */
export function moveAnt(w: World, a: { level: number; rebirths: number; x: number; y: number; a: number; moving: boolean }, mx: number, my: number, dt: number, dashing = false) {
  // a dash keeps going forward even without the stick
  if (dashing && Math.hypot(mx, my) < 0.08) { mx = Math.cos(a.a); my = Math.sin(a.a); }
  const len = Math.hypot(mx, my);
  a.moving = len > 0.08;
  if (!a.moving) return;
  const k = dashing ? 3.4 : Math.min(1, len);
  const st = STAGES[a.level];
  const wet = wetness(w, a.x, a.y);
  // bigger ants wade through puddles better
  const slow = wet > 0 ? Math.max(0.35, 0.55 - wet * 0.25 + a.level * 0.015) : 1;
  const sp = st.speed * slow * (1 + Math.min(0.3, a.rebirths * 0.03)) * k;
  const want = Math.atan2(my, mx);
  let d = want - a.a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  a.a += d * Math.min(1, dt * 14);
  const nx = a.x + (mx / len) * sp * dt, ny = a.y + (my / len) * sp * dt;
  [a.x, a.y] = collide(w, nx, ny, radiusOf(a.level));
}

export class Game {
  world: World;
  ants = new Map<number, Ant>();
  food = new Map<number, Food>();
  inputs = new Map<number, Input>();
  events: GameEvent[] = [];
  private raidT = 90;
  foodAdded: Food[] = [];
  foodRemoved: number[] = [];
  private nextId = 1;
  private rand: () => number;
  private t = 0;
  /** Advanced mode: when the Ant Queen comes next, and when it next rains food. */
  private queenT = 40;
  private rainT = 20;

  constructor(public seed: number) {
    this.world = makeWorld(seed);
    this.rand = Math.random;
    for (let i = 0; i < FOOD_TARGET; i++) this.spawnFood();
    for (let i = 0; i < NPC_TARGET; i++) this.spawnNpc();
    this.foodAdded = [];
  }

  // ---------- players ----------

  addPlayer(slot: number, name: string, level: number, food: number, rebirths: number): Ant {
    const old = this.playerAnt(slot);
    if (old) this.ants.delete(old.id);
    const [x, y] = this.startSpot();
    const a = this.newAnt(slot, name, level, x, y);
    a.food = food;
    a.rebirths = rebirths;
    a.hp = maxHp(a);
    this.ants.set(a.id, a);
    return a;
  }

  removePlayer(slot: number) {
    const a = this.playerAnt(slot);
    if (a) this.ants.delete(a.id);
    this.inputs.delete(slot);
  }

  playerAnt(slot: number): Ant | undefined {
    for (const a of this.ants.values()) if (a.slot === slot) return a;
    return undefined;
  }

  evolve(slot: number) {
    const a = this.playerAnt(slot);
    if (!a || a.dead > 0 || a.level >= MAX_LEVEL || a.food < foodNeeded(a.level)) return;
    const ratio = a.hp / maxHp(a);
    a.food = 0;
    a.level++;
    a.hp = Math.max(ratio, 0.6) * maxHp(a);
    this.events.push({ e: 'evolve', slot, level: a.level });
  }

  /** The J + K cheat: up one level right away, no food needed. */
  cheatLevel(slot: number) {
    const a = this.playerAnt(slot);
    if (!a || a.dead > 0 || a.level >= MAX_LEVEL) return;
    a.food = foodNeeded(a.level);
    this.evolve(slot);
  }

  /** Q, W, E or R. Each needs its level (5, 10, 15, 20) and waits out its cooldown. */
  ability(slot: number, k: AbilityKey): boolean {
    const a = this.playerAnt(slot);
    const ab = ABILITIES[k];
    if (!a || a.dead > 0 || a.level < ab.level || a.cd[k] > 0.25 || a.jump > 0) return false;
    a.cd[k] = mod(a, 'powers') ? 0.5 : ab.cd * 0.8 ** card(a, 'cool');
    if (k === 'q') a.dash = DASH_TIME;
    else if (k === 'w') a.magnet = MAGNET_TIME;
    else { a.jump = JUMP_TIME[k]; a.jumpKind = k; }
    this.events.push({ e: 'ability', slot, k });
    return true;
  }

  private slam(a: Ant) {
    const big = a.jumpKind === 'r';
    const size = STAGES[a.level].size;
    const r = big ? size * 3 + 90 : size * 1.6 + 45;
    const dmg = STAGES[a.level].dmg * power(a.rebirths) * (big ? 4 : 2);
    this.events.push({ e: 'slam', x: a.x, y: a.y, r, big });
    for (const o of [...this.ants.values()]) {
      if (o === a || o.dead > 0) continue;
      const dx = o.x - a.x, dy = o.y - a.y, d = Math.hypot(dx, dy);
      if (d > r + radiusOf(o.level)) continue;
      // wild ants get knocked back (players move their own ants, so they only take the hit)
      if (o.slot < 0 && d > 0.1) {
        const push = (1 - d / (r + 1)) * (big ? 160 : 90);
        [o.x, o.y] = collide(this.world, o.x + (dx / d) * push, o.y + (dy / d) * push, radiusOf(o.level));
      }
      this.damage(o, dmg * (1 - 0.4 * (d / r)), a);
    }
  }

  rebirth(slot: number) {
    const a = this.playerAnt(slot);
    if (!a || a.dead > 0 || a.level < MAX_LEVEL || a.food < foodNeeded(a.level)) return;
    a.level = 0;
    a.food = 0;
    a.rebirths++;
    a.hp = maxHp(a);
    this.events.push({ e: 'rebirth', slot, rebirths: a.rebirths });
  }

  // ---------- spawning ----------

  private newAnt(slot: number, name: string, level: number, x: number, y: number): Ant {
    return {
      id: this.nextId++, slot, name, level, rebirths: 0, food: 0, hp: 1, x, y, a: this.rand() * Math.PI * 2, moving: false,
      cool: 0, bite: 0, hurt: 0, dead: 0, target: 0, chaseT: 0, calm: 0,
      dash: 0, magnet: 0, jump: 0, jumpKind: 'e', cd: { q: 0, w: 0, e: 0, r: 0 }, wanderA: this.rand() * Math.PI * 2, wanderT: 0, lastHitBy: 0, spawn: 0,
    };
  }

  private startSpot(): [number, number] {
    // near the middle, away from wild ants that are much bigger
    for (let i = 0; i < 30; i++) {
      const [x, y] = openSpot(this.world, this.rand, 40);
      const near = [...this.ants.values()].some((o) => o.slot < 0 && o.level > 4 && Math.hypot(o.x - x, o.y - y) < 500);
      if (!near) return [x, y];
    }
    return openSpot(this.world, this.rand, 40);
  }

  private spawnFood(kind?: FoodKind, x?: number, y?: number, v?: number) {
    let k = kind;
    if (!k) {
      let roll = this.rand() * FOOD_KINDS.reduce((s, f) => s + FOOD[f].weight, 0);
      k = FOOD_KINDS[0];
      for (const f of FOOD_KINDS) { roll -= FOOD[f].weight; if (roll <= 0) { k = f; break; } }
    }
    if (x === undefined || y === undefined) [x, y] = openSpot(this.world, this.rand, 20);
    const f: Food = { id: this.nextId++, x, y, k, v: v ?? FOOD[k].value };
    this.food.set(f.id, f);
    this.foodAdded.push(f);
  }

  private spawnNpc() {
    const players = [...this.ants.values()].filter((a) => a.slot >= 0);
    let level: number;
    if (players.length && this.rand() < 0.75) {
      const p = players[Math.floor(this.rand() * players.length)];
      level = p.level + Math.floor(this.rand() * 8) - 5;
    } else level = 1 + Math.floor(this.rand() * 12);
    if (this.rand() < 0.06) level = 14 + Math.floor(this.rand() * 7); // a rare giant
    level = Math.max(1, Math.min(MAX_LEVEL, level));
    let x = 0, y = 0;
    for (let i = 0; i < 20; i++) {
      [x, y] = openSpot(this.world, this.rand, 40);
      // not right on top of a player
      if (players.every((p) => Math.hypot(p.x - x, p.y - y) > 700)) break;
    }
    const a = this.newAnt(-1, STAGES[level].name, level, x, y);
    a.hp = maxHp(a);
    this.ants.set(a.id, a);
  }

  private retire() {
    const players = [...this.ants.values()].filter((a) => a.slot >= 0);
    if (!players.length) return;
    const npcs = [...this.ants.values()].filter((a) => a.slot < 0 && !a.target);
    const a = npcs[Math.floor(this.rand() * npcs.length)];
    if (!a) return;
    const near = players.some((p) => Math.hypot(p.x - a.x, p.y - a.y) < 1000);
    const fits = players.some((p) => a.level >= p.level - 5 && a.level <= p.level + 3);
    if (!near && !fits) this.ants.delete(a.id);
  }

  // ---------- step ----------

  /** Advanced mode: a giant Ant Queen to beat, and showers of snacks. */
  private stepAdvanced(dt: number) {
    const me = this.playerAnt(0);
    if (!me || me.dead > 0) return;
    const near = (lo: number, hi: number): [number, number] => {
      const a = this.rand() * Math.PI * 2, r = lo + this.rand() * (hi - lo);
      const x = Math.max(120, Math.min(WORLD - 120, me.x + Math.cos(a) * r)), y = Math.max(120, Math.min(WORLD - 120, me.y + Math.sin(a) * r));
      return collide(this.world, x, y, 40);
    };
    this.rainT -= dt;
    if (this.rainT <= 0) {
      this.rainT = 45;
      for (let i = 0; i < 24; i++) {
        const [x, y] = near(40, 380);
        this.spawnFood(this.rand() < 0.2 ? 'apple' : this.rand() < 0.5 ? 'cookie' : 'sugar', x, y);
      }
      this.events.push({ e: 'news', text: '🍪 It’s raining snacks! Eat them all!' });
    }
    if (me.level < 1) return;
    this.queenT -= dt;
    if (this.queenT <= 0) {
      this.queenT = 75;
      if ([...this.ants.values()].some((a) => a.slot < 0 && a.rebirths > 0)) return;
      const level = Math.min(MAX_LEVEL, me.level + 2);
      const [x, y] = near(420, 560);
      const q = this.newAnt(-1, 'Ant Queen', level, x, y);
      q.rebirths = 3; // stronger than her size, and how the drawing knows it's her
      q.hp = maxHp(q);
      this.ants.set(q.id, q);
      this.events.push({ e: 'news', text: '👑 The Ant Queen is here! Beat her for a feast.' });
    }
  }

  /** Now and then a few grumpy ants come looking for a player, so it never gets too calm. Eggs and tiny ants are left alone. */
  private stepRaid(dt: number) {
    this.raidT -= dt;
    if (this.raidT > 0) return;
    const who = [...this.ants.values()].filter((a) => a.slot >= 0 && a.level >= 2 && a.dead <= 0);
    if (!who.length) { this.raidT = 10; return; }
    this.raidT = 80 + this.rand() * 40;
    const p = who[Math.floor(this.rand() * who.length)];
    for (let i = 0; i < 3; i++) {
      const ang = this.rand() * Math.PI * 2;
      const [x, y] = collide(this.world, Math.max(120, Math.min(WORLD - 120, p.x + Math.cos(ang) * 480)), Math.max(120, Math.min(WORLD - 120, p.y + Math.sin(ang) * 480)), 20);
      const q = this.newAnt(-1, 'Grumpy ant', Math.max(1, p.level - 1), x, y);
      q.target = p.id;
      this.ants.set(q.id, q);
    }
    this.events.push({ e: 'news', text: `💢 Three grumpy ants are after ${p.name}! Fight or run!` });
  }

  step(dt: number) {
    this.t += dt;
    this.stepRaid(dt);
    if (advanced()) this.stepAdvanced(dt);
    if (this.food.size < FOOD_TARGET && this.rand() < dt * 30) this.spawnFood();
    let npcs = 0;
    for (const a of this.ants.values()) if (a.slot < 0) npcs++;
    if (npcs < NPC_TARGET && this.rand() < dt * 0.8) this.spawnNpc();
    // wild ants that don't fit anyone's level wander off when no player is near, so new ones can come
    if (this.rand() < dt * 2) this.retire();

    for (const a of this.ants.values()) {
      a.cool = Math.max(0, a.cool - dt);
      a.bite = Math.max(0, a.bite - dt);
      a.hurt = Math.max(0, a.hurt - dt);
      a.dash = Math.max(0, a.dash - dt);
      a.magnet = Math.max(0, a.magnet - dt);
      for (const k of ['q', 'w', 'e', 'r'] as AbilityKey[]) a.cd[k] = Math.max(0, a.cd[k] - dt);
      if (a.jump > 0) {
        a.jump -= dt;
        if (a.jump <= 0) { a.jump = 0; if (a.dead <= 0) this.slam(a); }
      }
      if (a.dead > 0) {
        a.dead -= dt;
        if (a.dead <= 0) {
          [a.x, a.y] = this.startSpot();
          a.hp = maxHp(a);
          a.dead = 0;
          a.spawn++;
        }
        continue;
      }
      a.hp = Math.min(maxHp(a), a.hp + maxHp(a) * HEAL_PER_SEC * (1 + card(a, 'heal')) * dt);
      if (a.slot >= 0) {
        const inp = this.inputs.get(a.slot);
        // the host moves its own ant here; friends move theirs and send where they are
        if (inp && a.slot === 0) moveAnt(this.world, a, inp.mx, inp.my, dt * (modOn('quick') ? 1.7 : 1) * (1 + 0.08 * perk('legs')), a.dash > 0);
        if (inp?.bite && a.jump <= 0) this.tryBite(a);
        this.eat(a);
      } else this.think(a, dt);
    }
  }

  private eat(a: Ant) {
    const need = foodNeeded(a.level);
    const magnet = a.magnet > 0 || mod(a, 'magnet');
    const rad = magnet ? 320 + STAGES[a.level].size * 3 : radiusOf(a.level) + 6 + 30 * card(a, 'nose');
    for (const f of this.food.values()) {
      const dx = f.x - a.x, dy = f.y - a.y, r = rad + FOOD[f.k].r;
      if (dx * dx + dy * dy > r * r) continue;
      if (a.slot >= 0 && a.food >= need) break; // full: evolve first
      this.food.delete(f.id);
      this.foodRemoved.push(f.id);
      if (a.slot >= 0) {
        a.food = Math.min(need, a.food + f.v * (mod(a, 'rich') ? 5 : 1) * (1 + 0.25 * card(a, 'belly')));
        this.events.push({ e: 'eat', slot: a.slot, v: f.v, x: f.x, y: f.y, pull: magnet && dx * dx + dy * dy > (radiusOf(a.level) + 20) ** 2 });
        // eggs hatch by themselves
        if (a.level === 0 && a.food >= need) this.evolve(a.slot);
      } else a.hp = Math.min(maxHp(a), a.hp + f.v * 2);
    }
  }

  tryBite(a: Ant) {
    if (a.cool > 0 || a.dead > 0 || a.level === 0) return;
    a.cool = 0.42;
    a.bite = 0.22;
    const reach = reachOf(a);
    let hit = false;
    for (const o of this.ants.values()) {
      if (o === a || o.dead > 0) continue;
      const dx = o.x - a.x, dy = o.y - a.y, d = Math.hypot(dx, dy);
      if (d > reach + radiusOf(o.level)) continue;
      let diff = Math.atan2(dy, dx) - a.a;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 1.15 && d > radiusOf(a.level)) continue;
      // wild ants bite a bit softer than players
      this.damage(o, STAGES[a.level].dmg * power(a.rebirths) * (a.slot < 0 ? 0.7 : 1) * (0.9 + this.rand() * 0.2), a);
      hit = true;
    }
    if (hit) this.events.push({ e: 'bite', x: a.x + Math.cos(a.a) * reach, y: a.y + Math.sin(a.a) * reach, big: a.level >= 12 });
  }

  private damage(o: Ant, dmg: number, by: Ant) {
    if (mod(o, 'god')) return;
    dmg *= (mod(by, 'mega') ? 4 : 1) * (1 + 0.2 * card(by, 'jaws')) * 0.85 ** card(o, 'shell');
    o.hp -= dmg;
    o.hurt = 0.18;
    o.lastHitBy = by.id;
    if (o.slot >= 0) this.events.push({ e: 'hurt', slot: o.slot });
    if (o.slot < 0) {
      // hurting a wild ant makes it come after you (for up to 20 seconds)
      o.target = by.id;
      o.chaseT = 0;
      if (o.hp < maxHp(o) * 0.3 && by.level > o.level + 1) o.target = -by.id; // run away
    }
    if (o.hp <= 0) this.kill(o, by);
  }

  private kill(o: Ant, by: Ant) {
    // meat: bigger ant, more meat, in chunks around where it fell
    let left = meatFor(o.level) * (o.slot >= 0 ? 1 + o.rebirths * 0.25 : o.rebirths > 0 ? 4 : 1);
    if (by.slot === 0) gameEvent('ko');
    const chunks = Math.min(8, Math.max(1, Math.ceil(left / 30)));
    const spread = STAGES[o.level].size * 0.5;
    for (let i = 0; i < chunks; i++) {
      const v = Math.round(left / (chunks - i));
      left -= v;
      const ang = (i / chunks) * Math.PI * 2 + this.rand();
      const [x, y] = collide(this.world, o.x + Math.cos(ang) * spread * this.rand(), o.y + Math.sin(ang) * spread * this.rand(), 6);
      this.spawnFood('meat', x, y, v);
    }
    this.events.push({ e: 'kill', x: o.x, y: o.y, level: o.level, by: by.slot });
    if (o.slot >= 0) {
      this.events.push({ e: 'die', slot: o.slot, by: by.slot >= 0 ? by.name : `a ${STAGES[by.level].name}`, level: o.level });
      if (!mod(o, 'keep')) {
        o.level = Math.max(0, o.level - DEATH_DROP);
        o.food = 0;
      }
      o.hp = maxHp(o);
      o.dead = 2.5;
    } else this.ants.delete(o.id);
  }

  private think(a: Ant, dt: number) {
    let tx = 0, ty = 0, go = false, bite = false;
    // follow a grudge (or run from it), but only for 20 seconds
    a.calm = Math.max(0, a.calm - dt);
    let target = a.target ? this.ants.get(Math.abs(a.target)) : undefined;
    if (target) {
      a.chaseT += dt;
      if (target.dead > 0 || a.chaseT > CHASE_TIME || Math.hypot(target.x - a.x, target.y - a.y) > 900) {
        a.target = 0; target = undefined; a.calm = CALM_TIME;
      }
    }
    if (!target && a.calm <= 0) {
      // otherwise wild ants only go after a player who gets way too close (not eggs)
      for (const o of this.ants.values()) {
        if (o.slot < 0 || o.dead > 0 || o.level === 0) continue;
        const close = radiusOf(a.level) + radiusOf(o.level) + 22;
        if (Math.hypot(o.x - a.x, o.y - a.y) < close) { a.target = o.id; a.chaseT = 0; target = o; break; }
      }
    }
    if (target) {
      const dx = target.x - a.x, dy = target.y - a.y, d = Math.hypot(dx, dy);
      if (a.target < 0) { tx = -dx; ty = -dy; go = true; }
      else {
        tx = dx; ty = dy; go = d > reachOf(a) * 0.7 + radiusOf(target.level);
        if (d < reachOf(a) + radiusOf(target.level)) {
          a.a = Math.atan2(dy, dx);
          bite = true;
        }
      }
    } else {
      // wander, and nibble food on the way
      let best = 220, f: Food | undefined;
      if (this.rand() < dt * 3) {
        for (const x of this.food.values()) {
          const d = Math.hypot(x.x - a.x, x.y - a.y);
          if (d < best) { best = d; f = x; }
        }
      }
      if (f) a.wanderA = Math.atan2(f.y - a.y, f.x - a.x);
      a.wanderT -= dt;
      if (a.wanderT <= 0) { a.wanderA += (this.rand() - 0.5) * 2.2; a.wanderT = 1 + this.rand() * 2.5; }
      if (a.x < 150 || a.x > WORLD - 150 || a.y < 150 || a.y > WORLD - 150) a.wanderA = Math.atan2(WORLD / 2 - a.y, WORLD / 2 - a.x);
      tx = Math.cos(a.wanderA); ty = Math.sin(a.wanderA); go = a.wanderT > 0.5;
      this.eat(a);
    }
    const len = Math.hypot(tx, ty) || 1;
    const k = target ? 0.85 : 0.45;
    if (go) moveAnt(this.world, a, (tx / len) * k, (ty / len) * k, modOn('sleepy') ? dt * 0.5 : dt);
    else a.moving = false;
    if (bite) {
      const cool = a.cool;
      this.tryBite(a);
      if (cool === 0) a.cool = 0.9 + this.rand() * 0.4; // wild ants bite slower than players
    }
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

import type { Game } from './sim';
import type { ItemId } from './data';
import { ITEMS } from './data';
import { RES_NAME, WORLD, type Res } from './world';
import { damageBug, hurtPlayer } from './combat';

/**
 * Five things to make Factori-Owen more fun:
 * treasure crates around the map, golden bugs, meteor showers that leave rich ore,
 * Shift to sprint (in sim.ts movePlayer), and squish streaks.
 */

type Loot = [ItemId, number, number][]; // item, min, max

// what treasure crates hold on each planet
const LOOT: Loot[] = [
  [['owen-plate', 10, 30], ['copper-plate', 10, 30], ['coal', 10, 40], ['owen-gear', 5, 15], ['circuit', 3, 12], ['owen-ammo', 3, 10], ['grenade', 1, 4], ['burner-drill', 1, 3], ['belt', 10, 30], ['stone-brick', 10, 30], ['flame-ammo', 2, 6]],
  [['carbon', 10, 30], ['steel-plate', 5, 20], ['coal', 10, 40], ['circuit', 5, 15], ['grenade', 2, 5], ['flame-ammo', 3, 8], ['solid-fuel', 5, 15]],
  [['ice', 10, 40], ['owen-plate', 10, 30], ['copper-plate', 10, 30], ['adv-circuit', 2, 8], ['owen-ammo', 5, 12], ['rocket-fuel', 2, 6]],
  [['jellyfruit', 5, 20], ['jelly', 1, 3], ['owen-plate', 10, 30], ['circuit', 5, 15], ['grenade', 2, 5], ['plastic', 5, 20]],
  [['em-plate', 5, 15], ['debris', 10, 30], ['adv-circuit', 3, 10], ['piercing-ammo', 3, 8], ['rocket-fuel', 3, 8], ['steel-plate', 10, 25]],
];

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

/** Scatters treasure crates around (x, y) on a fresh map. */
export function spawnLoot(g: Game, cx = g.px, cy = g.py, count = 30) {
  const loot = LOOT[g.world.planet] ?? LOOT[0];
  let placed = 0;
  for (let tries = 0; tries < count * 40 && placed < count; tries++) {
    // a few close by to find early, the rest further out
    const near = placed < 3;
    const a = Math.random() * Math.PI * 2;
    const d = near ? 8 + Math.random() * 14 : 25 + Math.random() * 160;
    const x = Math.floor(cx + Math.cos(a) * d), y = Math.floor(cy + Math.sin(a) * d);
    if (x < 2 || y < 2 || x >= WORLD - 2 || y >= WORLD - 2) continue;
    if (g.world.res[g.world.idx(x, y)]) continue;
    const e = g.place('loot-crate', x, y, 0);
    if (!e) continue;
    const picks = rnd(2, 4);
    for (let i = 0; i < picks; i++) {
      const [it, lo, hi] = loot[Math.floor(Math.random() * loot.length)];
      if (ITEMS[it]) e.inv!.add(it, rnd(lo, hi));
    }
    placed++;
  }
  return placed;
}

// ---------- golden bugs ----------

export const GOLD_CHANCE = 0.04;
export const GOLD_LOOK = { color: '#f2c94c', shell: '#b8860b', glow: '#fff6b0' };

/** A golden bug was squished: it drops a pile of goodies. */
export function goldenLoot(g: Game, x: number, y: number) {
  const loot = LOOT[g.world.planet] ?? LOOT[0];
  const got: string[] = [];
  for (let i = 0; i < 3; i++) {
    const [it, lo, hi] = loot[Math.floor(Math.random() * loot.length)];
    const n = rnd(lo, hi) * 2;
    const added = g.inv.add(it, n);
    if (added) got.push(`${added} ${ITEMS[it].name.toLowerCase()}`);
  }
  g.cs.fx.push({ kind: 'boom', x0: x, y0: y, x1: x, y1: y, t: 30, life: 30 });
  g.toast(`✨ Golden bug squished! You got ${got.join(', ') || 'nothing (inventory full)'}`, 5);
  g.events.push('gold');
}

// ---------- squish streaks ----------

const STREAK_GAP = 60 * 2.5; // ticks between squishes to keep a streak going
const STREAK_NAMES: Record<number, string> = { 3: 'Triple squish!', 5: 'Squish spree!', 8: 'Bug buster!', 12: 'UNSTOPPABLE!', 20: 'BUG LEGEND!' };

export function countStreak(g: Game) {
  const f = g.fun;
  f.streak = g.tick - f.lastKill <= STREAK_GAP ? f.streak + 1 : 1;
  f.lastKill = g.tick;
  if (f.streak > f.best) f.best = f.streak;
  const name = STREAK_NAMES[f.streak];
  if (!name) return;
  if (f.streak >= 8) {
    // a reward for big streaks
    const n = f.streak >= 12 ? 10 : 5;
    g.inv.add('grenade', Math.floor(n / 2));
    g.inv.add('owen-ammo', n);
    g.toast(`🔥 ${f.streak} in a row: ${name} +${Math.floor(n / 2)} grenades, +${n} ammo`, 4);
  } else g.toast(`🔥 ${f.streak} in a row: ${name}`, 3);
}

// ---------- meteor showers ----------

const METEOR_FALL = 90; // ticks a meteor is in the air
const METEOR_EVERY = 60 * 60 * 4; // about every 4 minutes
const METEOR_ORES: Res[][] = [
  [1, 2, 3, 4],
  [1, 2, 6, 3],
  [7, 1, 2, 4],
  [1, 2, 3, 4],
  [8, 8, 8],
];

export interface FunState {
  streak: number;
  lastKill: number;
  best: number;
  nextMeteor: number;
  meteors: { x: number; y: number; t: number; ore: Res }[];
  /** Voltaris lightning storm: ticks left (0 = calm) */
  storm: number;
  nextStorm: number;
  /** lightning about to strike */
  bolts: { x: number; y: number; t: number }[];
  /** Frostholm critters' bites freeze you: ticks left of walking slowly */
  chill: number;
}

export function newFunState(): FunState {
  return { streak: 0, lastKill: -1e9, best: 0, nextMeteor: METEOR_EVERY, meteors: [], storm: 0, nextStorm: 60 * 40, bolts: [], chill: 0 };
}

/** Finds a clear spot near the player for a meteor: no buildings or nests within 5 tiles. */
function meteorSpot(g: Game): [number, number] | null {
  for (let tries = 0; tries < 60; tries++) {
    const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * 18;
    const x = Math.floor(g.px + Math.cos(a) * d), y = Math.floor(g.py + Math.sin(a) * d);
    if (x < 8 || y < 8 || x >= WORLD - 8 || y >= WORLD - 8) continue;
    if (!g.world.walkable(x, y)) continue;
    let ok = true;
    for (let j = -5; j <= 5 && ok; j++) for (let i = -5; i <= 5 && ok; i++) if (g.entAt(x + i, y + j)) ok = false;
    for (const n of g.cs.nests) if (Math.hypot(n.x - x, n.y - y) < 8) ok = false;
    if (ok) return [x, y];
  }
  return null;
}

/** Starts a meteor shower: 1 to 3 meteors. Returns how many. */
export function meteorShower(g: Game): number {
  const ores = METEOR_ORES[g.world.planet] ?? METEOR_ORES[0];
  const n = rnd(1, 3);
  let made = 0;
  for (let i = 0; i < n; i++) {
    const s = meteorSpot(g);
    if (!s) continue;
    const m = { x: s[0] + 0.5, y: s[1] + 0.5, t: METEOR_FALL + i * 40, ore: ores[Math.floor(Math.random() * ores.length)] };
    g.fun.meteors.push(m);
    // the streak through the sky (shown to everyone in multiplayer)
    g.cs.fx.push({ kind: 'meteor', x0: m.x - 9, y0: m.y - 14, x1: m.x, y1: m.y, t: m.t, life: m.t });
    made++;
  }
  if (made) {
    g.toast('☄️ Meteor shower! Watch the sky: meteors leave rich ore where they land.', 5);
    g.events.push('meteor');
  }
  return made;
}

// ---------- Voltaris lightning storms ----------

const STORM_LEN = 60 * 35;
const STORM_EVERY = 60 * 100;
const BOLT_WARN = 50; // ticks of warning circle before a bolt hits

/** Starts a lightning storm (only happens on Voltaris by itself). */
export function startStorm(g: Game) {
  g.fun.storm = STORM_LEN;
  g.fun.nextStorm = g.tick + STORM_LEN + STORM_EVERY + Math.floor(Math.random() * STORM_EVERY * 0.5);
  g.toast('⚡ A lightning storm is coming! Watch for the glowing circles and get out of the way.', 6);
  g.events.push('attack');
}

function updateStorm(g: Game) {
  const f = g.fun;
  if (g.world.planet !== 4) {
    f.storm = 0;
    f.bolts.length = 0;
    return;
  }
  if (!f.storm && g.tick >= f.nextStorm && !g.aboard) startStorm(g);
  if (f.storm > 0) {
    f.storm--;
    if (!f.storm) g.toast('The lightning storm is over.', 3);
    // a bolt every second or so; one in four aims right where you stand
    if (f.storm > BOLT_WARN && Math.random() < 1 / 75) {
      const aim = Math.random() < 0.25 && !g.aboard;
      const a = Math.random() * Math.PI * 2, d = aim ? 0 : 3 + Math.random() * 20;
      const x = (aim ? g.px : g.px + Math.cos(a) * d), y = (aim ? g.py : g.py + Math.sin(a) * d);
      f.bolts.push({ x, y, t: BOLT_WARN });
      g.cs.fx.push({ kind: 'warn', x0: x, y0: y, x1: x, y1: y, t: BOLT_WARN, life: BOLT_WARN });
    }
  }
  if (!f.bolts.length) return;
  for (const b of f.bolts) {
    if (--b.t > 0) continue;
    g.cs.fx.push({ kind: 'lightning', x0: b.x + (Math.random() - 0.5) * 4, y0: b.y - 16, x1: b.x, y1: b.y, t: 18, life: 18 });
    g.cs.fx.push({ kind: 'boom', x0: b.x, y0: b.y, x1: b.x, y1: b.y, t: 20, life: 20 });
    g.events.push('thunder');
    if (!g.playerDead && !g.aboard && Math.hypot(g.px - b.x, g.py - b.y) < 1.6) hurtPlayer(g, 25, 'lightning');
    for (const [id, o] of g.others) if (!o.dead && Math.hypot(o.x - b.x, o.y - b.y) < 1.6) g.hurtOthers.push([id, 25, 'lightning']);
    // the Voltaris critters love lightning, but other bugs get zapped
    if (g.world.planet !== 4) for (const bug of [...g.cs.bugs]) if (Math.hypot(bug.x - b.x, bug.y - b.y) < 2) damageBug(g, bug, 40);
    // a bolt hitting an accumulator charges it right up
    const e = g.entAt(Math.floor(b.x), Math.floor(b.y));
    if (e && e.def.kind === 'battery' && e.def.capacity) e.burn = e.def.capacity;
  }
  f.bolts = f.bolts.filter((b) => b.t > 0);
}

export function updateFun(g: Game) {
  const f = g.fun;
  if (f.chill > 0) f.chill--;
  if (g.remote) return;
  updateStorm(g);
  if (!g.aboard && !g.playerDead && g.tick >= f.nextMeteor) {
    f.nextMeteor = g.tick + METEOR_EVERY + Math.floor(Math.random() * METEOR_EVERY * 0.5);
    meteorShower(g);
  }
  if (!f.meteors.length) return;
  for (const m of f.meteors) {
    m.t--;
    if (m.t > 0) continue;
    // crash!
    g.cs.fx.push({ kind: 'boom', x0: m.x, y0: m.y, x1: m.x, y1: m.y, t: 50, life: 50 });
    g.cs.fx.push({ kind: 'boom', x0: m.x + 0.8, y0: m.y - 0.4, x1: m.x, y1: m.y, t: 40, life: 40 });
    g.world.oreSplat(m.ore, m.x, m.y, 3.2, 1800);
    for (const b of [...g.cs.bugs]) if (Math.hypot(b.x - m.x, b.y - m.y) < 4) damageBug(g, b, 200);
    if (Math.hypot(g.px - m.x, g.py - m.y) < 2.5) g.cs.playerHp = Math.max(1, g.cs.playerHp - 30);
    g.events.push('boom');
    g.toast(`A meteor crashed and left a rich patch of ${RES_NAME[m.ore].toLowerCase()}!`, 4);
  }
  f.meteors = f.meteors.filter((m) => m.t > 0);
}


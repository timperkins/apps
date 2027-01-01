// Zomby Defender Calvin's Edition: rules, world, physics and bots, from Calvin's handwritten page. No DOM: the host runs
// the real game here, and every screen uses World and step() to move its own character right away.
//
// "Like a blocky mining game, but you are a zombie or one of the mobs, and the bad guys are players (bots, or real
// people who join with a code, QR code or online). There are big players (harder) and a boss: the head of a player or
// a pair of shoes (100x health). You get upgrades. You can mine to get power-ups (guns?). Mine trees to find apples
// to eat to heal. You can be a teleporting tall mob, a skeleton, a zombie, an exploding one, a witch, a big brute..."
// (his page says "not exactly" those, so every mob here is our own: Groaner, Rattlebones, Fizzlump, Brewbeak,
// Blinkstalk and Rumblor).
//
// The mobs defend the Mob Heart in the middle of the island. Waves of players walk in from the edges to smash it.
// The world is a 64 x 64 grid of 1 x 1 x 1 blocks, y up, bedrock at y = 0.

import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { COLORS, HAIR_COLORS, OPTIONS, SKINS, cleanCharacter, type Character } from '../../hub/character';

export const MAX_PLAYERS = 10;
export const SIZE = 64, HALF = 32, YMAX = 32;

// ---------- blocks ----------
export const BL = { air: 0, grass: 1, dirt: 2, stone: 3, bedrock: 4, log: 5, leaves: 6, gem: 7, power: 8, brick: 9, heart: 10 } as const;
export const BLOCK_TYPES = 11;
/** Hits to break each block (0 = can't be broken). */
export const BLOCK_HITS = [0, 2, 2, 4, 0, 3, 1, 5, 5, 0, 0];
export const BLOCK_NAMES = ['Air', 'Grass', 'Dirt', 'Stone', 'Bedrock', 'Wood', 'Leaves', 'Gem ore', 'Power ore', 'Den brick', 'Mob Heart'];

export const idx = (x: number, y: number, z: number) => (y * SIZE + (z + HALF)) * SIZE + (x + HALF);
export const unidx = (i: number): [number, number, number] => [(i % SIZE) - HALF, Math.floor(i / (SIZE * SIZE)), (Math.floor(i / SIZE) % SIZE) - HALF];
export const inside = (x: number, y: number, z: number) => x >= -HALF && x < HALF && z >= -HALF && z < HALF && y >= 0 && y < YMAX;
export const CHUNK = 16, CHUNKS = SIZE / CHUNK;
export const chunkOf = (x: number, z: number) => Math.floor((z + HALF) / CHUNK) * CHUNKS + Math.floor((x + HALF) / CHUNK);

/** The Mob Heart sits on the den in the middle. */
export const DEN_Y = 7;
export const HEART = { x: 0.5, y: DEN_Y, z: 0.5, r: 1.2 };
export const HEART_HP = 800;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  b = new Uint8Array(SIZE * SIZE * YMAX);
  version = 0;
  chunkVer = new Array<number>(CHUNKS * CHUNKS).fill(0);

  constructor(public seed: number) { this.generate(); }

  get(x: number, y: number, z: number) {
    if (y < 0) return BL.bedrock;
    if (!inside(x, y, z)) return BL.air;
    return this.b[idx(x, y, z)];
  }
  solidAt(x: number, y: number, z: number) { return this.get(x, y, z) !== BL.air; }

  set(i: number, t: number) {
    if (this.b[i] === t) return;
    this.b[i] = t;
    this.version++;
    const [x, , z] = unidx(i);
    const seen = new Set<number>();
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < -HALF || nx >= HALF || nz < -HALF || nz >= HALF) continue;
      const c = chunkOf(nx, nz);
      if (!seen.has(c)) { seen.add(c); this.chunkVer[c]++; }
    }
  }

  /** The y you stand at on top of column (x, z). */
  top(x: number, z: number) {
    for (let y = YMAX - 1; y >= 0; y--) if (this.get(x, y, z) !== BL.air) return y + 1;
    return 0;
  }

  /** The y of the ground (not counting trees) in column (x, z). */
  ground(x: number, z: number) {
    for (let y = YMAX - 1; y >= 0; y--) {
      const t = this.get(x, y, z);
      if (t !== BL.air && t !== BL.leaves && t !== BL.log) return y + 1;
    }
    return 0;
  }

  private generate() {
    const r = rng(this.seed);
    const s1 = r() * 10, s2 = r() * 10, s3 = r() * 10;
    for (let x = -HALF; x < HALF; x++) {
      for (let z = -HALF; z < HALF; z++) {
        const d = Math.hypot(x + 0.5, z + 0.5);
        let h = 7 + Math.round(1.8 * Math.sin(x * 0.17 + s1) + 1.8 * Math.cos(z * 0.13 + s2) + 1.4 * Math.sin((x - z) * 0.09 + s3));
        if (d < 7) h = DEN_Y;
        else if (d < 11) h = Math.round(DEN_Y + (h - DEN_Y) * ((d - 7) / 4));
        h = Math.max(4, Math.min(12, h));
        for (let y = 0; y < h; y++) {
          let t: number = BL.grass;
          if (y === 0) t = BL.bedrock;
          else if (y < h - 3) { const o = r(); t = o < 0.05 ? BL.gem : o < 0.075 ? BL.power : BL.stone; }
          else if (y < h - 1) t = BL.dirt;
          else if (d < 6) t = BL.brick;
          this.b[idx(x, y, z)] = t;
        }
      }
    }
    // the den: four brick posts around the Mob Heart, and the heart itself (two blocks you can't walk through)
    for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) for (let y = DEN_Y; y < DEN_Y + 3; y++) this.b[idx(x, y, z)] = BL.brick;
    this.b[idx(0, DEN_Y, 0)] = BL.heart;
    this.b[idx(0, DEN_Y + 1, 0)] = BL.heart;
    // trees (mine them for apples)
    let trees = 0;
    for (let n = 0; n < 200 && trees < 26; n++) {
      const x = Math.floor(r() * 58) - 29, z = Math.floor(r() * 58) - 29;
      if (Math.hypot(x, z) < 11) continue;
      const g = this.ground(x, z);
      if (this.get(x, g - 1, z) !== BL.grass) continue;
      let near = false;
      for (let dx = -3; dx <= 3 && !near; dx++) for (let dz = -3; dz <= 3; dz++) if (this.get(x + dx, g, z + dz) === BL.log) { near = true; break; }
      if (near) continue;
      const th = 4 + Math.floor(r() * 2);
      for (let y = g; y < g + th; y++) this.b[idx(x, y, z)] = BL.log;
      for (let y = g + th - 2; y <= g + th; y++) {
        const rad = y === g + th ? 1 : 2;
        for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
          if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          if (inside(x + dx, y, z + dz) && this.get(x + dx, y, z + dz) === BL.air) this.b[idx(x + dx, y, z + dz)] = BL.leaves;
        }
      }
      trees++;
    }
    // shiny rocks on the ground, so you find ore without digging
    let rocks = 0;
    for (let n = 0; n < 200 && rocks < 16; n++) {
      const x = Math.floor(r() * 56) - 28, z = Math.floor(r() * 56) - 28;
      if (Math.hypot(x, z) < 9) continue;
      const g = this.ground(x, z);
      if (this.get(x, g, z) !== BL.air || this.get(x + 1, g, z) !== BL.air) continue;
      this.b[idx(x, g, z)] = rocks % 3 === 2 ? BL.power : BL.gem;
      this.b[idx(x + 1, g, z)] = BL.stone;
      if (r() < 0.5 && this.get(x, g, z + 1) === BL.air) this.b[idx(x, g, z + 1)] = BL.stone;
      rocks++;
    }
    this.version++;
  }
}

// ---------- characters ----------
export type AtkType = 'melee' | 'shoot' | 'potion' | 'laser' | 'stomp';
export interface Kind {
  id: string; name: string; team: 0 | 1; icon: string; about: string;
  hp: number; speed: number; scale: number; r: number; h: number; jump?: number; fly?: boolean; boss?: boolean;
  atk: { type: AtkType; dmg: number; cd: number; reach?: number; range?: number };
  abil: { name: string; icon: string; cd: number; about: string };
  color: string;
}

/** The mobs (team 0) and the players (team 1). Kinds 0-5 are mobs. */
export const KINDS: Kind[] = [
  { id: 'groaner', name: 'Groaner', team: 0, icon: '🧟', color: '#7fae6a', about: 'A tough zomby. Big punches and lots of health.',
    hp: 160, speed: 4.6, scale: 1, r: 0.3, h: 1.8, atk: { type: 'melee', dmg: 14, cd: 0.6, reach: 2.3 },
    abil: { name: 'Rally Groan', icon: '📣', cd: 12, about: 'Heals you a lot and heals mobs near you.' } },
  { id: 'rattlebones', name: 'Rattlebones', team: 0, icon: '💀', color: '#e8e4d4', about: 'A bony mob with a slingshot that fires bones from far away.',
    hp: 100, speed: 5.2, scale: 1, r: 0.3, h: 1.8, atk: { type: 'shoot', dmg: 11, cd: 0.55, range: 40 },
    abil: { name: 'Bone Storm', icon: '🦴', cd: 8, about: 'Fires a fan of 9 bones at once.' } },
  { id: 'fizzlump', name: 'Fizzlump', team: 0, icon: '🧨', color: '#f08a3a', about: 'A fizzing blob with a fuse. It blows up (but always comes back together).',
    hp: 120, speed: 5.4, scale: 1, r: 0.35, h: 1.4, atk: { type: 'melee', dmg: 10, cd: 0.5, reach: 2.1 },
    abil: { name: 'KABOOM', icon: '💥', cd: 10, about: 'A huge blast that breaks blocks and hurts every player near you. It doesn’t hurt you.' } },
  { id: 'brewbeak', name: 'Brewbeak', team: 0, icon: '🧪', color: '#9a5ae0', about: 'A beaked potion maker. Throws splashy poison potions.',
    hp: 110, speed: 5, scale: 1, r: 0.3, h: 1.8, atk: { type: 'potion', dmg: 17, cd: 0.9, range: 22 },
    abil: { name: 'Healing Brew', icon: '💚', cd: 12, about: 'Heals you and every mob close by.' } },
  { id: 'blinkstalk', name: 'Blinkstalk', team: 0, icon: '👁️', color: '#2a2440', about: 'A tall, dark mob with glowing eyes. It blinks (teleports) wherever it looks.',
    hp: 130, speed: 6.2, scale: 1, r: 0.3, h: 2.7, atk: { type: 'melee', dmg: 16, cd: 0.55, reach: 2.8 },
    abil: { name: 'Blink', icon: '🌀', cd: 3.5, about: 'Teleport up to 20 blocks to where you are looking.' } },
  { id: 'rumblor', name: 'Rumblor', team: 0, icon: '🗿', color: '#6e7468', about: 'A giant stone brute with glowing cracks. Slow, but huge hits.',
    hp: 320, speed: 3.9, scale: 1, r: 0.45, h: 2.6, atk: { type: 'melee', dmg: 26, cd: 0.9, reach: 3 },
    abil: { name: 'Ground Slam', icon: '🌋', cd: 9, about: 'Slams the ground: hurts and throws back every player around you.' } },
  { id: 'player', name: 'Player', team: 1, icon: '🧑', color: '#3c7be0', about: 'A player with a sword. Goes for the Mob Heart.',
    hp: 40, speed: 4.6, scale: 1, r: 0.3, h: 1.8, atk: { type: 'melee', dmg: 7, cd: 0.8, reach: 2.3 },
    abil: { name: 'Sprint', icon: '🏃', cd: 10, about: 'Run super fast for 4 seconds.' } },
  { id: 'archer', name: 'Archer', team: 1, icon: '🏹', color: '#3cb85a', about: 'A player with a bow.',
    hp: 34, speed: 4.6, scale: 1, r: 0.3, h: 1.8, atk: { type: 'shoot', dmg: 7, cd: 1.1, range: 40 },
    abil: { name: 'Sprint', icon: '🏃', cd: 10, about: 'Run super fast for 4 seconds.' } },
  { id: 'big', name: 'Big Player', team: 1, icon: '🦍', color: '#e0443c', about: 'A big player: harder to beat and hits hard.',
    hp: 200, speed: 3.9, scale: 1.7, r: 0.5, h: 3, atk: { type: 'melee', dmg: 18, cd: 1, reach: 3.2 },
    abil: { name: 'Big Smash', icon: '🔨', cd: 8, about: 'Smashes everything around you.' } },
  { id: 'head', name: 'Giant Head', team: 1, icon: '🗣️', color: '#f0c43a', about: 'BOSS: the giant flying head of a player. 100x health! Laser eyes.', boss: true, fly: true,
    hp: 4000, speed: 4.2, scale: 3.6, r: 1.2, h: 2.4, atk: { type: 'laser', dmg: 14, cd: 0.7, range: 28 },
    abil: { name: 'Chomp', icon: '😬', cd: 6, about: 'A giant bite: huge damage to everything close.' } },
  { id: 'shoes', name: 'Stompy Shoes', team: 1, icon: '👟', color: '#ff7eb6', about: 'BOSS: a giant pair of shoes. 100x health! Stomps everything.', boss: true, jump: 12,
    hp: 4000, speed: 4.6, scale: 3, r: 0.9, h: 2.2, atk: { type: 'stomp', dmg: 28, cd: 1, reach: 3 },
    abil: { name: 'Mega Stomp', icon: '💢', cd: 8, about: 'Jump and land with a giant stomp that breaks blocks.' } },
];
export const MOB_KINDS = [0, 1, 2, 3, 4, 5];
export const PLAYER_KINDS = [6, 7, 8, 9, 10];
export const K = { groaner: 0, rattlebones: 1, fizzlump: 2, brewbeak: 3, blinkstalk: 4, rumblor: 5, player: 6, archer: 7, big: 8, head: 9, shoes: 10 } as const;

// ---------- upgrades and power-ups ----------
export const UPGRADES = [
  { id: 'dmg', name: 'Sharper Claws', icon: '🗡️', about: '+20% damage' },
  { id: 'hp', name: 'Thicker Skin', icon: '❤️', about: '+25% max health' },
  { id: 'spd', name: 'Quick Feet', icon: '👟', about: '+8% speed' },
  { id: 'cd', name: 'Power Charge', icon: '✨', about: 'Your special recharges 12% faster' },
  { id: 'mine', name: 'Strong Digging', icon: '⛏️', about: 'Break blocks faster' },
];
export const MAX_LEVEL = 5;
export const UP_COST = [15, 30, 55, 90, 140];
export const ARMOR_COST = [40, 70, 110, 160, 220];
export const ARMOR_HP = 200;
/** Power-ups from power ore: speed, strength, shield and the blaster (Calvin's "guns?"). */
export const POWERS = [
  { id: 'speed', name: 'Super Speed', icon: '⚡', secs: 20 },
  { id: 'str', name: 'Super Strength', icon: '💪', secs: 20 },
  { id: 'shield', name: 'Shield', icon: '🛡️', secs: 20 },
  { id: 'blaster', name: 'Blaster', icon: '🔫', secs: 25 },
];
export const BLASTER = { dmg: 12, cd: 0.15, range: 45 };
export const APPLE_HEAL = 35;
export const MAX_APPLES = 20;
export const MINE_CD = 0.25;
export const MINE_REACH = 5.5;
export const SPRINT_SECS = 4;

export const maxHpOf = (kind: number, up: number[]) => Math.round(KINDS[kind].hp * (1 + 0.25 * (up[1] ?? 0)));
export const speedOf = (kind: number, up: number[], fast: boolean, sprint: boolean) => KINDS[kind].speed * (1 + 0.08 * (up[2] ?? 0)) * (fast ? 1.6 : 1) * (sprint ? 1.8 : 1);
export const abilCdOf = (kind: number, up: number[]) => KINDS[kind].abil.cd * (1 - 0.12 * (up[3] ?? 0));
export const mineHits = (up: number[], strong: boolean) => (1 + Math.floor((up[4] ?? 0) / 2)) * (strong ? 2 : 1);

/** Advanced mode's cards: one pick after every wave, only for whoever's game it is (player 0). */
const CARDS: Card[] = [
  { id: 'dmg', icon: '🗡️', name: 'Giant Claws', note: 'You hit 30% harder.' },
  { id: 'rate', icon: '⚡', name: 'Wild Swings', note: 'You attack 18% faster.' },
  { id: 'skin', icon: '🪨', name: 'Rocky Skin', note: 'Players hurt you 15% less.' },
  { id: 'vamp', icon: '❤️', name: 'Monster Snack', note: 'Heal 12 health for every player you knock out.' },
  { id: 'gems', icon: '💎', name: 'Gem Nose', note: 'Knock-outs give you 60% more gems.' },
  { id: 'abil', icon: '✨', name: 'Overcharged', note: 'Your special power is ready 25% sooner.', max: 3 },
  { id: 'boom', icon: '💥', name: 'Pop Goes the Player', note: 'Players you knock out burst and hurt the ones next to them.', max: 3 },
  { id: 'pack', icon: '🐾', name: 'Pack Leader', note: 'Your mob team hits 35% harder.', max: 4 },
  { id: 'heart', icon: '💗', name: 'Beating Heart', note: 'The Mob Heart heals itself all the time.', max: 4 },
  { id: 'spikes', icon: '🌵', name: 'Heart Spikes', note: 'Players who hit the Mob Heart get hurt back.', max: 3 },
];
/** Advanced mode's surprise waves. */
const TWISTS = [
  { name: '🏹 Archer army', make: (n: number) => Array.from({ length: 4 + n * 2 }, () => K.archer as number) },
  { name: '🦍 Big Player parade', make: (n: number) => Array.from({ length: 2 + Math.floor(n * 0.7) }, () => K.big as number) },
  { name: '🏃 Speed run: everyone is super fast', make: waveList, pow: 0 },
  { name: '💪 Super strong players', make: waveList, pow: 1 },
  { name: '🛡️ Shield wall', make: waveList, pow: 2 },
  { name: '🔫 They found the blasters!', make: (n: number) => waveList(n).slice(0, 4 + n), pow: 3 },
];

// ---------- moving ----------
export const GRAV = 24, JUMP = 8.4;
export interface Body { x: number; y: number; z: number; vy: number; kx: number; kz: number; ground: boolean; r: number; h: number }
export const newBody = (x: number, y: number, z: number, kind: number): Body => ({ x, y, z, vy: 0, kx: 0, kz: 0, ground: false, r: KINDS[kind].r, h: KINDS[kind].h });

export function overlaps(w: World, x: number, y: number, z: number, r: number, h: number) {
  for (let bx = Math.floor(x - r); bx <= Math.floor(x + r - 1e-6); bx++)
    for (let bz = Math.floor(z - r); bz <= Math.floor(z + r - 1e-6); bz++)
      for (let by = Math.floor(y); by <= Math.floor(y + h - 1e-6); by++)
        if (w.solidAt(bx, by, bz)) return true;
  return false;
}

const EDGE = HALF - 0.6;
function clampWorld(b: Body) {
  b.x = Math.max(-EDGE, Math.min(EDGE, b.x));
  b.z = Math.max(-EDGE, Math.min(EDGE, b.z));
}

/**
 * Moves a body one step. (mx, mz) is the wanted direction (length up to 1). Walking into a one-block step climbs it.
 * Flying bodies (the Giant Head) move along (mx, fy, mz) and float through blocks.
 */
export function step(w: World, b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number, fly?: number, jumpV = JUMP) {
  b.kx *= Math.exp(-3 * dt);
  b.kz *= Math.exp(-3 * dt);
  if (fly !== undefined) {
    b.x += (mx * speed + b.kx) * dt;
    b.z += (mz * speed + b.kz) * dt;
    b.y = Math.max(DEN_Y + 1, Math.min(26, b.y + fly * speed * dt));
    b.vy = 0;
    clampWorld(b);
    return;
  }
  const vx = mx * speed + b.kx, vz = mz * speed + b.kz;
  const tryMove = (dx: number, dz: number) => {
    if (!dx && !dz) return;
    const nx = b.x + dx, nz = b.z + dz;
    if (!overlaps(w, nx, b.y, nz, b.r, b.h)) { b.x = nx; b.z = nz; return; }
    if (b.ground) {
      const lift = Math.floor(b.y + 1e-3) + 1 - b.y + 0.001;
      if (lift <= 1.05 && !overlaps(w, nx, b.y + lift, nz, b.r, b.h) && !overlaps(w, b.x, b.y + lift, b.z, b.r, b.h)) {
        b.y += lift; b.x = nx; b.z = nz;
      }
    }
  };
  tryMove(vx * dt, 0);
  tryMove(0, vz * dt);
  b.vy -= GRAV * dt;
  if (jump && b.ground) b.vy = jumpV;
  const ny = b.y + b.vy * dt;
  if (!overlaps(w, b.x, ny, b.z, b.r, b.h)) {
    b.y = ny;
    b.ground = false;
  } else {
    if (b.vy < 0) {
      const top = Math.floor(ny) + 1;
      if (!overlaps(w, b.x, top, b.z, b.r, b.h)) b.y = top;
      b.ground = true;
    }
    b.vy = 0;
  }
  if (b.y < 1) { b.y = 1; b.vy = 0; b.ground = true; }
  clampWorld(b);
}

/** Where a ray first hits a block, up to max far. */
export function rayBlock(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
  let px = Math.floor(ox), py = Math.floor(oy), pz = Math.floor(oz);
  for (let d = 0.05; d < max; d += 0.05) {
    const x = Math.floor(ox + dx * d), y = Math.floor(oy + dy * d), z = Math.floor(oz + dz * d);
    if (x === px && y === py && z === pz) continue;
    if (w.solidAt(x, y, z)) return { x, y, z, d, before: [px, py, pz] as [number, number, number] };
    px = x; py = y; pz = z;
  }
  return null;
}

/** Where a Blinkstalk lands when it blinks along a ray: the empty spot just before what it looks at. */
export function blinkSpot(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, h: number): [number, number, number] | null {
  const hit = rayBlock(w, ox, oy, oz, dx, dy, dz, 20);
  let tx: number, tz: number;
  if (hit) { tx = hit.before[0] + 0.5; tz = hit.before[2] + 0.5; }
  else { tx = ox + dx * 20; tz = oz + dz * 20; }
  tx = Math.max(-EDGE, Math.min(EDGE, tx));
  tz = Math.max(-EDGE, Math.min(EDGE, tz));
  const gx = Math.floor(tx), gz = Math.floor(tz);
  // stand on the highest free spot in that column that fits
  let y = w.top(gx, gz);
  if (hit) {
    const hy = hit.before[1];
    // looking at a wall: try to land on the floor below where we aimed, if there is room
    for (let yy = hy; yy >= 1; yy--) {
      if (w.solidAt(gx, yy - 1, gz) && !overlaps(w, tx, yy, tz, 0.3, h)) { y = yy; break; }
    }
  }
  if (overlaps(w, tx, y, tz, 0.3, h)) return null;
  return [tx, y + 0.01, tz];
}

// ---------- messages ----------
export type Phase = 'rest' | 'wave' | 'over';
export type ToHost =
  /** Something bought with O-coins. */
  | { t: 'boost'; b: string }
  | { t: 'hi'; name: string; look?: Character }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number }
  | { t: 'atk'; x: number; y: number; z: number; dx: number; dy: number; dz: number }
  | { t: 'abil'; x: number; y: number; z: number; dx: number; dy: number; dz: number }
  | { t: 'mine'; i: number }
  | { t: 'eat' }
  | { t: 'buy'; u: number }
  | { t: 'pick'; kind: number }
  | { t: 'skip' };
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'world'; seed: number; mods: number[] }
  /** Block changes: [index, new type, ...]. */
  | { t: 'b'; m: number[] }
  | { t: 'state'; phase: Phase; wave: number; endAt: number; heart: number; heartMax: number; left: number; boss: number[]; best: number; armor: number }
  | { t: 'roster'; ps: [number, string, number, number, Character | null][] }
  | { t: 's'; time: number; ps: number[]; pr: number[] }
  | { t: 'me'; kind: number; gems: number; apples: number; up: number[]; pow: number[]; sprint: number; abilIn: number }
  | { t: 'tp'; x: number; y: number; z: number }
  | { t: 'kb'; x: number; y: number; z: number }
  | { t: 'fx'; k: 'boom' | 'hit' | 'ko' | 'shot' | 'heal' | 'blink' | 'slam' | 'splash' | 'heart' | 'mine'; x: number; y: number; z: number; r?: number; a?: number[]; c?: number }
  | { t: 'msg'; text: string }
  | { t: 'over'; wave: number; kos: number; mobs: boolean };
/** Snapshot: id, kind, x, y, z, yaw, pitch (x100), hp, max hp, swing, dead, power-up flags. */
export const SNAP_FIELDS = 12;

/** A player's look, made up from its id, so wave players don't have to be sent over the network. */
export function lookFor(id: number): Character {
  const r = rng(id * 7919 + 13);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const opt = (k: keyof typeof OPTIONS) => pick(OPTIONS[k] as readonly (readonly string[])[])[0];
  return {
    skin: pick(SKINS.slice(0, 6)), hair: opt('hair'), hairColor: pick(HAIR_COLORS),
    shirt: opt('shirt'), shirtColor: pick(COLORS), pants: opt('pants'), pantsColor: pick(COLORS), shoes: pick(COLORS),
    hat: r() < 0.5 ? 'none' : opt('hat'), hatColor: pick(COLORS),
    necklace: r() < 0.7 ? 'none' : opt('necklace'), cape: r() < 0.85 ? 'none' : opt('cape'), capeColor: pick(COLORS),
    glasses: r() < 0.75 ? 'none' : opt('glasses'), bg: '#ffffff',
  };
}

// ---------- the host ----------
interface Ai { goal: [number, number, number] | null; goalAt: number; lastX: number; lastZ: number; stuckFor: number; jumpUntil: number; digAt: number }
export interface P {
  id: number; name: string; bot: boolean; team: 0 | 1; kind: number; wave: boolean;
  x: number; y: number; z: number; yaw: number; pitch: number;
  hp: number; dead: number; swing: number; cd: number; abilAt: number; mineAt: number; eatAt: number;
  look: Character | null; body: Body; ai: Ai | null;
  gems: number; apples: number; up: number[]; pow: number[]; sprint: number; kos: number;
}
interface Proj { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; owner: number; team: number; dmg: number; splash: number }

export const REST_SECS = 20;
export const FIRST_REST = 25;
export const OVER_SECS = 10;
export const RESPAWN = 5;
const BOT_SLOW = 1.25;
/** Mob bots fill the mob team up to this many. */
const MOB_TEAM = 4;
const MOB_NAMES = ['Mossy', 'Grumble', 'Clank', 'Skitter', 'Sludge', 'Fuse', 'Hoot', 'Glim', 'Rubble', 'Murk', 'Bonk', 'Dribble'];
const KILL_GEMS: Record<number, number> = { 6: 3, 7: 3, 8: 12, 9: 120, 10: 120 };

/** Players in wave n: [kind, ...]. */
export function waveList(n: number): number[] {
  const out: number[] = [];
  const count = 3 + n * 2;
  for (let i = 0; i < count; i++) out.push(n >= 2 && i % 3 === 2 ? K.archer : K.player);
  const bigs = n >= 3 ? Math.floor((n - 1) / 2) : 0;
  for (let i = 0; i < bigs; i++) out.splice(Math.floor(out.length / 2) + i, 0, K.big);
  if (n % 5 === 0) out.push(Math.floor(n / 5) % 2 === 1 ? K.head : K.shoes);
  return out;
}

export class Host {
  world: World;
  players = new Map<number, P>();
  phase: Phase = 'rest';
  wave = 0;
  best = 0;
  endAt = FIRST_REST;
  heart = HEART_HP;
  heartMax = HEART_HP;
  private beatUsed = false;
  armor = 0;
  out: { to: number; m: ToFriend }[] = [];
  private projs: Proj[] = [];
  private changes: number[] = [];
  private mined = new Map<number, number>();
  private queue: number[] = [];
  private spawnAt = 0;
  private nextId = 0;
  private start = performance.now();
  private dirtyMe = new Set<number>();
  private stateDirty = true;
  private rosterDirty = false;
  private lastState = 0;
  /** Which power-up everyone in this wave has (-1: none). */
  private wavePow = -1;

  constructor(seed = Math.floor(Math.random() * 1e9)) {
    this.world = new World(seed);
  }

  now() { return (performance.now() - this.start) / 1000; }
  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  toast(text: string) { this.send(-1, { t: 'msg', text }); }
  private fx(m: Omit<Extract<ToFriend, { t: 'fx' }>, 't'>) { this.send(-1, { t: 'fx', ...m }); }

  humans() { return [...this.players.values()].filter((p) => !p.bot).length; }

  private add(name: string, bot: boolean, kind: number, wave = false) {
    const id = this.nextId++;
    const k = KINDS[kind];
    const p: P = {
      id, name, bot, team: k.team, kind, wave, x: 0, y: DEN_Y, z: 0, yaw: 0, pitch: 0,
      hp: k.hp, dead: 0, swing: 0, cd: 0, abilAt: 0, mineAt: 0, eatAt: 0,
      look: null, body: newBody(0, DEN_Y, 0, kind),
      ai: bot ? { goal: null, goalAt: 0, lastX: 0, lastZ: 0, stuckFor: 0, jumpUntil: 0, digAt: 0 } : null,
      gems: 0, apples: 0, up: [0, 0, 0, 0, 0], pow: [0, 0, 0, 0], sprint: 0, kos: 0,
    };
    this.players.set(id, p);
    this.respawn(p);
    return p;
  }

  private spawnPoint(p: P): [number, number, number] {
    const w = this.world;
    if (p.team === 0) {
      const a = Math.random() * Math.PI * 2, r = 2.4 + Math.random() * 2;
      return [0.5 + Math.cos(a) * r, DEN_Y + 0.01, 0.5 + Math.sin(a) * r];
    }
    for (let n = 0; n < 40; n++) {
      const along = Math.floor(Math.random() * 56) - 28;
      const side = Math.floor(Math.random() * 4);
      const x = side === 0 ? -30 : side === 1 ? 29 : along, z = side === 2 ? -30 : side === 3 ? 29 : along;
      const g = w.ground(x, z);
      if (KINDS[p.kind].fly) return [x + 0.5, Math.max(g + 4, 14), z + 0.5];
      const top = w.top(x, z);
      if (top !== g) continue; // a tree
      if (overlaps(w, x + 0.5, g + 0.01, z + 0.5, KINDS[p.kind].r, KINDS[p.kind].h)) continue;
      return [x + 0.5, g + 0.01, z + 0.5];
    }
    return [-29.5, w.top(-30, -30) + 0.01, -29.5];
  }

  private respawn(p: P) {
    const at = this.spawnPoint(p);
    p.x = at[0]; p.y = at[1]; p.z = at[2];
    p.body = newBody(at[0], at[1], at[2], p.kind);
    p.yaw = Math.atan2(HEART.x - p.x, HEART.z - p.z);
    p.hp = maxHpOf(p.kind, p.up);
    p.dead = 0;
    if (!p.bot) this.send(p.id, { t: 'tp', x: at[0], y: at[1], z: at[2] });
  }

  join(name: string, look?: unknown) {
    const p = this.add(name.slice(0, 14) || 'Mob', false, K.groaner);
    p.look = cleanCharacter(look);
    this.send(p.id, { t: 'welcome', id: p.id });
    this.send(p.id, { t: 'world', seed: this.world.seed, mods: this.mods() });
    this.fillMobs();
    this.rosterDirty = true;
    this.stateDirty = true;
    this.dirtyMe.add(p.id);
    if (p.id !== 0) this.toast(`${p.name} joined`);
    return p.id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.toast(`${p.name} left`);
    this.fillMobs();
    this.rosterDirty = true;
  }

  /** Bots fill the mob team up to 4. */
  private fillMobs() {
    const mobs = [...this.players.values()].filter((p) => p.team === 0);
    const humans = mobs.filter((p) => !p.bot).length;
    const bots = mobs.filter((p) => p.bot);
    const want = Math.max(0, MOB_TEAM - humans);
    for (let i = want; i < bots.length; i++) this.players.delete(bots[i].id);
    const used = new Set([...this.players.values()].map((p) => p.name));
    for (let i = bots.length; i < want; i++) {
      const free = MOB_NAMES.filter((n) => !used.has(n));
      const name = free[Math.floor(Math.random() * free.length)] ?? 'Mob';
      used.add(name);
      const kinds = MOB_KINDS.filter((k) => ![...this.players.values()].some((q) => q.team === 0 && q.kind === k));
      this.add(name, true, kinds[Math.floor(Math.random() * kinds.length)] ?? K.groaner);
    }
    this.rosterDirty = true;
  }

  private mods() {
    const fresh = new World(this.world.seed);
    const out: number[] = [];
    const a = this.world.b, b = fresh.b;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) out.push(i, a[i]);
    return out;
  }

  private sendRoster() {
    this.send(-1, {
      t: 'roster',
      ps: [...this.players.values()].filter((p) => !p.wave).map((p) => [p.id, p.name, p.bot ? 1 : 0, p.team, p.look] as [number, string, number, number, Character | null]),
    });
  }

  private boss() {
    for (const p of this.players.values()) if (KINDS[p.kind].boss && !p.dead) return [p.hp, maxHpOf(p.kind, p.up), p.kind];
    return [];
  }

  private sendState() {
    const left = this.queue.length + [...this.players.values()].filter((p) => p.wave).length;
    this.send(-1, { t: 'state', phase: this.phase, wave: this.wave, endAt: this.endAt, heart: Math.ceil(this.heart), heartMax: this.heartMax, left, boss: this.boss(), best: this.best, armor: this.armor });
  }

  private sendMe(p: P) {
    const t = this.now();
    this.send(p.id, {
      t: 'me', kind: p.kind, gems: p.gems, apples: p.apples, up: p.up,
      pow: p.pow.map((u) => Math.max(0, Math.round((u - t) * 10) / 10)), sprint: Math.max(0, p.sprint - t), abilIn: Math.max(0, p.abilAt - t),
    });
  }

  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    const t = this.now();
    switch (m.t) {
      case 'p':
        if (p.dead) return;
        p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch;
        break;
      case 'atk': {
        if (p.dead) return;
        p.x = m.x; p.y = m.y; p.z = m.z;
        const l = Math.hypot(m.dx, m.dy, m.dz) || 1;
        this.attack(p, m.dx / l, m.dy / l, m.dz / l);
        break;
      }
      case 'abil': {
        if (p.dead) return;
        const l = Math.hypot(m.dx, m.dy, m.dz) || 1;
        this.ability(p, m.dx / l, m.dy / l, m.dz / l, [m.x, m.y, m.z]);
        break;
      }
      case 'mine': this.mine(p, m.i); break;
      case 'eat':
        if (p.dead || p.apples <= 0 || t < p.eatAt) return;
        if (p.hp >= maxHpOf(p.kind, p.up)) { this.send(p.id, { t: 'msg', text: 'You already have full health' }); return; }
        p.apples--;
        p.eatAt = t + 0.5;
        p.hp = Math.min(maxHpOf(p.kind, p.up), p.hp + APPLE_HEAL);
        this.fx({ k: 'heal', x: p.x, y: p.y + 1, z: p.z });
        this.dirtyMe.add(p.id);
        break;
      case 'buy': this.buy(p, m.u); break;
      case 'pick': {
        const k = KINDS[m.kind];
        if (!k || p.bot) return;
        if (k.boss && [...this.players.values()].some((q) => q !== p && !q.bot && KINDS[q.kind].boss)) {
          this.send(p.id, { t: 'msg', text: 'Someone else is already a boss. Try again later!' });
          return;
        }
        const was = p.team;
        p.kind = m.kind;
        p.team = k.team;
        p.abilAt = 0;
        this.respawn(p);
        if (was !== p.team) {
          this.toast(p.team === 1 ? `${p.name} joined the players! 😈` : `${p.name} joined the mobs!`);
          this.fillMobs();
        }
        if (k.boss) this.toast(`⚠️ ${p.name} is the ${k.name}! (100x health)`);
        this.rosterDirty = true;
        this.dirtyMe.add(p.id);
        break;
      }
      case 'boost': p.gems += 40; this.dirtyMe.add(p.id); break;
      case 'skip':
        if (id === 0 && this.phase === 'rest') this.endAt = t;
        break;
    }
  }

  private buy(p: P, u: number) {
    if (u === UPGRADES.length) {
      // Heart Armor: for everyone on the mob team
      if (p.team !== 0 || this.armor >= MAX_LEVEL || p.gems < ARMOR_COST[this.armor]) return;
      p.gems -= ARMOR_COST[this.armor];
      this.armor++;
      this.heartMax += ARMOR_HP;
      this.heart += ARMOR_HP;
      this.toast(`🛡️ ${p.name} made the Mob Heart stronger!`);
      this.stateDirty = true;
      this.dirtyMe.add(p.id);
      return;
    }
    const lvl = p.up[u];
    if (lvl === undefined || lvl >= MAX_LEVEL || p.gems < UP_COST[lvl]) return;
    p.gems -= UP_COST[lvl];
    p.up[u]++;
    if (u === 1) p.hp += Math.round(KINDS[p.kind].hp * 0.25);
    this.dirtyMe.add(p.id);
  }

  private foe(p: P, q: P) { return q !== p && !q.dead && q.team !== p.team; }
  private dmgMul(p: P) {
    const extra = p.id === 0 ? (1 + perk('dmg') * 0.3) * (modOn('mega') ? 4 : 1) : p.bot && p.team === 0 ? 1 + perk('pack') * 0.35 : 1;
    return (1 + 0.2 * p.up[0]) * (p.pow[1] > this.now() ? 2 : 1) * extra;
  }
  /** Player 0's attacks come faster with their cards and mods. */
  quickness(id: number) { return id === 0 ? Math.pow(0.82, perk('rate')) * (modOn('quick') ? 0.45 : 1) : 1; }
  private eye(p: P) { return p.y + KINDS[p.kind].h * (KINDS[p.kind].fly ? 0.5 : 0.85); }

  // ---------- attacks ----------
  attack(p: P, dx: number, dy: number, dz: number) {
    const t = this.now();
    if (p.dead || t < p.cd || this.phase === 'over') return;
    const k = KINDS[p.kind];
    const ox = p.x, oy = this.eye(p), oz = p.z;
    p.swing++;
    if (p.pow[3] > t) {
      // Calvin's "guns?": the blaster power-up
      p.cd = t + BLASTER.cd * this.quickness(p.id);
      this.ray(p, ox, oy, oz, dx, dy, dz, BLASTER.range, BLASTER.dmg * this.dmgMul(p), 0x5ff0ff);
      return;
    }
    p.cd = t + k.atk.cd * (p.bot ? BOT_SLOW : 1) * this.quickness(p.id);
    const dmg = k.atk.dmg * this.dmgMul(p);
    if (k.atk.type === 'melee') this.melee(p, k.atk.reach ?? 2.3, dmg, dx, dz);
    else if (k.atk.type === 'stomp') this.area(p, p.x, p.y, p.z, k.atk.reach ?? 3, dmg, 8, false);
    else if (k.atk.type === 'laser') this.ray(p, ox, oy, oz, dx, dy, dz, k.atk.range ?? 28, dmg, 0xff3030);
    else if (k.atk.type === 'shoot') {
      const sp = 30;
      this.projs.push({ kind: p.team === 0 ? 0 : 1, x: ox + dx * 0.6, y: oy, z: oz + dz * 0.6, vx: dx * sp, vy: dy * sp + 1, vz: dz * sp, life: 1.6, owner: p.id, team: p.team, dmg, splash: 0 });
    } else if (k.atk.type === 'potion') {
      const sp = 16;
      this.projs.push({ kind: 2, x: ox + dx * 0.6, y: oy, z: oz + dz * 0.6, vx: dx * sp, vy: dy * sp + 4, vz: dz * sp, life: 3, owner: p.id, team: p.team, dmg, splash: 2.8 });
    }
  }

  private melee(p: P, reach: number, dmg: number, dx: number, dz: number) {
    const hl = Math.hypot(dx, dz) || 1;
    const scale = KINDS[p.kind].scale;
    let best: P | null = null, bd = 1e9;
    for (const q of this.players.values()) {
      if (!this.foe(p, q)) continue;
      const vx = q.x - p.x, vz = q.z - p.z;
      const vy = (q.y + KINDS[q.kind].h / 2) - (p.y + KINDS[p.kind].h / 2);
      const d = Math.hypot(vx, vz) - KINDS[q.kind].r;
      if (d > reach || Math.abs(vy) > 2 + KINDS[q.kind].h / 2 * scale) continue;
      if (d > 0.6 && (vx * dx + vz * dz) / hl / Math.max(0.01, Math.hypot(vx, vz)) < 0.3) continue;
      if (d < bd) { bd = d; best = q; }
    }
    if (best) { this.hurt(best, dmg, p, (dx / hl) * 6, (dz / hl) * 6, 3); return; }
    if (p.team === 1 && this.heartDist(p.x, p.y, p.z) < reach + 0.3) this.hurtHeart(dmg, p);
  }

  private heartDist(x: number, y: number, z: number) {
    const dy = Math.max(0, Math.abs(y + 0.8 - (HEART.y + 1)) - 1);
    return Math.max(0, Math.hypot(x - HEART.x, z - HEART.z, dy) - HEART.r);
  }

  private ray(p: P, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, range: number, dmg: number, color: number) {
    const hit = rayBlock(this.world, ox, oy, oz, dx, dy, dz, range);
    let end = hit ? hit.d : range;
    let best: P | null = null;
    for (const q of this.players.values()) {
      if (!this.foe(p, q)) continue;
      const kq = KINDS[q.kind];
      const vx = q.x - ox, vy = q.y + kq.h / 2 - oy, vz = q.z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along < 0 || along > end) continue;
      const off = Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along);
      if (off < Math.max(0.7, kq.r * 1.4, kq.h * 0.4)) { end = along; best = q; }
    }
    let heart = false;
    if (!best && p.team === 1) {
      const vx = HEART.x - ox, vy = HEART.y + 1 - oy, vz = HEART.z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along > 0 && along < end + 1.5 && Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along) < HEART.r + 0.4) { end = along; heart = true; }
    }
    this.fx({ k: 'shot', x: ox, y: oy, z: oz, a: [ox + dx * end, oy + dy * end, oz + dz * end], c: color });
    if (best) this.hurt(best, dmg, p, dx * 2, dz * 2, 1);
    else if (heart) this.hurtHeart(dmg, p);
  }

  /** Hurts every foe (and the heart, for players) within r of (x, y, z). */
  private area(p: P, x: number, y: number, z: number, r: number, dmg: number, kb: number, blocks: boolean) {
    for (const q of [...this.players.values()]) {
      if (!this.foe(p, q)) continue;
      const vx = q.x - x, vz = q.z - z, vy = q.y - y;
      const d = Math.hypot(vx, vz, vy * 0.6) - KINDS[q.kind].r;
      if (d > r) continue;
      const f = 1 - Math.max(0, d / r) * 0.5;
      const hl = Math.hypot(vx, vz) || 1;
      this.hurt(q, dmg * f, p, (vx / hl) * kb, (vz / hl) * kb, kb * 0.7);
    }
    if (p.team === 1 && this.heartDist(x, y, z) < r) this.hurtHeart(dmg, p);
    if (blocks) {
      const R = Math.ceil(r * 0.7);
      for (let bx = Math.floor(x) - R; bx <= Math.floor(x) + R; bx++)
        for (let by = Math.floor(y) - 1; by <= Math.floor(y) + R; by++)
          for (let bz = Math.floor(z) - R; bz <= Math.floor(z) + R; bz++) {
            if (Math.hypot(bx + 0.5 - x, by + 0.5 - y, bz + 0.5 - z) > r * 0.7) continue;
            const tp = this.world.get(bx, by, bz);
            if (!inside(bx, by, bz) || !BLOCK_HITS[tp] || by < 1) continue;
            this.breakBlock(idx(bx, by, bz), null);
          }
    }
  }

  private ability(p: P, dx: number, dy: number, dz: number, at: [number, number, number]) {
    const t = this.now();
    if (p.dead || t < p.abilAt || this.phase === 'over') return;
    const k = KINDS[p.kind];
    p.abilAt = t + abilCdOf(p.kind, p.up) * (p.bot ? 1.2 : 1) * (p.id === 0 ? Math.pow(0.75, perk('abil')) * (modOn('power') ? 0.15 : 1) : 1);
    p.swing++;
    const mul = this.dmgMul(p);
    const max = maxHpOf(p.kind, p.up);
    const healAround = (self: number, others: number, r: number) => {
      p.hp = Math.min(max, p.hp + self);
      this.fx({ k: 'heal', x: p.x, y: p.y + 1, z: p.z, r });
      for (const q of this.players.values()) {
        if (q === p || q.dead || q.team !== p.team) continue;
        if (Math.hypot(q.x - p.x, q.z - p.z) < r) q.hp = Math.min(maxHpOf(q.kind, q.up), q.hp + others);
      }
    };
    switch (k.id) {
      case 'groaner': healAround(60, 30, 9); break;
      case 'brewbeak': healAround(70, 40, 6); break;
      case 'rattlebones': {
        const yaw = Math.atan2(dx, dz), h = Math.hypot(dx, dz);
        for (let i = -4; i <= 4; i++) {
          const a = yaw + i * 0.12, sp = 30;
          this.projs.push({ kind: 0, x: p.x, y: this.eye(p), z: p.z, vx: Math.sin(a) * h * sp, vy: dy * sp + 1, vz: Math.cos(a) * h * sp, life: 1.4, owner: p.id, team: p.team, dmg: k.atk.dmg * mul, splash: 0 });
        }
        break;
      }
      case 'fizzlump':
        this.fx({ k: 'boom', x: p.x, y: p.y + 0.7, z: p.z, r: 4.5 });
        this.area(p, p.x, p.y + 0.5, p.z, 4.5, 80 * mul, 12, true);
        break;
      case 'blinkstalk': {
        let spot: [number, number, number] | null = null;
        if (!p.bot && Math.hypot(at[0] - p.x, at[2] - p.z) < 22 && !overlaps(this.world, at[0], at[1], at[2], 0.25, k.h - 0.1)) spot = at;
        else spot = blinkSpot(this.world, p.x, this.eye(p), p.z, dx, dy, dz, k.h);
        if (!spot) { p.abilAt = t + 0.3; return; }
        this.fx({ k: 'blink', x: p.x, y: p.y + 1.3, z: p.z });
        p.x = spot[0]; p.y = spot[1]; p.z = spot[2];
        p.body = newBody(spot[0], spot[1], spot[2], p.kind);
        this.fx({ k: 'blink', x: p.x, y: p.y + 1.3, z: p.z });
        if (!p.bot) this.send(p.id, { t: 'tp', x: spot[0], y: spot[1], z: spot[2] });
        break;
      }
      case 'rumblor':
        this.fx({ k: 'slam', x: p.x, y: p.y + 0.1, z: p.z, r: 5.5 });
        this.area(p, p.x, p.y, p.z, 5.5, 45 * mul, 14, false);
        break;
      case 'player': case 'archer':
        p.sprint = t + SPRINT_SECS;
        break;
      case 'big':
        this.fx({ k: 'slam', x: p.x, y: p.y + 0.1, z: p.z, r: 3.5 });
        this.area(p, p.x, p.y, p.z, 3.5, 35 * mul, 10, false);
        break;
      case 'head':
        this.fx({ k: 'slam', x: p.x, y: p.y, z: p.z, r: 4 });
        this.area(p, p.x, p.y, p.z, 4.2, 90 * mul, 10, false);
        break;
      case 'shoes':
        this.fx({ k: 'slam', x: p.x, y: p.y + 0.1, z: p.z, r: 6.5 });
        this.fx({ k: 'boom', x: p.x, y: p.y + 0.5, z: p.z, r: 3 });
        this.area(p, p.x, p.y, p.z, 6.5, 70 * mul, 14, true);
        break;
    }
    this.dirtyMe.add(p.id);
  }

  // ---------- mining ----------
  private mine(p: P, i: number) {
    const t = this.now();
    if (p.dead || t < p.mineAt || i < 0 || i >= this.world.b.length) return;
    const [x, y, z] = unidx(i);
    const tp = this.world.b[i];
    if (!BLOCK_HITS[tp]) return;
    if (Math.hypot(x + 0.5 - p.x, y + 0.5 - (p.y + 1), z + 0.5 - p.z) > MINE_REACH + KINDS[p.kind].scale * 1.5) return;
    p.mineAt = t + MINE_CD;
    p.swing++;
    const hits = (this.mined.get(i) ?? 0) + mineHits(p.up, p.pow[1] > t);
    if (hits < BLOCK_HITS[tp]) { this.mined.set(i, hits); this.fx({ k: 'mine', x, y, z, c: tp }); return; }
    this.breakBlock(i, p);
  }

  private breakBlock(i: number, by: P | null) {
    const tp = this.world.b[i];
    if (!BLOCK_HITS[tp]) return;
    this.mined.delete(i);
    this.world.set(i, BL.air);
    this.changes.push(i, BL.air);
    const [x, y, z] = unidx(i);
    this.fx({ k: 'mine', x, y, z, c: tp, r: 1 });
    if (!by || by.bot) return;
    const say = (text: string) => this.send(by.id, { t: 'msg', text });
    // Calvin's page: mine trees to find apples to eat to heal
    if ((tp === BL.log && Math.random() < 0.4) || (tp === BL.leaves && Math.random() < 0.2)) {
      if (by.apples < MAX_APPLES) { by.apples++; say('🍎 You found an apple! Press H to eat it'); }
    } else if (tp === BL.gem) { by.gems += 5; say('💎 +5 gems'); }
    else if (tp === BL.stone && Math.random() < 0.12) { by.gems += 1; say('💎 +1 gem'); }
    else if (tp === BL.power) {
      // Calvin's page: mine to get power-ups (guns?)
      const n = Math.floor(Math.random() * POWERS.length);
      by.pow[n] = Math.max(by.pow[n], this.now()) + POWERS[n].secs;
      say(`${POWERS[n].icon} ${POWERS[n].name} for ${POWERS[n].secs} seconds!`);
    }
    this.dirtyMe.add(by.id);
  }

  // ---------- getting hurt ----------
  private hurt(q: P, dmg: number, by: P | null, kx: number, kz: number, up: number) {
    if (q.dead || this.phase === 'over') return;
    const t = this.now();
    if (q.pow[2] > t) dmg *= 0.5;
    if (q.id === 0) { if (modOn('god')) return; dmg *= Math.pow(0.85, perk('skin')); }
    if (KINDS[q.kind].boss) { kx *= 0.1; kz *= 0.1; up = 0; }
    q.hp -= dmg;
    if (q.bot) { q.body.kx += kx; q.body.kz += kz; q.body.vy = Math.max(q.body.vy, up); }
    else if (kx || kz || up) this.send(q.id, { t: 'kb', x: kx, y: up, z: kz });
    this.fx({ k: 'hit', x: q.x, y: q.y + KINDS[q.kind].h * 0.6, z: q.z, r: Math.round(dmg) });
    if (q.hp > 0) return;
    q.hp = 0;
    q.dead = t + (q.wave ? 1.2 : RESPAWN);
    this.fx({ k: 'ko', x: q.x, y: q.y + 1, z: q.z, c: q.team });
    if (by && by !== q) {
      by.kos++;
      const g = Math.round((q.team === 1 ? (KILL_GEMS[q.kind] ?? 3) : 8) * (by.id === 0 ? (1 + perk('gems') * 0.6) * (modOn('rich') ? 5 : 1) : 1));
      if (by.id === 0) this.myKo(by, q);
      by.gems += g;
      this.dirtyMe.add(by.id);
      if (KINDS[q.kind].boss) {
        for (const m of this.players.values()) if (m.team === 0 && m !== by) { m.gems += 60; this.dirtyMe.add(m.id); }
        this.toast(`🏆 ${by.name} beat the ${KINDS[q.kind].name}! +60 gems for every mob`);
      } else if (!q.wave) this.toast(`${by.name} knocked out ${q.name}`);
    }
  }

  /** What your cards do when you knock someone out. */
  private myKo(me: P, q: P) {
    gameEvent('ko');
    if (perk('vamp') && !me.dead) me.hp = Math.min(maxHpOf(me.kind, me.up), me.hp + perk('vamp') * 12);
    if (perk('boom') && q.wave) {
      this.fx({ k: 'splash', x: q.x, y: q.y + 0.8, z: q.z, r: 3 });
      this.area(me, q.x, q.y, q.z, 3, 14 * perk('boom'), 4, false);
    }
  }

  /** Once per island, a Heart that breaks beats one last time and blows the attackers away (not when a friend is on the other side). */
  private lastBeat() {
    if (this.beatUsed || [...this.players.values()].some((p) => p.team === 1 && !p.bot)) return false;
    this.beatUsed = true;
    this.heart = this.heartMax * 0.35;
    this.fx({ k: 'splash', x: HEART.x, y: HEART.y + 1, z: HEART.z, r: 9 });
    for (const q of [...this.players.values()]) if (q.team === 1 && !q.dead && this.heartDist(q.x, q.y, q.z) < 12) {
      const boss = KINDS[q.kind].boss, dx = q.x - HEART.x, dz = q.z - HEART.z, d = Math.hypot(dx, dz) || 1;
      this.hurt(q, boss ? 40 : 9999, null, dx / d, dz / d, 6);
    }
    this.toast('💜 LAST BEAT! The Mob Heart blew them all away! It only works once, so guard it!');
    return true;
  }

  private hurtHeart(dmg: number, by: P | null) {
    if (this.phase === 'over' || this.heart <= 0) return;
    if (perk('spikes') && by?.wave) this.hurt(by, perk('spikes') * 8, null, 0, 0, 1);
    this.heart = Math.max(0, this.heart - dmg);
    this.stateDirty = true;
    this.fx({ k: 'heart', x: HEART.x, y: HEART.y + 1.2, z: HEART.z, r: Math.round(dmg) });
    if (by && !by.bot) { by.gems += Math.max(1, Math.round(dmg / 8)); this.dirtyMe.add(by.id); }
    if (this.heart <= 0 && !this.lastBeat()) this.gameOver();
  }

  // ---------- waves ----------
  private startWave() {
    this.wave++;
    this.phase = 'wave';
    const twist = advanced() && this.wave >= 2 && this.wave % 5 && this.wave % 2 === 0 ? TWISTS[Math.floor(Math.random() * TWISTS.length)] : null;
    this.queue = twist ? twist.make(this.wave) : waveList(this.wave);
    this.wavePow = twist?.pow ?? -1;
    this.spawnAt = this.now() + 0.5;
    this.stateDirty = true;
    const boss = this.queue.find((k) => KINDS[k].boss);
    this.toast(boss !== undefined ? `⚠️ Wave ${this.wave}: the ${KINDS[boss].name} is coming! (100x health)` : `🌊 Wave ${this.wave}: ${this.queue.length} players are coming for the Mob Heart!${twist ? ` ${twist.name}!` : ''}`);
  }

  private endWave() {
    this.phase = 'rest';
    this.endAt = this.now() + REST_SECS;
    this.heart = Math.min(this.heartMax, this.heart + this.heartMax * 0.15);
    this.best = Math.max(this.best, this.wave);
    for (const p of this.players.values()) if (p.team === 0) { p.gems += 10 + this.wave * 2; this.dirtyMe.add(p.id); }
    this.toast(`✅ Wave ${this.wave} beaten! +${10 + this.wave * 2} gems. Mine, eat and upgrade before the next one.`);
    this.stateDirty = true;
    gameEvent('win');
    offerCards(`Wave ${this.wave} beaten!`, CARDS);
  }

  private gameOver() {
    this.phase = 'over';
    this.endAt = this.now() + OVER_SECS;
    this.best = Math.max(this.best, this.wave - 1);
    this.projs = [];
    this.queue = [];
    for (const p of this.players.values()) if (!p.bot) this.send(p.id, { t: 'over', wave: this.wave, kos: p.kos, mobs: p.team === 0 });
    this.toast(`💔 The players broke the Mob Heart on wave ${this.wave}!`);
    this.stateDirty = true;
  }

  private reset() {
    this.world = new World(Math.floor(Math.random() * 1e9));
    this.mined.clear();
    this.changes = [];
    this.send(-1, { t: 'world', seed: this.world.seed, mods: [] });
    for (const p of [...this.players.values()]) if (p.wave) this.players.delete(p.id);
    for (const p of this.players.values()) {
      p.gems = 0; p.apples = 0; p.up = [0, 0, 0, 0, 0]; p.pow = [0, 0, 0, 0]; p.kos = 0; p.abilAt = 0; p.sprint = 0;
      if (!p.bot && KINDS[p.kind].boss) { p.kind = K.player; }
      this.respawn(p);
      this.dirtyMe.add(p.id);
    }
    resetPerks();
    this.wave = 0;
    this.armor = 0;
    this.heartMax = HEART_HP;
    this.heart = HEART_HP;
    this.beatUsed = false;
    this.phase = 'rest';
    this.endAt = this.now() + FIRST_REST;
    this.rosterDirty = true;
    this.stateDirty = true;
    this.toast('A new island! Get ready for wave 1.');
  }

  /** The host runs this about 20 times a second. */
  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'rest') {
      if (t >= this.endAt) this.startWave();
    } else if (this.phase === 'wave') {
      if (this.queue.length && t >= this.spawnAt && [...this.players.values()].filter((p) => p.wave).length < 30) {
        const kind = this.queue.shift()!;
        const np = this.add(KINDS[kind].name, true, kind, true);
        // Advanced: some players bring a power-up of their own, more of them every wave
        const pow = this.wavePow >= 0 ? this.wavePow : advanced() && Math.random() < Math.min(0.4, this.wave * 0.04) ? Math.floor(Math.random() * 3) : -1;
        if (pow >= 0) np.pow[pow] = 1e9;
        this.spawnAt = t + (this.wave < 3 ? 1.2 : 0.7);
        this.stateDirty = true;
      }
      if (!this.queue.length && ![...this.players.values()].some((p) => p.wave)) this.endWave();
    } else if (this.phase === 'over') {
      if (t >= this.endAt) this.reset();
    }
    if (perk('heart') && this.phase !== 'over' && this.heart < this.heartMax) { this.heart = Math.min(this.heartMax, this.heart + perk('heart') * 1.5 * dt); this.stateDirty = true; }
    if (this.phase !== 'over') {
      for (const p of this.players.values()) if (p.bot && !p.dead) this.botTick(p, t, dt);
      this.projTick(dt);
    }
    for (const p of [...this.players.values()]) {
      if (!p.dead || t < p.dead) continue;
      if (p.wave) { this.players.delete(p.id); this.stateDirty = true; continue; }
      this.respawn(p);
      this.dirtyMe.add(p.id);
    }
    // power-ups running out
    for (const p of this.players.values()) {
      if (p.bot) continue;
      for (let i = 0; i < p.pow.length; i++) if (p.pow[i] && p.pow[i] <= t) { p.pow[i] = 0; this.dirtyMe.add(p.id); }
    }
    if (this.changes.length) { this.send(-1, { t: 'b', m: this.changes }); this.changes = []; }
    for (const id of this.dirtyMe) { const p = this.players.get(id); if (p && !p.bot) this.sendMe(p); }
    this.dirtyMe.clear();
    if (this.rosterDirty) { this.rosterDirty = false; this.sendRoster(); }
    if (this.stateDirty && t - this.lastState > 0.25) { this.stateDirty = false; this.lastState = t; this.sendState(); }
  }

  private projTick(dt: number) {
    for (const pr of this.projs) {
      pr.life -= dt;
      pr.vy -= (pr.kind === 2 ? 20 : 5) * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      let hit = this.world.solidAt(Math.floor(pr.x), Math.floor(pr.y), Math.floor(pr.z));
      let who: P | null = null;
      for (const q of this.players.values()) {
        if (q.dead || q.team === pr.team) continue;
        const kq = KINDS[q.kind];
        if (Math.hypot(q.x - pr.x, q.z - pr.z) < kq.r + 0.45 && pr.y > q.y - 0.2 && pr.y < q.y + kq.h + 0.2) { who = q; hit = true; break; }
      }
      const atHeart = pr.team === 1 && this.heartDist(pr.x, pr.y - 0.8, pr.z) < 0.4;
      if (atHeart) hit = true;
      if (!hit && pr.life > 0) continue;
      pr.life = 0;
      const owner = this.players.get(pr.owner) ?? null;
      if (pr.splash) {
        this.fx({ k: 'splash', x: pr.x, y: pr.y, z: pr.z, r: pr.splash });
        if (owner) this.area(owner, pr.x, pr.y - 0.5, pr.z, pr.splash, pr.dmg, 3, false);
      } else if (who) this.hurt(who, pr.dmg, owner, pr.vx * 0.08, pr.vz * 0.08, 1.5);
      else if (atHeart) this.hurtHeart(pr.dmg, owner);
    }
    this.projs = this.projs.filter((p) => p.life > 0);
  }

  snapshot(): ToFriend {
    const ps: number[] = [];
    const t = this.now();
    for (const p of this.players.values()) {
      const flags = (p.pow[0] > t || p.sprint > t ? 1 : 0) | (p.pow[1] > t ? 2 : 0) | (p.pow[2] > t ? 4 : 0) | (p.pow[3] > t ? 8 : 0);
      ps.push(p.id, p.kind, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(p.yaw * 100), Math.round(p.pitch * 100),
        Math.ceil(p.hp), maxHpOf(p.kind, p.up), p.swing, p.dead ? 1 : 0, flags);
    }
    const pr: number[] = [];
    for (const q of this.projs) pr.push(q.kind, Math.round(q.x * 10), Math.round(q.y * 10), Math.round(q.z * 10), Math.round(Math.atan2(q.vx, q.vz) * 100), Math.round(Math.atan2(q.vy, Math.hypot(q.vx, q.vz)) * 100));
    return { t: 's', time: t, ps, pr };
  }

  // ---------- bots ----------
  private botTick(p: P, t: number, dt: number) {
    const ai = p.ai!;
    const k = KINDS[p.kind];
    const b = p.body;
    let goal: [number, number, number] | null = null;
    let target: P | null = null;
    let atHeart = false;
    let want = 0; // how close to get
    if (p.team === 1) {
      // players: fight mobs close by, otherwise go for the Mob Heart
      let fd = k.boss ? 9 : k.atk.type === 'shoot' ? 13 : 7;
      for (const q of this.players.values()) {
        if (!this.foe(p, q)) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < fd && Math.abs(q.y - p.y) < 4 + (k.fly ? 10 : 0)) { fd = d; target = q; }
      }
      if (target) { goal = [target.x, target.y, target.z]; want = k.atk.type === 'shoot' || k.atk.type === 'laser' ? 9 : 0.8; }
      else { goal = [HEART.x, HEART.y, HEART.z]; want = k.atk.type === 'shoot' ? 8 : k.atk.type === 'laser' ? 7 : 0.5; atHeart = true; }
    } else {
      // mobs: guard the heart
      let fd = 22;
      for (const q of this.players.values()) {
        if (!this.foe(p, q)) continue;
        const dh = Math.hypot(q.x - HEART.x, q.z - HEART.z);
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (dh > 24 && d > 6) continue;
        const score = d + (KINDS[q.kind].boss ? -4 : 0) + dh * 0.3;
        if (score < fd) { fd = score; target = q; }
      }
      if (target) {
        goal = [target.x, target.y, target.z];
        want = k.atk.type === 'shoot' ? 9 : k.atk.type === 'potion' ? 8 : 0.8;
      } else {
        if (!ai.goal || t > ai.goalAt) {
          const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 4;
          ai.goal = [HEART.x + Math.cos(a) * r, DEN_Y, HEART.z + Math.sin(a) * r];
          ai.goalAt = t + 3 + Math.random() * 3;
        }
        goal = ai.goal;
        want = 0.5;
      }
    }
    // abilities
    if (t >= p.abilAt && this.phase === 'wave') {
      const near = (r: number) => [...this.players.values()].filter((q) => this.foe(p, q) && Math.hypot(q.x - p.x, q.z - p.z) < r);
      const max = maxHpOf(p.kind, p.up);
      let use = false;
      if (k.id === 'groaner' || k.id === 'brewbeak') use = p.hp < max * 0.55;
      else if (k.id === 'rattlebones') use = near(12).length >= 2;
      else if (k.id === 'fizzlump' || k.id === 'rumblor' || k.id === 'big' || k.id === 'head') { const n = near(k.id === 'rumblor' ? 5 : 4); use = n.length >= 2 || n.some((q) => KINDS[q.kind].boss) || (k.id === 'head' && atHeart && this.heartDist(p.x, p.y, p.z) < 4); }
      else if (k.id === 'shoes') use = near(6).length >= 1 || this.heartDist(p.x, p.y, p.z) < 5;
      else if (k.id === 'blinkstalk') use = !!target && Math.hypot(target.x - p.x, target.z - p.z) > 9;
      if (use) {
        let dx = Math.sin(p.yaw), dz = Math.cos(p.yaw), dy = 0;
        if (target) { const tx = target.x - p.x, ty = target.y + 1 - this.eye(p), tz = target.z - p.z, l = Math.hypot(tx, ty, tz) || 1; dx = tx / l; dy = ty / l; dz = tz / l; }
        this.ability(p, dx, dy, dz, [p.x, p.y, p.z]);
      }
    }
    // moving
    let mx = 0, mz = 0, fly = 0;
    if (goal) {
      const dx = goal[0] - p.x, dz = goal[2] - p.z;
      let d = Math.hypot(dx, dz);
      if (atHeart) d = this.heartDist(p.x, p.y, p.z) + (k.fly ? 0 : 0);
      if (d > want) { const l = Math.hypot(dx, dz) || 1; mx = dx / l; mz = dz / l; }
      if (Math.hypot(dx, dz) > 0.2) p.yaw = Math.atan2(dx, dz);
      if (k.fly) {
        const wantY = (target ? target.y + 2 : HEART.y + 3.5);
        fly = Math.max(-1, Math.min(1, (wantY - p.y) * 0.5));
      }
    }
    // attacking
    const aimAt = target ? [target.x, target.y + KINDS[target.kind].h * 0.5, target.z] : atHeart ? [HEART.x, HEART.y + 1, HEART.z] : null;
    if (aimAt && t >= p.cd && this.phase === 'wave') {
      const ox = p.x, oy = this.eye(p), oz = p.z;
      let tx = aimAt[0] - ox, ty = aimAt[1] - oy, tz = aimAt[2] - oz;
      const dist = Math.hypot(tx, tz);
      const type = k.atk.type;
      const range = type === 'melee' ? (k.atk.reach ?? 2.3) + (target ? KINDS[target.kind].r : HEART.r) : type === 'stomp' ? (k.atk.reach ?? 3) + 1 : (k.atk.range ?? 20) * 0.6;
      if (type === 'potion') ty += dist * dist * 0.035; // lob it
      else if (type === 'shoot') ty += dist * dist * 0.004;
      if (dist < range) {
        const l = Math.hypot(tx, ty, tz) || 1;
        p.pitch = Math.asin(Math.max(-1, Math.min(1, ty / l)));
        this.attack(p, tx / l, ty / l, tz / l);
      }
    }
    // stuck? jump, then dig through (players are miners too)
    const moved = Math.hypot(b.x - ai.lastX, b.z - ai.lastZ);
    ai.lastX = b.x; ai.lastZ = b.z;
    if ((mx || mz) && moved < 0.02 * (dt / 0.05)) ai.stuckFor += dt; else ai.stuckFor = Math.max(0, ai.stuckFor - dt);
    if (ai.stuckFor > 0.3) ai.jumpUntil = t + 0.5;
    if (!k.fly && p.team === 1 && ai.stuckFor > 0.9 && t > ai.digAt) {
      ai.digAt = t + (k.boss ? 0.3 : k.id === 'big' ? 0.5 : 0.8);
      // look at the cells just ahead along x, along z and on the diagonal, and dig the first block in the way
      const ax = Math.sign(mx) * (k.r + 0.4), az = Math.sign(mz) * (k.r + 0.4);
      const cells: [number, number][] = [];
      if (ax) for (let zc = Math.floor(p.z - k.r + 0.01); zc <= Math.floor(p.z + k.r - 0.01); zc++) cells.push([Math.floor(p.x + ax), zc]);
      if (az) for (let xc = Math.floor(p.x - k.r + 0.01); xc <= Math.floor(p.x + k.r - 0.01); xc++) cells.push([xc, Math.floor(p.z + az)]);
      if (ax && az) cells.push([Math.floor(p.x + ax), Math.floor(p.z + az)]);
      dig: for (const [fx, fz] of cells) {
        for (let y = Math.floor(p.y + 0.05); y <= Math.floor(p.y + k.h - 0.05); y++) {
          const tp = this.world.get(fx, y, fz);
          if (!inside(fx, y, fz) || !BLOCK_HITS[tp]) continue;
          const i = idx(fx, y, fz);
          const hits = (this.mined.get(i) ?? 0) + (k.boss ? 5 : 1);
          if (hits >= BLOCK_HITS[tp]) this.breakBlock(i, null); else this.mined.set(i, hits);
          p.swing++;
          break dig;
        }
      }
    }
    if (ai.stuckFor > 4 && p.team === 0) { ai.goal = null; ai.stuckFor = 0; }
    const speed = speedOf(p.kind, p.up, p.pow[0] > t, p.sprint > t) * (p.team === 1 ? (modOn('sleepy') ? 0.45 : 0.85) : 1);
    step(this.world, b, mx, mz, t < ai.jumpUntil, speed, dt, k.fly ? fly : undefined, k.jump ?? JUMP);
    p.x = b.x; p.y = b.y; p.z = b.z;
  }
}


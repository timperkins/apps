// Zombie Invasion's rules, from Tim's message. No DOM here: the host's game is the real one and friends get snapshots.
//
// - You're on a platform (see map.ts). Waves of zombies come up the ramps on the edges; every couple of waves they
//   get tougher and there are more of them.
// - Knock out zombies for money. Turrets you own earn you half the money for the zombies they knock out.
// - Buy auto turrets, bombs (blow up when zombies break them, hurting every zombie nearby) and barricades (lots of
//   health, block zombies).
// - You start with a bat and a crossbow and 100 health. Level up health (+25 a level, up to 1,000), melee
//   (bat → spiked bat → machete → battle axe → Death Scythe) and ranged (crossbow → fast bow → multi-shot bow →
//   repeater → bazooka).
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { cleanCharacter, type Character } from '../../hub/character';
import { CURE_REACH, JOBS, addHelper, cureTarget, helperName, helperTick, type Helper } from './helpers';
import { DOWN_RAMP, FLOOR_Y, GATE_LEN, GATES, GROUND_Y, HALF, HIGH, PIT, UP_RAMP, floorAt } from './map';

export const MAX_PLAYERS = 8;

// ---------- weapons and upgrades ----------
export interface Melee { id: 'bat' | 'spikedBat' | 'machete' | 'axe' | 'scythe'; name: string; icon: string; dmg: number; cd: number; reach: number; hits: number; cost: number }
export interface Ranged { id: 'crossbow' | 'fastBow' | 'multiBow' | 'repeater' | 'bazooka'; name: string; icon: string; dmg: number; cd: number; speed: number; shots: number; splash: number; cost: number }

export const MELEE: Melee[] = [
  { id: 'bat', name: 'Bat', icon: '🏏', dmg: 20, cd: 0.5, reach: 2.2, hits: 1, cost: 0 },
  { id: 'spikedBat', name: 'Spiked Bat', icon: '🏏', dmg: 34, cd: 0.48, reach: 2.3, hits: 2, cost: 300 },
  { id: 'machete', name: 'Machete', icon: '🔪', dmg: 42, cd: 0.32, reach: 2.3, hits: 2, cost: 900 },
  { id: 'axe', name: 'Battle Axe', icon: '🪓', dmg: 95, cd: 0.62, reach: 2.6, hits: 4, cost: 2200 },
  { id: 'scythe', name: 'Death Scythe', icon: '☠️', dmg: 170, cd: 0.45, reach: 3.4, hits: 99, cost: 5500 },
];
export const RANGED: Ranged[] = [
  { id: 'crossbow', name: 'Crossbow', icon: '🏹', dmg: 26, cd: 0.8, speed: 45, shots: 1, splash: 0, cost: 0 },
  { id: 'fastBow', name: 'Fast Bow', icon: '🏹', dmg: 22, cd: 0.32, speed: 50, shots: 1, splash: 0, cost: 350 },
  { id: 'multiBow', name: 'Multi-shot Bow', icon: '🎯', dmg: 20, cd: 0.42, speed: 50, shots: 3, splash: 0, cost: 1000 },
  { id: 'repeater', name: 'Repeater', icon: '⚙️', dmg: 32, cd: 0.16, speed: 60, shots: 1, splash: 0, cost: 2400 },
  { id: 'bazooka', name: 'Bazooka', icon: '🚀', dmg: 140, cd: 1.0, speed: 30, shots: 1, splash: 4, cost: 6000 },
];
export const HP_BASE = 100, HP_STEP = 25, HP_MAX = 1000;
export const HP_LEVELS = (HP_MAX - HP_BASE) / HP_STEP; // 36
/** Advanced mode's cards, one pick after every wave. */
const CARDS: Card[] = [
  { id: 'dmg', icon: '💪', name: 'Strong Arms', note: 'You hit 25% harder.' },
  { id: 'rate', icon: '⚡', name: 'Quick Hands', note: 'You attack 18% faster.' },
  { id: 'multi', icon: '🎯', name: 'Extra Arrow', note: 'Shoot one more arrow every time.', max: 4 },
  { id: 'boom', icon: '💥', name: 'Boom Tips', note: 'Arrows may explode (20% more often each time).', max: 4 },
  { id: 'vamp', icon: '❤️', name: 'Snack Break', note: 'Heal 4 health for every zombie you knock out.' },
  { id: 'skin', icon: '🛡️', name: 'Thick Jacket', note: 'Zombies hurt you 15% less.' },
  { id: 'ice', icon: '❄️', name: 'Frosty Hits', note: 'Your hits slow zombies down for longer.', max: 3 },
  { id: 'turret', icon: '🔧', name: 'Turret Tune-up', note: 'Your turrets do 40% more damage.' },
  { id: 'cash', icon: '💰', name: 'Deep Pockets', note: 'Zombies pay 30% more.' },
  { id: 'chain', icon: '🌩️', name: 'Zap Chain', note: 'Knocking one out zaps another one close by.', max: 3 },
];
/** Special zombies in Advanced mode. The number is added to a zombie's kind (x10) so everyone's screen can show it. */
export const ELITE = { none: 0, tank: 1, fast: 2, bomber: 3 } as const;

export const hpCost = (lv: number) => 50 + lv * 15;
export const maxHp = (lv: number) => HP_BASE + HP_STEP * lv;

// ---------- things you buy and put down ----------
export const OBJ = { turret: 0, barricade: 1, bomb: 2 } as const;
export const ITEMS = [
  { type: OBJ.turret, key: 'turret', name: 'Auto Turret', icon: '🔫', cost: 400, hp: 160, max: 6, about: 'Shoots zombies by itself. You get half the money for its knockouts.' },
  { type: OBJ.barricade, key: 'barricade', name: 'Barricade', icon: '🧱', cost: 250, hp: 700, max: 8, about: 'Lots of health. Zombies have to break it to get past.' },
  { type: OBJ.bomb, key: 'bomb', name: 'Bomb', icon: '💣', cost: 300, hp: 50, max: 8, about: 'When zombies break it (or you shoot it), it blows up every zombie nearby.' },
] as const;
export const TURRET = { range: 18, cd: 0.3, dmg: 11 };
export const BOMB = { r: 5.5, dmg: 450 };
export const BARRICADE = { hl: 1.9, hd: 0.4 };

// ---------- zombies ----------
export const ZK = { walker: 0, runner: 1, brute: 2, giant: 3, colossus: 4 } as const;
export const ZOMBIES = [
  { name: 'Walker', hp: 40, speed: 1.8, dmg: 10, cd: 1.0, reach: 1.1, r: 0.35, money: 10 },
  { name: 'Runner', hp: 26, speed: 3.7, dmg: 7, cd: 0.7, reach: 1.0, r: 0.32, money: 15 },
  { name: 'Brute', hp: 220, speed: 1.15, dmg: 26, cd: 1.4, reach: 1.5, r: 0.55, money: 40 },
  { name: 'Giant', hp: 1600, speed: 1.0, dmg: 45, cd: 1.6, reach: 2.2, r: 0.9, money: 300 },
  { name: 'Colossus', hp: 2200, speed: 1.15, dmg: 40, cd: 1.8, reach: 3.2, r: 1.7, money: 800 },
];
/** MONSTER MODE: a truck you call when its fuel is full, and the Colossus, whose slams you have to run from. */
export const TRUCK = { hp: 500, secs: 25, fuel: 1.5, perKo: 4, dmg: 24, reach: 1.7 };
export const SLAM = { every: 6, warn: 1.3, r: 4.5, dmg: 45 };
export const colossusWave = (wave: number) => wave % 4 === 3;
export const MAX_ALIVE = 32;
/** Every couple of waves the zombies get tougher. */
export const toughness = (wave: number) => 1 + 0.22 * Math.floor((wave - 1) / 2);

export function waveList(wave: number, seed = wave * 7919): number[] {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n = 6 + 4 * (wave - 1);
  const out: number[] = [];
  const runners = wave >= 3 ? 0.25 : 0;
  const brutes = wave >= 4 ? Math.min(0.2, 0.04 * (wave - 3)) : 0;
  for (let i = 0; i < n; i++) {
    const r = rnd();
    out.push(r < brutes ? ZK.brute : r < brutes + runners ? ZK.runner : ZK.walker);
  }
  if (wave % 5 === 0) for (let i = 0; i < wave / 5; i++) out.splice(Math.floor(out.length * (0.5 + i * 0.1)), 0, ZK.giant);
  return out;
}

// ---------- moving ----------
export const GRAV = 22, JUMP = 7.5, STEP_UP = 0.55, PLAYER_SPEED = 5.2;
export interface Body { x: number; y: number; z: number; vy: number; ground: boolean }

const inR = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
const onPlatform = (x: number, z: number) => Math.abs(x) <= HALF && Math.abs(z) <= HALF;
const onGate = (x: number, z: number) => GATES.some((g) => {
  const along = g.dx ? (x - g.x) * g.dx : (z - g.z) * g.dz;
  const across = g.dx ? z - g.z : x - g.x;
  return along >= -0.01 && along <= GATE_LEN && Math.abs(across) <= g.w / 2;
});
const railed = (x: number, z: number) => inR(HIGH, x, z) || inR(UP_RAMP, x, z);

/** Can something standing at (x, z) step to (nx, nz)? */
function canStep(b: Body, x: number, z: number, nx: number, nz: number, player: boolean) {
  const f = floorAt(nx, nz);
  if (f > b.y + STEP_UP) return false; // a wall
  if (Math.abs(nx) > 70 || Math.abs(nz) > 70) return false;
  // the low walls around the platform: only the zombie ramps go through
  if (onPlatform(x, z) && !onPlatform(nx, nz) && !onGate(nx, nz)) return false;
  if (!onPlatform(x, z) && onPlatform(nx, nz) && !onGate(x, z)) return false;
  if (player && !onPlatform(nx, nz) && !onGate(nx, nz)) return false;
  // railings on the tall platform and the ramp up to it
  if (railed(x, z) && !railed(nx, nz) && f < b.y - 0.6) return false;
  if (!railed(x, z) && railed(nx, nz) && !inR(UP_RAMP, nx, nz)) return false;
  return true;
}

export function step(b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number, player: boolean, blocked?: (x: number, z: number) => boolean) {
  const dx = mx * speed * dt, dz = mz * speed * dt;
  const tryMove = (nx: number, nz: number) => canStep(b, b.x, b.z, nx, nz, player) && !blocked?.(nx, nz);
  if (dx || dz) {
    if (tryMove(b.x + dx, b.z + dz)) { b.x += dx; b.z += dz; }
    else if (dx && tryMove(b.x + dx, b.z)) b.x += dx;
    else if (dz && tryMove(b.x, b.z + dz)) b.z += dz;
  }
  const f = floorAt(b.x, b.z);
  if (jump && b.ground) { b.vy = JUMP * (player && modOn('moon') ? 1.7 : 1); b.ground = false; }
  if (b.ground && b.y - f < STEP_UP && b.vy <= 0) { b.y = f; b.vy = 0; return; }
  b.vy -= GRAV * (player && modOn('moon') ? 0.45 : 1) * dt;
  b.y += b.vy * dt;
  if (b.y <= f) { b.y = f; b.vy = 0; b.ground = true; } else b.ground = false;
}

// ---------- finding the way (zombies) ----------
type Region = 'out' | 'main' | 'pit' | 'high';
function region(x: number, y: number, z: number): Region {
  if (inR(HIGH, x, z)) return 'high';
  if (inR(UP_RAMP, x, z)) return x < (UP_RAMP.x0 + UP_RAMP.x1) / 2 ? 'high' : 'pit';
  if (inR(PIT, x, z)) return y > PIT.y + 1 ? 'main' : 'pit';
  if (inR(DOWN_RAMP, x, z)) return z > (DOWN_RAMP.z0 + DOWN_RAMP.z1) / 2 ? 'main' : 'pit';
  if (onPlatform(x, z)) return 'main';
  if (onGate(x, z) && y > (FLOOR_Y + GROUND_Y) / 2) return 'main';
  return 'out';
}
const ORDER: Region[] = ['out', 'main', 'pit', 'high'];
const RAMP_DOWN: [number, number, number, number] = [(DOWN_RAMP.x0 + DOWN_RAMP.x1) / 2, DOWN_RAMP.z1 + 1, (DOWN_RAMP.x0 + DOWN_RAMP.x1) / 2, DOWN_RAMP.z0 - 1.5];
const RAMP_UP: [number, number, number, number] = [UP_RAMP.x1 + 1.2, (UP_RAMP.z0 + UP_RAMP.z1) / 2, UP_RAMP.x0 - 1.5, (UP_RAMP.z0 + UP_RAMP.z1) / 2];

/** Where to walk next to get from (x, y, z) toward (tx, ty, tz). */
export function nextStep(x: number, y: number, z: number, tx: number, ty: number, tz: number): [number, number] {
  const a = region(x, y, z), b = region(tx, ty, tz);
  if (a === b) return [tx, tz];
  const up = ORDER.indexOf(b) > ORDER.indexOf(a);
  const from = up ? a : ORDER[ORDER.indexOf(a) - 1];
  // the link between `from` and the region after it, walked forward (up) or backward
  let p: [number, number, number, number];
  if (from === 'out') {
    // nearest zombie ramp
    let best: (typeof GATES)[number] = GATES[0], bd = Infinity;
    for (const g of GATES) { const d = Math.hypot(g.x + g.dx * GATE_LEN - x, g.z + g.dz * GATE_LEN - z); if (d < bd) { bd = d; best = g; } }
    p = [best.x + best.dx * (GATE_LEN + 1), best.z + best.dz * (GATE_LEN + 1), best.x - best.dx * 1.5, best.z - best.dz * 1.5];
  } else if (from === 'main') p = RAMP_DOWN;
  else p = RAMP_UP;
  const [ax, az, bx, bz] = up ? p : [p[2], p[3], p[0], p[1]];
  // on the way: head for the start of the link, then straight through it
  const along = Math.hypot(bx - ax, bz - az);
  const toA = Math.hypot(ax - x, az - z), toB = Math.hypot(bx - x, bz - z);
  if (toB < along && toA < along + 0.5) return [bx, bz];
  return toA < 1.2 ? [bx, bz] : [ax, az];
}

// ---------- messages ----------
export type Phase = 'rest' | 'wave' | 'over';
export interface Save { money: number; hpLv: number; melee: number; ranged: number }
export type ToHost =
  /** Something bought with O-coins. */
  | { t: 'boost'; b: string }
  | { t: 'hi'; name: string; look?: Character; save?: Save }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; held: number }
  | { t: 'atk'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'buy'; what: 'hp' | 'melee' | 'ranged' }
  | { t: 'place'; item: number; x: number; z: number; rot: number }
  | { t: 'skip' }
  /** Use this wave's cure on the zombie in front of you. */
  | { t: 'cure' }
  /** MONSTER MODE: call your truck, or hop out of it. */
  | { t: 'truck' };
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'state'; phase: Phase; wave: number; endAt: number; left: number; best: number; monster?: boolean }
  | { t: 'roster'; ps: [number, string, Character][] }
  /** Snapshot. ps: id, x, y, z, yaw, pitch, hp, max, held, swing, dead, melee, ranged (x100 for positions and angles).
   *  zs: id, kind, x, y, z, yaw, hp %, attacking. os: id, type, x, z, rot, hp %, aim. pr: kind, x, y, z, yaw. hs: the helpers (helpers.ts). */
  | { t: 's'; time: number; ps: number[]; zs: number[]; os: number[]; pr: number[]; hs: number[]; /** Trucks being driven: id, health. */ tr?: number[] }
  | { t: 'me'; money: number; hpLv: number; melee: number; ranged: number; kills: number; cures: number; /** Truck fuel, 0 to 100. */ fuel?: number }
  /** A zombie turned back into a person. by: whose cure it was, lv: over 1 if a helper you had got better instead. */
  | { t: 'cured'; id: number; job: number; by: number; lv: number; x: number; y: number; z: number }
  | { t: 'tp'; x: number; y: number; z: number }
  | { t: 'fx'; k: 'boom' | 'hit' | 'ko' | 'shot' | 'swing' | 'break' | 'hurt' | 'warn' | 'fling' | 'say' | 'toss' | 'tap' | 'sing'; x: number; y: number; z: number; r?: number; a?: number[]; c?: number; s?: string }
  | { t: 'msg'; text: string }
  | { t: 'over'; wave: number };
export const PS = 13, ZS = 8, OS = 7, PR = 6;

// ---------- the host ----------
export interface P {
  id: number; name: string; look: Character;
  x: number; y: number; z: number; yaw: number; pitch: number; held: number;
  hp: number; dead: number; swing: number; cd: number;
  money: number; hpLv: number; melee: number; ranged: number; kills: number;
  /** MONSTER MODE: truck health (0: walking), when it runs out, fuel, and how fast it's going. */
  truck: number; truckEnd: number; fuel: number; lx: number; lz: number; v: number;
  /** Cures left this wave. */
  cures: number;
}
export interface Z { id: number; kind: number; x: number; y: number; z: number; yaw: number; hp: number; max: number; elite: number; slow: number; body: Body; cd: number; atk: number; dmg: number; stuck: number; /** Dancing to the Pop Star until then. */ dance: number; /** The Colossus's next slam, and when a truck can hit this one again. */ slamAt?: number; slam?: { x: number; y: number; z: number; at: number }; run?: number }
export interface O { id: number; type: number; x: number; y: number; z: number; rot: number; hp: number; max: number; owner: number; cd: number; aim: number }
interface Proj { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; owner: number; dmg: number; splash: number; hit: Set<number> }

/** Which wave you've safely finished if you're knocked out on `wave`: every 5th one (the Giant's) counts. */
export const checkpoint = (wave: number) => Math.floor(Math.max(0, wave - 1) / 5) * 5;
export const REST_SECS = 20, FIRST_REST = 15, OVER_SECS = 10, RESPAWN = 6;
const SPAWN_AT: [number, number] = [0, 6];

export class Host {
  players = new Map<number, P>();
  zombies = new Map<number, Z>();
  objs = new Map<number, O>();
  /** The people you cured. */
  helpers: Helper[] = [];
  nextHelper = Math.floor(Math.random() * 40);
  phase: Phase = 'rest';
  wave = 0;
  best = 0;
  /** MONSTER MODE is on, for everyone in the game. */
  monster = false;
  endAt = FIRST_REST;
  out: { to: number; m: ToFriend }[] = [];
  private projs: Proj[] = [];
  private queue: number[] = [];
  private spawnAt = 0;
  private nextId = 0;
  private nextZ = 1;
  private nextO = 1;
  private start = performance.now();
  private dirtyMe = new Set<number>();
  private stateDirty = true;
  private rosterDirty = false;
  private lastState = 0;

  now() { return (performance.now() - this.start) / 1000; }
  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  toast(text: string) { this.send(-1, { t: 'msg', text }); }
  fx(m: Omit<Extract<ToFriend, { t: 'fx' }>, 't'>) { this.send(-1, { t: 'fx', ...m }); }
  touchMe(id: number) { this.dirtyMe.add(id); }
  addObj(o: Omit<O, 'id'>) { const id = this.nextO++; this.objs.set(id, { ...o, id }); }
  humans() { return this.players.size; }
  left() { return this.queue.length + this.zombies.size; }

  join(name: string, look?: unknown, save?: Partial<Save>) {
    const id = this.nextId++;
    const n = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    const p: P = {
      id, name: name.slice(0, 14) || 'Survivor', look: cleanCharacter(look),
      x: SPAWN_AT[0], y: FLOOR_Y, z: SPAWN_AT[1], yaw: Math.PI, pitch: 0, held: 1,
      hp: 0, dead: 0, swing: 0, cd: 0,
      money: save ? n(save.money, 1e9) : 200, hpLv: n(save?.hpLv, HP_LEVELS), melee: n(save?.melee, MELEE.length - 1), ranged: n(save?.ranged, RANGED.length - 1), kills: 0, cures: 1,
      truck: 0, truckEnd: 0, fuel: 100, lx: 0, lz: 0, v: 0,
    };
    this.players.set(id, p);
    this.respawn(p);
    this.send(id, { t: 'welcome', id });
    this.rosterDirty = true;
    this.stateDirty = true;
    this.dirtyMe.add(id);
    if (id !== 0) this.toast(`${p.name} joined`);
    return id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.rosterDirty = true;
    this.toast(`${p.name} left`);
  }

  private respawn(p: P) {
    const a = Math.random() * Math.PI * 2;
    p.x = SPAWN_AT[0] + Math.cos(a) * 1.5; p.y = FLOOR_Y; p.z = SPAWN_AT[1] + Math.sin(a) * 1.5;
    p.hp = maxHp(p.hpLv);
    p.dead = 0; p.truck = 0;
    this.send(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z });
  }

  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    const t = this.now();
    switch (m.t) {
      case 'p':
        if (p.dead) return;
        p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch; p.held = m.held ? 1 : 0;
        break;
      case 'atk': {
        if (p.dead || this.phase === 'over') return;
        const w = p.held ? RANGED[p.ranged] : MELEE[p.melee];
        if (t < p.cd - 0.05) return;
        const mine = id === 0;
        p.cd = t + w.cd * (mine ? Math.pow(0.82, perk('rate')) * (modOn('quick') ? 0.45 : 1) : 1);
        p.swing++;
        const l = Math.hypot(m.dx, m.dy, m.dz) || 1;
        if (p.held) this.shoot(p, m.ox, m.oy, m.oz, m.dx / l, m.dy / l, m.dz / l);
        else this.melee(p, m.dx / l, m.dz / l);
        break;
      }
      case 'buy': {
        if (m.what === 'hp' && p.hpLv < HP_LEVELS && p.money >= hpCost(p.hpLv)) {
          p.money -= hpCost(p.hpLv); p.hpLv++;
          if (!p.dead) p.hp = Math.min(maxHp(p.hpLv), p.hp + HP_STEP);
        } else if (m.what === 'melee' && p.melee < MELEE.length - 1 && p.money >= MELEE[p.melee + 1].cost) {
          p.melee++; p.money -= MELEE[p.melee].cost;
          this.toast(`${p.name} got the ${MELEE[p.melee].name}!`);
        } else if (m.what === 'ranged' && p.ranged < RANGED.length - 1 && p.money >= RANGED[p.ranged + 1].cost) {
          p.ranged++; p.money -= RANGED[p.ranged].cost;
          this.toast(`${p.name} got the ${RANGED[p.ranged].name}!`);
        } else return;
        this.dirtyMe.add(id);
        break;
      }
      case 'place': {
        const item = ITEMS[m.item];
        if (!item || p.dead || this.phase === 'over') return;
        if (p.money < item.cost) { this.send(id, { t: 'msg', text: `${item.name} costs $${item.cost}` }); return; }
        const mine = [...this.objs.values()].filter((o) => o.owner === id && o.type === item.type).length;
        if (mine >= item.max) { this.send(id, { t: 'msg', text: `You can have ${item.max} ${item.name.toLowerCase()}s at a time` }); return; }
        if (Math.hypot(m.x - p.x, m.z - p.z) > 6) return;
        const y = floorAt(m.x, m.z);
        if (Math.abs(y - p.y) > 1.2 || !onPlatform(m.x, m.z) && !onGate(m.x, m.z)) { this.send(id, { t: 'msg', text: 'Can’t put that there' }); return; }
        for (const o of this.objs.values()) if (Math.hypot(o.x - m.x, o.z - m.z) < (o.type === OBJ.barricade || item.type === OBJ.barricade ? 1.2 : 1.0)) { this.send(id, { t: 'msg', text: 'Too close to something else' }); return; }
        p.money -= item.cost;
        const o: O = { id: this.nextO++, type: item.type, x: m.x, y, z: m.z, rot: m.rot, hp: item.hp, max: item.hp, owner: id, cd: 0, aim: m.rot };
        this.objs.set(o.id, o);
        this.dirtyMe.add(id);
        break;
      }
      case 'truck':
        if (!this.monster || p.dead || this.phase === 'over') return;
        if (p.truck > 0) this.truckDone(p, false);
        else if (p.fuel >= 100) {
          p.truck = TRUCK.hp; p.truckEnd = t + TRUCK.secs; p.fuel = 0; p.lx = p.x; p.lz = p.z; p.v = 0;
          for (const q of this.players.values()) if (q !== p) this.send(q.id, { t: 'msg', text: `🚙 ${p.name} is driving a MONSTER TRUCK!` });
          this.dirtyMe.add(id);
        }
        break;
      case 'cure': {
        if (p.dead || this.phase !== 'wave') return;
        if (!p.cures) { this.send(id, { t: 'msg', text: '💉 You get a new cure next wave' }); return; }
        const z = cureTarget(this.zombies.values(), p.x, p.y, p.z, p.yaw);
        if (!z) { this.send(id, { t: 'msg', text: `💉 Get within ${CURE_REACH} steps of a zombie to cure it` }); return; }
        p.cures--;
        this.dirtyMe.add(id);
        this.zombies.delete(z.id);
        const { helper: h, fresh } = addHelper(this, z, id);
        this.send(-1, { t: 'cured', id: h.id, job: h.job, by: id, lv: h.lv, x: z.x, y: z.y, z: z.z });
        this.toast(fresh ? `${JOBS[h.job].icon} ${p.name} cured ${helperName(h.id, h.job)}, who ${JOBS[h.job].about}!` : `${JOBS[h.job].icon} ${helperName(h.id, h.job)} got even better (level ${h.lv})!`);
        this.stateDirty = true;
        break;
      }
      case 'boost': p.money += 150; this.dirtyMe.add(p.id); break;
      case 'skip':
        if (id === 0 && this.phase === 'rest') this.endAt = Math.min(this.endAt, t + 0.5);
        break;
    }
  }

  // ---------- fighting ----------
  private melee(p: P, dx: number, dz: number) {
    const w = MELEE[p.melee];
    const hits: [number, Z][] = [];
    for (const z of this.zombies.values()) {
      const ox = z.x - p.x, oz = z.z - p.z, d = Math.hypot(ox, oz);
      const zr = ZOMBIES[z.kind].r;
      if (d > w.reach + zr || Math.abs(z.y - p.y) > 2) continue;
      if (d > 0.4 && (ox * dx + oz * dz) / d < (w.id === 'scythe' ? -0.1 : 0.35)) continue;
      hits.push([d, z]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    for (const [, z] of hits.slice(0, w.hits)) {
      this.hurt(z, w.dmg * this.might(p.id), p.id, 1);
      const d = Math.hypot(z.x - p.x, z.z - p.z) || 1;
      const kb = z.kind >= ZK.brute ? 0.15 : 0.6;
      z.body.x += ((z.x - p.x) / d) * kb; z.body.z += ((z.z - p.z) / d) * kb;
    }
    // bombs go off if you whack them
    for (const o of this.objs.values()) if (o.type === OBJ.bomb && Math.hypot(o.x - p.x, o.z - p.z) < w.reach + 0.4) this.hurtObj(o, 999);
    this.fx({ k: 'swing', x: p.x, y: p.y, z: p.z, c: p.id });
  }

  private shoot(p: P, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const w = RANGED[p.ranged];
    if (Math.hypot(ox - p.x, oz - p.z) > 2 || Math.abs(oy - p.y - 1.4) > 1.5) { ox = p.x; oy = p.y + 1.4; oz = p.z; }
    const mine = p.id === 0, shots = w.shots + (mine ? perk('multi') + (modOn('multishot') ? 4 : 0) : 0);
    for (let i = 0; i < shots; i++) {
      const spread = (i - (shots - 1) / 2) * 0.11;
      const splash = w.splash || (mine && (modOn('boomshot') || Math.random() < perk('boom') * 0.2) ? 2.6 : 0);
      const c = Math.cos(spread), s = Math.sin(spread);
      const vx = dx * c - dz * s, vz = dx * s + dz * c;
      this.projs.push({ kind: w.splash ? 1 : 0, x: ox, y: oy, z: oz, vx: vx * w.speed, vy: dy * w.speed, vz: vz * w.speed, life: 2, owner: p.id, dmg: w.dmg * this.might(p.id), splash, hit: new Set() });
    }
  }

  /** How much harder this player hits (mods and cards only help whoever's game it is). */
  private might(id: number) { return id === 0 ? (1 + perk('dmg') * 0.25) * (modOn('mega') ? 4 : 1) : 1; }

  hurt(z: Z, dmg: number, owner: number, share: number, zap = false) {
    if (z.hp <= 0) return;
    if (z.elite === ELITE.tank) dmg *= 0.6;
    if (owner === 0 && perk('ice')) z.slow = this.now() + perk('ice') * 1.2;
    z.hp -= dmg;
    this.fx({ k: 'hit', x: z.x, y: z.y + 1.2, z: z.z, r: Math.round(dmg) });
    if (z.hp > 0) return;
    this.zombies.delete(z.id);
    const k = ZOMBIES[z.kind];
    const p = this.players.get(owner);
    if (p) {
      p.money += Math.round(k.money * (z.elite ? 2.5 : 1) * share * (owner === 0 ? (1 + perk('cash') * 0.3) * (modOn('rich') ? 5 : 1) : 1) * (1 + 0.1 * Math.floor((this.wave - 1) / 2)));
      p.kills++;
      if (this.monster && !p.truck) p.fuel = Math.min(100, p.fuel + TRUCK.perKo * share);
      this.dirtyMe.add(p.id);
      if (owner === 0) {
        gameEvent('ko');
        if (perk('vamp') && !p.dead) p.hp = Math.min(maxHp(p.hpLv), p.hp + perk('vamp') * 4);
        if (perk('chain') && !zap) {
          let near: Z | null = null, nd = 7;
          for (const o of this.zombies.values()) { const d = Math.hypot(o.x - z.x, o.z - z.z); if (d < nd) { nd = d; near = o; } }
          if (near) { this.fx({ k: 'shot', x: z.x, y: z.y + 1, z: z.z, a: [near.x, near.y + 1.1, near.z] }); this.hurt(near, 40 * perk('chain'), 0, 1, true); }
        }
      }
    }
    if (z.elite === ELITE.bomber) this.burstNear(z);
    this.fx({ k: 'ko', x: z.x, y: z.y, z: z.z, c: z.kind });
    this.stateDirty = true;
  }

  /** A bomber zombie goes pop: step back! It hurts other zombies too. */
  private burstNear(z: Z) {
    this.explode(z.x, z.y + 0.8, z.z, 3.2, 90, -1, 0);
    for (const p of this.players.values()) if (!p.dead && Math.hypot(p.x - z.x, p.z - z.z) < 3 && Math.abs(p.y - z.y) < 2) this.hurtPlayer(p, 22);
  }

  private hurtObj(o: O, dmg: number) {
    if (!this.objs.has(o.id)) return;
    o.hp -= dmg;
    if (o.hp > 0) return;
    this.objs.delete(o.id);
    if (o.type === OBJ.bomb) this.explode(o.x, o.y + 0.5, o.z, BOMB.r, BOMB.dmg, o.owner, 1);
    else this.fx({ k: 'break', x: o.x, y: o.y, z: o.z, c: o.type });
  }

  private explode(x: number, y: number, z: number, r: number, dmg: number, owner: number, share: number) {
    this.fx({ k: 'boom', x, y, z, r });
    for (const zb of [...this.zombies.values()]) {
      const d = Math.hypot(zb.x - x, zb.y + 0.9 - y, zb.z - z);
      if (d < r) this.hurt(zb, dmg * (1 - (d / r) * 0.5), owner, share);
    }
    // other bombs nearby go off too
    for (const o of [...this.objs.values()]) if (o.type === OBJ.bomb && Math.hypot(o.x - x, o.z - z) < r * 0.6) this.hurtObj(o, 999);
  }

  // ---------- MONSTER MODE ----------
  private truckDone(p: P, boom: boolean) {
    p.truck = 0;
    if (boom) this.explode(p.x, p.y + 1, p.z, 5, 200 * this.might(p.id), p.id, 1);
    this.dirtyMe.add(p.id);
  }

  private truckTick(p: P, t: number, dt: number) {
    if (!p.truck) {
      const was = Math.floor(p.fuel);
      p.fuel = Math.min(100, p.fuel + TRUCK.fuel * dt);
      if (Math.floor(p.fuel) !== was) this.dirtyMe.add(p.id);
      return;
    }
    if (t >= p.truckEnd) { this.truckDone(p, true); return; }
    // how fast it's really going, from where it's been (smoothed: friends' places come in steps)
    const d = Math.hypot(p.x - p.lx, p.z - p.lz);
    p.lx = p.x; p.lz = p.z;
    p.v += (Math.min(16, d / Math.max(dt, 0.001)) - p.v) * Math.min(1, dt * 9);
    if (p.v < 2.5) return;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    for (const z of [...this.zombies.values()]) {
      const ox = z.x - p.x, oz = z.z - p.z, along = ox * fx + oz * fz, side = Math.abs(ox * fz - oz * fx), r = ZOMBIES[z.kind].r;
      if (t < (z.run ?? 0) || Math.abs(z.y - p.y) > 2.2 || Math.abs(along) > TRUCK.reach + 1 + r || side > TRUCK.reach - 0.3 + r) continue;
      z.run = t + 0.5;
      const big = z.kind >= ZK.giant;
      this.hurt(z, TRUCK.dmg * p.v * (big ? 0.4 : 1) * this.might(p.id), p.id, 1);
      if (z.hp <= 0) this.fx({ k: 'fling', x: z.x, y: z.y, z: z.z, c: z.id, a: [fx * p.v + ox, fz * p.v + oz] });
      else if (!big) { z.body.x += fx * 1.4; z.body.z += fz * 1.4; z.body.vy = 6; z.body.ground = false; }
    }
  }

  /** The Colossus lifts its fists: a red circle shows where they'll land. */
  private slamTick(z: Z, t: number) {
    z.slamAt ??= t + 5;
    if (z.slam && t >= z.slam.at) {
      const s = z.slam;
      z.slam = undefined;
      this.fx({ k: 'boom', x: s.x, y: s.y, z: s.z, r: SLAM.r });
      for (const p of this.players.values()) if (!p.dead && Math.hypot(p.x - s.x, p.z - s.z) < SLAM.r && Math.abs(p.y - s.y) < 2.5) this.hurtPlayer(p, SLAM.dmg);
      for (const o of [...this.objs.values()]) if (Math.hypot(o.x - s.x, o.z - s.z) < SLAM.r) this.hurtObj(o, 120);
    }
    if (z.slam || t < z.slamAt) return;
    let near: P | null = null, nd = 24;
    for (const p of this.players.values()) { const d = Math.hypot(p.x - z.x, p.z - z.z); if (!p.dead && d < nd) { nd = d; near = p; } }
    if (!near) return;
    z.slamAt = t + SLAM.every;
    z.atk = t + SLAM.warn + 0.3;
    z.slam = { x: near.x, y: near.y, z: near.z, at: t + SLAM.warn };
    this.fx({ k: 'warn', x: near.x, y: near.y, z: near.z, r: SLAM.r });
  }

  // ---------- waves ----------
  /** The gate most of this wave uses, or -1 for all of them evenly. */
  private rush = -1;

  private startWave() {
    this.wave++;
    this.phase = 'wave';
    this.queue = waveList(this.wave, Math.floor(Math.random() * 1e9) + 1);
    const colossus = this.monster && colossusWave(this.wave);
    if (colossus) this.queue.splice(3, 0, ZK.colossus);
    this.spawnAt = this.now() + 1;
    // from wave 3 some waves pour in through one gate, a different one each time
    const from = Math.floor(Math.random() * GATES.length);
    this.rush = this.wave < 3 || Math.random() < 0.35 ? -1 : from === this.rush ? (from + 1) % GATES.length : from;
    for (const p of this.players.values()) { p.cures = 1; this.dirtyMe.add(p.id); }
    this.stateDirty = true;
    const t = toughness(this.wave);
    if (this.wave > 1 && this.wave % 2 === 1) this.toast(`The zombies are getting tougher! (${Math.round(t * 100)}% health)`);
    if (this.wave === 2 && advanced()) this.toast('🔥 Advanced: glowing zombies! 🔵 tough, 🟡 fast, 🔴 go pop');
    if (this.wave % 5 === 0) this.toast('⚠️ A GIANT is coming!');
    if (this.rush >= 0) this.toast(`🚪 Most of them are coming from the ${GATES[this.rush].name} gate!`);
  }

  private spawnZombie(kind: number) {
    const g = GATES[this.rush >= 0 && Math.random() < 0.7 ? this.rush : Math.floor(Math.random() * GATES.length)];
    const across = (Math.random() - 0.5) * (g.w - 1);
    const back = GATE_LEN + 2 + Math.random() * 6;
    const x = g.x + g.dx * back + (g.dz ? across : 0), z = g.z + g.dz * back + (g.dx ? across : 0);
    const k = ZOMBIES[kind];
    const tough = toughness(this.wave);
    const elite = advanced() && this.wave > 1 && kind < ZK.giant && Math.random() < Math.min(0.45, 0.1 + this.wave * 0.025) ? 1 + Math.floor(Math.random() * 3) : 0;
    const hp = Math.round(k.hp * (elite === ELITE.tank ? 1.6 : 1) * tough * (kind === ZK.giant ? 1 + this.wave / 10 : 1) * (kind === ZK.colossus ? 1 + (this.players.size - 1) * 0.5 : 1));
    const zb: Z = {
      id: this.nextZ++, kind, x, y: GROUND_Y, z, yaw: Math.atan2(-g.dx, -g.dz), hp, max: hp, elite, slow: 0,
      body: { x, y: GROUND_Y, z, vy: 0, ground: true }, cd: 0, atk: 0, dmg: k.dmg * (1 + 0.1 * Math.floor((this.wave - 1) / 2)), stuck: 0, dance: 0,
    };
    this.zombies.set(zb.id, zb);
  }

  /** After everyone is knocked out: back to the last Giant you beat, with what you built. Before wave 6 it's a fresh start. */
  private reset() {
    this.zombies.clear();
    this.projs = [];
    this.queue = [];
    this.wave = checkpoint(this.wave);
    if (!this.wave) { this.objs.clear(); this.helpers = []; resetPerks(); }
    this.phase = 'rest';
    this.endAt = this.now() + FIRST_REST;
    for (const p of this.players.values()) { this.respawn(p); this.dirtyMe.add(p.id); }
    this.stateDirty = true;
  }

  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'rest' && t >= this.endAt) this.startWave();
    if (this.phase === 'over' && t >= this.endAt) this.reset();
    if (this.phase === 'wave') {
      if (this.queue.length && t >= this.spawnAt && this.zombies.size < MAX_ALIVE) {
        this.spawnZombie(this.queue.shift()!);
        this.spawnAt = t + Math.max(0.25, 1.1 - this.wave * 0.05);
        this.stateDirty = true;
      }
      if (!this.queue.length && !this.zombies.size) {
        this.phase = 'rest';
        this.endAt = t + REST_SECS;
        this.best = Math.max(this.best, this.wave);
        const bonus = 25 * this.wave;
        for (const p of this.players.values()) {
          p.money += bonus;
          if (p.dead) this.respawn(p); else p.hp = maxHp(p.hpLv);
          this.dirtyMe.add(p.id);
        }
        this.toast(`Wave ${this.wave} cleared! +$${bonus} and full health`);
        gameEvent('win');
        offerCards(`Wave ${this.wave} cleared!`, CARDS);
        this.stateDirty = true;
      }
    }
    // players
    let alive = 0;
    for (const p of this.players.values()) {
      if (p.dead) { if (t >= p.dead) this.respawn(p); }
      if (!p.dead) alive++;
      if (this.monster && !p.dead) this.truckTick(p, t, dt);
    }
    if (this.phase === 'wave' && this.players.size && !alive) {
      this.phase = 'over';
      this.best = Math.max(this.best, this.wave - 1);
      this.endAt = t + OVER_SECS;
      this.send(-1, { t: 'over', wave: this.wave });
      this.stateDirty = true;
    }
    this.zombieTick(t, dt);
    this.turretTick(t);
    helperTick(this, t, dt);
    this.projTick(dt);
    if (this.stateDirty || t - this.lastState > 1) {
      this.stateDirty = false;
      this.lastState = t;
      this.send(-1, { t: 'state', phase: this.phase, wave: this.wave, endAt: this.endAt, left: this.left(), best: this.best, monster: this.monster });
    }
    if (this.rosterDirty) {
      this.rosterDirty = false;
      this.send(-1, { t: 'roster', ps: [...this.players.values()].map((p) => [p.id, p.name, p.look]) });
    }
    for (const id of this.dirtyMe) {
      const p = this.players.get(id);
      if (p) this.send(id, { t: 'me', money: p.money, hpLv: p.hpLv, melee: p.melee, ranged: p.ranged, kills: p.kills, cures: p.cures, fuel: Math.floor(p.fuel) });
    }
    this.dirtyMe.clear();
  }

  /** The barricade a zombie at (x, z) would walk into, if any. */
  private barricadeAt(x: number, z: number, r: number) {
    for (const o of this.objs.values()) {
      if (o.type !== OBJ.barricade) continue;
      const c = Math.cos(o.rot), s = Math.sin(o.rot);
      const lx = (x - o.x) * c - (z - o.z) * s, lz = (x - o.x) * s + (z - o.z) * c;
      if (Math.abs(lx) < BARRICADE.hl + r && Math.abs(lz) < BARRICADE.hd + r) return o;
    }
    return null;
  }

  private zombieTick(t: number, dt: number) {
    const ps = [...this.players.values()].filter((p) => !p.dead);
    const zs = [...this.zombies.values()];
    for (const z of zs) {
      const k = ZOMBIES[z.kind];
      if (z.kind === ZK.colossus) { this.slamTick(z, t); if (z.slam) continue; }
      else if (z.dance > t) { z.yaw += dt * 5; continue; } // the Colossus doesn't dance
      // who to go after: the closest player, or a turret that's closer
      let tx = 0, ty = 0, tz = 0, best = Infinity, targetP: P | null = null, targetO: O | null = null;
      for (const p of ps) { const d = Math.hypot(p.x - z.x, p.z - z.z) + Math.abs(p.y - z.y) * 3; if (d < best) { best = d; tx = p.x; ty = p.y; tz = p.z; targetP = p; } }
      for (const o of this.objs.values()) {
        if (o.type !== OBJ.turret) continue;
        const d = Math.hypot(o.x - z.x, o.z - z.z) + 4;
        if (d < best) { best = d; tx = o.x; ty = o.y; tz = o.z; targetP = null; targetO = o; }
      }
      if (best === Infinity) { tx = 0; ty = 0; tz = 0; }
      // anything in reach to hit?
      let hitP: P | null = null, hitO: O | null = null;
      if (targetP && Math.hypot(targetP.x - z.x, targetP.z - z.z) < k.reach + 0.3 && Math.abs(targetP.y - z.y) < 1.5) hitP = targetP;
      if (!hitP) for (const o of this.objs.values()) {
        const reach = o.type === OBJ.barricade ? 0 : k.reach + 0.2;
        if (o.type === OBJ.barricade ? this.barricadeAt(z.x, z.z, k.r + 0.25) === o : Math.hypot(o.x - z.x, o.z - z.z) < reach && Math.abs(o.y - z.y) < 1.5) { hitO = o; break; }
      }
      if (!hitP && !hitO && targetO && Math.hypot(targetO.x - z.x, targetO.z - z.z) < k.reach + 0.4) hitO = targetO;
      const [wx, wz] = nextStep(z.x, z.y, z.z, tx, ty, tz);
      let mx = wx - z.x, mz = wz - z.z;
      const ml = Math.hypot(mx, mz);
      if (ml > 0.01) { mx /= ml; mz /= ml; z.yaw = Math.atan2(mx, mz); }
      if (hitP || hitO) {
        const hx = hitP ? hitP.x : hitO!.x, hz = hitP ? hitP.z : hitO!.z;
        if (hitP) z.yaw = Math.atan2(hx - z.x, hz - z.z);
        if (t >= z.cd) {
          z.cd = t + k.cd;
          z.atk = t + 0.4;
          if (hitP) this.hurtPlayer(hitP, z.dmg);
          else this.hurtObj(hitO!, z.dmg * (hitO!.type === OBJ.barricade ? 1.5 : 1));
        }
        if (hitP || hitO?.type !== OBJ.barricade) mx = mz = 0;
      }
      // push apart from other zombies
      for (const o of zs) {
        if (o === z) continue;
        const dx = z.body.x - o.body.x, dz = z.body.z - o.body.z, d = Math.hypot(dx, dz), min = k.r + ZOMBIES[o.kind].r;
        if (d > 0 && d < min) { z.body.x += (dx / d) * (min - d) * 0.3; z.body.z += (dz / d) * (min - d) * 0.3; }
      }
      const speed = k.speed * (z.elite === ELITE.fast ? 1.5 : 1) * (z.slow > t ? 0.5 : 1) * (modOn('sleepy') ? 0.5 : 1) * (1 + Math.min(0.4, this.wave * 0.015));
      const r = k.r;
      step(z.body, ml > 0.3 ? mx : 0, ml > 0.3 ? mz : 0, false, speed, dt, false, (nx, nz) => !!this.barricadeAt(nx, nz, r));
      z.x = z.body.x; z.y = z.body.y; z.z = z.body.z;
    }
  }

  private hurtPlayer(p: P, dmg: number) {
    if (p.dead) return;
    if (p.id === 0) { if (modOn('god')) return; dmg *= Math.pow(0.85, perk('skin')); }
    if (p.truck > 0) {
      // the truck takes it
      p.truck -= dmg;
      if (p.truck <= 0) this.truckDone(p, true);
      return;
    }
    p.hp -= dmg;
    this.fx({ k: 'hurt', x: p.x, y: p.y + 1.2, z: p.z, r: Math.round(dmg), c: p.id });
    if (p.hp > 0) return;
    p.hp = 0;
    p.dead = this.now() + RESPAWN;
    this.toast(`${p.name} was knocked out!`);
  }

  private turretTick(t: number) {
    for (const o of this.objs.values()) {
      if (o.type !== OBJ.turret || t < o.cd) continue;
      let best: Z | null = null, bd: number = TURRET.range;
      for (const z of this.zombies.values()) {
        const d = Math.hypot(z.x - o.x, z.z - o.z);
        if (d < bd && Math.abs(z.y - o.y) < 4) { bd = d; best = z; }
      }
      if (!best) continue;
      o.cd = t + TURRET.cd;
      o.aim = Math.atan2(best.x - o.x, best.z - o.z);
      this.fx({ k: 'shot', x: o.x, y: o.y + 0.95, z: o.z, a: [best.x, best.y + 1.1, best.z] });
      this.hurt(best, TURRET.dmg * (o.owner === 0 ? 1 + perk('turret') * 0.4 : 1), o.owner, 0.5);
    }
  }

  private projTick(dt: number) {
    for (const q of this.projs) {
      q.life -= dt;
      q.vy -= (q.kind ? 4 : 6) * dt;
      const steps = 3;
      for (let s = 0; s < steps && q.life > 0; s++) {
        q.x += (q.vx * dt) / steps; q.y += (q.vy * dt) / steps; q.z += (q.vz * dt) / steps;
        if (q.y < floorAt(q.x, q.z) || q.y < GROUND_Y) { this.landProj(q); break; }
        for (const z of this.zombies.values()) {
          if (q.hit.has(z.id)) continue;
          const k = ZOMBIES[z.kind];
          const h = z.kind === ZK.colossus ? 7.5 : z.kind === ZK.giant ? 3.6 : z.kind === ZK.brute ? 2.4 : 1.8;
          const easy = q.owner === 0 && modOn('bigheads') ? 0.45 : 0; // big heads are easy to hit
          if (Math.hypot(z.x - q.x, z.z - q.z) < k.r + 0.15 + easy && q.y > z.y && q.y < z.y + h + easy) {
            if (q.splash) { this.landProj(q); break; }
            q.hit.add(z.id);
            this.hurt(z, q.dmg, q.owner, 1);
            q.life = 0;
            break;
          }
        }
        if (q.life <= 0) break;
        for (const o of this.objs.values()) {
          if (o.type === OBJ.bomb && Math.hypot(o.x - q.x, o.z - q.z) < 0.4 && q.y < o.y + 1) { this.hurtObj(o, 999); q.life = 0; break; }
        }
      }
    }
    this.projs = this.projs.filter((q) => q.life > 0);
  }

  private landProj(q: Proj) {
    if (q.splash) this.explode(q.x, q.y, q.z, q.splash, q.dmg, q.owner, 1);
    q.life = 0;
  }

  snapshot(): ToFriend {
    const r = (v: number) => Math.round(v * 100);
    const ps: number[] = [];
    for (const p of this.players.values()) ps.push(p.id, r(p.x), r(p.y), r(p.z), r(p.yaw), r(p.pitch), Math.ceil(p.hp), maxHp(p.hpLv), p.held, p.swing, p.dead ? 1 : 0, p.melee, p.ranged);
    const t = this.now();
    const zs: number[] = [];
    for (const z of this.zombies.values()) zs.push(z.id, z.kind + z.elite * 10, r(z.x), r(z.y), r(z.z), r(z.yaw), Math.ceil((z.hp / z.max) * 100), z.dance > t ? 2 : z.atk > t ? 1 : 0);
    const os: number[] = [];
    for (const o of this.objs.values()) os.push(o.id, o.type, r(o.x), r(o.z), r(o.rot), Math.ceil((o.hp / o.max) * 100), r(o.aim));
    const pr: number[] = [];
    for (const q of this.projs) pr.push(q.kind, r(q.x), r(q.y), r(q.z), r(Math.atan2(q.vx, q.vz)), r(Math.atan2(q.vy, Math.hypot(q.vx, q.vz))));
    const hs: number[] = [];
    for (const h of this.helpers) hs.push(h.id, h.job, r(h.body.x), r(h.body.y), r(h.body.z), r(h.yaw), h.act > t ? 1 : 0, h.lv);
    if (!this.monster) return { t: 's', time: t, ps, zs, os, pr, hs };
    const tr: number[] = [];
    for (const p of this.players.values()) if (p.truck > 0 && !p.dead) tr.push(p.id, Math.ceil(p.truck));
    return { t: 's', time: t, ps, zs, os, pr, hs, tr };
  }
}

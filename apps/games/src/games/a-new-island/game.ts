// A New Island: game state and rules. No drawing here (see render.ts) and no DOM (see index.ts).
import { World, T, W, CX, CY, ARENA_IN, ARENA_OUT, PLACES, rng, MAZE, MAZE_X0, MAZE_Y0, MAZE_W, MAZE_H, mazeCell, mazeSpots, inMazeRect } from './world';
import {
  QUESTS, EXTRA_NPCS, type QuestDef, type Weapon, weaponName, MASTER_DMG, MASTER_VS_DRAGON, MASTER_REST, START_HEARTS,
  MASTER_HEARTS, MAX_TIER, tierMax, TIER_KILLS, TIER_MIN_TIME, BAG_SIZE, BOSS_HP,
} from './data';
import { sfx } from './audio';

export interface Input {
  mx: number; // movement, -1..1
  my: number;
  aimX: number | null; // world point the mouse points at (null on touch)
  aimY: number | null;
  swing: boolean; // pressed this frame
  bowHeld: boolean;
  interact: boolean; // pressed this frame
  cycle: boolean; // pressed this frame
  eat: boolean; // pressed this frame
  pickup: boolean; // pressed this frame (V)
  autoAim: boolean;
}

export interface Player {
  x: number;
  y: number;
  face: number;
  hp: number; // quarter hearts
  maxHearts: number;
  weapons: Weapon[];
  sword: number; // weapon id, -1 = fists
  bow: number;
  arrows: number;
  apples: number;
  swingT: number;
  swingCd: number;
  invT: number;
  drawT: number; // bow charge time, 0 = not drawing
  walkT: number;
  moving: boolean;
}

export type KState = 'wander' | 'suspect' | 'chase' | 'search' | 'return';
export interface Knight {
  id: number;
  x: number;
  y: number;
  face: number;
  hp: number;
  maxHp: number;
  weapon: { kind: 'sword' | 'bow'; dmg: number };
  state: KState;
  sus: number;
  lostT: number;
  lastX: number;
  lastY: number;
  homeX: number;
  homeY: number;
  camp: string | null;
  atkCd: number;
  windup: number;
  wanderT: number;
  tx: number;
  ty: number;
  captain: boolean;
  weak?: boolean; // the dragon's little warriors
  hitT: number;
  walkT: number;
  searchT: number;
}

export interface Proj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  from: 'player' | 'enemy' | 'boss';
  life: number;
  kind: 'arrow' | 'fire' | 'pool' | 'spit';
  r: number;
}

export interface Drop {
  id: number;
  x: number;
  y: number;
  kind: 'weapon' | 'arrows' | 'moss' | 'compass' | 'ore' | 'apple';
  weapon?: Weapon;
  n?: number;
  life: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  gloom?: boolean;
}

export interface Npc {
  name: string;
  x: number;
  y: number;
  place: string;
  quest?: QuestDef;
  line?: string;
  after?: string;
  color: string;
  hair: string;
}

export interface Boss {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  state: 'idle' | 'breath' | 'charge' | 'pools' | 'swipe' | 'spit' | 'summon';
  t: number;
  face: number;
  vx: number;
  vy: number;
  shots: number;
  hitT: number;
  alpha: number;
}

export type QStatus = 'avail' | 'active' | 'ready' | 'done';
export type CutKind = 'intro' | 'rise' | 'sword' | 'forming' | 'toss' | 'finale' | 'faint' | 'maze';
export interface Cut {
  kind: CutKind;
  t: number;
  dur: number;
  fired: Set<string>;
  flying: { i: number; delay: number }[];
  drainStep: number;
  drainEnd: number;
  knock: boolean;
  sx: number;
  sy: number;
}

export interface Dialog {
  who: string;
  text: string;
  buttons: { label: string; act: () => void }[];
}

export interface SaveData {
  v: 1;
  x: number;
  y: number;
  hp: number;
  maxHearts: number;
  weapons: Weapon[];
  sword: number;
  bow: number;
  arrows: number;
  nextId: number;
  quests: Record<string, { s: QStatus; p: number }>;
  beacons: string[];
  tier: number;
  killsSinceTier: number;
  tierAt: number;
  totalKills: number;
  time: number;
  flags: { introSeen: boolean; gloomRisen: boolean; masterPulled: boolean; treesTaken: boolean; wins: number; armor?: boolean; mazeRisen?: boolean; mazeDone?: boolean };
  apples?: number;
  chopped?: number[];
}

const CENTER_X = CX * T + 16;
const CENTER_Y = CY * T + 16;
const ARENA_R = ARENA_IN * T - 30;
export const BEFORE_FIGHT = { x: CENTER_X, y: (CY + ARENA_OUT + 3) * T };
const NPC_COLORS = ['#d9534f', '#5b8def', '#e0a43a', '#6abf69', '#b06ad9', '#3ab0a8', '#e86fa0'];
const HAIR = ['#3b2414', '#e0c070', '#8a3a1a', '#222', '#cfcfcf', '#6b3b8a'];
const TREES_TAKEN = 46;

const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
};
const randInt = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));

export class Game {
  world = new World();
  r = rng(Date.now() & 0xffffff);
  time = 0;
  nextId = 1;
  player: Player;
  knights: Knight[] = [];
  projs: Proj[] = [];
  drops: Drop[] = [];
  parts: Particle[] = [];
  npcs: Npc[] = [];
  quests: Record<string, { s: QStatus; p: number }> = {};
  beacons = new Set<string>();
  cageOpen = new Set<string>();
  freed = new Set<string>();
  captainAlive = false;
  tier = 0;
  killsSinceTier = 0;
  tierAt = 0; // game time when the next "better weapons" message pops up (0 = not counting)
  totalKills = 0;
  flags: SaveData['flags'] = { introSeen: false, gloomRisen: false, masterPulled: false, treesTaken: false, wins: 0, armor: false, mazeRisen: false, mazeDone: false };
  puddles: { x: number; y: number; r: number; life: number }[] = [];
  bossLine: { text: string; t: number } | null = null;
  speech: string[] = []; // lines for the dragon's deep voice (index.ts speaks them)
  groundVersion = 0; // bumps when tiles change so the renderer redraws the ground
  private tauntT = 8;
  private entranceClosed = false;
  boss: Boss | null = null;
  bossActive = false;
  knockedMaster: Weapon | null = null;
  cut: Cut | null = null;
  dialog: Dialog | null = null;
  winPending = false;
  showMap = false;
  banners: { text: string; t: number; color: string }[] = [];
  hint = '';
  flash = 0;
  cam = { x: 0, y: 0, shake: 0 };
  ore: { x: number; y: number } | null = null;
  tossed: { x: number; y: number } | null = null;
  helper: { x: number; y: number } | null = null;
  gloomCloud: { x: number; y: number; a: number; r: number } | null = null;
  private spawnT = 0;
  private bagWarnT = 0;
  treeHits = new Map<number, number>(); // tree index -> times hit
  treeHitT = new Map<number, number>(); // tree index -> game time of the last hit (for the wobble)
  appleGiven = new Set<number>(); // trees that already dropped their apple
  chopped: number[] = [];

  constructor() {
    const c = this.world.crash;
    this.player = {
      x: c.px, y: c.py, face: -Math.PI / 2, hp: START_HEARTS * 4, maxHearts: START_HEARTS, weapons: [], sword: -1, bow: -1, arrows: 0, apples: 0,
      swingT: 0, swingCd: 0, invT: 0, drawT: 0, walkT: 0, moving: false,
    };
    const rusty: Weapon = { id: this.nextId++, kind: 'sword', dmg: 3, dur: 45, maxDur: 45, rusty: true };
    this.player.weapons.push(rusty);
    this.player.sword = rusty.id;
    for (const q of QUESTS) this.quests[q.id] = { s: 'avail', p: 0 };
    this.buildNpcs();
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;
    this.populate();
  }

  private buildNpcs() {
    const byPlace = new Map<string, { name: string; quest?: QuestDef; line?: string; after?: string }[]>();
    const push = (place: string, n: { name: string; quest?: QuestDef; line?: string; after?: string }) => {
      if (!byPlace.has(place)) byPlace.set(place, []);
      byPlace.get(place)!.push(n);
    };
    for (const q of QUESTS) push(q.place, { name: q.giver, quest: q });
    for (const e of EXTRA_NPCS) push(e.place, { name: e.name, line: e.line, after: e.after });
    let k = 0;
    for (const [place, list] of byPlace) {
      const p = this.world.place(place);
      list.forEach((n, i) => {
        const a = (i / list.length) * Math.PI * 2 + 0.8;
        const rad = p.kind === 'camp' ? 2.2 : 2.8;
        this.npcs.push({
          ...n, place, x: p.tx * T + 16 + Math.cos(a) * rad * T, y: p.ty * T + 16 + Math.sin(a) * rad * T,
          color: NPC_COLORS[k % NPC_COLORS.length], hair: HAIR[(k * 3) % HAIR.length],
        });
        k++;
      });
    }
  }

  // ---------- helpers ----------
  weapon(id: number) {
    return this.player.weapons.find((w) => w.id === id) ?? null;
  }
  swordDmg(w: Weapon | null, vsDragon = false) {
    if (!w) return 1;
    if (w.master) {
      if ((w.weakUntil ?? 0) > this.time) return 1;
      return vsDragon ? MASTER_DMG * MASTER_VS_DRAGON : MASTER_DMG;
    }
    return w.dmg;
  }
  banner(text: string, color = '#fff4c0') {
    this.banners.push({ text, t: 4.5, color });
    if (this.banners.length > 4) this.banners.shift();
  }
  hurtPlayer(q: number, fromX: number, fromY: number) {
    const p = this.player;
    if (p.invT > 0 || this.cut || p.hp <= 0) return;
    q = Math.max(1, Math.round(q) - (this.flags.armor ? 6 : 0)); // armor blocks 1.5 hearts, every hit does at least 1/4 heart
    p.hp = Math.max(0, p.hp - q);
    p.invT = 0.75;
    this.cam.shake = Math.max(this.cam.shake, 6);
    sfx.hurt();
    const a = Math.atan2(p.y - fromY, p.x - fromX);
    this.slide(p, Math.cos(a) * 26, Math.sin(a) * 26, 12);
    this.burst(p.x, p.y - 14, '#ffffff', 8, 120);
  }
  private slide(o: { x: number; y: number }, dx: number, dy: number, r: number) {
    if (this.world.free(o.x + dx, o.y, r) && this.inArena(o.x + dx, o.y)) o.x += dx;
    if (this.world.free(o.x, o.y + dy, r) && this.inArena(o.x, o.y + dy)) o.y += dy;
  }
  private inArena(x: number, y: number) {
    if (!this.bossActive) return true;
    return Math.hypot(x - CENTER_X, y - CENTER_Y) < ARENA_R;
  }
  burst(x: number, y: number, color: string, n: number, speed: number, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2, s = speed * (0.3 + this.r() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + this.r() * 0.4, max: 0.9, color, size });
    }
  }
  gloom(x: number, y: number, n: number, spread: number, up = 60) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2, d = this.r() * spread;
      this.parts.push({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: (this.r() - 0.5) * 30, vy: -up * (0.5 + this.r()),
        life: 1.4 + this.r(), max: 2.4, color: this.r() < 0.5 ? '#2a0f3a' : this.r() < 0.5 ? '#5a1a6a' : '#7a1020', size: 6 + this.r() * 10, gloom: true,
      });
    }
  }
  private randomFree(cx: number, cy: number, rad: number) {
    for (let i = 0; i < 40; i++) {
      const a = this.r() * Math.PI * 2, d = Math.sqrt(this.r()) * rad;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (this.world.free(x, y, 12)) return { x, y };
    }
    return null;
  }

  // ---------- knights ----------
  spawnKnight(x: number, y: number, camp: string | null, captain = false) {
    const kind: 'sword' | 'bow' = captain ? 'sword' : this.r() < 0.5 ? 'sword' : 'bow';
    const max = tierMax(this.tier);
    const dmg = captain ? max + 3 : randInt(this.r, 1, max);
    const hp = captain ? 70 + this.tier * 12 : 10 + this.tier * 4;
    const k: Knight = {
      id: this.nextId++, x, y, face: this.r() * Math.PI * 2, hp, maxHp: hp, weapon: { kind, dmg }, state: 'wander', sus: 0, lostT: 0,
      lastX: x, lastY: y, homeX: x, homeY: y, camp, atkCd: 0, windup: 0, wanderT: this.r() * 2, tx: x, ty: y, captain, hitT: 0, walkT: 0, searchT: 0,
    };
    this.knights.push(k);
    if (captain) this.captainAlive = true;
    return k;
  }
  campAlive(id: string) {
    let n = 0;
    for (const k of this.knights) if (k.camp === id) n++;
    return n;
  }
  private fillCamp(id: string, n: number) {
    const p = this.world.place(id);
    let have = this.campAlive(id);
    while (have < n) {
      const s = this.randomFree(p.tx * T + 16, p.ty * T + 16, p.r * T * 0.8);
      if (!s) break;
      this.spawnKnight(s.x, s.y, id);
      have++;
    }
  }
  private populate() {
    for (const p of PLACES) if (p.kind === 'dk') this.fillCamp(p.id, 4);
    for (let i = 0; i < 16; i++) this.spawnWild(true);
  }
  private spawnWild(anywhere = false) {
    const safe = PLACES.filter((p) => p.kind === 'village' || p.kind === 'camp');
    for (let i = 0; i < 30; i++) {
      const tx = 10 + Math.floor(this.r() * 180), ty = 10 + Math.floor(this.r() * 180);
      const x = tx * T + 16, y = ty * T + 16;
      if (!this.world.free(x, y, 12)) continue;
      if (Math.hypot(tx - CX, ty - CY) < ARENA_OUT + 8) continue;
      if (inMazeRect(x, y, 4)) continue;
      if (safe.some((p) => Math.hypot(tx - p.tx, ty - p.ty) < p.r + 10)) continue;
      const cr = this.world.place('crash');
      if (Math.hypot(tx - cr.tx, ty - cr.ty) < 22) continue;
      if (!anywhere && Math.hypot(x - this.player.x, y - this.player.y) < 900) continue;
      this.spawnKnight(x, y, null);
      return;
    }
  }
  private sees(k: Knight) {
    const p = this.player;
    const dx = p.x - k.x, dy = p.y - k.y;
    const d = Math.hypot(dx, dy);
    const chasing = k.state === 'chase';
    if (d > (chasing ? 340 : 270)) return false;
    if (!chasing && angDiff(Math.atan2(dy, dx), k.face) > 0.95) return false;
    return this.world.sight(k.x, k.y - 10, p.x, p.y - 10);
  }
  private moveK(k: Knight, tx: number, ty: number, speed: number, dt: number) {
    const base = Math.atan2(ty - k.y, tx - k.x);
    const step = speed * dt;
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const a = base + off;
      const nx = k.x + Math.cos(a) * step, ny = k.y + Math.sin(a) * step;
      if (this.world.free(nx, ny, 11)) {
        k.x = nx;
        k.y = ny;
        k.face = a;
        k.walkT += dt;
        return true;
      }
    }
    return false;
  }
  hitKnight(k: Knight, dmg: number, fromX: number, fromY: number) {
    k.hp -= dmg;
    k.hitT = 0.15;
    if (k.state !== 'chase') {
      k.state = 'chase';
      sfx.alert();
    }
    k.lastX = this.player.x;
    k.lastY = this.player.y;
    k.lostT = 0;
    const a = Math.atan2(k.y - fromY, k.x - fromX);
    this.slide(k, Math.cos(a) * 14, Math.sin(a) * 14, 11);
    this.burst(k.x, k.y - 14, '#c04aff', 6, 110);
    if (k.hp <= 0) this.killKnight(k);
  }
  private killKnight(k: Knight) {
    this.knights = this.knights.filter((o) => o !== k);
    this.gloom(k.x, k.y - 10, 14, 14, 50);
    if (k.weak) {
      this.totalKills++;
      return;
    }
    const w: Weapon = {
      id: this.nextId++, kind: k.weapon.kind, dmg: k.weapon.dmg,
      dur: k.weapon.kind === 'sword' ? randInt(this.r, 22, 40) : randInt(this.r, 16, 30), maxDur: 0,
    };
    w.maxDur = w.dur;
    this.drops.push({ id: this.nextId++, x: k.x - 8, y: k.y, kind: 'weapon', weapon: w, life: 150 });
    if (k.weapon.kind === 'bow') this.drops.push({ id: this.nextId++, x: k.x + 12, y: k.y + 6, kind: 'arrows', n: 5, life: 150 });
    if (k.captain) {
      this.captainAlive = false;
      const q = this.quests.captain;
      if (q.s === 'active') {
        q.s = 'ready';
        this.banner('The Knight Captain is beaten! Go back to Warden Kael.', '#9dffb0');
        sfx.quest();
      }
    }
    this.totalKills++;
    this.killsSinceTier++;
    const hunt = this.quests.hunt;
    if (hunt.s === 'active') {
      hunt.p++;
      if (hunt.p >= 8) {
        hunt.s = 'ready';
        this.banner('8 knights defeated! Go back to Ysolde.', '#9dffb0');
        sfx.quest();
      }
    }
    if (this.killsSinceTier >= TIER_KILLS && this.tierAt === 0 && this.tier < MAX_TIER) {
      this.tierAt = this.time + TIER_MIN_TIME;
      this.killsSinceTier = 0;
    }
  }

  private updateKnights(dt: number) {
    const p = this.player;
    for (const k of this.knights) {
      k.atkCd -= dt;
      k.hitT -= dt;
      const dx = p.x - k.x, dy = p.y - k.y;
      const d = Math.hypot(dx, dy);
      if (d > 1600 && k.state === 'wander') continue; // far away: sleep
      const seen = !this.cut && p.hp > 0 && this.sees(k);
      if (k.windup > 0) {
        k.windup -= dt;
        k.face = Math.atan2(dy, dx);
        if (k.windup <= 0) {
          k.atkCd = k.weapon.kind === 'sword' ? 1.1 : 1.9;
          if (k.weapon.kind === 'sword') {
            if (d < 50) this.hurtPlayer(k.weapon.dmg, k.x, k.y);
            sfx.swing();
          } else {
            const a = Math.atan2(p.y - 10 - (k.y - 12), p.x - k.x);
            this.projs.push({ x: k.x, y: k.y - 12, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, dmg: k.weapon.dmg, from: 'enemy', life: 1.3, kind: 'arrow', r: 5 });
            sfx.bowShoot();
          }
        }
        continue;
      }
      switch (k.state) {
        case 'wander':
        case 'return': {
          if (seen) {
            k.state = 'suspect';
            sfx.suspect();
            break;
          }
          k.sus = Math.max(0, k.sus - dt * 0.5);
          if (k.state === 'return') {
            if (Math.hypot(k.homeX - k.x, k.homeY - k.y) < 20 || !this.moveK(k, k.homeX, k.homeY, 70, dt)) k.state = 'wander';
            break;
          }
          k.wanderT -= dt;
          if (k.wanderT <= 0) {
            k.wanderT = 2 + this.r() * 3;
            if (this.r() < 0.55) {
              const a = this.r() * Math.PI * 2, rr = this.r() * 4 * T;
              k.tx = k.homeX + Math.cos(a) * rr;
              k.ty = k.homeY + Math.sin(a) * rr;
            } else {
              k.tx = k.x;
              k.ty = k.y;
            }
          }
          if (Math.hypot(k.tx - k.x, k.ty - k.y) > 8) {
            if (!this.moveK(k, k.tx, k.ty, 50, dt)) k.tx = k.x;
          } else k.face += Math.sin(this.time * 0.8 + k.id) * dt * 0.9; // look around
          break;
        }
        case 'suspect': {
          k.face = Math.atan2(dy, dx);
          if (seen) {
            k.sus += dt;
            if (k.sus >= 3) {
              k.state = 'chase';
              k.lostT = 0;
              sfx.alert();
            }
          } else {
            k.sus -= dt * 0.5;
            if (k.sus <= 0) {
              k.sus = 0;
              k.state = 'wander';
            }
          }
          break;
        }
        case 'chase': {
          if (seen) {
            k.lastX = p.x;
            k.lastY = p.y;
            k.lostT = 0;
            if (k.weapon.kind === 'sword') {
              if (d > 34) this.moveK(k, p.x, p.y, k.captain ? 110 : 120, dt);
              else k.face = Math.atan2(dy, dx);
              if (d < 44 && k.atkCd <= 0) k.windup = k.captain ? 0.5 : 0.42;
            } else {
              if (d < 150) this.moveK(k, k.x - dx, k.y - dy, 90, dt);
              else if (d > 230) this.moveK(k, p.x, p.y, 110, dt);
              else k.face = Math.atan2(dy, dx);
              if (k.atkCd <= 0 && d < 320) k.windup = 0.6;
            }
          } else {
            k.lostT += dt;
            if (Math.hypot(k.lastX - k.x, k.lastY - k.y) > 10) this.moveK(k, k.lastX, k.lastY, 110, dt);
            if (k.lostT > 3.5) {
              k.state = 'search';
              k.searchT = 3;
            }
          }
          break;
        }
        case 'search': {
          if (seen) {
            k.state = 'chase';
            k.lostT = 0;
            sfx.alert();
            break;
          }
          k.searchT -= dt;
          k.face += dt * 2.2;
          if (k.searchT <= 0) {
            k.state = 'return';
            k.sus = 0;
          }
          break;
        }
      }
    }
  }

  // ---------- quests ----------
  quest(id: string) {
    return QUESTS.find((q) => q.id === id)!;
  }
  questsDone() {
    return QUESTS.filter((q) => this.quests[q.id].s === 'done').length;
  }
  /** Where to go next: finish a quest that's ready, then one you have, then the closest person who needs help. */
  nextStop(): { x: number; y: number; text: string } | null {
    if (this.bossActive || this.flags.gloomRisen || this.flags.mazeRisen) return null; // the quest list already says where
    const at = (id: string | undefined, text: string) => { const p = PLACES.find((q) => q.id === id); return p && { x: p.tx * T, y: p.ty * T, text: `${text} ${p.name}` }; };
    const near = (l: ({ x: number; y: number; text: string } | undefined | '')[]) =>
      l.filter((s) => !!s).sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    const of = (s: QStatus) => QUESTS.filter((q) => this.quests[q.id].s === s);
    return near(of('ready').map((q) => at(q.place, `Tell ${q.giver} in`)))
      ?? near(of('active').map((q) => q.target && at(q.target, 'Go to')))
      ?? near(of('avail').map((q) => at(q.place, `${q.giver} needs help in`))) ?? null;
  }
  private accept(q: QuestDef) {
    const st = this.quests[q.id];
    st.s = 'active';
    st.p = 0;
    sfx.pickup();
    this.banner(`New quest: ${q.title}`, '#ffe27a');
    if (q.kind === 'rescue' || q.kind === 'clear') {
      this.cageOpen.delete(q.target!);
      this.fillCamp(q.target!, 5);
    }
    if (q.kind === 'captain') this.spawnCaptain();
    this.spawnQuestItems(q);
  }
  private spawnCaptain() {
    if (this.captainAlive) return;
    const p = this.world.place('redhelm');
    this.spawnKnight(p.tx * T + 16, p.ty * T + 16 + 40, 'redhelm', true);
    this.fillCamp('redhelm', 5);
  }
  private spawnQuestItems(q: QuestDef) {
    if (q.kind === 'fetch') {
      const lh = this.world.lighthouse;
      const s = this.randomFree(lh.px, lh.py + 80, 60) ?? { x: lh.px, y: lh.py + 70 };
      this.drops.push({ id: this.nextId++, x: s.x, y: s.y, kind: 'compass', life: Infinity });
    }
    if (q.kind === 'collect') {
      const g = this.world.place('glimmer');
      const need = (q.count ?? 6) - this.quests[q.id].p + 2;
      for (let i = 0; i < need; i++) {
        const s = this.randomFree(g.tx * T + 16, g.ty * T + 16, 9 * T);
        if (s) this.drops.push({ id: this.nextId++, x: s.x, y: s.y, kind: 'moss', life: Infinity });
      }
    }
  }
  private complete(q: QuestDef) {
    this.quests[q.id].s = 'done';
    const p = this.player;
    p.maxHearts++;
    p.hp = p.maxHearts * 4;
    sfx.heart();
    this.banner(`Quest done! +1 heart (${p.maxHearts} hearts)`, '#ff9ab0');
    if (p.maxHearts === MASTER_HEARTS && !this.flags.masterPulled) this.banner('You have 12 hearts! You can pull the Master Sword from the stone at the center.', '#e8f4ff');
  }
  private checkQuests() {
    for (const q of QUESTS) {
      const st = this.quests[q.id];
      if (st.s !== 'active') continue;
      if ((q.kind === 'clear' || q.kind === 'rescue') && this.campAlive(q.target!) === 0) {
        if (q.kind === 'clear') {
          st.s = 'ready';
          sfx.quest();
          this.banner(`${this.world.place(q.target!).name} is clear! Go back to ${q.giver}.`, '#9dffb0');
        } else if (!this.cageOpen.has(q.target!)) {
          this.cageOpen.add(q.target!);
          sfx.quest();
          this.banner(`The camp is clear! Open the cage to free ${q.captive}.`, '#9dffb0');
        }
      }
      if (q.kind === 'captain' && !this.captainAlive) this.spawnCaptain();
    }
  }

  // ---------- talking ----------
  private nearestInteract(): { label: string; act: () => void } | null {
    const p = this.player;
    let best: { d: number; label: string; act: () => void } | null = null;
    const consider = (x: number, y: number, rad: number, label: string, act: () => void) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < rad && (!best || d < best.d)) best = { d, label, act };
    };
    for (const n of this.npcs) {
      if (n.after && this.quests[n.after].s !== 'done') continue;
      consider(n.x, n.y, 60, `talk to ${n.name}`, () => this.talk(n));
    }
    for (const q of QUESTS) {
      if (q.kind !== 'rescue' || this.quests[q.id].s !== 'active') continue;
      const cage = this.world.boxes.find((b) => b.kind === 'cage' && b.place === q.target)!;
      const st = this.quests[q.id];
      consider(cage.x + cage.w / 2, cage.y + cage.h / 2, 70, `open the cage`, () => {
        if (!this.cageOpen.has(q.target!)) {
          this.dialog = { who: q.captive!, text: 'Help! The cage is locked tight. Beat all the knights in this camp and the key will be yours!', buttons: [{ label: 'OK', act: () => {} }] };
          return;
        }
        st.s = 'ready';
        this.freed.add(q.id);
        sfx.quest();
        this.dialog = { who: q.captive!, text: `You saved me! I'll run home right now. Tell ${q.giver} I'm OK!`, buttons: [{ label: 'Run home!', act: () => {} }] };
      });
    }
    if (this.quests.beacons.s === 'active')
      for (const b of this.world.boxes)
        if (b.kind === 'beacon' && !this.beacons.has(b.place))
          consider(b.x + 20, b.y + 20, 70, 'light the watchfire', () => {
            this.beacons.add(b.place);
            sfx.fire();
            this.burst(b.x + 20, b.y + 10, '#ffb030', 24, 160, 4);
            const st = this.quests.beacons;
            st.p = this.beacons.size;
            if (st.p >= 3) {
              st.s = 'ready';
              sfx.quest();
              this.banner('All three watchfires are lit! Go back to Elder Rowan.', '#9dffb0');
            } else this.banner(`Watchfire lit (${st.p}/3)`);
          });
    if (this.world.mazeUp && !this.flags.armor) {
      const c = mazeSpots('C')[0];
      consider(c.x, c.y, 64, 'open the chest', () => {
        this.flags.armor = true;
        sfx.quest();
        this.flash = 0.3;
        this.burst(c.x, c.y - 10, '#ffe27a', 24, 160);
        this.dialog = {
          who: 'Chest', text: "You found the Champion's Armor! From now on every hit does 1.5 hearts less damage to you (but always at least 1/4 heart).",
          buttons: [{ label: 'Put it on!', act: () => {} }],
        };
      });
    }
    if (!this.flags.masterPulled && !this.bossActive)
      consider(CENTER_X, CENTER_Y, 70, 'pull the sword from the stone', () => {
        if (p.maxHearts < MASTER_HEARTS) {
          this.dialog = { who: 'The Stone', text: `A sword with a white blade is stuck deep in the stone. It will not move. (You need ${MASTER_HEARTS} hearts. You have ${p.maxHearts}.)`, buttons: [{ label: 'OK', act: () => {} }] };
          return;
        }
        this.startCut('sword');
      });
    const c = this.world.crash;
    consider(c.shipX, c.shipY - 20, 140, 'look at your ship', () => {
      this.dialog = {
        who: 'Your ship', text: this.flags.wins > 0
          ? 'Your ship is fixed and glowing with Power Ore. You already sailed home once, but the island still needs you!'
          : 'The hull is smashed and the engine is dead. To rebuild it you need the Power Ore. Maybe the villagers know how to get it.',
        buttons: [{ label: 'OK', act: () => {} }],
      };
    });
    return best;
  }

  private talk(n: Npc) {
    const q = n.quest;
    const ok = (text: string) => (this.dialog = { who: n.name, text, buttons: [{ label: 'OK', act: () => {} }] });
    if (!q) {
      if (n.name === 'Fenwick' && this.quests.gears.s === 'active') {
        this.quests.gears.s = 'ready';
        sfx.quest();
        ok(`${n.line} Tell Pip thank you!`);
        return;
      }
      ok(n.line ?? 'Hello!');
      return;
    }
    const st = this.quests[q.id];
    if (st.s === 'avail') {
      const intro = this.questsDone() === 0 && !this.flags.gloomRisen
        ? ' (Everyone says the Power Ore is hidden somewhere on this island, but nobody knows how to get it. Maybe helping people will help you find out.)'
        : '';
      this.dialog = {
        who: n.name, text: q.ask + intro,
        buttons: [{ label: "I'll help!", act: () => this.accept(q) }, { label: 'Not now', act: () => {} }],
      };
    } else if (st.s === 'active') {
      if (q.kind === 'bring') {
        const bows = this.player.weapons.filter((w) => w.kind === 'bow');
        if (bows.length) {
          const worst = bows.sort((a, b) => a.dmg - b.dmg)[0];
          this.dialog = {
            who: n.name, text: `Is that a Dragon Knight bow? May I have it? (You give her your ${weaponName(worst)}, ${worst.dmg} damage.)`,
            buttons: [{ label: 'Give it', act: () => {
              this.removeWeapon(worst.id);
              this.finishQuest(n, q);
            } }, { label: 'Not yet', act: () => {} }],
          };
          return;
        }
      }
      ok(this.reminder(q));
    } else if (st.s === 'ready') this.finishQuest(n, q);
    else ok(this.questsDone() >= QUESTS.length && this.flags.gloomRisen && !this.flags.wins ? 'The gloom is pouring out of the colosseum! Only you can stop it.' : 'Thank you again, friend!');
  }
  private finishQuest(n: Npc, q: QuestDef) {
    this.complete(q);
    const last = this.questsDone() === QUESTS.length;
    this.dialog = {
      who: n.name, text: q.thanks + (last ? ' ...Wait. Do you feel that? The ground is shaking!' : ''),
      buttons: [{ label: last ? '...?' : 'Thanks!', act: () => {
        if (last && !this.flags.gloomRisen) this.startCut('rise');
      } }],
    };
  }
  private reminder(q: QuestDef) {
    const st = this.quests[q.id];
    switch (q.kind) {
      case 'rescue': return `Please hurry! ${q.captive} is in a cage at ${this.world.place(q.target!).name}. Check your map.`;
      case 'clear': return `There are still ${this.campAlive(q.target!)} knights at ${this.world.place(q.target!).name}.`;
      case 'kills': return `You have defeated ${st.p} of 8 knights.`;
      case 'fetch': return 'The compass should be near the Old Lighthouse, on the north-west coast.';
      case 'collect': return `You have ${st.p} of 6 glowmoss. Look in the Glimmer Woods.`;
      case 'deliver': return 'Fenwick lives in Highcairn, in the south-east.';
      case 'bring': return 'Defeat a Dragon Knight that carries a bow, and bring the bow to me.';
      case 'beacons': return `You have lit ${st.p} of 3 watchfires. They are on hills to the west, east and south.`;
      case 'captain': return 'The Captain is at Redhelm Fort, far to the north. Be careful!';
    }
  }

  // ---------- weapons ----------
  removeWeapon(id: number) {
    const p = this.player;
    p.weapons = p.weapons.filter((w) => w.id !== id);
    if (p.sword === id) p.sword = this.bestId('sword');
    if (p.bow === id) p.bow = this.bestId('bow');
  }
  bestId(kind: 'sword' | 'bow', skipMaster = false) {
    let best: Weapon | null = null;
    for (const w of this.player.weapons) {
      if (w.kind !== kind || (skipMaster && w.master)) continue;
      if (!best || this.swordDmg(w) > this.swordDmg(best)) best = w;
    }
    return best ? best.id : -1;
  }
  equip(id: number) {
    const w = this.weapon(id);
    if (!w) return;
    if (w.kind === 'sword') this.player.sword = id;
    else this.player.bow = id;
  }
  dropWeapon(id: number) {
    const w = this.weapon(id);
    if (!w || w.master) return;
    this.removeWeapon(id);
    this.drops.push({ id: this.nextId++, x: this.player.x + 20, y: this.player.y + 10, kind: 'weapon', weapon: w, life: 150 });
    this.bagWarnT = 3;
  }
  private wear(w: Weapon) {
    w.dur--;
    if (w.dur > 0) return;
    if (w.master) {
      w.weakUntil = this.time + MASTER_REST;
      w.dur = w.maxDur;
      this.banner('The Master Sword lost its power! It will come back in 5 minutes.', '#cfe8ff');
      sfx.break();
      return;
    }
    sfx.break();
    this.banner(`Your ${weaponName(w)} broke!`, '#ffb0a0');
    this.removeWeapon(w.id);
  }
  /** Hit the tree in front of you: the first hit drops an apple, 4 hits chop it down. */
  private hitTree() {
    const p = this.player;
    const wd = this.world;
    for (const dist of [20, 34, 48]) {
      const x = p.x + Math.cos(p.face) * dist, y = p.y - 6 + Math.sin(p.face) * dist;
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      if (tx < 0 || ty < 0 || tx >= W || ty >= W) return;
      const i = wd.treeAt[ty * W + tx];
      if (i < 0) continue;
      const cx = tx * T + 16, cy = ty * T + 26;
      const hits = (this.treeHits.get(i) ?? 0) + 1;
      this.treeHits.set(i, hits);
      this.treeHitT.set(i, this.time);
      sfx.chop();
      this.burst(cx, cy - 30, '#4a9640', 8, 120);
      if (!this.appleGiven.has(i)) {
        this.appleGiven.add(i);
        const a = this.r() * Math.PI * 2;
        this.drops.push({ id: this.nextId++, x: cx + Math.cos(a) * 22, y: cy + 10 + Math.abs(Math.sin(a)) * 10, kind: 'apple', life: 150 });
      }
      if (hits >= 4) {
        wd.removeTree(i);
        this.chopped.push(i);
        this.treeHits.delete(i);
        this.burst(cx, cy - 20, '#8a5a2b', 14, 160, 4);
        this.burst(cx, cy - 40, '#3f8a3a', 16, 180, 4);
        sfx.fell();
      }
      return;
    }
  }
  eatApple() {
    const p = this.player;
    if (p.apples <= 0) {
      if (this.bagWarnT <= 0) {
        this.banner('No apples. Hit a tree to shake one loose!');
        this.bagWarnT = 2;
      }
      return;
    }
    if (p.hp >= p.maxHearts * 4) {
      if (this.bagWarnT <= 0) {
        this.banner('Your hearts are already full.');
        this.bagWarnT = 2;
      }
      return;
    }
    p.apples--;
    p.hp = Math.min(p.maxHearts * 4, p.hp + 4);
    sfx.heart();
    this.burst(p.x, p.y - 30, '#ff6a8a', 8, 80);
    this.banner(`Crunch! +1 heart (${p.apples} apples left)`, '#ff9ab0');
  }

  private cycleSword() {
    const swords = this.player.weapons.filter((w) => w.kind === 'sword');
    if (!swords.length) return;
    const i = swords.findIndex((w) => w.id === this.player.sword);
    this.player.sword = swords[(i + 1) % swords.length].id;
    sfx.pickup();
  }

  private nearestTarget(range: number): { x: number; y: number } | null {
    const p = this.player;
    let best: { x: number; y: number } | null = null;
    let bd = range;
    for (const k of this.knights) {
      const d = Math.hypot(k.x - p.x, k.y - p.y);
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    if (this.boss && this.bossActive) {
      const d = Math.hypot(this.boss.x - p.x, this.boss.y - p.y) - 50;
      if (d < bd) best = this.boss;
    }
    return best;
  }

  private updatePlayer(dt: number, inp: Input) {
    const p = this.player;
    p.invT -= dt;
    p.swingT -= dt;
    p.swingCd -= dt;
    let mx = inp.mx, my = inp.my;
    const ml = Math.hypot(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }
    const speed = p.drawT > 0 ? 80 : 165;
    p.moving = ml > 0.1;
    if (p.moving) {
      this.slide(p, mx * speed * dt, 0, 10);
      this.slide(p, 0, my * speed * dt, 10);
      p.walkT += dt;
    }
    // facing
    if (inp.aimX !== null && inp.aimY !== null) p.face = Math.atan2(inp.aimY - (p.y - 12), inp.aimX - p.x);
    else if (p.moving) p.face = Math.atan2(my, mx);
    const auto = () => {
      if (!inp.autoAim) return;
      const t = this.nearestTarget(inp.bowHeld || p.drawT > 0 ? 420 : 90);
      if (t) p.face = Math.atan2(t.y - p.y, t.x - p.x);
    };

    if (inp.cycle) this.cycleSword();

    // sword
    if (inp.swing && p.swingCd <= 0) {
      auto();
      p.swingT = 0.22;
      p.swingCd = 0.36;
      sfx.swing();
      const w = this.weapon(p.sword);
      let hit = false;
      const reach = 54;
      for (const k of [...this.knights]) {
        const d = Math.hypot(k.x - p.x, k.y - p.y);
        if (d < reach + 10 && angDiff(Math.atan2(k.y - p.y, k.x - p.x), p.face) < 1.25) {
          this.hitKnight(k, this.swordDmg(w), p.x, p.y);
          hit = true;
        }
      }
      if (this.boss && this.bossActive && this.boss.alpha > 0.5) {
        const b = this.boss;
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < reach + 58 && angDiff(Math.atan2(b.y - p.y, b.x - p.x), p.face) < 1.3) {
          this.hitBoss(this.swordDmg(w, true), !!w?.master && (w.weakUntil ?? 0) <= this.time);
          hit = true;
        }
      }
      if (hit) {
        sfx.hit();
        if (w) this.wear(w);
      } else this.hitTree();
    }
    if (inp.eat) this.eatApple();

    // bow: hold to draw, let go to shoot
    const bow = this.weapon(p.bow);
    if (inp.bowHeld && bow && p.arrows > 0) {
      if (p.drawT === 0) sfx.bowDraw();
      p.drawT += dt;
      auto();
    } else if (p.drawT > 0) {
      if (bow && p.arrows > 0 && p.drawT > 0.1) {
        auto();
        const pow = Math.min(1, p.drawT / 0.8);
        const sp = 320 + 420 * pow;
        const dmg = Math.max(1, Math.round(bow.dmg * (0.4 + 0.6 * pow)));
        this.projs.push({ x: p.x, y: p.y - 12, vx: Math.cos(p.face) * sp, vy: Math.sin(p.face) * sp, dmg, from: 'player', life: 1.2, kind: 'arrow', r: 5 });
        p.arrows--;
        sfx.bowShoot();
        this.wear(bow);
      }
      p.drawT = 0;
    } else if (inp.bowHeld && !bow) {
      if (this.bagWarnT <= 0) {
        this.banner('You have no bow yet. Defeat a Dragon Knight that carries one.');
        this.bagWarnT = 3;
      }
    } else if (inp.bowHeld && p.arrows <= 0) {
      if (this.bagWarnT <= 0) {
        this.banner('No arrows left!');
        this.bagWarnT = 3;
      }
    }

    // interact
    const it = this.nearestInteract();
    this.hint = it ? `E: ${it.label}` : '';
    if (inp.interact && it) it.act();
  }

  private updateProjs(dt: number) {
    const p = this.player;
    for (const pr of this.projs) {
      pr.life -= dt;
      if (pr.kind === 'spit') {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        if (pr.life <= 0) {
          this.puddles.push({ x: pr.x, y: pr.y, r: 46, life: 9 });
          this.gloom(pr.x, pr.y, 8, 20, 50);
        }
        continue;
      }
      if (pr.kind === 'pool') {
        if (pr.life <= 0) {
          if (Math.hypot(p.x - pr.x, p.y - pr.y) < pr.r + 10) this.hurtPlayer(pr.dmg, pr.x, pr.y);
          this.gloom(pr.x, pr.y, 14, pr.r * 0.6, 120);
          this.burst(pr.x, pr.y, '#c040ff', 12, 200, 4);
        }
        continue;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.kind === 'fire' && this.r() < 0.5) this.parts.push({ x: pr.x, y: pr.y, vx: 0, vy: -20, life: 0.4, max: 0.4, color: this.r() < 0.5 ? '#ff4a2a' : '#8a2aff', size: 5 });
      if (this.world.solidAt(pr.x, pr.y)) {
        const t = this.world.tile(Math.floor(pr.x / T), Math.floor(pr.y / T));
        if (t !== 0 && t !== 1) pr.life = 0;
      }
      if (pr.from === 'player') {
        for (const k of [...this.knights]) {
          if (Math.hypot(k.x - pr.x, k.y - 12 - pr.y) < 16) {
            this.hitKnight(k, pr.dmg, pr.x - pr.vx, pr.y - pr.vy);
            sfx.hit();
            pr.life = 0;
            break;
          }
        }
        if (pr.life > 0 && this.boss && this.bossActive && this.boss.alpha > 0.5 && Math.hypot(this.boss.x - pr.x, this.boss.y - pr.y) < 60) {
          this.hitBoss(pr.dmg, false);
          sfx.hit();
          pr.life = 0;
        }
      } else if (Math.hypot(p.x - pr.x, p.y - 12 - pr.y) < pr.r + 10) {
        this.hurtPlayer(pr.dmg, pr.x - pr.vx * 0.05, pr.y - pr.vy * 0.05);
        pr.life = 0;
      }
    }
    this.projs = this.projs.filter((pr) => pr.life > 0);
  }

  private dropName(d: Drop) {
    switch (d.kind) {
      case 'weapon': return `${weaponName(d.weapon!)} (${d.weapon!.dmg} damage)`;
      case 'arrows': return `${d.n ?? 5} arrows`;
      case 'apple': return 'an apple';
      case 'moss': return 'glowmoss';
      case 'compass': return 'the lucky compass';
      default: return 'it';
    }
  }
  /** Things on the ground are only picked up when you press V. */
  private updateDrops(dt: number, pick: boolean) {
    const p = this.player;
    this.bagWarnT -= dt;
    let target: Drop | null = null;
    let td = 48;
    for (const d of this.drops) {
      d.life -= dt;
      if (d.kind === 'ore' || (d.kind === 'moss' && this.quests.moss.s !== 'active')) continue;
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist < td) {
        td = dist;
        target = d;
      }
    }
    if (target) this.hint = `V: pick up ${this.dropName(target)}` + (this.hint ? ` · ${this.hint}` : '');
    for (const d of this.drops) {
      if (!pick || d !== target) continue;
      if (d.kind === 'weapon') {
        if (p.weapons.length >= BAG_SIZE) {
          if (this.bagWarnT <= 0) {
            this.banner('Your bag is full! Press I to drop a weapon.', '#ffb0a0');
            this.bagWarnT = 4;
          }
          continue;
        }
        p.weapons.push(d.weapon!);
        const w = d.weapon!;
        const cur = this.weapon(w.kind === 'sword' ? p.sword : p.bow);
        if (!cur || this.swordDmg(w) > this.swordDmg(cur)) this.equip(w.id);
        this.banner(`Got a ${weaponName(w)} (${w.dmg} damage)`);
      } else if (d.kind === 'apple') {
        if (p.apples >= 20) continue;
        p.apples++;
        this.banner(`+1 apple (${p.apples}) · ${'ontouchstart' in window ? 'tap 🍎' : 'press H'} to eat`);
      } else if (d.kind === 'arrows') {
        p.arrows = Math.min(99, p.arrows + (d.n ?? 5));
        this.banner(`+${d.n} arrows`);
      } else if (d.kind === 'moss') {
        const st = this.quests.moss;
        if (st.s !== 'active') continue;
        st.p++;
        if (st.p >= 6) {
          st.s = 'ready';
          sfx.quest();
          this.banner('6 glowmoss! Go back to Quill in Highcairn.', '#9dffb0');
          this.drops = this.drops.filter((o) => o.kind !== 'moss');
        } else this.banner(`Glowmoss ${st.p}/6`);
      } else if (d.kind === 'compass') {
        this.quests.compass.s = 'ready';
        sfx.quest();
        this.banner('You found the lucky compass! Bring it back to Nell.', '#9dffb0');
      } else continue;
      sfx.pickup();
      d.life = 0;
    }
    this.drops = this.drops.filter((d) => d.life > 0);
  }

  // ---------- boss ----------
  private hitBoss(dmg: number, burst: boolean) {
    const b = this.boss!;
    b.hp -= dmg;
    b.hitT = 0.15;
    this.burst(b.x, b.y, '#d050ff', 6, 140);
    if (burst) {
      sfx.burst();
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        this.parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, life: 0.35, max: 0.35, color: i % 2 ? '#ffffff' : '#bfe8ff', size: 4 });
      }
      this.flash = Math.max(this.flash, 0.15);
    }
    if (b.hp <= 0) {
      b.hp = 0;
      this.projs = [];
      this.startCut(b.phase === 1 ? 'toss' : 'finale');
    }
  }
  private updateBoss(dt: number) {
    const b = this.boss;
    if (!b || !this.bossActive) return;
    const p = this.player;
    b.hitT -= dt;
    b.t -= dt;
    const dx = p.x - b.x, dy = p.y - b.y;
    const d = Math.hypot(dx, dy);
    const toP = Math.atan2(dy, dx);
    const fireDmg = b.phase === 1 ? 4 : 6;
    if (Math.random() < 0.3) this.gloom(b.x, b.y, 1, 50, 40);
    if (d < 62) this.hurtPlayer(fireDmg, b.x, b.y);
    const fast = b.phase === 2 ? 1.25 : 1;
    switch (b.state) {
      case 'idle': {
        // drift around the arena, keeping some distance
        const want = 200;
        const tx = p.x - Math.cos(toP) * want, ty = p.y - Math.sin(toP) * want;
        const a = Math.atan2(ty - b.y, tx - b.x);
        b.x += Math.cos(a) * 70 * dt * fast;
        b.y += Math.sin(a) * 70 * dt * fast;
        b.face = toP;
        if (b.t <= 0) {
          const roll = Math.random();
          const warriors = this.knights.filter((k) => k.weak).length;
          if (d < 130) b.state = 'swipe';
          else if (roll < 0.3) b.state = 'breath';
          else if (roll < 0.52) b.state = 'charge';
          else if (roll < 0.78 || warriors >= 4) b.state = 'spit';
          else b.state = 'summon';
          b.t = b.state === 'breath' ? 1.6 : b.state === 'charge' ? 0.9 : b.state === 'swipe' ? 0.55 : 1.0;
          b.shots = 0;
          if (b.state === 'charge' || b.state === 'swipe') sfx.roar();
        }
        break;
      }
      case 'breath': {
        b.face = toP;
        const total = b.phase === 1 ? 7 : 11;
        const due = Math.floor((1 - b.t / 1.6) * total);
        while (b.shots < due) {
          const a = toP + (b.shots / (total - 1) - 0.5) * 1.1;
          const hx = b.x + Math.cos(b.face) * 60, hy = b.y + Math.sin(b.face) * 60;
          this.projs.push({ x: hx, y: hy, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, dmg: fireDmg, from: 'boss', life: 2.4, kind: 'fire', r: 11 });
          b.shots++;
          if (b.shots % 3 === 0) sfx.fire();
        }
        if (b.t <= 0) this.bossRest(b);
        break;
      }
      case 'charge': {
        if (b.shots === 0) {
          b.face = toP;
          if (b.t <= 0) {
            b.shots = 1;
            b.vx = Math.cos(toP) * 560 * fast;
            b.vy = Math.sin(toP) * 560 * fast;
            b.t = 0.75;
          }
        } else {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (Math.random() < 0.8) this.gloom(b.x, b.y, 1, 30, 20);
          if (b.t <= 0 || Math.hypot(b.x - CENTER_X, b.y - CENTER_Y) > ARENA_R - 40) this.bossRest(b);
        }
        break;
      }
      case 'pools': {
        if (b.shots === 0 && b.t < 0.9) {
          b.shots = 1;
          const n = b.phase === 1 ? 4 : 7;
          for (let i = 0; i < n; i++) {
            const a = this.r() * Math.PI * 2, rr = i === 0 ? 0 : 40 + this.r() * 140;
            const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr;
            if (Math.hypot(x - CENTER_X, y - CENTER_Y) < ARENA_R) this.projs.push({ x, y, vx: 0, vy: 0, dmg: fireDmg, from: 'boss', life: 1.1, kind: 'pool', r: 54 });
          }
        }
        if (b.t <= 0) this.bossRest(b);
        break;
      }
      case 'spit': {
        b.face = toP;
        if (b.shots === 0 && b.t < 0.6) {
          b.shots = 1;
          const n = b.phase === 1 ? 3 : 5;
          const hx = b.x + Math.cos(b.face) * 80, hy = b.y - 20 + Math.sin(b.face) * 80;
          for (let i = 0; i < n; i++) {
            const a = this.r() * Math.PI * 2, rr = i === 0 ? 0 : 50 + this.r() * 150;
            let tx = p.x + Math.cos(a) * rr, ty = p.y + Math.sin(a) * rr;
            const cd = Math.hypot(tx - CENTER_X, ty - CENTER_Y);
            if (cd > ARENA_R - 30) {
              tx = CENTER_X + ((tx - CENTER_X) / cd) * (ARENA_R - 30);
              ty = CENTER_Y + ((ty - CENTER_Y) / cd) * (ARENA_R - 30);
            }
            const fl = 0.7 + i * 0.08;
            this.projs.push({ x: hx, y: hy, vx: (tx - hx) / fl, vy: (ty - hy) / fl, dmg: 0, from: 'boss', life: fl, kind: 'spit', r: 9 });
          }
          sfx.fire();
        }
        if (b.t <= 0) this.bossRest(b);
        break;
      }
      case 'summon': {
        if (b.shots === 0 && b.t < 0.5) {
          b.shots = 1;
          sfx.roar();
          const n = b.phase === 1 ? 2 : 3;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + this.r();
            const x = b.x + Math.cos(a) * 110, y = b.y + Math.sin(a) * 110;
            if (Math.hypot(x - CENTER_X, y - CENTER_Y) > ARENA_R - 20 || !this.world.free(x, y, 11)) continue;
            const k = this.spawnKnight(x, y, 'boss');
            k.weak = true;
            k.hp = k.maxHp = 6;
            k.weapon.dmg = randInt(this.r, 1, 3);
            k.state = 'chase';
            k.lastX = p.x;
            k.lastY = p.y;
            this.gloom(x, y, 12, 20, 60);
          }
        }
        if (b.t <= 0) this.bossRest(b);
        break;
      }
      case 'swipe': {
        if (b.t <= 0) {
          if (d < 140) this.hurtPlayer(fireDmg + 2, b.x, b.y);
          this.burst(b.x, b.y, '#b050ff', 20, 260);
          this.cam.shake = 8;
          this.bossRest(b);
        }
        break;
      }
    }
    // taunts in a deep growly voice
    this.tauntT -= dt;
    if (this.tauntT <= 0) {
      this.tauntT = 9 + Math.random() * 7;
      const lines = ["You can't defeat me!", 'Time to meet your DOOM!', 'This island is MINE!', 'The gloom never ends!', 'Run, little hero, run!', 'You are nothing to me!'];
      this.say(lines[Math.floor(Math.random() * lines.length)]);
    }
    // keep inside the arena
    const cd = Math.hypot(b.x - CENTER_X, b.y - CENTER_Y);
    if (cd > ARENA_R - 40) {
      const a = Math.atan2(b.y - CENTER_Y, b.x - CENTER_X);
      b.x = CENTER_X + Math.cos(a) * (ARENA_R - 40);
      b.y = CENTER_Y + Math.sin(a) * (ARENA_R - 40);
    }
  }
  /** The dragon talks: text on screen, plus a deep voice and a growl. */
  say(text: string) {
    this.bossLine = { text, t: 3.4 };
    this.speech.push(text);
    sfx.growl();
  }
  private updatePuddles(dt: number) {
    const p = this.player;
    for (const pd of this.puddles) {
      pd.life -= dt;
      if (Math.hypot(p.x - pd.x, (p.y - pd.y) * 1.4) < pd.r) this.hurtPlayer(2, p.x, p.y + 1);
      if (Math.random() < 0.08) this.gloom(pd.x + (Math.random() - 0.5) * pd.r, pd.y, 1, 4, 30);
    }
    this.puddles = this.puddles.filter((pd) => pd.life > 0);
  }
  private clearFightStuff() {
    this.puddles = [];
    this.projs = [];
    this.knights = this.knights.filter((k) => !k.weak);
  }
  private bossRest(b: Boss) {
    b.state = 'idle';
    b.t = (b.phase === 1 ? 1.4 : 0.9) + Math.random() * 0.6;
    b.shots = 0;
  }
  private syncEntrance() {
    const want = this.bossActive || (!!this.flags.mazeRisen && !this.flags.mazeDone);
    if (want !== this.entranceClosed) this.setEntrance(want);
  }
  private setEntrance(closed: boolean) {
    this.entranceClosed = closed;
    for (let y = CY + ARENA_IN - 1; y <= CY + ARENA_OUT; y++)
      for (let x = CX - 1; x <= CX + 1; x++) if (Math.hypot(x - CX, y - CY) >= ARENA_IN) this.world.solid[y * 200 + x] = closed ? 1 : 0;
  }

  // ---------- the maze ----------
  raiseMaze(withKnights: boolean) {
    this.world.raiseMaze();
    this.groundVersion++;
    this.flags.mazeRisen = true;
    this.knights = this.knights.filter((k) => !inMazeRect(k.x, k.y, 2));
    this.drops = this.drops.filter((d) => !inMazeRect(d.x, d.y, 1));
    if (withKnights)
      for (const s of mazeSpots('K')) {
        const k = this.spawnKnight(s.x, s.y, 'maze');
        k.weapon.dmg = randInt(this.r, 22, 27);
      }
  }
  private inMazeEnd() {
    const p = this.player;
    for (let y = 0; y < MAZE.length; y++)
      for (let x = 0; x < MAZE[y].length; x++)
        if (MAZE[y][x] === 'E') {
          const c = mazeCell(x, y);
          if (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) return true;
        }
    return false;
  }

  // ---------- cutscenes ----------
  startCut(kind: CutKind) {
    const p = this.player;
    const c: Cut = { kind, t: 0, dur: 1, fired: new Set(), flying: [], drainStep: 0, drainEnd: 0, knock: false, sx: p.x, sy: p.y };
    p.drawT = 0;
    this.dialog = null;
    this.showMap = false;
    switch (kind) {
      case 'intro': c.dur = 24; break;
      case 'rise': c.dur = 9; break;
      case 'sword': {
        const drains = Math.max(0, p.hp - 1);
        c.drainStep = drains ? Math.min(0.25, 4.5 / drains) : 0;
        c.drainEnd = 1 + drains * c.drainStep;
        c.dur = c.drainEnd + 3.2;
        c.sx = p.hp; // hearts (in quarters) when the drain starts
        p.face = -Math.PI / 2;
        break;
      }
      case 'forming': {
        p.x = CENTER_X;
        p.y = CENTER_Y + 11 * T;
        p.face = -Math.PI / 2;
        this.knights = this.knights.filter((k) => Math.hypot(k.x - CENTER_X, k.y - CENTER_Y) > 30 * T);
        if (!this.flags.treesTaken) {
          for (const i of this.world.treesNearCenter(TREES_TAKEN)) c.flying.push({ i, delay: 3 + Math.random() * 8 });
          for (const f of c.flying) this.world.removeTree(f.i);
          this.flags.treesTaken = true;
        }
        c.knock = this.player.weapons.some((w) => w.master);
        c.dur = c.knock ? 31.5 : 28.5;
        break;
      }
      case 'toss':
        this.clearFightStuff();
        c.dur = 8.5;
        this.gloomCloud = { x: this.boss!.x, y: this.boss!.y, a: 1, r: 70 };
        this.helper = { x: CENTER_X, y: CENTER_Y + (ARENA_IN + 2) * T };
        break;
      case 'finale':
        this.clearFightStuff();
        c.dur = 25;
        this.gloomCloud = { x: this.boss!.x, y: this.boss!.y, a: 1, r: 70 };
        break;
      case 'faint': c.dur = 2.6; break;
      case 'maze':
        c.dur = 7;
        if (inMazeRect(p.x, p.y, 1)) {
          p.x = (MAZE_X0 + 14) * T;
          p.y = (MAZE_Y0 + MAZE_H + 2) * T;
        }
        break;
    }
    this.cut = c;
  }
  skipCut() {
    const c = this.cut;
    if (!c) return;
    if (c.kind === 'finale' && c.t < 11.5) {
      // jump to the ship part instead of skipping the whole ending
      c.t = 11.5;
      this.gloomCloud = null;
      this.ore = null;
      return;
    }
    this.endCut();
  }
  private once(c: Cut, key: string, at: number) {
    if (c.t >= at && !c.fired.has(key)) {
      c.fired.add(key);
      return true;
    }
    return false;
  }
  private updateCut(dt: number) {
    const c = this.cut!;
    c.t += dt;
    const p = this.player;
    const camTo = (x: number, y: number, k = 3) => {
      this.cam.x += (x - this.cam.x) * Math.min(1, dt * k);
      this.cam.y += (y - this.cam.y) * Math.min(1, dt * k);
    };
    switch (c.kind) {
      case 'intro':
        if (this.once(c, 'th1', 6.5)) sfx.thunder();
        if (this.once(c, 'th2', 9)) sfx.thunder();
        if (this.once(c, 'crash', 12.2)) sfx.crash();
        break;
      case 'rise': {
        if (c.t < 7.5) camTo(CENTER_X, CENTER_Y, 1.5);
        else camTo(p.x, p.y, 3);
        if (c.t > 2 && c.t < 7.5) {
          this.cam.shake = Math.max(this.cam.shake, 4);
          this.gloom(CENTER_X, CENTER_Y, 4, 30 + (c.t - 2) * 30, 90);
        }
        if (this.once(c, 'roar', 2.2)) sfx.roar();
        break;
      }
      case 'sword': {
        camTo(p.x, p.y - 20);
        if (c.t > 1 && c.t < c.drainEnd && p.hp > 1) {
          const steps = Math.floor((c.t - 1) / c.drainStep) + 1;
          const target = Math.max(1, c.sx - steps);
          if (target < p.hp) {
            p.hp = target;
            sfx.drain();
            this.burst(p.x, p.y - 20, '#ff6a8a', 3, 60);
          }
        }
        if (this.once(c, 'pull', c.drainEnd + 0.6)) {
          p.hp = 1;
          sfx.pull();
          this.flash = 0.6;
          this.burst(CENTER_X, CENTER_Y - 20, '#ffffff', 40, 260, 4);
        }
        if (this.once(c, 'heal', c.drainEnd + 1.6)) {
          p.hp = p.maxHearts * 4;
          sfx.heart();
        }
        break;
      }
      case 'forming': {
        camTo(CENTER_X, CENTER_Y + 60, 2);
        if (c.t < 13) {
          const rate = c.t < 3 ? 6 : 3;
          this.gloom(CENTER_X, CENTER_Y, rate, c.t < 3 ? 60 + c.t * 50 : 40, c.t < 3 ? 220 : 60);
          this.cam.shake = Math.max(this.cam.shake, c.t < 3 ? 6 : 2);
        }
        if (this.once(c, 'r0', 0.3)) sfx.roar();
        if (this.once(c, 'black', 13)) sfx.crash();
        if (this.once(c, 'l1', 15.5)) this.say('You should have never come here!');
        if (this.once(c, 'l2', 18.5)) this.say('Everyone is trapped... permanently!!');
        if (this.once(c, 'l3', 21.5)) this.say('And none is leaving...');
        if (this.once(c, 'r1', 24)) {
          sfx.roar();
          this.cam.shake = 8;
        }
        if (this.once(c, 'l4', 25)) this.say('This is your end!');
        if (this.once(c, 'r2', 27.5)) {
          sfx.roar();
          sfx.roar();
          this.cam.shake = 16;
          this.gloom(CENTER_X, CENTER_Y, 30, 120, 160);
        }
        if (this.once(c, 'reveal', 14)) {
          this.spawnBoss(1);
          this.boss!.alpha = 1;
          sfx.roar();
          this.cam.shake = 12;
        }
        if (c.knock) {
          if (this.once(c, 'raise', 28.5)) {
            this.player.sword = this.player.weapons.find((w) => w.master)!.id;
            sfx.pull();
          }
          if (this.once(c, 'knock', 29.7)) {
            sfx.roar();
            this.burst(p.x, p.y - 30, '#ffffff', 20, 200);
            this.cam.shake = 10;
          }
        }
        break;
      }
      case 'toss': {
        camTo((p.x + CENTER_X) / 2, (p.y + CENTER_Y) / 2 + 40, 2);
        const g = this.gloomCloud!;
        if (c.t < 2) {
          this.boss!.alpha = Math.max(0, 1 - c.t / 1.5);
          this.gloom(g.x, g.y, 5, 60, 40);
        } else if (c.t < 4.5) {
          g.x += (p.x - g.x) * Math.min(1, dt * 1.2);
          g.y += (p.y - 30 - g.y) * Math.min(1, dt * 1.2);
          this.gloom(g.x, g.y, 3, 40, 30);
        } else {
          g.x += (CENTER_X - g.x) * Math.min(1, dt * 1.5);
          g.y += (CENTER_Y - g.y) * Math.min(1, dt * 1.5);
          this.gloom(g.x, g.y, 3, 40, 30);
        }
        const h = this.helper!;
        if (c.t > 1.5 && c.t < 4.5) {
          const tx = p.x + 120, ty = p.y + 60;
          h.x += (tx - h.x) * Math.min(1, dt * 2);
          h.y += (ty - h.y) * Math.min(1, dt * 2);
        }
        if (c.t >= 4.5 && c.t < 5.5) {
          const f = c.t - 4.5;
          this.tossed = { x: h.x + (p.x - h.x) * f, y: h.y + (p.y - 20 - h.y) * f - Math.sin(f * Math.PI) * 90 };
        } else this.tossed = null;
        if (this.once(c, 'catch', 5.5)) {
          this.restoreMaster();
          sfx.pull();
          this.flash = 0.4;
          this.burst(p.x, p.y - 30, '#ffffff', 26, 220);
        }
        if (c.t > 6) {
          this.boss!.alpha = Math.min(1, (c.t - 6) / 2);
          this.boss!.x = CENTER_X;
          this.boss!.y = CENTER_Y;
        }
        if (this.once(c, 'roar2', 7)) sfx.roar();
        if (c.t > 4.5) h.y += 40 * dt;
        break;
      }
      case 'finale': {
        const g = this.gloomCloud;
        if (c.t < 11.5) camTo(p.x, p.y - 30, 2);
        if (g) {
          if (c.t < 2) {
            this.boss!.alpha = Math.max(0, 1 - c.t / 1.5);
            this.gloom(g.x, g.y, 5, 60, 40);
          } else if (c.t < 3.5) {
            g.x += (p.x + Math.cos(p.face) * 50 - g.x) * Math.min(1, dt * 2.2);
            g.y += (p.y - 20 + Math.sin(p.face) * 50 - g.y) * Math.min(1, dt * 2.2);
            this.gloom(g.x, g.y, 3, 40, 30);
            p.face = Math.atan2(g.y - p.y, g.x - p.x);
          } else if (c.t < 8) {
            g.a = Math.max(0, 1 - (c.t - 4) / 4);
            if (Math.random() < g.a) this.gloom(g.x, g.y, 2, 40 * g.a, 30);
          }
        }
        if (this.once(c, 'strike', 3.5)) {
          p.swingT = 0.22;
          sfx.swing();
          sfx.burst();
          this.flash = 0.5;
          if (g)
            for (let i = 0; i < 30; i++) {
              const a = (i / 30) * Math.PI * 2;
              this.parts.push({ x: g.x, y: g.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, life: 0.5, max: 0.5, color: i % 2 ? '#fff' : '#bfe8ff', size: 5 });
            }
        }
        if (this.once(c, 'ore', 6) && g) {
          this.ore = { x: g.x, y: g.y + 20 };
          sfx.pickup();
        }
        if (c.t > 8 && c.t < 10 && this.ore) {
          const o = this.ore;
          const a = Math.atan2(o.y - p.y, o.x - p.x);
          if (Math.hypot(o.x - p.x, o.y - p.y) > 14) {
            p.x += Math.cos(a) * 110 * dt;
            p.y += Math.sin(a) * 110 * dt;
            p.walkT += dt;
            p.moving = true;
            p.face = a;
          } else p.moving = false;
        }
        if (this.once(c, 'got', 10)) {
          this.ore = null;
          this.gloomCloud = null;
          p.moving = false;
          sfx.quest();
        }
        if (this.once(c, 'win', 21)) sfx.win();
        break;
      }
      case 'faint':
        break;
      case 'maze': {
        const mx = (MAZE_X0 + MAZE_W / 2) * T, my = (MAZE_Y0 + MAZE_H / 2) * T;
        if (c.t < 6) camTo(mx, my, 1.8);
        else camTo(p.x, p.y, 3);
        if (c.t > 0.8 && c.t < 3.4) {
          this.cam.shake = Math.max(this.cam.shake, 5);
          for (let i = 0; i < 3; i++) {
            const x = (MAZE_X0 + Math.random() * MAZE_W) * T, y = (MAZE_Y0 + Math.random() * MAZE_H) * T;
            this.burst(x, y, '#b8ac98', 2, 60, 4);
          }
        }
        if (this.once(c, 'rumble', 0.8)) sfx.crash();
        if (this.once(c, 'up', 3)) {
          this.raiseMaze(true);
          sfx.crash();
          this.cam.shake = 12;
          for (let i = 0; i < 40; i++) this.burst((MAZE_X0 + Math.random() * MAZE_W) * T, (MAZE_Y0 + Math.random() * MAZE_H) * T, '#cfc4b0', 3, 90, 5);
        }
        break;
      }
    }
    if (c.t >= c.dur) this.endCut();
  }
  private spawnBoss(phase: 1 | 2) {
    const hp = phase === 1 ? BOSS_HP : BOSS_HP * 2;
    this.boss = { x: CENTER_X, y: CENTER_Y, hp, maxHp: hp, phase, state: 'idle', t: 2, face: Math.PI / 2, vx: 0, vy: 0, shots: 0, hitT: 0, alpha: 1 };
  }
  private restoreMaster() {
    const p = this.player;
    let m = this.knockedMaster ?? p.weapons.find((w) => w.master) ?? null;
    if (!m) m = { id: this.nextId++, kind: 'sword', dmg: MASTER_DMG, dur: 60, maxDur: 60, master: true };
    m.weakUntil = 0;
    m.dur = m.maxDur;
    if (!p.weapons.includes(m)) p.weapons.push(m);
    this.knockedMaster = null;
    this.flags.masterPulled = true;
    p.sword = m.id;
  }
  private endCut() {
    const c = this.cut!;
    this.cut = null;
    const p = this.player;
    this.tossed = null;
    switch (c.kind) {
      case 'intro':
        this.flags.introSeen = true;
        this.banner('Find the villages. Maybe someone knows about the Power Ore. (M = map)', '#ffe27a');
        break;
      case 'rise':
        this.flags.gloomRisen = true;
        this.cam.x = p.x;
        this.cam.y = p.y;
        this.banner('Gloomy dark stuff is pouring out of the ground at the center of the island. Go to the colosseum!', '#e0b0ff');
        break;
      case 'sword': {
        p.hp = p.maxHearts * 4;
        if (!this.flags.masterPulled) {
          this.flags.masterPulled = true;
          const m: Weapon = { id: this.nextId++, kind: 'sword', dmg: MASTER_DMG, dur: 60, maxDur: 60, master: true };
          p.weapons.push(m);
          p.sword = m.id;
          this.banner('You got the Master Sword! Its blade glows white.', '#e8f4ff');
        }
        break;
      }
      case 'forming': {
        if (!this.boss) this.spawnBoss(1);
        this.boss!.alpha = 1;
        this.bossActive = true;
        this.setEntrance(true);
        p.x = CENTER_X;
        p.y = CENTER_Y + 8 * T;
        if (c.knock) {
          const m = p.weapons.find((w) => w.master);
          if (m) {
            this.knockedMaster = m;
            p.weapons = p.weapons.filter((w) => w !== m);
          }
          // pull out the 2nd best weapon
          p.sword = this.bestId('sword');
          p.bow = this.bestId('bow');
          const w = this.weapon(p.sword);
          this.banner(`The Master Sword was knocked away! You pull out your ${w ? weaponName(w) : 'fists'}.`, '#ffd0a0');
        } else this.banner('The Gloom Dragon! Fight!', '#ff9ab0');
        break;
      }
      case 'toss':
        this.restoreMaster();
        this.spawnBoss(2);
        this.helper = null;
        this.gloomCloud = null;
        this.banner('The dragon is back with double health, but the Master Sword does 2.5x damage to it!', '#e8f4ff');
        break;
      case 'finale':
        this.winPending = true;
        this.boss = null;
        this.ore = null;
        this.gloomCloud = null;
        break;
      case 'faint':
        this.respawn();
        break;
      case 'maze':
        if (!this.world.mazeUp) this.raiseMaze(true);
        this.cam.x = p.x;
        this.cam.y = p.y;
        this.banner('A maze came up out of the ground! Find your way to the middle of it.', '#e0b0ff');
        break;
    }
  }

  /** After "You win": go back to right before the fight zone. */
  afterWin() {
    this.winPending = false;
    this.flags.wins++;
    this.leaveFight();
    this.banner('You can fight the Gloom Dragon again any time: walk into the colosseum.', '#e0b0ff');
  }
  private leaveFight() {
    const p = this.player;
    this.bossActive = false;
    this.boss = null;
    this.clearFightStuff();
    this.setEntrance(false);
    if (this.knockedMaster) this.restoreMaster();
    p.x = BEFORE_FIGHT.x;
    p.y = BEFORE_FIGHT.y;
    p.face = -Math.PI / 2;
    p.hp = p.maxHearts * 4;
    p.invT = 2;
    this.cam.x = p.x;
    this.cam.y = p.y;
  }
  private respawn() {
    const p = this.player;
    if (this.bossActive) {
      this.leaveFight();
      this.banner('You were knocked out! Walk into the colosseum to try again.', '#ffb0a0');
      return;
    }
    // nearest village, friendly camp or the beach
    let best = { x: this.world.crash.px, y: this.world.crash.py };
    let bd = Infinity;
    for (const pl of this.world.places)
      if (pl.kind === 'village' || pl.kind === 'camp' || pl.kind === 'crash') {
        const x = pl.tx * T + 16, y = pl.ty * T + 16 + 40;
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < bd) {
          bd = d;
          best = { x, y };
        }
      }
    p.x = best.x;
    p.y = best.y;
    p.hp = p.maxHearts * 4;
    p.invT = 2;
    this.cam.x = p.x;
    this.cam.y = p.y;
    for (const k of this.knights)
      if (k.state !== 'wander') {
        k.state = 'return';
        k.sus = 0;
      }
    this.banner('You were knocked out and woke up somewhere safe.', '#ffb0a0');
  }

  // ---------- main update ----------
  update(dt: number, inp: Input) {
    dt = Math.min(dt, 0.05);
    this.flash = Math.max(0, this.flash - dt);
    this.cam.shake = Math.max(0, this.cam.shake - dt * 20);
    for (const b of this.banners) b.t -= dt;
    if (this.bossLine && (this.bossLine.t -= dt) <= 0) this.bossLine = null;
    this.banners = this.banners.filter((b) => b.t > 0);
    for (const pt of this.parts) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (!pt.gloom) {
        pt.vx *= 0.92;
        pt.vy *= 0.92;
      }
    }
    this.parts = this.parts.filter((pt) => pt.life > 0);
    if (this.parts.length > 1500) this.parts.splice(0, this.parts.length - 1500);

    if (this.cut) {
      this.updateCut(dt);
      return;
    }
    if (this.winPending) return;
    this.time += dt;
    const p = this.player;

    this.updatePlayer(dt, inp);
    this.updateKnights(dt);
    this.updateBoss(dt);
    this.updateProjs(dt);
    this.updateDrops(dt, inp.pickup);
    this.checkQuests();

    // weapons get better
    if (this.tierAt && this.time >= this.tierAt) {
      this.tierAt = 0;
      this.tier = Math.min(MAX_TIER, this.tier + 1);
      this.banner(`Dragon Knights have better weapons now! (1-${tierMax(this.tier)} damage)`, '#ff8a8a');
      sfx.alert();
    }

    // spawning
    this.spawnT -= dt;
    if (this.spawnT <= 0 && !this.bossActive) {
      this.spawnT = 3;
      const wild = this.knights.filter((k) => !k.camp).length;
      if (wild < 18) this.spawnWild();
      for (const pl of PLACES) {
        if (pl.kind !== 'dk') continue;
        const far = Math.hypot(pl.tx * T - p.x, pl.ty * T - p.y) > 1100;
        if (far && this.campAlive(pl.id) < 4 && this.r() < 0.08) this.fillCamp(pl.id, this.campAlive(pl.id) + 1);
      }
    }

    // master sword gets its power back
    for (const w of p.weapons) if (w.master && w.weakUntil && w.weakUntil <= this.time) {
      w.weakUntil = 0;
      this.banner('The Master Sword glows again!', '#e8f4ff');
    }

    // gloom keeps coming out of the ground
    if (this.flags.gloomRisen && !this.bossActive && Math.hypot(p.x - CENTER_X, p.y - CENTER_Y) < 1400 && this.r() < 0.6) this.gloom(CENTER_X, CENTER_Y, 1, 60, 70);

    // the maze comes up when you get near the colosseum after all 10 quests
    const dc = Math.hypot(p.x - CENTER_X, p.y - CENTER_Y);
    if (this.flags.gloomRisen && !this.flags.mazeRisen && (dc < 30 * T || inMazeRect(p.x, p.y, 3))) this.startCut('maze');
    // reaching the end of the maze starts the fight; after that, walking into the colosseum does
    else if (this.flags.mazeRisen && !this.flags.mazeDone && this.inMazeEnd()) {
      this.flags.mazeDone = true;
      this.startCut('forming');
    } else if (this.flags.gloomRisen && this.flags.mazeDone && !this.bossActive && dc < ARENA_IN * T - 20) this.startCut('forming');
    this.syncEntrance();
    this.updatePuddles(dt);

    if (p.hp <= 0) this.startCut('faint');

    // camera
    this.cam.x += (p.x - this.cam.x) * Math.min(1, dt * 6);
    this.cam.y += (p.y - 20 - this.cam.y) * Math.min(1, dt * 6);
  }

  canSave() {
    return !this.cut && !this.bossActive && !this.winPending;
  }

  save(): SaveData {
    const p = this.player;
    const weapons = [...p.weapons];
    if (this.knockedMaster) weapons.push(this.knockedMaster);
    return {
      v: 1, x: p.x, y: p.y, hp: p.hp, maxHearts: p.maxHearts, weapons, sword: p.sword, bow: p.bow, arrows: p.arrows, apples: p.apples, chopped: [...this.chopped], nextId: this.nextId,
      quests: JSON.parse(JSON.stringify(this.quests)), beacons: [...this.beacons], tier: this.tier, killsSinceTier: this.killsSinceTier,
      tierAt: this.tierAt ? this.tierAt - this.time : 0, totalKills: this.totalKills, time: this.time, flags: { ...this.flags },
    };
  }

  load(s: SaveData) {
    const p = this.player;
    p.x = s.x;
    p.y = s.y;
    p.hp = Math.max(1, s.hp);
    p.maxHearts = s.maxHearts;
    p.weapons = s.weapons;
    p.sword = s.sword;
    p.bow = s.bow;
    p.arrows = s.arrows;
    p.apples = s.apples ?? 0;
    this.chopped = s.chopped ?? [];
    for (const i of this.chopped) this.world.removeTree(i);
    this.nextId = s.nextId;
    this.time = s.time;
    for (const q of QUESTS) this.quests[q.id] = s.quests[q.id] ?? { s: 'avail', p: 0 };
    this.beacons = new Set(s.beacons);
    this.tier = s.tier;
    this.killsSinceTier = s.killsSinceTier;
    this.tierAt = s.tierAt ? this.time + s.tierAt : 0;
    this.totalKills = s.totalKills;
    this.flags = { ...s.flags };
    if (this.flags.treesTaken) for (const i of this.world.treesNearCenter(TREES_TAKEN)) this.world.removeTree(i);
    if (this.flags.mazeRisen) this.raiseMaze(!this.flags.mazeDone);
    this.syncEntrance();
    for (const q of QUESTS) {
      const st = this.quests[q.id];
      if (st.s !== 'active') continue;
      if (q.kind === 'fetch' || q.kind === 'collect') this.spawnQuestItems(q);
      if (q.kind === 'captain') this.spawnCaptain();
      if (q.kind === 'rescue' && this.campAlive(q.target!) === 0) this.cageOpen.add(q.target!);
    }
    for (const q of QUESTS) if (q.kind === 'rescue' && this.quests[q.id].s !== 'active') this.freed.add(q.id);
    this.knights = this.knights.filter((k) => Math.hypot(k.x - p.x, k.y - p.y) > 500);
    this.cam.x = p.x;
    this.cam.y = p.y;
  }
}

export { CENTER_X, CENTER_Y, ARENA_R };

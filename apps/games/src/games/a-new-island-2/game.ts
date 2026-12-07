// A New Island 2: game state and rules. No drawing here (see render.ts) and no DOM (see index.ts).
import { World, T, W, H, CX, CY, ARENA_IN, ARENA_OUT, GATE, PLACES, DEEP, SHALLOW, rng } from './world';
import {
  QUESTS, EXTRA_NPCS, type QuestDef, type Weapon, weaponName, MASTER_DMG, POWER_X, HEALTH_X, MASTER_USES, MASTER_REST, START_HEARTS,
  START_TIER, MAX_TIER, tierMax, TIER_KILLS, TIER_MIN_TIME, BAG_SIZE, BOSS_HP, AMBUSH_AFTER, SAMUEL_AFTER,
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
  kind: 'weapon' | 'arrows' | 'petal' | 'apple';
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

export type BossState = 'idle' | 'breath' | 'charge' | 'pools' | 'swipe' | 'spit' | 'summon' | 'tail' | 'bite';
export interface Boss {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2; // 2 = angry (under half health): faster and meaner
  state: BossState;
  t: number;
  face: number;
  vx: number;
  vy: number;
  shots: number;
  hitT: number;
  alpha: number;
  spin: number; // tail whip turn, radians
  lunge: number; // bite: how far the head is pushed forward (0-1)
}

export type QStatus = 'avail' | 'active' | 'ready' | 'done';
export type CutKind = 'intro' | 'ambush' | 'samuel' | 'rise' | 'forming' | 'finale' | 'faint';
export interface Cut {
  kind: CutKind;
  t: number;
  dur: number;
  fired: Set<string>;
  flying: { i: number; delay: number }[];
  sx: number; // where things happen (depends on the cutscene)
  sy: number;
}

export interface Dialog {
  who: string;
  text: string;
  buttons: { label: string; act: () => void }[];
}

export type Voice = 'deep' | 'whisper' | 'hero';
export interface Line {
  at: number;
  end: number;
  who: string; // '' = narration
  text: string;
  voice?: Voice;
}

// Tim's page, word for word where it could be read (see the PR for the guesses).
export const SAMUEL_LINES: Line[] = [
  { at: 0.3, end: 3, who: '', text: 'You look at your hands…' },
  { at: 3, end: 6.5, who: 'You', text: "It's… not… coming… off!", voice: 'hero' },
  { at: 6.5, end: 11, who: 'Samuel', text: "Ah… it's you. The wielder of the Master Sword.", voice: 'whisper' },
  { at: 11, end: 16, who: 'Samuel', text: 'My name is Samuel. Seven hundred years ago I… was the protector of "the Lost Islands."', voice: 'whisper' },
  { at: 16, end: 19.5, who: 'You', text: "Where are you? Watch out, I'm armed with…", voice: 'hero' },
  { at: 19.5, end: 23, who: 'Samuel', text: 'Look… look at the Master Sword.', voice: 'whisper' },
  { at: 23, end: 26.5, who: 'Samuel', text: "I'm stuck in the Master Sword… for life.", voice: 'whisper' },
  { at: 26.5, end: 31.5, who: 'Samuel', text: 'Listen. Gloomando, the Gloom Dragon, attacked me and my island. I fought hard.', voice: 'whisper' },
  { at: 31.5, end: 36.5, who: 'Samuel', text: 'Everything was covered in gloom. Everyone was taken captive by the Dragon Knights.', voice: 'whisper' },
  { at: 36.5, end: 42, who: 'Samuel', text: 'It was me against the Gloom Dragon. He cast a powerful attack… and my hands got stuck to the sword.', voice: 'whisper' },
  { at: 42, end: 47.5, who: 'Samuel', text: 'I contained him. But he started to break out… and you came along. You saved the island… for now.', voice: 'whisper' },
  { at: 47.5, end: 51.5, who: 'Samuel', text: "He's back. I will guide you through your next mission.", voice: 'whisper' },
  { at: 51.5, end: 55.5, who: 'Samuel', text: 'But first, get the Power Stone. Gloomando dropped it in the gloom when you struck him.', voice: 'whisper' },
  { at: 55.5, end: 58, who: '', text: 'You get the Power Stone.' },
  { at: 58, end: 61.5, who: 'Samuel', text: 'Now put it on the Master Sword.', voice: 'whisper' },
  { at: 61.5, end: 63.5, who: '', text: 'The Master Sword glows really bright!' },
  { at: 63.5, end: 67, who: 'Samuel', text: 'Great! This is the Power Island.', voice: 'whisper' },
  { at: 67, end: 74, who: 'Samuel', text: 'Here, all enemies have 3x health… but your sword does 3.15x damage.', voice: 'whisper' },
];
const SAMUEL_DUR = 74.5;
const STONE_PICK = 57;
const STONE_SET = 61.5;

export const FORMING_LINES: Line[] = [
  { at: 15.5, end: 18.5, who: 'Gloomando', text: 'So… the little hero who struck me came back for more!', voice: 'deep' },
  { at: 18.5, end: 21.5, who: 'Gloomando', text: "Samuel can't protect you this time!", voice: 'deep' },
  { at: 21.5, end: 24.5, who: 'Gloomando', text: 'I am GLOOMANDO! The Lost Islands are MINE!', voice: 'deep' },
  { at: 25.5, end: 29, who: 'Samuel', text: 'Watch his tail and his teeth. Strike when he rests!', voice: 'whisper' },
];
export const FINALE_LINES: Line[] = [
  { at: 9, end: 13, who: 'Samuel', text: 'You did it… Gloomando is gone. The Lost Islands are free at last.', voice: 'whisper' },
  { at: 13, end: 17, who: 'Samuel', text: 'Thank you, hero. I could not have done it without you… or without these sticky hands.', voice: 'whisper' },
];
export const RISE_LINES: Line[] = [
  { at: 0.3, end: 3.3, who: 'Samuel', text: 'You did it. All five quests.', voice: 'whisper' },
  { at: 3.3, end: 6.3, who: '', text: 'The gloom wall at the coliseum gate fades away…' },
  { at: 6.3, end: 9, who: 'Samuel', text: 'Now go to the coliseum, in the middle of the island. Gloomando is waiting.', voice: 'whisper' },
];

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
  apples: number;
  chopped: number[];
  nextId: number;
  quests: Record<string, { s: QStatus; p: number }>;
  vents: string[];
  tier: number;
  killsSinceTier: number;
  tierAt: number;
  totalKills: number;
  time: number;
  storyT: number;
  flags: Flags;
}
export interface Flags {
  introSeen: boolean;
  ambushSeen: boolean;
  samuelSeen: boolean;
  stoneSet: boolean;
  gloomRisen: boolean; // all 5 quests done: the coliseum gate is open
  treesTaken: boolean;
  wins: number;
}

const CENTER_X = CX * T + 16;
const CENTER_Y = CY * T + 16;
const ARENA_R = ARENA_IN * T - 30;
export const BEFORE_FIGHT = { x: (CX + ARENA_OUT + 3) * T, y: CENTER_Y };
export const GATE_SPOT = { x: (CX + ARENA_OUT + 1) * T, y: CENTER_Y };
const NPC_COLORS = ['#d9534f', '#5b8def', '#e0a43a', '#6abf69', '#b06ad9', '#3ab0a8', '#e86fa0'];
const HAIR = ['#3b2414', '#e0c070', '#8a3a1a', '#222', '#cfcfcf', '#6b3b8a'];
const TREES_TAKEN = 46;
/** Gloomando is drawn (and hits) 1.3x bigger than the first game's dragon. */
export const BOSS_SCALE = 1.3;

const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
};
const randInt = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const lerp = (a: number, b: number, f: number) => a + (b - a) * Math.max(0, Math.min(1, f));

/** A crack in the ground where the Red Gloom bursts out: it glows (warn), erupts (hurts if you stand in it), then leaves a puddle. */
export interface Geyser { x: number; y: number; t: number; hit: boolean; big: boolean }
const SURGE_FIRST = 75; // seconds of free play after Samuel's story before the first Red Gloom
const SURGE_EVERY = [150, 210]; // then every 2.5 to 3.5 minutes
const SURGE_RUMBLE = 4; // the ground shakes first
const SURGE_RISE = 3; // then everything turns red
const SURGE_LEN = 32; // how long it lasts, counting the rumble
const SURGE_FADE = 6;
const GEYSER_WARN = 1.1, GEYSER_BURST = 0.8, GEYSER_LINGER = 5;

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
  vents = new Set<string>(); // sealed gloom vents
  cageOpen = new Set<string>();
  freed = new Set<string>();
  captainAlive = false;
  tier = START_TIER;
  killsSinceTier = 0;
  tierAt = 0; // game time when the next "better weapons" message pops up (0 = not counting)
  totalKills = 0;
  storyT = 0; // seconds of free play since the last story cutscene
  flags: Flags = { introSeen: false, ambushSeen: false, samuelSeen: false, stoneSet: false, gloomRisen: false, treesTaken: false, wins: 0 };
  puddles: { x: number; y: number; r: number; life: number }[] = [];
  /** The puddle of gloom the dragon falls into in the first fight (harmless, the Power Stone is in it). */
  bigPuddle: { x: number; y: number; a: number } | null = null;
  stone: { x: number; y: number } | null = null; // the Power Stone while it is on the ground or flying
  swordGlow = 0; // extra shine on the Master Sword (cutscenes)
  zoom = 1; // camera zoom multiplier (cutscenes)
  bossLine: { text: string; who: string; t: number } | null = null;
  speech: { text: string; voice: Voice }[] = []; // lines for index.ts to speak out loud
  groundVersion = 0; // bumps when tiles change so the renderer redraws the ground
  private tauntT = 8;
  private entranceClosed = false;
  boss: Boss | null = null;
  bossActive = false;
  cut: Cut | null = null;
  dialog: Dialog | null = null;
  winPending = false;
  showMap = false;
  banners: { text: string; t: number; color: string }[] = [];
  hint = '';
  flash = 0;
  cam = { x: 0, y: 0, shake: 0 };
  gloomCloud: { x: number; y: number; a: number; r: number } | null = null;
  /** Tim's page: the Red Gloom, a recurring event where gloom bursts out of the ground everywhere and the water turns hot pink and red. */
  surge: { t: number; ending: boolean; endT: number } | null = null;
  geysers: Geyser[] = [];
  private surgeWait = SURGE_FIRST;
  private geyserT = 0;
  private spawnT = 0;
  private bagWarnT = 0;
  treeHits = new Map<number, number>(); // tree index -> times hit
  treeHitT = new Map<number, number>(); // tree index -> game time of the last hit (for the wobble)
  appleGiven = new Set<number>(); // trees that already dropped their apple
  chopped: number[] = [];

  constructor() {
    const c = this.world.crash;
    this.player = {
      x: c.px, y: c.py, face: Math.PI, hp: START_HEARTS * 4, maxHearts: START_HEARTS, weapons: [], sword: -1, bow: -1, arrows: 0, apples: 3,
      swingT: 0, swingCd: 0, invT: 0, drawT: 0, walkT: 0, moving: false,
    };
    const m: Weapon = { id: this.nextId++, kind: 'sword', dmg: MASTER_DMG, dur: MASTER_USES, maxDur: MASTER_USES, master: true };
    this.player.weapons.push(m);
    this.player.sword = m.id;
    for (const q of QUESTS) this.quests[q.id] = { s: 'avail', p: 0 };
    this.buildNpcs();
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;
    this.populate();
    this.setEntrance(true);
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
  swordDmg(w: Weapon | null) {
    if (!w) return 1;
    if (w.master) {
      if ((w.weakUntil ?? 0) > this.time) return 1;
      return this.flags.stoneSet ? Math.round(MASTER_DMG * POWER_X) : MASTER_DMG;
    }
    return w.dmg;
  }
  banner(text: string, color = '#fff4c0') {
    this.banners.push({ text, t: 4.5, color });
    if (this.banners.length > 4) this.banners.shift();
  }
  /** Samuel whispers from the sword during play: a banner plus his voice. */
  samuel(text: string) {
    this.banners.push({ text: `Samuel: "${text}"`, t: 6, color: '#cfe8ff' });
    if (this.banners.length > 4) this.banners.shift();
    this.speech.push({ text, voice: 'whisper' });
  }
  hurtPlayer(q: number, fromX: number, fromY: number) {
    const p = this.player;
    if (p.invT > 0 || this.cut || p.hp <= 0) return;
    q = Math.max(1, Math.round(q));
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
    // the Power Island: every enemy has 3x health
    const hp = (captain ? 70 + this.tier * 12 : 10 + this.tier * 4) * HEALTH_X;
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
    for (let i = 0; i < 18; i++) this.spawnWild(true);
  }
  private spawnWild(anywhere = false) {
    const safe = PLACES.filter((p) => p.kind === 'village' || p.kind === 'camp');
    for (let i = 0; i < 30; i++) {
      const tx = 10 + Math.floor(this.r() * (W - 20)), ty = 10 + Math.floor(this.r() * (H - 20));
      const x = tx * T + 16, y = ty * T + 16;
      if (!this.world.free(x, y, 12)) continue;
      if (Math.hypot(tx - CX, ty - CY) < ARENA_OUT + 8) continue;
      if (safe.some((p) => Math.hypot(tx - p.tx, ty - p.ty) < p.r + 10)) continue;
      const cr = this.world.place('crash');
      if (Math.hypot(tx - cr.tx, ty - cr.ty) < 26) continue;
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
      if (this.world.free(nx, ny, 11) && this.inArena(nx, ny)) {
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
        this.banner('The Knight Captain is beaten! Go back to Warden Sora.', '#9dffb0');
        sfx.quest();
      }
    }
    this.totalKills++;
    this.killsSinceTier++;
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
    const p = this.world.place('obsidian');
    this.spawnKnight(p.tx * T + 16, p.ty * T + 16 + 40, 'obsidian', true);
    this.fillCamp('obsidian', 5);
  }
  private spawnQuestItems(q: QuestDef) {
    if (q.kind === 'collect') {
      const g = this.world.place('meadow');
      const need = (q.count ?? 6) - this.quests[q.id].p + 2;
      for (let i = 0; i < need; i++) {
        const s = this.randomFree(g.tx * T + 16, g.ty * T + 16, 9 * T);
        if (s) this.drops.push({ id: this.nextId++, x: s.x, y: s.y, kind: 'petal', life: Infinity });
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
        this.dialog = { who: q.captive!, text: `You saved me! I'll walk home to Emberfall right now. Tell ${q.giver} I'm OK!`, buttons: [{ label: 'Go home!', act: () => {} }] };
      });
    }
    for (const b of this.world.boxes) {
      if (b.kind !== 'vent' || this.vents.has(b.place)) continue;
      consider(b.x + b.w / 2, b.y + b.h / 2, 80, this.quests.vents.s === 'active' ? 'seal the gloom vent' : 'look at the gloom vent', () => {
        if (this.quests.vents.s !== 'active') {
          this.dialog = { who: 'Gloom vent', text: 'Dark gloom bubbles up out of a crack in the ground. Maybe someone in Stonebrook knows what to do about it.', buttons: [{ label: 'OK', act: () => {} }] };
          return;
        }
        this.sealVent(b.place, b.x + b.w / 2, b.y + b.h / 2);
      });
    }
    if (!this.flags.gloomRisen && !this.bossActive)
      consider(GATE_SPOT.x, GATE_SPOT.y, 130, 'look at the coliseum gate', () => {
        this.dialog = {
          who: 'The coliseum', text: `A wall of gloom blocks the gate. Something huge is breathing on the other side… (Finish all ${QUESTS.length} quests to open it. You have done ${this.questsDone()}.)`,
          buttons: [{ label: 'OK', act: () => {} }],
        };
      });
    const c = this.world.crash;
    consider(c.shipX - 7 * T, c.shipY, 130, 'look at your ship', () => {
      this.dialog = {
        who: 'Your ship', text: 'Your ship sank just off the beach. Only the top of the mast still sticks out of the water. Looks like you live here now.',
        buttons: [{ label: 'OK', act: () => {} }],
      };
    });
    return best;
  }
  private sealVent(id: string, x: number, y: number) {
    this.vents.add(id);
    const p = this.player;
    p.face = Math.atan2(y - p.y, x - p.x);
    p.swingT = 0.22;
    sfx.swing();
    sfx.burst();
    this.flash = Math.max(this.flash, 0.25);
    this.burst(x, y - 10, '#ffffff', 26, 220, 4);
    this.burst(x, y - 10, '#ffd34a', 14, 160, 4);
    const st = this.quests.vents;
    st.p = this.vents.size;
    if (st.p >= 3) {
      st.s = 'ready';
      sfx.quest();
      this.banner('All three gloom vents are sealed! Go back to Elder Maro.', '#9dffb0');
    } else this.banner(`Gloom vent sealed (${st.p}/3)`);
  }

  private talk(n: Npc) {
    const q = n.quest;
    const ok = (text: string) => (this.dialog = { who: n.name, text, buttons: [{ label: 'OK', act: () => {} }] });
    if (!q) {
      ok(n.line ?? 'Hello!');
      return;
    }
    const st = this.quests[q.id];
    if (st.s === 'avail') {
      this.dialog = {
        who: n.name, text: q.ask,
        buttons: [{ label: "I'll help!", act: () => this.accept(q) }, { label: 'Not now', act: () => {} }],
      };
    } else if (st.s === 'active') ok(this.reminder(q));
    else if (st.s === 'ready') this.finishQuest(n, q);
    else ok(this.flags.gloomRisen && !this.flags.wins ? 'The gloom wall at the coliseum is gone! Be careful in there.' : 'Thank you again, friend!');
  }
  private finishQuest(n: Npc, q: QuestDef) {
    this.complete(q);
    const last = this.questsDone() === QUESTS.length;
    this.dialog = {
      who: n.name, text: q.thanks + (last ? ' …Wait. Your sword is glowing. Is it… talking?' : ''),
      buttons: [{ label: last ? '…?' : 'Thanks!', act: () => {
        if (last && !this.flags.gloomRisen) this.startCut('rise');
      } }],
    };
  }
  private reminder(q: QuestDef) {
    const st = this.quests[q.id];
    switch (q.kind) {
      case 'rescue': return `Please hurry! ${q.captive} is in a cage at ${this.world.place(q.target!).name}. Check your map (M).`;
      case 'clear': return `There are still ${this.campAlive(q.target!)} knights at ${this.world.place(q.target!).name}.`;
      case 'collect': return `You have ${st.p} of 6 sunpetals. Look in the Sunpetal Meadow, south-east of the coliseum.`;
      case 'vents': return `You have sealed ${st.p} of 3 gloom vents. Look for them on your map (M).`;
      case 'captain': return 'The Captain is at Obsidian Fort, far to the south. Be careful!';
    }
  }

  // ---------- weapons ----------
  removeWeapon(id: number) {
    const p = this.player;
    p.weapons = p.weapons.filter((w) => w.id !== id);
    if (p.sword === id) p.sword = this.bestId('sword');
    if (p.bow === id) p.bow = this.bestId('bow');
  }
  bestId(kind: 'sword' | 'bow') {
    let best: Weapon | null = null;
    for (const w of this.player.weapons) {
      if (w.kind !== kind) continue;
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
      this.banner(`The Master Sword lost its power! It will come back in ${MASTER_REST / 60} minutes.`, '#cfe8ff');
      this.samuel('Phew… I need a rest. Use another weapon for a bit!');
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
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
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
        if (d < reach + 58 * BOSS_SCALE && angDiff(Math.atan2(b.y - p.y, b.x - p.x), p.face) < 1.3) {
          this.hitBoss(this.swordDmg(w), !!w?.master && (w.weakUntil ?? 0) <= this.time);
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
          this.puddles.push({ x: pr.x, y: pr.y, r: 50, life: 9 });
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
        if (pr.life > 0 && this.boss && this.bossActive && this.boss.alpha > 0.5 && Math.hypot(this.boss.x - pr.x, this.boss.y - pr.y) < 60 * BOSS_SCALE) {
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
      case 'petal': return 'a sunpetal';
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
      if (d.kind === 'petal' && this.quests.petals.s !== 'active') continue;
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
      } else if (d.kind === 'petal') {
        const st = this.quests.petals;
        if (st.s !== 'active') continue;
        st.p++;
        if (st.p >= 6) {
          st.s = 'ready';
          sfx.quest();
          this.banner("6 sunpetals! Go back to Ivy at Hermit's Camp.", '#9dffb0');
          this.drops = this.drops.filter((o) => o.kind !== 'petal');
        } else this.banner(`Sunpetals ${st.p}/6`);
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
        this.parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, life: 0.35, max: 0.35, color: i % 2 ? '#ffffff' : '#ffe9a0', size: 4 });
      }
      this.flash = Math.max(this.flash, 0.15);
    }
    if (b.phase === 1 && b.hp <= b.maxHp / 2 && b.hp > 0) {
      b.phase = 2;
      sfx.roar();
      this.cam.shake = 14;
      this.say('ENOUGH! Now you will see my REAL power!');
      this.samuel("He's angry now. He'll be faster. Stay sharp!");
    }
    if (b.hp <= 0) {
      b.hp = 0;
      this.projs = [];
      this.startCut('finale');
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
    const dmg = b.phase === 1 ? 6 : 8;
    if (Math.random() < 0.3) this.gloom(b.x, b.y, 1, 50, 40);
    if (d < 62 * BOSS_SCALE) this.hurtPlayer(dmg, b.x, b.y);
    const fast = b.phase === 2 ? 1.3 : 1;
    switch (b.state) {
      case 'idle': {
        // drift toward the hero, keeping some distance
        const want = 210;
        const tx = p.x - Math.cos(toP) * want, ty = p.y - Math.sin(toP) * want;
        const a = Math.atan2(ty - b.y, tx - b.x);
        const sp = d > 500 ? 220 : 105;
        b.x += Math.cos(a) * sp * dt * fast;
        b.y += Math.sin(a) * sp * dt * fast;
        b.face = toP;
        if (b.t <= 0) {
          const roll = Math.random();
          const warriors = this.knights.filter((k) => k.weak).length;
          if (d < 130 * BOSS_SCALE) b.state = Math.random() < 0.5 ? 'swipe' : 'tail';
          else if (d < 280 && roll < 0.3) b.state = 'bite';
          else if (d < 260 && roll < 0.45) b.state = 'tail';
          else if (roll < 0.62) b.state = 'breath';
          else if (roll < 0.72) b.state = 'charge';
          else if (roll < 0.82) b.state = 'pools';
          else if (roll < 0.92 || warriors >= 5) b.state = 'spit';
          else b.state = 'summon';
          b.t = {
            idle: 0, breath: 1.6, charge: 0.9, swipe: 0.55, pools: 1.4, spit: 1.0, summon: 1.0, tail: 0.85, bite: 0.6,
          }[b.state];
          b.shots = 0;
          if (b.state === 'charge' || b.state === 'swipe' || b.state === 'bite') sfx.roar();
          if (b.state === 'tail') sfx.growl();
        }
        break;
      }
      case 'breath': {
        b.face = toP;
        const total = b.phase === 1 ? 9 : 13;
        const due = Math.floor((1 - b.t / 1.6) * total);
        while (b.shots < due) {
          const a = toP + (b.shots / (total - 1) - 0.5) * 1.1;
          const hx = b.x + Math.cos(b.face) * 60, hy = b.y + Math.sin(b.face) * 60;
          this.projs.push({ x: hx, y: hy, vx: Math.cos(a) * 290, vy: Math.sin(a) * 290, dmg, from: 'boss', life: 2.6, kind: 'fire', r: 11 });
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
            b.vx = Math.cos(toP) * 600 * fast;
            b.vy = Math.sin(toP) * 600 * fast;
            b.t = 0.9;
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
          const n = b.phase === 1 ? 5 : 8;
          for (let i = 0; i < n; i++) {
            const a = this.r() * Math.PI * 2, rr = i === 0 ? 0 : 40 + this.r() * 160;
            const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr;
            if (Math.hypot(x - CENTER_X, y - CENTER_Y) < ARENA_R) this.projs.push({ x, y, vx: 0, vy: 0, dmg, from: 'boss', life: 1.1, kind: 'pool', r: 54 });
          }
        }
        if (b.t <= 0) this.bossRest(b);
        break;
      }
      case 'spit': {
        b.face = toP;
        if (b.shots === 0 && b.t < 0.6) {
          b.shots = 1;
          const n = b.phase === 1 ? 4 : 6;
          const hx = b.x + Math.cos(b.face) * 80, hy = b.y - 20 + Math.sin(b.face) * 80;
          for (let i = 0; i < n; i++) {
            const a = this.r() * Math.PI * 2, rr = i === 0 ? 0 : 50 + this.r() * 170;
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
          const n = b.phase === 1 ? 3 : 4;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + this.r();
            const x = b.x + Math.cos(a) * 120, y = b.y + Math.sin(a) * 120;
            if (Math.hypot(x - CENTER_X, y - CENTER_Y) > ARENA_R - 20 || !this.world.free(x, y, 11)) continue;
            const k = this.spawnKnight(x, y, 'boss');
            k.weak = true;
            k.hp = k.maxHp = 6 * HEALTH_X;
            k.weapon.dmg = randInt(this.r, 2, 5);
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
        // the claw
        if (b.t <= 0) {
          if (d < 140 * BOSS_SCALE) this.hurtPlayer(dmg + 2, b.x, b.y);
          this.burst(b.x, b.y, '#b050ff', 20, 260);
          this.cam.shake = 8;
          this.bossRest(b);
        }
        break;
      }
      case 'tail': {
        // wind up (tail glows), then spin all the way round: the tail whips everything close by
        if (b.shots === 0) {
          if (b.t <= 0) {
            b.shots = 1;
            b.t = 0.45;
            sfx.swing();
            sfx.roar();
          }
        } else {
          const f = 1 - Math.max(0, b.t) / 0.45;
          b.spin = f * Math.PI * 2;
          // the tail tip is behind the body: is the hero inside the swept ring?
          if (d < 230 * BOSS_SCALE && d > 40) {
            const tailA = b.face + Math.PI + b.spin;
            if (angDiff(toP, tailA) < 0.6) this.hurtPlayer(dmg + 4, b.x, b.y);
          }
          if (this.r() < 0.6) this.burst(b.x + Math.cos(b.face + Math.PI + b.spin) * 150 * BOSS_SCALE, b.y + Math.sin(b.face + Math.PI + b.spin) * 150 * BOSS_SCALE, '#9a1830', 2, 80);
          if (b.t <= 0) {
            b.spin = 0;
            this.cam.shake = 7;
            this.bossRest(b);
          }
        }
        break;
      }
      case 'bite': {
        // pull the head back, then snap forward
        if (b.shots === 0) {
          b.face = toP;
          b.lunge = -0.25 * (1 - b.t / 0.6);
          if (b.t <= 0) {
            b.shots = 1;
            b.t = 0.35;
            b.vx = Math.cos(b.face) * 520 * fast;
            b.vy = Math.sin(b.face) * 520 * fast;
          }
        } else {
          const f = 1 - Math.max(0, b.t) / 0.35;
          b.lunge = Math.sin(f * Math.PI);
          b.x += b.vx * dt * (1 - f);
          b.y += b.vy * dt * (1 - f);
          const hr = (110 + b.lunge * 40) * BOSS_SCALE;
          const hx = b.x + Math.cos(b.face) * hr, hy = b.y - 20 + Math.sin(b.face) * hr;
          if (Math.hypot(p.x - hx, p.y - 14 - hy) < 46) this.hurtPlayer(dmg + 6, hx, hy);
          if (b.t <= 0) {
            b.lunge = 0;
            sfx.chop();
            this.bossRest(b);
          }
        }
        break;
      }
    }
    // taunts in a deep growly voice
    this.tauntT -= dt;
    if (this.tauntT <= 0) {
      this.tauntT = 9 + Math.random() * 7;
      const lines = ["You can't defeat me!", 'I am GLOOMANDO!', 'The Lost Islands are MINE!', 'The gloom never ends!', 'Run, little hero, run!', 'Samuel lost. So will you!', 'Seven hundred years I waited!'];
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
    this.bossLine = { text, who: 'Gloomando', t: 3.4 };
    this.speech.push({ text, voice: 'deep' });
    sfx.growl();
  }
  private updatePuddles(dt: number) {
    const p = this.player;
    for (const pd of this.puddles) {
      pd.life -= dt;
      if (Math.hypot(p.x - pd.x, (p.y - pd.y) * 1.4) < pd.r) this.hurtPlayer(3, p.x, p.y + 1);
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
    b.t = (b.phase === 1 ? 1.3 : 0.8) + Math.random() * 0.6;
    b.shots = 0;
    b.spin = 0;
    b.lunge = 0;
  }
  private syncEntrance() {
    const want = this.bossActive || !this.flags.gloomRisen;
    if (want !== this.entranceClosed) this.setEntrance(want);
  }
  private setEntrance(closed: boolean) {
    this.entranceClosed = closed;
    for (let x = CX + ARENA_IN - 1; x <= CX + ARENA_OUT; x++)
      for (let y = CY - GATE; y <= CY + GATE; y++) if (Math.hypot(x - CX, y - CY) >= ARENA_IN) this.world.solid[y * W + x] = closed ? 1 : 0;
  }

  // ---------- cutscenes ----------
  startCut(kind: CutKind) {
    const p = this.player;
    const c: Cut = { kind, t: 0, dur: 1, fired: new Set(), flying: [], sx: p.x, sy: p.y };
    p.drawT = 0;
    p.moving = false;
    this.dialog = null;
    this.showMap = false;
    switch (kind) {
      case 'intro': c.dur = 25; break;
      case 'ambush': {
        // the dragon forms in front of you
        const a = p.face;
        let bx = p.x + Math.cos(a) * 170, by = p.y + Math.sin(a) * 170;
        if (!this.world.free(bx, by, 20)) {
          bx = p.x;
          by = p.y - 170;
        }
        c.sx = bx;
        c.sy = by;
        p.face = Math.atan2(by - p.y, bx - p.x);
        this.knights = this.knights.filter((k) => Math.hypot(k.x - p.x, k.y - p.y) > 700);
        c.dur = 10.5;
        break;
      }
      case 'samuel': {
        // the Power Stone lies in the gloom puddle where the dragon fell; stand a few steps from it
        const pd = this.bigPuddle ?? { x: p.x, y: p.y - 120, a: 1 };
        this.bigPuddle = pd;
        // you need an open spot next to the puddle, with nothing in the way, so you can be seen walking to the stone
        const open = (x: number, y: number) => this.world.free(x, y, 26) && this.world.free(x, y - 20, 26);
        const clearWalk = (x: number, y: number) => open(x, y) && this.world.free((x + pd.x) / 2, (y + pd.y) / 2, 16);
        if (!open(pd.x, pd.y)) {
          // the puddle landed among trees: it spreads to the nearest open ground
          for (let r = 60; r < 600 && !open(pd.x, pd.y); r += 40)
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * Math.PI * 2, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
              if (open(x, y)) {
                pd.x = x;
                pd.y = y;
                break;
              }
            }
        }
        if (Math.hypot(p.x - pd.x, p.y - pd.y) > 160 || !clearWalk(p.x, p.y)) {
          let best: { x: number; y: number } | null = null;
          for (let i = 0; i < 12 && !best; i++) {
            const a = Math.PI / 2 + (i / 12) * Math.PI * 2, x = pd.x + Math.cos(a) * 120, y = pd.y + Math.sin(a) * 120;
            if (clearWalk(x, y)) best = { x, y };
          }
          p.x = best?.x ?? pd.x;
          p.y = best?.y ?? pd.y + 120;
        }
        c.sx = p.x;
        c.sy = p.y;
        this.stone = { x: pd.x, y: pd.y };
        this.knights = this.knights.filter((k) => Math.hypot(k.x - p.x, k.y - p.y) > 700);
        p.face = Math.PI / 2;
        c.dur = SAMUEL_DUR;
        break;
      }
      case 'rise': c.dur = 9; break;
      case 'forming': {
        p.x = CENTER_X + 13 * T;
        p.y = CENTER_Y;
        p.face = Math.PI;
        this.knights = this.knights.filter((k) => Math.hypot(k.x - CENTER_X, k.y - CENTER_Y) > ARENA_OUT * T + 300);
        if (!this.flags.treesTaken) {
          for (const i of this.world.treesNearCenter(TREES_TAKEN)) c.flying.push({ i, delay: 3 + Math.random() * 8 });
          for (const f of c.flying) this.world.removeTree(f.i);
          this.flags.treesTaken = true;
        }
        c.dur = 29;
        break;
      }
      case 'finale':
        this.clearFightStuff();
        c.dur = 21;
        this.gloomCloud = { x: this.boss!.x, y: this.boss!.y, a: 1, r: 70 };
        break;
      case 'faint': c.dur = 2.6; break;
    }
    this.cut = c;
  }
  skipCut() {
    // a click or Space in the first second doesn't count, so a last swing can't skip a cutscene by accident
    if (this.cut && this.cut.t > 1) this.endCut();
  }
  private once(c: Cut, key: string, at: number) {
    if (c.t >= at && !c.fired.has(key)) {
      c.fired.add(key);
      return true;
    }
    return false;
  }
  /** Speak each line of a script once, when its time comes. */
  private lines(c: Cut, list: Line[]) {
    list.forEach((l, i) => {
      if (l.voice && this.once(c, `line${i}`, l.at)) {
        this.speech.push({ text: l.text.replace(/…/g, '...'), voice: l.voice });
        if (l.voice === 'deep') sfx.growl();
      }
    });
  }
  private updateCut(dt: number) {
    const c = this.cut!;
    c.t += dt;
    const p = this.player;
    const camTo = (x: number, y: number, k = 3) => {
      this.cam.x += (x - this.cam.x) * Math.min(1, dt * k);
      this.cam.y += (y - this.cam.y) * Math.min(1, dt * k);
    };
    const zoomTo = (z: number, k = 2) => {
      this.zoom += (z - this.zoom) * Math.min(1, dt * k);
    };
    switch (c.kind) {
      case 'intro':
        if (this.once(c, 'bub', 5)) sfx.drain();
        if (this.once(c, 'rise', 8)) sfx.growl();
        if (this.once(c, 'throw', 10)) sfx.roar();
        if (this.once(c, 'strike', 11.3)) {
          sfx.swing();
          sfx.burst();
        }
        if (this.once(c, 'crack', 13)) sfx.break();
        if (this.once(c, 'jump', 19.5)) sfx.pickup();
        if (this.once(c, 'sink', 21)) sfx.crash();
        break;
      case 'ambush': {
        camTo((p.x + c.sx) / 2, (p.y + c.sy) / 2, 2);
        if (c.t < 3) {
          this.gloom(c.sx, c.sy, 4, 20 + c.t * 25, 140);
          this.cam.shake = Math.max(this.cam.shake, 4);
        }
        if (this.once(c, 'r0', 0.2)) sfx.growl();
        if (this.once(c, 'form', 3)) {
          this.boss = { x: c.sx, y: c.sy, hp: 1, maxHp: 1, phase: 1, state: 'idle', t: 9, face: Math.atan2(p.y - c.sy, p.x - c.sx), vx: 0, vy: 0, shots: 0, hitT: 0, alpha: 0, spin: 0, lunge: 0 };
          sfx.roar();
          this.cam.shake = 10;
          this.gloom(c.sx, c.sy, 30, 80, 120);
        }
        const b = this.boss;
        if (b) {
          b.hitT -= dt;
          if (c.t < 4.2) b.alpha = Math.min(1, (c.t - 3) / 0.6);
          b.face = Math.atan2(p.y - b.y, p.x - b.x);
          if (c.t > 4.5 && c.t < 6) {
            // the claw comes at you
            b.state = 'swipe';
            const f = (c.t - 4.5) / 1.5;
            b.x = lerp(c.sx, (c.sx + p.x) / 2, f * f);
            b.y = lerp(c.sy, (c.sy + p.y) / 2, f * f);
          }
          if (this.once(c, 'strike', 6)) {
            b.state = 'idle';
            b.hitT = 0.4;
            p.swingT = 0.22;
            sfx.swing();
            sfx.burst();
            sfx.hit();
            this.flash = 0.5;
            this.cam.shake = 12;
            for (let i = 0; i < 26; i++) {
              const a = (i / 26) * Math.PI * 2;
              this.parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, life: 0.5, max: 0.5, color: i % 2 ? '#fff' : '#bfe8ff', size: 5 });
            }
          }
          if (c.t > 6.4) {
            b.alpha = Math.max(0, 1 - (c.t - 6.4) / 1.6);
            if (!this.bigPuddle) this.bigPuddle = { x: b.x, y: b.y + 20, a: 0 };
            this.bigPuddle.a = Math.min(1, (c.t - 6.4) / 1.4);
            if (this.r() < 0.5) this.gloom(b.x, b.y, 2, 50, 20);
          }
          if (this.once(c, 'splash', 7.2)) sfx.fell();
        }
        break;
      }
      case 'samuel': {
        this.lines(c, SAMUEL_LINES);
        const pd = this.bigPuddle;
        // zoom in on your hands, then out again for the sword and the stone
        if (c.t < 7) zoomTo(2.3, 2);
        else if (c.t < 19.5) zoomTo(1.5, 1.5);
        else if (c.t < 27) zoomTo(2.2, 1.5);
        else if (c.t < 51.5) zoomTo(1.4, 1);
        else zoomTo(1.6, 1.5);
        camTo(p.x, p.y - 26, 3);
        if (c.t < 3) p.face = Math.PI / 2;
        else if (c.t < 16) p.face = Math.PI / 2 + Math.sin(c.t * 0.7) * 0.4;
        else if (c.t < 19.5) p.face = Math.PI / 2 + Math.sin(c.t * 5) * 1.6; // looking around: who said that?
        else p.face = Math.PI / 2;
        if (this.once(c, 'what', 16)) sfx.alert();
        // walk to the stone and pick it up
        if (pd && c.t > 55.5 && c.t < STONE_PICK) {
          const a = Math.atan2(pd.y - p.y, pd.x - p.x);
          if (Math.hypot(pd.x - p.x, pd.y - p.y) > 26) {
            p.x += Math.cos(a) * 110 * dt;
            p.y += Math.sin(a) * 110 * dt;
            p.walkT += dt;
            p.moving = true;
            p.face = a;
          }
        }
        if (this.once(c, 'pick', STONE_PICK)) {
          p.moving = false;
          this.stone = null;
          sfx.pickup();
          this.burst(p.x, p.y - 20, '#ffd34a', 16, 120);
        }
        if (c.t > STONE_PICK && pd) pd.a = Math.max(0, pd.a - dt * 0.4); // the puddle dries up
        if (this.once(c, 'set', STONE_SET)) {
          this.flags.stoneSet = true;
          sfx.pull();
          sfx.burst();
          this.flash = 0.9;
          this.cam.shake = 6;
          this.burst(p.x, p.y - 50, '#ffffff', 40, 260, 4);
          this.burst(p.x, p.y - 50, '#ffd34a', 30, 200, 4);
        }
        // the Master Sword glows: really bright, then brighter, fades, and gets brighter again while Samuel talks
        if (c.t < 60) this.swordGlow = c.t > 58 ? (c.t - 58) * 0.3 : 0;
        else if (c.t < STONE_SET) this.swordGlow = 0.6;
        else if (c.t < 63.5) this.swordGlow = 2;
        else if (c.t < 67) this.swordGlow = lerp(1.2, 2.2, (c.t - 63.5) / 3.5);
        else if (c.t < 70.5) this.swordGlow = lerp(2.2, 0.3, (c.t - 67) / 3.5);
        else this.swordGlow = lerp(0.3, 2, (c.t - 70.5) / 3.5);
        break;
      }
      case 'rise': {
        this.lines(c, RISE_LINES);
        if (c.t < 7.5) camTo(GATE_SPOT.x, GATE_SPOT.y, 1.2);
        else camTo(p.x, p.y, 3);
        if (c.t > 3 && c.t < 6.5) {
          for (let i = 0; i < 4; i++) this.gloom(GATE_SPOT.x - T + this.r() * 2 * T, GATE_SPOT.y + (this.r() - 0.5) * (GATE * 2 + 1) * T, 1, 6, 120);
          this.cam.shake = Math.max(this.cam.shake, 2);
        }
        if (this.once(c, 'open', 4.5)) {
          this.flags.gloomRisen = true;
          sfx.burst();
        }
        break;
      }
      case 'forming': {
        this.lines(c, FORMING_LINES);
        camTo(CENTER_X + 4 * T, CENTER_Y + 20, 2);
        if (c.t < 13) {
          const rate = c.t < 3 ? 6 : 3;
          this.gloom(CENTER_X, CENTER_Y, rate, c.t < 3 ? 60 + c.t * 50 : 40, c.t < 3 ? 220 : 60);
          this.cam.shake = Math.max(this.cam.shake, c.t < 3 ? 6 : 2);
        }
        if (this.once(c, 'r0', 0.3)) sfx.roar();
        if (this.once(c, 'black', 13)) sfx.crash();
        if (this.once(c, 'reveal', 14)) {
          this.spawnBoss();
          this.boss!.alpha = 1;
          sfx.roar();
          this.cam.shake = 12;
        }
        if (this.boss) this.boss.face = Math.atan2(p.y - this.boss.y, p.x - this.boss.x);
        if (this.once(c, 'r1', 24.6)) {
          sfx.roar();
          sfx.roar();
          this.cam.shake = 16;
          this.gloom(CENTER_X, CENTER_Y, 30, 120, 160);
        }
        break;
      }
      case 'finale': {
        this.lines(c, FINALE_LINES);
        const g = this.gloomCloud;
        camTo(p.x, p.y - 30, 2);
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
          this.flash = 0.6;
          this.swordGlow = 2;
          if (g)
            for (let i = 0; i < 30; i++) {
              const a = (i / 30) * Math.PI * 2;
              this.parts.push({ x: g.x, y: g.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, life: 0.5, max: 0.5, color: i % 2 ? '#fff' : '#ffe9a0', size: 5 });
            }
        }
        this.swordGlow = Math.max(0, this.swordGlow - dt * 0.5);
        if (this.once(c, 'gone', 8)) {
          this.gloomCloud = null;
          this.boss = null;
          sfx.quest();
        }
        if (this.once(c, 'win', 17)) sfx.win();
        break;
      }
      case 'faint':
        break;
    }
    if (c.kind !== 'samuel') zoomTo(1, 3);
    if (c.t >= c.dur) this.endCut();
  }
  private spawnBoss() {
    this.boss = {
      x: CENTER_X, y: CENTER_Y, hp: BOSS_HP, maxHp: BOSS_HP, phase: 1, state: 'idle', t: 2, face: 0, vx: 0, vy: 0, shots: 0, hitT: 0, alpha: 1, spin: 0, lunge: 0,
    };
  }
  private endCut() {
    const c = this.cut!;
    this.cut = null;
    const p = this.player;
    p.moving = false;
    this.zoom = 1;
    switch (c.kind) {
      case 'intro':
        this.flags.introSeen = true;
        this.storyT = 0;
        this.banner('You made it to a new island! Look around. (M = map)', '#ffe27a');
        break;
      case 'ambush':
        this.flags.ambushSeen = true;
        this.storyT = 0;
        this.boss = null;
        if (!this.bigPuddle) this.bigPuddle = { x: c.sx, y: c.sy + 20, a: 1 };
        this.bigPuddle.a = 1;
        this.cam.x = p.x;
        this.cam.y = p.y;
        break;
      case 'samuel':
        this.flags.samuelSeen = true;
        this.flags.stoneSet = true;
        this.stone = null;
        this.bigPuddle = null;
        this.swordGlow = 0;
        this.storyT = 0;
        p.hp = p.maxHearts * 4;
        this.cam.x = p.x;
        this.cam.y = p.y;
        this.samuel(`Help the islanders with their ${QUESTS.length} quests. Then go to the coliseum.`);
        break;
      case 'rise':
        this.flags.gloomRisen = true;
        this.cam.x = p.x;
        this.cam.y = p.y;
        this.banner('The coliseum gate is open! Go to the middle of the island.', '#e0b0ff');
        break;
      case 'forming': {
        if (!this.boss) this.spawnBoss();
        this.boss!.alpha = 1;
        this.bossActive = true;
        this.setEntrance(true);
        p.x = CENTER_X + 11 * T;
        p.y = CENTER_Y;
        this.banner('GLOOMANDO! Fight!', '#ff9ab0');
        break;
      }
      case 'finale':
        this.winPending = true;
        this.boss = null;
        this.gloomCloud = null;
        this.swordGlow = 0;
        break;
      case 'faint':
        this.respawn();
        break;
    }
  }

  /** After "You win": go back to right before the coliseum. */
  afterWin() {
    this.winPending = false;
    this.flags.wins++;
    this.leaveFight();
    this.banner('You can fight Gloomando again any time: walk into the coliseum.', '#e0b0ff');
  }
  private leaveFight() {
    const p = this.player;
    this.bossActive = false;
    this.boss = null;
    this.clearFightStuff();
    this.setEntrance(false);
    p.x = BEFORE_FIGHT.x;
    p.y = BEFORE_FIGHT.y;
    p.face = Math.PI;
    p.hp = p.maxHearts * 4;
    p.invT = 2;
    this.cam.x = p.x;
    this.cam.y = p.y;
  }
  private respawn() {
    const p = this.player;
    if (this.bossActive) {
      this.leaveFight();
      this.banner('You were knocked out! Walk into the coliseum to try again.', '#ffb0a0');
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
      if (wild < 20) this.spawnWild();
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

    // gloom bubbles out of the open vents and the puddle the dragon fell into
    for (const b of this.world.boxes)
      if (b.kind === 'vent' && !this.vents.has(b.place) && Math.hypot(b.x - p.x, b.y - p.y) < 1000 && this.r() < 0.3) this.gloom(b.x + b.w / 2, b.y + b.h / 2, 1, 16, 70);
    if (this.bigPuddle && this.r() < 0.15) this.gloom(this.bigPuddle.x, this.bigPuddle.y, 1, 30, 30);
    if (!this.flags.gloomRisen && Math.hypot(p.x - GATE_SPOT.x, p.y - GATE_SPOT.y) < 900 && this.r() < 0.4) this.gloom(GATE_SPOT.x, GATE_SPOT.y + (this.r() - 0.5) * (GATE * 2 + 1) * T, 1, 10, 50);

    // the story: 30 seconds after landing the dragon forms; 10 seconds after that, Samuel speaks
    this.storyT += dt;
    if (this.flags.introSeen && !this.flags.ambushSeen && this.storyT >= AMBUSH_AFTER) this.startCut('ambush');
    else if (this.flags.ambushSeen && !this.flags.samuelSeen && this.storyT >= SAMUEL_AFTER) this.startCut('samuel');

    // walking into the coliseum starts the fight
    const dc = Math.hypot(p.x - CENTER_X, p.y - CENTER_Y);
    if (this.flags.gloomRisen && !this.bossActive && !this.cut && dc < ARENA_IN * T - 20) this.startCut('forming');
    this.syncEntrance();
    this.updatePuddles(dt);
    this.updateSurge(dt);

    if (p.hp <= 0) this.startCut('faint');

    // camera
    this.cam.x += (p.x - this.cam.x) * Math.min(1, dt * 6);
    this.cam.y += (p.y - 20 - this.cam.y) * Math.min(1, dt * 6);
  }

  // ---------- the Red Gloom (Tim's page) ----------
  /** 0 to 1: how red the world is right now. */
  surgeAmt() {
    const sg = this.surge;
    if (!sg) return 0;
    let a: number;
    if (sg.t < SURGE_RUMBLE) a = (sg.t / SURGE_RUMBLE) * 0.25;
    else a = Math.min(1, 0.25 + ((sg.t - SURGE_RUMBLE) / SURGE_RISE) * 0.75);
    if (sg.ending) a *= Math.max(0, 1 - sg.endT / SURGE_FADE);
    return a;
  }

  private startSurge() {
    this.surge = { t: 0, ending: false, endT: 0 };
    this.geyserT = 0;
    this.banner('⚠ The ground is shaking…', '#ff9ab8');
    sfx.growl();
  }

  private endSurge() {
    if (!this.surge || this.surge.ending) return;
    this.surge.ending = true;
    this.surge.endT = 0;
    this.banner('The Red Gloom sinks back into the ground…', '#ffc0d0');
  }

  private updateSurge(dt: number) {
    const p = this.player;
    for (const gy of this.geysers) {
      const was = gy.t;
      gy.t += dt;
      if (was < GEYSER_WARN && gy.t >= GEYSER_WARN) {
        // it bursts
        this.cam.shake = Math.max(this.cam.shake, gy.big ? 10 : 4);
        if (Math.hypot(p.x - gy.x, p.y - gy.y) < 700) sfx.break();
        this.redGloom(gy.x, gy.y, gy.big ? 26 : 14, gy.big ? 26 : 14, gy.big ? 220 : 160);
        this.burst(gy.x, gy.y, '#ff4d8a', gy.big ? 18 : 10, 220, 4);
      }
      if (gy.t >= GEYSER_WARN && gy.t < GEYSER_WARN + GEYSER_BURST) {
        if (this.r() < 0.7) this.redGloom(gy.x, gy.y, 2, gy.big ? 20 : 10, 200);
        if (!gy.hit && Math.hypot(p.x - gy.x, p.y - gy.y) < (gy.big ? 46 : 32)) {
          gy.hit = true;
          this.hurtPlayer(gy.big ? 2 : 1, gy.x, gy.y);
        }
      }
    }
    this.geysers = this.geysers.filter((gy) => gy.t < GEYSER_WARN + GEYSER_BURST + GEYSER_LINGER);

    const sg = this.surge;
    if (!sg) {
      // counts down only during free play, never in the dragon fight
      if (this.flags.samuelSeen && !this.bossActive) {
        this.surgeWait -= dt;
        if (this.surgeWait <= 0) this.startSurge();
      }
      return;
    }
    const before = sg.t;
    sg.t += dt;
    if (sg.ending) sg.endT += dt;
    if (this.bossActive) this.endSurge();
    if (sg.ending && sg.endT >= SURGE_FADE) {
      this.surge = null;
      this.surgeWait = SURGE_EVERY[0] + this.r() * (SURGE_EVERY[1] - SURGE_EVERY[0]);
      return;
    }
    if (!sg.ending && sg.t >= SURGE_LEN) this.endSurge();

    // the rumble before it comes
    if (sg.t < SURGE_RUMBLE) this.cam.shake = Math.max(this.cam.shake, 2 + sg.t * 1.5);
    if (before < SURGE_RUMBLE && sg.t >= SURGE_RUMBLE) {
      this.banner('THE RED GLOOM RISES!', '#ff3060');
      this.flash = 0.35;
      this.cam.shake = 16;
      sfx.roar();
      this.samuel('The gloom… it is coming out of the ground. Everywhere! Keep moving!');
    }
    const amt = this.surgeAmt();
    if (sg.t < SURGE_RUMBLE || amt <= 0.05) return;

    // rumbling thunder now and then
    if (!sg.ending && this.r() < dt * 0.35) {
      sfx.thunder();
      this.cam.shake = Math.max(this.cam.shake, 8);
    }
    // gloom seeping up out of every bit of ground (and bubbling in the water) around you
    const seep = Math.round(amt * 7);
    for (let i = 0; i < seep; i++) {
      const a = this.r() * Math.PI * 2, d = 40 + Math.sqrt(this.r()) * 680;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      const t = this.world.tile(tx, ty);
      if (t === DEEP || t === SHALLOW) {
        if (this.r() < 0.5) this.parts.push({ x, y, vx: 0, vy: -10, life: 0.6 + this.r() * 0.5, max: 1.1, color: this.r() < 0.5 ? '#ff69b4' : '#ff2050', size: 3 + this.r() * 4, gloom: true });
      } else this.redGloom(x, y, 1, 8, 50);
    }
    // gloom bursting out of cracks: all over, and some right near you so you have to keep moving
    if (!sg.ending) {
      this.geyserT -= dt;
      if (this.geyserT <= 0) {
        this.geyserT = 0.12 + this.r() * 0.12;
        const near = this.r() < 0.28;
        for (let k = 0; k < 10; k++) {
          const a = this.r() * Math.PI * 2, d = near ? 20 + this.r() * 130 : 120 + Math.sqrt(this.r()) * 600;
          const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
          if (!this.world.free(x, y, 10)) continue;
          this.geysers.push({ x, y, t: 0, hit: false, big: this.r() < 0.2 });
          break;
        }
      }
    }
  }

  /** Red and hot pink gloom rising out of the ground. */
  private redGloom(x: number, y: number, n: number, spread: number, up: number) {
    const cols = ['#5a0010', '#a00020', '#ff1f3d', '#ff3d8f', '#2a0008'];
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2, d = this.r() * spread;
      this.parts.push({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: (this.r() - 0.5) * 30, vy: -up * (0.5 + this.r()),
        life: 1.1 + this.r() * 0.9, max: 2, color: cols[Math.floor(this.r() * cols.length)], size: 5 + this.r() * 9, gloom: true,
      });
    }
  }

  canSave() {
    return !this.cut && !this.bossActive && !this.winPending;
  }

  save(): SaveData {
    const p = this.player;
    return {
      v: 1, x: p.x, y: p.y, hp: p.hp, maxHearts: p.maxHearts, weapons: [...p.weapons], sword: p.sword, bow: p.bow, arrows: p.arrows, apples: p.apples, chopped: [...this.chopped],
      nextId: this.nextId, quests: JSON.parse(JSON.stringify(this.quests)), vents: [...this.vents], tier: this.tier, killsSinceTier: this.killsSinceTier,
      tierAt: this.tierAt ? this.tierAt - this.time : 0, totalKills: this.totalKills, time: this.time, storyT: this.storyT, flags: { ...this.flags },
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
    this.storyT = s.storyT ?? 0;
    for (const q of QUESTS) this.quests[q.id] = s.quests[q.id] ?? { s: 'avail', p: 0 };
    this.vents = new Set(s.vents ?? []);
    this.tier = s.tier;
    this.killsSinceTier = s.killsSinceTier;
    this.tierAt = s.tierAt ? this.time + s.tierAt : 0;
    this.totalKills = s.totalKills;
    this.flags = { ...this.flags, ...s.flags };
    if (this.flags.ambushSeen && !this.flags.samuelSeen) this.bigPuddle = { x: p.x, y: p.y - 120, a: 1 };
    if (this.flags.treesTaken) for (const i of this.world.treesNearCenter(TREES_TAKEN)) this.world.removeTree(i);
    this.syncEntrance();
    for (const q of QUESTS) {
      const st = this.quests[q.id];
      if (st.s !== 'active') continue;
      if (q.kind === 'collect') this.spawnQuestItems(q);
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

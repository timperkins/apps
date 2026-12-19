// Arcadia Drift rules. The host's device runs this; friends send inputs and draw the host's snapshots.
// No DOM here.
import {
  BARRICADE_COST, BOT_NAMES, ENEMIES, HEROES, MAX_PLAYERS, PRIZES, TILE, UPGRADES, newProgress, tokensLine, upgradeCost,
  type EnemyKind, type Progress, type SceneId, type ZoneId,
} from './data';
import {
  BEACON, HUB_START, HUB_THINGS, T, TOKENS_R, breakable, buildTrack, caveMap, hubMap, isSolid, lineClear, meadowMap, moveCircle,
  nearestOnTrack, rng, tileAt, trackDir, type Cave, type TileMap, type Track,
} from './maps';

export const PR = 13; // player radius
export const LAPS = 3;
export const track: Track = buildTrack();

export interface Input {
  mx: number;
  my: number;
  /** Aim direction (0, 0 means "aim for me"). */
  ax: number;
  ay: number;
  atk: number;
  /** Press counters: a change means a new press. */
  spc: number;
  use: number;
  roll: number;
}
export const noInput = (): Input => ({ mx: 0, my: 0, ax: 0, ay: 0, atk: 0, spc: 0, use: 0, roll: 0 });

/** The part of a player that walking needs, so a friend's device can move its own hero the same way. */
export interface Mover {
  x: number;
  y: number;
  face: number;
  rollT: number;
  rollCd: number;
  rvx: number;
  rvy: number;
  seenRoll: number;
  dashT: number;
  dvx: number;
  dvy: number;
  boostT: number;
}

export interface RacerMover {
  x: number;
  y: number;
  ang: number;
  spd: number;
  ti: number;
  spin: number;
  rboost: number;
}

export interface Player extends Mover {
  id: number;
  name: string;
  hero: number;
  bot: boolean;
  hp: number;
  maxHp: number;
  down: number;
  inv: number;
  atkCd: number;
  spcCd: number;
  atkAnim: number;
  input: Input;
  seenSpc: number;
  seenUse: number;
  dashHit: Set<number>;
  bumpCd: number;
  kills: number;
  // racing
  rc: RacerMover;
  lap: number;
  half: boolean;
  done: number;
  place: number;
  zapCd: number;
  botSkill: number;
  lapStart: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cd: number;
  t: number;
  face: number;
  hit: number;
  /** Bosses: 0 asleep, 1 awake. Tele: seconds until a slam lands. */
  awake: number;
  tele: number;
  phase: number;
  kx: number;
  ky: number;
}

export interface Shot {
  id: number;
  kind: 'bolt' | 'orb' | 'laser' | 'ball' | 'grav' | 'arrow' | 'bullet' | 'ebolt' | 'cube' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  enemy: boolean;
  owner: number;
  pierce: number;
  r: number;
  hitIds?: number[];
}

export interface Pickup {
  id: number;
  kind: 'ticket' | 'cube' | 'heart' | 'key' | 'chest';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

export interface Ally {
  id: number;
  kind: 'turret' | 'pet';
  x: number;
  y: number;
  life: number;
  cd: number;
  owner: number;
  face: number;
}

export type Ev =
  | { k: 'tile'; i: number; v: number }
  | { k: 'hit'; x: number; y: number; d: number; c?: number }
  | { k: 'die'; x: number; y: number; e: EnemyKind }
  | { k: 'boom'; x: number; y: number; r: number; c: number }
  | { k: 'sw'; p: number; hero: number }
  | { k: 'hurt'; p: number }
  | { k: 'down'; p: number }
  | { k: 'up'; p: number }
  | { k: 'pick'; p: number; what: Pickup['kind'] }
  | { k: 'say'; who: string; text: string; p?: number }
  | { k: 'toast'; text: string; p?: number }
  | { k: 'scene'; id: SceneId }
  | { k: 'open'; p: number; what: 'shop' | 'bench' }
  | { k: 'heal'; x: number; y: number }
  | { k: 'zap'; x: number; y: number; x2: number; y2: number }
  | { k: 'lap'; p: number; lap: number }
  | { k: 'finish'; p: number; place: number }
  | { k: 'beep'; n: number }
  | { k: 'spc'; p: number; hero: number }
  | { k: 'wave'; n: number }
  | { k: 'win' };

export interface RaceState { phase: 'count' | 'go' | 'done'; t: number; finished: number }
export interface TideState { wave: number; phase: 'build' | 'fight' | 'won' | 'lost'; t: number; hp: number; max: number; queue: EnemyKind[]; spawnT: number }

export interface State {
  t: number;
  zone: ZoneId;
  seed: number;
  map: TileMap | null;
  cave: Cave | null;
  tileHp: Map<number, number>;
  /** Tile changes since the zone was made, so a friend joining late gets the same map. */
  changes: Map<number, number>;
  players: Player[];
  enemies: Enemy[];
  shots: Shot[];
  pickups: Pickup[];
  allies: Ally[];
  prog: Progress;
  keys: number;
  portal: { x: number; y: number } | null;
  warp: { to: ZoneId; t: number; by: number } | null;
  race: RaceState | null;
  tide: TideState | null;
  bossId: number;
  events: Ev[];
  nid: number;
  talkN: number;
  flow: Int32Array | null;
  flowT: number;
  /** Zone changes, so the host can send the new map to friends. */
  zoneRev: number;
  homeT: number;
}

const rnd = Math.random;

export function newState(prog: Progress = newProgress()): State {
  const s: State = {
    t: 0, zone: 'hub', seed: 1, map: hubMap(), cave: null, tileHp: new Map(), changes: new Map(),
    players: [], enemies: [], shots: [], pickups: [], allies: [], prog, keys: 0, portal: null, warp: null,
    race: null, tide: null, bossId: -1, events: [], nid: 1, talkN: 0, flow: null, flowT: 0, zoneRev: 0, homeT: 0,
  };
  return s;
}

// ---------- players ----------

export const playerSpeed = (s: State, hero: number) => HEROES[hero].speed * (1 + 0.06 * s.prog.up.speed);
export const playerMaxHp = (s: State, hero: number) => HEROES[hero].hp + 20 * s.prog.up.heart;
const dmgMult = (s: State) => 1 + 0.15 * s.prog.up.power;
export const boardTop = (s: State, hero: number) => 560 * (1 + 0.05 * s.prog.up.board) * (HEROES[hero].special === 'boost' ? 1.04 : 1);

const humans = (s: State) => s.players.filter((p) => !p.bot);

export function addPlayer(s: State, id: number, name: string, hero: number, bot = false): Player | null {
  if (!bot && humans(s).length >= MAX_PLAYERS) return null;
  const h = Math.max(0, Math.min(HEROES.length - 1, hero | 0));
  const p: Player = {
    id, name, hero: h, bot, x: HUB_START.x, y: HUB_START.y, face: Math.PI / 2, rollT: 0, rollCd: 0, rvx: 0, rvy: 0, seenRoll: 0,
    dashT: 0, dvx: 0, dvy: 0, boostT: 0, hp: 0, maxHp: 0, down: 0, inv: 0, atkCd: 0, spcCd: 0, atkAnim: 0, input: noInput(),
    seenSpc: 0, seenUse: 0, dashHit: new Set(), bumpCd: 0, kills: 0,
    rc: { x: 0, y: 0, ang: 0, spd: 0, ti: 0, spin: 0, rboost: 0 }, lap: 0, half: false, done: 0, place: 0, zapCd: 0, botSkill: 0.8, lapStart: 0,
  };
  p.maxHp = playerMaxHp(s, h);
  p.hp = p.maxHp;
  s.players.push(p);
  placePlayer(s, p, s.players.length - 1);
  if (s.zone === 'rail' && !bot) {
    // a friend joining mid race takes a computer racer's spot
    const b = s.players.find((x) => x.bot);
    if (b) { Object.assign(p.rc, b.rc); p.lap = b.lap; p.half = b.half; removePlayer(s, b.id); }
    else gridRacer(s, p, s.players.length - 1);
  }
  return p;
}

export function removePlayer(s: State, id: number) {
  s.players = s.players.filter((p) => p.id !== id);
  if (s.zone === 'rail' && s.race && s.race.phase !== 'done') fillBots(s);
}

export function setHero(s: State, id: number, hero: number) {
  const p = s.players.find((x) => x.id === id);
  if (!p || s.zone !== 'hub') return;
  p.hero = Math.max(0, Math.min(HEROES.length - 1, hero | 0));
  p.maxHp = playerMaxHp(s, p.hero);
  p.hp = p.maxHp;
}

function placePlayer(s: State, p: Player, i: number) {
  const base = s.zone === 'hub' ? HUB_START : s.zone === 'blockdeep' && s.cave ? s.cave.start : s.zone === 'tide' ? { x: BEACON.x + 70, y: BEACON.y } : HUB_START;
  const a = (i / 8) * Math.PI * 2;
  const rr = i === 0 ? 0 : 34;
  p.x = base.x + Math.cos(a) * rr;
  p.y = base.y + Math.sin(a) * rr;
  if (s.map) {
    // nudge out of anything solid
    for (let k = 0; k < 8 && isSolid(tileAt(s.map, Math.floor(p.x / TILE), Math.floor(p.y / TILE))); k++) { p.x = base.x; p.y = base.y + k * 4; }
  }
}

/** Walking, rolling and dashing. Shared by the host and a friend's own prediction. */
export function stepMove(map: TileMap | null, zone: ZoneId, m: Mover, input: Input, speed: number, dt: number) {
  if (!map) return;
  if (m.rollCd > 0) m.rollCd -= dt;
  if (input.roll !== m.seenRoll) {
    m.seenRoll = input.roll;
    if (m.rollCd <= 0) {
      const l = Math.hypot(input.mx, input.my);
      const a = l > 0.2 ? Math.atan2(input.my, input.mx) : m.face;
      m.rvx = Math.cos(a);
      m.rvy = Math.sin(a);
      m.rollT = 0.28;
      m.rollCd = 0.9;
    }
  }
  let vx: number, vy: number;
  let sp = speed;
  if (m.boostT > 0) { sp *= 1.7; m.boostT -= dt; }
  if (m.dashT > 0) {
    vx = m.dvx; vy = m.dvy; m.dashT -= dt;
  } else if (m.rollT > 0) {
    vx = m.rvx * sp * 2.5; vy = m.rvy * sp * 2.5; m.rollT -= dt;
  } else {
    let mx = input.mx, my = input.my;
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    vx = mx * sp; vy = my * sp;
    if (l > 0.15 && !input.atk) m.face = Math.atan2(my, mx);
  }
  [m.x, m.y] = moveCircle(map, m.x, m.y, vx * dt, vy * dt, PR);
  if (zone === 'hub') {
    // Tokens is solid
    const tk = HUB_THINGS.find((t) => t.kind === 'tokens')!;
    const dx = m.x - tk.x, dy = m.y - tk.y, d = Math.hypot(dx, dy), min = TOKENS_R + PR;
    if (d < min && d > 0.01) { m.x = tk.x + (dx / d) * min; m.y = tk.y + (dy / d) * min; }
  }
}

/** Hoverboard driving. Shared by the host and a friend's own prediction. */
export function stepRacer(r: RacerMover, input: Input, top: number, dt: number, canGo: boolean) {
  if (r.spin > 0) {
    r.spin -= dt;
    r.ang += 11 * dt;
    r.spd *= Math.exp(-2.5 * dt);
  } else if (canGo) {
    const l = Math.hypot(input.mx, input.my);
    if (l > 0.2) {
      const want = Math.atan2(input.my, input.mx);
      let d = want - r.ang;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const turn = 3.4 * dt;
      r.ang += Math.max(-turn, Math.min(turn, d));
      // sharp turns bleed speed a little
      const lim = top * (r.rboost > 0 ? 1.45 : 1) * (1 - Math.min(0.35, Math.abs(d) / 6));
      r.spd += (lim - r.spd) * Math.min(1, dt * 1.6);
    } else {
      r.spd *= Math.exp(-0.9 * dt);
    }
  } else {
    r.spd = 0;
  }
  if (r.rboost > 0) r.rboost -= dt;
  r.ti = nearestOnTrack(track, r.x, r.y, r.ti);
  const cx = track.xs[r.ti], cy = track.ys[r.ti];
  const off = Math.hypot(r.x - cx, r.y - cy);
  if (off > track.half) r.spd *= Math.exp(-2.2 * dt);
  for (const pi of track.pads) {
    if ((track.xs[pi] - r.x) ** 2 + (track.ys[pi] - r.y) ** 2 < 75 * 75 && r.rboost < 0.9) { r.rboost = 1.3; r.spd = Math.max(r.spd, top * 1.35); }
  }
  r.x += Math.cos(r.ang) * r.spd * dt;
  r.y += Math.sin(r.ang) * r.spd * dt;
  // the rails: way off the track pushes you back on
  const off2 = Math.hypot(r.x - cx, r.y - cy);
  if (off2 > track.half + 55) {
    const k = (off2 - track.half - 55) / off2;
    r.x -= (r.x - cx) * k;
    r.y -= (r.y - cy) * k;
    r.spd *= 0.97;
  }
}

// ---------- zones ----------

const ZONE_NAMES: Record<ZoneId, string> = { hub: 'the Old Arcade', blockdeep: 'Blockdeep Caverns', rail: 'the Neon Rail Grand Prix', tide: 'the Glitch Tide' };
export const zoneName = (z: ZoneId) => ZONE_NAMES[z];

function sceneOnce(s: State, id: SceneId) {
  if (s.prog.seen.includes(id)) return;
  s.prog.seen.push(id);
  s.events.push({ k: 'scene', id });
}

export function enterZone(s: State, zone: ZoneId) {
  if (s.zone === 'rail') s.players = s.players.filter((p) => !p.bot);
  s.zone = zone;
  s.zoneRev++;
  s.enemies = [];
  s.shots = [];
  s.pickups = [];
  s.allies = [];
  s.tileHp.clear();
  s.changes.clear();
  s.portal = null;
  s.warp = null;
  s.race = null;
  s.tide = null;
  s.cave = null;
  s.keys = 0;
  s.bossId = -1;
  s.flow = null;
  s.homeT = 0;
  s.seed = (Math.random() * 1e9) | 0;
  if (zone === 'hub') {
    s.map = hubMap();
    sceneOnce(s, 'intro');
  } else if (zone === 'blockdeep') {
    s.cave = caveMap(s.seed);
    s.map = s.cave.map;
    const n = humans(s).length;
    for (const sp of s.cave.spawns) spawnEnemy(s, sp.kind, sp.x, sp.y, n);
    for (const c of s.cave.chests) addPickup(s, 'chest', c.x, c.y, 0, 0);
    for (const k of s.cave.keys) addPickup(s, 'key', k.x, k.y, 0, 0);
    const boss = spawnEnemy(s, 'warden', s.cave.boss.x, s.cave.boss.y, n);
    s.bossId = boss.id;
    sceneOnce(s, 'blockdeep_in');
  } else if (zone === 'rail') {
    s.map = null;
    s.race = { phase: 'count', t: 3.5, finished: 0 };
    fillBots(s);
    s.players.forEach((p, i) => gridRacer(s, p, i));
    sceneOnce(s, 'rail_in');
  } else if (zone === 'tide') {
    s.map = meadowMap();
    s.tide = { wave: 0, phase: 'build', t: 14, hp: 700, max: 700, queue: [], spawnT: 0 };
    sceneOnce(s, 'tide_in');
  }
  s.players.forEach((p, i) => {
    p.down = 0;
    p.maxHp = playerMaxHp(s, p.hero);
    p.hp = p.maxHp;
    p.inv = 1.5;
    p.rollT = 0; p.dashT = 0; p.boostT = 0;
    p.spcCd = 0;
    if (zone !== 'rail') placePlayer(s, p, i);
  });
}

function fillBots(s: State) {
  const want = MAX_PLAYERS - s.players.length;
  for (let i = 0; i < want; i++) {
    const id = 100 + ((s.nid++) % 900);
    const used = new Set(s.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${i + 1}`;
    const b = addPlayer(s, id, name, Math.floor(rnd() * HEROES.length), true)!;
    b.botSkill = 0.82 + rnd() * 0.16;
    gridRacer(s, b, s.players.length - 1);
  }
}

function gridRacer(s: State, p: Player, i: number) {
  // two by two behind the start line
  const back = 10 + Math.floor(i / 2) * 3;
  const ti = (track.n - back) % track.n;
  const a = trackDir(track, ti);
  const side = (i % 2 ? 1 : -1) * 48;
  p.rc = { x: track.xs[ti] - Math.sin(a) * side, y: track.ys[ti] + Math.cos(a) * side, ang: a, spd: 0, ti, spin: 0, rboost: 0 };
  p.lap = 0;
  p.half = false;
  p.done = 0;
  p.place = 0;
  p.zapCd = 0;
  p.lapStart = s.t;
}

// ---------- spawning ----------

function spawnEnemy(s: State, kind: EnemyKind, x: number, y: number, players: number): Enemy {
  const d = ENEMIES[kind];
  const scale = d.boss ? 0.55 + 0.45 * Math.max(1, players) : 0.75 + 0.25 * Math.max(1, players);
  const hp = Math.round(d.hp * scale);
  const e: Enemy = { id: s.nid++, kind, x, y, hp, maxHp: hp, cd: 0.5 + rnd(), t: rnd() * 10, face: Math.PI, hit: 0, awake: 0, tele: 0, phase: 0, kx: 0, ky: 0 };
  s.enemies.push(e);
  return e;
}

function addPickup(s: State, kind: Pickup['kind'], x: number, y: number, vx: number, vy: number) {
  s.pickups.push({ id: s.nid++, kind, x, y, vx, vy, age: 0 });
}

function scatter(s: State, kind: Pickup['kind'], x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, v = 60 + rnd() * 120;
    addPickup(s, kind, x, y, Math.cos(a) * v, Math.sin(a) * v);
  }
}

// ---------- the step ----------

export function step(s: State, dt: number) {
  s.t += dt;
  if (s.warp) {
    s.warp.t -= dt;
    if (s.warp.t <= 0) { enterZone(s, s.warp.to); return; }
  }
  if (s.zone === 'rail') { stepRace(s, dt); return; }
  for (const p of s.players) stepPlayer(s, p, dt);
  stepEnemies(s, dt);
  stepShots(s, dt);
  stepAllies(s, dt);
  stepPickups(s, dt);
  if (s.zone === 'tide') stepTide(s, dt);
  if (s.zone === 'blockdeep' && s.portal) {
    s.homeT += dt;
    if (s.homeT > 40 && !s.warp) s.warp = { to: 'hub', t: 4, by: -1 };
  }
}

function stepPlayer(s: State, p: Player, dt: number) {
  const inp = p.input;
  if (p.inv > 0) p.inv -= dt;
  if (p.atkCd > 0) p.atkCd -= dt;
  if (p.spcCd > 0) p.spcCd -= dt;
  if (p.atkAnim > 0) p.atkAnim -= dt;
  if (p.bumpCd > 0) p.bumpCd -= dt;
  if (p.down > 0) {
    // friends standing close pick you up faster
    const helpers = s.players.filter((o) => o !== p && o.down <= 0 && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < 70 * 70).length;
    p.down -= dt * (1 + helpers * 2.5);
    p.seenSpc = inp.spc; p.seenUse = inp.use; p.seenRoll = inp.roll;
    if (p.down <= 0) {
      p.down = 0;
      p.hp = Math.round(p.maxHp * 0.6);
      p.inv = 2;
      s.events.push({ k: 'up', p: p.id });
    }
    return;
  }
  stepMove(s.map, s.zone, p, inp, playerSpeed(s, p.hero), dt);
  if (p.dashT > 0 || p.boostT > 0) contactHits(s, p);
  if (inp.use !== p.seenUse) { p.seenUse = inp.use; use(s, p); }
  if (inp.spc !== p.seenSpc) { p.seenSpc = inp.spc; if (p.spcCd <= 0 && s.zone !== 'hub') special(s, p); }
  if (inp.atk && p.atkCd <= 0 && s.zone !== 'hub') attack(s, p);
}

function aimAt(s: State, p: Player, range: number): number {
  if (Math.abs(p.input.ax) + Math.abs(p.input.ay) > 0.05) return Math.atan2(p.input.ay, p.input.ax);
  let best: Enemy | null = null, bd = range * range;
  for (const e of s.enemies) {
    if (e.kind === 'warden' && !e.awake) continue;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < bd && (!s.map || lineClear(s.map, p.x, p.y, e.x, e.y))) { bd = d; best = e; }
  }
  return best ? Math.atan2(best.y - p.y, best.x - p.x) : p.face;
}

function attack(s: State, p: Player) {
  const h = HEROES[p.hero];
  p.atkCd = h.rate;
  p.atkAnim = 0.22;
  const a = aimAt(s, p, h.attack === 'melee' ? 130 : 380);
  p.face = a;
  const dmg = h.dmg * dmgMult(s);
  s.events.push({ k: 'sw', p: p.id, hero: p.hero });
  if (h.attack === 'melee') {
    for (const e of s.enemies) {
      if (e.kind === 'warden' && !e.awake) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > h.reach + ENEMIES[e.kind].r + 6) continue;
      let da = Math.atan2(dy, dx) - a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) < 1.25 || d < ENEMIES[e.kind].r + PR + 4) hurtEnemy(s, e, dmg, Math.cos(a) * 160, Math.sin(a) * 160);
    }
    // mining: the block in front of you
    if (s.map) {
      const tx = Math.floor((p.x + Math.cos(a) * (PR + 14)) / TILE), ty = Math.floor((p.y + Math.sin(a) * (PR + 14)) / TILE);
      hurtTile(s, tx, ty, dmg);
    }
  } else {
    const kind: Shot['kind'] = h.special === 'grav' ? 'bolt' : h.special === 'heal' ? 'orb' : h.special === 'turret' ? 'laser' : h.special === 'cannon' ? 'bullet' : 'arrow';
    const sp = h.reach;
    s.shots.push({ id: s.nid++, kind, x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 16, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.85, dmg, enemy: false, owner: p.id, pierce: h.pierce ?? 0, r: kind === 'orb' ? 9 : 5, hitIds: [] });
  }
}

function special(s: State, p: Player) {
  const h = HEROES[p.hero];
  p.spcCd = h.specialCd;
  const m = dmgMult(s);
  const a = aimAt(s, p, 420);
  s.events.push({ k: 'spc', p: p.id, hero: p.hero });
  switch (h.special) {
    case 'spin':
      p.atkAnim = 0.45;
      for (const e of s.enemies) if ((e.kind !== 'warden' || e.awake) && Math.hypot(e.x - p.x, e.y - p.y) < 95 + ENEMIES[e.kind].r) hurtEnemy(s, e, 30 * m, (e.x - p.x) * 3, (e.y - p.y) * 3);
      s.events.push({ k: 'boom', x: p.x, y: p.y, r: 95, c: 0 });
      if (s.map) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) hurtTile(s, Math.floor(p.x / TILE) + dx, Math.floor(p.y / TILE) + dy, 20 * m);
      break;
    case 'dash':
      p.dashT = 0.2; p.dvx = Math.cos(a) * 950; p.dvy = Math.sin(a) * 950; p.face = a; p.inv = Math.max(p.inv, 0.3); p.dashHit.clear();
      break;
    case 'boost':
      p.boostT = 2.6; p.dashHit.clear();
      break;
    case 'grav':
      s.shots.push({ id: s.nid++, kind: 'grav', x: p.x, y: p.y, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, life: 0.7, dmg: 48 * m, enemy: false, owner: p.id, pierce: 99, r: 10 });
      break;
    case 'cannon':
      s.shots.push({ id: s.nid++, kind: 'ball', x: p.x, y: p.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, life: 1.1, dmg: 50 * m, enemy: false, owner: p.id, pierce: 0, r: 10 });
      break;
    case 'heal':
      for (const o of s.players) {
        if (Math.hypot(o.x - p.x, o.y - p.y) > 170) continue;
        if (o.down > 0) { o.down = 0; o.hp = Math.round(o.maxHp * 0.5); o.inv = 1.5; s.events.push({ k: 'up', p: o.id }); }
        else o.hp = Math.min(o.maxHp, o.hp + 45);
      }
      s.events.push({ k: 'heal', x: p.x, y: p.y });
      break;
    case 'turret':
      s.allies.push({ id: s.nid++, kind: 'turret', x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 24, life: 9, cd: 0, owner: p.id, face: a });
      break;
    case 'pet':
      s.allies.push({ id: s.nid++, kind: 'pet', x: p.x, y: p.y, life: 12, cd: 0, owner: p.id, face: a });
      break;
  }
}

function contactHits(s: State, p: Player) {
  const m = dmgMult(s);
  for (const e of s.enemies) {
    if (p.dashHit.has(e.id) || (e.kind === 'warden' && !e.awake)) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) < ENEMIES[e.kind].r + PR + 10) {
      p.dashHit.add(e.id);
      hurtEnemy(s, e, (p.dashT > 0 ? 26 : 16) * m, (e.x - p.x) * 6, (e.y - p.y) * 6);
    }
  }
  // turbo hits each enemy again after a moment
  if (p.boostT > 0 && p.bumpCd <= 0) { p.bumpCd = 0.45; p.dashHit.clear(); }
}

function use(s: State, p: Player) {
  if (s.zone === 'hub') {
    let best: (typeof HUB_THINGS)[number] | null = null, bd = 78 * 78;
    for (const th of HUB_THINGS) {
      const ty = th.kind === 'cab' ? th.y + TILE * 0.6 : th.y;
      const d = (th.x - p.x) ** 2 + (ty - p.y) ** 2;
      if (d < bd) { bd = d; best = th; }
    }
    if (!best) return;
    if (best.kind === 'tokens') s.events.push({ k: 'say', who: 'Tokens', text: tokensSays(s), p: p.id });
    else if (best.kind === 'shop' || best.kind === 'bench') s.events.push({ k: 'open', p: p.id, what: best.kind });
    else if (best.kind === 'cab') {
      const w = best.world;
      if (w === 'soon') { s.events.push({ k: 'say', who: 'Tokens', text: 'That cabinet is still asleep. It wakes up in Chapter 2!', p: p.id }); return; }
      const need = w === 'rail' ? 1 : w === 'tide' ? 2 : 0;
      if (s.prog.shards < need) {
        s.events.push({ k: 'say', who: 'Tokens', text: w === 'rail' ? 'The Grand Prix needs power from a Memory Shard. Try Blockdeep Caverns first!' : 'The Glitch Tide is too strong right now. We need two Memory Shards first.', p: p.id });
        return;
      }
      if (s.warp && s.warp.to === w) { s.warp = null; s.events.push({ k: 'toast', text: `${p.name} stopped the jump.` }); return; }
      s.warp = { to: w, t: 5, by: p.id };
      s.events.push({ k: 'toast', text: `${p.name} is jumping everyone into ${zoneName(w)}!` });
    }
  } else if (s.zone === 'blockdeep' || s.zone === 'tide') {
    if (s.portal && Math.hypot(s.portal.x - p.x, s.portal.y - p.y) < 70) {
      if (!s.warp) { s.warp = { to: 'hub', t: 3, by: p.id }; s.events.push({ k: 'toast', text: 'Heading home to the arcade…' }); }
      return;
    }
    if (s.zone === 'tide') build(s, p);
  }
}

let tokensCount = 0;
function tokensSays(s: State) {
  const lines = tokensLines(s.prog.shards);
  return lines[tokensCount++ % lines.length];
}
const tokensLines = (sh: number) => [0, 1, 2].map((n) => tokensLine(sh, n));

function build(s: State, p: Player) {
  if (!s.map || !s.tide || s.tide.phase === 'won' || s.tide.phase === 'lost') return;
  if (s.prog.cubes < BARRICADE_COST) { s.events.push({ k: 'toast', text: `You need ${BARRICADE_COST} cubes for a barricade. Blockdeep Caverns has lots!`, p: p.id }); return; }
  const tx = Math.floor((p.x + Math.cos(p.face) * 34) / TILE), ty = Math.floor((p.y + Math.sin(p.face) * 34) / TILE);
  if (tileAt(s.map, tx, ty) !== T.floor) return;
  const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
  if (Math.hypot(cx - BEACON.x, cy - BEACON.y) < 70) return;
  if (s.players.some((o) => Math.abs(o.x - cx) < TILE * 0.5 + PR && Math.abs(o.y - cy) < TILE * 0.5 + PR)) return;
  if (s.enemies.some((e) => Math.hypot(e.x - cx, e.y - cy) < ENEMIES[e.kind].r + 20)) return;
  s.prog.cubes -= BARRICADE_COST;
  setTile(s, tx, ty, T.barricade);
  s.tileHp.set(ty * s.map.w + tx, Math.round(90 * (1 + 0.5 * s.prog.up.walls)));
  s.flowT = 0;
}

// ---------- tiles ----------

function setTile(s: State, tx: number, ty: number, v: number) {
  if (!s.map) return;
  const i = ty * s.map.w + tx;
  s.map.t[i] = v;
  s.changes.set(i, v);
  s.events.push({ k: 'tile', i, v });
}

function hurtTile(s: State, tx: number, ty: number, dmg: number) {
  if (!s.map) return;
  const v = tileAt(s.map, tx, ty);
  if (!breakable(v)) return;
  const i = ty * s.map.w + tx;
  const hp = (s.tileHp.get(i) ?? (v === T.stone ? 34 : v === T.ore ? 40 : v === T.glitch ? 26 : 60)) - dmg;
  const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
  if (hp > 0) { s.tileHp.set(i, hp); s.events.push({ k: 'hit', x: cx, y: cy, d: 0, c: v }); return; }
  s.tileHp.delete(i);
  setTile(s, tx, ty, T.floor);
  s.events.push({ k: 'boom', x: cx, y: cy, r: 18, c: v });
  if (v === T.ore) { scatter(s, 'ticket', cx, cy, 2 + Math.floor(rnd() * 2)); scatter(s, 'cube', cx, cy, 1); }
  else if (v === T.glitch) { scatter(s, 'cube', cx, cy, 1); if (rnd() < 0.25) spawnEnemy(s, 'glitchling', cx, cy, humans(s).length); }
  else if (v === T.stone && rnd() < 0.06) scatter(s, 'cube', cx, cy, 1);
  s.flowT = 0;
}

// ---------- enemies ----------

function hurtEnemy(s: State, e: Enemy, dmg: number, kx: number, ky: number) {
  if (e.hp <= 0) return;
  const d = Math.round(dmg);
  e.hp -= d;
  e.hit = 0.12;
  const heavy = ENEMIES[e.kind].boss ? 0.05 : e.kind === 'golem' ? 0.35 : 1;
  e.kx += kx * heavy;
  e.ky += ky * heavy;
  if (e.kind === 'warden' || e.kind === 'heart') e.awake = 1;
  s.events.push({ k: 'hit', x: e.x, y: e.y - ENEMIES[e.kind].r, d });
  if (e.hp <= 0) killEnemy(s, e);
}

function killEnemy(s: State, e: Enemy) {
  const def = ENEMIES[e.kind];
  s.events.push({ k: 'die', x: e.x, y: e.y, e: e.kind });
  s.enemies = s.enemies.filter((x) => x !== e);
  const n = Math.max(0, Math.round(def.loot * (0.5 + rnd())));
  scatter(s, 'ticket', e.x, e.y, Math.min(n, 30));
  if (s.zone === 'blockdeep' && rnd() < 0.3) scatter(s, 'cube', e.x, e.y, 1);
  if (rnd() < 0.08) scatter(s, 'heart', e.x, e.y, 1);
  if (e.kind === 'warden') {
    scatter(s, 'cube', e.x, e.y, 8);
    s.portal = { x: e.x, y: e.y };
    s.events.push({ k: 'say', who: 'Tokens', text: 'You did it! The Warden is down! Step into the portal and press Use to come home.' });
    if (s.prog.shards < 1) { s.prog.shards = 1; s.events.push({ k: 'scene', id: 'blockdeep_win' }); }
    else s.events.push({ k: 'toast', text: 'The Warden dropped a big pile of cubes and tickets!' });
    s.events.push({ k: 'win' });
  }
  if (e.kind === 'heart' && s.tide) {
    for (const o of [...s.enemies]) killEnemy(s, o);
    tideWon(s);
  }
}

/** Walking distances (in tiles) to the nearest player, or to the beacon in the Glitch Tide. */
function buildFlow(s: State) {
  const m = s.map!;
  const flow = new Int32Array(m.w * m.h).fill(-1);
  const q: number[] = [];
  const seed = (x: number, y: number) => {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), i = ty * m.w + tx;
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h || flow[i] === 0) return;
    flow[i] = 0;
    q.push(i);
  };
  if (s.zone === 'tide') {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) seed(BEACON.x + dx * TILE, BEACON.y + dy * TILE);
  } else for (const p of s.players) if (p.down <= 0) seed(p.x, p.y);
  for (let k = 0; k < q.length; k++) {
    const c = q[k], cx = c % m.w, cy = (c / m.w) | 0;
    if (flow[c] > 40) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const n = ny * m.w + nx;
      if (flow[n] >= 0 || isSolid(m.t[n])) continue;
      flow[n] = flow[c] + 1;
      q.push(n);
    }
  }
  s.flow = flow;
}

function flowDir(s: State, x: number, y: number): [number, number] | null {
  const m = s.map!, f = s.flow;
  if (!f) return null;
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  const here = f[ty * m.w + tx];
  let best = here < 0 ? 1e9 : here, bx = 0, by = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
    const v = f[ny * m.w + nx];
    // diagonals only if both sides are open, so nobody cuts a corner into a wall
    if (dx && dy && (isSolid(m.t[ty * m.w + nx]) || isSolid(m.t[ny * m.w + tx]))) continue;
    if (v >= 0 && v < best) { best = v; bx = dx; by = dy; }
  }
  if (!bx && !by) return null;
  const cx = (tx + bx + 0.5) * TILE, cy = (ty + by + 0.5) * TILE;
  const l = Math.hypot(cx - x, cy - y) || 1;
  return [(cx - x) / l, (cy - y) / l];
}

function hurtPlayer(s: State, p: Player, dmg: number) {
  if (p.down > 0 || p.inv > 0 || p.rollT > 0 || p.dashT > 0) return;
  p.hp -= dmg;
  p.inv = 0.45;
  s.events.push({ k: 'hurt', p: p.id });
  if (p.hp <= 0) {
    p.hp = 0;
    p.down = 7;
    s.events.push({ k: 'down', p: p.id });
  }
}

function stepEnemies(s: State, dt: number) {
  const m = s.map;
  if (!m) return;
  s.flowT -= dt;
  if (s.flowT <= 0) { buildFlow(s); s.flowT = s.zone === 'tide' ? 1.5 : 0.4; }
  const alive = s.players.filter((p) => p.down <= 0);
  for (const e of [...s.enemies]) {
    const def = ENEMIES[e.kind];
    e.t += dt;
    if (e.hit > 0) e.hit -= dt;
    if (e.cd > 0) e.cd -= dt;
    // knockback slides
    if (Math.abs(e.kx) + Math.abs(e.ky) > 1) {
      [e.x, e.y] = moveCircle(m, e.x, e.y, e.kx * dt, e.ky * dt, Math.min(def.r, 14));
      e.kx *= Math.exp(-10 * dt); e.ky *= Math.exp(-10 * dt);
    }
    // pick a target
    let tgt: { x: number; y: number } | null = null, td = Infinity, tp: Player | null = null;
    for (const p of alive) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < td) { td = d; tgt = p; tp = p; }
    }
    const aggro = def.boss ? 2000 : s.zone === 'tide' ? 170 : 360;
    let chase = tgt !== null && td < aggro;
    if (e.kind === 'warden') {
      if (!e.awake && s.cave && alive.some((p) => p.x > s.cave!.bossRoom.x0 && p.x < s.cave!.bossRoom.x1 && p.y > s.cave!.bossRoom.y0 && p.y < s.cave!.bossRoom.y1)) {
        e.awake = 1;
        s.events.push({ k: 'say', who: 'Tokens', text: 'That\'s the Cube Warden! Watch for the glowing ring before it slams. Roll out of the way!' });
      }
      if (!e.awake) continue;
    }
    let toBeacon = false;
    if (s.zone === 'tide' && (!chase || e.kind === 'heart')) {
      tgt = BEACON; td = Math.hypot(BEACON.x - e.x, BEACON.y - e.y); chase = true; toBeacon = true; tp = null;
    }
    if (!tgt || !chase) {
      // wander a little
      const a = e.t * 0.7 + e.id;
      [e.x, e.y] = moveCircle(m, e.x, e.y, Math.cos(a) * 20 * dt, Math.sin(a) * 20 * dt, Math.min(def.r, 14));
      continue;
    }
    const dx = tgt.x - e.x, dy = tgt.y - e.y;
    e.face = Math.atan2(dy, dx);
    let mvx = 0, mvy = 0;
    const reach = (toBeacon ? BEACON.r : PR) + def.r + 4;
    const see = lineClear(m, e.x, e.y, tgt.x, tgt.y);
    if (def.ranged) {
      const want = 210;
      if (see && td < 420) {
        const dir = td > want ? 1 : td < want - 60 ? -1 : 0;
        mvx = (dx / td) * dir; mvy = (dy / td) * dir;
        // circle a bit
        mvx += Math.cos(e.face + Math.PI / 2) * 0.4 * Math.sin(e.t);
        mvy += Math.sin(e.face + Math.PI / 2) * 0.4 * Math.sin(e.t);
        if (e.cd <= 0) {
          e.cd = 1.7;
          s.shots.push({ id: s.nid++, kind: 'ebolt', x: e.x, y: e.y, vx: (dx / td) * 270, vy: (dy / td) * 270, life: 2, dmg: def.dmg, enemy: true, owner: e.id, pierce: 0, r: 7 });
        }
      } else {
        const f = flowDir(s, e.x, e.y);
        if (f) [mvx, mvy] = f; else if (td > 0) { mvx = dx / td; mvy = dy / td; }
      }
    } else if (td > reach) {
      if (see || e.kind === 'heart') { mvx = dx / td; mvy = dy / td; }
      else { const f = flowDir(s, e.x, e.y); if (f) [mvx, mvy] = f; else { mvx = dx / td; mvy = dy / td; } }
      if (e.kind === 'bat') { mvx += Math.cos(e.t * 6 + e.id) * 0.7; mvy += Math.sin(e.t * 5 + e.id) * 0.7; }
    } else if (e.cd <= 0 && e.kind !== 'warden') {
      e.cd = e.kind === 'golem' ? 1.4 : 0.9;
      if (toBeacon && s.tide) { s.tide.hp -= def.dmg; s.events.push({ k: 'hit', x: BEACON.x, y: BEACON.y - 30, d: def.dmg, c: 99 }); }
      else if (tp) hurtPlayer(s, tp, def.dmg);
    }
    if (e.kind === 'warden') wardenBrain(s, e, tgt, td, dt);
    if (e.kind === 'heart') heartBrain(s, e, tp ?? alive[0] ?? null, dt);
    const sp = def.speed * (e.tele > 0 ? 0.2 : 1);
    const ox = e.x, oy = e.y;
    [e.x, e.y] = moveCircle(m, e.x, e.y, mvx * sp * dt, mvy * sp * dt, Math.min(def.r, 14));
    // blocked by a barricade or a block? chew through it
    if ((mvx || mvy) && Math.hypot(e.x - ox, e.y - oy) < sp * dt * 0.3 && e.cd <= 0) {
      const tx = Math.floor((e.x + mvx * (def.r + 10)) / TILE), ty = Math.floor((e.y + mvy * (def.r + 10)) / TILE);
      const v = tileAt(m, tx, ty);
      if (v === T.barricade || (s.zone === 'tide' && breakable(v))) { e.cd = 0.8; hurtTile(s, tx, ty, def.dmg); }
    }
  }
  // enemies push each other apart a little
  const es = s.enemies;
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
    const a = es[i], b = es[j];
    const dx = b.x - a.x, dy = b.y - a.y, min = (ENEMIES[a.kind].r + ENEMIES[b.kind].r) * 0.8;
    const d2 = dx * dx + dy * dy;
    if (d2 > min * min || d2 < 0.01) continue;
    const d = Math.sqrt(d2), push = (min - d) * 0.5;
    const ax = (dx / d) * push, ay = (dy / d) * push;
    if (!ENEMIES[a.kind].boss) [a.x, a.y] = moveCircle(m, a.x, a.y, -ax, -ay, Math.min(ENEMIES[a.kind].r, 14));
    if (!ENEMIES[b.kind].boss) [b.x, b.y] = moveCircle(m, b.x, b.y, ax, ay, Math.min(ENEMIES[b.kind].r, 14));
  }
}

function wardenBrain(s: State, e: Enemy, tgt: { x: number; y: number }, td: number, dt: number) {
  const n = humans(s).length;
  if (e.tele > 0) {
    e.tele -= dt;
    if (e.tele <= 0) {
      s.events.push({ k: 'boom', x: e.x, y: e.y, r: 175, c: 1 });
      for (const p of s.players) if (Math.hypot(p.x - e.x, p.y - e.y) < 175) hurtPlayer(s, p, 26);
      if (s.map) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) hurtTile(s, Math.floor(e.x / TILE) + dx, Math.floor(e.y / TILE) + dy, 15);
    }
    return;
  }
  // summon helpers at two thirds and one third health
  const third = e.hp / e.maxHp;
  if ((e.phase === 0 && third < 0.66) || (e.phase === 1 && third < 0.33)) {
    e.phase++;
    for (let i = 0; i < 3 + n; i++) spawnEnemy(s, i % 3 === 2 ? 'bat' : 'glitchling', e.x + Math.cos(i) * 70, e.y + Math.sin(i) * 70, n);
    s.events.push({ k: 'say', who: 'Cube Warden', text: e.phase === 1 ? 'BLOCKS… PROTECT… THE KEY…' : 'YOU… WILL NOT… GET… THE MEMORY…' });
  }
  if (e.cd > 0) return;
  const pick = Math.floor(e.t * 7) % 3;
  if (pick === 0 || td < 150) {
    e.tele = 1.0;
    e.cd = 2.6;
  } else {
    e.cd = 2.2;
    const base = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    const ring = pick === 1;
    const count = ring ? 12 : 5;
    for (let i = 0; i < count; i++) {
      const a = ring ? (i / count) * Math.PI * 2 + e.t : base + (i - 2) * 0.2;
      s.shots.push({ id: s.nid++, kind: 'cube', x: e.x, y: e.y, vx: Math.cos(a) * 250, vy: Math.sin(a) * 250, life: 2.2, dmg: 14, enemy: true, owner: e.id, pierce: 0, r: 9 });
    }
  }
}

function heartBrain(s: State, e: Enemy, tp: Player | null, dt: number) {
  void dt;
  const n = humans(s).length;
  const third = e.hp / e.maxHp;
  if ((e.phase === 0 && third < 0.7) || (e.phase === 1 && third < 0.4) || (e.phase === 2 && third < 0.15)) {
    e.phase++;
    for (let i = 0; i < 3 + n; i++) spawnEnemy(s, i % 2 ? 'crawler' : 'glitchling', e.x + 30, e.y + (i - 3) * 30, n);
    const lines = ['Why… does everyone… leave?', 'I just… wanted… someone… to PLAY with me!', 'Please… don\'t… turn… me… off…'];
    s.events.push({ k: 'say', who: 'Glitch Heart', text: lines[e.phase - 1] });
  }
  if (e.cd > 0) return;
  e.cd = 2.4 - Math.min(1, e.phase * 0.3);
  if (Math.floor(e.t) % 2 === 0) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + e.t * 0.6;
      s.shots.push({ id: s.nid++, kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, life: 3, dmg: 12, enemy: true, owner: e.id, pierce: 0, r: 8 });
    }
  } else if (tp) {
    const a = Math.atan2(tp.y - e.y, tp.x - e.x);
    for (let i = -2; i <= 2; i++) s.shots.push({ id: s.nid++, kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a + i * 0.14) * 300, vy: Math.sin(a + i * 0.14) * 300, life: 2.5, dmg: 12, enemy: true, owner: e.id, pierce: 0, r: 8 });
  }
}

// ---------- shots, helpers, pickups ----------

function explode(s: State, x: number, y: number, r: number, dmg: number, pull: boolean) {
  s.events.push({ k: 'boom', x, y, r, c: pull ? 2 : 3 });
  for (const e of [...s.enemies]) {
    if (e.kind === 'warden' && !e.awake) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > r + ENEMIES[e.kind].r) continue;
    if (pull && s.map && !ENEMIES[e.kind].boss) [e.x, e.y] = moveCircle(s.map, e.x, e.y, (x - e.x) * 0.6, (y - e.y) * 0.6, Math.min(ENEMIES[e.kind].r, 14));
    hurtEnemy(s, e, dmg, 0, 0);
  }
  if (s.map) {
    const rr = Math.ceil(r / TILE);
    for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= rr * rr) hurtTile(s, Math.floor(x / TILE) + dx, Math.floor(y / TILE) + dy, dmg * 0.6);
  }
}

function stepShots(s: State, dt: number) {
  const keep: Shot[] = [];
  for (const sh of s.shots) {
    sh.life -= dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    let dead = sh.life <= 0;
    if (s.map && !dead) {
      const tx = Math.floor(sh.x / TILE), ty = Math.floor(sh.y / TILE);
      const v = tileAt(s.map, tx, ty);
      if (isSolid(v)) {
        dead = true;
        if (!sh.enemy) hurtTile(s, tx, ty, sh.dmg * (sh.kind === 'laser' ? 1.5 : 1));
        else if (v === T.barricade) hurtTile(s, tx, ty, sh.dmg);
      }
    }
    if (!dead && sh.enemy) {
      for (const p of s.players) {
        if (p.down > 0) continue;
        if (Math.hypot(p.x - sh.x, p.y - sh.y) < PR + sh.r) { hurtPlayer(s, p, sh.dmg); dead = true; break; }
      }
      if (!dead && s.zone === 'tide' && s.tide && Math.hypot(BEACON.x - sh.x, BEACON.y - sh.y) < BEACON.r) { s.tide.hp -= sh.dmg * 0.5; dead = true; }
    } else if (!dead) {
      for (const e of s.enemies) {
        if ((e.kind === 'warden' && !e.awake) || sh.hitIds?.includes(e.id)) continue;
        if (Math.hypot(e.x - sh.x, e.y - sh.y) < ENEMIES[e.kind].r + sh.r) {
          if (sh.kind === 'ball' || sh.kind === 'grav') { dead = true; break; }
          hurtEnemy(s, e, sh.dmg, sh.vx * 0.25, sh.vy * 0.25);
          sh.hitIds?.push(e.id);
          if (sh.pierce-- <= 0) { dead = true; break; }
        }
      }
    }
    if (dead && !sh.enemy && (sh.kind === 'ball' || sh.kind === 'grav')) explode(s, sh.x, sh.y, sh.kind === 'ball' ? 80 : 110, sh.dmg, sh.kind === 'grav');
    if (!dead) keep.push(sh);
  }
  s.shots = keep;
}

function stepAllies(s: State, dt: number) {
  const m = s.map;
  for (const a of s.allies) {
    a.life -= dt;
    if (a.cd > 0) a.cd -= dt;
    let best: Enemy | null = null, bd = (a.kind === 'turret' ? 400 : 500) ** 2;
    for (const e of s.enemies) {
      if (e.kind === 'warden' && !e.awake) continue;
      const d = (e.x - a.x) ** 2 + (e.y - a.y) ** 2;
      if (d < bd && (!m || lineClear(m, a.x, a.y, e.x, e.y))) { bd = d; best = e; }
    }
    if (a.kind === 'turret') {
      if (best) {
        a.face = Math.atan2(best.y - a.y, best.x - a.x);
        if (a.cd <= 0) {
          a.cd = 0.22;
          s.shots.push({ id: s.nid++, kind: 'laser', x: a.x, y: a.y, vx: Math.cos(a.face) * 650, vy: Math.sin(a.face) * 650, life: 0.7, dmg: 6 * dmgMult(s), enemy: false, owner: a.owner, pierce: 0, r: 4 });
        }
      }
    } else if (m) {
      const owner = s.players.find((p) => p.id === a.owner);
      const tgt = best ?? owner;
      if (tgt) {
        const dx = tgt.x - a.x, dy = tgt.y - a.y, d = Math.hypot(dx, dy) || 1;
        a.face = Math.atan2(dy, dx);
        const stop = best ? ENEMIES[best.kind].r + 12 : 40;
        if (d > stop) [a.x, a.y] = moveCircle(m, a.x, a.y, (dx / d) * 230 * dt, (dy / d) * 230 * dt, 9);
        else if (best && a.cd <= 0) { a.cd = 0.45; hurtEnemy(s, best, 12 * dmgMult(s), dx * 2, dy * 2); }
      }
    }
  }
  s.allies = s.allies.filter((a) => a.life > 0);
}

function stepPickups(s: State, dt: number) {
  const m = s.map;
  const keep: Pickup[] = [];
  for (const k of s.pickups) {
    k.age += dt;
    if (Math.abs(k.vx) + Math.abs(k.vy) > 1 && m) {
      [k.x, k.y] = moveCircle(m, k.x, k.y, k.vx * dt, k.vy * dt, 6);
      k.vx *= Math.exp(-4 * dt); k.vy *= Math.exp(-4 * dt);
    }
    let taken = false;
    if (k.age > 0.35) {
      for (const p of s.players) {
        if (p.down > 0) continue;
        const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
        if (k.kind !== 'chest' && k.kind !== 'key' && d < 110 && d > 1) { k.x += (dx / d) * 300 * dt; k.y += (dy / d) * 300 * dt; }
        if (d < PR + 14) { take(s, p, k); taken = true; break; }
      }
    }
    if (!taken && k.age < 60) keep.push(k);
    else if (!taken && (k.kind === 'key' || k.kind === 'chest')) keep.push(k);
  }
  s.pickups = keep;
}

function take(s: State, p: Player, k: Pickup) {
  s.events.push({ k: 'pick', p: p.id, what: k.kind });
  if (k.kind === 'ticket') s.prog.tickets += 1;
  else if (k.kind === 'cube') s.prog.cubes += 1;
  else if (k.kind === 'heart') p.hp = Math.min(p.maxHp, p.hp + 30);
  else if (k.kind === 'chest') { scatter(s, 'ticket', k.x, k.y, 6); scatter(s, 'cube', k.x, k.y, 2); if (rnd() < 0.5) scatter(s, 'heart', k.x, k.y, 1); }
  else if (k.kind === 'key') {
    s.keys++;
    if (s.keys >= 3) {
      s.events.push({ k: 'say', who: 'Tokens', text: 'All 3 Pixel Keys! The Warden\'s gate is open. It\'s on the far right side of the caverns.' });
      if (s.map) for (let i = 0; i < s.map.t.length; i++) if (s.map.t[i] === T.gate) setTile(s, i % s.map.w, (i / s.map.w) | 0, T.floor);
    } else s.events.push({ k: 'toast', text: `${p.name} found a Pixel Key! (${s.keys} of 3)` });
  }
}

// ---------- the Glitch Tide ----------

const WAVES: [EnemyKind, number][][] = [
  [['glitchling', 8]],
  [['glitchling', 8], ['crawler', 4], ['bat', 3]],
  [['crawler', 7], ['wisp', 4], ['glitchling', 6], ['golem', 2]],
  [['crawler', 10], ['golem', 4], ['bat', 6], ['wisp', 4]],
  [['heart', 1], ['crawler', 8], ['glitchling', 6]],
];

function stepTide(s: State, dt: number) {
  const td = s.tide!;
  td.t -= dt;
  const n = humans(s).length;
  if (td.phase === 'build') {
    if (td.t <= 0) {
      td.wave++;
      td.phase = 'fight';
      const q: EnemyKind[] = [];
      for (const [kind, count] of WAVES[td.wave - 1]) {
        const c = kind === 'heart' ? 1 : Math.round(count * (0.6 + 0.25 * n));
        for (let i = 0; i < c; i++) q.push(kind);
      }
      // the boss comes last
      td.queue = q.sort((a, b) => (a === 'heart' ? 1 : 0) - (b === 'heart' ? 1 : 0));
      s.events.push({ k: 'wave', n: td.wave });
      s.prog.tideBest = Math.max(s.prog.tideBest, td.wave);
      if (td.wave === 5) s.events.push({ k: 'say', who: 'Tokens', text: 'Something huge is coming out of the Tide… it\'s the Glitch Heart!' });
    }
  } else if (td.phase === 'fight') {
    td.spawnT -= dt;
    if (td.queue.length && td.spawnT <= 0) {
      td.spawnT = Math.max(0.25, 1.1 - td.wave * 0.12);
      const kind = td.queue.shift()!;
      const y = (4 + Math.random() * (s.map!.h - 8)) * TILE;
      spawnEnemy(s, kind, (s.map!.w - 2.5) * TILE, kind === 'heart' ? s.map!.h * TILE * 0.5 : y, n);
    }
    if (!td.queue.length && !s.enemies.length && td.wave < 5) {
      td.phase = 'build';
      td.t = 10;
      s.prog.tickets += 5 * td.wave;
      s.events.push({ k: 'toast', text: `Wave ${td.wave} cleared! +${5 * td.wave} tickets. Build barricades before the next one!` });
    }
  } else if (td.phase === 'lost' && td.t <= 0) {
    enterZone(s, 'tide');
    s.events.push({ k: 'toast', text: 'Try again! Barricades near the beacon really help.' });
    return;
  } else if (td.phase === 'won') {
    s.homeT += dt;
    if (s.homeT > 45 && !s.warp) s.warp = { to: 'hub', t: 4, by: -1 };
  }
  if (td.hp <= 0 && td.phase !== 'lost' && td.phase !== 'won') {
    td.hp = 0;
    td.phase = 'lost';
    td.t = 6;
    s.events.push({ k: 'say', who: 'Tokens', text: 'The Beacon broke! Hang on, I\'ll reboot it…' });
  }
}

function tideWon(s: State) {
  const td = s.tide!;
  td.phase = 'won';
  s.portal = { x: BEACON.x + 90, y: BEACON.y };
  s.prog.tickets += 60;
  s.prog.tideBest = 5;
  s.events.push({ k: 'win' });
  if (s.prog.shards < 3) { s.prog.shards = 3; s.events.push({ k: 'scene', id: 'tide_win' }); }
  else s.events.push({ k: 'say', who: 'Tokens', text: 'You held back the Tide again! +60 tickets. The portal home is by the Beacon.' });
}

// ---------- the Neon Rail Grand Prix ----------

function stepRace(s: State, dt: number) {
  const r = s.race!;
  r.t -= dt;
  if (r.phase === 'count') {
    const before = Math.ceil(r.t + dt);
    if (Math.ceil(r.t) !== before && r.t > 0) s.events.push({ k: 'beep', n: Math.ceil(r.t) });
    if (r.t <= 0) { r.phase = 'go'; r.t = 0; s.events.push({ k: 'beep', n: 0 }); s.players.forEach((p) => (p.lapStart = s.t)); }
  }
  const go = r.phase !== 'count';
  for (const p of s.players) {
    if (p.zapCd > 0) p.zapCd -= dt;
    const inp = p.bot ? botDrive(s, p) : p.input;
    if (p.done) { stepRacer(p.rc, { ...inp, mx: Math.cos(trackDir(track, p.rc.ti)), my: Math.sin(trackDir(track, p.rc.ti)) }, boardTop(s, p.hero) * 0.5, dt, true); continue; }
    const before = p.rc.ti;
    stepRacer(p.rc, inp, boardTop(s, p.hero) * (p.bot ? p.botSkill : 1), dt, go);
    if (!go) continue;
    const ti = p.rc.ti, n = track.n;
    if (ti > n * 0.45 && ti < n * 0.6) p.half = true;
    if (before > n * 0.8 && ti < n * 0.2) {
      if (p.half) {
        p.lap++;
        p.half = false;
        const lapTime = s.t - p.lapStart;
        p.lapStart = s.t;
        if (!p.bot && (s.prog.bestLap === 0 || lapTime < s.prog.bestLap)) s.prog.bestLap = Math.round(lapTime * 100) / 100;
        if (p.lap >= LAPS) {
          r.finished++;
          p.done = s.t;
          p.place = r.finished;
          s.events.push({ k: 'finish', p: p.id, place: p.place });
          if (!p.bot) {
            s.prog.tickets += [30, 20, 15, 10, 8, 6, 5, 4][p.place - 1] ?? 3;
            if (!s.prog.bestPlace || p.place < s.prog.bestPlace) s.prog.bestPlace = p.place;
          }
        } else s.events.push({ k: 'lap', p: p.id, lap: p.lap + 1 });
      }
    } else if (before < n * 0.2 && ti > n * 0.8) p.half = false;
    if (inp.atk && p.zapCd <= 0) zap(s, p);
  }
  // racers bump each other
  const ps = s.players;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i].rc, b = ps[j].rc;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 30 && d > 0.01) {
      const push = (30 - d) / 2;
      a.x -= (dx / d) * push; a.y -= (dy / d) * push;
      b.x += (dx / d) * push; b.y += (dy / d) * push;
    }
  }
  if (r.phase === 'go') {
    const hs = humans(s);
    const allHumansDone = hs.length > 0 && hs.every((p) => p.done);
    const firstDone = ps.filter((p) => p.done).reduce((m, p) => Math.min(m, p.done), Infinity);
    if (allHumansDone || (isFinite(firstDone) && s.t - firstDone > 25)) {
      r.phase = 'done';
      r.t = 12;
      // everyone still racing gets placed by how far they got
      const rest = ps.filter((p) => !p.done).sort((a, b) => progress(b) - progress(a));
      for (const p of rest) { r.finished++; p.place = r.finished; p.done = s.t; }
      const podium = hs.some((p) => p.place <= 3);
      if (podium && s.prog.shards === 1) { s.prog.shards = 2; s.events.push({ k: 'scene', id: 'rail_win' }); }
      else if (!podium && s.prog.shards === 1) s.events.push({ k: 'say', who: 'Tokens', text: 'So close! Get on the podium (top 3) to win the Memory Shard. Try again from the cabinet!' });
      s.events.push({ k: 'win' });
    }
  } else if (r.phase === 'done' && r.t <= 0 && !s.warp) {
    s.warp = { to: 'hub', t: 0.01, by: -1 };
  }
}

export const progress = (p: Player) => p.lap * track.len + track.ds[p.rc.ti] + (p.done ? 1e7 - p.place : 0);

export function raceOrder(s: State) {
  return [...s.players].sort((a, b) => (a.done && b.done ? a.place - b.place : progress(b) - progress(a)));
}

function zap(s: State, p: Player) {
  p.zapCd = 2.4;
  const a = p.rc.ang;
  let best: Player | null = null, bd = 300;
  for (const o of s.players) {
    if (o === p || o.rc.spin > 0) continue;
    const dx = o.rc.x - p.rc.x, dy = o.rc.y - p.rc.y, d = Math.hypot(dx, dy);
    if (d > bd) continue;
    let da = Math.atan2(dy, dx) - a;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) < 0.6) { bd = d; best = o; }
  }
  const x2 = best ? best.rc.x : p.rc.x + Math.cos(a) * 260, y2 = best ? best.rc.y : p.rc.y + Math.sin(a) * 260;
  s.events.push({ k: 'zap', x: p.rc.x, y: p.rc.y, x2, y2 });
  if (best) best.rc.spin = 0.9;
}

function botDrive(s: State, p: Player): Input {
  const look = 14 + Math.round(p.rc.spd / 60);
  const ti = (p.rc.ti + look) % track.n;
  // each bot keeps its own lane
  const lane = (((p.id * 37) % 100) / 100 - 0.5) * track.half * 1.1;
  const a = trackDir(track, ti);
  const tx = track.xs[ti] - Math.sin(a) * lane, ty = track.ys[ti] + Math.cos(a) * lane;
  const dx = tx - p.rc.x, dy = ty - p.rc.y, d = Math.hypot(dx, dy) || 1;
  const inp = noInput();
  inp.mx = dx / d;
  inp.my = dy / d;
  // zap someone just ahead now and then
  if (p.zapCd <= 0 && s.players.some((o) => o !== p && Math.hypot(o.rc.x - p.rc.x, o.rc.y - p.rc.y) < 220 && progress(o) > progress(p)) && Math.random() < 0.02) inp.atk = 1;
  return inp;
}

// ---------- shop and workbench ----------

export function buy(s: State, pid: number, what: 'prize' | 'up', id: string): string {
  const p = s.players.find((x) => x.id === pid);
  const who = p?.name ?? 'Someone';
  if (what === 'prize') {
    const pz = PRIZES.find((x) => x.id === id);
    if (!pz || s.prog.prizes.includes(id)) return '';
    if (s.prog.tickets < pz.cost) return `Not enough tickets for the ${pz.name}.`;
    s.prog.tickets -= pz.cost;
    s.prog.prizes.push(id);
    s.events.push({ k: 'toast', text: `${who} got the ${pz.name} for the arcade!` });
    s.events.push({ k: 'pick', p: pid, what: 'chest' });
    return '';
  }
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) return '';
  const lvl = s.prog.up[u.id];
  if (lvl >= u.max) return '';
  const c = upgradeCost(u, lvl);
  if (s.prog.cubes < c.cubes || s.prog.tickets < c.tickets) return `You need ${c.cubes} cubes and ${c.tickets} tickets.`;
  s.prog.cubes -= c.cubes;
  s.prog.tickets -= c.tickets;
  s.prog.up[u.id] = lvl + 1;
  for (const o of s.players) { const was = o.maxHp; o.maxHp = playerMaxHp(s, o.hero); o.hp += o.maxHp - was; }
  s.events.push({ k: 'toast', text: `${who} crafted ${u.name} ${lvl + 1}!` });
  s.events.push({ k: 'pick', p: pid, what: 'chest' });
  return '';
}

// ---------- what gets drawn (and sent to friends) ----------

export interface VP {
  id: number; name: string; hero: number; bot: boolean; x: number; y: number; face: number; hp: number; max: number;
  down: number; roll: boolean; inv: boolean; atk: number; boost: boolean; spc: number;
  lap: number; place: number; done: boolean; spin: boolean; ti: number; spd: number; zap: number;
}
export interface VE { id: number; kind: EnemyKind; x: number; y: number; hp: number; max: number; face: number; hit: boolean; tele: number; awake: boolean }
export interface VS { id: number; kind: Shot['kind']; x: number; y: number; a: number }
export interface VK { id: number; kind: Pickup['kind']; x: number; y: number }
export interface VA { id: number; kind: Ally['kind']; x: number; y: number; face: number }

export interface View {
  t: number;
  zone: ZoneId;
  rev: number;
  players: VP[];
  enemies: VE[];
  shots: VS[];
  pickups: VK[];
  allies: VA[];
  prog: Progress;
  keys: number;
  portal: { x: number; y: number } | null;
  warp: { to: ZoneId; t: number } | null;
  race: RaceState | null;
  tide: { wave: number; phase: TideState['phase']; t: number; hp: number; max: number; left: number } | null;
}

export function toView(s: State): View {
  const rail = s.zone === 'rail';
  return {
    t: s.t,
    zone: s.zone,
    rev: s.zoneRev,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, hero: p.hero, bot: p.bot, x: rail ? p.rc.x : p.x, y: rail ? p.rc.y : p.y, face: rail ? p.rc.ang : p.face,
      hp: p.hp, max: p.maxHp, down: p.down, roll: p.rollT > 0 || p.dashT > 0, inv: p.inv > 0, atk: Math.max(0, p.atkAnim), boost: p.boostT > 0 || p.rc.rboost > 0,
      spc: Math.max(0, p.spcCd), lap: p.lap, place: p.place, done: !!p.done, spin: p.rc.spin > 0, ti: p.rc.ti, spd: p.rc.spd, zap: Math.max(0, p.zapCd),
    })),
    enemies: s.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, max: e.maxHp, face: e.face, hit: e.hit > 0, tele: Math.max(0, e.tele), awake: !!e.awake })),
    shots: s.shots.map((h) => ({ id: h.id, kind: h.kind, x: h.x, y: h.y, a: Math.atan2(h.vy, h.vx) })),
    pickups: s.pickups.map((k) => ({ id: k.id, kind: k.kind, x: k.x, y: k.y })),
    allies: s.allies.map((a) => ({ id: a.id, kind: a.kind, x: a.x, y: a.y, face: a.face })),
    prog: s.prog,
    keys: s.keys,
    portal: s.portal,
    warp: s.warp ? { to: s.warp.to, t: s.warp.t } : null,
    race: s.race ? { ...s.race } : null,
    tide: s.tide ? { wave: s.tide.wave, phase: s.tide.phase, t: s.tide.t, hp: s.tide.hp, max: s.tide.max, left: s.tide.queue.length + s.enemies.length } : null,
  };
}

// Packed for the network: numbers rounded, short arrays instead of objects.
const r1 = (v: number) => Math.round(v);
const r2 = (v: number) => Math.round(v * 100) / 100;
const KINDS_S: Shot['kind'][] = ['bolt', 'orb', 'laser', 'ball', 'grav', 'arrow', 'bullet', 'ebolt', 'cube', 'spark'];
const KINDS_E: EnemyKind[] = ['glitchling', 'golem', 'wisp', 'bat', 'warden', 'heart', 'crawler'];
const KINDS_K: Pickup['kind'][] = ['ticket', 'cube', 'heart', 'key', 'chest'];
const ZONES: ZoneId[] = ['hub', 'blockdeep', 'rail', 'tide'];

export type Packed = ReturnType<typeof packView>;

export function packView(v: View) {
  return {
    t: r2(v.t),
    z: ZONES.indexOf(v.zone),
    rv: v.rev,
    pl: v.players.map((p) => [p.id, p.name, p.hero, p.bot ? 1 : 0, r1(p.x), r1(p.y), r2(p.face), r1(p.hp), r1(p.max), r2(p.down), (p.roll ? 1 : 0) | (p.inv ? 2 : 0) | (p.boost ? 4 : 0) | (p.done ? 8 : 0) | (p.spin ? 16 : 0), r2(p.atk), r2(p.spc), p.lap, p.place, p.ti, r1(p.spd), r2(p.zap)] as const),
    en: v.enemies.map((e) => [e.id, KINDS_E.indexOf(e.kind), r1(e.x), r1(e.y), r1(e.hp), r1(e.max), r2(e.face), (e.hit ? 1 : 0) | (e.awake ? 2 : 0), r2(e.tele)] as const),
    sh: v.shots.map((h) => [h.id, KINDS_S.indexOf(h.kind), r1(h.x), r1(h.y), r2(h.a)] as const),
    pk: v.pickups.map((k) => [k.id, KINDS_K.indexOf(k.kind), r1(k.x), r1(k.y)] as const),
    al: v.allies.map((a) => [a.id, a.kind === 'pet' ? 1 : 0, r1(a.x), r1(a.y), r2(a.face)] as const),
    pg: v.prog,
    k: v.keys,
    po: v.portal ? [r1(v.portal.x), r1(v.portal.y)] : null,
    w: v.warp ? [ZONES.indexOf(v.warp.to), r2(v.warp.t)] : null,
    rc: v.race ? [v.race.phase, r2(v.race.t), v.race.finished] : null,
    td: v.tide ? [v.tide.wave, v.tide.phase, r2(v.tide.t), r1(v.tide.hp), v.tide.max, v.tide.left] : null,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function unpackView(d: any): View | null {
  if (!d || typeof d !== 'object' || !Array.isArray(d.pl)) return null;
  const n = (x: unknown) => Number(x) || 0;
  return {
    t: n(d.t),
    zone: ZONES[n(d.z)] ?? 'hub',
    rev: n(d.rv),
    players: d.pl.map((p: any[]) => ({
      id: n(p[0]), name: String(p[1] ?? '').slice(0, 16), hero: Math.max(0, Math.min(HEROES.length - 1, n(p[2]))), bot: !!p[3], x: n(p[4]), y: n(p[5]), face: n(p[6]),
      hp: n(p[7]), max: n(p[8]) || 1, down: n(p[9]), roll: !!(p[10] & 1), inv: !!(p[10] & 2), boost: !!(p[10] & 4), done: !!(p[10] & 8), spin: !!(p[10] & 16),
      atk: n(p[11]), spc: n(p[12]), lap: n(p[13]), place: n(p[14]), ti: n(p[15]), spd: n(p[16]), zap: n(p[17]),
    })),
    enemies: (d.en ?? []).map((e: any[]) => ({ id: n(e[0]), kind: KINDS_E[n(e[1])] ?? 'glitchling', x: n(e[2]), y: n(e[3]), hp: n(e[4]), max: n(e[5]) || 1, face: n(e[6]), hit: !!(e[7] & 1), awake: !!(e[7] & 2), tele: n(e[8]) })),
    shots: (d.sh ?? []).map((h: any[]) => ({ id: n(h[0]), kind: KINDS_S[n(h[1])] ?? 'bolt', x: n(h[2]), y: n(h[3]), a: n(h[4]) })),
    pickups: (d.pk ?? []).map((k: any[]) => ({ id: n(k[0]), kind: KINDS_K[n(k[1])] ?? 'ticket', x: n(k[2]), y: n(k[3]) })),
    allies: (d.al ?? []).map((a: any[]) => ({ id: n(a[0]), kind: a[1] ? 'pet' : 'turret', x: n(a[2]), y: n(a[3]), face: n(a[4]) })),
    prog: { ...newProgress(), ...(d.pg ?? {}) },
    keys: n(d.k),
    portal: Array.isArray(d.po) ? { x: n(d.po[0]), y: n(d.po[1]) } : null,
    warp: Array.isArray(d.w) ? { to: ZONES[n(d.w[0])] ?? 'hub', t: n(d.w[1]) } : null,
    race: Array.isArray(d.rc) ? { phase: d.rc[0], t: n(d.rc[1]), finished: n(d.rc[2]) } : null,
    tide: Array.isArray(d.td) ? { wave: n(d.td[0]), phase: d.td[1], t: n(d.td[2]), hp: n(d.td[3]), max: n(d.td[4]) || 1, left: n(d.td[5]) } : null,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Builds the zone's map on a friend's device: the same seed makes the same caverns, then the changes so far. */
export function zoneMap(zone: ZoneId, seed: number, changes: [number, number][]): TileMap | null {
  const m = zone === 'hub' ? hubMap() : zone === 'blockdeep' ? caveMap(seed).map : zone === 'tide' ? meadowMap() : null;
  if (m) for (const [i, v] of changes) if (i >= 0 && i < m.t.length) m.t[i] = v;
  return m;
}

export { rng };

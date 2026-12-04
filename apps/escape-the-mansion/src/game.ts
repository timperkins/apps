// The simulation: Lenny, guards, dogs, traps, items, throws, noise and Jeff.
import { castRay, findPath, generateLevel, isWall, lineOfSight, type LevelData, type Pt } from './level';
import { TILE, locationIndex } from './themes';
import { KEEPSAKES, type Keepsake } from './keepsakes';
import { MATERIAL, TOPPLES, type Instrument, type Prop } from './props';
import type { ItemKind } from './sprites';
import { lennyStage, jeffStage } from './sprites';
import { CARRY, itemWeights, stats, type Ranks, type Stats } from './powerups';
import { Rng } from './rng';
import { JEFF_CAMEO, JEFF_FINAL_CHASE, JEFF_FIRE, JEFF_MESS, JEFF_WALL, LENNY_CAMEO, freshLine, stageLines } from './story';

const T = TILE;
/** The smoke bomb's cloud: big, and nobody can see or catch Lenny inside it. */
export const SMOKE_R = T * 4;
const SMOKE_T = 9;
/** How long Jeff's bathrobe disguises Lenny. */
export const ROBE_T = 10;
const INSTRUMENT_NOTE: Record<Instrument, string> = { harp: '#e8c860', cello: '#e07a3a', drum: '#e04a4a', piano: '#8ab0ff' };
export type Face = 'down' | 'up' | 'left' | 'right';

export interface Player {
  x: number;
  y: number;
  face: Face;
  ang: number;
  moving: boolean;
  anim: number;
  hearts: number;
  invuln: number;
  held: ItemKind | null;
  count: number;
  inSmoke: boolean;
  twitchT: number;
  danger: number; // 0..1, highest alert of anything watching
  disguise: number; // seconds left in Jeff's bathrobe
}

/** A decoration Lenny can knock over or smash (from the third location on). */
export interface PropState {
  x: number; // tile
  y: number;
  kind: Prop;
  broken: boolean;
  t: number; // seconds since smashed
  dir: number; // which way it toppled
}
/** Mess left on the floor by a smashed prop or a sledgehammered wall. */
export interface Mess {
  x: number;
  y: number;
  kind: 'shards' | 'splinters' | 'rubble' | 'fluff' | 'bolts' | 'dust';
  seed: number;
  size: number;
}
/** A flying chunk of a smashed prop (sx, sy index into the prop's sprite). */
export interface Debris {
  prop: PropState;
  sx: number;
  sy: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  vr: number;
}
export interface InstrumentState {
  x: number;
  y: number;
  kind: Instrument;
  wall: Pt[];
  played: boolean;
  t: number;
}
/** Level 4: Hannah, locked in a cell, and her two cats. */
export interface Hannah {
  x: number;
  y: number;
  state: 'locked' | 'free' | 'gone';
  t: number;
  path: Pt[];
  ang: number;
  anim: number;
  moving: boolean;
  called: boolean; // has she called out to Lenny yet
  trail: Pt[]; // where she has been, for the cats to follow
  cats: { x: number; y: number; ang: number; anim: number; moving: boolean }[];
}

export interface Note {
  x: number;
  y: number;
  t: number;
  color: string;
}

export type GuardState = 'patrol' | 'investigate' | 'look' | 'chase' | 'search' | 'return' | 'ko';
export interface Guard {
  x: number;
  y: number;
  route: Pt[];
  wp: number;
  wpDir: number;
  state: GuardState;
  ang: number;
  alert: number;
  path: Pt[];
  repath: number;
  target: Pt | null;
  lastSeen: Pt | null;
  lost: number;
  timer: number;
  ko: number;
  variant: number;
  anim: number;
  moving: boolean;
  sentry: boolean;
  lookBase: number;
  armored: boolean;
}

export type DogState = 'wander' | 'idle' | 'chase' | 'eat' | 'retreat' | 'ko';
export interface Dog {
  x: number;
  y: number;
  cells: Pt[];
  state: DogState;
  path: Pt[];
  timer: number;
  repath: number;
  ang: number;
  ko: number;
  anim: number;
  moving: boolean;
  meat: Meat | null;
  alert: number;
}

export interface Laser {
  a: Pt;
  b: Pt;
  period: number;
  offset: number;
  duty: number;
  on: boolean;
  warn: boolean;
}
export interface Camera {
  x: number;
  y: number;
  base: number;
  sweep: number;
  speed: number;
  ang: number;
  alert: number;
  cooldown: number;
  disabled: number;
}
export interface Spike {
  tx: number;
  ty: number;
  period: number;
  offset: number;
  state: 0 | 1 | 2; // down, warning, up
}
export interface Item {
  x: number;
  y: number;
  kind: ItemKind;
  count: number;
  alive: boolean;
  bob: number;
}
export interface Proj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: ItemKind;
  dist: number;
  max: number;
  z: number;
  spin: number;
}
export interface Meat {
  x: number;
  y: number;
  t: number;
  eaten: boolean;
}
export interface Cloud {
  x: number;
  y: number;
  r: number;
  t: number;
  max: number;
}
export interface Toy {
  x: number;
  y: number;
  t: number;
  tick: number;
}
export interface Ring {
  x: number;
  y: number;
  r: number;
  t: number;
  color: string;
}
export interface Popup {
  x: number;
  y: number;
  text: string;
  t: number;
  color: string;
}
export interface Bubble {
  who: 'jeff' | 'lenny' | 'hannah';
  text: string;
  t: number;
}
export interface Jeff {
  x: number;
  y: number;
  mode: 'cameo' | 'boss';
  t: number;
  visible: boolean;
  stun: number;
  path: Pt[];
  repath: number;
  ang: number;
  anim: number;
  moving: boolean;
  shout: number;
}
export interface Poof {
  x: number;
  y: number;
  t: number;
}

export type GameEvent =
  | { type: 'sfx'; name: string; x?: number; y?: number }
  | { type: 'xp'; amount: number; reason: string }
  | { type: 'caught'; reason: 'guard' | 'health' | 'jeff' }
  | { type: 'complete'; ghost: boolean; time: number }
  | { type: 'keepsake'; id: Keepsake }
  | { type: 'spotted' }
  | { type: 'hint'; text: string }
  | { type: 'intercom'; text: string };

export interface Input {
  mx: number;
  my: number;
  action: boolean; // pressed this frame
}

export class Game {
  L: LevelData;
  level: number;
  ranks: Ranks;
  st: Stats;
  p!: Player;
  guards: Guard[] = [];
  dogs: Dog[] = [];
  lasers: Laser[] = [];
  cameras: Camera[] = [];
  spikes: Spike[] = [];
  items: Item[] = [];
  projs: Proj[] = [];
  meats: Meat[] = [];
  clouds: Cloud[] = [];
  toys: Toy[] = [];
  rings: Ring[] = [];
  popups: Popup[] = [];
  poofs: Poof[] = [];
  bubbles: Bubble[] = [];
  jeff: Jeff | null = null;
  cameoDone = false;
  intercomT = 0;
  time = 0;
  spotted = false;
  over: 'caught' | 'complete' | null = null;
  overT = 0;
  overReason: 'guard' | 'health' | 'jeff' = 'guard';
  events: GameEvent[] = [];
  rng: Rng;
  dropGuard: Item | null = null;
  shake = 0;
  stage: number;
  jstage: number;
  props: PropState[] = [];
  debris: Debris[] = [];
  instruments: InstrumentState[] = [];
  notes: Note[] = [];
  /** Bumped whenever walls open, so the renderer repaints the map. */
  gridRev = 0;
  private baseGrid: Uint8Array;
  /** Finale: the torch Lenny knocked over, and how long the fire has burned. */
  torchesDown: boolean[] = [];
  fire: { x: number; y: number; t: number } | null = null;
  hannah: Hannah | null = null;
  /** Once Hannah is out she stays out, even if Lenny is caught later. */
  hannahFreed = false;
  readonly smashable: boolean;
  private limoHintT = -10;
  /** Item mazes: whether Lenny has picked up his thing yet. */
  keepsakeGot = false;
  private keepsakeHintT = -10;
  mess: Mess[] = [];
  /** Smashing streak: smashes in quick succession build a combo for bonus XP. */
  combo = 0;
  private comboT = 0;
  /** A few frames' pause on a big smash, for weight. */
  hitstop = 0;
  /** Walls Lenny has sledgehammered through (tile indices), this attempt. */
  brokenWalls = new Set<number>();
  private messRants = 0;

  /** totalMess: how much Lenny has smashed over the whole game; it frazzles Jeff sooner. */
  constructor(level: number, ranks: Ranks, totalMess = 0) {
    this.level = level;
    this.ranks = ranks;
    this.st = stats(ranks);
    this.L = generateLevel(level, itemWeights(ranks, level), this.st.itemScale);
    this.baseGrid = this.L.grid.slice();
    this.smashable = level < 50 && locationIndex(level) >= 2;
    this.rng = new Rng(this.L.seed + 99);
    this.stage = lennyStage(level);
    this.jstage = Math.min(4, jeffStage(level) + (totalMess >= 150 ? 2 : totalMess >= 50 ? 1 : 0));
    this.reset();
  }

  /** Puts everything back where it started (used when Lenny is caught). */
  reset() {
    const L = this.L;
    this.rng = new Rng(L.seed + 99);
    this.time = 0;
    this.spotted = false;
    this.over = null;
    this.overT = 0;
    this.projs = [];
    this.meats = [];
    this.clouds = [];
    this.toys = [];
    this.rings = [];
    this.popups = [];
    this.poofs = [];
    this.bubbles = [];
    this.cameoDone = false;
    this.intercomT = 25 + this.rng.next() * 25;
    this.dropGuard = null;
    this.p = {
      x: L.start.x,
      y: L.start.y,
      face: 'down',
      ang: Math.PI / 2,
      moving: false,
      anim: 0,
      hearts: this.st.maxHearts,
      invuln: 0,
      held: null,
      count: 0,
      inSmoke: false,
      twitchT: 2,
      danger: 0,
      disguise: 0,
    };
    // walls opened by instruments close again
    if (this.gridRev > 0 || L.grid.some((v, i) => v !== this.baseGrid[i])) {
      L.grid.set(this.baseGrid);
      this.gridRev++;
    }
    this.props = L.props.map((pr) => ({ ...pr, broken: false, t: 0, dir: 1 }));
    this.debris = [];
    this.mess = [];
    this.smashCount = 0;
    this.combo = 0;
    this.comboT = 0;
    this.hitstop = 0;
    this.messRants = 0;
    this.brokenWalls = new Set();
    this.keepsakeGot = false;
    this.keepsakeHintT = -10;
    this.notes = [];
    this.instruments = L.instruments.map((i) => ({ ...i, played: false, t: 0 }));
    this.torchesDown = L.torches.map(() => false);
    this.fire = null;
    this.hannah = null;
    if (L.hannah) {
      if (this.hannahFreed) {
        for (const t of L.hannah.gate) L.grid[t.y * L.w + t.x] = 0;
        this.gridRev++;
      } else {
        const h = L.hannah;
        this.hannah = {
          x: h.x - 8,
          y: h.y,
          state: 'locked',
          t: 0,
          path: [],
          ang: Math.PI / 2,
          anim: 0,
          moving: false,
          called: false,
          trail: [],
          cats: [
            { x: h.x + 10, y: h.y + 10, ang: 0, anim: 0, moving: false },
            { x: h.x + 12, y: h.y - 8, ang: Math.PI, anim: 0, moving: false },
          ],
        };
      }
    }
    this.guards = L.guards.map((g) => ({
      x: g.route[0].x,
      y: g.route[0].y,
      route: g.route,
      wp: 0,
      wpDir: 1,
      state: 'patrol' as GuardState,
      ang: Math.PI / 2,
      alert: 0,
      path: [],
      repath: 0,
      target: null,
      lastSeen: null,
      lost: 0,
      timer: 0,
      ko: 0,
      variant: g.variant,
      anim: 0,
      moving: false,
      sentry: g.route.length === 1,
      lookBase: this.rng.next() * Math.PI * 2,
      armored: !!g.armored,
    }));
    this.dogs = L.dogs.map((d) => ({
      x: d.home.x,
      y: d.home.y,
      cells: d.cells,
      state: 'idle' as DogState,
      path: [],
      timer: this.rng.next() * 2,
      repath: 0,
      ang: 0,
      ko: 0,
      anim: 0,
      moving: false,
      meat: null,
      alert: 0,
    }));
    this.lasers = L.lasers.map((l) => ({ ...l, on: false, warn: false }));
    this.cameras = L.cameras.map((c) => ({ ...c, ang: c.base, alert: 0, cooldown: 0, disabled: 0 }));
    this.spikes = L.spikes.map((s) => ({ ...s, state: 0 as const }));
    this.items = L.items.map((i) => ({ ...i, count: 1, alive: true, bob: this.rng.next() * 6 }));
    this.jeff = null;
    if (L.final) {
      // Jeff is waiting a little way down the drive and chases Lenny the whole level
      const p = findPath(L, L.start.x, L.start.y, L.exit.x, L.exit.y, 100000) ?? [];
      const spot = p[Math.min(p.length - 1, 16)] ?? L.exit;
      // a moment's head start while he bellows
      this.jeff = { x: spot.x, y: spot.y, mode: 'boss', t: 0, visible: true, stun: 2.5, path: [], repath: 0, ang: 0, anim: 0, moving: false, shout: 0.2 };
      this.bubbles.push({ who: 'jeff', text: 'LENNYYYY! Get back here!', t: 0 });
    }
  }

  emit(e: GameEvent) {
    this.events.push(e);
  }
  popup(x: number, y: number, text: string, color = '#fff') {
    this.popups.push({ x, y, text, t: 0, color });
  }
  say(who: 'jeff' | 'lenny' | 'hannah', text: string) {
    this.bubbles = this.bubbles.filter((b) => b.who !== who);
    this.bubbles.push({ who, text, t: 0 });
  }

  // ------------------------------------------------------------ movement helpers

  private blocked(x: number, y: number, hw: number, hh: number) {
    return (
      isWall(this.L, Math.floor((x - hw) / T), Math.floor((y - hh) / T)) ||
      isWall(this.L, Math.floor((x + hw) / T), Math.floor((y - hh) / T)) ||
      isWall(this.L, Math.floor((x - hw) / T), Math.floor((y + hh) / T)) ||
      isWall(this.L, Math.floor((x + hw) / T), Math.floor((y + hh) / T))
    );
  }

  private moveBox(e: { x: number; y: number }, dx: number, dy: number, hw = 8, hh = 7) {
    if (dx && !this.blocked(e.x + dx, e.y, hw, hh)) e.x += dx;
    else if (dx) {
      // slide around corners: nudge vertically if almost aligned with an opening
      for (const n of [3, -3, 6, -6]) {
        if (!this.blocked(e.x + dx, e.y + n, hw, hh) && !this.blocked(e.x, e.y + n, hw, hh)) {
          e.y += Math.sign(n) * Math.min(Math.abs(n), Math.abs(dx));
          break;
        }
      }
    }
    if (dy && !this.blocked(e.x, e.y + dy, hw, hh)) e.y += dy;
    else if (dy) {
      for (const n of [3, -3, 6, -6]) {
        if (!this.blocked(e.x + n, e.y + dy, hw, hh) && !this.blocked(e.x + n, e.y, hw, hh)) {
          e.x += Math.sign(n) * Math.min(Math.abs(n), Math.abs(dy));
          break;
        }
      }
    }
  }

  /** Moves toward a point; returns true when it arrives. */
  private stepTo(e: { x: number; y: number; ang: number; moving: boolean }, tx: number, ty: number, speed: number, dt: number) {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      e.x = tx;
      e.y = ty;
      return true;
    }
    const s = Math.min(d, speed * dt);
    e.x += (dx / d) * s;
    e.y += (dy / d) * s;
    e.ang = turnToward(e.ang, Math.atan2(dy, dx), 10 * dt);
    e.moving = true;
    return s >= d - 0.01;
  }

  private followPath(e: { x: number; y: number; ang: number; moving: boolean; path: Pt[] }, speed: number, dt: number) {
    let budget = dt;
    while (e.path.length && budget > 0) {
      const n = e.path[0];
      const d = Math.hypot(n.x - e.x, n.y - e.y);
      const need = d / speed;
      if (need <= budget) {
        this.stepTo(e, n.x, n.y, speed, need + 0.0001);
        e.path.shift();
        budget -= need;
      } else {
        this.stepTo(e, n.x, n.y, speed, budget);
        budget = 0;
      }
    }
    return e.path.length === 0;
  }

  private pathTo(from: { x: number; y: number }, to: Pt): Pt[] {
    return findPath(this.L, from.x, from.y, to.x, to.y) ?? [];
  }

  inSmoke(x: number, y: number) {
    return this.clouds.some((c) => Math.hypot(c.x - x, c.y - y) < c.r * Math.min(1, c.t * 3, (c.max - c.t) * 1.5 + 0.2));
  }

  /** Can something at (x,y) facing ang see Lenny? */
  private sees(x: number, y: number, ang: number, range: number, fov: number) {
    const p = this.p;
    const px = p.x;
    const py = p.y - 8;
    const d = Math.hypot(px - x, py - y);
    if (d > range) return 0;
    if (p.inSmoke || p.disguise > 0 || this.inSmoke(x, y)) return 0;
    if (Math.abs(angDiff(Math.atan2(py - y, px - x), ang)) > fov / 2 && d > T * 0.9) return 0;
    if (!lineOfSight(this.L, x, y, px, py)) return 0;
    return 1 - d / range;
  }

  // ------------------------------------------------------------ noise

  noise(x: number, y: number, radius: number, color = 'rgba(255,255,255,0.6)', credit = false) {
    this.rings.push({ x, y, r: radius, t: 0, color });
    let reacted = 0;
    for (const g of this.guards) {
      if (g.state === 'ko' || g.state === 'chase') continue;
      if (Math.hypot(g.x - x, g.y - y) > radius) continue;
      const path = this.pathTo(g, { x, y });
      if (!path.length && Math.hypot(g.x - x, g.y - y) > T) continue;
      g.state = 'investigate';
      g.path = path;
      g.target = { x, y };
      g.timer = 0;
      g.alert = Math.max(g.alert, 0.2);
      reacted++;
    }
    if (credit && reacted) {
      this.emit({ type: 'xp', amount: 5 * reacted, reason: 'Distraction' });
      this.popup(x, y - 20, reacted > 1 ? `Distracted ${reacted}!` : 'Distracted!', '#9fe0ff');
    }
    return reacted;
  }

  // ------------------------------------------------------------ update

  update(dt: number, input: Input) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 2);
    this.events.length = 0;

    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 0.8);
    for (const pp of this.popups) pp.t += dt;
    this.popups = this.popups.filter((pp) => pp.t < 1.4);
    for (const pf of this.poofs) pf.t += dt;
    this.poofs = this.poofs.filter((pf) => pf.t < 0.7);
    for (const b of this.bubbles) b.t += dt;
    this.bubbles = this.bubbles.filter((b) => b.t < 3.6);

    if (this.over) {
      this.overT += dt;
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }

    this.updatePlayer(dt, input);
    this.updateTraps(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.updateGuards(dt);
    this.updateDogs(dt);
    this.updateCameras(dt);
    this.updateJeff(dt);
    this.updateHannah(dt);

    // danger level for Lenny's nervous animation
    let danger = 0;
    for (const g of this.guards) if (g.state !== 'ko') danger = Math.max(danger, g.state === 'chase' ? 1 : g.alert);
    for (const c of this.cameras) danger = Math.max(danger, c.alert);
    for (const d of this.dogs) if (d.state === 'chase') danger = 1;
    this.p.danger = danger;

    // exit
    const L = this.L;
    if (Math.hypot(this.p.x - L.exit.x, this.p.y - L.exit.y) < 26 && L.final && !this.fire) {
      if (this.time - this.limoHintT > 3) {
        this.limoHintT = this.time;
        this.emit({ type: 'hint', text: 'Not yet! Knock over one of the torches first. Set the place alight.' });
        this.say('lenny', 'Not without a goodbye present.');
      }
    } else if (Math.hypot(this.p.x - L.exit.x, this.p.y - L.exit.y) < 26 && L.keepsake && !this.keepsakeGot) {
      if (this.time - this.keepsakeHintT > 3) {
        this.keepsakeHintT = this.time;
        this.emit({ type: 'hint', text: 'Something of yours is hidden in this maze. Find it before you leave!' });
        this.say('lenny', this.rng.pick(["Hang on. Something's here. I can feel it.", 'Not yet. Jeff hid something of mine in here.']));
      }
    } else if (Math.hypot(this.p.x - L.exit.x, this.p.y - L.exit.y) < 26) {
      this.over = 'complete';
      this.overT = 0;
      this.emit({ type: 'complete', ghost: !this.spotted, time: this.time });
    }
  }

  private updatePlayer(dt: number, input: Input) {
    const p = this.p;
    p.invuln = Math.max(0, p.invuln - dt);
    p.twitchT -= dt;
    if (p.twitchT < -0.18) p.twitchT = this.stage === 0 ? 0.8 + this.rng.next() * 2 : 2 + this.rng.next() * 4;

    const mag = Math.min(1, Math.hypot(input.mx, input.my));
    p.moving = mag > 0.15;
    if (p.moving) {
      const ang = Math.atan2(input.my, input.mx);
      p.ang = ang;
      const sp = this.st.speed * (0.35 + 0.65 * mag);
      this.moveBox(p, Math.cos(ang) * sp * dt, Math.sin(ang) * sp * dt);
      p.anim += dt * sp * 0.06;
      p.face = faceOf(ang);
    }
    p.inSmoke = this.inSmoke(p.x, p.y);
    if (p.disguise > 0) {
      p.disguise = Math.max(0, p.disguise - dt);
      if (p.disguise === 0) {
        this.poofs.push({ x: p.x, y: p.y - 12, t: 0 });
        this.popup(p.x, p.y - 40, 'Robe off!', '#ffb0c0');
      }
    }
    this.touchThings(p);

    // Lenny's thing, in an item maze
    const ks = this.L.keepsake;
    if (ks && !this.keepsakeGot && Math.hypot(ks.x - p.x, ks.y - (p.y - 4)) < 20) {
      this.keepsakeGot = true;
      const info = KEEPSAKES[this.level];
      this.say('lenny', info.line);
      this.popup(ks.x, ks.y - 16, `Found ${info.name}!`, '#ffe28a');
      for (let i = 0; i < 3; i++) this.rings.push({ x: ks.x, y: ks.y, r: T * (1.5 + i), t: -i * 0.12, color: 'rgba(255,226,138,0.8)' });
      this.emit({ type: 'sfx', name: 'treasure' });
      this.emit({ type: 'xp', amount: 15, reason: 'Keepsake' });
      this.emit({ type: 'keepsake', id: info.id });
      this.emit({ type: 'hint', text: `Lenny found ${info.name}! Now get to the exit.` });
    }

    // pick up
    if (this.dropGuard && Math.hypot(this.dropGuard.x - p.x, this.dropGuard.y - p.y) > 22) this.dropGuard = null;
    for (const it of this.items) {
      if (!it.alive || it === this.dropGuard) continue;
      if (Math.hypot(it.x - p.x, it.y - (p.y - 4)) > 18) continue;
      if (it.kind === 'bandage') {
        if (p.hearts < this.st.maxHearts) {
          it.alive = false;
          p.hearts++;
          this.popup(it.x, it.y - 10, '+1 heart', '#ff8a8a');
          this.emit({ type: 'sfx', name: 'heal' });
        }
        continue;
      }
      const cap = CARRY[it.kind] + this.st.carryBonus;
      if (p.held === null || (p.held === it.kind && p.count < cap)) {
        const take = Math.min(it.count, cap - (p.held === it.kind ? p.count : 0));
        p.held = it.kind;
        p.count += take;
        it.count -= take;
        if (it.count <= 0) it.alive = false;
        this.emit({ type: 'sfx', name: 'pickup' });
        this.emit({ type: 'xp', amount: 1, reason: 'Pickup' });
        this.popup(it.x, it.y - 10, it.kind === 'robe' ? "Jeff's bathrobe!" : it.kind === 'hammer' ? 'Sledgehammer!' : `+${take} ${it.kind}`, '#ffe28a');
        if (it.kind === 'robe') this.emit({ type: 'hint', text: "Jeff's spare bathrobe! Use it and nobody will recognise you for 10 seconds." });
        if (it.kind === 'hammer') {
          this.emit({ type: 'hint', text: 'A sledgehammer! Walk up to a wall and use it to smash straight through. One swing only.' });
          this.say('lenny', this.rng.pick(['Oh, this is going to be FUN.', "Knock knock, Jeff.", 'Who needs doors?']));
        }
      } else if (p.held !== it.kind) {
        // swap what you're holding for this
        const dropped: Item = { x: p.x, y: p.y + 2, kind: p.held, count: p.count, alive: true, bob: 0 };
        this.items.push(dropped);
        this.dropGuard = dropped;
        p.held = it.kind;
        p.count = Math.min(it.count, cap);
        it.alive = false;
        this.emit({ type: 'sfx', name: 'pickup' });
        this.popup(it.x, it.y - 10, `Swapped for ${it.kind}`, '#ffe28a');
      }
    }
    this.items = this.items.filter((i) => i.alive);

    if (input.action) this.useHeld();
  }

  /** Smash decorations, play instruments and knock over the finale torches. */
  private touchThings(p: Player) {
    const near = (tx: number, ty: number, r: number) => Math.hypot((tx + 0.5) * T - p.x, (ty + 0.55) * T - p.y) < r;
    if (this.smashable && p.moving) {
      for (const pr of this.props) {
        if (pr.broken || !near(pr.x, pr.y, 15)) continue;
        this.smash(pr, p);
      }
    }
    for (const ins of this.instruments) {
      if (ins.played || !near(ins.x, ins.y, 17)) continue;
      this.playInstrument(ins);
    }
    this.L.torches.forEach((t, i) => {
      if (this.torchesDown[i] || !near(t.x, t.y, 17)) return;
      this.torchesDown[i] = true;
      this.light(t, p);
    });
  }

  private smash(pr: PropState, p: Player) {
    pr.broken = true;
    pr.t = 0;
    pr.dir = p.x < (pr.x + 0.5) * T ? 1 : -1;
    const cx = (pr.x + 0.5) * T;
    const cy = (pr.y + 0.6) * T;
    const topple = TOPPLES.has(pr.kind);
    // chunks of the sprite fly out and settle on the floor (and stay there)
    const n = topple ? 12 : 26;
    for (let i = 0; i < n; i++) {
      const sx = 1 + this.rng.int(0, 6);
      const sy = (topple ? 3 : 1) + this.rng.int(0, 6);
      const a = (topple ? (pr.dir > 0 ? 0 : Math.PI) : 0) + (this.rng.next() - 0.5) * (topple ? 1.8 : Math.PI * 2);
      const sp = 40 + this.rng.next() * (topple ? 70 : 130);
      this.debris.push({
        prop: pr,
        sx,
        sy,
        x: cx - 16 + sx * 4 + 2,
        y: cy,
        z: 24 - sy * 3,
        vx: Math.cos(a) * sp + (p.moving ? Math.cos(p.ang) * 40 : 0),
        vy: Math.sin(a) * sp * 0.6 + 10,
        vz: 50 + this.rng.next() * 90,
        rot: 0,
        vr: (this.rng.next() - 0.5) * 22,
      });
    }
    const m = MATERIAL[pr.kind];
    // and a mess on the floor that stays for the rest of the level
    const messKind: Mess['kind'] = m === 'glass' ? 'shards' : m === 'wood' ? 'splinters' : m === 'stone' ? 'rubble' : m === 'soft' ? 'fluff' : 'bolts';
    for (let i = 0; i < 3; i++)
      this.mess.push({ x: cx + (this.rng.next() - 0.5) * 34 + pr.dir * (topple ? 10 : 0), y: cy + 2 + (this.rng.next() - 0.3) * 14, kind: messKind, seed: this.rng.int(0, 9999), size: 0.8 + this.rng.next() * 0.6 });
    this.mess.push({ x: cx, y: cy + 4, kind: 'dust', seed: this.rng.int(0, 9999), size: 1.2 });
    this.poofs.push({ x: cx, y: cy - 6, t: 0 });
    if (!topple) this.poofs.push({ x: cx + (this.rng.next() - 0.5) * 16, y: cy - 14, t: -0.08 });
    this.emit({ type: 'sfx', name: m === 'glass' ? 'shatter' : m === 'metal' ? 'clang' : m === 'stone' ? 'crumble' : m === 'soft' ? 'thump' : 'crash' });
    this.emit({ type: 'sfx', name: 'smash' });
    const words: Record<string, string[]> = {
      glass: ['CRASH!', 'SMASH!', 'TINKLE!', 'KSSSH!'],
      wood: ['CRACK!', 'THUNK!', 'KRAK!', 'SPLINTER!'],
      metal: ['CLANG!', 'BONG!', 'KLANK!', 'DOINNG!'],
      stone: ['CRUNCH!', 'THUD!', 'KRSSH!', 'KA-THOOM!'],
      soft: ['FLUMP!', 'POMF!', 'SPLAT!', 'FWUMP!'],
    };
    this.popup(cx, cy - 30, this.rng.pick(words[m]), '#ffd9a0');
    this.shake = Math.max(this.shake, topple ? 0.4 : 0.28);
    this.hitstop = topple ? 0.06 : 0.045;
    this.rings.push({ x: cx, y: cy, r: T * 1.6, t: 0, color: 'rgba(255,217,160,0.7)' });
    // XP, with a combo for smashing things in quick succession
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = 2.2;
    const xp = (topple ? 3 : 2) + (this.combo > 1 ? this.combo : 0);
    this.emit({ type: 'xp', amount: xp, reason: 'Smash' });
    this.popup(cx, cy - 46, this.combo > 1 ? `COMBO x${this.combo}! +${xp} XP` : `+${xp} XP`, this.combo > 1 ? '#ff9f43' : '#9fe0ff');
    this.smashCount++;
    if (this.smashCount === 1 && this.level <= 18) this.say('lenny', this.rng.pick(['Oops. Not sorry.', 'That felt GREAT.', 'Put it on my tab, Jeff.']));
    this.aggravateJeff();
  }

  /** The mess winds Jeff up: he rants over the intercom as it piles up. */
  private aggravateJeff() {
    const thresholds = [3, 7, 12, 18, 26, 36];
    if (this.smashCount < (thresholds[this.messRants] ?? Infinity)) return;
    this.messRants++;
    const line = freshLine(JEFF_MESS, 'mess', () => this.rng.next());
    if (this.jeff && this.jeff.mode === 'cameo') this.say('jeff', line);
    else this.emit({ type: 'intercom', text: line });
    this.intercomT = Math.max(this.intercomT, 20);
  }

  /** Sledgehammer: smash through the wall Lenny is facing, making a gap 2 tiles wide. */
  private swingHammer(): boolean {
    const p = this.p;
    const L = this.L;
    const D = p.face === 'right' ? [1, 0] : p.face === 'left' ? [-1, 0] : p.face === 'up' ? [0, -1] : [0, 1];
    const tx = Math.floor(p.x / T);
    const ty = Math.floor((p.y - 6) / T);
    const inner = (x: number, y: number) => x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1;
    const wall = (x: number, y: number) => isWall(L, x, y);
    let hit: Pt | null = null;
    for (let k = 1; k <= 2; k++) {
      const x = tx + D[0] * k;
      const y = ty + D[1] * k;
      if (wall(x, y)) {
        hit = { x, y };
        break;
      }
    }
    if (!hit || !inner(hit.x, hit.y)) return false;
    const opened: Pt[] = [];
    const open = (x: number, y: number) => {
      if (!inner(x, y) || !wall(x, y)) return;
      L.grid[y * L.w + x] = 0;
      this.brokenWalls.add(y * L.w + x);
      opened.push({ x, y });
    };
    open(hit.x, hit.y);
    // break through to the far side if the wall is two tiles thick
    if (wall(hit.x + D[0], hit.y + D[1]) && !wall(hit.x + D[0] * 2, hit.y + D[1] * 2)) open(hit.x + D[0], hit.y + D[1]);
    // widen the hole sideways so Lenny fits: the side he's leaning toward first
    const perp = [D[1], D[0]];
    const lean = D[0] !== 0 ? p.y - 6 - (ty + 0.5) * T : p.x - (tx + 0.5) * T;
    for (const sgn of lean >= 0 ? [1, -1] : [-1, 1]) {
      const nx = hit.x + perp[0] * sgn;
      const ny = hit.y + perp[1] * sgn;
      if (wall(nx, ny) && !wall(tx + perp[0] * sgn, ty + perp[1] * sgn)) {
        open(nx, ny);
        if (opened.length > 1 && wall(nx + D[0], ny + D[1]) && !wall(nx + D[0] * 2, ny + D[1] * 2)) open(nx + D[0], ny + D[1]);
        break;
      }
    }
    this.gridRev++;
    for (const o of opened) {
      const x = (o.x + 0.5) * T;
      const y = (o.y + 0.5) * T;
      this.poofs.push({ x, y, t: 0 }, { x: x + 8, y: y - 6, t: -0.1 });
      for (let i = 0; i < 3; i++) this.mess.push({ x: x + (this.rng.next() - 0.5) * T, y: y + (this.rng.next() - 0.5) * T, kind: 'rubble', seed: this.rng.int(0, 9999), size: 1 + this.rng.next() * 0.6 });
      this.mess.push({ x, y: y + 4, kind: 'dust', seed: this.rng.int(0, 9999), size: 1.6 });
    }
    const hx = (hit.x + 0.5) * T;
    const hy = (hit.y + 0.5) * T;
    this.shake = 0.8;
    this.hitstop = 0.12;
    this.rings.push({ x: hx, y: hy, r: T * 3, t: 0, color: 'rgba(255,217,160,0.8)' });
    this.emit({ type: 'sfx', name: 'crumble' });
    this.emit({ type: 'sfx', name: 'rumble' });
    this.emit({ type: 'sfx', name: 'smash' });
    this.popup(hx, hy - 24, 'KA-BOOM!', '#ffd9a0');
    this.emit({ type: 'xp', amount: 8, reason: 'Wall smash' });
    this.popup(hx, hy - 40, '+8 XP', '#9fe0ff');
    // noise brings guards running, and Jeff is beside himself
    this.noise(hx, hy, T * 8, 'rgba(255,217,160,0.6)');
    const line = freshLine(JEFF_WALL, 'wall', () => this.rng.next());
    if (this.jeff) this.say('jeff', line);
    else this.emit({ type: 'intercom', text: line });
    this.smashCount += 3;
    return true;
  }

  smashCount = 0;

  private playInstrument(ins: InstrumentState) {
    ins.played = true;
    ins.t = 0;
    const cx = (ins.x + 0.5) * T;
    const cy = ins.y * T + 8;
    this.emit({ type: 'sfx', name: `play-${ins.kind}` });
    for (let i = 0; i < 5; i++) this.notes.push({ x: cx + (i - 2) * 6, y: cy, t: -i * 0.12, color: INSTRUMENT_NOTE[ins.kind] });
    // the marked wall slides open
    for (const w of ins.wall) {
      this.L.grid[w.y * this.L.w + w.x] = 0;
      this.poofs.push({ x: (w.x + 0.5) * T, y: (w.y + 0.5) * T, t: 0 });
    }
    this.gridRev++;
    this.shake = 0.35;
    this.emit({ type: 'sfx', name: 'rumble' });
    const w = ins.wall[0];
    const dx = (w.x + 0.5) * T - cx;
    const dy = (w.y + 0.5) * T - cy;
    const where = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'to the right' : 'to the left') : dy > 0 ? 'below' : 'above';
    this.emit({ type: 'hint', text: `The ${ins.kind} opened a secret passage ${where}!` });
    this.emit({ type: 'xp', amount: 4, reason: 'Secret passage' });
  }

  private light(t: Pt, p: Player) {
    const x = (t.x + 0.5) * T;
    const y = (t.y + 0.6) * T;
    this.fire = { x, y, t: 0 };
    this.shake = 0.6;
    this.emit({ type: 'sfx', name: 'whoosh' });
    this.emit({ type: 'sfx', name: 'fire' });
    this.popup(x, y - 34, 'FWOOSH!', '#ffb04d');
    this.say('lenny', this.rng.pick(['Oops.', "That's for the bucket, Jeff.", 'Toasty.']));
    if (this.jeff) {
      this.jeff.shout = 1.2;
      this.jeff.stun = Math.max(this.jeff.stun, 1.2); // he stops to gape at it
    }
    this.emit({ type: 'hint', text: 'The mansion is burning! Get to the limo!' });
    void p;
  }

  private useHeld() {
    const p = this.p;
    if (!p.held) {
      this.emit({ type: 'hint', text: 'Nothing to throw. Pick something up first.' });
      return;
    }
    const kind = p.held;
    if (kind === 'hammer') {
      if (!this.swingHammer()) {
        this.emit({ type: 'hint', text: 'Walk right up to a wall, face it, and swing the sledgehammer.' });
        return;
      }
      p.held = null;
      p.count = 0;
      return;
    }
    p.count--;
    if (p.count <= 0) {
      p.held = null;
      p.count = 0;
    }
    if (kind === 'smoke') {
      this.clouds.push({ x: p.x, y: p.y - 6, r: SMOKE_R, t: 0, max: SMOKE_T });
      this.emit({ type: 'sfx', name: 'smoke' });
      return;
    }
    if (kind === 'robe') {
      p.disguise = ROBE_T;
      this.poofs.push({ x: p.x, y: p.y - 12, t: 0 });
      this.emit({ type: 'sfx', name: 'poof' });
      this.popup(p.x, p.y - 40, 'Disguised!', '#ffb0c0');
      this.say('lenny', this.rng.pick(['Good evening. I am Jeff. Carry on.', 'Ahem. Fetch my caviar.', 'Nobody look at my face.']));
      // anyone chasing Lenny loses him
      for (const g of this.guards) if (g.state === 'chase') {
        g.state = 'search';
        g.timer = 0;
        g.alert = 0.3;
      }
      for (const d of this.dogs) if (d.state === 'chase') d.state = 'idle';
      return;
    }
    // aim assist: home in on the nearest suitable target in front of Lenny
    let ang = p.ang;
    const range = (kind === 'rock' ? 6.5 : 7) * T * this.st.throwMul;
    let best = Infinity;
    const consider = (x: number, y: number) => {
      const d = Math.hypot(x - p.x, y - (p.y - 8));
      if (d > range || d < 4) return;
      const a = Math.atan2(y - (p.y - 8), x - p.x);
      const off = Math.abs(angDiff(a, p.ang));
      if (off > this.st.aimCone) return;
      if (!lineOfSight(this.L, p.x, p.y - 8, x, y)) return;
      const score = d * (1 + off * 2);
      if (score < best) {
        best = score;
        ang = a;
      }
    };
    if (kind === 'rock') {
      for (const g of this.guards) if (g.state !== 'ko') consider(g.x, g.y - 10);
      for (const d of this.dogs) if (d.state !== 'ko') consider(d.x, d.y - 6);
      for (const c of this.cameras) if (c.disabled <= 0) consider(c.x, c.y);
      if (this.jeff && this.jeff.mode === 'boss' && this.jeff.stun <= 0) consider(this.jeff.x, this.jeff.y - 12);
    } else if (kind === 'meat') {
      for (const d of this.dogs) if (d.state !== 'ko') consider(d.x, d.y);
    }
    const speed = 380 * Math.sqrt(this.st.throwMul);
    this.projs.push({ x: p.x, y: p.y - 8, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, kind, dist: 0, max: range, z: 0, spin: 0 });
    this.emit({ type: 'sfx', name: 'throw' });
  }

  private hurt(reason: string) {
    const p = this.p;
    if (p.invuln > 0) return;
    p.hearts--;
    p.invuln = 1.4;
    this.shake = 0.5;
    this.emit({ type: 'sfx', name: 'hurt' });
    this.popup(p.x, p.y - 30, reason, '#ff6b6b');
    if (p.hearts <= 0) this.fail('health');
  }

  private fail(reason: 'guard' | 'health' | 'jeff') {
    if (this.over) return;
    this.over = 'caught';
    this.overT = 0;
    this.overReason = reason;
    this.shake = 0.6;
    this.emit({ type: 'caught', reason });
  }

  private updateTraps(dt: number) {
    const p = this.p;
    for (const l of this.lasers) {
      const ph = ((this.time + l.offset) % l.period) / l.period;
      l.on = ph < l.duty;
      l.warn = !l.on && ph > 0.88;
      if (l.on && p.invuln <= 0 && segDist(p.x, p.y - 6, l.a, l.b) < 9) {
        this.hurt('Zap!');
        this.noise(p.x, p.y, T * 9, 'rgba(255,60,60,0.7)');
        this.emit({ type: 'sfx', name: 'alarm' });
        this.popup(p.x, p.y - 44, 'ALARM!', '#ff3b3b');
      }
    }
    void dt;
    const tx = Math.floor(p.x / T);
    const ty = Math.floor((p.y - 2) / T);
    for (const s of this.spikes) {
      const ph = ((this.time + s.offset) % s.period) / s.period;
      const prev = s.state;
      s.state = ph < 0.55 ? 0 : ph < 0.72 ? 1 : 2;
      if (s.state === 2 && prev !== 2 && Math.hypot((s.tx + 0.5) * T - p.x, (s.ty + 0.5) * T - p.y) < 6 * T)
        this.emit({ type: 'sfx', name: 'spike', x: s.tx, y: s.ty });
      if (s.state === 2 && s.tx === tx && s.ty === ty) this.hurt('Ouch!');
    }
  }

  private updateProjectiles(dt: number) {
    for (const pr of this.projs) {
      const sx = pr.vx * dt;
      const sy = pr.vy * dt;
      const nx = pr.x + sx;
      const ny = pr.y + sy;
      pr.spin += dt * 14;
      let land = false;
      if (isWall(this.L, Math.floor(nx / T), Math.floor(ny / T))) land = true;
      else {
        pr.x = nx;
        pr.y = ny;
        pr.dist += Math.hypot(sx, sy);
        pr.z = Math.sin(Math.PI * Math.min(1, pr.dist / pr.max)) * 14;
        if (pr.dist >= pr.max) land = true;
      }
      if (pr.kind === 'rock') {
        // hits
        for (const g of this.guards) {
          if (g.state === 'ko' || Math.hypot(g.x - pr.x, g.y - 10 - pr.y) > 15) continue;
          if (g.armored) {
            // rocks bounce off armour: it only staggers
            g.state = 'ko';
            g.ko = 1.3;
            g.path = [];
            this.popup(g.x, g.y - 34, 'CLANG!', '#cfd8e0');
            this.emit({ type: 'sfx', name: 'clang' });
            this.emit({ type: 'xp', amount: 3, reason: 'Stagger' });
            land = true;
            break;
          }
          g.state = 'ko';
          g.ko = 6 * this.st.koMul;
          g.alert = 0;
          g.path = [];
          this.popup(g.x, g.y - 34, 'BONK!', '#ffd34d');
          this.emit({ type: 'sfx', name: 'bonk' });
          this.emit({ type: 'xp', amount: 15, reason: 'Knockout' });
          pr.dist = pr.max + 1;
          land = true;
          break;
        }
        if (!land)
          for (const d of this.dogs) {
            if (d.state === 'ko' || Math.hypot(d.x - pr.x, d.y - 6 - pr.y) > 15) continue;
            d.state = 'ko';
            d.ko = 4.5 * this.st.koMul;
            d.path = [];
            this.popup(d.x, d.y - 26, 'YELP!', '#ffd34d');
            this.emit({ type: 'sfx', name: 'yelp' });
            this.emit({ type: 'xp', amount: 10, reason: 'Knockout' });
            land = true;
            break;
          }
        if (!land)
          for (const c of this.cameras) {
            if (c.disabled > 0 || Math.hypot(c.x - pr.x, c.y - pr.y) > 14) continue;
            c.disabled = 9 * this.st.koMul;
            c.alert = 0;
            this.popup(c.x, c.y - 16, 'CRACK!', '#ffd34d');
            this.emit({ type: 'sfx', name: 'glass' });
            this.emit({ type: 'xp', amount: 5, reason: 'Camera' });
            land = true;
            break;
          }
        const j = this.jeff;
        if (!land && j && j.mode === 'boss' && j.stun <= 0 && Math.hypot(j.x - pr.x, j.y - 12 - pr.y) > 0 && Math.hypot(j.x - pr.x, j.y - 12 - pr.y) < 16) {
          j.stun = 3.5 * this.st.koMul;
          j.path = [];
          this.popup(j.x, j.y - 36, 'OOF!', '#ffd34d');
          this.say('jeff', this.rng.pick(['My HEAD!', 'How DARE you!', 'Ow! Ow ow ow!']));
          this.emit({ type: 'sfx', name: 'bonk' });
          land = true;
        }
      }
      if (land) {
        pr.dist = Infinity;
        this.land(pr);
      }
    }
    this.projs = this.projs.filter((p) => p.dist !== Infinity);
  }

  private land(pr: Proj) {
    // step back out of a wall
    let x = pr.x;
    let y = pr.y;
    if (isWall(this.L, Math.floor(x / T), Math.floor(y / T))) {
      x -= pr.vx * 0.02;
      y -= pr.vy * 0.02;
    }
    switch (pr.kind) {
      case 'rock':
        this.emit({ type: 'sfx', name: 'clack' });
        this.noise(x, y, T * 3, 'rgba(255,255,255,0.5)', true);
        break;
      case 'bottle':
        this.emit({ type: 'sfx', name: 'glass' });
        this.noise(x, y, T * 8.5, 'rgba(160,255,190,0.7)', true);
        this.shake = Math.max(this.shake, 0.15);
        break;
      case 'meat': {
        const m: Meat = { x, y, t: 0, eaten: false };
        this.meats.push(m);
        this.emit({ type: 'sfx', name: 'splat' });
        break;
      }
      case 'toy':
        this.toys.push({ x, y, t: 0, tick: 0 });
        this.emit({ type: 'sfx', name: 'clack' });
        break;
      case 'smoke':
        this.clouds.push({ x, y, r: SMOKE_R, t: 0, max: SMOKE_T });
        this.emit({ type: 'sfx', name: 'smoke' });
        break;
      default:
        break;
    }
  }

  private updateEffects(dt: number) {
    for (const pr of this.props) if (pr.broken) pr.t += dt;
    if (this.comboT > 0) this.comboT -= dt;
    for (const ins of this.instruments) if (ins.played) ins.t += dt;
    for (const n of this.notes) n.t += dt;
    this.notes = this.notes.filter((n) => n.t < 1.6);
    if (this.fire) this.fire.t += dt;
    for (const d of this.debris) {
      if (d.z <= 0 && d.vz === 0) continue;
      d.vz -= 260 * dt;
      d.z += d.vz * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vr * dt;
      if (d.z <= 0) {
        d.z = 0;
        if (Math.abs(d.vz) > 50) {
          d.vz = -d.vz * 0.35;
          d.vx *= 0.5;
          d.vy *= 0.5;
          d.vr *= 0.5;
        } else {
          d.vz = 0;
          d.vx = d.vy = d.vr = 0;
        }
      }
      // keep chunks out of walls
      if (isWall(this.L, Math.floor(d.x / T), Math.floor(d.y / T))) {
        d.x -= d.vx * dt * 2;
        d.y -= d.vy * dt * 2;
        d.vx = -d.vx * 0.3;
        d.vy = -d.vy * 0.3;
      }
    }
    for (const c of this.clouds) c.t += dt;
    this.clouds = this.clouds.filter((c) => c.t < c.max);
    for (const t of this.toys) {
      t.t += dt;
      t.tick -= dt;
      if (t.tick <= 0) {
        t.tick = 1.1;
        this.emit({ type: 'sfx', name: 'toy' });
        this.noise(t.x, t.y, T * 7, 'rgba(255,230,120,0.6)', t.t < 0.2);
      }
    }
    this.toys = this.toys.filter((t) => t.t < 7);
    for (const m of this.meats) m.t += dt;
    this.meats = this.meats.filter((m) => !m.eaten && m.t < 20);
  }

  private visionRange() {
    return (4.2 + this.level * 0.04) * T * this.st.visionMul;
  }

  private updateGuards(dt: number) {
    const p = this.p;
    const patrolSpeed = 52 + this.level * 0.7;
    const chaseSpeed = Math.min(116, 100 + this.level * 0.4);
    const range = this.visionRange();
    const fov = (68 * Math.PI) / 180;
    for (const g of this.guards) {
      g.moving = false;
      const slow = g.armored ? 0.85 : 1;
      if (g.state === 'ko') {
        g.ko -= dt;
        if (g.ko <= 0) {
          g.state = 'return';
          g.path = this.pathTo(g, g.route[g.wp]);
          g.alert = 0.3;
        }
        continue;
      }
      // perception
      const seen = this.sees(g.x, g.y - 12, g.ang, range, fov);
      if (seen > 0) {
        if (g.state !== 'chase') {
          g.alert += dt * (0.9 + 2.4 * seen) * this.st.detectMul * (g.state === 'investigate' || g.state === 'search' ? 1.5 : 1);
          if (g.alert >= 1) {
            g.alert = 1;
            g.state = 'chase';
            g.repath = 0;
            this.spotted = true;
            this.emit({ type: 'spotted' });
            this.emit({ type: 'sfx', name: 'spotted' });
            this.popup(g.x, g.y - 40, '!', '#ff4040');
            // shout for help
            for (const o of this.guards) {
              if (o === g || o.state === 'ko' || o.state === 'chase') continue;
              if (Math.hypot(o.x - g.x, o.y - g.y) < T * 6) {
                o.state = 'investigate';
                o.target = { x: p.x, y: p.y };
                o.path = this.pathTo(o, o.target);
                o.timer = 0;
              }
            }
          }
        }
        g.lastSeen = { x: p.x, y: p.y };
        g.lost = 0;
      } else if (g.state !== 'chase') {
        g.alert = Math.max(0, g.alert - dt * 0.35);
      }

      // a guard that becomes suspicious turns to look
      if (seen > 0 && g.state !== 'chase' && g.alert > 0.35) {
        g.ang = turnToward(g.ang, Math.atan2(p.y - g.y, p.x - g.x), 3 * dt);
      }

      switch (g.state) {
        case 'patrol': {
          if (g.alert > 0.35 && seen > 0) break; // freeze and stare
          if (g.sentry) {
            g.timer += dt;
            const open = openDirs(this.L, g.x, g.y);
            const k = Math.floor((g.timer + g.lookBase) / 2.4) % open.length;
            g.ang = turnToward(g.ang, open[k], 2.5 * dt);
            break;
          }
          const tgt = g.route[g.wp];
          if (this.stepTo(g, tgt.x, tgt.y, patrolSpeed * slow, dt)) {
            if (g.route.length > 1) {
              if (g.wp + g.wpDir < 0 || g.wp + g.wpDir >= g.route.length) {
                g.wpDir *= -1;
                g.state = 'look';
                g.timer = 0;
                g.target = null;
                g.lookBase = g.ang;
              }
              g.wp += g.wpDir;
            }
          }
          break;
        }
        case 'investigate': {
          if (this.followPath(g, patrolSpeed * 1.35 * slow, dt)) {
            g.state = 'look';
            g.timer = 0;
            g.lookBase = g.ang;
          }
          break;
        }
        case 'look': {
          g.timer += dt;
          g.ang = g.lookBase + Math.sin(g.timer * 2.2) * 1.3;
          if (g.timer > (g.target ? 2.6 : 1.1)) {
            g.state = 'return';
            g.path = this.pathTo(g, g.route[g.wp]);
          }
          break;
        }
        case 'search': {
          if (this.followPath(g, patrolSpeed * 1.4 * slow, dt)) {
            g.state = 'look';
            g.timer = 0;
            g.target = g.lastSeen;
            g.lookBase = g.ang;
            g.alert = 0.6;
          }
          break;
        }
        case 'return': {
          if (this.followPath(g, patrolSpeed * slow, dt)) {
            g.state = 'patrol';
            g.target = null;
          }
          break;
        }
        case 'chase': {
          g.repath -= dt;
          if (seen <= 0) g.lost += dt;
          if (g.lost > 3.2) {
            g.state = 'search';
            g.alert = 0.7;
            g.path = g.lastSeen ? this.pathTo(g, g.lastSeen) : [];
            break;
          }
          if (g.repath <= 0) {
            g.repath = 0.3;
            const goal = seen > 0 ? { x: p.x, y: p.y } : (g.lastSeen ?? { x: p.x, y: p.y });
            g.path = this.pathTo(g, goal);
          }
          if (seen > 0 && lineOfSight(this.L, g.x, g.y, p.x, p.y) && Math.hypot(p.x - g.x, p.y - g.y) < T * 1.5) {
            this.stepTo(g, p.x, p.y, chaseSpeed * slow, dt);
          } else this.followPath(g, chaseSpeed * slow, dt);
          break;
        }
      }
      if (g.moving) g.anim += dt * 6;

      // caught!
      if (Math.hypot(p.x - g.x, p.y - g.y) < 17) {
        g.state = 'chase';
        this.fail('guard');
      }
    }
  }

  private updateDogs(dt: number) {
    const p = this.p;
    const nose = T * 3.6 * this.st.dogNoseMul;
    for (const d of this.dogs) {
      d.moving = false;
      if (d.state === 'ko') {
        d.ko -= dt;
        if (d.ko <= 0) {
          d.state = 'idle';
          d.timer = 1;
        }
        continue;
      }
      // meat beats everything
      if (d.state !== 'eat') {
        const m = this.meats.find((m) => !m.eaten && Math.hypot(m.x - d.x, m.y - d.y) < T * 8 && !this.dogs.some((o) => o !== d && o.meat === m));
        if (m) {
          d.state = 'eat';
          d.meat = m;
          d.path = this.pathTo(d, m);
          d.timer = 0;
          this.popup(d.x, d.y - 28, '♥', '#ff8aa0');
        }
      }
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      const hidden = p.inSmoke || p.disguise > 0;
      const smell = !hidden && dist < nose && (dist < T * 1.6 || lineOfSight(this.L, d.x, d.y - 6, p.x, p.y - 6));
      switch (d.state) {
        case 'idle':
        case 'wander': {
          if (smell) {
            d.state = 'chase';
            d.timer = 0;
            d.repath = 0;
            this.spotted = true;
            this.emit({ type: 'sfx', name: 'bark' });
            this.popup(d.x, d.y - 28, 'WOOF!', '#ffb04d');
            this.noise(d.x, d.y, T * 6, 'rgba(255,170,80,0.6)');
            break;
          }
          if (d.state === 'idle') {
            d.timer -= dt;
            if (d.timer <= 0 && d.cells.length) {
              d.state = 'wander';
              const c = this.rng.pick(d.cells);
              d.path = this.pathTo(d, { x: c.x + (this.rng.next() - 0.5) * T, y: c.y + (this.rng.next() - 0.5) * T });
            }
          } else if (this.followPath(d, 62, dt)) {
            d.state = 'idle';
            d.timer = 0.8 + this.rng.next() * 1.8;
          }
          break;
        }
        case 'chase': {
          d.timer += dt;
          d.repath -= dt;
          if (d.repath <= 0) {
            d.repath = 0.25;
            d.path = this.pathTo(d, p);
          }
          if (dist < T) this.stepTo(d, p.x, p.y, 138, dt);
          else this.followPath(d, 138, dt);
          if (hidden || d.timer > 5.5 || (dist > nose * 1.8 && d.timer > 1.5)) {
            d.state = 'idle';
            d.timer = 1.5;
          }
          if (dist < 16 && !hidden) {
            this.hurt('Bite!');
            this.emit({ type: 'sfx', name: 'bark' });
            d.state = 'retreat';
            d.timer = 2.4;
            const away = { x: d.x + (d.x - p.x) * 3, y: d.y + (d.y - p.y) * 3 };
            d.path = this.pathTo(d, away).slice(0, 4);
          }
          break;
        }
        case 'retreat': {
          d.timer -= dt;
          this.followPath(d, 70, dt);
          if (d.timer <= 0) d.state = 'idle';
          break;
        }
        case 'eat': {
          const m = d.meat;
          if (!m || m.eaten) {
            d.state = 'idle';
            d.meat = null;
            break;
          }
          if (this.followPath(d, 120, dt) || Math.hypot(m.x - d.x, m.y - d.y) < 10) {
            d.timer += dt;
            d.anim += dt * 3;
            if (d.timer > 7) {
              m.eaten = true;
              d.meat = null;
              d.state = 'idle';
              d.timer = 1;
            }
          }
          break;
        }
      }
      if (d.moving) d.anim += dt * 9;
    }
  }

  private updateCameras(dt: number) {
    const range = 5.2 * T * this.st.visionMul;
    const fov = (46 * Math.PI) / 180;
    for (const c of this.cameras) {
      if (c.disabled > 0) {
        c.disabled -= dt;
        continue;
      }
      c.ang = c.base + Math.sin(this.time * c.speed) * c.sweep;
      c.cooldown = Math.max(0, c.cooldown - dt);
      const seen = c.cooldown > 0 ? 0 : this.sees(c.x, c.y, c.ang, range, fov);
      if (seen > 0) {
        c.alert += dt * (1 + 1.6 * seen) * this.st.detectMul;
        if (c.alert >= 1) {
          c.alert = 0;
          c.cooldown = 4;
          this.spotted = true;
          this.emit({ type: 'sfx', name: 'alarm' });
          this.popup(c.x, c.y - 10, 'ALARM!', '#ff3b3b');
          this.noise(this.p.x, this.p.y, T * 12, 'rgba(255,60,60,0.7)');
        }
      } else c.alert = Math.max(0, c.alert - dt * 0.5);
    }
  }

  private updateJeff(dt: number) {
    const p = this.p;
    const L = this.L;
    // now and then Jeff pipes up over the house intercom
    this.intercomT -= dt;
    if (this.intercomT <= 0 && !this.jeff && !L.final) {
      this.intercomT = 45 + this.rng.next() * 40;
      this.emit({ type: 'intercom', text: freshLine(stageLines(JEFF_CAMEO, this.jstage), `jeff${this.jstage}`, () => this.rng.next()) });
    }
    // mid-level cameo
    if (!this.jeff && !this.cameoDone && L.cameo && Math.hypot(p.x - L.cameo.x, p.y - L.cameo.y) < T * 5.5) {
      this.cameoDone = true;
      // stand a little way off, ideally in view
      this.jeff = { x: L.cameo.x, y: L.cameo.y, mode: 'cameo', t: 0, visible: true, stun: 0, path: [], repath: 0, ang: 0, anim: 0, moving: false, shout: 0 };
      this.poofs.push({ x: L.cameo.x, y: L.cameo.y - 12, t: 0 });
      this.emit({ type: 'sfx', name: 'jeff' });
      this.say('jeff', freshLine(stageLines(JEFF_CAMEO, this.jstage), `jeff${this.jstage}`, () => this.rng.next()));
    }
    const j = this.jeff;
    if (!j) return;
    j.t += dt;
    j.moving = false;
    if (j.mode === 'cameo') {
      j.ang = Math.atan2(p.y - j.y, p.x - j.x);
      if (j.t > 2.4 && j.t - dt <= 2.4) this.say('lenny', freshLine(stageLines(LENNY_CAMEO, this.stage), `lenny${this.stage}`, () => this.rng.next()));
      if (j.t > 3.8) {
        this.poofs.push({ x: j.x, y: j.y - 12, t: 0 });
        this.emit({ type: 'sfx', name: 'poof' });
        this.jeff = null;
      }
      return;
    }
    // boss: Jeff comes for Lenny himself
    if (j.stun > 0) {
      j.stun -= dt;
      return;
    }
    j.shout -= dt;
    const hidden = p.inSmoke || p.disguise > 0;
    if (j.shout <= 0) {
      j.shout = 3.5 + this.rng.next() * 2;
      if (hidden) this.say('jeff', this.rng.pick(['Where did he go?! LENNY!', 'Pemberton? Is that you? Have you seen Lenny?', 'Smoke! In MY courtyard!']));
      else this.say('jeff', this.fire ? freshLine(JEFF_FIRE, 'fire', () => this.rng.next()) : freshLine(JEFF_FINAL_CHASE, 'final', () => this.rng.next()));
    }
    j.repath -= dt;
    if (j.repath <= 0) {
      j.repath = 0.4;
      // he runs frantically at Lenny, or blunders about when he can't see him
      const goal = hidden ? { x: j.x + (this.rng.next() - 0.5) * T * 6, y: j.y + (this.rng.next() - 0.5) * T * 6 } : p;
      j.path = this.pathTo(j, goal);
    }
    this.followPath(j, this.fire ? 100 : 94, dt);
    if (j.moving) j.anim += dt * 8;
    if (!hidden && Math.hypot(p.x - j.x, p.y - j.y) < 17) this.fail('jeff');
  }

  private updateHannah(dt: number) {
    const h = this.hannah;
    const spec = this.L.hannah;
    if (!h || !spec || h.state === 'gone') return;
    const p = this.p;
    h.t += dt;
    h.moving = false;
    if (h.state === 'locked') {
      const d = Math.hypot(p.x - h.x, p.y - h.y);
      if (!h.called && d < T * 5) {
        h.called = true;
        this.say('hannah', this.rng.pick(["Psst! Hey! Over here! Can you get this gate open?", 'Oh thank goodness, a person! Get me out of here!']));
        this.emit({ type: 'sfx', name: 'meow' });
      }
      // pace nervously; the cats loaf
      h.ang = Math.atan2(p.y - h.y, p.x - h.x);
      // Lenny unlocks the gate just by reaching it
      const atGate = spec.gate.some((g) => Math.hypot((g.x + 0.5) * T - p.x, (g.y + 0.5) * T - p.y) < T * 1.15);
      if (atGate) {
        for (const g of spec.gate) {
          this.L.grid[g.y * this.L.w + g.x] = 0;
          this.poofs.push({ x: (g.x + 0.5) * T, y: (g.y + 0.5) * T, t: 0 });
        }
        this.gridRev++;
        h.state = 'free';
        h.t = 0;
        this.hannahFreed = true;
        this.emit({ type: 'sfx', name: 'unlock' });
        this.popup((spec.gate[0].x + 0.5) * T, spec.gate[0].y * T, 'CLICK!', '#ffe28a');
        this.say('hannah', this.rng.pick(['THANK YOU! Oh my gosh, thank you! Come on, babies!', "You're my hero! I'll draw a comic about you!", 'FREEDOM! Thank you thank you thank you!']));
        this.emit({ type: 'xp', amount: 10, reason: 'Freed Hannah' });
        // she runs for the way out
        h.path = findPath(this.L, h.x, h.y, this.L.exit.x, this.L.exit.y, 100000) ?? [];
      }
      return;
    }
    // free: run for it, cats in tow
    if (h.t > 1.6 && h.t - dt <= 1.6) this.say('lenny', this.rng.pick(['Run! Go! ...Take the cats!', 'Go! I\'ll be right behind you!']));
    if (h.t > 0.7) {
      this.followPath(h, 112, dt);
      if (h.moving) h.anim += dt * 10;
    }
    h.trail.unshift({ x: h.x, y: h.y });
    if (h.trail.length > 60) h.trail.length = 60;
    h.cats.forEach((c, i) => {
      const target = h.trail[Math.min(h.trail.length - 1, 9 + i * 9)];
      if (!target || h.t < 0.9 + i * 0.25) return;
      const dx = target.x - c.x;
      const dy = target.y - c.y;
      const d = Math.hypot(dx, dy);
      c.moving = d > 1;
      if (c.moving) {
        c.x += dx * Math.min(1, dt * 12);
        c.y += dy * Math.min(1, dt * 12);
        c.ang = Math.atan2(dy, dx);
        c.anim += dt * 12;
      }
    });
    if (h.t > 1 && Math.floor(h.t * 0.7) !== Math.floor((h.t - dt) * 0.7) && this.rng.chance(0.5)) this.emit({ type: 'sfx', name: 'meow' });
    // out of sight down the corridor, or at the way out: she's escaped
    if (h.path.length === 0 && h.t > 1 || h.t > 14) {
      h.state = 'gone';
      this.poofs.push({ x: h.x, y: h.y - 12, t: 0 });
      for (const c of h.cats) this.poofs.push({ x: c.x, y: c.y - 6, t: 0 });
      this.popup(h.x, h.y - 40, 'Hannah escaped!', '#9fe0ff');
      this.hannah = null;
    }
  }

  /** Vision cone polygon for drawing, from a point. */
  cone(x: number, y: number, ang: number, range: number, fov: number, rays = 22): Pt[] {
    const pts: Pt[] = [{ x, y }];
    for (let i = 0; i <= rays; i++) {
      const a = ang - fov / 2 + (fov * i) / rays;
      const d = castRay(this.L, x, y, a, range);
      pts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
    }
    return pts;
  }
  guardVision() {
    return { range: this.visionRange(), fov: (68 * Math.PI) / 180 };
  }
  cameraVision() {
    return { range: 5.2 * T * this.st.visionMul, fov: (46 * Math.PI) / 180 };
  }
}

// ------------------------------------------------------------ math helpers

export function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export function turnToward(a: number, target: number, maxStep: number) {
  const d = angDiff(target, a);
  if (Math.abs(d) <= maxStep) return target;
  return a + Math.sign(d) * maxStep;
}
export function faceOf(ang: number): Face {
  const a = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  if (a < Math.PI / 4 || a >= (7 * Math.PI) / 4) return 'right';
  if (a < (3 * Math.PI) / 4) return 'down';
  if (a < (5 * Math.PI) / 4) return 'left';
  return 'up';
}
function segDist(px: number, py: number, a: Pt, b: Pt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - a.x) * dx + (py - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}
function openDirs(L: LevelData, x: number, y: number): number[] {
  const out: number[] = [];
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) if (castRay(L, x, y - 4, a, T * 2) >= T * 1.8) out.push(a);
  return out.length ? out : [Math.PI / 2];
}

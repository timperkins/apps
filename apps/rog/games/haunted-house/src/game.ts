import { write } from '../../../shared/icons';
import type { Stage } from '../../../shared/levels';
import { sfx } from './audio';
import {
  T,
  W,
  H,
  PX_W,
  PX_H,
  tiles,
  spots,
  kidStarts,
  ghostStarts,
  floorTiles,
  move,
  path,
  canSee,
  besideSpot,
  roomAt,
  tile,
  type Spot,
} from './map';
import { type Material, blend, eyeball, fillOf, fire, glow, outline, person, puff, shadow, skinOf, solid as shape, spirit, tube } from '../../../shared/real';

// One game of hide and seek. Every device moves its own player. One device (the host, or you when
// playing solo) is the "referee": it runs the clock, the robots, the candy and who gets caught,
// and the others follow its snapshots.

export type Role = 0 | 1; // 0 hider, 1 ghost

export interface Player {
  id: number;
  name: string;
  color: string;
  role: Role;
  bot?: boolean;
}

export interface ResultRow {
  id: number;
  name: string;
  color: string;
  /** started the game as a ghost */
  ghost: boolean;
  /** a hider who got caught */
  caught: boolean;
  candy: number;
  catches: number;
  pts: number;
}

export interface Result {
  kidsWin: boolean;
  rows: ResultRow[];
}

/** id, x, y, hiding spot, role, candy, catches, spot being searched */
export type SnapChar = [number, number, number, number, Role, number, number, number];
/** [0, who, by] caught; [1, who, candy index] candy */
export type Ev = [0 | 1, number, number];

export interface Snap {
  ph: 0 | 1 | 2;
  left: number;
  c: SnapChar[];
  k: number[];
  ev: Ev[];
}

export const HIDE_TIME = 15;

/** One night in the house. Friends playing together use the clock, the dark, the speeds and the candy goal. */
export interface Night extends Stage {
  /** Seconds the hiders have to last. */
  secs: number;
  /** Robot ghosts when you hide on your own, and robot hiders when you're the ghost. */
  ghosts: number;
  hiders: number;
  /** How far lights reach, and how fast robot ghosts walk (1 is normal). */
  light: number;
  pace: number;
  /** Candy the hiders must collect between them to win. */
  candy: number;
}

export const NIGHTS: Night[] = [
  { name: 'First night', note: 'Stay safe until the clock runs out.', secs: 120, ghosts: 1, hiders: 5, light: 1, pace: 1, candy: 0 },
  { name: 'Sweet tooth', note: 'The hiders must find 10 candies before time is up!', secs: 120, ghosts: 1, hiders: 5, light: 1, pace: 1, candy: 10 },
  { name: 'Two ghosts', note: 'Old Boo brought a friend.', secs: 120, ghosts: 2, hiders: 6, light: 1, pace: 1, candy: 0 },
  { name: 'Lights out', note: 'It is darker, and you can hardly see.', secs: 130, ghosts: 2, hiders: 6, light: 0.74, pace: 1, candy: 0 },
  { name: 'Candy hunt', note: 'Find 18 candies while two ghosts hunt you.', secs: 150, ghosts: 2, hiders: 6, light: 0.9, pace: 1, candy: 18 },
  { name: 'Angry ghosts', note: 'They are faster tonight. Keep hiding!', secs: 140, ghosts: 2, hiders: 7, light: 0.9, pace: 1.18, candy: 0 },
  { name: 'Ghost party', note: 'Three ghosts and 20 candies to find.', secs: 170, ghosts: 3, hiders: 7, light: 0.85, pace: 1.05, candy: 20 },
  { name: 'Midnight', note: 'Four fast ghosts in the dark. Can you last?', secs: 180, ghosts: 4, hiders: 8, light: 0.72, pace: 1.15, candy: 12 },
];
const HIDE_MAX = 15; // seconds a hider can stay in one spot before they need air
const CANDY = 30;
const R = 13; // body radius
const CATCH = 27;
const LIGHT_KID = 165;
const LIGHT_GHOST = 205;
const GHOST_GLOW = 320;
const SPEED_KID = 150;
const SPEED_GHOST = 165;
const SEARCH_TIME = 0.7;

interface Char extends Player {
  x: number;
  y: number;
  tx: number;
  ty: number;
  hid: number;
  candy: number;
  catches: number;
  wasGhost: boolean;
  caught: boolean;
  searchT: number;
  searchSpot: number;
  hideT: number;
  hideCool: number;
  face: number;
  moving: boolean;
  // robots
  route: [number, number][];
  think: number;
  goalSpot: number;
  goalCandy: number;
  chase: number;
  airLimit: number;
}

export interface GameOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  players: Player[];
  night: Night;
  myId: number;
  /** true on the device that referees (host or solo) */
  referee: boolean;
  /** referee only: the game ended */
  onOver?: (r: Result) => void;
  /** guests: you searched a spot, tell the referee */
  onSearch?: (spot: number) => void;
  /** something to show in the middle of the screen */
  onBanner?: (text: string, kind?: 'boo' | 'good' | 'info') => void;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Joystick and action button state, shared with the controls. */
export const input = { jx: 0, jy: 0, keys: new Set<string>(), act: false };

export class Game {
  readonly chars = new Map<number, Char>();
  phase: 0 | 1 | 2 = 0;
  left = HIDE_TIME;
  candies: [number, number][] = [];
  taken = new Set<number>();
  private evs: Ev[] = [];
  private searched = new Map<number, number>(); // spot -> time a robot last searched it
  private clock = 0;
  private raf = 0;
  private last = 0;
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement;
  private dark = document.createElement('canvas');
  private heartAt = 0;
  private flash = 0;
  private nextBolt: number;
  private lastBeep = -1;
  private rand: () => number;
  private boltRand: () => number;
  private joy: { ox: number; oy: number; x: number; y: number; id: number } | null = null;
  private cleanup: (() => void)[] = [];

  constructor(private o: GameOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.rand = rng(o.seed);
    this.boltRand = rng(o.seed ^ 0xb017);
    const kids = o.players.filter(p => p.role === 0),
      ghosts = o.players.filter(p => p.role === 1);
    const add = (p: Player, [x, y]: [number, number]) => {
      this.chars.set(p.id, {
        ...p,
        x,
        y,
        tx: x,
        ty: y,
        hid: -1,
        candy: 0,
        catches: 0,
        wasGhost: p.role === 1,
        caught: false,
        searchT: 0,
        searchSpot: -1,
        hideT: 0,
        hideCool: 0,
        face: 1,
        moving: false,
        route: [],
        think: 0,
        goalSpot: -1,
        goalCandy: -1,
        chase: -1,
        airLimit: 6 + this.rand() * 8,
      });
    };
    kids.forEach((p, i) => add(p, kidStarts[i % kidStarts.length]));
    ghosts.forEach((p, i) => {
      const [x, y] = ghostStarts[i % ghostStarts.length];
      add(p, [x, y + (i >= ghostStarts.length ? T * 0.4 : 0)]);
    });
    // candy on random floor tiles, away from where people start
    const r = rng(o.seed ^ 0x5eed);
    const used = new Set<number>();
    while (this.candies.length < CANDY) {
      const [tx, ty] = floorTiles[Math.floor(r() * floorTiles.length)];
      const key = ty * W + tx;
      if (used.has(key) || (ty >= 9 && ty <= 14 && r() < 0.6)) continue;
      used.add(key);
      this.candies.push([(tx + 0.5) * T + (r() - 0.5) * 12, (ty + 0.5) * T + (r() - 0.5) * 12]);
    }
    this.nextBolt = 22 + this.boltRand() * 10;
    this.bg = drawHouse();
    this.bindPointer();
  }

  get me(): Char | undefined {
    return this.chars.get(this.o.myId);
  }

  start() {
    this.last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      this.update(dt);
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    this.o.onBanner?.(this.me?.role === 1 ? "You're the ghost! Count while they hide… 👻" : 'Hide! The ghosts are counting… 🤫', 'info');
  }

  stop() {
    cancelAnimationFrame(this.raf);
    for (const f of this.cleanup) f();
    this.cleanup = [];
    input.jx = input.jy = 0;
  }

  // ---- what the action button does right now ----

  /** 'hide' | 'out' | 'search' | '' and the spot it's about */
  action(): { kind: '' | 'hide' | 'out' | 'search'; spot: number; air: number } {
    const me = this.me;
    if (!me || this.phase === 2) return { kind: '', spot: -1, air: 0 };
    if (me.role === 0) {
      if (me.hid >= 0) return { kind: 'out', spot: me.hid, air: Math.max(0, HIDE_MAX - me.hideT) };
      if (me.hideCool > 0) return { kind: '', spot: -1, air: 0 };
      const s = this.nearSpot(me, true);
      return s ? { kind: 'hide', spot: s.i, air: 0 } : { kind: '', spot: -1, air: 0 };
    }
    if (this.phase !== 1 || me.searchT > 0) return { kind: '', spot: -1, air: 0 };
    const s = this.nearSpot(me, false);
    return s ? { kind: 'search', spot: s.i, air: 0 } : { kind: '', spot: -1, air: 0 };
  }

  /** Press the action button. */
  act() {
    const me = this.me;
    if (!me) return;
    const a = this.action();
    if (a.kind === 'hide') this.hide(me, a.spot);
    else if (a.kind === 'out') this.popOut(me);
    else if (a.kind === 'search') this.startSearch(me, a.spot);
  }

  private nearSpot(c: Char, free: boolean): Spot | null {
    let best: Spot | null = null,
      bd = (T * 1.3) ** 2;
    for (const s of spots) {
      const d = (s.x - c.x) ** 2 + (s.y - c.y) ** 2;
      if (d < bd && (!free || this.spotFree(s.i))) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  private spotFree(i: number) {
    for (const c of this.chars.values()) if (c.hid === i && c.role === 0) return false;
    return true;
  }

  private hide(c: Char, spot: number) {
    if (c.role !== 0 || c.hid >= 0 || !this.spotFree(spot)) return;
    c.hid = spot;
    c.hideT = 0;
    c.route = [];
    if (c.id === this.o.myId) sfx.hide();
    // a robot ghost that watched you climb in remembers where you went
    if (this.o.referee && this.phase === 1)
      for (const g of this.chars.values())
        if (g.bot && g.role === 1 && Math.hypot(g.x - c.x, g.y - c.y) < LIGHT_GHOST && canSee(g.x, g.y, c.x, c.y)) {
          g.goalSpot = spot;
          g.route = [];
          g.chase = -1;
        }
  }

  private popOut(c: Char) {
    if (c.hid < 0) return;
    const s = spots[c.hid];
    [c.x, c.y] = besideSpot(s, c.x, c.y);
    c.tx = c.x;
    c.ty = c.y;
    c.hid = -1;
    c.hideCool = 1.2;
    c.airLimit = 6 + this.rand() * 8;
    if (c.id === this.o.myId) sfx.out();
  }

  private startSearch(c: Char, spot: number) {
    if (c.role !== 1 || this.phase !== 1 || c.searchT > 0) return;
    c.searchT = SEARCH_TIME;
    c.searchSpot = spot;
    c.route = [];
    if (c.id === this.o.myId || this.near(c, LIGHT_KID * 1.5)) sfx.search();
  }

  private near(c: Char, r: number) {
    const me = this.me;
    return !!me && Math.hypot(me.x - c.x, me.y - c.y) < r;
  }

  // ---- referee ----

  /** Referee: a guest's device says where they are. */
  setRemote(id: number, x: number, y: number, hid: number, searching: number) {
    const c = this.chars.get(id);
    if (!c || c.bot || id === this.o.myId) return;
    c.tx = x;
    c.ty = y;
    c.hid = c.role === 0 ? hid : -1;
    c.searchSpot = c.role === 1 ? searching : -1;
    c.searchT = c.searchSpot >= 0 ? SEARCH_TIME : 0;
  }

  /** Referee: someone searched a hiding spot. */
  resolveSearch(id: number, spot: number) {
    const g = this.chars.get(id);
    if (!g || g.role !== 1 || this.phase !== 1) return;
    for (const k of this.chars.values())
      if (k.role === 0 && k.hid === spot) {
        // pulled out of the hiding spot, next to the ghost
        const [x, y] = besideSpot(spots[spot], g.x, g.y);
        k.x = k.tx = x;
        k.y = k.ty = y;
        k.hid = -1;
        this.catch(k, g);
        return;
      }
  }

  /** Referee: someone left the game. */
  drop(id: number) {
    this.chars.delete(id);
    this.checkEnd();
  }

  private catch(k: Char, g: Char) {
    k.role = 1;
    k.caught = true;
    k.hid = -1;
    k.route = [];
    k.chase = -1;
    k.goalSpot = -1;
    g.catches++;
    this.event([0, k.id, g.id]);
    this.checkEnd();
  }

  private event(e: Ev) {
    this.evs.push(e);
    this.effect(e);
  }

  /** Sounds and messages for something that happened. */
  private effect([kind, who, other]: Ev) {
    const me = this.me;
    if (kind === 1) {
      this.taken.add(other);
      if (who === this.o.myId) sfx.candy();
      return;
    }
    const k = this.chars.get(who),
      g = this.chars.get(other);
    if (who === this.o.myId) {
      sfx.boo();
      this.o.onBanner?.(`BOO! ${g?.name ?? 'A ghost'} caught you. Now you're a ghost too!`, 'boo');
      if (me && me.hid >= 0) this.popOut(me);
    } else if (other === this.o.myId) {
      sfx.boo();
      this.o.onBanner?.(`You caught ${k?.name ?? 'someone'}! 👻`, 'good');
    } else {
      sfx.caughtFar();
      this.o.onBanner?.(`${g?.name ?? 'A ghost'} caught ${k?.name ?? 'someone'}!`, 'info');
    }
  }

  private checkEnd() {
    if (!this.o.referee || this.phase === 2) return;
    let kids = 0;
    for (const c of this.chars.values()) if (c.role === 0) kids++;
    if (kids === 0) this.end(false);
  }

  private end(kidsWin: boolean) {
    this.phase = 2;
    this.left = 0;
    const rows: ResultRow[] = [...this.chars.values()].map(c => ({
      id: c.id,
      name: c.name,
      color: c.color,
      ghost: c.wasGhost,
      caught: c.caught,
      candy: c.candy,
      catches: c.catches,
      pts: c.candy + c.catches * 5 + (!c.wasGhost && !c.caught ? 10 : 0),
    }));
    rows.sort((a, b) => b.pts - a.pts);
    this.o.onOver?.({ kidsWin, rows });
  }

  /** Referee: everything the other devices need, about 15 times a second. */
  snapshot(): Snap {
    const c: SnapChar[] = [];
    for (const ch of this.chars.values())
      c.push([
        ch.id,
        Math.round(ch.x),
        Math.round(ch.y),
        ch.hid,
        ch.role,
        ch.candy,
        ch.catches,
        ch.searchT > 0 ? ch.searchSpot : -1,
      ]);
    const ev = this.evs;
    this.evs = [];
    return { ph: this.phase, left: Math.round(this.left * 10) / 10, c, k: [...this.taken], ev };
  }

  /** Guests: what the referee says. */
  applySnap(s: Snap) {
    if (s.ph === 1 && this.phase === 0) this.seekStarts();
    this.phase = s.ph;
    this.left = s.left;
    for (const [id, x, y, hid, role, candy, catches, searching] of s.c) {
      const c = this.chars.get(id);
      if (!c) continue;
      c.candy = candy;
      c.catches = catches;
      if (id === this.o.myId) {
        if (role === 1 && c.role === 0) {
          c.role = 1;
          c.caught = true;
          if (c.hid >= 0) {
            c.hid = -1;
            // the referee pulled you out next to the ghost
            c.x = c.tx = x;
            c.y = c.ty = y;
          }
        }
        continue;
      }
      if (role === 1 && c.role === 0) c.caught = true;
      c.role = role;
      c.tx = x;
      c.ty = y;
      c.hid = hid;
      c.searchSpot = searching;
      c.searchT = searching >= 0 ? SEARCH_TIME : 0;
    }
    for (const id of [...this.chars.keys()]) if (!s.c.some(e => e[0] === id)) this.chars.delete(id);
    for (const i of s.k) this.taken.add(i);
    for (const e of s.ev) this.effect(e);
  }

  /** Guests: where you are, for the referee. */
  mine(): [number, number, number, number] {
    const me = this.me;
    if (!me) return [0, 0, -1, -1];
    return [Math.round(me.x), Math.round(me.y), me.hid, me.searchT > 0 ? me.searchSpot : -1];
  }

  /** Candy the hiders have found between them. */
  candyFound() {
    let n = 0;
    for (const c of this.chars.values()) n += c.candy;
    return n;
  }

  kidsLeft() {
    let n = 0;
    for (const c of this.chars.values()) if (c.role === 0) n++;
    return n;
  }

  roomName() {
    const me = this.me;
    return me ? roomAt(me.x, me.y) : '';
  }

  private seekStarts() {
    sfx.start();
    const me = this.me;
    this.o.onBanner?.(me?.role === 1 ? 'Ready or not… go find them! 👻' : 'Here they come! Stay hidden! 🤫', 'info');
  }

  // ---- every frame ----

  private update(dt: number) {
    this.clock += dt;
    const ref = this.o.referee;
    if (ref && this.phase !== 2) {
      const before = Math.ceil(this.left);
      this.left -= dt;
      if (this.phase === 0 && this.left <= 0) {
        this.phase = 1;
        this.left = this.o.night.secs;
        this.seekStarts();
      } else if (this.phase === 1 && this.left <= 0) {
        this.end(this.candyFound() >= this.o.night.candy);
        return;
      }
      if (this.phase === 0 && before !== Math.ceil(this.left) && Math.ceil(this.left) <= 3) sfx.beep();
    } else if (!ref && this.phase === 0) {
      const n = Math.ceil(this.left);
      if (n <= 3 && n > 0 && n !== this.lastBeep) {
        this.lastBeep = n;
        sfx.beep();
      }
    }
    if (this.phase === 2) return;

    // lightning, on everyone's screen at about the same time
    const elapsed = this.phase === 1 ? this.o.night.secs - this.left : 0;
    if (this.phase === 1 && elapsed > this.nextBolt) {
      this.nextBolt = elapsed + 25 + this.boltRand() * 12;
      this.flash = 0.35;
      sfx.thunder();
    }
    this.flash = Math.max(0, this.flash - dt);

    const me = this.me;
    if (me) this.moveMe(me, dt);

    for (const c of this.chars.values()) {
      if (c === me) continue;
      if (c.bot && ref) this.robot(c, dt);
      else {
        // smooth towards where their device says they are
        const dx = c.tx - c.x,
          dy = c.ty - c.y;
        if (dx * dx + dy * dy > (T * 3) ** 2) {
          c.x = c.tx;
          c.y = c.ty;
        } else {
          const k = Math.min(1, dt * 12);
          c.x += dx * k;
          c.y += dy * k;
        }
        c.moving = Math.abs(dx) + Math.abs(dy) > 2;
        if (Math.abs(dx) > 1) c.face = Math.sign(dx);
      }
    }

    if (ref && this.phase === 1) this.rules();
    if (me) this.heartbeat(me);
  }

  private moveMe(me: Char, dt: number) {
    me.hideCool = Math.max(0, me.hideCool - dt);
    if (input.act) {
      input.act = false;
      this.act();
    }
    if (me.searchT > 0) {
      me.searchT -= dt;
      if (me.searchT <= 0) {
        me.searchT = 0;
        if (this.o.referee) this.resolveSearch(me.id, me.searchSpot);
        else this.o.onSearch?.(me.searchSpot);
        me.searchSpot = -1;
      }
      me.moving = false;
      return;
    }
    if (me.hid >= 0) {
      if (this.phase === 1) me.hideT += dt;
      if (me.hideT >= HIDE_MAX) {
        this.popOut(me);
        this.o.onBanner?.('Out of air! Find a new spot! 💨', 'info');
      }
      me.moving = false;
      return;
    }
    if (me.role === 1 && this.phase === 0) {
      me.moving = false;
      return;
    }
    let ix = input.jx,
      iy = input.jy;
    const k = input.keys;
    if (k.has('ArrowLeft') || k.has('a')) ix -= 1;
    if (k.has('ArrowRight') || k.has('d')) ix += 1;
    if (k.has('ArrowUp') || k.has('w')) iy -= 1;
    if (k.has('ArrowDown') || k.has('s')) iy += 1;
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    me.moving = len > 0.05;
    if (!me.moving) return;
    const sp = (me.role === 1 ? SPEED_GHOST : SPEED_KID) * dt;
    [me.x, me.y] = move(me.x, me.y, ix * sp, iy * sp, R);
    me.tx = me.x;
    me.ty = me.y;
    if (Math.abs(ix) > 0.1) me.face = Math.sign(ix);
  }

  private rules() {
    const list = [...this.chars.values()];
    for (const k of list) {
      if (k.role !== 0 || k.hid >= 0) continue;
      for (const g of list)
        if (g.role === 1 && Math.hypot(g.x - k.x, g.y - k.y) < CATCH) {
          this.catch(k, g);
          break;
        }
      if (k.role !== 0) continue;
      for (let i = 0; i < this.candies.length; i++) {
        if (this.taken.has(i)) continue;
        const [cx, cy] = this.candies[i];
        if (Math.hypot(cx - k.x, cy - k.y) < 22) {
          k.candy++;
          this.event([1, k.id, i]);
        }
      }
    }
  }

  private heartbeat(me: Char) {
    if (me.role !== 0 || this.phase !== 1) return;
    let d = Infinity;
    for (const c of this.chars.values()) if (c.role === 1) d = Math.min(d, Math.hypot(c.x - me.x, c.y - me.y));
    if (d > T * 5) return;
    const gap = 0.45 + (d / (T * 5)) * 0.9;
    if (this.clock - this.heartAt > gap) {
      this.heartAt = this.clock;
      sfx.heart(0.15 + 0.25 * (1 - d / (T * 5)));
    }
  }

  // ---- robots (referee only) ----

  private robot(c: Char, dt: number) {
    c.hideCool = Math.max(0, c.hideCool - dt);
    c.think -= dt;
    if (c.searchT > 0) {
      c.searchT -= dt;
      if (c.searchT <= 0) {
        c.searchT = 0;
        this.searched.set(c.searchSpot, this.clock);
        this.resolveSearch(c.id, c.searchSpot);
        if (c.goalSpot === c.searchSpot) c.goalSpot = -1;
        c.searchSpot = -1;
      }
      c.moving = false;
      return;
    }
    if (c.role === 1) this.ghostBot(c, dt);
    else this.kidBot(c, dt);
  }

  private ghostBot(c: Char, dt: number) {
    if (this.phase !== 1) return;
    // anyone in sight?
    if (c.think <= 0) {
      c.think = 0.25;
      let best = -1,
        bd = LIGHT_GHOST;
      for (const k of this.chars.values()) {
        if (k.role !== 0 || k.hid >= 0) continue;
        const d = Math.hypot(k.x - c.x, k.y - c.y);
        if (d < bd && canSee(c.x, c.y, k.x, k.y)) {
          bd = d;
          best = k.id;
        }
      }
      if (best >= 0) {
        c.chase = best;
        c.goalSpot = -1;
      } else if (c.chase >= 0) {
        // lost them: go to where they were last seen
        const k = this.chars.get(c.chase);
        c.chase = -1;
        if (k && k.role === 0 && k.hid < 0) c.route = path(c.x, c.y, Math.floor(k.x / T), Math.floor(k.y / T));
      }
    }
    const target = c.chase >= 0 ? this.chars.get(c.chase) : undefined;
    if (target && target.role === 0 && target.hid < 0) {
      if (canSee(c.x, c.y, target.x, target.y)) this.walkTo(c, target.x, target.y, 140 * this.o.night.pace, dt);
      else {
        if (!c.route.length || c.think <= 0) c.route = path(c.x, c.y, Math.floor(target.x / T), Math.floor(target.y / T));
        this.follow(c, 140 * this.o.night.pace, dt);
      }
      return;
    }
    if (target) c.chase = -1;
    // a spot someone was seen hiding in
    if (c.goalSpot >= 0) {
      const s = spots[c.goalSpot];
      if (Math.hypot(s.x - c.x, s.y - c.y) < T * 1.3) {
        this.startSearch(c, s.i);
        return;
      }
      if (!c.route.length) c.route = path(c.x, c.y, s.tx, s.ty);
      if (!c.route.length) c.goalSpot = -1;
      this.follow(c, 130 * this.o.night.pace, dt);
      return;
    }
    // wander, and peek into furniture along the way
    if (c.think <= 0.05) {
      const s = this.nearSpot(c, false);
      if (s && this.clock - (this.searched.get(s.i) ?? -99) > 18 && this.rand() < 0.45) {
        this.searched.set(s.i, this.clock);
        this.startSearch(c, s.i);
        return;
      }
    }
    if (!c.route.length) {
      // head for a hiding spot nobody has checked lately
      let pick: Spot | null = null;
      for (let tries = 0; tries < 8; tries++) {
        const s = spots[Math.floor(this.rand() * spots.length)];
        if (this.clock - (this.searched.get(s.i) ?? -99) > 18) {
          pick = s;
          break;
        }
      }
      if (pick) {
        c.goalSpot = pick.i;
        c.route = path(c.x, c.y, pick.tx, pick.ty);
      } else {
        const [tx, ty] = floorTiles[Math.floor(this.rand() * floorTiles.length)];
        c.route = path(c.x, c.y, tx, ty);
      }
    }
    this.follow(c, 115 * this.o.night.pace, dt);
  }

  private kidBot(c: Char, dt: number) {
    // nearest ghost they can see
    let threat: Char | null = null,
      td = T * 4.5;
    if (this.phase === 1)
      for (const g of this.chars.values()) {
        if (g.role !== 1) continue;
        const d = Math.hypot(g.x - c.x, g.y - c.y);
        if (d < td && canSee(c.x, c.y, g.x, g.y)) {
          td = d;
          threat = g;
        }
      }
    if (c.hid >= 0) {
      if (this.phase === 1) c.hideT += dt;
      const wantOut = c.hideT > c.airLimit && !threat;
      if (wantOut || c.hideT >= HIDE_MAX) this.popOut(c);
      c.moving = false;
      return;
    }
    if (threat) {
      // close enough to dive into something before the ghost gets here?
      const s = this.nearSpot(c, true);
      if (s && c.hideCool <= 0 && td > T * 1.6) {
        this.hide(c, s.i);
        return;
      }
      if (c.think <= 0 || !c.route.length) {
        c.think = 0.5;
        let best: [number, number] | null = null,
          bs = -Infinity;
        for (let i = 0; i < 14; i++) {
          const [tx, ty] = floorTiles[Math.floor(this.rand() * floorTiles.length)];
          const px = (tx + 0.5) * T,
            py = (ty + 0.5) * T;
          const score = Math.hypot(px - threat.x, py - threat.y) - 0.6 * Math.hypot(px - c.x, py - c.y);
          if (score > bs) {
            bs = score;
            best = [tx, ty];
          }
        }
        if (best) c.route = path(c.x, c.y, best[0], best[1]);
        c.goalSpot = -1;
        c.goalCandy = -1;
      }
      this.follow(c, 138, dt);
      return;
    }
    // going to a hiding spot?
    if (c.goalSpot >= 0) {
      const s = spots[c.goalSpot];
      if (!this.spotFree(s.i)) {
        c.goalSpot = -1;
        c.route = [];
      } else if (Math.hypot(s.x - c.x, s.y - c.y) < T * 1.3 && c.hideCool <= 0) {
        this.hide(c, s.i);
        c.goalSpot = -1;
        return;
      }
    }
    if (c.goalCandy >= 0 && this.taken.has(c.goalCandy)) {
      c.goalCandy = -1;
      c.route = [];
    }
    if (!c.route.length) {
      c.goalSpot = -1;
      c.goalCandy = -1;
      // in the hiding time, or now and then: find a spot. Otherwise grab some candy.
      const wantCandy = this.phase === 1 && this.taken.size < this.candies.length && this.rand() < 0.6;
      if (wantCandy) {
        let bi = -1,
          bd = Infinity;
        for (let i = 0; i < this.candies.length; i++) {
          if (this.taken.has(i)) continue;
          const d = Math.hypot(this.candies[i][0] - c.x, this.candies[i][1] - c.y) * (0.7 + this.rand() * 0.6);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        }
        if (bi >= 0) {
          c.goalCandy = bi;
          c.route = path(c.x, c.y, Math.floor(this.candies[bi][0] / T), Math.floor(this.candies[bi][1] / T));
          c.route.push([this.candies[bi][0], this.candies[bi][1]]);
        }
      }
      if (!c.route.length) {
        for (let tries = 0; tries < 10; tries++) {
          const s = spots[Math.floor(this.rand() * spots.length)];
          if (!this.spotFree(s.i)) continue;
          if (Math.hypot(s.x - c.x, s.y - c.y) > T * 14) continue;
          c.goalSpot = s.i;
          c.route = path(c.x, c.y, s.tx, s.ty);
          break;
        }
      }
    }
    this.follow(c, 125, dt);
  }

  private follow(c: Char, speed: number, dt: number): void {
    const next = c.route[0];
    if (!next) {
      c.moving = false;
      return;
    }
    if (Math.hypot(next[0] - c.x, next[1] - c.y) < 5) {
      c.route.shift();
      return this.follow(c, speed, dt);
    }
    this.walkTo(c, next[0], next[1], speed, dt);
  }

  private walkTo(c: Char, x: number, y: number, speed: number, dt: number) {
    const dx = x - c.x,
      dy = y - c.y,
      d = Math.hypot(dx, dy);
    if (d < 1) return;
    const step = Math.min(d, speed * dt);
    const [nx, ny] = move(c.x, c.y, (dx / d) * step, (dy / d) * step, R);
    // stuck on a corner: drop the plan and make a new one
    if (Math.abs(nx - c.x) + Math.abs(ny - c.y) < step * 0.2) {
      c.route = [];
      // a little nudge towards the tile centre
      const cx = (Math.floor(c.x / T) + 0.5) * T,
        cy = (Math.floor(c.y / T) + 0.5) * T;
      [c.x, c.y] = move(c.x, c.y, Math.sign(cx - c.x) * Math.min(2, Math.abs(cx - c.x)), Math.sign(cy - c.y) * Math.min(2, Math.abs(cy - c.y)), R);
    } else {
      c.x = nx;
      c.y = ny;
    }
    c.tx = c.x;
    c.ty = c.y;
    c.moving = true;
    if (Math.abs(dx) > 1) c.face = Math.sign(dx);
  }

  // ---- touch joystick ----

  private bindPointer() {
    const cv = this.o.canvas;
    const down = (e: PointerEvent) => {
      if (this.joy) return;
      this.joy = { ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, id: e.pointerId };
      cv.setPointerCapture?.(e.pointerId);
    };
    const mv = (e: PointerEvent) => {
      const j = this.joy;
      if (!j || j.id !== e.pointerId) return;
      j.x = e.clientX;
      j.y = e.clientY;
      const dx = j.x - j.ox,
        dy = j.y - j.oy,
        d = Math.hypot(dx, dy),
        max = 50;
      if (d > max) {
        // drag the base along so turning around is quick
        j.ox = j.x - (dx / d) * max;
        j.oy = j.y - (dy / d) * max;
      }
      const m = Math.min(1, d / max);
      input.jx = d > 6 ? (dx / d) * m : 0;
      input.jy = d > 6 ? (dy / d) * m : 0;
    };
    const up = (e: PointerEvent) => {
      if (this.joy?.id !== e.pointerId) return;
      this.joy = null;
      input.jx = input.jy = 0;
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', mv);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    this.cleanup.push(() => {
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', mv);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
      this.joy = null;
    });
  }

  // ---- drawing ----

  private render() {
    const cv = this.o.canvas,
      dpr = Math.min(2, devicePixelRatio || 1);
    const vw = cv.clientWidth,
      vh = cv.clientHeight;
    if (cv.width !== Math.round(vw * dpr) || cv.height !== Math.round(vh * dpr)) {
      cv.width = Math.round(vw * dpr);
      cv.height = Math.round(vh * dpr);
    }
    const ctx = this.ctx;
    const me = this.me;
    const scale = Math.min(2.2, Math.max(0.8, Math.min(vw, vh) / (T * 8.5)));
    const mx = me ? (me.hid >= 0 ? spots[me.hid].x : me.x) : PX_W / 2,
      my = me ? (me.hid >= 0 ? spots[me.hid].y : me.y) : PX_H / 2;
    // keep the house on screen where it can be
    const camX = clampCam(mx, vw / scale, PX_W),
      camY = clampCam(my, vh / scale, PX_H);
    const sx = (x: number) => (x - camX) * scale + vw / 2,
      sy = (y: number) => (y - camY) * scale + vh / 2;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07040c';
    ctx.fillRect(0, 0, vw, vh);
    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -camY);
    ctx.drawImage(this.bg, 0, 0, PX_W, PX_H);

    const amGhost = me?.role === 1;
    const t = this.clock;

    // candy
    for (let i = 0; i < this.candies.length; i++) {
      if (this.taken.has(i)) continue;
      const [x, y] = this.candies[i];
      drawCandy(ctx, x, y + Math.sin(t * 3 + i) * 2, i);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // spots being searched wobble and show a magnifier
    for (const c of this.chars.values())
      if (c.role === 1 && c.searchT > 0 && c.searchSpot >= 0) {
        const s = spots[c.searchSpot];
        ctx.save();
        ctx.translate(s.x + Math.sin(t * 40) * 2, s.y);
        ctx.font = '20px system-ui, sans-serif';
        write(ctx, '🔍', 0, -T * 0.55);
        ctx.restore();
      }

    // hiders (ghosts get drawn later, so they glow through the dark)
    for (const c of this.chars.values()) {
      if (c.role !== 0) continue;
      if (c.hid >= 0) {
        // only you and your fellow hiders see the eyes peeking out
        if (c === me || !amGhost) drawPeek(ctx, spots[c.hid], c.color, t, c === me);
        continue;
      }
      drawKid(ctx, c, t);
    }

    ctx.restore();

    // the dark, with a light around you
    const light = (amGhost ? LIGHT_GHOST : LIGHT_KID) * this.o.night.light;
    const d = this.dark;
    if (d.width !== cv.width || d.height !== cv.height) {
      d.width = cv.width;
      d.height = cv.height;
    }
    const dc = d.getContext('2d')!;
    dc.setTransform(dpr, 0, 0, dpr, 0, 0);
    dc.globalCompositeOperation = 'source-over';
    dc.clearRect(0, 0, vw, vh);
    const hiding = me && me.hid >= 0;
    const ghostCounting = amGhost && this.phase === 0;
    const darkness = ghostCounting ? 0.985 : this.flash > 0 ? 0.35 : 0.93;
    dc.fillStyle = `rgba(4, 0, 12, ${darkness})`;
    dc.fillRect(0, 0, vw, vh);
    if (!ghostCounting && me) {
      dc.globalCompositeOperation = 'destination-out';
      const lr = (hiding ? light * 0.6 : light) * scale * (1 + Math.sin(t * 9) * 0.015);
      const g = dc.createRadialGradient(sx(mx), sy(my), lr * 0.2, sx(mx), sy(my), lr);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dc.fillStyle = g;
      dc.beginPath();
      dc.arc(sx(mx), sy(my), lr, 0, Math.PI * 2);
      dc.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(d, 0, 0);
    if (!ghostCounting && me && !amGhost) {
      // your candle warms what it lights
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      glow(ctx, sx(mx), sy(my), light * scale * 0.9, '#ff9a3c', 0.2 + 0.03 * Math.sin(t * 13));
    }

    // ghosts glow through the dark: hiders see them coming, ghosts see each other everywhere
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -camY);
    for (const c of this.chars.values()) {
      if (c.role !== 1) continue;
      let alpha = 1;
      if (!amGhost && me) {
        const dist = Math.hypot(c.x - mx, c.y - my);
        alpha = dist < light ? 1 : Math.max(0, 1 - (dist - light) / (GHOST_GLOW - light));
      }
      if (ghostCounting && c !== me) alpha = 0;
      if (alpha <= 0) continue;
      drawGhost(ctx, c, t, alpha, c === me);
    }
    ctx.restore();

    // hiding: a vignette and an air meter
    if (hiding && me) {
      const left = Math.max(0, HIDE_MAX - me.hideT) / HIDE_MAX;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, 0, vw, vh);
      const bw = Math.min(220, vw * 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      roundRect(ctx, vw / 2 - bw / 2, vh * 0.68, bw, 12, 6);
      ctx.fillStyle = left < 0.3 ? '#ff6b6b' : '#7fd8ff';
      roundRect(ctx, vw / 2 - bw / 2, vh * 0.68, bw * left, 12, 6);
      ctx.fillStyle = '#fff';
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      write(ctx, `Hiding in the ${spotName(spots[me.hid])} · air`, vw / 2, vh * 0.68 - 12);
    }

    // ghosts counting
    if (ghostCounting) {
      ctx.fillStyle = '#e8dcff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 96px system-ui, sans-serif';
      write(ctx, String(Math.max(1, Math.ceil(this.left))), vw / 2, vh * 0.42);
      ctx.font = '600 18px system-ui, sans-serif';
      write(ctx, 'Eyes closed! Counting while the hiders hide…', vw / 2, vh * 0.42 + 70);
    }

    // a ghost close by: red edges
    if (me && me.role === 0 && this.phase === 1) {
      let dmin = Infinity;
      for (const c of this.chars.values()) if (c.role === 1) dmin = Math.min(dmin, Math.hypot(c.x - me.x, c.y - me.y));
      if (dmin < T * 4) {
        const k = (1 - dmin / (T * 4)) * (0.55 + 0.45 * Math.sin(t * 10));
        const g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
        g.addColorStop(0, 'rgba(200,0,30,0)');
        g.addColorStop(1, `rgba(200,0,30,${0.55 * k})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, vw, vh);
      }
    }

    // the joystick
    const j = this.joy;
    if (j) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(j.ox, j.oy, 50, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      const dx = j.x - j.ox,
        dy = j.y - j.oy,
        dd = Math.hypot(dx, dy),
        m = Math.min(dd, 50) / (dd || 1);
      ctx.arc(j.ox + dx * m, j.oy + dy * m, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function clampCam(c: number, view: number, world: number) {
  if (view >= world) return world / 2;
  return Math.max(view / 2, Math.min(world - view / 2, c));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), h, Math.min(r, w / 2));
  ctx.fill();
}

export function spotName(s: Spot) {
  return { W: 'wardrobe', B: 'bed', C: 'chest', U: 'curtains', R: 'barrel' }[s.kind] ?? 'spot';
}

function drawKid(ctx: CanvasRenderingContext2D, c: Char, t: number) {
  ctx.save();
  ctx.translate(c.x, c.y);
  shadow(ctx, 4, R, R * 1.3, 6, 0.8);
  person(ctx, 0, R, R * 3.4, { shirt: c.color, pants: '#2f3546', hair: ['#35241a', '#6b4426', '#1c1614', '#a5713a'][c.id % 4], skin: skinOf(c.id), head: 1.5 }, { face: c.moving ? c.face : 0, walk: t * 12, stride: c.moving ? 0.85 : 0, crouch: 0.12 });
  nameTag(ctx, c.name, -R * 2.4 - 9);
  ctx.restore();
}

function drawPeek(ctx: CanvasRenderingContext2D, s: Spot, color: string, t: number, mine: boolean) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (Math.sin(t * 2.3 + s.i) < 0.96)
    for (const ex of [-4.5, 4.5]) {
      ctx.fillStyle = mine ? '#f4efe6' : 'rgba(230,224,212,0.75)';
      ctx.beginPath();
      ctx.ellipse(ex, 0, 3.4, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      eyeball(ctx, ex + Math.sin(t * 1.3) * 0.9, 0, 1.5, color);
    }
  ctx.restore();
}

function drawGhost(ctx: CanvasRenderingContext2D, c: Char, t: number, alpha: number, mine: boolean) {
  const fl = Math.sin(t * 3 + c.id) * 3;
  const h = c.wasGhost ? 20 : 17;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(c.x, c.y + fl - 4);
  spirit(ctx, 0, h, h * 2.9, t + c.id, c.face, c.wasGhost ? '#cfe0ff' : '#c4f0dc');
  // a scarf in their colour so you know who's who
  shape(ctx, tube([[-10, -h * 0.55], [0, -h * 0.42], [10, -h * 0.55]], [4, 4.6, 4]), fillOf(ctx, 'cloth', 0, 0, 16, c.color), 1.4);
  nameTag(ctx, mine ? `${c.name} (you)` : c.name, -h * 2 - 10);
  ctx.restore();
}

function nameTag(ctx: CanvasRenderingContext2D, name: string, y: number) {
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(name).width + 8;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.roundRect(-w / 2, y - 7, w, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#fff';
  write(ctx, name, 0, y + 0.5);
}

// ---- the house, drawn once ----

const FLOORS: Record<string, [kind: Material, color: string]> = {
  Library: ['wood', '#7a4c34'],
  Kitchen: ['stone', '#77737c'],
  'Big Bedroom': ['cloth', '#6e3f52'],
  'Great Hall': ['wood', '#66452f'],
  Nursery: ['cloth', '#4b6274'],
  Bathroom: ['stone', '#5f8580'],
  'Music Room': ['wood', '#6b3d4a'],
  Cellar: ['dirt', '#6a5d49'],
};

/** A wrapped sweet, foil glinting. */
function drawCandy(ctx: CanvasRenderingContext2D, x: number, y: number, i: number) {
  const color = ['#c2304a', '#3a8a5a', '#d08a2a', '#7a48a8'][i % 4];
  shadow(ctx, x + 1, y + 7, 10, 3, 0.7);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.4 + (i % 3) * 0.4);
  for (const d of [-1, 1]) shape(ctx, outline([[d * 4, -1], [d * 11, -5], [d * 9.4, 0], [d * 11, 5], [d * 4, 1]]), fillOf(ctx, 'ice', 0, 0, 20, color), 1.6, 0.4);
  const p = new Path2D();
  p.ellipse(0, 0, 6, 4.8, 0, 0, Math.PI * 2);
  shape(ctx, p, color, 2.4, 0.4);
  ctx.save();
  ctx.clip(p);
  ctx.strokeStyle = 'rgba(255,245,235,0.8)';
  ctx.lineWidth = 1.3;
  for (const q of [-4, 0, 4]) {
    ctx.beginPath();
    ctx.moveTo(q - 2, 6);
    ctx.quadraticCurveTo(q, 0, q + 3, -6);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-2, -2.4, 1.6, 0.8, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHouse(): HTMLCanvasElement {
  const k = 2;
  const cv = document.createElement('canvas');
  cv.width = PX_W * k;
  cv.height = PX_H * k;
  const c = cv.getContext('2d')!;
  c.scale(k, k);
  const r = rng(7);
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      if (tiles[ty * W + tx] === '#') continue;
      const x = tx * T,
        y = ty * T;
      const [kind, color] = FLOORS[roomAt(x + 1, y + 1)] ?? ['wood', '#5c4030'];
      c.fillStyle = fillOf(c, kind, 0, 0, kind === 'cloth' ? 70 : 170, color);
      c.fillRect(x, y, T, T);
      if (kind === 'wood') {
        // boards with nails
        c.fillStyle = 'rgba(0,0,0,0.45)';
        for (let i = 0; i < 4; i++) c.fillRect(x, y + (i * T) / 4, T, 1);
        const off = ((tx * 7 + ty * 3) % 4) * (T / 4);
        for (let i = 0; i < 4; i += 2) c.fillRect(x + ((off + i * 9) % T), y + (i * T) / 4, 1, T / 4);
      } else if (kind === 'stone') {
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.fillRect(x, y, T, 1.4);
        c.fillRect(x, y, 1.4, T);
      }
      if (r() < 0.12) puff(c, x + r() * T, y + r() * T, 16 + r() * 22, '#0a0608', 0.4);
    }
  // worn rugs down the middle of the big rooms
  const rug = (x: number, y: number, w: number, h: number, color: string) => {
    shadow(c, x + w / 2, y + h / 2 + 3, w * 0.55, h * 0.6, 0.4);
    c.fillStyle = fillOf(c, 'cloth', x, y, 60, color);
    c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(214,172,92,0.55)';
    for (const [o, l] of [[5, 2], [9, 0.8], [15, 0.8]]) {
      c.lineWidth = l;
      c.strokeRect(x + o, y + o, w - o * 2, h - o * 2);
    }
    for (let q = x + 24; q < x + w - 20; q += 22) {
      c.save();
      c.translate(q, y + h / 2);
      c.rotate(Math.PI / 4);
      c.strokeRect(-5, -5, 10, 10);
      c.restore();
    }
  };
  rug(4 * T, 13.1 * T, 28 * T, 1.5 * T, '#6e1f2a');
  // things on the floor don't cover the walls; walls stand up and throw shade
  const wallAt = (tx: number, ty: number) => tile(tx, ty) === '#';
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      if (wallAt(tx, ty)) continue;
      const x = tx * T,
        y = ty * T;
      if (wallAt(tx, ty - 1)) {
        const g = c.createLinearGradient(0, y, 0, y + 24);
        g.addColorStop(0, 'rgba(0,0,0,0.75)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(x, y, T, 24);
      }
      if (wallAt(tx - 1, ty)) {
        const g = c.createLinearGradient(x, 0, x + 14, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.6)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(x, y, 14, T);
      }
    }
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      if (!wallAt(tx, ty)) continue;
      const x = tx * T,
        y = ty * T;
      c.fillStyle = fillOf(c, 'brick', 0, 0, 90, '#5a4c5e');
      c.fillRect(x, y, T, T);
      c.fillStyle = 'rgba(6,3,10,0.45)';
      c.fillRect(x, y, T, T);
      c.fillStyle = 'rgba(200,190,220,0.22)';
      if (!wallAt(tx, ty - 1)) c.fillRect(x, y, T, 2);
      if (!wallAt(tx - 1, ty)) c.fillRect(x, y, 2, T);
      // the lit face of the wall above a floor: paneling with a rail
      if (ty + 1 < H && !wallAt(tx, ty + 1)) {
        c.fillStyle = fillOf(c, 'wood', 0, 0, 80, '#6a4a3a');
        c.fillRect(x, y + T - 14, T, 14);
        c.fillStyle = 'rgba(255,225,180,0.3)';
        c.fillRect(x, y + T - 14, T, 1.4);
        c.fillStyle = 'rgba(0,0,0,0.5)';
        for (const q of [0, T / 2]) c.fillRect(x + q, y + T - 12, 1.2, 12);
        c.fillRect(x, y + T - 2, T, 2);
      }
    }
  // cobwebs in a few corners
  c.strokeStyle = 'rgba(220,220,235,0.25)';
  c.lineWidth = 0.8;
  for (let ty = 1; ty < H - 1; ty++)
    for (let tx = 1; tx < W - 1; tx++) {
      if (tiles[ty * W + tx] !== '.' || tile(tx - 1, ty) !== '#' || tile(tx, ty - 1) !== '#' || r() > 0.5) continue;
      const x = tx * T,
        y = ty * T;
      for (let a = 0; a <= 3; a++) {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.cos((a * Math.PI) / 6) * 26, y + Math.sin((a * Math.PI) / 6) * 26);
        c.stroke();
      }
      for (const rr of [9, 17, 24]) {
        c.beginPath();
        c.arc(x, y, rr, 0, Math.PI / 2);
        c.stroke();
      }
    }
  // furniture
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const ch = tiles[ty * W + tx];
      if ('WBCURSTOP'.includes(ch)) drawFurniture(c, ch, tx, ty);
    }
  return cv;
}

function drawFurniture(c: CanvasRenderingContext2D, ch: string, tx: number, ty: number) {
  const x = tx * T,
    y = ty * T;
  const same = (dx: number, dy: number) => tile(tx + dx, ty + dy) === ch;
  const wood = (color: string, size = 60) => fillOf(c, 'wood', x, y, size, color);
  const box = (bx: number, by: number, w: number, h: number, fill: string | CanvasPattern, depth = 4, r = 2) => {
    const p = new Path2D();
    p.roundRect(bx, by, w, h, r);
    shape(c, p, fill, depth, 0.14);
  };
  const brass = '#b8903f';
  // several tiles of one thing join up: the inset only applies on open sides
  const L = same(-1, 0) ? 0 : 3,
    U = same(0, -1) ? 0 : 3,
    Rr = same(1, 0) ? 0 : 3,
    D = same(0, 1) ? 0 : 3;
  c.save();
  if (!same(0, 1)) shadow(c, x + T / 2 + 4, y + T - 4, T * 0.75, 13, 0.8);
  switch (ch) {
    case 'W': {
      box(x + 2, y - 4, T - 4, T + 2, wood('#5a3520'), 6);
      box(x, y - 7, T, 6, wood('#6e452b'), 2);
      for (const q of [5, T / 2 + 1]) {
        box(x + q, y + 2, T / 2 - 6, T / 2 - 6, wood('#70462a'), 3);
        box(x + q, y + T / 2, T / 2 - 6, T / 2 - 6, wood('#70462a'), 3);
      }
      c.fillStyle = brass;
      for (const q of [-3, 3]) {
        c.beginPath();
        c.arc(x + T / 2 + q, y + T / 2 - 2, 1.7, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'B': {
      c.fillStyle = wood('#4a2c1a');
      c.fillRect(x + L * 0.5, y + U * 0.5, T - (L + Rr) * 0.5, T - (U + D) * 0.5);
      const by = !same(0, -1) ? 17 : 0;
      c.fillStyle = fillOf(c, 'cloth', 0, 0, 90, '#74394f');
      c.fillRect(x + L * 1.6, y + by, T - (L + Rr) * 1.6, T - by - D * 1.6);
      // rumpled quilt
      c.strokeStyle = 'rgba(20,4,12,0.4)';
      c.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(x, y + by + i * 10 + 4);
        c.bezierCurveTo(x + 12, y + by + i * 10 - 2, x + 24, y + by + i * 10 + 9, x + T, y + by + i * 10 + 3);
        c.stroke();
      }
      if (by) {
        box(x + 4 + (L ? 1 : 0), y + 4, T - 9, 13, fillOf(c, 'cloth', 0, 0, 40, '#d8d0c4'), 4, 5);
        c.fillStyle = fillOf(c, 'cloth', 0, 0, 40, '#cfc6bb');
        c.fillRect(x + L, y + 18, T - L - Rr, 5);
      }
      break;
    }
    case 'C': {
      box(x + 4, y + 12, T - 8, T - 18, wood('#6e4526', 40), 4);
      box(x + 3, y + 6, T - 6, 12, wood('#7d5130', 40), 5, 5);
      c.fillStyle = fillOf(c, 'metal', x, y, 40, '#8a7a5a');
      for (const q of [8, T - 12]) c.fillRect(x + q, y + 6, 4, T - 12);
      c.fillRect(x + 4, y + 17, T - 8, 2);
      box(x + T / 2 - 4, y + 15, 8, 9, brass, 2);
      c.fillStyle = '#140c06';
      c.fillRect(x + T / 2 - 0.8, y + 18, 1.6, 4);
      break;
    }
    case 'U': {
      // heavy velvet hanging in folds
      for (let i = 0; i < 6; i++) {
        const w = (T - 4) / 6;
        const g = c.createLinearGradient(x + 2 + i * w, 0, x + 2 + (i + 1) * w, 0);
        g.addColorStop(0, '#2c060c');
        g.addColorStop(0.4, '#8a1f2e');
        g.addColorStop(0.6, '#6e1522');
        g.addColorStop(1, '#22040a');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x + 2 + i * w, y - 4);
        c.lineTo(x + 2 + (i + 1) * w, y - 4);
        c.lineTo(x + 2 + (i + 1) * w, y + T - 4);
        c.quadraticCurveTo(x + 2 + (i + 0.5) * w, y + T, x + 2 + i * w, y + T - 4);
        c.fill();
      }
      box(x - 1, y - 6, T + 2, 4, brass, 1.6, 2);
      c.fillStyle = brass;
      c.fillRect(x + 2, y + T - 8, T - 4, 1.6);
      break;
    }
    case 'R': {
      const cx = x + T / 2,
        cy = y + T / 2;
      const p = new Path2D();
      p.arc(cx, cy, T / 2 - 3, 0, Math.PI * 2);
      shape(c, p, wood('#6b4628', 50), 6);
      c.strokeStyle = '#4b4742';
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(cx, cy, T / 2 - 5, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = wood('#85603c', 40);
      c.beginPath();
      c.arc(cx, cy, T / 2 - 8, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.5)';
      c.lineWidth = 1;
      for (const q of [-7, -2, 3, 8]) {
        c.beginPath();
        c.moveTo(cx - 10, cy + q);
        c.lineTo(cx + 10, cy + q);
        c.stroke();
      }
      break;
    }
    case 'S': {
      box(x, y - 6, T, T + 2, wood('#4a2e1c'), 5, 0);
      const cols = ['#6e2424', '#28425e', '#2f5a3e', '#7a6428', '#533a64', '#7a4628', '#3a3230'];
      for (let row = 0; row < 3; row++) {
        c.fillStyle = '#120a06';
        c.fillRect(x + 2, y - 2 + row * 12, T - 4, 10);
        let bx = x + 3;
        for (let b = 0; bx < x + T - 6; b++) {
          const n = (tx * 13 + row * 7 + b * 11) % 10;
          const w = 3 + (n % 3) * 0.9,
            h = 7 + (n % 4) * 0.8;
          const g = c.createLinearGradient(bx, 0, bx + w, 0);
          const col = cols[(tx * 3 + row * 5 + b) % cols.length];
          g.addColorStop(0, col);
          g.addColorStop(0.4, blend(col, '#ffffff', 0.25));
          g.addColorStop(1, blend(col, '#000000', 0.6));
          c.fillStyle = g;
          c.fillRect(bx, y + 8 - h + row * 12, w, h);
          c.fillStyle = 'rgba(214,176,96,0.7)';
          c.fillRect(bx + 0.6, y + 10 - h + row * 12, w - 1.2, 0.7);
          bx += w + 0.5;
        }
      }
      break;
    }
    case 'T': {
      c.fillStyle = wood('#64422c', 90);
      c.fillRect(x + L, y + U, T - L - Rr, T - U - D);
      c.fillStyle = 'rgba(255,226,190,0.25)';
      if (U) c.fillRect(x + L, y + U, T - L - Rr, 1.6);
      c.fillStyle = 'rgba(0,0,0,0.6)';
      if (D) c.fillRect(x + L, y + T - D - 4, T - L - Rr, 4);
      if ((tx + ty) % 3 === 0) {
        const cx = x + T / 2,
          cy = y + T / 2;
        glow(c, cx, cy - 6, 58, '#ff9a3c', 0.5);
        shadow(c, cx + 2, cy + 6, 9, 4, 0.7);
        box(cx - 6, cy + 3, 12, 3, brass, 1.4);
        box(cx - 2.2, cy - 7, 4.4, 11, '#e9dfc8', 1.6);
        fire(c, cx, cy - 11, 2.6, tx);
      }
      break;
    }
    case 'O': {
      const cx = x + T / 2,
        cy = y + T / 2 + 5;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + tx;
        const len = 13 + ((i * 7) % 6);
        const tip: [number, number] = [cx + Math.cos(a) * len, cy - 8 + Math.sin(a) * len * 0.8 + 5];
        shape(c, tube([[cx, cy - 4], [cx + Math.cos(a) * len * 0.6, cy - 14 + Math.sin(a) * len * 0.4], tip], [1.4, 5, 0.6]), ['#56602f', '#6e5c30', '#434e2a'][i % 3], 1.6);
      }
      box(cx - 9, cy - 3, 18, 15, fillOf(c, 'brick', x, y, 200, '#8a5238'), 5, 4);
      box(cx - 10.5, cy - 6, 21, 5, '#9a6246', 2);
      break;
    }
    case 'P': {
      box(x, y - 4, T, T + 1, '#17131a', 6, 2);
      c.fillStyle = 'rgba(255,255,255,0.14)';
      c.fillRect(x + 3, y - 1, T - 8, 3);
      c.fillStyle = '#e6dfd0';
      c.fillRect(x + 2, y + T - 15, T - 4, 9);
      c.fillStyle = '#0c0a0e';
      for (let i = 0; i < 9; i++) {
        c.fillRect(x + 2 + i * 4, y + T - 15, 0.6, 9);
        if (i % 7 !== 2 && i % 7 !== 6) c.fillRect(x + 4.6 + i * 4, y + T - 15, 2.2, 5.6);
      }
      break;
    }
  }
  c.restore();
}

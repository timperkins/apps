import { write } from '../../../shared/icons';
import { BOT, drawBot, drawBurst, drawHero, drawStar, drawWord, type BotKind } from './art';
import { fillOf, finish, glow, lightning, puff } from '../../../shared/real';
import { weather, type Stage } from '../../../shared/levels';
import { ACTIVE, hasPower, type PowerId } from './academy';
import { sfx } from './audio';

// One training mission. Every device moves its own hero and sends where it is. The host's device
// (or yours, playing solo) runs everything else: the robots, the stars, who got hit and the score,
// and sends a snapshot about 15 times a second.

export const W = 1600;
export const H = 1200;

/** Robots in a wave, as [kind, how many]: 0 training bot, 1 zippy, 2 tank bot, 3 Gloom's mech, 4 zapper drone. */
type Wave = [kind: BotKind, count: number][];

export interface MissionPlan extends Stage {
  waves: Wave[];
  /** Said under each wave's number. */
  says: string[];
  /** Gloom's mechs: armor and speed (1 is normal), and whether they fire a ring of lasers when they stomp. */
  mech: { hp: number; speed: number; guns?: boolean };
}

const MECH = "Doctor Gloom's Mega Mech is here!";
export const MISSIONS: MissionPlan[] = [
  {
    name: 'Training day', note: 'Five waves, and a surprise at the end.', mech: { hp: 1, speed: 1 },
    waves: [[[0, 7]], [[0, 8], [1, 4]], [[0, 9], [1, 5], [2, 2]], [[0, 10], [1, 7], [2, 4]], [[3, 1], [0, 5]]],
    says: ['Training starts! Smash the robots.', 'Zippy bots are fast!', 'Tank bots are tough!', 'Lots of robots!', MECH],
  },
  {
    name: 'Zapper alert', note: 'New drones that shoot. Keep moving!', mood: 'dawn', mech: { hp: 0.7, speed: 1.1 },
    waves: [[[0, 5], [4, 2]], [[0, 6], [4, 4]], [[1, 8], [4, 4]], [[2, 3], [4, 6]], [[3, 1], [4, 4]]],
    says: ['Zapper drones shoot. Dodge the blue bolts!', 'More drones!', 'Fast ones and flying ones.', 'Tanks in front, drones behind.', 'A mech with a drone escort!'],
  },
  {
    name: 'Night shift', note: 'The zippy bots come out after dark.', mood: 'night', mech: { hp: 1, speed: 1.35 },
    waves: [[[1, 10]], [[1, 12], [0, 6]], [[1, 14], [4, 3]], [[1, 16], [2, 2]], [[1, 20]], [[3, 1], [1, 8]]],
    says: ['They are quick!', 'And they brought friends.', 'Watch the sky too.', 'Zoom zoom!', 'Twenty zippy bots!', 'This mech can run!'],
  },
  {
    name: 'The tank yard', note: 'Heavy robots and a lot of armor.', mood: 'dusk', mech: { hp: 1.4, speed: 0.9 },
    waves: [[[2, 4]], [[2, 5], [0, 6]], [[2, 6], [4, 4]], [[2, 9]], [[3, 1], [2, 4]]],
    says: ['Hit them again and again!', 'Little ones too.', 'Drones are guarding the tanks.', 'Nine tanks!', 'The armored mech!'],
  },
  {
    name: 'Double trouble', note: 'Doctor Gloom built two mechs.', mood: 'rain', mech: { hp: 0.75, speed: 1.1 },
    waves: [[[0, 12]], [[1, 10], [4, 4]], [[3, 1]], [[2, 6], [1, 8]], [[0, 12], [4, 6]], [[3, 2], [0, 6]]],
    says: ['Warm up!', 'Speed and lasers.', 'A mech already?', 'Heavy and fast.', 'Almost there...', 'TWO mechs!'],
  },
  {
    name: 'Frozen lab', note: 'These mechs shoot in every direction.', mood: 'snow', mech: { hp: 1.1, speed: 1, guns: true },
    waves: [[[4, 6]], [[0, 10], [2, 4]], [[4, 8], [1, 6]], [[2, 8], [4, 4]], [[3, 1], [4, 5]]],
    says: ['Drones in the snow!', 'Robots from the lab.', 'So many bolts!', 'The lab guards.', 'When it stomps, lasers fly everywhere!'],
  },
  {
    name: 'Robot storm', note: 'Seven waves with hardly a rest.', mood: 'storm', mech: { hp: 1.2, speed: 1.2, guns: true },
    waves: [[[0, 14]], [[1, 14]], [[4, 10]], [[2, 9]], [[0, 10], [1, 10]], [[2, 6], [4, 8]], [[3, 2], [1, 6]]],
    says: ['Here they come!', 'Faster!', 'Look up!', 'Heavier!', 'All at once!', 'Hold on, heroes!', 'Two mechs in the storm!'],
  },
  {
    name: "Gloom's tower", note: 'The last fight against Doctor Gloom.', mood: 'embers', mech: { hp: 1.3, speed: 1.2, guns: true },
    waves: [[[0, 10], [4, 5]], [[2, 7], [1, 8]], [[3, 1], [1, 6]], [[4, 12]], [[2, 10], [4, 5]], [[3, 2]], [[1, 16], [4, 8]], [[3, 3], [0, 6]]],
    says: ['The tower guards!', 'Up the stairs...', 'A mech blocks the way!', 'The drone room.', 'The tank room.', 'Two at the door!', 'One more floor!', 'Doctor Gloom has THREE mechs!'],
  },
];
const HERO_R = 20;
const SPEED = 250;
const DASH_SPEED = 840;
const DASH_T = 0.22;
const MAX_HP = 5;
const LIVES = 3;
const RESPAWN = 4;

export interface Player {
  id: number;
  name: string;
  color: string;
  emblem: string;
  level: number;
}

/** id, x, y, face, hp, lives, down (0 fine, >0 back in that many s, -1 out), shield, mega, score, dashing */
export type HeroSnap = [number, number, number, number, number, number, number, number, number, number, number];
/** x, y, vx, vy of a laser bolt */
type BoltSnap = [number, number, number, number];
/** id, kind, x, y, hp %, frozen, face */
type BotSnap = [number, BotKind, number, number, number, number, number];
type StarSnap = [number, number, number];

type FxKind = 'punch' | 'laser' | 'dash' | 'shield' | 'ice' | 'thunder' | 'mega' | 'boom' | 'bigboom' | 'warn' | 'stomp' | 'hurt' | 'down' | 'star' | 'hit';
export interface Fx {
  k: FxKind;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  /** Whose power or who it happened to. */
  o?: number;
}
const OWN_FX: FxKind[] = ['punch', 'dash', 'shield', 'ice', 'thunder', 'mega'];

export interface Snap {
  ph: number;
  w: number;
  tm: number;
  h: HeroSnap[];
  b: BotSnap[];
  s: StarSnap[];
  z: BoltSnap[];
  fx: Fx[];
}

export interface Result {
  win: boolean;
  wave: number;
  scores: [number, number][];
}

interface HeroS {
  p: Player;
  x: number;
  y: number;
  rx: number;
  ry: number;
  face: number;
  moving: boolean;
  hp: number;
  lives: number;
  down: number;
  shield: number;
  mega: number;
  score: number;
  dashT: number;
  dashN: number;
  inv: number;
  laserT: number;
  punchT: number;
  hurtT: number;
}

interface BotS {
  id: number;
  kind: BotKind;
  x: number;
  y: number;
  rx: number;
  ry: number;
  hp: number;
  max: number;
  frozen: number;
  flash: number;
  face: number;
  kx: number;
  ky: number;
  shieldHit: number;
  dashHit: string;
  stompT: number;
  shootT: number;
  warned: boolean;
  minionT: number;
  seen: boolean;
}

interface StarS {
  id: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  vy: number;
  age: number;
  seen: boolean;
}

interface Word {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  life: number;
  size: number;
}
interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  age: number;
  life: number;
  color: string;
  width: number;
  fill?: string;
}
interface Beam {
  x: number;
  y: number;
  x2: number;
  y2: number;
  age: number;
  life: number;
  color: string;
  bolt: boolean;
}
interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
  size: number;
}

// ---- input ----

const keys = new Set<string>();
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  current?.onKey(e.code, e.repeat);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let current: Mission | null = null;

const POW_WORDS = ['POW!', 'BAM!', 'WHAM!', 'BOOM!', 'SMASH!', 'KAPOW!'];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export interface MissionOpts {
  canvas: HTMLCanvasElement;
  buttons: HTMLElement;
  me: Player;
  players: Player[];
  /** Which mission this is. */
  plan: MissionPlan;
  /** True on the device that runs the mission (host or solo). */
  authority: boolean;
  /** Guests: send a power use to the host. */
  sendPower?: (p: PowerId) => void;
  /** Host: the mission ended. */
  onEnd?: (r: Result) => void;
}

export class Mission {
  readonly heroes = new Map<number, HeroS>();
  readonly bots = new Map<number, BotS>();
  readonly stars = new Map<number, StarS>();
  /** Laser bolts from the robots. */
  private bolts: { x: number; y: number; vx: number; vy: number; age: number }[] = [];
  phase = 0;
  wave = 1;
  tm = 3;
  t = 0;
  result: Result | null = null;

  private c: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private queue: BotKind[] = [];
  private spawnT = 0;
  private nextId = 1;
  private outFx: Fx[] = [];
  private cool = new Map<PowerId, number>();
  private words: Word[] = [];
  private rings: Ring[] = [];
  private beams: Beam[] = [];
  private parts: Part[] = [];
  private shake = 0;
  private joy: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private aim = { x: 1, y: 0 };
  private btns = new Map<PowerId, HTMLButtonElement>();
  private prevDown = 0;
  private prevHp = MAX_HP;
  private cam = { x: W / 2, y: H / 2, z: 1 };
  private dpr = 1;

  constructor(private o: MissionOpts) {
    this.c = o.canvas.getContext('2d')!;
    for (const p of o.players) this.addHero(p);
    if (!this.heroes.has(o.me.id)) this.addHero(o.me);
    this.buildButtons();
    this.bindJoystick();
  }

  get me() {
    return this.heroes.get(this.o.me.id)!;
  }

  private addHero(p: Player) {
    const n = this.heroes.size;
    const a = (n / 8) * Math.PI * 2;
    const x = W / 2 + Math.cos(a) * 70,
      y = H / 2 + Math.sin(a) * 50;
    this.heroes.set(p.id, {
      p,
      x,
      y,
      rx: x,
      ry: y,
      face: 1,
      moving: false,
      hp: MAX_HP,
      lives: LIVES,
      down: 0,
      shield: 0,
      mega: 0,
      score: 0,
      dashT: 0,
      dashN: 0,
      inv: 0,
      laserT: 0.5,
      punchT: 0,
      hurtT: 0,
    });
  }

  start() {
    current = this;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    if (current === this) current = null;
    this.o.buttons.innerHTML = '';
    this.o.canvas.onpointerdown = this.o.canvas.onpointermove = this.o.canvas.onpointerup = this.o.canvas.onpointercancel = null;
  }

  // ---------------------------------------------------------------- controls

  private buildButtons() {
    const box = this.o.buttons;
    box.innerHTML = '';
    const mk = (id: PowerId, icon: string, label: string, big = false) => {
      const b = document.createElement('button');
      b.className = big ? 'pw big' : 'pw';
      b.innerHTML = `<span class="i">${icon}</span><span class="l">${label}</span>`;
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.usePower(id);
      });
      box.append(b);
      this.btns.set(id, b);
    };
    for (const p of ACTIVE.filter(p => p.id !== 'punch' && hasPower(this.o.me.level, p.id))) mk(p.id, p.icon, p.name.split(' ')[1] ?? p.name);
    mk('punch', '👊', 'POW', true);
  }

  private bindJoystick() {
    const cv = this.o.canvas;
    cv.onpointerdown = e => {
      if (this.joy) return;
      cv.setPointerCapture?.(e.pointerId);
      this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    };
    cv.onpointermove = e => {
      if (this.joy?.id !== e.pointerId) return;
      this.joy.x = e.clientX;
      this.joy.y = e.clientY;
      // drag the base along if the finger goes far, so turning around is quick
      const dx = this.joy.x - this.joy.ox,
        dy = this.joy.y - this.joy.oy,
        d = Math.hypot(dx, dy);
      if (d > 70) {
        this.joy.ox = this.joy.x - (dx / d) * 70;
        this.joy.oy = this.joy.y - (dy / d) * 70;
      }
    };
    cv.onpointerup = cv.onpointercancel = e => {
      if (this.joy?.id === e.pointerId) this.joy = null;
    };
  }

  onKey(code: string, repeat: boolean) {
    if (code === 'Space' || code === 'KeyJ' || code === 'Enter') this.usePower('punch');
    if (repeat) return;
    const p = ACTIVE.find(p => p.key && 'Digit' + p.key === code);
    if (p) this.usePower(p.id);
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.usePower('dash');
  }

  private input() {
    let x = 0,
      y = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
    if (this.joy) {
      const dx = this.joy.x - this.joy.ox,
        dy = this.joy.y - this.joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        const k = Math.min(1, d / 55) / d;
        x += dx * k;
        y += dy * k;
      }
    }
    const d = Math.hypot(x, y);
    if (d > 1) {
      x /= d;
      y /= d;
    }
    return { x, y };
  }

  private alive(h: HeroS) {
    return h.down === 0 && h.lives > 0;
  }

  usePower(id: PowerId) {
    const me = this.me;
    if (!me || !this.alive(me) || this.phase === 2) return;
    if (!hasPower(this.o.me.level, id)) return;
    if ((this.cool.get(id) ?? 0) > 0) return;
    const def = ACTIVE.find(p => p.id === id);
    if (!def) return;
    this.cool.set(id, def.cool);
    if (id === 'dash') {
      me.dashT = DASH_T;
      me.dashN++;
      const inp = this.input();
      if (Math.hypot(inp.x, inp.y) > 0.2) this.aim = { x: inp.x / Math.hypot(inp.x, inp.y), y: inp.y / Math.hypot(inp.x, inp.y) };
    }
    if (id === 'punch') me.punchT = 0.25;
    this.playFx({ k: id, x: me.x, y: me.y, o: me.p.id });
    if (this.o.authority) this.resolve(me.p.id, id, true);
    else this.o.sendPower?.(id);
  }

  // ---------------------------------------------------------------- network

  /** Host: a guest says where their hero is. */
  setPos(id: number, x: number, y: number, face: number) {
    const h = this.heroes.get(id);
    if (!h || id === this.o.me.id) return;
    if (!this.alive(h)) return;
    h.moving = Math.hypot(x - h.x, y - h.y) > 2;
    h.x = Math.max(HERO_R, Math.min(W - HERO_R, x));
    h.y = Math.max(40, Math.min(H - 10, y));
    h.face = face < 0 ? -1 : 1;
  }

  /** Host: a guest used a power. */
  guestPower(id: number, p: PowerId) {
    const h = this.heroes.get(id);
    if (!h || !this.alive(h) || !hasPower(h.p.level, p)) return;
    if (p === 'punch') h.punchT = 0.25;
    if (p === 'dash') {
      h.dashT = DASH_T + 0.1;
      h.dashN++;
    }
    this.resolve(id, p, false);
  }

  /** Host: someone left. */
  drop(id: number) {
    this.heroes.delete(id);
  }

  snapshot(): Snap {
    const r = (v: number) => Math.round(v);
    const s: Snap = {
      ph: this.phase,
      w: this.wave,
      tm: Math.round(this.tm * 10) / 10,
      h: [...this.heroes.values()].map(h => [h.p.id, r(h.x), r(h.y), h.face, h.hp, h.lives, Math.round(h.down * 10) / 10, h.shield > 0 ? 1 : 0, h.mega > 0 ? 1 : 0, h.score, h.dashT > 0 ? 1 : 0]),
      b: [...this.bots.values()].map(b => [b.id, b.kind, r(b.x), r(b.y), Math.ceil((b.hp / b.max) * 100), b.frozen > 0 ? 1 : 0, b.face]),
      s: [...this.stars.values()].map(s => [s.id, r(s.x), r(s.y)]),
      z: this.bolts.map(b => [r(b.x), r(b.y), r(b.vx), r(b.vy)]),
      fx: this.outFx,
    };
    this.outFx = [];
    return s;
  }

  /** Guest: what the host's mission looks like now. */
  applySnap(s: Snap) {
    if (s.ph === 0 && this.phase === 1 && s.w > this.wave) sfx.wave();
    this.phase = s.ph;
    this.wave = s.w;
    this.tm = s.tm;
    this.bolts = s.z.map(([x, y, vx, vy]) => ({ x, y, vx, vy, age: 0 }));
    for (const [id, x, y, face, hp, lives, down, shield, mega, score, dash] of s.h) {
      const h = this.heroes.get(id);
      if (!h) continue;
      if (id !== this.o.me.id) {
        h.moving = Math.hypot(x - h.x, y - h.y) > 2;
        h.x = x;
        h.y = y;
        h.face = face;
        h.dashT = dash ? 0.05 : 0;
      }
      h.hp = hp;
      h.lives = lives;
      h.down = down;
      h.shield = shield ? 1 : 0;
      h.mega = mega ? 1 : 0;
      h.score = score;
    }
    for (const h of this.heroes.values()) if (!s.h.some(x => x[0] === h.p.id)) this.heroes.delete(h.p.id);
    for (const b of this.bots.values()) b.seen = false;
    for (const [id, kind, x, y, hp, frozen, face] of s.b) {
      let b = this.bots.get(id);
      if (!b) {
        b = this.newBot(id, kind, x, y);
        this.bots.set(id, b);
      }
      if (hp < Math.ceil((b.hp / b.max) * 100)) b.flash = 0.12;
      b.x = x;
      b.y = y;
      b.hp = (hp / 100) * b.max;
      b.frozen = frozen;
      b.face = face;
      b.seen = true;
    }
    for (const b of this.bots.values()) if (!b.seen) this.bots.delete(b.id);
    for (const st of this.stars.values()) st.seen = false;
    for (const [id, x, y] of s.s) {
      let st = this.stars.get(id);
      if (!st) {
        st = { id, x, y, rx: x, ry: y, vx: 0, vy: 0, age: 0, seen: true };
        this.stars.set(id, st);
      }
      st.x = x;
      st.y = y;
      st.seen = true;
    }
    for (const st of this.stars.values()) if (!st.seen) this.stars.delete(st.id);
    for (const f of s.fx) if (!(f.o === this.o.me.id && OWN_FX.includes(f.k))) this.playFx(f);
  }

  // ---------------------------------------------------------------- the host's world

  private newBot(id: number, kind: BotKind, x: number, y: number): BotS {
    const n = this.heroes.size;
    const max = kind === 3 ? Math.round(BOT[3].hp * this.o.plan.mech.hp * (1 + 0.55 * (n - 1))) : BOT[kind].hp;
    return { id, kind, x, y, rx: x, ry: y, hp: max, max, frozen: 0, flash: 0, face: 1, kx: 0, ky: 0, shieldHit: 0, dashHit: '', stompT: 4 + Math.random() * 2, shootT: 1.5 + Math.random() * 2, warned: false, minionT: 7, seen: true };
  }

  private startWave() {
    const n = this.heroes.size;
    const m = 1 + 0.6 * (n - 1);
    const q: BotKind[] = [];
    const add = (k: BotKind, count: number) => {
      for (let i = 0; i < Math.round(count * m); i++) q.push(k);
    };
    const wave = this.o.plan.waves[this.wave - 1];
    // bosses first, and never more of them for a bigger team (they get more armor instead)
    for (const [k, count] of wave) if (k === 3) for (let i = 0; i < count; i++) q.push(k);
    const bosses = q.length;
    for (const [k, count] of wave) if (k !== 3) add(k, count);
    for (let i = q.length - 1; i > bosses; i--) {
      const j = bosses + Math.floor(Math.random() * (i - bosses + 1));
      [q[i], q[j]] = [q[j], q[i]];
    }
    this.queue = q;
    this.spawnT = 0.3;
  }

  private spawn(kind: BotKind, near?: { x: number; y: number }) {
    let x = 0,
      y = 0;
    if (near) {
      const a = Math.random() * Math.PI * 2;
      x = near.x + Math.cos(a) * 90;
      y = near.y + Math.sin(a) * 60;
    } else {
      // from a gate on the edge, away from heroes if we can
      for (let tries = 0; tries < 8; tries++) {
        const side = Math.floor(Math.random() * 4);
        x = side < 2 ? rand(80, W - 80) : side === 2 ? 40 : W - 40;
        y = side === 0 ? 60 : side === 1 ? H - 30 : rand(80, H - 40);
        if ([...this.heroes.values()].every(h => Math.hypot(h.x - x, h.y - y) > 260)) break;
      }
    }
    x = Math.max(40, Math.min(W - 40, x));
    y = Math.max(60, Math.min(H - 20, y));
    const b = this.newBot(this.nextId++, kind, x, y);
    this.bots.set(b.id, b);
    this.addFx({ k: 'hit', x, y });
  }

  private addFx(f: Fx) {
    this.outFx.push(f);
    this.playFx(f);
  }

  /** Host: what a power does. `own` means this device already showed it. */
  private resolve(id: number, p: PowerId, own: boolean) {
    const h = this.heroes.get(id);
    if (!h) return;
    const f: Fx = { k: p, x: Math.round(h.x), y: Math.round(h.y), o: id };
    if (own) this.outFx.push(f);
    else this.addFx(f);
    const near = (r: number) => [...this.bots.values()].filter(b => Math.hypot(b.x - h.x, b.y - h.y) < r + BOT[b.kind].r);
    if (p === 'punch') {
      const big = h.mega > 0;
      for (const b of near(big ? 130 : 80)) {
        const d = Math.hypot(b.x - h.x, b.y - h.y) || 1;
        const kb = b.kind === 3 ? 10 : b.kind === 2 ? 50 : 110;
        b.kx += ((b.x - h.x) / d) * kb * 4;
        b.ky += ((b.y - h.y) / d) * kb * 4;
        this.hit(b, big ? 4 : 2, id);
      }
    } else if (p === 'shield') h.shield = 4;
    else if (p === 'mega') h.mega = 7;
    else if (p === 'ice')
      for (const b of near(270)) {
        b.frozen = b.kind === 3 ? 1.5 : 3.5;
        this.hit(b, 1, id);
      }
    else if (p === 'thunder') {
      for (const b of near(330)) this.hit(b, 6, id);
      this.shake = 0.5;
    }
  }

  private hit(b: BotS, dmg: number, by: number) {
    if (!this.bots.has(b.id)) return;
    b.hp -= dmg;
    b.flash = 0.12;
    const h = this.heroes.get(by);
    if (h) h.score += 1;
    if (b.hp > 0) return;
    this.bots.delete(b.id);
    const def = BOT[b.kind];
    if (h) h.score += def.pts;
    for (let i = 0; i < def.stars; i++) {
      const a = Math.random() * Math.PI * 2,
        v = rand(60, b.kind === 3 ? 380 : 160);
      const st: StarS = { id: this.nextId++, x: b.x, y: b.y, rx: b.x, ry: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, seen: true };
      this.stars.set(st.id, st);
    }
    this.addFx({ k: b.kind === 3 ? 'bigboom' : 'boom', x: Math.round(b.x), y: Math.round(b.y), o: by });
  }

  private hurt(h: HeroS, dmg: number) {
    if (h.shield > 0 || h.inv > 0 || !this.alive(h) || this.phase === 2) return;
    h.hp = Math.max(0, h.hp - dmg);
    h.inv = 1.1;
    this.addFx({ k: 'hurt', x: Math.round(h.x), y: Math.round(h.y), o: h.p.id });
    if (h.hp > 0) return;
    h.lives--;
    h.down = h.lives > 0 ? RESPAWN : -1;
    h.shield = h.mega = 0;
    this.addFx({ k: 'down', x: Math.round(h.x), y: Math.round(h.y), o: h.p.id });
  }

  private step(dt: number) {
    if (this.phase === 2) return;
    this.tm -= dt;
    if (this.phase === 0) {
      if (this.tm <= 0) {
        this.phase = 1;
        this.startWave();
      }
    }
    const heroes = [...this.heroes.values()];
    for (const h of heroes) {
      h.inv = Math.max(0, h.inv - dt);
      h.shield = Math.max(0, h.shield - dt);
      h.mega = Math.max(0, h.mega - dt);
      if (h.p.id !== this.o.me.id) h.dashT = Math.max(0, h.dashT - dt);
      if (h.down > 0) {
        h.down = Math.max(0, h.down - dt);
        if (h.down === 0) {
          h.hp = MAX_HP;
          h.inv = 2;
          h.x = W / 2;
          h.y = H / 2;
        }
      }
    }
    if (this.phase !== 1) return;

    if (this.queue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawn(this.queue.shift()!);
        this.spawnT = this.queue[0] !== undefined && [...this.bots.values()].some(b => b.kind === 3) ? 1.2 : Math.max(0.2, 0.5 - heroes.length * 0.03);
      }
    }

    const live = heroes.filter(h => this.alive(h));
    // laser eyes zap by themselves
    for (const h of live) {
      if (!hasPower(h.p.level, 'laser')) continue;
      h.laserT -= dt;
      if (h.laserT > 0) continue;
      let best: BotS | null = null,
        bd = 340;
      for (const b of this.bots.values()) {
        const d = Math.hypot(b.x - h.x, b.y - h.y);
        if (d < bd) {
          bd = d;
          best = b;
        }
      }
      if (!best) continue;
      h.laserT = 0.7;
      h.face = best.x < h.x ? -1 : 1;
      this.addFx({ k: 'laser', x: Math.round(h.x), y: Math.round(h.y), x2: Math.round(best.x), y2: Math.round(best.y - BOT[best.kind].r), o: h.p.id });
      this.hit(best, 1, h.p.id);
    }

    const bots = [...this.bots.values()];
    for (const b of bots) {
      const def = BOT[b.kind];
      b.flash = Math.max(0, b.flash - dt);
      b.shieldHit = Math.max(0, b.shieldHit - dt);
      b.x += b.kx * dt;
      b.y += b.ky * dt;
      b.kx *= Math.pow(0.004, dt);
      b.ky *= Math.pow(0.004, dt);
      if (b.frozen > 0) {
        b.frozen -= dt;
        continue;
      }
      let tgt: HeroS | null = null,
        td = Infinity;
      for (const h of live) {
        const d = Math.hypot(h.x - b.x, h.y - b.y);
        if (d < td) {
          td = d;
          tgt = h;
        }
      }
      if (tgt && td > 1) {
        let sp = def.speed * (this.wave >= 4 && b.kind === 0 ? 1.15 : b.kind === 3 ? this.o.plan.mech.speed : 1);
        // drones keep their distance
        if (b.kind === 4) sp *= td > 300 ? 1.4 : td < 210 ? -1 : 0;
        b.x += ((tgt.x - b.x) / td) * sp * dt;
        b.y += ((tgt.y - b.y) / td) * sp * dt;
        if (b.kind === 4) {
          b.shootT -= dt;
          if (b.shootT <= 0 && td < 460) {
            b.shootT = 2.4 + Math.random();
            this.shoot(b.x, b.y - 10, Math.atan2(tgt.y - b.y, tgt.x - b.x));
          }
        }
        b.face = tgt.x < b.x ? -1 : 1;
      }
      if (b.kind === 3) {
        b.stompT -= dt;
        if (b.stompT < 1.1 && !b.warned) {
          b.warned = true;
          this.addFx({ k: 'warn', x: Math.round(b.x), y: Math.round(b.y) });
        }
        if (b.stompT <= 0) {
          b.stompT = 4.5;
          b.warned = false;
          this.addFx({ k: 'stomp', x: Math.round(b.x), y: Math.round(b.y) });
          if (this.o.plan.mech.guns) for (let i = 0; i < 10; i++) this.shoot(b.x, b.y - 20, (i / 10) * Math.PI * 2 + this.t);
          for (const h of live) if (Math.hypot(h.x - b.x, (h.y - b.y) * 1.3) < 240) this.hurt(h, 1);
        }
        b.minionT -= dt;
        if (b.minionT <= 0) {
          b.minionT = 8;
          for (let i = 0; i < Math.min(4, 1 + heroes.length); i++) this.spawn(Math.random() < 0.5 ? 0 : 1, b);
        }
      }
    }
    // robots push each other apart so they don't stack up
    for (let i = 0; i < bots.length; i++)
      for (let j = i + 1; j < bots.length; j++) {
        const a = bots[i],
          c = bots[j];
        const min = (BOT[a.kind].r + BOT[c.kind].r) * 0.9;
        const dx = c.x - a.x,
          dy = c.y - a.y,
          d = Math.hypot(dx, dy);
        if (d < min && d > 0.01) {
          const push = (min - d) / 2;
          const wa = a.kind === 3 ? 0.1 : 1,
            wc = c.kind === 3 ? 0.1 : 1;
          a.x -= (dx / d) * push * wa;
          a.y -= (dy / d) * push * wa;
          c.x += (dx / d) * push * wc;
          c.y += (dy / d) * push * wc;
        }
      }
    for (const b of bots) {
      b.x = Math.max(30, Math.min(W - 30, b.x));
      b.y = Math.max(50, Math.min(H - 15, b.y));
      if (!this.bots.has(b.id)) continue;
      for (const h of live) {
        const big = h.mega > 0 ? 1.6 : 1;
        const d = Math.hypot(h.x - b.x, h.y - b.y);
        if (d > HERO_R * big + BOT[b.kind].r * 0.85) continue;
        const key = h.p.id + ':' + h.dashN;
        if (h.dashT > 0 && b.dashHit !== key) {
          b.dashHit = key;
          b.kx += ((b.x - h.x) / (d || 1)) * 300;
          b.ky += ((b.y - h.y) / (d || 1)) * 300;
          this.hit(b, 2, h.p.id);
        } else if (h.shield > 0 && b.shieldHit <= 0) {
          b.shieldHit = 0.4;
          b.kx += ((b.x - h.x) / (d || 1)) * 400;
          b.ky += ((b.y - h.y) / (d || 1)) * 400;
          this.hit(b, 1, h.p.id);
        } else if (h.dashT <= 0) this.hurt(h, b.kind === 3 ? 2 : 1);
        if (!this.bots.has(b.id)) break;
      }
    }

    this.moveBolts(dt);
    for (const z of this.bolts)
      for (const h of live) {
        if (Math.hypot(h.x - z.x, (h.y - z.y) * 1.2) > HERO_R * (h.mega > 0 ? 1.6 : 1) + 6 || h.dashT > 0) continue;
        z.age = 99;
        this.hurt(h, 1);
      }

    // stars fly out, then get pulled to the closest hero
    for (const st of [...this.stars.values()]) {
      st.age += dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.vx *= Math.pow(0.02, dt);
      st.vy *= Math.pow(0.02, dt);
      st.x = Math.max(20, Math.min(W - 20, st.x));
      st.y = Math.max(40, Math.min(H - 10, st.y));
      if (st.age > 20) {
        this.stars.delete(st.id);
        continue;
      }
      if (st.age < 0.35) continue;
      for (const h of live) {
        const d = Math.hypot(h.x - st.x, h.y - st.y);
        if (d < 36) {
          h.score += 5;
          this.stars.delete(st.id);
          this.addFx({ k: 'star', x: Math.round(st.x), y: Math.round(st.y), o: h.p.id });
          break;
        }
        if (d < 140) {
          st.x += ((h.x - st.x) / d) * 380 * dt;
          st.y += ((h.y - st.y) / d) * 380 * dt;
        }
      }
    }

    if (heroes.length && heroes.every(h => h.lives <= 0)) this.end(false);
    else if (!this.queue.length && !this.bots.size) {
      if (this.wave >= this.o.plan.waves.length) this.end(true);
      else {
        this.wave++;
        this.phase = 0;
        this.bolts = [];
        this.tm = 3;
        sfx.wave();
      }
    }
  }

  private shoot(x: number, y: number, a: number) {
    this.bolts.push({ x, y, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210, age: 0 });
  }

  private moveBolts(dt: number) {
    for (const z of this.bolts) {
      z.x += z.vx * dt;
      z.y += z.vy * dt;
      z.age += dt;
    }
    this.bolts = this.bolts.filter(z => z.age < 4 && z.x > 0 && z.x < W && z.y > 0 && z.y < H);
  }

  private end(win: boolean) {
    this.phase = 2;
    this.tm = 0;
    if (win) for (const h of this.heroes.values()) h.score += 100;
    this.result = { win, wave: this.wave, scores: [...this.heroes.values()].map(h => [h.p.id, h.score]) };
    if (win) sfx.win();
    setTimeout(() => this.o.onEnd?.(this.result!), 2200);
  }

  // ---------------------------------------------------------------- every frame

  private frame(dt: number) {
    this.t += dt;
    for (const [k, v] of this.cool) this.cool.set(k, Math.max(0, v - dt));
    this.moveMe(dt);
    if (this.o.authority) this.step(dt);
    else this.guestLocal(dt);
    this.smooth(dt);
    this.tickFx(dt);
    this.draw();
    this.paintButtons();
  }

  private moveMe(dt: number) {
    const me = this.me;
    if (!me) return;
    me.punchT = Math.max(0, me.punchT - dt);
    me.dashT = Math.max(0, me.dashT - dt);
    if (!this.alive(me) || this.phase === 2) {
      me.moving = false;
      return;
    }
    const inp = this.input();
    let vx = inp.x * SPEED,
      vy = inp.y * SPEED;
    if (Math.hypot(inp.x, inp.y) > 0.2) {
      const d = Math.hypot(inp.x, inp.y);
      this.aim = { x: inp.x / d, y: inp.y / d };
    }
    if (me.dashT > 0) {
      vx = this.aim.x * DASH_SPEED;
      vy = this.aim.y * DASH_SPEED;
      if (Math.random() < 0.8) this.parts.push({ x: me.x + rand(-10, 10), y: me.y - rand(5, 40), vx: -vx * 0.1, vy: -vy * 0.1, age: 0, life: 0.35, color: '#fff', size: rand(3, 6) });
    }
    if (me.mega > 0) {
      vx *= 1.1;
      vy *= 1.1;
    }
    me.x = Math.max(HERO_R, Math.min(W - HERO_R, me.x + vx * dt));
    me.y = Math.max(40, Math.min(H - 10, me.y + vy * dt));
    me.moving = Math.hypot(vx, vy) > 10;
    if (Math.abs(vx) > 5) me.face = vx < 0 ? -1 : 1;
  }

  /** Guest: notice your own hero coming back or getting hurt. */
  private guestLocal(dt: number) {
    const me = this.me;
    if (!me) return;
    if (this.prevDown !== 0 && me.down === 0 && me.lives > 0) {
      me.x = W / 2;
      me.y = H / 2;
    }
    this.moveBolts(dt);
    this.prevDown = me.down;
    this.prevHp = me.hp;
    for (const h of this.heroes.values()) {
      h.punchT = Math.max(0, h.punchT - dt);
      if (h.p.id !== this.o.me.id && h.down > 0) h.down = Math.max(0, h.down - dt);
    }
  }

  private smooth(dt: number) {
    const k = this.o.authority ? 1 : Math.min(1, dt * 14);
    for (const h of this.heroes.values()) {
      const kk = h.p.id === this.o.me.id ? 1 : k;
      h.rx += (h.x - h.rx) * kk;
      h.ry += (h.y - h.ry) * kk;
      h.hurtT = Math.max(0, h.hurtT - dt);
      if (this.o.authority && h.p.id !== this.o.me.id) h.punchT = Math.max(0, h.punchT - dt);
    }
    for (const b of this.bots.values()) {
      if (Math.hypot(b.x - b.rx, b.y - b.ry) > 200) {
        b.rx = b.x;
        b.ry = b.y;
      }
      b.rx += (b.x - b.rx) * k;
      b.ry += (b.y - b.ry) * k;
      if (!this.o.authority) b.flash = Math.max(0, b.flash - dt);
    }
    for (const s of this.stars.values()) {
      s.rx += (s.x - s.rx) * k;
      s.ry += (s.y - s.ry) * k;
      s.age += this.o.authority ? 0 : dt;
    }
  }

  // ---------------------------------------------------------------- effects

  private word(x: number, y: number, text: string, color = '#ffd23f', size = 26, life = 0.8) {
    this.words.push({ x, y, text, color, age: 0, life, size });
  }

  private burst(x: number, y: number, n: number, colors: string[], speed = 220, size = 5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        v = rand(speed * 0.3, speed);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: rand(0.3, 0.7), color: colors[i % colors.length], size: rand(size * 0.6, size * 1.4) });
    }
  }

  private playFx(f: Fx) {
    const h = f.o !== undefined ? this.heroes.get(f.o) : undefined;
    const mine = f.o === this.o.me.id;
    const color = h?.p.color ?? '#fff';
    const near = Math.hypot(f.x - this.me.x, f.y - this.me.y) < 700;
    switch (f.k) {
      case 'punch': {
        if (h && !mine) h.punchT = 0.25;
        const big = h && h.mega > 0;
        this.rings.push({ x: f.x, y: f.y - 20, r0: 10, r1: big ? 130 : 80, age: 0, life: 0.25, color: '#fff', width: 5 });
        this.word(f.x + (h?.face ?? 1) * 30, f.y - 70, POW_WORDS[Math.floor(Math.random() * POW_WORDS.length)], '#ffd23f', big ? 36 : 26, 0.6);
        if (near) sfx.punch();
        break;
      }
      case 'laser':
        this.beams.push({ x: f.x + (h?.face ?? 1) * 4, y: f.y - 47 * (h?.mega ? 1.6 : 1), x2: f.x2!, y2: f.y2!, age: 0, life: 0.18, color: '#ff3b3b', bolt: false });
        if (near) sfx.zap();
        break;
      case 'dash':
        this.word(f.x, f.y - 70, 'ZOOM!', '#7ad7ff', 24, 0.5);
        if (near) sfx.dash();
        break;
      case 'shield':
        this.word(f.x, f.y - 80, 'SHIELD!', '#8ef0ff', 24, 0.7);
        if (mine) this.me.shield = 4;
        if (near) sfx.shield();
        break;
      case 'ice':
        this.rings.push({ x: f.x, y: f.y - 20, r0: 20, r1: 270, age: 0, life: 0.5, color: '#bff4ff', width: 10, fill: 'rgba(170,235,255,0.25)' });
        this.burst(f.x, f.y - 20, 30, ['#e6fbff', '#9fe6ff', '#fff'], 420, 5);
        this.word(f.x, f.y - 80, 'FREEZE!', '#9fe6ff', 30, 0.8);
        if (near) sfx.ice();
        break;
      case 'thunder':
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
          this.beams.push({ x: f.x, y: f.y - 30, x2: f.x + Math.cos(a) * rand(180, 330), y2: f.y + Math.sin(a) * rand(130, 260), age: 0, life: 0.4, color: '#fff27a', bolt: true });
        }
        this.rings.push({ x: f.x, y: f.y - 20, r0: 30, r1: 330, age: 0, life: 0.45, color: '#fff27a', width: 8, fill: 'rgba(255,240,120,0.18)' });
        this.word(f.x, f.y - 90, 'KRAKOOM!', '#fff27a', 38, 1);
        this.shake = Math.max(this.shake, near ? 0.45 : 0);
        if (near) sfx.thunder();
        break;
      case 'mega':
        this.word(f.x, f.y - 110, 'MEGA!', color, 40, 1);
        this.burst(f.x, f.y - 30, 24, [color, '#fff', '#ffd23f'], 300, 6);
        if (mine) this.me.mega = 7;
        if (near) sfx.mega();
        break;
      case 'boom':
        this.burst(f.x, f.y - 18, 16, ['#ffb03a', '#ff5a2a', '#ccc', '#888'], 260, 5);

        this.rings.push({ x: f.x, y: f.y - 18, r0: 8, r1: 46, age: 0, life: 0.22, color: '#ffb03a', width: 0, fill: 'rgba(255,190,60,0.7)' });
        if (near) sfx.boom();
        break;
      case 'bigboom':
        for (let i = 0; i < 6; i++) this.burst(f.x + rand(-60, 60), f.y - rand(20, 140), 18, ['#ffb03a', '#ff5a2a', '#b07aff', '#fff'], 420, 8);
        this.word(f.x, f.y - 170, 'KA-BOOOM!', '#ff7a3a', 48, 1.6);
        this.shake = 0.8;
        sfx.thunder();
        break;
      case 'warn':
        this.rings.push({ x: f.x, y: f.y, r0: 240, r1: 240, age: 0, life: 1.1, color: '#ff4040', width: 4, fill: 'rgba(255,60,60,0.12)' });
        this.word(f.x, f.y - 200, 'STOMP!', '#ff5050', 30, 1.1);
        break;
      case 'stomp':
        this.rings.push({ x: f.x, y: f.y, r0: 40, r1: 260, age: 0, life: 0.45, color: '#b07aff', width: 12 });
        this.shake = Math.max(this.shake, 0.5);
        if (near) sfx.stomp();
        break;
      case 'hurt':
        if (h) h.hurtT = 0.3;
        this.burst(f.x, f.y - 30, 8, ['#ff5050', '#fff'], 180, 4);
        if (mine) {
          sfx.hurt();
          this.shake = Math.max(this.shake, 0.25);
          navigator.vibrate?.(60);
        }
        break;
      case 'down':
        this.word(f.x, f.y - 70, 'OOF!', '#ff8080', 30, 1);
        this.burst(f.x, f.y - 30, 20, ['#fff', '#ddd', color], 240, 6);
        if (mine) sfx.down();
        break;
      case 'star':
        if (mine) {
          sfx.star();
          this.word(f.x, f.y - 30, '+5', '#ffd23f', 16, 0.5);
        }
        break;
      case 'hit':
        this.rings.push({ x: f.x, y: f.y, r0: 40, r1: 6, age: 0, life: 0.4, color: '#c8a6ff', width: 4 });
        break;
    }
  }

  private tickFx(dt: number) {
    const age = <T extends { age: number; life: number }>(arr: T[]) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].age += dt;
        if (arr[i].age >= arr[i].life) arr.splice(i, 1);
      }
    };
    age(this.words);
    age(this.rings);
    age(this.beams);
    for (const p of this.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.1, dt);
      p.vy *= Math.pow(0.1, dt);
    }
    age(this.parts);
    this.shake = Math.max(0, this.shake - dt);
  }

  // ---------------------------------------------------------------- drawing

  private draw() {
    const cv = this.o.canvas,
      c = this.c;
    const dpr = (this.dpr = Math.min(2, window.devicePixelRatio || 1));
    const cw = cv.clientWidth,
      ch = cv.clientHeight;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // camera follows you (or a friend, once you're out)
    const me = this.me;
    const follow = me && me.lives > 0 ? me : [...this.heroes.values()].find(h => h.lives > 0) ?? me;
    const z = Math.max(0.5, Math.min(1.5, Math.sqrt(cw * ch) / 600));
    this.cam.z = z;
    const vw = cw / z,
      vh = ch / z;
    const tx = follow ? follow.rx : W / 2,
      ty = follow ? follow.ry - 30 : H / 2;
    const clamp = (v: number, size: number, view: number) => (view >= size + 120 ? size / 2 : Math.max(view / 2 - 60, Math.min(size + 60 - view / 2, v)));
    this.cam.x += (clamp(tx, W, vw) - this.cam.x) * 0.2;
    this.cam.y += (clamp(ty, H, vh) - this.cam.y) * 0.2;
    if (Math.abs(this.cam.x - tx) > 600) this.cam.x = clamp(tx, W, vw);
    const sx = this.shake > 0 ? rand(-1, 1) * this.shake * 14 : 0,
      sy = this.shake > 0 ? rand(-1, 1) * this.shake * 14 : 0;

    c.fillStyle = '#1b1640';
    c.fillRect(0, 0, cw, ch);
    c.save();
    c.translate(cw / 2 + sx, ch / 2 + sy);
    c.scale(z, z);
    c.translate(-this.cam.x, -this.cam.y);
    this.drawArena(c);

    // everything sorted by feet so nearer things cover farther ones
    type D = { y: number; fn: () => void };
    const list: D[] = [];
    for (const s of this.stars.values()) list.push({ y: s.ry, fn: () => drawStar(c, s.rx, s.ry, this.t) });
    for (const b of this.bots.values())
      list.push({
        y: b.ry,
        fn: () => {
          drawBot(c, b.kind, b.rx, b.ry, this.t, b.face, b.flash > 0, b.frozen > 0, b.hp / b.max);
          if (b.kind !== 3 && b.hp < b.max) {
            const r = BOT[b.kind].r;
            c.fillStyle = 'rgba(0,0,0,0.5)';
            c.fillRect(b.rx - r, b.ry - r * 2 - 22, r * 2, 4);
            c.fillStyle = '#ff5a5a';
            c.fillRect(b.rx - r, b.ry - r * 2 - 22, r * 2 * (b.hp / b.max), 4);
          }
        },
      });
    for (const h of this.heroes.values()) list.push({ y: h.ry, fn: () => this.drawHeroS(c, h) });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.fn();
    for (const z of this.bolts) {
      const v = Math.hypot(z.vx, z.vy) || 1;
      glow(c, z.x, z.y - 18, 22, '#4fb8ff', 0.9);
      c.strokeStyle = '#eaf7ff';
      c.lineCap = 'round';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(z.x - (z.vx / v) * 9, z.y - 18 - (z.vy / v) * 9);
      c.lineTo(z.x + (z.vx / v) * 9, z.y - 18 + (z.vy / v) * 9);
      c.stroke();
    }

    // effects
    for (const r of this.rings) {
      const k = r.age / r.life;
      const rad = r.r0 + (r.r1 - r.r0) * (r.r0 > r.r1 ? k : 1 - Math.pow(1 - k, 2));
      c.globalAlpha = 1 - k * 0.8;
      c.beginPath();
      c.ellipse(r.x, r.y, rad, rad * 0.7, 0, 0, Math.PI * 2);
      if (r.fill) {
        c.fillStyle = r.fill;
        c.fill();
      }
      if (r.width) {
        c.strokeStyle = r.color;
        c.lineWidth = r.width * (1 - k * 0.5);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    for (const b of this.beams) {
      c.globalAlpha = 1 - b.age / b.life;
      c.strokeStyle = b.color;
      c.lineCap = 'round';
      if (b.bolt) {
        lightning(c, b.x, b.y, b.x2, b.y2, 4, this.t * 30 + b.x);
      } else {
        c.lineWidth = 7;
        c.globalAlpha *= 0.5;
        c.beginPath();
        c.moveTo(b.x, b.y);
        c.lineTo(b.x2, b.y2);
        c.stroke();
        c.globalAlpha = 1 - b.age / b.life;
        c.strokeStyle = '#fff';
        c.lineWidth = 2.5;
        c.stroke();
        drawBurst(c, b.x2, b.y2, 10, '#ffec6a');
      }
    }
    c.globalAlpha = 1;
    for (const p of this.parts) {
      c.globalAlpha = 1 - p.age / p.life;
      c.fillStyle = p.color;
      glow(c, p.x, p.y, p.size * 2.2, p.color, 1);
    }
    c.globalAlpha = 1;
    for (const w of this.words) drawWord(c, w.x, w.y, w.text, w.age / w.life, w.color, w.size);
    c.restore();
    finish(c, cw, ch, 'rgba(255,244,220,0.16)', 0.42);
    weather(c, cw, ch, this.t, this.o.plan.mood, this.cam.x * z, 0.6);

    this.drawHud(c, cw, ch);
  }

  private drawArena(c: CanvasRenderingContext2D) {
    // outside wall
    c.fillStyle = fillOf(c, 'concrete', 0, 0, 260, '#7f8088');
    c.beginPath();
    c.roundRect(-40, -10, W + 80, H + 50, 30);
    c.fill();
    // sprung gym floor: big rubber mats with worn seams
    c.fillStyle = fillOf(c, 'asphalt', 0, 0, 170, '#7d93b4');
    c.fillRect(0, 0, W, H);
    const T = 100;
    for (let y = 0; y < H; y += T)
      for (let x = 0; x < W; x += T) {
        c.fillStyle = ((x + y) / T) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,20,0.09)';
        c.fillRect(x, y, T, T);
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.fillRect(x, y, T, 1.4);
        c.fillRect(x, y, 1.4, T);
        c.fillStyle = 'rgba(255,255,255,0.1)';
        c.fillRect(x, y + 1.4, T, 1.2);
      }
    // pools of light from the lamps above, scuffs in between
    for (let y = 150; y < H; y += 300) for (let x = 180; x < W; x += 360) glow(c, x, y, 230, '#fff0cf', 0.2);
    for (let i = 0; i < 40; i++) puff(c, (i * 379) % W, (i * 241) % H, 40 + ((i * 17) % 40), '#0a0c18', 0.18);
    // lanes and training marks
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 6;
    c.strokeRect(60, 60, W - 120, H - 120);
    c.beginPath();
    c.moveTo(W / 2, 60);
    c.lineTo(W / 2, H - 60);
    c.stroke();
    // academy crest in the middle
    c.save();
    c.translate(W / 2, H / 2);
    c.fillStyle = 'rgba(255,210,63,0.22)';
    c.beginPath();
    c.ellipse(0, 0, 170, 120, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255,210,63,0.5)';
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.font = "900 92px Impact, 'Arial Black', system-ui, sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('SA', 0, 4);
    c.restore();
    // targets painted in the corners
    for (const [x, y] of [
      [220, 220],
      [W - 220, 220],
      [220, H - 220],
      [W - 220, H - 220],
    ]) {
      for (let i = 3; i > 0; i--) {
        c.fillStyle = i % 2 ? 'rgba(255,90,90,0.28)' : 'rgba(255,255,255,0.22)';
        c.beginPath();
        c.ellipse(x, y, i * 26, i * 18, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    // robot gates on the walls
    c.fillStyle = '#251d4d';
    for (const [x, y, w, h] of [
      [W / 2 - 60, -10, 120, 30],
      [W / 2 - 60, H - 5, 120, 30],
      [-30, H / 2 - 60, 40, 120],
      [W - 10, H / 2 - 60, 40, 120],
    ]) {
      c.fillRect(x, y, w, h);
    }
    // the wall's shade on the floor, then its painted edge
    const sh = c.createLinearGradient(0, 0, 0, 40);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sh;
    c.fillRect(0, 0, W, 40);
    c.strokeStyle = '#c99a2a';
    c.lineWidth = 4;
    c.setLineDash([24, 16]);
    c.strokeRect(0, 0, W, H);
    c.setLineDash([]);
  }

  private drawHeroS(c: CanvasRenderingContext2D, h: HeroS) {
    if (h.lives <= 0) return;
    const out = h.down !== 0;
    const size = h.mega > 0 ? 1.6 : 1;
    const blink = h.inv > 0 && this.o.authority ? Math.sin(this.t * 40) > 0 : false;
    if (h.shield > 0) {
      c.fillStyle = 'rgba(120,230,255,0.22)';
      c.strokeStyle = `rgba(160,240,255,${0.6 + Math.sin(this.t * 10) * 0.3})`;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(h.rx, h.ry - 30 * size, 44 * size, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    if (h.mega > 0) {
      c.fillStyle = 'rgba(255,220,80,0.18)';
      c.beginPath();
      c.ellipse(h.rx, h.ry, 46, 16, 0, 0, Math.PI * 2);
      c.fill();
    }
    drawHero(c, h.rx, h.ry, size, this.t + h.p.id, {
      color: h.p.color,
      emblem: h.p.emblem,
      face: h.face,
      moving: h.moving && !out,
      punch: h.punchT > 0 ? 1 - h.punchT / 0.25 : 0,
      flash: h.hurtT > 0 || blink,
      dash: h.dashT > 0,
      ghost: out,
    });
    const top = h.ry - 68 * size;
    c.font = 'bold 13px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    const mine = h.p.id === this.o.me.id;
    if (!mine || this.heroes.size > 1) {
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      write(c, h.p.name, h.rx, top, undefined, 'stroke');
      c.fillStyle = mine ? '#ffd23f' : '#fff';
      write(c, h.p.name, h.rx, top);
    }
    if (out && h.down > 0) {
      c.fillStyle = '#fff';
      c.font = 'bold 16px system-ui, sans-serif';
      write(c, `back in ${Math.ceil(h.down)}…`, h.rx, top - 16);
    }
  }

  private drawHud(c: CanvasRenderingContext2D, cw: number, ch: number) {
    const me = this.me;
    const safeTop = 10;
    c.textBaseline = 'middle';
    // hearts and lives
    if (me) {
      c.font = '20px system-ui, sans-serif';
      c.textAlign = 'left';
      for (let i = 0; i < MAX_HP; i++) {
        c.globalAlpha = i < me.hp && me.down === 0 ? 1 : 0.25;
        write(c, '❤️', 56 + i * 24, safeTop + 22);
      }
      c.globalAlpha = 1;
      c.font = 'bold 14px system-ui, sans-serif';
      c.fillStyle = '#fff';
      write(c, `🦸 × ${Math.max(0, me.lives)}`, 58, safeTop + 48);
      c.font = 'bold 18px system-ui, sans-serif';
      c.fillStyle = '#ffd23f';
      write(c, `⭐ ${me.score}`, 130, safeTop + 48);
    }
    // wave
    c.textAlign = 'right';
    c.font = 'bold 16px system-ui, sans-serif';
    c.fillStyle = '#fff';
    const left = this.bots.size + this.queue.length;
    write(c, `Wave ${this.wave}/${this.o.plan.waves.length}`, cw - 60, safeTop + 22);
    if (this.phase === 1 && this.o.authority) {
      c.font = '13px system-ui, sans-serif';
      c.fillStyle = 'rgba(255,255,255,0.75)';
      write(c, `🤖 ${left} left`, cw - 60, safeTop + 44);
    }
    // scoreboard for friends
    if (this.heroes.size > 1) {
      const rows = [...this.heroes.values()].sort((a, b) => b.score - a.score);
      c.font = 'bold 12px system-ui, sans-serif';
      rows.forEach((h, i) => {
        const y = safeTop + 104 + i * 17;
        c.fillStyle = h.p.color;
        c.beginPath();
        c.arc(cw - 14, y, 5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = h.lives > 0 ? '#fff' : 'rgba(255,255,255,0.4)';
        c.textAlign = 'right';
        write(c, `${h.p.name.slice(0, 10)} ${h.score}`, cw - 24, y);
      });
    }
    // boss health
    const mechs = [...this.bots.values()].filter(b => b.kind === 3);
    if (mechs.length) {
      const boss = { hp: mechs.reduce((s, b) => s + b.hp, 0), max: mechs.reduce((s, b) => s + b.max, 0) };
      const bw = Math.min(320, cw - 140),
        bx = (cw - bw) / 2,
        by = safeTop + 72;
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.beginPath();
      c.roundRect(bx - 4, by - 4, bw + 8, 22, 8);
      c.fill();
      c.fillStyle = '#b07aff';
      c.beginPath();
      c.roundRect(bx, by, bw * Math.max(0, boss.hp / boss.max), 14, 6);
      c.fill();
      c.fillStyle = '#fff';
      c.font = 'bold 12px system-ui, sans-serif';
      c.textAlign = 'center';
      write(c, mechs.length > 1 ? `Doctor Gloom's ${mechs.length} mechs` : "Doctor Gloom's Mega Mech", cw / 2, by + 7);
    }
    // joystick
    if (this.joy) {
      c.globalAlpha = 0.35;
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(this.joy.ox, this.joy.oy, 55, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.7;
      const dx = this.joy.x - this.joy.ox,
        dy = this.joy.y - this.joy.oy,
        d = Math.hypot(dx, dy),
        k = d > 55 ? 55 / d : 1;
      c.beginPath();
      c.arc(this.joy.ox + dx * k, this.joy.oy + dy * k, 26, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }
    // banners
    c.textAlign = 'center';
    if (this.phase === 0) {
      const boss = this.o.plan.waves[this.wave - 1]?.some(([k]) => k === 3);
      drawWord(c, cw / 2, ch * 0.32, boss ? 'BOSS WAVE!' : `WAVE ${this.wave}`, 0.35, boss ? '#ff6a6a' : '#ffd23f', Math.min(64, cw / 7));
      c.font = 'bold 18px system-ui, sans-serif';
      c.fillStyle = '#fff';
      c.lineWidth = 4;
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      const sub = this.o.plan.says[this.wave - 1] ?? '';
      write(c, sub, cw / 2, ch * 0.32 + 52, undefined, 'stroke');
      write(c, sub, cw / 2, ch * 0.32 + 52);
      const n = Math.ceil(this.tm);
      if (n > 0 && n <= 3) {
        c.font = '900 40px system-ui, sans-serif';
        write(c, String(n), cw / 2, ch * 0.32 + 100, undefined, 'stroke');
        write(c, String(n), cw / 2, ch * 0.32 + 100);
      }
    } else if (this.phase === 2) {
      const win = this.result?.win ?? this.wave >= this.o.plan.waves.length;
      drawWord(c, cw / 2, ch * 0.35, win ? 'MISSION COMPLETE!' : 'MISSION OVER', 0.35, win ? '#7aff8a' : '#ff8080', Math.min(52, cw / 10));
    } else if (me && me.lives <= 0) {
      c.font = 'bold 18px system-ui, sans-serif';
      c.fillStyle = '#fff';
      c.fillText('You are out of lives. Cheer on your team!', cw / 2, ch * 0.25);
    }
  }

  private paintButtons() {
    const alive = this.me && this.alive(this.me) && this.phase !== 2;
    for (const [id, b] of this.btns) {
      const def = ACTIVE.find(p => p.id === id)!;
      const left = this.cool.get(id) ?? 0;
      const frac = def.cool > 0 && id !== 'punch' ? left / def.cool : 0;
      b.style.setProperty('--cd', String(frac));
      const off = !alive || frac > 0;
      if (b.classList.contains('off') !== off) b.classList.toggle('off', off);
    }
  }
}

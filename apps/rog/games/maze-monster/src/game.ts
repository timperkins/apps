import { write } from '../../../shared/icons';
import {
  E,
  KEYS,
  N,
  PLAYER_SPEED,
  RELEASE,
  S,
  LAB,
  Wd,
  buildMaze,
  monsterSpeed,
  rng,
  type Maze,
} from './maze';
import { advance, monsterChoice, moverCell, moverPos, newMover, reverse, runnerChoice, type Mover } from './move';
import { sfx } from './audio';
import { weather } from '../../../shared/levels';
import { blend, eyeball, fillOf, fire, glow, key, outline, person, puff, shadow, skinOf, solid, spirit, tube } from '../../../shared/real';

// One round: your runner, everyone else's runners (as their devices report them), the maze and the monsters.
// Solo and on the host's device the monsters are run here; everyone else sees them as the host sends them.

const COUNTDOWN = 3;
const CATCH = 0.55; // cells
const BOOST = 1.5;
const BOOST_TIME = 4;

export interface Runner {
  id: number;
  name: string;
  color: string;
}

/** 0 running, 1 caught, 2 escaped, 3 left. */
export type Status = 0 | 1 | 2 | 3;

export interface Outcome {
  escaped: boolean;
  /** Seconds from GO to the exit, or to being caught. */
  time: number;
  keys: number;
}

/** x, y (in cells), status, keys, facing. */
export type Snap = [number, number, Status, number, number];
/** x, y, hunting (1) or wandering (0). */
export type MonsterSnap = [number, number, number];

interface Other extends Runner {
  x: number;
  y: number;
  tx: number;
  ty: number;
  status: Status;
  keys: number;
  face: number;
  seen: boolean;
}

interface Monster {
  v: Mover;
  hunting: boolean;
  x: number;
  y: number;
  /** For monsters drawn from the host's reports: where they're heading. */
  tx: number;
  ty: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
}

// ---- input ----

const keysDown = new Set<string>();
let want = 0;
const KEY_DIR: Record<string, number> = {
  ArrowUp: N,
  KeyW: N,
  ArrowRight: E,
  KeyD: E,
  ArrowDown: S,
  KeyS: S,
  ArrowLeft: Wd,
  KeyA: Wd,
};
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  const d = KEY_DIR[e.code];
  if (d) {
    want = d;
    e.preventDefault();
  }
  keysDown.add(e.code);
});
addEventListener('keyup', e => keysDown.delete(e.code));
addEventListener('blur', () => keysDown.clear());

/** Hooks up the on-screen arrows, and swipes anywhere on `area`. Your runner keeps going the last way you chose. */
export function bindTouch(pad: Record<'up' | 'right' | 'down' | 'left', HTMLElement>, area: HTMLElement) {
  const map = { up: N, right: E, down: S, left: Wd } as const;
  for (const [k, el] of Object.entries(pad) as [keyof typeof map, HTMLElement][]) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      want = map[k];
      el.classList.add('down');
    });
    const off = () => el.classList.remove('down');
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  let sx = 0,
    sy = 0,
    on = false;
  area.addEventListener('pointerdown', e => {
    on = true;
    sx = e.clientX;
    sy = e.clientY;
  });
  area.addEventListener('pointermove', e => {
    if (!on) return;
    const dx = e.clientX - sx,
      dy = e.clientY - sy;
    if (Math.hypot(dx, dy) < 24) return;
    want = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? E : Wd) : dy > 0 ? S : N;
    sx = e.clientX;
    sy = e.clientY;
  });
  const end = () => (on = false);
  area.addEventListener('pointerup', end);
  area.addEventListener('pointercancel', end);
}

// ---- the round ----

export interface RoundOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Runner;
  others: Runner[];
  /** True solo and on the host: this device runs the monsters. */
  runsMonsters: boolean;
  onOutcome: (o: Outcome) => void;
}

export class Round {
  readonly maze: Maze;
  t = -COUNTDOWN;
  status: Status = 0;
  keys = 0;
  private me: Runner;
  private v: Mover;
  private got = new Set<number>();
  private boostUntil = -99;
  private face = E;
  private others = new Map<number, Other>();
  private monsters: Monster[] = [];
  private runsMonsters: boolean;
  private monsterRand: () => number;
  private sparks: Spark[] = [];
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mazeImg: HTMLCanvasElement | null = null;
  private fog = document.createElement('canvas');
  private cell = 40;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private lastBeep = 4;
  private onOutcome: (o: Outcome) => void;
  private endT = 0;
  private wokeAt = -99;
  private holeAt = -99;
  private camX = 0;
  private camY = 0;
  private danger = 0;
  private lastBeat = 0;
  private wasHunted = false;
  private shake = 0;

  constructor(o: RoundOpts) {
    this.maze = buildMaze(o.seed);
    this.me = o.me;
    this.v = newMover(this.maze.start);
    this.runsMonsters = o.runsMonsters;
    this.monsterRand = rng(o.seed ^ 0x5eed);
    this.onOutcome = o.onOutcome;
    this.canvas = o.canvas;
    this.ctx = o.canvas.getContext('2d')!;
    const [sx, sy] = moverPos(this.maze, this.v);
    for (const r of o.others) this.others.set(r.id, { ...r, x: sx, y: sy, tx: sx, ty: sy, status: 0, keys: 0, face: E, seen: false });
    this.addMonster(this.maze.lair);
    [this.camX, this.camY] = [sx, sy];
    want = 0;
  }

  private addMonster(cell: number) {
    const v = newMover(cell);
    const [x, y] = moverPos(this.maze, v);
    this.monsters.push({ v, hunting: false, x, y, tx: x, ty: y });
  }

  start() {
    this.resize();
    addEventListener('resize', this.resize);
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
  }

  private resize = () => {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    const w = innerWidth,
      h = innerHeight;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.fog.width = this.canvas.width;
    this.fog.height = this.canvas.height;
    // about 7.5 cells across the short side of the screen
    this.cell = Math.max(34, Math.min(w, h) / 7.5) * this.dpr;
    this.mazeImg = null;
  };

  // ---- talking to other devices ----

  snapshot(): Snap {
    const [x, y] = moverPos(this.maze, this.v);
    return [round2(x), round2(y), this.status, this.keys, this.face];
  }

  setOther(id: number, x: number, y: number, status: Status, keys: number, face: number) {
    const o = this.others.get(id);
    if (!o) return;
    o.tx = x;
    o.ty = y;
    if (!o.seen || Math.hypot(x - o.x, y - o.y) > 3) {
      o.x = x;
      o.y = y;
    }
    o.seen = true;
    if (status !== o.status && status === 1) this.burst(x, y, o.color, 18);
    o.status = status;
    o.keys = keys;
    o.face = face;
  }

  dropOther(id: number) {
    this.others.delete(id);
  }

  monsterSnap(): MonsterSnap[] {
    return this.monsters.map(m => [round2(m.x), round2(m.y), m.hunting ? 1 : 0]);
  }

  setMonsters(list: MonsterSnap[]) {
    while (this.monsters.length < list.length) {
      const [x, y] = list[this.monsters.length];
      this.monsters.push({ v: newMover(0), hunting: false, x, y, tx: x, ty: y });
    }
    list.forEach(([x, y, h], i) => {
      const m = this.monsters[i];
      m.tx = x;
      m.ty = y;
      if (Math.hypot(x - m.x, y - m.y) > 3) {
        m.x = x;
        m.y = y;
      }
      m.hunting = h === 1;
    });
  }

  /** Your place: escaped people first (by who got out first), then by keys. */
  place() {
    const mine = this.score(this.status, this.keys);
    let p = 1;
    for (const o of this.others.values()) if (o.seen && this.score(o.status, o.keys) > mine) p++;
    return p;
  }
  private score(status: Status, keys: number) {
    return (status === 2 ? 10 : 0) + keys + (status === 0 ? 0.5 : 0);
  }

  // ---- the game ----

  private update(dt: number) {
    const before = this.t;
    this.t += dt;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n < this.lastBeep) {
        this.lastBeep = n;
        sfx.beep();
      }
    } else if (before < 0) sfx.beep(true);

    // you
    if (this.status === 0 && this.t >= 0) {
      if (want && this.v.dir && want === oppositeOf(this.v.dir)) reverse(this.v);
      const speed = PLAYER_SPEED * (this.t < this.boostUntil ? BOOST : 1);
      advance(this.maze, this.v, speed * dt, runnerChoice(this.maze, want), c => this.reach(c));
      if (this.v.dir) this.face = this.v.dir;
    }

    // monsters
    if (this.runsMonsters) this.runMonsters(dt);
    else
      for (const m of this.monsters) {
        const k = 1 - Math.exp(-dt * 14);
        m.x += (m.tx - m.x) * k;
        m.y += (m.ty - m.y) * k;
      }

    // others glide toward where they said they were
    for (const o of this.others.values()) {
      const k = 1 - Math.exp(-dt * 14);
      o.x += (o.tx - o.x) * k;
      o.y += (o.ty - o.y) * k;
    }

    // caught?
    const [px, py] = moverPos(this.maze, this.v);
    let near = 99,
      hunted = false;
    for (const m of this.monsters) {
      // a guest checks against the host's latest word as well as the smoothed spot
      const d = Math.min(Math.hypot(m.x - px, m.y - py), Math.hypot(m.tx - px, m.ty - py));
      near = Math.min(near, d);
      if (d < 5 && m.hunting) hunted = true;
    }
    if (this.status === 0 && this.t >= RELEASE && near < CATCH) this.end(1);
    this.danger = this.status === 0 ? Math.max(0, Math.min(1, (5 - near) / 4)) : 0;
    if (this.status === 0 && hunted && !this.wasHunted) sfx.roar();
    this.wasHunted = hunted;
    if (this.danger > 0 && this.t - this.lastBeat > 0.9 - this.danger * 0.55) {
      this.lastBeat = this.t;
      sfx.beat(this.danger);
    }

    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.92;
      s.vy *= 0.92;
      s.life -= dt;
    }
    this.sparks = this.sparks.filter(s => s.life > 0);
    this.shake = Math.max(0, this.shake - dt * 3);

    // the camera follows you, or the leader once you're out
    let fx = px,
      fy = py;
    if (this.status !== 0) {
      const lead = [...this.others.values()].find(o => o.status === 0 && o.seen);
      if (lead) [fx, fy] = [lead.x, lead.y];
    }
    const k = 1 - Math.exp(-dt * 8);
    this.camX += (fx - this.camX) * k;
    this.camY += (fy - this.camY) * k;
  }

  private runMonsters(dt: number) {
    // the next ones come from the corner opposite, then from the first lair, then the exit
    const n = this.monsters.length;
    if (n <= LAB.wakes.length && this.t >= LAB.wakes[n - 1]) {
      this.addMonster([this.maze.lair2, this.maze.lair, this.maze.exit][(n - 1) % 3]);
      this.wokeAt = this.t;
      sfx.roar();
    }
    if (this.t < RELEASE) return;
    const targets: number[] = [];
    if (this.status === 0) targets.push(moverCell(this.v));
    for (const o of this.others.values())
      if (o.status === 0 && o.seen) targets.push(Math.floor(o.ty) * this.maze.w + Math.floor(o.tx));
    const speed = monsterSpeed(this.t);
    for (const m of this.monsters) {
      let hunting = m.hunting;
      advance(this.maze, m.v, speed * dt, (cell, dir) => {
        const c = monsterChoice(this.maze, cell, dir, targets, LAB.smell, this.monsterRand);
        hunting = c.hunting;
        return c.dir;
      });
      m.hunting = hunting;
      [m.x, m.y] = moverPos(this.maze, m.v);
      m.tx = m.x;
      m.ty = m.y;
    }
  }

  private reach(cell: number) {
    const [x, y] = [(cell % this.maze.w) + 0.5, Math.floor(cell / this.maze.w) + 0.5];
    if (this.maze.keys.includes(cell) && !this.got.has(cell)) {
      this.got.add(cell);
      this.keys++;
      sfx.key(this.keys === KEYS);
      this.burst(x, y, '#ffd23f', 16);
    } else if (this.maze.boots.includes(cell) && !this.got.has(cell)) {
      this.got.add(cell);
      this.boostUntil = this.t + BOOST_TIME;
      sfx.boots();
      this.burst(x, y, '#3ec1ff', 14);
    } else if (this.maze.holes.includes(cell) && this.t - this.holeAt > 1.2) {
      // down one hole and up out of the other
      const i = this.maze.holes.indexOf(cell),
        to = this.maze.holes[i ^ 1];
      this.holeAt = this.t;
      this.v.from = this.v.to = to;
      this.v.t = 0;
      sfx.boots();
      this.burst(x, y, '#b98cff', 18);
      this.burst((to % this.maze.w) + 0.5, Math.floor(to / this.maze.w) + 0.5, '#b98cff', 18);
    } else if (cell === this.maze.exit && this.keys >= KEYS) this.end(2);
  }

  private end(status: Status) {
    if (this.status !== 0) return;
    this.status = status;
    this.endT = Math.max(0, this.t);
    const [x, y] = moverPos(this.maze, this.v);
    if (status === 1) {
      sfx.caught();
      this.shake = 1;
      this.burst(x, y, this.me.color, 26);
    } else {
      sfx.win();
      this.burst(x, y, '#7ae15a', 30);
    }
    this.onOutcome({ escaped: status === 2, time: this.endT, keys: this.keys });
  }

  private burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 1.5 + Math.random() * 4;
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.5, max: 1.1, color });
    }
  }

  /** Whether the hint arrow should point at the exit (true) or the nearest key. */
  get hasAllKeys() {
    return this.keys >= KEYS;
  }

  // ---- drawing ----

  private buildMazeImage() {
    const { w, h, open } = this.maze;
    const S_ = this.cell;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * S_ + S_);
    c.height = Math.ceil(h * S_ + S_);
    const g = c.getContext('2d')!;
    const pad = S_ / 2;
    g.translate(pad, pad);
    // worn flagstones, stained and mossy
    g.fillStyle = fillOf(g, 'stone', 0, 0, S_ * 2.6, LAB.stone ? blend('#7d7884', LAB.stone, 0.7) : '#7d7884');
    g.fillRect(0, 0, w * S_, h * S_);
    for (let i = 0; i < w * h * 0.8; i++) {
      const a = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1,
        b = Math.abs(Math.sin(i * 78.233) * 12543.7) % 1;
      puff(g, a * w * S_, b * h * S_, S_ * (0.4 + (i % 4) * 0.2), i % 3 ? '#0c0812' : '#33421f', 0.45);
    }
    // walls: thick hedges of stone
    const wallW = S_ * 0.22;
    g.lineCap = 'round';
    const wallPath = new Path2D();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = open[y * w + x];
        if (!(o & N)) {
          wallPath.moveTo(x * S_, y * S_);
          wallPath.lineTo((x + 1) * S_, y * S_);
        }
        if (!(o & Wd)) {
          wallPath.moveTo(x * S_, y * S_);
          wallPath.lineTo(x * S_, (y + 1) * S_);
        }
        if (y === h - 1 && !(o & S)) {
          wallPath.moveTo(x * S_, (y + 1) * S_);
          wallPath.lineTo((x + 1) * S_, (y + 1) * S_);
        }
        if (x === w - 1 && !(o & E)) {
          wallPath.moveTo((x + 1) * S_, y * S_);
          wallPath.lineTo((x + 1) * S_, (y + 1) * S_);
        }
      }
    // stone walls: a long soft shadow, a dark foot, the block face, and a lit top edge
    g.save();
    for (let i = 5; i > 0; i--) {
      g.save();
      g.translate(wallW * 0.13 * i, wallW * 0.2 * i);
      g.strokeStyle = 'rgba(0,0,0,0.2)';
      g.lineWidth = wallW * (1 + i * 0.08);
      g.stroke(wallPath);
      g.restore();
    }
    g.strokeStyle = '#08060c';
    g.lineWidth = wallW * 1.25;
    g.stroke(wallPath);
    g.strokeStyle = fillOf(g, 'brick', 0, 0, S_ * 1.1, '#8a7f8e');
    g.lineWidth = wallW * 1.12;
    g.stroke(wallPath);
    g.translate(-wallW * 0.06, -wallW * 0.13);
    g.strokeStyle = fillOf(g, 'concrete', 0, 0, S_ * 1.8, LAB.stone ? blend('#a39aa8', LAB.stone, 0.6) : '#a39aa8');
    g.lineWidth = wallW * 0.78;
    g.stroke(wallPath);
    g.translate(-wallW * 0.1, -wallW * 0.24);
    g.strokeStyle = 'rgba(255,240,220,0.2)';
    g.lineWidth = wallW * 0.14;
    g.stroke(wallPath);
    g.restore();
    // the start
    const sx = (this.maze.start % w) * S_,
      sy = Math.floor(this.maze.start / w) * S_;
    g.fillStyle = 'rgba(122, 225, 90, 0.18)';
    g.fillRect(sx + S_ * 0.2, sy + S_ * 0.2, S_ * 0.6, S_ * 0.6);
    this.mazeImg = c;
  }

  private draw() {
    if (!this.mazeImg) this.buildMazeImage();
    const g = this.ctx,
      W = this.canvas.width,
      H = this.canvas.height,
      C = this.cell;
    const sh = this.shake * 10 * this.dpr;
    const ox = W / 2 - this.camX * C + (Math.random() - 0.5) * sh,
      oy = H / 2 - this.camY * C + (Math.random() - 0.5) * sh;
    const sx = (x: number) => ox + x * C,
      sy = (y: number) => oy + y * C;

    g.fillStyle = '#0d0916';
    g.fillRect(0, 0, W, H);
    g.drawImage(this.mazeImg!, ox - C / 2, oy - C / 2);

    const time = performance.now() / 1000;
    const font = (px: number) => `${Math.round(px)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    // exit door
    const ex = (this.maze.exit % this.maze.w) + 0.5,
      ey = Math.floor(this.maze.exit / this.maze.w) + 0.5;
    const dw = C * 0.52,
      dh = C * 0.68,
      dx0 = sx(ex) - dw / 2,
      dy0 = sy(ey) - dh * 0.55;
    if (this.hasAllKeys) glow(g, sx(ex), sy(ey), C * (0.85 + 0.1 * Math.sin(time * 5)), '#ffd890', 0.9);
    shadow(g, sx(ex) + C * 0.05, dy0 + dh, C * 0.42, C * 0.1, 0.8);
    const arch = (o: number) => new Path2D(`M${dx0 - o} ${dy0 + dh} V${dy0 + dw * 0.4} Q${dx0 - o} ${dy0 - o} ${sx(ex)} ${dy0 - o} Q${dx0 + dw + o} ${dy0 - o} ${dx0 + dw + o} ${dy0 + dw * 0.4} V${dy0 + dh} Z`);
    solid(g, arch(C * 0.07), fillOf(g, 'stone', sx(ex), sy(ey), C * 0.8), C * 0.06);
    solid(g, arch(0), this.hasAllKeys ? '#ffe9b0' : fillOf(g, 'wood', sx(ex), sy(ey), C * 0.7, '#6e4526'), C * 0.07);
    if (!this.hasAllKeys) {
      g.fillStyle = 'rgba(0,0,0,0.5)';
      for (const q of [0.25, 0.5, 0.75]) g.fillRect(dx0 + dw * q, dy0 + dh * 0.12, Math.max(1, C * 0.012), dh * 0.88);
      g.fillStyle = '#2f2d30';
      for (const q of [0.3, 0.78]) g.fillRect(dx0, dy0 + dh * q, dw, C * 0.045);
      const lk = new Path2D();
      lk.roundRect(sx(ex) - C * 0.08, sy(ey) + C * 0.02, C * 0.16, C * 0.14, C * 0.02);
      g.strokeStyle = '#a9a9b0';
      g.lineWidth = C * 0.03;
      g.beginPath();
      g.arc(sx(ex), sy(ey) + C * 0.03, C * 0.055, Math.PI, 0);
      g.stroke();
      solid(g, lk, '#b0883a', C * 0.03, 0.35);
    }

    // magic holes: a slow violet whirl
    for (const q of this.maze.holes) {
      const hx = sx((q % this.maze.w) + 0.5),
        hy = sy(Math.floor(q / this.maze.w) + 0.5);
      glow(g, hx, hy, C * 0.62, '#a06bff', 0.6);
      g.fillStyle = '#12061f';
      g.beginPath();
      g.ellipse(hx, hy, C * 0.32, C * 0.27, 0, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 4; i++) {
        g.strokeStyle = ['#d8c0ff', '#8a5cff', '#b98cff', '#5b2fc4'][i];
        g.lineWidth = C * 0.03;
        g.beginPath();
        g.ellipse(hx, hy, C * (0.31 - i * 0.07), C * (0.26 - i * 0.06), 0, time * (2 + i) + i, time * (2 + i) + i + 3.6);
        g.stroke();
      }
    }

    // keys and boots
    const bob = Math.sin(time * 4) * C * 0.06;
    g.font = font(C * 0.5);
    for (const k of this.maze.keys)
      if (!this.got.has(k)) {
        const kx = sx((k % this.maze.w) + 0.5),
          ky = sy(Math.floor(k / this.maze.w) + 0.5);
        shadow(g, kx, ky + C * 0.2, C * 0.18, C * 0.05, 0.7);
        glow(g, kx, ky + bob, C * 0.42, '#ffc44a', 0.45);
        key(g, kx, ky + bob, C * 0.26);
      }
    for (const b of this.maze.boots)
      if (!this.got.has(b)) {
        // a pair of light running boots
        const bx = sx((b % this.maze.w) + 0.5),
          by = sy(Math.floor(b / this.maze.w) + 0.5) + bob;
        glow(g, bx, by, C * 0.42, '#5ab8ff', 0.5);
        for (const o of [0.07, -0.07]) {
          const q = bx + o * C,
            v = by + o * C * 0.5;
          solid(g, outline([[q - C * 0.1, v - C * 0.16], [q + C * 0.02, v - C * 0.16], [q + C * 0.04, v], [q + C * 0.17, v + C * 0.05], [q + C * 0.17, v + C * 0.12], [q - C * 0.1, v + C * 0.12]]), fillOf(g, 'leather', q, v, C * 0.3, '#3f78a8'), C * 0.04, 0.3);
          g.fillStyle = '#e9e4d8';
          g.fillRect(q - C * 0.1, v + C * 0.1, C * 0.26, C * 0.03);
        }
      }

    // other runners
    for (const o of this.others.values()) {
      if (!o.seen || o.status === 2 || o.status === 3) continue;
      if (o.status === 1) {
        g.globalAlpha = 0.6;
        spirit(g, sx(o.x), sy(o.y) + C * 0.2 - ((time * 0.4) % 1) * C * 0.3, C * 0.55, time);
        g.globalAlpha = 1;
        continue;
      }
      drawRunner(g, sx(o.x), sy(o.y), C, o.color, o.face, false);
    }

    // you
    const [px, py] = moverPos(this.maze, this.v);
    if (this.status === 0) drawRunner(g, sx(px), sy(py), C, this.me.color, this.face, this.t < this.boostUntil);

    // monsters
    for (const m of this.monsters) drawMonster(g, sx(m.x), sy(m.y), C, m.hunting, time, this.t < RELEASE);

    // sparks
    for (const s of this.sparks) {
      g.globalAlpha = Math.max(0, s.life / s.max);
      glow(g, sx(s.x), sy(s.y), C * 0.16, s.color, 1);
    }
    g.globalAlpha = 1;

    // the dark, with a circle of light around whoever the camera follows
    const lx = this.status === 0 ? sx(px) : W / 2,
      ly = this.status === 0 ? sy(py) : H / 2;
    const f = this.fog.getContext('2d')!;
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, W, H);
    f.fillStyle = 'rgba(5, 2, 10, 0.94)';
    f.fillRect(0, 0, W, H);
    f.globalCompositeOperation = 'destination-out';
    const R = LAB.light * C * (1 + Math.sin(time * 3) * 0.015);
    const grad = f.createRadialGradient(lx, ly, R * 0.35, lx, ly, R);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = grad;
    f.beginPath();
    f.arc(lx, ly, R, 0, Math.PI * 2);
    f.fill();
    glow(g, lx, ly, R, '#ff9a40', 0.3);
    g.drawImage(this.fog, 0, 0);

    // things you can sense in the dark: friends, and monster eyes
    for (const o of this.others.values()) {
      if (!o.seen || o.status !== 0) continue;
      g.globalAlpha = 0.55;
      g.fillStyle = o.color;
      g.beginPath();
      g.arc(sx(o.x), sy(o.y), C * 0.16, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.8;
      g.fillStyle = '#fff';
      g.font = `700 ${Math.round(C * 0.24)}px system-ui, sans-serif`;
      write(g, o.name, sx(o.x), sy(o.y) - C * 0.45);
      g.globalAlpha = 1;
    }
    for (const m of this.monsters) {
      const blink = Math.sin(time * 1.7 + m.x) > 0.96;
      if (blink) continue;
      g.fillStyle = m.hunting ? '#ff3030' : '#ffd23f';
      g.shadowColor = g.fillStyle;
      g.shadowBlur = 12 * this.dpr;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.ellipse(sx(m.x) + side * C * 0.074, sy(m.y) - C * 0.459, C * 0.035, C * 0.026, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.shadowBlur = 0;
    }

    // hint arrow at the edge of your light: to the nearest key, or the exit once you have them all
    if (this.status === 0 && this.t >= 0) {
      let tx = ex,
        ty = ey;
      if (!this.hasAllKeys) {
        let best = Infinity;
        for (const k of this.maze.keys) {
          if (this.got.has(k)) continue;
          const kx = (k % this.maze.w) + 0.5,
            ky = Math.floor(k / this.maze.w) + 0.5,
            d = Math.hypot(kx - px, ky - py);
          if (d < best) [best, tx, ty] = [d, kx, ky];
        }
      }
      const d = Math.hypot(tx - px, ty - py);
      if (d > LAB.light * 0.8) {
        const a = Math.atan2(ty - py, tx - px);
        const r = R * 0.82;
        g.save();
        g.translate(lx + Math.cos(a) * r, ly + Math.sin(a) * r);
        g.rotate(a);
        g.globalAlpha = 0.55 + 0.25 * Math.sin(time * 4);
        g.fillStyle = this.hasAllKeys ? '#7ae15a' : '#ffd23f';
        g.beginPath();
        g.moveTo(C * 0.24, 0);
        g.lineTo(-C * 0.12, -C * 0.16);
        g.lineTo(-C * 0.04, 0);
        g.lineTo(-C * 0.12, C * 0.16);
        g.closePath();
        g.fill();
        g.restore();
        g.globalAlpha = 1;
      }
    }

    // the monster is close: the edges of the screen throb red
    if (this.danger > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(time * (6 + this.danger * 8));
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(200,0,0,0)');
      v.addColorStop(1, `rgba(200,0,0,${(0.25 + 0.35 * pulse) * this.danger})`);
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
    }

    // countdown
    if (this.t < 0.6) {
      const txt = this.t < 0 ? String(Math.ceil(-this.t)) : 'RUN!';
      g.font = `900 ${Math.round(Math.min(W, H) * 0.22)}px system-ui, sans-serif`;
      g.fillStyle = '#ffd23f';
      g.strokeStyle = '#1a0f2a';
      g.lineWidth = 8 * this.dpr;
      write(g, txt, W / 2, H * 0.38, undefined, 'stroke');
      write(g, txt, W / 2, H * 0.38);
    }
    if (this.t >= 0 && this.t < 3) {
      g.font = `800 ${Math.round(20 * this.dpr)}px system-ui, sans-serif`;
      g.fillStyle = '#fff';
      write(g, `Find ${KEYS} 🔑 then get to the 🚪`, W / 2, H * 0.26);
    }
    if (this.runsMonsters && this.t < this.wokeAt + 2.5) {
      g.font = `800 ${Math.round(22 * this.dpr)}px system-ui, sans-serif`;
      g.fillStyle = '#ff6b6b';
      g.fillText('Another monster woke up!', W / 2, H * 0.26);
    }
  }
}

const lastRun = new Map<string, [number, number]>();
function drawRunner(g: CanvasRenderingContext2D, x: number, y: number, C: number, color: string, face: number, boosted: boolean) {
  const was = lastRun.get(color) ?? [x, y];
  const moved = Math.hypot(x - was[0], y - was[1]) > C * 0.002;
  lastRun.set(color, [x, y]);
  if (boosted) glow(g, x, y, C * 0.55, '#5ab8ff', 0.8);
  shadow(g, x + C * 0.05, y + C * 0.27, C * 0.3, C * 0.09, 0.85);
  // carrying a torch
  const hand = person(
    g,
    x,
    y + C * 0.27,
    C * 0.82,
    { shirt: color, pants: '#3a3f4e', shoes: '#33261c', skin: skinOf(color), head: 1.5 },
    { face: face === Wd ? -1 : face === E ? 1 : 0, walk: performance.now() / (boosted ? 55 : 80), stride: moved ? 0.95 : 0 },
  );
  const u = (C * 0.82) / 100;
  fire(g, x + hand[0] * u * (face === Wd ? -1 : 1), y + C * 0.27 + (hand[1] - 9) * u, C * 0.035, performance.now() / 1000);
}

function drawMonster(g: CanvasRenderingContext2D, x: number, y: number, C: number, hunting: boolean, time: number, asleep: boolean) {
  const u = (C * 0.46) / 40;
  const gait = time * (hunting ? 11 : 5);
  const breathe = Math.sin(time * 2.2) * 0.7;
  g.save();
  g.translate(x, y + C * 0.3);
  shadow(g, 3 * u, 0, 40 * u, 11 * u, 0.9);
  g.scale(u, u);
  const fur = fillOf(g, 'fur', 0, 0, 40, '#4a3a4e');
  const dusk = fillOf(g, 'fur', 0, 0, 40, '#2a2030');
  // hunched legs and long clawed arms
  for (const d of [-1, 1]) {
    const st = Math.sin(gait + (d > 0 ? 0 : Math.PI)) * (asleep ? 0 : 3);
    solid(g, tube([[d * 10, -26], [d * 17, -14], [d * 13, -2 + Math.min(0, st)]], [16, 11, 8]), dusk, 4);
    solid(g, tube([[d * 19, -52], [d * 31, -36 + st], [d * 27, -14 + st * 1.6]], [16, 11, 8]), fur, 4);
    for (const q of [-4, 0, 4]) solid(g, outline([[d * 27 + q - 1.4, -14 + st * 1.6], [d * 27 + q + d, -4 + st * 1.6], [d * 27 + q + 1.6, -14 + st * 1.6]]), '#d9cfb4', 0.9);
  }
  solid(g, outline([[-24, -56], [-13, -66 - breathe], [13, -66 - breathe], [24, -56], [21, -30], [12, -17], [-12, -17], [-21, -30]]), fur, 11);
  // shaggy fringe
  g.strokeStyle = 'rgba(12,8,16,0.6)';
  g.lineWidth = 1.2;
  g.beginPath();
  for (let i = 0; i < 22; i++) {
    const fx = -18 + ((i * 17) % 37),
      fy = -58 + ((i * 11) % 38);
    g.moveTo(fx, fy);
    g.quadraticCurveTo(fx + 1, fy + 4, fx - 1, fy + 8);
  }
  g.stroke();
  // curled horns, heavy brow, glowing eyes, a mouth full of teeth
  for (const d of [-1, 1]) solid(g, tube([[d * 9, -72], [d * 21, -80], [d * 25, -93], [d * 17, -99]], [8, 7, 5, 1.4]), fillOf(g, 'bark', 0, 0, 30, '#a5977a'), 2.4, 0.25);
  solid(g, outline([[-14, -72], [-9, -82], [9, -82], [14, -72], [13, -58], [7, -48], [-7, -48], [-13, -58]]), fur, 7);
  for (const d of [-1, 1]) {
    solid(g, outline([[d * 2, -70], [d * 12, -75], [d * 13, -70], [d * 3, -66.6]]), dusk, 1.6);
    if (asleep) {
      g.strokeStyle = '#0a060c';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(d * 3.4, -65.4);
      g.lineTo(d * 9.4, -66.4);
      g.stroke();
    } else eyeball(g, d * 6.4, -66, 2.3, hunting ? '#ff3a22' : '#ffb82a', true);
  }
  const gape = hunting ? 6 : 2.6;
  g.fillStyle = '#17030a';
  g.beginPath();
  g.ellipse(0, -55, 7.4, gape, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e9e0c6';
  for (let i = -3; i <= 3; i++) {
    const e = gape * Math.sqrt(1 - (i / 3.8) ** 2);
    for (const d of [-1, 1]) {
      g.beginPath();
      g.moveTo(i * 2 - 0.9, -55 + d * e);
      g.lineTo(i * 2 + 0.9, -55 + d * e);
      g.lineTo(i * 2, -55 + d * e * (Math.abs(i) === 2 ? 0 : 0.35));
      g.fill();
    }
  }
  g.restore();
  if (asleep) {
    g.fillStyle = '#fff';
    g.font = `700 ${Math.round(C * 0.3)}px system-ui, sans-serif`;
    g.fillText('z', x + C * 0.36, y - C * 0.6 - ((time * 20) % 12));
  }
}

const oppositeOf = (d: number) => (d === N ? S : d === S ? N : d === E ? Wd : E);
const round2 = (n: number) => Math.round(n * 100) / 100;

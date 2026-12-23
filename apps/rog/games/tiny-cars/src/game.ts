import { icon, write } from '../../../shared/icons';
import { LAPS, ROAD, Track, rng, type Prop, type Theme } from './track';
import { engine, sfx } from './audio';
import { weather } from '../../../shared/levels';
import { bevel, blend, fillOf, finish, glow, outline, puff, shadow, solid, sphere, tile } from '../../../shared/real';

// One race: your car, the computer cars (solo), everyone else's cars (as their devices report them),
// and the kitchen track.

const CAR_R = 17; // collision radius
const CAR_L = 46;
const CAR_W = 26;
const MAX = 520;
const ACCEL = 620;
const BRAKE = 1000;
const REVERSE = 170;
const TURN = 3.1;
const GRIP = 9;
const COUNTDOWN = 3;
/** Once someone finishes, everyone else has this long to cross the line. */
export const HURRY = 20;
const STEP = 1 / 120;

export interface Racer {
  id: number;
  name: string;
  color: string;
}

/** 0 racing, 1 out of time, 2 finished, 3 left the race. */
export type Status = 0 | 1 | 2 | 3;

export interface Outcome {
  finished: boolean;
  /** Seconds from GO to the finish line. */
  time: number;
  /** Laps done, with the part of the current lap (2.5 = halfway round lap 3). */
  laps: number;
}

/** What each device sends: [x, y, angle × 100, status, laps × 1000]. */
export type Snap = [number, number, number, Status, number];

interface Input {
  gas: boolean;
  brake: boolean;
  steer: number;
}

interface Other extends Racer {
  x: number;
  y: number;
  a: number;
  tx: number;
  ty: number;
  ta: number;
  status: Status;
  laps: number;
  seen: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

// ---- input ----

const keys = new Set<string>();
const touch = { left: false, right: false, gas: false, brake: false };
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** Hooks up the on-screen buttons (hold them). */
export function bindTouch(left: HTMLElement, right: HTMLElement, gas: HTMLElement, brake: HTMLElement) {
  const hold = (el: HTMLElement, k: keyof typeof touch) => {
    const on = (e: PointerEvent) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      touch[k] = true;
      el.classList.add('down');
    };
    const off = () => {
      touch[k] = false;
      el.classList.remove('down');
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  hold(left, 'left');
  hold(right, 'right');
  hold(gas, 'gas');
  hold(brake, 'brake');
}

function playerInput(): Input {
  return {
    gas: keys.has('ArrowUp') || keys.has('KeyW') || keys.has('Space') || touch.gas,
    brake: keys.has('ArrowDown') || keys.has('KeyS') || touch.brake,
    steer:
      (keys.has('ArrowRight') || keys.has('KeyD') || touch.right ? 1 : 0) -
      (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left ? 1 : 0),
  };
}

const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ---- one car's driving ----

class Car {
  x: number;
  y: number;
  a: number;
  vx = 0;
  vy = 0;
  idx: number;
  /** -1 on the grid, 0 on lap 1, LAPS when done. */
  lap = -1;
  boost = 0;
  slip = 0;
  sticky = 0;
  off = false;
  status: Status = 0;
  time = 0;
  farT = 0;
  stuckT = 0;
  slowT = 0;
  backT = 0;
  // computer cars only
  skill = 1;
  lane = 0;

  constructor(
    public racer: Racer,
    track: Track,
    slot: number,
  ) {
    this.idx = track.n - 10 - Math.floor(slot / 2) * 8;
    const [x, y] = track.at(this.idx, (slot % 2 ? 1 : -1) * ROAD * 0.22);
    this.x = x;
    this.y = y;
    this.a = track.as[this.idx];
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get laps() {
    return this.status === 2 ? LAPS : Math.max(0, this.lap + this.idxFrac);
  }

  private idxFrac = 0;

  /** Moves the car one step. Returns what happened, for sounds. */
  drive(dt: number, inp: Input, track: Track): string | null {
    let ev: string | null = null;
    const fx = Math.cos(this.a),
      fy = Math.sin(this.a);
    let vf = this.vx * fx + this.vy * fy;
    let vr = -this.vx * fy + this.vy * fx;
    const boosting = this.boost > 0;
    const max = (boosting ? 780 : MAX) * (this.off ? 0.5 : 1) * (this.sticky > 0 ? 0.35 : 1) * this.skill;
    const acc = boosting ? 1500 : ACCEL;
    if (inp.gas) vf += (vf < 0 ? BRAKE : acc) * dt;
    if (inp.brake) vf -= (vf > 0 ? BRAKE : acc * 0.6) * dt;
    if (!inp.gas && !inp.brake) vf *= Math.exp(-1.1 * dt);
    if (boosting && !inp.brake) vf = Math.max(vf, 600);
    if (vf > max) vf = max + (vf - max) * Math.exp(-4 * dt);
    if (vf < -REVERSE) vf = -REVERSE;
    const grip = (this.slip > 0 ? 0.9 : this.off ? 5 : GRIP) * track.info.grip;
    vr *= Math.exp(-grip * dt);
    const turn = TURN * Math.max(-1, Math.min(1, vf / 160)) * (this.slip > 0 ? 1.35 : 1);
    this.a += inp.steer * turn * dt;
    if (this.slip > 0) this.a += Math.sin(performance.now() / 90) * 1.2 * dt;
    const nfx = Math.cos(this.a),
      nfy = Math.sin(this.a);
    this.vx = nfx * vf - nfy * vr;
    this.vy = nfy * vf + nfx * vr;
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 820) {
      this.vx *= 820 / sp;
      this.vy *= 820 / sp;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.boost = Math.max(0, this.boost - dt);
    this.slip = Math.max(0, this.slip - dt);
    this.sticky = Math.max(0, this.sticky - dt);

    // where on the road
    const prev = this.idx;
    const near = track.nearest(this.x, this.y, this.idx);
    this.idx = near.i;
    if (prev > track.n * 0.75 && this.idx < track.n * 0.25) {
      this.lap++;
      ev = 'lap';
    } else if (prev < track.n * 0.25 && this.idx > track.n * 0.75) this.lap--;
    this.idxFrac = this.idx / track.n;
    this.off = near.d > ROAD / 2;

    // puddles and zoom pads
    for (const h of track.hazards) {
      if ((h.x - this.x) ** 2 + (h.y - this.y) ** 2 > h.r * h.r) continue;
      if (h.kind === 'boost') {
        if (this.boost < 1.0) ev = 'boost';
        this.boost = 1.3;
      } else if (h.kind === 'slip') {
        if (this.slip <= 0) ev = 'slip';
        this.slip = 0.9;
      } else {
        if (this.sticky <= 0) ev = 'slow';
        this.sticky = 0.5;
      }
    }
    // bumping into kitchen things
    for (const p of track.props) {
      const dx = this.x - p.x,
        dy = this.y - p.y,
        d = Math.hypot(dx, dy),
        min = p.r + CAR_R;
      if (d < min && d > 0.01) {
        const nx = dx / d,
          ny = dy / d;
        this.x = p.x + nx * min;
        this.y = p.y + ny * min;
        const vn = this.vx * nx + this.vy * ny;
        if (vn < 0) {
          this.vx -= 1.5 * vn * nx;
          this.vy -= 1.5 * vn * ny;
          this.vx *= 0.7;
          this.vy *= 0.7;
          if (vn < -120) ev = 'bump';
        }
      }
    }
    // the kitchen's walls
    if (this.x < track.minX || this.x > track.maxX) {
      this.x = Math.max(track.minX, Math.min(track.maxX, this.x));
      this.vx *= -0.4;
      ev = 'bump';
    }
    if (this.y < track.minY || this.y > track.maxY) {
      this.y = Math.max(track.minY, Math.min(track.maxY, this.y));
      this.vy *= -0.4;
      ev = 'bump';
    }
    // lost? put it back on the road
    this.farT = near.d > ROAD / 2 + 230 ? this.farT + dt : 0;
    if (this.farT > 1.2) {
      this.respawn(track);
      ev = 'respawn';
    }
    return ev;
  }

  respawn(track: Track) {
    const [x, y] = track.at(this.idx);
    this.x = x;
    this.y = y;
    this.a = track.as[this.idx];
    this.vx = this.vy = 0;
    this.farT = 0;
    this.slip = this.sticky = 0;
  }

  /** How a computer car drives: aim a little way up the road, slow for sharp bends. */
  autoInput(track: Track, ahead: Car[]): Input {
    const sp = this.speed;
    const look = 9 + Math.floor(sp / 40);
    const [tx, ty] = track.at(this.idx + look, this.lane * ROAD);
    const want = Math.atan2(ty - this.y, tx - this.x);
    const diff = angDiff(want, this.a);
    // how much the road bends a bit further on
    const bend = Math.abs(angDiff(track.as[(this.idx + look * 2) % track.n], track.as[this.idx]));
    let gas = true,
      brake = false;
    if (bend > 0.9 && sp > 330) gas = false;
    if (bend > 1.3 && sp > 300) brake = true;
    // stuck behind something: back up a bit, and if that keeps failing, hop back on the road
    this.stuckT = sp < 40 ? this.stuckT + 1 / 120 : 0;
    this.slowT = sp < 80 ? this.slowT + 1 / 120 : 0;
    if (this.slowT > 3.5) {
      this.slowT = 0;
      this.respawn(track);
    }
    if (this.stuckT > 1) {
      this.backT = 0.7;
      this.stuckT = 0;
    }
    if (this.backT > 0) {
      this.backT -= 1 / 120;
      return { gas: false, brake: true, steer: -Math.sign(diff) };
    }
    // ease around cars just in front
    let steer = Math.max(-1, Math.min(1, diff * 2.6));
    // steer around food on the road ahead
    for (const p of track.props) {
      const dx = p.x - this.x,
        dy = p.y - this.y;
      if (dx * dx + dy * dy > 220 * 220) continue;
      const side = -Math.sin(this.a) * dx + Math.cos(this.a) * dy;
      const front = Math.cos(this.a) * dx + Math.sin(this.a) * dy;
      if (front > 0 && Math.abs(side) < p.r + CAR_R + 14) steer += side > 0 ? -1.2 : 1.2;
    }
    for (const c of ahead) {
      if (c === this) continue;
      const dx = c.x - this.x,
        dy = c.y - this.y;
      if (dx * dx + dy * dy > 90 * 90) continue;
      const side = -Math.sin(this.a) * dx + Math.cos(this.a) * dy;
      const front = Math.cos(this.a) * dx + Math.sin(this.a) * dy;
      if (front > 0) steer += side > 0 ? -0.5 : 0.5;
    }
    return { gas, brake, steer: Math.max(-1, Math.min(1, steer)) };
  }
}

// ---- the race ----

export interface RaceOpts {
  canvas: HTMLCanvasElement;
  track: number;
  me: Racer;
  /** Other players, moved by their own devices. */
  others: Racer[];
  /** Computer cars, driven on this device (solo). */
  bots?: Racer[];
  /** When you finish or run out of time. */
  onOutcome: (o: Outcome) => void;
}

const ROAD_COLORS: Record<Theme, [string, string]> = {
  floor: ['#e8731f', '#f68c35'],
  table: ['#2f7fd0', '#4596e4'],
  counter: ['#7552d0', '#8c6ae0'],
  bath: ['#2a9d9a', '#54c7c0'],
  rug: ['#c9437a', '#e8709f'],
  grass: ['#c9922a', '#e8b850'],
  ice: ['#5a8fd0', '#a8d4f4'],
};

export class Race {
  readonly track: Track;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Seconds since GO (negative during the countdown). */
  t = -COUNTDOWN;
  readonly me: Car;
  readonly bots: Car[] = [];
  readonly others = new Map<number, Other>();
  /** Ids in the order they crossed the finish line. */
  readonly finishOrder: number[] = [];
  /** Race time when the first car finished. */
  firstDone = -1;
  private parts: Particle[] = [];
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private wrongT = 0;
  private pattern: CanvasPattern | null = null;
  private road: Path2D;
  private reported = false;

  constructor(private o: RaceOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.track = new Track(o.track);
    const all = [o.me, ...o.others, ...(o.bots ?? [])].sort((a, b) => a.id - b.id);
    const slot = (r: Racer) => all.findIndex(a => a.id === r.id);
    this.me = new Car(o.me, this.track, slot(o.me));
    for (const r of o.others) {
      const c = new Car(r, this.track, slot(r));
      this.others.set(r.id, { ...r, x: c.x, y: c.y, a: c.a, tx: c.x, ty: c.y, ta: c.a, status: 0, laps: 0, seen: false });
    }
    const br = rng(o.track * 31 + 7);
    for (const r of o.bots ?? []) {
      const c = new Car(r, this.track, slot(r));
      const [lo, hi] = this.track.info.bots;
      c.skill = lo + ((this.bots.length + br()) / 3) * (hi - lo);
      c.lane = br() * 0.36 - 0.18;
      this.bots.push(c);
    }
    this.camX = this.me.x;
    this.camY = this.me.y;
    this.road = new Path2D();
    const tr = this.track;
    this.road.moveTo(tr.xs[0], tr.ys[0]);
    for (let i = 1; i < tr.n; i++) this.road.lineTo(tr.xs[i], tr.ys[i]);
    this.road.closePath();
    this.pattern = makePattern(this.ctx, tr.info.theme);
  }

  start() {
    this.last = performance.now();
    this.show(`${this.track.info.emoji} ${this.track.info.name}`);
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.acc += dt;
      while (this.acc >= STEP) {
        this.step(STEP);
        this.acc -= STEP;
      }
      this.frame(dt);
      this.draw();
    };
    this.raf = requestAnimationFrame(loop);
    engine.start();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    engine.stop();
  }

  get status() {
    return this.me.status;
  }

  /** Your lap number to show (1 to LAPS). */
  get lapShown() {
    return Math.max(1, Math.min(LAPS, this.me.lap + 1));
  }

  /** Seconds left before time runs out, once someone has finished. */
  get hurryLeft() {
    return this.firstDone < 0 ? -1 : Math.max(0, this.firstDone + HURRY - this.t);
  }

  snapshot(): Snap {
    const m = this.me;
    return [Math.round(m.x), Math.round(m.y), Math.round(m.a * 100), m.status, Math.round(m.laps * 1000)];
  }

  setOther(id: number, x: number, y: number, a: number, status: Status, laps: number) {
    const p = this.others.get(id);
    if (!p) return;
    if (!p.seen || Math.hypot(p.tx - x, p.ty - y) > 500) {
      p.x = x;
      p.y = y;
      p.a = a / 100;
    }
    p.seen = true;
    p.tx = x;
    p.ty = y;
    p.ta = a / 100;
    p.laps = laps / 1000;
    if (p.status !== 2 && status === 2) this.crossed(id, p.name);
    p.status = status;
  }

  dropOther(id: number) {
    this.others.delete(id);
  }

  show(text: string) {
    this.banner = text;
    this.bannerT = 2.2;
  }

  /** Your place right now, 1 = in front. */
  place(): number {
    const i = this.finishOrder.indexOf(this.o.me.id);
    if (i >= 0) return i + 1;
    let ahead = this.finishOrder.length;
    const mine = this.me.laps;
    for (const p of this.others.values()) if (p.status !== 2 && p.status !== 3 && p.laps > mine) ahead++;
    for (const b of this.bots) if (b.status !== 2 && b.laps > mine) ahead++;
    return ahead + 1;
  }

  /** Every computer car's result so far (solo). */
  botOutcomes(): [number, Outcome][] {
    return this.bots.map(b => [b.racer.id, { finished: b.status === 2, time: b.time, laps: b.laps }]);
  }

  private crossed(id: number, name: string) {
    if (this.finishOrder.includes(id)) return;
    this.finishOrder.push(id);
    if (this.firstDone < 0) this.firstDone = this.t;
    if (id !== this.o.me.id && this.me.status === 0) {
      const n = this.finishOrder.length;
      this.show(n === 1 ? `${name} won! ${HURRY} s left! ⏱️` : `${name} finished!`);
    }
  }

  private step(dt: number) {
    const before = this.t;
    this.t += dt;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n !== this.lastBeep) {
        this.lastBeep = n;
        sfx.beep(false);
      }
      return;
    }
    if (before < 0) {
      sfx.beep(true);
      this.show('GO! 🏁');
    }

    this.track.roll(this.t);
    const me = this.me;
    if (me.status === 0) {
      const inp = playerInput();
      const ev = me.drive(dt, inp, this.track);
      this.react(me, ev, true);
      if (me.status === 0) {
        // wrong way?
        const fwd = Math.cos(me.a - this.track.as[me.idx]);
        this.wrongT = fwd < -0.3 && me.speed > 60 ? this.wrongT + dt : 0;
        if (this.wrongT > 1.2 && this.bannerT < 0.3) this.show('Wrong way! ↩️');
        // out of time
        if (this.firstDone >= 0 && this.t > this.firstDone + HURRY) {
          me.status = 1;
          this.show('Out of time! ⏱️');
          this.report();
        }
      }
    } else {
      // after the finish, roll to a stop
      me.drive(dt, { gas: false, brake: me.speed > 40, steer: 0 }, this.track);
    }

    for (const b of this.bots) {
      if (b.status === 0) {
        const ev = b.drive(dt, b.autoInput(this.track, [me, ...this.bots]), this.track);
        this.react(b, ev, false);
      } else b.drive(dt, { gas: false, brake: b.speed > 40, steer: 0 }, this.track);
    }

    // cars bump each other; other players' cars only push yours (their device moves them)
    const locals = [me, ...this.bots];
    for (let i = 0; i < locals.length; i++)
      for (let j = i + 1; j < locals.length; j++) bump(locals[i], locals[j], true, this);
    for (const p of this.others.values()) {
      if (p.status === 3 || !p.seen) continue;
      bump(me, p, false, this);
    }
  }

  private react(c: Car, ev: string | null, mine: boolean) {
    if (ev === 'lap') {
      if (c.lap >= LAPS) {
        c.status = 2;
        c.time = this.t;
        this.crossed(c.racer.id, c.racer.name);
        if (mine) {
          sfx.win();
          this.burst(c.x, c.y, '#ffd23f', 50);
          this.show(this.finishOrder[0] === c.racer.id ? 'You won! 🏆' : 'Finished! 🏁');
          this.report();
        }
      } else if (mine && c.lap > 0) {
        sfx.lap();
        this.show(c.lap === LAPS - 1 ? 'Final lap! 🔥' : `Lap ${c.lap + 1}`);
      }
    }
    if (!mine) return;
    if (ev === 'boost') {
      sfx.boost();
      this.burst(c.x, c.y, '#ffe14d', 14);
    } else if (ev === 'slip') {
      sfx.slip();
      this.burst(c.x, c.y, '#ffffff', 16);
    } else if (ev === 'slow') sfx.slow();
    else if (ev === 'bump') {
      sfx.bump();
      this.shake = Math.max(this.shake, 6);
    } else if (ev === 'respawn') this.show('Back on the track!');
  }

  private report() {
    if (this.reported) return;
    this.reported = true;
    const m = this.me;
    this.o.onOutcome({ finished: m.status === 2, time: m.time, laps: m.laps });
  }

  bumped(hard: boolean) {
    if (hard) sfx.bump();
    this.shake = Math.max(this.shake, hard ? 5 : 2);
  }

  /** Once a frame: smooth other cars, move the camera, puffs of smoke. */
  private frame(dt: number) {
    const k = Math.min(1, dt * 10);
    for (const p of this.others.values()) {
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
      p.a += angDiff(p.ta, p.a) * k;
    }
    const me = this.me;
    const tx = me.x + me.vx * 0.45,
      ty = me.y + me.vy * 0.45;
    const ck = Math.min(1, dt * 4);
    this.camX += (tx - this.camX) * ck;
    this.camY += (ty - this.camY) * ck;
    this.shake = Math.max(0, this.shake - dt * 30);
    this.bannerT -= dt;
    engine.set(this.t < 0 ? 0 : me.speed / 780, me.status === 0);

    // smoke when sliding or off the road, sparks when zooming
    for (const c of [me, ...this.bots]) {
      if (this.t < 0) break;
      const side = Math.abs(-c.vx * Math.sin(c.a) + c.vy * Math.cos(c.a));
      const sp = c.speed;
      const back = (n: number) => [c.x - Math.cos(c.a) * CAR_L * 0.45 + n, c.y - Math.sin(c.a) * CAR_L * 0.45 + n] as const;
      if ((side > 90 || (c.off && sp > 120)) && Math.random() < dt * 30) {
        const [x, y] = back((Math.random() - 0.5) * 10);
        this.parts.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.6, max: 0.6, color: c.off ? '#c9b48a' : '#dddddd', size: 8 });
      }
      if (c.boost > 0 && Math.random() < dt * 40) {
        const [x, y] = back(0);
        this.parts.push({ x, y, vx: -c.vx * 0.2 + (Math.random() - 0.5) * 60, vy: -c.vy * 0.2 + (Math.random() - 0.5) * 60, life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#ffd23f' : '#ff7b2c', size: 6 });
      }
    }
    for (const p of this.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
  }

  burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 60 + Math.random() * 220;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7, max: 0.7, color, size: 5 + Math.random() * 5 });
    }
  }

  // ---- drawing ----

  private draw() {
    const c = this.o.canvas,
      ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = c.clientWidth,
      h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const zoom = Math.max(0.42, Math.min(1.2, Math.min(w, h) / 640));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#222';
    ctx.fillRect(0, 0, w, h);
    const sx = (Math.random() - 0.5) * this.shake,
      sy = (Math.random() - 0.5) * this.shake;
    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.camX, -this.camY);
    const view = { x0: this.camX - w / 2 / zoom - 100, y0: this.camY - h / 2 / zoom - 100, x1: this.camX + w / 2 / zoom + 100, y1: this.camY + h / 2 / zoom + 100 };
    const tr = this.track;

    // the kitchen
    ctx.fillStyle = this.pattern ?? '#ccc';
    ctx.fillRect(tr.minX, tr.minY, tr.maxX - tr.minX, tr.maxY - tr.minY);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 24;
    ctx.strokeRect(tr.minX - 12, tr.minY - 12, tr.maxX - tr.minX + 24, tr.maxY - tr.minY + 24);

    // the toy track
    const [dark, light] = ROAD_COLORS[tr.info.theme];
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.save();
    for (const [d, al] of [
      [20, 0.1],
      [13, 0.14],
      [7, 0.2],
    ]) {
      ctx.save();
      ctx.translate(d * 0.7, d);
      ctx.strokeStyle = `rgba(0,0,0,${al})`;
      ctx.lineWidth = ROAD + 20 + d;
      ctx.stroke(this.road);
      ctx.restore();
    }
    ctx.restore();
    ctx.strokeStyle = '#9c2a22';
    ctx.lineWidth = ROAD + 24;
    ctx.stroke(this.road);
    ctx.setLineDash([36, 36]);
    ctx.strokeStyle = '#d9d5cc';
    ctx.stroke(this.road);
    ctx.setLineDash([]);
    ctx.strokeStyle = '#17171a';
    ctx.lineWidth = ROAD;
    ctx.stroke(this.road);
    ctx.strokeStyle = fillOf(ctx, 'asphalt', 0, 0, 200);
    ctx.lineWidth = ROAD - 8;
    ctx.stroke(this.road);
    // worn darker where the tires run, with a painted edge in the room's color
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = ROAD * 0.5;
    ctx.stroke(this.road);
    ctx.strokeStyle = light;
    ctx.globalAlpha = 0.1;
    ctx.lineWidth = ROAD - 18;
    ctx.stroke(this.road);
    ctx.globalAlpha = 1;
    ctx.setLineDash([30, 34]);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 5;
    ctx.stroke(this.road);
    ctx.setLineDash([]);

    // start / finish line
    ctx.save();
    const [lx, ly] = tr.at(0);
    ctx.translate(lx, ly);
    ctx.rotate(tr.as[0]);
    const sq = ROAD / 10;
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 10; k++) {
        ctx.fillStyle = (r + k) % 2 ? '#111' : '#fff';
        ctx.fillRect(-sq + r * sq, -ROAD / 2 + k * sq, sq, sq);
      }
    ctx.restore();

    const inView = (x: number, y: number, r: number) => x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;

    // puddles and zoom pads
    for (const hz of tr.hazards) {
      if (!inView(hz.x, hz.y, hz.r)) continue;
      if (hz.kind === 'boost') drawBoost(ctx, hz.x, hz.y, hz.r, hz.a, this.t);
      else drawPuddle(ctx, hz.x, hz.y, hz.r, hz.kind === 'slip' ? (['counter', 'bath', 'ice', 'grass'].includes(tr.info.theme) ? '#bfe6ff' : '#fbfbf5') : tr.info.theme === 'table' ? '#c0392b' : '#8a4b12');
    }

    // kitchen things
    for (const p of tr.props) if (inView(p.x, p.y, p.r)) drawProp(ctx, p);

    // skid smoke under the cars
    for (const p of this.parts) {
      puff(ctx, p.x, p.y, p.size * 2.4 * (1.6 - p.life / p.max), p.color, Math.max(0, p.life / p.max) * 0.8);
    }
    ctx.globalAlpha = 1;

    // cars: everyone else, then you on top
    const labels: [number, number, string, string][] = [];
    for (const p of this.others.values()) {
      if (!p.seen || p.status === 3) continue;
      drawCar(ctx, p.x, p.y, p.a, p.color, 0, false);
      labels.push([p.x, p.y, p.name, p.color]);
    }
    for (const b of this.bots) {
      drawCar(ctx, b.x, b.y, b.a, b.racer.color, b.boost, false);
      labels.push([b.x, b.y, b.racer.name, b.racer.color]);
    }
    const me = this.me;
    drawCar(ctx, me.x, me.y, me.a, me.racer.color, me.boost, true);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const [x, y, name, color] of labels) {
      const tw = ctx.measureText(name).width;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, x - tw / 2 - 8, y - 62, tw + 16, 28, 10);
      ctx.fill();
      ctx.fillStyle = color;
      write(ctx, name, x, y - 41);
    }
    ctx.restore();
    finish(ctx, w, h, 'rgba(255,226,170,0.2)');
    weather(ctx, w, h, this.t, tr.info.mood, 0, 0.8);
    if (tr.info.mood === 'night') this.headlights(ctx, w, h, zoom);

    this.drawMap(ctx, w, h);

    // countdown and messages
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      const f = -this.t - Math.floor(-this.t);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.38, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `900 ${Math.round(70 + f * 30)}px system-ui, sans-serif`;
      ctx.fillStyle = ['#7ae15a', '#ffd23f', '#ff5a5f'][Math.min(2, n - 1)];
      write(ctx, String(n), w / 2, h * 0.38 + 4);
    }
    if (this.bannerT > 0 && this.banner) {
      ctx.globalAlpha = Math.min(1, this.bannerT * 2);
      ctx.font = '900 30px system-ui, sans-serif';
      const tw = ctx.measureText(this.banner).width;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, w / 2 - tw / 2 - 18, h * 0.22 - 26, tw + 36, 52, 16);
      ctx.fill();
      ctx.fillStyle = '#fff';
      write(ctx, this.banner, w / 2, h * 0.22 + 2);
      ctx.globalAlpha = 1;
    }
    ctx.textBaseline = 'alphabetic';
  }

  /** Beams over the dark: long for you, short for everyone else. */
  private headlights(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number) {
    const beam = (x: number, y: number, a: number, long: number) => {
      ctx.save();
      ctx.translate(w / 2 + (x - this.camX) * zoom, h / 2 + (y - this.camY) * zoom);
      ctx.rotate(a);
      ctx.scale(zoom, zoom);
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(20, 0, 4, 20, 0, long);
      g.addColorStop(0, 'rgba(255,240,190,0.55)');
      g.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.arc(18, 0, long, -0.42, 0.42);
      ctx.fill();
      ctx.restore();
    };
    for (const b of this.bots) beam(b.x, b.y, b.a, 200);
    for (const o of this.others.values()) if (o.seen && o.status !== 3) beam(o.x, o.y, o.a, 200);
    beam(this.me.x, this.me.y, this.me.a, 420);
  }

  private drawMap(ctx: CanvasRenderingContext2D, w: number, _h: number) {
    const tr = this.track;
    const size = Math.min(120, w * 0.3);
    const sc = size / Math.max(tr.maxX - tr.minX, tr.maxY - tr.minY);
    const mw = (tr.maxX - tr.minX) * sc,
      mh = (tr.maxY - tr.minY) * sc;
    const ox = w - mw - 10,
      oy = 62;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    roundRect(ctx, ox - 6, oy - 6, mw + 12, mh + 12, 10);
    ctx.fill();
    const X = (x: number) => ox + (x - tr.minX) * sc,
      Y = (y: number) => oy + (y - tr.minY) * sc;
    ctx.beginPath();
    for (let i = 0; i < tr.n; i += 4) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(tr.xs[i]), Y(tr.ys[i]));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    const dot = (x: number, y: number, color: string, r: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(X(x), Y(y), r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const p of this.others.values()) if (p.seen && p.status !== 3) dot(p.x, p.y, p.color, 3.5);
    for (const b of this.bots) dot(b.x, b.y, b.racer.color, 3.5);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    dot(this.me.x, this.me.y, this.me.racer.color, 5);
    ctx.stroke();
  }
}

/** Two cars touching push apart. Only local cars (yours and the computer's) get moved. */
function bump(a: Car, b: Car | Other, both: boolean, race: Race) {
  const dx = a.x - b.x,
    dy = a.y - b.y,
    d = Math.hypot(dx, dy),
    min = CAR_R * 2;
  if (d >= min || d < 0.01) return;
  const nx = dx / d,
    ny = dy / d,
    push = (min - d) / (both ? 2 : 1);
  a.x += nx * push;
  a.y += ny * push;
  const vn = a.vx * nx + a.vy * ny;
  if (vn < 0) {
    a.vx -= vn * nx * 1.2;
    a.vy -= vn * ny * 1.2;
  }
  if (both && b instanceof Car) {
    b.x -= nx * push;
    b.y -= ny * push;
    const bn = b.vx * nx + b.vy * ny;
    if (bn > 0) {
      b.vx -= bn * nx * 1.2;
      b.vy -= bn * ny * 1.2;
    }
  }
  if (a === race.me || b === race.me) race.bumped(vn < -150);
}

// ---- pictures ----

function makePattern(ctx: CanvasRenderingContext2D, theme: Theme): CanvasPattern | null {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = rng(theme.length * 99);
  if (theme === 'floor') {
    // black and white kitchen tiles
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? '#d9d4c7' : '#f4f0e6';
        g.fillRect(x * 128, y * 128, 128, 128);
      }
    g.strokeStyle = 'rgba(0,0,0,0.12)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, 128, 128);
    g.strokeRect(128, 128, 128, 128);
    g.strokeRect(128, 0, 128, 128);
    g.strokeRect(0, 128, 128, 128);
  } else if (theme === 'table') {
    // wooden planks
    for (let y = 0; y < 4; y++) {
      g.fillStyle = ['#b9783f', '#c4844a', '#ad6f39', '#bf7d44'][y];
      g.fillRect(0, y * 64, 256, 64);
      g.strokeStyle = 'rgba(80,40,10,0.35)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, y * 64);
      g.lineTo(256, y * 64);
      g.stroke();
      g.strokeStyle = 'rgba(90,45,15,0.18)';
      g.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const yy = y * 64 + 10 + r() * 44;
        g.beginPath();
        g.moveTo(0, yy);
        g.bezierCurveTo(80, yy + r() * 10 - 5, 170, yy + r() * 10 - 5, 256, yy);
        g.stroke();
      }
    }
  } else if (theme === 'bath') {
    // little sea-green wall tiles
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        g.fillStyle = ['#8fc4c4', '#a5d3d0', '#7fb6bb', '#b9dedb'][Math.floor(r() * 4)];
        g.fillRect(x * 32, y * 32, 32, 32);
        bevel(g, x * 32 + 1, y * 32 + 1, 30, 30, 0.45, 0.2);
      }
  } else if (theme === 'rug') {
    // a woven rug with stripes and diamonds
    g.fillStyle = '#7a3f56';
    g.fillRect(0, 0, 256, 256);
    for (const [y, c2] of [[20, '#d8b978'], [64, '#4a6a86'], [148, '#d8b978'], [192, '#4a6a86']] as const) {
      g.fillStyle = c2;
      g.fillRect(0, y, 256, 14);
    }
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#d8b978' : '#a9c0b0';
      g.beginPath();
      g.moveTo(i * 64 + 32, 88);
      g.lineTo(i * 64 + 56, 113);
      g.lineTo(i * 64 + 32, 138);
      g.lineTo(i * 64 + 8, 113);
      g.fill();
    }
  } else if (theme === 'grass' || theme === 'ice') {
    g.drawImage(tile(theme === 'grass' ? 'grass' : 'ice'), 0, 0, 256, 256);
  } else {
    // speckled stone counter
    g.fillStyle = '#e9e6e1';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = ['#a9a39a', '#5f5a55', '#cfc8bd', '#ffffff', '#8e8a84'][Math.floor(r() * 5)];
      g.globalAlpha = 0.35 + r() * 0.5;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3);
    }
    g.globalAlpha = 1;
  }
  // the material's own grain and a soft sheen on top
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = 0.9;
  if (theme === 'table') {
    g.translate(256, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(tile('wood'), 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
  } else if (theme === 'rug') g.drawImage(tile('cloth'), 0, 0);
  else if (theme === 'floor' || theme === 'counter') g.drawImage(tile('concrete'), 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  if (theme === 'floor')
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) bevel(g, x * 128 + 2, y * 128 + 2, 124, 124, 0.35, 0.16);
  return ctx.createPattern(c, 'repeat');
}

function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, color: string, boost: number, me: boolean) {
  ctx.save();
  ctx.translate(x, y);
  if (me) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, CAR_L * 0.75, CAR_L * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(a);
  // shadow
  shadow(ctx, 3, 5, CAR_L * 0.68, CAR_W * 0.78, 0.95);
  // wheels
  ctx.fillStyle = '#1b1b1b';
  for (const [wx, wy] of [
    [-CAR_L * 0.3, -CAR_W / 2 - 3],
    [CAR_L * 0.28, -CAR_W / 2 - 3],
    [-CAR_L * 0.3, CAR_W / 2 - 4],
    [CAR_L * 0.28, CAR_W / 2 - 4],
  ]) {
    roundRect(ctx, wx - 7, wy, 14, 7, 3);
    ctx.fill();
  }
  // body
  ctx.fillStyle = color;
  roundRect(ctx, -CAR_L / 2, -CAR_W / 2, CAR_L, CAR_W, 9);
  ctx.fill();
  // glossy paint: dark along both sides, a bright strip of lamp light down the bonnet
  const paint = ctx.createLinearGradient(0, -CAR_W / 2, 0, CAR_W / 2);
  paint.addColorStop(0, 'rgba(0,0,0,0.6)');
  paint.addColorStop(0.2, 'rgba(255,255,255,0.1)');
  paint.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  paint.addColorStop(0.4, 'rgba(255,255,255,0.05)');
  paint.addColorStop(0.75, 'rgba(0,0,0,0.2)');
  paint.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // racing stripe
  ctx.fillStyle = 'rgba(240,238,230,0.7)';
  ctx.fillRect(-CAR_L / 2 + 3, -2.5, CAR_L - 6, 5);
  // windows
  ctx.fillStyle = '#1c262e';
  roundRect(ctx, 2, -CAR_W / 2 + 4, 10, CAR_W - 8, 3);
  ctx.fill();
  ctx.fillStyle = '#141b21';
  roundRect(ctx, -14, -CAR_W / 2 + 5, 7, CAR_W - 10, 3);
  ctx.fill();
  // headlights
  ctx.fillStyle = '#fff6b0';
  ctx.fillRect(CAR_L / 2 - 4, -CAR_W / 2 + 3, 3, 5);
  ctx.fillRect(CAR_L / 2 - 4, CAR_W / 2 - 8, 3, 5);
  // sky caught in the windscreen
  ctx.fillStyle = 'rgba(190,215,235,0.55)';
  ctx.beginPath();
  ctx.moveTo(4, -CAR_W / 2 + 6);
  ctx.lineTo(9, -CAR_W / 2 + 6);
  ctx.lineTo(6, 2);
  ctx.fill();
  if (boost > 0) {
    glow(ctx, -CAR_L / 2 - 8, 0, 34, '#ff8a2a', 0.9);
    ctx.fillStyle = '#ff9a2c';
    ctx.beginPath();
    ctx.moveTo(-CAR_L / 2, -6);
    ctx.lineTo(-CAR_L / 2 - 14 - Math.random() * 10, 0);
    ctx.lineTo(-CAR_L / 2, 6);
    ctx.fill();
  }
  ctx.restore();
}

function drawPuddle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rr = r * (0.82 + 0.18 * Math.sin(a * 3 + x));
    (i ? ctx.lineTo : ctx.moveTo).call(ctx, Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  const wet = ctx.createLinearGradient(-r, -r, r, r);
  wet.addColorStop(0, 'rgba(255,255,255,0.75)');
  wet.addColorStop(0.3, 'rgba(255,255,255,0.05)');
  wet.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = wet;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawBoost(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = '#ffd23f';
  roundRect(ctx, -r, -r * 0.8, r * 2, r * 1.6, 10);
  ctx.fill();
  ctx.strokeStyle = '#e8a10f';
  ctx.lineWidth = 4;
  ctx.stroke();
  const glow = (Math.sin(t * 8) + 1) / 2;
  for (let k = 0; k < 3; k++) {
    ctx.strokeStyle = k === Math.floor(((t * 4) % 3 + 3) % 3) ? '#ff5a1f' : `rgba(255,${120 + glow * 60},30,0.8)`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    const ox = -r * 0.55 + k * r * 0.45;
    ctx.moveTo(ox, -r * 0.45);
    ctx.lineTo(ox + r * 0.3, 0);
    ctx.lineTo(ox, r * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

const disc = (x: number, y: number, r: number, squash = 1, turn = 0) => {
  const p = new Path2D();
  p.ellipse(x, y, r, r * squash, turn, 0, Math.PI * 2);
  return p;
};

const props = new Map<string, HTMLCanvasElement>();
/** Things on the table and floor. Each is painted once, then reused. */
function drawProp(ctx: CanvasRenderingContext2D, p: Prop) {
  const { r } = p;
  shadow(ctx, p.x + r * 0.22, p.y + r * 0.32, r * 1.25, r * 1.15, 0.9);
  const letter = Math.floor(p.spin) % 3;
  const key = `${p.kind}${p.color}${Math.round(r)}${p.kind === 'block' ? letter : ''}`;
  let c = props.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(r * 3 * 2);
    const g = c.getContext('2d')!;
    g.scale(2, 2);
    g.translate(r * 1.5, r * 1.5);
    paintProp(g, p.kind, r, p.color, 'ABC'[letter]);
    props.set(key, c);
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  // blocks, mugs and cans stand at an angle; round food keeps the light on its upper left
  if (['block', 'mug', 'can', 'egg'].includes(p.kind) || p.r === 36) ctx.rotate(p.spin);
  ctx.drawImage(c, -r * 1.5, -r * 1.5, r * 3, r * 3);
  ctx.restore();
}

function paintProp(g: CanvasRenderingContext2D, kind: Prop['kind'], r: number, color: string, letter: string) {
  const rnd = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1;
  const specks = (n: number, reach: number, size: number, tones: string[]) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        d = Math.sqrt((i + 0.5) / n) * reach;
      g.fillStyle = tones[i % tones.length];
      g.fill(disc(Math.cos(a) * d, Math.sin(a) * d, size * (0.6 + rnd(i) * 0.8)));
    }
  };
  const tone = blend(color, '#4a4038', 0.2);
  switch (kind) {
    case 'block': {
      const face = new Path2D();
      face.roundRect(-r, -r, r * 2, r * 2, r * 0.16);
      solid(g, face, fillOf(g, 'wood', 0, 0, r * 3, '#d9b27c'), r * 0.16, 0.25);
      const frame = new Path2D();
      frame.roundRect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64, r * 0.12);
      frame.roundRect(-r * 0.68, -r * 0.68, r * 1.36, r * 1.36, r * 0.1);
      g.fillStyle = fillOf(g, 'wood', 0, 0, r * 2, tone);
      g.fill(frame, 'evenodd');
      g.font = `900 ${Math.round(r * 1.25)}px Georgia, serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,240,210,0.6)';
      g.fillText(letter, r * 0.03, r * 0.1);
      g.fillStyle = fillOf(g, 'wood', 0, 0, r * 2, tone);
      g.fillText(letter, 0, r * 0.06);
      break;
    }
    case 'ball': {
      const ball = disc(0, 0, r);
      g.save();
      g.clip(ball);
      g.fillStyle = fillOf(g, 'leather', 0, 0, r * 2, '#ece6d8');
      g.fillRect(-r, -r, r * 2, r * 2);
      g.fillStyle = fillOf(g, 'leather', 0, 0, r * 2, tone);
      for (let i = 0; i < 6; i += 2) {
        g.beginPath();
        g.moveTo(-r * 0.2, -r * 0.25);
        g.quadraticCurveTo(Math.cos(i * 1.047 + 0.2) * r * 0.7, Math.sin(i * 1.047 - 0.2) * r * 0.7, Math.cos(i * 1.047) * r * 1.4, Math.sin(i * 1.047) * r * 1.4);
        g.lineTo(Math.cos(i * 1.047 + 1.05) * r * 1.6, Math.sin(i * 1.047 + 1.05) * r * 1.6);
        g.quadraticCurveTo(Math.cos(i * 1.047 + 1.2) * r * 0.7, Math.sin(i * 1.047 + 0.9) * r * 0.7, -r * 0.2, -r * 0.25);
        g.fill();
      }
      g.restore();
      sphere(g, 0, 0, r, 0.9);
      break;
    }
    case 'bowl':
      solid(g, disc(0, 0, r), fillOf(g, 'snow', 0, 0, r * 3, '#5f86ad'), r * 0.16, 0.4);
      solid(g, disc(0, 0, r * 0.82), '#e9e4d8', r * 0.2, 0);
      specks(40, r * 0.66, r * 0.12, ['#a8743a', '#8a5a28', '#c08c4a', '#74481e']);
      break;
    case 'apple':
    case 'tomato':
      icon(g, kind === 'apple' ? '🍎' : '🍅', 0, 0, r * 2.1);
      break;
    case 'orange':
    case 'lemon':
      icon(g, kind === 'orange' ? '🍊' : '🍋', 0, 0, r * 2.1);
      break;
    case 'mug': {
      g.lineWidth = r * 0.2;
      g.strokeStyle = blend(tone, '#000000', 0.25);
      g.beginPath();
      g.ellipse(r * 1.02, 0, r * 0.32, r * 0.26, 0, -1.9, 1.9);
      g.stroke();
      g.lineWidth = r * 0.1;
      g.strokeStyle = blend(tone, '#ffffff', 0.3);
      g.stroke();
      solid(g, disc(0, 0, r), tone, r * 0.12, 0.5);
      g.fillStyle = blend(tone, '#1a120c', 0.45);
      g.fill(disc(0, 0, r * 0.84));
      const brew = g.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r * 0.8);
      brew.addColorStop(0, '#6b3e1e');
      brew.addColorStop(0.8, '#3a1e0c');
      brew.addColorStop(1, '#8a5a30');
      g.fillStyle = brew;
      g.fill(disc(0, r * 0.03, r * 0.78));
      for (let i = 0; i < 14; i++) puff(g, Math.cos(i * 0.45) * r * (0.1 + i * 0.03), Math.sin(i * 0.45) * r * (0.1 + i * 0.03), r * 0.13, '#d9b58a', 0.5);
      break;
    }
    case 'plate': {
      const china = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
      china.addColorStop(0, '#ffffff');
      china.addColorStop(1, '#cfcbc0');
      solid(g, disc(0, 0, r), china, r * 0.06, 0.4);
      g.strokeStyle = 'rgba(60,90,140,0.6)';
      g.lineWidth = r * 0.03;
      g.stroke(disc(0, 0, r * 0.92));
      g.strokeStyle = 'rgba(90,84,70,0.35)';
      g.lineWidth = r * 0.05;
      g.stroke(disc(0, 0, r * 0.7));
      // a stack of pancakes, butter melting on top
      for (let i = 0; i < 3; i++) {
        shadow(g, i * 2 + 3, 4 - i * 2, r * 0.62, r * 0.6, 0.6);
        solid(g, disc(i * 1.6, -i * 2.2, r * (0.58 - i * 0.02), 0.96, i), '#c98a42', r * 0.1, 0.2);
        const top = g.createRadialGradient(i * 1.6, -i * 2.2, r * 0.05, i * 1.6, -i * 2.2, r * 0.52);
        top.addColorStop(0, '#a8662a');
        top.addColorStop(0.75, '#b87432');
        top.addColorStop(1, 'rgba(226,176,104,0)');
        g.fillStyle = top;
        g.fill(disc(i * 1.6, -i * 2.2, r * 0.53));
      }
      g.fillStyle = 'rgba(150,72,14,0.55)';
      g.fill(disc(r * 0.05, -r * 0.05, r * 0.3, 0.8, 0.4));
      const pat = new Path2D();
      pat.roundRect(-r * 0.13, -r * 0.24, r * 0.3, r * 0.26, r * 0.04);
      solid(g, pat, '#f3dc8c', r * 0.06, 0.4);
      break;
    }
    case 'donut':
      icon(g, '🍩', 0, 0, r * 2.15);
      break;
    case 'cookie':
      icon(g, '🍪', 0, 0, r * 2.15);
      break;
    case 'salt': {
      solid(g, disc(0, 0, r), fillOf(g, 'ice', 0, 0, r * 3, '#dfe5e8'), r * 0.14, 0.5);
      solid(g, disc(0, 0, r * 0.78), fillOf(g, 'metal', 0, 0, r * 2, '#b6bcc2'), r * 0.2, 0.45);
      g.fillStyle = '#1c1e21';
      for (let i = 0; i < 6; i++) g.fill(disc(i ? Math.cos(i * 1.257) * r * 0.36 : 0, i ? Math.sin(i * 1.257) * r * 0.36 : 0, r * 0.06));
      break;
    }
    case 'egg': {
      const egg = outline([[-r * 1.2, 0], [-r * 0.9, -r * 0.8], [r * 0.2, -r * 0.98], [r * 1.15, -r * 0.55], [r * 1.25, 0], [r * 1.15, r * 0.55], [r * 0.2, r * 0.98], [-r * 0.9, r * 0.8]]);
      solid(g, egg, '#d9b48c', r * 0.6, 0.16);
      specks(50, r * 0.8, r * 0.022, ['rgba(110,66,34,0.5)', 'rgba(140,90,52,0.4)']);
      break;
    }
    case 'can': {
      solid(g, disc(0, 0, r), tone, r * 0.08, 0.4);
      const tin = g.createConicGradient(0.5, 0, 0);
      ['#8d949b', '#e8ecef', '#9aa1a8', '#c9cfd4', '#7f868d', '#eef1f3', '#8d949b'].forEach((s, i) => tin.addColorStop(i / 6, s));
      solid(g, disc(0, 0, r * 0.92), tin, r * 0.07, 0.4);
      g.strokeStyle = 'rgba(40,44,50,0.45)';
      g.lineWidth = r * 0.04;
      g.stroke(disc(0, 0, r * 0.76));
      g.fillStyle = '#14161a';
      g.fill(disc(r * 0.3, 0, r * 0.2, 0.8));
      solid(g, disc(-r * 0.12, 0, r * 0.32, 0.62), '#aeb5bb', r * 0.07, 0.4);
      g.fillStyle = 'rgba(30,34,40,0.6)';
      g.fill(disc(-r * 0.26, 0, r * 0.1, 0.9));
      break;
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

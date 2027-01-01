// Keyboard Escape's rules: speed points, the treadmill, the shop, running, jumping, stopping and what knocks you out.
// Only your own player lives here: friends run their own copy. No DOM, so `npm run keyboard-check` can play it.
import { boulderSpeed, chaseLength, crushY, HALF, HEAD_START, keyboardOf, LAVA, makeStage, PER, sinkY, slideX, spikeUp, spinAngle, startOf, type Block, type Stage } from './world';

/** How far in front of its middle the boulder gets you. */
const REACH = 3.4;
export const WALK = 100, RUN0 = 165, JUMP0 = 100, LASER = 24_000_000;
/** Speed points into meters a second. Up to 165 it's even; after that every 16 times as many points is twice as fast, or
 *  25,000,000 would be 1,500 meters a second. */
export const metersOf = (p: number) => (p <= RUN0 ? p * 0.06 : RUN0 * 0.06 * (p / RUN0) ** 0.25);
const pointsOf = (v: number) => (v <= RUN0 * 0.06 ? v / 0.06 : RUN0 * (v / (RUN0 * 0.06)) ** 4);
/** About how many points you need to outrun the boulder in this stage, with a little to spare. */
export const needFor = (n: number, quick = 1) => Math.ceil(pointsOf((boulderSpeed(n) * quick * 1.04 * chaseLength(n)) / (chaseLength(n) + HEAD_START - REACH)));
/** Seconds it takes to stop, about. Sticky points make it shorter. */
export const slip = (sticky: number) => Math.max(0.02, 0.14 / (1 + sticky / 40));

export interface Save { max: number; sticky: number; caps: number; made: number; has: boolean; rate: number; click: number; start: boolean; slots: number[]; best: number; escapes: number; /** Jump points, and what a bounce in the training room gives. */ jump: number; bounce: number; spring: number }
export const fresh = (): Save => ({ max: RUN0, sticky: 0, caps: 0, made: 0, has: false, rate: 1, click: 0, start: false, slots: [110, 125, 140, 155], best: 1, escapes: 0, jump: JUMP0, bounce: 1, spring: 0 });
/** A save from storage could be anything. */
export function clean(v: unknown): Save {
  const s = fresh(), o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, num = (k: keyof Save, least: number) => { const n = o[k]; if (typeof n === 'number' && Number.isFinite(n)) (s[k] as number) = Math.max(least, n); };
  num('max', RUN0); num('sticky', 0); num('caps', 0); num('made', 0); num('rate', 1); num('click', 0); num('best', 1); num('escapes', 0); num('jump', JUMP0); num('bounce', 1); num('spring', 0);
  s.bounce = Math.floor(s.bounce); s.spring = Math.floor(s.spring); s.rate = Math.floor(s.rate); s.click = Math.floor(s.click); s.best = Math.min(100_000, Math.floor(s.best)); s.has = o.has === true; s.start = o.start === true;
  if (Array.isArray(o.slots)) s.slots = s.slots.map((d, i) => { const n = (o.slots as unknown[])[i]; return typeof n === 'number' && Number.isFinite(n) ? under(n, s.max) : d; });
  return s;
}
/** The custom speeds have to be under your top speed. */
export const under = (n: number, max: number) => Math.round(Math.max(10, Math.min(Math.ceil(max) - 1, n)));

export const TREADMILL = 25, START_STICKY = 300;
export const ratePrice = (have: number) => 20 + 3 * (have - 1);
export const clickPrice = (have: number) => 60 + 40 * have;
const sum = (price: (n: number) => number, have: number, n: number) => ((price(have) + price(have + n - 1)) * n) / 2;
export type Ware = 'mill' | 'rate' | 'click' | 'start' | 'bounce' | 'spring';
/** Upgrades you can buy again and again: how many you have, and what the next one costs. */
export type Many = 'rate' | 'click' | 'bounce' | 'spring';
const priceOf = (w: Many) => (w === 'rate' || w === 'bounce' ? ratePrice : clickPrice);
/** What `n` of something costs right now. */
export const costOf = (s: Save, w: Ware, n = 1) => (w === 'mill' ? TREADMILL : w === 'start' ? START_STICKY : sum(priceOf(w), s[w], n));
/** How many you can buy with everything you have. */
export function mostOf(s: Save, w: Many) { let a = 0, b = 1; while (costOf(s, w, b) <= s.caps) b *= 2; while (b - a > 1) { const m = Math.floor((a + b) / 2); if (costOf(s, w, m) <= s.caps) a = m; else b = m; } return a; }
export function buy(s: Save, w: Ware, n = 1): boolean {
  const cost = costOf(s, w, n); if (n < 1 || s.caps < cost || (w === 'mill' ? s.has : w !== 'bounce' && w !== 'spring' && !s.has) || (w === 'start' && s.start)) return false;
  s.caps -= cost; if (w === 'mill') s.has = true; else if (w === 'start') s.start = true; else s[w] += n; return true;
}
export const perClick = (s: Save) => s.rate * 0.5 * (1 + 0.25 * s.click);
/** Gold for a stage. Tim: "getting levels gives gold, higher levels = more gold". (The save still calls the money `caps`, from when it was keycaps.) */
/** Jump points for a bounce on the training room's trampoline, and for one where you pressed jump in time. */
export const perBounce = (s: Save, timed: boolean) => s.bounce * (timed ? 1 + 0.5 * (1 + 0.25 * s.spring) : 1);
export const stagePay = (n: number) => 5 * n;
export const escapePay = (kb: number) => 60 * kb;

export const LOBBY = { back: -46, half: 14, mill: { x: -6.5, d: -22, w: 3.2, l: 5.4 }, shop: { x: 6.5, d: -22, r: 2.3 }, speeds: { x: 9, d: -10, r: 2.1 }, again: { x: -9.6, d: -3, w: 5 }, spawn: { x: 0, d: -38 }, tramp: { x: 9.5, d: -33 } };
const FLOOR: Block = { k: 'lobby', x: 0, d: LOBBY.back / 2, w: LOBBY.half * 2, l: -LOBBY.back, y: 0 };
const TRAMP: Block = { k: 'tramp', x: LOBBY.tramp.x, d: LOBBY.tramp.d, w: 4.6, l: 4.6, y: 0.35 };
export type Cause = 'lava' | 'boulder' | 'crush' | 'spin' | 'spike';
export type Ev =
  | { k: 'jump' } | { k: 'land' } | { k: 'boing'; n: number; timed: boolean } | { k: 'cap'; n: number } | { k: 'stage'; n: number; pay: number } | { k: 'esc'; kb: number; pay: number } | { k: 'out'; by: Cause; x: number; y: number; d: number }
  | { k: 'back' } | { k: 'saved' } | { k: 'chase' } | { k: 'away' } | { k: 'start'; kb: number } | { k: 'home'; stages: number; caps: number; esc: number } | { k: 'mill'; on: boolean } | { k: 'pad'; on: 'shop' | 'speeds' | '' } | { k: 'slam'; d: number };
/** How high a full jump goes, in meters: 10 times the points is twice as high, up to 60 m (that's 4 seconds in the air). */
export const jumpHeight = (p: number) => Math.min(60, (JUMP * JUMP) / (2 * GRAVITY) * (Math.max(JUMP0, p) / JUMP0) ** 0.3);
const GRAVITY = 27, JUMP = 10.2, /** A trampoline: about 3 times as high as a jump, and higher still if you press jump as you land. */ BOING = 17, BOING2 = 20, G = 0.45;

export class Sim {
  t = 0; x = LOBBY.spawn.x; y = 0; d = LOBBY.spawn.d; vx = 0; vy = 0; vd = 0; face = Math.PI; ground = true; air = 0;
  in = { x: 0, d: 0, run: false }; private want = 0;
  /** How high the key under you is, for your shadow. */
  floor = 0; readonly tramp = TRAMP;
  /** Which of the 4 custom speeds is on. -1 is your top speed. */
  slot = -1;
  /** Seconds left of being knocked out, and of being safe after it. */
  out = 0; safe = 0;
  /** The stage you're in (0 is the lobby), the one you'd start again in, and the last one you were paid for. */
  at = 0; check = 0; paid = 0; private made = 0; private escs = 0; private from = 0; private escaped = 0;
  boulder: { d: number; v: number; n: number; fall: number } | null = null; private beaten = 0;
  onMill = false; private pad = '';
  /** Jump is held down. A trained jump only goes all the way up while you hold it; a tap is always a normal jump, for small keys. */
  hold = false; /** Where a trained jump began and how fast a normal one would have been. */ private lift: { y: number; v: number } | null = null; private pressed = -9; onTramp = false;
  events: Ev[] = []; private stages = new Map<number, Stage>(); private slams = new Map<object, number>();
  boost = { god: false, magnet: 0, speed: 1, caps: 1, train: 1, jump: 1, grip: 1, slow: 1, lives: 0 };

  constructor(readonly save: Save) {}
  get inRun() { return this.at > 0; }
  /** The speed points you move with right now. */
  get points() { return this.in.run ? (this.slot < 0 ? this.save.max : Math.min(this.save.slots[this.slot], this.save.max)) : WALK; }
  get moving() { return Math.hypot(this.vx, this.vd); }
  get running() { return this.out <= 0 && this.in.run && (this.onMill || this.moving > 2); }
  stage(n: number): Stage {
    let s = this.stages.get(n);
    if (!s) { s = makeStage(n, startOf(n)); this.stages.set(n, s); if (this.stages.size > 40) for (const k of this.stages.keys()) if (Math.abs(k - n) > 16 && k !== this.check) this.stages.delete(k); }
    return s;
  }
  private find() { if (this.d <= 0) return 0; let n = Math.max(1, this.at); while (this.d < startOf(n) && n > 1) n--; while (this.d >= startOf(n + 1)) n++; return n; }

  jump() { this.want = 0.14; this.pressed = this.t; }
  private get full() { return Math.sqrt(2 * GRAVITY * jumpHeight(this.save.jump)); }
  private up(base: number, full: number) { const k = this.boost.jump; this.lift = full > base ? { y: this.y, v: base * k } : null; this.vy = Math.max(base, full) * k; this.ground = false; this.want = 0; this.air = 1; }
  /** A click or a tap while you're on the treadmill. Says how much it gave. */
  click() { if (!this.onMill) return 0; const n = perClick(this.save) * this.boost.train; this.save.max += n; return n; }
  private pay(n: number) { n = Math.round(n * this.boost.caps); this.save.caps += n; this.save.made += n; this.made += n; return n; }
  /** Starts a run at the beginning of a keyboard. */
  go(kb: number) { const n = (kb - 1) * PER + 1; this.put(0, startOf(n) + 2); this.begin(n); }
  private begin(n: number) { this.at = this.check = n; this.from = n; this.paid = n - 1; this.escaped = this.made = this.escs = this.beaten = 0; this.events.push({ k: 'start', kb: keyboardOf(n) }); }
  private put(x: number, d: number) { this.x = x; this.d = d; this.y = 0; this.vx = this.vy = this.vd = 0; this.ground = true; this.out = 0; this.boulder = null; this.face = Math.PI; }
  home() { this.onTramp = false; const was = this.inRun; this.put(LOBBY.spawn.x, LOBBY.spawn.d); if (was) this.finish(); }
  private finish() { this.at = this.check = 0; this.boulder = null; this.events.push({ k: 'home', stages: Math.max(0, this.paid - this.from + 1), caps: this.made, esc: this.escs }); }

  /** The highest key under a spot. */
  private under(x: number, d: number): Block | null {
    if (d <= 0) return Math.abs(x - TRAMP.x) < TRAMP.w / 2 && Math.abs(d - TRAMP.d) < TRAMP.l / 2 ? TRAMP : Math.abs(x) <= LOBBY.half ? FLOOR : null;
    let best: Block | null = null; const n = Math.max(1, this.find());
    for (let i = Math.max(1, n - 1); i <= n + 1; i++) for (const b of this.stage(i).blocks) {
      if (Math.abs(d - b.d) > b.l / 2 + 0.22 || Math.abs(x - slideX(b, this.t)) > b.w / 2 + 0.22) continue;
      if (!best || this.top(b) > this.top(best)) best = b;
    }
    return best;
  }
  top(b: Block) { return b.y + (b.k === 'sink' ? sinkY(b, this.t) : 0); }

  knock(by: Cause) {
    if (this.out > 0 || this.safe > 0) return;
    if (this.boost.god || this.boost.lives > 0) {
      if (!this.boost.god) this.boost.lives--;
      // you bounce out of it, and land a bit farther on
      this.safe = 1.2; this.events.push({ k: 'saved' }); if (by === 'lava') { this.y = 0.2; this.vy = 13; this.ground = false; } if (by === 'boulder' && this.boulder) this.boulder.d -= 12; return;
    }
    this.out = 0.9; this.events.push({ k: 'out', by, x: this.x, y: this.y, d: this.d }); this.vx = this.vd = 0;
  }
  private again() {
    const n = Math.max(1, this.check), s = this.stage(n); for (const b of s.blocks) delete b.hit; for (const b of this.stage(n + 1).blocks) delete b.hit;
    this.put(0, s.d0 + 2); this.at = n; this.safe = 1; if (this.beaten >= n) this.beaten = n - 1; this.events.push({ k: 'back' });
  }

  step(dt: number) {
    const fast = Math.max(Math.abs(this.vd), Math.abs(this.vx)) * dt, parts = Math.min(40, Math.max(1, Math.ceil(fast / 0.4)));
    for (let i = 0; i < parts; i++) this.part(dt / parts);
  }
  private part(dt: number) {
    this.t += dt; this.safe = Math.max(0, this.safe - dt); this.want = Math.max(0, this.want - dt);
    if (this.out > 0) { this.chase(dt); if ((this.out -= dt) <= 0) this.again(); return; }
    this.train(dt);
    // walking and running: you get going fast, and slide a little when you let go
    const l = Math.hypot(this.in.x, this.in.d), v = metersOf(this.points) * (this.in.run ? this.boost.speed : 1), k = l > 1 ? 1 / l : 1;
    const wx = this.in.x * k * Math.min(v, 11), wd = this.in.d * k * v, stop = slip(this.save.sticky) / this.boost.grip * (this.ground ? 1 : 1.6);
    const ease = (a: number, b: number) => a + (b - a) * (1 - Math.exp(-dt / (Math.abs(b) < Math.abs(a) || a * b < 0 ? stop : 0.1 * Math.min(1, 20 / (v + 0.01)))));
    this.vx = ease(this.vx, wx); this.vd = ease(this.vd, wd); if (l > 0.1) this.face = Math.atan2(this.in.x, -this.in.d);
    if (this.ground) { const b = this.under(this.x, this.d); if (b?.k === 'slide') this.x += slideX(b, this.t) - slideX(b, this.t - dt); }
    // moving, unless the side of a higher key is in the way
    const free = (x: number, d: number) => { const b = this.under(x, d); return !b || this.y >= this.top(b) - G || this.y < this.top(b) - 1.5; };
    const nx = this.x + this.vx * dt, nd = this.d + this.vd * dt;
    if (free(nx, this.d)) this.x = nx; else this.vx = 0;
    if (free(this.x, nd)) this.d = nd; else this.vd = 0;
    if (this.d <= 0) {
      this.x = Math.max(-LOBBY.half + 0.6, Math.min(LOBBY.half - 0.6, this.x)); this.d = Math.max(LOBBY.back + 0.6, this.d);
      if (Math.abs(this.x) > HALF - 0.9 && this.d > -0.8) this.d = -0.8;
    } else if (this.stages.get(this.at)?.chase) { const c = this.stage(this.at).chase!; if (this.d > c.from && this.d < c.to) this.x = Math.max(-HALF + 0.5, Math.min(HALF - 0.5, this.x)); }

    // up and down
    const b = this.under(this.x, this.d), top = b ? this.top(b) : -99, was = this.ground;
    if (this.lift && !this.hold) { const { y, v } = this.lift; this.vy = Math.min(this.vy, Math.sqrt(Math.max(0, v * v - 2 * GRAVITY * (this.y - y)))); this.lift = null; }
    if (this.vy <= 0) this.lift = null;
    if (this.ground && (!b || this.y > top + 0.3)) this.ground = false;
    if (this.ground) { this.y = top; this.air = 0; } else { this.air += dt; this.vy -= GRAVITY * dt; const y = this.y + this.vy * dt; if (b && this.vy <= 0 && y <= top && this.y >= top - G) { this.y = top; this.vy = 0; this.ground = true; this.air = 0; this.events.push({ k: 'land' }); } else this.y = y; }
    if (was && !this.ground) this.vy = Math.min(0, this.vy);
    if (this.want > 0 && b?.k !== 'tramp' && (this.ground || (this.air < 0.12 && this.vy <= 0))) { this.up(JUMP, this.hold ? this.full : 0); this.events.push({ k: 'jump' }); }
    this.floor = top;
    if (b?.k === 'tramp' && this.ground) {
      // the one in the training room always bounces the same, so training keeps its rhythm. On the course, hold jump to use everything you trained.
      const room = b === TRAMP, timed = this.t - this.pressed < 0.28; b.hit = this.t; this.up(timed ? BOING2 : BOING, room ? 0 : this.hold ? this.full * 1.15 : 0); this.pressed = -9;
      const n = room ? perBounce(this.save, timed) * this.boost.train : 0; this.save.jump += n; this.events.push({ k: 'boing', n, timed });
    }
    if (b?.k === 'sink' && this.ground && b.hit === undefined) b.hit = this.t;
    if (this.y < LAVA + 0.1) this.knock('lava');

    const before = this.at, now = this.find();
    if (before > 0 && this.d <= 0) { this.finish(); return; }
    if (before === 0 && now > 0) this.begin(1); else this.at = now;
    if (this.inRun) this.course(b); else this.lobby();
    this.chase(dt);
  }

  private course(b: Block | null) {
    const s = this.stage(this.at);
    if (this.ground && b?.k === 'esc') this.escape(this.at);
    if (this.ground && this.at > this.check) {
      this.check = this.at; if (this.at > this.save.best) this.save.best = this.at;
      for (let n = this.paid + 1; n < this.at; n++) { if (n % PER === 0) this.escape(n); this.paid = n; this.events.push({ k: 'stage', n, pay: this.pay(stagePay(n)) }); }
    }
    for (let i = this.at; i <= this.at + 1; i++) for (const c of this.stage(i).caps) if (!c.got && Math.hypot(c.x - this.x, c.d - this.d) < 1.1 + this.boost.magnet && Math.abs(c.y - 1 - this.y) < 2.4 + this.boost.magnet) { c.got = true; this.events.push({ k: 'cap', n: this.pay(1 + Math.floor(i / 2)) }); }
    for (const c of s.crush) {
      const y = crushY(c, this.t), down = y === 0 ? 1 : 0; if (down && !this.slams.get(c)) this.events.push({ k: 'slam', d: c.d }); this.slams.set(c, down);
      if (Math.abs(this.d - c.d) < c.l / 2 + 0.1 && this.y + 1.5 > y && this.y < y + 2.5) this.knock('crush');
    }
    for (const p of s.spin) {
      const a = spinAngle(p, this.t), dx = this.x, dd = this.d - p.d; if (Math.hypot(dx, dd) > p.r) continue;
      if (Math.abs(dx * Math.sin(a) - dd * Math.cos(a)) < 0.4 && this.y < 0.6) this.knock('spin');
    }
    for (const p of s.spikes) if (Math.abs(this.d - p.d) < p.l / 2 && this.x * p.side > 0 && this.y < 0.7 && spikeUp(p, this.t) > 0.6) this.knock('spike');
  }
  private escape(n: number) { if (this.escaped >= n) return; this.escaped = n; this.escs++; this.save.escapes++; const kb = keyboardOf(n); this.events.push({ k: 'esc', kb, pay: this.pay(escapePay(kb)) }); }

  private chase(dt: number) {
    const s = this.at ? this.stage(this.at) : null, c = s?.chase;
    if (!this.boulder && c && this.out <= 0 && this.d > c.from + 1 && this.d < c.to && this.beaten < s.n) { this.boulder = { d: c.from + 1 - HEAD_START, v: boulderSpeed(s.n) * this.boost.slow, n: s.n, fall: 0 }; this.events.push({ k: 'chase' }); }
    const o = this.boulder; if (!o) return;
    const r = this.stage(o.n).chase!; o.d += o.v * dt;
    if (o.d > r.to + 1) { o.fall += dt; if (this.beaten < o.n && this.out <= 0) { this.beaten = o.n; this.events.push({ k: 'away' }); } if (o.fall > 1.5) this.boulder = null; return; }
    if (this.out <= 0 && this.d < r.to + 0.2 && this.d > o.d - 5 && this.d < o.d + REACH && this.y < 9.5) this.knock('boulder');
  }

  private lobby() {
    const m = LOBBY.mill, on = this.save.has && this.ground && Math.abs(this.x - m.x) < m.w / 2 && Math.abs(this.d - m.d) < m.l / 2;
    if (on !== this.onMill) { this.onMill = on; this.events.push({ k: 'mill', on }); }
    if (on && !this.in.x && !this.in.d) { this.x += (m.x - this.x) * 0.1; this.d += (m.d - this.d) * 0.1; this.face = Math.PI; }
    this.onTramp = Math.abs(this.x - TRAMP.x) < TRAMP.w / 2 && Math.abs(this.d - TRAMP.d) < TRAMP.l / 2;
    const near = (p: { x: number; d: number; r: number }) => Math.hypot(this.x - p.x, this.d - p.d) < p.r, pad = near(LOBBY.shop) ? 'shop' : near(LOBBY.speeds) ? 'speeds' : '';
    if (pad !== this.pad) { this.pad = pad; this.events.push({ k: 'pad', on: pad }); }
    const g = LOBBY.again; if (this.save.best > PER && Math.abs(this.x - g.x) < g.w / 2 && this.d > g.d) this.go(keyboardOf(this.save.best));
  }
  private train(dt: number) { if (!this.onMill) return; if (this.inRun) { this.onMill = false; return; } const s = this.save; s.max += s.rate * this.boost.train * dt; if (s.start) s.sticky += 0.1 * this.boost.train * dt; }
}

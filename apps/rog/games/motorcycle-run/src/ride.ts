// How the motorcycle moves. No drawing in here, so scripts/check-maps.mjs can ride every map by itself.
import { BLAST, CANNON, hazardAt, JET_LOW, JET_TOP, launchUp, zipAt, STEP, TUBE_R, type Pt, type Track } from './track';

export const DT = 1 / 120;
const JUMP = 10.6;
const CELL = 4;

export interface Input { go: boolean; brake: boolean; jump: boolean; tnt?: boolean; /** 1 backflip, -1 front flip */ flip: number }
export interface Stats { speed: number; push: number; spin: number }
export const PLAIN: Stats = { speed: 22, push: 27, spin: 1 };

export type Crash = 'water' | 'blade' | 'fire' | 'wall' | 'tube' | 'landing' | 'eaten' | 'boulder' | 'gate' | 'crush' | 'mine' | 'fall';
export type RideEvent =
  | { type: 'jump' } | { type: 'boost' } | { type: 'spring' } | { type: 'tube'; on: boolean } | { type: 'loop' }
  | { type: 'land'; hard: number; flips: number; air: number; front: boolean; clean: boolean }
  | { type: 'blast'; x: number } | { type: 'cannon'; x: number } | { type: 'load' } | { type: 'bounce'; hard: number } | { type: 'lift' } | { type: 'zip' } | { type: 'jet'; on: boolean } | { type: 'crates'; i: number } | { type: 'ring'; i: number } | { type: 'close' } | { type: 'crumble'; strip: number }
  | { type: 'coin'; i: number } | { type: 'check'; i: number } | { type: 'crash'; why: Crash } | { type: 'finish' }
  | { type: 'chase' } | { type: 'tnt' } | { type: 'drop' } | { type: 'boom'; x: number; y: number; left: number };

export interface State {
  t: number;
  mode: 'ground' | 'air' | 'crash' | 'done';
  strip: number;
  s: number;
  v: number;
  x: number; y: number; z: number;
  vx: number; vy: number;
  ang: number;
  spin: number;
  /** height above the road right after flying into a tube */
  lift: number;
  boost: number;
  /** air time, and how far the bike has turned in the air */
  air: number;
  turned: number;
  /** loop the bike fell off, so it can hit the inside of it */
  offLoop: number;
  coyote: number;
  want: number;
  jumped: boolean;
  held: boolean;
  check: number;
  tube: boolean;
  /** which chase is on, or -1; the boulder's place, the hits it can still take, TNT carried and dropped */
  chase: number;
  bx: number;
  hits: number;
  tnt: number;
  drop: number;
  /** chases already won, and TNT already picked up, as bits */
  won: number;
  took: number;
  tntHeld: boolean;
  /** time left inside a cannon, or 0; which one */
  fuse: number;
  cannon: number;
  /** shot into the sky by barrels or a cannon */
  big: boolean;
  /** barrels and crates already used up, as bits */
  blown: number;
  smashed: number;
  /** the bridge that is falling down, or -1, and when it began */
  fall: number;
  fallAt: number;
  /** which elevator or zipline, or -1, and how long it has been on it */
  carry: number;
  carryT: number;
  /** which rocket, or -1 */
  jet: number;
  braking: boolean;
}

export class Ride {
  st!: State;
  events: RideEvent[] = [];
  got: boolean[];
  through: boolean[];
  /** blades passed by a hair, until the bike is safely past them */
  private near = new Set<number>();
  /** The checker turns coins off to go faster. */
  collect = true;
  private grid = new Map<number, { strip: number; i: number }[]>();

  constructor(readonly track: Track, public stats: Stats = PLAIN) {
    this.got = track.coins.map(() => false);
    this.through = track.rings.map(() => false);
    track.strips.forEach((st, strip) => st.pts.forEach((p, i) => {
      if (i === st.pts.length - 1 || p.style === 'tube') return;
      const c = Math.floor(p.x / CELL);
      if (!this.grid.has(c)) this.grid.set(c, []);
      this.grid.get(c)!.push({ strip, i });
    }));
    this.st = this.at(0, 0);
  }

  private at(check: number, t: number): State {
    const c = this.track.checks[check];
    return {
      t, mode: 'ground', strip: c.strip, s: c.s, v: 0, x: c.x, y: c.y, z: c.z, vx: 0, vy: 0, ang: this.pt(c.strip, c.s).a, spin: 0,
      lift: 0, boost: 0, air: 0, turned: 0, offLoop: 0, coyote: 0, want: 0, jumped: false, held: false, check, tube: false,
      chase: -1, bx: 0, hits: 0, tnt: 0, drop: -1, won: 0, took: 0, tntHeld: false,
      fuse: 0, cannon: -1, big: false, blown: 0, smashed: 0, fall: -1, fallAt: 0, carry: -1, carryT: 0, jet: -1, braking: false,
    };
  }
  respawn() { this.near.clear(); const { check, t, won } = this.st; this.st = { ...this.at(check, t), won }; }

  pt(strip: number, s: number): Pt {
    const p = this.track.strips[strip].pts;
    const f = Math.max(0, Math.min(p.length - 1, s / STEP));
    const i = Math.min(p.length - 2, Math.floor(f));
    const u = f - i;
    const a = p[i];
    const b = p[i + 1];
    let da = b.a - a.a;
    if (Math.abs(da) > 3) da = 0;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, a: a.a + da * u, k: b.k, style: b.style, loop: b.loop };
  }
  /** Highest road under (x, y), or null over water. */
  below(x: number, y: number): Pt | null {
    let best: Pt | null = null;
    for (const c of this.grid.get(Math.floor(x / CELL)) ?? []) {
      const p = this.track.strips[c.strip].pts[c.i];
      if (p.loop || Math.abs(p.x - x) > STEP * 1.5 || p.y > y + 0.6) continue;
      if (!best || p.y > best.y) best = p;
    }
    return best;
  }

  /** How much of a strip has already fallen down. */
  fallen(strip: number) { const s = this.st; return s.fall === strip ? (s.t - s.fallAt - 0.5) * 15 : 0; }

  step(inp: Input) {
    const s = this.st;
    s.t += DT;
    if (s.mode === 'crash') return;
    if (s.fuse > 0) return this.inCannon(inp);
    if (s.carry >= 0) return this.carried(inp);
    s.braking = inp.brake;
    if (s.mode === 'done') { inp = { go: false, brake: s.v > 7, jump: false, flip: 0 }; }
    s.want = inp.jump && !s.held ? 0.14 : Math.max(0, s.want - DT);
    s.held = inp.jump;
    s.boost = Math.max(0, s.boost - DT);
    s.lift = Math.max(0, s.lift - DT * (2 + s.lift * 5));
    const x0 = s.x;
    if (s.mode === 'air') this.fly(inp);
    else this.roll(inp);
    if ((s.mode as string) === 'crash') return;
    if (this.launch(x0)) return;
    this.touch(x0);
    if ((s.mode as string) !== 'crash') this.boulder(inp);
  }

  inSea(x = this.st.x) { return this.track.dives.some((z) => x > z.x0 && x < z.x1); }
  private carried(inp: Input) {
    const s = this.st;
    const c = this.track.carries[s.carry];
    s.held = inp.jump;
    s.carryT += DT;
    const u = Math.min(1, s.carryT / c.time);
    if (c.kind === 'lift') {
      // roll on, go up, roll off
      const up = Math.max(0, Math.min(1, (u - 0.15) / 0.75));
      s.x = c.from.x + 3;
      s.y = c.from.y + (c.to.y - c.from.y) * up * up * (3 - 2 * up);
      if (u < 1) return;
      Object.assign(s, { carry: -1, mode: 'ground', strip: c.to.strip, s: 0.5, v: 12, x: c.to.x + 0.5, y: c.to.y, z: c.to.z, ang: 0 });
      return;
    }
    const x0 = s.x;
    const p = zipAt(c.from.x, c.from.y, c.to.x + 4, c.to.y, u);
    s.x = p.x;
    s.y = p.y;
    // you can swing all the way around on the hook
    s.spin += ((inp.flip ? inp.flip * 8 * this.stats.spin : Math.max(-4, Math.min(4, wrap(-s.ang) * 4))) - s.spin) * Math.min(1, DT * 8);
    s.ang += s.spin * DT;
    s.turned += s.spin * DT;
    this.touch(x0);
    if (u < 1) return;
    const turned = s.turned;
    s.carry = -1;
    this.leave(0);
    s.turned = turned;
    s.vx = 21;
    s.vy = 1;
    s.jumped = true;
  }
  /** Barrels and cannons. You can't jump past them. */
  private launch(x0: number) {
    const s = this.st;
    const hit = (k: { x: number; y: number }) => x0 < k.x && s.x >= k.x && s.y < k.y + 14 && s.y > k.y - 1;
    for (const [i, b] of this.track.blasts.entries()) if (!(s.blown & (1 << i)) && hit(b)) {
      s.blown |= 1 << i;
      s.y = b.y + 0.4;
      this.shoot(BLAST);
      this.events.push({ type: 'blast', x: b.x });
      return true;
    }
    for (const [i, c] of this.track.carries.entries()) if (hit({ x: c.from.x - 0.3, y: c.from.y })) {
      Object.assign(s, { mode: 'ground', x: c.from.x, y: c.from.y, z: c.from.z, v: 0, vx: 0, vy: 0, lift: 0, spin: 0, turned: 0, ang: 0, offLoop: 0, boost: 0, carry: i, carryT: 0 });
      this.events.push({ type: c.kind });
      return true;
    }
    for (const [i, j] of this.track.jets.entries()) if (s.jet < 0 && hit({ x: j.x0 - 1, y: j.y })) {
      this.leave(0);
      Object.assign(s, { jet: i, vy: 7, vx: 20, jumped: true, boost: 0, ang: 0.2 });
      this.events.push({ type: 'jet', on: true });
      return true;
    }
    for (const [i, c] of this.track.cannons.entries()) if (hit(c)) {
      Object.assign(s, { mode: 'ground', strip: c.strip, s: c.s, x: c.x, y: c.y + CANNON.up, z: c.z, v: 0, vx: 0, vy: 0, lift: 0, spin: 0, ang: CANNON_TILT, fuse: 0.75, cannon: i, offLoop: 0 });
      this.events.push({ type: 'load' });
      return true;
    }
    return false;
  }
  private inCannon(inp: Input) {
    const s = this.st;
    s.held = inp.jump;
    s.fuse -= DT;
    if (s.fuse > 0) return;
    s.fuse = 0;
    this.shoot(CANNON);
    this.events.push({ type: 'cannon', x: s.x });
  }
  private shoot(l: { vx: number; vy: number }) {
    const s = this.st;
    this.leave(0);
    s.vx = l.vx;
    s.vy = launchUp(l, this.track.gravity);
    s.jumped = true;
    s.big = true;
    s.boost = 0;
    s.want = 0;
  }

  private boulder(inp: Input) {
    const s = this.st;
    const press = !!inp.tnt && !s.tntHeld;
    s.tntHeld = !!inp.tnt;
    if (s.chase < 0) {
      this.track.chases.forEach((c, i) => {
        if (s.won & (1 << i) || s.x < c.x0 || s.x > c.x1) return;
        s.chase = i;
        s.bx = c.x0 - 12;
        s.hits = c.hits;
        this.events.push({ type: 'chase' });
      });
      if (s.chase < 0) return;
    }
    const c = this.track.chases[s.chase];
    this.track.tnt.forEach((k, i) => {
      if (s.took & (1 << i) || Math.abs(k.x - s.x) > 1.6 || Math.abs(k.y - s.y) > 6) return;
      s.took |= 1 << i;
      s.tnt++;
      this.events.push({ type: 'tnt' });
    });
    if (press && s.tnt > 0 && s.drop < 0) {
      s.tnt--;
      s.drop = s.x - 1.5;
      this.events.push({ type: 'drop' });
    }
    // rolls faster when it is far behind, so it is always close
    s.bx += Math.max(11, Math.min(27, 16 + (s.x - s.bx - 8) * 1.2)) * DT;
    if (s.drop >= 0 && s.bx >= s.drop - 2) {
      s.hits--;
      this.events.push({ type: 'boom', x: s.bx, y: this.boulderY(s.bx), left: s.hits });
      s.drop = -1;
      s.bx -= 7;
      if (s.hits <= 0) {
        s.won |= 1 << s.chase;
        s.chase = -1;
        return;
      }
    }
    if (s.x - s.bx < BOULDER_R + 0.7 && s.x > s.bx - 3) return this.crash('boulder');
    if (s.x > c.x1) this.crash('gate');
  }
  /** Road height for the boulder; it hops over water. */
  boulderY(x: number): number {
    const here = this.below(x, 99);
    if (here) return here.y;
    for (let i = 1; i < this.track.strips.length; i++) {
      const b = this.track.strips[i].pts[0];
      const from = this.track.strips[i - 1].pts;
      const a = from[from.length - 1];
      if (x < a.x || x > b.x) continue;
      const u = (x - a.x) / (b.x - a.x);
      return a.y + (b.y - a.y) * u + 4 * u * (1 - u) * 2.5;
    }
    return 0;
  }

  private roll(inp: Input) {
    const s = this.st;
    const g = this.track.gravity;
    const p = this.pt(s.strip, s.s);
    const inTube = p.style === 'tube';
    if (inTube !== s.tube) {
      s.tube = inTube;
      this.events.push({ type: 'tube', on: inTube });
    }
    const top = this.stats.speed + (s.boost > 0 ? 9 : 0);
    let acc = 0;
    if (inp.go || inTube) acc += s.v < top ? this.stats.push * Math.min(1, (1 - s.v / top) * 2.2) : -5;
    else acc -= Math.sign(s.v) * Math.min(Math.abs(s.v) * 0.5 + 1.2, Math.abs(s.v) / DT);
    // braking to a stop, and then backing up to get a longer run
    if (inp.brake && !inTube) acc -= s.v > 0.3 ? 34 : s.v > -7 ? 14 : 0;
    // loops and tubes pull less than real gravity would, so a good run-up is enough
    acc -= Math.sin(p.a) * g * (p.loop || inTube ? 0.5 : 0.8);
    s.v += acc * DT;
    if (inTube) s.v = Math.max(s.v, 17);
    s.s += s.v * DT;
    if (s.s < 0) { s.s = 0; s.v = Math.max(0, s.v); }

    const strip = this.track.strips[s.strip];
    const q = this.pt(s.strip, s.s);
    if (q.loop && !p.loop) this.events.push({ type: 'loop' });
    s.x = q.x; s.y = q.y; s.z = q.z;
    s.ang = q.a;
    s.vx = Math.cos(q.a) * s.v;
    s.vy = Math.sin(q.a) * s.v;
    s.spin = 0;
    if (q.style === 'crumble') {
      if (s.fall !== s.strip) { s.fall = s.strip; s.fallAt = s.t; this.events.push({ type: 'crumble', strip: s.strip }); }
      if (this.fallen(s.strip) > s.s) return this.leave(0);
    }
    const off = s.s >= strip.len;
    // on top of a bump or a loop the road can fall away faster than the bike does
    const hold = s.v * s.v * q.k + g * Math.cos(q.a);
    if (!inTube && s.want > 0 && Math.cos(q.a) > 0.2) return this.jump(q.a);
    if (off || (!inTube && hold < 0)) this.leave(q.loop);
  }
  private jump(a: number) {
    const s = this.st;
    s.vx -= Math.sin(a) * JUMP * 0.4;
    s.vy = Math.max(s.vy, 0) + JUMP * (0.6 + 0.4 * Math.cos(a));
    s.want = 0;
    this.leave(0);
    s.jumped = true;
    this.events.push({ type: 'jump' });
  }
  private leave(loop: number) {
    const s = this.st;
    if (s.tube) { s.tube = false; this.events.push({ type: 'tube', on: false }); }
    s.mode = 'air';
    s.air = 0;
    s.turned = 0;
    s.offLoop = loop;
    s.coyote = 0.12;
    s.jumped = false;
    // keep turning a little the way the road was turning
    s.spin = loop ? 1.5 : 0;
  }

  private rocket(inp: Input) {
    const s = this.st;
    const j = this.track.jets[s.jet];
    s.air += DT;
    s.vx += (20.5 - s.vx) * Math.min(1, DT * 3);
    s.vy = Math.max(-11, Math.min(11, s.vy + (inp.go || inp.jump ? 38 : -30) * DT));
    s.x += s.vx * DT;
    s.y += s.vy * DT;
    // it lifts you up to the road at the end
    const low = Math.max(JET_LOW, j.land + 1.2 - Math.max(0, j.x1 - 4 - s.x) * 0.5);
    if (s.y < low) { s.y = low; s.vy = Math.max(0, s.vy); }
    if (s.y > JET_TOP) { s.y = JET_TOP; s.vy = Math.min(0, s.vy); }
    s.spin = 0;
    s.ang += (s.vy * 0.035 - s.ang) * Math.min(1, DT * 8);
    if (s.x < j.x1) return;
    s.jet = -1;
    s.turned = s.air = 0;
    this.events.push({ type: 'jet', on: false });
  }

  private fly(inp: Input) {
    const s = this.st;
    if (s.jet >= 0) return this.rocket(inp);
    // the sea holds you up
    const g = this.track.gravity * (s.y < -2 ? 0.5 : 1);
    s.air += DT;
    s.coyote -= DT;
    if (s.want > 0 && s.coyote > 0 && !s.jumped && !s.offLoop) {
      s.vy = Math.max(s.vy, 0) + JUMP;
      s.jumped = true;
      s.want = 0;
      this.events.push({ type: 'jump' });
    }
    s.vy -= g * DT;
    // a little push in the air helps a slow jump
    if (inp.go && s.vx < this.stats.speed) s.vx += 7 * DT;
    if (inp.brake && s.vx > 5) s.vx -= 9 * DT;
    const spinMax = 8.3 * this.stats.spin;
    if (inp.flip && !s.offLoop) s.spin += (inp.flip * spinMax - s.spin) * Math.min(1, DT * 9);
    else if (!s.offLoop) {
      // levels out by itself, towards the way it is flying
      const want = Math.max(-0.6, Math.min(0.45, Math.atan2(s.vy, Math.max(6, s.vx)) * 0.8));
      const d = wrap(want - s.ang);
      s.spin += (Math.max(-5, Math.min(5, d * 6)) - s.spin) * Math.min(1, DT * 10);
    }
    s.ang += s.spin * DT;
    s.turned += s.spin * DT;
    const px = s.x;
    const py = s.y;
    s.x += s.vx * DT;
    s.y += s.vy * DT;

    for (const m of this.track.mouths) {
      if (px >= m.x || s.x < m.x) continue;
      if (s.y < m.y - 1) return this.crash('wall');
      if (s.y > m.y + TUBE_R * 2 + 1.2) return this.crash('tube');
      return this.land(m.strip, m.s, Math.max(0, Math.min(TUBE_R, s.y - m.y)));
    }
    for (let i = 0; i < this.track.strips.length; i++) {
      const p = this.track.strips[i].pts[0];
      if (px >= p.x || s.x < p.x || p.style === 'tube' || this.fallen(i) > 0) continue;
      if (s.y < p.y - 0.9) return this.crash('wall');
      if (s.y < p.y) return this.land(i, 0, 0);
    }
    const c0 = Math.floor(s.x / CELL);
    for (let c = c0 - 1; c <= c0 + 1; c++) for (const e of this.grid.get(c) ?? []) {
      const a = this.track.strips[e.strip].pts[e.i];
      const b = this.track.strips[e.strip].pts[e.i + 1];
      if (a.loop !== 0 && a.loop !== s.offLoop) continue;
      if (a.style === 'crumble' && this.fallen(e.strip) > e.i * STEP) continue;
      const tx = (b.x - a.x) / STEP;
      const ty = (b.y - a.y) / STEP;
      if (s.vx * -ty + s.vy * tx >= 0) continue;
      const before = (px - a.x) * -ty + (py - a.y) * tx;
      const after = (s.x - a.x) * -ty + (s.y - a.y) * tx;
      if (before < -0.06 || after > 0) continue;
      const along = (s.x - a.x) * tx + (s.y - a.y) * ty;
      if (along < -0.02 || along > STEP + 0.02) continue;
      if (s.offLoop && s.air < 0.05) continue;
      if (Math.abs(wrap(s.ang - a.a)) > 1.25) return this.crash('landing');
      return this.land(e.strip, e.i * STEP + along, 0);
    }
    // sideways: line up with whatever road is ahead
    const p = this.below(s.x + 3, s.y + 5);
    if (p && !s.offLoop) s.z += (p.z - s.z) * Math.min(1, DT * 4);
    if (s.y < 0 && !this.inSea()) return this.crash('water');
    if (s.y < -17) return this.crash('water');
    for (const k of this.track.skies) if (s.x > k.x0 && s.x < k.x1 && s.y < k.y - 11) return this.crash('fall');
  }
  private land(strip: number, at: number, lift: number) {
    const s = this.st;
    const p = this.pt(strip, at);
    const v = s.vx * Math.cos(p.a) + s.vy * Math.sin(p.a);
    const hard = Math.max(0, s.vx * Math.sin(p.a) - s.vy * Math.cos(p.a));
    const flips = s.offLoop ? 0 : Math.floor(Math.abs(s.turned) / (Math.PI * 2) + 0.22);
    const clean = flips > 0 && Math.abs(wrap(s.ang - p.a)) < 0.3;
    this.events.push({ type: 'land', hard, flips, air: s.air, front: s.turned < 0, clean });
    s.big = false;
    if (p.style === 'cloud' && s.air > 0.2 && !s.braking) {
      // clouds are trampolines
      Object.assign(s, { y: p.y + 0.02, vy: launchUp({ vy: 13 }, this.track.gravity), vx: Math.max(s.vx, 15), air: 0, turned: 0, jumped: true, offLoop: 0 });
      this.events.push({ type: 'bounce', hard });
      return;
    }
    s.mode = 'ground';
    s.strip = strip;
    s.s = at;
    s.v = Math.max(v, s.vx * 0.8);
    if (flips) { s.boost = Math.max(s.boost, 0.8 + flips * 0.5 + (clean ? 0.6 : 0)); s.v += 3; }
    s.lift = lift;
    s.ang = p.a;
    s.z = lift ? s.z : p.z;
    s.offLoop = 0;
  }
  private crash(why: Crash) {
    this.st.mode = 'crash';
    this.events.push({ type: 'crash', why });
  }

  /** Everything the bike can touch. */
  private touch(x0: number) {
    const s = this.st;
    const c = Math.cos(s.ang);
    const n = Math.sin(s.ang);
    if (s.mode !== 'done') for (const [i, h] of this.track.hazards.entries()) {
      if (Math.abs(h.x - s.x) > 8) continue;
      if (this.collect && s.x > h.x + 3 && this.near.delete(i)) this.events.push({ type: 'close' });
      const p = hazardAt(h, s.t);
      if (!p.on) continue;
      if (h.kind === 'crush') {
        if (Math.abs(h.x - s.x) < h.r && s.y > h.y - 1 && s.y + 1.5 > p.y && s.y < p.y + 3) return this.crash('crush');
        continue;
      }
      if (h.kind === 'fire') {
        if (Math.abs(h.x - s.x) < 1.2 && s.y < h.y + 5) return this.crash('fire');
        continue;
      }
      // two wheels and the rider, as circles
      for (const [bx, by, br] of BODY) {
        const dx = s.x + bx * c - by * n - p.x;
        const dy = s.y + bx * n + by * c - p.y;
        const r = br + h.r * 0.9;
        if (this.collect && x0 < s.x && dx * dx + dy * dy < (r + 0.35) ** 2) this.near.add(i);
        if (dx * dx + dy * dy < r * r) return this.crash(h.kind === 'shark' || h.kind === 'biter' || h.kind === 'swim' ? 'eaten' : h.kind === 'mine' ? 'mine' : 'blade');
      }
    }
    if (s.mode === 'ground' && s.v > 0) {
      for (const b of this.track.boosts) if (b.strip === s.strip && Math.abs(b.s + 1 - s.s) < 1.4 && s.boost < 1.2) {
        s.boost = 1.6;
        s.v = Math.max(s.v, this.stats.speed + 9);
        this.events.push({ type: 'boost' });
      }
      for (const b of this.track.springs) if (b.strip === s.strip && Math.abs(b.s - s.s) < 0.9) {
        s.vy = 19;
        s.vx = Math.max(s.vx, 16);
        this.leave(0);
        s.jumped = true;
        this.events.push({ type: 'spring' });
        break;
      }
    }
    this.track.checks.forEach((k, i) => {
      if (i > s.check && x0 < k.x && s.x >= k.x) { s.check = i; this.events.push({ type: 'check', i }); }
    });
    this.track.crates.forEach((k, i) => {
      if (s.smashed & (1 << i) || Math.abs(k.x - s.x) > 1.3 || s.y > k.y + 2.2 || s.y < k.y - 1) return;
      s.smashed |= 1 << i;
      s.v *= 0.96;
      this.events.push({ type: 'crates', i });
    });
    if (this.collect) {
      this.track.rings.forEach((k, i) => {
        if (this.through[i] || x0 >= k.x || s.x < k.x || Math.abs(k.y - s.y - 0.9) > 2.6) return;
        this.through[i] = true;
        this.events.push({ type: 'ring', i });
      });
      const cx = s.x - n;
      const cy = s.y + c + s.lift;
      this.track.coins.forEach((k, i) => {
        if (this.got[i] || Math.abs(k.x - cx) > 1.7 || Math.abs(k.y - cy) > 1.7) return;
        this.got[i] = true;
        this.events.push({ type: 'coin', i });
      });
    }
    if (s.mode === 'ground' && s.x >= this.track.finish.x && s.strip === this.track.finish.strip) {
      s.mode = 'done';
      this.events.push({ type: 'finish' });
    }
  }
}
export const CANNON_TILT = Math.atan2(CANNON.vy, CANNON.vx);
export const BOULDER_R = 2.1;
const BODY = [[-0.85, 0.42, 0.34], [0.85, 0.42, 0.34], [0, 1.1, 0.55]] as const;

export function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

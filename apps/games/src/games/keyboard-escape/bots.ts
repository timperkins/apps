// Keyboard Escape's computer players: 17 to 20 in the training room (28 to 33 when there is no school), looking at the shop, the signs and each other, and going through
// the START arch. Some of those really run the course; the others only have a look. The player whose room it is moves them
// and tells friends where they are, so everybody sees the same people. No DOM.
import { randomCharacter, type Character } from '../../hub/character';
import { Crowd, type Place } from '../../hub/crowd';
import { PEOPLE } from '../../hub/people';
import { fresh, LOBBY, metersOf, needFor, Sim } from './sim';
import { crushY, slideX, spikeUp, spinAngle, type Block } from './world';

/** Somebody careful: looks at the next key, waits for traps, jumps at the edge. Call it before every step. */
export function careful() {
  let goal: Block | null = null;
  return function play(s: Sim, run: boolean) {
    const st = s.stage(s.at), flat = [...st.blocks, ...s.stage(s.at + 1).blocks].sort((a, b) => a.d - b.d);
    const i = flat.findIndex((b) => s.d <= b.d + b.l / 2 + 0.2), here = flat[i] as Block, next = flat[i + 1];
    const edge = here.d + here.l / 2, gap = next.d - next.l / 2 - edge, v = metersOf(s.points) * s.boost.speed, nx = (t: number) => slideX(next, t);
    if (goal?.k === 'tramp' && !s.ground && s.vy > 11) goal = flat[flat.indexOf(goal) + 1];
    s.in.run = run || !!st.chase; s.in.d = 1; s.in.x = 0;
    const aim = s.ground ? (gap > 0.1 && s.d > here.d - 0.5 ? Math.max(here.x - here.w / 2 + 0.3, Math.min(here.x + here.w / 2 - 0.3, nx(s.t + 0.5))) : s.x) : goal ? slideX(goal, s.t + 0.1) : s.x, dx = aim - s.x; if (Math.abs(dx) > 0.3 && !(s.ground && here.k === 'floor')) s.in.x = Math.sign(dx) * Math.min(1, Math.abs(dx));
    if (s.ground) {
      if (here.k === 'slide') s.in.x = 0;
      if (gap > 0.1 && here.k !== 'tramp' && s.d > edge - 0.9) {
        const fly = 0.45 + gap / v * 0.3, off = Math.abs(nx(s.t + fly) - s.x), far = here.k === 'slide' || next.k === 'slide' ? next.w / 2 - 0.3 : next.w / 2 + 1.6;
        if (off < far) { s.jump(); goal = next; } else s.in.d = s.d > edge - 0.5 ? -0.3 : 0;
      }
    } else if (goal && s.d > goal.d - goal.l / 2 + Math.min(0.5, goal.l * 0.25)) s.in.d = 0;
    for (const c of st.crush) if (s.d < c.d - c.l / 2 && s.d > c.d - c.l / 2 - 1.8) { for (let t = 0; t < (c.l + 2.4) / v + 0.15; t += 0.04) if (crushY(c, s.t + t) < 4) { s.in.d = 0; break; } }
    for (const p of st.spin) { const a = spinAngle(p, s.t + 0.12), dd = s.d - p.d; if (Math.hypot(s.x, dd) < 6.3 && s.ground && Math.abs(s.x * Math.sin(a) - dd * Math.cos(a)) < 1.3) { s.jump(); goal = s.d > edge - 5 ? next : null; } if (Math.abs(s.x - 3) > 0.4 && (s.d > p.d - 11)) s.in.x = Math.sign(3 - s.x); if (s.x < 2 && s.d > p.d - 7 && s.d < p.d) s.in.d = 0; }
    for (const p of st.spikes) if (s.d < p.d - p.l / 2 && s.d > p.d - p.l / 2 - 1.6 && s.x * p.side >= 0) { const T = (p.l + 1.8) / v; if (spikeUp(p, s.t) > 0.1 || spikeUp(p, s.t + T) > 0.5) s.in.d = 0; }
    if (st.spikes.length && Math.abs(s.x) < 1) s.in.x = 1;
  };
}

/** The same picture on every device. */
const random = (seed: number) => { let a = seed * 7919 + 17; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; };
const faces = new Map<number, Character>();
const face = (seed: number) => { let c = faces.get(seed); if (!c) { c = randomCharacter(random(seed)); if (faces.size > 300) faces.clear(); faces.set(seed, c); } return c; };

export interface Seen { id: number; name: string; char: Character; x: number; y: number; d: number; f: number; v: number; g: number }
interface Runner { id: number; name: string; look: number; sim: Sim; play: (s: Sim, run: boolean) => void; quick: boolean; until: number; outs: number; time: number }
/** Running costs work, so only a few do it at once. */
const RUNNERS = 4, N = 9;
/** Ids from here on are the crowd, not friends. */
export const FIRST = 1000;
/** Things in the training room to walk around: x, d, how far. */
const THINGS = [[LOBBY.shop.x, LOBBY.shop.d + 2.6, 2.4], [LOBBY.speeds.x, LOBBY.speeds.d + 2.2, 1.9], [LOBBY.mill.x, LOBBY.mill.d, 3], [LOBBY.tramp.x, LOBBY.tramp.d, 3.3]];

const SIGHTS: Place[] = [
  { x: LOBBY.shop.x, y: LOBBY.shop.d + 2.6, r: 4.6, from: [-2.4, -0.7], kind: 'shop' }, { x: LOBBY.speeds.x, y: LOBBY.speeds.d + 2.2, r: 4, from: [-2.4, -0.7] },
  { x: LOBBY.mill.x, y: LOBBY.mill.d, r: 4.2 }, { x: LOBBY.tramp.x, y: LOBBY.tramp.d, r: 4.4 }, { x: 0, y: 0, r: 7, from: [-2.5, -0.6] },
];
const clear = (x: number, d: number) => Math.abs(x) < 20.5 && d > -57.5 && d < -2.5 && THINGS.every((o) => Math.hypot(o[0] - x, o[1] - d) > o[2] + 0.3);

export class Crew {
  runners: Runner[] = []; started = 0; private next = FIRST; private t = 0; private turn = new Map<number, number>();
  /** What the host said, when this isn't the host. */
  private told: number[] = []; private was: Map<number, number[]> = new Map(); private gap = 0.2; private age = 99;
  crowd: Crowd<number> = new Crowd<number>({
    near: 0.5, gap: 1.1, id: () => this.next++, look: () => Math.floor(Math.random() * 10000), names: () => this.runners.map((r) => r.name),
    spot: () => { for (;;) { const x = (Math.random() - 0.5) * 40, d = -57 + Math.random() * 53; if (THINGS.every((o) => Math.hypot(o[0] - x, o[1] - d) > o[2] + 0.6)) return [x, d]; } },
    places: () => SIGHTS, free: clear,
    door: () => [LOBBY.spawn.x + (Math.random() - 0.5) * 8, LOBBY.spawn.d - Math.random() * 5],
    gates: () => [{ x: 0, y: -1.3, r: 2 }, { x: LOBBY.shop.x, y: LOBBY.shop.d - 0.8, r: 1.4 }, { x: LOBBY.speeds.x, y: LOBBY.speeds.d - 0.8, r: 1.2 }],
    enter: (w, i) => {
      if (i || !w.joins || this.runners.length >= RUNNERS) return 'stay';
      const sim = new Sim(fresh()); sim.t = this.t; sim.x = w.x; sim.d = w.y; this.started++;
      this.runners.push({ id: w.id, name: w.name, look: w.look, sim, play: careful(), quick: Math.random() < 0.6, until: 2 + Math.floor(Math.random() * 9), outs: 0, time: 0 }); return 'gone';
    },
    left: (w) => { this.turn.delete(w.id); },
  });

  /** t: your own clock, so their moving keys are where yours are. */
  walk(dt: number, t: number) {
    this.t = t; this.age += dt; this.crowd.step(dt);
    for (const w of this.crowd.list) {
      if (w.face && !w.dx && !w.dy) this.turn.set(w.id, Math.atan2(w.face.x - w.x, w.y - w.face.y));
      if (!w.dx && !w.dy) continue; const v = 4 + (w.id % 5) * 0.5;
      w.x += w.dx * v * dt; w.y += w.dy * v * dt; this.turn.set(w.id, Math.atan2(w.dx, -w.dy));
      // around things: pushed out, and a little sideways so nobody gets stuck in front
      for (const [x, d, r] of THINGS) { const a = w.x - x, b = w.y - d, l = Math.hypot(a, b) || 1; if (l < r) { const side = w.dx * b - w.dy * a > 0 ? 1 : -1; w.x = x + (a / l) * r + (b / l) * side * v * dt * 0.7; w.y = d + (b / l) * r - (a / l) * side * v * dt * 0.7; } }
    }
  }
  run(dt: number) {
    for (const r of [...this.runners]) {
      const s = r.sim; r.time += dt; let done = r.time > 400;
      for (let left = dt; left > 0.0001; left -= 1 / 60) {
        if (s.at) { const chase = !!s.stage(s.at).chase; s.save.max = Math.max(165, needFor(s.at)); s.slot = chase ? -1 : 2; s.save.slots[2] = 140; if (s.out <= 0) r.play(s, r.quick); } else { s.in.d = 1; s.in.x = 0; s.in.run = false; }
        s.step(Math.min(left, 1 / 60));
      }
      // they stop after a fall, like somebody who goes home
      for (const e of s.events.splice(0)) if (e.k === 'out' && (++r.outs > 3 || s.at > r.until)) done = true; else if (e.k === 'home') done = true;
      if (done || s.at > 60) this.runners.splice(this.runners.indexOf(r), 1);
    }
  }

  /** Everybody as numbers, for friends. */
  pack(): number[] {
    const o: number[] = [], put = (id: number, name: string, look: number, x: number, y: number, d: number, f: number, v: number, g: number) => o.push(id, Math.max(0, PEOPLE.indexOf(name)), look, Math.round(x * 20), Math.round(y * 20), Math.round(d * 20), Math.round(f * 20), Math.round(v * 10), g);
    for (const w of this.crowd.list) put(w.id, w.name, w.look, w.x, 0, w.y, this.turn.get(w.id) ?? (w.id % 6), w.dx || w.dy ? 4.5 : 0, 1);
    for (const { id, name, look, sim: s } of this.runners) if (s.out <= 0) put(id, name, look, s.x, s.y, s.d, s.face, s.moving, s.ground ? 1 : 0);
    return o;
  }
  /** Where the host says everybody is. gap: seconds between messages. */
  hear(m: unknown, gap: number) {
    if (!Array.isArray(m) || m.length % N || m.length > N * 45 || !m.every(Number.isFinite)) return;
    const now = new Map<number, number[]>(); for (let i = 0; i < this.told.length; i += N) now.set(this.told[i], this.told.slice(i, i + N)); this.was = now; this.told = m; this.age = 0; this.gap = gap;
  }
  /** Everybody to draw: what the host said, or your own when nobody says anything. */
  seen(own = false): Seen[] {
    const heard = !own && this.age < 3, m = heard ? this.told : this.pack(), out: Seen[] = [], k = heard ? Math.min(1, this.age / this.gap) : 1;
    for (let i = 0; i < m.length; i += N) {
      const a = m.slice(i, i + N), b = heard ? this.was.get(a[0]) : undefined, at = (j: number) => (b && Math.abs(b[5] - a[5]) < 600 ? b[j] + (a[j] - b[j]) * k : a[j]) / 20;
      out.push({ id: FIRST + a[0], name: PEOPLE[a[1]] ?? PEOPLE[0], char: face(a[2]), x: at(3), y: at(4), d: at(5), f: a[6] / 20, v: a[7] / 10, g: a[8] });
    }
    return out;
  }
}

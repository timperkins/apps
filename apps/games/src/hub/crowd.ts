// Tim: "there should always be bots wandering around in all games that are multiplayer ... they enter portals (but some don't
// actually join that round)", and on his next page: "add 17-20 bots all the time, on days with no school 28-33" and "all
// bots should look real: pause near shops sometimes, not wandering or sus stuff like that". So nobody just walks to
// nowhere: they go to look at something (the shop, a sign, a statue), stand with somebody for a chat, have a practice
// fight, or go to a portal. This decides who goes where and who fights whom. The game moves them, draws them, and says
// what happens at a portal. No DOM, so it runs in the headless checks too.
import { personName } from './people';
import { crowdToday } from './school';

export interface Gate { x: number; y: number; r: number }
/** Something to walk up to and look at. */
export interface Place {
  x: number; y: number;
  /** How far away they stand, and from which side (angles; left out: any side). */
  r: number; from?: [number, number];
  /** 'shop' gets the most visitors and the longest looks. 'ring' is where people practice fighting. */
  kind?: 'shop' | 'look' | 'ring';
}
export interface Walker<L> {
  id: number; name: string; look: L;
  x: number; y: number;
  /** Which way to go this moment, 0 to 1 long. */
  dx: number; dy: number;
  /** What they look at while they stand still. */
  face: { x: number; y: number } | null;
  /** Goes into the round when it's their turn. The others only look. */
  joins: boolean;
  /** The portal they're heading for, or standing in (-1: something else). */
  gate: number; inside: boolean;
  /** The place they're at or on their way to, and who they are chatting with. */
  place: Place | null; pal: number;
  /** Who they're fighting (-1: nobody), until when, and until when they're knocked out (0: they're not). */
  foe: number; foeUntil: number; down: number;
  tx: number; ty: number; going: boolean; wait: number; stuck: number; best: number;
}
export interface CrowdOpts<L> {
  size?: number;
  id(): number;
  look(): L;
  /** Names already taken in this game. */
  names(): Iterable<string>;
  /** Somewhere open to stand. */
  spot(w: Walker<L> | null): [number, number];
  /** Where somebody who just came in appears. */
  door(): [number, number];
  gates(w: Walker<L>): Gate[];
  /** What there is to look at from where they are. */
  places?(w: Walker<L>): Place[];
  /** Can somebody stand here? */
  free?(x: number, y: number): boolean;
  /** Somebody got to a portal. 'gone': they went through (or joined), 'stay': they stand in it for a while. */
  enter(w: Walker<L>, gate: number): 'gone' | 'stay';
  /** A portal everyone is hurrying to because its round starts soon (-1 for none). */
  hot?(): number;
  born?(w: Walker<L>): void;
  left?(w: Walker<L>): void;
  /** Back on their feet at the door after being knocked out. */
  up?(w: Walker<L>): void;
  /** Where somebody who isn't a stroller stands, to fight back. Null when they're gone or knocked out. */
  who?(id: number): { x: number; y: number } | null;
  /** How far apart two people fight. */
  reach?: number;
  /** How close counts as being there. */
  near: number;
  /** How far apart two people stand (1.5 times `near` if left out). */
  gap?: number;
}

export class Crowd<L> {
  list: Walker<L>[] = [];
  /** People who went away a while ago come back now and then, as the same person. */
  private away: { name: string; look: L; at: number }[] = [];
  private time = 0;
  readonly size: number;
  private gap: number;

  constructor(private o: CrowdOpts<L>) {
    this.size = o.size ?? crowdToday(); this.gap = o.gap ?? o.near * 1.5;
    while (this.list.length < this.size) this.come(o.spot(null));
  }

  private come(at: [number, number], not = '') {
    const names = new Set([not, ...this.o.names(), ...this.list.map((w) => w.name)]);
    const i = Math.random() < 0.6 ? this.away.findIndex((a) => this.time - a.at > 15 && !names.has(a.name)) : -1;
    const who = i >= 0 ? this.away.splice(i, 1)[0] : { name: personName(names), look: this.o.look() };
    const w: Walker<L> = {
      id: this.o.id(), name: who.name, look: who.look, x: at[0], y: at[1], dx: 0, dy: 0, face: null, joins: Math.random() < 0.6, gate: -1, inside: false,
      place: null, pal: -1, foe: -1, foeUntil: 0, down: 0, tx: at[0], ty: at[1], going: false, wait: this.time + Math.random() * 2, stuck: 0, best: Infinity,
    };
    this.list.push(w);
    this.o.born?.(w);
  }

  /** Somebody leaves the lobby. Someone else walks in, so there are always as many. */
  drop(w: Walker<L>) {
    const i = this.list.indexOf(w);
    if (i < 0) return;
    this.list.splice(i, 1);
    this.away.push({ name: w.name, look: w.look, at: this.time });
    if (this.away.length > 30) this.away.shift();
    this.o.left?.(w);
    this.come(this.o.door(), w.name);
  }

  /** The ones standing in this portal who really join. */
  ready(gate: number) { return this.list.filter((w) => w.inside && w.gate === gate && w.joins && !w.down); }

  /** Off to do something else. */
  stroll(w: Walker<L>, wait = 0) { w.gate = -1; w.inside = false; w.going = false; w.place = null; w.pal = -1; w.dx = w.dy = 0; w.wait = this.time + wait; }

  /** Somebody hit them: they fight back for a while. Nobody starts a fight with a person. */
  provoke(w: Walker<L>, by: number, secs = 4) {
    if (w.down || by === w.id) return;
    this.stroll(w, 0);
    w.foe = by; w.foeUntil = this.time + secs; w.face = null;
  }
  /** Knocked out: they lie there, then walk in again through the door. */
  knock(w: Walker<L>, secs = 2.5) { if (w.down) return; this.stroll(w); w.foe = -1; w.down = this.time + secs; }

  private at(id: number) { const w = this.list.find((q) => q.id === id); return w ? (w.down ? null : w) : this.o.who?.(id) ?? null; }

  /** Somewhere around a place where nobody else stands. */
  private beside(w: Walker<L>, p: Place): [number, number] | null {
    const [a0, a1] = p.from ?? [0, Math.PI * 2], others = this.list.filter((q) => q !== w);
    let best: [number, number] | null = null, room = this.gap;
    for (let i = 0; i < 9; i++) {
      const a = a0 + Math.random() * (a1 - a0), r = p.r * (0.9 + Math.random() * 0.35), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (this.o.free && !this.o.free(x, y)) continue;
      const d = Math.min(...others.map((q) => Math.hypot(q.tx - x, q.ty - y)), this.gap * 3);
      if (d > room) { room = d; best = [x, y]; }
    }
    return best;
  }

  private to(w: Walker<L>, x: number, y: number) { w.tx = x; w.ty = y; w.going = true; w.best = Infinity; w.stuck = 0; }

  private pick(w: Walker<L>) {
    const gates = this.o.gates(w), hot = this.o.hot?.() ?? -1, was = w.place;
    w.place = null; w.pal = -1; w.face = null;
    w.gate = hot >= 0 && gates[hot] && Math.random() < 0.5 ? hot : gates.length && Math.random() < 0.16 ? Math.floor(Math.random() * gates.length) : -1;
    if (w.gate >= 0) {
      const g = gates[w.gate], a = Math.random() * Math.PI * 2, r = Math.random() * g.r * 0.6;
      return this.to(w, g.x + Math.cos(a) * r, g.y + Math.sin(a) * r);
    }
    // a chat with somebody who is standing still close by
    if (Math.random() < 0.35) {
      const far = this.o.near * 30, pals = this.list.filter((q) => q !== w && !q.going && !q.down && !q.inside && q.foe < 0 && q.pal < 0 && Math.hypot(q.x - w.x, q.y - w.y) < far && this.time < q.wait);
      const pal = pals[Math.floor(Math.random() * pals.length)], at = pal && this.beside(w, { x: pal.x, y: pal.y, r: Math.max(this.o.near * 3.4, this.gap * 1.15) });
      if (at) { w.pal = pal.id; pal.pal = w.id; pal.wait = Math.max(pal.wait, this.time + 7); return this.to(w, at[0], at[1]); }
    }
    const places = (this.o.places?.(w) ?? []).filter((p) => p !== was), shops = places.filter((p) => p.kind === 'shop'), from = shops.length && Math.random() < 0.35 ? shops : places;
    for (let i = 0; i < 4 && from.length; i++) {
      const p = from[Math.floor(Math.random() * from.length)], at = this.beside(w, p);
      if (at) { w.place = p; return this.to(w, at[0], at[1]); }
    }
    this.to(w, ...this.o.spot(w));
  }

  /** Got there: look at it for a bit. */
  private arrive(w: Walker<L>) {
    w.dx = w.dy = 0; w.going = false;
    if (w.gate >= 0) {
      w.inside = true; w.wait = this.time + 1.5 + Math.random() * 3.5;
      if (this.o.enter(w, w.gate) === 'gone') this.drop(w);
      return;
    }
    const pal = w.pal >= 0 ? this.list.find((q) => q.id === w.pal) : null;
    if (pal && !pal.going && !pal.down && pal.foe < 0) {
      const t = this.time + 3 + Math.random() * 5;
      w.wait = t; pal.wait = Math.max(pal.wait, t + Math.random()); w.face = pal; pal.face = w;
      return;
    }
    w.pal = -1;
    const p = w.place;
    w.face = p ? { x: p.x, y: p.y } : null;
    w.wait = this.time + (p?.kind === 'shop' ? 3 + Math.random() * 6 : p ? 2 + Math.random() * 4.5 : 1 + Math.random() * 2);
    if (p?.kind !== 'ring') return;
    // somebody else in the ring without anyone to fight?
    w.wait = this.time + 6;
    const q = this.list.find((v) => v !== w && v.place === p && !v.going && !v.down && v.foe < 0);
    if (!q) return;
    const until = this.time + 6 + Math.random() * 5;
    w.foe = q.id; q.foe = w.id; w.foeUntil = q.foeUntil = until;
  }

  /** Steps closer, backs off and circles a little. */
  private fight(w: Walker<L>) {
    const f = this.time < w.foeUntil ? this.at(w.foe) : null, reach = this.o.reach ?? this.o.near * 4;
    const x = f ? f.x - w.x : 0, y = f ? f.y - w.y : 0, d = Math.hypot(x, y) || 1;
    if (!f || d > reach * 6) { w.foe = -1; return this.stroll(w, 0.4 + Math.random()); }
    w.face = { x: f.x, y: f.y };
    const way = d > reach * 1.1 ? 1 : d < reach * 0.6 ? -0.7 : 0, side = Math.sin(this.time * 1.3 + w.id) * 0.5;
    w.dx = (x / d) * way - (y / d) * side; w.dy = (y / d) * way + (x / d) * side;
  }

  /** Before the game moves everyone: sets dx and dy. */
  step(dt: number) {
    this.time += dt;
    for (const w of [...this.list]) {
      if (w.down) {
        w.dx = w.dy = 0;
        if (this.time < w.down) continue;
        w.down = 0; [w.x, w.y] = this.o.door(); this.stroll(w, 0.3);
        this.o.up?.(w);
        continue;
      }
      if (w.foe >= 0) { this.fight(w); continue; }
      if (!w.going) {
        if (this.time < w.wait) { w.dx = w.dy = 0; continue; }
        w.inside = false;
        this.pick(w);
      }
      const x = w.tx - w.x, y = w.ty - w.y, d = Math.hypot(x, y);
      if (d < this.o.near) { this.arrive(w); continue; }
      // not getting any closer (a wall, a pillar)? Do something else
      if (d < w.best - this.o.near * 0.25) { w.best = d; w.stuck = 0; } else if ((w.stuck += dt) > 1.2) { this.stroll(w); continue; }
      w.dx = x / d; w.dy = y / d;
    }
  }
}

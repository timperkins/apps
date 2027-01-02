// Tim: "there should always be 20 bots wandering around in all games that are multiplayer ... they enter portals (but
// some don't actually join that round)". This decides who walks where in a lobby with portals. The game moves them,
// draws them, and says what happens at a portal. No DOM, so it runs in the headless checks too.
import { personName } from './people';

export const CROWD = 20;

export interface Gate { x: number; y: number; r: number }
export interface Walker<L> {
  id: number; name: string; look: L;
  x: number; y: number;
  /** Which way to go this moment, 0 to 1 long. */
  dx: number; dy: number;
  /** Goes into the round when it's their turn. The others only look. */
  joins: boolean;
  /** The portal they're heading for, or standing in (-1: just strolling). */
  gate: number; inside: boolean;
  tx: number; ty: number; going: boolean; wait: number; stuck: number; best: number;
}
export interface CrowdOpts<L> {
  size?: number;
  id(): number;
  look(): L;
  /** Names already taken in this game. */
  names(): Iterable<string>;
  /** Somewhere to stroll to. */
  spot(w: Walker<L> | null): [number, number];
  /** Where somebody who just came in appears. */
  door(): [number, number];
  gates(w: Walker<L>): Gate[];
  /** Somebody got to a portal. 'gone': they went through (or joined), 'stay': they stand in it for a while. */
  enter(w: Walker<L>, gate: number): 'gone' | 'stay';
  /** A portal everyone is hurrying to because its round starts soon (-1 for none). */
  hot?(): number;
  born?(w: Walker<L>): void;
  left?(w: Walker<L>): void;
  /** How close counts as being there, and how far apart two people like to stand. */
  near: number;
}

export class Crowd<L> {
  list: Walker<L>[] = [];
  /** People who went away a while ago come back now and then, as the same person. */
  private away: { name: string; look: L; at: number }[] = [];
  private time = 0;

  constructor(private o: CrowdOpts<L>) { while (this.list.length < this.size) this.come(o.spot(null)); }
  get size() { return this.o.size ?? CROWD; }

  private come(at: [number, number], not = '') {
    const names = new Set([not, ...this.o.names(), ...this.list.map((w) => w.name)]);
    const i = Math.random() < 0.6 ? this.away.findIndex((a) => this.time - a.at > 15 && !names.has(a.name)) : -1;
    const who = i >= 0 ? this.away.splice(i, 1)[0] : { name: personName(names), look: this.o.look() };
    const w: Walker<L> = { id: this.o.id(), name: who.name, look: who.look, x: at[0], y: at[1], dx: 0, dy: 0, joins: Math.random() < 0.6, gate: -1, inside: false, tx: at[0], ty: at[1], going: false, wait: this.time + Math.random() * 3, stuck: 0, best: Infinity };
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
  ready(gate: number) { return this.list.filter((w) => w.inside && w.gate === gate && w.joins); }

  /** Off to somewhere new. */
  stroll(w: Walker<L>, wait = 0) { w.gate = -1; w.inside = false; w.going = false; w.dx = w.dy = 0; w.wait = this.time + wait; }

  private pick(w: Walker<L>) {
    const gates = this.o.gates(w), hot = this.o.hot?.() ?? -1;
    w.gate = hot >= 0 && gates[hot] && Math.random() < 0.5 ? hot : gates.length && Math.random() < 0.16 ? Math.floor(Math.random() * gates.length) : -1;
    if (w.gate >= 0) {
      const g = gates[w.gate], a = Math.random() * Math.PI * 2, r = Math.random() * g.r * 0.6;
      w.tx = g.x + Math.cos(a) * r; w.ty = g.y + Math.sin(a) * r;
    } else [w.tx, w.ty] = this.o.spot(w);
    w.going = true; w.best = Infinity; w.stuck = 0;
  }

  /** Before the game moves everyone: sets dx and dy. */
  step(dt: number) {
    this.time += dt;
    for (const w of [...this.list]) {
      if (!w.going) {
        if (this.time < w.wait) continue;
        w.inside = false;
        this.pick(w);
      }
      const x = w.tx - w.x, y = w.ty - w.y, d = Math.hypot(x, y);
      if (d < this.o.near) {
        w.dx = w.dy = 0; w.going = false;
        if (w.gate < 0) w.wait = this.time + (Math.random() < 0.3 ? 0 : 0.5 + Math.random() * 4);
        else {
          w.inside = true; w.wait = this.time + 1.5 + Math.random() * 3.5;
          if (this.o.enter(w, w.gate) === 'gone') this.drop(w);
        }
        continue;
      }
      // not getting any closer (a wall, a pillar)? Go somewhere else
      if (d < w.best - this.o.near * 0.25) { w.best = d; w.stuck = 0; } else if ((w.stuck += dt) > 1.2) { this.stroll(w); w.dx = w.dy = 0; continue; }
      w.dx = x / d; w.dy = y / d;
    }
  }
}

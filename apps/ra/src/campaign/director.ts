// Runs a campaign mission while it is played: checks the objectives, fires
// the mission's triggers (messages, reinforcements, enemy waves), sends the
// enemy's waves at you and keeps them hunting, and says when you have won or
// lost. It only looks at the world through the World interface (IsoGame
// fits it), so the tests can run it on a stand-in.
import type { BotLevel } from '../v2/bot';
import type { Command } from '../v2/game';
import type { MissionSetup, Place, Troops } from '../v2/mission';
import { toScreen } from '../v2/stack';
import { isNaval, type UnitKind } from '../v2/combat';
import type { Action, Cond, Difficulty, Mission, Objective } from './types';

export interface WUnit {
  id: number;
  f: number;
  kind: string;
  x: number;
  y: number;
  dead?: boolean;
  moving: boolean;
  target?: unknown;
}
export interface WBuilding {
  id: number;
  f: number;
  kind: string;
  x: number;
  y: number;
  dead?: boolean;
  rise: number;
  sold?: boolean;
}
export interface World {
  me: number;
  readonly w: number; // the map's size on screen
  readonly h: number;
  units: readonly WUnit[];
  buildings: readonly WBuilding[];
  eco: { credits: number }[];
  spawnNear(list: Troops, f: number, sx: number, sy: number, spread?: number): { id: number }[];
  revealAt(sx: number, sy: number, r: number): void;
  exec(f: number, cmd: Command): void;
}

/** How an objective stands, for the objectives panel. */
export interface ObjectiveState {
  id: string;
  text: string;
  bonus: boolean;
  done: boolean;
}

export interface Stats {
  time: number; // seconds
  lost: number; // your units lost
  killed: number; // enemy units destroyed
  razed: number; // enemy buildings destroyed
  bonus: number; // bonus objectives done
  bonusOf: number;
}

export const FOE = 1;
// buildings that don't count towards destroying everything
const SPARE = new Set(['wall', 'derrick']);
// how near counts as "at" a place (screen pixels), unless a mission says
const NEAR = 110;

// ---------- Difficulty ----------

const SCALE: Record<Difficulty, number> = { easy: 0.6, normal: 1, hard: 1.4 };
const CASH: Record<Difficulty, number> = { easy: 1.5, normal: 1, hard: 0.8 };
const LEVELS: BotLevel[] = ['easy', 'normal', 'hard'];

/** A force made bigger or smaller for the difficulty (never below one of a kind). */
export function scaleTroops(t: Troops, d: Difficulty): Troops {
  return t.map(([k, n]) => [k, Math.max(1, Math.round(n * SCALE[d]))]);
}

/** A mission's start, with the enemy's forces and your credits set for the difficulty. */
export function scaledSetup(m: Mission, d: Difficulty): MissionSetup {
  const s = m.setup;
  return {
    ...s,
    credits: Math.round(s.credits * CASH[d]),
    foe: { ...s.foe, army: scaleTroops(s.foe.army, d) },
    outposts: s.outposts?.map((o) => ({ ...o, army: scaleTroops(o.army, d) })),
  };
}

/** The enemy computer player's level: the mission's, a step easier or harder. */
export function botLevel(m: Mission, d: Difficulty): BotLevel | null {
  if (!m.bot) return null;
  const i = LEVELS.indexOf(m.bot.level) + (d === 'easy' ? -1 : d === 'hard' ? 1 : 0);
  return LEVELS[Math.max(0, Math.min(2, i))];
}

// ---------- The director ----------

export class Director {
  t = 0; // seconds into the mission
  ended = false;
  private done = new Set<string>();
  private shown = new Set<string>();
  private fired = new Map<number, number>(); // trigger index: when it next may fire
  private spent = new Set<number>(); // triggers that won't fire again
  private tagged = new Map<string, Set<number>>(); // units a trigger with a tag sent in
  private hunters = new Set<number>(); // enemy units sent to attack you
  private had = new Set<string>(); // building kinds you have had
  private mine = new Set<number>(); // your units seen
  private theirs = new Set<number>(); // the enemy's units seen
  private theirB = new Set<number>(); // ...and buildings
  private killed = 0;
  private kinds = new Map<number, string>(); // the enemy's units seen, by kind
  private kills = new Map<string, number>(); // ...and how many of each kind destroyed
  private razed = 0;
  private lost = 0;
  private tick = 0;
  private huntT = 0;

  onSay: (who: string, text: string) => void = () => {};
  onObjectives: (list: ObjectiveState[]) => void = () => {};
  onEnd: (won: boolean, why: string, stats: Stats) => void = () => {};

  constructor(
    private world: World,
    readonly mission: Mission,
    readonly difficulty: Difficulty,
    private commander: string,
  ) {
    for (const o of mission.objectives) if (!o.hidden) this.shown.add(o.id);
  }

  /** The objectives you can see, and whether each is done. */
  objectives(): ObjectiveState[] {
    return this.mission.objectives.filter((o) => this.shown.has(o.id)).map((o) => ({ id: o.id, text: o.text, bonus: !!o.bonus, done: this.done.has(o.id) }));
  }

  stats(): Stats {
    const bonus = this.mission.objectives.filter((o) => o.bonus);
    return { time: this.t, lost: this.lost, killed: this.killed, razed: this.razed, bonus: bonus.filter((o) => this.done.has(o.id)).length, bonusOf: bonus.length };
  }

  /** The first briefing line and objectives, once the world is ready. */
  begin(): void {
    this.count();
    this.onObjectives(this.objectives());
  }

  update(dt: number): void {
    if (this.ended) return;
    this.t += dt;
    if ((this.tick -= dt) > 0) return;
    this.tick = 0.25;
    this.count();
    this.hunt(dt);
    this.runTriggers();
    if (this.ended) return;
    this.checkObjectives();
    if (this.ended) return;
    // lost?
    const lose = [{ k: 'wiped' } as Cond, ...(this.mission.lose ?? [])].find((c) => this.test(c));
    if (lose) return this.end(false, lose.k === 'wiped' ? 'You have nothing left.' : this.loseText(lose));
    // won?
    if (this.mission.objectives.every((o) => o.bonus || this.done.has(o.id))) this.end(true, 'Every objective is done.');
  }

  private loseText(c: Cond): string {
    if (c.k === 'lost') return 'You lost what you were sent to keep.';
    if (c.k === 'time') return 'You ran out of time.';
    return 'The mission failed.';
  }

  private end(won: boolean, why: string): void {
    this.ended = true;
    this.onEnd(won, why, this.stats());
  }

  // ---------- Counting what is lost and destroyed ----------

  private count(): void {
    const w = this.world;
    const aliveMine = new Set<number>();
    const aliveTheirs = new Set<number>();
    for (const u of w.units) {
      if (u.dead) continue;
      if (u.f === w.me) {
        aliveMine.add(u.id);
        this.mine.add(u.id);
      } else if (u.f === FOE) {
        aliveTheirs.add(u.id);
        this.theirs.add(u.id);
        this.kinds.set(u.id, u.kind);
      }
    }
    // (riders in a transport aren't in the world's list, so a unit only counts
    // as gone once it has been gone a while: see gone())
    this.lost += this.gone(this.mine, aliveMine, 'm');
    this.killed += this.gone(this.theirs, aliveTheirs, 't');
    const aliveB = new Set<number>();
    for (const b of w.buildings) {
      if (b.dead || b.sold) continue;
      if (b.f === FOE && !SPARE.has(b.kind)) {
        aliveB.add(b.id);
        this.theirB.add(b.id);
      }
      if (b.f === w.me && b.rise >= 1) this.had.add(b.kind);
    }
    for (const id of [...this.theirB])
      if (!aliveB.has(id)) {
        this.theirB.delete(id);
        this.razed++;
      }
  }
  private missing = new Map<string, number>();
  private gone(seen: Set<number>, alive: Set<number>, side: string): number {
    let n = 0;
    for (const id of seen) {
      const key = side + id;
      if (alive.has(id)) {
        this.missing.delete(key);
        continue;
      }
      const since = this.missing.get(key);
      if (since === undefined) this.missing.set(key, this.t);
      else if (this.t - since > (side === 't' ? 2 : 20)) {
        seen.delete(id);
        this.missing.delete(key);
        n++;
        if (side === 't') {
          const k = this.kinds.get(id) ?? '';
          this.kills.set(k, (this.kills.get(k) ?? 0) + 1);
        }
      }
    }
    return n;
  }

  // ---------- Conditions ----------

  private screen(p: Place): [number, number] {
    return [p[0] * this.world.w, p[1] * this.world.h];
  }
  // distance on the ground between two screen points, the short way round
  private gap(ax: number, ay: number, bx: number, by: number): number {
    const { w, h } = this.world;
    let dx = Math.abs(ax - bx) % w;
    let dy = Math.abs(ay - by) % h;
    dx = Math.min(dx, w - dx);
    dy = Math.min(dy, h - dy);
    return Math.hypot(dx, dy * 2);
  }
  private near(x: number, y: number, p: Place, r: number): boolean {
    const [sx, sy] = toScreen(x, y);
    const [px, py] = this.screen(p);
    return this.gap(sx, sy, px, py) < r;
  }

  test(c: Cond): boolean {
    const w = this.world;
    switch (c.k) {
      case 'time':
        return this.t >= c.s;
      case 'destroyAll':
        return !w.buildings.some((b) => b.f === FOE && !b.dead && !b.sold && !SPARE.has(b.kind));
      case 'destroy':
        return !w.buildings.some((b) => b.f === FOE && !b.dead && !b.sold && c.kinds.includes(b.kind as never) && (!c.near || this.near(b.x, b.y, c.near, c.r ?? NEAR * 3)));
      case 'reach': {
        const only = c.tag ? this.tagged.get(c.tag) : undefined;
        if (c.tag && !only) return false;
        let n = 0;
        for (const u of w.units) if (u.f === w.me && !u.dead && (!only || only.has(u.id)) && this.near(u.x, u.y, c.at, c.r ?? NEAR)) n++;
        return n >= (c.n ?? 1);
      }
      case 'killed': {
        let n = 0;
        for (const [k, v] of this.kills) if (!c.kinds || c.kinds.includes(k as never)) n += v;
        return n >= c.n;
      }
      case 'have':
        return w.buildings.some((b) => b.f === w.me && !b.dead && !b.sold && b.rise >= 1 && c.kinds.includes(b.kind as never));
      case 'lost':
        return c.kinds.some((k) => this.had.has(k)) && !w.buildings.some((b) => b.f === w.me && !b.dead && !b.sold && c.kinds.includes(b.kind as never));
      case 'wiped':
        return !w.units.some((u) => u.f === w.me && !u.dead) && !w.buildings.some((b) => b.f === w.me && !b.dead && !b.sold);
      case 'done':
        return this.done.has(c.id);
      case 'cleared': {
        const ids = this.tagged.get(c.tag);
        return !!ids && ![...ids].some((id) => w.units.some((u) => u.id === id && !u.dead));
      }
    }
  }

  // ---------- Objectives and triggers ----------

  private checkObjectives(): void {
    let changed = false;
    for (const o of this.mission.objectives) {
      if (this.done.has(o.id) || !this.test(o.when)) continue;
      this.done.add(o.id);
      changed = true;
      if (this.shown.has(o.id)) this.onSay('', `${o.bonus ? 'Bonus objective' : 'Objective'} done: ${o.text}`);
    }
    if (changed) this.onObjectives(this.objectives());
  }

  private runTriggers(): void {
    (this.mission.triggers ?? []).forEach((tr, i) => {
      if (this.ended || this.spent.has(i)) return;
      if (tr.until && this.test(tr.until)) {
        this.spent.add(i);
        return;
      }
      const next = this.fired.get(i);
      if (next !== undefined ? this.t < next : !this.test(tr.when)) return;
      if (tr.every) this.fired.set(i, this.t + tr.every);
      else this.spent.add(i);
      for (const a of tr.do) this.act(a);
    });
  }

  private act(a: Action): void {
    const w = this.world;
    switch (a.a) {
      case 'say':
        this.onSay(a.who ?? this.commander, a.text);
        break;
      case 'reinforce': {
        const [sx, sy] = this.screen(a.at);
        const got = w.spawnNear(a.units, w.me, sx, sy, 60);
        if (a.tag) this.tag(a.tag, got);
        w.revealAt(sx, sy, 160);
        if (a.text) this.onSay(this.commander, a.text);
        break;
      }
      case 'wave': {
        const [sx, sy] = this.screen(a.at);
        const got = w.spawnNear(scaleTroops(a.units, this.difficulty), FOE, sx, sy, 70);
        if (a.tag) this.tag(a.tag, got);
        for (const u of got) this.hunters.add(u.id);
        this.huntT = 0;
        break;
      }
      case 'reveal': {
        const [sx, sy] = this.screen(a.at);
        w.revealAt(sx, sy, a.r ?? 200);
        break;
      }
      case 'show':
        if (!this.shown.has(a.id)) {
          this.shown.add(a.id);
          const o = this.mission.objectives.find((x) => x.id === a.id);
          if (o) this.onSay('', `New ${o.bonus ? 'bonus objective' : 'objective'}: ${o.text}`);
          this.onObjectives(this.objectives());
        }
        break;
      case 'credits':
        w.eco[w.me].credits += a.n;
        break;
      case 'win':
        this.end(true, 'Mission accomplished.');
        break;
      case 'lose':
        this.end(false, a.text ?? 'The mission failed.');
        break;
    }
  }

  private tag(tag: string, units: { id: number }[]): void {
    const set = this.tagged.get(tag) ?? new Set<number>();
    for (const u of units) set.add(u.id);
    this.tagged.set(tag, set);
  }

  // Enemy waves go for your nearest building (or unit), and on to the next
  // when they have dealt with it.
  private hunt(dt: number): void {
    if (!this.hunters.size || (this.huntT -= dt) > 0) return;
    this.huntT = 3;
    const w = this.world;
    const idle: WUnit[] = [];
    for (const id of [...this.hunters]) {
      const u = w.units.find((x) => x.id === id && !x.dead);
      if (!u) this.hunters.delete(id);
      else if (!u.moving && !u.target) idle.push(u);
    }
    for (const u of idle) {
      const t = this.targetFor(u);
      if (t) w.exec(FOE, { c: 'attack', u: [u.id], t: t.id });
    }
  }

  private targetFor(u: WUnit): { id: number } | null {
    const w = this.world;
    const [ux, uy] = toScreen(u.x, u.y);
    let best: { id: number } | null = null;
    let bd = Infinity;
    const look = (o: { id: number; x: number; y: number }) => {
      const [ox, oy] = toScreen(o.x, o.y);
      const d = this.gap(ux, uy, ox, oy);
      if (d < bd) [best, bd] = [o, d];
    };
    // (ships go for your ships and Naval yards: a submarine can hit nothing else)
    const sea = u.kind === 'sub';
    for (const b of w.buildings) if (b.f === w.me && !b.dead && !b.sold && (!sea || b.kind === 'navy')) look(b);
    if (!best) for (const o of w.units) if (o.f === w.me && !o.dead && (!sea || isNaval(o.kind as UnitKind))) look(o);
    return best;
  }
}

/** Objectives a mission starts with (for the briefing). */
export const openingObjectives = (m: Mission): Objective[] => m.objectives.filter((o) => !o.hidden);

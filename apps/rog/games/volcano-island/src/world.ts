// The island: where things are (from a seed, so every device builds the same one), how the lava
// spreads (from the game clock, so it's the same everywhere), and the rules for chopping, building
// and loading the raft. The host's device keeps the one true Island; everyone else is sent copies.

export const ISLAND_R = 1000; // sand edge
export const GRASS_R = 880;
export const VOLC_R = 130; // nobody can walk up the volcano
export const DOCK = { x: 0, y: 945 }; // where you load the raft
export const DOCK_REACH = 120;
export const SPAWN = { x: 0, y: 820 };

export const GAME_LEN = 180; // seconds until the volcano blows
export const COUNTDOWN = 3;
export const CARRY_WOOD = 6;
export const CARRY_VINE = 3;
export const WOOD_PER_TREE = 4;
export const VINES_PER_BUSH = 2;
export const SHELTER_COST = 5;
export const SHELTER_R = 46;
export const TREE_REACH = 62;
export const BUSH_REACH = 56;
export const BOMB_WARN = 1.7; // seconds between the shadow showing and the rock landing
export const BOMB_R = 62;

/** Wood and vines the raft needs for this many players. */
export const raftNeeds = (players: number) => ({ wood: 10 + 5 * players, vine: 2 + players });

/** Small fast seeded random numbers (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Spot {
  x: number;
  y: number;
  /** For drawing: size and a little variety. */
  s: number;
}

export interface Layout {
  seed: number;
  trees: Spot[];
  bushes: Spot[];
  rocks: Spot[];
  /** Phases for the wobbly edge of the lava. */
  wob: [number, number, number];
}

export function buildIsland(seed: number): Layout {
  const r = rng(seed);
  const placed: Spot[] = [];
  const pick = (n: number, minR: number, maxR: number, gap: number) => {
    const out: Spot[] = [];
    for (let tries = 0; out.length < n && tries < n * 60; tries++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(minR * minR + r() * (maxR * maxR - minR * minR));
      const x = Math.cos(a) * d,
        y = Math.sin(a) * d;
      if (Math.hypot(x - DOCK.x, y - DOCK.y) < 210) continue;
      if (placed.some(p => Math.hypot(p.x - x, p.y - y) < gap)) continue;
      const s = { x, y, s: 0.85 + r() * 0.35 };
      out.push(s);
      placed.push(s);
    }
    return out;
  };
  const trees = pick(52, 240, 850, 74);
  const bushes = pick(16, 240, 840, 70);
  const rocks = pick(10, 260, 860, 60);
  return { seed, trees, bushes, rocks, wob: [r() * 6.28, r() * 6.28, r() * 6.28] };
}

/** How far the lava has spread from the middle at game time t. */
export function lavaR(t: number): number {
  const start = 35;
  if (t <= start) return VOLC_R;
  const k = Math.min(1, (t - start) / (GAME_LEN - start));
  return VOLC_R + (690 - VOLC_R) * Math.pow(k, 1.25);
}

/** The lava edge wobbles: rivers of lava run further in some directions. */
export function lavaEdge(L: Layout, angle: number, t: number): number {
  const base = lavaR(t);
  if (base <= VOLC_R) return VOLC_R;
  const [a, b, c] = L.wob;
  const f = 1 + 0.16 * Math.sin(3 * angle + a) + 0.08 * Math.sin(7 * angle + b) + 0.05 * Math.sin(11 * angle + c);
  return VOLC_R + (base - VOLC_R) * f;
}

export function inLava(L: Layout, x: number, y: number, t: number): boolean {
  const d = Math.hypot(x, y);
  if (d < VOLC_R) return true;
  return d < lavaEdge(L, Math.atan2(y, x), t);
}

/** Where a shelter can go: on the grass, clear of the lava, the dock and other shelters. */
export function canBuildAt(L: Layout, shelters: [number, number][], x: number, y: number, t: number): boolean {
  const d = Math.hypot(x, y);
  if (d > GRASS_R - 30 || d < VOLC_R + 60) return false;
  if (inLava(L, x, y, t + 4)) return false;
  if (Math.hypot(x - DOCK.x, y - DOCK.y) < 160) return false;
  return !shelters.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < SHELTER_R * 2);
}

export const inShelter = (shelters: [number, number][], x: number, y: number) =>
  shelters.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < SHELTER_R);

// ---- the shared state ----

/** A lava rock: where it lands and when (game time). */
export type Bomb = [x: number, y: number, land: number];

export interface IslandState {
  /** Wood left on each tree (burnt trees are left as they were; check inLava). */
  trees: number[];
  bushes: number[];
  shelters: [number, number][];
  raftWood: number;
  raftVine: number;
  /** id -> [wood, vines] being carried. */
  carry: Record<number, [number, number]>;
  /** id -> wood + vines added to the raft. */
  gave: Record<number, number>;
  aboard: number[];
  bombs: Bomb[];
}

export type Action =
  | { a: 'chop'; i: number }
  | { a: 'pick'; i: number }
  | { a: 'build'; x: number; y: number }
  | { a: 'give' }
  | { a: 'board' }
  | { a: 'hit' };

/** Run by the host: the one true island. */
export class Island {
  state: IslandState;
  readonly need: { wood: number; vine: number };
  private nextBomb = 10;
  private r = Math.random;

  constructor(
    readonly L: Layout,
    readonly ids: number[],
  ) {
    this.need = raftNeeds(ids.length);
    this.state = {
      trees: L.trees.map(() => WOOD_PER_TREE),
      bushes: L.bushes.map(() => VINES_PER_BUSH),
      shelters: [],
      raftWood: 0,
      raftVine: 0,
      carry: Object.fromEntries(ids.map(id => [id, [0, 0]])),
      gave: Object.fromEntries(ids.map(id => [id, 0])),
      aboard: [],
      bombs: [],
    };
  }

  get raftDone() {
    return this.state.raftWood >= this.need.wood && this.state.raftVine >= this.need.vine;
  }

  /** Someone left: drop them. */
  remove(id: number) {
    const i = this.ids.indexOf(id);
    if (i >= 0) this.ids.splice(i, 1);
    delete this.state.carry[id];
    this.state.aboard = this.state.aboard.filter(a => a !== id);
  }

  /** Does what a player asked, if they're allowed. Returns true if anything changed. */
  act(id: number, act: Action, t: number): boolean {
    const s = this.state,
      c = s.carry[id];
    if (!c || s.aboard.includes(id)) return false;
    switch (act.a) {
      case 'chop': {
        const tree = this.L.trees[act.i];
        if (!tree || s.trees[act.i] <= 0 || c[0] >= CARRY_WOOD || inLava(this.L, tree.x, tree.y, t)) return false;
        s.trees[act.i]--;
        c[0]++;
        return true;
      }
      case 'pick': {
        const b = this.L.bushes[act.i];
        if (!b || s.bushes[act.i] <= 0 || c[1] >= CARRY_VINE || inLava(this.L, b.x, b.y, t)) return false;
        s.bushes[act.i]--;
        c[1]++;
        return true;
      }
      case 'build':
        if (c[0] < SHELTER_COST || !canBuildAt(this.L, s.shelters, act.x, act.y, t)) return false;
        c[0] -= SHELTER_COST;
        s.shelters.push([Math.round(act.x), Math.round(act.y)]);
        return true;
      case 'give': {
        const w = Math.min(c[0], Math.max(0, this.need.wood - s.raftWood));
        const v = Math.min(c[1], Math.max(0, this.need.vine - s.raftVine));
        if (!w && !v) return false;
        s.raftWood += w;
        s.raftVine += v;
        c[0] -= w;
        c[1] -= v;
        s.gave[id] = (s.gave[id] || 0) + w + v;
        return true;
      }
      case 'board':
        if (!this.raftDone) return false;
        s.aboard.push(id);
        return true;
      case 'hit':
        if (!c[0] && !c[1]) return false;
        c[0] = 0;
        c[1] = 0;
        return true;
    }
  }

  /** Throws lava rocks: more and more as time goes on, some aimed at players. */
  tick(t: number, where: (id: number) => { x: number; y: number } | null) {
    const s = this.state;
    s.bombs = s.bombs.filter(b => b[2] > t - 1.2);
    if (t < this.nextBomb || t > GAME_LEN - 1) return;
    const k = t / GAME_LEN;
    const n = Math.max(1, this.ids.length);
    this.nextBomb = t + (Math.max(0.5, 3.4 - 2.8 * k) / (1 + (n - 1) * 0.45)) * (0.7 + this.r() * 0.6);
    const targets = this.ids.filter(id => !s.aboard.includes(id)).map(where).filter(p => p !== null);
    let x: number, y: number;
    if (targets.length && this.r() < 0.35 + 0.35 * k) {
      const p = targets[Math.floor(this.r() * targets.length)]!;
      const a = this.r() * Math.PI * 2,
        d = this.r() * 70;
      x = p.x + Math.cos(a) * d;
      y = p.y + Math.sin(a) * d;
    } else {
      const a = this.r() * Math.PI * 2,
        d = Math.sqrt(this.r()) * (GRASS_R - VOLC_R) + VOLC_R;
      x = Math.cos(a) * d;
      y = Math.sin(a) * d;
    }
    // the rocks don't reach the dock: the beach by the raft is safe
    if (Math.hypot(x - DOCK.x, y - DOCK.y) < 150 || Math.hypot(x, y) > ISLAND_R - 20) return;
    s.bombs.push([Math.round(x), Math.round(y), t + BOMB_WARN]);
  }
}

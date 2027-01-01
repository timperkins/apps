// The football rules and the players' brains. No DOM here, so a whole game
// can run headless (scripts/check.ts plays CPU against CPU).
//
// The field: x goes across (0 to W, sideline to sideline), y goes along it.
// y = 0 is the goal line your team defends (bottom of the screen) and y = 100
// is the goal line you score at (top). End zones run 10 yards past each.
// Side 0 is the home team, side 1 the away team. Each person playing (up to 8,
// on their own devices) controls one player on their side; bots play the rest.
// Screens for the away side are drawn turned around, so everyone attacks up.

import type { Stats } from './teams';

export const W = 53.3;
export const CX = W / 2;
export type Side = 0 | 1;

export interface Vec {
  x: number;
  y: number;
}

export type OffPlay = 'deep' | 'slants' | 'screen' | 'run' | 'corner' | 'cross';
export type DefPlay = 'blitz' | 'man' | 'zone' | 'net';

export const OFF_PLAYS: { id: OffPlay; name: string; emoji: string; blurb: string }[] = [
  { id: 'deep', name: 'Bombs Away', emoji: '🚀', blurb: 'Everyone runs long. Big throw!' },
  { id: 'slants', name: 'Quick Slants', emoji: '⚡', blurb: 'Short zig-zag routes, fast catch.' },
  { id: 'screen', name: 'Sneaky Screen', emoji: '🕵️', blurb: 'Toss it short to the running back.' },
  { id: 'run', name: 'Power Run', emoji: '💪', blurb: 'Hand it off and smash ahead.' },
  { id: 'corner', name: 'Corner Pockets', emoji: '📐', blurb: 'Two run for the corners, one stays short.' },
  { id: 'cross', name: 'Crazy Cross', emoji: '🌀', blurb: 'Receivers cross so defenders get tangled.' },
];

export const DEF_PLAYS: { id: DefPlay; name: string; emoji: string; blurb: string }[] = [
  { id: 'blitz', name: 'Blitz!', emoji: '🔥', blurb: 'Send almost everyone at the QB.' },
  { id: 'man', name: 'Stick Like Glue', emoji: '🧲', blurb: 'Each defender follows a receiver.' },
  { id: 'zone', name: 'Zone Wall', emoji: '🧱', blurb: 'Guard areas, stop long throws.' },
  { id: 'net', name: 'Safety Net', emoji: '🥅', blurb: 'Follow the outside ones, two guard the middle.' },
];

// Offense slots: 0 center, 1 QB, 2 RB, 3 left WR, 4 right WR, 5 slot WR.
// Defense slots: 0 and 1 linemen, 2 linebacker, 3 and 4 corners, 5 safety.
const OFF_ROLE = ['C', 'QB', 'RB', 'WR', 'WR', 'WR'] as const;
const DEF_ROLE = ['DL', 'DL', 'LB', 'CB', 'CB', 'S'] as const;

export interface Player {
  side: Side;
  slot: number;
  /** Jersey number. */
  num: number;
  /** Star player rating, 1 to 5 (3 is average), and name, for this play's role. */
  stars: number;
  name: string;
  /** Who plays this spot on offense and on defense. */
  off: Star;
  def: Star;
  role: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Velocity at the start of this step (what others see, so the order players think in doesn't matter). */
  pvx: number;
  pvy: number;
  /** Seconds left lying on the ground after a missed tackle or a juke. */
  down: number;
  /** Waypoints of a pass route, in world coordinates. */
  route: Vec[];
  /** Who a man-to-man defender follows, or a blocker is pushing. */
  mark: number;
  /** Where a zone defender stands guard. */
  zone: Vec | null;
  /** Seconds this blocker and defender stay locked together. */
  engaged: number;
  engagedWith: number;
  /** Seconds before this player can be blocked again. */
  shed: number;
  /** Per-player tackle try cooldown. */
  tryCool: number;
  /** Looks: which way it faces (radians) and a running bounce. */
  face: number;
  step: number;
}

export interface Ball {
  state: 'held' | 'air' | 'dead';
  carrier: number;
  x: number;
  y: number;
  z: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  dur: number;
  /** The receiver the pass was thrown toward (or -1). */
  target: number;
  thrower: Side;
}

export type Phase = 'call' | 'pre' | 'live' | 'dead' | 'over';

export interface Input {
  /** A spot on the field the controlled player runs to (finger or mouse held down). */
  moveTo: Vec | null;
  /** Arrow keys or WASD, -1..1 each (y up the field on screen = +y). */
  dir: Vec | null;
  /** Throw the ball to this spot (let go of a drag). */
  throwAt: Vec | null;
  /** Run extra fast for a moment. */
  dash: boolean;
  /** Dive at the ball carrier. */
  tackle: boolean;
  /** Take control of the free teammate nearest the ball. */
  switchPlayer: boolean;
}

export const NO_INPUT: Input = { moveTo: null, dir: null, throwAt: null, dash: false, tackle: false, switchPlayer: false };

/** A named player in one spot (star rating 1 to 5). */
export interface Star {
  name: string;
  stars: number;
  num: number;
}

/** A team's lineup: 6 offense spots (C, QB, RB, WR, WR, WR) and 6 defense spots (DL, DL, LB, CB, CB, S). */
export interface Lineup {
  off: Star[];
  def: Star[];
}

/** Everyone average, with plain numbers (for teams without a roster). */
export function plainLineup(side: Side): Lineup {
  const nums: number[][] = [
    [55, 12, 28, 81, 88, 17],
    [92, 97, 54, 24, 21, 33],
  ];
  const otherNums: number[][] = [
    [64, 7, 32, 11, 84, 19],
    [90, 99, 52, 22, 26, 31],
  ];
  const n = side === 0 ? [nums[0], nums[1]] : [otherNums[0], otherNums[1]];
  return {
    off: n[0].map((num) => ({ name: '', stars: 3, num })),
    def: n[1].map((num) => ({ name: '', stars: 3, num })),
  };
}

/** A person playing. */
export interface Human {
  id: string;
  name: string;
  side: Side;
  /** Index of the player they control. */
  ctl: number;
  /** Dash: seconds left and cooldown. */
  burst: number;
  burstCool: number;
  /** Tackle dive: seconds left and cooldown. */
  dive: number;
  diveCool: number;
}

/** Which slots people take, in the order they joined their side. */
const OFF_ORDER = [1, 3, 4, 5, 2, 0];
const DEF_ORDER = [2, 3, 4, 5, 0, 1];

export interface Event {
  kind:
    | 'hike'
    | 'throw'
    | 'catch'
    | 'incomplete'
    | 'pick'
    | 'tackle'
    | 'broke'
    | 'juke'
    | 'dive'
    | 'td'
    | 'safety'
    | 'first'
    | 'turnover'
    | 'fg-good'
    | 'fg-miss'
    | 'punt'
    | 'over';
  side?: Side;
  text?: string;
}

export interface Match {
  stats: [Stats, Stats];
  score: [number, number];
  /** Points needed to win. */
  target: number;
  poss: Side;
  /** World y of the line of scrimmage. */
  los: number;
  /** World y of the line to gain for a first down. */
  togo: number;
  down: number;
  phase: Phase;
  timer: number;
  offPlay: OffPlay;
  defPlay: DefPlay;
  players: Player[];
  ball: Ball;
  humans: Human[];
  /** The live play started as an interception return. */
  picked: boolean;
  /** How long the play has been live. */
  clock: number;
  /** The CPU quarterback's chosen time to throw. */
  cpuThrowAt: number;
  /** What happened when the last play ended, for the banner. */
  result: string;
  /** Where the play ended (for the next spot). */
  next: { poss: Side; los: number; turnover: boolean; score: boolean } | null;
  events: Event[];
  plays: number;
  winner: Side | null;
  /** Stats for the end screen. */
  tds: [number, number];
  yards: [number, number];
}

export function dirOf(side: Side): number {
  return side === 0 ? 1 : -1;
}

/** World y of the goal line this side scores at. */
export function goalOf(side: Side): number {
  return side === 0 ? 100 : 0;
}

/** Yards from the offense's own goal line (0..100) for a world y. */
export function ownYard(side: Side, y: number): number {
  return side === 0 ? y : 100 - y;
}

/** The yard line as seen by one side (50 is midfield). */
export function yardLineText(side: Side, y: number): string {
  const own = Math.round(ownYard(side, y));
  if (own === 50) return 'midfield';
  return own < 50 ? `your ${own}` : `their ${100 - own}`;
}

function gainText(yards: number): string {
  const n = Math.round(yards);
  if (n > 0) return `+${n} yard${n === 1 ? '' : 's'}`;
  if (n < 0) return `${n} yard${n === -1 ? '' : 's'}`;
  return 'no gain';
}

/** How long a field goal from here would be. */
export function kickDistance(m: Match): number {
  return Math.round(100 - ownYard(m.poss, m.los) + 17);
}

export const FG_RANGE = 52;

export function canKick(m: Match): boolean {
  return m.phase === 'call' && kickDistance(m) <= FG_RANGE;
}

export function newMatch(
  home: Stats,
  away: Stats,
  target: number,
  humans: { id: string; name: string; side: Side }[],
  rand = Math.random,
  lineups: [Lineup, Lineup] = [plainLineup(0), plainLineup(1)],
): Match {
  const players: Player[] = [];
  for (const side of [0, 1] as Side[]) {
    for (let slot = 0; slot < 6; slot++) {
      const off = lineups[side].off[slot];
      const def = lineups[side].def[slot];
      players.push({
        side,
        slot,
        num: off.num,
        stars: off.stars,
        name: off.name,
        off,
        def,
        role: '',
        x: CX,
        y: 50,
        vx: 0,
        vy: 0,
        pvx: 0,
        pvy: 0,
        down: 0,
        route: [],
        mark: -1,
        zone: null,
        engaged: 0,
        engagedWith: -1,
        shed: 0,
        tryCool: 0,
        face: 0,
        step: 0,
      });
    }
  }
  const m: Match = {
    stats: [home, away],
    score: [0, 0],
    target,
    poss: rand() < 0.5 ? 0 : 1,
    los: 25,
    togo: 35,
    down: 1,
    phase: 'call',
    timer: 0,
    offPlay: 'deep',
    defPlay: 'man',
    players,
    ball: blankBall(),
    humans: humans.map((h) => ({ ...h, ctl: -1, burst: 0, burstCool: 0, dive: 0, diveCool: 0 })),
    picked: false,
    clock: 0,
    cpuThrowAt: 2,
    result: '',
    next: null,
    events: [],
    plays: 0,
    winner: null,
    tds: [0, 0],
    yards: [0, 0],
  };
  startDrive(m, m.poss);
  return m;
}

function blankBall(): Ball {
  return {
    state: 'held',
    carrier: 1,
    x: CX,
    y: 50,
    z: 0,
    fromX: 0,
    fromY: 0,
    toX: 0,
    toY: 0,
    t: 0,
    dur: 0,
    target: -1,
    thrower: 0,
  };
}

/** Give the ball to a side at its own 25 (after a kickoff touchback). */
function startDrive(m: Match, side: Side, own = 25): void {
  m.poss = side;
  m.los = side === 0 ? own : 100 - own;
  m.down = 1;
  m.togo = clampGoal(side, m.los + 10 * dirOf(side));
  m.phase = 'call';
  m.result = '';
  formation(m);
}

function clampGoal(side: Side, y: number): number {
  return side === 0 ? Math.min(100, y) : Math.max(0, y);
}

/** Index of a side's player in a slot. */
export function idx(side: Side, slot: number): number {
  return side * 6 + slot;
}

function offIdx(m: Match, slot: number): number {
  return idx(m.poss, slot);
}

function defIdx(m: Match, slot: number): number {
  return idx((1 - m.poss) as Side, slot);
}

/** Line everyone up for the next play. */
export function formation(m: Match): void {
  const d = dirOf(m.poss);
  const los = m.los;
  // Keep the formation off the sideline near the hash marks.
  const offSpots: [number, number][] = [
    [0, -0.9],
    [0, -4.5],
    [-1.5, -6.5],
    [-18, -1],
    [18, -1],
    [9, -1.4],
  ];
  const defSpots: [number, number][] = [
    [-2, 1.2],
    [2, 1.2],
    [0, 6],
    [-18, 6.5],
    [18, 6.5],
    [4, 15],
  ];
  for (let s = 0; s < 6; s++) {
    const o = m.players[offIdx(m, s)];
    place(o, CX + offSpots[s][0] * d, los + offSpots[s][1] * d);
    o.role = OFF_ROLE[s];
    wear(o, o.off);
    const df = m.players[defIdx(m, s)];
    place(df, CX + defSpots[s][0] * d, los + defSpots[s][1] * d);
    df.role = DEF_ROLE[s];
    wear(df, df.def);
  }
  for (const p of m.players) p.face = p.side === m.poss ? (d > 0 ? 0 : Math.PI) : d > 0 ? Math.PI : 0;
  m.ball = blankBall();
  m.ball.carrier = offIdx(m, 0);
  m.ball.x = CX;
  m.ball.y = los;
  m.clock = 0;
  assignControl(m);
}

/** Give each person their player for this play. */
export function assignControl(m: Match): void {
  const count: [number, number] = [0, 0];
  for (const h of m.humans) {
    const order = h.side === m.poss ? OFF_ORDER : DEF_ORDER;
    h.ctl = idx(h.side, order[count[h.side]++ % 6]);
    h.burst = h.burstCool = h.dive = h.diveCool = 0;
  }
}

/** The person controlling this player, if any. */
export function humanOf(m: Match, i: number): Human | undefined {
  return m.humans.find((h) => h.ctl === i);
}

/**
 * A player nobody controls got the ball: the person who controlled \`from\`
 * (the passer) takes them over, or else the nearest teammate person.
 */
function giveControl(m: Match, to: number, from = -1): void {
  if (humanOf(m, to)) return;
  const side = m.players[to].side;
  let h = from >= 0 ? humanOf(m, from) : undefined;
  if (!h || h.side !== side) {
    let bd = Infinity;
    for (const c of m.humans) {
      if (c.side !== side) continue;
      const dd = dist(m.players[c.ctl], m.players[to]);
      if (dd < bd) {
        bd = dd;
        h = c;
      }
    }
  }
  if (h && h.side === side) h.ctl = to;
}

function wear(p: Player, who: Star): void {
  p.num = who.num;
  p.stars = who.stars;
  p.name = who.name;
}

/** How much better than average a player is: -2 to +2. */
function plus(p: Player): number {
  return p.stars - 3;
}

function place(p: Player, x: number, y: number): void {
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.down = 0;
  p.route = [];
  p.mark = -1;
  p.zone = null;
  p.engaged = 0;
  p.engagedWith = -1;
  p.shed = 0;
  p.tryCool = 0;
}

/** Both teams have picked their plays: set routes and assignments. */
export function callPlays(m: Match, off: OffPlay, def: DefPlay): void {
  m.offPlay = off;
  m.defPlay = def;
  formation(m);
  const d = dirOf(m.poss);
  const P = m.players;
  const at = (i: number, dx: number, dy: number): Vec => ({ x: clampX(P[i].x + dx * d), y: P[i].y + dy * d });
  const routes: Record<OffPlay, [number, number][][]> = {
    // slots 2..5
    deep: [
      [[4, 2], [9, 7]],
      [[0, 12], [-3, 45]],
      [[0, 12], [3, 45]],
      [[0, 8], [-9, 22], [-9, 40]],
    ],
    slants: [
      [[-6, 3]],
      [[0, 4], [12, 12], [16, 22]],
      [[0, 4], [-12, 12], [-16, 22]],
      [[0, 9], [8, 9], [12, 9]],
    ],
    screen: [
      [[-6, -1], [-12, 0]],
      [[0, 14], [-4, 30]],
      [[0, 14], [4, 30]],
      [[0, 6], [-6, 12]],
    ],
    run: [[], [], [], []],
    corner: [
      [[5, 3], [8, 9]],
      [[0, 13], [-7, 27]],
      [[0, 13], [7, 27]],
      [[0, 5], [-5, 7]],
    ],
    cross: [
      [[-5, 2], [-9, 6]],
      [[0, 6], [20, 11], [32, 14]],
      [[0, 9], [-20, 15], [-32, 18]],
      [[0, 15], [-2, 32]],
    ],
  };
  const r = routes[off];
  for (let s = 2; s < 6; s++) {
    const i = offIdx(m, s);
    let px = 0;
    let py = 0;
    P[i].route = r[s - 2].map(([dx, dy]) => {
      // Waypoints are relative to where the last one was.
      px = dx;
      py = dy;
      return at(i, px, py);
    });
    void px;
    void py;
  }
  // Defense.
  const target = (slot: number) => offIdx(m, slot);
  const assign = (slot: number, how: 'rush' | number | Vec) => {
    const p = P[defIdx(m, slot)];
    if (how === 'rush') p.mark = -2;
    else if (typeof how === 'number') p.mark = how;
    else {
      p.mark = -1;
      p.zone = how;
    }
  };
  const los = m.los;
  assign(0, 'rush');
  assign(1, 'rush');
  if (def === 'blitz') {
    assign(2, 'rush');
    assign(3, target(3));
    assign(4, target(4));
    assign(5, 'rush');
  } else if (def === 'man') {
    assign(2, target(2));
    assign(3, target(3));
    assign(4, target(4));
    assign(5, target(5));
  } else if (def === 'net') {
    assign(2, { x: CX, y: los + 8 * d });
    assign(3, target(3));
    assign(4, target(4));
    assign(5, { x: CX, y: los + 20 * d });
  } else {
    assign(2, { x: CX, y: los + 8 * d });
    assign(3, { x: CX - 15 * d, y: los + 14 * d });
    assign(4, { x: CX + 15 * d, y: los + 14 * d });
    assign(5, { x: CX, y: los + 24 * d });
  }
  m.phase = 'pre';
  m.timer = 0;
}

/** Snap the ball. */
export function hike(m: Match, rand = Math.random): void {
  if (m.phase !== 'pre') return;
  m.phase = 'live';
  m.clock = 0;
  m.ball.carrier = offIdx(m, 1);
  m.ball.state = 'held';
  const pass = m.stats[m.poss].passing;
  m.cpuThrowAt = 1.4 + rand() * 1.4 + (m.offPlay === 'deep' ? 0.8 : 0) - pass * 0.05;
  m.events.push({ kind: 'hike' });
}

function clampX(x: number): number {
  return Math.max(1, Math.min(W - 1, x));
}

function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Top running speed in yards per second. */
function topSpeed(m: Match, p: Player): number {
  const sp = m.stats[p.side].speed;
  const roleBonus: Record<string, number> = { C: -1.4, QB: -0.4, RB: 0.5, WR: 0.7, DL: -1, LB: 0, CB: 0.7, S: 0.4 };
  let v = 5.6 + sp * 0.32 + (roleBonus[p.role] ?? 0);
  if (p.role === 'QB') v += m.stats[p.side].qbSpeed * 0.35;
  v += plus(p) * 0.3;
  const carrying = m.ball.state === 'held' && m.players[m.ball.carrier] === p;
  if (carrying) v -= 0.3;
  const h = humanOf(m, m.players.indexOf(p));
  if (h && (h.burst > 0 || h.dive > 0)) v *= 1.45;
  return v;
}

function steer(m: Match, p: Player, tx: number, ty: number, dt: number, speedMul = 1): void {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy);
  const top = topSpeed(m, p) * speedMul;
  let wx = 0;
  let wy = 0;
  if (len > 0.15) {
    // Slow down when arriving so players don't jitter on a spot.
    const s = Math.min(top, len * 3);
    wx = (dx / len) * s;
    wy = (dy / len) * s;
  }
  const a = Math.min(1, dt * 7);
  p.vx += (wx - p.vx) * a;
  p.vy += (wy - p.vy) * a;
}

function carrierPlayer(m: Match): Player | null {
  return m.ball.state === 'held' ? m.players[m.ball.carrier] : null;
}

/** Where a chaser should run to catch a runner (a little ahead of them). */
function lead(m: Match, chaser: Player, target: Player): Vec {
  const d = dist(chaser, target);
  const t = Math.min(1.2, d / Math.max(1, topSpeed(m, chaser)));
  return { x: target.x + target.pvx * t * 0.8, y: target.y + target.pvy * t * 0.8 };
}

/** One step of the game. */
export function step(m: Match, dt: number, inputs: Record<string, Input>, rand = Math.random): void {
  if (m.phase === 'pre') {
    m.timer += dt;
    // The other team snaps on its own.
    // A team with nobody on it snaps on its own.
    if (!m.humans.some((h) => h.side === m.poss) && m.timer > 1.3) hike(m, rand);
    return;
  }
  if (m.phase === 'dead') {
    // Let players coast to a stop while the banner shows.
    for (const p of m.players) {
      p.vx *= 1 - Math.min(1, dt * 4);
      p.vy *= 1 - Math.min(1, dt * 4);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    m.timer += dt;
    if (m.timer > 1.8) advance(m);
    return;
  }
  if (m.phase !== 'live') return;
  m.clock += dt;

  const P = m.players;
  const ball = m.ball;
  const carrier = carrierPlayer(m);
  const d = dirOf(m.poss);

  // Run plays: the QB hands off to the running back right away.
  if (m.offPlay === 'run' && !m.picked && ball.state === 'held' && ball.carrier === offIdx(m, 1) && m.clock > 0.25) {
    const rb = offIdx(m, 2);
    if (dist(P[rb], P[ball.carrier]) < 2.2 || m.clock > 0.8) {
      const qb = ball.carrier;
      ball.carrier = rb;
      giveControl(m, rb, qb);
    }
  }

  // People's controls.
  const ctlInput = new Map<number, Input>();
  for (const h of m.humans) {
    const input = inputs[h.id] ?? NO_INPUT;
    h.burst = Math.max(0, h.burst - dt);
    h.burstCool = Math.max(0, h.burstCool - dt);
    h.diveCool = Math.max(0, h.diveCool - dt);
    if (h.dive > 0) {
      h.dive -= dt;
      // A dive that hits nobody leaves you on the grass for a moment.
      if (h.dive <= 0) P[h.ctl].down = 0.6;
    }
    const carrying = ball.state === 'held' && ball.carrier === h.ctl;
    if (input.switchPlayer && !carrying) {
      const target = ball.state === 'air' ? { x: ball.toX, y: ball.toY } : { x: ball.x, y: ball.y };
      let best = h.ctl;
      let bd = Infinity;
      for (let s = 0; s < 6; s++) {
        const i = idx(h.side, s);
        if (humanOf(m, i) && i !== h.ctl) continue;
        if (ball.state === 'held' && ball.carrier === i) continue;
        const dd = dist(P[i], target);
        if (dd < bd && P[i].down <= 0) {
          bd = dd;
          best = i;
        }
      }
      h.ctl = best;
    }
    const me = P[h.ctl];
    if (input.dash && h.burstCool <= 0 && me.down <= 0) {
      h.burst = 0.6 + m.stats[h.side].slide * 0.12;
      h.burstCool = 2;
      m.events.push({ kind: 'juke', side: h.side });
    }
    const chasing = ball.state === 'held' && P[ball.carrier].side !== h.side;
    if (input.tackle && chasing && h.diveCool <= 0 && h.dive <= 0 && me.down <= 0) {
      h.dive = 0.45 + m.stats[h.side].slide * 0.08;
      h.diveCool = 1.4;
      // Lunge at the ball carrier.
      const c = P[ball.carrier];
      const dd = Math.max(0.1, dist(me, c));
      const sp = topSpeed(m, me);
      me.vx = ((c.x - me.x) / dd) * sp;
      me.vy = ((c.y - me.y) / dd) * sp;
      me.engaged = 0;
      m.events.push({ kind: 'dive', side: h.side });
    }
    if (
      input.throwAt &&
      carrying &&
      me.role === 'QB' &&
      me.side === m.poss &&
      passerBehindLine(m)
    ) {
      throwBall(m, { x: input.throwAt.x, y: input.throwAt.y }, -1, rand);
    }
    ctlInput.set(h.ctl, input);
  }

  // A quarterback nobody controls.
  if (ball.state === 'held' && ball.carrier === offIdx(m, 1) && m.offPlay !== 'run' && !humanOf(m, ball.carrier)) {
    cpuQB(m, rand);
  }

  // Everyone moves.
  for (const p of P) {
    p.pvx = p.vx;
    p.pvy = p.vy;
  }
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    p.tryCool = Math.max(0, p.tryCool - dt);
    p.shed = Math.max(0, p.shed - dt);
    if (p.down > 0) {
      p.down -= dt;
      p.vx *= 0.85;
      p.vy *= 0.85;
      continue;
    }
    const input = ctlInput.get(i);
    const diving = input && humanOf(m, i)!.dive > 0;
    if (diving) continue;
    if (input && (input.moveTo || input.dir)) {
      let tx = p.x;
      let ty = p.y;
      if (input.dir) {
        tx = p.x + input.dir.x * 5;
        ty = p.y + input.dir.y * 5;
      } else if (input.moveTo) {
        tx = input.moveTo.x;
        ty = input.moveTo.y;
      }
      steer(m, p, tx, ty, dt);
      continue;
    }
    if (input && ball.state === 'held' && ball.carrier === i) {
      // A person's ball carrier with no finger down: keep running the way they were going.
      const sp = Math.hypot(p.vx, p.vy);
      if (p.role === 'QB' && passerBehindLine(m)) steer(m, p, p.x, p.y, dt);
      else if (sp > 0.5) steer(m, p, p.x + p.vx, p.y + p.vy, dt);
      else steer(m, p, p.x, p.y + 4 * dirOf(p.side), dt);
      continue;
    }
    brain(m, i, dt);
  }

  // Blocks: a blocker touching a defender holds them for a moment.
  for (let s = 0; s < 6; s++) {
    const b = P[offIdx(m, s)];
    if (ball.state === 'held' && ball.carrier === offIdx(m, s)) continue;
    if (b.engaged > 0 || b.down > 0) continue;
    for (let t = 0; t < 6; t++) {
      const di = defIdx(m, t);
      const df = P[di];
      if (df.engaged > 0 || df.shed > 0 || df.down > 0) continue;
      const dh = humanOf(m, di);
      if (dh && (dh.burst > 0 || dh.dive > 0)) continue;
      if (dist(b, df) < 1.4) {
        const pw = m.stats[m.poss].power - m.stats[1 - m.poss].power;
        const hold = Math.max(0.5, 1.4 + pw * 0.25 + rand() * 0.8 + (m.offPlay === 'run' ? 0.6 : 0));
        b.engaged = df.engaged = hold;
        b.engagedWith = di;
        df.engagedWith = offIdx(m, s);
        break;
      }
    }
  }
  for (const p of P) {
    if (p.engaged > 0) {
      p.engaged -= dt;
      p.vx *= 0.25;
      p.vy *= 0.25;
      if (p.engaged <= 0) {
        p.engagedWith = -1;
        p.shed = 1.2;
      }
    }
  }

  // Move, and push apart players who overlap.
  for (const p of P) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 0.4) {
      p.face = Math.atan2(p.vx, p.vy);
      p.step += sp * dt;
    }
  }
  // Work out every push first, then move, so the order players are listed in doesn't matter.
  const px = new Array<number>(P.length).fill(0);
  const py = new Array<number>(P.length).fill(0);
  for (let i = 0; i < P.length; i++) {
    for (let j = i + 1; j < P.length; j++) {
      const a = P[i];
      const b = P[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 0.0001 && dd < 1.1) {
        const push = (1.1 - dd) / 2;
        px[i] -= (dx / dd) * push;
        py[i] -= (dy / dd) * push;
        px[j] += (dx / dd) * push;
        py[j] += (dy / dd) * push;
      }
    }
  }
  for (let i = 0; i < P.length; i++) {
    P[i].x += px[i];
    P[i].y += py[i];
  }

  // The ball.
  if (ball.state === 'held') {
    const c = P[ball.carrier];
    ball.x = c.x;
    ball.y = c.y;
    ball.z = 1;
  } else if (ball.state === 'air') {
    ball.t += dt;
    const f = Math.min(1, ball.t / ball.dur);
    ball.x = ball.fromX + (ball.toX - ball.fromX) * f;
    ball.y = ball.fromY + (ball.toY - ball.fromY) * f;
    ball.z = 1 + Math.sin(f * Math.PI) * Math.min(9, ball.dur * 3.2);
    if (f >= 1) arrive(m, rand);
  }

  if (m.phase !== 'live') return;
  const c = carrierPlayer(m);
  if (!c) return;
  void carrier;
  void d;

  // Touchdown, out of bounds, safety.
  const cd = dirOf(c.side);
  const goal = goalOf(c.side);
  if ((c.y - goal) * cd >= 0) {
    touchdown(m, c.side);
    return;
  }
  const ownGoal = goalOf((1 - c.side) as Side);
  if (c.x < 0 || c.x > W) {
    c.x = Math.max(0, Math.min(W, c.x));
    if ((c.y - ownGoal) * cd <= 0) safety(m, c.side);
    else endPlay(m, c.y, 'Out of bounds', c.side);
    return;
  }

  // Tackles.
  for (let i = 0; i < P.length; i++) {
    const t = P[i];
    if (t.side === c.side || t.down > 0 || t.engaged > 0 || t.tryCool > 0) continue;
    const th = humanOf(m, i);
    const meDiving = !!th && th.dive > 0;
    const reach = meDiving ? 2 + m.stats[t.side].slide * 0.2 : 1.15;
    if (dist(t, c) > reach) continue;
    t.tryCool = 0.7;
    const att = m.stats[c.side].power;
    const def = m.stats[t.side].defense;
    let breakChance = 0.16 + (att - def) * 0.06;
    const ch = humanOf(m, ball.carrier);
    if (ch && ch.burst > 0) breakChance += 0.3;
    if (meDiving) {
      breakChance -= 0.3;
      th!.dive = 0;
    }
    if (c.role === 'QB' && m.offPlay !== 'run') breakChance -= 0.05;
    if (c.role === 'RB') breakChance += 0.1;
    breakChance += plus(c) * 0.05 - plus(t) * 0.05;
    if (rand() < Math.max(0.03, Math.min(0.85, breakChance))) {
      t.down = 1.1;
      m.events.push({ kind: 'broke', side: c.side });
      continue;
    }
    if ((c.y - ownGoal) * cd <= 0) {
      safety(m, c.side);
    } else {
      const sack = c.role === 'QB' && (c.y - m.los) * dirOf(m.poss) < 0 && c.side === m.poss;
      endPlay(m, c.y, sack ? 'SACKED!' : 'Tackled', c.side);
    }
    m.events.push({ kind: 'tackle', side: t.side });
    return;
  }
}

/** True while the ball carrier is still behind the line, so a forward pass is legal. */
function passerBehindLine(m: Match): boolean {
  const c = carrierPlayer(m);
  if (!c || c.side !== m.poss) return false;
  return (c.y - m.los) * dirOf(m.poss) < 0.5;
}

/** A player's own thinking (everyone except the one you control). */
function brain(m: Match, i: number, dt: number): void {
  const P = m.players;
  const p = P[i];
  const ball = m.ball;
  const c = carrierPlayer(m);
  const offense = p.side === m.poss;
  const d = dirOf(p.side);
  if (p.engaged > 0) {
    // Locked in a block: lean toward the other player.
    const o = P[p.engagedWith];
    if (o) steer(m, p, o.x, o.y, dt, 0.4);
    return;
  }

  // Ball in the air: the receiver and nearby defenders go for it.
  if (ball.state === 'air') {
    const spot = { x: ball.toX, y: ball.toY };
    const dd = dist(p, spot);
    const toward = offense ? (i === ball.target || dd < 9) && p.role !== 'C' && p.role !== 'QB' : dd < 11;
    if (toward) {
      steer(m, p, spot.x, spot.y, dt);
      return;
    }
  }

  if (c) {
    const carrierOffense = c.side === p.side;
    if (carrierOffense) {
      if (P[ball.carrier] === p) {
        runWithBall(m, p, dt);
        return;
      }
      // Run play: the running back takes the handoff from the QB.
      if (m.offPlay === 'run' && !m.picked && p.slot === 2 && c.role === 'QB') {
        steer(m, p, c.x, c.y + d * 0.8, dt);
        return;
      }
      // Pass routes until the ball is past the line or handed off.
      const stillPassing = c.role === 'QB' && passerBehindLine(m) && m.offPlay !== 'run';
      if (offense && stillPassing && p.route.length) {
        const wp = p.route[0];
        if (dist(p, wp) < 1) {
          if (p.route.length > 1) p.route.shift();
          else {
            // End of the route: drift to stay open.
            steer(m, p, p.x + Math.sin(m.clock * 1.3 + p.slot) * 2 * d, p.y, dt, 0.4);
            return;
          }
        }
        steer(m, p, wp.x, wp.y, dt);
        return;
      }
      if (p.role === 'QB' && stillPassing) {
        // Drop back a few steps and stand in the pocket.
        const drop = m.los - 6 * dirOf(m.poss);
        steer(m, p, CX + Math.sin(m.clock) * 1.5 * dirOf(m.poss), drop, dt, 0.6);
        return;
      }
      // Block: get between the ball carrier and the nearest chaser.
      let best = -1;
      let bd = Infinity;
      for (let j = 0; j < P.length; j++) {
        const o = P[j];
        if (o.side === p.side || o.down > 0 || o.engaged > 0) continue;
        const dd = dist(o, c) + dist(o, p) * 0.7;
        if (dd < bd) {
          bd = dd;
          best = j;
        }
      }
      if (best >= 0) {
        const o = P[best];
        steer(m, p, (o.x + c.x) / 2 * 0.35 + o.x * 0.65, (o.y + c.y) / 2 * 0.35 + o.y * 0.65, dt);
      } else steer(m, p, p.x, p.y + d * 5, dt);
      return;
    }

    // Defense while the ball is held.
    // On a run, defenders in coverage take a moment to see it's a run.
    const fooled = m.offPlay === 'run' && !m.picked && m.clock < 1.1 - m.stats[p.side].defense * 0.05;
    const qbPassing = fooled || (c.role === 'QB' && passerBehindLine(m) && m.offPlay !== 'run');
    if (!qbPassing || p.mark === -2) {
      const l = lead(m, p, c);
      steer(m, p, l.x, l.y, dt);
      return;
    }
    const sharp = 0.75 + m.stats[p.side].defense * 0.05;
    if (p.mark >= 0) {
      const r = P[p.mark];
      // Stay a step downfield of the receiver.
      const rd = dirOf(m.poss);
      steer(m, p, r.x + r.pvx * 0.3, r.y + rd * 1.2 + r.pvy * 0.3, dt, sharp);
      return;
    }
    if (p.zone) {
      // Guard the zone; chase anyone who runs into it.
      let near: Player | null = null;
      let nd = 9;
      for (let s = 2; s < 6; s++) {
        const r = P[offIdx(m, s)];
        const dd = dist(r, p.zone);
        if (dd < nd) {
          nd = dd;
          near = r;
        }
      }
      if (near) steer(m, p, (near.x + p.zone.x) / 2, near.y + dirOf(m.poss) * 1.5, dt, sharp);
      else steer(m, p, p.zone.x, p.zone.y, dt, 0.6);
      return;
    }
    steer(m, p, c.x, c.y, dt);
    return;
  }
  steer(m, p, p.x, p.y, dt, 0.3);
}

/** A computer ball carrier: run for the goal, around the nearest tackler. */
function runWithBall(m: Match, p: Player, dt: number): void {
  const P = m.players;
  const d = dirOf(p.side);
  if (p.role === 'QB' && passerBehindLine(m) && m.offPlay !== 'run') {
    const drop = m.los - 6 * d;
    steer(m, p, CX + Math.sin(m.clock) * 1.5 * dirOf(m.poss), drop, dt, 0.6);
    return;
  }
  let ax = 0;
  for (const o of P) {
    if (o.side === p.side || o.down > 0) continue;
    const dy = (o.y - p.y) * d;
    if (dy < -1 || dy > 8) continue;
    const dx = p.x - o.x;
    const dd = Math.hypot(dx, dy);
    if (dd < 7) ax += (dx >= 0 ? 1 : -1) * (7 - dd) * 0.8;
  }
  // Stay away from the sidelines.
  if (p.x < 5) ax += 3;
  if (p.x > W - 5) ax -= 3;
  steer(m, p, p.x + ax, p.y + d * 6, dt);
}

function cpuQB(m: Match, rand: () => number): void {
  const P = m.players;
  const qb = P[offIdx(m, 1)];
  let pressure = Infinity;
  for (let s = 0; s < 6; s++) pressure = Math.min(pressure, dist(P[defIdx(m, s)], qb));
  if (m.clock < m.cpuThrowAt && pressure > 2.4) return;
  // Pick the most open receiver, liking deeper ones a bit.
  let best = -1;
  let bestScore = -Infinity;
  for (let s = 2; s < 6; s++) {
    const i = offIdx(m, s);
    const r = P[i];
    let open = Infinity;
    for (let t = 0; t < 6; t++) open = Math.min(open, dist(P[defIdx(m, t)], r));
    const depth = (r.y - m.los) * dirOf(m.poss);
    const score = Math.min(open, 7) * 1.4 + Math.max(-2, Math.min(depth, 25)) * 0.12 + rand() * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best < 0) return;
  const r = P[best];
  const flight = dist(qb, r) / passSpeed(m);
  throwBall(m, { x: r.x + r.vx * flight, y: r.y + r.vy * flight }, best, rand);
}

function passSpeed(m: Match): number {
  return 17 + m.stats[m.poss].passing * 1.3 + plus(m.players[offIdx(m, 1)]) * 0.8;
}

function throwBall(m: Match, spot: Vec, target: number, rand: () => number): void {
  const P = m.players;
  const qb = P[m.ball.carrier];
  const pass = m.stats[m.poss].passing;
  const maxRange = 34 + pass * 3 + plus(qb) * 3;
  let dx = spot.x - qb.x;
  let dy = spot.y - qb.y;
  let len = Math.hypot(dx, dy);
  if (len < 1) {
    dy = dirOf(m.poss);
    len = 1;
  }
  if (len > maxRange) {
    dx *= maxRange / len;
    dy *= maxRange / len;
    len = maxRange;
  }
  // Wobble: worse with longer throws and weaker arms.
  const wob = (0.25 + (7 - pass) * 0.12) * (0.4 + len / 25) * (1 - plus(qb) * 0.12);
  const toX = qb.x + dx + (rand() - 0.5) * 2 * wob;
  const toY = qb.y + dy + (rand() - 0.5) * 2 * wob;
  // Who is it for? The teammate nearest the landing spot.
  if (target < 0) {
    let bd = Infinity;
    for (let s = 2; s < 6; s++) {
      const i = offIdx(m, s);
      const dd = dist(P[i], { x: toX, y: toY });
      if (dd < bd) {
        bd = dd;
        target = i;
      }
    }
  }
  const b = m.ball;
  b.state = 'air';
  b.fromX = qb.x;
  b.fromY = qb.y;
  b.toX = toX;
  b.toY = toY;
  b.t = 0;
  b.dur = Math.max(0.35, len / passSpeed(m));
  b.target = target;
  b.thrower = m.poss;
  m.events.push({ kind: 'throw', side: m.poss });
}

/** The pass comes down: catch, interception or incomplete. */
function arrive(m: Match, rand: () => number): void {
  const P = m.players;
  const b = m.ball;
  const spot = { x: b.toX, y: b.toY };
  const off = m.poss;
  let bestO = -1;
  let dO = Infinity;
  let bestD = -1;
  let dD = Infinity;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (p.down > 0) continue;
    const dd = dist(p, spot);
    if (p.side === off) {
      if (p.role === 'QB' || p.role === 'C') continue;
      if (dd < dO) {
        dO = dd;
        bestO = i;
      }
    } else if (dd < dD) {
      dD = dd;
      bestD = i;
    }
  }
  const outOfBounds = spot.x < 0 || spot.x > W || spot.y < -10 || spot.y > 110;
  const catchR = 1.9;
  if (!outOfBounds && bestD >= 0 && dD < 1.4 && dD < dO - 0.2) {
    const pickChance = 0.28 + m.stats[1 - off].defense * 0.04 + plus(P[bestD]) * 0.04;
    if (rand() < pickChance) {
      // Intercepted! The defense runs it back.
      b.state = 'held';
      b.carrier = bestD;
      m.next = null;
      m.events.push({ kind: 'pick', side: P[bestD].side, text: P[bestD].name });
      turnoverLive(m);
      return;
    }
    endIncomplete(m, 'Knocked away!');
    return;
  }
  if (!outOfBounds && bestO >= 0 && dO < catchR) {
    let chance = 0.82 + m.stats[off].passing * 0.025 - (dO / catchR) * 0.15 + plus(P[bestO]) * 0.035;
    if (bestD >= 0 && dD < 1.8) chance -= (1.8 - dD) * 0.25;
    if (rand() < chance) {
      b.state = 'held';
      b.carrier = bestO;
      b.z = 1;
      giveControl(m, bestO, offIdx(m, 1));
      m.events.push({ kind: 'catch', side: off, text: P[bestO].name });
      return;
    }
    endIncomplete(m, 'Dropped it!');
    return;
  }
  endIncomplete(m, outOfBounds ? 'Out of bounds. Incomplete.' : 'Incomplete.');
}

/** The defense has the ball during a live play (an interception). */
function turnoverLive(m: Match): void {
  const P = m.players;
  const c = P[m.ball.carrier];
  // From now on the intercepting side is "on offense" for running and tackling.
  m.poss = c.side;
  m.offPlay = 'run';
  giveControl(m, m.ball.carrier);
  for (const p of P) {
    p.engaged = 0;
    p.engagedWith = -1;
    p.mark = -2;
    p.route = [];
  }
  m.los = c.y;
  m.result = 'INTERCEPTED!';
  m.picked = true;
}

function endIncomplete(m: Match, text: string): void {
  m.ball.state = 'dead';
  m.events.push({ kind: 'incomplete' });
  finish(m, m.los, text, m.poss, false);
}

function endPlay(m: Match, y: number, text: string, carrierSide: Side): void {
  m.ball.state = 'dead';
  finish(m, y, m.picked ? `INTERCEPTED! ${text}` : text, carrierSide, m.picked);
}

/** Work out the next down from where the play ended. */
function finish(m: Match, y: number, text: string, side: Side, turnover: boolean): void {
  m.phase = 'dead';
  m.timer = 0;
  m.plays++;
  m.picked = false;
  const d = dirOf(side);
  y = Math.max(0.5, Math.min(99.5, y));
  if (turnover) {
    m.next = { poss: side, los: y, turnover: true, score: false };
    m.result = text;
    m.events.push({ kind: 'turnover', side, text });
    return;
  }
  const gained = (y - m.los) * d;
  m.yards[side] += Math.round(gained);
  text = `${text}, ${gainText(gained)}`;
  if ((y - m.togo) * d >= 0) {
    m.next = { poss: side, los: y, turnover: false, score: false };
    m.down = 0; // becomes 1 in advance()
    m.togo = clampGoal(side, y + 10 * d);
    m.result = `${text}. FIRST DOWN!`;
    m.events.push({ kind: 'first', side });
    return;
  }
  if (m.down >= 4) {
    const other = (1 - side) as Side;
    m.next = { poss: other, los: y, turnover: true, score: false };
    m.result = `${text}. Turnover on downs!`;
    m.events.push({ kind: 'turnover', side: other, text: 'Turnover on downs' });
    return;
  }
  m.next = { poss: side, los: y, turnover: false, score: false };
  m.result = text;
}

function touchdown(m: Match, side: Side): void {
  m.ball.state = 'dead';
  m.phase = 'dead';
  m.timer = 0;
  m.plays++;
  m.picked = false;
  m.score[side] += 7;
  m.tds[side]++;
  const scorer = m.players[m.ball.carrier];
  m.result = scorer?.name ? `TOUCHDOWN ${scorer.name.toUpperCase()}!` : 'TOUCHDOWN!';
  m.events.push({ kind: 'td', side, text: scorer?.name });
  m.next = { poss: (1 - side) as Side, los: -1, turnover: true, score: true };
}

function safety(m: Match, carrierSide: Side): void {
  const other = (1 - carrierSide) as Side;
  m.ball.state = 'dead';
  m.phase = 'dead';
  m.timer = 0;
  m.plays++;
  m.picked = false;
  m.score[other] += 2;
  m.result = 'SAFETY! 2 points';
  m.events.push({ kind: 'safety', side: other });
  m.next = { poss: other, los: -1, turnover: true, score: true };
}

/** Move on to the next play (or end the game). */
function advance(m: Match): void {
  const n = m.next;
  m.next = null;
  if (m.score[0] >= m.target || m.score[1] >= m.target) {
    m.phase = 'over';
    m.winner = m.score[0] >= m.target ? 0 : 1;
    m.events.push({ kind: 'over', side: m.winner });
    return;
  }
  if (!n) {
    m.phase = 'call';
    formation(m);
    return;
  }
  if (n.score) {
    startDrive(m, n.poss);
    return;
  }
  if (n.turnover) {
    m.poss = n.poss;
    m.los = n.los;
    m.down = 1;
    m.togo = clampGoal(n.poss, n.los + 10 * dirOf(n.poss));
  } else {
    m.los = n.los;
    m.down++;
  }
  m.phase = 'call';
  formation(m);
}

/** The offense kicks a field goal instead of running a play. */
export function kickFieldGoal(m: Match, good: boolean): void {
  if (m.phase !== 'call') return;
  const side = m.poss;
  m.phase = 'dead';
  m.timer = 0;
  m.plays++;
  m.ball.state = 'dead';
  if (good) {
    m.score[side] += 3;
    m.result = 'FIELD GOAL IS GOOD! +3';
    m.events.push({ kind: 'fg-good', side });
    m.next = { poss: (1 - side) as Side, los: -1, turnover: true, score: true };
  } else {
    m.result = 'Field goal MISSED!';
    m.events.push({ kind: 'fg-miss', side });
    const other = (1 - side) as Side;
    // The other team takes over where the kick was (or their own 20).
    const own = Math.max(20, ownYard(other, m.los));
    m.next = { poss: other, los: other === 0 ? own : 100 - own, turnover: true, score: false };
  }
}

/** Kick it away on 4th down. */
export function punt(m: Match, rand = Math.random): void {
  if (m.phase !== 'call') return;
  const side = m.poss;
  const other = (1 - side) as Side;
  const kick = 36 + rand() * 14;
  let land = m.los + kick * dirOf(side);
  // Into the end zone: touchback at the 20.
  let own = ownYard(other, land);
  if (own <= 0) own = 20;
  land = other === 0 ? own : 100 - own;
  m.phase = 'dead';
  m.timer = 0;
  m.plays++;
  m.ball.state = 'dead';
  m.result = `PUNT! ${Math.round(kick)} yards`;
  m.events.push({ kind: 'punt', side });
  m.next = { poss: other, los: land, turnover: true, score: false };
}

/** How likely the computer's kicker makes one from this far. */
export function fgOdds(distance: number): number {
  return Math.max(0.2, Math.min(0.97, 1.05 - (distance - 20) * 0.017));
}

/** The other team's coach picks a play (or kicks). */
export function cpuCall(m: Match, rand = Math.random): 'kick' | 'punt' | OffPlay {
  const ytg = Math.abs(m.togo - m.los);
  if (m.down === 4) {
    const fd = kickDistance(m);
    const behind = m.score[m.poss] < m.score[1 - m.poss];
    if (ytg <= 2 && ownYard(m.poss, m.los) > 45) return 'run';
    if (fd <= 48) return 'kick';
    if (behind && ownYard(m.poss, m.los) > 55 && ytg < 6) return rand() < 0.5 ? 'slants' : 'deep';
    return 'punt';
  }
  if (ytg <= 2) return rand() < 0.65 ? 'run' : 'slants';
  const r = rand();
  if (rand() < 0.28) return ytg >= 10 || rand() < 0.5 ? 'corner' : 'cross';
  if (ytg >= 10) return r < 0.4 ? 'deep' : r < 0.75 ? 'slants' : r < 0.9 ? 'screen' : 'run';
  return r < 0.25 ? 'deep' : r < 0.55 ? 'slants' : r < 0.75 ? 'screen' : 'run';
}

export function cpuDefense(m: Match, rand = Math.random): DefPlay {
  const ytg = Math.abs(m.togo - m.los);
  const r = rand();
  if (ytg > 3 && rand() < 0.2) return 'net';
  if (ytg >= 9) return r < 0.5 ? 'zone' : r < 0.8 ? 'man' : 'blitz';
  if (ytg <= 3) return r < 0.45 ? 'blitz' : 'man';
  return r < 0.35 ? 'blitz' : r < 0.7 ? 'man' : 'zone';
}

/** The ball is with the offense, waiting for a play (for the screen). */
export function downText(m: Match): string {
  const ord = ['1st', '2nd', '3rd', '4th'][Math.max(0, Math.min(3, m.down - 1))];
  const ytg = Math.abs(m.togo - m.los);
  const atGoal = m.togo === goalOf(m.poss);
  const yards = atGoal ? 'Goal' : ytg < 1 ? 'inches' : String(Math.round(ytg));
  return `${ord} & ${yards}`;
}

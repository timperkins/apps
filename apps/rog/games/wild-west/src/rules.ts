// The rules of a showdown, with no screen or network: rounds, scoring, the gold field, the bots.

import type { Stage } from '../../../shared/levels';

/** bottles: a gold rush with bottles thrown in the air. */
export type Kind = 'draw' | 'gold' | 'bottles';

/** A showdown: three quick draws with two gold rushes between them. */
export const ROUNDS: Kind[] = ['draw', 'gold', 'draw', 'gold', 'draw'];

/** After DRAW!, how long you have before your shot counts as a miss. */
export const DRAW_WINDOW = 2500;
/** Countdown before the gold rush, then how long it lasts. */
export const GOLD_COUNTDOWN = 3000;
export const GOLD_MS = 20000;

/** A draw result: reaction time in ms, or one of these. */
export const EARLY = -1;
export const MISSED = -2;

/** Points for a quick draw, by place among the players who drew in time. */
const DRAW_POINTS = [25, 15, 10];
const DRAW_POINTS_REST = 5;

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

export interface Row {
  id: number;
  /** Draw: ms (or EARLY / MISSED). Gold: nuggets. */
  v: number;
  pts: number;
}

/** Scores a quick draw: fastest first; too-soon and missed shots get nothing. */
export function scoreDraw(shots: [id: number, ms: number][]): Row[] {
  const good = shots.filter(([, ms]) => ms >= 0).sort((a, b) => a[1] - b[1]);
  const bad = shots.filter(([, ms]) => ms < 0).sort((a, b) => b[1] - a[1]);
  const rows: Row[] = [];
  let place = 0;
  good.forEach(([id, ms], i) => {
    // a tie shares the better place
    if (i > 0 && ms !== good[i - 1][1]) place = i;
    rows.push({ id, v: ms, pts: DRAW_POINTS[place] ?? DRAW_POINTS_REST });
  });
  for (const [id, ms] of bad) rows.push({ id, v: ms, pts: 0 });
  return rows;
}

/** Scores a gold rush: every nugget is a point. */
export function scoreGold(counts: [id: number, gold: number][]): Row[] {
  return counts
    .slice()
    .sort((a, b) => b[1] - a[1])
    .map(([id, g]) => ({ id, v: g, pts: Math.max(0, g) }));
}

/** Timing for one quick draw, the same on every device. */
export interface DrawPlan {
  /** ms after the round starts when the bandit pops up. */
  drawAt: number;
  /** ms when a cow pops up first instead (don't splash the cow!), or 0. */
  fakeAt: number;
}

export function planDraw(seed: number, roundIndex: number, sneaky = 0): DrawPlan {
  const r = rng(seed);
  const drawAt = 2400 + Math.floor(r() * 3200);
  // from the second draw on, a cow sometimes pops up first
  const fake = r() < (roundIndex >= 2 ? 0.6 : 0) + sneaky;
  const fakeAt = fake ? 1500 + Math.floor(r() * Math.max(0, drawAt - 2600)) : 0;
  return { drawAt, fakeAt };
}

export type ItemKind = 'nugget' | 'big' | 'snake';

export interface Item {
  /** ms after GO when it shows up, and how long it stays. */
  t: number;
  life: number;
  /** Where, from 0 to 1 across and down the play area. */
  x: number;
  y: number;
  kind: ItemKind;
}

export const ITEM_VALUE: Record<ItemKind, number> = { nugget: 1, big: 3, snake: -2 };

/** The gold field for a rush. Everyone with the same seed gets the same nuggets in the same spots. */
export function goldField(seed: number, speed = 1): Item[] {
  const r = rng(seed);
  const items: Item[] = [];
  let t = 300;
  while (t < GOLD_MS - 600) {
    const roll = r();
    const kind: ItemKind = roll < 0.12 ? 'big' : roll < 0.3 ? 'snake' : 'nugget';
    // things come faster as the rush goes on
    const life = kind === 'big' ? 1000 : 1500 - (t / GOLD_MS) * 400;
    items.push({ t, life: life / speed, x: 0.1 + r() * 0.8, y: 0.12 + r() * 0.76, kind });
    t += (260 + r() * 420 - (t / GOLD_MS) * 120) / speed;
  }
  return items;
}

/** The most gold anyone can get from a field. */
export function maxGold(items: Item[]): number {
  return items.reduce((s, it) => s + Math.max(0, ITEM_VALUE[it.kind]), 0);
}

export interface Bot {
  name: string;
  color: string;
  /** Typical reaction time in ms, and the share of gold they grab. */
  react: number;
  grab: number;
}

/** The outlaws you face in a solo showdown. */
export const BOTS: Bot[] = [
  { name: 'Dusty Dan', color: '#c9a36b', react: 520, grab: 0.42 },
  { name: 'Lasso Lou', color: '#8fd06a', react: 430, grab: 0.52 },
  { name: 'Cactus Kid', color: '#5bb6e0', react: 360, grab: 0.6 },
];

/** A town on the trail: who is waiting there and what they play. */
export interface Town extends Stage {
  rounds: Kind[];
  outlaws: Bot[];
  /** How much more often the cow pops up first, 0 to 1. */
  sneaky: number;
  /** How fast gold and bottles come and go (1 is normal). */
  speed: number;
}

export const TOWNS: Town[] = [
  { name: 'Dusty Gulch', note: 'Three outlaws and five rounds.', rounds: ROUNDS, outlaws: BOTS, sneaky: 0, speed: 1 },
  {
    name: 'Bottle Creek', note: 'New game: splash the flying bottles!', mood: 'dawn', rounds: ['draw', 'bottles', 'draw', 'gold', 'bottles', 'draw'], sneaky: 0, speed: 1,
    outlaws: [{ name: 'Rusty Rose', color: '#e0738a', react: 480, grab: 0.45 }, { name: 'Whiskers', color: '#b9b2a4', react: 420, grab: 0.52 }, { name: 'Tin Can Tom', color: '#6fb6c9', react: 380, grab: 0.58 }],
  },
  {
    name: 'Cow Corner', note: 'So many cows. Look before you splash!', mood: 'dusk', rounds: ['draw', 'draw', 'gold', 'draw', 'draw', 'bottles', 'draw'], sneaky: 0.8, speed: 1.05,
    outlaws: [{ name: 'Moo Molly', color: '#d9a066', react: 440, grab: 0.5 }, { name: 'Big Beef', color: '#a85a48', react: 390, grab: 0.55 }, { name: 'Lasso Lou', color: '#8fd06a', react: 370, grab: 0.58 }],
  },
  {
    name: 'Gold Mountain', note: 'Gold everywhere, and it goes fast.', mood: 'fog', rounds: ['gold', 'draw', 'gold', 'draw', 'gold', 'draw', 'gold'], sneaky: 0.2, speed: 1.25,
    outlaws: [{ name: 'Nugget Ned', color: '#e6b83c', react: 460, grab: 0.6 }, { name: 'Pickaxe Pat', color: '#7f8fa6', react: 400, grab: 0.62 }, { name: 'Granny Gold', color: '#c77dff', react: 420, grab: 0.66 }],
  },
  {
    name: 'Rattlesnake Pass', note: 'Watch out: five outlaws in a dust storm.', mood: 'sand', rounds: ['draw', 'gold', 'draw', 'bottles', 'draw', 'gold', 'draw'], sneaky: 0.3, speed: 1.15,
    outlaws: [{ name: 'Slither Sid', color: '#7ea653', react: 400, grab: 0.56 }, { name: 'Dusty Dan', color: '#c9a36b', react: 450, grab: 0.5 }, { name: 'Viper Vi', color: '#4fa38a', react: 350, grab: 0.62 }, { name: 'Boots', color: '#b0563a', react: 430, grab: 0.52 }, { name: 'Spurs', color: '#8a93c9', react: 390, grab: 0.58 }],
  },
  {
    name: 'Midnight Station', note: 'It is dark, and they are quick.', mood: 'night', rounds: ['draw', 'bottles', 'draw', 'bottles', 'draw', 'gold', 'draw'], sneaky: 0.3, speed: 1.2,
    outlaws: [{ name: 'Shadow', color: '#6f7690', react: 340, grab: 0.6 }, { name: 'Night Owl', color: '#a08cc9', react: 370, grab: 0.64 }, { name: 'Whistling Will', color: '#d08c4a', react: 390, grab: 0.62 }],
  },
  {
    name: 'Thunder Ridge', note: 'Eight rounds in the rain.', mood: 'storm', rounds: ['draw', 'gold', 'bottles', 'draw', 'gold', 'bottles', 'draw', 'draw'], sneaky: 0.35, speed: 1.3,
    outlaws: [{ name: 'Lightning Lil', color: '#f0d24a', react: 320, grab: 0.62 }, { name: 'Boom Boom', color: '#d65a4a', react: 360, grab: 0.66 }, { name: 'Stormy', color: '#5f9ad6', react: 350, grab: 0.64 }, { name: 'Puddles', color: '#6ac7b5', react: 400, grab: 0.6 }],
  },
  {
    name: 'High Noon', note: 'Black Hat Jack, the fastest splasher in the West.', rounds: ['draw', 'gold', 'draw', 'bottles', 'draw', 'gold', 'draw', 'bottles', 'draw'], sneaky: 0.35, speed: 1.3,
    outlaws: [{ name: 'Black Hat Jack', color: '#4a4650', react: 290, grab: 0.7 }, { name: 'Dakota', color: '#c98a5a', react: 350, grab: 0.64 }, { name: 'Cactus Kid', color: '#5bb6e0', react: 340, grab: 0.62 }],
  },
];

/** A bot's shot in a quick draw: a bit faster each round, and now and then too soon. */
export function botShot(bot: Bot, roundIndex: number, r: () => number): number {
  if (r() < 0.06) return EARLY;
  return Math.round(bot.react - roundIndex * 12 + (r() - 0.5) * 160);
}

export function botGold(bot: Bot, items: Item[], r: () => number): number {
  return Math.round(maxGold(items) * bot.grab * (0.8 + r() * 0.35));
}

/** Adds a round's points to the running totals, highest total first. */
export function addTotals(totals: Map<number, number>, rows: Row[]): [id: number, total: number][] {
  for (const row of rows) totals.set(row.id, (totals.get(row.id) ?? 0) + row.pts);
  return [...totals].sort((a, b) => b[1] - a[1]);
}

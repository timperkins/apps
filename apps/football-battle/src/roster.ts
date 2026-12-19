// Your star players: names, 1-5 stars and school years, recruiting, and how a
// roster turns into a lineup on the field. Other teams get made-up stars too.

import type { Lineup, Star } from './sim';
import { rating, type Team } from './teams';

export type Pos = 'QB' | 'RB' | 'WR1' | 'WR2' | 'TE' | 'OL' | 'DL' | 'LB' | 'DB' | 'K';
export const POSITIONS: Pos[] = ['QB', 'RB', 'WR1', 'WR2', 'TE', 'OL', 'DL', 'LB', 'DB', 'K'];
export const POS_NAMES: Record<Pos, string> = {
  QB: 'Quarterback',
  RB: 'Running back',
  WR1: 'Receiver',
  WR2: 'Receiver',
  TE: 'Tight end',
  OL: 'Blocker',
  DL: 'Pass rusher',
  LB: 'Linebacker',
  DB: 'Cornerback',
  K: 'Kicker',
};
export const YEARS = ['FR', 'SO', 'JR', 'SR'];

export interface Athlete {
  pos: Pos;
  name: string;
  stars: number;
  /** 1 freshman ... 4 senior. */
  year: number;
  num: number;
}

const FIRST = [
  'Zip', 'Tank', 'Rocket', 'Ace', 'Dash', 'Moose', 'Blaze', 'Juke', 'Biscuit', 'Turbo', 'Sonny', 'Duke',
  'Chip', 'Bolt', 'Rex', 'Ziggy', 'Hank', 'Leo', 'Max', 'Kai', 'Theo', 'Jax', 'Milo', 'Otis', 'Gus', 'Remy',
  'Nico', 'Beau', 'Ollie', 'Rafa', 'Dex', 'Cruz', 'Tito', 'Bo', 'Ike', 'Mack', 'Pip', 'Sal', 'Vin', 'Wes',
];
const LAST = [
  'Malone', 'Rivers', 'Stone', 'Brooks', 'Thunder', 'McFast', 'Hill', 'Booker', 'Crumb', 'Wheeler', 'Banks',
  'Lightfoot', 'Fox', 'Bear', 'Sparks', 'Hammer', 'Moon', 'Rocket', 'Pebble', 'Valley', 'Breeze', 'Oakley',
  'Fuller', 'Waffle', 'Gale', 'Peak', 'Quick', 'Hollis', 'Dunn', 'Marsh', 'Swift', 'Pike', 'Burns', 'Kane',
];
const NUMS: Record<Pos, [number, number]> = {
  QB: [1, 19],
  RB: [20, 39],
  WR1: [80, 89],
  WR2: [10, 19],
  TE: [40, 49],
  OL: [60, 79],
  DL: [90, 99],
  LB: [50, 59],
  DB: [20, 39],
  K: [2, 9],
};

export function randomName(rand = Math.random): string {
  return `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`;
}

export function makeAthlete(pos: Pos, stars: number, year: number, rand = Math.random): Athlete {
  const [a, b] = NUMS[pos];
  return { pos, name: randomName(rand), stars: clampStars(stars), year, num: a + Math.floor(rand() * (b - a + 1)) };
}

export function clampStars(s: number): number {
  return Math.max(1, Math.min(5, Math.round(s)));
}

/** A fresh team: mostly 2 and 3 star players of mixed years. */
export function starterRoster(): Athlete[] {
  return POSITIONS.map((pos) => makeAthlete(pos, Math.random() < 0.6 ? 2 : 3, 1 + Math.floor(Math.random() * 4)));
}

export function starText(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/** What a recruit costs to sign. */
export function recruitCost(stars: number): number {
  return 10 + stars * stars * 12;
}

/** New recruits after a game. More fans means better players want to come. */
export function rollRecruits(fans: number, count = 3): Athlete[] {
  const out: Athlete[] = [];
  const boost = Math.min(1.6, fans / 250);
  for (let i = 0; i < count; i++) {
    const pos = POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
    const r = Math.random();
    const stars = 1 + Math.floor(Math.pow(r, 1.6 - boost * 0.5) * 4.99 * (0.55 + boost * 0.28));
    out.push(makeAthlete(pos, stars, Math.random() < 0.8 ? 1 : 2));
  }
  return out;
}

function star(a: Athlete | undefined, fallback = 3): Star {
  return a ? { name: a.name, stars: a.stars, num: a.num } : { name: '', stars: fallback, num: 0 };
}

/** Your roster on the field. Spots with no star player are average teammates. */
export function lineupOf(roster: Athlete[]): Lineup {
  const by = (p: Pos) => roster.find((a) => a.pos === p);
  const filler = (num: number, stars = 3): Star => ({ name: '', stars, num });
  const ol = by('OL');
  const dl = by('DL');
  return {
    off: [star(ol), star(by('QB')), star(by('RB')), star(by('WR1')), star(by('WR2')), star(by('TE'))].map((s, i) =>
      s.num ? s : filler([64, 7, 32, 11, 84, 19][i]),
    ),
    def: [star(dl), filler(97, dl ? Math.max(2, dl.stars - 1) : 3), star(by('LB')), star(by('DB')), filler(26), filler(31)].map((s, i) =>
      s.num ? s : filler([90, 99, 52, 22, 26, 31][i], s.stars),
    ),
  };
}

/** Kicker's stars (for the field goal arrow). */
export function kickerStars(roster: Athlete[]): number {
  return roster.find((a) => a.pos === 'K')?.stars ?? 3;
}

/** A computer team's stars: better teams have more, and playoff teams get a bump. */
export function cpuRoster(t: Team, bump = 0): Athlete[] {
  // Same names every time for the same team.
  let seed = 0;
  for (const ch of t.id) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
  seed = seed || 1;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const base = 1.6 + (rating(t) - 12) * 0.35 + bump;
  return POSITIONS.map((pos) => makeAthlete(pos, base + rand() * 1.6, 1 + Math.floor(rand() * 4), rand));
}

/** End of a season: seniors graduate (walk-ons take their spots) and everyone else may get better. */
export function graduate(roster: Athlete[]): { roster: Athlete[]; left: Athlete[]; improved: Athlete[] } {
  const left: Athlete[] = [];
  const improved: Athlete[] = [];
  const next = roster.map((a) => {
    if (a.year >= 4) {
      left.push(a);
      return makeAthlete(a.pos, Math.random() < 0.5 ? 1 : 2, 1);
    }
    const b = { ...a, year: a.year + 1 };
    if (b.stars < 5 && Math.random() < 0.45) {
      b.stars++;
      improved.push(b);
    }
    return b;
  });
  return { roster: next, left, improved };
}

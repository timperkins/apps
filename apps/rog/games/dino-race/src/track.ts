// The jungle track: the same seed builds the same track on every device, so everyone races the same course.

/** Where the finish line is, in world units. 10 world units = 1 metre. */
export const FINISH = 12000;
/** Where the first obstacle can be, so the start is clear. */
const FIRST = 800;

/** log: jump it. rock: jump it (taller). mud: slows you down unless you jump it. boost: speed arrows. */
export type ThingKind = 'log' | 'rock' | 'mud' | 'boost';

export interface Thing {
  kind: ThingKind;
  /** Left edge. */
  x: number;
  w: number;
  /** Height (0 for flat things). */
  h: number;
}

/** A river you have to jump over. */
export interface Gap {
  x: number;
  w: number;
}

export interface Fruit {
  x: number;
  y: number;
  taken: boolean;
}

export interface Track {
  things: Thing[];
  gaps: Gap[];
  fruit: Fruit[];
}

export const SIZE: Record<ThingKind, [number, number]> = {
  log: [46, 26],
  rock: [44, 44],
  mud: [130, 0],
  boost: [70, 0],
};

export function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The river under x, if any. */
export function gapAt(track: Track, x: number): Gap | null {
  for (const g of track.gaps) if (x > g.x && x < g.x + g.w) return g;
  return null;
}

export function buildTrack(seed: number): Track {
  const r = rng(seed);
  const things: Thing[] = [];
  const gaps: Gap[] = [];
  const fruit: Fruit[] = [];
  const arc = (x0: number, n: number, high: number) => {
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      fruit.push({ x: x0 + i * 34, y: 30 + Math.sin(f * Math.PI) * high, taken: false });
    }
  };
  // a row of fruit on the straight before the first obstacle
  arc(420, 4, 0);
  let x = FIRST;
  while (x < FINISH - 500) {
    const d = x / FINISH; // 0 at the start, 1 at the finish: things get closer and harder
    const roll = r();
    let kind: ThingKind | 'gap' | 'fruit';
    if (x < 1600) kind = roll < 0.6 ? 'log' : roll < 0.85 ? 'mud' : 'fruit';
    else if (roll < 0.26) kind = 'log';
    else if (roll < 0.26 + 0.16 + d * 0.08) kind = 'rock';
    else if (roll < 0.64 + d * 0.06) kind = 'gap';
    else if (roll < 0.78) kind = 'mud';
    else if (roll < 0.88) kind = 'boost';
    else kind = 'fruit';

    let w = 0;
    if (kind === 'gap') {
      w = Math.round(70 + r() * (40 + d * 40)); // 70 to 150 wide: a held jump clears 230
      gaps.push({ x, w });
      if (r() < 0.5) arc(x + w / 2 - 34, 3, 90);
    } else if (kind === 'fruit') {
      w = 4 * 34;
      arc(x, 4, r() < 0.5 ? 0 : 70);
    } else {
      w = SIZE[kind][0];
      things.push({ kind, x, w, h: SIZE[kind][1] });
      // fruit up high over some logs and rocks: a reward for a big jump
      if ((kind === 'log' || kind === 'rock') && r() < 0.45) arc(x + w / 2, 1, kind === 'rock' ? 125 : 105);
      // a second log right after the first, later on
      if (kind === 'log' && d > 0.35 && r() < 0.3) {
        const x2 = x + w + 150 + r() * 60;
        things.push({ kind: 'log', x: x2, w: SIZE.log[0], h: SIZE.log[1] });
        w = x2 + SIZE.log[0] - x;
      }
    }
    // room to land and get going before the next thing
    const space = 340 + r() * 240 - d * 120;
    x += w + space;
  }
  return { things, gaps, fruit };
}

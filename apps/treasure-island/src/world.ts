// The island: made from a seed, so every device in a game builds the same one.

import type { Stage } from './levels';

/** One island of the voyage: what grows there, who guards it and how much gold you need to sail on. */
export interface Isle extends Stage {
  /** Gold needed (bag and ship together) to open the next island. */
  goal: number;
  /** Seconds on the island. */
  time: number;
  pirates: number;
  /** Pirate speed and eyesight compared to the first island. */
  speed?: number;
  see?: number;
  /** How rich the chests are. */
  rich?: number;
  palms?: number;
  rocks?: number;
  bushes?: number;
  /** Pools of quicksand. They slow everyone down, pirates too. */
  quick?: number;
  /** The captain: fast, sharp-eyed, and takes everything in your bag. */
  captains?: number;
  /** Only the light of your lantern. */
  dark?: boolean;
  sand?: string;
  grass?: string;
  ground?: 'grass' | 'snow' | 'moon' | 'dirt' | 'leaves';
}
export const ISLES: Isle[] = [
  { name: 'Palm Island', note: 'Find 60 gold in 2½ minutes.', goal: 60, time: 150, pirates: 3 },
  { name: 'Windy Cay', note: 'Rainy and rocky. Find 90 gold.', mood: 'rain', goal: 90, time: 160, pirates: 3, palms: 50, rocks: 46 },
  { name: 'Quicksand Bay', note: 'Quicksand slows you down, but pirates too. 110 gold.', goal: 110, time: 170, pirates: 4, quick: 16, grass: '#d8d080' },
  { name: 'Moonlight Isle', note: 'It is night. Listen for pirates! 130 gold.', mood: 'night', goal: 130, time: 180, pirates: 4, rich: 1.2 },
  { name: 'Captain’s Rock', note: 'The captain takes ALL the gold in your bag. 150 gold.', goal: 150, time: 180, pirates: 3, captains: 1, rocks: 40, rich: 1.3, sand: '#d8c8b0' },
  { name: 'Autumn Island', note: 'Thick woods, and sharp-eyed pirates. 180 gold.', mood: 'dusk', goal: 180, time: 190, pirates: 5, see: 1.2, palms: 95, bushes: 40, rich: 1.4, ground: 'leaves', grass: '#e0b080' },
  { name: 'Snow Island', note: 'Treasure under the snow. 210 gold.', mood: 'snow', goal: 210, time: 190, pirates: 5, speed: 1.08, rich: 1.5, sand: '#dfe6ec', ground: 'snow', grass: '#eef4fa', palms: 40, rocks: 44 },
  { name: 'Foggy Swamp', note: 'Fog and quicksand everywhere. 240 gold.', mood: 'fog', goal: 240, time: 200, pirates: 5, quick: 28, bushes: 50, captains: 1, rich: 1.7, ground: 'dirt', grass: '#98a070' },
  { name: 'Volcano Island', note: 'Black sand and two captains. 280 gold.', mood: 'embers', goal: 280, time: 210, pirates: 4, captains: 2, speed: 1.08, rich: 1.9, rocks: 60, palms: 30, sand: '#6a5f5a', ground: 'dirt', grass: '#7a6a5c' },
  { name: 'Skull Island', note: 'Pitch dark, full of pirates and gold. 350 gold!', mood: 'night', dark: true, goal: 350, time: 230, pirates: 6, captains: 2, quick: 12, speed: 1.1, rich: 2.4 },
];
/** The island being played, and how long a round on it lasts. */
export let ISLE = ISLES[0];
export let ROUND = ISLE.time;
export function setIsle(i: number): number {
  const n = Math.max(0, Math.min(ISLES.length - 1, Math.floor(i) || 0));
  ISLE = ISLES[n];
  ROUND = ISLE.time;
  return n;
}

export const CX = 1000,
  CY = 1000;
/** Your ship's dock: gold you bring here is safe from pirates. */
export const SAFE_R = 85;
export const PLAYER_R = 14;
export const PIRATE_R = 15;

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

export interface Thing {
  x: number;
  y: number;
  r: number;
  kind: 'palm' | 'rock' | 'bush' | 'quick';
}

export class Island {
  private ph: number[];
  things: Thing[] = [];
  dock: { x: number; y: number };
  ship: { x: number; y: number };

  constructor(public seed: number) {
    const r = rng(seed);
    this.ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
    const dockA = Math.PI / 2;
    const e = this.edge(dockA);
    this.dock = { x: CX + Math.cos(dockA) * (e - 45), y: CY + Math.sin(dockA) * (e - 45) };
    this.ship = { x: CX + Math.cos(dockA) * (e + 75), y: CY + Math.sin(dockA) * (e + 75) };
    const place = (n: number, kind: Thing['kind'], rmin: number, rmax: number) => {
      for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
        const x = CX + (r() * 2 - 1) * 900,
          y = CY + (r() * 2 - 1) * 900;
        const rad = rmin + r() * (rmax - rmin);
        if (!this.isLand(x, y, 70)) continue;
        if (Math.hypot(x - this.dock.x, y - this.dock.y) < SAFE_R + 70) continue;
        if (Math.hypot(x - CX, y - CY) < 120) continue;
        if (this.things.some(t => Math.hypot(t.x - x, t.y - y) < t.r + rad + 40)) continue;
        this.things.push({ x, y, r: rad, kind });
        i++;
      }
    };
    place(ISLE.palms ?? 70, 'palm', 13, 16);
    place(ISLE.rocks ?? 22, 'rock', 18, 30);
    place(ISLE.bushes ?? 18, 'bush', 14, 18);
    place(ISLE.quick ?? 0, 'quick', 34, 52);
  }

  /** How far the shore is from the middle, in this direction. */
  edge(a: number) {
    const [p, q, s, t] = this.ph;
    return 760 + 70 * Math.sin(3 * a + p) + 45 * Math.sin(5 * a + q) + 25 * Math.sin(9 * a + s) + 12 * Math.sin(13 * a + t);
  }

  /** On land, at least `margin` in from the water. */
  isLand(x: number, y: number, margin = 0) {
    const dx = x - CX,
      dy = y - CY;
    return Math.hypot(dx, dy) < this.edge(Math.atan2(dy, dx)) - margin;
  }

  /** Can something this big stand here? */
  free(x: number, y: number, rad: number) {
    if (!this.isLand(x, y, rad * 0.5)) return false;
    for (const t of this.things) {
      // bushes are soft: you walk through them
      if (t.kind === 'bush' || t.kind === 'quick') continue;
      const block = t.kind === 'palm' ? 8 : t.r;
      if (Math.hypot(t.x - x, t.y - y) < block + rad) return false;
    }
    return true;
  }

  inSafe(x: number, y: number, extra = 0) {
    return Math.hypot(x - this.dock.x, y - this.dock.y) < SAFE_R + extra;
  }

  /** How fast you can walk here: quicksand holds your feet. */
  pace(x: number, y: number) {
    return this.things.some(t => t.kind === 'quick' && Math.hypot(t.x - x, t.y - y) < t.r) ? 0.4 : 1;
  }

  /** A random open spot on land, away from the shore and the dock. */
  spot(r: () => number, margin = 70): { x: number; y: number } {
    for (let i = 0; i < 400; i++) {
      const x = CX + (r() * 2 - 1) * 860,
        y = CY + (r() * 2 - 1) * 860;
      if (!this.isLand(x, y, margin) || !this.free(x, y, 26) || this.inSafe(x, y, 120)) continue;
      return { x, y };
    }
    return { x: CX + 150, y: CY };
  }

  /** Moves something toward (x+dx, y+dy), sliding along trees and the shore. */
  move(x: number, y: number, dx: number, dy: number, rad: number, avoidSafe = false) {
    const ok = (nx: number, ny: number) => this.free(nx, ny, rad) && !(avoidSafe && this.inSafe(nx, ny, rad + 6));
    if (ok(x + dx, y + dy)) return { x: x + dx, y: y + dy, hit: false };
    if (ok(x + dx, y)) return { x: x + dx, y, hit: true };
    if (ok(x, y + dy)) return { x, y: y + dy, hit: true };
    return { x, y, hit: true };
  }

  outline(n: number, inset = 0): [number, number][] {
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        e = this.edge(a) - inset;
      pts.push([CX + Math.cos(a) * e, CY + Math.sin(a) * e]);
    }
    return pts;
  }
}

// The 18 holes of Puttpocalypse, in three worlds of six.
// Every hole lives in a 360 x 640 world. Angles are degrees: 0 = right, 90 = down, -90 = up.
import { rect, type HoleDef, type Zone } from './physics';

export interface World {
  name: string;
  hazardName: string;
  sky: [string, string];
  turf: [string, string];
  wall: string;
  wallHi: string;
  hazard: 'water' | 'lava' | 'void';
  flag: string;
}

export const WORLDS: World[] = [
  {
    name: 'Grassy Moon',
    hazardName: 'Splash!',
    sky: ['#1b2a6b', '#070b24'],
    turf: ['#52b847', '#48a83e'],
    wall: '#7a4f33',
    wallHi: '#c08a5a',
    hazard: 'water',
    flag: '#ff3b5c',
  },
  {
    name: 'Lava Land',
    hazardName: 'Toasted!',
    sky: ['#4a0d12', '#120306'],
    turf: ['#7d5bbf', '#6f4fb0'],
    wall: '#2b1a24',
    wallHi: '#ff7a2a',
    hazard: 'lava',
    flag: '#ffd23a',
  },
  {
    name: 'Frost Galaxy',
    hazardName: 'Lost in space!',
    sky: ['#0b1a3a', '#01030c'],
    turf: ['#2fa59a', '#2a968c'],
    wall: '#9fb6c9',
    wallHi: '#f2fbff',
    hazard: 'void',
    flag: '#5ff0ff',
  },
];

export const HOLES: HoleDef[] = [
  // ---------- World 1: Grassy Moon ----------
  {
    name: 'Tee Time',
    par: 2,
    tee: [180, 520],
    cup: [180, 140],
    bounds: rect(100, 80, 160, 500),
    bumpers: [{ x: 180, y: 330, r: 16 }],
  },
  {
    name: 'Dogleg Drift',
    par: 3,
    tee: [110, 520],
    cup: [255, 140],
    bounds: [
      [60, 570],
      [160, 570],
      [160, 230],
      [305, 230],
      [305, 80],
      [60, 80],
    ],
    bumpers: [{ x: 95, y: 115, r: 14 }],
    sand: [{ x: 190, y: 185, w: 70, h: 45 }],
  },
  {
    name: 'Bumper Bonanza',
    par: 3,
    tee: [180, 545],
    cup: [180, 110],
    bounds: rect(60, 70, 240, 520),
    bumpers: [
      { x: 180, y: 410, r: 16 },
      { x: 115, y: 330, r: 14 },
      { x: 245, y: 330, r: 14 },
      { x: 180, y: 260, r: 16 },
      { x: 115, y: 190, r: 14 },
      { x: 245, y: 190, r: 14 },
      { x: 180, y: 165, r: 10 },
    ],
  },
  {
    name: 'Portal Party',
    par: 2,
    tee: [180, 550],
    cup: [222, 140],
    bounds: rect(60, 60, 240, 540),
    walls: [rect(100, 90, 160, 10), rect(100, 240, 160, 10), rect(100, 90, 10, 160), rect(250, 90, 10, 160)],
    portals: [{ a: [180, 420], b: [138, 220] }],
    bumpers: [
      { x: 95, y: 330, r: 13 },
      { x: 265, y: 330, r: 13 },
    ],
  },
  {
    name: 'Windmill Whirl',
    par: 3,
    tee: [180, 545],
    cup: [180, 140],
    bounds: rect(70, 70, 220, 520),
    walls: [rect(70, 315, 88, 12), rect(202, 315, 88, 12)],
    spinners: [{ x: 180, y: 321, len: 46, speed: 1.7, arms: 4 }],
    bumpers: [
      { x: 110, y: 200, r: 12 },
      { x: 250, y: 200, r: 12 },
    ],
  },
  {
    name: 'Sandy Snake',
    par: 3,
    tee: [100, 545],
    cup: [250, 120],
    bounds: rect(50, 60, 260, 540),
    walls: [rect(50, 415, 180, 12), rect(130, 235, 180, 12)],
    sand: [
      { x: 240, y: 290, w: 70, h: 90 },
      { x: 55, y: 110, w: 60, h: 90 },
    ],
    hazard: [{ cx: 180, cy: 330, r: 26 }],
  },

  // ---------- World 2: Lava Land ----------
  {
    name: 'Lava Bridge',
    par: 3,
    tee: [180, 550],
    cup: [255, 130],
    bounds: rect(40, 60, 280, 540),
    hazard: [rect2(40, 220, 120, 220), rect2(200, 220, 120, 220)],
    bumpers: [{ x: 110, y: 130, r: 13 }],
  },
  {
    name: 'Slider Gates',
    par: 3,
    tee: [180, 550],
    cup: [180, 110],
    bounds: rect(70, 60, 220, 540),
    movers: [
      { x: 88, y: 430, w: 80, h: 18, dx: 104, dy: 0, period: 3 },
      { x: 192, y: 300, w: 80, h: 18, dx: -104, dy: 0, period: 2.4 },
      { x: 88, y: 180, w: 80, h: 18, dx: 104, dy: 0, period: 3.6, phase: 0.5 },
    ],
  },
  {
    name: 'Boost Loop',
    par: 3,
    tee: [85, 550],
    cup: [275, 500],
    bounds: rect(40, 60, 280, 540),
    walls: [rect(130, 190, 100, 410)],
    boosts: [
      { x: 50, y: 300, w: 70, h: 60, dir: -90 },
      { x: 150, y: 80, w: 60, h: 90, dir: 0 },
      { x: 240, y: 250, w: 70, h: 60, dir: 90 },
    ],
    sand: [{ x: 240, y: 560, w: 80, h: 40 }],
  },
  {
    name: 'Black Hole Bend',
    par: 3,
    tee: [180, 555],
    cup: [180, 110],
    bounds: rect(40, 60, 280, 540),
    hazard: [{ cx: 180, cy: 330, r: 30 }],
    wells: [{ x: 180, y: 330, r: 125, strength: 900 }],
  },
  {
    name: 'Portal Maze',
    par: 3,
    tee: [180, 560],
    cup: [110, 120],
    bounds: rect(40, 60, 280, 540),
    walls: [rect(40, 230, 280, 12), rect(40, 420, 280, 12)],
    portals: [
      { a: [85, 480], b: [270, 370] },
      { a: [90, 290], b: [270, 180] },
      { a: [280, 500], b: [180, 580] },
    ],
    bumpers: [{ x: 180, y: 330, r: 14 }],
    hazard: [rect2(150, 60, 60, 60)],
  },
  {
    name: 'Crusher Canyon',
    par: 3,
    tee: [180, 570],
    cup: [180, 100],
    bounds: rect(110, 50, 140, 560),
    movers: [
      { x: 110, y: 450, w: 70, h: 30, dx: 52, dy: 0, period: 2 },
      { x: 180, y: 330, w: 70, h: 30, dx: -52, dy: 0, period: 1.7 },
      { x: 110, y: 210, w: 70, h: 30, dx: 52, dy: 0, period: 2.3, phase: 0.3 },
    ],
    sand: [{ x: 115, y: 130, w: 30, h: 50 }, { x: 215, y: 130, w: 30, h: 50 }],
  },

  // ---------- World 3: Frost Galaxy ----------
  {
    name: 'Ice Rink',
    par: 2,
    tee: [180, 520],
    cup: [180, 140],
    bounds: [
      [100, 80],
      [260, 80],
      [300, 120],
      [300, 540],
      [260, 580],
      [100, 580],
      [60, 540],
      [60, 120],
    ],
    ice: [rect2(60, 80, 240, 500)],
    hazard: [
      { cx: 88, cy: 108, r: 22 },
      { cx: 272, cy: 108, r: 22 },
      { cx: 88, cy: 552, r: 22 },
      { cx: 272, cy: 552, r: 22 },
    ],
    bumpers: [
      { x: 130, y: 300, r: 13 },
      { x: 230, y: 300, r: 13 },
      { x: 180, y: 230, r: 13 },
    ],
  },
  {
    name: 'Twin Twisters',
    par: 3,
    tee: [180, 550],
    cup: [180, 120],
    bounds: rect(60, 60, 240, 540),
    spinners: [
      { x: 120, y: 330, len: 56, speed: 2, arms: 2 },
      { x: 240, y: 330, len: 56, speed: -2, arms: 2 },
    ],
    bumpers: [{ x: 180, y: 330, r: 9 }],
    ice: [rect2(60, 400, 240, 90)],
  },
  {
    name: 'Gravity Garden',
    par: 3,
    tee: [90, 550],
    cup: [90, 130],
    bounds: rect(40, 60, 280, 540),
    walls: [rect(40, 320, 200, 14)],
    wells: [
      { x: 90, y: 130, r: 90, strength: 650 },
      { x: 330, y: 430, r: 110, strength: -700 },
    ],
    hazard: [{ cx: 290, cy: 150, r: 24 }],
  },
  {
    name: 'Slippery Slider',
    par: 3,
    tee: [180, 550],
    cup: [100, 130],
    cupMove: { dx: 160, dy: 0, period: 4 },
    bounds: rect(60, 60, 240, 540),
    ice: [rect2(60, 250, 240, 150)],
    bumpers: [
      { x: 120, y: 460, r: 13 },
      { x: 240, y: 460, r: 13 },
    ],
  },
  {
    name: 'Pinball Wizard',
    par: 3,
    tee: [180, 565],
    cup: [180, 105],
    bounds: rect(40, 50, 280, 560),
    walls: [
      [
        [40, 430],
        [110, 500],
        [40, 500],
      ],
      [
        [320, 430],
        [320, 500],
        [250, 500],
      ],
    ],
    bumpers: [
      { x: 120, y: 200, r: 18 },
      { x: 240, y: 200, r: 18 },
      { x: 180, y: 285, r: 18 },
      { x: 100, y: 360, r: 14 },
      { x: 260, y: 360, r: 14 },
      { x: 180, y: 160, r: 9 },
    ],
    boosts: [{ x: 155, y: 470, w: 50, h: 50, dir: -90 }],
  },
  {
    name: 'PUTTPOCALYPSE',
    par: 5,
    tee: [180, 585],
    cup: [120, 100],
    cupMove: { dx: 120, dy: 0, period: 3.5 },
    bounds: rect(40, 40, 280, 580),
    hazard: [rect2(40, 470, 110, 90), rect2(210, 470, 110, 90)],
    walls: [rect(40, 395, 120, 12), rect(200, 395, 120, 12), rect(40, 245, 280, 12)],
    spinners: [{ x: 180, y: 401, len: 42, speed: 2.2, arms: 3 }],
    movers: [{ x: 58, y: 320, w: 70, h: 16, dx: 174, dy: 0, period: 2.8 }],
    portals: [
      { a: [70, 290], b: [290, 215] },
      { a: [290, 290], b: [70, 215] },
    ],
    bumpers: [
      { x: 80, y: 150, r: 12 },
      { x: 280, y: 150, r: 12 },
    ],
    wells: [{ x: 180, y: 160, r: 60, strength: -500 }],
  },
];

function rect2(x: number, y: number, w: number, h: number) {
  return { x, y, w, h };
}

// ---------- the backwards course: all 18 holes flipped left to right, and everything that moves is faster ----------
const flipX = (x: number, w = 0) => 360 - x - w;
function flip(h: HoleDef): HoleDef {
  const pt = ([x, y]: [number, number]): [number, number] => [flipX(x), y];
  const zone = (z: Zone): Zone => ('w' in z ? { ...z, x: flipX(z.x, z.w) } : { ...z, cx: flipX(z.cx) });
  return {
    ...h,
    name: `Backwards ${h.name}`,
    tee: pt(h.tee),
    cup: pt(h.cup),
    cupMove: h.cupMove && { ...h.cupMove, dx: -h.cupMove.dx, period: h.cupMove.period * 0.85 },
    // turned round, so the outline still goes the same way about
    bounds: h.bounds.map(pt).reverse(),
    walls: h.walls?.map((w) => w.map(pt).reverse()),
    bumpers: h.bumpers?.map((b) => ({ ...b, x: flipX(b.x) })),
    sand: h.sand?.map(zone),
    ice: h.ice?.map(zone),
    hazard: h.hazard?.map(zone),
    boosts: h.boosts?.map((b) => ({ ...b, x: flipX(b.x, b.w), dir: 180 - b.dir })),
    portals: h.portals?.map((p) => ({ ...p, a: pt(p.a), b: pt(p.b) })),
    movers: h.movers?.map((m) => ({ ...m, x: flipX(m.x, m.w), dx: -m.dx, period: m.period * 0.8 })),
    spinners: h.spinners?.map((s) => ({ ...s, x: flipX(s.x), speed: -s.speed * 1.25 })),
    wells: h.wells?.map((w) => ({ ...w, x: flipX(w.x) })),
  };
}
export const BACKWARDS: HoleDef[] = HOLES.map(flip);

export const worldOf = (hole: number) => WORLDS[Math.floor(hole / 6)];

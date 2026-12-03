// Shadowpaw's heists. Each map is a grid of tiles:
//   #  wall               .  floor              ,  carpet
//   P  start              X  getaway van        T  the big treasure
//   $  gem                B  crate (hide)       p  potted plant (hide)
//   D  display case       t  desk / table       g  gadget refill
//   r  red keycard        b  blue keycard       1  red door   2  blue door
//   s  switch: turns off every laser with group 1
// Guards walk their path (tile coords) in a loop. Lasers go from wall tile `a` to
// wall tile `b`; `on`/`off` make them blink, `move` slides them back and forth.

export type Pt = [number, number];
export type TreasureKind = 'idol' | 'diamond' | 'crown' | 'scarab' | 'egg' | 'star';

export interface GuardDef {
  path: Pt[];
  speed?: number;
}
export interface CamDef {
  x: number;
  y: number;
  dir: number; // degrees: 0 right, 90 down
  sweep: number; // degrees each way
  speed?: number;
}
export interface LaserDef {
  a: Pt;
  b: Pt;
  on?: number;
  off?: number;
  phase?: number;
  move?: Pt; // slides this many tiles and back
  moveSpeed?: number;
  group?: number;
}
export interface Tip {
  x: number;
  y: number;
  text: string;
}
export interface Theme {
  bg: string;
  floor: string;
  floor2: string;
  carpet: string;
  wall: string;
  wallTop: string;
  dark: number; // how dark the night overlay is (0..1)
}
export interface LevelDef {
  name: string;
  sub: string;
  treasure: TreasureKind;
  treasureName: string;
  map: string[];
  guards: GuardDef[];
  cams?: CamDef[];
  lasers?: LaserDef[];
  tips?: Tip[];
  gadgets: { smoke: number; toy: number; zap: number };
  theme: Theme;
}

export const LEVELS: LevelDef[] = [
  {
    name: 'The Sleepy Museum',
    sub: 'Swipe the Golden Banana Idol',
    treasure: 'idol',
    treasureName: 'Golden Banana Idol',
    map: [
      '##############################',
      '#P....#.......$......#.......#',
      '#.....#..............#..D.D..#',
      '#..p..#...D......D...#.......#',
      '#.....#..............#...T...#',
      '#.....#....$....$....#.......#',
      '#.....######...#######..D.D..#',
      '#............................#',
      '#.....######...#######.......#',
      '#XX...#..$...........#########',
      '#XX...#......B.......#.......#',
      '#.....#...D......D...#...$...#',
      '#..$..#..............#.......#',
      '#.....#.......$......#...B...#',
      '#.....#..........$...........#',
      '#.......................$....#',
      '##############################',
    ],
    guards: [
      { path: [[8, 7], [19, 7]], speed: 55 },
      { path: [[8, 10], [19, 10], [19, 14], [8, 14]] },
    ],
    lasers: [{ a: [21, 6], b: [21, 8], on: 2.2, off: 1.6 }],
    tips: [
      { x: 2, y: 1, text: 'Move with WASD or the arrow keys. Hold Shift to run (running is noisy!)' },
      { x: 3, y: 3, text: 'Stand in a plant or a crate and nobody can see you.' },
      { x: 4, y: 7, text: 'Guards see in their flashlight cone. Stay out of it!' },
      { x: 18, y: 7, text: 'Lasers ring the alarm. Wait for the beam to blink off, then go!' },
      { x: 25, y: 5, text: 'Grab the treasure, then sneak back to your van.' },
      { x: 9, y: 2, text: 'Grab the gems for a star. Space uses a gadget, Q / E or 1-3 picks one.' },
    ],
    gadgets: { smoke: 1, toy: 1, zap: 0 },
    theme: { bg: '#141026', floor: '#5a4a6e', floor2: '#544563', carpet: '#7a3550', wall: '#2a2340', wallTop: '#433a63', dark: 0.5 },
  },
  {
    name: 'Gemstone Gallery',
    sub: 'Nab the Mega Moon Diamond',
    treasure: 'diamond',
    treasureName: 'Mega Moon Diamond',
    map: [
      '################################',
      '#XX.....#.......$.......#......#',
      '#XX.....#...............#..T...#',
      '#.......#..D...D...D....#......#',
      '#...P...................#......#',
      '#.......#.$...$...$...$........#',
      '#..p....#...............#......#',
      '#.......#..D...D...D....#......#',
      '#.......#...............#......#',
      '###.#####.......$.......###.####',
      '#.......##########.######......#',
      '#.......................#......#',
      '#..$....#...............#..$...#',
      '#.......#..B.....B......#......#',
      '#.......#...............#......#',
      '#..p....#....$.....$...........#',
      '#.......#...............#......#',
      '#....$..#.......B.......#..p...#',
      '#.......#...............#......#',
      '################################',
    ],
    guards: [
      { path: [[10, 2], [22, 2], [22, 8], [10, 8]] },
      { path: [[9, 12], [22, 12], [22, 17], [9, 17]] },
      { path: [[26, 11], [29, 11], [29, 17], [26, 17]], speed: 50 },
    ],
    cams: [
      { x: 30, y: 0, dir: 125, sweep: 35 },
      { x: 16, y: 0, dir: 90, sweep: 55, speed: 0.6 },
    ],
    lasers: [
      { a: [24, 4], b: [24, 6], on: 2, off: 1.5 },
      { a: [26, 9], b: [28, 9], on: 1.8, off: 1.4, phase: 1 },
    ],
    tips: [
      { x: 6, y: 4, text: 'Security cameras sweep back and forth. If the red cone sees you, the alarm rings!' },
      { x: 4, y: 11, text: 'Throw a Squeaky Toy (Space) and guards walk over to check it out.' },
    ],
    gadgets: { smoke: 1, toy: 2, zap: 1 },
    theme: { bg: '#0e1a24', floor: '#3f5c66', floor2: '#3a545e', carpet: '#2d6f73', wall: '#1d2b33', wallTop: '#34505c', dark: 0.55 },
  },
  {
    name: 'Bank of Bigbucks',
    sub: 'Crack the vault for the Crown of Coins',
    treasure: 'crown',
    treasureName: 'Crown of Coins',
    map: [
      '##################################',
      '#XX......#.........#.............#',
      '#XX......#..t...t..#...$.....$...#',
      '#........#.........#.............#',
      '#..P.....#....$....#..B.......B..#',
      '#........#..t...t..#.............#',
      '#..p.....#.........#.....r.......#',
      '#........###...#####.............#',
      '#................................#',
      '#........###...#####1#############',
      '#..$.....#.........#.............#',
      '#........#..B....$.#..$.......b..#',
      '#........#.........#.............#',
      '#........#..t...t..#......B......#',
      '#........#.........#####2#########',
      '#..p.....#.........#.............#',
      '#..................#...D..T..D...#',
      '#....$...#....g....#......g......#',
      '##################################',
    ],
    guards: [
      { path: [[2, 8], [31, 8]], speed: 62 },
      { path: [[21, 2], [31, 2], [31, 6], [21, 6]] },
      { path: [[11, 11], [17, 11], [17, 16], [11, 16]] },
      { path: [[21, 15], [32, 15]], speed: 50 },
    ],
    cams: [
      { x: 16, y: 9, dir: 270, sweep: 60, speed: 0.7 },
      { x: 33, y: 15, dir: 180, sweep: 30 },
    ],
    lasers: [{ a: [22, 9], b: [22, 14], move: [8, 0], moveSpeed: 0.7 }],
    tips: [
      { x: 25, y: 6, text: 'A keycard! Red cards open red doors.' },
      { x: 4, y: 8, text: 'The vault is behind two locked doors. Find the red card first.' },
    ],
    gadgets: { smoke: 2, toy: 2, zap: 1 },
    theme: { bg: '#10180f', floor: '#5c6a4e', floor2: '#566347', carpet: '#7a1f2a', wall: '#22301f', wallTop: '#3d5236', dark: 0.55 },
  },
  {
    name: 'Pyramid of Pharaoh Fluff',
    sub: 'Snatch the Sparkle Scarab',
    treasure: 'scarab',
    treasureName: 'Sparkle Scarab',
    map: [
      '##################################',
      '#........#.......$.......#.......#',
      '#..P.....#...............#...$...#',
      '#........#..D.........D..#.......#',
      '#..p.....#...............#.......#',
      '#........#....#######....#..p....#',
      '#XX......#....#.....#....#.......#',
      '#XX...........#..T..#............#',
      '#........#....#.....#....#.......#',
      '#........#....###.###....#.......#',
      '#.$......#...............#...$...#',
      '#........#..D.........D..#.......#',
      '#........#.......$.......#.......#',
      '###.########.#######.#######.#####',
      '#................................#',
      '#..B.....$........s.......$...B..#',
      '#................................#',
      '##################################',
    ],
    guards: [
      { path: [[11, 2], [23, 2], [23, 11], [11, 11]], speed: 65 },
      { path: [[1, 15], [32, 15]], speed: 58 },
      { path: [[27, 1], [31, 1], [31, 12], [27, 12]] },
    ],
    cams: [{ x: 25, y: 3, dir: 180, sweep: 40, speed: 0.8 }],
    lasers: [
      { a: [16, 9], b: [18, 9], group: 1 },
      { a: [9, 5], b: [14, 5], move: [0, 4], moveSpeed: 0.9 },
      { a: [20, 9], b: [25, 9], move: [0, -4], moveSpeed: 0.9 },
      { a: [6, 13], b: [6, 17], on: 1.5, off: 1.5 },
      { a: [24, 13], b: [24, 17], on: 1.5, off: 1.5, phase: 1.5 },
    ],
    tips: [
      { x: 17, y: 11, text: 'The tomb door laser never blinks. Find the switch to turn it off!' },
      { x: 18, y: 14, text: 'Step on the switch to turn off the tomb laser.' },
    ],
    gadgets: { smoke: 2, toy: 2, zap: 1 },
    theme: { bg: '#1e140a', floor: '#b08a52', floor2: '#a6814b', carpet: '#8a5a2a', wall: '#5a3f22', wallTop: '#7d5a32', dark: 0.5 },
  },
  {
    name: 'Midnight Mansion',
    sub: 'Pinch the Royal Dragon Egg',
    treasure: 'egg',
    treasureName: 'Royal Dragon Egg',
    map: [
      '####################################',
      '#......#.........#.......#.........#',
      '#..P...#..p...p..#..t.t..#..D...D..#',
      '#......#.........#.......#.........#',
      '#......#....$....#...$...#....T....#',
      '#..p...#.........#.......#.........#',
      '#......###.#########.#####..D...D..#',
      '#......#.................#.........#',
      '#......#.................####2######',
      '#..........,,,,,,,,,,,.............#',
      '#XX....#...,,,,,,,,,,,.............#',
      '#XX....#...,,,p,,,p,,,.......$.....#',
      '#......#...,,,,,,,,,,,.............#',
      '#......#...........g...............#',
      '#####.######.######1################',
      '#.......#.........#..........#.....#',
      '#..$....#...r.....#....$.....#..b..#',
      '#.......#.........#..........#.....#',
      '#..B....#...t.t...#..t....t..#..p..#',
      '#.................#................#',
      '#.......#.........#..........#.....#',
      '####################################',
    ],
    guards: [
      { path: [[9, 9], [33, 9], [33, 13], [9, 13]], speed: 65 },
      { path: [[1, 19], [16, 19]], speed: 55 },
      { path: [[20, 15], [28, 15], [28, 20], [20, 20]] },
      { path: [[27, 3], [33, 3], [33, 5], [27, 5]], speed: 45 },
      { path: [[9, 2], [15, 2], [15, 5], [9, 5]], speed: 50 },
    ],
    cams: [
      { x: 25, y: 8, dir: 135, sweep: 40 },
      { x: 8, y: 15, dir: 35, sweep: 35, speed: 0.6 },
    ],
    lasers: [
      { a: [4, 14], b: [6, 14], on: 2, off: 1.2 },
      { a: [24, 14], b: [24, 21], move: [-4, 0], moveSpeed: 0.8 },
    ],
    tips: [{ x: 11, y: 9, text: 'Big party hall! Hide behind the plants when the guard comes by.' }],
    gadgets: { smoke: 2, toy: 3, zap: 1 },
    theme: { bg: '#170b1e', floor: '#6b4a3a', floor2: '#634435', carpet: '#5b2a6e', wall: '#2e1a35', wallTop: '#4f2f5c', dark: 0.62 },
  },
  {
    name: 'Sky Tower Vault',
    sub: 'Grab the Shooting Star itself',
    treasure: 'star',
    treasureName: 'Shooting Star',
    map: [
      '####################################',
      '#XX.....#..........#........#......#',
      '#XX.....#..$....$..#..t..t..#..$...#',
      '#.......#..........#........#......#',
      '#...P...#....pp....#...r....#..B...#',
      '#.......#..........#........#......#',
      '#..p....###.####.###....$...#......#',
      '#..................................#',
      '#.......####.###################.###',
      '#.......#...........#.........#....#',
      '#..$....#..D.....D..#..t...t..#....#',
      '#.......#...........#.........#..$.#',
      '#.......#.....$.....1....b....#....#',
      '#..B....#...........#.........#....#',
      '#.......#..D.....D..#..t...t..#....#',
      '#.......#...........#.........#....#',
      '####.######.################2#######',
      '#.........................#........#',
      '#..g....$.......p.........#..D.D...#',
      '#.........................#...T....#',
      '#....B.......$.......B....#..D.D...#',
      '#.........................#........#',
      '####################################',
    ],
    guards: [
      { path: [[1, 7], [34, 7]], speed: 70 },
      { path: [[9, 1], [18, 1], [18, 5], [9, 5]] },
      { path: [[22, 10], [29, 10], [29, 14], [22, 14]], speed: 55 },
      { path: [[1, 17], [25, 17], [25, 21], [1, 21]], speed: 70 },
      { path: [[28, 17], [34, 17], [34, 21], [28, 21]], speed: 50 },
      { path: [[9, 9], [19, 9], [19, 15], [9, 15]] },
    ],
    cams: [
      { x: 24, y: 0, dir: 90, sweep: 50, speed: 0.7 },
      { x: 35, y: 9, dir: 180, sweep: 30 },
      { x: 27, y: 22, dir: 270, sweep: 45, speed: 0.9 },
    ],
    lasers: [
      { a: [26, 18], b: [35, 18], on: 1.6, off: 1.2 },
      { a: [14, 6], b: [14, 8], on: 1.2, off: 1.6 },
      { a: [28, 6], b: [28, 8], on: 1.2, off: 1.6, phase: 0.8 },
      { a: [27, 16], b: [27, 22], move: [7, 0], moveSpeed: 0.7 },
      { a: [8, 16], b: [8, 22], move: [10, 0], moveSpeed: 0.5 },
    ],
    tips: [{ x: 4, y: 3, text: 'The final heist! Red card, then blue card, then the Star. Good luck, Shadowpaw.' }],
    gadgets: { smoke: 3, toy: 3, zap: 2 },
    theme: { bg: '#070b1c', floor: '#3b4a78', floor2: '#36446e', carpet: '#1f6a8a', wall: '#141c3a', wallTop: '#2c3c72', dark: 0.6 },
  },
];

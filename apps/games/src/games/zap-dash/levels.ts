// Zap Dash levels, built from hand-made chunks glued side by side.
// Every chunk is bottom-aligned into a 16-row level. The ground surface is row 13.
//
// Legend
//   .  empty          #  solid ground       =  one-way platform    X  crumbling block
//   ^  spikes         L  lava               ?  bonus block (bolts)  S  spring
//   o  bolt           *  star (3 per level) H  heart                C  checkpoint
//   F  goal flag      P  start              !  tip sign             K  King Glorp (boss)
//   M  moving platform (side to side)       V  moving platform (up and down)
//   g  Gloop (walks)  b  Buzz (flies)       s  Spikeback (only dash beats it)
//   h  Hopper (jumps) t  Turret (shoots)

export const ROWS = 16;
export const TILE = 32;

export type ThemeId = 'hills' | 'caves' | 'magma' | 'sky';

export interface LevelDef {
  id: string; // "1-1"
  name: string;
  theme: ThemeId;
  chunks: string[];
  tips: string[];
}

export const WORLDS: { name: string; theme: ThemeId }[] = [
  { name: 'Sunpop Hills', theme: 'hills' },
  { name: 'Glimmer Caves', theme: 'caves' },
  { name: 'Magma Works', theme: 'magma' },
  { name: 'Stormcloud Keep', theme: 'sky' },
];

const G = (w: number) => '#'.repeat(w);

const CHUNKS: Record<string, string[]> = {
  start: [
    '....................',
    '..P..!...o.o.o......',
    G(20),
    G(20),
    G(20),
  ],
  steps: [
    '........................',
    '...........ooo..........',
    '....oo....#####...oo....',
    '...####...#####..####...',
    '...####...#####..####..g',
    G(24),
    G(24),
    G(24),
  ],
  pit: [
    '........ooo.........',
    '....................',
    '..............g.....',
    '#######...##########',
    '#######...##########',
    '#######...##########',
  ],
  bumps: [
    '.......?...?............',
    '........................',
    '........................',
    '....g........g.....o.o..',
    G(24),
    G(24),
    G(24),
  ],
  plats: [
    '.............*........',
    '...........=====......',
    '......................',
    '......=====...........',
    '......................',
    '..o.o...........b.....',
    G(22),
    G(22),
    G(22),
  ],
  check: [
    '................',
    '....o..C...o....',
    G(16),
    G(16),
    G(16),
  ],
  dashgap: [
    '........o.o.o........',
    '.....................',
    '.....................',
    '..!..................',
    '#####......##########',
    '#####......##########',
    '#####......##########',
  ],
  // a low secret ledge under a dash gap, with a star
  dashstar: [
    '........o.o.o........',
    '.....................',
    '.....................',
    '.....................',
    '#####......##########',
    '#####...*..##########',
    '#####.====.##########',
  ],
  gloopfield: [
    '..........ooooo.........',
    '.........=======........',
    '........................',
    '...g.....g......g....H..',
    G(24),
    G(24),
    G(24),
  ],
  goal: [
    '......................',
    '...o.o.o.....F........',
    G(22),
    G(22),
    G(22),
  ],
  spring: [
    '........o*o.........',
    '.......=====........',
    '....................',
    '....................',
    '....................',
    '....................',
    '..!.S..........h....',
    G(20),
    G(20),
    G(20),
  ],
  springhill: [
    '.............ooo.......',
    '.......................',
    '.......................',
    '............#######....',
    '............#######....',
    '............#######....',
    '............#######....',
    '...b...S....#######..g.',
    G(23),
    G(23),
    G(23),
  ],
  buzzpit: [
    '.....o.......o......',
    '.....b.......b......',
    '....................',
    '....................',
    '####...######...####',
    '####...######...####',
    '####...######...####',
  ],
  hoppers: [
    '.......?......?.........',
    '........................',
    '........................',
    '...h.......h.....h..o.o.',
    G(24),
    G(24),
    G(24),
  ],
  starspring: [
    '...*................',
    '..===...............',
    '....................',
    '....................',
    '....................',
    '....................',
    '....................',
    '.........S.....o.o..',
    G(20),
    G(20),
    G(20),
  ],
  wall: [
    '..........ooo.........',
    '.....#..##########....',
    '.....#..##########....',
    '.....#..##########....',
    '.....#..##########....',
    '.....#..##########....',
    '.....#..##########....',
    '.!......##########....',
    '........##########....',
    G(22),
    G(22),
    G(22),
  ],
  crumble: [
    '........o.o.o.......',
    '....................',
    '....................',
    '..!.................',
    '####XXXXXXXXXXX#####',
    '####...........#####',
    '####...........#####',
  ],
  oneways: [
    '..........ooo...........',
    '.........=====..........',
    '........................',
    '.....=====......=====...',
    '........................',
    '...b.......s............',
    G(24),
    G(24),
    G(24),
  ],
  spikes: [
    '.......ooo.....ooo......',
    '........................',
    '........................',
    '.......^^^.......^^^....',
    G(24),
    G(24),
    G(24),
  ],
  cavewall: [
    '..*.......................',
    '.###......................',
    '.#........................',
    '.#..#.....................',
    '.#..#.....ooo.............',
    '.#..#....#####............',
    '.#..#.........##..........',
    '.#..#.............##......',
    '.......s..................',
    '.......................g..',
    G(26),
    G(26),
    G(26),
  ],
  crumbletower: [
    '..........*.........',
    '.........XXX........',
    '....................',
    '......XXX...XXX.....',
    '....................',
    '...XXX.........XXX..',
    '....................',
    '.......o.o.o........',
    G(20),
    G(20),
    G(20),
  ],
  lavapit: [
    '...........o............',
    '........................',
    '..........M.............',
    '........................',
    '#####..............#####',
    '#####LLLLLLLLLLLLLL#####',
    '#####LLLLLLLLLLLLLL#####',
  ],
  turret: [
    '....................',
    '...........t........',
    '...........###......',
    '...g.......###...o..',
    G(20),
    G(20),
    G(20),
  ],
  lavasteps: [
    '.........o......o.......',
    '........................',
    '........###....###......',
    '..o.....###....###......',
    '#####...###....###...###',
    '#####LLL###LLLL###LLL###',
    '#####LLL###LLLL###LLL###',
  ],
  elevator: [
    '.............*......',
    '...........=====....',
    '....................',
    '....................',
    '....................',
    '....................',
    '.......V............',
    '....................',
    '....................',
    '..!...........s.....',
    G(20),
    G(20),
    G(20),
  ],
  lavacrumble: [
    '.........o.o.o.......',
    '.....................',
    '.....................',
    '.....................',
    '####XXXX...XXXX######',
    '####LLLLLLLLLLLL#####',
    '####LLLLLLLLLLLL#####',
  ],
  turrets2: [
    '........................',
    '..t..................t..',
    '.###.....ooooo.....###..',
    '.###.....s.....g...###..',
    G(24),
    G(24),
    G(24),
  ],
  islands: [
    '.......o.......o........',
    '........b.......b.......',
    '........................',
    '####...####...####...###',
    '####...####...####...###',
    '####...####...####...###',
  ],
  skylift: [
    '......................',
    '........ooo...........',
    '......................',
    '...........M..........',
    '......................',
    '......................',
    '###..................#',
    '###..................#',
    '###..................#',
  ],
  skydash: [
    '.........*............',
    '.......=====..........',
    '......................',
    '..........b...........',
    '....===...............',
    '......................',
    '......................',
    '###.........##########',
    '###.........##########',
    '###.........##########',
  ],
  skyspikes: [
    '........ooooo...........',
    '.......=======..........',
    '........................',
    '...h.....^^^^^......s...',
    G(24),
    G(24),
    G(24),
  ],
  skyhigh: [
    '..........*.......',
    '.........===......',
    '..................',
    '..................',
    '..................',
    '..................',
    '......V...........',
    '..................',
    '..S...............',
    '####.......#######',
    '####.......#######',
    '####.......#######',
  ],
  arena: [
    '.............................#',
    '....====...........====......#',
    '.............................#',
    '..............K..............#',
    '#'.repeat(30),
    '#'.repeat(30),
    '#'.repeat(30),
  ],
  stardrop: [
    '.....................',
    '...o.............o...',
    '.....................',
    '#######.......#######',
    '#######.......#######',
    '#######..*....#######',
    '#######=====..#######',
  ],
};

export const LEVELS: LevelDef[] = [
  {
    id: '1-1',
    name: 'First Spark',
    theme: 'hills',
    chunks: ['start', 'steps', 'bumps', 'pit', 'plats', 'check', 'dashgap', 'dashstar', 'gloopfield', 'stardrop', 'goal'],
    tips: [
      'Arrows or A/D to run. Space or W to jump. Hold jump to go higher!',
      'Press X or Shift to ZAP DASH across big gaps. It zaps enemies too!',
    ],
  },
  {
    id: '1-2',
    name: 'Spring Fling',
    theme: 'hills',
    chunks: ['start', 'spring', 'hoppers', 'buzzpit', 'check', 'springhill', 'starspring', 'gloopfield', 'dashgap', 'plats', 'goal'],
    tips: ['Find the 3 hidden stars in every level!', 'Bounce on springs to fly high. Steer in the air!', 'Dash over this gap!'],
  },
  {
    id: '2-1',
    name: 'Crystal Crawl',
    theme: 'caves',
    chunks: ['start', 'wall', 'oneways', 'crumble', 'check', 'spikes', 'cavewall', 'crumbletower', 'stardrop', 'goal'],
    tips: [
      'Spikeback can only be beaten with a ZAP DASH!',
      'Jump at a wall, then jump again to WALL JUMP. Climb up!',
      'Cracked blocks crumble when you stand on them. Keep moving!',
    ],
  },
  {
    id: '2-2',
    name: 'Echo Drop',
    theme: 'caves',
    chunks: ['start', 'oneways', 'crumbletower', 'spikes', 'check', 'wall', 'crumble', 'cavewall', 'stardrop', 'hoppers', 'goal'],
    tips: ['Watch out for Spikebacks. Zap them!', 'Wall jump up the chimney!', 'Run fast over the crumbly bridge!'],
  },
  {
    id: '3-1',
    name: 'Hot Feet',
    theme: 'magma',
    chunks: ['start', 'lavapit', 'turret', 'lavasteps', 'check', 'elevator', 'lavapit', 'dashstar', 'turrets2', 'stardrop', 'goal'],
    tips: ['Lava is HOT! Ride the moving platform.', 'Ride the lift up for a star!'],
  },
  {
    id: '3-2',
    name: 'Crumble Forge',
    theme: 'magma',
    chunks: ['start', 'lavacrumble', 'turrets2', 'crumbletower', 'check', 'lavasteps', 'wall', 'lavapit', 'elevator', 'dashstar', 'goal'],
    tips: ['Turrets shoot! Jump over the shots or zap the turret.', 'Wall jump to the top!', 'Ride the lift up for a star!'],
  },
  {
    id: '4-1',
    name: 'Sky Sprint',
    theme: 'sky',
    chunks: ['start', 'islands', 'skylift', 'skydash', 'check', 'skyspikes', 'skyhigh', 'islands', 'buzzpit', 'stardrop', 'goal'],
    tips: ['Way up in the clouds! Don\'t fall.'],
  },
  {
    id: '4-2',
    name: "King Glorp's Throne",
    theme: 'sky',
    chunks: ['start', 'skyspikes', 'skyhigh', 'turrets2', 'check', 'skydash', 'islands', 'stardrop', 'check', 'arena'],
    tips: ['King Glorp is near! Stomp his head 3 times. Jump over his shockwaves!'],
  },
];

export interface BuiltLevel {
  w: number;
  h: number;
  grid: string[][]; // [row][col]
  tips: { col: number; row: number; text: string }[];
}

/** Glues a level's chunks into one grid. Extra stars past 3 become bolts. */
export function buildLevel(def: LevelDef): BuiltLevel {
  const rows: string[] = Array(ROWS).fill('');
  for (const name of def.chunks) {
    const c = CHUNKS[name];
    if (!c) throw new Error(`zap-dash: no chunk ${name}`);
    const w = Math.max(...c.map((r) => r.length));
    const pad = Array(ROWS - c.length).fill('.'.repeat(w));
    const full = [...pad, ...c.map((r) => r.padEnd(w, '.'))];
    for (let r = 0; r < ROWS; r++) rows[r] += full[r];
  }
  const grid = rows.map((r) => r.replace(/ /g, '.').split(''));
  const w = grid[0].length;
  // only one start: later chunks' P become empty
  let seenP = false;
  let stars = 0;
  const tips: BuiltLevel['tips'] = [];
  let tipI = 0;
  for (let c = 0; c < w; c++)
    for (let r = 0; r < ROWS; r++) {
      const ch = grid[r][c];
      if (ch === 'P') {
        if (seenP) grid[r][c] = '.';
        seenP = true;
      } else if (ch === '*') {
        stars++;
        if (stars > 3) grid[r][c] = 'o';
      } else if (ch === '!') {
        grid[r][c] = '.';
        let rr = r;
        while (rr < ROWS - 1 && !'#X?'.includes(grid[rr + 1][c])) rr++;
        if (tipI < def.tips.length) tips.push({ col: c, row: rr, text: def.tips[tipI++] });
      }
    }
  return { w, h: ROWS, grid, tips };
}

export const chunkNames = () => Object.keys(CHUNKS);
export const rawChunk = (n: string) => CHUNKS[n];

// The town of Big Little Life: where everything is, what you can't walk through, and finding a way from A to B.
// Every building can be walked into. x grows to the east, z grows to the south (towards the camera). No DOM in here.

export interface Building { id: string; name: string; icon: string; x: number; z: number; w: number; d: number; door: number; wall: string; roof: string; floor: string; tall?: number; inner?: [number, number, number, number][] }
/** Doors are all on the south side; `door` is how far the door is from the middle. */
export const BUILDINGS: Building[] = [
  { id: 'home', name: 'Home', icon: '🏠', x: -26, z: -14, w: 15, d: 12, door: 0, wall: '#f3dcc0', roof: '#c8553d', floor: '#c89a66',
    inner: [[-33.5, -14, -30.6, -14], [-28.4, -14, -23.6, -14], [-21.4, -14, -18.5, -14], [-26, -20, -26, -14]] },
  { id: 'townhall', name: 'Town Hall', icon: '🏛️', x: 0, z: -17, w: 13, d: 10, door: 0, wall: '#f6ead2', roof: '#4a7fb5', floor: '#d9c7a8', tall: 3.6 },
  { id: 'school', name: 'School', icon: '🏫', x: 25, z: -15, w: 18, d: 12, door: 0, wall: '#e8846a', roof: '#5d4a66', floor: '#d8b27a' },
  { id: 'hospital', name: 'Doctor', icon: '🏥', x: 48, z: -14, w: 12, d: 10, door: 0, wall: '#ffffff', roof: '#e0605a', floor: '#cfe6ea' },
  { id: 'friend', name: 'Neighbors', icon: '🏡', x: -48, z: -14, w: 10, d: 9, door: 0, wall: '#bfe0c8', roof: '#7a5a9a', floor: '#c89a66' },
  { id: 'workshop', name: 'Workshop', icon: '🔧', x: -46, z: 26, w: 13, d: 10, door: 0, wall: '#d9a25a', roof: '#6b7480', floor: '#a9adb3' },
  { id: 'shop', name: 'Mr. Penny’s Shop', icon: '🏪', x: -24, z: 26, w: 13, d: 10, door: 0, wall: '#ffd9a0', roof: '#e07a3a', floor: '#d8b27a' },
  { id: 'cafe', name: 'Cafe', icon: '☕', x: 22, z: 26, w: 12, d: 10, door: 0, wall: '#f7c9cf', roof: '#7a4a3a', floor: '#e6d2b0' },
  { id: 'library', name: 'Library', icon: '📚', x: 44, z: 26, w: 14, d: 10, door: 0, wall: '#c9b8e6', roof: '#3f6a5a', floor: '#b98a5a' },
  { id: 'barn', name: 'Barn', icon: '🐄', x: 40, z: -52, w: 12, d: 10, door: 0, wall: '#c8453d', roof: '#6b3a30', floor: '#d8b87a', tall: 3.6 },
];
export const DOOR = 2.6;
export const WALL_T = 0.25;
export const LOW = 0.95;

/** Where stories happen and people hang out. */
export const SPOTS: Record<string, { x: number; z: number; name: string; icon: string }> = {
  living: { x: -29, z: -10.8, name: 'Living room', icon: '🛋️' },
  kitchen: { x: -22.6, z: -10.6, name: 'Kitchen', icon: '🍳' },
  bed: { x: -29.4, z: -16.4, name: 'Bedroom', icon: '🛏️' },
  bath: { x: -22.6, z: -16.2, name: 'Bathroom', icon: '🛁' },
  yard: { x: -34, z: -4.8, name: 'Front yard', icon: '🌳' },
  mailbox: { x: -20.5, z: -4.6, name: 'Mailbox', icon: '📬' },
  school: { x: 25, z: -13.6, name: 'School', icon: '🏫' },
  townhall: { x: 0, z: -15.6, name: 'Town hall', icon: '🏛️' },
  hospital: { x: 48, z: -12.6, name: 'Doctor', icon: '🏥' },
  plaza: { x: 0, z: 6.6, name: 'Plaza', icon: '⛲' },
  park: { x: 2, z: -32, name: 'Park', icon: '🌸' },
  shop: { x: -24, z: 27.4, name: 'Shop', icon: '🏪' },
  cafe: { x: 22, z: 27.8, name: 'Cafe', icon: '☕' },
  library: { x: 44, z: 27.6, name: 'Library', icon: '📚' },
  workshop: { x: -46, z: 27.6, name: 'Workshop', icon: '🔧' },
  playground: { x: -30, z: 9.6, name: 'Playground', icon: '🛝' },
  field: { x: 31, z: 10.5, name: 'Soccer field', icon: '⚽' },
  pond: { x: 3.6, z: -38.4, name: 'Pond', icon: '🦆' },
  hill: { x: -44, z: -46, name: 'Star hill', icon: '🔭' },
  farm: { x: 44, z: -42, name: 'Farm', icon: '🚜' },
  forest: { x: -10, z: -64, name: 'Forest', icon: '🌲' },
  beach: { x: -72, z: 6, name: 'Beach', icon: '🏖️' },
  pier: { x: -83, z: 24, name: 'Pier', icon: '🎣' },
  stage: { x: 0, z: 57, name: 'Stage', icon: '🎤' },
  camp: { x: -32, z: 58, name: 'Camp', icon: '🏕️' },
  skate: { x: 32, z: 56, name: 'Skate park', icon: '🛹' },
  rocket: { x: 68, z: 5, name: 'Rocket pad', icon: '🚀' },
};

/** Things standing around. w and d are how much room they take (0 = walk through). They're drawn in render.ts by kind. */
export interface Item { k: string; x: number; z: number; w: number; d: number; r?: number; fun?: [string, number, number]; c?: string; in?: string }
const I = (k: string, x: number, z: number, w: number, d: number, x2: Partial<Item> = {}): Item => ({ k, x, z, w, d, ...x2 });
export const ITEMS: Item[] = [
  // home: living room
  I('sofa', -32, -11.6, 1.2, 2.8, { r: Math.PI / 2, fun: ['f-couch', -30.7, -11.6], in: 'home', c: '#3c8fb0' }),
  I('tv', -27.1, -13.3, 1.6, 0.6, { fun: ['f-tv', -28.2, -12.2], in: 'home' }),
  I('rug', -29.4, -10.8, 0, 0, { c: '#e88a6a', in: 'home' }), I('plant', -32.6, -8.9, 0.6, 0.6, { in: 'home' }),
  // kitchen
  I('fridge', -19.4, -13.2, 1, 1, { fun: ['f-fridge', -20.4, -12.2], in: 'home' }), I('counter', -19.2, -10.4, 0.9, 3.6, { r: -Math.PI / 2, in: 'home' }), I('table', -22.8, -9.2, 1.7, 1.1, { in: 'home', c: '#a8693c' }),
  // bedroom
  I('bed', -32.3, -17.8, 1.8, 2.8, { fun: ['f-bed', -30.7, -17.6], in: 'home', c: '#7a6ad0' }), I('wardrobe', -27.6, -19.4, 1.8, 0.8, { fun: ['f-mirror', -27.6, -18.1], in: 'home' }), I('rug', -29.6, -16.6, 0, 0, { c: '#8fc0e8', in: 'home' }),
  // bathroom
  I('tub', -20.2, -19.2, 2.4, 1.1, { fun: ['f-tub', -20.4, -17.8], in: 'home' }), I('toilet', -24.9, -19.2, 0.8, 0.9, { fun: ['f-toilet', -24.6, -17.9], in: 'home' }), I('sink', -19, -16.2, 0.7, 1, { in: 'home' }),
  // yard
  I('mailbox', -19.2, -4.6, 0.4, 0.4, { fun: ['f-mail', -19.4, -3.9] }),
  // town hall, school, doctor, neighbors
  I('desk', 0, -19.6, 3, 1, { in: 'townhall', c: '#8a4a2b' }), I('plant', -5.4, -20.8, 0.7, 0.7, { in: 'townhall' }), I('plant', 5.4, -20.8, 0.7, 0.7, { in: 'townhall' }), I('rug', 0, -15.8, 0, 0, { c: '#b03a4a', in: 'townhall' }),
  ...[19, 22, 28, 31].flatMap((x) => [-16.8, -12.4].map((z) => I('schooldesk', x, z, 1.2, 0.8, { in: 'school' }))),
  I('board', 25, -20.6, 5, 0.3, { in: 'school' }), I('bell', 32.6, -10.2, 0.6, 0.6, { fun: ['f-globe', 31.5, -10.2], in: 'school' }),
  I('exam', 50.8, -16.2, 1.1, 2.4, { fun: ['f-check', 49.3, -16], in: 'hospital' }), I('desk', 45, -17, 2.4, 0.9, { in: 'hospital', c: '#8fc7d6' }),
  I('sofa', -50.8, -17, 2.8, 1.2, { in: 'friend', c: '#e0985a' }), I('table', -46, -14.6, 1.6, 1.2, { in: 'friend', c: '#8a5a3a' }), I('rug', -48, -13.4, 0, 0, { c: '#9ad0b0', in: 'friend' }),
  // workshop, shop, cafe, library, barn
  I('bench', -50, 22.2, 4, 1, { in: 'workshop' }), I('gears', -41.4, 22.2, 1.6, 1, { in: 'workshop' }), I('car', -41.8, 27.2, 1.8, 3, { in: 'workshop' }),
  I('counter2', -24, 23, 4.4, 0.9, { in: 'shop' }), I('shelf', -29.4, 25, 0.8, 4.4, { r: Math.PI / 2, in: 'shop', c: '#e07a3a' }), I('shelf', -18.6, 25, 0.8, 4.4, { r: -Math.PI / 2, in: 'shop', c: '#3cb0a0' }),
  I('counter2', 22, 23, 4.4, 0.9, { in: 'cafe' }), I('roundtable', 18.4, 28, 1.1, 1.1, { in: 'cafe' }), I('roundtable', 25.6, 28, 1.1, 1.1, { in: 'cafe' }), I('jukebox', 26.8, 22.4, 1, 0.8, { fun: ['f-arcade', 26.4, 24], in: 'cafe' }),
  I('shelf', 38.2, 25, 0.8, 5, { r: Math.PI / 2, in: 'library', c: '#8a5a3a' }), I('shelf', 44, 21.9, 5.4, 0.8, { in: 'library', c: '#8a5a3a' }), I('bigbook', 49.4, 23.2, 1.3, 1, { fun: ['f-books', 49, 24.7], in: 'library' }), I('table', 42, 27.6, 1.7, 1.1, { in: 'library', c: '#6a4a8a' }),
  I('hay', 36, -55, 2, 1.6, { in: 'barn' }), I('hay', 44, -55, 2, 1.6, { in: 'barn' }),
  // plaza
  I('fountain', 0, 0, 5, 5, { fun: ['f-fountain', 0, 3.6] }), I('cart', 7.4, 5, 1.8, 1.2, { fun: ['f-cart', 7.4, 6.7] }),
  I('parkbench', -7, -4.4, 2, 0.7), I('parkbench', 7, -4.4, 2, 0.7), I('lamp', -8, 4, 0.3, 0.3), I('lamp', 9.5, 2.6, 0.3, 0.3), I('lamp', -13, -4, 0.3, 0.3), I('lamp', 13, -4, 0.3, 0.3), I('lamp', -13, 33.6, 0.3, 0.3), I('lamp', 13, 33.6, 0.3, 0.3), I('lamp', -38, -4, 0.3, 0.3), I('lamp', 38, -4, 0.3, 0.3), I('lamp', 3.6, 44, 0.3, 0.3), I('lamp', -3.6, -27, 0.3, 0.3),
  // playground, field
  I('swing', -36, 9, 4, 0.5, { fun: ['f-swing', -36, 10.6] }), I('slide', -25, 8.4, 1.4, 4.4, { fun: ['f-slide', -25, 11.8] }), I('sandbox', -30.6, 14.6, 0, 0), I('seesaw', -36, 14.6, 3.4, 0.5),
  I('goal', 20.6, 10.5, 0.6, 5, { r: Math.PI / 2 }), I('goal', 41.4, 10.5, 0.6, 5, { r: -Math.PI / 2 }),
  // park and pond, hill, farm, forest
  I('parkbench', 7, -33, 2, 0.7), I('duck', 3.4, -40.6, 0, 0, { fun: ['f-ducks', 1.6, -38.4] }), I('scope', -46.4, -48.4, 0.8, 0.8, { fun: ['f-scope', -45.8, -47.2] }), I('parkbench', -40.6, -49, 2, 0.7),
  I('cow', 50, -45, 2.4, 1.2, { fun: ['f-cow', 50, -43.4] }), I('tractor', 34, -42, 2, 3, { fun: ['f-tractor', 35.8, -41] }),
  I('hay', 55, -50, 2, 1.6), I('scarecrow', 56, -36, 0.4, 0.4), I('stump', -7.4, -66, 0.9, 0.9), I('stump', -13, -65.4, 0.9, 0.9),
  // beach and pier, stage, camp, skate park, rocket pad
  I('umbrella', -70, 0, 0.3, 0.3, { c: '#e0443c' }), I('umbrella', -73, 13.4, 0.3, 0.3, { c: '#3c7be0' }), I('towel', -68.6, 1, 0, 0, { c: '#f0c43a' }), I('towel', -71.4, 14.6, 0, 0, { c: '#ff7eb6' }), I('chair', -67, 9, 1.4, 1.4),
  I('rod', -87.4, 24.9, 0.3, 0.3, { fun: ['f-fish', -86.4, 24.2] }),
  I('mic', 0, 60.4, 0.3, 0.3, { fun: ['f-mic', 0, 59.4] }), I('speaker', -6, 62, 1.3, 1.2), I('speaker', 6, 62, 1.3, 1.2),
  I('campfire', -32, 61, 1.2, 1.2, { fun: ['f-fire', -30.7, 59.8] }), I('tent', -37.4, 61.4, 3, 3, { c: '#e88a3a' }), I('tent', -27, 62.4, 3, 3, { c: '#3c9a7a' }), I('log', -34.6, 58.6, 0.6, 1.8), I('log', -29, 57.6, 1.8, 0.6),
  I('ramp', 27, 58, 0, 0, { r: Math.PI / 2, fun: ['f-ramp', 29.6, 58] }), I('ramp', 38, 58, 0, 0, { r: -Math.PI / 2 }), I('rail', 32, 60.6, 3, 0.2),
  I('rocket', 70, -1.6, 3.4, 3.4), I('tower', 74.4, -1.6, 1.4, 1.4),
];

// ---------- the ground ----------

const smooth = (t: number) => t * t * (3 - 2 * t);
export const WATER = -0.5;
export const PIER = { x0: -90, x1: -76, z0: 22.8, z1: 25.6 };
export const POND = { x: 6, z: -45, r: 9.5 };
export const HILL = { x: -44, z: -48, r: 20, h: 6.5 };
/** 1 on the island's edge, less inside. */
export function shoreAt(x: number, z: number) {
  const a = Math.atan2(z, x), wob = 1 + 0.035 * Math.sin(a * 3 + 1) + 0.025 * Math.sin(a * 7);
  return Math.pow(Math.pow(Math.abs(x) / (82 * wob), 2.6) + Math.pow(Math.abs(z) / (76 * wob), 2.6), 1 / 2.6);
}
export function groundAt(x: number, z: number) {
  if (x > PIER.x0 && x < PIER.x1 + 3 && z > PIER.z0 && z < PIER.z1) return Math.max(0.12, landAt(x, z));
  if (Math.abs(x) < 8.5 && z > 58.2 && z < 64.6) return 0.22; // the stage
  return landAt(x, z);
}
export function landAt(x: number, z: number) {
  let y = 0;
  const s = shoreAt(x, z);
  if (s > 0.93) y -= smooth(Math.min(1, (s - 0.93) / 0.2)) * 4;
  const p = Math.hypot(x - POND.x, z - POND.z) / POND.r;
  if (p < 1) y -= smooth(Math.min(1, (1 - p) * 2.4)) * 1.7;
  const h = Math.hypot(x - HILL.x, z - HILL.z) / HILL.r;
  if (h < 1) y += smooth(1 - h) * HILL.h;
  return y;
}
/** Paths and squares, for the ground's colors: 0 grass, 1 path, 2 sand, 3 pavement, 4 soccer grass, 5 tilled earth. */
export function kindAt(x: number, z: number): number {
  if (shoreAt(x, z) > 0.9 || (x < -63 && z > -6 && z < 28)) return 2;
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.8) return 2;
  if (Math.hypot(x, z) < 11) return 3;
  if (Math.hypot(x - 69, z) < 9) return 3;
  if (x > 22 && x < 43 && z > 51 && z < 63) return 3;
  if (x > 20.5 && x < 41.5 && z > 4.5 && z < 16.5) return 4;
  if (x > 47 && x < 59 && z > -41 && z < -30) return 5;
  const road = (a: number, b: number, w: number) => Math.abs(a - b) < w;
  if (road(z, 0, 2.2) && x > -66 && x < 64) return 1;
  if (road(z, 37, 2.2) && x > -56 && x < 56) return 1;
  if (road(x, 0, 2.2) && z > 0 && z < 56) return 1;
  if (road(x, -10.5, 1.4) && z > -34 && z < 0) return 1;
  if (road(z, -33, 1.4) && x > -11 && x < 44) return 1;
  if (road(x, 40, 1.4) && z > -47 && z < 0) return 1;
  if (road(x, -58, 1.6) && z > 0 && z < 37) return 1;
  if (road(z, 24, 1.4) && x > -78 && x < -57) return 1;
  if (road(x, 58, 1.6) && z > 0 && z < 38 && x < 60) return 1;
  for (const b of BUILDINGS) { const s = b.z + b.d / 2; if (road(x, b.x + b.door, 1.3) && z > s - 0.5 && z < s + 9 && (b.id !== 'barn' || z < -30)) return 1; }
  if (z > 53 && Math.hypot(x + 32, z - 60) < 7) return 5;
  // the way up the hill and into the woods
  const seg = (x1: number, z1: number, x2: number, z2: number, w: number) => { const dx = x2 - x1, dz = z2 - z1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - x1 - dx * t, z - z1 - dz * t) < w; };
  if (seg(-11, -33, -30, -36, 1.2) || seg(-30, -36, -44, -46, 1.2) || seg(-10.5, -33, -10, -64, 1.2) || seg(-6, 37, -32, 56, 1.1) || seg(6, 37, 30, 52, 1.1)) return 1;
  return 0;
}

// ---------- trees ----------

export interface Tree { x: number; z: number; s: number; pine: boolean }
export const TREES: Tree[] = [];
{
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const clear = (x: number, z: number) => {
    if (kindAt(x, z) !== 0) return false;
    for (const [dx, dz] of [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]]) if (kindAt(x + dx, z + dz) !== 0) return false;
    if (BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + 2.4 && z > b.z - b.d / 2 - 2 && z < b.z + b.d / 2 + 4)) return false;
    if (Object.values(SPOTS).some((s) => Math.hypot(x - s.x, z - s.z) < 4.6)) return false;
    if (ITEMS.some((i) => Math.abs(x - i.x) < i.w / 2 + 1.8 && Math.abs(z - i.z) < i.d / 2 + 1.8)) return false;
    if (x > -42 && x < -17 && z > -8 && z < 17) return false; // yard and playground
    if (Math.hypot(x - HILL.x, z - HILL.z) < 9 || (x > 30 && x < 60 && z > -48 && z < -28)) return false;
    return !TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6);
  };
  for (let i = 0; i < 2600 && TREES.length < 300; i++) {
    const woods = i < 1100;
    const x = woods ? -36 + rnd() * 66 : -78 + rnd() * 156, z = woods ? -73 + rnd() * 20 : -72 + rnd() * 144;
    if (!woods && TREES.length > 285) break;
    if (shoreAt(x, z) < 0.88 && clear(x, z)) TREES.push({ x, z, s: 0.8 + rnd() * 0.6, pine: woods ? rnd() < 0.7 : rnd() < 0.18 });
  }
}

// ---------- what you bump into ----------

export interface Box { x0: number; x1: number; z0: number; z1: number }
export interface Wall extends Box { b: number; inner: boolean }
export const WALLS: Wall[] = [];
BUILDINGS.forEach((b, i) => {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, t = WALL_T / 2, dx = b.x + b.door;
  const add = (ax: number, az: number, bx: number, bz: number, inner = false) => WALLS.push({ x0: Math.min(ax, bx) - t, x1: Math.max(ax, bx) + t, z0: Math.min(az, bz) - t, z1: Math.max(az, bz) + t, b: i, inner });
  add(x0, z0, x1, z0); add(x0, z0, x0, z1); add(x1, z0, x1, z1);
  add(x0, z1, dx - DOOR / 2, z1); add(dx + DOOR / 2, z1, x1, z1);
  for (const [ax, az, bx, bz] of b.inner ?? []) add(ax, az, bx, bz, true);
});
const SOLID: Box[] = [...WALLS, ...ITEMS.filter((i) => i.w > 0).map((i) => ({ x0: i.x - i.w / 2, x1: i.x + i.w / 2, z0: i.z - i.d / 2, z1: i.z + i.d / 2 })), ...TREES.map((t) => ({ x0: t.x - 0.3, x1: t.x + 0.3, z0: t.z - 0.3, z1: t.z + 0.3 }))];
/** Things that show up because of a choice (a statue, a treehouse) and take room. */
let extra: Box[] = [];

const CELL = 8, HASH = new Map<number, Box[]>();
const hk = (x: number, z: number) => (Math.floor(x / CELL) + 50) * 1000 + Math.floor(z / CELL) + 50;
for (const s of SOLID) for (let x = Math.floor((s.x0 - 1) / CELL); x <= Math.floor((s.x1 + 1) / CELL); x++) for (let z = Math.floor((s.z0 - 1) / CELL); z <= Math.floor((s.z1 + 1) / CELL); z++) {
  const k = hk(x * CELL, z * CELL); const l = HASH.get(k); if (l) l.push(s); else HASH.set(k, [s]);
}

export const EDGE = 1.12;
/** Pushes a round body of radius r out of walls and things, and keeps it near the island. */
export function push(p: { x: number; z: number }, r: number) {
  for (let n = 0; n < 2; n++) for (const list of [HASH.get(hk(p.x, p.z)) ?? [], extra]) for (const b of list) {
    const cx = Math.max(b.x0, Math.min(b.x1, p.x)), cz = Math.max(b.z0, Math.min(b.z1, p.z));
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d > 1e-5) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; continue; }
    const l = p.x - b.x0, q = b.x1 - p.x, t = p.z - b.z0, s = b.z1 - p.z, m = Math.min(l, q, t, s);
    if (m === l) p.x = b.x0 - r; else if (m === q) p.x = b.x1 + r; else if (m === t) p.z = b.z0 - r; else p.z = b.z1 + r;
  }
  const s = shoreAt(p.x, p.z);
  if (s > EDGE) { p.x *= EDGE / s; p.z *= EDGE / s; }
}

/** Which building a spot is in, or -1. */
export const inside = (x: number, z: number, grow = 0) => BUILDINGS.findIndex((b) => Math.abs(x - b.x) < b.w / 2 + grow && Math.abs(z - b.z) < b.d / 2 + grow);

// ---------- finding the way ----------

const G = 0.5, N = 400, OFF = 100;
const grid = new Uint8Array(N * N); // 0 free, 1 blocked, 2 water
const cell = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + OFF) / G)));
function buildGrid() {
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * G - OFF, z = (j + 0.5) * G - OFF;
    grid[j * N + i] = shoreAt(x, z) > EDGE ? 1 : groundAt(x, z) < WATER - 0.3 ? 2 : 0;
  }
  const R = 0.36;
  for (const b of [...SOLID, ...extra]) for (let j = cell(b.z0 - R); j <= cell(b.z1 + R); j++) for (let i = cell(b.x0 - R); i <= cell(b.x1 + R); i++) {
    const x = (i + 0.5) * G - OFF, z = (j + 0.5) * G - OFF;
    if (x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R) grid[j * N + i] = 1;
  }
}
buildGrid();
export function setExtra(boxes: Box[]) { extra = boxes; buildGrid(); }

function freeNear(i: number, j: number) {
  for (let r = 0; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const a = i + di, b = j + dj;
    if (a >= 0 && b >= 0 && a < N && b < N && grid[b * N + a] !== 1) return b * N + a;
  }
  return -1;
}
const cost = new Float32Array(N * N), from = new Int32Array(N * N), seen = new Int32Array(N * N);
let run = 0;
/** A* on a half-metre grid. Gives corner points to walk to, or null when there's no way. */
export function path(x0: number, z0: number, x1: number, z1: number): { x: number; z: number }[] | null {
  const a = freeNear(cell(x0), cell(z0)), b = freeNear(cell(x1), cell(z1));
  if (a < 0 || b < 0) return null;
  run++;
  const bi = b % N, bj = (b / N) | 0;
  const heap: number[] = [], pri: number[] = [];
  const put = (n: number, p: number) => { let i = heap.length; heap.push(n); pri.push(p); while (i > 0) { const q = (i - 1) >> 1; if (pri[q] <= pri[i]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; [pri[q], pri[i]] = [pri[i], pri[q]]; i = q; } };
  const take = () => { const top = heap[0], n = heap.pop()!, p = pri.pop()!; if (heap.length) { heap[0] = n; pri[0] = p; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && pri[l] < pri[m]) m = l; if (r < heap.length && pri[r] < pri[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [pri[m], pri[i]] = [pri[i], pri[m]]; i = m; } } return top; };
  const h = (n: number) => { const dx = Math.abs((n % N) - bi), dz = Math.abs(((n / N) | 0) - bj); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); };
  cost[a] = 0; seen[a] = run; from[a] = -1; put(a, h(a));
  let ok = a === b;
  while (heap.length && !ok) {
    const n = take(), i = n % N, j = (n / N) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const x = i + di, y = j + dj;
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const m = y * N + x;
      if (grid[m] === 1 || (di && dj && (grid[j * N + x] === 1 || grid[y * N + i] === 1))) continue;
      const c = cost[n] + (di && dj ? 1.41 : 1) * (grid[m] === 2 ? 4 : 1);
      if (seen[m] === run && cost[m] <= c + 1e-4) continue;
      seen[m] = run; cost[m] = c; from[m] = n;
      if (m === b) { ok = true; break; }
      put(m, c + h(m));
    }
  }
  if (!ok) return null;
  const pts: { x: number; z: number }[] = [];
  for (let n = b; n !== -1; n = from[n]) pts.push({ x: ((n % N) + 0.5) * G - OFF, z: (((n / N) | 0) + 0.5) * G - OFF });
  pts.reverse();
  // skip points you can see past
  const see = (p: { x: number; z: number }, q: { x: number; z: number }) => { const d = Math.hypot(q.x - p.x, q.z - p.z), k = Math.ceil(d / 0.2); for (let i = 1; i < k; i++) if (grid[cell(p.z + ((q.z - p.z) * i) / k) * N + cell(p.x + ((q.x - p.x) * i) / k)] === 1) return false; return true; };
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1;) { let j = Math.min(pts.length - 1, i + 60); while (j > i + 1 && !see(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  return out.length > 1 ? out.slice(1) : out;
}

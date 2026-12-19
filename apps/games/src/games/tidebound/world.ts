// Tidebound's world: the shape of the sea floor and islands, the docks and rafts you can stand on, the Sunken Temple's
// walls, and the ship's deck. No three.js here, so the host can run it headless and every screen agrees on the ground.

export const SEA_FLOOR = -34;
export const WORLD = 760; // the sea goes from -WORLD to +WORLD on x and z

export interface Island { id: IslandId; name: string; x: number; z: number; shore: number; peak: number; shelf: number; seed: number }
export type IslandId = 'haven' | 'coral' | 'grey' | 'market' | 'lantern';

export const PLACES: Record<IslandId, { name: string; x: number; z: number; r: number }> = {
  haven: { name: 'Haven Rock', x: 0, z: 0, r: 60 },
  coral: { name: 'Coral Reach', x: 420, z: -160, r: 70 },
  grey: { name: 'The Grey Shallows', x: -440, z: 150, r: 80 },
  market: { name: 'The Raft Market', x: -90, z: -470, r: 60 },
  lantern: { name: 'The Drowned Lantern', x: 90, z: 600, r: 220 },
};

// Grey Shallows is a cluster of rocky spires.
const GREY_ROCKS: [number, number, number, number][] = [
  [-440, 150, 13, 24], [-470, 120, 8, 15], [-410, 182, 9, 18], [-478, 186, 7, 12], [-404, 112, 6, 10], [-455, 205, 5, 9], [-425, 95, 5, 8],
];

const fract = (x: number) => x - Math.floor(x);
function hash(x: number, z: number) { return fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453); }
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function noise(x: number, z: number) { return vnoise(x, z) * 0.6 + vnoise(x * 2.3 + 17, z * 2.3 - 9) * 0.3 + vnoise(x * 5.1, z * 5.1) * 0.1; }
const smooth = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** A round island: sandy beach, grassy middle, a gentle shelf into deep water. */
function dome(dx: number, dz: number, shore: number, peak: number, shelf: number, seed: number) {
  const d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
  const s = shore * (1 + 0.13 * Math.sin(3 * a + seed) + 0.07 * Math.sin(5 * a + seed * 2.1) + 0.04 * Math.sin(9 * a + seed));
  if (d < s) {
    const u = 1 - d / s;
    return 0.4 + peak * Math.pow(u, 1.25) * (0.85 + 0.3 * noise(dx * 0.05 + seed, dz * 0.05)) + 1.2 * u * noise(dx * 0.15, dz * 0.15);
  }
  return 0.4 - (0.4 - SEA_FLOOR) * smooth(s, s + shelf, d) - 1.2;
}

/** Height of the ground (sand, rock or sea floor) at x, z. The sea is at y = 0. */
export function groundAt(x: number, z: number): number {
  let h = SEA_FLOOR + 2.5 * noise(x * 0.02, z * 0.02);
  // Haven Rock: the home island, with a cove for the dock on the south side
  {
    const dx = x - PLACES.haven.x, dz = z - PLACES.haven.z;
    let v = dome(dx, dz, 44, 15, 46, 1.7);
    // the harbor cove: a shallow bay cut in on the south side
    const cove = Math.hypot(dx - 4, dz - 46);
    if (cove < 18) v = Math.min(v, -4 - 6 * (1 - cove / 18));
    h = Math.max(h, v);
  }
  // Coral Reach: a ring of sand around a deep lagoon, with a channel on the west for the ship
  {
    const dx = x - PLACES.coral.x, dz = z - PLACES.coral.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    const ringR = 46 + 3 * Math.sin(a * 4 + 1), w = 9;
    let v = d < ringR - w ? -21 + 3 * smooth(0, ringR - w, d) + 1.5 * noise(dx * 0.1, dz * 0.1) : 2.2 * (1 - Math.abs(d - ringR) / w) + 0.6 * noise(dx * 0.2, dz * 0.2);
    if (d > ringR + w) v = 0.4 - (0.4 - SEA_FLOOR) * smooth(ringR + w, ringR + w + 40, d) - 1.2;
    // the channel through the ring (west side, facing Haven Rock)
    const gap = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
    if (gap < 0.34 && d > ringR - w - 6) v = Math.min(v, -9 - 3 * (1 - gap / 0.34));
    h = Math.max(h, v);
  }
  // The Grey Shallows
  for (const [rx, rz, r, pk] of GREY_ROCKS) h = Math.max(h, dome(x - rx, z - rz, r, pk, 26, rx * 0.1));
  {
    const d = Math.hypot(x - PLACES.grey.x, z - PLACES.grey.z);
    h = Math.max(h, -9 - 25 * smooth(90, 170, d) + 2 * noise(x * 0.05, z * 0.05));
  }
  // The Raft Market floats over a sandbank
  {
    const d = Math.hypot(x - PLACES.market.x, z - PLACES.market.z);
    h = Math.max(h, -12 - 22 * smooth(70, 140, d) + 2 * noise(x * 0.04, z * 0.04));
  }
  // The Drowned Lantern sits over a deep trench
  {
    const d = Math.hypot(x - PLACES.lantern.x, z - PLACES.lantern.z);
    if (d < 180) h -= 30 * (1 - d / 180);
  }
  return h;
}

// ---------- things you can stand on: docks, rafts, the temple ----------

/** An axis-aligned box. Walk on its top; solid boxes also block the way. */
export interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; solid?: boolean; tag?: string }

export const TEMPLE = { x: PLACES.coral.x, z: PLACES.coral.z, floor: -19.5 };
/** Where the Ring Door is (in the temple's back wall, facing south toward the plaza). */
export const DOOR = { x: TEMPLE.x, y: TEMPLE.floor + 5, z: TEMPLE.z - 14.5 };
export const LEVERS = [-5, 0, 5].map((dx) => ({ x: TEMPLE.x + dx, y: TEMPLE.floor, z: TEMPLE.z - 9 }));
export const PEDESTAL = { x: TEMPLE.x, y: TEMPLE.floor, z: TEMPLE.z - 22 };
/** The three stone tablets showing the ring symbols: two on the plaza, one in the side grotto. */
export const TABLETS = [
  { x: TEMPLE.x - 13, y: TEMPLE.floor, z: TEMPLE.z + 6, ring: 0 },
  { x: TEMPLE.x + 14, y: TEMPLE.floor, z: TEMPLE.z + 9, ring: 1 },
  { x: TEMPLE.x + 26, y: TEMPLE.floor - 1.5, z: TEMPLE.z - 18, ring: 2 },
];
/** Bubble vents refill your air. */
export const VENTS = [
  { x: TEMPLE.x - 8, z: TEMPLE.z + 12 }, { x: TEMPLE.x + 20, z: TEMPLE.z - 6 }, { x: TEMPLE.x + 6, z: TEMPLE.z - 20 },
];

export const HAVEN_DOCK = { x: 4, z: 50, ship: { x: 17, z: 60, h: 0 } };
export const MARKET_DOCK = { x: PLACES.market.x + 30, z: PLACES.market.z, ship: { x: PLACES.market.x + 40.8, z: PLACES.market.z, h: 0 } };
/** The way into Coral Reach's lagoon is a channel through the reef on the west side. */
export const CORAL_CHANNEL = { x: PLACES.coral.x - 80, z: PLACES.coral.z };
export const CORAL_ANCHOR = { x: PLACES.coral.x - 26, z: PLACES.coral.z, ship: { x: PLACES.coral.x - 27, z: PLACES.coral.z, h: Math.PI / 2 } };

export const BOXES: Box[] = [];
function plat(x: number, z: number, w: number, d: number, top: number, tag?: string) {
  BOXES.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: top - 0.5, y1: top, tag });
}
function wall(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, tag?: string) {
  BOXES.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, solid: true, tag });
}
// Haven Rock's long dock, out into the cove
plat(HAVEN_DOCK.x, 47, 3.2, 26, 1.1, 'dock');
plat(7.9, 60, 11, 4, 1.1, 'dock');
// The Raft Market: a big middle raft, rafts all around, and boardwalks between them
export const RAFTS: { x: number; z: number; w: number; d: number }[] = [];
{
  const { x, z } = PLACES.market;
  const add = (dx: number, dz: number, w: number, d: number) => { RAFTS.push({ x: x + dx, z: z + dz, w, d }); plat(x + dx, z + dz, w, d, 0.9, 'raft'); };
  add(0, 0, 22, 22);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, r = 24;
    add(Math.cos(a) * r, Math.sin(a) * r, 10, 10);
    const bx = Math.cos(a) * 14.5, bz = Math.sin(a) * 14.5;
    plat(x + bx, z + bz, Math.abs(Math.cos(a)) > 0.5 ? 8 : 2.6, Math.abs(Math.cos(a)) > 0.5 ? 2.6 : 8, 0.9, 'raft');
  }
  plat(PLACES.market.x + 24.2, MARKET_DOCK.z, 26.6, 3.4, 0.9, 'dock');
}
// The Sunken Temple: plaza, back wall with the Ring Door, the inner room, side grotto, statues
{
  const { x, z, floor: f } = TEMPLE;
  plat(x, z, 34, 30, f, 'temple');
  plat(x, z + 17, 12, 4, f - 0.7, 'temple'); // front steps
  plat(x, z - 21, 12, 12, f, 'temple'); // inner room floor
  plat(x + 23, z - 16, 10, 12, f - 1.5, 'temple'); // side grotto
  // back wall, with the door gap in the middle (filled by the door until it opens)
  wall(x - 17, x - 4, z - 15.2, z - 13.8, f, f + 11, 'wall');
  wall(x + 4, x + 17, z - 15.2, z - 13.8, f, f + 11, 'wall');
  wall(x - 4, x + 4, z - 15.2, z - 13.8, f + 9, f + 11, 'wall');
  wall(x - 4, x + 4, z - 15.2, z - 13.8, f, f + 9, 'door');
  // inner room walls
  wall(x - 7, x - 6, z - 27, z - 15, f, f + 9, 'wall');
  wall(x + 6, x + 7, z - 27, z - 15, f, f + 9, 'wall');
  wall(x - 7, x + 7, z - 28, z - 27, f, f + 9, 'wall');
  wall(x - 6, x + 6, z - 27, z - 15, f + 8, f + 9, 'wall'); // roof
  // statue plinths by the door
  wall(x - 11, x - 7.5, z - 13.5, z - 10.5, f, f + 2.2, 'plinth');
  wall(x + 7.5, x + 11, z - 13.5, z - 10.5, f, f + 2.2, 'plinth');
  // columns around the plaza
  for (const [cx, cz] of [[-15, 12], [15, 12], [-15, -2], [15, -2], [-15, -12], [15, -12]]) wall(x + cx - 0.9, x + cx + 0.9, z + cz - 0.9, z + cz + 0.9, f, f + (Math.abs(cx * cz) % 7 > 3 ? 8 : 4.5), 'column');
}
export const COLUMNS: [number, number, number][] = BOXES.filter((b) => b.tag === 'column').map((b) => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.y1 - b.y0]);

/** Highest floor under (x, z) that you could step onto from height y. */
export function floorAt(x: number, z: number, y: number, doorOpen = false): number {
  let best = groundAt(x, z);
  for (const b of BOXES) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
    if (b.tag === 'door' && doorOpen) continue;
    if (b.y1 <= y + 0.6 && b.y1 > best) best = b.y1;
  }
  return best;
}

/** True if a person at (x, y, z) is inside a wall. */
export function blocked(x: number, y: number, z: number, doorOpen = false): boolean {
  for (const b of BOXES) {
    if (!b.solid || (b.tag === 'door' && doorOpen)) continue;
    if (x > b.x0 - 0.35 && x < b.x1 + 0.35 && z > b.z0 - 0.35 && z < b.z1 + 0.35 && y + 1.7 > b.y0 && y < b.y1 - 0.6) return true;
  }
  return false;
}

// ---------- the ship ----------

export const DECK_Y = 1.7, QUARTER_Y = 2.9, BOW = 12, STERN = -10;
/** Half the ship's width at local z (forward is +z). */
export function hullHalf(lz: number) {
  if (lz > 1) return 3.4 * Math.sqrt(Math.max(0, 1 - ((lz - 1) / 11.2) ** 2));
  if (lz < -8) return 3.4 - (-8 - lz) * 0.25;
  return 3.4;
}
/** How high the deck is at local z: the raised quarterdeck is at the back, with stairs up to it. */
export function deckY(lz: number) {
  if (lz < -6.2) return QUARTER_Y;
  if (lz < -4.6) return DECK_Y + (QUARTER_Y - DECK_Y) * ((-4.6 - lz) / 1.6);
  return DECK_Y;
}
/** The gangways: gaps in the rail on both sides, the way off the ship. */
export const GANGWAY = { z0: -1.2, z1: 1.2 };

/** Ship-local to world. */
export function toWorld(sx: number, sz: number, h: number, lx: number, lz: number): [number, number] {
  const c = Math.cos(h), s = Math.sin(h);
  return [sx + lx * c + lz * s, sz - lx * s + lz * c];
}
/** World to ship-local. */
export function toLocal(sx: number, sz: number, h: number, wx: number, wz: number): [number, number] {
  const c = Math.cos(h), s = Math.sin(h), dx = wx - sx, dz = wz - sz;
  return [dx * c - dz * s, dx * s + dz * c];
}

// Stations on the deck (ship-local). Starboard (right) is -x, port (left) is +x, with forward +z.
export const ST = { helm: 0, cannon0: 1, cannon1: 2, cannon2: 3, cannon3: 4, nest: 5 } as const;
export const STATIONS: { id: number; name: string; x: number; z: number; side?: number }[] = [
  { id: 0, name: 'Ship’s wheel', x: 0, z: -7.6 },
  { id: 1, name: 'Port cannon (front)', x: 2.6, z: 4, side: 1 },
  { id: 2, name: 'Port cannon (back)', x: 2.6, z: -2.6, side: 1 },
  { id: 3, name: 'Starboard cannon (front)', x: -2.6, z: 4, side: -1 },
  { id: 4, name: 'Starboard cannon (back)', x: -2.6, z: -2.6, side: -1 },
  { id: 5, name: 'Crow’s nest', x: 0, z: 2.2 },
];
export const NEST_Y = 15;
export const BRAM_SPOT = { x: 1.6, z: -8.2 };

/** Keeps a person on the deck. Returns null if they walked off through a gangway (into the sea). */
export function clampDeck(lx: number, lz: number): [number, number] | null {
  const z = Math.max(STERN + 0.6, Math.min(BOW - 1.2, lz));
  const hw = hullHalf(z) - 0.45;
  if (z > GANGWAY.z0 && z < GANGWAY.z1 && Math.abs(lx) > hw + 0.6) return null;
  const inGap = z > GANGWAY.z0 && z < GANGWAY.z1;
  return [inGap ? lx : Math.max(-hw, Math.min(hw, lx)), z];
}

/** Big round obstacles on deck (masts) people can't walk through. */
export const MASTS: [number, number][] = [[0, 2.2], [0, -3.6]];

// ---------- waves (shared so the ship bobs the same everywhere) ----------
export function waveH(x: number, z: number, t: number, storm = 0) {
  const a = 0.35 + storm * 1.1;
  return a * (Math.sin(x * 0.06 + t * 0.9) * 0.5 + Math.sin(z * 0.08 - t * 1.1) * 0.35 + Math.sin((x + z) * 0.11 + t * 1.6) * 0.15);
}

/** How stormy it is at (x, z): 0 calm, 1 right in the Drowned Lantern's storm. */
export function stormAt(x: number, z: number) {
  const d = Math.hypot(x - PLACES.lantern.x, z - PLACES.lantern.z);
  return 1 - smooth(140, PLACES.lantern.r + 60, d);
}
/** How foggy it is (the Grey Shallows). */
export function fogAt(x: number, z: number) {
  const d = Math.hypot(x - PLACES.grey.x, z - PLACES.grey.z);
  return 1 - smooth(70, 200, d);
}

/** Race course around the Raft Market: gates in order, the first is the start and finish. */
export const GATES: { x: number; z: number; a: number }[] = (() => {
  const { x, z } = PLACES.market, out: { x: number; z: number; a: number }[] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const r = 66 + (i % 2 ? 14 : -4) + (i === 0 ? 4 : 0);
    out.push({ x: x + Math.cos(t) * r, z: z + Math.sin(t) * r, a: t + Math.PI / 2 });
  }
  return out;
})();
export const GATE_R = 7;
/** Floating logs on the race course: where log i is at time t. Each lies along the course (a is its yaw) and slides across it. */
export function logAt(i: number, t: number): { x: number; z: number; a: number } {
  const g = GATES[(i * 2 + 1) % GATES.length], n = GATES[(i * 2 + 2) % GATES.length];
  const mx = (g.x + n.x) / 2, mz = (g.z + n.z) / 2;
  const dx = n.x - g.x, dz = n.z - g.z, l = Math.hypot(dx, dz);
  const px = -dz / l, pz = dx / l;
  const off = Math.sin(t * (0.55 + i * 0.12) + i * 2) * 8;
  return { x: mx + px * off, z: mz + pz * off, a: Math.atan2(dx, dz) };
}
export const LOGS = 5;

// ---------- buried treasure ----------
/**
 * Where treasure can be buried: flat, dry spots on Haven Rock and the Coral Reach atoll (the Grey Shallows rocks are too steep),
 * spread out so two maps never point to the same corner. Each treasure map marks one of these with an X.
 */
export const DIG_SPOTS: { x: number; y: number; z: number; place: string }[] = (() => {
  const out: { x: number; y: number; z: number; place: string }[] = [];
  for (const [key, want] of [['haven', 8], ['coral', 5], ['grey', 3]] as const) {
    const p = PLACES[key];
    const cand: { x: number; y: number; z: number }[] = [];
    for (let r = 4; r < 160; r += 3) for (let a = 0; a < 48; a++) {
      const x = p.x + Math.cos((a / 48) * Math.PI * 2) * r, z = p.z + Math.sin((a / 48) * Math.PI * 2) * r, y = groundAt(x, z);
      if (y < 0.9 || y > 9) continue;
      const slope = Math.max(Math.abs(groundAt(x + 1, z) - groundAt(x - 1, z)), Math.abs(groundAt(x, z + 1) - groundAt(x, z - 1))) / 2;
      if (slope > 0.35 || blocked(x, y + 0.5, z, false)) continue;
      cand.push({ x, y, z });
    }
    const mine: typeof cand = [];
    // farthest point first: start from the spot nearest the island's middle
    cand.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    if (cand.length) mine.push(cand[Math.floor(cand.length / 3)]);
    while (mine.length < want && mine.length < cand.length) {
      let best = cand[0], bd = -1;
      for (const c of cand) { const d = Math.min(...mine.map((m) => Math.hypot(m.x - c.x, m.z - c.z))); if (d > bd) { bd = d; best = c; } }
      mine.push(best);
    }
    for (const m of mine) out.push({ ...m, place: key });
  }
  return out;
})();

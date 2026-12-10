// Cook's world: a small blocky town in the Steal! look. A main street with six building lots (a 9 × 9 patch
// of gray wool for your bakery and a strip of grass behind it for farmland), five rival bakeries (stone,
// iron, gold, diamond and the dragon bakery) with storage rooms under them, and a village where the
// customers live. Every computer makes the same town from the seed; the host sends only changed blocks.

export const W = 112, H = 44, D = 112;
export const GY = 16; // you stand at this height on the grass (the grass block is y = 15)
export const DIG_FLOOR = 6; // the deepest you can dig under your patch

export enum B {
  AIR = 0, BEDROCK, GRASS, DIRT, STONE, COBBLE, GRAVEL, LOG, LEAVES, PLANKS, GLASS, BRICK, STONE_BRICK,
  WOOL_WHITE, WOOL_RED, WOOL_YELLOW, WOOL_BLUE, WOOL_GREEN, WOOL_PINK, WOOL_GRAY,
  FARMLAND, WHEAT_CROP, CARROT_CROP, MELON_CROP, PUMPKIN_CROP,
  OVEN, CHEST, DOOR, DOOR_TOP, LADDER, MENU, REGISTER, OPEN_SIGN, FLOWERS, LAMP,
  IRON_BLOCK, GOLD_BLOCK, DIAMOND_BLOCK, OBSIDIAN, DRAGON_SCALE, WATER, SAND, PATH,
  // furniture from the Town Shop, and the shop's own sign
  DESK, TABLE, DISPLAY, PLANT, PAINTING, SHOP_SIGN,
}
export const BLOCK_COUNT = 49;
/** Furniture that makes a bakery nicer (more customers). */
export const isDecor = (b: number) => b >= B.DESK && b <= B.PAINTING;
export const CROP_BLOCKS = [B.WHEAT_CROP, B.CARROT_CROP, B.MELON_CROP, B.PUMPKIN_CROP];
export const isCrop = (b: number) => b >= B.WHEAT_CROP && b <= B.PUMPKIN_CROP;
export const isDoor = (b: number) => b === B.DOOR || b === B.DOOR_TOP;

/** Blocks you walk through (doors depend on whether they're open, see World.solid). */
export const passable = (b: number) => b === B.AIR || isCrop(b) || b === B.FLOWERS || b === B.PLANT || b === B.LADDER || b === B.WATER;
/** Blocks you can see past, so the faces behind them are drawn. Doors are drawn on their own. */
export const seeThrough = (b: number) => b === B.AIR || b === B.GLASS || b === B.LEAVES || isCrop(b) || b === B.FLOWERS || b === B.LADDER || b === B.WATER || isDoor(b) || b === B.TABLE || b === B.DESK || b === B.DISPLAY || b === B.PLANT;
/** Blocks nobody can ever break. */
export const unbreakable = (b: number) => b === B.BEDROCK;

export function mulberry(seed: number) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Box { x0: number; z0: number; x1: number; z1: number } // inclusive
export const inBox = (b: Box, x: number, z: number) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;

export interface Plot {
  /** The 9 × 9 gray wool patch. */
  patch: Box;
  /** The grass strip behind it, for farmland. */
  farm: Box;
  /** Everything that counts as your lot (patch, farm and the grass between). */
  lot: Box;
  /** +1: the street is toward +z (north row), -1: toward -z (south row). */
  face: 1 | -1;
  /** Where you appear. */
  spawn: { x: number; z: number };
}

export interface Rival {
  i: number;
  x0: number; z0: number; size: number;
  /** The door, in the middle of the side facing the street. */
  door: { x: number; z: number };
  /** +1: the door is on the +z side. */
  face: 1 | -1;
  /** The protected box, storage room included. */
  box: Box;
  chests: { x: number; y: number; z: number }[];
  ladder: { x: number; z: number };
  register: { x: number; z: number };
}

const PLOT_X = [22, 46, 70];
export const STREET: Box = { x0: 3, z0: 52, x1: 108, z1: 60 };

export function makePlots(): Plot[] {
  const out: Plot[] = [];
  for (const row of [0, 1]) for (const x0 of PLOT_X) {
    if (row === 0) {
      const patch = { x0, z0: 40, x1: x0 + 8, z1: 48 };
      out.push({ patch, farm: { x0, z0: 32, x1: x0 + 8, z1: 37 }, lot: { x0: x0 - 2, z0: 31, x1: x0 + 10, z1: 50 }, face: 1, spawn: { x: x0 + 4.5, z: 50.5 } });
    } else {
      const patch = { x0, z0: 64, x1: x0 + 8, z1: 72 };
      out.push({ patch, farm: { x0, z0: 75, x1: x0 + 8, z1: 80 }, lot: { x0: x0 - 2, z0: 62, x1: x0 + 10, z1: 81 }, face: -1, spawn: { x: x0 + 4.5, z: 62.5 } });
    }
  }
  return out;
}
export const PLOTS = makePlots();

function makeRivals(): Rival[] {
  const spots: [number, number, number, 1 | -1][] = [
    [5, 40, 9, 1], [97, 40, 9, 1], [5, 64, 9, -1], [97, 64, 9, -1], [51, 12, 11, 1],
  ];
  return spots.map(([x0, z0, size, face], i) => {
    const mid = x0 + Math.floor(size / 2);
    const front = face === 1 ? z0 + size - 1 : z0;
    const back = face === 1 ? z0 + 1 : z0 + size - 2;
    const chests: Rival['chests'] = [];
    const n = [2, 2, 3, 3, 4][i];
    const cz = face === 1 ? z0 + 1 : z0 + size - 2;
    for (let k = 0; k < n; k++) chests.push({ x: x0 + 1 + k * 2, y: 10, z: cz });
    return {
      i, x0, z0, size, face,
      door: { x: mid, z: front },
      box: { x0: x0 - 1, z0: z0 - 1, x1: x0 + size, z1: z0 + size },
      chests,
      ladder: { x: x0 + size - 2, z: back },
      register: { x: mid, z: front - face * 3 },
    };
  });
}
export const RIVAL_SPOTS = makeRivals();
/** Which rival bakery this block belongs to (storage room and roof included), or -1. Anyone can break these; they fix themselves. */
export function rivalAt(x: number, y: number, z: number) { for (const rv of RIVAL_SPOTS) if (inBox(rv.box, x, z) && y >= 8 && y <= 30) return rv.i; return -1; }

/** Little houses the villagers walk out of. */
export const HOUSES: { x0: number; z0: number; door: { x: number; z: number } }[] = [
  { x0: 14, z0: 88 }, { x0: 30, z0: 88 }, { x0: 72, z0: 88 }, { x0: 88, z0: 88 },
  { x0: 14, z0: 100 }, { x0: 30, z0: 100 }, { x0: 72, z0: 100 }, { x0: 88, z0: 100 },
].map((h) => ({ ...h, door: { x: h.x0 + 2, z: h.z0 + (h.z0 < 95 ? 4 : 0) } }));
export const PLAZA = { x: 56, z: 94 };
/** The Town Shop in the middle of town, on the street. Furniture, upgrades and weapons are sold here. */
export const TOWN_SHOP: Box & { door: { x: number; z: number }; keeper: { x: number; z: number } } = {
  x0: 58, z0: 42, x1: 66, z1: 50, door: { x: 62, z: 50 }, keeper: { x: 62, z: 44 },
};
/** Close enough to the Town Shop to buy there. */
export const atTownShop = (x: number, y: number, z: number) => x >= TOWN_SHOP.x0 - 3 && x <= TOWN_SHOP.x1 + 3 && z >= TOWN_SHOP.z0 - 1 && z <= TOWN_SHOP.z1 + 4 && y >= 13 && y <= 26;
export const inTownShop = (x: number, z: number) => inBox(TOWN_SHOP, x, z);

export interface DoorInfo { dir: number; open: boolean }

export class World {
  data = new Uint8Array(W * H * D);
  /** Highest block you can't see through in each column (for shade). */
  top = new Int16Array(W * D);
  /** Doors, by the index of their bottom half. dir 0-3 is the way the door faces. */
  doors = new Map<number, DoorInfo>();
  /** Spots of the trees (so cut trees grow back). */
  trees: { x: number; z: number; h: number }[] = [];
  onChange: ((x: number, y: number, z: number) => void) | null = null;
  onDoor: ((i: number) => void) | null = null;
  private building = true;

  constructor(public seed: number) {
    this.generate();
    this.building = false;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) this.fixTop(x, z);
  }

  idx(x: number, y: number, z: number) { return (y * D + z) * W + x; }
  xyz(i: number) { const x = i % W, z = Math.floor(i / W) % D, y = Math.floor(i / (W * D)); return { x, y, z }; }
  in(x: number, y: number, z: number) { return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D; }
  get(x: number, y: number, z: number): number {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y >= H) return B.AIR;
    if (x < 0 || z < 0 || x >= W || z >= D || y < 0) return B.BEDROCK;
    return this.data[this.idx(x, y, z)];
  }
  peek(x: number, y: number, z: number): number { return this.in(x, y, z) ? this.data[this.idx(x, y, z)] : B.AIR; }
  set(x: number, y: number, z: number, b: number) {
    if (!this.in(x, y, z)) return;
    const i = this.idx(x, y, z);
    if (this.data[i] === b) return;
    const was = this.data[i];
    this.data[i] = b;
    if (was === B.DOOR && b !== B.DOOR) { this.doors.delete(i); this.onDoor?.(i); }
    if (this.building) return;
    this.fixTop(x, z);
    this.onChange?.(x, y, z);
  }
  private fixTop(x: number, z: number) {
    let y = H - 1;
    while (y > 0 && seeThrough(this.data[this.idx(x, y, z)])) y--;
    this.top[z * W + x] = y;
  }
  /** The bottom half of the door at this cell (or -1). */
  doorAt(x: number, y: number, z: number): number {
    const b = this.get(x, y, z);
    if (b === B.DOOR) return this.idx(Math.floor(x), Math.floor(y), Math.floor(z));
    if (b === B.DOOR_TOP) return this.idx(Math.floor(x), Math.floor(y) - 1, Math.floor(z));
    return -1;
  }
  setDoor(i: number, dir: number, open: boolean) {
    const d = this.doors.get(i);
    if (d && d.dir === dir && d.open === open) return;
    this.doors.set(i, { dir, open });
    this.onDoor?.(i);
  }
  isOpen(x: number, y: number, z: number) { const i = this.doorAt(x, y, z); return i >= 0 && !!this.doors.get(i)?.open; }
  solid(x: number, y: number, z: number) {
    const b = this.get(x, y, z);
    if (isDoor(b)) return !this.isOpen(x, y, z);
    return !passable(b);
  }
  sky(x: number, y: number, z: number) { return !this.in(x, 0, z) || y > this.top[z * W + x]; }

  // ---------- making the town ----------
  private fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number) {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, b);
  }
  private generate() {
    const r = mulberry(this.seed);
    // ground: bedrock, stone, dirt, grass
    this.fill(0, 0, 0, W - 1, 0, D - 1, B.BEDROCK);
    this.fill(0, 1, 0, W - 1, 11, D - 1, B.STONE);
    this.fill(0, 12, 0, W - 1, 14, D - 1, B.DIRT);
    this.fill(0, 15, 0, W - 1, 15, D - 1, B.GRASS);
    // the main street, the dragon road and the village lanes
    this.fill(STREET.x0, 15, STREET.z0, STREET.x1, 15, STREET.z1, B.PATH);
    this.fill(55, 15, 24, 57, 15, STREET.z0 - 1, B.PATH);
    this.fill(53, 15, STREET.z1 + 1, 59, 15, 106, B.PATH);
    this.fill(10, 15, 94, 102, 15, 97, B.PATH);
    // the plaza and its fountain
    this.fill(PLAZA.x - 6, 15, PLAZA.z - 5, PLAZA.x + 6, 15, PLAZA.z + 5, B.PATH);
    this.fill(PLAZA.x - 2, 16, PLAZA.z - 2, PLAZA.x + 2, 16, PLAZA.z + 2, B.STONE_BRICK);
    this.fill(PLAZA.x - 1, 16, PLAZA.z - 1, PLAZA.x + 1, 16, PLAZA.z + 1, B.WATER);
    this.set(PLAZA.x, 17, PLAZA.z, B.STONE_BRICK); this.set(PLAZA.x, 18, PLAZA.z, B.WATER);
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { this.set(PLAZA.x + dx * 2, 16, PLAZA.z + dz, B.FLOWERS); }
    // street lamps
    for (let x = 8; x < 106; x += 12) for (const z of [STREET.z0 - 1, STREET.z1 + 1]) {
      if (PLOTS.some((p) => x >= p.lot.x0 && x <= p.lot.x1) || RIVAL_SPOTS.some((rv) => x >= rv.box.x0 - 1 && x <= rv.box.x1 + 1)) continue;
      this.fill(x, 16, z, x, 18, z, B.LOG); this.set(x, 19, z, B.LAMP);
    }
    // the lots: gray wool patch, grass between, farm strip with a little fence of flowers at the corners
    for (const p of PLOTS) {
      this.fill(p.patch.x0, 15, p.patch.z0, p.patch.x1, 15, p.patch.z1, B.WOOL_GRAY);
      // a path from the patch to the street
      const zs = p.face === 1 ? [p.patch.z1 + 1, STREET.z0 - 1] : [STREET.z1 + 1, p.patch.z0 - 1];
      this.fill(p.patch.x0 + 3, 15, zs[0], p.patch.x0 + 5, 15, zs[1], B.PATH);
      for (const [x, z] of [[p.farm.x0 - 1, p.farm.z0 - 1], [p.farm.x1 + 1, p.farm.z0 - 1], [p.farm.x0 - 1, p.farm.z1 + 1], [p.farm.x1 + 1, p.farm.z1 + 1]]) this.set(x, 16, z, B.LOG);
    }
    for (const rv of RIVAL_SPOTS) this.buildRival(rv);
    this.buildTownShop();
    for (const h of HOUSES) this.buildHouse(h.x0, h.z0, h.z0 < 95 ? 1 : -1, r);
    // trees on the empty grass
    const free = (x: number, z: number) => {
      if (x < 3 || z < 3 || x > W - 4 || z > D - 4) return false;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (this.get(x + dx, 15, z + dz) !== B.GRASS || this.get(x + dx, 16, z + dz) !== B.AIR) return false;
      if (PLOTS.some((p) => x >= p.lot.x0 - 2 && x <= p.lot.x1 + 2 && z >= p.lot.z0 - 2 && z <= p.lot.z1 + 2)) return false;
      if (x >= TOWN_SHOP.x0 - 3 && x <= TOWN_SHOP.x1 + 3 && z >= TOWN_SHOP.z0 - 3 && z <= TOWN_SHOP.z1 + 3) return false;
      if (RIVAL_SPOTS.some((rv) => x >= rv.box.x0 - 2 && x <= rv.box.x1 + 2 && z >= rv.box.z0 - 2 && z <= rv.box.z1 + 2)) return false;
      return !this.trees.some((t) => Math.abs(t.x - x) < 5 && Math.abs(t.z - z) < 5);
    };
    for (let tries = 0; tries < 900 && this.trees.length < 46; tries++) {
      const x = 3 + Math.floor(r() * (W - 6)), z = 3 + Math.floor(r() * (D - 6));
      if (!free(x, z)) continue;
      const h = 4 + Math.floor(r() * 2);
      this.trees.push({ x, z, h });
      this.growTree(x, z, h);
    }
  }
  growTree(x: number, z: number, h: number) {
    for (let dy = 0; dy < 3; dy++) {
      const rad = dy === 2 ? 1 : 2;
      for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
        if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        if (this.get(x + dx, GY + h - 2 + dy, z + dz) === B.AIR) this.set(x + dx, GY + h - 2 + dy, z + dz, B.LEAVES);
      }
    }
    this.set(x, GY + h + 1, z, B.LEAVES);
    for (let y = GY; y < GY + h; y++) this.set(x, y, z, B.LOG);
  }
  private buildHouse(x0: number, z0: number, face: 1 | -1, r: () => number) {
    const wall = [B.PLANKS, B.BRICK, B.WOOL_WHITE, B.STONE_BRICK][Math.floor(r() * 4)];
    const roof = [B.WOOL_RED, B.WOOL_BLUE, B.WOOL_GREEN, B.LOG][Math.floor(r() * 4)];
    this.fill(x0, 16, z0, x0 + 4, 19, z0 + 4, wall);
    this.fill(x0 + 1, 16, z0 + 1, x0 + 3, 18, z0 + 3, B.AIR);
    this.fill(x0 - 1, 20, z0 - 1, x0 + 5, 20, z0 + 5, roof);
    this.fill(x0, 21, z0, x0 + 4, 21, z0 + 4, roof);
    this.set(x0, 17, z0 + 2, B.GLASS); this.set(x0 + 4, 17, z0 + 2, B.GLASS);
    const dz = face === 1 ? z0 + 4 : z0;
    this.set(x0 + 2, 16, dz, B.DOOR); this.set(x0 + 2, 17, dz, B.DOOR_TOP);
    this.doors.set(this.idx(x0 + 2, 16, dz), { dir: face === 1 ? 0 : 2, open: false });
    this.set(x0 + 2, 16, dz + face, B.PATH); this.set(x0 + 2, 15, dz + face, B.PATH);
    this.set(x0 + 4, 16, dz + face, B.FLOWERS);
  }
  private buildTownShop() {
    const { x0, z0, x1, z1, door, keeper } = TOWN_SHOP;
    this.fill(x0, 15, z0, x1, 15, z1, B.STONE_BRICK);
    this.fill(x0 + 1, 15, z0 + 1, x1 - 1, 15, z1 - 1, B.PLANKS);
    this.fill(x0, 16, z0, x1, 20, z1, B.BRICK);
    this.fill(x0 + 1, 16, z0 + 1, x1 - 1, 20, z1 - 1, B.AIR);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) this.fill(x, 16, z, x, 20, z, B.STONE_BRICK);
    // a striped roof and an awning over the front
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      const stripe = (x - x0) % 2 === 0 ? B.WOOL_RED : B.WOOL_WHITE;
      this.fill(x, 21, z0 - 1, x, 21, z1 + 1, stripe);
      if (x > x0 - 1 && x < x1 + 1) this.fill(x, 22, z0 + 1, x, 22, z1 - 1, stripe);
      this.set(x, 20, z1 + 1, stripe);
    }
    // a wide open doorway, windows and the big SHOP sign
    this.fill(door.x - 1, 16, z1, door.x + 1, 18, z1, B.AIR);
    for (const x of [x0 + 1, x0 + 2, x1 - 2, x1 - 1]) this.fill(x, 17, z1, x, 18, z1, B.GLASS);
    for (const z of [z0 + 3, z0 + 5]) { this.fill(x0, 17, z, x0, 18, z, B.GLASS); this.fill(x1, 17, z, x1, 18, z, B.GLASS); }
    this.fill(door.x - 2, 19, z1, door.x + 2, 19, z1, B.WOOL_BLUE); this.set(door.x, 19, z1, B.SHOP_SIGN);
    this.fill(door.x - 1, 15, z1 + 1, door.x + 1, 15, STREET.z0 - 1, B.PATH);
    // the counter with the shopkeeper behind it, and the things for sale on show
    const cz = keeper.z + 2;
    for (let x = x0 + 1; x <= x1 - 1; x++) this.set(x, 16, cz, [B.DISPLAY, B.DESK][x % 2]);
    this.set(keeper.x, 16, cz, B.REGISTER);
    this.set(x0 + 1, 16, z0 + 1, B.PLANT); this.set(x1 - 1, 16, z0 + 1, B.PLANT);
    this.set(x0 + 1, 16, z1 - 1, B.PLANT); this.set(x1 - 1, 16, z1 - 1, B.PLANT);
    this.set(x0 + 1, 16, z1 - 2, B.TABLE); this.set(x1 - 1, 16, z1 - 2, B.TABLE);
    for (const x of [x0 + 2, x1 - 2]) this.set(x, 18, z0, B.PAINTING);
    for (const x of [x0 + 2, x1 - 2]) for (const z of [z0 + 2, z1 - 2]) this.set(x, 20, z, B.LAMP);
    this.set(x0 - 1, 16, z1 + 1, B.FLOWERS); this.set(x1 + 1, 16, z1 + 1, B.FLOWERS);
  }
  private buildRival(rv: Rival) {
    const def = [
      [B.STONE_BRICK, B.COBBLE], [B.IRON_BLOCK, B.STONE_BRICK], [B.GOLD_BLOCK, B.IRON_BLOCK], [B.DIAMOND_BLOCK, B.GOLD_BLOCK], [B.DRAGON_SCALE, B.OBSIDIAN],
    ][rv.i];
    const [wall, trim] = def;
    const { x0, z0, size } = rv, x1 = x0 + size - 1, z1 = z0 + size - 1;
    const tall = rv.i === 4 ? 7 : 5;
    this.fill(x0, 15, z0, x1, 15, z1, trim);
    this.fill(x0, 16, z0, x1, 15 + tall, z1, wall);
    this.fill(x0 + 1, 16, z0 + 1, x1 - 1, 15 + tall - 1, z1 - 1, B.AIR);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) this.fill(x, 16, z, x, 15 + tall, z, trim);
    this.fill(x0 - 1, 16 + tall, z0 - 1, x1 + 1, 16 + tall, z1 + 1, trim);
    this.fill(x0 + 1, 17 + tall, z0 + 1, x1 - 1, 17 + tall, z1 - 1, wall);
    if (rv.i === 4) {
      // dragon horns on the roof
      for (const x of [x0 + 1, x1 - 1]) { this.fill(x, 18 + tall, z0 + 1, x, 20 + tall, z0 + 1, B.OBSIDIAN); this.fill(x, 18 + tall, z1 - 1, x, 20 + tall, z1 - 1, B.OBSIDIAN); }
    }
    // windows on the sides
    for (const z of [z0 + 3, z1 - 3]) { this.fill(x0, 17, z, x0, 18, z, B.GLASS); this.fill(x1, 17, z, x1, 18, z, B.GLASS); }
    // door
    this.set(rv.door.x, 16, rv.door.z, B.DOOR); this.set(rv.door.x, 17, rv.door.z, B.DOOR_TOP);
    this.doors.set(this.idx(rv.door.x, 16, rv.door.z), { dir: rv.face === 1 ? 0 : 2, open: false });
    this.fill(rv.door.x - 1, 15, rv.door.z + rv.face, rv.door.x + 1, 15, rv.face === 1 ? STREET.z0 - 1 : rv.door.z + rv.face, B.PATH);
    if (rv.face === -1) this.fill(rv.door.x - 1, 15, STREET.z1 + 1, rv.door.x + 1, 15, rv.door.z - 1, B.PATH);
    // counter, register, oven and menu board
    const rz = rv.register.z;
    this.fill(x0 + 1, 16, rz, x1 - 1, 16, rz, B.PLANKS);
    this.set(rv.door.x, 16, rz, B.AIR);
    this.set(rv.door.x - 1, 16, rz, B.REGISTER);
    const backZ = rv.face === 1 ? z0 + 1 : z1 - 1;
    this.set(x0 + 1, 16, backZ, B.OVEN); this.set(x0 + 2, 16, backZ, B.OVEN);
    this.set(rv.door.x, 18, rv.face === 1 ? z0 : z1, B.MENU);
    this.set(x0 + 1, 19, z0 + 1, B.LAMP); this.set(x1 - 1, 19, z1 - 1, B.LAMP);
    // the storage room underneath, down a ladder
    this.fill(x0, 9, z0, x1, 13, z1, trim);
    this.fill(x0 + 1, 10, z0 + 1, x1 - 1, 12, z1 - 1, B.AIR);
    for (let y = 10; y <= 15; y++) this.set(rv.ladder.x, y, rv.ladder.z, B.LADDER);
    this.set(rv.ladder.x, 16, rv.ladder.z, B.AIR);
    for (const c of rv.chests) this.set(c.x, c.y, c.z, B.CHEST);
    this.set(x0 + 2, 12, z0 + 3, B.LAMP);
  }
}

// ---------- walking ----------
export const PW = 0.3; // half width
export const PH = 1.8;
export const EYE = 1.6;
export const SPEED = 4.4;
const GRAV = 30, JUMP = 9.2;

export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; ground: boolean }
export const body = (x: number, y: number, z: number): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, ground: false });

function hits(wd: World, x: number, y: number, z: number) {
  for (let bx = Math.floor(x - PW); bx <= Math.floor(x + PW - 1e-6); bx++)
    for (let by = Math.floor(y); by <= Math.floor(y + PH - 1e-6); by++)
      for (let bz = Math.floor(z - PW); bz <= Math.floor(z + PW - 1e-6); bz++)
        if (wd.solid(bx, by, bz)) return true;
  return false;
}
export const onLadder = (w: World, b: Body) => w.get(b.x, b.y + 0.1, b.z) === B.LADDER || w.get(b.x, b.y + 1, b.z) === B.LADDER;

/** Moves you one step. `fwd`/`side` are -1…1, `yaw` is the way you face. Ladders: walk into them or jump to climb, crouch to go down. */
export function step(w: World, b: Body, dt: number, fwd: number, side: number, yaw: number, jump: boolean, down: boolean, slow = 1) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  let mx = -sin * fwd + cos * side, mz = -cos * fwd - sin * side;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  const speed = SPEED * slow;
  const accel = b.ground ? 14 : 5;
  b.vx += (mx * speed - b.vx) * Math.min(1, accel * dt);
  b.vz += (mz * speed - b.vz) * Math.min(1, accel * dt);
  const ladder = onLadder(w, b);
  if (ladder) {
    b.vy = jump || fwd > 0.2 ? 3.4 : down ? -3.4 : -1.2;
  } else {
    if (jump && b.ground) { b.vy = JUMP; b.ground = false; }
    b.vy = Math.max(-50, b.vy - GRAV * dt);
  }
  const dx = b.vx * dt, dy = b.vy * dt, dz = b.vz * dt;
  const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.25) || 1;
  b.ground = false;
  for (let i = 0; i < n; i++) {
    const nx = b.x + dx / n;
    if (!hits(w, nx, b.y, b.z)) b.x = nx; else b.vx = 0;
    const nz = b.z + dz / n;
    if (!hits(w, b.x, b.y, nz)) b.z = nz; else b.vz = 0;
    const ny = b.y + dy / n;
    if (!hits(w, b.x, ny, b.z)) b.y = ny;
    else {
      if (dy < 0) { b.ground = true; b.y = Math.floor(ny) + 1; }
      else b.y = Math.ceil(ny + PH) - PH - 0.001;
      b.vy = 0;
      break;
    }
  }
  if (!b.ground && b.vy <= 0 && hits(w, b.x, b.y - 0.05, b.z)) b.ground = true;
  // stuck inside blocks (someone built on you): pop up
  if (hits(w, b.x, b.y, b.z)) { let y = Math.floor(b.y) + 1; while (y < H && hits(w, b.x, y, b.z)) y++; b.y = y; b.vy = 0; }
}

/** Does a block cell overlap a body standing at x, y, z? */
export function overlaps(cx: number, cy: number, cz: number, x: number, y: number, z: number) {
  return cx + 1 > x - PW && cx < x + PW && cy + 1 > y && cy < y + PH && cz + 1 > z - PW && cz < z + PW;
}

export function raycast(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity, tdz = dz ? Math.abs(1 / dz) : Infinity;
  let tx = dx ? ((sx > 0 ? x + 1 - ox : ox - x) * tdx) : Infinity;
  let ty = dy ? ((sy > 0 ? y + 1 - oy : oy - y) * tdy) : Infinity;
  let tz = dz ? ((sz > 0 ? z + 1 - oz : oz - z) * tdz) : Infinity;
  let nx = 0, ny = 0, nz = 0, t = 0;
  while (t <= max) {
    const b = w.get(x, y, z);
    if (b !== B.AIR && b !== B.WATER && w.in(x, y, z)) return { x, y, z, nx, ny, nz, t, b };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
    else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}

export const dirOf = (yaw: number, pitch: number) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });

// ---------- where can villagers walk ----------
/** Can someone stand with their feet in this cell? */
export function standable(w: World, x: number, y: number, z: number) {
  if (!w.in(x, y, z)) return false;
  const here = w.get(x, y, z), head = w.get(x, y + 1, z);
  const free = (b: number, yy: number) => passable(b) && b !== B.WATER || (isDoor(b) && w.doorAt(x, yy, z) >= 0);
  if (!free(here, y) || !free(head, y + 1)) return false;
  const below = w.get(x, y - 1, z);
  return here === B.LADDER || below === B.LADDER || (!passable(below) && !isDoor(below));
}

/**
 * A* over the cells people can stand in. Steps: sideways (up 1 or down up to 3), and up/down ladders.
 * Doors count as open (villagers open them). Returns the cells to walk through, or null.
 */
export function findPath(w: World, sx: number, sy: number, sz: number, gx: number, gy: number, gz: number, maxNodes = 6000, near = 0): [number, number, number][] | null {
  sx = Math.floor(sx); sy = Math.floor(sy); sz = Math.floor(sz);
  if (!standable(w, sx, sy, sz)) { if (standable(w, sx, sy + 1, sz)) sy++; else if (standable(w, sx, sy - 1, sz)) sy--; }
  const key = (x: number, y: number, z: number) => (y * D + z) * W + x;
  const goal = key(gx, gy, gz);
  const h = (x: number, y: number, z: number) => Math.abs(x - gx) + Math.abs(z - gz) + Math.abs(y - gy) * 1.5;
  const g = new Map<number, number>(), from = new Map<number, number>();
  // a small binary heap
  const heap: [number, number][] = [];
  const push = (f: number, k: number) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const start = key(sx, sy, sz);
  g.set(start, 0); push(h(sx, sy, sz), start);
  let n = 0, best = start, bestH = h(sx, sy, sz);
  while (heap.length && n++ < maxNodes) {
    const [, k] = pop();
    const x = k % W, z = Math.floor(k / W) % D, y = Math.floor(k / (W * D));
    const hk = h(x, y, z);
    if (hk < bestH) { bestH = hk; best = k; }
    if (k === goal || (near > 0 && Math.abs(x - gx) + Math.abs(z - gz) <= near && Math.abs(y - gy) <= 1)) { best = k; bestH = 0; break; }
    const gk = g.get(k)!;
    const tryStep = (nx: number, ny: number, nz: number, cost: number) => {
      const nk = key(nx, ny, nz);
      const ng = gk + cost;
      if (ng >= (g.get(nk) ?? Infinity)) return;
      g.set(nk, ng); from.set(nk, k); push(ng + h(nx, ny, nz), nk);
    };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (standable(w, nx, y, nz)) tryStep(nx, y, nz, 1);
      else if (standable(w, nx, y + 1, nz) && passable(w.get(x, y + 2, z))) tryStep(nx, y + 1, nz, 1.5);
      else for (let d = 1; d <= 3; d++) {
        if (!passable(w.get(nx, y - d + 1, nz)) && !isDoor(w.get(nx, y - d + 1, nz))) break;
        if (standable(w, nx, y - d, nz)) { tryStep(nx, y - d, nz, 1 + d * 0.3); break; }
      }
    }
    // ladders
    if (w.get(x, y, z) === B.LADDER || w.get(x, y + 1, z) === B.LADDER) if (standable(w, x, y + 1, z)) tryStep(x, y + 1, z, 1);
    if (w.get(x, y - 1, z) === B.LADDER && standable(w, x, y - 1, z)) tryStep(x, y - 1, z, 1);
  }
  if (bestH > 0) return null;
  const path: [number, number, number][] = [];
  let k: number | undefined = best;
  while (k !== undefined && k !== start) { path.push([k % W, Math.floor(k / (W * D)), Math.floor(k / W) % D]); k = from.get(k); }
  path.reverse();
  return path;
}

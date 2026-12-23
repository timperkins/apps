// Shifter's world: one wide side-view map made of 32-pixel blocks. Sea on the left, then the meadow, jungle, savanna,
// mountains and Mixo's castle, with sky above and caves below. Made from code and always the same. No DOM.

export const T = 32;
export const W = 420;
export const H = 130;
export const SEA = 60; // the row where the sea starts

export const AIR = 0, DIRT = 1, STONE = 2, SAND = 3, CRACK = 4, CLOUD = 5, WOOD = 6, ICE = 7, GATE = 8, LEAF = 9, BRICK = 10, SNOW = 11;
export const isSolid = (t: number) => t !== AIR && t !== CLOUD && t !== LEAF;
/** You can stand on these but jump up through them. */
export const isPlatform = (t: number) => t === CLOUD || t === LEAF;
export const isSoft = (t: number) => t === DIRT || t === SAND || t === SNOW;

export type Biome = 'ice' | 'sea' | 'beach' | 'meadow' | 'jungle' | 'savanna' | 'mountain' | 'castle';
export const BIOME_NAMES: Record<Biome, string> = { ice: 'Frosty Sea', sea: 'Coral Sea', beach: 'Sunny Beach', meadow: 'Home Meadow', jungle: 'Tangle Jungle', savanna: 'Golden Savanna', mountain: 'Cloudtop Mountains', castle: 'Mixo’s Castle' };
export function biomeAt(tx: number): Biome {
  if (tx < 32) return 'ice';
  if (tx < 116) return 'sea';
  if (tx < 138) return 'beach';
  if (tx < 205) return 'meadow';
  if (tx < 268) return 'jungle';
  if (tx < 332) return 'savanna';
  if (tx < 386) return 'mountain';
  return 'castle';
}

export interface Decor { k: string; x: number; y: number; s: number; v: number }
export interface GemSpot { id: string; name: string; hint: string; x: number; y: number; ghost?: boolean }
export interface Wild { id: string; x: number; y: number }
export interface World {
  tiles: Uint8Array; water: Uint8Array;
  /** First ground row in each column, before caves were cut. */
  top: Int16Array;
  decor: Decor[]; gems: GemSpot[]; wild: Wild[]; snacks: { x: number; y: number; k: string }[];
  camps: { x: number; y: number; name: string }[];
  /** Dark places, in blocks: x0, y0, x1, y1. */
  dark: [number, number, number, number][];
}

export const HOME = { x: 160, name: 'Home' };
export const ARENA = { x0: 389, x1: 414, y0: 34, y1: 55, door: 388 };
export const STORM = { y0: 9, y1: 13 };

function rng(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Ground row for a column: straight lines between these points, plus little bumps on land. */
const SHAPE: [number, number][] = [
  [0, 86], [30, 90], [44, 94], [56, 98], [61, 120], [72, 120], [77, 99], [82, 92], [95, 91], [100, 84], [112, 78], [122, 66], [130, 58], [138, 56],
  [205, 55], [268, 55], [330, 55], [336, 48], [342, 42], [346, 34], [352, 28], [357, 21], [361, 21], [366, 30], [372, 38], [378, 47], [384, 56], [420, 56],
];
function shape(x: number) {
  for (let i = 1; i < SHAPE.length; i++) {
    const [x1, y1] = SHAPE[i], [x0, y0] = SHAPE[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return 56;
}

export function makeWorld(): World {
  const r = rng(7);
  const tiles = new Uint8Array(W * H);
  const water = new Uint8Array(W * H);
  const top = new Int16Array(W);
  const decor: Decor[] = [];
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? STONE : tiles[y * W + x]);
  const set = (x: number, y: number, t: number) => { if (x >= 0 && y >= 0 && x < W && y < H) tiles[y * W + x] = t; };
  const fill = (x0: number, y0: number, x1: number, y1: number, t: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, t); };
  const wet = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!isSolid(at(x, y))) water[y * W + x] = 1; };

  // ---------- the ground ----------
  for (let x = 0; x < W; x++) {
    const b = biomeAt(x);
    let y = shape(x);
    if (b === 'meadow' || b === 'jungle' || b === 'savanna') y += Math.sin(x * 0.17) * 1.3 + Math.sin(x * 0.071 + 2) * 1.4;
    if (b === 'sea' || b === 'ice') y += Math.sin(x * 0.4) * 1.1 + Math.sin(x * 0.13) * 1.5;
    if (x > 384) y = 56;
    top[x] = Math.round(y);
  }
  // flat spots to build on
  const flat = (x0: number, x1: number, y = top[Math.round((x0 + x1) / 2)]) => { for (let x = x0; x <= x1; x++) top[x] = y; return y; };
  const homeY = flat(153, 168);
  const hutY = flat(311, 321);
  const treeY = flat(210, 222);
  // everyone can walk up one block, so the ground between them never steps more than that
  const ease = (from: number, to: number) => { const d = Math.sign(to - from); for (let x = from + d; x !== to + d; x += d) top[x] = Math.max(top[x - d] - 1, Math.min(top[x - d] + 1, top[x])); };
  for (let x = 169; x <= 182; x++) top[x] = top[168]; // level ground for the mouse hole
  ease(182, 209); ease(153, 126); ease(222, 268); ease(311, 269); ease(321, 332);
  for (let x = 0; x < W; x++) {
    const b = biomeAt(x);
    for (let y = top[x]; y < H; y++) {
      const d = y - top[x];
      let t = DIRT;
      if (b === 'sea' || b === 'ice' || b === 'beach') t = d < 5 ? SAND : STONE;
      else if (b === 'mountain') t = d < 2 && y < 34 ? SNOW : STONE;
      else if (b === 'castle') t = d < 2 ? DIRT : STONE;
      else t = d < 24 ? DIRT : STONE;
      if (y > H - 4) t = STONE;
      set(x, y, t);
    }
  }
  // stones in the dirt, so digging has some twists
  for (let i = 0; i < 90; i++) {
    const x = 140 + Math.floor(r() * 188), y = top[Math.min(W - 1, x)] + 5 + Math.floor(r() * 18);
    for (let k = 0; k < 4; k++) { const a = x + (k & 1), c = y + (k >> 1); if (at(a, c) === DIRT) set(a, c, STONE); }
  }

  // ---------- water ----------
  wet(0, SEA, 130, H - 1);
  const pool = (x0: number, x1: number, deep: number) => {
    const lip = Math.max(top[x0 - 1], top[x1 + 1]);
    for (let x = x0; x <= x1; x++) {
      const e = Math.min(x - x0, x1 - x) + 1;
      const d = Math.min(deep, Math.round(e * 1.4));
      for (let y = 0; y < lip + d; y++) if (y >= Math.min(top[x], lip) - 1) set(x, y, AIR);
      for (let y = lip; y < lip + d; y++) water[y * W + x] = 1;
      top[x] = lip + d;
    }
    // no walls sticking up beside the water
    for (const x of [x0 - 1, x1 + 1]) for (let y = 0; y < lip; y++) if (y >= top[x]) set(x, y, AIR);
    top[x0 - 1] = Math.max(top[x0 - 1], lip); top[x1 + 1] = Math.max(top[x1 + 1], lip);
    return lip;
  };
  pool(185, 193, 6);
  const riverLip = pool(230, 246, 11);
  pool(290, 303, 6);

  // ---------- the frosty sea ----------
  fill(3, 59, 27, 60, ICE);
  fill(9, 50, 20, 67, ICE);
  for (let x = 9; x <= 20; x++) for (let y = 50; y < 56; y++) if (y < 50 + Math.abs(x - 14) * 0.9) set(x, y, AIR);
  fill(12, 60, 17, 63, AIR); wet(12, 61, 17, 63);
  fill(13, 64, 16, 67, CRACK);

  // ---------- shipwreck ----------
  const sy = Math.max(top[84], top[94]);
  for (let x = 82; x <= 96; x++) for (let y = sy - 9; y < sy; y++) { set(x, y, AIR); water[y * W + x] = 1; }
  fill(82, sy - 6, 96, sy - 1, WOOD); fill(84, sy - 5, 94, sy - 2, AIR); wet(84, sy - 5, 94, sy - 2);
  set(83, sy - 4, AIR); set(82, sy - 4, AIR); wet(82, sy - 4, 83, sy - 4);
  fill(89, sy - 5, 89, sy - 3, WOOD);
  decor.push({ k: 'mast', x: 89.5, y: sy - 6, s: 1, v: 0 });

  // ---------- mouse hole ----------
  // a little mound with a hole at its foot: only one block high, so big animals and people hop over it
  const my = top[172];
  for (let x = 168; x <= 182; x++) { fill(x, 0, x, my - 1, AIR); fill(x, my, x, my + 12, STONE); set(x, my, DIRT); set(x, my + 1, DIRT); }
  fill(171, my - 2, 175, my - 1, STONE); fill(171, my - 1, 172, my - 1, AIR);
  for (let k = 0; k < 5; k++) fill(173 + k, my - 1 + k, 173 + k, my + k, AIR); // steps down
  fill(178, my + 3, 181, my + 4, AIR);

  // ---------- buried treasure ----------
  const by = top[197] + 15;
  fill(195, by, 199, by + 1, AIR);
  for (const [x, y] of [[194, by - 1], [200, by - 1], [194, by + 2], [200, by + 2]]) set(x, y, STONE);

  // ---------- giant hollow tree ----------
  fill(212, 30, 220, treeY - 1, WOOD); fill(214, 33, 218, treeY - 2, AIR); fill(211, treeY - 3, 221, treeY - 1, WOOD); fill(214, treeY - 3, 218, treeY - 2, AIR);
  set(212, 38, AIR); set(213, 38, AIR);
  for (const [x, y, n] of [[204, 45, 5], [223, 42, 6], [205, 34, 4], [223, 33, 5]]) fill(x, y, x + n, y, LEAF);
  fill(208, 28, 224, 28, LEAF);
  decor.push({ k: 'bigtree', x: 216.5, y: treeY, s: 1, v: 0 });
  // leafy branches across the jungle
  for (let x = 226; x < 266; x += 7) { const y = Math.min(top[x], 58) - 7 - Math.floor(r() * 5); fill(x, y, x + 3, y, LEAF); }

  // ---------- stone hut in the savanna ----------
  fill(312, hutY - 6, 320, hutY - 1, STONE); fill(314, hutY - 4, 318, hutY - 1, AIR); fill(312, hutY - 4, 313, hutY - 1, CRACK);
  // a few cracked boulders to smash
  for (const x of [276, 284, 306, 326, 260, 181]) { fill(x, top[x] - 2, x + 1, top[x] - 1, CRACK); if (top[x + 1] > top[x]) set(x + 1, top[x], CRACK); }

  // ---------- bat cave, down from the savanna ----------
  let cx = 325, cy = top[325];
  const dig = (x: number, y: number, rad: number) => { for (let a = -rad; a <= rad; a++) for (let c = -rad; c <= rad; c++) if (a * a + c * c <= rad * rad + 1) { const X = Math.round(x) + a, Y = Math.round(y) + c; if (Y < H - 4 && Y >= 0) set(X, Y, AIR); } };
  while (cy < 82) { dig(cx, cy, 2); cy += 0.8; cx -= cy < 66 ? 0.7 : 0.25; }
  for (let x = cx; x > 262; x--) dig(x, 84 + Math.sin(x * 0.25) * 3, 3 + (Math.sin(x * 0.4) > 0 ? 1 : 0));
  for (let y = 84; y < 100; y++) dig(276 + Math.sin(y * 0.5) * 2, y, 2);
  for (let x = 276; x < 312; x++) dig(x, 101 + Math.sin(x * 0.3) * 2, 3);
  for (let y = 88; y > 74; y--) dig(263, y, 2);

  // ---------- a small lake cave under the jungle ----------
  for (let x = 236; x < 256; x++) dig(x, 74 + Math.sin(x * 0.5), 2);
  for (let y = riverLip + 6; y < 74; y++) dig(238, y, 1);
  wet(228, riverLip + 5, 258, 80);

  // ---------- up in the sky ----------
  for (let x = 240; x <= 262; x++) { const d = Math.round(5 * Math.sin(((x - 239) / 24) * Math.PI) + 1); for (let y = 22; y < 22 + d; y++) set(x, y, DIRT); }
  for (const [x, y, n] of [[150, 40, 6], [166, 33, 6], [180, 26, 7], [198, 24, 6], [222, 23, 7], [272, 30, 7], [288, 25, 6], [120, 36, 6], [100, 28, 7], [70, 34, 6], [40, 30, 8], [310, 32, 7], [328, 24, 6]]) fill(x, y, x + n, y, CLOUD);
  fill(152, 5, 168, 5, CLOUD); fill(155, 4, 165, 4, CLOUD);

  // ---------- mountain ledges ----------
  for (const [x, y, n] of [[334, 40, 4], [340, 31, 3], [347, 23, 3], [370, 29, 4], [377, 39, 4]]) fill(x, y, x + n, y, LEAF);
  // a tunnel straight through to the castle
  for (let x = 329; x <= 386; x++) for (let y = 51; y <= 55; y++) set(x, y, AIR);
  for (let x = 329; x <= 387; x++) { set(x, 56, STONE); if (top[x] > 56) top[x] = 56; }

  // ---------- castle ----------
  fill(388, 31, 416, 55, BRICK); fill(ARENA.x0, ARENA.y0, ARENA.x1, ARENA.y1, AIR); fill(388, 56, 416, 60, BRICK);
  fill(388, 52, 388, 55, GATE);
  fill(393, 49, 397, 49, LEAF); fill(406, 49, 410, 49, LEAF); fill(399, 43, 404, 43, LEAF);
  fill(417, 0, 419, 55, STONE);

  // ---------- gems ----------
  const G = (id: string, name: string, hint: string, x: number, y: number, ghost?: boolean): GemSpot => ({ id, name, hint, x: (x + 0.5) * T, y: (y + 0.5) * T, ghost });
  const gems: GemSpot[] = [
    G('mouse', 'Mouse Hole Gem', 'A tiny tunnel by your house. Who is small enough?', 180, my + 4),
    G('dirt', 'Buried Gem', 'Deep under the X in the meadow. Who can dig?', 197, by + 1),
    G('ship', 'Shipwreck Gem', 'Inside the sunken ship. The hole is very small.', 92, sy - 3),
    G('trench', 'Trench Gem', 'At the very bottom of the dark sea trench.', 67, Math.max(top[66], top[67], top[68]) - 2),
    G('ice', 'Iceberg Gem', 'Inside the iceberg. Break the cracked ice from below.', 14, 62),
    G('tree', 'Hollow Tree Gem', 'Inside the giant tree. The way in is high up and tiny.', 216, treeY - 3),
    G('river', 'River Gem', 'In a flooded cave under the jungle river.', 253, 74),
    G('island', 'Sky Island Gem', 'On the island that floats over the jungle.', 251, 19),
    G('hut', 'Stone Hut Gem', 'Behind a cracked wall in the savanna. Who is strong?', 316, hutY - 2),
    G('bat', 'Ghost Gem', 'Hidden in the dark cave. You need sonar or a super nose to see it.', 308, 101, true),
    G('peak', 'Mountain Gem', 'On the snowy top of the highest mountain.', 359, 18),
    G('storm', 'Storm Gem', 'Above the storm clouds. Only a mighty flyer gets through.', 160, 2),
  ];

  // ---------- plants and other pretty things ----------
  const ground = (x: number) => { for (let y = x > 238 && x < 264 ? 32 : 0; y < H; y++) if (isSolid(at(x, y))) return y; return H; };
  const put = (k: string, x: number, s = 1, v = r()) => decor.push({ k, x: x + 0.5, y: ground(x), s, v });
  put('home', 156, 1); put('sign', 163, 1, 0); put('xmark', 197, 1);
  for (let x = 2; x < 384; x++) {
    const b = biomeAt(x), g = ground(x);
    if (Math.abs(g - top[x]) > 1 && b !== 'sea' && b !== 'ice') continue;
    const wetHere = g > 0 && water[(g - 1) * W + x] === 1;
    const roll = r();
    if (b === 'sea' || b === 'beach' || b === 'ice' || wetHere) {
      if (g <= SEA && !wetHere) { if (b === 'beach' && roll < 0.16) put('palm', x, 0.8 + r() * 0.5); else if (b === 'beach' && roll < 0.3) put('shell', x); continue; }
      if (x > 81 && x < 98) continue;
      if (roll < 0.34) put('weed', x, 0.7 + r() * 0.9);
      else if (roll < 0.62 && x > 74) put('coral', x, 0.7 + r() * 0.8);
      else if (roll < 0.7) put('rock', x, 0.6 + r() * 0.7);
      continue;
    }
    if (x > 152 && x < 171) { if (roll < 0.35) put('flower', x); continue; }
    if (b === 'meadow') { if (roll < 0.1) put('tree', x, 0.8 + r() * 0.5); else if (roll < 0.4) put('flower', x); else if (roll < 0.48) put('bush', x, 0.8 + r() * 0.5); }
    else if (b === 'jungle') { if (x > 208 && x < 224) continue; if (roll < 0.2) put('jungletree', x, 0.9 + r() * 0.7); else if (roll < 0.5) put('fern', x, 0.8 + r() * 0.6); else if (roll < 0.58) put('mushroom', x, 0.7 + r() * 0.6); }
    else if (b === 'savanna') { if (x > 309 && x < 330) continue; if (roll < 0.07) put('acacia', x, 0.9 + r() * 0.5); else if (roll < 0.45) put('drygrass', x, 0.8 + r() * 0.5); else if (roll < 0.5) put('rock', x, 0.6 + r() * 0.5); }
    else if (b === 'mountain') { if (roll < 0.22 && g > 28) put('pine', x, 0.6 + r() * 0.5); else if (roll < 0.3) put('rock', x, 0.6 + r() * 0.6); }
  }
  for (const x of [243, 246, 248, 254, 257, 259]) decor.push({ k: x % 2 ? 'tree' : 'flower', x: x + 0.5, y: 22, s: 0.8, v: r() });
  put('sign', 168, 1, 1); put('sign', 208, 1, 2); put('sign', 309, 1, 3); put('sign', 323, 1, 4);

  // ---------- campfires ----------
  const camps = [[165, 'Home Meadow'], [131, 'Sunny Beach'], [226, 'Tangle Jungle'], [273, 'Golden Savanna'], [360, 'Mountain Peak']].map(([x, name]) => ({ x: ((x as number) + 0.5) * T, y: ground(x as number) * T, name: name as string }));
  camps.push({ x: 384.5 * T, y: 56 * T, name: 'Castle Gate' }, { x: 6.5 * T, y: 59 * T, name: 'Frosty Sea' });

  // ---------- wild animals to meet ----------
  const wild: Wild[] = [];
  const W1 = (id: string, ...xs: number[]) => { for (const x of xs) wild.push({ id, x: (x + 0.5) * T, y: ground(x) * T }); };
  const W2 = (id: string, ...p: [number, number][]) => { for (const [x, y] of p) wild.push({ id, x: (x + 0.5) * T, y: (y + 0.5) * T }); };
  W1('cat', 166); W1('dog', 150); W1('rabbit', 145, 178); W1('fox', 201); W1('horse', 142, 193); W1('mouse', 174); W1('skunk', 205); W1('porcupine', 228);
  W1('wolf', 335); W1('cheetah', 281); W1('lion', 287); W1('elephant', 268, 279); W1('rhino', 305); W1('giraffe', 274, 283); W1('kangaroo', 324); W1('bear', 259);
  W1('goat', 350, 368); W1('monkey', 225, 252); W1('chameleon', 249); W1('frog', 228, 183); W1('snake', 256); W1('spider', 262); W1('mole', 188 + 8); W1('penguin', 5, 23, 25); W1('duck', 194);
  W2('bee', [147, 50], [148, 48]); W2('eagle', [245, 17], [356, 14]); W2('owl', [204, 40]); W2('bat', [290, 84], [280, 84], [300, 100]); W2('hummingbird', [171, 50], [250, 46]);
  W2('fish', [106, 72], [109, 70], [103, 74], [99, 78], [189, top[189] - 3], [60, 68], [62, 70], [64, 67], [38, 69], [40, 71], [72, 80], [74, 82]); W2('puffer', [104, 78], [52, 74]); W2('turtle', [111, 68], [68, 72]); W2('octopus', [80, 86]); W2('dolphin', [90, 63], [94, 64]); W2('whale', [46, 72]);
  W2('swordfish', [76, 72]); W2('eel', [70, 106]); W2('squid', [64, 112]); W2('shark', [56, 82]); W2('orca', [32, 74]); W2('croc', [240, riverLip + 4], [295, riverLip + 4]);

  // ---------- snacks ----------
  const snacks: World['snacks'] = [];
  for (let x = 6; x < 384; x += 3 + Math.floor(r() * 4)) {
    const g = ground(x);
    const under = g > 0 && water[(g - 1) * W + x] === 1;
    if (under && x > 130) snacks.push({ x: (x + 0.5) * T, y: (g - 1.4) * T, k: 'shrimp' });
    else if (under) snacks.push({ x: (x + 0.5) * T, y: (Math.max(SEA + 3, g - 3 - Math.floor(r() * Math.max(1, Math.min(18, g - SEA - 4)))) + 0.5) * T, k: 'shrimp' });
    else snacks.push({ x: (x + 0.5) * T, y: (g - 0.6) * T, k: biomeAt(x) === 'jungle' ? 'banana' : biomeAt(x) === 'savanna' ? 'melon' : 'berry' });
  }
  for (let i = 0; i < 26; i++) { const x = 40 + Math.floor(r() * 330), y = 16 + Math.floor(r() * 24); if (at(x, y) === AIR) snacks.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, k: 'star' }); }
  for (const [x, y] of [[300, 85], [285, 84], [270, 85], [284, 101], [296, 101], [276, 94]]) snacks.push({ x: x * T, y: y * T, k: 'mushroom' });

  return { tiles, water, top, decor, gems, wild, snacks, camps, dark: [[262, 68, 330, 108], [226, 70, 258, 80], [54, 96, 80, 124]] };
}

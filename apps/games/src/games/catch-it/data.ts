// Catch it! numbers and names: pet types, moves, the 114 pets, and the 20 places (7 cities,
// 7 fields, 6 caves). All original names and designs.

export type Type = 'leaf' | 'flame' | 'splash' | 'zap' | 'stone' | 'frost' | 'gust' | 'shadow' | 'glow' | 'fuzz';
export type Plan = 'blob' | 'quad' | 'bird' | 'fish' | 'snake' | 'bug' | 'biped';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'starter' | 'legend';

export const TYPES: Record<Type, { name: string; color: string; icon: string }> = {
  leaf: { name: 'Leaf', color: '#4caf50', icon: '🍃' },
  flame: { name: 'Flame', color: '#f4511e', icon: '🔥' },
  splash: { name: 'Splash', color: '#1e88e5', icon: '💧' },
  zap: { name: 'Zap', color: '#f9c80e', icon: '⚡' },
  stone: { name: 'Stone', color: '#8d6e63', icon: '🪨' },
  frost: { name: 'Frost', color: '#4dd0e1', icon: '❄️' },
  gust: { name: 'Gust', color: '#90a4ae', icon: '🌪️' },
  shadow: { name: 'Shadow', color: '#6a4c93', icon: '🌙' },
  glow: { name: 'Glow', color: '#ffb300', icon: '✨' },
  fuzz: { name: 'Fuzz', color: '#bcaaa4', icon: '🐾' },
};

/** Attacker type → defender types it is strong against. */
const STRONG: Record<Type, Type[]> = {
  leaf: ['splash', 'stone'],
  flame: ['leaf', 'frost'],
  splash: ['flame', 'stone'],
  zap: ['splash', 'gust'],
  stone: ['flame', 'zap', 'frost'],
  frost: ['leaf', 'gust'],
  gust: ['leaf', 'fuzz'],
  shadow: ['glow', 'fuzz'],
  glow: ['shadow', 'frost'],
  fuzz: [],
};
export function typeMult(atk: Type, def: Type): number {
  if (STRONG[atk].includes(def)) return 2;
  if (STRONG[def].includes(atk) && atk !== 'shadow' && atk !== 'glow') return 0.5;
  return 1;
}

export interface Move {
  name: string;
  type: Type;
  power: number; // 0 = heal move
  acc: number;
  learn: number; // level it is learned at
}

const MOVE_NAMES: Record<Type, string[]> = {
  leaf: ['Leaf Flick', 'Vine Snap', 'Seed Storm', 'Thorn Crash'],
  flame: ['Ember Spit', 'Flame Lick', 'Fire Spin', 'Blaze Burst'],
  splash: ['Water Squirt', 'Bubble Pop', 'Wave Slam', 'Tidal Crash'],
  zap: ['Little Zap', 'Spark Dash', 'Thunder Jolt', 'Storm Bolt'],
  stone: ['Pebble Toss', 'Rock Roll', 'Boulder Bash', 'Quake Stomp'],
  frost: ['Chill Puff', 'Ice Shard', 'Frost Bite', 'Blizzard Blast'],
  gust: ['Breeze', 'Wing Slap', 'Air Slice', 'Tornado'],
  shadow: ['Sneak Poke', 'Shade Swipe', 'Night Claw', 'Nightmare'],
  glow: ['Twinkle', 'Shine Beam', 'Star Shower', 'Solar Flare'],
  fuzz: ['Tackle', 'Scratch', 'Body Slam', 'Mega Chomp'],
};
const TIER = [
  { power: 40, acc: 100, learn: 1 },
  { power: 60, acc: 100, learn: 10 },
  { power: 80, acc: 95, learn: 22 },
  { power: 100, acc: 85, learn: 36 },
];
export const MOVES: Move[] = [];
for (const t of Object.keys(MOVE_NAMES) as Type[]) {
  MOVE_NAMES[t].forEach((name, i) => {
    const tier = t === 'fuzz' ? { ...TIER[i], power: [35, 50, 75, 95][i], learn: [1, 1, 16, 30][i] } : TIER[i];
    MOVES.push({ name, type: t, ...tier });
  });
}
export const REST_UP: Move = { name: 'Rest Up', type: 'fuzz', power: 0, acc: 100, learn: 6 };
MOVES.push(REST_UP);
export const moveByName = (n: string) => MOVES.find((m) => m.name === n)!;

export interface Species {
  id: number;
  name: string;
  type: Type;
  type2: Type; // the type of its extra moves
  plan: Plan;
  rarity: Rarity;
  base: { hp: number; atk: number; def: number; spd: number };
  seed: number;
  /** Wild places (indexes into WILD) where it can show up. */
  homes: number[];
}

// name/plan letter: b blob, q four legs, w bird, f fish, s snake, i bug, p two legs
const LIST: Record<Type, string> = {
  leaf: 'Sprigling/q Mossnub/b Fernhop/p Thornpaw/q Acornix/b Petalop/w Bramblet/s Cloverkit/q Leafwing/w Gourdo/p Barkbeard/q',
  flame: 'Emberpup/q Cindermouse/q Blazetail/q Ashling/b Torchbug/i Magmole/p Flarefin/f Sootsprite/b Kindlekit/q Charrock/p Pyrrot/w',
  splash: 'Puddlefin/f Drizzlet/b Bubblop/b Ripplepaw/q Tidecrab/i Splashtoad/p Mistmink/s Wavewhisk/f Coralump/b Squidley/f Brookbeak/w',
  zap: 'Sparkit/q Voltmole/p Buzzbit/i Zappup/q Staticat/q Joltle/b Fizzwing/w Ampeel/s Boltorb/b Thunderhoof/q',
  stone: 'Pebblet/b Rockram/q Gravelgrub/i Bouldox/q Cragling/p Slatesnout/q Quartzle/b Ironhide/p Rubblebun/q Cobblecat/q Gemhorn/q',
  frost: 'Frostnip/b Sleetpaw/q Icicub/p Snowmop/b Glacimoth/i Chillchin/w Brrbat/w Hailhorn/q Frostfang/q Polarpuff/p Crystice/s',
  gust: 'Breezlet/w Featherfly/i Whirlwisp/b Cloudpuff/b Skyskip/w Gustail/q Zephlet/w Soarfox/q Kitefin/f Tornadoodle/s Windmew/q',
  shadow: 'Gloomlet/b Duskit/q Shadeling/p Nightnib/w Spookle/b Batbit/w Umbracat/q Hushowl/w Creepcrawl/i Phantail/s Dreadnib/p',
  glow: 'Shimmerpup/q Gleamgill/f Lumibug/i Starnut/b Sunnet/w Prismpaw/q Twinklet/b Halopip/p Radiantoad/p Beamoth/i',
  fuzz: 'Fluffnub/b Bumblebun/q Patchpaw/q Wigglewort/s Chompy/b Dozedog/q Hopscot/p Mumbleboar/q Tufty/w Pouchpig/q',
};
const LEGENDS: [string, Type, Plan][] = [
  ['Solarion', 'glow', 'quad'],
  ['Abyssorn', 'shadow', 'snake'],
  ['Tempestra', 'gust', 'bird'],
  ['Glaciark', 'frost', 'quad'],
  ['Volcanyx', 'flame', 'biped'],
  ['Leviaquin', 'splash', 'fish'],
  ['Terragon', 'stone', 'quad'],
];
const PLANS: Record<string, Plan> = { b: 'blob', q: 'quad', w: 'bird', f: 'fish', s: 'snake', i: 'bug', p: 'biped' };
const SECOND: Record<Plan, Type> = { blob: 'fuzz', quad: 'fuzz', bird: 'gust', fish: 'splash', snake: 'shadow', bug: 'leaf', biped: 'stone' };
const TOTAL: Record<Rarity, number> = { common: 300, uncommon: 350, rare: 410, starter: 390, legend: 560 };
export const CATCH_RATE: Record<Rarity, number> = { common: 0.6, uncommon: 0.42, rare: 0.24, starter: 0.2, legend: 0.06 };
export const RARITY_NAME: Record<Rarity, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', starter: 'Rare', legend: 'Legendary' };

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SPECIES: Species[] = [];
function addSpecies(name: string, type: Type, plan: Plan, rarity: Rarity) {
  const seed = hash(name);
  const r = rng(seed);
  const w = [0.9 + r() * 0.6, 0.8 + r() * 0.6, 0.8 + r() * 0.6, 0.8 + r() * 0.6];
  const sum = w.reduce((a, b) => a + b, 0);
  const tot = TOTAL[rarity];
  const [hp, atk, def, spd] = w.map((x) => Math.round((x / sum) * tot));
  let type2 = SECOND[plan];
  if (type2 === type) type2 = 'fuzz';
  if (type === 'fuzz' && type2 === 'fuzz') type2 = (['gust', 'stone', 'leaf'] as Type[])[seed % 3];
  SPECIES.push({ id: SPECIES.length, name, type, type2, plan, rarity, base: { hp, atk, def, spd }, seed, homes: [] });
}
for (const t of Object.keys(LIST) as Type[]) {
  LIST[t].split(' ').forEach((entry, i) => {
    const [name, p] = entry.split('/');
    const isStarter = i === 0 && (t === 'leaf' || t === 'flame' || t === 'splash');
    const rarity: Rarity = isStarter ? 'starter' : i <= 5 ? 'common' : i <= 8 ? 'uncommon' : 'rare';
    addSpecies(name, t, PLANS[p], rarity);
  });
}
for (const [n, t, p] of LEGENDS) addSpecies(n, t, p, 'legend');
export const STARTERS = [0, 11, 22];

/** The moves a pet knows at a level: up to 4, best first. */
export function movesFor(sp: Species, level: number): Move[] {
  const own = MOVES.filter((m) => m.type === sp.type && m.power > 0 && m.learn <= level);
  const extra = MOVES.filter((m) => m.type === sp.type2 && m.power > 0 && (m.learn === 1 ? 1 : m.learn + 4) <= level);
  const fuzz = MOVES.filter((m) => m.type === 'fuzz' && m.power > 0 && m.learn <= level);
  const out: Move[] = [];
  const add = (m?: Move) => { if (m && !out.includes(m) && out.length < 4) out.push(m); };
  own.slice(-2).reverse().forEach(add);
  add(extra[extra.length - 1]);
  if (level >= REST_UP.learn && sp.seed % 3 === 0) add(REST_UP);
  [...fuzz].reverse().forEach(add);
  [...own].reverse().forEach(add);
  [...extra].reverse().forEach(add);
  add(REST_UP);
  return out;
}

export function statsFor(sp: Species, level: number) {
  const b = sp.base;
  return {
    hp: Math.floor((b.hp * level) / 40) + level + 12,
    atk: Math.floor((b.atk * level) / 50) + 5,
    def: Math.floor((b.def * level) / 50) + 5,
    spd: Math.floor((b.spd * level) / 50) + 5,
  };
}

/** XP needed to go from `level` to the next one. Slow on purpose (Tim's page: pets level up SLOWLY). */
export const xpToNext = (level: number) => 6 * level * level + 24;
export const MAX_LEVEL = 100;
export const MAX_SAME = 100; // up to 100 of the same pet

// ---------- places ----------
export type AreaKind = 'city' | 'field' | 'cave';
export interface AreaDef {
  kind: AreaKind;
  name: string;
  index: number; // within its kind
  wild: number; // index into WILD, or -1
  lv: [number, number];
  palette: { ground: string; ground2: string; accent: string; tree: string; tree2: string; roof: string[] };
}
const CITY_NAMES = ['Maplebrook', 'Pebbleton', 'Rivermouth', 'Sparkridge', 'Frostvale', 'Duskhollow', 'Sunspire'];
const FIELD_NAMES = ['Breezy Meadow', 'Mossy Trail', 'Splashwater Fields', 'Thunder Plains', 'Snowcap Path', 'Twilight Grove', 'Starfall Meadow'];
const CAVE_NAMES = ['Rumble Cave', 'Echo Grotto', 'Drip Cavern', 'Crystal Tunnel', 'Icicle Hollow', 'Shadow Mine'];
const FIELD_PAL = [
  { ground: '#7ccb5b', ground2: '#6dbb4f', accent: '#f6e27a', tree: '#2f8a3e', tree2: '#3fa34c' },
  { ground: '#69b54f', ground2: '#5aa443', accent: '#b6e07a', tree: '#246b33', tree2: '#2f8a3e' },
  { ground: '#86d06a', ground2: '#78c25c', accent: '#9fe0ff', tree: '#2b7f4a', tree2: '#38995a' },
  { ground: '#c9c26a', ground2: '#b9b25c', accent: '#fff17a', tree: '#6b7d2a', tree2: '#869a36' },
  { ground: '#e9f2f7', ground2: '#d8e6ee', accent: '#bfe8ff', tree: '#2d6b5a', tree2: '#3e8a74' },
  { ground: '#6c6aa8', ground2: '#5f5d99', accent: '#d9a6ff', tree: '#3a2f6b', tree2: '#4d3f8a' },
  { ground: '#9be0a8', ground2: '#8cd39a', accent: '#fff6b0', tree: '#3a8f7a', tree2: '#4fb098' },
];
const CAVE_PAL = [
  { ground: '#8a7560', ground2: '#7d6a56', accent: '#d9b38c', tree: '#4a3a2c', tree2: '#5c4a38' },
  { ground: '#7a7480', ground2: '#6d6773', accent: '#b8b0c8', tree: '#3a3640', tree2: '#4a4552' },
  { ground: '#5f7d86', ground2: '#557079', accent: '#9fd6e0', tree: '#2c3d44', tree2: '#3a4f57' },
  { ground: '#6f6490', ground2: '#635985', accent: '#f0a6ff', tree: '#352d4f', tree2: '#463c66' },
  { ground: '#a9c6d6', ground2: '#9ab8c9', accent: '#e8fbff', tree: '#4d6b7d', tree2: '#5f8094' },
  { ground: '#4d4553', ground2: '#433c49', accent: '#9a7ad6', tree: '#221d27', tree2: '#2f2836' },
];
const CITY_PAL = [
  { ground: '#86cf63', ground2: '#79c257', accent: '#ffd36a', tree: '#2f8a3e', tree2: '#3fa34c', roof: ['#e0533d', '#4a7bd1', '#e89a2c', '#7d4fb0'] },
  { ground: '#a4c27a', ground2: '#97b56e', accent: '#d0c0a0', tree: '#4b7a3a', tree2: '#5c9148', roof: ['#8d6e63', '#607d8b', '#a1887f', '#795548'] },
  { ground: '#8fd6a0', ground2: '#82c993', accent: '#9fe0ff', tree: '#2b7f4a', tree2: '#38995a', roof: ['#1e88e5', '#26a69a', '#5c6bc0', '#00838f'] },
  { ground: '#d2c878', ground2: '#c5bb6c', accent: '#fff17a', tree: '#6b7d2a', tree2: '#869a36', roof: ['#f9a825', '#ef6c00', '#fdd835', '#c62828'] },
  { ground: '#eef5f9', ground2: '#dfeaf1', accent: '#bfe8ff', tree: '#2d6b5a', tree2: '#3e8a74', roof: ['#4fc3f7', '#90a4ae', '#7986cb', '#4dd0e1'] },
  { ground: '#7a77b5', ground2: '#6d6aa8', accent: '#d9a6ff', tree: '#3a2f6b', tree2: '#4d3f8a', roof: ['#6a1b9a', '#283593', '#4527a0', '#ad1457'] },
  { ground: '#f2e3a6', ground2: '#e6d697', accent: '#fff6b0', tree: '#c49a2c', tree2: '#d8b13c', roof: ['#ffb300', '#ff7043', '#ffd54f', '#f06292'] },
];

export const AREAS: AreaDef[] = [];
/** AREAS index of each wild place. */
export const WILD: number[] = [];
for (let c = 0; c < 7; c++) {
  AREAS.push({ kind: 'city', name: CITY_NAMES[c], index: c, wild: -1, lv: [3 + 6 * c, 4 + 6 * c], palette: CITY_PAL[c] });
  const fw = WILD.length;
  const flv: [number, number] = c === 6 ? [38, 44] : [2 + 6 * c, 4 + 6 * c];
  WILD.push(AREAS.length);
  AREAS.push({ kind: 'field', name: FIELD_NAMES[c], index: c, wild: fw, lv: flv, palette: { ...FIELD_PAL[c], roof: [] } });
  if (c < 6) {
    const cw = WILD.length;
    WILD.push(AREAS.length);
    AREAS.push({ kind: 'cave', name: CAVE_NAMES[c], index: c, wild: cw, lv: [5 + 6 * c, 7 + 6 * c], palette: { ...CAVE_PAL[c], roof: [] } });
  }
}

// Which pets live where. Fields like leaf, gust, fuzz, splash, flame, glow; caves like stone, shadow, frost, zap.
const FIELD_TYPES: Type[][] = [
  ['leaf', 'fuzz', 'gust'],
  ['leaf', 'fuzz', 'flame'],
  ['splash', 'leaf', 'gust'],
  ['zap', 'flame', 'fuzz'],
  ['frost', 'gust', 'splash'],
  ['shadow', 'glow', 'gust'],
  ['glow', 'leaf', 'splash', 'flame', 'frost', 'zap'],
];
const CAVE_TYPES: Type[][] = [
  ['stone', 'fuzz'],
  ['stone', 'shadow', 'splash'],
  ['splash', 'stone', 'frost'],
  ['zap', 'glow', 'stone'],
  ['frost', 'stone', 'shadow'],
  ['shadow', 'zap', 'flame'],
];
const wildTypes = (w: number) => {
  const a = AREAS[WILD[w]];
  return a.kind === 'field' ? FIELD_TYPES[a.index] : CAVE_TYPES[a.index];
};
{
  const order: Rarity[] = ['common', 'uncommon', 'rare'];
  for (const rarity of order) {
    for (const sp of SPECIES.filter((s) => s.rarity === rarity)) {
      // earlier places get the commons, later ones the rares
      const lo = rarity === 'common' ? 0 : rarity === 'uncommon' ? 3 : 6;
      const fits: number[] = [];
      for (let w = lo; w < WILD.length; w++) if (wildTypes(w).includes(sp.type)) fits.push(w);
      if (!fits.length) for (let w = lo; w < WILD.length; w++) fits.push(w);
      // spread out: pick the fitting place with the fewest pets so far
      fits.sort((a, b) => SPECIES.filter((s) => s.homes.includes(a)).length - SPECIES.filter((s) => s.homes.includes(b)).length || a - b);
      sp.homes.push(fits[0]);
      if (fits[1] !== undefined && sp.seed % 2 === 0) sp.homes.push(fits[1]);
    }
  }
  const last = WILD.length - 1;
  for (const sp of SPECIES) if (sp.rarity === 'starter' || sp.rarity === 'legend') sp.homes.push(last);
}
const WEIGHT: Record<Rarity, number> = { common: 10, uncommon: 5, rare: 2, starter: 1.2, legend: 0.5 };
export function wildTable(w: number) {
  return SPECIES.filter((s) => s.homes.includes(w)).map((s) => ({ sp: s.id, weight: WEIGHT[s.rarity] }));
}

export const SHOP = [
  { id: 'balls', name: 'Catch Ball', icon: '🔴', price: 20, info: 'Throw it at a wild pet to catch it.' },
  { id: 'mega', name: 'Mega Ball', icon: '🔵', price: 60, info: 'Much better at catching.' },
  { id: 'potions', name: 'Potion', icon: '🧃', price: 30, info: 'Heals a pet 30 HP.' },
  { id: 'supers', name: 'Super Potion', icon: '🧪', price: 90, info: 'Heals a pet all the way.' },
] as const;

export const VILLAGER_NAMES = [
  'Benny', 'Lola', 'Otis', 'Priya', 'Gus', 'Mabel', 'Ziggy', 'Rosa', 'Felix', 'Nina', 'Hank', 'Ivy', 'Dex', 'Poppy', 'Arlo', 'June',
  'Milo', 'Tess', 'Rudy', 'Wren', 'Cal', 'Hazel', 'Bo', 'Kiki', 'Moe', 'Pearl', 'Sid', 'Uma', 'Vic', 'Dot', 'Ned', 'Fay', 'Toby', 'Gwen',
  'Abe', 'Lulu', 'Rex', 'Opal', 'Kip', 'Sunny',
];
export const VILLAGER_HELLO = [
  'Hey! You look like you have pets. Battle me!',
  'My pets have been training all day. Let’s go!',
  'Nobody in town can beat my team!',
  'Want to see something cool? Battle!',
  'I caught my best pet in a cave. Watch this!',
  'Ready, set, battle!',
  'I bet my pets are faster than yours!',
  'My grandma says my pets are the best in town.',
];
export const VILLAGER_BEATEN = [
  'Wow, your pets are strong!',
  'I need to train more…',
  'Good battle! Try the cave, there are cool pets there.',
  'You should take on the Captain!',
  'Every pet levels up slowly. Keep battling!',
  'Tip: wild pets are easier to catch when they are tired.',
];

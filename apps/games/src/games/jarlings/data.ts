// Jarlings: all the creatures, moves, items and the type chart. Every name and design here is made up for this game.

export type Elem = 'leaf' | 'ember' | 'splash' | 'zap' | 'stone' | 'gust';

export const ELEMS: Record<Elem, { name: string; color: string; icon: string }> = {
  leaf: { name: 'Leaf', color: '#4caf50', icon: '🍃' },
  ember: { name: 'Ember', color: '#ff7a2a', icon: '🔥' },
  splash: { name: 'Splash', color: '#3d9bff', icon: '💧' },
  zap: { name: 'Zap', color: '#f5c518', icon: '⚡' },
  stone: { name: 'Stone', color: '#a1866f', icon: '🪨' },
  gust: { name: 'Gust', color: '#8fd3e8', icon: '🌪️' },
};

/** STRONG[a] lists the elements that `a` hits for double damage. */
const STRONG: Record<Elem, Elem[]> = {
  leaf: ['splash', 'stone'],
  ember: ['leaf', 'gust'],
  splash: ['ember', 'stone'],
  zap: ['splash', 'gust'],
  stone: ['ember', 'zap'],
  gust: ['leaf', 'zap'],
};

export function typeMult(move: Elem, target: Elem): number {
  if (STRONG[move].includes(target)) return 2;
  if (STRONG[target].includes(move)) return 0.5;
  if (move === target) return 0.5;
  return 1;
}

export interface Move {
  name: string;
  elem: Elem;
  power: number;
  acc: number; // 0-100
  /** Heals the user by this share of the damage done. */
  drain?: number;
  /** Always goes first. */
  quick?: boolean;
  /** Raises the user's attack (+1 step). */
  boost?: boolean;
}

export const MOVES: Record<string, Move> = {
  // plain-ish starters: every creature knows one of these
  bonk: { name: 'Bonk', elem: 'stone', power: 35, acc: 100 },
  nibble: { name: 'Nibble', elem: 'leaf', power: 35, acc: 100 },
  flap: { name: 'Flap', elem: 'gust', power: 35, acc: 100 },
  // leaf
  vineWhip: { name: 'Vine Swish', elem: 'leaf', power: 50, acc: 100 },
  sapSip: { name: 'Sap Sip', elem: 'leaf', power: 45, acc: 100, drain: 0.5 },
  thornVolley: { name: 'Thorn Volley', elem: 'leaf', power: 75, acc: 95 },
  bloomBurst: { name: 'Bloom Burst', elem: 'leaf', power: 100, acc: 85 },
  // ember
  spark: { name: 'Cinder Flick', elem: 'ember', power: 50, acc: 100 },
  hotHeadbutt: { name: 'Hot Headbutt', elem: 'ember', power: 75, acc: 95 },
  lavaSplash: { name: 'Lava Splash', elem: 'ember', power: 100, acc: 85 },
  warmUp: { name: 'Warm Up', elem: 'ember', power: 0, acc: 100, boost: true },
  // splash
  bubble: { name: 'Bubble Pop', elem: 'splash', power: 50, acc: 100 },
  dripDart: { name: 'Drip Dart', elem: 'splash', power: 40, acc: 100, quick: true },
  waveSlam: { name: 'Wave Slam', elem: 'splash', power: 75, acc: 95 },
  geyser: { name: 'Geyser', elem: 'splash', power: 100, acc: 85 },
  // zap
  jolt: { name: 'Jolt', elem: 'zap', power: 50, acc: 100 },
  zipZap: { name: 'Zip Zap', elem: 'zap', power: 40, acc: 100, quick: true },
  boltBounce: { name: 'Bolt Bounce', elem: 'zap', power: 75, acc: 95 },
  thunderClap: { name: 'Thunder Clap', elem: 'zap', power: 100, acc: 85 },
  // stone
  pebbleToss: { name: 'Pebble Toss', elem: 'stone', power: 50, acc: 100 },
  rockRoll: { name: 'Rock Roll', elem: 'stone', power: 75, acc: 95 },
  hardenUp: { name: 'Harden Up', elem: 'stone', power: 0, acc: 100, boost: true },
  quakeStomp: { name: 'Quake Stomp', elem: 'stone', power: 100, acc: 85 },
  // gust
  breeze: { name: 'Breeze', elem: 'gust', power: 50, acc: 100 },
  swoop: { name: 'Swoop', elem: 'gust', power: 40, acc: 100, quick: true },
  cyclone: { name: 'Cyclone', elem: 'gust', power: 75, acc: 95 },
  skyCrash: { name: 'Sky Crash', elem: 'gust', power: 100, acc: 85 },
};

export type Body = 'blob' | 'round' | 'tall' | 'long' | 'bird' | 'bug';
export type Top = 'none' | 'pointy' | 'round' | 'horns' | 'antenna' | 'leaf' | 'flame' | 'crystal' | 'mushroom' | 'fin';
export type Tail = 'none' | 'flame' | 'leaf' | 'fin' | 'bolt' | 'stub' | 'curl';

export interface Look {
  body: Body;
  color: string;
  belly: string;
  top: Top;
  tail: Tail;
  wings?: boolean;
  spots?: string;
  /** Size in the battle picture, 0.7 to 1.25. */
  size?: number;
  /** Sleepy, angry or happy eyes. */
  eyes?: 'happy' | 'angry' | 'sleepy' | 'big';
}

export interface Species {
  id: string;
  name: string;
  elem: Elem;
  /** Base stats. */
  hp: number;
  atk: number;
  def: number;
  spd: number;
  /** How many XP it gives when beaten. */
  xp: number;
  /** How easy it is to jar, 1-255. */
  catchRate: number;
  learn: [number, string][];
  evolve?: { at: number; to: string };
  look: Look;
  blurb: string;
}

const S = (s: Species) => s;

export const SPECIES: Species[] = [
  // ---- starters ----
  S({ id: 'mossling', name: 'Mossling', elem: 'leaf', hp: 48, atk: 50, def: 52, spd: 45, xp: 64, catchRate: 45,
    learn: [[1, 'nibble'], [3, 'vineWhip'], [8, 'sapSip'], [13, 'hardenUp'], [17, 'thornVolley'], [26, 'bloomBurst']],
    evolve: { at: 16, to: 'mossmane' },
    look: { body: 'round', color: '#5fbf5a', belly: '#d8f2b8', top: 'leaf', tail: 'leaf', eyes: 'happy', size: 0.85 },
    blurb: 'A sleepy little ball of moss. It naps in sunbeams and grows a leaf when happy.' }),
  S({ id: 'mossmane', name: 'Mossmane', elem: 'leaf', hp: 78, atk: 82, def: 80, spd: 68, xp: 150, catchRate: 30,
    learn: [[1, 'nibble'], [1, 'vineWhip'], [1, 'sapSip'], [17, 'thornVolley'], [26, 'bloomBurst']],
    look: { body: 'tall', color: '#3e9e46', belly: '#c6eaa0', top: 'leaf', tail: 'leaf', spots: '#ffd84a', eyes: 'angry', size: 1.15 },
    blurb: 'Its leafy mane hides little yellow flowers. It guards forests at night.' }),
  S({ id: 'cindrop', name: 'Cindrop', elem: 'ember', hp: 42, atk: 56, def: 44, spd: 58, xp: 64, catchRate: 45,
    learn: [[1, 'bonk'], [3, 'spark'], [8, 'warmUp'], [12, 'hotHeadbutt'], [24, 'lavaSplash']],
    evolve: { at: 16, to: 'blazehorn' },
    look: { body: 'blob', color: '#ff8a3d', belly: '#ffe0a0', top: 'flame', tail: 'flame', eyes: 'big', size: 0.85 },
    blurb: 'A drop of warm cinder that bounces around. Its flame flickers when it giggles.' }),
  S({ id: 'blazehorn', name: 'Blazehorn', elem: 'ember', hp: 70, atk: 90, def: 66, spd: 84, xp: 150, catchRate: 30,
    learn: [[1, 'bonk'], [1, 'spark'], [1, 'warmUp'], [12, 'hotHeadbutt'], [24, 'lavaSplash']],
    look: { body: 'tall', color: '#e85a1f', belly: '#ffd27a', top: 'horns', tail: 'flame', eyes: 'angry', size: 1.15 },
    blurb: 'Its two horns glow red hot. It charges so fast it leaves a trail of sparks.' }),
  S({ id: 'puddlepup', name: 'Puddlepup', elem: 'splash', hp: 50, atk: 48, def: 54, spd: 46, xp: 64, catchRate: 45,
    learn: [[1, 'bonk'], [3, 'bubble'], [7, 'dripDart'], [13, 'waveSlam'], [25, 'geyser']],
    evolve: { at: 16, to: 'tidehound' },
    look: { body: 'round', color: '#4aa8ff', belly: '#d4ecff', top: 'round', tail: 'fin', eyes: 'happy', size: 0.85 },
    blurb: 'A playful pup made of cool water. It loves jumping in puddles (it IS a puddle).' }),
  S({ id: 'tidehound', name: 'Tidehound', elem: 'splash', hp: 82, atk: 78, def: 84, spd: 70, xp: 150, catchRate: 30,
    learn: [[1, 'bonk'], [1, 'bubble'], [1, 'dripDart'], [13, 'waveSlam'], [25, 'geyser']],
    look: { body: 'long', color: '#2f7fe0', belly: '#bfe2ff', top: 'fin', tail: 'fin', spots: '#ffffff', eyes: 'angry', size: 1.15 },
    blurb: 'It surfs on its own waves. Sailors say a Tidehound howl means good weather.' }),

  // ---- meadow ----
  S({ id: 'buzzlet', name: 'Buzzlet', elem: 'zap', hp: 38, atk: 44, def: 36, spd: 66, xp: 50, catchRate: 190,
    learn: [[1, 'flap'], [4, 'zipZap'], [9, 'jolt'], [14, 'boltBounce'], [24, 'thunderClap']],
    evolve: { at: 14, to: 'voltwing' },
    look: { body: 'bug', color: '#ffd23a', belly: '#3a3a3a', top: 'antenna', tail: 'stub', wings: true, eyes: 'big', size: 0.7 },
    blurb: 'A fuzzy bee that hums with static. Pet it and your hair stands up!' }),
  S({ id: 'voltwing', name: 'Voltwing', elem: 'zap', hp: 60, atk: 76, def: 56, spd: 96, xp: 140, catchRate: 75,
    learn: [[1, 'flap'], [1, 'zipZap'], [1, 'jolt'], [14, 'boltBounce'], [24, 'thunderClap']],
    look: { body: 'bug', color: '#ffbf1a', belly: '#2a2a40', top: 'antenna', tail: 'bolt', wings: true, eyes: 'angry', size: 1 },
    blurb: 'Its wings crackle like a storm. It can zip across a meadow in one blink.' }),
  S({ id: 'pebblit', name: 'Pebblit', elem: 'stone', hp: 44, atk: 52, def: 70, spd: 26, xp: 55, catchRate: 190,
    learn: [[1, 'bonk'], [5, 'pebbleToss'], [10, 'hardenUp'], [15, 'rockRoll'], [27, 'quakeStomp']],
    evolve: { at: 18, to: 'bouldron' },
    look: { body: 'blob', color: '#9a8a7a', belly: '#c9bba8', top: 'none', tail: 'none', spots: '#7a6a5a', eyes: 'sleepy', size: 0.75 },
    blurb: 'It looks just like a rock. People sit on it by mistake, and it does not mind.' }),
  S({ id: 'bouldron', name: 'Bouldron', elem: 'stone', hp: 80, atk: 88, def: 110, spd: 34, xp: 150, catchRate: 60,
    learn: [[1, 'bonk'], [1, 'pebbleToss'], [1, 'hardenUp'], [15, 'rockRoll'], [27, 'quakeStomp']],
    look: { body: 'round', color: '#857565', belly: '#b8a890', top: 'crystal', tail: 'stub', spots: '#665646', eyes: 'angry', size: 1.25 },
    blurb: 'A big walking boulder. Its stomps can be felt three hills away.' }),
  S({ id: 'fluffeather', name: 'Fluffeather', elem: 'gust', hp: 40, atk: 42, def: 40, spd: 60, xp: 50, catchRate: 190,
    learn: [[1, 'flap'], [4, 'swoop'], [9, 'breeze'], [15, 'cyclone'], [26, 'skyCrash']],
    evolve: { at: 15, to: 'galeon' },
    look: { body: 'bird', color: '#f4f0ff', belly: '#ffd6e8', top: 'round', tail: 'curl', wings: true, eyes: 'happy', size: 0.75 },
    blurb: 'A puffball bird that floats on soft breezes. It is mostly fluff.' }),
  S({ id: 'galeon', name: 'Galeon', elem: 'gust', hp: 68, atk: 74, def: 62, spd: 92, xp: 145, catchRate: 75,
    learn: [[1, 'flap'], [1, 'swoop'], [1, 'breeze'], [15, 'cyclone'], [26, 'skyCrash']],
    look: { body: 'bird', color: '#9ad7ff', belly: '#ffffff', top: 'pointy', tail: 'curl', wings: true, eyes: 'angry', size: 1.1 },
    blurb: 'A proud sky bird. When it flaps hard, leaves swirl for a whole minute.' }),

  // ---- forest ----
  S({ id: 'thornet', name: 'Thornet', elem: 'leaf', hp: 50, atk: 64, def: 50, spd: 58, xp: 80, catchRate: 140,
    learn: [[1, 'nibble'], [6, 'vineWhip'], [10, 'swoop'], [14, 'thornVolley'], [28, 'bloomBurst']],
    look: { body: 'bug', color: '#7ccf4a', belly: '#2f5a24', top: 'pointy', tail: 'leaf', wings: true, eyes: 'angry', size: 0.85 },
    blurb: 'A buzzing beetle with a spiky leaf shell. Do not poke it.' }),
  S({ id: 'glimmoth', name: 'Glimmoth', elem: 'zap', hp: 54, atk: 60, def: 50, spd: 70, xp: 85, catchRate: 120,
    learn: [[1, 'flap'], [6, 'jolt'], [11, 'breeze'], [16, 'boltBounce'], [28, 'thunderClap']],
    look: { body: 'bug', color: '#b38cff', belly: '#fff59a', top: 'antenna', tail: 'none', wings: true, spots: '#fff59a', eyes: 'big', size: 0.9 },
    blurb: 'Its wings glow like night lights. Kids follow them home in the dark.' }),
  S({ id: 'shroomp', name: 'Shroomp', elem: 'leaf', hp: 64, atk: 50, def: 66, spd: 34, xp: 80, catchRate: 140,
    learn: [[1, 'bonk'], [6, 'sapSip'], [11, 'hardenUp'], [15, 'thornVolley'], [28, 'bloomBurst']],
    look: { body: 'blob', color: '#f6e7cf', belly: '#fff6e4', top: 'mushroom', tail: 'none', spots: '#ffffff', eyes: 'sleepy', size: 0.85 },
    blurb: 'A grumpy mushroom that hops. Its cap puffs out sleepy dust.' }),
  S({ id: 'creekit', name: 'Creekit', elem: 'splash', hp: 52, atk: 58, def: 52, spd: 60, xp: 80, catchRate: 140,
    learn: [[1, 'bonk'], [6, 'bubble'], [10, 'dripDart'], [15, 'waveSlam'], [28, 'geyser']],
    look: { body: 'long', color: '#5fd0c0', belly: '#e0fff8', top: 'fin', tail: 'fin', eyes: 'happy', size: 0.9 },
    blurb: 'A slippery river newt. It races leaves down the creek and always wins.' }),

  // ---- cave ----
  S({ id: 'squeakbat', name: 'Squeakbat', elem: 'gust', hp: 56, atk: 66, def: 54, spd: 82, xp: 95, catchRate: 120,
    learn: [[1, 'flap'], [8, 'swoop'], [12, 'nibble'], [16, 'cyclone'], [28, 'skyCrash']],
    look: { body: 'bird', color: '#6a5a8a', belly: '#c8b8e8', top: 'pointy', tail: 'none', wings: true, eyes: 'big', size: 0.85 },
    blurb: 'It squeaks to see in the dark. Its squeak is so cute it echoes forever.' }),
  S({ id: 'crystalisk', name: 'Crystalisk', elem: 'stone', hp: 62, atk: 72, def: 88, spd: 50, xp: 110, catchRate: 90,
    learn: [[1, 'bonk'], [8, 'pebbleToss'], [12, 'hardenUp'], [16, 'rockRoll'], [26, 'quakeStomp']],
    look: { body: 'long', color: '#7fd8e8', belly: '#e0f8ff', top: 'crystal', tail: 'stub', spots: '#ffffff', eyes: 'angry', size: 1 },
    blurb: 'A lizard with shiny crystals on its back. It sparkles in lantern light.' }),
  S({ id: 'drippod', name: 'Drippod', elem: 'splash', hp: 70, atk: 58, def: 72, spd: 40, xp: 100, catchRate: 110,
    learn: [[1, 'bonk'], [8, 'bubble'], [12, 'sapSip'], [16, 'waveSlam'], [26, 'geyser']],
    look: { body: 'blob', color: '#3d6ad6', belly: '#a8c4ff', top: 'antenna', tail: 'none', spots: '#a8c4ff', eyes: 'sleepy', size: 0.9 },
    blurb: 'It hangs from cave ceilings and drips on people. Plip. Plip. Plip.' }),
  S({ id: 'sparkmole', name: 'Sparkmole', elem: 'zap', hp: 60, atk: 74, def: 60, spd: 62, xp: 105, catchRate: 100,
    learn: [[1, 'bonk'], [8, 'jolt'], [12, 'pebbleToss'], [16, 'boltBounce'], [26, 'thunderClap']],
    look: { body: 'round', color: '#5a4a3a', belly: '#ffe46a', top: 'round', tail: 'bolt', eyes: 'sleepy', size: 0.9 },
    blurb: 'It digs tunnels with glowing claws and lights them up as it goes.' }),

  // ---- volcano ----
  S({ id: 'ashmouse', name: 'Ashmouse', elem: 'ember', hp: 58, atk: 76, def: 56, spd: 86, xp: 120, catchRate: 100,
    learn: [[1, 'nibble'], [8, 'spark'], [14, 'zipZap'], [18, 'hotHeadbutt'], [26, 'lavaSplash']],
    look: { body: 'round', color: '#5a5258', belly: '#ff9a5a', top: 'round', tail: 'flame', eyes: 'big', size: 0.85 },
    blurb: 'A sooty mouse with a burning tail. It toasts snacks on its tail.' }),
  S({ id: 'lavagulp', name: 'Lavagulp', elem: 'ember', hp: 84, atk: 90, def: 82, spd: 44, xp: 150, catchRate: 70,
    learn: [[1, 'bonk'], [10, 'spark'], [14, 'warmUp'], [18, 'hotHeadbutt'], [24, 'lavaSplash']],
    look: { body: 'blob', color: '#3a2a2a', belly: '#ff5a1a', top: 'horns', tail: 'flame', spots: '#ff9a3a', eyes: 'angry', size: 1.15 },
    blurb: 'It swims in hot lava like it is bath water. It burps smoke rings.' }),
  S({ id: 'stormpuff', name: 'Stormpuff', elem: 'gust', hp: 66, atk: 80, def: 64, spd: 88, xp: 135, catchRate: 80,
    learn: [[1, 'flap'], [10, 'breeze'], [14, 'jolt'], [18, 'cyclone'], [26, 'skyCrash']],
    look: { body: 'blob', color: '#7a8296', belly: '#c8d0e0', top: 'none', tail: 'bolt', wings: true, eyes: 'angry', size: 1 },
    blurb: 'A grumpy little rain cloud. When it is mad, tiny lightning flashes inside.' }),
  S({ id: 'aurorix', name: 'Aurorix', elem: 'zap', hp: 90, atk: 100, def: 90, spd: 100, xp: 250, catchRate: 8,
    learn: [[1, 'jolt'], [1, 'swoop'], [20, 'boltBounce'], [24, 'cyclone'], [28, 'thunderClap']],
    look: { body: 'tall', color: '#b8f0ff', belly: '#ffffff', top: 'crystal', tail: 'bolt', wings: true, spots: '#ff8ae8', eyes: 'big', size: 1.25 },
    blurb: 'A super rare Jarling made of northern lights. Hardly anyone has ever jarred one.' }),
];

export const SPECIES_BY_ID: Record<string, Species> = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export interface Item {
  name: string;
  price: number;
  icon: string;
  info: string;
  kind: 'jar' | 'heal' | 'revive';
  /** Jar strength, or HP healed (999 = all). */
  amount: number;
}

export const ITEMS: Record<string, Item> = {
  jar: { name: 'Glow Jar', price: 20, icon: '🫙', info: 'Jars a wild Jarling. Works best when it is low on HP.', kind: 'jar', amount: 1 },
  superJar: { name: 'Super Jar', price: 60, icon: '🏺', info: 'A stronger jar. Twice as likely to work.', kind: 'jar', amount: 2 },
  berry: { name: 'Berry', price: 15, icon: '🫐', info: 'Heals 30 HP.', kind: 'heal', amount: 30 },
  bigBerry: { name: 'Big Berry', price: 50, icon: '🍓', info: 'Heals all HP.', kind: 'heal', amount: 999 },
  reviveSeed: { name: 'Wake-Up Seed', price: 80, icon: '🌰', info: 'Wakes up a fainted Jarling with half its HP.', kind: 'revive', amount: 0.5 },
};

/** Wild Jarlings in each area: [species id, min level, max level, weight]. */
export type Zone = 'meadow' | 'forest' | 'cave' | 'volcano';
export const WILD: Record<Zone, [string, number, number, number][]> = {
  meadow: [['buzzlet', 2, 5, 4], ['fluffeather', 2, 5, 4], ['pebblit', 3, 5, 3], ['creekit', 4, 5, 1]],
  forest: [['thornet', 6, 9, 4], ['glimmoth', 6, 9, 3], ['shroomp', 6, 9, 3], ['creekit', 7, 9, 3], ['buzzlet', 7, 9, 1]],
  cave: [['squeakbat', 10, 14, 4], ['crystalisk', 11, 14, 3], ['drippod', 10, 14, 3], ['sparkmole', 11, 14, 3], ['pebblit', 11, 13, 2]],
  volcano: [['ashmouse', 15, 19, 4], ['lavagulp', 16, 19, 2], ['stormpuff', 15, 19, 3], ['crystalisk', 16, 19, 2], ['aurorix', 22, 22, 0.15]],
};

export const ZONE_NAMES: Record<Zone, string> = { meadow: 'Sunny Meadow', forest: 'Whisper Woods', cave: 'Glowstone Cave', volcano: 'Ember Peak' };

// ---------- creature math ----------

export interface Mon {
  sp: string;
  lvl: number;
  xp: number;
  hp: number;
  moves: string[];
}

export const xpFor = (lvl: number) => Math.floor(0.8 * lvl * lvl * lvl);

export function stats(m: Mon) {
  const s = SPECIES_BY_ID[m.sp];
  const f = (b: number) => Math.floor((b * 2 * m.lvl) / 100) + 5;
  return { maxHp: Math.floor((s.hp * 2 * m.lvl) / 100) + m.lvl + 10, atk: f(s.atk), def: f(s.def), spd: f(s.spd) };
}

/** The (up to 4) newest moves a species knows at a level. */
export function movesAt(sp: string, lvl: number): string[] {
  const known: string[] = [];
  for (const [l, mv] of SPECIES_BY_ID[sp].learn) if (l <= lvl && !known.includes(mv)) known.push(mv);
  return known.slice(-4);
}

export function makeMon(sp: string, lvl: number): Mon {
  const m: Mon = { sp, lvl, xp: xpFor(lvl), hp: 0, moves: movesAt(sp, lvl) };
  m.hp = stats(m).maxHp;
  return m;
}

export function pickWild(zone: Zone, rnd = Math.random): Mon {
  const list = WILD[zone];
  let r = rnd() * list.reduce((a, w) => a + w[3], 0);
  for (const [sp, lo, hi, w] of list) {
    r -= w;
    if (r <= 0) return makeMon(sp, lo + Math.floor(rnd() * (hi - lo + 1)));
  }
  const [sp, lo] = list[0];
  return makeMon(sp, lo);
}

// ---------- the save ----------

export interface SaveData {
  v: 1;
  started: boolean;
  x: number;
  y: number;
  dir: number;
  party: Mon[];
  den: Mon[];
  bag: Record<string, number>;
  coins: number;
  beaten: string[];
  seen: string[];
  caught: string[];
  champion: boolean;
}

export function newSave(): SaveData {
  return { v: 1, started: false, x: 13, y: 55, dir: 3, party: [], den: [], bag: { jar: 5, berry: 3 }, coins: 100, beaten: [], seen: [], caught: [], champion: false };
}

export function markSeen(s: SaveData, sp: string) {
  if (!s.seen.includes(sp)) s.seen.push(sp);
}
export function markCaught(s: SaveData, sp: string) {
  markSeen(s, sp);
  if (!s.caught.includes(sp)) s.caught.push(sp);
}

export function healAll(s: SaveData) {
  for (const m of [...s.party, ...s.den]) m.hp = stats(m).maxHp;
}

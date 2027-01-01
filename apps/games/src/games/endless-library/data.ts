// The Endless Library: every number, place, person and line of story. No DOM and no three.js here, so the host's
// game (sim.ts) and the headless check (scripts/library-check.ts) can use it too.

export const MAX_PLAYERS = 8;

// ---------- places ----------
export type AreaId = 'stacks' | 'hearth' | 'gulch' | 'frost' | 'jungle' | 'margin' | 'candy' | 'moon';
export const BOOKS = ['gulch', 'frost', 'jungle', 'candy', 'moon'] as const;
export type BookId = (typeof BOOKS)[number];
/** Chapters are a bitmask: 1 Gulch, 2 Frostspire, 4 Verdant Deep, 8 the Margin (the ending). Page's own stories come after: 16 the Sugar
 *  Pages, 32 the Paper Moon. */
export const CH = { gulch: 1, frost: 2, jungle: 4, margin: 8, candy: 16, moon: 32 } as const;
export const ALL_CHAPTERS = 63;
export const chaptersDone = (ch: number) => Object.values(CH).filter((b) => ch & b).length;
export const ALL_BOOKS = CH.gulch | CH.frost | CH.jungle;

export type PadKind = 'book' | 'door' | 'party' | 'unwritten';
export interface Pad { x: number; z: number; r: number; to: AreaId; kind: PadKind; label: string; need?: number }

export interface Rescue { x: number; z: number; who: string }

export interface AreaDef {
  id: AreaId;
  name: string;
  /** A short line under the name when you arrive. */
  sub: string;
  radius: number;
  spawn: [number, number];
  pads: Pad[];
  /** Kinds that wander about (books). */
  roam: number[];
  /** Kinds that guard the cocoons. */
  guards: number[];
  rescues: Rescue[];
  boss?: number;
  bossAt?: [number, number];
  /** Sky (top, middle, horizon), fog and ground colors. */
  sky: [string, string, string];
  fog: string;
  ground: [string, string];
  sun: string;
  /** Hills: how tall, and how wide. */
  hills: number;
}

export const AREAS: Record<AreaId, AreaDef> = {
  stacks: {
    id: 'stacks', name: 'The Great Stacks', sub: 'Every glowing book is a door to another world',
    radius: 30, spawn: [0, 12], roam: [], guards: [], rescues: [],
    pads: [
      { x: -18, z: -12, r: 2.6, to: 'gulch', kind: 'book', label: 'Dustwater Gulch' },
      { x: -7, z: -21, r: 2.6, to: 'frost', kind: 'book', label: 'The Frostspire Tales', need: CH.gulch },
      { x: 7, z: -21, r: 2.6, to: 'jungle', kind: 'book', label: 'The Verdant Deep', need: CH.gulch | CH.frost },
      { x: 18, z: -12, r: 2.6, to: 'margin', kind: 'book', label: 'The Untitled Book', need: ALL_BOOKS },
      { x: 21, z: 7, r: 2.6, to: 'candy', kind: 'book', label: 'The Sugar Pages', need: CH.margin },
      { x: 14.5, z: 18.5, r: 2.6, to: 'moon', kind: 'book', label: 'The Paper Moon', need: CH.margin | CH.candy },
      { x: -13, z: 20, r: 2.6, to: 'gulch', kind: 'unwritten', label: 'The Unwritten Book', need: CH.gulch },
      { x: 0, z: 24, r: 2.4, to: 'hearth', kind: 'door', label: 'Hearthpage Gardens' },
      { x: -21, z: 9, r: 2.4, to: 'hearth', kind: 'party', label: 'Story Night' },
    ],
    sky: ['#3a2a6a', '#8a6ab0', '#f0c890'], fog: '#c8a878', ground: ['#6a4a30', '#8a6440'], sun: '#ffe0b0', hills: 0,
  },
  hearth: {
    id: 'hearth', name: 'Hearthpage Gardens', sub: 'The cozy town where rescued story folk live',
    radius: 40, spawn: [0, 16], roam: [], guards: [], rescues: [],
    pads: [{ x: 0, z: -17, r: 2.4, to: 'stacks', kind: 'door', label: 'Back to the Great Stacks' }],
    sky: ['#5aa0e8', '#a8d4f8', '#ffe8c0'], fog: '#d8e8f0', ground: ['#6aa84a', '#8ac060'], sun: '#fff0d0', hills: 0,
  },
  gulch: {
    id: 'gulch', name: 'Dustwater Gulch', sub: 'Cowboys, robots, a crashed starship and dragons',
    radius: 55, spawn: [0, 40],
    pads: [{ x: 0, z: 49, r: 2.4, to: 'stacks', kind: 'door', label: 'Close the book' }],
    roam: [0, 2, 1], guards: [2, 3, 0, 1],
    rescues: [{ x: -28, z: 12, who: 'dot' }, { x: 27, z: 6, who: 'bolt' }, { x: -4, z: -34, who: 'cinder' }],
    boss: 20, bossAt: [0, -8],
    sky: ['#3a7ad8', '#8ac4f0', '#ffd8a0'], fog: '#f0c890', ground: ['#d89860', '#e8b478'], sun: '#fff0c8', hills: 1.6,
  },
  frost: {
    id: 'frost', name: 'The Frostspire Tales', sub: 'A snowy kingdom where the castle bells stopped ringing',
    radius: 55, spawn: [0, 40],
    pads: [{ x: 0, z: 49, r: 2.4, to: 'stacks', kind: 'door', label: 'Close the book' }],
    roam: [0, 4, 1], guards: [4, 5, 0, 1],
    rescues: [{ x: 28, z: 14, who: 'aldous' }, { x: -27, z: 2, who: 'brindle' }, { x: 6, z: -34, who: 'wren' }],
    boss: 21, bossAt: [0, -10],
    sky: ['#4a6a9a', '#a8c0e0', '#eef4ff'], fog: '#dce8f6', ground: ['#e8f0f8', '#c8d8ea'], sun: '#f0f4ff', hills: 1.4,
  },
  jungle: {
    id: 'jungle', name: 'The Verdant Deep', sub: 'Waterfalls, lost ruins and the songs of the jungle',
    radius: 55, spawn: [0, 40],
    pads: [{ x: 0, z: 49, r: 2.4, to: 'stacks', kind: 'door', label: 'Close the book' }],
    roam: [0, 7, 1], guards: [6, 7, 0, 1],
    rescues: [{ x: -26, z: -4, who: 'marina' }, { x: 26, z: 16, who: 'juniper' }, { x: 2, z: -36, who: 'gus' }],
    boss: 22, bossAt: [0, -8],
    sky: ['#3a8ab0', '#90d0c8', '#e8f8d0'], fog: '#a8d8b0', ground: ['#3a8a3a', '#5aa848'], sun: '#fff8d8', hills: 2.0,
  },
  candy: {
    id: 'candy', name: 'The Sugar Pages', sub: 'Page wrote this one. Everything is made of cake.',
    radius: 55, spawn: [0, 40],
    pads: [{ x: 0, z: 49, r: 2.4, to: 'stacks', kind: 'door', label: 'Close the book' }],
    roam: [9, 1, 12, 0], guards: [9, 10, 12, 1],
    rescues: [{ x: -27, z: 10, who: 'crumbs' }, { x: 28, z: 2, who: 'tilly' }, { x: -3, z: -35, who: 'queenie' }],
    boss: 24, bossAt: [0, -9],
    sky: ['#ff9ac8', '#ffd0e4', '#fff4d8'], fog: '#ffe0ec', ground: ['#f8cfa4', '#f59cc0'], sun: '#fff6e8', hills: 1.8,
  },
  moon: {
    id: 'moon', name: 'The Paper Moon', sub: 'Page wrote this one too. Jump! You hardly weigh anything.',
    radius: 55, spawn: [0, 40],
    pads: [{ x: 0, z: 49, r: 2.4, to: 'stacks', kind: 'door', label: 'Close the book' }],
    roam: [13, 11, 1], guards: [13, 11, 0, 13],
    rescues: [{ x: 27, z: 13, who: 'luma' }, { x: -28, z: 0, who: 'comet' }, { x: 5, z: -35, who: 'nod' }],
    boss: 25, bossAt: [0, -9],
    sky: ['#0c0c2a', '#2a2a5a', '#6a5a9a'], fog: '#4a4478', ground: ['#c8c4dc', '#9a94bc'], sun: '#dcdcff', hills: 1.7,
  },
  margin: {
    id: 'margin', name: 'The Margin', sub: 'The empty edge of every page. The first story waits here.',
    radius: 45, spawn: [0, 32],
    pads: [{ x: 0, z: 41, r: 2.4, to: 'stacks', kind: 'door', label: 'Back to the Great Stacks' }],
    roam: [8, 0, 1], guards: [], rescues: [], boss: 23, bossAt: [0, -18],
    sky: ['#d8d8d8', '#eeeeee', '#ffffff'], fog: '#f4f4f4', ground: ['#f4f2ec', '#e4e0d6'], sun: '#ffffff', hills: 0.6,
  },
};

// ---------- the heroes' gear ----------
export interface Sword { name: string; dmg: number; cd: number; reach: number; hits: number; cost: number; color: string }
export interface Splash { name: string; dmg: number; cd: number; shots: number; splash: number; speed: number; cost: number; color: string }

export const SWORDS: Sword[] = [
  { name: 'Goose Quill', dmg: 18, cd: 0.42, reach: 2.4, hits: 2, cost: 0, color: '#f4f0e4' },
  { name: 'Raven Quill', dmg: 30, cd: 0.4, reach: 2.5, hits: 3, cost: 120, color: '#3a3a5a' },
  { name: 'Gold Nib', dmg: 46, cd: 0.36, reach: 2.6, hits: 3, cost: 400, color: '#f2b544' },
  { name: 'Starwriter', dmg: 70, cd: 0.34, reach: 2.8, hits: 4, cost: 1000, color: '#6fb6ff' },
  { name: 'The First Pen', dmg: 110, cd: 0.32, reach: 3.2, hits: 6, cost: 2500, color: '#ff6fb4' },
];
export const SPLASHES: Splash[] = [
  { name: 'Ink Dart', dmg: 14, cd: 0.5, shots: 1, splash: 0, speed: 30, cost: 0, color: '#4a7aff' },
  { name: 'Twin Darts', dmg: 15, cd: 0.45, shots: 2, splash: 0, speed: 32, cost: 300, color: '#3ac0ff' },
  { name: 'Rainbow Bolt', dmg: 28, cd: 0.42, shots: 1, splash: 1.8, speed: 34, cost: 700, color: '#ff8a3a' },
  { name: 'Story Storm', dmg: 30, cd: 0.36, shots: 3, splash: 1.2, speed: 36, cost: 1600, color: '#b06aff' },
  { name: 'Comet Ink', dmg: 70, cd: 0.6, shots: 1, splash: 3.2, speed: 30, cost: 3500, color: '#ffd23a' },
];
export const HP_BASE = 100, HP_STEP = 20, HP_LEVELS = 10;
export const maxHp = (lv: number) => HP_BASE + HP_STEP * lv;
export const hpCost = (lv: number) => 60 + lv * 45;
/** Color Burst (Q): fills up as you hit things. */
export const BURST = { fill: 160, r: 7.5, dmg: 140, heal: 35 };
export const PLAYER_SPEED = 5.6, STEED_SPEED = 9.5, RESPAWN = 3;

// ---------- enemies ----------
export type Brain = 'chase' | 'shoot' | 'root' | 'leap' | 'boss';
export interface EnemyDef { name: string; hp: number; speed: number; dmg: number; cd: number; reach: number; r: number; ink: number; brain: Brain; h: number }
export const ENEMIES: Record<number, EnemyDef> = {
  0: { name: 'Blot', hp: 30, speed: 3.0, dmg: 8, cd: 1.0, reach: 1.2, r: 0.5, ink: 3, brain: 'chase', h: 0.9 },
  1: { name: 'Inkling', hp: 24, speed: 3.4, dmg: 9, cd: 1.8, reach: 14, r: 0.4, ink: 4, brain: 'shoot', h: 1.4 },
  2: { name: 'Cactus Bandit', hp: 55, speed: 3.6, dmg: 11, cd: 1.0, reach: 1.5, r: 0.55, ink: 6, brain: 'chase', h: 1.9 },
  3: { name: 'Rust-bot', hp: 110, speed: 2.0, dmg: 17, cd: 1.5, reach: 1.7, r: 0.75, ink: 9, brain: 'chase', h: 2.1 },
  4: { name: 'Frost Wolf', hp: 40, speed: 5.4, dmg: 9, cd: 0.8, reach: 1.4, r: 0.6, ink: 5, brain: 'chase', h: 1.1 },
  5: { name: 'Snow Knight', hp: 130, speed: 2.3, dmg: 18, cd: 1.4, reach: 1.9, r: 0.6, ink: 10, brain: 'chase', h: 2.0 },
  6: { name: 'Snapvine', hp: 80, speed: 0, dmg: 15, cd: 1.2, reach: 2.8, r: 0.7, ink: 7, brain: 'root', h: 2.2 },
  7: { name: 'Leaf Raptor', hp: 48, speed: 5.0, dmg: 10, cd: 0.8, reach: 1.4, r: 0.55, ink: 6, brain: 'chase', h: 1.5 },
  8: { name: 'Eraser Shade', hp: 70, speed: 3.2, dmg: 13, cd: 1.1, reach: 1.5, r: 0.55, ink: 8, brain: 'chase', h: 2.0 },
  9: { name: 'Gummy Bear', hp: 90, speed: 2.8, dmg: 12, cd: 1.1, reach: 1.5, r: 0.65, ink: 5, brain: 'chase', h: 1.7 },
  10: { name: 'Candy Cane Guard', hp: 150, speed: 2.6, dmg: 19, cd: 1.3, reach: 2.0, r: 0.6, ink: 11, brain: 'chase', h: 2.2 },
  11: { name: 'Moon Jelly', hp: 70, speed: 2.4, dmg: 11, cd: 2.4, reach: 16, r: 0.6, ink: 8, brain: 'shoot', h: 2.2 },
  12: { name: 'Little Gummy', hp: 34, speed: 4.4, dmg: 7, cd: 0.9, reach: 1.2, r: 0.4, ink: 3, brain: 'chase', h: 0.9 },
  13: { name: 'Star Hopper', hp: 80, speed: 2.2, dmg: 17, cd: 2.6, reach: 12, r: 0.6, ink: 9, brain: 'leap', h: 1.5 },
  24: { name: 'Queen Meringue', hp: 6200, speed: 2.2, dmg: 27, cd: 1.9, reach: 3.5, r: 2.4, ink: 0, brain: 'boss', h: 5.4 },
  25: { name: 'The Sleepless Moth', hp: 7200, speed: 3.0, dmg: 29, cd: 1.8, reach: 4, r: 2.2, ink: 0, brain: 'boss', h: 5 },
  20: { name: 'Big Bristle, Outlaw King', hp: 2000, speed: 2.6, dmg: 20, cd: 2.2, reach: 3, r: 1.8, ink: 0, brain: 'boss', h: 5.2 },
  21: { name: 'Hoarfang the Frost Wyrm', hp: 2700, speed: 2.4, dmg: 22, cd: 2.2, reach: 4, r: 2.4, ink: 0, brain: 'boss', h: 5 },
  22: { name: 'Old Mossjaw', hp: 3400, speed: 1.8, dmg: 26, cd: 2.0, reach: 4.5, r: 2.8, ink: 0, brain: 'boss', h: 4 },
  30: { name: 'Paper Cocoon', hp: 60, speed: 0, dmg: 0, cd: 99, reach: 0, r: 1, ink: 0, brain: 'root', h: 2.4 },
  23: { name: 'The Blank', hp: 5600, speed: 0, dmg: 28, cd: 1.7, reach: 30, r: 4, ink: 0, brain: 'boss', h: 14 },
};
/** Bosses, and the attacks each one picks from. */
export type BossMove = 'slam' | 'ring' | 'volley' | 'charge' | 'summon' | 'breath' | 'erase' | 'rain';
export const BOSS_MOVES: Record<number, BossMove[]> = {
  20: ['volley', 'charge', 'slam', 'summon', 'volley', 'charge'],
  21: ['breath', 'rain', 'charge', 'summon', 'breath', 'slam'],
  22: ['ring', 'slam', 'summon', 'charge', 'ring', 'rain'],
  23: ['slam', 'erase', 'volley', 'summon', 'rain', 'slam', 'erase'],
  24: ['ring', 'rain', 'summon', 'slam', 'charge', 'volley'],
  25: ['charge', 'volley', 'rain', 'charge', 'summon', 'breath'],
};
export const BOSS_MINIONS: Record<number, number> = { 20: 2, 21: 4, 22: 6, 23: 8, 24: 5, 25: 4 };
/** More heroes, tougher monsters. */
export const hpScale = (players: number) => 1 + 0.4 * Math.max(0, players - 1);

// ---------- Hearthpage (peace) ----------
export const PLOTS = 8;
export const PLOT_R = 12;
export const GROW_MS = 45_000;
export const FLOWERS = ['#ff6fb4', '#ffd23a', '#9a6aff', '#ff7a4a', '#6fb6ff', '#ffffff'];
export const plotPos = (i: number): [number, number] => {
  const a = (i / PLOTS) * Math.PI * 2 + Math.PI / PLOTS;
  return [Math.sin(a) * PLOT_R, Math.cos(a) * PLOT_R];
};
export const SHOP_AT: [number, number] = [9, 4];

// ---------- Story Night (party) ----------
export type Twist = 'low' | 'fast' | 'tiny' | 'heads' | 'night';
export const TWISTS: Record<Twist, { name: string; about: string; icon: string }> = {
  low: { name: 'Moon Gravity', about: 'Everyone jumps sky-high', icon: '🌙' },
  fast: { name: 'Zoom Ink', about: 'Everyone runs super fast', icon: '⚡' },
  tiny: { name: 'Pocket Heroes', about: 'Everyone shrinks to mouse size', icon: '🐭' },
  heads: { name: 'Big Head Mode', about: 'Giant heads on everyone', icon: '🎈' },
  night: { name: 'Midnight Chapter', about: 'The lights go out, lanterns only', icon: '🕯️' },
};
export const PARTY = { pages: 40, results: 6, laps: 2, checkpoints: 8, roadR: 26 };
export const checkpoint = (i: number): [number, number] => {
  const a = (i / PARTY.checkpoints) * Math.PI * 2;
  return [Math.sin(a) * PARTY.roadR, Math.cos(a) * PARTY.roadR];
};

// ---------- story folk ----------
export interface Folk { name: string; book: BookId | 'margin'; title: string; free: string; home: string[]; color: string }
export const FOLK: Record<string, Folk> = {
  dot: { name: 'Sheriff Dot', book: 'gulch', title: 'the sheriff of Dustwater', color: '#c8743a',
    free: 'Yeehaw! I thought I\'d be paper forever. I\'ll keep the peace in your town, partner.',
    home: ['This town\'s so peaceful I almost miss chasing bandits. Almost.', 'Bolt built me a clockwork horse. Fastest steed this side of the shelf!', 'Story Night is the best. Last week someone voted Big Head Mode and I laughed for an hour.'] },
  bolt: { name: 'Bolt', book: 'gulch', title: 'the gardener robot', color: '#9aa8b8',
    free: 'BEEP. SYSTEMS... COLORFUL AGAIN. THANK YOU. I HAVE BUILT YOU CLOCKWORK STEEDS. PRESS R TO RIDE.',
    home: ['PLANT A SEED IN A GARDEN PLOT. PRESS E. WAIT. FLOWERS. I LOVE FLOWERS.', 'MY STEEDS RUN FASTER THAN ANY HORSE. PRESS R TO RIDE ONE.', 'THE OWL IS SAD SOMETIMES. I DO NOT KNOW WHY. I WATER HIS PLANTS.'] },
  cinder: { name: 'Cinder', book: 'gulch', title: 'a very small dragon', color: '#e8603a',
    free: '*happy squeak* (Cinder puffs a tiny smoke ring shaped like a heart.)',
    home: ['*Cinder is chasing a butterfly. It is winning.*', '*Cinder curls up by the fountain and warms the water.*', '*Cinder brings you a shiny pebble. It is a gift.*'] },
  aldous: { name: 'Sir Aldous', book: 'frost', title: 'the oldest knight in Frostspire', color: '#b8c0d0',
    free: 'By my beard! Free at last. Biscuit, my good dog, we have a new home.',
    home: ['In my day, we fought dragons uphill both ways. In the snow.', 'Biscuit likes you. Biscuit is an excellent judge of character.', 'The Blank took my castle\'s bells. Without bells, nobody knew the story was still going.'] },
  brindle: { name: 'Brindle', book: 'frost', title: 'the bunny chef', color: '#e8d0b0',
    free: 'My soup! Oh, it\'s fine, it\'s fine. Come home with me and I\'ll cook for everyone.',
    home: ['Carrot and moonberry stew today. Grow me some flowers and I\'ll make it fancy.', 'A good meal is like a good story. Best shared.', 'Professor Quill never eats dinner. He just stares at the highest shelf.'] },
  wren: { name: 'Queen Wren', book: 'frost', title: 'queen of the Frostspire', color: '#8ac0f0',
    free: 'My kingdom thanks you, Inkwardens. I will ring the bells again, once the Blank is gone.',
    home: ['A queen without a castle is just a lady with a nice hat. So I garden now.', 'Every story deserves an ending. Even a sad one is better than none.', 'The Blank isn\'t angry, I think. It sounds... lonely.'] },
  marina: { name: 'Marina', book: 'jungle', title: 'the lagoon mermaid', color: '#3ac0b0',
    free: 'The water tastes like color again! Thank you! Can I live in your fountain?',
    home: ['This fountain is small but the view is lovely.', 'I sing to the fish. The fish sing back. Badly.', 'The Blank\'s cold ink felt like the deepest part of the sea.'] },
  juniper: { name: 'Juniper', book: 'jungle', title: 'the wandering bard witch', color: '#8a5ad8',
    free: '♪ The heroes came, the colors flew! ♪ I\'m writing a song about you.',
    home: ['♪ Plant a seed and wait a while, every flower makes Bolt smile ♪', 'I know every song in the Library except one. The first one. It has no ending.', 'Want a twist? Story Night lets you vote on anything.'] },
  gus: { name: 'Gus', book: 'jungle', title: 'the gentle giant', color: '#6a8a4a',
    free: 'Oh! Tiny friends! Thank you. I will be very, very careful where I step.',
    home: ['I like birds. Birds like my hair.', 'I used to guard the ruins. Now I guard the flowers.', 'Hearthpage is the coziest place in any story.'] },
  crumbs: { name: 'Crumbs', book: 'candy', title: 'the gingerbread baker', color: '#b8743a',
    free: 'Phew! I nearly went stale in there. Take my best word: Golden, like a good crust.',
    home: ['Please do not lick the houses. I am still building them.', 'Page wrote me with one button too few. I like it. It is mine.', 'Queen Meringue only wanted someone to come to her party.'] },
  tilly: { name: 'Tilly', book: 'candy', title: 'the lollipop scout', color: '#ff6fb4',
    free: 'I ran the whole way here, then I got stuck! Have my word: Speedy!',
    home: ['Race you to the fountain! I already won!', 'I am ninety percent sugar.', 'Is it Story Night yet? Is it now? How about now?'] },
  queenie: { name: 'Queenie', book: 'candy', title: 'the honey bee', color: '#ffd23a',
    free: 'Bzz! My whole hive thanks you. Say our name and we will come: Bees!',
    home: ['The flowers here are excellent. Ten out of ten.', 'Bzz means hello. Bzz also means goodbye. It is a simple language.', 'We made you honey. You are standing in it.'] },
  luma: { name: 'Luma', book: 'moon', title: 'the moon rabbit', color: '#d8d0ff',
    free: 'You came all the way up here for me? Oh, you are kind.',
    home: ['The jumps are so small down here. Cute, though.', 'Brindle and I are cousins. Probably. We have the same ears.', 'I leave the night light on for Page.'] },
  comet: { name: 'Captain Comet', book: 'moon', title: 'the mouse with a rocket', color: '#5a9ae0',
    free: 'Mission control, this is Comet. I have been rescued by giants. Over.',
    home: ['The moon is not cheese. I checked. I was very disappointed.', 'Bolt is fixing my rocket. There are parts left over. That is normal.', 'Over. That means I have finished talking. Over.'] },
  nod: { name: 'Nod', book: 'moon', title: 'the sleepy star', color: '#ffe66a',
    free: 'Oh... is it morning? Thank you... I was having the... zzz...',
    home: ['Zzz... five more minutes...', 'I shine best when I am... zzz...', 'The Moth could not sleep, so nobody could. I taught it to count sheep.'] },
  page: { name: 'Page', book: 'margin', title: 'the first story', color: '#f4f0e4',
    free: '',
    home: ['I have so many friends now. Every story is my friend.', 'Professor Quill reads me my ending every night. I never get tired of it.', 'Thank you for reading me. Nobody ever had before.'] },
};

// ---------- the story ----------
export interface Line { who: string; text: string }
export const INTRO: Line[] = [
  { who: 'Professor Quill', text: 'Ah! Inkwardens! You came. I am Professor Quill, keeper of the Endless Library.' },
  { who: 'Professor Quill', text: 'Every story ever told lives on these shelves. Open a book and you step right inside its world.' },
  { who: 'Professor Quill', text: 'But something is erasing them. We call it the Blank. Wherever it passes, the words fade and the colors turn to empty paper.' },
  { who: 'Professor Quill', text: 'The characters inside get wrapped in paper cocoons. If a story loses all of its characters, it is gone forever.' },
  { who: 'Professor Quill', text: 'Your Quill-swords write color back into the world, and your ink pushes the Blank\'s creatures away. Free the trapped characters and bring them home to Hearthpage.' },
  { who: 'Professor Quill', text: 'Oh, and a story is only half written until you choose its words. Before each book, you all fill in the blanks, and the book becomes whatever you wrote. And stories have surprises: new blanks will pop up while you play!' },
  { who: 'Professor Quill', text: 'You can write spells, too. Put a describing word and a thing together, and it comes alive. Try a Flaming Piano! Everyone you free will teach you a new word.' },
  { who: 'Professor Quill', text: 'Start with Dustwater Gulch. Cowboys, robots, a crashed starship, even a dragon or two. Step on its glowing book.' },
  { who: 'Professor Quill', text: '...And Inkwardens? If you ever find the very first book, the one with no title... please, call me.' },
];
export const CHAPTER_END: Record<BookId | 'margin', Line[]> = {
  gulch: [
    { who: 'Professor Quill', text: 'You saved Dustwater Gulch! Listen... the color is coming back to the shelves.' },
    { who: 'Professor Quill', text: 'Can I tell you a secret? Long ago, when I was a young owl, I wrote a story. The very first story anyone ever wrote.' },
    { who: 'Professor Quill', text: 'It was about a child made of paper, who only wanted one thing. A friend.' },
    { who: 'Professor Quill', text: 'The Frostspire Tales are open now. The snow kingdom needs you.' },
  ],
  frost: [
    { who: 'Professor Quill', text: 'The bells of Frostspire! Do you hear them? Well done, Inkwardens.' },
    { who: 'Professor Quill', text: 'My story... I wrote its beginning. I wrote its middle. But when I reached the ending, I got scared.' },
    { who: 'Professor Quill', text: 'What if I wrote it wrong? What if it was sad? So I stopped. I put it on the highest shelf, and I never opened it again.' },
    { who: 'Professor Quill', text: 'The Verdant Deep is waiting. Be careful in the jungle.' },
  ],
  jungle: [
    { who: 'Professor Quill', text: 'Three worlds saved. I am so proud of you. And now I have to tell you the truth.' },
    { who: 'Professor Quill', text: 'A story that nobody finishes is never read. And a story that is never read is the loneliest thing there is.' },
    { who: 'Professor Quill', text: 'It started erasing other stories, so it would not be the only one with no ending. The Blank is my story. The paper child. It is my fault.' },
    { who: 'Professor Quill', text: 'The Untitled Book has opened. It leads to the Margin, the empty edge of every page. Will you come with me? All of you?' },
  ],
  candy: [
    { who: 'Page', text: 'You did it! I wrote the Queen too grumpy. I think she was grumpy because nobody came to her party.' },
    { who: 'Professor Quill', text: 'So go back and write one more line, little one. A story can always be changed.' },
    { who: 'Page', text: '"And then everybody came to the party." There! ...I have another one. It is about the moon.' },
  ],
  moon: [
    { who: 'Page', text: 'The Moth could not sleep because it was worried the story would end.' },
    { who: 'Professor Quill', text: 'I know that feeling very well.' },
    { who: 'Page', text: 'I told it what you told me. An ending is only where the next story starts. It is asleep now. Thank you for reading my books!' },
  ],
  margin: [
    { who: 'The Blank', text: '...why... did you... stop...' },
    { who: 'Professor Quill', text: 'Because I was afraid. I am so sorry, little one. I left you alone in the dark for a thousand years.' },
    { who: 'Page', text: 'I only wanted someone to read me.' },
    { who: 'Professor Quill', text: 'Then let\'s finish you. Together. Inkwardens, stand in the reading circle and read the last chapter with me.' },
  ],
};
export const ENDING: Line[] = [
  { who: 'Everyone', text: '"And the paper child looked up, and saw that the whole Library was full of friends..."' },
  { who: 'Everyone', text: '"...cowboys and robots, knights and bunnies, mermaids and giants, and eight brave Inkwardens."' },
  { who: 'Everyone', text: '"And the paper child was never, ever alone again."' },
  { who: 'Professor Quill', text: 'The End. ...No. Not the end. The Library is endless, after all. And Page has moved into Hearthpage.' },
  { who: 'Page', text: 'I started writing my own stories! They might have some mistakes in them. Will you try them? They are by the door.' },
  { who: 'Professor Quill', text: 'Thank you, Inkwardens. Come back any time. There is always another story.' },
];
/** What Quill says when you talk to him, by progress. */
// ---------- story words: before each book the team fills in the blanks ----------
export type SteedKind = 'horse' | 'duck' | 'dragon';
export type Rain = 'stars' | 'ink' | 'hearts';
export type Fear = 'pillows' | 'balloons' | 'dancing';
export interface Blank { line: string; opts: { word: string; icon: string; v: string }[] }
export const BLANKS: Blank[] = [
  { line: 'Our heroes rode into the story on ___.', opts: [
    { word: 'clockwork horses', icon: '🐴', v: 'horse' }, { word: 'giant rubber ducks', icon: '🦆', v: 'duck' }, { word: 'baby dragons', icon: '🐉', v: 'dragon' }] },
  { line: 'Everyone in this book was ___.', opts: [
    { word: 'tiny as mice', icon: '🐭', v: 'tiny' }, { word: 'super bouncy', icon: '🌙', v: 'low' }, { word: 'zoomy fast', icon: '⚡', v: 'fast' }, { word: 'big-headed', icon: '🎈', v: 'heads' }] },
  { line: 'And the sky was raining ___.', opts: [
    { word: 'shooting stars', icon: '🌠', v: 'stars' }, { word: 'ink drops', icon: '💧', v: 'ink' }, { word: 'hearts', icon: '❤️', v: 'hearts' }] },
  { line: 'But the villain was scared of ___!', opts: [
    { word: 'pillow fights', icon: '🛏️', v: 'pillows' }, { word: 'water balloons', icon: '🎈', v: 'balloons' }, { word: 'dance parties', icon: '🪩', v: 'dancing' }] },
];
/** Blanks that pop up while you play: every time you free someone, and when the boss is half beaten. */
export const SUDDEN: { word: string; icon: string; v: string }[] = [
  { word: 'everyone shrank to the size of a mouse', icon: '🐭', v: 'tw:tiny' },
  { word: 'gravity went wobbly', icon: '🌙', v: 'tw:low' },
  { word: 'everyone got super speedy', icon: '⚡', v: 'tw:fast' },
  { word: 'everybody\'s head got HUGE', icon: '🎈', v: 'tw:heads' },
  { word: 'the sun went down', icon: '🌙', v: 'tw:night' },
  { word: 'it started raining ink drops', icon: '💧', v: 'rain:ink' },
  { word: 'it started raining hearts', icon: '❤️', v: 'rain:hearts' },
  { word: 'shooting stars fell on the monsters', icon: '🌠', v: 'rain:stars' },
  { word: 'every monster fell fast asleep', icon: '😴', v: 'sleep' },
  { word: 'a giant cake fell from the sky', icon: '🎂', v: 'cake' },
  { word: 'everyone felt AMAZING', icon: '🌈', v: 'heal' },
];

export const FEAR_ABOUT: Record<Fear, string> = {
  pillows: 'Quill-swords do double damage to the boss',
  balloons: 'Ink splashes do double damage to the boss',
  dancing: 'Color Burst fills twice as fast and makes the boss dizzy',
};

export function quillHint(ch: number): string {
  if (!(ch & CH.gulch)) return 'Step onto the glowing book of Dustwater Gulch, on the left. Fill in the story words together, free the three trapped characters, then face whatever guards them. Watch for new blanks while you play!';
  if (!(ch & CH.frost)) return 'The Frostspire Tales have opened. Watch out for the Frost Wyrm. It breathes ice in a cone: step to the side!';
  if (!(ch & CH.jungle)) return 'The Verdant Deep is next. Old Mossjaw sweeps his tail in a ring. When you see the ring, get far away.';
  if (!(ch & CH.margin)) return 'The Untitled Book is open. Please... bring everyone. The Blank is stronger than anything you have faced.';
  if (!(ch & CH.candy)) return 'Page has written a story! It is called the Sugar Pages, and it is on the right, by the door. It is mostly about cake.';
  if (!(ch & CH.moon)) return 'Page has written another one, about the moon. You will hardly weigh anything up there, so jump over the trouble!';
  return 'The Unwritten Book never ends. How many pages can you write? Every book can be written again with new words, and Story Night is always open!';
}

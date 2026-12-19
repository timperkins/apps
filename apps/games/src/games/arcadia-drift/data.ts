// Arcadia Drift: heroes, enemies, prizes, upgrades and the story text. Original names, characters and story
// (from the "Six mash-up game ideas" page Tim picked from).

export const TILE = 32;
export const MAX_PLAYERS = 8;

export type ZoneId = 'hub' | 'blockdeep' | 'rail' | 'tide';

export type AttackKind = 'melee' | 'shot';
export type SpecialId = 'spin' | 'dash' | 'grav' | 'heal' | 'boost' | 'turret' | 'cannon' | 'pet';

export interface Hero {
  name: string;
  title: string;
  blurb: string;
  /** Main outfit color, trim color, skin, hair. */
  c1: string;
  c2: string;
  skin: string;
  hair: string;
  hp: number;
  speed: number;
  attack: AttackKind;
  dmg: number;
  /** Seconds between attacks. */
  rate: number;
  /** Melee reach, or shot speed. */
  reach: number;
  pierce?: number;
  special: SpecialId;
  specialName: string;
  specialCd: number;
}

export const HEROES: Hero[] = [
  {
    name: 'Sir Pixel', title: 'Block Knight', blurb: 'A knight made of glowing pixels. Tough, with a big sword.',
    c1: '#5a7bd8', c2: '#c8d6ff', skin: '#f2c9a0', hair: '#6b3d1f', hp: 130, speed: 148,
    attack: 'melee', dmg: 15, rate: 0.38, reach: 50, special: 'spin', specialName: 'Whirl Slash', specialCd: 6,
  },
  {
    name: 'Kiri', title: 'Shadow Ninja', blurb: 'Super fast slashes, and a dash that cuts through everything.',
    c1: '#2c2a3a', c2: '#e2384a', skin: '#f0c49c', hair: '#151320', hp: 90, speed: 178,
    attack: 'melee', dmg: 8, rate: 0.19, reach: 42, special: 'dash', specialName: 'Shadow Dash', specialCd: 4,
  },
  {
    name: 'Nova', title: 'Star Cadet', blurb: 'An astronaut with a blaster and a gravity bomb.',
    c1: '#eef1f8', c2: '#f28a2e', skin: '#8c5a3c', hair: '#1d1410', hp: 100, speed: 150,
    attack: 'shot', dmg: 9, rate: 0.27, reach: 520, special: 'grav', specialName: 'Gravity Bomb', specialCd: 8,
  },
  {
    name: 'Hazel', title: 'Moon Witch', blurb: 'Star orbs that go through enemies, and a spell that heals the team.',
    c1: '#5b3a8e', c2: '#f2c64a', skin: '#f6d2b2', hair: '#a2552c', hp: 95, speed: 146,
    attack: 'shot', dmg: 12, rate: 0.45, reach: 380, pierce: 2, special: 'heal', specialName: 'Moonlight', specialCd: 10,
  },
  {
    name: 'Rev', title: 'Turbo Racer', blurb: 'Kicks fast and runs faster. Turbo makes you a speeding bumper car.',
    c1: '#d8343a', c2: '#ffffff', skin: '#e9b48a', hair: '#2a1a12', hp: 105, speed: 170,
    attack: 'melee', dmg: 10, rate: 0.25, reach: 44, special: 'boost', specialName: 'Turbo', specialCd: 6,
  },
  {
    name: 'Unit-8', title: 'Arcade Android', blurb: 'A robot with a rapid laser that drops a helper turret.',
    c1: '#e8ecf4', c2: '#36d6ff', skin: '#d8dee8', hair: '#36d6ff', hp: 110, speed: 140,
    attack: 'shot', dmg: 6, rate: 0.14, reach: 700, special: 'turret', specialName: 'Turret Drop', specialCd: 12,
  },
  {
    name: 'Coral', title: 'Sky Pirate', blurb: 'A big flintlock and a cannonball that goes BOOM.',
    c1: '#7a2a24', c2: '#e8c070', skin: '#c68a62', hair: '#3a2216', hp: 120, speed: 145,
    attack: 'shot', dmg: 16, rate: 0.6, reach: 560, special: 'cannon', specialName: 'Cannonball', specialCd: 7,
  },
  {
    name: 'Juniper', title: 'Wild Ranger', blurb: 'A bow, and Sprout, a leafy little pet who fights for you.',
    c1: '#4f7a3a', c2: '#c89a5a', skin: '#f0c8a4', hair: '#2f5a2a', hp: 100, speed: 155,
    attack: 'shot', dmg: 11, rate: 0.4, reach: 600, special: 'pet', specialName: 'Sprout!', specialCd: 12,
  },
];

export type EnemyKind = 'glitchling' | 'golem' | 'wisp' | 'bat' | 'warden' | 'heart' | 'crawler';

export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  /** Tickets dropped (on average). */
  loot: number;
  boss?: boolean;
  ranged?: boolean;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  glitchling: { name: 'Glitchling', hp: 24, speed: 96, dmg: 8, r: 12, loot: 1 },
  golem: { name: 'Cube Golem', hp: 85, speed: 55, dmg: 18, r: 20, loot: 3 },
  wisp: { name: 'Static Wisp', hp: 30, speed: 70, dmg: 10, r: 13, loot: 2, ranged: true },
  bat: { name: 'Bit Bat', hp: 16, speed: 140, dmg: 6, r: 10, loot: 1 },
  crawler: { name: 'Tide Crawler', hp: 40, speed: 62, dmg: 12, r: 15, loot: 1 },
  warden: { name: 'The Cube Warden', hp: 900, speed: 50, dmg: 25, r: 46, loot: 40, boss: true },
  heart: { name: 'The Glitch Heart', hp: 1600, speed: 40, dmg: 22, r: 54, loot: 60, boss: true },
};

/** Things for the arcade, bought with tickets at the Prize Counter (Peace mode). Each one has its own spot. */
export interface Prize {
  id: string;
  name: string;
  cost: number;
  desc: string;
}

export const PRIZES: Prize[] = [
  { id: 'plants', name: 'Glow Ferns', cost: 15, desc: 'Glowing plants that sway by the door.' },
  { id: 'sign', name: 'Neon Sign', cost: 25, desc: 'A pink "ARCADIA" sign over the counter.' },
  { id: 'lamps', name: 'Lava Lamps', cost: 30, desc: 'Bubbly lamps on the side tables.' },
  { id: 'rug', name: 'Pixel Rug', cost: 35, desc: 'A big rainbow rug in the middle.' },
  { id: 'claw', name: 'Claw Machine', cost: 45, desc: 'Full of plush Glitchlings (the friendly kind).' },
  { id: 'fountain', name: 'Pixel Fountain', cost: 60, desc: 'Water made of tiny blue squares.' },
  { id: 'jukebox', name: 'Jukebox', cost: 50, desc: 'Plays a cozier tune in the arcade.' },
  { id: 'disco', name: 'Disco Floor', cost: 70, desc: 'Light-up tiles that flash when you walk on them.' },
  { id: 'trophy', name: 'Trophy Case', cost: 80, desc: 'Shows off every Memory Shard you rescued.' },
  { id: 'stars', name: 'Ceiling Stars', cost: 90, desc: 'A sky full of little stars inside the arcade.' },
];

/** Workbench crafting (Blockdeep cubes + tickets). Upgrades help the whole team. */
export interface Upgrade {
  id: 'power' | 'heart' | 'speed' | 'board' | 'walls';
  name: string;
  desc: string;
  max: number;
  cubes: number[];
  tickets: number[];
}

export const UPGRADES: Upgrade[] = [
  { id: 'power', name: 'Sharper Code', desc: '+15% damage for everyone.', max: 4, cubes: [6, 12, 20, 30], tickets: [10, 20, 35, 50] },
  { id: 'heart', name: 'Extra Life Bar', desc: '+20 health for everyone.', max: 4, cubes: [5, 10, 18, 26], tickets: [10, 20, 30, 45] },
  { id: 'speed', name: 'Turbo Sneakers', desc: '+6% walking speed.', max: 3, cubes: [6, 12, 20], tickets: [15, 25, 40] },
  { id: 'board', name: 'Hoverboard Tune-up', desc: 'Faster boards in the Grand Prix.', max: 3, cubes: [8, 14, 22], tickets: [15, 25, 40] },
  { id: 'walls', name: 'Sturdy Blocks', desc: 'Glitch Tide barricades get +50% health.', max: 2, cubes: [10, 20], tickets: [20, 35] },
];

export const BARRICADE_COST = 3;

// ---------- story ----------

export interface Slide {
  /** Which concept picture is the background. */
  img: 'a1' | 'a2' | 'a3' | 'a4' | 'memory' | 'glitch';
  who?: string;
  text: string;
}

export type SceneId = 'intro' | 'blockdeep_in' | 'blockdeep_win' | 'rail_in' | 'rail_win' | 'tide_in' | 'tide_win';

export const SCENES: Record<SceneId, { title: string; slides: Slide[] }> = {
  intro: {
    title: 'Arcadia Drift',
    slides: [
      { img: 'a1', text: 'When people stop playing a game, it doesn\'t just disappear. Its world drifts away, all the way to the edge of the internet…' },
      { img: 'a1', text: '…to Arcadia, a hidden arcade where every forgotten game is still alive inside its cabinet.' },
      { img: 'a4', text: 'But something is wrong. A pink static called the Glitch Tide is eating the forgotten worlds, pixel by pixel.' },
      { img: 'a1', who: 'Tokens', text: 'Oh! Visitors! Real players! I haven\'t seen a player in thirty years. I\'m Tokens. I used to be a cabinet. Now I\'m… mostly vines.' },
      { img: 'a1', who: 'Tokens', text: 'Every glowing cabinet in here is a door. If you jump in, you can push the Glitch back and bring home the Memory Shards it stole.' },
      { img: 'a1', who: 'Tokens', text: 'I keep one screen on every night, just in case someone comes back. Somebody promised me once. Anyway! Blockdeep Caverns is first. Go stand by its cabinet!' },
    ],
  },
  blockdeep_in: {
    title: 'Blockdeep Caverns',
    slides: [
      { img: 'a2', text: 'Blockdeep Caverns: a world made of blocks. Dig through stone, grab ore and cubes, and find the 3 Pixel Keys that open the Warden\'s gate.' },
      { img: 'a2', who: 'Tokens', text: 'Cubes are great for crafting at my Workbench. Tickets buy prizes. Stick together and pick each other up!' },
    ],
  },
  blockdeep_win: {
    title: 'Memory Shard 1',
    slides: [
      { img: 'memory', text: 'The Warden crumbles, and a glowing shard floats up. Inside it is a memory: a kid in a red cap, standing on a stool to reach Tokens\' joystick.' },
      { img: 'memory', who: 'Kid', text: '"Tomorrow I\'m beating the high score, Tokens. Leave your screen on for me. Promise?"' },
      { img: 'a1', who: 'Tokens', text: 'Milo. His name was Milo. He never came back for that high score. …That\'s okay! The Neon Rail Grand Prix is open. Go race!' },
    ],
  },
  rail_in: {
    title: 'Neon Rail Grand Prix',
    slides: [
      { img: 'a3', text: 'The Neon Rail Grand Prix: 3 laps of hoverboard racing between giant arcade machines. Hit the boost pads and zap whoever is ahead!' },
      { img: 'a3', who: 'Tokens', text: 'Win a spot on the podium and the Grand Prix gives up its Memory Shard. Everyone else in the race is a computer, unless your friends join in!' },
    ],
  },
  rail_win: {
    title: 'Memory Shard 2',
    slides: [
      { img: 'memory', text: 'The second shard shows Milo at the kitchen table at night, drawing levels in a notebook. On the cover he wrote: MY OWN GAME. DON\'T TOUCH.' },
      { img: 'memory', who: 'Milo', text: '"When I finish it, Tokens can live in it. And nobody will ever turn it off."' },
      { img: 'a4', who: 'Tokens', text: 'The Glitch Tide is getting closer to the arcade. With two shards I can power the Restore Beacon. Meet me at the last cabinet. Bring everybody.' },
    ],
  },
  tide_in: {
    title: 'The Glitch Tide',
    slides: [
      { img: 'a4', text: 'The Pixel Meadow, the last world before the arcade itself. The Glitch Tide is coming in waves.' },
      { img: 'a4', who: 'Tokens', text: 'Protect the Restore Beacon! Press Use to build block barricades with your cubes. Hold the line for 5 waves!' },
    ],
  },
  tide_win: {
    title: 'The Lonely Game',
    slides: [
      { img: 'glitch', text: 'The Glitch Heart cracks open. There is no monster inside. Just a tiny unfinished level, a stool, a joystick, and a title screen that says: MILO\'S GAME v0.1.' },
      { img: 'glitch', who: 'Glitch Heart', text: '"He… drew me… and then he grew up. Nobody… finished… me. I just wanted… somebody… to play."' },
      { img: 'a1', who: 'Tokens', text: 'So you were waiting too. You didn\'t have to eat the other worlds, little one. You could have just knocked.' },
      { img: 'a1', who: 'Tokens', text: 'Milo is still out there somewhere, all grown up. Let\'s find him. Let\'s bring him home to finish his game.' },
      { img: 'a4', text: 'End of Chapter 1. Chapter 2, The Long Way Home, is coming. Keep decorating the arcade and racing in the Grand Prix until then!' },
    ],
  },
};

/** What Tokens says when you talk to him, by how far the story has got. */
export function tokensLine(shards: number, n: number): string {
  const lines = shards === 0
    ? ['Blockdeep Caverns is the cabinet with the blocks. Gather by it and press Use!', 'Cubes from Blockdeep make upgrades at the Workbench on the right.', 'Thirty years is a long time to keep a screen on. Worth it, though. You came!']
    : shards === 1
      ? ['The Neon Rail Grand Prix is open! Finish in the top 3 for the next shard.', 'Spend your tickets at the Prize Counter. The arcade could use some love.', 'Milo always picked the red hoverboard. Always.']
      : shards === 2
        ? ['The Glitch Tide cabinet is awake. That is where it all ends. Or starts.', 'Build barricades with cubes in the Glitch Tide. Use, while standing still.', 'I wonder what Milo looks like now. Does he still wear the red cap?']
        : ['You saved Arcadia. Well, Chapter 1 of it. The Grand Prix is always open!', 'The little Glitch Heart lives in the fountain now. It likes the bubbles.', 'Every prize you buy makes this place feel like home again.'];
  return lines[n % lines.length];
}

export const BOT_NAMES = ['Byte', 'Pixel Pete', 'Zippy', 'Glimmer', 'Turbo Tess', 'Chip', 'Neon Ned', 'Volt'];

// ---------- the save (kept on the host's device) ----------

export interface Progress {
  shards: number;
  tickets: number;
  cubes: number;
  prizes: string[];
  up: Record<Upgrade['id'], number>;
  seen: string[];
  bestPlace: number;
  bestLap: number;
  tideBest: number;
}

export const newProgress = (): Progress => ({
  shards: 0, tickets: 0, cubes: 0, prizes: [], up: { power: 0, heart: 0, speed: 0, board: 0, walls: 0 }, seen: [], bestPlace: 0, bestLap: 0, tideBest: 0,
});

export function upgradeCost(u: Upgrade, level: number) {
  return { cubes: u.cubes[level] ?? Infinity, tickets: u.tickets[level] ?? Infinity };
}

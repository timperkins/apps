// Everything about who you fight, where, and what you win. Change names and numbers here.
import type { Look } from './models';
import { THEMES, type Theme } from './places';
import type { UpgradeId } from './save';

export const MASTER = 'Master Oro';
export const BOSS_NAME = 'Chambu';

export type Foe = 'trainer' | 'guard' | 'shooter' | 'brute' | 'drone';
export type Move = 'combo' | 'slam' | 'fan' | 'charge' | 'adds' | 'rings' | 'blink' | 'meteors' | 'whirl' | 'roar';

export interface BossDef {
  name: string;
  look: Look;
  blade: string;
  hp: number;
  moves: Move[];
  /** 0 is easiest. Bosses with more do everything sooner and faster. */
  level: number;
  gun?: boolean;
  double?: boolean;
  /** A blade for every other hand. The third and fourth come out at half health. */
  blades?: string[];
  /** What the boss says at half health. */
  rage?: string;
  /** Carries a gun in the other hand. */
  pistol?: string;
  line: string;
}

export interface GroundDef {
  title: string;
  sub: string;
  theme: Theme;
  width: number;
  rooms: { len: number; waves: Foe[][] }[];
  /** Which gates are metal walls that need cutting. */
  metal?: boolean[];
  /** How much tougher the normal robots are. */
  tough: number;
  boss?: BossDef;
  end: 'ship' | 'chest' | 'none';
  goal: string;
}

export const VALLEY: GroundDef = {
  title: 'Get to your ship!',
  sub: 'Robots are attacking the valley',
  theme: { ...THEMES.valley, specks: '#ffb070', speckRise: 0.5 },
  width: 15,
  tough: 1,
  rooms: [
    { len: 20, waves: [['guard', 'guard'], ['guard', 'guard']] },
    { len: 20, waves: [['shooter', 'guard'], ['shooter', 'guard', 'guard']] },
    { len: 22, waves: [['brute', 'guard']] },
  ],
  end: 'ship',
  goal: 'Get in your spaceship!',
};

export const RAIDERS = [
  { name: 'Iron Shark', hp: 45 },
  { name: 'Rust Bucket', hp: 65 },
  { name: 'Night Hammer', hp: 85 },
];

/** The words that float away before a new game. */
export const CRAWL = {
  before: 'Somewhere among the stars, long before you were born...',
  title: 'Destroy <em>or</em> Destruction',
  chapter: 'The boy from the valley',
  lines: [
    `It is a dark time. ${BOSS_NAME} flies from star to star in his giant ship, and nobody can stop him.`,
    'His three captains rob every ship they meet. The worst is General Greevax, a machine with four arms, who keeps the lightsabers of everyone he beats.',
    `But in a quiet valley, old ${MASTER} has found a young boy with a wooden stick and a brave heart.`,
    'If the boy can learn to defend himself, there may still be hope for the galaxy...',
  ],
};

/** Chambu's three captains, one on each ship you raid. */
export const CAPTAINS: BossDef[] = [
  {
    name: 'General Greevax', blade: '#4a9dff', blades: ['#5aff5a', '#4a9dff', '#5aff5a'], hp: 80, moves: ['combo', 'whirl', 'slam'], level: -3,
    look: { kind: 'cyborg', scale: 1.3, main: '#b8af9a', dark: '#2b2d33', trim: '#8f949c', eye: '#ffc21e', bulk: 1.12, cape: '#2a2a2e' },
    line: 'Another lightsaber for my collection!',
    rage: 'You are good. But can you fight four?',
  },
  {
    name: 'Rokk Vane', blade: '#ffc83c', pistol: '#ff7a3c', hp: 100, moves: ['fan', 'slam', 'charge', 'combo'], level: -2,
    look: { kind: 'human', scale: 1.14, main: '#4a4a44', dark: '#2a2825', trim: '#8a4a2a', eye: '#ff7a3c', armor: true, bulk: 1.12, helmet: '#5f6b5c', cape: '#4a3a28' },
    line: 'Chambu pays well for heroes like you.',
    rage: 'Time to use the jetpack!',
  },
  {
    name: 'Zarr', blade: '#ff1e1e', double: true, hp: 125, moves: ['combo', 'charge', 'slam', 'rings'], level: -1,
    look: { kind: 'human', scale: 1.14, main: '#17161a', dark: '#0e0d10', trim: '#2a282e', skin: '#a5201a', marks: '#0b0809', thorns: true, eye: '#ffb01e', bulk: 1.04, cape: '#121114' },
    line: 'At last. A real fight.',
    rage: 'Enough. Now I stop playing.',
  },
];

export const RAIDS: GroundDef[] = [
  {
    title: 'Raid the Iron Shark', sub: 'Find the captain', theme: THEMES.shark, width: 14, tough: 1.1,
    rooms: [
      { len: 17, waves: [['guard', 'guard'], ['shooter', 'guard']] },
      { len: 19, waves: [['shooter', 'shooter', 'guard']] },
      { len: 26, waves: [] },
    ],
    boss: CAPTAINS[0], end: 'chest', goal: 'Open the treasure chest!',
  },
  {
    title: 'Raid the Rust Bucket', sub: 'Find the captain', theme: THEMES.rust, width: 14, tough: 1.25,
    rooms: [
      { len: 17, waves: [['drone', 'drone', 'guard'], ['guard', 'guard', 'shooter']] },
      { len: 20, waves: [['brute', 'shooter']] },
      { len: 26, waves: [] },
    ],
    boss: CAPTAINS[1], end: 'chest', goal: 'Open the treasure chest!',
  },
  {
    title: 'Raid the Night Hammer', sub: 'Find the captain', theme: THEMES.night, width: 14, tough: 1.4,
    rooms: [
      { len: 17, waves: [['guard', 'guard', 'shooter']] },
      { len: 20, waves: [['drone', 'drone', 'drone'], ['brute', 'guard']] },
      { len: 26, waves: [] },
    ],
    boss: CAPTAINS[2], end: 'chest', goal: 'Open the treasure chest!',
  },
];

/** The same ship again later on, with a captain who has kept training too. */
export function raidAgain(n: number, planets: number): GroundDef {
  const d = RAIDS[n];
  const c = d.boss!;
  return { ...d, tough: d.tough * (1.4 + planets * 0.25), boss: { ...c, hp: Math.round(c.hp * (1.7 + planets * 0.38)), level: c.level + 3 + planets * 0.7 } };
}

export const GIANT: GroundDef = {
  title: 'The giant ship', sub: `Fight your way to ${BOSS_NAME}`, theme: { ...THEMES.giant, specks: '#ff8a5a', speckRise: 0.4 }, width: 16, tough: 1.5,
  rooms: [
    { len: 18, waves: [['guard', 'guard', 'shooter'], ['guard', 'guard', 'guard']] },
    { len: 18, waves: [['drone', 'drone', 'shooter'], ['shooter', 'shooter', 'guard']] },
    { len: 20, waves: [['brute', 'guard', 'guard'], ['brute', 'brute']] },
    { len: 26, waves: [] },
  ],
  boss: {
    name: BOSS_NAME, blade: '#ff2a2a', hp: 130, moves: ['combo', 'fan', 'slam'], level: 0, gun: true,
    look: { kind: 'human', scale: 1.22, main: '#26202c', dark: '#17141c', trim: '#4a4653', eye: '#ff3a2e', armor: true, bulk: 1.12, cape: '#5e1420', hood: '#1f1a26', horns: 2 },
    line: 'So, the boy from the valley has a lightsaber. So do I!',
  },
  end: 'none',
  goal: '',
};

export interface Planet {
  name: string;
  colors: [string, string, string];
  ring?: string;
  theme: Theme;
  boss: BossDef;
  prize: { name: string; text: string };
}

const outdoor = (t: Partial<Theme>): Theme => ({ ...THEMES.valley, ...t });
const boss = (n: number, name: string, blade: string, moves: Move[], look: Partial<Look>, line: string, double = false): BossDef => ({
  name, blade, moves, line, double,
  level: n + 1,
  hp: Math.round(150 * (1 + n * 0.36)),
  look: { kind: 'human', scale: 1.2 + n * 0.022, main: '#333', dark: '#1c1a20', trim: '#777', eye: blade, armor: true, bulk: 1.12, hood: '#222', ...look },
});

export const PLANETS: Planet[] = [
  {
    name: 'Dustara', colors: ['#d8a25e', '#9c5f34', '#ffcf8f'],
    theme: outdoor({ floor: '#c89a62', floor2: '#ad7f4a', wall: '#a8683c', skyTop: '#4d7fae', skyLow: '#f5d09a', fog: '#e0b682', props: ['rock', 'spire', 'rock'], propColor: '#b0693a', accent: '#ffb03c', ambient: '#a8bada', ambientLow: '#8a5a36', specks: '#ffe2b0', speckRise: 0.1 }),
    boss: boss(0, 'Duneclaw', '#ffb02e', ['combo', 'slam'], { main: '#8a6238', dark: '#4a3420', trim: '#c79a56', hood: '#7a5230', cape: '#b8894e', horns: 2 }, 'You walk on my sand. Now you fight me!'),
    prize: { name: 'Long Blade', text: 'Your lightsaber gets longer, so you hit from farther away.' },
  },
  {
    name: 'Glacius', colors: ['#d4ecf7', '#7fb2d6', '#b8e8ff'], ring: '#d8f2ff',
    theme: outdoor({ floor: '#dce8f0', floor2: '#b4cbdc', wall: '#8fa9bf', skyTop: '#3a5f94', skyLow: '#cfe6f5', fog: '#bcd5e6', sun: '#fff4e0', sunPower: 2.1, props: ['ice', 'pine', 'ice'], propColor: '#9fd4ee', accent: '#6cd8ff', ambient: '#a9c6e8', ambientLow: '#6a7f96', specks: '#ffffff', speckRise: -1.4 }),
    boss: boss(1, 'Frostbane', '#8fe6ff', ['combo', 'fan', 'charge'], { main: '#7f9bb5', dark: '#3b4c60', trim: '#cfe2ee', hood: '#5d7a94', cape: '#dbeaf4', spikes: '#bfeaff' }, 'It is cold here. Too cold for you!'),
    prize: { name: 'Power Crystal', text: 'Every hit with your lightsaber is stronger.' },
  },
  {
    name: 'Emberon', colors: ['#5a2a22', '#ff6a2a', '#ff8a4a'],
    theme: outdoor({ floor: '#4a3834', floor2: '#2e2220', wall: '#3a2a28', skyTop: '#2b1420', skyLow: '#e8562a', fog: '#8a3a28', sun: '#ffb27a', props: ['spire', 'rock', 'spire'], propColor: '#4a302c', accent: '#ff6a1e', ambient: '#c08070', ambientLow: '#6a2414', specks: '#ffa040', speckRise: 1.3 }),
    boss: boss(2, 'Cinderax', '#ff7a1e', ['combo', 'slam', 'meteors'], { main: '#5a241a', dark: '#2a1310', trim: '#d8602a', hood: '#3a1812', horns: 4, cape: '#8a2a12' }, 'I will turn you into ash!'),
    prize: { name: 'Fire Blade', text: 'Your lightsaber sets enemies on fire, and they keep burning.' },
  },
  {
    name: 'Verdantis', colors: ['#3f8a4a', '#1f5a3c', '#8affa0'],
    theme: outdoor({ floor: '#4f6a3a', floor2: '#3a522c', wall: '#4a5440', skyTop: '#2a6a72', skyLow: '#d8e8a0', fog: '#8fb07a', props: ['palm', 'mushroom', 'palm', 'rock'], propColor: '#3f7a3c', accent: '#9aff5a', ambient: '#a0c8a8', ambientLow: '#34482a', specks: '#e0ff9a', speckRise: 0.25 }),
    boss: boss(3, 'Thornmaw', '#7dff4a', ['combo', 'charge', 'adds'], { main: '#34502c', dark: '#1e2f1c', trim: '#7a8a3c', hood: '#2a4224', spikes: '#a8b85a', cape: '#3f6a30' }, 'The jungle is mine, and so are you!'),
    prize: { name: 'Spin Strike', text: 'Your third hit is now a big spin that hits everyone around you.' },
  },
  {
    name: 'Tempestra', colors: ['#5f6fa0', '#c8d4f0', '#b8c8ff'], ring: '#a8b4e8',
    theme: outdoor({ floor: '#5a6478', floor2: '#454e60', wall: '#4c5468', skyTop: '#161c38', skyLow: '#7a86b0', fog: '#5a6488', sun: '#cfdcff', sunPower: 2.1, props: ['spire', 'rock', 'crystal'], propColor: '#66749c', accent: '#8fb0ff', ambient: '#94a4d4', ambientLow: '#30364c', specks: '#b8ccff', speckRise: -4 }),
    boss: boss(4, 'Voltarrok', '#a8b8ff', ['combo', 'meteors', 'fan'], { main: '#3c4670', dark: '#1e2238', trim: '#a8b8e8', hood: '#2a3052', horns: 2, spikes: '#c8d8ff', cape: '#2c3664' }, 'Do you hear the thunder? That is me!'),
    prize: { name: 'Blade Wave', text: 'Swing, and a wave of light flies out and hits things far away.' },
  },
  {
    name: 'Toxara', colors: ['#7a8a2a', '#4a2a5a', '#d0ff5a'],
    theme: outdoor({ floor: '#4c5230', floor2: '#383c26', wall: '#4a3a52', skyTop: '#2c1838', skyLow: '#a8b84a', fog: '#6a7040', sun: '#f0ffb0', sunPower: 2.1, props: ['mushroom', 'mushroom', 'rock'], propColor: '#8a4a98', accent: '#c8ff3a', ambient: '#a0a87a', ambientLow: '#3a2a44', specks: '#d8ff6a', speckRise: 0.6 }),
    boss: boss(5, 'Venomira', '#c8ff2e', ['combo', 'rings', 'adds'], { main: '#4a2a5a', dark: '#24162c', trim: '#a0b83a', hood: '#38204a', cape: '#6a7a22', crown: '#c8ff2e' }, 'One drop of my swamp and you are finished!', true),
    prize: { name: 'Ice Blade', text: 'Your lightsaber freezes enemies a bit, so they move slowly.' },
  },
  {
    name: 'Ferrox', colors: ['#8a8f9a', '#4a4e5a', '#ffcf8a'],
    theme: outdoor({ floor: '#686b74', floor2: '#50535c', wall: '#5c5f6a', skyTop: '#2a2c38', skyLow: '#d8966a', fog: '#8a7a78', sun: '#ffd8b0', props: ['metal', 'rock', 'pipe'], propColor: '#7a7f8c', accent: '#ffa03c', ambient: '#a8aab8', ambientLow: '#4a4040', specks: '#ffc080', speckRise: 0.8 }),
    boss: boss(6, 'Ironjaw', '#ff9a3c', ['slam', 'rings', 'charge', 'combo'], { kind: 'robot', main: '#9a9fac', dark: '#3a3c46', trim: '#c2782d', bulk: 1.35, spikes: '#c8ccd6' }, 'METAL IS STRONGER THAN YOU.'),
    prize: { name: 'Double Blade', text: 'A second blade! You hit all around you, and harder.' },
  },
  {
    name: 'Umbra', colors: ['#2a2438', '#5a4a80', '#a07aff'], ring: '#6a5aa0',
    theme: outdoor({ floor: '#3a3448', floor2: '#2a2636', wall: '#352e44', skyTop: '#0c0a18', skyLow: '#5a4488', fog: '#342a4c', sun: '#cdbcff', sunPower: 2.2, props: ['spire', 'crystal', 'spire'], propColor: '#5a4a7a', accent: '#a07aff', ambient: '#8a7cc0', ambientLow: '#241c38', specks: '#c0a0ff', speckRise: 0.3 }),
    boss: boss(7, 'Shadewing', '#a05aff', ['blink', 'combo', 'fan'], { main: '#241e34', dark: '#14101e', trim: '#4a3c70', hood: '#181226', cape: '#2e2050', horns: 2 }, 'You cannot hit what you cannot see.'),
    prize: { name: 'Lightning Blade', text: 'Lightning jumps from the enemy you hit to the others.' },
  },
  {
    name: 'Prismar', colors: ['#e0a8f0', '#6ae0e0', '#ffc8ff'], ring: '#a8fff0',
    theme: outdoor({ floor: '#6a5a88', floor2: '#544a72', wall: '#6a5480', skyTop: '#2a2a6a', skyLow: '#f0a8d8', fog: '#a880b8', sun: '#fff0ff', props: ['crystal', 'crystal', 'rock'], propColor: '#e07ae8', accent: '#6affea', ambient: '#c0a8e8', ambientLow: '#4a3a6a', specks: '#ffd0ff', speckRise: 0.3 }),
    boss: boss(8, 'Crystalon', '#ff7af0', ['rings', 'meteors', 'combo', 'slam'], { main: '#7a5a9a', dark: '#3a2c50', trim: '#d0b0f0', hood: '#5a3f7a', spikes: '#a8fff0', crown: '#ffc8ff' }, 'I am harder than diamond!', true),
    prize: { name: 'Life Blade', text: 'A perfect block gives you a heart back.' },
  },
  {
    name: 'The Black Star', colors: ['#141018', '#ff4a2a', '#ff6a3c'], ring: '#ff8a4a',
    theme: outdoor({ floor: '#2e2a34', floor2: '#201d26', wall: '#28242e', skyTop: '#050408', skyLow: '#8a2418', fog: '#3a1a1a', sun: '#ffd0b0', sunPower: 2.4, props: ['spire', 'crystal', 'spire'], propColor: '#7a2a24', accent: '#ff3a1e', ambient: '#a08890', ambientLow: '#4a1812', specks: '#ff7a3a', speckRise: 1 }),
    boss: boss(9, 'Emperor Nox', '#ff1e3c', ['combo', 'slam', 'blink', 'rings', 'fan', 'meteors', 'charge'], { scale: 1.5, main: '#1c1820', dark: '#0e0c12', trim: '#8a6a2e', hood: '#141018', cape: '#7a0c18', crown: '#ffc247', horns: 4, spikes: '#c79a3c' }, 'Nine bosses fell. I will not.', true),
    prize: { name: 'Star Blade', text: 'The strongest lightsaber there is. It shines in every color!' },
  },
];

export function planetLevel(n: number): GroundDef {
  const p = PLANETS[n];
  const packs: Foe[][] = [
    ['guard', 'guard', 'shooter'], ['shooter', 'shooter', 'guard'], ['drone', 'drone', 'guard'], ['brute', 'guard'],
    ['drone', 'shooter', 'guard', 'guard'], ['brute', 'shooter', 'drone'], ['guard', 'guard', 'guard', 'shooter'], ['brute', 'brute'],
  ];
  const pick = (i: number) => packs[Math.min(packs.length - 1, i + (n >> 1))];
  return {
    title: p.name,
    sub: `${p.boss.name} is waiting`,
    theme: p.theme,
    width: 16,
    tough: 1.6 * (1 + n * 0.24),
    rooms: [
      { len: 18, waves: [pick(0), pick(1)] },
      { len: 18, waves: n % 2 ? [pick(2), pick(0)] : [pick(3)] },
      { len: 27, waves: [] },
    ],
    metal: [true, true],
    boss: p.boss,
    end: 'none',
    goal: '',
  };
}

export const UPGRADES: Record<UpgradeId, { name: string; text: string; icon: 'heart' | 'hit' | 'block' | 'ship' }> = {
  heart: { name: 'Big Heart', text: 'Two more hearts.', icon: 'heart' },
  saber: { name: 'Hot Blade', text: 'Your lightsaber hits harder.', icon: 'hit' },
  guard: { name: 'Strong Guard', text: 'You can block a lot more, and perfect blocks are easier.', icon: 'block' },
  ship: { name: 'Super Lasers', text: 'Your spaceship shoots harder and is tougher.', icon: 'ship' },
};

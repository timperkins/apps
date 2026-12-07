// Booty Man: everything that is a list of things (places, enemies, bosses, gear, buffs, cutscenes).

export type Hero = 'owen' | 'remy';
export const HERO_NAME: Record<Hero, string> = { owen: 'Owen', remy: 'Remy' };

/** Tiles you travel before the Dark Wizard's tower (Tim first said 1,000, then "250 tiles"). */
export const GOAL = 250;
export const WORLD_END = 285;
/** A boss arena sits this many tiles past the start of its place. */
export const ARENA_OFF = 12;

export type Biome = 'meadow' | 'shroom' | 'woods' | 'dunes' | 'frost' | 'lava' | 'shadow' | 'cloud';

export interface Place {
  name: string;
  at: number; // tile where it starts
  biome: Biome;
  /** A boss fight at this place (index into BOSSES). */
  boss?: number;
}

export const PLACES: Place[] = [
  { name: 'Pebble Village', at: 0, biome: 'meadow' },
  { name: 'Buttercup Fields', at: 12, biome: 'meadow' },
  { name: 'Mushroom Hollow', at: 35, biome: 'shroom' },
  { name: 'Whisper Woods', at: 55, biome: 'woods' },
  { name: 'Troll Bridge', at: 72, biome: 'woods', boss: 0 },
  { name: 'Sunbaked Dunes', at: 97, biome: 'dunes' },
  { name: 'Crab Cove', at: 118, biome: 'dunes', boss: 1 },
  { name: 'Frosty Peaks', at: 142, biome: 'frost' },
  { name: 'Igloo Hill', at: 163, biome: 'frost', boss: 2 },
  { name: 'Lava Lands', at: 187, biome: 'lava' },
  { name: "Drake's Nest", at: 204, biome: 'lava', boss: 3 },
  { name: 'Shadow Gate', at: 228, biome: 'shadow' },
  { name: "Dark Wizard's Tower", at: GOAL, biome: 'shadow', boss: 4 },
];

export function placeIndexAt(p: number): number {
  let i = 0;
  for (let k = 0; k < PLACES.length; k++) if (p >= PLACES[k].at) i = k;
  return i;
}

export const BIOME_COLORS: Record<Biome, { a: string; b: string; road: string; wall: string; wallSide: string; wallSide2: string; sky: string }> = {
  meadow: { a: '#7cc65a', b: '#72bd52', road: '#d9bf8a', wall: '#5f9a3e', wallSide: '#7a5a38', wallSide2: '#5e4329', sky: '#9fd8ff' },
  shroom: { a: '#6aa860', b: '#5f9e57', road: '#c7a77c', wall: '#5a7f48', wallSide: '#6b4c39', wallSide2: '#523a2b', sky: '#b9a8e8' },
  woods: { a: '#4e9447', b: '#468a40', road: '#b89a6c', wall: '#2f6a34', wallSide: '#5a4430', wallSide2: '#433222', sky: '#7fb8a4' },
  dunes: { a: '#ecd28e', b: '#e4c883', road: '#d2ae6b', wall: '#d4ac63', wallSide: '#b8864a', wallSide2: '#966a38', sky: '#ffd99a' },
  frost: { a: '#e8f2fa', b: '#dde9f4', road: '#b9cadb', wall: '#c9dbea', wallSide: '#8fa7bf', wallSide2: '#7189a2', sky: '#c8e4ff' },
  lava: { a: '#5a4a48', b: '#52423f', road: '#7a6660', wall: '#3a2d2c', wallSide: '#2c201f', wallSide2: '#201716', sky: '#4a2420' },
  shadow: { a: '#4a4368', b: '#433c60', road: '#6c6290', wall: '#2c2648', wallSide: '#211c38', wallSide2: '#18142a', sky: '#1d1830' },
  cloud: { a: '#fbfdff', b: '#eef5ff', road: '#e2ecff', wall: '#ffffff', wallSide: '#c9d8f2', wallSide2: '#b4c6e8', sky: '#7cc4ff' },
};

// ---------- enemies ----------

export type EnemyShape = 'slime' | 'shroom' | 'bat' | 'goblin' | 'crab' | 'cactus' | 'bunny' | 'wisp' | 'imp' | 'shade';
export type Behavior = 'chase' | 'hop' | 'swoop' | 'shoot';

export interface EnemyDef {
  id: string;
  name: string;
  shape: EnemyShape;
  hp: number;
  speed: number; // tiles per second
  size: number; // radius in tiles
  color: string;
  color2: string;
  behavior: Behavior;
  sparkles: number;
}

export const ENEMIES: Record<string, EnemyDef> = {
  slime: { id: 'slime', name: 'Goo Slime', shape: 'slime', hp: 4, speed: 1.5, size: 0.35, color: '#6fdc6a', color2: '#3f9a3a', behavior: 'hop', sparkles: 1 },
  bee: { id: 'bee', name: 'Buzzy Bat', shape: 'bat', hp: 3, speed: 2.6, size: 0.3, color: '#7a5aa8', color2: '#4a3570', behavior: 'swoop', sparkles: 1 },
  shroom: { id: 'shroom', name: 'Grumpy Shroom', shape: 'shroom', hp: 6, speed: 1.3, size: 0.38, color: '#e2453a', color2: '#f6e9d4', behavior: 'chase', sparkles: 1 },
  spore: { id: 'spore', name: 'Spore Puffer', shape: 'shroom', hp: 5, speed: 0.9, size: 0.36, color: '#a067d8', color2: '#efe2ff', behavior: 'shoot', sparkles: 2 },
  goblin: { id: 'goblin', name: 'Sneaky Goblin', shape: 'goblin', hp: 8, speed: 2.0, size: 0.38, color: '#7fae3c', color2: '#6b4424', behavior: 'chase', sparkles: 2 },
  owl: { id: 'owl', name: 'Night Bat', shape: 'bat', hp: 5, speed: 2.8, size: 0.32, color: '#3c3550', color2: '#ffcf3a', behavior: 'swoop', sparkles: 2 },
  cactus: { id: 'cactus', name: 'Cactus Creeper', shape: 'cactus', hp: 10, speed: 1.2, size: 0.4, color: '#4fa04a', color2: '#ff7fb0', behavior: 'shoot', sparkles: 2 },
  crab: { id: 'crab', name: 'Sand Snapper', shape: 'crab', hp: 9, speed: 2.1, size: 0.4, color: '#e2683a', color2: '#ffe0c0', behavior: 'chase', sparkles: 2 },
  bunny: { id: 'bunny', name: 'Grumpy Snow Bunny', shape: 'bunny', hp: 9, speed: 2.2, size: 0.34, color: '#ffffff', color2: '#ff9ab8', behavior: 'hop', sparkles: 2 },
  frostwisp: { id: 'frostwisp', name: 'Frost Wisp', shape: 'wisp', hp: 8, speed: 1.6, size: 0.32, color: '#8fe0ff', color2: '#e8fbff', behavior: 'shoot', sparkles: 3 },
  imp: { id: 'imp', name: 'Fire Imp', shape: 'imp', hp: 12, speed: 2.3, size: 0.36, color: '#ff6a2a', color2: '#ffd23f', behavior: 'chase', sparkles: 3 },
  magma: { id: 'magma', name: 'Magma Blob', shape: 'slime', hp: 14, speed: 1.4, size: 0.42, color: '#ff8a3a', color2: '#a8321a', behavior: 'hop', sparkles: 3 },
  shade: { id: 'shade', name: 'Shadow Shade', shape: 'shade', hp: 14, speed: 2.1, size: 0.38, color: '#3a2a5a', color2: '#c27aff', behavior: 'chase', sparkles: 3 },
  darkwisp: { id: 'darkwisp', name: 'Dark Wisp', shape: 'wisp', hp: 12, speed: 1.7, size: 0.34, color: '#9a5aff', color2: '#f0d8ff', behavior: 'shoot', sparkles: 3 },
};

export const BIOME_ENEMIES: Record<Biome, string[]> = {
  meadow: ['slime', 'slime', 'bee'],
  shroom: ['shroom', 'spore', 'slime', 'bee'],
  woods: ['goblin', 'owl', 'shroom'],
  dunes: ['crab', 'cactus', 'goblin'],
  frost: ['bunny', 'frostwisp', 'owl'],
  lava: ['imp', 'magma', 'goblin'],
  shadow: ['shade', 'darkwisp', 'imp'],
  cloud: ['bee'],
};

// ---------- bosses ----------

export type BossKind = 'troll' | 'crab' | 'golem' | 'drake' | 'wizard';
export interface BossDef {
  kind: BossKind;
  name: string;
  title: string;
  hp: number;
  size: number;
  sparkles: number;
}

// Attacks are kept gentle; Tim's later page asked for bosses with 3x health, so each hp below is tripled.
const BOSS_HP_X = 3;
export const BOSSES: BossDef[] = [
  { kind: 'troll', name: 'Big Bonk', title: 'the Bridge Troll', hp: 90 * BOSS_HP_X, size: 0.9, sparkles: 25 },
  { kind: 'crab', name: 'Queen Scuttle', title: 'the Giant Crab', hp: 120 * BOSS_HP_X, size: 0.95, sparkles: 30 },
  { kind: 'golem', name: 'Grumble', title: 'the Ice Golem', hp: 150 * BOSS_HP_X, size: 1.0, sparkles: 35 },
  { kind: 'drake', name: 'Ember', title: 'the Fire Drake', hp: 170 * BOSS_HP_X, size: 1.0, sparkles: 40 },
  { kind: 'wizard', name: 'The Dark Wizard', title: 'thief of the magical boot', hp: 300 * BOSS_HP_X, size: 0.85, sparkles: 100 },
];

// ---------- gear (found at secret locations) ----------

export interface Gear {
  id: string;
  hero: Hero;
  name: string;
  desc: string;
  icon: string;
}

export const GEAR: Gear[] = [
  { id: 'owen-sparkle', hero: 'owen', name: "Owen's Sparkle Wand", desc: 'Shoots 2 sparkles at once.', icon: '✨' },
  { id: 'remy-zap', hero: 'remy', name: "Remy's Zap Wand", desc: 'Zaps hit harder and fly faster.', icon: '⚡' },
  { id: 'owen-shorts', hero: 'owen', name: "Owen's Turbo Shorts", desc: 'Owen runs a lot faster.', icon: '🩳' },
  { id: 'remy-specs', hero: 'remy', name: "Remy's Laser Specs", desc: "Remy's shots go through enemies.", icon: '🕶️' },
  { id: 'owen-cape', hero: 'owen', name: "Owen's Hero Cape", desc: 'Owen gets 2 more hearts.', icon: '🦸' },
  { id: 'remy-cape', hero: 'remy', name: "Remy's Hero Cape", desc: 'Remy gets 2 more hearts.', icon: '🦸' },
  { id: 'owen-star', hero: 'owen', name: "Owen's Star Wand", desc: 'Shoots 3 stars in a fan, and bonks harder.', icon: '⭐' },
  { id: 'remy-comet', hero: 'remy', name: "Remy's Comet Wand", desc: 'Huge comet shots and a stronger bonk.', icon: '☄️' },
];

/** Tim's page: once you beat the Destruction Dozen, a chest appears with these. They're saved, so a hero who wasn't
 *  playing gets theirs the next time they play. */
export const CHEST_GEAR: Gear[] = [
  { id: 'owen-scythes', hero: 'owen', name: "Owen's Magical Scythes", desc: 'Two glowing scythes: bonks spin all the way round you and hit a full heart.', icon: '🌙' },
  { id: 'remy-sword', hero: 'remy', name: "Remy's Magical Sword", desc: 'A long sword slash that hits a full heart and sends a magic wave flying.', icon: '🗡️' },
];
export const ALL_GEAR: Gear[] = [...GEAR, ...CHEST_GEAR];

/** Where the secret buttons are hidden: off the road, usually behind trees. */
export const SECRETS: { gear: string; p: number; side: number }[] = [
  { gear: 'owen-sparkle', p: 24, side: 1 },
  { gear: 'remy-zap', p: 46, side: -1 },
  { gear: 'owen-shorts', p: 64, side: -1 },
  { gear: 'remy-specs', p: 108, side: 1 },
  { gear: 'owen-cape', p: 151, side: -1 },
  { gear: 'remy-cape', p: 158, side: 1 },
  { gear: 'owen-star', p: 196, side: 1 },
  { gear: 'remy-comet', p: 238, side: -1 },
];

// ---------- buffs lying on the ground (Tim's page: "have buffs on the ground") ----------

export type GroundBuffId = 'zoom' | 'mighty' | 'rapid' | 'bubble' | 'magic' | 'apple';
export interface GroundBuff {
  id: GroundBuffId;
  name: string;
  icon: string;
  color: string;
  /** Seconds it lasts; 0 means it works straight away. */
  secs: number;
  desc: string;
}
export const GROUND_BUFFS: Record<GroundBuffId, GroundBuff> = {
  zoom: { id: 'zoom', name: 'Zoom Juice', icon: '⚡', color: '#ffe14a', secs: 20, desc: 'Run super fast' },
  mighty: { id: 'mighty', name: 'Mighty Mushroom', icon: '💪', color: '#ff6a5a', secs: 20, desc: 'Hits do double damage' },
  rapid: { id: 'rapid', name: 'Rapid Fire', icon: '🔥', color: '#ff9a3a', secs: 20, desc: 'Shoot twice as fast' },
  bubble: { id: 'bubble', name: 'Bubble', icon: '🫧', color: '#8fe0ff', secs: 0, desc: 'A bubble blocks the next hit' },
  magic: { id: 'magic', name: 'Magic Potion', icon: '🔮', color: '#b07aff', secs: 0, desc: 'MP full: wizard ready!' },
  apple: { id: 'apple', name: 'Golden Apple', icon: '🍎', color: '#ffcf3a', secs: 0, desc: 'All hearts back' },
};
/** A ground buff comes back this long after you take it. */
export const GROUND_BUFF_BACK = 60;

// ---------- detours and shortcuts (Tim's page: "make the world not as straight forward") ----------

/** A rock wall right across the valley. Go around it on the long detour path on `side`, or bonk through the
 *  cracked boulders (the shortcut) on the other side of the road. */
export interface Detour {
  p: number;
  side: number;
  /** A dead-end branch off the detour path, with the secret blue button at the end. */
  blue?: boolean;
}
export const DETOURS: Detour[] = [
  { p: 29, side: -1 },
  { p: 50, side: 1 },
  { p: 112, side: 1, blue: true },
  { p: 243, side: -1 },
];
/** Hits it takes to break one cracked boulder. */
export const BOULDER_HP = 4;

// ---------- the Destruction Dozen (Tim's page) ----------

export type DozenLook = 'brute' | 'knight' | 'robot' | 'beast' | 'ghost' | 'bomb';
export type DozenMove = 'charge' | 'slam' | 'fan' | 'ring' | 'hop' | 'summon' | 'spiral';
export interface DozenDef {
  name: string;
  title: string;
  look: DozenLook;
  color: string;
  color2: string;
  moves: DozenMove[];
  shot: 'rock' | 'fire' | 'ice' | 'dark' | 'spore' | 'bubble';
  speed: number;
}
/** Each one has 10 hearts. A normal hit does half a heart. */
export const DOZEN_HEARTS = 10;
/** They come 3 at a time. */
export const DOZEN_WAVE = 3;
export const DOZEN: DozenDef[] = [
  { name: 'Smashjaw', title: 'the Rock Brute', look: 'brute', color: '#8a7a6a', color2: '#5a4c40', moves: ['charge', 'slam'], shot: 'rock', speed: 1.3 },
  { name: 'Cinderfist', title: 'the Ember Knight', look: 'knight', color: '#c8402a', color2: '#ffb03a', moves: ['fan', 'charge'], shot: 'fire', speed: 1.4 },
  { name: 'Frostfang', title: 'the Ice Beast', look: 'beast', color: '#9fd8ff', color2: '#e8f8ff', moves: ['ring', 'hop'], shot: 'ice', speed: 1.5 },
  { name: 'Voltrix', title: 'the Zap Bot', look: 'robot', color: '#4a6aa8', color2: '#ffe14a', moves: ['spiral', 'fan'], shot: 'dark', speed: 1.1 },
  { name: 'Gloomcap', title: 'the Spore King', look: 'ghost', color: '#7a4ab0', color2: '#e8d0ff', moves: ['summon', 'ring'], shot: 'spore', speed: 1.0 },
  { name: 'Thornback', title: 'the Spike Hog', look: 'beast', color: '#5a8a3a', color2: '#d8f0a0', moves: ['charge', 'ring'], shot: 'rock', speed: 1.6 },
  { name: 'Tidecrusher', title: 'the Bubble Brute', look: 'brute', color: '#2a8ab0', color2: '#a8f0ff', moves: ['fan', 'slam'], shot: 'bubble', speed: 1.2 },
  { name: 'Rustbolt', title: 'the Scrap Bot', look: 'robot', color: '#a8643a', color2: '#ffd08a', moves: ['hop', 'spiral'], shot: 'fire', speed: 1.2 },
  { name: 'Boomfuse', title: 'the Walking Bomb', look: 'bomb', color: '#2a2a3a', color2: '#ff6a2a', moves: ['hop', 'ring'], shot: 'fire', speed: 1.4 },
  { name: 'Nightwing', title: 'the Shadow Knight', look: 'knight', color: '#2a2048', color2: '#c27aff', moves: ['charge', 'spiral'], shot: 'dark', speed: 1.5 },
  { name: 'Hollowhowl', title: 'the Storm Ghost', look: 'ghost', color: '#5a6a8a', color2: '#bfe8ff', moves: ['fan', 'summon'], shot: 'ice', speed: 1.3 },
  { name: 'Grimslab', title: 'the Last of the Dozen', look: 'brute', color: '#3a3448', color2: '#ff5a7a', moves: ['slam', 'spiral', 'charge'], shot: 'dark', speed: 1.2 },
];

// ---------- buffs (bought with Boot Sparkles) ----------

export interface Buff {
  id: string;
  name: string;
  desc: string;
  icon: string;
  prices: number[]; // one per level
}

export const BUFFS: Buff[] = [
  { id: 'hearts', name: 'Big Heart', desc: '+1 heart for both heroes per level.', icon: '❤️', prices: [15, 35, 70] },
  { id: 'power', name: 'Power Wand', desc: 'Every hit does more damage.', icon: '💥', prices: [20, 45, 90] },
  { id: 'speed', name: 'Zoomy Boots', desc: 'Run faster.', icon: '👟', prices: [15, 40] },
  { id: 'mana', name: 'Mana Magnet', desc: 'MP orbs give more MP and fly to you from farther.', icon: '🔮', prices: [20, 50] },
  { id: 'luck', name: 'Lucky Pocket', desc: 'Enemies drop more Boot Sparkles.', icon: '🍀', prices: [25, 60] },
  { id: 'shield', name: 'Bubble Shield', desc: 'A bubble blocks one hit, and comes back every 20 seconds.', icon: '🫧', prices: [40] },
  { id: 'wizard', name: 'Wizard Snacks', desc: 'Your special wizard stays 4 more seconds.', icon: '🧙', prices: [35, 70] },
  { id: 'regen', name: 'Picnic Basket', desc: 'Hearts come back faster when you rest.', icon: '🧺', prices: [20] },
];

// ---------- cutscenes ----------

export type Speaker = Hero | 'booty' | 'wizard' | 'mech' | 'mayor' | 'boss0' | 'boss1' | 'boss2' | 'boss3' | 'dozen' | 'narrator';
export interface Line {
  who: Speaker;
  text: string;
}

export const SCENES: Record<string, Line[]> = {
  intro: [
    { who: 'narrator', text: 'In Pebble Village lived the Booty Man, a jolly old adventurer with one very special thing: a magical boot that could kick a cloud across the sky.' },
    { who: 'narrator', text: 'Then one night, a purple flash...' },
    { who: 'wizard', text: "Mwa-ha-ha! The Booty Man's magical boot is MINE now! Come and get it, if you can walk two hundred and fifty tiles!" },
    { who: 'booty', text: 'My boot! My magical boot! Now I only have one stripy sock and a very cold foot.' },
    { who: 'owen', text: "We'll find your boot! Right, Remy?" },
    { who: 'remy', text: 'Obviously. We have wands. And snacks. Mostly snacks.' },
    { who: 'booty', text: "I'm coming with you! Without my boot I'm too wobbly to fight. But when you call your wizard friend, its magic wakes up my sock and I'll kick monsters too!" },
    { who: 'mayor', text: 'Brave kids! Collect 30 MP and press Shift to call a wizard friend. And keep an eye out for secret buttons!' },
    { who: 'owen', text: "Let's go get that boot!" },
  ],
  boss0: [
    { who: 'boss0', text: 'BONK! Nobody crosses Big Bonk bridge without paying the toll!' },
    { who: 'remy', text: 'What is the toll?' },
    { who: 'boss0', text: 'Um... one sandwich. No! TEN sandwiches!' },
    { who: 'owen', text: "We're not giving you our sandwiches!" },
  ],
  boss0won: [
    { who: 'boss0', text: 'Ow, ow! Okay, you can cross. The wizard went that way. He did not pay the toll either.' },
  ],
  boss1: [
    { who: 'boss1', text: 'Snip snap! The Dark Wizard said to pinch anyone who comes this way!' },
    { who: 'owen', text: 'Are you a crab or a queen?' },
    { who: 'boss1', text: 'BOTH! Snip snap!' },
  ],
  boss1won: [{ who: 'boss1', text: 'Fine, fine. I am going back to my sandcastle. Hmph.' }],
  boss2: [
    { who: 'boss2', text: 'Grrrumble. Cold. Hungry. Grumpy.' },
    { who: 'remy', text: 'Maybe he just needs a hug?' },
    { who: 'boss2', text: 'NO HUGS. ONLY SNOWBALLS.' },
  ],
  boss2won: [
    { who: 'boss2', text: 'Grumble feel... better. Maybe hug later.' },
    { who: 'owen', text: "We'll bring you a hot chocolate on the way back!" },
  ],
  boss3: [
    { who: 'boss3', text: "Rawr! I'm guarding the way to the tower. The wizard gave me a shiny rock for it!" },
    { who: 'remy', text: 'We will give you two shiny rocks if you let us by.' },
    { who: 'boss3', text: 'Hmm... no! RAWR!' },
  ],
  boss3won: [
    { who: 'boss3', text: 'Okay, okay, you win. The wizard is just ahead, past the Shadow Gate.' },
  ],
  cloud: [
    { who: 'narrator', text: 'WHOOSH! The blue button flung everyone high into the sky, onto a secret plateau on a cloud.' },
    { who: 'remy', text: 'Uh oh. That is a lot of big, grumpy shadows.' },
    { who: 'dozen', text: 'Ha! Nobody finds our cloud! We are the DESTRUCTION DOZEN, the Dark Wizard\'s twelve best bosses!' },
    { who: 'dozen', text: 'Every one of us has ten hearts. Your little wand only does half a heart. Good luck!' },
    { who: 'owen', text: 'Half a heart at a time is still hearts! Come on!' },
    { who: 'booty', text: 'They come three at a time. Stick together, and call the wizard when you can!' },
  ],
  mech: [
    { who: 'narrator', text: 'The last of the Destruction Dozen tumbles off the cloud. Then a purple flash...' },
    { who: 'wizard', text: 'WHAT?! You beat all twelve of my Destruction Dozen? Impossible!' },
    { who: 'owen', text: 'Give back the boot, Dark Wizard!' },
    { who: 'wizard', text: 'Never! Time for my secret weapon. Behold... the DARK MECH!' },
    { who: 'mech', text: 'Clank, clank! Rocket boots, laser arms, extra thick armor. Mwa-ha-ha!' },
    { who: 'mech', text: 'See you at my tower, heroes. You will NEVER dent this suit!' },
    { who: 'narrator', text: 'The Dark Wizard blasted off into the clouds, rockets roaring. Only you saw it happen.' },
    { who: 'booty', text: 'Look! He left something behind. A treasure chest!' },
  ],
  boss4mech: [
    { who: 'mech', text: 'So, you made it all two hundred and fifty tiles. Ready to face the DARK MECH?' },
    { who: 'owen', text: "That suit doesn't scare us. Give back the Booty Man's boot!" },
    { who: 'mech', text: 'This suit has one and a half times my health! And rockets! Lots of rockets!' },
    { who: 'remy', text: 'More armor just means more bonking.' },
    { who: 'booty', text: 'My sock is ready. Let\'s get my boot!' },
  ],
  boss4: [
    { who: 'wizard', text: 'So, the little heroes made it all two hundred and fifty tiles! And you brought the Booty Man.' },
    { who: 'owen', text: "Give back the Booty Man's magical boot!" },
    { who: 'wizard', text: 'Never! With one kick of this boot I can knock over any castle I want!' },
    { who: 'remy', text: "That's not a good reason to steal." },
    { who: 'booty', text: "Hand it over, Dark Wizard. My sock is getting cold." },
    { who: 'wizard', text: 'Enough talk! Feel the power of my DARK MAGIC!' },
  ],
  endingmech: [
    { who: 'mech', text: 'Clank... clunk... my beautiful mech is all dented!' },
    { who: 'wizard', text: 'Nooo! My castle-kicking plans!' },
  ],
  ending: [
    { who: 'wizard', text: 'Nooo! My castle-kicking plans!' },
    { who: 'wizard', text: '...Fine. Here is your boot. I am sorry. It was too big for me anyway.' },
    { who: 'booty', text: 'My magical boot! It still fits! Thank you, Owen. Thank you, Remy.' },
    { who: 'remy', text: 'Now you come to Pebble Village and say sorry to everyone, Dark Wizard.' },
    { who: 'narrator', text: 'Owen, Remy and the Booty Man walked home, and the whole village threw a party.' },
    { who: 'mayor', text: 'Hooray for Owen and Remy! Hooray for the magical boot!' },
    { who: 'owen', text: 'Best. Adventure. Ever.' },
  ],
};

// Tidebound's numbers and words: the story, the quest, fish, upgrades and the people you meet.

export const MAX_PLAYERS = 8;

// ---------- the story ----------
export interface Panel { img: string; text: string }
const IMG = (n: number) => `/tidebound/t${n}.jpg`;
export const STORIES: Record<string, Panel[]> = {
  intro: [
    { img: IMG(1), text: 'For a hundred years, the Great Lighthouse of Haven Rock guided every ship home. Its keeper’s daughter, Marisol, loved that light more than anything in the world.' },
    { img: IMG(1), text: 'Then came the Night of the Great Storm. The fishing boats were lost in the dark, so Marisol climbed the tower and kept the light burning, all night long, all by herself.' },
    { img: IMG(4), text: 'Every boat came home. But the sea rose up and swallowed the lighthouse, and Marisol with it. Now something glows in the deep. Sailors call it the Drowned Lantern. It pulls whole islands under the waves.' },
    { img: IMG(1), text: 'Old Captain Bram is Marisol’s father. He has never stopped sailing toward that light. He has one ship left, the Second Chance, and he needs a crew. He needs you.' },
    { img: IMG(4), text: 'Find the Tide Pearls. Raise the lighthouse. Bring her home.' },
  ],
  temple: [
    { img: IMG(2), text: 'The Pearl of Courage glows in your hands, warm as a candle. The whole temple hums.' },
    { img: IMG(2), text: 'Then a voice drifts through the water, very far away: “Papa? Is someone there? It’s so cold down here… and so dark.”' },
  ],
  market: [
    { img: IMG(3), text: 'The Raft Market! A whole town floating on barrels and rafts, tied together with rope and music. It never sleeps, and tonight is the Festival.' },
  ],
  ending: [
    { img: IMG(4), text: 'The Drowned Lantern lets out one long, sad cry. Its green fire flickers… and turns to gold.' },
    { img: IMG(4), text: 'For one moment a girl stands on the water, holding a lantern. “Papa,” says Marisol. “You kept sailing.”' },
    { img: IMG(1), text: 'Bram can’t say a word. He just nods, with tears running into his beard.' },
    { img: IMG(1), text: '“I can’t come home yet. The light needs all seven Tide Pearls. Find the rest, and I’ll keep it burning until you do.” Then she is gone, and the sea is calm.' },
    { img: IMG(3), text: 'Far away at Haven Rock, the first ring of the Great Lighthouse rises out of the sea, and its lamp flickers on. Chapter 1 complete. To be continued…' },
  ],
};

// ---------- pearls and the quest ----------
export const PEARLS = [
  { id: 'courage', name: 'Pearl of Courage', where: 'the Sunken Temple', color: '#7fe8ff' },
  { id: 'joy', name: 'Pearl of Joy', where: 'the Raft Market', color: '#ffc85a' },
  { id: 'sorrow', name: 'Pearl of Sorrow', where: 'the Grey Shallows', color: '#b9a8ff' },
] as const;
export type PearlId = (typeof PEARLS)[number]['id'];
export const ALL_PEARLS = 7;

export interface Flags {
  talked: boolean; // talked to Bram
  sailed: boolean; // sailed out of the harbor
  courage: boolean; joy: boolean; sorrow: boolean;
  door: boolean; // Ring Door open
  sawMarket: boolean;
  boss: boolean; // the Drowned Lantern beaten
  ghosts: number; // ghost ships sunk at the Grey Shallows
}
export const NO_FLAGS: Flags = { talked: false, sailed: false, courage: false, joy: false, sorrow: false, door: false, sawMarket: false, boss: false, ghosts: 0 };

export const GHOSTS_FOR_SORROW = 3;

/** The quest line shown at the top: what to do next, and where the ✦ marker points. */
export function questFor(f: Flags, near: { coral: boolean; market: boolean; underwater: boolean; tablets: number }): { text: string; target: string } {
  if (!f.talked) return { text: 'Talk to Captain Bram (by the ship’s wheel)', target: 'bram' };
  if (!f.sailed) return { text: 'Take the wheel and sail out of the harbor, past the buoys', target: 'buoys' };
  if (!f.courage) {
    if (!near.coral) return { text: 'Sail east to Coral Reach', target: 'coral' };
    if (!f.door) return near.underwater
      ? { text: `Find the 3 stone tablets (${near.tablets}/3), then turn the rings of the Ring Door to match`, target: near.tablets < 3 ? 'tablet' : 'door' }
      : { text: 'Jump in and dive to the Sunken Temple in the lagoon', target: 'temple' };
    return { text: 'Take the Pearl of Courage from the temple', target: 'pedestal' };
  }
  if (!f.joy) {
    if (!near.market) return { text: 'Sail north to the Raft Market', target: 'market' };
    return { text: 'Talk to Mayor Pip and finish the Barrel Race in the top 3', target: 'pip' };
  }
  if (!f.sorrow) return { text: `Sail west to the Grey Shallows and sink ghost ships (${f.ghosts}/${GHOSTS_FOR_SORROW})`, target: 'grey' };
  if (!f.boss) return { text: 'Sail south into the storm and face the Drowned Lantern. Aim for the glowing light!', target: 'lantern' };
  return { text: 'Chapter 1 complete! Sail free: fish, race, and hunt ghost ships', target: '' };
}

// ---------- the Ring Door ----------
export const SYMBOLS = ['🌊', '🐢', '🐚', '🐙', '⭐', '🌙'];
/** The symbols on the tablets: outer, middle, inner ring. */
export const RING_ANSWER = [1, 4, 2];
export const RING_NAMES = ['outer', 'middle', 'inner'];

// ---------- fish ----------
export interface Fish { id: string; name: string; e: string; price: number; where: 'any' | 'warm' | 'grey' | 'storm' | 'reef'; rare: number; fight: number }
export const FISH: Fish[] = [
  { id: 'sardine', name: 'Silver Sardine', e: '🐟', price: 6, where: 'any', rare: 10, fight: 0.5 },
  { id: 'mackerel', name: 'Striped Mackerel', e: '🐟', price: 10, where: 'any', rare: 7, fight: 0.7 },
  { id: 'puffer', name: 'Grumpy Puffer', e: '🐡', price: 16, where: 'warm', rare: 5, fight: 0.8 },
  { id: 'rainbow', name: 'Rainbow Snapper', e: '🐠', price: 28, where: 'reef', rare: 4, fight: 1 },
  { id: 'tuna', name: 'Big Bluefin', e: '🐟', price: 40, where: 'any', rare: 2, fight: 1.4 },
  { id: 'ghostfin', name: 'Ghostfin', e: '👻', price: 60, where: 'grey', rare: 3, fight: 1.3 },
  { id: 'lanternfish', name: 'Lanternfish', e: '🏮', price: 90, where: 'storm', rare: 3, fight: 1.6 },
  { id: 'boot', name: 'Old Boot', e: '🥾', price: 1, where: 'any', rare: 2, fight: 0.3 },
  { id: 'goldcarp', name: 'Golden Koi', e: '✨', price: 150, where: 'any', rare: 0.4, fight: 1.8 },
];
export function pickFish(area: Fish['where'], r: number): Fish {
  const ok = FISH.filter((f) => f.where === 'any' || f.where === area || (area === 'reef' && f.where === 'warm'));
  const total = ok.reduce((s, f) => s + f.rare, 0);
  let x = r * total;
  for (const f of ok) { x -= f.rare; if (x <= 0) return f; }
  return ok[0];
}

// ---------- upgrades (the crew shares one purse) ----------
export type UpId = 'hull' | 'sails' | 'cannons' | 'blade' | 'air';
export const UPGRADES: { id: UpId; name: string; e: string; about: string; costs: number[] }[] = [
  { id: 'hull', name: 'Stronger hull', e: '🛡️', about: '+100 ship health', costs: [120, 260, 480, 800] },
  { id: 'sails', name: 'Faster sails', e: '⛵', about: 'The ship sails faster', costs: [100, 220, 420, 700] },
  { id: 'cannons', name: 'Heavy cannons', e: '💥', about: 'Cannonballs hit harder', costs: [150, 300, 520, 850] },
  { id: 'blade', name: 'Sharper cutlass', e: '🗡️', about: 'Your cutlass hits harder', costs: [80, 180, 340, 600] },
  { id: 'air', name: 'Bigger air bubble', e: '🫧', about: 'Stay underwater longer', costs: [60, 140, 280, 500] },
];
export type Ups = Record<UpId, number>;
export const NO_UPS: Ups = { hull: 0, sails: 0, cannons: 0, blade: 0, air: 0 };
export const hullMax = (u: Ups) => 300 + 100 * u.hull;
export const shipSpeed = (u: Ups) => 13 + 2.2 * u.sails;
export const cannonDmg = (u: Ups) => 40 + 15 * u.cannons;
export const bladeDmg = (u: Ups) => 25 + 12 * u.blade;
export const airMax = (u: Ups) => 35 + 15 * u.air;
export const PLAYER_HP = 100;

// ---------- people ----------
export interface Line { who: string; text: string }
export const NPCS = {
  bram: { name: 'Captain Bram', e: '🧓' },
  wren: { name: 'Wren the Shipwright', e: '🔨' },
  pip: { name: 'Mayor Pip', e: '🎩' },
  coralie: { name: 'Coralie', e: '🧺' },
  shellby: { name: 'Old Shellby', e: '🐢' },
  ghost: { name: 'Ghost Captain', e: '👻' },
} as const;
export type NpcId = keyof typeof NPCS;

export const TALK: Record<string, Line[]> = {
  bramIntro: [
    { who: 'bram', text: 'So you’re my new crew. Good. The Second Chance is an old girl, but she’s never let me down.' },
    { who: 'bram', text: 'Eight of us can run her proper: one at the wheel, four on the cannons, one up the crow’s nest, and the rest fixing leaks and catching supper.' },
    { who: 'bram', text: 'There are Tide Pearls hidden out there. Old songs say they can raise the Great Lighthouse. My Marisol’s lighthouse.' },
    { who: 'bram', text: 'The first is in the Sunken Temple at Coral Reach, east of here. Take the wheel (walk up to it and press E) and sail us out past the buoys.' },
  ],
  bramAgain: [
    { who: 'bram', text: 'Follow the ✦ on your compass, sailor. And if you get lost, look for the lighthouse.' },
  ],
  bramNoPearls: [
    { who: 'bram', text: 'Turn back! We can’t face her without all three pearls. The storm will tear us apart.' },
  ],
  bramStorm: [
    { who: 'bram', text: 'There she is. The Drowned Lantern. Aim for the light in her mouth, crew… and Marisol, if you can hear me: we’re coming.' },
  ],
  bramCoral: [{ who: 'bram', text: 'Coral Reach! The temple is down in the lagoon. Jump off at the gangway and dive. Mind your air!' }],
  bramGrey: [{ who: 'bram', text: 'The Grey Shallows… ghost ships hunt in this fog. Man the cannons!' }],
  bramPearl: [{ who: 'bram', text: 'Another pearl! I can almost see her light again.' }],
  wren: [
    { who: 'wren', text: 'Ahoy! Bring me fish and coins and I’ll make that old tub fly. Bram never lets me paint her, though.' },
  ],
  coralie: [
    { who: 'coralie', text: 'Fresh fish? I buy it all! And if you need your ship fixed up, my cousin Wren taught me everything.' },
  ],
  pip: [
    { who: 'pip', text: 'Welcome, welcome to the Festival! I am Mayor Pip, and this is the Barrel Race!' },
    { who: 'pip', text: 'Hop in a barrel, paddle through every gate, mind the logs, and come back here. Finish in the top three and the Pearl of Joy is yours!' },
  ],
  pipWon: [{ who: 'pip', text: 'What a race! The crowd will sing about this for years. The Pearl of Joy belongs to your crew!' }],
  pipAgain: [{ who: 'pip', text: 'Back for another race? The prize pot is always full!' }],
  shellby: [
    { who: 'shellby', text: 'Slooow down, little swimmer. I am Shellby. I have guarded this temple for three hundred years.' },
    { who: 'shellby', text: 'The Ring Door opens for those who read the old stones. Three tablets, three rings. One tablet hides in the grotto, past the eels.' },
    { who: 'shellby', text: 'Breathe at the bubble vents when your air runs low. And be brave. The girl in the light was brave.' },
  ],
  ghost: [
    { who: 'ghost', text: 'You… you sank us. Thank you. We were lost in the Great Storm, and we have sailed in this fog ever since.' },
    { who: 'ghost', text: 'Tell the keeper’s girl… we saw her light. We were just too far away. Take this. It is all the sadness we carried.' },
  ],
  door: [{ who: 'shellby', text: 'The rings line up… the Ring Door is opening!' }],
};

/** Ghost ships and the Drowned Lantern. */
export const GHOST = { hp: 160, speed: 8, range: 95, reload: 5.5, dmg: 13, coins: 40 };
export const LEVIATHAN = { hp: 2400, tentacleHp: 90, coins: 500 };
export const CRAB = { hp: 40, dmg: 8, coins: 5 };
export const EEL = { hp: 50, dmg: 10, coins: 6 };

export const RACE_PRIZES = [150, 90, 60];
export const RACE_NPCS = [
  { name: 'Otto the Otter', speed: 10.6 },
  { name: 'Fenna Quickpaddle', speed: 10.1 },
  { name: 'Big Gus', speed: 9.5 },
];
export const BARREL_SPEED = 12;

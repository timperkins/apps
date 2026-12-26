// Tidebound's numbers and words: the story, treasure, the legends, fish, upgrades and the people you meet.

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
    { img: IMG(4), text: 'The sea is wide, and full of buried treasure. Dig it up, paint your ship, and maybe, one day, bring her home.' },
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
    { img: IMG(3), text: 'Far away at Haven Rock, the first ring of the Great Lighthouse rises out of the sea, and its lamp flickers on. Chapter 1 complete. Three great sea monsters guard the pearls that are left…' },
  ],
  home: [
    { img: IMG(2), text: 'Seven Tide Pearls, side by side at last. Courage, Joy, Sorrow, Hope, Wisdom, Wonder… and Home. They rise out of your hands, one by one.' },
    { img: IMG(1), text: 'Stone by stone, the Great Lighthouse climbs out of the sea and stands on Haven Rock again. Its lamp wakes up, and every boat for a hundred miles turns to look.' },
    { img: IMG(4), text: 'Far out in the storm, the last green fire goes out. The Drowned Lantern was never a monster. It was only someone holding a light, waiting for morning.' },
    { img: IMG(1), text: 'Someone is walking up the dock with wet boots and an old lantern. “Papa,” says Marisol. “Who kept my light on?” Bram laughs and cries at the same time, and points at you.' },
    { img: IMG(3), text: 'The whole Raft Market sings until sunrise. And in the morning the sea is wide, the sails are full, and there is still treasure out there. THE END… and good winds, Captain!' },
  ],
};

// ---------- pearls and the quest ----------
export const PEARLS = [
  { id: 'courage', name: 'Pearl of Courage', where: 'the Sunken Temple', color: '#7fe8ff' },
  { id: 'joy', name: 'Pearl of Joy', where: 'the Raft Market', color: '#ffc85a' },
  { id: 'sorrow', name: 'Pearl of Sorrow', where: 'the Grey Shallows', color: '#b9a8ff' },
  { id: 'hope', name: 'Pearl of Hope', where: 'Thunderfin', color: '#8affa0' },
  { id: 'wisdom', name: 'Pearl of Wisdom', where: 'Old Barnacle', color: '#ff9a5a' },
  { id: 'wonder', name: 'Pearl of Wonder', where: 'The Maw', color: '#ff7ad8' },
  { id: 'home', name: 'Pearl of Home', where: 'Captain Bram', color: '#fff2b0' },
] as const;
export type PearlId = (typeof PEARLS)[number]['id'];
export const ALL_PEARLS = 7;
export const pearlCount = (f: Flags) => PEARLS.reduce((n, p) => n + (f[p.id] ? 1 : 0), 0);

export interface Flags {
  talked: boolean; // talked to Bram
  sailed: boolean; // sailed out of the harbor
  courage: boolean; joy: boolean; sorrow: boolean;
  door: boolean; // Ring Door open
  sawMarket: boolean;
  hope: boolean; wisdom: boolean; wonder: boolean; home: boolean; // from the three sea monsters, and from Bram
  finale: boolean; // all seven pearls brought home
  boss: boolean; // the Drowned Lantern beaten
  ghosts: number; // ghost ships sunk at the Grey Shallows
}
export const NO_FLAGS: Flags = { talked: false, sailed: false, courage: false, joy: false, sorrow: false, door: false, sawMarket: false, hope: false, wisdom: false, wonder: false, home: false, finale: false, boss: false, ghosts: 0 };

export const GHOSTS_FOR_SORROW = 3;

/**
 * The line at the top: what to do next, and where the ✦ marker points. Tidebound has no locked path: after Bram,
 * your treasure maps come first, and the legends (temple, race, ghosts, the Drowned Lantern) can be done in any order.
 */
export function questFor(f: Flags, near: { coral: boolean; market: boolean; underwater: boolean; tablets: number; maps: number }): { text: string; target: string } {
  if (!f.talked) return { text: 'Talk to Captain Bram (by the ship’s wheel)', target: 'bram' };
  if (near.maps > 0) return { text: `Dig up your treasure! Follow the ✦ to the ❌ and hold E (${near.maps} ${near.maps === 1 ? 'map' : 'maps'})`, target: 'map' };
  if (!f.sailed) return { text: 'Take the wheel and sail out of the harbor, past the buoys', target: 'buoys' };
  if (near.underwater && !f.courage && near.coral) {
    if (!f.door) return { text: `Legend: find the 3 stone tablets (${near.tablets}/3), then turn the Ring Door to match`, target: near.tablets < 3 ? 'tablet' : 'door' };
    return { text: 'Legend: take the Pearl of Courage from the temple', target: 'pedestal' };
  }
  if (near.market && !f.joy) return { text: 'Win a Barrel Race in the top 3 for the Pearl of Joy (talk to Mayor Pip)', target: 'pip' };
  if (!f.courage) return { text: 'Get treasure maps from Wren, chests and ghost ships. Legend: the Sunken Temple at Coral Reach', target: near.coral ? 'temple' : 'coral' };
  if (!f.joy) return { text: 'Get treasure maps from Coralie, chests and ghost ships. Legend: the Barrel Race at the Raft Market', target: 'market' };
  if (!f.sorrow) return { text: `Get treasure maps by sinking ghost ships. Legend: the Grey Shallows (${f.ghosts}/${GHOSTS_FOR_SORROW} sunk)`, target: 'grey' };
  if (!f.boss) return { text: 'Legend: face the Drowned Lantern in the southern storm. Aim for the glowing light!', target: 'lantern' };
  if (f.finale) return { text: 'Sail free! Fill the bounty board, find every relic and become a Sea Legend', target: '' };
  if (pearlCount(f) >= ALL_PEARLS) return { text: 'All seven Tide Pearls! Bring them home to Haven Rock', target: 'haven' };
  if (!f.hope || !f.wisdom || !f.wonder) {
    const next = !f.hope ? ['Thunderfin, the giant shark', 'fin'] : !f.wisdom ? ['Old Barnacle, the island turtle', 'shell'] : ['The Maw, the living whirlpool', 'maw'];
    return { text: `Legend: hunt ${next[0]}. Each sea monster guards a Tide Pearl`, target: next[1] };
  }
  if (!f.home) return { text: 'Finish bounties (📌 or L) to become a Captain. Then talk to Bram about the last pearl', target: '' };
  return { text: 'Sail free! Dig treasure, paint your ship, race, and hunt ghost ships', target: '' };
}

// ---------- buried treasure ----------
export const MAP_PRICE = 40;
export const MAX_MAPS = 3;
export type TreasureKind = 'sail' | 'flag' | 'keep';
export interface Treasure { id: string; kind: TreasureKind; name: string; e: string; a: string; b: string }
/** What you can dig up. Sails and flags paint the Second Chance; keepsakes go in the Treasure Log. */
export const TREASURES: Treasure[] = [
  { id: 'sail-classic', kind: 'sail', name: 'Bram’s compass sails', e: '⛵', a: '#efe2c4', b: '#ffbe46' },
  { id: 'sail-sunset', kind: 'sail', name: 'Sunset stripes', e: '🌅', a: '#ffb070', b: '#e0443c' },
  { id: 'sail-midnight', kind: 'sail', name: 'Midnight stars', e: '🌌', a: '#24306a', b: '#ffe58a' },
  { id: 'sail-seafoam', kind: 'sail', name: 'Seafoam waves', e: '🌊', a: '#bff4e4', b: '#2aa8b8' },
  { id: 'sail-royal', kind: 'sail', name: 'Royal purple', e: '👑', a: '#7a3ab8', b: '#ffd23f' },
  { id: 'sail-candy', kind: 'sail', name: 'Candy stripes', e: '🍬', a: '#ffffff', b: '#ff5fa2' },
  { id: 'sail-ember', kind: 'sail', name: 'Dragon ember', e: '🔥', a: '#3a1a14', b: '#ff7a2a' },
  { id: 'flag-tide', kind: 'flag', name: 'Haven blue', e: '🏳️', a: '#2a6f8a', b: '#ffffff' },
  { id: 'flag-skull', kind: 'flag', name: 'Jolly skull', e: '☠️', a: '#151515', b: '#ffffff' },
  { id: 'flag-turtle', kind: 'flag', name: 'Shellby’s turtle', e: '🐢', a: '#3cb85a', b: '#f4e8a0' },
  { id: 'flag-star', kind: 'flag', name: 'Golden star', e: '⭐', a: '#1c3a7a', b: '#ffd23f' },
  { id: 'flag-octopus', kind: 'flag', name: 'Red octopus', e: '🐙', a: '#f4e8d0', b: '#e0443c' },
  { id: 'flag-rainbow', kind: 'flag', name: 'Rainbow', e: '🌈', a: '#e0443c', b: '#3c7be0' },
  { id: 'flag-heart', kind: 'flag', name: 'Big heart', e: '💖', a: '#ffd6e8', b: '#ff3a7a' },
  { id: 'keep-spyglass', kind: 'keep', name: 'Golden spyglass', e: '🔭', a: '', b: '' },
  { id: 'keep-bottle', kind: 'keep', name: 'Ship in a bottle', e: '🍾', a: '', b: '' },
  { id: 'keep-crown', kind: 'keep', name: 'Pirate king’s crown', e: '👑', a: '', b: '' },
  { id: 'keep-comb', kind: 'keep', name: 'Mermaid’s comb', e: '🪮', a: '', b: '' },
  { id: 'keep-glass', kind: 'keep', name: 'Glowing sea glass', e: '💎', a: '', b: '' },
  { id: 'keep-compass', kind: 'keep', name: 'Compass that points home', e: '🧭', a: '', b: '' },
  { id: 'keep-duck', kind: 'keep', name: 'Rubber duck captain', e: '🦆', a: '', b: '' },
  { id: 'keep-shell', kind: 'keep', name: 'Singing conch', e: '🐚', a: '', b: '' },
  { id: 'keep-tooth', kind: 'keep', name: 'Thunderfin’s tooth', e: '🦷', a: '', b: '' },
  { id: 'keep-plate', kind: 'keep', name: 'Old Barnacle’s plate', e: '🛡️', a: '', b: '' },
  { id: 'keep-eye', kind: 'keep', name: 'Eye of the Maw', e: '👁️', a: '', b: '' },
];
/** You start with these. */
export const STARTER_TREASURES = ['sail-classic', 'flag-tide'];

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
export type UpId = 'hull' | 'sails' | 'cannons' | 'blade' | 'shovel';
export const UPGRADES: { id: UpId; name: string; e: string; about: string; costs: number[] }[] = [
  { id: 'hull', name: 'Stronger hull', e: '🛡️', about: '+100 ship health', costs: [120, 260, 480, 800] },
  { id: 'sails', name: 'Faster sails', e: '⛵', about: 'The ship sails faster', costs: [100, 220, 420, 700] },
  { id: 'cannons', name: 'Heavy cannons', e: '💥', about: 'Cannonballs hit harder', costs: [150, 300, 520, 850] },
  { id: 'blade', name: 'Sharper cutlass', e: '🗡️', about: 'Your cutlass hits harder', costs: [80, 180, 340, 600] },
  { id: 'shovel', name: 'Golden shovel', e: '⛏️', about: 'Dig faster and find more coins', costs: [60, 140, 280, 500] },
];
export type Ups = Record<UpId, number>;
export const NO_UPS: Ups = { hull: 0, sails: 0, cannons: 0, blade: 0, shovel: 0 };
export const hullMax = (u: Ups) => 300 + 100 * u.hull;
export const shipSpeed = (u: Ups) => 13 + 2.2 * u.sails;
export const cannonDmg = (u: Ups) => 40 + 15 * u.cannons;
export const bladeDmg = (u: Ups) => 25 + 12 * u.blade;
/** How much one push of the shovel digs (1 is a whole hole), and the coins in a buried chest. */
export const digPower = (u: Ups) => 0.16 + 0.05 * u.shovel;
export const digCoins = (u: Ups) => 40 + 15 * u.shovel;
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
    { who: 'bram', text: 'This sea is full of buried treasure. Here, take my old map. See the ❌? Row ashore, stand on it and dig!' },
    { who: 'bram', text: 'Wren and Coralie sell more maps, chests hide them, and ghost ships drop them when they sink. Dig up new sails and flags and we’ll make her the prettiest ship afloat.' },
    { who: 'bram', text: 'And if you’re brave: the old songs say the Tide Pearls can raise my Marisol’s lighthouse. Go after them whenever you like. Take the wheel with E when you want to sail.' },
  ],
  bramAgain: [
    { who: 'bram', text: 'Follow the ✦ on your compass, sailor. And if you get lost, look for the lighthouse.' },
  ],
  bramNoPearls: [
    { who: 'bram', text: 'She’s strong without the Tide Pearls, crew. Each pearl we find makes her light weaker. But we can try!' },
  ],
  bramStorm: [
    { who: 'bram', text: 'There she is. The Drowned Lantern. Aim for the light in her mouth, crew… and Marisol, if you can hear me: we’re coming.' },
  ],
  bramCoral: [{ who: 'bram', text: 'Coral Reach! The temple is down in the lagoon. Jump off at the gangway and dive. Your bubble helmet never runs out!' }],
  bramGrey: [{ who: 'bram', text: 'The Grey Shallows… ghost ships hunt in this fog. Man the cannons!' }],
  bramPearl: [{ who: 'bram', text: 'Another pearl! I can almost see her light again.' }],
  wren: [
    { who: 'wren', text: 'Ahoy! Bring me fish and coins and I’ll make that old tub fly. Dig up new sails and flags and I’ll paint her for free!' },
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
    { who: 'shellby', text: 'Take your time, little one. Your bubble never runs out down here. And be brave. The girl in the light was brave.' },
  ],
  ghost: [
    { who: 'ghost', text: 'You… you sank us. Thank you. We were lost in the Great Storm, and we have sailed in this fog ever since.' },
    { who: 'ghost', text: 'Tell the keeper’s girl… we saw her light. We were just too far away. Take this. It is all the sadness we carried.' },
  ],
  bramHome: [
    { who: 'bram', text: 'Captain. That’s what they call you now, all over this sea. So it’s time I showed you something.' },
    { who: 'bram', text: 'Marisol gave me this when she was six. She found it on our beach. I never told anyone it was a Tide Pearl. I was scared of losing the last piece of her.' },
    { who: 'bram', text: 'It’s the Pearl of Home. You take it. I’m done being scared.' },
  ],
  beastFin: [{ who: 'bram', text: 'That fin is taller than our mast! She charges in a straight line, crew. Full sails, cut across her path, let her miss, then give her everything!' }],
  beastShell: [{ who: 'bram', text: 'That’s no island. That’s Old Barnacle! His face is solid armor. Get around BEHIND him and shoot the crystals!' }],
  beastMaw: [{ who: 'bram', text: 'Whirlpool! It’s got us! Full sails, steer away from the middle, and wait for that eye to open!' }],
  beastDown: [{ who: 'bram', text: 'You did it! Look, it’s swimming off, happy as a fish. That pearl was hurting it all this time.' }],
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

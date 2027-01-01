// Diamond Mine: prices, tools, the kingdom's buildings and the things people say. No DOM.
import type { Card } from '../../hub/mods/state';

export type Good = 'stone' | 'coal' | 'copper' | 'iron' | 'gold' | 'diamond';
export const GOODS: Record<Good, { name: string; icon: string; price: number; color: string }> = {
  stone: { name: 'Stone', icon: '🪨', price: 1, color: '#9a928a' },
  coal: { name: 'Coal', icon: '⚫', price: 3, color: '#3a3a44' },
  copper: { name: 'Copper', icon: '🟠', price: 6, color: '#e08a4a' },
  iron: { name: 'Iron', icon: '⚪', price: 10, color: '#d8dce4' },
  gold: { name: 'Gold', icon: '🟡', price: 20, color: '#ffd23f' },
  diamond: { name: 'Diamond', icon: '💎', price: 50, color: '#7ff0ff' },
};
export const PLAIN: Good[] = ['stone', 'coal', 'copper', 'iron', 'gold'];

export interface Step { name: string; cost: number; v: number; note: string }
export const PICKS: Step[] = [
  { name: 'Rusty Pickaxe', cost: 0, v: 1, note: '' },
  { name: 'Iron Pickaxe', cost: 250, v: 1.6, note: 'Digs faster' },
  { name: 'Steel Pickaxe', cost: 1200, v: 3, note: 'Digs 3 times as fast' },
  { name: 'Ruby Pickaxe', cost: 6000, v: 4.5, note: 'Super fast, and 2 diamonds at a time' },
];
export const BAGS: Step[] = [
  { name: 'Pockets', cost: 0, v: 16, note: '' },
  { name: 'Backpack', cost: 300, v: 32, note: 'Carries 32 things' },
  { name: 'Big Sack', cost: 1500, v: 60, note: 'Carries 60 things' },
  { name: 'Mine Cart', cost: 7000, v: 120, note: 'Carries 120 things' },
];
export const WEAPONS: Step[] = [
  { name: 'Pickaxe bonk', cost: 0, v: 1, note: '' },
  { name: 'Wooden Club', cost: 200, v: 1.7, note: 'Hits harder' },
  { name: 'Sword', cost: 900, v: 2.6, note: 'Hits much harder' },
  { name: 'Mega Hammer', cost: 4000, v: 4.5, note: 'Sends them flying' },
];
export const BOARDS: Step[] = [
  { name: 'Wood walls', cost: 0, v: 8, note: '' },
  { name: 'Iron walls', cost: 700, v: 18, note: 'Your walls are twice as strong' },
  { name: 'Steel walls', cost: 3000, v: 40, note: 'Your walls are 5 times as strong' },
];
export const WALL_COST = 25, SNACK_COST = 30, DISGUISE_COST = 100, TICKET = 5000;

export const MINER_NAMES = ['Dusty', 'Pebbles', 'Flint', 'Mabel', 'Rocco', 'Biscuit', 'Cobb', 'Juniper', 'Grumps', 'Olive', 'Sprocket', 'Tuck'];
export const SAY = {
  curious: ['Hmm… where do they all come from?', 'What is down there?', 'I heard a sparkle!', 'Just having a look…', 'Something smells shiny.'],
  blocked: ['Can I get past?', 'What are you hiding?', 'Why are you standing there?', 'Move over, please!'],
  leave: ['Oh well.', 'Never mind…', 'Back to work, I guess.', 'Boring down here.'],
  fooled: ['Eww, no thanks!', 'Yikes! Bye!', 'Oh! I’ll go then.', 'Good to know!'],
  notFooled: ['I don’t believe you!', 'Nice try! Let me in!', 'That’s a fib!'],
  angry: ['Let me in!', 'Those diamonds are MINE!', 'Out of my way!', 'Get them!'],
  love: ['Best kingdom ever!', 'I love it here!', 'Hooray for you!', 'You’re the best!'],
  fine: ['Nice day!', 'Hello there!', 'What a pretty castle.', 'I like my job.'],
  sad: ['I don’t have a bed…', 'I’m hungry…', 'It was nicer before…', 'Hmph.'],
  flee: ['Help! They’re chasing us!', 'Please let us in!'],
  thanks: ['Thank you!!', 'Yay!', 'You’re so kind!', 'Woohoo!'],
  no: ['Aww…', 'Oh. Okay then.', 'Maybe later?'],
  thief: ['DIAMONDS!', 'Wow, look at them all!', 'Finders keepers!'],
};
export const EXCUSES = ['It’s only bats in there!', 'I’m looking for my lost sock.', 'Careful, that’s the toilet!', 'Spiders. BIG spiders.', 'This is my nap corner.', 'I dropped my sandwich here.', 'It smells like old cheese!'];

// ---------- the kingdom ----------
export type Kind = 'wall' | 'gate' | 'house' | 'farm' | 'park' | 'mine' | 'pipe' | 'splitter' | 'chest' | 'refinery' | 'barracks' | 'tower' | 'fountain' | 'store';
export interface Building { name: string; icon: string; cost: number; note: string; level: number; grow?: number; hp?: number }
export const BUILDINGS: Record<Kind, Building> = {
  wall: { name: 'Wall', icon: '🧱', cost: 15, note: 'Close in more ground and more people fit. Drag to build lots.', level: 1, hp: 18 },
  gate: { name: 'Gate', icon: '🚪', cost: 50, note: 'Your people can walk through, enemies can’t', level: 1, hp: 26 },
  house: { name: 'House', icon: '🏠', cost: 200, note: 'Beds for 4. Has to be inside your walls.', level: 1, grow: 1.05 },
  farm: { name: 'Farm', icon: '🌾', cost: 180, note: 'Food for 8 people', level: 1, grow: 1.05 },
  mine: { name: 'Mine Frame', icon: '⛏️', cost: 600, note: 'Send people down to dig. The more they mine, the better the loot.', level: 1, grow: 1.5 },
  chest: { name: 'Chest', icon: '📦', cost: 100, note: 'Holds 80 things from your mines', level: 1 },
  pipe: { name: 'Pipe', icon: '➖', cost: 10, note: 'Carries ore from mines to chests and refineries', level: 1 },
  splitter: { name: 'Split Pipe', icon: '🔀', cost: 40, note: 'Takes turns: one this way, one that way', level: 1 },
  refinery: { name: 'Refinery', icon: '🏭', cost: 700, note: 'Hire up to 10 people to turn ore into bars, swords and armor', level: 1, grow: 1.4 },
  park: { name: 'Park', icon: '🌳', cost: 150, note: 'People like you more', level: 1, grow: 1.15 },
  barracks: { name: 'Barracks', icon: '🛡️', cost: 1000, note: 'Room for 4 more troops', level: 1, grow: 1.5 },
  tower: { name: 'Tower', icon: '🗼', cost: 800, note: 'Shoots arrows at enemies', level: 2, grow: 1.15 },
  fountain: { name: 'Fountain', icon: '⛲', cost: 1200, note: 'People like you a lot more', level: 3, grow: 1.4 },
  store: { name: 'Store', icon: '🏪', cost: 0, note: '', level: 1 },
};
export const KINDS = Object.keys(BUILDINGS) as Kind[];
/** What you can buy. Stores are opened by townspeople. */
export const BUYABLE = KINDS.filter((k) => k !== 'store');

/** How many layers the keep needs to become each castle. Townspeople add them slowly, and you can pay for one. */
export const KEEP = [{ name: 'Camp', at: 0 }, { name: 'Wooden Fort', at: 6 }, { name: 'Stone Castle', at: 16 }, { name: 'Grand Castle', at: 30 }, { name: 'Diamond Palace', at: 50 }];

export type Stuff = 'coal' | 'copper' | 'iron' | 'gold' | 'ruby' | 'diamond' | 'copperbar' | 'ironbar' | 'goldbar';
export const STUFF: Record<Stuff, { name: string; price: number; color: string; bar?: boolean }> = {
  coal: { name: 'Coal', price: 3, color: '#3a3a44' }, copper: { name: 'Copper', price: 6, color: '#e08a4a' }, iron: { name: 'Iron', price: 10, color: '#d8dce4' }, gold: { name: 'Gold', price: 20, color: '#ffd23f' },
  ruby: { name: 'Ruby', price: 35, color: '#ff4a6a' }, diamond: { name: 'Diamond', price: 50, color: '#7ff0ff' },
  copperbar: { name: 'Copper bar', price: 14, color: '#e08a4a', bar: true }, ironbar: { name: 'Iron bar', price: 24, color: '#c8d0dc', bar: true }, goldbar: { name: 'Gold bar', price: 48, color: '#ffd23f', bar: true },
};
/** Mine depths: how much has to come up before it's this deep, and what can be found there. */
export const MINE_STEPS = [0, 12, 50, 130, 280];
export const LOOT: Stuff[][] = [
  ['coal', 'coal', 'copper', 'copper'], ['coal', 'copper', 'iron', 'iron'], ['copper', 'iron', 'iron', 'gold'], ['iron', 'iron', 'gold', 'gold', 'ruby'], ['iron', 'gold', 'ruby', 'ruby', 'diamond', 'diamond'],
];

/** What refineries make from iron bars. Townspeople buy spare ones; workers get a discount. */
export const ARMS = { sword: { name: 'Sword', icon: '🗡️', bars: 3, price: 100 }, armor: { name: 'Armor', icon: '🦺', bars: 4, price: 140 } };
export const HIRE_COST = 50;

export type TroopKind = 'soldier' | 'archer' | 'knight';
export const TROOPS: Record<TroopKind, { name: string; icon: string; cost: number; hp: number; dmg: number; speed: number; reach: number; note: string }> = {
  soldier: { name: 'Soldier', icon: '🗡️', cost: 150, hp: 14, dmg: 1.5, speed: 110, reach: 46, note: 'Good all-round fighter' },
  archer: { name: 'Archer', icon: '🏹', cost: 250, hp: 9, dmg: 1.4, speed: 105, reach: 210, note: 'Shoots from far away' },
  knight: { name: 'Knight', icon: '🛡️', cost: 800, hp: 34, dmg: 3.2, speed: 100, reach: 50, note: 'Tough and strong' },
};
/** The other castles. `power` is how many attacks you have to beat before they give up. */
export const RIVALS = [
  { name: 'Grimhold', color: '#ff7a6a', power: 3, hp: 0 },
  { name: 'Thornwall', color: '#c08aff', power: 4, hp: 2 },
  { name: 'Ironfang Keep', color: '#ffb04a', power: 5, hp: 4 },
];
export const STORES = [
  { name: 'Bakery', icon: '🥖', color: '#e8a85a' }, { name: 'Fruit Stand', icon: '🍎', color: '#e0605a' }, { name: 'Cheese Shop', icon: '🧀', color: '#f0c43a' }, { name: 'Toy Shop', icon: '🧸', color: '#8a7ae0' },
  { name: 'Sweet Shop', icon: '🍭', color: '#ff7eb6' }, { name: 'Hat Shop', icon: '🎩', color: '#3ca8a0' }, { name: 'Flower Shop', icon: '🌷', color: '#5ab868' },
];
export const PERSON_NAMES = ['Willow', 'Pip', 'Hazel', 'Bram', 'Clover', 'Otto', 'Fern', 'Milo', 'Poppy', 'Jasper', 'Wren', 'Toby', 'Maple', 'Hugo', 'Ivy', 'Felix', 'Daisy', 'Rowan', 'Nell', 'Oscar', 'Tansy', 'Leo', 'Bree', 'Finn', 'Luna', 'Theo', 'Posy', 'Gus Jr.', 'Marla', 'Basil', 'Cora', 'Ned', 'Sage', 'Percy', 'Opal', 'Ralph', 'Tilly', 'Boris', 'Greta', 'Abel', 'June', 'Wally', 'Edie', 'Kit', 'Noor', 'Sami', 'Zadie', 'Ravi', 'Lena', 'Koji'];

/** Advanced mode: pick one after every diamond rush or bandit raid you beat. */
export const CARDS: Card[] = [
  { id: 'strong', icon: '💪', name: 'Strong arms', note: 'You hit 25% harder.', max: 5 },
  { id: 'tough', icon: '❤️', name: 'Tough', note: 'You get hurt 15% less.', max: 4 },
  { id: 'poker', icon: '😐', name: 'Poker face', note: 'Selling diamonds is 12% less suspicious.', max: 4 },
  { id: 'price', icon: '🤝', name: 'Good deals', note: 'Diamonds sell for 10% more.', max: 5 },
  { id: 'walls', icon: '🧱', name: 'Thick walls', note: 'New walls are 40% stronger.', max: 4 },
];

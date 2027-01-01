// Zero to King: the people, places, shop, kingdoms and choices.
import type { BlockyLook } from '../../hub/blocky';

export interface Rect { x: number; y: number; w: number; h: number }
export type KId = 'swamp' | 'hills' | 'snow';
export type Place = 'town' | KId;

export const TOWN = { w: 2400, h: 1800 };
export const LAND = { w: 1800, h: 1350 };
export const sizeOf = (p: Place) => (p === 'town' ? TOWN : LAND);

/** Everything with walls in town. x, y is the middle of the front edge (the door). */
export interface Spot { id: string; kind: 'home' | 'castle' | 'shop' | 'bakery' | 'office'; x: number; y: number; w: number; d: number; wall: string; roof: string }
export const SPOTS: Spot[] = [
  { id: 'castle', kind: 'castle', x: 1200, y: 400, w: 440, d: 130, wall: '#b9bccb', roof: '#5a4fb0' },
  { id: 'office', kind: 'office', x: 1590, y: 470, w: 170, d: 80, wall: '#f0e2c0', roof: '#8a3a9a' },
  { id: 'shop', kind: 'shop', x: 1640, y: 850, w: 180, d: 80, wall: '#f3dcb0', roof: '#2f8f8a' },
  { id: 'bakery', kind: 'bakery', x: 1560, y: 1180, w: 170, d: 80, wall: '#ffe6c4', roof: '#d9763a' },
  { id: 'h0', kind: 'home', x: 420, y: 500, w: 150, d: 72, wall: '#f2e3c6', roof: '#b8503c' },
  { id: 'h1', kind: 'home', x: 780, y: 440, w: 140, d: 72, wall: '#e9d3b2', roof: '#7a5a3a' },
  { id: 'h2', kind: 'home', x: 330, y: 880, w: 150, d: 72, wall: '#f5e8d2', roof: '#4c7a9a' },
  { id: 'h3', kind: 'home', x: 830, y: 1330, w: 150, d: 72, wall: '#efd9b8', roof: '#a8483a' },
  { id: 'h4', kind: 'home', x: 1200, y: 1450, w: 140, d: 72, wall: '#f2e3c6', roof: '#5f8a45' },
  { id: 'h5', kind: 'home', x: 1640, y: 1560, w: 150, d: 72, wall: '#e9d3b2', roof: '#c07a34' },
  { id: 'h6', kind: 'home', x: 2060, y: 1250, w: 150, d: 72, wall: '#f5e8d2', roof: '#8a4a6a' },
  { id: 'h7', kind: 'home', x: 2110, y: 860, w: 140, d: 72, wall: '#efd9b8', roof: '#4c7a9a' },
  { id: 'h8', kind: 'home', x: 2030, y: 480, w: 150, d: 72, wall: '#f2e3c6', roof: '#b8503c' },
  { id: 'h9', kind: 'home', x: 560, y: 1160, w: 140, d: 72, wall: '#e9d3b2', roof: '#5f8a45' },
];
export const HOMES = SPOTS.filter((s) => s.kind === 'home');
export const spot = (id: string) => SPOTS.find((s) => s.id === id)!;
export const FOUNTAIN = { x: 1200, y: 900, r: 78 };
export const STAGE = { x: 780, y: 860, w: 220, d: 90 };
export const PIGS = { x: 390, y: 1520, w: 300, d: 170 };
export const POND = { x: 2140, y: 1600, rx: 170, ry: 95 };

const L = (skin: string, hair: string, shirt: string, pants: string, style: BlockyLook['style'] = 'short', more: Partial<BlockyLook> = {}): BlockyLook => ({ skin, hair, shirt, pants, style, ...more });
export const PEOPLE: { name: string; look: BlockyLook }[] = [
  { name: 'Baron Grumbleton', look: L('#f2c9a0', '#8a8a94', '#6b2f7a', '#2c2438', 'bald', { hat: '#3a2348', hatKind: 'top', trim: '#e8c66a' }) },
  { name: 'Granny Turnip', look: L('#f6d7b8', '#e6e6ea', '#b86a8a', '#6a4a5a', 'bun', { glasses: true }) },
  { name: 'Olaf the Blacksmith', look: L('#c68a5a', '#2a1a10', '#5a5a66', '#3a3230', 'bald') },
  { name: 'Posy Picklewick', look: L('#f2c9a0', '#e0743c', '#7ac06a', '#4a6a3a', 'long') },
  { name: 'Farmer Clodwell', look: L('#e0a878', '#8a5a2b', '#c8503c', '#3c5a8a', 'short', { hat: '#d8b45a' }) },
  { name: 'Mim the Milkmaid', look: L('#f6d7b8', '#e8c66a', '#8ab8e0', '#e8e4da', 'bun') },
  { name: 'Nettle', look: L('#9a6440', '#2a1a10', '#d88a3a', '#5a4030', 'curly') },
  { name: 'Barnaby Boggs', look: L('#e0a878', '#5a3618', '#7a7a4a', '#4a4230', 'spiky') },
  { name: 'Old Fishwick', look: L('#f2c9a0', '#d8d8d8', '#3a6a7a', '#2f4048', 'bald', { hat: '#2f5060' }) },
  { name: 'Tilly Thimble', look: L('#c68a5a', '#5a2a4a', '#c86ab0', '#6a3a6a', 'long') },
  { name: 'Rufus', look: L('#6b4428', '#1a1210', '#4a9a6a', '#2f4a3a', 'curly') },
  { name: 'Wendeline', look: L('#f6d7b8', '#a86b2d', '#e0c04a', '#8a6a2a', 'long') },
  { name: 'Guard Gus', look: L('#e0a878', '#5a3618', '#8a92a6', '#4a5066', 'short', { hat: '#9aa3b4', hatKind: 'helmet', trim: '#c83a3a' }) },
  { name: 'Guard Greta', look: L('#9a6440', '#2a1a10', '#8a92a6', '#4a5066', 'long', { hat: '#9aa3b4', hatKind: 'helmet', trim: '#c83a3a' }) },
  { name: 'Pip', look: L('#f2c9a0', '#e8c66a', '#e0644a', '#4a5a8a', 'spiky') },
  { name: 'Dot', look: L('#6b4428', '#1a1210', '#f0a8c8', '#8a4a7a', 'bun') },
  { name: 'Brother Mumble', look: L('#f2c9a0', '#5a3618', '#7a5a3a', '#5a4028', 'none', { hat: '#6a4a2e', hatKind: 'hood' }) },
  { name: 'Lady Snootington', look: L('#f6d7b8', '#f0f0f4', '#d8a8e0', '#a878b8', 'bun', { trim: '#ffe08a' }) },
  { name: 'Jasper Jinks', look: L('#c68a5a', '#e0443c', '#3a8ac0', '#c8a03a', 'spiky') },
  { name: 'Hilda Hammerstrong', look: L('#e0a878', '#a86b2d', '#9a4a3a', '#4a3a3a', 'long', { trim: '#3a2a20' }) },
];

export const FOODS = ['🍅', '🥚', '🐟', '🧀', '🥬', '🍞', '🍌', '👢'];
export const INSULTS = ['Boo!', 'Take that!', 'Pew, it\'s YOU!', 'Go home!', 'Catch, stinker!', 'You again?!', 'Yuck!', 'Have some lunch!', 'Splat you!'];
export const CHEERS = ['Hooray, it\'s you!', 'You\'re the best!', 'We love you!', 'My hero!', 'Can I have your autograph?', 'Looking good!', 'You should be king!'];
export const MEH = ['Hmph.', 'Oh. Hello.', 'You smell a bit better today.', 'Maybe you\'re not so bad.', 'Nice weather.'];

export const RANKS: { at: number; name: string; icon: string; note: string }[] = [
  { at: 0, name: 'Town Stinker', icon: '🤢', note: 'Everybody throws moldy food at you.' },
  { at: 14, name: 'Nobody', icon: '😒', note: 'You can play on the stage now!' },
  { at: 28, name: 'Not So Bad', icon: '😐', note: 'Fewer people are throwing food.' },
  { at: 42, name: 'Good Neighbor', icon: '🙂', note: 'Fans start tossing flowers and coins.' },
  { at: 56, name: 'Town Favorite', icon: '😄', note: 'The town trusts you to stop bandits.' },
  { at: 70, name: 'Superstar', icon: '🤩', note: 'You\'re popular! You can buy your own kingdom at the Royal Land Office.' },
];
export const BUY_AT = 70;

export type FavorKind = 'chicken' | 'pie' | 'rats' | 'water' | 'fix' | 'ring';
export const FAVORS: Record<FavorKind, { ask: string; pay: number }> = {
  chicken: { ask: 'My chicken ran away! Catch it and bring it back.', pay: 16 },
  pie: { ask: 'Take this pie to {to}. Don\'t let it get splatted!', pay: 16 },
  rats: { ask: 'Rats! Bonk all 5 of them for me!', pay: 18 },
  water: { ask: 'My garden is thirsty. Bring 2 buckets from the fountain.', pay: 15 },
  fix: { ask: 'My fence is broken. Hammer it when the mark is in the green!', pay: 15 },
  ring: { ask: 'I lost my ring in a bush! Look in the sparkly ones.', pay: 17 },
};

export type ItemId = 'outfit' | 'boots' | 'basket' | 'umbrella' | 'broom';
export const SHOP: { id: ItemId; icon: string; names: string[]; costs: number[]; note: string }[] = [
  { id: 'outfit', icon: '👕', names: ['Smelly Rags', 'Clean Shirt', 'Nice Tunic', 'Fancy Coat'], costs: [25, 80, 200], note: 'People like you faster (+20% each)' },
  { id: 'boots', icon: '🥾', names: ['Bare Feet', 'Old Boots', 'Good Boots', 'Racing Boots'], costs: [20, 60, 150], note: 'Walk faster' },
  { id: 'basket', icon: '🧺', names: ['Little Basket', 'Big Basket', 'Giant Basket', 'Golden Basket'], costs: [20, 60, 150], note: 'Carry more moldy food, and pigs pay more for it' },
  { id: 'umbrella', icon: '☂️', names: ['No Umbrella', 'Umbrella', 'Strong Umbrella', 'Iron Umbrella'], costs: [40, 110, 260], note: 'Blocks a splat by itself, then needs a rest' },
  { id: 'broom', icon: '🧹', names: ['Broom', 'Mighty Mop', 'Wooden Sword', 'Steel Sword', 'Royal Scepter'], costs: [30, 120, 500, 1600], note: 'Bonk harder and throw food back harder' },
];
export const BREAD = 6;
export const OUTFIT_COLORS = ['#8a7350', '#e9e4d4', '#3f8f5a', '#7a3fb0'];

export interface Kingdom { id: KId; name: string; icon: string; price: number; note: string; ground: string; dark: string; path: string; tree: string; gift: number; happy: number; earn: number }
export const KINGDOMS: Kingdom[] = [
  { id: 'swamp', name: 'Soggybottom', icon: '🐸', price: 300, note: 'Cheap and damp. The frogs come free.', ground: '#7f9d5a', dark: '#6b8a4c', path: '#a08a62', tree: '#4c7a44', gift: 120, happy: 0, earn: 1 },
  { id: 'hills', name: 'Sunnyhill', icon: '🌻', price: 900, note: 'Happy people and lots of flowers. Earns 25% more.', ground: '#96cc62', dark: '#82ba52', path: '#dcbc84', tree: '#3f9a4a', gift: 300, happy: 10, earn: 1.25 },
  { id: 'snow', name: 'Frostcrown', icon: '❄️', price: 2500, note: 'A snowy mountain kingdom with silver mines. Earns 60% more.', ground: '#e6eef6', dark: '#d3dfec', path: '#b9c2d2', tree: '#4a7f78', gift: 600, happy: 0, earn: 1.6 },
];
export const kingdom = (id: KId) => KINGDOMS.find((k) => k.id === id)!;

export type BKind = 'castle' | 'house' | 'farm' | 'market' | 'tower' | 'statue' | 'fair';
export const BUILDS: Record<BKind, { name: string; icon: string; base: number; note: string; w: number; d: number }> = {
  castle: { name: 'Castle', icon: '🏰', base: 0, note: 'Other buildings can only be as high as your castle', w: 300, d: 110 },
  house: { name: 'Houses', icon: '🏠', base: 30, note: '5 more people can move in', w: 170, d: 74 },
  farm: { name: 'Farm', icon: '🌾', base: 28, note: 'Feeds 12 more people', w: 190, d: 84 },
  market: { name: 'Market', icon: '🛒', base: 45, note: 'Everyone pays 35% more', w: 180, d: 74 },
  tower: { name: 'Tower', icon: '🏹', base: 40, note: 'Shoots the Moldy Army', w: 84, d: 60 },
  statue: { name: 'Statue of You', icon: '🗿', base: 35, note: 'People are happier (+6)', w: 90, d: 56 },
  fair: { name: 'Fun Fair', icon: '🎡', base: 55, note: 'People are a lot happier (+9)', w: 180, d: 74 },
};
export const CASTLES = ['', 'Leaky Hut', 'Wooden Fort', 'Stone Keep', 'Grand Castle', 'Royal Palace'];
export const CASTLE_COST = [0, 200, 650, 1700, 3800];
export const CASTLE_PEOPLE = [0, 8, 16, 26, 38];
const STEPS = [1, 2.6, 6.5, 14, 28];
export const buildCost = (k: BKind, lv: number) => (k === 'castle' ? CASTLE_COST[lv] : Math.round((BUILDS[k].base * STEPS[lv]) / 5) * 5);

const PLOTS: { kind: BKind; x: number; y: number }[] = [
  { kind: 'castle', x: 900, y: 400 },
  { kind: 'house', x: 500, y: 640 }, { kind: 'house', x: 1300, y: 640 },
  { kind: 'farm', x: 420, y: 960 }, { kind: 'market', x: 1240, y: 960 },
  { kind: 'statue', x: 900, y: 700 }, { kind: 'fair', x: 780, y: 1130 },
  { kind: 'tower', x: 240, y: 760 }, { kind: 'tower', x: 1560, y: 800 },
];
/** Each kingdom is laid out a little differently. */
export const plotsOf = (k: KId) => PLOTS.map((p) => {
  if (k === 'hills') return { ...p, x: LAND.w - p.x };
  if (k === 'snow') return { ...p, x: p.x + (p.kind === 'farm' ? 60 : p.kind === 'market' ? 120 : 0), y: p.y + (p.kind === 'house' ? -40 : p.kind === 'fair' ? 40 : 0) };
  return p;
});

export interface Choice { label: string; say: string; gold?: number; happy?: number; people?: number }
/** Gold is in tens of seconds of income, so it stays worth it as you grow. */
export const ASKS: { who: string; text: string; a: Choice; b: Choice }[] = [
  { who: '🐐', text: 'Your Majesty, my goat ate the royal flag. Should it be punished?', a: { label: 'Make it Sir Goat', say: 'Sir Goat bows. Everyone loves it!', happy: 12 }, b: { label: 'Make me pay', say: 'You get some coins. The goat looks sad.', gold: 2, happy: -5 } },
  { who: '🎉', text: 'Can we have a pajama party in the castle?', a: { label: 'Yes! Everyone!', say: 'Best night ever. Somebody broke a lamp.', happy: 15, gold: -1.5 }, b: { label: 'No, bedtime', say: 'Awww...', happy: -6 } },
  { who: '🧙', text: 'I am a wizard. I can turn your soup into gold!', a: { label: 'Try it', say: 'It worked! Dinner is very crunchy.', gold: 3 }, b: { label: 'I like soup', say: 'A wise ruler. Everyone shares the soup.', happy: 8 } },
  { who: '👶', text: 'We\'re a family with nowhere to live. Can we stay?', a: { label: 'Welcome home!', say: 'They move in and wave at everybody.', people: 3, happy: 4 }, b: { label: 'We\'re full', say: 'They walk off slowly.', happy: -8 } },
  { who: '🦆', text: 'Ducks have taken over the bath house!', a: { label: 'It\'s theirs now', say: 'The Royal Duck Spa is a big hit.', happy: 10, gold: -1 }, b: { label: 'Sell duck tickets', say: 'People pay to see the ducks!', gold: 2.5 } },
  { who: '🎻', text: 'I wrote a song about when people threw moldy food at you.', a: { label: 'Sing it loud', say: 'You laugh the hardest. People respect that.', happy: 14 }, b: { label: 'Sell the song', say: 'It\'s number one in three kingdoms.', gold: 2.5, happy: -2 } },
  { who: '🍰', text: 'I baked a cake as big as a horse. What now?', a: { label: 'Cake for all!', say: 'Everybody gets a slice. Even the horse.', happy: 13, gold: -1 }, b: { label: 'Sell slices', say: 'Sold out in a minute.', gold: 3 } },
  { who: '🕳️', text: 'I dug a very deep hole. I don\'t know why.', a: { label: 'Look inside', say: 'There was treasure at the bottom!', gold: 3 }, b: { label: 'Make it a pool', say: 'Splash! Summer is saved.', happy: 11, gold: -1 } },
  { who: '🧦', text: 'All the socks in the kingdom are missing!', a: { label: 'Buy new socks', say: 'Warm toes, warm hearts.', happy: 12, gold: -1.5 }, b: { label: 'Barefoot day!', say: 'Fun at first. Then somebody stepped on a rock.', happy: -4, gold: 1 } },
  { who: '🐉', text: 'A baby dragon followed me home. Can I keep it?', a: { label: 'Yes, and name it', say: 'Toasty lights all the lamps for free.', happy: 10, gold: 1 }, b: { label: 'Send it home', say: 'Its mom leaves a bag of gold as a thank you!', gold: 3.5 } },
];

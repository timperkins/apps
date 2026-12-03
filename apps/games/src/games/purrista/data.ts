// Purrista: the numbers. Drinks, cats, decorations and café upgrades, with their prices.

export interface Drink {
  id: string;
  name: string;
  price: number; // coins a customer pays
  cost: number; // coins to add it to the menu (0 = on the menu from the start)
  cup: string; // cup colour
  liquid: string;
  top?: string; // foam / cream colour
  extra?: 'boba' | 'kitty' | 'leaf' | 'straw' | 'marsh';
}

export const DRINKS: Drink[] = [
  { id: 'coffee', name: 'Coffee', price: 5, cost: 0, cup: '#ffffff', liquid: '#6b3e22' },
  { id: 'cocoa', name: 'Cocoa', price: 6, cost: 0, cup: '#ff8fa8', liquid: '#7a4630', top: '#fff4ea', extra: 'marsh' },
  { id: 'milktea', name: 'Milk Tea', price: 8, cost: 30, cup: '#9ad7ff', liquid: '#d9a873' },
  { id: 'matcha', name: 'Matcha', price: 10, cost: 60, cup: '#f4e7c8', liquid: '#8fcf5a', top: '#c8ef9c', extra: 'leaf' },
  { id: 'strawberry', name: 'Strawberry Milk', price: 12, cost: 90, cup: '#ffffff', liquid: '#ffaac4', extra: 'straw' },
  { id: 'kitty', name: 'Kitty Latte', price: 15, cost: 130, cup: '#ffd36b', liquid: '#c88a55', top: '#fff1dc', extra: 'kitty' },
  { id: 'boba', name: 'Boba Tea', price: 18, cost: 180, cup: '#e8f6ff', liquid: '#e9b98a', extra: 'boba' },
];

export type Pattern = 'solid' | 'tabby' | 'patches' | 'points' | 'tux';

export interface CatKind {
  id: string;
  name: string;
  cost: number; // 0 = your first cat
  fur: string;
  dark: string; // stripes, patches, points
  pattern: Pattern;
  eye: string;
  blurb: string;
}

export const CATS: CatKind[] = [
  { id: 'mochi', name: 'Mochi', cost: 0, fur: '#fbf6ee', dark: '#f0d2a8', pattern: 'patches', eye: '#6fb8ff', blurb: 'Soft and sleepy. Loves warm laps.' },
  { id: 'biscuit', name: 'Biscuit', cost: 30, fur: '#f5a54a', dark: '#d9792a', pattern: 'tabby', eye: '#7ccf5a', blurb: 'An orange goof who chases everything.' },
  { id: 'pepper', name: 'Pepper', cost: 50, fur: '#2f2a35', dark: '#1d1922', pattern: 'solid', eye: '#ffd23a', blurb: 'A tiny shadow with big yellow eyes.' },
  { id: 'patches', name: 'Patches', cost: 80, fur: '#fbf6ee', dark: '#e0803a', pattern: 'patches', eye: '#7ccf5a', blurb: 'A calico who naps in sunbeams.' },
  { id: 'smokey', name: 'Smokey', cost: 110, fur: '#9aa1ad', dark: '#7a808c', pattern: 'tabby', eye: '#ffb03a', blurb: 'Grey, fluffy and very polite.' },
  { id: 'luna', name: 'Luna', cost: 150, fur: '#f4ead8', dark: '#6b4a3a', pattern: 'points', eye: '#5aa9ff', blurb: 'Chatty and fancy. Says mrrp a lot.' },
  { id: 'tux', name: 'Tux', cost: 200, fur: '#25222b', dark: '#ffffff', pattern: 'tux', eye: '#9be35a', blurb: 'Always dressed up for the café.' },
  { id: 'maple', name: 'Maple', cost: 260, fur: '#5a3a2a', dark: '#e0903a', pattern: 'patches', eye: '#ffb03a', blurb: 'A tortie who loves the fish tank.' },
];

export interface Decor {
  id: string;
  name: string;
  cost: number;
  icon: string;
  blurb: string;
}

export const DECOR: Decor[] = [
  { id: 'plants', name: 'Plants', cost: 20, icon: '🪴', blurb: 'Leafy friends by the door and from the ceiling.' },
  { id: 'yarn', name: 'Yarn Basket', cost: 25, icon: '🧶', blurb: 'Cats come over to bat the yarn around.' },
  { id: 'paintings', name: 'Cat Paintings', cost: 30, icon: '🖼️', blurb: 'Fancy portraits of fancy cats.' },
  { id: 'beds', name: 'Cat Beds', cost: 40, icon: '🛏️', blurb: 'Two puffy beds for nap time.' },
  { id: 'rug', name: 'Cozy Rug', cost: 45, icon: '🟣', blurb: 'A big round rug under the tables.' },
  { id: 'cushion', name: 'Window Cushion', cost: 50, icon: '🪟', blurb: 'The best spot to watch the sky.' },
  { id: 'lights', name: 'String Lights', cost: 55, icon: '✨', blurb: 'Twinkly lights, extra pretty at night.' },
  { id: 'neon', name: 'Neon Cat Sign', cost: 60, icon: '🐈', blurb: 'A glowing cat over the counter.' },
  { id: 'bookshelf', name: 'Bookshelf', cost: 70, icon: '📚', blurb: 'Books to read with your drink.' },
  { id: 'lamps', name: 'Hanging Lamps', cost: 80, icon: '💡', blurb: 'Warm glowing lamps for the evening.' },
  { id: 'fishtank', name: 'Fish Tank', cost: 90, icon: '🐠', blurb: 'Cats sit and watch the fish. Just watch!' },
  { id: 'cattree', name: 'Cat Tree', cost: 100, icon: '🌳', blurb: 'A tall tower to climb and nap on.' },
  { id: 'record', name: 'Record Player', cost: 120, icon: '🎵', blurb: 'Plays soft, chill music.' },
];

export interface Wallpaper {
  id: string;
  name: string;
  cost: number;
  wall: string;
  stripe: string;
  trim: string;
}

export const WALLPAPERS: Wallpaper[] = [
  { id: 'cream', name: 'Cream', cost: 0, wall: '#fbe9cf', stripe: '#f5dcb8', trim: '#b9825a' },
  { id: 'mint', name: 'Mint', cost: 15, wall: '#d6f2e2', stripe: '#c2e9d3', trim: '#5f9e83' },
  { id: 'peach', name: 'Peach', cost: 15, wall: '#ffd9cc', stripe: '#ffc8b6', trim: '#c4725a' },
  { id: 'lavender', name: 'Lavender', cost: 15, wall: '#e6dcff', stripe: '#d8caff', trim: '#8a6fc4' },
  { id: 'sky', name: 'Sky', cost: 15, wall: '#d4ecff', stripe: '#c0e0ff', trim: '#5a8ac4' },
];

/** Price of the next extra table. You start with 2 tables (4 seats). */
export const TABLE_COSTS = [40, 80, 130];

export interface Upgrade {
  id: string;
  name: string;
  cost: number;
  icon: string;
  blurb: string;
  needs?: string;
}

export const UPGRADES: Upgrade[] = [
  { id: 'tipjar', name: 'Tip Jar', cost: 80, icon: '🫙', blurb: 'Every customer tips 2 more coins.' },
  { id: 'helper', name: 'Barista Cat', cost: 150, icon: '☕', blurb: 'A cat in an apron serves a drink by itself every 8 seconds.' },
  { id: 'helper2', name: 'Speedy Whisk', cost: 300, icon: '🥄', blurb: 'The Barista Cat serves every 4 seconds.', needs: 'helper' },
];

export type CritterKind = 'bunny' | 'bear' | 'fox' | 'frog' | 'panda' | 'owl' | 'pig' | 'mouse';
export const CRITTERS: { kind: CritterKind; colors: string[] }[] = [
  { kind: 'bunny', colors: ['#ffffff', '#e8d6c4', '#c9b6a6'] },
  { kind: 'bear', colors: ['#a8744a', '#c99a6a', '#7a5238'] },
  { kind: 'fox', colors: ['#f08a3a', '#e8a04a'] },
  { kind: 'frog', colors: ['#7ccf5a', '#5fbf8a'] },
  { kind: 'panda', colors: ['#ffffff'] },
  { kind: 'owl', colors: ['#b08a6a', '#8a7a9a'] },
  { kind: 'pig', colors: ['#ffb8c8', '#ffc8a8'] },
  { kind: 'mouse', colors: ['#b8b8c4', '#d8c8b8'] },
];
export const SHIRTS = ['#ff8fa8', '#7cc8ff', '#ffd36b', '#a8e08a', '#c8a8ff', '#ffa86b', '#6fd8c8', '#ff6b8a'];

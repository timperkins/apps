// Haunted House numbers (Tim's handwritten page): spooky items make the house scarier, scarier houses bring
// more people, you pick the ticket price (too high and fewer people come), a bigger house holds more items and
// more people, and posters and signs bring bonus customers. The goal is 10,000,000,000 g.coins.
// No DOM in here, so the numbers can be checked on their own.

export const GOAL = 10_000_000_000;

export interface Item {
  id: string;
  name: string;
  emoji: string;
  /** Scare points for each one. */
  scare: number;
  /** Price of the first one; each one after costs 15% more. */
  cost: number;
  /** The smallest house it fits in (index into HOUSES). */
  house: number;
  blurb: string;
}

export const ITEMS: Item[] = [
  { id: 'web', name: 'Spider Webs', emoji: '🕸️', scare: 1, cost: 10, house: 0, blurb: 'Sticky and creepy, in every corner.' },
  { id: 'pumpkin', name: "Jack-o'-Lantern", emoji: '🎃', scare: 4, cost: 75, house: 0, blurb: 'A grinning pumpkin on the porch.' },
  { id: 'door', name: 'Creaky Door', emoji: '🚪', scare: 12, cost: 450, house: 1, blurb: 'Creeeeak... it opens by itself.' },
  { id: 'bats', name: 'Bats', emoji: '🦇', scare: 35, cost: 2_800, house: 1, blurb: 'They swoop around the roof.' },
  { id: 'skeleton', name: 'Skeleton', emoji: '💀', scare: 100, cost: 18_000, house: 2, blurb: 'Rattles its bones at the window.' },
  { id: 'coffin', name: 'Coffin', emoji: '⚰️', scare: 300, cost: 120_000, house: 2, blurb: 'Something knocks from inside.' },
  { id: 'cauldron', name: "Witch's Cauldron", emoji: '🧪', scare: 900, cost: 800_000, house: 3, blurb: 'Bubbling green goo.' },
  { id: 'ghost', name: 'Ghost', emoji: '👻', scare: 2_700, cost: 5_500_000, house: 3, blurb: 'Floats through the walls. BOO!' },
  { id: 'zombie', name: 'Zombie', emoji: '🧟', scare: 8_000, cost: 38_000_000, house: 4, blurb: 'Shuffles out of the garden.' },
  { id: 'vampire', name: 'Vampire', emoji: '🧛', scare: 24_000, cost: 260_000_000, house: 4, blurb: 'Lives in the attic. Hates garlic.' },
  { id: 'mirror', name: 'Haunted Mirror', emoji: '🪞', scare: 72_000, cost: 1_800_000_000, house: 5, blurb: 'Your reflection waves... but you didn\'t.' },
  { id: 'organ', name: 'Phantom Organ', emoji: '🎹', scare: 220_000, cost: 12_000_000_000, house: 6, blurb: 'Plays spooky music all night long.' },
];

export interface House {
  name: string;
  /** Price to move up to this house. */
  cost: number;
  /** The most people that can go through each second. */
  cap: number;
  /** Every item's scare counts this many times. */
  mult: number;
}

export const HOUSES: House[] = [
  { name: 'Little House', cost: 0, cap: 1, mult: 1 },
  { name: 'Old Cottage', cost: 600, cap: 2.5, mult: 1.25 },
  { name: 'Creepy Farmhouse', cost: 25_000, cap: 5, mult: 1.6 },
  { name: 'Spooky Manor', cost: 900_000, cap: 9, mult: 2 },
  { name: 'Haunted Mansion', cost: 30_000_000, cap: 16, mult: 2.5 },
  { name: 'Dark Castle', cost: 900_000_000, cap: 28, mult: 3.2 },
  { name: 'Ghost Palace', cost: 4_000_000_000, cap: 50, mult: 4 },
];

export interface Ad {
  id: string;
  name: string;
  emoji: string;
  /** Extra customers per level (0.1 = +10%). */
  bonus: number;
  /** Price of level 1; each level after costs 4 times more. */
  cost: number;
  blurb: string;
}

export const AD_MAX = 5;
export const ADS: Ad[] = [
  { id: 'posters', name: 'Posters', emoji: '📜', bonus: 0.1, cost: 40, blurb: 'Taped to every lamp post in town.' },
  { id: 'signs', name: 'Signs', emoji: '🪧', bonus: 0.15, cost: 500, blurb: '"HAUNTED HOUSE → THIS WAY"' },
  { id: 'flyers', name: 'Flyers', emoji: '📰', bonus: 0.2, cost: 8_000, blurb: 'In every mailbox.' },
  { id: 'billboard', name: 'Billboard', emoji: '🖼️', bonus: 0.3, cost: 150_000, blurb: 'A giant spooky face by the highway.' },
  { id: 'radio', name: 'Radio Ad', emoji: '📻', bonus: 0.4, cost: 3_000_000, blurb: '"Come... if you dare! Mwahaha!"' },
  { id: 'tv', name: 'TV Commercial', emoji: '📺', bonus: 0.6, cost: 70_000_000, blurb: 'Screaming people on every channel.' },
  { id: 'blimp', name: 'Spooky Blimp', emoji: '🎈', bonus: 1, cost: 1_500_000_000, blurb: 'A glowing ghost blimp over the whole city.' },
];

export interface State {
  v: 1;
  coins: number;
  /** Every g.coin ever earned. */
  made: number;
  visitors: number;
  house: number;
  items: Record<string, number>;
  ads: Record<string, number>;
  /** Ticket price in g.coins. */
  price: number;
  /** Has the price been changed by hand? Until then it follows the fair price. */
  priceSet: boolean;
  won: boolean;
  /** Seconds played. */
  time: number;
  savedAt: number;
}

export function fresh(): State {
  return { v: 1, coins: 15, made: 0, visitors: 0, house: 0, items: {}, ads: {}, price: 1, priceSet: false, won: false, time: 0, savedAt: Date.now() };
}

export const itemPrice = (s: State, it: Item) => Math.ceil(it.cost * 1.15 ** (s.items[it.id] ?? 0));
export const adPrice = (s: State, ad: Ad) => Math.ceil(ad.cost * 4 ** (s.ads[ad.id] ?? 0));

export function scare(s: State) {
  let n = 0;
  for (const it of ITEMS) n += (s.items[it.id] ?? 0) * it.scare;
  return n * HOUSES[s.house].mult;
}

export function adMult(s: State) {
  let m = 1;
  for (const ad of ADS) m += (s.ads[ad.id] ?? 0) * ad.bonus;
  return m;
}

/** What people think a ticket is worth: scarier is worth more. */
export const fairPrice = (s: State) => Math.max(1, roundNice(1 + scare(s) * 0.2));

/** How the price changes the crowd: a little cheaper brings a few more, too much slows them right down. */
export function priceFactor(price: number, fair: number) {
  const r = price / fair;
  if (r <= 1) return 1 + (1 - r) * 0.5;
  return 1 / (r * r * r);
}

/** People wanting to come each second, before the house's limit. */
export function wanted(s: State) {
  return (0.25 + Math.sqrt(scare(s)) * 0.12) * adMult(s) * priceFactor(s.price, fairPrice(s));
}

/** People going through each second. */
export const visitorRate = (s: State) => Math.min(HOUSES[s.house].cap, wanted(s));
export const income = (s: State) => visitorRate(s) * s.price;
export const houseFull = (s: State) => wanted(s) > HOUSES[s.house].cap;

export type Mood = 'cheap' | 'fair' | 'pricey' | 'tooMuch';
export function mood(s: State): Mood {
  const r = s.price / fairPrice(s);
  if (r < 0.8) return 'cheap';
  if (r <= 1.15) return 'fair';
  if (r <= 1.8) return 'pricey';
  return 'tooMuch';
}

/** 2 significant figures, so prices look like 12, 340 or 5,600. */
export function roundNice(n: number) {
  if (n < 10) return Math.round(n);
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
}

export function stepPrice(price: number, up: boolean) {
  let next = roundNice(up ? price * 1.1 : price / 1.1);
  if (next === price) next = price + (up ? 1 : -1);
  return Math.max(1, next);
}

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa'];
export function fmt(n: number) {
  n = Math.floor(n);
  if (n < 10_000) return n.toLocaleString('en-US');
  let u = 0;
  while (n >= 1000 && u < UNITS.length - 1) {
    n /= 1000;
    u++;
  }
  return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + UNITS[u];
}
export const full = (n: number) => Math.floor(n).toLocaleString('en-US');

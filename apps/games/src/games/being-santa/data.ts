// Being Santa: the numbers. Everything that balances the game lives here.

export const MAX_PLAYERS = 6; // one Santa and up to 5 kids

/** Santa's walking speed in tiles a second, before upgrades. Kids get 1.10x Santa's base speed (Tim's page). */
export const SANTA_SPEED = 3.4;
export const KID_SPEED = SANTA_SPEED * 1.1;
export const RADIUS = 0.3;

/** Seen by a kid: this long to get out of sight before you're caught. */
export const SEEN_SECONDS = 3;
/** Caught: lose this much of your toys and coal. */
export const CAUGHT_LOSS = 0.75;
/** After being caught, the next house gives this many times the cookies. */
export const CAUGHT_BONUS = 1.25;
/** On real Christmas (December 25th), all cookies are worth 10x. */
export const XMAS_MULT = 10;
/** Milk next to the cookies doubles the cookies from that house. */
export const MILK_CHANCE = 0.35;
export const WINDUPS_PER_HOUSE = 3;

/** Player kids: tap space this many times, or hold it this many seconds, to wake up. */
export const WAKE_TAPS = 30;
export const WAKE_HOLD = 20;
/** Nobody can wake in the first few seconds after Santa lands. */
export const GRACE = 3;

export const FLY_SECONDS = 2.8;
export const CAUGHT_SECONDS = 2.6;

export type SantaUpgrade = 'speed' | 'quiet' | 'workshop' | 'mines';
export const SANTA_UPGRADES: { k: SantaUpgrade; place: 'santa' | 'workshop' | 'mines'; icon: string; name: string; what: string; base: number; max: number }[] = [
  { k: 'speed', place: 'santa', icon: '👢', name: 'Fast boots', what: 'Santa walks 8% faster', base: 12, max: 8 },
  { k: 'quiet', place: 'santa', icon: '🤫', name: 'Quiet steps', what: 'Sleeping kids wake 12% slower', base: 10, max: 6 },
  { k: 'workshop', place: 'workshop', icon: '🧝', name: 'More elves', what: 'The workshop makes toys faster', base: 8, max: 10 },
  { k: 'mines', place: 'mines', icon: '⛏️', name: 'Bigger mine', what: 'The mines dig coal faster', base: 8, max: 10 },
];
/** Cookies for the next level of an upgrade at level `lv` (levels start at 0). */
export const upgradeCost = (base: number, lv: number) => Math.round(base * Math.pow(1.55, lv));
/** Toys a second from the workshop, coal a second from the mines. */
export const toyRate = (lv: number) => 0.12 + lv * 0.09;
export const coalRate = (lv: number) => 0.08 + lv * 0.07;
/** Clicks to make one toy or dig one coal by hand. */
export const HAND_CLICKS = 5;

export type KidUpgrade = 'feet' | 'light' | 'sleep';
export type TrapKind = 'bell' | 'sticky' | 'light';
export const KID_UPGRADES: { k: KidUpgrade; icon: string; name: string; what: string; base: number; max: number }[] = [
  { k: 'feet', icon: '👟', name: 'Fast slippers', what: 'Run 5% faster', base: 3, max: 5 },
  { k: 'light', icon: '🔦', name: 'Big flashlight', what: 'See farther and wider', base: 3, max: 5 },
  { k: 'sleep', icon: '⏰', name: 'Light sleeper', what: 'Wake up 10% faster', base: 3, max: 5 },
];
export const TRAPS: { k: TrapKind; icon: string; name: string; what: string; cost: number }[] = [
  { k: 'bell', icon: '🔔', name: 'Jingle trap', what: 'Rings when Santa steps on it and wakes every kid', cost: 2 },
  { k: 'sticky', icon: '🍯', name: 'Sticky trap', what: 'Santa gets stuck and slow for 3 seconds', cost: 2 },
  { k: 'light', icon: '💡', name: 'Light bomb', what: 'Bursts into light when Santa steps on it: everyone sees where he is for 10 seconds', cost: 2 },
];
export const TRAP_ICON: Record<TrapKind, string> = { bell: '🔔', sticky: '🍯', light: '💡' };
/** A light bomb shows where Santa is for this long. */
export const LIGHT_SECONDS = 10;

/** Bot kids each play their own way (Tim's page: "children have different strategies"). */
export type Strategy = 'wander' | 'tree' | 'cookies' | 'bomber';
export const STRATEGIES: { k: Strategy; icon: string; name: string }[] = [
  { k: 'wander', icon: '🚶', name: 'wanders around' },
  { k: 'tree', icon: '🎄', name: 'guards the tree' },
  { k: 'cookies', icon: '🍪', name: 'guards the cookies' },
  { k: 'bomber', icon: '💡', name: 'sets light bombs' },
];
/** Stray cookies lying around a house: each is worth this many (before multipliers). */
export const extraCookieValue = (hn: number) => 2 + Math.floor(hn / 2);
export const kidCost = (base: number, lv: number) => base * (lv + 1);
/** Kid toys (🧸) for catching Santa: the kid who caught him, and every other kid. */
export const CATCH_REWARD = 6;
export const TEAM_REWARD = 3;

export const KID_NAMES = ['Ava', 'Ben', 'Cora', 'Dex', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jack', 'Kai', 'Lila', 'Max', 'Nora', 'Owen', 'Pip', 'Quinn', 'Rosa', 'Sam', 'Tess', 'Uma', 'Vic', 'Wren', 'Zoe'];
export const KID_COLORS = ['#5aa0ff', '#ff7ab8', '#7ad67a', '#ffb24a', '#b48cff', '#4fd6d0'];

export const isChristmas = (d = new Date()) => d.getMonth() === 11 && d.getDate() === 25;

/** A small seeded random generator, so every device builds the same house from the same seed. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

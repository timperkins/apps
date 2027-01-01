// One-time boosts, bought with O-coins in the shop (shop.ts). Tim's page: "you use O-coins for bonus stuff (…start with
// bonus ammo, 1 time, etc. (like more money))". A boost is used up when it helps you, and then it's gone.
//
// A game with rounds asks takeBoost('id') when a round starts. A game that never ends gives onBoost('id', …) something
// to do, and it runs the moment there's a boost: when the game opens, or right after you buy one in the middle of it.
// Game rules that run in Node may import this file: there, nobody has a boost.
import { currentGame } from './mods/state';
import { spendOcoins } from './ocoins';

export interface Boost {
  id: string; icon: string; name: string; note: string; price: number;
  /** Works right away. Without it, it waits for the next round to start. */
  now?: boolean;
}

/** Works in every game; kept under "*". */
export const DOUBLE: Boost = { id: 'double', icon: '✌️', name: 'Double O-coins', note: 'The next game you finish pays twice as many O-coins.', price: 20, now: true };

const cash = (what = 'money', note = `A pile of ${what}, right now. The more you've made, the bigger it is.`, icon = '💰', price = 30): Boost[] =>
  [{ id: 'cash', icon, name: `Bonus ${what}`, note, price, now: true }];
const start = (id: string, icon: string, name: string, note: string, price = 20): Boost[] => [{ id, icon, name, note, price }];

export const BOOSTS: Record<string, Boost[]> = {
  // games with rounds: they help at the start of the next one
  battle: start('ammo', '🔫', 'Bonus ammo', 'Start the round with a pistol and 2 extra boxes of ammo.', 25),
  'build-royale': [...start('ammo', '🔫', 'Bonus ammo', 'Land with a pistol and 2 boxes of ammo.', 25), ...start('shield', '🛡️', 'Bonus shield', 'Start the round with half a shield.', 20)],
  'zombie-invasion': cash('money', '$150 for the shop, right now.'),
  'zomby-defender': cash('gems', '40 gems, right now.', '💎'),
  'ship-wars': cash('money', '$300 for the shop, right now.'),
  mine: start('cash', '💰', 'Bonus coins', 'Start the next round with 30 coins and 2 more apples.', 25),
  war: start('cash', '💰', 'Bonus gold', 'Start the next war with 150 more gold.', 30),
  'moonlight-mayhem': start('life', '💖', 'Second chance', 'Get back up once in your next night.', 25),
  'satchel-of-spells': start('cash', '💰', 'Bonus gold', 'Start the next run with 100 more gold.', 25),
  'brick-blitz': start('life', '❤️', 'Two more lives', 'Start the next game with 5 lives.', 20),
  'gem-grotto': start('moves', '👟', 'Five more moves', 'Five more moves in the next level.', 20),
  'boing-up': start('rocket', '🚀', 'Rocket start', 'Blast off at the start of the next game.', 15),
  'waddle-road': start('life', '🪶', 'Lucky feather', 'Saves you once on your next waddle.', 20),
  'lava-leap': start('life', '🧊', 'Ice shoes', 'Saves you once when the time runs out.', 20),
  doomvault: start('cash', '💰', 'Bonus gold', 'Start the next run with 60 gold.', 25),
  'tower-defence': start('cash', '💰', 'Bonus coins', 'Start the next map with 150 more coins.', 25),
  'kage-rush': start('life', '❤️', 'Two more hearts', 'Start the next run with 2 more hearts.', 20),
  'nova-blitz': start('ammo', '💣', 'Bonus bombs', 'Start the next game with 3 more nova bombs.', 20),
  'thunder-drift': start('nitro', '🔥', 'Full nitro', 'Start the next race with a full nitro tank.', 15),
  'fold-and-float': start('cash', '✨', 'Bonus glims', 'Start the next trip with 15 glims.', 15),
  'greatest-hits': start('cash', '💰', 'Bonus gold', 'Start the next new game with 60 more gold.', 25),
  'beat-bop': start('life', '🎵', 'Combo saver', 'Your first 5 misses in the next song keep your combo.', 15),
  bombots: start('ammo', '💣', 'Two more bots', 'Two more bombots in the next level.', 20),
  'hamster-hurl': [...start('fuel', '⛽', 'Bonus rocket fuel', 'Four more seconds of rocket fuel in the next throw.', 15), ...cash('coins')],
  // games that keep going: right away
  'stack-siege': cash('gold'), tanks: cash('diamonds', '100 diamonds, right now.', '💎'), tanks2: cash('diamonds', '100 diamonds, right now.', '💎'),
  'bauk-bauk': cash(), 'bubble-brew': cash('coins'), 'catch-it': cash('coins', '150 coins, right now.'), citys: cash(), 'coin-flip': cash('pennies'),
  lavalanche: cash('goo'), sweetotron: cash('candy', undefined, '🍬'), 'cookies-cookies': cash('cookies', undefined, '🍪'), starpoculeps: cash('stars', undefined, '⭐'),
  'haunted-house': cash('spooks', undefined, '👻'), slimepoculeps: cash('slime', undefined, '🟢'), hoardfire: cash('gold'),
  'diamond-mine': cash(), jarlings: cash('coins', '120 coins, right now.'), jobville: cash(), 'leviathan-lure': cash('coins'), 'miners-go': cash(), purrista: cash('coins'),
  robopoculeps: cash(), 'school-life': cash('money', '$100, right now.'), 'sprout-hollow': cash('petals', undefined, '🌸'), 'trade-winds': cash('gold'),
  'zero-to-king': cash('coins', '40 coins, right now.'), 'squeeze-street': cash(), 'booty-man': cash('Boot Sparkles', '60 Boot Sparkles, right now.', '✨'),
  'big-little-life': cash('coins', '60 coins, right now.'), md: cash('coins', '150 coins, right now.'), survivle: cash('coins', '40 coins, right now.'),
  'survivle-long': cash('coins', '40 coins, right now.'), 'north-pole': cash('gold', '60 gold coins, right now.'), explorer: cash('money', '$200, right now.'),
  'eight-crowns': cash('gold', '150 gold, 100 wood and 100 stone for the kingdom, right now.'), tidebound: cash('coins', '150 coins for the crew, right now.'),
  snatchlings: cash(), 'tiny-kingdoms': cash('supplies', '60 gold, 60 wood and 40 meat, right now.', '📦'),
};

// ---------- what you have ----------

interface Shop { packs: string[]; pack: string; boosts: Record<string, number> }
const KEY = 'ocoin-shop-v1', MAX = 9;

export function shop(): Shop {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Shop>;
    return {
      packs: Array.isArray(s.packs) ? s.packs.filter((p) => typeof p === 'string') : [],
      pack: typeof s.pack === 'string' ? s.pack : '',
      boosts: s.boosts && typeof s.boosts === 'object' ? s.boosts : {},
    };
  } catch { return { packs: [], pack: '', boosts: {} }; }
}
export function saveShop(s: Shop) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

export const owned = (pack: string) => shop().packs.includes(pack);
export const boostKey = (game: string, id: string) => `${id === DOUBLE.id ? '*' : game}:${id}`;
export function boostsLeft(key: string) { const n = shop().boosts[key]; return typeof n === 'number' && n > 0 ? Math.floor(n) : 0; }
function setLeft(key: string, n: number) { const s = shop(); if (n > 0) s.boosts[key] = n; else delete s.boosts[key]; saveShop(s); }

export function buyBoost(game: string, b: Boost): boolean {
  const key = boostKey(game, b.id), n = boostsLeft(key);
  if (n >= MAX || !spendOcoins(b.price)) return false;
  setLeft(key, n + 1);
  const w = game === currentGame() ? waiting.get(b.id) : undefined;
  if (w) w.want++;
  return true;
}
export function buyPack(id: string, price: number): boolean {
  if (owned(id) || !spendOcoins(price)) return false;
  const s = shop();
  s.packs.push(id); s.pack = id;
  saveShop(s);
  return true;
}

// ---------- using them ----------

const find = (id: string) => BOOSTS[currentGame()]?.find((b) => b.id === id);
function use(id: string) {
  const key = boostKey(currentGame(), id), b = find(id);
  setLeft(key, boostsLeft(key) - 1);
  if (b) boostToast(`<span>${b.icon}</span><b>${b.name}</b><small>Boost used</small>`);
}

/** For games with rounds, when one starts: true uses up one of your boosts, so then the game must give what it promises. */
export function takeBoost(id: string): boolean {
  if (typeof localStorage === 'undefined' || !currentGame() || !boostsLeft(boostKey(currentGame(), id))) return false;
  use(id);
  return true;
}

const waiting = new Map<string, { give: () => boolean | void; want: number }>();
let timer = 0;
/** For games that keep going. `give` returns false when it can't be given yet (a menu is open): it's asked again soon. */
export function onBoost(id: string, give: () => boolean | void) {
  if (typeof window === 'undefined') return;
  waiting.set(id, { give, want: waiting.get(id)?.want ?? 1 }); // one each time you open the game, more if you buy them there
  timer ||= window.setInterval(() => {
    for (const [i, w] of waiting) if (w.want > 0 && boostsLeft(boostKey(currentGame(), i)) && w.give() !== false) { w.want--; use(i); }
  }, 1000);
}
export function boostsClosed() { waiting.clear(); clearInterval(timer); timer = 0; }

/** What a pile of money is in a game where you've made `made` so far. */
export const pile = (least: number, made: number) => Math.round(Math.max(least, (made || 0) * 0.1));

export function takeDouble(ok: boolean) {
  const key = boostKey('', DOUBLE.id);
  if (!ok || !boostsLeft(key)) return false;
  setLeft(key, boostsLeft(key) - 1);
  return true;
}

// ---------- the little message at the top ----------

let toasts: HTMLElement | null = null;
export function boostToast(html: string) {
  if (typeof document === 'undefined') return;
  if (!toasts?.isConnected) {
    toasts = document.createElement('div');
    toasts.className = 'oc-toasts';
    toasts.setAttribute('role', 'status');
    document.body.appendChild(toasts);
  }
  const t = document.createElement('div');
  t.innerHTML = html;
  toasts.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

// One-time boosts, bought with O-coins in the shop (shop.ts). Tim's page: "you use O-coins for bonus stuff (…start with
// bonus ammo, 1 time, etc. (like more money))". A boost is used up when it helps you, and then it's gone.
//
// A game with rounds asks takeBoost('id') when a round starts. A game that never ends gives onBoost('id', …) something
// to do, and it runs the moment there's a boost: when the game opens, or right after you buy one in the middle of it.
// Game rules that run in Node may import this file: there, nobody has a boost.
import { currentGame } from './mods/state';
import { addOcoins, spendOcoins } from './ocoins';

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
  battle: [...start('ammo', '🔫', 'Bonus ammo', 'Start the round with a pistol and 2 extra boxes of ammo.', 25), ...start('gun', '🚀', 'Bazooka', 'Start the round with a bazooka and a box of ammo.', 45)],
  'build-royale': [...start('ammo', '🔫', 'Bonus ammo', 'Land with a pistol and 2 boxes of ammo.', 25), ...start('shield', '🛡️', 'Bonus shield', 'Start the round with half a shield.', 20), ...start('heal', '🩹', 'First aid bag', 'Land with 2 med kits and 2 shield juices.', 25), ...start('mats', '🪵', 'Bonus wood', 'Start the round with 200 more wood for building.', 15)],
  'zombie-invasion': cash('money', '$150 for the shop, right now.'),
  'zomby-defender': cash('gems', '40 gems, right now.', '💎'),
  'ship-wars': cash('money', '$300 for the shop, right now.'),
  mine: [...start('cash', '💰', 'Bonus coins', 'Start the next round with 30 coins and 2 more apples.', 25), ...start('pick', '⛏️', 'Iron pickaxe', 'Start the next round with an iron pickaxe.', 30), ...start('armor', '🦺', 'Ready to fight', 'Start the next round with leather armor and a stone sword.', 30)],
  war: start('cash', '💰', 'Bonus gold', 'Start the next war with 150 more gold.', 30),
  'moonlight-mayhem': [...start('life', '💖', 'Second chance', 'Get back up once in your next night.', 25), ...start('reroll', '🎲', 'Three rerolls', 'Three more new picks when you level up in your next night.', 15)],
  'satchel-of-spells': [...start('cash', '💰', 'Bonus gold', 'Start the next run with 100 more gold.', 25), ...start('life', '❤️', 'More health', 'Start the next run with 15 more health.', 25)],
  'brick-blitz': start('life', '❤️', 'Two more lives', 'Start the next game with 5 lives.', 20),
  'gem-grotto': start('moves', '👟', 'Five more moves', 'Five more moves in the next level.', 20),
  'boing-up': start('rocket', '🚀', 'Rocket start', 'Blast off at the start of the next game.', 15),
  'waddle-road': start('life', '🪶', 'Lucky feather', 'Saves you once on your next waddle.', 20),
  'lava-leap': start('life', '🧊', 'Ice shoes', 'Saves you once when the time runs out.', 20),
  doomvault: [...start('cash', '💰', 'Bonus gold', 'Start the next run with 60 gold.', 25), ...start('potion', '🧪', 'Full potion belt', 'Start the next run with 3 potions.', 20)],
  'tower-defence': start('cash', '💰', 'Bonus coins', 'Start the next map with 150 more coins.', 25),
  'kage-rush': start('life', '❤️', 'Two more hearts', 'Start the next run with 2 more hearts.', 20),
  'nova-blitz': [...start('ammo', '💣', 'Bonus bombs', 'Start the next game with 3 more nova bombs.', 20), ...start('drone', '🛸', 'Wingman', 'Start the next game with one more wingman.', 30)],
  'snowball-town': start('size', '⛄', 'Big snowball', 'Start the next town with a much bigger snowball.', 30),
  'monster-brawl': start('life', '❤️', 'One more life', 'One more life in the next brawl.', 25),
  shadowpaw: start('kit', '🎒', 'Bigger gadget bag', 'Two more of every gadget in the next heist.', 20),
  'box-bunny': start('push', '💪', 'Strong paws', 'Push two crates at once, two times in the next garden.', 15),
  smashtropolis: start('size', '🦖', 'Growth snack', 'Your monster grows right at the start of the next city.', 25),
  'thunder-drift': start('nitro', '🔥', 'Full nitro', 'Start the next race with a full nitro tank.', 15),
  'fold-and-float': start('cash', '✨', 'Bonus glims', 'Start the next trip with 15 glims.', 15),
  'greatest-hits': start('cash', '💰', 'Bonus gold', 'Start the next new game with 60 more gold.', 25),
  'beat-bop': start('life', '🎵', 'Combo saver', 'Your first 5 misses in the next song keep your combo.', 15),
  bombots: start('ammo', '💣', 'Two more bots', 'Two more bombots in the next level.', 20),
  'hamster-hurl': [...start('fuel', '⛽', 'Bonus rocket fuel', 'Four more seconds of rocket fuel in the next throw.', 15), ...cash('coins')],
  // games that keep going: right away
  'stack-siege': cash('gold'), tanks: cash('diamonds', '100 diamonds, right now.', '💎'), tanks2: cash('diamonds', '100 diamonds, right now.', '💎'),
  'keyboard-escape': cash('gold', undefined, '🪙'), 'bauk-bauk': cash(), 'bubble-brew': cash('coins'), 'catch-it': cash('coins', '150 coins, right now.'), citys: cash(), 'coin-flip': cash('pennies'),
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

// Wherever you can buy money, you can buy a lot of it: three piles, a little cheaper than three times one.
for (const list of Object.values(BOOSTS)) {
  const c = list.find((b) => b.id === 'cash' && b.now);
  if (c) list.push({ ...c, id: 'huge', icon: '🤑', name: c.name.replace('Bonus', 'Huge pile of'), note: `Three times as much as ${c.name.toLowerCase()}, all at once.`, price: 75 });
}

// ---------- what you have ----------

interface Shop { packs: string[]; pack: string; boosts: Record<string, number>; /** Upgrades you keep, see upgrades.ts. */ ups: Record<string, number>; streak: number; /** The day of your last present. */ day: string; /** Use spare boosts without reopening the game. */ auto: boolean }
const KEY = 'ocoin-shop-v1', MAX = 9;

export function shop(): Shop {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Shop>;
    return {
      packs: Array.isArray(s.packs) ? s.packs.filter((p) => typeof p === 'string') : [],
      pack: typeof s.pack === 'string' ? s.pack : '',
      boosts: s.boosts && typeof s.boosts === 'object' ? s.boosts : {},
      ups: s.ups && typeof s.ups === 'object' ? s.ups : {},
      streak: Number(s.streak) || 0, day: typeof s.day === 'string' ? s.day : '', auto: s.auto !== false,
    };
  } catch { return { packs: [], pack: '', boosts: {}, ups: {}, streak: 0, day: '', auto: true }; }
}
export function saveShop(s: Shop) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

/** Auto-use (on unless you turn it off): boosts that work right away are used one after another until they're gone. */
export const autoUse = () => shop().auto;
export function setAutoUse(on: boolean) { const s = shop(); s.auto = on; saveShop(s); }

export const owned = (pack: string) => shop().packs.includes(pack);
export const boostKey = (game: string, id: string) => `${id === DOUBLE.id ? '*' : game}:${id}`;
export function boostsLeft(key: string) { const n = shop().boosts[key]; return typeof n === 'number' && n > 0 ? Math.floor(n) : 0; }
function setLeft(key: string, n: number) { const s = shop(); if (n > 0) s.boosts[key] = n; else delete s.boosts[key]; saveShop(s); }

/** Three cost as much as two. */
export const priceOf = (b: Boost, count: number) => b.price * (count === 3 ? 2 : count);
export const roomFor = (key: string, count: number) => boostsLeft(key) + count <= MAX;
export function buyBoost(game: string, b: Boost, count = 1): boolean {
  const key = boostKey(game, b.id);
  if (!roomFor(key, count) || !spendOcoins(priceOf(b, count))) return false;
  setLeft(key, boostsLeft(key) + count);
  const w = game === currentGame() ? waiting.get(b.id) : undefined;
  if (w) w.want += count;
  return true;
}
export function buyPack(id: string, price: number): boolean {
  if (owned(id) || !spendOcoins(price)) return false;
  const s = shop();
  s.packs.push(id); s.pack = id;
  saveShop(s);
  return true;
}

// ---------- upgrades: bought once per level, and they always work ----------

export interface Upgrade { id: string; icon: string; name: string; /** What level n does. */ note: (n: number) => string; prices: number[] }
export const UPGRADES: Upgrade[] = [
  { id: 'magnet', icon: '🧲', name: 'O-coin magnet', note: (n) => `Every game pays ${n * 10}% more O-coins.`, prices: [60, 120, 200, 300, 400] },
  { id: 'lucky', icon: '🍀', name: 'Lucky clover', note: (n) => `When you finish a game, there's a ${n * 8}% chance it pays three times as much.`, prices: [80, 160, 260] },
  { id: 'saver', icon: '♻️', name: 'Boost saver', note: (n) => `When a boost is used, there's a ${n * 15}% chance you keep it.`, prices: [80, 160, 260] },
  { id: 'streak', icon: '🔥', name: 'Win streak', note: () => 'Every win in a row pays 10% more than the last one, up to 50% more.', prices: [150] },
  { id: 'present', icon: '🎁', name: 'Daily present', note: () => 'A present every day you come back: 15 O-coins and a Double O-coins boost.', prices: [120] },
];
export function upgrade(id: string) { const n = shop().ups[id]; return typeof n === 'number' && n > 0 ? Math.min(Math.floor(n), UPGRADES.find((u) => u.id === id)?.prices.length ?? 0) : 0; }
export function buyUpgrade(u: Upgrade): boolean {
  const n = upgrade(u.id);
  if (n >= u.prices.length || !spendOcoins(u.prices[n])) return false;
  const s = shop();
  s.ups[u.id] = n + 1;
  saveShop(s);
  return true;
}

/** What your upgrades make out of `n` O-coins. `won`: true or false for a round you won or lost, undefined for anything else. */
export function withUpgrades(n: number, ended: boolean, won?: boolean, luck = Math.random()): { n: number; why: string[] } {
  const why: string[] = [];
  let more = 1 + upgrade('magnet') * 0.1;
  if (upgrade('streak') && ended && won !== undefined) {
    const s = shop();
    s.streak = won ? s.streak + 1 : 0;
    saveShop(s);
    if (s.streak > 1) { more += Math.min(5, s.streak - 1) * 0.1; why.push(`🔥 ${s.streak} wins in a row`); }
  }
  if (ended && luck < upgrade('lucky') * 0.08) { more *= 3; why.push('🍀 Lucky! 3×'); }
  return { n: Math.round(n * more), why };
}

/** Call it where you choose a game: gives today's present, if you have that upgrade and haven't had it yet. */
export function dailyPresent(day = new Date().toDateString()): boolean {
  const s = shop();
  if (!upgrade('present') || s.day === day) return false;
  s.day = day;
  saveShop(s);
  addOcoins(15);
  const key = boostKey('', DOUBLE.id);
  setLeft(key, Math.min(MAX, boostsLeft(key) + 1));
  boostToast('<span>🎁</span><b>+15</b> O-coins<small>and a Double O-coins boost</small>');
  return true;
}

// ---------- using them ----------

const find = (id: string) => BOOSTS[currentGame()]?.find((b) => b.id === id);
function use(id: string) {
  const key = boostKey(currentGame(), id), b = find(id);
  const kept = Math.random() < upgrade('saver') * 0.15;
  if (!kept) setLeft(key, boostsLeft(key) - 1);
  if (b) boostToast(`<span>${b.icon}</span><b>${b.name}</b><small>${kept ? '♻️ You keep this one!' : 'Boost used'}</small>`);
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
  waiting.set(id, { give, want: waiting.get(id)?.want ?? 1 }); // without auto-use: one each time you open the game, more if you buy them there
  if (id === 'cash') waiting.set('huge', { give: () => { if (give() === false) return false; give(); give(); }, want: waiting.get('huge')?.want ?? 1 });
  timer ||= window.setInterval(() => {
    const auto = autoUse();
    for (const [i, w] of waiting) if ((auto || w.want > 0) && boostsLeft(boostKey(currentGame(), i)) && w.give() !== false) { w.want = Math.max(0, w.want - 1); use(i); }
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

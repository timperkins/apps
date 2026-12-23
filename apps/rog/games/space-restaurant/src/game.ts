// Rules for Space Restaurant: ingredients, stations, dishes, days, upgrades, and the
// shift itself (customers arriving, waiting and paying). The shift runs on one device
// (the host, or your own device when you play solo); everyone else gets copies of it.

export type StationId = 'zap' | 'boil' | 'freeze';

export interface Ingredient {
  id: string;
  emoji: string;
  name: string;
}
export const INGREDIENTS: Ingredient[] = [
  { id: 'cheese', emoji: '🧀', name: 'Moon Cheese' },
  { id: 'slime', emoji: '🟢', name: 'Space Slime' },
  { id: 'egg', emoji: '🥚', name: 'Comet Egg' },
  { id: 'pepper', emoji: '🌶️', name: 'Crater Pepper' },
  { id: 'shroom', emoji: '🍄', name: 'Glow Shroom' },
  { id: 'noodle', emoji: '⭐', name: 'Star Noodles' },
  { id: 'jelly', emoji: '🫐', name: 'Nebula Berries' },
  { id: 'ice', emoji: '🧊', name: 'Ice Crystal' },
  { id: 'meat', emoji: '🍖', name: 'Meteor Meat' },
  { id: 'worm', emoji: '🪱', name: 'Space Worm' },
  { id: 'eye', emoji: '👁️', name: 'Squid Eye' },
  { id: 'lemon', emoji: '🍋', name: 'Sun Lemon' },
  { id: 'choc', emoji: '🍫', name: 'Dark Matter Chocolate' },
  { id: 'claw', emoji: '🦀', name: 'Mars Crab' },
  { id: 'leaf', emoji: '🥬', name: 'Orbit Leaf' },
];
export const ING = new Map(INGREDIENTS.map((i) => [i.id, i]));

export interface Station {
  id: StationId;
  emoji: string;
  name: string;
  cook: number; // seconds to cook
}
export const STATIONS: Station[] = [
  { id: 'zap', emoji: '🔥', name: 'Laser Grill', cook: 3.5 },
  { id: 'boil', emoji: '🫕', name: 'Bubble Pot', cook: 4.5 },
  { id: 'freeze', emoji: '❄️', name: 'Freeze Ray', cook: 3 },
];
export const STATION = new Map(STATIONS.map((s) => [s.id, s]));

export interface Dish {
  id: string;
  emoji: string;
  name: string;
  items: string[]; // ingredient ids, any order
  station: StationId | null; // null for the specials
  price: number;
  day: number; // first day it's on the menu
}
export const DISHES: Dish[] = [
  { id: 'omelette', emoji: '🍳', name: 'Comet Omelette', items: ['egg'], station: 'zap', price: 4, day: 1 },
  { id: 'pizza', emoji: '🍕', name: 'Moon Pizza', items: ['cheese', 'pepper'], station: 'zap', price: 6, day: 1 },
  { id: 'soup', emoji: '🍲', name: 'Slime Soup', items: ['slime', 'shroom'], station: 'boil', price: 6, day: 1 },
  { id: 'shake', emoji: '🥤', name: 'Nebula Shake', items: ['jelly', 'ice'], station: 'freeze', price: 6, day: 2 },
  { id: 'noodles', emoji: '🍜', name: 'Star Noodle Bowl', items: ['noodle', 'slime'], station: 'boil', price: 7, day: 2 },
  { id: 'burger', emoji: '🍔', name: 'Meteor Burger', items: ['meat', 'cheese'], station: 'zap', price: 8, day: 3 },
  { id: 'icecream', emoji: '🍨', name: 'Wormy Ice Cream', items: ['worm', 'ice', 'jelly'], station: 'freeze', price: 10, day: 3 },
  { id: 'spaghetti', emoji: '🍝', name: 'Galaxy Spaghetti', items: ['noodle', 'worm', 'pepper'], station: 'boil', price: 10, day: 4 },
  { id: 'taco', emoji: '🌮', name: 'Glowing Taco', items: ['meat', 'shroom', 'pepper'], station: 'zap', price: 11, day: 4 },
  { id: 'popsicle', emoji: '🍡', name: 'Eyeball Pops', items: ['eye', 'ice'], station: 'freeze', price: 9, day: 5 },
  { id: 'stew', emoji: '🥘', name: 'Squid Eye Stew', items: ['eye', 'meat', 'egg'], station: 'boil', price: 12, day: 5 },
  { id: 'pancakes', emoji: '🥞', name: 'Flying Pancakes', items: ['egg', 'jelly'], station: 'zap', price: 11, day: 6 },
  { id: 'sorbet', emoji: '🍦', name: 'Sunny Sorbet', items: ['lemon', 'ice'], station: 'freeze', price: 11, day: 7 },
  { id: 'cookies', emoji: '🍪', name: 'Black Hole Cookies', items: ['choc', 'egg'], station: 'zap', price: 12, day: 8 },
  { id: 'crab', emoji: '🦞', name: 'Mars Crab Boil', items: ['claw', 'lemon'], station: 'boil', price: 14, day: 9 },
  { id: 'cake', emoji: '🍰', name: 'Nebula Cake', items: ['egg', 'jelly', 'choc'], station: 'zap', price: 17, day: 11 },
  { id: 'rice', emoji: '🍚', name: 'Orbit Rice', items: ['noodle', 'claw', 'leaf'], station: 'boil', price: 18, day: 12 },
  { id: 'donut', emoji: '🍩', name: 'Saturn Rings', items: ['choc', 'lemon'], station: 'zap', price: 15, day: 14 },
  { id: 'pie', emoji: '🥧', name: 'Worm Pie', items: ['worm', 'leaf', 'cheese'], station: 'zap', price: 19, day: 16 },
  { id: 'candy', emoji: '🍬', name: 'Frozen Stardust', items: ['noodle', 'lemon', 'ice'], station: 'freeze', price: 19, day: 18 },
  { id: 'feast', emoji: '👑', name: 'Royal Feast', items: ['meat', 'claw', 'leaf'], station: 'zap', price: 24, day: 21 },
  { id: 'birthday', emoji: '🎂', name: 'Slime Birthday Cake', items: ['slime', 'egg', 'choc'], station: 'boil', price: 24, day: 23 },
  // Specials: a few odd customers want food you'd normally throw away.
  { id: 'goop', emoji: '🫠', name: 'Mystery Goop', items: [], station: null, price: 8, day: 2 },
  { id: 'burnt', emoji: '⚫', name: 'Burnt Blob', items: [], station: null, price: 9, day: 3 },
];
export const DISH = new Map(DISHES.map((d) => [d.id, d]));
export const SPECIALS = new Set(['goop', 'burnt']);

const key = (items: string[]) => [...items].sort().join('+');

/** What comes out of a station with these ingredients: a dish id, or goop if it's no recipe. */
export function cookResult(station: StationId, items: string[]): string {
  const k = key(items);
  const d = DISHES.find((d) => d.station === station && key(d.items) === k);
  return d ? d.id : 'goop';
}

// ---------------------------------------------------------------------------
// The restaurant is a spaceship: every five days it lands somewhere new.
// ---------------------------------------------------------------------------
export interface Planet {
  name: string;
  note: string;
  look: [color: string, kind: 'sand' | 'moon' | 'ice' | 'lava' | 'rock' | 'grass', ring?: string];
  goop?: number; // chance of a goop order
  cook?: number; // cooking takes this many times as long
  burn?: number; // food waits this many times as long before it burns
  rush?: number; // customers come this many times as fast
  pay?: number; // everything sells for this many times as much
  wait?: number; // customers wait this many times as long
}
export const PLANETS: Planet[] = [
  { name: 'Moon Stop', note: 'Your first landing spot.', look: ['#c98a5a', 'sand', '#e0c49a'] },
  { name: 'Slime Planet', note: 'Aliens here love Mystery Goop. Cook any wrong mix for them!', look: ['#5a9a3a', 'grass'], goop: 0.26 },
  { name: 'Frost World', note: 'It is so cold that food cooks slower, but it does not burn quickly either.', look: ['#9cc8e0', 'ice', '#dfeef5'], cook: 1.25, burn: 1.6, pay: 1.1 },
  { name: 'Lava World', note: 'Everything cooks fast and burns fast. Do not look away!', look: ['#c8401c', 'lava'], cook: 0.75, burn: 0.55 },
  { name: 'Party Planet', note: 'A huge crowd with no patience at all, and lots of coins.', look: ['#a84a9a', 'sand', '#f0c04a'], rush: 1.4, wait: 0.85, pay: 1.15 },
  { name: 'Galaxy Center', note: 'The best cooks in space work here.', look: ['#4a62b8', 'rock', '#b8c4e8'], rush: 1.2, pay: 1.1 },
];
export const PLANET_DAYS = 5;
export const planetOf = (day: number) => PLANETS[Math.floor((day - 1) / PLANET_DAYS) % PLANETS.length];
/** The last day on every planet, famous guests come to eat. */
export const isGala = (day: number) => day % PLANET_DAYS === 0;
/** Later days are longer: 2 minutes, then 2½, then 3. */
export const shiftSeconds = (day: number) => (day <= 5 ? 120 : day <= 15 ? 150 : 180);

/** Up to nine dishes a day: the newest four and some old favorites, which change with the planet. */
export function menuFor(day: number): Dish[] {
  const known = DISHES.filter((d) => d.day <= day && !SPECIALS.has(d.id));
  if (known.length <= 11) return known;
  const fresh = known.slice(-4);
  const old = known.slice(0, -4);
  const at = Math.floor((day - 1) / PLANET_DAYS) * 5;
  const picks = new Set(Array.from({ length: 5 }, (_, i) => old[(at + i * 3) % old.length]));
  return [...old.filter((d) => picks.has(d)), ...fresh];
}
export const shelfFor = (day: number) => {
  const used = new Set(menuFor(day).flatMap((d) => d.items));
  return INGREDIENTS.filter((i) => used.has(i.id));
};
/** Dishes that first show up on this day (for the "new on the menu" card). */
export const newOn = (day: number) => DISHES.filter((d) => d.day === day);

// ---------------------------------------------------------------------------
// Upgrades (each player buys their own with their own coins)
// ---------------------------------------------------------------------------
export interface Upgrade {
  id: 'turbo' | 'shield' | 'tips' | 'stools';
  emoji: string;
  name: string;
  what: string;
  costs: number[];
}
export const UPGRADES: Upgrade[] = [
  { id: 'turbo', emoji: '⚡', name: 'Turbo Stations', what: 'Cook 20% faster', costs: [40, 90, 160, 320, 600] },
  { id: 'shield', emoji: '🛡️', name: 'Burn Shield', what: 'Food waits 3s longer before it burns', costs: [30, 70, 120, 240, 450] },
  { id: 'tips', emoji: '🫙', name: 'Tip Jar', what: '+25% tips', costs: [50, 100, 180, 380, 700] },
  { id: 'stools', emoji: '😊', name: 'Comfy Stools', what: 'Aliens wait 12% longer in your restaurant', costs: [80, 160, 300, 550, 900] },
];
export type Levels = Record<Upgrade['id'], number>;

export const cookTime = (s: StationId, lv: Levels, day = 1) => STATION.get(s)!.cook * Math.pow(0.8, lv.turbo) * (planetOf(day).cook ?? 1);
export const burnAfter = (lv: Levels, day = 1) => (7 + 3 * lv.shield) * (planetOf(day).burn ?? 1);

// ---------------------------------------------------------------------------
// Saved progress
// ---------------------------------------------------------------------------
export interface Save {
  day: number; // the day you're on (solo, or when you host)
  wallet: number; // your coins to spend on upgrades
  lv: Levels;
  best: number; // best day reached
}
const SAVE_KEY = 'space-restaurant:save';
export function load(): Save {
  const fresh: Save = { day: 1, wallet: 0, lv: { turbo: 0, shield: 0, tips: 0, stools: 0 }, best: 1 };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    if (s && typeof s.day === 'number') return { ...fresh, ...s, lv: { ...fresh.lv, ...s.lv } };
  } catch {
    // no storage
  }
  return fresh;
}
export function save(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // fine
  }
}

// ---------------------------------------------------------------------------
// The shift
// ---------------------------------------------------------------------------
export const MAX_PLAYERS = 8;

export interface Customer {
  id: number;
  seat: number;
  look: number; // seed for the alien drawing
  dish: string;
  max: number; // patience, seconds
  left: number; // patience left
  vip?: boolean; // a famous guest pays three times as much
  mad: number; // >0 while showing an angry face (seconds)
}
export interface Player {
  id: string;
  name: string;
  served: number;
  coins: number;
}
export interface Shift {
  day: number;
  phase: 'lobby' | 'shift' | 'done';
  time: number; // seconds left
  coins: number; // team coins this shift
  goal: number;
  served: number;
  lost: number;
  seats: number;
  customers: Customer[];
  players: Player[];
  won: boolean;
}

export const seatsFor = (players: number) => Math.min(8, 2 + players);
export const goalFor = (day: number, players: number) => Math.round((baseGoal(day) * (isGala(day) && day > 5 ? 1.2 : 1) * (0.6 + 0.4 * players)) / 5) * 5;
const baseGoal = (day: number) => (day <= 5 ? 30 + day * 15 : 105 + (Math.min(day, 45) - 5) * 12);
const spawnEvery = (day: number, players: number) => Math.max(3, 9 - day) / (0.6 + 0.4 * players) / (planetOf(day).rush ?? 1);
const patienceFor = (day: number, dish: Dish) => Math.max(24, 48 - day * 3) + dish.items.length * 4 + (dish.station ? 0 : 6);

export function newShift(day: number, players: Player[]): Shift {
  return {
    day,
    phase: 'lobby',
    time: shiftSeconds(day),
    coins: 0,
    goal: goalFor(day, players.length),
    served: 0,
    lost: 0,
    seats: seatsFor(players.length),
    customers: [],
    players,
    won: false,
  };
}

export type HostEvent =
  | { t: 'arrive'; cid: number }
  | { t: 'walk'; cid: number }
  | { t: 'end'; won: boolean };

/** Host-side rules. Keeps a timer for the next customer, which nobody else needs. */
export class ShiftHost {
  s: Shift;
  private nextIn = 1.5;
  private nextId = 1;
  private toVip = 3;
  private stools = 0;
  constructor(day: number, players: Player[]) {
    this.s = newShift(day, players);
  }

  start(day: number, stools = 0) {
    this.stools = stools;
    this.toVip = 3;
    const players = this.s.players.map((p) => ({ ...p, served: 0, coins: 0 }));
    this.s = newShift(day, players);
    this.s.phase = 'shift';
    this.nextIn = 1.5;
  }

  /** Players came or went: refit seats and the goal (only between shifts for the goal). */
  setPlayers(players: Player[]) {
    this.s.players = players;
    this.s.seats = Math.max(this.s.seats, seatsFor(players.length));
    if (this.s.phase !== 'shift') {
      this.s.seats = seatsFor(players.length);
      this.s.goal = goalFor(this.s.day, players.length);
    }
  }

  tick(dt: number): HostEvent[] {
    const s = this.s;
    const ev: HostEvent[] = [];
    if (s.phase !== 'shift') return ev;
    s.time = Math.max(0, s.time - dt);
    for (const c of s.customers) {
      c.left -= dt;
      c.mad = Math.max(0, c.mad - dt);
    }
    for (const c of s.customers.filter((c) => c.left <= 0)) {
      s.lost++;
      ev.push({ t: 'walk', cid: c.id });
    }
    s.customers = s.customers.filter((c) => c.left > 0);
    this.nextIn -= dt;
    if (this.nextIn <= 0 && s.time > 8) {
      this.nextIn = spawnEvery(s.day, s.players.length) * (0.7 + Math.random() * 0.6);
      const c = this.spawn();
      if (c) ev.push({ t: 'arrive', cid: c.id });
    }
    if (s.time <= 0) {
      s.phase = 'done';
      s.won = s.coins >= s.goal;
      s.customers = [];
      ev.push({ t: 'end', won: s.won });
    }
    return ev;
  }

  private spawn(): Customer | null {
    const s = this.s;
    const taken = new Set(s.customers.map((c) => c.seat));
    const free = [...Array(s.seats).keys()].filter((i) => !taken.has(i));
    if (!free.length) return null;
    const menu = menuFor(s.day);
    let dish = menu[Math.floor(Math.random() * menu.length)];
    const roll = Math.random();
    if (s.day >= 2 && roll < (planetOf(s.day).goop ?? 0.08)) dish = DISH.get('goop')!;
    else if (s.day >= 3 && roll < (planetOf(s.day).goop ?? 0.08) + 0.07) dish = DISH.get('burnt')!;
    const vip = isGala(s.day) && --this.toVip <= 0;
    if (vip) this.toVip = 4;
    const max = patienceFor(s.day, dish) * (planetOf(s.day).wait ?? 1) * (1 + 0.12 * this.stools) * (vip ? 0.8 : 1);
    const c: Customer = {
      id: this.nextId++,
      seat: free[Math.floor(Math.random() * free.length)],
      look: Math.floor(Math.random() * 1e9),
      dish: dish.id,
      max,
      left: max,
      vip,
      mad: 0,
    };
    s.customers.push(c);
    return c;
  }

  /** A player hands a dish to a customer. Returns what happened, or null if the customer is gone. */
  serve(playerId: string, cid: number, dish: string, tipLevel: number): { ok: boolean; pay: number } | null {
    const s = this.s;
    if (s.phase !== 'shift') return null;
    const c = s.customers.find((c) => c.id === cid);
    if (!c) return null;
    const p = s.players.find((p) => p.id === playerId);
    if (c.dish !== dish) {
      c.left = Math.max(1, c.left - c.max * 0.25);
      c.mad = 1.5;
      return { ok: false, pay: 0 };
    }
    const d = DISH.get(dish)!;
    const tip = Math.round(d.price * 0.8 * (c.left / c.max) * (1 + 0.25 * Math.min(5, Math.max(0, tipLevel))));
    const pay = Math.round((d.price + tip) * (planetOf(s.day).pay ?? 1) * (c.vip ? 3 : 1));
    s.customers = s.customers.filter((x) => x !== c);
    s.coins += pay;
    s.served++;
    if (p) {
      p.served++;
      p.coins += pay;
    }
    return { ok: true, pay };
  }
}

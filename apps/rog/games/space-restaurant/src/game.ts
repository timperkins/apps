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

export const menuFor = (day: number) => DISHES.filter((d) => d.day <= day && !SPECIALS.has(d.id));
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
  id: 'turbo' | 'shield' | 'tips';
  emoji: string;
  name: string;
  what: string;
  costs: number[];
}
export const UPGRADES: Upgrade[] = [
  { id: 'turbo', emoji: '⚡', name: 'Turbo Stations', what: 'Cook 20% faster', costs: [40, 90, 160] },
  { id: 'shield', emoji: '🛡️', name: 'Burn Shield', what: 'Food waits 3s longer before it burns', costs: [30, 70, 120] },
  { id: 'tips', emoji: '🫙', name: 'Tip Jar', what: '+25% tips', costs: [50, 100, 180] },
];
export type Levels = Record<Upgrade['id'], number>;

export const cookTime = (s: StationId, lv: Levels) => STATION.get(s)!.cook * Math.pow(0.8, lv.turbo);
export const burnAfter = (lv: Levels) => 7 + 3 * lv.shield;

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
  const fresh: Save = { day: 1, wallet: 0, lv: { turbo: 0, shield: 0, tips: 0 }, best: 1 };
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
export const SHIFT_SECONDS = 120;
export const MAX_PLAYERS = 8;

export interface Customer {
  id: number;
  seat: number;
  look: number; // seed for the alien drawing
  dish: string;
  max: number; // patience, seconds
  left: number; // patience left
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
export const goalFor = (day: number, players: number) => Math.round(((30 + day * 15) * (0.6 + 0.4 * players)) / 5) * 5;
const spawnEvery = (day: number, players: number) => Math.max(3, 9 - day) / (0.6 + 0.4 * players);
const patienceFor = (day: number, dish: Dish) => Math.max(24, 48 - day * 3) + dish.items.length * 4 + (dish.station ? 0 : 6);

export function newShift(day: number, players: Player[]): Shift {
  return {
    day,
    phase: 'lobby',
    time: SHIFT_SECONDS,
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
  constructor(day: number, players: Player[]) {
    this.s = newShift(day, players);
  }

  start(day: number) {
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
    if (s.day >= 2 && roll < 0.08) dish = DISH.get('goop')!;
    else if (s.day >= 3 && roll < 0.15) dish = DISH.get('burnt')!;
    const max = patienceFor(s.day, dish);
    const c: Customer = {
      id: this.nextId++,
      seat: free[Math.floor(Math.random() * free.length)],
      look: Math.floor(Math.random() * 1e9),
      dish: dish.id,
      max,
      left: max,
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
    const tip = Math.round(d.price * 0.8 * (c.left / c.max) * (1 + 0.25 * Math.min(3, Math.max(0, tipLevel))));
    const pay = d.price + tip;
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

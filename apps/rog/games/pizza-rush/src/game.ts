// Game rules: plain data, no DOM. One pizza shop per device.

export type Topping = 'sauce' | 'cheese' | 'pepperoni' | 'mushroom' | 'pepper' | 'olive' | 'pineapple' | 'ham'
  | 'corn' | 'chili' | 'egg' | 'basil' | 'fish' | 'choco' | 'strawberry' | 'banana';

export const TOPPINGS: { id: Topping; name: string; icon: string }[] = [
  { id: 'sauce', name: 'Sauce', icon: '🍅' },
  { id: 'cheese', name: 'Cheese', icon: '🧀' },
  { id: 'pepperoni', name: 'Pepperoni', icon: '🔴' },
  { id: 'mushroom', name: 'Mushroom', icon: '🍄' },
  { id: 'pepper', name: 'Pepper', icon: '🫑' },
  { id: 'olive', name: 'Olive', icon: '🫒' },
  { id: 'ham', name: 'Ham', icon: '🥓' },
  { id: 'pineapple', name: 'Pineapple', icon: '🍍' },
  { id: 'corn', name: 'Corn', icon: '🌽' },
  { id: 'chili', name: 'Chili', icon: '🌶️' },
  { id: 'basil', name: 'Basil', icon: '🌿' },
  { id: 'egg', name: 'Egg', icon: '🥚' },
  { id: 'fish', name: 'Fish', icon: '🐟' },
  { id: 'choco', name: 'Chocolate', icon: '🍫' },
  { id: 'strawberry', name: 'Strawberry', icon: '🍓' },
  { id: 'banana', name: 'Banana', icon: '🍌' },
];

export interface Recipe {
  id: string;
  name: string;
  toppings: Topping[];
  price: number;
  /** Price to add it to the menu (0 = on the menu from the start). */
  unlock: number;
}

export const RECIPES: Recipe[] = [
  { id: 'cheese', name: 'Cheese', toppings: ['sauce', 'cheese'], price: 8, unlock: 0 },
  { id: 'pepperoni', name: 'Pepperoni', toppings: ['sauce', 'cheese', 'pepperoni'], price: 10, unlock: 0 },
  { id: 'veggie', name: 'Veggie', toppings: ['sauce', 'cheese', 'mushroom', 'pepper'], price: 14, unlock: 60 },
  { id: 'hawaiian', name: 'Hawaiian', toppings: ['sauce', 'cheese', 'ham', 'pineapple'], price: 18, unlock: 250 },
  { id: 'supreme', name: 'Supreme', toppings: ['sauce', 'cheese', 'pepperoni', 'mushroom', 'pepper', 'olive'], price: 26, unlock: 800 },
  { id: 'meat', name: 'Mega Meat', toppings: ['sauce', 'cheese', 'pepperoni', 'ham'], price: 32, unlock: 2_000 },
  { id: 'everything', name: 'Everything!', toppings: ['sauce', 'cheese', 'pepperoni', 'mushroom', 'pepper', 'olive', 'ham', 'pineapple'], price: 50, unlock: 6_000 },
  { id: 'fire', name: 'Dragon Fire', toppings: ['sauce', 'cheese', 'pepperoni', 'pepper', 'chili'], price: 65, unlock: 10_000 },
  { id: 'garden', name: 'Garden Party', toppings: ['sauce', 'cheese', 'mushroom', 'pepper', 'corn', 'basil'], price: 84, unlock: 16_000 },
  { id: 'sunny', name: 'Sunny Breakfast', toppings: ['cheese', 'ham', 'egg', 'basil'], price: 105, unlock: 25_000 },
  { id: 'ocean', name: 'Deep Ocean', toppings: ['sauce', 'cheese', 'fish', 'olive', 'corn'], price: 130, unlock: 38_000 },
  { id: 'dream', name: 'Chocolate Dream', toppings: ['choco', 'strawberry', 'banana'], price: 165, unlock: 55_000 },
  { id: 'giant', name: 'Giant Feast', toppings: ['sauce', 'cheese', 'pepperoni', 'ham', 'egg', 'chili', 'corn', 'basil'], price: 220, unlock: 80_000 },
];
export const recipe = (id: string) => RECIPES.find((r) => r.id === id) ?? RECIPES[0];

export const VEHICLES = [
  { name: 'Bike', icon: '🚲', trip: 14 },
  { name: 'Scooter', icon: '🛵', trip: 9 },
  { name: 'Motorbike', icon: '🏍️', trip: 7 },
  { name: 'Car', icon: '🚗', trip: 5.5 },
  { name: 'Helicopter', icon: '🚁', trip: 4 },
  { name: 'Rocket', icon: '🚀', trip: 2.5 },
  { name: 'Flying Saucer', icon: '🛸', trip: 1.6 },
];
export const SHOPS = ['Food Cart', 'Little Shop', 'Pizzeria', 'Pizza Palace', 'Pizza Tower', 'Pizza Castle', 'Pizza World'];

/** When a town is done you can open a shop in the next one. Everything sells for 4 times as much there and costs 3 times as much. */
export const CITIES = [
  { name: 'Hometown', icon: '🏘️', move: 0, note: 'Where it all began.' },
  { name: 'Beach Town', icon: '🌴', move: 70_000, note: 'Hungry swimmers all day long.' },
  { name: 'Snow Village', icon: '⛄', move: 250_000, note: 'Nothing beats hot pizza in the cold.' },
  { name: 'Desert City', icon: '🌵', move: 850_000, note: 'Long roads and very hot ovens.' },
  { name: 'Volcano Island', icon: '🌋', move: 2_700_000, note: 'The ovens hardly need any wood.' },
  { name: 'Castle Land', icon: '🏰', move: 8_500_000, note: 'Pizza for knights, queens and kings.' },
  { name: 'Big City', icon: '🏙️', move: 27_000_000, note: 'Millions of people, all hungry.' },
  { name: 'Moon Base', icon: '🌙', move: 85_000_000, note: 'The first pizza shop in space!' },
];

export type UpgradeId = 'oven' | 'heat' | 'fleet' | 'vehicle' | 'chef' | 'shop' | 'timer';

export interface Upgrade {
  id: UpgradeId;
  icon: string;
  name: string;
  /** Price of each level, in order; the upgrade is maxed after the last one. */
  costs: number[];
  /** What the next level does, for the shop. */
  next(level: number): string;
}

export const UPGRADES: Upgrade[] = [
  {
    id: 'oven', icon: '🔥', name: 'Bigger Oven', costs: [25, 100, 350, 1_000, 3_000, 9_000, 25_000],
    next: (l) => `Bake ${l + 2} pizzas at once`,
  },
  {
    id: 'fleet', icon: '🛵', name: 'Delivery Scooters', costs: [50, 100, 200, 400, 800, 1_600, 3_200],
    next: (l) => `${l + 2} drivers deliver at the same time`,
  },
  {
    id: 'vehicle', icon: '⚡', name: 'Faster Deliveries', costs: [60, 250, 800, 2_500, 8_000, 22_000],
    next: (l) => `Swap ${VEHICLES[l].icon} for ${VEHICLES[l + 1].icon} ${VEHICLES[l + 1].name}s`,
  },
  {
    id: 'heat', icon: '🌡️', name: 'Hotter Oven', costs: [40, 150, 500, 1_500, 4_500, 13_000, 36_000],
    next: (l) => `Pizzas bake in ${bakeTimeAt(l + 1).toFixed(1)}s`,
  },
  {
    id: 'chef', icon: '👨‍🍳', name: 'Pizza Chef', costs: [80, 300, 1_000, 3_000, 9_000, 24_000, 60_000],
    next: (l) => (l === 0 ? 'Hire a chef who makes pizzas for you' : `Chef makes a pizza every ${CHEF[l + 1]}s`),
  },
  {
    id: 'shop', icon: '🏪', name: 'Bigger Shop', costs: [150, 600, 2_000, 6_000, 18_000, 50_000],
    next: (l) => `Grow into a ${SHOPS[l + 1]}: more customers, pizzas sell for more`,
  },
  {
    id: 'timer', icon: '⏰', name: 'Oven Timer', costs: [200],
    next: () => 'Pizzas jump out of the oven by themselves and never burn',
  },
];

/** Seconds between the chef's pizzas, by chef level (0 = no chef). */
const CHEF = [0, 9, 6, 4, 2.8, 2, 1.6, 1.3];
/** Orders between two visits of a food critic. */
const CRITIC_EVERY = 18;

/** A little job that pays a bonus. */
export interface Quest {
  kind: 'serve' | 'recipe' | 'deliver' | 'happy';
  recipe?: string;
  need: number;
  have: number;
  pay: number;
}

export interface Save {
  v: 1;
  money: number;
  /** Every coin ever earned, for the friends' scoreboard. */
  earned: number;
  served: number;
  levels: Record<UpgradeId, number>;
  menu: string[];
  bestRush: number;
  /** Which of CITIES the shop is in. */
  city: number;
  quest: Quest | null;
  quests: number;
}

export function newSave(): Save {
  return {
    v: 1, money: 0, earned: 0, served: 0, bestRush: 0, city: 0, quest: null, quests: 0,
    levels: { oven: 0, heat: 0, fleet: 0, vehicle: 0, chef: 0, shop: 0, timer: 0 },
    menu: RECIPES.filter((r) => r.unlock === 0).map((r) => r.id),
  };
}

export const bakeTimeAt = (heat: number) => 8 * 0.8 ** heat;
export const BURN_AFTER = 8;
export const RUSH_SECONDS = 120;

export interface Order {
  id: number;
  name: string;
  face: string;
  recipe: string;
  delivery: boolean;
  /** A food critic: pays five times as much, but does not wait long. */
  critic?: boolean;
  /** waiting: nobody is making it yet. oven: baking. box: boxed, waiting for a driver. road: on its way. */
  state: 'waiting' | 'oven' | 'box' | 'road';
  patience: number;
  maxPatience: number;
}
export interface OvenSlot {
  order: number;
  recipe: string;
  t: number;
  burnt: boolean;
}
export interface Driver {
  order: number | null;
  t: number;
  paid: boolean;
}

export type Event =
  | { k: 'new'; order: Order }
  | { k: 'paid'; order: Order; coins: number; tip: boolean }
  | { k: 'left'; order: Order }
  | { k: 'burnt'; slot: number }
  | { k: 'ready'; slot: number }
  | { k: 'chef'; order: Order }
  | { k: 'quest'; pay: number };

const NAMES = ['Ava', 'Ben', 'Mia', 'Leo', 'Zoe', 'Max', 'Ivy', 'Sam', 'Ruby', 'Finn', 'Lily', 'Jack', 'Nora', 'Owen', 'Ella', 'Theo', 'Rosa', 'Kai', 'Lucy', 'Milo', 'Grandpa Joe', 'Coach Pat', 'Dr. Bean', 'Captain Sue'];
const FACES = ['🧒', '👧', '👦', '🧑', '👩', '👨', '👵', '👴', '🧔', '👱', '🧑‍🚀', '🧙', '🦸', '🧑‍🎤', '🐶', '🐱', '🐻', '🦊', '🐸', '🐼', '👽', '🤖'];
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** The running shop: the save plus everything that only lasts while the game is open. */
export class Kitchen {
  orders: Order[] = [];
  ovens: (OvenSlot | null)[] = [];
  drivers: Driver[] = [];
  /** Toppings on the make table, in the order they went on. */
  table: Topping[] = [];
  rushLeft = 0;
  rushServed = 0;
  private nextId = 1;
  private spawnIn = 1.5;
  private chefIn = 0;
  private toCritic = CRITIC_EVERY;

  constructor(public save: Save) {
    this.sync();
  }

  get level() {
    return this.save.levels;
  }
  get ovenSlots() {
    return 1 + this.level.oven;
  }
  get bakeTime() {
    return bakeTimeAt(this.level.heat);
  }
  get vehicle() {
    return VEHICLES[Math.min(this.level.vehicle, VEHICLES.length - 1)];
  }
  get shopName() {
    return SHOPS[Math.min(this.level.shop, SHOPS.length - 1)];
  }
  get priceBoost() {
    return (1 + 0.25 * this.level.shop) * 4 ** this.save.city;
  }
  get maxOrders() {
    return 3 + this.level.shop + Math.floor(this.level.chef / 2);
  }
  get chefEvery() {
    return CHEF[Math.min(this.level.chef, CHEF.length - 1)];
  }
  get rushing() {
    return this.rushLeft > 0;
  }
  priceOf(o: Order) {
    return Math.round(recipe(o.recipe).price * this.priceBoost * (o.delivery ? 1.5 : 1) * (o.critic ? 5 : 1));
  }

  /** Make the oven and driver lists match the upgrade levels. */
  sync() {
    while (this.ovens.length < this.ovenSlots) this.ovens.push(null);
    while (this.drivers.length < 1 + this.level.fleet) this.drivers.push({ order: null, t: 0, paid: false });
  }

  upgradeCost(id: UpgradeId): number | null {
    const u = UPGRADES.find((x) => x.id === id)!;
    const c = u.costs[this.level[id]];
    return c === undefined ? null : c * 3 ** this.save.city;
  }
  recipeCost(r: Recipe) {
    return r.unlock * 3 ** this.save.city;
  }
  get city() {
    return CITIES[this.save.city] ?? CITIES[0];
  }
  get nextCity() {
    return CITIES[this.save.city + 1] ?? null;
  }
  /** Open a shop in the next town: the kitchen starts again, but everything sells for much more. */
  moveOn(): boolean {
    const n = this.nextCity;
    if (!n || this.save.money < n.move) return false;
    const fresh = newSave();
    Object.assign(this.save, { city: this.save.city + 1, money: 0, levels: fresh.levels, menu: fresh.menu, quest: null });
    this.ovens = [];
    this.drivers = [];
    this.orders = [];
    this.table = [];
    this.sync();
    return true;
  }

  newQuest(): Quest {
    const menu = this.save.menu;
    const r = recipe(pick(menu.slice(-5)));
    const kinds: Quest['kind'][] = ['recipe', 'recipe', 'serve', 'deliver', 'happy'];
    const kind = pick(kinds);
    const need = (kind === 'serve' ? 10 : kind === 'happy' ? 8 : 5) + this.level.shop + this.level.chef;
    const avg = menu.reduce((a, id) => a + recipe(id).price, 0) / menu.length;
    const pay = Math.round((kind === 'recipe' ? r.price : avg) * need * 0.6 * this.priceBoost);
    return (this.save.quest = { kind, recipe: kind === 'recipe' ? r.id : undefined, need, have: 0, pay });
  }
  buyUpgrade(id: UpgradeId): boolean {
    const cost = this.upgradeCost(id);
    if (cost === null || this.save.money < cost) return false;
    this.save.money -= cost;
    this.level[id] += 1;
    this.sync();
    return true;
  }
  buyRecipe(id: string): boolean {
    const r = recipe(id);
    if (this.save.menu.includes(id) || this.save.money < this.recipeCost(r)) return false;
    this.save.money -= this.recipeCost(r);
    this.save.menu.push(id);
    return true;
  }
  /** Toppings you can put on: every topping used by a pizza on your menu. */
  toppings(): Topping[] {
    const have = new Set(this.save.menu.flatMap((id) => recipe(id).toppings));
    return TOPPINGS.map((t) => t.id).filter((t) => have.has(t));
  }

  toggleTopping(t: Topping) {
    const i = this.table.indexOf(t);
    if (i >= 0) this.table.splice(i, 1);
    else this.table.push(t);
  }
  clearTable() {
    this.table = [];
  }
  /** The waiting order the pizza on the table is right for, preferring `prefer`. */
  matchTable(prefer?: number): Order | null {
    const set = [...this.table].sort().join();
    const fits = (o: Order) => o.state === 'waiting' && [...recipe(o.recipe).toppings].sort().join() === set;
    const p = this.orders.find((o) => o.id === prefer);
    if (p && fits(p)) return p;
    return this.orders.find(fits) ?? null;
  }
  freeSlot() {
    return this.ovens.findIndex((s) => s === null);
  }
  /** Put the table's pizza in the oven for its order. */
  bake(prefer?: number): boolean {
    const o = this.matchTable(prefer);
    const slot = this.freeSlot();
    if (!o || slot < 0) return false;
    this.ovens[slot] = { order: o.id, recipe: o.recipe, t: 0, burnt: false };
    o.state = 'oven';
    this.table = [];
    return true;
  }
  isReady(s: OvenSlot) {
    return !s.burnt && s.t >= this.bakeTime;
  }
  /** Take a ready pizza out of the oven and box it. */
  takeOut(slot: number, events: Event[] = []): Event[] {
    const s = this.ovens[slot];
    if (!s || !this.isReady(s)) return events;
    this.ovens[slot] = null;
    const o = this.orders.find((x) => x.id === s.order);
    if (!o) return events;
    if (o.delivery) o.state = 'box';
    else this.pay(o, events);
    return events;
  }
  private pay(o: Order, events: Event[]) {
    const tip = o.patience / o.maxPatience > 0.5;
    const coins = Math.round(this.priceOf(o) * (tip ? 1.2 : 1));
    this.save.money += coins;
    this.save.earned += coins;
    this.save.served += 1;
    if (this.rushing) this.rushServed += 1;
    this.orders = this.orders.filter((x) => x !== o);
    events.push({ k: 'paid', order: o, coins, tip });
    const q = this.save.quest ?? this.newQuest();
    if (q.kind === 'serve' || (q.kind === 'deliver' && o.delivery) || (q.kind === 'happy' && tip) || (q.kind === 'recipe' && q.recipe === o.recipe)) q.have++;
    if (q.have >= q.need) {
      this.save.money += q.pay;
      this.save.earned += q.pay;
      this.save.quests += 1;
      events.push({ k: 'quest', pay: q.pay });
      this.newQuest();
    }
  }

  startRush(seconds = RUSH_SECONDS) {
    this.rushLeft = seconds;
    this.rushServed = 0;
    this.spawnIn = Math.min(this.spawnIn, 0.5);
  }

  step(dt: number): Event[] {
    const events: Event[] = [];
    if (this.rushLeft > 0) this.rushLeft = Math.max(0, this.rushLeft - dt);

    // New customers.
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      const gap = 9 / (1 + 0.35 * this.level.shop + 0.15 * this.level.chef);
      this.spawnIn = (gap * (0.7 + Math.random() * 0.6)) / (this.rushing ? 2 : 1);
      if (this.orders.length < this.maxOrders + (this.rushing ? 2 : 0)) {
        const delivery = Math.random() < 0.4;
        const menu = this.save.menu;
        // Newer pizzas are a bit more popular, so unlocking one pays off.
        const r = Math.random() < 0.4 ? menu[menu.length - 1] : pick(menu);
        const critic = !this.rushing && --this.toCritic <= 0;
        if (critic) this.toCritic = CRITIC_EVERY;
        const patience = critic ? 40 : delivery ? 75 : 55;
        const o: Order = { id: this.nextId++, name: pick(NAMES), face: pick(FACES), recipe: r, delivery, critic, state: 'waiting', patience, maxPatience: patience };
        this.orders.push(o);
        events.push({ k: 'new', order: o });
      }
    }

    // Customers waiting for their pizza get impatient.
    for (const o of [...this.orders]) {
      if (o.state !== 'waiting') continue;
      o.patience -= dt;
      if (o.patience <= 0) {
        this.orders = this.orders.filter((x) => x !== o);
        events.push({ k: 'left', order: o });
      }
    }

    // Ovens.
    this.ovens.forEach((s, i) => {
      if (!s) return;
      const wasReady = this.isReady(s);
      s.t += dt;
      if (!wasReady && this.isReady(s)) {
        if (this.level.timer) this.takeOut(i, events);
        else events.push({ k: 'ready', slot: i });
      } else if (!s.burnt && s.t >= this.bakeTime + BURN_AFTER) {
        s.burnt = true;
        s.t = 0;
        const o = this.orders.find((x) => x.id === s.order);
        if (o) o.state = 'waiting';
        events.push({ k: 'burnt', slot: i });
      } else if (s.burnt && s.t > 1.5) {
        this.ovens[i] = null;
      }
    });

    // Chef: makes a pizza for the oldest waiting order when an oven is free.
    if (this.level.chef > 0) {
      this.chefIn -= dt;
      if (this.chefIn <= 0) {
        const slot = this.freeSlot();
        const o = this.orders.find((x) => x.state === 'waiting');
        if (slot >= 0 && o) {
          this.ovens[slot] = { order: o.id, recipe: o.recipe, t: 0, burnt: false };
          o.state = 'oven';
          events.push({ k: 'chef', order: o });
          this.chefIn = this.chefEvery;
        } else {
          this.chefIn = 0.3;
        }
      }
    }

    // Drivers: take boxed pizzas out, get paid halfway, then ride back.
    const trip = this.vehicle.trip;
    for (const d of this.drivers) {
      if (d.order === null) {
        const o = this.orders.find((x) => x.state === 'box');
        if (!o) continue;
        o.state = 'road';
        d.order = o.id;
        d.t = 0;
        d.paid = false;
      }
      d.t += dt;
      if (!d.paid && d.t >= trip / 2) {
        d.paid = true;
        const o = this.orders.find((x) => x.id === d.order);
        if (o) this.pay(o, events);
      }
      if (d.t >= trip) d.order = null;
    }
    return events;
  }
}

const UNITS = ['', 'K', 'M', 'B', 'T'];
/** $1,234 · $12.3K · $4.56M */
export function money(n: number): string {
  n = Math.floor(n);
  if (n < 10_000) return `$${n.toLocaleString('en-US')}`;
  let u = 0;
  let x = n;
  while (x >= 1000 && u < UNITS.length - 1) {
    x /= 1000;
    u++;
  }
  return `$${x.toFixed(x >= 100 ? 0 : x >= 10 ? 1 : 2)}${UNITS[u]}`;
}

const SAVE_KEY = 'pizza-rush:shop';

export function load(): Save {
  const s = newSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const got = JSON.parse(raw) as Partial<Save>;
      return { ...s, ...got, levels: { ...s.levels, ...(got.levels ?? {}) }, menu: got.menu?.length ? got.menu : s.menu };
    }
  } catch {
    // a broken save starts a new shop
  }
  return s;
}

export function store(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked; keep playing
  }
}

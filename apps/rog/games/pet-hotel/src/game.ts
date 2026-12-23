// The hotel: pets arrive at the front desk, you check them into rooms, take care of what they
// need, and they pay when they leave happy. Pure game logic, no DOM: the screen reads the state.

export type Need = 'food' | 'bath' | 'play' | 'nap';
export type Tool = Need | 'clean';

export const TOOLS: { id: Tool; emoji: string; label: string }[] = [
  { id: 'food', emoji: '🍖', label: 'Food' },
  { id: 'bath', emoji: '🛁', label: 'Bath' },
  { id: 'play', emoji: '🎾', label: 'Play' },
  { id: 'nap', emoji: '💤', label: 'Nap' },
  { id: 'clean', emoji: '🧹', label: 'Clean' },
];
export const NEED_EMOJI: Record<Need, string> = { food: '🍖', bath: '🛁', play: '🎾', nap: '💤' };
const NEEDS: Need[] = ['food', 'bath', 'play', 'nap'];
/** Seconds a care takes. While it runs the pet is busy and happy. */
const CARE_TIME: Record<Need, number> = { food: 0.6, bath: 1.4, play: 0.9, nap: 2.2 };

export interface Species {
  emoji: string;
  name: string;
  /** What a stay costs. */
  pay: number;
  /** Upgrade level of the hotel sign needed before they come. */
  tier: number;
  /** Seconds a full patience bar lasts in a room. */
  patience: number;
  /** How many things they need, min and max. */
  needs: [number, number];
}

export const SPECIES: Species[] = [
  { emoji: '🐶', name: 'Puppy', pay: 10, tier: 0, patience: 26, needs: [2, 3] },
  { emoji: '🐱', name: 'Kitty', pay: 10, tier: 0, patience: 24, needs: [2, 3] },
  { emoji: '🐹', name: 'Hamster', pay: 8, tier: 0, patience: 28, needs: [2, 2] },
  { emoji: '🐰', name: 'Bunny', pay: 9, tier: 0, patience: 26, needs: [2, 3] },
  { emoji: '🐷', name: 'Piggy', pay: 15, tier: 1, patience: 24, needs: [3, 3] },
  { emoji: '🐢', name: 'Turtle', pay: 14, tier: 1, patience: 36, needs: [3, 4] },
  { emoji: '🦜', name: 'Parrot', pay: 17, tier: 1, patience: 22, needs: [3, 3] },
  { emoji: '🐼', name: 'Panda', pay: 24, tier: 2, patience: 24, needs: [3, 4] },
  { emoji: '🦊', name: 'Fox', pay: 22, tier: 2, patience: 22, needs: [3, 4] },
  { emoji: '🦄', name: 'Unicorn', pay: 38, tier: 3, patience: 22, needs: [4, 4] },
  { emoji: '🐉', name: 'Dragon', pay: 45, tier: 3, patience: 20, needs: [4, 5] },
  { emoji: '🦩', name: 'Flamingo', pay: 68, tier: 4, patience: 24, needs: [4, 4] },
  { emoji: '🐧', name: 'Penguin', pay: 74, tier: 4, patience: 26, needs: [4, 5] },
  { emoji: '🐻', name: 'Big bear', pay: 105, tier: 5, patience: 24, needs: [4, 5] },
  { emoji: '🐊', name: 'Crocodile', pay: 115, tier: 5, patience: 20, needs: [5, 5] },
  { emoji: '🐙', name: 'Octopus', pay: 165, tier: 6, patience: 22, needs: [5, 6] },
  { emoji: '🦖', name: 'T. rex', pay: 190, tier: 6, patience: 18, needs: [5, 6] },
];

/** Some days are different. They come round every few days, a new kind each time. */
export interface DayKind {
  emoji: string;
  name: string;
  note: string;
  /** Most pets want this. */
  want?: Need;
  /** How much faster pets arrive. */
  rush?: number;
  /** What everybody pays, times this. */
  pay?: number;
  /** Seconds between famous guests. */
  vip?: number;
}
const PLAIN: DayKind = { emoji: '🛎️', name: 'A normal day', note: '' };
export const SPECIAL_DAYS: DayKind[] = [
  { emoji: '🌧️', name: 'Muddy day', note: 'It is raining, so almost everyone needs a bath.', want: 'bath' },
  { emoji: '👑', name: 'Famous guests', note: 'Pets with a crown pay four times as much.', vip: 26 },
  { emoji: '🎉', name: 'Party day', note: 'Everyone wants to play, and they pay a bit more.', want: 'play', pay: 1.2 },
  { emoji: '🚗', name: 'Holiday rush', note: 'So many cars outside! Pets come much faster.', rush: 1.6 },
  { emoji: '🍖', name: 'Feast day', note: 'Everyone is hungry, and food makes them tip more.', want: 'food', pay: 1.25 },
  { emoji: '🌙', name: 'Sleepy day', note: 'Everyone wants a nap. Naps take a while!', want: 'nap', pay: 1.15 },
  { emoji: '🏆', name: 'Pet show', note: 'Famous guests all day long, and a big crowd too.', vip: 14, rush: 1.25 },
];
export function dayKind(day: number): DayKind {
  return day >= 3 && day % 3 === 0 ? SPECIAL_DAYS[(day / 3 - 1) % SPECIAL_DAYS.length] : PLAIN;
}

/** What people call your hotel, by the stars you have collected. */
export const RANKS: [number, string][] = [
  [0, 'Tiny inn'],
  [6, 'Cozy hotel'],
  [15, 'Good hotel'],
  [30, 'Great hotel'],
  [50, 'Grand hotel'],
  [75, 'Famous hotel'],
  [105, 'Royal palace hotel'],
  [150, 'Best hotel in the world'],
];
export const rankOf = (stars: number) => [...RANKS].reverse().find(([n]) => stars >= n)![1];
export const nextRank = (stars: number) => RANKS.find(([n]) => stars < n) ?? null;

export type UpgradeId = 'beds' | 'treats' | 'helper' | 'sign' | 'lobby' | 'gym' | 'grand';
export interface Upgrade {
  id: UpgradeId;
  emoji: string;
  name: string;
  /** What each level does, for the shop. */
  says: string[];
  cost: number[];
}
export const UPGRADES: Upgrade[] = [
  {
    id: 'sign',
    emoji: '🌟',
    name: 'Fancy sign',
    says: ['Piggies, turtles and parrots come to stay', 'Pandas and foxes come to stay', 'Unicorns and dragons come to stay!', 'Flamingos and penguins come to stay!', 'Bears and crocodiles come to stay!', 'Octopuses and T. rexes come to stay!'],
    cost: [40, 110, 240, 1500, 7000, 24000],
  },
  {
    id: 'beds',
    emoji: '🛏️',
    name: 'Comfy beds',
    says: ['Pets wait 25% longer', 'Pets wait 50% longer', 'Pets wait 80% longer', 'Pets wait twice as long', 'Pets wait 2.3 times as long'],
    cost: [30, 80, 170, 2000, 11000],
  },
  {
    id: 'treats',
    emoji: '🍪',
    name: 'Yummy treats',
    says: ['Pets pay 25% more', 'Pets pay 50% more', 'Pets pay double', 'Pets pay 2.5 times as much', 'Pets pay 3 times as much'],
    cost: [35, 90, 200, 3000, 18000],
  },
  {
    id: 'helper',
    emoji: '🧑‍🍳',
    name: 'Helper',
    says: ['A helper does a job every 7 s', 'Every 4.5 s', 'Every 2.5 s', 'Every 1.8 s', 'Every 1.3 s'],
    cost: [50, 120, 230, 4000, 22000],
  },
  {
    id: 'lobby',
    emoji: '🪴',
    name: 'Nice lobby',
    says: ['Pets wait 40% longer at the front desk', 'Pets wait 80% longer at the front desk', 'Pets wait 2.3 times as long at the front desk'],
    cost: [80, 1200, 8000],
  },
  {
    id: 'gym',
    emoji: '🫧',
    name: 'Better tools',
    says: ['Food, baths, games and naps are 20% quicker', '40% quicker', '55% quicker'],
    cost: [120, 1800, 12000],
  },
  {
    id: 'grand',
    emoji: '🏰',
    name: 'Make it grand',
    says: ['A rose garden: everyone pays 15% more', 'A golden door: 30% more', 'A swimming pool: 45% more', 'A music hall: 60% more', 'A tall tower: 75% more', 'A rooftop park: 90% more', 'Crystal lamps: 105% more', 'The grandest hotel of all: 120% more'],
    cost: [6000, 12000, 22000, 36000, 55000, 80000, 110000, 150000],
  },
];
const BEDS = [1, 1.25, 1.5, 1.8, 2, 2.3];
const TREATS = [1, 1.25, 1.5, 2, 2.5, 3];
const HELPER = [0, 7, 4.5, 2.5, 1.8, 1.3];
const LOBBY = [1, 1.4, 1.8, 2.3];
const GRAND = 0.15;
const QUICK = [1, 0.8, 0.6, 0.45];

export const MAX_ROOMS = 12;
export const START_ROOMS = 2;
export const ROOM_COST = [0, 0, 25, 50, 90, 140, 200, 280, 900, 3000, 8000, 16000];
export const MAX_WAITING = 4;
/** Seconds a pet waits at the front desk before it gives up. */
const DESK_PATIENCE = 18;

export interface Pet {
  uid: number;
  sp: Species;
  needs: Need[];
  /** A famous guest pays four times as much. */
  vip: boolean;
  /** 1 = full, 0 = gone. */
  patience: number;
  /** Seconds left on a care in progress. */
  busy: number;
  busyWith: Need | null;
  /** Time a happy face or a grumble shows. */
  mood: number;
  moodFace: string;
}

export interface Room {
  pet: Pet | null;
  dirty: boolean;
  /** Seconds the "paid" coin pop shows. */
  pop: number;
  popText: string;
}

/** Things that happened, for sounds and little effects. */
export type HotelEvent =
  | { k: 'arrive' }
  | { k: 'checkin'; room: number }
  | { k: 'care'; room: number; need: Need }
  | { k: 'wrong'; room: number }
  | { k: 'paid'; room: number; coins: number }
  | { k: 'grumpy'; where: 'desk' | 'room' }
  | { k: 'clean'; room: number }
  | { k: 'buy' }
  | { k: 'nope' }
  | { k: 'helper'; room: number };

/** Small fast random numbers from a seed (mulberry32), so every device gets the same guests. */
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

export interface SaveData {
  day: number;
  coins: number;
  rooms: number;
  up: Record<UpgradeId, number>;
  /** Stars collected so far. */
  stars?: number;
}

export class Hotel {
  /** Seconds in a day. */
  readonly length: number;
  t = 0;
  over = false;
  coins = 0;
  /** Coins earned today (what the race is scored on; buying things doesn't lower it). */
  earned = 0;
  happy = 0;
  grumpy = 0;
  day = 1;
  stars = 0;
  kind: DayKind = PLAIN;
  /** Coins to earn today for the first star. */
  goal = 0;
  rooms: Room[] = [];
  desk: Pet[] = [];
  up: Record<UpgradeId, number> = { beds: 0, treats: 0, helper: 0, sign: 0, lobby: 0, gym: 0, grand: 0 };
  tool: Tool = 'food';
  events: HotelEvent[] = [];
  private rand: () => number;
  private nextArrival = 1.2;
  private helperT = 0;
  private nextVip = 8;
  private uid = 1;

  constructor(seed: number, length: number, save?: SaveData) {
    this.rand = rng(seed);
    this.length = length;
    let n = START_ROOMS;
    if (save) {
      this.day = save.day;
      this.coins = save.coins;
      n = save.rooms;
      this.up = { ...this.up, ...save.up };
      this.stars = save.stars ?? 0;
      this.kind = dayKind(this.day);
    }
    for (let i = 0; i < n; i++) this.rooms.push(newRoom());
    this.goal = this.goalFor();
  }

  /** What a grand hotel adds to every bill. */
  private get shine() {
    return 1 + GRAND * this.up.grand;
  }

  /** A fair goal for the hotel as it is this morning. */
  private goalFor(): number {
    const pool = SPECIES.filter(s => s.tier <= this.up.sign);
    const pay = this.shine * (pool.reduce((a, s) => a + s.pay, 0) / pool.length) * TREATS[this.up.treats] * (this.kind.pay ?? 1) * 1.55;
    const coming = (this.length / (4.7 / this.dayFactor)) * (this.kind.rush ?? 1);
    const fit = (this.rooms.length * this.length) / 17;
    const n = Math.min(coming, fit, 34) * (0.6 + 0.03 * Math.min(20, this.day));
    return Math.max(40, Math.round((pay * n) / 10) * 10);
  }

  /** Stars for the day: reach the goal, reach it one and a half times, and let nobody leave grumpy (or twice the goal). */
  dayStars(): number {
    if (this.earned < this.goal) return 0;
    return 1 + (this.earned >= this.goal * 1.5 ? 1 : 0) + (this.grumpy === 0 || this.earned >= this.goal * 2 ? 1 : 0);
  }

  save(): SaveData {
    return { day: this.day, coins: this.coins, rooms: this.rooms.length, up: { ...this.up }, stars: this.stars };
  }

  get timeLeft() {
    return Math.max(0, this.length - this.t);
  }

  /** Harder each day in solo: pets lose patience faster and come more often. */
  private get dayFactor() {
    return 1 + Math.min(0.6, (this.day - 1) * 0.08) + Math.min(0.4, Math.max(0, this.day - 9) * 0.02);
  }

  update(dt: number) {
    if (this.over) return;
    this.t += dt;
    if (this.t >= this.length) {
      this.t = this.length;
      this.over = true;
      return;
    }
    // arrivals: every 6.5 s at the start of the day, every 2.8 s at the end
    this.nextArrival -= dt;
    if (this.nextArrival <= 0) {
      const f = this.t / this.length;
      const gap = (6.5 - 3.7 * f) / this.dayFactor / (this.kind.rush ?? 1);
      this.nextArrival = gap * (0.7 + this.rand() * 0.6);
      this.arrive();
    }
    // the front desk
    for (const p of this.desk) p.patience -= (dt / (DESK_PATIENCE * LOBBY[this.up.lobby])) * this.dayFactor;
    const left = this.desk.filter(p => p.patience <= 0);
    if (left.length) {
      this.desk = this.desk.filter(p => p.patience > 0);
      for (const _ of left) {
        this.grumpy++;
        this.events.push({ k: 'grumpy', where: 'desk' });
      }
    }
    // the rooms
    this.rooms.forEach((r, i) => {
      if (r.pop > 0) r.pop -= dt;
      const p = r.pet;
      if (!p) return;
      if (p.mood > 0) p.mood -= dt;
      if (p.busy > 0) {
        p.busy -= dt;
        if (p.busy <= 0) {
          p.busy = 0;
          p.busyWith = null;
          if (!p.needs.length) this.checkout(i);
        }
        return;
      }
      p.patience -= (dt / (p.sp.patience * BEDS[this.up.beds])) * this.dayFactor;
      if (p.patience <= 0) {
        r.pet = null;
        r.dirty = true;
        this.grumpy++;
        this.events.push({ k: 'grumpy', where: 'room' });
      }
    });
    // the helper does one job now and then: the oldest-waiting need, or a dirty room
    if (this.up.helper) {
      this.helperT += dt;
      if (this.helperT >= HELPER[this.up.helper]) {
        this.helperT = 0;
        this.helperJob();
      }
    }
  }

  private arrive() {
    if (this.desk.length >= MAX_WAITING) return;
    const pool = SPECIES.filter(s => s.tier <= this.up.sign);
    // fancier pets are rarer: newest tier unlocked shows up about a third of the time
    const r = this.rand();
    let sp: Species;
    const top = pool.filter(s => s.tier === this.up.sign && s.tier > 0);
    if (top.length && r < 0.35) sp = top[Math.floor(this.rand() * top.length)];
    else sp = pool[Math.floor(this.rand() * pool.length)];
    const [lo, hi] = sp.needs;
    const n = lo + Math.floor(this.rand() * (hi - lo + 1));
    const needs: Need[] = [];
    for (let i = 0; i < n; i++) {
      let need = NEEDS[Math.floor(this.rand() * NEEDS.length)];
      if (this.kind.want && this.rand() < 0.5) need = this.kind.want;
      if (needs[needs.length - 1] === need) need = NEEDS[(NEEDS.indexOf(need) + 1) % NEEDS.length];
      needs.push(need);
    }
    const vip = !!this.kind.vip && this.t >= this.nextVip;
    if (vip) this.nextVip = this.t + this.kind.vip!;
    this.desk.push({ uid: this.uid++, sp, needs, vip, patience: 1, busy: 0, busyWith: null, mood: 0, moodFace: '' });
    this.events.push({ k: 'arrive' });
  }

  /** Tap a pet at the desk: it goes to the first clean empty room. */
  checkIn(deskIndex: number): boolean {
    if (this.over) return false;
    const p = this.desk[deskIndex];
    if (!p) return false;
    const room = this.rooms.findIndex(r => !r.pet && !r.dirty);
    if (room < 0) {
      this.events.push({ k: 'nope' });
      return false;
    }
    this.desk.splice(deskIndex, 1);
    // a fresh room cheers them up
    p.patience = 1;
    this.rooms[room].pet = p;
    this.events.push({ k: 'checkin', room });
    return true;
  }

  /** Tap a room with the tool in hand. */
  tapRoom(i: number): boolean {
    if (this.over) return false;
    const r = this.rooms[i];
    if (!r) return false;
    if (!r.pet) {
      if (r.dirty && this.tool === 'clean') {
        r.dirty = false;
        this.events.push({ k: 'clean', room: i });
        return true;
      }
      // tapping an empty room with a pet waiting checks the first one in
      if (!r.dirty && this.desk.length) return this.checkIn(0);
      this.events.push({ k: 'nope' });
      return false;
    }
    const p = r.pet;
    if (p.busy > 0) return false;
    if (this.tool === p.needs[0]) {
      this.care(i, p.needs[0]);
      return true;
    }
    p.patience = Math.max(0.02, p.patience - 0.08);
    p.mood = 0.8;
    p.moodFace = '😾';
    this.events.push({ k: 'wrong', room: i });
    return false;
  }

  private care(i: number, need: Need) {
    const p = this.rooms[i].pet!;
    p.needs.shift();
    p.busy = CARE_TIME[need] * QUICK[this.up.gym];
    p.busyWith = need;
    p.patience = Math.min(1, p.patience + 0.3);
    this.events.push({ k: 'care', room: i, need });
  }

  private checkout(i: number) {
    const r = this.rooms[i];
    const p = r.pet!;
    // the happier they are, the bigger the tip
    const coins = Math.round(p.sp.pay * TREATS[this.up.treats] * (this.kind.pay ?? 1) * this.shine * (p.vip ? 4 : 1) * (1 + p.patience));
    this.coins += coins;
    this.earned += coins;
    this.happy++;
    r.pet = null;
    r.dirty = true;
    r.pop = 1.4;
    r.popText = `+${coins}`;
    this.events.push({ k: 'paid', room: i, coins });
  }

  private helperJob() {
    let best = -1,
      bestP = 2;
    this.rooms.forEach((r, i) => {
      if (r.pet && r.pet.busy <= 0 && r.pet.needs.length && r.pet.patience < bestP) {
        best = i;
        bestP = r.pet.patience;
      }
    });
    if (best >= 0) {
      this.care(best, this.rooms[best].pet!.needs[0]);
      this.events.push({ k: 'helper', room: best });
      return;
    }
    const dirty = this.rooms.findIndex(r => r.dirty);
    if (dirty >= 0) {
      this.rooms[dirty].dirty = false;
      this.events.push({ k: 'helper', room: dirty });
    }
  }

  roomCost(): number {
    return this.rooms.length >= MAX_ROOMS ? Infinity : ROOM_COST[this.rooms.length];
  }

  buyRoom(): boolean {
    const c = this.roomCost();
    if (this.over || this.coins < c) {
      this.events.push({ k: 'nope' });
      return false;
    }
    this.coins -= c;
    this.rooms.push(newRoom());
    this.events.push({ k: 'buy' });
    return true;
  }

  upgradeCost(id: UpgradeId): number {
    const u = UPGRADES.find(u => u.id === id)!;
    return u.cost[this.up[id]] ?? Infinity;
  }

  buyUpgrade(id: UpgradeId): boolean {
    const c = this.upgradeCost(id);
    if (this.over || this.coins < c) {
      this.events.push({ k: 'nope' });
      return false;
    }
    this.coins -= c;
    this.up[id]++;
    this.events.push({ k: 'buy' });
    return true;
  }

  /** A score line for friends: [earned, happy, grumpy, rooms]. */
  score(): [number, number, number, number] {
    return [this.earned, this.happy, this.grumpy, this.rooms.length];
  }
}

function newRoom(): Room {
  return { pet: null, dirty: false, pop: 0, popText: '' };
}

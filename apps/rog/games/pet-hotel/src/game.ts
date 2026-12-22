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
];

export type UpgradeId = 'beds' | 'treats' | 'helper' | 'sign';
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
    says: ['Piggies, turtles and parrots come to stay', 'Pandas and foxes come to stay', 'Unicorns and dragons come to stay!'],
    cost: [40, 110, 240],
  },
  {
    id: 'beds',
    emoji: '🛏️',
    name: 'Comfy beds',
    says: ['Pets wait 25% longer', 'Pets wait 50% longer', 'Pets wait 80% longer'],
    cost: [30, 80, 170],
  },
  {
    id: 'treats',
    emoji: '🍪',
    name: 'Yummy treats',
    says: ['Pets pay 25% more', 'Pets pay 50% more', 'Pets pay double'],
    cost: [35, 90, 200],
  },
  {
    id: 'helper',
    emoji: '🧑‍🍳',
    name: 'Helper',
    says: ['A helper does a job every 7 s', 'Every 4.5 s', 'Every 2.5 s'],
    cost: [50, 120, 230],
  },
];
const BEDS = [1, 1.25, 1.5, 1.8];
const TREATS = [1, 1.25, 1.5, 2];
const HELPER = [0, 7, 4.5, 2.5];

export const MAX_ROOMS = 8;
export const START_ROOMS = 2;
export const ROOM_COST = [0, 0, 25, 50, 90, 140, 200, 280];
export const MAX_WAITING = 4;
/** Seconds a pet waits at the front desk before it gives up. */
const DESK_PATIENCE = 18;

export interface Pet {
  uid: number;
  sp: Species;
  needs: Need[];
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
  rooms: Room[] = [];
  desk: Pet[] = [];
  up: Record<UpgradeId, number> = { beds: 0, treats: 0, helper: 0, sign: 0 };
  tool: Tool = 'food';
  events: HotelEvent[] = [];
  private rand: () => number;
  private nextArrival = 1.2;
  private helperT = 0;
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
    }
    for (let i = 0; i < n; i++) this.rooms.push(newRoom());
  }

  save(): SaveData {
    return { day: this.day, coins: this.coins, rooms: this.rooms.length, up: { ...this.up } };
  }

  get timeLeft() {
    return Math.max(0, this.length - this.t);
  }

  /** Harder each day in solo: pets lose patience faster and come more often. */
  private get dayFactor() {
    return 1 + Math.min(0.6, (this.day - 1) * 0.08);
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
      const gap = (6.5 - 3.7 * f) / this.dayFactor;
      this.nextArrival = gap * (0.7 + this.rand() * 0.6);
      this.arrive();
    }
    // the front desk
    for (const p of this.desk) p.patience -= (dt / DESK_PATIENCE) * this.dayFactor;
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
      if (needs[needs.length - 1] === need) need = NEEDS[(NEEDS.indexOf(need) + 1) % NEEDS.length];
      needs.push(need);
    }
    this.desk.push({ uid: this.uid++, sp, needs, patience: 1, busy: 0, busyWith: null, mood: 0, moodFace: '' });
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
    p.busy = CARE_TIME[need];
    p.busyWith = need;
    p.patience = Math.min(1, p.patience + 0.3);
    this.events.push({ k: 'care', room: i, need });
  }

  private checkout(i: number) {
    const r = this.rooms[i];
    const p = r.pet!;
    // the happier they are, the bigger the tip
    const coins = Math.round(p.sp.pay * TREATS[this.up.treats] * (1 + p.patience));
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

  /** Start the next day in solo: keep the hotel, clear the guests. */
  nextDay(seed: number) {
    this.rand = rng(seed);
    this.day++;
    this.t = 0;
    this.over = false;
    this.earned = this.happy = this.grumpy = 0;
    this.desk = [];
    this.nextArrival = 1.2;
    this.helperT = 0;
    for (const r of this.rooms) Object.assign(r, newRoom());
  }

  /** A score line for friends: [earned, happy, grumpy, rooms]. */
  score(): [number, number, number, number] {
    return [this.earned, this.happy, this.grumpy, this.rooms.length];
  }
}

function newRoom(): Room {
  return { pet: null, dirty: false, pop: 0, popText: '' };
}

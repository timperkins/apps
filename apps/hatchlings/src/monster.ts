// Monsters: what they are, how they grow, and how they get hungry. Plain data, no DOM.

export type Element = 'ember' | 'leaf' | 'zap' | 'splash';
export const ELEMENTS: Element[] = ['ember', 'leaf', 'zap', 'splash'];

export const ELEMENT_INFO: Record<Element, { name: string; emoji: string; hue: number; spread: number; egg: string; beats: Element; special: string }> = {
  ember: { name: 'Ember', emoji: '🔥', hue: 14, spread: 16, egg: 'Warm and toasty', beats: 'leaf', special: 'Flame Puff' },
  leaf: { name: 'Leaf', emoji: '🌿', hue: 115, spread: 30, egg: 'Smells like grass', beats: 'zap', special: 'Vine Whip' },
  zap: { name: 'Zap', emoji: '⚡', hue: 48, spread: 10, egg: 'Tingles when you touch it', beats: 'splash', special: 'Zap Zing' },
  splash: { name: 'Splash', emoji: '💧', hue: 200, spread: 22, egg: 'Cool and a bit wet', beats: 'ember', special: 'Bubble Blast' },
};

/** 1.5 when `a` hits `b` where it's strong, 0.67 where it's weak. */
export function elementMult(a: Element, b: Element): number {
  if (ELEMENT_INFO[a].beats === b) return 1.5;
  if (ELEMENT_INFO[b].beats === a) return 0.67;
  return 1;
}

/** How a monster looks. Every number is picked once at the egg and never changes. */
export interface Look {
  hue: number;
  body: number; // 0 round, 1 tall, 2 wide, 3 boxy
  eyes: number; // 1 to 3
  top: number; // 0 nubs, 1 ears, 2 horns, 3 antennae
  pattern: number; // 0 belly, 1 spots, 2 stripes
  tail: number; // 0 none, 1 curly, 2 pointy
  wings: boolean;
}

export interface Stats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
}

export interface Monster {
  name: string;
  element: Element;
  look: Look;
  level: number;
  xp: number;
  base: Stats; // level 1 stats
  bonus: Stats; // from food and training
  hunger: number; // 0 starving .. 100 full
  joy: number; // 0 sad .. 100 happy
  energy: number; // 0 worn out .. 100 ready
  napUntil: number; // ms timestamp, 0 when awake
  wins: number;
  losses: number;
  bornAt: number;
  tick: number; // last time hunger etc. were updated
}

export type Rng = () => number;

export function mulberry(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

export function randomLook(element: Element, r: Rng): Look {
  const info = ELEMENT_INFO[element];
  return {
    hue: Math.round(info.hue + (r() * 2 - 1) * info.spread + 360) % 360,
    body: int(r, 0, 3),
    eyes: pick(r, [1, 2, 2, 2, 3]),
    top: int(r, 0, 3),
    pattern: int(r, 0, 2),
    tail: int(r, 0, 2),
    wings: r() < 0.35,
  };
}

const BASE: Record<Element, Stats> = {
  ember: { hp: 38, atk: 12, def: 9, spd: 10 },
  leaf: { hp: 44, atk: 10, def: 11, spd: 8 },
  zap: { hp: 36, atk: 11, def: 8, spd: 13 },
  splash: { hp: 42, atk: 10, def: 10, spd: 10 },
};

export function newMonster(element: Element, look: Look, name: string, r: Rng, now = Date.now()): Monster {
  const b = BASE[element];
  const wiggle = () => int(r, -1, 1);
  return {
    name,
    element,
    look,
    level: 1,
    xp: 0,
    base: { hp: b.hp + wiggle() * 2, atk: b.atk + wiggle(), def: b.def + wiggle(), spd: b.spd + wiggle() },
    bonus: { hp: 0, atk: 0, def: 0, spd: 0 },
    hunger: 70,
    joy: 70,
    energy: 100,
    napUntil: 0,
    wins: 0,
    losses: 0,
    bornAt: now,
    tick: now,
  };
}

export const BATTLE_LEVEL = 3;
export const BIG_MOVE_LEVEL = 5;
export const DOUBLE_LEVEL = 10;
export const SLURP_LEVEL = 15;
export const MAX_LEVEL = 30;

export function stage(level: number): 0 | 1 | 2 {
  return level >= 10 ? 2 : level >= 5 ? 1 : 0;
}
export const STAGE_NAMES = ['Baby', 'Kid', 'Grown-up'] as const;

export function stats(m: Pick<Monster, 'level' | 'base' | 'bonus'>): Stats {
  const l = m.level - 1;
  return {
    hp: m.base.hp + l * 6 + m.bonus.hp,
    atk: m.base.atk + l * 2 + m.bonus.atk,
    def: m.base.def + l * 2 + m.bonus.def,
    spd: m.base.spd + l * 2 + m.bonus.spd,
  };
}

/** Food and training can raise each stat this far above normal for the level. */
export const bonusCap = (level: number) => 2 + level * 2;

export const xpToNext = (level: number) => 20 + level * 15;

/** Adds XP and returns how many levels it gained. */
export function gainXp(m: Monster, xp: number): number {
  let ups = 0;
  m.xp += Math.max(0, Math.round(xp));
  while (m.level < MAX_LEVEL && m.xp >= xpToNext(m.level)) {
    m.xp -= xpToNext(m.level);
    m.level++;
    ups++;
  }
  if (m.level >= MAX_LEVEL) m.xp = 0;
  return ups;
}

export function addBonus(m: Monster, key: keyof Stats, n: number): boolean {
  const cap = key === 'hp' ? bonusCap(m.level) * 3 : bonusCap(m.level);
  if (m.bonus[key] >= cap) return false;
  m.bonus[key] = Math.min(cap, m.bonus[key] + n);
  return true;
}

const clamp = (v: number) => Math.max(0, Math.min(100, v));

export const NAP_MS = 20000;

/** Moves the clock on: monsters get hungry and bored slowly, and rest when left alone. */
export function tickCare(m: Monster, now = Date.now()): void {
  const hours = Math.max(0, (now - m.tick) / 3.6e6);
  m.tick = now;
  m.hunger = clamp(m.hunger - hours * 6);
  m.joy = clamp(m.joy - hours * 5);
  m.energy = clamp(m.energy + hours * 15);
  if (m.napUntil) {
    if (now >= m.napUntil) {
      m.napUntil = 0;
      m.energy = 100;
    }
  }
}

export function napProgress(m: Monster, now = Date.now()): number {
  if (!m.napUntil) return 1;
  return Math.min(1, 1 - (m.napUntil - now) / NAP_MS);
}

export function mood(m: Monster): 'happy' | 'ok' | 'sad' | 'hungry' | 'tired' | 'sleep' {
  if (m.napUntil) return 'sleep';
  if (m.hunger < 20) return 'hungry';
  if (m.energy < 15) return 'tired';
  if (m.joy < 25) return 'sad';
  if (m.joy > 65 && m.hunger > 50) return 'happy';
  return 'ok';
}

/** Why it can't battle right now, or null if it can. */
export function cantBattle(m: Monster): string | null {
  if (m.level < BATTLE_LEVEL) return `${m.name} needs to reach level ${BATTLE_LEVEL} to battle.`;
  if (m.napUntil) return `${m.name} is napping.`;
  if (m.hunger < 15) return `${m.name} is too hungry to battle. Feed it first!`;
  if (m.energy < 15) return `${m.name} is too tired. Let it nap!`;
  return null;
}

const SYL_A = ['Gro', 'Bli', 'Mo', 'Zu', 'Pip', 'Ka', 'Wum', 'Fen', 'Lu', 'Tob', 'Snu', 'Ri', 'Quo', 'Dax', 'Nib', 'Ho'];
const SYL_B = ['bo', 'mp', 'zle', 'ki', 'ggy', 'ro', 'nk', 'ffle', 'li', 'x', 'bert', 'mo', 'tch', 'pa', 'zo', 'dle'];
export function randomName(r: Rng = Math.random): string {
  return pick(r, SYL_A) + pick(r, SYL_B);
}

/** A wild monster for solo battles, close to the player's level. */
export function wildMonster(level: number, r: Rng): Monster {
  const element = pick(r, ELEMENTS);
  const m = newMonster(element, randomLook(element, r), 'Wild ' + randomName(r), r);
  m.level = Math.max(1, Math.min(MAX_LEVEL, level + int(r, -1, 1)));
  const extra = Math.floor(m.level / 2);
  m.bonus = { hp: extra * 2, atk: int(r, 0, extra), def: int(r, 0, extra), spd: int(r, 0, extra) };
  return m;
}

/** What other players see of a monster: its look and battle stats, not its hunger. */
export interface Card {
  name: string;
  element: Element;
  look: Look;
  level: number;
  stats: Stats;
  wins: number;
  ready: boolean; // can battle right now
}

export function toCard(m: Monster): Card {
  return { name: m.name, element: m.element, look: m.look, level: m.level, stats: stats(m), wins: m.wins, ready: !cantBattle(m) };
}

/** A card from another device, made safe to use. */
export function cleanCard(c: unknown): Card | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : lo);
  if (!ELEMENTS.includes(o.element as Element)) return null;
  const look = (o.look ?? {}) as Record<string, unknown>;
  const st = (o.stats ?? {}) as Record<string, unknown>;
  const level = num(o.level, 1, MAX_LEVEL);
  const cap = 60 + level * 12;
  return {
    name: String(o.name ?? 'Monster').slice(0, 14) || 'Monster',
    element: o.element as Element,
    look: {
      hue: num(look.hue, 0, 359),
      body: num(look.body, 0, 3),
      eyes: num(look.eyes, 1, 3),
      top: num(look.top, 0, 3),
      pattern: num(look.pattern, 0, 2),
      tail: num(look.tail, 0, 2),
      wings: look.wings === true,
    },
    level,
    stats: { hp: num(st.hp, 1, cap * 2), atk: num(st.atk, 1, cap), def: num(st.def, 1, cap), spd: num(st.spd, 1, cap) },
    wins: num(o.wins, 0, 1e6),
    ready: o.ready === true,
  };
}

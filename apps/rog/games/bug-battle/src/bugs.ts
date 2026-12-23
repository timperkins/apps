// The bugs you raise: species, levels, stats, and the save kept in the browser.

import type { Stage } from '../../../shared/levels';

export type SpeciesId = 'ant' | 'beetle' | 'ladybug' | 'spider' | 'scorpion' | 'bee';

export interface Species {
  id: SpeciesId;
  name: string;
  emoji: string;
  cost: number; // sugar for the egg; 0 = the starter
  hp: number;
  atk: number;
  spd: number;
  size: number;
  special: string;
  about: string;
  cd: number; // special cooldown, seconds
}

export const SPECIES: Record<SpeciesId, Species> = {
  ant: { id: 'ant', name: 'Ant', emoji: '🐜', cost: 0, hp: 64, atk: 8, spd: 150, size: 18, cd: 9, special: 'Swarm', about: 'Calls 3 little ants to bite for it.' },
  beetle: { id: 'beetle', name: 'Rhino Beetle', emoji: '🪲', cost: 60, hp: 104, atk: 10, spd: 108, size: 24, cd: 5, special: 'Horn Charge', about: 'Charges forward and sends bugs flying.' },
  ladybug: { id: 'ladybug', name: 'Ladybug', emoji: '🐞', cost: 60, hp: 84, atk: 8, spd: 128, size: 20, cd: 9, special: 'Shell Up', about: 'Hides in its shell: no damage and it heals.' },
  spider: { id: 'spider', name: 'Spider', emoji: '🕷️', cost: 120, hp: 72, atk: 9, spd: 138, size: 20, cd: 4, special: 'Web Shot', about: 'Shoots sticky web that slows bugs down.' },
  scorpion: { id: 'scorpion', name: 'Scorpion', emoji: '🦂', cost: 200, hp: 92, atk: 12, spd: 112, size: 22, cd: 6, special: 'Poison Sting', about: 'Long tail sting that keeps hurting.' },
  bee: { id: 'bee', name: 'Bumble Bee', emoji: '🐝', cost: 300, hp: 58, atk: 9, spd: 178, size: 18, cd: 5, special: 'Stinger Storm', about: 'Super fast. Fires 3 stingers at once.' },
};
export const SPECIES_ORDER: SpeciesId[] = ['ant', 'beetle', 'ladybug', 'spider', 'scorpion', 'bee'];

export const MAX_LEVEL = 20;
/** A battle in the league: the bugs waiting for you, and maybe a giant. */
export interface Bout extends Stage {
  foes: [species: SpeciesId, level: number][];
  skill: number;
  /** The last foe is this many times its size, with armor to match. */
  giant?: { name: string; size: number; hp: number };
  /** How hard the foes hit (1 is normal). */
  might: number;
  /** Foes go after you instead of each other. */
  gang?: boolean;
  /** Sugar for the first win. */
  sugar: number;
}

export const LEAGUE: Bout[] = [
  { name: 'Garden path', note: 'Two sleepy ants.', foes: [['ant', 1], ['ant', 1]], skill: 0.15, might: 0.5, sugar: 25 },
  { name: 'Flower bed', note: 'Ladybugs that hide in their shells.', mood: 'dawn', foes: [['ladybug', 1], ['ant', 1], ['ant', 2]], skill: 0.25, might: 0.55, sugar: 30 },
  { name: 'Under the shed', note: 'Sticky webs in the dark.', mood: 'night', foes: [['spider', 2], ['spider', 2]], skill: 0.3, might: 0.45, gang: true, sugar: 35 },
  { name: 'Queen Anthea', note: 'A giant ant queen. Keep moving!', mood: 'dusk', foes: [['ant', 3]], skill: 0.4, might: 0.6, giant: { name: 'Queen Anthea', size: 1.9, hp: 1.6 }, sugar: 60 },
  { name: 'Beetle rink', note: 'Four rhino beetles bumping everyone.', foes: [['beetle', 4], ['beetle', 4], ['beetle', 4], ['beetle', 5]], skill: 0.45, might: 0.65, sugar: 45 },
  { name: 'Hot sand', note: 'Scorpion stings keep on hurting.', mood: 'sand', foes: [['scorpion', 5], ['scorpion', 5], ['spider', 6]], skill: 0.5, might: 0.65, sugar: 50 },
  { name: 'The hive', note: 'Five fast bees.', foes: [['bee', 7], ['bee', 7], ['bee', 7], ['bee', 8], ['bee', 8]], skill: 0.55, might: 0.8, sugar: 60 },
  { name: 'Big Horn', note: 'A beetle as big as a boot.', mood: 'rain', foes: [['ant', 6], ['beetle', 8]], skill: 0.5, might: 0.45, giant: { name: 'Big Horn', size: 2, hp: 1.7 }, gang: true, sugar: 90 },
  { name: 'Foggy pond', note: 'One of every kind.', mood: 'fog', foes: [['ant', 9], ['beetle', 9], ['ladybug', 8], ['spider', 9], ['scorpion', 9], ['bee', 9]], skill: 0.55, might: 0.7, sugar: 80 },
  { name: 'Storm drain', note: 'Three scorpions, all after you.', mood: 'storm', foes: [['scorpion', 8], ['scorpion', 8], ['scorpion', 9]], skill: 0.5, might: 0.35, gang: true, sugar: 90 },
  { name: 'Grandma Longlegs', note: 'A giant spider and her children.', mood: 'night', foes: [['spider', 8], ['spider', 8], ['spider', 12]], skill: 0.55, might: 0.35, giant: { name: 'Grandma Longlegs', size: 2.1, hp: 1.6 }, gang: true, sugar: 120 },
  { name: 'King of the Bugs', note: 'The biggest scorpion there is.', mood: 'embers', foes: [['bee', 12], ['beetle', 12], ['scorpion', 15]], skill: 0.65, might: 0.6, giant: { name: 'King Stinger', size: 2.2, hp: 1.8 }, sugar: 200 },
];

export const FEED_COST = 8;
export const FEED_XP = 25;

export interface Stats {
  maxHp: number;
  atk: number;
  spd: number;
  size: number;
}

export function statsFor(species: SpeciesId, level: number): Stats {
  const s = SPECIES[species];
  const l = Math.max(1, Math.min(MAX_LEVEL, level)) - 1;
  return {
    maxHp: Math.round(s.hp * 3.2 * (1 + 0.12 * l)),
    atk: Math.round(s.atk * (1 + 0.1 * l) * 10) / 10,
    spd: Math.round(s.spd * (1 + 0.02 * l)),
    size: Math.round(s.size * (1 + 0.03 * l) * 10) / 10,
  };
}

export interface Bug {
  id: string;
  species: SpeciesId;
  name: string;
  level: number;
  xp: number;
  wins: number;
}

export const xpToNext = (level: number) => 30 + level * 20;

/** Adds XP; returns how many levels the bug went up. */
export function gainXp(bug: Bug, xp: number): number {
  let ups = 0;
  if (bug.level >= MAX_LEVEL) return 0;
  bug.xp += xp;
  while (bug.level < MAX_LEVEL && bug.xp >= xpToNext(bug.level)) {
    bug.xp -= xpToNext(bug.level);
    bug.level++;
    ups++;
  }
  if (bug.level >= MAX_LEVEL) bug.xp = 0;
  return ups;
}

const NAMES = ['Chompy', 'Zippy', 'Crunch', 'Buzzy', 'Pinchy', 'Skitter', 'Nibbles', 'Rocky', 'Sparky', 'Jumbo', 'Tiny', 'Boomer', 'Wiggles', 'Shadow', 'Ziggy', 'Pebble', 'Comet', 'Biscuit', 'Turbo', 'Fang'];
export const randomName = (r = Math.random) => NAMES[Math.floor(r() * NAMES.length)];

export function newBug(species: SpeciesId, r = Math.random): Bug {
  return { id: Math.floor(r() * 1e9).toString(36), species, name: randomName(r), level: 1, xp: 0, wins: 0 };
}

/** What other devices see of your bug. */
export interface Card {
  name: string;
  species: SpeciesId;
  level: number;
}
export const toCard = (b: Bug): Card => ({ name: b.name, species: b.species, level: b.level });

export function cleanCard(c: unknown): Card | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  if (typeof o.species !== 'string' || !(o.species in SPECIES)) return null;
  const level = Math.round(Number(o.level));
  if (!Number.isFinite(level)) return null;
  const name = typeof o.name === 'string' ? o.name.replace(/[<>]/g, '').trim().slice(0, 14) : '';
  return { name: name || 'Bug', species: o.species as SpeciesId, level: Math.max(1, Math.min(MAX_LEVEL, level)) };
}

/** Prize for a round: by place (1 = won) and knockouts. */
export function prize(place: number, players: number, kos: number): { sugar: number; xp: number } {
  const won = place === 1;
  const top = place <= Math.ceil(players / 2);
  return {
    sugar: (won ? 30 : top ? 14 : 6) + kos * 5,
    xp: (won ? 45 : top ? 28 : 16) + kos * 6,
  };
}

/** A small seeded random, for tests and bots. */
export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------
export interface Save {
  sugar: number;
  bugs: Bug[];
  champ: string; // id of the bug you battle with
  best: number; // most wins in a row (solo)
}

const KEY = 'bug-battle-save-v1';

export function freshSave(): Save {
  const ant = newBug('ant');
  return { sugar: 20, bugs: [ant], champ: ant.id, best: 0 };
}

export function loadSave(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Save;
      if (Array.isArray(s.bugs) && s.bugs.length && typeof s.sugar === 'number') {
        s.bugs = s.bugs.filter((b) => b && b.species in SPECIES);
        if (!s.bugs.length) return freshSave();
        if (!s.bugs.some((b) => b.id === s.champ)) s.champ = s.bugs[0].id;
        s.best ??= 0;
        return s;
      }
    }
  } catch {
    /* start fresh */
  }
  return freshSave();
}

export function storeSave(s: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: play without saving */
  }
}

export const champOf = (s: Save): Bug => s.bugs.find((b) => b.id === s.champ) ?? s.bugs[0];

// Combat: what each unit and building is armed with and armored in,
// the shots in flight, and the flashes, sparks, explosions, fire and smoke.
//
// The rules follow the classic RTS scheme: every weapon has a warhead, every
// target an armor type, and a table says how much of the damage gets through
// (small arms shred infantry and barely scratch tanks, armor-piercing rounds
// are the other way round, high explosive is good against buildings). Units
// with nothing to do pick the nearest enemy in range and fire on it, and a
// unit that is hit turns on whoever hit it. All the numbers are our own.
import { ART, RGB, hash2, vnoise } from '../gfx';
import { ARC_TANK_Z, COMET_NOSE, CRUISER_LAUNCHERS, CRUISER_RING_Z, TROOPER_MUZZLE, type BuildingKind } from './sprites';
import { StackSprite, toScreen } from './stack';

export type Armor = 'none' | 'wood' | 'light' | 'heavy' | 'concrete';
// FL: fire, from flamethrowers: it roasts soldiers and wooden buildings and
// does little to armor or concrete.
// EN: a Lumen beam's light, which burns through most things fairly evenly.
// AT: the Turret's heavy anti-tank shells: they punch through armor but
// mostly miss or pass through a soldier.
// EL: a Dominion tesla arc: it jumps into anything metal or alive, so it
// hurts vehicles nearly as much as soldiers, but earths out in concrete.
export type Warhead = 'SA' | 'AP' | 'HE' | 'FL' | 'EN' | 'AT' | 'EL';
// bite: an attack dog's jaws (nothing flies); flame: a jet of burning fuel.
// beam: a Lumen lens's bolt of light, there at once.
// torpedo: runs along the water to a ship; drone: a carrier's little
// flying wing, out to the target and down onto it. missile: the Comet
// launcher's one big rocket, up high on a trail of smoke and down on the spot.
// zap: a tesla arc, a jagged bolt of lightning, there at once. bomb: an
// airship's bomb, dropped from its belly and falling straight down.
export type ShotKind = 'bullet' | 'shell' | 'rocket' | 'arc' | 'grenade' | 'flame' | 'bite' | 'beam' | 'torpedo' | 'drone' | 'missile' | 'zap' | 'bomb';

// How much of each warhead's damage gets through each armor.
export const VERSUS: Record<Warhead, Record<Armor, number>> = {
  SA: { none: 1, wood: 0.5, light: 0.6, heavy: 0.25, concrete: 0.25 },
  AP: { none: 0.3, wood: 0.75, light: 0.75, heavy: 1, concrete: 0.5 },
  HE: { none: 0.9, wood: 0.75, light: 0.6, heavy: 0.25, concrete: 1 },
  FL: { none: 1.1, wood: 1, light: 0.55, heavy: 0.3, concrete: 0.45 },
  EN: { none: 0.9, wood: 0.8, light: 0.8, heavy: 0.6, concrete: 0.7 },
  AT: { none: 0.12, wood: 0.6, light: 1, heavy: 1.15, concrete: 0.5 },
  EL: { none: 1, wood: 0.8, light: 1, heavy: 0.85, concrete: 0.55 },
};

// One cell of range, in world units (about a tank's length).
export const CELL = 16;

export interface Weapon {
  name: string;
  dmg: number; // per round, before armor
  rof: number; // seconds between shots
  range: number; // world units
  wh: Warhead;
  shot: ShotKind;
  speed: number; // world units a second (bullets arrive at once)
  barrels: number; // rounds per shot, one from each barrel
  air: boolean; // can hit aircraft
  ground: boolean; // can hit things on the ground or water
  splash?: number; // radius of an area hit (artillery)
  scatter?: number; // how far off the aim point a round may land
  big?: boolean; // heavy rounds: they shove tanks about, not just soldiers
  foot?: boolean; // only hits foot soldiers (a dog's bite, the Commando's pistols)
  c4?: boolean; // walks up to buildings and blows them up with a charge (the Commando)
  sea?: boolean; // only hits ships and naval yards (torpedoes)
  deep?: boolean; // reaches a submarine under the water (depth charges)
  min?: number; // can't fire on anything nearer than this (world units)
  vs?: Partial<Record<Armor, number>>; // its own share through these armors, in place of its warhead's
}

// How much of w's damage gets through armor a.
export const versus = (w: Weapon, a: Armor): number => w.vs?.[a] ?? VERSUS[w.wh][a];

export type UnitKind = 'mcv' | 'light' | 'heavy' | 'buggy' | 'apc' | 'hauler' | 'arty' | 'boat' | 'heli' | 'inf' | 'rocket' | 'gren' | 'eng' | 'dog' | 'cmdo' | 'flamer' | 'scorch' | 'lumen' | 'comet' | 'skyguard' | 'heron' | 'jet' | 'plane' | 'otter' | 'destroyer' | 'cruiser' | 'carrier' | 'sub'
  // the Dominion's own: Conscript, Shock trooper, Flak trooper, Brute tank,
  // Arc tank, Flak track, Juggernaut and the Airship
  | 'levy' | 'shock' | 'flaker' | 'brute' | 'arctank' | 'flak' | 'jugg' | 'airship';
// The aircraft: they fly over everything and only some weapons reach them.
export const AIR: ReadonlySet<string> = new Set<UnitKind>(['heli', 'heron', 'jet', 'plane', 'airship']);
export const isAir = (k: string): boolean => AIR.has(k);
// The ships: they keep to the water. (The Otter hovercraft goes on land
// and water both, so it isn't one of them.)
export const NAVAL: ReadonlySet<string> = new Set<UnitKind>(['boat', 'destroyer', 'cruiser', 'carrier', 'sub']);
export const isNaval = (k: string): boolean => NAVAL.has(k);

// The carrier has no guns of its own: it carries up to CARRIER_JETS Swift
// jets, parked with their wings folded on the starboard side of its deck at
// these spots ([along, across] from its middle, in world units, and which
// way each faces from the bow), at height DECK_Z: angled in towards the
// runway along the deck edge, with two inboard of the island. They taxi
// down to the stern end of the runway on the port side (CARRIER_RUNWAY:
// across, the stern end and the bow end), roll off the bow to fight, come
// back in over the stern to land on it, and taxi back to their spots to
// rearm and be mended. CARRIER_LANE is the line across that they taxi up
// and down, clear of the noses of those parked. (They match the deck in
// sprites.ts.)
export const CARRIER_JETS = 12;
export const DECK_Z = 14;
export const CARRIER_RUNWAY: readonly [number, number, number] = [-12.5, -86, 98];
export const CARRIER_LANE = -4.5;
const ANGLED = -Math.PI / 3;
export const CARRIER_SLOTS: readonly [number, number, number][] = [
  // forward of the island first, then beside it, then aft
  [62, 9.5, ANGLED], [51, 9.5, ANGLED], [40, 9.5, ANGLED],
  [22, 5.5, 0], [0, 5.5, 0],
  [-17, 9.5, ANGLED], [-28, 9.5, ANGLED], [-39, 9.5, ANGLED], [-50, 9.5, ANGLED], [-61, 9.5, ANGLED], [-72, 9.5, ANGLED], [-83, 9.5, ANGLED],
];
// The buildings that fight back on their own.
// (the Dominion's Arc coil and Flame bunker too)
export type DefenseKind = 'tower' | 'pillbox' | 'prism' | 'aa' | 'coil' | 'fbunk';
export const DEFENSE: ReadonlySet<string> = new Set<DefenseKind>(['tower', 'pillbox', 'prism', 'aa', 'coil', 'fbunk']);
// The defenses with nothing to turn: they fire any way at once (the Lumen
// tower's crystal, and the Pillbox out of whichever slit faces the target).
export const FIXED_GUN: ReadonlySet<string> = new Set<DefenseKind>(['pillbox', 'prism', 'coil', 'fbunk']);
export const isDefense = (k: string): k is DefenseKind => DEFENSE.has(k);

// The foot soldiers.
export const FOOT: ReadonlySet<UnitKind> = new Set<UnitKind>(['inf', 'rocket', 'gren', 'eng', 'dog', 'cmdo', 'flamer', 'levy', 'shock', 'flaker']);
export const isFoot = (k: string): boolean => FOOT.has(k as UnitKind);

export const WEAPON: Partial<Record<UnitKind | DefenseKind, Weapon>> = {
  inf: { name: 'Rifle', dmg: 15, rof: 1.1, range: 3.5 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 1, air: false, ground: true },
  gren: { name: 'Grenades', dmg: 45, rof: 2.4, range: 4.25 * CELL, wh: 'HE', shot: 'grenade', speed: 55, barrels: 1, air: false, ground: true, splash: 8, scatter: 3 },
  dog: { name: 'Bite', dmg: 400, rof: 1.3, range: 1.1 * CELL, wh: 'SA', shot: 'bite', speed: 0, barrels: 1, air: false, ground: true, foot: true },
  cmdo: { name: 'Twin pistols', dmg: 90, rof: 0.8, range: 5 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 2, air: false, ground: true, foot: true, c4: true },
  flamer: { name: 'Flamethrower', dmg: 38, rof: 1, range: 2.5 * CELL, wh: 'FL', shot: 'flame', speed: 50, barrels: 1, air: false, ground: true, splash: 6, scatter: 1.5 },
  rocket: { name: 'Rocket launcher', dmg: 35, rof: 2.6, range: 5 * CELL, wh: 'AP', shot: 'rocket', speed: 120, barrels: 1, air: true, ground: true },
  buggy: { name: 'Machine gun', dmg: 15, rof: 0.5, range: 4 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 1, air: false, ground: true },
  apc: { name: 'Pintle machine gun', dmg: 12, rof: 0.6, range: 4 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 1, air: false, ground: true },
  light: { name: '75mm gun', dmg: 25, rof: 1.6, range: 4.75 * CELL, wh: 'AP', shot: 'shell', speed: 260, barrels: 1, air: false, ground: true },
  heavy: { name: 'Twin 105mm', dmg: 30, rof: 2.2, range: 4.75 * CELL, wh: 'AP', shot: 'shell', speed: 260, barrels: 2, air: true, ground: true, big: true },
  arty: { name: '155mm howitzer', dmg: 150, rof: 4.5, range: 6.5 * CELL, wh: 'HE', shot: 'arc', speed: 95, barrels: 1, air: false, ground: true, splash: 14, scatter: 8, big: true },
  // one huge rocket from far off, then a long wait to load the next; it
  // can't fire on anything close, so it needs guarding. Its warhead is big
  // enough to go through heavy armor too: a direct hit takes about three
  // quarters of a Bastion tank's strength.
  comet: { name: 'Comet rocket', dmg: 360, rof: 11, range: 10.5 * CELL, wh: 'HE', shot: 'missile', speed: 72, barrels: 1, air: false, ground: true, splash: 22, scatter: 4, big: true, min: 3 * CELL, vs: { heavy: 1 } },
  heli: { name: 'Rocket pods', dmg: 40, rof: 1.6, range: 4 * CELL, wh: 'AP', shot: 'rocket', speed: 150, barrels: 2, air: true, ground: true },
  boat: { name: 'Deck gun', dmg: 25, rof: 1.4, range: 5 * CELL, wh: 'HE', shot: 'shell', speed: 240, barrels: 1, air: false, ground: true },
  scorch: { name: 'Twin flame projectors', dmg: 42, rof: 1.3, range: 3 * CELL, wh: 'FL', shot: 'flame', speed: 85, barrels: 2, air: false, ground: true, splash: 7, scatter: 2 },
  lumen: { name: 'Lumen lens', dmg: 100, rof: 3.6, range: 7 * CELL, wh: 'EN', shot: 'beam', speed: 4000, barrels: 1, air: false, ground: true, splash: 10 },
  prism: { name: 'Lumen crystal', dmg: 85, rof: 2.8, range: 7.5 * CELL, wh: 'EN', shot: 'beam', speed: 4000, barrels: 1, air: false, ground: true },
  aa: { name: 'Skyguard missiles', dmg: 45, rof: 1, range: 8 * CELL, wh: 'AP', shot: 'rocket', speed: 190, barrels: 2, air: true, ground: false },
  heron: { name: 'Door gun', dmg: 14, rof: 0.5, range: 4 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 1, air: false, ground: true },
  jet: { name: 'Swift missiles', dmg: 70, rof: 0.9, range: 5 * CELL, wh: 'AP', shot: 'rocket', speed: 200, barrels: 2, air: false, ground: true },
  destroyer: { name: 'Naval gun', dmg: 50, rof: 2, range: 6.5 * CELL, wh: 'HE', shot: 'shell', speed: 260, barrels: 1, air: false, ground: true, deep: true, big: true },
  skyguard: { name: 'Skyguard missiles', dmg: 35, rof: 1.1, range: 7 * CELL, wh: 'AP', shot: 'rocket', speed: 190, barrels: 2, air: true, ground: false },
  cruiser: { name: 'Skyguard missiles', dmg: 60, rof: 1.2, range: 10 * CELL, wh: 'AP', shot: 'rocket', speed: 230, barrels: 2, air: true, ground: false },
  sub: { name: 'Long torpedo', dmg: 300, rof: 10, range: 9 * CELL, wh: 'AP', shot: 'torpedo', speed: 60, barrels: 1, air: false, ground: true, sea: true, big: true },
  // the Turret: twin anti-tank cannon, hard on vehicles, weak on soldiers
  tower: { name: 'Twin anti-tank cannon', dmg: 34, rof: 1.4, range: 6 * CELL, wh: 'AT', shot: 'shell', speed: 280, barrels: 2, air: false, ground: true },
  // the Pillbox: a fast machine gun that mows down soldiers and barely
  // scratches armor
  pillbox: { name: 'Heavy machine gun', dmg: 16, rof: 0.45, range: 5 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 1, air: false, ground: true },

  // ----- the Dominion
  // the Conscript: cheaper than a G.I. and a little weaker, and can't dig in
  levy: { name: 'Battle rifle', dmg: 13, rof: 1, range: 3.5 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 1, air: false, ground: true },
  // the Shock trooper's arc gun: short, but it goes through armor
  shock: { name: 'Arc gun', dmg: 45, rof: 1.9, range: 3.25 * CELL, wh: 'EL', shot: 'zap', speed: 4000, barrels: 1, air: false, ground: true },
  // the Flak trooper: bursts of flak for aircraft, and it shreds soldiers too
  flaker: { name: 'Flak cannon', dmg: 22, rof: 1, range: 4.5 * CELL, wh: 'AP', shot: 'shell', speed: 220, barrels: 1, air: true, ground: true, vs: { none: 0.6, heavy: 0.6 } },
  brute: { name: '105mm gun', dmg: 32, rof: 1.9, range: 4.75 * CELL, wh: 'AP', shot: 'shell', speed: 260, barrels: 1, air: false, ground: true },
  arctank: { name: 'Tesla coil', dmg: 85, rof: 2.6, range: 4.5 * CELL, wh: 'EL', shot: 'zap', speed: 4000, barrels: 1, air: false, ground: true, splash: 6 },
  // the Flak track: twin flak guns on a half-track, for aircraft and soldiers
  flak: { name: 'Twin flak guns', dmg: 18, rof: 0.8, range: 5.5 * CELL, wh: 'AP', shot: 'shell', speed: 240, barrels: 2, air: true, ground: true, vs: { none: 0.65, heavy: 0.55 } },
  // the Juggernaut: twin 125mm guns that reach aircraft too
  jugg: { name: 'Twin 125mm', dmg: 40, rof: 2.6, range: 5 * CELL, wh: 'AP', shot: 'shell', speed: 260, barrels: 2, air: true, ground: true, big: true },
  // the Airship's bombs, dropped on whatever it floats over
  airship: { name: 'Bomb bay', dmg: 130, rof: 2.2, range: 0.9 * CELL, wh: 'HE', shot: 'bomb', speed: 60, barrels: 1, air: false, ground: true, splash: 15, scatter: 3, big: true },
  // the Arc coil: a big tesla arc that hits anything on the ground hard
  coil: { name: 'Arc coil', dmg: 120, rof: 2.5, range: 6 * CELL, wh: 'EL', shot: 'zap', speed: 4000, barrels: 1, air: false, ground: true, splash: 5 },
  // the Flame bunker: a jet of fire out of whichever port faces the target
  fbunk: { name: 'Flame ports', dmg: 40, rof: 1.1, range: 3.5 * CELL, wh: 'FL', shot: 'flame', speed: 70, barrels: 1, air: false, ground: true, splash: 7, scatter: 1.5 },
};

// A G.I. dug in behind sandbags: a steadier, longer and harder-hitting
// stream of fire, and it takes half the damage (see DUG_ARMOR).
export const DUG_WEAPON: Weapon = { name: 'Rifle, dug in', dmg: 22, rof: 0.7, range: 4.5 * CELL, wh: 'SA', shot: 'bullet', speed: 0, barrels: 1, air: false, ground: true };
export const DUG_ARMOR = 0.5;
// Seconds to dig in (or to climb out and pick up the bags).
export const DIG_S = 0.18;

export const UNIT_DEF: Record<UnitKind, { strength: number; armor: Armor }> = {
  inf: { strength: 50, armor: 'none' },
  gren: { strength: 55, armor: 'none' },
  eng: { strength: 40, armor: 'none' },
  rocket: { strength: 45, armor: 'none' },
  dog: { strength: 100, armor: 'none' },
  cmdo: { strength: 125, armor: 'none' },
  flamer: { strength: 60, armor: 'none' },
  scorch: { strength: 320, armor: 'heavy' },
  lumen: { strength: 180, armor: 'light' },
  skyguard: { strength: 260, armor: 'light' },
  heron: { strength: 175, armor: 'light' },
  plane: { strength: 400, armor: 'light' },
  jet: { strength: 150, armor: 'light' },
  buggy: { strength: 150, armor: 'light' },
  apc: { strength: 280, armor: 'heavy' },
  light: { strength: 300, armor: 'heavy' },
  heavy: { strength: 450, armor: 'heavy' },
  hauler: { strength: 600, armor: 'heavy' },
  arty: { strength: 75, armor: 'light' },
  comet: { strength: 110, armor: 'light' },
  mcv: { strength: 600, armor: 'light' },
  heli: { strength: 120, armor: 'heavy' },
  boat: { strength: 200, armor: 'heavy' },
  otter: { strength: 300, armor: 'heavy' },
  destroyer: { strength: 600, armor: 'heavy' },
  cruiser: { strength: 700, armor: 'heavy' },
  carrier: { strength: 1800, armor: 'heavy' },
  sub: { strength: 450, armor: 'heavy' },
  levy: { strength: 50, armor: 'none' },
  shock: { strength: 65, armor: 'none' },
  flaker: { strength: 50, armor: 'none' },
  brute: { strength: 380, armor: 'heavy' },
  arctank: { strength: 300, armor: 'heavy' },
  flak: { strength: 240, armor: 'light' },
  jugg: { strength: 700, armor: 'heavy' },
  airship: { strength: 1400, armor: 'heavy' },
};

export const BUILDING_DEF: Record<BuildingKind, { strength: number; armor: Armor }> = {
  yard: { strength: 1000, armor: 'heavy' },
  factory: { strength: 1000, armor: 'heavy' },
  power: { strength: 400, armor: 'wood' },
  barracks: { strength: 500, armor: 'wood' },
  refinery: { strength: 900, armor: 'wood' },
  silo: { strength: 300, armor: 'wood' },
  radar: { strength: 1000, armor: 'wood' },
  helipad: { strength: 800, armor: 'wood' },
  lab: { strength: 600, armor: 'wood' },
  tower: { strength: 400, armor: 'heavy' },
  pillbox: { strength: 450, armor: 'concrete' },
  prism: { strength: 600, armor: 'heavy' },
  aa: { strength: 500, armor: 'heavy' },
  depot: { strength: 800, armor: 'heavy' },
  wall: { strength: 300, armor: 'concrete' },
  uplink: { strength: 1000, armor: 'wood' },
  navy: { strength: 1000, armor: 'heavy' },
  derrick: { strength: 800, armor: 'wood' },
  coil: { strength: 700, armor: 'heavy' },
  fbunk: { strength: 500, armor: 'concrete' },
};

// A building is shown damaged (scorched, holed, on fire) at or below this much health.
export const DAMAGED = 0.5;
// How long the pieces of something destroyed fly about before they're gone.
export const PIECE_S = 1.3;
export const HELI_ALT = 20;
// Jets fly higher than copters.
export const JET_ALT = 30;
// The cargo plane that drops paratroopers flies higher still, and they
// come down from a little under it.
export const PLANE_ALT = 48;
export const DROP_ALT = 42;
// The Dominion's Airship floats along high, slow and steady.
export const AIRSHIP_ALT = 38;

// The size of the explosion when each kind of vehicle is destroyed (map pixels).
export const BOOM: Partial<Record<UnitKind, number>> = { buggy: 6, apc: 9, light: 9.5, heavy: 12, scorch: 10, lumen: 9, skyguard: 9, heron: 9, jet: 7, plane: 11, hauler: 10.5, arty: 7, comet: 8, mcv: 13, heli: 8, boat: 9, otter: 9, destroyer: 13, cruiser: 13, carrier: 26, sub: 10, brute: 10.5, arctank: 10, flak: 8, jugg: 14, airship: 22 };
// Tracked armor: these cook off in a string of explosions when destroyed.
const TANKS = new Set<UnitKind>(['light', 'heavy', 'scorch', 'lumen', 'comet', 'skyguard', 'mcv', 'hauler', 'brute', 'arctank', 'jugg']);

// How long a destroyed vehicle's wreck burns, and a destroyed building's ruin (seconds).
export const BURN_WRECK = 10;
export const BURN_RUIN = 20;

// How hard the screen shakes (in map pixels) when something big is
// destroyed nearby: tanks and the like, and every building, by its size.
export const QUAKE: Partial<Record<UnitKind, number>> = { apc: 1.3, light: 1.5, heavy: 2, scorch: 1.6, lumen: 1.4, comet: 1.4, skyguard: 1.4, mcv: 2, hauler: 1.6, boat: 1.2, destroyer: 2, cruiser: 2, carrier: 3.5, sub: 1.5, brute: 1.7, arctank: 1.6, flak: 1.3, jugg: 2.3, airship: 3 };
export const buildingQuake = (rx: number, ry: number) => Math.min(3.5, 1.8 + (rx + ry) * 0.04);
// How long a shake lasts, in seconds.
export const QUAKE_S = 0.5;

// How far (world units) a round shoves what it hits, away from where it came
// from: soldiers are knocked back by anything, tanks only by heavy rounds.
// k is how much of the round's force reaches it (less further from a burst).
export function knockback(w: Weapon, kind: UnitKind, k = 1): number {
  if (FOOT.has(kind)) return k * (w.shot === 'bullet' ? 1.6 : w.shot === 'arc' || w.shot === 'missile' || w.shot === 'bomb' ? 6 : w.shot === 'rocket' ? 3.5 : w.shot === 'grenade' ? 4.5 : 3);
  if ((kind === 'light' || kind === 'heavy' || kind === 'scorch' || kind === 'lumen' || kind === 'skyguard' || kind === 'brute' || kind === 'arctank' || kind === 'flak') && w.big) return k * (w.shot === 'arc' || w.shot === 'missile' ? 2.8 : 1.6);
  return 0;
}
// A knock in progress slides it this far each second, as a share of what is
// left (so the shove is quick and eases off).
export const KNOCK_EASE = 12;

// Where a weapon's rounds leave from, in world units: one point per barrel.
// a is the way the body faces, tur the turret's (tanks and towers). For a
// tank the turret turns about a point 1.2 behind the hull's middle. z is the
// ground (or flying) height under the unit.
export function muzzles(kind: UnitKind | DefenseKind, x: number, y: number, z: number, a: number, tur: number): [number, number, number][] {
  const at = (px: number, py: number, ang: number, u: number, v: number, h: number): [number, number, number] => [
    px + Math.cos(ang) * u - Math.sin(ang) * v,
    py + Math.sin(ang) * u + Math.cos(ang) * v,
    z + h,
  ];
  const px = x - Math.cos(a) * 1.2;
  const py = y - Math.sin(a) * 1.2;
  switch (kind) {
    case 'inf':
    case 'rocket':
    case 'gren':
    case 'eng':
    case 'flamer':
    case 'levy':
    case 'shock':
    case 'flaker': {
      const [mu, mv, mz] = TROOPER_MUZZLE[kind === 'inf' ? 'gi' : kind === 'flamer' ? 'flame' : kind];
      return [at(x, y, a, mu, mv, mz)];
    }
    case 'cmdo': {
      // a pistol in each hand
      const [mu, mv, mz] = TROOPER_MUZZLE.cmdo;
      return [at(x, y, a, mu, mv, mz), at(x, y, a, mu, -mv, mz)];
    }
    case 'dog':
      return [at(x, y, a, 4.2, 0, 4.4)];
    case 'buggy':
      return [at(x, y, a, 1.4, 0, 6.7)];
    case 'apc':
      return [at(x, y, a, 5.6, -1.4, 9.4)];
    case 'light':
      return [at(px, py, tur, 11.2, 0, 6.3)];
    case 'heavy':
      return [at(px, py, tur, 13.2, 1.15, 7.7), at(px, py, tur, 13.2, -1.15, 7.7)];
    case 'arty':
      return [at(x, y, a, 13.4, 0, 12)];
    case 'comet':
      return [at(x, y, a, COMET_NOSE[0], 0, COMET_NOSE[1])];
    case 'heli':
      return [at(x, y, a, 3.8, 4.1, 2.7), at(x, y, a, 3.8, -4.1, 2.7)];
    case 'boat':
      return [at(x, y, a, 13.8, 0, 4.4)];
    case 'destroyer':
      return [at(x, y, a, 18, 0, 4.6)];
    case 'cruiser': {
      // one tube from each launcher (CRUISER_LAUNCHERS on CRUISER_RING_Z in
      // sprites.ts), as the battery's: 5.4 out and 4.6 up from its turntable
      const [f, b] = CRUISER_LAUNCHERS.map((l): [number, number] => [x + Math.cos(a) * l, y + Math.sin(a) * l]);
      return [at(f[0], f[1], tur, 5.4, 1.5, CRUISER_RING_Z + 4.6), at(b[0], b[1], tur, 5.4, -1.5, CRUISER_RING_Z + 4.6)];
    }
    case 'sub':
      return [at(x, y, a, 15, 0, 0)];
    case 'heron':
      return [at(x, y, a, 5, 3.2, 3.8)];
    case 'jet':
      return [at(x, y, a, 2.4, 3.6, 2.4), at(x, y, a, 2.4, -3.6, 2.4)];
    case 'scorch':
      return [at(px, py, tur, 9.2, 1.3, 6.6), at(px, py, tur, 9.2, -1.3, 6.6)];
    case 'skyguard':
      // the battery's launcher, set 0.6 back and 5.6 up on the turret
      return [at(px, py, tur, 4.8, 1.5, 10.2), at(px, py, tur, 4.8, -1.5, 10.2)];
    case 'lumen':
      return [at(px, py, tur, 0, 0, 19.1)]; // the coil's ball (LUMEN_Z in sprites.ts)
    case 'tower':
      return [at(x, y, tur, 11.2, 1.15, 1.45), at(x, y, tur, 11.2, -1.15, 1.45)];
    case 'pillbox':
      // out of the slit facing the target (tur), from the gun in it
      return [at(x, y, tur, 7.4, 0, 0)];
    case 'prism':
      return [[x, y, z]];
    case 'brute':
      return [at(px, py, tur, 12.6, 0, 6.9)];
    case 'jugg':
      return [at(px, py, tur, 15.4, 1.4, 8.6), at(px, py, tur, 15.4, -1.4, 8.6)];
    case 'arctank':
      return [at(px, py, tur, 0, 0, ARC_TANK_Z)];
    case 'flak':
      return [at(x, y, tur, 3.4, 0.9, 9.4), at(x, y, tur, 3.4, -0.9, 9.4)];
    case 'airship':
      return [at(x, y, a, 2, 0, 1)];
    case 'coil':
      return [[x, y, z]];
    case 'fbunk':
      return [at(x, y, tur, 7, 0, 0)];
    case 'aa':
      return [at(x, y, tur, 5.4, 1.5, 4.6), at(x, y, tur, 5.4, -1.5, 4.6)];
    default:
      return [[x, y, z + 4]];
  }
}

// How long a Lumen beam glows.
const BEAM_S = 0.35;
// ...and how long a tesla arc crackles.
const ZAP_S = 0.32;

// ---------- Shots in flight ----------

export interface Shot {
  kind: ShotKind;
  x0: number;
  y0: number;
  z0: number;
  x1: number; // where it is going (moved along each frame to follow a target)
  y1: number;
  z1: number;
  t: number;
  dur: number;
  peak: number; // how high an artillery shell arcs
  x: number; // where it is now
  y: number;
  z: number;
  track?: () => [number, number, number] | null;
  hit: (s: Shot) => void;
  puffT: number;
  color?: string; // the band round a Comet rocket: its side's color
}

// A Comet rocket's length and radius (world units), as on its launcher's rail.
export const MISSILE_LEN = 16;
const MISSILE_R = 1.55;

// Where a shot is at k (0..1) of its flight.
function shotAt(s: Shot, k: number): [number, number, number] {
  return [s.x0 + (s.x1 - s.x0) * k, s.y0 + (s.y1 - s.y0) * k, s.z0 + (s.z1 - s.z0) * k + s.peak * 4 * k * (1 - k)];
}

// The way a shot is heading at k of its flight, a unit vector in the world.
function shotDir(s: Shot, k: number): [number, number, number] {
  const a = shotAt(s, Math.max(0, k - 0.005));
  const b = shotAt(s, Math.min(1, k + 0.005));
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const n = Math.hypot(d[0], d[1], d[2]) || 1;
  return [d[0] / n, d[1] / n, d[2] / n];
}

// A Comet rocket's tail, behind its nose (the shot's point) along its heading.
function missileTail(s: Shot, back = MISSILE_LEN): [number, number, number] {
  const d = shotDir(s, Math.min(1, s.t / s.dur));
  return [s.x - d[0] * back, s.y - d[1] * back, s.z - d[2] * back];
}

export function makeShot(kind: ShotKind, from: [number, number, number], to: [number, number, number], speed: number, hit: (s: Shot) => void, track?: Shot['track']): Shot {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const dur = kind === 'bullet' || kind === 'bite' || kind === 'zap' ? 0.06 : d / speed;
  return {
    kind,
    x0: from[0],
    y0: from[1],
    z0: from[2],
    x1: to[0],
    y1: to[1],
    z1: to[2],
    t: 0,
    dur: Math.max(0.04, dur),
    peak: kind === 'missile' ? 36 + d * 0.22 : kind === 'drone' ? 14 + d * 0.08 : kind === 'arc' ? 10 + d * 0.32 : kind === 'grenade' ? 5 + d * 0.2 : kind === 'rocket' ? 2 : kind === 'flame' ? 1.2 : 0,
    x: from[0],
    y: from[1],
    z: from[2],
    track,
    hit,
    puffT: 0,
  };
}

// ---------- Effects, in screen pixels ----------

type PKind = 'smoke' | 'soot' | 'spark' | 'ember' | 'dust' | 'debris' | 'mote' | 'flare' | 'frag';
interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  kind: PKind;
  size: number;
  g: number; // gravity
  v: number; // which puff texture
  floor?: number; // where it lands and lies (a fragment)
  trail?: number; // seconds to its next puff of smoke (a flare)
}
interface Plume {
  x: number;
  y: number;
  t: number;
  dur: number;
  rate: number;
  size: number;
  w: number;
  rise?: number; // a blast's column of smoke: how high its head climbs...
  riseT?: number; // ...in how long
}
interface Boom {
  x: number;
  y: number;
  r: number; // size in map pixels
  t: number; // < 0 while waiting to go off
  seed: number;
}
// A chunk of a sprite thrown off when it is destroyed: the patch of the
// picture at (px, py), pw by ph art pixels, flying about and landing on its
// own bit of ground (floor).
interface Piece {
  img: HTMLCanvasElement;
  px: number;
  py: number;
  pw: number;
  ph: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  floor: number;
  life: number;
  max: number;
}
const alphaOf = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
// A sprite's picture burnt black: its shape in near-black, for the pieces
// thrown off when it is destroyed.
const charOf = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function charred(img: HTMLCanvasElement): HTMLCanvasElement {
  let cv = charOf.get(img);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    // solid: every pixel that is solid in the picture is pure black, the rest
    // (soft shadow and edges) is left out
    const src = img.getContext('2d')!.getImageData(0, 0, img.width, img.height);
    const d = src.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = d[i + 1] = d[i + 2] = 0;
      d[i + 3] = d[i + 3] > 200 ? 255 : 0;
    }
    cv.getContext('2d')!.putImageData(src, 0, 0);
    charOf.set(img, cv);
  }
  return cv;
}

// A sprite's picture without its soft shadow (only its solid pixels), for a
// soldier falling over: the shadow would turn with it.
const bareOf = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function bare(img: HTMLCanvasElement): HTMLCanvasElement {
  let cv = bareOf.get(img);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const src = img.getContext('2d')!.getImageData(0, 0, img.width, img.height);
    const d = src.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 200 ? 255 : 0;
    cv.getContext('2d')!.putImageData(src, 0, 0);
    bareOf.set(img, cv);
  }
  return cv;
}

// How far round its middle a round may land on each kind of unit (world
// units): rounds hit all over it, not just dead center.
export const HIT_SPREAD: Record<UnitKind, number> = { mcv: 8, light: 5, heavy: 6, buggy: 3.5, apc: 5.5, hauler: 6, arty: 5, comet: 5.5, boat: 6, heli: 4.5, inf: 1, rocket: 1, gren: 1, eng: 1, dog: 1.5, cmdo: 1, flamer: 1, scorch: 5, lumen: 5, skyguard: 5, heron: 6, jet: 5, plane: 9, otter: 6, destroyer: 10, cruiser: 10, carrier: 34, sub: 8, levy: 1, shock: 1, flaker: 1, brute: 5.5, arctank: 5, flak: 4.5, jugg: 7, airship: 14 };

interface Flash {
  x: number;
  y: number;
  t: number;
  r: number;
}

// ---------- Fire, in art pixels ----------
// Fireballs and flames are worked out one art pixel at a time into a scratch
// canvas and drawn in one go: the game's pixel grid, but with many shades of
// fire, dithered into each other (an ordered 4x4 pattern) so there are no
// hard bands, and ragged, dithered edges rather than blocky ones.

// Fire from coolest (a dull red going to smoke) to hottest (white).
const HEAT: RGB[] = [
  [74, 26, 18],
  [124, 36, 20],
  [176, 54, 24],
  [220, 88, 30],
  [246, 128, 40],
  [255, 170, 60],
  [255, 208, 104],
  [255, 236, 168],
  [255, 251, 232],
];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];
// The fire color for heat h (0..1) at art pixel (x, y), dithered between shades.
function heatAt(h: number, x: number, y: number): RGB {
  const f = Math.max(0, Math.min(1, h)) * (HEAT.length - 1);
  const i = Math.floor(f);
  return HEAT[Math.min(HEAT.length - 1, f - i > bayer(x, y) ? i + 1 : i)];
}

let scratch: HTMLCanvasElement | null = null;
const imgCache = new Map<number, ImageData>();
// Paint a box w by h map pixels with its top left at (x, y), one art pixel at
// a time: px(i, j, mx, my) gives each art pixel's color and opacity (0..255)
// from its place in the box (i, j) and on the map (mx, my), or null to leave it.
function paintPixels(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, px: (i: number, j: number, mx: number, my: number) => [number, number, number, number] | null): void {
  const X = Math.round(x * ART);
  const Y = Math.round(y * ART);
  const W = Math.max(1, Math.ceil(w * ART));
  const H = Math.max(1, Math.ceil(h * ART));
  if (W * H > 600 * 600) return;
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width < W || scratch.height < H) {
    scratch.width = Math.max(scratch.width, W);
    scratch.height = Math.max(scratch.height, H);
  }
  const key = W * 4096 + H;
  let img = imgCache.get(key);
  if (!img) {
    if (imgCache.size > 64) imgCache.clear();
    img = new ImageData(W, H);
    imgCache.set(key, img);
  }
  const d = img.data;
  d.fill(0);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const col = px(X + i, Y + j, (X + i + 0.5) / ART, (Y + j + 0.5) / ART);
      if (!col) continue;
      const o = (j * W + i) * 4;
      d[o] = col[0];
      d[o + 1] = col[1];
      d[o + 2] = col[2];
      d[o + 3] = col[3];
    }
  const g = scratch.getContext('2d')!;
  g.putImageData(img, 0, 0);
  const smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;
  c.drawImage(scratch, 0, 0, W, H, X / ART, Y / ART, W / ART, H / ART);
  c.imageSmoothingEnabled = smooth;
}

// A soft warm light thrown round a fire or blast (r map pixels), added over
// what is under it.
function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  if (a <= 0.01 || r <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,170,70,${a})`);
  g.addColorStop(0.45, `rgba(240,100,30,${a * 0.45})`);
  g.addColorStop(1, 'rgba(200,60,20,0)');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

// A fireball r map pixels across at time k (0 at the bang, 1 when it has gone
// to smoke). It is a cluster of billowing lobes, each with its own swirl: it
// flares white-hot, swells quickly into rolling yellow and orange, then the
// fire sinks into its heart while the outside turns to dark smoke and the
// whole thing lifts away.
export function drawBoom(c: CanvasRenderingContext2D, x: number, y: number, r: number, k: number, seed: number): void {
  if (k < 0 || k >= 1) return;
  const grow = 1 - (1 - Math.min(1, k * 3.2)) ** 3;
  const R = r * (0.32 + 0.68 * grow) * (1 + k * 0.25);
  const lift = k * k * r * 0.8;
  // the lobes: offsets from the middle, sizes, and how fast each rises
  const N = r > 12 ? 7 : r > 5 ? 5 : 3;
  const lobes: [number, number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = hash2(i, 1, seed) * Math.PI * 2;
    const dd = i ? 0.3 + hash2(i, 2, seed) * 0.4 : 0;
    const rise = (0.3 + hash2(i, 3, seed) * 0.9) * k * r * 0.45;
    lobes.push([Math.cos(a) * dd * R, Math.sin(a) * dd * R * 0.75 - rise - (i ? R * 0.1 : 0), R * (i ? 0.48 + hash2(i, 4, seed) * 0.22 : 0.7)]);
  }
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const [lx, ly, lr] of lobes) {
    x0 = Math.min(x0, lx - lr * 1.3);
    x1 = Math.max(x1, lx + lr * 1.3);
    y0 = Math.min(y0, ly - lr * 1.3);
    y1 = Math.max(y1, ly + lr * 1.3);
  }
  const cy = y - lift;
  const sc = Math.max(1.2, R * 0.3); // swirl size
  const roll = k * 3; // the swirls roll upwards as it goes
  const fadeSmoke = (1 - k) ** 0.7;
  // the light it throws, strongest at the bang
  glow(c, x, y - r * 0.2, r * 2.2, 0.5 * Math.max(0, 1 - k * 2.2));
  paintPixels(c, x + x0, cy + y0, x1 - x0, y1 - y0, (ix, iy, mx, my) => {
    const px = mx - x;
    const py = my - cy;
    let dens = -1;
    for (const [lx, ly, lr] of lobes) {
      const d = 1 - Math.hypot(px - lx, (py - ly) * 1.08) / lr;
      if (d > dens) dens = d;
    }
    if (dens < -0.45) return null;
    const n1 = vnoise(px / sc + 50, py / sc + roll + 50, seed);
    const n2 = vnoise(px / (sc * 0.45) + 90, py / (sc * 0.45) + roll * 2 + 90, seed + 1);
    const d = dens + (n1 - 0.5) * 0.7 + (n2 - 0.5) * 0.3;
    if (d <= 0) return null;
    // a ragged, dithered edge
    if (d < 0.14 && bayer(ix, iy) > d / 0.14) return null;
    // (heat follows the body of the lobes more than the swirls, so the heart
    // stays solid fire and smoke gathers round the outside)
    const body = dens + (n1 - 0.5) * 0.25;
    const heat = body * 1.6 + 0.45 - k * 1.75 - (py < 0 ? (-py / R) * 0.3 * k : 0) + (k < 0.06 ? 0.8 : 0) + (n2 - 0.5) * 0.2;
    // (as it burns out, the dull red edge of the fire turns to smoke)
    if (heat > 0.06 + k * 0.4) {
      const col = heatAt(heat - k * 0.3, ix, iy);
      return [col[0], col[1], col[2], 255];
    }
    // smoke: dark and sooty, lit warm where the fire is just under it
    const a = Math.min(1, d * 2.6) * fadeSmoke * 235;
    if (a < 14) return null;
    const warm = Math.max(0, Math.min(1, (heat + 0.35) / 0.4));
    const lit = (n2 - 0.5) * 22 + (py < 0 ? 6 : -6);
    return [46 + warm * 70 + lit, 40 + warm * 26 + lit, 36 + warm * 8 + lit, a];
  });
}

// A flickering flame, h map pixels tall, its foot at (x, y): a tongue of fire
// that licks upwards and breaks into wisps at the top, yellow-white at its
// root, orange, then dull red at the tips, with a warm glow round it.
export function drawFlame(c: CanvasRenderingContext2D, x: number, y: number, h: number, t: number, seed: number): void {
  if (h <= 0.3) return;
  const w = Math.max(1.6, h * 0.42);
  glow(c, x, y - h * 0.4, h * 1.3, 0.22);
  const sc = Math.max(0.7, h * 0.22);
  paintPixels(c, x - w * 1.3, y - h * 1.25, w * 2.6, h * 1.25 + 0.5, (ix, iy, mx, my) => {
    const dx = mx - x;
    const up = y - my;
    const q = Math.max(0, up / h);
    if (q > 1.25) return null;
    // wide at the root, narrowing to a point; swaying a little
    const sway = (vnoise(t * 2.2, seed, seed + 3) - 0.5) * w * 0.5 * q;
    const hw = w * (q < 0.12 ? 0.75 + q * 2 : (1 - Math.min(1, q)) ** 0.65) + 0.25;
    const n = vnoise((dx - sway) / sc + seed * 7.1, (up - t * h * 2.2) / (sc * 1.4), seed);
    const d = 1 - Math.abs(dx - sway) / hw + (n - 0.5) * 1.1 - Math.max(0, q - 0.8) * 2.5;
    if (d <= 0) return null;
    if (d < 0.18 && bayer(ix, iy) > d / 0.18) return null;
    const heat = d * 0.75 + (1 - q) * 0.6 - 0.12;
    if (heat < 0.05) return [96, 34, 22, 150];
    const col = heatAt(heat, ix, iy);
    return [col[0], col[1], col[2], 255];
  });
}

// A burning ball of fuel thrown out of a blast, rr map pixels across, at
// time k of its life: white-hot, then orange, then dull red as it burns out.
function drawFlare(c: CanvasRenderingContext2D, x: number, y: number, rr: number, k: number, seed: number): void {
  const R = rr * (1 - k * 0.55);
  if (R < 0.3) return;
  const hot = 1 - k;
  if (k < 0.5) glow(c, x, y, R * 3, 0.2 * (1 - k * 2));
  paintPixels(c, x - R - 0.5, y - R - 0.5, R * 2 + 1, R * 2 + 1, (ix, iy, mx, my) => {
    const n = vnoise(mx * 1.3 + seed, my * 1.3 + k * 8, seed);
    const d = 1 - Math.hypot(mx - x, my - y) / R + (n - 0.5) * 0.5;
    if (d <= 0) return null;
    if (d < 0.2 && bayer(ix, iy) > d / 0.2) return null;
    const col = heatAt(d * 0.9 + hot * 0.75 - 0.25, ix, iy);
    return [col[0], col[1], col[2], 255];
  });
}

// ---------- Soft puffs of smoke ----------
// Smoke is drawn as soft, lumpy blobs rather than squares: a few textures of
// a cloudy puff (soft edge, mottled middle), one set per color, drawn
// smoothly at whatever size the puff has grown to. Overlapping puffs blend
// into a cloud.
const PUFF_N = 4;
const PUFF_PX = 32;
const puffTex = new Map<string, HTMLCanvasElement[]>();
function puffs(col: RGB): HTMLCanvasElement[] {
  const key = col.join(',');
  let out = puffTex.get(key);
  if (!out) {
    out = [];
    for (let v = 0; v < PUFF_N; v++) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = PUFF_PX;
      const g = cv.getContext('2d')!;
      const img = g.createImageData(PUFF_PX, PUFF_PX);
      const d = img.data;
      const h = PUFF_PX / 2;
      for (let y = 0; y < PUFF_PX; y++)
        for (let x = 0; x < PUFF_PX; x++) {
          const dx = (x + 0.5 - h) / h;
          const dy = (y + 0.5 - h) / h;
          // a lumpy edge and a mottled body, lighter towards the top
          const n = vnoise(x / 5 + v * 17, y / 5, 91 + v) * 0.6 + vnoise(x / 2.5, y / 2.5 + v * 9, 37 + v) * 0.4;
          const r = Math.hypot(dx, dy) + (n - 0.5) * 0.45;
          const a = Math.max(0, Math.min(1, (1 - r) * 1.8)) * (0.7 + 0.3 * n);
          const lit = 1 + (0.5 - (dy + 1) / 2) * 0.18 + (n - 0.5) * 0.14;
          const i = (y * PUFF_PX + x) * 4;
          d[i] = Math.min(255, col[0] * lit);
          d[i + 1] = Math.min(255, col[1] * lit);
          d[i + 2] = Math.min(255, col[2] * lit);
          d[i + 3] = a * 255;
        }
      g.putImageData(img, 0, 0);
      out.push(cv);
    }
    puffTex.set(key, out);
  }
  return out;
}

// Colors of smoke: pale, sooty (which grays as it rises and thins) and dust.
const SMOKE: RGB = [218, 216, 208];
const SOOT: RGB = [44, 40, 37];
const SOOT_OLD: RGB = [112, 108, 102];
const DUST: RGB = [168, 148, 108];

// A puff of smoke `d` map pixels across at (x, y), at strength a. kind picks
// the color; age (0..1) grays soot as it rises; v picks one of the puff
// textures (any whole number).
export function drawPuff(c: CanvasRenderingContext2D, kind: 'smoke' | 'soot' | 'dust', x: number, y: number, d: number, a: number, age: number, v: number): void {
  if (a <= 0.01 || d <= 0) return;
  const i = ((v % PUFF_N) + PUFF_N) % PUFF_N;
  const smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = true;
  const was = c.globalAlpha;
  if (kind === 'soot') {
    // dark smoke graying with age: the dark puff fading into the gray one
    c.globalAlpha = was * a * (1 - age * 0.7);
    c.drawImage(puffs(SOOT)[i], x - d / 2, y - d / 2, d, d);
    c.globalAlpha = was * a * age * 0.6;
    c.drawImage(puffs(SOOT_OLD)[i], x - d / 2, y - d / 2, d, d);
  } else {
    c.globalAlpha = was * a;
    c.drawImage(puffs(kind === 'smoke' ? SMOKE : DUST)[i], x - d / 2, y - d / 2, d, d);
  }
  c.globalAlpha = was;
  c.imageSmoothingEnabled = smooth;
}

// The run of small blasts going off across a building as it is destroyed,
// before its big bang (BIG_BANG seconds later). at(u, v, z) gives the screen
// point of a spot on it, rx by ry its half size in world units.
export const BIG_BANG = 0.45;

// A soldier killed falls over in BODY_FALL seconds, lies there until
// BODY_LIE, then fades out over BODY_FADE.
const BODY_FALL = 0.35;
const BODY_LIE = 3;
const BODY_FADE = 1.2;
export function razeLead(fx: Fx, at: (u: number, v: number, z: number) => [number, number], rx: number, ry: number, power = false): void {
  const n = (power ? 12 : 7) + Math.round((rx + ry) / 5);
  for (let i = 0; i < n; i++) {
    const [sx, sy] = at((Math.random() * 2 - 1) * rx * 0.8, (Math.random() * 2 - 1) * ry * 0.8, 2 + Math.random() * 12);
    fx.boom(sx, sy, 9 + Math.random() * 8, (i / n) * BIG_BANG * 0.8);
  }
}

// How strong a puff is through its life k (0..1): it swells in quickly, then
// thins away.
export const puffAlpha = (k: number) => Math.min(1, k * 7) * (1 - k) ** 1.3;

// Everything that flies about in a fight: shots, explosions, muzzle flashes,
// sparks, embers, debris and smoke. Screen coordinates, except the shots,
// which are in world coordinates and drawn through toScreen.
export class Fx {
  shots: Shot[] = [];
  private ps: P[] = [];
  private booms: Boom[] = [];
  private flashes: Flash[] = [];
  private tracers: { x0: number; y0: number; x1: number; y1: number; t: number }[] = [];
  // Lumen beams: a bright bolt between two screen points, fading out
  private beams: { x0: number; y0: number; x1: number; y1: number; t: number; w: number }[] = [];
  // tesla arcs: a jagged violet bolt between two screen points, jumping about
  private zaps: { x0: number; y0: number; x1: number; y1: number; t: number; w: number; seed: number }[] = [];
  // Lumen towers charging up: a ball of light at the coil, k from 0 to 1 as
  // it fills (given again every frame it lasts; `fresh` until the next step)
  private glows: { x: number; y: number; k: number; fresh: boolean }[] = [];
  private clock = 0; // seconds, for the glows' pulse
  private pieces: Piece[] = [];
  // soldiers killed: each falls over flat where it stood, lies there a
  // while, then fades away (its picture, the screen point it is drawn at,
  // which way it falls, and seconds since it was hit)
  private bodies: { spr: StackSprite; x: number; y: number; side: number; t: number }[] = [];
  // columns of smoke rising from wrecks: `rate` puffs a second, thinning out
  // over `dur` seconds
  private plumes: Plume[] = [];
  // flames burning on something this frame (given again every frame they last)
  private flames: { x: number; y: number; h: number; seed: number }[] = [];

  clear(): void {
    this.bodies = [];
    this.flames = [];
    this.pieces = [];
    this.plumes = [];
    this.shots = [];
    this.ps = [];
    this.booms = [];
    this.flashes = [];
    this.tracers = [];
    this.beams = [];
    this.zaps = [];
    this.glows = [];
  }

  // A Lumen tower charging up, at screen point x, y, k of the way full (call
  // it every frame of the charge): light gathers into a growing, quickening
  // ball, and motes of it stream in from round about.
  charge(x: number, y: number, k: number, dt: number): void {
    this.glows.push({ x, y, k, fresh: true });
    if (Math.random() < dt * (8 + k * 30)) {
      const a = Math.random() * Math.PI * 2;
      const r = 5 + Math.random() * 5;
      const max = 0.25 + Math.random() * 0.15;
      this.p(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, 'mote', { vx: (-Math.cos(a) * r) / max, vy: (-Math.sin(a) * r * 0.8) / max, max });
    }
  }

  // A bolt of light from one screen point to another (w: how thick; a
  // tower boosted by others fires a fatter one), a flare where it lands.
  beam(x0: number, y0: number, x1: number, y1: number, w = 1): void {
    this.beams.push({ x0, y0, x1, y1, t: 0, w });
    this.flashes.push({ x: x1, y: y1, t: 0, r: 1.5 + w });
    this.flashes.push({ x: x0, y: y0, t: 0, r: 1 + w * 0.5 });
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 10 + Math.random() * 20;
      this.p(x1, y1, 'spark', { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, max: 0.3 + Math.random() * 0.2, g: 40 });
    }
  }

  // A tesla arc from one screen point to another (w: how thick): a jagged
  // bolt that jumps about while it lasts, a flash at each end and sparks
  // where it earths.
  zap(x0: number, y0: number, x1: number, y1: number, w = 1): void {
    this.zaps.push({ x0, y0, x1, y1, t: 0, w, seed: Math.random() * 1000 });
    this.flashes.push({ x: x1, y: y1, t: 0, r: 1.5 + w });
    this.flashes.push({ x: x0, y: y0, t: 0, r: 1 + w * 0.6 });
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 12 + Math.random() * 22;
      this.p(x1, y1, 'mote', { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 8, max: 0.2 + Math.random() * 0.2 });
    }
  }

  // A small arc crawling over a tesla coil (screen points): a thin bolt,
  // with no flash or sparks.
  crackle(x0: number, y0: number, x1: number, y1: number): void {
    this.zaps.push({ x0, y0, x1, y1, t: 0, w: 0.6, seed: Math.random() * 1000 });
  }

  private p(x: number, y: number, kind: PKind, o: Partial<P>): void {
    this.ps.push({ x, y, vx: 0, vy: 0, life: 0, max: 1, kind, size: 1, g: 0, v: (Math.random() * 64) | 0, ...o });
  }

  fire(s: Shot): void {
    this.shots.push(s);
  }

  // The flash at a gun's muzzle (screen point), for a moment.
  muzzle(x: number, y: number, big = false): void {
    this.flashes.push({ x, y, t: 0, r: big ? 2.5 : 1.5 });
    if (big) for (let i = 0; i < 3; i++) this.p(x, y, 'smoke', { vx: (Math.random() - 0.5) * 8, vy: -3 - Math.random() * 4, max: 0.9 + Math.random() * 0.5, size: 1.5 });
  }

  // Rounds hitting something hard: a spray of sparks.
  sparks(x: number, y: number, n = 5): void {
    this.flashes.push({ x, y, t: 0, r: 1 });
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const v = 14 + Math.random() * 26;
      this.p(x, y, 'spark', { vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: 0.25 + Math.random() * 0.25, g: 90 });
    }
  }

  // Rounds hitting soft ground or a soldier: a little kick of dust.
  dust(x: number, y: number, n = 3): void {
    for (let i = 0; i < n; i++) this.p(x + (Math.random() - 0.5) * 2, y, 'dust', { vx: (Math.random() - 0.5) * 10, vy: -6 - Math.random() * 8, max: 0.5 + Math.random() * 0.4, g: 20 });
  }

  // An explosion r map pixels across, after `delay` seconds: the fireball,
  // then debris and embers thrown out, and smoke rolling up after it.
  boom(x: number, y: number, r: number, delay = 0): void {
    this.booms.push({ x, y, r, t: -delay, seed: Math.floor(Math.random() * 1e6) });
  }

  // Blow a sprite drawn with its ground origin at screen point (sx, sy) to
  // pieces: it is cut into chunks of `chunk` art pixels which fly out from
  // (ox, oy), fall back to the ground round gy and fade (PIECE_S seconds).
  // Chunks that are mostly shadow are left out; at most `cap` are thrown.
  shatter(spr: StackSprite, sx: number, sy: number, ox: number, oy: number, gy: number, chunk: number, force: number, cap = 160): void {
    const img = spr.img;
    let a = alphaOf.get(img);
    if (!a) {
      a = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data;
      alphaOf.set(img, a);
    }
    const W = img.width;
    const H = img.height;
    const out: Piece[] = [];
    for (let py = 0; py < H; py += chunk)
      for (let px = 0; px < W; px += chunk) {
        let solid = 0;
        let n = 0;
        for (let y = py; y < Math.min(H, py + chunk); y++)
          for (let x = px; x < Math.min(W, px + chunk); x++) {
            n++;
            if (a[(y * W + x) * 4 + 3] > 200) solid++;
          }
        if (solid * 2 < n) continue;
        const x = sx - spr.cx + px / ART;
        const y = sy - spr.cy + py / ART;
        const dx = x + chunk / ART / 2 - ox;
        const dy = y + chunk / ART / 2 - oy;
        const d = Math.hypot(dx, dy) || 1;
        const v = force * (0.5 + Math.random() * 0.8);
        out.push({
          img: charred(img),
          px,
          py,
          pw: Math.min(chunk, W - px),
          ph: Math.min(chunk, H - py),
          x,
          y,
          vx: (dx / d) * v + (Math.random() - 0.5) * force * 0.4,
          vy: (dy / d) * v * 0.6 - force * (0.5 + Math.random() * 0.7),
          floor: gy + (Math.random() - 0.3) * (6 + force * 0.12),
          life: 0,
          max: PIECE_S * (0.6 + Math.random() * 0.5),
        });
      }
    // too many: keep an even spread of them
    while (out.length > cap) out.splice(Math.floor(Math.random() * out.length), 1);
    this.pieces.push(...out);
  }

  // A column of dark smoke rising from (x, y) for dur seconds, w pixels wide.
  plume(x: number, y: number, dur: number, rate: number, size: number, w = 3): void {
    this.plumes.push({ x, y, t: 0, dur, rate, size, w });
  }

  // A thick cloud of smoke rolling up over an area w by h pixels round (x, y),
  // each puff lasting about `life` seconds.
  billow(x: number, y: number, w: number, h: number, n: number, size: number, life = 2.4): void {
    for (let i = 0; i < n; i++)
      this.p(x + (Math.random() - 0.5) * w, y + (Math.random() - 0.5) * h, i % 4 ? 'soot' : 'smoke', {
        vx: (Math.random() - 0.5) * 8,
        vy: -4 - Math.random() * 7,
        max: life + Math.random() * life * 0.75,
        size: size * (0.7 + Math.random() * 0.6),
      });
  }

  // A flame h pixels tall burning at screen point (x, y) this frame (call it
  // every frame it burns): drawn over everything else.
  flame(x: number, y: number, h: number, seed: number): void {
    this.flames.push({ x, y, h, seed });
  }

  // Smoke off a damaged vehicle, each frame, from screen point (x, y) at its
  // top: wisps from two thirds health, thickening to a dark column near the
  // end, with the odd ember floating up out of it (as off a damaged building:
  // smoke and embers, no fire).
  damageSmoke(hp: number, x: number, y: number, dt: number): void {
    if (hp >= 0.66) return;
    const k = Math.min(1, (0.66 - hp) / 0.5); // 0 just hurt .. 1 nearly gone
    if (Math.random() < dt * (5 + 22 * k)) this.smoke(x, y, k > 0.25 || Math.random() < 0.5, 1.4 + k * 2.4);
    if (Math.random() < dt * (hp < 0.33 ? 0.9 : 0.3)) this.riser(x, y);
  }

  // A building hurt, each frame: thin smoke from one of its fire spots (screen
  // points) from three quarters health; below half, thick black smoke pours
  // from all of them, embers fly up, and (see damageFlame) fires burn there.
  buildingDamage(hp: number, spots: [number, number][], dt: number): void {
    if (hp >= 0.75 || !spots.length) return;
    if (hp > DAMAGED) {
      if (Math.random() < dt * 4) this.smoke(spots[0][0], spots[0][1] - 1, Math.random() < 0.5, 2);
      if (Math.random() < dt * 0.3) this.riser(spots[0][0], spots[0][1]);
      return;
    }
    const bad = hp < 0.25;
    for (const [x, y] of spots) {
      if (Math.random() < dt * (bad ? 16 : 10)) this.smoke(x, y - 1, true, bad ? 4 : 3);
      if (Math.random() < dt * (bad ? 1.2 : 0.6)) this.riser(x, y);
    }
  }

  // A glowing ember floating up out of something burning at (x, y), drifting
  // on the heat, yellow going orange and red as it cools.
  private riser(x: number, y: number): void {
    this.p(x + (Math.random() - 0.5) * 4, y - Math.random() * 2, 'ember', {
      vx: (Math.random() - 0.5) * 8 + 2,
      vy: -10 - Math.random() * 14,
      max: 0.9 + Math.random() * 1.1,
      g: 3,
      size: Math.random() < 0.2 ? 2 : 1,
    });
  }

  // A big explosion at screen point (x, y), r map pixels across, over ground
  // at gy: a central fireball (and a second lobe of it rising), smaller
  // fireballs arcing out from the middle trailing smoke, a spray of small
  // black fragments, and a tall column of smoke rolling up out of it.
  blast(x: number, y: number, r: number, gy: number, big = 1): void {
    this.boom(x, y, r);
    this.boom(x + (Math.random() - 0.5) * r * 0.5, y - r * 0.35, r * 0.7, 0.12);
    this.boom(x + (Math.random() - 0.5) * r * 0.8, y + r * 0.1, r * 0.5, 0.05);
    const s = Math.sqrt(r / 10);
    // fireballs thrown up and out, falling in arcs
    const nf = Math.round((4 + r * 0.3) * Math.min(1.6, big));
    for (let i = 0; i < nf; i++) {
      const a = -Math.PI / 2 + ((i + Math.random()) / nf - 0.5) * 2.7;
      const v = (34 + Math.random() * 36) * s;
      this.p(x + Math.cos(a) * r * 0.15, y - r * 0.15, 'flare', {
        vx: Math.cos(a) * v * 1.2,
        vy: Math.sin(a) * v - 10 * s,
        g: 75,
        max: 0.9 + Math.random() * 0.8,
        size: (1.2 + Math.random() * 1.1) * Math.min(2, s),
        floor: gy + (Math.random() - 0.3) * r * 0.5,
      });
    }
    // small black fragments
    const nb = Math.round((10 + r * 1.1) * Math.min(2, big));
    for (let i = 0; i < nb; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 3;
      const v = (25 + Math.random() * 65) * s;
      this.p(x + (Math.random() - 0.5) * r * 0.4, y - Math.random() * r * 0.3, 'frag', {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 15 * s,
        g: 130,
        max: 1 + Math.random() * 1.2,
        size: Math.random() < 0.25 ? 1 : 0.5,
        floor: gy + (Math.random() - 0.3) * r * 0.6,
      });
    }
    // sparks
    for (let i = 0; i < 8 + r * 0.5; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const v = (40 + Math.random() * 50) * s;
      this.p(x, y - r * 0.2, i % 2 ? 'ember' : 'spark', { vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: 0.5 + Math.random() * 0.7, g: 80 });
    }
    // the smoke: a column climbing out of it, a cloud rolling round its foot,
    // and dust kicked out along the ground
    this.plumes.push({ x, y: y - r * 0.2, t: 0, dur: 1.4, riseT: 1.1, rise: r * 2.2, rate: 30 + r * 2.2 * big, size: 2.4 + r * 0.22, w: r * 0.55 });
    this.billow(x, y - r * 0.1, r * 1.5, r * 0.6, Math.round(r * 1.6), 2.2 + r * 0.2, 3.2);
    for (let i = 0; i < 6 + r * 0.4; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.p(x + side * Math.random() * r * 0.4, gy - 1, 'dust', { vx: side * (14 + Math.random() * 22) * s, vy: -2 - Math.random() * 3, max: 1.2 + Math.random(), size: 1.6 + r * 0.08 });
    }
  }

  // A unit is destroyed: it blows up, breaks into a few big chunks and leaves
  // a column of smoke (tanks cook off in a string of explosions). parts are
  // the sprites it is drawn with and the screen points they are drawn at
  // (only soldiers are cut to pieces), (ox, oy) is its middle and gy the
  // ground under it.
  wreck(kind: UnitKind, parts: [StackSprite, number, number][], ox: number, oy: number, gy: number): void {
    const foot = FOOT.has(kind);
    const tank = TANKS.has(kind);
    const r = BOOM[kind] ?? 3;
    if (foot) {
      // a soldier doesn't blow up: it falls over flat, and a little dust
      // kicks up where it lands
      const side = Math.random() < 0.5 ? -1 : 1;
      for (const [spr, px, py] of parts) this.bodies.push({ spr, x: px, y: py, side, t: 0 });
      return;
    }
    this.blast(ox, oy, r * 1.5, gy, tank ? 1.2 : 1);
    if (tank) {
      // it cooks off: more bangs round it, each throwing out a fireball or two
      for (const [d, k] of [
        [0.35, 0.6],
        [0.6, 0.75],
        [0.95, 0.55],
      ])
        this.boom(ox + (Math.random() - 0.5) * r * 1.2, oy - Math.random() * r * 0.5, r * k, d);
    }
    this.plume(ox, gy - 2, BURN_WRECK, tank ? 18 : 12, 2.2 + r * 0.18, r * 0.6);
  }

  // A building's big bang: smoke rolls up over the whole of it. (sx, sy) is
  // where its sprite is drawn, (ox, oy) the middle of the blast, w by h its
  // size on screen; `big` scales the blast (a power plant's is far bigger
  // than anything else's). spr is no longer cut up (it goes up in fire and
  // smoke, throwing out small fragments), but kept for callers.
  collapse(_spr: StackSprite, sx: number, sy: number, ox: number, oy: number, w: number, h: number, big = 1): void {
    // one massive fireball swallowing the whole of it at once
    const r = Math.min(70, w * 1.1 * Math.sqrt(big));
    this.blast(ox, oy, r, sy, big * 2);
    // more fireballs over every corner of it, going off with the big one,
    // so nothing of the building shows through
    const n = 6 + Math.round(big * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      this.boom(ox + Math.cos(a) * w * 0.45, oy + Math.sin(a) * h * 0.4 + h * 0.15, r * (0.5 + Math.random() * 0.2), Math.random() * 0.08);
    }
    // a shower of embers flung out in arcs, many landing and glowing on the
    // ground round it before they go out
    const s = Math.sqrt(r / 10);
    for (let i = 0; i < 70 * big; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.9;
      const v = (20 + Math.random() * 42) * s;
      this.p(ox + (Math.random() - 0.5) * w * 0.4, oy - Math.random() * h * 0.3, 'ember', {
        vx: Math.cos(a) * v * 1.25,
        vy: Math.sin(a) * v - 8 * s,
        g: 85,
        max: 2.8 + Math.random() * 2.4,
        size: Math.random() < 0.3 ? 2 : 1,
        floor: sy + (Math.random() - 0.35) * h * 1.6,
      });
    }
    // a cloud of smoke rolling out over all of it, low down
    this.billow(ox, (oy + sy) / 2, w * 1.3, h * 1.1, Math.round((30 + w) * big), 4.5 + big, 3.4);
    // smoke keeps pouring off the burning ruin while it burns (BURN_RUIN seconds)
    this.plume(ox, sy - 2, BURN_RUIN, 26 * big, 4.2 + big * 0.6, w * 0.5);
  }

  // Fire splashing over what a flamethrower hits: a lick of flame, embers and soot.
  scorch(x: number, y: number, r = 3): void {
    this.boom(x, y, r);
    for (let i = 0; i < 6; i++) this.p(x + (Math.random() - 0.5) * r * 2, y, i % 3 ? 'ember' : 'soot', { vx: (Math.random() - 0.5) * 10, vy: -8 - Math.random() * 10, max: 0.6 + Math.random() * 0.5, g: i % 3 ? -6 : 0, size: 1.2 });
  }

  smoke(x: number, y: number, dark = true, size = 1.5): void {
    this.p(x + (Math.random() - 0.5) * 3, y, dark ? 'soot' : 'smoke', { vx: 2 + Math.random() * 3, vy: -6 - Math.random() * 4, max: 2.2 + Math.random() * 1.2, size });
  }

  ember(x: number, y: number): void {
    this.p(x + (Math.random() - 0.5) * 3, y, 'ember', { vx: (Math.random() - 0.5) * 6, vy: -8 - Math.random() * 8, max: 0.6 + Math.random() * 0.6, g: -4 });
  }

  // Shots move on; each one that arrives calls its hit().
  step(dt: number): void {
    this.clock += dt;
    for (const s of this.shots) {
      if (s.track) {
        const p = s.track();
        if (p) [s.x1, s.y1, s.z1] = p;
      }
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      s.x = s.x0 + (s.x1 - s.x0) * k;
      s.y = s.y0 + (s.y1 - s.y0) * k;
      s.z = s.z0 + (s.z1 - s.z0) * k + s.peak * 4 * k * (1 - k);
      if (s.kind === 'rocket' && (s.puffT -= dt) <= 0) {
        s.puffT = 0.03;
        const [sx, sy] = toScreen(s.x, s.y, s.z);
        this.p(sx, sy, 'smoke', { vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 2, max: 0.5 + Math.random() * 0.3, size: 1 });
      }
      if (s.kind === 'missile' && (s.puffT -= dt) <= 0) {
        // a thick white trail from behind its flame, hanging in the air a
        // while, and sparks of burning fuel falling out of it
        s.puffT = 0.015;
        const [sx, sy] = toScreen(...missileTail(s, MISSILE_LEN + 6));
        this.p(sx + (Math.random() - 0.5) * 1.5, sy + (Math.random() - 0.5) * 1.5, 'smoke', { vx: (Math.random() - 0.5) * 2.5, vy: -1 - Math.random() * 1.5, max: 1.8 + Math.random() * 1, size: 2.2 });
        if (Math.random() < 0.3) this.p(sx, sy, 'soot', { vx: (Math.random() - 0.5) * 2, vy: -0.5 - Math.random(), max: 0.9 + Math.random() * 0.5, size: 1.6 });
        if (Math.random() < 0.5) this.p(sx + (Math.random() - 0.5) * 2, sy, 'ember', { vx: (Math.random() - 0.5) * 6, vy: Math.random() * 4, max: 0.3 + Math.random() * 0.3, g: 14 });
      }
      if (s.kind === 'flame' && Math.random() < dt * 70) {
        // burning fuel drips and sparks off the jet
        const [sx, sy] = toScreen(s.x, s.y, s.z);
        this.p(sx + (Math.random() - 0.5) * 4, sy - 1, Math.random() < 0.35 ? 'soot' : 'ember', { vx: (Math.random() - 0.5) * 8, vy: -8 - Math.random() * 8, max: 0.45 + Math.random() * 0.4, g: -4, size: 1.4 });
      }
      if (s.kind === 'bullet' && s.t <= dt) {
        const [ax, ay] = toScreen(s.x0, s.y0, s.z0);
        const [bx, by] = toScreen(s.x1, s.y1, s.z1);
        this.tracers.push({ x0: ax, y0: ay, x1: bx, y1: by, t: 0 });
      }
    }
    const done = this.shots.filter((s) => s.t >= s.dur);
    this.shots = this.shots.filter((s) => s.t < s.dur);
    for (const s of done) s.hit(s);

    for (const b of this.booms) {
      const was = b.t;
      b.t += dt;
      if (was < 0 && b.t >= 0) {
        // the bang: debris and embers fly out, smoke follows
        const n = Math.round(b.r * 1.2);
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.8;
          const v = (16 + Math.random() * 34) * Math.sqrt(b.r / 6);
          this.p(b.x, b.y - b.r * 0.2, i % 4 ? 'spark' : 'frag', { vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: 0.4 + Math.random() * 0.6, g: 110, size: 0.5 });
        }
        for (let i = 0; i < Math.round(b.r * 0.6); i++)
          this.p(b.x + (Math.random() - 0.5) * b.r, b.y - Math.random() * b.r * 0.5, 'soot', { vx: (Math.random() - 0.5) * 6, vy: -5 - Math.random() * 6, max: 2 + Math.random() * 1.6, size: 1.5 + b.r * 0.2 });
      }
    }
    this.booms = this.booms.filter((b) => b.t < this.boomLen(b));
    for (const m of this.plumes) {
      const was = m.t;
      m.t += dt;
      const k = 1 - m.t / m.dur;
      if (m.rise) {
        // a column of smoke shooting up out of a blast: puffs left behind
        // all the way up as its head climbs, slowing near the top, where
        // it rolls out into a wide, dark cap
        const q = Math.min(1, m.t / m.riseT!);
        const head = m.y - m.rise * (1 - (1 - q) ** 2.2);
        const n = Math.random() < (m.rate * dt) % 1 ? Math.ceil(m.rate * dt) : Math.floor(m.rate * dt);
        for (let i = 0; i < n; i++) {
          const y = head + Math.random() * (m.y - head) * 0.35;
          const wide = m.w * (0.6 + q * 0.7);
          this.p(m.x + (Math.random() - 0.5) * wide, y, Math.random() < 0.85 ? 'soot' : 'smoke', {
            vx: (Math.random() - 0.5) * 6 + 2,
            vy: -3 - Math.random() * 4,
            max: 3.6 + Math.random() * 2.4,
            size: m.size * (0.7 + Math.random() * 0.6) * (0.6 + q * 0.6),
          });
        }
        if (was < m.riseT! && m.t >= m.riseT!) this.billow(m.x, head, m.w * 2.6, m.w * 0.8, Math.round(m.w * 1.4), m.size * 1.2, 4.5);
        continue;
      }
      if (Math.random() < m.rate * dt * k)
        this.p(m.x + (Math.random() - 0.5) * m.w, m.y, Math.random() < 0.8 ? 'soot' : 'smoke', {
          vx: 2 + Math.random() * 4,
          vy: -7 - Math.random() * 5,
          max: 2 + Math.random() * 1.4,
          size: m.size * (0.6 + 0.4 * k),
        });
    }
    this.plumes = this.plumes.filter((m) => m.t < m.dur);
    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter((f) => f.t < 0.07);
    for (const t of this.tracers) t.t += dt;
    this.tracers = this.tracers.filter((t) => t.t < 0.06);
    for (const b of this.beams) b.t += dt;
    this.beams = this.beams.filter((b) => b.t < BEAM_S);
    for (const z of this.zaps) z.t += dt;
    this.zaps = this.zaps.filter((z) => z.t < ZAP_S);
    this.flames = [];
    this.glows = this.glows.filter((g) => g.fresh);
    for (const g of this.glows) g.fresh = false;
    for (const p of this.ps) {
      p.life += dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke' || p.kind === 'soot') {
        p.size += dt * 2.4;
        // it slows as it rises and spreads
        p.vy *= 1 - dt * 0.35;
      }
      if (p.kind === 'debris' || p.kind === 'spark' || p.kind === 'frag') {
        p.vx *= 1 - dt * 1.5;
      }
      if (p.floor !== undefined && p.y >= p.floor && p.vy > 0) {
        // landed: a little bounce, then it lies there
        p.y = p.floor;
        p.vy = p.vy > 30 ? -p.vy * 0.25 : 0;
        p.vx *= 0.4;
        if (!p.vy) p.g = 0;
      }
      if (p.kind === 'flare') {
        p.vx *= 1 - dt * 0.8;
        // a trail of smoke behind it as it flies, and the odd ember
        const k = p.life / p.max;
        if (k < 0.7 && (p.trail = (p.trail ?? 0) - dt) <= 0) {
          p.trail = 0.05;
          this.p(p.x, p.y, 'soot', { vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 3, max: 0.5 + Math.random() * 0.4, size: 0.5 + p.size * 0.45 });
          if (Math.random() < 0.3) this.p(p.x, p.y, 'ember', { vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 6, max: 0.4 + Math.random() * 0.3, g: 20 });
        }
      }
    }
    this.ps = this.ps.filter((p) => p.life < p.max);
    for (const p of this.pieces) {
      p.life += dt;
      if (p.y < p.floor || p.vy < 0) {
        p.vy += 140 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y >= p.floor && p.vy > 0) {
          // land with a little bounce, then lie there
          p.y = p.floor;
          p.vy = Math.abs(p.vy) > 25 ? -p.vy * 0.3 : 0;
          p.vx *= 0.5;
        }
      }
    }
    this.pieces = this.pieces.filter((p) => p.life < p.max);
    for (const b of this.bodies) {
      const was = b.t;
      b.t += dt;
      if (was < BODY_FALL && b.t >= BODY_FALL) this.dust(b.x + b.side * 3, b.y, 3);
    }
    this.bodies = this.bodies.filter((b) => b.t < BODY_LIE + BODY_FADE);
  }

  private boomLen(b: Boom): number {
    return 0.6 + b.r * 0.05;
  }

  // Smoke and dust, under the fire.
  drawBelow(c: CanvasRenderingContext2D): void {
    for (const b of this.bodies) {
      // tipping over (faster as it goes, like a falling body), flat on the
      // ground (turned on its side and squashed a little into the ground's
      // slant), then fading out
      const q = Math.min(1, b.t / BODY_FALL) ** 2;
      const a = b.t < BODY_LIE ? 1 : 1 - (b.t - BODY_LIE) / BODY_FADE;
      if (a <= 0) continue;
      const { spr } = b;
      c.save();
      c.globalAlpha *= a;
      c.translate(Math.round(b.x * ART) / ART, Math.round(b.y * ART) / ART);
      c.scale(1, 1 - 0.3 * q);
      c.rotate((b.side * Math.PI * q) / 2);
      const smooth = c.imageSmoothingEnabled;
      c.imageSmoothingEnabled = false;
      c.drawImage(bare(spr.img), -spr.cx, -spr.cy, spr.w, spr.h);
      c.imageSmoothingEnabled = smooth;
      c.restore();
    }
    for (const p of this.ps) {
      if (p.kind !== 'smoke' && p.kind !== 'soot' && p.kind !== 'dust') continue;
      const k = p.life / p.max;
      drawPuff(c, p.kind, p.x, p.y, p.size * 1.8, (p.kind === 'smoke' ? 0.6 : p.kind === 'soot' ? 0.8 : 0.6) * puffAlpha(k), k, p.v);
    }
  }

  // Shots, flying pieces, fireballs, flashes and sparks, over everything.
  drawAbove(c: CanvasRenderingContext2D): void {
    for (const p of this.pieces) {
      // solid black, shrinking away at the end instead of fading
      const k = p.life / p.max;
      const sc = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      const w = Math.max(1, Math.round(p.pw * sc));
      const h = Math.max(1, Math.round(p.ph * sc));
      const X = Math.round(p.x * ART + (p.pw - w) / 2) / ART;
      const Y = Math.round(p.y * ART + (p.ph - h)) / ART;
      if (sc > 0) c.drawImage(p.img, p.px, p.py, p.pw, p.ph, X, Y, w / ART, h / ART);
    }
    for (const b of this.beams) {
      // a white core in a pale blue glow, flickering, thinning as it fades
      const k = b.t / BEAM_S;
      const n = Math.ceil(Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 2);
      const glow = Math.max(0.5, Math.round(b.w * (1 - k) * 2 + 1) / 2);
      for (let i = 0; i <= n; i++) {
        const q = i / n;
        const x = Math.round((b.x0 + (b.x1 - b.x0) * q) * 2) / 2;
        const y = Math.round((b.y0 + (b.y1 - b.y0) * q) * 2) / 2;
        c.fillStyle = `rgba(150,215,255,${0.55 * (1 - k)})`;
        c.fillRect(x - glow / 2, y - glow / 2, glow, glow);
        if (k < 0.6 && (i + Math.floor(b.t * 60)) % 7) {
          c.fillStyle = '#f4fcff';
          c.fillRect(x, y, 0.5, 0.5);
        }
      }
    }
    for (const z of this.zaps) {
      // a violet glow round a white-hot core, along a crooked path that
      // jumps to a new shape twenty times a second, with a fork or two
      const k = z.t / ZAP_S;
      const fl = Math.floor(z.t * 20);
      const len = Math.hypot(z.x1 - z.x0, z.y1 - z.y0) || 1;
      const nx = -(z.y1 - z.y0) / len;
      const ny = (z.x1 - z.x0) / len;
      const N = Math.max(4, Math.round(len / 5));
      const pts: [number, number][] = [];
      for (let i = 0; i <= N; i++) {
        const q = i / N;
        const off = i === 0 || i === N ? 0 : (hash2(i, fl, z.seed) - 0.5) * Math.min(7, len * 0.18) * Math.sin(q * Math.PI) * 1.6;
        pts.push([z.x0 + (z.x1 - z.x0) * q + nx * off, z.y0 + (z.y1 - z.y0) * q + ny * off]);
      }
      const line = (ps: [number, number][], style: string, size: number) => {
        c.fillStyle = style;
        for (let i = 0; i < ps.length - 1; i++) {
          const [ax, ay] = ps[i];
          const [bx, by] = ps[i + 1];
          const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
          for (let j = 0; j <= n; j++) {
            const q = j / n;
            c.fillRect(Math.round((ax + (bx - ax) * q - size / 2) * 2) / 2, Math.round((ay + (by - ay) * q - size / 2) * 2) / 2, size, size);
          }
        }
      };
      const glow = Math.max(0.5, Math.round(z.w * (1 - k) * 2 + 1) / 2);
      line(pts, `rgba(170,120,255,${0.5 * (1 - k)})`, glow + 0.5);
      // a fork off the middle, out and back
      const m = Math.floor(N / 2);
      const [mx, my] = pts[m];
      const fs = (hash2(m, fl, z.seed + 3) - 0.5) * 2;
      line([[mx, my], [mx + nx * 5 * fs + (z.x1 - z.x0) * 0.12, my + ny * 5 * fs + (z.y1 - z.y0) * 0.12]], `rgba(200,170,255,${0.6 * (1 - k)})`, 0.5);
      if (k < 0.7) line(pts, '#f6f0ff', 0.5);
    }
    for (const g of this.glows) {
      // a pale blue halo round a white core, both growing and pulsing faster
      // as it fills; a four-point glint once it is nearly ready
      const pulse = 0.85 + 0.15 * Math.sin(this.clock * (12 + g.k * 36));
      const r = (0.75 + g.k * g.k * 2.6) * pulse;
      const X = Math.round(g.x * 2) / 2;
      const Y = Math.round(g.y * 2) / 2;
      // (each layer a wide box and a tall one over each other: a rounded blob)
      const blob = (rr: number, style: string) => {
        c.fillStyle = style;
        c.fillRect(Math.round((X - rr) * 2) / 2, Math.round((Y - rr * 0.5) * 2) / 2, rr * 2, rr);
        c.fillRect(Math.round((X - rr * 0.6) * 2) / 2, Math.round((Y - rr * 0.8) * 2) / 2, rr * 1.2, rr * 1.6);
      };
      blob(r * 1.6, `rgba(150,215,255,${0.15 + 0.25 * g.k})`);
      blob(r * 1.05, `rgba(200,236,255,${0.35 + 0.4 * g.k})`);
      c.fillStyle = '#f4fcff';
      c.fillRect(Math.round((X - r / 2) * 2) / 2, Math.round((Y - r * 0.4) * 2) / 2, Math.max(0.5, r), Math.max(0.5, r * 0.8));
      if (g.k > 0.7) {
        const s = 1.5 + (g.k - 0.7) * 12 * pulse;
        c.fillRect(X - s, Y, s * 2 + 0.5, 0.5);
        c.fillRect(X, Y - s * 0.8, 0.5, s * 1.6 + 0.5);
      }
    }
    for (const t of this.tracers) {
      c.fillStyle = 'rgba(255,236,150,0.9)';
      const n = Math.ceil(Math.hypot(t.x1 - t.x0, t.y1 - t.y0) * 2);
      // a short bright streak traveling down the line
      const k0 = t.t / 0.06;
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        if (k < k0 - 0.1 || k > k0 + 0.55) continue;
        c.fillRect(Math.round((t.x0 + (t.x1 - t.x0) * k) * 2) / 2, Math.round((t.y0 + (t.y1 - t.y0) * k) * 2) / 2, 0.5, 0.5);
      }
    }
    for (const s of this.shots) {
      const [x, y] = toScreen(s.x, s.y, s.z);
      const X = Math.round(x * 2) / 2;
      const Y = Math.round(y * 2) / 2;
      if (s.kind === 'shell') {
        // a hot round with a short streak behind it
        const [px, py] = toScreen(s.x - (s.x1 - s.x0) * 0.04, s.y - (s.y1 - s.y0) * 0.04, s.z - (s.z1 - s.z0) * 0.04);
        c.fillStyle = 'rgba(255,200,90,0.6)';
        c.fillRect(Math.round(px * 2) / 2, Math.round(py * 2) / 2, 0.5, 0.5);
        c.fillStyle = '#fff4c2';
        c.fillRect(X, Y, 1, 0.5);
      } else if (s.kind === 'rocket') {
        c.fillStyle = '#d8d4c8';
        c.fillRect(X, Y, 1, 1);
        c.fillStyle = Math.floor(s.t * 30) % 2 ? '#ffd65a' : '#ff8a3a';
        const [px, py] = toScreen(s.x - (s.x1 - s.x0) * 0.03, s.y - (s.y1 - s.y0) * 0.03, s.z);
        c.fillRect(Math.round(px * 2) / 2, Math.round(py * 2) / 2, 0.5, 0.5);
      } else if (s.kind === 'bomb') {
        // a fat dark bomb with fins, falling nose down
        c.fillStyle = '#2b2a28';
        c.fillRect(X - 0.5, Y - 1, 1.5, 2);
        c.fillStyle = '#5a5850';
        c.fillRect(X - 0.5, Y - 1.5, 1.5, 0.5);
      } else if (s.kind === 'grenade') {
        // a grenade tumbling through the air, its shadow on the ground
        const [gx, gy] = toScreen(s.x, s.y, s.z0 + (s.z1 - s.z0) * (s.t / s.dur));
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(Math.round(gx * 2) / 2, Math.round(gy * 2) / 2, 0.5, 0.5);
        c.fillStyle = '#8a8880';
        c.fillRect(X, Y, 1, 1);
        c.fillStyle = Math.floor(s.t * 16) % 2 ? '#ffffff' : '#e6e2d4';
        c.fillRect(X, Y, 0.5, 0.5);
      } else if (s.kind === 'flame') {
        // a roaring jet of fire: white-hot at the nozzle, swelling into a
        // ragged orange plume that curls upwards and darkens to red and soot
        // at its far end
        const k = s.t / s.dur;
        const N = 16;
        const fl = Math.floor(s.t * 30);
        for (const layer of [0, 1, 2]) {
          for (let i = N; i >= 0; i--) {
            const b = (k * i) / N;
            const [fx, fy0] = toScreen(s.x0 + (s.x1 - s.x0) * b, s.y0 + (s.y1 - s.y0) * b, s.z0 + (s.z1 - s.z0) * b + s.peak * 4 * b * (1 - b));
            const wob = hash2(i, fl, 7) - 0.5;
            const fy = fy0 - b * b * 3 + wob * b * 1.5;
            const r = (1.2 + b * 5.6) * (layer === 0 ? 1 : layer === 1 ? 0.68 : 0.36) * (0.85 + 0.3 * hash2(i, fl, 11 + layer));
            if (layer === 2 && b > 0.75) continue;
            c.fillStyle =
              layer === 0 ? (b > 0.7 ? (hash2(i, fl, 3) > 0.5 ? '#9a2f18' : '#b8401e') : '#e0602c') : layer === 1 ? (b > 0.8 ? '#e0602c' : '#ffb347') : b < 0.25 ? '#fffbe6' : '#ffe27a';
            const w = Math.max(0.5, Math.round(r * 2) / 2);
            const h = Math.max(0.5, Math.round(r * 1.6) / 2);
            c.fillRect(Math.round((fx - w / 2) * 2) / 2, Math.round((fy - h / 2) * 2) / 2, w, h);
          }
        }
      } else if (s.kind === 'torpedo') {
        // a long dark fish under the surface, and a long trail of bubbles
        // behind it all the way back, fading out the further back they are
        // (each bubble stays where it came up, and wobbles as it rises)
        const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) || 1;
        const ux = (s.x1 - s.x0) / len;
        const uy = (s.y1 - s.y0) / len;
        const run = (s.t / s.dur) * len;
        const TRAIL = 56;
        const STEP = 1.6;
        for (let i = Math.floor(run / STEP); i >= 0 && run - i * STEP < TRAIL; i--) {
          const d = i * STEP;
          const back = (run - d) / TRAIL;
          if (back < 0.04) continue;
          const side = (hash2(i, 3, 17) - 0.5) * (1 + back * 3);
          const [wx, wy] = toScreen(s.x0 + ux * d - uy * side, s.y0 + uy * d + ux * side, 0);
          const pop = Math.sin(s.t * 9 + i) * 0.25 * back;
          c.fillStyle = `rgba(235,245,250,${(0.8 * (1 - back)).toFixed(2)})`;
          const sz = hash2(i, 5, 23) > 0.7 ? 1 : 0.5;
          c.fillRect(Math.round(wx * 2) / 2, Math.round((wy - pop) * 2) / 2, sz, sz * 0.5 + 0.25);
        }
        const [tx, ty] = toScreen(s.x - ux * 3, s.y - uy * 3, 0);
        c.fillStyle = '#1f2a2e';
        c.fillRect(Math.round(tx * 2) / 2, Math.round(ty * 2) / 2, 1, 0.5);
        c.fillRect(X, Y, 1, 0.5);
      } else if (s.kind === 'drone') {
        // a little flying wing, and its shadow on the ground
        const [gx, gy] = toScreen(s.x, s.y, s.z0 + (s.z1 - s.z0) * (s.t / s.dur));
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(Math.round(gx * 2) / 2 - 0.5, Math.round(gy * 2) / 2, 1.5, 0.5);
        c.fillStyle = '#5c6266';
        c.fillRect(X - 1, Y, 2.5, 0.5);
        c.fillStyle = '#2e3133';
        c.fillRect(X, Y - 0.5, 0.5, 1);
        if (Math.floor(s.t * 8) % 2) {
          c.fillStyle = '#ff5a3c';
          c.fillRect(X - 1, Y, 0.5, 0.5);
        }
      } else if (s.kind === 'missile') {
        drawMissile(c, s);
      } else if (s.kind === 'arc') {
        // the shell high up, and its shadow sliding along the ground
        const [gx, gy] = toScreen(s.x, s.y, s.z0 + (s.z1 - s.z0) * (s.t / s.dur));
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(Math.round(gx), Math.round(gy), 1, 0.5);
        c.fillStyle = '#2a2a26';
        c.fillRect(X - 0.5, Y, 1.5, 1);
        c.fillStyle = '#ffb347';
        c.fillRect(X, Y + 0.5, 0.5, 0.5);
      }
    }
    for (const f of this.flames) drawFlame(c, f.x, f.y, f.h, this.clock, f.seed);
    for (const b of this.booms) drawBoom(c, b.x, b.y, b.r, b.t / this.boomLen(b), b.seed);
    for (const p of this.ps) {
      if (p.kind === 'flare') drawFlare(c, p.x, p.y, p.size, p.life / p.max, p.v);
      else if (p.kind === 'frag') {
        // a small black fragment, tumbling (now a fleck, now a sliver)
        const k = p.life / p.max;
        c.fillStyle = k < 0.12 ? '#5a3a24' : '#16120f';
        const spin = Math.floor(p.life * 14 + p.v) % 3;
        const w = p.size * (spin === 1 ? 2 : 1);
        const h = p.size * (spin === 2 ? 2 : 1);
        if (k < 0.85 || Math.floor(p.life * 20) % 2) c.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, Math.min(1.5, w), Math.min(1.5, h));
      }
    }
    for (const f of this.flashes) {
      const r = f.r * (f.t < 0.035 ? 1 : 0.6);
      c.fillStyle = 'rgba(255,214,110,0.55)';
      c.fillRect(Math.round((f.x - r) * 2) / 2, Math.round((f.y - r * 0.8) * 2) / 2, r * 2, r * 1.6);
      c.fillStyle = '#fffbe6';
      c.fillRect(Math.round((f.x - r / 2) * 2) / 2, Math.round((f.y - r / 2) * 2) / 2, Math.max(0.5, r), Math.max(0.5, r * 0.8));
    }
    for (const p of this.ps) {
      if (p.kind === 'spark') {
        c.fillStyle = p.life < 0.12 ? '#fff6c8' : '#ffb347';
        c.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, 0.5, 0.5);
      } else if (p.kind === 'mote') {
        c.fillStyle = p.life / p.max < 0.5 ? 'rgba(150,215,255,0.8)' : '#f4fcff';
        c.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, 0.5, 0.5);
      } else if (p.kind === 'ember') {
        const k = p.life / p.max;
        if (k > 0.8 && Math.floor(p.life * 18 + p.v) % 3 === 0) continue;
        c.fillStyle = k < 0.3 ? '#fff0a0' : k < 0.55 ? '#ffcf5a' : k < 0.8 ? '#f08a32' : '#c0401e';
        const z = p.size > 1.5 && k < 0.7 ? 1 : 0.5;
        c.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, z, z);
      } else if (p.kind === 'debris') {
        c.fillStyle = '#2a2622';
        c.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, 1, 1);
        c.fillStyle = '#6a5a48';
        c.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, 0.5, 0.5);
      }
    }
  }
}

// A Comet rocket in flight: the whole rocket off the launcher's rail (off-white,
// a band of its side's color, hazard stripes, dark nose and fins), nose first
// along its path, a roaring flame out of its tail and its shadow far below.
function drawMissile(c: CanvasRenderingContext2D, s: Shot): void {
  const L = MISSILE_LEN;
  const nose = toScreen(s.x, s.y, s.z);
  const tw = missileTail(s);
  const tail = toScreen(...tw);
  const k = Math.min(1, s.t / s.dur);
  const px = (x: number, y: number, w = 1, h = 1) => c.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h);
  // its shadow on the ground
  const g0 = toScreen(s.x, s.y, s.z0 + (s.z1 - s.z0) * k);
  const g1 = toScreen(tw[0], tw[1], s.z0 + (s.z1 - s.z0) * k);
  c.fillStyle = 'rgba(0,0,0,0.22)';
  for (let i = 0; i <= 8; i++) px(g0[0] + (g1[0] - g0[0]) * (i / 8), g0[1] + (g1[1] - g0[1]) * (i / 8), 1.5, 0.5);
  // along the body (ax, ay) and across it (qx, qy, the side towards the sky)
  let ax = nose[0] - tail[0];
  let ay = nose[1] - tail[1];
  const len = Math.hypot(ax, ay) || 1;
  ax /= len;
  ay /= len;
  let qx = -ay;
  let qy = ax;
  if (qy > 0 || (qy === 0 && qx > 0)) {
    qx = -qx;
    qy = -qy;
  }
  // the flame: white at the nozzle, out through yellow and orange, flickering
  const fl = Math.floor(s.t * 30);
  const FL = 7 + 3 * hash2(fl, 1, 5);
  for (let i = 0; i <= FL * 2; i++) {
    const b = i / (FL * 2);
    const w = (1.6 - b * 1.2) * (0.85 + 0.3 * hash2(i, fl, 9));
    const x = tail[0] - ax * (0.4 + b * FL);
    const y = tail[1] - ay * (0.4 + b * FL);
    c.fillStyle = b > 0.65 ? '#e0602c' : '#ffb347';
    for (let j = -w; j <= w; j += 0.5) px(x + qx * j, y + qy * j, 0.5, 0.5);
    if (b < 0.45) {
      c.fillStyle = b < 0.2 ? '#fffbe6' : '#ffe27a';
      for (let j = -w * 0.45; j <= w * 0.45; j += 0.5) px(x + qx * j, y + qy * j, 0.5, 0.5);
    }
  }
  // the fins, a cross at the tail: two stand out either side, edge on
  c.fillStyle = '#3f2b26';
  for (let u = 0; u <= 2.4; u += 0.5)
    for (const side of [1, -1])
      for (let j = MISSILE_R; j <= 3 - u * 0.25; j += 0.5) px(tail[0] + ax * u * (len / L) + qx * j * side, tail[1] + ay * u * (len / L) + qy * j * side, 0.5, 0.5);
  // the body, tail to nose, a ring at a time, shaded light on its sky side
  const band = s.color ?? '#b8401e';
  const steps = Math.max(8, Math.ceil(len * 2));
  for (let i = 0; i <= steps; i++) {
    const at = (i / steps) * L; // world units from the tail
    const x = tail[0] + ax * (i / steps) * len;
    const y = tail[1] + ay * (i / steps) * len;
    const r = at > L - 3.6 ? MISSILE_R * Math.sqrt(Math.max(0, 1 - ((at - (L - 3.6)) / 3.6) ** 2)) : at < 0.6 ? 0.95 : MISSILE_R;
    for (let j = -r; j <= r + 0.01; j += 0.5) {
      const top = j / (r || 1);
      let col: string;
      if (at < 0.6 || at > L - 0.9) col = '#3a3a36'; // the nozzle, the nose tip
      else if (at > 9.4 && at < 10.4) col = band;
      else if (at > 1.6 && at < 3.4) col = (Math.floor(at * 1.6 + j * 1.4) & 1) ? '#2a2622' : '#e8c23a';
      else col = top > 0.45 ? '#ffffff' : top < -0.4 ? '#c9c6bb' : '#efece2';
      c.fillStyle = col;
      px(x + qx * j, y + qy * j);
    }
  }
}

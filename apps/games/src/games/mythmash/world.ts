// Mythmash Academy's places: the floating academy (also the siege, at dusk), the Jade Ruins field trip and the
// Grand Tourney obstacle course. No DOM: the host's game and every screen build the same zone from its number.
//
// A zone is made of things you stand on and bump into: boxes, discs (round islands and plinths) and ramps, plus
// moving bits in the Tourney that only depend on the clock (spinning hammers and blinking floors), so nothing
// about them goes over the network. Everything else (towers, trees, NPCs, the airship) is a "spot" that the
// drawing code turns into scenery. Units are meters; y is up. Fall off an island and you float back up.
import { Z, type ZoneId } from './data';
import { floorKind } from './underhall';

export type Kind = 'stone' | 'plaza' | 'grass' | 'wood' | 'jade' | 'wall' | 'gold' | 'tower' | 'jungle' | 'course' | 'pad' | 'blink' | 'hidden' | 'door' | 'pillar' | 'crystal' | 'ember';
export interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; k: Kind; flag?: string; nodraw?: boolean }
export interface Disc { x: number; z: number; r: number; y0: number; y1: number; k: Kind; flag?: string }
/** A slope: from height a at the low end of its axis to b at the high end. Only for standing on. */
export interface Ramp { x0: number; x1: number; z0: number; z1: number; a: number; b: number; axis: 'x' | 'z'; k: Kind }
/** Spinning hammer arm in the Tourney. */
export interface Sweeper { x: number; z: number; y: number; len: number; spin: number; phase: number }
/** Blinking floor tile: solid only part of the time. */
export interface Blink { x: number; z: number; s: number; y: number; group: 0 | 1 }
export interface Pad { x: number; z: number; r: number; y: number; up: number; fwd: number }
/** A crack in the floor of the Ember Hall that shoots fire now and then (it glows first). Hurts monsters too. */
export interface Vent { x: number; z: number; r: number; phase: number }
export const VENT_PERIOD = 7, VENT_WARN = 1.4, VENT_ON = 1.1;
/** 0 quiet, 1 about to blow, 2 blowing. */
export const ventState = (v: Vent, t: number) => { const k = (((t + v.phase) % VENT_PERIOD) + VENT_PERIOD) % VENT_PERIOD; return k < VENT_ON ? 2 : k > VENT_PERIOD - VENT_WARN ? 1 : 0; };
export interface Use { id: string; x: number; y: number; z: number; r: number; label: string }
export interface Spot { t: string; x: number; y: number; z: number; a?: number; s?: number; n?: number; c?: string }

export const PLAYER_R = 0.35, PLAYER_H = 1.75, STEP_UP = 0.55;
export const GRAV = 22, JUMP = 8.2;

const TAU = Math.PI * 2;
export const TOWER_R = 33, CIRCLE_R = 26.5;
/** The 8 towers sit between the four sides (the dock, the stables, the arena and the dorms). */
export const towerAngle = (i: number) => (i + 0.5) * (TAU / 8);

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Blinking floors: group 0 is solid for 2.6 s of every 4, group 1 the same but 2 s later, so they overlap.
export const BLINK_PERIOD = 4, BLINK_ON = 2.6;
export const blinkOn = (g: 0 | 1, t: number) => (((t + g * 2) % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD < BLINK_ON;
/** How soon (seconds) a tile disappears, for the warning flicker. */
export const blinkLeft = (g: 0 | 1, t: number) => BLINK_ON - ((((t + g * 2) % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD);

export class World {
  boxes: Box[] = [];
  discs: Disc[] = [];
  ramps: Ramp[] = [];
  sweepers: Sweeper[] = [];
  blinks: Blink[] = [];
  pads: Pad[] = [];
  vents: Vent[] = [];
  uses: Use[] = [];
  spots: Spot[] = [];
  spawns: [number, number, number][] = [];
  /** Tourney checkpoints (z where each starts, and where you come back). */
  checkpoints: [number, number, number][] = [];
  /** Where enemies come from in this zone, by name. */
  points: Record<string, [number, number, number]> = {};
  /** Bot race path in the Tourney: x, y, z, jump (1 = jump here). */
  path: [number, number, number, number][] = [];
  /** Things that come and go: 'door' (the temple door is shut). */
  flags = new Set<string>();
  /** The shared clock, for the moving bits. */
  t = 0;
  fallY = -18;
  night = false;

  /** Where lesson things can go on the Practice Grounds: rings, gears and targets (x, y, z). */
  lessonSpots: Record<'ring' | 'gear' | 'target', [number, number, number][]> = { ring: [], gear: [], target: [] };

  /** floor: how deep in the Ember Hall. At the academy, 1 means Vesper has come home. */
  constructor(public zone: ZoneId, public lesson = -1, public floor = 0) {
    if (zone === Z.academy || zone === Z.siege) this.academy(zone === Z.siege);
    else if (zone === Z.ruins) this.ruins();
    else if (zone === Z.grounds) this.grounds(lesson);
    else if (zone === Z.under) this.under(Math.max(1, floor));
    else this.tourney();
  }

  // ---------- building helpers ----------
  box(x: number, z: number, w: number, d: number, h: number, k: Kind, y0 = 0, flag?: string) {
    const b: Box = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h, k, flag };
    this.boxes.push(b);
    return b;
  }
  disc(x: number, z: number, r: number, y1: number, k: Kind, y0 = y1 - 6, flag?: string) { this.discs.push({ x, z, r, y0, y1, k, flag }); }
  spot(t: string, x: number, z: number, y = 0, extra: Partial<Spot> = {}) { this.spots.push({ t, x, y, z, ...extra }); }
  use(id: string, x: number, z: number, label: string, r = 2.6, y = 0) { this.uses.push({ id, x, y, z, r, label }); }

  // ---------- the academy ----------
  private academy(siege: boolean) {
    this.night = siege;
    const r = rng(42);
    this.disc(0, 0, 47, 0, 'grass', -10);
    this.disc(0, 0, 15, 0.2, 'plaza', -1);
    // the Heartstone on its plinth
    this.disc(0, 0, 1.9, 1.1, 'stone', 0);
    this.spot('heartstone', 0, 0, 1.1);
    this.points.heart = [0, 0, 0];
    // the 8 towers, each with its glowing class circle
    for (let i = 0; i < 8; i++) {
      const a = towerAngle(i);
      const tx = Math.sin(a) * TOWER_R, tz = Math.cos(a) * TOWER_R;
      this.disc(tx, tz, 4.6, 16, 'tower', 0);
      this.spot('tower', tx, tz, 0, { n: i, a });
      const cx = Math.sin(a) * CIRCLE_R, cz = Math.cos(a) * CIRCLE_R;
      this.spot('circle', cx, cz, 0.02, { n: i });
      this.use(`class:${i}`, cx, cz, 'Learn this class', 2.2);
      // a lamp each side of the path to the tower
      for (const s of [-1, 1]) this.spot('lamp', Math.sin(a + s * 0.12) * 21, Math.cos(a + s * 0.12) * 21);
    }
    // south (+z): the dock and the airship
    this.box(0, 52.5, 6, 13, 0.4, 'wood', -0.4).nodraw = true;
    this.spot('dock', 0, 52.5);
    this.spot('airship', 8, 57, 3.2, { a: 0 });
    this.use('airship', 0, 57, 'Board the airship', 3.2);
    this.spot('npc', -2.4, 49, 0, { c: 'bellamy', a: Math.PI });
    this.use('npc:bellamy', -2.4, 49, 'Talk to Captain Bellamy', 2);
    // east (+x): the stables
    this.spot('stables', 40, 0, 0, { a: -Math.PI / 2 });
    this.box(43.5, 0, 0.6, 14, 5, 'wood').nodraw = true;
    this.box(40, -7, 7, 0.6, 5, 'wood').nodraw = true;
    this.box(40, 7, 7, 0.6, 5, 'wood').nodraw = true;
    this.spot('npc', 34.5, 2, 0, { c: 'wren', a: -Math.PI / 2 });
    this.use('npc:wren', 34.5, 2, 'Talk to Ms. Wren (beasts)', 2.4);
    this.spot('pen', 34, -6, 0);
    // west (-x): the Grand Tourney arena gate
    this.box(-42, -4.2, 3, 1.6, 9, 'stone').nodraw = true;
    this.box(-42, 4.2, 3, 1.6, 9, 'stone').nodraw = true;
    this.spot('arena', -42, 0, 0, { a: Math.PI / 2 });
    this.use('arena', -40.5, 0, 'Enter the Grand Tourney', 3);
    this.spot('npc', -36, 5.5, 0, { c: 'zephyra', a: Math.PI / 2 });
    this.use('npc:zephyra', -36, 5.5, 'Talk to Coach Zephyra', 2);
    // north (-z): the dorms and the library
    this.box(-11, -40, 12, 8, 7, 'wall').nodraw = true;
    this.spot('dorm', -11, -40, 0);
    this.use('wardrobe', -11, -35, 'Open your dorm wardrobe (robes)', 2.4);
    this.box(11, -40, 12, 8, 8, 'wall').nodraw = true;
    this.spot('library', 11, -40, 0);
    this.use('library', 11, -35, 'Study at the library (quiz)', 2.4);
    this.spot('board', 6, -29, 0, { a: -0.25 });
    this.use('board', 5.8, -28.2, 'Read the notice board', 2.2);
    // the stairs down to the Ember Hall
    this.spot('stairs', 0, -41, 0);
    this.use('stairs', 0, -39, 'Go down to the Ember Hall', 3);
    if (this.floor > 0 && !siege) {
      this.spot('npc', -4.2, -4.4, 0.2, { c: 'vesper', a: Math.PI * 0.2 });
      this.use('npc:vesper', -4.2, -4.4, 'Talk to Vesper', 2, 0.2);
    }
    // the teachers in the courtyard
    this.spot('npc', -3.4, 4.2, 0.2, { c: 'orrin', a: Math.PI * 0.85 });
    this.use('npc:orrin', -3.4, 4.2, 'Talk to Headmaster Orrin', 2.4, 0.2);
    this.spot('npc', -5.6, 2.4, 0.2, { c: 'hale', a: Math.PI * 0.7 });
    this.use('npc:hale', -5.6, 2.4, 'Talk to Professor Hale', 1.8, 0.2);
    this.spot('npc', 4.6, -3, 0.2, { c: 'pim', a: -Math.PI * 0.2 });
    this.use('npc:pim', 4.6, -3, 'Talk to Dr. Pim', 1.8, 0.2);
    // trees and benches between the paths
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      for (let k = 0; k < 3; k++) {
        const aa = a + (r() - 0.5) * 0.35, rr = 17 + r() * 22;
        const x = Math.sin(aa) * rr, z = Math.cos(aa) * rr;
        if (Math.abs(x) < 6 && z > 15) continue; // keep the dock path clear
        if (Math.abs(z) < 9 && Math.abs(x) > 30) continue; // and the stables / arena
        if (z < -32 && Math.abs(x) < 19) continue;
        if (z < -14 && Math.abs(x) < 5) { r(); r(); continue; } // keep the way to the Ember Hall stairs clear
        this.box(x, z, 0.7, 0.7, 3, 'hidden');
        this.spot('tree', x, z, 0, { s: 0.85 + r() * 0.5, n: Math.floor(r() * 3) });
      }
    }
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; this.spot('bench', Math.sin(a) * 12.5, Math.cos(a) * 12.5, 0.2, { a: a + Math.PI }); }
    // little floating islands all around, just to look at
    for (let i = 0; i < 9; i++) {
      const a = r() * TAU, d = 62 + r() * 40;
      this.spot('islet', Math.sin(a) * d, Math.cos(a) * d, -8 + r() * 20, { s: 3 + r() * 6, n: Math.floor(r() * 3) });
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      this.spawns.push([Math.sin(a) * 4 + 0, 0.2, 9 + Math.cos(a) * 2.5]);
    }
    // siege: where the shadows come from
    this.points.n = [0, 0, -44]; this.points.s = [0, 0, 44]; this.points.e = [44, 0, 0]; this.points.w = [-44, 0, 0];
    this.points.vesper = [0, 6, -20];
    if (siege) for (let i = 0; i < 14; i++) { const a = r() * TAU, d = 18 + r() * 24; this.spot('fire', Math.sin(a) * d, Math.cos(a) * d, 0, { s: 0.7 + r() }); }
  }

  // ---------- the Practice Grounds (where every lesson game happens) ----------
  private grounds(lesson: number) {
    const r = rng(99);
    this.disc(0, 0, 27, 0, 'grass', -10);
    this.disc(0, 0, 6.5, 0.2, 'plaza', -1);
    // 4 wooden platforms with ramps up from the middle
    const mid: [number, number][] = [[12, 12], [-12, 12], [12, -12], [-12, -12]];
    for (const [x, z] of mid) {
      this.box(x, z, 6, 6, 2.2, 'wood');
      const sx = Math.sign(x);
      // the ramp comes off the side facing the middle
      if (sx > 0) this.ramps.push({ x0: x - 7, x1: x - 3, z0: z - 1.6, z1: z + 1.6, a: 0, b: 2.2, axis: 'x', k: 'wood' });
      else this.ramps.push({ x0: x + 3, x1: x + 7, z0: z - 1.6, z1: z + 1.6, a: 2.2, b: 0, axis: 'x', k: 'wood' });
      this.lessonSpots.ring.push([x, 2.2, z]);
      this.lessonSpots.gear.push([x + 1.6, 2.2, z + 1.6], [x - 1.6, 2.2, z - 1.6]);
    }
    // 2 high platforms, up by bounce pads
    for (const sz of [-1, 1]) {
      this.box(0, sz * 21, 8, 5, 4.6, 'stone');
      this.pads.push({ x: 0, z: sz * 16.2, r: 1.3, y: 0, up: 15.5, fwd: 0 });
      this.box(0, sz * 16.2, 2.6, 2.6, 0.05, 'pad');
      this.lessonSpots.ring.push([0, 4.6, sz * 21]);
      this.lessonSpots.gear.push([-2.6, 4.6, sz * 21], [2.6, 4.6, sz * 21]);
    }
    // low walls to hide behind
    this.box(8.5, 0, 0.8, 4.5, 1.4, 'stone');
    this.box(-8.5, 0, 0.8, 4.5, 1.4, 'stone');
    this.box(0, 7.8, 4.5, 0.8, 1.4, 'stone');
    this.box(0, -7.8, 4.5, 0.8, 1.4, 'stone');
    // rings and gears on the ground, targets around the edge
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.3, d = 6 + (i % 3) * 6.5;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!this.blocked(x, z, 0) && this.floorAt(x, z, 0.5) < 0.5) this.lessonSpots.ring.push([x, 0, z]);
    }
    for (let i = 0; i < 18; i++) {
      const a = r() * TAU, d = 4 + r() * 21;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!this.blocked(x, z, 0) && this.floorAt(x, z, 0.5) < 0.5) this.lessonSpots.gear.push([x, this.floorAt(x, z, 0.5), z]);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.11, d = 22 + (i % 2) * 2.5;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (Math.abs(x) < 6 && Math.abs(z) > 16) continue; // hidden behind a high platform
      this.lessonSpots.target.push([x, 0, z]);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5, d = 15;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!this.blocked(x, z, 0)) this.lessonSpots.target.push([x, 0, z]);
    }
    // the Golden Egg (Egg Guard)
    if (lesson === 3) { this.disc(0, 0, 1.4, 0.9, 'gold', 0); this.spot('egg', 0, 0, 0.9); }
    // way out, house flags, lamps, scenery
    this.use('exit', 0, 25, 'End the lesson (back to the academy)', 2.4);
    this.spot('exitArch', 0, 25.2, 0);
    const colors = ['#ff6a3a', '#3aa8ff', '#4ad06a', '#ffd23a'];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; this.spot('flag', Math.sin(a) * 25.5, Math.cos(a) * 25.5, 0, { c: colors[i % 4] }); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; this.spot('lamp', Math.sin(a) * 6.8, Math.cos(a) * 6.8, 0.2); }
    for (let i = 0; i < 7; i++) {
      const a = r() * TAU, d = 40 + r() * 30;
      this.spot('islet', Math.sin(a) * d, Math.cos(a) * d, -6 + r() * 14, { s: 3 + r() * 5, n: Math.floor(r() * 3) });
    }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; this.spawns.push([Math.sin(a) * 4.2, 0.2, Math.cos(a) * 4.2]); }
    // where golems and thornlings come in: between the platforms, so they can walk straight to the middle
    this.points.n = [-9, 0, -22]; this.points.s = [9, 0, 22]; this.points.e = [22, 0, -9]; this.points.w = [-22, 0, 9];
    this.points.egg = [0, 0, 0];
  }

  // ---------- the Ember Hall (Year Two): one room per floor, built from the floor's number ----------
  private under(f: number) {
    this.night = true;
    const r = rng(f * 7919 + 13), kind = floorKind(f), boss = kind === 'boss', quiet = kind === 'memory';
    const R = quiet ? 15 : boss ? 25 : 20 + Math.floor(r() * 4);
    this.disc(0, 0, R, 0, 'ember', -9);
    this.points.edge = [R, 0, 0];
    this.points.mid = [0, 0, 0];
    this.points.boss = [0, 0, -R * 0.45];
    const taken: [number, number, number][] = [[0, R - 4, 5], [0, -(R - 3.5), 4.5], [0, 0, 3]];
    const free = (x: number, z: number, d: number) => Math.hypot(x, z) < R - d && taken.every(([a, b, c]) => Math.hypot(a - x, b - z) > c + d);
    // lamps or the memory
    if (kind === 'lamps') for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5 + r() * 0.5, d = R * 0.62, x = Math.sin(a) * d, z = Math.cos(a) * d;
      this.disc(x, z, 0.8, 1.1, 'stone', 0);
      this.spot('lampstand', x, z, 0, { n: i });
      this.use(`lamp:${i}`, x, z, 'Light the lamp', 2.8);
      this.points[`lamp${i}`] = [x, 0, z];
      taken.push([x, z, 3]);
    }
    if (quiet) { this.spot('memory', 0, 0, 0); this.use('memory', 0, 0, 'Touch the memory', 3); }
    // the room's shape: 4 kinds of furniture so floors don't feel the same
    const style = quiet ? 4 : Math.floor(r() * 4);
    if (style === 0) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4, d = R * 0.55, x = Math.sin(a) * d, z = Math.cos(a) * d; if (free(x, z, 1.4)) { this.disc(x, z, 1, 6, 'pillar', 0); this.spot('ecolumn', x, z, 0); taken.push([x, z, 1.5]); } }
    else if (style === 1) for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * R * 1.4, z = (r() - 0.5) * R * 1.4; if (free(x, z, 3)) { const w = r() < 0.5; this.box(x, z, w ? 5 : 0.9, w ? 0.9 : 5, 1.3, 'stone'); taken.push([x, z, 3]); } }
    else if (style === 2) for (const s of [-1, 1]) {
      const x = s * R * 0.55;
      if (!free(x, 0, 3)) continue;
      this.box(x, 0, 6, 6, 3, 'stone');
      this.pads.push({ x: x - s * 4.6, z: 0, r: 1.2, y: 0, up: 13, fwd: 0 });
      this.box(x - s * 4.6, 0, 2.4, 2.4, 0.05, 'pad');
      taken.push([x, 0, 5]);
    } else if (style === 3) for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * R * 1.6, z = (r() - 0.5) * R * 1.6; if (free(x, z, 1.6)) { const s = 0.9 + r(); this.box(x, z, s * 1.6, s * 1.4, s * 1.3, 'stone').nodraw = true; this.spot('ruinblock', x, z, 0, { s, a: r() * TAU }); taken.push([x, z, 1.8]); } }
    // cracks that shoot fire: more of them the deeper you go
    if (!quiet) for (let i = 0; i < Math.min(9, 2 + Math.floor(f / 2)); i++) { const a = r() * TAU, d = 4 + r() * (R - 7), x = Math.sin(a) * d, z = Math.cos(a) * d; if (free(x, z, 1.8)) { this.vents.push({ x, z, r: 1.7, phase: r() * VENT_PERIOD }); taken.push([x, z, 2]); } }
    // the way on (opens when the floor is clear) and the way home
    this.spot('portal', 0, -(R - 3), 0);
    this.use('down', 0, -(R - 3), 'Go down to the next floor', 3);
    this.spot('upstairs', 0, R - 1.5, 0);
    this.use('up', 0, R - 1.8, 'Go back up to the academy', 2);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.31; if (Math.abs(Math.sin(a)) > 0.25) this.spot('fire', Math.sin(a) * (R - 0.8), Math.cos(a) * (R - 0.8), 0, { s: 0.6 + r() * 0.4 }); }
    for (let i = 0; i < 8; i++) { const a = r() * TAU, d = 45 + r() * 40; this.spot('islet', Math.sin(a) * d, Math.cos(a) * d, -14 + r() * 26, { s: 3 + r() * 6, n: 2 }); }
    for (let i = 0; i < 8; i++) this.spawns.push([-3 + (i % 4) * 2, 0, R - 5 - Math.floor(i / 4) * 1.6]);
  }

  // ---------- the Jade Ruins ----------
  private ruins() {
    const r = rng(7);
    this.disc(0, 6, 13, 0, 'grass', -8); // the landing
    this.spot('airship', -13, 8, 3.2, { a: Math.PI / 2 });
    this.use('airship', -9.5, 8, 'Fly back to the academy', 3.2);
    this.spot('npc', -7, 2, 0, { c: 'bellamy', a: 0.6 });
    this.box(0, -9, 7, 10, 0.5, 'jade', -0.5); // the stone bridge
    this.spot('bridge', 0, -9, 0);
    this.disc(0, -38, 29, 0, 'jungle', -12);
    // the ruined gate where the guardians wait
    this.box(-8, -20, 6, 2, 6, 'jade').nodraw = true;
    this.box(8, -20, 6, 2, 6, 'jade').nodraw = true;
    this.spot('gate', 0, -20, 0);
    this.points.camp = [0, 0, -26];
    // three rune pillars
    const pil: [number, number][] = [[-15, -40], [15, -40], [0, -52]];
    pil.forEach(([x, z], i) => {
      this.disc(x, z, 1.1, 3.4, 'pillar', 0);
      this.spot('rune', x, z, 0, { n: i });
      this.use(`rune:${i}`, x, z, 'Light the rune pillar', 2.6);
      this.points[`rune${i}`] = [x, 0, z];
    });
    // the griffin's rock, tangled in vines
    this.disc(20, -24, 3.2, 2.2, 'stone', -2);
    this.spot('griffin', 20, -24, 2.2, { a: -Math.PI / 2 });
    this.use('griffin', 20, -24, 'Calm the griffin', 5.2, 2.2);
    // the temple wall with its door, and the corridor through it
    this.box(-17, -66, 22, 3, 9, 'jade').nodraw = true;
    this.box(17, -66, 22, 3, 9, 'jade').nodraw = true;
    this.box(0, -66, 12, 3, 9, 'door', 0, 'door').nodraw = true;
    this.flags.add('door');
    this.spot('templeWall', 0, -66, 0);
    this.box(0, -70, 10, 8, 0.5, 'jade', -0.5);
    this.disc(0, -88, 19, 0, 'jade', -10);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0) continue; // the way in
      const x = Math.sin(a) * 17, z = -88 - Math.cos(a) * 17;
      this.disc(x, z, 1, 7, 'pillar', 0);
      this.spot('column', x, z, 0, { a });
    }
    this.spot('templeBack', 0, -106, 0);
    this.points.colossus = [0, 0, -96];
    this.points.temple = [0, 0, -80];
    // jungle: trees, rocks and waterfalls off the edges
    for (let i = 0; i < 40; i++) {
      const a = r() * TAU, d = 10 + r() * 18;
      const x = Math.sin(a) * d, z = -38 + Math.cos(a) * d;
      if (Math.abs(x) < 5 && z > -66) continue; // the main path
      if (pil.some(([px, pz]) => Math.hypot(px - x, pz - z) < 5) || Math.hypot(x - 20, z + 24) < 6 || Math.abs(z + 66) < 4 || Math.abs(z + 20) < 3) continue;
      this.box(x, z, 0.8, 0.8, 4, 'hidden');
      this.spot('jtree', x, z, 0, { s: 0.9 + r() * 0.7, n: Math.floor(r() * 3) });
    }
    for (let i = 0; i < 10; i++) {
      const a = r() * TAU, d = 9 + r() * 18;
      const x = Math.sin(a) * d, z = -38 + Math.cos(a) * d;
      if (Math.abs(x) < 5 || Math.abs(z + 66) < 5 || pil.some(([px, pz]) => Math.hypot(px - x, pz - z) < 4) || Math.hypot(x - 20, z + 24) < 6) continue;
      const s = 0.8 + r() * 1.2;
      this.box(x, z, s * 1.6, s * 1.4, s * 1.1, 'stone').nodraw = true;
      this.spot('ruinblock', x, z, 0, { s, a: r() * TAU });
    }
    for (const [x, z, a] of [[-28, -30, -Math.PI / 2], [28, -46, Math.PI / 2], [-18, -60, -Math.PI / 2.5], [19, -96, Math.PI / 2]] as const) this.spot('waterfall', x, z, 0, { a });
    for (let i = 0; i < 6; i++) { const a = r() * TAU; this.spot('islet', Math.sin(a) * 70, -40 + Math.cos(a) * 70, -6 + r() * 16, { s: 3 + r() * 5, n: 1 }); }
    for (let i = 0; i < 8; i++) this.spawns.push([-3 + (i % 4) * 2, 0, 9 + Math.floor(i / 4) * 2]);
  }

  // ---------- the Grand Tourney ----------
  private tourney() {
    this.fallY = -14;
    const W = 14;
    // start
    this.box(0, -4, 26, 12, 2, 'course', -2);
    this.spot('startArch', 0, 1.5, 0);
    this.checkpoints.push([0, 0, -4]);
    // 1: spinning hammers
    this.box(0, 15, W, 26, 2, 'course', -2);
    this.sweepers.push({ x: 0, z: 9, y: 0, len: 6.6, spin: 1.5, phase: 0 });
    this.sweepers.push({ x: 0, z: 20, y: 0, len: 6.6, spin: -1.8, phase: 1.3 });
    this.path.push([0, 0, 3, 0], [3, 0, 9, 1], [-2, 0, 15, 0], [2, 0, 20, 1], [0, 0, 27, 0]);
    // 2: stepping stones over the clouds
    const stones: [number, number][] = [[-3, 31], [2.5, 35.5], [-2, 40], [3, 44.5], [-1, 49]];
    for (const [x, z] of stones) { this.disc(x, z, 1.7, 0, 'course', -1.2); this.path.push([x, 0, z, 0]); }
    this.box(0, 57, W, 10, 2, 'course', -2);
    this.checkpoints.push([0, 0, 56]);
    this.path.push([0, 0, 55, 0]);
    // 3: a ramp up
    this.ramps.push({ x0: -4, x1: 4, z0: 62, z1: 72, a: 0, b: 4, axis: 'z', k: 'course' });
    this.box(0, 74.5, W, 5, 2, 'course', 2);
    this.box(-5.5, 67, 3, 10, 0.6, 'course', -0.6);
    this.box(5.5, 67, 3, 10, 0.6, 'course', -0.6);
    this.path.push([0, 0, 63, 0], [0, 4, 74, 0]);
    // 4: blinking floors
    for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
      const g = ((row + col) % 2) as 0 | 1;
      this.blinks.push({ x: (col - 1) * 4.4, z: 79.5 + row * 4.2, s: 4, y: 4, group: g });
    }
    this.path.push([0, 4, 80, 1], [0, 4, 84, 1], [0, 4, 88, 1], [0, 4, 92, 1], [0, 4, 96.5, 1]);
    this.box(0, 101, W, 6, 2, 'course', 2);
    this.checkpoints.push([0, 4, 101]);
    // 5: bounce pads up to the high floor
    for (const x of [-4, 0, 4]) this.pads.push({ x, z: 103, r: 1.3, y: 4, up: 17, fwd: 5 });
    this.box(0, 102.5, W, 1.5, 0.05, 'pad', 4);
    this.box(0, 108.25, W, 1.5, 9.5, 'course', -1.5);
    this.path.push([0, 4, 103, 0], [0, 10, 110, 0]);
    this.box(0, 122, W, 26, 2, 'course', 8);
    this.checkpoints.push([0, 10, 112]);
    this.sweepers.push({ x: -3.5, z: 117, y: 10, len: 4.2, spin: 2.2, phase: 0 });
    this.sweepers.push({ x: 3.5, z: 123, y: 10, len: 4.2, spin: -2.4, phase: 0.6 });
    this.sweepers.push({ x: 0, z: 130, y: 10, len: 6.6, spin: 1.7, phase: 2.2 });
    this.path.push([2, 10, 116, 0], [-2, 10, 123, 1], [0, 10, 130, 1], [0, 10, 136, 0]);
    // finish: the trophy
    this.box(0, 141, 18, 12, 2, 'gold', 8);
    this.disc(0, 143.5, 1.2, 11.1, 'gold', 10);
    this.spot('trophy', 0, 143.5, 11.1);
    this.points.trophy = [0, 10, 143.5];
    this.path.push([0, 10, 142.3, 0]);
    this.spot('finishArch', 0, 136, 10);
    // stands with a crowd along both sides
    for (const s of [-1, 1]) for (let z = 0; z <= 140; z += 20) this.spot('stand', s * 15, z, z > 100 ? 4 : 0, { a: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
    for (let i = 0; i < 8; i++) this.spawns.push([(i - 3.5) * 2.4, 0, -5]);
    for (const s of [-1, 1]) for (let z = 10; z < 140; z += 18) this.spot('flag', s * 7.4, z, z > 110 ? 10 : z > 72 ? 4 : 0, { c: s > 0 ? '#ff4a6a' : '#4a8cff' });
  }

  // ---------- standing and bumping ----------
  /** The ground under (x, z) for feet at y. -Infinity over the void. */
  floorAt(x: number, z: number, y: number, r = 0.2): number {
    let f = -Infinity;
    for (const b of this.boxes) {
      if (b.flag && !this.flags.has(b.flag)) continue;
      if (b.k === 'hidden') continue;
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 <= y + STEP_UP && b.y1 > f) f = b.y1;
    }
    for (const d of this.discs) {
      if (d.flag && !this.flags.has(d.flag)) continue;
      if ((x - d.x) ** 2 + (z - d.z) ** 2 < (d.r + r) ** 2 && d.y1 <= y + STEP_UP && d.y1 > f) f = d.y1;
    }
    for (const m of this.ramps) {
      if (x < m.x0 || x > m.x1 || z < m.z0 || z > m.z1) continue;
      const k = m.axis === 'z' ? (z - m.z0) / (m.z1 - m.z0) : (x - m.x0) / (m.x1 - m.x0);
      const h = m.a + (m.b - m.a) * k;
      if (h <= y + STEP_UP + 0.25 && h > f) f = h;
    }
    for (const b of this.blinks) {
      if (!blinkOn(b.group, this.t)) continue;
      if (Math.abs(x - b.x) < b.s / 2 + r && Math.abs(z - b.z) < b.s / 2 + r && b.y <= y + STEP_UP && b.y > f) f = b.y;
    }
    return f;
  }

  blocked(x: number, z: number, y: number, r = PLAYER_R) {
    for (const b of this.boxes) {
      if (b.flag && !this.flags.has(b.flag)) continue;
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 > y + STEP_UP && b.y0 < y + PLAYER_H) return true;
    }
    for (const d of this.discs) {
      if (d.flag && !this.flags.has(d.flag)) continue;
      if ((x - d.x) ** 2 + (z - d.z) ** 2 < (d.r + r) ** 2 && d.y1 > y + STEP_UP && d.y0 < y + PLAYER_H) return true;
    }
    return false;
  }

  /** Is the point inside something solid? */
  solid(x: number, y: number, z: number) {
    for (const b of this.boxes) {
      if (b.k === 'hidden' || (b.flag && !this.flags.has(b.flag))) continue;
      if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.y1) return true;
    }
    for (const d of this.discs) {
      if (d.flag && !this.flags.has(d.flag)) continue;
      if (y > d.y0 && y < d.y1 && (x - d.x) ** 2 + (z - d.z) ** 2 < d.r * d.r) return true;
    }
    return false;
  }

  /** How far along a ray until it hits something, up to max (marched, good enough for the camera and shots). */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    const stepL = 0.25;
    for (let t = stepL; t < max; t += stepL) if (this.solid(ox + dx * t, oy + dy * t, oz + dz * t)) return t - stepL;
    return max;
  }

  padAt(x: number, z: number, y: number): Pad | null {
    for (const p of this.pads) if (Math.abs(y - p.y) < 0.3 && (x - p.x) ** 2 + (z - p.z) ** 2 < p.r * p.r * 2.2) return p;
    return null;
  }

  /** A spinning hammer hitting feet at (x, y, z)? Returns a push, or null. */
  sweeperHit(x: number, y: number, z: number): [number, number] | null {
    for (const s of this.sweepers) {
      if (y > s.y + 1.15 || y < s.y - 0.5) continue;
      const a = s.phase + s.spin * this.t;
      const ex = Math.sin(a), ez = Math.cos(a);
      const px = x - s.x, pz = z - s.z;
      const along = px * ex + pz * ez;
      if (Math.abs(along) > s.len) continue;
      const side = px * ez - pz * ex;
      if (Math.abs(side) > 0.55 + PLAYER_R) continue;
      // pushed the way the arm is moving
      const dir = Math.sign(s.spin * along) || 1;
      return [ez * dir * 12, -ex * dir * 12];
    }
    return null;
  }

  checkpointFor(z: number) {
    let best = this.checkpoints[0];
    for (const c of this.checkpoints) if (z >= c[2] - 1) best = c;
    return best;
  }
}

export interface Body { x: number; y: number; z: number; vy: number; ground: boolean }

/** Moves a person: walk (mx, mz up to length 1), jump, fall, slide along walls, bounce on pads. */
export function step(w: World, b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number) {
  const dx = mx * speed * dt, dz = mz * speed * dt;
  if (dx || dz) {
    if (!w.blocked(b.x + dx, b.z + dz, b.y)) { b.x += dx; b.z += dz; }
    else if (dx && !w.blocked(b.x + dx, b.z, b.y)) b.x += dx;
    else if (dz && !w.blocked(b.x, b.z + dz, b.y)) b.z += dz;
  }
  const f = w.floorAt(b.x, b.z, b.y);
  if (b.ground) {
    const pad = w.padAt(b.x, b.z, b.y);
    if (pad) { b.vy = pad.up; b.ground = false; b.y += 0.05; return 'pad'; }
  }
  if (jump && b.ground) { b.vy = JUMP; b.ground = false; }
  if (b.ground && b.y - f < STEP_UP && b.y - f > -0.01 && b.vy <= 0) { b.y = f; b.vy = 0; return; }
  b.vy -= GRAV * dt;
  b.y += b.vy * dt;
  if (b.y <= f && b.vy <= 0) { b.y = f; b.vy = 0; b.ground = true; } else b.ground = false;
  return;
}

// Tidebound's host: the real game runs here (on the host's device, or headless in the check script). It sails the
// Second Chance, runs the ghost ships, eels, crabs, tentacles and the Drowned Lantern, the cannonballs, leaks, the
// Ring Door, the Barrel Race and the story flags. People move themselves and tell the host where they are.
import type { Character } from '../../hub/character';
import {
  ALL_PEARLS, CRAB, EEL, GHOST, GHOSTS_FOR_SORROW, LEVIATHAN, MAX_PLAYERS, NO_FLAGS, NO_UPS, PLAYER_HP, RACE_NPCS, RACE_PRIZES,
  MAP_PRICE, MAX_MAPS, RING_ANSWER, STARTER_TREASURES, TREASURES, UPGRADES, bladeDmg, cannonDmg, digCoins, digPower, hullMax, shipSpeed, type Flags, type UpId, type Ups,
} from './data';
import {
  CORAL_ANCHOR, DECK_Y, DIG_SPOTS, GATES, GATE_R, HAVEN_DOCK, LEVERS, LOGS, MARKET_DOCK, PEDESTAL, PLACES, STATIONS, TEMPLE, WORLD,
  floorAt, groundAt, hullHalf, logAt, toLocal, toWorld,
} from './world';

export { MAX_PLAYERS };
export const G = 9.8;
export const BALL_SPEED = 48;

/** 0 on the deck (ship-local x, z), 1 out in the world, 2 racing in a barrel. */
export type Mode = 0 | 1 | 2;
/** maps: the dig spots your crew holds a treasure map for. owned: treasures dug up. paint: the sail and flag flying now. */
export interface Save { coins: number; ups: Ups; flags: Flags; chests: number[]; rings: number[]; maps: number[]; owned: string[]; paint: [string, string]; dug: number }
export const freshSave = (): Save => ({ coins: 60, ups: { ...NO_UPS }, flags: { ...NO_FLAGS }, chests: [], rings: [0, 0, 0], maps: [], owned: [...STARTER_TREASURES], paint: ['sail-classic', 'flag-tide'], dug: 0 });
export function cleanSave(x: unknown): Save {
  const s = freshSave();
  if (!x || typeof x !== 'object') return s;
  const o = x as Partial<Save>;
  s.coins = Math.max(0, Math.floor(Number(o.coins) || 0));
  for (const u of UPGRADES) s.ups[u.id] = Math.max(0, Math.min(u.costs.length, Math.floor(Number(o.ups?.[u.id]) || 0)));
  for (const k of Object.keys(NO_FLAGS) as (keyof Flags)[]) {
    if (k === 'ghosts') s.flags.ghosts = Math.max(0, Math.floor(Number(o.flags?.ghosts) || 0));
    else (s.flags as unknown as Record<string, boolean>)[k] = !!o.flags?.[k];
  }
  s.chests = Array.isArray(o.chests) ? o.chests.filter((n) => Number.isInteger(n)).slice(0, 20) : [];
  s.rings = Array.isArray(o.rings) && o.rings.length === 3 ? o.rings.map((n) => ((Math.floor(Number(n)) % 6) + 6) % 6) : [0, 0, 0];
  if (Array.isArray(o.maps)) s.maps = [...new Set(o.maps.filter((n) => Number.isInteger(n) && n >= 0 && n < DIG_SPOTS.length))].slice(0, MAX_MAPS);
  if (Array.isArray(o.owned)) s.owned = [...new Set([...STARTER_TREASURES, ...o.owned.filter((id) => TREASURES.some((t) => t.id === id))])];
  const owns = (id: unknown, kind: string) => typeof id === 'string' && s.owned.includes(id) && id.startsWith(kind);
  if (Array.isArray(o.paint)) s.paint = [owns(o.paint[0], 'sail-') ? o.paint[0] : 'sail-classic', owns(o.paint[1], 'flag-') ? o.paint[1] : 'flag-tide'];
  s.dug = Math.max(0, Math.floor(Number(o.dug) || 0));
  return s;
}

export const CHESTS: { x: number; y: number; z: number; coins: number }[] = (() => {
  const g = (x: number, z: number) => ({ x, y: groundAt(x, z), z });
  const m = PLACES.market;
  return [
    { ...g(-12, -14), coins: 60 },
    { ...g(PLACES.coral.x + 6, PLACES.coral.z + 47), coins: 50 },
    { x: TEMPLE.x + 3.5, y: TEMPLE.floor, z: TEMPLE.z - 25, coins: 120 },
    { x: TEMPLE.x + 26, y: TEMPLE.floor - 1.5, z: TEMPLE.z - 12, coins: 80 },
    { ...g(-472, 186), coins: 100 },
    { x: m.x + Math.cos(0.3 + Math.PI) * 24, y: 0.9, z: m.z + Math.sin(0.3 + Math.PI) * 24, coins: 70 },
  ];
})();

export type ToHost =
  | { t: 'hi'; name: string; look: Character; save?: Save }
  | { t: 'p'; m: Mode; x: number; y: number; z: number; yaw: number; pitch: number; sw: number; an: number }
  | { t: 'st'; s: number }
  | { t: 'helm'; turn: number; sail: number }
  | { t: 'aim'; yaw: number; pitch: number }
  | { t: 'fire' }
  | { t: 'broad'; side: number }
  | { t: 'atk'; x: number; y: number; z: number; yaw: number }
  | { t: 'act'; k: 'lever' | 'pearl' | 'chest' | 'repair' | 'talk' | 'race' | 'buy' | 'sell' | 'gate' | 'dmg' | 'grab' | 'dig' | 'buymap' | 'paint'; i?: number; s?: string; n?: number };

export interface RaceState { ph: 'off' | 'count' | 'go' | 'results'; t0: number; ng: Record<number, number>; order: string[] }
export interface StateMsg {
  t: 'state'; flags: Flags; coins: number; ups: Ups; rings: number[]; chests: number[]; race: RaceState; boss: boolean; day0: number; drops: number[];
  maps: number[]; owned: string[]; paint: [string, string]; digs: Record<number, number>;
}
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'roster'; ps: [number, string, Character][] }
  | StateMsg
  | { t: 's'; time: number; ps: number[]; sh: number[]; lk: number[]; es: number[]; pr: number[]; cn: number[]; rc: number[] }
  | { t: 'fx'; k: string; x: number; y: number; z: number; n?: number; c?: number }
  | { t: 'msg'; text: string }
  | { t: 'say'; lines: string }
  | { t: 'story'; id: string }
  | { t: 'found'; id: string; coins: number; by: string }
  | { t: 'tp'; m: Mode; x: number; y: number; z: number; yaw?: number }
  | { t: 'hp'; hp: number; dead: boolean };

export const PS = 12, ES = 8, PR = 4;
export const EK = { ghost: 0, eel: 1, crab: 2, tentacle: 3, leviathan: 4 } as const;

export interface P {
  id: number; name: string; look: Character; mode: Mode; x: number; y: number; z: number; yaw: number; pitch: number;
  hp: number; station: number; swing: number; dead: boolean; deadUntil: number; anim: number; aimYaw: number; aimPitch: number;
}
interface E { id: number; kind: number; x: number; y: number; z: number; yaw: number; hp: number; max: number; cd: number; st: number; t: number; vx: number; vy: number; vz: number; area: string }
interface Ball { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; dmg: number; life: number }
interface Leak { id: number; lx: number; lz: number; fix: number }
interface Npc { name: string; speed: number; x: number; z: number; yaw: number; ng: number; done: boolean; slow: number; wob: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class Host {
  out: { to: number; m: ToFriend }[] = [];
  ps = new Map<number, P>();
  save: Save;
  ship = { x: HAVEN_DOCK.ship.x, z: HAVEN_DOCK.ship.z, h: HAVEN_DOCK.ship.h, speed: 0, turn: 0, sail: 0, hull: 300, helmT: 0, broad: [0, 0] as number[], dock: 'haven', sinking: 0 };
  leaks: Leak[] = [];
  es: E[] = [];
  balls: Ball[] = [];
  cannonCd = [0, 0, 0, 0];
  race: RaceState = { ph: 'off', t0: 0, ng: {}, order: [] };
  npcs: Npc[] = [];
  boss = { on: false, phase: 0, nextTent: 4, nextFire: 6, adds: false };
  drops: number[] = []; // a floating pearl: [x, z] when the Pearl of Sorrow is waiting to be picked up
  day0: number;
  private nextId = 1;
  private nextE = 1;
  private nextLeak = 1;
  private clock = 0;
  private spawnT: Record<string, number> = {};
  private said = new Set<string>();
  private roamT = 60;
  private stateDirty = true;
  private stateT = 0;
  private raceEnd = 0;
  private bossRest = 0;
  /** how far each X has been dug, 0 to 1 */
  private digs: Record<number, number> = {};

  constructor(save?: Save) {
    this.save = save ? cleanSave(save) : freshSave();
    this.ship.hull = hullMax(this.save.ups);
    const d = this.dockSpot();
    Object.assign(this.ship, { x: d.x, z: d.z, h: d.h });
    this.day0 = -Math.random() * 120;
  }

  now() { return this.clock; }
  humans() { return this.ps.size; }

  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  private all(m: ToFriend) { this.out.push({ to: -1, m }); }
  private fx(k: string, x: number, y: number, z: number, n?: number, c?: number) { this.all({ t: 'fx', k, x, y, z, n, c }); }
  private msg(text: string) { this.all({ t: 'msg', text }); }
  private say(lines: string, once = false) {
    if (once) { if (this.said.has(lines)) return; this.said.add(lines); }
    this.all({ t: 'say', lines });
  }
  dirty() { this.stateDirty = true; }

  private dockSpot() {
    const d = this.ship.dock === 'market' ? MARKET_DOCK.ship : this.ship.dock === 'coral' ? CORAL_ANCHOR.ship : HAVEN_DOCK.ship;
    return d;
  }

  join(name: string, look: Character): number {
    const id = this.nextId++;
    const spot = this.deckSpot();
    this.ps.set(id, { id, name: name.slice(0, 14) || 'Sailor', look, mode: 0, x: spot[0], y: DECK_Y, z: spot[1], yaw: 0, pitch: 0, hp: PLAYER_HP, station: -1, swing: 0, dead: false, deadUntil: 0, anim: 0, aimYaw: 0, aimPitch: 0.1 });
    this.send(id, { t: 'welcome', id });
    this.send(id, { t: 'tp', m: 0, x: spot[0], y: DECK_Y, z: spot[1], yaw: 0 });
    this.roster();
    this.dirty();
    return id;
  }

  leave(id: number) {
    this.ps.delete(id);
    delete this.race.ng[id];
    this.roster();
  }

  private roster() { this.all({ t: 'roster', ps: [...this.ps.values()].map((p) => [p.id, p.name, p.look]) }); }

  private deckSpot(): [number, number] { return [rnd(-2, 2), rnd(-3, 6)]; }

  /** Where a player is in the world. */
  worldOf(p: P): [number, number, number] {
    if (p.mode === 0) { const [x, z] = toWorld(this.ship.x, this.ship.z, this.ship.h, p.x, p.z); return [x, p.y, z]; }
    return [p.x, p.y, p.z];
  }

  stationOf(s: number) { for (const p of this.ps.values()) if (p.station === s && p.mode === 0 && !p.dead) return p; return null; }

  // ---------- messages ----------
  handle(id: number, m: ToHost) {
    const p = this.ps.get(id);
    if (!p) return;
    switch (m.t) {
      case 'p':
        if (p.dead) return;
        if ((m.m === 0 || m.m === 1 || m.m === 2) && [m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite)) {
          if (this.race.ph !== 'off' && p.mode === 2 && m.m !== 2 && this.race.ng[id] !== undefined) return; // racing: wait for the host's teleport
          p.mode = m.m; p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch; p.swing = m.sw | 0; p.anim = m.an | 0;
          if (p.mode !== 0 && p.station >= 0) p.station = -1;
        }
        break;
      case 'st': {
        const s = m.s | 0;
        if (s < 0) { p.station = -1; break; }
        if (s >= STATIONS.length || p.mode !== 0 || p.dead) break;
        const other = this.stationOf(s);
        if (other && other !== p) { this.send(id, { t: 'msg', text: `${other.name} is using that.` }); break; }
        p.station = s;
        if (s === 0) this.ship.helmT = 0;
        break;
      }
      case 'helm':
        if (p.station !== 0) break;
        this.ship.turn = Math.max(-1, Math.min(1, Number(m.turn) || 0));
        this.ship.sail = Math.max(0, Math.min(3, Math.round(Number(m.sail) || 0)));
        this.ship.helmT = 0;
        break;
      case 'aim':
        p.aimYaw = Math.max(-0.75, Math.min(0.75, Number(m.yaw) || 0));
        p.aimPitch = Math.max(-0.05, Math.min(0.5, Number(m.pitch) || 0));
        break;
      case 'fire': {
        const s = p.station;
        if (s < 1 || s > 4 || this.cannonCd[s - 1] > 0) break;
        this.cannonCd[s - 1] = 2.2;
        this.fireCannon(s, p.aimYaw, p.aimPitch, 1);
        break;
      }
      case 'broad': {
        if (p.station !== 0) break;
        const side = m.side > 0 ? 1 : -1, k = side > 0 ? 0 : 1;
        if (this.ship.broad[k] > 0) break;
        this.ship.broad[k] = 4.5;
        for (const st of STATIONS) if (st.side === side) this.fireCannon(st.id, rnd(-0.06, 0.06), 0.1 + rnd(-0.02, 0.04), 0.75);
        break;
      }
      case 'atk': this.melee(p, m); break;
      case 'act': this.act(p, m); break;
    }
  }

  private act(p: P, m: Extract<ToHost, { t: 'act' }>) {
    const f = this.save.flags;
    const i = m.i ?? -1;
    const [wx, wy, wz] = this.worldOf(p);
    switch (m.k) {
      case 'talk':
        if (m.s === 'bram' && !f.talked) { f.talked = true; this.giveMap(null); this.dirty(); }
        break;
      case 'lever': {
        if (f.door || i < 0 || i > 2) break;
        const L = LEVERS[i];
        if (Math.hypot(wx - L.x, wz - L.z) > 4) break;
        this.save.rings[i] = (this.save.rings[i] + 1) % 6;
        this.fx('ring', L.x, L.y, L.z, i);
        if (this.save.rings.every((r, k) => r === RING_ANSWER[k])) {
          f.door = true;
          this.fx('door', TEMPLE.x, TEMPLE.floor, TEMPLE.z - 14.5);
          this.say('door');
        }
        this.dirty();
        break;
      }
      case 'pearl':
        if (!f.door || f.courage || Math.hypot(wx - PEDESTAL.x, wz - PEDESTAL.z) > 4) break;
        f.courage = true;
        this.fx('pearl', PEDESTAL.x, PEDESTAL.y + 1.5, PEDESTAL.z, 0);
        this.all({ t: 'story', id: 'temple' });
        this.dirty();
        break;
      case 'grab': {
        if (!this.drops.length) break;
        if (Math.hypot(wx - this.drops[0], wz - this.drops[1]) > 5) break;
        this.takeSorrow();
        break;
      }
      case 'chest': {
        const c = CHESTS[i];
        if (!c || this.save.chests.includes(i) || Math.hypot(wx - c.x, wz - c.z) > 4) break;
        this.save.chests.push(i);
        this.save.coins += c.coins;
        this.fx('chest', c.x, c.y, c.z, c.coins);
        this.msg(`${p.name} found a treasure chest: +${c.coins} coins!`);
        this.giveMap('There was a treasure map inside!');
        this.dirty();
        break;
      }
      case 'repair': {
        const l = this.leaks.find((k) => k.id === i);
        if (!l || p.mode !== 0 || Math.hypot(p.x - l.lx, p.z - l.lz) > 2.5) break;
        l.fix += 0.14;
        if (l.fix >= 1) {
          this.leaks = this.leaks.filter((k) => k !== l);
          this.ship.hull = Math.min(hullMax(this.save.ups), this.ship.hull + 6);
          const [x, z] = toWorld(this.ship.x, this.ship.z, this.ship.h, l.lx, l.lz);
          this.fx('fixed', x, DECK_Y, z);
        }
        break;
      }
      case 'race': this.startRace(p); break;
      case 'gate': this.gate(p, i); break;
      case 'buy': {
        const u = UPGRADES.find((x) => x.id === m.s);
        if (!u) break;
        const lv = this.save.ups[u.id as UpId], cost = u.costs[lv];
        if (cost === undefined || this.save.coins < cost) break;
        this.save.coins -= cost;
        this.save.ups[u.id as UpId] = lv + 1;
        if (u.id === 'hull') this.ship.hull += 100;
        this.msg(`${p.name} bought ${u.name} (level ${lv + 1})`);
        this.dirty();
        break;
      }
      case 'sell': {
        const n = Math.max(0, Math.min(5000, Math.floor(Number(m.n) || 0)));
        if (!n) break;
        this.save.coins += n;
        this.dirty();
        break;
      }
      case 'dmg': this.hurt(p, Math.max(0, Math.min(30, Number(m.n) || 0))); break;
      case 'buymap': {
        if (this.save.coins < MAP_PRICE || this.save.maps.length >= MAX_MAPS) break;
        if (this.giveMap(`${p.name} bought a treasure map!`)) { this.save.coins -= MAP_PRICE; this.dirty(); }
        break;
      }
      case 'dig': this.dig(p, i); break;
      case 'paint': {
        const t = TREASURES.find((x) => x.id === m.s);
        if (!t || !this.save.owned.includes(t.id) || t.kind === 'keep') break;
        this.save.paint[t.kind === 'sail' ? 0 : 1] = t.id;
        this.msg(`${p.name} hoisted the ${t.name} ${t.kind}!`);
        this.dirty();
        break;
      }
    }
  }

  // ---------- buried treasure ----------
  /** A new treasure map for a spot nobody holds yet. Returns false when the crew can't carry more. */
  private giveMap(note: string | null) {
    const sv = this.save;
    if (sv.maps.length >= MAX_MAPS) { if (note) this.msg('Your map case is full: dig up a treasure first!'); return false; }
    const free = DIG_SPOTS.map((_, k) => k).filter((k) => !sv.maps.includes(k));
    if (!free.length) return false;
    // prefer spots on islands you're close to, so the first maps don't send you far away
    const near = free.filter((k) => Math.hypot(DIG_SPOTS[k].x - this.ship.x, DIG_SPOTS[k].z - this.ship.z) < 160);
    const pool = near.length && Math.random() < 0.6 ? near : free;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    sv.maps.push(pick);
    if (note) this.msg(`${note} 🗺️ X marks the spot on ${DIG_SPOTS[pick].place === 'coral' ? 'Coral Reach' : 'Haven Rock'}.`);
    this.dirty();
    return true;
  }

  private dig(p: P, i: number) {
    const sv = this.save, d = DIG_SPOTS[i];
    if (!d || !sv.maps.includes(i) || p.mode !== 1 || p.dead) return;
    if (Math.hypot(p.x - d.x, p.z - d.z) > 3 || Math.abs(p.y - d.y) > 2.5) return;
    // everyone digging at the same X adds their shovel, so the crew digs faster together
    this.digs[i] = (this.digs[i] ?? 0) + digPower(sv.ups);
    this.fx('dig', d.x, d.y, d.z);
    if (this.digs[i] < 1) { this.dirty(); return; }
    delete this.digs[i];
    sv.maps = sv.maps.filter((k) => k !== i);
    sv.dug++;
    const left = TREASURES.filter((t) => !sv.owned.includes(t.id));
    const t = left.length ? left[Math.floor(Math.random() * left.length)] : null;
    const coins = digCoins(sv.ups) + Math.floor(Math.random() * 40) + (t ? 0 : 80);
    sv.coins += coins;
    if (t) sv.owned.push(t.id);
    this.fx('chest', d.x, d.y, d.z, coins);
    this.all({ t: 'found', id: t?.id ?? '', coins, by: p.name });
    // every third treasure has another map tucked inside
    if (sv.dug % 3 === 0) this.giveMap('A second map was tucked inside the chest!');
    this.dirty();
  }
  // ---------- fighting ----------
  private fireCannon(s: number, aimYaw: number, aimPitch: number, power: number) {
    const st = STATIONS[s], side = st.side ?? 1;
    const cp = Math.cos(aimPitch);
    const lx = side * Math.cos(aimYaw) * cp, lz = Math.sin(aimYaw) * cp, ly = Math.sin(aimPitch);
    const c = Math.cos(this.ship.h), sn = Math.sin(this.ship.h);
    const dx = lx * c + lz * sn, dz = -lx * sn + lz * c;
    const [mx, mz] = toWorld(this.ship.x, this.ship.z, this.ship.h, st.x + side * 1.3, st.z);
    const sv = this.ship.speed;
    this.balls.push({
      kind: 0, x: mx, y: DECK_Y + 0.8, z: mz,
      vx: dx * BALL_SPEED + Math.sin(this.ship.h) * sv, vy: ly * BALL_SPEED + 2, vz: dz * BALL_SPEED + Math.cos(this.ship.h) * sv,
      dmg: cannonDmg(this.save.ups) * power, life: 8,
    });
    this.fx('cannon', mx, DECK_Y + 0.8, mz, s);
  }

  private melee(p: P, m: Extract<ToHost, { t: 'atk' }>) {
    if (p.dead) return;
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    for (const e of this.es) {
      if (e.kind !== EK.eel && e.kind !== EK.crab && e.kind !== EK.tentacle) continue;
      const dx = e.x - m.x, dz = e.z - m.z, dy = e.kind === EK.tentacle ? 0 : e.y - m.y;
      const d = Math.hypot(dx, dy, dz);
      const reach = e.kind === EK.tentacle ? 4.5 : 2.9;
      if (d > reach || (d > 0.8 && (dx * fx + dz * fz) / d < 0.15)) continue;
      this.damage(e, bladeDmg(this.save.ups));
      if (e.kind !== EK.tentacle) { e.vx += fx * 6; e.vz += fz * 6; }
    }
  }

  private damage(e: E, n: number) {
    if (e.hp <= 0) return;
    e.hp -= n;
    this.fx('hit', e.x, e.y + (e.kind === EK.ghost ? 4 : e.kind === EK.tentacle ? 8 : 0.6), e.z, Math.round(n));
    if (e.hp > 0) return;
    if (e.kind === EK.leviathan) { this.bossDown(e); return; }
    const coins = e.kind === EK.ghost ? GHOST.coins : e.kind === EK.crab ? CRAB.coins : e.kind === EK.eel ? EEL.coins : 8;
    this.save.coins += coins;
    this.fx(e.kind === EK.ghost ? 'sink' : 'ko', e.x, e.y, e.z, coins, e.kind);
    if (e.kind === EK.ghost && (this.save.flags.ghosts === 0 || Math.random() < 0.4)) this.giveMap('A treasure map floats up from the wreck!');
    if (e.kind === EK.ghost && e.area === 'grey' && !this.save.flags.sorrow) {
      this.save.flags.ghosts++;
      if (this.save.flags.ghosts >= GHOSTS_FOR_SORROW && !this.drops.length) {
        this.drops = [e.x, e.z];
        this.msg('Something glows where the ghost ship sank… sail over to it!');
      }
    }
    this.dirty();
  }

  private takeSorrow() {
    if (this.save.flags.sorrow) return;
    this.save.flags.sorrow = true;
    this.fx('pearl', this.drops[0], 1.5, this.drops[1], 2);
    this.drops = [];
    this.say('ghost');
    for (const e of this.es) if (e.kind === EK.ghost && e.area === 'grey') e.hp = 0;
    this.es = this.es.filter((e) => e.hp > 0);
    this.dirty();
  }

  private hurt(p: P, n: number) {
    if (p.dead || n <= 0) return;
    p.hp = Math.max(0, p.hp - n);
    if (p.hp <= 0) {
      p.dead = true; p.deadUntil = this.clock + 3; p.station = -1;
      const [x, y, z] = this.worldOf(p);
      this.fx('down', x, y, z, 0, p.id);
    }
    this.send(p.id, { t: 'hp', hp: p.hp, dead: p.dead });
  }

  private shipHit(n: number, wx: number, wz: number, leakChance = 0.6) {
    const s = this.ship;
    if (s.sinking) return;
    s.hull = Math.max(0, s.hull - n);
    const [lx, lz] = toLocal(s.x, s.z, s.h, wx, wz);
    if (Math.random() < leakChance * 0.75 && this.leaks.length < 6) {
      const z = Math.max(-8, Math.min(9, lz + rnd(-2, 2)));
      const hw = hullHalf(z) - 0.9;
      this.leaks.push({ id: this.nextLeak++, lx: Math.max(-hw, Math.min(hw, lx + rnd(-1, 1))), lz: z, fix: 0 });
    }
    for (const p of this.ps.values()) {
      if (p.mode !== 0 || p.dead) continue;
      if (Math.hypot(p.x - lx, p.z - lz) < 3.2) this.hurt(p, 18);
    }
    this.fx('shiphit', wx, DECK_Y + 1, wz, n);
    if (s.hull <= 0) this.sink();
  }

  private sink() {
    const s = this.ship;
    s.sinking = 4;
    this.msg('The Second Chance is going down! Hold on…');
    this.fx('shipsink', s.x, 0, s.z);
  }

  private afterSink() {
    const s = this.ship;
    s.sinking = 0;
    const d = this.dockSpot();
    Object.assign(s, { x: d.x, z: d.z, h: d.h, speed: 0, sail: 0, turn: 0, hull: hullMax(this.save.ups) });
    this.leaks = [];
    this.balls = [];
    this.save.coins = Math.floor(this.save.coins * 0.85);
    this.es = this.es.filter((e) => e.kind !== EK.ghost && e.kind !== EK.tentacle && e.kind !== EK.leviathan);
    this.boss.on = false;
    this.endRace(true);
    for (const p of this.ps.values()) {
      const [x, z] = this.deckSpot();
      p.mode = 0; p.x = x; p.z = z; p.y = DECK_Y; p.hp = PLAYER_HP; p.dead = false; p.station = -1;
      this.send(p.id, { t: 'tp', m: 0, x, y: DECK_Y, z, yaw: 0 });
      this.send(p.id, { t: 'hp', hp: p.hp, dead: false });
    }
    this.msg('Bram patched her up back at the dock. You lost a few coins.');
    this.dirty();
  }

  // ---------- the race ----------
  private startRace(p: P) {
    if (this.race.ph !== 'off') { this.send(p.id, { t: 'msg', text: 'A race is already on!' }); return; }
    const m = PLACES.market;
    if (Math.hypot(this.ship.x - m.x, this.ship.z - m.z) > 170) { this.send(p.id, { t: 'msg', text: 'Bring the ship to the Raft Market first.' }); return; }
    this.race = { ph: 'count', t0: this.clock + 5, ng: {}, order: [] };
    const nNpc = Math.max(0, Math.min(3, 6 - this.ps.size));
    const starts: [number, number][] = [];
    const g0 = GATES[0];
    for (let k = 0; k < this.ps.size + nNpc; k++) {
      const row = Math.floor(k / 4), col = k % 4;
      const back = 6 + row * 4;
      starts.push([g0.x - 4.5 + col * 3, g0.z - back]);
    }
    let k = 0;
    for (const q of this.ps.values()) {
      const [x, z] = starts[k++];
      this.race.ng[q.id] = 1;
      q.mode = 2; q.x = x; q.z = z; q.y = 0; q.station = -1;
      if (q.dead) { q.dead = false; q.hp = PLAYER_HP; this.send(q.id, { t: 'hp', hp: q.hp, dead: false }); }
      this.send(q.id, { t: 'tp', m: 2, x, y: 0, z, yaw: 0 });
    }
    this.npcs = RACE_NPCS.slice(0, nNpc).map((n) => { const [x, z] = starts[k++]; return { ...n, x, z, yaw: 0, ng: 1, done: false, slow: 0, wob: Math.random() * 10 }; });
    this.msg('The Barrel Race is starting! Paddle through every gate in order.');
    this.dirty();
  }

  private gate(p: P, i: number) {
    const r = this.race;
    if (r.ph !== 'go' || r.ng[p.id] === undefined || r.ng[p.id] > GATES.length) return;
    const want = r.ng[p.id] % GATES.length;
    if (i !== want) return;
    const g = GATES[want];
    if (Math.hypot(p.x - g.x, p.z - g.z) > GATE_R + 5) return;
    r.ng[p.id]++;
    if (r.ng[p.id] > GATES.length) this.finish(p.name, p.id);
    this.dirty();
  }

  private finish(name: string, id: number) {
    const r = this.race;
    r.order.push(name);
    const place = r.order.length;
    if (!this.raceEnd) this.raceEnd = this.clock + 90;
    if (id >= 0) {
      const prize = RACE_PRIZES[place - 1] ?? 20;
      this.save.coins += prize;
      this.msg(`${name} finished ${['1st', '2nd', '3rd'][place - 1] ?? `${place}th`}! +${prize} coins`);
      if (place <= 3 && !this.save.flags.joy) {
        this.save.flags.joy = true;
        this.fx('pearl', PLACES.market.x, 3, PLACES.market.z, 1);
        this.say('pipWon');
      }
    } else this.msg(`${name} finished ${['1st', '2nd', '3rd'][place - 1] ?? `${place}th`}.`);
    this.dirty();
  }

  private endRace(quiet = false) {
    if (this.race.ph === 'off') return;
    const m = PLACES.market;
    for (const p of this.ps.values()) {
      if (this.race.ng[p.id] === undefined) continue;
      if (quiet) continue;
      const a = Math.random() * Math.PI * 2, r = rnd(2, 7);
      p.mode = 1; p.x = m.x + Math.cos(a) * r; p.z = m.z + Math.sin(a) * r; p.y = 0.9;
      this.send(p.id, { t: 'tp', m: 1, x: p.x, y: 0.9, z: p.z });
    }
    this.race = { ph: 'off', t0: 0, ng: {}, order: [] };
    this.npcs = [];
    this.raceEnd = 0;
    this.dirty();
  }

  private tickRace(dt: number) {
    const r = this.race;
    if (r.ph === 'off') return;
    if (r.ph === 'count' && this.clock >= r.t0) { r.ph = 'go'; this.dirty(); }
    if (r.ph === 'go') {
      for (const n of this.npcs) {
        if (n.done) continue;
        const g = GATES[n.ng % GATES.length];
        // aim a little inside the gate, wobbling, like a real paddler
        const want = Math.atan2(g.x - n.x, g.z - n.z) + Math.sin(this.clock * 0.7 + n.wob) * 0.12;
        n.yaw += Math.max(-2 * dt, Math.min(2 * dt, angDiff(want, n.yaw)));
        n.slow = Math.max(0, n.slow - dt);
        const sp = n.speed * (n.slow > 0 ? 0.35 : 1) * (0.92 + 0.08 * Math.sin(this.clock * 1.3 + n.wob));
        n.x += Math.sin(n.yaw) * sp * dt; n.z += Math.cos(n.yaw) * sp * dt;
        for (let i = 0; i < LOGS; i++) if (logHit(n.x, n.z, logAt(i, this.clock)) && n.slow <= 0 && Math.random() < 0.6) n.slow = 1.2;
        if (Math.hypot(g.x - n.x, g.z - n.z) < GATE_R - 1) {
          n.ng++;
          if (n.ng > GATES.length) { n.done = true; this.finish(n.name, -1); }
        }
      }
      const humans = [...this.ps.values()].filter((p) => r.ng[p.id] !== undefined);
      const allDone = humans.every((p) => r.ng[p.id] > GATES.length);
      if (allDone || (this.raceEnd && this.clock > this.raceEnd) || this.clock > r.t0 + 240) {
        r.ph = 'results'; this.raceEnd = this.clock + 6; this.dirty();
      }
    } else if (r.ph === 'results' && this.clock > this.raceEnd) this.endRace();
  }

  // ---------- enemies ----------
  private spawn(kind: number, x: number, y: number, z: number, hp: number, area: string): E {
    const e: E = { id: this.nextE++, kind, x, y, z, yaw: Math.random() * 6.28, hp, max: hp, cd: rnd(1, 3), st: 0, t: 0, vx: 0, vy: 0, vz: 0, area };
    this.es.push(e);
    return e;
  }

  private count(kind: number, area: string) { let n = 0; for (const e of this.es) if (e.kind === kind && e.area === area) n++; return n; }

  private spawnGhost(area: string, near: { x: number; z: number }, dist: number) {
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2;
      const x = near.x + Math.cos(a) * dist, z = near.z + Math.sin(a) * dist;
      if (Math.abs(x) > WORLD - 40 || Math.abs(z) > WORLD - 40 || groundAt(x, z) > -6) continue;
      const e = this.spawn(EK.ghost, x, 0, z, GHOST.hp * (1 + 0.2 * (this.ps.size - 1)), area);
      e.yaw = Math.atan2(this.ship.x - x, this.ship.z - z);
      this.fx('ghostrise', x, 0, z);
      return;
    }
  }

  private spawner(dt: number) {
    const f = this.save.flags, s = this.ship;
    const players = [...this.ps.values()].filter((p) => !p.dead).map((p) => this.worldOf(p));
    const tick = (key: string, every: number) => { this.spawnT[key] = (this.spawnT[key] ?? 0) - dt; if (this.spawnT[key] > 0) return false; this.spawnT[key] = every; return true; };
    // ghost ships at the Grey Shallows (until the Pearl of Sorrow is found)
    const grey = PLACES.grey;
    if (!f.sorrow && !this.drops.length && Math.hypot(s.x - grey.x, s.z - grey.z) < 240 && this.count(EK.ghost, 'grey') < 2 && tick('grey', 7)) this.spawnGhost('grey', s, rnd(120, 150));
    // later, ghost ships roam the open sea
    if (f.sorrow && !this.boss.on) {
      this.roamT -= dt;
      const safe = Math.hypot(s.x - PLACES.haven.x, s.z - PLACES.haven.z) > 170 && Math.hypot(s.x - PLACES.market.x, s.z - PLACES.market.z) > 170;
      if (this.roamT <= 0 && safe && this.count(EK.ghost, 'sea') < 2) { this.roamT = rnd(70, 110); this.spawnGhost('sea', s, 170); }
    }
    // crabs on Coral Reach and the Grey Shallows
    for (const area of ['coral', 'grey'] as const) {
      const c = PLACES[area];
      const close = players.filter(([x, y, z]) => y > -0.5 && Math.hypot(x - c.x, z - c.z) < 90);
      if (!close.length || this.count(EK.crab, area) >= 4 || !tick(`crab-${area}`, 6)) continue;
      for (let tries = 0; tries < 10; tries++) {
        const a = Math.random() * Math.PI * 2, r = area === 'coral' ? rnd(42, 52) : rnd(5, 28);
        const ox = area === 'grey' ? -440 : c.x, oz = area === 'grey' ? 150 : c.z;
        const x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r, y = groundAt(x, z);
        if (y < 0.3 || y > 6) continue;
        if (close.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 12)) continue;
        this.spawn(EK.crab, x, y, z, CRAB.hp, area);
        break;
      }
    }
    // eels around the temple
    const t = TEMPLE;
    const divers = players.filter(([x, y, z]) => y < -2 && Math.hypot(x - t.x, z - t.z) < 50);
    if (divers.length && this.count(EK.eel, 'temple') < 3 + Math.min(3, divers.length) && tick('eel', 5)) {
      const a = Math.random() * Math.PI * 2, r = rnd(18, 30);
      this.spawn(EK.eel, t.x + Math.cos(a) * r, t.floor + rnd(2, 8), t.z + Math.sin(a) * r, EEL.hp, 'temple');
    }
    // nobody near: clear far-away critters
    this.es = this.es.filter((e) => {
      if (e.kind !== EK.crab && e.kind !== EK.eel) return true;
      return players.some(([x, , z]) => Math.hypot(x - e.x, z - e.z) < 120);
    });
  }

  private nearestPlayer(x: number, y: number, z: number, max: number, ok: (w: [number, number, number], p: P) => boolean) {
    let best: P | null = null, bd = max, bw: [number, number, number] = [0, 0, 0];
    for (const p of this.ps.values()) {
      if (p.dead) continue;
      const w = this.worldOf(p);
      if (!ok(w, p)) continue;
      const d = Math.hypot(w[0] - x, w[1] - y, w[2] - z);
      if (d < bd) { bd = d; best = p; bw = w; }
    }
    return best ? { p: best, w: bw, d: bd } : null;
  }

  private tickEnemies(dt: number) {
    const s = this.ship;
    for (const e of this.es) {
      e.t += dt;
      e.cd -= dt;
      if (e.kind === EK.ghost) {
        const dx = s.x - e.x, dz = s.z - e.z, d = Math.hypot(dx, dz);
        const toShip = Math.atan2(dx, dz);
        let want = d > 70 ? toShip : toShip + Math.PI / 2 * (e.id % 2 ? 1 : -1) * (d < 35 ? 1.4 : 1);
        // steer around rocks
        const ax = e.x + Math.sin(e.yaw) * 22, az = e.z + Math.cos(e.yaw) * 22;
        if (groundAt(ax, az) > -5) want = e.yaw + 1.2;
        e.yaw += Math.max(-0.55 * dt, Math.min(0.55 * dt, angDiff(want, e.yaw)));
        const sp = GHOST.speed * (e.hp > 0 ? 1 : 0);
        e.x += Math.sin(e.yaw) * sp * dt; e.z += Math.cos(e.yaw) * sp * dt;
        // fire a broadside when the ship is off to one side and in range
        const side = angDiff(toShip, e.yaw);
        if (Math.abs(Math.abs(side) - Math.PI / 2) < 0.55 && d < GHOST.range && e.cd <= 0 && !s.sinking) {
          e.cd = GHOST.reload + rnd(0, 1.5);
          this.enemyShot(e.x, 3, e.z, 1, GHOST.dmg, 40, 6);
          this.fx('gcannon', e.x, 3, e.z);
        }
        if (d > 420) e.hp = -1; // lost us
      } else if (e.kind === EK.eel) {
        const t = this.nearestPlayer(e.x, e.y, e.z, 30, (w) => w[1] < -1.2);
        let tx: number, ty: number, tz: number;
        if (t && e.st <= 0) { tx = t.w[0]; ty = t.w[1] + 0.8; tz = t.w[2]; }
        else { const a = e.t * 0.6 + e.id; tx = TEMPLE.x + Math.cos(a) * 20; ty = TEMPLE.floor + 5; tz = TEMPLE.z + Math.sin(a) * 20; }
        e.st -= dt;
        const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z, d = Math.hypot(dx, dy, dz) || 1;
        const sp = e.st > 0 ? -4 : 6;
        e.vx += (dx / d * sp - e.vx) * Math.min(1, dt * 3); e.vy += (dy / d * sp - e.vy) * Math.min(1, dt * 3); e.vz += (dz / d * sp - e.vz) * Math.min(1, dt * 3);
        e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        e.y = Math.max(floorAt(e.x, e.z, e.y, this.save.flags.door) + 0.6, Math.min(-1.2, e.y));
        e.yaw = Math.atan2(e.vx, e.vz);
        if (t && t.d < 1.6 && e.cd <= 0) { e.cd = 1.6; e.st = 1.5; this.hurt(t.p, EEL.dmg); this.fx('bite', e.x, e.y, e.z); }
      } else if (e.kind === EK.crab) {
        const t = this.nearestPlayer(e.x, e.y, e.z, 22, (w) => w[1] > -0.6);
        e.vx *= Math.max(0, 1 - dt * 5); e.vz *= Math.max(0, 1 - dt * 5);
        let mx = e.vx, mz = e.vz;
        if (t) {
          const dx = t.w[0] - e.x, dz = t.w[2] - e.z, d = Math.hypot(dx, dz) || 1;
          if (d > 1.1) { mx += (dx / d) * 3.2; mz += (dz / d) * 3.2; }
          e.yaw = Math.atan2(dx, dz);
          if (d < 1.5 && e.cd <= 0) { e.cd = 1.3; this.hurt(t.p, CRAB.dmg); this.fx('pinch', e.x, e.y, e.z); }
        }
        const nx = e.x + mx * dt, nz = e.z + mz * dt, ny = groundAt(nx, nz);
        if (ny > 0.1) { e.x = nx; e.z = nz; e.y = ny; }
      } else if (e.kind === EK.tentacle) {
        if (e.st === 0 && e.t > 1.5) e.st = 1;
        if (e.st === 1 && e.t > 7.5) {
          e.st = 2; e.t = 0;
          const d = Math.hypot(s.x - e.x, s.z - e.z);
          if (d < 28) {
            this.shipHit(30, s.x + (e.x - s.x) * 0.3, s.z + (e.z - s.z) * 0.3, 1);
            for (const p of this.ps.values()) if (p.mode === 0) this.hurt(p, 8);
            this.fx('slam', e.x, 0, e.z);
          }
        }
        if (e.st === 2 && e.t > 1.2) e.hp = -1;
      } else if (e.kind === EK.leviathan) {
        const want = Math.atan2(s.x - e.x, s.z - e.z);
        e.yaw += Math.max(-0.25 * dt, Math.min(0.25 * dt, angDiff(want, e.yaw)));
        if (e.st === 9) { e.y -= dt * 4; if (e.y < -40) e.st = 10; }
        else e.y = Math.min(0, e.y + dt * 6);
      }
    }
    this.es = this.es.filter((e) => e.hp > 0 || (e.kind === EK.leviathan && e.st === 9));
  }

  /** An enemy cannonball (or ghostfire) aimed to land on the ship. */
  private enemyShot(x: number, y: number, z: number, kind: number, dmg: number, speed: number, spread: number) {
    const s = this.ship;
    const d = Math.hypot(s.x - x, s.z - z);
    const T = Math.max(0.6, d / speed);
    const tx = s.x + Math.sin(s.h) * s.speed * T + rnd(-spread, spread), tz = s.z + Math.cos(s.h) * s.speed * T + rnd(-spread, spread);
    const g = kind === 2 ? 4 : G;
    const vy = ((DECK_Y + 1 - y) + 0.5 * g * T * T) / T;
    this.balls.push({ kind, x, y, z, vx: (tx - x) / T, vy, vz: (tz - z) / T, dmg, life: T + 3 });
  }

  private tickBalls(dt: number) {
    const s = this.ship;
    const keep: Ball[] = [];
    for (const b of this.balls) {
      b.life -= dt;
      b.vy -= (b.kind === 2 ? 4 : G) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      let hit = false;
      if (b.kind === 0) {
        for (const e of this.es) {
          if (e.hp <= 0) continue;
          if (e.kind === EK.ghost) {
            const [lx, lz] = toLocal(e.x, e.z, e.yaw, b.x, b.z);
            if (Math.abs(lx) < 4.6 && lz > -11 && lz < 13 && b.y < 9) { this.damage(e, b.dmg); hit = true; }
          } else if (e.kind === EK.tentacle) {
            if (Math.hypot(e.x - b.x, e.z - b.z) < 2.8 && b.y < 13) { this.damage(e, b.dmg); hit = true; }
          } else if (e.kind === EK.leviathan && e.st !== 9) {
            const lp = lanternPos(e);
            if (Math.hypot(lp[0] - b.x, lp[1] - b.y, lp[2] - b.z) < 6.5) { this.damage(e, b.dmg); this.fx('weak', lp[0], lp[1], lp[2]); hit = true; }
            else if (Math.hypot(e.x - b.x, e.y + 8 - b.y, e.z - b.z) < 17) { this.damage(e, b.dmg * 0.25); hit = true; }
          } else if (e.kind === EK.crab) {
            if (Math.hypot(e.x - b.x, e.y - b.y, e.z - b.z) < 1.8) { this.damage(e, b.dmg); hit = true; }
          }
          if (hit) break;
        }
        if (!hit && b.y > -1 && b.y < 40 && groundAt(b.x, b.z) > b.y) { hit = true; this.fx('rock', b.x, b.y, b.z); }
      } else if (!s.sinking) {
        const [lx, lz] = toLocal(s.x, s.z, s.h, b.x, b.z);
        if (Math.abs(lx) < 3.9 && lz > -10.5 && lz < 12.5 && b.y < 7) { this.shipHit(b.dmg, b.x, b.z, b.kind === 2 ? 0.9 : 0.6); hit = true; }
      }
      if (hit) { if (b.kind !== 0) this.fx('boom', b.x, b.y, b.z, b.kind); continue; }
      if (b.y < -0.6) { this.fx('splash', b.x, 0, b.z, b.kind); continue; }
      if (b.life > 0) keep.push(b);
    }
    this.balls = keep;
  }

  // ---------- the Drowned Lantern ----------
  private tickBoss(dt: number) {
    const f = this.save.flags, s = this.ship, L = PLACES.lantern;
    const d = Math.hypot(s.x - L.x, s.z - L.z);
    // the storm is open to everyone; each Tide Pearl you carry makes her weaker
    const pearls = (f.courage ? 1 : 0) + (f.joy ? 1 : 0) + (f.sorrow ? 1 : 0);
    if (!this.boss.on && d < 170 && !s.sinking && this.clock > this.bossRest) {
      this.boss = { on: true, phase: 1, nextTent: 5, nextFire: 8, adds: false };
      if (pearls < 3) this.say('bramNoPearls', true);
      const e = this.spawn(EK.leviathan, L.x, -30, L.z, LEVIATHAN.hp * (1.6 - 0.2 * pearls) * (1 + 0.3 * (this.ps.size - 1)), 'lantern');
      e.yaw = Math.atan2(s.x - L.x, s.z - L.z);
      this.say('bramStorm');
      this.fx('bossrise', L.x, 0, L.z);
      this.dirty();
    }
    if (!this.boss.on) return;
    const lev = this.es.find((e) => e.kind === EK.leviathan);
    if (!lev) { this.boss.on = false; this.dirty(); return; }
    if (lev.st === 9) return;
    if (d > 320) { // sailed away: she sinks back down and waits
      lev.hp = -1; this.boss.on = false;
      this.es = this.es.filter((e) => e.kind !== EK.tentacle && e.kind !== EK.leviathan);
      this.msg('The Drowned Lantern sinks back into the deep…');
      this.dirty();
      return;
    }
    const b = this.boss;
    if (b.phase === 1 && lev.hp < lev.max * 0.5) {
      b.phase = 2;
      this.msg('The Drowned Lantern calls the ghost fleet!');
      this.spawnGhost('lantern', s, 110); this.spawnGhost('lantern', s, 110);
      this.dirty();
    }
    b.nextTent -= dt; b.nextFire -= dt;
    const tents = this.count(EK.tentacle, 'lantern');
    if (b.nextTent <= 0 && tents < (b.phase === 2 ? 3 : 2)) {
      b.nextTent = b.phase === 2 ? 5.5 : 8;
      const a = Math.random() * Math.PI * 2, r = rnd(13, 20);
      this.spawn(EK.tentacle, s.x + Math.cos(a) * r, 0, s.z + Math.sin(a) * r, LEVIATHAN.tentacleHp, 'lantern');
      this.fx('splashbig', s.x + Math.cos(a) * r, 0, s.z + Math.sin(a) * r);
    }
    if (b.nextFire <= 0 && lev.y > -2) {
      b.nextFire = b.phase === 2 ? 5 : 7;
      const lp = lanternPos(lev);
      this.enemyShot(lp[0], lp[1], lp[2], 2, 30, 30, 2);
      this.fx('ghostfire', lp[0], lp[1], lp[2]);
    }
  }

  private bossDown(e: E) {
    e.st = 9; e.hp = 0;
    const f = this.save.flags;
    const first = !f.boss;
    f.boss = true;
    this.boss.on = false;
    this.bossRest = this.clock + 60;
    this.save.coins += LEVIATHAN.coins;
    this.giveMap('The Drowned Lantern left a treasure map in the waves!');
    this.es = this.es.filter((x) => x === e || x.kind !== EK.tentacle);
    for (const x of this.es) if (x.kind === EK.ghost && x.area === 'lantern') x.hp = -1;
    this.fx('bossdown', e.x, 10, e.z);
    if (first) this.all({ t: 'story', id: 'ending' });
    this.dirty();
  }

  // ---------- the ship ----------
  private tickShip(dt: number) {
    const s = this.ship, f = this.save.flags;
    if (s.sinking) { s.sinking -= dt; s.speed *= 0.95; if (s.sinking <= 0) this.afterSink(); return; }
    s.broad = s.broad.map((v) => Math.max(0, v - dt));
    for (let i = 0; i < 4; i++) this.cannonCd[i] = Math.max(0, this.cannonCd[i] - dt);
    const helm = this.stationOf(0);
    if (!helm) {
      s.helmT += dt;
      s.turn *= Math.max(0, 1 - dt * 2);
      if (s.helmT > 3 && s.sail > 0) { s.sail = 0; this.msg('Nobody at the wheel, so Bram dropped the sails.'); }
    }
    const top = shipSpeed(this.save.ups) * [0, 0.35, 0.7, 1][s.sail] * (1 - 0.35 * stormFactor(s.x, s.z));
    s.speed += (top - s.speed) * Math.min(1, dt * (top > s.speed ? 0.35 : 0.8));
    s.h += s.turn * dt * (0.22 + 0.5 * Math.min(1, s.speed / 8));
    const nx = s.x + Math.sin(s.h) * s.speed * dt, nz = s.z + Math.cos(s.h) * s.speed * dt;
    // run aground? check the bow and the middle
    const bx = nx + Math.sin(s.h) * 11, bz = nz + Math.cos(s.h) * 11;
    if (groundAt(bx, bz) > -2.4 || groundAt(nx, nz) > -2.4) {
      if (s.speed > 7) this.shipHit(8, bx, bz, 0.5);
      s.speed = -1.5;
      s.x -= Math.sin(s.h) * 0.4; s.z -= Math.cos(s.h) * 0.4;
    } else { s.x = nx; s.z = nz; }
    s.x = Math.max(-WORLD + 20, Math.min(WORLD - 20, s.x)); s.z = Math.max(-WORLD + 20, Math.min(WORLD - 20, s.z));
    // leaks let water in
    // (leaks alone never sink her: only hits can)
    if (this.leaks.length) s.hull = Math.max(1, s.hull - this.leaks.length * 0.35 * dt);
    // the pearl floating at the Grey Shallows: sail into it
    if (this.drops.length && Math.hypot(s.x - this.drops[0], s.z - this.drops[1]) < 12) this.takeSorrow();
    // story moments by place
    if (!f.sailed && Math.hypot(s.x, s.z) > 105 && f.talked) { f.sailed = true; this.msg('Out of the harbor! Follow the ✦ on the compass.'); this.dirty(); }
    if (Math.hypot(s.x - PLACES.coral.x, s.z - PLACES.coral.z) < 140) this.say('bramCoral', true);
    if (Math.hypot(s.x - PLACES.grey.x, s.z - PLACES.grey.z) < 220 && !f.sorrow) this.say('bramGrey', true);
    if (!f.sawMarket && Math.hypot(s.x - PLACES.market.x, s.z - PLACES.market.z) < 140) { f.sawMarket = true; this.all({ t: 'story', id: 'market' }); this.dirty(); }
    // which dock you come back to if the ship sinks
    if (s.speed < 3) {
      for (const [k, d] of [['haven', HAVEN_DOCK.ship], ['market', MARKET_DOCK.ship], ['coral', CORAL_ANCHOR.ship]] as const) {
        if (Math.hypot(s.x - d.x, s.z - d.z) < 50 && s.dock !== k) { s.dock = k; }
      }
    }
  }

  // ---------- the loop ----------
  tick(dt: number) {
    this.clock += dt;
    this.tickShip(dt);
    this.spawner(dt);
    this.tickEnemies(dt);
    this.tickBalls(dt);
    this.tickBoss(dt);
    this.tickRace(dt);
    for (const p of this.ps.values()) {
      if (p.dead && this.clock >= p.deadUntil && !this.ship.sinking) {
        const [x, z] = this.deckSpot();
        p.dead = false; p.hp = PLAYER_HP; p.mode = 0; p.x = x; p.z = z; p.y = DECK_Y; p.station = -1;
        this.send(p.id, { t: 'tp', m: 0, x, y: DECK_Y, z, yaw: 0 });
        this.send(p.id, { t: 'hp', hp: p.hp, dead: false });
      }
    }
    this.stateT -= dt;
    if (this.stateDirty || this.stateT <= 0) { this.stateDirty = false; this.stateT = 2; this.all(this.state()); }
  }

  state(): StateMsg {
    const sv = this.save;
    return { t: 'state', flags: { ...sv.flags }, coins: sv.coins, ups: { ...sv.ups }, rings: [...sv.rings], chests: [...sv.chests], race: { ...this.race, ng: { ...this.race.ng }, order: [...this.race.order] }, boss: this.boss.on, day0: this.day0, drops: [...this.drops], maps: [...sv.maps], owned: [...sv.owned], paint: [...sv.paint] as [string, string], digs: { ...this.digs } };
  }

  snapshot(): Extract<ToFriend, { t: 's' }> {
    const r = (n: number) => Math.round(n * 100);
    const ps: number[] = [];
    for (const p of this.ps.values()) ps.push(p.id, p.mode, r(p.x), r(p.y), r(p.z), r(p.yaw), r(p.pitch), Math.round(p.hp), p.station, p.swing, p.dead ? 1 : 0, p.anim);
    const s = this.ship;
    const sh = [r(s.x), r(s.z), Math.round(s.h * 1000), r(s.speed), Math.round(s.hull), hullMax(this.save.ups), s.sail, r(s.turn), s.sinking > 0 ? 1 : 0];
    const lk: number[] = [];
    for (const l of this.leaks) lk.push(l.id, r(l.lx), r(l.lz), r(l.fix));
    const es: number[] = [];
    for (const e of this.es) es.push(e.id, e.kind, r(e.x), r(e.y), r(e.z), r(e.yaw), Math.max(0, Math.round((e.hp / e.max) * 100)), e.st);
    const pr: number[] = [];
    for (const b of this.balls) pr.push(b.kind, r(b.x), r(b.y), r(b.z));
    const cn: number[] = [];
    for (let i = 1; i <= 4; i++) { const p = this.stationOf(i); cn.push(p ? r(p.aimYaw) : 0, p ? r(p.aimPitch) : 10, r(this.cannonCd[i - 1])); }
    const rc: number[] = [];
    for (const n of this.npcs) rc.push(r(n.x), r(n.z), r(n.yaw));
    return { t: 's', time: this.clock, ps, sh, lk, es, pr, cn, rc };
  }

  get pearls() { const f = this.save.flags; return (f.courage ? 1 : 0) + (f.joy ? 1 : 0) + (f.sorrow ? 1 : 0); }
  static readonly ALL = ALL_PEARLS;
}

/** The glowing weak spot in the Drowned Lantern's mouth. */
export function lanternPos(e: { x: number; y: number; z: number; yaw: number }): [number, number, number] {
  return [e.x + Math.sin(e.yaw) * 10, e.y + 13, e.z + Math.cos(e.yaw) * 10];
}

export function stormFactor(x: number, z: number) {
  const L = PLACES.lantern, d = Math.hypot(x - L.x, z - L.z);
  return Math.max(0, Math.min(1, 1 - (d - 140) / 140));
}

/** Is (x, z) touching a floating log? */
export function logHit(x: number, z: number, log: { x: number; z: number; a: number }) {
  const ax = Math.sin(log.a), az = Math.cos(log.a);
  const dx = x - log.x, dz = z - log.z;
  const along = Math.max(-3.5, Math.min(3.5, dx * ax + dz * az));
  return Math.hypot(dx - ax * along, dz - az * along) < 1.6;
}

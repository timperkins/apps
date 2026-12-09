// Advanced mode: the rocket silo and the space platform. A rocket needs 10 rocket parts and 10
// rocket fuel. The first one has to carry a space platform starter pack; after that rockets carry
// whatever is in the payload up to the platform's cargo bay. On the platform, asteroid catchers
// grab little asteroids as they drift by, crushers turn them into ore, ice and crystals, and
// thrusters burn ice to fly into deep space, where cryser asteroids (and their crystals) are common.
// The asteroids are the same three kinds as in the Explorer game: rusty, carbon and cryser.
//
// Owen's page: you can have lots of platforms, fly them to the four new planets and ride down,
// and put a platform on an automatic route that picks up science packs from one planet's rockets
// and drops them on another planet's landing pad.
import { ITEMS, SCIENCE_PACKS, type ItemId } from './data';
import { Inventory } from './inventory';
import { landHere, padDrop, planetName, planetOf, PLANETS, travel, hasPad } from './planets';
import type { Entity, Game } from './sim';

const TPS = 60;
export const ROCKET_PARTS = 10;
export const ROCKET_FUEL = 10;
const BUILD_SECONDS = 20;
export const LAUNCH_TICKS = 60 * 6;
/** Distance where deep space starts. */
export const DEEP_KM = 7500;
const KM_PER_THRUSTER = 25;
const ICE_SECONDS = 20;
const CRUSH_SECONDS = 3;
export const MODULE_MAX = 8;
/**
 * Owen's page: you build your space platform yourself. A starter pack only puts the hub in orbit;
 * each floor piece takes steel plates from the cargo bay. Each floor piece holds one of each module,
 * and the platform needs FLY_FLOOR pieces before its thrusters can push it.
 */
export const FLOOR_MAX = MODULE_MAX;
export const FLY_FLOOR = 4;
export const FLOOR_COST: [ItemId, number][] = [['steel-plate', 10], ['stone-brick', 5]];

export type RockKind = 0 | 1 | 2; // rusty, carbon, cryser
export const ROCK_NAMES = ['Rusty', 'Carbon', 'Cryser'];
export const ROCK_COLOR = ['#a55a33', '#35363b', '#7fc8ef'];
export const ROCK_LIGHT = ['#d98a5e', '#5c5e66', '#d2f0ff'];

export interface Rock {
  id: number;
  kind: RockKind;
  size: number; // 0 little, 1 medium, 2 big
  x: number; // 0..100 across the view
  y: number; // 0..100 down the view
  vx: number;
  vy: number;
  rot: number;
  catchable: boolean;
  /** ticks left being reeled in by a catcher */
  reel: number;
  cx: number; // catcher it goes to
}

export interface Space {
  built: boolean;
  cargo: Inventory;
  catchers: number;
  crushers: number;
  thrusters: number;
  dist: number;
  flying: boolean;
  speed: number;
  /** caught asteroids waiting for a crusher */
  chunks: [number, number, number];
  crush: number;
  fuelT: number;
  launches: number;
  rocks: Rock[];
  nextRock: number;
  /** what the crushers last made, for the panel */
  last: string;
  name: string;
  /** planet it is flying to (null: out into deep space) */
  dest: number | null;
  /** automatic route: pick up at one planet, drop science on another's landing pad */
  auto: { pick: number; drop: number } | null;
  /** ticks spent waiting at a stop on the route */
  wait: number;
  /** what the platform is up to, for the panel */
  note: string;
  /** floor pieces built (the hub is always there) */
  floor: number;
}

export function newSpace(): Space {
  return {
    built: false, cargo: new Inventory(30), catchers: 0, crushers: 0, thrusters: 0, dist: 0, flying: false, speed: 0,
    chunks: [0, 0, 0], crush: 0, fuelT: 0, launches: 0, rocks: [], nextRock: 1, last: '', name: 'Platform 1', dest: null, auto: null, wait: 0, note: '', floor: 0,
  };
}

export function spaceToJSON(s: Space) {
  return {
    b: s.built, c: s.cargo.toJSON(), m: [s.catchers, s.crushers, s.thrusters], d: Math.round(s.dist), f: s.flying,
    ch: s.chunks, ft: s.fuelT, l: s.launches, n: s.name, de: s.dest, au: s.auto, w: s.wait, fl: s.floor,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function spaceFromJSON(d: any): Space {
  const s = newSpace();
  if (!d) return s;
  s.built = !!d.b;
  // platforms from before you had to build them came ready-made
  s.floor = typeof d.fl === 'number' ? d.fl : s.built ? FLOOR_MAX : 0;
  if (d.c) s.cargo.load(d.c);
  [s.catchers, s.crushers, s.thrusters] = Array.isArray(d.m) ? d.m : [0, 0, 0];
  s.dist = d.d ?? 0;
  s.flying = !!d.f;
  s.chunks = Array.isArray(d.ch) ? d.ch : [0, 0, 0];
  s.fuelT = d.ft ?? 0;
  s.launches = d.l ?? 0;
  s.name = d.n ?? 'Platform 1';
  s.dest = typeof d.de === 'number' ? d.de : null;
  s.auto = d.au && typeof d.au.pick === 'number' ? d.au : null;
  s.wait = d.w ?? 0;
  return s;
}

/** Every platform, plus which one the panel shows. Old saves had one platform in `space`. */
export function platformsToJSON(g: Game) {
  return { space: spaceToJSON(g.space), plats: g.platforms.map(spaceToJSON), ps: g.platforms.indexOf(g.space) };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function platformsFromJSON(g: Game, d: any) {
  const keep = g.platforms;
  if (Array.isArray(d?.plats)) g.platforms = d.plats.map(spaceFromJSON).filter((s: Space) => s.built);
  else {
    const one = spaceFromJSON(d?.space);
    g.platforms = one.built ? [one] : [];
  }
  // a guest keeps its own asteroids drifting by (they aren't sent)
  g.platforms.forEach((s, i) => {
    if (keep[i]) {
      s.rocks = keep[i].rocks;
      s.nextRock = keep[i].nextRock;
    }
  });
  g.space = g.platforms[d?.ps ?? 0] ?? g.platforms[0] ?? newSpace();
}

export const deepSpace = (s: Space) => s.dist >= DEEP_KM;

/** The planet a platform is parked above, or -1 while it flies (or out in space). */
export function orbitOf(s: Space): number {
  if (!s.built || (s.flying && s.speed > 0)) return -1;
  return PLANETS.findIndex((p) => Math.abs(p.km - s.dist) < 1);
}

/** The platform above planet p (the one the panel shows first). */
export function platformAbove(g: Game, p: number): Space | null {
  if (orbitOf(g.space) === p) return g.space;
  return g.platforms.find((s) => orbitOf(s) === p) ?? null;
}

const isPack = (it: ItemId) => SCIENCE_PACKS.includes(it);

// ---------- the silo ----------

/** e.crafting = 'rocket' while building; e.recipe = 'ready' once a rocket stands in the silo; e.t counts the launch. */
export function updateSilo(g: Game, e: Entity) {
  if (e.t > 0) {
    e.t++;
    e.working = true;
    e.status = 'Launching!';
    if (e.t >= LAUNCH_TICKS && !g.remote) finishLaunch(g, e);
    return;
  }
  if (e.recipe === 'ready') {
    e.working = false;
    const here = planetOf(g);
    const above = platformAbove(g, here);
    if (e.inv!.count('platform-kit')) e.status = 'Rocket ready: press Launch to start a new space platform';
    else if (above) {
      e.status = `Rocket ready: press Launch to send the payload up to ${above.name}`;
      // a platform on an automatic route waiting here: launch as soon as there's something to send
      if (!g.remote && above.auto?.pick === here && e.inv!.slots.some((st) => st)) {
        e.recipe = null;
        e.t = 1;
        g.events.push('launch');
      }
    } else e.status = g.platforms.length ? `Rocket ready: no space platform is above ${planetName(here)} yet` : 'Rocket ready: put a space platform starter pack in the payload';
    return;
  }
  if (!e.crafting) {
    const parts = e.input['rocket-part'] ?? 0, fuel = e.input['rocket-fuel'] ?? 0;
    if (parts < ROCKET_PARTS || fuel < ROCKET_FUEL) {
      e.working = false;
      e.status = `Needs ${Math.max(0, ROCKET_PARTS - parts)} more rocket parts and ${Math.max(0, ROCKET_FUEL - fuel)} more rocket fuel`;
      return;
    }
    if (g.remote) return;
    e.input['rocket-part'] = parts - ROCKET_PARTS;
    e.input['rocket-fuel'] = fuel - ROCKET_FUEL;
    e.crafting = 'rocket';
    e.progress = 0;
  }
  if (e.net < 0 || e.sat <= 0) {
    e.working = false;
    e.status = e.net < 0 ? 'Not connected to power' : 'No power';
    return;
  }
  e.working = true;
  e.status = 'Building a rocket';
  e.anim += e.sat;
  e.progress += e.sat / TPS / BUILD_SECONDS;
  if (e.progress >= 1) {
    e.crafting = null;
    e.progress = 0;
    e.recipe = 'ready';
    g.toast('A rocket is ready in the silo!', 4);
  }
}

function finishLaunch(g: Game, e: Entity) {
  e.t = 0;
  const pay = e.inv!;
  const here = planetOf(g);
  let s = platformAbove(g, here);
  if (pay.count('platform-kit') > 0) {
    // every starter pack makes a new platform, parked above this planet
    pay.remove('platform-kit', 1);
    s = newSpace();
    s.built = true;
    s.floor = 0;
    s.dist = PLANETS[here]?.km ?? 0;
    let n = g.platforms.length + 1;
    while (g.platforms.some((q) => q.name === `Platform ${n}`)) n++;
    s.name = `Platform ${n}`;
    g.platforms.push(s);
    if (!g.space.built) g.space = s;
    g.toast(`${s.name}'s hub is in orbit above ${planetName(here)}! Now build it: send steel plates and stone bricks up and press Build floor in the Space panel.`, 8);
  } else if (s) g.toast(`The rocket made it up to ${s.name}.`, 4);
  if (!s) {
    // nobody up there to catch it: the payload parachutes back into the landing bay
    for (let i = 0; i < pay.slots.length; i++) {
      const st = pay.slots[i];
      if (!st) continue;
      st.n -= e.inv2!.add(st.item, st.n);
      if (st.n <= 0) pay.slots[i] = null;
    }
    g.toast(`No space platform was above ${planetName(here)}: the payload floated back down`, 5);
    return;
  }
  s.launches++;
  if (g.riding === e.id) {
    // Owen's page: you rode the rocket up to the platform
    g.riding = 0;
    g.aboard = s;
    g.space = s;
    g.events.push('aboard');
    g.toast(`You rode the rocket up to ${s.name}! Fly it somewhere, then ride down.`, 6);
  }
  let lost = false;
  for (let i = 0; i < pay.slots.length; i++) {
    const st = pay.slots[i];
    if (!st) continue;
    const k = s.cargo.add(st.item, st.n);
    if (k < st.n) lost = true;
    pay.slots[i] = null;
  }
  if (lost) g.toast('The platform cargo bay was full: some payload floated away', 4);
  g.events.push('launched');
}

// ---------- the platform ----------

export function updateSpace(g: Game) {
  for (const s of g.platforms) updatePlatform(g, s);
}

function go(s: Space, p: number | null) {
  s.dest = p;
  s.flying = true;
  s.wait = 0;
}

/** The automatic route: wait for rockets at the pick-up planet, then take the science to the drop planet. */
function autoRoute(g: Game, s: Space) {
  const a = s.auto!;
  if (s.floor < FLY_FLOOR) {
    s.note = `Automatic: build ${FLY_FLOOR - s.floor} more floor piece${FLY_FLOOR - s.floor > 1 ? 's' : ''} first`;
    return;
  }
  if (!s.thrusters) {
    s.note = 'Automatic: install a thruster first';
    return;
  }
  if (s.flying) {
    s.note = `Automatic: flying to ${planetName(s.dest ?? a.pick)}`;
    if (s.fuelT <= 0 && !s.cargo.count('ice')) s.note = 'Automatic: out of ice! Send ice up in a rocket.';
    return;
  }
  const o = orbitOf(s);
  if (o === a.pick && a.pick !== a.drop) {
    s.wait++;
    const packs = s.cargo.slots.reduce((n, st) => n + (st && isPack(st.item) ? st.n : 0), 0);
    s.note = `Automatic: waiting for rockets on ${planetName(o)} (${packs} science packs aboard)`;
    if ((packs > 0 && s.wait > TPS * 20) || s.wait > TPS * 90) go(s, a.drop);
  } else if (o === a.drop) {
    if (!g.remote && s.wait === 0) {
      let moved = 0, left = 0;
      for (let i = 0; i < s.cargo.slots.length; i++) {
        const st = s.cargo.slots[i];
        if (!st || !isPack(st.item)) continue;
        const k = padDrop(g, o, st.item, st.n);
        moved += k;
        st.n -= k;
        left += st.n;
        if (st.n <= 0) s.cargo.slots[i] = null;
      }
      if (moved) g.toast(`${s.name} dropped ${moved} science packs on the ${planetName(o)} landing pad`, 4);
      else if (left && !hasPad(g, o)) g.toast(`${s.name}: there is no landing pad on ${planetName(o)} to drop science on`, 5);
    }
    s.wait++;
    s.note = `Automatic: dropping science on ${planetName(o)}`;
    if (s.wait > TPS * 5 && a.pick !== a.drop) go(s, a.pick);
  } else go(s, a.pick);
}

function updatePlatform(g: Game, s: Space) {
  if (!s.built) return;
  const host = !g.remote;
  if (s.auto) autoRoute(g, s);
  else s.note = '';
  // thrusters burn ice (Frost thrusters: twice as fast on half the ice)
  const frost = g.researched.has('fast-thrusters');
  s.speed = 0;
  if (s.flying && s.thrusters > 0) {
    if (s.fuelT <= 0 && host && s.cargo.remove('ice', 1) === 1) s.fuelT += ICE_SECONDS * (frost ? 2 : 1);
    if (s.fuelT > 0) {
      s.speed = KM_PER_THRUSTER * s.thrusters * (frost ? 2 : 1);
      s.fuelT -= s.thrusters / TPS;
    }
  }
  if (s.dest !== null && s.flying) {
    // flying to a planet: stop when it gets there
    const to = PLANETS[s.dest]?.km ?? 0;
    const step = s.speed / TPS;
    if (Math.abs(to - s.dist) <= step || Math.abs(to - s.dist) < 0.5) {
      s.dist = to;
      s.flying = false;
      s.speed = 0;
      s.wait = 0;
      if (!s.auto) g.toast(`${s.name} is above ${planetName(s.dest)}`, 4);
    } else s.dist += Math.sign(to - s.dist) * step;
  } else s.dist += s.speed / TPS;
  // asteroids drift by: more when you fly, and bigger ones only while you're moving
  const moving = s.speed > 0;
  const rate = (moving ? 1.6 : 0.5) / TPS;
  if (Math.random() < rate && s.rocks.length < 40) {
    const mix = deepSpace(s) ? [0.3, 0.3, 0.4] : [0.45, 0.45, 0.1];
    const q = Math.random();
    const kind = (q < mix[0] ? 0 : q < mix[0] + mix[1] ? 1 : 2) as RockKind;
    const z = Math.random();
    const size = moving ? (z < 0.6 ? 0 : z < 0.88 ? 1 : 2) : 0;
    s.rocks.push({
      id: s.nextRock++, kind, size, x: 5 + Math.random() * 90, y: -8, vx: (Math.random() - 0.5) * 3,
      vy: (moving ? 14 : 5) + Math.random() * 4, rot: Math.random() * 6, catchable: size === 0 && Math.random() < Math.min(0.95, 0.3 * s.catchers),
      reel: 0, cx: 50,
    });
  }
  const PY = 50; // platform's top edge, in view units
  for (const r of s.rocks) {
    r.rot += 0.01 + r.size * 0.004;
    if (r.reel > 0) {
      // pulled in by a catcher
      r.x += (r.cx - r.x) * 0.08;
      r.y += (PY - r.y) * 0.08;
      if (--r.reel <= 0) {
        r.y = 999;
        if (host) s.chunks[r.kind]++;
      }
      continue;
    }
    r.x += r.vx / TPS;
    r.y += r.vy / TPS;
    if (r.catchable && r.y > PY - 22 && s.catchers > 0) {
      r.reel = 40;
      r.cx = catcherX(s, Math.floor(Math.random() * s.catchers));
      g.events.push('catch');
    }
  }
  s.rocks = s.rocks.filter((r) => r.y < 110);
  // crushers
  const total = s.chunks[0] + s.chunks[1] + s.chunks[2];
  if (host && s.crushers > 0 && total > 0) {
    s.crush += s.crushers / TPS / CRUSH_SECONDS;
    while (s.crush >= 1 && s.chunks[0] + s.chunks[1] + s.chunks[2] > 0) {
      s.crush -= 1;
      // the kind with the most waiting goes next
      const k = ([0, 1, 2] as RockKind[]).reduce((m, i) => (s.chunks[i] > s.chunks[m] ? i : m), 0 as RockKind);
      s.chunks[k]--;
      const made = crushRock(k);
      for (const [it, n] of made) s.cargo.add(it, n);
      s.last = made.map(([it, n]) => `${n} ${ITEMS[it].name.toLowerCase()}`).join(', ');
    }
  } else if (!total) s.crush = 0;
}

/** What a crusher makes from one asteroid (the Explorer game's odds). */
function crushRock(k: RockKind): [ItemId, number][] {
  const roll = (p: number, n: number) => {
    let c = 0;
    for (let i = 0; i < n; i++) if (Math.random() < p) c++;
    return c;
  };
  const out: [ItemId, number][] =
    k === 0 ? [['copper-ore', roll(0.96, 5)], ['owen-ore', roll(0.8, 5)]]
      : k === 1 ? [['coal', roll(0.98, 5)], ['stone', 3]]
        : [['ice', 3], ['cryser-crystal', roll(0.8, 1)]];
  return out.filter(([, n]) => n > 0);
}

/** Where a catcher sits along the top of the platform, in view units. */
export function catcherX(s: Space, i: number) {
  const w = platformWidth(s);
  const n = Math.max(1, s.catchers);
  return 50 - w / 2 + (w * (i + 0.5)) / n;
}

export function platformWidth(s: Space) {
  return 14 + s.floor * 6.5;
}

const MODULES = { catcher: 'catchers', crusher: 'crushers', thruster: 'thrusters' } as const;

/**
 * Space-platform commands from the panel. `e` is the silo for launch and drop.
 * Returns items for the player (none so far) and a message when it can't be done.
 */
export function doSpace(g: Game, op: string, e: Entity | null): string {
  const [cmd, arg, arg2] = op.split(':');
  if (cmd === 'launch') {
    if (!e || e.def.kind !== 'silo') return 'No silo';
    if (e.recipe !== 'ready' || e.t > 0) return 'No rocket is ready yet';
    if (!e.inv!.count('platform-kit') && !platformAbove(g, planetOf(g)))
      return g.platforms.length ? `No space platform is above ${planetName(planetOf(g))}: fly one here first` : 'The first rocket has to carry a space platform starter pack';
    e.recipe = null;
    e.t = 1;
    g.events.push('launch');
    return '';
  }
  if (cmd === 'ride') {
    // ride the rocket up yourself
    if (!e || e.def.kind !== 'silo') return 'No silo';
    if (g.remote) return 'Only the host can ride rockets for now';
    if (e.recipe !== 'ready' || e.t > 0) return 'No rocket is ready yet';
    if (!e.inv!.count('platform-kit') && !platformAbove(g, planetOf(g)))
      return g.platforms.length ? `No space platform is above ${planetName(planetOf(g))}: fly one here first` : 'Put a space platform starter pack in the payload first';
    e.recipe = null;
    e.t = 1;
    g.riding = e.id;
    g.events.push('launch');
    return '';
  }
  if (cmd === 'sel') {
    const p = g.platforms[Number(arg)];
    if (p) g.space = p;
    return '';
  }
  const s = g.space;
  if (!s.built) return 'You have no space platform yet';
  if (cmd === 'fly' || cmd === 'go') {
    if (cmd === 'fly' && s.flying) {
      s.flying = false;
      s.auto = null;
      return '';
    }
    if (s.floor < FLY_FLOOR) return `Build ${FLY_FLOOR - s.floor} more floor piece${FLY_FLOOR - s.floor > 1 ? 's' : ''} before the platform can fly`;
    if (!s.thrusters) return 'Install a thruster first';
    s.auto = null;
    go(s, cmd === 'go' && arg !== 'deep' ? Number(arg) : null);
    if (!s.cargo.count('ice') && s.fuelT <= 0) return 'Thrusters need ice in the cargo bay';
    return '';
  }
  if (cmd === 'stop') {
    s.flying = false;
    s.auto = null;
    return '';
  }
  if (cmd === 'auto') {
    if (arg === 'off') {
      s.auto = null;
      s.flying = false;
      return '';
    }
    const pick = Number(arg), drop = Number(arg2);
    if (!(pick in PLANETS) || !(drop in PLANETS)) return '';
    s.auto = { pick, drop };
    s.wait = 0;
    if (!s.thrusters) return 'Install a thruster so it can fly the route';
    return '';
  }
  if (cmd === 'land') {
    const o = orbitOf(s);
    if (o < 0) return `${s.name} has to stop above a planet first`;
    if (g.remote) return '';
    if (o === planetOf(g)) {
      landHere(g);
      g.toast(`You rode back down to ${planetName(o)}`, 4);
      return '';
    }
    return travel(g, o);
  }
  if (cmd === 'build') {
    if (s.floor >= FLOOR_MAX) return 'The platform is as big as it gets';
    const miss = FLOOR_COST.filter(([it, n]) => s.cargo.count(it) < n);
    if (miss.length) return `A floor piece needs ${FLOOR_COST.map(([it, n]) => `${n} ${ITEMS[it].name.toLowerCase()}`).join(' and ')} in the cargo bay. Send them up in a rocket.`;
    for (const [it, n] of FLOOR_COST) s.cargo.remove(it, n);
    s.floor++;
    g.events.push('craft');
    if (s.floor === FLY_FLOOR) g.toast(`${s.name} is big enough to fly! Install thrusters and give it ice.`, 6);
    return '';
  }
  if (cmd === 'add' || cmd === 'remove') {
    const key = MODULES[arg as keyof typeof MODULES];
    if (!key) return '';
    const item = arg as ItemId;
    if (cmd === 'add') {
      if (s[key] >= MODULE_MAX) return `The platform holds up to ${MODULE_MAX}`;
      if (s[key] >= s.floor) return s.floor ? `Each floor piece holds one ${ITEMS[item].name.toLowerCase()}: build more floor` : 'Build a floor piece first: modules go on the floor';
      if (s.cargo.remove(item, 1) < 1) return `Send a ${ITEMS[item].name.toLowerCase()} up in a rocket first`;
      s[key]++;
    } else if (s[key] > 0 && s.cargo.add(item, 1) === 1) s[key]--;
    return '';
  }
  if (cmd === 'drop') {
    // down to the landing pad (or the bay of the silo you opened this from) on the planet below
    const o = orbitOf(s);
    if (o < 0) return `${s.name} has to stop above a planet first`;
    if (o !== planetOf(g)) return `${s.name} is above ${planetName(o)}, not ${planetName(planetOf(g))}`;
    const bay = e && e.def.kind === 'silo' ? e.inv2! : null;
    if (!bay && !hasPad(g, o)) return 'Build a landing pad (or open this from a rocket silo) to bring cargo down';
    let moved = 0;
    for (let i = 0; i < s.cargo.slots.length; i++) {
      const st = s.cargo.slots[i];
      if (!st || (arg && st.item !== arg)) continue;
      const k = bay ? bay.add(st.item, st.n) : padDrop(g, o, st.item, st.n);
      moved += k;
      st.n -= k;
      if (st.n <= 0) s.cargo.slots[i] = null;
    }
    if (!moved) return 'Nothing came down: the landing bay is full or the cargo is empty';
    g.events.push('landed');
    return '';
  }
  return '';
}

// ---------- drawing the platform view ----------

function rockShape(c: CanvasRenderingContext2D, r: Rock, x: number, y: number, rad: number) {
  c.save();
  c.translate(x, y);
  c.rotate(r.rot);
  c.fillStyle = ROCK_COLOR[r.kind];
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const k = 0.78 + 0.22 * Math.sin(r.id * 3.1 + i * 2.3);
    c.lineTo(Math.cos(a) * rad * k, Math.sin(a) * rad * k);
  }
  c.closePath();
  c.fill();
  c.fillStyle = ROCK_LIGHT[r.kind];
  c.beginPath();
  c.arc(-rad * 0.3, -rad * 0.3, rad * 0.3, 0, Math.PI * 2);
  c.fill();
  if (r.kind === 2) {
    c.fillStyle = 'rgba(255,255,255,.8)';
    c.fillRect(rad * 0.1, -rad * 0.1, rad * 0.25, rad * 0.25);
  }
  c.restore();
}

export function drawSpace(cv: HTMLCanvasElement, g: Game, time: number) {
  const s = g.space;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  const c = cv.getContext('2d')!;
  const u = W / 100;
  const vy = (y: number) => (y / 100) * H;
  c.fillStyle = deepSpace(s) ? '#0b0718' : '#060b18';
  c.fillRect(0, 0, W, H);
  // stars stream past faster when flying
  const flow = time * (s.speed > 0 ? 40 : 4);
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 37.7) % 100) * u;
    const sy = (((i * 61.3 + flow * (0.5 + (i % 3) * 0.3)) % 100) / 100) * H;
    c.fillStyle = `rgba(255,255,255,${0.3 + (i % 4) * 0.15})`;
    c.fillRect(sx, sy, dpr * (1 + (i % 2)), dpr * (1 + (i % 2)) * (s.speed > 0 ? 3 : 1));
  }
  // the nearest planet below, shrinking as you fly away from it
  const near = PLANETS.reduce((m, p, i) => (Math.abs(p.km - s.dist) < Math.abs(PLANETS[m].km - s.dist) ? i : m), 0);
  const pr = Math.max(0, 1 - Math.abs(PLANETS[near].km - s.dist) / 700);
  if (pr > 0) {
    const R = W * (0.5 + pr * 0.6);
    const sky = PLANETS[near].sky;
    const grd = c.createRadialGradient(W / 2, H + R * 0.75, R * 0.6, W / 2, H + R * 0.75, R);
    grd.addColorStop(0, sky[0]);
    grd.addColorStop(0.9, sky[1]);
    grd.addColorStop(1, sky[2]);
    c.fillStyle = grd;
    c.beginPath();
    c.arc(W / 2, H + R * 0.75, R, 0, Math.PI * 2);
    c.fill();
  }
  // platform
  const pw = platformWidth(s) * u, px = W / 2 - pw / 2, py = vy(50), ph = vy(24);
  if (s.floor < FLOOR_MAX) {
    // the outline of the floor still to build
    const fw = (14 + FLOOR_MAX * 6.5) * u;
    c.strokeStyle = 'rgba(227,179,65,.45)';
    c.lineWidth = dpr;
    c.setLineDash([4 * dpr, 4 * dpr]);
    c.strokeRect(W / 2 - fw / 2, py, fw, ph);
    c.setLineDash([]);
  }
  c.fillStyle = '#3a4250';
  c.fillRect(px, py, pw, ph);
  c.strokeStyle = '#596476';
  c.lineWidth = dpr;
  for (let x = px; x <= px + pw + 0.5; x += 4 * u) {
    c.beginPath();
    c.moveTo(x, py);
    c.lineTo(x, py + ph);
    c.stroke();
  }
  for (let y = py; y <= py + ph + 0.5; y += vy(6)) {
    c.beginPath();
    c.moveTo(px, y);
    c.lineTo(px + pw, y);
    c.stroke();
  }
  // hub in the middle with the Owen O
  c.fillStyle = '#c9ced8';
  c.fillRect(W / 2 - 5 * u, py + vy(6), 10 * u, vy(10));
  c.strokeStyle = '#5466a8';
  c.lineWidth = u * 1.2;
  c.beginPath();
  c.arc(W / 2, py + vy(11), u * 2.4, 0, Math.PI * 2);
  c.stroke();
  // catchers along the top
  for (let i = 0; i < s.catchers; i++) {
    const x = catcherX(s, i) * u;
    c.fillStyle = '#e3b341';
    c.fillRect(x - u * 1.2, py - u * 3, u * 2.4, u * 3);
    c.strokeStyle = '#e3b341';
    c.lineWidth = u * 0.7;
    c.beginPath();
    c.moveTo(x, py - u * 3);
    c.lineTo(x - u * 2, py - u * 5.5);
    c.moveTo(x, py - u * 3);
    c.lineTo(x + u * 2, py - u * 5.5);
    c.stroke();
  }
  // crushers on the deck
  for (let i = 0; i < s.crushers; i++) {
    const x = px + ((i + 0.5) / s.crushers) * pw;
    const yy = py + ph - vy(6);
    c.fillStyle = '#7b6a58';
    c.fillRect(x - u * 2, yy - u * 1.6, u * 4, u * 3.2);
    c.fillStyle = '#2b2f36';
    c.beginPath();
    c.arc(x, yy, u * 1.1, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#c9b79c';
    c.lineWidth = u * 0.35;
    const a = s.crush > 0 ? time * 8 : 0;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * u, yy + Math.sin(a) * u);
    c.lineTo(x - Math.cos(a) * u, yy - Math.sin(a) * u);
    c.stroke();
  }
  // thrusters underneath, with flames while flying
  for (let i = 0; i < s.thrusters; i++) {
    const x = px + ((i + 0.5) / s.thrusters) * pw;
    c.fillStyle = '#8d939e';
    c.beginPath();
    c.moveTo(x - u * 1.6, py + ph);
    c.lineTo(x + u * 1.6, py + ph);
    c.lineTo(x + u * 2.2, py + ph + u * 2.5);
    c.lineTo(x - u * 2.2, py + ph + u * 2.5);
    c.closePath();
    c.fill();
    if (s.speed > 0) {
      const f = 1 + Math.sin(time * 30 + i) * 0.2;
      const grd = c.createLinearGradient(0, py + ph + u * 2.5, 0, py + ph + u * 10 * f);
      grd.addColorStop(0, '#fff3b0');
      grd.addColorStop(0.4, '#ff9a3c');
      grd.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = grd;
      c.beginPath();
      c.moveTo(x - u * 1.8, py + ph + u * 2.5);
      c.lineTo(x + u * 1.8, py + ph + u * 2.5);
      c.lineTo(x, py + ph + u * 10 * f);
      c.closePath();
      c.fill();
    }
  }
  // asteroids
  for (const r of s.rocks) {
    const rad = u * (1.2 + r.size * 1.6);
    if (r.reel > 0) {
      c.strokeStyle = 'rgba(227,179,65,.8)';
      c.lineWidth = dpr * 1.5;
      c.beginPath();
      c.moveTo(r.cx * u, py - u * 4);
      c.lineTo(r.x * u, vy(r.y));
      c.stroke();
    }
    rockShape(c, r, r.x * u, vy(r.y), rad);
  }
}

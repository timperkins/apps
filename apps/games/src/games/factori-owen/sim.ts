// The simulation: entities, power, research, hand crafting and the player.
import {
  ENTITIES, footprint, INPUT_BUFFER_CRAFTS, maxHp, SCIENCE_PACKS, ITEMS, PLAYER_START, POLE_SUPPLY_RADIUS, POLE_WIRE_REACH, RECIPES,
  RECIPE_BY_ID, SMELT_BY_INPUT, TECHS, TECH_BY_ID, techUnits, useRules,
  type EntityDef, type EntityType, type ItemId, type Recipe,
} from './data';
import { drawFluid, fluidAround, nextToWater, pipeClash, pushFluid, rebuildFluids, spreadBack, type FluidNet } from './fluids';
import { newSpace, platformsFromJSON, platformsToJSON, updateSilo, updateSpace, type Space } from './space';
import { awayFromJSON, awayToJSON, findPad, stepAway, updateRecycler, type Surface } from './planets';
import { clearGhosts, updateBots, updateRoboport, type Bot, type Ghost } from './robots';
import { Inventory, type Stack } from './inventory';
import { b64, RES_ITEM, Res, unb64, World, WORLD } from './world';
import { packExplored, unpackExplored } from './minimap';
import { armStack, asmProd, bootsMult, craftSpeed, drillSpeed, genMult, hpMult, invSize, labSpeed, miningProd } from './bonus';
import { legsMult, newSuit, suitFromJSON, suitToJSON, updateSuit } from './armor';
import { newFunState, spawnLoot, updateFun, type FunState } from './fun';
import { newCombatState, nestBlocks, packPollution, type WeaponId, playerFire, PLAYER_HP, PLAYER_SPEED, spawnNests, unpackPollution, updateCombat, type CombatState } from './combat';

export interface RemotePlayer {
  x: number;
  y: number;
  dir: number;
  moving: boolean;
  hp: number;
  name: string;
  dead: boolean;
}

export const TPS = 60;
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export type Dir = 0 | 1 | 2 | 3;

export const BELT_SPACING = 0.25;
export const DAY_LENGTH = 60 * 8; // seconds per full day

export interface BeltItem {
  item: ItemId;
  pos: number; // 0 = entry edge, 1 = exit edge
}

export class Entity {
  id: number;
  type: EntityType;
  x: number;
  y: number;
  dir: Dir;
  // burner energy
  fuel: Stack | null = null;
  burn = 0;
  // machines
  input: Partial<Record<ItemId, number>> = {};
  output: Stack | null = null;
  recipe: string | null = null;
  crafting: string | null = null; // recipe in progress
  progress = 0;
  // chest
  inv: Inventory | null = null;
  // belt
  items: BeltItem[] = [];
  curve: -1 | Dir = -1; // direction items arrive from when this belt is a turn
  // inserter
  held: ItemId | null = null;
  /** stack grabbers: how many of `held` it carries */
  heldN = 1;
  phase: 'pick' | 'swing' | 'drop' | 'back' = 'pick';
  t = 0;
  // drill
  pending: ItemId | null = null;
  cursor = 0;
  /** productivity progress (drills, assemblers) */
  extra = 0;
  // power
  net = -1;
  sat = 0;
  wire: number[] = []; // poles
  working = false;
  status = '';
  anim = 0;
  hp: number;
  // liquids (advanced mode)
  /** pipes: the network it belongs to */
  fnet = -1;
  /** pipes: liquid held, kept for saving */
  fluid: ItemId | null = null;
  famt = 0;
  /** machines: liquid made and waiting to go into a pipe */
  fbox: Partial<Record<ItemId, number>> = {};
  /** machines: the liquid networks next to it */
  ports: number[] = [];
  /** rocket silo: where things sent down from space land */
  inv2: Inventory | null = null;

  constructor(id: number, type: EntityType, x: number, y: number, dir: Dir) {
    this.id = id;
    this.type = type;
    this.x = x;
    this.y = y;
    this.dir = dir;
    const def = ENTITIES[type];
    this.hp = maxHp(type);
    if (def.kind === 'chest') this.inv = new Inventory(def.slots ?? 16);
    if (def.kind === 'recycler') this.inv = new Inventory(8); // what it gives back
    if (def.kind === 'silo') {
      this.inv = new Inventory(4); // payload
      this.inv2 = new Inventory(12); // landing bay
    }
  }

  get def() {
    return ENTITIES[this.type];
  }
  /** Tiles covered across and down, for the way it faces. */
  get w() {
    return footprint(this.type, this.dir)[0];
  }
  get h() {
    return footprint(this.type, this.dir)[1];
  }
  get cx() {
    return this.x + this.w / 2;
  }
  get cy() {
    return this.y + this.h / 2;
  }
}

export interface CraftJob {
  recipe: string;
  count: number;
}

export interface Toast {
  text: string;
  until: number;
}

export class Game {
  world: World;
  tick = 0;
  ents = new Map<number, Entity>();
  grid: Int32Array = new Int32Array(WORLD * WORLD);
  nextId = 1;
  // power
  netsDirty = true;
  netCount = 0;
  netSat: number[] = [];
  netDemand: number[] = [];
  netSupply: number[] = [];
  // player
  px = WORLD / 2 + 0.5;
  py = WORLD / 2 + 0.5;
  pdir = 2;
  pmoving = false;
  inv = new Inventory(80);
  craftQueue: CraftJob[] = [];
  craftProgress = 0;
  // research
  researched = new Set<string>();
  research: string | null = null;
  researchUnits: Record<string, number> = {};
  produced: Partial<Record<ItemId, number>> = {};
  won = false;
  toasts: Toast[] = [];
  /** Events the renderer/audio can react to (cleared by the consumer). */
  events: string[] = [];
  // combat
  enemies = true;
  cs: CombatState = newCombatState();
  kills = 0;
  /** treasure, golden bugs, meteors and squish streaks */
  fun: FunState = newFunState();
  /** holding Shift */
  sprint = false;
  nestsDestroyed = 0;
  pistolRounds = 0;
  /** the gun in your gun slot (empty: your pistol) */
  gun: ItemId | null = null;
  playerDead = 0; // ticks until respawn
  killedBy = '';
  shooting = false;
  aim: { x: number; y: number } | null = null;
  /** Guest copy of a hosted game: the host runs bugs, turrets and research. */
  remote = false;
  /** Guests send shots to the host instead of resolving them. */
  onFire: ((weapon: WeaponId | 'grenade', aim?: { x: number; y: number }) => void) | null = null;
  /** Other players in a multiplayer game (host side), by id. */
  others = new Map<string, RemotePlayer>();
  /** Damage dealt to other players this tick, for the host to send out. */
  hurtOthers: [string, number, string][] = [];
  /** Tiles changed by mining, for the host to send out. */
  tileChanges = new Set<number>();
  /** Armor and personal grid. */
  suit = newSuit();
  /** 1 where the player has seen the tile (for the map). */
  explored = new Uint8Array(WORLD * WORLD);
  exploredAt = -1;
  spawnX = WORLD / 2 + 0.5;
  spawnY = WORLD / 2 + 0.5;
  /** Advanced mode: real recipes, liquids, rockets, space and Tim's research tree. */
  advanced = false;
  fnets: FluidNet[] = [];
  /** levels done of technologies you can research again and again */
  levels: Record<string, number> = {};
  /** your space platforms; `space` is the one the space panel shows */
  platforms: Space[] = [];
  space: Space = newSpace();
  /** the planets you aren't standing on (see planets.ts) */
  surfaces = new Map<number, Surface>();
  /** set while another planet's factory runs in the background, so its messages say where */
  away = '';
  /** jelly: ticks of running faster */
  jellyT = 0;
  /** the space platform you rode a rocket up to (you're up there, not on the ground) */
  aboard: Space | null = null;
  /** the silo whose next rocket you're riding in */
  riding = 0;
  /** multiplayer hosts send the new planet to everyone */
  onTravel: (() => void) | null = null;
  /** buildings the bugs destroyed, for robots to rebuild */
  ghosts: Ghost[] = [];
  /** robots flying about (not saved) */
  bots: Bot[] = [];
  /** why the last canPlace said no, for a hint */
  placeWhy = '';

  constructor(world: World) {
    this.world = world;
    this.advanced = world.advanced;
  }

  static fresh(seed: number, enemies = true, advanced = false): Game {
    useRules(advanced);
    const g = new Game(new World(seed, advanced));
    g.enemies = enemies;
    for (const [item, n] of PLAYER_START) g.inv.add(item, n);
    if (enemies) spawnNests(g);
    spawnLoot(g, g.spawnX, g.spawnY);
    return g;
  }

  killPlayer(by: string) {
    if (this.playerDead) return;
    this.playerDead = 60 * 4;
    this.killedBy = by;
    this.events.push('died');
  }

  private updatePlayerLife() {
    if (!this.playerDead) return;
    this.playerDead--;
    if (this.playerDead === 0) {
      this.px = this.spawnX;
      this.py = this.spawnY;
      this.cs.playerHp = this.maxHp();
      this.toast('You woke up back at the start.', 3);
    }
  }

  // ---------- helpers ----------

  maxHp() {
    return PLAYER_HP * hpMult(this);
  }

  /** Applies research upgrades that change the player's things (like the backpack). */
  applyBonuses() {
    this.inv.resize(invSize(this));
  }

  entAt(x: number, y: number): Entity | null {
    if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return null;
    const id = this.grid[y * WORLD + x];
    return id ? this.ents.get(id) ?? null : null;
  }

  toast(text: string, secs = 3) {
    if (this.away) text = `${this.away}: ${text}`;
    this.toasts.push({ text, until: this.tick + secs * TPS });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  unlocked(r: Recipe): boolean {
    return !r.unlock || this.researched.has(r.unlock);
  }

  /** Can this machine make this recipe? */
  machineCan(d: EntityDef, r: Recipe): boolean {
    if (r.smelt) return false;
    return d.refinery ? r.machine === 'refinery' : d.foundry ? r.machine === 'foundry' : !r.machine;
  }

  level(id: string) {
    return this.levels[id] ?? 0;
  }

  /** Units the current level of a technology needs. */
  techUnits(id: string) {
    const t = TECH_BY_ID[id];
    return t ? techUnits(t, this.level(id)) : 1;
  }

  daylight(): number {
    const t = (this.tick / TPS / DAY_LENGTH) % 1; // 0 = noon
    const c = Math.cos(t * Math.PI * 2); // 1 noon, -1 midnight
    return Math.max(0, Math.min(1, c * 1.6 + 0.5));
  }

  // ---------- placement ----------

  canPlace(type: EntityType, x: number, y: number, dir = 0, ignore = 0): boolean {
    const d = ENTITIES[type];
    const [w, h] = footprint(type, dir);
    this.placeWhy = '';
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const tx = x + i, ty = y + j;
        if (!this.world.buildable(tx, ty)) return false;
        const at = this.grid[ty * WORLD + tx];
        if (at && at !== ignore) return false;
        if (this.playerOverlaps(tx, ty) && solid(type)) return false;
      }
    if (nestBlocks(this, x, y, w, h)) return false;
    if (d.kind === 'drill') {
      if (!this.drillHasOre(x, y, w, d.area ?? w)) return false;
    }
    if (d.kind === 'pumpjack' && !this.oilUnder(x, y, w, h)) {
      this.placeWhy = 'A pump jack goes on an oil patch (the dark puddles)';
      return false;
    }
    if (d.kind === 'pump' && !nextToWater(this, x, y)) {
      this.placeWhy = 'An offshore pump goes on the shore, right next to water';
      return false;
    }
    const clash = pipeClash(this, type, x, y, dir);
    if (clash) {
      this.placeWhy = `That would mix ${clash}`;
      return false;
    }
    return true;
  }

  /** Oil under a footprint, as pumping speed (1 = 100%). */
  oilUnder(x: number, y: number, w: number, h: number): number {
    let n = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const t = (y + j) * WORLD + x + i;
        if (this.world.inside(x + i, y + j) && this.world.res[t] === Res.Oil) n += this.world.amount[t] / 100;
      }
    return n;
  }

  private playerOverlaps(tx: number, ty: number) {
    const r = 0.3;
    return this.px + r > tx && this.px - r < tx + 1 && this.py + r > ty && this.py - r < ty + 1;
  }

  drillHasOre(x: number, y: number, w: number, area: number) {
    const o = (area - w) / 2;
    for (let j = 0; j < area; j++)
      for (let i = 0; i < area; i++) {
        const tx = x - o + i, ty = y - o + j;
        if (this.world.inside(tx, ty) && this.world.res[ty * WORLD + tx] && this.world.res[ty * WORLD + tx] !== Res.Oil) return true;
      }
    return false;
  }

  place(type: EntityType, x: number, y: number, dir: Dir): Entity | null {
    if (!this.canPlace(type, x, y, ENTITIES[type].rotatable ? dir : 0)) return null;
    const e = new Entity(this.nextId++, type, x, y, ENTITIES[type].rotatable ? dir : 0);
    if (e.def.ug) this.ugPair(e);
    this.addEntity(e);
    if (e.def.kind === 'silo' && !findPad(this)) this.padForSilo(e);
    return e;
  }

  /** Owen's page: a rocket silo comes with a landing pad, built right next to it. */
  private padForSilo(e: Entity) {
    const spots: [number, number][] = [[e.x + e.w, e.y], [e.x - 2, e.y], [e.x, e.y + e.h], [e.x, e.y - 2], [e.x + e.w, e.y + e.h - 2], [e.x - 2, e.y + e.h - 2]];
    for (const [px, py] of spots) {
      if (!this.canPlace('landing-pad', px, py, 0)) continue;
      this.addEntity(new Entity(this.nextId++, 'landing-pad', px, py, 0));
      this.toast('Your rocket silo came with a landing pad. Space platforms drop cargo on it.', 5);
      return;
    }
    if (!this.remote) {
      this.inv.add('landing-pad', 1);
      this.toast('Your rocket silo came with a landing pad: it is in your inventory.', 5);
    }
  }

  addEntity(e: Entity) {
    this.ents.set(e.id, e);
    this.nextId = Math.max(this.nextId, e.id + 1);
    const d = e.def;
    this.mark(e, e.id);
    if (d.kind === 'pole') this.connectPole(e);
    if (d.kind === 'belt') this.updateCurves(e.x, e.y);
    this.netsDirty = true;
    clearGhosts(this, e);
    if (d.kind === 'monument' && !this.won) {
      this.won = true;
      this.events.push('win');
    }
  }

  /** Removes an entity and returns everything it held (including itself). */
  remove(e: Entity): [ItemId, number][] {
    const d = e.def;
    const out: [ItemId, number][] = [[d.item, 1]];
    const add = (item: ItemId | null | undefined, n = 1) => {
      if (item && n > 0) out.push([item, n]);
    };
    if (e.fuel) add(e.fuel.item, e.fuel.n);
    if (e.output) add(e.output.item, e.output.n);
    for (const [k, v] of Object.entries(e.input)) add(k as ItemId, v ?? 0);
    if (e.crafting) {
      const r = RECIPE_BY_ID[e.crafting];
      if (r) for (const [it, n] of r.ing) add(it, n);
    }
    if (e.inv) for (const s of e.inv.slots) if (s) add(s.item, s.n);
    if (e.inv2) for (const s of e.inv2.slots) if (s) add(s.item, s.n);
    for (const b of e.items) add(b.item);
    add(e.held, e.held ? Math.max(1, e.heldN) : 0);
    add(e.pending);
    this.ents.delete(e.id);
    this.mark(e, 0);
    if (d.kind === 'pole') {
      for (const id of e.wire) {
        const o = this.ents.get(id);
        if (o) o.wire = o.wire.filter((w) => w !== e.id);
      }
    }
    if (d.kind === 'belt') this.updateCurves(e.x, e.y);
    this.netsDirty = true;
    return out;
  }

  rotate(e: Entity) {
    if (!e.def.rotatable) return;
    if (e.def.ug) {
      // an underground belt flips between going in and coming out
      e.recipe = e.recipe === 'out' ? null : 'out';
      return;
    }
    this.turn(e, ((e.dir + 1) % 4) as Dir);
  }

  /**
   * Points an entity a new way. One that isn't square (the splitter) turns about its first tile
   * and only if the tiles it would swing onto are free; returns whether it turned.
   */
  turn(e: Entity, dir: Dir): boolean {
    if (e.w !== e.h) {
      if (!this.canPlace(e.type, e.x, e.y, dir, e.id)) return false;
      this.mark(e, 0);
      e.dir = dir;
      this.mark(e, e.id);
      return true;
    }
    e.dir = dir;
    if (e.def.kind === 'belt') this.updateCurves(e.x, e.y);
    return true;
  }

  /** Writes `id` into every grid tile the entity covers. */
  private mark(e: Entity, id: number) {
    for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) this.grid[(e.y + j) * WORLD + e.x + i] = id;
  }

  private connectPole(e: Entity) {
    const near: [number, Entity][] = [];
    for (const o of this.ents.values()) {
      if (o === e || o.def.kind !== 'pole') continue;
      const d = Math.hypot(o.cx - e.cx, o.cy - e.cy);
      if (d <= Math.min(e.def.wireReach ?? POLE_WIRE_REACH, o.def.wireReach ?? POLE_WIRE_REACH)) near.push([d, o]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, o] of near.slice(0, 2)) {
      e.wire.push(o.id);
      o.wire.push(e.id);
    }
  }

  // ---------- belts ----------

  /** Is there a belt at (x,y) whose output points into tile (tx,ty)? */
  private beltFeeds(x: number, y: number, tx: number, ty: number): boolean {
    const e = this.entAt(x, y);
    return !!e && e.def.kind === 'belt' && x + DX[e.dir] === tx && y + DY[e.dir] === ty;
  }

  updateCurves(cx: number, cy: number) {
    for (let y = cy - 1; y <= cy + 1; y++)
      for (let x = cx - 1; x <= cx + 1; x++) {
        const e = this.entAt(x, y);
        if (!e || e.def.kind !== 'belt') continue;
        const back = ((e.dir + 2) % 4) as Dir;
        e.curve = -1;
        if (this.beltFeeds(x + DX[back], y + DY[back], x, y)) continue;
        const left = ((e.dir + 3) % 4) as Dir, right = ((e.dir + 1) % 4) as Dir;
        const fl = this.beltFeeds(x + DX[left], y + DY[left], x, y);
        const fr = this.beltFeeds(x + DX[right], y + DY[right], x, y);
        if (fl !== fr) e.curve = fl ? left : right;
      }
  }

  /** Can an item enter this belt at `pos`? */
  beltRoom(e: Entity, pos: number): boolean {
    for (const b of e.items) if (Math.abs(b.pos - pos) < BELT_SPACING - 1e-6) return false;
    return true;
  }

  beltPut(e: Entity, item: ItemId, pos: number): boolean {
    if (!this.beltRoom(e, pos)) return false;
    const it = { item, pos };
    let i = 0;
    while (i < e.items.length && e.items[i].pos < pos) i++;
    e.items.splice(i, 0, it);
    return true;
  }

  private updateBelt(e: Entity) {
    const items = e.items;
    if (!items.length) return;
    const v = (e.def.speed ?? 1.875) / TPS;
    for (let i = items.length - 1; i >= 0; i--) {
      const b = items[i];
      const limit = i === items.length - 1 ? 1 : items[i + 1].pos - BELT_SPACING;
      b.pos = Math.min(b.pos + v, Math.max(b.pos, limit));
      if (i === items.length - 1 && b.pos >= 1) {
        if (e.def.ug && e.recipe !== 'out') {
          // underground entrance: the item pops out of the paired exit
          const exit = this.ugExit(e);
          if (exit && this.beltRoom(exit, 0)) {
            items.pop();
            this.beltPut(exit, b.item, 0);
          }
          b.pos = Math.min(b.pos, 1);
          continue;
        }
        const nx = e.x + DX[e.dir], ny = e.y + DY[e.dir];
        const n = this.entAt(nx, ny);
        if (n && n.def.kind === 'splitter' && n.dir === e.dir) {
          if (n.items.length < SPLITTER_HOLD) {
            items.pop();
            n.items.push({ item: b.item, pos: 0 });
          }
        } else if (n && n.def.kind === 'belt' && n.dir !== (e.dir + 2) % 4) {
          const straight = n.dir === e.dir || n.curve === ((e.dir + 2) % 4);
          const entry = straight ? 0 : 0.5;
          if (this.beltRoom(n, entry)) {
            items.pop();
            this.beltPut(n, b.item, entry);
          }
        }
        b.pos = Math.min(b.pos, 1);
      }
    }
  }

  /** The exit of an underground entrance: the first underground belt ahead, up to 5 tiles. */
  ugExit(e: Entity): Entity | null {
    for (let k = 1; k <= 5; k++) {
      const o = this.entAt(e.x + DX[e.dir] * k, e.y + DY[e.dir] * k);
      if (o && o.def.ug && o.dir === e.dir) return o.recipe === 'out' ? o : null;
    }
    return null;
  }

  /** Decides whether a new underground belt is an exit (an entrance points at it from behind). */
  private ugPair(e: Entity) {
    for (let k = 1; k <= 5; k++) {
      const o = this.entAt(e.x - DX[e.dir] * k, e.y - DY[e.dir] * k);
      if (o && o.def.ug && o.dir === e.dir) {
        e.recipe = o.recipe === 'out' ? null : 'out';
        return;
      }
    }
    e.recipe = null;
  }

  /**
   * The splitter is two tiles wide. Belts run into either tile from behind, and it hands items
   * out in turn to the belts in front of its two tiles. If one side is blocked, everything goes
   * out the other.
   */
  private updateSplitter(e: Entity) {
    if (!e.items.length) return;
    const fx = DX[e.dir], fy = DY[e.dir];
    for (let k = 0; k < 2; k++) {
      const side = (e.cursor + k) % 2;
      const tx = e.x + (side ? e.w - 1 : 0) + fx, ty = e.y + (side ? e.h - 1 : 0) + fy;
      const n = this.entAt(tx, ty);
      if (!n || n.def.kind !== 'belt' || n.dir === (e.dir + 2) % 4) continue;
      const entry = n.dir === e.dir ? 0 : 0.5;
      if (this.beltPut(n, e.items[0].item, entry)) {
        e.items.shift();
        e.cursor = (side + 1) % 2;
        e.working = true;
        return;
      }
    }
    e.working = false;
  }

  // ---------- item exchange ----------

  isFuel(item: ItemId) {
    return !!ITEMS[item].fuel && item !== 'wooden-chest';
  }

  usesFuel(e: Entity) {
    const d = e.def;
    return (!!d.power && !d.electric) || d.kind === 'generator';
  }

  /**
   * How many of `item` this entity would take. `hand` is a player insert, which may fill more
   * than an inserter would.
   */
  accepts(e: Entity, item: ItemId, hand = false): number {
    const d = e.def;
    const stack = ITEMS[item].stack;
    if (d.kind === 'chest') return e.inv!.space(item);
    if (d.kind === 'belt') return this.beltRoom(e, 0.5) ? 1 : 0;
    if (this.usesFuel(e) && this.isFuel(item)) {
      if (e.fuel && e.fuel.item !== item) return 0;
      const have = e.fuel?.n ?? 0;
      const cap = hand ? stack : d.kind === 'inserter' ? 1 : 5;
      return Math.max(0, cap - have);
    }
    if (d.kind === 'furnace') {
      const r = SMELT_BY_INPUT[item];
      if (!r || !this.unlocked(r)) return 0;
      const cur = Object.keys(e.input).find((k) => (e.input[k as ItemId] ?? 0) > 0);
      if (cur && cur !== item) return 0;
      if (e.output && e.output.item !== r.out) return 0;
      const have = e.input[item] ?? 0;
      const cap = hand ? stack : r.ing[0][1] * INPUT_BUFFER_CRAFTS + 1;
      return Math.max(0, cap - have);
    }
    if (d.kind === 'assembler') {
      const r = e.recipe ? RECIPE_BY_ID[e.recipe] : null;
      if (!r) return 0;
      const ing = r.ing.find(([it]) => it === item);
      if (!ing) return 0;
      const have = e.input[item] ?? 0;
      const cap = hand ? stack : ing[1] * INPUT_BUFFER_CRAFTS;
      return Math.max(0, cap - have);
    }
    if (d.kind === 'turret') {
      if (item !== d.ammo && !(item === 'piercing-ammo' && d.ammo === 'owen-ammo')) return 0;
      return Math.max(0, (hand ? stack : 10) - (e.input[item] ?? 0));
    }
    if (d.kind === 'lab') {
      if (!SCIENCE_PACKS.includes(item)) return 0;
      const have = e.input[item] ?? 0;
      return Math.max(0, (hand ? stack : 4) - have);
    }
    if (d.kind === 'silo') {
      if (item === 'rocket-part' || item === 'rocket-fuel') return Math.max(0, (hand ? 20 : 11) - (e.input[item] ?? 0));
      // robo arms can load science packs (and anything else) into the payload, for automated platforms
      return e.inv!.space(item);
    }
    if (d.kind === 'recycler') return item === 'debris' ? Math.max(0, (hand ? stack : 5) - (e.input.debris ?? 0)) : 0;
    if (d.kind === 'roboport') return item === 'robot' ? Math.max(0, 50 - (e.input.robot ?? 0)) : 0;
    return 0;
  }

  /** Inserts up to n; returns how many went in. */
  insert(e: Entity, item: ItemId, n: number, hand = false): number {
    const k = Math.min(n, this.accepts(e, item, hand));
    if (k <= 0) return 0;
    const d = e.def;
    if (d.kind === 'chest') return e.inv!.add(item, k);
    if (d.kind === 'belt') return this.beltPut(e, item, 0.5) ? 1 : 0;
    if (this.usesFuel(e) && this.isFuel(item)) {
      if (e.fuel) e.fuel.n += k;
      else e.fuel = { item, n: k };
      return k;
    }
    if (d.kind === 'silo' && item !== 'rocket-part' && item !== 'rocket-fuel') return e.inv!.add(item, k);
    e.input[item] = (e.input[item] ?? 0) + k;
    return k;
  }

  /** Inserter pickup: removes and returns one item for which `want` is true. */
  take(e: Entity, want: (item: ItemId) => boolean): ItemId | null {
    const d = e.def;
    if (d.kind === 'chest') {
      const it = e.inv!.firstItem(want);
      if (it) e.inv!.remove(it, 1);
      return it;
    }
    if (d.kind === 'belt') {
      for (let i = e.items.length - 1; i >= 0; i--) {
        const b = e.items[i];
        if (want(b.item)) {
          e.items.splice(i, 1);
          return b.item;
        }
      }
      return null;
    }
    if (d.kind === 'silo') {
      const it = e.inv2!.firstItem(want);
      if (it) e.inv2!.remove(it, 1);
      return it;
    }
    if (d.kind === 'recycler') {
      const it = e.inv!.firstItem(want);
      if (it) e.inv!.remove(it, 1);
      return it;
    }
    if ((d.kind === 'furnace' || d.kind === 'assembler' || d.kind === 'drill') && e.output && want(e.output.item)) {
      const it = e.output.item;
      e.output.n--;
      if (e.output.n <= 0) e.output = null;
      return it;
    }
    return null;
  }

  private addOutput(e: Entity, item: ItemId, n: number) {
    if (e.output) e.output.n += n;
    else e.output = { item, n };
    this.produced[item] = (this.produced[item] ?? 0) + n;
  }

  // ---------- energy ----------

  /** Draws `joules` from a burner entity; returns fraction 0..1 obtained. */
  private burnerDraw(e: Entity, joules: number): number {
    if (e.burn < joules && e.fuel) {
      e.burn += ITEMS[e.fuel.item].fuel ?? 0;
      e.fuel.n--;
      if (e.fuel.n <= 0) e.fuel = null;
    }
    if (e.burn <= 0) return 0;
    const got = Math.min(e.burn, joules);
    e.burn -= got;
    return got / joules;
  }

  /** Energy for this tick, as a speed multiplier. */
  private energy(e: Entity, scale = 1): number {
    const d = e.def;
    if (!d.power) return 1;
    if (d.electric) return e.sat;
    return this.burnerDraw(e, (d.power * scale) / TPS);
  }

  private rebuildNets() {
    this.netsDirty = false;
    rebuildFluids(this);
    const poles = [...this.ents.values()].filter((e) => e.def.kind === 'pole');
    for (const p of poles) p.net = -1;
    let n = 0;
    for (const p of poles) {
      if (p.net >= 0) continue;
      const stack = [p];
      p.net = n;
      while (stack.length) {
        const q = stack.pop()!;
        for (const id of q.wire) {
          const o = this.ents.get(id);
          if (o && o.net < 0) {
            o.net = n;
            stack.push(o);
          }
        }
      }
      n++;
    }
    this.netCount = n;
    for (const e of this.ents.values()) {
      const d = e.def;
      if (d.kind === 'pole') continue;
      e.net = -1;
      if (!d.electric && d.kind !== 'generator' && d.kind !== 'solar' && d.kind !== 'battery') continue;
      for (const p of poles) {
        const r = p.def.supply ?? POLE_SUPPLY_RADIUS;
        if (e.x < p.cx + r && e.x + e.w > p.cx - r && e.y < p.cy + r && e.y + e.h > p.cy - r) {
          e.net = p.net;
          break;
        }
      }
    }
  }

  private wantsPower(e: Entity): number {
    const d = e.def;
    if (!d.electric || !d.power || e.net < 0) return 0;
    switch (d.kind) {
      case 'inserter': return e.phase === 'pick' ? d.power * 0.05 : d.power;
      case 'drill': return e.pending ? 0 : d.power;
      case 'assembler': return e.crafting ? d.power : d.power * 0.03;
      case 'lab': return e.crafting ? d.power : d.power * 0.03;
      case 'turret': return e.progress < 1 ? d.power : d.power * 0.01;
      case 'lamp': return this.daylight() < 0.6 ? d.power : 0;
      case 'pumpjack': return e.working || e.status === '' ? d.power : d.power * 0.03;
      case 'silo': return e.crafting ? d.power : d.power * 0.02;
      case 'roboport': return d.power;
    }
    return d.power;
  }

  private updatePower() {
    if (this.netsDirty) this.rebuildNets();
    const n = this.netCount;
    const demand = new Array(n).fill(0);
    const supply = new Array(n).fill(0);
    const light = this.daylight();
    const gm = genMult(this);
    const batts: Entity[] = [];
    const out = new Array(n).fill(0); // what batteries could give, watts
    const room = new Array(n).fill(0); // what batteries could take, watts
    for (const e of this.ents.values()) {
      if (e.net < 0) continue;
      const d = e.def;
      if (d.kind === 'generator') {
        if ((e.burn > 0 || e.fuel) && (!d.steam || fluidAround(this, e, 'water') > 0)) supply[e.net] += d.output! * gm;
      } else if (d.kind === 'solar') {
        supply[e.net] += d.output! * light;
      } else if (d.kind === 'battery') {
        batts.push(e);
        out[e.net] += Math.min(d.rate!, e.burn * TPS);
        room[e.net] += Math.min(d.rate!, (d.capacity! - e.burn) * TPS);
      } else demand[e.net] += this.wantsPower(e);
    }
    // batteries fill up from spare power and help out when there isn't enough
    const give = demand.map((dm, i) => Math.max(0, Math.min(out[i], dm - supply[i])));
    const take = demand.map((dm, i) => Math.max(0, Math.min(room[i], supply[i] - dm)));
    for (const e of batts) {
      const d = e.def;
      const i = e.net;
      const myOut = Math.min(d.rate!, e.burn * TPS), myRoom = Math.min(d.rate!, (d.capacity! - e.burn) * TPS);
      if (give[i] > 0 && out[i] > 0) e.burn -= (myOut * (give[i] / out[i])) / TPS;
      if (take[i] > 0 && room[i] > 0) e.burn += (myRoom * (take[i] / room[i])) / TPS;
      e.burn = Math.max(0, Math.min(d.capacity!, e.burn));
      e.working = give[i] > 0 || take[i] > 0;
      e.status = `Charge ${Math.round((e.burn / d.capacity!) * 100)}%` + (give[i] > 0 ? ' · helping out' : take[i] > 0 ? ' · charging' : '');
    }
    for (const e of this.ents.values()) if (e.def.kind === 'battery' && e.net < 0) e.status = 'Not connected to a power pole';
    for (let i = 0; i < n; i++) {
      supply[i] += give[i];
      demand[i] += take[i];
    }
    const sat = demand.map((dm, i) => (dm <= 0 ? 1 : Math.min(1, supply[i] / dm)));
    // generators only burn for what isn't covered by solar and batteries
    const load = demand.map((dm, i) => {
      const gen = supply[i] - give[i];
      return gen <= 0 ? 0 : Math.min(1, Math.max(0, dm) / supply[i]);
    });
    for (const e of this.ents.values()) {
      const d = e.def;
      if (d.electric) e.sat = e.net >= 0 && supply[e.net] > 0 ? sat[e.net] : 0;
      if (d.kind === 'generator' && e.net >= 0) {
        const want = load[e.net] * d.output! * gm / TPS;
        if (d.steam) {
          // a steam engine burns half the fuel, but boils water to do it
          const water = fluidAround(this, e, 'water');
          e.working = want > 0 && water > 0 && this.burnerDraw(e, want / 2) > 0;
          if (e.working) drawFluid(this, e, 'water', (30 * load[e.net]) / TPS);
          e.status = !e.fuel && e.burn <= 0 ? 'No fuel' : water <= 0 ? 'No water: connect a pipe from an offshore pump' : load[e.net] > 0 ? `Supplying ${Math.round(load[e.net] * 100)}%` : 'Idle';
        } else {
          e.working = want > 0 && this.burnerDraw(e, want) > 0;
          e.status = !e.fuel && e.burn <= 0 ? 'No fuel' : load[e.net] > 0 ? `Supplying ${Math.round(load[e.net] * 100)}%` : 'Idle';
        }
      } else if (d.kind === 'generator') {
        e.status = 'Not connected to a power pole';
      }
      if (d.kind === 'solar') {
        e.working = e.net >= 0 && light > 0;
        e.status = e.net < 0 ? 'Not connected to a power pole' : `Output ${Math.round(light * 60)} kW`;
      }
    }
    this.netSat = sat;
    this.netDemand = demand;
    this.netSupply = supply;
  }

  // ---------- entity updates ----------

  private updateDrill(e: Entity) {
    const d = e.def;
    if (e.pending) {
      const [ox, oy] = drillOut(e);
      const t = this.entAt(ox, oy);
      if (t && this.insert(t, e.pending, 1) === 1) e.pending = null;
      else if (!t && (!e.output || (e.output.item === e.pending && e.output.n < 50))) {
        // nothing in front: keep the ore inside until someone collects it
        if (e.output) e.output.n++;
        else e.output = { item: e.pending, n: 1 };
        e.pending = null;
      } else {
        e.working = false;
        e.status = t ? 'Output full' : 'Nothing to output into';
        return;
      }
    }
    const area = d.area ?? e.w;
    const o = (area - e.w) / 2;
    // find a tile with ore, continuing from the last one
    let tx = -1, ty = -1;
    for (let k = 0; k < area * area; k++) {
      const c = (e.cursor + k) % (area * area);
      const x = e.x - o + (c % area), y = e.y - o + Math.floor(c / area);
      if (this.world.inside(x, y) && this.world.res[y * WORLD + x]) {
        tx = x;
        ty = y;
        e.cursor = c;
        break;
      }
    }
    if (tx < 0) {
      e.working = false;
      e.status = 'No resources left';
      return;
    }
    const en = this.energy(e);
    if (en <= 0) {
      e.working = false;
      e.status = d.electric ? (e.net < 0 ? 'Not connected to power' : 'No power') : 'No fuel';
      return;
    }
    e.working = true;
    e.status = 'Mining';
    e.anim += en;
    e.progress += (en * (d.speed ?? 0.25) * drillSpeed(this)) / TPS;
    if (e.progress >= 1) {
      e.progress -= 1;
      const kind = this.world.res[ty * WORLD + tx] as Res;
      // productivity: now and then a free ore that doesn't use up the patch
      e.extra += miningProd(this);
      if (e.extra >= 1) e.extra -= 1;
      else this.world.mineRes(tx, ty);
      e.cursor++;
      e.pending = RES_ITEM[kind] as ItemId;
      this.produced[e.pending] = (this.produced[e.pending] ?? 0) + 1;
    }
  }

  private updateFurnace(e: Entity) {
    const d = e.def;
    if (!e.crafting) {
      const item = Object.keys(e.input).find((k) => (e.input[k as ItemId] ?? 0) > 0) as ItemId | undefined;
      const r = item ? SMELT_BY_INPUT[item] : undefined;
      if (!item || !r) {
        e.working = false;
        e.status = 'Waiting for ore';
        return;
      }
      if ((e.input[item] ?? 0) < r.ing[0][1]) {
        e.working = false;
        e.status = 'Waiting for more ' + ITEMS[item].name.toLowerCase();
        return;
      }
      if (e.output && (e.output.item !== r.out || e.output.n >= ITEMS[r.out].stack)) {
        e.working = false;
        e.status = 'Output full';
        return;
      }
      e.input[item]! -= r.ing[0][1];
      if (!e.input[item]) delete e.input[item];
      e.crafting = r.id;
      e.progress = 0;
    }
    const r = RECIPE_BY_ID[e.crafting];
    const en = this.energy(e);
    if (en <= 0) {
      e.working = false;
      e.status = d.electric ? (e.net < 0 ? 'Not connected to power' : 'No power') : 'No fuel';
      return;
    }
    e.working = true;
    e.status = 'Smelting ' + ITEMS[r.out].name;
    e.progress += (en * (d.speed ?? 1)) / TPS / r.time;
    if (e.progress >= 1) {
      this.addOutput(e, r.out, r.count);
      e.crafting = null;
      e.progress = 0;
    }
  }

  private updateAssembler(e: Entity) {
    const d = e.def;
    const r = e.recipe ? RECIPE_BY_ID[e.recipe] : null;
    // liquids it made go out into the pipes next to it
    for (const k of Object.keys(e.fbox) as ItemId[]) {
      const left = e.fbox[k]!;
      if (left > 0) e.fbox[k] = left - pushFluid(this, e, k, left);
      if (!(e.fbox[k]! > 0.001)) delete e.fbox[k];
    }
    if (!r) {
      e.working = false;
      e.status = 'Choose a recipe';
      return;
    }
    if (!e.crafting) {
      const stuck = (Object.keys(e.fbox) as ItemId[])[0];
      if (stuck) {
        e.working = false;
        e.status = `${ITEMS[stuck].name} has nowhere to go: connect an empty pipe or a pipe container`;
        return;
      }
      if (!ITEMS[r.out].fluid && e.output && e.output.n >= Math.max(r.count * 4, 10)) {
        e.working = false;
        e.status = 'Output full';
        return;
      }
      const missing = r.ing.find(([it, n]) => !ITEMS[it].fluid && (e.input[it] ?? 0) < n);
      if (missing) {
        e.working = false;
        e.status = 'Needs ' + ITEMS[missing[0]].name.toLowerCase();
        return;
      }
      const dry = r.ing.find(([it, n]) => ITEMS[it].fluid && fluidAround(this, e, it) < n);
      if (dry) {
        e.working = false;
        e.status = `Needs ${dry[1]} ${ITEMS[dry[0]].name.toLowerCase()} from a pipe`;
        return;
      }
      for (const [it, n] of r.ing) {
        if (ITEMS[it].fluid) {
          drawFluid(this, e, it, n);
          continue;
        }
        e.input[it]! -= n;
        if (!e.input[it]) delete e.input[it];
      }
      e.crafting = r.id;
      e.progress = 0;
    }
    const en = this.energy(e);
    if (en <= 0) {
      e.working = false;
      e.status = e.net < 0 ? 'Not connected to power' : 'No power';
      return;
    }
    e.working = true;
    e.status = 'Making ' + ITEMS[r.out].name;
    e.anim += en;
    e.progress += (en * (d.speed ?? 0.75)) / TPS / r.time;
    if (e.progress >= 1) {
      e.extra += asmProd(this);
      let bonus = 0;
      if (e.extra >= 1) {
        e.extra -= 1;
        bonus = r.count;
      }
      for (const [it, n] of [[r.out, r.count + bonus], ...(r.extra ?? [])] as [ItemId, number][]) {
        if (ITEMS[it].fluid) {
          e.fbox[it] = (e.fbox[it] ?? 0) + n;
          this.produced[it] = (this.produced[it] ?? 0) + n;
        } else this.addOutput(e, it, n);
      }
      e.crafting = null;
      e.progress = 0;
    }
  }

  /** Offshore pump: water into the pipes beside it. */
  private updatePump(e: Entity) {
    // on Magmora the lakes are lava
    const lava = this.world.planet === 1;
    const put = pushFluid(this, e, lava ? 'lava' : 'water', (e.def.speed ?? 600) / TPS);
    e.working = put > 0;
    e.status = e.ports.length ? (put > 0 ? (lava ? 'Pumping lava' : 'Pumping water') : 'Pipes are full') : 'Connect a pipe to it';
    if (e.working) e.anim++;
  }

  /** Pump jack: crude oil into the pipes beside it. */
  private updatePumpjack(e: Entity) {
    const oil = this.oilUnder(e.x, e.y, e.w, e.h);
    if (!e.ports.length) {
      e.working = false;
      e.status = 'Connect a pipe to it';
      return;
    }
    if (e.net < 0 || e.sat <= 0) {
      e.working = false;
      e.status = e.net < 0 ? 'Not connected to power' : 'No power';
      return;
    }
    const put = pushFluid(this, e, 'crude-oil', ((e.def.speed ?? 10) * oil * e.sat * drillSpeed(this)) / TPS);
    e.working = put > 0;
    if (put > 0) this.produced['crude-oil'] = (this.produced['crude-oil'] ?? 0) + put;
    e.status = put > 0 ? `Pumping ${Math.round(oil * 100)}% speed` : 'Pipes are full';
    if (e.working) e.anim += e.sat;
  }

  private updateLab(e: Entity) {
    const tech = this.research ? TECH_BY_ID[this.research] : null;
    if (!tech) {
      e.working = false;
      e.status = 'No research chosen (press T)';
      return;
    }
    if (!e.crafting || e.crafting !== tech.id) {
      const missing = tech.packs.find((p) => (e.input[p] ?? 0) < 1);
      if (missing) {
        e.working = false;
        e.status = 'Needs ' + ITEMS[missing].name.toLowerCase();
        return;
      }
      for (const p of tech.packs) {
        e.input[p]! -= 1;
        if (!e.input[p]) delete e.input[p];
      }
      e.crafting = tech.id;
      e.progress = 0;
    }
    const en = this.energy(e);
    if (en <= 0) {
      e.working = false;
      e.status = e.net < 0 ? 'Not connected to power' : 'No power';
      return;
    }
    e.working = true;
    e.status = 'Researching ' + tech.name;
    e.anim += en;
    e.progress += (en * labSpeed(this)) / TPS / tech.time;
    if (e.progress >= 1) {
      e.crafting = null;
      e.progress = 0;
      this.researchUnits[tech.id] = (this.researchUnits[tech.id] ?? 0) + 1;
      if (this.researchUnits[tech.id] >= this.techUnits(tech.id)) this.finishResearch(tech.id);
    }
  }

  private finishResearch(id: string) {
    const t = TECH_BY_ID[id];
    this.researched.add(id);
    this.research = null;
    if (t.infinite) {
      // done one level: the next one costs more, and the labs keep going on it
      this.levels[id] = this.level(id) + 1;
      this.researchUnits[id] = 0;
      this.research = id;
    }
    this.applyBonuses();
    this.toast(`Research complete: ${t.name}${t.infinite ? ` ${this.level(id)}` : ''}`, 5);
    this.events.push('research');
    for (const e of this.ents.values()) if (e.def.kind === 'lab' && e.crafting === id) e.crafting = null;
  }

  private updateInserter(e: Entity) {
    const d = e.def;
    const reach = d.reach ?? 1;
    const sx = e.x - DX[e.dir] * reach, sy = e.y - DY[e.dir] * reach;
    const tx = e.x + DX[e.dir] * reach, ty = e.y + DY[e.dir] * reach;
    const dst = this.entAt(tx, ty);
    const step = ((d.speed ?? 0.85) * 2) / TPS;
    if (e.phase === 'pick') {
      e.working = false;
      const src = this.entAt(sx, sy);
      if (!src || !dst || src === dst) {
        e.status = !src ? 'Nothing to pick up from' : 'Nothing to drop into';
        return;
      }
      if (d.electric && e.sat <= 0) {
        e.status = e.net < 0 ? 'Not connected to power' : 'No power';
        return;
      }
      if (!d.electric && e.burn <= 0 && !e.fuel) {
        // A burner arm with no fuel can still grab fuel for itself.
        const it = this.take(src, (i) => this.isFuel(i));
        if (it) {
          e.fuel = { item: it, n: 1 };
        } else {
          e.status = 'No fuel';
          return;
        }
      }
      const filter = d.filter ? e.recipe : null;
      if (d.filter && !filter) {
        e.status = 'Pick an item to move';
        return;
      }
      const it = this.take(src, (i) => (!filter || i === filter) && this.accepts(dst, i) > 0);
      if (!it) {
        e.status = 'Waiting for items';
        return;
      }
      if (!d.electric && !e.fuel && this.isFuel(it)) {
        // fuel-up: a burner arm keeps a spare piece of fuel for itself before passing any on
        e.fuel = { item: it, n: 1 };
        e.status = 'Fueling up';
        return;
      }
      e.held = it;
      e.heldN = 1;
      // stack grabbers grab a few more of the same thing
      for (let k = armStack(this); e.heldN < k && this.accepts(dst, it) > e.heldN; ) {
        if (this.take(src, (i) => i === it) !== it) break;
        e.heldN++;
      }
      e.phase = 'swing';
      e.t = 0;
    }
    if (!d.electric && e.burn <= 0 && !e.fuel && e.held && this.isFuel(e.held)) {
      // ran dry mid-swing while carrying fuel: burn what it's holding
      e.fuel = { item: e.held, n: 1 };
      e.held = null;
      e.phase = 'back';
    }
    const en = this.energy(e);
    if (en <= 0) {
      e.status = d.electric ? 'No power' : 'No fuel';
      return;
    }
    e.working = true;
    e.status = 'Working';
    if (e.phase === 'swing') {
      e.t += step * en;
      if (e.t >= 1) {
        e.t = 1;
        e.phase = 'drop';
      }
    }
    if (e.phase === 'drop') {
      if (!e.held) e.phase = 'back';
      else if (dst && (e.heldN = Math.max(1, e.heldN) - this.insert(dst, e.held, Math.max(1, e.heldN))) <= 0) {
        e.held = null;
        e.heldN = 1;
        e.phase = 'back';
      } else if (!e.def.electric && !e.fuel && e.burn <= 0 && this.isFuel(e.held)) {
        e.fuel = { item: e.held, n: 1 };
        e.held = null;
        e.phase = 'back';
      } else {
        e.status = 'Waiting for space';
        e.working = false;
        return;
      }
    }
    if (e.phase === 'back') {
      e.t -= step * en;
      if (e.t <= 0) {
        e.t = 0;
        e.phase = 'pick';
      }
    }
  }

  // ---------- hand crafting ----------

  /** Hand recipe that makes this item (first unlocked one). */
  handRecipeFor(item: ItemId): Recipe | null {
    return RECIPES.find((r) => r.out === item && r.hand && this.unlocked(r)) ?? null;
  }

  /** Plans `times` crafts of a recipe, including intermediates. Returns ordered jobs or null. */
  planCraft(recipe: Recipe, times: number): CraftJob[] | null {
    const sim = new Map<ItemId, number>();
    for (const s of this.inv.slots) if (s) sim.set(s.item, (sim.get(s.item) ?? 0) + s.n);
    // queued jobs will consume their ingredients too; reserve them
    for (const j of this.craftQueue) {
      const r = RECIPE_BY_ID[j.recipe];
      for (const [it, n] of r.ing) sim.set(it, (sim.get(it) ?? 0) - n * j.count);
      sim.set(r.out, (sim.get(r.out) ?? 0) + r.count * j.count);
    }
    const jobs: CraftJob[] = [];
    const need = (r: Recipe, k: number, depth: number): boolean => {
      if (depth > 6) return false;
      for (const [it, n] of r.ing) {
        const want = n * k;
        const have = Math.max(0, sim.get(it) ?? 0);
        if (have < want) {
          const sub = this.handRecipeFor(it);
          if (!sub) return false;
          const times = Math.ceil((want - have) / sub.count);
          if (!need(sub, times, depth + 1)) return false;
          jobs.push({ recipe: sub.id, count: times });
          sim.set(it, (sim.get(it) ?? 0) + sub.count * times);
        }
        sim.set(it, (sim.get(it) ?? 0) - want);
      }
      return true;
    };
    if (!need(recipe, times, 0)) return null;
    jobs.push({ recipe: recipe.id, count: times });
    return jobs;
  }

  /** Largest count up to `max` that can be crafted right now. */
  craftable(recipe: Recipe, max = 50): number {
    if (!this.planCraft(recipe, 1)) return 0;
    let lo = 1, hi = max;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (this.planCraft(recipe, mid)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  queueCraft(recipe: Recipe, times: number): boolean {
    const jobs = this.planCraft(recipe, times);
    if (!jobs) return false;
    for (const j of jobs) {
      const last = this.craftQueue[this.craftQueue.length - 1];
      if (last && last.recipe === j.recipe && jobs.length === 1) last.count += j.count;
      else this.craftQueue.push(j);
    }
    return true;
  }

  private updateCrafting() {
    const job = this.craftQueue[0];
    if (!job) return;
    const r = RECIPE_BY_ID[job.recipe];
    if (this.craftProgress === 0) {
      if (r.ing.some(([it, n]) => this.inv.count(it) < n)) {
        // ingredients vanished (used elsewhere): drop the job
        this.craftQueue.shift();
        this.toast(`Not enough ingredients for ${ITEMS[r.out].name}`);
        return;
      }
      for (const [it, n] of r.ing) this.inv.remove(it, n);
      this.craftProgress = 1e-6;
    }
    this.craftProgress += craftSpeed(this) / TPS / r.time;
    if (this.craftProgress >= 1) {
      this.craftProgress = 0;
      const added = this.inv.add(r.out, r.count);
      this.produced[r.out] = (this.produced[r.out] ?? 0) + r.count;
      if (added < r.count) this.toast('Inventory full!');
      this.events.push('craft');
      job.count--;
      if (job.count <= 0) this.craftQueue.shift();
    }
  }

  cancelCraft(index: number) {
    const job = this.craftQueue[index];
    if (!job) return;
    if (index === 0 && this.craftProgress > 0) {
      const r = RECIPE_BY_ID[job.recipe];
      for (const [it, n] of r.ing) this.inv.add(it, n);
      this.craftProgress = 0;
    }
    this.craftQueue.splice(index, 1);
  }

  // ---------- player ----------

  movePlayer(mx: number, my: number) {
    if (this.playerDead || this.aboard) {
      this.pmoving = false;
      return;
    }
    if (this.cs.shootStop > 0) {
      // planted to shoot: no walking for a moment
      mx = 0;
      my = 0;
    }
    const under = this.entAt(Math.floor(this.px), Math.floor(this.py));
    const sp = (PLAYER_SPEED * bootsMult(this) * legsMult(this) * (under?.def.kind === 'floor' ? 1.3 : 1) * (this.jellyT > 0 ? 1.65 : 1) * (this.sprint ? 1.6 : 1) * (this.fun.chill > 0 ? 0.55 : 1)) / TPS;
    this.pmoving = mx !== 0 || my !== 0;
    if (this.pmoving) {
      const l = Math.hypot(mx, my);
      mx = (mx / l) * sp;
      my = (my / l) * sp;
      if (Math.abs(mx) > Math.abs(my)) this.pdir = mx > 0 ? 1 : 3;
      else this.pdir = my > 0 ? 2 : 0;
    }
    // belts carry the player
    if (under && under.def.kind === 'belt') {
      const v = (under.def.speed ?? 1.875) / TPS;
      mx += DX[under.dir] * v;
      my += DY[under.dir] * v;
    }
    if (mx && this.free(this.px + mx, this.py)) this.px += mx;
    if (my && this.free(this.px, this.py + my)) this.py += my;
  }

  free(x: number, y: number): boolean {
    const r = 0.28;
    for (const [cx, cy] of [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]]) {
      const tx = Math.floor(cx), ty = Math.floor(cy);
      if (!this.world.walkable(tx, ty)) return false;
      const e = this.entAt(tx, ty);
      if (e && solid(e.type)) return false;
    }
    return true;
  }

  // ---------- main tick ----------

  step() {
    this.tick++;
    this.stepFactory();
    updateSpace(this);
    stepAway(this);
    if (this.jellyT > 0) this.jellyT--;
    updateFun(this);
    this.updateCrafting();
    updateSuit(this);
    if (this.shooting && !this.playerDead && !this.aboard) playerFire(this, this.aim ?? undefined);
    updateCombat(this);
    this.updatePlayerLife();
    this.toasts = this.toasts.filter((t) => t.until > this.tick);
  }

  /** Power and machines on the planet that is swapped in (also runs for the planets you're not on). */
  stepFactory() {
    this.updatePower();
    for (const e of this.ents.values()) {
      switch (e.def.kind) {
        case 'belt': this.updateBelt(e); break;
        case 'inserter': this.updateInserter(e); break;
        case 'drill': this.updateDrill(e); break;
        case 'furnace': this.updateFurnace(e); break;
        case 'assembler': this.updateAssembler(e); break;
        case 'lab': if (!this.remote) this.updateLab(e); break;
        case 'splitter': this.updateSplitter(e); break;
        case 'lamp': e.working = e.sat > 0 && this.daylight() < 0.6; break;
        case 'pump': this.updatePump(e); break;
        case 'pumpjack': this.updatePumpjack(e); break;
        case 'silo': updateSilo(this, e); break;
        case 'roboport': if (!this.remote) updateRoboport(this, e); break;
        case 'recycler': updateRecycler(this, e); break;
      }
    }
    if (!this.remote && this.bots.length) updateBots(this);
  }

  // ---------- research ----------

  canResearch(id: string): boolean {
    const t = TECH_BY_ID[id];
    return !!t && (!this.researched.has(id) || !!t.infinite) && t.requires.every((r) => this.researched.has(r));
  }

  allResearched() {
    return TECHS.every((t) => this.researched.has(t.id));
  }

  private fitsOnLoad(e: Entity) {
    for (let j = 0; j < e.h; j++)
      for (let i = 0; i < e.w; i++) {
        const tx = e.x + i, ty = e.y + j;
        if (!this.world.inside(tx, ty) || this.grid[ty * WORLD + tx]) return false;
      }
    return true;
  }

  // ---------- save ----------

  serializeEnts() {
    spreadBack(this);
    return [...this.ents.values()].map((e) => ({
      ...(e.fluid ? { fl: e.fluid, fa: Math.round(e.famt * 10) / 10 } : {}),
      ...(Object.keys(e.fbox).length ? { fb: e.fbox } : {}),
      ...(e.inv2 ? { inv2: e.inv2.toJSON() } : {}),
      i: e.id, t: e.type, x: e.x, y: e.y, d: e.dir,
      f: e.fuel, b: e.burn, in: e.input, o: e.output, r: e.recipe, c: e.crafting, p: e.progress,
      inv: e.inv?.toJSON(), it: e.items, hp: e.hp, h: e.held, ...(e.heldN > 1 ? { hn: e.heldN } : {}), ph: e.phase, tt: e.t, pe: e.pending, cu: e.cursor, w: e.wire,
    }));
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  loadEnts(list: any[]) {
    this.ents.clear();
    this.grid.fill(0);
    const lost: [ItemId, number][] = [];
    // anything bigger than a tile goes last, so it can check the tiles beside it are free
    const big = (d: { t: EntityType; d: number }) => (ENTITIES[d.t] ? footprint(d.t, d.d).join() !== '1,1' : false);
    for (const d of [...list.filter((d) => !big(d)), ...list.filter(big)]) {
      if (!ENTITIES[d.t as EntityType]) continue;
      const e = new Entity(d.i, d.t, d.x, d.y, d.d);
      e.fuel = d.f ?? null;
      e.burn = d.b ?? 0;
      e.input = d.in ?? {};
      e.output = d.o ?? null;
      e.recipe = d.r ?? null;
      e.crafting = d.c ?? null;
      e.progress = d.p ?? 0;
      if (e.inv && d.inv) e.inv.load(d.inv);
      e.items = d.it ?? [];
      e.held = d.h ?? null;
      e.heldN = d.hn ?? 1;
      e.phase = d.ph ?? 'pick';
      e.t = d.tt ?? 0;
      e.pending = d.pe ?? null;
      e.cursor = d.cu ?? 0;
      e.wire = d.w ?? [];
      e.fluid = d.fl ?? null;
      e.famt = d.fa ?? 0;
      e.fbox = d.fb ?? {};
      if (e.inv2 && d.inv2) e.inv2.load(d.inv2);
      if (typeof d.hp === 'number') e.hp = d.hp;
      if (e.w * e.h > 1 && !this.fitsOnLoad(e)) {
        // a save from before the splitter was two tiles wide, with no room beside it now
        lost.push([e.def.item, 1]);
        continue;
      }
      this.ents.set(e.id, e);
      this.nextId = Math.max(this.nextId, e.id + 1);
      this.mark(e, e.id);
    }
    for (const [item, n] of lost) this.inv.add(item, n);
    for (const e of this.ents.values()) if (e.def.kind === 'belt') this.updateCurves(e.x, e.y);
    this.netsDirty = true;
  }

  serialize() {
    const ents = this.serializeEnts();
    return {
      v: 1,
      world: this.world.serialize(),
      tick: this.tick,
      ents,
      px: this.px, py: this.py,
      inv: this.inv.toJSON(),
      queue: this.craftQueue, cp: this.craftProgress,
      researched: [...this.researched], research: this.research, units: this.researchUnits,
      produced: this.produced, won: this.won,
      enemies: this.enemies,
      bugs: this.cs.bugs, nests: this.cs.nests, evo: this.cs.evolution, php: this.cs.playerHp,
      pol: Array.from(this.cs.pollution, (v) => Math.round(v * 100) / 100),
      kills: this.kills, nd: this.nestsDestroyed, pr: this.pistolRounds, gun: this.gun,
      exp: b64(packExplored(this.explored)),
      suit: suitToJSON(this.suit),
      adv: this.advanced,
      lv: this.levels,
      ...platformsToJSON(this),
      ghosts: this.ghosts,
      ...(this.surfaces.size ? { away: awayToJSON(this) } : {}),
      ...(this.jellyT ? { jt: this.jellyT } : {}),
      ...(this.aboard ? { ab: this.platforms.indexOf(this.aboard) } : {}),
      ...(this.advanced ? { apol: packPollution(this.cs.apol) } : {}),
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static load(s: any): Game {
    useRules(!!s.adv);
    const g = new Game(World.load({ ...s.world, adv: !!s.adv }));
    g.levels = s.lv ?? {};
    platformsFromJSON(g, s);
    g.jellyT = s.jt ?? 0;
    g.aboard = typeof s.ab === 'number' ? g.platforms[s.ab] ?? null : null;
    g.ghosts = Array.isArray(s.ghosts) ? s.ghosts.filter((x: Ghost) => ENTITIES[x.type]) : [];
    if (s.apol) unpackPollution(s.apol, g.cs.apol);
    g.tick = s.tick ?? 0;
    g.fun.nextMeteor = g.tick + 60 * 60 * 2;
    g.fun.nextStorm = g.tick + 60 * 40;
    g.px = s.px;
    g.py = s.py;
    g.inv.load(s.inv ?? []);
    g.craftQueue = (s.queue ?? []).filter((j: CraftJob) => RECIPE_BY_ID[j.recipe]);
    g.craftProgress = s.cp ?? 0;
    g.researched = new Set(s.researched ?? []);
    g.research = s.research ?? null;
    g.researchUnits = s.units ?? {};
    g.produced = s.produced ?? {};
    g.won = !!s.won;
    if (s.exp) unpackExplored(unb64(s.exp), g.explored);
    g.enemies = s.enemies ?? true;
    g.cs.bugs = s.bugs ?? [];
    g.cs.nests = s.nests ?? [];
    g.cs.nextBug = g.cs.bugs.reduce((m: number, b: { id: number }) => Math.max(m, b.id + 1), 1);
    g.cs.evolution = s.evo ?? 0;
    g.suit = suitFromJSON(s.suit);
    g.applyBonuses();
    g.cs.playerHp = s.php ?? g.maxHp();
    if (Array.isArray(s.pol)) g.cs.pollution.set(s.pol.slice(0, g.cs.pollution.length));
    g.kills = s.kills ?? 0;
    g.nestsDestroyed = s.nd ?? 0;
    g.pistolRounds = s.pr ?? 0;
    g.gun = s.gun ?? null;
    if (!('gun' in s)) {
      // saves from before the gun slot: put the best gun you carry in it
      const old = (['rail-gun', 'rocket-launcher', 'sniper', 'flamethrower'] as ItemId[]).find((it) => g.inv.count(it) > 0);
      if (old) {
        g.inv.remove(old, 1);
        g.gun = old;
      }
    }
    g.loadEnts(s.ents ?? []);
    g.netsDirty = true;
    awayFromJSON(g, s.away);
    return g;
  }
}

/** Items a splitter holds at once, waiting to go out. */
export const SPLITTER_HOLD = 4;

export function solid(type: EntityType): boolean {
  const k = ENTITIES[type].kind;
  return k !== 'belt' && k !== 'floor' && k !== 'splitter' && k !== 'mine';
}


/** Tile a drill drops its ore onto. */
export function drillOut(e: Entity): [number, number] {
  const { w, h } = e;
  switch (e.dir) {
    case 0: return [e.x + Math.floor((w - 1) / 2), e.y - 1];
    case 1: return [e.x + w, e.y + Math.floor((h - 1) / 2)];
    case 2: return [e.x + Math.ceil((w - 1) / 2), e.y + h];
    default: return [e.x - 1, e.y + Math.ceil((h - 1) / 2)];
  }
}

// Booty Man rules: heroes, the Booty Man who tags along, enemies, bosses, wands, MP and the special wizard. No drawing here (see render.ts).
import {
  BIOME_ENEMIES, BOSSES, BOULDER_HP, CHEST_GEAR, DOZEN, DOZEN_HEARTS, DOZEN_WAVE, ENEMIES, GEAR, GOAL, GROUND_BUFFS, GROUND_BUFF_BACK, PLACES, SECRETS, placeIndexAt,
  type BossDef, type DozenDef, type EnemyDef, type GroundBuffId, type Hero,
} from './data';
import {
  ARENA_R, BLUE, BUFF_SPOTS, CLOUD, CLOUD_CHEST, CLOUD_DOWN, CLOUD_LAND, arenaFor, biomeAt, blocked, brokenBoulders, roadX, secretSpot, tileAt, tileKey,
} from './world';

/** Waves of the Destruction Dozen. */
export const DOZEN_WAVES = Math.ceil(DOZEN.length / DOZEN_WAVE);

export interface Save {
  checkpoint: number; // index into PLACES
  bosses: boolean[];
  gear: string[];
  buffs: Record<string, number>;
  wins: number;
  best: number;
  /** Waves of the Destruction Dozen beaten this adventure (all of them = the Dark Wizard gets his mech suit). */
  dozen: number;
}

export const newSave = (): Save => ({ checkpoint: 0, bosses: BOSSES.map(() => false), gear: [], buffs: {}, wins: 0, best: 0, dozen: 0 });

export interface PlayerInput {
  /** Screen-space move direction, each -1..1. */
  mx: number;
  my: number;
  attack: boolean; // held
  shoot: boolean; // held
  special: boolean; // pressed this frame
  /** World point to aim at (mouse), or null to aim where you face. */
  aim: { x: number; p: number } | null;
}

export interface Player {
  idx: number;
  hero: Hero;
  x: number;
  p: number;
  fx: number; // facing (world units)
  fp: number;
  moving: boolean;
  walkT: number;
  hp: number;
  maxHp: number;
  mp: number;
  inv: number;
  atkT: number; // >0 while the bonk swing shows
  atkCd: number;
  shotCd: number;
  down: boolean;
  downT: number;
  revive: number;
  calm: number; // seconds since last hurt
  regenT: number;
  shield: boolean;
  shieldT: number;
  slow: number;
  /** Seconds left on each timed ground buff. */
  boost: Record<'zoom' | 'mighty' | 'rapid', number>;
  /** Height in the air while the blue button flings you (tiles, for drawing). */
  air: number;
}

export interface Enemy {
  def: EnemyDef;
  x: number;
  p: number;
  hp: number;
  maxHp: number;
  t: number;
  cd: number;
  flash: number;
  kx: number;
  kp: number;
  hopT: number;
  angle: number;
  vx: number;
  vp: number;
  minion: boolean;
}

export type ShotKind = 'spark' | 'zap' | 'star' | 'comet' | 'orb' | 'rock' | 'bubble' | 'snow' | 'fire' | 'dark' | 'spore' | 'ice' | 'wave';
export interface Shot {
  x: number;
  p: number;
  vx: number;
  vp: number;
  r: number;
  dmg: number;
  life: number;
  hero: boolean;
  owner: number;
  pierce: boolean;
  hits: Set<object>;
  kind: ShotKind;
  /** Snowballs make a slippy patch where they land. */
  patch?: boolean;
  /** Half-hearts it takes off a Destruction Dozen boss. */
  halves?: number;
}

export interface Pickup {
  x: number;
  p: number;
  kind: 'mp' | 'sparkle' | 'heart';
  v: number;
  t: number;
  vx: number;
  vp: number;
}

export interface Buddy {
  x: number;
  p: number;
  fx: number; // facing (world units)
  fp: number;
  moving: boolean;
  walkT: number;
  kickT: number; // >0 while a kick shows
  kickCd: number;
  fighting: boolean;
}

export interface Wizard {
  owner: number;
  x: number;
  p: number;
  t: number;
  solid: number;
  fade: number;
  tx: number | null;
  tp: number | null;
  tick: number;
  seed: number;
}

export interface Fx {
  x: number;
  p: number;
  kind: 'puff' | 'text' | 'spark' | 'ring' | 'pixel' | 'flame';
  t: number;
  dur: number;
  text?: string;
  color?: string;
  vx?: number;
  vp?: number;
  h?: number;
}

/** A warning shape shown before a boss attack lands. */
export interface Tele {
  kind: 'circle' | 'line' | 'cone';
  x: number;
  p: number;
  r: number;
  angle: number;
  width: number;
  t: number;
  dur: number;
}

export interface Patch {
  x: number;
  p: number;
  r: number;
  t: number;
}

export interface Boss {
  def: BossDef;
  idx: number;
  x: number;
  p: number;
  hp: number;
  maxHp: number;
  flash: number;
  act: string;
  actT: number;
  step: number;
  ax: number;
  ap: number;
  hidden: number; // wizard teleport fade
  summonT: number;
  dropAt: number;
  beamA: number;
  beamOn: boolean;
  fx: number;
  /** The Dark Wizard in his mech suit (after you beat the Destruction Dozen). */
  mech: boolean;
}

/** One of the Destruction Dozen. hp counts half-hearts. */
export interface Brute {
  def: DozenDef;
  idx: number;
  x: number;
  p: number;
  hp: number;
  maxHp: number;
  flash: number;
  act: string;
  actT: number;
  step: number;
  ax: number;
  ap: number;
  /** Hop: where it jumped from and to. */
  hx: number;
  hp0: number;
  tx: number;
  tp: number;
  shots: number;
  t: number;
  fx: number;
}

export interface Fling {
  t: number;
  toCloud: boolean;
  moved: boolean;
}

export type GameEvent =
  | { e: 'sound'; s: string }
  | { e: 'place'; i: number }
  | { e: 'boss-intro'; i: number }
  | { e: 'boss-won'; i: number }
  | { e: 'gear'; id: string }
  | { e: 'gear-old'; id: string }
  | { e: 'wipe' }
  | { e: 'toast'; text: string }
  | { e: 'buff'; id: GroundBuffId; who: Hero }
  | { e: 'snap' }
  | { e: 'cloud'; first: boolean }
  | { e: 'down-again' }
  | { e: 'dozen-wave'; wave: number }
  | { e: 'dozen-won' }
  | { e: 'chest' };

/** How long the blue button's fling takes (half going up, half coming down). */
export const FLING_T = 1.8;

const BOLT_SPEED = 11;
/** How far apart the two heroes can get. */
const LEASH = 11;

export class Game {
  players: Player[];
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  pickups: Pickup[] = [];
  wizards: Wizard[] = [];
  fx: Fx[] = [];
  teles: Tele[] = [];
  patches: Patch[] = [];
  boss: Boss | null = null;
  events: GameEvent[] = [];
  time = 0;
  spawnT = 1.5;
  maxP = 0;
  place = 0;
  pressed = new Set<number>(); // secret buttons pressed this run
  /** Boss waiting for its cutscene to finish. */
  pendingBoss = -1;
  shake = 0;
  sparklesThisRun = 0;
  /** The Booty Man: follows the heroes, and only fights while a special wizard (your ultimate) is out. */
  buddy: Buddy = { x: 0, p: 0, fx: 1, fp: 0, moving: false, walkT: 0, kickT: 0, kickCd: 0, fighting: false };
  /** Ground buffs taken: spot index -> game time it was taken (they come back after a minute). */
  buffTaken = new Map<number, number>();
  boulderHits = new Map<number, number>();
  /** Up on the secret cloud plateau. */
  onCloud = false;
  fling: Fling | null = null;
  /** The blue buttons wait until everyone steps off before they work again. */
  blueArmed = true;
  /** Destruction Dozen bosses out right now. */
  dozen: Brute[] = [];
  /** Counting down to the next wave (or -1 when no wave is coming). */
  dozenNext = -1;
  /** Waiting for the cloud cutscene before the first wave. */
  dozenWaiting = false;
  /** The treasure chest on the cloud: null until the Dozen are beaten. */
  chest: { open: boolean } | null = null;
  /** The Dark Wizard on the cloud during the mech cutscene: suit on yet, and seconds since he blasted off (-1 = not yet). */
  mechShow: { t: number; suit: boolean; fly: number } | null = null;

  constructor(public heroes: Hero[], public save: Save, public addSparkles: (n: number) => void) {
    this.players = heroes.map((hero, idx) => this.makePlayer(hero, idx));
    brokenBoulders.clear();
    this.respawn();
  }

  // ---------- stats from gear and buffs ----------
  buff(id: string) {
    return this.save.buffs[id] ?? 0;
  }
  has(id: string) {
    return this.save.gear.includes(id);
  }
  maxHpOf(hero: Hero) {
    return 10 + this.buff('hearts') * 2 + (this.has(`${hero}-cape`) ? 4 : 0);
  }
  power() {
    return 1 + this.buff('power') * 0.25;
  }
  /** Damage multiplier for one hero (shop buff, and the Mighty Mushroom from the ground). */
  powerOf(pl: Player) {
    return this.power() * (pl.boost.mighty > 0 ? 2 : 1);
  }
  /** The chest weapons, once found. */
  weaponOf(pl: Player): 'scythes' | 'sword' | null {
    if (pl.hero === 'owen' && this.has('owen-scythes')) return 'scythes';
    if (pl.hero === 'remy' && this.has('remy-sword')) return 'sword';
    return null;
  }
  speedOf(pl: Player) {
    let s = 4.2 + this.buff('speed') * 0.5;
    if (pl.hero === 'owen' && this.has('owen-shorts')) s += 1.1;
    if (pl.boost.zoom > 0) s *= 1.6;
    if (pl.slow > 0) s *= 0.6;
    return s;
  }
  private scale() {
    return this.players.length > 1 ? 1.35 : 1;
  }

  makePlayer(hero: Hero, idx: number): Player {
    const maxHp = this.maxHpOf(hero);
    return {
      idx, hero, x: 0, p: 0, fx: 0.7, fp: 0.7, moving: false, walkT: 0, hp: maxHp, maxHp, mp: 0, inv: 0, atkT: 0, atkCd: 0,
      shotCd: 0, down: false, downT: 0, revive: 0, calm: 10, regenT: 0, shield: this.buff('shield') > 0, shieldT: 0, slow: 0,
      boost: { zoom: 0, mighty: 0, rapid: 0 }, air: 0,
    };
  }

  /** Back to the last checkpoint with full hearts (also used at the start). */
  respawn() {
    const pl = PLACES[this.save.checkpoint];
    const p = pl.at + 2.5;
    this.players.forEach((h, i) => {
      h.maxHp = this.maxHpOf(h.hero);
      h.hp = h.maxHp;
      h.down = false;
      h.inv = 1.5;
      h.air = 0;
      if (this.onCloud) {
        // Knocked out on the cloud: start the wave again on the cloud.
        h.x = CLOUD_LAND.x + (i === 0 ? -0.8 : 0.8);
        h.p = CLOUD_LAND.p;
      } else {
        h.x = roadX(p) + (i === 0 ? -0.8 : 0.8);
        h.p = p;
      }
    });
    this.fling = null;
    if (this.onCloud) {
      this.enemies = [];
      this.shots = [];
      this.teles = [];
      this.patches = [];
      this.buddy.x = CLOUD_LAND.x + 0.6;
      this.buddy.p = CLOUD_LAND.p - 1.5;
      if (this.dozen.length) {
        this.dozen = [];
        this.dozenNext = 2.5;
      }
      return;
    }
    this.enemies = [];
    this.shots = [];
    this.teles = [];
    this.patches = [];
    this.boss = null;
    this.pendingBoss = -1;
    this.maxP = Math.max(this.maxP, p);
    this.place = this.save.checkpoint;
    this.buddy.x = roadX(p - 1.8) + 0.6;
    this.buddy.p = p - 1.8;
    this.buddy.kickT = 0;
    this.spawnT = 3;
  }

  alive() {
    return this.players.filter((p) => !p.down);
  }
  center() {
    const a = this.alive().length ? this.alive() : this.players;
    return { x: a.reduce((s, p) => s + p.x, 0) / a.length, p: a.reduce((s, p) => s + p.p, 0) / a.length };
  }
  nearestPlayer(x: number, p: number) {
    let best: Player | null = null;
    let bd = Infinity;
    for (const pl of this.players) {
      if (pl.down) continue;
      const d = Math.hypot(pl.x - x, pl.p - p);
      if (d < bd) {
        bd = d;
        best = pl;
      }
    }
    return { pl: best, d: bd };
  }

  sound(s: string) {
    this.events.push({ e: 'sound', s });
  }
  text(x: number, p: number, text: string, color = '#fff') {
    this.fx.push({ x, p, kind: 'text', t: 0, dur: 0.9, text, color });
  }
  puff(x: number, p: number, color = '#fff', n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * 2;
      this.fx.push({ x, p, kind: 'puff', t: 0, dur: 0.5 + Math.random() * 0.3, color, vx: Math.cos(a) * s, vp: Math.sin(a) * s });
    }
  }

  // ---------- main update ----------
  update(dt: number, inputs: PlayerInput[]) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 2);
    if (this.fling) {
      this.updateFling(dt);
      this.updateFx(dt);
      return;
    }
    this.players.forEach((pl, i) => this.updatePlayer(pl, inputs[i], dt));
    this.updateRevive(dt);
    this.updateProgress();
    this.teles = this.teles.filter((t) => (t.t += dt) < t.dur);
    if (this.pendingBoss < 0) {
      this.spawnEnemies(dt);
      this.updateEnemies(dt);
      if (this.boss) this.updateBoss(this.boss, dt);
    }
    this.updateDozen(dt);
    this.updateShots(dt);
    this.updatePickups(dt);
    this.updateWizards(dt);
    this.updateBuddy(dt);
    this.updateFx(dt);
    this.updateSecrets();
    this.updateGroundBuffs();
    this.updateBlue();
  }

  private moveCircle(o: { x: number; p: number }, dx: number, dp: number, r: number) {
    if (!blocked(o.x + dx, o.p, r)) o.x += dx;
    if (!blocked(o.x, o.p + dp, r)) o.p += dp;
  }

  private updatePlayer(pl: Player, inp: PlayerInput | undefined, dt: number) {
    pl.inv = Math.max(0, pl.inv - dt);
    pl.atkT = Math.max(0, pl.atkT - dt);
    pl.atkCd = Math.max(0, pl.atkCd - dt);
    pl.shotCd = Math.max(0, pl.shotCd - dt);
    pl.slow = Math.max(0, pl.slow - dt);
    pl.boost.zoom = Math.max(0, pl.boost.zoom - dt);
    pl.boost.mighty = Math.max(0, pl.boost.mighty - dt);
    pl.boost.rapid = Math.max(0, pl.boost.rapid - dt);
    pl.calm += dt;
    if (pl.down) {
      pl.downT += dt;
      // Get back up on your own after a while, so nobody waits long.
      if (pl.downT > 10 && this.alive().length > 0) this.reviveP(pl);
      return;
    }
    // Resting brings hearts back.
    if (pl.calm > 4 && pl.hp < pl.maxHp) {
      pl.regenT += dt;
      const every = this.buff('regen') ? 1.2 : 2.4;
      if (pl.regenT > every) {
        pl.regenT = 0;
        pl.hp++;
      }
    }
    if (this.buff('shield') && !pl.shield) {
      pl.shieldT += dt;
      if (pl.shieldT > 20) {
        pl.shield = true;
        pl.shieldT = 0;
      }
    }
    for (const pt of this.patches) if (Math.hypot(pl.x - pt.x, pl.p - pt.p) < pt.r) pl.slow = 0.2;
    if (!inp) return;

    // Screen directions to world: up on screen = forward-left in the valley.
    let vx = (inp.mx + 2 * inp.my) / 2;
    let vp = (inp.mx - 2 * inp.my) / 2;
    const len = Math.hypot(vx, vp);
    pl.moving = len > 0.1;
    if (pl.moving) {
      vx /= len;
      vp /= len;
      const k = Math.min(1, Math.hypot(inp.mx, inp.my));
      const sp = this.speedOf(pl) * k * dt;
      const ox = pl.x;
      const op = pl.p;
      this.moveCircle(pl, vx * sp, vp * sp, 0.28);
      // In 2-player, stay close enough to share the screen.
      const other = this.players.find((o) => o !== pl && !o.down);
      if (other) {
        const before = Math.hypot(ox - other.x, op - other.p);
        const after = Math.hypot(pl.x - other.x, pl.p - other.p);
        if (after > LEASH && after > before) {
          pl.x = ox;
          pl.p = op;
        }
      }
      pl.walkT += dt * 9;
      if (!inp.aim) {
        pl.fx = vx;
        pl.fp = vp;
      }
    }
    // Aim.
    let ax = pl.fx;
    let ap = pl.fp;
    if (inp.aim) {
      ax = inp.aim.x - pl.x;
      ap = inp.aim.p - pl.p;
      const l = Math.hypot(ax, ap) || 1;
      ax /= l;
      ap /= l;
      pl.fx = ax;
      pl.fp = ap;
    } else {
      // A little help aiming without a mouse.
      const t = this.autoTarget(pl.x, pl.p, ax, ap);
      if (t) {
        ax = t.x;
        ap = t.p;
      }
    }

    if (inp.attack && pl.atkCd <= 0) this.bonk(pl, ax, ap);
    if (inp.shoot && pl.shotCd <= 0) this.zap(pl, ax, ap);
    if (inp.special) {
      if (pl.mp >= 30) this.summonWizard(pl);
      else this.events.push({ e: 'toast', text: `${pl.hero === 'owen' ? 'Owen' : 'Remy'} needs 30 MP for the wizard (has ${Math.floor(pl.mp)})` });
    }
  }

  private autoTarget(x: number, p: number, fx: number, fp: number) {
    let best: { x: number; p: number } | null = null;
    let bd = 9;
    const check = (tx: number, tp: number) => {
      const dx = tx - x;
      const dp = tp - p;
      const d = Math.hypot(dx, dp);
      if (d > bd || d < 0.01) return;
      if ((dx * fx + dp * fp) / d < 0.82) return;
      bd = d;
      best = { x: dx / d, p: dp / d };
    };
    for (const e of this.enemies) check(e.x, e.p);
    for (const m of this.dozen) check(m.x, m.p);
    if (this.boss && this.boss.hidden <= 0) check(this.boss.x, this.boss.p);
    return best as { x: number; p: number } | null;
  }

  private bonk(pl: Player, ax: number, ap: number) {
    const weapon = this.weaponOf(pl);
    pl.atkCd = weapon ? 0.42 : 0.38;
    pl.atkT = weapon ? 0.3 : 0.22;
    pl.fx = ax;
    pl.fp = ap;
    this.sound(weapon ? 'slash' : 'bonk');
    const better = (pl.hero === 'owen' && this.has('owen-star')) || (pl.hero === 'remy' && this.has('remy-comet'));
    let dmg = (better ? 5 : 3) * this.powerOf(pl);
    // A normal hit takes half a heart off a Destruction Dozen boss; the chest weapons take a whole heart.
    const halves = (weapon ? 2 : 1) * this.powerOf(pl);
    let reach = 1.5;
    let hx = pl.x + ax * 0.7;
    let hp = pl.p + ap * 0.7;
    if (weapon === 'scythes') {
      // Two scythes spin all the way round Owen.
      dmg = 7 * this.powerOf(pl);
      reach = 2.9;
      hx = pl.x;
      hp = pl.p;
      this.fx.push({ x: pl.x, p: pl.p, kind: 'ring', t: 0, dur: 0.35, color: '#9ff0ff' });
    } else if (weapon === 'sword') {
      // A long slash, plus a magic wave that flies on ahead.
      dmg = 8 * this.powerOf(pl);
      reach = 2.4;
      hx = pl.x + ax * 1.2;
      hp = pl.p + ap * 1.2;
      this.shots.push({
        x: pl.x + ax * 0.6, p: pl.p + ap * 0.6, vx: ax * 10, vp: ap * 10, r: 0.45, dmg: 5 * this.powerOf(pl), life: 0.6, hero: true, owner: pl.idx,
        pierce: true, hits: new Set(), kind: 'wave', halves: this.powerOf(pl),
      });
    }
    const r = reach * 0.75;
    for (const e of this.enemies) {
      if (Math.hypot(e.x - hx, e.p - hp) < r + e.def.size) this.hurtEnemy(e, dmg, ax, ap, 5);
    }
    for (const m of [...this.dozen]) if (Math.hypot(m.x - hx, m.p - hp) < r + 0.8) this.hurtBrute(m, halves);
    const b = this.boss;
    if (b && b.hidden <= 0 && Math.hypot(b.x - hx, b.p - hp) < r + b.def.size) this.hurtBoss(b, dmg);
    // Cracked boulders (the shortcuts) break after a few bonks.
    for (let tx = Math.floor(hx - r); tx <= Math.floor(hx + r); tx++) {
      for (let tp = Math.floor(hp - r); tp <= Math.floor(hp + r); tp++) {
        if (Math.hypot(tx + 0.5 - hx, tp + 0.5 - hp) < r + 0.6) this.hitBoulder(tx, tp, weapon ? 2 : 1);
      }
    }
    this.fx.push({ x: hx, p: hp, kind: 'spark', t: 0, dur: 0.2, color: weapon ? '#9ff0ff' : '#fff3a0' });
  }

  /** Bonk or shoot a cracked boulder. Returns true if there was one there. */
  hitBoulder(tx: number, tp: number, n: number) {
    const t = tileAt(tx, tp);
    const k = tileKey(tx, tp);
    if (t.deco !== 'boulder' || brokenBoulders.has(k)) return false;
    const hits = (this.boulderHits.get(k) ?? 0) + n;
    this.boulderHits.set(k, hits);
    if (hits >= BOULDER_HP) {
      brokenBoulders.add(k);
      this.puff(tx + 0.5, tp + 0.5, '#a89a88', 14);
      this.shake = Math.min(1, this.shake + 0.3);
      this.sound('thud');
      this.text(tx + 0.5, tp + 0.5, 'Shortcut!', '#ffe9a0');
    } else {
      this.puff(tx + 0.5, tp + 0.5, '#c8bca8', 4);
      this.sound('hit');
    }
    return true;
  }

  private zap(pl: Player, ax: number, ap: number) {
    const base = Math.atan2(ap, ax);
    let n = 1;
    let spread = 0;
    let kind: ShotKind = 'spark';
    let dmg = 2;
    let speed = BOLT_SPEED;
    let r = 0.18;
    let pierce = false;
    if (pl.hero === 'owen') {
      if (this.has('owen-star')) {
        n = 3;
        spread = 0.22;
        kind = 'star';
        dmg = 2.5;
      } else if (this.has('owen-sparkle')) {
        n = 2;
        spread = 0.12;
      }
    } else {
      kind = 'zap';
      if (this.has('remy-comet')) {
        kind = 'comet';
        dmg = 4.5;
        speed = 14;
        r = 0.32;
        pierce = true;
      } else if (this.has('remy-zap')) {
        dmg = 3;
        speed = 15;
      }
      if (this.has('remy-specs')) pierce = true;
    }
    pl.shotCd = pl.boost.rapid > 0 ? 0.14 : 0.3;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * spread;
      this.shots.push({
        x: pl.x + Math.cos(a) * 0.4, p: pl.p + Math.sin(a) * 0.4, vx: Math.cos(a) * speed, vp: Math.sin(a) * speed, r,
        dmg: dmg * this.powerOf(pl), life: 0.75, hero: true, owner: pl.idx, pierce, hits: new Set(), kind, halves: this.powerOf(pl),
      });
    }
    this.sound(pl.hero === 'owen' ? 'zap' : 'zap2');
  }

  private summonWizard(pl: Player) {
    pl.mp = 0;
    const w: Wizard = {
      owner: pl.idx, x: pl.x - pl.fx * 0.8, p: pl.p - pl.fp * 0.8, t: 0, solid: 10 + this.buff('wizard') * 4, fade: 8,
      tx: null, tp: null, tick: 0, seed: Math.floor(Math.random() * 1e9),
    };
    this.wizards.push(w);
    this.fx.push({ x: w.x, p: w.p, kind: 'ring', t: 0, dur: 0.6, color: '#c9a8ff' });
    this.puff(w.x, w.p, '#d8c4ff', 12);
    this.sound('special');
    const bm = this.buddy;
    this.text(bm.x, bm.p, 'BOOT POWER!', '#ffd84a');
    this.fx.push({ x: bm.x, p: bm.p, kind: 'ring', t: 0, dur: 0.6, color: '#ffd84a' });
  }

  private updateRevive(dt: number) {
    for (const pl of this.players) {
      if (!pl.down) continue;
      const helper = this.players.some((o) => !o.down && Math.hypot(o.x - pl.x, o.p - pl.p) < 1.6) || this.pals.some((o) => Math.hypot(o.x - pl.x, o.p - pl.p) < 1.6);
      if (helper) {
        pl.revive += dt;
        if (pl.revive > 1.5) this.reviveP(pl);
      } else pl.revive = Math.max(0, pl.revive - dt);
    }
    if (this.players.every((p) => p.down && !(p.downT < 8 && this.pals.some((o) => Math.hypot(o.x - p.x, o.p - p.p) < 12)))) {
      this.events.push({ e: 'wipe' });
    }
  }
  private reviveP(pl: Player) {
    pl.down = false;
    pl.hp = Math.ceil(pl.maxHp / 2);
    pl.inv = 2;
    pl.revive = 0;
    pl.downT = 0;
    this.text(pl.x, pl.p, 'Back up!', '#9effa0');
    this.sound('heal');
  }

  hurtPlayer(pl: Player, dmg: number, fromX: number, fromP: number) {
    if (pl.down || pl.inv > 0) return;
    if (pl.shield) {
      pl.shield = false;
      pl.shieldT = 0;
      pl.inv = 0.8;
      this.text(pl.x, pl.p, 'Blocked!', '#9fe8ff');
      this.sound('shield');
      return;
    }
    pl.hp -= dmg;
    pl.inv = 1.1;
    pl.calm = 0;
    this.shake = Math.min(1, this.shake + 0.35);
    // A small push away from what hit you.
    const dx = pl.x - fromX;
    const dp = pl.p - fromP;
    const d = Math.hypot(dx, dp) || 1;
    this.moveCircle(pl, (dx / d) * 0.5, (dp / d) * 0.5, 0.28);
    this.sound('hurt');
    if (pl.hp <= 0) {
      pl.hp = 0;
      pl.down = true;
      pl.downT = 0;
      this.puff(pl.x, pl.p, '#fff', 10);
      this.sound('down');
    }
  }

  // ---------- progress, places and bosses ----------
  private updateProgress() {
    const front = Math.max(...this.alive().map((p) => p.p), -10);
    if (front > this.maxP) this.maxP = front;
    if (Math.floor(this.maxP) > this.save.best) this.save.best = Math.min(GOAL, Math.floor(this.maxP));
    const pi = placeIndexAt(front);
    if (pi > this.place) {
      this.place = pi;
      this.events.push({ e: 'place', i: pi });
      // Each named place is a checkpoint, except you have to beat a boss to save past its arena.
      if (pi > this.save.checkpoint) this.save.checkpoint = pi;
    }
    // Walking into an arena starts its boss (after a cutscene).
    if (!this.boss && this.pendingBoss < 0) {
      for (let i = 0; i < BOSSES.length; i++) {
        if (this.save.bosses[i]) continue;
        const a = arenaFor(i);
        if (this.alive().some((pl) => Math.hypot(pl.x - a.x, pl.p - a.p) < ARENA_R - 1.5)) {
          this.pendingBoss = i;
          this.enemies = this.enemies.filter((e) => Math.hypot(e.x - a.x, e.p - a.p) > ARENA_R + 4);
          this.events.push({ e: 'boss-intro', i });
          break;
        }
      }
    }
    // While a boss is up, everyone stays in the arena.
    const b = this.boss ?? (this.pendingBoss >= 0 ? null : null);
    const ai = b ? b.idx : this.pendingBoss;
    if (ai >= 0) {
      const a = arenaFor(ai);
      for (const pl of this.players) {
        const dx = pl.x - a.x;
        const dp = pl.p - a.p;
        const d = Math.hypot(dx, dp);
        if (d > ARENA_R) {
          if (d > ARENA_R + 3) {
            pl.x = a.x;
            pl.p = a.p - ARENA_R + 2;
          } else {
            pl.x = a.x + (dx / d) * ARENA_R;
            pl.p = a.p + (dp / d) * ARENA_R;
          }
        }
      }
    }
    // Don't walk past an unbeaten boss.
    for (let i = 0; i < BOSSES.length; i++) {
      if (this.save.bosses[i]) continue;
      const a = arenaFor(i);
      for (const pl of this.players) if (pl.p > a.p + ARENA_R - 0.5) pl.p = a.p + ARENA_R - 0.5;
    }
  }

  /** Called when the boss cutscene ends. */
  startBoss() {
    const i = this.pendingBoss;
    if (i < 0) return;
    this.pendingBoss = -1;
    const a = arenaFor(i);
    const def = BOSSES[i];
    // Tim's page: beat the Destruction Dozen and the Dark Wizard wears his mech suit, with 1.5x health.
    const mech = def.kind === 'wizard' && this.save.dozen >= DOZEN_WAVES;
    const hp = Math.round(def.hp * this.scale() * (mech ? 1.5 : 1));
    this.boss = {
      def, idx: i, x: a.x, p: a.p + 3.5, hp, maxHp: hp, flash: 0, act: 'idle', actT: 1.5, step: 0, ax: 0, ap: 0,
      hidden: 0, summonT: 8, dropAt: hp - 12, beamA: 0, beamOn: false, fx: 0, mech,
    };
    this.sound('roar');
    this.shake = 0.6;
  }

  // ---------- enemies ----------
  private spawnEnemies(dt: number) {
    if (this.boss || this.onCloud) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    const c = this.center();
    const cap = Math.min(16, 5 + Math.floor(c.p / 35)) + (this.players.length - 1) * 3;
    this.spawnT = this.enemies.length < cap / 2 ? 0.7 : 1.6;
    if (this.enemies.length >= cap) return;
    for (let tries = 0; tries < 8; tries++) {
      // Mostly ahead of you, sometimes from the side.
      const a = (Math.random() - 0.5) * Math.PI * 1.6 + Math.PI / 2;
      const d = 11 + Math.random() * 4;
      const p = c.p + Math.sin(a) * d;
      const x = c.x + Math.cos(a) * d;
      if (p < 8 || p > GOAL - 8) continue;
      if (PLACES.some((pl) => p > pl.at - 3 && p < pl.at + 9)) continue;
      if (BOSSES.some((_, i) => { const ar = arenaFor(i); return Math.hypot(x - ar.x, p - ar.p) < ARENA_R + 5; })) continue;
      if (blocked(x, p, 0.4)) continue;
      const list = BIOME_ENEMIES[biomeAt(p)];
      const def = ENEMIES[list[Math.floor(Math.random() * list.length)]];
      this.addEnemy(def, x, p, false);
      break;
    }
  }

  addEnemy(def: EnemyDef, x: number, p: number, minion: boolean) {
    const hp = def.hp * this.scale();
    this.enemies.push({
      def, x, p, hp, maxHp: hp, t: Math.random() * 3, cd: 1 + Math.random() * 2, flash: 0, kx: 0, kp: 0, hopT: Math.random(),
      angle: Math.random() * Math.PI * 2, vx: 0, vp: 0, minion,
    });
    this.puff(x, p, '#ffffff', 4);
  }

  private updateEnemies(dt: number) {
    const c = this.center();
    for (const e of this.enemies) {
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.cd -= dt;
      // Knockback.
      if (e.kx || e.kp) {
        this.moveCircle(e, e.kx * dt, e.kp * dt, e.def.size * 0.8);
        e.kx *= Math.pow(0.02, dt);
        e.kp *= Math.pow(0.02, dt);
        if (Math.hypot(e.kx, e.kp) < 0.2) e.kx = e.kp = 0;
      }
      const { pl, d } = this.nearestPlayer(e.x, e.p);
      if (!pl) continue;
      const dx = (pl.x - e.x) / (d || 1);
      const dp = (pl.p - e.p) / (d || 1);
      const sp = e.def.speed;
      let mx = 0;
      let mp = 0;
      if (d > 13) {
        // Wander.
        if (Math.random() < dt * 0.5) e.angle += (Math.random() - 0.5) * 2;
        mx = Math.cos(e.angle) * sp * 0.3;
        mp = Math.sin(e.angle) * sp * 0.3;
      } else if (e.def.behavior === 'chase') {
        mx = dx * sp;
        mp = dp * sp;
      } else if (e.def.behavior === 'hop') {
        e.hopT += dt;
        const cyc = e.hopT % 1.1;
        if (cyc > 0.6) {
          mx = dx * sp * 2.4;
          mp = dp * sp * 2.4;
        }
      } else if (e.def.behavior === 'swoop') {
        if (e.cd <= 0 && d < 6) {
          e.vx = dx * sp * 2.6;
          e.vp = dp * sp * 2.6;
          e.cd = 2.6;
        }
        if (e.cd > 2.0) {
          mx = e.vx;
          mp = e.vp;
        } else {
          // Circle around the player.
          const tx = -dp;
          const tp = dx;
          const pull = d > 3.2 ? 1 : d < 2.4 ? -1 : 0;
          mx = (tx + dx * pull) * sp * 0.8;
          mp = (tp + dp * pull) * sp * 0.8;
        }
      } else if (e.def.behavior === 'shoot') {
        const pull = d > 5.5 ? 1 : d < 3.5 ? -0.7 : 0;
        mx = (dx * pull - dp * 0.3) * sp;
        mp = (dp * pull + dx * 0.3) * sp;
        if (e.cd <= 0 && d < 9) {
          e.cd = 2.4 + Math.random();
          const kind: ShotKind = e.def.id === 'spore' ? 'spore' : e.def.id === 'cactus' ? 'rock' : e.def.id === 'frostwisp' ? 'ice' : 'dark';
          this.enemyShot(e.x, e.p, Math.atan2(dp, dx), 3.6, kind, 1);
        }
      }
      if (e.def.behavior === 'swoop') {
        // Flyers float over trees.
        e.x += mx * dt;
        e.p += mp * dt;
      } else this.moveCircle(e, mx * dt, mp * dt, e.def.size * 0.8);
      // Bump into a hero.
      if (d < e.def.size + 0.3) this.hurtPlayer(pl, 1, e.x, e.p);
    }
    // Don't pile up.
    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        const dx = b.x - a.x;
        const dp = b.p - a.p;
        const d = Math.hypot(dx, dp);
        const min = a.def.size + b.def.size;
        if (d > 0.001 && d < min) {
          const push = (min - d) / 2;
          a.x -= (dx / d) * push;
          a.p -= (dp / d) * push;
          b.x += (dx / d) * push;
          b.p += (dp / d) * push;
        }
      }
    }
    this.enemies = this.enemies.filter((e) => Math.hypot(e.x - c.x, e.p - c.p) < 30 || e.minion);
  }

  enemyShot(x: number, p: number, a: number, speed: number, kind: ShotKind, dmg: number, r = 0.2, life = 3) {
    this.shots.push({ x, p, vx: Math.cos(a) * speed, vp: Math.sin(a) * speed, r, dmg, life, hero: false, owner: -1, pierce: false, hits: new Set(), kind });
  }

  /** A friend from another device swings or shoots at (x, p): whatever is close by gets hurt here too. */
  friendHit(x: number, p: number, dmg: number) {
    let best: Enemy | null = null, bd = 4;
    for (const e of this.enemies) { const q = Math.hypot(e.x - x, e.p - p); if (q < bd) { bd = q; best = e; } }
    if (best) { this.hurtEnemy(best, dmg, 0, 0, 0); return; }
    for (const m of [...this.dozen]) if (Math.hypot(m.x - x, m.p - p) < 4) { this.hurtBrute(m, 1, true); return; }
    const b = this.boss;
    if (b && this.pendingBoss < 0 && b.hidden <= 0 && Math.hypot(b.x - x, b.p - p) < 6) this.hurtBoss(b, dmg, true);
  }
  /** Friends on other devices who are standing up: they can help you up too, so stay down a bit longer for them. */
  pals: { x: number; p: number }[] = [];
  hurtEnemy(e: Enemy, dmg: number, kx: number, kp: number, knock: number) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.flash = 0.12;
    e.kx = kx * knock;
    e.kp = kp * knock;
    this.text(e.x, e.p, String(Math.round(dmg)), '#ffe9a0');
    this.sound('hit');
    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy) {
    this.enemies = this.enemies.filter((o) => o !== e);
    this.puff(e.x, e.p, e.def.color, 10);
    this.sound('pop');
    const mp = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < mp; i++) this.drop(e.x, e.p, 'mp', 1);
    const luck = this.buff('luck');
    if (Math.random() < 0.6 + luck * 0.15) this.drop(e.x, e.p, 'sparkle', e.def.sparkles + (Math.random() < luck * 0.3 ? 1 : 0));
    if (Math.random() < 0.13) this.drop(e.x, e.p, 'heart', 2);
  }

  drop(x: number, p: number, kind: Pickup['kind'], v: number) {
    const a = Math.random() * Math.PI * 2;
    const s = 1 + Math.random() * 2;
    this.pickups.push({ x, p, kind, v, t: 0, vx: Math.cos(a) * s, vp: Math.sin(a) * s });
  }

  // ---------- shots ----------
  private updateShots(dt: number) {
    const keep: Shot[] = [];
    for (const s of this.shots) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.p += s.vp * dt;
      let dead = s.life <= 0;
      if (!dead && s.kind !== 'dark' && s.kind !== 'bubble' && s.kind !== 'fire' && !this.onCloud && blocked(s.x, s.p, 0.05)) {
        dead = true;
        if (s.hero) this.hitBoulder(Math.floor(s.x), Math.floor(s.p), 1);
      }
      if (!dead && s.hero) {
        for (const e of this.enemies) {
          if (s.hits.has(e)) continue;
          if (Math.hypot(e.x - s.x, e.p - s.p) < e.def.size + s.r) {
            s.hits.add(e);
            const l = Math.hypot(s.vx, s.vp) || 1;
            this.hurtEnemy(e, s.dmg, s.vx / l, s.vp / l, 2.5);
            if (!s.pierce) {
              dead = true;
              break;
            }
          }
        }
        for (const m of [...this.dozen]) {
          if (dead || s.hits.has(m)) continue;
          if (Math.hypot(m.x - s.x, m.p - s.p) < 0.8 + s.r) {
            s.hits.add(m);
            this.hurtBrute(m, (s.kind === 'wave' ? 2 : 1) * (s.halves ?? 1));
            if (!s.pierce) dead = true;
          }
        }
        const b = this.boss;
        if (!dead && b && b.hidden <= 0 && !s.hits.has(b) && Math.hypot(b.x - s.x, b.p - s.p) < b.def.size + s.r) {
          s.hits.add(b);
          this.hurtBoss(b, s.dmg);
          if (!s.pierce) dead = true;
        }
      } else if (!dead) {
        for (const pl of this.players) {
          if (pl.down) continue;
          if (Math.hypot(pl.x - s.x, pl.p - s.p) < 0.3 + s.r) {
            this.hurtPlayer(pl, s.dmg, s.x - s.vx, s.p - s.vp);
            dead = true;
            break;
          }
        }
      }
      if (dead) {
        if (s.patch) this.patches.push({ x: s.x, p: s.p, r: 1.4, t: 4 });
        this.fx.push({ x: s.x, p: s.p, kind: 'spark', t: 0, dur: 0.18, color: s.hero ? '#fff6b0' : '#d8b0ff' });
      } else keep.push(s);
    }
    this.shots = keep;
    this.patches = this.patches.filter((pt) => (pt.t -= dt) > 0);
  }

  // ---------- pickups ----------
  private updatePickups(dt: number) {
    const keep: Pickup[] = [];
    const magnet = 2.2 + this.buff('mana') * 1.8;
    for (const it of this.pickups) {
      it.t += dt;
      it.x += it.vx * dt;
      it.p += it.vp * dt;
      it.vx *= Math.pow(0.02, dt);
      it.vp *= Math.pow(0.02, dt);
      let got = false;
      if (it.t > 0.35) {
        const { pl, d } = this.nearestPlayer(it.x, it.p);
        if (pl) {
          const reach = it.kind === 'mp' || it.kind === 'sparkle' ? magnet : 1.2;
          if (d < reach) {
            const k = Math.min(1, dt * 9);
            it.x += (pl.x - it.x) * k;
            it.p += (pl.p - it.p) * k;
          }
          if (d < 0.45) {
            got = this.collect(pl, it);
          }
        }
      }
      if (!got && it.t < 40) keep.push(it);
    }
    this.pickups = keep;
  }

  private collect(pl: Player, it: Pickup): boolean {
    if (it.kind === 'mp') {
      if (pl.mp >= 30) {
        // Full: give it to the other hero if they can use it.
        const other = this.players.find((o) => o !== pl && !o.down && o.mp < 30);
        if (!other) return false;
        pl = other;
      }
      const before = pl.mp;
      pl.mp = Math.min(30, pl.mp + it.v + this.buff('mana') * 0.5);
      if (before < 30 && pl.mp >= 30) {
        this.text(pl.x, pl.p, 'WIZARD READY!', '#d6b8ff');
        this.sound('ready');
      } else this.sound('mp');
      return true;
    }
    if (it.kind === 'sparkle') {
      this.addSparkles(it.v);
      this.sparklesThisRun += it.v;
      this.text(pl.x, pl.p, `+${it.v} ✨`, '#fff0a8');
      this.sound('coin');
      return true;
    }
    if (pl.hp >= pl.maxHp) return false;
    pl.hp = Math.min(pl.maxHp, pl.hp + it.v);
    this.sound('heal');
    return true;
  }

  // ---------- the special wizard ----------
  private updateWizards(dt: number) {
    const keep: Wizard[] = [];
    for (const w of this.wizards) {
      w.t += dt;
      const owner = this.players[w.owner];
      // Float along behind the hero who called it.
      const hx = owner.x - 1.1;
      const hp = owner.p - 0.4;
      w.x += (hx - w.x) * Math.min(1, dt * 2);
      w.p += (hp - w.p) * Math.min(1, dt * 2);
      // Pick the nearest thing to blast.
      let best: { x: number; p: number; e?: Enemy; b?: Boss; m?: Brute } | null = null;
      let bd = 10;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - w.x, e.p - w.p);
        if (d < bd) {
          bd = d;
          best = { x: e.x, p: e.p, e };
        }
      }
      for (const m of this.dozen) {
        const d = Math.hypot(m.x - w.x, m.p - w.p);
        if (d < 12 && (!best || d < bd + 2)) {
          bd = d;
          best = { x: m.x, p: m.p, m };
        }
      }
      const b = this.boss;
      if (b && b.hidden <= 0) {
        const d = Math.hypot(b.x - w.x, b.p - w.p);
        if (d < 12 && (!best || d < bd + 3)) best = { x: b.x, p: b.p, b };
      }
      if (best) {
        w.tx = best.x;
        w.tp = best.p;
        w.tick += dt;
        if (w.tick > 0.1) {
          w.tick = 0;
          const dmg = 1.3 * this.powerOf(owner);
          if (best.e) this.hurtEnemyQuiet(best.e, dmg);
          if (best.b) this.hurtBoss(best.b, dmg * 0.8, true);
          // The wizard's beam takes about one heart every 1.5 seconds off a Dozen boss.
          if (best.m) this.hurtBrute(best.m, 0.13 * this.powerOf(owner), true);
        }
      } else {
        w.tx = null;
        w.tp = null;
      }
      if (w.t > w.solid) {
        // Breaking apart: little pixels fall off.
        if (Math.random() < dt * 30) {
          this.fx.push({
            x: w.x + (Math.random() - 0.5) * 0.6, p: w.p + (Math.random() - 0.5) * 0.3, kind: 'pixel', t: 0, dur: 0.8,
            color: ['#6a3fc8', '#ffe066', '#f1c9a0', '#ffffff', '#3a2a8a'][Math.floor(Math.random() * 5)], h: 30 + Math.random() * 50,
            vx: (Math.random() - 0.5) * 1.5, vp: (Math.random() - 0.5) * 1.5,
          });
        }
      }
      if (w.t < w.solid + w.fade) keep.push(w);
      else this.sound('poof');
    }
    this.wizards = keep;
  }

  // ---------- the Booty Man ----------
  /** Tim's page: the Booty Man follows you, but doesn't attack unless you use your ultimate (the special wizard). */
  private updateBuddy(dt: number) {
    const bm = this.buddy;
    bm.kickT = Math.max(0, bm.kickT - dt);
    bm.kickCd = Math.max(0, bm.kickCd - dt);
    const c = this.center();
    // Lost far behind (a checkpoint jump or a wall in the way): hop back next to the heroes.
    if (Math.hypot(bm.x - c.x, bm.p - c.p) > 14) {
      // Right next to the heroes if there's room (detour paths, the cloud), otherwise back on the road.
      const spots = [[0.6, -1.2], [-0.6, -1.2], [0.9, 0], [-0.9, 0], [0, 1]];
      const s = spots.find(([ox, op]) => !blocked(c.x + ox, c.p + op, 0.26));
      if (s) {
        bm.x = c.x + s[0];
        bm.p = c.p + s[1];
      } else {
        bm.p = c.p - 1.2;
        bm.x = roadX(bm.p);
      }
      this.puff(bm.x, bm.p, '#ffe9a0', 8);
    }
    bm.fighting = this.wizards.length > 0;
    let tx = c.x + 0.6;
    let tp = c.p - 1.8; // walk a little behind the heroes
    let near = 1.4;
    let speed = 4.6;
    let target: { x: number; p: number; e?: Enemy; b?: Boss; m?: Brute } | null = null;
    if (bm.fighting) {
      // Ultimate is on: run at the nearest monster close to the heroes and kick it with the magic sock.
      let bd = 9;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - c.x, e.p - c.p);
        if (d < bd) {
          bd = d;
          target = { x: e.x, p: e.p, e };
        }
      }
      for (const m of this.dozen) {
        const d = Math.hypot(m.x - c.x, m.p - c.p);
        if (d < bd) {
          bd = d;
          target = { x: m.x, p: m.p, m };
        }
      }
      const b = this.boss;
      if (b && b.hidden <= 0 && Math.hypot(b.x - c.x, b.p - c.p) < 11 && (!target || Math.hypot(b.x - bm.x, b.p - bm.p) < bd + 2)) target = { x: b.x, p: b.p, b };
      if (target) {
        tx = target.x;
        tp = target.p;
        near = (target.e ? target.e.def.size : target.m ? 0.8 : target.b!.def.size) + 0.45;
        speed = 6.5;
      }
    }
    const dx = tx - bm.x;
    const dp = tp - bm.p;
    const d = Math.hypot(dx, dp);
    bm.moving = d > near;
    if (bm.moving) {
      const sp = Math.min(d - near + 0.05, (d > 6 ? speed * 1.5 : speed) * dt);
      this.moveCircle(bm, (dx / d) * sp, (dp / d) * sp, 0.26);
      bm.walkT += dt * 9;
    }
    if (d > 0.05) {
      bm.fx = dx / d;
      bm.fp = dp / d;
    }
    if (target && d < near + 0.35 && bm.kickCd <= 0) {
      bm.kickCd = 0.45;
      bm.kickT = 0.25;
      const dmg = 4 * this.power();
      const kx = d > 0.01 ? dx / d : 1;
      const kp = d > 0.01 ? dp / d : 0;
      if (target.e) this.hurtEnemy(target.e, dmg, kx, kp, 7);
      else if (target.m) this.hurtBrute(target.m, this.power());
      else if (target.b) this.hurtBoss(target.b, dmg * 0.8);
      this.fx.push({ x: bm.x + kx * 0.5, p: bm.p + kp * 0.5, kind: 'spark', t: 0, dur: 0.25, color: '#ffd84a' });
      this.sound('bonk');
    }
  }

  private hurtEnemyQuiet(e: Enemy, dmg: number) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.flash = 0.06;
    if (e.hp <= 0) this.killEnemy(e);
  }

  // ---------- bosses ----------
  hurtBoss(b: Boss, dmg: number, quiet = false) {
    if (b.hp <= 0) return;
    b.hp -= dmg;
    b.flash = 0.1;
    if (!quiet) {
      this.text(b.x, b.p, String(Math.round(dmg)), '#ffe9a0');
      this.sound('hit');
    }
    // Bosses shake loose MP and the odd heart as they get hit, so the wizard is ready a few times a fight.
    while (b.hp <= b.dropAt) {
      b.dropAt -= 12;
      this.drop(b.x, b.p, 'mp', 2);
      this.drop(b.x, b.p, 'mp', 2);
      if (Math.random() < 0.35) this.drop(b.x, b.p, 'heart', 2);
    }
    if (b.hp <= 0) this.bossDown(b);
  }

  private bossDown(b: Boss) {
    this.boss = null;
    this.save.bosses[b.idx] = true;
    this.teles = [];
    this.shots = this.shots.filter((s) => s.hero);
    for (const e of this.enemies) if (e.minion) this.puff(e.x, e.p, e.def.color, 6);
    this.enemies = this.enemies.filter((e) => !e.minion);
    this.puff(b.x, b.p, '#ffe066', 30);
    this.shake = 1;
    for (let i = 0; i < 8; i++) this.drop(b.x, b.p, 'sparkle', Math.ceil(b.def.sparkles / 8));
    for (let i = 0; i < 3; i++) this.drop(b.x, b.p, 'heart', 2);
    this.sound('win');
    this.events.push({ e: 'boss-won', i: b.idx });
  }

  private updateBoss(b: Boss, dt: number) {
    b.flash = Math.max(0, b.flash - dt);
    b.actT -= dt;
    b.hidden = Math.max(0, b.hidden - dt);
    const { pl, d } = this.nearestPlayer(b.x, b.p);
    if (!pl) return;
    const a = arenaFor(b.idx);
    const dx = (pl.x - b.x) / (d || 1);
    const dp = (pl.p - b.p) / (d || 1);
    const toward = Math.atan2(pl.p - b.p, pl.x - b.x);
    const half = b.hp < b.maxHp / 2;
    const s = b.def.size;
    b.fx = dx;
    const walk = (sp: number) => this.moveCircle(b, dx * sp * dt, dp * sp * dt, Math.min(0.6, s * 0.6));
    const clampArena = () => {
      const ox = b.x - a.x;
      const op = b.p - a.p;
      const od = Math.hypot(ox, op);
      if (od > ARENA_R - s) {
        b.x = a.x + (ox / od) * (ARENA_R - s);
        b.p = a.p + (op / od) * (ARENA_R - s);
        return true;
      }
      return false;
    };
    // Touching a boss stings a little.
    if (d < s + 0.3 && b.hidden <= 0) this.hurtPlayer(pl, 1, b.x, b.p);

    const next = (act: string, t: number) => {
      b.act = act;
      b.actT = t;
    };
    const ring = (n: number, speed: number, kind: ShotKind, dmg: number, off = 0, r = 0.22) => {
      for (let i = 0; i < n; i++) this.enemyShot(b.x, b.p, off + (i / n) * Math.PI * 2, speed, kind, dmg, r, 4);
    };
    const fan = (n: number, spread: number, speed: number, kind: ShotKind, dmg: number, r = 0.22) => {
      for (let i = 0; i < n; i++) this.enemyShot(b.x, b.p, toward + (i - (n - 1) / 2) * spread, speed, kind, dmg, r, 4);
    };
    const tele = (t: Omit<Tele, 't'>) => this.teles.push({ ...t, t: 0 });

    switch (b.def.kind) {
      case 'troll': {
        if (b.act === 'idle' || b.act === 'walk') {
          walk(1.3);
          if (b.actT <= 0) {
            b.step++;
            if (b.step % 3 === 0) {
              next('slamWind', 1.0);
              tele({ kind: 'circle', x: b.x, p: b.p, r: 2.6, angle: 0, width: 0, dur: 1.0 });
            } else {
              next('chargeWind', 1.1);
              b.ax = dx;
              b.ap = dp;
              tele({ kind: 'line', x: b.x, p: b.p, r: 8, angle: toward, width: 1.4, dur: 1.1 });
            }
          }
        } else if (b.act === 'chargeWind') {
          if (b.actT <= 0) next('charge', 0.8);
        } else if (b.act === 'charge') {
          this.moveCircle(b, b.ax * 9 * dt, b.ap * 9 * dt, 0.6);
          if (clampArena() || b.actT <= 0) {
            next('stun', 1.4);
            this.shake = 0.5;
            this.sound('thud');
          }
        } else if (b.act === 'slamWind') {
          if (b.actT <= 0) {
            for (const h of this.players) if (Math.hypot(h.x - b.x, h.p - b.p) < 2.6) this.hurtPlayer(h, 2, b.x, b.p);
            ring(half ? 10 : 8, 4, 'rock', 1, Math.random());
            this.fx.push({ x: b.x, p: b.p, kind: 'ring', t: 0, dur: 0.5, color: '#c9a070' });
            this.shake = 0.6;
            this.sound('thud');
            next('walk', 2.2);
          }
        } else if (b.act === 'stun') {
          if (b.actT <= 0) next('walk', half ? 1.6 : 2.2);
        }
        break;
      }
      case 'crab': {
        if (b.act === 'idle' || b.act === 'scuttle') {
          // Sidestep across you.
          const sx = -dp;
          const sp = dx;
          const dir = Math.sin(this.time * 0.9) > 0 ? 1 : -1;
          this.moveCircle(b, sx * dir * 2.6 * dt, sp * dir * 2.6 * dt, 0.6);
          if (d > 5) walk(1.2);
          clampArena();
          if (b.actT <= 0) {
            b.step++;
            if (b.step % 3 === 0) {
              next('pinchWind', 0.9);
              b.ax = dx;
              b.ap = dp;
              tele({ kind: 'line', x: b.x, p: b.p, r: 7, angle: toward, width: 1.5, dur: 0.9 });
            } else next('bubbles', 1.2);
          }
        } else if (b.act === 'bubbles') {
          if (b.step >= 0 && b.actT < 1.0 && b.ax !== 99) {
            fan(5, 0.28, 3.4, 'bubble', 1, 0.26);
            b.ax = 99;
            this.sound('bubble');
          }
          if (b.actT <= 0) {
            b.ax = 0;
            next('scuttle', 2);
            if (half && b.summonT <= 0) {
              b.summonT = 12;
              for (let i = 0; i < 2; i++) this.addEnemy(ENEMIES.crab, a.x + (i ? 3 : -3), a.p, true);
            }
          }
        } else if (b.act === 'pinchWind') {
          if (b.actT <= 0) next('pinch', 0.6);
        } else if (b.act === 'pinch') {
          this.moveCircle(b, b.ax * 10 * dt, b.ap * 10 * dt, 0.6);
          if (clampArena() || b.actT <= 0) next('scuttle', 1.8);
        }
        b.summonT -= dt;
        break;
      }
      case 'golem': {
        b.summonT -= dt;
        if (b.summonT <= 0) {
          b.summonT = half ? 10 : 14;
          for (let i = 0; i < 2; i++) this.addEnemy(ENEMIES.bunny, b.x + (i ? 1.5 : -1.5), b.p - 1, true);
        }
        if (b.act === 'idle' || b.act === 'walk') {
          walk(1.0);
          if (b.actT <= 0) {
            b.step++;
            if (b.step % 3 === 0) {
              next('stompWind', 1.1);
              tele({ kind: 'circle', x: b.x, p: b.p, r: 2.4, angle: 0, width: 0, dur: 1.1 });
            } else next('throw', 1.6);
          }
        } else if (b.act === 'throw') {
          // Three big snowballs, one after another.
          const k = Math.floor((1.6 - b.actT) / 0.45);
          if (k > b.ap && k <= 3) {
            b.ap = k;
            this.shots.push({ x: b.x, p: b.p, vx: dx * 4.2, vp: dp * 4.2, r: 0.35, dmg: 1, life: Math.min(3, d / 4.2), hero: false, owner: -1, pierce: false, hits: new Set(), kind: 'snow', patch: true });
            this.sound('throw');
          }
          if (b.actT <= 0) {
            b.ap = 0;
            next('walk', 2);
          }
        } else if (b.act === 'stompWind') {
          if (b.actT <= 0) {
            for (const h of this.players) if (Math.hypot(h.x - b.x, h.p - b.p) < 2.4) this.hurtPlayer(h, 2, b.x, b.p);
            ring(half ? 12 : 9, 3.8, 'ice', 1, Math.random());
            this.shake = 0.6;
            this.sound('thud');
            next('walk', 2.2);
          }
        }
        break;
      }
      case 'drake': {
        if (b.act === 'idle' || b.act === 'fly') {
          if (b.actT > 0) {
            // Fly to a spot on the edge of the nest.
            const tx = a.x + Math.cos(b.ax) * 5.5;
            const tp = a.p + Math.sin(b.ax) * 5.5;
            const ox = tx - b.x;
            const op = tp - b.p;
            const od = Math.hypot(ox, op);
            if (od > 0.2) {
              b.x += (ox / od) * Math.min(od, 5 * dt);
              b.p += (op / od) * Math.min(od, 5 * dt);
            }
          } else {
            b.step++;
            if (b.step % 3 === 0) {
              next('breathWind', 1.1);
              b.beamA = toward;
              tele({ kind: 'cone', x: b.x, p: b.p, r: 5.5, angle: toward, width: 0.5, dur: 1.1 });
            } else next('fireballs', 1.3);
          }
        } else if (b.act === 'fireballs') {
          const k = Math.floor((1.3 - b.actT) / 0.5);
          if (k > b.ap && k <= 2) {
            b.ap = k;
            fan(half ? 5 : 3, 0.3, 4.6, 'fire', 1, 0.24);
            this.sound('fire');
          }
          if (b.actT <= 0) {
            b.ap = 0;
            b.ax = Math.random() * Math.PI * 2;
            next('fly', 1.6);
          }
        } else if (b.act === 'breathWind') {
          if (b.actT <= 0) next('breath', 1.2);
        } else if (b.act === 'breath') {
          for (const h of this.players) {
            const hx = h.x - b.x;
            const hp = h.p - b.p;
            const hd = Math.hypot(hx, hp);
            let da = Math.atan2(hp, hx) - b.beamA;
            da = Math.atan2(Math.sin(da), Math.cos(da));
            if (hd < 5.5 && Math.abs(da) < 0.5) this.hurtPlayer(h, 2, b.x, b.p);
          }
          if (Math.random() < 0.9) {
            const fa = b.beamA + (Math.random() - 0.5) * 0.9;
            const fs = 4 + Math.random() * 3;
            this.fx.push({ x: b.x, p: b.p, kind: 'flame', t: 0, dur: 0.7, vx: Math.cos(fa) * fs, vp: Math.sin(fa) * fs, color: Math.random() < 0.5 ? '#ff7a1a' : '#ffd23f' });
          }
          if (b.actT <= 0) {
            b.ax = Math.random() * Math.PI * 2;
            next('fly', 1.8);
          }
        }
        break;
      }
      case 'wizard': {
        const phase = b.hp > b.maxHp * 0.6 ? 1 : b.hp > b.maxHp * 0.25 ? 2 : 3;
        b.summonT -= dt;
        if (phase >= 2 && b.summonT <= 0) {
          b.summonT = 11;
          for (let i = 0; i < 2; i++) this.addEnemy(ENEMIES.shade, a.x + (i ? 4 : -4), a.p + 2, true);
        }
        if (b.act === 'idle' || b.act === 'float') {
          b.x += Math.cos(this.time) * dt * 0.6;
          if (b.actT <= 0) {
            b.step++;
            const pick = phase === 3 && b.step % 4 === 0 ? 'beamWind' : b.step % 3 === 0 ? 'teleport' : phase >= 2 && b.step % 2 === 0 ? 'spiral' : 'volley';
            if (pick === 'beamWind') {
              b.beamA = toward - 0.9;
              tele({ kind: 'line', x: b.x, p: b.p, r: 12, angle: b.beamA, width: 0.8, dur: 1.3 });
              next('beamWind', 1.3);
            } else if (pick === 'teleport') {
              b.hidden = 0.6;
              this.puff(b.x, b.p, '#9a5aff', 12);
              const ang = Math.random() * Math.PI * 2;
              b.x = a.x + Math.cos(ang) * 4.5;
              b.p = a.p + Math.sin(ang) * 4.5;
              this.sound('teleport');
              next('float', 1.0);
            } else next(pick, pick === 'spiral' ? 2.4 : 1.6);
          }
        } else if (b.act === 'volley') {
          const k = Math.floor((1.6 - b.actT) / 0.5);
          if (k > b.ap && k <= 3) {
            b.ap = k;
            // In the mech suit: a wider fan of rockets.
            if (b.mech) fan(5, 0.22, 4.6, 'fire', 1, 0.24);
            else fan(3, 0.25, 4.2, 'dark', 1);
            this.sound(b.mech ? 'fire' : 'dark');
          }
          if (b.actT <= 0) {
            b.ap = 0;
            next('float', 1.2);
          }
        } else if (b.act === 'spiral') {
          b.ax += dt;
          if (b.ax > 0.4) {
            b.ax = 0;
            ring(8, 2.8, 'dark', 1, this.time * 1.3);
            this.sound('dark');
          }
          if (b.actT <= 0) next('float', 1.4);
        } else if (b.act === 'beamWind') {
          if (b.actT <= 0) {
            b.beamOn = true;
            next('beam', 2.4);
            this.sound('beam');
          }
        } else if (b.act === 'beam') {
          b.beamA += dt * 0.75;
          for (const h of this.players) {
            const hx = h.x - b.x;
            const hp = h.p - b.p;
            const along = hx * Math.cos(b.beamA) + hp * Math.sin(b.beamA);
            const side = Math.abs(-hx * Math.sin(b.beamA) + hp * Math.cos(b.beamA));
            if (along > 0 && along < 12 && side < 0.45) this.hurtPlayer(h, 2, b.x, b.p);
          }
          if (b.actT <= 0) {
            b.beamOn = false;
            next('float', 1.5);
          }
        }
        break;
      }
    }
  }

  // ---------- buffs on the ground ----------
  buffReady(i: number) {
    const t = this.buffTaken.get(i);
    return t === undefined || this.time - t >= GROUND_BUFF_BACK;
  }
  private updateGroundBuffs() {
    if (this.onCloud) return;
    BUFF_SPOTS.forEach((b, i) => {
      if (!this.buffReady(i)) return;
      const pl = this.alive().find((h) => Math.hypot(h.x - b.x, h.p - b.p) < 0.7);
      if (!pl) return;
      this.buffTaken.set(i, this.time);
      const def = GROUND_BUFFS[b.id];
      if (b.id === 'zoom' || b.id === 'mighty' || b.id === 'rapid') pl.boost[b.id] = def.secs;
      else if (b.id === 'bubble') pl.shield = true;
      else if (b.id === 'magic') pl.mp = 30;
      else if (b.id === 'apple') pl.hp = pl.maxHp;
      this.text(pl.x, pl.p, `${def.icon} ${def.name}!`, def.color);
      this.fx.push({ x: b.x, p: b.p, kind: 'ring', t: 0, dur: 0.5, color: def.color });
      this.sound('powerup');
      this.events.push({ e: 'buff', id: b.id, who: pl.hero });
    });
  }

  // ---------- the secret blue button and the cloud plateau ----------
  private updateBlue() {
    const btn = this.onCloud ? CLOUD_DOWN : BLUE;
    const close = (r: number) => this.players.some((pl) => !pl.down && Math.hypot(pl.x - btn.x, pl.p - btn.p) < r);
    if (!close(1.8)) this.blueArmed = true;
    if (this.blueArmed && close(0.7) && !this.boss && this.pendingBoss < 0) {
      this.blueArmed = false;
      this.fling = { t: 0, toCloud: !this.onCloud, moved: false };
      this.wizards = [];
      this.sound('click');
      this.sound('fling');
      this.puff(btn.x, btn.p, '#6ab8ff', 16);
      this.fx.push({ x: btn.x, p: btn.p, kind: 'ring', t: 0, dur: 0.8, color: '#6ab8ff' });
    }
    // The treasure chest.
    const ch = this.chest;
    if (this.onCloud && ch && !ch.open && this.alive().some((pl) => Math.hypot(pl.x - CLOUD_CHEST.x, pl.p - CLOUD_CHEST.p) < 1.1)) this.openChest();
  }

  private updateFling(dt: number) {
    const f = this.fling!;
    f.t += dt;
    const half = FLING_T / 2;
    const k = f.t < half ? f.t / half : Math.max(0, (FLING_T - f.t) / half);
    for (const pl of this.players) pl.air = k * k * 12;
    if (!f.moved && f.t >= half) {
      // At the top of the fling, everyone swaps places with the sky.
      f.moved = true;
      this.onCloud = f.toCloud;
      const to = f.toCloud ? CLOUD_LAND : { x: BLUE.x, p: BLUE.p - 1.6 };
      this.players.forEach((pl, i) => {
        pl.x = to.x + (i === 0 ? -0.8 : 0.8);
        pl.p = to.p;
        if (pl.down) {
          pl.down = false;
          pl.hp = Math.ceil(pl.maxHp / 2);
        }
      });
      this.buddy.x = to.x + 0.6;
      this.buddy.p = to.p - 1.4;
      this.enemies = [];
      this.shots = [];
      this.teles = [];
      this.patches = [];
      this.pickups = [];
      this.dozen = [];
      this.dozenNext = -1;
      this.dozenWaiting = false;
      this.chest = f.toCloud && this.save.dozen >= DOZEN_WAVES ? { open: CHEST_GEAR.every((g) => this.has(g.id)) } : null;
      this.events.push({ e: 'snap' });
    }
    if (f.t >= FLING_T) {
      this.fling = null;
      for (const pl of this.players) {
        pl.air = 0;
        pl.inv = 1;
      }
      this.shake = 0.5;
      this.sound('land');
      this.puff(this.center().x, this.center().p, '#ffffff', 14);
      if (this.onCloud) {
        const first = this.save.dozen === 0;
        if (this.save.dozen < DOZEN_WAVES) this.dozenWaiting = true;
        this.events.push({ e: 'cloud', first });
      } else this.events.push({ e: 'down-again' });
    }
  }

  /** After the cloud cutscene: the Destruction Dozen come out, three at a time. */
  startDozen() {
    if (!this.onCloud || this.save.dozen >= DOZEN_WAVES) return;
    this.dozenWaiting = false;
    this.dozenNext = 1;
  }

  private spawnWave() {
    const w = this.save.dozen;
    const defs = DOZEN.slice(w * DOZEN_WAVE, (w + 1) * DOZEN_WAVE);
    defs.forEach((def, i) => {
      const a = Math.PI / 2 + (i - (defs.length - 1) / 2) * 0.9;
      const hp = DOZEN_HEARTS * 2;
      const x = CLOUD.x + Math.cos(a) * 6;
      const p = CLOUD.p + Math.sin(a) * 6;
      this.dozen.push({
        def, idx: w * DOZEN_WAVE + i, x, p, hp, maxHp: hp, flash: 0, act: 'walk', actT: 1.5 + i * 0.8, step: i, ax: 0, ap: 0,
        hx: x, hp0: p, tx: x, tp: p, shots: 0, t: Math.random() * 3, fx: 1,
      });
      this.puff(x, p, def.color2, 14);
      this.fx.push({ x, p, kind: 'ring', t: 0, dur: 0.7, color: def.color2 });
    });
    this.sound('roar');
    this.shake = 0.6;
    this.events.push({ e: 'dozen-wave', wave: w });
  }

  private updateDozen(dt: number) {
    if (!this.onCloud) return;
    if (this.dozenNext >= 0) {
      this.dozenNext -= dt;
      if (this.dozenNext < 0) this.spawnWave();
    }
    const rest = () => 1.4 + Math.random() * 1.2 + this.dozen.length * 0.4;
    for (const m of this.dozen) {
      m.t += dt;
      m.flash = Math.max(0, m.flash - dt);
      m.actT -= dt;
      const { pl, d } = this.nearestPlayer(m.x, m.p);
      if (!pl) continue;
      const dx = (pl.x - m.x) / (d || 1);
      const dp = (pl.p - m.p) / (d || 1);
      const toward = Math.atan2(dp, dx);
      if (m.act !== 'charge') m.fx = dx + dp < 0 ? -1 : 1;
      const next = (act: string, t: number) => {
        m.act = act;
        m.actT = t;
      };
      const ring = (n: number, speed: number, off: number) => {
        for (let i = 0; i < n; i++) this.enemyShot(m.x, m.p, off + (i / n) * Math.PI * 2, speed, m.def.shot, 1, 0.22, 4);
      };
      if (d < 0.95 && m.act !== 'hop') this.hurtPlayer(pl, 1, m.x, m.p);
      switch (m.act) {
        case 'walk': {
          if (d > 2.2) this.moveCircle(m, dx * m.def.speed * dt, dp * m.def.speed * dt, 0.5);
          if (m.actT <= 0) {
            const mv = m.def.moves[m.step++ % m.def.moves.length];
            if (mv === 'charge') {
              m.ax = dx;
              m.ap = dp;
              this.teles.push({ kind: 'line', x: m.x, p: m.p, r: 7, angle: toward, width: 1.3, t: 0, dur: 1 });
              next('chargeWind', 1);
            } else if (mv === 'slam') {
              this.teles.push({ kind: 'circle', x: m.x, p: m.p, r: 2.4, angle: 0, width: 0, t: 0, dur: 1 });
              next('slamWind', 1);
            } else if (mv === 'fan') {
              m.shots = 0;
              next('fan', 1.2);
            } else if (mv === 'ring') next('ringWind', 0.6);
            else if (mv === 'hop') {
              m.hx = m.x;
              m.hp0 = m.p;
              m.tx = pl.x;
              m.tp = pl.p;
              this.teles.push({ kind: 'circle', x: pl.x, p: pl.p, r: 1.7, angle: 0, width: 0, t: 0, dur: 1 });
              next('hop', 1);
            } else if (mv === 'summon') {
              if (this.enemies.length < 4) {
                for (let i = 0; i < 2; i++) this.addEnemy(m.def.shot === 'spore' ? ENEMIES.spore : ENEMIES.owl, m.x + (i ? 1.2 : -1.2), m.p - 0.8, true);
              }
              next('walk', rest());
            } else {
              m.ax = 0;
              next('spiral', 2);
            }
          }
          break;
        }
        case 'chargeWind':
          if (m.actT <= 0) next('charge', 0.7);
          break;
        case 'charge':
          this.moveCircle(m, m.ax * 8 * dt, m.ap * 8 * dt, 0.5);
          if (m.actT <= 0) next('walk', rest());
          break;
        case 'slamWind':
          if (m.actT <= 0) {
            for (const h of this.players) if (Math.hypot(h.x - m.x, h.p - m.p) < 2.4) this.hurtPlayer(h, 2, m.x, m.p);
            ring(8, 3.6, Math.random());
            this.fx.push({ x: m.x, p: m.p, kind: 'ring', t: 0, dur: 0.5, color: m.def.color2 });
            this.shake = Math.min(1, this.shake + 0.4);
            this.sound('thud');
            next('walk', rest());
          }
          break;
        case 'fan': {
          const k = Math.floor((1.2 - m.actT) / 0.4);
          if (k > m.shots && k <= 2) {
            m.shots = k;
            for (let i = 0; i < 3; i++) this.enemyShot(m.x, m.p, toward + (i - 1) * 0.28, 4.2, m.def.shot, 1, 0.22, 4);
            this.sound('throw');
          }
          if (m.actT <= 0) next('walk', rest());
          break;
        }
        case 'ringWind':
          if (m.actT <= 0) {
            ring(10, 3.4, Math.random());
            this.sound('dark');
            next('walk', rest());
          }
          break;
        case 'hop': {
          const k = Math.min(1, 1 - m.actT);
          const nx = m.hx + (m.tx - m.hx) * k;
          const np = m.hp0 + (m.tp - m.hp0) * k;
          if (!blocked(nx, np, 0.3)) {
            m.x = nx;
            m.p = np;
          }
          if (m.actT <= 0) {
            for (const h of this.players) if (Math.hypot(h.x - m.x, h.p - m.p) < 1.7) this.hurtPlayer(h, 2, m.x, m.p);
            ring(6, 3.2, Math.random());
            this.shake = Math.min(1, this.shake + 0.4);
            this.sound('thud');
            next('walk', rest());
          }
          break;
        }
        case 'spiral':
          m.ax += dt;
          if (m.ax > 0.38) {
            m.ax = 0;
            ring(6, 2.8, this.time * 1.7 + m.idx);
            this.sound('dark');
          }
          if (m.actT <= 0) next('walk', rest());
          break;
      }
    }
    // Don't stand in each other.
    for (let i = 0; i < this.dozen.length; i++) {
      for (let j = i + 1; j < this.dozen.length; j++) {
        const a = this.dozen[i];
        const b = this.dozen[j];
        const dx = b.x - a.x;
        const dp = b.p - a.p;
        const d = Math.hypot(dx, dp);
        if (d > 0.001 && d < 1.4) {
          const push = (1.4 - d) / 2;
          this.moveCircle(a, (-dx / d) * push, (-dp / d) * push, 0.5);
          this.moveCircle(b, (dx / d) * push, (dp / d) * push, 0.5);
        }
      }
    }
  }

  /** Takes half-hearts off a Destruction Dozen boss. */
  hurtBrute(m: Brute, halves: number, quiet = false) {
    if (m.hp <= 0) return;
    m.hp -= halves;
    m.flash = 0.1;
    if (!quiet) {
      const h = Math.round(halves * 5) / 10;
      this.text(m.x, m.p, `-${h === 0.5 ? '½' : h} ♥`, '#ff9aa8');
      this.sound('hit');
      if (Math.random() < 0.15 * halves) this.drop(m.x, m.p, 'mp', 2);
    }
    if (m.hp <= 0) this.bruteDown(m);
  }

  private bruteDown(m: Brute) {
    this.dozen = this.dozen.filter((o) => o !== m);
    this.puff(m.x, m.p, m.def.color, 24);
    this.puff(m.x, m.p, m.def.color2, 12);
    this.shake = 0.8;
    this.sound('win');
    this.text(m.x, m.p, `${m.def.name} is beaten!`, '#ffe066');
    for (let i = 0; i < 4; i++) this.drop(m.x, m.p, 'sparkle', 3);
    for (let i = 0; i < 2; i++) this.drop(m.x, m.p, 'mp', 2);
    this.drop(m.x, m.p, 'heart', 2);
    if (this.dozen.length) return;
    // Wave cleared.
    for (const e of this.enemies) if (e.minion) this.puff(e.x, e.p, e.def.color, 6);
    this.enemies = this.enemies.filter((e) => !e.minion);
    this.shots = this.shots.filter((s) => s.hero);
    this.teles = [];
    this.save.dozen++;
    if (this.save.dozen >= DOZEN_WAVES) this.events.push({ e: 'dozen-won' });
    else {
      this.dozenNext = 3.5;
      this.events.push({ e: 'toast', text: `Wave ${this.save.dozen} of ${DOZEN_WAVES} beaten! ${DOZEN.length - this.save.dozen * DOZEN_WAVE} of the Destruction Dozen left...` });
    }
  }

  /** After the mech cutscene: the Dark Wizard left a treasure chest behind. */
  spawnChest() {
    if (!this.onCloud) return;
    this.chest = { open: CHEST_GEAR.every((g) => this.has(g.id)) };
    this.puff(CLOUD_CHEST.x, CLOUD_CHEST.p, '#ffe066', 20);
    this.fx.push({ x: CLOUD_CHEST.x, p: CLOUD_CHEST.p, kind: 'ring', t: 0, dur: 0.8, color: '#ffe066' });
    this.sound('fanfare');
  }

  private openChest() {
    this.chest!.open = true;
    for (const g of CHEST_GEAR) if (!this.has(g.id)) this.save.gear.push(g.id);
    this.puff(CLOUD_CHEST.x, CLOUD_CHEST.p, '#ffe066', 24);
    this.fx.push({ x: CLOUD_CHEST.x, p: CLOUD_CHEST.p, kind: 'ring', t: 0, dur: 0.8, color: '#ffe066' });
    this.sound('chest');
    this.events.push({ e: 'chest' });
  }

  // ---------- secret buttons ----------
  private updateSecrets() {
    for (let i = 0; i < SECRETS.length; i++) {
      if (this.pressed.has(i)) continue;
      const s = secretSpot(i);
      for (const pl of this.players) {
        if (pl.down) continue;
        if (Math.hypot(pl.x - s.x, pl.p - s.p) < 0.6) {
          this.pressed.add(i);
          this.sound('click');
          this.puff(s.x, s.p, '#ffe066', 14);
          this.fx.push({ x: s.x, p: s.p, kind: 'ring', t: 0, dur: 0.7, color: '#ffe066' });
          const gear = GEAR.find((g) => g.id === s.gear)!;
          if (!this.save.gear.includes(gear.id)) {
            this.save.gear.push(gear.id);
            this.events.push({ e: 'gear', id: gear.id });
            this.sound('fanfare');
            // Capes add hearts straight away.
            for (const h of this.players) {
              const m = this.maxHpOf(h.hero);
              h.hp += m - h.maxHp;
              h.maxHp = m;
            }
          } else {
            this.events.push({ e: 'gear-old', id: gear.id });
            for (let k = 0; k < 4; k++) this.drop(s.x, s.p, 'sparkle', 2);
          }
          break;
        }
      }
    }
  }

  private updateFx(dt: number) {
    for (const f of this.fx) {
      f.t += dt;
      if (f.vx !== undefined) {
        f.x += f.vx * dt;
        f.p += (f.vp ?? 0) * dt;
        if (f.kind === 'puff') {
          f.vx *= Math.pow(0.05, dt);
          f.vp = (f.vp ?? 0) * Math.pow(0.05, dt);
        }
      }
    }
    this.fx = this.fx.filter((f) => f.t < f.dur);
    if (this.fx.length > 400) this.fx.splice(0, this.fx.length - 400);
  }
}

export { GOAL };

// Tower Defence: the game itself, with no drawing or DOM, so it can run anywhere.
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import {
  COLS,
  ENEMIES,
  ORBS,
  ROWS,
  START_COINS,
  THEFT,
  TILE,
  TOWER,
  LAST_WAVE,
  endlessExtra,
  hpScale,
  waveBonus,
  WORLD_H, WORLD_W, waveGroups,
  type EnemyId,
  type MapDef,
  type TowerId,
} from './data';

export interface Pt {
  x: number;
  y: number;
}

export interface Enemy {
  id: number;
  type: EnemyId;
  mini: boolean; // a little slime from a split
  hp: number;
  maxHp: number;
  d: number; // distance along the path
  dir: 1 | -1; // +1 heading to the orbs, -1 running home
  carry: number; // orbs held
  slow: number; // 0..1
  slowT: number;
  burn: number; // damage per second
  burnT: number;
  fadeT: number; // ghosts: time in the current visible/faded phase
  faded: boolean;
  hitT: number; // flash when hit
  x: number;
  y: number;
  angle: number;
  walk: number; // animation clock
  gaveUp: boolean; // reached an empty vault
  rank?: 'gold' | 'king'; // Advanced mode: golden thieves and the Thief King
}

export interface Tower {
  id: number;
  type: TowerId;
  level: number; // 0, 1, 2
  col: number;
  row: number;
  x: number;
  y: number;
  cool: number;
  aim: number; // angle the head points
  target: number; // enemy id, or -1
  heat: number; // inferno ramp 0..1
  spent: number; // coins put in, for selling
  flash: number;
}

export interface LooseOrbs {
  id: number;
  d: number;
  n: number;
  bob: number;
}

export type Fx =
  | { k: 'bullet'; x: number; y: number; tx: number; ty: number; t: number; max: number; color: string }
  | { k: 'beam'; x: number; y: number; tx: number; ty: number; t: number; max: number; color: string; w: number }
  | { k: 'bolt'; pts: Pt[]; t: number; max: number }
  | { k: 'boom'; x: number; y: number; r: number; t: number; max: number; color: string }
  | { k: 'ring'; x: number; y: number; r: number; t: number; max: number; color: string }
  | { k: 'puff'; x: number; y: number; vx: number; vy: number; r: number; t: number; max: number; color: string }
  | { k: 'orb'; x: number; y: number; tx: number; ty: number; t: number; max: number }
  | { k: 'text'; x: number; y: number; text: string; t: number; max: number; color: string };

export interface Comet {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  max: number;
  dmg: number;
  r: number;
}

export interface Meteor {
  x: number;
  y: number;
  t: number;
  max: number;
  dmg: number;
  r: number;
}

export type Sfx = 'shoot' | 'zap' | 'laser' | 'boom' | 'bigboom' | 'steal' | 'pop' | 'build' | 'sell' | 'orb' | 'escape' | 'wave' | 'win' | 'lose' | 'frost' | 'flame';

export type Phase = 'build' | 'wave' | 'won' | 'lost';

/** The cards Advanced mode offers after every other wave. */
const CARDS: Card[] = [
  { id: 'dmg', icon: '💥', name: 'Bigger bangs', note: 'Every tower hits a quarter harder.', max: 6 },
  { id: 'rate', icon: '⚡', name: 'Faster towers', note: 'Every tower shoots a fifth faster.', max: 5 },
  { id: 'range', icon: '🔭', name: 'Telescopes', note: 'Every tower reaches 12% farther.', max: 4 },
  { id: 'gold', icon: '💰', name: 'Gold rush', note: 'Two more coins for every thief.', max: 4 },
  { id: 'crit', icon: '🎯', name: 'Lucky shots', note: 'One hit in ten does five times the damage.', max: 3 },
  { id: 'glue', icon: '🍯', name: 'Sticky road', note: 'Everyone walks 8% slower.', max: 3 },
  { id: 'storm', icon: '🌩️', name: 'Thunder cloud', note: 'Lightning hits a thief every few seconds.', max: 4 },
  { id: 'home', icon: '🔮', name: 'Call home', note: 'Ten stolen orbs come back right now.', max: 5 },
];

interface Pending {
  type: EnemyId;
  at: number;
  king?: boolean;
}

const RESCUE_ORBS = 25, RESCUE_COINS = 150;

const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;

/** A tower's numbers with the mods and cards added. */
export function towerStats(type: TowerId, level: number) {
  const L = TOWER[type].levels[level];
  return { ...L, range: L.range * (1 + perk('range') * 0.12) * (modOn('far') ? 1.5 : 1), rate: L.rate * Math.pow(0.8, perk('rate')) * (modOn('quick') ? 0.45 : 1) };
}

export class Game {
  map: MapDef;
  pts: Pt[]; // path corners in pixels
  segLen: number[];
  pathLen: number;
  pathTiles = new Set<string>();
  vault: Pt;
  cave: Pt;

  coins = START_COINS;
  vaultOrbs = ORBS;
  lostOrbs = 0;
  /** The vault fairy helps once per game, when the last orb is gone. */
  rescued = false;
  wave = 0; // last wave started
  phase: Phase = 'build';
  endless = false;
  kills = 0;
  time = 0;

  enemies: Enemy[] = [];
  towers: Tower[] = [];
  loose: LooseOrbs[] = [];
  fx: Fx[] = [];
  comets: Comet[] = [];
  meteors: Meteor[] = [];
  pending: Pending[] = [];
  waveT = 0;
  private stormT = 0;
  private nextId = 1;

  /** Called for sounds. */
  onSfx: (s: Sfx) => void = () => {};
  /** Called when a wave is cleared, won or lost. */
  onEvent: (e: 'cleared' | 'won' | 'lost') => void = () => {};

  constructor(map: MapDef) {
    this.map = map;
    this.pts = map.path.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 }));
    this.segLen = [];
    let L = 0;
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1];
      const b = this.pts[i];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      this.segLen.push(l);
      L += l;
      // Mark every tile the path crosses.
      const steps = Math.ceil(l / (TILE / 4));
      for (let s = 0; s <= steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps;
        const y = a.y + ((b.y - a.y) * s) / steps;
        this.pathTiles.add(`${Math.floor(x / TILE)},${Math.floor(y / TILE)}`);
      }
    }
    this.pathLen = L;
    this.vault = this.pts[this.pts.length - 1];
    this.cave = this.pts[0];
  }

  /** Everything to keep about a game in progress (the map's own numbers and the sparkles are made again). */
  keep() {
    const { map, pts: _p, segLen: _s, pathLen: _l, pathTiles: _t, vault: _v, cave: _c, fx: _f, ...rest } = this;
    return { ...rest, map: map.id };
  }
  /** Puts a kept game back into a new one on the same map. */
  restore(k: ReturnType<Game['keep']>) {
    const { map: _m, ...rest } = k;
    Object.assign(this, rest);
  }

  /** Where on the map a point `d` along the path is. */
  at(d: number): Pt & { angle: number } {
    d = Math.max(0, Math.min(this.pathLen, d));
    for (let i = 0; i < this.segLen.length; i++) {
      const l = this.segLen[i];
      if (d <= l || i === this.segLen.length - 1) {
        const a = this.pts[i];
        const b = this.pts[i + 1];
        const f = l ? Math.min(1, d / l) : 0;
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: Math.atan2(b.y - a.y, b.x - a.x) };
      }
      d -= l;
    }
    return { ...this.vault, angle: 0 };
  }

  canBuild(col: number, row: number) {
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return false;
    if (this.pathTiles.has(`${col},${row}`)) return false;
    // The vault takes the tile around its end too.
    const vc = Math.floor(this.vault.x / TILE);
    const vr = Math.floor(this.vault.y / TILE);
    if (Math.abs(col - vc) <= 1 && Math.abs(row - vr) <= 1) return false;
    return !this.towers.some((t) => t.col === col && t.row === row);
  }

  build(type: TowerId, col: number, row: number): boolean {
    const def = TOWER[type];
    if (this.coins < def.cost || !this.canBuild(col, row)) return false;
    this.coins -= def.cost;
    this.towers.push({
      id: this.nextId++,
      type,
      level: 0,
      col,
      row,
      x: col * TILE + TILE / 2,
      y: row * TILE + TILE / 2,
      cool: 0.2,
      aim: -Math.PI / 2,
      target: -1,
      heat: 0,
      spent: def.cost,
      flash: 0,
    });
    this.onSfx('build');
    this.puffs(col * TILE + TILE / 2, row * TILE + TILE / 2, 8, '#e8dcc0');
    return true;
  }

  upgradeCost(t: Tower) {
    return t.level >= 2 ? Infinity : TOWER[t.type].up[t.level];
  }

  upgrade(t: Tower): boolean {
    const c = this.upgradeCost(t);
    if (this.coins < c) return false;
    this.coins -= c;
    t.spent += c;
    t.level++;
    t.flash = 0.6;
    this.onSfx('build');
    this.fx.push({ k: 'ring', x: t.x, y: t.y, r: 30, t: 0, max: 0.5, color: '#ffe066' });
    return true;
  }

  sellValue(t: Tower) {
    return Math.floor(t.spent * 0.7);
  }

  sell(t: Tower) {
    this.coins += this.sellValue(t);
    this.towers = this.towers.filter((x) => x !== t);
    this.onSfx('sell');
    this.puffs(t.x, t.y, 10, '#d8c8a8');
  }

  /** Orbs that are still yours: in the vault, carried by thieves, or rolling home. */
  orbsLeft() {
    return ORBS - this.lostOrbs;
  }

  startWave() {
    if (this.phase === 'won' || this.phase === 'lost') return;
    // Calling the next wave early while one is still going pays a little bonus.
    if (this.phase === 'wave') this.coins += 10;
    this.wave++;
    this.phase = 'wave';
    const extra = endlessExtra(this.wave);
    for (const g of waveGroups(this.wave)) {
      const count = Math.round(g.count * extra);
      for (let i = 0; i < count; i++) this.pending.push({ type: g.type, at: this.waveT + g.delay + i * g.gap });
    }
    if (advanced() && this.wave % 5 === 0) this.pending.push({ type: 'troll', at: this.waveT + 4, king: true });
    this.pending.sort((a, b) => a.at - b.at);
    this.onSfx('wave');
  }

  private spawn(type: EnemyId, mini = false, d = 0, dir: 1 | -1 = 1): Enemy {
    const def = ENEMIES[type];
    const hp = Math.round(def.hp * hpScale(this.wave) * endlessExtra(this.wave) * (mini ? 0.32 : 1));
    const p = this.at(d);
    const e: Enemy = {
      id: this.nextId++,
      type,
      mini,
      hp,
      maxHp: hp,
      d,
      dir,
      carry: 0,
      slow: 0,
      slowT: 0,
      burn: 0,
      burnT: 0,
      fadeT: Math.random() * 2,
      faded: false,
      hitT: 0,
      x: p.x,
      y: p.y,
      angle: p.angle,
      walk: Math.random() * 10,
      gaveUp: false,
    };
    this.enemies.push(e);
    return e;
  }

  speedOf(e: Enemy) {
    const def = ENEMIES[e.type];
    let s = def.speed * (e.mini ? 1.35 : 1);
    if (e.carry > 0) s *= 0.85; // orbs are heavy
    return s * (1 - e.slow) * Math.pow(0.92, perk('glue')) * (modOn('sleepy') ? 0.5 : 1);
  }

  /** Hurt an enemy. Returns true if it popped. */
  hurt(e: Enemy, dmg: number, pierce = false): boolean {
    if (e.hp <= 0) return false;
    dmg *= (1 + perk('dmg') * 0.25) * (modOn('mega') ? 4 : 1);
    if (perk('crit') && !pierce && Math.random() < perk('crit') * 0.1) {
      dmg *= 5;
      this.fx.push({ k: 'text', x: e.x, y: e.y - 26, text: 'BANG!', t: 0, max: 0.6, color: '#ff8a5a' });
    }
    const armor = pierce ? 0 : ENEMIES[e.type].armor;
    const real = Math.max(dmg * 0.25, dmg - armor);
    e.hp -= real;
    e.hitT = 0.12;
    if (e.hp <= 0) {
      this.kill(e);
      return true;
    }
    return false;
  }

  private kill(e: Enemy) {
    const def = ENEMIES[e.type];
    this.kills++;
    const reward = Math.round(((e.mini ? 1 : def.reward) + perk('gold') * 2) * (e.rank === 'king' ? 12 : e.rank ? 5 : 1) * (modOn('rich') ? 5 : 1));
    gameEvent('ko', 1);
    this.coins += reward;
    this.fx.push({ k: 'text', x: e.x, y: e.y - 14, text: `+${reward}`, t: 0, max: 0.9, color: '#ffe066' });
    this.puffs(e.x, e.y, e.type === 'troll' ? 14 : 8, def.color);
    this.onSfx('pop');
    if (e.carry > 0) {
      // Drop the orbs; they roll back home.
      this.loose.push({ id: this.nextId++, d: e.d, n: e.carry, bob: 0 });
      e.carry = 0;
    }
    if (e.type === 'slime' && !e.mini) {
      for (const off of [-10, 10]) {
        const m = this.spawn('slime', true, Math.max(0, e.d + off), e.dir);
        m.gaveUp = e.gaveUp;
      }
    }
  }

  puffs(x: number, y: number, n: number, color: string) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 70;
      this.fx.push({ k: 'puff', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 4 + Math.random() * 5, t: 0, max: 0.4 + Math.random() * 0.3, color });
    }
  }

  private targetable(e: Enemy, seesGhosts: boolean | undefined) {
    return e.hp > 0 && (!e.faded || seesGhosts);
  }

  /** The enemy in range that's most dangerous: carrying orbs and closest to escaping, else closest to the vault. */
  private pickTarget(t: Tower, range: number, seesGhosts?: boolean): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = -Infinity;
    const r2 = range * range;
    for (const e of this.enemies) {
      if (!this.targetable(e, seesGhosts)) continue;
      if (dist2(t.x, t.y, e.x, e.y) > r2) continue;
      const score = e.dir === -1 ? 100000 + (this.pathLen - e.d) + e.carry * 50 : e.d;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  update(dt: number) {
    if (this.phase === 'won' || this.phase === 'lost') {
      this.updateFx(dt);
      return;
    }
    this.time += dt;
    this.waveT += dt;

    // Spawning.
    while (this.pending.length && this.pending[0].at <= this.waveT) {
      const p = this.pending.shift()!;
      const e = this.spawn(p.type);
      if (p.king) {
        e.rank = 'king';
        e.maxHp = e.hp = Math.round(e.hp * 3);
        this.fx.push({ k: 'text', x: this.pts[1].x, y: this.pts[1].y - 40, text: '👑 The Thief King is coming!', t: 0, max: 2.6, color: '#ffd23f' });
      } else if (advanced() && this.wave > 2 && Math.random() < 0.1) {
        e.rank = 'gold';
        e.maxHp = e.hp = Math.round(e.hp * 1.8);
      }
    }
    const storms = perk('storm') + (modOn('storm') ? 4 : 0);
    if (storms && this.enemies.length) {
      this.stormT -= dt;
      if (this.stormT <= 0) {
        this.stormT = 3 / storms;
        const e = this.enemies[Math.floor(Math.random() * this.enemies.length)];
        this.fx.push({ k: 'bolt', pts: [{ x: e.x - 30, y: e.y - 260 }, { x: e.x + 16, y: e.y - 150 }, { x: e.x - 12, y: e.y - 70 }, { x: e.x, y: e.y }], t: 0, max: 0.3 });
        this.onSfx('zap');
        this.hurt(e, 25 + this.wave * 9, true);
      }
    }

    // Shamans heal friends nearby (being next to two shamans doesn't heal twice as fast).
    const shamans = this.enemies.filter((e) => e.type === 'shaman' && e.hp > 0);
    if (shamans.length) {
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.hp >= e.maxHp) continue;
        if (shamans.some((s) => s !== e && dist2(s.x, s.y, e.x, e.y) < 75 * 75)) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.05 * dt);
      }
    }

    // Enemies walk.
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      e.walk += dt * (this.speedOf(e) / 8);
      e.hitT = Math.max(0, e.hitT - dt);
      if (e.slowT > 0) {
        e.slowT -= dt;
        if (e.slowT <= 0) e.slow = 0;
      }
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.hp -= e.burn * dt;
        if (Math.random() < dt * 8) this.fx.push({ k: 'puff', x: e.x + (Math.random() - 0.5) * 10, y: e.y - 6, vx: 0, vy: -40, r: 3, t: 0, max: 0.4, color: '#ff9a2a' });
        if (e.hp <= 0) {
          this.kill(e);
          continue;
        }
      }
      if (e.type === 'ghost') {
        e.fadeT += dt;
        const cycle = e.faded ? 1.8 : 2.6;
        if (e.fadeT > cycle) {
          e.fadeT = 0;
          e.faded = !e.faded;
        }
      }
      e.d += this.speedOf(e) * dt * e.dir;
      if (e.dir === 1) {
        // Grab orbs rolling home on the way, if hands are empty.
        for (const l of this.loose) {
          if (l.n > 0 && Math.abs(l.d - e.d) < 12) {
            const take = Math.min(THEFT, l.n);
            l.n -= take;
            e.carry = take;
            e.dir = -1;
            this.onSfx('steal');
            break;
          }
        }
        if (e.dir === 1 && e.d >= this.pathLen) {
          e.d = this.pathLen;
          e.dir = -1;
          if (this.vaultOrbs > 0) {
            const take = Math.min(THEFT, this.vaultOrbs);
            this.vaultOrbs -= take;
            e.carry = take;
            this.onSfx('steal');
            this.fx.push({ k: 'text', x: e.x, y: e.y - 20, text: `-${take} orbs`, t: 0, max: 1.1, color: '#ff7a9a' });
          } else e.gaveUp = true;
        }
      } else if (e.d <= 0) {
        // Made it home.
        if (e.carry > 0) {
          if (modOn('god')) this.vaultOrbs += e.carry; // the magic vault calls them back
          else this.lostOrbs += e.carry;
          this.fx.push({ k: 'text', x: Math.max(80, this.cave.x + 40), y: this.cave.y - 30, text: modOn('god') ? 'The orbs flew home!' : `${e.carry} orbs stolen!`, t: 0, max: 1.4, color: '#ff5d7a' });
          this.onSfx('escape');
        }
        e.hp = 0;
        e.carry = 0;
      }
      const p = this.at(e.d);
      e.x = p.x;
      e.y = p.y;
      e.angle = e.dir === 1 ? p.angle : p.angle + Math.PI;
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);

    // Dropped orbs roll home.
    for (const l of this.loose) {
      l.bob += dt;
      l.d += 70 * dt;
      if (l.d >= this.pathLen) {
        this.vaultOrbs += l.n;
        if (l.n > 0) this.onSfx('orb');
        l.n = 0;
      }
    }
    this.loose = this.loose.filter((l) => l.n > 0);

    for (const t of this.towers) this.updateTower(t, dt);
    this.updateProjectiles(dt);
    this.updateFx(dt);

    // Lost every orb?
    if (this.lostOrbs >= ORBS && !this.rescued) this.rescue();
    if (this.lostOrbs >= ORBS) {
      this.phase = 'lost';
      this.onSfx('lose');
      this.onEvent('lost');
      return;
    }
    // Wave over?
    if (this.phase === 'wave' && !this.pending.length && !this.enemies.length) {
      this.coins += waveBonus(this.wave);
      this.fx.push({ k: 'text', x: this.vault.x - 30, y: this.vault.y - 50, text: `Wave bonus +${waveBonus(this.wave)}`, t: 0, max: 1.6, color: '#ffe066' });
      if (this.wave >= LAST_WAVE && !this.endless) {
        this.phase = 'won';
        this.onSfx('win');
        this.onEvent('won');
      } else {
        this.phase = 'build';
        this.onEvent('cleared');
        if (this.wave % 2 === 0) offerCards(`Wave ${this.wave} done!`, CARDS, (id) => {
          if (id !== 'home') return;
          const n = Math.min(10, this.lostOrbs);
          this.lostOrbs -= n;
          this.vaultOrbs += n;
        });
      }
    }
  }

  /** One bad wave shouldn't end a long game: some orbs come back, and every thief on the path loses half its health. */
  private rescue() {
    this.rescued = true;
    this.lostOrbs -= RESCUE_ORBS;
    this.vaultOrbs += RESCUE_ORBS;
    this.coins += RESCUE_COINS;
    for (const e of this.enemies) e.hp = Math.max(1, e.hp / 2);
    this.fx.push({ k: 'text', x: WORLD_W / 2, y: WORLD_H / 2, text: `🧚 The vault fairy saved ${RESCUE_ORBS} orbs! Just this once!`, t: 0, max: 4, color: '#ffe066' });
    this.onSfx('orb');
  }

  private updateTower(t: Tower, dt: number) {
    const def = TOWER[t.type];
    const L = towerStats(t.type, t.level);
    t.cool -= dt;
    t.flash = Math.max(0, t.flash - dt);

    switch (t.type) {
      case 'inferno': {
        const cur = this.enemies.find((e) => e.id === t.target);
        let tgt = cur && this.targetable(cur, false) && dist2(t.x, t.y, cur.x, cur.y) <= L.range * L.range ? cur : null;
        if (!tgt) {
          tgt = this.pickTarget(t, L.range);
          t.heat = 0;
        }
        if (!tgt) {
          t.target = -1;
          t.heat = Math.max(0, t.heat - dt);
          return;
        }
        t.target = tgt.id;
        t.heat = Math.min(1, t.heat + dt / 3);
        t.aim = Math.atan2(tgt.y - t.y, tgt.x - t.x);
        const dps = L.dmg + (L.extra - L.dmg) * t.heat * t.heat;
        this.hurt(tgt, dps * dt, true);
        if (Math.random() < dt * 4) this.onSfx('flame');
        return;
      }
      case 'frost': {
        if (t.cool > 0) return;
        let any = false;
        for (const e of this.enemies) {
          if (e.hp <= 0 || dist2(t.x, t.y, e.x, e.y) > L.range * L.range) continue;
          any = true;
          e.slow = Math.max(e.slow, L.extra * (e.type === 'troll' ? 0.7 : 1));
          e.slowT = 1.6;
          this.hurt(e, L.dmg);
        }
        if (any) {
          t.cool = L.rate;
          this.fx.push({ k: 'ring', x: t.x, y: t.y, r: L.range, t: 0, max: 0.5, color: '#bfefff' });
          this.onSfx('frost');
        }
        return;
      }
      case 'magnet': {
        if (t.cool > 0) return;
        let pulled = false;
        for (const e of this.enemies) {
          if (e.hp <= 0 || e.carry <= 0 || dist2(t.x, t.y, e.x, e.y) > L.range * L.range) continue;
          const n = Math.min(e.carry, L.extra);
          e.carry -= n;
          this.vaultOrbs += n;
          pulled = true;
          for (let i = 0; i < n; i++) this.fx.push({ k: 'orb', x: e.x, y: e.y - 16, tx: this.vault.x, ty: this.vault.y, t: -i * 0.1, max: 0.9 });
          this.fx.push({ k: 'beam', x: t.x, y: t.y - 10, tx: e.x, ty: e.y - 10, t: 0, max: 0.3, color: '#c77dff', w: 5 });
          // Empty-handed, it gets scared and runs home with nothing.
          if (e.carry <= 0) e.gaveUp = true;
        }
        if (pulled) {
          t.cool = L.rate;
          this.onSfx('orb');
        }
        return;
      }
      case 'meteor': {
        if (t.cool > 0) return;
        // Aim at the spot with the most enemies.
        let best: Enemy | null = null;
        let bestN = 0;
        for (const e of this.enemies) {
          if (e.hp <= 0 || dist2(t.x, t.y, e.x, e.y) > L.range * L.range) continue;
          let n = 0;
          for (const o of this.enemies) if (dist2(e.x, e.y, o.x, o.y) < L.extra * L.extra) n += o.carry > 0 ? 2 : 1;
          if (n > bestN) {
            bestN = n;
            best = e;
          }
        }
        if (!best) return;
        t.cool = L.rate;
        t.aim = Math.atan2(best.y - t.y, best.x - t.x);
        // Lead the target a little.
        const ahead = this.at(best.d + this.speedOf(best) * best.dir * 0.9);
        this.meteors.push({ x: ahead.x, y: ahead.y, t: 0, max: 0.9, dmg: L.dmg, r: L.extra });
        return;
      }
    }

    // Everything else: aim and shoot.
    const tgt = this.pickTarget(t, L.range, def.seesGhosts);
    if (!tgt) return;
    t.aim = Math.atan2(tgt.y - t.y, tgt.x - t.x);
    if (t.cool > 0) return;
    t.cool = L.rate;
    t.flash = 0.08;
    switch (t.type) {
      case 'turret': {
        const shots = t.level === 2 ? 2 : 1;
        for (let i = 0; i < shots; i++) {
          this.fx.push({ k: 'bullet', x: t.x, y: t.y, tx: tgt.x, ty: tgt.y, t: -i * 0.06, max: 0.08, color: '#ffe066' });
        }
        this.hurt(tgt, L.dmg * shots);
        this.onSfx('shoot');
        break;
      }
      case 'sniper': {
        this.fx.push({ k: 'beam', x: t.x, y: t.y, tx: tgt.x, ty: tgt.y, t: 0, max: 0.15, color: '#fffbe0', w: 2 });
        this.hurt(tgt, L.dmg, true);
        this.onSfx('shoot');
        break;
      }
      case 'laser': {
        const ex = t.x + Math.cos(t.aim) * L.range;
        const ey = t.y + Math.sin(t.aim) * L.range;
        this.fx.push({ k: 'beam', x: t.x, y: t.y, tx: ex, ty: ey, t: 0, max: 0.35, color: '#ff3a7a', w: 7 });
        // Hit everything near the line.
        const dx = ex - t.x;
        const dy = ey - t.y;
        const len2 = dx * dx + dy * dy;
        for (const e of this.enemies.slice()) {
          if (e.hp <= 0) continue;
          const f = Math.max(0, Math.min(1, ((e.x - t.x) * dx + (e.y - t.y) * dy) / len2));
          const px = t.x + dx * f;
          const py = t.y + dy * f;
          if (dist2(px, py, e.x, e.y) < (ENEMIES[e.type].size + 8) ** 2) this.hurt(e, L.dmg);
        }
        this.onSfx('laser');
        break;
      }
      case 'tesla': {
        const hit: Enemy[] = [tgt];
        let cur = tgt;
        while (hit.length < L.extra) {
          let next: Enemy | null = null;
          let nd = 95 * 95;
          for (const e of this.enemies) {
            if (e.hp <= 0 || hit.includes(e)) continue;
            const d = dist2(cur.x, cur.y, e.x, e.y);
            if (d < nd) {
              nd = d;
              next = e;
            }
          }
          if (!next) break;
          hit.push(next);
          cur = next;
        }
        const pts: Pt[] = [{ x: t.x, y: t.y - 22 }, ...hit.map((e) => ({ x: e.x, y: e.y }))];
        this.fx.push({ k: 'bolt', pts, t: 0, max: 0.25 });
        hit.forEach((e, i) => this.hurt(e, L.dmg * Math.pow(0.85, i)));
        this.onSfx('zap');
        break;
      }
      case 'comet': {
        const ahead = this.at(tgt.d + this.speedOf(tgt) * tgt.dir * 0.6);
        this.comets.push({ x: t.x, y: t.y, sx: t.x, sy: t.y, tx: ahead.x, ty: ahead.y, t: 0, max: 0.6, dmg: L.dmg, r: L.extra });
        this.onSfx('shoot');
        break;
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (const c of this.comets) {
      c.t += dt;
      const f = Math.min(1, c.t / c.max);
      c.x = c.sx + (c.tx - c.sx) * f;
      c.y = c.sy + (c.ty - c.sy) * f - Math.sin(f * Math.PI) * 60;
      if (Math.random() < 0.7) this.fx.push({ k: 'puff', x: c.x, y: c.y, vx: 0, vy: 0, r: 5, t: 0, max: 0.35, color: '#ffb02e' });
      if (f >= 1) {
        this.fx.push({ k: 'boom', x: c.tx, y: c.ty, r: c.r, t: 0, max: 0.35, color: '#ff8a2a' });
        for (const e of this.enemies.slice()) {
          if (e.hp > 0 && dist2(c.tx, c.ty, e.x, e.y) < c.r * c.r) {
            this.hurt(e, c.dmg);
            e.burn = c.dmg * 0.35;
            e.burnT = 2;
          }
        }
        this.onSfx('boom');
      }
    }
    this.comets = this.comets.filter((c) => c.t < c.max);

    for (const m of this.meteors) {
      m.t += dt;
      if (m.t >= m.max) {
        this.fx.push({ k: 'boom', x: m.x, y: m.y, r: m.r * 1.2, t: 0, max: 0.6, color: '#ff6a2a' });
        this.puffs(m.x, m.y, 16, '#7a5a40');
        for (const e of this.enemies.slice()) {
          if (e.hp > 0 && dist2(m.x, m.y, e.x, e.y) < m.r * m.r) this.hurt(e, m.dmg);
        }
        this.onSfx('bigboom');
      }
    }
    this.meteors = this.meteors.filter((m) => m.t < m.max);
  }

  private updateFx(dt: number) {
    for (const f of this.fx) {
      f.t += dt;
      if (f.k === 'puff') {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vx *= 0.9;
        f.vy *= 0.9;
      } else if (f.k === 'text') f.y -= 24 * dt;
    }
    this.fx = this.fx.filter((f) => f.t < f.max);
  }
}

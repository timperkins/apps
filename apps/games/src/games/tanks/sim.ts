// Tanks rules. The host's game runs these (bullets, blocks, XP, levels, upgrades, bots) and sends everyone the
// result. Each player drives their own tank and tells the host where it is and which way it aims; the host
// decides everything else.
import {
  BLOCKS, BOT_NAMES, FFA, LOBBY, MIN_FFA, MIN_PER_TEAM, SUPERS, SUPER_EVERY, SUPER_MAX_AGAIN, TANK_R, TEAMS, TS,
  needFor, statsFor, statsOf, totalXp,
  type Build, type PerkKey, type StatKey, type SuperKey, type TankStats, type Zone,
} from './data';
import {
  LOBBY_SPAWN, blocksNear, findSpawn, isArena, makeArena, makeLobby, move, solidAt, spawnArea, type GameMap,
} from './map';

export interface Tank {
  id: number; name: string; bot: boolean;
  zone: Zone; team: number;
  x: number; y: number; a: number; ta: number; tp: number;
  alive: boolean; diedAt: number; killer: string;
  hp: number; level: number; xp: number; points: number; picks: number;
  build: Build; st: TankStats; perks: PerkKey[];
  nextShot: number; firing: boolean;
  lastHurt: number; burnUntil: number; burnDps: number; burnBy: number; iceUntil: number; iceSlow: number;
  kills: number;
  ai: { think: number; target: number; block: number; wander: number; stuck: number; lx: number; ly: number; strafe: number; hunt: boolean; huntUntil: number };
}

export interface Bullet {
  id: number; zone: Zone; owner: number; team: number;
  x: number; y: number; vx: number; vy: number; r: number;
  dmg: number; dist: number; max: number; pierce: number; hit: number[];
  fire: boolean; burnDps: number; burnTime: number;
  ice: boolean; slow: number; slowTime: number;
  seek: boolean; turn: number; perTile: number; target: number; retarget: number;
  crush: boolean; blockMul: number; knock: number;
}

export interface Fx {
  k: 'boom' | 'hit' | 'blk' | 'lvl' | 'super' | 'dia' | 'kill' | 'toast' | 'push' | 'burnt';
  x?: number; y?: number; to?: number; z?: number; n?: number; text?: string; dx?: number; dy?: number;
}

export interface MeInfo {
  lv: number; xp: number; need: number; pts: number; pend: number;
  ups: Build['ups']; sup: Build['supers'];
  alive: boolean; killer: string; kills: number; team: number; tp: number; x: number; y: number;
  /** Speed multiplier right now (ice slows you). */
  sp: number; speed: number;
}

export type ToHost =
  | { t: 'hello'; name: string; perks: PerkKey[] }
  | { t: 'me'; x: number; y: number; a: number; ta: number; f: 0 | 1; tp: number }
  | { t: 'go'; z: Zone; team?: number }
  | { t: 'up'; k: StatKey }
  | { t: 'super'; k: SuperKey }
  | { t: 'respawn' }
  | { t: 'perks'; perks: PerkKey[] };

export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'roster'; list: [number, string, number][] }
  | { t: 's'; time: number; z: Zone; seed: number; T: number[][]; B: number[][]; me: MeInfo | null; cnt: number[] }
  | { t: 'blk'; z: Zone; seed: number; l: number[] }
  | { t: 'fx'; list: Fx[] };

// tank flags in snapshots
export const F_BURN = 1, F_ICE = 2, F_SHIELD = 4, F_GOLD = 8, F_DEAD = 16, F_SHOWER = 32, F_CRUSH = 64, F_FIRE = 128, F_ICEGUN = 256, F_SEEK = 512, F_BOT = 1024;
// bullet flags
export const B_FIRE = 1, B_ICE = 2, B_SEEK = 4, B_CRUSH = 8;

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const angTo = (a: number, b: number) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

const emptyAi = () => ({ think: 0, target: -1, block: -1, wander: Math.random() * Math.PI * 2, stuck: 0, lx: 0, ly: 0, strafe: Math.random() < 0.5 ? 1 : -1, hunt: false, huntUntil: 0 });

interface Arena { map: GameMap; changed: Set<number>; dirty: number[]; respawn: { i: number; at: number }[]; burning: { i: number; until: number; dps: number; by: number }[] }

export class Host {
  tanks = new Map<number, Tank>();
  bullets: Bullet[] = [];
  lobby = makeLobby();
  arenas = new Map<Zone, Arena>();
  seed = (Math.random() * 1e9) | 0;
  time = 0;
  rosterDirty = true;
  /** Players who just went into an arena and need its block list. */
  needBlocks = new Set<number>();
  private fx: Fx[] = [];
  private nextId = 1;
  private nextBullet = 1;
  private fillAt = 0;

  now() { return this.time; }

  map(z: Zone): GameMap { return z === LOBBY ? this.lobby : this.arena(z).map; }
  seedOf(z: Zone) { return z === LOBBY ? 1 : this.seed + z; }

  arena(z: Zone): Arena {
    let a = this.arenas.get(z);
    if (!a) { a = { map: makeArena(z, this.seedOf(z)), changed: new Set(), dirty: [], respawn: [], burning: [] }; this.arenas.set(z, a); }
    return a;
  }

  private newTank(name: string, bot: boolean): Tank {
    const build: Build = { ups: {}, supers: {}, perks: [] };
    const t: Tank = {
      id: this.nextId++, name, bot, zone: LOBBY, team: -1,
      x: LOBBY_SPAWN.x + (Math.random() - 0.5) * 120, y: LOBBY_SPAWN.y + (Math.random() - 0.5) * 120, a: 0, ta: 0, tp: 0,
      alive: true, diedAt: 0, killer: '',
      hp: 100, level: 1, xp: 0, points: 0, picks: 0, build, st: statsOf(build), perks: [],
      nextShot: 0, firing: false, lastHurt: -99, burnUntil: 0, burnDps: 0, burnBy: -1, iceUntil: 0, iceSlow: 0, kills: 0,
      ai: emptyAi(),
    };
    t.hp = t.st.maxHp;
    this.tanks.set(t.id, t);
    this.rosterDirty = true;
    return t;
  }

  add(name: string) { return this.newTank(name.slice(0, 14) || 'Player', false); }

  remove(id: number) {
    const t = this.tanks.get(id);
    if (!t) return;
    this.tanks.delete(id);
    this.rosterDirty = true;
    this.fillBots();
  }

  roster(): [number, string, number][] { return [...this.tanks.values()].map((t) => [t.id, t.name, t.bot ? 1 : 0]); }

  takeFx() { const f = this.fx; this.fx = []; return f; }
  private emit(f: Fx) { this.fx.push(f); }

  /** Block changes since last time, per zone, as flat [id, hp, …] lists. */
  takeBlocks(): { z: Zone; l: number[] }[] {
    const out: { z: Zone; l: number[] }[] = [];
    for (const [z, a] of this.arenas) if (a.dirty.length) { out.push({ z, l: a.dirty }); a.dirty = []; }
    return out;
  }

  /** Every block in this arena that isn't brand new. */
  blockState(z: Zone): number[] {
    const a = this.arena(z), l: number[] = [];
    for (const i of a.changed) l.push(i, r1(a.map.bhp[i]));
    return l;
  }

  // ---------- builds ----------
  private refresh(t: Tank) {
    const old = t.st.maxHp;
    t.build.perks = t.perks;
    t.st = statsOf(t.build);
    t.hp = Math.min(t.st.maxHp, t.hp * (t.st.maxHp / old));
  }

  private resetBuild(t: Tank, startLevel = 1) {
    t.build = { ups: {}, supers: {}, perks: t.perks };
    t.level = 1; t.xp = 0; t.points = 0; t.picks = 0;
    if (t.perks.includes('start')) startLevel = Math.max(startLevel, SUPER_EVERY);
    t.level = startLevel; t.points = startLevel - 1;
    t.st = statsOf(t.build);
    t.hp = t.st.maxHp;
    t.burnUntil = 0; t.iceUntil = 0; t.firing = false;
    if (t.bot) this.botSpend(t);
  }

  private gainXp(t: Tank, n: number) {
    if (t.perks.includes('magnet')) n *= 1.5;
    if (t.bot) n *= 0.6; // bots level up a bit slower than people
    t.xp += n;
    let up = false;
    while (t.xp >= needFor(t.level)) {
      t.xp -= needFor(t.level);
      t.level++; t.points++; up = true;
      if (t.level % SUPER_EVERY === 0) this.emit({ k: 'super', to: t.id, x: t.x, y: t.y });
    }
    if (up) {
      this.emit({ k: 'lvl', to: t.id, n: t.level, x: t.x, y: t.y });
      if (t.bot) this.botSpend(t);
    }
  }

  pending(t: Tank) { return Math.floor(t.level / SUPER_EVERY) - t.picks; }

  upgrade(t: Tank, k: StatKey) {
    const def = statsFor(t.build).find((s) => s.k === k);
    if (!def || t.points <= 0 || (t.build.ups[k] ?? 0) >= def.max) return;
    t.build.ups[k] = (t.build.ups[k] ?? 0) + 1;
    t.points--;
    this.refresh(t);
  }

  pickSuper(t: Tank, k: SuperKey) {
    if (this.pending(t) <= 0 || !SUPERS.some((s) => s.k === k)) return;
    const cur = t.build.supers[k] ?? 0;
    if (cur >= SUPER_MAX_AGAIN + 1) return;
    t.build.supers[k] = cur + 1;
    t.picks++;
    this.refresh(t);
  }

  private botSpend(t: Tank) {
    while (this.pending(t) > 0) {
      const owned = SUPERS.filter((s) => t.build.supers[s.k]);
      const pick = owned.length && Math.random() < 0.35 ? owned[Math.floor(Math.random() * owned.length)] : SUPERS[Math.floor(Math.random() * SUPERS.length)];
      this.pickSuper(t, pick.k);
      if (this.pending(t) > 0 && (t.build.supers[pick.k] ?? 0) > SUPER_MAX_AGAIN) break;
    }
    const like: StatKey[] = ['dmg', 'rate', 'hp', 'spd', 'regen', 'bspd', 'dmg', 'rate', 'size', 'range'];
    let guard = 50;
    while (t.points > 0 && guard-- > 0) {
      const open = statsFor(t.build).filter((s) => (t.build.ups[s.k] ?? 0) < s.max);
      if (!open.length) break;
      const fav = open.filter((s) => like.includes(s.k));
      const list = fav.length && Math.random() < 0.7 ? fav : open;
      this.upgrade(t, list[Math.floor(Math.random() * list.length)].k);
    }
  }

  // ---------- zones ----------
  go(t: Tank, z: Zone, team = -1, fill = true) {
    if (z === LOBBY) {
      t.zone = LOBBY; t.team = -1; t.alive = true;
      t.x = LOBBY_SPAWN.x + (Math.random() - 0.5) * 120; t.y = LOBBY_SPAWN.y + (Math.random() - 0.5) * 120;
      t.firing = false; t.tp++;
      this.resetBuild(t);
    } else {
      t.zone = z;
      t.team = z === TEAMS ? (team === 1 ? 1 : 0) : -1;
      this.arena(z);
      this.spawn(t);
      if (!t.bot) this.needBlocks.add(t.id);
    }
    this.rosterDirty = true;
    if (fill) this.fillBots();
  }

  private spawn(t: Tank) {
    const m = this.map(t.zone), s = spawnArea(t.zone, t.team);
    const p = findSpawn(m, s.x, s.y, s.spread);
    t.x = p.x; t.y = p.y; t.alive = true; t.killer = '';
    t.a = t.team === 1 ? Math.PI : 0; t.ta = t.a;
    t.tp++;
    this.resetBuild(t, t.bot ? 1 + Math.floor(Math.random() * 6) : 1);
    t.ai = emptyAi();
  }

  respawn(t: Tank) { if (!t.alive && isArena(t.zone)) this.spawn(t); }

  setPerks(t: Tank, perks: PerkKey[]) { t.perks = perks.slice(0, 10); this.refresh(t); }

  /** Tim's page: at least 4 tanks in 1 Player and 3 per team, so bots fill the gaps. */
  fillBots() {
    const all = [...this.tanks.values()];
    const need = (z: Zone, team: number, want: number) => {
      const here = all.filter((t) => t.zone === z && (team < 0 || t.team === team));
      const humans = all.filter((t) => t.zone === z && !t.bot).length;
      const bots = here.filter((t) => t.bot);
      const target = humans === 0 ? 0 : Math.max(0, want - here.filter((t) => !t.bot).length);
      for (let i = bots.length; i < target; i++) {
        const used = new Set(all.map((t) => t.name));
        const name = BOT_NAMES.find((n) => !used.has(n + ' 🤖')) ?? 'Bot';
        const b = this.newTank(name + ' 🤖', true);
        all.push(b);
        this.go(b, z, team, false);
      }
      for (let i = target; i < bots.length; i++) { this.tanks.delete(bots[i].id); this.rosterDirty = true; }
    };
    need(FFA, -1, MIN_FFA);
    need(TEAMS, 0, MIN_PER_TEAM);
    need(TEAMS, 1, MIN_PER_TEAM);
  }

  // ---------- messages ----------
  handle(id: number, m: ToHost) {
    const t = this.tanks.get(id);
    if (!t) return;
    switch (m.t) {
      case 'hello':
        t.name = String(m.name || 'Player').slice(0, 14);
        this.setPerks(t, Array.isArray(m.perks) ? m.perks : []);
        this.rosterDirty = true;
        break;
      case 'perks': this.setPerks(t, Array.isArray(m.perks) ? m.perks : []); break;
      case 'me':
        if (m.tp !== t.tp) break;
        if (Number.isFinite(m.x) && Number.isFinite(m.y)) { t.x = m.x; t.y = m.y; }
        if (Number.isFinite(m.a)) t.a = m.a;
        if (Number.isFinite(m.ta)) t.ta = m.ta;
        t.firing = m.f === 1 && t.alive && isArena(t.zone);
        break;
      case 'go': this.go(t, m.z === FFA || m.z === TEAMS ? m.z : LOBBY, m.team); break;
      case 'up': if (t.alive) this.upgrade(t, m.k); break;
      case 'super': if (t.alive) this.pickSuper(t, m.k); break;
      case 'respawn': this.respawn(t); break;
    }
  }

  // ---------- the game ----------
  tick(dt: number) {
    this.time += dt;
    const now = this.time;
    if (now > this.fillAt) { this.fillAt = now + 2; this.fillBots(); }
    const byZone = new Map<Zone, Tank[]>();
    for (const t of this.tanks.values()) {
      let l = byZone.get(t.zone);
      if (!l) byZone.set(t.zone, (l = []));
      l.push(t);
    }
    for (const t of this.tanks.values()) {
      if (!isArena(t.zone)) continue;
      if (!t.alive) {
        if (t.bot && now - t.diedAt > 3) this.spawn(t);
        continue;
      }
      // healing: Regeneration always, and faster after 4 seconds without getting hit
      const heal = t.st.regen * (now - t.lastHurt > 4 ? 2 : 0.5);
      t.hp = Math.min(t.st.maxHp, t.hp + heal * dt);
      if (now < t.burnUntil) this.hurt(t, t.burnDps * dt, this.tanks.get(t.burnBy) ?? null, false);
      if (!t.alive) continue;
      if (t.bot) this.botThink(t, byZone.get(t.zone) ?? [], dt);
      if (t.firing && now >= t.nextShot) { t.nextShot = now + t.st.reload; this.shoot(t); }
    }
    this.moveBullets(dt, byZone);
    for (const [, a] of this.arenas) {
      for (let k = a.burning.length - 1; k >= 0; k--) {
        const b = a.burning[k];
        if (now > b.until || a.map.bhp[b.i] <= 0) { a.burning.splice(k, 1); continue; }
        this.hurtBlock(a, b.i, b.dps * dt, this.tanks.get(b.by) ?? null);
      }
      for (let k = a.respawn.length - 1; k >= 0; k--) {
        const r = a.respawn[k];
        if (now < r.at) continue;
        a.respawn.splice(k, 1);
        a.map.bhp[r.i] = BLOCKS[a.map.bk[r.i]].hp;
        a.changed.delete(r.i);
        a.dirty.push(r.i, a.map.bhp[r.i]);
      }
    }
  }

  private shoot(t: Tank) {
    const st = t.st, n = st.count;
    const step = Math.min(st.spreadStep, (Math.PI * 2) / n);
    for (let i = 0; i < n; i++) {
      const ang = t.ta + (i - (n - 1) / 2) * step;
      const c = Math.cos(ang), s = Math.sin(ang), off = TANK_R + st.bsize + 2;
      this.bullets.push({
        id: this.nextBullet++, zone: t.zone, owner: t.id, team: t.team,
        x: t.x + c * off, y: t.y + s * off, vx: c * st.bspeed, vy: s * st.bspeed, r: st.bsize,
        dmg: st.dmg, dist: 0, max: st.range, pierce: st.pierce, hit: [],
        fire: st.fire, burnDps: st.burnDps, burnTime: st.burnTime,
        ice: st.ice, slow: st.slow, slowTime: st.slowTime,
        seek: st.seeker, turn: st.turn, perTile: st.perTile, target: -1, retarget: 0,
        crush: st.crusher, blockMul: st.blockMul, knock: st.knock,
      });
    }
    // a little kick back for bots (players get theirs on their own screen)
    if (t.bot) { const m = this.map(t.zone); const p = move(m, t.x, t.y, -Math.cos(t.ta) * 1.5, -Math.sin(t.ta) * 1.5, TANK_R); t.x = p.x; t.y = p.y; }
  }

  private foes(a: Tank, b: { team: number; owner: number }) {
    if (a.id === b.owner) return false;
    return b.team < 0 || a.team !== b.team;
  }

  private moveBullets(dt: number, byZone: Map<Zone, Tank[]>) {
    const now = this.time;
    const keep: Bullet[] = [];
    for (const b of this.bullets) {
      if (!isArena(b.zone)) continue;
      const a = this.arena(b.zone), m = a.map;
      const tanks = byZone.get(b.zone) ?? [];
      const sp = Math.hypot(b.vx, b.vy);
      if (b.seek) {
        if (now > b.retarget) {
          b.retarget = now + 0.25;
          let best = 450, bt = -1;
          for (const t of tanks) if (t.alive && this.foes(t, b)) { const d = Math.hypot(t.x - b.x, t.y - b.y); if (d < best) { best = d; bt = t.id; } }
          b.target = bt;
        }
        const tg = this.tanks.get(b.target);
        if (tg && tg.alive) {
          const cur = Math.atan2(b.vy, b.vx), want = Math.atan2(tg.y - b.y, tg.x - b.x);
          const d = angTo(cur, want), turn = Math.max(-b.turn * dt, Math.min(b.turn * dt, d));
          b.vx = Math.cos(cur + turn) * sp; b.vy = Math.sin(cur + turn) * sp;
        }
      }
      const steps = Math.max(1, Math.ceil((sp * dt) / Math.max(6, b.r)));
      let dead = false;
      for (let s = 0; s < steps && !dead; s++) {
        b.x += (b.vx * dt) / steps; b.y += (b.vy * dt) / steps;
        b.dist += (sp * dt) / steps;
        if (b.dist > b.max || solidAt(m, Math.floor(b.x / TS), Math.floor(b.y / TS))) { dead = true; break; }
        const dmg = b.dmg * (b.seek ? 1 + b.perTile * (b.dist / TS) : 1);
        for (const t of tanks) {
          if (!t.alive || !this.foes(t, b) || b.hit.includes(t.id)) continue;
          if ((t.x - b.x) ** 2 + (t.y - b.y) ** 2 > (TANK_R + b.r) ** 2) continue;
          const owner = this.tanks.get(b.owner) ?? null;
          this.hurt(t, dmg, owner, true);
          if (b.fire) { t.burnUntil = now + b.burnTime; t.burnDps = b.burnDps; t.burnBy = b.owner; }
          if (b.ice) { t.iceUntil = now + b.slowTime; t.iceSlow = b.slow; }
          if (b.knock) {
            const dx = (b.vx / sp) * b.knock * 0.3, dy = (b.vy / sp) * b.knock * 0.3;
            if (t.bot) { const p = move(m, t.x, t.y, dx, dy, TANK_R); t.x = p.x; t.y = p.y; }
            else this.emit({ k: 'push', to: t.id, dx, dy });
          }
          b.hit.push(t.id);
          if (b.pierce > 0) b.pierce--; else { dead = true; break; }
        }
        if (dead) break;
        blocksNear(m, b.x, b.y, b.r + 30, (i) => {
          if (dead || b.hit.includes(-1 - i)) return;
          const half = BLOCKS[m.bk[i]].size / 2;
          if (Math.abs(m.bx[i] - b.x) > half + b.r || Math.abs(m.by[i] - b.y) > half + b.r) return;
          const owner = this.tanks.get(b.owner) ?? null;
          this.hurtBlock(a, i, dmg * b.blockMul, owner);
          if (b.fire && m.bhp[i] > 0) a.burning.push({ i, until: now + b.burnTime, dps: b.burnDps, by: b.owner });
          b.hit.push(-1 - i);
          if (b.pierce > 0) b.pierce--; else dead = true;
        });
      }
      if (!dead) keep.push(b);
    }
    this.bullets = keep;
  }

  private hurtBlock(a: Arena, i: number, dmg: number, by: Tank | null) {
    const m = a.map;
    if (m.bhp[i] <= 0) return;
    m.bhp[i] -= dmg;
    a.changed.add(i);
    if (m.bhp[i] <= 0) {
      m.bhp[i] = 0;
      a.dirty.push(i, 0);
      a.respawn.push({ i, at: this.time + 40 + Math.random() * 40 });
      this.emit({ k: 'blk', z: m.zone, x: m.bx[i], y: m.by[i], n: m.bk[i] });
      if (by && by.alive && by.zone === m.zone) this.gainXp(by, BLOCKS[m.bk[i]].xp);
    } else a.dirty.push(i, r1(m.bhp[i]));
  }

  private hurt(v: Tank, dmg: number, by: Tank | null, show: boolean) {
    if (!v.alive) return;
    if (v.st.shield) dmg *= 0.5; // the Shield from the shop blocks 50% of damage
    v.hp -= dmg;
    if (show) { v.lastHurt = this.time; this.emit({ k: 'hit', z: v.zone, x: v.x, y: v.y, n: Math.round(dmg), to: undefined }); }
    if (v.hp > 0) return;
    v.hp = 0; v.alive = false; v.diedAt = this.time; v.firing = false;
    v.killer = by && by !== v ? by.name : 'fire';
    this.emit({ k: 'boom', z: v.zone, x: v.x, y: v.y });
    if (by && by !== v && by.zone === v.zone) {
      by.kills++;
      this.gainXp(by, Math.max(25, totalXp(v.level, v.xp) * 0.5));
      // Tim's page: "when you destroy a tank you get (levels) x 10 diamonds"
      this.emit({ k: 'dia', to: by.id, n: v.level * 10, text: v.name });
      this.emit({ k: 'kill', z: v.zone, text: `${by.name} destroyed ${v.name} (Lv ${v.level})` });
    }
  }

  // ---------- bots ----------
  private botThink(t: Tank, near: Tank[], dt: number) {
    const ai = t.ai, now = this.time, m = this.map(t.zone);
    if (now > ai.think) {
      ai.think = now + 0.25 + Math.random() * 0.15;
      // an enemy close by?
      let best = 750, target = -1;
      for (const o of near) if (o.alive && o !== t && (o.team < 0 || o.team !== t.team)) {
        const d = Math.hypot(o.x - t.x, o.y - t.y);
        if (d < best) { best = d; target = o.id; }
      }
      ai.target = target;
      ai.block = -1;
      // bots take turns farming blocks and going hunting for tanks
      if (now > ai.huntUntil) { ai.hunt = Math.random() < 0.5; ai.huntUntil = now + 12 + Math.random() * 18; }
      if (target < 0 && !ai.hunt) {
        let bb = 520;
        blocksNear(m, t.x, t.y, 520, (i) => { const d = Math.hypot(m.bx[i] - t.x, m.by[i] - t.y); if (d < bb) { bb = d; ai.block = i; } });
      }
      // stuck on a wall? try another way for a bit
      const moved = Math.hypot(t.x - ai.lx, t.y - ai.ly);
      ai.lx = t.x; ai.ly = t.y;
      if (moved < t.st.speed * 0.08) { ai.stuck = now + 0.8 + Math.random(); ai.wander = Math.random() * Math.PI * 2; }
      if (Math.random() < 0.05) ai.strafe *= -1;
      if (target < 0 && ai.block < 0 && now > ai.stuck && (ai.hunt || Math.random() < 0.15)) {
        // nothing nearby: hunters head for the nearest enemy (people first), others wander
        let hb = 9000, hx = 0, hy = 0;
        for (const o of near) if (o.alive && o !== t && (o.team < 0 || o.team !== t.team)) {
          const d = Math.hypot(o.x - t.x, o.y - t.y) * (o.bot ? 1.5 : 1);
          if (d < hb) { hb = d; hx = o.x; hy = o.y; }
        }
        ai.wander = hb < 9000 && (ai.hunt || Math.random() < 0.6) ? Math.atan2(hy - t.y, hx - t.x) : ai.wander + (Math.random() - 0.5) * 1.5;
      }
    }
    let goal = ai.wander, aimX = NaN, aimY = NaN, want = 0;
    const tg = this.tanks.get(ai.target);
    if (tg && tg.alive) {
      const d = Math.hypot(tg.x - t.x, tg.y - t.y);
      // lead the shot a little
      const lead = d / t.st.bspeed;
      aimX = tg.x + Math.cos(tg.a) * tg.st.speed * lead * 0.5; aimY = tg.y + Math.sin(tg.a) * tg.st.speed * lead * 0.5;
      const to = Math.atan2(tg.y - t.y, tg.x - t.x);
      goal = d > 360 ? to : d < 200 ? to + Math.PI : to + (Math.PI / 2) * ai.strafe;
      want = Math.min(t.st.range, 650);
      t.firing = d < want;
    } else if (ai.block >= 0 && m.bhp[ai.block] > 0) {
      aimX = m.bx[ai.block]; aimY = m.by[ai.block];
      const d = Math.hypot(aimX - t.x, aimY - t.y);
      goal = d > 220 ? Math.atan2(aimY - t.y, aimX - t.x) : ai.wander;
      t.firing = d < t.st.range * 0.9;
    } else t.firing = false;
    if (now < ai.stuck) goal = ai.wander;
    if (!Number.isNaN(aimX)) {
      const wantA = Math.atan2(aimY - t.y, aimX - t.x);
      t.ta += Math.max(-6 * dt, Math.min(6 * dt, angTo(t.ta, wantA)));
      if (Math.abs(angTo(t.ta, wantA)) > 0.35) t.firing = false;
    } else t.ta += angTo(t.ta, t.a) * Math.min(1, dt * 4);
    const sp = t.st.speed * (now < t.iceUntil ? 1 - t.iceSlow : 1) * 0.85;
    t.a += angTo(t.a, goal) * Math.min(1, dt * 6);
    const p = move(m, t.x, t.y, Math.cos(t.a) * sp * dt, Math.sin(t.a) * sp * dt, TANK_R);
    t.x = p.x; t.y = p.y;
  }

  // ---------- snapshots ----------
  private packTank(t: Tank) {
    const now = this.time, s = t.build.supers;
    const bits = (now < t.burnUntil ? F_BURN : 0) | (now < t.iceUntil ? F_ICE : 0) | (t.st.shield ? F_SHIELD : 0) | (t.perks.includes('gold') ? F_GOLD : 0)
      | (t.alive ? 0 : F_DEAD) | (s.shower ? F_SHOWER : 0) | (s.crusher ? F_CRUSH : 0) | (s.fire ? F_FIRE : 0) | (s.ice ? F_ICEGUN : 0) | (s.seeker ? F_SEEK : 0) | (t.bot ? F_BOT : 0);
    return [t.id, Math.round(t.x), Math.round(t.y), r2(t.a), r2(t.ta), Math.ceil(t.hp), Math.round(t.st.maxHp), t.level, t.team, bits, t.tp, t.st.count];
  }

  counts() {
    let ffa = 0, ffaH = 0, blue = 0, red = 0, teamH = 0, lobby = 0;
    for (const t of this.tanks.values()) {
      if (t.zone === LOBBY) lobby++;
      else if (t.zone === FFA) { ffa++; if (!t.bot) ffaH++; }
      else { if (t.team === 0) blue++; else red++; if (!t.bot) teamH++; }
    }
    return [lobby, ffa, ffaH, blue, red, teamH];
  }

  snapFor(id: number, cnt = this.counts()): Extract<ToFriend, { t: 's' }> {
    const me = this.tanks.get(id);
    const z = me?.zone ?? LOBBY;
    const T: number[][] = [];
    for (const t of this.tanks.values()) if (t.zone === z) T.push(this.packTank(t));
    const B: number[][] = [];
    if (me) {
      for (const b of this.bullets) {
        if (b.zone !== z || Math.abs(b.x - me.x) > 1100 || Math.abs(b.y - me.y) > 1100) continue;
        B.push([Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), r1(b.r), b.team, b.owner, (b.fire ? B_FIRE : 0) | (b.ice ? B_ICE : 0) | (b.seek ? B_SEEK : 0) | (b.crush ? B_CRUSH : 0)]);
        if (B.length >= 160) break;
      }
    }
    const info: MeInfo | null = me ? {
      lv: me.level, xp: Math.floor(me.xp), need: needFor(me.level), pts: me.points, pend: this.pending(me),
      ups: me.build.ups, sup: me.build.supers, alive: me.alive, killer: me.killer, kills: me.kills, team: me.team, tp: me.tp,
      x: Math.round(me.x), y: Math.round(me.y), sp: this.time < me.iceUntil ? 1 - me.iceSlow : 1, speed: me.st.speed,
    } : null;
    return { t: 's', time: r2(this.time), z, seed: this.seedOf(z), T, B, me: info, cnt };
  }
}

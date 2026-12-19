// Emberwake's host: the real game runs here (on the host's device, or headless in the check script). Friends send
// where they are and what they do; the host runs the Umbral Legion, the day and night, the quests, the farm, the
// Wall's defenses, the shrines, the Umbral King and the Lantern Relay, and sends everyone snapshots.
import {
  BALLISTA, DAWN_SECS, EK, ENEMIES, GROW_SECS, HEARTH_HP, MAX_PLAYERS, NIGHT_SECS, PUMPKIN_LAMP, RACE_SECS, RECIPES, ROLES,
  WARM_SECS, dayLength, enemyHpScale, levelDmg, levelHp, nightCount, xpFor,
} from './data';
import {
  BOARD, BUILD_SPOTS, CHAIN_SPOTS, CRATER, HEARTH, LAMP_SPOTS, NPCS, PLOTS, POT, RINGS, SHRINES, SIZE, VILLAGE, WALL,
  groundAt, siegeTarget, walkToward, wanderSpot,
} from './world';

export { MAX_PLAYERS };

export interface Save { role: number; lv: number; xp: number }
export interface WorldSave { night: number; shrines: number; quest: number; pantry: number; embers: number; harvested: number; ballistas: number[]; cooked: number }

export type Phase = 'day' | 'night' | 'dawn';

export type ToHost =
  | { t: 'hi'; name: string; look: unknown; save: Save }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; mode: number }
  | { t: 'atk'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'sp'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'use'; what: 'plot' | 'cook' | 'talk' | 'shrine' | 'build' | 'lamp' | 'lantern' | 'pass' | 'revive' | 'race' | 'ring' | 'role' | 'night'; i: number };

export interface RaceState { on: boolean; startAt: number; endAt: number; next: Record<number, number>; done: [number, number][] }
export interface BossState { on: boolean; chains: number[]; max: number }
export interface WorldState {
  phase: Phase; endAt: number; night: number; shrines: number; quest: number; pantry: number; embers: number; harvested: number; cooked: number;
  hearth: number; hearthMax: number; carrier: number; lantern: [number, number, number]; plots: number[]; ballistas: number[]; lamps: number[];
  boss: BossState; race: RaceState; time: number;
}

export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'roster'; ps: [number, string, unknown, number, number][] }
  | ({ t: 'state' } & WorldState)
  | { t: 's'; time: number; ps: number[]; es: number[]; pr: number[]; ts: number[] }
  | { t: 'fx'; k: string; x: number; y: number; z: number; r?: number; c?: number; a?: number[] }
  | { t: 'msg'; text: string; big?: string }
  | { t: 'me'; lv: number; xp: number; role: number; hp: number; max: number }
  | { t: 'tp'; x: number; y: number; z: number }
  | { t: 'story'; which: 'end' };

export const PS = 12, ES = 10, PRS = 6, TS = 3;

interface P {
  id: number; name: string; look: unknown; role: number; lv: number; xp: number;
  x: number; y: number; z: number; yaw: number; mode: number;
  hp: number; max: number; down: boolean; downAt: number; swing: number; cdAtk: number; cdSp: number;
  warmUntil: number; wallUntil: number; howlUntil: number; revive: number; reviveAt: number; regenAt: number;
}
interface E {
  id: number; k: number; x: number; y: number; z: number; yaw: number; hp: number; max: number; cd: number; atk: number;
  slowUntil: number; rootUntil: number; camp: number; hx: number; hz: number; night: boolean; tauntBy: number; tauntUntil: number; burn: number;
}
interface Pr { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: number; dmg: number; splash: number; slow: number; life: number; grav: number }
interface Turret { owner: number; x: number; y: number; z: number; until: number; cd: number }
interface Mark { x: number; z: number; at: number; r: number; dmg: number; kind: 'shard' | 'wave' }

// projectile kinds (also what the picture draws)
export const PK = { arrow: 0, orb: 1, note: 2, bolt: 3, thorn: 4, dark: 5, ballista: 6, shard: 7, spark: 8 } as const;
const ROLE_PK = [PK.arrow, PK.arrow, PK.orb, PK.note, PK.bolt, PK.arrow, PK.thorn, PK.arrow];

export class Host {
  out: { to: number; m: ToFriend }[] = [];
  private ps = new Map<number, P>();
  private es: E[] = [];
  private pr: Pr[] = [];
  private turrets: Turret[] = [];
  private marks: Mark[] = [];
  private nextId = 0;
  private nextE = 1;
  private t = 0;
  w: WorldState;
  private campAt = [0, 0, 0];
  private campAlive = [0, 0, 0];
  private nightLeft = 0;
  private spawnT = 0;
  private wanderT = 0;
  private stateT = 0;
  private dirty = true;
  private bossT = 0;
  private bossStep = 0;
  private kingId = 0;
  private toldKing = 0;

  constructor(save?: Partial<WorldSave>) {
    const s = save ?? {};
    const night = s.night ?? 0;
    const shrines = s.shrines ?? 0, quest = Math.min(s.quest ?? 0, 7);
    this.w = {
      phase: 'day', endAt: 0, night, shrines, quest: quest === 6 ? 5 : quest, pantry: s.pantry ?? 0, embers: s.embers ?? 0, harvested: s.harvested ?? 0, cooked: s.cooked ?? 0,
      hearth: HEARTH_HP, hearthMax: HEARTH_HP, carrier: -1, lantern: [HEARTH.x + 1.5, VILLAGE.y + 1.2, HEARTH.z - 2.5],
      plots: PLOTS.map(() => 0), ballistas: BUILD_SPOTS.map((_, i) => s.ballistas?.[i] ?? 0), lamps: LAMP_SPOTS.map(() => 0),
      boss: { on: false, chains: [], max: 0 }, race: { on: false, startAt: 0, endAt: 0, next: {}, done: [] }, time: 0,
    };
    this.w.endAt = dayLength(night, this.countShrines(), quest >= 7);
  }

  now() { return this.t; }
  humans() { return this.ps.size; }
  private countShrines() { let n = 0; for (let i = 0; i < 3; i++) if (this.w.shrines & (1 << i)) n++; return n; }
  private scale() { return Math.max(1, this.ps.size); }

  worldSave(): WorldSave {
    const w = this.w;
    return { night: w.night, shrines: w.shrines, quest: w.quest, pantry: w.pantry, embers: w.embers, harvested: w.harvested, ballistas: [...w.ballistas], cooked: w.cooked };
  }

  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  private all(m: ToFriend) { this.out.push({ to: -1, m }); }
  private fx(k: string, x: number, y: number, z: number, r?: number, c?: number, a?: number[]) { this.all({ t: 'fx', k, x, y, z, r, c, a }); }
  private msg(text: string, big?: string, to = -1) { this.send(to, { t: 'msg', text, big }); }

  // ---------- people ----------
  join(name: string, look: unknown, save: Save): number {
    const id = this.nextId++;
    const role = ROLES[save.role] ? save.role : 0;
    const lv = Math.max(1, Math.min(50, Math.floor(save.lv) || 1));
    const max = levelHp(ROLES[role], lv);
    const spot = this.spawnSpot();
    const p: P = {
      id, name: String(name).slice(0, 16) || 'Lightbearer', look, role, lv, xp: Math.max(0, Math.floor(save.xp) || 0),
      x: spot.x, y: spot.y, z: spot.z, yaw: Math.PI, mode: 0, hp: max, max, down: false, downAt: 0, swing: 0, cdAtk: 0, cdSp: 0,
      warmUntil: 0, wallUntil: 0, howlUntil: 0, revive: 0, reviveAt: 0, regenAt: 0,
    };
    this.ps.set(id, p);
    this.send(id, { t: 'welcome', id });
    this.send(id, { t: 'tp', x: p.x, y: p.y, z: p.z });
    this.sendMe(p);
    this.roster();
    this.dirty = true;
    if (this.ps.size > 1) this.msg(`✨ ${p.name} the ${ROLES[role].name} joined the Lightbearers`);
    return id;
  }

  leave(id: number) {
    const p = this.ps.get(id);
    if (!p) return;
    this.ps.delete(id);
    if (this.w.carrier === id) this.dropLantern(p);
    delete this.w.race.next[id];
    this.roster();
    this.msg(`${p.name} left`);
  }

  private roster() { this.all({ t: 'roster', ps: [...this.ps.values()].map((p) => [p.id, p.name, p.look, p.role, p.lv] as [number, string, unknown, number, number]) }); }
  private sendMe(p: P) { this.send(p.id, { t: 'me', lv: p.lv, xp: p.xp, role: p.role, hp: p.hp, max: p.max }); }

  private spawnSpot() {
    const n = this.ps.size;
    const x = HEARTH.x - 4.5 + (n % 4) * 3, z = HEARTH.z + 7 + Math.floor(n / 4) * 2.5;
    return { x, y: groundAt(x, z), z };
  }

  /** Respawn at the closest lit shrine or the Hearth. */
  private respawnSpot(p: P) {
    let best = { x: HEARTH.x + 3, z: HEARTH.z - 4 }, bd = Math.hypot(p.x - best.x, p.z - best.z);
    SHRINES.forEach((s, i) => {
      if (!(this.w.shrines & (1 << i))) return;
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < bd) { bd = d; best = { x: s.x + 2.5, z: s.z + 2.5 }; }
    });
    return { x: best.x, y: groundAt(best.x, best.z), z: best.z };
  }

  handle(id: number, m: ToHost) {
    const p = this.ps.get(id);
    if (!p) return;
    switch (m.t) {
      case 'p':
        if (![m.x, m.y, m.z, m.yaw].every(Number.isFinite)) return;
        p.x = Math.max(-SIZE, Math.min(SIZE, m.x)); p.y = m.y; p.z = Math.max(-SIZE, Math.min(SIZE, m.z)); p.yaw = m.yaw; p.mode = m.mode | 0;
        break;
      case 'atk': this.attack(p, m); break;
      case 'sp': this.special(p, m); break;
      case 'use': this.use(p, m.what, m.i | 0); break;
    }
  }

  // ---------- fighting ----------
  private power(p: P) {
    return levelDmg(p.lv) * (p.warmUntil > this.t ? 1.25 : 1) * (p.howlUntil > this.t ? 1.5 : 1);
  }

  private attack(p: P, m: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }) {
    const role = ROLES[p.role];
    if (p.down || this.t < p.cdAtk - 0.05 || this.w.race.on) return;
    p.cdAtk = this.t + role.cd;
    p.swing++;
    const dmg = role.dmg * this.power(p);
    if (role.melee) {
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      let hit = 0;
      for (const e of this.es) {
        const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
        const size = ENEMIES[e.k].size;
        if (d > role.reach + size * 0.6 || Math.abs(e.y + size * 0.8 - p.y) > 2.5 + size) continue;
        if (d > 0.8 && (dx * fx + dz * fz) / d < (role.weapon === 'claws' ? 0.1 : 0.35)) continue;
        this.hurt(e, dmg, p);
        hit++;
        if (role.weapon === 'sword' && hit >= 3) break;
      }
      this.fx('swing', p.x + fx * 1.2, p.y + 1.1, p.z + fz * 1.2, 0, p.role);
    } else {
      this.shoot(p, m, dmg, ROLE_PK[p.role]);
    }
  }

  private shoot(p: P, m: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }, dmg: number, kind: number, spread = 0) {
    const role = ROLES[p.role];
    let { dx, dy, dz } = m;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    if (spread) {
      const c = Math.cos(spread), s = Math.sin(spread);
      [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    }
    const ox = Number.isFinite(m.ox) && Math.hypot(m.ox - p.x, m.oz - p.z) < 3 ? m.ox : p.x;
    const oy = Number.isFinite(m.oy) && Math.abs(m.oy - p.y) < 3 ? m.oy : p.y + 1.4;
    const oz = Number.isFinite(m.oz) && Math.hypot(m.ox - p.x, m.oz - p.z) < 3 ? m.oz : p.z;
    this.pr.push({ kind, x: ox, y: oy, z: oz, vx: dx * role.speed, vy: dy * role.speed, vz: dz * role.speed, owner: p.id, dmg, splash: role.splash, slow: role.slow, life: 2.2, grav: kind === PK.arrow ? 3 : 0 });
  }

  private special(p: P, m: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }) {
    const role = ROLES[p.role];
    if (p.down || this.t < p.cdSp - 0.05 || this.w.race.on) return;
    p.cdSp = this.t + role.specialCd;
    const pow = this.power(p);
    switch (role.special) {
      case 'wall':
        p.wallUntil = this.t + 5;
        for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < 14 && e.k !== EK.chain && e.k !== EK.king) { e.tauntBy = p.id; e.tauntUntil = this.t + 5; }
        this.fx('wall', p.x, p.y, p.z, 14, p.id);
        break;
      case 'volley':
        for (let i = -3; i <= 3; i++) this.shoot(p, m, role.dmg * pow, PK.arrow, i * 0.11);
        break;
      case 'nova':
        for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < 7.5) this.hurt(e, role.dmg * 3.2 * pow, p);
        this.fx('nova', p.x, p.y + 1, p.z, 7.5);
        break;
      case 'song':
        for (const q of this.ps.values()) {
          if (Math.hypot(q.x - p.x, q.z - p.z) > 11) continue;
          if (q.down) this.reviveNow(q);
          else q.hp = Math.min(q.max, q.hp + Math.round(q.max * 0.4));
          this.sendMe(q);
        }
        this.fx('song', p.x, p.y + 1, p.z, 11);
        break;
      case 'turret': {
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), x = p.x + fx * 1.6, z = p.z + fz * 1.6;
        this.turrets.push({ owner: p.id, x, y: groundAt(x, z), z, until: this.t + 18, cd: 0 });
        if (this.turrets.filter((t) => t.owner === p.id).length > 2) this.turrets.splice(this.turrets.findIndex((t) => t.owner === p.id), 1);
        break;
      }
      case 'dash': {
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
        for (const e of this.es) {
          const rx = e.x - p.x, rz = e.z - p.z, along = rx * fx + rz * fz, across = Math.abs(rx * fz - rz * fx);
          if (along > -1 && along < 10 && across < 2 + ENEMIES[e.k].size * 0.5) this.hurt(e, role.dmg * 3 * pow, p);
        }
        this.fx('dash', p.x, p.y + 1, p.z, 10, 0, [fx, fz]);
        break;
      }
      case 'roots':
        for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < 9.5) { e.rootUntil = this.t + 3.2; this.hurt(e, role.dmg * pow, p); }
        this.fx('roots', p.x, p.y, p.z, 9.5);
        break;
      case 'howl':
        for (const q of this.ps.values()) if (Math.hypot(q.x - p.x, q.z - p.z) < 12) q.howlUntil = this.t + 8;
        this.fx('howl', p.x, p.y + 1.5, p.z, 12);
        break;
    }
  }

  private hurt(e: E, dmg: number, by: P | null) {
    if (e.hp <= 0) return;
    if (e.k === EK.king) {
      if (by && this.t > this.toldKing) { this.toldKing = this.t + 8; this.msg('He doesn\'t flinch. Break the glowing Moon Chains!'); }
      return;
    }
    const d = Math.max(1, Math.round(dmg));
    e.hp -= d;
    this.fx('hit', e.x, e.y + ENEMIES[e.k].size * 1.1, e.z, d);
    if (by) { e.tauntBy = e.tauntUntil > this.t ? e.tauntBy : by.id; if (e.tauntUntil <= this.t) e.tauntUntil = this.t + 3; }
    if (e.hp <= 0) this.kill(e, by);
  }

  private kill(e: E, by: P | null) {
    const k = ENEMIES[e.k];
    this.fx('ko', e.x, e.y + k.size, e.z, k.size, e.k);
    this.w.embers += k.embers;
    this.dirty = true;
    if (e.camp >= 0) this.campAlive[e.camp] = Math.max(0, this.campAlive[e.camp] - 1);
    // everyone nearby shares the xp
    for (const p of this.ps.values()) {
      if (p !== by && Math.hypot(p.x - e.x, p.z - e.z) > 45) continue;
      this.giveXp(p, p === by ? k.xp : Math.round(k.xp * 0.6));
    }
    if (e.k === EK.chain) {
      const i = this.w.boss.chains.findIndex((_, j) => this.chainIds[j] === e.id);
      if (i >= 0) this.w.boss.chains[i] = 0;
      const left = this.w.boss.chains.filter((h) => h > 0).length;
      this.msg(left ? `⛓️ A Moon Chain shatters! ${left} left.` : '⛓️ The last chain breaks...', left ? undefined : 'The Umbral King is free');
      if (!left) this.winBoss();
    }
  }

  private giveXp(p: P, n: number) {
    p.xp += n;
    let up = false;
    while (p.xp >= xpFor(p.lv) && p.lv < 50) { p.xp -= xpFor(p.lv); p.lv++; up = true; }
    if (up) {
      p.max = levelHp(ROLES[p.role], p.lv);
      p.hp = p.max;
      this.msg(`⭐ ${p.name} reached level ${p.lv}!`);
      this.fx('level', p.x, p.y + 1, p.z);
      this.roster();
    }
    this.sendMe(p);
  }

  private hurtPlayer(p: P, dmg: number) {
    if (p.down || this.w.race.on) return;
    const d = Math.round(dmg * (p.wallUntil > this.t ? 0.5 : 1));
    p.hp -= d;
    p.regenAt = this.t + 5;
    this.fx('hurt', p.x, p.y + 1.2, p.z, d, p.id);
    if (p.hp <= 0) {
      p.hp = 0; p.down = true; p.downAt = this.t; p.revive = 0;
      this.msg(`💫 ${p.name} is down! Stand next to them and hold E to help them up.`);
      if (this.w.carrier === p.id) this.dropLantern(p);
    }
    this.sendMe(p);
  }

  private reviveNow(p: P) {
    p.down = false; p.hp = Math.round(p.max * 0.5); p.revive = 0;
    this.fx('revive', p.x, p.y + 1, p.z);
    this.sendMe(p);
  }

  // ---------- the Lantern ----------
  private dropLantern(p: P) {
    this.w.carrier = -1;
    this.w.lantern = [p.x, groundAt(p.x, p.z) + 0.6, p.z];
    this.msg('🏮 The Last Lantern fell! Pick it up (E).');
    this.dirty = true;
  }

  // ---------- using things ----------
  private use(p: P, what: string, i: number) {
    const w = this.w;
    const near = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    if (p.down && what !== 'role') return;
    switch (what) {
      case 'plot': {
        const pl = PLOTS[i];
        if (!pl || !near(pl.x, pl.z, 3.5)) return;
        if (w.plots[i] === 0) { w.plots[i] = this.t + GROW_SECS; this.fx('plant', pl.x, VILLAGE.y, pl.z); }
        else if (w.plots[i] > 0 && w.plots[i] <= this.t) {
          w.plots[i] = 0; w.pantry++; w.harvested++;
          this.fx('harvest', pl.x, VILLAGE.y + 0.5, pl.z);
          this.msg(`🎃 ${p.name} harvested a glowpumpkin`);
          this.advance();
        }
        this.dirty = true;
        break;
      }
      case 'cook': {
        const r = RECIPES[i];
        if (!r || !near(POT.x, POT.z, 4.5)) return;
        if (w.pantry < r.cost) { this.msg(`${r.name} needs ${r.cost} pumpkin${r.cost > 1 ? 's' : ''}. Grow more in the garden!`, undefined, p.id); return; }
        w.pantry -= r.cost;
        if (r.id === 'pie') { p.hp = p.max; this.sendMe(p); }
        else {
          const secs = r.id === 'feast' ? 300 : WARM_SECS;
          for (const q of this.ps.values()) { q.warmUntil = this.t + secs; q.hp = q.max; this.sendMe(q); }
          if (r.id === 'feast') w.hearth = Math.min(w.hearthMax, w.hearth + 500);
          w.cooked++;
          this.msg(`${r.icon} ${p.name} cooked ${r.name}! Everyone is warm.`);
        }
        this.fx('cook', POT.x, VILLAGE.y + 1, POT.z);
        this.advance();
        this.dirty = true;
        break;
      }
      case 'talk': {
        const npc = NPCS[i];
        if (!npc || !near(npc.x, npc.z, 5)) return;
        if (npc.id === 'maren' && w.quest === 0) {
          w.quest = 1;
          if (w.carrier < 0) w.carrier = p.id;
          this.msg(`🏮 ${p.name} carries the Last Lantern`, 'The Last Lantern');
          this.dirty = true;
        }
        if (npc.id === 'maren' && w.quest === 3 && w.phase === 'day') this.startNight();
        break;
      }
      case 'lantern':
        if (w.carrier >= 0 || !near(w.lantern[0], w.lantern[2], 3.5)) return;
        if (w.quest === 0) { this.msg('Talk to Elder Maren first.', undefined, p.id); return; }
        w.carrier = p.id;
        this.msg(`🏮 ${p.name} picked up the Last Lantern`);
        this.dirty = true;
        break;
      case 'pass': {
        const q = this.ps.get(i);
        if (w.carrier !== p.id || !q || q.down || !near(q.x, q.z, 5)) return;
        w.carrier = q.id;
        this.msg(`🏮 ${p.name} passed the Lantern to ${q.name}`);
        this.dirty = true;
        break;
      }
      case 'revive': {
        const q = this.ps.get(i);
        if (!q || !q.down || !near(q.x, q.z, 3)) return;
        if (this.t - q.reviveAt > 0.6) q.revive = 0;
        q.reviveAt = this.t;
        q.revive += 0.25;
        if (q.revive >= 1.5) { this.reviveNow(q); this.msg(`${p.name} helped ${q.name} up!`); }
        break;
      }
      case 'shrine': {
        const s = SHRINES[i];
        if (!s || (w.shrines & (1 << i)) || !near(s.x, s.z, 6)) return;
        if (w.carrier !== p.id) { this.msg('Only the Lantern carrier can light a shrine.', undefined, p.id); return; }
        if (this.es.some((e) => Math.hypot(e.x - s.x, e.z - s.z) < 22)) { this.msg('The shadows are too close! Beat the guardians first.', undefined, p.id); return; }
        w.shrines |= 1 << i;
        const n = this.countShrines();
        this.fx('shrine', s.x, groundAt(s.x, s.z), s.z, i);
        this.msg(`${n === 3 ? 'All three shrines burn! Solenne\'s Crater is open.' : 'The days grow a little longer.'}`, `🔥 ${['Shrine of Dawn', 'Shrine of Embers', 'Shrine of the Hollow'][i]} lit (${n}/3)`);
        w.embers += 40;
        for (const q of this.ps.values()) this.giveXp(q, 120);
        if (w.phase === 'day') w.endAt += 45;
        this.advance();
        this.dirty = true;
        break;
      }
      case 'build': {
        const spot = BUILD_SPOTS[i];
        if (!spot || !near(spot.x, spot.z, 6)) return;
        const lv = w.ballistas[i];
        if (lv >= 2) return;
        const cost = lv ? BALLISTA.up : BALLISTA.cost;
        if (w.embers < cost) { this.msg(`Needs ${cost} embers. Beat shadows to get more!`, undefined, p.id); return; }
        w.embers -= cost; w.ballistas[i] = lv + 1;
        this.fx('build', spot.x, WALL.top, spot.z);
        this.msg(`🏹 ${p.name} ${lv ? 'upgraded' : 'built'} a ballista`);
        this.dirty = true;
        break;
      }
      case 'lamp': {
        const spot = LAMP_SPOTS[i];
        if (!spot || w.lamps[i] || !near(spot.x, spot.z, 4)) return;
        if (w.pantry < PUMPKIN_LAMP.cost) { this.msg(`A Pumpkin Lamp needs ${PUMPKIN_LAMP.cost} pumpkins.`, undefined, p.id); return; }
        w.pantry -= PUMPKIN_LAMP.cost; w.lamps[i] = 1;
        this.fx('build', spot.x, groundAt(spot.x, spot.z), spot.z);
        this.dirty = true;
        break;
      }
      case 'race': {
        if (!near(BOARD.x, BOARD.z, 5) || w.race.on) return;
        if (w.phase !== 'day') { this.msg('The Relay is a daytime game. Hold the Wall first!', undefined, p.id); return; }
        this.startRace();
        break;
      }
      case 'ring': {
        const r = w.race;
        if (!r.on || this.t < r.startAt || r.next[p.id] !== i) return;
        const [x, h, z, rad] = RINGS[i];
        if (Math.hypot(p.x - x, p.y - (groundAt(x, z) + h), p.z - z) > rad + 3) return;
        r.next[p.id] = i + 1;
        if (i + 1 >= RINGS.length) {
          const secs = Math.round((this.t - r.startAt) * 10) / 10;
          r.done.push([p.id, secs]);
          const place = r.done.length;
          this.msg(`${place === 1 ? '🏆' : '🏁'} ${p.name} finished ${['1st', '2nd', '3rd'][place - 1] ?? `${place}th`} in ${secs}s!`);
          if (place === 1) { w.embers += 25; this.giveXp(p, 80); }
          if (r.done.length >= this.ps.size) this.endRace();
        }
        this.dirty = true;
        break;
      }
      case 'role': {
        if (!ROLES[i] || p.role === i) return;
        p.role = i; p.max = levelHp(ROLES[i], p.lv); p.hp = Math.min(p.hp, p.max); p.cdSp = 0;
        this.sendMe(p); this.roster();
        break;
      }
      case 'night':
        if (p.id === 0 && w.phase === 'day' && !w.race.on) this.startNight();
        break;
    }
  }

  /** Moves the quest line forward when its goal is done. */
  private advance() {
    const w = this.w;
    const before = w.quest;
    if (w.quest === 1 && w.harvested >= 3) w.quest = 2;
    if (w.quest === 2 && w.cooked >= 1) {
      w.quest = 3;
      if (w.phase === 'day' && w.endAt - this.t > 50) w.endAt = this.t + 50;
      this.msg('The sun is sinking fast... Get to the Last Wall!', '🌇 Night is coming');
    }
    if (w.quest >= 1 && w.quest <= 4 && this.countShrines() === 3) w.quest = 5;
    if (w.quest !== before) this.dirty = true;
  }

  // ---------- the day and night ----------
  private startNight() {
    const w = this.w;
    w.phase = 'night';
    w.endAt = this.t + NIGHT_SECS;
    this.nightLeft = nightCount(w.night, this.scale());
    this.spawnT = this.t + 3;
    w.lamps = w.lamps.map((l) => l);
    this.msg('The Umbral Legion marches on the Last Wall!', `🌑 Night ${w.night + 1}`);
    this.fx('horn', 0, 0, 0);
    this.dirty = true;
  }

  private startDawn(lost: boolean) {
    const w = this.w;
    w.phase = 'dawn';
    w.endAt = this.t + DAWN_SECS;
    // the sun burns away every shadow out at night
    for (const e of this.es) if (e.night) { this.fx('ko', e.x, e.y + 1, e.z, ENEMIES[e.k].size, e.k); w.embers += ENEMIES[e.k].embers; }
    this.es = this.es.filter((e) => !e.night);
    w.lamps = w.lamps.map(() => 0);
    if (lost) {
      w.hearth = Math.round(w.hearthMax * 0.4);
      w.embers = Math.floor(w.embers / 2);
      this.msg('The shadows reached the Hearth... It still glows. Rebuild and try again.', '🌅 Dawn');
    } else {
      w.night++;
      w.embers += 20 + w.night * 5;
      w.hearth = Math.min(w.hearthMax, w.hearth + 400);
      for (const p of this.ps.values()) this.giveXp(p, 60 + w.night * 15);
      if (w.quest === 3) w.quest = 4;
      this.msg(w.quest === 4 && w.night === 1 ? 'You held the wall! Talk to Elder Maren.' : 'You held the wall!', `🌅 Dawn, day ${w.night + 1}`);
    }
    this.fx('dawn', 0, 0, 0);
    this.dirty = true;
  }

  private startDay() {
    const w = this.w;
    w.phase = 'day';
    w.endAt = this.t + dayLength(w.night, this.countShrines(), w.quest >= 7);
    this.dirty = true;
  }

  // ---------- the Lantern Relay ----------
  private startRace() {
    const r = this.w.race;
    r.on = true; r.startAt = this.t + 5; r.endAt = r.startAt + RACE_SECS; r.done = []; r.next = {};
    let k = 0;
    for (const p of this.ps.values()) {
      r.next[p.id] = 0;
      const x = -6 + (k % 4) * 4, z = 133 + Math.floor(k / 4) * 3;
      k++;
      if (p.down) this.reviveNow(p);
      this.send(p.id, { t: 'tp', x, y: groundAt(x, z), z });
    }
    this.w.endAt += RACE_SECS + 10;
    this.msg('Fly through every ring in order. Glide off the Wall and catch the warm air!', '🏮 The Lantern Relay');
    this.dirty = true;
  }

  private endRace() {
    const r = this.w.race;
    r.on = false;
    const names = r.done.map(([id, s], i) => `${i + 1}. ${this.ps.get(id)?.name ?? '?'} ${s}s`).join('   ');
    this.msg(names || 'Nobody finished this time!', '🏁 Relay over');
    this.dirty = true;
  }

  // ---------- the Umbral King ----------
  private chainIds: number[] = [];
  private startBoss() {
    const w = this.w;
    w.quest = 6;
    const sc = enemyHpScale(this.scale());
    const max = Math.round(ENEMIES[EK.chain].hp * sc);
    w.boss = { on: true, chains: CHAIN_SPOTS.map(() => max), max };
    const king = this.spawn(EK.king, CRATER.x, CRATER.z, -1, false);
    king.y = CRATER.floor + 2;
    this.kingId = king.id;
    this.chainIds = CHAIN_SPOTS.map((c) => {
      const e = this.spawn(EK.chain, c.x, c.z, -1, false);
      e.hp = e.max = max;
      e.y = CRATER.floor + 1.2;
      return e.id;
    });
    this.bossT = this.t + 4;
    this.msg('Something stirs inside the dragon\'s shadow...', '🌑 The Umbral King');
    this.fx('roar', CRATER.x, CRATER.floor, CRATER.z);
    this.dirty = true;
  }

  private winBoss() {
    const w = this.w;
    w.boss.on = false;
    this.es = this.es.filter((e) => e.k !== EK.king && Math.hypot(e.x - CRATER.x, e.z - CRATER.z) > 60);
    this.marks = [];
    w.quest = 7;
    w.embers += 300;
    for (const p of this.ps.values()) { this.giveXp(p, 600); p.hp = p.max; this.sendMe(p); }
    this.all({ t: 'story', which: 'end' });
    if (w.phase !== 'day') this.startDay();
    else w.endAt = this.t + dayLength(w.night, 3, true);
    this.dirty = true;
  }

  private bossTick() {
    const w = this.w;
    if (!w.boss.on) return;
    const near = [...this.ps.values()].filter((p) => !p.down && Math.hypot(p.x - CRATER.x, p.z - CRATER.z) < CRATER.rim + 10);
    if (!near.length) return; // waits for you
    for (let i = 0; i < this.chainIds.length; i++) {
      const e = this.es.find((q) => q.id === this.chainIds[i]);
      w.boss.chains[i] = e ? Math.max(0, e.hp) : 0;
    }
    if (this.t < this.bossT) return;
    const step = this.bossStep++ % 3;
    const king = this.es.find((e) => e.id === this.kingId);
    if (step === 0) {
      // moon shards fall where people stand
      for (const p of near) for (let k = 0; k < 2; k++) {
        const x = p.x + (Math.random() - 0.5) * 6, z = p.z + (Math.random() - 0.5) * 6;
        this.marks.push({ x, z, at: this.t + 1.6, r: 3, dmg: 28, kind: 'shard' });
        this.fx('mark', x, groundAt(x, z), z, 3, 16);
      }
      this.bossT = this.t + 4.2;
    } else if (step === 1) {
      this.marks.push({ x: CRATER.x, z: CRATER.z, at: this.t + 1.8, r: 15, dmg: 26, kind: 'wave' });
      this.fx('mark', CRATER.x, CRATER.floor, CRATER.z, 15, 18);
      this.msg('Jump over the shockwave!');
      if (king) king.atk++;
      this.bossT = this.t + 4.5;
    } else {
      const n = Math.min(3 + this.scale(), 8);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        this.spawn(k % 3 === 2 ? EK.wisp : EK.shade, CRATER.x + Math.sin(a) * 10, CRATER.z + Math.cos(a) * 10, -1, false);
      }
      this.bossT = this.t + 5;
    }
  }

  // ---------- the Legion ----------
  private spawn(k: number, x: number, z: number, camp: number, night: boolean): E {
    const sc = k === EK.king || k === EK.chain ? 1 : enemyHpScale(this.scale()) * (1 + this.w.night * 0.06);
    const max = Math.round(ENEMIES[k].hp * sc);
    const e: E = { id: this.nextE++, k, x, y: groundAt(x, z), z, yaw: 0, hp: max, max, cd: 1 + Math.random(), atk: 0, slowUntil: 0, rootUntil: 0, camp, hx: x, hz: z, night, tauntBy: -1, tauntUntil: 0, burn: 0 };
    this.es.push(e);
    return e;
  }

  private campTick() {
    const w = this.w;
    SHRINES.forEach((s, i) => {
      if (w.shrines & (1 << i)) return;
      if (this.campAlive[i] > 0 || this.t < this.campAt[i]) return;
      const close = [...this.ps.values()].some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 75);
      if (!close) return;
      const kinds = i === 0 ? [0, 0, 0, 0, 1, 1] : i === 1 ? [0, 0, 0, 1, 1, 1] : [2, 0, 0, 0, 0, 1, 1];
      const extra = Math.floor((this.scale() - 1) * 1.2);
      for (let k = 0; k < extra; k++) kinds.push(k % 2);
      kinds.forEach((kind, j) => {
        const a = (j / kinds.length) * Math.PI * 2;
        const r = kind === 2 ? 3 : 6 + (j % 3) * 2;
        this.spawn(kind, s.x + Math.sin(a) * r, s.z + Math.cos(a) * r, i, false);
      });
      this.campAlive[i] = kinds.length;
      this.campAt[i] = this.t + 90;
    });
  }

  private wanderTick() {
    if (this.t < this.wanderT) return;
    this.wanderT = this.t + 6;
    const wanderers = this.es.filter((e) => e.camp === -2).length;
    const want = Math.min(14, 5 + this.scale() * 2);
    if (wanderers >= want) return;
    const ps = [...this.ps.values()].filter((p) => p.z < 60);
    if (!ps.length) return;
    const p = ps[Math.floor(Math.random() * ps.length)];
    for (let k = 0; k < 6; k++) {
      const [x, z] = wanderSpot(Math.floor(Math.random() * 1e6));
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 40 || d > 110) continue;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) this.spawn(Math.random() < 0.3 ? EK.wisp : Math.random() < 0.08 ? EK.brute : EK.shade, x + j * 2, z + j, -2, false);
      return;
    }
  }

  private nightTick() {
    if (this.nightLeft <= 0 || this.t < this.spawnT) return;
    const alive = this.es.filter((e) => e.night).length;
    if (alive > 34) { this.spawnT = this.t + 1; return; }
    const n = Math.min(this.nightLeft, 2 + Math.floor(this.scale() / 2));
    for (let i = 0; i < n; i++) {
      const night = this.w.night;
      const r = Math.random();
      const k = night >= 1 && r < 0.08 + night * 0.02 ? EK.brute : r < 0.35 ? EK.wisp : EK.shade;
      const x = (Math.random() - 0.5) * 150, z = -6 + Math.random() * 20;
      this.spawn(k, x, z, -1, true);
    }
    this.nightLeft -= n;
    this.spawnT = this.t + 2.6;
  }

  private enemyTick(dt: number) {
    const w = this.w;
    const alive = [...this.ps.values()].filter((p) => !p.down);
    const raceOn = w.race.on;
    for (const e of this.es) {
      const k = ENEMIES[e.k];
      if (e.k === EK.chain || e.k === EK.king) continue;
      if (raceOn) continue;
      // light burns shadows: the Lantern and Pumpkin Lamps
      let burn = 0;
      const carrier = w.carrier >= 0 ? this.ps.get(w.carrier) : null;
      if (carrier && Math.hypot(carrier.x - e.x, carrier.z - e.z) < 6) burn += 7;
      LAMP_SPOTS.forEach((s, i) => { if (w.lamps[i] && Math.hypot(s.x - e.x, s.z - e.z) < PUMPKIN_LAMP.r) burn += PUMPKIN_LAMP.dps; });
      if (burn) {
        e.burn += burn * dt;
        if (e.burn >= 6) { const b = Math.floor(e.burn); e.burn -= b; this.hurt(e, b, null); if (e.hp <= 0) continue; }
      }
      // who to go after
      let target: P | null = null, td = Infinity;
      if (e.tauntUntil > this.t) { const tp = this.ps.get(e.tauntBy); if (tp && !tp.down) { target = tp; td = Math.hypot(tp.x - e.x, tp.z - e.z); } }
      if (!target) {
        const sight = e.night ? 13 : e.camp >= 0 ? 24 : 18;
        for (const p of alive) {
          let d = Math.hypot(p.x - e.x, p.z - e.z);
          if (p.id === w.carrier) d -= 5; // the shadows want the Lantern most
          if (d < sight && d < td) { td = d; target = p; }
        }
        if (target) td = Math.hypot(target.x - e.x, target.z - e.z);
      }
      e.cd -= dt;
      const speed = k.speed * (e.slowUntil > this.t ? 0.45 : 1) * (e.rootUntil > this.t ? 0 : 1);
      if (target) {
        e.yaw = Math.atan2(target.x - e.x, target.z - e.z);
        const dy = Math.abs(target.y - e.y);
        if (k.ranged) {
          if (td > k.reach * 0.75) walkToward(e, target.x, target.z, speed, dt);
          else if (td < 6) walkToward(e, e.x - Math.sin(e.yaw) * 3, e.z - Math.cos(e.yaw) * 3, speed * 0.7, dt);
          if (td < k.reach && e.cd <= 0) {
            e.cd = k.cd; e.atk++;
            const ox = e.x, oy = e.y + 1.3, oz = e.z, ty = target.y + 1;
            const dd = Math.hypot(target.x - ox, ty - oy, target.z - oz) || 1, sp = 17;
            this.pr.push({ kind: PK.dark, x: ox, y: oy, z: oz, vx: ((target.x - ox) / dd) * sp, vy: ((ty - oy) / dd) * sp, vz: ((target.z - oz) / dd) * sp, owner: -1, dmg: k.dmg, splash: 0, slow: 0, life: 2.5, grav: 0 });
          }
        } else {
          if (td > k.reach * 0.8) walkToward(e, target.x, target.z, speed, dt);
          if (td < k.reach + 0.4 && dy < 2.2 && e.cd <= 0) {
            e.cd = k.cd; e.atk++;
            if (e.k === EK.brute) { for (const p of alive) if (Math.hypot(p.x - e.x, p.z - e.z) < 3.4) this.hurtPlayer(p, k.dmg); this.fx('slam', e.x, e.y, e.z, 3.4); }
            else this.hurtPlayer(target, k.dmg);
          }
        }
      } else if (e.night) {
        const tg = siegeTarget(e.x, e.z);
        const dh = Math.hypot(HEARTH.x - e.x, HEARTH.z - e.z);
        if (dh < 4.5) {
          if (e.cd <= 0) { e.cd = k.cd; e.atk++; w.hearth -= k.dmg * (e.k === EK.brute ? 3 : 1.5); this.dirty = true; this.fx('hearthhit', HEARTH.x, VILLAGE.y + 1, HEARTH.z); }
        } else {
          e.yaw = Math.atan2(tg.x - e.x, tg.z - e.z);
          walkToward(e, tg.x + (e.id % 5 - 2) * 0.8, tg.z, speed, dt);
        }
      } else {
        // home: camps stay near their shrine, wanderers wander
        const dHome = Math.hypot(e.hx - e.x, e.hz - e.z);
        if (dHome > 3) { e.yaw = Math.atan2(e.hx - e.x, e.hz - e.z); walkToward(e, e.hx, e.hz, speed * 0.6, dt); }
        else if (e.camp === -2 && Math.random() < dt * 0.15) { e.hx += (Math.random() - 0.5) * 20; e.hz += (Math.random() - 0.5) * 20; }
      }
      // keep apart a little
      for (const o of this.es) {
        if (o === e || o.k >= EK.king) continue;
        const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), min = (ENEMIES[e.k].size + ENEMIES[o.k].size) * 0.45;
        if (d > 0.01 && d < min) { e.x += (dx / d) * (min - d) * 0.5; e.z += (dz / d) * (min - d) * 0.5; }
      }
    }
    // wanderers too far from everyone fade away
    this.es = this.es.filter((e) => {
      if (e.camp !== -2) return true;
      return alive.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < 140) || !alive.length;
    });
  }

  private projTick(dt: number) {
    const keep: Pr[] = [];
    for (const p of this.pr) {
      p.life -= dt;
      p.vy -= p.grav * dt;
      const steps = 3;
      let dead = p.life <= 0;
      for (let s = 0; s < steps && !dead; s++) {
        p.x += (p.vx * dt) / steps; p.y += (p.vy * dt) / steps; p.z += (p.vz * dt) / steps;
        if (p.y < groundAt(p.x, p.z) - 0.1) { dead = true; if (p.splash) this.splash(p); break; }
        if (p.owner >= 0 || p.owner === -9) {
          for (const e of this.es) {
            const size = ENEMIES[e.k].size, r = size * 0.6 + 0.45;
            if (Math.abs(p.x - e.x) > r || Math.abs(p.z - e.z) > r) continue;
            if (p.y < e.y - 0.2 || p.y > e.y + size * 2.1) continue;
            if (Math.hypot(p.x - e.x, p.z - e.z) > r) continue;
            if (p.splash) this.splash(p);
            else this.hurt(e, p.dmg, this.ps.get(p.owner) ?? null);
            if (p.slow) e.slowUntil = this.t + p.slow;
            dead = true;
            break;
          }
        } else {
          for (const q of this.ps.values()) {
            if (q.down) continue;
            if (Math.abs(p.x - q.x) < 0.6 && Math.abs(p.z - q.z) < 0.6 && p.y > q.y && p.y < q.y + 1.9) { this.hurtPlayer(q, p.dmg); dead = true; break; }
          }
        }
      }
      if (!dead) keep.push(p);
    }
    this.pr = keep;
  }

  private splash(p: Pr) {
    const by = this.ps.get(p.owner) ?? null;
    for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < p.splash + ENEMIES[e.k].size * 0.4 && Math.abs(e.y - p.y) < 3 + ENEMIES[e.k].size) this.hurt(e, p.dmg, by);
    this.fx('burst', p.x, p.y, p.z, p.splash);
  }

  private towerTick(dt: number) {
    const w = this.w;
    const shootAt = (x: number, y: number, z: number, range: number, dmg: number, kind: number) => {
      let best: E | null = null, bd = range;
      for (const e of this.es) {
        if (e.k === EK.king) continue;
        const d = Math.hypot(e.x - x, e.z - z);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) return false;
      const ty = best.y + ENEMIES[best.k].size, dd = Math.hypot(best.x - x, ty - y, best.z - z) || 1, sp = 55;
      this.pr.push({ kind, x, y, z, vx: ((best.x - x) / dd) * sp, vy: ((ty - y) / dd) * sp, vz: ((best.z - z) / dd) * sp, owner: -9, dmg, splash: 0, slow: 0, life: 1.2, grav: 0 });
      return true;
    };
    if (!w.race.on) {
      BUILD_SPOTS.forEach((s, i) => {
        const lv = w.ballistas[i];
        if (!lv) return;
        this.ballCd[i] = (this.ballCd[i] ?? 0) - dt;
        if (this.ballCd[i] > 0) return;
        if (shootAt(s.x, WALL.top + 1.6, s.z, BALLISTA.range, BALLISTA.dmg * (lv === 2 ? 1.6 : 1) * enemyHpScale(this.scale()) ** 0.5, PK.ballista)) this.ballCd[i] = BALLISTA.cd / (lv === 2 ? 1.5 : 1);
      });
    }
    this.turrets = this.turrets.filter((t) => t.until > this.t);
    for (const t of this.turrets) {
      t.cd -= dt;
      if (t.cd > 0) continue;
      const owner = this.ps.get(t.owner);
      if (shootAt(t.x, t.y + 1, t.z, 26, 9 * (owner ? this.power(owner) : 1), PK.spark)) t.cd = 0.4;
    }
  }
  private ballCd: number[] = [];

  private markTick() {
    this.marks = this.marks.filter((m) => {
      if (this.t < m.at) return true;
      for (const p of this.ps.values()) {
        if (p.down) continue;
        const d = Math.hypot(p.x - m.x, p.z - m.z);
        if (m.kind === 'shard' && d < m.r) this.hurtPlayer(p, m.dmg);
        if (m.kind === 'wave' && d < m.r && p.y - groundAt(p.x, p.z) < 0.8) this.hurtPlayer(p, m.dmg);
      }
      this.fx(m.kind === 'wave' ? 'wave' : 'shard', m.x, groundAt(m.x, m.z), m.z, m.r);
      return false;
    });
  }

  private playerTick() {
    const w = this.w;
    for (const p of this.ps.values()) {
      if (p.down) {
        if (this.t - p.downAt > 12) {
          const s = this.respawnSpot(p);
          p.x = s.x; p.y = s.y; p.z = s.z;
          this.reviveNow(p);
          p.hp = p.max;
          this.send(p.id, { t: 'tp', x: s.x, y: s.y, z: s.z });
          this.sendMe(p);
        }
        continue;
      }
      // slow healing out of a fight (faster when warm)
      if (this.t > p.regenAt && p.hp < p.max) {
        p.hp = Math.min(p.max, p.hp + Math.max(1, Math.round(p.max * (p.warmUntil > this.t ? 0.04 : 0.02))));
        p.regenAt = this.t + 1;
        this.sendMe(p);
      }
      // the crater
      if (w.quest === 5 && w.carrier === p.id && Math.hypot(p.x - CRATER.x, p.z - CRATER.z) < CRATER.inner + 2) this.startBoss();
    }
    if (w.carrier >= 0 && !this.ps.has(w.carrier)) w.carrier = -1;
  }

  tick(dt: number) {
    this.t += dt;
    const w = this.w;
    w.time = this.t;
    // the clock
    if (w.race.on) {
      if (this.t > w.race.endAt) this.endRace();
    } else if (this.t >= w.endAt) {
      if (w.phase === 'day') { if (w.boss.on) w.endAt = this.t + 30; else this.startNight(); }
      else if (w.phase === 'night') this.startDawn(false);
      else this.startDay();
    }
    if (w.phase === 'night') {
      this.nightTick();
      if (this.nightLeft <= 0 && !this.es.some((e) => e.night) && this.t > w.endAt - NIGHT_SECS + 20) this.startDawn(false);
      if (w.hearth <= 0) this.startDawn(true);
    } else if (!w.race.on) {
      this.campTick();
      if (w.phase === 'day') this.wanderTick();
    }
    this.playerTick();
    this.enemyTick(dt);
    this.projTick(dt);
    this.towerTick(dt);
    this.markTick();
    this.bossTick();
    this.es = this.es.filter((e) => e.hp > 0);
    this.stateT -= dt;
    if (this.dirty || this.stateT <= 0) { this.dirty = false; this.stateT = 1; this.all({ t: 'state', ...this.w, race: { ...w.race, next: { ...w.race.next }, done: [...w.race.done] }, boss: { ...w.boss, chains: [...w.boss.chains] } }); }
  }

  snapshot(): ToFriend {
    const ps: number[] = [], es: number[] = [], pr: number[] = [], ts: number[] = [];
    const w = this.w;
    for (const p of this.ps.values()) {
      const flags = (w.carrier === p.id ? 1 : 0) | (p.warmUntil > this.t ? 2 : 0) | (p.wallUntil > this.t ? 4 : 0) | (p.howlUntil > this.t ? 8 : 0);
      ps.push(p.id, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(p.yaw * 100), p.mode, p.hp, p.max, p.down ? 1 : 0, p.swing, p.role, flags);
    }
    for (const e of this.es) {
      const flags = (e.slowUntil > this.t ? 1 : 0) | (e.rootUntil > this.t ? 2 : 0) | (e.burn > 0.5 ? 4 : 0);
      es.push(e.id, e.k, Math.round(e.x * 100), Math.round(e.y * 100), Math.round(e.z * 100), Math.round(e.yaw * 100), Math.max(0, Math.round(e.hp)), e.max, e.atk, flags);
    }
    for (const p of this.pr) pr.push(p.kind, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(Math.atan2(p.vx, p.vz) * 100), Math.round(Math.atan2(p.vy, Math.hypot(p.vx, p.vz)) * 100));
    for (const t of this.turrets) ts.push(Math.round(t.x * 100), Math.round(t.y * 100), Math.round(t.z * 100));
    return { t: 's', time: this.t, ps, es, pr, ts };
  }

  // ---------- for the headless check ----------
  debug() { return { es: this.es.length, night: this.es.filter((e) => e.night).length, pr: this.pr.length, ps: [...this.ps.values()] }; }
  forcePos(id: number, x: number, z: number) { const p = this.ps.get(id); if (p) { p.x = x; p.z = z; p.y = groundAt(x, z); } }
}

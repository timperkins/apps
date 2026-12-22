// Emberwake's host: the real game runs here (on the host's device, or headless in the check script). Friends send
// where they are and what they do; the host paints the color back into the world behind everyone's lanterns, runs
// the Ember Lamps, the Gloom Hearts, the Umbral Legion, the quests, the shrines and the Umbral King, and sends
// everyone snapshots. There's no clock: the world waits for you.
import {
  DAY_SECS, EK, ENEMIES, HEART_R, NIGHT_SECS, LAMP_R, MAX_PLAYERS, RESPAWN_SECS, ROLES, TRAIL_R, enemyHpScale, levelDmg, levelHp, xpFor,
} from './data';
import { BRIGHT, LightMap, TRAIL } from './light';
import {
  CHAIN_SPOTS, CRATER, HEARTH, HEARTS, LAMPS, M, NPCS, SHRINES, SIZE, SMOTHER_R, VILLAGE,
  groundAt, walkToward, wanderSpot,
} from './world';

export { MAX_PLAYERS };

export interface Save { role: number; lv: number; xp: number }
export interface WorldSave { quest: number; shrines: number; lamps: number[]; hearts: number[]; light: string }

export type ToHost =
  | { t: 'hi'; name: string; look: unknown; save: Save }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; mode: number }
  | { t: 'atk'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'sp'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'use'; what: 'talk' | 'shrine' | 'lamp' | 'revive' | 'role'; i: number };

export interface BossState { on: boolean; chains: number[]; max: number }
export interface WorldState {
  quest: number; shrines: number;
  /** 1 for each Ember Lamp that's lit. */
  lamps: number[];
  /** 1 for each Gloom Heart still standing. */
  hearts: number[];
  boss: BossState; time: number;
  /** Day and night just go round: night brings more shadows into the grey. */
  night: boolean; endAt: number; nights: number;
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
  | { t: 'story'; which: 'end' }
  /** Paints: x*2, z*2, r*2, level, for each one. Run them through LightMap.paint in order. */
  | { t: 'lit'; ops: number[] }
  /** The whole light map (for someone who just joined). */
  | { t: 'litall'; b64: string };

export const PS = 12, ES = 10, PRS = 6, TS = 3;

interface P {
  id: number; name: string; look: unknown; role: number; lv: number; xp: number;
  x: number; y: number; z: number; yaw: number; mode: number;
  hp: number; max: number; down: boolean; downAt: number; swing: number; cdAtk: number; cdSp: number;
  wallUntil: number; howlUntil: number; revive: number; reviveAt: number; regenAt: number; paintX: number; paintZ: number;
}
interface E {
  id: number; k: number; x: number; y: number; z: number; yaw: number; hp: number; max: number; cd: number; atk: number;
  slowUntil: number; rootUntil: number; camp: number; hx: number; hz: number; tauntBy: number; tauntUntil: number; burn: number;
}
interface Pr { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: number; dmg: number; splash: number; slow: number; life: number; grav: number }
interface Turret { owner: number; x: number; y: number; z: number; until: number; cd: number }
interface Mark { x: number; z: number; at: number; r: number; dmg: number; kind: 'shard' | 'wave' }

// projectile kinds (also what the picture draws)
export const PK = { arrow: 0, orb: 1, note: 2, bolt: 3, thorn: 4, dark: 5, ballista: 6, shard: 7, spark: 8 } as const;
const ROLE_PK = [PK.arrow, PK.arrow, PK.orb, PK.note, PK.bolt, PK.arrow, PK.thorn, PK.arrow];
/** Camps: wanderers are -2, the King's fight is -1, a Gloom Heart's shadows are HEART_CAMP + its number. */
const HEART_CAMP = 100;

export class Host {
  out: { to: number; m: ToFriend }[] = [];
  light = new LightMap();
  private ps = new Map<number, P>();
  private es: E[] = [];
  private pr: Pr[] = [];
  private turrets: Turret[] = [];
  private marks: Mark[] = [];
  private nextId = 0;
  private nextE = 1;
  private t = 0;
  w: WorldState;
  private heartAt = HEARTS.map(() => 0);
  private wanderT = 0;
  private stateT = 0;
  private litT = 0;
  private ops: number[] = [];
  private dirty = true;
  private bossT = 0;
  private bossStep = 0;
  private kingId = 0;
  private toldKing = 0;
  private toldSmother = 0;

  constructor(save?: Partial<WorldSave>) {
    const s = save ?? {};
    const quest = Math.max(0, Math.min(s.quest ?? 0, 6));
    this.w = {
      quest: quest === 5 ? 4 : quest, shrines: (s.shrines ?? 0) & 7,
      lamps: LAMPS.map((_, i) => (s.lamps?.[i] ? 1 : 0)), hearts: HEARTS.map((_, i) => (s.hearts && s.hearts[i] === 0 ? 0 : 1)),
      boss: { on: false, chains: [], max: 0 }, time: 0, night: false, endAt: DAY_SECS, nights: 0,
    };
    if (s.light) this.light.load(s.light);
    // Emberhollow never lost its color, and whatever you lit stays lit
    this.paint(VILLAGE.x, VILLAGE.z, 50, BRIGHT);
    LAMPS.forEach((l, i) => { if (this.w.lamps[i]) this.paint(l.x, l.z, LAMP_R, BRIGHT); });
    SHRINES.forEach((sh, i) => { if (this.w.shrines & (1 << i)) this.paint(sh.x, sh.z, 44, BRIGHT); });
    HEARTS.forEach((h, i) => {
      if (!this.w.hearts[i]) { this.paint(h.x, h.z, HEART_R, BRIGHT); return; }
      const e = this.spawn(EK.heart, h.x, h.z, HEART_CAMP + i);
      e.yaw = i;
    });
    if (quest >= 6) this.paint(CRATER.x, CRATER.z, CRATER.rim + 20, BRIGHT);
    this.ops = [];
  }

  now() { return this.t; }
  humans() { return this.ps.size; }
  private countShrines() { let n = 0; for (let i = 0; i < 3; i++) if (this.w.shrines & (1 << i)) n++; return n; }
  private scale() { return Math.max(1, this.ps.size); }
  litLamps() { return this.w.lamps.reduce((a, b) => a + b, 0); }

  worldSave(): WorldSave {
    const w = this.w;
    return { quest: w.quest, shrines: w.shrines, lamps: [...w.lamps], hearts: [...w.hearts], light: this.light.toString() };
  }

  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  private all(m: ToFriend) { this.out.push({ to: -1, m }); }
  private fx(k: string, x: number, y: number, z: number, r?: number, c?: number, a?: number[]) { this.all({ t: 'fx', k, x, y, z, r, c, a }); }
  private msg(text: string, big?: string, to = -1) { this.send(to, { t: 'msg', text, big }); }

  // ---------- color ----------
  /** Is this spot too close to a standing Gloom Heart (or in the crater's mist) to light? */
  smothered(x: number, z: number) {
    if (this.w.shrines !== 7 && Math.hypot(x - CRATER.x, z - CRATER.z) < CRATER.rim + 6) return true;
    return HEARTS.some((h, i) => this.w.hearts[i] && Math.hypot(x - h.x, z - h.z) < SMOTHER_R);
  }

  private paint(x: number, z: number, r: number, level: number) {
    const qx = Math.round(x * 2), qz = Math.round(z * 2), qr = Math.round(r * 2);
    if (this.light.paint(qx / 2, qz / 2, qr / 2, level)) this.ops.push(qx, qz, qr, level);
  }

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
      wallUntil: 0, howlUntil: 0, revive: 0, reviveAt: 0, regenAt: 0, paintX: spot.x, paintZ: spot.z,
    };
    this.ps.set(id, p);
    this.send(id, { t: 'welcome', id });
    this.send(id, { t: 'litall', b64: this.light.toString() });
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

  /** Get back up at the closest lit lamp or shrine, or the Hearth. */
  private respawnSpot(p: P) {
    let best = { x: HEARTH.x + 3, z: HEARTH.z - 4, y: 0 }, bd = Math.hypot(p.x - best.x, p.z - best.z);
    const tryAt = (x: number, z: number, y?: number) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = { x, z, y: y ?? 0 }; } };
    SHRINES.forEach((s, i) => { if (this.w.shrines & (1 << i)) tryAt(s.x + 2.5, s.z + 2.5); });
    LAMPS.forEach((l, i) => { if (this.w.lamps[i]) tryAt(l.x + 1.8, l.z + 1.8, l.y > groundAt(l.x + 1.8, l.z + 1.8) + 2 ? l.y : 0); });
    const y = Math.max(groundAt(best.x, best.z), best.y);
    return { x: best.x, y, z: best.z };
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
    return levelDmg(p.lv) * (p.howlUntil > this.t ? 1.5 : 1);
  }

  private attack(p: P, m: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }) {
    const role = ROLES[p.role];
    if (p.down || this.t < p.cdAtk - 0.05) return;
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
    if (p.down || this.t < p.cdSp - 0.05) return;
    p.cdSp = this.t + role.specialCd;
    const pow = this.power(p);
    switch (role.special) {
      case 'wall':
        p.wallUntil = this.t + 5;
        for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < 14 && e.k !== EK.chain && e.k !== EK.king && e.k !== EK.heart) { e.tauntBy = p.id; e.tauntUntil = this.t + 5; }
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
        for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < 9.5 + (e.k === EK.heart ? 2 : 0)) { e.rootUntil = this.t + 3.2; this.hurt(e, role.dmg * pow, p); }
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
    this.dirty = true;
    // everyone nearby shares the xp
    for (const p of this.ps.values()) {
      if (p !== by && Math.hypot(p.x - e.x, p.z - e.z) > 45) continue;
      this.giveXp(p, p === by ? k.xp : Math.round(k.xp * 0.6));
    }
    if (e.k === EK.heart) {
      const i = e.camp - HEART_CAMP, h = HEARTS[i];
      this.w.hearts[i] = 0;
      this.paint(h.x, h.z, HEART_R, BRIGHT);
      // its shadows go with it
      for (const o of this.es) if (o.camp === e.camp && o !== e) { o.hp = 0; this.fx('ko', o.x, o.y + 1, o.z, 1, o.k); }
      this.fx('heart', h.x, groundAt(h.x, h.z), h.z, HEART_R);
      const left = this.w.hearts.reduce((a, b) => a + b, 0);
      this.msg(i < 3 ? `The ${['Shrine of Dawn', 'Shrine of Embers', 'Shrine of the Hollow'][i]} can be lit now!` : `${left} Gloom Heart${left === 1 ? '' : 's'} left.`, `💥 ${by ? by.name : 'Someone'} smashed a Gloom Heart`);
      for (const p of this.ps.values()) this.giveXp(p, 60);
      this.advance();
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
    if (p.down) return;
    const d = Math.round(dmg * (p.wallUntil > this.t ? 0.5 : 1));
    p.hp -= d;
    p.regenAt = this.t + 5;
    this.fx('hurt', p.x, p.y + 1.2, p.z, d, p.id);
    if (p.hp <= 0) {
      p.hp = 0; p.down = true; p.downAt = this.t; p.revive = 0;
      this.msg(`💫 ${p.name} is down! Hold E next to them to help them up.`);
    }
    this.sendMe(p);
  }

  private reviveNow(p: P) {
    p.down = false; p.hp = Math.round(p.max * 0.5); p.revive = 0;
    this.fx('revive', p.x, p.y + 1, p.z);
    this.sendMe(p);
  }

  // ---------- using things ----------
  private use(p: P, what: string, i: number) {
    const w = this.w;
    const near = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    if (p.down && what !== 'role') return;
    switch (what) {
      case 'talk': {
        const npc = NPCS[i];
        if (!npc || !near(npc.x, npc.z, 5)) return;
        if (npc.id === 'maren' && w.quest === 0) {
          w.quest = 1;
          this.msg('Every lantern has a spark of Solenne\'s fire. Wherever you walk, the color follows.', '🏮 A Spark Each');
          this.fx('spark', npc.x, groundAt(npc.x, npc.z) + 1.5, npc.z);
          this.advance();
          this.dirty = true;
        }
        break;
      }
      case 'lamp': {
        const l = LAMPS[i];
        if (!l || w.lamps[i] || !near(l.x, l.z, 4.5) || Math.abs(p.y - l.y) > 4) return;
        if (this.smothered(l.x, l.z)) { this.msg('A Gloom Heart nearby is drinking the light. Smash it first!', undefined, p.id); return; }
        w.lamps[i] = 1;
        this.paint(l.x, l.z, LAMP_R, BRIGHT);
        this.fx('lamp', l.x, l.y, l.z, LAMP_R);
        const n = this.litLamps();
        this.msg(`🏮 ${p.name} lit an Ember Lamp (${n}/${LAMPS.length})`, n === LAMPS.length ? '🌈 Every lamp is lit!' : undefined);
        for (const q of this.ps.values()) this.giveXp(q, q === p ? 40 : 20);
        this.advance();
        this.dirty = true;
        break;
      }
      case 'revive': {
        const q = this.ps.get(i);
        if (!q || !q.down || !near(q.x, q.z, 3)) return;
        if (this.t - q.reviveAt > 0.6) q.revive = 0;
        q.reviveAt = this.t;
        q.revive += 0.25;
        if (q.revive >= 1) { this.reviveNow(q); this.msg(`${p.name} helped ${q.name} up!`); }
        break;
      }
      case 'shrine': {
        const s = SHRINES[i];
        if (!s || (w.shrines & (1 << i)) || !near(s.x, s.z, 6)) return;
        if (w.quest < 1) { this.msg('Talk to Elder Maren first.', undefined, p.id); return; }
        if (w.hearts[i]) { this.msg('This shrine\'s Gloom Heart is drinking its light. Smash it first!', undefined, p.id); return; }
        w.shrines |= 1 << i;
        const n = this.countShrines();
        this.paint(s.x, s.z, 44, BRIGHT);
        this.fx('shrine', s.x, groundAt(s.x, s.z), s.z, i);
        this.msg(`${n === 3 ? 'All three shrines burn! The mist over Solenne\'s Crater is gone.' : 'Solenne burns a little brighter.'}`, `🔥 ${['Shrine of Dawn', 'Shrine of Embers', 'Shrine of the Hollow'][i]} lit (${n}/3)`);
        for (const q of this.ps.values()) this.giveXp(q, 120);
        this.advance();
        this.dirty = true;
        break;
      }
      case 'role': {
        if (!ROLES[i] || p.role === i) return;
        p.role = i; p.max = levelHp(ROLES[i], p.lv); p.hp = Math.min(p.hp, p.max); p.cdSp = 0;
        this.sendMe(p); this.roster();
        break;
      }
    }
  }

  /** Moves the quest line forward when its goal is done (it can skip steps you've already done). */
  private advance() {
    const w = this.w;
    const before = w.quest;
    for (let k = 0; k < 4; k++) {
      if (w.quest === 1 && this.litLamps() >= 3) w.quest = 2;
      if (w.quest === 2 && w.hearts.some((h) => !h)) w.quest = 3;
      if (w.quest === 3 && this.countShrines() === 3) w.quest = 4;
    }
    if (w.quest !== before) this.dirty = true;
  }

  // ---------- the Umbral King ----------
  private chainIds: number[] = [];
  private startBoss() {
    const w = this.w;
    w.quest = 5;
    const sc = enemyHpScale(this.scale());
    const max = Math.round(ENEMIES[EK.chain].hp * sc);
    w.boss = { on: true, chains: CHAIN_SPOTS.map(() => max), max };
    const king = this.spawn(EK.king, CRATER.x, CRATER.z, -1);
    king.y = CRATER.floor + 2;
    this.kingId = king.id;
    this.chainIds = CHAIN_SPOTS.map((c) => {
      const e = this.spawn(EK.chain, c.x, c.z, -1);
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
    w.quest = 6;
    this.paint(CRATER.x, CRATER.z, CRATER.rim + 20, BRIGHT);
    for (const p of this.ps.values()) { this.giveXp(p, 600); p.hp = p.max; this.sendMe(p); }
    this.all({ t: 'story', which: 'end' });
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
        this.spawn(k % 3 === 2 ? EK.wisp : EK.shade, CRATER.x + Math.sin(a) * 10, CRATER.z + Math.cos(a) * 10, -1);
      }
      this.bossT = this.t + 5;
    }
  }

  // ---------- the Legion ----------
  private spawn(k: number, x: number, z: number, camp: number): E {
    const sc = k === EK.king || k === EK.chain ? 1 : enemyHpScale(this.scale()) * (1 + this.countShrines() * 0.1);
    const max = Math.round(ENEMIES[k].hp * sc);
    const e: E = { id: this.nextE++, k, x, y: groundAt(x, z), z, yaw: 0, hp: max, max, cd: 1 + Math.random(), atk: 0, slowUntil: 0, rootUntil: 0, camp, hx: x, hz: z, tauntBy: -1, tauntUntil: 0, burn: 0 };
    this.es.push(e);
    return e;
  }

  /** A Gloom Heart wakes when someone comes near and keeps sending out shadows (a few at a time). */
  private heartTick() {
    HEARTS.forEach((h, i) => {
      if (!this.w.hearts[i] || this.t < this.heartAt[i]) return;
      const close = [...this.ps.values()].some((p) => !p.down && Math.hypot(p.x - h.x, p.z - h.z) < 48);
      if (!close) return;
      this.heartAt[i] = this.t + 9;
      const alive = this.es.filter((e) => e.camp === HEART_CAMP + i && e.k !== EK.heart).length;
      const want = Math.min(4 + this.scale(), 10) - alive;
      const n = Math.min(want, 2 + Math.floor(this.scale() / 2));
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        const kind = i < 3 && i === 2 && k === 0 && Math.random() < 0.4 ? EK.brute : Math.random() < 0.3 ? EK.wisp : EK.shade;
        this.spawn(kind, h.x + Math.sin(a) * 5, h.z + Math.cos(a) * 5, HEART_CAMP + i);
      }
      if (n > 0) this.fx('pulse', h.x, groundAt(h.x, h.z) + 2, h.z);
    });
  }

  /** Shadows drift through the grey. They only show up where there's no color yet. */
  private clockTick() {
    const w = this.w;
    if (this.t < w.endAt) return;
    w.night = !w.night;
    w.endAt = this.t + (w.night ? NIGHT_SECS : DAY_SECS);
    if (w.night) { this.msg('More shadows creep out of the grey. Stay in the color!', '🌙 Night falls'); this.wanderT = this.t + 2; }
    else {
      w.nights++;
      // morning sun burns away the shadows standing in the color
      for (const e of this.es) if (e.camp === -2 && this.light.at(e.x, e.z) >= 140) { e.hp = 0; this.fx('ko', e.x, e.y + 1, e.z, 1, e.k); }
      this.msg('The shadows in the color burn away.', `🌅 Morning ${w.nights + 1}`);
    }
    this.fx(w.night ? 'dusk' : 'dawn', 0, 0, 0);
    this.dirty = true;
  }

  private wanderTick() {
    if (this.t < this.wanderT) return;
    const night = this.w.night;
    this.wanderT = this.t + (night ? 3.5 : 6);
    const wanderers = this.es.filter((e) => e.camp === -2).length;
    const want = night ? Math.min(22, 8 + this.scale() * 3) : Math.min(12, 4 + this.scale() * 2);
    if (wanderers >= want) return;
    const ps = [...this.ps.values()].filter((p) => !p.down && p.z < 70);
    if (!ps.length) return;
    const p = ps[Math.floor(Math.random() * ps.length)];
    for (let k = 0; k < 8; k++) {
      const [x, z] = wanderSpot(Math.floor(Math.random() * 1e6));
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < (night ? 28 : 35) || d > 100 || this.light.at(x, z) > 60) continue;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) this.spawn(Math.random() < 0.3 ? EK.wisp : Math.random() < 0.06 ? EK.brute : EK.shade, x + j * 2, z + j, -2);
      return;
    }
  }

  private enemyTick(dt: number) {
    const alive = [...this.ps.values()].filter((p) => !p.down);
    for (const e of this.es) {
      const k = ENEMIES[e.k];
      if (e.k === EK.chain || e.k === EK.king || e.k === EK.heart) continue;
      // light burns shadows: bright color, a bit of color, and everyone's lanterns
      const lv = this.light.at(e.x, e.z);
      let burn = lv >= 200 ? 12 : lv >= 140 ? 4 : 0;
      for (const p of alive) if (Math.abs(p.x - e.x) < 5 && Math.abs(p.z - e.z) < 5 && Math.hypot(p.x - e.x, p.z - e.z) < 5) { burn += 5; break; }
      if (burn) {
        e.burn += burn * dt;
        if (e.burn >= 6) { const b = Math.floor(e.burn); e.burn -= b; this.hurt(e, b, null); if (e.hp <= 0) continue; }
      } else e.burn = Math.max(0, e.burn - dt);
      // who to go after
      let target: P | null = null, td = Infinity;
      if (e.tauntUntil > this.t) { const tp = this.ps.get(e.tauntBy); if (tp && !tp.down) { target = tp; td = Math.hypot(tp.x - e.x, tp.z - e.z); } }
      if (!target) {
        const sight = e.camp >= HEART_CAMP ? 26 : this.w.night ? 24 : 18;
        for (const p of alive) {
          const d = Math.hypot(p.x - e.x, p.z - e.z);
          if (d < sight && d < td) { td = d; target = p; }
        }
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
      } else {
        // home: a heart's shadows stay near it, wanderers wander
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

  private turretTick(dt: number) {
    this.turrets = this.turrets.filter((t) => t.until > this.t);
    for (const t of this.turrets) {
      t.cd -= dt;
      if (t.cd > 0) continue;
      let best: E | null = null, bd = 26;
      for (const e of this.es) {
        if (e.k === EK.king) continue;
        const d = Math.hypot(e.x - t.x, e.z - t.z);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) continue;
      const owner = this.ps.get(t.owner);
      const x = t.x, y = t.y + 1, z = t.z;
      const ty = best.y + ENEMIES[best.k].size, dd = Math.hypot(best.x - x, ty - y, best.z - z) || 1, sp = 55;
      this.pr.push({ kind: PK.spark, x, y, z, vx: ((best.x - x) / dd) * sp, vy: ((ty - y) / dd) * sp, vz: ((best.z - z) / dd) * sp, owner: -9, dmg: 9 * (owner ? this.power(owner) : 1), splash: 0, slow: 0, life: 1.2, grav: 0 });
      t.cd = 0.4;
    }
  }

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
        if (this.t - p.downAt > RESPAWN_SECS) {
          const s = this.respawnSpot(p);
          p.x = s.x; p.y = s.y; p.z = s.z;
          this.reviveNow(p);
          p.hp = p.max;
          p.paintX = p.x; p.paintZ = p.z;
          this.send(p.id, { t: 'tp', x: s.x, y: s.y, z: s.z });
          this.sendMe(p);
        }
        continue;
      }
      // healing out of a fight: quick, and quicker in the color
      if (this.t > p.regenAt && p.hp < p.max) {
        const bright = this.light.at(p.x, p.z) >= 200;
        p.hp = Math.min(p.max, p.hp + Math.max(1, Math.round(p.max * (bright ? 0.06 : 0.03))));
        p.regenAt = this.t + 1;
        this.sendMe(p);
      }
      // your lantern paints the ground as you go (wider when you glide)
      if (w.quest >= 1 && Math.hypot(p.x - p.paintX, p.z - p.paintZ) > 1.6) {
        p.paintX = p.x; p.paintZ = p.z;
        if (!this.smothered(p.x, p.z)) this.paint(p.x, p.z, p.mode === M.glide ? TRAIL_R * 1.6 : TRAIL_R, TRAIL);
        else if (this.t > this.toldSmother) { this.toldSmother = this.t + 20; this.msg('The color won\'t stick here. A Gloom Heart is close by.', undefined, p.id); }
      }
      // the crater
      if (w.quest === 4 && w.shrines === 7 && Math.hypot(p.x - CRATER.x, p.z - CRATER.z) < CRATER.inner + 2) this.startBoss();
    }
  }

  tick(dt: number) {
    this.t += dt;
    this.w.time = this.t;
    this.heartTick();
    this.clockTick();
    this.wanderTick();
    this.playerTick();
    this.enemyTick(dt);
    this.projTick(dt);
    this.turretTick(dt);
    this.markTick();
    this.bossTick();
    this.es = this.es.filter((e) => e.hp > 0);
    this.litT -= dt;
    if (this.ops.length && this.litT <= 0) { this.litT = 0.2; this.all({ t: 'lit', ops: this.ops }); this.ops = []; }
    this.stateT -= dt;
    if (this.dirty || this.stateT <= 0) { this.dirty = false; this.stateT = 1; this.all({ t: 'state', ...this.w, lamps: [...this.w.lamps], hearts: [...this.w.hearts], boss: { ...this.w.boss, chains: [...this.w.boss.chains] } }); }
  }

  snapshot(): ToFriend {
    const ps: number[] = [], es: number[] = [], pr: number[] = [], ts: number[] = [];
    for (const p of this.ps.values()) {
      const flags = (p.wallUntil > this.t ? 4 : 0) | (p.howlUntil > this.t ? 8 : 0);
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
  debug() { return { es: this.es.length, pr: this.pr.length, ps: [...this.ps.values()], hearts: this.es.filter((e) => e.k === EK.heart).map((e) => ({ id: e.id, i: e.camp - HEART_CAMP, hp: e.hp })) }; }
  hurtForTest(id: number, dmg: number) { const e = this.es.find((q) => q.id === id); const by = this.ps.values().next().value ?? null; if (e) this.hurt(e, dmg, by); }
  forcePos(id: number, x: number, z: number, y?: number) { const p = this.ps.get(id); if (p) { p.x = x; p.z = z; p.y = y ?? groundAt(x, z); } }
}

// Emberwake's host: the real game runs here (on the host's device, or headless in the check script). Friends send
// where they are and what they do; the host paints the color back into the world behind everyone's lanterns, runs
// the Ember Lamps, the Gloom Hearts, the Umbral Legion, the quests, the shrines and the Umbral King, and sends
// everyone snapshots. There's no clock: the world waits for you.
import {
  BEASTS, DAY_SECS, EK, ELITES, ENEMIES, dawnDmg, dawnHp, dawnXp, isBeast, isFixed, HEART_R, NIGHT_SECS, LAMP_R, MAX_PLAYERS, RESPAWN_SECS, ROLES, TRAIL_R, enemyHpScale, levelDmg, levelHp, xpFor,
} from './data';
import { BRIGHT, LightMap, TRAIL } from './light';
import { GIFT, TL, atkCd, cleanTree, spCd, type Tree } from './skills';
import {
  CHAIN_SPOTS, CRATER, HEARTH, HEARTS, LAIRS, LAMPS, M, NPCS, SHRINES, SIZE, SMOTHER_R, VILLAGE,
  RING_R, groundAt, inCrater, ringTrail, walkToward, wanderSpot,
} from './world';

export { MAX_PLAYERS };

export interface Save { role: number; lv: number; xp: number; tree?: Tree }
export interface WorldSave { quest: number; shrines: number; lamps: number[]; hearts: number[]; light: string; beasts?: number[]; gifts?: number; dawn?: number }

export type ToHost =
  | { t: 'hi'; name: string; look: unknown; save: Save }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; mode: number }
  | { t: 'atk'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'sp'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'use'; what: 'talk' | 'shrine' | 'lamp' | 'revive' | 'role' | 'event' | 'fire' | 'dawn'; i: number }
  | { t: 'tree'; tree: Tree };

/** Something extra to find out in the world. It waits for you: nothing here runs out. */
export interface WorldEvent {
  kind: 'star' | 'light' | 'rings'; x: number; y: number; z: number;
  /** star: guards left. rings: rings flown through. */
  n: number;
  /** light: who is carrying it (-1 when nobody is). */
  by: number;
  /** rings: x, y, z of each one. */
  path: number[];
}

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
  /** 1 for each great beast still under the shadow, and the gifts the freed ones gave (bits, see GIFT). */
  beasts: number[]; gifts: number;
  /** How many New Dawns there have been. Each one makes the Legion stronger. */
  dawn: number;
  ev: WorldEvent | null;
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

export const PS = 13, ES = 10, PRS = 6, TS = 3;

interface P {
  id: number; name: string; look: unknown; role: number; lv: number; xp: number;
  x: number; y: number; z: number; yaw: number; mode: number;
  hp: number; max: number; down: boolean; downAt: number; swing: number; cdAtk: number; cdSp: number;
  wallUntil: number; howlUntil: number; revive: number; reviveAt: number; regenAt: number; paintX: number; paintZ: number;
  tree: Tree; hits: number; secondAt: number; encoreUntil: number; fire: number;
}
interface E {
  id: number; k: number; x: number; y: number; z: number; yaw: number; hp: number; max: number; cd: number; atk: number;
  slowUntil: number; rootUntil: number; camp: number; hx: number; hz: number; tauntBy: number; tauntUntil: number; burn: number;
  elite: number; fireUntil: number; fireDps: number; fireBy: number;
  /** The great beasts: awake or not, what they're doing, when that ends, and where they're headed. */
  awake: boolean; st: string; bt: number; step: number; dx: number; dz: number; sx: number; sz: number; hitIds: Set<number>;
}
interface Pr { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: number; dmg: number; splash: number; slow: number; life: number; grav: number }
interface Breath { x: number; z: number; dx: number; dz: number; at: number; step: number; by: number }
interface Turret { owner: number; frost: boolean; x: number; y: number; z: number; until: number; cd: number }
interface Mark { x: number; z: number; at: number; r: number; dmg: number; kind: 'shard' | 'wave' | 'slam' }

// projectile kinds (also what the picture draws)
export const PK = { arrow: 0, orb: 1, note: 2, bolt: 3, thorn: 4, dark: 5, ballista: 6, shard: 7, spark: 8, feather: 9, frost: 10 } as const;
const ROLE_PK = [PK.arrow, PK.arrow, PK.orb, PK.note, PK.bolt, PK.arrow, PK.thorn, PK.arrow];
/** Camps: wanderers are -2, the King's fight is -1, a Gloom Heart's shadows are HEART_CAMP + its number. */
const HEART_CAMP = 100;
const STAR_CAMP = -3, BEAST_CAMP = -4;
const BREATH_LEN = 64;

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
  private breaths: Breath[] = [];
  private evAt = 40;
  private evLast = '';
  private carryT = 0;
  private bursting = false;

  constructor(save?: Partial<WorldSave>) {
    const s = save ?? {};
    const quest = Math.max(0, Math.min(s.quest ?? 0, 6));
    this.w = {
      quest: quest === 5 ? 4 : quest, shrines: (s.shrines ?? 0) & 7,
      lamps: LAMPS.map((_, i) => (s.lamps?.[i] ? 1 : 0)), hearts: HEARTS.map((_, i) => (s.hearts && s.hearts[i] === 0 ? 0 : 1)),
      boss: { on: false, chains: [], max: 0 }, time: 0, night: false, endAt: DAY_SECS, nights: 0,
      beasts: BEASTS.map((_, i) => (s.beasts && s.beasts[i] === 0 ? 0 : 1)), gifts: (s.gifts ?? 0) & 7, dawn: Math.max(0, Math.min(99, Math.floor(s.dawn ?? 0) || 0)), ev: null,
    };
    if (s.light) this.light.load(s.light);
    this.dressWorld();
  }

  /** Puts everything where the world's state says: the color that's back, the Gloom Hearts and the sleeping beasts. */
  private dressWorld() {
    const quest = this.w.quest;
    // Emberhollow never lost its color, and whatever you lit stays lit
    this.paint(VILLAGE.x, VILLAGE.z, 50, BRIGHT);
    LAMPS.forEach((l, i) => { if (this.w.lamps[i]) this.paint(l.x, l.z, LAMP_R, BRIGHT); });
    SHRINES.forEach((sh, i) => { if (this.w.shrines & (1 << i)) this.paint(sh.x, sh.z, 44, BRIGHT); });
    HEARTS.forEach((h, i) => {
      if (!this.w.hearts[i]) { this.paint(h.x, h.z, HEART_R, BRIGHT); return; }
      const e = this.spawn(EK.heart, h.x, h.z, HEART_CAMP + i);
      e.yaw = i;
    });
    BEASTS.forEach((b, i) => {
      if (!this.w.beasts[i]) { this.paint(LAIRS[i].x, LAIRS[i].z, 30, BRIGHT); return; }
      const e = this.spawn(b.k, LAIRS[i].x, LAIRS[i].z, BEAST_CAMP);
      e.yaw = i * 2;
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
    return { quest: w.quest, shrines: w.shrines, lamps: [...w.lamps], hearts: [...w.hearts], light: this.light.toString(), beasts: [...w.beasts], gifts: w.gifts, dawn: w.dawn };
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

  private paint(x: number, z: number, r: number, level: number): boolean {
    const qx = Math.round(x * 2), qz = Math.round(z * 2), qr = Math.round(r * 2);
    if (this.light.paint(qx / 2, qz / 2, qr / 2, level)) { this.ops.push(qx, qz, qr, level); return true; }
    return false;
  }

  // ---------- people ----------
  join(name: string, look: unknown, save: Save): number {
    const id = this.nextId++;
    const role = ROLES[save.role] ? save.role : 0;
    const lv = Math.max(1, Math.min(50, Math.floor(save.lv) || 1));
    const tree = cleanTree(save.tree, lv);
    const max = levelHp(ROLES[role], lv) + 20 * tree.t[TL.heart];
    const spot = this.spawnSpot();
    const p: P = {
      id, name: String(name).slice(0, 16) || 'Lightbearer', look, role, lv, xp: Math.max(0, Math.floor(save.xp) || 0),
      x: spot.x, y: spot.y, z: spot.z, yaw: Math.PI, mode: 0, hp: max, max, down: false, downAt: 0, swing: 0, cdAtk: 0, cdSp: 0,
      wallUntil: 0, howlUntil: 0, revive: 0, reviveAt: 0, regenAt: 0, paintX: spot.x, paintZ: spot.z,
      tree, hits: 0, secondAt: 0, encoreUntil: 0, fire: 0,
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
    if (this.w.ev?.by === id) { this.w.ev.by = -1; this.w.ev.x = p.x; this.w.ev.y = p.y; this.w.ev.z = p.z; }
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
      case 'tree':
        p.tree = cleanTree(m.tree, p.lv);
        p.max = this.maxHp(p);
        p.hp = Math.min(p.hp, p.max);
        this.sendMe(p);
        break;
    }
  }

  // ---------- fighting ----------
  private power(p: P) {
    return levelDmg(p.lv) * (1 + 0.1 * p.tree.t[TL.might]) * (p.howlUntil > this.t ? 1.5 : 1) * (p.encoreUntil > this.t ? 1.3 : 1);
  }
  private maxHp(p: P) { return levelHp(ROLES[p.role], p.lv) + 20 * p.tree.t[TL.heart]; }
  private path(p: P) { return p.tree.p[p.role]; }
  /** Fills the lantern's Dragonfire (0 to 100). */
  private stoke(p: P, n: number) { if (!p.down) p.fire = Math.min(100, p.fire + n); }

  private attack(p: P, m: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }) {
    const role = ROLES[p.role];
    if (p.down || this.t < p.cdAtk - 0.05) return;
    p.cdAtk = this.t + atkCd(p.role, p.tree);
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
    p.cdSp = this.t + spCd(p.role, p.tree);
    const path = this.path(p);
    const pow = this.power(p);
    switch (role.special) {
      case 'wall':
        p.wallUntil = this.t + 5;
        for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < 14 && !isFixed(e.k)) { e.tauntBy = p.id; e.tauntUntil = this.t + 5; }
        if (path === 1) for (const q of this.ps.values()) if (Math.hypot(q.x - p.x, q.z - p.z) < 10) q.wallUntil = this.t + 5;
        if (path === 2) {
          for (const e of this.near(p.x, p.z, 6.5)) { e.rootUntil = this.t + 1.8; this.hurt(e, role.dmg * 2.4 * pow, p); }
          this.fx('nova', p.x, p.y + 0.4, p.z, 6.5);
        }
        this.fx('wall', p.x, p.y, p.z, 14, p.id);
        break;
      case 'volley':
        if (path === 2) {
          const l = Math.hypot(m.dx, m.dz) || 1, fx = m.dx / l, fz = m.dz / l;
          for (const e of [...this.es]) {
            const rx = e.x - p.x, rz = e.z - p.z, along = rx * fx + rz * fz;
            if (along > 0 && along < 45 && Math.abs(rx * fz - rz * fx) < 1.6 + ENEMIES[e.k].size * 0.5) this.hurt(e, role.dmg * 5.5 * pow, p);
          }
          this.fx('lance', p.x, p.y + 1.3, p.z, 45, 0, [fx, fz]);
          break;
        }
        for (let i = path === 1 ? -6 : -3; i <= (path === 1 ? 6 : 3); i++) this.shoot(p, m, role.dmg * pow, PK.arrow, i * 0.11);
        break;
      case 'nova':
        if (path === 2) {
          const seen = this.near(p.x, p.z, 28).filter((e) => e.k !== EK.king && e.awake).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 5);
          for (const e of seen) {
            this.fx('star', e.x, e.y, e.z, 3);
            for (const o of this.near(e.x, e.z, 3)) this.hurt(o, role.dmg * 2.6 * pow, p);
          }
          if (seen.length) break;
        }
        for (const e of this.near(p.x, p.z, path === 1 ? 11.5 : 7.5)) this.hurt(e, role.dmg * 3.2 * pow, p);
        this.fx('nova', p.x, p.y + 1, p.z, path === 1 ? 11.5 : 7.5);
        break;
      case 'song':
        for (const q of this.ps.values()) {
          if (Math.hypot(q.x - p.x, q.z - p.z) > 11) continue;
          if (q.down) this.reviveNow(q);
          else q.hp = Math.min(q.max, q.hp + Math.round(q.max * 0.4));
          if (path === 1) q.encoreUntil = this.t + 6;
          this.sendMe(q);
        }
        if (path === 2) for (const e of this.near(p.x, p.z, 12)) { e.slowUntil = this.t + 6; this.hurt(e, role.dmg * 2.2 * pow, p); }
        this.fx('song', p.x, p.y + 1, p.z, 11);
        break;
      case 'turret': {
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), x = p.x + fx * 1.6, z = p.z + fz * 1.6;
        const put = (tx: number, tz: number) => this.turrets.push({ owner: p.id, frost: path === 1, x: tx, y: groundAt(tx, tz), z: tz, until: this.t + (path === 1 ? 28 : 18), cd: 0 });
        put(x, z);
        if (path === 2) put(x + fz * 1.6, z - fx * 1.6);
        while (this.turrets.filter((t) => t.owner === p.id).length > (path === 2 ? 4 : 2)) this.turrets.splice(this.turrets.findIndex((t) => t.owner === p.id), 1);
        break;
      }
      case 'dash': {
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
        for (const e of this.es) {
          const rx = e.x - p.x, rz = e.z - p.z, along = rx * fx + rz * fz, across = Math.abs(rx * fz - rz * fx);
          if (along > -1 && along < 10 && across < 2 + ENEMIES[e.k].size * 0.5) this.hurt(e, role.dmg * 3 * pow, p);
        }
        if (path === 2) {
          for (let d = 0; d <= 10; d += 2.5) if (!this.smothered(p.x + fx * d, p.z + fz * d)) this.paint(p.x + fx * d, p.z + fz * d, 5, BRIGHT);
          p.hp = Math.min(p.max, p.hp + Math.round(p.max * 0.15)); this.sendMe(p);
        }
        this.fx('dash', p.x, p.y + 1, p.z, 10, 0, [fx, fz]);
        break;
      }
      case 'roots':
        for (const e of this.es) if (Math.hypot(e.x - p.x, e.z - p.z) < 9.5 + (e.k === EK.heart ? 2 : 0)) { e.rootUntil = this.t + (path === 1 ? 5.5 : 3.2); this.hurt(e, role.dmg * (path === 1 ? 2.8 : 1) * pow, p); }
        if (path === 2) for (const q of this.ps.values()) if (!q.down && Math.hypot(q.x - p.x, q.z - p.z) < 11) { q.hp = Math.min(q.max, q.hp + Math.round(q.max * 0.3)); this.sendMe(q); }
        this.fx('roots', p.x, p.y, p.z, 9.5);
        break;
      case 'howl':
        for (const q of this.ps.values()) if (Math.hypot(q.x - p.x, q.z - p.z) < 12) {
          q.howlUntil = this.t + (path === 1 ? 12 : 8);
          if (path === 1 && !q.down) { q.hp = Math.min(q.max, q.hp + Math.round(q.max * 0.2)); this.sendMe(q); }
        }
        if (path === 2) for (const e of this.near(p.x, p.z, 11)) { e.rootUntil = this.t + 2.2; this.hurt(e, role.dmg * 2 * pow, p); }
        this.fx('howl', p.x, p.y + 1.5, p.z, 12);
        break;
    }
  }

  /** Everything of the Legion's within r (a copy, so things can fall while you go through it). */
  private near(x: number, z: number, r: number) { return this.es.filter((e) => e.hp > 0 && Math.hypot(e.x - x, e.z - z) < r + ENEMIES[e.k].size * 0.3); }

  // ---------- Dragonfire ----------
  /** A dragon made of flame leaps out of your lantern: it paints a wide road of color and burns what's in the way. */
  private dragonfire(p: P) {
    if (p.down || p.fire < 100) return;
    p.fire = 0;
    const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
    this.breaths.push({ x: p.x, z: p.z, dx, dz, at: this.t + 0.5, step: 0, by: p.id });
    this.fx('dragon', p.x, p.y, p.z, BREATH_LEN, p.id, [dx, dz]);
  }

  private breathTick() {
    this.breaths = this.breaths.filter((b) => {
      while (this.t >= b.at && b.step * 6 < BREATH_LEN) {
        const d = 3 + b.step * 6, x = b.x + b.dx * d, z = b.z + b.dz * d;
        b.step++; b.at += 0.12;
        const by = this.ps.get(b.by) ?? null;
        for (const e of this.near(x, z, 6.5)) {
          if (e.k === EK.king || e.hitIds.has(-b.by - 1)) continue;
          e.hitIds.add(-b.by - 1);
          this.hurt(e, (e.k === EK.heart ? 260 : 130) * (by ? this.power(by) : 1), by);
        }
        if (Math.abs(x) < SIZE && Math.abs(z) < SIZE && !this.smothered(x, z)) this.paint(x, z, 9, BRIGHT);
      }
      if (b.step * 6 < BREATH_LEN) return true;
      for (const e of this.es) e.hitIds.delete(-b.by - 1);
      return false;
    });
  }

  private hurt(e: E, dmg: number, by: P | null) {
    if (e.hp <= 0) return;
    if (e.k === EK.king) {
      if (by && this.t > this.toldKing) { this.toldKing = this.t + 8; this.msg('He doesn\'t flinch. Break the glowing Moon Chains!'); }
      return;
    }
    if (isBeast(e.k)) { if (!e.awake) this.wakeBeast(e); if (e.st === 'dizzy') dmg *= 1.6; }
    if (e.elite === 4 && this.light.at(e.x, e.z) < 140) dmg *= 0.5;
    if (by && !this.bursting) {
      const tr = by.tree.t;
      if (tr[TL.ember]) { e.fireUntil = this.t + 4; e.fireDps = 5 * tr[TL.ember] * levelDmg(by.lv); e.fireBy = by.id; }
      if (tr[TL.burst] && ++by.hits % 5 === 0) {
        this.bursting = true;
        for (const o of this.near(e.x, e.z, 4)) if (o !== e) this.hurt(o, 14 * tr[TL.burst] * this.power(by), by);
        this.bursting = false;
        this.fx('burst', e.x, e.y + 1, e.z, 4);
      }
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
      const xp = k.xp * dawnXp(this.w.dawn) * (e.elite ? 3 : 1);
      this.giveXp(p, Math.round(p === by ? xp : xp * 0.6));
      this.stoke(p, isBeast(e.k) ? 100 : e.elite ? 25 : p === by ? 7 : 4);
    }
    if (e.elite === 3) for (let i = 0; i < 3; i++) this.spawn(EK.hound, e.x + (i - 1) * 1.2, e.z + 1, e.camp);
    if (isBeast(e.k)) this.freeBeast(e, by);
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
      p.max = this.maxHp(p);
      p.hp = p.max;
      this.msg(`⭐ ${p.name} reached level ${p.lv}! A new spark for the Flame Tree.`);
      this.fx('level', p.x, p.y + 1, p.z);
      this.roster();
    }
    this.sendMe(p);
  }

  private hurtPlayer(p: P, dmg: number) {
    if (p.down) return;
    const d = Math.round(dmg * dawnDmg(this.w.dawn) * (p.wallUntil > this.t ? 0.5 : 1));
    p.hp -= d;
    p.regenAt = this.t + 5;
    this.fx('hurt', p.x, p.y + 1.2, p.z, d, p.id);
    if (p.hp <= 0 && p.tree.t[TL.second] && this.t > p.secondAt) {
      p.secondAt = this.t + 90;
      p.hp = Math.round(p.max * 0.35);
      p.wallUntil = Math.max(p.wallUntil, this.t + 2);
      this.fx('revive', p.x, p.y + 1, p.z);
      this.msg('🕯️ Your last candle flares! Ready again in 90 seconds.', undefined, p.id);
    }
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
        const kindle = p.tree.t[TL.kindle];
        this.paint(l.x, l.z, LAMP_R + 6 * kindle, BRIGHT);
        if (kindle) for (const q of this.ps.values()) if (!q.down && Math.hypot(q.x - l.x, q.z - l.z) < 14) { q.hp = Math.min(q.max, q.hp + Math.round(q.max * 0.25 * kindle)); this.sendMe(q); }
        this.stoke(p, 25);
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
      case 'fire': this.dragonfire(p); break;
      case 'event': this.takeEvent(p); break;
      case 'dawn':
        // only whoever started the world can turn it over
        if (w.quest === 6 && p.id === 0 && !w.boss.on) this.newDawn();
        break;
      case 'role': {
        if (!ROLES[i] || p.role === i) return;
        p.role = i; p.max = this.maxHp(p); p.hp = Math.min(p.hp, p.max); p.cdSp = 0;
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
    const max = Math.round(ENEMIES[EK.chain].hp * sc * dawnHp(w.dawn));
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
    // he fights harder with every chain that breaks
    const broken = w.boss.chains.filter((h) => h <= 0).length;
    const step = this.bossStep++ % (broken >= 2 ? 5 : broken ? 4 : 3);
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
    } else if (step === 3) {
      // a spiral of moon shards winds out from the middle
      const turn = Math.random() * Math.PI * 2, dir = Math.random() < 0.5 ? 1 : -1;
      for (let k = 0; k < 26; k++) {
        const a = turn + dir * k * 0.55, d = 5 + k * 0.85, x = CRATER.x + Math.sin(a) * d, z = CRATER.z + Math.cos(a) * d, at = 1.2 + k * 0.09;
        this.marks.push({ x, z, at: this.t + at, r: 2.6, dmg: 24, kind: 'shard' });
        this.fx('mark', x, groundAt(x, z), z, 2.6, Math.round(at * 10));
      }
      if (king) king.atk++;
      this.bossT = this.t + 5.5;
    } else if (step === 4) {
      // two waves, one after the other
      for (const [r, at] of [[12, 1.6], [21, 2.6]]) { this.marks.push({ x: CRATER.x, z: CRATER.z, at: this.t + at, r, dmg: 24, kind: 'wave' }); this.fx('mark', CRATER.x, CRATER.floor, CRATER.z, r, Math.round(at * 10)); }
      this.msg('Two waves! Jump, then jump again.');
      if (king) king.atk++;
      this.bossT = this.t + 5;
    } else {
      const n = Math.min(3 + this.scale(), 8);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        this.spawn(k % 3 === 2 ? EK.wisp : broken && k % 3 === 1 ? EK.moth : EK.shade, CRATER.x + Math.sin(a) * 10, CRATER.z + Math.cos(a) * 10, -1);
      }
      this.bossT = this.t + 5;
    }
  }

  // ---------- the Legion ----------
  /** Which shadow comes next: hounds, moths and menders join in as the story goes on. */
  private pick(brute = 0.05) {
    const far = this.w.quest + this.w.dawn * 3, r = Math.random();
    if (r < brute) return EK.brute;
    if (far >= 3 && r < brute + 0.09) return EK.mender;
    if (far >= 2 && r < brute + 0.25) return EK.moth;
    if (r < brute + 0.45) return EK.wisp;
    return EK.shade;
  }
  private eliteRoll() {
    if (this.w.quest < 2) return 0;
    return Math.random() < 0.05 + 0.03 * this.countShrines() + 0.08 * Math.min(4, this.w.dawn) ? 1 + Math.floor(Math.random() * 4) : 0;
  }

  private spawn(k: number, x: number, z: number, camp: number, elite = 0): E {
    const sc = k === EK.king || k === EK.chain ? 1 : enemyHpScale(this.scale()) * (1 + this.countShrines() * 0.1) * dawnHp(this.w.dawn);
    const max = Math.round(ENEMIES[k].hp * sc * ELITES[elite].hp);
    const e: E = { id: this.nextE++, k, x, y: groundAt(x, z), z, yaw: 0, hp: max, max, cd: 1 + Math.random(), atk: 0, slowUntil: 0, rootUntil: 0, camp, hx: x, hz: z, tauntBy: -1, tauntUntil: 0, burn: 0,
      elite, fireUntil: 0, fireDps: 0, fireBy: -1, awake: !isBeast(k), st: 'idle', bt: 0, step: 0, dx: 0, dz: 0, sx: 0, sz: 0, hitIds: new Set() };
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
        this.spawn(this.pick(i === 2 && k === 0 ? 0.4 : 0.02), h.x + Math.sin(a) * 5, h.z + Math.cos(a) * 5, HEART_CAMP + i, this.eliteRoll());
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
      const n = 1 + Math.floor(Math.random() * 3), pack = this.w.quest >= 2 && Math.random() < 0.25, elite = this.eliteRoll();
      for (let j = 0; j < (pack ? 4 : n); j++) this.spawn(pack ? EK.hound : this.pick(), x + j * 2, z + j, -2, j ? 0 : elite);
      return;
    }
  }

  private enemyTick(dt: number) {
    const alive = [...this.ps.values()].filter((p) => !p.down);
    for (const e of this.es) {
      const k = ENEMIES[e.k];
      if (isFixed(e.k)) continue;
      if (isBeast(e.k)) { this.beastTick(e, dt, alive); continue; }
      // light burns shadows: bright color, a bit of color, and everyone's lanterns
      const lv = this.light.at(e.x, e.z);
      let burn = lv >= 200 ? 12 : lv >= 140 ? 4 : 0;
      for (const p of alive) if (Math.abs(p.x - e.x) < 5 && Math.abs(p.z - e.z) < 5 && Math.hypot(p.x - e.x, p.z - e.z) < 5) { burn += 5; break; }
      if (e.fireUntil > this.t) burn += e.fireDps;
      if (burn) {
        e.burn += burn * dt;
        if (e.burn >= 6) { const b = Math.floor(e.burn); e.burn -= b; this.bursting = true; this.hurt(e, b, e.fireUntil > this.t ? this.ps.get(e.fireBy) ?? null : null); this.bursting = false; if (e.hp <= 0) continue; }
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
      const mul = e.elite === 2 ? 1.6 : 1;
      const speed = k.speed * (e.elite === 1 ? 1.45 : 1) * (e.slowUntil > this.t ? 0.45 : 1) * (e.rootUntil > this.t ? 0 : 1);
      if (target) {
        e.yaw = Math.atan2(target.x - e.x, target.z - e.z);
        const dy = Math.abs(target.y - e.y);
        if (e.k === EK.mender) this.menderTick(e, target, td, speed, dt);
        else if (e.k === EK.moth) this.mothTick(e, target, td, speed, dt, k.dmg * mul);
        else if (k.ranged) {
          if (td > k.reach * 0.75) walkToward(e, target.x, target.z, speed, dt);
          else if (td < 6) walkToward(e, e.x - Math.sin(e.yaw) * 3, e.z - Math.cos(e.yaw) * 3, speed * 0.7, dt);
          if (td < k.reach && e.cd <= 0) {
            e.cd = k.cd; e.atk++;
            const ox = e.x, oy = e.y + 1.3, oz = e.z, ty = target.y + 1;
            const dd = Math.hypot(target.x - ox, ty - oy, target.z - oz) || 1, sp = 17;
            this.pr.push({ kind: PK.dark, x: ox, y: oy, z: oz, vx: ((target.x - ox) / dd) * sp, vy: ((ty - oy) / dd) * sp, vz: ((target.z - oz) / dd) * sp, owner: -1, dmg: k.dmg * mul, splash: 0, slow: 0, life: 2.5, grav: 0 });
          }
        } else {
          if (td > k.reach * 0.8) walkToward(e, target.x, target.z, speed, dt);
          if (td < k.reach + 0.4 && dy < 2.2 && e.cd <= 0) {
            e.cd = k.cd; e.atk++;
            if (e.k === EK.brute) { for (const p of alive) if (Math.hypot(p.x - e.x, p.z - e.z) < 3.4) this.hurtPlayer(p, k.dmg * mul); this.fx('slam', e.x, e.y, e.z, 3.4); }
            else this.hurtPlayer(target, k.dmg * mul);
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
        if (o === e || isFixed(o.k) || isBeast(o.k)) continue;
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

  /** Menders keep behind the others and heal them. Get them first! */
  private menderTick(e: E, target: P, td: number, speed: number, dt: number) {
    if (td < 11) walkToward(e, e.x - Math.sin(e.yaw) * 3, e.z - Math.cos(e.yaw) * 3, speed, dt);
    else if (td > 15) walkToward(e, target.x, target.z, speed, dt);
    if (e.cd > 0) return;
    e.cd = ENEMIES[e.k].cd;
    let any = false;
    for (const o of this.near(e.x, e.z, 11)) {
      if (o === e || isFixed(o.k) || isBeast(o.k) || o.hp >= o.max) continue;
      o.hp = Math.min(o.max, o.hp + Math.round(o.max * 0.3));
      any = true;
    }
    if (any) { e.atk++; this.fx('mend', e.x, e.y + 1, e.z, 11); }
  }

  /** Dusk Moths flutter over walls and rivers, then swoop. */
  private mothTick(e: E, target: P, td: number, speed: number, dt: number, dmg: number) {
    const swoop = e.cd < 0.5 && td < 7, s = Math.min(Math.max(0, td - (swoop ? 0.8 : 3.5)), speed * (swoop ? 1.8 : 1) * dt);
    e.x += Math.sin(e.yaw) * s; e.z += Math.cos(e.yaw) * s;
    const want = swoop ? target.y + 0.7 : Math.max(groundAt(e.x, e.z), target.y) + 2.4;
    e.y += Math.max(-9 * dt, Math.min(9 * dt, want - e.y));
    if (e.cd <= 0 && td < 1.9 && Math.abs(e.y - target.y) < 2) { e.cd = ENEMIES[e.k].cd * (0.8 + Math.random() * 0.5); e.atk++; this.hurtPlayer(target, dmg); }
    else if (e.cd < -2) e.cd = 1;
  }

  // ---------- the three great beasts ----------
  private wakeBeast(e: E) {
    const b = BEASTS[e.k - EK.stag];
    e.awake = true; e.st = 'idle'; e.bt = this.t + 2;
    this.msg(b.tip, `${b.icon} ${b.name}`);
    this.fx('roar', e.x, e.y, e.z);
  }

  private freeBeast(e: E, by: P | null) {
    const i = e.k - EK.stag, b = BEASTS[i], w = this.w;
    w.beasts[i] = 0;
    w.gifts |= [GIFT.stag, GIFT.toad, GIFT.owl][i];
    this.paint(e.x, e.z, 30, BRIGHT);
    this.fx('freed', e.x, e.y, e.z, 30, i);
    this.msg(b.gift, `${b.icon} ${by?.name ?? 'Someone'} freed ${b.name.replace('The', 'the')}`);
    this.dirty = true;
  }

  private mark(kind: Mark['kind'], x: number, z: number, r: number, secs: number, dmg: number) {
    this.marks.push({ x, z, at: this.t + secs, r, dmg, kind });
    this.fx('mark', x, groundAt(x, z), z, r, Math.round(secs * 10));
  }

  private beastTick(e: E, dt: number, alive: P[]) {
    const k = ENEMIES[e.k], lair = LAIRS[e.k - EK.stag], rage = e.hp < e.max * 0.5;
    const near = alive.filter((p) => Math.hypot(p.x - lair.x, p.z - lair.z) < 62 && Math.hypot(p.x - e.x, p.z - e.z) < 55);
    if (!e.awake) { if (this.w.quest >= 1 && near.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < 12)) this.wakeBeast(e); return; }
    if (!near.length) {
      // everyone left: it goes home and back to sleep
      if (e.st !== 'home') { e.st = 'home'; e.bt = this.t + 8; }
      if (this.t > e.bt) { e.x = lair.x; e.z = lair.z; e.y = groundAt(e.x, e.z); e.hp = e.max; e.awake = false; }
      return;
    }
    if (e.st === 'home') { e.st = 'idle'; e.bt = this.t + 1; }
    let target = near[0], td = Infinity;
    for (const p of near) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < td) { td = d; target = p; } }
    const face = () => { e.yaw = Math.atan2(target.x - e.x, target.z - e.z); };
    const slow = e.slowUntil > this.t || e.rootUntil > this.t ? 0.6 : 1;
    if (e.st === 'dizzy') { if (this.t > e.bt) { e.st = 'idle'; e.bt = this.t + 0.6; } return; }

    if (e.k === EK.stag) {
      if (e.st === 'aim') {
        if (this.t > e.bt) { e.st = 'charge'; e.bt = this.t + 1; e.atk++; e.hitIds.clear(); this.fx('gallop', e.x, e.y, e.z); }
        return;
      }
      if (e.st === 'charge') {
        const s = 27 * dt, nx = e.x + e.dx * s, nz = e.z + e.dz * s, g = groundAt(nx, nz);
        if (g - e.y > 2.2 || Math.abs(nx) > SIZE - 6 || Math.abs(nz) > SIZE - 6) {
          e.st = 'dizzy'; e.bt = this.t + 4; this.fx('slam', e.x, e.y, e.z, 5); this.fx('dizzy', e.x, e.y + 5, e.z); this.msg('💫 It crashed! Hit it while it\'s dizzy!');
          return;
        }
        e.x = nx; e.z = nz; e.y = g;
        for (const p of near) if (!e.hitIds.has(p.id) && Math.hypot(p.x - e.x, p.z - e.z) < 3 && p.y - e.y < 3) { e.hitIds.add(p.id); this.hurtPlayer(p, k.dmg); }
        if (this.t > e.bt) { if (rage && e.step++ % 2 === 0) this.aimCharge(e, target); else { e.st = 'idle'; e.bt = this.t + 1.8; } }
        return;
      }
      face();
      if (td > 6) walkToward(e, target.x, target.z, k.speed * slow, dt);
      if (this.t > e.bt) {
        if (td < 9 && e.step++ % 3 === 0) { this.mark('wave', e.x, e.z, 10, 1.3, k.dmg * 0.8); e.atk++; e.bt = this.t + 2.6; } else this.aimCharge(e, target);
      }
    } else if (e.k === EK.toad) {
      if (e.st === 'leap') {
        const u = Math.min(1, 1 - (e.bt - this.t) / 1.25);
        e.x = e.sx + (e.dx - e.sx) * u; e.z = e.sz + (e.dz - e.sz) * u;
        e.y = groundAt(e.x, e.z) + Math.sin(u * Math.PI) * 9;
        if (u >= 1) {
          e.y = groundAt(e.x, e.z); e.atk++;
          this.spit(e, 8 + (rage ? 4 : 0), k.dmg * 0.4);
          if (rage && ++e.step % 3) this.leap(e, target, k.dmg);
          else { e.st = 'idle'; e.bt = this.t + 2.6; }
        }
        return;
      }
      face();
      if (td > 8) walkToward(e, target.x, target.z, k.speed * slow, dt);
      if (this.t > e.bt) this.leap(e, target, k.dmg);
    } else {
      if (e.st === 'dive') {
        const u = Math.min(1, 1 - (e.bt - this.t) / 1.2);
        if (u > 0.55) { const q = Math.min(1, dt * 14); e.x += (e.dx - e.x) * q; e.z += (e.dz - e.z) * q; e.y += (groundAt(e.dx, e.dz) - e.y) * q; }
        if (u >= 1) { e.x = e.dx; e.z = e.dz; e.y = groundAt(e.x, e.z); e.st = 'dizzy'; e.bt = this.t + (rage ? 3.6 : 5); this.fx('dizzy', e.x, e.y + 4.5, e.z); }
        return;
      }
      // flies a circle around you, throwing feathers
      face();
      if (e.st === 'idle') { e.st = 'fly'; e.bt = this.t + 7; e.cd = 1.2; if (rage) for (let i = 0; i < 2; i++) this.spawn(EK.moth, e.x + i * 2, e.z, BEAST_CAMP); }
      const a = Math.atan2(e.x - target.x, e.z - target.z) + (k.speed / 12) * slow * dt, r = td + (12 - td) * Math.min(1, dt * 1.5);
      e.x = target.x + Math.sin(a) * r; e.z = target.z + Math.cos(a) * r;
      e.y += (groundAt(e.x, e.z) + 7 - e.y) * Math.min(1, dt * 3);
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = rage ? 1.1 : 1.6; e.atk++;
        const oy = e.y + 1, dd = Math.hypot(target.x - e.x, target.y + 1 - oy, target.z - e.z) || 1, base = Math.atan2(target.x - e.x, target.z - e.z), flat = (Math.hypot(target.x - e.x, target.z - e.z) / dd) * 16;
        for (let i = -2; i <= 2; i++) this.pr.push({ kind: PK.feather, x: e.x, y: oy, z: e.z, vx: Math.sin(base + i * 0.2) * flat, vy: ((target.y + 1 - oy) / dd) * 16, vz: Math.cos(base + i * 0.2) * flat, owner: -1, dmg: k.dmg * 0.45, splash: 0, slow: 0, life: 2.5, grav: 0 });
      }
      if (this.t > e.bt) { e.st = 'dive'; e.bt = this.t + 1.2; e.dx = target.x; e.dz = target.z; this.mark('slam', e.dx, e.dz, 5, 1.2, k.dmg * 1.2); }
    }
  }

  private aimCharge(e: E, target: P) {
    const d = Math.hypot(target.x - e.x, target.z - e.z) || 1;
    e.dx = (target.x - e.x) / d; e.dz = (target.z - e.z) / d; e.yaw = Math.atan2(e.dx, e.dz);
    e.st = 'aim'; e.bt = this.t + 0.95;
    for (let i = 1; i <= 7; i++) { const x = e.x + e.dx * i * 3.8, z = e.z + e.dz * i * 3.8; this.fx('mark', x, groundAt(x, z), z, 2.4, 11); }
  }
  private leap(e: E, target: P, dmg: number) {
    e.st = 'leap'; e.bt = this.t + 1.25; e.sx = e.x; e.sz = e.z;
    e.yaw = Math.atan2(target.x - e.x, target.z - e.z);
    const d = Math.hypot(target.x - e.x, target.z - e.z) || 1, k = Math.min(1, 26 / d);
    e.dx = e.x + (target.x - e.x) * k; e.dz = e.z + (target.z - e.z) * k;
    this.mark('slam', e.dx, e.dz, 5.5, 1.25, dmg);
  }
  private spit(e: E, n: number, dmg: number) {
    const off = Math.random() * 6;
    for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; this.pr.push({ kind: PK.dark, x: e.x, y: e.y + 1.2, z: e.z, vx: Math.sin(a) * 12, vy: 3.5, vz: Math.cos(a) * 12, owner: -1, dmg, splash: 0, slow: 0, life: 2.2, grav: 6 }); }
  }

  // ---------- things to find ----------
  /** One extra thing at a time waits out in the world: a fallen star, a lost little light, or a trail of wind rings. */
  private eventTick() {
    const w = this.w;
    if (w.quest < 2 || w.boss.on || !this.ps.size) return;
    if (!w.ev) { if (this.t > this.evAt) this.newEvent(); return; }
    const ev = w.ev;
    if (ev.kind === 'star') {
      const n = this.es.filter((e) => e.camp === STAR_CAMP && e.hp > 0).length;
      if (n !== ev.n) { ev.n = n; this.dirty = true; if (!n) this.msg('The star is free. Go and catch it! ✨'); }
    } else if (ev.kind === 'light') {
      const p = this.ps.get(ev.by);
      if (!p) return;
      ev.x = p.x; ev.y = p.y; ev.z = p.z;
      if (p.down) { ev.by = -1; this.dirty = true; this.msg('The little light slipped away! It\'s waiting right there.'); return; }
      const home = LAMPS.some((l, i) => w.lamps[i] && Math.hypot(l.x - p.x, l.z - p.z) < 6) || Math.hypot(HEARTH.x - p.x, HEARTH.z - p.z) < 10
        || SHRINES.some((s, i) => w.shrines & (1 << i) && Math.hypot(s.x - p.x, s.z - p.z) < 7);
      if (home) { this.endEvent(`✨ ${p.name} brought a lost light home`, 'It dances around the flame. So bright!'); return; }
      if (this.t > this.carryT) {
        this.carryT = this.t + 9;
        const a = Math.random() * Math.PI * 2, x = p.x + Math.sin(a) * 20, z = p.z + Math.cos(a) * 20;
        if (this.light.at(x, z) < 120 && !inCrater(x, z)) for (let i = 0; i < 2; i++) this.spawn(EK.moth, x + i, z, -2);
      }
    } else {
      for (const p of this.ps.values()) {
        if (p.down || p.mode !== M.glide || ev.n * 3 >= ev.path.length) continue;
        const o = ev.n * 3;
        if (Math.hypot(p.x - ev.path[o], p.y + 1 - ev.path[o + 1], p.z - ev.path[o + 2]) > RING_R + 1) continue;
        this.fx('ring', ev.path[o], ev.path[o + 1], ev.path[o + 2], RING_R, p.id);
        ev.n++; this.dirty = true;
        this.giveXp(p, 15); this.stoke(p, 8);
        if (!this.smothered(p.x, p.z)) this.paint(p.x, p.z, 9, BRIGHT);
        if (ev.n * 3 >= ev.path.length) { this.endEvent(`🪂 ${p.name} flew the whole wind trail`, 'The wind itself is cheering.'); return; }
      }
    }
  }

  private newEvent() {
    const w = this.w, ps = [...this.ps.values()], p = ps[Math.floor(Math.random() * ps.length)];
    const kinds = (['star', 'light', 'rings'] as const).filter((k) => k !== this.evLast);
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    this.evLast = kind;
    this.evAt = this.t + 20;
    if (kind === 'rings') {
      const path = ringTrail(Math.random, p.x, p.z);
      if (!path.length) return;
      w.ev = { kind, x: path[0], y: path[1], z: path[2], n: 0, by: -1, path };
      this.msg('Climb up high, then glide through the glowing rings. Take your time.', '🪂 A wind trail');
    } else {
      let spot: [number, number] | null = null;
      for (let k = 0; k < 60 && !spot; k++) {
        const [x, z] = wanderSpot(Math.floor(Math.random() * 1e6)), d = Math.hypot(x - p.x, z - p.z);
        if (d < 45 || d > 150 || this.smothered(x, z) || LAIRS.some((l, i) => w.beasts[i] && Math.hypot(l.x - x, l.z - z) < 40)) continue;
        if (kind === 'light' && LAMPS.some((l, i) => w.lamps[i] && Math.hypot(l.x - x, l.z - z) < 40)) continue;
        spot = [x, z];
      }
      if (!spot) return;
      const [x, z] = spot;
      w.ev = { kind, x, y: groundAt(x, z), z, n: 0, by: -1, path: [] };
      if (kind === 'star') {
        const n = 3 + Math.min(4, this.scale());
        this.spawn(Math.random() < 0.5 ? EK.brute : EK.shade, x, z + 3, STAR_CAMP, 1 + Math.floor(Math.random() * 4));
        for (let i = 1; i < n; i++) { const a = (i / n) * Math.PI * 2; this.spawn(this.pick(0), x + Math.sin(a) * 4, z + Math.cos(a) * 4, STAR_CAMP); }
        w.ev.n = n;
        this.fx('comet', x, w.ev.y, z);
        this.msg('Shadows are gathering around it. Follow the ✨ on your compass.', '🌠 A star fell!');
      } else this.msg('Find it, then walk it home to any lit lamp. It makes your lantern extra bright.', '✨ A little light is lost');
    }
    this.dirty = true;
  }

  private takeEvent(p: P) {
    const ev = this.w.ev;
    if (!ev || ev.by >= 0 || Math.hypot(ev.x - p.x, ev.z - p.z) > 4.5) return;
    if (ev.kind === 'star') {
      if (ev.n > 0 && this.es.some((e) => e.camp === STAR_CAMP && e.hp > 0)) { this.msg('Its guards won\'t let it go. Beat them first!', undefined, p.id); return; }
      this.endEvent(`🌠 ${p.name} caught the fallen star`, 'Everyone\'s Dragonfire is full!');
    } else if (ev.kind === 'light') {
      ev.by = p.id; this.carryT = this.t + 6; this.dirty = true;
      this.fx('spark', p.x, p.y + 1.5, p.z);
      this.msg('The little light trusts you. Bring it to a lit lamp!', undefined, p.id);
    }
  }

  private endEvent(big: string, text: string) {
    const ev = this.w.ev!;
    if (!this.smothered(ev.x, ev.z)) this.paint(ev.x, ev.z, 26, BRIGHT);
    this.fx('lamp', ev.x, groundAt(ev.x, ev.z), ev.z, 26);
    this.msg(text, big);
    for (const p of this.ps.values()) { this.giveXp(p, Math.round(130 * dawnXp(this.w.dawn))); this.stoke(p, ev.kind === 'star' ? 100 : 60); }
    this.w.ev = null;
    this.evAt = this.t + 60 + Math.random() * 50;
    this.dirty = true;
  }

  // ---------- a New Dawn ----------
  /** The story again, stronger: the grey comes back, but you keep your level, your tree and the beasts' gifts. */
  private newDawn() {
    const w = this.w;
    w.dawn++;
    w.quest = 1; w.shrines = 0; w.lamps = LAMPS.map(() => 0); w.hearts = HEARTS.map(() => 1); w.beasts = BEASTS.map(() => 1); w.ev = null;
    w.boss = { on: false, chains: [], max: 0 };
    w.night = false; w.endAt = this.t + DAY_SECS;
    this.es = []; this.pr = []; this.marks = []; this.breaths = []; this.turrets = [];
    this.evAt = this.t + 40;
    this.heartAt = HEARTS.map(() => 0);
    this.light.v.fill(0); this.light.version++;
    this.dressWorld();
    this.all({ t: 'litall', b64: this.light.toString() });
    this.msg('The grey is back, and the Legion is stronger. So are you.', `🌅 New Dawn ${w.dawn}`);
    this.fx('dawn', 0, 0, 0);
    this.dirty = true;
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
        if (e.k === EK.king || !e.awake) continue;
        const d = Math.hypot(e.x - t.x, e.z - t.z);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) continue;
      const owner = this.ps.get(t.owner);
      const x = t.x, y = t.y + 1, z = t.z;
      const ty = best.y + ENEMIES[best.k].size, dd = Math.hypot(best.x - x, ty - y, best.z - z) || 1, sp = 55;
      this.pr.push({ kind: t.frost ? PK.frost : PK.spark, x, y, z, vx: ((best.x - x) / dd) * sp, vy: ((ty - y) / dd) * sp, vz: ((best.z - z) / dd) * sp, owner: -9, dmg: 9 * (owner ? this.power(owner) : 1), splash: 0, slow: t.frost ? 2.5 : 0, life: 1.2, grav: 0 });
      t.cd = 0.4;
    }
  }

  private markTick() {
    this.marks = this.marks.filter((m) => {
      if (this.t < m.at) return true;
      for (const p of this.ps.values()) {
        if (p.down) continue;
        const d = Math.hypot(p.x - m.x, p.z - m.z);
        if (m.kind !== 'wave' && d < m.r && p.y - groundAt(m.x, m.z) < 6) this.hurtPlayer(p, m.dmg);
        if (m.kind === 'wave' && d < m.r && p.y - groundAt(p.x, p.z) < 0.8) this.hurtPlayer(p, m.dmg);
      }
      this.fx(m.kind, m.x, groundAt(m.x, m.z), m.z, m.r);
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
        if (!this.smothered(p.x, p.z)) { if (this.paint(p.x, p.z, (p.mode === M.glide ? TRAIL_R * 1.6 : TRAIL_R) + 1.3 * p.tree.t[TL.lantern] + (this.w.ev?.by === p.id ? 4 : 0), TRAIL)) this.stoke(p, 0.7); }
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
    this.breathTick();
    this.eventTick();
    this.es = this.es.filter((e) => e.hp > 0);
    this.litT -= dt;
    if (this.ops.length && this.litT <= 0) { this.litT = 0.2; this.all({ t: 'lit', ops: this.ops }); this.ops = []; }
    this.stateT -= dt;
    if (this.dirty || this.stateT <= 0) { this.dirty = false; this.stateT = 1; this.all({ t: 'state', ...this.w, lamps: [...this.w.lamps], hearts: [...this.w.hearts], boss: { ...this.w.boss, chains: [...this.w.boss.chains] }, beasts: [...this.w.beasts], ev: this.w.ev && { ...this.w.ev } }); }
  }

  snapshot(): ToFriend {
    const ps: number[] = [], es: number[] = [], pr: number[] = [], ts: number[] = [];
    for (const p of this.ps.values()) {
      const flags = (p.wallUntil > this.t ? 4 : 0) | (p.howlUntil > this.t || p.encoreUntil > this.t ? 8 : 0) | (this.w.ev?.by === p.id ? 16 : 0);
      ps.push(p.id, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(p.yaw * 100), p.mode, p.hp, p.max, p.down ? 1 : 0, p.swing, p.role, flags, Math.floor(p.fire));
    }
    for (const e of this.es) {
      const flags = (e.slowUntil > this.t ? 1 : 0) | (e.rootUntil > this.t ? 2 : 0) | (e.burn > 0.5 || e.fireUntil > this.t ? 4 : 0) | (e.elite << 3) | (e.awake ? 0 : 64) | (e.st === 'dizzy' ? 128 : 0);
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

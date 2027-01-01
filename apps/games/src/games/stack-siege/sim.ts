// Castle Wars (first called Stack & Siege) battle physics: both castles are built out of planck.js boxes, weapons fire real
// projectiles, hits do damage by how hard they land, and a side loses when its king falls.
// No DOM here, so `npm run siege-check` can play whole battles headless.
import { advanced, modOn, perk, type Card } from '../../hub/mods/state';
import { Box, Circle, Edge, Vec2, World, type Body, type Contact } from 'planck';
import {
  GAP, KINGDOMS, PIECES, WEAPONS, isWeapon,
  type Design, type PieceKind, type WeaponKind,
} from './data';

/** The cards Advanced mode offers before every battle. They last until you leave the game. */
export const CARDS: Card[] = [
  { id: 'power', icon: '💥', name: 'Heavy shots', note: 'Your shots hit a third harder.', max: 5 },
  { id: 'load', icon: '⏱️', name: 'Fast crew', note: 'Your weapons load a fifth faster.', max: 4 },
  { id: 'armor', icon: '🧱', name: 'Tough walls', note: 'Your whole castle has 30% more health.', max: 5 },
  { id: 'volley', icon: '🔱', name: 'Volley', note: 'One more shot every time you fire.', max: 2 },
  { id: 'fix', icon: '🔨', name: 'Builders', note: 'Your castle slowly mends itself.', max: 3 },
  { id: 'spoils', icon: '🪙', name: 'Treasure hunt', note: 'Half as much battle gold again.', max: 4 },
  { id: 'tamer', icon: '🐉', name: 'Dragon friend', note: 'The dragon only drops bombs on your rival.', max: 1 },
];

export type Side = 0 | 1; // 0 = you (left), 1 = the rival (right)

const CAT_GROUND = 0x0001;
const CAT_BLOCK = [0x0002, 0x0004];
const CAT_SHOT = [0x0008, 0x0010];
const GRACE = 1.6; // seconds before anything takes damage, so castles can settle
const G = 10;

export interface Part {
  id: number;
  side: Side;
  k: PieceKind;
  body: Body;
  hp: number;
  maxHp: number;
  dead: boolean;
  gone?: boolean; // body taken out of the world
  tipT?: number; // seconds a weapon has been tipped over
  hurtT: number;
  /** Nothing was built on top of it (draws battlements / weapon is on top). */
  top: boolean;
  // weapons only
  reload: number; // seconds until ready
  aim: number; // last aim angle (radians, world)
}

export interface Shot {
  id: number;
  side: Side;
  kind: WeaponKind;
  body: Body;
  age: number;
  slow: number;
  dead: boolean;
  trail: { x: number; y: number }[];
  /** Explodes even if its weapon doesn't (a mod). */
  boom?: boolean;
}

export type SimEvent =
  | { t: 'fire'; x: number; y: number; side: Side; kind: WeaponKind }
  | { t: 'hit'; x: number; y: number; power: number; k: PieceKind | 'ground' }
  | { t: 'break'; x: number; y: number; k: PieceKind; side: Side; angle: number }
  | { t: 'boom'; x: number; y: number; r: number }
  | { t: 'king'; side: Side; x: number; y: number }
  | { t: 'dragon'; side: Side };

export interface BotBrain {
  err: number; // current aim error (gets smaller as it learns)
  think: number[]; // per weapon: seconds to wait before firing
}

export class Battle {
  world: World;
  parts: Part[] = [];
  shots: Shot[] = [];
  events: SimEvent[] = [];
  time = 0;
  over = false;
  winner: Side | null = null;
  broken: [number, number] = [0, 0]; // parts each side has lost
  widths: [number, number];
  fieldW: number;
  level: number;
  bot: BotBrain;
  /** Also let side 0 be played by a bot (check script and the title screen). */
  autoBoth = false;
  /** Two real players (Castle Wars 2 player): nobody's bot fires, both sides reload the same, no cards or mods. */
  duel = false;
  /** A battle you are playing yourself, so mods and cards count. */
  live = false;
  /** The dragon that flies over in Advanced mode: how far along it is, or null when it's away. */
  dragon: { x: number; side: Side; bombs: number; next: number } | null = null;
  /** How high it flies: the screen keeps this inside the view. */
  dragonY = 14;
  private dragonT = 14;
  private nextId = 1;
  private pendingBooms: { x: number; y: number; side: Side; kind: WeaponKind }[] = [];
  private rand: () => number;

  constructor(you: Design, youW: number, rival: Design, rivalW: number, level: number, seed = 1) {
    this.level = level;
    this.widths = [youW, rivalW];
    this.fieldW = youW + GAP + rivalW;
    let s = (seed * 2654435761) >>> 0 || 7;
    this.rand = () => {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
    const K = KINGDOMS[Math.min(level, KINGDOMS.length - 1)];
    this.bot = { err: K.aim * 1.6, think: [] };
    this.world = new World({ gravity: new Vec2(0, -G) });
    const ground = this.world.createBody({ type: 'static' });
    ground.createFixture({
      shape: new Edge(new Vec2(-40, 0), new Vec2(this.fieldW + 40, 0)),
      friction: 0.9,
      filterCategoryBits: CAT_GROUND,
    });
    ground.setUserData({ ground: true });
    this.addCastle(you, 0);
    this.addCastle(rival, 1);
    this.world.on('pre-solve', (c) => this.onApproach(c));
    this.world.on('post-solve', (c, imp) => this.onImpact(c, imp.normalImpulses));
    this.world.on('begin-contact', (c) => this.onTouch(c));
  }

  /** World x of the middle of a column. Each side counts columns from its back toward the enemy. */
  colX(side: Side, x: number) {
    return side === 0 ? x + 0.5 : this.fieldW - x - 0.5;
  }
  /** Direction toward the enemy. */
  facing(side: Side) {
    return side === 0 ? 1 : -1;
  }

  private addCastle(d: Design, side: Side) {
    const has = new Set(d.map((c) => `${c.x},${c.y}`));
    for (const c of d) {
      const info = PIECES[c.k];
      const x = this.colX(side, c.x);
      const body = this.world.createBody({ type: 'dynamic', position: new Vec2(x, c.y + 0.5), allowSleep: true, awake: false });
      let hw = 0.47, hh = 0.495;
      if (c.k === 'king') { hw = 0.36; hh = 0.46; body.setPosition(new Vec2(x, c.y + 0.46)); }
      else if (c.k === 'flag') { hw = 0.12; hh = 0.48; body.setPosition(new Vec2(x, c.y + 0.48)); }
      else if (isWeapon(c.k)) { hw = 0.45; hh = 0.4; body.setPosition(new Vec2(x, c.y + 0.4)); }
      body.createFixture({
        shape: new Box(hw, hh),
        density: info.density,
        friction: 0.95,
        restitution: 0,
        filterCategoryBits: CAT_BLOCK[side],
        filterMaskBits: 0xffff & ~CAT_SHOT[side],
      });
      body.setAngularDamping(0.4);
      const part: Part = {
        id: this.nextId++, side, k: c.k, body, hp: info.hp, maxHp: info.hp, dead: false, hurtT: 9,
        top: !has.has(`${c.x},${c.y + 1}`),
        reload: isWeapon(c.k) ? 1 + this.rand() * 1.5 : 0,
        aim: side === 0 ? 0.6 : Math.PI - 0.6,
      };
      body.setUserData(part);
      this.parts.push(part);
    }
  }

  /** Call once before the first step of a battle you play yourself. */
  startLive() {
    this.live = true;
    for (const p of this.parts) if (p.side === 0) p.hp = p.maxHp *= 1 + perk('armor') * 0.3;
  }

  /** Every so often a dragon flies across and drops bombs on one of the castles. */
  private stepDragon(dt: number) {
    if (!this.dragon) {
      this.dragonT -= dt;
      if (this.dragonT > 0) return;
      this.dragonT = 20;
      const side: Side = perk('tamer') || this.rand() < 0.6 ? 1 : 0;
      this.dragon = { x: side === 0 ? this.fieldW + 8 : -8, side, bombs: 3, next: side === 0 ? this.widths[0] - 1 : this.fieldW - this.widths[1] + 1 };
      this.events.push({ t: 'dragon', side });
      return;
    }
    const d = this.dragon, dir = d.side === 0 ? -1 : 1;
    d.x += dir * 9 * dt;
    if (d.bombs > 0 && (d.x - d.next) * dir >= 0) {
      d.bombs--;
      d.next += dir * Math.max(1.5, this.widths[d.side] / 3);
      this.launch((1 - d.side) as Side, 'mortar', d.x, this.dragonY - 1, -Math.PI / 2, 3);
    }
    if (d.x < -12 || d.x > this.fieldW + 12) this.dragon = null;
  }

  king(side: Side) {
    return this.parts.find((p) => p.side === side && p.k === 'king');
  }
  weapons(side: Side) {
    return this.parts.filter((p) => p.side === side && !p.dead && isWeapon(p.k));
  }
  /** A weapon that's tipped too far over can't fire. */
  upright(p: Part) {
    const a = Math.abs(((p.body.getAngle() + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
    return a < 0.9;
  }
  canFire(p: Part) {
    return !this.over && !p.dead && isWeapon(p.k) && p.reload <= 0 && this.upright(p) && this.time > GRACE;
  }

  /** Where a weapon's shot starts. */
  muzzle(p: Part) {
    const pos = p.body.getPosition();
    return { x: pos.x + this.facing(p.side) * 0.35, y: pos.y + 0.55 };
  }

  /** Fire a weapon at an angle (radians, world) and power (0..1). */
  fire(p: Part, angle: number, power: number) {
    if (!this.canFire(p)) return false;
    const kind = p.k as WeaponKind;
    const W = WEAPONS[kind];
    const K = KINGDOMS[Math.min(this.level, KINGDOMS.length - 1)];
    const mine = this.live && p.side === 0;
    p.reload = this.duel ? W.reload : W.reload * (p.side === 1 ? K.reload * (this.live && modOn('sleepy') ? 2 : 1) : mine ? Math.pow(0.8, perk('load')) * (modOn('quick') ? 0.35 : 1) : 1);
    p.aim = angle;
    const m = this.muzzle(p);
    const speed = W.speed * Math.max(0.15, Math.min(1, power));
    this.launch(p.side, kind, m.x, m.y, angle, speed);
    const extra = mine ? perk('volley') + (modOn('triple') ? 2 : 0) : 0;
    for (let i = 1; i <= extra; i++) this.launch(p.side, kind, m.x, m.y, angle + Math.ceil(i / 2) * (i % 2 ? 0.07 : -0.07), speed);
    this.events.push({ t: 'fire', x: m.x, y: m.y, side: p.side, kind });
    // recoil
    p.body.applyLinearImpulse(new Vec2(-Math.cos(angle) * 0.6, 0), p.body.getPosition(), true);
    return true;
  }

  private launch(side: Side, kind: WeaponKind, x: number, y: number, angle: number, speed: number) {
    const W = WEAPONS[kind];
    const body = this.world.createBody({ type: 'dynamic', position: new Vec2(x, y), bullet: true });
    body.createFixture({
      shape: new Circle(W.radius),
      density: W.density,
      friction: 0.5,
      restitution: 0.15,
      filterCategoryBits: CAT_SHOT[side],
      filterMaskBits: CAT_GROUND | CAT_BLOCK[1 - side] | CAT_SHOT[1 - side],
    });
    body.setLinearVelocity(new Vec2(Math.cos(angle) * speed, Math.sin(angle) * speed));
    body.setAngularVelocity(-this.facing(side) * 4);
    const shot: Shot = { id: this.nextId++, side, kind, body, age: 0, slow: 0, dead: false, trail: [] };
    body.setUserData(shot);
    if (this.live && side === 0 && modOn('boom')) shot.boom = true;
    this.shots.push(shot);
  }

  /** How much harder your shots hit with mods and cards. */
  private might(side: Side) {
    return this.live && side === 0 ? (1 + perk('power') / 3) * (modOn('mega') ? 4 : 1) : 1;
  }

  private onTouch(c: Contact) {
    const a = c.getFixtureA().getBody().getUserData() as Part | Shot | { ground: true } | null;
    const b = c.getFixtureB().getBody().getUserData() as Part | Shot | { ground: true } | null;
    for (const [s, other] of [[a, b], [b, a]] as const) {
      if (s && 'kind' in s && 'trail' in s && !s.dead && (WEAPONS[s.kind].blast || s.boom)) {
        if (other && 'ground' in other && s.age < 0.05) continue;
        const pos = s.body.getPosition();
        s.dead = true;
        this.pendingBooms.push({ x: pos.x, y: pos.y, side: s.side, kind: s.kind });
      }
    }
  }

  /** How fast the two things were coming together, so resting weight never counts as a hit. */
  private onApproach(c: Contact) {
    const wm = c.getWorldManifold(null);
    if (!wm || !c.getManifold().pointCount) return;
    const pt = wm.points[0];
    const va = c.getFixtureA().getBody().getLinearVelocityFromWorldPoint(pt);
    const vb = c.getFixtureB().getBody().getLinearVelocityFromWorldPoint(pt);
    (c as Contact & { approach?: number }).approach = Math.abs((va.x - vb.x) * wm.normal.x + (va.y - vb.y) * wm.normal.y);
  }

  private onImpact(c: Contact, impulses: number[]) {
    if (this.time < GRACE) return;
    const imp = impulses[0] + (impulses[1] || 0);
    if (imp < 0.5) return;
    const approach = (c as Contact & { approach?: number }).approach ?? 0;
    if (approach < 0.6) return;
    const ua = c.getFixtureA().getBody().getUserData() as Part | Shot | { ground: true } | null;
    const ub = c.getFixtureB().getBody().getUserData() as Part | Shot | { ground: true } | null;
    const shotA = ua && 'trail' in ua ? ua : null;
    const shotB = ub && 'trail' in ub ? ub : null;
    const shot = shotA || shotB;
    for (const [u, other] of [[ua, ub], [ub, ua]] as const) {
      if (!u || !('hp' in u) || u.dead) continue;
      let dmg = 0;
      if (shot && (other === shot)) dmg = imp * WEAPONS[shot.kind].hit * this.might(shot.side);
      else if (imp > 4 && approach > 1.6) dmg = (imp - 4) * 1.6; // blocks slamming into each other or the ground
      if (dmg < 1) continue;
      this.hurt(u, dmg);
    }
    if (shot && imp > 3) {
      const wm = c.getWorldManifold(null);
      const pt = wm?.points[0] ?? shot.body.getPosition();
      const other = shot === shotA ? ub : ua;
      this.events.push({ t: 'hit', x: pt.x, y: pt.y, power: imp, k: other && 'k' in other ? other.k : 'ground' });
    }
  }

  hurt(p: Part, dmg: number) {
    if (p.dead || this.over) return;
    if (this.live && p.side === 0 && p.k === 'king' && modOn('god')) return;
    p.hp -= dmg;
    p.hurtT = 0;
    if (p.hp <= 0) p.dead = true;
  }

  private boom(x: number, y: number, side: Side, kind: WeaponKind) {
    const B = (WEAPONS[kind].blast ?? WEAPONS.mortar.blast)!;
    this.events.push({ t: 'boom', x, y, r: B.r });
    for (const p of this.parts) {
      if (p.dead || p.side === side) continue;
      const pos = p.body.getPosition();
      const dx = pos.x - x, dy = pos.y - y;
      const d = Math.hypot(dx, dy);
      if (d > B.r) continue;
      const f = 1 - d / B.r;
      this.hurt(p, B.dmg * this.might(side) * (0.25 + 0.75 * f));
      const n = d > 0.01 ? 1 / d : 0;
      p.body.applyLinearImpulse(new Vec2(dx * n * B.push * f, (dy * n + 0.5) * B.push * f), pos, true);
    }
  }

  /** The bot (and, with autoBoth, the left side too) picks targets and fires. */
  private think(side: Side, dt: number) {
    const ws = this.weapons(side);
    const foe = (1 - side) as Side;
    const foeParts = this.parts.filter((p) => p.side === foe && !p.dead);
    if (!foeParts.length) return;
    const K = KINGDOMS[Math.min(this.level, KINGDOMS.length - 1)];
    ws.forEach((p) => {
      if (!this.canFire(p)) return;
      const key = p.id;
      this.bot.think[key] = (this.bot.think[key] ?? 0.3 + this.rand() * 1.2) - dt;
      if (this.bot.think[key] > 0) return;
      this.bot.think[key] = 0.2 + this.rand() * (side === 1 ? 1.4 : 0.8);
      // targets: mostly the king, sometimes a weapon or whatever's in the way
      const king = this.king(foe);
      const foeW = foeParts.filter((q) => isWeapon(q.k));
      const roll = this.rand();
      const target = king && !king.dead && roll < 0.55 ? king : foeW.length && roll < 0.8 ? foeW[Math.floor(this.rand() * foeW.length)] : foeParts[Math.floor(this.rand() * foeParts.length)];
      const t = target.body.getPosition();
      const m = this.muzzle(p);
      const W = WEAPONS[p.k as WeaponKind];
      const sol = solveAim(t.x - m.x, t.y - m.y, W.speed, W.lob);
      if (!sol) return;
      const err = side === 1 ? this.bot.err : 0.05;
      const angle = sol.angle + (this.rand() * 2 - 1) * err;
      const power = sol.power * (1 + (this.rand() * 2 - 1) * err * 0.5);
      if (this.fire(p, angle, power) && side === 1) this.bot.err = Math.max(K.aim * 0.6, this.bot.err * 0.93);
    });
  }

  step(dt: number) {
    if (this.over) {
      this.world.step(dt);
      this.time += dt;
      this.tidyShots(dt);
      return;
    }
    this.time += dt;
    for (const p of this.parts) {
      p.hurtT += dt;
      if (p.reload > 0) p.reload -= dt;
      // a weapon that's lying on its side for a few seconds is broken
      if (isWeapon(p.k) && !p.dead) {
        p.tipT = this.upright(p) ? 0 : (p.tipT ?? 0) + dt;
        if (p.tipT > 3) p.dead = true;
      }
    }
    if (this.live) {
      if (advanced()) this.stepDragon(dt);
      if (perk('fix')) for (const p of this.parts) if (p.side === 0 && !p.dead) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.006 * perk('fix') * dt);
    }
    if (!this.duel) this.think(1, dt);
    if (this.autoBoth) this.think(0, dt);
    this.world.step(dt, 10, 4);
    for (const b of this.pendingBooms.splice(0)) this.boom(b.x, b.y, b.side, b.kind);
    // fallen off the world counts as broken
    for (const p of this.parts) {
      const pos = p.body.getPosition();
      if (!p.dead && (pos.y < -5 || pos.x < -30 || pos.x > this.fieldW + 30)) p.dead = true;
    }
    // remove broken parts
    for (const p of this.parts) {
      if (p.dead && !p.gone) {
        p.gone = true;
        const pos = p.body.getPosition();
        this.events.push({ t: 'break', x: pos.x, y: pos.y, k: p.k, side: p.side, angle: p.body.getAngle() });
        this.world.destroyBody(p.body);
        this.broken[p.side]++;
        if (p.k === 'king') {
          this.events.push({ t: 'king', side: p.side, x: pos.x, y: pos.y });
          this.end((1 - p.side) as Side);
        }
      }
    }
    this.tidyShots(dt);
    // nobody left who can shoot: the side without weapons loses
    if (!this.over && this.time > GRACE + 1) {
      const a = this.weapons(0).length, b = this.weapons(1).length;
      if (a === 0 && this.shots.every((s) => s.side !== 0)) this.end(1);
      else if (b === 0 && (this.autoBoth || this.duel) && this.shots.every((s) => s.side !== 1)) this.end(0);
    }
  }

  private tidyShots(dt: number) {
    for (const s of this.shots) {
      if (s.dead) continue;
      s.age += dt;
      const pos = s.body.getPosition();
      if (s.trail.length === 0 || Math.hypot(s.trail[s.trail.length - 1].x - pos.x, s.trail[s.trail.length - 1].y - pos.y) > 0.3) {
        s.trail.push({ x: pos.x, y: pos.y });
        if (s.trail.length > 14) s.trail.shift();
      }
      const v = s.body.getLinearVelocity().length();
      s.slow = v < 1.2 ? s.slow + dt : 0;
      if (s.age > 9 || s.slow > 0.8 || pos.y < -5 || pos.x < -40 || pos.x > this.fieldW + 40) s.dead = true;
    }
    for (const s of this.shots) if (s.dead) this.world.destroyBody(s.body);
    this.shots = this.shots.filter((s) => !s.dead);
  }

  end(winner: Side) {
    if (this.over) return;
    this.over = true;
    this.winner = winner;
  }
}

/**
 * Angle and power to hit a spot `dx` across and `dy` up with a top speed. `lob` picks the high arc.
 * Picks a speed a bit above the least needed so flat shots stay flat-ish.
 */
export function solveAim(dx: number, dy: number, maxSpeed: number, lob: boolean): { angle: number; power: number } | null {
  const dir = Math.sign(dx) || 1;
  const X = Math.abs(dx);
  // least speed that can reach (x, y): v² = g (y + sqrt(x² + y²))
  const vMin = Math.sqrt(G * (dy + Math.hypot(X, dy)));
  const v = Math.min(maxSpeed, lob ? Math.max(vMin * 1.08, maxSpeed * 0.72) : Math.max(vMin * 1.12, maxSpeed * 0.92));
  const v2 = v * v;
  const disc = v2 * v2 - G * (G * X * X + 2 * dy * v2);
  if (disc < 0) return { angle: dir > 0 ? Math.PI / 4 : (3 * Math.PI) / 4, power: 1 };
  const root = Math.sqrt(disc);
  const th = Math.atan((v2 + (lob ? root : -root)) / (G * X));
  return { angle: dir > 0 ? th : Math.PI - th, power: v / maxSpeed };
}

/** Points along a shot's path, for the aiming dots. */
export function arcPoints(x: number, y: number, angle: number, speed: number, secs: number, step = 0.06) {
  const pts: { x: number; y: number }[] = [];
  const vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
  for (let t = step; t <= secs; t += step) {
    const py = y + vy * t - 0.5 * G * t * t;
    if (py < 0) break;
    pts.push({ x: x + vx * t, y: py });
  }
  return pts;
}

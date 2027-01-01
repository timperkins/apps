// The physics side of Bombots: builds a level in a planck.js world, fires bots, works out damage,
// explosions and the win/lose state. No DOM here, so it can run headless to check levels.
import { Box, Circle, Edge, Vec2, World, type Body, type Contact } from 'planck';
import { advanced, modOn, perk, type Card } from '../../hub/mods/state';
import { MATERIALS, type BotKind, type Level, type Material, type Piece } from './levels';

export const CANNON = { x: 3.2, y: 1.15 }; // where bots leave the barrel
export const MAX_PULL = 3.2; // metres of drag for full power
export const MAX_SPEED = 22; // m/s at full power (normal gravity)
/** Full-power speed for a level: gentler on the moon so shots don't fly off forever. */
export const maxSpeed = (gravity = -10) => (gravity > -6 ? MAX_SPEED * 0.66 : MAX_SPEED);
/** Advanced mode's power cards. */
export const CARDS: Card[] = [
  { id: 'power', icon: '💪', name: 'Heavy bots', note: 'Your bots hit 25% harder.' },
  { id: 'spare', icon: '🤖', name: 'Spare bot', note: 'One more bot in every level.', max: 3 },
  { id: 'blast', icon: '💥', name: 'Bigger booms', note: 'Explosions reach 15% farther.', max: 4 },
  { id: 'scope', icon: '🔭', name: 'Long sight', note: 'See more of where your bot will fly.', max: 3 },
  { id: 'drop', icon: '🎈', name: 'More balloons', note: 'Every time, one more TNT balloon comes.', max: 2 },
  { id: 'soft', icon: '🍮', name: 'Wobbly Grumblins', note: 'Grumblins are 15% weaker.', max: 4 },
];
const GRACE = 1.2; // seconds after loading when nothing takes damage (lets towers settle)

export interface Thing {
  kind: 'block' | 'goo' | 'tnt' | 'bot' | 'rock' | 'ball';
  body: Body;
  mat: Material | 'goo' | 'tnt' | 'bot' | 'rock';
  w: number; // full width (boxes) or 2r (circles)
  h: number;
  r: number; // circles only
  hp: number;
  maxHp: number;
  dead: boolean;
  bot?: BotKind;
  king?: boolean; // Advanced mode: the Grumblin King
  big?: boolean; // goo boss / chonked bot
  boomed?: boolean; // its fuse is lit
  used?: boolean; // bot ability already used
  hurtT: number; // seconds since last hurt (for flashing)
  id: number;
}

export type SimEvent =
  | { t: 'break'; x: number; y: number; mat: Thing['mat']; w: number; h: number; angle: number; points: number }
  | { t: 'pop'; x: number; y: number; big: boolean; points: number }
  | { t: 'boom'; x: number; y: number; r: number }
  | { t: 'hit'; x: number; y: number; power: number; mat: Thing['mat'] }
  | { t: 'ability'; x: number; y: number; bot: BotKind }
  | { t: 'balloon'; x: number; y: number }
  | { t: 'launch'; x: number; y: number; power: number };

export class Sim {
  world: World;
  things: Thing[] = [];
  bots: Thing[] = []; // bots in flight
  queue: BotKind[];
  level: Level;
  time = 0;
  score = 0;
  events: SimEvent[] = [];
  shotsFired = 0;
  scoring = true; // turned off once the level is over so the score stops changing
  activeBot: Thing | null = null; // the bot that can still use its ability
  lastShotT = -99;
  /** False for the show on the title page: mods and Advanced mode leave that alone. */
  private rules: boolean;
  private balloonT = -1;
  private nextId = 1;
  private pendingBooms: { x: number; y: number; r: number; power: number }[] = [];
  private botIdle = new Map<Thing, number>();

  constructor(level: Level, rules = false) {
    this.level = level;
    this.rules = rules;
    this.queue = [...level.bots];
    if (rules) {
      const all = level.bots;
      for (let i = (modOn('more') ? 3 : 0) + perk('spare'); i > 0; i--) this.queue.push(all[(this.queue.length + i) % all.length]);
    }
    this.world = new World({ gravity: new Vec2(0, level.gravity ?? -10) });
    const ground = this.world.createBody({ type: 'static' });
    ground.createFixture({ shape: new Edge(new Vec2(-60, 0), new Vec2(level.width + 60, 0)), friction: 0.8 });
    for (const p of level.pieces) this.addPiece(p);
    if (rules) {
      const goos = this.things.filter((t) => t.kind === 'goo');
      const weak = (modOn('soft') ? 0.2 : 1) * Math.pow(0.85, perk('soft'));
      for (const g of goos) g.hp = g.maxHp = g.maxHp * weak * (advanced() ? 1.5 : 1);
      const king = advanced() ? goos.find((g) => g.big) ?? goos[goos.length - 1] : undefined;
      if (king) { king.king = true; king.hp = king.maxHp = king.maxHp * 2.5; }
    }
    this.world.on('pre-solve', (c) => this.onPreSolve(c));
  }

  private addPiece(p: Piece) {
    if (p.t === 'rock') {
      const body = this.world.createBody({ type: 'static', position: new Vec2(p.x, p.y + p.h / 2), angle: p.a ?? 0 });
      body.createFixture({ shape: new Box(p.w / 2, p.h / 2), friction: 0.8 });
      this.push({ kind: 'rock', body, mat: 'rock', w: p.w, h: p.h, r: 0, hp: Infinity, maxHp: Infinity });
      return;
    }
    if (p.t === 'goo') {
      const r = p.big ? 0.75 : 0.42;
      const body = this.world.createBody({ type: 'dynamic', position: new Vec2(p.x, p.y + r), angularDamping: 0.6 });
      body.createFixture({ shape: new Circle(r), density: 1, friction: 0.7, restitution: 0.15 });
      const hp = p.big ? 14 : 3.2;
      this.push({ kind: 'goo', body, mat: 'goo', w: r * 2, h: r * 2, r, hp, maxHp: hp, big: p.big });
      return;
    }
    if (p.t === 'tnt') {
      const s = 0.8;
      const body = this.world.createBody({ type: 'dynamic', position: new Vec2(p.x, p.y + s / 2) });
      body.createFixture({ shape: new Box(s / 2, s / 2), density: 0.8, friction: 0.6 });
      this.push({ kind: 'tnt', body, mat: 'tnt', w: s, h: s, r: 0, hp: 2.2, maxHp: 2.2 });
      return;
    }
    if (p.t === 'ball') {
      const m = MATERIALS[p.m];
      const body = this.world.createBody({ type: 'dynamic', position: new Vec2(p.x, p.y + p.r) });
      body.createFixture({ shape: new Circle(p.r), density: m.density, friction: m.friction, restitution: 0.1 });
      const hp = m.hp * p.r * 2;
      this.push({ kind: 'ball', body, mat: p.m, w: p.r * 2, h: p.r * 2, r: p.r, hp, maxHp: hp });
      return;
    }
    // block: p.y is the bottom of the block (before rotation)
    const m = MATERIALS[p.m];
    const body = this.world.createBody({ type: 'dynamic', position: new Vec2(p.x, p.y + p.h / 2), angle: p.a ?? 0 });
    body.createFixture({ shape: new Box(p.w / 2, p.h / 2), density: m.density, friction: m.friction, restitution: 0.05 });
    // bigger blocks are tougher
    const hp = m.hp * Math.max(0.6, Math.sqrt(p.w * p.h) / 0.55);
    this.push({ kind: 'block', body, mat: p.m, w: p.w, h: p.h, r: 0, hp, maxHp: hp });
  }

  private push(t: Omit<Thing, 'dead' | 'hurtT' | 'id'>): Thing {
    const thing: Thing = { ...t, dead: false, hurtT: 99, id: this.nextId++ };
    thing.body.setUserData(thing);
    this.things.push(thing);
    return thing;
  }

  // Damage comes from how hard two things smack together (closing speed x mass), worked out just
  // before the solver runs. Things resting on each other have ~0 closing speed, so tall towers
  // don't crush themselves.
  private onPreSolve(c: Contact) {
    if (this.time < GRACE) return;
    const fa = c.getFixtureA();
    const fb = c.getFixtureB();
    const ba = fa.getBody();
    const bb = fb.getBody();
    const wm = c.getWorldManifold(null);
    if (!wm || !c.getManifold().pointCount) return;
    const pt = wm.points[0];
    const va = ba.getLinearVelocityFromWorldPoint(pt);
    const vb = bb.getLinearVelocityFromWorldPoint(pt);
    const closing = (vb.x - va.x) * wm.normal.x + (vb.y - va.y) * wm.normal.y;
    const speed = -closing; // normal points A -> B; B moving toward A is negative
    if (speed < 1.2) return;
    const ma = ba.isStatic() ? 0 : ba.getMass();
    const mb = bb.isStatic() ? 0 : bb.getMass();
    const mEff = ma && mb ? (ma * mb) / (ma + mb) : ma || mb;
    const a = ba.getUserData() as Thing | null;
    const b = bb.getUserData() as Thing | null;
    const isBot = a?.kind === 'bot' || b?.kind === 'bot';
    const strong = isBot && this.rules ? (modOn('mega') ? 3 : 1) * (1 + 0.25 * perk('power')) : 1;
    const hit = speed * mEff * (isBot ? 1.4 : 1) * strong;
    if (hit < 0.6) return;
    if (a) this.damage(a, hit);
    if (b) this.damage(b, hit);
    if (hit > 4 && isBot) {
      const other = a?.kind === 'bot' ? b : a;
      this.events.push({ t: 'hit', x: pt.x, y: pt.y, power: hit, mat: other?.mat ?? 'rock' });
    }
  }

  damage(t: Thing, amount: number) {
    if (t.dead || t.kind === 'bot' || t.kind === 'rock') return;
    // small bumps (resting weight) don't hurt
    const dmg = amount - 0.5;
    if (dmg <= 0) return;
    t.hp -= dmg;
    t.hurtT = 0;
    if (t.hp <= 0) this.kill(t);
  }

  kill(t: Thing) {
    if (t.dead) return;
    t.dead = true;
    const p = t.body.getPosition();
    const before = this.score;
    if (t.kind === 'goo') {
      const points = (t.big ? 15000 : 5000) * (t.king ? 2 : 1);
      this.score += points;
      this.events.push({ t: 'pop', x: p.x, y: p.y, big: !!t.big, points });
    } else if (t.kind === 'tnt') {
      this.score += 1000;
      this.pendingBooms.push({ x: p.x, y: p.y, r: 3.6, power: 30 });
      this.events.push({ t: 'break', x: p.x, y: p.y, mat: 'tnt', w: t.w, h: t.h, angle: t.body.getAngle(), points: 1000 });
    } else {
      const points = t.mat === 'stone' ? 800 : t.mat === 'ice' ? 300 : 500;
      this.score += points;
      this.events.push({ t: 'break', x: p.x, y: p.y, mat: t.mat, w: t.w, h: t.h, angle: t.body.getAngle(), points });
    }
    if (!this.scoring) this.score = before;
  }

  explode(x: number, y: number, r: number, power: number) {
    if (this.rules) r *= 1 + 0.15 * perk('blast');
    this.events.push({ t: 'boom', x, y, r });
    for (const t of this.things) {
      if (t.dead || t.kind === 'rock') continue;
      const p = t.body.getPosition();
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const f = 1 - d / r;
      const dir = d < 0.01 ? new Vec2(0, 1) : new Vec2(dx / d, dy / d + 0.25);
      const mass = t.body.getMass();
      // push lighter things further, but cap so tiny blocks don't rocket off
      const imp = Math.min(power * f, mass * 22 * f + 2);
      t.body.applyLinearImpulse(new Vec2(dir.x * imp, dir.y * imp), p, true);
      t.body.applyAngularImpulse((Math.random() - 0.5) * imp * 0.2, true);
      if (t.kind !== 'bot') this.damage(t, 3 + power * 0.9 * f);
    }
  }

  /** Bots waiting to fire, plus the one in the cannon (queue[0]). */
  canFire() {
    return this.queue.length > 0 && this.time - this.lastShotT > 0.5;
  }

  /** Fire the next bot. `vx, vy` is the launch velocity. */
  fire(vx: number, vy: number) {
    const kind = this.queue.shift();
    if (!kind) return;
    this.lastShotT = this.time;
    if (this.rules && advanced() && this.shotsFired % 2 === 1) this.balloonT = 2.6;
    this.shotsFired++;
    // the bot that was flying loses its ability
    if (this.activeBot) this.activeBot.used = true;
    const bot = this.spawnBot(kind, CANNON.x, CANNON.y, vx, vy);
    this.activeBot = kind === 'bonk' ? null : bot;
    this.events.push({ t: 'launch', x: CANNON.x, y: CANNON.y, power: Math.hypot(vx, vy) / maxSpeed(this.level.gravity) });
  }

  private spawnBot(kind: BotKind, x: number, y: number, vx: number, vy: number, r = BOT_R[kind]): Thing {
    const body = this.world.createBody({
      type: 'dynamic',
      position: new Vec2(x, y),
      bullet: true,
      angularDamping: 0.4,
      linearVelocity: new Vec2(vx, vy),
    });
    body.createFixture({ shape: new Circle(r), density: BOT_DENSITY[kind], friction: 0.6, restitution: 0.25 });
    body.setAngularVelocity(-vx * 0.3);
    const t = this.push({ kind: 'bot', body, mat: 'bot', w: r * 2, h: r * 2, r, hp: Infinity, maxHp: Infinity, bot: kind });
    this.bots.push(t);
    return t;
  }

  /** Advanced mode: balloons bring crates of TNT and let go above the Grumblins. */
  private dropTnt() {
    const goos = this.things.filter((t) => t.kind === 'goo' && !t.dead);
    for (let i = 0; i <= perk('drop') && goos.length; i++) {
      const at = goos[Math.floor(Math.random() * goos.length)].body.getPosition();
      const x = at.x + (Math.random() - 0.5) * 9, y = Math.max(11, at.y + 6) + i * 1.5, s = 0.8;
      const body = this.world.createBody({ type: 'dynamic', position: new Vec2(x, y) });
      body.createFixture({ shape: new Box(s / 2, s / 2), density: 0.8, friction: 0.6 });
      this.push({ kind: 'tnt', body, mat: 'tnt', w: s, h: s, r: 0, hp: 2.2, maxHp: 2.2 });
      this.events.push({ t: 'balloon', x, y });
    }
  }

  /** Tap during flight: use the active bot's power. Returns true if something happened. */
  ability(): boolean {
    const b = this.activeBot;
    if (!b || b.used || b.dead || !b.bot) return false;
    b.used = true;
    this.activeBot = null;
    const p = b.body.getPosition().clone();
    const v = b.body.getLinearVelocity().clone();
    this.events.push({ t: 'ability', x: p.x, y: p.y, bot: b.bot });
    switch (b.bot) {
      case 'trio': {
        const sp = v.length();
        const ang = Math.atan2(v.y, v.x);
        for (const da of [-0.22, 0.22]) {
          const a = ang + da;
          const nb = this.spawnBot('trio', p.x, p.y + da * 1.2, Math.cos(a) * sp, Math.sin(a) * sp);
          nb.used = true;
        }
        break;
      }
      case 'zoom': {
        const sp = Math.max(v.length(), 8);
        const dir = v.length() > 0.1 ? v.clone().mul(1 / v.length()) : new Vec2(1, 0);
        b.body.setLinearVelocity(dir.mul(sp * 2.3));
        b.body.setAngularVelocity(-25);
        break;
      }
      case 'kaboom':
        this.removeBot(b);
        this.explode(p.x, p.y, 4.4, 42);
        break;
      case 'chonk': {
        const R = 1.35;
        const nb = this.spawnBot('chonk', p.x, p.y, v.x * 0.9, v.y * 0.9, R);
        nb.used = true;
        nb.big = true;
        this.removeBot(b);
        break;
      }
      case 'bonk':
        break;
    }
    return true;
  }

  private removeBot(b: Thing) {
    b.dead = true;
  }

  goosLeft() {
    let n = 0;
    for (const t of this.things) if (t.kind === 'goo' && !t.dead) n++;
    return n;
  }

  /** True while something big is still moving (so we wait before saying "you lose"). */
  busy() {
    if (this.balloonT > 0) return true;
    if (this.time - this.lastShotT < 2) return true;
    if (this.pendingBooms.length) return true;
    for (const t of this.things) {
      if (t.dead || t.kind === 'rock') continue;
      if (t.body.isAwake() && t.body.getLinearVelocity().length() > 0.35) return true;
    }
    return false;
  }

  step(dt: number) {
    this.time += dt;
    this.world.step(dt, 8, 3);
    if (this.balloonT > 0 && (this.balloonT -= dt) <= 0) this.dropTnt();
    for (const t of this.things) t.hurtT += dt;
    // explosions found during the step happen now (can't change the world inside a callback)
    while (this.pendingBooms.length) {
      const b = this.pendingBooms.shift()!;
      this.explode(b.x, b.y, b.r, b.power);
    }
    // kaboom bots go off by themselves a moment after they hit something
    for (const b of this.bots) {
      if (b.dead) continue;
      const p = b.body.getPosition();
      const sp = b.body.getLinearVelocity().length();
      if (sp < 1) this.botIdle.set(b, (this.botIdle.get(b) ?? 0) + dt);
      else this.botIdle.set(b, 0);
      const idle = this.botIdle.get(b) ?? 0;
      const boomy = this.rules && modOn('boom') && !b.boomed;
      if (((b.bot === 'kaboom' && !b.used) || boomy) && hasRealContact(b)) {
        b.boomed = true;
        // fuse: blow up a moment after first touching something
        b.used = true;
        if (this.activeBot === b) this.activeBot = null;
        this.fuses.push({ bot: b, t: boomy ? 0.05 : 1.1 });
      }
      if (p.y < -10 || p.x < -30 || p.x > this.level.width + 8 || idle > 1.6) this.removeBot(b);
    }
    for (const f of this.fuses) {
      f.t -= dt;
      if (f.t <= 0 && !f.bot.dead) {
        const p = f.bot.body.getPosition();
        this.removeBot(f.bot);
        this.explode(p.x, p.y, 4.4, 42);
      }
    }
    this.fuses = this.fuses.filter((f) => f.t > 0 && !f.bot.dead);
    // things that fall off the world or roll far away die
    for (const t of this.things) {
      if (t.dead || t.kind === 'bot' || t.kind === 'rock') continue;
      const p = t.body.getPosition();
      if (p.y < -6 || p.x < -20 || p.x > this.level.width + 20) this.kill(t);
    }
    // remove dead bodies
    for (const t of this.things) {
      if (t.dead && t.body.getWorld()) {
        this.world.destroyBody(t.body);
      }
    }
    this.things = this.things.filter((t) => !t.dead);
    this.bots = this.bots.filter((b) => !b.dead);
    if (this.activeBot?.dead) this.activeBot = null;
  }
  private fuses: { bot: Thing; t: number }[] = [];

  /** Bots still flying around. */
  botsFlying() {
    return this.bots.length > 0 || this.fuses.length > 0;
  }
}

function hasRealContact(b: Thing) {
  for (let ce = b.body.getContactList(); ce; ce = ce.next ?? null) {
    if (ce.contact.isTouching()) return true;
  }
  return false;
}

export const BOT_R: Record<BotKind, number> = { bonk: 0.5, trio: 0.36, zoom: 0.42, kaboom: 0.55, chonk: 0.5 };
export const BOT_DENSITY: Record<BotKind, number> = { bonk: 3.2, trio: 3, zoom: 3.4, kaboom: 2.5, chonk: 4 };

/** Launch velocity for a drag of (dx, dy) metres away from the cannon (pulling back). */
export function launchVelocity(dx: number, dy: number, gravity = -10): { vx: number; vy: number; power: number } {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return { vx: 0, vy: 0, power: 0 };
  const power = Math.min(1, len / MAX_PULL);
  const sp = power * maxSpeed(gravity);
  return { vx: (-dx / len) * sp, vy: (-dy / len) * sp, power };
}

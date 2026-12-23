import type { Stage } from '../../../shared/levels';
import { body, drive, gadget, maxHp, topSpeed, weapon, type Build } from './parts';

// The fight itself. Only one device runs it (yours in solo, the host's with friends); everyone
// else sends their stick and buttons and draws the snapshots it sends out.

export const ARENA = 1000;
const MID = ARENA / 2;
export const PIT_START = 55;
export const PIT_MAX = 270;
/** The pit's hatch opens at PIT_OPEN, it starts to grow at GROW_AT, and the fight ends on time at TIME_LIMIT. */
export const PIT_OPEN = 15;
export const GROW_AT = 40;
export const TIME_LIMIT = 150;

/** How a fight is set up. A quick battle or one with friends uses PLAIN. */
export interface Rules {
  /** Armor and hitting power of the computer robots (1 is normal). */
  hp: number;
  dmg: number;
  /** Extra armor for you, to face the champions with (1 is normal). */
  armor?: number;
  /** Computer robots work together against you. */
  team?: boolean;
  /** Big saws that roll round the arena floor. */
  saws?: number;
}
export const PLAIN: Rules = { hp: 1, dmg: 1 };

type Rival = [name: string, body: string, drive: string, weapon: string, gadget: string];
export interface Bout extends Stage, Rules {
  rivals: Rival[];
}

/** The tournament. */
export const BOUTS: Bout[] = [
  { name: 'Scrapyard', note: 'Two rusty robots. A good warm-up.', rivals: [['Rusty', 'scout', 'wheels', 'hammer', 'boost'], ['Clanky', 'brawler', 'treads', 'saw', 'repair']], hp: 0.6, dmg: 0.6 },
  { name: 'Laser league', note: 'They shoot from far away. Get close!', rivals: [['Zapper', 'scout', 'hover', 'blaster', 'boost'], ['Prism', 'wedge', 'wheels', 'blaster', 'shield'], ['Bolt', 'brawler', 'legs', 'blaster', 'mine']], hp: 0.7, dmg: 0.7 },
  { name: 'Saw floor', note: 'Giant saws roll round the arena.', rivals: [['Chomper', 'brawler', 'legs', 'saw', 'boost'], ['Gizmo', 'wedge', 'wheels', 'flipper', 'boost'], ['Torque', 'tank', 'treads', 'hammer', 'repair']], hp: 0.75, dmg: 0.7, saws: 2 },
  { name: 'Champion: Goliath', note: 'A robot as big as a truck. Dodge the hammer!', mood: 'dusk', rivals: [['GOLIATH', 'titan', 'treads', 'hammer', 'repair']], hp: 0.75, dmg: 0.65, armor: 1.5, team: true },
  { name: 'The gang', note: 'Three robots, all after you.', rivals: [['Nip', 'scout', 'wheels', 'saw', 'boost'], ['Tuck', 'scout', 'hover', 'flipper', 'boost'], ['Zip', 'scout', 'legs', 'blaster', 'mine']], hp: 0.65, dmg: 0.6, armor: 1.3, team: true },
  { name: 'Fire pit', note: 'Flamethrowers and rolling saws.', mood: 'embers', rivals: [['Scorch', 'tank', 'treads', 'flame', 'shield'], ['Ember', 'wedge', 'hover', 'flame', 'boost'], ['Cinder', 'brawler', 'legs', 'flame', 'repair'], ['Ash', 'scout', 'wheels', 'rocket', 'mine']], hp: 0.8, dmg: 0.75, armor: 1.1, saws: 3 },
  { name: 'Champion: Inferno', note: 'A giant flamethrower with two helpers.', mood: 'embers', rivals: [['INFERNO', 'titan', 'wheels', 'flame', 'shield'], ['Spark', 'scout', 'hover', 'blaster', 'boost'], ['Flint', 'scout', 'legs', 'blaster', 'boost']], hp: 0.7, dmg: 0.45, armor: 1.5, team: true },
  { name: 'Rocket rain', note: 'Four rocket launchers. Never stand still.', mood: 'fog', rivals: [['Boomer', 'tank', 'treads', 'rocket', 'mine'], ['Fuse', 'brawler', 'hover', 'rocket', 'boost'], ['Blast', 'wedge', 'legs', 'rocket', 'mine'], ['Kaboom', 'scout', 'wheels', 'rocket', 'shield']], hp: 0.9, dmg: 0.9, armor: 1.1, saws: 2 },
  { name: 'Twin titans', note: 'Two giants at once. Use the pit!', mood: 'storm', rivals: [['CASTOR', 'titan', 'legs', 'saw', 'boost'], ['POLLUX', 'titan', 'treads', 'rocket', 'mine']], hp: 0.62, dmg: 0.55, armor: 1.5, team: true },
  { name: 'Grand final: Omega', note: 'The champion of champions, and saws everywhere.', mood: 'night', rivals: [['OMEGA', 'titan', 'legs', 'hammer', 'repair'], ['Alpha', 'tank', 'treads', 'blaster', 'shield']], hp: 0.8, dmg: 0.55, armor: 1.6, team: true, saws: 3 },
];

export const SAW_R = 34;
/** Where the rolling saws are at time t. The same on every device. */
export function sawsAt(t: number, n = 0): [x: number, y: number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = Math.max(0, t) * 0.42 + (i / n) * Math.PI * 2;
    const out = 345 + Math.sin(Math.max(0, t) * 0.7 + i * 2) * 75;
    return [MID + Math.cos(a) * out, MID + Math.sin(a) * out];
  });
}

export interface Input {
  /** Stick, -1..1 each. */
  x: number;
  y: number;
  /** Attack held. */
  atk: boolean;
  /** Counts up each gadget press, so a press is never lost between messages. */
  gad: number;
}

export interface Bot {
  id: number;
  build: Build;
  human: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  hp: number;
  max: number;
  alive: boolean;
  fell: boolean;
  cd: number;
  gcd: number;
  swing: number;
  hitDone: boolean;
  firing: boolean;
  moving: boolean;
  shieldT: number;
  boostT: number;
  rammed: Set<number>;
  hurtT: number;
  lastHitBy: number;
  lastHitT: number;
  outAt: number;
  /** A floor saw can't cut you again until then. */
  sawT: number;
  dmg: number;
  kos: number;
  input: Input;
  gadSeen: number;
  // bot brain
  target: number;
  retarget: number;
  strafe: number;
  think: number;
}

interface Shot {
  kind: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: number;
  life: number;
}
interface Mine {
  x: number;
  y: number;
  owner: number;
  arm: number;
}

/** [kind, x, y]: 0 hit, 1 boom, 2 ko, 3 block, 4 wall bash, 5 flip, 6 laser shot, 7 rocket launch, 8 smash, 9 fell */
export type Ev = [number, number, number];

/** id, x, y, angle*100, hp, flags, swing*100 */
export type RobotSnap = [number, number, number, number, number, number, number];
export interface Snap {
  t: number;
  pit: number;
  r: RobotSnap[];
  s: [number, number, number, number][];
  m: [number, number, number][];
  e: Ev[];
}

export const F = { alive: 1, shield: 2, boost: 4, firing: 8, moving: 16, fell: 32, hurt: 64 };

export interface Result {
  id: number;
  place: number;
  kos: number;
  dmg: number;
  alive: boolean;
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const angDiff = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export class Arena {
  t = -3; // countdown before GO
  pit = 0;
  bots: Bot[] = [];
  shots: Shot[] = [];
  mines: Mine[] = [];
  events: Ev[] = [];

  constructor(
    entries: { id: number; build: Build; human: boolean }[],
    readonly rules: Rules = PLAIN,
  ) {
    const n = entries.length;
    entries.forEach((e, i) => {
      const ang = (i / n) * Math.PI * 2 + Math.PI / 2;
      const x = MID + Math.cos(ang) * 340,
        y = MID + Math.sin(ang) * 340;
      const max = Math.round(maxHp(e.build) * (e.human ? (rules.armor ?? 1) : rules.hp));
      this.bots.push({
        id: e.id,
        build: e.build,
        human: e.human,
        x,
        y,
        vx: 0,
        vy: 0,
        a: ang + Math.PI,
        hp: max,
        max,
        alive: true,
        fell: false,
        cd: 0,
        gcd: 0,
        swing: 0,
        hitDone: true,
        firing: false,
        moving: false,
        shieldT: 0,
        boostT: 0,
        rammed: new Set(),
        hurtT: 0,
        lastHitBy: -1,
        lastHitT: -99,
        outAt: 0,
        sawT: 0,
        dmg: 0,
        kos: 0,
        input: { x: 0, y: 0, atk: false, gad: 0 },
        gadSeen: 0,
        target: -1,
        retarget: 0,
        strafe: Math.random() < 0.5 ? 1 : -1,
        think: 0,
      });
    });
  }

  get(id: number) {
    return this.bots.find(b => b.id === id);
  }

  setInput(id: number, inp: Input) {
    const b = this.get(id);
    if (!b) return;
    const m = Math.hypot(inp.x, inp.y);
    const k = m > 1 ? 1 / m : 1;
    b.input = { x: (Number(inp.x) || 0) * k, y: (Number(inp.y) || 0) * k, atk: !!inp.atk, gad: Number(inp.gad) || 0 };
  }

  /** Someone left: their robot powers down. */
  drop(id: number) {
    const b = this.get(id);
    if (b && b.alive) {
      b.alive = false;
      b.outAt = this.t;
    }
  }

  aliveCount() {
    return this.bots.filter(b => b.alive).length;
  }

  over() {
    return this.t >= TIME_LIMIT || this.aliveCount() <= 1 || !this.bots.some(b => b.alive && b.human);
  }

  results(): Result[] {
    const sorted = this.bots.slice().sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (a.alive) return b.hp / b.max - a.hp / a.max;
      return b.outAt - a.outAt;
    });
    return sorted.map((b, i) => ({ id: b.id, place: i + 1, kos: b.kos, dmg: Math.round(b.dmg), alive: b.alive }));
  }

  step(dt: number) {
    this.t += dt;
    if (this.t < 0) return;
    if (this.t >= PIT_OPEN) this.pit = Math.min(PIT_MAX, PIT_START + Math.max(0, this.t - GROW_AT) * 3.2);

    for (const b of this.bots) if (b.alive && !b.human) this.brain(b, dt);
    for (const b of this.bots) if (b.alive) this.drive(b, dt);
    this.collide();
    for (const b of this.bots) if (b.alive) this.fight(b, dt);
    this.moveShots(dt);
    this.moveMines(dt);
    for (const b of this.bots) if (b.alive) this.hazards(b);
    for (const [x, y] of sawsAt(this.t, this.rules.saws))
      for (const b of this.bots) {
        const d = dist(x, y, b.x, b.y);
        if (!b.alive || d > SAW_R + body(b.build).r || b.sawT > this.t) continue;
        b.sawT = this.t + 0.6;
        this.events.push([0, (x + b.x) / 2, (y + b.y) / 2]);
        this.hurt(b, 16, this.t - b.lastHitT < 2 ? b.lastHitBy : -1, ((b.x - x) / (d || 1)) * 420, ((b.y - y) / (d || 1)) * 420);
      }
  }

  private drive(b: Bot, dt: number) {
    const dr = drive(b.build);
    const bd = body(b.build);
    const inp = b.input;
    const mag = Math.hypot(inp.x, inp.y);
    let top = topSpeed(b.build) * (b.human ? 1 : 0.9);
    b.boostT -= dt;
    b.shieldT -= dt;
    b.hurtT -= dt;
    let accel = dr.accel;
    if (b.boostT > 0) {
      top *= 2.4;
      accel = 4000;
    }
    const want = b.boostT > 0 ? { x: Math.cos(b.a) * top, y: Math.sin(b.a) * top } : { x: inp.x * top, y: inp.y * top };
    const dx = want.x - b.vx,
      dy = want.y - b.vy;
    const dm = Math.hypot(dx, dy),
      step = accel * dt;
    if (dm <= step) {
      b.vx = want.x;
      b.vy = want.y;
    } else {
      b.vx += (dx / dm) * step;
      b.vy += (dy / dm) * step;
    }
    if (mag > 0.15 && b.boostT <= 0) {
      const target = Math.atan2(inp.y, inp.x);
      const d = angDiff(b.a, target);
      const turn = dr.turn * dt;
      b.a += Math.abs(d) < turn ? d : Math.sign(d) * turn;
    }
    b.moving = Math.hypot(b.vx, b.vy) > 20;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // spiky walls
    const r = bd.r;
    const bash = (speed: number) => {
      if (speed > 240) {
        const from = this.t - b.lastHitT < 2 ? b.lastHitBy : -1;
        this.hurt(b, 8 + (speed - 240) * 0.06, from, 0, 0);
        this.events.push([4, b.x, b.y]);
      }
    };
    if (b.x < r) (bash(-b.vx), (b.x = r), (b.vx = Math.abs(b.vx) * 0.4));
    if (b.x > ARENA - r) (bash(b.vx), (b.x = ARENA - r), (b.vx = -Math.abs(b.vx) * 0.4));
    if (b.y < r) (bash(-b.vy), (b.y = r), (b.vy = Math.abs(b.vy) * 0.4));
    if (b.y > ARENA - r) (bash(b.vy), (b.y = ARENA - r), (b.vy = -Math.abs(b.vy) * 0.4));

    // gadget
    b.gcd -= dt;
    if (inp.gad !== b.gadSeen) {
      b.gadSeen = inp.gad;
      if (b.gcd <= 0) this.useGadget(b);
    }
  }

  private useGadget(b: Bot) {
    const g = gadget(b.build);
    b.gcd = g.cd;
    if (g.id === 'boost') {
      b.boostT = 0.35;
      b.rammed.clear();
    } else if (g.id === 'shield') b.shieldT = 2;
    else if (g.id === 'repair') b.hp = Math.min(b.max, b.hp + b.max * 0.2);
    else if (g.id === 'mine') {
      const r = body(b.build).r + 22;
      this.mines.push({ x: b.x - Math.cos(b.a) * r, y: b.y - Math.sin(b.a) * r, owner: b.id, arm: 0.6 });
    }
  }

  private collide() {
    const alive = this.bots.filter(b => b.alive);
    for (let i = 0; i < alive.length; i++)
      for (let j = i + 1; j < alive.length; j++) {
        const p = alive[i],
          q = alive[j];
        const rp = body(p.build).r,
          rq = body(q.build).r;
        const d = dist(p.x, p.y, q.x, q.y);
        if (d >= rp + rq || d === 0) continue;
        const nx = (q.x - p.x) / d,
          ny = (q.y - p.y) / d;
        const over = rp + rq - d;
        const mp = body(p.build).mass,
          mq = body(q.build).mass;
        p.x -= nx * over * (mq / (mp + mq));
        p.y -= ny * over * (mq / (mp + mq));
        q.x += nx * over * (mp / (mp + mq));
        q.y += ny * over * (mp / (mp + mq));
        // ramming with turbo
        for (const [a, o, sx] of [
          [p, q, 1],
          [q, p, -1],
        ] as [Bot, Bot, number][]) {
          if (a.boostT > 0 && !a.rammed.has(o.id)) {
            a.rammed.add(o.id);
            this.hurt(o, 12, a.id, nx * sx * 500, ny * sx * 500);
            this.events.push([0, (p.x + q.x) / 2, (p.y + q.y) / 2]);
          }
        }
      }
  }

  /** Robots in front of b within reach, inside a half-angle cone. */
  private inFront(b: Bot, reach: number, cone: number) {
    const r = body(b.build).r;
    return this.bots.filter(o => {
      if (!o.alive || o.id === b.id) return false;
      const ro = body(o.build).r;
      const d = dist(b.x, b.y, o.x, o.y);
      if (d > r + ro + reach) return false;
      return Math.abs(angDiff(b.a, Math.atan2(o.y - b.y, o.x - b.x))) < cone + Math.atan2(ro, d);
    });
  }

  private fight(b: Bot, dt: number) {
    const w = weapon(b.build);
    b.cd -= dt;
    b.firing = false;
    const atk = b.input.atk && this.t >= 0;
    const fx = Math.cos(b.a),
      fy = Math.sin(b.a);
    if (w.kind === 'hold') {
      b.firing = atk;
      if (atk) {
        const cone = w.id === 'flame' ? 0.45 : 0.6;
        for (const o of this.inFront(b, w.range, cone)) {
          this.hurt(o, w.dmg * dt, b.id, fx * w.knock * dt * 10, fy * w.knock * dt * 10);
          if (Math.random() < dt * 12) this.events.push([0, (b.x + o.x) / 2, (b.y + o.y) / 2]);
        }
      }
    } else if (w.kind === 'melee') {
      if (b.swing > 0) {
        b.swing += dt / (w.id === 'hammer' ? 0.42 : 0.3);
        // the hammer lands halfway through its swing; the flipper flips right away
        const landAt = w.id === 'hammer' ? 0.5 : 0.05;
        if (!b.hitDone && b.swing >= landAt) {
          b.hitDone = true;
          const hits = this.inFront(b, w.range, 0.75);
          for (const o of hits) this.hurt(o, w.dmg, b.id, fx * w.knock, fy * w.knock);
          const ex = b.x + fx * (body(b.build).r + w.range * 0.6),
            ey = b.y + fy * (body(b.build).r + w.range * 0.6);
          this.events.push([w.id === 'hammer' ? 8 : 5, ex, ey]);
        }
        if (b.swing >= 1) b.swing = 0;
      } else if (atk && b.cd <= 0) {
        b.cd = w.cd;
        b.swing = 0.001;
        b.hitDone = false;
      }
    } else if (atk && b.cd <= 0) {
      b.cd = w.cd;
      b.swing = 0.001;
      // a little aim help: lock onto the closest robot near where you're facing
      let aim = b.a,
        best = 0.5;
      for (const o of this.bots) {
        if (!o.alive || o.id === b.id) continue;
        const d = dist(b.x, b.y, o.x, o.y);
        if (d > w.range) continue;
        const da = Math.abs(angDiff(b.a, Math.atan2(o.y - b.y, o.x - b.x)));
        if (da < best) {
          best = da;
          aim = Math.atan2(o.y - b.y, o.x - b.x);
        }
      }
      const rocket = w.id === 'rocket';
      const sp = rocket ? 430 : 720;
      const r = body(b.build).r + 10;
      this.shots.push({
        kind: rocket ? 1 : 0,
        x: b.x + Math.cos(aim) * r,
        y: b.y + Math.sin(aim) * r,
        vx: Math.cos(aim) * sp,
        vy: Math.sin(aim) * sp,
        owner: b.id,
        life: w.range / sp,
      });
      this.events.push([rocket ? 7 : 6, b.x, b.y]);
    }
    if (w.kind === 'shot' && b.swing > 0) {
      b.swing += dt / Math.min(w.cd, 0.3);
      if (b.swing >= 1) b.swing = 0;
    }
  }

  private moveShots(dt: number) {
    const keep: Shot[] = [];
    for (const s of this.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      let hit = s.life <= 0 || s.x < 0 || s.y < 0 || s.x > ARENA || s.y > ARENA;
      if (!hit)
        for (const o of this.bots) {
          if (!o.alive || o.id === s.owner) continue;
          if (dist(s.x, s.y, o.x, o.y) < body(o.build).r + 6) {
            hit = true;
            if (s.kind === 0) {
              const sp = Math.hypot(s.vx, s.vy);
              this.hurt(o, 6, s.owner, (s.vx / sp) * 70, (s.vy / sp) * 70);
              this.events.push([0, s.x, s.y]);
            }
            break;
          }
        }
      if (hit && s.kind === 1) this.boom(s.x, s.y, 85, 20, 420, s.owner);
      if (!hit) keep.push(s);
    }
    this.shots = keep;
  }

  private moveMines(dt: number) {
    const keep: Mine[] = [];
    for (const m of this.mines) {
      m.arm -= dt;
      let gone = false;
      if (m.arm <= 0)
        for (const o of this.bots) {
          if (!o.alive || (o.id === m.owner && m.arm > -1.5)) continue;
          if (dist(m.x, m.y, o.x, o.y) < body(o.build).r + 14) {
            this.boom(m.x, m.y, 75, 22, 520, m.owner);
            gone = true;
            break;
          }
        }
      if (m.arm < -25) gone = true;
      if (!gone) keep.push(m);
    }
    this.mines = keep.slice(-24);
  }

  private boom(x: number, y: number, rad: number, dmg: number, knock: number, from: number) {
    this.events.push([1, x, y]);
    for (const o of this.bots) {
      if (!o.alive) continue;
      const d = dist(x, y, o.x, o.y);
      if (d > rad + body(o.build).r) continue;
      const f = 1 - Math.max(0, d - body(o.build).r) / rad;
      const nx = d ? (o.x - x) / d : 1,
        ny = d ? (o.y - y) / d : 0;
      this.hurt(o, dmg * (0.5 + 0.5 * f), from, nx * knock * f, ny * knock * f);
    }
  }

  private hazards(b: Bot) {
    if (this.t < 0 || !this.pit) return;
    if (dist(b.x, b.y, MID, MID) < this.pit - body(b.build).r * 0.35) {
      b.fell = true;
      this.events.push([9, b.x, b.y]);
      const from = this.t - b.lastHitT < 3 ? b.lastHitBy : -1;
      this.knockOut(b, from);
    }
  }

  private hurt(o: Bot, dmg: number, from: number, kx: number, ky: number) {
    if (!o.alive) return;
    if (o.shieldT > 0) {
      if (dmg >= 1) this.events.push([3, o.x, o.y]);
      return;
    }
    // computer robots hit a little softer, so a solo fight is fair
    const by = from >= 0 ? this.get(from) : undefined;
    if (by && !by.human) dmg *= 0.75 * this.rules.dmg;
    // a gang doesn't hurt its own
    if (by && by !== o && this.rules.team && !by.human && !o.human) dmg *= 0.1;
    const bd = body(o.build);
    const shove = drive(o.build).grip * (bd.id === 'wedge' ? 0.5 : 1) / bd.mass;
    o.vx += kx * shove;
    o.vy += ky * shove;
    o.hp -= dmg;
    if (dmg >= 1) o.hurtT = 0.1;
    if (from >= 0 && from !== o.id) {
      o.lastHitBy = from;
      o.lastHitT = this.t;
      const a = this.get(from);
      if (a) a.dmg += Math.min(dmg, o.hp + dmg);
    }
    if (o.hp <= 0) {
      o.hp = 0;
      this.knockOut(o, from);
    }
  }

  private knockOut(o: Bot, from: number) {
    o.alive = false;
    o.outAt = this.t;
    o.hp = Math.max(0, o.hp);
    if (!o.fell) this.events.push([2, o.x, o.y]);
    const k = from !== o.id ? this.get(from) : undefined;
    if (k) k.kos++;
  }

  // ---- computer robots ----

  private brain(b: Bot, dt: number) {
    b.think -= dt;
    b.retarget -= dt;
    const others = this.bots.filter(o => o.alive && o.id !== b.id && (!this.rules.team || o.human));
    if (!others.length) {
      b.input = { ...b.input, x: 0, y: 0, atk: false };
      return;
    }
    let t = this.get(b.target);
    if (!t || !t.alive || b.retarget <= 0) {
      // mostly the closest, sometimes whoever is weakest
      others.sort((p, q) => dist(b.x, b.y, p.x, p.y) - dist(b.x, b.y, q.x, q.y));
      t = Math.random() < 0.7 ? others[0] : others.reduce((p, q) => (q.hp < p.hp ? q : p));
      b.target = t.id;
      b.retarget = 2 + Math.random() * 2;
    }
    const w = weapon(b.build);
    const r = body(b.build).r,
      rt = body(t.build).r;
    const dx = t.x - b.x,
      dy = t.y - b.y;
    const d = Math.hypot(dx, dy) || 1;
    let mx = dx / d,
      my = dy / d;
    const toT = Math.atan2(dy, dx);
    const facing = Math.abs(angDiff(b.a, toT));

    if (w.kind === 'shot') {
      if (b.cd <= 0.15) {
        // turn to face them for the shot
        mx *= 0.35;
        my *= 0.35;
      } else if (d < 230) {
        mx = -mx;
        my = -my;
      } else if (d < 380) {
        [mx, my] = [-my * b.strafe, mx * b.strafe];
      }
      if (b.think <= 0) {
        b.think = 1.5 + Math.random() * 2;
        if (Math.random() < 0.4) b.strafe = -b.strafe;
      }
    }

    // stay away from the pit and the spikes
    const pdx = b.x - MID,
      pdy = b.y - MID;
    const pd = Math.hypot(pdx, pdy) || 1;
    const danger = this.t > PIT_OPEN - 2 ? Math.max(this.pit, PIT_START) + r + 80 - pd : -1;
    if (danger > 0) {
      const k = Math.min(2.5, danger / 40);
      mx += (pdx / pd) * k;
      my += (pdy / pd) * k;
      // and go around it, not through it
      mx += (-pdy / pd) * b.strafe * 0.6;
      my += (pdx / pd) * b.strafe * 0.6;
    }
    for (const [x, y] of sawsAt(this.t + 0.3, this.rules.saws)) {
      const sd = dist(x, y, b.x, b.y) || 1;
      const near = SAW_R + r + 55 - sd;
      if (near > 0) {
        mx += ((b.x - x) / sd) * (near / 25);
        my += ((b.y - y) / sd) * (near / 25);
      }
    }
    const edge = 60 + r;
    if (b.x < edge) mx += (edge - b.x) / 40;
    if (b.x > ARENA - edge) mx -= (b.x - ARENA + edge) / 40;
    if (b.y < edge) my += (edge - b.y) / 40;
    if (b.y > ARENA - edge) my -= (b.y - ARENA + edge) / 40;

    const m = Math.hypot(mx, my) || 1;
    const sp = Math.min(1, m);
    const reach = d - r - rt;
    let atk = false;
    if (w.kind === 'shot') atk = facing < 0.4 && d < w.range * 0.9;
    else atk = facing < 0.7 && reach < w.range + 8;
    // computer robots are a touch slow to react
    if (atk && Math.random() < 0.15) atk = false;

    let gad = b.input.gad;
    if (b.gcd <= 0 && this.t > 1 && Math.random() < dt * 2) {
      const g = gadget(b.build).id;
      const use =
        (g === 'boost' && w.kind !== 'shot' && facing < 0.3 && reach > 60 && reach < 240 && pd > this.pit + 150) ||
        (g === 'shield' && b.hp < b.max * 0.5 && reach < 90) ||
        (g === 'repair' && b.hp < b.max * 0.7) ||
        (g === 'mine' && reach < 160);
      if (use) gad++;
    }
    b.input = { x: (mx / m) * sp, y: (my / m) * sp, atk, gad };
  }

  // ---- snapshot ----

  snapshot(): Snap {
    const e = this.events;
    this.events = [];
    return {
      t: Math.round(this.t * 100) / 100,
      pit: Math.round(this.pit),
      r: this.bots.map(b => [
        b.id,
        Math.round(b.x),
        Math.round(b.y),
        Math.round(b.a * 100),
        Math.ceil(b.hp),
        (b.alive ? F.alive : 0) |
          (b.shieldT > 0 ? F.shield : 0) |
          (b.boostT > 0 ? F.boost : 0) |
          (b.firing ? F.firing : 0) |
          (b.moving ? F.moving : 0) |
          (b.fell ? F.fell : 0) |
          (b.hurtT > 0 ? F.hurt : 0),
        Math.round(b.swing * 100),
      ]),
      s: this.shots.map(s => [s.kind, Math.round(s.x), Math.round(s.y), Math.round(Math.atan2(s.vy, s.vx) * 100)]),
      m: this.mines.map(m => [Math.round(m.x), Math.round(m.y), m.arm <= 0 ? 1 : 0]),
      e,
    };
  }
}

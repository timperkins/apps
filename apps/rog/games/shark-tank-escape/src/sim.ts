import { BOAT, DIVE, H, JELLY_R, ROUND, jelliesAt, TREASURE, W, collide, inBoat, inKelp, inRock, rng, type Reef } from './world';

// The reef's rules, run by the host's device (or yours, solo): sharks, treasure, bites, scores.
// Each device moves its own diver and reports where it is; this decides everything else.

export interface PlayerView {
  id: number;
  x: number;
  y: number;
  a: number;
  bag: number;
  banked: number;
  /** Seconds of safety left after a bite. */
  inv: number;
  /** How many times a shark has bitten this diver; a device that sees its own go up swims back to the boat. */
  bites: number;
}
export interface SharkView {
  x: number;
  y: number;
  a: number;
  /** 0 cruising, 1 chasing, 2 lunging, 3 chewing */
  mode: number;
  /** Old Bruce. */
  big?: boolean;
}
export interface Treasure {
  id: number;
  x: number;
  y: number;
  k: number;
}
export interface Frame {
  t: number;
  players: PlayerView[];
  sharks: SharkView[];
  treasures: Treasure[];
}

interface Shark extends SharkView {
  lunge: number;
  cd: number;
  eat: number;
  wx: number;
  wy: number;
  wt: number;
}

export const COUNTDOWN = 3;
const SENSE = 460;
const BITE = 28;
const SAFE_AFTER_BITE = 3;

export const sharkSpeed = (t: number) => (122 + Math.min(1, Math.max(0, t) / ROUND) * 58) * DIVE.pace;

export class Sim {
  t = -COUNTDOWN;
  players = new Map<number, PlayerView>();
  sharks: Shark[] = [];
  treasures: Treasure[] = [];
  private nextT = 1;
  private spawnTimer = 0;
  private r: () => number;

  constructor(
    public reef: Reef,
    seed: number,
    ids: number[],
  ) {
    this.r = rng(seed ^ 0x5a17);
    for (const id of ids) this.players.set(id, { id, x: BOAT.x, y: BOAT.y, a: Math.PI / 2, bag: 0, banked: 0, inv: 0, bites: 0 });
    for (let i = 0; i < 10 + ids.length * 3; i++) this.spawnTreasure();
    for (let i = 0; i < DIVE.sharks; i++) this.addShark(i === 0 && DIVE.bruce);
  }

  get over() {
    return this.t >= ROUND;
  }

  /** Where a diver says it is. */
  setPos(id: number, x: number, y: number, a: number) {
    const p = this.players.get(id);
    if (!p) return;
    p.x = x;
    p.y = y;
    p.a = a;
  }

  drop(id: number) {
    this.players.delete(id);
  }

  private wantSharks() {
    const n = this.players.size;
    return DIVE.sharks + Math.floor((n - 1) / 3) + Math.min(2, Math.floor(Math.max(0, this.t) / DIVE.every));
  }

  private addShark(big = false) {
    // a new shark swims in from the deep end, away from everyone
    let best = { x: W / 2, y: H - 60 },
      bestD = -1;
    for (let i = 0; i < 8; i++) {
      const c = { x: 80 + this.r() * (W - 160), y: H - 40 - this.r() * 120 };
      if (inRock(this.reef, c.x, c.y, 35)) continue;
      const d = Math.min(...[...this.players.values()].map(p => Math.hypot(p.x - c.x, p.y - c.y)), 1e9);
      if (d > bestD) {
        bestD = d;
        best = c;
      }
    }
    this.sharks.push({ ...best, big, a: -Math.PI / 2, mode: 0, lunge: 0, cd: 1, eat: 0, wx: best.x, wy: best.y - 200, wt: 0 });
  }

  private spawnTreasure(x?: number, y?: number, k?: number) {
    if (x === undefined || y === undefined) {
      for (let i = 0; i < 20; i++) {
        const cx = 40 + this.r() * (W - 80),
          cy = 230 + this.r() * (H - 270);
        if (inRock(this.reef, cx, cy, 18) || inKelp(this.reef, cx, cy)) continue;
        x = cx;
        y = cy;
        break;
      }
      if (x === undefined || y === undefined) return;
      // the deeper you go, the better the treasure
      const deep = (y - 230) / (H - 270),
        roll = this.r();
      k = roll < 0.03 + deep * 0.14 ? 2 : roll < 0.3 + deep * 0.15 ? 1 : 0;
    }
    this.treasures.push({ id: this.nextT++, x, y, k: k ?? 0 });
  }

  step(dt: number) {
    this.t += dt;
    if (this.t < 0 || this.over) return;
    const players = [...this.players.values()];

    // treasure: keep the reef stocked
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.7;
      if (this.treasures.length < 10 + players.length * 3) this.spawnTreasure();
    }

    for (const p of players) {
      p.inv = Math.max(0, p.inv - dt);
      if (inBoat(p.x, p.y) && p.bag > 0) {
        p.banked += p.bag;
        p.bag = 0;
      }
      for (let i = this.treasures.length - 1; i >= 0; i--) {
        const tr = this.treasures[i];
        if (Math.hypot(tr.x - p.x, tr.y - p.y) < 16 + TREASURE[tr.k].r) {
          p.bag += TREASURE[tr.k].value;
          this.treasures.splice(i, 1);
        }
      }
    }

    if (this.sharks.length < this.wantSharks()) this.addShark();

    const jellies = jelliesAt(this.reef, this.t);
    for (const p of players)
      if (p.inv <= 0 && !inBoat(p.x, p.y) && jellies.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < JELLY_R + 12)) this.bite(p);

    for (const s of this.sharks) {
      const speed = sharkSpeed(this.t) * (s.big ? 0.86 : 1),
        jaw = s.big ? 1.9 : 1;
      s.cd = Math.max(0, s.cd - dt);
      s.eat = Math.max(0, s.eat - dt);
      s.lunge = Math.max(0, s.lunge - dt);
      // who can it see? not divers hiding in kelp (unless right on top), in the boat, or just bitten
      let target: PlayerView | null = null,
        td = SENSE;
      if (s.eat <= 0)
        for (const p of players) {
          if (p.inv > 0 || inBoat(p.x, p.y)) continue;
          const d = Math.hypot(p.x - s.x, p.y - s.y);
          if (inKelp(this.reef, p.x, p.y) && d > 55) continue;
          // other sharks' targets count a bit further, so they spread out
          const busy = this.sharks.some(o => o !== s && o.mode && Math.hypot(o.x - p.x, o.y - p.y) < 160) ? 120 : 0;
          if (d + busy < td) {
            td = d + busy;
            target = p;
          }
        }
      let gx: number, gy: number;
      if (target) {
        gx = target.x;
        gy = target.y;
        const d = Math.hypot(gx - s.x, gy - s.y);
        if (d < 135 * jaw && s.cd <= 0 && s.lunge <= 0) {
          s.lunge = 0.45;
          s.cd = 2.3;
        }
      } else {
        s.wt -= dt;
        if (s.wt <= 0 || Math.hypot(s.wx - s.x, s.wy - s.y) < 60) {
          s.wt = 4 + this.r() * 4;
          s.wx = 80 + this.r() * (W - 160);
          s.wy = 260 + this.r() * (H - 320);
        }
        gx = s.wx;
        gy = s.wy;
      }
      // turn toward the goal, but not instantly: a quick sideways dodge makes a shark overshoot
      const want = Math.atan2(gy - s.y, gx - s.x);
      let da = want - s.a;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const turn = (s.lunge > 0 ? 1.4 : target ? 2.6 : 1.4) * dt;
      s.a += Math.max(-turn, Math.min(turn, da));
      const v = s.eat > 0 ? speed * 0.25 : s.lunge > 0 ? 300 : target ? speed : speed * 0.6;
      s.x += Math.cos(s.a) * v * dt;
      s.y += Math.sin(s.a) * v * dt;
      collide(this.reef, s, 32);
      // sharks don't come near the boat
      const bd = Math.hypot(s.x - BOAT.x, s.y - BOAT.y),
        keep = BOAT.r + 55;
      if (bd < keep) {
        s.x = BOAT.x + ((s.x - BOAT.x) / bd) * keep;
        s.y = BOAT.y + ((s.y - BOAT.y) / bd) * keep;
      }
      s.mode = s.eat > 0 ? 3 : s.lunge > 0 ? 2 : target ? 1 : 0;

      // bite
      if (s.eat > 0) continue;
      const hx = s.x + Math.cos(s.a) * 46 * jaw,
        hy = s.y + Math.sin(s.a) * 46 * jaw;
      for (const p of players) {
        if (p.inv > 0 || inBoat(p.x, p.y)) continue;
        if (Math.hypot(p.x - hx, p.y - hy) < BITE * jaw || Math.hypot(p.x - s.x, p.y - s.y) < BITE * jaw) {
          this.bite(p);
          s.eat = 1.3;
          s.lunge = 0;
          s.cd = 1.5;
          break;
        }
      }
    }
  }

  private bite(p: PlayerView) {
    // the bag spills: what you carried sinks to the reef, for anyone brave enough to grab it
    let left = p.bag,
      n = 0;
    const bx = p.x,
      by = p.y;
    while (left > 0 && n < 8) {
      const k = left >= 10 ? 2 : left >= 3 ? 1 : 0;
      left -= TREASURE[k].value;
      const ang = this.r() * Math.PI * 2,
        dist = 45 + this.r() * 50;
      const pt = { x: bx + Math.cos(ang) * dist, y: by + Math.sin(ang) * dist };
      collide(this.reef, pt, 14);
      if (inBoat(pt.x, pt.y)) continue;
      this.spawnTreasure(pt.x, pt.y, k);
      n++;
    }
    p.bag = 0;
    p.inv = SAFE_AFTER_BITE;
    p.bites++;
    p.x = BOAT.x;
    p.y = BOAT.y;
  }

  frame(): Frame {
    return {
      t: this.t,
      players: [...this.players.values()],
      sharks: this.sharks,
      treasures: this.treasures,
    };
  }

  results(): [number, number][] {
    return [...this.players.values()].map(p => [p.id, p.banked]);
  }
}

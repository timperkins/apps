// The race itself: car handling, drifting, boosts, jumps, bumps, rivals' driving and lap counting.
// Pure numbers (no drawing), so it can be run headless to check the rivals can finish.
import { advanced, modOn, perk, type Card } from '../../hub/mods/state';
import { DIFFICULTY, DRIFT_BOOST, DRIFT_LEVELS, GRAVITY, LAPS, type CarDef } from './data';
import { locate, nearest, wrapAngle, type Track } from './track';

/** The cards Advanced mode offers after every lap. */
export const CARDS: Card[] = [
  { id: 'engine', icon: '🏎️', name: 'Bigger engine', note: 'Drive 6% faster.', max: 4 },
  { id: 'tank', icon: '🔥', name: 'Bigger tank', note: 'Nitro lasts half as long again.', max: 3 },
  { id: 'grip', icon: '🛞', name: 'Sticky tires', note: 'Turn sharper and slide less.', max: 3 },
  { id: 'magnet', icon: '🧲', name: 'Coin magnet', note: 'Grab coins from much farther away.', max: 2 },
  { id: 'bolt', icon: '⚡', name: 'Bigger bolts', note: 'Your lightning needs one coin less and stops them longer.', max: 3 },
  { id: 'rod', icon: '🗼', name: 'Lightning rod', note: 'The Thunder King can’t zap you.', max: 1 },
];

export interface Input {
  steer: number; // -1 left … 1 right
  gas: boolean;
  brake: boolean;
  drift: boolean;
  nitro: boolean;
}

export interface Car {
  id: number;
  name: string;
  color: string;
  def: CarDef;
  player: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  h: number; // heading: forward is (sin h, cos h)
  steer: number; // smoothed steering, for the wheels
  speed: number; // forward speed
  slip: number; // sideways speed, for smoke
  air: boolean;
  airT: number;
  drift: number; // 0, or -1/1 for the drift direction
  driftT: number;
  driftLvl: number;
  boostT: number;
  boostLvl: number; // which colour the flames are
  nitro: number; // 0..1
  nitroOn: boolean;
  idx: number;
  lap: number;
  half: boolean;
  lapStart: number;
  lastLap: number;
  bestLap: number;
  finished: boolean;
  finishTime: number;
  place: number;
  wrongT: number;
  // rivals only
  laneOff: number;
  laneT: number;
  skill: number;
  aiNitroT: number;
  braking: boolean;
  /** Seconds left of being zapped (Advanced mode). */
  zapT: number;
  /** A friend's car: it drives on their device, and only shows up here. */
  remote?: boolean;
  /** The Thunder King, the boss rival in Advanced mode. */
  king?: boolean;
}

/** Things that happened this step, for sounds and sparks. */
export interface SimEvent {
  kind: 'wall' | 'bump' | 'land' | 'pad' | 'miniturbo' | 'lap' | 'finish' | 'coin' | 'driftLvl' | 'nitro' | 'zap' | 'warn' | 'charge';
  car: Car;
  power?: number;
  x?: number;
  z?: number;
}

export interface Coin {
  x: number;
  y: number;
  z: number;
  i: number;
  takenT: number; // seconds until it comes back
}

export class Race {
  cars: Car[] = [];
  coins: Coin[] = [];
  time = -3.5; // counts up from the countdown; the race starts at 0
  events: SimEvent[] = [];
  done = false;
  /** Coins saved up for the next lightning bolt. */
  charge = 0;
  private kingT = 14;
  private warned = false;
  diff = DIFFICULTY[1];
  /** Rivals ease off when far ahead and push when far behind. Off: they just drive. */
  close = true;

  constructor(public tr: Track) {
    for (const [d, side] of tr.def.coins) {
      for (let k = 0; k < 5; k++) {
        const i = (Math.round(d / tr.step) + k * 4) % tr.n;
        const off = side * tr.hw * 0.5;
        this.coins.push({ x: tr.px[i] - tr.tz[i] * off, y: tr.py[i] + 1.2, z: tr.pz[i] + tr.tx[i] * off, i, takenT: 0 });
      }
    }
  }

  addCar(def: CarDef, name: string, color: string, player: boolean, slot: number) {
    const tr = this.tr;
    // Grid: two columns behind the line, 9 m apart.
    const row = Math.floor(slot / 2);
    const i = (tr.n - 6 - row * 5) % tr.n;
    const side = (slot % 2 ? 1 : -1) * tr.hw * 0.4;
    const car: Car = {
      id: this.cars.length, name, color, def, player,
      x: tr.px[i] - tr.tz[i] * side, z: tr.pz[i] + tr.tx[i] * side, y: tr.py[i], vx: 0, vz: 0, vy: 0,
      h: Math.atan2(tr.tx[i], tr.tz[i]), steer: 0, speed: 0, slip: 0, air: false, airT: 0,
      drift: 0, driftT: 0, driftLvl: 0, boostT: 0, boostLvl: 0, nitro: 0.35, nitroOn: false,
      idx: i, lap: 0, half: true, lapStart: 0, lastLap: 0, bestLap: 0, finished: false, finishTime: 0, place: slot + 1, wrongT: 0,
      laneOff: side, laneT: 0, skill: 1, aiNitroT: 3 + Math.random() * 5, braking: false, zapT: 0,
    };
    this.cars.push(car);
    return car;
  }

  progress(c: Car) {
    return c.finished ? 1e9 - c.finishTime : (c.lap - 1) * this.tr.n + c.idx;
  }

  step(dt: number, playerInput: Input) {
    this.time += dt;
    const racing = this.time >= 0;
    const player = this.cars.find((c) => c.player);
    for (const c of this.cars) {
      if (c.remote) continue;
      let input: Input;
      if (!racing) input = { steer: 0, gas: false, brake: false, drift: false, nitro: false };
      else if (c.player && !c.finished) input = playerInput;
      else input = this.drive(c, player, dt);
      this.move(c, input, dt);
    }
    if (!(modOn('ghost') && player)) this.bumps();
    if (racing) this.rank();
    if (racing && player && !player.finished && advanced()) this.storm(player, dt);
    for (const coin of this.coins) if (coin.takenT > 0) coin.takenT -= dt;
  }

  /** Coins your next bolt needs. */
  get boltCost() { return Math.max(2, 5 - perk('bolt')); }

  private zap(c: Car, secs: number) {
    c.zapT = secs;
    c.drift = 0;
    c.boostT = 0;
    this.events.push({ kind: 'zap', car: c });
  }

  /** Your coins turn into lightning, and the Thunder King throws some back when you're ahead of him. */
  private storm(p: Car, dt: number) {
    if (this.charge >= this.boltCost) {
      const gap = (c: Car) => this.progress(c) - this.progress(p);
      const others = this.cars.filter((c) => c !== p && !c.finished && c.zapT <= 0);
      const ahead = others.filter((c) => gap(c) > 0).sort((a, b) => gap(a) - gap(b));
      const target = ahead[0] ?? others.sort((a, b) => gap(b) - gap(a))[0];
      if (target) { this.charge = 0; this.zap(target, 1.6 + perk('bolt') * 0.5); }
    }
    const king = this.cars.find((c) => c.king);
    if (!king || king.finished || perk('rod')) return;
    if (this.progress(p) <= this.progress(king)) { this.kingT = Math.max(this.kingT, 5); this.warned = false; return; }
    this.kingT -= dt;
    if (this.kingT < 1.6 && !this.warned) { this.warned = true; this.events.push({ kind: 'warn', car: p }); }
    if (this.kingT > 0) return;
    this.kingT = 13;
    this.warned = false;
    if (p.drift !== 0 || p.air || modOn('god')) this.events.push({ kind: 'charge', car: p, power: -1 });
    else this.zap(p, 0.9);
  }

  /** Let the computer drive a car (used for testing). */
  autoDrive(c: Car): Input {
    return this.drive(c, undefined, 1 / 60);
  }

  /** The rivals' driver: aim at a point ahead in their lane, slow for sharp turns. */
  private drive(c: Car, player: Car | undefined, dt: number): Input {
    const tr = this.tr;
    c.laneT -= dt;
    if (c.laneT <= 0) {
      c.laneT = 2 + Math.random() * 3;
      c.laneOff = (Math.random() * 2 - 1) * tr.hw * 0.55;
    }
    const look = Math.round((10 + Math.max(0, c.speed) * 0.45) / tr.step);
    const j = (c.idx + look) % tr.n;
    // Hug the inside of turns a little.
    const inside = -Math.sign(tr.curv[j]) * Math.min(tr.hw * 0.4, Math.abs(tr.curv[j]) * 300);
    const off = c.player ? 0 : c.laneOff * 0.6 + inside;
    const tx = tr.px[j] - tr.tz[j] * off, tz = tr.pz[j] + tr.tx[j] * off;
    const want = Math.atan2(tx - c.x, tz - c.z);
    const diff = wrapAngle(want - c.h);
    const steer = Math.max(-1, Math.min(1, -diff * 2.6));
    // Fastest safe speed for the sharpest bend coming up.
    let k = 0;
    const ahead = Math.round((15 + c.speed * 1.4) / tr.step);
    for (let s = 2; s < ahead; s += 2) k = Math.max(k, Math.abs(tr.curv[(c.idx + s) % tr.n]));
    const grip = 30 * this.diff.corner * c.skill * Math.min(1, tr.def.grip + 0.15);
    const safe = k > 0 ? Math.sqrt(grip / k) : 999;
    // Keep the race close: rivals far ahead ease off, rivals far behind push a bit harder.
    let rubber = 1;
    if (this.close && player && !c.player) {
      const gap = (this.progress(c) - this.progress(player)) * tr.step;
      rubber = 1 - Math.max(-0.1, Math.min(0.12, gap / 900));
    }
    const brake = c.speed > safe + 3;
    c.braking = brake;
    let nitro = false;
    if (this.diff.nitro && c.nitro > 0.5 && k < 0.004) {
      c.aiNitroT -= dt;
      if (c.aiNitroT < 0) nitro = true;
      if (c.nitro < 0.1) c.aiNitroT = 4 + Math.random() * 6;
    }
    (c as Car & { rubber?: number }).rubber = rubber;
    return { steer, gas: !brake && c.speed < safe, brake, drift: false, nitro };
  }

  private move(c: Car, inp: Input, dt: number) {
    const tr = this.tr, d = c.def;
    const ai = !c.player || c.finished;
    const mine = c.player && !c.finished;
    if (c.zapT > 0) c.zapT -= dt;
    const speedMul = mine ? (1 + perk('engine') * 0.06) * (modOn('mega') ? 1.35 : 1) : ai ? (modOn('sleepy') ? 0.75 : 1) * this.diff.speed * c.skill * ((c as Car & { rubber?: number }).rubber ?? 1) : 1;
    const grip = tr.def.grip;
    const v0 = c.speed;

    c.steer += (inp.steer - c.steer) * Math.min(1, dt * (ai ? 8 : 10));

    // Boosts
    if (c.boostT > 0) c.boostT -= dt;
    c.nitroOn = inp.nitro && c.nitro > 0.02 && !c.air;
    if (c.nitroOn) c.nitro = Math.max(0, c.nitro - (mine && modOn('nitro') ? 0 : (dt * 0.38) / (mine ? 1 + perk('tank') * 0.5 : 1)));
    if (mine && modOn('nitro')) c.nitro = 1;
    const boosting = c.boostT > 0 || c.nitroOn;
    const top = d.top * speedMul * (boosting ? 1.32 : 1) * (c.zapT > 0 ? 0.35 : 1);

    // Drifting: hold drift while turning at speed.
    if (c.drift === 0 && inp.drift && Math.abs(inp.steer) > 0.25 && v0 > 14 && !c.air) {
      c.drift = Math.sign(inp.steer);
      c.driftT = 0;
      c.driftLvl = 0;
      c.vy = 3.2; // little hop
      c.y += 0.05;
      c.air = true;
    }
    if (c.drift !== 0 && (!inp.drift || v0 < 9)) {
      if (c.driftLvl > 0 && v0 >= 9) {
        c.boostT = Math.max(c.boostT, DRIFT_BOOST[c.driftLvl]);
        c.boostLvl = c.driftLvl;
        this.events.push({ kind: 'miniturbo', car: c, power: c.driftLvl });
      }
      c.drift = 0;
      c.driftLvl = 0;
    }

    // Turning
    const speedTurn = Math.min(1, Math.abs(v0) / 10) / (1 + Math.abs(v0) / 90);
    let yaw: number;
    if (c.drift !== 0) {
      const agree = c.steer * c.drift; // -1 wide … 1 tight
      yaw = c.drift * d.turn * (0.7 + 0.55 * agree) * speedTurn * 1.2;
      c.driftT += dt * (0.7 + 0.5 * Math.max(0, agree));
      const lvl = c.driftT > DRIFT_LEVELS[2] ? 3 : c.driftT > DRIFT_LEVELS[1] ? 2 : c.driftT > DRIFT_LEVELS[0] ? 1 : 0;
      if (lvl > c.driftLvl) {
        c.driftLvl = lvl;
        this.events.push({ kind: 'driftLvl', car: c, power: lvl });
      }
      c.nitro = Math.min(1, c.nitro + dt * 0.07);
    } else {
      yaw = c.steer * d.turn * speedTurn * (v0 < 0 ? -1 : 1);
    }
    if (mine) yaw *= 1 + perk('grip') * 0.07;
    c.h -= yaw * dt * (c.air && c.airT > 0.3 ? 0.4 : 1);

    // Split the velocity along the new heading.
    const fx = Math.sin(c.h), fz = Math.cos(c.h);
    const rx = -Math.cos(c.h), rz = Math.sin(c.h); // right
    let vf = c.vx * fx + c.vz * fz;
    let vl = c.vx * rx + c.vz * rz;

    if (!c.air) {
      if (inp.gas) {
        if (vf < top) vf += d.accel * (boosting ? 1.6 : 1) * Math.max(0.15, 1 - Math.max(0, vf) / top) * dt * (vf < 0 ? 2 : 1);
        else vf += (top - vf) * 1.2 * dt;
      } else if (inp.brake) {
        vf -= (vf > 0 ? 38 : 14) * dt;
        if (vf < -14) vf = -14;
      } else {
        vf -= vf * 0.35 * dt + Math.sign(vf) * 2 * dt;
        if (vf > top) vf += (top - vf) * 1.2 * dt;
      }
      if (boosting && vf < top) vf += 22 * dt;
    }

    // Sideways grip: low while drifting, so the car slides. Most of the sideways speed the tyres
    // take away turns into forward speed, so cornering doesn't feel like hitting the brakes.
    const g = c.air ? 0.3 : c.drift !== 0 ? 2.6 : d.grip * grip * (mine ? 1 + perk('grip') * 0.25 + (modOn('glue') ? 1.5 : 0) : 1);
    const vl0 = vl;
    vl *= Math.exp(-g * dt);
    if (!c.air && vf > 0) vf = Math.sqrt(vf * vf + (vl0 * vl0 - vl * vl) * (c.drift !== 0 ? 0.9 : 0.75));
    if (vf > top * 1.05 && !boosting) vf += (top - vf) * 2 * dt;

    c.vx = fx * vf + rx * vl;
    c.vz = fz * vf + rz * vl;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.speed = vf;
    c.slip = vl;

    // Where are we on the track?
    const prevIdx = c.idx;
    c.idx = nearest(tr, c.x, c.z, c.idx);
    const loc = locate(tr, c.idx, c.x, c.z);

    // Walls
    const lim = tr.hw - d.wid * 0.5 - 0.2;
    if (Math.abs(loc.side) > lim) {
      const s = Math.sign(loc.side);
      const nx = -tr.tz[c.idx] * s, nz = tr.tx[c.idx] * s; // outward
      const push = Math.abs(loc.side) - lim;
      c.x -= nx * push;
      c.z -= nz * push;
      const vout = c.vx * nx + c.vz * nz;
      if (vout > 0) {
        c.vx -= nx * vout * 1.4;
        c.vz -= nz * vout * 1.4;
        const scrub = Math.min(0.5, vout * 0.02);
        c.vx *= 1 - scrub;
        c.vz *= 1 - scrub;
        // Turn the nose along the wall a bit.
        const along = Math.atan2(tr.tx[c.idx], tr.tz[c.idx]);
        const back = Math.cos(wrapAngle(c.h - along)) < 0 ? along + Math.PI : along;
        c.h += wrapAngle(back - c.h) * Math.min(1, vout * 0.04);
        if (vout > 2.5) this.events.push({ kind: 'wall', car: c, power: vout, x: c.x + nx * d.wid * 0.5, z: c.z + nz * d.wid * 0.5 });
        if (c.drift !== 0 && vout > 6) { c.drift = 0; c.driftLvl = 0; }
      }
    }

    // Height: follow the road, fly off ramps and crests.
    if (c.air) {
      c.vy -= GRAVITY * (mine && modOn('moon') ? 0.4 : 1) * dt;
      c.y += c.vy * dt;
      c.airT += dt;
      if (c.y <= loc.y) {
        if (c.vy < -9) this.events.push({ kind: 'land', car: c, power: -c.vy });
        c.y = loc.y;
        c.vy = 0;
        c.air = false;
        c.airT = 0;
      }
    } else {
      const climb = (loc.y - c.y) / dt;
      if (loc.y < c.y - 0.25) {
        // The road dropped away under us: take off with the speed we were climbing at.
        c.air = true;
        c.y += c.vy * dt;
      } else {
        c.vy = Math.max(-30, Math.min(30, climb));
        c.y = loc.y;
      }
    }

    // Boost pads
    if (!c.air) for (const p of tr.pads) {
      let di = c.idx - p.i;
      if (di < -tr.n / 2) di += tr.n;
      if (di >= 0 && di <= 3 && Math.abs(loc.side - p.side * tr.hw * 0.5) < 4) {
        if (c.boostT < 0.5) this.events.push({ kind: 'pad', car: c });
        c.boostT = Math.max(c.boostT, 1.3);
        c.boostLvl = 0;
      }
    }

    // Coins (only the player collects)
    if (c.player) for (const coin of this.coins) {
      if (coin.takenT > 0) continue;
      if ((coin.x - c.x) ** 2 + (coin.z - c.z) ** 2 < 7 * (1 + perk('magnet') * 3) * (modOn('magnet') ? 20 : 1) && Math.abs(coin.y - 1.2 - c.y) < 3) {
        coin.takenT = 12;
        c.nitro = Math.min(1, c.nitro + 0.06);
        this.charge++;
        this.events.push({ kind: 'coin', car: c, x: coin.x, z: coin.z });
      }
    }

    // Laps: crossing the line forwards after passing the half-way point.
    if (prevIdx > tr.n * 0.4 && prevIdx < tr.n * 0.6) c.half = true;
    if (c.idx > tr.n * 0.4 && c.idx < tr.n * 0.6) c.half = true;
    if (prevIdx > tr.n * 0.85 && c.idx < tr.n * 0.15) {
      if (c.half && !c.finished) {
        c.lap++;
        c.half = false;
        if (c.lap >= 2) {
          c.lastLap = this.time - c.lapStart;
          if (!c.bestLap || c.lastLap < c.bestLap) c.bestLap = c.lastLap;
        }
        c.lapStart = this.time;
        if (c.lap > LAPS) {
          c.finished = true;
          c.finishTime = this.time;
          this.events.push({ kind: 'finish', car: c });
        } else if (c.lap >= 2) this.events.push({ kind: 'lap', car: c });
      }
    } else if (prevIdx < tr.n * 0.15 && c.idx > tr.n * 0.85 && !c.finished) {
      c.lap--;
      c.half = true;
    }

    // Wrong way?
    const along = c.vx * tr.tx[c.idx] + c.vz * tr.tz[c.idx];
    c.wrongT = along < -4 ? c.wrongT + dt : 0;
  }

  private bumps() {
    const cs = this.cars;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      const A = cs[a], B = cs[b];
      const dx = B.x - A.x, dz = B.z - A.z;
      const r = (A.def.wid + B.def.wid) * 0.5 + 0.5;
      const d2 = dx * dx + dz * dz;
      if (d2 > r * r || Math.abs(A.y - B.y) > 2) continue;
      // Cars are longer than wide: squash the gap along each car's length.
      const d = Math.sqrt(d2) || 0.01;
      const nx = dx / d, nz = dz / d;
      const over = r - d;
      const ma = A.def.mass, mb = B.def.mass;
      A.x -= nx * over * (mb / (ma + mb));
      A.z -= nz * over * (mb / (ma + mb));
      B.x += nx * over * (ma / (ma + mb));
      B.z += nz * over * (ma / (ma + mb));
      const rv = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
      if (rv < 0) {
        const j = (-1.6 * rv) / (1 / ma + 1 / mb);
        A.vx -= (j / ma) * nx;
        A.vz -= (j / ma) * nz;
        B.vx += (j / mb) * nx;
        B.vz += (j / mb) * nz;
        if (-rv > 2) this.events.push({ kind: 'bump', car: A.player ? A : B, power: -rv, x: A.x + nx * d * 0.5, z: A.z + nz * d * 0.5 });
      }
    }
  }

  private rank() {
    const order = [...this.cars].sort((a, b) => this.progress(b) - this.progress(a));
    order.forEach((c, i) => (c.place = i + 1));
  }

  /** Finishing order for the results: finished cars by time, the rest guessed from the gap. */
  results() {
    const tr = this.tr;
    const leaderSpeed = 50;
    return [...this.cars]
      .map((c) => {
        let t = c.finishTime;
        if (!c.finished) {
          const left = (LAPS + 1 - c.lap) * tr.n - c.idx;
          t = this.time + (left * tr.step) / leaderSpeed;
        }
        return { car: c, time: t, guessed: !c.finished };
      })
      .sort((a, b) => a.time - b.time);
  }
}

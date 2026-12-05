// O&D rules: you, the stealers who try to take your money, the cops, the jail breakout and the cop job.
// No DOM here, so the whole game can be stepped headless.
import * as D from './data';
import { World, type Spot } from './world';

const TS = D.TS;

export type Kind = 'stealer' | 'cop' | 'buddy';
export type State = 'wander' | 'stalk' | 'flee' | 'stunned' | 'jailed' | 'gone' | 'patrol' | 'chase' | 'chasePlayer' | 'follow' | 'tackle';

export interface Person {
  id: number;
  kind: Kind;
  name: string;
  x: number; y: number; r: number;
  face: number; // radians
  step: number; // walk animation
  state: State;
  timer: number;
  tx: number; ty: number;
  carry: number;
  hp: number;
  stun: number;
  target: number; // id of who they're after
  say: string; sayT: number; sayCd: number;
  stuck: number; detour: number; detourAng: number;
  cooldown: number;
  jailedAt: number;
}

export interface Input {
  mx: number; my: number; // -1..1
  run: boolean;
  action: boolean; // pressed this frame
  interact: boolean;
  tank: boolean;
  mask: boolean;
}

export interface Save {
  money: number;
  active: number; // seconds of active cop work, ever
  duty: number; // seconds on duty, ever
  catches: number;
  shirt: boolean;
  gear: boolean;
  tank: boolean;
  mask: boolean;
  everCop: boolean;
}

export type GameEvent =
  | { type: 'toast'; text: string; big?: boolean }
  | { type: 'sound'; name: 'coin' | 'hurt' | 'catch' | 'whistle' | 'reward' | 'shoot' | 'alarm' | 'free' | 'pop' | 'job' };

export interface Popup { x: number; y: number; text: string; t: number; color: string }
export interface Puff { x: number; y: number; t: number; color: string }
export interface Coin { x: number; y: number; v: number; bob: number }
export interface Shell { x: number; y: number; vx: number; vy: number; t: number }

const STEALER_NAMES = ['Sneaky Sam', 'Grabby Gus', 'Slick Rick', 'Pocket Pete', 'Sticky Stan', 'Fast Fran', 'Shifty Sid', 'Nabby Nell', 'Swipey Sue', 'Lefty Lou', 'Quick Quinn', 'Moe the Mitt'];
const COP_NAMES = ['Officer Ray', 'Officer Dee', 'Sergeant Bo', 'Officer Kim', 'Officer Max', 'Officer Jo'];

export function freshSave(): Save {
  return { money: 20, active: 0, duty: 0, catches: 0, shirt: false, gear: false, tank: false, mask: false, everCop: false };
}

export class Game {
  world = new World();
  time = 0;
  rand: () => number;
  save: Save;
  people: Person[] = [];
  coins: Coin[] = [];
  shells: Shell[] = [];
  popups: Popup[] = [];
  puffs: Puff[] = [];
  events: GameEvent[] = [];
  nextId = 1;

  player = {
    x: 0, y: 0, face: Math.PI / 2, step: 0, moving: false,
    hearts: D.MAX_HEARTS, regen: 0, stamina: D.STAMINA_MAX, invuln: 0,
    onDuty: false, inTank: false, shellCd: 0, grabT: 0,
  };
  lastActive = -99;
  shiftActive = 0;
  buddyId = 0;
  copsChase = 0;
  breakout: { t: number; idx: number } | null = null;
  coinTimer = 0;

  constructor(save: Save, seed = Date.now()) {
    let s = seed >>> 0 || 1;
    this.rand = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    this.save = save;
    if (save.tank) this.world.openGate();
    this.player.x = this.world.home.x;
    this.player.y = this.world.home.y;
    for (let i = 0; i < D.COP_COUNT; i++) {
      const p = this.spawn('cop', this.world.randomRoad(this.rand, false));
      p.name = COP_NAMES[i % COP_NAMES.length];
    }
    // first cop starts by the station so you meet one
    const c0 = this.people[0];
    c0.x = this.world.policeDoor.x + 30; c0.y = this.world.policeDoor.y + 40;
    for (let i = 0; i < this.stealerTarget(); i++) {
      const p = this.spawn('stealer', this.world.randomRoad(this.rand, this.world.gateOpen));
      if (this.dist(p, this.player) < 10 * TS) { p.x = this.world.exits()[0].x; p.y = this.world.exits()[0].y; }
    }
    for (let i = 0; i < 14; i++) this.spawnCoin();
  }

  get smart() { return this.save.tank; }
  /** Speed multiplier for stealers once they're "2x more smart and harder". */
  get sm() { return this.smart ? 1.22 : 1; }
  stealerTarget() { return this.smart ? D.STEALER_COUNT * 2 : D.STEALER_COUNT; }
  get buddy() { return this.people.find((p) => p.id === this.buddyId); }

  spawn(kind: Kind, at: Spot): Person {
    const p: Person = {
      id: this.nextId++, kind, name: kind === 'stealer' ? STEALER_NAMES[Math.floor(this.rand() * STEALER_NAMES.length)] : '',
      x: at.x, y: at.y, r: 10, face: 0, step: 0,
      state: kind === 'cop' ? 'patrol' : kind === 'buddy' ? 'follow' : 'wander', timer: 0,
      tx: at.x, ty: at.y, carry: 0, hp: this.stealerHp(), stun: 0, target: 0,
      say: '', sayT: 0, sayCd: 2 + this.rand() * 4, stuck: 0, detour: 0, detourAng: 0, cooldown: 3, jailedAt: 0,
    };
    this.people.push(p);
    return p;
  }
  stealerHp() { return this.smart ? D.SMART_MULT : 1; }

  dist(a: { x: number; y: number }, b: { x: number; y: number }) { return Math.hypot(a.x - b.x, a.y - b.y); }
  toast(text: string, big = false) { this.events.push({ type: 'toast', text, big }); }
  sound(name: Extract<GameEvent, { type: 'sound' }>['name']) { this.events.push({ type: 'sound', name }); }
  popup(x: number, y: number, text: string, color = '#ffe14a') { this.popups.push({ x, y, text, t: 1.4, color }); }
  puff(x: number, y: number, color = '#ffffff') { this.puffs.push({ x, y, t: 0.6, color }); }
  playerR() { return this.player.inTank ? D.TANK_R : D.PLAYER_R; }
  addMoney(v: number) {
    this.save.money = Math.max(0, Math.round(this.save.money + v));
  }

  // ───────────────────────── step ─────────────────────────
  step(dt: number, inp: Input) {
    this.time += dt;
    this.updatePlayer(dt, inp);
    for (const p of this.people) {
      if (p.sayT > 0) p.sayT -= dt;
      if (p.sayCd > 0) p.sayCd -= dt;
      if (p.kind === 'stealer') this.updateStealer(p, dt);
      else if (p.kind === 'cop') this.updateCop(p, dt);
      else this.updateBuddy(p, dt);
    }
    this.updateShells(dt);
    this.updateCoins(dt);
    this.updateBreakout(dt);
    this.updateDuty(dt);
    if (this.copsChase > 0) {
      this.copsChase -= dt;
      if (this.copsChase <= 0) {
        this.copsChase = 0;
        this.toast('You got away from the cops!');
        for (const c of this.people) if (c.kind === 'cop' && c.state === 'chasePlayer') c.state = 'patrol';
      }
    }
    for (const p of this.popups) { p.t -= dt; p.y -= 30 * dt; }
    this.popups = this.popups.filter((p) => p.t > 0);
    for (const p of this.puffs) p.t -= dt;
    this.puffs = this.puffs.filter((p) => p.t > 0);
  }

  private updatePlayer(dt: number, inp: Input) {
    const pl = this.player;
    const len = Math.hypot(inp.mx, inp.my);
    pl.moving = len > 0.15;
    let speed = D.WALK;
    if (pl.inTank) speed = D.TANK_SPEED;
    else if (inp.run && pl.moving && pl.stamina > 0) { speed = D.RUN; pl.stamina -= dt; }
    else pl.stamina = Math.min(D.STAMINA_MAX, pl.stamina + dt * 0.6);
    if (pl.moving) {
      const k = Math.min(1, len);
      const vx = (inp.mx / len) * speed * k, vy = (inp.my / len) * speed * k;
      this.move(pl, this.playerR(), vx * dt, vy * dt);
      pl.face = Math.atan2(vy, vx);
      pl.step += dt * speed / 22;
      if (pl.onDuty) this.lastActive = this.time;
    }
    if (pl.invuln > 0) pl.invuln -= dt;
    if (pl.shellCd > 0) pl.shellCd -= dt;
    if (pl.grabT > 0) pl.grabT -= dt;
    if (pl.hearts < D.MAX_HEARTS) {
      pl.regen += dt;
      if (pl.regen >= D.HEART_REGEN) { pl.regen = 0; pl.hearts++; }
    }

    if (inp.interact) this.interact();
    if (inp.mask) {
      if (this.save.gear) {
        this.save.mask = !this.save.mask;
        this.toast(this.save.mask ? 'Mask on.' : 'Mask off.');
      } else this.toast('The cops give you a mask after 10 minutes of cop work.');
    }
    if (inp.tank) {
      if (!this.save.tank) this.toast('You can work in a tank after 15 minutes of cop work.');
      else if (!pl.onDuty) this.toast('Get your cop job at the Police Station to use the tank.');
      else if (pl.inTank) {
        pl.inTank = false; this.toast('You hop out of the tank.');
      } else if (!this.world.blocked(pl.x, pl.y, D.TANK_R)) {
        pl.inTank = true; this.sound('job'); this.toast('Tank time! Space fires nets.');
      } else this.toast('Not enough room for the tank here.');
    }
    if (inp.action) {
      if (pl.inTank) this.fire();
      else if (pl.onDuty) this.grab();
      else this.toast('Get a cop job at the Police Station to catch stealers.');
    }
  }

  private interact() {
    const pl = this.player, w = this.world;
    if (this.dist(pl, w.policeDoor) < 2 * TS) {
      if (this.breakout) return;
      if (pl.onDuty) this.endShift();
      else this.startShift();
      return;
    }
    if (this.dist(pl, w.courseDoor) < 1.6 * TS && !this.breakout) {
      if (pl.onDuty) { this.toast("Cops can't break stealers out of jail!"); return; }
      if (this.copsChase > 0) { this.toast('The cops are chasing you, run!'); return; }
      if (this.buddy) { this.toast(`${this.buddy.name} is already helping you.`); return; }
      if (!this.people.some((p) => p.state === 'jailed')) { this.toast('Nobody is in jail right now.'); return; }
      this.breakout = { t: D.BREAKOUT_TIME, idx: 0 };
      pl.x = w.courseDoor.x; pl.y = w.courseDoor.y + 1.2 * TS;
      this.toast('Breakout course! Touch the 6 flags in order. Stay out of the searchlights!', true);
      this.sound('whistle');
      return;
    }
  }

  private startShift() {
    const pl = this.player;
    pl.onDuty = true;
    this.shiftActive = 0;
    this.lastActive = this.time;
    if (this.copsChase > 0) {
      this.copsChase = 0;
      for (const c of this.people) if (c.kind === 'cop' && c.state === 'chasePlayer') c.state = 'patrol';
      this.toast('You turn yourself in... and the cops give you a job instead!', true);
    } else {
      this.toast(this.save.everCop ? 'Back on duty, cop!' : 'You got a job: COP! Catch the stealers who steal money from you.', true);
    }
    this.save.everCop = true;
    this.sound('job');
  }

  endShift() {
    const pl = this.player;
    if (!pl.onDuty) return;
    pl.onDuty = false;
    pl.inTank = false;
    const pay = Math.round(this.shiftActive * D.PAY_PER_ACTIVE_SEC);
    if (pay > 0) { this.addMoney(pay); this.popup(pl.x, pl.y - 30, `+$${pay} pay`); this.sound('coin'); }
    this.toast(`Shift over. Your pay: $${pay}.`);
    this.shiftActive = 0;
  }

  private grab() {
    const pl = this.player;
    pl.grabT = 0.25;
    let best: Person | null = null, bd = 1e9;
    for (const p of this.people) {
      if (p.kind !== 'stealer' || p.state === 'jailed' || p.state === 'gone') continue;
      const d = this.dist(p, pl);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best || bd > D.PLAYER_R + best.r + 20) return;
    this.lastActive = this.time;
    this.hitStealer(best, 'player');
  }

  private fire() {
    const pl = this.player;
    if (pl.shellCd > 0) return;
    pl.shellCd = 0.45;
    const sp = 430;
    this.shells.push({ x: pl.x + Math.cos(pl.face) * 22, y: pl.y + Math.sin(pl.face) * 22, vx: Math.cos(pl.face) * sp, vy: Math.sin(pl.face) * sp, t: 0.9 });
    this.lastActive = this.time;
    this.sound('shoot');
  }

  /** Grab or net hit: harder stealers need more than one. */
  private hitStealer(s: Person, by: 'player' | 'cop') {
    s.hp--;
    if (s.hp > 0) {
      s.stun = 0.9; s.state = 'stunned';
      this.puff(s.x, s.y, '#bfe6ff');
      this.popup(s.x, s.y - 26, 'Almost!', '#bfe6ff');
      this.sound('pop');
      return;
    }
    this.arrest(s, by);
  }

  arrest(s: Person, by: 'player' | 'cop') {
    const pl = this.player;
    this.puff(s.x, s.y, '#9fd0ff');
    if (s.carry > 0) {
      this.addMoney(s.carry);
      this.popup(pl.x, pl.y - 34, `+$${s.carry} back!`, '#7dff9a');
      s.carry = 0;
    }
    if (by === 'player') {
      const reward = this.world.isFar(s.x) ? D.FAR_CATCH_REWARD : D.CATCH_REWARD;
      this.addMoney(reward);
      this.save.catches++;
      this.popup(s.x, s.y - 20, `Caught! +$${reward}`);
      this.events.push({ type: 'sound', name: 'catch' });
      this.lastActive = this.time;
    } else this.sound('whistle');
    // into a jail cell; when jail is full the oldest one is let go
    const jailed = this.people.filter((p) => p.state === 'jailed');
    if (jailed.length >= this.world.cellSlots.length) {
      jailed.sort((a, b) => a.jailedAt - b.jailedAt);
      const out = jailed[0];
      out.state = 'gone'; out.timer = 6;
    }
    s.state = 'jailed';
    s.jailedAt = this.time;
    s.stun = 0;
    const used = new Set(this.people.filter((p) => p.state === 'jailed' && p !== s).map((p) => this.world.cellSlots.findIndex((c) => c.x === p.x && c.y === p.y)));
    const slot = this.world.cellSlots.find((_, i) => !used.has(i)) ?? this.world.cellSlots[0];
    s.x = slot.x; s.y = slot.y;
    for (const c of this.people) if (c.kind === 'cop' && c.target === s.id && c.state === 'chase') c.state = 'patrol';
    // keep enough stealers out on the streets
    const free = this.people.filter((p) => p.kind === 'stealer' && p.state !== 'jailed').length;
    if (free < this.stealerTarget()) {
      const n = this.spawn('stealer', this.farExit());
      n.state = 'gone'; n.timer = 4 + this.rand() * 6;
    }
  }

  private farExit(): Spot {
    const ex = this.world.exits();
    let best = ex[0], bd = -1;
    for (let i = 0; i < 4; i++) {
      const e = ex[Math.floor(this.rand() * ex.length)];
      const d = this.dist(e, this.player);
      if (d > bd) { bd = d; best = e; }
    }
    return best;
  }

  // ───────────────────────── movement ─────────────────────────
  move(e: { x: number; y: number }, r: number, dx: number, dy: number) {
    const w = this.world;
    const nx = e.x + dx;
    if (!w.blocked(nx, e.y, r)) e.x = nx;
    const ny = e.y + dy;
    if (!w.blocked(e.x, ny, r)) e.y = ny;
    e.x = Math.max(r, Math.min(w.w * TS - r, e.x));
    e.y = Math.max(r, Math.min(w.h * TS - r, e.y));
  }

  /** Walk toward (tx, ty), sliding round buildings and taking a little detour when stuck. */
  private walk(p: Person, tx: number, ty: number, speed: number, dt: number, away = false) {
    let ang = Math.atan2(ty - p.y, tx - p.x);
    if (away) ang += Math.PI;
    if (p.detour > 0) { p.detour -= dt; ang = p.detourAng; }
    const ox = p.x, oy = p.y;
    this.move(p, p.r, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
    const moved = Math.hypot(p.x - ox, p.y - oy);
    if (moved < speed * dt * 0.3) {
      p.stuck += dt;
      if (p.stuck > 0.25) {
        p.stuck = 0;
        p.detour = 0.5 + this.rand() * 0.6;
        p.detourAng = ang + (this.rand() < 0.5 ? 1 : -1) * (Math.PI / 2 + (this.rand() - 0.5) * 0.6);
      }
    } else p.stuck = 0;
    if (moved > 0.01) { p.face = Math.atan2(p.y - oy, p.x - ox); p.step += moved / 22; }
  }

  // ───────────────────────── stealers ─────────────────────────
  private updateStealer(s: Person, dt: number) {
    const pl = this.player, w = this.world;
    if (s.cooldown > 0) s.cooldown -= dt;
    if (s.state === 'jailed') return;
    if (s.state === 'gone') {
      s.timer -= dt;
      if (s.timer <= 0) {
        const at = this.farExit();
        s.x = at.x; s.y = at.y; s.state = 'wander'; s.hp = this.stealerHp(); s.carry = 0; s.cooldown = 4;
        const t = w.randomRoad(this.rand, w.gateOpen); s.tx = t.x; s.ty = t.y;
      }
      return;
    }
    if (s.state === 'stunned') {
      s.stun -= dt;
      if (s.stun <= 0) s.state = s.carry > 0 ? 'flee' : 'wander';
      return;
    }
    // smart stealers sidestep net shells
    if (this.smart) {
      for (const sh of this.shells) {
        const d = Math.hypot(sh.x - s.x, sh.y - s.y);
        if (d < 3 * TS && d > 20 && s.detour <= 0 && this.rand() < dt * 3) {
          const toward = (sh.vx * (s.x - sh.x) + sh.vy * (s.y - sh.y)) > 0;
          if (toward) { s.detour = 0.35; s.detourAng = Math.atan2(sh.vy, sh.vx) + (this.rand() < 0.5 ? 1 : -1) * Math.PI / 2; }
        }
      }
    }
    const dP = this.dist(s, pl);
    const seeR = (this.smart ? 14 : 7) * TS;
    const canTarget = this.save.money >= 5 && !this.breakout && !w.inCourse(pl.x, pl.y);
    if (s.state === 'wander') {
      this.walk(s, s.tx, s.ty, D.STEALER_WANDER * this.sm, dt);
      if (Math.hypot(s.tx - s.x, s.ty - s.y) < 20) { const t = w.randomRoad(this.rand, w.gateOpen); s.tx = t.x; s.ty = t.y; }
      if (canTarget && s.cooldown <= 0 && dP < seeR) {
        // one or two at a time, so it isn't a mob
        const stalkers = this.people.filter((p) => p.kind === 'stealer' && p.state === 'stalk').length;
        if (stalkers < (this.smart ? 3 : 2)) { s.state = 'stalk'; s.timer = 0; }
      }
    } else if (s.state === 'stalk') {
      s.timer += dt;
      let tx = pl.x, ty = pl.y;
      // smart ones sneak round behind you, and keep clear of cops
      if (this.smart && dP > 3 * TS) { tx = pl.x - Math.cos(pl.face) * 2 * TS; ty = pl.y - Math.sin(pl.face) * 2 * TS; }
      // cop on duty right next to them? normal stealers think twice
      if (pl.onDuty && !this.smart && dP < 2.2 * TS && this.rand() < dt * 0.8) { s.state = 'wander'; s.cooldown = 3; return; }
      this.walk(s, tx, ty, D.STEALER_STALK * this.sm, dt);
      if (!canTarget || s.timer > 14 || dP > seeR * 1.6) { s.state = 'wander'; s.cooldown = 5; return; }
      if (dP < s.r + this.playerR() + 3 && pl.invuln <= 0) this.steal(s);
    } else if (s.state === 'flee') {
      const ex = this.nearestExitAwayFrom(s);
      let tx = ex.x, ty = ex.y;
      if (this.smart && dP < 5 * TS) { tx = s.x + (s.x - pl.x) + (ex.x - s.x) * 0.3; ty = s.y + (s.y - pl.y) + (ex.y - s.y) * 0.3; }
      this.walk(s, tx, ty, D.STEALER_FLEE * this.sm, dt);
      if (Math.hypot(ex.x - s.x, ex.y - s.y) < 18) {
        if (s.carry > 0) { this.toast(`${s.name} got away with $${s.carry}!`); }
        s.state = 'gone'; s.timer = 8; s.carry = 0;
        for (const c of this.people) if (c.kind === 'cop' && c.target === s.id) c.state = 'patrol';
      }
    }
  }

  private nearestExitAwayFrom(s: Person): Spot {
    const ex = this.world.exits();
    let best = ex[0], bs = -1e9;
    for (const e of ex) {
      const d = this.dist(e, s);
      const dp = this.dist(e, this.player);
      const score = -d + dp * 0.5;
      if (score > bs) { bs = score; best = e; }
    }
    return best;
  }

  private steal(s: Person) {
    const pl = this.player;
    pl.invuln = 1.3;
    if (!pl.inTank) {
      pl.hearts--;
      pl.regen = 0;
    }
    const cap = this.smart ? D.STEAL_CAP * 2 : D.STEAL_CAP;
    const amount = Math.min(this.save.money, cap, Math.max(5, Math.floor(this.save.money * D.STEAL_SHARE)));
    this.addMoney(-amount);
    s.carry += amount;
    s.state = 'flee';
    s.cooldown = 10;
    this.sound('hurt');
    this.popup(pl.x, pl.y - 30, `-$${amount}`, '#ff6a6a');
    if (amount > 0) this.toast(`${s.name} hurt you and stole $${amount}!`);
    // cops who saw it go after them
    let seen = false;
    for (const c of this.people) {
      if (c.kind !== 'cop' || c.state === 'chasePlayer') continue;
      if (this.dist(c, pl) < D.COP_SEE) {
        c.state = 'chase'; c.target = s.id; c.timer = 0;
        c.say = 'Hey! Stop right there!'; c.sayT = 2;
        seen = true;
      }
    }
    if (seen) this.sound('whistle');
    const b = this.buddy;
    if (b && b.state === 'follow') { b.state = 'tackle'; b.target = s.id; b.timer = 0; }
    if (pl.hearts <= 0) this.faint();
  }

  private faint() {
    const pl = this.player;
    pl.hearts = D.MAX_HEARTS;
    pl.invuln = 2.5;
    pl.inTank = false;
    pl.x = this.world.home.x; pl.y = this.world.home.y;
    this.toast('Ouch! You wake up at home.', true);
  }

  // ───────────────────────── cops ─────────────────────────
  private updateCop(c: Person, dt: number) {
    const pl = this.player, w = this.world;
    if (this.copsChase > 0 && !pl.onDuty && c.state !== 'chasePlayer' && this.dist(c, pl) < 18 * TS) {
      c.state = 'chasePlayer';
      c.say = 'Stop! Jailbreaker!'; c.sayT = 2;
    }
    if (c.state === 'patrol') {
      this.walk(c, c.tx, c.ty, D.COP_PATROL, dt);
      if (Math.hypot(c.tx - c.x, c.ty - c.y) < 20) { const t = w.randomRoad(this.rand, w.gateOpen && this.rand() < 0.3); c.tx = t.x; c.ty = t.y; }
      // spot a stealer running off with money, or one knocked dizzy
      for (const s of this.people) {
        if (s.kind !== 'stealer') continue;
        if ((s.state === 'flee' && s.carry > 0 && this.dist(s, c) < 5 * TS) || (s.state === 'stunned' && this.dist(s, c) < 7 * TS)) {
          c.state = 'chase'; c.target = s.id; c.timer = 0;
          c.say = 'Freeze!'; c.sayT = 1.6;
          break;
        }
      }
      this.copTalk(c);
    } else if (c.state === 'chase') {
      c.timer += dt;
      const s = this.people.find((p) => p.id === c.target);
      if (!s || s.state === 'jailed' || s.state === 'gone' || c.timer > 12) { c.state = 'patrol'; return; }
      this.walk(c, s.x, s.y, D.COP_CHASE, dt);
      if (this.dist(c, s) < c.r + s.r + 3) {
        c.say = 'Got you! Off to jail.'; c.sayT = 2;
        this.arrest(s, 'cop');
        c.state = 'patrol';
      }
    } else if (c.state === 'chasePlayer') {
      if (this.copsChase <= 0 || pl.onDuty) { c.state = 'patrol'; return; }
      this.walk(c, pl.x, pl.y, 160, dt);
      if (this.dist(c, pl) < c.r + this.playerR() + 3) this.caughtByCops(c);
    }
  }

  private caughtByCops(c: Person) {
    const pl = this.player;
    const fine = Math.min(D.FINE_CAP, Math.round(this.save.money * D.CHASE_FINE));
    this.addMoney(-fine);
    this.copsChase = 0;
    for (const o of this.people) if (o.kind === 'cop' && o.state === 'chasePlayer') o.state = 'patrol';
    c.say = 'Caught you!'; c.sayT = 2;
    const b = this.buddy;
    let extra = '';
    if (b) {
      extra = ` ${b.name} goes back to jail.`;
      b.kind = 'stealer'; b.carry = 0; b.hp = this.stealerHp();
      this.buddyId = 0;
      this.arrest(b, 'cop');
    }
    this.popup(pl.x, pl.y - 30, `-$${fine}`, '#ff6a6a');
    this.toast(`The cops caught you! Fine: $${fine}.${extra}`, true);
    this.sound('whistle');
  }

  /** What cops say when you walk near. It gets nicer the more (and the more steadily) you work. */
  copLine(): string {
    const s = this.save;
    if (!s.everCop) {
      const lines = ['Stay safe out there.', 'Stealers about! Watch your money.', 'Want a job? Come to the Police Station!'];
      return lines[Math.floor(this.rand() * lines.length)];
    }
    const ratio = s.duty > 0 ? s.active / s.duty : 0;
    if (s.active >= 4 * 60 && ratio >= 0.7) return 'Great job, you will be a great cop!';
    if (s.active >= 90 && ratio >= 0.6) return this.rand() < 0.5 ? 'Keep it up, rookie!' : 'Not bad. Keep going!';
    return 'Keep working or else!';
  }

  /** 0 = stern, 1 = big smile. Cops slowly smile at you the more you work. */
  copSmile(): number {
    return Math.max(0, Math.min(1, (this.save.active - 30) / (D.TANK_AT - 30)));
  }

  private copTalk(c: Person) {
    if (c.sayCd > 0 || this.dist(c, this.player) > 2.6 * TS) return;
    if (this.copsChase > 0) return;
    c.say = this.copLine();
    c.sayT = 3;
    c.sayCd = 12;
  }

  // ───────────────────────── buddy (the one you broke out) ─────────────────────────
  private updateBuddy(b: Person, dt: number) {
    const pl = this.player;
    if (b.state === 'follow') {
      const d = this.dist(b, pl);
      if (d > 14 * TS) { b.x = pl.x - 20; b.y = pl.y + 20; }
      if (d > 1.6 * TS) this.walk(b, pl.x, pl.y, d > 4 * TS ? 200 : D.WALK, dt);
      // look out for stealers sneaking up on you
      for (const s of this.people) {
        if (s.kind === 'stealer' && (s.state === 'stalk' || (s.state === 'flee' && s.carry > 0)) && this.dist(s, pl) < 6 * TS) {
          b.state = 'tackle'; b.target = s.id; b.timer = 0;
          b.say = "I've got this one!"; b.sayT = 1.5;
          break;
        }
      }
      // pick up coins near you
      for (const co of this.coins) if (this.dist(co, b) < 18) this.pickCoin(co);
      this.coins = this.coins.filter((co) => co.v > 0);
    } else if (b.state === 'tackle') {
      b.timer += dt;
      const s = this.people.find((p) => p.id === b.target);
      if (!s || s.kind !== 'stealer' || s.state === 'jailed' || s.state === 'gone' || s.state === 'stunned' || b.timer > 8) { b.state = 'follow'; return; }
      this.walk(b, s.x, s.y, 185, dt);
      if (this.dist(b, s) < b.r + s.r + 3) {
        s.state = 'stunned'; s.stun = 2.6;
        this.puff(s.x, s.y, '#ffd38a');
        if (s.carry > 0) {
          this.addMoney(s.carry);
          this.popup(pl.x, pl.y - 34, `+$${s.carry} back!`, '#7dff9a');
          this.toast(`${b.name} tackled ${s.name} and got your $${s.carry} back!`);
          s.carry = 0;
          this.sound('coin');
        } else {
          b.say = 'Leave my friend alone!'; b.sayT = 1.8;
          this.sound('pop');
        }
        s.cooldown = 8;
        b.state = 'follow';
      }
    }
  }

  // ───────────────────────── breakout course ─────────────────────────
  lightHits(px: number, py: number) {
    for (const l of this.world.lights) {
      const dx = px - l.x, dy = py - l.y;
      const d = Math.hypot(dx, dy);
      if (d > D.LIGHT_R || d < 8) continue;
      let a = Math.atan2(dy, dx) - l.ang;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) < 0.3) return true;
    }
    return false;
  }

  private updateBreakout(dt: number) {
    const w = this.world;
    for (const l of w.lights) l.ang += l.speed * dt;
    const b = this.breakout;
    if (!b) return;
    const pl = this.player;
    b.t -= dt;
    if (!w.inCourse(pl.x, pl.y) && this.dist(pl, w.courseDoor) > 1.5 * TS) {
      this.breakout = null; this.toast('You left the course. Breakout off.'); return;
    }
    if (b.t <= 0) { this.breakout = null; this.toast("Time's up! Try the course again."); return; }
    if (w.inCourse(pl.x, pl.y) && this.lightHits(pl.x, pl.y)) {
      this.breakout = null;
      this.copsChase = 10;
      this.sound('alarm');
      this.toast('Spotted by the searchlight! The cops are coming, run!', true);
      return;
    }
    const f = w.flags[b.idx];
    if (this.dist(pl, f) < 22) {
      b.idx++;
      this.sound('coin');
      if (b.idx >= w.flags.length) this.finishBreakout();
    }
  }

  private finishBreakout() {
    this.breakout = null;
    const jailed = this.people.filter((p) => p.state === 'jailed');
    const s = jailed[Math.floor(this.rand() * jailed.length)];
    if (!s) return;
    const pl = this.player;
    this.puff(s.x, s.y, '#ffd38a');
    s.kind = 'buddy'; s.state = 'follow'; s.carry = 0;
    s.x = pl.x + 18; s.y = pl.y + 10;
    s.say = 'Thanks! I will help you now!'; s.sayT = 3;
    this.buddyId = s.id;
    this.copsChase = D.COPS_CHASE_TIME;
    this.sound('free');
    this.toast(`You broke ${s.name} out of jail! Now they help you. But the cops are chasing you, run!`, true);
    // a new stealer takes their place on the streets
    const n = this.spawn('stealer', this.farExit());
    n.state = 'gone'; n.timer = 8;
  }

  // ───────────────────────── tank shells, coins ─────────────────────────
  private updateShells(dt: number) {
    for (const sh of this.shells) {
      sh.t -= dt;
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (this.world.solidAt(sh.x, sh.y)) { sh.t = 0; this.puff(sh.x, sh.y, '#d9e6c8'); continue; }
      for (const s of this.people) {
        if (s.kind !== 'stealer' || s.state === 'jailed' || s.state === 'gone') continue;
        if (Math.hypot(s.x - sh.x, s.y - sh.y) < s.r + 7) {
          sh.t = 0;
          this.hitStealer(s, 'player');
          break;
        }
      }
    }
    this.shells = this.shells.filter((s) => s.t > 0);
  }

  private spawnCoin() {
    const w = this.world;
    for (let i = 0; i < 20; i++) {
      const x = Math.floor(this.rand() * w.w), y = Math.floor(this.rand() * w.h);
      const t = w.get(x, y);
      if (w.solidTile(t) || t === 4) continue;
      if (x >= 62 && !w.gateOpen) continue;
      const far = x >= 66;
      const r = this.rand();
      const v = (r < 0.7 ? 1 : r < 0.95 ? 5 : 20) * (far ? 3 : 1);
      this.coins.push({ x: (x + 0.5) * TS, y: (y + 0.5) * TS, v, bob: this.rand() * 6 });
      return;
    }
  }

  private pickCoin(co: Coin) {
    this.addMoney(co.v);
    this.popup(co.x, co.y - 10, `+$${co.v}`);
    this.sound('coin');
    co.v = 0;
  }

  private updateCoins(dt: number) {
    const pl = this.player;
    const max = this.world.gateOpen ? 34 : 22;
    this.coinTimer -= dt;
    if (this.coinTimer <= 0 && this.coins.length < max) { this.spawnCoin(); this.coinTimer = 1.5; }
    for (const co of this.coins) {
      co.bob += dt * 4;
      if (this.dist(co, pl) < this.playerR() + 10) this.pickCoin(co);
    }
    this.coins = this.coins.filter((co) => co.v > 0);
  }

  // ───────────────────────── cop job progress ─────────────────────────
  isActive() { return this.time - this.lastActive < 2.5; }

  private updateDuty(dt: number) {
    const pl = this.player, s = this.save;
    if (!pl.onDuty) return;
    s.duty += dt;
    if (this.isActive()) { s.active += dt; this.shiftActive += dt; }
    if (!s.shirt && s.active >= D.SHIRT_AT) {
      s.shirt = true;
      this.reward('The cops give you a regular t-shirt! (green and red stripes)');
    }
    if (!s.gear && s.active >= D.GEAR_AT) {
      s.gear = true; s.mask = true;
      this.reward('The cops give you navy green patterned glasses and a hat, and you can wear the mask! (M takes it off)');
    }
    if (!s.tank && s.active >= D.TANK_AT) {
      s.tank = true;
      this.world.openGate();
      for (const p of this.people) if (p.kind === 'stealer' && p.state !== 'jailed') p.hp = this.stealerHp();
      while (this.people.filter((p) => p.kind === 'stealer' && p.state !== 'jailed').length < this.stealerTarget()) {
        const n = this.spawn('stealer', this.farExit());
        n.state = 'gone'; n.timer = 3 + this.rand() * 10;
      }
      this.reward('You can work in a TANK now (press T)! But the stealers got 2x more smart and harder. The gate to the Far Side is open, so you can go farther!');
    }
  }

  private reward(text: string) {
    this.toast(text, true);
    this.sound('reward');
    for (const c of this.people) if (c.kind === 'cop' && this.dist(c, this.player) < 10 * TS) { c.say = 'Here you go, cop!'; c.sayT = 3; }
  }

  /** The next cop reward and how far along you are (0..1), or null when you have them all. */
  nextReward(): { name: string; at: number; frac: number } | null {
    const a = this.save.active;
    const list = [
      { name: 'Striped t-shirt', at: D.SHIRT_AT, got: this.save.shirt },
      { name: 'Glasses, hat & mask', at: D.GEAR_AT, got: this.save.gear },
      { name: 'Tank', at: D.TANK_AT, got: this.save.tank },
    ];
    let prev = 0;
    for (const r of list) {
      if (!r.got) return { name: r.name, at: r.at, frac: Math.max(0, Math.min(1, (a - prev) / (r.at - prev))) };
      prev = r.at;
    }
    return null;
  }

  /** Hint for whatever is in front of you. */
  hint(): string {
    const pl = this.player, w = this.world;
    if (this.breakout) return `Flag ${this.breakout.idx + 1} of ${w.flags.length} · ${Math.ceil(this.breakout.t)}s left`;
    if (this.dist(pl, w.policeDoor) < 2 * TS) return pl.onDuty ? 'E: end your shift and get paid' : 'E: get a job as a cop';
    if (this.dist(pl, w.courseDoor) < 1.6 * TS) return 'E: do the breakout course to free someone from jail';
    return '';
  }
}

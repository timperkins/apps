// Blast Run (Advanced mode): fly your own ship through the belt with everything you've bought flying beside you,
// then fight the Space Dragon for a ship part. The rules (class Run) use no DOM, so they can be checked headless.
import { MACHINES, SECTORS } from './data';
import { drawMachine } from './render';

export const PARTS = [
  { name: 'Wings', icon: '🪽', does: 'Your ship is quicker and has 1 more heart at level 2 and 4.' },
  { name: 'Laser', icon: '🔫', does: 'Your shots are 30% stronger.' },
  { name: 'Shield', icon: '🛡️', does: 'Start with a bubble, and get more hearts.' },
  { name: 'Magnet', icon: '🧲', does: 'Gems fly to you from farther away.' },
  { name: 'Nova', icon: '💥', does: 'Start every run with one more Nova bomb.' },
] as const;
export const PART_MAX = 5;
export const TIERS = ['none', 'Tin', 'Silver', 'Gold', 'Crystal', 'LEGENDARY'];
export const TIER_COLORS = ['#3a4a7a', '#b9a58c', '#dfe8f5', '#ffd23a', '#7ff3ff', '#ff6af0'];
/** Seconds of flying before the dragon comes. */
export const FLY_TIME = 40;
export const RW = 400;

export interface RunInput { x: number; y: number; nova: boolean }
interface Shot { x: number; y: number; vx: number; vy: number; d: number; col: string }
interface Rock { x: number; y: number; vx: number; vy: number; r: number; hp: number; rot: number; vr: number; seed: number; gold: boolean; hurt: number }
interface Alien { x: number; y: number; t: number; hp: number; kind: number; side: number; cd: number; hurt: number }
interface Gem { x: number; y: number; vx: number; vy: number; v: number }
interface Power { x: number; y: number; k: 0 | 1 | 2 | 3 }
interface Bad { x: number; y: number; vx: number; vy: number; r: number }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; col: string }
export interface Dragon { hp: number; max: number; t: number; path: { x: number; y: number }[]; state: 'in' | 'fly' | 'breath' | 'dive' | 'dead'; st: number; x: number; y: number; hurt: number; aim: number }
export type RunEvent = 'shoot' | 'boom' | 'hurt' | 'gem' | 'power' | 'nova' | 'dragon' | 'win' | 'lose';
export const POWERS = [{ icon: '⚡', name: 'More lasers!' }, { icon: '🛡️', name: 'Bubble!' }, { icon: '💥', name: 'Nova bomb!' }, { icon: '❤️', name: 'Heart!' }];
export const SEGS = 13;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export interface RunOpts { h: number; owned: number[]; parts: number[]; dragons: number; mega?: boolean; god?: boolean }

export class Run {
  t = 0;
  ship = { x: RW / 2, y: 0, safe: 0 };
  hearts: number; maxHearts: number;
  bubble: boolean; novas: number; guns = 1;
  shots: Shot[] = []; rocks: Rock[] = []; aliens: Alien[] = []; gems: Gem[] = []; powers: Power[] = []; bad: Bad[] = []; bits: Bit[] = [];
  dragon: Dragon | null = null;
  score = 0; got = 0; kills = 0;
  over: '' | 'win' | 'lose' = '';
  endT = 0; flash = 0; shake = 0; said = ''; sayT = 0;
  events: RunEvent[] = [];
  /** Which machines fly beside you: the six best kinds you own. */
  wings: number[];
  h: number;
  private rockT = 0.6; private alienT = 7; private fireT = 0; private wingT = 0;
  private hard: number; private dmg: number;

  constructor(private o: RunOpts) {
    this.h = o.h;
    this.ship.y = o.h * 0.78;
    this.maxHearts = this.hearts = 3 + Math.floor(o.parts[0] / 2) + Math.floor(o.parts[2] / 2);
    this.bubble = o.parts[2] > 0;
    this.novas = 1 + o.parts[4];
    this.wings = MACHINES.map((_, m) => m).filter((m) => o.owned[m] > 0).slice(-6);
    this.hard = 1 + Math.min(20, o.dragons) * 0.12;
    this.dmg = (1 + 0.3 * o.parts[1]) * (o.mega ? 4 : 1);
    this.say('Drag to fly! Your fleet is with you.');
  }

  say(text: string) { this.said = text; this.sayT = 2.2; }

  private boom(x: number, y: number, n: number, cols: string[], sp = 160) {
    for (let i = 0; i < n && this.bits.length < 260; i++) {
      const a = Math.random() * 6.283, v = rnd(0.2, 1) * sp, life = rnd(0.35, 0.9);
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, r: rnd(2, 6), col: cols[i % cols.length] });
    }
  }
  private drop(x: number, y: number, n: number, v = 1) {
    for (let i = 0; i < n; i++) this.gems.push({ x, y, vx: rnd(-60, 60), vy: rnd(-90, 10), v });
  }

  private rock(x = rnd(20, RW - 20), y = -50, r = rnd(16, 44), vx = rnd(-22, 22), vy = rnd(70, 135)) {
    this.rocks.push({ x, y, vx, vy: vy * (1 + (this.hard - 1) * 0.25), r, hp: (r / 9) * this.hard, rot: rnd(0, 6), vr: rnd(-2, 2), seed: Math.floor(rnd(0, 1e5)), gold: Math.random() < 0.08, hurt: 0 });
  }

  private breakRock(k: Rock) {
    this.rocks.splice(this.rocks.indexOf(k), 1);
    this.kills++;
    this.score += Math.round(k.r) * (k.gold ? 5 : 1);
    this.events.push('boom');
    this.boom(k.x, k.y, 10, k.gold ? ['#ffd84a', '#fff3a0'] : ['#8d857c', '#625b54', '#ffb050']);
    this.drop(k.x, k.y, k.gold ? 10 : 1 + Math.floor(k.r / 18));
    if (k.r > 30) for (const s of [-1, 1]) this.rock(k.x + s * 12, k.y, k.r * 0.55, s * rnd(40, 80), k.vy * 0.9);
    if (Math.random() < 0.11) this.powers.push({ x: k.x, y: k.y, k: this.nextPower() });
  }
  private nextPower(): Power['k'] {
    if (this.hearts < this.maxHearts && Math.random() < 0.3) return 3;
    const r = Math.random();
    return this.guns < 5 && r < 0.6 ? 0 : r < 0.82 ? 1 : 2;
  }

  private hurt() {
    if (this.ship.safe > 0 || this.over || this.o.god) return;
    this.ship.safe = 1.7;
    this.shake = 1;
    this.events.push('hurt');
    if (this.bubble) { this.bubble = false; this.boom(this.ship.x, this.ship.y, 14, ['#7ff3ff', '#ffffff']); this.say('Bubble popped!'); return; }
    this.hearts--;
    this.guns = Math.max(1, this.guns - 1);
    this.boom(this.ship.x, this.ship.y, 18, ['#ff6a4a', '#ffd23a']);
    if (this.hearts <= 0) { this.over = 'lose'; this.events.push('lose'); this.boom(this.ship.x, this.ship.y, 50, ['#ff6a4a', '#ffd23a', '#ffffff'], 260); }
  }

  private nova() {
    this.novas--;
    this.flash = 1; this.shake = 1;
    this.events.push('nova');
    this.bad = [];
    for (const k of [...this.rocks]) this.breakRock(k);
    this.rocks = this.rocks.filter((k) => k.r > 26);
    for (const a of this.aliens) a.hp -= 30;
    if (this.dragon) this.hitDragon(45 * this.dmg);
  }

  hitDragon(d: number) {
    const g = this.dragon;
    if (!g || g.state === 'dead' || g.state === 'in') return;
    g.hp -= d; g.hurt = 0.08;
    if (g.hp > 0) return;
    g.state = 'dead'; g.st = 0;
    this.bad = [];
    this.over = 'win';
    this.score += 2000;
    this.events.push('win');
    this.say('DRAGON DOWN!');
  }

  /** Where segment i of the dragon is (0 is the head). */
  seg(i: number) {
    const p = this.dragon!.path;
    return p[Math.min(p.length - 1, i * 5)];
  }

  step(dt: number, inp: RunInput) {
    this.t += dt;
    this.sayT -= dt;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.shake = Math.max(0, this.shake - dt * 3);
    const s = this.ship;
    s.safe -= dt;
    if (this.over) this.endT += dt;
    const flying = this.over !== 'lose';
    if (flying) {
      const dx = Math.max(16, Math.min(RW - 16, inp.x)) - s.x, dy = Math.max(60, Math.min(this.h - 24, inp.y)) - s.y;
      const d = Math.hypot(dx, dy) || 1, sp = Math.min(d, (520 + 60 * this.o.parts[0]) * dt);
      s.x += (dx / d) * sp; s.y += (dy / d) * sp;
      if (inp.nova && this.novas > 0 && !this.over) this.nova();
    }
    // your lasers, then the fleet's
    this.fireT -= dt; this.wingT -= dt;
    if (!this.over && this.fireT <= 0) {
      this.fireT = 0.13;
      this.events.push('shoot');
      const n = this.guns;
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        this.shots.push({ x: s.x + k * 9, y: s.y - 18, vx: k * 34, vy: -640, d: this.dmg, col: '#7ff3ff' });
      }
    }
    if (!this.over && this.wingT <= 0) {
      this.wingT = 0.42;
      this.wings.forEach((m, i) => { const p = this.wingPos(i); this.shots.push({ x: p.x, y: p.y - 8, vx: 0, vy: -560, d: 0.45 * this.dmg * (1 + m * 0.08), col: '#ffd23a' }); });
    }
    this.spawn(dt);
    this.moveThings(dt);
    this.moveDragon(dt);
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    this.bits = this.bits.filter((b) => b.life > 0);
  }

  wingPos(i: number) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) + 1;
    return { x: this.ship.x + side * row * 27, y: this.ship.y + row * 13 + Math.sin(this.t * 3 + i) * 4 };
  }

  private spawn(dt: number) {
    if (this.over || this.dragon) return;
    if (this.t > FLY_TIME) {
      const max = 150 * this.hard * (1 + 0.12 * this.wings.length);
      this.dragon = { hp: max, max, t: 0, path: [], state: 'in', st: 0, x: RW / 2, y: -120, hurt: 0, aim: 0 };
      this.events.push('dragon');
      this.say('🐉 THE SPACE DRAGON!');
      return;
    }
    const k = this.t / FLY_TIME;
    this.rockT -= dt;
    if (this.rockT <= 0) { this.rockT = (0.95 - k * 0.45) / Math.sqrt(this.hard); this.rock(); }
    this.alienT -= dt;
    if (this.alienT <= 0) {
      this.alienT = (6.5 - k * 2) / Math.sqrt(this.hard);
      const side = Math.random() < 0.5 ? -1 : 1, n = 2 + Math.floor(k * 3);
      for (let i = 0; i < n; i++) this.aliens.push({ x: 0, y: 0, t: -i * 0.4, hp: 3 * this.hard, kind: Math.floor(this.t) % 3, side, cd: rnd(1, 2.4), hurt: 0 });
    }
  }

  private near(x: number, y: number, r: number) { return Math.hypot(x - this.ship.x, y - this.ship.y) < r + 11; }

  private moveThings(dt: number) {
    const s = this.ship, live = this.over !== 'lose';
    for (const b of this.shots) { b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const k of [...this.rocks]) {
      k.x += k.vx * dt; k.y += k.vy * dt; k.rot += k.vr * dt; k.hurt -= dt;
      if (k.x < k.r && k.vx < 0 || k.x > RW - k.r && k.vx > 0) k.vx *= -1;
      for (const b of this.shots) if (b.d > 0 && Math.hypot(b.x - k.x, b.y - k.y) < k.r + 4) { k.hp -= b.d; k.hurt = 0.06; b.d = 0; }
      if (k.hp <= 0) this.breakRock(k);
      else if (live && this.near(k.x, k.y, k.r * 0.8)) { this.hurt(); k.hp -= 6; }
    }
    this.rocks = this.rocks.filter((k) => k.y < this.h + 60);
    for (const a of this.aliens) {
      a.t += dt; a.hurt -= dt;
      const t = Math.max(0, a.t);
      a.x = RW / 2 + a.side * Math.cos(t * (a.kind === 1 ? 1.7 : 1.1)) * (RW * 0.46);
      a.y = -30 + t * (a.kind === 2 ? 85 : 60) + Math.sin(t * 3) * 18;
      a.cd -= dt;
      if (a.cd <= 0 && a.y > 20 && a.y < this.h * 0.6 && !this.over) {
        a.cd = rnd(2.2, 3.6);
        const d = Math.hypot(s.x - a.x, s.y - a.y) || 1;
        this.bad.push({ x: a.x, y: a.y, vx: ((s.x - a.x) / d) * 150, vy: ((s.y - a.y) / d) * 150, r: 6 });
      }
      for (const b of this.shots) if (b.d > 0 && Math.hypot(b.x - a.x, b.y - a.y) < 18) { a.hp -= b.d; a.hurt = 0.06; b.d = 0; }
      if (a.hp <= 0) {
        this.kills++; this.score += 60; this.events.push('boom');
        this.boom(a.x, a.y, 14, ['#7ee08a', '#fff', '#b46aff']);
        this.drop(a.x, a.y, 3);
        if (Math.random() < 0.16) this.powers.push({ x: a.x, y: a.y, k: this.nextPower() });
      } else if (live && this.near(a.x, a.y, 13)) { this.hurt(); a.hp -= 5; }
    }
    this.aliens = this.aliens.filter((a) => a.hp > 0 && a.y < this.h + 50);
    this.shots = this.shots.filter((b) => b.d > 0 && b.y > -20);
    for (const b of this.bad) { b.x += b.vx * dt; b.y += b.vy * dt; if (live && this.near(b.x, b.y, b.r * 0.7)) { this.hurt(); b.r = 0; } }
    this.bad = this.bad.filter((b) => b.r > 0 && b.y < this.h + 30 && b.y > -60 && b.x > -30 && b.x < RW + 30);
    const pull = 70 + 45 * this.o.parts[3] + (this.over === 'win' ? 2000 : 0);
    for (const g of this.gems) {
      const d = Math.hypot(s.x - g.x, s.y - g.y) || 1;
      if (live && d < pull) { const v = 380 + this.endT * 500; g.vx += ((s.x - g.x) / d * v - g.vx) * Math.min(1, dt * 8); g.vy += ((s.y - g.y) / d * v - g.vy) * Math.min(1, dt * 8); }
      else { g.vy += (95 - g.vy) * dt * 2; g.vx *= 1 - dt; }
      g.x += g.vx * dt; g.y += g.vy * dt;
      if (live && d < 20) { this.got += g.v; this.score += 10 * g.v; g.v = 0; this.events.push('gem'); }
    }
    this.gems = this.gems.filter((g) => g.v > 0 && g.y < this.h + 30);
    for (const p of this.powers) {
      p.y += 80 * dt;
      p.x = Math.max(20, Math.min(RW - 20, p.x));
      if (!live || !this.near(p.x, p.y, 20)) continue;
      p.y = 1e6;
      if (p.k === 0) this.guns = Math.min(5, this.guns + 1);
      else if (p.k === 1) this.bubble = true;
      else if (p.k === 2) this.novas++;
      else this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      this.say(POWERS[p.k].name);
      this.events.push('power');
    }
    this.powers = this.powers.filter((p) => p.y < this.h + 30);
  }

  private moveDragon(dt: number) {
    const g = this.dragon;
    if (!g) return;
    g.t += dt; g.st += dt; g.hurt -= dt;
    const s = this.ship, home = this.h * 0.2;
    if (g.state === 'dead') {
      // it pops one piece at a time, from the tail to the head
      const n = SEGS - Math.floor(g.st / 0.11);
      if (n >= 0 && Math.floor((g.st - dt) / 0.11) !== Math.floor(g.st / 0.11)) { const p = this.seg(n); this.boom(p.x, p.y, 16, ['#ff6af0', '#ffd23a', '#fff'], 220); this.drop(p.x, p.y, 4, 2); this.events.push('boom'); this.shake = 0.6; }
      return;
    }
    const angry = g.hp < g.max * 0.5 ? 1.35 : 1;
    let tx = g.x, ty = g.y, sp = 210;
    if (g.state === 'in') { tx = RW / 2; ty = home; if (g.y > home - 12) { g.state = 'fly'; g.st = 0; } }
    else if (g.state === 'fly') {
      tx = RW / 2 + Math.sin(g.t * 1.25 * angry) * RW * 0.4; ty = home + Math.sin(g.t * 2.1) * this.h * 0.11;
      if (g.st > 2.6 / angry) { g.st = 0; g.state = Math.random() < 0.6 ? 'breath' : 'dive'; g.aim = s.x; if (g.state === 'dive') this.say('⚠️ Look out!'); }
    } else if (g.state === 'breath') {
      tx = RW / 2 + Math.sin(g.t * 1.25) * RW * 0.3; ty = home;
      const n = angry > 1 ? 5 : 3;
      if (g.st > 0.35 && Math.floor((g.st - dt) / 0.6) !== Math.floor(g.st / 0.6)) {
        const a0 = Math.atan2(s.y - g.y, s.x - g.x);
        for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.27; this.bad.push({ x: g.x, y: g.y + 16, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, r: 9 }); }
      }
      if (g.st > 2) { g.state = 'fly'; g.st = 0; }
    } else {
      // it shakes for a moment, then swoops down where you were and back up
      if (g.st < 0.8) { tx = g.aim + Math.sin(g.st * 60) * 8; ty = home * 0.7; }
      else if (g.st < 1.9) { sp = 560; tx = g.aim; ty = this.h * 0.9; }
      else { sp = 380; tx = RW / 2; ty = home; if (g.st > 3) { g.state = 'fly'; g.st = 0; } }
    }
    const d = Math.hypot(tx - g.x, ty - g.y) || 1, m = Math.min(d, sp * dt);
    g.x += ((tx - g.x) / d) * m; g.y += ((ty - g.y) / d) * m;
    // the body follows the head's trail, always the same distance apart
    if (!g.path.length || Math.hypot(g.path[0].x - g.x, g.path[0].y - g.y) > 4.4) { g.path.unshift({ x: g.x, y: g.y }); if (g.path.length > SEGS * 5 + 2) g.path.pop(); }
    for (let i = 0; i < SEGS && i * 5 < g.path.length; i++) {
      const p = this.seg(i), r = i ? 19 - i * 0.7 : 28;
      for (const b of this.shots) if (b.d > 0 && Math.hypot(b.x - p.x, b.y - p.y) < r + 3) { this.hitDragon(b.d * (i ? 0.6 : 1.3)); b.d = 0; }
      if (!this.over && this.near(p.x, p.y, r * 0.75)) this.hurt();
    }
    this.shots = this.shots.filter((b) => b.d > 0);
  }
}

// ---------- drawing ----------
function shipShape(c: CanvasRenderingContext2D, parts: number[], t: number) {
  const col = (i: number) => TIER_COLORS[Math.max(1, parts[i])];
  // flames
  c.fillStyle = '#ffb030';
  c.beginPath(); c.moveTo(-6, 14); c.lineTo(0, 27 + Math.sin(t * 40) * 6); c.lineTo(6, 14); c.fill();
  c.fillStyle = '#fff3a0';
  c.beginPath(); c.moveTo(-3, 14); c.lineTo(0, 20 + Math.sin(t * 40) * 3); c.lineTo(3, 14); c.fill();
  c.lineWidth = 2; c.strokeStyle = '#0a0d1a'; c.lineJoin = 'round';
  const span = 17 + parts[0] * 2.4;
  c.fillStyle = col(0);
  c.beginPath(); c.moveTo(0, -4); c.lineTo(-span, 12); c.lineTo(-span + 5, 16); c.lineTo(0, 11); c.lineTo(span - 5, 16); c.lineTo(span, 12); c.closePath(); c.fill(); c.stroke();
  if (parts[1]) { c.fillStyle = col(1); for (const s of [-1, 1]) { c.fillRect(s * 11 - 2, -10 - parts[1], 4, 14 + parts[1]); c.strokeRect(s * 11 - 2, -10 - parts[1], 4, 14 + parts[1]); } }
  c.fillStyle = '#5aa9ff';
  c.beginPath(); c.moveTo(0, -23); c.quadraticCurveTo(11, -6, 7, 14); c.lineTo(-7, 14); c.quadraticCurveTo(-11, -6, 0, -23); c.fill(); c.stroke();
  if (parts[2]) { c.fillStyle = col(2); c.beginPath(); c.arc(0, 8, 4.5, 0, 6.3); c.fill(); c.stroke(); }
  if (parts[3]) { c.fillStyle = col(3); c.fillRect(-9, 13, 18, 4); c.strokeRect(-9, 13, 18, 4); }
  if (parts[4]) { c.fillStyle = col(4); c.beginPath(); c.moveTo(0, -31); c.lineTo(4, -20); c.lineTo(-4, -20); c.closePath(); c.fill(); c.stroke(); }
  c.fillStyle = '#d8fbff';
  c.beginPath(); c.ellipse(0, -5, 4.2, 7, 0, 0, 6.3); c.fill(); c.stroke();
}
export function drawShipPicture(cv: HTMLCanvasElement, parts: number[]) {
  const c = cv.getContext('2d')!;
  c.setTransform(cv.width / 70, 0, 0, cv.width / 70, cv.width / 2, cv.height / 2);
  c.clearRect(-50, -50, 100, 100);
  shipShape(c, parts, 0.2);
}

export function drawRun(c: CanvasRenderingContext2D, r: Run, sector: number, parts: number[], scale: number) {
  const S = SECTORS[sector], H = r.h, t = r.t;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, S.sky[1]); sky.addColorStop(1, S.sky[0]);
  c.fillStyle = sky; c.fillRect(0, 0, RW, H);
  const neb = c.createRadialGradient(RW * 0.3, (t * 12) % (H * 1.6) - H * 0.3, 0, RW * 0.3, (t * 12) % (H * 1.6) - H * 0.3, 240);
  neb.addColorStop(0, S.nebula + '55'); neb.addColorStop(1, S.nebula + '00');
  c.fillStyle = neb; c.fillRect(0, 0, RW, H);
  c.fillStyle = '#fff';
  for (let i = 0; i < 70; i++) { const z = 0.3 + ((i * 37) % 70) / 100, y = (i * 97.3 + t * 220 * z) % H; c.globalAlpha = z; c.fillRect((i * 61.7) % RW, y, 1.6, 3 + z * 9); }
  c.globalAlpha = 1;
  if (r.shake > 0) c.translate(Math.sin(t * 90) * r.shake * 5, Math.cos(t * 77) * r.shake * 5);

  for (const g of r.gems) { c.fillStyle = g.v > 1 ? '#ff8af4' : S.gem; c.strokeStyle = '#0a0d1a'; c.lineWidth = 1.5; const s = g.v > 1 ? 9 : 7; c.beginPath(); c.moveTo(g.x, g.y - s); c.lineTo(g.x + s * 0.7, g.y); c.lineTo(g.x, g.y + s); c.lineTo(g.x - s * 0.7, g.y); c.closePath(); c.fill(); c.stroke(); }
  for (const k of r.rocks) {
    c.save(); c.translate(k.x, k.y); c.rotate(k.rot);
    const col = k.gold ? ['#e8b830', '#a87810', '#fff0a0'] : S.rock;
    c.fillStyle = k.hurt > 0 ? '#fff' : col[0]; c.strokeStyle = '#0a0d1a'; c.lineWidth = 2.5;
    c.beginPath();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, q = k.r * (0.84 + ((k.seed >> i) % 7) * 0.03); if (i) c.lineTo(Math.cos(a) * q, Math.sin(a) * q); else c.moveTo(q, 0); }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = col[1]; c.beginPath(); c.arc(-k.r * 0.25, k.r * 0.2, k.r * 0.24, 0, 6.3); c.arc(k.r * 0.35, -k.r * 0.25, k.r * 0.16, 0, 6.3); c.fill();
    c.fillStyle = col[2]; c.beginPath(); c.arc(-k.r * 0.35, -k.r * 0.4, k.r * 0.12, 0, 6.3); c.fill();
    c.restore();
  }
  for (const a of r.aliens) {
    c.save(); c.translate(a.x, a.y); c.rotate(Math.sin(t * 5 + a.side) * 0.15);
    c.lineWidth = 2; c.strokeStyle = '#0a0d1a';
    c.fillStyle = 'rgba(160,240,255,.8)'; c.beginPath(); c.arc(0, -4, 10, Math.PI, 0); c.fill(); c.stroke();
    c.fillStyle = '#7ee08a'; c.fillRect(-5, -11, 10, 8);
    c.fillStyle = '#111'; c.fillRect(-3, -8, 2, 3); c.fillRect(2, -8, 2, 3);
    c.fillStyle = a.hurt > 0 ? '#fff' : ['#7a3fd0', '#e0457a', '#e08a2a'][a.kind];
    c.beginPath(); c.ellipse(0, 1, 18, 7, 0, 0, 6.3); c.fill(); c.stroke();
    c.fillStyle = '#ffe066'; for (const x of [-11, 0, 11]) c.fillRect(x - 1.5, 0, 3, 3);
    c.restore();
  }
  if (r.dragon) drawDragon(c, r, t);
  for (const b of r.shots) { c.fillStyle = b.col; c.fillRect(b.x - 2, b.y - 9, 4, 14); }
  for (const b of r.bad) { c.fillStyle = '#ff4a3a'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.3); c.fill(); c.fillStyle = '#ffe066'; c.beginPath(); c.arc(b.x, b.y, b.r * 0.5, 0, 6.3); c.fill(); }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const p of r.powers) {
    c.fillStyle = 'rgba(255,224,102,.25)'; c.beginPath(); c.arc(p.x, p.y, 21 + Math.sin(t * 8) * 2, 0, 6.3); c.fill();
    c.strokeStyle = '#ffe066'; c.lineWidth = 2; c.stroke();
    c.font = '20px system-ui, sans-serif'; c.fillStyle = '#fff'; c.fillText(POWERS[p.k].icon, p.x, p.y + 1);
  }
  if (r.over !== 'lose') {
    r.wings.forEach((m, i) => { const p = r.wingPos(i); c.save(); c.translate(p.x, p.y); c.rotate(-Math.PI / 2); drawMachine(c, m, 24, t); c.restore(); });
    if (r.ship.safe <= 0 || Math.floor(t * 14) % 2) { c.save(); c.translate(r.ship.x, r.ship.y); shipShape(c, parts, t); c.restore(); }
    if (r.bubble) { c.strokeStyle = 'rgba(127,243,255,.9)'; c.fillStyle = 'rgba(127,243,255,.15)'; c.lineWidth = 2.5; c.beginPath(); c.arc(r.ship.x, r.ship.y, 31, 0, 6.3); c.fill(); c.stroke(); }
  }
  for (const b of r.bits) { c.globalAlpha = Math.min(1, (b.life / b.max) * 1.6); c.fillStyle = b.col; c.fillRect(b.x - b.r / 2, b.y - b.r / 2, b.r, b.r); }
  c.globalAlpha = 1;
  if (r.flash > 0) { c.fillStyle = `rgba(255,255,255,${r.flash * 0.8})`; c.fillRect(-9, -9, RW + 18, H + 18); }
  if (r.sayT > 0) { c.globalAlpha = Math.min(1, r.sayT * 2); c.font = '900 23px ui-rounded, system-ui, sans-serif'; c.lineWidth = 5; c.strokeStyle = '#0a0d1a'; c.strokeText(r.said, RW / 2, H * 0.4, RW - 24); c.fillStyle = '#ffe066'; c.fillText(r.said, RW / 2, H * 0.4, RW - 24); c.globalAlpha = 1; }
}

function drawDragon(c: CanvasRenderingContext2D, r: Run, t: number) {
  const g = r.dragon!;
  const left = g.state === 'dead' ? SEGS - Math.floor(g.st / 0.11) : SEGS;
  c.lineWidth = 2.5; c.strokeStyle = '#0a0d1a';
  for (let i = SEGS - 1; i > 0; i--) {
    if (i >= left || i * 5 >= g.path.length) continue;
    const p = r.seg(i), q = 19 - i * 0.7;
    if (i === 3 || i === 7) for (const s of [-1, 1]) {
      const f = Math.sin(t * 7 + i) * 12;
      c.fillStyle = '#ff6af0aa'; c.beginPath(); c.moveTo(p.x, p.y - 6); c.lineTo(p.x + s * 52, p.y - 26 + f); c.lineTo(p.x + s * 38, p.y + 4 + f * 0.5); c.lineTo(p.x + s * 22, p.y + 9); c.closePath(); c.fill(); c.stroke();
    }
    c.fillStyle = i % 2 ? '#7a2fd8' : '#a34af0';
    c.beginPath(); c.arc(p.x, p.y, q, 0, 6.3); c.fill(); c.stroke();
    c.fillStyle = '#ffd23a'; c.beginPath(); c.moveTo(p.x - 5, p.y - q * 0.4); c.lineTo(p.x, p.y - q - 5); c.lineTo(p.x + 5, p.y - q * 0.4); c.fill();
  }
  if (left <= 0) return;
  const angry = g.hp < g.max * 0.5;
  c.save(); c.translate(g.x, g.y); c.rotate(Math.sin(t * 3) * 0.08);
  c.fillStyle = '#ffd23a';
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 12, -18); c.quadraticCurveTo(s * 34, -30, s * 28, -48); c.quadraticCurveTo(s * 16, -36, s * 4, -22); c.closePath(); c.fill(); c.stroke(); }
  c.fillStyle = g.hurt > 0 && Math.floor(t * 20) % 5 === 0 ? '#ffc0ea' : angry ? '#d8287a' : '#8f38e8';
  c.beginPath(); c.moveTo(-26, -16); c.quadraticCurveTo(0, -34, 26, -16); c.lineTo(17, 22); c.quadraticCurveTo(0, 36, -17, 22); c.closePath(); c.fill(); c.stroke();
  const open = g.state === 'breath' ? 9 : 3;
  c.fillStyle = '#2a0620'; c.beginPath(); c.ellipse(0, 17, 12, open, 0, 0, 6.3); c.fill();
  c.fillStyle = '#fff'; for (const x of [-7, 0, 7]) { c.beginPath(); c.moveTo(x - 2.5, 17 - open * 0.7); c.lineTo(x, 23 - open * 0.4); c.lineTo(x + 2.5, 17 - open * 0.7); c.fill(); }
  for (const s of [-1, 1]) { c.fillStyle = angry ? '#ffef5a' : '#7dff8a'; c.beginPath(); c.moveTo(s * 5, -2); c.lineTo(s * 18, -12); c.lineTo(s * 16, 2); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#111'; c.fillRect(s * 12 - 1.5, -7, 3, 7); }
  c.restore();
}

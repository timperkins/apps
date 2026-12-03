// Starpoculeps drawing: space, the asteroid, the mining fleet, comets and sparkles. All drawn in code.
import { MACHINES, ROCK_HP, SECTORS } from './data';

const TAU = Math.PI * 2;

/** Little seeded random so each asteroid keeps its shape. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- the fleet ----------
/** Beam colour for each machine. */
const BEAM = ['#9ff4ff', '#ff4a4a', '#5aa9ff', '#ffd23a', '#7dff8a', '#ff5ae0', '#ffa53a', '#c8f0ff', '#ffe066', '#b46aff', '#ffffff'];
/** Big machines (one shown each, far away), small ones fly around the asteroid. */
const BIG_FROM = 4;

/** Draws machine m centred at 0,0 facing right, about `s` pixels across. t is time for spinning parts. */
export function drawMachine(c: CanvasRenderingContext2D, m: number, s: number, t: number) {
  const k = s / 40;
  c.save();
  c.scale(k, k);
  c.lineJoin = 'round';
  c.lineWidth = 2;
  c.strokeStyle = '#141826';
  const id = MACHINES[m].id;
  if (id === 'drone') {
    c.fillStyle = '#d9dde3';
    c.beginPath(); c.ellipse(0, -13, 14, 2.5, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(0, -11); c.lineTo(0, -6); c.stroke();
    c.fillStyle = '#b8c0cc';
    c.beginPath(); c.arc(0, 2, 11, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#16222c';
    c.beginPath(); c.ellipse(3, 0, 6, 4, 0, 0, TAU); c.fill();
    c.fillStyle = '#7ff3ff'; c.fillRect(1, -1.5, 2.5, 2.5); c.fillRect(5, -1.5, 2.5, 2.5);
  } else if (id === 'drill') {
    c.fillStyle = '#c94a3a';
    c.beginPath(); c.moveTo(6, -8); c.lineTo(20, 0); c.lineTo(6, 8); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#ffd0c0'; c.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) { const x = 8 + i * 4 + ((t * 12) % 4); c.beginPath(); c.moveTo(x, -6 + i * 2); c.lineTo(x + 2, 6 - i * 2); c.stroke(); }
    c.strokeStyle = '#141826'; c.lineWidth = 2;
    c.fillStyle = '#e6e0d6';
    c.beginPath(); c.roundRect(-16, -9, 23, 18, 5); c.fill(); c.stroke();
    c.fillStyle = '#3a6fd8'; c.beginPath(); c.arc(-6, 0, 4, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#ffb030'; c.beginPath(); c.moveTo(-16, -5); c.lineTo(-23 - Math.sin(t * 30) * 2, 0); c.lineTo(-16, 5); c.fill();
  } else if (id === 'tug') {
    c.fillStyle = '#4f6fb8';
    c.beginPath(); c.roundRect(-16, -10, 24, 20, 3); c.fill(); c.stroke();
    c.fillStyle = '#9fc4ff'; c.fillRect(-12, -6, 6, 5); c.strokeRect(-12, -6, 6, 5);
    c.fillStyle = '#c9d4e8';
    c.beginPath(); c.ellipse(12, 0, 5, 12, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#5aa9ff'; c.beginPath(); c.arc(14, 0, 3, 0, TAU); c.fill();
    c.fillStyle = '#ffb030'; c.beginPath(); c.moveTo(-16, -6); c.lineTo(-22 - Math.sin(t * 25) * 2, 0); c.lineTo(-16, 6); c.fill();
  } else if (id === 'hauler') {
    c.fillStyle = '#e8b33a';
    c.beginPath(); c.roundRect(4, -9, 16, 18, [2, 8, 8, 2]); c.fill(); c.stroke();
    c.fillStyle = '#9fe8ff'; c.fillRect(12, -5, 5, 5); c.strokeRect(12, -5, 5, 5);
    const box = ['#d0503a', '#3aa060', '#3a7ad0'];
    for (let i = 0; i < 3; i++) { c.fillStyle = box[i]; c.beginPath(); c.rect(-22 + i * 9, -8, 8, 16); c.fill(); c.stroke(); }
    c.fillStyle = '#ffb030'; c.beginPath(); c.moveTo(-22, -5); c.lineTo(-28 - Math.sin(t * 25) * 2, 0); c.lineTo(-22, 5); c.fill();
  } else if (id === 'station') {
    c.save(); c.rotate(t * 0.4);
    c.strokeStyle = '#141826'; c.lineWidth = 7;
    c.beginPath(); c.arc(0, 0, 16, 0, TAU); c.stroke();
    c.strokeStyle = '#b8c0cc'; c.lineWidth = 4;
    c.beginPath(); c.arc(0, 0, 16, 0, TAU); c.stroke();
    c.strokeStyle = '#8a93a3'; c.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); c.stroke(); }
    c.fillStyle = '#ffe9a0';
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + 0.4; c.fillRect(Math.cos(a) * 16 - 1, Math.sin(a) * 16 - 1, 2, 2); }
    c.restore();
    c.fillStyle = '#7dff8a'; c.strokeStyle = '#141826'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.stroke();
  } else if (id === 'plasma') {
    c.fillStyle = 'rgba(255,90,224,.35)'; c.beginPath(); c.arc(16, 0, 7 + Math.sin(t * 9) * 1.5, 0, TAU); c.fill();
    c.fillStyle = '#5a3a80';
    c.beginPath(); c.moveTo(20, 0); c.lineTo(-12, -14); c.lineTo(-6, 0); c.lineTo(-12, 14); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#ff5ae0'; c.beginPath(); c.moveTo(14, 0); c.lineTo(0, -4); c.lineTo(0, 4); c.fill();
    c.fillStyle = '#ffb0f4'; c.beginPath(); c.arc(17, 0, 3, 0, TAU); c.fill();
  } else if (id === 'crusher') {
    const open = 0.25 + Math.abs(Math.sin(t * 2)) * 0.35;
    c.fillStyle = '#9a7a5a';
    for (const sgn of [-1, 1]) {
      c.save(); c.rotate(sgn * open);
      c.beginPath(); c.moveTo(-8, 0); c.lineTo(18, sgn * 2); c.lineTo(16, sgn * 9); c.lineTo(-6, sgn * 10); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#e6e0d6'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(4 + i * 5, sgn * 2); c.lineTo(6 + i * 5, sgn * 5); c.lineTo(8 + i * 5, sgn * 2); c.fill(); }
      c.fillStyle = '#9a7a5a';
      c.restore();
    }
    c.fillStyle = '#5a4630'; c.beginPath(); c.roundRect(-18, -8, 14, 16, 3); c.fill(); c.stroke();
    c.fillStyle = '#ffa53a'; c.beginPath(); c.arc(-11, 0, 3, 0, TAU); c.fill();
  } else if (id === 'comet') {
    c.fillStyle = '#3a8a8a'; c.beginPath(); c.roundRect(-20, -6, 16, 12, 4); c.fill(); c.stroke();
    c.strokeStyle = '#c8f0ff'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(8, 0, 13, -1.2, 1.2); c.stroke();
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(-4, 0); c.lineTo(8 + Math.cos(i * 0.5) * 13, Math.sin(i * 0.5) * 13); c.stroke(); }
    c.beginPath(); c.arc(8, 0, 7, -1.1, 1.1); c.stroke();
    c.fillStyle = '#c8f0ff'; c.beginPath(); c.arc(-12, 0, 2.5, 0, TAU); c.fill();
  } else if (id === 'grinder') {
    c.save(); c.rotate(t * 1.5);
    c.fillStyle = '#c9a03a';
    c.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i * TAU) / 24, r = i % 2 ? 14 : 19; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#ffe066'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#141826'; c.fillRect(-1.5, -7, 3, 14);
    c.restore();
  } else if (id === 'hole') {
    c.save(); c.scale(1, 0.45); c.rotate(t * 0.8);
    const g = c.createRadialGradient(0, 0, 8, 0, 0, 20);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#d08aff'); g.addColorStop(1, 'rgba(120,40,200,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.fill();
    c.restore();
    c.fillStyle = '#000'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill();
    c.strokeStyle = '#b46aff'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 8.5, 0, TAU); c.stroke();
  } else {
    // galaxy harvester: a swirl with a bright core and a ring of collector pods
    c.save(); c.rotate(t * 0.6);
    for (let arm = 0; arm < 3; arm++) {
      c.strokeStyle = ['#7ab8ff', '#ff9ae0', '#fff3a0'][arm]; c.lineWidth = 3;
      c.beginPath();
      for (let i = 0; i < 20; i++) { const a = arm * (TAU / 3) + i * 0.22, r = 2 + i * 0.95; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.stroke();
    }
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 5, 0, TAU); c.fill();
    c.fillStyle = '#d9dde3'; c.strokeStyle = '#141826'; c.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; c.beginPath(); c.arc(Math.cos(a) * 19, Math.sin(a) * 19, 2.5, 0, TAU); c.fill(); c.stroke(); }
    c.restore();
  }
  c.restore();
}

// ---------- the scene ----------
interface Star { x: number; y: number; z: number; tw: number }
interface Bit { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; col: string; rot: number; vr: number; grav?: boolean; toX?: number; toY?: number }
interface Floater { x: number; y: number; text: string; life: number; col: string; size: number }
interface Beam { m: number; x: number; y: number; life: number }
export interface Comet { x: number; y: number; vx: number; vy: number; life: number }

export class Scene {
  c: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  dpr = 1;
  cx = 0;
  cy = 0;
  R = 60;
  stars: Star[] = [];
  bits: Bit[] = [];
  floaters: Floater[] = [];
  beams: Beam[] = [];
  comet: Comet | null = null;
  t = 0;
  wobble = 0;
  flash = 0;
  /** 0..1 slide-in after an asteroid breaks. */
  arrive = 1;
  rockSeed = 1;
  rockShape: { pts: number[]; craters: [number, number, number][]; gems: [number, number, number][]; cracks: [number, number][][] } = { pts: [], craters: [], gems: [], cracks: [] };
  warpFx = 0;

  constructor(public cv: HTMLCanvasElement) {
    this.c = cv.getContext('2d')!;
    const r = rng(7);
    for (let i = 0; i < 220; i++) this.stars.push({ x: r(), y: r(), z: 0.2 + r() * 0.8, tw: r() * TAU });
    this.newRock();
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.cv.width = Math.round(w * this.dpr);
    this.cv.height = Math.round(h * this.dpr);
    this.cx = w / 2;
    this.cy = h * 0.54;
    this.R = Math.max(50, Math.min(w, h) * 0.2);
  }

  newRock() {
    this.rockSeed = (this.rockSeed * 7919 + 13) % 100000;
    const r = rng(this.rockSeed);
    const n = 22, pts: number[] = [];
    const bumps = [r() * TAU, r() * TAU, r() * TAU];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      pts.push(0.86 + Math.sin(a * 2 + bumps[0]) * 0.06 + Math.sin(a * 3 + bumps[1]) * 0.05 + Math.sin(a * 5 + bumps[2]) * 0.03 + r() * 0.04);
    }
    const craters: [number, number, number][] = [];
    for (let i = 0; i < 7; i++) { const a = r() * TAU, d = r() * 0.6; craters.push([Math.cos(a) * d, Math.sin(a) * d, 0.08 + r() * 0.14]); }
    const gems: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) { const a = r() * TAU, d = r() * 0.75; gems.push([Math.cos(a) * d, Math.sin(a) * d, 0.025 + r() * 0.035]); }
    const cracks: [number, number][][] = [];
    for (let i = 0; i < 6; i++) {
      let a = r() * TAU, d = 0.05;
      const line: [number, number][] = [[Math.cos(a) * d, Math.sin(a) * d]];
      for (let j = 0; j < 4; j++) { a += (r() - 0.5) * 0.9; d += 0.17; line.push([Math.cos(a) * d, Math.sin(a) * d]); }
      cracks.push(line);
    }
    this.rockShape = { pts, craters, gems, cracks };
  }

  hitRock(x: number, y: number) {
    const dx = x - this.cx, dy = y - this.cy;
    return dx * dx + dy * dy < (this.R * 1.05) ** 2;
  }

  hitComet(x: number, y: number) {
    const k = this.comet;
    if (!k) return false;
    const s = Math.max(26, this.R * 0.3);
    return (x - k.x) ** 2 + (y - k.y) ** 2 < s * s;
  }

  /** Chips flying off where you tapped. */
  chip(x: number, y: number, sector: number, n = 6) {
    const col = SECTORS[sector].rock;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(y - this.cy, x - this.cx) + (Math.random() - 0.5) * 1.6, sp = 80 + Math.random() * 160;
      this.bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2 + Math.random() * 4, life: 0.7, max: 0.7, col: col[Math.floor(Math.random() * 3)], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, grav: true });
    }
    this.wobble = 1;
  }

  boom(sector: number, golden: boolean) {
    const col = golden ? ['#ffd84a', '#c99410', '#fff3a0'] : SECTORS[sector].rock;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU, sp = 120 + Math.random() * 320;
      this.bits.push({ x: this.cx + Math.cos(a) * this.R * 0.4, y: this.cy + Math.sin(a) * this.R * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 3 + Math.random() * 8, life: 1.1, max: 1.1, col: col[i % 3], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10 });
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU, sp = 60 + Math.random() * 200;
      this.bits.push({ x: this.cx, y: this.cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2 + Math.random() * 3, life: 0.9, max: 0.9, col: golden ? '#fff3a0' : SECTORS[sector].gem, rot: 0, vr: 0 });
    }
    this.flash = 1;
    this.arrive = 0;
    this.newRock();
  }

  float(x: number, y: number, text: string, col = '#fff', size = 20) {
    this.floaters.push({ x, y, text, life: 1, col, size });
    if (this.floaters.length > 40) this.floaters.shift();
  }

  /** Where the k-th small ship of machine m is right now. */
  shipPos(m: number, k: number, count: number) {
    const ring = this.R * (1.45 + m * 0.32);
    const speed = 0.35 / (1 + m * 0.4);
    const a = this.t * speed * (m % 2 ? -1 : 1) + (k / count) * TAU + m * 1.3;
    return { x: this.cx + Math.cos(a) * ring, y: this.cy + Math.sin(a) * ring * 0.55, a, ring };
  }

  /** Spots for the big machines, around the edges of the view. */
  bigPos(m: number) {
    const spots = [[0.13, 0.25], [0.87, 0.25], [0.12, 0.84], [0.88, 0.84], [0.1, 0.55], [0.9, 0.55], [0.5, 0.9]];
    const [fx, fy] = spots[(m - BIG_FROM) % spots.length];
    return { x: this.w * fx, y: this.h * fy + Math.sin(this.t * 0.7 + m) * 6 };
  }

  update(dt: number, owned: number[], sector: number) {
    this.t += dt;
    this.wobble = Math.max(0, this.wobble - dt * 6);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.arrive = Math.min(1, this.arrive + dt * 1.8);
    this.warpFx = Math.max(0, this.warpFx - dt * 0.6);
    // ships fire beams now and then, and ore flies back to them
    for (let m = 0; m < MACHINES.length; m++) {
      if (!owned[m]) continue;
      const shown = m < BIG_FROM ? Math.min(owned[m], 8) : 1;
      const chance = dt * (m < BIG_FROM ? 0.5 : 0.35) * shown;
      if (Math.random() < chance && this.beams.length < 30) {
        const k = Math.floor(Math.random() * shown);
        const p = m < BIG_FROM ? this.shipPos(m, k, shown) : this.bigPos(m);
        this.beams.push({ m, x: p.x, y: p.y, life: 0.35 });
        const col = SECTORS[sector].gem;
        const a = Math.atan2(p.y - this.cy, p.x - this.cx);
        this.bits.push({ x: this.cx + Math.cos(a) * this.R * 0.8, y: this.cy + Math.sin(a) * this.R * 0.8, vx: 0, vy: 0, r: 2.5, life: 0.8, max: 0.8, col, rot: 0, vr: 0, toX: p.x, toY: p.y });
      }
    }
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter((b) => b.life > 0);
    for (const b of this.bits) {
      b.life -= dt;
      if (b.toX !== undefined) {
        const f = 1 - b.life / b.max;
        b.x += (b.toX - b.x) * Math.min(1, dt * 4 + f * 0.1);
        b.y += (b.toY! - b.y) * Math.min(1, dt * 4 + f * 0.1);
      } else {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 1 - dt * 1.5;
        b.vy *= 1 - dt * 1.5;
        if (b.grav) b.vy += 300 * dt;
        b.rot += b.vr * dt;
      }
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    if (this.bits.length > 400) this.bits.splice(0, this.bits.length - 400);
    for (const f of this.floaters) { f.life -= dt * 0.9; f.y -= dt * 60; }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    if (this.comet) {
      const k = this.comet;
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.life -= dt;
      if (k.life <= 0) this.comet = null;
    }
  }

  spawnComet() {
    const fromLeft = Math.random() < 0.5;
    const y = this.h * (0.15 + Math.random() * 0.5);
    const time = 9;
    const vx = ((this.w + 160) / time) * (fromLeft ? 1 : -1);
    this.comet = { x: fromLeft ? -80 : this.w + 80, y, vx, vy: (Math.random() - 0.3) * 20, life: time };
  }

  draw(owned: number[], sector: number, hp: number, golden: boolean, frenzy: boolean) {
    const c = this.c, { w, h } = this, S = SECTORS[sector];
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // sky
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, S.sky[0]);
    g.addColorStop(1, S.sky[1]);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // nebula clouds
    c.globalAlpha = 0.22;
    for (let i = 0; i < 3; i++) {
      const nx = w * (0.2 + i * 0.3) + Math.sin(this.t * 0.05 + i) * 30, ny = h * (0.3 + (i % 2) * 0.4), nr = Math.max(w, h) * 0.35;
      const ng = c.createRadialGradient(nx, ny, 0, nx, ny, nr);
      ng.addColorStop(0, i === 1 ? '#ffffff' : S.nebula);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = ng;
      c.fillRect(0, 0, w, h);
    }
    c.globalAlpha = 1;
    // stars drift past (faster while warping)
    const drift = 6 + this.warpFx * 900;
    for (const s of this.stars) {
      const x = (((s.x * w - this.t * drift * s.z) % w) + w) % w, y = s.y * h;
      const a = 0.4 + 0.6 * Math.abs(Math.sin(this.t * 1.5 + s.tw));
      c.fillStyle = `rgba(255,250,235,${a * s.z})`;
      if (this.warpFx > 0.05) c.fillRect(x, y, 1 + this.warpFx * 40 * s.z, 1.2);
      else c.fillRect(x, y, 1.6 * s.z + 0.4, 1.6 * s.z + 0.4);
    }
    if (frenzy) {
      c.fillStyle = `rgba(255,210,60,${0.08 + Math.sin(this.t * 6) * 0.04})`;
      c.fillRect(0, 0, w, h);
    }

    // big machines in the distance
    for (let m = BIG_FROM; m < MACHINES.length; m++) {
      if (!owned[m]) continue;
      const p = this.bigPos(m);
      c.save();
      c.translate(p.x, p.y);
      drawMachine(c, m, Math.max(54, this.R * 0.75), this.t);
      c.restore();
      if (owned[m] > 1) this.label(p.x, p.y + Math.max(30, this.R * 0.42), `×${owned[m]}`);
    }

    // beams under the ships
    for (const b of this.beams) {
      c.strokeStyle = BEAM[b.m];
      c.globalAlpha = Math.min(1, b.life * 4);
      c.lineWidth = b.m < BIG_FROM ? 2 : 4;
      c.beginPath();
      c.moveTo(b.x, b.y);
      const a = Math.atan2(b.y - this.cy, b.x - this.cx);
      c.lineTo(this.cx + Math.cos(a) * this.R * 0.8, this.cy + Math.sin(a) * this.R * 0.8);
      c.stroke();
    }
    c.globalAlpha = 1;

    // ships behind the asteroid (top half of their orbit), then the asteroid, then ships in front
    const ships: { m: number; x: number; y: number; a: number; front: boolean }[] = [];
    for (let m = 0; m < BIG_FROM; m++) {
      const shown = Math.min(owned[m], 8);
      for (let k = 0; k < shown; k++) {
        const p = this.shipPos(m, k, shown);
        ships.push({ m, x: p.x, y: p.y, a: p.a, front: Math.sin(p.a) > 0 });
      }
    }
    const drawShip = (s: (typeof ships)[number]) => {
      c.save();
      c.translate(s.x, s.y);
      const dir = s.m % 2 ? -1 : 1;
      c.rotate(Math.atan2(Math.cos(s.a) * 0.55 * dir, -Math.sin(s.a) * dir));
      drawMachine(c, s.m, Math.max(24, this.R * 0.34) * (s.front ? 1 : 0.85), this.t);
      c.restore();
    };
    ships.filter((s) => !s.front).forEach(drawShip);
    this.drawRock(sector, hp, golden);
    ships.filter((s) => s.front).forEach(drawShip);

    // bits
    for (const b of this.bits) {
      c.globalAlpha = Math.min(1, b.life / b.max * 2);
      c.fillStyle = b.col;
      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.rot);
      c.fillRect(-b.r / 2, -b.r / 2, b.r, b.r);
      c.restore();
    }
    c.globalAlpha = 1;

    // comet
    if (this.comet) this.drawComet(this.comet);

    // floating numbers
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const f of this.floaters) {
      c.globalAlpha = Math.min(1, f.life * 2);
      c.font = `900 ${f.size}px ui-rounded, system-ui, sans-serif`;
      c.lineWidth = 4;
      c.strokeStyle = '#0a0d1a';
      c.strokeText(f.text, f.x, f.y);
      c.fillStyle = f.col;
      c.fillText(f.text, f.x, f.y);
    }
    c.globalAlpha = 1;
    if (this.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${this.flash * 0.35})`;
      c.fillRect(0, 0, w, h);
    }
  }

  label(x: number, y: number, t: string) {
    const c = this.c;
    c.font = '800 13px ui-rounded, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 3;
    c.strokeStyle = '#0a0d1a';
    c.strokeText(t, x, y);
    c.fillStyle = '#e8f0ff';
    c.fillText(t, x, y);
  }

  drawRock(sector: number, hp: number, golden: boolean) {
    const c = this.c, S = SECTORS[sector], sh = this.rockShape;
    const ease = 1 - (1 - this.arrive) ** 3;
    const x = this.cx + (1 - ease) * this.w * 0.6, y = this.cy;
    const R = this.R * (1 + this.wobble * 0.05) * (0.5 + 0.5 * ease);
    const [base, dark, light] = golden ? ['#e8b830', '#a87810', '#fff0a0'] : S.rock;
    c.save();
    c.translate(x, y);
    c.rotate(this.t * 0.08);
    // glow
    const gl = c.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 1.4);
    gl.addColorStop(0, golden ? 'rgba(255,220,80,.45)' : 'rgba(255,255,255,.08)');
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gl;
    c.beginPath(); c.arc(0, 0, R * 1.4, 0, TAU); c.fill();
    // body
    const path = new Path2D();
    sh.pts.forEach((p, i) => {
      const a = (i / sh.pts.length) * TAU;
      if (i === 0) path.moveTo(Math.cos(a) * R * p, Math.sin(a) * R * p);
      else path.lineTo(Math.cos(a) * R * p, Math.sin(a) * R * p);
    });
    path.closePath();
    const bg = c.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.1, 0, 0, R);
    bg.addColorStop(0, light);
    bg.addColorStop(0.55, base);
    bg.addColorStop(1, dark);
    c.fillStyle = bg;
    c.fill(path);
    c.lineWidth = 3;
    c.strokeStyle = '#0a0d1a';
    c.stroke(path);
    c.save();
    c.clip(path);
    for (const [cx, cy, r] of sh.craters) {
      c.fillStyle = dark;
      c.beginPath(); c.arc(cx * R, cy * R, r * R, 0, TAU); c.fill();
      c.fillStyle = light;
      c.globalAlpha = 0.5;
      c.beginPath(); c.arc(cx * R + r * R * 0.2, cy * R + r * R * 0.2, r * R * 0.75, 0, TAU); c.fill();
      c.globalAlpha = 1;
    }
    const gem = golden ? '#ffffff' : S.gem;
    for (const [gx, gy, r] of sh.gems) {
      c.fillStyle = gem;
      c.beginPath();
      c.moveTo(gx * R, gy * R - r * R); c.lineTo(gx * R + r * R, gy * R); c.lineTo(gx * R, gy * R + r * R); c.lineTo(gx * R - r * R, gy * R);
      c.fill();
    }
    // cracks grow as it takes hits
    const dmg = 1 - hp / ROCK_HP;
    c.strokeStyle = '#0a0d1a';
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    const n = Math.floor(dmg * sh.cracks.length * 1.2);
    for (let i = 0; i < Math.min(n, sh.cracks.length); i++) {
      const line = sh.cracks[i];
      const len = Math.min(line.length, 2 + Math.floor(dmg * line.length * 1.2));
      c.beginPath();
      for (let j = 0; j < len; j++) j ? c.lineTo(line[j][0] * R, line[j][1] * R) : c.moveTo(line[j][0] * R, line[j][1] * R);
      c.stroke();
    }
    c.restore();
    if (golden) {
      c.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) {
        const a = this.t * 0.7 + i * 1.3, d = R * (0.3 + ((i * 0.37 + this.t * 0.2) % 0.6));
        const s = 2 + Math.abs(Math.sin(this.t * 3 + i)) * 4;
        c.beginPath();
        c.moveTo(Math.cos(a) * d, Math.sin(a) * d - s); c.lineTo(Math.cos(a) * d + s * 0.3, Math.sin(a) * d); c.lineTo(Math.cos(a) * d, Math.sin(a) * d + s); c.lineTo(Math.cos(a) * d - s * 0.3, Math.sin(a) * d);
        c.fill();
      }
    }
    c.restore();
  }

  drawComet(k: Comet) {
    const c = this.c;
    const s = Math.max(14, this.R * 0.16);
    const dir = Math.sign(k.vx);
    const tail = c.createLinearGradient(k.x, k.y, k.x - dir * s * 9, k.y);
    tail.addColorStop(0, 'rgba(255,230,120,.9)');
    tail.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = tail;
    c.beginPath();
    c.moveTo(k.x, k.y - s * 0.9);
    c.lineTo(k.x - dir * s * 9, k.y);
    c.lineTo(k.x, k.y + s * 0.9);
    c.fill();
    const pulse = 1 + Math.sin(this.t * 10) * 0.08;
    const g = c.createRadialGradient(k.x, k.y, 0, k.x, k.y, s * 2 * pulse);
    g.addColorStop(0, 'rgba(255,240,160,.9)');
    g.addColorStop(1, 'rgba(255,200,60,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(k.x, k.y, s * 2 * pulse, 0, TAU); c.fill();
    c.fillStyle = '#ffd84a';
    c.strokeStyle = '#7a4a00';
    c.lineWidth = 2;
    c.beginPath(); c.arc(k.x, k.y, s * pulse, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#fff6c8';
    c.beginPath(); c.arc(k.x - s * 0.3, k.y - s * 0.3, s * 0.35, 0, TAU); c.fill();
    if (Math.random() < 0.5) this.bits.push({ x: k.x, y: k.y, vx: -k.vx * 0.2 + (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, r: 2 + Math.random() * 2, life: 0.6, max: 0.6, col: '#ffe066', rot: 0, vr: 0 });
  }
}

// Drawing for Greatest Hits: a bright top-down cartoon city on one 2D canvas.
import { BASE_R, BOSSES, CORE, LAST_WAVE, MINE_POS, TOWER_NAMES, WEAPONS, WORLD, XP_NEED } from './data';
import type { Enemy, Sim, SimEvent } from './sim';

interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string;
  kind: 'spark' | 'smoke' | 'debris' | 'ring' | 'text' | 'flash' | 'glow'; text?: string; rot?: number; vr?: number; grow?: number;
}
interface Beam { x1: number; y1: number; x2: number; y2: number; c: string; life: number }

const TAU = Math.PI * 2;
const ROAD = 55;

export interface Look { body: string; trim: string; face: HTMLImageElement | null; monster: string }

export class Renderer {
  ctx: CanvasRenderingContext2D;
  w = 0; h = 0; dpr = 1;
  cam = { x: CORE.x, y: CORE.y + 100, zoom: 1, shake: 0 };
  parts: Particle[] = [];
  beams: Beam[] = [];
  private grass: CanvasPattern | null = null;
  private paving: CanvasPattern | null = null;
  private dark: HTMLCanvasElement;
  private dctx: CanvasRenderingContext2D;
  private numAcc = new Map<string, { x: number; y: number; v: number; c: string; t: number }>();
  banner: { text: string; sub: string; t: number; color: string } | null = null;
  warnSides: { sides: number[]; t: number } | null = null;
  night = 0; // 0 = day, 1 = full night
  hurtFlash = 0;
  look: Look = { body: '#3c7be0', trim: '#2c3e66', face: null, monster: '#3cb85a' };

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.dark = document.createElement('canvas');
    this.dctx = this.dark.getContext('2d')!;
    this.makePatterns();
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    // the night layer is drawn at half size: it's all soft gradients anyway
    this.dark.width = Math.max(1, Math.round(w / 2)); this.dark.height = Math.max(1, Math.round(h / 2));
  }

  private makePatterns() {
    const g = document.createElement('canvas');
    g.width = g.height = 256;
    const c = g.getContext('2d')!;
    c.fillStyle = '#8bc34a'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = ['#7cb342', '#9ccc65', '#85bd45', '#a5d16b'][i % 4];
      const x = Math.random() * 256, y = Math.random() * 256;
      c.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    for (let i = 0; i < 26; i++) {
      c.fillStyle = i % 3 ? '#fff59d' : '#f8bbd0';
      const x = Math.random() * 256, y = Math.random() * 256;
      c.beginPath(); c.arc(x, y, 2, 0, TAU); c.fill();
    }
    this.grass = this.ctx.createPattern(g, 'repeat');
    const p = document.createElement('canvas');
    p.width = p.height = 64;
    const pc = p.getContext('2d')!;
    pc.fillStyle = '#d7ccc8'; pc.fillRect(0, 0, 64, 64);
    pc.strokeStyle = '#bcaaa4'; pc.lineWidth = 2;
    for (let y = 0; y < 64; y += 16) { pc.beginPath(); pc.moveTo(0, y); pc.lineTo(64, y); pc.stroke(); for (let x = (y / 16) % 2 ? 0 : 16; x < 64; x += 32) { pc.beginPath(); pc.moveTo(x, y); pc.lineTo(x, y + 16); pc.stroke(); } }
    this.paving = this.ctx.createPattern(p, 'repeat');
  }

  // ---------- events into particles ----------
  takeEvents(events: SimEvent[]) {
    for (const ev of events) {
      switch (ev.t) {
        case 'shot':
          if (ev.w === 'rail') break;
          this.puff(ev.x + Math.cos(ev.a) * 34, ev.y + Math.sin(ev.a) * 34, ev.w === 'flamer' ? 0 : 3, '#fff3c4', 140, 3);
          break;
        case 'hit': this.puff(ev.x, ev.y, 4, ev.c, 180, 2.5); break;
        case 'boom':
          this.parts.push({ x: ev.x, y: ev.y, vx: 0, vy: 0, life: 0.18, max: 0.18, size: ev.r * 1.1, color: '#fff7d6', kind: 'flash' });
          this.parts.push({ x: ev.x, y: ev.y, vx: 0, vy: 0, life: 0.45, max: 0.45, size: ev.r, color: '#ffb74d', kind: 'ring' });
          for (let i = 0; i < 14; i++) this.smoke(ev.x, ev.y, ev.r * 0.5);
          this.puff(ev.x, ev.y, 18, '#ffcc4d', 380, 4);
          this.shake(Math.min(14, ev.r / 10));
          break;
        case 'kill': {
          const c = ev.kind === 'boomer' ? '#ba68c8' : ev.kind === 'brute' ? '#558b2f' : '#7cb342';
          this.puff(ev.x, ev.y, ev.kind === 'boss' ? 60 : 10, c, 260, ev.kind === 'boss' ? 8 : 4);
          for (let i = 0; i < 4; i++) this.smoke(ev.x, ev.y, ev.r);
          if (ev.kind === 'boss') this.shake(20);
          break;
        }
        case 'block': {
          const c = ev.kind === 'crate' ? '#a1662f' : ev.kind === 'rock' ? '#9e9e9e' : ev.kind === 'gem' ? '#b388ff' : '#ffca28';
          for (let i = 0; i < 9; i++) this.debris(ev.x, ev.y, c);
          this.puff(ev.x, ev.y, 6, '#fff', 200, 3);
          break;
        }
        case 'mine':
          this.text(ev.x, ev.y, `+${ev.v >= 10 ? Math.round(ev.v) : ev.v.toFixed(ev.v % 1 ? 1 : 0)}`, '#ffd54f', 16);
          this.puff(MINE_POS.x, MINE_POS.y - 20, 3, '#ffe082', 200, 3);
          break;
        case 'crumble':
          for (let i = 0; i < 26; i++) this.debris(ev.x + Math.random() * ev.w, ev.y + Math.random() * ev.h, i % 2 ? ev.color : '#9e9e9e');
          for (let i = 0; i < 12; i++) this.smoke(ev.x + Math.random() * ev.w, ev.y + Math.random() * ev.h, 30);
          this.shake(6);
          break;
        case 'rail': this.beams.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, c: ev.c, life: 0.25 }); break;
        case 'num': {
          // add up the small numbers so the screen doesn't fill up
          const key = `${Math.round(ev.x / 50)},${Math.round(ev.y / 50)},${ev.c}`;
          const n = this.numAcc.get(key);
          if (n) { n.v += ev.v; n.x = ev.x; n.y = ev.y; } else this.numAcc.set(key, { x: ev.x, y: ev.y, v: ev.v, c: ev.c, t: 0.08 });
          break;
        }
        case 'stomp':
          this.parts.push({ x: ev.x, y: ev.y, vx: 0, vy: 0, life: 0.5, max: 0.5, size: ev.r, color: '#fff', kind: 'ring' });
          for (let i = 0; i < 8; i++) this.smoke(ev.x, ev.y, ev.r * 0.6);
          this.shake(ev.r / 14);
          break;
        case 'swipe':
          for (let i = 0; i < 3; i++) this.parts.push({ x: ev.x, y: ev.y, vx: 0, vy: 0, life: 0.22, max: 0.22, size: 70 + i * 16, color: '#ffffff', kind: 'glow', rot: ev.a });
          this.shake(4);
          break;
        case 'hurt': this.hurtFlash = 0.35; this.shake(3); break;
        case 'pickup':
          if (ev.kind === 'weapon' && ev.weapon) this.flashBanner(`${WEAPONS[ev.weapon].icon} ${WEAPONS[ev.weapon].name}!`, `${WEAPONS[ev.weapon].ammo} shots`, WEAPONS[ev.weapon].color, 1.6);
          break;
        case 'night': this.warnSides = { sides: ev.sides, t: 6 }; break;
        case 'mega': this.shake(16); break;
        case 'bossfx':
          if (ev.kind === 'leap') this.text(ev.x, ev.y - 100, 'JUMP!', '#fff', 26);
          break;
      }
    }
  }

  flashBanner(text: string, sub: string, color: string, t = 2.6) { this.banner = { text, sub, t, color }; }

  shake(n: number) { this.cam.shake = Math.min(24, Math.max(this.cam.shake, n)); }

  private puff(x: number, y: number, n: number, color: string, speed: number, size: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * (0.3 + Math.random() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25 + Math.random() * 0.3, max: 0.55, size: size * (0.6 + Math.random()), color, kind: 'spark' });
    }
  }
  private smoke(x: number, y: number, spread: number) {
    const a = Math.random() * TAU, d = Math.random() * spread;
    this.parts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 30, life: 0.8 + Math.random() * 0.8, max: 1.6, size: 10 + Math.random() * 16, color: Math.random() < 0.5 ? '#9e9e9e' : '#bdbdbd', kind: 'smoke', grow: 20 });
  }
  private debris(x: number, y: number, color: string) {
    const a = Math.random() * TAU, s = 80 + Math.random() * 260;
    this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.5, max: 1, size: 4 + Math.random() * 6, color, kind: 'debris', rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14 });
  }
  text(x: number, y: number, text: string, color: string, size: number) {
    this.parts.push({ x, y, vx: (Math.random() - 0.5) * 20, vy: -70, life: 0.9, max: 0.9, size, color, kind: 'text', text });
  }

  // ---------- main draw ----------
  draw(sim: Sim, dt: number, ui: { aimX: number; aimY: number; showAim: boolean; touch: boolean; hud: boolean }) {
    const { ctx } = this;
    const p = sim.player;

    // camera
    const mega = p.megaT > 0;
    const base = Math.min(this.w, this.h) / (this.w < 700 || this.h < 500 ? 700 : 820);
    const wantZoom = base * (mega ? 0.72 : 1);
    this.cam.zoom += (wantZoom - this.cam.zoom) * Math.min(1, dt * 3);
    const look = p.dead ? 0 : 60;
    const tx = (p.dead ? CORE.x : p.x) + Math.cos(p.aim) * look, ty = (p.dead ? CORE.y : p.y) + Math.sin(p.aim) * look;
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 6);
    this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 6);
    this.cam.shake = Math.max(0, this.cam.shake - dt * 40);
    const sx = (Math.random() - 0.5) * this.cam.shake, sy = (Math.random() - 0.5) * this.cam.shake;
    const z = this.cam.zoom;
    const halfW = this.w / 2 / z, halfH = this.h / 2 / z;
    const view = { x0: this.cam.x - halfW - 120, y0: this.cam.y - halfH - 160, x1: this.cam.x + halfW + 120, y1: this.cam.y + halfH + 120 };
    const inView = (x: number, y: number, r = 0) => x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;

    // night amount
    const wantNight = sim.phase === 'night' ? 1 : sim.phase === 'day' && sim.dayT < 8 ? (8 - sim.dayT) / 8 * 0.6 : 0;
    this.night += (wantNight - this.night) * Math.min(1, dt * 1.5);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#4e6b2e'; ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.translate(this.w / 2 + sx, this.h / 2 + sy);
    ctx.scale(z, z);
    ctx.translate(-this.cam.x, -this.cam.y);

    this.drawGround(view);

    // rubble
    for (const b of sim.buildings) if (!b.alive && inView(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h))) this.drawRubble(b);

    // bombs (only you know where they are)
    for (const b of sim.bombs) if (inView(b.x, b.y, 20)) {
      ctx.fillStyle = '#37474f'; ctx.beginPath(); ctx.arc(b.x, b.y, 11, 0, TAU); ctx.fill();
      ctx.fillStyle = (sim.t * 2) % 1 < 0.5 ? '#ff5252' : '#b71c1c'; ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, TAU); ctx.fill();
    }

    // pickups
    for (const k of sim.pickups) if (inView(k.x, k.y, 20)) this.drawPickup(k.x, k.y, k.kind, k.t, k.weapon);

    // blocks
    for (const b of sim.blocks) if (inView(b.x, b.y, b.r)) this.drawBlock(b.x, b.y, b.r, b.kind, b.hitT > 0, b.hp / b.maxHp, b.spin);

    // the base
    this.drawCore(sim);
    this.drawMine(sim);
    for (const b of sim.barricades) if (inView(b.x, b.y, 80)) this.drawBarricade(b.x, b.y, b.angle, b.hp / b.maxHp, b.hitT > 0);

    // shadows under everything that walks
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    for (const e of sim.enemies) if (inView(e.x, e.y, e.r)) { ctx.beginPath(); ctx.ellipse(e.x + 4, e.y + 6, e.r, e.r * 0.8, 0, 0, TAU); ctx.fill(); }

    for (const e of sim.enemies) if (e.kind !== 'boss' && inView(e.x, e.y, e.r)) this.drawZombie(e, sim.t);
    for (const s of sim.soldiers) if (inView(s.x, s.y, 20)) this.drawSoldier(s.x, s.y, s.kind, s.face, s.walk, s.hp / s.maxHp, s.hitT > 0);
    for (const t of sim.turrets) if (inView(t.x, t.y, 40)) this.drawTurret(t.x, t.y, t.angle, sim.towerTier, t.recoil, t.hp / t.maxHp, t.hitT > 0);

    // you
    if (!p.dead) {
      if (mega) this.drawMonster(p.x, p.y, p.aim, sim.t, this.look.monster, '#fff3e0', 62, p.megaT < 3 && (sim.t * 6) % 1 < 0.5, true);
      else this.drawTank(p.x, p.y, p.body, p.aim, p.recoil, p.invT > 0 && (sim.t * 10) % 1 < 0.5, sim.t, Math.hypot(p.vx, p.vy));
      if (p.upg.grinder > 0) {
        const n = p.upg.grinder, R = p.r + 46;
        for (let i = 0; i < n; i++) {
          const a = p.sawAngle + (i / n) * TAU;
          this.drawSaw(p.x + Math.cos(a) * R, p.y + Math.sin(a) * R, sim.t * 14);
        }
      }
    }

    // bosses on top of the city
    for (const e of sim.enemies) if (e.kind === 'boss' && e.boss) this.drawBoss(e, sim.t);

    // buildings
    for (const b of sim.buildings) if (b.alive && inView(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h))) this.drawBuilding(b);

    // dragons fly over the roofs
    for (const d of sim.dragons) this.drawDragon(d.x, d.y, d.angle + Math.PI / 2, d.color, sim.t);

    // bullets
    for (const b of sim.bullets) if (inView(b.x, b.y, 30)) this.drawBullet(b.x, b.y, b.vx, b.vy, b.r, b.kind, b.life);

    // beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.life -= dt;
      if (bm.life <= 0) { this.beams.splice(i, 1); continue; }
      const k = bm.life / 0.25;
      ctx.lineCap = 'round';
      ctx.strokeStyle = bm.c; ctx.globalAlpha = k * 0.5; ctx.lineWidth = 22 * k;
      ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.globalAlpha = k; ctx.lineWidth = 6 * k;
      ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    this.updateParticles(dt, inView);

    // aim line for mouse players
    if (ui.showAim && !p.dead && !mega) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.setLineDash([6, 10]);
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(p.aim) * 40, p.y + Math.sin(p.aim) * 40); ctx.lineTo(ui.aimX, ui.aimY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(ui.aimX, ui.aimY, 12, 0, TAU); ctx.moveTo(ui.aimX - 18, ui.aimY); ctx.lineTo(ui.aimX - 6, ui.aimY); ctx.moveTo(ui.aimX + 6, ui.aimY); ctx.lineTo(ui.aimX + 18, ui.aimY); ctx.moveTo(ui.aimX, ui.aimY - 18); ctx.lineTo(ui.aimX, ui.aimY - 6); ctx.moveTo(ui.aimX, ui.aimY + 6); ctx.lineTo(ui.aimX, ui.aimY + 18); ctx.stroke();
    }
    ctx.restore();

    if (this.night > 0.02) this.drawNight(sim, z, sx, sy);
    if (ui.hud) this.drawHud(sim, dt, ui.touch);
  }

  /** Turns a screen point into a world point. */
  toWorld(x: number, y: number) {
    return { x: (x - this.w / 2) / this.cam.zoom + this.cam.x, y: (y - this.h / 2) / this.cam.zoom + this.cam.y };
  }
  toScreen(x: number, y: number) {
    return { x: (x - this.cam.x) * this.cam.zoom + this.w / 2, y: (y - this.cam.y) * this.cam.zoom + this.h / 2 };
  }

  private drawGround(view: { x0: number; y0: number; x1: number; y1: number }) {
    const { ctx } = this;
    const x0 = Math.max(0, view.x0), y0 = Math.max(0, view.y0), x1 = Math.min(WORLD, view.x1), y1 = Math.min(WORLD, view.y1);
    ctx.fillStyle = this.grass ?? '#8bc34a';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // roads
    ctx.fillStyle = '#78808a';
    for (let k = 0; k <= 8; k++) {
      const c = k * 400;
      if (c + ROAD > x0 && c - ROAD < x1) ctx.fillRect(c - ROAD, y0, ROAD * 2, y1 - y0);
      if (c + ROAD > y0 && c - ROAD < y1) ctx.fillRect(x0, c - ROAD, x1 - x0, ROAD * 2);
    }
    // sidewalks and lines
    ctx.strokeStyle = '#c5c9ce'; ctx.lineWidth = 6;
    ctx.setLineDash([]);
    for (let k = 0; k <= 8; k++) {
      const c = k * 400;
      if (c + ROAD > x0 && c - ROAD < x1) { ctx.beginPath(); ctx.moveTo(c - ROAD, y0); ctx.lineTo(c - ROAD, y1); ctx.moveTo(c + ROAD, y0); ctx.lineTo(c + ROAD, y1); ctx.stroke(); }
      if (c + ROAD > y0 && c - ROAD < y1) { ctx.beginPath(); ctx.moveTo(x0, c - ROAD); ctx.lineTo(x1, c - ROAD); ctx.moveTo(x0, c + ROAD); ctx.lineTo(x1, c + ROAD); ctx.stroke(); }
    }
    ctx.strokeStyle = '#ffe082'; ctx.lineWidth = 4; ctx.setLineDash([26, 22]);
    for (let k = 1; k < 8; k++) {
      const c = k * 400;
      if (c > x0 && c < x1) { ctx.beginPath(); ctx.moveTo(c, y0); ctx.lineTo(c, y1); ctx.stroke(); }
      if (c > y0 && c < y1) { ctx.beginPath(); ctx.moveTo(x0, c); ctx.lineTo(x1, c); ctx.stroke(); }
    }
    ctx.setLineDash([]);
    // the base plaza
    ctx.fillStyle = this.paving ?? '#d7ccc8';
    ctx.beginPath(); ctx.arc(CORE.x, CORE.y, BASE_R, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 5; ctx.setLineDash([18, 14]);
    ctx.beginPath(); ctx.arc(CORE.x, CORE.y, BASE_R, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#a1887f'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(CORE.x, CORE.y, BASE_R + 6, 0, TAU); ctx.stroke();
    // map edge
    ctx.strokeStyle = '#33691e'; ctx.lineWidth = 30;
    ctx.strokeRect(-15, -15, WORLD + 30, WORLD + 30);
  }

  private drawBuilding(b: Sim['buildings'][number]) {
    const { ctx } = this;
    const hgt = 10 + b.tall * 10;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.fillRect(b.x + 10, b.y + 12, b.w, b.h);
    // wall (front, facing down the screen)
    ctx.fillStyle = shade(b.color, -0.32);
    ctx.fillRect(b.x, b.y - hgt + b.h, b.w, hgt);
    // windows
    ctx.fillStyle = 'rgba(255,240,180,.75)';
    const rows = b.tall;
    for (let r = 0; r < rows; r++) for (let x = b.x + 12; x < b.x + b.w - 14; x += 24) ctx.fillRect(x, b.y + b.h - hgt + 6 + r * 10, 10, 5);
    // roof
    ctx.fillStyle = b.hitT > 0 ? '#ffffff' : b.color;
    ctx.fillRect(b.x, b.y - hgt, b.w, b.h);
    ctx.strokeStyle = shade(b.color, -0.18); ctx.lineWidth = 4;
    ctx.strokeRect(b.x + 4, b.y - hgt + 4, b.w - 8, b.h - 8);
    // roof stuff
    ctx.fillStyle = shade(b.color, -0.12);
    const ax = b.x + b.w * 0.25, ay = b.y - hgt + b.h * 0.3;
    ctx.fillRect(ax, ay, Math.min(40, b.w * 0.2), Math.min(30, b.h * 0.18));
    ctx.fillStyle = '#90a4ae';
    ctx.beginPath(); ctx.arc(b.x + b.w * 0.7, b.y - hgt + b.h * 0.65, Math.min(14, b.w * 0.08), 0, TAU); ctx.fill();
    if (b.hp < b.maxHp) {
      ctx.strokeStyle = 'rgba(40,30,20,.5)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(b.x + b.w * 0.3, b.y - hgt + 6); ctx.lineTo(b.x + b.w * 0.45, b.y - hgt + b.h * 0.4); ctx.lineTo(b.x + b.w * 0.35, b.y - hgt + b.h * 0.7); ctx.stroke();
    }
  }

  private drawRubble(b: Sim['buildings'][number]) {
    const { ctx } = this;
    ctx.fillStyle = '#a89c90';
    ctx.fillRect(b.x + 8, b.y + 8, b.w - 16, b.h - 16);
    let s = (b.x * 7 + b.y * 13) | 0;
    const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) % 1000) / 1000;
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i % 3 ? '#8d8078' : shade(b.color, -0.2);
      const w = 12 + r() * 26;
      ctx.fillRect(b.x + 8 + r() * (b.w - 40), b.y + 8 + r() * (b.h - 40), w, w * 0.6);
    }
  }

  private drawBlock(x: number, y: number, r: number, kind: string, hit: boolean, hp: number, spin: number) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 6, r, r * 0.8, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y);
    if (kind === 'crate') {
      ctx.rotate(spin * 0.2);
      ctx.fillStyle = hit ? '#fff' : '#c68642'; ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeStyle = '#8d5524'; ctx.lineWidth = 4; ctx.strokeRect(-r + 2, -r + 2, r * 2 - 4, r * 2 - 4);
      ctx.beginPath(); ctx.moveTo(-r + 3, -r + 3); ctx.lineTo(r - 3, r - 3); ctx.moveTo(r - 3, -r + 3); ctx.lineTo(-r + 3, r - 3); ctx.stroke();
    } else if (kind === 'rock') {
      ctx.fillStyle = hit ? '#fff' : '#9e9e9e';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + spin, rr = r * (0.85 + ((i * 37) % 10) / 50); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#bdbdbd'; ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.3, r * 0.35, 0, TAU); ctx.fill();
    } else if (kind === 'gem') {
      const cols = ['#b388ff', '#7c4dff', '#ea80fc'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = hit ? '#fff' : cols[i];
        const a = spin + (i / 3) * TAU, ox = Math.cos(a) * r * 0.35, oy = Math.sin(a) * r * 0.35;
        ctx.beginPath(); ctx.moveTo(ox, oy - r * 0.9); ctx.lineTo(ox + r * 0.45, oy); ctx.lineTo(ox, oy + r * 0.5); ctx.lineTo(ox - r * 0.45, oy); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(-3, -8, 3, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = hit ? '#fff' : '#8d5524'; ctx.fillRect(-r, -r * 0.75, r * 2, r * 1.5);
      ctx.fillStyle = '#a1662f'; ctx.fillRect(-r, -r * 0.75, r * 2, r * 0.6);
      ctx.fillStyle = '#ffca28'; ctx.fillRect(-r, -r * 0.2, r * 2, 4); ctx.fillRect(-4, -r * 0.35, 8, 10);
      ctx.strokeStyle = '#ffca28'; ctx.lineWidth = 3; ctx.strokeRect(-r, -r * 0.75, r * 2, r * 1.5);
      // sparkle
      const tw = (Math.sin(spin * 3 + performance.now() / 300) + 1) / 2;
      ctx.fillStyle = `rgba(255,255,255,${tw})`; ctx.beginPath(); ctx.arc(r * 0.6, -r * 0.6, 3, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (hp < 1) this.bar(x - r, y - r - 10, r * 2, 5, hp, '#ffffff');
  }

  private drawPickup(x: number, y: number, kind: string, t: number, weapon?: string) {
    const { ctx } = this;
    const bob = Math.sin(t * 6 + x) * 2;
    if (kind === 'xp') {
      ctx.fillStyle = '#69f0ae';
      ctx.beginPath(); ctx.moveTo(x, y - 8 + bob); ctx.lineTo(x + 6, y + bob); ctx.lineTo(x, y + 8 + bob); ctx.lineTo(x - 6, y + bob); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e0fff0'; ctx.fillRect(x - 2, y - 4 + bob, 2, 3);
    } else if (kind === 'gold') {
      ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.ellipse(x, y + 1 + bob, 8, 7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.ellipse(x, y + bob, 7, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff8e1'; ctx.fillRect(x - 3, y - 3 + bob, 2, 3);
    } else if (kind === 'heart') {
      ctx.fillStyle = '#ff5252';
      ctx.beginPath(); ctx.moveTo(x, y + 8 + bob); ctx.bezierCurveTo(x - 14, y - 2 + bob, x - 6, y - 12 + bob, x, y - 4 + bob); ctx.bezierCurveTo(x + 6, y - 12 + bob, x + 14, y - 2 + bob, x, y + 8 + bob); ctx.fill();
    } else if (kind === 'weapon' && weapon) {
      const w = WEAPONS[weapon as keyof typeof WEAPONS];
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(x, y, 26 + Math.sin(t * 5) * 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.fill();
      ctx.strokeStyle = w.color; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(w.icon, x, y + 1);
    }
  }

  private drawCore(sim: Sim) {
    const { ctx } = this;
    const t = sim.t, hit = sim.core.hitT > 0;
    const x = CORE.x, y = CORE.y;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x + 6, y + 10, CORE.r + 6, CORE.r * 0.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#455a64'; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; ctx.lineTo(x + Math.cos(a) * (CORE.r + 4), y + Math.sin(a) * (CORE.r + 4)); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#607d8b'; ctx.beginPath(); ctx.arc(x, y, CORE.r - 8, 0, TAU); ctx.fill();
    const hp = sim.core.hp / sim.core.max;
    const glow = hp > 0.5 ? '#40c4ff' : hp > 0.25 ? '#ffd740' : '#ff5252';
    const g = ctx.createRadialGradient(x, y, 4, x, y, CORE.r * 1.6);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, glow); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.globalAlpha = 0.6 + Math.sin(t * 3) * 0.15;
    ctx.beginPath(); ctx.arc(x, y, CORE.r * 1.6, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    // crystal
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.6);
    ctx.fillStyle = hit ? '#fff' : glow;
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(20, 0); ctx.lineTo(0, 30); ctx.lineTo(-20, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(8, 0); ctx.lineTo(0, 6); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
    // health ring
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath(); ctx.arc(x, y, CORE.r + 14, 0, TAU); ctx.stroke();
    ctx.strokeStyle = glow; ctx.beginPath(); ctx.arc(x, y, CORE.r + 14, -Math.PI / 2, -Math.PI / 2 + TAU * hp); ctx.stroke();
  }

  private drawMine(sim: Sim) {
    const { ctx } = this;
    const { x, y, r } = MINE_POS;
    const hit = sim.mineHitT > 0, s = hit ? 0.94 : 1;
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x + 5, y + 8, r + 4, r * 0.8, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, rr = r * (0.88 + ((i * 53) % 10) / 60); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3e2723'; ctx.beginPath(); ctx.ellipse(0, 8, r * 0.45, r * 0.32, 0, 0, TAU); ctx.fill();
    const nug = [[-22, -18], [18, -24], [26, 6], [-28, 10], [4, -34], [-6, -8]];
    for (const [nx, ny] of nug) {
      ctx.fillStyle = '#ffca28'; ctx.beginPath(); ctx.arc(nx, ny, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.arc(nx - 2, ny - 2, 2.5, 0, TAU); ctx.fill();
    }
    // a pickaxe stuck in it
    ctx.rotate(-0.6);
    ctx.fillStyle = '#6d4c41'; ctx.fillRect(-3, -52, 6, 40);
    ctx.fillStyle = '#b0bec5'; ctx.beginPath(); ctx.moveTo(-20, -52); ctx.quadraticCurveTo(0, -62, 20, -52); ctx.lineTo(0, -56); ctx.closePath(); ctx.fill();
    ctx.restore();
    // label
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.fillStyle = '#ffe082';
    const label = sim.t < 120 || hit ? 'GOLD MINE · shoot or tap!' : 'GOLD MINE';
    ctx.strokeText(label, x, y + r + 18); ctx.fillText(label, x, y + r + 18);
  }

  private drawBarricade(x: number, y: number, a: number, hp: number, hit: boolean) {
    const { ctx } = this;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(-60 + 4, -14 + 6, 120, 28);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = hit ? '#fff' : i % 2 ? '#a1887f' : '#8d6e63';
      ctx.fillRect(-60 + i * 24, -14, 23, 28);
      ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 2; ctx.strokeRect(-60 + i * 24, -14, 23, 28);
    }
    ctx.fillStyle = '#9e9e9e'; ctx.fillRect(-62, -4, 124, 8);
    ctx.restore();
    if (hp < 1) this.bar(x - 30, y - 30, 60, 5, hp, '#ffcc80');
  }

  private drawTank(x: number, y: number, body: number, aim: number, recoil: number, blink: boolean, t: number, speed: number) {
    const { ctx } = this;
    if (blink) ctx.globalAlpha = 0.45;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x + 5, y + 8, 30, 26, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(body);
    // treads
    ctx.fillStyle = '#37474f';
    ctx.fillRect(-28, -27, 56, 14); ctx.fillRect(-28, 13, 56, 14);
    ctx.fillStyle = '#263238';
    const off = (t * speed * 0.12) % 8;
    for (let i = -28; i < 28; i += 8) { ctx.fillRect(i + off, -27, 3, 14); ctx.fillRect(i + off, 13, 3, 14); }
    // hull
    ctx.fillStyle = this.look.body;
    roundRect(ctx, -26, -17, 52, 34, 8); ctx.fill();
    ctx.strokeStyle = this.look.trim; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-20, -13, 30, 5);
    ctx.restore();
    // turret
    ctx.save(); ctx.translate(x, y); ctx.rotate(aim);
    ctx.fillStyle = '#455a64'; ctx.fillRect(4 - recoil * 6, -6, 34, 12);
    ctx.fillStyle = '#263238'; ctx.fillRect(34 - recoil * 6, -8, 8, 16);
    ctx.fillStyle = shade(this.look.body, -0.15);
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.fill();
    ctx.strokeStyle = this.look.trim; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    // you, popping out of the hatch
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, TAU); ctx.clip();
    if (this.look.face && this.look.face.complete && this.look.face.naturalWidth) ctx.drawImage(this.look.face, 52, 4, 96, 104, -14, -15, 28, 30);
    else { ctx.fillStyle = '#f2c9a0'; ctx.fillRect(-13, -13, 26, 26); }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawSaw(x: number, y: number, rot: number) {
    const { ctx } = this;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, rr = i % 2 ? 16 : 11; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#546e7a'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  private drawZombie(e: Enemy, t: number) {
    const { ctx } = this;
    const pal: Record<string, [string, string]> = {
      walker: ['#7cb342', '#558b2f'], runner: ['#aed581', '#7cb342'], spitter: ['#c0ca33', '#9e9d24'],
      brute: ['#558b2f', '#33691e'], boomer: ['#ba68c8', '#8e24aa'],
    };
    const [c1, c2] = pal[e.kind] ?? pal.walker;
    const hit = e.hitT > 0;
    const r = e.r * (e.kind === 'boomer' ? 1 + Math.sin(t * 10 + e.id) * 0.08 : 1);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.face);
    const sw = Math.sin(e.walk) * r * 0.25;
    // arms reaching forward
    ctx.fillStyle = hit ? '#fff' : c2;
    ctx.fillRect(r * 0.2, -r * 0.85 + sw * 0.3, r * 1.0, r * 0.32);
    ctx.fillRect(r * 0.2, r * 0.53 - sw * 0.3, r * 1.0, r * 0.32);
    // body
    ctx.fillStyle = hit ? '#fff' : c1;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 2; ctx.stroke();
    // torn shirt
    if (e.kind === 'walker' || e.kind === 'brute') { ctx.fillStyle = e.kind === 'brute' ? '#5d4037' : '#5c6bc0'; ctx.beginPath(); ctx.arc(-r * 0.25, 0, r * 0.7, Math.PI * 0.6, Math.PI * 1.4); ctx.fill(); }
    if (e.kind === 'spitter') { ctx.fillStyle = '#eeff41'; ctx.beginPath(); ctx.arc(-r * 0.4, 0, r * 0.45, 0, TAU); ctx.fill(); }
    // eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.3, r * 0.22, 0, TAU); ctx.arc(r * 0.45, r * 0.3, r * 0.22, 0, TAU); ctx.fill();
    ctx.fillStyle = e.kind === 'boomer' ? '#ff1744' : '#d50000';
    ctx.beginPath(); ctx.arc(r * 0.52, -r * 0.3, r * 0.1, 0, TAU); ctx.arc(r * 0.52, r * 0.3, r * 0.1, 0, TAU); ctx.fill();
    ctx.restore();
    if (e.burnT > 0 && Math.random() < 0.4) this.parts.push({ x: e.x + (Math.random() - 0.5) * r, y: e.y - r * 0.5, vx: 0, vy: -60, life: 0.35, max: 0.35, size: 5 + Math.random() * 4, color: Math.random() < 0.5 ? '#ff9100' : '#ffd740', kind: 'spark' });
    if (e.slow > 0) { ctx.fillStyle = 'rgba(160,230,255,.35)'; ctx.beginPath(); ctx.arc(e.x, e.y, r + 3, 0, TAU); ctx.fill(); }
    if (e.hp < e.maxHp) this.bar(e.x - r, e.y - r - 9, r * 2, 4, e.hp / e.maxHp, '#ff5252');
  }

  private drawSoldier(x: number, y: number, kind: 'knight' | 'archer', face: number, walk: number, hp: number, hit: boolean) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 5, 12, 10, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(face);
    const sw = Math.sin(walk) * 3;
    if (kind === 'knight') {
      ctx.fillStyle = '#90caf9'; ctx.fillRect(-4, -15 + sw, 10, 6); // shield arm
      ctx.fillStyle = '#e0e0e0'; ctx.fillRect(4, 8 - sw, 20, 4); // sword
      ctx.fillStyle = hit ? '#fff' : '#3c7be0'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b0bec5'; ctx.beginPath(); ctx.arc(1, 0, 7.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#263238'; ctx.fillRect(4, -3, 3, 6);
    } else {
      ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(8, 0, 10, -1.2, 1.2); ctx.stroke();
      ctx.fillStyle = hit ? '#fff' : '#388e3c'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(-1, 0, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(3, 0, 4, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (hp < 1) this.bar(x - 12, y - 20, 24, 3, hp, '#69f0ae');
  }

  private drawTurret(x: number, y: number, a: number, tier: number, recoil: number, hp: number, hit: boolean) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x - 22 + 5, y - 22 + 7, 44, 44);
    const baseC = ['#8d6e63', '#616161', '#37474f'][tier];
    ctx.fillStyle = hit ? '#fff' : baseC; roundRect(ctx, x - 22, y - 22, 44, 44, 6); ctx.fill();
    ctx.strokeStyle = shade(baseC, -0.3); ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    if (tier === 0) {
      ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(8, 0, 16, -1.1, 1.1); ctx.stroke();
      ctx.fillStyle = '#a1887f'; ctx.fillRect(-6 - recoil * 3, -3, 30, 6);
    } else if (tier === 1) {
      ctx.fillStyle = '#263238'; ctx.fillRect(-recoil * 6, -7, 30, 14);
      ctx.fillStyle = '#424242'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = '#90caf9'; ctx.fillRect(-recoil * 5, -9, 34, 5); ctx.fillRect(-recoil * 5, 4, 34, 5);
      ctx.fillStyle = '#1565c0'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#82b1ff'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (hp < 1) this.bar(x - 22, y - 32, 44, 5, hp, '#69f0ae');
  }

  /** A giant monster seen from above: big body, tail, spikes, little arms. */
  private drawMonster(x: number, y: number, face: number, t: number, color: string, belly: string, r: number, blink: boolean, you = false) {
    const { ctx } = this;
    if (blink) ctx.globalAlpha = 0.6;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x + 12, y + 18, r * 1.1, r * 0.9, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(face);
    const sw = Math.sin(t * 6) * 0.25;
    // tail
    ctx.fillStyle = shade(color, -0.12);
    ctx.save(); ctx.rotate(sw);
    ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.35); ctx.quadraticCurveTo(-r * 1.7, 0, -r * 2.1, r * 0.1); ctx.quadraticCurveTo(-r * 1.6, r * 0.2, -r * 0.6, r * 0.35); ctx.closePath(); ctx.fill();
    ctx.restore();
    // feet
    ctx.fillStyle = shade(color, -0.25);
    ctx.beginPath(); ctx.ellipse(-r * 0.1 + Math.sin(t * 6) * r * 0.15, -r * 0.8, r * 0.32, r * 0.22, 0, 0, TAU); ctx.ellipse(-r * 0.1 - Math.sin(t * 6) * r * 0.15, r * 0.8, r * 0.32, r * 0.22, 0, 0, TAU); ctx.fill();
    // body
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.8, 0, 0, TAU); ctx.fill();
    // back spikes
    ctx.fillStyle = belly;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.28 - r * 0.12, 0); ctx.lineTo(i * r * 0.28, -r * 0.22); ctx.lineTo(i * r * 0.28 + r * 0.12, 0); ctx.lineTo(i * r * 0.28, r * 0.22); ctx.closePath(); ctx.fill(); }
    // arms
    ctx.fillStyle = shade(color, -0.1);
    ctx.beginPath(); ctx.ellipse(r * 0.7, -r * 0.62, r * 0.28, r * 0.14, 0.5, 0, TAU); ctx.ellipse(r * 0.7, r * 0.62, r * 0.28, r * 0.14, -0.5, 0, TAU); ctx.fill();
    // head
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(r * 0.95, 0, r * 0.48, r * 0.42, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 1.1, -r * 0.2, r * 0.12, 0, TAU); ctx.arc(r * 1.1, r * 0.2, r * 0.12, 0, TAU); ctx.fill();
    ctx.fillStyle = you ? '#212121' : '#d50000'; ctx.beginPath(); ctx.arc(r * 1.15, -r * 0.2, r * 0.06, 0, TAU); ctx.arc(r * 1.15, r * 0.2, r * 0.06, 0, TAU); ctx.fill();
    if (you && this.look.face?.complete && this.look.face.naturalWidth) {
      // your face on the monster's head
      ctx.save(); ctx.translate(r * 0.85, 0); ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, TAU); ctx.clip();
      ctx.drawImage(this.look.face, 52, 4, 96, 104, -r * 0.24, -r * 0.26, r * 0.48, r * 0.52);
      ctx.restore();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawBoss(e: Enemy, t: number) {
    const d = BOSSES[e.boss!];
    const { ctx } = this;
    let lift = 0;
    if (e.jumpT > 0) lift = Math.sin((1 - e.jumpT / 1.1) * Math.PI) * 120;
    if (lift > 0 && e.jumpTo) {
      ctx.strokeStyle = 'rgba(255,60,60,.8)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(e.jumpTo.x, e.jumpTo.y, 170, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,60,60,.15)'; ctx.fill();
    }
    const flash = e.hitT > 0 ? '#ffffff' : d.color;
    this.drawMonster(e.x, e.y - lift, e.face, t, flash, d.belly, e.r * (1 + lift / 600), false);
    if (e.boss === 'king') {
      // a crown
      const hx = e.x + Math.cos(e.face) * e.r * 0.95, hy = e.y - lift + Math.sin(e.face) * e.r * 0.95;
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.moveTo(hx - 22, hy - 4); ctx.lineTo(hx - 22, hy - 30); ctx.lineTo(hx - 10, hy - 16); ctx.lineTo(hx, hy - 36); ctx.lineTo(hx + 10, hy - 16); ctx.lineTo(hx + 22, hy - 30); ctx.lineTo(hx + 22, hy - 4); ctx.closePath(); ctx.fill();
    }
    if (e.burnT > 0) for (let i = 0; i < 2; i++) this.parts.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y - e.r * 0.5, vx: 0, vy: -80, life: 0.4, max: 0.4, size: 10, color: '#ff9100', kind: 'spark' });
  }

  private drawDragon(x: number, y: number, face: number, color: string, t: number) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x + 30, y + 50, 26, 14, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(face);
    const flap = Math.sin(t * 9) * 0.5;
    ctx.fillStyle = shade(color, 0.2);
    ctx.save(); ctx.rotate(-flap); ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-10, -40); ctx.lineTo(10, -30); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.save(); ctx.rotate(flap); ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-10, 40); ctx.lineTo(10, 30); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 10, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(-38, Math.sin(t * 5) * 6); ctx.lineTo(-18, 4); ctx.fill();
    ctx.beginPath(); ctx.ellipse(22, 0, 9, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(25, -3, 2.2, 0, TAU); ctx.arc(25, 3, 2.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  private drawBullet(x: number, y: number, vx: number, vy: number, r: number, kind: string, life: number) {
    const { ctx } = this;
    const a = Math.atan2(vy, vx);
    switch (kind) {
      case 'flame': case 'bossfire': case 'dragonfire': {
        const k = Math.min(1, life * 2.5);
        ctx.globalAlpha = 0.7 * k;
        ctx.fillStyle = life > 0.3 ? '#ffd740' : '#ff6d00';
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
      case 'laser':
        ctx.strokeStyle = '#6bf0ff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 30, y - Math.sin(a) * 30); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        break;
      case 'rocket':
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = '#eceff1'; ctx.fillRect(-12, -4, 18, 8);
        ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(12, 0); ctx.lineTo(6, 4); ctx.fill();
        ctx.restore();
        if (Math.random() < 0.7) this.parts.push({ x: x - Math.cos(a) * 12, y: y - Math.sin(a) * 12, vx: 0, vy: 0, life: 0.4, max: 0.4, size: 6, color: '#cfd8dc', kind: 'smoke', grow: 16 });
        break;
      case 'arrow':
        ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 16, y - Math.sin(a) * 16); ctx.lineTo(x, y); ctx.stroke();
        break;
      case 'acid': case 'ink':
        ctx.fillStyle = kind === 'ink' ? '#5e35b1' : '#c6ff00';
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, TAU); ctx.fill();
        break;
      case 'cannonball':
        ctx.fillStyle = '#212121'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        break;
      default:
        ctx.fillStyle = kind === 'pellet' ? '#ffcc80' : '#fff59d';
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,160,.5)'; ctx.lineWidth = r;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - vx * 0.02, y - vy * 0.02); ctx.stroke();
    }
  }

  private updateParticles(dt: number, inView: (x: number, y: number, r?: number) => boolean) {
    const { ctx } = this;
    // pending damage numbers
    for (const [k, n] of this.numAcc) {
      n.t -= dt;
      if (n.t <= 0) { this.numAcc.delete(k); if (n.v >= 1) this.text(n.x, n.y, String(Math.round(n.v)), n.c, n.v > 80 ? 22 : 15); }
    }
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life -= dt;
      if (q.life <= 0) { this.parts.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.kind === 'spark' || q.kind === 'debris') { q.vx *= 1 - dt * 4; q.vy *= 1 - dt * 4; }
      if (!inView(q.x, q.y, q.size * 3)) continue;
      const k = q.life / q.max;
      switch (q.kind) {
        case 'spark':
          ctx.fillStyle = q.color; ctx.globalAlpha = Math.min(1, k * 2);
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size * Math.min(1, k * 2), 0, TAU); ctx.fill();
          break;
        case 'smoke':
          q.size += (q.grow ?? 10) * dt;
          ctx.fillStyle = q.color; ctx.globalAlpha = 0.45 * k;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill();
          break;
        case 'debris':
          q.rot! += q.vr! * dt;
          ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot!);
          ctx.fillStyle = q.color; ctx.globalAlpha = Math.min(1, k * 3);
          ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size * 0.7);
          ctx.restore();
          break;
        case 'ring':
          ctx.strokeStyle = q.color; ctx.globalAlpha = k; ctx.lineWidth = 8 * k + 1;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1.15 - k * 0.6), 0, TAU); ctx.stroke();
          break;
        case 'flash': {
          const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.size);
          g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.4, 'rgba(255,200,80,.8)'); g.addColorStop(1, 'rgba(255,120,0,0)');
          ctx.fillStyle = g; ctx.globalAlpha = k;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill();
          break;
        }
        case 'glow':
          ctx.strokeStyle = q.color; ctx.globalAlpha = k; ctx.lineWidth = 10 * k; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(q.x - Math.cos(q.rot!) * 60, q.y - Math.sin(q.rot!) * 60, q.size, q.rot! - 0.9, q.rot! + 0.9); ctx.stroke();
          break;
        case 'text':
          ctx.globalAlpha = Math.min(1, k * 2.5);
          ctx.font = `900 ${q.size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(q.text!, q.x, q.y);
          ctx.fillStyle = q.color; ctx.fillText(q.text!, q.x, q.y);
          break;
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawNight(sim: Sim, z: number, sx: number, sy: number) {
    const d = this.dctx, W = this.dark.width, H = this.dark.height;
    const s = 0.5; // the layer is half size
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, W, H);
    d.fillStyle = `rgba(10,14,44,${0.72 * this.night})`;
    d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out';
    const light = (x: number, y: number, r: number, a = 1) => {
      const p = this.toScreen(x, y);
      const px = (p.x + sx) * s, py = (p.y + sy) * s, pr = r * z * s;
      if (px < -pr || py < -pr || px > W + pr || py > H + pr) return;
      const g = d.createRadialGradient(px, py, 0, px, py, pr);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.beginPath(); d.arc(px, py, pr, 0, TAU); d.fill();
    };
    const p = sim.player;
    if (!p.dead) light(p.x + Math.cos(p.aim) * 150, p.y + Math.sin(p.aim) * 150, p.megaT > 0 ? 480 : 320);
    if (!p.dead) light(p.x, p.y, 170);
    light(CORE.x, CORE.y, 300);
    light(MINE_POS.x, MINE_POS.y, 110, 0.6);
    for (const t of sim.turrets) light(t.x, t.y, 130, 0.7);
    for (const dr of sim.dragons) light(dr.x, dr.y, 150, 0.8);
    for (const b of sim.bullets) if (b.kind === 'flame' || b.kind === 'bossfire' || b.kind === 'dragonfire' || b.kind === 'rocket') light(b.x, b.y, 60, 0.4);
    for (const q of this.parts) if (q.kind === 'flash') light(q.x, q.y, q.size * 2, 0.9);
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.drawImage(this.dark, 0, 0, this.w, this.h);
  }

  private bar(x: number, y: number, w: number, h: number, k: number, c: string) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = c; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, k)), h);
  }

  // ---------- HUD ----------
  private drawHud(sim: Sim, dt: number, touch: boolean) {
    const { ctx } = this;
    const p = sim.player;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const W = this.w, H = this.h;
    const small = W < 900, portrait = W < 560;
    if (this.hurtFlash > 0) {
      this.hurtFlash -= dt;
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,0,0,${this.hurtFlash})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (p.megaT > 0) {
      ctx.strokeStyle = `rgba(255,120,0,${0.3 + Math.sin(sim.t * 8) * 0.15})`; ctx.lineWidth = 14; ctx.strokeRect(0, 0, W, H);
    }
    ctx.textBaseline = 'middle';
    // top-left: health and level
    const x0 = 12, y0 = portrait ? 78 : 12, bw = small ? 150 : 220;
    this.panel(x0 - 6, y0 - 6, bw + 12, 58);
    this.bar(x0, y0, bw, 14, p.hp / p.maxHp, p.hp / p.maxHp > 0.35 ? '#66bb6a' : '#ef5350');
    ctx.font = '800 11px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    ctx.fillText(`❤ ${Math.ceil(p.hp)} / ${p.maxHp}`, x0 + 5, y0 + 7.5);
    this.bar(x0, y0 + 20, bw, 10, p.xp / XP_NEED(p.level), '#69f0ae');
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(`Level ${p.level}`, x0, y0 + 42);
    const w = WEAPONS[p.weapon];
    ctx.textAlign = 'right';
    ctx.fillText(p.weapon === 'cannon' ? '🔘 Cannon' : `${w.icon} ${w.name} ${p.ammo}`, x0 + bw, y0 + 42);

    // top-center: wave and core
    const cx = W / 2;
    const tw = portrait ? W - 24 : small ? 190 : 280;
    this.panel(cx - tw / 2, 8, tw, 54);
    ctx.textAlign = 'center';
    ctx.font = '900 16px system-ui, sans-serif'; ctx.fillStyle = sim.phase === 'night' ? '#b39ddb' : '#ffe082';
    const label = sim.phase === 'night'
      ? `🌙 Night ${sim.wave}${sim.endless || sim.wave > LAST_WAVE ? '' : ` / ${LAST_WAVE}`}`
      : `☀️ Day ${sim.wave} · ${Math.ceil(sim.dayT)}s`;
    ctx.fillText(label, cx, 24);
    this.bar(cx - tw / 2 + 12, 40, tw - 24, 12, sim.core.hp / sim.core.max, '#40c4ff');
    ctx.font = '800 10px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(`POWER CORE ${Math.ceil(sim.core.hp)}`, cx, 46.5);
    if (sim.phase === 'night') {
      const left = sim.spawnLeft + sim.enemies.length;
      ctx.font = '800 12px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(`🧟 ${left} left`, cx, 74);
    }

    // top-right: gold
    const gx = W - 12;
    const gy = portrait ? 72 : 8;
    this.panel(gx - (small ? 140 : 170), gy, small ? 140 : 170, 44);
    ctx.textAlign = 'right'; ctx.font = '900 20px system-ui, sans-serif'; ctx.fillStyle = '#ffd54f';
    ctx.fillText(`🪙 ${Math.floor(sim.gold)}`, gx - 10, gy + 16);
    ctx.font = '700 11px system-ui, sans-serif'; ctx.fillStyle = '#fff3c4';
    ctx.fillText(`+${Math.round(sim.income() * sim.goldMult())}/s from your mine`, gx - 10, gy + 34);

    // boss bar
    const boss = sim.enemies.find((e) => e.kind === 'boss');
    if (boss && boss.boss) {
      const bwid = Math.min(W - 40, 460);
      const by = portrait ? H - 120 : 84;
      this.panel(W / 2 - bwid / 2 - 6, by - 6, bwid + 12, 36);
      ctx.textAlign = 'center'; ctx.font = '900 13px system-ui, sans-serif'; ctx.fillStyle = '#ff8a80';
      ctx.fillText(`${BOSSES[boss.boss].name} · ${BOSSES[boss.boss].special}`, W / 2, by + 5);
      this.bar(W / 2 - bwid / 2, by + 13, bwid, 10, boss.hp / boss.maxHp, '#ff5252');
    }

    // Mega meter
    const mw = small ? 130 : 200, mx = touch ? W / 2 - mw / 2 : 12, my = H - 30;
    this.panel(mx - 6, my - 20, mw + 12, 38);
    ctx.textAlign = 'left'; ctx.font = '900 11px system-ui, sans-serif';
    const ready = p.mega >= 100 && p.megaT <= 0;
    ctx.fillStyle = p.megaT > 0 ? '#ff9800' : ready ? (sim.t * 3) % 1 < 0.5 ? '#ffeb3b' : '#ff9800' : '#ffcc80';
    ctx.fillText(p.megaT > 0 ? `🦖 MEGA MODE ${Math.ceil(p.megaT)}s` : ready ? (touch ? '🦖 MEGA READY! Tap 🦖' : '🦖 MEGA READY! Press SPACE') : '🦖 Mega Mode', mx, my - 8);
    this.bar(mx, my, mw, 9, p.megaT > 0 ? p.megaT / 12 : p.mega / 100, '#ff9800');

    // minimap
    this.drawMinimap(sim, touch, portrait);

    // warnings about where they come from
    if (this.warnSides) {
      this.warnSides.t -= dt;
      if (this.warnSides.t <= 0) this.warnSides = null;
      else if ((this.warnSides.t * 3) % 1 < 0.65) {
        ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff5252';
        for (const s of this.warnSides.sides) {
          const [ax, ay, rot] = s === 0 ? [W / 2, 110, 0] : s === 1 ? [W - 40, H / 2, Math.PI / 2] : s === 2 ? [W / 2, H - 70, Math.PI] : [40, H / 2, -Math.PI / 2];
          ctx.save(); ctx.translate(ax, ay); ctx.rotate(rot);
          ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(18, 10); ctx.lineTo(-18, 10); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
    }

    // respawn
    if (p.dead) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.font = '900 34px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('Your tank got smashed!', W / 2, H / 2 - 20);
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText(`Back at the base in ${Math.ceil(p.respawnT)}…`, W / 2, H / 2 + 20);
    }

    // banner
    if (this.banner) {
      const b = this.banner;
      b.t -= dt;
      if (b.t <= 0) this.banner = null;
      else {
        const a = Math.min(1, b.t * 2, (3 - b.t) * 4);
        ctx.globalAlpha = Math.max(0, a);
        ctx.textAlign = 'center';
        ctx.font = `900 ${small ? 30 : 44}px system-ui, sans-serif`;
        ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText(b.text, W / 2, H * 0.32); ctx.fillStyle = b.color; ctx.fillText(b.text, W / 2, H * 0.32);
        if (b.sub) {
          ctx.font = `800 ${small ? 15 : 19}px system-ui, sans-serif`; ctx.lineWidth = 5;
          ctx.strokeText(b.sub, W / 2, H * 0.32 + (small ? 30 : 40)); ctx.fillStyle = '#fff'; ctx.fillText(b.sub, W / 2, H * 0.32 + (small ? 30 : 40));
        }
        ctx.globalAlpha = 1;
      }
    }
    void TOWER_NAMES;
  }

  private drawMinimap(sim: Sim, touch: boolean, portrait: boolean) {
    const { ctx } = this;
    const size = Math.min(150, this.w * 0.24, this.h * 0.3), k = size / WORLD;
    const x = this.w - size - 12, y = portrait ? 126 : touch ? 60 : this.h - size - 12;
    this.panel(x - 4, y - 4, size + 8, size + 8);
    ctx.fillStyle = '#7cb342'; ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#9e9e9e';
    for (const b of sim.buildings) if (b.alive) ctx.fillRect(x + b.x * k, y + b.y * k, Math.max(1, b.w * k), Math.max(1, b.h * k));
    ctx.fillStyle = '#d7ccc8'; ctx.beginPath(); ctx.arc(x + CORE.x * k, y + CORE.y * k, BASE_R * k, 0, TAU); ctx.fill();
    ctx.fillStyle = '#40c4ff'; ctx.beginPath(); ctx.arc(x + CORE.x * k, y + CORE.y * k, 3.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffca28';
    for (const b of sim.blocks) if (b.kind === 'chest') ctx.fillRect(x + b.x * k - 1.5, y + b.y * k - 1.5, 3, 3);
    for (const e of sim.enemies) {
      ctx.fillStyle = e.kind === 'boss' ? '#ff1744' : '#e53935';
      const r = e.kind === 'boss' ? 5 : 1.6;
      ctx.fillRect(x + e.x * k - r, y + e.y * k - r, r * 2, r * 2);
    }
    const p = sim.player;
    if (!p.dead) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + p.x * k, y + p.y * k, 3.5, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(); }
    // the view
    const hw = this.w / 2 / this.cam.zoom, hh = this.h / 2 / this.cam.zoom;
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1;
    ctx.strokeRect(x + (this.cam.x - hw) * k, y + (this.cam.y - hh) * k, hw * 2 * k, hh * 2 * k);
  }

  private panel(x: number, y: number, w: number, h: number) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(20,24,40,.62)';
    roundRect(ctx, x, y, w, h, 10); ctx.fill();
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; } else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

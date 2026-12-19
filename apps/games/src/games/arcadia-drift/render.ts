// Draws a View: the arcade, Blockdeep's lit caverns, the Neon Rail track, the Pixel Meadow, everyone in
// them, and the effects. Runs the same on the host and on friends' devices.
import { ENEMIES, HEROES, PRIZES, TILE, type ZoneId } from './data';
import { INK, drawAlly, drawEnemy, drawHero, drawPickup, drawShot, drawTokens, rr, shadow, star } from './art';
import { BEACON, HUB_THINGS, PRIZE_SPOTS, T, hash2, rng, tileAt, type TileMap } from './maps';
import { track, type Ev, type View, type VP } from './sim';

type C = CanvasRenderingContext2D;

interface Fx {
  kind: 'sq' | 'ring' | 'text' | 'beam' | 'plus';
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; c: string; size: number; text?: string; x2?: number; y2?: number;
}

export interface Camera { x: number; y: number; z: number; shake: number }

const TILE_COLORS: Record<number, string> = { 1: '#7a7484', 3: '#d8b040', 4: '#ff3fb4', 5: '#c08a4a', 99: '#ffe08a' };

function sprite(w: number, h: number, draw: (c: C) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  return cv;
}

export class Renderer {
  fx: Fx[] = [];
  cam: Camera = { x: 0, y: 0, z: 1, shake: 0 };
  private dark: HTMLCanvasElement | null = null;
  private tiles = new Map<string, HTMLCanvasElement>();
  private seen: Uint8Array | null = null;
  private seenKey = '';
  private walk = new Map<number, { x: number; y: number; w: number }>();
  private city: { x: number; y: number; w: number; h: number; c: string; s: number }[] = [];

  constructor() {
    const r = rng(9);
    for (let i = 0; i < 90; i++) {
      const x = track.minX - 600 + r() * (track.maxX - track.minX + 1200);
      const y = track.minY - 600 + r() * (track.maxY - track.minY + 1200);
      this.city.push({ x, y, w: 80 + r() * 140, h: 80 + r() * 160, c: ['#ff3fb4', '#5ae8ff', '#ffd23f', '#9a6aff', '#4aff9a'][i % 5], s: r() });
    }
  }

  // ---------- effects from game events ----------

  event(e: Ev, me: number, view: View | null) {
    const P = (x: number, y: number, n: number, c: string, sp = 160, size = 4, life = 0.5) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random());
        this.fx.push({ kind: 'sq', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: life * (0.6 + Math.random() * 0.6), max: life, c, size });
      }
    };
    switch (e.k) {
      case 'hit':
        if (e.d > 0) this.fx.push({ kind: 'text', x: e.x + (Math.random() - 0.5) * 16, y: e.y - 10, vx: 0, vy: -50, life: 0.8, max: 0.8, c: e.c === 99 ? '#ff6a6a' : '#fff', size: e.d >= 30 ? 20 : 15, text: String(e.d) });
        P(e.x, e.y + 10, e.d > 0 ? 4 : 3, e.c !== undefined && e.c !== 99 ? TILE_COLORS[e.c] ?? '#fff' : '#ffd0ee', 120, 3, 0.3);
        break;
      case 'die':
        P(e.x, e.y - 12, ENEMIES[e.e].boss ? 60 : 16, '#ff3fb4', ENEMIES[e.e].boss ? 320 : 180, ENEMIES[e.e].boss ? 7 : 4, 0.7);
        P(e.x, e.y - 12, 8, '#1a0a24', 140, 5, 0.6);
        if (ENEMIES[e.e].boss) this.cam.shake = 1;
        break;
      case 'boom':
        this.fx.push({ kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.45, max: 0.45, c: e.c === 1 ? '#ff3fb4' : e.c === 2 ? '#9a7aff' : e.c === 0 ? '#bfe0ff' : TILE_COLORS[e.c] ?? '#ffd27a', size: e.r });
        if (e.r < 30) P(e.x, e.y, 10, TILE_COLORS[e.c] ?? '#888', 150, 5, 0.6);
        else { P(e.x, e.y, 14, e.c === 1 ? '#ff3fb4' : '#ffd27a', 260, 4, 0.5); this.cam.shake = Math.max(this.cam.shake, e.r > 150 ? 0.7 : 0.35); }
        break;
      case 'pick':
        if (e.p === me || e.what === 'key') P(this.pos(view, e.p).x, this.pos(view, e.p).y - 20, 5, e.what === 'cube' ? '#8ae8ff' : e.what === 'heart' ? '#ff6a8a' : '#ffe26a', 90, 3, 0.4);
        break;
      case 'heal':
        this.fx.push({ kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.6, max: 0.6, c: '#7affb0', size: 170 });
        for (let i = 0; i < 12; i++) this.fx.push({ kind: 'plus', x: e.x + (Math.random() - 0.5) * 200, y: e.y + (Math.random() - 0.5) * 120, vx: 0, vy: -60, life: 0.9, max: 0.9, c: '#7affb0', size: 6 });
        break;
      case 'zap':
        this.fx.push({ kind: 'beam', x: e.x, y: e.y, x2: e.x2, y2: e.y2, vx: 0, vy: 0, life: 0.25, max: 0.25, c: '#5ae8ff', size: 4 });
        break;
      case 'down': {
        const p = this.pos(view, e.p);
        P(p.x, p.y - 20, 10, '#ff6a6a', 120, 4, 0.5);
        break;
      }
      case 'up': {
        const p = this.pos(view, e.p);
        this.fx.push({ kind: 'ring', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.5, max: 0.5, c: '#ffe26a', size: 50 });
        break;
      }
      case 'spc': {
        const p = this.pos(view, e.p);
        this.fx.push({ kind: 'ring', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.35, max: 0.35, c: HEROES[e.hero].c2, size: 40 });
        break;
      }
      case 'win':
        for (let i = 0; i < 40; i++) {
          const p = this.pos(view, me);
          this.fx.push({ kind: 'sq', x: p.x + (Math.random() - 0.5) * 500, y: p.y - 300 - Math.random() * 200, vx: (Math.random() - 0.5) * 60, vy: 120 + Math.random() * 120, life: 2.5, max: 2.5, c: ['#ff3fb4', '#5ae8ff', '#ffd23f', '#7affb0'][i % 4], size: 6 });
        }
        break;
    }
  }

  private pos(view: View | null, id: number) {
    const p = view?.players.find((x) => x.id === id);
    return p ? { x: p.x, y: p.y } : { x: this.cam.x, y: this.cam.y };
  }

  // ---------- the frame ----------

  draw(ctx: C, view: View, map: TileMap | null, me: number, t: number, dt: number) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const mine = view.players.find((p) => p.id === me);
    const rail = view.zone === 'rail';
    // camera: show about 22 tiles across on a wide screen, a bit more zoomed in on phones
    const [vw0, vh0] = rail ? [40, 22.5] : view.zone === 'hub' ? [30, 17] : view.zone === 'tide' ? [28, 16] : [25, 14];
    // phones held sideways are short: zoom in a little so heroes aren't tiny
    const small = H / (window.devicePixelRatio || 1) < 500 ? 0.8 : 1;
    const base = Math.min(W / (vw0 * small), H / (vh0 * small)) / TILE;
    const z = Math.max(0.45, Math.min(3.2, base));
    let tx = mine?.x ?? this.cam.x, ty = (mine?.y ?? this.cam.y) - 20;
    if (rail && mine) { tx += Math.cos(mine.face) * mine.spd * 0.35; ty += Math.sin(mine.face) * mine.spd * 0.35; }
    if (map) {
      // keep the camera inside the map
      const vw = W / z, vh = H / z, mw = map.w * TILE, mh = map.h * TILE;
      tx = mw < vw ? mw / 2 : Math.max(vw / 2, Math.min(mw - vw / 2, tx));
      ty = mh < vh ? mh / 2 : Math.max(vh / 2 - 60, Math.min(mh - vh / 2, ty));
    }
    const k = 1 - Math.exp(-dt * (rail ? 6 : 8));
    if (Math.hypot(tx - this.cam.x, ty - this.cam.y) > 900) { this.cam.x = tx; this.cam.y = ty; }
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.cam.z = z;
    this.cam.shake = Math.max(0, this.cam.shake - dt * 1.8);
    const sh = this.cam.shake * 10;

    ctx.save();
    ctx.fillStyle = view.zone === 'hub' ? '#120c22' : view.zone === 'blockdeep' ? '#06040c' : view.zone === 'tide' ? '#2a5a3a' : '#07061a';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2 + (Math.random() - 0.5) * sh, H / 2 + (Math.random() - 0.5) * sh);
    ctx.scale(z, z);
    ctx.translate(-this.cam.x, -this.cam.y);
    const view0 = { x0: this.cam.x - W / 2 / z - TILE, y0: this.cam.y - H / 2 / z - TILE * 2, x1: this.cam.x + W / 2 / z + TILE, y1: this.cam.y + H / 2 / z + TILE * 2 };

    if (rail) this.drawTrack(ctx, view, t, view0);
    else if (map) {
      this.drawTiles(ctx, map, view.zone, t, view0);
      if (view.zone === 'hub') this.drawHub(ctx, view, t);
      if (view.zone === 'tide') this.drawMeadowExtras(ctx, view, map, t);
    }

    // everything that stands up, sorted by feet
    type D = { y: number; f: () => void };
    const list: D[] = [];
    if (view.zone === 'hub') {
      const tk = HUB_THINGS.find((h) => h.kind === 'tokens')!;
      const near = view.players.reduce((b, p) => (!b || Math.hypot(p.x - tk.x, p.y - tk.y) < Math.hypot(b.x - tk.x, b.y - tk.y) ? p : b), null as VP | null);
      list.push({ y: tk.y + 8, f: () => drawTokens(ctx, tk.x, tk.y + 8, t, near ? Math.max(-1, Math.min(1, (near.x - tk.x) / 120)) : 0, 0.62, view.prog.prizes.length / 6) });
      this.hubProps(ctx, view, t, list);
    }
    if (view.portal) {
      const po = view.portal;
      list.push({ y: po.y - 30, f: () => portal(ctx, po.x, po.y, t) });
    }
    for (const k of view.pickups) list.push({ y: k.y, f: () => drawPickup(ctx, k.kind, k.x, k.y, t) });
    for (const a of view.allies) list.push({ y: a.y, f: () => drawAlly(ctx, a.kind, a.x, a.y, a.face, t) });
    for (const e of view.enemies) {
      if (e.x < view0.x0 - 120 || e.x > view0.x1 + 120 || e.y < view0.y0 - 120 || e.y > view0.y1 + 200) continue;
      list.push({ y: e.y, f: () => this.enemy(ctx, e, t) });
    }
    for (const p of view.players) list.push({ y: p.y, f: () => this.player(ctx, p, p.id === me, rail, t, dt) });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.f();
    for (const s of view.shots) drawShot(ctx, s.kind, s.x, s.y, s.a, t);

    this.drawFx(ctx, dt);
    ctx.restore();

    if (view.zone === 'blockdeep' && map) this.lighting(ctx, view, map, W, H, z, t);
    if (view.zone === 'blockdeep' && map) this.minimap(ctx, view, map, me, W);
    if (rail) this.raceMap(ctx, view, me, W, H);
  }

  // ---------- tiles ----------

  private tile(key: string, make: () => HTMLCanvasElement) {
    let c = this.tiles.get(key);
    if (!c) { c = make(); this.tiles.set(key, c); }
    return c;
  }

  private floorSprite(theme: ZoneId, v: number) {
    return this.tile(`f-${theme}-${v}`, () => sprite(TILE, TILE, (c) => {
      const r = rng(v * 31 + 7);
      if (theme === 'blockdeep') {
        c.fillStyle = v % 5 === 0 ? '#3a3040' : '#342b3a';
        c.fillRect(0, 0, TILE, TILE);
        for (let i = 0; i < 6; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.18)'; c.fillRect(Math.floor(r() * 8) * 4, Math.floor(r() * 8) * 4, 4 + Math.floor(r() * 2) * 4, 4); }
        if (v % 9 === 0) { c.fillStyle = 'rgba(90,232,255,.35)'; c.fillRect(12, 18, 3, 3); }
      } else if (theme === 'tide') {
        c.fillStyle = v % 2 ? '#5aa84a' : '#54a046';
        c.fillRect(0, 0, TILE, TILE);
        c.strokeStyle = 'rgba(30,80,30,.35)';
        c.lineWidth = 1.2;
        for (let i = 0; i < 5; i++) { const x = r() * TILE, y = r() * TILE; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 1, y - 4); c.moveTo(x + 2, y); c.lineTo(x + 3, y - 4); c.stroke(); }
        if (v % 4 === 0) { const x = 6 + r() * 20, y = 6 + r() * 20; c.fillStyle = ['#fff4f0', '#ffd23f', '#ff8ac0', '#a8d8ff'][v % 4 === 0 ? (v >> 2) % 4 : 0]; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(x + Math.cos(i * 1.256) * 2.2, y + Math.sin(i * 1.256) * 2.2, 1.6, 0, Math.PI * 2); c.fill(); } c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(x, y, 1.2, 0, Math.PI * 2); c.fill(); }
      } else {
        // the arcade carpet
        c.fillStyle = '#221a3e';
        c.fillRect(0, 0, TILE, TILE);
        c.lineWidth = 1;
        c.strokeStyle = 'rgba(120,90,220,.12)';
        c.strokeRect(0.5, 0.5, TILE - 1, TILE - 1);
        if (v === 0) { c.fillStyle = 'rgba(255,63,180,.22)'; c.beginPath(); c.arc(16, 16, 2.5, 0, Math.PI * 2); c.fill(); }
        else if (v === 5) { c.fillStyle = 'rgba(90,232,255,.2)'; c.fillRect(14, 14, 4, 4); }
      }
    }));
  }

  private blockSprite(theme: ZoneId, kind: number, v: number) {
    // blocks are 32 wide and 40 tall: the top face plus an 8 pixel front face
    return this.tile(`b-${theme}-${kind}-${v}`, () => sprite(TILE, TILE + 8, (c) => {
      const r = rng(v * 17 + kind);
      let top = v % 2 ? '#5e5468' : '#585064', front = '#2e2836';
      if (theme === 'tide') { top = '#8a8a7a'; front = '#5a5a4e'; }
      if (kind === T.wall) { top = theme === 'blockdeep' ? '#3a3444' : theme === 'tide' ? '#6a6a5c' : '#3a2e58'; front = theme === 'blockdeep' ? '#221e2a' : theme === 'tide' ? '#45453a' : '#261c3c'; }
      if (kind === T.barricade) { top = '#c89a5a'; front = '#8a6232'; }
      if (kind === T.gate) { top = '#3a1a3a'; front = '#220e22'; }
      if (kind === T.glitch) { top = '#2a1030'; front = '#160818'; }
      c.fillStyle = front;
      c.fillRect(0, TILE, TILE, 8);
      c.fillStyle = top;
      c.fillRect(0, 0, TILE, TILE);
      // pixel texture: chunky stone bits
      for (let i = 0; i < 16; i++) {
        c.fillStyle = r() < 0.45 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.2)';
        c.fillRect(Math.floor(r() * 8) * 4, Math.floor(r() * 8) * 4, 4 + Math.floor(r() * 2) * 4, 4);
      }
      if (kind === T.stone || kind === T.ore) {
        c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(0, 12 + (v % 3) * 4); c.lineTo(12, 14); c.lineTo(20, 8 + (v % 2) * 6); c.lineTo(32, 10); c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,.12)';
      c.fillRect(0, 0, TILE, 2);
      c.fillStyle = 'rgba(0,0,0,.25)';
      c.fillRect(0, TILE - 2, TILE, 2);
      if (kind === T.ore) {
        const gem = v % 3 === 0 ? '#5ae8ff' : v % 3 === 1 ? '#ffd23f' : '#ff7ad0';
        for (let i = 0; i < 5; i++) { const x = 4 + Math.floor(r() * 6) * 4, y = 4 + Math.floor(r() * 6) * 4; c.fillStyle = gem; c.fillRect(x, y, 4, 4); c.fillStyle = '#fff'; c.fillRect(x, y, 2, 2); }
      }
      if (kind === T.barricade) {
        c.strokeStyle = '#6a4626'; c.lineWidth = 2;
        c.strokeRect(2, 2, TILE - 4, TILE - 4);
        c.beginPath(); c.moveTo(3, 3); c.lineTo(TILE - 3, TILE - 3); c.moveTo(TILE - 3, 3); c.lineTo(3, TILE - 3); c.stroke();
        c.fillStyle = '#5ae8ff'; c.fillRect(13, 13, 6, 6);
      }
      if (kind === T.wall && theme === 'tide' && v % 3 === 0) {
        // a bush on the rocks
        c.fillStyle = '#3a7a34';
        for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(8 + i * 5, 10 + (i % 2) * 4, 7, 0, Math.PI * 2); c.fill(); }
      }
    }));
  }

  private drawTiles(ctx: C, m: TileMap, zone: ZoneId, t: number, v: { x0: number; y0: number; x1: number; y1: number }) {
    const x0 = Math.max(0, Math.floor(v.x0 / TILE)), x1 = Math.min(m.w - 1, Math.ceil(v.x1 / TILE));
    const y0 = Math.max(0, Math.floor(v.y0 / TILE)), y1 = Math.min(m.h - 1, Math.ceil(v.y1 / TILE));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const h = Math.floor(hash2(tx, ty) * 12);
      ctx.drawImage(this.floorSprite(zone, h), tx * TILE, ty * TILE);
    }
    if (zone === 'hub') return;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const k = m.t[ty * m.w + tx];
      if (k === T.floor || k === T.solid) continue;
      const h = Math.floor(hash2(tx, ty) * 6);
      ctx.drawImage(this.blockSprite(zone, k, h), tx * TILE, ty * TILE - 8);
      if (k === T.glitch) {
        // glitch blocks flicker
        const f = Math.floor(t * 8 + tx * 3 + ty * 5);
        ctx.fillStyle = '#ff3fb4';
        for (let i = 0; i < 3; i++) ctx.fillRect(tx * TILE + ((f + i * 3) % 8) * 4, ty * TILE - 8 + ((f * 7 + i * 5) % 8) * 4, 4, 4);
      } else if (k === T.gate) {
        ctx.fillStyle = `rgba(255,63,180,${0.6 + Math.sin(t * 6) * 0.25})`;
        for (let i = 0; i < 4; i++) ctx.fillRect(tx * TILE + 3 + i * 8, ty * TILE - 8, 3, TILE + 8);
      }
    }
  }

  // ---------- the arcade ----------

  private drawHub(ctx: C, view: View, t: number) {
    const W = 34 * TILE;
    // the back wall with tall arched windows, like an old train-station arcade
    const g = ctx.createLinearGradient(0, 0, 0, 2 * TILE);
    g.addColorStop(0, '#2a1e40'); g.addColorStop(1, '#3e2a58');
    ctx.fillStyle = g;
    ctx.fillRect(0, -TILE * 3, W, TILE * 5);
    for (let i = 0; i < 9; i++) {
      const x = 40 + i * 120;
      rr(ctx, x, -TILE * 2.6, 70, 110, 35);
      const wg = ctx.createLinearGradient(0, -TILE * 2.6, 0, 20);
      wg.addColorStop(0, '#ffb070'); wg.addColorStop(1, '#6a4aa0');
      ctx.fillStyle = wg; ctx.fill();
      ctx.strokeStyle = '#1c1233'; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 35, -TILE * 2.6); ctx.lineTo(x + 35, 20); ctx.moveTo(x, -20); ctx.lineTo(x + 70, -20); ctx.stroke();
    }
    // the globe hanging from the ceiling
    ctx.save();
    ctx.translate(17 * TILE, -TILE * 1.4);
    const gg = ctx.createRadialGradient(-6, -6, 2, 0, 0, 30);
    gg.addColorStop(0, '#8ae8ff'); gg.addColorStop(1, '#2a5ab0');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 40, 10, -0.3 + Math.sin(t * 0.5) * 0.05, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // string lights
    for (let i = 0; i < 34; i++) {
      const x = i * TILE + 16, y = 40 + Math.sin(i * 0.8) * 6;
      ctx.fillStyle = ['#ffd27a', '#ff7ad0', '#7ae8ff'][i % 3];
      ctx.globalAlpha = 0.6 + Math.sin(t * 3 + i) * 0.3;
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // side and bottom walls
    ctx.fillStyle = '#1a1230';
    ctx.fillRect(0, 2 * TILE, TILE, 20 * TILE);
    ctx.fillRect(33 * TILE, 2 * TILE, TILE, 20 * TILE);
    ctx.fillRect(0, 21 * TILE, W, TILE * 2);
    // prizes that sit on the floor
    const has = (id: string) => view.prog.prizes.includes(id);
    if (has('rug')) {
      const s = PRIZE_SPOTS.rug;
      const cs = ['#ff3fb4', '#ffd23f', '#5ae8ff', '#7affb0', '#9a6aff'];
      for (let i = 0; i < 5; i++) { ctx.fillStyle = cs[i]; ctx.globalAlpha = 0.55; rr(ctx, s.x - 150 + i * 6, s.y - 60 + i * 6, 300 - i * 12, 120 - i * 12, 20); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#2e2258';
      rr(ctx, s.x - 120, s.y - 30, 240, 60, 10); ctx.fill();
      for (let i = 0; i < 7; i++) star(ctx, s.x - 96 + i * 32, s.y + Math.sin(i * 1.7) * 10, 5, cs[i % 5]);
    }
    if (has('disco')) {
      const s = PRIZE_SPOTS.disco;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const on = Math.sin(t * 4 + i * 1.3 + j * 2.1) > 0.2 || view.players.some((p) => Math.abs(p.x - (s.x - 64 + i * 32 + 16)) < 16 && Math.abs(p.y - (s.y - 64 + j * 32 + 16)) < 16);
        ctx.fillStyle = on ? ['#ff3fb4', '#5ae8ff', '#ffd23f', '#7affb0'][(i + j) % 4] : '#2a2048';
        ctx.globalAlpha = on ? 0.75 : 1;
        ctx.fillRect(s.x - 64 + i * 32 + 1, s.y - 64 + j * 32 + 1, 30, 30);
      }
      ctx.globalAlpha = 1;
    }
    if (has('stars')) {
      for (let i = 0; i < 40; i++) star(ctx, hash2(i, 3) * W, -60 + hash2(i, 9) * 110, 2 + hash2(i, 5) * 2, `rgba(255,244,192,${0.5 + Math.sin(t * 2 + i) * 0.4})`);
    }
  }

  private hubProps(ctx: C, view: View, t: number, list: { y: number; f: () => void }[]) {
    const sh = view.prog.shards;
    for (const th of HUB_THINGS) {
      if (th.kind === 'cab') {
        const locked = th.world === 'soon' || (th.world === 'rail' && sh < 1) || (th.world === 'tide' && sh < 2);
        const warping = view.warp?.to === th.world;
        list.push({ y: th.y + 14, f: () => cabinet(ctx, th.x - TILE / 2 + 16 - 16, th.y + 14, th.world, locked, warping, t) });
      } else if (th.kind === 'shop') {
        list.push({ y: th.y + 36, f: () => counter(ctx, th.x, th.y, view.prog.prizes.includes('sign'), t) });
      } else if (th.kind === 'bench') {
        list.push({ y: th.y + 36, f: () => bench(ctx, th.x, th.y, view.prog.cubes, t) });
      }
    }
    // forgotten cabinets nobody plays any more, along the side walls
    for (let y = 14; y <= 19; y += 2) for (const x of [1, 32]) {
      const cx = (x + 0.5) * TILE, cy = (y + 1) * TILE;
      list.push({ y: cy, f: () => oldCabinet(ctx, cx, cy, x * 7 + y, t) });
    }
    const has = (id: string) => view.prog.prizes.includes(id);
    if (has('plants')) {
      const s = PRIZE_SPOTS.plants;
      for (const dx of [-90, -40, 40, 90]) list.push({ y: s.y, f: () => fern(ctx, s.x + dx, s.y, t) });
    }
    if (has('lamps')) for (const x of [PRIZE_SPOTS.lamps.x, 24 * TILE]) list.push({ y: PRIZE_SPOTS.lamps.y, f: () => lavaLamp(ctx, x, PRIZE_SPOTS.lamps.y, t) });
    if (has('claw')) list.push({ y: PRIZE_SPOTS.claw.y, f: () => claw(ctx, PRIZE_SPOTS.claw.x, PRIZE_SPOTS.claw.y, t) });
    if (has('fountain')) list.push({ y: PRIZE_SPOTS.fountain.y, f: () => fountain(ctx, PRIZE_SPOTS.fountain.x, PRIZE_SPOTS.fountain.y, t, sh >= 3) });
    if (has('jukebox')) list.push({ y: PRIZE_SPOTS.jukebox.y, f: () => jukebox(ctx, PRIZE_SPOTS.jukebox.x, PRIZE_SPOTS.jukebox.y, t) });
    if (has('trophy')) list.push({ y: PRIZE_SPOTS.trophy.y, f: () => trophy(ctx, PRIZE_SPOTS.trophy.x, PRIZE_SPOTS.trophy.y, sh, t) });
    // rescued friends wander in as the story goes on
    if (sh >= 1) { const x = 9 * TILE + Math.sin(t * 0.4) * 60, y = 14 * TILE; list.push({ y, f: () => drawAlly(ctx, 'pet', x, y, Math.cos(t * 0.4) > 0 ? 0 : Math.PI, t * 0.4) }); }
    if (sh >= 2) { const x = 25 * TILE + Math.cos(t * 0.3) * 50, y = 10 * TILE; list.push({ y, f: () => drawHero(ctx, 4, x, y, -Math.sin(t * 0.3) > 0 ? 0 : Math.PI, t, { walk: t * 0.5, atk: 0 }, 0.9) }); }
  }

  private drawMeadowExtras(ctx: C, view: View, m: TileMap, t: number) {
    // the Glitch Tide eating the right side of the meadow
    const edge = (m.w - 4) * TILE;
    for (let y = 0; y < m.h * TILE; y += 8) for (let x = edge - 64; x < m.w * TILE; x += 8) {
      const d = (x - edge + 64) / 160;
      const n = hash2(x >> 3, (y >> 3) + Math.floor(t * 6));
      if (n < d) { ctx.fillStyle = n < d * 0.4 ? '#1a0a24' : n < d * 0.7 ? '#4a1a5a' : '#ff3fb4'; ctx.fillRect(x, y, 8, 8); }
    }
    // the Restore Beacon
    const b = BEACON;
    shadow(ctx, b.x, b.y + 6, 36, 12);
    const hp = view.tide ? view.tide.hp / view.tide.max : 1;
    const beam = ctx.createLinearGradient(0, b.y - 400, 0, b.y);
    beam.addColorStop(0, 'rgba(90,232,255,0)'); beam.addColorStop(1, `rgba(90,232,255,${0.25 + 0.2 * hp})`);
    ctx.fillStyle = beam;
    ctx.fillRect(b.x - 14, b.y - 400, 28, 380);
    rr(ctx, b.x - 26, b.y - 18, 52, 24, 6); ctx.fillStyle = '#6a6a7a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b.x, b.y - 76 + Math.sin(t * 2) * 4); ctx.lineTo(b.x + 18, b.y - 40); ctx.lineTo(b.x, b.y - 14); ctx.lineTo(b.x - 18, b.y - 40); ctx.closePath();
    const cg = ctx.createLinearGradient(b.x - 18, b.y - 76, b.x + 18, b.y - 14);
    cg.addColorStop(0, '#e8fbff'); cg.addColorStop(1, hp > 0.3 ? '#36a8ff' : '#ff3fb4');
    ctx.fillStyle = cg; ctx.fill(); ctx.stroke();
    // beacon health ring
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(b.x, b.y - 40, 50, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = hp > 0.5 ? '#7affb0' : hp > 0.25 ? '#ffd23f' : '#ff4a6a';
    ctx.beginPath(); ctx.arc(b.x, b.y - 40, 50, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, hp)); ctx.stroke();
    // Tokens stands guard beside it
    drawTokens(ctx, b.x - 6, b.y + 70, t, 1, 0.45, 0.5);
  }

  // ---------- characters ----------

  private player(ctx: C, p: VP, me: boolean, rail: boolean, t: number, dt: number) {
    let w = this.walk.get(p.id);
    if (!w) { w = { x: p.x, y: p.y, w: 0 }; this.walk.set(p.id, w); }
    const moved = Math.hypot(p.x - w.x, p.y - w.y);
    if (moved > 0.3 && moved < 80) w.w += Math.min(dt, moved / 200);
    w.x = p.x; w.y = p.y;
    const blink = p.inv && !p.down && Math.floor(t * 14) % 2 === 0;
    if (me) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 17, 7, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (rail) {
      // the hoverboard
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.face);
      if (p.boost) {
        const g = ctx.createLinearGradient(-70, 0, 0, 0);
        g.addColorStop(0, 'rgba(90,232,255,0)'); g.addColorStop(1, 'rgba(90,232,255,.8)');
        ctx.fillStyle = g; ctx.fillRect(-70, -7, 60, 14);
      }
      const glowc = HEROES[p.hero].c2;
      ctx.fillStyle = glowc; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.ellipse(0, 0, 30, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      rr(ctx, -24, -9, 48, 18, 9); ctx.fillStyle = HEROES[p.hero].c1; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = glowc; ctx.fillRect(-16, -2, 32, 4);
      ctx.restore();
      const spinFace = p.spin ? t * 14 : p.face;
      drawHero(ctx, p.hero, p.x, p.y - 2 + Math.sin(t * 6 + p.id) * 1.5, spinFace, t, { walk: 0, atk: 0 }, 1);
      if (p.spin) for (let i = 0; i < 3; i++) star(ctx, p.x + Math.cos(t * 8 + i * 2) * 16, p.y - 44, 4, '#5ae8ff');
    } else {
      if (!blink) drawHero(ctx, p.hero, p.x, p.y, p.face, t, { walk: w.w, atk: p.atk, down: p.down > 0, ghost: p.roll });
      if (p.boost && !p.down) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const a = p.face + Math.PI + (i - 1) * 0.4; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 16, p.y - 16 + Math.sin(a) * 10); ctx.lineTo(p.x + Math.cos(a) * 32, p.y - 16 + Math.sin(a) * 20); ctx.stroke(); } }
      // health bar for hurt teammates
      if (!p.down && p.hp < p.max) bar(ctx, p.x, p.y - 52, 30, p.hp / p.max, '#7affb0');
      if (p.down) {
        bar(ctx, p.x, p.y - 44, 34, 1 - Math.min(1, p.down / 7), '#ffe26a');
        label(ctx, p.x, p.y - 52, 'HELP!', '#ffe26a', 11);
      }
    }
    label(ctx, p.x, p.y + (rail ? 26 : 18), p.name, me ? '#ffe26a' : '#ffffff', 11);
  }

  private enemy(ctx: C, e: View['enemies'][number], t: number) {
    drawEnemy(ctx, e.kind, e.x, e.y, t + e.id, e.face, e.hit, e.tele);
    const d = ENEMIES[e.kind];
    if (!d.boss && e.hp < e.max) bar(ctx, e.x, e.y - d.r * 2 - 14, Math.max(24, d.r * 2), e.hp / e.max, '#ff3fb4');
    if (e.kind === 'warden' && !e.awake) label(ctx, e.x, e.y - 150, 'Zzz…', '#c8b8ff', 14);
  }

  // ---------- the Neon Rail ----------

  private drawTrack(ctx: C, view: View, t: number, v: { x0: number; y0: number; x1: number; y1: number }) {
    // the city: arcade-machine towers glowing in the dark
    for (const b of this.city) {
      if (b.x + b.w < v.x0 || b.x > v.x1 || b.y + b.h < v.y0 || b.y > v.y1) continue;
      ctx.fillStyle = '#120e2c';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = b.c;
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 2 + b.s * 10);
      ctx.fillRect(b.x + 10, b.y + 10, b.w - 20, b.h * 0.45);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = b.c; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#ff3fb4', '#ffd23f', '#5ae8ff', '#7affb0'][i]; ctx.beginPath(); ctx.arc(b.x + 18 + i * 14, b.y + b.h * 0.7, 4, 0, Math.PI * 2); ctx.fill(); }
    }
    const path = () => {
      ctx.beginPath();
      for (let i = 0; i <= track.n; i++) { const j = i % track.n; if (i === 0) ctx.moveTo(track.xs[j], track.ys[j]); else ctx.lineTo(track.xs[j], track.ys[j]); }
    };
    ctx.lineJoin = 'round';
    path(); ctx.strokeStyle = '#ff3fb4'; ctx.lineWidth = track.half * 2 + 22; ctx.stroke();
    path(); ctx.strokeStyle = '#5ae8ff'; ctx.lineWidth = track.half * 2 + 10; ctx.stroke();
    path(); ctx.strokeStyle = '#1a1638'; ctx.lineWidth = track.half * 2; ctx.stroke();
    path(); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 3; ctx.setLineDash([30, 30]); ctx.lineDashOffset = -t * 60; ctx.stroke(); ctx.setLineDash([]);
    // start line
    const a0 = Math.atan2(track.ys[1] - track.ys[0], track.xs[1] - track.xs[0]);
    ctx.save(); ctx.translate(track.xs[0], track.ys[0]); ctx.rotate(a0);
    for (let i = -6; i < 6; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#fff' : '#111'; ctx.fillRect(j * 10 - 10, i * 20, 10, 20); }
    ctx.restore();
    // boost pads
    for (const pi of track.pads) {
      const a = Math.atan2(track.ys[(pi + 1) % track.n] - track.ys[pi], track.xs[(pi + 1) % track.n] - track.xs[pi]);
      ctx.save(); ctx.translate(track.xs[pi], track.ys[pi]); ctx.rotate(a);
      rr(ctx, -40, -40, 80, 80, 10); ctx.fillStyle = 'rgba(255,210,63,.18)'; ctx.fill();
      for (let k = 0; k < 3; k++) {
        const f = ((t * 2 + k / 3) % 1);
        ctx.strokeStyle = `rgba(255,210,63,${1 - f})`; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-20 + k * 16, -22); ctx.lineTo(0 + k * 16, 0); ctx.lineTo(-20 + k * 16, 22); ctx.stroke();
      }
      ctx.restore();
    }
    void view;
  }

  private raceMap(ctx: C, view: View, me: number, W: number, H: number) {
    const s = Math.min(150, W * 0.18) / (track.maxX - track.minX);
    const ox = W - 16 - (track.maxX - track.minX) * s, oy = H - 16 - (track.maxY - track.minY) * s;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(10,8,30,.6)';
    rr(ctx, ox - 10, oy - 10, (track.maxX - track.minX) * s + 20, (track.maxY - track.minY) * s + 20, 10); ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= track.n; i += 3) { const j = i % track.n; const x = ox + (track.xs[j] - track.minX) * s, y = oy + (track.ys[j] - track.minY) * s; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.closePath(); ctx.strokeStyle = '#5ae8ff'; ctx.lineWidth = 3; ctx.stroke();
    for (const p of view.players) {
      ctx.fillStyle = p.id === me ? '#ffe26a' : p.bot ? '#aaa' : HEROES[p.hero].c2;
      ctx.beginPath(); ctx.arc(ox + (p.x - track.minX) * s, oy + (p.y - track.minY) * s, p.id === me ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- caverns: darkness and the minimap ----------

  private lighting(ctx: C, view: View, m: TileMap, W: number, H: number, z: number, t: number) {
    if (!this.dark || this.dark.width !== W || this.dark.height !== H) {
      this.dark = document.createElement('canvas');
      this.dark.width = W;
      this.dark.height = H;
    }
    const d = this.dark.getContext('2d')!;
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, W, H);
    d.fillStyle = 'rgba(4,2,12,.86)';
    d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out';
    const toS = (x: number, y: number) => [(x - this.cam.x) * z + W / 2, (y - this.cam.y) * z + H / 2] as const;
    const hole = (x: number, y: number, r: number, a = 1) => {
      const [sx, sy] = toS(x, y);
      const g = d.createRadialGradient(sx, sy, 0, sx, sy, r * z);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.7})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.beginPath(); d.arc(sx, sy, r * z, 0, Math.PI * 2); d.fill();
    };
    for (const p of view.players) hole(p.x, p.y - 16, 250 + Math.sin(t * 3 + p.id) * 6);
    for (const s of view.shots) hole(s.x, s.y, 60, 0.6);
    for (const k of view.pickups) if (k.kind === 'key') hole(k.x, k.y, 90, 0.8);
    if (view.portal) hole(view.portal.x, view.portal.y, 160);
    for (const e of view.enemies) if (e.kind === 'warden' && e.awake) hole(e.x, e.y - 60, 200, 0.7);
    for (const f of this.fx) if (f.kind === 'ring') hole(f.x, f.y, f.size, 0.5 * (f.life / f.max));
    // glowing ore and glitch blocks light up a little
    const x0 = Math.max(0, Math.floor((this.cam.x - W / 2 / z) / TILE)), x1 = Math.min(m.w - 1, Math.ceil((this.cam.x + W / 2 / z) / TILE));
    const y0 = Math.max(0, Math.floor((this.cam.y - H / 2 / z) / TILE)), y1 = Math.min(m.h - 1, Math.ceil((this.cam.y + H / 2 / z) / TILE));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const k = m.t[ty * m.w + tx];
      if (k === T.ore || k === T.glitch || k === T.gate) hole((tx + 0.5) * TILE, (ty + 0.5) * TILE, 44, 0.45);
    }
    ctx.drawImage(this.dark, 0, 0);
  }

  private minimap(ctx: C, view: View, m: TileMap, me: number, W: number) {
    const key = `${view.rev}`;
    if (this.seenKey !== key || !this.seen || this.seen.length !== m.w * m.h) { this.seen = new Uint8Array(m.w * m.h); this.seenKey = key; }
    const seen = this.seen;
    for (const p of view.players) {
      const cx = Math.floor(p.x / TILE), cy = Math.floor(p.y / TILE);
      for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x >= 0 && y >= 0 && x < m.w && y < m.h && dx * dx + dy * dy < 50) seen[y * m.w + x] = 1;
      }
    }
    const s = Math.max(1.5, Math.min(3, (W * 0.2) / m.w));
    const ox = W - m.w * s - 14, oy = 70;
    ctx.save();
    ctx.fillStyle = 'rgba(6,4,14,.7)';
    rr(ctx, ox - 6, oy - 6, m.w * s + 12, m.h * s + 12, 8); ctx.fill();
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      if (!seen[y * m.w + x]) continue;
      const k = m.t[y * m.w + x];
      ctx.fillStyle = k === T.floor ? '#5a5070' : k === T.ore ? '#d8b040' : k === T.gate ? '#ff3fb4' : '#2a2436';
      ctx.fillRect(ox + x * s, oy + y * s, s + 0.3, s + 0.3);
    }
    for (const k of view.pickups) if (k.kind === 'key') { ctx.fillStyle = '#ffd23f'; star(ctx, ox + (k.x / TILE) * s, oy + (k.y / TILE) * s, 4, '#ffd23f'); }
    for (const e of view.enemies) if (e.kind === 'warden') { ctx.fillStyle = '#ff3fb4'; ctx.fillRect(ox + (e.x / TILE) * s - 3, oy + (e.y / TILE) * s - 3, 6, 6); }
    for (const p of view.players) {
      ctx.fillStyle = p.id === me ? '#ffe26a' : HEROES[p.hero].c2;
      ctx.beginPath(); ctx.arc(ox + (p.x / TILE) * s, oy + (p.y / TILE) * s, p.id === me ? 3.5 : 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- effects ----------

  private drawFx(ctx: C, dt: number) {
    const keep: Fx[] = [];
    for (const f of this.fx) {
      f.life -= dt;
      if (f.life <= 0) continue;
      keep.push(f);
      const a = Math.max(0, f.life / f.max);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.kind === 'sq') {
        f.vy += 300 * dt;
        ctx.globalAlpha = a;
        ctx.fillStyle = f.c;
        ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
      } else if (f.kind === 'ring') {
        ctx.globalAlpha = a;
        ctx.strokeStyle = f.c;
        ctx.lineWidth = 6 * a + 1;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.size * (1.2 - a * 0.6), f.size * (1.2 - a * 0.6) * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (f.kind === 'text') {
        ctx.globalAlpha = Math.min(1, a * 2);
        label(ctx, f.x, f.y, f.text!, f.c, f.size);
      } else if (f.kind === 'plus') {
        ctx.globalAlpha = a;
        ctx.fillStyle = f.c;
        ctx.fillRect(f.x - 1.5, f.y - f.size, 3, f.size * 2);
        ctx.fillRect(f.x - f.size, f.y - 1.5, f.size * 2, 3);
      } else if (f.kind === 'beam') {
        ctx.globalAlpha = a;
        ctx.strokeStyle = f.c; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(f.x, f.y - 16);
        for (let i = 1; i <= 6; i++) { const k = i / 6; ctx.lineTo(f.x + (f.x2! - f.x) * k + (Math.random() - 0.5) * 18, f.y - 16 + (f.y2! - f.y) * k + (Math.random() - 0.5) * 18); }
        ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    this.fx = keep.length > 500 ? keep.slice(-500) : keep;
  }
}

// ---------- little drawing helpers ----------

function bar(ctx: C, x: number, y: number, w: number, f: number, c: string) {
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  rr(ctx, x - w / 2 - 1, y - 1, w + 2, 6, 3); ctx.fill();
  ctx.fillStyle = c;
  rr(ctx, x - w / 2, y, Math.max(0, w * Math.min(1, f)), 4, 2); ctx.fill();
}

export function label(ctx: C, x: number, y: number, text: string, c: string, size: number) {
  ctx.font = `800 ${size}px Nunito, "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2.5, size / 4);
  ctx.strokeStyle = 'rgba(10,6,24,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = c;
  ctx.fillText(text, x, y);
}

function portal(ctx: C, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ['#5ae8ff', '#ff3fb4', '#ffd23f'][i];
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, -30, 26 + i * 6, 40 + i * 6, 0, t * (2 + i) , t * (2 + i) + 4.5); ctx.stroke();
  }
  const g = ctx.createRadialGradient(0, -30, 0, 0, -30, 40);
  g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(90,232,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -30, 26, 40, 0, 0, Math.PI * 2); ctx.fill();
  label(ctx, 0, -86, 'Home ▸ Use', '#fff', 12);
  ctx.restore();
}

const CAB_STYLE: Record<string, { name: string; c: string; body: string }> = {
  blockdeep: { name: 'BLOCKDEEP', c: '#5ae8ff', body: '#3a2e5a' },
  rail: { name: 'NEON RAIL', c: '#ff3fb4', body: '#2a1e4a' },
  tide: { name: 'GLITCH TIDE', c: '#ffd23f', body: '#4a1e3a' },
  soon: { name: 'CHAPTER 2', c: '#888', body: '#2a2636' },
};

function cabinet(ctx: C, x: number, y: number, world: string, locked: boolean, warping: boolean, t: number) {
  const st = CAB_STYLE[world];
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 0, 34, 10);
  rr(ctx, -30, -108, 60, 108, 6);
  const g = ctx.createLinearGradient(-30, 0, 30, 0);
  g.addColorStop(0, st.body); g.addColorStop(0.5, '#5a4a7a'); g.addColorStop(1, st.body);
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  // marquee
  rr(ctx, -27, -104, 54, 16, 3); ctx.fillStyle = '#120c22'; ctx.fill();
  ctx.font = '900 9px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = locked ? '#666' : st.c; ctx.fillText(st.name, 0, -96);
  // screen showing a peek of the world
  rr(ctx, -23, -84, 46, 38, 4);
  ctx.save(); ctx.clip();
  if (world === 'blockdeep') {
    ctx.fillStyle = '#1a1630'; ctx.fillRect(-23, -84, 46, 38);
    for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 4 === 0 ? '#d8b040' : '#6a6478'; ctx.fillRect(-23 + (i % 6) * 8, -54 + Math.floor(i / 6) * 8, 7, 7); }
    ctx.fillStyle = '#5ae8ff'; ctx.fillRect(-4 + Math.sin(t * 2) * 10, -66, 6, 8);
  } else if (world === 'rail') {
    ctx.fillStyle = '#0a0820'; ctx.fillRect(-23, -84, 46, 38);
    for (let i = 0; i < 6; i++) { const yy = -84 + ((t * 40 + i * 8) % 38); ctx.strokeStyle = i % 2 ? '#ff3fb4' : '#5ae8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20 + (yy + 84) * 0.2, yy); ctx.lineTo(20 - (yy + 84) * 0.2, yy); ctx.stroke(); }
  } else if (world === 'tide') {
    ctx.fillStyle = '#3a8a3a'; ctx.fillRect(-23, -84, 46, 38);
    for (let i = 0; i < 30; i++) { const xx = -23 + ((i * 13 + Math.floor(t * 8) * 7) % 46); const yy = -84 + ((i * 7) % 38); ctx.fillStyle = i % 3 ? '#ff3fb4' : '#1a0a24'; ctx.fillRect(xx, yy, 4, 4); }
  } else {
    for (let i = 0; i < 60; i++) { ctx.fillStyle = Math.random() < 0.5 ? '#333' : '#666'; ctx.fillRect(-23 + Math.random() * 46, -84 + Math.random() * 38, 3, 2); }
  }
  ctx.restore();
  ctx.strokeStyle = locked ? '#444' : st.c; ctx.lineWidth = 2; rr(ctx, -23, -84, 46, 38, 4); ctx.stroke();
  // control panel
  rr(ctx, -28, -44, 56, 12, 3); ctx.fillStyle = '#e6dcc6'; ctx.fill(); ctx.strokeStyle = INK; ctx.stroke();
  ['#e8484a', '#ffd23f', '#3d8bff'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-6 + i * 9, -38, 2.6, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(-18, -38, 3, 0, Math.PI * 2); ctx.fill();
  if (locked) {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-30, -108, 60, 108);
    rr(ctx, -8, -66, 16, 13, 2); ctx.fillStyle = '#c8a040'; ctx.fill();
    ctx.strokeStyle = '#c8a040'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -66, 5, Math.PI, 0); ctx.stroke();
  }
  if (warping) {
    ctx.globalCompositeOperation = 'lighter';
    const gg = ctx.createRadialGradient(0, -60, 0, 0, -60, 90);
    gg.addColorStop(0, `rgba(255,255,255,${0.4 + Math.sin(t * 12) * 0.2})`); gg.addColorStop(1, 'rgba(90,232,255,0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, -60, 90, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function oldCabinet(ctx: C, x: number, y: number, n: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 0, 18, 6);
  rr(ctx, -15, -62, 30, 62, 4);
  ctx.fillStyle = ['#3a2e5a', '#4a2a3a', '#2a3a4a', '#3a3a2a'][n % 4]; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  rr(ctx, -11, -54, 22, 18, 2); ctx.fillStyle = '#0e0c1a'; ctx.fill();
  // a faded picture of a game nobody plays any more
  const on = Math.sin(t * 0.7 + n) > -0.2;
  if (on) {
    ctx.globalAlpha = 0.55;
    const c = ['#5ae8ff', '#ffd23f', '#ff7ad0', '#7affb0'][n % 4];
    ctx.fillStyle = c;
    for (let i = 0; i < 4; i++) ctx.fillRect(-9 + ((n * 3 + i * 5) % 16), -52 + ((n + i * 7) % 12), 3, 3);
    ctx.globalAlpha = 1;
  }
  rr(ctx, -13, -32, 26, 7, 2); ctx.fillStyle = '#c8bca6'; ctx.fill();
  // vines
  ctx.strokeStyle = 'rgba(62,140,60,.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-15, -60); ctx.bezierCurveTo(-20, -40, -8, -30, -14, -8); ctx.stroke();
  ctx.fillStyle = '#5ab450';
  for (const [lx, ly] of [[-17, -48], [-12, -30], [-15, -14]]) { ctx.beginPath(); ctx.ellipse(lx, ly, 3.5, 2, 0.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

function counter(ctx: C, x: number, y: number, sign: boolean, t: number) {
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 40, 54, 10);
  // shelf of plush prizes behind
  rr(ctx, -50, -60, 100, 50, 4); ctx.fillStyle = '#4a2e1e'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 5; i++) { ctx.fillStyle = ['#ff7ad0', '#7ae8ff', '#ffd23f', '#7affb0', '#c8a0ff'][i]; ctx.beginPath(); ctx.arc(-38 + i * 19, -40, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = INK; ctx.fillRect(-41 + i * 19, -42, 2, 2); ctx.fillRect(-36 + i * 19, -42, 2, 2); }
  // the counter
  rr(ctx, -54, -14, 108, 52, 6);
  const g = ctx.createLinearGradient(0, -14, 0, 38);
  g.addColorStop(0, '#d8486a'); g.addColorStop(1, '#8a2244');
  ctx.fillStyle = g; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(-54, -14, 108, 6);
  label(ctx, 0, 14, 'PRIZES', '#fff4c0', 13);
  if (sign) {
    ctx.save();
    ctx.shadowColor = '#ff3fb4'; ctx.shadowBlur = 14;
    label(ctx, 0, -80, 'ARCADIA', Math.sin(t * 3) > -0.9 ? '#ff7ad0' : '#6a2a50', 20);
    ctx.restore();
  }
  ctx.restore();
}

function bench(ctx: C, x: number, y: number, cubes: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 40, 54, 10);
  rr(ctx, -54, -14, 108, 52, 4);
  const g = ctx.createLinearGradient(0, -14, 0, 38);
  g.addColorStop(0, '#9a6a3a'); g.addColorStop(1, '#5a3a1e');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c89a5a'; ctx.fillRect(-54, -14, 108, 8);
  // tools and a little pile of cubes
  ctx.fillStyle = '#9aa4b4'; ctx.fillRect(-40, -26, 6, 14); ctx.fillRect(-46, -30, 18, 6);
  for (let i = 0; i < Math.min(8, Math.ceil(cubes / 4)); i++) drawPickup(ctx, 'cube', 6 + (i % 4) * 11, -12 - Math.floor(i / 4) * 9, 0);
  const sp = (t * 2) % 1;
  ctx.fillStyle = `rgba(255,210,63,${1 - sp})`; ctx.fillRect(-20 + sp * 10, -30 - sp * 20, 3, 3);
  label(ctx, 0, 16, 'WORKBENCH', '#fff4c0', 12);
  ctx.restore();
}

function fern(ctx: C, x: number, y: number, t: number) {
  ctx.save(); ctx.translate(x, y);
  shadow(ctx, 0, 0, 12);
  rr(ctx, -9, -14, 18, 14, 3); ctx.fillStyle = '#8a4a2a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.4 + Math.sin(t * 1.5 + i) * 0.06;
    ctx.strokeStyle = i % 2 ? '#5ae890' : '#3ac070'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(Math.cos(a) * 14, -14 + Math.sin(a) * 18, Math.cos(a) * 22, -14 + Math.sin(a) * 26); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.restore();
}

function lavaLamp(ctx: C, x: number, y: number, t: number) {
  ctx.save(); ctx.translate(x, y);
  shadow(ctx, 0, 0, 10);
  rr(ctx, -10, -8, 20, 8, 2); ctx.fillStyle = '#444'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-9, -36); ctx.lineTo(9, -36); ctx.lineTo(6, -8); ctx.closePath();
  ctx.fillStyle = 'rgba(255,120,200,.45)'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
  for (let i = 0; i < 3; i++) { ctx.fillStyle = '#ff5fb4'; ctx.beginPath(); ctx.arc(Math.sin(t + i) * 2, -12 - ((t * 6 + i * 9) % 22), 3 + i % 2, 0, Math.PI * 2); ctx.fill(); }
  rr(ctx, -6, -42, 12, 6, 2); ctx.fillStyle = '#444'; ctx.fill();
  ctx.restore();
}

function claw(ctx: C, x: number, y: number, t: number) {
  ctx.save(); ctx.translate(x, y);
  shadow(ctx, 0, 0, 24);
  rr(ctx, -24, -80, 48, 80, 4); ctx.fillStyle = '#ff5f8a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, -19, -74, 38, 40, 3); ctx.fillStyle = 'rgba(180,230,255,.35)'; ctx.fill(); ctx.stroke();
  for (let i = 0; i < 4; i++) drawEnemy(ctx, 'glitchling', -12 + i * 8, -36, t * 0.2 + i, 0, false, 0, 0.35);
  const cx = Math.sin(t * 0.8) * 10;
  ctx.strokeStyle = '#ccc'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx, -74); ctx.lineTo(cx, -60); ctx.moveTo(cx - 5, -55); ctx.lineTo(cx, -60); ctx.lineTo(cx + 5, -55); ctx.stroke();
  ctx.restore();
}

function fountain(ctx: C, x: number, y: number, t: number, heart: boolean) {
  ctx.save(); ctx.translate(x, y);
  shadow(ctx, 0, 4, 46, 14);
  ctx.beginPath(); ctx.ellipse(0, 0, 44, 18, 0, 0, Math.PI * 2); ctx.fillStyle = '#8a8aa0'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -2, 36, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#3a8ae0'; ctx.fill();
  for (let i = 0; i < 18; i++) {
    const f = (t * 0.9 + i / 18) % 1;
    const a = (i / 18) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? '#8ae8ff' : '#5ab0ff';
    ctx.fillRect(Math.cos(a) * f * 30 - 2, -40 + f * f * 38 - Math.sin(f * Math.PI) * 18 + Math.sin(a) * f * 8, 4, 4);
  }
  rr(ctx, -5, -44, 10, 40, 3); ctx.fillStyle = '#a8a8c0'; ctx.fill(); ctx.stroke();
  // the little Glitch Heart, happy now, bobbing in the water
  if (heart) drawEnemy(ctx, 'heart', 18, 30 + Math.sin(t * 2) * 2, t, 0, false, 0, 0.18);
  ctx.restore();
}

function jukebox(ctx: C, x: number, y: number, t: number) {
  ctx.save(); ctx.translate(x, y);
  shadow(ctx, 0, 0, 22);
  ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-22, -50); ctx.arc(0, -50, 22, Math.PI, 0); ctx.lineTo(22, 0); ctx.closePath();
  const g = ctx.createLinearGradient(-22, 0, 22, 0);
  g.addColorStop(0, '#ff7a3a'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#ff7a3a');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, -14, -56, 28, 22, 4); ctx.fillStyle = '#2a1a3a'; ctx.fill();
  for (let i = 0; i < 4; i++) { ctx.fillStyle = '#5ae8ff'; ctx.fillRect(-11 + i * 6, -40 - Math.abs(Math.sin(t * 6 + i)) * 12, 4, Math.abs(Math.sin(t * 6 + i)) * 12 + 2); }
  for (let i = 0; i < 3; i++) { const f = (t * 0.6 + i / 3) % 1; ctx.globalAlpha = 1 - f; label(ctx, 14 + f * 16, -70 - f * 30, '♪', '#ffd23f', 14); }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function trophy(ctx: C, x: number, y: number, shards: number, t: number) {
  ctx.save(); ctx.translate(x, y);
  shadow(ctx, 0, 0, 30);
  rr(ctx, -30, -64, 60, 64, 4); ctx.fillStyle = '#5a3a2a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, -25, -58, 50, 44, 3); ctx.fillStyle = 'rgba(180,230,255,.25)'; ctx.fill(); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const got = i < shards;
    ctx.save(); ctx.translate(-14 + i * 14, -36 + Math.sin(t * 2 + i) * 2);
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 0); ctx.lineTo(0, 9); ctx.lineTo(-6, 0); ctx.closePath();
    ctx.fillStyle = got ? ['#5ae8ff', '#ff7ad0', '#ffd23f'][i] : 'rgba(255,255,255,.12)'; ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export { tileAt, PRIZES };

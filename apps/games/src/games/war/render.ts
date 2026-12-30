// War: drawing (2D canvas). The map turns so your castle is always at the bottom, in blue; everyone else is red.
import { drawBlocky, gait } from '../../hub/blocky';
import { EMBLEMS, MOUNTS, THEMES, FLAGS, UNITS, kindOf, short, type UnitDef } from './data';
import { CASTLE_R, arenaR, basePos, extPos, towerPos, unitR, type Details, type Fx } from './sim';

export const BLUE = '#2f7de0';
const REDS = ['#e0443c', '#c2185b', '#ff7043', '#a12a2a', '#e86a8a'];

export interface UnitV { id: number; k: number; owner: number; x: number; y: number; hp: number; flags: number }
export interface HeroV { owner: number; x: number; y: number; hp: number; dead: number; cry: boolean; face: number; atk: boolean; sick: boolean }
export interface Cam { x: number; y: number; z: number }
export interface View {
  det: Details; me: number; time: number; cam: Cam; rot: number;
  units: UnitV[]; heroes: HeroV[];
  /** owner, slot (-1 = the castle), tier or castle level, hp %, aim*20 */
  tw: number[];
  boss: [number, number, number] | 0; chest: [number, number] | 0;
  /** Where a tap sent your hero. */
  goal: { x: number; y: number; t: number } | null;
}

// ---------- emoji pictures, drawn once per size ----------
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(e: string, px: number) {
  const s = Math.max(8, Math.min(160, Math.round(px / 2) * 2));
  const key = e + s;
  let c = sprites.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(s * 1.3);
    const g = c.getContext('2d')!;
    g.font = `${s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(e, c.width / 2, c.height / 2 + s * 0.06);
    if (sprites.size > 600) sprites.clear();
    sprites.set(key, c);
  }
  return c;
}
function emoji(ctx: CanvasRenderingContext2D, e: string, x: number, y: number, px: number, flip = false) {
  const c = sprite(e, px), w = c.width * (px / (c.width / 1.3));
  if (flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(c, -w / 2, -w / 2, w, w); ctx.restore(); }
  else ctx.drawImage(c, x - w / 2, y - w / 2, w, w);
}

// a small seeded random, so every screen grows the same trees
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

interface Anim { k: 'shot' | 'boom' | 'cry' | 'death' | 'gold' | 'zap' | 'rail' | 'warn'; t0: number; dur: number; x: number; y: number; x1?: number; y1?: number; s?: number; pts?: number[]; text?: string; c?: string }

export class Renderer {
  private anims: Anim[] = [];
  private decoSeed = -1;
  private deco: { x: number; y: number; e: string; s: number }[] = [];
  private patches: { x: number; y: number; r: number }[] = [];
  shake = 0;

  color(owner: number, me: number, det: Details | null) {
    if (owner === me) return BLUE;
    if (owner < 0) return '#7a4a9a';
    const p = det?.players.find((q) => q.id === owner);
    return REDS[(p?.emblem ?? 0) % REDS.length];
  }

  addFx(list: Fx[], me: number, now: number, mine: (x: number, y: number) => boolean) {
    for (const f of list) {
      switch (f[0]) {
        case 'a': this.anims.push({ k: 'shot', t0: now, dur: Math.max(0.06, f[5] / 100), x: f[1], y: f[2], x1: f[3], y1: f[4], s: f[6] }); break;
        case 'b':
          if (f[3] < 0) this.anims.push({ k: 'cry', t0: now, dur: 0.7, x: f[1], y: f[2], s: -f[3] });
          else {
            this.anims.push({ k: 'boom', t0: now, dur: 0.45 + f[3] / 300, x: f[1], y: f[2], s: f[3] });
            if (f[3] >= 70 && mine(f[1], f[2])) this.shake = Math.max(this.shake, f[3] / 12);
          }
          break;
        case 'd': this.anims.push({ k: 'death', t0: now, dur: 0.6, x: f[1], y: f[2], s: f[3] }); break;
        case '$': if (f[4] === me) this.anims.push({ k: 'gold', t0: now, dur: 1.1, x: f[1], y: f[2], text: `+${f[3]}` }); break;
        case 'z': this.anims.push({ k: 'zap', t0: now, dur: 0.18, x: 0, y: 0, pts: f[1] }); break;
        case 'r': this.anims.push({ k: 'rail', t0: now, dur: 0.35, x: f[1], y: f[2], x1: f[3], y1: f[4] }); break;
        case 'w': this.anims.push({ k: 'warn', t0: now, dur: 1.3, x: f[1], y: f[2] }); break;
      }
    }
    if (this.anims.length > 900) this.anims.splice(0, this.anims.length - 900);
  }
  clear() { this.anims = []; }

  private makeDeco(det: Details) {
    this.decoSeed = det.seed * 7 + det.n;
    const r = rng(det.seed), th = THEMES[det.theme] ?? THEMES[0];
    const A = arenaR(det.n);
    const bases = Array.from({ length: det.n }, (_, i) => basePos(i, det.n));
    const nearRoad = (x: number, y: number) => bases.some((b) => {
      // distance from the road between this base and the middle
      const L = Math.hypot(b.x, b.y), ux = -b.x / L, uy = -b.y / L;
      const along = (x - b.x) * ux + (y - b.y) * uy;
      if (along < -330 || along > L) return false;
      return Math.abs((x - b.x) * uy - (y - b.y) * ux) < (along < 0 ? 200 : 75);
    }) || Math.hypot(x, y) < 260;
    this.deco = [];
    for (let i = 0; i < 260 && this.deco.length < 90; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (A + 120);
      const x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (nearRoad(x, y)) continue;
      const e = th.deco[Math.floor(r() * th.deco.length)];
      this.deco.push({ x, y, e, s: 22 + r() * 18 });
    }
    this.patches = Array.from({ length: 40 }, () => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * A; return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 40 + r() * 90 }; });
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number, v: View) {
    const { det, cam, rot, me, time } = v;
    if (this.decoSeed !== det.seed * 7 + det.n) this.makeDeco(det);
    const th = THEMES[det.theme] ?? THEMES[0];
    const cs = Math.cos(rot), sn = Math.sin(rot), z = cam.z;
    let shx = 0, shy = 0;
    if (this.shake > 0.2) { shx = (Math.random() - 0.5) * this.shake; shy = (Math.random() - 0.5) * this.shake; this.shake *= 0.88; } else this.shake = 0;
    const ox = W / 2 - z * cam.x + shx, oy = H / 2 - z * cam.y + shy;
    const S = (x: number, y: number): [number, number] => [(x * cs - y * sn) * z + ox, (x * sn + y * cs) * z + oy];
    const world = () => ctx.setTransform(dpr * z * cs, dpr * z * sn, -dpr * z * sn, dpr * z * cs, dpr * ox, dpr * oy);
    const flat = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // ground
    flat();
    ctx.fillStyle = shade(th.dark, -0.25);
    ctx.fillRect(0, 0, W, H);
    world();
    const A = arenaR(det.n);
    ctx.fillStyle = th.ground;
    ctx.beginPath(); ctx.arc(0, 0, A + 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = th.dark;
    for (const p of this.patches) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = shade(th.dark, -0.15); ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(0, 0, A + 40, 0, Math.PI * 2); ctx.stroke();
    // roads to the middle
    ctx.strokeStyle = th.road; ctx.lineCap = 'round'; ctx.lineWidth = 64; ctx.globalAlpha = 0.75;
    for (let i = 0; i < det.n; i++) { const b = basePos(i, det.n); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(0, 0); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, 110, 0, Math.PI * 2); ctx.fillStyle = th.road; ctx.fill();
    ctx.globalAlpha = 1;
    // each base's yard
    for (const p of det.players) {
      if (!p.alive && !p.place) continue;
      const b = basePos(p.slot, det.n);
      ctx.fillStyle = p.alive ? (p.id === me ? 'rgba(47,125,224,.16)' : 'rgba(224,68,60,.13)') : 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.arc(b.x, b.y, 215, 0, Math.PI * 2); ctx.fill();
    }
    // the tap target
    if (v.goal && time - v.goal.t < 0.8) {
      const f = (time - v.goal.t) / 0.8;
      ctx.strokeStyle = `rgba(255,255,255,${1 - f})`; ctx.lineWidth = 3 / z;
      ctx.beginPath(); ctx.arc(v.goal.x, v.goal.y, 10 + f * 16, 0, Math.PI * 2); ctx.stroke();
    }
    flat();

    // menders' circles, on the ground: friends in one get healed, enemies get poisoned
    for (const mine of [true, false]) {
      const on = v.units.filter((u) => UNITS[u.k].heal && (u.owner === me) === mine).slice(0, 60);
      if (!on.length) continue;
      ctx.beginPath();
      for (const u of on) { const [sx, sy] = S(u.x, u.y), r = UNITS[u.k].range * z; if (sx > -r && sx < W + r && sy > -r && sy < H + r) { ctx.moveTo(sx + r, sy); ctx.arc(sx, sy, r, 0, Math.PI * 2); } }
      ctx.fillStyle = mine ? 'rgba(80,230,120,.13)' : 'rgba(150,60,200,.13)'; ctx.fill();
      ctx.strokeStyle = mine ? 'rgba(80,230,120,.4)' : 'rgba(150,60,200,.4)'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // everything standing up, drawn back to front
    const items: { y: number; f: () => void }[] = [];
    const vis = (sx: number, sy: number, m = 80) => sx > -m && sx < W + m && sy > -m && sy < H + m;
    for (const d of this.deco) {
      const [sx, sy] = S(d.x, d.y);
      if (vis(sx, sy)) items.push({ y: sy, f: () => emoji(ctx, d.e, sx, sy - d.s * z * 0.4, d.s * z) });
    }
    const towers = new Map<string, number[]>();
    for (let i = 0; i + 4 < v.tw.length; i += 5) towers.set(`${v.tw[i]}:${v.tw[i + 1]}`, v.tw.slice(i, i + 5));
    for (const p of det.players) {
      if (!p.alive) {
        if (!p.place) continue;
        const b = basePos(p.slot, det.n), [sx, sy] = S(b.x, b.y);
        if (vis(sx, sy, 140)) items.push({ y: sy, f: () => ruins(ctx, sx, sy, z) });
        continue;
      }
      const b = basePos(p.slot, det.n), col = this.color(p.id, me, det);
      // extractors
      const shown = Math.min(p.ext, 48);
      for (let i = 0; i < shown; i++) {
        const e = extPos(b.x, b.y, b.a, i), [sx, sy] = S(e.x, e.y);
        if (vis(sx, sy)) items.push({ y: sy, f: () => extractor(ctx, sx, sy, z, time + i * 0.37, col, p.drill) });
      }
      if (p.ext > 48) {
        const e = extPos(b.x, b.y, b.a, 52), [sx, sy] = S(e.x, e.y);
        items.push({ y: sy, f: () => label(ctx, `+${p.ext - 48} ⛏️`, sx, sy, 13 * Math.max(0.8, z), '#fff') });
      }
      const ct = towers.get(`${p.id}:-1`);
      {
        const [sx, sy] = S(b.x, b.y);
        const hp = ct ? ct[3] / 99 : 1, aim = ct ? ct[4] / 20 + rot : 0;
        if (vis(sx, sy, 160)) items.push({ y: sy + 20 * z, f: () => castle(ctx, sx, sy, z, p.lvl, col, EMBLEMS[p.emblem], hp, aim, time, p.name, p.id === me) });
      }
      p.towers.forEach((tier, j) => {
        const tp = towerPos(b.x, b.y, b.a, j), [sx, sy] = S(tp.x, tp.y);
        if (!vis(sx, sy, 100)) return;
        const t = towers.get(`${p.id}:${j}`);
        if (tier < 0 || !t) { if (p.id === me) items.push({ y: sy, f: () => emptySlot(ctx, sx, sy, z) }); return; }
        items.push({ y: sy, f: () => tower(ctx, sx, sy, z, t[2], col, t[3] / 99, t[4] / 20 + rot, time) });
      });
    }
    // how many are in each squad: written on top, but not over each other when soldiers are crammed together
    const counts: { t: string; x: number; y: number }[] = [];
    for (const u of v.units) {
      const [sx, sy] = S(u.x, u.y);
      if (!vis(sx, sy)) continue;
      const d = UNITS[u.k], col = this.color(u.owner, me, det);
      const n = Math.max(1, Math.floor(u.flags / FLAGS)), r = unitR(u.k, n);
      items.push({ y: sy + (d.fly ? 40 * z : 0), f: () => { if (d.pack) pack(ctx, sx, sy, z, d, r, Math.min(n, d.pack), col, u.hp / 99, u.flags, time + u.id); else unit(ctx, sx, sy, z, d.key, r, col, u.hp / 99, u.flags, !!d.fly, time + u.id); if (u.flags & 16) poison(ctx, sx, sy - (d.fly ? 34 * z : 0), z, r, time + u.id); } });
      if (n > (d.pack ?? 1)) counts.push({ t: `×${short(n)}`, x: sx + r * z, y: sy - r * 3.1 * z - (d.fly ? 36 * z : 0) });
    }
    for (const h of v.heroes) {
      if (h.dead) continue;
      const [sx, sy] = S(h.x, h.y);
      if (!vis(sx, sy)) continue;
      const p = det.players.find((q) => q.id === h.owner);
      if (!p) continue;
      const col = this.color(h.owner, me, det);
      items.push({ y: sy, f: () => { hero(ctx, sx, sy, z, col, h, p.heroLv[2], p.name, h.owner === me, time); if (h.sick) poison(ctx, sx, sy, z, 14, time); } });
    }
    if (v.boss) {
      const [sx, sy] = S(v.boss[0], v.boss[1]);
      items.push({ y: sy, f: () => {
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(sx, sy + 4 * z, 30 * z, 12 * z, 0, 0, Math.PI * 2); ctx.fill();
        emoji(ctx, '👹', sx, sy - 26 * z + Math.sin(time * 3) * 2 * z, 64 * z);
        bar(ctx, sx, sy - 66 * z, 70 * z, v.boss ? v.boss[2] / 99 : 1, '#b04ae0');
        label(ctx, 'Ogre King', sx, sy - 76 * z, 12 * Math.max(0.8, z), '#f0d0ff');
      } });
    }
    if (v.chest) {
      const [sx, sy] = S(v.chest[0], v.chest[1]);
      items.push({ y: sy, f: () => {
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 40 * z);
        g.addColorStop(0, 'rgba(255,220,80,.7)'); g.addColorStop(1, 'rgba(255,220,80,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 40 * z, 0, Math.PI * 2); ctx.fill();
        emoji(ctx, '🎁', sx, sy - 12 * z - Math.abs(Math.sin(time * 4)) * 8 * z, 34 * z);
      } });
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.f();
    const size = Math.max(10, 11 * z), shown: typeof counts = [];
    for (const c of counts) {
      if (shown.some((o) => Math.abs(o.y - c.y) < size * 1.2 && Math.abs(o.x - c.x) < (o.t.length + c.t.length) * size * 0.34)) continue;
      shown.push(c);
      label(ctx, c.t, c.x, c.y, size, '#fff');
    }

    // shots, booms and the rest
    const keep: Anim[] = [];
    for (const a of this.anims) {
      const f = (time - a.t0) / a.dur;
      if (f >= 1) continue;
      keep.push(a);
      if (f < 0) continue;
      const [sx, sy] = S(a.x, a.y);
      switch (a.k) {
        case 'shot': {
          const [ex, ey] = S(a.x1!, a.y1!);
          const style = a.s ?? 0;
          const arc = style === 5 ? Math.sin(f * Math.PI) * 50 * z : style === 0 || style === 4 ? Math.sin(f * Math.PI) * 14 * z : 0;
          const x = sx + (ex - sx) * f, y = sy + (ey - sy) * f - arc;
          // point along the arc: its slope is the straight line plus the arc's rise or fall
          const lift = style === 5 ? 50 * z : style === 0 || style === 4 ? 14 * z : 0;
          const ang = Math.atan2(ey - sy - lift * Math.PI * Math.cos(f * Math.PI), ex - sx);
          if (style === 0 || style === 4) {
            const L = (style === 4 ? 14 : 10) * z;
            ctx.strokeStyle = style === 4 ? '#4a3524' : '#f4e2c0'; ctx.lineWidth = Math.max(1, (style === 4 ? 2.5 : 1.6) * z);
            ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * L, y - Math.sin(ang) * L); ctx.lineTo(x, y); ctx.stroke();
          } else if (style === 1) {
            ctx.fillStyle = '#c58cff'; ctx.shadowColor = '#c58cff'; ctx.shadowBlur = 12;
            ctx.beginPath(); ctx.arc(x, y, 5 * z, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
          } else if (style === 2) {
            for (let i = 0; i < 4; i++) {
              const g = Math.max(0, f - i * 0.06);
              ctx.fillStyle = ['#fff2a0', '#ffb020', '#ff6a10', '#c02a00'][i]; ctx.globalAlpha = 0.9 - i * 0.18;
              ctx.beginPath(); ctx.arc(sx + (ex - sx) * g, sy + (ey - sy) * g, (8 - i) * z, 0, Math.PI * 2); ctx.fill();
            }
            ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x, y, 5.5 * z, 0, Math.PI * 2); ctx.fill();
          }
          break;
        }
        case 'boom': {
          const r = (a.s ?? 40) * z * (0.4 + f * 0.8);
          ctx.globalAlpha = 1 - f;
          ctx.fillStyle = '#ffb02a'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff1a8'; ctx.beginPath(); ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case 'cry': {
          ctx.strokeStyle = `rgba(255,215,60,${1 - f})`; ctx.lineWidth = 6 * z;
          ctx.beginPath(); ctx.arc(sx, sy, (a.s ?? 200) * z * f, 0, Math.PI * 2); ctx.stroke();
          break;
        }
        case 'death': {
          ctx.globalAlpha = 1 - f;
          ctx.fillStyle = this.color(a.s ?? 0, me, det);
          for (let i = 0; i < 6; i++) {
            const an = i * 1.05 + (a.x % 7), d = f * 22 * z;
            ctx.beginPath(); ctx.arc(sx + Math.cos(an) * d, sy + Math.sin(an) * d - f * 10 * z, 3 * z * (1 - f) + 1, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          break;
        }
        case 'gold': label(ctx, `${a.text} 🪙`, sx, sy - 20 * z - f * 34, 13 + 4 * (1 - f), `rgba(255,214,64,${1 - f * f})`); break;
        case 'zap': {
          const p = a.pts!;
          ctx.strokeStyle = '#bff4ff'; ctx.lineWidth = 2.5 * Math.max(0.7, z); ctx.shadowColor = '#4fd8ff'; ctx.shadowBlur = 14;
          ctx.beginPath();
          for (let i = 0; i + 3 < p.length; i += 2) {
            const [x0, y0] = S(p[i], p[i + 1]), [x1, y1] = S(p[i + 2], p[i + 3]);
            ctx.moveTo(x0, y0);
            for (let s = 1; s < 5; s++) ctx.lineTo(x0 + (x1 - x0) * s / 5 + (Math.random() - 0.5) * 12 * z, y0 + (y1 - y0) * s / 5 + (Math.random() - 0.5) * 12 * z);
            ctx.lineTo(x1, y1);
          }
          ctx.stroke(); ctx.shadowBlur = 0;
          break;
        }
        case 'rail': {
          const [ex, ey] = S(a.x1!, a.y1!);
          ctx.lineCap = 'round';
          ctx.strokeStyle = `rgba(80,220,255,${(1 - f) * 0.6})`; ctx.lineWidth = 14 * z * (1 - f) + 2;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.strokeStyle = `rgba(255,255,255,${1 - f})`; ctx.lineWidth = 3 * z;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
          break;
        }
        case 'warn': {
          ctx.strokeStyle = `rgba(255,60,30,${0.8 - f * 0.4})`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(sx, sy, 75 * z * (1.2 - f * 0.2), 0, Math.PI * 2); ctx.stroke();
          if (f > 0.55) {
            const g = (f - 0.55) / 0.45;
            emoji(ctx, '☄️', sx + (1 - g) * 160 * z, sy - (1 - g) * 260 * z, 44 * z, true);
          }
          break;
        }
      }
    }
    this.anims = keep;
  }

  /** The little round map in the corner. */
  minimap(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, v: View, W: number, H: number) {
    const { det, rot, me, cam } = v;
    const A = arenaR(det.n) + 40, k = R / A, cs = Math.cos(rot), sn = Math.sin(rot);
    const M = (wx: number, wy: number): [number, number] => [x + (wx * cs - wy * sn) * k, y + (wx * sn + wy * cs) * k];
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,30,20,.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.clip();
    for (const p of det.players) {
      if (!p.alive) continue;
      const b = basePos(p.slot, det.n), [mx, my] = M(b.x, b.y);
      ctx.fillStyle = this.color(p.id, me, det);
      ctx.fillRect(mx - 5, my - 5, 10, 10);
    }
    for (const u of v.units) {
      const [mx, my] = M(u.x, u.y);
      ctx.fillStyle = this.color(u.owner, me, det);
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    }
    for (const h of v.heroes) {
      if (h.dead) continue;
      const [mx, my] = M(h.x, h.y);
      ctx.fillStyle = h.owner === me ? '#fff' : this.color(h.owner, me, det);
      ctx.beginPath(); ctx.arc(mx, my, h.owner === me ? 3.5 : 2.5, 0, Math.PI * 2); ctx.fill();
    }
    if (v.boss) { const [mx, my] = M(v.boss[0], v.boss[1]); ctx.fillStyle = '#c06aff'; ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2); ctx.fill(); }
    if (v.chest) { const [mx, my] = M(v.chest[0], v.chest[1]); ctx.fillStyle = '#ffd84a'; ctx.fillRect(mx - 3, my - 3, 6, 6); }
    // what the screen shows
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1;
    ctx.strokeRect(x + cam.x * k - (W / 2 / cam.z) * k, y + cam.y * k - (H / 2 / cam.z) * k, (W / cam.z) * k, (H / cam.z) * k);
    ctx.restore();
  }
}

// ---------- pieces ----------
function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, f: number, col: string) {
  const h = Math.max(3, w / 12);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = f > 0.5 ? col : f > 0.25 ? '#f0b030' : '#e04030';
  ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), h);
}
function label(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, col: string) {
  ctx.font = `800 ${Math.round(size)}px ui-rounded, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(t, x, y);
  ctx.fillStyle = col; ctx.fillText(t, x, y);
}

function castle(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, lvl: number, col: string, emb: string, hp: number, aim: number, t: number, name: string, mine: boolean) {
  const s = z * (0.85 + lvl * 0.09);
  const W = 74 * s, Hh = 56 * s;
  const stone = lvl >= 5 ? '#d8c47a' : lvl >= 3 ? '#b9b4ab' : '#a59d90', dark = shade(lvl >= 5 ? '#d8c47a' : '#a59d90', -0.3);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 8 * s, W * 0.75, 18 * s, 0, 0, Math.PI * 2); ctx.fill();
  // walls (from level 2)
  if (lvl >= 2) {
    ctx.fillStyle = dark; ctx.fillRect(x - W * 0.78, y - 14 * s, W * 1.56, 22 * s);
    ctx.fillStyle = stone; ctx.fillRect(x - W * 0.78, y - 18 * s, W * 1.56, 8 * s);
    for (let i = 0; i < 9; i++) ctx.fillRect(x - W * 0.78 + i * W * 0.185, y - 24 * s, W * 0.1, 6 * s);
  }
  // keep
  ctx.fillStyle = stone; ctx.fillRect(x - W / 2, y - Hh, W, Hh + 6 * s);
  ctx.fillStyle = dark; ctx.fillRect(x - W / 2, y - Hh, W, 6 * s);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = stone; ctx.fillRect(x - W / 2 + i * W / 4.4, y - Hh - 9 * s, W / 7, 9 * s); }
  ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1;
  for (let r = 1; r < 5; r++) { ctx.beginPath(); ctx.moveTo(x - W / 2, y - Hh + r * Hh / 5); ctx.lineTo(x + W / 2, y - Hh + r * Hh / 5); ctx.stroke(); }
  // door and windows
  ctx.fillStyle = '#4a3020'; ctx.beginPath(); ctx.moveTo(x - 10 * s, y + 6 * s); ctx.lineTo(x - 10 * s, y - 14 * s); ctx.arc(x, y - 14 * s, 10 * s, Math.PI, 0); ctx.lineTo(x + 10 * s, y + 6 * s); ctx.fill();
  ctx.fillStyle = '#2a2030'; ctx.fillRect(x - W / 2 + 10 * s, y - Hh + 14 * s, 6 * s, 10 * s); ctx.fillRect(x + W / 2 - 16 * s, y - Hh + 14 * s, 6 * s, 10 * s);
  // corner towers (level 3+), the big top tower (level 4+)
  if (lvl >= 3) for (const sx of [-1, 1]) {
    const tx = x + sx * W * 0.62;
    ctx.fillStyle = stone; ctx.fillRect(tx - 11 * s, y - Hh - 12 * s, 22 * s, Hh + 18 * s);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(tx - 14 * s, y - Hh - 12 * s); ctx.lineTo(tx, y - Hh - 36 * s); ctx.lineTo(tx + 14 * s, y - Hh - 12 * s); ctx.fill();
  }
  if (lvl >= 4) {
    ctx.fillStyle = stone; ctx.fillRect(x - 13 * s, y - Hh - 30 * s, 26 * s, 30 * s);
    ctx.fillStyle = lvl >= 5 ? '#f2c94c' : col; ctx.beginPath(); ctx.moveTo(x - 17 * s, y - Hh - 30 * s); ctx.lineTo(x, y - Hh - 62 * s); ctx.lineTo(x + 17 * s, y - Hh - 30 * s); ctx.fill();
  }
  // the flag
  const fy = y - Hh - (lvl >= 4 ? 62 : 9) * s, fx = x;
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 30 * s); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath();
  const wv = Math.sin(t * 4) * 3 * s;
  ctx.moveTo(fx, fy - 30 * s); ctx.quadraticCurveTo(fx + 14 * s, fy - 34 * s + wv, fx + 28 * s, fy - 28 * s); ctx.lineTo(fx + 28 * s, fy - 14 * s); ctx.quadraticCurveTo(fx + 14 * s, fy - 18 * s + wv, fx, fy - 14 * s); ctx.fill();
  emoji(ctx, emb, fx + 14 * s, fy - 22 * s, 12 * s);
  // a crossbow on the wall that shoots back
  ctx.save(); ctx.translate(x, y - Hh - 2 * s); ctx.rotate(aim); ctx.fillStyle = '#5a3a20'; ctx.fillRect(0, -2 * s, 16 * s, 4 * s); ctx.restore();
  bar(ctx, x, y + 16 * s, 90 * s, hp, mine ? '#4fd06a' : '#4fd06a');
  label(ctx, `${mine ? '⭐ ' : ''}${name}`, x, y + 32 * s, Math.max(11, 13 * z), mine ? '#cfe4ff' : '#ffd6d2');
  void CASTLE_R;
}
function ruins(ctx: CanvasRenderingContext2D, x: number, y: number, z: number) {
  ctx.fillStyle = '#5a554e';
  for (let i = 0; i < 7; i++) ctx.fillRect(x - 40 * z + ((i * 23) % 80) * z, y - ((i * 13) % 26) * z, 14 * z, 10 * z);
  emoji(ctx, '🔥', x - 10 * z, y - 20 * z, 22 * z); emoji(ctx, '💀', x + 16 * z, y - 6 * z, 18 * z);
}
function extractor(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: number, col: string, drill: number) {
  const s = z;
  ctx.fillStyle = '#6b5a48'; ctx.fillRect(x - 11 * s, y - 6 * s, 22 * s, 10 * s);
  ctx.fillStyle = '#f2c94c'; ctx.beginPath(); ctx.arc(x - 6 * s, y + 1 * s, 4 * s, 0, Math.PI * 2); ctx.arc(x + 5 * s, y + 2 * s, 3.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = drill >= 15 ? '#7ff0ff' : drill >= 8 ? '#ffd23f' : drill >= 3 ? '#c9d2dc' : '#8a7a66'; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(x - 7 * s, y - 6 * s); ctx.lineTo(x, y - 22 * s); ctx.lineTo(x + 7 * s, y - 6 * s); ctx.stroke();
  const bob = Math.abs(Math.sin(t * (3 + Math.min(6, drill * 0.5)))) * 6 * s;
  ctx.fillStyle = col; ctx.fillRect(x - 3 * s, y - 20 * s + bob, 6 * s, 8 * s);
  ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(x - 2 * s, y - 12 * s + bob); ctx.lineTo(x + 2 * s, y - 12 * s + bob); ctx.lineTo(x, y - 7 * s + bob); ctx.fill();
}
function emptySlot(ctx: CanvasRenderingContext2D, x: number, y: number, z: number) {
  ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 16 * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  label(ctx, '+', x, y, 16 * z, 'rgba(255,255,255,.6)');
}
function tower(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, tier: number, col: string, hp: number, aim: number, t: number) {
  const s = z;
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 3 * s, 18 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
  const top = y - 36 * s;
  if (tier === 0) {
    ctx.fillStyle = '#8a5a30'; ctx.fillRect(x - 11 * s, top, 22 * s, 38 * s);
    ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.moveTo(x - 11 * s, top); ctx.lineTo(x + 11 * s, y); ctx.moveTo(x + 11 * s, top); ctx.lineTo(x - 11 * s, y); ctx.stroke();
    ctx.fillStyle = '#a06a38'; ctx.fillRect(x - 14 * s, top - 4 * s, 28 * s, 6 * s);
  } else if (tier === 1) {
    ctx.fillStyle = '#9a948a'; ctx.fillRect(x - 13 * s, top, 26 * s, 38 * s);
    ctx.fillStyle = '#7a756c'; for (let i = 0; i < 4; i++) ctx.fillRect(x - 13 * s + i * 7.5 * s, top - 6 * s, 5 * s, 6 * s);
  } else if (tier === 2) {
    ctx.fillStyle = '#7d7a76'; ctx.beginPath(); ctx.ellipse(x, y, 16 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 16 * s, top, 32 * s, 36 * s);
    ctx.fillStyle = '#5e5b58'; ctx.beginPath(); ctx.ellipse(x, top, 16 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
  } else if (tier === 3) {
    ctx.fillStyle = '#556070'; ctx.fillRect(x - 10 * s, top + 8 * s, 20 * s, 30 * s);
    ctx.strokeStyle = '#d08a3a'; ctx.lineWidth = 3 * s;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(x, top + 6 * s - i * 7 * s, 11 * s - i, 3.5 * s, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#9ff0ff'; ctx.shadowColor = '#4fd8ff'; ctx.shadowBlur = 16 + Math.sin(t * 9) * 6;
    ctx.beginPath(); ctx.arc(x, top - 26 * s, 7 * s, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = '#3a404c'; ctx.fillRect(x - 15 * s, top + 4 * s, 30 * s, 34 * s);
    ctx.fillStyle = '#5a6272'; ctx.fillRect(x - 17 * s, top, 34 * s, 8 * s);
  }
  // the weapon on top turns to aim
  ctx.save(); ctx.translate(x, top - (tier === 3 ? 26 : 4) * s); ctx.rotate(aim);
  if (tier === 0) { ctx.fillStyle = '#4a2a10'; ctx.fillRect(-3 * s, -2 * s, 16 * s, 4 * s); ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(10 * s, 0, 8 * s, -1.3, 1.3); ctx.stroke(); }
  else if (tier === 1) { ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-4 * s, -3 * s, 24 * s, 6 * s); ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(14 * s, 0, 13 * s, -1.3, 1.3); ctx.stroke(); }
  else if (tier === 2) { ctx.fillStyle = '#1e1e22'; ctx.fillRect(-4 * s, -5 * s, 26 * s, 10 * s); ctx.beginPath(); ctx.arc(-4 * s, 0, 8 * s, 0, Math.PI * 2); ctx.fill(); }
  else if (tier === 4) {
    ctx.fillStyle = '#8c96a8'; ctx.fillRect(-6 * s, -7 * s, 40 * s, 4 * s); ctx.fillRect(-6 * s, 3 * s, 40 * s, 4 * s);
    ctx.fillStyle = `rgba(90,230,255,${0.6 + Math.sin(t * 6) * 0.3})`; ctx.fillRect(0, -2 * s, 34 * s, 4 * s);
    ctx.fillStyle = '#2a303a'; ctx.beginPath(); ctx.arc(0, 0, 9 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // team band
  ctx.fillStyle = col; ctx.fillRect(x - 12 * s, y - 14 * s, 24 * s, 4 * s);
  if (hp < 0.99) bar(ctx, x, y + 8 * s, 32 * s, hp, '#4fd06a');
}
function unit(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, key: string, r: number, col: string, hp: number, flags: number, fly: boolean, t: number) {
  const s = z, atk = !!(flags & 1), buff = flags & 2, left = !!(flags & 4);
  const lift = fly ? 36 * s + Math.sin(t * 3) * 4 * s : 0;
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 2 * s, r * s, r * 0.45 * s, 0, 0, Math.PI * 2); ctx.fill();
  const lunge = atk ? (left ? -3 : 3) * s : 0;
  const cy = y - r * 0.9 * s - lift;
  if (buff) { ctx.fillStyle = 'rgba(255,215,60,.45)'; ctx.beginPath(); ctx.arc(x, cy, r * 1.6 * s, 0, Math.PI * 2); ctx.fill(); }
  // each soldier is drawn at the size of a "r = 10" soldier, then scaled
  const k = (r / 10) * s;
  ctx.save();
  ctx.translate(x + lunge, y - lift);
  ctx.scale(left ? -k : k, k);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  SOLDIERS[key]?.(ctx, col, t, atk);
  ctx.restore();
  if (hp < 0.99) bar(ctx, x, y - lift - r * 2.9 * s - 4, Math.max(14, r * 2.4 * s), hp, col === BLUE ? '#7fd0ff' : '#ff9a8a');
}

/** Green bubbles rising off someone poisoned. */
function poison(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, r: number, t: number) {
  ctx.fillStyle = '#7dff3a'; ctx.strokeStyle = 'rgba(20,60,0,.8)'; ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.9 + i / 3) % 1;
    ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4 + t * 2) * r * 0.7 * z, y - (6 + f * (12 + r * 1.6)) * z, (2.6 - f * 1.6) * Math.max(0.8, z), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}
/** Where each of the ten soldiers in a pack stands (in pack widths). */
const PACK_SPOTS = [[0, 0.1], [-0.6, 0.05], [0.6, 0.12], [-0.3, -0.35], [0.3, -0.4], [-0.3, 0.5], [0.32, 0.52], [-0.95, 0.32], [0.95, 0.38], [0, 0.85]];
/** The same spots for a pack of 1, 2, 3... soldiers, back row first. */
const SPOTS = PACK_SPOTS.map((_, i) => (i ? PACK_SPOTS.slice(0, i + 1).sort((a, b) => a[1] - b[1]) : [[0, 0]]));
/** Sprite canvases are this many drawing units wide, enough for a lance or a pair of wings. */
const SPAN = 62;
/**
 * A pack of tiny dwarfs or minis, each one drawn. There can be thousands, so the little figures are drawn once per
 * soldier, color, step and swing, then stamped.
 */
function pack(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, d: UnitDef, r: number, n: number, col: string, hp: number, flags: number, t: number) {
  const atk = flags & 1, lift = d.fly ? 30 * z : 0, spots = SPOTS[n - 1];
  // how big one figure is next to a normal "r = 10" soldier
  const size = (d.mini ? d.r / 8.5 : 0.65) * z, w = SPAN * size, spread = r * z;
  if (flags & 2) { ctx.fillStyle = 'rgba(255,215,60,.45)'; ctx.beginPath(); ctx.arc(x, y - lift - r * 0.6 * z, r * 1.5 * z, 0, Math.PI * 2); ctx.fill(); }
  if (d.fly) { ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 2 * z, spread, spread * 0.45, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.save();
  ctx.translate(x, y - lift);
  if (flags & 4) ctx.scale(-1, 1);
  for (let i = 0; i < n; i++) {
    const step = Math.floor(t * 9 + i * 1.7) % 4;
    ctx.drawImage(miniSprite(d, col, step, atk && (i + step) % 2 ? 1 : 0, w), spots[i][0] * spread - w / 2, spots[i][1] * spread * 0.8 - w * 0.8, w, w);
  }
  ctx.restore();
  if (hp < 0.99) bar(ctx, x, y - lift - 26 * size - spread * 0.5 - 3, Math.max(14, r * 2.2 * z), hp, col === BLUE ? '#7fd0ff' : '#ff9a8a');
}
const minis = new Map<string, HTMLCanvasElement>();
/** How fast each soldier's legs or wings swing in its drawing, so four steps make one full swing. */
const SWING: Record<string, number> = { knight: 12, dragon: 6 };
function miniSprite(d: UnitDef, col: string, step: number, atk: number, w: number) {
  const px = Math.max(16, Math.ceil((w * 2) / 16) * 16), key = `${d.key}|${col}|${step}|${atk}|${px}`;
  let c = minis.get(key);
  if (!c) {
    if (minis.size > 800) minis.clear();
    c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d')!, k = px / SPAN, kind = kindOf(d);
    g.translate(px / 2, px * 0.8); g.scale(k, k);
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (!d.fly) { g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2); g.fill(); }
    SOLDIERS[kind](g, col, (step * Math.PI) / 2 / (SWING[kind] ?? 9), !!atk);
    minis.set(key, c);
  }
  return c;
}

// ---------- the soldiers: feet at 0, facing right, about 26 tall ----------
type Draw = (g: CanvasRenderingContext2D, col: string, t: number, atk: boolean) => void;
const INK = 'rgba(20,14,10,.75)';
const SKIN = '#f1c9a0';
function shape(g: CanvasRenderingContext2D, fill: string, f: () => void, line = 1.1) {
  g.beginPath(); f(); g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = line; g.stroke();
}
const circ = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => g.arc(x, y, r, 0, Math.PI * 2);
/** A square block head with an eye looking right. */
function head(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  shape(g, SKIN, () => g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.3));
  g.fillStyle = '#241a26';
  g.fillRect(x + r * 0.05, y - r * 0.25, r * 0.3, r * 0.6);
  g.fillRect(x + r * 0.55, y - r * 0.25, r * 0.3, r * 0.6);
}
function legs(g: CanvasRenderingContext2D, t: number, top: number, len: number, w: number, color: string) {
  const sw = Math.sin(t * 9) * 3;
  g.strokeStyle = INK; g.lineWidth = w + 1.4;
  g.beginPath(); g.moveTo(-2, top); g.lineTo(-2 - sw, top + len); g.moveTo(2, top); g.lineTo(2 + sw, top + len); g.stroke();
  g.strokeStyle = color; g.lineWidth = w;
  g.beginPath(); g.moveTo(-2, top); g.lineTo(-2 - sw, top + len); g.moveTo(2, top); g.lineTo(2 + sw, top + len); g.stroke();
}
function line(g: CanvasRenderingContext2D, color: string, w: number, pts: number[]) {
  g.strokeStyle = INK; g.lineWidth = w + 1.4; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke();
  g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke();
}

const SOLDIERS: Record<string, Draw> = {
  // short and wide, big orange beard, an axe
  dwarf: (g, col, t, atk) => {
    g.save(); g.scale(1.15, 0.8);
    legs(g, t, -8, 8, 3, '#5a3e2a');
    shape(g, col, () => g.roundRect(-7, -20, 14, 13, 4));
    head(g, 0, -24, 5);
    shape(g, '#e07a2a', () => { g.moveTo(-4, -23); g.quadraticCurveTo(0, -10, 5, -23); g.closePath(); });
    shape(g, '#9aa3ad', () => { g.moveTo(-5, -26); g.quadraticCurveTo(0, -33, 5, -26); g.closePath(); });
    g.save(); g.translate(6, -16); g.rotate(atk ? 0.9 : -0.3);
    line(g, '#7a5230', 2, [0, 4, 0, -11]);
    shape(g, '#cfd6de', () => { g.moveTo(0, -11); g.quadraticCurveTo(7, -11, 6, -4); g.lineTo(0, -6); g.closePath(); });
    g.restore(); g.restore();
  },
  // tiny: a team-colored miner's helmet that's too big, with a lamp on it, two long blond braids and a giant pickaxe
  tiny: (g, col, t, atk) => {
    legs(g, t, -5, 5, 3, '#4a3424');
    shape(g, '#8a5a34', () => g.roundRect(-5.5, -13, 11, 9, 4));
    head(g, 0, -16, 5);
    line(g, '#f6dc7a', 2, [-3, -13, -4, -5]); line(g, '#f6dc7a', 2, [3, -13, 4, -5]);
    shape(g, col, () => { g.arc(0, -18.5, 7, Math.PI, 0); g.lineTo(9, -17); g.lineTo(-8, -17); g.closePath(); });
    shape(g, '#ffe95a', () => circ(g, 4.5, -21, 2.4), 0.8);
    g.save(); g.translate(6, -9); g.rotate(atk ? 1.2 : 0.1);
    line(g, '#7a5230', 1.8, [0, 3, 0, -15]);
    shape(g, '#aeb8c4', () => { g.moveTo(-8, -11); g.quadraticCurveTo(0, -20, 8, -11); g.quadraticCurveTo(0, -15, -8, -11); g.closePath(); });
    g.restore();
  },
  // the default soldier: helmet, sword and a round shield
  warrior: (g, col, t, atk) => {
    legs(g, t, -9, 9, 3, '#4a4a55');
    shape(g, col, () => g.roundRect(-5, -19, 10, 11, 3));
    head(g, 0, -23, 4.5);
    shape(g, '#b8c0c8', () => { g.arc(0, -24, 5, Math.PI, 0); g.lineTo(5, -22); g.lineTo(-5, -22); g.closePath(); });
    g.save(); g.translate(5, -15); g.rotate(atk ? 1.4 : 0.2);
    line(g, '#e8eef4', 2, [0, 0, 0, -12]); line(g, '#8a6a2a', 2, [-2.5, 0, 2.5, 0]);
    g.restore();
    shape(g, col, () => circ(g, -5, -14, 5)); shape(g, '#f2c94c', () => circ(g, -5, -14, 1.6), 0.6);
  },
  // a hood and a long bow
  archer: (g, col, t, atk) => {
    legs(g, t, -9, 9, 2.6, '#5a4a2a');
    shape(g, '#5f7a3a', () => g.roundRect(-4.5, -19, 9, 11, 3));
    shape(g, col, () => { g.moveTo(-4.5, -19); g.lineTo(4.5, -19); g.lineTo(3, -12); g.lineTo(-3, -12); g.closePath(); });
    head(g, 0, -23, 4);
    shape(g, col, () => { g.arc(0, -23, 5, Math.PI * 0.9, Math.PI * 2.1); g.lineTo(-6, -18); g.closePath(); });
    const pull = atk ? 3 : 0;
    g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.arc(4, -15, 8, -1.3, 1.3); g.stroke();
    g.strokeStyle = '#8a5a2a'; g.lineWidth = 1.4; g.beginPath(); g.arc(4, -15, 8, -1.3, 1.3); g.stroke();
    g.strokeStyle = '#eee'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(6.1, -22.7); g.lineTo(4 - pull, -15); g.lineTo(6.1, -7.3); g.stroke();
    line(g, '#7a5230', 1.2, [-3, -19, -6, -25]);
  },
  // a pointy hat, a robe and a glowing staff
  mage: (g, col, t, atk) => {
    shape(g, col, () => { g.moveTo(-4, -18); g.lineTo(4, -18); g.lineTo(7, 0); g.lineTo(-7, 0); g.closePath(); });
    head(g, 0, -21, 4);
    shape(g, '#e8e8f0', () => { g.moveTo(-3, -20); g.quadraticCurveTo(0, -12, 3, -20); g.closePath(); }, 0.8);
    shape(g, '#5a3aa0', () => { g.moveTo(-7, -23); g.lineTo(7, -23); g.lineTo(-1, -38 + Math.sin(t * 2) * 1.5); g.closePath(); });
    shape(g, '#f2c94c', () => circ(g, 2, -30, 1.2), 0.5);
    line(g, '#7a5230', 1.6, [7, 0, 7, -24]);
    g.fillStyle = atk ? '#fff' : '#c58cff'; g.shadowColor = '#c58cff'; g.shadowBlur = atk ? 14 : 8;
    g.beginPath(); circ(g, 7, -26, 3); g.fill(); g.shadowBlur = 0;
  },
  // a white robe with a team-colored hood and a green cross, and a leafy staff that glows when it heals
  mender: (g, col, t, atk) => {
    shape(g, '#f4f1e6', () => { g.moveTo(-4, -19); g.lineTo(4, -19); g.lineTo(6.5 + Math.sin(t * 9), 0); g.lineTo(-6.5 + Math.sin(t * 9), 0); g.closePath(); });
    g.fillStyle = '#2fae4e'; g.fillRect(-1.2, -14, 2.4, 7); g.fillRect(-3.5, -11.7, 7, 2.4);
    head(g, 0, -23, 4.2);
    shape(g, col, () => { g.arc(0, -23.5, 5.4, Math.PI * 0.85, Math.PI * 1.95); g.lineTo(-1, -26); g.lineTo(-6, -17.5); g.closePath(); });
    line(g, '#7a5230', 1.6, [8, 0, 8, -23]);
    if (atk) { g.fillStyle = 'rgba(110,255,130,.45)'; g.beginPath(); circ(g, 8, -26, 8); g.fill(); }
    shape(g, '#58d868', () => { g.moveTo(8, -22); g.quadraticCurveTo(2, -27, 8, -32); g.quadraticCurveTo(14, -27, 8, -22); g.closePath(); }, 0.9);
  },
  // on a brown horse, with a lance and a plumed helmet
  knight: (g, col, t, atk) => {
    const sw = Math.sin(t * 12) * 3;
    line(g, '#6b4423', 2.4, [-7, -8, -9 - sw, 0]); line(g, '#6b4423', 2.4, [7, -8, 9 + sw, 0]);
    line(g, '#6b4423', 2.4, [-4, -8, -4 + sw, 0]); line(g, '#6b4423', 2.4, [4, -8, 4 - sw, 0]);
    shape(g, '#8a5a30', () => g.ellipse(0, -10, 11, 5, 0, 0, Math.PI * 2));
    shape(g, '#8a5a30', () => { g.moveTo(8, -12); g.lineTo(14, -20); g.lineTo(17, -17); g.lineTo(11, -9); g.closePath(); });
    shape(g, col, () => g.roundRect(-9, -13, 15, 4, 1));
    line(g, '#3a2a1a', 1.5, [-11, -11, -15, -6]);
    shape(g, '#b8c0c8', () => g.roundRect(-4, -25, 8, 11, 3));
    shape(g, '#b8c0c8', () => g.roundRect(-3.5, -31, 7, 7, 2));
    shape(g, col, () => { g.moveTo(-1, -31); g.quadraticCurveTo(-8, -36, -9, -28); g.quadraticCurveTo(-5, -31, -1, -30); g.closePath(); }, 0.8);
    line(g, '#7a5230', 1.6, atk ? [0, -19, 22, -17] : [0, -17, 16, -30]);
  },
  // dark, slim and masked, with two daggers
  assassin: (g, col, t, atk) => {
    legs(g, t * 1.3, -9, 9, 2.4, '#26222e');
    shape(g, '#2e2a38', () => g.roundRect(-4, -19, 8, 11, 3));
    line(g, col, 2, [-4, -15, 4, -13]);
    shape(g, '#2e2a38', () => circ(g, 0, -23, 4.5));
    shape(g, SKIN, () => g.roundRect(-1, -25, 5, 2.5, 1), 0.6);
    g.fillStyle = '#e04040'; g.fillRect(1.5, -24.5, 1.2, 1.2);
    shape(g, col, () => { g.moveTo(-3, -24); g.lineTo(-9, -21 + Math.sin(t * 8) * 1.5); g.lineTo(-3, -21); g.closePath(); }, 0.6);
    const a = atk ? 1.2 : 0.3;
    g.save(); g.translate(4, -14); g.rotate(a); line(g, '#dfe6ee', 1.3, [0, 0, 0, -7]); g.restore();
    g.save(); g.translate(-3, -13); g.rotate(-a * 0.6); line(g, '#dfe6ee', 1.3, [0, 0, 0, -6]); g.restore();
  },
  // huge and grey with a club (drawn the same size, the game makes giants bigger)
  giant: (g, col, t, atk) => {
    legs(g, t * 0.6, -9, 9, 4, '#8a8d84');
    shape(g, '#a4a89c', () => g.roundRect(-7, -22, 14, 14, 5));
    shape(g, col, () => g.roundRect(-7, -12, 14, 5, 2));
    shape(g, '#a4a89c', () => circ(g, 1, -25, 4.5));
    g.fillStyle = '#2a2a2a'; g.fillRect(2.5, -26.5, 1.4, 1.4);
    line(g, '#8a8d84', 3, [-6, -19, -9, -11]);
    g.save(); g.translate(6, -18); g.rotate(atk ? 1.6 : -0.2);
    line(g, '#8a8d84', 3, [0, 0, 2, -5]);
    shape(g, '#6b4a2a', () => { g.moveTo(0, -4); g.lineTo(3, -4); g.lineTo(5, -16); g.lineTo(-1, -16); g.closePath(); });
    g.restore();
  },
  // a flying dragon in team colors
  dragon: (g, col, t, atk) => {
    const flap = Math.sin(t * 6) * 6;
    shape(g, shade(col.startsWith('#') ? col : '#888888', -0.25), () => { g.moveTo(-2, -14); g.lineTo(-12, -26 - flap); g.lineTo(-4, -22 - flap * 0.5); g.lineTo(2, -14); g.closePath(); });
    shape(g, col, () => { g.moveTo(-8, -10); g.quadraticCurveTo(-16, -8, -18, -14); g.quadraticCurveTo(-13, -10, -8, -13); g.closePath(); });
    shape(g, col, () => g.ellipse(0, -11, 9, 5, 0, 0, Math.PI * 2));
    shape(g, col, () => { g.moveTo(5, -13); g.quadraticCurveTo(9, -20, 12, -20); g.lineTo(16, -18); g.lineTo(11, -15); g.closePath(); });
    g.fillStyle = '#fff2a0'; g.fillRect(12, -19.5, 1.5, 1.5);
    shape(g, '#f2c94c', () => { g.moveTo(11, -20); g.lineTo(10, -24); g.lineTo(13, -20.5); g.closePath(); }, 0.6);
    shape(g, shade(col.startsWith('#') ? col : '#888888', 0.25), () => { g.moveTo(2, -14); g.lineTo(6, -28 - flap); g.lineTo(9, -22 - flap * 0.5); g.lineTo(6, -13); g.closePath(); });
    if (atk) { g.fillStyle = 'rgba(255,140,30,.85)'; g.beginPath(); g.moveTo(16, -18); g.lineTo(26, -22); g.lineTo(26, -13); g.closePath(); g.fill(); }
  },
};
function hero(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, col: string, h: HeroV, mount: number, name: string, mine: boolean, t: number) {
  const s = z * 1.1;
  const fly = mount >= 5;
  const lift = fly ? 28 * s + Math.sin(t * 3) * 4 * s : 0;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y + 2 * s, 16 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (h.cry) { ctx.strokeStyle = 'rgba(255,215,60,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 16 * s - lift, 26 * s + Math.sin(t * 10) * 3, 0, Math.PI * 2); ctx.stroke(); }
  if (mine) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 2 * s, 20 * s, 8 * s, 0, 0, Math.PI * 2); ctx.stroke(); }
  const left = h.face < 0;
  let by = y - 14 * s - lift;
  if (mount > 0) {
    emoji(ctx, MOUNTS[mount].icon, x, y - 12 * s - lift, (fly ? 34 : 30) * s, !left);
    by -= 14 * s;
  }
  const g = gait('war' + h.owner, h.x, h.y, t, 37);
  drawBlocky(ctx, x, by + 14 * s, 34 * s, { skin: SKIN, hair: '#5a3418', shirt: col, trim: '#ffd23f', pants: '#3a3048' }, { look: left ? -1 : 1, walk: mount ? undefined : { at: g.at, amount: g.amount, side: Math.abs(g.side) * (left ? -1 : 1) }, noShadow: true });
  ctx.fillStyle = '#ffd23f'; // the crown
  ctx.fillRect(x - 6 * s, by - 23 * s, 12 * s, 3.5 * s);
  for (const k of [-6, -1.5, 3]) ctx.fillRect(x + k * s, by - 26 * s, 3 * s, 4 * s);
  // the sword swings when attacking
  ctx.save(); ctx.translate(x + (left ? -10 : 10) * s, by + 2 * s);
  ctx.rotate((left ? -1 : 1) * (h.atk ? 1.6 : 0.5));
  ctx.fillStyle = '#e8eef4'; ctx.fillRect(-1.5 * s, -20 * s, 3 * s, 18 * s); ctx.fillStyle = '#8a6a2a'; ctx.fillRect(-4 * s, -3 * s, 8 * s, 3 * s);
  ctx.restore();
  bar(ctx, x, by - 33 * s, 36 * s, h.hp, mine ? '#5fe07a' : '#ff8a7a');
  label(ctx, name, x, by - 42 * s, Math.max(10, 11 * z), mine ? '#fff' : '#ffd6d2');
}

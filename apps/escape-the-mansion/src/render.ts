// Draws the level, the cast, the lighting and the in-world overlays.
import type { Game } from './game';
import { isWall, type LevelData, type Pt } from './level';
import { Rng } from './rng';
import { catSprite, dogSprite, guardSprite, hannahSprite, itemSprite, jeffSprite, keepsakeSprite, lennyPose, lennySprite, type Dir } from './sprites';
import type { Mess } from './game';
import { TILE, themeFor, type Theme } from './themes';
import { drawInstrument, drawProp, drawTorchStand, GLOWING, INSTRUMENT_COLOR, TOPPLES } from './props';
import type { PropState } from './game';

const T = TILE;
const FONT = '"VT323", ui-monospace, monospace';

export interface View {
  cssW: number;
  cssH: number;
  dpr: number;
  scale: number; // world px -> css px
  camX: number;
  camY: number;
}

export class Renderer {
  ctx: CanvasRenderingContext2D;
  cv: HTMLCanvasElement;
  dark: HTMLCanvasElement;
  dctx: CanvasRenderingContext2D;
  staticLayer: HTMLCanvasElement | null = null;
  level: LevelData | null = null;
  theme: Theme | null = null;
  explored: Uint8Array | null = null;
  view: View = { cssW: 1, cssH: 1, dpr: 1, scale: 2, camX: 0, camY: 0 };
  mini: HTMLCanvasElement;
  private gridRev = -1;
  private propArt = new Map<PropState, HTMLCanvasElement>();
  private propArtFor: PropState[] | null = null;
  private torchArt: HTMLCanvasElement | null = null;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    this.ctx = cv.getContext('2d')!;
    this.dark = document.createElement('canvas');
    this.dctx = this.dark.getContext('2d')!;
    this.mini = document.createElement('canvas');
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.cv.clientWidth || window.innerWidth;
    const h = this.cv.clientHeight || window.innerHeight;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
    const short = Math.min(w, h);
    const long = Math.max(w, h);
    // about 10 tiles across the short side, but not absurdly zoomed on a wide desktop window
    const scale = Math.max(1.4, Math.min(short / (10 * T), long / (15 * T)));
    this.view = { ...this.view, cssW: w, cssH: h, dpr, scale };
    this.dark.width = Math.ceil(w / 2);
    this.dark.height = Math.ceil(h / 2);
  }

  setLevel(L: LevelData) {
    this.level = L;
    this.theme = themeFor(L.level);
    this.staticLayer = buildStatic(L, this.theme);
    this.gridRev = -1;
    this.propArtFor = null;
    this.explored = new Uint8Array(L.w * L.h);
    this.mini.width = L.w;
    this.mini.height = L.h;
  }

  // ---------------------------------------------------------------- frame

  draw(g: Game, t: number) {
    const L = g.L;
    if (this.level !== L) this.setLevel(L);
    // walls opened (or closed again) since the map was painted
    if (this.gridRev !== g.gridRev) {
      if (this.gridRev !== -1) this.staticLayer = buildStatic(L, this.theme!);
      this.gridRev = g.gridRev;
    }
    if (this.propArtFor !== g.props) this.paintProps(g);
    const theme = this.theme!;
    const ctx = this.ctx;
    const v = this.view;
    const s = v.scale;

    // camera follows Lenny, clamped to the level
    const vw = v.cssW / s;
    const vh = v.cssH / s;
    let cx = g.p.x - vw / 2;
    let cy = g.p.y - 10 - vh / 2;
    const maxX = L.w * T - vw;
    const maxY = L.h * T - vh;
    cx = maxX < 0 ? maxX / 2 : Math.max(0, Math.min(maxX, cx));
    cy = maxY < 0 ? maxY / 2 : Math.max(0, Math.min(maxY, cy));
    if (g.shake > 0) {
      cx += (Math.random() - 0.5) * g.shake * 8;
      cy += (Math.random() - 0.5) * g.shake * 8;
    }
    v.camX = cx;
    v.camY = cy;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(s * v.dpr, 0, 0, s * v.dpr, -cx * s * v.dpr, -cy * s * v.dpr);

    // static map (only the visible part)
    const sx = Math.max(0, Math.floor(cx));
    const sy = Math.max(0, Math.floor(cy));
    const sw = Math.min(L.w * T - sx, Math.ceil(vw) + 2);
    const sh = Math.min(L.h * T - sy, Math.ceil(vh) + 2);
    if (sw > 0 && sh > 0) ctx.drawImage(this.staticLayer!, sx, sy, sw, sh, sx, sy, sw, sh);

    this.drawMess(g);
    this.drawProps(g);
    this.drawInstruments(g, t);
    this.drawTorchStands(g, t);
    this.drawExit(g, t);
    this.drawGate(g);
    this.drawSpikes(g);
    this.drawCones(g);
    this.drawItems(g, t);
    this.drawKeepsake(g, t);
    this.drawLasers(g, t);
    this.drawCameras(g, t);

    // y-sorted cast
    type Drawable = { y: number; draw: () => void };
    const list: Drawable[] = [];
    list.push({ y: g.p.y, draw: () => this.drawLenny(g, t) });
    for (const gd of g.guards) list.push({ y: gd.y, draw: () => this.drawGuard(g, gd, t) });
    for (const d of g.dogs) list.push({ y: d.y, draw: () => this.drawDog(d, t) });
    if (g.jeff) {
      const j = g.jeff;
      list.push({ y: j.y, draw: () => this.drawJeff(g, t) });
    }
    const h = g.hannah;
    if (h) {
      list.push({ y: h.y, draw: () => this.drawHannah(g, t) });
      for (const [i, c] of h.cats.entries()) list.push({ y: c.y, draw: () => this.drawCat(i, c, t) });
    }
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();

    this.drawDebris(g);
    this.drawProjectiles(g);
    this.drawClouds(g, t);
    this.drawRings(g);
    this.drawLighting(g, t);
    this.drawFire(g, t);
    this.drawNotes(g, t);
    this.drawPoofs(g);
    this.drawIcons(g, t);
    this.drawPopups(g);
    this.drawNameLabels(g);
    this.drawBubbles(g);
    this.updateExplored(g);
  }

  // ---------------------------------------------------------------- pieces

  // ---------------------------------------------------------------- props, instruments, fire

  /** Each prop gets its own painted sprite, so it can be smashed later. */
  private paintProps(g: Game) {
    this.propArt.clear();
    const rng = new Rng(g.L.seed + 77);
    for (const pr of g.props) {
      const cv = document.createElement('canvas');
      cv.width = T;
      cv.height = T;
      drawProp(cv.getContext('2d')!, pr.kind, rng);
      this.propArt.set(pr, cv);
    }
    this.propArtFor = g.props;
  }

  private drawProps(g: Game) {
    const ctx = this.ctx;
    for (const pr of g.props) {
      const art = this.propArt.get(pr);
      if (!art) continue;
      const x = pr.x * T;
      const y = pr.y * T;
      if (!pr.broken) {
        ctx.drawImage(art, x, y);
        continue;
      }
      // a dark scuff where it stood
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(x + 16, y + 26, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (TOPPLES.has(pr.kind)) {
        // tips over onto its side, with a little bounce
        const k = Math.min(1, pr.t / 0.35);
        const ang = pr.dir * (Math.PI / 2) * (k * k) + (k === 1 ? Math.sin(Math.min(pr.t - 0.35, 0.3) * 30) * 0.06 * Math.max(0, 1 - (pr.t - 0.35) * 3) : 0);
        ctx.save();
        ctx.translate(x + 16 + pr.dir * 4, y + 28);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.95;
        ctx.drawImage(art, -16, -28);
        ctx.restore();
      }
    }
  }

  /** Shards, splinters, rubble and stuffing left where things were smashed. */
  private drawMess(g: Game) {
    const ctx = this.ctx;
    for (const m of g.mess) drawMessBit(ctx, m);
  }

  private drawKeepsake(g: Game, t: number) {
    const ks = g.L.keepsake;
    if (!ks || g.keepsakeGot) return;
    const ctx = this.ctx;
    const bob = Math.sin(t * 2.5) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(ks.x - 7, ks.y + 6, 14, 3);
    ctx.save();
    ctx.translate(Math.round(ks.x), Math.round(ks.y - 4 + bob));
    ctx.scale(1.25, 1.25);
    ctx.drawImage(keepsakeSprite(ks.kind), -8, -8);
    ctx.restore();
  }

  private drawDebris(g: Game) {
    const ctx = this.ctx;
    for (const d of g.debris) {
      const art = this.propArt.get(d.prop);
      if (!art) continue;
      if (d.z > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(d.x - 2, d.y, 4, 1);
      }
      ctx.save();
      ctx.translate(d.x, d.y - d.z);
      ctx.rotate(d.rot);
      ctx.drawImage(art, d.sx * 4, d.sy * 3, 4, 4, -2, -2, 4, 4);
      ctx.restore();
    }
  }

  private instrumentArt = new Map<string, HTMLCanvasElement>();
  private drawInstruments(g: Game, t: number) {
    const ctx = this.ctx;
    for (const ins of g.instruments) {
      const key = ins.kind + (ins.played ? 1 : 0);
      let art = this.instrumentArt.get(key);
      if (!art) {
        art = document.createElement('canvas');
        art.width = T;
        art.height = T;
        drawInstrument(art.getContext('2d')!, ins.kind, ins.played);
        this.instrumentArt.set(key, art);
      }
      const wob = ins.played && ins.t < 1 ? Math.sin(ins.t * 40) * (1 - ins.t) * 1.5 : 0;
      ctx.drawImage(art, ins.x * T + wob, ins.y * T);
      const col = INSTRUMENT_COLOR[ins.kind];
      if (!ins.played) {
        // a faint glowing note marks the instrument and the wall it opens
        const a = 0.35 + 0.3 * Math.sin(t * 3 + ins.x);
        ctx.globalAlpha = a;
        noteGlyph(ctx, ins.x * T + 26, ins.y * T + 4 + Math.sin(t * 2) * 2, col);
        for (const w of ins.wall) noteGlyph(ctx, w.x * T + 14, w.y * T + 12, col);
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawNotes(g: Game, t: number) {
    const ctx = this.ctx;
    for (const n of g.notes) {
      if (n.t < 0) continue;
      ctx.globalAlpha = Math.max(0, 1 - n.t / 1.6);
      noteGlyph(ctx, n.x + Math.sin(n.t * 6 + n.x) * 4, n.y - n.t * 30, n.color);
    }
    ctx.globalAlpha = 1;
    void t;
  }

  private drawTorchStands(g: Game, t: number) {
    const L = g.L;
    if (!L.torches.length) return;
    const ctx = this.ctx;
    if (!this.torchArt) {
      this.torchArt = document.createElement('canvas');
      this.torchArt.width = T;
      this.torchArt.height = T;
      drawTorchStand(this.torchArt.getContext('2d')!);
    }
    L.torches.forEach((tp, i) => {
      const x = tp.x * T;
      const y = tp.y * T;
      if (!g.torchesDown[i]) {
        ctx.drawImage(this.torchArt!, x, y);
        // a beckoning flicker so the player knows to go for it
        const by = y - 8 + Math.sin(t * 4 + i) * 2;
        ctx.fillStyle = '#ffb04d';
        ctx.beginPath();
        ctx.moveTo(x + 16, by + 6);
        ctx.lineTo(x + 12, by);
        ctx.lineTo(x + 20, by);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(x + 16, y + 28);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(this.torchArt!, -16, -28);
        ctx.restore();
      }
    });
  }

  /** Finale: flames climb the mansion walls, spreading out from the fallen torch. */
  private drawFire(g: Game, t: number) {
    const f = g.fire;
    if (!f) return;
    const ctx = this.ctx;
    const L = g.L;
    const reach = Math.min(40, 1.5 + f.t * 4) * T;
    const v = this.view;
    const x0 = Math.max(0, Math.floor(v.camX / T) - 1);
    const y0 = Math.max(0, Math.floor(v.camY / T) - 1);
    const x1 = Math.min(L.w - 1, Math.ceil((v.camX + v.cssW / v.scale) / T) + 1);
    const y1 = Math.min(L.h - 2, Math.ceil((v.camY + v.cssH / v.scale) / T) + 1);
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        if (!isWall(L, tx, ty) || isWall(L, tx, ty + 1)) continue;
        const cx = (tx + 0.5) * T;
        const cy = (ty + 0.7) * T;
        const d = Math.hypot(cx - f.x, cy - f.y);
        if (d > reach) continue;
        const grow = Math.min(1, (reach - d) / (T * 3));
        flames(ctx, tx * T, ty * T + T, grow, t + tx * 1.7 + ty * 0.9);
      }
    // the whole scene glows orange
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(255,110,30,${Math.min(0.35, f.t * 0.08) + Math.sin(t * 9) * 0.03})`;
    ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    ctx.restore();
    // embers drift up
    for (let i = 0; i < 24; i++) {
      const life = (t * 0.35 + i * 0.137) % 1;
      const ex = v.camX + ((i * 97.3 + Math.sin(t + i) * 20) % (v.cssW / v.scale));
      const ey = v.camY + v.cssH / v.scale - life * (v.cssH / v.scale) * 1.1;
      ctx.fillStyle = i % 3 ? '#ffb04d' : '#ff6a1a';
      ctx.fillRect(ex, ey, 2, 2);
    }
  }

  // ---------------------------------------------------------------- Hannah

  /** The barred gate of Hannah's cell, with a padlock. */
  private drawGate(g: Game) {
    const spec = g.L.hannah;
    if (!spec || g.hannahFreed) return;
    const ctx = this.ctx;
    const vertical = spec.gate[0].x === spec.gate[1].x; // a column of tiles: bars run across
    const x0 = Math.min(...spec.gate.map((t) => t.x)) * T;
    const y0 = Math.min(...spec.gate.map((t) => t.y)) * T;
    const w = vertical ? T : T * 2;
    const hgt = vertical ? T * 2 : T;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x0, y0, w, hgt);
    if (vertical) {
      for (let y = y0 + 3; y < y0 + hgt; y += 6) {
        ctx.fillStyle = '#111';
        ctx.fillRect(x0 + 6, y - 1, 20, 4);
        ctx.fillStyle = '#6a6a72';
        ctx.fillRect(x0 + 6, y, 20, 2);
        ctx.fillStyle = '#a0a0a8';
        ctx.fillRect(x0 + 6, y, 20, 1);
      }
      ctx.fillStyle = '#3a3a40';
      ctx.fillRect(x0 + 8, y0, 3, hgt);
      ctx.fillRect(x0 + 21, y0, 3, hgt);
    } else {
      for (let x = x0 + 3; x < x0 + w; x += 6) {
        ctx.fillStyle = '#111';
        ctx.fillRect(x - 1, y0 - 6, 4, hgt + 2);
        ctx.fillStyle = '#6a6a72';
        ctx.fillRect(x, y0 - 6, 2, hgt);
        ctx.fillStyle = '#a0a0a8';
        ctx.fillRect(x, y0 - 6, 1, hgt);
      }
      ctx.fillStyle = '#3a3a40';
      ctx.fillRect(x0, y0 + 2, w, 3);
      ctx.fillRect(x0, y0 + 18, w, 3);
    }
    // padlock in the middle
    const cx = x0 + w / 2;
    const cy = y0 + hgt / 2;
    ctx.fillStyle = '#111';
    ctx.fillRect(cx - 5, cy - 3, 10, 9);
    ctx.fillStyle = '#c8a040';
    ctx.fillRect(cx - 4, cy - 2, 8, 7);
    ctx.fillStyle = '#e8c860';
    ctx.fillRect(cx - 4, cy - 2, 8, 1);
    ctx.fillStyle = '#111';
    ctx.fillRect(cx - 1, cy, 2, 3);
    ctx.strokeStyle = '#8a8a92';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy - 3, 3, Math.PI, 0);
    ctx.stroke();
  }

  private drawHannah(g: Game, t: number) {
    const h = g.hannah!;
    const ctx = this.ctx;
    shadow(ctx, h.x, h.y + 4, 9);
    const f = faceDir(h.ang);
    const frame = h.moving ? (Math.floor(h.anim) % 2 ? 1 : 2) : 0;
    // locked in: an anxious little hop; free: a happy bounce
    const hop = h.state === 'locked' ? (Math.sin(t * 5) > 0.7 ? -1 : 0) : h.moving ? -Math.abs(Math.sin(h.anim * 1.5)) * 2 : 0;
    drawSprite(ctx, hannahSprite(f.dir, frame, h.state === 'free'), h.x, h.y + 6 + hop, f.flip);
    if (h.state === 'free' && h.t < 1.2) {
      ctx.fillStyle = '#ff8aa0';
      ctx.font = `14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('♥', h.x + 10, h.y - 30 - h.t * 12);
      ctx.fillText('♥', h.x - 10, h.y - 26 - h.t * 16);
    }
  }

  /** A small name tag over Hannah's head, drawn above the darkness so it's always readable. */
  private drawNameLabels(g: Game) {
    const h = g.hannah;
    if (!h) return;
    const ctx = this.ctx;
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'center';
    const w = ctx.measureText('Hannah').width + 6;
    const x = h.x;
    const y = h.y - 33;
    ctx.fillStyle = 'rgba(10,10,14,0.75)';
    ctx.fillRect(x - w / 2, y - 8, w, 10);
    ctx.fillStyle = '#ffd6e4';
    ctx.fillText('Hannah', x, y);
  }

  private drawCat(i: number, c: { x: number; y: number; ang: number; anim: number; moving: boolean }, t: number) {
    const ctx = this.ctx;
    shadow(ctx, c.x, c.y + 2, 8);
    const frame = c.moving ? (Math.floor(c.anim) % 2 ? 1 : 2) : 0;
    const flip = Math.cos(c.ang) < 0;
    const spr = catSprite(i, frame);
    const tailFlick = !c.moving && Math.sin(t * 2 + i * 3) > 0.9 ? -1 : 0;
    drawSprite(ctx, spr, c.x, c.y + 4 + tailFlick, flip);
  }

  private drawExit(g: Game, t: number) {
    const ctx = this.ctx;
    const L = g.L;
    const x = L.exitTile.x * T;
    const y = L.exitTile.y * T;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    const th = this.theme!;
    if (L.final) {
      drawLimo(ctx, x, y, t, !!g.fire);
    } else if (th.lightKind === 'moon' && L.level >= 46) {
      // the front gate
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(x + 4, y + 6, 56, 54);
      ctx.fillStyle = `rgba(150,220,150,${0.25 + pulse * 0.2})`;
      ctx.fillRect(x + 8, y + 10, 48, 50);
      ctx.fillStyle = '#0c0c0c';
      for (let i = 0; i < 8; i++) ctx.fillRect(x + 8 + i * 7, y + 6, 2, 54);
      ctx.fillRect(x + 4, y + 20, 56, 2);
      ctx.fillStyle = '#3a3a3a';
      for (let i = 0; i < 8; i++) ctx.fillRect(x + 7 + i * 7, y + 3, 4, 3);
    } else if (th.lightKind === 'moon') {
      ctx.fillStyle = `rgba(120,200,120,${0.25 + pulse * 0.2})`;
      ctx.fillRect(x + 6, y + 6, 52, 52);
      ctx.fillStyle = '#4a3a20';
      ctx.fillRect(x + 22, y + 10, 20, 44);
      ctx.fillStyle = '#6a5a30';
      ctx.fillRect(x + 24, y + 12, 16, 40);
    } else {
      // stairs going up
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#5a5048' : '#6e6258';
        ctx.fillRect(x + 6, y + 6 + i * 9, 52, 9);
        ctx.fillStyle = '#3a342e';
        ctx.fillRect(x + 6, y + 6 + i * 9, 52, 1);
      }
      ctx.fillStyle = `rgba(255,230,150,${0.15 + pulse * 0.2})`;
      ctx.fillRect(x + 6, y + 6, 52, 54);
    }
    // bobbing arrow + sign
    const by = y - 2 + Math.sin(t * 4) * 3;
    ctx.fillStyle = '#7dff9a';
    ctx.beginPath();
    ctx.moveTo(x + 32, by + 14);
    ctx.lineTo(x + 24, by + 4);
    ctx.lineTo(x + 40, by + 4);
    ctx.fill();
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dff9a';
    ctx.fillText('EXIT', x + 32, by + 1);
  }

  private drawSpikes(g: Game) {
    const ctx = this.ctx;
    for (const s of g.spikes) {
      const x = s.tx * T;
      const y = s.ty * T;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x + 3, y + 3, T - 6, T - 6);
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3; i++) {
          const px = x + 7 + i * 9;
          const py = y + 8 + j * 9;
          ctx.fillStyle = '#111';
          ctx.fillRect(px, py, 4, 3);
          if (s.state >= 1) {
            const h = s.state === 2 ? 8 : 3;
            ctx.fillStyle = s.state === 2 ? '#d8d8e0' : '#8a8a92';
            ctx.beginPath();
            ctx.moveTo(px, py + 3);
            ctx.lineTo(px + 2, py + 3 - h);
            ctx.lineTo(px + 4, py + 3);
            ctx.fill();
          }
        }
    }
  }

  private drawCones(g: Game) {
    const ctx = this.ctx;
    const gv = g.guardVision();
    for (const gd of g.guards) {
      if (gd.state === 'ko') continue;
      const pts = g.cone(gd.x, gd.y - 12, gd.ang, gv.range, gv.fov);
      const col = gd.state === 'chase' ? '255,50,40' : gd.alert > 0.35 ? '255,150,40' : '255,235,140';
      fillPoly(ctx, pts, `rgba(${col},${gd.state === 'chase' ? 0.28 : 0.18})`);
    }
    const cvn = g.cameraVision();
    for (const c of g.cameras) {
      if (c.disabled > 0) continue;
      const pts = g.cone(c.x, c.y, c.ang, cvn.range, cvn.fov);
      fillPoly(ctx, pts, c.alert > 0.4 ? 'rgba(255,60,40,0.25)' : 'rgba(120,200,255,0.16)');
    }
  }

  private drawItems(g: Game, t: number) {
    const ctx = this.ctx;
    for (const it of g.items) {
      const bob = Math.sin(t * 3 + it.bob) * 1.5;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(it.x - 6, it.y + 5, 12, 3);
      ctx.drawImage(itemSprite(it.kind), Math.round(it.x - 8), Math.round(it.y - 9 + bob));
      if (it.count > 1) {
        ctx.font = `11px ${FONT}`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'left';
        ctx.fillText(`x${it.count}`, it.x + 6, it.y - 4);
      }
    }
    for (const m of g.meats) ctx.drawImage(itemSprite('meat'), Math.round(m.x - 8), Math.round(m.y - 8));
    for (const toy of g.toys) {
      const j = Math.sin(t * 40) * 1.5;
      ctx.drawImage(itemSprite('toy'), Math.round(toy.x - 8 + j), Math.round(toy.y - 8));
    }
  }

  private drawLasers(g: Game, t: number) {
    const ctx = this.ctx;
    for (const l of g.lasers) {
      // emitters
      ctx.fillStyle = '#2a2a2e';
      ctx.fillRect(l.a.x - 4, l.a.y - 4, 8, 8);
      ctx.fillRect(l.b.x - 4, l.b.y - 4, 8, 8);
      ctx.fillStyle = l.on ? '#ff3030' : l.warn ? '#ff9090' : '#602020';
      ctx.fillRect(l.a.x - 2, l.a.y - 2, 4, 4);
      ctx.fillRect(l.b.x - 2, l.b.y - 2, 4, 4);
      if (l.on) {
        ctx.strokeStyle = 'rgba(255,40,40,0.35)';
        ctx.lineWidth = 6;
        line(ctx, l.a, l.b);
        ctx.strokeStyle = '#ff5050';
        ctx.lineWidth = 2;
        line(ctx, l.a, l.b);
        ctx.strokeStyle = '#ffd0d0';
        ctx.lineWidth = 0.8;
        line(ctx, l.a, l.b);
      } else if (l.warn && Math.floor(t * 20) % 2) {
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(255,80,80,0.6)';
        ctx.lineWidth = 1;
        line(ctx, l.a, l.b);
        ctx.setLineDash([]);
      }
    }
  }

  private drawCameras(g: Game, t: number) {
    const ctx = this.ctx;
    for (const c of g.cameras) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = '#222';
      ctx.fillRect(-3, -8, 6, 6);
      ctx.rotate(c.ang);
      ctx.fillStyle = c.disabled > 0 ? '#444' : '#ddd';
      ctx.fillRect(-4, -4, 12, 8);
      ctx.fillStyle = c.disabled > 0 ? '#222' : c.alert > 0.4 || Math.floor(t * 2) % 2 ? '#ff3030' : '#601010';
      ctx.fillRect(7, -2, 3, 4);
      ctx.restore();
      if (c.disabled > 0 && Math.random() < 0.15) {
        ctx.fillStyle = '#ffe080';
        ctx.fillRect(c.x + (Math.random() - 0.5) * 12, c.y + (Math.random() - 0.5) * 8, 2, 2);
      }
    }
  }

  private drawLenny(g: Game, t: number) {
    const ctx = this.ctx;
    const p = g.p;
    if (p.invuln > 0 && Math.floor(t * 14) % 2) return;
    shadow(ctx, p.x, p.y + 4, 10);
    const dir: Dir = p.face === 'up' ? 'up' : p.face === 'down' ? 'down' : 'side';
    const pose = lennyPose(g.level);
    // tiptoeing takes small, slow steps; the swagger is bouncier
    const step = Math.floor(p.anim * (pose === 0 ? 0.75 : 1));
    const frame = p.moving ? (step % 2 ? 1 : 2) : 0;
    const twitch = g.stage <= 2 && p.twitchT < 0 && dir !== 'up';
    // nervous shiver when something is onto him (fades as he gains confidence)
    const shiver = p.danger > 0.3 && g.stage <= 2 ? (Math.random() - 0.5) * (2.2 - g.stage * 0.7) : 0;
    const bob = 0;
    let spr = lennySprite(g.stage, dir, frame, twitch, pose);
    // in Jeff's bathrobe, with a flicker as it's about to run out
    if (p.disguise > 0 && (p.disguise > 2 || Math.floor(t * 8) % 2)) spr = robed(spr);
    drawSprite(ctx, spr, p.x + shiver, p.y + 6 + bob, p.face === 'left');
    if (p.danger > 0.4 && g.stage <= 2) {
      ctx.fillStyle = '#8fd0ff';
      ctx.fillRect(p.x + 9, p.y - 22 + ((t * 20) % 6), 2, 3);
    }
    if (p.inSmoke) {
      ctx.fillStyle = 'rgba(200,200,210,0.35)';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 10, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.held) {
      // what he's holding, in his hand
      const hx = p.face === 'left' ? p.x - 14 : p.x + 6;
      ctx.save();
      ctx.translate(hx, p.y - 6);
      ctx.scale(0.6, 0.6);
      ctx.drawImage(itemSprite(p.held), 0, 0);
      ctx.restore();
    }
  }

  private drawGuard(g: Game, gd: Game['guards'][number], t: number) {
    const ctx = this.ctx;
    shadow(ctx, gd.x, gd.y + 4, 10);
    if (gd.state === 'ko' && gd.armored) {
      // armour only staggers
      const wob = Math.sin(t * 30) * 1.5;
      drawSprite(ctx, guardSprite('down', 0, gd.variant, true), gd.x + wob, gd.y + 6, false);
      stars(ctx, gd.x, gd.y - 30, t);
      return;
    }
    if (gd.state === 'ko') {
      ctx.save();
      ctx.translate(gd.x, gd.y);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(guardSprite('down', 0, gd.variant), -24, -16);
      ctx.restore();
      stars(ctx, gd.x, gd.y - 14, t);
      return;
    }
    const f = faceDir(gd.ang);
    const frame = gd.moving ? (Math.floor(gd.anim) % 2 ? 1 : 2) : 0;
    drawSprite(ctx, guardSprite(f.dir, frame, gd.variant, gd.armored), gd.x, gd.y + 6, f.flip);
    void g;
  }

  private drawDog(d: Game['dogs'][number], t: number) {
    const ctx = this.ctx;
    shadow(ctx, d.x, d.y + 3, 12);
    const flip = Math.cos(d.ang) < 0;
    if (d.state === 'ko') {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(flip ? -1 : 1, -1);
      ctx.drawImage(dogSprite(0), -16, -20);
      ctx.restore();
      stars(ctx, d.x, d.y - 10, t);
      return;
    }
    const frame = d.moving ? (Math.floor(d.anim) % 2 ? 1 : 2) : 0;
    drawSprite(ctx, dogSprite(frame), d.x, d.y + 9, flip);
    if (d.state === 'eat' && Math.floor(t * 3) % 2) {
      ctx.fillStyle = '#ff8aa0';
      ctx.font = `12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('♥', d.x, d.y - 22);
    }
  }

  private drawJeff(g: Game, t: number) {
    const j = g.jeff!;
    const ctx = this.ctx;
    shadow(ctx, j.x, j.y + 4, 10);
    const f = faceDir(j.ang);
    const frame = j.moving ? (Math.floor(j.anim) % 2 ? 1 : 2) : 0;
    const shake = g.jstage >= 3 ? (Math.random() - 0.5) * (g.jstage - 2) : 0;
    drawSprite(ctx, jeffSprite(g.jstage, f.dir, frame), j.x + shake, j.y + 6, f.flip);
    if (j.stun > 0) stars(ctx, j.x, j.y - 30, t);
  }

  private drawProjectiles(g: Game) {
    const ctx = this.ctx;
    for (const pr of g.projs) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(pr.x - 4, pr.y + 6, 8, 2);
      ctx.save();
      ctx.translate(pr.x, pr.y - pr.z);
      ctx.rotate(pr.spin);
      ctx.drawImage(itemSprite(pr.kind), -8, -8);
      ctx.restore();
    }
  }

  private drawClouds(g: Game, t: number) {
    const ctx = this.ctx;
    for (const c of g.clouds) {
      const life = Math.min(1, c.t * 3, (c.max - c.t) * 1.5 + 0.2);
      const R = c.r * life;
      // a dense core and two rings of billowing puffs that fill the whole area that hides Lenny
      const puffs: [number, number, number][] = [[0, 0, 0.55]];
      for (let i = 0; i < 8; i++) puffs.push([(i / 8) * Math.PI * 2 + t * 0.25, 0.45, 0.42]);
      for (let i = 0; i < 12; i++) puffs.push([(i / 12) * Math.PI * 2 - t * 0.18, 0.78, 0.3]);
      puffs.forEach(([a, d, sz], i) => {
        const wob = 1 + 0.06 * Math.sin(t * 2 + i);
        const shade = 168 + (i % 5) * 8;
        ctx.fillStyle = `rgba(${shade},${shade},${shade + 10},${0.6 * life})`;
        ctx.beginPath();
        ctx.ellipse(c.x + Math.cos(a) * R * d, c.y + Math.sin(a) * R * d * 0.8, R * sz * wob, R * sz * 0.85 * wob, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  private drawRings(g: Game) {
    const ctx = this.ctx;
    for (const r of g.rings) {
      const k = r.t / 0.8;
      ctx.strokeStyle = r.color.replace(/[\d.]+\)$/, `${(1 - k) * 0.7})`);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * Math.sqrt(k), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawPoofs(g: Game) {
    const ctx = this.ctx;
    for (const pf of g.poofs) {
      const k = pf.t / 0.7;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = `rgba(90,60,110,${1 - k})`;
        ctx.beginPath();
        ctx.arc(pf.x + Math.cos(a) * 18 * k, pf.y + Math.sin(a) * 14 * k, 7 * (1 - k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawLighting(g: Game, t: number) {
    const th = this.theme!;
    const v = this.view;
    const d = this.dctx;
    const W = this.dark.width;
    const H = this.dark.height;
    const k = (0.5 * v.scale); // world px -> dark canvas px
    const wx = (x: number) => (x - v.camX) * k;
    const wy = (y: number) => (y - v.camY) * k;
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, W, H);
    const tint = th.lightKind === 'moon' ? '8,14,34' : th.name.includes('Conservatory') ? '6,12,24' : '4,3,6';
    d.fillStyle = `rgba(${tint},${th.darkness})`;
    d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out';
    const glow = (x: number, y: number, r: number, a: number) => {
      const gx = wx(x);
      const gy = wy(y);
      const gr = r * k;
      if (gx < -gr || gy < -gr || gx > W + gr || gy > H + gr) return;
      const grad = d.createRadialGradient(gx, gy, 0, gx, gy, gr);
      grad.addColorStop(0, `rgba(0,0,0,${a})`);
      grad.addColorStop(0.55, `rgba(0,0,0,${a * 0.6})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = grad;
      d.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    };
    const L = g.L;
    glow(g.p.x, g.p.y - 10, th.playerLight * T, 1);
    for (const l of L.lights) {
      if (g.brokenWalls.has(l.y * L.w + l.x)) continue;
      const flick = 0.85 + 0.15 * Math.sin(t * 9 + l.x * 3.1) * Math.sin(t * 13 + l.y);
      glow((l.x + 0.5) * T, (l.y + 1.2) * T, 3.4 * T * flick, 0.95);
    }
    glow(L.exit.x, L.exit.y, 2.2 * T, 0.9);
    for (const pr of g.props) if (GLOWING[pr.kind] && !pr.broken) glow((pr.x + 0.5) * T, (pr.y + 0.4) * T, 1.6 * T, 0.7);
    for (const tp of L.torches) glow((tp.x + 0.5) * T, (tp.y + 0.2) * T, 2.6 * T, 0.9);
    if (g.fire) {
      const reach = Math.min(40, 1.5 + g.fire.t * 4) * T;
      glow(g.fire.x, g.fire.y, reach * 0.9, 0.85);
      glow(g.p.x, g.p.y, 4 * T, 0.6);
    }
    for (const ins of g.instruments) if (!ins.played) glow((ins.x + 0.5) * T, (ins.y + 0.5) * T, 1.2 * T, 0.45);
    for (const it of g.items) glow(it.x, it.y, 0.7 * T, 0.5);
    if (L.keepsake && !g.keepsakeGot) glow(L.keepsake.x, L.keepsake.y - 6, (1.4 + 0.2 * Math.sin(t * 3)) * T, 0.8);
    for (const l of g.lasers) if (l.on) glow((l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2, 1.3 * T, 0.6);
    // guards' lanterns light up what they see
    d.globalCompositeOperation = 'destination-out';
    const gv = g.guardVision();
    for (const gd of g.guards) {
      if (gd.state === 'ko') continue;
      const pts = g.cone(gd.x, gd.y - 12, gd.ang, gv.range, gv.fov, 14);
      d.beginPath();
      d.moveTo(wx(pts[0].x), wy(pts[0].y));
      for (const p of pts) d.lineTo(wx(p.x), wy(p.y));
      d.closePath();
      d.fillStyle = 'rgba(0,0,0,0.55)';
      d.fill();
      glow(gd.x, gd.y - 10, 1.2 * T, 0.7);
    }
    for (const dg of g.dogs) glow(dg.x, dg.y, 0.9 * T, 0.5);
    if (g.jeff) glow(g.jeff.x, g.jeff.y - 12, 1.6 * T, 0.8);
    for (const c of g.cameras) if (c.disabled <= 0) glow(c.x, c.y, 0.6 * T, 0.6);

    // warm colour over the lit areas
    d.globalCompositeOperation = 'source-over';
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.dark, 0, 0, this.cv.width, this.cv.height);
    // torch tint
    if (th.lightKind === 'torch' || th.lightKind === 'candle' || th.lightKind === 'lamp') {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = `rgba(${th.lightColor},0.12)`;
      ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    }
    ctx.restore();

    // torch flames are drawn above the darkness so they glow
    for (const l of L.lights) if (!g.brokenWalls.has(l.y * L.w + l.x)) this.drawLight(l, t, th);
    // Lenny's thing sparkles through the dark
    const ks = L.keepsake;
    if (ks && !g.keepsakeGot) {
      const c3 = this.ctx;
      for (let i = 0; i < 4; i++) {
        const a = t * 2 + (i * Math.PI) / 2;
        const tw = 0.5 + 0.5 * Math.sin(t * 6 + i * 1.7);
        c3.fillStyle = `rgba(255,236,160,${0.4 + 0.6 * tw})`;
        const sx = ks.x + Math.cos(a) * 12;
        const sy = ks.y - 8 + Math.sin(a) * 8;
        c3.fillRect(Math.round(sx) - 1, Math.round(sy), 3, 1);
        c3.fillRect(Math.round(sx), Math.round(sy) - 1, 1, 3);
      }
    }
    L.torches.forEach((tp, i) => {
      const fx = (tp.x + 0.5) * T;
      const fy = tp.y * T + 4;
      if (!g.torchesDown[i]) flame(this.ctx, fx, fy, 1.4, t + i);
      else flame(this.ctx, fx + 22, fy + 24, 1, t + i);
    });
    // the armoured guards' red eyes glow in the dark
    const c2 = this.ctx;
    for (const gd of g.guards) {
      if (!gd.armored || gd.state === 'ko') continue;
      const f = faceDir(gd.ang);
      if (f.dir === 'up') continue;
      const ex = f.dir === 'side' ? gd.x + (f.flip ? -4 : 4) : gd.x;
      const ey = gd.y - 19;
      const pulse = 0.6 + 0.4 * Math.sin(t * 5 + gd.variant);
      const grad = c2.createRadialGradient(ex, ey, 0, ex, ey, 10);
      grad.addColorStop(0, `rgba(255,40,40,${0.55 * pulse})`);
      grad.addColorStop(1, 'rgba(255,0,0,0)');
      c2.fillStyle = grad;
      c2.fillRect(ex - 10, ey - 10, 20, 20);
      c2.fillStyle = '#ff3030';
      if (f.dir === 'down') {
        c2.fillRect(gd.x - 3, ey, 2, 1);
        c2.fillRect(gd.x + 1, ey, 2, 1);
      } else c2.fillRect(ex - 1, ey, 2, 1);
    }
  }

  private drawLight(l: Pt, t: number, th: Theme) {
    const ctx = this.ctx;
    const x = (l.x + 0.5) * T;
    const y = l.y * T + 16;
    const f = Math.sin(t * 12 + l.x) * 1.5;
    if (th.lightKind === 'torch') {
      ctx.fillStyle = '#4a2e18';
      ctx.fillRect(x - 2, y, 4, 9);
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.ellipse(x, y - 3, 4 + f * 0.3, 6 + f, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd24a';
      ctx.beginPath();
      ctx.ellipse(x, y - 1, 2, 3.5 + f * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (th.lightKind === 'candle') {
      ctx.fillStyle = '#b08a2a';
      ctx.fillRect(x - 7, y + 6, 14, 2);
      for (const dx of [-6, 0, 6]) {
        ctx.fillStyle = '#e8e0c8';
        ctx.fillRect(x + dx - 1, y + 1, 2, 5);
        ctx.fillStyle = '#ffcf5a';
        ctx.fillRect(x + dx - 1, y - 2 + (f > 0 ? 0 : 1), 2, 3);
      }
    } else if (th.lightKind === 'lamp') {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(x - 1, y - 6, 2, 4);
      ctx.fillStyle = '#ffe6a0';
      ctx.fillRect(x - 4, y - 2, 8, 7);
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(x - 5, y - 3, 10, 1);
      ctx.fillRect(x - 5, y + 5, 10, 1);
    }
  }

  private drawIcons(g: Game, t: number) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    for (const gd of g.guards) {
      if (gd.state === 'ko') continue;
      if (gd.state === 'chase') {
        ctx.font = `bold 20px ${FONT}`;
        ctx.fillStyle = '#ff3b3b';
        ctx.fillText('!', gd.x, gd.y - 32 + Math.sin(t * 12) * 1.5);
      } else if (gd.alert > 0.12 || gd.state === 'investigate' || gd.state === 'search') {
        ctx.font = `bold 18px ${FONT}`;
        ctx.fillStyle = '#ffd34d';
        ctx.fillText('?', gd.x, gd.y - 32);
        // alert meter
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(gd.x - 9, gd.y - 30, 18, 3);
        ctx.fillStyle = gd.alert > 0.6 ? '#ff6b3b' : '#ffd34d';
        ctx.fillRect(gd.x - 9, gd.y - 30, 18 * gd.alert, 3);
      }
    }
    for (const c of g.cameras) {
      if (c.alert > 0.05 && c.disabled <= 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(c.x - 9, c.y - 16, 18, 3);
        ctx.fillStyle = '#ff6b3b';
        ctx.fillRect(c.x - 9, c.y - 16, 18 * c.alert, 3);
      }
    }
  }

  private drawPopups(g: Game) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    for (const pp of g.popups) {
      const a = Math.min(1, 2 - pp.t * 1.4);
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `14px ${FONT}`;
      ctx.fillStyle = '#000';
      ctx.fillText(pp.text, pp.x + 1, pp.y - pp.t * 18 + 1);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y - pp.t * 18);
    }
    ctx.globalAlpha = 1;
  }

  private drawBubbles(g: Game) {
    const ctx = this.ctx;
    for (const b of g.bubbles) {
      const who = b.who === 'jeff' ? g.jeff : b.who === 'hannah' ? g.hannah : g.p;
      if (!who) continue;
      const a = Math.min(1, b.t * 6, (3.6 - b.t) * 3);
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `13px ${FONT}`;
      const lines = wrap(ctx, b.text, 120);
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 10;
      const h = lines.length * 12 + 6;
      const x = who.x - w / 2;
      const y = who.y - 40 - h;
      ctx.fillStyle = b.who === 'jeff' ? '#1a1018' : '#f4f0e8';
      ctx.strokeStyle = b.who === 'jeff' ? '#c0a0ff' : '#212121';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(who.x - 3, y + h);
      ctx.lineTo(who.x + 3, y + h);
      ctx.lineTo(who.x, y + h + 5);
      ctx.fill();
      ctx.fillStyle = b.who === 'jeff' ? '#e8d8ff' : '#212121';
      ctx.textAlign = 'center';
      lines.forEach((l, i) => ctx.fillText(l, who.x, y + 12 + i * 12));
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- minimap

  private updateExplored(g: Game) {
    const L = g.L;
    const ex = this.explored!;
    const tx = Math.floor(g.p.x / T);
    const ty = Math.floor(g.p.y / T);
    const r = 4;
    for (let y = ty - r; y <= ty + r; y++)
      for (let x = tx - r; x <= tx + r; x++) if (x >= 0 && y >= 0 && x < L.w && y < L.h) ex[y * L.w + x] = 1;
  }

  /** Draws the explored-map overlay into a canvas element. */
  drawMinimap(g: Game, target: HTMLCanvasElement, t: number) {
    const L = g.L;
    const ex = this.explored;
    if (!ex) return;
    const px = 3;
    if (target.width !== L.w * px) {
      target.width = L.w * px;
      target.height = L.h * px;
    }
    const c = target.getContext('2d')!;
    c.clearRect(0, 0, target.width, target.height);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(0, 0, target.width, target.height);
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        if (!ex[y * L.w + x]) continue;
        c.fillStyle = isWall(L, x, y) ? 'rgba(200,190,170,0.55)' : 'rgba(70,60,60,0.7)';
        c.fillRect(x * px, y * px, px, px);
      }
    c.fillStyle = Math.floor(t * 3) % 2 ? '#7dff9a' : '#3a8a4a';
    c.fillRect(L.exitTile.x * px, L.exitTile.y * px, px * 2, px * 2);
    c.fillStyle = '#ffffff';
    c.fillRect(Math.floor(g.p.x / T) * px - 1, Math.floor(g.p.y / T) * px - 1, px + 2, px + 2);
  }
}

// ---------------------------------------------------------------- static layer

const MESS_COLORS: Record<Mess['kind'], string[]> = {
  shards: ['#cfe9ff', '#9cc9ec', '#ffffff', '#6fa3c8'],
  splinters: ['#8a5a2b', '#a8743f', '#6b4220', '#c08a52'],
  rubble: ['#8a8580', '#6f6a66', '#a6a19b', '#55514e'],
  fluff: ['#f3ece0', '#e0d6c6', '#ffffff', '#d4c4ae'],
  bolts: ['#9aa3ad', '#6c747d', '#c8d0d8', '#d8b040'],
  dust: ['rgba(0,0,0,0.22)'],
};
function drawMessBit(ctx: CanvasRenderingContext2D, m: Mess) {
  if (m.kind === 'dust') {
    ctx.fillStyle = MESS_COLORS.dust[0];
    ctx.beginPath();
    ctx.ellipse(m.x, m.y, 15 * m.size, 5 * m.size, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // a little scatter of pixel bits, the same every frame
  let r = m.seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const cols = MESS_COLORS[m.kind];
  const n = Math.round(7 * m.size);
  for (let i = 0; i < n; i++) {
    const x = Math.round(m.x + (rnd() - 0.5) * 18 * m.size);
    const y = Math.round(m.y + (rnd() - 0.5) * 8 * m.size);
    ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
    if (m.kind === 'splinters') ctx.fillRect(x, y, 3 + Math.floor(rnd() * 3), 1);
    else if (m.kind === 'fluff') ctx.fillRect(x, y, 2 + Math.floor(rnd() * 2), 2);
    else if (m.kind === 'rubble') ctx.fillRect(x, y, 2 + Math.floor(rnd() * 2), 2 + Math.floor(rnd() * 2));
    else ctx.fillRect(x, y, rnd() < 0.5 ? 2 : 1, 1);
  }
}

function buildStatic(L: LevelData, th: Theme): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = L.w * T;
  cv.height = L.h * T;
  const ctx = cv.getContext('2d')!;
  const rng = new Rng(L.seed + 5);
  // pre-paint tile variants
  const mk = (paint: (c: CanvasRenderingContext2D) => void) => {
    const t = document.createElement('canvas');
    t.width = T;
    t.height = T;
    paint(t.getContext('2d')!);
    return t;
  };
  const floors = [0, 1, 0, 1, 0, 1, 0, 1, 2].map((v) => mk((c) => th.floor(c, rng, v)));
  const tops = [0, 1].map(() => mk((c) => th.wallTop(c, rng)));
  const faces = [0, 0, 0, 1, 0, 2].map((v) => mk((c) => th.wallFace(c, rng, v)));
  // per-tile choices come from a hash, so opening a wall doesn't reshuffle the rest of the map
  const hash = (x: number, y: number, k: number) => {
    let h = (x * 374761393 + y * 668265263 + L.seed * 1442695 + k * 2654435761) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const pick = <V,>(arr: V[], x: number, y: number, k: number) => arr[Math.floor(hash(x, y, k) * arr.length)];
  // Hannah's gate (grid 2) is painted as floor; the bars are drawn on top each frame
  const gate = (x: number, y: number) => L.grid[y * L.w + x] === 2;
  for (let y = 0; y < L.h; y++)
    for (let x = 0; x < L.w; x++) {
      const wall = isWall(L, x, y) && !gate(x, y);
      if (!wall) ctx.drawImage(pick(floors, x, y, 1), x * T, y * T);
      else if (!isWall(L, x, y + 1) && y + 1 < L.h) ctx.drawImage(pick(faces, x, y, 2), x * T, y * T);
      else ctx.drawImage(pick(tops, x, y, 3), x * T, y * T);
    }
  // wall tops: darken them and add a lit rim so the maze reads clearly in the dark
  const FACE_TOP = 9;
  for (let y = 0; y < L.h; y++)
    for (let x = 0; x < L.w; x++) {
      if (!isWall(L, x, y) || gate(x, y)) continue;
      const face = y + 1 < L.h && !isWall(L, x, y + 1);
      const h = face ? FACE_TOP : T;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x * T, y * T, T, h);
      ctx.fillStyle = 'rgba(255,240,220,0.22)';
      if (y > 0 && !isWall(L, x, y - 1)) ctx.fillRect(x * T, y * T, T, 2);
      if (!isWall(L, x - 1, y)) ctx.fillRect(x * T, y * T, 2, h);
      if (!isWall(L, x + 1, y)) ctx.fillRect(x * T + T - 2, y * T, 2, h);
      if (face) ctx.fillRect(x * T, y * T + h - 2, T, 2);
    }
  // soft shadow along the base of walls and their sides
  for (let y = 0; y < L.h; y++)
    for (let x = 0; x < L.w; x++) {
      if (isWall(L, x, y)) continue;
      if (isWall(L, x, y - 1)) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x * T, y * T, T, 5);
      }
      if (isWall(L, x - 1, y)) {
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(x * T, y * T, 3, T);
      }
    }
  for (const d of L.decor) {
    if (isWall(L, d.x, d.y)) continue;
    ctx.save();
    ctx.translate(d.x * T, d.y * T);
    th.decor(ctx, rng);
    ctx.restore();
  }
  const indoor = th.zone === 'underground' || th.zone === 'mansion';
  for (let y = 1; y < L.h; y++)
    for (let x = 0; x < L.w; x++) {
      if (!isWall(L, x, y) || isWall(L, x, y + 1) || y + 1 >= L.h) continue;
      // grime along the base of each wall face
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x * T, y * T + T - 3, T, 3);
      // cobwebs in the corners indoors
      if (indoor && hash(x, y, 4) < 0.12) {
        const left = isWall(L, x - 1, y) && !isWall(L, x - 1, y + 1) ? hash(x, y, 5) < 0.5 : true;
        cobweb(ctx, x * T + (left ? 0 : T), (y + 1) * T, left ? 1 : -1);
      }
    }
  return cv;
}

// ---------------------------------------------------------------- helpers

function cobweb(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number) {
  ctx.strokeStyle = 'rgba(220,220,230,0.35)';
  ctx.lineWidth = 0.6;
  const r = 12;
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * dir, y + Math.sin(a) * r);
  }
  for (const rr of [4, 8, 11]) {
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * (Math.PI / 2);
      const a1 = ((i + 1) / 4) * (Math.PI / 2);
      ctx.moveTo(x + Math.cos(a0) * rr * dir, y + Math.sin(a0) * rr);
      ctx.lineTo(x + Math.cos(a1) * rr * 0.85 * dir, y + Math.sin(a1) * rr * 0.85);
    }
  }
  ctx.stroke();
}

function drawSprite(ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, flip: boolean) {
  const dx = Math.round(x - spr.width / 2);
  const dy = Math.round(y - spr.height);
  if (!flip) ctx.drawImage(spr, dx, dy);
  else {
    ctx.save();
    ctx.translate(dx + spr.width, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(spr, 0, 0);
    ctx.restore();
  }
}

function faceDir(ang: number): { dir: Dir; flip: boolean } {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  if (Math.abs(c) > Math.abs(s)) return { dir: 'side', flip: c < 0 };
  return { dir: s > 0 ? 'down' : 'up', flip: false };
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}

function stars(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  for (let i = 0; i < 3; i++) {
    const a = t * 4 + (i * Math.PI * 2) / 3;
    ctx.fillStyle = '#ffe14d';
    const sx = x + Math.cos(a) * 9;
    const sy = y + Math.sin(a) * 3;
    ctx.fillRect(sx - 1, sy - 3, 2, 6);
    ctx.fillRect(sx - 3, sy - 1, 6, 2);
  }
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: Pt[], color: string) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, a: Pt, b: Pt) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(' ');
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > max && cur) {
      out.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) out.push(cur);
  return out;
}

/** A small eighth note, for instruments and their secret walls. */
function noteGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = '#111';
  ctx.fillRect(x - 1, y + 4, 5, 4);
  ctx.fillRect(x + 2, y - 3, 2, 9);
  ctx.fillRect(x + 2, y - 3, 5, 3);
  ctx.fillStyle = color;
  ctx.fillRect(x, y + 5, 3, 2);
  ctx.fillRect(x + 3, y - 2, 1, 8);
  ctx.fillRect(x + 3, y - 2, 3, 1);
}

/** One flickering flame, base at (x, y). */
function flame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, t: number) {
  const f = Math.sin(t * 12) * 1.5;
  ctx.fillStyle = '#b3201c';
  ctx.beginPath();
  ctx.ellipse(x, y - 4 * size, 5 * size, (8 + f) * size, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.ellipse(x, y - 3 * size, 4 * size, (6 + f) * size, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd24a';
  ctx.beginPath();
  ctx.ellipse(x, y - 1.5 * size, 2 * size, (3.5 + f * 0.5) * size, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A row of flames licking up a wall face. */
function flames(ctx: CanvasRenderingContext2D, x: number, y: number, grow: number, t: number) {
  for (let i = 0; i < 3; i++) {
    const h = (14 + 8 * Math.sin(t * 7 + i * 2.1) + 6 * Math.sin(t * 13 + i)) * grow;
    const fx = x + 5 + i * 11;
    ctx.fillStyle = '#b3201c';
    ctx.beginPath();
    ctx.moveTo(fx - 6, y);
    ctx.quadraticCurveTo(fx - 4, y - h * 0.6, fx + Math.sin(t * 5 + i) * 3, y - h);
    ctx.quadraticCurveTo(fx + 4, y - h * 0.6, fx + 6, y);
    ctx.fill();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(fx - 4, y);
    ctx.quadraticCurveTo(fx - 2, y - h * 0.45, fx + Math.sin(t * 5 + i) * 2, y - h * 0.75);
    ctx.quadraticCurveTo(fx + 2, y - h * 0.45, fx + 4, y);
    ctx.fill();
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.ellipse(fx, y - 3, 2.5, h * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(20,10,5,0.35)'; // scorch
  ctx.fillRect(x, y - 3, T, 3);
}

/** Jeff's limo, parked in the 2x2 exit cell, facing right. */
function drawLimo(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, ready: boolean) {
  const cx = x + 32;
  const cy = y + 36;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 14, 32, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#050505';
  ctx.fillRect(cx - 31, cy - 9, 62, 22);
  ctx.fillStyle = '#16161a';
  ctx.fillRect(cx - 30, cy - 8, 60, 20);
  ctx.fillStyle = '#2a2a32';
  ctx.fillRect(cx - 30, cy - 8, 60, 3);
  ctx.fillStyle = '#0a0a0c';
  ctx.fillRect(cx - 22, cy - 16, 40, 9); // roof
  ctx.fillStyle = '#3a4a5a';
  for (let i = 0; i < 4; i++) ctx.fillRect(cx - 20 + i * 10, cy - 14, 8, 6); // tinted windows
  ctx.fillStyle = '#c8a040';
  ctx.fillRect(cx - 30, cy + 2, 60, 1); // gold pinstripe
  ctx.fillStyle = '#e8e8f0';
  ctx.fillRect(cx + 27, cy - 4, 3, 3); // headlight
  ctx.fillStyle = '#b3201c';
  ctx.fillRect(cx - 30, cy - 4, 2, 3);
  for (const wx of [cx - 20, cx + 18]) {
    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.arc(wx, cy + 12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a8a92';
    ctx.beginPath();
    ctx.arc(wx, cy + 12, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ready) {
    // door open and waiting
    ctx.fillStyle = `rgba(255,230,150,${0.5 + 0.3 * Math.sin(t * 6)})`;
    ctx.fillRect(cx - 4, cy - 6, 10, 14);
  }
}

const robeCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** Lenny's sprite with his shirt and trousers recoloured as Jeff's burgundy bathrobe. */
function robed(spr: HTMLCanvasElement): HTMLCanvasElement {
  const hit = robeCache.get(spr);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = spr.width;
  cv.height = spr.height;
  const c = cv.getContext('2d')!;
  c.drawImage(spr, 0, 0);
  const img = c.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i];
    const gg = d[i + 1];
    const b = d[i + 2];
    const grey = Math.abs(r - gg) < 14 && Math.abs(gg - b) < 14 && r > 120 && r < 235;
    const teal = b > r + 30 && gg > r + 30;
    if (grey || teal) {
      const k = (grey ? r : gg) / 190;
      d[i] = Math.min(255, 128 * k);
      d[i + 1] = Math.min(255, 26 * k);
      d[i + 2] = Math.min(255, 54 * k);
    }
  }
  // gold trim where the robe meets the outline
  for (let y = 1; y < cv.height - 1; y++)
    for (let x = 1; x < cv.width - 1; x++) {
      const i = (y * cv.width + x) * 4;
      if (!(d[i] > 70 && d[i + 1] < 40 && d[i + 2] < 80 && d[i + 2] > 20)) continue;
      const below = ((y + 1) * cv.width + x) * 4;
      if (d[below + 3] && d[below] < 50 && d[below + 1] < 50 && d[below + 2] < 50) {
        d[i] = 216;
        d[i + 1] = 176;
        d[i + 2] = 64;
      }
    }
  c.putImageData(img, 0, 0);
  robeCache.set(spr, cv);
  return cv;
}


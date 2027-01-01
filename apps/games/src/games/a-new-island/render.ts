// Drawing for A New Island: the island, everyone on it, cutscenes, the HUD and the map.
import { drawBlocky, lookOf, stride } from '../../hub/blocky';
import { nameTag, type Other } from '../../net/together';
import { mazeWalls, mazeSpots, MAZE_X0, MAZE_Y0, MAZE_W, MAZE_H } from './world';
import { T, W, H, CX, CY, ARENA_IN, ARENA_OUT, DEEP, SHALLOW, SAND, GRASS, FOREST, PATH, STONE, WALL, DIRT, PLAZA, ROCK, type Box } from './world';
import type { Game, Knight, Npc, Boss, Cut } from './game';
import { CENTER_X, CENTER_Y } from './game';
import { QUESTS, weaponName, tierMax, type Weapon } from './data';

const CH = 16; // tiles per cached ground chunk

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const TILE_COL: Record<number, string[]> = {
  [DEEP]: ['#1d4f8a', '#1f5490'],
  [SHALLOW]: ['#3a8fc4', '#3f96ca'],
  [SAND]: ['#e8d29a', '#e2ca8e', '#eed9a6'],
  [GRASS]: ['#5fa84a', '#5aa246', '#64ae4f'],
  [FOREST]: ['#3f8a3a', '#3b8436', '#44903e'],
  [PATH]: ['#cdb48a', '#c6ad82', '#d3bb92'],
  [STONE]: ['#a49a8a', '#9c9282', '#aaa090'],
  [WALL]: ['#80766a', '#786e62'],
  [DIRT]: ['#8a6a48', '#846444', '#90704c'],
  [PLAZA]: ['#b9ae98', '#b2a690', '#c0b59f'],
  [ROCK]: ['#5fa84a', '#5aa246'],
};

/** What everyone on the island sends: where they are, which way they face, and if they're swinging. */
export interface IslandSeen { x: number; y: number; face: number; mov: boolean; sw: boolean }
export type IslandFriend = Other<IslandSeen> & { view: IslandSeen };

export class Renderer {
  ctx: CanvasRenderingContext2D;
  chunks = new Map<number, HTMLCanvasElement>();
  map: HTMLCanvasElement;
  w = 0;
  h = 0;
  z = 1;
  groundVersion = 0;

  constructor(public cv: HTMLCanvasElement, private g: Game) {
    this.ctx = cv.getContext('2d')!;
    this.map = document.createElement('canvas');
    this.map.width = W;
    this.map.height = H;
    this.drawMapCanvas();
  }

  drawMapCanvas() {
    const m = this.map.getContext('2d')!;
    const img = m.createImageData(W, H);
    const wd = this.g.world;
    const hex = (s: string) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let c = hex(TILE_COL[wd.tiles[i]][0]);
        if (wd.treeAt[i] >= 0) c = [44, 110, 44];
        if (wd.tiles[i] === WALL) c = [90, 80, 70];
        img.data.set([c[0], c[1], c[2], 255], i * 4);
      }
    m.putImageData(img, 0, 0);
  }

  private chunk(cx: number, cy: number) {
    const key = cy * 100 + cx;
    let c = this.chunks.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = CH * T;
    const x = c.getContext('2d')!;
    const wd = this.g.world;
    for (let ty = 0; ty < CH; ty++)
      for (let tx = 0; tx < CH; tx++) {
        const gx = cx * CH + tx, gy = cy * CH + ty;
        const t = wd.tile(gx, gy);
        const cols = TILE_COL[t];
        const hv = hash(gx, gy);
        x.fillStyle = cols[Math.floor(hv * cols.length)];
        const px = tx * T, py = ty * T;
        x.fillRect(px, py, T, T);
        if (t === GRASS || t === FOREST || t === ROCK) {
          x.fillStyle = t === FOREST ? '#357a32' : '#4e9640';
          for (let k = 0; k < 3; k++) {
            const a = hash(gx * 3 + k, gy * 7);
            const b = hash(gx * 5, gy * 3 + k);
            x.fillRect(px + a * 28, py + b * 28, 2, 5);
          }
          if (hv > 0.94) {
            x.fillStyle = ['#ffe27a', '#ff9ac0', '#fff'][Math.floor(hv * 1000) % 3];
            x.beginPath();
            x.arc(px + 16, py + 16, 2.5, 0, Math.PI * 2);
            x.fill();
          }
        } else if (t === SAND) {
          x.fillStyle = '#d6bd82';
          for (let k = 0; k < 4; k++) x.fillRect(px + hash(gx + k, gy) * 30, py + hash(gx, gy + k) * 30, 2, 2);
        } else if (t === DEEP || t === SHALLOW) {
          x.strokeStyle = t === DEEP ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.18)';
          x.lineWidth = 2;
          if (hv > 0.6) {
            x.beginPath();
            x.moveTo(px + 4, py + 16);
            x.quadraticCurveTo(px + 12, py + 10, px + 20, py + 16);
            x.stroke();
          }
        } else if (t === STONE || t === PLAZA) {
          x.strokeStyle = 'rgba(60,50,40,.25)';
          x.lineWidth = 1;
          x.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
          if (hv > 0.5) x.strokeRect(px + 0.5, py + 0.5, T / 2, T / 2);
        } else if (t === WALL) {
          // carved stone blocks
          x.fillStyle = '#6a6056';
          x.fillRect(px, py + T - 6, T, 6);
          x.strokeStyle = '#5a5048';
          x.lineWidth = 2;
          x.strokeRect(px + 1, py + 1, T - 2, T - 2);
          x.strokeStyle = 'rgba(230,215,190,.35)';
          x.lineWidth = 1.5;
          const m = Math.floor(hv * 4);
          x.beginPath();
          if (m === 0) {
            x.arc(px + 16, py + 14, 7, 0, Math.PI * 2);
            x.moveTo(px + 16, py + 7);
            x.lineTo(px + 16, py + 21);
          } else if (m === 1) {
            x.moveTo(px + 16, py + 5);
            x.lineTo(px + 26, py + 14);
            x.lineTo(px + 16, py + 23);
            x.lineTo(px + 6, py + 14);
            x.closePath();
          } else if (m === 2) {
            for (let k = 0; k < 3; k++) x.arc(px + 16, py + 14, 3 + k * 3, Math.PI * (0.2 + k), Math.PI * (1.4 + k));
          } else {
            x.moveTo(px + 6, py + 8);
            x.lineTo(px + 26, py + 8);
            x.moveTo(px + 6, py + 14);
            x.lineTo(px + 26, py + 14);
            x.moveTo(px + 6, py + 20);
            x.lineTo(px + 26, py + 20);
          }
          x.stroke();
        } else if (t === DIRT) {
          x.fillStyle = '#7a5c3c';
          x.fillRect(px + hv * 26, py + hash(gy, gx) * 26, 4, 3);
        }
        if (t === ROCK) {
          x.fillStyle = 'rgba(0,0,0,.2)';
          x.beginPath();
          x.ellipse(px + 16, py + 24, 14, 6, 0, 0, Math.PI * 2);
          x.fill();
          x.fillStyle = '#8c8680';
          x.beginPath();
          x.moveTo(px + 3, py + 24);
          x.lineTo(px + 8, py + 8);
          x.lineTo(px + 20, py + 4);
          x.lineTo(px + 29, py + 14);
          x.lineTo(px + 28, py + 25);
          x.closePath();
          x.fill();
          x.fillStyle = '#a8a29c';
          x.beginPath();
          x.moveTo(px + 8, py + 9);
          x.lineTo(px + 20, py + 5);
          x.lineTo(px + 18, py + 14);
          x.closePath();
          x.fill();
        }
        // soft shore line
        if (t === SAND) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = wd.tile(gx + dx, gy + dy);
            if (n === SHALLOW) {
              x.fillStyle = 'rgba(255,255,255,.45)';
              if (dx === 1) x.fillRect(px + T - 3, py, 3, T);
              if (dx === -1) x.fillRect(px, py, 3, T);
              if (dy === 1) x.fillRect(px, py + T - 3, T, 3);
              if (dy === -1) x.fillRect(px, py, T, 3);
            }
          }
        }
      }
    this.chunks.set(key, c);
    if (this.chunks.size > 70) this.chunks.delete(this.chunks.keys().next().value!);
    return c;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
    this.z = Math.max(0.8, Math.min(1.5, Math.min(w, h) / 600));
  }

  /** Friends walking the same island. */
  friends: IslandFriend[] = [];

  render(dpr: number, touch: boolean, bare = false) {
    const g = this.g;
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (this.groundVersion !== g.groundVersion) {
      this.groundVersion = g.groundVersion;
      this.chunks.clear();
      this.drawMapCanvas();
    }
    const cut = g.cut;
    if (cut && cut.kind === 'intro') {
      drawIntro(ctx, w, h, cut.t);
      this.cutUI(cut, touch);
      return;
    }
    if (cut && cut.kind === 'finale' && cut.t >= 11.5) {
      drawEnding(ctx, w, h, cut.t - 11.5);
      this.cutUI(cut, touch);
      return;
    }
    ctx.fillStyle = '#1d4f8a';
    ctx.fillRect(0, 0, w, h);
    const z = this.z;
    const sh = g.cam.shake;
    const camX = g.cam.x + (sh ? (Math.random() - 0.5) * sh : 0);
    const camY = g.cam.y + (sh ? (Math.random() - 0.5) * sh : 0);
    const vx0 = camX - w / 2 / z, vy0 = camY - h / 2 / z;
    const vx1 = camX + w / 2 / z, vy1 = camY + h / 2 / z;
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-vx0, -vy0);

    // ground
    const C = CH * T;
    for (let cy = Math.max(0, Math.floor(vy0 / C)); cy <= Math.min(H / CH - 1, Math.floor(vy1 / C)); cy++)
      for (let cx = Math.max(0, Math.floor(vx0 / C)); cx <= Math.min(Math.ceil(W / CH) - 1, Math.floor(vx1 / C)); cx++)
        ctx.drawImage(this.chunk(cx, cy), cx * C, cy * C);

    // carved patterns on the colosseum floor
    if (Math.abs(camX - CENTER_X) < w / z + 600 && Math.abs(camY - CENTER_Y) < h / z + 600) drawArenaFloor(ctx, g);

    // gloom pools (telegraph)
    for (const pr of g.projs)
      if (pr.kind === 'pool') {
        const f = 1 - pr.life / 1.1;
        ctx.fillStyle = `rgba(90,20,120,${0.25 + f * 0.4})`;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r * (0.4 + f * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d050ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
        ctx.stroke();
      }

    // gloom puddles the dragon spits
    for (const pd of g.puddles) {
      const a = Math.min(1, pd.life / 1.5);
      ctx.globalAlpha = 0.85 * a;
      ctx.fillStyle = '#2a0a3a';
      ctx.beginPath();
      ctx.ellipse(pd.x, pd.y, pd.r, pd.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6a1a8a';
      for (let i = 0; i < 4; i++) {
        const bb = (g.time * 0.8 + i * 0.37 + pd.x * 0.01) % 1;
        ctx.globalAlpha = a * (1 - bb);
        ctx.beginPath();
        ctx.arc(pd.x + Math.cos(i * 2.1 + pd.y) * pd.r * 0.5, pd.y + Math.sin(i * 1.7) * pd.r * 0.3, 3 + bb * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // the maze walls growing out of the ground
    if (cut && cut.kind === 'maze' && cut.t > 1.2 && cut.t < 3) {
      const f = (cut.t - 1.2) / 1.8;
      ctx.fillStyle = `rgba(128,118,106,${f})`;
      for (const w2 of mazeWalls()) ctx.fillRect(w2.tx * T + 16 * (1 - f), w2.ty * T + 16 * (1 - f), T * f, T * f);
    }

    // drops
    for (const d of g.drops) {
      if (d.x < vx0 - 40 || d.x > vx1 + 40 || d.y < vy0 - 40 || d.y > vy1 + 40) continue;
      drawDrop(ctx, d.kind, d.x, d.y, g.time, d.weapon);
    }
    if (g.ore) drawDrop(ctx, 'ore', g.ore.x, g.ore.y, g.time + (cut?.t ?? 0));

    // sorted objects
    const objs: { y: number; draw: () => void }[] = [];
    const wd = g.world;
    const tx0 = Math.max(0, Math.floor(vx0 / T) - 1), tx1 = Math.min(W - 1, Math.floor(vx1 / T) + 1);
    const ty0 = Math.max(0, Math.floor(vy0 / T) - 1), ty1 = Math.min(H - 1, Math.floor(vy1 / T) + 3);
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const i = wd.treeAt[ty * W + tx];
        if (i < 0) continue;
        const tr = wd.trees[i];
        const ht = g.treeHitT.get(i);
        const wob = ht !== undefined && g.time - ht < 0.35 ? Math.sin((g.time - ht) * 50) * 3 * (1 - (g.time - ht) / 0.35) : 0;
        objs.push({ y: ty * T + 26, draw: () => drawTree(ctx, tx * T + 16 + wob, ty * T + 26, tr.kind, hash(tx, ty), 1) });
      }
    for (const i of g.chopped) {
      const tr = wd.trees[i];
      const sx = tr.tx * T + 16, sy = tr.ty * T + 26;
      if (sx < vx0 - 40 || sx > vx1 + 40 || sy < vy0 - 40 || sy > vy1 + 40) continue;
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4424';
      ctx.fillRect(sx - 6, sy - 8, 12, 8);
      ctx.fillStyle = '#c9a070';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 8, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of wd.boxes) {
      if (b.x + b.w < vx0 - 100 || b.x > vx1 + 100 || b.y + b.h < vy0 - 160 || b.y > vy1 + 60) continue;
      objs.push({ y: b.y + b.h, draw: () => drawBox(ctx, b, g) });
    }
    for (const n of g.npcs) {
      if (n.after && g.quests[n.after].s !== 'done') continue;
      if (Math.abs(n.x - camX) > w / z || Math.abs(n.y - camY) > h / z) continue;
      objs.push({ y: n.y, draw: () => drawNpc(ctx, n, g) });
    }
    for (const k of g.knights) {
      if (k.x < vx0 - 60 || k.x > vx1 + 60 || k.y < vy0 - 60 || k.y > vy1 + 80) continue;
      objs.push({ y: k.y, draw: () => drawKnight(ctx, k, g.time) });
    }
    const p = g.player;
    const showPlayer = !(cut && cut.kind === 'faint' && cut.t > 1.5);
    if (showPlayer) objs.push({ y: p.y, draw: () => this.drawPlayer() });
    if (g.helper) {
      const hp = g.helper;
      objs.push({ y: hp.y, draw: () => drawPerson(ctx, hp.x, hp.y, '#d9a632', '#e0c070', Math.PI, g.time * 2, true) });
    }
    if (g.boss && g.boss.alpha > 0) {
      const b = g.boss;
      objs.push({ y: b.y + 30, draw: () => drawDragon(ctx, b, g.time) });
    }
    for (const f of this.friends) {
      const v = f.view;
      objs.push({ y: v.y, draw: () => {
        drawBlocky(ctx, v.x, v.y, 38, lookOf(f.char), { look: Math.cos(v.face), back: Math.sin(v.face) < -0.6, walk: stride(g.time * 12, !!v.mov, Math.cos(v.face)), arms: v.sw ? 1 : 0 });
        nameTag(ctx, f, v.x, v.y - 46, 11);
      } });
    }
    objs.sort((a, b) => a.y - b.y);
    for (const o of objs) o.draw();

    // projectiles
    for (const pr of g.projs) {
      if (pr.kind === 'arrow') {
        const a = Math.atan2(pr.vy, pr.vx);
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(a);
        ctx.strokeStyle = pr.from === 'player' ? '#f4e6c0' : '#2a1020';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.fillStyle = pr.from === 'player' ? '#cfd8e0' : '#c02030';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(4, -3);
        ctx.lineTo(4, 3);
        ctx.fill();
        ctx.restore();
      } else if (pr.kind === 'spit') {
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.beginPath();
        ctx.ellipse(pr.x, pr.y + 18, 7, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4a1060';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y - Math.sin(Math.min(1, pr.life / 0.8) * Math.PI) * 40, pr.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'fire') {
        const gr = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, pr.r + 4);
        gr.addColorStop(0, '#ffd0ff');
        gr.addColorStop(0.4, '#c030ff');
        gr.addColorStop(1, 'rgba(120,0,40,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r + 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // forming cutscene: flying trees and the gloom mass
    if (cut && cut.kind === 'forming') drawForming(ctx, g, cut);
    if (g.gloomCloud) drawGloomBall(ctx, g.gloomCloud.x, g.gloomCloud.y, g.gloomCloud.r, g.gloomCloud.a, g.time);
    if (g.tossed) drawFlyingSword(ctx, g.tossed.x, g.tossed.y, g.time * 14);
    if (cut && cut.kind === 'forming' && cut.knock && cut.t > 29.7 && cut.t < 31.1) {
      const f = cut.t - 29.7;
      drawFlyingSword(ctx, p.x + f * 340, p.y - 30 - f * 260 + f * f * 60, f * 16);
    }

    // particles
    for (const pt of g.parts) {
      const a = Math.max(0, pt.life / pt.max);
      ctx.globalAlpha = pt.gloom ? a * 0.75 : a;
      ctx.fillStyle = pt.color;
      if (pt.gloom) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1.2 - a * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // gloomy tint near the center once the gloom has risen
    if (g.flags.gloomRisen || g.bossActive) {
      const d = Math.hypot(g.cam.x - CENTER_X, g.cam.y - CENTER_Y);
      const a = Math.max(0, 1 - d / 1800) * 0.35;
      if (a > 0.01) {
        const gr = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
        gr.addColorStop(0, 'rgba(40,0,60,0)');
        gr.addColorStop(1, `rgba(40,0,60,${a * 2})`);
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, w, h);
      }
    }
    if (g.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, g.flash * 1.6)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (cut && cut.kind === 'forming' && cut.t >= 13 && cut.t < 14) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
    }
    if (cut && cut.kind === 'faint') {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, cut.t / 1.5)})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (bare) return;
    if (cut) this.cutUI(cut, touch);
    else {
      this.hud(touch);
      if (g.showMap) this.bigMap();
    }
  }

  private drawPlayer() {
    const g = this.g;
    const p = g.player;
    const ctx = this.ctx;
    if (p.invT > 0 && Math.floor(p.invT * 12) % 2 === 0 && !g.cut) return;
    const sw = g.weapon(p.sword);
    const bow = g.weapon(p.bow);
    const cut = g.cut;
    let raise = false;
    let master = !!sw?.master && (sw.weakUntil ?? 0) <= g.time;
    let showSword: Weapon | null = sw;
    if (cut && cut.kind === 'sword') {
      showSword = null;
      if (cut.t > cut.drainEnd + 0.6) {
        raise = true;
        master = true;
        showSword = { id: 0, kind: 'sword', dmg: 0, dur: 1, maxDur: 1, master: true };
      }
    }
    if (cut && cut.kind === 'forming' && cut.knock && cut.t > 28.5 && cut.t < 29.7) raise = true;
    drawPerson(ctx, p.x, p.y, '#2f8f83', '#5a3418', p.face, p.walkT, p.moving, true);
    if (g.flags.armor) {
      // Champion's Armor: a silver chest plate with gold trim
      ctx.fillStyle = '#c8d0dc';
      roundRect(ctx, p.x - 7.5, p.y - 21, 15, 11, 3);
      ctx.fill();
      ctx.fillStyle = '#e0b04a';
      ctx.fillRect(p.x - 7.5, p.y - 12, 15, 2);
      ctx.fillRect(p.x - 1, p.y - 21, 2, 9);
      ctx.fillStyle = '#9aa4b4';
      ctx.beginPath();
      ctx.arc(p.x - 8, p.y - 19, 3.5, 0, Math.PI * 2);
      ctx.arc(p.x + 8, p.y - 19, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // weapon
    ctx.save();
    ctx.translate(p.x, p.y - 18);
    if (p.drawT > 0 && bow) {
      const pull = Math.min(1, p.drawT / 0.8);
      ctx.rotate(p.face);
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(8, 0, 14, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = '#eee';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(8 + Math.cos(-1.2) * 14, Math.sin(-1.2) * 14);
      ctx.lineTo(8 - pull * 10, 0);
      ctx.lineTo(8 + Math.cos(1.2) * 14, Math.sin(1.2) * 14);
      ctx.stroke();
      ctx.strokeStyle = '#f4e6c0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8 - pull * 10, 0);
      ctx.lineTo(24 - pull * 10, 0);
      ctx.stroke();
    } else if (showSword || !sw) {
      let a: number;
      if (raise) a = -Math.PI / 2;
      else if (p.swingT > 0) a = p.face - 1.3 + (1 - p.swingT / 0.22) * 2.6;
      else a = p.face + 0.9;
      ctx.rotate(a);
      if (showSword) drawSwordShape(ctx, showSword.master ? (master ? 'master' : 'dull') : showSword.rusty ? 'rusty' : 'steel', showSword.dmg);
      else {
        ctx.fillStyle = '#f1c9a0';
        ctx.beginPath();
        ctx.arc(10, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (p.swingT > 0) {
        ctx.strokeStyle = master ? 'rgba(220,240,255,.8)' : 'rgba(255,255,255,.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 34, -0.4, 0.1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---------- HUD ----------
  private hud(touch: boolean) {
    const g = this.g;
    const ctx = this.ctx;
    const p = g.player;
    const { w, h } = this;
    const s = Math.max(0.75, Math.min(1.2, w / 900));
    ctx.save();
    ctx.scale(s, s);
    const W2 = w / s, H2 = h / s;
    // hearts
    const per = 10;
    for (let i = 0; i < p.maxHearts; i++) {
      const fill = Math.max(0, Math.min(4, p.hp - i * 4));
      drawHeart(ctx, 22 + (i % per) * 26, 22 + Math.floor(i / per) * 24, 11, fill);
    }
    let y = 30 + Math.ceil(p.maxHearts / per) * 24;
    // weapons
    const sw = g.weapon(p.sword);
    const bow = g.weapon(p.bow);
    const box = (label: string, sub: string, durF: number, col: string, yy: number) => {
      ctx.fillStyle = 'rgba(15,10,25,.65)';
      roundRect(ctx, 10, yy, 210, 40, 8);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, 20, yy + 17);
      ctx.fillStyle = '#d8cce8';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(sub, 20, yy + 32);
      if (durF >= 0) {
        ctx.fillStyle = '#332844';
        ctx.fillRect(150, yy + 26, 60, 6);
        ctx.fillStyle = durF > 0.3 ? '#7fd36a' : '#ff6a5a';
        ctx.fillRect(150, yy + 26, 60 * durF, 6);
      }
    };
    if (sw) {
      const weak = sw.master && (sw.weakUntil ?? 0) > g.time;
      box(`⚔ ${weaponName(sw)}`, weak ? `no power for ${Math.ceil((sw.weakUntil! - g.time) / 60)} min` : `${g.swordDmg(sw)} damage`, sw.dur / sw.maxDur, sw.master ? '#e8f4ff' : '#ffe9b0', y);
    } else box('⚔ Fists', '1 damage', -1, '#ffe9b0', y);
    y += 46;
    if (bow) box(`🏹 ${weaponName(bow)}`, `${bow.dmg} damage · ${p.arrows} arrows`, bow.dur / bow.maxDur, '#ffe9b0', y);
    else box('🏹 No bow', `${p.arrows} arrows`, -1, '#9a8ab0', y);
    y += 46;
    ctx.fillStyle = 'rgba(15,10,25,.65)';
    roundRect(ctx, 10, y, 210, 26, 8);
    ctx.fill();
    ctx.fillStyle = p.apples ? '#ffd0c8' : '#9a8ab0';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`🍎 ${p.apples} apple${p.apples === 1 ? '' : 's'}${p.apples ? (touch ? ' · tap 🍎 to eat' : ' · H to eat') : ''}`, 20, y + 17);
    y += 38;
    // quest tracker
    const active = QUESTS.filter((q) => g.quests[q.id].s === 'active' || g.quests[q.id].s === 'ready');
    ctx.font = 'bold 13px system-ui, sans-serif';
    for (const q of active.slice(0, 5)) {
      const st = g.quests[q.id];
      const txt = st.s === 'ready' ? `✓ ${q.title}: go back to ${q.giver}` : `• ${q.title}${q.count ? ` (${st.p}/${q.count})` : ''}`;
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillText(txt, 13, y + 1);
      ctx.fillStyle = st.s === 'ready' ? '#9dffb0' : '#fff4c0';
      ctx.fillText(txt, 12, y);
      y += 18;
    }
    const next = g.nextStop();
    if (next) {
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillText(`➤ ${next.text}`, 13, y + 1);
      ctx.fillStyle = '#ffd84a';
      ctx.fillText(`➤ ${next.text}`, 12, y);
      y += 18;
    }
    if (g.flags.mazeRisen && !g.flags.mazeDone) {
      ctx.fillStyle = '#e0b0ff';
      ctx.fillText('• Get through the maze south of the colosseum', 12, y);
    } else if (g.flags.gloomRisen && !g.bossActive) {
      ctx.fillStyle = '#e0b0ff';
      ctx.fillText('• Go to the colosseum at the center', 12, y);
    }

    // minimap
    const mm = touch ? 110 : 150;
    const mx = W2 - mm - 12, my = touch ? 84 : 12;
    ctx.fillStyle = 'rgba(15,10,25,.7)';
    roundRect(ctx, mx - 4, my - 4, mm + 8, mm + 8, 10);
    ctx.fill();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.map, mx, my, mm, mm);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    const px = mx + (p.x / (W * T)) * mm, py = my + (p.y / (H * T)) * mm;
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (next) { // the next place blinks on the map
      const nx = mx + (next.x / (W * T)) * mm, ny = my + (next.y / (H * T)) * mm;
      ctx.beginPath();
      ctx.arc(nx, ny, 5 + Math.sin(performance.now() / 200) * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd84a';
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffb0b0';
    ctx.fillText(`Knight weapons: 1-${tierMax(g.tier)}`, mx + mm, my + mm + 18);
    ctx.fillStyle = '#d8cce8';
    ctx.fillText(`Quests: ${g.questsDone()}/10 · M = map`, mx + mm, my + mm + 33);

    // boss bar
    if (g.boss && g.bossActive) {
      const b = g.boss;
      const bw = Math.min(500, W2 - 40);
      const bx = (W2 - bw) / 2, by = H2 - (touch ? 230 : 50);
      ctx.fillStyle = 'rgba(10,0,15,.75)';
      roundRect(ctx, bx - 6, by - 22, bw + 12, 40, 8);
      ctx.fill();
      ctx.fillStyle = '#3a0a20';
      ctx.fillRect(bx, by, bw, 10);
      ctx.fillStyle = b.phase === 1 ? '#c02a5a' : '#9a2aff';
      ctx.fillRect(bx, by, bw * (b.hp / b.maxHp), 10);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd0e0';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(b.phase === 1 ? 'GLOOM DRAGON' : 'GLOOM DRAGON (double health)', W2 / 2, by - 6);
    }

    // the dragon talking
    if (g.bossLine) {
      ctx.textAlign = 'center';
      ctx.font = `900 ${Math.min(30, W2 / 22)}px system-ui, sans-serif`;
      const ty = touch ? 190 : 120;
      ctx.globalAlpha = Math.min(1, g.bossLine.t * 2);
      ctx.fillStyle = '#12001a';
      ctx.fillText(`"${g.bossLine.text}"`, W2 / 2 + 2, ty + 2);
      ctx.fillStyle = '#d070ff';
      ctx.fillText(`"${g.bossLine.text}"`, W2 / 2, ty);
      ctx.globalAlpha = 1;
    }
    // banners
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px system-ui, sans-serif';
    let byy = H2 - (touch ? 250 : 130) - (g.boss && g.bossActive ? 40 : 0) - (g.banners.length - 1) * 32;
    for (const b of g.banners) {
      ctx.globalAlpha = Math.min(1, b.t);
      const tw = Math.min(W2 - 30, ctx.measureText(b.text).width + 24);
      ctx.fillStyle = 'rgba(15,8,25,.75)';
      roundRect(ctx, W2 / 2 - tw / 2, byy - 18, tw, 26, 8);
      ctx.fill();
      ctx.fillStyle = b.color;
      fitText(ctx, b.text, W2 / 2, byy, W2 - 44);
      byy += 32;
    }
    ctx.globalAlpha = 1;
    // hint
    if (g.hint && !g.dialog) {
      const txt = touch ? g.hint.replace(/\b([EV]):/g, 'Tap $1 to') : g.hint;
      ctx.font = 'bold 15px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width + 24;
      const hy = H2 - (touch ? 200 : 90);
      ctx.fillStyle = 'rgba(15,8,25,.75)';
      roundRect(ctx, W2 / 2 - tw / 2, hy - 18, tw, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(txt, W2 / 2, hy);
    }
    ctx.restore();
  }

  private bigMap() {
    const g = this.g;
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.fillStyle = 'rgba(5,10,20,.8)';
    ctx.fillRect(0, 0, w, h);
    const size = Math.min(w - 30, h - 80);
    const mx = (w - size) / 2, my = (h - size) / 2 + 10;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.map, mx, my, size, size);
    const sc = size / (W * T);
    const at = (x: number, y: number) => [mx + x * sc, my + y * sc];
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.max(10, size / 60)}px system-ui, sans-serif`;
    const label = (txt: string, x: number, y: number, col: string) => {
      ctx.fillStyle = 'rgba(0,0,0,.7)';
      ctx.fillText(txt, x + 1, y + 1);
      ctx.fillStyle = col;
      ctx.fillText(txt, x, y);
    };
    for (const pl of g.world.places) {
      const [x, y] = at(pl.tx * T + 16, pl.ty * T + 16);
      if (pl.kind === 'village') {
        ctx.fillStyle = '#ffe9b0';
        ctx.fillRect(x - 6, y - 4, 12, 9);
        ctx.fillStyle = '#b5483a';
        ctx.beginPath();
        ctx.moveTo(x - 8, y - 4);
        ctx.lineTo(x, y - 11);
        ctx.lineTo(x + 8, y - 4);
        ctx.fill();
        label(pl.name, x, y + 20, '#fff4c0');
      } else if (pl.kind === 'camp') {
        ctx.fillStyle = '#ffb030';
        ctx.beginPath();
        ctx.moveTo(x - 7, y + 5);
        ctx.lineTo(x, y - 7);
        ctx.lineTo(x + 7, y + 5);
        ctx.fill();
        label(pl.name, x, y + 19, '#ffd9a0');
      } else if (pl.kind === 'dk') {
        ctx.strokeStyle = '#ff4a4a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 6);
        ctx.lineTo(x + 6, y + 6);
        ctx.moveTo(x + 6, y - 6);
        ctx.lineTo(x - 6, y + 6);
        ctx.stroke();
        label(pl.name, x, y + 19, '#ff9a9a');
      } else if (pl.kind === 'beacon') {
        ctx.fillStyle = g.beacons.has(pl.id) ? '#ffb030' : '#777';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pl.kind === 'crash') label('⛵ ' + pl.name, x, y + 4, '#cfe8ff');
      else if (pl.id === 'lighthouse') label('🗼 ' + pl.name, x, y + 4, '#e8e0d0');
      else if (pl.id === 'glimmer') label('Glimmer Woods', x, y, '#b0ffd0');
    }
    {
      const [x, y] = at(CENTER_X, CENTER_Y);
      ctx.strokeStyle = g.flags.gloomRisen ? '#c050ff' : '#e8e0d0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, (ARENA_OUT * T) * sc, 0, Math.PI * 2);
      ctx.stroke();
      label('Colosseum', x, y + 4, g.flags.gloomRisen ? '#e0b0ff' : '#fff');
    }
    // quest markers
    const pulse = 6 + Math.sin(performance.now() / 200) * 2;
    const mark = (wx: number, wy: number, col: string) => {
      const [x, y] = at(wx, wy);
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, pulse + 4, 0, Math.PI * 2);
      ctx.stroke();
    };
    for (const n of g.npcs) {
      if (!n.quest) continue;
      const st = g.quests[n.quest.id].s;
      if (st === 'avail' || st === 'ready') {
        const [x, y] = at(n.x, n.y);
        label(st === 'avail' ? '!' : '✓', x + 10, y - 6, st === 'avail' ? '#ffe27a' : '#9dffb0');
      }
    }
    for (const q of QUESTS) {
      if (g.quests[q.id].s !== 'active') continue;
      if (q.target) {
        if (q.id === 'gears') {
          const f = g.npcs.find((n) => n.name === 'Fenwick')!;
          mark(f.x, f.y, '#ffe27a');
        } else {
          const pl = g.world.place(q.target);
          mark(pl.tx * T + 16, pl.ty * T + 16, '#ffe27a');
        }
      }
      if (q.kind === 'beacons') for (const pl of g.world.places) if (pl.kind === 'beacon' && !g.beacons.has(pl.id)) mark(pl.tx * T + 16, pl.ty * T + 16, '#ffe27a');
    }
    if (g.flags.mazeRisen && !g.flags.mazeDone) {
      const st = mazeSpots('S')[0];
      mark(st.x, st.y, '#d050ff');
      const [lx, ly] = at((MAZE_X0 - 3) * T, (MAZE_Y0 + MAZE_H / 2) * T);
      label('Maze', lx, ly, '#e0b0ff');
    } else if (g.flags.gloomRisen) mark(CENTER_X, CENTER_Y, '#d050ff');
    // player
    const [px, py] = at(g.player.x, g.player.y);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(g.player.face);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#fff4c0';
    ctx.fillText('Map of the island', w / 2, my - 12);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#c8b8e0';
    ctx.fillText('! = new quest · ✓ = quest ready to hand in · gold rings = where to go' + (matchMedia('(pointer: coarse)').matches ? ' · tap 🗺️ to close' : ' · press M to close'), w / 2, Math.min(h - 8, my + size + 20));
  }

  private cutUI(cut: Cut, touch: boolean) {
    const ctx = this.ctx;
    const { w, h } = this;
    const full = cut.kind === 'intro' || (cut.kind === 'finale' && cut.t >= 11.5);
    if (!full && cut.kind !== 'faint') {
      ctx.fillStyle = '#000';
      const bar = Math.min(h * 0.09, 70);
      ctx.fillRect(0, 0, w, bar);
      ctx.fillRect(0, h - bar, w, bar);
    }
    const text = caption(cut);
    if (text) {
      ctx.textAlign = 'center';
      const fs = Math.max(16, Math.min(28, w / 32));
      ctx.font = `800 ${fs}px system-ui, sans-serif`;
      const lines = wrap(ctx, text, Math.min(w - 40, 780));
      let y = h - Math.min(h * 0.09, 70) - 20 - (lines.length - 1) * (fs + 6);
      for (const l of lines) {
        ctx.fillStyle = 'rgba(0,0,0,.8)';
        ctx.fillText(l, w / 2 + 2, y + 2);
        ctx.fillStyle = '#f6eaff';
        ctx.fillText(l, w / 2, y);
        y += fs + 6;
      }
    }
    if (cut.kind === 'finale' && cut.t >= 21) {
      const a = Math.min(1, (cut.t - 21) / 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = `900 ${Math.min(110, w / 7)}px system-ui, sans-serif`;
      ctx.fillStyle = '#5a2a0a';
      ctx.fillText('YOU WIN', w / 2 + 4, h * 0.4 + 4);
      ctx.fillStyle = '#ffe9a0';
      ctx.fillText('YOU WIN', w / 2, h * 0.4);
      ctx.globalAlpha = 1;
    }
    if (cut.kind !== 'faint') {
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.fillText(touch ? 'Tap to skip · ⏸ menu' : 'Space: skip · Esc: menu', w - 14, 22);
    }
  }
}

// ---------- captions ----------
function caption(c: Cut): string {
  const t = c.t;
  const pick = (list: [number, number, string][]) => list.find(([a, b]) => t >= a && t < b)?.[2] ?? '';
  switch (c.kind) {
    case 'intro':
      return pick([
        [0.5, 6, 'You are sailing your little ship across the open sea…'],
        [6, 11, 'A huge storm hits! Through the rain you can see an island…'],
        [11, 14, 'CRASH!'],
        [14, 19, 'Your ship is wrecked. To rebuild it you need the Power Ore, a rare ore that nobody knows how to get.'],
        [19, 24, 'But luckily there are camps and villages on this island, with people who need help…'],
      ]);
    case 'rise':
      return pick([
        [0, 2.5, 'The ground begins to shake…'],
        [2.5, 5.5, 'Gloomy dark stuff comes out of the ground at the center of the island!'],
        [5.5, 9, 'And it keeps coming…'],
      ]);
    case 'sword':
      return t < c.drainEnd + 0.6 ? 'The sword tests you… it drains your hearts, a quarter at a time!' : 'You pull the Master Sword from the stone! Its blade glows white.';
    case 'forming':
      return pick([
        [0, 3, 'The gloom bursts out of the ground, really fast!'],
        [3, 13, 'It rips up the trees and pulls them to the center… it is forming something!'],
        [14, 15.5, 'A GLOOM DRAGON!'],
        [15.5, 18.5, 'Gloom Dragon: "You should have never come here!"'],
        [18.5, 21.5, 'Gloom Dragon: "Everyone is trapped... permanently!!"'],
        [21.5, 24, 'Gloom Dragon: "And none is leaving..."'],
        [24, 25, '(ROAR!)'],
        [25, 27.5, 'Gloom Dragon: "This is your end!"'],
        [27.5, 28.5, '(BIG ROAR!)'],
        [28.5, 29.7, 'You pull out the Master Sword…'],
        [29.7, 31.5, '…but the dragon knocks it away!'],
      ]);
    case 'toss':
      return pick([
        [0, 2, 'The dragon breaks apart into gloom…'],
        [2, 4.5, '…and the gloom comes right at you!'],
        [4.5, 5.8, 'Pip: "CATCH!"'],
        [5.8, 8.5, 'The gloom forms the dragon again, with double health!'],
      ]);
    case 'finale':
      return pick([
        [0, 2, 'The dragon breaks apart again…'],
        [2, 3.5, '…and the gloom comes at you one last time!'],
        [3.5, 6, 'You strike the gloom with the Master Sword!'],
        [6, 8, 'The gloom slowly disappears…'],
        [8, 11.5, 'It dropped the Power Ore! You pick it up.'],
        [11.5, 15.5, 'You put the Power Ore in your ship and fix it up…'],
        [15.5, 21, '…and sail away into the sunset.'],
      ]);
    case 'faint':
      return 'You were knocked out…';
    case 'maze':
      return pick([
        [0, 3, 'The ground rumbles near the colosseum…'],
        [3, 7, 'A maze rises out of the ground! Find your way to the middle of it.'],
      ]);
  }
}

// ---------- shapes ----------
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const wd of words) {
    const t = cur ? cur + ' ' + wd : wd;
    if (ctx.measureText(t).width > max && cur) {
      lines.push(cur);
      cur = wd;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number) {
  ctx.fillText(text, x, y, max);
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fill: number) {
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.3, y, x - s * 0.8, y - s * 1, x, y - s * 0.35);
    ctx.bezierCurveTo(x + s * 0.8, y - s * 1, x + s * 1.3, y, x, y + s * 0.9);
    ctx.closePath();
  };
  path();
  ctx.fillStyle = '#3a1420';
  ctx.fill();
  if (fill > 0) {
    ctx.save();
    path();
    ctx.clip();
    ctx.fillStyle = '#ff4a6a';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, s * 2, -Math.PI / 2, -Math.PI / 2 + (fill / 4) * Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  path();
  ctx.strokeStyle = '#1a0810';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawSwordShape(ctx: CanvasRenderingContext2D, style: 'master' | 'dull' | 'rusty' | 'steel', dmg: number) {
  const len = style === 'master' ? 30 : 22 + Math.min(10, dmg / 4);
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(2, -2, 7, 4);
  ctx.fillStyle = style === 'master' ? '#4a7ad9' : '#7a6a50';
  ctx.fillRect(8, -6, 3, 12);
  const blade = style === 'master' ? '#ffffff' : style === 'dull' ? '#a8b4c0' : style === 'rusty' ? '#a8683a' : dmg > 24 ? '#ff7a4a' : dmg > 12 ? '#c8a0ff' : '#d0d8e0';
  if (style === 'master') {
    ctx.shadowColor = '#bfe8ff';
    ctx.shadowBlur = 14;
  }
  ctx.fillStyle = blade;
  ctx.beginPath();
  ctx.moveTo(11, -3);
  ctx.lineTo(11 + len, -1.5);
  ctx.lineTo(14 + len, 0);
  ctx.lineTo(11 + len, 1.5);
  ctx.lineTo(11, 3);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  if (style === 'rusty') {
    ctx.fillStyle = '#6a3a1a';
    ctx.fillRect(16, -2, 3, 2);
    ctx.fillRect(24, 0, 4, 2);
  }
}

function drawFlyingSword(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.translate(-20, 0);
  drawSwordShape(ctx, 'master', 20);
  ctx.restore();
}

export function drawPerson(ctx: CanvasRenderingContext2D, x: number, y: number, body: string, hair: string, face: number, walkT: number, moving: boolean, hero = false) {
  const left = Math.cos(face) < 0;
  drawBlocky(ctx, x, y, 38, { skin: '#f1c9a0', hair, shirt: body, pants: '#3a3048', shoes: '#5a3418' }, { look: Math.cos(face), back: Math.sin(face) < -0.6, walk: stride(walkT * 12, moving, Math.cos(face)) });
  if (hero) { // the red scarf
    ctx.fillStyle = '#d9483a';
    ctx.fillRect(x - 7, y - 24, 14, 3);
    ctx.fillRect(x + (left ? 3 : -6), y - 22, 3, 7 + (moving ? Math.sin(walkT * 12) : 0));
  }
}

function drawNpc(ctx: CanvasRenderingContext2D, n: Npc, g: Game) {
  const p = g.player;
  const face = Math.atan2(p.y - n.y, p.x - n.x);
  const near = Math.hypot(p.x - n.x, p.y - n.y) < 160;
  drawPerson(ctx, n.x, n.y, n.color, n.hair, near ? face : Math.PI / 2, g.time * 0.5 + n.x, false);
  ctx.textAlign = 'center';
  if (near) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillText(n.name, n.x + 1, n.y - 42);
    ctx.fillStyle = '#fff';
    ctx.fillText(n.name, n.x, n.y - 43);
  }
  let mark = '';
  let col = '';
  if (n.quest) {
    const st = g.quests[n.quest.id].s;
    if (st === 'avail') [mark, col] = ['!', '#ffd23f'];
    else if (st === 'ready') [mark, col] = ['✓', '#5fe07a'];
    else if (st === 'active') [mark, col] = ['…', '#bbb'];
  } else if (n.name === 'Fenwick' && g.quests.gears.s === 'active') [mark, col] = ['!', '#ffd23f'];
  if (mark) {
    const yy = n.y - (near ? 62 : 50) + Math.sin(g.time * 4) * 2;
    ctx.fillStyle = 'rgba(20,10,30,.8)';
    ctx.beginPath();
    ctx.arc(n.x, yy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(mark, n.x, yy + 5);
  }
}

function drawKnight(ctx: CanvasRenderingContext2D, k: Knight, time: number) {
  const s = k.captain ? 1.45 : k.weak ? 0.8 : 1;
  ctx.save();
  ctx.translate(k.x, k.y);
  ctx.scale(s, s);
  const bob = Math.sin(k.walkT * 10);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // gloomy wisps
  for (let i = 0; i < 3; i++) {
    const a = time * 1.5 + i * 2.1 + k.id;
    ctx.fillStyle = 'rgba(80,20,110,.35)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 9, -14 + Math.sin(a * 1.3) * 6 - ((time * 20 + i * 10) % 20), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#16101c';
  ctx.fillRect(-6, -9 + Math.max(0, bob) * 2, 5, 9);
  ctx.fillRect(1, -9 + Math.max(0, -bob) * 2, 5, 9);
  // body
  ctx.fillStyle = '#2a1d33';
  roundRect(ctx, -9, -24, 18, 16, 5);
  ctx.fill();
  ctx.fillStyle = '#4a2a5a';
  ctx.fillRect(-9, -14, 18, 2);
  ctx.fillStyle = k.captain ? '#d9a632' : '#6a1a28';
  ctx.fillRect(-2, -23, 4, 8);
  // dragon helmet (red and black)
  const left = Math.cos(k.face) < 0;
  const dir = left ? -1 : 1;
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.moveTo(-7, -38);
  ctx.quadraticCurveTo(-14, -48, -9, -54);
  ctx.quadraticCurveTo(-9, -46, -3, -41);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(7, -38);
  ctx.quadraticCurveTo(14, -48, 9, -54);
  ctx.quadraticCurveTo(9, -46, 3, -41);
  ctx.fill();
  ctx.fillStyle = k.weak ? '#5a1a7a' : '#9a1424';
  ctx.beginPath();
  ctx.arc(0, -32, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#141014';
  ctx.fillRect(-9, -33, 18, 3);
  ctx.fillRect(-1.5, -41, 3, 9);
  // snout
  ctx.fillStyle = '#7a0f1c';
  ctx.beginPath();
  ctx.moveTo(dir * 5, -34);
  ctx.lineTo(dir * 15, -30);
  ctx.lineTo(dir * 5, -26);
  ctx.fill();
  ctx.fillStyle = '#ffe0e0';
  ctx.fillRect(dir * 9 - 1, -28, 2, 2);
  // glowing eyes
  ctx.fillStyle = '#ffb030';
  ctx.shadowColor = '#ff6a00';
  ctx.shadowBlur = 6;
  ctx.fillRect(dir * 2 - 3, -32, 2.5, 2);
  ctx.fillRect(dir * 2 + 1.5, -32, 2.5, 2);
  ctx.shadowBlur = 0;
  // weapon
  ctx.save();
  ctx.translate(dir * 8, -18);
  if (k.weapon.kind === 'sword') {
    ctx.rotate(k.windup > 0 ? -Math.PI / 2 - dir * 0.3 : k.face + (k.atkCd > 0.7 ? 0.2 : 0.8));
    ctx.fillStyle = '#3a2a2a';
    ctx.fillRect(0, -2, 6, 4);
    ctx.fillStyle = k.weapon.dmg > 24 ? '#ff7a4a' : k.weapon.dmg > 12 ? '#c8a0ff' : '#9aa4b0';
    ctx.beginPath();
    ctx.moveTo(6, -2.5);
    ctx.lineTo(28, -1);
    ctx.lineTo(31, 0);
    ctx.lineTo(28, 1);
    ctx.lineTo(6, 2.5);
    ctx.fill();
  } else {
    ctx.rotate(k.face);
    ctx.strokeStyle = '#3a2210';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(2, 0, 13, -1.2, 1.2);
    ctx.stroke();
    ctx.strokeStyle = '#ccc';
    ctx.lineWidth = 1;
    const pull = k.windup > 0 ? (0.6 - k.windup) * 14 : 0;
    ctx.beginPath();
    ctx.moveTo(2 + Math.cos(-1.2) * 13, Math.sin(-1.2) * 13);
    ctx.lineTo(2 - pull, 0);
    ctx.lineTo(2 + Math.cos(1.2) * 13, Math.sin(1.2) * 13);
    ctx.stroke();
  }
  ctx.restore();
  if (k.hitT > 0) {
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, -24, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // health bar
  if (k.hp < k.maxHp) {
    ctx.fillStyle = '#300';
    ctx.fillRect(k.x - 14, k.y - 62 * s + 8, 28, 4);
    ctx.fillStyle = '#ff4a4a';
    ctx.fillRect(k.x - 14, k.y - 62 * s + 8, 28 * Math.max(0, k.hp / k.maxHp), 4);
  }
  // ? and !
  const my = k.y - 64 * s;
  ctx.textAlign = 'center';
  if (k.state === 'suspect') {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(k.x, my, 11, -Math.PI / 2, -Math.PI / 2 + (k.sus / 3) * Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('?', k.x, my + 6);
  } else if (k.state === 'chase' || k.windup > 0) {
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillStyle = '#300';
    ctx.fillText('!', k.x + 1, my + 8);
    ctx.fillStyle = '#ff2a2a';
    ctx.fillText('!', k.x, my + 7);
  } else if (k.state === 'search') {
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#ffb0b0';
    ctx.fillText('?', k.x, my + 6);
  }
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, kind: number, v: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4424';
  ctx.fillRect(-3, -14, 6, 14);
  if (kind === 1) {
    const c = v > 0.5 ? '#2a6a3a' : '#2f7442';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 2 ? '#3a8a4a' : c;
      ctx.beginPath();
      ctx.moveTo(-18 + i * 4, -10 - i * 14);
      ctx.lineTo(0, -34 - i * 14);
      ctx.lineTo(18 - i * 4, -10 - i * 14);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = v > 0.5 ? '#3f8a3a' : '#4a9640';
    ctx.beginPath();
    ctx.arc(-9, -24, 12, 0, Math.PI * 2);
    ctx.arc(9, -24, 12, 0, Math.PI * 2);
    ctx.arc(0, -36, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.beginPath();
    ctx.arc(-4, -40, 6, 0, Math.PI * 2);
    ctx.fill();
    if (v > 0.85) {
      ctx.fillStyle = '#e0302a';
      ctx.beginPath();
      ctx.arc(6, -28, 2.5, 0, Math.PI * 2);
      ctx.arc(-8, -22, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, col: string, time: number) {
  const f = Math.sin(time * 12 + x) * 2;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x - 8 * s, y);
  ctx.quadraticCurveTo(x - 6 * s, y - 14 * s, x + f * s * 0.4, y - (22 + f) * s);
  ctx.quadraticCurveTo(x + 6 * s, y - 14 * s, x + 8 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = col === '#b84aff' ? '#f0c0ff' : '#ffe27a';
  ctx.beginPath();
  ctx.moveTo(x - 4 * s, y);
  ctx.quadraticCurveTo(x, y - (12 + f) * s, x + 4 * s, y);
  ctx.fill();
}

function drawBox(ctx: CanvasRenderingContext2D, b: Box, g: Game) {
  const t = g.time;
  const cx = b.x + b.w / 2;
  switch (b.kind) {
    case 'hut': {
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      ctx.fillRect(b.x + 4, b.y + b.h - 6, b.w, 10);
      ctx.fillStyle = '#e8d5b7';
      ctx.fillRect(b.x + 6, b.y + 10, b.w - 12, b.h - 10);
      ctx.fillStyle = '#5a3418';
      ctx.fillRect(cx - 9, b.y + b.h - 26, 18, 26);
      ctx.fillStyle = '#9ad0ff';
      ctx.fillRect(b.x + 14, b.y + b.h - 30, 14, 12);
      ctx.fillRect(b.x + b.w - 28, b.y + b.h - 30, 14, 12);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(b.x - 4, b.y + 22);
      ctx.lineTo(b.x + 18, b.y - 22);
      ctx.lineTo(b.x + b.w - 18, b.y - 22);
      ctx.lineTo(b.x + b.w + 4, b.y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(b.x + i * 6, b.y + 22 - i * 11);
        ctx.lineTo(b.x + b.w - i * 6, b.y + 22 - i * 11);
        ctx.stroke();
      }
      break;
    }
    case 'tent':
    case 'dktent': {
      const dk = b.kind === 'dktent';
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(b.x, b.y + b.h - 6, b.w, 8);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + b.h);
      ctx.lineTo(cx, b.y - 20);
      ctx.lineTo(b.x + b.w, b.y + b.h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = dk ? '#0a0608' : 'rgba(0,0,0,.35)';
      ctx.beginPath();
      ctx.moveTo(cx - 12, b.y + b.h);
      ctx.lineTo(cx, b.y + b.h - 34);
      ctx.lineTo(cx + 12, b.y + b.h);
      ctx.fill();
      if (dk) {
        ctx.fillStyle = '#111';
        for (const sx of [-0.3, 0, 0.3]) {
          ctx.beginPath();
          ctx.moveTo(cx + sx * b.w - 4, b.y + (sx === 0 ? -16 : 4));
          ctx.lineTo(cx + sx * b.w, b.y + (sx === 0 ? -32 : -10));
          ctx.lineTo(cx + sx * b.w + 4, b.y + (sx === 0 ? -16 : 4));
          ctx.fill();
        }
      }
      break;
    }
    case 'fire': {
      ctx.fillStyle = '#6a6460';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 12, b.y + 20 + Math.sin(a) * 7, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      drawFlame(ctx, cx, b.y + 22, 1, b.color, t);
      break;
    }
    case 'banner': {
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(b.x + 4, b.y - 50, 4, 60);
      ctx.fillStyle = b.color;
      const wv = Math.sin(t * 3) * 3;
      ctx.beginPath();
      ctx.moveTo(b.x + 8, b.y - 50);
      ctx.lineTo(b.x + 36, b.y - 48 + wv);
      ctx.lineTo(b.x + 36, b.y - 24 + wv);
      ctx.lineTo(b.x + 8, b.y - 26);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(b.x + 22, b.y - 37 + wv / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cage': {
      const q = QUESTS.find((qq) => qq.kind === 'rescue' && qq.target === b.place);
      const st = q ? g.quests[q.id].s : 'avail';
      const captive = q && st === 'active';
      const open = g.cageOpen.has(b.place);
      if (captive) drawPerson(ctx, cx, b.y + b.h - 8, '#e0a43a', '#3b2414', Math.PI / 2, t, false);
      ctx.strokeStyle = '#4a4440';
      ctx.lineWidth = 3;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      for (let i = 1; i < 6; i++) {
        if (open && i >= 2 && i <= 3) continue;
        ctx.beginPath();
        ctx.moveTo(b.x + (i * b.w) / 6, b.y);
        ctx.lineTo(b.x + (i * b.w) / 6, b.y + b.h);
        ctx.stroke();
      }
      if (captive && !open) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Help!', cx, b.y - 8 + Math.sin(t * 5) * 2);
      }
      break;
    }
    case 'beacon': {
      ctx.fillStyle = '#7a746c';
      ctx.fillRect(b.x + 4, b.y + 10, b.w - 8, b.h - 10);
      ctx.fillStyle = '#5a544c';
      ctx.fillRect(b.x, b.y + 4, b.w, 8);
      if (g.beacons.has(b.place)) drawFlame(ctx, cx, b.y + 6, 1.8, '#ff8a20', t);
      else {
        ctx.fillStyle = '#4a3020';
        ctx.fillRect(cx - 10, b.y - 2, 20, 6);
      }
      break;
    }
    case 'lighthouse': {
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath();
      ctx.ellipse(cx, b.y + b.h, 34, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8e0d0';
      ctx.beginPath();
      ctx.moveTo(cx - 24, b.y + b.h);
      ctx.lineTo(cx - 14, b.y - 90);
      ctx.lineTo(cx + 14, b.y - 90);
      ctx.lineTo(cx + 24, b.y + b.h);
      ctx.fill();
      ctx.fillStyle = '#b8362c';
      ctx.fillRect(cx - 20, b.y - 10, 40, 16);
      ctx.fillRect(cx - 16, b.y - 60, 32, 14);
      ctx.fillStyle = '#3a3a3a';
      ctx.fillRect(cx - 18, b.y - 106, 36, 18);
      ctx.fillStyle = '#ffe9a0';
      ctx.fillRect(cx - 12, b.y - 103, 24, 12);
      break;
    }
    case 'stone': {
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath();
      ctx.ellipse(cx, b.y + b.h, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7f7a74';
      ctx.beginPath();
      ctx.moveTo(b.x - 4, b.y + b.h);
      ctx.lineTo(b.x + 4, b.y + 4);
      ctx.lineTo(b.x + b.w - 4, b.y);
      ctx.lineTo(b.x + b.w + 4, b.y + b.h);
      ctx.fill();
      ctx.strokeStyle = 'rgba(230,215,190,.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, b.y + 18, 7, 0, Math.PI * 2);
      ctx.stroke();
      const pulling = g.cut?.kind === 'sword' && g.cut.t > g.cut.drainEnd + 0.6;
      if (!g.flags.masterPulled && !pulling && !g.bossActive && !(g.cut && g.cut.kind !== 'sword')) {
        ctx.save();
        ctx.translate(cx, b.y + 6);
        ctx.rotate(-Math.PI / 2);
        ctx.translate(-2, 0);
        drawSwordShape(ctx, 'master', 20);
        ctx.restore();
        ctx.fillStyle = `rgba(220,240,255,${0.25 + Math.sin(t * 3) * 0.15})`;
        ctx.beginPath();
        ctx.arc(cx, b.y - 14, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'chest': {
      const open = !!g.flags.armor;
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(b.x + 2, b.y + b.h - 4, b.w, 6);
      ctx.fillStyle = '#7a4f2a';
      ctx.fillRect(b.x, b.y + 8, b.w, b.h - 8);
      ctx.fillStyle = '#e0b04a';
      ctx.fillRect(b.x, b.y + 14, b.w, 3);
      ctx.fillRect(cx - 3, b.y + 12, 6, 8);
      if (open) {
        ctx.fillStyle = '#5a3418';
        ctx.fillRect(b.x, b.y - 6, b.w, 10);
      } else {
        ctx.fillStyle = '#9a6a3a';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y + 10);
        ctx.quadraticCurveTo(cx, b.y - 8, b.x + b.w, b.y + 10);
        ctx.fill();
        ctx.fillStyle = `rgba(255,230,140,${0.3 + Math.sin(t * 4) * 0.2})`;
        ctx.beginPath();
        ctx.arc(cx, b.y + 6, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'wreck': {
      const fixed = g.flags.wins > 0;
      drawShipTop(ctx, cx, b.y + b.h / 2, fixed);
      break;
    }
  }
}

function drawShipTop(ctx: CanvasRenderingContext2D, x: number, y: number, fixed: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(fixed ? 0 : -0.25);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.ellipse(6, 10, 110, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4f2a';
  ctx.beginPath();
  ctx.moveTo(-100, 0);
  ctx.quadraticCurveTo(-90, -32, 0, -30);
  ctx.lineTo(70, -24);
  ctx.quadraticCurveTo(110, 0, 70, 24);
  ctx.lineTo(0, 30);
  ctx.quadraticCurveTo(-90, 32, -100, 0);
  ctx.fill();
  ctx.fillStyle = '#a8743f';
  ctx.beginPath();
  ctx.ellipse(-5, 0, 80, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6a3f1a';
  ctx.lineWidth = 2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 22, -18);
    ctx.lineTo(i * 22, 18);
    ctx.stroke();
  }
  if (!fixed) {
    ctx.fillStyle = '#1d4f8a';
    ctx.beginPath();
    ctx.moveTo(30, -26);
    ctx.lineTo(52, -10);
    ctx.lineTo(40, 6);
    ctx.lineTo(60, 22);
    ctx.lineTo(24, 26);
    ctx.lineTo(34, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a3418';
    ctx.save();
    ctx.rotate(0.9);
    ctx.fillRect(-8, -70, 8, 70);
    ctx.restore();
    ctx.fillStyle = '#e8e0d0';
    ctx.beginPath();
    ctx.moveTo(-60, 20);
    ctx.lineTo(-20, 40);
    ctx.lineTo(-70, 48);
    ctx.fill();
  } else {
    ctx.fillStyle = '#5a3418';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7af0ff';
    ctx.shadowColor = '#7af0ff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(-50, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawDrop(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, time: number, w?: Weapon) {
  const bob = Math.sin(time * 4 + x) * 2;
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 9, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y - 8 + bob);
  if (kind === 'weapon' && w) {
    ctx.rotate(-0.8);
    if (w.kind === 'sword') {
      ctx.translate(-16, 0);
      drawSwordShape(ctx, 'steel', w.dmg);
    } else {
      ctx.strokeStyle = w.dmg > 12 ? '#c8a0ff' : '#8a5a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 11, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = '#ddd';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(-1.2) * 11, Math.sin(-1.2) * 11);
      ctx.lineTo(Math.cos(1.2) * 11, Math.sin(1.2) * 11);
      ctx.stroke();
    }
  } else if (kind === 'arrows') {
    ctx.strokeStyle = '#f4e6c0';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-8, i * 3);
      ctx.lineTo(8, i * 3 - 4);
      ctx.stroke();
    }
  } else if (kind === 'apple') {
    ctx.fillStyle = '#e0302a';
    ctx.beginPath();
    ctx.arc(-2.5, 0, 5.5, 0, Math.PI * 2);
    ctx.arc(2.5, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath();
    ctx.arc(-3, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a3418';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(1, -9);
    ctx.stroke();
    ctx.fillStyle = '#4a9640';
    ctx.beginPath();
    ctx.ellipse(4, -8, 3, 1.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'moss') {
    ctx.fillStyle = '#7affc0';
    ctx.shadowColor = '#7affc0';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(-3, 0, 5, 0, Math.PI * 2);
    ctx.arc(4, 1, 4, 0, Math.PI * 2);
    ctx.arc(0, -4, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'compass') {
    ctx.fillStyle = '#d9a632';
    ctx.shadowColor = '#ffe27a';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d03030';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(2, 0);
    ctx.lineTo(-2, 0);
    ctx.fill();
  } else if (kind === 'ore') {
    ctx.shadowColor = '#7af0ff';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#4ad8ff';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, -4);
    ctx.lineTo(7, 9);
    ctx.lineTo(-7, 9);
    ctx.lineTo(-10, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d0faff';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(4, -2);
    ctx.lineTo(-4, -2);
    ctx.fill();
  }
  ctx.restore();
  ctx.shadowBlur = 0;
}

function drawArenaFloor(ctx: CanvasRenderingContext2D, g: Game) {
  const x = CENTER_X, y = CENTER_Y;
  ctx.save();
  ctx.strokeStyle = 'rgba(70,58,46,.45)';
  ctx.lineWidth = 3;
  const k = ARENA_IN / 11;
  for (const r of [3 * k, 6 * k, 9 * k]) {
    ctx.beginPath();
    ctx.arc(x, y, r * T, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 3 * k * T, y + Math.sin(a) * 3 * k * T);
    ctx.lineTo(x + Math.cos(a) * 9 * k * T, y + Math.sin(a) * 9 * k * T);
    ctx.stroke();
  }
  // carved glyphs between the rings
  ctx.strokeStyle = 'rgba(70,58,46,.5)';
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const gx = x + Math.cos(a) * 7.5 * k * T, gy = y + Math.sin(a) * 7.5 * k * T;
    ctx.beginPath();
    if (i % 2) {
      ctx.moveTo(gx, gy - 10);
      ctx.lineTo(gx + 9, gy);
      ctx.lineTo(gx, gy + 10);
      ctx.lineTo(gx - 9, gy);
      ctx.closePath();
    } else {
      ctx.arc(gx, gy, 8, 0, Math.PI * 2);
      ctx.moveTo(gx - 5, gy);
      ctx.lineTo(gx + 5, gy);
    }
    ctx.stroke();
    const hx = x + Math.cos(a) * 4.5 * k * T, hy = y + Math.sin(a) * 4.5 * k * T;
    ctx.beginPath();
    ctx.arc(hx, hy, 5, a, a + Math.PI * 1.5);
    ctx.stroke();
  }
  // gloom cracks once it has risen
  if (g.flags.gloomRisen) {
    ctx.strokeStyle = 'rgba(60,0,80,.8)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      let cx = x, cy = y;
      for (let k = 1; k < 5; k++) {
        cx += Math.cos(a + Math.sin(i * 7 + k) * 0.5) * 30;
        cy += Math.sin(a + Math.sin(i * 7 + k) * 0.5) * 30;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }
  // outer wall top rim
  ctx.strokeStyle = '#b8ac98';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x, y, ARENA_OUT * T - 4, Math.PI / 2 + 0.12, Math.PI / 2 - 0.12 + Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, ARENA_IN * T + 2, Math.PI / 2 + 0.16, Math.PI / 2 - 0.16 + Math.PI * 2);
  ctx.stroke();
  if (g.bossActive || (g.flags.mazeRisen && !g.flags.mazeDone)) {
    // gloom wall closes the entrance during the fight
    ctx.fillStyle = 'rgba(60,10,80,.85)';
    ctx.fillRect(x - 1.5 * T, y + (ARENA_IN - 0.5) * T, 3 * T, (ARENA_OUT - ARENA_IN + 0.5) * T);
  }
  ctx.restore();
}

function drawGloomBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, time: number) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  for (let i = 0; i < 9; i++) {
    const an = time * 2 + i * 0.7;
    const rr = r * (0.4 + 0.3 * Math.sin(time * 3 + i));
    ctx.fillStyle = i % 3 === 0 ? '#5a1a6a' : i % 3 === 1 ? '#1a0a24' : '#7a1020';
    ctx.beginPath();
    ctx.arc(x + Math.cos(an) * r * 0.4, y + Math.sin(an) * r * 0.3, rr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff3a5a';
  ctx.beginPath();
  ctx.arc(x - 10, y - 6, 3, 0, Math.PI * 2);
  ctx.arc(x + 10, y - 6, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawForming(ctx: CanvasRenderingContext2D, g: Game, c: Cut) {
  const t = c.t;
  for (const f of c.flying) {
    const tr = g.world.trees[f.i];
    const sx = tr.tx * T + 16, sy = tr.ty * T + 26;
    if (t < f.delay) {
      drawTree(ctx, sx, sy, tr.kind, hash(tr.tx, tr.ty), 1);
      continue;
    }
    const k = Math.min(1, (t - f.delay) / 1.6);
    if (k >= 1) continue;
    const e = k * k;
    const spin = (1 - e) * 1.5;
    const ang = Math.atan2(sy - CENTER_Y, sx - CENTER_X) + spin * 0.8;
    const d = Math.hypot(sx - CENTER_X, sy - CENTER_Y) * (1 - e);
    const x = CENTER_X + Math.cos(ang) * d, y = CENTER_Y + Math.sin(ang) * d - Math.sin(k * Math.PI) * 120;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(k * 6);
    drawTree(ctx, 0, 0, tr.kind, 0.3, 1 - k * 0.6);
    ctx.restore();
  }
  if (t > 3 && t < 13) {
    const grow = Math.min(1, (t - 3) / 10);
    drawGloomBall(ctx, CENTER_X, CENTER_Y - 20, 30 + grow * 90, 1, g.time + t);
  }
}

function drawDragon(ctx: CanvasRenderingContext2D, b: Boss, time: number) {
  ctx.save();
  ctx.globalAlpha = b.alpha;
  ctx.translate(b.x, b.y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(0, 40, 90, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, -20 + Math.sin(time * 2) * 4);
  ctx.rotate(b.face);
  const flap = Math.sin(time * (b.state === 'charge' ? 14 : 5)) * 0.35;
  // wings
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    ctx.rotate(-flap);
    ctx.fillStyle = '#24092e';
    ctx.beginPath();
    ctx.moveTo(-10, 10);
    ctx.lineTo(-30, 110);
    ctx.lineTo(-10, 90);
    ctx.lineTo(5, 115);
    ctx.lineTo(15, 88);
    ctx.lineTo(35, 100);
    ctx.lineTo(25, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9a1830';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(25, 10);
    ctx.lineTo(35, 100);
    ctx.moveTo(5, 12);
    ctx.lineTo(5, 115);
    ctx.moveTo(-10, 10);
    ctx.lineTo(-30, 110);
    ctx.stroke();
    ctx.restore();
  }
  // tail
  ctx.strokeStyle = '#2a0f3a';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.quadraticCurveTo(-90, Math.sin(time * 3) * 30, -130, Math.sin(time * 3 + 1) * 20);
  ctx.stroke();
  ctx.fillStyle = '#9a1830';
  ctx.beginPath();
  const tx = -130, ty = Math.sin(time * 3 + 1) * 20;
  ctx.moveTo(tx - 16, ty);
  ctx.lineTo(tx + 4, ty - 12);
  ctx.lineTo(tx + 4, ty + 12);
  ctx.fill();
  // body
  const gr = ctx.createRadialGradient(0, 0, 5, 0, 0, 60);
  gr.addColorStop(0, '#5a1a6a');
  gr.addColorStop(0.6, '#2a0f3a');
  gr.addColorStop(1, '#0a0410');
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.ellipse(0, 0, 58, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9a1830';
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 13 - 5, 0);
    ctx.lineTo(i * 13, -8);
    ctx.lineTo(i * 13 + 5, 0);
    ctx.fill();
  }
  // neck and head
  ctx.strokeStyle = '#2a0f3a';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.quadraticCurveTo(70, Math.sin(time * 2) * 8, 88, 0);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#1a0a24';
  ctx.beginPath();
  ctx.moveTo(78, -16);
  ctx.lineTo(120, -7);
  ctx.lineTo(126, 0);
  ctx.lineTo(120, 7);
  ctx.lineTo(78, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7a1020';
  ctx.beginPath();
  ctx.moveTo(82, -14);
  ctx.lineTo(66, -30);
  ctx.lineTo(90, -12);
  ctx.moveTo(82, 14);
  ctx.lineTo(66, 30);
  ctx.lineTo(90, 12);
  ctx.fill();
  ctx.fillStyle = '#ff2a3a';
  ctx.shadowColor = '#ff2a3a';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(100, -7, 3.5, 0, Math.PI * 2);
  ctx.arc(100, 7, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (b.state === 'breath') {
    ctx.fillStyle = 'rgba(200,60,255,.6)';
    ctx.beginPath();
    ctx.arc(128, 0, 10 + Math.sin(time * 30) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if ((b.state === 'charge' && b.shots === 0) || b.state === 'swipe') {
    ctx.strokeStyle = `rgba(255,40,60,${0.5 + Math.sin(time * 30) * 0.3})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 70, 46, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (b.hitT > 0) {
    ctx.globalAlpha = 0.5 * b.alpha;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 60, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- full-screen cutscenes ----------
function drawShipSide(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, tilt: number, broken: boolean, glow: boolean, time: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  // hull
  ctx.fillStyle = '#7a4f2a';
  ctx.beginPath();
  ctx.moveTo(-70, -10);
  ctx.lineTo(70, -10);
  ctx.lineTo(55, 16);
  ctx.lineTo(-55, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(-70, -14, 140, 5);
  if (broken) {
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.moveTo(10, -9);
    ctx.lineTo(28, -2);
    ctx.lineTo(18, 10);
    ctx.lineTo(34, 15);
    ctx.lineTo(4, 15);
    ctx.closePath();
    ctx.fill();
  }
  // mast and sail
  ctx.fillStyle = '#5a3418';
  if (broken) {
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(1.1);
    ctx.fillRect(-3, -70, 6, 70);
    ctx.restore();
  } else {
    ctx.fillRect(-3, -90, 6, 80);
    ctx.fillStyle = '#f4ecd8';
    ctx.beginPath();
    ctx.moveTo(4, -86);
    ctx.quadraticCurveTo(50 + Math.sin(time * 2) * 4, -55, 4, -20);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, -80);
    ctx.quadraticCurveTo(-36, -55, -4, -26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d9483a';
    ctx.fillRect(-3, -100, 16, 8);
  }
  if (glow) {
    ctx.fillStyle = '#7af0ff';
    ctx.shadowColor = '#7af0ff';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(-40, 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  // the hero on deck
  drawPerson(ctx, -30, -14, '#2f8f83', '#5a3418', 0, 0, false, true);
  ctx.restore();
}

function drawSea(ctx: CanvasRenderingContext2D, w: number, h: number, horizon: number, col: string, time: number, wave: number) {
  ctx.fillStyle = col;
  ctx.fillRect(0, horizon, w, h - horizon);
  ctx.strokeStyle = 'rgba(255,255,255,.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const y = horizon + 12 + i * ((h - horizon) / 10);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 20) {
      const yy = y + Math.sin(x / 40 + time * 2 + i) * wave * (1 + i / 5);
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
}

function drawIntro(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const hz = h * 0.58;
  if (t < 6) {
    const gr = ctx.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, '#5fb0f0');
    gr.addColorStop(1, '#cfe8ff');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, hz);
    ctx.fillStyle = '#fff4b0';
    ctx.beginPath();
    ctx.arc(w * 0.8, h * 0.18, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 300 + t * 20) % (w + 200)) - 100;
      ctx.beginPath();
      ctx.arc(cx, h * 0.15 + i * 20, 26, 0, Math.PI * 2);
      ctx.arc(cx + 30, h * 0.15 + i * 20 - 8, 30, 0, Math.PI * 2);
      ctx.arc(cx + 60, h * 0.15 + i * 20, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSea(ctx, w, h, hz, '#2a7ac0', t, 3);
    drawShipSide(ctx, w * 0.15 + t * w * 0.05, hz + 20 + Math.sin(t * 2) * 4, Math.min(1.6, w / 600), Math.sin(t * 1.5) * 0.04, false, false, t);
  } else if (t < 14) {
    const st = t - 6;
    ctx.fillStyle = '#1a1f2e';
    ctx.fillRect(0, 0, w, hz);
    const light = (t > 6.5 && t < 6.8) || (t > 9 && t < 9.25);
    if (light) {
      ctx.fillStyle = 'rgba(230,240,255,.8)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.6, 0);
      ctx.lineTo(w * 0.57, hz * 0.4);
      ctx.lineTo(w * 0.63, hz * 0.5);
      ctx.lineTo(w * 0.58, hz);
      ctx.stroke();
    }
    // island grows on the right
    const isz = Math.min(1, st / 6);
    ctx.fillStyle = '#0e1a14';
    ctx.beginPath();
    ctx.moveTo(w * (1.05 - 0.45 * isz), hz);
    ctx.quadraticCurveTo(w * (1.1 - 0.3 * isz), hz - 120 * isz, w * 1.1, hz - 40 * isz);
    ctx.lineTo(w * 1.1, hz);
    ctx.fill();
    drawSea(ctx, w, h, hz, '#163050', t, 10);
    let sx = w * 0.45 + st * w * 0.03;
    let tilt = Math.sin(t * 3) * 0.15;
    const sy = hz + 20 + Math.sin(t * 3) * 12;
    let broken = false;
    if (t > 11) {
      sx += (t - 11) * w * 0.05;
      tilt = Math.min(0.5, (t - 12) * 0.6);
    }
    if (t > 12.2) broken = true;
    const shake = t > 12.2 && t < 13 ? (Math.random() - 0.5) * 20 : 0;
    drawShipSide(ctx, sx + shake, sy + shake, Math.min(1.6, w / 600), tilt, broken, false, t);
    ctx.strokeStyle = 'rgba(180,200,230,.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 80; i++) {
      const rx = (i * 97 + t * 700) % w, ry = (i * 53 + t * 1100) % h;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
      ctx.stroke();
    }
    if (t > 12.2 && t < 12.6) {
      ctx.fillStyle = `rgba(255,255,255,${1 - (t - 12.2) / 0.4})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    // wrecked on the beach, the morning after
    const gr = ctx.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, '#f0a868');
    gr.addColorStop(1, '#ffe0b0');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, hz);
    drawSea(ctx, w, h, hz, '#3a8ac4', t, 2);
    ctx.fillStyle = '#e8d29a';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.5, h * 0.64, w, h * 0.7);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
    ctx.fillStyle = '#3f8a3a';
    for (let i = 0; i < 8; i++) {
      const x = (i / 7) * w;
      ctx.beginPath();
      ctx.arc(x, h + 20, 46, 0, Math.PI * 2);
      ctx.fill();
    }
    drawShipSide(ctx, w * 0.5, h * 0.7, Math.min(1.8, w / 500), 0.3, true, false, t);
  }
}

function drawEnding(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const hz = h * 0.6;
  if (t < 4) {
    // fixing the ship on the beach
    const gr = ctx.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, '#5fb0f0');
    gr.addColorStop(1, '#cfe8ff');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, hz);
    drawSea(ctx, w, h, hz, '#2a7ac0', t, 2);
    ctx.fillStyle = '#e8d29a';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.74);
    ctx.quadraticCurveTo(w * 0.5, h * 0.66, w, h * 0.72);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
    const fixed = t > 2.5;
    drawShipSide(ctx, w * 0.5, h * 0.72, Math.min(1.8, w / 500), fixed ? 0 : 0.3 * (1 - t / 2.5), !fixed, t > 1.5, t);
    if (!fixed) {
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        ctx.fillStyle = '#ffe27a';
        ctx.fillRect(w * 0.5 + 40 + Math.cos(a) * 20, h * 0.68 + Math.sin(a) * 20, 3, 3);
      }
    }
    return;
  }
  const st = t - 4;
  const gr = ctx.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, '#3a2a6a');
  gr.addColorStop(0.5, '#e0607a');
  gr.addColorStop(1, '#ffc070');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, w, hz);
  const sunY = hz - 10 + st * 6;
  ctx.fillStyle = '#ffdd70';
  ctx.beginPath();
  ctx.arc(w * 0.5, sunY, Math.min(w, h) * 0.12, 0, Math.PI * 2);
  ctx.fill();
  const sea = ctx.createLinearGradient(0, hz, 0, h);
  sea.addColorStop(0, '#d06a6a');
  sea.addColorStop(1, '#2a2a5a');
  ctx.fillStyle = sea;
  ctx.fillRect(0, hz, w, h - hz);
  ctx.fillStyle = 'rgba(255,220,120,.5)';
  for (let i = 0; i < 8; i++) {
    const ww = (Math.min(w, h) * 0.2) * (1 - i / 10);
    ctx.fillRect(w * 0.5 - ww / 2 + Math.sin(st * 2 + i) * 8, hz + 8 + i * 14, ww, 4);
  }
  const s = Math.max(0.3, Math.min(1.6, w / 600) * (1 - st / 14));
  drawShipSide(ctx, w * 0.2 + st * w * 0.05, hz + 10 + Math.sin(st * 2) * 3, s, Math.sin(st * 1.5) * 0.04, false, true, t);
}

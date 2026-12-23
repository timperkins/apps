// Drawing for A New Island 2: the island, everyone on it, cutscenes, the HUD and the map.
import { drawBlocky, lookOf, stride } from '../../hub/blocky';
import { nameTag, type Other } from '../../net/together';
import { T, W, H, CX, CY, ARENA_IN, ARENA_OUT, GATE, DEEP, SHALLOW, SAND, GRASS, FOREST, PATH, STONE, WALL, DIRT, PLAZA, ROCK, type Box } from './world';
import type { Game, Knight, Npc, Boss, Cut, Line } from './game';
import { CENTER_X, CENTER_Y, GATE_SPOT, BOSS_SCALE, SAMUEL_LINES, FORMING_LINES, FINALE_LINES, RISE_LINES } from './game';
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
/** The Red Gloom (Tim's page): the water turns hot pink and red. */
const RED_WATER: Record<number, string[]> = {
  [DEEP]: ['#c0102e', '#d0143a', '#b80c4a', '#e01860'],
  [SHALLOW]: ['#ff3d9a', '#ff69b4', '#ff2d6f', '#ff4fa8'],
};

/** What everyone on the island sends: where they are, which way they face, and if they're swinging. */
export interface IslandSeen { x: number; y: number; face: number; mov: boolean; sw: boolean }
export type IslandFriend = Other<IslandSeen> & { view: IslandSeen };

export class Renderer {
  ctx: CanvasRenderingContext2D;
  chunks = new Map<number, HTMLCanvasElement>();
  redChunks = new Map<number, HTMLCanvasElement>();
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

  private chunk(cx: number, cy: number, red = false) {
    const key = cy * 1000 + cx;
    const cache = red ? this.redChunks : this.chunks;
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = CH * T;
    const x = c.getContext('2d')!;
    const wd = this.g.world;
    for (let ty = 0; ty < CH; ty++)
      for (let tx = 0; tx < CH; tx++) {
        const gx = cx * CH + tx, gy = cy * CH + ty;
        const t = wd.tile(gx, gy);
        const cols = (red && RED_WATER[t]) || TILE_COL[t];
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
          x.strokeStyle = red ? (t === DEEP ? 'rgba(255,190,220,.25)' : 'rgba(255,230,240,.4)') : t === DEEP ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.18)';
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
    cache.set(key, c);
    if (cache.size > 70) cache.delete(cache.keys().next().value!);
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
      this.redChunks.clear();
      this.drawMapCanvas();
    }
    const cut = g.cut;
    if (cut && cut.kind === 'intro') {
      drawIntro(ctx, w, h, cut.t);
      this.cutUI(cut, touch);
      return;
    }
    const red = g.surgeAmt();
    ctx.fillStyle = '#1d4f8a';
    ctx.fillRect(0, 0, w, h);
    if (red > 0) {
      ctx.globalAlpha = red;
      ctx.fillStyle = '#c0102e';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    const z = this.z * g.zoom;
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
    // the Red Gloom: fade in the hot pink and red water on top
    if (red > 0) {
      ctx.globalAlpha = red;
      for (let cy = Math.max(0, Math.floor(vy0 / C)); cy <= Math.min(H / CH - 1, Math.floor(vy1 / C)); cy++)
        for (let cx = Math.max(0, Math.floor(vx0 / C)); cx <= Math.min(Math.ceil(W / CH) - 1, Math.floor(vx1 / C)); cx++)
          ctx.drawImage(this.chunk(cx, cy, true), cx * C, cy * C);
      ctx.globalAlpha = 1;
    }
    // cracks in the ground where the Red Gloom bursts out
    for (const gy of g.geysers) {
      if (gy.x < vx0 - 80 || gy.x > vx1 + 80 || gy.y < vy0 - 80 || gy.y > vy1 + 80) continue;
      drawGeyser(ctx, gy, g.time);
    }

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
    // the puddle of gloom the dragon fell into, with the Power Stone in it
    if (g.bigPuddle && g.bigPuddle.a > 0) {
      const pd = g.bigPuddle;
      ctx.globalAlpha = 0.9 * pd.a;
      ctx.fillStyle = '#22082e';
      ctx.beginPath();
      ctx.ellipse(pd.x, pd.y, 70, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a1460';
      ctx.beginPath();
      ctx.ellipse(pd.x - 10, pd.y - 4, 46, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const bb = (g.time * 0.7 + i * 0.29) % 1;
        ctx.globalAlpha = pd.a * (1 - bb);
        ctx.fillStyle = '#7a2a9a';
        ctx.beginPath();
        ctx.arc(pd.x + Math.cos(i * 2.3) * 40, pd.y + Math.sin(i * 1.9) * 18, 3 + bb * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (g.stone && g.flags.ambushSeen) drawPowerStone(ctx, g.stone.x, g.stone.y - 6 + Math.sin(g.time * 3) * 2, 1, true);

    // drops
    for (const d of g.drops) {
      if (d.x < vx0 - 40 || d.x > vx1 + 40 || d.y < vy0 - 40 || d.y > vy1 + 40) continue;
      drawDrop(ctx, d.kind, d.x, d.y, g.time, d.weapon);
    }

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
    // the Power Stone flies from your hand to the sword
    if (cut && cut.kind === 'samuel' && cut.t > 59.6 && cut.t < 61.5) {
      const f = (cut.t - 59.6) / 1.9;
      drawPowerStone(ctx, p.x + 14 - f * 14, p.y - 20 - f * 40 - Math.sin(f * Math.PI) * 30, 1 - f * 0.4, true);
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

    // the Red Gloom: everything tinted about 90% red and 10% pink, pulsing, with a dark red edge
    if (red > 0.01) {
      const pulse = 0.85 + Math.sin(g.time * 3.2) * 0.15;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(255,55,130,${(0.75 * red).toFixed(3)})`; // keeps the hot pink water pink
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(255,11,18,${(0.2 * red * pulse).toFixed(3)})`; // 90% red + 10% hot pink
      ctx.fillRect(0, 0, w, h);
      const gr = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
      gr.addColorStop(0, 'rgba(80,0,10,0)');
      gr.addColorStop(1, `rgba(80,0,10,${(0.7 * red * pulse).toFixed(3)})`);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);
    }
    // gloomy tint inside the coliseum
    if (g.bossActive || cut?.kind === 'forming') {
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
    let hold = false; // holding the sword out in front to look at it
    const master = !!sw?.master && (sw.weakUntil ?? 0) <= g.time;
    const showSword: Weapon | null = sw;
    if (cut && cut.kind === 'samuel') {
      if (cut.t > 19.5 && cut.t < 27) hold = true;
      if (cut.t > 59 && cut.t < 74.5) raise = true;
    }
    if (cut && cut.kind === 'finale' && cut.t > 3.5 && cut.t < 8) raise = true;
    drawPerson(ctx, p.x, p.y, '#2f8f83', '#5a3418', p.face, p.walkT, p.moving, true);
    // holding the Power Stone in the cutscene
    if (cut && cut.kind === 'samuel' && cut.t > 57 && cut.t < 59.6) drawPowerStone(ctx, p.x + 14, p.y - 20, 0.8, true);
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
      else if (hold) a = Math.PI / 2 + 0.25;
      else if (cut?.kind === 'samuel' && cut.t < 7) a = Math.PI / 2 - 0.15; // pointing at the ground while you look at your hands
      else if (p.swingT > 0) a = p.face - 1.3 + (1 - p.swingT / 0.22) * 2.6;
      else a = p.face + 0.9;
      ctx.rotate(a);
      if (showSword) {
        const powered = showSword.master && g.flags.stoneSet;
        drawSwordShape(ctx, showSword.master ? (master ? 'master' : 'dull') : 'steel', showSword.dmg, powered);
        // extra shine (cutscenes): a big soft glow along the blade
        const glow = showSword.master ? g.swordGlow : 0;
        if (glow > 0.01) {
          const gr = ctx.createRadialGradient(28, 0, 2, 28, 0, 30 + glow * 40);
          gr.addColorStop(0, `rgba(255,255,255,${Math.min(1, 0.55 * glow)})`);
          gr.addColorStop(0.4, `rgba(255,236,160,${Math.min(0.8, 0.35 * glow)})`);
          gr.addColorStop(1, 'rgba(255,236,160,0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(28, 0, 30 + glow * 40, 0, Math.PI * 2);
          ctx.fill();
        }
        // Samuel's face shows faintly in the blade while you look at it
        if (hold && cut) {
          const fa = Math.min(1, (cut.t - 19.5) / 1.5) * Math.min(1, (27 - cut.t) / 1);
          ctx.save();
          ctx.globalAlpha = 0.85 * fa;
          ctx.translate(30, 0);
          ctx.rotate(-(Math.PI / 2 + 0.25));
          drawSamuelFace(ctx, 0, 0, 0.32, g.time);
          ctx.restore();
        }
      }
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
    // the speck of white on your right hand that won't come off
    const lookHands = cut?.kind === 'samuel' && cut.t < 7;
    if (lookHands) {
      // both hands held up in front of you; the right one (on the left of the screen, you face us) has the speck
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#f1c9a0';
        ctx.beginPath();
        ctx.ellipse(p.x + side * 6, p.y - 19, 3.6, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#bfe8ff';
      ctx.shadowBlur = 8 + Math.sin(g.time * 6) * 4;
      ctx.beginPath();
      ctx.arc(p.x - 6, p.y - 19.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else if (g.flags.ambushSeen && !(p.drawT > 0) && !raise) {
      const hx = p.x + (Math.cos(p.face) < 0 ? -9 : 9), hy = p.y - 14;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#bfe8ff';
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.arc(hx, hy, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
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
    if (g.flags.gloomRisen && !g.bossActive && !g.flags.wins) {
      ctx.fillStyle = '#e0b0ff';
      ctx.fillText('• Go to the coliseum in the middle of the island', 12, y);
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
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffb0b0';
    ctx.fillText(`Knight weapons: 1-${tierMax(g.tier)}`, mx + mm, my + mm + 18);
    ctx.fillStyle = '#d8cce8';
    ctx.fillText(`Quests: ${g.questsDone()}/${QUESTS.length} · M = map`, mx + mm, my + mm + 33);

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
      ctx.fillText(b.phase === 1 ? 'GLOOMANDO, THE GLOOM DRAGON' : 'GLOOMANDO (ANGRY!)', W2 / 2, by - 6);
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
      } else if (pl.kind === 'vent') {
        ctx.fillStyle = g.vents.has(pl.id) ? '#c8c0b0' : '#7a2a9a';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pl.kind === 'crash') label('⛵ ' + pl.name, x, y + 4, '#cfe8ff');
      else if (pl.id === 'meadow') label('🌼 ' + pl.name, x, y, '#fff0a0');
    }
    {
      const [x, y] = at(CENTER_X, CENTER_Y);
      ctx.strokeStyle = g.flags.gloomRisen ? '#c050ff' : '#e8e0d0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, (ARENA_OUT * T) * sc, 0, Math.PI * 2);
      ctx.stroke();
      label(g.flags.gloomRisen ? 'Coliseum (open!)' : 'Coliseum (gloom wall)', x, y + 4, g.flags.gloomRisen ? '#e0b0ff' : '#fff');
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
        const pl = g.world.place(q.target);
        mark(pl.tx * T + 16, pl.ty * T + 16, '#ffe27a');
      }
      if (q.kind === 'vents') for (const pl of g.world.places) if (pl.kind === 'vent' && !g.vents.has(pl.id)) mark(pl.tx * T + 16, pl.ty * T + 16, '#ffe27a');
    }
    if (g.flags.gloomRisen) mark(GATE_SPOT.x, GATE_SPOT.y, '#d050ff');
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
    ctx.fillText('Map of the Power Island', w / 2, my - 12);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#c8b8e0';
    ctx.fillText('! = new quest · ✓ = quest ready to hand in · gold rings = where to go' + (matchMedia('(pointer: coarse)').matches ? ' · tap 🗺️ to close' : ' · press M to close'), w / 2, Math.min(h - 8, my + size + 20));
  }

  private cutUI(cut: Cut, touch: boolean) {
    const ctx = this.ctx;
    const { w, h } = this;
    const full = cut.kind === 'intro';
    const bar = Math.min(h * 0.09, 70);
    if (!full && cut.kind !== 'faint') {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, bar);
      ctx.fillRect(0, h - bar, w, bar);
    }
    const line = caption(cut);
    if (line) {
      ctx.textAlign = 'center';
      const fs = Math.max(16, Math.min(28, w / 32));
      ctx.font = `800 ${fs}px system-ui, sans-serif`;
      const quote = line.who ? `${line.who}: "${line.text}"` : line.text;
      const lines = wrap(ctx, quote, Math.min(w - 40, 780));
      let y = h - bar - 20 - (lines.length - 1) * (fs + 6);
      const col = line.who === 'Samuel' ? '#d8f0ff' : line.who === 'Gloomando' ? '#e8a0ff' : line.who === 'You' ? '#fff1c4' : '#f6eaff';
      if (line.who === 'Samuel' && !full) {
        // Samuel's ghostly face, glowing from inside the sword
        const r = Math.min(64, w / 9);
        const px = r + 24, py = y - (fs + 6) - r - 30;
        ctx.save();
        ctx.globalAlpha = 0.92;
        const gr = ctx.createRadialGradient(px, py, 4, px, py, r);
        gr.addColorStop(0, 'rgba(200,235,255,.55)');
        gr.addColorStop(1, 'rgba(120,180,255,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        drawSamuelFace(ctx, px, py + 4, r / 40, performance.now() / 1000);
        ctx.restore();
      }
      for (const l of lines) {
        ctx.fillStyle = 'rgba(0,0,0,.8)';
        ctx.fillText(l, w / 2 + 2, y + 2);
        ctx.fillStyle = col;
        ctx.fillText(l, w / 2, y);
        y += fs + 6;
      }
    }
    if (cut.kind === 'finale' && cut.t >= 17) {
      const a = Math.min(1, (cut.t - 17) / 1);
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
const INTRO_LINES: Line[] = [
  { at: 0.5, end: 5, who: '', text: 'You sail away from the island on your fixed ship, with the Master Sword…' },
  { at: 5, end: 8, who: '', text: 'Then the water starts bubbling…' },
  { at: 8, end: 10, who: '', text: 'Gloom comes out of the water…' },
  { at: 10, end: 11.3, who: '', text: '…and throws itself at you!' },
  { at: 11.3, end: 13.2, who: '', text: 'You strike it with the Master Sword and it vanishes!' },
  { at: 13.2, end: 17, who: '', text: 'But your ship got damaged. Water is pouring in!' },
  { at: 17, end: 21, who: '', text: 'You reach a new island just in time…' },
  { at: 21, end: 25, who: '', text: '…and your ship sinks right as you get off.' },
];
const AMBUSH_LINES: Line[] = [
  { at: 0, end: 3, who: '', text: 'The ground bubbles… gloom pours out!' },
  { at: 3, end: 4.5, who: '', text: 'The Gloom Dragon forms, really fast!' },
  { at: 4.5, end: 6, who: '', text: 'It tries to hit you with its claw…' },
  { at: 6, end: 7.4, who: '', text: '…but you strike it with the Master Sword!' },
  { at: 7.4, end: 10.5, who: '', text: 'It falls into a puddle of gloom.' },
];
function caption(c: Cut): Line | null {
  const t = c.t;
  const pick = (list: Line[]) => list.find((l) => t >= l.at && t < l.end) ?? null;
  switch (c.kind) {
    case 'intro': return pick(INTRO_LINES);
    case 'ambush': return pick(AMBUSH_LINES);
    case 'samuel': return pick(SAMUEL_LINES);
    case 'rise': return pick(RISE_LINES);
    case 'forming':
      return pick([
        { at: 0, end: 3, who: '', text: 'The gloom bursts out of the coliseum floor!' },
        { at: 3, end: 13, who: '', text: 'It rips up the trees and pulls them in… it is forming something!' },
        { at: 14, end: 15.5, who: '', text: 'GLOOMANDO, THE GLOOM DRAGON!' },
        ...FORMING_LINES,
        { at: 24.5, end: 25.5, who: '', text: '(BIG ROAR!)' },
      ]);
    case 'finale':
      return pick([
        { at: 0, end: 2, who: '', text: 'Gloomando breaks apart into gloom…' },
        { at: 2, end: 3.5, who: '', text: '…and the gloom comes at you one last time!' },
        { at: 3.5, end: 6, who: '', text: 'You strike the gloom with the Master Sword!' },
        { at: 6, end: 9, who: '', text: 'The gloom slowly disappears…' },
        ...FINALE_LINES,
      ]);
    case 'faint': return { at: 0, end: 9, who: '', text: 'You were knocked out…' };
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

function drawSwordShape(ctx: CanvasRenderingContext2D, style: 'master' | 'dull' | 'steel', dmg: number, powered = false) {
  const len = style === 'master' || style === 'dull' ? 30 : 22 + Math.min(10, dmg / 4);
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(2, -2, 7, 4);
  ctx.fillStyle = style === 'master' || style === 'dull' ? '#4a7ad9' : '#7a6a50';
  ctx.fillRect(8, -6, 3, 12);
  const blade = style === 'master' ? '#ffffff' : style === 'dull' ? '#a8b4c0' : dmg > 24 ? '#ff7a4a' : dmg > 12 ? '#c8a0ff' : '#d0d8e0';
  if (style === 'master') {
    ctx.shadowColor = powered ? '#ffe9a0' : '#bfe8ff';
    ctx.shadowBlur = powered ? 18 : 14;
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
  if (powered) {
    // the Power Stone set in the cross guard
    ctx.fillStyle = '#ffcf3a';
    ctx.shadowColor = '#ffcf3a';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(9.5, -3.5);
    ctx.lineTo(12, 0);
    ctx.lineTo(9.5, 3.5);
    ctx.lineTo(7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

/** The Power Stone: a glowing golden gem. */
function drawPowerStone(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, glow: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (glow) {
    const gr = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    gr.addColorStop(0, 'rgba(255,230,120,.7)');
    gr.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffb81f';
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(8, -3);
  ctx.lineTo(5, 9);
  ctx.lineTo(-5, 9);
  ctx.lineTo(-8, -3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff0b0';
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(3.5, -2);
  ctx.lineTo(-3.5, -2);
  ctx.fill();
  ctx.restore();
}

/** Samuel: an old knight's ghostly face (he is stuck in the Master Sword). r ≈ 40 at s = 1. */
function drawSamuelFace(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, time: number) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 2) * 2 * s);
  ctx.scale(s, s);
  ctx.shadowColor = '#bfe8ff';
  ctx.shadowBlur = 16;
  // helmet
  ctx.fillStyle = 'rgba(190,220,255,.75)';
  ctx.beginPath();
  ctx.arc(0, -8, 26, Math.PI, 0);
  ctx.lineTo(26, 4);
  ctx.lineTo(-26, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(160,200,250,.8)';
  ctx.fillRect(-2.5, -34, 5, 26);
  // face
  ctx.fillStyle = 'rgba(230,244,255,.9)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 18, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // long beard
  ctx.fillStyle = 'rgba(245,250,255,.95)';
  ctx.beginPath();
  ctx.moveTo(-16, 10);
  ctx.quadraticCurveTo(-14, 40, 0, 46);
  ctx.quadraticCurveTo(14, 40, 16, 10);
  ctx.quadraticCurveTo(0, 20, -16, 10);
  ctx.fill();
  // kind tired eyes and eyebrows
  ctx.strokeStyle = 'rgba(60,90,140,.9)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, 2);
  ctx.quadraticCurveTo(-7, 5, -3, 2);
  ctx.moveTo(3, 2);
  ctx.quadraticCurveTo(7, 5, 11, 2);
  ctx.moveTo(-12, -4);
  ctx.lineTo(-3, -6);
  ctx.moveTo(12, -4);
  ctx.lineTo(3, -6);
  ctx.stroke();
  ctx.lineCap = 'butt';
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
    case 'vent': {
      const sealed = g.vents.has(b.place);
      const cy = b.y + b.h / 2;
      if (sealed) {
        ctx.fillStyle = 'rgba(0,0,0,.2)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 4, 30, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#9a948c';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 28, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffd34a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy);
        ctx.lineTo(cx + 10, cy);
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx, cy + 6);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1a0624';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 30, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4a1460';
        for (let i = 0; i < 4; i++) {
          const bb = (t * 1.1 + i * 0.25) % 1;
          ctx.globalAlpha = 1 - bb;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(i * 2.2) * 14, cy + Math.sin(i * 1.4) * 5 - bb * 6, 3 + bb * 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#2a0a36';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 30, cy);
        ctx.lineTo(cx - 46, cy - 6);
        ctx.moveTo(cx + 28, cy + 2);
        ctx.lineTo(cx + 44, cy + 10);
        ctx.stroke();
      }
      break;
    }
    case 'wreck': {
      // the sunken ship: just the top of the mast and the flag poke out of the water
      const cy = b.y + b.h / 2;
      const bob = Math.sin(t * 1.5) * 2;
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 8, 16 + Math.sin(t * 2) * 3, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#5a3418';
      ctx.fillRect(cx - 3, cy - 46 + bob, 6, 54);
      ctx.fillRect(cx - 18, cy - 30 + bob, 36, 4);
      ctx.fillStyle = '#d9483a';
      ctx.fillRect(cx + 3, cy - 46 + bob, 16, 9);
      if ((t * 0.7) % 1 < 0.3) {
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        ctx.beginPath();
        ctx.arc(cx + 10, cy + 4, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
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
  } else if (kind === 'petal') {
    // a sunpetal flower
    ctx.shadowColor = '#ffe27a';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + time;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 5, Math.sin(a) * 5, 4, 2.4, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#c86a10';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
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
  // gloom cracks once the gate is open
  if (g.flags.gloomRisen || g.bossActive) {
    ctx.strokeStyle = 'rgba(60,0,80,.8)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      let cx = x, cy = y;
      for (let k = 1; k < 8; k++) {
        cx += Math.cos(a + Math.sin(i * 7 + k) * 0.5) * 50;
        cy += Math.sin(a + Math.sin(i * 7 + k) * 0.5) * 50;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }
  // outer wall top rim (with the gate gap in the east)
  ctx.strokeStyle = '#b8ac98';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x, y, ARENA_OUT * T - 4, 0.085, Math.PI * 2 - 0.085);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, ARENA_IN * T + 2, 0.095, Math.PI * 2 - 0.095);
  ctx.stroke();
  if (g.bossActive || !g.flags.gloomRisen) {
    // a wall of gloom closes the gate (until all the quests are done, and during the fight)
    const gx0 = (CX + ARENA_IN - 1) * T, gx1 = (CX + ARENA_OUT + 1) * T;
    const gy0 = (CY - GATE) * T, gy1 = (CY + GATE + 1) * T;
    ctx.fillStyle = 'rgba(40,6,56,.9)';
    ctx.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    const tt = g.time + (g.cut?.t ?? 0);
    for (let i = 0; i < 12; i++) {
      const bb = (tt * 0.4 + i * 0.083) % 1;
      ctx.fillStyle = i % 2 ? 'rgba(122,26,154,.55)' : 'rgba(122,16,32,.45)';
      ctx.beginPath();
      ctx.arc(gx0 + ((i * 37) % (gx1 - gx0)), gy1 - bb * (gy1 - gy0), 10 + Math.sin(tt * 3 + i) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,58,90,.8)';
    ctx.beginPath();
    ctx.arc(gx0 + 30, (gy0 + gy1) / 2 - 8, 3, 0, Math.PI * 2);
    ctx.arc(gx0 + 30, (gy0 + gy1) / 2 + 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A Red Gloom crack: glows and widens, bursts into a column, then leaves a bubbling red puddle that fades. */
function drawGeyser(ctx: CanvasRenderingContext2D, gy: { x: number; y: number; t: number; big: boolean }, time: number) {
  const WARN = 1.1, BURST = 0.8, LINGER = 5;
  const s = gy.big ? 1.5 : 1;
  const { x, y, t } = gy;
  if (t < WARN) {
    const f = t / WARN;
    ctx.fillStyle = `rgba(40,0,8,${0.25 + f * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 30 * s * f + 4, 16 * s * f + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // jagged glowing cracks
    ctx.strokeStyle = Math.floor(time * 14) % 2 ? '#ff2a5a' : '#ff7ab8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + gy.x * 0.01;
      const r = (10 + 22 * f) * s;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a + 0.3) * r * 0.5, y + Math.sin(a + 0.3) * r * 0.27);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.55);
    }
    ctx.stroke();
    return;
  }
  if (t < WARN + BURST) {
    const f = (t - WARN) / BURST;
    const ht = (90 + 60 * s) * Math.sin(Math.min(1, f * 2.2) * Math.PI * 0.5) * (1 - f * 0.4);
    const wd = 16 * s * (1 - f * 0.3);
    const gr = ctx.createLinearGradient(x, y - ht, x, y);
    gr.addColorStop(0, 'rgba(255,61,143,0)');
    gr.addColorStop(0.3, 'rgba(255,40,90,.75)');
    gr.addColorStop(1, 'rgba(120,0,20,.95)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(x - wd, y);
    ctx.quadraticCurveTo(x - wd * 0.4, y - ht * 0.6, x - wd * 0.6 + Math.sin(time * 20) * 4, y - ht);
    ctx.lineTo(x + wd * 0.6 + Math.cos(time * 18) * 4, y - ht);
    ctx.quadraticCurveTo(x + wd * 0.4, y - ht * 0.6, x + wd, y);
    ctx.closePath();
    ctx.fill();
  }
  const life = t < WARN + BURST ? 1 : Math.max(0, 1 - (t - WARN - BURST) / LINGER);
  ctx.globalAlpha = 0.85 * life;
  ctx.fillStyle = '#5a0014';
  ctx.beginPath();
  ctx.ellipse(x, y, 30 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c0103a';
  ctx.beginPath();
  ctx.ellipse(x - 4, y - 2, 18 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const bb = (time * 0.9 + i * 0.33 + x * 0.01) % 1;
    ctx.globalAlpha = life * (1 - bb);
    ctx.fillStyle = '#ff5aa0';
    ctx.beginPath();
    ctx.arc(x + Math.cos(i * 2.1 + y) * 14 * s, y + Math.sin(i * 1.7) * 6 * s, 2 + bb * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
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
  ctx.scale(BOSS_SCALE, BOSS_SCALE); // Gloomando is bigger than the first game's dragon
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(0, 40, 90, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, -20 + Math.sin(time * 2) * 4);
  ctx.rotate(b.face + b.spin);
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
  // tail (glows red while he winds up a tail whip)
  const tailWind = b.state === 'tail' && b.shots === 0;
  if (tailWind) {
    ctx.strokeStyle = `rgba(255,40,60,${0.5 + Math.sin(time * 30) * 0.3})`;
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-40, 0);
    ctx.quadraticCurveTo(-90, Math.sin(time * 3) * 30, -130, Math.sin(time * 3 + 1) * 20);
    ctx.stroke();
  }
  if (b.state === 'tail' && b.shots === 1) {
    // the swoosh of the whip
    ctx.strokeStyle = 'rgba(255,200,220,.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 150, Math.PI - 0.9, Math.PI);
    ctx.stroke();
  }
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
  // neck and head (the head shoots forward when he bites)
  const hx = b.lunge * 40;
  ctx.strokeStyle = '#2a0f3a';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.quadraticCurveTo(70 + hx / 2, Math.sin(time * 2) * 8, 88 + hx, 0);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.save();
  ctx.translate(hx, 0);
  if (b.state === 'bite') {
    // open jaws with teeth
    const open = b.shots === 0 ? 0.35 : 0.35 * (1 - Math.max(0, b.lunge));
    ctx.fillStyle = '#7a1020';
    ctx.beginPath();
    ctx.moveTo(90, 0);
    ctx.lineTo(132, -30 * open - 4);
    ctx.lineTo(132, 30 * open + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4ecd8';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(100 + i * 8, -10 * open - 1);
      ctx.lineTo(104 + i * 8, -10 * open + 5);
      ctx.lineTo(108 + i * 8, -10 * open - 1);
      ctx.moveTo(100 + i * 8, 10 * open + 1);
      ctx.lineTo(104 + i * 8, 10 * open - 5);
      ctx.lineTo(108 + i * 8, 10 * open + 1);
      ctx.fill();
    }
    ctx.rotate(-open);
  }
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
  ctx.restore();
  if ((b.state === 'charge' && b.shots === 0) || b.state === 'swipe' || (b.state === 'bite' && b.shots === 0)) {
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
function drawShipSide(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, tilt: number, broken: boolean, glow: boolean, time: number, hero = true) {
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
  if (hero) drawPerson(ctx, -30, -14, '#2f8f83', '#5a3418', 0, 0, false, true);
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

/** The hero standing sideways, holding the Master Sword (swing: 0 = resting, 0-1 = mid swing). */
function drawHeroSide(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, swing: number, time: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  drawPerson(ctx, 0, 0, '#2f8f83', '#5a3418', 0, time, false, true);
  ctx.translate(4, -18);
  const a = swing > 0 ? -1.6 + swing * 2.6 : -0.5;
  ctx.rotate(a);
  drawSwordShape(ctx, 'master', 20);
  if (swing > 0 && swing < 1) {
    ctx.strokeStyle = 'rgba(220,240,255,.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34, -0.6, 0.1);
    ctx.stroke();
  }
  ctx.restore();
}

/** A blob of gloom rising out of the sea (or flying at you), with red eyes. */
function drawSeaGloom(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number) {
  for (let i = 0; i < 8; i++) {
    const an = time * 2 + i * 0.8;
    ctx.fillStyle = i % 3 === 0 ? '#5a1a6a' : i % 3 === 1 ? '#1a0a24' : '#7a1020';
    ctx.beginPath();
    ctx.arc(x + Math.cos(an) * r * 0.35, y + Math.sin(an) * r * 0.3, r * (0.45 + 0.2 * Math.sin(time * 3 + i)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff3a5a';
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.15, Math.max(2, r * 0.08), 0, Math.PI * 2);
  ctx.arc(x + r * 0.05, y - r * 0.15, Math.max(2, r * 0.08), 0, Math.PI * 2);
  ctx.fill();
}

/** An island on the horizon, seen from the side. */
function drawIslandSide(ctx: CanvasRenderingContext2D, x: number, hz: number, wd: number, ht: number, col: string) {
  ctx.fillStyle = '#e8d29a';
  ctx.beginPath();
  ctx.ellipse(x, hz, wd * 0.55, ht * 0.18, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x - wd * 0.45, hz);
  ctx.quadraticCurveTo(x - wd * 0.2, hz - ht, x, hz - ht * 0.8);
  ctx.quadraticCurveTo(x + wd * 0.25, hz - ht * 1.1, x + wd * 0.45, hz);
  ctx.closePath();
  ctx.fill();
}

function drawIntro(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const hz = h * 0.58;
  const S = Math.min(1.6, w / 600);
  // sky: sunny, then darker once the gloom shows up
  const dark = t < 5 ? 0 : t < 13 ? Math.min(1, (t - 5) / 4) : Math.max(0.25, 1 - (t - 13) / 5);
  const gr = ctx.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, dark > 0.5 ? '#3a3a6a' : '#5fb0f0');
  gr.addColorStop(1, dark > 0.5 ? '#8a7aa0' : '#cfe8ff');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, w, hz);
  if (dark > 0) {
    ctx.fillStyle = `rgba(30,10,50,${dark * 0.45})`;
    ctx.fillRect(0, 0, w, hz);
  }
  ctx.fillStyle = '#fff4b0';
  ctx.beginPath();
  ctx.arc(w * 0.8, h * 0.18, 40, 0, Math.PI * 2);
  ctx.fill();

  // the old island (from the first game) gets smaller behind you; the new one shows up ahead
  if (t < 13) drawIslandSide(ctx, w * (0.12 - t * 0.012), hz, w * 0.35 * Math.max(0.3, 1 - t / 14), 90 * S * Math.max(0.3, 1 - t / 14), '#3f8a3a');
  const newIsland = t < 13 ? 0 : Math.min(1, (t - 13) / 6);
  if (newIsland > 0) drawIslandSide(ctx, w * (1.15 - 0.35 * newIsland), hz, w * (0.25 + 0.5 * newIsland), (60 + 160 * newIsland) * S, '#4f9a3f');

  drawSea(ctx, w, h, hz, dark > 0.5 ? '#1f5a90' : '#2a7ac0', t, t > 5 && t < 13 ? 6 : 3);

  // the ship
  let sx = w * 0.38, sy = hz + 20 + Math.sin(t * 2) * 4, tilt = Math.sin(t * 1.5) * 0.04;
  const broken = t > 11.6;
  if (t > 13) {
    // limping toward the beach, lower and lower in the water
    const f = Math.min(1, (t - 13) / 6.5);
    sx = w * (0.38 + 0.2 * f);
    sy += 10 * f;
    tilt = 0.08 + Math.sin(t * 2) * 0.03;
  }
  let sink = 0;
  if (t > 21) sink = Math.min(1, (t - 21) / 3);
  if (sink > 0) {
    sy += sink * 120 * S;
    tilt = 0.08 + sink * 0.4;
  }
  const shake = t > 11.3 && t < 12.2 ? (Math.random() - 0.5) * 14 : 0;
  ctx.save();
  // the sea covers the sinking ship: clip to above the waterline
  if (sink > 0) {
    ctx.beginPath();
    ctx.rect(0, 0, w, hz + 24);
    ctx.clip();
  }
  drawShipSide(ctx, sx + shake, sy + shake, S, tilt, broken, !broken, t, false);
  ctx.restore();
  if (t > 13 && t < 21) {
    // water spraying out of the hole
    for (let i = 0; i < 5; i++) {
      const k = (t * 2 + i * 0.2) % 1;
      ctx.fillStyle = `rgba(200,230,255,${1 - k})`;
      ctx.beginPath();
      ctx.arc(sx + 20 * S + k * 20 * S, sy - 4 * S - Math.sin(k * Math.PI) * 18 * S, 3 * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // the hero: on deck, then jumping onto the beach
  let hx = sx - 30 * S + shake, hy = sy - 14 * S + shake;
  if (t > 19.5) {
    const f = Math.min(1, (t - 19.5) / 1.2);
    const bx = w * 0.82, by = hz - 4;
    hx = hx + (bx - hx) * f;
    hy = hy + (by - hy) * f - Math.sin(f * Math.PI) * 60 * S;
  }
  const swing = t > 11 && t < 11.6 ? (t - 11) / 0.6 : 0;
  drawHeroSide(ctx, hx, hy, S, swing, t);

  // bubbles, then the gloom rising out of the water and throwing itself at you
  const gx = w * 0.62, gy = hz + 30;
  if (t > 5 && t < 8.5) {
    for (let i = 0; i < 10; i++) {
      const k = (t * 1.6 + i * 0.13) % 1;
      ctx.fillStyle = `rgba(150,90,200,${0.8 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(gx + Math.sin(i * 3.3) * 40, gy + 10 - k * 24, 3 + k * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (t > 8 && t < 11.3) {
    let x = gx, y = gy - Math.min(1, (t - 8) / 1.5) * 60 * S, r = 20 * S + Math.min(1, (t - 8) / 2) * 30 * S;
    if (t > 10) {
      const f = (t - 10) / 1.3;
      x = gx + (hx + 30 * S - gx) * f;
      y = y + (hy - 20 * S - y) * f;
      r *= 1 + f * 0.3;
    }
    drawSeaGloom(ctx, x, y, r, t);
  }
  if (t > 11.3 && t < 12.3) {
    // the gloom bursts apart
    const f = (t - 11.3) / 1;
    ctx.fillStyle = `rgba(255,255,255,${1 - f})`;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.fillStyle = `rgba(90,26,106,${1 - f})`;
      ctx.beginPath();
      ctx.arc(hx + 40 * S + Math.cos(a) * f * 140, hy - 20 * S + Math.sin(a) * f * 100, 8 * (1 - f) + 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (sink > 0 && sink < 1) {
    for (let i = 0; i < 6; i++) {
      const k = (t * 1.3 + i * 0.17) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(sx + Math.sin(i * 2.1) * 50 * S, hz + 22 - k * 20, 2 + k * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

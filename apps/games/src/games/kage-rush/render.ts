// Kage Rush drawing: everything is drawn in code on one canvas.
import { H, PX_PER_M, type Foe, type Run, type Solid } from './game';
import { feverTime, magnetTime, ZONE_LEN, ZONES, type Skin, type Zone } from './data';

const hash = (i: number, k = 0) => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
}

export interface View {
  ctx: CanvasRenderingContext2D;
  scale: number; // canvas pixels per world unit
  W: number; // view width in world units
  skin: Skin;
  demo: boolean;
  /** Draws friends in the world, just behind you. */
  friends?: (ctx: CanvasRenderingContext2D) => void;
}

/** Which zone the camera is in, and how far it has blended into the next one. */
function zoneAt(run: Run) {
  const m = Math.max(0, (run.camX + run.W * 0.28 - run.startX) / PX_PER_M);
  const i = Math.floor(m / ZONE_LEN);
  const into = m - i * ZONE_LEN;
  const blend = Math.max(0, (into - (ZONE_LEN - 40)) / 40);
  return { a: ZONES[i % ZONES.length], b: ZONES[(i + 1) % ZONES.length], aIdx: i % ZONES.length, t: blend };
}

export function draw(run: Run, v: View) {
  const { ctx, scale, W } = v;
  const z = zoneAt(run);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mix(z.a.sky[0], z.b.sky[0], z.t));
  sky.addColorStop(0.55, mix(z.a.sky[1], z.b.sky[1], z.t));
  sky.addColorStop(1, mix(z.a.sky[2], z.b.sky[2], z.t));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const camYOff = run.camY - (330 - H * 0.64); // how far the camera moved up/down from normal
  drawBackdrop(ctx, run, z.a, z.aIdx, W, camYOff, 1);
  if (z.t > 0) drawBackdrop(ctx, run, z.b, (z.aIdx + 1) % ZONES.length, W, camYOff, z.t);

  // world
  const sh = run.shake;
  const ox = sh ? (Math.random() - 0.5) * sh : 0;
  const oy = sh ? (Math.random() - 0.5) * sh : 0;
  ctx.save();
  ctx.translate(-run.camX + ox, -run.camY + oy);
  const zone = z.t > 0.5 ? z.b : z.a;
  for (const s of run.solids) if (s.x < run.camX + W + 50 && s.x + s.w > run.camX - 50) drawSolid(ctx, s, zone, run);
  // shadow bridge in Shadow Mode
  if (run.p.feverT > 0) {
    ctx.strokeStyle = `hsla(${(run.time * 300) % 360},100%,70%,.8)`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(run.camX, run.p.lastGroundY + 1);
    ctx.lineTo(run.camX + W, run.p.lastGroundY + 1);
    ctx.stroke();
  }
  for (const c of run.coins) if (Math.abs(c.x - run.camX - W / 2) < W) drawCoin(ctx, c.x, c.y, c.t + run.time, c.gold);
  for (const pw of run.powers) drawPower(ctx, pw.x, pw.y, pw.kind, run.time);
  for (const f of run.foes) if (f.x < run.camX + W + 100 && f.x > run.camX - 100) drawFoe(ctx, f, run.time, zone);
  for (const g of run.ghosts) {
    ctx.globalAlpha = (g.life / 0.3) * 0.45;
    drawNinja(ctx, g.x, g.y, g.pose, { slide: g.slide, air: false, wall: false, flip: 0, slash: 0, slashDir: 0, dash: true }, v.skin, g.color);
  }
  ctx.globalAlpha = 1;
  v.friends?.(ctx);
  drawPlayer(ctx, run, v);
  drawParticles(ctx, run);
  for (const t of run.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.font = `900 ${t.size}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawWeather(ctx, run, zone, W);

  // speed lines
  const fast = run.p.dashT > 0 || run.p.feverT > 0;
  if (fast) {
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      const y = hash(i, Math.floor(run.time * 30)) * H;
      const x = hash(i + 50, Math.floor(run.time * 30)) * W;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 60 + hash(i, 3) * 120, y);
      ctx.stroke();
    }
  }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, run.p.feverT > 0 ? 'rgba(80,20,140,.55)' : 'rgba(0,0,0,.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  if (run.flash > 0) {
    ctx.globalAlpha = Math.min(0.6, run.flash);
    ctx.fillStyle = run.flashColor;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (!v.demo) drawHud(ctx, run, W);
}

// ---------- backdrop ----------
function drawBackdrop(ctx: CanvasRenderingContext2D, run: Run, z: Zone, zi: number, W: number, camYOff: number, alpha: number) {
  ctx.globalAlpha = alpha;
  const t = run.time;
  // stars / sun / moon
  if (z.weather === 'rain' || z.weather === 'stars' || z.weather === 'snow') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 60; i++) {
      const x = (hash(i, 1) * W * 1.5 - run.camX * 0.01) % W;
      ctx.globalAlpha = alpha * (0.3 + 0.7 * Math.abs(Math.sin(t * 1.5 + i)));
      ctx.fillRect(x < 0 ? x + W : x, hash(i, 2) * H * 0.5, 1.6, 1.6);
    }
    ctx.globalAlpha = alpha;
  }
  const orbY = 90 - camYOff * 0.05;
  if (z.weather === 'leaves' || z.weather === 'embers') {
    const sun = ctx.createRadialGradient(W * 0.72, orbY + 40, 10, W * 0.72, orbY + 40, 110);
    sun.addColorStop(0, z.weather === 'leaves' ? 'rgba(255,240,180,1)' : 'rgba(255,200,120,1)');
    sun.addColorStop(0.35, z.weather === 'leaves' ? 'rgba(255,190,110,.7)' : 'rgba(255,90,30,.5)');
    sun.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(W * 0.72 - 120, orbY - 80, 240, 240);
  } else {
    ctx.fillStyle = 'rgba(255,255,240,.12)';
    ctx.beginPath();
    ctx.arc(W * 0.78, orbY, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = z.weather === 'stars' ? '#f0e8ff' : '#fff6e0';
    ctx.beginPath();
    ctx.arc(W * 0.78, orbY, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    ctx.beginPath();
    ctx.arc(W * 0.78 - 12, orbY - 8, 9, 0, Math.PI * 2);
    ctx.arc(W * 0.78 + 14, orbY + 12, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (z.weather === 'stars') {
    // aurora
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `hsla(${160 + k * 50},100%,65%,.13)`;
      ctx.lineWidth = 26;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 20) {
        const y = 70 + k * 26 + Math.sin(x * 0.01 + t * 0.6 + k) * 22 - camYOff * 0.05;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // far layer
  const farY = H * 0.62 - camYOff * 0.12;
  ctx.fillStyle = z.far;
  const px = run.camX * 0.08;
  if (zi === 0) {
    // skyscrapers
    const bw = 70;
    const i0 = Math.floor(px / bw) - 1;
    for (let i = i0; i < i0 + W / bw + 3; i++) {
      const x = i * bw - px;
      const h = 80 + hash(i, 4) * 150;
      const w = 50 + hash(i, 5) * 30;
      ctx.fillStyle = z.far;
      ctx.fillRect(x, farY - h, w, H);
      if (hash(i, 6) > 0.6) {
        ctx.fillRect(x + w / 2 - 1, farY - h - 20, 2, 20);
        ctx.fillStyle = hash(i, 7) > 0.5 ? '#ff3a5a' : '#3cf2ff';
        if (Math.sin(t * 3 + i) > 0) ctx.fillRect(x + w / 2 - 2, farY - h - 22, 4, 4);
      }
      ctx.fillStyle = 'rgba(255,220,150,.25)';
      for (let wy = farY - h + 10; wy < farY + 40; wy += 12)
        for (let wx = x + 6; wx < x + w - 6; wx += 10) if (hash(wx * 3.1, wy) > 0.72) ctx.fillRect(wx, wy, 4, 6);
    }
  } else {
    // mountains
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 20; x += 20) {
      const wx = (x + px) * 0.01;
      let y = farY - 60 - Math.abs(Math.sin(wx * 0.9)) * 90 - Math.sin(wx * 2.3) * 25;
      if (zi === 3) y = farY - 40 - Math.max(0, 160 - Math.abs(((x + px) % 1400) - 700) * 0.6) - Math.sin(wx * 3) * 10;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 20, H);
    ctx.fill();
    if (zi === 2 || zi === 4) {
      // snowy caps: the same ridge again, clipped to the tops
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W + 20, farY - 112);
      ctx.clip();
      ctx.fillStyle = zi === 2 ? 'rgba(255,255,255,.8)' : 'rgba(200,180,255,.35)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 20; x += 20) {
        const wx = (x + px) * 0.01;
        ctx.lineTo(x, farY - 60 - Math.abs(Math.sin(wx * 0.9)) * 90 - Math.sin(wx * 2.3) * 25);
      }
      ctx.lineTo(W + 20, H);
      ctx.fill();
      ctx.restore();
    }
    if (zi === 3) {
      // volcano glow
      for (let k = -1; k < W / 1400 + 1; k++) {
        const cx = k * 1400 + 700 - (px % 1400);
        const g = ctx.createRadialGradient(cx, farY - 200, 4, cx, farY - 200, 90);
        g.addColorStop(0, 'rgba(255,170,60,.9)');
        g.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - 90, farY - 290, 180, 180);
        ctx.fillStyle = 'rgba(60,40,40,.5)';
        for (let s = 0; s < 4; s++) {
          ctx.beginPath();
          ctx.arc(cx + Math.sin(t + s) * 10 + s * 8, farY - 220 - s * 26 - ((t * 20) % 26), 14 + s * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // mid layer
  const midY = H * 0.78 - camYOff * 0.3;
  const mx = run.camX * 0.3;
  ctx.fillStyle = z.mid;
  if (zi === 0) {
    const bw = 130;
    const i0 = Math.floor(mx / bw) - 1;
    for (let i = i0; i < i0 + W / bw + 3; i++) {
      const x = i * bw - mx;
      const h = 90 + hash(i, 8) * 140;
      const w = 90 + hash(i, 9) * 30;
      ctx.fillStyle = z.mid;
      ctx.fillRect(x, midY - h, w, H);
      if (hash(i, 10) > 0.4) {
        // neon sign
        const col = ['#ff3fa4', '#3cf2ff', '#ffe066', '#9dff6a'][Math.floor(hash(i, 11) * 4)];
        const on = Math.sin(t * 7 + i * 3) > -0.85;
        ctx.save();
        ctx.shadowColor = col;
        ctx.shadowBlur = on ? 14 : 0;
        ctx.strokeStyle = on ? col : 'rgba(120,120,140,.5)';
        ctx.lineWidth = 2.5;
        const sx = x + 12;
        const sy = midY - h + 20 + hash(i, 12) * 30;
        ctx.strokeRect(sx, sy, 26, 50);
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.fillStyle = on ? col : 'rgba(120,120,140,.5)';
        ctx.textAlign = 'center';
        const glyphs = ['忍', '影', '走', '風', '龍', '火'];
        ctx.fillText(glyphs[Math.floor(hash(i, 13) * glyphs.length)], sx + 13, sy + 22);
        ctx.fillText(glyphs[Math.floor(hash(i, 14) * glyphs.length)], sx + 13, sy + 44);
        ctx.restore();
      }
    }
  } else if (zi === 1) {
    // bamboo
    const bw = 34;
    const i0 = Math.floor(mx / bw) - 1;
    for (let i = i0; i < i0 + W / bw + 3; i++) {
      if (hash(i, 15) < 0.35) continue;
      const x = i * bw - mx + hash(i, 16) * 20;
      const sway = Math.sin(t * 1.2 + i) * 4;
      ctx.strokeStyle = z.mid;
      ctx.lineWidth = 6 + hash(i, 17) * 4;
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.quadraticCurveTo(x, midY - 100, x + sway, -10);
      ctx.stroke();
      ctx.fillStyle = z.mid;
      for (let y = midY + 20; y > 0; y -= 46) {
        ctx.fillRect(x - 5, y, 10, 3);
        if (hash(i, y) > 0.6) {
          ctx.beginPath();
          ctx.ellipse(x + 14 + sway, y - 6, 14, 3.5, -0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (zi === 2) {
    // pagodas and pines
    const bw = 220;
    const i0 = Math.floor(mx / bw) - 1;
    for (let i = i0; i < i0 + W / bw + 3; i++) {
      const x = i * bw - mx;
      ctx.fillStyle = z.mid;
      if (hash(i, 18) > 0.5) {
        const tiers = 3 + Math.floor(hash(i, 19) * 3);
        for (let k = 0; k < tiers; k++) {
          const w = 90 - k * 14;
          const y = midY - k * 34;
          ctx.fillRect(x - w / 2 + 12, y - 26, w - 24, 26);
          ctx.beginPath();
          ctx.moveTo(x - w / 2 - 8, y - 22);
          ctx.quadraticCurveTo(x, y - 46, x + w / 2 + 8, y - 22);
          ctx.lineTo(x + w / 2 - 6, y - 30);
          ctx.lineTo(x - w / 2 + 6, y - 30);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.6)';
          ctx.fillRect(x - w / 2 + 4, y - 32, w - 8, 3);
          ctx.fillStyle = z.mid;
        }
      } else {
        for (let k = 0; k < 3; k++) {
          const tx = x + k * 50;
          ctx.beginPath();
          ctx.moveTo(tx, midY - 130);
          ctx.lineTo(tx + 34, midY);
          ctx.lineTo(tx - 34, midY);
          ctx.fill();
        }
      }
      ctx.fillRect(x - 120, midY, bw + 20, H);
    }
  } else if (zi === 3) {
    // rock spires and banners
    const bw = 160;
    const i0 = Math.floor(mx / bw) - 1;
    for (let i = i0; i < i0 + W / bw + 3; i++) {
      const x = i * bw - mx;
      const h = 80 + hash(i, 20) * 140;
      ctx.fillStyle = z.mid;
      ctx.beginPath();
      ctx.moveTo(x - 40, H);
      ctx.lineTo(x - 18, midY - h);
      ctx.lineTo(x + 14, midY - h - 10);
      ctx.lineTo(x + 40, H);
      ctx.fill();
      if (hash(i, 21) > 0.5) {
        ctx.fillStyle = '#7a1010';
        const wave = Math.sin(t * 3 + i) * 4;
        ctx.beginPath();
        ctx.moveTo(x - 2, midY - h);
        ctx.lineTo(x + 24 + wave, midY - h + 4);
        ctx.lineTo(x + 20 + wave, midY - h + 40);
        ctx.lineTo(x - 2, midY - h + 36);
        ctx.fill();
      }
    }
    // lava glow at the bottom
    const lg = ctx.createLinearGradient(0, H - 80, 0, H);
    lg.addColorStop(0, 'rgba(255,80,20,0)');
    lg.addColorStop(1, 'rgba(255,100,20,.45)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, H - 80, W, 80);
  } else {
    // floating islands with torii gates
    const bw = 300;
    const i0 = Math.floor(mx / bw) - 1;
    for (let i = i0; i < i0 + W / bw + 3; i++) {
      const x = i * bw - mx;
      const y = midY - 60 - hash(i, 22) * 90 + Math.sin(t + i) * 6;
      ctx.fillStyle = z.mid;
      ctx.beginPath();
      ctx.moveTo(x - 60, y);
      ctx.lineTo(x + 60, y);
      ctx.lineTo(x + 10, y + 60);
      ctx.fill();
      if (hash(i, 23) > 0.4) {
        ctx.fillStyle = '#7a3aa8';
        ctx.fillRect(x - 24, y - 40, 5, 40);
        ctx.fillRect(x + 19, y - 40, 5, 40);
        ctx.fillRect(x - 32, y - 44, 64, 5);
        ctx.fillRect(x - 26, y - 32, 52, 3);
      }
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- world pieces ----------
function drawSolid(ctx: CanvasRenderingContext2D, s: Solid, z: Zone, run: Run) {
  if (s.broken) return;
  const bottom = Math.min(s.y + s.h, run.camY + H + 20);
  const h = bottom - s.y;
  if (s.kind === 'crate') {
    ctx.fillStyle = '#9a6a34';
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.strokeStyle = '#5a3a1a';
    ctx.lineWidth = 3;
    ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3);
    ctx.beginPath();
    ctx.moveTo(s.x + 4, s.y + 4);
    ctx.lineTo(s.x + s.w - 4, s.y + s.h - 4);
    ctx.moveTo(s.x + s.w - 4, s.y + 4);
    ctx.lineTo(s.x + 4, s.y + s.h - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    ctx.fillRect(s.x + 3, s.y + 3, s.w - 6, 4);
    return;
  }
  const wall = s.kind === 'wall';
  ctx.fillStyle = wall ? shade(z.plat, -10) : z.plat;
  ctx.fillRect(s.x, s.y, s.w, h);
  // windows / bricks
  const cols = Math.floor(s.w / 30);
  for (let r = 0; r * 34 + 30 < h; r++) {
    for (let c = 0; c < cols; c++) {
      const hv = hash(s.seed + r * 31 + c, 1);
      const wx = s.x + 12 + c * 30;
      const wy = s.y + 26 + r * 34;
      if (z.weather === 'rain' || z.weather === 'stars') {
        ctx.fillStyle = hv > 0.7 ? 'rgba(255,220,140,.55)' : 'rgba(255,255,255,.05)';
        ctx.fillRect(wx, wy, 12, 16);
      } else if (z.weather === 'embers') {
        if (hv > 0.85) {
          ctx.fillStyle = 'rgba(255,110,30,.55)';
          ctx.fillRect(wx, wy + 6, 16, 2);
        }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,.12)';
        ctx.fillRect(wx - 6, wy, 28, 2);
      }
    }
  }
  // roof band so rooftops stand out from the skyline
  ctx.fillStyle = 'rgba(255,255,255,.07)';
  ctx.fillRect(s.x, s.y, s.w, 14);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.fillRect(s.x, s.y + 14, s.w, 3);
  // edge trim
  ctx.save();
  ctx.shadowColor = z.platTop;
  ctx.shadowBlur = z.weather === 'rain' || z.weather === 'stars' || z.weather === 'embers' ? 12 : 0;
  ctx.fillStyle = z.platTop;
  if (z.weather === 'leaves') {
    // little temple roof edge
    ctx.fillRect(s.x - 6, s.y, s.w + 12, 7);
    ctx.fillStyle = '#2a1408';
    ctx.fillRect(s.x - 6, s.y + 7, s.w + 12, 3);
  } else if (z.weather === 'snow') {
    ctx.beginPath();
    ctx.moveTo(s.x - 3, s.y + 6);
    for (let x = 0; x <= s.w + 6; x += 12) ctx.lineTo(s.x - 3 + x, s.y + 6 + Math.sin(s.seed + x) * 3 + 3);
    ctx.lineTo(s.x + s.w + 3, s.y - 3);
    ctx.lineTo(s.x - 3, s.y - 3);
    ctx.fill();
  } else {
    ctx.fillRect(s.x, s.y, s.w, 4);
  }
  ctx.restore();
  if (wall) {
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.fillRect(s.x, s.y, 4, h);
  }
  // side edges so gaps read clearly
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillRect(s.x + s.w - 4, s.y, 4, h);
}

function shade(hex: string, amt: number) {
  const [r, g, b] = hexToRgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, gold: boolean) {
  const sx = Math.abs(Math.cos(t * 4));
  const r = gold ? 11 : 8;
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 3) * 2);
  if (gold) {
    ctx.shadowColor = '#fff2a0';
    ctx.shadowBlur = 12;
  }
  ctx.scale(Math.max(0.15, sx), 1);
  ctx.fillStyle = gold ? '#ffe74a' : '#f2b51c';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = gold ? '#fff8c0' : '#ffd96a';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = gold ? '#e0a010' : '#c48a10';
  ctx.fillRect(-r * 0.22, -r * 0.22, r * 0.44, r * 0.44); // square hole like an old coin
  ctx.restore();
}

const POWER_ICON: Record<string, [string, string]> = {
  magnet: ['🧲', '#ff6a8a'],
  shield: ['🛡️', '#7ae8ff'],
  double: ['x2', '#ffe066'],
  heart: ['❤️', '#ff6a7a'],
};
function drawPower(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, t: number) {
  const [icon, col] = POWER_ICON[kind];
  const yy = y + Math.sin(t * 3 + x) * 5;
  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.beginPath();
  ctx.arc(x, yy, 18 + Math.sin(t * 6) * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.font = kind === 'double' ? '900 15px system-ui, sans-serif' : '18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = col;
  ctx.fillText(icon, x, yy + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawFoe(ctx: CanvasRenderingContext2D, f: Foe, t: number, z: Zone) {
  ctx.save();
  switch (f.kind) {
    case 'spikes': {
      ctx.fillStyle = '#c8ccd8';
      ctx.strokeStyle = '#4a4e5c';
      ctx.lineWidth = 1.5;
      const n = Math.floor(f.w / 14);
      for (let i = 0; i < n; i++) {
        const x = f.x + i * 14 + (f.w - n * 14) / 2;
        ctx.beginPath();
        ctx.moveTo(x, f.y);
        ctx.lineTo(x + 7, f.y - 20);
        ctx.lineTo(x + 14, f.y);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#ff3a3a';
      for (let i = 0; i < n; i++) ctx.fillRect(f.x + i * 14 + (f.w - n * 14) / 2 + 6, f.y - 19, 2, 3);
      break;
    }
    case 'laser': {
      const top = f.y - 236;
      ctx.fillStyle = '#3a3e4c';
      ctx.fillRect(f.x - 34, top, 4, 236);
      ctx.fillRect(f.x + 30, top, 4, 236);
      ctx.fillRect(f.x - 38, top - 6, 76, 8);
      ctx.fillStyle = '#5a5e70';
      ctx.fillRect(f.x - 9, top + 2, 18, 10);
      const pulse = 0.7 + Math.sin(t * 30) * 0.3;
      ctx.shadowColor = '#ff2a3a';
      ctx.shadowBlur = 18;
      ctx.fillStyle = `rgba(255,40,60,${pulse})`;
      ctx.fillRect(f.x - 4, top + 12, 8, 236 - 12 - 34);
      ctx.fillStyle = 'rgba(255,230,230,.95)';
      ctx.fillRect(f.x - 1.5, top + 12, 3, 236 - 12 - 34);
      ctx.beginPath();
      ctx.arc(f.x, f.y - 34, 6 + pulse * 2, 0, Math.PI * 2);
      ctx.fillStyle = '#ff6a7a';
      ctx.fill();
      // "slide" floor arrows
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(255,80,90,${0.25 + 0.2 * Math.sin(t * 8)})`;
      ctx.fillRect(f.x - 30, f.y - 3, 60, 3);
      break;
    }
    case 'star': {
      ctx.translate(f.x, f.y);
      ctx.rotate(t * (f.reflected ? -30 : 20));
      ctx.fillStyle = f.reflected ? '#bfefff' : '#d8dce8';
      ctx.strokeStyle = '#2a2a3a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 ? 3 : 10;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2a2a3a';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'drone': {
      ctx.translate(f.x, f.y);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(-20, -14, 40, 3);
      // rotors
      const spin = Math.abs(Math.sin(t * 40));
      ctx.fillStyle = 'rgba(220,230,255,.6)';
      ctx.fillRect(-26 * spin - 12, -16, 52 * spin * 0.5, 2);
      ctx.fillRect(12 - 13 * spin, -16, 26 * spin, 2);
      ctx.fillStyle = '#5a6278';
      ctx.fillRect(-14, -16, 2, 6);
      ctx.fillRect(12, -16, 2, 6);
      ctx.fillStyle = '#7a849c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a2e3c';
      ctx.beginPath();
      ctx.ellipse(-4, 1, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = '#ff2a3a';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ff3a4a';
      ctx.beginPath();
      ctx.arc(-6, 1, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ninja': {
      ctx.translate(f.x, f.y);
      ctx.scale(-1, 1);
      const throwing = f.cd < 0.25;
      drawNinja(ctx, 0, 0, t * 2, { slide: false, air: false, wall: false, flip: 0, slash: 0, slashDir: 0, dash: false, idle: true, throwArm: throwing }, ENEMY);
      break;
    }
    case 'oni': {
      ctx.translate(f.x, f.y);
      if (f.king) {
        ctx.scale(1.5, 1.5);
        ctx.fillStyle = '#ffd23f'; // the crown
        ctx.fillRect(-11, -92, 22, 7);
        for (const q of [-11, -3, 5]) ctx.fillRect(q, -99, 6, 8);
      }
      const bob = Math.sin(t * 6) * 2;
      // legs
      ctx.fillStyle = '#4a1a2a';
      ctx.fillRect(-18, -22, 12, 22);
      ctx.fillRect(6, -22, 12, 22);
      // body
      ctx.fillStyle = z.weather === 'snow' ? '#3a6ad8' : '#c8303a';
      ctx.beginPath();
      ctx.ellipse(0, -46 + bob, 26, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8c070';
      ctx.fillRect(-26, -32 + bob, 52, 7);
      // head and horns
      ctx.fillStyle = '#f4e8d0';
      ctx.beginPath();
      ctx.moveTo(-14, -76 + bob);
      ctx.lineTo(-20, -96 + bob);
      ctx.lineTo(-6, -80 + bob);
      ctx.moveTo(14, -76 + bob);
      ctx.lineTo(20, -96 + bob);
      ctx.lineTo(6, -80 + bob);
      ctx.fill();
      ctx.fillStyle = z.weather === 'snow' ? '#3a6ad8' : '#c8303a';
      ctx.beginPath();
      ctx.arc(0, -72 + bob, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(-9, -76 + bob, 6, 3);
      ctx.fillRect(3, -76 + bob, 6, 3);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-7, -66 + bob, 3, 4);
      ctx.fillRect(4, -66 + bob, 3, 4);
      // club
      ctx.save();
      ctx.translate(-22, -50 + bob);
      ctx.rotate(-0.6 + Math.sin(t * 4) * 0.3);
      ctx.fillStyle = '#5a3a1a';
      ctx.fillRect(-4, -40, 9, 44);
      ctx.fillStyle = '#7a5a3a';
      ctx.fillRect(-7, -48, 15, 22);
      ctx.fillStyle = '#c8ccd8';
      for (let i = 0; i < 3; i++) ctx.fillRect(-10, -44 + i * 7, 3, 3);
      ctx.restore();
      // hp pips
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < f.hp ? '#ff4a5a' : 'rgba(0,0,0,.4)';
        ctx.fillRect(-15 + i * 11, -110, 9, 5);
      }
      break;
    }
  }
  ctx.restore();
}

const ENEMY: Skin = { id: 'enemy', name: '', cost: 0, body: '#5a1020', trim: '#1a0408', scarf: '#1a0408', eye: '#ff3a3a', skin: '#c99a72' };

interface Pose {
  slide: boolean;
  air: boolean;
  wall: boolean;
  flip: number;
  slash: number;
  slashDir: number;
  dash: boolean;
  idle?: boolean;
  throwArm?: boolean;
  vy?: number;
}

function limb(ctx: CanvasRenderingContext2D, x: number, y: number, a1: number, a2: number, l1: number, l2: number) {
  const kx = x + Math.sin(a1) * l1;
  const ky = y + Math.cos(a1) * l1;
  const fx = kx + Math.sin(a1 + a2) * l2;
  const fy = ky + Math.cos(a1 + a2) * l2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(kx, ky);
  ctx.lineTo(fx, fy);
  ctx.stroke();
  return [fx, fy];
}

/** Draws a ninja with feet at (x, y), facing right. */
export function drawNinja(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number, pose: Pose, skin: Skin, tint?: string) {
  ctx.save();
  ctx.translate(x, y);
  const body = tint ?? skin.body;
  const trim = tint ?? skin.trim;
  if (pose.slide) {
    ctx.translate(-4, -2);
    ctx.rotate(-1.15);
    ctx.translate(0, 2);
  } else if (pose.flip > 0) {
    ctx.translate(0, -27);
    ctx.rotate(-pose.flip);
    ctx.translate(0, 27);
  }
  const lean = pose.dash ? 0.45 : pose.wall ? -0.15 : pose.idle ? 0 : 0.18;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  // legs
  ctx.strokeStyle = body;
  ctx.lineWidth = 7;
  const s = Math.sin(phase);
  let la1: number, la2: number, lb1: number, lb2: number;
  if (pose.slide) {
    la1 = 0.2;
    la2 = 0;
    lb1 = 0.5;
    lb2 = -0.6;
  } else if (pose.air && !pose.wall) {
    const up = (pose.vy ?? 0) < 0;
    la1 = up ? 1.3 : 0.6;
    la2 = up ? -1.9 : -1.0;
    lb1 = up ? 0.3 : -0.3;
    lb2 = up ? -1.4 : -0.4;
  } else if (pose.idle) {
    la1 = 0.15;
    la2 = 0;
    lb1 = -0.15;
    lb2 = 0;
  } else {
    la1 = s * 0.95;
    la2 = -Math.max(0, -Math.cos(phase)) * 1.4 - 0.15;
    lb1 = -s * 0.95;
    lb2 = -Math.max(0, Math.cos(phase)) * 1.4 - 0.15;
  }
  const bob = pose.slide || pose.air || pose.idle ? 0 : Math.abs(Math.cos(phase)) * 2;
  ctx.translate(0, -bob);
  ctx.strokeStyle = shadeColor(body);
  limb(ctx, 0, -20, lb1, lb2, 10, 11);
  ctx.strokeStyle = body;
  limb(ctx, 0, -20, la1, la2, 10, 11);

  ctx.save();
  ctx.translate(0, -20);
  ctx.rotate(lean);
  // back arm
  ctx.strokeStyle = shadeColor(body);
  ctx.lineWidth = 5.5;
  const armSwing = pose.idle ? 0.2 : pose.air ? -2.4 : -s * 1.1;
  limb(ctx, 0, -16, Math.PI + armSwing * -1 + 0.4, 0.8, 8, 8);
  // sword on back
  if (pose.slash <= 0) {
    ctx.strokeStyle = '#2a2a2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(7, -27);
    ctx.stroke();
    ctx.strokeStyle = '#c8a040';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(5, -24);
    ctx.lineTo(9, -30);
    ctx.stroke();
  }
  // torso
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-7.5, -22, 15, 24, 1.5);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-7, -4, 14, 3.5); // belt
  // head
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-8, -39, 18, 17, 2.5); // a square block head
  ctx.fill();
  ctx.fillStyle = shadeColor(body);
  ctx.fillRect(-8, -37, 3, 14);
  ctx.fillStyle = tint ?? skin.skin;
  ctx.beginPath();
  ctx.roundRect(1, -34, 9, 6, 2);
  ctx.fill();
  ctx.fillStyle = tint ?? skin.eye;
  if (!tint) {
    ctx.shadowColor = skin.eye;
    ctx.shadowBlur = 6;
  }
  ctx.fillRect(5, -32.5, 4, 2);
  ctx.shadowBlur = 0;
  ctx.fillStyle = trim;
  ctx.fillRect(-9, -38, 20, 3.4); // headband
  // front arm
  ctx.strokeStyle = body;
  ctx.lineWidth = 5.5;
  if (pose.slash > 0) {
    const k = 1 - pose.slash / 0.2;
    const a0 = pose.slashDir ? -2.4 : -0.2;
    const a1 = pose.slashDir ? -0.2 : -2.4;
    const a = a0 + (a1 - a0) * Math.min(1, k * 1.6);
    const hx = Math.cos(a) * 14;
    const hy = -16 + Math.sin(a) * 14;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    // katana
    ctx.strokeStyle = '#e8eef8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(a) * 34, hy + Math.sin(a) * 34);
    ctx.stroke();
    // slash arc
    ctx.globalAlpha = 0.8 * (pose.slash / 0.2);
    const g = ctx.createRadialGradient(0, -16, 20, 0, -16, 62);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.75, 'rgba(200,240,255,.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -16, 62, Math.min(a0, a), Math.max(a0, a));
    ctx.arc(0, -16, 24, Math.max(a0, a), Math.min(a0, a), true);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (pose.throwArm) {
    limb(ctx, 0, -16, -2.2, 0, 8, 8);
  } else {
    const swing = pose.idle ? -0.2 : pose.air ? -2.6 : s * 1.1;
    limb(ctx, 0, -16, Math.PI + swing * -1 - 0.4 + (pose.dash ? -1.2 : 0), 0.8, 8, 8);
  }
  ctx.restore();
  ctx.restore();
}

function shadeColor(c: string) {
  if (c.startsWith('#') && c.length === 7) return shade(c, -28);
  return c;
}

function drawPlayer(ctx: CanvasRenderingContext2D, run: Run, v: View) {
  const p = run.p;
  if (run.over) {
    // a puff of smoke where the ninja was, then a log (the classic ninja escape)
    if (run.overT < 3) {
      ctx.save();
      ctx.translate(p.x, p.y - 10 + Math.min(run.overT, 0.5) * 20);
      ctx.rotate(0.3);
      ctx.fillStyle = '#8a5a2a';
      ctx.fillRect(-16, -8, 32, 16);
      ctx.fillStyle = '#c89a5a';
      ctx.beginPath();
      ctx.ellipse(16, 0, 4, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }
  if (p.inv > 0 && !v.demo && Math.floor(run.time * 20) % 2 === 0) ctx.globalAlpha = 0.35;
  const sliding = p.slideT > 0;
  const h = sliding ? 26 : 54;
  // scarf
  const ax = p.x - 6;
  const ay = p.y - h + (sliding ? 8 : 10);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pts = p.scarf;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    ctx.strokeStyle = v.skin.scarf === 'rainbow' ? `hsl(${(run.time * 200 + i * 40) % 360},100%,60%)` : v.skin.scarf;
    ctx.lineWidth = 5 - i * 0.35;
    ctx.beginPath();
    ctx.moveTo(ax + a.x, ay + a.y);
    ctx.lineTo(ax + b.x, ay + b.y);
    ctx.stroke();
  }
  // Shadow Mode aura
  if (p.feverT > 0) {
    const g = ctx.createRadialGradient(p.x, p.y - 27, 5, p.x, p.y - 27, 55);
    g.addColorStop(0, 'rgba(200,140,255,.5)');
    g.addColorStop(1, 'rgba(120,40,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - 60, p.y - 90, 120, 120);
  }
  drawNinja(
    ctx,
    p.x,
    p.y,
    p.wall ? run.time * 30 : p.runPhase,
    { slide: sliding, air: !p.onGround && !p.wall, wall: !!p.wall, flip: p.flip, slash: p.slashT, slashDir: p.slashDir, dash: p.dashT > 0, vy: p.vy },
    v.skin,
  );
  ctx.globalAlpha = 1;
  if (p.shield) {
    ctx.save();
    ctx.strokeStyle = 'rgba(122,232,255,.85)';
    ctx.fillStyle = 'rgba(122,232,255,.12)';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#7ae8ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y - h / 2, h / 2 + 14 + Math.sin(run.time * 8) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (p.magnetT > 0) {
    ctx.strokeStyle = `rgba(255,106,138,${0.3 + 0.2 * Math.sin(run.time * 10)})`;
    ctx.lineWidth = 2;
    const r = 40 + ((run.time * 80) % 40);
    ctx.beginPath();
    ctx.arc(p.x, p.y - h / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, run: Run) {
  for (const q of run.parts) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = a;
    if (q.kind === 'ring') {
      ctx.strokeStyle = q.color;
      ctx.lineWidth = 3 * a;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (q.kind === 'spark') {
      ctx.strokeStyle = q.color;
      ctx.lineWidth = q.r;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03);
      ctx.stroke();
    } else if (q.kind === 'shard') {
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(q.rot ?? 0);
      ctx.fillStyle = q.color;
      ctx.fillRect(-q.r / 2, -q.r / 4, q.r, q.r / 2);
      ctx.restore();
    } else {
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.kind === 'smoke' ? q.r * (1.6 - a * 0.6) : q.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawWeather(ctx: CanvasRenderingContext2D, run: Run, z: Zone, W: number) {
  const t = run.time;
  const n = z.weather === 'rain' ? 90 : 45;
  for (let i = 0; i < n; i++) {
    const seedX = hash(i, 30) * (W + 200);
    const speed = 0.6 + hash(i, 31) * 0.8;
    if (z.weather === 'rain') {
      const y = ((hash(i, 32) * H + t * 700 * speed) % (H + 40)) - 20;
      const x = (((seedX - run.camX * 1.1 - t * 120) % (W + 200)) + W + 200) % (W + 200) - 100;
      ctx.strokeStyle = 'rgba(170,200,255,.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 16);
      ctx.stroke();
    } else {
      const fall = z.weather === 'embers' ? -60 : z.weather === 'stars' ? 10 : 60;
      const y = ((((hash(i, 32) * H + t * fall * speed) % (H + 40)) + H + 40) % (H + 40)) - 20;
      const x = (((seedX - run.camX * 0.9 + Math.sin(t + i) * 20) % (W + 200)) + W + 200) % (W + 200) - 100;
      if (z.weather === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + hash(i, 33) * 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (z.weather === 'leaves') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 2 + i);
        ctx.fillStyle = hash(i, 34) > 0.5 ? 'rgba(255,150,170,.8)' : 'rgba(255,190,90,.8)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (z.weather === 'embers') {
        ctx.fillStyle = `rgba(255,${120 + Math.floor(hash(i, 35) * 100)},40,${0.5 + 0.5 * Math.sin(t * 5 + i)})`;
        ctx.fillRect(x, y, 2.5, 2.5);
      } else {
        ctx.fillStyle = `rgba(220,200,255,${0.3 + 0.4 * Math.sin(t * 3 + i)})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
}

// ---------- HUD ----------
function drawHud(ctx: CanvasRenderingContext2D, run: Run, W: number) {
  const p = run.p;
  ctx.textAlign = 'left';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,.6)';
  // distance
  ctx.font = '900 28px ui-rounded, system-ui, sans-serif';
  const dist = `${run.meters} m`;
  ctx.strokeText(dist, 14, 36);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(dist, 14, 36);
  // coins
  drawCoin(ctx, 24, 56, 0, false);
  ctx.font = '800 18px ui-rounded, system-ui, sans-serif';
  ctx.strokeText(String(run.coinsGot), 38, 62);
  ctx.fillStyle = '#ffd36b';
  ctx.fillText(String(run.coinsGot), 38, 62);
  // hearts
  for (let i = 0; i < p.maxHearts; i++) drawHeart(ctx, 22 + i * 24, 84, i < p.hearts);
  // timers (below the Ki bar)
  let tx = 18;
  const timers: [string, number, number, string][] = [];
  if (p.magnetT > 0) timers.push(['🧲', p.magnetT, magnetTime(run.lv.magnet), '#ff6a8a']);
  if (p.doubleT > 0) timers.push(['x2', p.doubleT, 10, '#ffe066']);
  if (p.feverT > 0) timers.push(['🔥', p.feverT, feverTime(run.lv.ki), '#b48cff']);
  for (const [icon, left, max, col] of timers) {
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath();
    ctx.arc(tx + 10, 146, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tx + 10, 146, 13, -Math.PI / 2, -Math.PI / 2 + (left / max) * Math.PI * 2);
    ctx.stroke();
    ctx.font = icon === 'x2' ? '900 11px system-ui' : '13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText(icon, tx + 10, 147);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    tx += 32;
  }
  // combo
  if (run.combo > 1) {
    ctx.textAlign = 'center';
    ctx.font = `900 ${22 + Math.min(run.combo, 10) * 2}px ui-rounded, system-ui, sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,.6)';
    const txt = `${run.combo}x COMBO`;
    ctx.strokeText(txt, W / 2, 40);
    ctx.fillStyle = `hsl(${40 + run.combo * 8},100%,65%)`;
    ctx.fillText(txt, W / 2, 40);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.fillRect(W / 2 - 50, 48, 100 * (run.comboT / 2.2), 3);
  }
  // ki meter and dash under the hearts (the bottom is for thumbs on phones)
  const by = 118;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath();
  ctx.roundRect(14, by - 8, 150, 14, 7);
  ctx.fill();
  const full = p.ki >= 1;
  const kiCol = full ? `hsl(${(run.time * 300) % 360},100%,65%)` : '#b48cff';
  ctx.fillStyle = p.feverT > 0 ? '#e0c8ff' : kiCol;
  const kw = p.feverT > 0 ? 146 * (p.feverT / feverTime(run.lv.ki)) : 146 * p.ki;
  ctx.beginPath();
  ctx.roundRect(16, by - 6, Math.max(0.1, kw), 10, 5);
  ctx.fill();
  ctx.font = '900 11px ui-rounded, system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(full ? 'KI FULL! E = SHADOW MODE' : p.feverT > 0 ? 'SHADOW MODE' : 'KI', 20, by - 12);
  // dash
  const dx = 186;
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath();
  ctx.arc(dx, by - 2, 14, 0, Math.PI * 2);
  ctx.fill();
  const ready = p.dashCd <= 0;
  ctx.strokeStyle = ready ? '#9fe8ff' : 'rgba(159,232,255,.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(dx, by - 2, 14, -Math.PI / 2, -Math.PI / 2 + (1 - p.dashCd / run.dashMax) * Math.PI * 2);
  ctx.stroke();
  ctx.font = '14px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.globalAlpha = ready ? 1 : 0.5;
  ctx.fillText('💨', dx, by - 1);
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, full: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = full ? '#ff4a5a' : 'rgba(0,0,0,.45)';
  ctx.strokeStyle = 'rgba(0,0,0,.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-12, -2, -7, -11, 0, -5);
  ctx.bezierCurveTo(7, -11, 12, -2, 0, 7);
  ctx.fill();
  ctx.stroke();
  if (full) {
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath();
    ctx.arc(-4, -3, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}


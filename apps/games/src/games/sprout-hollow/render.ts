// Sprout Hollow drawing: every plant and decoration is drawn in code.
// Each one is drawn around its base point, in a 60-unit tile scaled to the real tile size.
import type { Plant, Tile } from './index';
import { plantById } from './data';

export interface Scene {
  ctx: CanvasRenderingContext2D;
  T: number;
  time: number;
  night: number;
  tileAt: (c: number, r: number) => Tile | null;
}

const LEAF = '#4fae45';
const LEAF2 = '#3d9139';
const STEM = '#3f8f3a';

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  ctx.fill();
}
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
  ctx.fill();
}
function stem(ctx: CanvasRenderingContext2D, h: number, w = 2.4, bend = 0) {
  ctx.strokeStyle = STEM;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(bend, -h / 2, 0, -h);
  ctx.stroke();
}
function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, color = LEAF) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.35, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.35, 0, 0);
  ctx.fill();
  ctx.restore();
}
function shadow(ctx: CanvasRenderingContext2D, w: number) {
  ctx.fillStyle = 'rgba(30,40,10,.22)';
  ell(ctx, 0, 1, w, w * 0.32);
}
function petals(ctx: CanvasRenderingContext2D, cx: number, cy: number, n: number, dist: number, rx: number, ry: number, color: string | ((i: number) => string), spin = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + spin;
    ctx.fillStyle = typeof color === 'string' ? color : color(i);
    ell(ctx, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, rx, ry, a);
  }
}
function starShape(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const rr = k % 2 ? r * 0.45 : r;
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawPlant(sc: Scene, p: Plant, x: number, y: number) {
  const { ctx, T, time } = sc;
  const def = plantById(p.id);
  const s = T / 46;
  const pop = 1 + Math.sin(p.pop * Math.PI) * 0.25;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * pop, s * (2 - pop));
  const sway = Math.sin(time * 1.4 + p.seed * 6) * 0.06;

  if (p.stage === 0) {
    ctx.fillStyle = '#7a4f2c';
    ell(ctx, 0, -2, 10, 4);
    ctx.fillStyle = '#e8c88a';
    circle(ctx, -4, -3, 1.6);
    circle(ctx, 1, -4, 1.6);
    circle(ctx, 5, -2, 1.6);
    ctx.restore();
    return;
  }
  if (p.stage === 1) {
    shadow(ctx, 8);
    ctx.rotate(sway);
    stem(ctx, 10, 2.2);
    leaf(ctx, 0, -9, -2.6, 9);
    leaf(ctx, 0, -9, -0.5, 9);
    ctx.restore();
    return;
  }
  const bud = p.stage === 2;
  switch (def.look) {
    case 'daisy':
    case 'tulip':
    case 'moon':
    case 'rainbow': {
      shadow(ctx, 10);
      ctx.rotate(sway);
      const h = def.look === 'tulip' ? 32 : def.look === 'rainbow' ? 36 : 30;
      stem(ctx, bud ? h * 0.8 : h);
      leaf(ctx, 0, -8, -2.5, 12);
      leaf(ctx, 0, -12, -0.6, 12, LEAF2);
      const top = -(bud ? h * 0.8 : h);
      if (bud) {
        ctx.fillStyle = '#6cc25a';
        ell(ctx, 0, top - 2, 4, 6);
        ctx.fillStyle = def.look === 'rainbow' ? `hsl(${(time * 60) % 360} 85% 65%)` : def.color;
        ell(ctx, 0, top - 4, 3, 4);
        break;
      }
      if (def.look === 'daisy') {
        petals(ctx, 0, top, 11, 7, 6, 2.6, def.color);
        ctx.fillStyle = def.center!;
        circle(ctx, 0, top, 4.2);
      } else if (def.look === 'tulip') {
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.moveTo(-8, top - 12);
        ctx.lineTo(-4, top - 6);
        ctx.lineTo(0, top - 13);
        ctx.lineTo(4, top - 6);
        ctx.lineTo(8, top - 12);
        ctx.quadraticCurveTo(10, top + 4, 0, top + 3);
        ctx.quadraticCurveTo(-10, top + 4, -8, top - 12);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.25)';
        ell(ctx, -3, top - 4, 2, 4);
      } else if (def.look === 'moon') {
        ctx.save();
        ctx.translate(0, top);
        ctx.rotate(time * 0.2);
        ctx.fillStyle = def.color;
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(5, -6, 0, -13);
          ctx.quadraticCurveTo(-5, -6, 0, 0);
          ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = def.center!;
        circle(ctx, 0, top, 3.5);
      } else {
        // rainbow rose: layered swirls of shifting color
        const hue = (time * 50 + p.seed * 360) % 360;
        petals(ctx, 0, top, 7, 6, 6.5, 4.5, (i) => `hsl(${(hue + i * 50) % 360} 85% 62%)`);
        petals(ctx, 0, top, 5, 3, 4.5, 3.4, (i) => `hsl(${(hue + 180 + i * 60) % 360} 90% 70%)`, 0.5);
        ctx.fillStyle = `hsl(${(hue + 90) % 360} 90% 80%)`;
        circle(ctx, 0, top, 2.6);
      }
      break;
    }
    case 'carrot': {
      shadow(ctx, 9);
      ctx.save();
      ctx.rotate(sway * 1.4);
      const n = bud ? 4 : 6;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.32;
        ctx.strokeStyle = i % 2 ? LEAF : LEAF2;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -3);
        const L = bud ? 16 : 24;
        ctx.lineTo(Math.cos(a) * L, -3 + Math.sin(a) * L);
        ctx.stroke();
        ctx.fillStyle = i % 2 ? LEAF : LEAF2;
        circle(ctx, Math.cos(a) * L, -3 + Math.sin(a) * L, 3);
      }
      ctx.restore();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      const w = bud ? 4 : 7;
      ctx.moveTo(-w, -4);
      ctx.lineTo(w, -4);
      ctx.lineTo(0, 4);
      ctx.fill();
      break;
    }
    case 'sunflower': {
      shadow(ctx, 11);
      ctx.rotate(sway * 0.6);
      const h = bud ? 38 : 52;
      stem(ctx, h, 3.4);
      leaf(ctx, 0, -14, -2.7, 16);
      leaf(ctx, 0, -24, -0.4, 16, LEAF2);
      if (bud) {
        ctx.fillStyle = '#6cc25a';
        circle(ctx, 0, -h, 6);
        ctx.fillStyle = def.color;
        petals(ctx, 0, -h, 8, 6, 3, 1.6, def.color);
        break;
      }
      petals(ctx, 0, -h, 14, 11, 7, 3, def.color);
      petals(ctx, 0, -h, 14, 8, 5, 2.2, '#ffa91a', 0.22);
      ctx.fillStyle = def.center!;
      circle(ctx, 0, -h, 7);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      for (let i = 0; i < 6; i++) circle(ctx, Math.cos(i) * 3.5, -h + Math.sin(i * 2) * 3.5, 1);
      break;
    }
    case 'berry': {
      shadow(ctx, 15);
      const sz = bud ? 0.8 : 1;
      ctx.fillStyle = LEAF2;
      circle(ctx, -8 * sz, -9 * sz, 9 * sz);
      circle(ctx, 8 * sz, -9 * sz, 9 * sz);
      ctx.fillStyle = LEAF;
      circle(ctx, 0, -15 * sz, 11 * sz);
      if (bud) {
        ctx.fillStyle = '#fff';
        for (const [bx, by] of [[-6, -14], [5, -18], [7, -8]]) circle(ctx, bx, by, 1.8);
      } else {
        for (const [bx, by] of [[-9, -10], [-3, -19], [5, -13], [10, -7], [1, -6], [8, -20]]) {
          ctx.fillStyle = def.color;
          ell(ctx, bx, by, 2.8, 3.3);
          ctx.fillStyle = '#ffe9a8';
          circle(ctx, bx - 0.8, by - 0.5, 0.5);
          circle(ctx, bx + 0.9, by + 0.6, 0.5);
          ctx.fillStyle = '#2f7d2f';
          ell(ctx, bx, by - 3, 1.8, 0.9);
        }
      }
      break;
    }
    case 'lavender': {
      shadow(ctx, 12);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = (i - 2) * 0.22 + sway;
        const L = (bud ? 20 : 30) - Math.abs(i - 2) * 3;
        ctx.save();
        ctx.rotate(a);
        stem(ctx, L, 1.8);
        ctx.fillStyle = bud ? '#8bc47a' : i % 2 ? def.color : '#8f5fe8';
        for (let k = 0; k < (bud ? 3 : 5); k++) ell(ctx, 0, -L + k * 3.2, 2.6, 2);
        ctx.restore();
      }
      leaf(ctx, 0, -2, -2.8, 10);
      leaf(ctx, 0, -2, -0.3, 10);
      break;
    }
    case 'pumpkin': {
      shadow(ctx, 16);
      ctx.strokeStyle = LEAF2;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, -2);
      ctx.bezierCurveTo(-20, -12, -8, -16, -12, -8);
      ctx.stroke();
      leaf(ctx, 6, -4, -0.4, 14);
      const sz = bud ? 0.55 : 1;
      ctx.fillStyle = bud ? '#9bd36a' : def.color;
      ell(ctx, -6 * sz, -8 * sz, 7 * sz, 8 * sz);
      ell(ctx, 6 * sz, -8 * sz, 7 * sz, 8 * sz);
      ctx.fillStyle = bud ? '#b4e07e' : '#ffa53f';
      ell(ctx, 0, -8 * sz, 7 * sz, 9 * sz);
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-1.5, -19 * sz, 3, 4 * sz);
      break;
    }
    case 'tree': {
      shadow(ctx, 14);
      ctx.rotate(sway * 0.3);
      const h = bud ? 22 : 30;
      ctx.fillStyle = '#8a5b34';
      ctx.fillRect(-2.5, -h, 5, h);
      ctx.fillStyle = LEAF2;
      circle(ctx, 0, -h - 8, bud ? 13 : 17);
      ctx.fillStyle = LEAF;
      circle(ctx, -4, -h - 12, bud ? 8 : 11);
      if (!bud) {
        ctx.fillStyle = def.color;
        for (const [sx, sy, i] of [[-9, -h - 6, 0], [7, -h - 13, 1], [3, -h - 1, 2], [-3, -h - 18, 3]]) {
          const tw = 0.85 + 0.15 * Math.sin(time * 3 + i + p.seed * 9);
          starShape(ctx, sx, sy, 4 * tw);
        }
      }
      break;
    }
  }
  ctx.restore();
}

export function drawDecor(sc: Scene, id: string, x: number, y: number, c: number, r: number) {
  const { ctx, T, time } = sc;
  const s = T / 50;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  switch (id) {
    case 'path': {
      ctx.fillStyle = 'rgba(40,40,30,.18)';
      ell(ctx, 1, -13, 15, 9);
      ctx.fillStyle = '#c9c3b5';
      ell(ctx, 0, -15, 14, 8.5);
      ctx.fillStyle = '#dcd6c8';
      ell(ctx, -3, -17, 7, 3.5);
      ctx.fillStyle = '#c3bcad';
      ell(ctx, -16, -3, 5, 3);
      ell(ctx, 15, -27, 4, 2.5);
      break;
    }
    case 'fence': {
      const L = sc.tileAt(c - 1, r)?.decor === 'fence';
      const R = sc.tileAt(c + 1, r)?.decor === 'fence';
      const U = sc.tileAt(c, r - 1)?.decor === 'fence';
      const D = sc.tileAt(c, r + 1)?.decor === 'fence';
      ctx.fillStyle = '#b78450';
      if (L) {
        ctx.fillRect(-30, -22, 30, 4);
        ctx.fillRect(-30, -12, 30, 4);
      }
      if (R) {
        ctx.fillRect(0, -22, 30, 4);
        ctx.fillRect(0, -12, 30, 4);
      }
      if (U) ctx.fillRect(-2, -60, 4, 40);
      if (!L && !R && !U && !D) {
        ctx.fillRect(-14, -22, 28, 4);
        ctx.fillRect(-14, -12, 28, 4);
      }
      ctx.fillStyle = 'rgba(40,30,10,.2)';
      ell(ctx, 0, 0, 6, 2);
      ctx.fillStyle = '#9a6a3a';
      ctx.beginPath();
      ctx.moveTo(-3.5, 0);
      ctx.lineTo(-3.5, -26);
      ctx.lineTo(0, -30);
      ctx.lineTo(3.5, -26);
      ctx.lineTo(3.5, 0);
      ctx.fill();
      if (D) {
        ctx.fillStyle = '#b78450';
        ctx.fillRect(-2, -18, 4, 38);
      }
      break;
    }
    case 'mushroom': {
      for (const [mx, my, m] of [[-9, -2, 1], [7, -8, 0.8], [2, 4, 0.6]] as const) {
        ctx.fillStyle = 'rgba(30,40,10,.2)';
        ell(ctx, mx, my + 1, 6 * m, 2 * m);
        ctx.fillStyle = '#f5ead6';
        ctx.fillRect(mx - 2.5 * m, my - 9 * m, 5 * m, 9 * m);
        ctx.fillStyle = '#e8463c';
        ctx.beginPath();
        ctx.ellipse(mx, my - 9 * m, 9 * m, 7 * m, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#fff';
        circle(ctx, mx - 3 * m, my - 12 * m, 1.6 * m);
        circle(ctx, mx + 3.5 * m, my - 11 * m, 1.3 * m);
        circle(ctx, mx, my - 14.5 * m, 1.1 * m);
      }
      break;
    }
    case 'lantern': {
      ctx.fillStyle = 'rgba(30,40,10,.22)';
      ell(ctx, 0, 0, 8, 2.5);
      ctx.fillStyle = '#4a4a52';
      ctx.fillRect(-2, -34, 4, 34);
      ctx.fillRect(-6, -2, 12, 3);
      ctx.fillStyle = '#3a3a42';
      ctx.fillRect(-7, -50, 14, 3);
      ctx.beginPath();
      ctx.moveTo(-8, -50);
      ctx.lineTo(0, -57);
      ctx.lineTo(8, -50);
      ctx.fill();
      const lit = 0.5 + sc.night * 0.5;
      ctx.fillStyle = `rgba(255,${200 + 30 * lit},${110 + 40 * lit},1)`;
      ctx.fillRect(-5, -47, 10, 12);
      ctx.fillStyle = '#3a3a42';
      ctx.fillRect(-6, -36, 12, 2);
      ctx.fillRect(-0.7, -47, 1.4, 12);
      break;
    }
    case 'bench': {
      ctx.fillStyle = 'rgba(30,40,10,.22)';
      ell(ctx, 0, 0, 22, 4);
      ctx.fillStyle = '#5a3d24';
      ctx.fillRect(-18, -12, 3, 12);
      ctx.fillRect(15, -12, 3, 12);
      ctx.fillRect(-18, -28, 3, 16);
      ctx.fillRect(15, -28, 3, 16);
      ctx.fillStyle = '#b07a46';
      ctx.fillRect(-22, -15, 44, 5);
      ctx.fillRect(-22, -28, 44, 4);
      ctx.fillRect(-22, -22, 44, 4);
      break;
    }
    case 'birdbath': {
      ctx.fillStyle = 'rgba(30,40,10,.22)';
      ell(ctx, 0, 0, 12, 3);
      ctx.fillStyle = '#b5b0a4';
      ctx.fillRect(-4, -20, 8, 20);
      ell(ctx, 0, -1, 9, 3);
      ctx.fillStyle = '#c9c4b8';
      ell(ctx, 0, -22, 16, 5);
      ctx.fillStyle = '#7cc4f0';
      ell(ctx, 0, -23, 12, 3);
      // a little bird visits now and then
      const visit = Math.sin(time * 0.35 + c * 1.7 + r) > 0.2;
      if (visit) {
        const hop = Math.abs(Math.sin(time * 4)) * 2;
        ctx.save();
        ctx.translate(9, -26 - hop);
        ctx.fillStyle = '#e8794a';
        ell(ctx, 0, 0, 5, 4);
        ctx.fillStyle = '#7a8fa8';
        ell(ctx, 1.5, -1, 4, 3);
        circle(ctx, -3.5, -4, 3);
        ctx.fillStyle = '#111';
        circle(ctx, -4.2, -4.6, 0.8);
        ctx.fillStyle = '#ffb02e';
        ctx.beginPath();
        ctx.moveTo(-6.4, -4.4);
        ctx.lineTo(-9, -3.6);
        ctx.lineTo(-6.4, -2.8);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'sprinkler': {
      ctx.fillStyle = 'rgba(30,40,10,.22)';
      ell(ctx, 0, 0, 7, 2.5);
      ctx.fillStyle = '#7d8590';
      ctx.fillRect(-1.5, -10, 3, 10);
      ctx.fillStyle = '#5b636e';
      ell(ctx, 0, -11, 5, 3);
      ctx.save();
      ctx.translate(0, -12);
      ctx.rotate(time * 3);
      ctx.fillStyle = '#9aa3ad';
      ctx.fillRect(-7, -1, 14, 2);
      ctx.restore();
      ctx.strokeStyle = 'rgba(170,220,255,.6)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const a = time * 3;
      ctx.arc(0, -12, 14, a, a + 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -12, 14, a + Math.PI, a + Math.PI + 0.8);
      ctx.stroke();
      break;
    }
    case 'chime': {
      ctx.fillStyle = 'rgba(30,40,10,.22)';
      ell(ctx, 0, 0, 6, 2);
      ctx.fillStyle = '#7a5232';
      ctx.fillRect(-1.5, -56, 3, 56);
      ctx.fillRect(-1.5, -56, 16, 3);
      ctx.strokeStyle = '#e8dcc0';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const sw = Math.sin(time * 2 + i * 1.3) * 2;
        const hx = 4 + i * 3;
        ctx.beginPath();
        ctx.moveTo(hx, -53);
        ctx.lineTo(hx + sw, -46);
        ctx.stroke();
        ctx.fillStyle = ['#9fd8ff', '#ffd1e8', '#c9f2a8', '#ffe9a0'][i];
        ctx.fillRect(hx + sw - 1, -46, 2, 10 + i * 2);
      }
      break;
    }
    case 'bush': {
      ctx.fillStyle = 'rgba(30,40,10,.25)';
      ell(ctx, 0, 0, 18, 5);
      ctx.fillStyle = '#3a8a36';
      circle(ctx, 0, -16, 17);
      ctx.fillStyle = '#4fa646';
      circle(ctx, -5, -20, 11);
      ctx.fillStyle = 'rgba(255,255,255,.15)';
      circle(ctx, -8, -25, 4);
      break;
    }
    case 'pond': {
      ctx.fillStyle = '#9b8f78';
      ell(ctx, 0, -14, 27, 15);
      ctx.fillStyle = '#4aa3d8';
      ell(ctx, 0, -14, 24, 12.5);
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      const w = Math.sin(time * 1.5 + c) * 3;
      ell(ctx, -8 + w, -18, 6, 1.5);
      ctx.fillStyle = '#5fbf4f';
      ctx.beginPath();
      ctx.arc(8, -10, 6, 0.4, Math.PI * 2 - 0.2);
      ctx.lineTo(8, -10);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-10, -9, 4, 0.9, Math.PI * 2);
      ctx.lineTo(-10, -9);
      ctx.fill();
      ctx.fillStyle = '#ffb3d1';
      circle(ctx, -10, -10, 1.8);
      // the frog
      ctx.fillStyle = '#62c24a';
      ell(ctx, 8, -12, 5, 3.5);
      circle(ctx, 5.5, -15, 2);
      circle(ctx, 10.5, -15, 2);
      const blink = Math.sin(time * 0.9 + r) > 0.95;
      ctx.fillStyle = '#111';
      if (blink) {
        ctx.fillRect(4.5, -15.2, 2, 0.6);
        ctx.fillRect(9.5, -15.2, 2, 0.6);
      } else {
        circle(ctx, 5.5, -15, 0.9);
        circle(ctx, 10.5, -15, 0.9);
      }
      break;
    }
    case 'bunny': {
      ctx.fillStyle = 'rgba(30,40,10,.25)';
      ell(ctx, 0, 0, 12, 3.5);
      ctx.fillStyle = '#a7a39b';
      ctx.fillRect(-11, -6, 22, 6);
      ctx.fillStyle = '#c7c3ba';
      ell(ctx, 0, -14, 9, 9);
      circle(ctx, 0, -27, 6.5);
      ell(ctx, -3, -38, 2.2, 7, -0.15);
      ell(ctx, 3, -38, 2.2, 7, 0.15);
      circle(ctx, 9, -8, 3);
      ctx.fillStyle = '#8f8b83';
      circle(ctx, -2.3, -28, 0.9);
      circle(ctx, 2.3, -28, 0.9);
      ctx.fillStyle = '#e7a7b0';
      ell(ctx, -3, -38, 0.9, 4.5, -0.15);
      ell(ctx, 3, -38, 0.9, 4.5, 0.15);
      break;
    }
    case 'fountain': {
      ctx.fillStyle = 'rgba(30,40,10,.25)';
      ell(ctx, 0, 0, 26, 7);
      ctx.fillStyle = '#c4beb1';
      ell(ctx, 0, -6, 25, 9);
      ctx.fillStyle = '#5ab0e0';
      ell(ctx, 0, -8, 21, 6.5);
      ctx.fillStyle = '#b5af9f';
      ctx.fillRect(-3, -30, 6, 22);
      ell(ctx, 0, -30, 11, 4);
      ctx.fillStyle = '#74c2ea';
      ell(ctx, 0, -31, 8, 2.5);
      ctx.strokeStyle = 'rgba(200,235,255,.8)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time;
        const dx = Math.cos(a) * 14;
        ctx.beginPath();
        ctx.moveTo(0, -38);
        ctx.quadraticCurveTo(dx * 0.6, -48, dx, -10 + Math.sin(a) * 3);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(220,245,255,.9)';
      circle(ctx, 0, -39 - Math.abs(Math.sin(time * 6)) * 2, 2.2);
      break;
    }
  }
  ctx.restore();
}

/** Soft lights, drawn with 'lighter' blending after the night shade. */
export function drawGlow(sc: Scene, t: Tile, x: number, y: number) {
  const { ctx, T, night, time } = sc;
  const glow = (gy: number, rad: number, col: string, a: number) => {
    const g = ctx.createRadialGradient(x, y + gy, 0, x, y + gy, rad);
    g.addColorStop(0, `rgba(${col},${a})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y + gy - rad, rad * 2, rad * 2);
  };
  const ps = T / 46;
  if (t.decor === 'lantern') glow(-41 * (T / 50), T * 1.3, '255,200,110', 0.55 * night);
  if (t.plant && t.plant.stage === 3) {
    const def = plantById(t.plant.id);
    const pulse = 0.8 + 0.2 * Math.sin(time * 2 + t.plant.seed * 7);
    if (def.look === 'moon') glow(-30 * ps, T * 0.9, '170,220,255', 0.7 * night * pulse);
    if (def.look === 'tree') glow(-40 * ps, T * 0.7, '255,230,120', 0.35 * night * pulse);
    if (def.look === 'rainbow') glow(-36 * ps, T * 0.6, '255,180,230', 0.3 * night * pulse);
  }
}

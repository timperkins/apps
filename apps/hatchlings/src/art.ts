import { boulder, clouds, eyeball, fillOf, fire, glow, mountains, outline, puff, shadow, solid, tree, tube, type Material } from './real';
// Drawing monsters and eggs on a canvas. Every monster is built from its Look, so no two
// friends' monsters look quite the same.
import type { Element, Look } from './monster';

export interface Pose {
  t: number; // seconds, for the idle bounce and blinking
  stage: 0 | 1 | 2;
  face?: 1 | -1; // 1 faces right
  mood?: 'happy' | 'ok' | 'sad' | 'hungry' | 'tired' | 'sleep' | 'hurt' | 'attack';
  squash?: number; // extra squish, e.g. when jumping
}

const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
/** The same colour as #rrggbb, which the textures need. */
function hex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const ch = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${ch(0)}${ch(8)}${ch(4)}`;
}

/** What each kind of hatchling is covered in. */
const COAT: Record<Element, { hide: Material; grain: number; gloss: number; sat: number }> = {
  ember: { hide: 'leather', grain: 26, gloss: 0.2, sat: 52 },
  leaf: { hide: 'fur', grain: 46, gloss: 0.06, sat: 34 },
  zap: { hide: 'fur', grain: 46, gloss: 0.08, sat: 56 },
  splash: { hide: 'leather', grain: 20, gloss: 0.7, sat: 40 },
};

function bodyPath(body: number, w: number, h: number): Path2D {
  const p = new Path2D();
  if (body === 0) p.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
  else if (body === 1) {
    // pear: narrow top, wide bottom
    p.moveTo(0, -h);
    p.bezierCurveTo(w * 0.8, -h, w * 1.1, h * 0.2, w, h * 0.55);
    p.bezierCurveTo(w * 0.9, h * 1.05, -w * 0.9, h * 1.05, -w, h * 0.55);
    p.bezierCurveTo(-w * 1.1, h * 0.2, -w * 0.8, -h, 0, -h);
  } else if (body === 2) p.ellipse(0, h * 0.1, w * 1.18, h * 0.85, 0, 0, Math.PI * 2);
  else p.roundRect(-w, -h, w * 2, h * 2, w * 0.62);
  p.closePath();
  return p;
}

const oval = (x: number, y: number, rx: number, ry: number, rot = 0) => {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  return p;
};

/** Draws a monster standing at (x, y) (its feet), `size` pixels tall when grown. */
export function drawMonster(ctx: CanvasRenderingContext2D, look: Look, element: Element, x: number, y: number, size: number, pose: Pose): void {
  // Everything is worked out for a monster 100 units tall, then scaled.
  const scale = ([0.62, 0.82, 1][pose.stage] * size) / 100;
  const t = pose.t;
  const mood = pose.mood ?? 'ok';
  const sleeping = mood === 'sleep';
  const bounce = sleeping ? Math.sin(t * 1.5) * 0.03 : Math.abs(Math.sin(t * (mood === 'happy' ? 5 : 3))) * 0.06;
  const squash = 1 + (sleeping ? bounce : -bounce * 0.6) + (pose.squash ?? 0);
  const w = look.body === 1 ? 36 : 42;
  const h = look.body === 1 ? 44 : 38;
  const coat = COAT[element];
  const hue = look.hue;
  const pain = mood === 'hurt' ? 16 : 0;
  const hide = (l: number, s = coat.sat, size2 = coat.grain) => fillOf(ctx, coat.hide, 0, 0, size2, hex(hue, s, l + pain));
  const main = hide(56);
  const dark = hide(38);
  const pale = hide(78, coat.sat * 0.6);
  const horn = '#e2d6ba';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  shadow(ctx, 3, 0, w * 1.2, 8, 0.6);
  const hop = sleeping ? 0 : bounce * 80;
  ctx.translate(0, -h * squash - 8 - hop);
  ctx.scale((pose.face ?? 1) * (2 - squash), squash);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // tail (behind)
  if (look.tail || element === 'ember' || element === 'zap') {
    ctx.save();
    ctx.rotate(Math.sin(t * 4) * 0.12);
    const tx = -w * 0.8;
    const ty = h * 0.45;
    if (element === 'zap') {
      solid(ctx, outline([[tx + 6, ty - 6], [tx - 18, ty - 15], [tx - 14, ty - 5], [tx - 34, ty - 24], [tx - 13, ty + 6], [tx - 10, ty - 1], [tx + 6, ty + 8]]), main, 4, 0.2);
      glow(ctx, tx - 28, ty - 18, 12, '#ffe060', 0.5 + Math.sin(t * 9) * 0.25);
    } else {
      const pts: [number, number][] = look.tail === 1 ? [[tx + 6, ty], [tx - 14, ty + 2], [tx - 26, ty - 12], [tx - 22, ty - 28], [tx - 13, ty - 31]] : [[tx + 6, ty + 1], [tx - 12, ty + 1], [tx - 24, ty - 8], [tx - 34, ty - 24]];
      solid(ctx, tube(pts, look.tail === 1 ? [17, 14, 11, 8, 4] : [17, 13, 9, 3]), main, 5, coat.gloss);
      const end = pts[pts.length - 1];
      if (element === 'ember') fire(ctx, end[0], end[1] - 4, 6.5, t);
    }
    ctx.restore();
  }

  // wings (grown-ups only, and kids a little): skin stretched over finger bones
  if (look.wings && pose.stage > 0) {
    const flap = Math.sin(t * 6) * 0.22;
    const k = pose.stage === 2 ? 1 : 0.7;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * w * 0.55, -h * 0.3);
      ctx.scale(dir * k, k);
      ctx.rotate(-0.35 - flap);
      solid(ctx, new Path2D('M0 0 C10 -20 26 -28 44 -26 C38 -20 38 -15 40 -9 C33 -11 29 -8 28 -2 C22 -5 17 -3 14 5 C9 3 4 4 0 8Z'), fillOf(ctx, 'leather', 0, 0, 18, hex(hue, coat.sat * 0.8, 66)), 3, 0.2);
      for (const [ex, ey] of [[43, -25], [39, -9], [27, -2]]) solid(ctx, tube([[1, 1], [ex * 0.5, ey * 0.62 - 4], [ex, ey]], [4, 2.8, 1.2]), dark, 1.2);
      ctx.restore();
    }
  }

  // fin for splash
  if (element === 'splash') {
    const fin = new Path2D(`M${-w * 0.35} ${-h * 0.8} Q${-w * 0.1} ${-h * 1.55} ${w * 0.28} ${-h * 0.9}Z`);
    solid(ctx, fin, pale, 3, 0.6);
    ctx.save();
    ctx.clip(fin);
    ctx.strokeStyle = hsl(hue, 40, 28, 0.5);
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.28 + i * 4.4, -h * 0.75);
      ctx.lineTo(-w * 0.1 + i * 2.2, -h * 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // top: ears, horns, antennae
  const grow = 0.6 + pose.stage * 0.25;
  for (const dir of [-1, 1]) {
    if (look.top === 0) {
      solid(ctx, oval(dir * w * 0.5, -h * 0.84, 9 * grow, 9.5 * grow), main, 4, coat.gloss);
      puff(ctx, dir * w * 0.5, -h * 0.82, 5.6 * grow, hex(8, 34, 62), 0.85);
    } else if (look.top === 1) {
      const tip: [number, number] = [dir * w * 0.62, -h * 0.85 - 22 * grow];
      solid(ctx, outline([[dir * w * 0.18, -h * 0.8], [dir * w * 0.36, -h * 0.85 - 13 * grow], tip, [dir * w * 0.78, -h * 0.85 - 6 * grow], [dir * w * 0.82, -h * 0.45]]), main, 4, coat.gloss);
      ctx.fillStyle = hex(8, 32, 56);
      ctx.fill(outline([[dir * w * 0.36, -h * 0.84], [dir * w * 0.56, -h * 0.85 - 15 * grow], [dir * w * 0.68, -h * 0.68]]));
    } else if (look.top === 2) {
      solid(ctx, tube([[dir * w * 0.45, -h * 0.7], [dir * w * 0.72, -h - 5 * grow], [dir * w * 0.8, -h - 24 * grow]], [11, 7, 1.6]), horn, 3, 0.4);
      ctx.strokeStyle = 'rgba(90,66,36,0.5)';
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 4; i++) {
        const q = -h * 0.88 - i * 5 * grow;
        ctx.beginPath();
        ctx.moveTo(dir * (w * 0.55 + i * 1.6) - 4 + i * 0.7, q);
        ctx.lineTo(dir * (w * 0.55 + i * 1.6) + 4 - i * 0.7, q - dir * 1.2);
        ctx.stroke();
      }
    } else {
      const sway = Math.sin(t * 3 + dir) * 3;
      const end: [number, number] = [dir * w * 0.5 + sway, -h - 20 * grow];
      solid(ctx, tube([[dir * w * 0.25, -h * 0.8], [dir * w * 0.33, -h - 9 * grow], end], [4, 3, 2.2]), dark, 1.4);
      const lit = element === 'zap' ? '#ffd23c' : hex(hue, 62, 72);
      glow(ctx, end[0], end[1], 13, lit, 0.55 + Math.sin(t * 4 + dir) * 0.2);
      solid(ctx, oval(end[0], end[1], 4.6, 4.6), lit, 2.4, 0.9);
    }
  }

  // legs and clawed feet
  for (const dir of [-1, 1]) {
    solid(ctx, tube([[dir * w * 0.46, h * 0.6], [dir * w * 0.5, h * 0.95]], [17, 13]), dark, 4, coat.gloss);
    solid(ctx, outline([[dir * w * 0.5 - 9, h * 0.94], [dir * w * 0.5 - 6, h * 0.86], [dir * w * 0.5 + 8, h * 0.86], [dir * w * 0.5 + 15, h * 0.97], [dir * w * 0.5 + 13, h + 7], [dir * w * 0.5 - 9, h + 7]]), main, 4, coat.gloss);
    ctx.fillStyle = '#2b241e';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(dir * w * 0.5 + 3 + i * 3.8, h + 2.4);
      ctx.lineTo(dir * w * 0.5 + 8.4 + i * 3.4, h + 7.4);
      ctx.lineTo(dir * w * 0.5 + 2.4 + i * 3.6, h + 6.6);
      ctx.fill();
    }
  }

  // body
  const body = bodyPath(look.body, w, h);
  solid(ctx, body, main, 16, coat.gloss);
  ctx.save();
  ctx.clip(body);
  if (look.pattern === 0) {
    puff(ctx, 2, h * 0.5, w * 0.95, hex(hue, coat.sat * 0.5, 88), 0.75);
  } else if (look.pattern === 1) {
    for (const [sx, sy, sr] of [[-0.62, -0.3, 13], [0.62, -0.62, 10], [0.72, 0.35, 12], [-0.45, 0.5, 9], [-0.12, -0.78, 7], [-0.75, 0.2, 6], [0.4, 0.7, 6]]) {
      ctx.fillStyle = hsl(hue, coat.sat, 22, 0.42);
      ctx.fill(outline([[sx * w - sr, sy * h], [sx * w - sr * 0.4, sy * h - sr * 0.8], [sx * w + sr * 0.7, sy * h - sr * 0.6], [sx * w + sr, sy * h + sr * 0.3], [sx * w, sy * h + sr * 0.85]]));
    }
    puff(ctx, 4, h * 0.65, w * 0.6, hex(hue, coat.sat * 0.5, 86), 0.5);
  } else {
    ctx.fillStyle = hsl(hue, coat.sat, 18, 0.45);
    for (let i = 0; i < 5; i++)
      for (const dir of [-1, 1]) {
        const q = -h * 0.72 + i * h * 0.34;
        ctx.beginPath();
        ctx.moveTo(dir * w * 1.2, q - 4.4);
        ctx.quadraticCurveTo(dir * w * 0.8, q + 1, dir * w * 0.52, q - 2);
        ctx.quadraticCurveTo(dir * w * 0.8, q + 6, dir * w * 1.2, q + 4.4);
        ctx.fill();
      }
    puff(ctx, 4, h * 0.6, w * 0.7, hex(hue, coat.sat * 0.5, 86), 0.55);
  }
  if (coat.hide === 'fur') {
    // loose hairs catching the light
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt(i / 90);
      const px = Math.cos(a) * w * 1.1 * r;
      const py = Math.sin(a) * h * r;
      ctx.strokeStyle = i % 2 ? hsl(hue, coat.sat * 0.6, 88, 0.4) : hsl(hue, coat.sat, 20, 0.3);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + px * 0.06, py + 3, px + px * 0.09 + Math.sin(i) * 1.4, py + 6);
      ctx.stroke();
    }
  }
  ctx.restore();

  // sprout on top for leaf monsters
  if (element === 'leaf') {
    ctx.save();
    ctx.translate(0, -h * 0.95);
    ctx.rotate(Math.sin(t * 2) * 0.15);
    solid(ctx, tube([[0, 3], [0, -9]], [2.6, 2]), '#5c7a34', 1);
    for (const dir of [-1, 1]) {
      const leaf = new Path2D(`M0 -8 Q${dir * 6} -21 ${dir * 19} -17 Q${dir * 13} -6 0 -8Z`);
      solid(ctx, leaf, fillOf(ctx, 'leaves', 0, 0, 40, '#7fb04a'), 2.4, 0.3);
      ctx.strokeStyle = 'rgba(230,245,180,0.6)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(dir * 8, -13, dir * 17, -16);
      ctx.stroke();
    }
    ctx.restore();
  }

  // arms
  const reach = mood === 'attack' ? 14 : 0;
  for (const dir of [-1, 1]) {
    const ax = dir * w * 0.84;
    const hx = dir * w * 1.02 + (dir > 0 ? reach : 0);
    const hy = h * 0.42 - (dir > 0 ? reach * 1.4 : 0);
    solid(ctx, tube([[ax, -h * 0.02], [dir * w * 1.08, h * 0.18], [hx, hy]], [12, 10, 8]), main, 4, coat.gloss);
    ctx.fillStyle = '#2b241e';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(hx + i * 2.6 - 1.1, hy + 3);
      ctx.lineTo(hx + i * 3.2 + (dir > 0 ? reach * 0.2 : 0), hy + 7.6);
      ctx.lineTo(hx + i * 2.6 + 1.1, hy + 3);
      ctx.fill();
    }
  }

  // muzzle and nose
  const blink = !sleeping && t % 3.7 < 0.12;
  const eyeY = -h * 0.25;
  const mx = w * 0.15;
  const my = eyeY + h * 0.42;
  solid(ctx, oval(mx, my, 15, 10.5), hide(70, coat.sat * 0.6), 5, coat.gloss * 0.6);
  solid(ctx, outline([[mx - 4.6, my - 8], [mx, my - 9.6], [mx + 4.6, my - 8], [mx + 1.6, my - 3.6], [mx - 1.6, my - 3.6]]), '#2a1f22', 2, 0.9);

  // eyes
  const eyeR = (look.eyes === 1 ? 12.5 : 8.4) * (1.15 - pose.stage * 0.08);
  const eyeXs = look.eyes === 1 ? [0.12] : look.eyes === 2 ? [-0.24, 0.5] : [-0.36, 0.12, 0.6];
  const eyeYs = look.eyes === 3 ? [0, -0.2, 0] : look.eyes === 1 ? [-0.12] : [0, 0];
  const iris = { ember: '#d9781c', leaf: '#7c9a2a', zap: '#c8941a', splash: '#2f86b4' }[element];
  eyeXs.forEach((ex, i) => {
    const cx = ex * w * 1.1;
    const cy = eyeY + eyeYs[i] * h;
    // the socket
    puff(ctx, cx, cy, eyeR * 1.7, hex(hue, coat.sat, 18), 0.6);
    if (sleeping || blink || mood === 'hurt') {
      solid(ctx, oval(cx, cy, eyeR, eyeR * 0.86), hide(50), 3, coat.gloss);
      ctx.strokeStyle = '#1c1418';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (mood === 'hurt') {
        ctx.moveTo(cx - eyeR * 0.7, cy - eyeR * 0.5);
        ctx.lineTo(cx + eyeR * 0.7, cy);
        ctx.lineTo(cx - eyeR * 0.7, cy + eyeR * 0.5);
      } else ctx.arc(cx, cy - eyeR * 0.2, eyeR * 0.85, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
      return;
    }
    eyeball(ctx, cx, cy, eyeR, iris, element === 'ember');
    // lids: they droop when tired and slant down in a fight
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, eyeR * 1.06, 0, Math.PI * 2);
    ctx.clip();
    const lid = mood === 'tired' ? 0.15 : mood === 'sad' || mood === 'hungry' ? -0.25 : -0.55;
    const slant = mood === 'attack' ? 0.4 : mood === 'sad' || mood === 'hungry' ? -0.3 : 0;
    ctx.translate(cx, cy);
    ctx.rotate(slant);
    ctx.fillStyle = main;
    ctx.fillRect(-eyeR * 1.4, -eyeR * 2, eyeR * 2.8, eyeR * (2 + lid + (slant > 0 ? 0.25 : 0)));
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-eyeR * 1.4, eyeR * (lid + (slant > 0 ? 0.25 : 0)), eyeR * 2.8, 1.3);
    ctx.restore();
  });

  // mouth
  ctx.strokeStyle = '#2a1a1c';
  ctx.lineWidth = 1.6;
  const ly = my + 1.4;
  if (mood === 'attack' || mood === 'happy') {
    const wide = mood === 'attack' ? 11 : 8.5;
    const deep = mood === 'attack' ? 13 : 8;
    const maw = new Path2D(`M${mx - wide} ${ly} Q${mx} ${ly + 3} ${mx + wide} ${ly} Q${mx + wide * 0.8} ${ly + deep} ${mx} ${ly + deep} Q${mx - wide * 0.8} ${ly + deep} ${mx - wide} ${ly}Z`);
    ctx.fillStyle = '#3c0f14';
    ctx.fill(maw);
    ctx.save();
    ctx.clip(maw);
    puff(ctx, mx, ly + deep, wide * 0.8, '#d0606a', 1);
    ctx.fillStyle = '#f4ecd8';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(mx + i * 3 - 1.4, ly);
      ctx.lineTo(mx + i * 3, ly + (Math.abs(i) === 2 ? 5.6 : 3.4));
      ctx.lineTo(mx + i * 3 + 1.4, ly);
      ctx.fill();
    }
    ctx.restore();
    ctx.stroke(maw);
  } else {
    ctx.beginPath();
    ctx.moveTo(mx, my - 3.6);
    ctx.lineTo(mx, ly);
    if (mood === 'sad' || mood === 'hungry' || mood === 'hurt' || mood === 'tired') {
      ctx.moveTo(mx - 6.5, ly + 4);
      ctx.quadraticCurveTo(mx, ly - 2, mx + 6.5, ly + 4);
    } else {
      ctx.moveTo(mx - 7, ly);
      ctx.quadraticCurveTo(mx - 3, ly + 4.4, mx, ly);
      ctx.quadraticCurveTo(mx + 3, ly + 4.4, mx + 7, ly);
    }
    ctx.stroke();
  }
  if (coat.hide === 'fur') {
    ctx.strokeStyle = 'rgba(250,246,236,0.7)';
    ctx.lineWidth = 0.6;
    for (const dir of [-1, 1])
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(mx + dir * 8, my - 1 + i * 2);
        ctx.quadraticCurveTo(mx + dir * 18, my - 4 + i * 4, mx + dir * 26, my - 3 + i * 5);
        ctx.stroke();
      }
  }
  if (element === 'zap' && !sleeping) {
    // static crackles over its fur
    const seed = Math.floor(t * 9);
    ctx.strokeStyle = 'rgba(255,244,170,0.9)';
    ctx.lineWidth = 1;
    if (seed % 3 === 0) {
      let px = Math.sin(seed) * w;
      let py = Math.cos(seed * 1.7) * h * 0.8;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let i = 0; i < 4; i++) ctx.lineTo((px += 5 * Math.sin(seed * 3 + i * 9)), (py += 5 * Math.cos(seed * 5 + i * 7)));
      ctx.stroke();
      glow(ctx, px, py, 9, '#ffe880', 0.8);
    }
  }
  ctx.restore();
}

/** An egg standing at (x, y). `crack` 0..1 draws more cracks; `wobble` tilts it. */
export function drawEgg(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, hue: number, element: Element, crack: number, wobble: number): void {
  const k = size / 100;
  const w = 34;
  const h = 46;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  shadow(ctx, 3, 0, w * 1.15, 7, 0.6);
  // a bed of straw
  ctx.lineCap = 'round';
  const straw = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      const r = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1;
      const q = Math.abs(Math.sin(i * 78.233) * 43758.5) % 1;
      ctx.strokeStyle = hsl(36 + r * 12, 45 + q * 20, 34 + r * 34);
      ctx.lineWidth = 0.8 + q * 0.8;
      const sx = (r * 2 - 1) * 42;
      ctx.beginPath();
      ctx.moveTo(sx - 9, 3 - q * 9);
      ctx.quadraticCurveTo(sx, -3 - q * 9, sx + 10, 3 - r * 7);
      ctx.stroke();
    }
  };
  straw(0, 60);
  ctx.rotate(wobble);
  ctx.translate(0, -h);
  const egg = new Path2D(`M0 ${-h} C${w * 0.75} ${-h} ${w} ${h * 0.1} ${w} ${h * 0.3} C${w} ${h * 0.85} ${w * 0.5} ${h} 0 ${h} C${-w * 0.5} ${h} ${-w} ${h * 0.85} ${-w} ${h * 0.3} C${-w} ${h * 0.1} ${-w * 0.75} ${-h} 0 ${-h}Z`);
  solid(ctx, egg, fillOf(ctx, 'snow', 0, 0, 60, hex(hue, 26, 84)), 16, 0.3);
  ctx.save();
  ctx.clip(egg);
  const mark = hex(hue, COAT[element].sat + 8, 40);
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = mark;
  if (element === 'ember') {
    // glowing seams, like cooling lava
    for (const [lw, col, a] of [[5, '#5a1c08', 0.7], [2.2, '#ff7a20', 0.95], [0.9, '#ffe08a', 1]] as const) {
      ctx.strokeStyle = col;
      ctx.globalAlpha = a;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (const pts of [[-34, 4, -18, -6, -8, 8, 6, 0, 18, 14, 34, 6], [-8, 8, -14, 26, 0, 46], [18, 14, 14, 30, 24, 42], [-18, -6, -14, -26, -4, -46], [6, 0, 12, -18, 22, -26]]) {
        ctx.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      }
      ctx.stroke();
    }
  } else if (element === 'leaf') {
    for (const [lx, ly, rot] of [[-14, -14, -0.6], [13, 2, 0.7], [-8, 22, 0.2], [15, 28, -0.5], [4, -32, 0.4], [-24, 6, 1]]) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      solid(ctx, new Path2D('M-11 0 Q0 -8 11 0 Q0 8 -11 0Z'), fillOf(ctx, 'leaves', 0, 0, 34, '#7fa84e'), 1.6, 0.2);
      ctx.restore();
    }
  } else if (element === 'zap') {
    for (const q of [-14, 14]) {
      ctx.beginPath();
      ctx.moveTo(-w, q);
      for (let i = 0; i <= 8; i++) ctx.lineTo(-w + (i * w) / 4, q + (i % 2 ? 8 : 0));
      for (let i = 8; i >= 0; i--) ctx.lineTo(-w + (i * w) / 4, q + 7 + (i % 2 ? 8 : 0));
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 26; i++) {
      const r = Math.abs(Math.sin(i * 12.99 + 3) * 43758.5) % 1;
      const q = Math.abs(Math.sin(i * 78.2 + 3) * 43758.5) % 1;
      puff(ctx, (r * 2 - 1) * w, (q * 2 - 1) * h, 3 + (i % 5) * 1.7, mark, 0.85);
    }
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 60; i++) {
    const r = Math.abs(Math.sin(i * 3.17) * 43758.5) % 1;
    const q = Math.abs(Math.sin(i * 9.71) * 43758.5) % 1;
    puff(ctx, (r * 2 - 1) * w, (q * 2 - 1) * h, 0.6 + r, hex(hue, 30, 30), 0.5);
  }
  const round = ctx.createRadialGradient(-12, -20, 4, 0, 4, 54);
  round.addColorStop(0, 'rgba(255,255,255,0.55)');
  round.addColorStop(0.4, 'rgba(255,255,255,0)');
  round.addColorStop(1, 'rgba(20,10,20,0.6)');
  ctx.fillStyle = round;
  ctx.fillRect(-w, -h, w * 2, h * 2);
  if (crack > 0) {
    const cracks = [
      [[-0.2, -0.5], [-0.05, -0.35], [-0.22, -0.2], [0, -0.05]],
      [[0.5, -0.1], [0.3, 0.0], [0.42, 0.15], [0.2, 0.25]],
      [[-0.7, 0.3], [-0.45, 0.35], [-0.55, 0.5], [-0.3, 0.6]],
      [[0.0, -0.05], [0.15, 0.1], [0.0, 0.2], [0.2, 0.25]],
    ];
    const n = Math.ceil(crack * cracks.length);
    ctx.lineJoin = 'round';
    for (const [lw, col, off] of [[2.4, '#1a1012', 0], [0.7, 'rgba(255,250,235,0.8)', 1.4]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      for (let i = 0; i < n; i++) {
        ctx.beginPath();
        cracks[i].forEach(([cx, cy], j) => (j ? ctx.lineTo(cx * w + off, cy * h + off) : ctx.moveTo(cx * w + off, cy * h + off)));
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  ctx.translate(0, h);
  ctx.rotate(-wobble);
  straw(60, 92);
  ctx.restore();
}

/** A meadow at the edge of a wood, by day or by moonlight. */
export function drawMeadow(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, night: boolean): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.75);
  sky.addColorStop(0, night ? '#0a0f22' : '#4f86b4');
  sky.addColorStop(1, night ? '#2c3352' : '#d9dfd2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  if (night) {
    for (let i = 0; i < 46; i++) {
      const r = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1;
      const q = Math.abs(Math.sin(i * 78.233) * 43758.5) % 1;
      ctx.fillStyle = `rgba(255,250,230,${0.35 + 0.5 * Math.abs(Math.sin(t * 0.8 + i))})`;
      ctx.beginPath();
      ctx.arc(r * w, q * h * 0.55, 0.5 + r * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    glow(ctx, w * 0.8, h * 0.18, 60, '#dfe6ff', 0.5);
    solid(ctx, oval(w * 0.8, h * 0.18, 15, 15), fillOf(ctx, 'moon', 0, 0, 40, '#e8e6da'), 4, 0);
  } else {
    glow(ctx, w * 0.16, h * 0.1, h * 0.5, '#fff0c0', 0.6);
    ctx.save();
    ctx.globalAlpha = 0.9;
    clouds(ctx, w, h * 0.55, t * 5, '#fff6e6', '#9aa6b0', 0.8);
    ctx.restore();
  }
  const haze = night ? '#2c3352' : '#cdd6cf';
  mountains(ctx, w, h * 0.68, h * 0.3, 0, 4, 0.35, night ? 0.7 : 0.5, haze);
  const n = Math.ceil(w / 34);
  for (let i = 0; i <= n; i++) tree(ctx, i * 34 + ((i * 17) % 13), h * 0.7 + ((i * 7) % 5), h * (0.2 + ((i * 5) % 7) * 0.014), i, i % 3 ? 'pine' : 'broad', night ? 0.6 : 0.4, night ? '#1c2438' : '#a9b8a4');
  ctx.fillStyle = fillOf(ctx, 'grass', 0, 0, 150, night ? '#4a6458' : '#b9cf78');
  ctx.beginPath();
  ctx.moveTo(0, h * 0.7);
  ctx.quadraticCurveTo(w * 0.35, h * 0.665, w * 0.65, h * 0.695);
  ctx.quadraticCurveTo(w * 0.85, h * 0.71, w, h * 0.69);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  const far = ctx.createLinearGradient(0, h * 0.66, 0, h);
  far.addColorStop(0, night ? 'rgba(44,51,82,0.7)' : 'rgba(214,222,190,0.6)');
  far.addColorStop(0.35, 'rgba(0,0,0,0)');
  far.addColorStop(1, 'rgba(10,16,4,0.4)');
  ctx.fillStyle = far;
  ctx.fillRect(0, h * 0.66, w, h * 0.34);
  tree(ctx, w * 0.06, h * 0.86, h * 0.62, 2, 'broad', night ? 0.35 : 0, '#1c2438');
  boulder(ctx, w * 0.93, h * 0.84, 26, 18, 3);
  boulder(ctx, w * 0.86, h * 0.87, 12, 8, 5);
}

/** Sizes a canvas to its box at the device's pixel ratio and returns a context in CSS pixels. */
export function fitCanvas(c: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width));
  const h = Math.max(1, Math.round(r.height));
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

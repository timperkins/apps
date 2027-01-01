// Drawings: heroes, training robots, Doctor Gloom's mech, stars and comic words. All canvas paths, no images.

import { write } from '../../../shared/icons';
import { blend, coin, fillOf, glow, outline, person, puff, shadow, skinOf, solid, tire, tube } from '../../../shared/real';

type C = CanvasRenderingContext2D;

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function rr(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

export interface HeroLook {
  color: string;
  emblem: string;
  /** -1 facing left, 1 facing right. */
  face: number;
  moving: boolean;
  /** 0..1 how far into a punch. */
  punch?: number;
  flash?: boolean;
  dash?: boolean;
  ghost?: boolean;
}

/** A hero standing at (x, y) = their feet's middle, about `size` tall above. size 1 = normal. */
export function drawHero(c: C, x: number, y: number, size: number, t: number, h: HeroLook) {
  const s = size;
  c.save();
  c.translate(x, y);
  if (h.ghost) c.globalAlpha = 0.35;
  shadow(c, 6 * s, 0, 28 * s, 9 * s, 0.8);
  if (h.dash) for (let i = 1; i < 4; i++) glow(c, -h.face * i * 16 * s, -30 * s, 30 * s, h.color, 0.35 / i);
  const p = h.punch ?? 0;
  const tall = 72 * s;
  person(
    c,
    0,
    0,
    tall,
    {
      shirt: h.flash ? '#ffffff' : h.color,
      pants: shade2(h.color, -0.45),
      shoes: '#1b1d26',
      cape: shade2(h.color, -0.55),
      hair: '#33221a',
      skin: skinOf(h.color + h.emblem),
      head: 1.4,
    },
    { face: h.face < 0 ? -1 : 1, walk: t * 14, stride: h.moving ? 1 : 0, pose: h.dash ? 'air' : p > 0 && p < 0.75 ? 'aim' : 'walk', lean: h.dash ? 0.5 : 0 },
  );
  if (!h.dash) {
    // eye mask, belt and chest badge
    c.scale(h.face < 0 ? -s : s, s);
    c.fillStyle = shade(h.color, -0.6);
    c.beginPath();
    c.roundRect(-2, -66.4, 10, 3.6, 1.6);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(5.4, -64.5, 1.5, 0.9, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#c9a23a';
    c.fillRect(-5.4, -36.6, 11, 2.8);
    c.fillStyle = '#f3efe4';
    c.beginPath();
    c.arc(2.4, -49, 4.4, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.translate(2.4, -48.8);
    c.scale(h.face < 0 ? -1 : 1, 1);
    c.fillStyle = shade(h.color, -0.2);
    c.font = 'bold 7px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    write(c, h.emblem, 0, 0);
    c.restore();
  }
  if (p > 0) glow(c, 26, -46, 16, '#fff2c0', Math.sin(p * Math.PI));
  c.restore();
}

/** Like `shade`, as #rrggbb. */
const shade2 = (hex: string, k: number) => blend(hex, k < 0 ? '#000000' : '#ffffff', Math.abs(k));

export type BotKind = 0 | 1 | 2 | 3 | 4; // training bot, zippy, tank, Doctor Gloom's mech

export const BOT = [
  { r: 18, hp: 3, speed: 78, pts: 10, stars: 1, name: 'Training Bot' },
  { r: 14, hp: 2, speed: 145, pts: 15, stars: 1, name: 'Zippy' },
  { r: 28, hp: 10, speed: 48, pts: 40, stars: 3, name: 'Tank Bot' },
  { r: 64, hp: 90, speed: 40, pts: 300, stars: 24, name: 'Gloom Mech' },
  { r: 16, hp: 3, speed: 70, pts: 25, stars: 2, name: 'Zapper Drone' },
];

export function drawBot(c: C, kind: BotKind, x: number, y: number, t: number, face: number, flash: boolean, frozen: boolean, hp: number) {
  c.save();
  c.translate(x, y);
  const r = BOT[kind].r;
  shadow(c, r * 0.25, 0, r * 1.5, r * 0.5, 0.85);
  const bob = Math.sin(t * 8 + x * 0.1) * 1.5;
  if (kind === 3) drawBoss(c, t, face, flash, hp);
  else {
    const tint = flash ? '#ffffff' : kind === 0 ? '#8791a6' : kind === 1 ? '#d6a22e' : kind === 4 ? '#3f6fae' : '#5f6470';
    const steel = fillOf(c, 'metal', 0, 0, 70, tint);
    const dark = fillOf(c, 'metal', 0, 0, 70, blend(tint, '#0c0e14', 0.55));
    const look = face * r * 0.15;
    const lens = (ex: number, ey: number, q: number) => {
      const ring = new Path2D();
      ring.arc(ex, ey, q * 1.35, 0, Math.PI * 2);
      solid(c, ring, dark, q * 0.4, 0.3);
      c.fillStyle = '#08090c';
      c.beginPath();
      c.arc(ex, ey, q, 0, Math.PI * 2);
      c.fill();
      const col = frozen ? '#8fe8ff' : '#ff3222';
      glow(c, ex + look * 0.3, ey, q * 2, col, 0.9);
      c.fillStyle = blend(col, '#ffffff', 0.4);
      c.beginPath();
      c.arc(ex + look * 0.3, ey, q * 0.42, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.beginPath();
      c.arc(ex - q * 0.4, ey - q * 0.45, q * 0.18, 0, Math.PI * 2);
      c.fill();
    };
    if (kind === 4) {
      // a hovering gun drone: two fans, one eye and a laser barrel
      const cy = -r - 26 + bob * 2;
      glow(c, 0, cy + r * 0.9, r * 1.1, '#6fc6ff', 0.6);
      for (const d of [-1, 1]) {
        solid(c, tube([[0, cy], [d * r * 1.35, cy - r * 0.35]], [4, 3]), dark, 1.2);
        c.fillStyle = 'rgba(190,205,225,0.45)';
        c.beginPath();
        c.ellipse(d * r * 1.35, cy - r * 0.55, r * (0.75 + 0.1 * Math.sin(t * 60)), r * 0.16, 0, 0, Math.PI * 2);
        c.fill();
      }
      solid(c, tube([[face * r * 0.3, cy + r * 0.35], [face * r * 1.6, cy + r * 0.45]], [4.5, 3.4]), dark, 1.4, 0.3);
      const shell = new Path2D();
      shell.ellipse(0, cy, r, r * 0.78, 0, 0, Math.PI * 2);
      solid(c, shell, steel, r * 0.4, 0.4);
      lens(look * 1.4, cy - 1, r * 0.34);
    } else if (kind === 1) {
      // zippy: a gyro ball on one wheel
      tire(c, 0, -7, 7, t * 14 * face, 7);
      solid(c, tube([[0, -8], [0, -r]], [5, 4]), dark, 1.6);
      const ball = new Path2D();
      ball.arc(0, -r - 8 + bob, r, 0, Math.PI * 2);
      solid(c, ball, steel, r * 0.45, 0.35);
      c.strokeStyle = 'rgba(0,0,0,0.5)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(0, -r - 8 + bob, r, r * 0.25, 0, 0, Math.PI);
      c.stroke();
      lens(look * 1.6, -r - 9 + bob, r * 0.33);
      for (const d of [-1, 1]) solid(c, tube([[d * r * 0.9, -r - 8 + bob], [d * (r + 7), -r - 2 + bob], [d * (r + 6), -r + 6 + bob]], [4, 3.4, 2.6]), dark, 1.2);
    } else {
      // tracked chassis with road wheels
      const track = new Path2D();
      track.roundRect(-r, -11, r * 2, 11, 5.5);
      solid(c, track, fillOf(c, 'asphalt', t * 30 * face, 0, 24, '#3a3a40'), 3);
      for (let i = 0; i < 4; i++) tire(c, -r * 0.7 + i * r * 0.47, -5.4, 4, t * 6 * face);
      const w = r * 0.85,
        top = -r * 2 - 4 + bob;
      const hull = new Path2D(`M${-w} ${-10 + bob} L${-w} ${top + r * 0.45} L${-w * 0.7} ${top} L${w * 0.7} ${top} L${w} ${top + r * 0.45} L${w} ${-10 + bob} Z`);
      // arms behind and in front
      for (const d of [-1, 1]) {
        const sw = Math.sin(t * 6 + d) * 3;
        solid(c, tube([[d * w, top + r * 0.6], [d * (w + r * 0.42), top + r * 0.95 + sw], [d * (w + r * 0.3), top + r * 1.4 + sw]], [r * 0.34, r * 0.26, r * 0.22]), dark, r * 0.08, 0.3);
        solid(c, outline([[d * (w + r * 0.1), top + r * 1.35 + sw], [d * (w + r * 0.55), top + r * 1.4 + sw], [d * (w + r * 0.42), top + r * 1.75 + sw], [d * (w + r * 0.2), top + r * 1.7 + sw]]), steel, r * 0.07, 0.3);
      }
      solid(c, hull, steel, r * 0.24, 0.32);
      c.strokeStyle = 'rgba(0,0,0,0.45)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-w, -r * 0.8 + bob);
      c.lineTo(w, -r * 0.8 + bob);
      c.moveTo(0, -r * 0.8 + bob);
      c.lineTo(0, -10 + bob);
      c.stroke();
      c.fillStyle = 'rgba(20,20,26,0.8)';
      for (const [bx, by] of [[-0.85, -0.7], [0.85, -0.7], [-0.85, -0.5], [0.85, -0.5]]) {
        c.beginPath();
        c.arc(bx * w, by * r + bob, 1.1, 0, Math.PI * 2);
        c.fill();
      }
      // vents and rust
      for (let i = 0; i < 4; i++) c.fillRect(-w * 0.55, (-0.68 + i * 0.09) * r + bob, w * 0.4, r * 0.035);
      c.save();
      c.clip(hull);
      puff(c, w * 0.6, -r * 0.6 + bob, r * 0.6, '#6a3a1a', 0.35);
      c.restore();
      c.strokeStyle = '#2b2d34';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(0, top);
      c.lineTo(0, top - 9);
      c.stroke();
      if (Math.sin(t * 6) > 0) glow(c, 0, top - 10, 9, '#ff3b2b', 1);
      c.fillStyle = '#7a1410';
      c.beginPath();
      c.arc(0, top - 10, 2, 0, Math.PI * 2);
      c.fill();
      for (const ex of kind === 2 ? [-r * 0.34, r * 0.34] : [0]) lens(ex + look * 0.6, -r * 1.42 + bob, r * (kind === 2 ? 0.22 : 0.27));
    }
  }
  if (frozen) {
    c.globalAlpha = 0.5;
    c.fillStyle = fillOf(c, 'ice', 0, 0, r * 3);
    c.strokeStyle = 'rgba(240,252,255,0.95)';
    c.lineWidth = 1.4;
    rr(c, -r * 1.1, -r * 2.3 - (kind === 3 ? r * 0.6 : 0), r * 2.2, r * 2.3 + (kind === 3 ? r * 0.6 : 0), 6);
    c.fill();
    c.stroke();
  }
  c.restore();
}

function drawBoss(c: C, t: number, face: number, flash: boolean, hp: number) {
  const stomp = Math.abs(Math.sin(t * 2)) * 4;
  const steel = fillOf(c, 'metal', 0, 0, 150, flash ? '#ffffff' : '#74618c');
  const dark = fillOf(c, 'metal', 0, 0, 150, '#3b3344');
  const p = (d: string) => new Path2D(d);
  // hydraulic legs on heavy feet
  for (const d of [-1, 1]) {
    const l = d < 0 ? stomp : 4 - stomp;
    solid(c, tube([[d * 28, -52], [d * 40, -32 - l], [d * 35, -10 - l]], [26, 21, 18]), dark, 6, 0.25);
    solid(c, tube([[d * 24, -46], [d * 30, -14 - l]], [6, 6]), '#b8bcc6', 2, 0.4);
    solid(c, p(`M${d * 35 - 21} ${-l} L${d * 35 - 15} ${-15 - l} L${d * 35 + 15} ${-15 - l} L${d * 35 + 21} ${-l} Z`), steel, 4, 0.3);
  }
  // arms with wrecking fists
  const swing = Math.sin(t * 3) * 8;
  for (const d of [-1, 1]) {
    const s = -d * swing;
    solid(c, tube([[d * 58, -112], [d * 80, -92 + s], [d * 74, -58 + s]], [30, 25, 20]), dark, 6, 0.25);
    const fist = p(`M${d * 74 - 17} ${-60 + s} h34 v24 q0 10 -8 10 h-18 q-8 0 -8 -10 Z`);
    solid(c, fist, steel, 6, 0.35);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    for (const q of [-8, 0, 8]) c.fillRect(d * 74 + q, -46 + s, 1.4, 19);
    const pad = new Path2D();
    pad.ellipse(d * 62, -118, 22, 17, d * 0.3, 0, Math.PI * 2);
    solid(c, pad, steel, 7, 0.35);
  }
  // armored torso
  solid(c, p('M-40 -40 L-60 -72 L-56 -122 Q-52 -134 -36 -134 L36 -134 Q52 -134 56 -122 L60 -72 L40 -40 Z'), steel, 15, 0.3);
  c.strokeStyle = 'rgba(0,0,0,0.5)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-59, -74);
  c.lineTo(-24, -64);
  c.lineTo(24, -64);
  c.lineTo(59, -74);
  c.moveTo(-24, -64);
  c.lineTo(-18, -40);
  c.moveTo(24, -64);
  c.lineTo(18, -40);
  c.stroke();
  // hazard stripes and rivets
  c.save();
  c.beginPath();
  c.rect(-46, -58, 92, 8);
  c.clip();
  c.fillStyle = '#1a1a1e';
  c.fillRect(-46, -58, 92, 8);
  c.fillStyle = '#c99a2a';
  for (let i = -5; i < 6; i++) {
    c.beginPath();
    c.moveTo(i * 14, -50);
    c.lineTo(i * 14 + 8, -58);
    c.lineTo(i * 14 + 15, -58);
    c.lineTo(i * 14 + 7, -50);
    c.fill();
  }
  c.restore();
  c.fillStyle = '#26222c';
  for (let i = 0; i < 6; i++) for (const d of [-1, 1]) {
    c.beginPath();
    c.arc(d * (50 + (i % 2) * 3), -120 + i * 9, 1.7, 0, Math.PI * 2);
    c.fill();
  }
  // Doctor Gloom at the controls, under armored glass
  c.save();
  c.beginPath();
  c.arc(0, -132, 38, Math.PI, 0);
  c.clip();
  c.fillStyle = '#141019';
  c.fillRect(-40, -172, 80, 42);
  glow(c, 0, -132, 44, hp < 0.3 ? '#ff4030' : '#7ad0a0', 0.5);
  person(c, face * 3, -66, 98, { shirt: '#2a2a33', skin: '#9fb08a', hair: '#d8d8d4', head: 1.8 }, { face: 0 });
  c.restore();
  // his goggles
  for (const d of [-1, 1]) {
    c.fillStyle = '#101014';
    c.beginPath();
    c.arc(face * 3 + d * 4.6, -148, 4, 0, Math.PI * 2);
    c.fill();
    glow(c, face * 3 + d * 4.6, -148, 6, hp < 0.3 ? '#ff4040' : '#ffcf3a', 1);
  }
  const gl = c.createLinearGradient(-36, -170, 30, -130);
  gl.addColorStop(0, 'rgba(230,245,255,0.5)');
  gl.addColorStop(0.35, 'rgba(160,200,220,0.08)');
  gl.addColorStop(1, 'rgba(20,40,60,0.4)');
  c.fillStyle = gl;
  c.beginPath();
  c.arc(0, -132, 38, Math.PI, 0);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.65)';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, -132, 33, Math.PI * 1.12, Math.PI * 1.4);
  c.stroke();
  solid(c, tube([[-40, -132], [40, -132]], [7, 7]), dark, 2.4, 0.3);
  // the reactor in its chest
  const core = new Path2D();
  core.arc(0, -92, 17, 0, Math.PI * 2);
  solid(c, core, dark, 4, 0.3);
  glow(c, 0, -92, 34, '#ff3b5a', 0.75 + 0.25 * Math.sin(t * 5));
  c.fillStyle = '#ffd9dc';
  c.beginPath();
  c.arc(0, -92, 10, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#7a0f22';
  c.font = 'bold 15px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('G', 0, -91);
  // smoke when it's badly hurt
  if (hp < 0.5) for (let i = 0; i < 5; i++) {
    const k = (t * 0.7 + i / 5) % 1;
    puff(c, 34 + Math.sin(i + t) * 6, -134 - k * 60, 12 + k * 22, '#1c1a1e', 0.6 * (1 - k));
  }
}

export function drawStar(c: C, x: number, y: number, t: number, r = 9) {
  const yy = y - 10 - Math.sin(t * 5 + x) * 3;
  shadow(c, x, y + 2, r, r * 0.3, 0.7);
  glow(c, x, yy, r * 2.2, '#ffc84a', 0.5);
  coin(c, x, yy, r, t * 4 + y);
}

/** A comic word like POW!, sized by age (0..1). */
export function drawWord(c: C, x: number, y: number, word: string, age: number, color: string, size = 26) {
  const pop = age < 0.15 ? 0.5 + (age / 0.15) * 0.7 : age < 0.3 ? 1.2 - ((age - 0.15) / 0.15) * 0.2 : 1;
  c.save();
  c.translate(x, y - age * 30);
  c.rotate(-0.12);
  c.scale(pop, pop);
  c.globalAlpha = age > 0.7 ? (1 - age) / 0.3 : 1;
  c.font = `900 ${size}px Impact, 'Arial Black', system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = 6;
  c.strokeStyle = '#111';
  write(c, word, 0, 0, undefined, 'stroke');
  c.fillStyle = color;
  write(c, word, 0, 0);
  c.restore();
}

/** A spiky comic burst. */
export function drawBurst(c: C, x: number, y: number, r: number, color: string) {
  glow(c, x, y, r * 2.4, color, 0.9);
  glow(c, x, y, r, '#ffffff', 1);
}

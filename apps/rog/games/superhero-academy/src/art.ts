// Drawings: heroes, training robots, Doctor Gloom's mech, stars and comic words. All canvas paths, no images.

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
  // shadow
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(0, 0, 18 * s, 6 * s, 0, 0, Math.PI * 2);
  c.fill();
  c.scale(h.face < 0 ? -s : s, s);
  const bob = h.moving ? Math.sin(t * 16) * 1.5 : Math.sin(t * 3) * 0.6;
  const dark = shade(h.color, -0.35);
  // cape, flapping behind
  const flap = Math.sin(t * (h.moving ? 14 : 4)) * (h.moving ? 5 : 2) + (h.dash ? 10 : 0);
  c.fillStyle = dark;
  c.beginPath();
  c.moveTo(-8, -34 + bob);
  c.lineTo(8, -34 + bob);
  c.quadraticCurveTo(-4, -18, -16 - flap, -2);
  c.lineTo(-24 - flap, -6);
  c.quadraticCurveTo(-18, -22, -8, -34 + bob);
  c.fill();
  // legs and boots
  const step = h.moving ? Math.sin(t * 16) * 4 : 0;
  c.fillStyle = shade(h.color, -0.15);
  rr(c, -8, -14, 7, 12 + step * 0.3, 3);
  c.fill();
  rr(c, 1, -14, 7, 12 - step * 0.3, 3);
  c.fill();
  c.fillStyle = '#20232e';
  rr(c, -9 + step * 0.5, -5, 9, 6, 3);
  c.fill();
  rr(c, 0 - step * 0.5, -5, 9, 6, 3);
  c.fill();
  // body
  c.fillStyle = h.flash ? '#fff' : h.color;
  rr(c, -11, -36 + bob, 22, 24, 7);
  c.fill();
  // belt
  c.fillStyle = '#ffd23f';
  c.fillRect(-11, -17 + bob, 22, 4);
  // chest badge
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(0, -26 + bob, 6.5, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.scale(h.face < 0 ? -1 : 1, 1);
  c.fillStyle = h.color;
  c.font = 'bold 10px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(h.emblem, 0, -25.5 + bob);
  c.restore();
  // arms: the front one punches
  const p = h.punch ?? 0;
  const reach = p > 0 ? Math.sin(p * Math.PI) * 14 : 0;
  c.fillStyle = h.color;
  c.beginPath();
  c.arc(-12, -24 + bob, 4.5, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = h.color;
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(10, -28 + bob);
  c.lineTo(14 + reach, -24 + bob);
  c.stroke();
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(15 + reach, -24 + bob, 4.8 + (p > 0 ? 1.5 : 0), 0, Math.PI * 2);
  c.fill();
  // head
  c.fillStyle = '#ffd3a6';
  c.beginPath();
  c.arc(0, -46 + bob, 11, 0, Math.PI * 2);
  c.fill();
  // hair
  c.fillStyle = '#3a2618';
  c.beginPath();
  c.arc(0, -48 + bob, 11, Math.PI * 1.05, Math.PI * 1.95);
  c.quadraticCurveTo(4, -52 + bob, -10, -47 + bob);
  c.fill();
  // mask
  c.fillStyle = dark;
  rr(c, -8, -50 + bob, 19, 6, 3);
  c.fill();
  c.fillStyle = '#fff';
  c.beginPath();
  c.ellipse(1, -47 + bob, 2.6, 2, 0, 0, Math.PI * 2);
  c.ellipse(7, -47 + bob, 2.6, 2, 0, 0, Math.PI * 2);
  c.fill();
  // smile
  c.strokeStyle = '#7a3b22';
  c.lineWidth = 1.4;
  c.beginPath();
  c.arc(4, -41 + bob, 3, 0.15 * Math.PI, 0.85 * Math.PI);
  c.stroke();
  c.restore();
}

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
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(0, 0, r * 1.05, r * 0.35, 0, 0, Math.PI * 2);
  c.fill();
  const bob = Math.sin(t * 8 + x * 0.1) * 1.5;
  if (kind === 3) drawBoss(c, t, face, flash, hp);
  else {
    const body = flash ? '#fff' : kind === 0 ? '#8a97b8' : kind === 1 ? '#ffc93a' : kind === 4 ? '#4f8ee0' : '#5b6170';
    const trim = kind === 0 ? '#5a6584' : kind === 1 ? '#c98a00' : '#363a45';
    if (kind === 4) {
      // a hovering gun drone: two fans, one eye and a laser barrel
      const cy = -r - 26 + bob * 2;
      c.strokeStyle = '#2b4a7a';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-r * 1.35, cy - r * 0.35);
      c.lineTo(0, cy);
      c.lineTo(r * 1.35, cy - r * 0.35);
      c.moveTo(face * r * 0.3, cy + r * 0.4);
      c.lineTo(face * r * 1.6, cy + r * 0.45);
      c.stroke();
      c.fillStyle = 'rgba(210,225,245,0.55)';
      for (const d of [-1, 1]) {
        c.beginPath();
        c.ellipse(d * r * 1.35, cy - r * 0.55, r * (0.75 + 0.1 * Math.sin(t * 60)), r * 0.16, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = body;
      c.beginPath();
      c.ellipse(0, cy, r, r * 0.78, 0, 0, Math.PI * 2);
      c.fill();
    } else if (kind === 1) {
      // zippy: a ball on one wheel
      c.fillStyle = '#222';
      c.beginPath();
      c.arc(0, -5, 6, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = body;
      c.beginPath();
      c.arc(0, -r - 6 + bob, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = trim;
      c.fillRect(-r, -r - 7 + bob, r * 2, 3);
    } else {
      // treads
      c.fillStyle = '#2a2d36';
      rr(c, -r, -10, r * 2, 10, 5);
      c.fill();
      c.fillStyle = body;
      rr(c, -r * 0.85, -r * 2 - 4 + bob, r * 1.7, r * 1.8, r * 0.35);
      c.fill();
      c.fillStyle = trim;
      c.fillRect(-r * 0.85, -14 + bob, r * 1.7, 4);
      // antenna
      c.strokeStyle = trim;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -r * 2 - 4 + bob);
      c.lineTo(0, -r * 2 - 12 + bob);
      c.stroke();
      c.fillStyle = Math.sin(t * 6) > 0 ? '#ff3b3b' : '#7a1010';
      c.beginPath();
      c.arc(0, -r * 2 - 13 + bob, 3, 0, Math.PI * 2);
      c.fill();
    }
    // eye(s)
    const ey = kind === 4 ? -r - 26 + bob * 2 : kind === 1 ? -r - 7 + bob : -r * 1.3 + bob;
    const look = face * r * 0.15;
    const eyes = kind === 2 ? [-r * 0.32, r * 0.32] : [0];
    for (const ex of eyes) {
      c.fillStyle = '#1a1a22';
      c.beginPath();
      c.arc(ex + look, ey, r * 0.32, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = frozen ? '#8fe8ff' : '#ff3b3b';
      c.beginPath();
      c.arc(ex + look * 1.3, ey, r * 0.17, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (frozen) {
    c.fillStyle = 'rgba(160,230,255,0.45)';
    c.strokeStyle = 'rgba(230,250,255,0.9)';
    c.lineWidth = 2;
    rr(c, -r * 1.1, -r * 2.3 - (kind === 3 ? r * 0.6 : 0), r * 2.2, r * 2.3 + (kind === 3 ? r * 0.6 : 0), 6);
    c.fill();
    c.stroke();
  }
  c.restore();
}

function drawBoss(c: C, t: number, face: number, flash: boolean, hp: number) {
  const stomp = Math.abs(Math.sin(t * 2)) * 4;
  // legs
  c.fillStyle = '#3b2a4f';
  rr(c, -48, -40, 26, 40 - stomp, 8);
  c.fill();
  rr(c, 22, -40, 26, 40 + stomp - 4, 8);
  c.fill();
  c.fillStyle = '#22182e';
  rr(c, -54, -12, 36, 12, 5);
  c.fill();
  rr(c, 18, -12, 36, 12, 5);
  c.fill();
  // body
  c.fillStyle = flash ? '#fff' : '#6a3fa0';
  rr(c, -62, -130, 124, 96, 24);
  c.fill();
  c.fillStyle = '#4a2a75';
  rr(c, -62, -60, 124, 12, 6);
  c.fill();
  // arms
  c.fillStyle = '#4a2a75';
  const swing = Math.sin(t * 3) * 8;
  rr(c, -86, -118 + swing, 26, 64, 12);
  c.fill();
  rr(c, 60, -118 - swing, 26, 64, 12);
  c.fill();
  c.fillStyle = '#9aa3b5';
  c.beginPath();
  c.arc(-73, -50 + swing, 15, 0, Math.PI * 2);
  c.arc(73, -50 - swing, 15, 0, Math.PI * 2);
  c.fill();
  // glass dome with Doctor Gloom inside
  c.fillStyle = 'rgba(160,220,255,0.35)';
  c.beginPath();
  c.arc(0, -130, 38, Math.PI, 0);
  c.fill();
  c.fillStyle = '#b8e07a';
  c.beginPath();
  c.arc(face * 4, -138, 19, 0, Math.PI * 2);
  c.fill();
  // goggles and grumpy brows
  c.fillStyle = '#222';
  c.beginPath();
  c.arc(face * 4 - 7, -141, 6, 0, Math.PI * 2);
  c.arc(face * 4 + 7, -141, 6, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = hp < 0.3 ? '#ff4040' : '#ffe14a';
  c.beginPath();
  c.arc(face * 4 - 7 + face * 1.5, -141, 2.6, 0, Math.PI * 2);
  c.arc(face * 4 + 7 + face * 1.5, -141, 2.6, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#222';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(face * 4 - 14, -152);
  c.lineTo(face * 4 - 2, -147);
  c.moveTo(face * 4 + 14, -152);
  c.lineTo(face * 4 + 2, -147);
  c.stroke();
  c.beginPath();
  c.arc(face * 4, -127, 5, 1.15 * Math.PI, 1.85 * Math.PI);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.6)';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, -130, 38, Math.PI * 1.15, Math.PI * 1.4);
  c.stroke();
  // chest light: G for Gloom
  c.fillStyle = '#ff3b6b';
  c.beginPath();
  c.arc(0, -92, 14, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff';
  c.font = 'bold 18px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('G', 0, -91);
}

export function drawStar(c: C, x: number, y: number, t: number, r = 9) {
  c.save();
  c.translate(x, y - 10 - Math.sin(t * 5 + x) * 3);
  c.scale(Math.cos(t * 4 + y), 1);
  c.fillStyle = '#ffd23f';
  c.strokeStyle = '#b37a00';
  c.lineWidth = 2;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr2 = i % 2 ? r * 0.45 : r;
    c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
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
  c.strokeText(word, 0, 0);
  c.fillStyle = color;
  c.fillText(word, 0, 0);
  c.restore();
}

/** A spiky comic burst. */
export function drawBurst(c: C, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const rr2 = i % 2 ? r * 0.55 : r;
    c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
  }
  c.closePath();
  c.fill();
}

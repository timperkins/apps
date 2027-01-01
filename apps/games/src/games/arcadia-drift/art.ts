// Every character, enemy and object in Arcadia Drift, drawn in code (no image files). Heroes are little
// 3/4-view chibi figures with outlines and soft shading; glitch enemies are made of glowing pixels.
import { HEROES } from './data';

export const INK = '#1c1233';
type C = CanvasRenderingContext2D;

export function rr(ctx: C, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fillStroke(ctx: C, fill: string | CanvasGradient, lw = 1.6) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function vgrad(ctx: C, y0: number, y1: number, c: string) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, shade(c, 0.25));
  g.addColorStop(1, shade(c, -0.25));
  return g;
}

export function shadow(ctx: C, x: number, y: number, rx: number, ry = rx * 0.4) {
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export interface HeroPose {
  walk: number;
  atk: number;
  down?: boolean;
  flash?: boolean;
  ghost?: boolean;
}

/** A hero standing at (x, y) (their feet), facing `face`. */
export function drawHero(ctx: C, hero: number, x: number, y: number, face: number, t: number, pose: HeroPose, scale = 1) {
  const h = HEROES[hero];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (pose.ghost) ctx.globalAlpha *= 0.55;
  shadow(ctx, 0, 1, 13);
  if (pose.down) {
    // knocked out: lying down with stars
    ctx.rotate(Math.PI / 2.2);
    ctx.translate(-14, -4);
  }
  const fx = Math.cos(face), fy = Math.sin(face);
  const back = fy < -0.55; // facing away from the camera
  const flip = fx < -0.1 ? -1 : 1;
  const bob = Math.abs(Math.sin(pose.walk * 9)) * 2;
  const step = Math.sin(pose.walk * 9) * 3;
  ctx.translate(0, -bob);

  // short, round proportions: stubby legs, a body that is wider than tall and the head sitting low on it
  // (the body and back items are drawn in their old numbers and squashed by torso())
  const torso = (draw: () => void) => { ctx.save(); ctx.translate(0, -6); ctx.scale(1.1, 13 / 16); ctx.translate(0, 7); draw(); ctx.restore(); };

  // legs
  const pants = hero === 5 ? '#c9d0dc' : hero === 2 ? '#e8ebf2' : shade(h.c1, -0.45);
  for (const side of [-1, 1]) {
    rr(ctx, side * 4.5 - 3.5, -6 + (side > 0 ? step : -step) * 0.4, 7, 6, 1);
    fillStroke(ctx, pants, 1.3);
    // boots
    rr(ctx, side * 4.5 - 4, -2.5 + (side > 0 ? step : -step) * 0.4, 8, 4, 2);
    fillStroke(ctx, hero === 4 ? '#ffffff' : '#3a2a26', 1.2);
  }

  // things worn on the back
  if (!back) torso(() => backItems(ctx, hero, flip, t));

  // arms: the weapon arm swings when attacking
  const swing = pose.atk > 0 ? Math.sin((1 - pose.atk / 0.22) * Math.PI) : 0;
  const armA = face + (pose.atk > 0 ? (swing - 0.5) * 2.2 : 0);
  const hx = Math.cos(armA) * 12, hy = Math.sin(armA) * 6 - 12;
  const drawWeapon = () => {
    weapon(ctx, hero, hx, hy, armA, t, pose.atk);
    ctx.beginPath();
    ctx.arc(hx, hy, 3.4, 0, Math.PI * 2);
    fillStroke(ctx, hero === 5 ? '#dfe5ee' : h.skin, 1.2);
  };
  if (back) drawWeapon();

  // body
  torso(() => {
    rr(ctx, -9.5, -23, 19, 16, 2);
    fillStroke(ctx, vgrad(ctx, -23, -7, h.c1));
    // trim and belt
    ctx.fillStyle = h.c2;
    if (hero === 1) { ctx.fillRect(-9, -22, 18, 3.5); }
    else if (hero === 2) { ctx.fillRect(-9, -15, 18, 2.4); ctx.fillStyle = '#5ab0ff'; ctx.fillRect(-3, -20, 6, 4); }
    else if (hero === 3) { ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(0, -12); ctx.lineTo(6, -22); ctx.fill(); }
    else if (hero === 4) { ctx.fillRect(-1.5, -23, 3, 16); }
    else if (hero === 5) { ctx.fillStyle = h.c2; ctx.globalAlpha *= 0.9; ctx.beginPath(); ctx.arc(0, -16, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha /= 0.9; }
    else { ctx.fillRect(-9, -12.5, 18, 2.6); }
    if (hero === 0) {
      // pixel armor squares
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (let i = 0; i < 6; i++) ctx.fillRect(-8 + (i % 3) * 6, -21 + Math.floor(i / 3) * 5, 4, 4);
    }
  });

  // the off hand
  ctx.beginPath();
  ctx.arc(-flip * 11, -11 + step * 0.3, 3.4, 0, Math.PI * 2);
  fillStroke(ctx, hero === 5 ? '#dfe5ee' : h.skin, 1.2);

  // head
  ctx.save();
  ctx.translate(0, -27);
  drawHead(ctx, hero, back, flip, fx, t);
  ctx.restore();

  // weapon hand in front when facing the camera (behind the body when facing away, drawn earlier)
  if (!back) drawWeapon();

  if (pose.flash) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,120,120,.35)';
    ctx.beginPath(); ctx.ellipse(0, -17, 15, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  if (pose.down) {
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + (i * Math.PI * 2) / 3;
      star(ctx, x + Math.cos(a) * 12 * scale, y - 26 * scale + Math.sin(a) * 4 * scale, 3.2 * scale, '#ffe26a');
    }
  }
}

export function star(ctx: C, x: number, y: number, r: number, c: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = c;
  ctx.fill();
}

function eyes(ctx: C, fx: number, iris: string, glow = false) {
  const ox = Math.max(-2.5, Math.min(2.5, fx * 2.5));
  for (const side of [-1, 1]) {
    const ex = side * 4 + ox, ey = 1.5;
    if (glow) {
      ctx.fillStyle = iris;
      rr(ctx, ex - 2.2, ey - 1.6, 4.4, 3.2, 1.4);
      ctx.fill();
      continue;
    }
    // tall dark eyes with a band of color, a glint and a thick brow, like My Character's
    ctx.fillStyle = '#231a2b';
    rr(ctx, ex - 2, ey - 2.8, 4, 5.8, 1.5); ctx.fill();
    ctx.fillStyle = iris;
    rr(ctx, ex - 1.3, ey + 0.5, 2.6, 2, 0.9); ctx.fill();
    ctx.fillStyle = '#fff';
    rr(ctx, ex - 1.3, ey - 2.2, 1.4, 1.5, 0.6); ctx.fill();
    ctx.fillStyle = '#2a1a18';
    rr(ctx, ex - 2.5, ey - 4.7, 5, 1.3, 0.4); ctx.fill();
  }
  // a little smile
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(ox, 5.5, 1.8, 0.2, Math.PI - 0.2);
  ctx.stroke();
}

function drawHead(ctx: C, hero: number, back: boolean, flip: number, fx: number, t: number) {
  const h = HEROES[hero];
  const face = () => {
    rr(ctx, -10.5, -10, 21, 20, 2.5); // a square block head
    fillStroke(ctx, h.skin);
    // cheeks
    if (!back) {
      ctx.fillStyle = 'rgba(255,120,120,.25)';
      ctx.beginPath(); ctx.arc(-6, 4, 2, 0, Math.PI * 2); ctx.arc(6, 4, 2, 0, Math.PI * 2); ctx.fill();
    }
  };
  switch (hero) {
    case 0: { // pixel knight helmet
      rr(ctx, -11.5, -11, 23, 22, 3);
      fillStroke(ctx, vgrad(ctx, -11, 11, '#8ea4c8'));
      ctx.fillStyle = 'rgba(255,255,255,.22)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-8 + i * 4.5, -9, 3, 3);
      if (!back) {
        rr(ctx, -8, -3, 16, 9, 3);
        fillStroke(ctx, h.skin, 1.2);
        ctx.save(); ctx.translate(0, -1.5); eyes(ctx, fx, '#2a4a9a'); ctx.restore();
      }
      // plume
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.quadraticCurveTo(6 * -flip, -19, 12 * -flip, -14); ctx.quadraticCurveTo(5 * -flip, -14, 0, -9);
      fillStroke(ctx, '#e8484a', 1.2);
      break;
    }
    case 1: { // ninja
      face();
      rr(ctx, -11.5, -12, 23, 8, 2);
      fillStroke(ctx, h.hair, 1.4);
      // ponytail
      ctx.beginPath(); ctx.moveTo(-flip * 6, -7); ctx.quadraticCurveTo(-flip * 18, -6 + Math.sin(t * 6) * 2, -flip * 16, 6); ctx.quadraticCurveTo(-flip * 12, -2, -flip * 4, -4);
      fillStroke(ctx, h.hair, 1.2);
      if (!back) eyes(ctx, fx, '#4a2030');
      else { rr(ctx, -10.5, -10, 21, 20, 2.5); fillStroke(ctx, h.hair); }
      // headband
      ctx.fillStyle = h.c2; ctx.fillRect(-10.5, -5, 21, 3);
      ctx.beginPath(); ctx.moveTo(-flip * 10, -4); ctx.lineTo(-flip * 17, -1 + Math.sin(t * 8) * 2); ctx.lineTo(-flip * 15, 2); ctx.closePath(); ctx.fill();
      break;
    }
    case 2: { // astronaut bubble helmet
      rr(ctx, -13, -13, 26, 25, 4);
      fillStroke(ctx, '#eef1f8');
      if (!back) {
        rr(ctx, -9.5, -8, 19, 17, 2.5); fillStroke(ctx, h.skin, 1.2);
        ctx.fillStyle = h.hair; ctx.beginPath(); ctx.ellipse(0, -5, 9, 4, 0, Math.PI, Math.PI * 2); ctx.fill();
        eyes(ctx, fx, '#2a1a10');
        ctx.fillStyle = 'rgba(160,220,255,.28)';
        rr(ctx, -10, -8.5, 20, 18, 2.5); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        ctx.beginPath(); ctx.ellipse(-5, -4, 2.5, 1.2, -0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = h.c2; ctx.fillRect(-2, -13, 4, 4);
      break;
    }
    case 3: { // witch
      // long hair behind
      rr(ctx, -12.5, -9, 25, 24, 3); fillStroke(ctx, h.hair, 1.3);
      if (!back) { face(); eyes(ctx, fx, '#6a3a9a'); ctx.fillStyle = h.hair; ctx.beginPath(); ctx.ellipse(0, -5, 10.5, 5, 0, Math.PI, Math.PI * 2); ctx.fill(); }
      // hat
      ctx.beginPath(); ctx.ellipse(0, -7, 17, 4.5, 0, 0, Math.PI * 2); fillStroke(ctx, h.c1);
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.quadraticCurveTo(-4, -22, flip * 8, -28 + Math.sin(t * 2) * 1.5); ctx.quadraticCurveTo(4, -18, 9, -8); ctx.closePath();
      fillStroke(ctx, vgrad(ctx, -28, -8, h.c1));
      ctx.fillStyle = h.c2; ctx.fillRect(-8.5, -11, 17, 2.4);
      star(ctx, -2, -17, 2.4, h.c2); star(ctx, 3, -13, 1.6, '#fff4c0');
      break;
    }
    case 4: { // racer helmet with goggles
      face();
      if (!back) eyes(ctx, fx, '#3a2010');
      ctx.beginPath(); ctx.ellipse(0, -3, 12, 9.5, 0, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(11, -1); ctx.lineTo(-11, -1); ctx.closePath();
      fillStroke(ctx, vgrad(ctx, -12, 0, h.c1));
      ctx.fillStyle = '#fff'; ctx.fillRect(-2, -12, 4, 11);
      // goggles on the forehead
      ctx.fillStyle = '#2a2a3a'; ctx.fillRect(-10, -4, 20, 2.4);
      for (const sx of [-4.5, 4.5]) { ctx.beginPath(); ctx.arc(sx, -4, 3.2, 0, Math.PI * 2); fillStroke(ctx, '#7ad8ff', 1.1); }
      // cap brim
      if (!back) { ctx.beginPath(); ctx.ellipse(flip * 5, -1, 8, 2.5, 0, 0, Math.PI * 2); fillStroke(ctx, h.c1, 1.1); }
      break;
    }
    case 5: { // android
      rr(ctx, -11, -10, 22, 20, 7);
      fillStroke(ctx, vgrad(ctx, -10, 10, '#eef2f8'));
      if (!back) {
        rr(ctx, -8.5, -4, 17, 9, 4);
        fillStroke(ctx, '#1a2238', 1.2);
        const blink = Math.sin(t * 1.7) > 0.97;
        if (!blink) eyes(ctx, fx, h.c2, true);
      }
      // headphones
      for (const sx of [-1, 1]) { rr(ctx, sx * 11 - 3, -4, 6, 9, 3); fillStroke(ctx, h.c2, 1.2); }
      ctx.strokeStyle = h.c2; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, -2, 11.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = h.c2; ctx.globalAlpha *= 0.6 + Math.sin(t * 4) * 0.3; ctx.beginPath(); ctx.arc(0, -11, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      break;
    }
    case 6: { // pirate
      rr(ctx, -11.5, -8, 23, 22, 3); fillStroke(ctx, h.hair, 1.3);
      if (!back) { face(); eyes(ctx, fx, '#3a2010'); }
      // tricorn hat
      ctx.beginPath(); ctx.moveTo(-15, -4); ctx.quadraticCurveTo(-8, -9, 0, -8); ctx.quadraticCurveTo(8, -9, 15, -4); ctx.quadraticCurveTo(10, -17, 0, -17); ctx.quadraticCurveTo(-10, -17, -15, -4);
      fillStroke(ctx, vgrad(ctx, -17, -4, '#2a1a18'));
      ctx.strokeStyle = h.c2; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-13, -5.5); ctx.quadraticCurveTo(0, -11, 13, -5.5); ctx.stroke();
      // skull
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -12, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(-1.6, -10.4, 3.2, 2);
      ctx.fillStyle = INK; ctx.fillRect(-1.5, -12.6, 1, 1); ctx.fillRect(0.5, -12.6, 1, 1);
      break;
    }
    default: { // ranger
      face();
      if (!back) eyes(ctx, fx, '#2f6a2a');
      // messy leafy hair
      ctx.fillStyle = h.hair;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI;
        const r = i % 2 ? 11 : 14.5;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r - 2);
      }
      ctx.lineTo(10, 0); ctx.lineTo(-10, 0); ctx.closePath();
      fillStroke(ctx, h.hair, 1.2);
      if (back) { ctx.beginPath(); ctx.ellipse(0, 1, 10.5, 9, 0, 0, Math.PI * 2); fillStroke(ctx, h.hair); }
      ctx.fillStyle = '#7ad860'; ctx.beginPath(); ctx.ellipse(flip * 7, -11, 3, 1.5, 0.6 * flip, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function backItems(ctx: C, hero: number, flip: number, t: number) {
  if (hero === 0) {
    // pixel shield on the back arm
    ctx.save(); ctx.translate(-flip * 11, -14);
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(6, 2); ctx.quadraticCurveTo(0, 9, -6, 2); ctx.closePath();
    fillStroke(ctx, '#3a5ab8', 1.3);
    ctx.fillStyle = '#f2d65a'; ctx.fillRect(-1.2, -6, 2.4, 10); ctx.fillRect(-4.5, -3, 9, 2.4);
    ctx.restore();
  } else if (hero === 3 || hero === 6) {
    // cape
    ctx.beginPath(); ctx.moveTo(-9, -22); ctx.quadraticCurveTo(-13, -8, -10 + Math.sin(t * 3) * 2, -3); ctx.lineTo(10 + Math.sin(t * 3 + 1) * 2, -3); ctx.quadraticCurveTo(13, -8, 9, -22); ctx.closePath();
    fillStroke(ctx, hero === 3 ? '#3a2268' : '#4a1a18', 1.2);
  } else if (hero === 7 || hero === 2) {
    // backpack
    rr(ctx, -flip * 4 - 7, -24, 14, 14, 4);
    fillStroke(ctx, hero === 7 ? '#8a6a3a' : '#c8ccd8', 1.3);
  }
}

function weapon(ctx: C, hero: number, x: number, y: number, a: number, t: number, atk: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  switch (hero) {
    case 0: // sword
      rr(ctx, 2, -2, 22, 4, 1.5); fillStroke(ctx, '#dfe8ff', 1.3);
      ctx.fillStyle = '#7ad8ff'; ctx.fillRect(5, -0.6, 16, 1.2);
      rr(ctx, -1, -5, 3, 10, 1); fillStroke(ctx, '#f2c64a', 1.1);
      break;
    case 1: // katana
      ctx.beginPath(); ctx.moveTo(2, -1.5); ctx.quadraticCurveTo(16, -3, 26, -0.5); ctx.lineTo(2, 1.5); ctx.closePath(); fillStroke(ctx, '#eef2ff', 1.1);
      rr(ctx, -5, -1.5, 7, 3, 1); fillStroke(ctx, '#e2384a', 1);
      break;
    case 2: // blaster
      rr(ctx, -1, -3.5, 15, 7, 2.5); fillStroke(ctx, '#f28a2e', 1.3);
      rr(ctx, 12, -2, 5, 4, 1); fillStroke(ctx, '#5ab0ff', 1);
      break;
    case 3: { // staff with orb
      ctx.strokeStyle = '#6a4424'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(18, 0); ctx.stroke();
      const g = ctx.createRadialGradient(21, 0, 0, 21, 0, 6);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#a68cff'); g.addColorStop(1, '#5b3a8e');
      ctx.beginPath(); ctx.arc(21, 0, 4.8 + Math.sin(t * 5) * 0.5, 0, Math.PI * 2); fillStroke(ctx, g, 1.1);
      break;
    }
    case 4: // fists: a glove
      if (atk > 0) { ctx.beginPath(); ctx.arc(6, 0, 5, 0, Math.PI * 2); fillStroke(ctx, '#ffffff', 1.3); }
      break;
    case 5: // arm cannon
      rr(ctx, -2, -4.5, 16, 9, 4); fillStroke(ctx, '#dfe5ee', 1.3);
      ctx.fillStyle = '#36d6ff'; ctx.beginPath(); ctx.arc(14, 0, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    case 6: // flintlock
      rr(ctx, 0, -2, 16, 4, 1.5); fillStroke(ctx, '#5a4a40', 1.2);
      rr(ctx, -3, -2, 6, 8, 2); fillStroke(ctx, '#8a5a30', 1.1);
      ctx.fillStyle = '#e8c070'; ctx.fillRect(2, -2.5, 3, 5);
      break;
    default: { // bow
      ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(2, 0, 11, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = '#f4ead0'; ctx.lineWidth = 0.9;
      const pull = atk > 0 ? -4 : 0;
      ctx.beginPath(); ctx.moveTo(2 + Math.cos(-1.2) * 11, Math.sin(-1.2) * 11); ctx.lineTo(pull, 0); ctx.lineTo(2 + Math.cos(1.2) * 11, Math.sin(1.2) * 11); ctx.stroke();
    }
  }
  // the melee swoosh
  if (atk > 0 && (hero === 0 || hero === 1 || hero === 4)) {
    const f = 1 - atk / 0.22;
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - f)})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, hero === 0 ? 30 : 24, -1.1, 1.1); ctx.stroke();
  }
  ctx.restore();
}

// ---------- Tokens, the arcade-cabinet robot ----------

export function drawTokens(ctx: C, x: number, y: number, t: number, look: number, scale = 1, clean = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  shadow(ctx, 0, 2, 34, 12);
  const bob = Math.sin(t * 1.6) * 1.5;
  // legs
  for (const s of [-1, 1]) {
    rr(ctx, s * 14 - 6, -24, 12, 24, 4); fillStroke(ctx, vgrad(ctx, -24, 0, '#d8d2c4'));
    rr(ctx, s * 14 - 9, -5, 18, 7, 3); fillStroke(ctx, '#5a4a44');
  }
  ctx.translate(0, bob);
  // body: an old cabinet
  rr(ctx, -28, -96, 56, 72, 7);
  fillStroke(ctx, vgrad(ctx, -96, -24, '#a8423c'), 2);
  rr(ctx, -22, -58, 44, 26, 4); fillStroke(ctx, '#e6dcc6', 1.6);
  // control panel buttons
  const bc = ['#e8484a', '#ffd23f', '#3d8bff', '#48c060'];
  bc.forEach((c, i) => { ctx.beginPath(); ctx.arc(-12 + i * 8, -48, 2.8, 0, Math.PI * 2); fillStroke(ctx, c, 1); });
  ctx.fillStyle = '#2a2230'; ctx.fillRect(-16, -40, 6, 4); ctx.beginPath(); ctx.arc(-13, -42, 2.6, 0, Math.PI * 2); ctx.fill();
  // coin slot
  rr(ctx, 6, -40, 10, 5, 1.5); fillStroke(ctx, '#f2c64a', 1);
  // arms
  const wave = Math.sin(t * 2.2) * 0.25;
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 28, -78); ctx.rotate(-s * (0.35 + (s > 0 ? wave : 0)));
    rr(ctx, -4, 0, 8, 30, 4); fillStroke(ctx, '#d8d2c4', 1.5);
    ctx.beginPath(); ctx.arc(0, 32, 6, 0, Math.PI * 2); fillStroke(ctx, '#9aa0aa', 1.5);
    ctx.restore();
  }
  // head: the screen
  rr(ctx, -30, -136, 60, 44, 8); fillStroke(ctx, vgrad(ctx, -136, -92, '#b8483e'), 2);
  rr(ctx, -24, -130, 48, 32, 6);
  const g = ctx.createLinearGradient(0, -130, 0, -98);
  g.addColorStop(0, '#16283a'); g.addColorStop(1, '#0a1220');
  fillStroke(ctx, g, 1.6);
  // happy face on the screen
  ctx.strokeStyle = '#6ef0ff';
  ctx.shadowColor = '#6ef0ff';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  const ex = Math.max(-4, Math.min(4, look * 4));
  const blink = Math.sin(t * 0.9) > 0.985;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    if (blink) { ctx.moveTo(s * 9 + ex - 4, -118); ctx.lineTo(s * 9 + ex + 4, -118); }
    else ctx.arc(s * 9 + ex, -116, 4.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(ex, -112, 8, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineCap = 'butt';
  // scanlines
  ctx.fillStyle = 'rgba(110,240,255,.06)';
  for (let i = 0; i < 8; i++) ctx.fillRect(-24, -130 + i * 4, 48, 1.5);
  // vines (fewer the more the arcade is fixed up)
  const vines = Math.max(0, 1 - clean);
  if (vines > 0) {
    ctx.strokeStyle = `rgba(62,140,60,${0.9 * vines})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-30, -130); ctx.bezierCurveTo(-40, -100, -18, -80, -28, -40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(30, -100); ctx.bezierCurveTo(20, -70, 34, -50, 24, -26); ctx.stroke();
    ctx.fillStyle = `rgba(90,180,80,${vines})`;
    for (const [lx, ly] of [[-34, -108], [-26, -78], [-30, -52], [28, -84], [26, -58], [-22, -134], [18, -136]]) {
      ctx.beginPath(); ctx.ellipse(lx, ly, 4, 2.2, 0.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// ---------- glitch enemies: made of glowing pixels ----------

function px(ctx: C, x: number, y: number, s: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
}

const PINK = '#ff3fb4', DARK = '#1a0a24', MID = '#4a1a5a', CYAN = '#5ae8ff';

export function drawEnemy(ctx: C, kind: string, x: number, y: number, t: number, face: number, hit: boolean, tele = 0, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const flip = Math.cos(face) < 0 ? -1 : 1;
  switch (kind) {
    case 'glitchling': {
      shadow(ctx, 0, 2, 13);
      const hop = Math.abs(Math.sin(t * 10)) * 3;
      ctx.translate(0, -8 - hop);
      // legs
      ctx.strokeStyle = DARK; ctx.lineWidth = 2.6;
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
        const a = Math.sin(t * 14 + i * 2) * 2;
        ctx.beginPath(); ctx.moveTo(s * 4, -1 + i * 2); ctx.lineTo(s * (11 + i), 2 + i * 2 + a); ctx.lineTo(s * (13 + i), 9 + hop); ctx.stroke();
      }
      for (let gy = -2; gy <= 2; gy++) for (let gx = -2; gx <= 2; gx++) {
        if (Math.abs(gx) + Math.abs(gy) > 3) continue;
        px(ctx, gx * 4, gy * 4, 4.4, (gx + gy + Math.floor(t * 6)) % 3 === 0 ? MID : DARK);
      }
      px(ctx, -3 * flip + 1, -2, 3.2, PINK); px(ctx, 4 * flip + 1, -2, 3.2, PINK);
      break;
    }
    case 'crawler': {
      shadow(ctx, 0, 2, 17);
      ctx.translate(0, -11 + Math.sin(t * 6) * 1.5);
      for (let gy = -3; gy <= 3; gy++) for (let gx = -4; gx <= 4; gx++) {
        if (gx * gx * 0.6 + gy * gy > 10) continue;
        const flick = Math.sin(t * 9 + gx * 3 + gy) > 0.7;
        px(ctx, gx * 4, gy * 4, 4.4, flick ? PINK : (gx + gy) % 2 ? DARK : MID);
      }
      // jaws
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) ctx.fillRect(flip * 6 + i * 3 * flip - 1, 5, 2, 3);
      px(ctx, flip * 7, -4, 3.6, '#ffe0f4'); px(ctx, flip * 12, -4, 3.6, '#ffe0f4');
      break;
    }
    case 'golem': {
      shadow(ctx, 0, 3, 22);
      const st = Math.sin(t * 4) * 2;
      ctx.translate(0, -2);
      // feet
      rr(ctx, -16, -10 + st, 12, 10, 2); fillStroke(ctx, '#3a2448', 1.5);
      rr(ctx, 4, -10 - st, 12, 10, 2); fillStroke(ctx, '#3a2448', 1.5);
      // body blocks
      rr(ctx, -18, -40, 36, 30, 3); fillStroke(ctx, vgrad(ctx, -40, -10, '#5a3a72'), 2);
      rr(ctx, -13, -58, 26, 20, 3); fillStroke(ctx, vgrad(ctx, -58, -38, '#6a4a82'), 2);
      // arms
      rr(ctx, -27, -38 - st, 10, 22, 2); fillStroke(ctx, '#4a2e60', 1.5);
      rr(ctx, 17, -38 + st, 10, 22, 2); fillStroke(ctx, '#4a2e60', 1.5);
      // pink cracks
      ctx.strokeStyle = PINK; ctx.lineWidth = 1.6; ctx.shadowColor = PINK; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(-10, -36); ctx.lineTo(-4, -28); ctx.lineTo(-8, -20); ctx.moveTo(8, -34); ctx.lineTo(4, -24); ctx.lineTo(10, -16); ctx.stroke();
      ctx.shadowBlur = 0;
      px(ctx, -5 + flip * 2, -50, 4, PINK); px(ctx, 5 + flip * 2, -50, 4, PINK);
      break;
    }
    case 'wisp': {
      shadow(ctx, 0, 2, 10);
      ctx.translate(0, -22 + Math.sin(t * 3) * 4);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
      g.addColorStop(0, 'rgba(90,232,255,.7)'); g.addColorStop(1, 'rgba(255,63,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4 + t * 2, r = 4 + ((i * 7) % 9);
        px(ctx, Math.cos(a) * r, Math.sin(a) * r, 3 + (i % 3), i % 3 ? CYAN : PINK);
      }
      px(ctx, -3, -1, 3, '#fff'); px(ctx, 3, -1, 3, '#fff');
      break;
    }
    case 'bat': {
      shadow(ctx, 0, 2, 8);
      ctx.translate(0, -26 + Math.sin(t * 5) * 3);
      const flap = Math.sin(t * 20);
      for (const s of [-1, 1]) for (let i = 1; i <= 3; i++) px(ctx, s * i * 4.5, -flap * i * 2 + i, 4.5, i === 3 ? PINK : DARK);
      px(ctx, 0, 0, 7, DARK);
      px(ctx, -1.5, -1, 2, PINK); px(ctx, 1.5, -1, 2, PINK);
      break;
    }
    case 'bomber': {
      const lit = tele > 0;
      shadow(ctx, 0, 2, 12);
      if (lit) { ctx.strokeStyle = `rgba(255,120,60,${0.5 + Math.sin(t * 30) * 0.4})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 84, 84 * 0.7, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.translate(0, -12 - Math.abs(Math.sin(t * 12)) * 3);
      ctx.strokeStyle = DARK; ctx.lineWidth = 2.6;
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(s * 6, 4); ctx.lineTo(s * (12 + i * 3), 12 + Math.sin(t * 16 + i) * 2); ctx.stroke(); }
      ctx.fillStyle = lit && Math.floor(t * 16) % 2 ? '#fff' : '#2a1a2e'; ctx.beginPath(); ctx.arc(0, -2, lit ? 14 : 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff8a3a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -12); ctx.quadraticCurveTo(6, -22, 12, -20); ctx.stroke();
      px(ctx, 12, -21 + Math.sin(t * 20) * 1.5, 6, Math.floor(t * 14) % 2 ? '#ffe26a' : '#ff6a3a');
      px(ctx, -4 + flip * 2, -3, 3.4, '#ffb84a'); px(ctx, 4 + flip * 2, -3, 3.4, '#ffb84a');
      break;
    }
    case 'blob': {
      shadow(ctx, 0, 3, 20);
      const sq = Math.sin(t * 5) * 0.12;
      ctx.translate(0, -2); ctx.scale(1 + sq, 1 - sq);
      ctx.fillStyle = '#5a1a6a'; ctx.beginPath(); ctx.ellipse(0, -15, 21, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PINK; ctx.lineWidth = 2; ctx.stroke();
      // the two glitches waiting inside
      for (const s of [-1, 1]) { px(ctx, s * 8, -13 + Math.sin(t * 4 + s) * 2, 9, DARK); px(ctx, s * 8 - 2, -15, 2.5, PINK); px(ctx, s * 8 + 2, -15, 2.5, PINK); }
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-8, -25, 5, 3, -0.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'guard': {
      shadow(ctx, 0, 3, 17);
      const st = Math.sin(t * 6) * 2;
      rr(ctx, -11, -10 + st, 9, 10, 2); fillStroke(ctx, '#2e2a4e', 1.5);
      rr(ctx, 2, -10 - st, 9, 10, 2); fillStroke(ctx, '#2e2a4e', 1.5);
      const sx = Math.cos(face), sy = Math.sin(face);
      const shield = () => {
        ctx.save(); ctx.translate(sx * 17, -20 + sy * 11); ctx.scale(0.35 + Math.abs(sy) * 0.65, 1);
        rr(ctx, -15, -17, 30, 34, 6); fillStroke(ctx, vgrad(ctx, -17, 17, '#c8f4ff'), 2);
        ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-8, 8); ctx.lineTo(8, -10); ctx.stroke();
        ctx.restore();
      };
      if (sy < 0) shield();
      rr(ctx, -13, -34, 26, 26, 5); fillStroke(ctx, vgrad(ctx, -34, -8, '#5a56a0'), 2);
      rr(ctx, -10, -50, 20, 18, 5); fillStroke(ctx, '#6e6ac0', 2);
      if (sy > -0.4) { ctx.fillStyle = INK; ctx.fillRect(-7 + sx * 3, -44, 14, 5); px(ctx, -3 + sx * 3, -42, 3, CYAN); px(ctx, 4 + sx * 3, -42, 3, CYAN); }
      if (sy >= 0) shield();
      break;
    }
    case 'prism': {
      shadow(ctx, 0, 6, 34, 12);
      ctx.translate(0, -58 + Math.sin(t * 2) * 6);
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 80);
      g.addColorStop(0, 'rgba(190,240,255,.5)'); g.addColorStop(1, 'rgba(154,122,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 80, 0, Math.PI * 2); ctx.fill();
      // shards going round
      for (let i = 0; i < 6; i++) { const a = t * 1.3 + i * 1.047; ctx.save(); ctx.translate(Math.cos(a) * 52, Math.sin(a) * 20); ctx.rotate(a); ctx.fillStyle = `hsl(${i * 60} 90% 72%)`; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(5, 0); ctx.lineTo(0, 10); ctx.lineTo(-5, 0); ctx.fill(); ctx.restore(); }
      // the gown and body
      ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(32, 46); ctx.lineTo(0, 56); ctx.lineTo(-32, 46); ctx.closePath(); fillStroke(ctx, vgrad(ctx, -30, 56, '#b48aff'), 2.4);
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 56); ctx.moveTo(0, 0); ctx.lineTo(24, 28); ctx.moveTo(0, 0); ctx.lineTo(-24, 28); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -42, 17, 0, Math.PI * 2); fillStroke(ctx, '#e8f8ff', 2.2);
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 7 - 4, -56); ctx.lineTo(i * 7, -76 + Math.abs(i) * 5); ctx.lineTo(i * 7 + 4, -56); ctx.closePath(); fillStroke(ctx, `hsl(${190 + i * 40} 95% 75%)`, 1.6); }
      px(ctx, -6 + flip * 2, -42, 5, INK); px(ctx, 6 + flip * 2, -42, 5, INK);
      break;
    }
    case 'rex': {
      if (tele > 0) {
        // where he's about to run
        ctx.save(); ctx.rotate(face); const lg = ctx.createLinearGradient(0, 0, 620, 0); lg.addColorStop(0, 'rgba(255,120,40,.5)'); lg.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = lg; ctx.fillRect(0, -40, 620, 80); ctx.restore();
      }
      shadow(ctx, 0, 6, 56, 18);
      if (tele > 0) ctx.translate(Math.sin(t * 60) * 2, 0);
      ctx.scale(flip, 1);
      const st = Math.sin(t * 5) * 4;
      // tail, legs
      ctx.beginPath(); ctx.moveTo(-26, -46); ctx.lineTo(-80, -60 + st); ctx.lineTo(-28, -24); ctx.closePath(); fillStroke(ctx, '#8a4a26', 2.4);
      for (const s of [-1, 1]) { rr(ctx, s * 18 - 11, -26 + s * st * 0.6, 22, 28, 4); fillStroke(ctx, '#6e3a1e', 2.2); }
      rr(ctx, -36, -78, 70, 56, 12); fillStroke(ctx, vgrad(ctx, -78, -22, '#b8642e'), 2.6);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-26 + i * 17, -70, 2.6, 0, Math.PI * 2); ctx.fill(); }
      // a big gear on his side
      ctx.save(); ctx.translate(-4, -48); ctx.rotate(t * 2); ctx.fillStyle = '#e0b060'; for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-4, -20, 8, 10); } ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#6e3a1e'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      // the head and jaws
      rr(ctx, 14, -112, 58, 36, 7); fillStroke(ctx, vgrad(ctx, -112, -76, '#c8743a'), 2.6);
      const jaw = 4 + Math.abs(Math.sin(t * 6)) * 5; rr(ctx, 20, -78 + jaw, 48, 13, 4); fillStroke(ctx, '#8a4a26', 2.2);
      ctx.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(26 + i * 9, -76); ctx.lineTo(30 + i * 9, -68); ctx.lineTo(34 + i * 9, -76); ctx.fill(); }
      ctx.shadowColor = '#ffb84a'; ctx.shadowBlur = 10; px(ctx, 44, -98, 9, '#ffe26a'); ctx.shadowBlur = 0; px(ctx, 46, -98, 4, INK);
      rr(ctx, 26, -58, 18, 8, 3); fillStroke(ctx, '#8a4a26', 1.8);
      break;
    }
    case 'warden': {
      if (tele > 0) {
        const f = 1 - tele;
        ctx.strokeStyle = `rgba(255,63,180,${0.35 + f * 0.6})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.beginPath(); ctx.ellipse(0, 0, 175, 175 * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(255,63,180,${f * 0.18})`; ctx.fill();
      }
      shadow(ctx, 0, 4, 50, 18);
      const lift = tele > 0 ? -(1 - tele) * 18 : Math.sin(t * 2) * 2;
      ctx.translate(0, lift);
      for (const s of [-1, 1]) { rr(ctx, s * 24 - 13, -22, 26, 24, 3); fillStroke(ctx, '#2e1c3c', 2); }
      rr(ctx, -40, -88, 80, 66, 5); fillStroke(ctx, vgrad(ctx, -88, -22, '#4a2e62'), 2.4);
      // block pattern
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-40 + i * 20, -88); ctx.lineTo(-40 + i * 20, -22); ctx.stroke(); }
      for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-40, -88 + i * 22); ctx.lineTo(40, -88 + i * 22); ctx.stroke(); }
      // arms
      const sw = Math.sin(t * 3) * 4;
      rr(ctx, -62, -84 + sw, 22, 50, 4); fillStroke(ctx, '#3a2450', 2);
      rr(ctx, 40, -84 - sw, 22, 50, 4); fillStroke(ctx, '#3a2450', 2);
      // head and crown of cubes
      rr(ctx, -24, -120, 48, 34, 4); fillStroke(ctx, vgrad(ctx, -120, -86, '#5e3e7a'), 2.2);
      for (let i = 0; i < 5; i++) { rr(ctx, -24 + i * 10, -132 - (i % 2) * 6, 8, 12, 1); fillStroke(ctx, '#f2c64a', 1.4); }
      ctx.shadowColor = PINK; ctx.shadowBlur = 10;
      px(ctx, -10, -104, 8, PINK); px(ctx, 10, -104, 8, PINK);
      ctx.strokeStyle = PINK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-28, -70); ctx.lineTo(-14, -56); ctx.lineTo(-22, -40); ctx.moveTo(22, -76); ctx.lineTo(10, -60); ctx.lineTo(20, -44); ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }
    case 'heart': {
      shadow(ctx, 0, 6, 54, 18);
      const beat = 1 + Math.max(0, Math.sin(t * 5)) * 0.06;
      ctx.translate(0, -70 + Math.sin(t * 1.4) * 5);
      ctx.scale(beat, beat);
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 90);
      g.addColorStop(0, 'rgba(255,63,180,.45)'); g.addColorStop(1, 'rgba(255,63,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 90, 0, Math.PI * 2); ctx.fill();
      // a heart made of pixels
      const S = 7;
      for (let gy = -6; gy <= 7; gy++) for (let gx = -8; gx <= 8; gx++) {
        const u = gx / 7, v = -gy / 7;
        const inside = (u * u + v * v - 1) ** 3 - u * u * v * v * v < 0;
        if (!inside) continue;
        const flick = Math.sin(t * 7 + gx * 1.7 + gy * 2.3) > 0.8;
        px(ctx, gx * S, gy * S, S + 0.5, flick ? '#ffd0ee' : (gx + gy) % 2 ? '#c8207e' : '#a01868');
      }
      // a sad little face
      px(ctx, -14, -8, 8, '#fff'); px(ctx, 14, -8, 8, '#fff');
      px(ctx, -14, -6, 4, INK); px(ctx, 14, -6, 4, INK);
      ctx.fillStyle = INK;
      ctx.fillRect(-8, 10, 16, 3); ctx.fillRect(-11, 13, 3, 3); ctx.fillRect(8, 13, 3, 3);
      // a tear
      ctx.fillStyle = CYAN; ctx.fillRect(-15, 0 + ((t * 30) % 20), 3, 5);
      break;
    }
  }
  if (hit) {
    ctx.setTransform(ctx.getTransform());
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    const r = kind === 'warden' ? 60 : kind === 'heart' ? 70 : kind === 'golem' ? 26 : kind === 'rex' ? 60 : kind === 'prism' ? 46 : kind === 'blob' ? 20 : 14;
    ctx.beginPath(); ctx.ellipse(0, kind === 'heart' ? 0 : -r * 0.8, r, r, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------- pickups and helpers ----------

export function drawPickup(ctx: C, kind: string, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  const bob = Math.sin(t * 4 + x * 0.1) * 2.5;
  shadow(ctx, 0, 4, kind === 'chest' ? 14 : 7);
  ctx.translate(0, -6 + (kind === 'chest' ? 0 : bob));
  switch (kind) {
    case 'ticket': {
      ctx.rotate(Math.sin(t * 2 + x) * 0.3);
      rr(ctx, -8, -5, 16, 10, 2); fillStroke(ctx, '#ffd23f', 1.3);
      ctx.fillStyle = '#e8a020'; ctx.fillRect(3, -5, 1.2, 10);
      star(ctx, -2, 0, 3.4, '#fff4c0');
      break;
    }
    case 'cube': {
      const s = 6;
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s, -s / 2); ctx.lineTo(0, 0); ctx.lineTo(-s, -s / 2); ctx.closePath(); fillStroke(ctx, '#8ae8ff', 1.1);
      ctx.beginPath(); ctx.moveTo(-s, -s / 2); ctx.lineTo(0, 0); ctx.lineTo(0, s); ctx.lineTo(-s, s / 2); ctx.closePath(); fillStroke(ctx, '#3a9ae0', 1.1);
      ctx.beginPath(); ctx.moveTo(s, -s / 2); ctx.lineTo(0, 0); ctx.lineTo(0, s); ctx.lineTo(s, s / 2); ctx.closePath(); fillStroke(ctx, '#2a6ab8', 1.1);
      break;
    }
    case 'heart': {
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-10, -1, -6, -9, 0, -4); ctx.bezierCurveTo(6, -9, 10, -1, 0, 6); fillStroke(ctx, '#ff4a6a', 1.3);
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-3.5, -3, 1.6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'key': {
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      g.addColorStop(0, 'rgba(255,230,100,.6)'); g.addColorStop(1, 'rgba(255,230,100,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.sin(t * 2) * 0.2);
      for (const [a, b] of [[-6, -8], [-2, -8], [2, -8], [-6, -4], [2, -4], [-6, 0], [-2, 0], [2, 0], [-2, 4], [-2, 8], [2, 8], [-2, 12], [2, 4]]) px(ctx, a + 2, b - 2, 4.2, '#ffd23f');
      px(ctx, 0, -6, 2.4, '#fff4c0');
      break;
    }
    case 'chest': {
      rr(ctx, -13, -12, 26, 16, 3); fillStroke(ctx, vgrad(ctx, -12, 4, '#a06a3a'), 1.6);
      rr(ctx, -14, -18, 28, 9, 4); fillStroke(ctx, vgrad(ctx, -18, -9, '#b87a44'), 1.6);
      ctx.fillStyle = '#f2c64a'; ctx.fillRect(-13, -10, 26, 2.5); ctx.fillRect(-2.5, -12, 5, 6);
      const sp = Math.sin(t * 3) > 0.6;
      if (sp) star(ctx, 9, -20, 3, '#fff4c0');
      break;
    }
  }
  ctx.restore();
}

export function drawAlly(ctx: C, kind: string, x: number, y: number, face: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'turret') {
    shadow(ctx, 0, 2, 12);
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    for (const a of [-0.6, 0.6, Math.PI / 2]) { ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(Math.sin(a) * 11, 2); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, -12, 8, 0, Math.PI * 2); fillStroke(ctx, '#e8ecf4', 1.6);
    ctx.save(); ctx.translate(0, -12); ctx.rotate(face);
    rr(ctx, 2, -2.5, 12, 5, 2); fillStroke(ctx, '#9aa4b4', 1.2);
    ctx.restore();
    ctx.fillStyle = '#36d6ff'; ctx.beginPath(); ctx.arc(0, -12, 3, 0, Math.PI * 2); ctx.fill();
  } else {
    // Sprout, Juniper's leafy pet
    shadow(ctx, 0, 2, 10);
    const hop = Math.abs(Math.sin(t * 12)) * 4;
    ctx.translate(0, -10 - hop);
    const flip = Math.cos(face) < 0 ? -1 : 1;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 8, -9, 6, 2.6, s * 0.7, 0, Math.PI * 2); fillStroke(ctx, '#5ac060', 1.1); }
    ctx.beginPath(); ctx.ellipse(0, 0, 10, 9, 0, 0, Math.PI * 2); fillStroke(ctx, vgrad(ctx, -9, 9, '#7ae0a0'));
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-3 + flip * 2, -1, 3, 0, Math.PI * 2); ctx.arc(3 + flip * 2, -1, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-3 + flip * 3, -1, 1.6, 0, Math.PI * 2); ctx.arc(3 + flip * 3, -1, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(flip * 2, 3, 2, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  ctx.restore();
}

export function drawShot(ctx: C, kind: string, x: number, y: number, a: number, t: number) {
  ctx.save();
  ctx.translate(x, y - 14);
  ctx.rotate(a);
  const glow = (c: string, r: number) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  };
  switch (kind) {
    case 'bolt': glow('rgba(255,170,60,.8)', 12); rr(ctx, -8, -2.5, 16, 5, 2.5); ctx.fillStyle = '#fff2c0'; ctx.fill(); break;
    case 'orb': glow('rgba(170,140,255,.9)', 16); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill(); star(ctx, 0, 0, 7, 'rgba(255,240,160,.8)'); break;
    case 'laser': glow('rgba(54,214,255,.8)', 10); ctx.fillStyle = '#e8fbff'; ctx.fillRect(-10, -1.5, 20, 3); break;
    case 'ball': ctx.fillStyle = '#2a2a34'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(-3, -3, 3, 0, Math.PI * 2); ctx.fill(); break;
    case 'grav': glow('rgba(120,80,255,.9)', 20); ctx.strokeStyle = '#d8c8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 7, t * 8, t * 8 + 4); ctx.stroke(); break;
    case 'arrow': ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(8, 0); ctx.stroke(); ctx.fillStyle = '#dfe8ff'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(6, -3); ctx.lineTo(6, 3); ctx.fill(); ctx.fillStyle = '#5ac060'; ctx.fillRect(-11, -2.5, 4, 5); break;
    case 'bullet': glow('rgba(255,220,140,.7)', 9); ctx.fillStyle = '#fff4c0'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill(); break;
    case 'ebolt': glow('rgba(90,232,255,.8)', 14); px(ctx, 0, 0, 7, '#ffffff'); px(ctx, -6, 0, 4, PINK); break;
    case 'cube': ctx.rotate(t * 6); rr(ctx, -7, -7, 14, 14, 2); fillStroke(ctx, '#5a3a72', 1.6); px(ctx, 0, 0, 4, PINK); break;
    case 'spark': glow('rgba(255,63,180,.9)', 13); px(ctx, 0, 0, 7, '#ffd0ee'); break;
  }
  ctx.restore();
}

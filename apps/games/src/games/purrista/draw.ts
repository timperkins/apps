// Purrista: everything drawn in code. The café is a 960 × 600 world, side view, with the floor from y = 330 down.
import type { CatKind, CritterKind, Drink, Wallpaper } from './data';

export const W = 960;
export const H = 600;
export const FLOOR_Y = 330;
export const INK = '#4a2e2a';

type C = CanvasRenderingContext2D;

function ell(ctx: C, x: number, y: number, rx: number, ry: number, fill: string | null, stroke = true, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) ctx.stroke();
}
function rrect(ctx: C, x: number, y: number, w: number, h: number, r: number, fill: string | null, stroke = true) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) ctx.stroke();
}
function poly(ctx: C, pts: number[], fill: string | null, stroke = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) ctx.stroke();
}
function ink(ctx: C, w = 3) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

// ---------- drinks ----------
/** A drink centred on (x, y), about 44 × s tall. */
export function drawCup(ctx: C, x: number, y: number, s: number, d: Drink, t = 0, steam = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ink(ctx, 2.6);
  const tall = d.extra === 'boba' || d.extra === 'straw';
  if (tall) {
    // straw first so the cup covers its bottom
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(3, -6);
    ctx.lineTo(9, -30);
    ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = d.extra === 'boba' ? '#ff6b8a' : '#ffffff';
    ctx.stroke();
    ink(ctx, 2.6);
    poly(ctx, [-12, -8, 12, -8, 9.5, 18, -9.5, 18], d.liquid, false);
    if (d.extra === 'boba') {
      ctx.fillStyle = '#3a2420';
      for (const [bx, by] of [[-5, 14], [1, 15], [6, 13], [-2, 10], [4, 9]]) {
        ctx.beginPath();
        ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ell(ctx, 0, -14, 13, 7, 'rgba(255,255,255,.55)', true);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4, 4, 2, 0, Math.PI * 2);
      ctx.arc(5, 10, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    poly(ctx, [-13, -16, 13, -16, 9.5, 18, -9.5, 18], null);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fillRect(-8, -12, 3, 26);
    ink(ctx, 2.6);
    poly(ctx, [-13, -14, 13, -14, 9.5, 18, -9.5, 18], null);
  } else {
    // mug
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(14, 2, 8, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.lineWidth = 4.4;
    ctx.strokeStyle = d.cup;
    ctx.stroke();
    ink(ctx, 2.6);
    rrect(ctx, -15, -12, 30, 28, 7, d.cup);
    ell(ctx, 0, -11, 13, 4, d.liquid, false);
    if (d.top) ell(ctx, -1, -11.5, 9, 3, d.top, false);
    if (d.extra === 'marsh') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-7, -15, 5, 4);
      ctx.fillRect(-7, -15, 5, 4);
      ctx.strokeRect(2, -14, 5, 4);
      ctx.fillRect(2, -14, 5, 4);
    } else if (d.extra === 'leaf') {
      ctx.fillStyle = '#4f9a3a';
      ctx.beginPath();
      ctx.ellipse(0, -11.5, 4, 1.6, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.extra === 'kitty') {
      ctx.fillStyle = '#c88a55';
      poly(ctx, [-5, -11, -4, -14.5, -2, -12], '#c88a55', false);
      poly(ctx, [5, -11, 4, -14.5, 2, -12], '#c88a55', false);
      ctx.fillRect(-2.5, -11.5, 1.2, 1);
      ctx.fillRect(1.5, -11.5, 1.2, 1);
    }
    ink(ctx, 2.6);
    ell(ctx, 0, -11, 14, 4.5, null);
    // a heart on the mug
    ctx.fillStyle = d.cup === '#ffffff' ? '#ff8fa8' : 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.bezierCurveTo(-7, 3, -4, -3, 0, 1);
    ctx.bezierCurveTo(4, -3, 7, 3, 0, 8);
    ctx.fill();
    if (steam) {
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 2.4;
      for (let i = -1; i <= 1; i += 2) {
        ctx.beginPath();
        for (let k = 0; k <= 10; k++) {
          const yy = -18 - k * 1.6;
          const xx = i * 5 + Math.sin(k * 0.7 + t * 4 + i) * 2.2;
          if (k === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// ---------- cats ----------
export type CatPose = 'walk' | 'sit' | 'sleep' | 'purr' | 'groom' | 'play';

/** A cat standing at ground point (x, y). `dir` 1 faces right. */
export function drawCat(ctx: C, k: CatKind, x: number, y: number, dir: number, pose: CatPose, t: number, apron = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ink(ctx, 2.6);
  ell(ctx, 0, 0, pose === 'sleep' ? 24 : 20, 4, 'rgba(60,30,20,.16)', false);
  const fur = k.fur;
  const dark = k.dark;
  const points = k.pattern === 'points';
  const tux = k.pattern === 'tux';
  const tailCol = points ? dark : fur;
  const pawCol = points ? dark : tux ? dark : fur;

  const tail = (pts: number[]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    ctx.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = tailCol;
    ctx.lineWidth = 5.4;
    ctx.stroke();
    if (k.pattern === 'tabby') {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 5.4;
      ctx.setLineDash([3, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ink(ctx, 2.6);
  };

  const head = (hx: number, hy: number, r: number, eyes: 'open' | 'happy' | 'closed', front: boolean) => {
    // ears
    const ec = points ? dark : fur;
    poly(ctx, [hx - r * 0.85, hy - r * 0.35, hx - r * 0.7, hy - r * 1.45, hx - r * 0.1, hy - r * 0.85], ec);
    poly(ctx, [hx + r * 0.85, hy - r * 0.35, hx + r * 0.7, hy - r * 1.45, hx + r * 0.1, hy - r * 0.85], ec);
    ctx.fillStyle = '#ffb3c1';
    poly(ctx, [hx - r * 0.66, hy - r * 0.55, hx - r * 0.62, hy - r * 1.15, hx - r * 0.3, hy - r * 0.8], '#ffb3c1', false);
    poly(ctx, [hx + r * 0.66, hy - r * 0.55, hx + r * 0.62, hy - r * 1.15, hx + r * 0.3, hy - r * 0.8], '#ffb3c1', false);
    ell(ctx, hx, hy, r * 1.08, r, fur);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(hx, hy, r * 1.08, r, 0, 0, Math.PI * 2);
    ctx.clip();
    if (k.pattern === 'tabby') {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.4;
      for (const dx of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.moveTo(hx + dx, hy - r);
        ctx.lineTo(hx + dx * 0.7, hy - r * 0.55);
        ctx.stroke();
      }
    } else if (k.pattern === 'patches') ell(ctx, hx - r * 0.6, hy - r * 0.6, r * 0.7, r * 0.6, dark, false);
    else if (points) ell(ctx, hx, hy + r * 0.25, r * 0.7, r * 0.6, dark + 'cc', false);
    else if (tux) ell(ctx, hx, hy + r * 0.55, r * 0.55, r * 0.5, '#ffffff', false);
    ctx.restore();
    ink(ctx, 2.6);
    ell(ctx, hx, hy, r * 1.08, r, null);
    const ox = front ? 0 : r * 0.25;
    const ex = r * 0.42;
    const ey = hy - r * 0.05;
    if (eyes === 'open') {
      for (const s of [-1, 1]) {
        ell(ctx, hx + ox + s * ex, ey, r * 0.2, r * 0.25, k.eye, false);
        ctx.fillStyle = '#1a1220';
        ctx.beginPath();
        ctx.ellipse(hx + ox + s * ex, ey, r * 0.08, r * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(hx + ox + s * ex + r * 0.07, ey - r * 0.1, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ink(ctx, 2);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        if (eyes === 'happy') ctx.arc(hx + ox + s * ex, ey + r * 0.08, r * 0.17, Math.PI * 1.1, Math.PI * 1.9);
        else ctx.arc(hx + ox + s * ex, ey - r * 0.08, r * 0.17, Math.PI * 0.1, Math.PI * 0.9);
        ctx.stroke();
      }
    }
    // nose and mouth
    ctx.fillStyle = '#ff8fa8';
    poly(ctx, [hx + ox - 2, ey + r * 0.28, hx + ox + 2, ey + r * 0.28, hx + ox, ey + r * 0.42], '#ff8fa8', false);
    ink(ctx, 1.6);
    ctx.beginPath();
    ctx.moveTo(hx + ox, ey + r * 0.42);
    ctx.quadraticCurveTo(hx + ox - 2, ey + r * 0.6, hx + ox - 4, ey + r * 0.5);
    ctx.moveTo(hx + ox, ey + r * 0.42);
    ctx.quadraticCurveTo(hx + ox + 2, ey + r * 0.6, hx + ox + 4, ey + r * 0.5);
    ctx.stroke();
    // whiskers
    ctx.strokeStyle = 'rgba(74,46,42,.55)';
    ctx.lineWidth = 1;
    for (const s of [-1, 1]) {
      for (const dy of [0, 3]) {
        ctx.beginPath();
        ctx.moveTo(hx + ox + s * r * 0.5, ey + r * 0.4 + dy);
        ctx.lineTo(hx + ox + s * r * 1.25, ey + r * 0.3 + dy * 1.6);
        ctx.stroke();
      }
    }
    ink(ctx, 2.6);
  };

  const bodyMarks = (bx: number, by: number, rx: number, ry: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    if (k.pattern === 'tabby') {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3.4;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(bx + i * rx * 0.36, by - ry);
        ctx.quadraticCurveTo(bx + i * rx * 0.36 + 3, by - ry * 0.2, bx + i * rx * 0.36 - 1, by + ry * 0.1);
        ctx.stroke();
      }
    } else if (k.pattern === 'patches') {
      ell(ctx, bx - rx * 0.35, by - ry * 0.45, rx * 0.4, ry * 0.5, dark, false);
      ell(ctx, bx + rx * 0.45, by + ry * 0.3, rx * 0.3, ry * 0.4, dark, false);
    } else if (tux) {
      ell(ctx, bx + rx * 0.55, by + ry * 0.35, rx * 0.5, ry * 0.75, '#ffffff', false);
    }
    ctx.restore();
    ink(ctx, 2.6);
    ell(ctx, bx, by, rx, ry, null);
  };

  if (pose === 'walk') {
    const sw = Math.sin(t * 10);
    tail([-18, -18, -30, -24, -34, -44, -26, -50]);
    for (const [lx, ph] of [[-14, 1], [-6, -1], [8, -1], [15, 1]]) rrect(ctx, lx - 3 + sw * ph * 2, -12, 7, 12, 3, pawCol);
    ell(ctx, 0, -18, 22, 11.5, fur);
    bodyMarks(0, -18, 22, 11.5);
    head(21, -31 + Math.abs(sw) * 1.2, 12, 'open', false);
  } else if (pose === 'sleep') {
    tail([-18, -6, -26, 4, 10, 8, 22, -2]);
    ell(ctx, 0, -12, 23, 12, fur);
    bodyMarks(0, -12, 23, 12);
    const breathe = Math.sin(t * 2) * 0.6;
    head(14, -11 + breathe, 10.5, 'closed', true);
  } else {
    // sitting poses
    const sway = Math.sin(t * 2.4);
    tail([-8, -3, -22, -2, -26, -16 + sway * 3, -20, -26 + sway * 4]);
    ell(ctx, 0, -19, 14, 18, fur);
    bodyMarks(0, -19, 14, 18);
    if (tux) ell(ctx, 4, -16, 6, 11, '#ffffff', false);
    const pawUp = pose === 'play' ? Math.max(0, Math.sin(t * 7)) : pose === 'groom' ? 1 : 0;
    rrect(ctx, -3, -8, 7, 8, 3, pawCol);
    rrect(ctx, 6, -8 - pawUp * 14, 7, 8, 3, pawCol);
    const hy = -40 + (pose === 'purr' ? Math.sin(t * 6) * 1 : 0);
    head(4, hy, 12.5, pose === 'purr' ? 'happy' : pose === 'groom' ? 'closed' : 'open', true);
  }
  if (apron) {
    // the Barista Cat: a little apron and a cap
    ctx.fillStyle = '#7cc8ff';
    rrect(ctx, -6, -26, 16, 20, 4, '#7cc8ff');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1, -20, 6, 5);
    ell(ctx, 4, -56, 12, 4, '#7cc8ff');
    rrect(ctx, -3, -64, 14, 9, 4, '#7cc8ff');
  }
  ctx.restore();
}

// ---------- customers ----------
export interface CritterLook {
  kind: CritterKind;
  color: string;
  shirt: string;
}
export type Mood = 'want' | 'happy' | 'sip' | 'walk';

/** A customer at ground/seat point (x, y). */
export function drawCritter(ctx: C, c: CritterLook, x: number, y: number, mood: Mood, seated: boolean, t: number, cup?: Drink, dir = 1) {
  ctx.save();
  ctx.translate(x, y);
  ink(ctx, 2.6);
  const col = c.color;
  if (!seated) {
    ell(ctx, 0, 0, 16, 4, 'rgba(60,30,20,.16)', false);
    const sw = mood === 'walk' ? Math.sin(t * 9) * 4 : 0;
    rrect(ctx, -9 + sw, -14, 7, 14, 3, '#5a4a6a');
    rrect(ctx, 2 - sw, -14, 7, 14, 3, '#5a4a6a');
    ctx.translate(0, mood === 'walk' ? -Math.abs(Math.sin(t * 9)) * 2 : 0);
  } else {
    rrect(ctx, -12 + dir * 6, -6, 10, 7, 3, '#5a4a6a');
    rrect(ctx, 2 + dir * 6, -6, 10, 7, 3, '#5a4a6a');
  }
  // body
  ell(ctx, 0, -24, 16, 18, c.shirt);
  // arms
  if (mood === 'sip' && cup) {
    ell(ctx, dir * 12, -28, 5, 5, col);
    drawCup(ctx, dir * 16, -38, 0.42, cup, t, false);
  } else {
    ell(ctx, -14, -20, 5, 6, col);
    ell(ctx, 14, -20, 5, 6, col);
  }
  const hy = -56;
  const k = c.kind;
  // ears and things behind the head
  if (k === 'bunny') {
    ell(ctx, -7, hy - 24, 5.5, 14, col, true, -0.1);
    ell(ctx, 7, hy - 24, 5.5, 14, col, true, 0.1);
    ell(ctx, -7, hy - 24, 2.5, 9, '#ffb3c1', false, -0.1);
    ell(ctx, 7, hy - 24, 2.5, 9, '#ffb3c1', false, 0.1);
  } else if (k === 'bear') {
    ell(ctx, -13, hy - 13, 6.5, 6.5, col);
    ell(ctx, 13, hy - 13, 6.5, 6.5, col);
  } else if (k === 'panda') {
    ell(ctx, -13, hy - 13, 6.5, 6.5, '#2a2430');
    ell(ctx, 13, hy - 13, 6.5, 6.5, '#2a2430');
  } else if (k === 'fox') {
    poly(ctx, [-16, hy - 6, -13, hy - 26, -3, hy - 15], col);
    poly(ctx, [16, hy - 6, 13, hy - 26, 3, hy - 15], col);
    poly(ctx, [-13, hy - 10, -12, hy - 20, -7, hy - 14], '#2a2430', false);
    poly(ctx, [13, hy - 10, 12, hy - 20, 7, hy - 14], '#2a2430', false);
  } else if (k === 'owl') {
    poly(ctx, [-16, hy - 8, -14, hy - 24, -6, hy - 15], col);
    poly(ctx, [16, hy - 8, 14, hy - 24, 6, hy - 15], col);
  } else if (k === 'pig') {
    poly(ctx, [-15, hy - 8, -14, hy - 22, -4, hy - 15], col);
    poly(ctx, [15, hy - 8, 14, hy - 22, 4, hy - 15], col);
  } else if (k === 'mouse') {
    ell(ctx, -15, hy - 14, 10, 10, col);
    ell(ctx, 15, hy - 14, 10, 10, col);
    ell(ctx, -15, hy - 14, 6, 6, '#ffb3c1', false);
    ell(ctx, 15, hy - 14, 6, 6, '#ffb3c1', false);
  } else if (k === 'frog') {
    ell(ctx, -9, hy - 13, 7.5, 7.5, col);
    ell(ctx, 9, hy - 13, 7.5, 7.5, col);
  }
  // head
  ell(ctx, 0, hy, k === 'frog' ? 20 : 18, k === 'frog' ? 15 : 17, col);
  if (k === 'fox') ell(ctx, 0, hy + 7, 10, 7, '#ffffff', false);
  if (k === 'owl') ell(ctx, 0, hy + 3, 13, 11, '#f4e7c8', false);
  if (k === 'panda') {
    ell(ctx, -7, hy - 1, 5, 6.5, '#2a2430', false, 0.5);
    ell(ctx, 7, hy - 1, 5, 6.5, '#2a2430', false, -0.5);
  }
  ink(ctx, 2.6);
  ell(ctx, 0, hy, k === 'frog' ? 20 : 18, k === 'frog' ? 15 : 17, null);
  // eyes
  const happy = mood === 'happy' || mood === 'sip';
  const blink = Math.sin(t * 1.3 + x) > 0.985;
  const eye = (ex: number, ey: number) => {
    if (happy || blink) {
      ink(ctx, 2.2);
      ctx.beginPath();
      ctx.arc(ex, ey + 1.5, 3, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else {
      ctx.fillStyle = k === 'panda' ? '#ffffff' : '#2a2430';
      ctx.beginPath();
      ctx.arc(ex, ey, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = k === 'panda' ? '#2a2430' : '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + 0.8, ey - 0.8, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  if (k === 'frog') {
    ell(ctx, -9, hy - 13, 5, 5, '#ffffff', false);
    ell(ctx, 9, hy - 13, 5, 5, '#ffffff', false);
    eye(-9, hy - 13);
    eye(9, hy - 13);
  } else if (k === 'owl') {
    ell(ctx, -7, hy - 2, 6, 6, '#ffffff');
    ell(ctx, 7, hy - 2, 6, 6, '#ffffff');
    eye(-7, hy - 2);
    eye(7, hy - 2);
  } else {
    eye(-7, hy - 2);
    eye(7, hy - 2);
  }
  // blush
  ctx.fillStyle = 'rgba(255,120,150,.45)';
  ctx.beginPath();
  ctx.ellipse(-12, hy + 5, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(12, hy + 5, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // nose / mouth
  ink(ctx, 2);
  if (k === 'owl') poly(ctx, [-3, hy + 4, 3, hy + 4, 0, hy + 9], '#ffb03a');
  else if (k === 'pig') {
    ell(ctx, 0, hy + 5, 6.5, 4.5, '#ff9ab0');
    ctx.fillStyle = INK;
    ctx.fillRect(-3, hy + 4, 1.6, 2);
    ctx.fillRect(1.4, hy + 4, 1.6, 2);
  } else {
    if (k !== 'frog') {
      ctx.fillStyle = k === 'fox' || k === 'panda' || k === 'bear' ? '#2a2430' : '#ff8fa8';
      ell(ctx, 0, hy + 4, 2.4, 1.8, ctx.fillStyle as string, false);
    }
    ctx.beginPath();
    if (happy) ctx.arc(0, hy + 6, k === 'frog' ? 7 : 3.5, 0.15 * Math.PI, 0.85 * Math.PI);
    else {
      ctx.moveTo(-2.5, hy + 8);
      ctx.quadraticCurveTo(0, hy + 9.5, 2.5, hy + 8);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTable(ctx: C, x: number, y: number, wood: string) {
  ink(ctx, 2.6);
  ell(ctx, x, y, 22, 5, 'rgba(60,30,20,.16)', false);
  ell(ctx, x, y - 2, 18, 5, '#8a5a3a');
  rrect(ctx, x - 4, y - 36, 8, 34, 2, '#8a5a3a');
  ell(ctx, x, y - 34, 46, 12, '#7a4a2e');
  ell(ctx, x, y - 38, 46, 12, wood);
  ctx.fillStyle = 'rgba(255,255,255,.25)';
  ctx.beginPath();
  ctx.ellipse(x - 12, y - 41, 18, 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawStool(ctx: C, x: number, y: number, col: string) {
  ink(ctx, 2.6);
  ell(ctx, x, y, 15, 4, 'rgba(60,30,20,.16)', false);
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.lineTo(x - 7, y - 18);
  ctx.moveTo(x + 10, y);
  ctx.lineTo(x + 7, y - 18);
  ctx.lineWidth = 4;
  ctx.stroke();
  ink(ctx, 2.6);
  ell(ctx, x, y - 20, 16, 6, col);
}

/** What a customer wants. A food critic's bubble is gold with a ring that runs out; "surprise me" is a question mark. */
export function drawBubble(ctx: C, x: number, y: number, d: Drink, t: number, kind?: 'critic' | 'any', left = 0) {
  const bob = Math.sin(t * 3 + x * 0.05) * 2.5;
  ctx.save();
  ctx.translate(x, y + bob);
  ink(ctx, 2.6);
  ctx.fillStyle = kind === 'critic' ? '#ffe89a' : kind === 'any' ? '#e6dcff' : '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-10, 30, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-15, 39, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (kind === 'any') {
    ctx.fillStyle = '#5a3a8a';
    ctx.font = '900 32px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
  } else drawCup(ctx, 0, 3, 0.85, d, t, false);
  if (kind === 'critic') {
    ctx.font = '18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⭐', 20, -20);
    if (left > 0) {
      ctx.strokeStyle = '#ff8a2a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 29, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function heart(ctx: C, x: number, y: number, s: number, col = '#ff6b8a') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = col;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.bezierCurveTo(-12, 0, -7, -10, 0, -4);
  ctx.bezierCurveTo(7, -10, 12, 0, 0, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function coin(ctx: C, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ink(ctx, 2);
  ell(ctx, 0, 0, 9, 9, '#ffd23a');
  // a paw print on the coin
  ctx.fillStyle = '#e0a020';
  ctx.beginPath();
  ctx.ellipse(0, 2, 3.4, 2.8, 0, 0, Math.PI * 2);
  for (const [px, py] of [[-4, -2], [-1.4, -4.4], [1.4, -4.4], [4, -2]]) ctx.ellipse(px, py, 1.4, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------- the room ----------
export interface RoomLook {
  wp: Wallpaper;
  has: (id: string) => boolean;
  sky: [string, string];
  night: number; // 0 day … 1 night
  t: number;
}

const WINDOW = { x: 360, y: 50, w: 240, h: 160 };

export function drawRoom(ctx: C, r: RoomLook) {
  const { wp, has, t } = r;
  ink(ctx, 3);
  // wall with stripes
  ctx.fillStyle = wp.wall;
  // the room reaches past the 960 × 600 world so wide or tall screens see more wall and floor, not bars
  ctx.fillRect(-2000, -2000, W + 4000, FLOOR_Y + 2000);
  ctx.fillStyle = wp.stripe;
  for (let x = -1968; x < W + 2000; x += 48) ctx.fillRect(x, -2000, 22, FLOOR_Y + 2000);
  // wainscot
  ctx.fillStyle = wp.trim;
  ctx.fillRect(-2000, FLOOR_Y - 70, W + 4000, 70);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  for (let x = -1970; x < W + 2000; x += 60) ctx.fillRect(x, FLOOR_Y - 60, 44, 50);
  ctx.fillStyle = 'rgba(0,0,0,.15)';
  ctx.fillRect(-2000, FLOOR_Y - 74, W + 4000, 6);
  // floor planks
  ctx.fillStyle = '#d9a46a';
  ctx.fillRect(-2000, FLOOR_Y, W + 4000, H - FLOOR_Y + 2000);
  ctx.strokeStyle = 'rgba(120,70,40,.28)';
  ctx.lineWidth = 2;
  for (let y = FLOOR_Y + 28, i = 0; y < H + 1500; i++) {
    const gap = 28 + Math.min(i, 6) * 4;
    ctx.beginPath();
    ctx.moveTo(-2000, y);
    ctx.lineTo(W + 2000, y);
    ctx.stroke();
    for (let x = (i % 2) * 70 - 2100; x < W + 2000; x += 140) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - gap);
      ctx.stroke();
    }
    y += gap + 2;
  }
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  ctx.fillRect(-2000, FLOOR_Y, W + 4000, 8);

  // window and sky
  const { x: wx, y: wy, w: ww, h: wh } = WINDOW;
  const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
  g.addColorStop(0, r.sky[0]);
  g.addColorStop(1, r.sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(wx, wy, ww, wh);
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  if (r.night > 0.3) {
    ctx.fillStyle = `rgba(255,255,230,${(r.night - 0.3) * 1.4})`;
    for (let i = 0; i < 18; i++) {
      const sx = wx + ((i * 97) % ww);
      const sy = wy + ((i * 53) % (wh - 40));
      const tw = 1 + Math.sin(t * 2 + i) * 0.6;
      ctx.fillRect(sx, sy, tw, tw);
    }
    ctx.fillStyle = `rgba(255,250,215,${r.night})`;
    ctx.beginPath();
    ctx.arc(wx + 180, wy + 40, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = r.sky[0];
    ctx.beginPath();
    ctx.arc(wx + 188, wy + 34, 15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = `rgba(255,226,110,${1 - r.night * 2})`;
    ctx.beginPath();
    ctx.arc(wx + 60, wy + 40 + r.night * 60, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  // clouds drift by
  ctx.fillStyle = `rgba(255,255,255,${0.85 - r.night * 0.6})`;
  for (let i = 0; i < 3; i++) {
    const cx = wx - 60 + ((t * (8 + i * 3) + i * 120) % (ww + 120));
    const cy = wy + 30 + i * 32;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.arc(cx + 16, cy - 6, 16, 0, Math.PI * 2);
    ctx.arc(cx + 34, cy, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  // a far-off street: rooftops
  ctx.fillStyle = r.night > 0.5 ? '#2a2850' : '#9ec9a8';
  ctx.beginPath();
  ctx.moveTo(wx, wy + wh);
  for (let i = 0; i <= 6; i++) ctx.lineTo(wx + i * 40, wy + wh - 22 - ((i * 37) % 3) * 9);
  ctx.lineTo(wx + ww, wy + wh);
  ctx.fill();
  ctx.restore();
  ink(ctx, 3);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh / 2);
  ctx.lineTo(wx + ww, wy + wh / 2);
  ctx.lineWidth = 6;
  ctx.stroke();
  ink(ctx, 3);
  ctx.strokeRect(wx - 4, wy - 4, ww + 8, wh + 8);
  // curtains
  ctx.fillStyle = '#ff9ab0';
  for (const s of [-1, 1]) {
    const cx = s < 0 ? wx - 10 : wx + ww + 10;
    ctx.beginPath();
    ctx.moveTo(cx - 18 * s * -1, wy - 14);
    ctx.lineTo(cx + 22 * s * -1 + Math.sin(t) * 1.5, wy - 14);
    ctx.quadraticCurveTo(cx + 4 * s * -1, wy + wh * 0.5, cx + 14 * s * -1, wy + wh + 10);
    ctx.lineTo(cx - 18 * s * -1, wy + wh + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  rrect(ctx, wx - 40, wy - 20, ww + 80, 8, 4, '#b9825a');
  // sill
  rrect(ctx, wx - 14, wy + wh + 4, ww + 28, 12, 4, '#fff4e6');
  if (has('cushion')) {
    rrect(ctx, wx + 80, wy + wh - 6, 80, 12, 6, '#c8a8ff');
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.fillRect(wx + 90, wy + wh - 3, 60, 3);
  }

  // door on the right
  rrect(ctx, 840, 130, 96, FLOOR_Y - 130 + 4, 8, '#b9825a');
  rrect(ctx, 852, 142, 72, FLOOR_Y - 142, 6, '#8a5a3a');
  rrect(ctx, 862, 152, 52, 60, 6, r.sky[1]);
  ell(ctx, 910, 240, 5, 5, '#ffd23a');
  ctx.fillStyle = '#ffffff';
  rrect(ctx, 858, 222, 60, 22, 5, '#ffffff');
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OPEN', 888, 238);
  // a little bell over the door
  ell(ctx, 888, 120, 7, 8, '#ffd23a');

  // wall things
  if (has('paintings')) {
    rrect(ctx, 676, 52, 92, 92, 6, '#d9a040');
    rrect(ctx, 686, 62, 72, 72, 4, '#ffe9c8');
    drawCat(ctx, { id: '', name: '', cost: 0, fur: '#f5a54a', dark: '#d9792a', pattern: 'tabby', eye: '#7ccf5a', blurb: '' }, 720, 128, 1, 'sit', 0);
    rrect(ctx, 244, 70, 60, 74, 6, '#9a6ad0');
    rrect(ctx, 252, 78, 44, 58, 4, '#e6f4ff');
    drawCat(ctx, { id: '', name: '', cost: 0, fur: '#2f2a35', dark: '#1d1922', pattern: 'solid', eye: '#ffd23a', blurb: '' }, 272, 130, -1, 'sleep', 0);
  }
  if (has('neon')) {
    ctx.save();
    const glow = 0.75 + Math.sin(t * 3) * 0.08;
    ctx.shadowColor = '#ff6bd0';
    ctx.shadowBlur = 16 + r.night * 14;
    ctx.strokeStyle = `rgba(255,140,220,${glow})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    // a sitting cat outline
    ctx.moveTo(60, 160);
    ctx.quadraticCurveTo(50, 120, 74, 108);
    ctx.lineTo(70, 84);
    ctx.lineTo(84, 96);
    ctx.lineTo(98, 96);
    ctx.lineTo(112, 84);
    ctx.lineTo(108, 108);
    ctx.quadraticCurveTo(130, 120, 120, 160);
    ctx.closePath();
    ctx.moveTo(120, 152);
    ctx.quadraticCurveTo(160, 150, 150, 120);
    ctx.stroke();
    ctx.shadowColor = '#6bd8ff';
    ctx.font = '900 22px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#2a6a8a';
    ctx.strokeText('PURRISTA', 104, 62);
    ctx.fillStyle = `rgba(190,245,255,${glow + 0.15})`;
    ctx.fillText('PURRISTA', 104, 62);
    ctx.restore();
  } else {
    // a plain chalk menu board
    rrect(ctx, 40, 50, 140, 110, 8, '#3a4a40');
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PURRISTA', 110, 80);
    ctx.font = '600 12px ui-rounded, system-ui, sans-serif';
    ctx.fillText('coffee ☆ cocoa', 110, 106);
    ctx.fillText('cats ♡ cuddles', 110, 128);
  }
  if (has('bookshelf')) {
    rrect(ctx, 640, 196, 120, FLOOR_Y - 196, 4, '#8a5a3a');
    const cols = ['#ff8fa8', '#7cc8ff', '#ffd36b', '#a8e08a', '#c8a8ff', '#ffa86b'];
    for (let row = 0; row < 3; row++) {
      const y0 = 206 + row * 42;
      rrect(ctx, 648, y0, 104, 36, 2, '#5a3a2a');
      let bx = 652;
      for (let i = 0; bx < 740; i++) {
        const bw = 9 + ((i * 7 + row * 3) % 6);
        const bh = 26 + ((i * 5 + row) % 8);
        ctx.fillStyle = cols[(i + row * 2) % cols.length];
        ctx.fillRect(bx, y0 + 36 - bh, bw, bh);
        ctx.strokeRect(bx, y0 + 36 - bh, bw, bh);
        bx += bw + 2;
      }
    }
  }
  if (has('fishtank')) {
    const tx = 656;
    const ty = 136;
    rrect(ctx, tx, ty, 88, 58, 6, 'rgba(120,210,255,.75)');
    ctx.fillStyle = '#e8d6a0';
    ctx.fillRect(tx + 3, ty + 46, 82, 9);
    ctx.fillStyle = '#4f9a3a';
    for (const px of [tx + 14, tx + 70]) {
      ctx.beginPath();
      ctx.moveTo(px, ty + 48);
      ctx.quadraticCurveTo(px - 6 + Math.sin(t * 2 + px) * 3, ty + 30, px + 2, ty + 14);
      ctx.quadraticCurveTo(px + 4, ty + 30, px + 4, ty + 48);
      ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const fx = tx + 44 + Math.sin(t * (0.6 + i * 0.3) + i * 2) * 30;
      const fy = ty + 16 + i * 11;
      const fd = Math.cos(t * (0.6 + i * 0.3) + i * 2) > 0 ? 1 : -1;
      ctx.fillStyle = ['#ff8a3d', '#ffd23a', '#ff6b8a'][i];
      ctx.beginPath();
      ctx.ellipse(fx, fy, 6, 4, 0, 0, Math.PI * 2);
      ctx.moveTo(fx - fd * 5, fy);
      ctx.lineTo(fx - fd * 11, fy - 4);
      ctx.lineTo(fx - fd * 11, fy + 4);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    const by = ty + 46 - ((t * 20) % 40);
    ctx.beginPath();
    ctx.arc(tx + 30, by, 2, 0, Math.PI * 2);
    ctx.arc(tx + 33, by - 10, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 3);
    ctx.strokeRect(tx, ty, 88, 58);
    rrect(ctx, tx - 3, ty - 6, 94, 7, 3, '#5a3a2a');
  }
  if (has('lights')) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    const pts: [number, number][] = [];
    ctx.beginPath();
    for (let x = 200; x <= 830; x += 6) {
      const seg = ((x - 200) % 210) / 210;
      const y = 18 + Math.sin(seg * Math.PI) * 22;
      if (x === 200) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      if ((x - 200) % 30 === 0) pts.push([x, y]);
    }
    ctx.stroke();
    const cols = ['#ff6b8a', '#ffd23a', '#6bd8ff', '#9be35a', '#c8a8ff'];
    pts.forEach(([x, y], i) => {
      const on = 0.65 + 0.35 * Math.sin(t * 2 + i * 1.7);
      ctx.fillStyle = cols[i % cols.length];
      ctx.globalAlpha = on;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 4, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }
  if (has('lamps')) {
    for (const lx of [300, 560, 790]) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, -2000);
      ctx.lineTo(lx, 50);
      ctx.stroke();
      ink(ctx, 2.6);
      poly(ctx, [lx - 8, 50, lx + 8, 50, lx + 22, 72, lx - 22, 72], '#ffb36b');
      ell(ctx, lx, 74, 7, 4, '#fff6c8');
    }
  }
  if (has('plants')) {
    // hanging pots
    for (const px of [220, 620]) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, -2000);
      ctx.lineTo(px, 0);
      ctx.lineTo(px - 10, 46);
      ctx.moveTo(px, 0);
      ctx.lineTo(px + 10, 46);
      ctx.stroke();
      ink(ctx, 2.6);
      ctx.fillStyle = '#5fbf5a';
      for (let i = 0; i < 4; i++) {
        const vx = px - 12 + i * 8;
        ctx.beginPath();
        ctx.moveTo(vx, 50);
        ctx.quadraticCurveTo(vx + Math.sin(t + i) * 4, 70, vx + (i - 1.5) * 4, 80 + i * 6);
        ctx.strokeStyle = '#3f8a3a';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(vx + (i - 1.5) * 4, 80 + i * 6, 4, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ink(ctx, 2.6);
      poly(ctx, [px - 16, 44, px + 16, 44, px + 12, 62, px - 12, 62], '#e07a5a');
    }
  }

  // counter on the left
  rrect(ctx, -2000, 242, 2212, 16, 5, '#fff4e6');
  rrect(ctx, -2000, 256, 2204, 170, 4, '#b9825a');
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  for (let x = 10; x < 200; x += 46) ctx.fillRect(x, 270, 34, 140);
  ink(ctx, 3);
  // espresso machine
  rrect(ctx, 26, 168, 82, 76, 8, '#c8ccd6');
  rrect(ctx, 34, 176, 66, 20, 4, '#ff8fa8');
  rrect(ctx, 50, 204, 34, 10, 3, '#5a5a6a');
  ctx.beginPath();
  ctx.moveTo(60, 214);
  ctx.lineTo(60, 222);
  ctx.moveTo(74, 214);
  ctx.lineTo(74, 222);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let k = 0; k < 10; k++) ctx.lineTo(112 + Math.sin(t * 3 + k) * 3, 170 - k * 4);
  ctx.stroke();
  ink(ctx, 3);
  // a cake stand and a stack of cups
  ell(ctx, 158, 238, 22, 5, '#ffffff');
  ctx.beginPath();
  ctx.moveTo(140, 236);
  ctx.quadraticCurveTo(158, 196, 176, 236);
  ctx.fillStyle = 'rgba(220,240,255,.55)';
  ctx.fill();
  ctx.stroke();
  ell(ctx, 158, 228, 10, 7, '#ffb8c8');
  ell(ctx, 158, 222, 3, 3, '#ff4f6a');
  if (has('tipjar')) {
    rrect(ctx, 118, 214, 20, 28, 5, 'rgba(220,240,255,.7)');
    coin(ctx, 128, 232, 0.6);
    coin(ctx, 125, 226, 0.5);
  }

  // floor things against the wall
  if (has('rug')) {
    ell(ctx, 580, 485, 330, 78, '#c8a8ff', false);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ell(ctx, 580, 485, 300, 64, null);
    ctx.setLineDash([]);
    ink(ctx, 3);
  }
  if (has('cattree')) {
    const bx = 262;
    rrect(ctx, bx - 40, 360, 80, 18, 6, '#c9a27a');
    rrect(ctx, bx - 8, 230, 16, 132, 4, '#e8d0a8');
    ctx.strokeStyle = 'rgba(120,80,40,.35)';
    ctx.lineWidth = 2;
    for (let y = 240; y < 360; y += 8) {
      ctx.beginPath();
      ctx.moveTo(bx - 8, y);
      ctx.lineTo(bx + 8, y + 4);
      ctx.stroke();
    }
    ink(ctx, 3);
    rrect(ctx, bx - 36, 296, 52, 12, 5, '#c9a27a');
    rrect(ctx, bx - 38, 222, 76, 14, 6, '#c9a27a');
    // dangly toy
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    const sw = Math.sin(t * 2) * 6;
    ctx.beginPath();
    ctx.moveTo(bx + 30, 236);
    ctx.lineTo(bx + 30 + sw, 270);
    ctx.stroke();
    ink(ctx, 2);
    ell(ctx, bx + 30 + sw, 274, 5, 5, '#ff6b8a');
  }
  if (has('record')) {
    rrect(ctx, 548, 300, 66, 56, 5, '#8a5a3a');
    rrect(ctx, 552, 290, 58, 14, 4, '#5a3a2a');
    ctx.save();
    ctx.translate(574, 296);
    ctx.scale(1, 0.32);
    ctx.rotate(t * 3);
    ctx.fillStyle = '#1d1922';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6b8a';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ink(ctx, 2);
    ctx.beginPath();
    ctx.moveTo(602, 292);
    ctx.lineTo(588, 298);
    ctx.stroke();
    // floating notes
    ctx.fillStyle = INK;
    ctx.font = 'bold 18px sans-serif';
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.4 + i * 0.5) % 1;
      ctx.globalAlpha = 1 - p;
      ctx.fillText(i ? '♪' : '♫', 590 + Math.sin(p * 6 + i) * 10, 280 - p * 50);
    }
    ctx.globalAlpha = 1;
  }
  if (has('beds')) {
    for (const bx of [380, 760]) {
      ell(ctx, bx, 372, 34, 12, '#ff9ab0');
      ell(ctx, bx, 368, 24, 7, '#ffd6e0', false);
    }
  }
  if (has('yarn')) {
    rrect(ctx, 452, 344, 46, 30, 8, '#c9a27a');
    ctx.strokeStyle = 'rgba(120,80,40,.4)';
    ctx.lineWidth = 2;
    for (let y = 350; y < 372; y += 6) {
      ctx.beginPath();
      ctx.moveTo(454, y);
      ctx.lineTo(496, y);
      ctx.stroke();
    }
    ink(ctx, 2.6);
    ell(ctx, 466, 342, 10, 10, '#6bd8ff');
    ell(ctx, 484, 340, 10, 10, '#ff6b8a');
  }
  if (has('plants')) {
    rrect(ctx, 800, 330, 40, 40, 6, '#e07a5a');
    ctx.fillStyle = '#5fbf5a';
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.38 + Math.sin(t * 1.2 + i) * 0.04;
      ctx.save();
      ctx.translate(820, 332);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(28, 0, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

/** Warm glows from lamps and lights, drawn over the night tint. */
export function drawGlows(ctx: C, has: (id: string) => boolean, night: number, t: number) {
  if (night <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x: number, y: number, r: number, col: string, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col.replace('A', String(a)));
    g.addColorStop(1, col.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  glow(70, 200, 160, 'rgba(255,190,110,A)', 0.22 * night);
  if (has('lamps')) for (const lx of [300, 560, 790]) glow(lx, 90, 170, 'rgba(255,200,120,A)', 0.32 * night);
  if (has('lights')) for (let x = 230; x < 830; x += 90) glow(x, 30, 60, 'rgba(255,170,200,A)', (0.16 + Math.sin(t * 2 + x) * 0.04) * night);
  if (has('neon')) glow(100, 120, 110, 'rgba(255,120,220,A)', 0.2 * night);
  if (has('fishtank')) glow(700, 165, 80, 'rgba(110,200,255,A)', 0.2 * night);
  ctx.restore();
}

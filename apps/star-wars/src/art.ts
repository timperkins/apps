// The characters, drawn with canvas paths. Everyone stands with their feet at
// (0, 0), faces right and is about 90 px tall; Derek's ship is centred on (0, 0).
import type { HeroId } from './sim';

type Ctx = CanvasRenderingContext2D;

export const COLOR: Record<HeroId, string> = {
  roger: '#ff3b3b',
  kasen: '#c455ff',
  derek: '#ff9a2e',
  hendrix: '#35d07f',
};

export interface Pose {
  t: number;
  run: number;
  moving: boolean;
  air: boolean;
  /** 0 to 1 through an attack, or -1. */
  attack: number;
  slam: '' | 'up' | 'hang' | 'down' | 'sit';
  butt: number;
  dizzy: boolean;
  dance: boolean;
  /** Kasen's sword is flying. */
  thrown?: boolean;
}

export const STAND: Pose = { t: 0, run: 0, moving: false, air: false, attack: -1, slam: '', butt: 0, dizzy: false, dance: false };

const INK = '#17122b';
const SKIN = '#e8b48a';

const LOOK: Record<HeroId, { body: string; dark: string; legs: string; boots: string; trim: string }> = {
  roger: { body: '#3a3f55', dark: '#262a3d', legs: '#2b2f42', boots: '#15172a', trim: '#ff3b3b' },
  kasen: { body: '#5b2a86', dark: '#3f1b61', legs: '#3f1b61', boots: '#221038', trim: '#e29bff' },
  derek: { body: '#ff8a1f', dark: '#cf6508', legs: '#e87612', boots: '#4a4f63', trim: '#ffffff' },
  hendrix: { body: '#e9dcc0', dark: '#bfa77c', legs: '#8a6a45', boots: '#4f3a25', trim: '#35d07f' },
};

function path(c: Ctx, fill: string, draw: () => void, line = 3): void {
  c.beginPath();
  draw();
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.stroke();
  }
}

function limb(c: Ctx, color: string, w: number, pts: number[][]): void {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = w + 5;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}

/** A laser sword from (0,0) pointing along +x. */
export function laserSword(c: Ctx, color: string, len: number): void {
  c.lineCap = 'round';
  c.globalAlpha = 0.28;
  c.strokeStyle = color;
  c.lineWidth = 17;
  c.beginPath();
  c.moveTo(12, 0);
  c.lineTo(len, 0);
  c.stroke();
  c.globalAlpha = 1;
  c.lineWidth = 9;
  c.stroke();
  c.strokeStyle = '#fff';
  c.lineWidth = 4;
  c.stroke();
  c.strokeStyle = INK;
  c.lineWidth = 9;
  c.beginPath();
  c.moveTo(-6, 0);
  c.lineTo(8, 0);
  c.stroke();
  c.strokeStyle = '#b9c0d4';
  c.lineWidth = 5;
  c.stroke();
}

function face(c: Ctx, id: HeroId, p: Pose): void {
  const bad = id === 'roger' || id === 'kasen';
  const blink = p.t % 3.4 < 0.12;
  const happy = p.dance || p.slam === 'sit';
  const wow = p.slam === 'down' || p.slam === 'hang';
  if (p.dizzy) {
    c.strokeStyle = INK;
    c.lineWidth = 3;
    for (const x of [1, 14]) {
      c.beginPath();
      c.moveTo(x - 4, -4);
      c.lineTo(x + 4, 4);
      c.moveTo(x + 4, -4);
      c.lineTo(x - 4, 4);
      c.stroke();
    }
  } else if (blink || happy) {
    c.strokeStyle = INK;
    c.lineWidth = 3;
    for (const x of [1, 14]) {
      c.beginPath();
      c.arc(x, 2, 4, Math.PI, 0);
      c.stroke();
    }
  } else {
    for (const x of [1, 14]) {
      c.fillStyle = '#fff';
      c.beginPath();
      c.ellipse(x, 0, 5.5, 6.5, 0, 0, 7);
      c.fill();
      c.fillStyle = INK;
      c.beginPath();
      c.arc(x + 1.8, 0.5, 3, 0, 7);
      c.fill();
    }
  }
  c.strokeStyle = INK;
  c.lineWidth = 3.5;
  c.beginPath();
  if (bad) {
    c.moveTo(-5, -11);
    c.lineTo(6, -6.5);
    c.moveTo(20, -11);
    c.lineTo(10, -6.5);
  } else {
    c.moveTo(-4, -9);
    c.quadraticCurveTo(1, -12, 5, -9.5);
    c.moveTo(11, -9.5);
    c.quadraticCurveTo(15, -12, 19, -9);
  }
  c.stroke();
  if (happy || wow) {
    path(c, '#7a1f2b', () => c.ellipse(8, 12, 6, wow ? 6 : 4.5, 0, 0, 7), 2.5);
  } else {
    c.lineWidth = 3;
    c.beginPath();
    if (p.dizzy) c.arc(8, 15, 4, Math.PI, 0);
    else if (bad) {
      c.moveTo(1, 11);
      c.quadraticCurveTo(10, 15, 15, 8);
    } else c.arc(8, 8, 6, 0.3, Math.PI - 0.3);
    c.stroke();
  }
}

/** Head centred on (0, 0), about 21 px in radius. */
function head(c: Ctx, id: HeroId, p: Pose): void {
  const L = LOOK[id];
  if (id === 'kasen') {
    path(c, L.body, () => {
      c.moveTo(-26, 20);
      c.quadraticCurveTo(-34, -18, -8, -31);
      c.quadraticCurveTo(6, -36, 20, -20);
      c.quadraticCurveTo(27, -4, 18, 20);
      c.closePath();
    });
    path(c, '#2a1142', () => c.ellipse(4, 0, 18, 20, 0, 0, 7), 0);
  }
  path(c, SKIN, () => c.ellipse(id === 'kasen' ? 5 : 1, 1, id === 'kasen' ? 16 : 20, id === 'kasen' ? 17 : 20, 0, 0, 7), id === 'kasen' ? 0 : 3);
  if (id === 'roger') {
    // Open-faced helmet with horns.
    for (const s of [-1, 1]) {
      path(c, '#f4ead2', () => {
        c.moveTo(s * 13 - 1, -17);
        c.quadraticCurveTo(s * 27, -22, s * 23, -38);
        c.quadraticCurveTo(s * 14, -30, s * 4, -23);
        c.closePath();
      });
    }
    path(c, L.body, () => {
      c.moveTo(-23, 14);
      c.quadraticCurveTo(-28, -25, 1, -26);
      c.quadraticCurveTo(26, -25, 23, -9);
      c.lineTo(-7, -9);
      c.lineTo(-10, 16);
      c.closePath();
    });
    path(c, L.trim, () => c.roundRect(-7, -15, 30, 5, 2), 0);
  } else if (id === 'hendrix') {
    path(c, '#5a3a22', () => {
      c.moveTo(-21, 6);
      c.quadraticCurveTo(-29, -12, -17, -20);
      c.quadraticCurveTo(-14, -31, -3, -26);
      c.quadraticCurveTo(7, -34, 13, -24);
      c.quadraticCurveTo(24, -21, 21, -8);
      c.quadraticCurveTo(4, -15, -9, -9);
      c.quadraticCurveTo(-13, -2, -13, 6);
      c.closePath();
    });
    path(c, L.trim, () => c.roundRect(-22, -13, 44, 7, 3), 2.5);
    limb(c, L.trim, 4, [[-22, -9], [-32, -5 + Math.sin(p.t * 6) * 3], [-39, -8 + Math.sin(p.t * 6 + 1) * 4]]);
  } else if (id === 'derek') {
    path(c, '#fff', () => {
      c.moveTo(-20, 13);
      c.quadraticCurveTo(-29, -26, 1, -27);
      c.quadraticCurveTo(28, -27, 23, -7);
      c.lineTo(-9, -7);
      c.lineTo(-11, 15);
      c.closePath();
    });
    path(c, L.body, () => c.rect(-5, -26, 11, 17), 0);
    path(c, '#59d0ff', () => c.roundRect(-9, -14, 33, 8, 4), 2.5);
  }
  c.save();
  if (id === 'kasen') c.translate(2, 1);
  face(c, id, p);
  c.restore();
}

/** The famous butt: polka-dot shorts and all. */
function butt(c: Ctx, id: HeroId, size: number, squash: number): void {
  const r = 15 + size * 5;
  c.save();
  c.scale(1 + squash * 0.35, 1 - squash * 0.35);
  const color = id === 'roger' ? '#ff5a5a' : '#ff8ae0';
  path(c, color, () => {
    c.moveTo(0, -r);
    c.bezierCurveTo(-r * 1.7, -r * 1.2, -r * 1.8, r, -r * 0.6, r);
    c.quadraticCurveTo(-r * 0.1, r, 0, r * 0.6);
    c.quadraticCurveTo(r * 0.1, r, r * 0.6, r);
    c.bezierCurveTo(r * 1.8, r, r * 1.7, -r * 1.2, 0, -r);
  });
  c.fillStyle = '#fff';
  for (const [x, y] of [[-0.8, -0.2], [0.75, -0.3], [-0.45, 0.5], [0.6, 0.45], [0, -0.55]]) {
    c.beginPath();
    c.arc(x * r, y * r, r * 0.13, 0, 7);
    c.fill();
  }
  c.beginPath();
  c.moveTo(0, r * 0.6);
  c.quadraticCurveTo(r * 0.12, 0, 0, -r * 0.3);
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.stroke();
  c.restore();
}

function slamming(c: Ctx, id: HeroId, p: Pose): void {
  const L = LOOK[id];
  const size = Math.max(1, p.butt);
  const sit = p.slam === 'sit';
  const r = 15 + size * 5;
  c.save();
  if (p.slam === 'up') {
    c.translate(0, -45);
    c.rotate(p.t * 16);
    c.translate(0, 45 - r);
  }
  const by = -r * (sit ? 0.65 : 1);
  // Legs and arms up, butt down.
  limb(c, L.legs, 10, [[8, by - 6], [26, by - 22], [24 + Math.sin(p.t * 30) * 3, by - 42]]);
  limb(c, L.legs, 10, [[-8, by - 6], [-26, by - 22], [-24 - Math.sin(p.t * 30) * 3, by - 42]]);
  limb(c, L.boots, 13, [[24, by - 42], [30, by - 43]]);
  limb(c, L.boots, 13, [[-24, by - 42], [-30, by - 43]]);
  path(c, L.body, () => c.roundRect(-15, by - 38, 30, 34, 11));
  butt2(c, id, size, sit ? 1 : 0, by);
  limb(c, L.dark, 8, [[13, by - 32], [30, by - 52], [36, by - 70]]);
  limb(c, L.dark, 8, [[-13, by - 32], [-30, by - 52], [-36, by - 70]]);
  c.translate(-3, by - 55);
  head(c, id, p);
  c.restore();
}

function butt2(c: Ctx, id: HeroId, size: number, squash: number, y: number): void {
  c.save();
  c.translate(0, y);
  butt(c, id, size, squash);
  c.restore();
}

function walker(c: Ctx, id: HeroId, p: Pose): void {
  const L = LOOK[id];
  const stride = p.air ? 0.8 : p.moving ? Math.sin(p.run / 24) : 0;
  const bob = p.dance ? Math.abs(Math.sin(p.t * 9)) * 9 : p.moving && !p.air ? Math.abs(Math.cos(p.run / 24)) * 4 : Math.sin(p.t * 3) * 1.2;
  const wide = id === 'roger' ? 1.18 : 1;
  c.save();
  if (p.dance) c.rotate(Math.sin(p.t * 9) * 0.14);

  // Cape
  if (id === 'roger') {
    const f = p.moving ? 16 : 4;
    path(c, '#b3132b', () => {
      c.moveTo(4, -54 - bob);
      c.lineTo(-16, -52 - bob);
      c.quadraticCurveTo(-26 - f, -34, -24 - f * 1.4 + Math.sin(p.t * 7) * 4, -9);
      c.quadraticCurveTo(-14, -6, 2, -12);
      c.closePath();
    });
  }
  // Legs
  const foot = (s: number): number[] => [s * 16, -4 - Math.max(0, p.air ? 9 : p.moving ? s * 7 : 0)];
  const stand = p.moving || p.air ? 0 : 8;
  const a = foot(-stride);
  const b = foot(stride);
  limb(c, L.legs, 11, [[-4, -26 - bob], [a[0] * 0.7 - stand, -14], [a[0] - stand, a[1]]]);
  limb(c, L.boots, 12, [[a[0] - stand, a[1]], [a[0] - stand + 6, a[1]]]);
  if (p.butt > 0) {
    c.save();
    c.translate(-13 - p.butt * 3, -27 - bob);
    c.rotate(0.5 + Math.sin(p.t * 9) * (p.dance ? 0.3 : 0.05));
    c.scale(0.62, 0.62);
    butt(c, id, p.butt, 0);
    c.restore();
  }
  limb(c, L.legs, 11, [[5, -26 - bob], [b[0] * 0.7 + stand, -14], [b[0] + stand, b[1]]]);
  limb(c, L.boots, 12, [[b[0] + stand, b[1]], [b[0] + stand + 6, b[1]]]);

  // Body
  c.translate(0, -bob);
  const swing = p.attack >= 0 ? p.attack : -1;
  const armR = (dx: number, dy: number): number[][] => [[12 * wide, -48], [18 * wide + dx * 0.4, -40 + dy * 0.4], [22 * wide + dx, -36 + dy]];
  limb(c, L.dark, 9, [[-11 * wide, -47], [-20 * wide, -38 + stride * 3], [-15 * wide + stride * 9, -28]]);
  path(c, L.body, () => c.roundRect(-16 * wide, -56, 32 * wide, 36, 11));
  if (id === 'roger') {
    path(c, '#59607d', () => c.roundRect(-9, -50, 22, 14, 4), 2);
    c.fillStyle = '#ff3b3b';
    c.fillRect(-5, -46, 5, 5);
    c.fillStyle = '#ffd23e';
    c.fillRect(3, -46, 5, 5);
  } else if (id === 'kasen') {
    limb(c, L.trim, 2, [[1, -54], [7, -40], [1, -24]]);
  } else {
    path(c, L.dark, () => {
      c.moveTo(-6, -56);
      c.lineTo(6, -40);
      c.lineTo(14, -56);
      c.closePath();
    }, 0);
    // Bomb belt, worn across the chest.
    limb(c, '#6b4426', 5, [[-13, -52], [13, -26]]);
    for (const k of [0.25, 0.6]) path(c, '#2a2d3f', () => c.arc(-13 + 26 * k, -52 + 26 * k, 5, 0, 7), 2);
  }
  path(c, INK, () => c.rect(-16 * wide, -29, 32 * wide, 5), 0);
  path(c, '#ffd23e', () => c.rect(-1, -30, 8, 7), 0);

  c.save();
  c.translate(3, -73);
  if (p.dizzy) c.rotate(Math.sin(p.t * 12) * 0.2);
  head(c, id, p);
  c.restore();

  // Weapon arm in front
  if (id === 'hendrix') {
    const up = swing >= 0 ? 1 - swing : 0;
    const arm = armR(swing >= 0 ? 10 - up * 22 : 3, swing >= 0 ? -34 * (0.4 + up) : 0);
    limb(c, L.body, 9, arm);
    const [hx, hy] = arm[2];
    if (swing < 0 || swing < 0.4) {
      c.save();
      c.translate(hx + 2, hy - 7);
      bomb(c, 9, p.t);
      c.restore();
    }
    path(c, SKIN, () => c.arc(hx, hy, 5.5, 0, 7), 2.5);
  } else {
    // An overhead chop: up behind the head, then down in front.
    const e = swing >= 0 ? 1 - (1 - swing) ** 3 : 0;
    const ang = swing >= 0 ? -2.2 + e * 2.8 : p.dance ? -1.4 + Math.sin(p.t * 9) * 0.5 : -0.95;
    const arm = armR(Math.cos(ang) * 10, Math.sin(ang) * 14 + 4);
    limb(c, L.body, 9, arm);
    const [hx, hy] = arm[2];
    if (swing >= 0 && !p.thrown) {
      c.save();
      c.globalAlpha = 0.35 * (1 - swing);
      c.fillStyle = COLOR[id];
      c.beginPath();
      c.moveTo(hx, hy);
      c.arc(hx, hy, 74, -2.2, ang);
      c.closePath();
      c.fill();
      c.restore();
    }
    if (!p.thrown) {
      c.save();
      c.translate(hx, hy);
      c.rotate(ang);
      laserSword(c, COLOR[id], id === 'roger' ? 72 : 52);
      c.restore();
    }
    path(c, id === 'roger' ? L.boots : SKIN, () => c.arc(hx, hy, 5.5, 0, 7), 2.5);
  }
  c.restore();
  if (p.dizzy) stars(c, p.t, -108);
}

function stars(c: Ctx, t: number, y: number): void {
  for (let i = 0; i < 3; i++) {
    const a = t * 6 + (i * Math.PI * 2) / 3;
    star(c, 3 + Math.cos(a) * 24, y + Math.sin(a) * 7, 7, '#ffd23e');
  }
}

export function star(c: Ctx, x: number, y: number, r: number, color: string): void {
  path(c, color, () => {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const q = i % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
  }, 2);
}

export function bomb(c: Ctx, r: number, t: number): void {
  limb(c, '#c9a36a', 2, [[r * 0.4, -r * 0.8], [r * 0.9, -r * 1.5]]);
  path(c, '#2f3350', () => c.arc(0, 0, r, 0, 7), 2.5);
  c.fillStyle = '#35d07f';
  c.fillRect(-r + 1, -r * 0.2, r * 2 - 2, r * 0.4);
  c.fillStyle = 'rgba(255,255,255,.7)';
  c.beginPath();
  c.arc(-r * 0.35, -r * 0.45, r * 0.22, 0, 7);
  c.fill();
  star(c, r * 0.95, -r * 1.6, r * (0.55 + Math.sin(t * 30) * 0.15), '#ffb52e');
}

/** Derek in his star ship, nose to the right. */
function ship(c: Ctx, p: Pose): void {
  c.save();
  if (p.dance) c.rotate(Math.sin(p.t * 6) * 0.25);
  // Engine flame
  const f = 26 + Math.sin(p.t * 50) * 7 + (p.moving ? 16 : 0);
  for (const [k, col] of [[1, '#ff7a1a'], [0.6, '#ffe27a']] as const) {
    path(c, col, () => {
      c.moveTo(-50, -9);
      c.quadraticCurveTo(-50 - f * k * 0.6, -8, -50 - f * k, 1);
      c.quadraticCurveTo(-50 - f * k * 0.6, 10, -50, 11);
      c.closePath();
    }, 0);
  }
  // Far wing
  path(c, '#c96209', () => {
    c.moveTo(-14, -8);
    c.lineTo(-40, -36);
    c.lineTo(-20, -36);
    c.lineTo(16, -8);
    c.closePath();
  });
  // Pilot
  c.save();
  c.translate(2, -20);
  c.scale(0.86, 0.86);
  head(c, 'derek', p);
  c.restore();
  // Hull
  path(c, '#f4f6ff', () => {
    c.moveTo(66, 4);
    c.quadraticCurveTo(44, -14, 24, -11);
    c.lineTo(-22, -11);
    c.quadraticCurveTo(-46, -12, -52, -5);
    c.lineTo(-52, 11);
    c.quadraticCurveTo(-20, 21, 20, 18);
    c.quadraticCurveTo(48, 15, 66, 4);
  });
  path(c, '#ff8a1f', () => {
    c.moveTo(66, 4);
    c.quadraticCurveTo(54, -6, 42, -8);
    c.lineTo(42, 14);
    c.quadraticCurveTo(56, 11, 66, 4);
  }, 0);
  path(c, '#ff8a1f', () => c.rect(-38, -10, 9, 25), 0);
  path(c, '#8b93ad', () => c.roundRect(-58, -7, 11, 20, 3));
  // Glass over the pilot
  c.beginPath();
  c.moveTo(-24, -11);
  c.bezierCurveTo(-24, -58, 32, -58, 30, -11);
  c.fillStyle = 'rgba(130,215,255,.25)';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.stroke();
  c.beginPath();
  c.arc(3, -20, 22, -2.5, -1.8);
  c.strokeStyle = 'rgba(255,255,255,.85)';
  c.lineWidth = 4;
  c.stroke();
  // Near wing with its blaster
  limb(c, '#8b93ad', 5, [[-4, 27], [26, 27]]);
  path(c, '#ff9a2e', () => {
    c.moveTo(-18, 8);
    c.lineTo(-44, 32);
    c.lineTo(-8, 32);
    c.lineTo(20, 9);
    c.closePath();
  });
  star(c, -14, 21, 7, '#fff');
  c.restore();
  if (p.dizzy) stars(c, p.t, -66);
}

export function drawHero(c: Ctx, id: HeroId, p: Pose): void {
  if (id === 'derek') ship(c, p);
  else if (p.slam) slamming(c, id, p);
  else walker(c, id, p);
}

/** Just the head, for the screen edges and the score bar. */
export function drawHead(c: Ctx, id: HeroId, t: number): void {
  head(c, id, { ...STAND, t });
}

export function drawBot(c: Ctx, t: number, run: number, hitting: boolean): void {
  const s = Math.sin(run / 7);
  limb(c, '#6d748c', 5, [[-7, -14], [-8 + s * 5, -3]]);
  limb(c, '#6d748c', 5, [[7, -14], [8 - s * 5, -3]]);
  path(c, '#aab1c7', () => c.roundRect(-17, -44, 34, 32, 8));
  path(c, '#20243a', () => c.roundRect(-11, -38, 26, 12, 6), 2);
  c.fillStyle = '#ff3b3b';
  c.beginPath();
  c.arc(3 + Math.sin(t * 4) * 5, -32, 4, 0, 7);
  c.fill();
  limb(c, '#8e95ad', 2, [[0, -44], [0, -54]]);
  path(c, '#ff3b3b', () => c.arc(0, -56, 4, 0, 7), 2);
  limb(c, '#d0d5e4', 6, hitting ? [[14, -26], [28, -22]] : [[14, -26], [20, -34], [24, -44]]);
}

export function drawChute(c: Ctx, color: string): void {
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.beginPath();
  for (const x of [-46, -16, 16, 46]) {
    c.moveTo(x, -140);
    c.lineTo(0, -70);
  }
  c.stroke();
  path(c, color, () => {
    c.moveTo(-50, -138);
    c.bezierCurveTo(-46, -200, 46, -200, 50, -138);
    c.quadraticCurveTo(33, -150, 17, -138);
    c.quadraticCurveTo(0, -150, -17, -138);
    c.quadraticCurveTo(-33, -150, -50, -138);
  });
}

export function drawHeart(c: Ctx, r: number): void {
  path(c, '#ff4d7a', () => {
    c.moveTo(0, r);
    c.bezierCurveTo(-r * 1.6, -r * 0.1, -r * 0.9, -r * 1.3, 0, -r * 0.45);
    c.bezierCurveTo(r * 0.9, -r * 1.3, r * 1.6, -r * 0.1, 0, r);
  });
  c.fillStyle = 'rgba(255,255,255,.75)';
  c.beginPath();
  c.arc(-r * 0.4, -r * 0.4, r * 0.18, 0, 7);
  c.fill();
}

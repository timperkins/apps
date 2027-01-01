// The characters, drawn with canvas paths. Everyone stands with their feet at
// (0, 0), faces right and is about 90 px tall; Derek's ship is centred on (0, 0).
import type { HeroId } from './sim';
import { blend, fillOf, glow, heart, person, solid, sphere, tube } from '../../../shared/real';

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
const SKIN = '#d9a47c';

const LOOK: Record<HeroId, { body: string; dark: string; legs: string; boots: string; trim: string }> = {
  roger: { body: '#3a3f55', dark: '#262a3d', legs: '#2b2f42', boots: '#15172a', trim: '#ff3b3b' },
  kasen: { body: '#5b2a86', dark: '#3f1b61', legs: '#3f1b61', boots: '#221038', trim: '#e29bff' },
  derek: { body: '#ff8a1f', dark: '#cf6508', legs: '#e87612', boots: '#4a4f63', trim: '#ffffff' },
  hendrix: { body: '#e9dcc0', dark: '#bfa77c', legs: '#8a6a45', boots: '#4f3a25', trim: '#35d07f' },
};

/** Painted metal, on the ship and the robots. */
const STEEL = new Set(['#f4f6ff', '#ff8a1f', '#8b93ad', '#ff9a2e', '#c96209', '#aab1c7', '#fff']);

/** Fills a shape as something solid and lit; `draw` traces it. */
function path(c: Ctx, fill: string, draw: (p: Path2D) => void, line = 3): void {
  const p = new Path2D();
  draw(p);
  if (!line) {
    c.fillStyle = fill;
    c.fill(p);
  } else solid(c, p, fill === SKIN ? fill : fillOf(c, STEEL.has(fill) ? 'metal' : 'cloth', 0, 0, 60, fill), 3 + line * 1.4, 0.24);
}

function limb(c: Ctx, color: string, w: number, pts: number[][]): void {
  solid(c, tube(pts as [number, number][], pts.map(() => w + 2)), w > 4 ? fillOf(c, 'cloth', 0, 0, 40, color) : color, (w + 2) * 0.4);
}

/** A laser sword from (0,0) pointing along +x. */
export function laserSword(c: Ctx, color: string, len: number): void {
  c.save();
  c.lineCap = 'round';
  c.globalCompositeOperation = 'lighter';
  for (const [w, a] of [[30, 0.1], [20, 0.18], [12, 0.4]]) {
    c.globalAlpha = a;
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(12, 0);
    c.lineTo(len, 0);
    c.stroke();
  }
  c.restore();
  c.lineCap = 'round';
  c.strokeStyle = blend(color, '#ffffff', 0.85);
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(11, 0);
  c.lineTo(len, 0);
  c.stroke();
  const grip = new Path2D();
  grip.roundRect(-9, -3.4, 20, 6.8, 2);
  solid(c, grip, fillOf(c, 'metal', 0, 0, 24), 2.4, 0.4);
  c.fillStyle = '#17181c';
  for (const x of [-6, -3, 0]) c.fillRect(x, -3.4, 1.4, 6.8);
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
      c.ellipse(x, 0, 4.6, 3.1, 0, 0, 7);
      c.fill();
      c.fillStyle = INK;
      c.beginPath();
      c.arc(x + 1, 0, 2.5, 0, 7);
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
    path(c, '#7a1f2b', (c) => c.ellipse(8, 12, 6, wow ? 6 : 4.5, 0, 0, 7), 2.5);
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
    path(c, L.body, (c) => {
      c.moveTo(-26, 20);
      c.quadraticCurveTo(-34, -18, -8, -31);
      c.quadraticCurveTo(6, -36, 20, -20);
      c.quadraticCurveTo(27, -4, 18, 20);
      c.closePath();
    });
    path(c, '#2a1142', (c) => c.ellipse(4, 0, 18, 20, 0, 0, 7), 0);
  }
  path(c, SKIN, (c) => c.ellipse(id === 'kasen' ? 5 : 1, 1, id === 'kasen' ? 16 : 20, id === 'kasen' ? 17 : 20, 0, 0, 7), id === 'kasen' ? 0 : 3);
  if (id === 'roger') {
    // Open-faced helmet with horns.
    for (const s of [-1, 1]) {
      path(c, '#f4ead2', (c) => {
        c.moveTo(s * 13 - 1, -17);
        c.quadraticCurveTo(s * 27, -22, s * 23, -38);
        c.quadraticCurveTo(s * 14, -30, s * 4, -23);
        c.closePath();
      });
    }
    path(c, L.body, (c) => {
      c.moveTo(-23, 14);
      c.quadraticCurveTo(-28, -25, 1, -26);
      c.quadraticCurveTo(26, -25, 23, -9);
      c.lineTo(-7, -9);
      c.lineTo(-10, 16);
      c.closePath();
    });
    path(c, L.trim, (c) => c.roundRect(-7, -15, 30, 5, 2), 0);
  } else if (id === 'hendrix') {
    path(c, '#5a3a22', (c) => {
      c.moveTo(-21, 6);
      c.quadraticCurveTo(-29, -12, -17, -20);
      c.quadraticCurveTo(-14, -31, -3, -26);
      c.quadraticCurveTo(7, -34, 13, -24);
      c.quadraticCurveTo(24, -21, 21, -8);
      c.quadraticCurveTo(4, -15, -9, -9);
      c.quadraticCurveTo(-13, -2, -13, 6);
      c.closePath();
    });
    path(c, L.trim, (c) => c.roundRect(-22, -13, 44, 7, 3), 2.5);
    limb(c, L.trim, 4, [[-22, -9], [-32, -5 + Math.sin(p.t * 6) * 3], [-39, -8 + Math.sin(p.t * 6 + 1) * 4]]);
  } else if (id === 'derek') {
    path(c, '#fff', (c) => {
      c.moveTo(-20, 13);
      c.quadraticCurveTo(-29, -26, 1, -27);
      c.quadraticCurveTo(28, -27, 23, -7);
      c.lineTo(-9, -7);
      c.lineTo(-11, 15);
      c.closePath();
    });
    path(c, L.body, (c) => c.rect(-5, -26, 11, 17), 0);
    path(c, '#59d0ff', (c) => c.roundRect(-9, -14, 33, 8, 4), 2.5);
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
  path(c, color, (c) => {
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
  path(c, L.body, (c) => c.roundRect(-15, by - 38, 30, 34, 11));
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

const TALL = 96;
function walker(c: Ctx, id: HeroId, p: Pose): void {
  const L = LOOK[id];
  const bob = p.dance ? Math.abs(Math.sin(p.t * 9)) * 9 : 0;
  const swing = p.attack >= 0 ? p.attack : -1;
  // An overhead chop: up behind the head, then down in front.
  const e = swing >= 0 ? 1 - (1 - swing) ** 3 : 0;
  const ang = swing >= 0 ? -2.2 + e * 2.8 : p.dance ? -1.4 + Math.sin(p.t * 9) * 0.5 : -0.95;
  const high = p.dance || (swing >= 0 && e < 0.45);
  c.save();
  if (p.dance) c.rotate(Math.sin(p.t * 9) * 0.14);
  if (p.dizzy) c.rotate(Math.sin(p.t * 12) * 0.12);
  c.translate(0, -bob);
  if (p.butt > 0) {
    c.save();
    c.translate(-11 - p.butt * 3, -44);
    c.rotate(0.5 + Math.sin(p.t * 9) * (p.dance ? 0.3 : 0.05));
    c.scale(0.62, 0.62);
    butt(c, id, p.butt, 0);
    c.restore();
  }
  const hand = person(
    c,
    0,
    0,
    TALL,
    {
      shirt: L.body,
      pants: L.legs,
      shoes: L.boots,
      skin: SKIN,
      hair: '#4a2f1e',
      hat: id === 'roger' ? 'helmet' : id === 'kasen' ? 'hood' : 'none',
      hatColor: id === 'roger' ? '#41465c' : L.body,
      cape: id === 'roger' ? '#8f1424' : id === 'kasen' ? '#3a1a58' : undefined,
      head: 1.45,
    },
    { face: 1, walk: p.run / 24, stride: p.moving ? 0.95 : 0, pose: p.air ? 'air' : high ? 'throw' : swing >= 0 ? 'aim' : 'walk' },
  );
  const hx = (hand[0] * TALL) / 100,
    hy = (hand[1] * TALL) / 100;
  if (id === 'roger') {
    // horns on the helmet and a lit chest panel
    for (const s of [-1, 1]) solid(c, tube([[s * 7 + 2, -88], [s * 13 + 2, -95], [s * 12 + 2, -106]], [6, 4.4, 1]), '#d9ccaa', 1.8, 0.3);
    const plate = new Path2D();
    plate.roundRect(-6, -70, 15, 13, 2);
    solid(c, plate, fillOf(c, 'metal', 0, 0, 40), 2.4);
    for (const [x, col] of [[-3, '#ff3b3b'], [3, '#ffd23e']] as const) {
      c.fillStyle = col;
      c.fillRect(x, -66, 3.4, 3.4);
      glow(c, x + 1.7, -64, 6, col, 0.8);
    }
  } else if (id === 'hendrix') {
    solid(c, tube([[-9, -90], [11, -89]], [5, 5]), fillOf(c, 'cloth', 0, 0, 24, L.trim), 1.8);
    solid(c, tube([[-9, -90], [-19, -86 + Math.sin(p.t * 6) * 3], [-27, -89 + Math.sin(p.t * 6 + 1) * 4]], [4, 3.6, 2.4]), fillOf(c, 'cloth', 0, 0, 24, L.trim), 1.4);
    solid(c, tube([[-7, -76], [8, -50]], [4, 4]), fillOf(c, 'leather', 0, 0, 20, '#5a3a22'), 1.4);
    for (const k of [0.3, 0.7]) {
      c.fillStyle = '#22242e';
      c.beginPath();
      c.arc(-7 + 15 * k, -76 + 26 * k, 4.4, 0, 7);
      c.fill();
      sphere(c, -7 + 15 * k, -76 + 26 * k, 4.4, 0.7);
    }
    if (swing < 0 || swing < 0.4) {
      c.save();
      c.translate(hx + 3, hy - 7);
      bomb(c, 9, p.t);
      c.restore();
    }
  }
  if (id !== 'hendrix') {
    if (swing >= 0 && !p.thrown) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.3 * (1 - swing);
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
  }
  c.restore();
  if (p.dizzy) stars(c, p.t, -112);
}

function stars(c: Ctx, t: number, y: number): void {
  for (let i = 0; i < 3; i++) {
    const a = t * 6 + (i * Math.PI * 2) / 3;
    star(c, 3 + Math.cos(a) * 24, y + Math.sin(a) * 7, 7, '#ffd23e');
  }
}

export function star(c: Ctx, x: number, y: number, r: number, color: string): void {
  path(c, color, (c) => {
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
  path(c, '#2f3350', (c) => c.arc(0, 0, r, 0, 7), 2.5);
  c.fillStyle = '#35d07f';
  c.fillRect(-r * 0.95, -r * 0.12, r * 1.9, r * 0.24);
  sphere(c, 0, 0, r, 0.7);
  c.fillStyle = 'rgba(255,255,255,.7)';
  c.beginPath();
  c.arc(-r * 0.35, -r * 0.45, r * 0.22, 0, 7);
  c.fill();
  glow(c, r * 0.95, -r * 1.6, r * (1.3 + Math.sin(t * 30) * 0.4), '#ffb52e', 1);
}

/** Derek in his star ship, nose to the right. */
function ship(c: Ctx, p: Pose): void {
  c.save();
  if (p.dance) c.rotate(Math.sin(p.t * 6) * 0.25);
  // Engine flame
  const f = 26 + Math.sin(p.t * 50) * 7 + (p.moving ? 16 : 0);
  for (const [k, col] of [[1, '#ff7a1a'], [0.6, '#ffe27a']] as const) {
    glow(c, -50 - f * k * 0.5, 1, f * k * 1.3, col, 0.8);
    path(c, col, (c) => {
      c.moveTo(-50, -9);
      c.quadraticCurveTo(-50 - f * k * 0.6, -8, -50 - f * k, 1);
      c.quadraticCurveTo(-50 - f * k * 0.6, 10, -50, 11);
      c.closePath();
    }, 0);
  }
  // Far wing
  path(c, '#c96209', (c) => {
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
  path(c, '#f4f6ff', (c) => {
    c.moveTo(66, 4);
    c.quadraticCurveTo(44, -14, 24, -11);
    c.lineTo(-22, -11);
    c.quadraticCurveTo(-46, -12, -52, -5);
    c.lineTo(-52, 11);
    c.quadraticCurveTo(-20, 21, 20, 18);
    c.quadraticCurveTo(48, 15, 66, 4);
  });
  path(c, '#ff8a1f', (c) => {
    c.moveTo(66, 4);
    c.quadraticCurveTo(54, -6, 42, -8);
    c.lineTo(42, 14);
    c.quadraticCurveTo(56, 11, 66, 4);
  }, 0);
  path(c, '#ff8a1f', (c) => c.rect(-38, -10, 9, 25), 0);
  path(c, '#8b93ad', (c) => c.roundRect(-58, -7, 11, 20, 3));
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
  path(c, '#ff9a2e', (c) => {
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
  path(c, '#aab1c7', (c) => c.roundRect(-17, -44, 34, 32, 8));
  path(c, '#20243a', (c) => c.roundRect(-11, -38, 26, 12, 6), 2);
  c.fillStyle = '#ff3b3b';
  c.beginPath();
  c.arc(3 + Math.sin(t * 4) * 5, -32, 4, 0, 7);
  c.fill();
  limb(c, '#8e95ad', 2, [[0, -44], [0, -54]]);
  path(c, '#ff3b3b', (c) => c.arc(0, -56, 4, 0, 7), 2);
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
  path(c, color, (c) => {
    c.moveTo(-50, -138);
    c.bezierCurveTo(-46, -200, 46, -200, 50, -138);
    c.quadraticCurveTo(33, -150, 17, -138);
    c.quadraticCurveTo(0, -150, -17, -138);
    c.quadraticCurveTo(-33, -150, -50, -138);
  });
}

export function drawHeart(c: Ctx, r: number): void {
  heart(c, 0, 0, r);
}

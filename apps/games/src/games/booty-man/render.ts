// Booty Man drawing: an isometric canvas view of the valley, the heroes, the Booty Man, enemies, bosses and the HUD.
import {
  ARENA_OFF, BIOME_COLORS, BOSSES, DOZEN, DOZEN_HEARTS, GOAL, GROUND_BUFFS, HERO_NAME, PLACES, SECRETS, placeIndexAt,
  type DozenDef, type EnemyDef, type Hero, type Speaker,
} from './data';
import { DOZEN_WAVES, FLING_T, type Boss, type Brute, type Buddy, type Enemy, type Game, type Player, type Shot, type Wizard } from './game';
import { ARENA_R, BLUE, BUFF_SPOTS, CLOUD, CLOUD_CHEST, CLOUD_DOWN, arenaFor, brokenBoulders, hash, secretSpot, tileAt, tileKey, type Deco } from './world';

const TW = 64;
const TH = 32;
const WALL_H = 20;
/** Heroes and monsters are drawn a bit bigger than the tiles would say, so they read well. */
const SPRITE = 1.3;

type Ctx = CanvasRenderingContext2D;

// ---------- the friendly wizard (pixel art, so its pixels can vanish) ----------
const WIZ_ROWS = [
  '......HH........',
  '.....HHHH.......',
  '.....HSHH.......',
  '....HHHHHH......',
  '...HHHHHHHH.....',
  '..HHHHHHHHHH....',
  '....FFFFFF......',
  '....FEFFEF......',
  '....FFFFFF......',
  '....BBBBBB......',
  '...RBBBBBBR...S.',
  '..RRRBBBBRRR.SSS',
  '..RRRRBBRRRRW.S.',
  '..RRRRRRRRRWF...',
  '..RRGGGGGGRF....',
  '..RRRRRRRRRR....',
  '..RRRRRRRRRR....',
  '.RRRRRRRRRRRR...',
  '.RRRRRRRRRRRR...',
  '.DDDDDDDDDDDD...',
  '..KK......KK....',
];
const WIZ_PAL: Record<string, string> = {
  H: '#3b5bdb', S: '#ffe066', F: '#f1c9a0', E: '#1a1a2a', B: '#f4f4f8', R: '#5c7cfa', D: '#3b4bb0', W: '#8a5a2b', G: '#f2b51c', K: '#3a2a1a',
};
const WIZ_PIXELS: { x: number; y: number; c: string }[] = [];
WIZ_ROWS.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && WIZ_PIXELS.push({ x, y, c: WIZ_PAL[ch] })));
const WIZ_TIP = { x: 14, y: 11 };

function seededOrder(seed: number, n: number) {
  const a = Array.from({ length: n }, (_, i) => i);
  let s = seed >>> 0 || 1;
  for (let i = n - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  // rank[i] = when pixel i vanishes
  const rank = new Array<number>(n);
  a.forEach((pix, k) => (rank[pix] = k));
  return rank;
}

// ---------- shapes ----------
function heart(c: Ctx, x: number, y: number, r: number, fill: number) {
  const path = () => {
    c.beginPath();
    c.moveTo(x, y + r * 0.9);
    c.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.45);
    c.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9);
  };
  path();
  c.fillStyle = '#4a2030';
  c.fill();
  if (fill > 0) {
    c.save();
    path();
    c.clip();
    c.fillStyle = '#ff4d6d';
    c.fillRect(x - r * 1.5, y - r * 1.5, fill >= 1 ? r * 3 : r * 1.5, r * 3);
    c.restore();
  }
  path();
  c.strokeStyle = '#2a0a14';
  c.lineWidth = Math.max(1, r * 0.18);
  c.stroke();
}

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

function star(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

// ---------- heroes ----------
export interface HeroLook {
  sdx: number; // screen facing
  sdy: number;
  walk: number;
  moving: boolean;
  atk: number;
  flash: boolean;
  down: boolean;
  wandTip: string;
  /** The chest weapons (Owen's scythes, Remy's sword) instead of the wand. */
  weapon?: 'scythes' | 'sword' | null;
}

/** Draws Owen or Remy with their feet at (0,0) in the current transform, 1 unit = 1 px at zoom 1. */
export function drawHero(c: Ctx, hero: Hero, l: HeroLook) {
  const owen = hero === 'owen';
  const back = l.sdy < -0.35;
  const flip = l.sdx < 0 ? -1 : 1;
  ellipse(c, 0, 0, 11, 4.5, 'rgba(0,0,0,.25)');
  c.save();
  if (l.down) {
    c.rotate(flip * 1.35);
    c.translate(0, 4);
  }
  // Owen is a bit shorter.
  const tall = owen ? 0.86 : 1.06;
  c.scale(flip, tall);
  const swing = l.moving ? Math.sin(l.walk) * 3.2 : 0;
  const skin = '#f1c9a0';
  const shirt = owen ? '#3fae5a' : '#e0603a';
  // Legs
  const leg = (x: number, off: number) => {
    if (owen) {
      c.fillStyle = skin;
      c.fillRect(x, -10 + off * 0.1, 4, 9);
      c.fillStyle = '#c9a56a'; // shorts
      c.fillRect(x - 0.5, -15, 5, 6);
    } else {
      c.fillStyle = '#2f4f8f'; // jeans
      c.fillRect(x, -15, 4, 14);
    }
    c.fillStyle = '#3a2a1a';
    c.fillRect(x - 0.5 + off * 0.3, -2, 5, 2.5);
  };
  c.save();
  c.translate(swing * 0.4, 0);
  leg(-5, swing);
  c.restore();
  c.save();
  c.translate(-swing * 0.4, 0);
  leg(1, -swing);
  c.restore();
  // Body
  rrect(c, -7, -29, 14, 16, 4);
  c.fillStyle = shirt;
  c.fill();
  if (owen) {
    c.fillStyle = '#ffe066';
    star(c, 0, -22, 3.2, '#ffe066');
  } else {
    c.fillStyle = 'rgba(0,0,0,.18)';
    c.fillRect(-7, -17, 14, 2);
  }
  // Back arm
  c.fillStyle = skin;
  c.fillRect(-9, -26 - swing * 0.3, 3.5, 10);
  // Head
  ellipse(c, 0, -37, 8.5, 8.5, skin);
  if (owen) {
    // Curly hair: lots of little curls.
    c.fillStyle = '#7a4a22';
    const curls = back
      ? [[-7, -40], [-3, -44], [2, -44], [6, -40], [-8, -35], [7, -35], [-4, -38], [3, -38], [0, -41], [-6, -31], [5, -31], [0, -34]]
      : [[-7, -40], [-3, -45], [2, -45], [6.5, -42], [-8, -36], [-7.5, -32], [-1, -43], [4, -44], [-5, -43]];
    for (const [x, y] of curls) ellipse(c, x, y, 3.4, 3.2, '#7a4a22');
    for (const [x, y] of curls.slice(0, 5)) ellipse(c, x - 0.8, y - 0.8, 1.2, 1.1, '#9a6434');
  } else {
    // Straight black hair.
    c.fillStyle = '#16141a';
    c.beginPath();
    c.ellipse(0, -39, 9.2, 8, 0, Math.PI, 0);
    c.fill();
    if (back) c.fillRect(-9, -40, 18, 10);
    else {
      c.fillRect(-9.2, -41, 4.2, 10); // hair down the back of the head
      c.fillRect(-7, -43, 15, 2.6); // straight bangs
    }
  }
  if (!back) {
    // Face
    c.fillStyle = '#2a1a10';
    c.fillRect(1.2, -37, 2, 2.4);
    c.fillRect(5.2, -37, 2, 2.4);
    c.fillStyle = '#c0605a';
    c.fillRect(3, -32.5, 3, 1.2);
    if (!owen) {
      // Black glasses.
      c.fillStyle = 'rgba(190,230,255,.35)';
      c.fillRect(-0.4, -37.9, 4.6, 3.8);
      c.fillRect(5, -37.9, 4.2, 3.8);
      c.strokeStyle = '#0d0d10';
      c.lineWidth = 1;
      c.strokeRect(-0.4, -37.9, 4.6, 3.8);
      c.strokeRect(5, -37.9, 4.2, 3.8);
      c.beginPath();
      c.moveTo(-0.2, -36.6);
      c.lineTo(-5.5, -37.4);
      c.stroke();
    }
  }
  c.restore();
  // Wand arm, pointing where you aim (drawn without the flip so angles are true).
  c.save();
  if (l.down) {
    c.restore();
    return;
  }
  c.scale(1, tall);
  const ang = Math.atan2(l.sdy, l.sdx);
  const swingA = l.atk > 0
    ? l.weapon === 'scythes' ? (1 - l.atk / 0.3) * Math.PI * 2 : l.weapon === 'sword' ? (1 - l.atk / 0.3) * 2.2 - 1.1 : Math.sin((1 - l.atk / 0.22) * Math.PI) * 1.4 - 0.7
    : 0;
  const shoulderX = 6 * flip;
  c.translate(shoulderX, -24);
  c.rotate(ang + swingA);
  c.fillStyle = skin;
  c.fillRect(0, -1.8, 8, 3.6);
  if (l.weapon === 'sword') {
    // Remy's magical sword: a long glowing blade with a gold guard.
    c.fillStyle = '#ffd23f';
    c.fillRect(7, -5, 3, 10);
    c.fillStyle = '#5a3a1a';
    c.fillRect(3, -1.5, 4, 3);
    c.beginPath();
    c.moveTo(10, -2.6);
    c.lineTo(32, -1.4);
    c.lineTo(36, 0);
    c.lineTo(32, 1.4);
    c.lineTo(10, 2.6);
    c.closePath();
    c.fillStyle = '#dff6ff';
    c.fill();
    c.fillStyle = 'rgba(120,220,255,.55)';
    c.fillRect(11, -0.7, 21, 1.4);
    if (l.atk > 0) {
      c.strokeStyle = 'rgba(150,235,255,.75)';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(0, 0, 34, -1.1, 1.1);
      c.stroke();
    }
    c.restore();
    c.restore();
    return;
  }
  if (l.weapon === 'scythes') {
    // Owen's magical scythes: a handle with a glowing moon blade (and a second one when he spins).
    const scythe = (rot: number) => {
      c.save();
      c.rotate(rot);
      c.strokeStyle = '#3a2a4a';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(6, 0);
      c.lineTo(24, 0);
      c.stroke();
      c.beginPath();
      c.moveTo(24, 0);
      c.quadraticCurveTo(26, -14, 12, -16);
      c.quadraticCurveTo(20, -9, 21, 0);
      c.closePath();
      c.fillStyle = '#bff4ff';
      c.fill();
      c.strokeStyle = 'rgba(120,230,255,.8)';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    };
    scythe(0);
    if (l.atk > 0) {
      scythe(Math.PI);
      c.strokeStyle = 'rgba(160,240,255,.7)';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(0, 0, 26, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
    c.restore();
    return;
  }
  c.strokeStyle = '#7a4a22';
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(7, 0);
  c.lineTo(20, 0);
  c.stroke();
  star(c, 21, 0, 4, l.wandTip);
  if (l.atk > 0) {
    c.strokeStyle = 'rgba(255,240,160,.7)';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, 22, -0.8, 0.8);
    c.stroke();
  }
  c.restore();
  c.restore();
}

// ---------- the Booty Man ----------
export interface BootyLook {
  flip: number; // 1 faces right on screen, -1 left
  walk: number;
  moving: boolean;
  kick: number; // 0..1 while kicking
  glow: boolean; // the magic sock glows while your ultimate is on
  booted: boolean; // wearing his magical boot again (after the Dark Wizard gives it back)
  t: number;
}

/** A round, jolly old adventurer with a white beard and an explorer hat. One foot has only a stripy sock,
 *  because the Dark Wizard took his magical boot. Feet at (0,0), same scale as drawHero. */
export function drawBootyMan(c: Ctx, l: BootyLook) {
  ellipse(c, 0, 0, 13, 5, 'rgba(0,0,0,.25)');
  c.save();
  c.scale(l.flip, 1);
  const swing = l.moving ? Math.sin(l.walk) * 3 : 0;
  const bob = l.moving ? Math.abs(Math.sin(l.walk)) * 1.2 : 0;
  // Back leg: a plain brown boot.
  c.save();
  c.translate(-swing * 0.4, 0);
  c.fillStyle = '#6b4a2e';
  c.fillRect(-6, -16, 5, 14);
  rrect(c, -7.5, -4, 8, 4.5, 2);
  c.fillStyle = '#3a2414';
  c.fill();
  c.restore();
  // Front leg: the sock foot (or the magical boot), swung up when kicking.
  c.save();
  c.translate(2.5 + swing * 0.4, -15);
  c.rotate(-l.kick * 1.3);
  c.fillStyle = '#6b4a2e';
  c.fillRect(-2.5, 0, 5, 9);
  if (l.glow || l.booted) {
    const g = c.createRadialGradient(1, 12, 0, 1, 12, 13);
    g.addColorStop(0, `rgba(255,226,90,${l.glow ? 0.75 : 0.45})`);
    g.addColorStop(1, 'rgba(255,226,90,0)');
    c.fillStyle = g;
    c.fillRect(-13, -1, 28, 26);
  }
  if (l.booted) {
    // The magical boot: shiny red with a gold cuff and a star buckle.
    rrect(c, -4, 6, 8, 9, 2);
    c.fillStyle = '#c8282e';
    c.fill();
    rrect(c, -4.5, 12, 12.5, 5, 2.5);
    c.fill();
    c.fillStyle = '#ffd23f';
    c.fillRect(-4.5, 5, 9, 3);
    star(c, 0, 10.5, 2.4, '#ffe680');
    c.fillStyle = 'rgba(255,255,255,.45)';
    c.fillRect(-2.5, 8, 1.4, 5);
  } else {
    // Stripy sock.
    rrect(c, -3, 7, 6, 8, 1.5);
    c.fillStyle = l.glow ? '#fff2a8' : '#f4efe6';
    c.fill();
    c.fillStyle = l.glow ? '#ffb020' : '#d8333a';
    c.fillRect(-3, 8.5, 6, 1.6);
    c.fillRect(-3, 11.5, 6, 1.6);
    rrect(c, -3, 13, 9, 3.6, 1.8);
    c.fillStyle = l.glow ? '#fff2a8' : '#f4efe6';
    c.fill();
    c.fillStyle = l.glow ? '#ffb020' : '#d8333a';
    c.fillRect(3.5, 13, 2.5, 3.6);
  }
  c.restore();
  c.translate(0, -bob);
  // Round belly in a green coat.
  ellipse(c, 0, -26, 12, 12.5, '#2f7a4a');
  ellipse(c, 2, -24, 8, 9, '#3b8f58');
  c.fillStyle = '#5a3a1e';
  c.fillRect(-11.5, -20, 23, 3.6);
  c.fillStyle = '#ffd23f';
  c.fillRect(-2, -20.5, 4.5, 4.6);
  ellipse(c, 3, -29, 1.3, 1.3, '#ffd23f');
  ellipse(c, 3, -33.5, 1.3, 1.3, '#ffd23f');
  // Arms, waving a little.
  const skin = '#f1c9a0';
  c.fillStyle = '#2f7a4a';
  c.save();
  c.translate(-10, -32);
  c.rotate(0.35 + (l.moving ? Math.sin(l.walk) * 0.3 : 0) + l.kick * 0.6);
  c.fillRect(-2, 0, 4.5, 10);
  ellipse(c, 0.2, 11, 2.6, 2.6, skin);
  c.restore();
  c.save();
  c.translate(10, -32);
  c.rotate(-0.35 - (l.moving ? Math.sin(l.walk) * 0.3 : 0) - l.kick * 0.9);
  c.fillStyle = '#2f7a4a';
  c.fillRect(-2.5, 0, 4.5, 10);
  ellipse(c, -0.2, 11, 2.6, 2.6, skin);
  c.restore();
  // Head with a big white beard.
  ellipse(c, 0, -43, 8.5, 8.5, skin);
  ellipse(c, 0, -36.5, 9.5, 7.5, '#f4f4f4');
  ellipse(c, -4, -34, 5, 5, '#ffffff');
  ellipse(c, 4, -34, 5, 5, '#ffffff');
  ellipse(c, 0, -31, 4.5, 4, '#f4f4f4');
  ellipse(c, -2.6, -39.6, 4, 1.8, '#e8e8e8'); // mustache
  ellipse(c, 2.6, -39.6, 4, 1.8, '#e8e8e8');
  ellipse(c, 3.5, -41.8, 2.4, 2, '#e8806a'); // nose
  c.fillStyle = '#2a1a10';
  c.fillRect(1.2, -46, 2, 2.4);
  c.fillRect(5.2, -46, 2, 2.4);
  c.fillStyle = '#ffffff';
  c.fillRect(0.6, -48.6, 3.2, 1.2); // bushy eyebrows
  c.fillRect(4.6, -48.6, 3.2, 1.2);
  // Explorer hat with a feather.
  ellipse(c, 0, -50, 13, 3.6, '#8a5a2c');
  rrect(c, -7.5, -60, 15, 10, 4);
  c.fillStyle = '#9c6a36';
  c.fill();
  c.fillStyle = '#d8333a';
  c.fillRect(-7.5, -53.5, 15, 2.6);
  c.strokeStyle = '#ffd23f';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(-5, -53);
  c.quadraticCurveTo(-12, -64 + Math.sin(l.t * 3) * 1.5, -9, -70);
  c.stroke();
  c.restore();
}

// ---------- enemies ----------
export function drawEnemy(c: Ctx, def: EnemyDef, t: number, flash: boolean, flip: number) {
  const r = def.size * 40;
  const col = flash ? '#ffffff' : def.color;
  const col2 = flash ? '#ffffff' : def.color2;
  const fly = def.behavior === 'swoop' || def.shape === 'wisp';
  const lift = fly ? 14 + Math.sin(t * 6) * 3 : 0;
  ellipse(c, 0, 0, r * 0.9, r * 0.38, 'rgba(0,0,0,.25)');
  c.save();
  c.translate(0, -lift);
  c.scale(flip, 1);
  const eyes = (y: number, gap = r * 0.3, sz = r * 0.13, mean = true) => {
    ellipse(c, -gap, y, sz * 1.4, sz * 1.5, '#fff');
    ellipse(c, gap, y, sz * 1.4, sz * 1.5, '#fff');
    ellipse(c, -gap + sz * 0.4, y + sz * 0.2, sz * 0.8, sz * 0.9, '#1a1020');
    ellipse(c, gap + sz * 0.4, y + sz * 0.2, sz * 0.8, sz * 0.9, '#1a1020');
    if (mean) {
      c.strokeStyle = '#1a1020';
      c.lineWidth = Math.max(1, r * 0.08);
      c.beginPath();
      c.moveTo(-gap - sz * 1.5, y - sz * 2.2);
      c.lineTo(-gap + sz * 1.2, y - sz * 1.3);
      c.moveTo(gap + sz * 1.5, y - sz * 2.2);
      c.lineTo(gap - sz * 1.2, y - sz * 1.3);
      c.stroke();
    }
  };
  switch (def.shape) {
    case 'slime': {
      const sq = 1 + Math.sin(t * 8) * 0.08;
      c.beginPath();
      c.ellipse(0, -r * 0.55 / sq, r * sq, r * 0.75 / sq, 0, Math.PI, 0);
      c.lineTo(r * sq, -r * 0.1);
      c.quadraticCurveTo(0, r * 0.15, -r * sq, -r * 0.1);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      ellipse(c, -r * 0.35, -r * 0.85, r * 0.2, r * 0.12, 'rgba(255,255,255,.5)');
      if (def.id === 'magma') ellipse(c, r * 0.3, -r * 0.3, r * 0.18, r * 0.1, col2);
      eyes(-r * 0.55);
      break;
    }
    case 'shroom': {
      c.fillStyle = col2;
      rrect(c, -r * 0.45, -r * 1.0, r * 0.9, r, r * 0.2);
      c.fill();
      c.beginPath();
      c.ellipse(0, -r * 1.0, r * 1.05, r * 0.75, 0, Math.PI, 0);
      c.fillStyle = col;
      c.fill();
      for (const [x, y] of [[-0.5, -1.3], [0.3, -1.5], [0.6, -1.15]]) ellipse(c, x * r, y * r, r * 0.15, r * 0.11, '#fff8ee');
      eyes(-r * 0.6, r * 0.22, r * 0.1);
      break;
    }
    case 'bat': {
      const flap = Math.sin(t * 18) * 0.6;
      c.fillStyle = col;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, -r * 0.6);
        c.lineTo(s * r * 1.6, -r * (1.1 + flap));
        c.lineTo(s * r * 1.1, -r * 0.5);
        c.lineTo(s * r * 1.5, -r * (0.2 + flap * 0.5));
        c.closePath();
        c.fill();
      }
      ellipse(c, 0, -r * 0.6, r * 0.55, r * 0.55, col);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-r * 0.4, -r * 0.9);
      c.lineTo(-r * 0.25, -r * 1.35);
      c.lineTo(-r * 0.05, -r * 1.0);
      c.moveTo(r * 0.4, -r * 0.9);
      c.lineTo(r * 0.25, -r * 1.35);
      c.lineTo(r * 0.05, -r * 1.0);
      c.fill();
      ellipse(c, -r * 0.18, -r * 0.65, r * 0.1, r * 0.1, col2);
      ellipse(c, r * 0.18, -r * 0.65, r * 0.1, r * 0.1, col2);
      break;
    }
    case 'goblin': {
      const sw = Math.sin(t * 9) * 2;
      c.fillStyle = col2;
      c.fillRect(-r * 0.4 + sw, -r * 0.5, r * 0.3, r * 0.5);
      c.fillRect(r * 0.1 - sw, -r * 0.5, r * 0.3, r * 0.5);
      rrect(c, -r * 0.55, -r * 1.2, r * 1.1, r * 0.8, r * 0.2);
      c.fillStyle = '#8a5a2b';
      c.fill();
      ellipse(c, 0, -r * 1.55, r * 0.6, r * 0.55, col);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-r * 0.5, -r * 1.65);
      c.lineTo(-r * 1.1, -r * 1.9);
      c.lineTo(-r * 0.45, -r * 1.4);
      c.moveTo(r * 0.5, -r * 1.65);
      c.lineTo(r * 1.1, -r * 1.9);
      c.lineTo(r * 0.45, -r * 1.4);
      c.fill();
      eyes(-r * 1.6, r * 0.22, r * 0.1);
      c.strokeStyle = '#a07040';
      c.lineWidth = r * 0.15;
      c.beginPath();
      c.moveTo(r * 0.6, -r * 0.9);
      c.lineTo(r * 1.1, -r * 1.5);
      c.stroke();
      break;
    }
    case 'crab': {
      const sw = Math.sin(t * 14) * r * 0.1;
      c.strokeStyle = col;
      c.lineWidth = r * 0.12;
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
        c.beginPath();
        c.moveTo(s * r * 0.4, -r * 0.4);
        c.lineTo(s * r * (0.9 + k * 0.1), -r * 0.1 + k * r * 0.1 + (k % 2 ? sw : -sw));
        c.stroke();
      }
      ellipse(c, 0, -r * 0.55, r * 0.8, r * 0.5, col);
      for (const s of [-1, 1]) {
        ellipse(c, s * r * 1.0, -r * 0.95, r * 0.32, r * 0.25, col);
        c.fillStyle = col2;
        c.fillRect(s * r * 1.0 - r * 0.04, -r * 1.2, r * 0.08, r * 0.25);
      }
      eyes(-r * 0.85, r * 0.25, r * 0.1);
      break;
    }
    case 'cactus': {
      c.fillStyle = col;
      rrect(c, -r * 0.35, -r * 1.7, r * 0.7, r * 1.7, r * 0.35);
      c.fill();
      rrect(c, -r * 0.95, -r * 1.25, r * 0.35, r * 0.7, r * 0.18);
      c.fill();
      rrect(c, r * 0.6, -r * 1.45, r * 0.35, r * 0.7, r * 0.18);
      c.fill();
      c.fillRect(-r * 0.7, -r * 0.75, r * 0.4, r * 0.2);
      c.fillRect(r * 0.3, -r * 0.95, r * 0.4, r * 0.2);
      ellipse(c, 0, -r * 1.75, r * 0.22, r * 0.16, col2);
      eyes(-r * 1.2, r * 0.17, r * 0.08);
      break;
    }
    case 'bunny': {
      const hop = Math.abs(Math.sin(t * 6)) * r * 0.2;
      c.translate(0, -hop);
      ellipse(c, 0, -r * 0.55, r * 0.75, r * 0.6, col);
      ellipse(c, -r * 0.3, -r * 1.35, r * 0.17, r * 0.5, col);
      ellipse(c, r * 0.3, -r * 1.35, r * 0.17, r * 0.5, col);
      ellipse(c, -r * 0.3, -r * 1.35, r * 0.08, r * 0.35, col2);
      ellipse(c, r * 0.3, -r * 1.35, r * 0.08, r * 0.35, col2);
      c.strokeStyle = '#9ab0c8';
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(0, -r * 0.55, r * 0.75, r * 0.6, 0, 0, Math.PI * 2);
      c.stroke();
      eyes(-r * 0.7, r * 0.24, r * 0.1);
      break;
    }
    case 'wisp': {
      const g = c.createRadialGradient(0, -r * 0.6, 0, 0, -r * 0.6, r * 1.2);
      g.addColorStop(0, col2);
      g.addColorStop(0.5, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, -r * 0.6, r * 1.2, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(-r * 0.5, -r * 0.5);
      c.quadraticCurveTo(-r * 0.2, r * 0.4 + Math.sin(t * 7) * r * 0.2, r * 0.2, r * 0.2);
      c.quadraticCurveTo(r * 0.3, -r * 0.2, r * 0.5, -r * 0.5);
      c.fillStyle = col;
      c.fill();
      ellipse(c, 0, -r * 0.7, r * 0.55, r * 0.55, col);
      eyes(-r * 0.75, r * 0.2, r * 0.09);
      break;
    }
    case 'imp': {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-r * 0.7, -r * 1.6);
      c.lineTo(-r * 0.4, -r * 2.2);
      c.lineTo(-r * 0.2, -r * 1.7);
      c.moveTo(r * 0.7, -r * 1.6);
      c.lineTo(r * 0.4, -r * 2.2);
      c.lineTo(r * 0.2, -r * 1.7);
      c.fill();
      ellipse(c, 0, -r * 0.9, r * 0.75, r * 0.85, col);
      ellipse(c, 0, -r * 0.6, r * 0.45, r * 0.4, col2);
      const fl = Math.sin(t * 20) * r * 0.1;
      star(c, 0, -r * 2.0 + fl, r * 0.3, '#ffe066');
      eyes(-r * 1.15, r * 0.25, r * 0.1);
      break;
    }
    case 'shade': {
      c.globalAlpha = 0.9;
      c.beginPath();
      c.moveTo(-r * 0.8, 0);
      for (let i = 0; i <= 6; i++) c.lineTo(-r * 0.8 + (i * r * 1.6) / 6, -((i % 2) * r * 0.25) + Math.sin(t * 6 + i) * r * 0.05);
      c.lineTo(r * 0.7, -r * 1.2);
      c.quadraticCurveTo(0, -r * 2.3, -r * 0.7, -r * 1.2);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      c.globalAlpha = 1;
      ellipse(c, -r * 0.25, -r * 1.3, r * 0.14, r * 0.1, col2);
      ellipse(c, r * 0.25, -r * 1.3, r * 0.14, r * 0.1, col2);
      break;
    }
  }
  c.restore();
}

// ---------- bosses ----------
export function drawBoss(c: Ctx, kind: string, t: number, flash: boolean, flip: number, act = '') {
  const white = (col: string) => (flash ? '#ffffff' : col);
  ellipse(c, 0, 0, 34, 13, 'rgba(0,0,0,.28)');
  c.save();
  c.scale(flip, 1);
  const eye = (x: number, y: number, r: number, col = '#fff', pupil = '#1a1020') => {
    ellipse(c, x, y, r, r * 1.1, col);
    ellipse(c, x + r * 0.3, y + r * 0.2, r * 0.55, r * 0.6, pupil);
  };
  if (kind === 'troll') {
    const bob = Math.sin(t * 4) * 2;
    const stun = act === 'stun';
    c.fillStyle = white('#6a5a48');
    c.fillRect(-18, -22, 12, 22);
    c.fillRect(6, -22, 12, 22);
    rrect(c, -26, -70 + bob, 52, 52, 18);
    c.fillStyle = white('#7f9a6a');
    c.fill();
    c.fillStyle = white('#8a6a3a');
    c.fillRect(-26, -32 + bob, 52, 12);
    ellipse(c, 0, -80 + bob, 20, 18, white('#8faa78'));
    ellipse(c, 0, -72 + bob, 9, 6, white('#6f8a5a'));
    if (stun) {
      for (let i = 0; i < 3; i++) star(c, Math.cos(t * 5 + i * 2.1) * 18, -104 + Math.sin(t * 5 + i * 2.1) * 4, 4, '#ffe066');
      c.strokeStyle = '#1a1020';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(-10, -88); c.lineTo(-4, -82); c.moveTo(-4, -88); c.lineTo(-10, -82);
      c.moveTo(4, -88); c.lineTo(10, -82); c.moveTo(10, -88); c.lineTo(4, -82);
      c.stroke();
    } else {
      eye(-7, -85 + bob, 4);
      eye(7, -85 + bob, 4);
    }
    c.fillStyle = '#fff';
    c.fillRect(-8, -68 + bob, 4, 5);
    c.fillRect(4, -68 + bob, 4, 5);
    // Club
    c.save();
    c.translate(26, -50 + bob);
    c.rotate(act === 'slamWind' ? -1.2 : 0.5 + Math.sin(t * 3) * 0.1);
    c.fillStyle = white('#8a5a2b');
    rrect(c, -4, -4, 10, 44, 4);
    c.fill();
    ellipse(c, 1, 40, 11, 13, white('#9a6a3a'));
    c.restore();
  } else if (kind === 'crab') {
    const sw = Math.sin(t * 12) * 3;
    c.strokeStyle = white('#c24a2a');
    c.lineWidth = 5;
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      c.beginPath();
      c.moveTo(s * 20, -20);
      c.lineTo(s * (40 + k * 4), -6 + k * 6 + (k % 2 ? sw : -sw));
      c.stroke();
    }
    ellipse(c, 0, -30, 40, 24, white('#e2583a'));
    ellipse(c, 0, -36, 30, 12, white('#f07a52'));
    // Crown
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.moveTo(-12, -52); c.lineTo(-12, -64); c.lineTo(-6, -57); c.lineTo(0, -66); c.lineTo(6, -57); c.lineTo(12, -64); c.lineTo(12, -52);
    c.fill();
    for (const s of [-1, 1]) {
      const open = act === 'pinchWind' || act === 'pinch' ? 0.5 : 0.15 + Math.sin(t * 5) * 0.1;
      c.save();
      c.translate(s * 46, -46);
      ellipse(c, 0, 0, 16, 12, white('#e2583a'));
      c.fillStyle = white('#c24a2a');
      c.beginPath();
      c.moveTo(s * 4, -2);
      c.lineTo(s * 22, -10 - open * 18);
      c.lineTo(s * 18, 0);
      c.fill();
      c.restore();
    }
    c.fillStyle = white('#e2583a');
    c.fillRect(-12, -58, 4, 10);
    c.fillRect(8, -58, 4, 10);
    eye(-10, -60, 5);
    eye(10, -60, 5);
  } else if (kind === 'golem') {
    const bob = Math.sin(t * 2.5) * 2;
    const ice = white('#bfe6ff');
    const ice2 = white('#8cc8f0');
    c.fillStyle = ice2;
    c.fillRect(-22, -26, 16, 26);
    c.fillRect(6, -26, 16, 26);
    c.fillStyle = ice;
    c.fillRect(-30, -74 + bob, 60, 50);
    c.fillStyle = ice2;
    c.fillRect(-30, -40 + bob, 60, 6);
    c.fillStyle = ice;
    c.fillRect(-46, -70 + bob, 16, 40);
    c.fillRect(30, -70 + bob, 16, 40);
    c.fillRect(-18, -100 + bob, 36, 28);
    c.fillStyle = 'rgba(255,255,255,.6)';
    c.fillRect(-26, -70 + bob, 8, 20);
    eye(-8, -88 + bob, 4.5, '#2a6aaa', '#e8fbff');
    eye(8, -88 + bob, 4.5, '#2a6aaa', '#e8fbff');
    c.fillStyle = '#2a6aaa';
    c.fillRect(-8, -79 + bob, 16, 3);
    // Snowball in hand
    ellipse(c, 38, -28 + bob, 9, 9, '#ffffff');
  } else if (kind === 'drake') {
    const fl = 26 + Math.sin(t * 3) * 6;
    c.translate(0, -fl);
    const flap = Math.sin(t * 10) * 14;
    c.fillStyle = white('#c2401a');
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 10, -40);
      c.lineTo(s * 60, -66 - flap);
      c.lineTo(s * 50, -40 - flap * 0.4);
      c.lineTo(s * 56, -24 - flap * 0.2);
      c.lineTo(s * 14, -26);
      c.closePath();
      c.fill();
    }
    c.strokeStyle = white('#e8602a');
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(-14, -26);
    c.quadraticCurveTo(-40, -10, -50, -24);
    c.stroke();
    ellipse(c, 0, -34, 22, 16, white('#e8602a'));
    ellipse(c, 0, -28, 14, 9, white('#ffd27a'));
    ellipse(c, 16, -56, 14, 12, white('#e8602a'));
    ellipse(c, 27, -52, 9, 6, white('#e8602a'));
    c.fillStyle = '#ffe9c0';
    c.beginPath();
    c.moveTo(8, -66); c.lineTo(4, -78); c.lineTo(13, -67);
    c.moveTo(18, -67); c.lineTo(18, -80); c.lineTo(23, -66);
    c.fill();
    eye(18, -59, 3.5, '#ffe066');
    if (act === 'breathWind') star(c, 34, -52, 4 + Math.sin(t * 30) * 2, '#ffd23f');
  } else if (kind === 'mech') {
    // The Dark Mech: the Dark Wizard in a big purple metal suit with rocket boots, cannon arms and a glass dome.
    const bob = Math.sin(t * 3) * 2;
    c.translate(0, -10 + bob);
    for (const s of [-1, 1]) {
      // Rocket flames.
      const fl = 10 + Math.sin(t * 40 + s) * 4;
      c.fillStyle = '#ffb03a';
      c.beginPath();
      c.moveTo(s * 14 - 6, 4);
      c.lineTo(s * 14, 4 + fl);
      c.lineTo(s * 14 + 6, 4);
      c.fill();
      c.fillStyle = '#fff2a0';
      c.beginPath();
      c.moveTo(s * 14 - 3, 4);
      c.lineTo(s * 14, 4 + fl * 0.6);
      c.lineTo(s * 14 + 3, 4);
      c.fill();
      // Legs and boots.
      c.fillStyle = white('#4a4060');
      c.fillRect(s * 14 - 6, -26, 12, 26);
      rrect(c, s * 14 - 9, -6, 18, 10, 3);
      c.fillStyle = white('#2a2438');
      c.fill();
      // Cannon arms.
      rrect(c, s * 30 - 7, -64, 14, 34, 5);
      c.fillStyle = white('#5a4a7a');
      c.fill();
      ellipse(c, s * 30, -28, 7, 4, '#1a1428');
      ellipse(c, s * 30, -28, 3.5, 2, act === 'volley' ? '#ff7a1a' : '#c27aff');
    }
    // Body.
    rrect(c, -24, -70, 48, 46, 10);
    c.fillStyle = white('#6a4aa8');
    c.fill();
    rrect(c, -16, -62, 32, 22, 6);
    c.fillStyle = white('#3a2468');
    c.fill();
    star(c, 0, -51, 7, '#c27aff');
    c.fillStyle = white('#8a7ab0');
    for (const x of [-20, 16]) c.fillRect(x, -68, 4, 4);
    // Glass dome with the wizard inside.
    ellipse(c, 0, -84, 18, 17, 'rgba(180,220,255,.35)');
    ellipse(c, 0, -82, 8, 8, white('#e8c0a0'));
    c.beginPath();
    c.moveTo(-8, -80);
    c.quadraticCurveTo(0, -66, 8, -80);
    c.fillStyle = white('#cfcfd8');
    c.fill();
    eye(-3, -84, 1.9, '#ff3a5a', '#2a0010');
    eye(3, -84, 1.9, '#ff3a5a', '#2a0010');
    c.beginPath();
    c.moveTo(-11, -87);
    c.lineTo(11, -87);
    c.lineTo(3, -101);
    c.lineTo(-4, -95);
    c.closePath();
    c.fillStyle = white('#2a1650');
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.7)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, -84, 18, Math.PI * 1.1, Math.PI * 1.45);
    c.stroke();
  } else if (kind === 'wizard') {
    const bob = Math.sin(t * 2) * 3;
    c.translate(0, -8 + bob);
    // Robe
    c.beginPath();
    c.moveTo(-24, 0);
    c.lineTo(-14, -58);
    c.lineTo(14, -58);
    c.lineTo(24, 0);
    c.closePath();
    c.fillStyle = white('#3a2468');
    c.fill();
    c.fillStyle = white('#5a3a9a');
    c.fillRect(-3, -56, 6, 56);
    for (const [x, y] of [[-12, -20], [10, -36], [-8, -44], [12, -12]]) star(c, x, y, 3, '#c9a8ff');
    // Head and beard
    ellipse(c, 0, -66, 10, 10, white('#e8c0a0'));
    c.beginPath();
    c.moveTo(-10, -64);
    c.quadraticCurveTo(0, -30, 10, -64);
    c.fillStyle = white('#cfcfd8');
    c.fill();
    eye(-4, -69, 2.4, '#ff3a5a', '#2a0010');
    eye(4, -69, 2.4, '#ff3a5a', '#2a0010');
    // Hat
    c.beginPath();
    c.moveTo(-18, -72);
    c.lineTo(18, -72);
    c.lineTo(4, -112);
    c.lineTo(-6, -100);
    c.closePath();
    c.fillStyle = white('#2a1650');
    c.fill();
    c.fillStyle = '#9a5aff';
    c.fillRect(-14, -78, 28, 4);
    // Staff
    c.strokeStyle = white('#4a2a1a');
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(24, 0);
    c.lineTo(30, -80);
    c.stroke();
    const g = c.createRadialGradient(30, -86, 0, 30, -86, 16);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, '#c27aff');
    g.addColorStop(1, 'rgba(154,90,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(30, -86, 16, 0, Math.PI * 2);
    c.fill();
  } else if (kind === 'mayor') {
    ellipse(c, 0, 0, 12, 5, 'rgba(0,0,0,.2)');
    c.fillStyle = '#2a2a3a';
    c.fillRect(-6, -14, 5, 14);
    c.fillRect(1, -14, 5, 14);
    rrect(c, -10, -36, 20, 24, 6);
    c.fillStyle = '#3a4a8a';
    c.fill();
    c.strokeStyle = '#e03a3a';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-9, -34);
    c.lineTo(9, -16);
    c.stroke();
    ellipse(c, 0, -44, 9, 9, '#f1c9a0');
    ellipse(c, -3, -40, 5, 2.2, '#dcdcdc');
    ellipse(c, 3, -40, 5, 2.2, '#dcdcdc');
    c.fillStyle = '#1a1a1a';
    c.fillRect(-2, -47, 1.8, 2);
    c.fillRect(2, -47, 1.8, 2);
    c.fillRect(-10, -52, 20, 3);
    c.fillRect(-7, -66, 14, 15);
  }
  c.restore();
}

// ---------- the Destruction Dozen ----------
/** One of the Destruction Dozen, feet at (0,0), about 70 px tall at zoom 1. */
export function drawBrute(c: Ctx, def: DozenDef, t: number, flash: boolean, flip: number, act: string) {
  const col = flash ? '#ffffff' : def.color;
  const col2 = flash ? '#ffffff' : def.color2;
  const dark = flash ? '#ffffff' : shade(def.color, -40);
  ellipse(c, 0, 0, 26, 10, 'rgba(0,0,0,.28)');
  c.save();
  c.scale(flip, 1);
  const wind = act.endsWith('Wind') ? Math.sin(t * 40) * 1.5 : 0;
  c.translate(wind, 0);
  const eyes = (x: number, y: number, gap: number, r: number) => {
    ellipse(c, x - gap, y, r, r * 0.8, '#fff');
    ellipse(c, x + gap, y, r, r * 0.8, '#fff');
    ellipse(c, x - gap + r * 0.3, y + r * 0.1, r * 0.5, r * 0.5, '#1a1020');
    ellipse(c, x + gap + r * 0.3, y + r * 0.1, r * 0.5, r * 0.5, '#1a1020');
    c.strokeStyle = '#1a1020';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x - gap - r, y - r - 1);
    c.lineTo(x - gap + r, y - r + 2);
    c.moveTo(x + gap + r, y - r - 1);
    c.lineTo(x + gap - r, y - r + 2);
    c.stroke();
  };
  const bob = Math.sin(t * 4) * 1.5;
  switch (def.look) {
    case 'brute': {
      c.fillStyle = dark;
      c.fillRect(-16, -18, 11, 18);
      c.fillRect(5, -18, 11, 18);
      ellipse(c, 0, -36 + bob, 26, 24, col);
      ellipse(c, 2, -30 + bob, 15, 14, col2);
      ellipse(c, -26, -26 + bob, 10, 10, dark);
      ellipse(c, 26, -26 + bob, 10, 10, dark);
      ellipse(c, 6, -58 + bob, 13, 11, col);
      eyes(9, -60 + bob, 5, 3.2);
      c.fillStyle = col2;
      c.beginPath();
      c.moveTo(-4, -64 + bob); c.lineTo(-10, -78 + bob); c.lineTo(0, -68 + bob);
      c.moveTo(14, -66 + bob); c.lineTo(20, -80 + bob); c.lineTo(18, -64 + bob);
      c.fill();
      c.fillStyle = '#fff';
      c.fillRect(3, -52 + bob, 3, 3);
      c.fillRect(10, -52 + bob, 3, 3);
      break;
    }
    case 'knight': {
      c.fillStyle = dark;
      c.fillRect(-11, -20, 8, 20);
      c.fillRect(3, -20, 8, 20);
      rrect(c, -16, -50 + bob, 32, 32, 6);
      c.fillStyle = col;
      c.fill();
      c.fillStyle = col2;
      c.fillRect(-16, -32 + bob, 32, 4);
      rrect(c, -12, -72 + bob, 24, 24, 8);
      c.fillStyle = col;
      c.fill();
      c.fillStyle = '#1a1020';
      c.fillRect(-8, -63 + bob, 18, 5);
      c.fillStyle = col2;
      c.fillRect(-6, -62 + bob, 5, 3);
      c.fillRect(3, -62 + bob, 5, 3);
      c.beginPath();
      c.moveTo(-2, -72 + bob); c.quadraticCurveTo(-14, -90 + bob, -18, -80 + bob); c.quadraticCurveTo(-10, -82 + bob, -2, -70 + bob);
      c.fill();
      // A big sword.
      c.fillStyle = '#5a3a1a';
      c.fillRect(18, -40 + bob, 4, 10);
      c.fillStyle = col2;
      c.fillRect(14, -42 + bob, 12, 3);
      c.fillStyle = '#e8eef8';
      c.fillRect(18.5, -78 + bob, 3, 36);
      break;
    }
    case 'robot': {
      c.fillStyle = dark;
      c.fillRect(-14, -16, 9, 16);
      c.fillRect(5, -16, 9, 16);
      rrect(c, -20, -52 + bob, 40, 38, 5);
      c.fillStyle = col;
      c.fill();
      rrect(c, -12, -44 + bob, 24, 16, 3);
      c.fillStyle = '#1a2030';
      c.fill();
      for (let i = 0; i < 4; i++) {
        c.fillStyle = Math.floor(t * 6 + i) % 4 === 0 ? col2 : '#3a5a7a';
        c.fillRect(-9 + i * 5, -38 + bob, 4, 4);
      }
      rrect(c, -14, -74 + bob, 28, 22, 4);
      c.fillStyle = col;
      c.fill();
      c.fillStyle = '#1a2030';
      c.fillRect(-10, -68 + bob, 20, 9);
      c.fillStyle = col2;
      c.fillRect(-7, -66 + bob, 5, 5);
      c.fillRect(3, -66 + bob, 5, 5);
      c.strokeStyle = dark;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -74 + bob);
      c.lineTo(0, -86 + bob);
      c.stroke();
      ellipse(c, 0, -88 + bob, 4, 4, col2);
      rrect(c, -30, -50 + bob, 10, 26, 4);
      c.fillStyle = dark;
      c.fill();
      rrect(c, 20, -50 + bob, 10, 26, 4);
      c.fill();
      break;
    }
    case 'beast': {
      c.fillStyle = dark;
      for (const x of [-22, -10, 6, 18]) c.fillRect(x, -14, 7, 14);
      ellipse(c, 0, -26 + bob, 30, 17, col);
      c.fillStyle = col2;
      for (let i = 0; i < 6; i++) {
        const x = -22 + i * 8;
        c.beginPath();
        c.moveTo(x - 4, -38 + bob);
        c.lineTo(x, -52 + bob - (i % 2) * 4);
        c.lineTo(x + 4, -38 + bob);
        c.fill();
      }
      ellipse(c, 26, -32 + bob, 14, 12, col);
      eyes(28, -36 + bob, 4.5, 2.8);
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(30, -24 + bob); c.lineTo(32, -18 + bob); c.lineTo(34, -24 + bob);
      c.moveTo(22, -24 + bob); c.lineTo(24, -18 + bob); c.lineTo(26, -24 + bob);
      c.fill();
      break;
    }
    case 'ghost': {
      const fl = Math.sin(t * 2.5) * 4 - 10;
      c.translate(0, fl);
      c.beginPath();
      c.moveTo(-24, -10);
      c.quadraticCurveTo(-28, -70, 0, -76);
      c.quadraticCurveTo(28, -70, 24, -10);
      for (let i = 0; i < 4; i++) {
        const x = 24 - i * 12;
        c.quadraticCurveTo(x - 3, -2 + Math.sin(t * 6 + i) * 3, x - 12, -10);
      }
      c.closePath();
      c.fillStyle = col;
      c.fill();
      ellipse(c, 0, -40, 16, 20, 'rgba(255,255,255,.12)');
      ellipse(c, -7, -50, 5, 6, col2);
      ellipse(c, 8, -50, 5, 6, col2);
      ellipse(c, 0, -34, 6, 4, '#1a1020');
      // A little crown.
      c.fillStyle = '#ffd23f';
      c.beginPath();
      c.moveTo(-10, -72); c.lineTo(-10, -84); c.lineTo(-5, -78); c.lineTo(0, -88); c.lineTo(5, -78); c.lineTo(10, -84); c.lineTo(10, -72);
      c.fill();
      break;
    }
    case 'bomb': {
      c.fillStyle = '#1a1a24';
      c.fillRect(-12, -10, 8, 10);
      c.fillRect(4, -10, 8, 10);
      ellipse(c, 0, -32 + bob, 24, 24, col);
      ellipse(c, -8, -42 + bob, 7, 6, 'rgba(255,255,255,.25)');
      eyes(4, -34 + bob, 6, 3.5);
      c.fillStyle = '#8a8a9a';
      c.fillRect(-5, -60 + bob, 10, 6);
      c.strokeStyle = '#c8a070';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(0, -60 + bob);
      c.quadraticCurveTo(8, -70 + bob, 4, -76 + bob);
      c.stroke();
      star(c, 4, -78 + bob, 5 + Math.sin(t * 30) * 2, col2);
      break;
    }
  }
  c.restore();
}

function drawWizardPixels(c: Ctx, w: Wizard, px: number, rank: number[]) {
  const total = WIZ_PIXELS.length;
  const gone = w.t > w.solid ? Math.floor(((w.t - w.solid) / w.fade) * total) : 0;
  const ox = -8 * px;
  const oy = -21 * px;
  for (let i = 0; i < total; i++) {
    if (rank[i] < gone) continue;
    const pix = WIZ_PIXELS[i];
    c.fillStyle = pix.c;
    c.fillRect(ox + pix.x * px, oy + pix.y * px, px + 0.5, px + 0.5);
  }
}

// ---------- decorations ----------
function drawDeco(c: Ctx, d: Deco, z: number, h: number, t: number) {
  c.save();
  c.scale(z, z);
  const v = 0.85 + h * 0.3;
  switch (d) {
    case 'boulder': {
      // A cracked boulder: bonk it to make a shortcut.
      ellipse(c, 0, 2, 30, 12, 'rgba(0,0,0,.25)');
      ellipse(c, 0, -12, 28, 20, '#9a8e7e');
      ellipse(c, -6, -18, 18, 12, '#b2a694');
      ellipse(c, 8, -8, 10, 7, '#867a6a');
      c.strokeStyle = '#3a3028';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-4, -30);
      c.lineTo(2, -20);
      c.lineTo(-3, -12);
      c.lineTo(4, -2);
      c.moveTo(2, -20);
      c.lineTo(12, -16);
      c.moveTo(-3, -12);
      c.lineTo(-14, -8);
      c.stroke();
      break;
    }
    case 'tree': {
      ellipse(c, 0, 0, 16, 7, 'rgba(0,0,0,.2)');
      c.fillStyle = '#7a4e2a';
      c.fillRect(-3.5, -22, 7, 22);
      ellipse(c, 0, -38 * v, 20 * v, 18 * v, '#3f8f3a');
      ellipse(c, -6, -44 * v, 12 * v, 10 * v, '#57a84a');
      if (h > 0.7) {
        ellipse(c, 7, -36 * v, 3, 3, '#e8403a');
        ellipse(c, -9, -30 * v, 3, 3, '#e8403a');
      }
      break;
    }
    case 'pine':
    case 'snowpine': {
      ellipse(c, 0, 0, 14, 6, 'rgba(0,0,0,.2)');
      c.fillStyle = '#6b4424';
      c.fillRect(-3, -14, 6, 14);
      const g = d === 'pine' ? '#2f6e3a' : '#3a6e5a';
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(-18 * v + i * 3, -12 - i * 16 * v);
        c.lineTo(0, -40 * v - i * 16 * v);
        c.lineTo(18 * v - i * 3, -12 - i * 16 * v);
        c.closePath();
        c.fillStyle = g;
        c.fill();
        if (d === 'snowpine') {
          c.beginPath();
          c.moveTo(-7 * v, -32 * v - i * 16 * v);
          c.lineTo(0, -40 * v - i * 16 * v);
          c.lineTo(7 * v, -32 * v - i * 16 * v);
          c.fillStyle = '#ffffff';
          c.fill();
        }
      }
      break;
    }
    case 'deadtree': {
      ellipse(c, 0, 0, 12, 5, 'rgba(0,0,0,.2)');
      c.strokeStyle = '#3a2a3a';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -34 * v);
      c.moveTo(0, -20 * v);
      c.lineTo(-12, -32 * v);
      c.moveTo(0, -26 * v);
      c.lineTo(10, -40 * v);
      c.stroke();
      break;
    }
    case 'mushroom': {
      ellipse(c, 0, 0, 14, 6, 'rgba(0,0,0,.2)');
      c.fillStyle = '#f2e6d0';
      rrect(c, -5, -28 * v, 10, 28 * v, 4);
      c.fill();
      c.beginPath();
      c.ellipse(0, -28 * v, 20 * v, 14 * v, 0, Math.PI, 0);
      c.fillStyle = h > 0.5 ? '#c84a9a' : '#4a7ae0';
      c.fill();
      ellipse(c, -8, -34 * v, 3, 2.5, '#fff');
      ellipse(c, 6, -38 * v, 3.5, 2.8, '#fff');
      break;
    }
    case 'cactus': {
      ellipse(c, 0, 0, 10, 4, 'rgba(0,0,0,.2)');
      c.fillStyle = '#4f9a4a';
      rrect(c, -5, -34 * v, 10, 34 * v, 5);
      c.fill();
      rrect(c, -14, -26 * v, 6, 14, 3);
      c.fill();
      c.fillRect(-10, -16 * v, 6, 4);
      rrect(c, 8, -30 * v, 6, 12, 3);
      c.fill();
      c.fillRect(4, -22 * v, 6, 4);
      break;
    }
    case 'rock':
    case 'icerock':
    case 'lavarock': {
      const col = d === 'rock' ? '#8d8a86' : d === 'icerock' ? '#a8d4f0' : '#3a2a28';
      const top = d === 'rock' ? '#a8a5a0' : d === 'icerock' ? '#d8f0ff' : '#5a3a34';
      ellipse(c, 0, 0, 14, 6, 'rgba(0,0,0,.2)');
      c.beginPath();
      c.moveTo(-14, 0);
      c.lineTo(-10, -12 * v);
      c.lineTo(2, -17 * v);
      c.lineTo(13, -9 * v);
      c.lineTo(14, 0);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      c.beginPath();
      c.moveTo(-10, -12 * v);
      c.lineTo(2, -17 * v);
      c.lineTo(13, -9 * v);
      c.lineTo(0, -8 * v);
      c.closePath();
      c.fillStyle = top;
      c.fill();
      if (d === 'lavarock') ellipse(c, 3, -6, 3, 1.5, '#ff7a1a');
      break;
    }
    case 'crystal': {
      ellipse(c, 0, 0, 10, 4, 'rgba(0,0,0,.2)');
      const glow = 0.6 + Math.sin(t * 2 + h * 9) * 0.3;
      c.fillStyle = `rgba(194,122,255,${glow})`;
      c.beginPath();
      c.moveTo(-8, 0); c.lineTo(-4, -26 * v); c.lineTo(2, -32 * v); c.lineTo(6, -20 * v); c.lineTo(8, 0);
      c.fill();
      c.fillStyle = `rgba(240,220,255,${glow})`;
      c.beginPath();
      c.moveTo(-4, -26 * v); c.lineTo(2, -32 * v); c.lineTo(1, -10);
      c.fill();
      break;
    }
    case 'lava': {
      // Flat-ish bubbling pool (drawn as a deco so it blocks).
      ellipse(c, 0, 0, 26, 12, '#2a1a18');
      ellipse(c, 0, 0, 22, 10, '#ff6a1a');
      ellipse(c, -4, -1, 14, 6, '#ffb03a');
      const b = (t * 1.5 + h * 5) % 1;
      ellipse(c, 6, -2 - b * 4, 3 * (1 - b), 2 * (1 - b), '#ffe066');
      break;
    }
    case 'flower': {
      const cols = ['#ff6a9a', '#ffe066', '#ffffff', '#8a7aff'];
      const col = cols[Math.floor(h * 4)];
      for (const [x, y] of [[-6, -2], [4, 2], [7, -4]]) {
        c.fillStyle = '#3a7a2a';
        c.fillRect(x - 0.5, y - 5, 1, 5);
        ellipse(c, x, y - 6, 2.6, 2.2, col);
      }
      break;
    }
    case 'grass': {
      c.strokeStyle = '#4a9a3a';
      c.lineWidth = 1.5;
      c.beginPath();
      for (const x of [-6, -2, 3, 7]) {
        c.moveTo(x, 2);
        c.lineTo(x + Math.sin(t * 2 + x) * 1.5, -6);
      }
      c.stroke();
      break;
    }
    case 'bones': {
      c.fillStyle = '#f0e8d8';
      c.fillRect(-8, -2, 16, 3);
      ellipse(c, -8, -0.5, 2.5, 2.5, '#f0e8d8');
      ellipse(c, 8, -0.5, 2.5, 2.5, '#f0e8d8');
      break;
    }
    case 'snowman': {
      ellipse(c, 0, 0, 12, 5, 'rgba(0,0,0,.15)');
      ellipse(c, 0, -10, 11, 10, '#fff');
      ellipse(c, 0, -27, 8, 8, '#fff');
      c.fillStyle = '#1a1a1a';
      c.fillRect(-3, -30, 2, 2);
      c.fillRect(2, -30, 2, 2);
      c.fillStyle = '#ff8a2a';
      c.fillRect(0, -27, 6, 2);
      break;
    }
    case 'house': {
      ellipse(c, 0, 4, 44, 18, 'rgba(0,0,0,.2)');
      // Iso box
      c.fillStyle = '#e8d2b0';
      c.beginPath();
      c.moveTo(-32, -4); c.lineTo(0, 12); c.lineTo(0, -24); c.lineTo(-32, -40); c.closePath();
      c.fill();
      c.fillStyle = '#d2b890';
      c.beginPath();
      c.moveTo(0, 12); c.lineTo(32, -4); c.lineTo(32, -40); c.lineTo(0, -24); c.closePath();
      c.fill();
      c.fillStyle = h > 0.5 ? '#c0443a' : '#3a6aa8';
      c.beginPath();
      c.moveTo(-36, -38); c.lineTo(0, -20); c.lineTo(0, -62); c.lineTo(-20, -72); c.closePath();
      c.fill();
      c.fillStyle = h > 0.5 ? '#a0342a' : '#2a5a98';
      c.beginPath();
      c.moveTo(0, -20); c.lineTo(36, -38); c.lineTo(20, -72); c.lineTo(0, -62); c.closePath();
      c.fill();
      c.fillStyle = '#6a4424';
      c.beginPath();
      c.moveTo(-20, -4); c.lineTo(-10, 1); c.lineTo(-10, -17); c.lineTo(-20, -22); c.closePath();
      c.fill();
      c.fillStyle = '#ffe9a0';
      c.fillRect(10, -24, 10, 9);
      break;
    }
    case 'well': {
      ellipse(c, 0, 0, 16, 7, 'rgba(0,0,0,.2)');
      ellipse(c, 0, -8, 15, 7, '#8d8a86');
      ellipse(c, 0, -10, 11, 5, '#2a4a7a');
      c.fillStyle = '#7a4e2a';
      c.fillRect(-13, -36, 3, 28);
      c.fillRect(10, -36, 3, 28);
      c.fillStyle = '#a0342a';
      c.beginPath();
      c.moveTo(-18, -34); c.lineTo(0, -46); c.lineTo(18, -34);
      c.fill();
      break;
    }
    case 'campfire': {
      ellipse(c, 0, 0, 12, 5, 'rgba(0,0,0,.2)');
      c.fillStyle = '#6a4424';
      c.fillRect(-9, -3, 18, 3);
      const f = Math.sin(t * 12) * 2;
      c.beginPath();
      c.moveTo(-7, -2);
      c.quadraticCurveTo(-2, -22 - f, 0, -26 - f);
      c.quadraticCurveTo(3, -14, 7, -2);
      c.fillStyle = '#ff7a1a';
      c.fill();
      c.beginPath();
      c.moveTo(-3, -2);
      c.quadraticCurveTo(0, -14 + f, 1, -16 + f);
      c.quadraticCurveTo(2, -8, 3, -2);
      c.fillStyle = '#ffe066';
      c.fill();
      break;
    }
    case 'sign': {
      c.fillStyle = '#7a4e2a';
      c.fillRect(-1.5, -26, 3, 26);
      c.fillStyle = '#c99a5a';
      rrect(c, -14, -34, 28, 12, 2);
      c.fill();
      c.fillStyle = '#5a3a1a';
      c.fillRect(-10, -30, 20, 1.5);
      c.fillRect(-10, -26.5, 14, 1.5);
      break;
    }
    case 'tower': {
      ellipse(c, 0, 0, 60, 24, 'rgba(0,0,0,.3)');
      c.fillStyle = '#2a2240';
      c.fillRect(-36, -220, 72, 220);
      c.fillStyle = '#3a3058';
      c.fillRect(-36, -220, 30, 220);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = (Math.floor(t * 2) + i) % 3 === 0 ? '#c27aff' : '#ffe066';
        c.fillRect(-8 + (i % 2) * 14, -200 + i * 30, 6, 10);
      }
      c.fillStyle = '#1a1430';
      c.beginPath();
      c.moveTo(-46, -220); c.lineTo(0, -300); c.lineTo(46, -220);
      c.fill();
      star(c, 0, -306, 8, '#c27aff');
      break;
    }
  }
  c.restore();
}

// ---------- the view ----------
export interface View {
  w: number;
  h: number;
  z: number;
  camX: number;
  camP: number;
}

export class Renderer {
  view: View = { w: 800, h: 600, z: 1, camX: 0, camP: 0 };
  private ranks = new Map<number, number[]>();
  constructor(private c: Ctx) {}

  toScreen(x: number, p: number) {
    const v = this.view;
    return {
      sx: v.w / 2 + ((x - v.camX) + (p - v.camP)) * (TW / 2) * v.z,
      sy: v.h / 2 + ((x - v.camX) - (p - v.camP)) * (TH / 2) * v.z,
    };
  }
  /** Screen pixel to world (on the ground). */
  toWorld(sx: number, sy: number) {
    const v = this.view;
    const a = (sx - v.w / 2) / ((TW / 2) * v.z);
    const b = (sy - v.h / 2) / ((TH / 2) * v.z);
    return { x: v.camX + (a + b) / 2, p: v.camP + (a - b) / 2 };
  }
  /** World direction to screen direction. */
  dirToScreen(fx: number, fp: number) {
    return { x: fx + fp, y: (fx - fp) * 0.5 };
  }

  resize(w: number, h: number) {
    this.view.w = w;
    this.view.h = h;
    this.view.z = Math.max(0.6, Math.min(1.5, Math.min(w / 1100, h / 640)));
  }

  follow(g: Game, dt: number, snap = false) {
    const c = g.center();
    const k = snap ? 1 : Math.min(1, dt * 5);
    this.view.camX += (c.x - this.view.camX) * k;
    this.view.camP += (c.p - this.view.camP) * k;
  }

  draw(g: Game, hud: { keys: string[]; sparkles: number }) {
    const c = this.c;
    const v = this.view;
    const z = v.z;
    const t = g.time;
    const front = Math.max(0, Math.min(g.maxP, g.center().p));
    const biome = g.onCloud ? 'cloud' : PLACES[placeIndexAt(front)].biome;
    c.save();
    c.fillStyle = BIOME_COLORS[biome].sky;
    c.fillRect(0, 0, v.w, v.h);
    if (g.onCloud) {
      // Puffy clouds drifting by far below the plateau.
      for (let i = 0; i < 9; i++) {
        const cx = ((i * 211 + t * (12 + i * 3)) % (v.w + 300)) - 150;
        const cy = ((i * 137) % v.h) + 20;
        c.globalAlpha = 0.55;
        ellipse(c, cx, cy, 70 * z, 22 * z, '#ffffff');
        ellipse(c, cx + 40 * z, cy - 10 * z, 40 * z, 20 * z, '#ffffff');
        ellipse(c, cx - 35 * z, cy - 6 * z, 35 * z, 16 * z, '#ffffff');
        c.globalAlpha = 1;
      }
    }
    if (g.shake > 0) c.translate((Math.random() - 0.5) * g.shake * 10, (Math.random() - 0.5) * g.shake * 10);

    // Tiles on screen.
    const corners = [this.toWorld(0, -60), this.toWorld(v.w, -60), this.toWorld(0, v.h + 260), this.toWorld(v.w, v.h + 260)];
    const xmin = Math.floor(Math.min(...corners.map((q) => q.x))) - 1;
    const xmax = Math.ceil(Math.max(...corners.map((q) => q.x))) + 1;
    const pmin = Math.floor(Math.min(...corners.map((q) => q.p))) - 1;
    const pmax = Math.ceil(Math.max(...corners.map((q) => q.p))) + 1;
    const hw = (TW / 2) * z;
    const hh = (TH / 2) * z;
    const wallH = WALL_H * z;
    type Item = { d: number; f: () => void };
    const items: Item[] = [];

    const diamond = (sx: number, sy: number, lift: number) => {
      c.beginPath();
      c.moveTo(sx - hw, sy - lift);
      c.lineTo(sx, sy + hh - lift);
      c.lineTo(sx + hw, sy - lift);
      c.lineTo(sx, sy - hh - lift);
      c.closePath();
    };

    for (let tp = pmin; tp <= pmax; tp++) {
      for (let tx = xmin; tx <= xmax; tx++) {
        const cx = tx + 0.5;
        const cp = tp + 0.5;
        const { sx, sy } = this.toScreen(cx, cp);
        if (sx < -hw * 2 || sx > v.w + hw * 2 || sy < -hh * 2 - 40 || sy > v.h + hh * 2 + wallH + 200) continue;
        const tile = tileAt(tx, tp);
        const col = BIOME_COLORS[tile.biome];
        if (tile.void) continue;
        if (tile.biome === 'cloud') {
          // The plateau's puffy underside where it meets the sky.
          const dn = 26 * z;
          if (tileAt(tx, tp - 1).void) {
            c.beginPath();
            c.moveTo(sx - hw, sy);
            c.lineTo(sx, sy + hh);
            c.quadraticCurveTo(sx - hw * 0.4, sy + hh + dn * 1.3, sx - hw, sy + dn * 0.6);
            c.closePath();
            c.fillStyle = col.wallSide;
            c.fill();
          }
          if (tileAt(tx + 1, tp).void) {
            c.beginPath();
            c.moveTo(sx, sy + hh);
            c.lineTo(sx + hw, sy);
            c.quadraticCurveTo(sx + hw, sy + dn, sx + hw * 0.4, sy + hh + dn * 1.2);
            c.closePath();
            c.fillStyle = col.wallSide2;
            c.fill();
          }
        }
        if (tile.wall) {
          const faceL = !tileAt(tx, tp - 1).wall;
          const faceR = !tileAt(tx + 1, tp).wall;
          const h = hash(tx, tp, 9);
          items.push({
            d: cx - cp,
            f: () => {
              if (faceL) {
                c.beginPath();
                c.moveTo(sx - hw, sy);
                c.lineTo(sx, sy + hh);
                c.lineTo(sx, sy + hh - wallH);
                c.lineTo(sx - hw, sy - wallH);
                c.fillStyle = col.wallSide;
                c.fill();
              }
              if (faceR) {
                c.beginPath();
                c.moveTo(sx, sy + hh);
                c.lineTo(sx + hw, sy);
                c.lineTo(sx + hw, sy - wallH);
                c.lineTo(sx, sy + hh - wallH);
                c.fillStyle = col.wallSide2;
                c.fill();
              }
              diamond(sx, sy, wallH);
              c.fillStyle = tile.alt ? col.wall : shade(col.wall, -6);
              c.fill();
              if (h < 0.22 && (tile.biome === 'meadow' || tile.biome === 'woods' || tile.biome === 'shroom')) {
                ellipse(c, sx, sy - wallH - 8 * z, 14 * z, 11 * z, tile.biome === 'woods' ? '#2a5a2e' : '#4a8a3a');
              } else if (h < 0.15 && tile.biome === 'frost') ellipse(c, sx, sy - wallH - 3 * z, 12 * z, 6 * z, '#ffffff');
              else if (h < 0.12 && tile.biome === 'shadow') star(c, sx, sy - wallH - 2 * z, 3 * z, '#c27aff');
            },
          });
          continue;
        }
        diamond(sx, sy, 0);
        c.fillStyle = tile.road ? (tile.alt ? col.road : shade(col.road, -5)) : tile.alt ? col.a : col.b;
        c.fill();
        if (tile.deco && !(tile.deco === 'boulder' && brokenBoulders.has(tileKey(tx, tp)))) {
          const d = tile.deco;
          const h = hash(tx, tp, 4);
          const flat = d === 'flower' || d === 'grass' || d === 'bones' || d === 'lava';
          if (flat) drawDeco(c, d, z, h, t);
          else items.push({ d: cx - cp, f: () => { c.save(); c.translate(sx, sy); drawDeco(c, d, z, h, t); c.restore(); } });
        }
      }
    }

    // Things lying on the ground.
    for (const pt of g.patches) {
      const { sx, sy } = this.toScreen(pt.x, pt.p);
      c.globalAlpha = Math.min(1, pt.t);
      ellipse(c, sx, sy, pt.r * 1.41 * hw, pt.r * 1.41 * hh, 'rgba(230,246,255,.85)');
      c.globalAlpha = 1;
    }
    for (let i = 0; i < SECRETS.length; i++) {
      const s = secretSpot(i);
      const { sx, sy } = this.toScreen(s.x, s.p);
      if (sx < -50 || sx > v.w + 50 || sy < -50 || sy > v.h + 50) continue;
      const done = g.pressed.has(i);
      ellipse(c, sx, sy, 16 * z, 8 * z, '#8d8a86');
      ellipse(c, sx, sy - (done ? 0 : 3 * z), 9 * z, 4.5 * z, done ? '#5ee08a' : '#e8403a');
      if (!done && (t * 0.7 + i * 0.3) % 2 < 0.25) star(c, sx + 8 * z, sy - 12 * z, 5 * z, '#fffbe0');
    }
    // Buffs lying on the ground.
    if (!g.onCloud) {
      BUFF_SPOTS.forEach((b, i) => {
        if (!g.buffReady(i)) return;
        const { sx, sy } = this.toScreen(b.x, b.p);
        if (sx < -50 || sx > v.w + 50 || sy < -80 || sy > v.h + 50) return;
        const def = GROUND_BUFFS[b.id];
        const bob = Math.sin(t * 3 + i) * 3 * z;
        ellipse(c, sx, sy, 11 * z, 5 * z, 'rgba(0,0,0,.2)');
        const glow = c.createRadialGradient(sx, sy - 16 * z + bob, 0, sx, sy - 16 * z + bob, 20 * z);
        glow.addColorStop(0, def.color);
        glow.addColorStop(1, 'rgba(255,255,255,0)');
        c.globalAlpha = 0.55;
        c.fillStyle = glow;
        c.fillRect(sx - 20 * z, sy - 36 * z + bob, 40 * z, 40 * z);
        c.globalAlpha = 1;
        ellipse(c, sx, sy - 16 * z + bob, 10 * z, 10 * z, 'rgba(255,255,255,.85)');
        c.font = `${Math.round(14 * z)}px serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(def.icon, sx, sy - 15 * z + bob);
        c.textBaseline = 'alphabetic';
      });
    }
    // The secret blue button (and the one on the cloud that takes you back down).
    {
      const bb = g.onCloud ? CLOUD_DOWN : BLUE;
      const { sx, sy } = this.toScreen(bb.x, bb.p);
      if (sx > -60 && sx < v.w + 60 && sy > -60 && sy < v.h + 60) {
        ellipse(c, sx, sy, 20 * z, 10 * z, '#6a7a90');
        ellipse(c, sx, sy - 4 * z, 12 * z, 6 * z, '#2a7aff');
        ellipse(c, sx - 3 * z, sy - 6 * z, 4 * z, 2 * z, '#bfe0ff');
        if ((t * 0.8) % 2 < 0.3) star(c, sx + 10 * z, sy - 14 * z, 6 * z, '#dff0ff');
        if (g.onCloud) {
          c.font = `900 ${Math.round(12 * z)}px ui-rounded, system-ui, sans-serif`;
          c.textAlign = 'center';
          c.fillStyle = '#2a4a8a';
          c.fillText('⬇ back down', sx, sy + 20 * z);
        }
      }
    }
    // Boss arena ring.
    const arenaIdx = g.boss ? g.boss.idx : g.pendingBoss;
    if (arenaIdx >= 0) {
      const a = arenaFor(arenaIdx);
      const { sx, sy } = this.toScreen(a.x, a.p);
      c.strokeStyle = `rgba(200,140,255,${0.5 + Math.sin(t * 4) * 0.2})`;
      c.lineWidth = 4 * z;
      c.beginPath();
      c.ellipse(sx, sy, ARENA_R * 1.41 * hw, ARENA_R * 1.41 * hh, 0, 0, Math.PI * 2);
      c.stroke();
    }
    // Attack warnings.
    for (const te of g.teles) this.drawTele(te.kind, te.x, te.p, te.r, te.angle, te.width, te.t / te.dur);
    // Wizard beam (boss).
    if (g.boss && g.boss.beamOn) {
      const b = g.boss;
      const a = this.toScreen(b.x, b.p);
      const e = this.toScreen(b.x + Math.cos(b.beamA) * 12, b.p + Math.sin(b.beamA) * 12);
      this.beam(a.sx, a.sy - 30 * z, e.sx, e.sy - 10 * z, '#c27aff', 14 * z);
    }

    // Standing things, back to front.
    for (const e of g.enemies) items.push({ d: e.x - e.p, f: () => this.drawEnemyAt(e, t) });
    if (g.boss) {
      const b = g.boss;
      items.push({ d: b.x - b.p, f: () => this.drawBossAt(b, t) });
    }
    for (const m of g.dozen) items.push({ d: m.x - m.p, f: () => this.drawBruteAt(m, t) });
    if (g.onCloud && g.mechShow) {
      const ms = g.mechShow;
      items.push({
        d: CLOUD.x - (CLOUD.p + 4),
        f: () => {
          const { sx, sy } = this.toScreen(CLOUD.x, CLOUD.p + 4);
          const up = ms.fly >= 0 ? ms.fly * ms.fly * 260 * z : 0;
          c.save();
          c.translate(sx, sy);
          if (up < 200 * z) ellipse(c, 0, 0, 30 * z, 11 * z, 'rgba(0,0,0,.25)');
          c.translate(0, -up);
          c.scale(z * 1.15, z * 1.15);
          if (ms.t < 0.4) c.globalAlpha = ms.t / 0.4;
          drawBoss(c, ms.suit ? 'mech' : 'wizard', ms.t, false, 1, ms.fly >= 0 ? 'volley' : '');
          c.restore();
        },
      });
    }
    if (g.onCloud && g.chest) {
      const ch = g.chest;
      items.push({ d: CLOUD_CHEST.x - CLOUD_CHEST.p, f: () => this.drawChest(ch.open, t) });
    }
    for (const pl of g.players) items.push({ d: pl.x - pl.p, f: () => this.drawPlayer(g, pl, t) });
    items.push({ d: g.buddy.x - g.buddy.p, f: () => this.drawBuddy(g.buddy, t, g.players[0]?.air ?? 0) });
    for (const w of g.wizards) items.push({ d: w.x - w.p, f: () => this.drawWizard(w, t) });
    for (const it of g.pickups) {
      items.push({
        d: it.x - it.p,
        f: () => {
          const { sx, sy } = this.toScreen(it.x, it.p);
          const bob = Math.sin(it.t * 5) * 3 * z;
          ellipse(c, sx, sy, 6 * z, 2.5 * z, 'rgba(0,0,0,.2)');
          if (it.t > 30 && Math.floor(it.t * 6) % 2) return;
          if (it.kind === 'mp') {
            ellipse(c, sx, sy - 10 * z + bob, 6 * z, 6 * z, 'rgba(120,170,255,.4)');
            ellipse(c, sx, sy - 10 * z + bob, 4 * z, 4 * z, '#6fa8ff');
            ellipse(c, sx - 1.2 * z, sy - 11.5 * z + bob, 1.5 * z, 1.5 * z, '#e8f2ff');
          } else if (it.kind === 'sparkle') {
            // A Boot Sparkle: a twinkling gold star.
            const tw = 0.8 + Math.abs(Math.sin(it.t * 5)) * 0.35;
            ellipse(c, sx, sy - 10 * z + bob, 7 * z * tw, 7 * z * tw, 'rgba(255,226,90,.3)');
            star(c, sx, sy - 10 * z + bob, 6.5 * z * tw, '#ffd84a');
            star(c, sx, sy - 10 * z + bob, 3 * z * tw, '#fffbe0');
          } else heart(c, sx, sy - 10 * z + bob, 6 * z, 1);
        },
      });
    }
    for (const s of g.shots) items.push({ d: s.x - s.p + 0.01, f: () => this.drawShot(s, t) });
    items.sort((a, b) => a.d - b.d);
    for (const it of items) it.f();

    // Special wizard beams on top.
    for (const w of g.wizards) {
      if (w.tx === null || w.tp === null) continue;
      const tip = this.wizTip(w, t);
      const e = this.toScreen(w.tx, w.tp);
      const breaking = w.t > w.solid;
      this.beam(tip.sx, tip.sy, e.sx, e.sy - 14 * z, breaking && Math.random() < 0.3 ? '#9fe8ff88' : '#9fe8ff', 9 * z);
    }

    // Effects.
    for (const f of g.fx) {
      const { sx, sy } = this.toScreen(f.x, f.p);
      const k = f.t / f.dur;
      if (f.kind === 'text') {
        c.font = `900 ${Math.round(15 * z)}px ui-rounded, system-ui, sans-serif`;
        c.textAlign = 'center';
        c.lineWidth = 3;
        c.strokeStyle = 'rgba(0,0,0,.7)';
        c.globalAlpha = 1 - k * k;
        const y = sy - 40 * z - k * 26 * z;
        c.strokeText(f.text!, sx, y);
        c.fillStyle = f.color ?? '#fff';
        c.fillText(f.text!, sx, y);
        c.globalAlpha = 1;
      } else if (f.kind === 'puff') {
        c.globalAlpha = 1 - k;
        ellipse(c, sx, sy - 12 * z, (4 + k * 6) * z, (4 + k * 6) * z, f.color ?? '#fff');
        c.globalAlpha = 1;
      } else if (f.kind === 'spark') {
        star(c, sx, sy - 14 * z, (6 + k * 6) * z, f.color ?? '#fff');
      } else if (f.kind === 'ring') {
        c.strokeStyle = f.color ?? '#fff';
        c.globalAlpha = 1 - k;
        c.lineWidth = 4 * z;
        c.beginPath();
        c.ellipse(sx, sy, (10 + k * 60) * z, (5 + k * 30) * z, 0, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
      } else if (f.kind === 'pixel') {
        c.fillStyle = f.color ?? '#fff';
        c.globalAlpha = 1 - k;
        const s = 3 * z;
        c.fillRect(sx, sy - (f.h ?? 30) * z * (1 - k) - k * 4, s, s);
        c.globalAlpha = 1;
      } else if (f.kind === 'flame') {
        c.globalAlpha = 1 - k;
        ellipse(c, sx, sy - 20 * z, (5 + k * 8) * z, (5 + k * 8) * z, f.color ?? '#ff7a1a');
        c.globalAlpha = 1;
      }
    }
    c.restore();
    // The blue button's whoosh: everything goes white at the top of the fling.
    if (g.fling) {
      const k = Math.max(0, 1 - Math.abs(g.fling.t - FLING_T / 2) / 0.35);
      if (k > 0) {
        c.fillStyle = `rgba(255,255,255,${k})`;
        c.fillRect(0, 0, v.w, v.h);
      }
    }
    this.drawHud(g, hud);
  }

  private beam(x1: number, y1: number, x2: number, y2: number, color: string, w: number) {
    const c = this.c;
    c.lineCap = 'round';
    c.strokeStyle = color;
    c.globalAlpha = 0.35;
    c.lineWidth = w * 1.8;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2 + (Math.random() - 0.5) * 4, y2 + (Math.random() - 0.5) * 4);
    c.stroke();
    c.globalAlpha = 1;
    c.lineWidth = w * 0.7;
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = w * 0.3;
    c.stroke();
    c.lineCap = 'butt';
    star(this.c, x2, y2, w, '#ffffff');
  }

  private drawTele(kind: string, x: number, p: number, r: number, angle: number, width: number, k: number) {
    const c = this.c;
    const z = this.view.z;
    c.fillStyle = `rgba(255,60,60,${0.15 + k * 0.3})`;
    c.strokeStyle = `rgba(255,80,80,${0.5 + k * 0.4})`;
    c.lineWidth = 2 * z;
    if (kind === 'circle') {
      const { sx, sy } = this.toScreen(x, p);
      c.beginPath();
      c.ellipse(sx, sy, r * 1.41 * (TW / 2) * z, r * 1.41 * (TH / 2) * z, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      return;
    }
    const pts: { sx: number; sy: number }[] = [];
    if (kind === 'line') {
      const nx = -Math.sin(angle) * width * 0.5;
      const np = Math.cos(angle) * width * 0.5;
      const ex = x + Math.cos(angle) * r;
      const ep = p + Math.sin(angle) * r;
      pts.push(this.toScreen(x + nx, p + np), this.toScreen(ex + nx, ep + np), this.toScreen(ex - nx, ep - np), this.toScreen(x - nx, p - np));
    } else {
      pts.push(this.toScreen(x, p));
      for (let i = 0; i <= 8; i++) {
        const a = angle - width + (i / 8) * width * 2;
        pts.push(this.toScreen(x + Math.cos(a) * r, p + Math.sin(a) * r));
      }
    }
    c.beginPath();
    pts.forEach((q, i) => (i ? c.lineTo(q.sx, q.sy) : c.moveTo(q.sx, q.sy)));
    c.closePath();
    c.fill();
    c.stroke();
  }

  private drawEnemyAt(e: Enemy, t: number) {
    const c = this.c;
    const { sx, sy } = this.toScreen(e.x, e.p);
    const pl = this.dirToScreen(e.kx || 1, e.kp || 0);
    c.save();
    c.translate(sx, sy);
    c.scale(this.view.z * SPRITE, this.view.z * SPRITE);
    drawEnemy(c, e.def, e.t + t * 0, e.flash > 0, pl.x < 0 ? 1 : -1);
    if (e.hp < e.maxHp) {
      c.fillStyle = 'rgba(0,0,0,.5)';
      c.fillRect(-14, 6, 28, 4);
      c.fillStyle = '#ff5d5d';
      c.fillRect(-14, 6, 28 * Math.max(0, e.hp / e.maxHp), 4);
    }
    c.restore();
  }

  private drawBossAt(b: Boss, t: number) {
    const c = this.c;
    const { sx, sy } = this.toScreen(b.x, b.p);
    c.save();
    c.translate(sx, sy);
    const z = this.view.z * (0.9 + b.def.size * 0.2);
    c.scale(z, z);
    if (b.hidden > 0) c.globalAlpha = 0.25;
    drawBoss(c, b.mech ? 'mech' : b.def.kind, t, b.flash > 0, b.fx < 0 ? -1 : 1, b.act);
    c.restore();
  }

  private drawBruteAt(m: Brute, t: number) {
    const c = this.c;
    const z = this.view.z;
    const { sx, sy } = this.toScreen(m.x, m.p);
    // Hopping: up in the air in the middle of the jump.
    const hop = m.act === 'hop' ? Math.sin(Math.min(1, 1 - m.actT) * Math.PI) * 60 * z : 0;
    c.save();
    c.translate(sx, sy);
    if (hop) ellipse(c, 0, 0, 22 * z, 8 * z, 'rgba(0,0,0,.2)');
    c.translate(0, -hop);
    c.scale(z * 1.1, z * 1.1);
    drawBrute(c, m.def, m.t, m.flash > 0, m.fx, m.act);
    // Ten hearts over its head.
    const n = DOZEN_HEARTS;
    for (let k = 0; k < n; k++) heart(c, -((n - 1) * 7) / 2 + k * 7, -100, 3.2, Math.max(0, Math.min(1, (m.hp - k * 2) / 2)));
    c.font = '900 10px ui-rounded, system-ui, sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(0,0,0,.6)';
    c.strokeText(m.def.name, 0, -108);
    c.fillStyle = '#ffe0e0';
    c.fillText(m.def.name, 0, -108);
    c.restore();
  }

  private drawChest(open: boolean, t: number) {
    const c = this.c;
    const z = this.view.z;
    const { sx, sy } = this.toScreen(CLOUD_CHEST.x, CLOUD_CHEST.p);
    c.save();
    c.translate(sx, sy);
    c.scale(z * 1.2, z * 1.2);
    ellipse(c, 0, 0, 22, 8, 'rgba(0,0,0,.25)');
    if (!open) {
      const g = c.createRadialGradient(0, -14, 0, 0, -14, 40);
      g.addColorStop(0, `rgba(255,226,90,${0.35 + Math.sin(t * 4) * 0.15})`);
      g.addColorStop(1, 'rgba(255,226,90,0)');
      c.fillStyle = g;
      c.fillRect(-40, -54, 80, 80);
    }
    rrect(c, -18, -22, 36, 22, 3);
    c.fillStyle = '#8a4a1a';
    c.fill();
    c.fillStyle = '#ffd23f';
    c.fillRect(-18, -14, 36, 3);
    c.fillRect(-3, -18, 6, 8);
    if (open) {
      // Lid flipped back, and the treasure's glow.
      rrect(c, -18, -38, 36, 12, 4);
      c.fillStyle = '#a85a22';
      c.fill();
      c.fillStyle = 'rgba(255,240,170,.8)';
      c.fillRect(-15, -24, 30, 4);
    } else {
      c.beginPath();
      c.moveTo(-18, -22);
      c.quadraticCurveTo(0, -38, 18, -22);
      c.closePath();
      c.fillStyle = '#a85a22';
      c.fill();
      c.fillStyle = '#ffd23f';
      c.fillRect(-18, -24, 36, 3);
      if ((t * 0.9) % 2 < 0.3) star(c, 14, -32, 5, '#fffbe0');
    }
    c.restore();
  }

  private drawPlayer(g: Game, pl: Player, t: number) {
    const c = this.c;
    const z = this.view.z;
    const { sx, sy } = this.toScreen(pl.x, pl.p);
    const d = this.dirToScreen(pl.fx, pl.fp);
    c.save();
    c.translate(sx, sy - pl.air * 30 * z);
    c.scale(z * SPRITE, z * SPRITE);
    if (pl.air > 0) c.rotate(Math.sin(t * 9) * 0.25);
    if (pl.inv > 0 && !pl.down && !pl.air && Math.floor(t * 14) % 2 === 0) c.globalAlpha = 0.45;
    const tip = pl.hero === 'owen' ? (g.has('owen-star') ? '#ffe066' : g.has('owen-sparkle') ? '#ff9af0' : '#fff3a0') : g.has('remy-comet') ? '#ff8a3a' : g.has('remy-zap') ? '#6fe0ff' : '#9fe8ff';
    drawHero(c, pl.hero, { sdx: d.x, sdy: d.y, walk: pl.walkT, moving: pl.moving, atk: pl.atkT, flash: false, down: pl.down, wandTip: tip, weapon: g.weaponOf(pl) });
    // Ground buffs glow around you while they last.
    const boosts = (['zoom', 'mighty', 'rapid'] as const).filter((k) => pl.boost[k] > 0);
    boosts.forEach((k, i) => {
      const a = t * 4 + (i * Math.PI * 2) / boosts.length;
      const left = pl.boost[k];
      if (left < 3 && Math.floor(t * 8) % 2) return;
      ellipse(c, Math.cos(a) * 15, -22 + Math.sin(a) * 6, 3, 3, GROUND_BUFFS[k].color);
    });
    c.globalAlpha = 1;
    if (pl.shield) {
      c.strokeStyle = 'rgba(160,230,255,.8)';
      c.fillStyle = 'rgba(160,230,255,.15)';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, -22, 20, 28, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    // Name tag in 2-player.
    if (g.players.length > 1) {
      c.font = '800 11px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = pl.idx === 0 ? '#9effa0' : '#ffb38a';
      c.fillText(`P${pl.idx + 1}`, 0, -58);
    }
    if (pl.down) {
      c.font = '900 12px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = '#fff';
      c.strokeStyle = 'rgba(0,0,0,.7)';
      c.lineWidth = 3;
      const msg = g.players.length > 1 ? 'Stand close to help!' : '';
      if (msg) {
        c.strokeText(msg, 0, -34);
        c.fillText(msg, 0, -34);
      }
      if (pl.revive > 0) {
        c.fillStyle = 'rgba(0,0,0,.5)';
        c.fillRect(-18, -30, 36, 5);
        c.fillStyle = '#9effa0';
        c.fillRect(-18, -30, 36 * Math.min(1, pl.revive / 1.5), 5);
      }
    }
    c.restore();
  }

  private wizTip(w: Wizard, t: number) {
    const z = this.view.z;
    const { sx, sy } = this.toScreen(w.x, w.p);
    const px = 3.2 * z * SPRITE;
    const bob = Math.sin(t * 3) * 4 * z - 18 * z;
    return { sx: sx - 8 * px + (WIZ_TIP.x + 0.5) * px, sy: sy + bob - 21 * px + (WIZ_TIP.y + 0.5) * px };
  }

  private drawBuddy(bm: Buddy, t: number, air: number) {
    const c = this.c;
    const z = this.view.z;
    const { sx, sy } = this.toScreen(bm.x, bm.p);
    const d = this.dirToScreen(bm.fx, bm.fp);
    c.save();
    c.translate(sx, sy - air * 26 * z);
    c.scale(z * SPRITE, z * SPRITE);
    drawBootyMan(c, { flip: d.x < 0 ? -1 : 1, walk: bm.walkT, moving: bm.moving, kick: bm.kickT > 0 ? Math.sin((bm.kickT / 0.25) * Math.PI) : 0, glow: bm.fighting, booted: false, t });
    c.restore();
  }

  private drawWizard(w: Wizard, t: number) {
    const c = this.c;
    const z = this.view.z;
    const { sx, sy } = this.toScreen(w.x, w.p);
    let rank = this.ranks.get(w.seed);
    if (!rank) {
      rank = seededOrder(w.seed, WIZ_PIXELS.length);
      this.ranks.set(w.seed, rank);
      if (this.ranks.size > 20) this.ranks.delete(this.ranks.keys().next().value!);
    }
    ellipse(c, sx, sy, 14 * z, 5 * z, 'rgba(0,0,0,.2)');
    c.save();
    c.translate(sx, sy + Math.sin(t * 3) * 4 * z - 18 * z);
    // A soft glow while it's whole.
    if (w.t < w.solid) {
      const g = c.createRadialGradient(0, -30 * z, 0, 0, -30 * z, 50 * z);
      g.addColorStop(0, 'rgba(180,200,255,.35)');
      g.addColorStop(1, 'rgba(180,200,255,0)');
      c.fillStyle = g;
      c.fillRect(-50 * z, -80 * z, 100 * z, 100 * z);
    }
    drawWizardPixels(c, w, 3.2 * z * SPRITE, rank);
    c.restore();
  }

  private drawShot(s: Shot, t: number) {
    const c = this.c;
    const z = this.view.z;
    const { sx, sy } = this.toScreen(s.x, s.p);
    const y = sy - 16 * z;
    const r = s.r * 40 * z;
    ellipse(c, sx, sy, r * 0.8, r * 0.35, 'rgba(0,0,0,.18)');
    switch (s.kind) {
      case 'spark':
        star(c, sx, y, r * 1.5, '#fff3a0');
        star(c, sx, y, r * 0.8, '#ffffff');
        break;
      case 'star':
        star(c, sx, y, r * 1.7, '#ffe066');
        star(c, sx, y, r * 0.8, '#fff');
        break;
      case 'zap':
      case 'comet': {
        const col = s.kind === 'comet' ? '#ff8a3a' : '#6fe0ff';
        const d = this.dirToScreen(s.vx, s.vp);
        const l = Math.hypot(d.x, d.y) || 1;
        c.strokeStyle = col;
        c.lineWidth = r * 1.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(sx - (d.x / l) * r * 3, y - (d.y / l) * r * 3);
        c.lineTo(sx, y);
        c.stroke();
        c.lineCap = 'butt';
        ellipse(c, sx, y, r, r, '#ffffff');
        break;
      }
      case 'wave': {
        // Remy's sword wave: a glowing crescent.
        const d = this.dirToScreen(s.vx, s.vp);
        const a = Math.atan2(d.y, d.x);
        c.strokeStyle = 'rgba(150,235,255,.85)';
        c.lineWidth = 5 * z;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(sx, y, r * 1.6, a - 1.1, a + 1.1);
        c.stroke();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 2 * z;
        c.stroke();
        c.lineCap = 'butt';
        break;
      }
      case 'bubble':
        c.strokeStyle = '#bfe8ff';
        c.lineWidth = 2 * z;
        c.beginPath();
        c.arc(sx, y, r, 0, Math.PI * 2);
        c.stroke();
        ellipse(c, sx - r * 0.3, y - r * 0.3, r * 0.25, r * 0.2, '#fff');
        break;
      case 'rock':
        ellipse(c, sx, y, r, r * 0.85, '#8d7a62');
        break;
      case 'snow':
        ellipse(c, sx, y - Math.sin(Math.min(1, s.life) * Math.PI) * 10 * z, r, r, '#ffffff');
        break;
      case 'ice':
        star(c, sx, y, r * 1.2, '#bfe8ff');
        break;
      case 'fire':
        ellipse(c, sx, y, r * 1.3, r * 1.3, 'rgba(255,120,30,.5)');
        ellipse(c, sx, y, r * 0.8, r * 0.8, '#ffd23f');
        break;
      case 'spore':
        ellipse(c, sx, y, r, r, '#c9a0ff');
        ellipse(c, sx, y, r * 0.5, r * 0.5, '#f0e2ff');
        break;
      case 'dark': {
        const pulse = 1 + Math.sin(t * 12) * 0.15;
        ellipse(c, sx, y, r * 1.4 * pulse, r * 1.4 * pulse, 'rgba(154,90,255,.45)');
        ellipse(c, sx, y, r * 0.8, r * 0.8, '#2a1650');
        ellipse(c, sx, y, r * 0.4, r * 0.4, '#e0c0ff');
        break;
      }
      default:
        ellipse(c, sx, y, r, r, '#fff');
    }
  }

  // ---------- HUD ----------
  private drawHud(g: Game, hud: { keys: string[]; sparkles: number }) {
    const c = this.c;
    const v = this.view;
    const small = v.w < 640;
    const font = (s: number, w = 800) => `${w} ${s}px ui-rounded, 'Segoe UI', system-ui, sans-serif`;
    // Player panels.
    g.players.forEach((pl, i) => {
      const w = small ? 168 : 230;
      const x = i === 0 ? 10 : v.w - w - 10;
      const y = small ? 50 : 10;
      c.fillStyle = 'rgba(10,8,24,.6)';
      rrect(c, x, y, w, small ? 58 : 72, 12);
      c.fill();
      c.font = font(small ? 13 : 15, 900);
      c.textAlign = 'left';
      c.fillStyle = pl.hero === 'owen' ? '#9effa0' : '#ffb38a';
      c.fillText(`${g.players.length > 1 ? `P${i + 1} ` : ''}${HERO_NAME[pl.hero]}`, x + 10, y + (small ? 17 : 20));
      // Hearts.
      const hearts = Math.ceil(pl.maxHp / 2);
      const hr = Math.min(small ? 5.5 : 7, (w - (small ? 78 : 94)) / (hearts * 2.4));
      for (let k = 0; k < hearts; k++) {
        const fill = Math.max(0, Math.min(1, (pl.hp - k * 2) / 2));
        heart(c, x + (small ? 70 : 84) + k * hr * 2.4, y + (small ? 12 : 15), hr, fill);
      }
      if (pl.shield) {
        c.font = font(small ? 12 : 14);
        c.fillText('🫧', x + w - 22, y + (small ? 17 : 20));
      }
      // Ground buffs and how long they have left, just under the panel.
      let bx = x + 6;
      for (const k of ['zoom', 'mighty', 'rapid'] as const) {
        const left = pl.boost[k];
        if (left <= 0) continue;
        const by = y + (small ? 62 : 76);
        c.fillStyle = 'rgba(10,8,24,.6)';
        rrect(c, bx, by, 52, 20, 8);
        c.fill();
        c.font = font(12, 900);
        c.textAlign = 'left';
        c.fillStyle = left < 3 && Math.floor(g.time * 6) % 2 ? '#ff8a8a' : '#fff';
        c.fillText(`${GROUND_BUFFS[k].icon} ${Math.ceil(left)}s`, bx + 6, by + 15);
        bx += 56;
      }
      // MP meter.
      const my = y + (small ? 28 : 34);
      const mw = w - 20;
      const full = pl.mp >= 30;
      c.fillStyle = 'rgba(0,0,0,.5)';
      rrect(c, x + 10, my, mw, small ? 12 : 14, 6);
      c.fill();
      const grad = c.createLinearGradient(x + 10, 0, x + 10 + mw, 0);
      grad.addColorStop(0, '#5a7cff');
      grad.addColorStop(1, full ? '#e0a8ff' : '#9a7aff');
      c.fillStyle = grad;
      rrect(c, x + 10, my, Math.max(6, (mw * pl.mp) / 30), small ? 12 : 14, 6);
      c.fill();
      if (full) {
        c.strokeStyle = `rgba(255,240,160,${0.6 + Math.sin(g.time * 8) * 0.4})`;
        c.lineWidth = 2.5;
        rrect(c, x + 10, my, mw, small ? 12 : 14, 6);
        c.stroke();
      }
      c.strokeStyle = 'rgba(0,0,0,.35)';
      c.lineWidth = 1;
      for (let k = 5; k < 30; k += 5) {
        c.beginPath();
        c.moveTo(x + 10 + (mw * k) / 30, my + 1);
        c.lineTo(x + 10 + (mw * k) / 30, my + (small ? 11 : 13));
        c.stroke();
      }
      c.font = font(small ? 10 : 12, 900);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.fillText(full ? `WIZARD READY! Press ${hud.keys[i]}` : `MP ${Math.floor(pl.mp)} / 30`, x + 10 + mw / 2, my + (small ? 10 : 11.5));
      if (pl.down) {
        c.fillStyle = 'rgba(0,0,0,.45)';
        rrect(c, x, y, w, small ? 58 : 72, 12);
        c.fill();
        c.fillStyle = '#fff';
        c.font = font(14, 900);
        c.fillText(g.players.length > 1 ? 'Knocked out!' : 'Oof!', x + w / 2, y + 40);
      }
    });

    // Progress to the tower.
    const pw = Math.min(small ? v.w - 20 : 420, v.w - 40);
    const px = (v.w - pw) / 2;
    const py = small ? 8 : 12;
    const prog = Math.min(1, Math.max(0, g.maxP) / GOAL);
    c.fillStyle = 'rgba(10,8,24,.6)';
    rrect(c, px - 8, py - 4, pw + 16, 38, 10);
    c.fill();
    c.font = font(small ? 11 : 13, 900);
    c.textAlign = 'center';
    c.fillStyle = '#ffe9a0';
    const here = PLACES[placeIndexAt(Math.max(0, g.center().p))];
    const beaten = Math.min(DOZEN.length, g.save.dozen * 3 + (g.dozenNext < 0 && g.dozen.length ? 3 - g.dozen.length : 0));
    if (g.onCloud) c.fillText(`☁️ Cloud Plateau · Destruction Dozen beaten: ${g.save.dozen >= DOZEN_WAVES ? DOZEN.length : beaten} / ${DOZEN.length}`, v.w / 2, py + 10);
    else c.fillText(`${here.name} · Tile ${Math.max(0, Math.min(GOAL, Math.floor(g.center().p)))} / ${GOAL}`, v.w / 2, py + 10);
    c.fillStyle = 'rgba(255,255,255,.15)';
    rrect(c, px, py + 17, pw, 8, 4);
    c.fill();
    c.fillStyle = '#ffb84a';
    rrect(c, px, py + 17, Math.max(4, pw * prog), 8, 4);
    c.fill();
    for (const pl of PLACES) {
      const mx = px + (pw * pl.at) / GOAL;
      if (pl.boss !== undefined) {
        const beaten = g.save.bosses[pl.boss];
        c.fillStyle = beaten ? '#5ee08a' : pl.boss === 4 ? '#c27aff' : '#ff5d5d';
        c.beginPath();
        c.arc(Math.min(px + pw - 4, mx + (pw * ARENA_OFF) / GOAL), py + 21, 4.5, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = 'rgba(255,255,255,.5)';
        c.fillRect(mx - 0.5, py + 17, 1, 8);
      }
    }
    // Where the heroes are on the bar.
    const hx = px + pw * Math.min(1, Math.max(0, g.center().p) / GOAL);
    star(c, hx, py + 21, 6, '#ffffff');

    // Boot Sparkles.
    c.textAlign = 'right';
    c.font = font(small ? 13 : 16, 900);
    const oy = small ? 124 : 104;
    const ox = v.w - 12;
    c.fillStyle = 'rgba(10,8,24,.6)';
    rrect(c, ox - (small ? 84 : 110), oy - (small ? 15 : 18), small ? 84 : 110, small ? 22 : 28, 10);
    c.fill();
    star(c, ox - (small ? 72 : 94), oy - 4, 8.5, '#b07a00');
    star(c, ox - (small ? 72 : 94), oy - 4, 6.5, '#ffe46a');
    c.fillStyle = '#fff0a8';
    c.fillText(`${hud.sparkles}`, ox - 10, oy + 1);

    // Boss bar.
    if (g.boss) {
      const b = g.boss;
      const bw = Math.min(520, v.w - 40);
      const bx = (v.w - bw) / 2;
      const by = v.h - (small ? 120 : 46);
      c.fillStyle = 'rgba(10,8,24,.7)';
      rrect(c, bx - 8, by - 20, bw + 16, 40, 10);
      c.fill();
      c.textAlign = 'center';
      c.font = font(small ? 12 : 14, 900);
      c.fillStyle = '#ffd0d0';
      c.fillText(b.mech ? 'The Dark Mech, the Dark Wizard in his mech suit' : `${b.def.name}, ${b.def.title}`, v.w / 2, by - 5);
      c.fillStyle = 'rgba(255,255,255,.15)';
      rrect(c, bx, by + 2, bw, 10, 5);
      c.fill();
      c.fillStyle = b.def.kind === 'wizard' ? '#b06aff' : '#ff5d5d';
      rrect(c, bx, by + 2, Math.max(4, (bw * Math.max(0, b.hp)) / b.maxHp), 10, 5);
      c.fill();
    }
  }
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------- cutscene portraits ----------
export function portrait(who: Speaker, size = 120, booted = false): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = size * dpr;
  cv.height = size * dpr;
  cv.style.width = `${size}px`;
  cv.style.height = `${size}px`;
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  c.translate(size / 2, size * 0.95);
  if (who === 'owen' || who === 'remy') {
    c.scale(size / 34, size / 34);
    c.translate(0, 8);
    drawHero(c, who, { sdx: 1, sdy: 0.2, walk: 0, moving: false, atk: 0, flash: false, down: false, wandTip: '#fff3a0' });
  } else if (who === 'booty') {
    c.scale(size / 50, size / 50);
    c.translate(0, 6);
    drawBootyMan(c, { flip: 1, walk: 0, moving: false, kick: 0, glow: false, booted, t: 0 });
  } else if (who === 'wizard') {
    c.scale(size / 120, size / 120);
    drawBoss(c, 'wizard', 0, false, 1);
  } else if (who === 'mech') {
    c.scale(size / 125, size / 125);
    drawBoss(c, 'mech', 0, false, 1);
  } else if (who === 'dozen') {
    c.scale(size / 105, size / 105);
    drawBrute(c, DOZEN[0], 0, false, 1, '');
  } else if (who === 'mayor') {
    c.scale(size / 70, size / 70);
    drawBoss(c, 'mayor', 0, false, 1);
  } else if (who.startsWith('boss')) {
    const kind = BOSSES[Number(who.slice(4))].kind;
    const s = kind === 'drake' ? size / 130 : size / 120;
    c.scale(s, s);
    if (kind === 'drake') c.translate(0, 30);
    drawBoss(c, kind, 0, false, 1);
  } else {
    c.font = `${size * 0.6}px serif`;
    c.textAlign = 'center';
    c.fillText('📜', 0, -size * 0.2);
  }
  return cv;
}

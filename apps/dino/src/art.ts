import { eyeball, glow, outline, puff, solid, tube } from './flat';
// All the art is drawn with canvas shapes: cartoony, original and no image files.
// Each draw function puts the character's feet at (0, 0), facing right.

export interface DinoLook {
  body: string;
  belly: string;
  spikes: string | null;
  stripes: string | null;
  crown: boolean;
  /** What makes this kind of dinosaur look like itself. */
  kind?: 'rex' | 'spino' | 'carno' | 'crest' | 'raptor' | 'stego';
}

/** The player's look for each morph (0 = no morph yet). */
export const MORPH_LOOKS: DinoLook[] = [
  { body: '#5cbf4a', belly: '#c9ec8f', spikes: null, stripes: '#2f5a24', crown: false, kind: 'rex' },
  { body: '#23a99a', belly: '#a8f0dc', spikes: '#ff9a3c', stripes: null, crown: false, kind: 'spino' },
  { body: '#3a74e0', belly: '#b9d4ff', spikes: '#ffd23c', stripes: '#2a55b0', crown: false, kind: 'carno' },
  { body: '#8a4fd8', belly: '#e2c9ff', spikes: '#ffd23c', stripes: '#6a33b0', crown: true, kind: 'crest' },
];

/** Each player's own dino, so nobody looks like anybody else. */
export const FIGHTER_LOOKS: DinoLook[] = [
  MORPH_LOOKS[0],
  { body: '#d8662e', belly: '#ffe0b0', spikes: '#ffcf5a', stripes: null, crown: false, kind: 'spino' },
  { body: '#b83a34', belly: '#f2c8a8', spikes: null, stripes: '#5a1612', crown: false, kind: 'carno' },
  { body: '#3f8fd0', belly: '#d2ecff', spikes: null, stripes: '#1f4a7a', crown: false, kind: 'crest' },
  { body: '#8c6a48', belly: '#ead4aa', spikes: null, stripes: '#3c2814', crown: false, kind: 'raptor' },
  { body: '#6f9a3a', belly: '#e6ecb0', spikes: '#e0703a', stripes: null, crown: false, kind: 'stego' },
  { body: '#5a5e70', belly: '#c8ccd8', spikes: null, stripes: '#22242e', crown: false, kind: 'rex' },
  { body: '#c090d8', belly: '#f4e2ff', spikes: '#6a3a9a', stripes: null, crown: false, kind: 'spino' },
];

export const HELPER_LOOK: DinoLook = { body: '#f2a33a', belly: '#ffe2a8', spikes: null, stripes: '#d9822a', crown: false, kind: 'raptor' };

/** Baby dinos, one color for each kind of egg. */
export const BABY_LOOKS: DinoLook[] = [
  { body: '#4fc3e8', belly: '#dff6ff', spikes: '#2a7fb0', stripes: null, crown: false, kind: 'spino' },
  { body: '#f07ab0', belly: '#ffe0ee', spikes: '#b0407a', stripes: null, crown: false, kind: 'crest' },
  { body: '#ffd040', belly: '#fff3c4', spikes: '#d07a1a', stripes: null, crown: false, kind: 'stego' },
  { body: '#8fdc5a', belly: '#ecffd0', spikes: '#3f8a2a', stripes: null, crown: false, kind: 'raptor' },
  { body: '#a884f0', belly: '#efe4ff', spikes: '#6a40c0', stripes: null, crown: false, kind: 'carno' },
  // The golden egg from a secret island.
  { body: '#ffc21a', belly: '#fff0a8', spikes: '#ff8a1a', stripes: null, crown: true, kind: 'spino' },
];
export const GOLD_BABY = 5;

/** The raptors that sneak about at night. */
export const NIGHT_LOOK: DinoLook = { body: '#3a3f5c', belly: '#6a6f8c', spikes: null, stripes: '#14162a', crown: false, kind: 'raptor' };

export interface DinoPose {
  /** A running clock, for blinking. */
  life?: number;
  /** Seconds of walking, drives the leg swing (0 when standing). */
  walk: number;
  /** 0..1, how far the mouth is open. */
  mouth: number;
  /** True for a white flash when hurt. */
  flash: boolean;
}

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

export function drawDino(c: CanvasRenderingContext2D, look: DinoLook, pose: DinoPose): void {
  const swing = Math.sin(pose.walk * 12) * 7;
  const bob = pose.walk ? Math.abs(Math.sin(pose.walk * 12)) * 2 : 0;
  const body = pose.flash ? '#ffffff' : look.body;
  const belly = pose.flash ? '#ffffff' : look.belly;
  c.lineJoin = 'round';
  c.lineWidth = 3;
  c.strokeStyle = '#1d2a1a';

  // Back leg.
  c.fillStyle = shade(body, -0.18);
  rr(c, -14 - swing * 0.6, -26, 13, 26, 5);
  c.fill();
  c.stroke();
  c.save();
  c.translate(0, -bob);

  // Tail.
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(-14, -48);
  c.quadraticCurveTo(-46, -46, -62, -30 + swing * 0.3);
  c.quadraticCurveTo(-40, -24, -10, -26);
  c.closePath();
  c.fill();
  c.stroke();

  if (look.kind === 'spino') {
    // A tall skin sail held up by long spines.
    c.fillStyle = pose.flash ? '#fff' : (look.spikes ?? shade(body, 0.3));
    c.beginPath();
    c.moveTo(-40, -42);
    c.quadraticCurveTo(-34, -72, -14, -86);
    c.quadraticCurveTo(8, -84, 12, -54);
    c.closePath();
    c.fill();
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    for (const [x, y, tx, ty] of [[-28, -46, -26, -69], [-16, -52, -14, -80], [-4, -54, -1, -76]]) {
      c.moveTo(x, y);
      c.lineTo(tx, ty);
    }
    c.stroke();
    c.lineWidth = 3;
  } else if (look.kind === 'stego') {
    // Big plates, tallest in the middle.
    c.fillStyle = pose.flash ? '#fff' : (look.spikes ?? shade(body, -0.3));
    for (const [x, y, h] of [[-46, -38, 12], [-32, -46, 18], [-16, -54, 24], [0, -58, 20]]) {
      c.beginPath();
      c.moveTo(x - 6, y + 4);
      c.lineTo(x - 9, y - h * 0.5);
      c.lineTo(x, y - h);
      c.lineTo(x + 9, y - h * 0.5);
      c.lineTo(x + 6, y + 4);
      c.closePath();
      c.fill();
      c.stroke();
    }
  } else if (look.spikes) {
    // Spikes along the back.
    c.fillStyle = pose.flash ? '#fff' : look.spikes;
    for (let i = 0; i < 5; i++) {
      const x = -44 + i * 12;
      const y = i < 2 ? -40 - i * 6 : -56 - (i - 2) * 2;
      c.beginPath();
      c.moveTo(x - 6, y + 4);
      c.lineTo(x, y - 9);
      c.lineTo(x + 6, y + 4);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }

  // Body.
  c.fillStyle = body;
  c.beginPath();
  c.ellipse(0, -40, 24, 20, -0.3, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = belly;
  c.beginPath();
  c.ellipse(6, -34, 13, 12, -0.3, 0, Math.PI * 2);
  c.fill();
  if (look.stripes && !pose.flash) {
    c.strokeStyle = look.stripes;
    c.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(-18 + i * 9, -56 + i * 2);
      c.lineTo(-14 + i * 9, -46 + i * 2);
      c.stroke();
    }
    c.strokeStyle = '#1d2a1a';
    c.lineWidth = 3;
  }

  if (look.kind === 'raptor') {
    // Shaggy feathers down the neck and at the end of the tail.
    c.fillStyle = pose.flash ? '#fff' : shade(look.body, -0.35);
    for (const [x, y] of [[-4, -58], [-14, -54], [-24, -48], [-58, -32 + swing * 0.3], [-50, -36]]) {
      c.beginPath();
      c.moveTo(x + 6, y - 3);
      c.lineTo(x - 11, y - 8);
      c.lineTo(x - 2, y + 5);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }

  // Tiny arm.
  c.fillStyle = body;
  rr(c, 16, -40, 12, 6, 3);
  c.fill();
  c.stroke();

  // Head: top skull and a lower jaw that opens.
  const open = pose.mouth * 0.55;
  c.save();
  c.translate(18, -58);
  c.save();
  c.rotate(open * 0.6);
  c.fillStyle = belly;
  rr(c, 2, 4, 32, 11, 5);
  c.fill();
  c.stroke();
  if (pose.mouth > 0.1) {
    c.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(10 + i * 6, 5);
      c.lineTo(13 + i * 6, 0);
      c.lineTo(16 + i * 6, 5);
      c.fill();
    }
  }
  c.restore();
  c.save();
  c.rotate(-open * 0.5);
  if (look.kind === 'carno') {
    c.fillStyle = pose.flash ? '#fff' : '#f0e2b8';
    for (const x of [4, 15]) {
      c.beginPath();
      c.moveTo(x, -12);
      c.lineTo(x + 4, -26);
      c.lineTo(x + 9, -12);
      c.closePath();
      c.fill();
      c.stroke();
    }
  } else if (look.kind === 'crest') {
    c.fillStyle = pose.flash ? '#fff' : '#ff5a4a';
    c.beginPath();
    c.moveTo(-2, -11);
    c.quadraticCurveTo(-4, -32, 12, -32);
    c.quadraticCurveTo(28, -30, 27, -11);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.fillStyle = body;
  rr(c, -6, -14, 42, 22, 9);
  c.fill();
  c.stroke();
  if (pose.mouth > 0.1) {
    c.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(12 + i * 6, 8);
      c.lineTo(15 + i * 6, 13);
      c.lineTo(18 + i * 6, 8);
      c.fill();
    }
  }
  // Eye, which blinks now and then.
  const life = pose.life ?? 0;
  const blink = life > 0 && life % 3.7 < 0.13;
  c.fillStyle = blink ? body : '#fff';
  c.beginPath();
  c.arc(12, -4, 6, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#1d2a1a';
  c.beginPath();
  if (blink) c.rect(7, -5, 10, 2);
  else c.arc(14, -4, 3, 0, Math.PI * 2);
  c.fill();
  // Nostril and a happy cheek.
  c.beginPath();
  c.arc(32, -6, 1.6, 0, Math.PI * 2);
  c.fill();
  if (!pose.flash) {
    c.fillStyle = 'rgba(255,120,140,0.5)';
    c.beginPath();
    c.arc(20, 4, 3.5, 0, Math.PI * 2);
    c.fill();
  }
  if (look.crown) {
    c.fillStyle = '#ffd23c';
    c.beginPath();
    c.moveTo(0, -13);
    c.lineTo(2, -26);
    c.lineTo(8, -18);
    c.lineTo(13, -28);
    c.lineTo(18, -18);
    c.lineTo(24, -26);
    c.lineTo(25, -13);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.restore();
  c.restore();
  c.restore();

  // Front leg.
  c.fillStyle = body;
  rr(c, -4 + swing * 0.6, -26, 14, 26, 5);
  c.fill();
  c.stroke();
}

export interface HumanLook {
  shirt: string;
  skin: string;
  hat: string;
  pants: string;
}

const SHIRTS = ['#e04b4b', '#4b7be0', '#e0b24b', '#9b59b6', '#e07b39', '#2fa36b'];
const SKINS = ['#f5d0a9', '#e0ac7e', '#c68642', '#8d5524', '#ffdbb5'];
const HATS = ['#8a5a2b', '#555', '#c0392b', '#2c3e50', '#d4ac0d'];
const PANTS = ['#34495e', '#5d4037', '#2d3e66', '#4a4a4a'];

/** Number of different human looks; a look is picked by a number below this. */
export const HUMAN_LOOKS = SHIRTS.length * SKINS.length * HATS.length * PANTS.length;
const lookCache = new Map<number, HumanLook>();
/** The look for a number, so a host can tell other players which look a human has. */
export function humanLook(n: number): HumanLook {
  let look = lookCache.get(n);
  if (!look) {
    let k = Math.abs(Math.floor(n)) % HUMAN_LOOKS;
    const take = <T>(a: T[]) => {
      const v = a[k % a.length];
      k = Math.floor(k / a.length);
      return v;
    };
    look = { shirt: take(SHIRTS), skin: take(SKINS), hat: take(HATS), pants: take(PANTS) };
    lookCache.set(n, look);
  }
  return look;
}

/** A little cartoon hunter with a big foam club. */
export function drawHuman(c: CanvasRenderingContext2D, look: HumanLook, walk: number, swingClub: number, flash: boolean): void {
  const s = Math.sin(walk * 14) * 6;
  c.lineWidth = 2.5;
  c.strokeStyle = '#222';
  c.lineJoin = 'round';
  const f = (col: string) => (flash ? '#fff' : col);
  // Legs.
  c.fillStyle = f(look.pants);
  rr(c, -7 - s * 0.5, -18, 6, 18, 3);
  c.fill();
  c.stroke();
  rr(c, 1 + s * 0.5, -18, 6, 18, 3);
  c.fill();
  c.stroke();
  // Body.
  c.fillStyle = f(look.shirt);
  rr(c, -9, -38, 18, 22, 6);
  c.fill();
  c.stroke();
  // Club arm.
  c.save();
  c.translate(6, -32);
  c.rotate(-0.9 + swingClub * 1.8);
  c.fillStyle = f('#c98b4f');
  rr(c, -2, -26, 7, 26, 3);
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(1.5, -28, 7, 9, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();
  // Head.
  c.fillStyle = f(look.skin);
  c.beginPath();
  c.arc(0, -47, 10, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // Grumpy face.
  c.fillStyle = '#222';
  c.beginPath();
  c.arc(4, -47, 1.8, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(1, -52);
  c.lineTo(7, -50);
  c.stroke();
  // Hat.
  c.fillStyle = f(look.hat);
  c.beginPath();
  c.ellipse(0, -54, 13, 4, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  rr(c, -8, -64, 16, 10, 4);
  c.fill();
  c.stroke();
}

/** A cartoon drumstick. */
export function drawMeat(c: CanvasRenderingContext2D, size = 1): void {
  c.save();
  c.scale(size, size);
  c.rotate(-0.5);
  c.lineWidth = 2;
  c.strokeStyle = '#4a2a12';
  c.fillStyle = '#f4efe3';
  rr(c, 4, -2.5, 12, 5, 2);
  c.fill();
  c.stroke();
  c.beginPath();
  c.arc(17, -3, 3, 0, Math.PI * 2);
  c.arc(17, 3, 3, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#b5562b';
  c.beginPath();
  c.ellipse(-3, 0, 10, 8, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.beginPath();
  c.ellipse(-6, -3, 4, 2.5, -0.4, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** The coin from the design: a gold circle with an R in it. */
export function drawCoin(c: CanvasRenderingContext2D, r: number): void {
  c.fillStyle = '#ffcf3a';
  c.strokeStyle = '#a87400';
  c.lineWidth = Math.max(1.5, r * 0.18);
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#a87400';
  c.font = `900 ${Math.round(r * 1.25)}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('R', 0, r * 0.08);
}

export const COIN_SVG = `<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffcf3a" stroke="#a87400" stroke-width="2.4"/><text x="12" y="16.6" text-anchor="middle" font-size="13" font-weight="900" font-family="system-ui, sans-serif" fill="#a87400">R</text></svg>`;

export const MEAT_SVG = `<svg class="meat" viewBox="0 0 32 24" aria-hidden="true"><g transform="rotate(-25 16 12)" stroke="#4a2a12" stroke-width="2"><rect x="16" y="9.5" width="11" height="5" rx="2" fill="#f4efe3"/><circle cx="28" cy="9" r="3" fill="#f4efe3"/><circle cx="28" cy="15" r="3" fill="#f4efe3"/><ellipse cx="11" cy="12" rx="9" ry="7.5" fill="#b5562b"/></g></svg>`;

/** The logo from the design: "Dino" inside a splat-shaped cloud, then "!!!". */
export const LOGO_SVG = `<svg class="logo" viewBox="0 0 360 170" role="img" aria-label="Dino!!! Roar">
  <path d="M60 40 C70 10 110 14 120 28 C135 6 175 8 185 30 C205 12 245 22 240 52 C268 58 268 98 242 106 C250 132 214 146 196 130 C184 152 140 150 132 130 C110 150 72 140 76 114 C44 112 40 70 62 62 C50 54 52 44 60 40 Z"
    fill="#fff6d6" stroke="#2a5bd7" stroke-width="7" stroke-linejoin="round"/>
  <text x="156" y="100" text-anchor="middle" font-size="64" font-weight="900" font-family="'Fredoka', 'Baloo 2', system-ui, sans-serif" fill="#2a5bd7">Dino</text>
  <text x="300" y="104" text-anchor="middle" font-size="70" font-weight="900" font-family="system-ui, sans-serif" fill="#2a5bd7" transform="rotate(8 300 90)">!!!</text>
  <text x="180" y="166" text-anchor="middle" font-size="40" font-weight="900" letter-spacing="6" font-family="'Fredoka', system-ui, sans-serif" fill="#ff7a2f" stroke="#7a2e00" stroke-width="2">ROAR</text>
</svg>`;

/** Lightens (amt > 0) or darkens (amt < 0) a #rrggbb colour. */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(Math.min(255, Math.max(0, amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const GOLD_LOOK: HumanLook = { shirt: '#ffd23c', skin: '#ffe58a', hat: '#e0a800', pants: '#c99a00' };
const STRONG_LOOK_SHIRT = '#b3261e';

/** Extra strong humans are big and wear a red tank top and a helmet; gold ones glow. */
export function humanLookFor(kind: 'normal' | 'strong' | 'gold' | 'boss', look: HumanLook): HumanLook {
  if (kind === 'gold') return GOLD_LOOK;
  if (kind === 'strong') return { ...look, shirt: STRONG_LOOK_SHIRT, hat: '#5b5f66' };
  return look;
}

/** What each map's boss wears. */
const BOSS_LOOKS: HumanLook[] = [
  { shirt: '#b3261e', skin: '#e0ac7e', hat: '#7a4a1e', pants: '#3a3022' },
  { shirt: '#4f8fc4', skin: '#f5d0a9', hat: '#5b5f66', pants: '#2a4a66' },
  { shirt: '#d9560f', skin: '#c68642', hat: '#5b5f66', pants: '#2a1a16' },
  { shirt: '#c22ad0', skin: '#ffdbb5', hat: '#222233', pants: '#1a1640' },
  { shirt: '#c79a4a', skin: '#c68642', hat: '#8a5a2b', pants: '#4a3420' },
  { shirt: '#5a6a34', skin: '#e0ac7e', hat: '#4a4a2a', pants: '#3a2c1a' },
  { shirt: '#8a2f8f', skin: '#8d5524', hat: '#d4ac0d', pants: '#3a1f4a' },
  { shirt: '#d8dce2', skin: '#e0ac7e', hat: '#5b5f66', pants: '#8a929c' },
];
/** The boss looks like a hunter with colors of its own. */
export function drawBoss(c: CanvasRenderingContext2D, map: number, walk: number, swingClub: number, flash: boolean): void {
  drawHuman(c, BOSS_LOOKS[map] ?? BOSS_LOOKS[0], walk, swingClub, flash);
}

/** The sparkly halo behind a glowing gold human. */
export function drawGoldGlow(c: CanvasRenderingContext2D, t: number): void {
  const pulse = 0.35 + Math.sin(t * 5) * 0.12;
  const g = c.createRadialGradient(0, -34, 4, 0, -34, 46);
  g.addColorStop(0, `rgba(255,230,120,${pulse + 0.25})`);
  g.addColorStop(1, 'rgba(255,200,40,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, -34, 46, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff6c2';
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + i * 2.1;
    const x = Math.cos(a) * 22;
    const y = -40 + Math.sin(a * 1.3) * 26;
    const s = 2.5 + Math.sin(t * 8 + i) * 1.2;
    c.beginPath();
    c.moveTo(x, y - s * 2);
    c.lineTo(x + s * 0.6, y);
    c.lineTo(x, y + s * 2);
    c.lineTo(x - s * 0.6, y);
    c.closePath();
    c.moveTo(x - s * 2, y);
    c.lineTo(x, y + s * 0.6);
    c.lineTo(x + s * 2, y);
    c.lineTo(x, y - s * 0.6);
    c.closePath();
    c.fill();
  }
}

/** Big arms for strong humans, drawn over the body. */
export function drawMuscles(c: CanvasRenderingContext2D, skin: string, flash: boolean): void {
  c.fillStyle = flash ? '#fff' : skin;
  c.strokeStyle = '#222';
  c.lineWidth = 2.5;
  c.beginPath();
  c.ellipse(-10, -30, 5, 7, 0.3, 0, Math.PI * 2);
  c.fill();
  c.stroke();
}

/**
 * A dino turret: a stone post with a big dinosaur head on top that breathes fire.
 * (0, 0) is the bottom of the post. `aim` is the angle the head points at.
 */
export function drawDinoTurret(c: CanvasRenderingContext2D, aim: number, firing: boolean, t: number): void {
  c.lineJoin = 'round';
  c.lineWidth = 3;
  c.strokeStyle = '#1d2a1a';
  // Stone post.
  c.fillStyle = '#8f8a80';
  rr(c, -16, -34, 32, 34, 6);
  c.fill();
  c.stroke();
  c.fillStyle = '#a9a398';
  rr(c, -20, -40, 40, 10, 4);
  c.fill();
  c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.25)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-16, -20);
  c.lineTo(16, -20);
  c.moveTo(0, -20);
  c.lineTo(0, -8);
  c.stroke();

  // Head, turned toward its target. Flip it so it never ends up upside down.
  c.save();
  c.translate(0, -50);
  c.rotate(aim);
  if (Math.cos(aim) < 0) c.scale(1, -1);
  const open = firing ? 0.35 + Math.sin(t * 30) * 0.05 : 0.08;
  c.strokeStyle = '#1d2a1a';
  c.lineWidth = 3;
  // Lower jaw.
  c.save();
  c.translate(-6, 4);
  c.rotate(open);
  c.fillStyle = '#3f9a3a';
  c.beginPath();
  c.moveTo(0, -2);
  c.lineTo(34, -2);
  c.quadraticCurveTo(38, 6, 30, 9);
  c.lineTo(2, 10);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(8 + i * 7, -2);
    c.lineTo(11 + i * 7, -8);
    c.lineTo(14 + i * 7, -2);
    c.fill();
  }
  c.restore();
  // Upper head and snout.
  c.fillStyle = '#4cb544';
  c.beginPath();
  c.moveTo(-18, 8);
  c.quadraticCurveTo(-22, -22, 4, -24);
  c.quadraticCurveTo(26, -24, 40, -12);
  c.quadraticCurveTo(46, -6, 40, 2);
  c.lineTo(-6, 4);
  c.closePath();
  c.fill();
  c.stroke();
  // Teeth on top.
  c.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(4 + i * 7, 2);
    c.lineTo(7 + i * 7, 9);
    c.lineTo(10 + i * 7, 2);
    c.fill();
  }
  // Spikes on the back of the head.
  c.fillStyle = '#ff9a3c';
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(-16 + i * 9, -16 - i * 3);
    c.lineTo(-22 + i * 9, -28 - i * 3);
    c.lineTo(-8 + i * 9, -20 - i * 3);
    c.closePath();
    c.fill();
    c.stroke();
  }
  // Brow, eye and nostril.
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(10, -12, 6, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = firing ? '#ff3d00' : '#1d2a1a';
  c.beginPath();
  c.arc(12, -12, 3, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#1d2a1a';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(2, -20);
  c.lineTo(18, -17);
  c.stroke();
  c.fillStyle = '#1d2a1a';
  c.beginPath();
  c.ellipse(36, -10, 2.5, 1.5, 0.4, 0, Math.PI * 2);
  c.fill();
  // Smoke puffs from the nose while firing.
  if (firing) {
    c.fillStyle = 'rgba(80,80,80,0.35)';
    const p = (t * 3) % 1;
    c.beginPath();
    c.arc(38 + p * 8, -16 - p * 14, 3 + p * 5, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** The flame a dino turret breathes, drawn from the mouth along +x. */
export function drawFlame(c: CanvasRenderingContext2D, len: number, t: number): void {
  const cols = ['rgba(255,70,20,0.55)', 'rgba(255,140,30,0.7)', 'rgba(255,220,80,0.85)'];
  for (let layer = 0; layer < 3; layer++) {
    c.fillStyle = cols[layer];
    const w = 1 - layer * 0.3;
    for (let i = 0; i < 9; i++) {
      const k = ((i / 9 + t * 2.4) % 1);
      const x = 30 + k * len * w;
      const r = (6 + k * 28) * w * (0.85 + Math.sin(t * 40 + i * 3) * 0.15);
      const y = Math.sin(t * 25 + i * 1.7) * k * 8;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** An egg with its bottom at (0, 0). `crack` goes from 0 to 1 as it gets ready to hatch. */
export function drawEgg(c: CanvasRenderingContext2D, look: number, crack: number): void {
  const spot = BABY_LOOKS[look % BABY_LOOKS.length].body;
  const shell = outline([[-11, -8], [-9, -20], [0, -31], [9, -20], [11, -8], [5, 1], [-5, 1]]);
  solid(c, shell, '#f3ead6');
  c.save();
  c.clip(shell);
  for (let i = 0; i < 9; i++) puff(c, ((i * 37) % 19) - 9, -3 - ((i * 53) % 25), 2.6 + (i % 3) * 1.4, spot, 0.9);
  if (crack > 0.25) {
    c.strokeStyle = 'rgba(40,24,10,0.85)';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-11, -15);
    for (let i = 1; i <= Math.floor(crack * 9); i++) c.lineTo(-11 + i * 2.6, -15 + (i % 2 ? -4 : 3));
    c.stroke();
  }
  c.restore();
}

/** A bit of eggshell still sitting on a baby's head. */
export function drawShellHat(c: CanvasRenderingContext2D, look: number): void {
  c.save();
  c.translate(27, -79);
  solid(c, outline([[-13, 1], [-11, -11], [0, -18], [12, -10], [13, 1], [8, -3], [4, 2], [-1, -3], [-6, 2]]), '#f3ead6');
  puff(c, -3, -10, 4, BABY_LOOKS[look % BABY_LOOKS.length].body, 0.9);
  puff(c, 6, -6, 3, BABY_LOOKS[look % BABY_LOOKS.length].body, 0.9);
  c.restore();
}

const faces = new Map<number, string>();
const face = (n: number, make: () => HTMLCanvasElement): string => {
  if (!faces.has(n)) faces.set(n, make().toDataURL());
  return faces.get(n)!;
};
/** A dino's head as a picture, for lists. */
export const dinoFace = (look: DinoLook, n: number): string =>
  face(n, () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    g.setTransform(2, 0, 0, 2, 2, 206);
    drawDino(g, look, { walk: 0, mouth: 0.4, flash: false });
    return cv;
  });

/** A pterodactyl facing right, its feet at (0, 0). `flap` is -1 to 1 in the air; null when it sits with folded wings. */
export function drawPtero(c: CanvasRenderingContext2D, flap: number | null, life: number): void {
  const skin = '#a8764a';
  const web = '#c98f5c';
  const dark = '#5c3d26';
  const wing = (near: boolean) => {
    if (flap === null) {
      solid(c, outline([[8, -40], [-6, -44], [-34, -22], [-44, 0], [-22, -10], [0, -14]]), near ? web : dark);
      return;
    }
    const up = -flap * 62;
    const back = near ? -14 : 12;
    solid(c, outline([[20, -32], [back + 6, -34 + up * 0.7], [back - 34, -30 + up * 1.25], [back - 92, -22 + up], [back - 58, -16 + up * 0.5], [back - 40, -8 + up * 0.2], [-22, -18]]), near ? web : dark);
    c.strokeStyle = 'rgba(50,26,10,0.4)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (const [x, k] of [[back - 60, 0.85], [back - 38, 0.7], [back - 20, 0.5]]) {
      c.moveTo(10, -30);
      c.quadraticCurveTo((10 + x) / 2, -30 + up * k, x, -18 + up * k * 0.8);
    }
    c.stroke();
  };
  wing(false);
  if (flap === null) for (const x of [-4, 6]) solid(c, tube([[x, -16], [x + 2, -8], [x + 1, 0]], [5, 3.6, 3]), dark);
  solid(c, tube([[-44, -18], [-22, -23], [4, -28], [22, -36], [32, -48]], [2, 10, 19, 14, 9]), skin);
  // A long crest behind the head and a longer beak in front.
  solid(c, outline([[34, -58], [18, -72], [4, -76], [20, -60], [32, -50]]), '#c8482a');
  solid(c, outline([[26, -50], [30, -59], [42, -60], [58, -54], [84, -44], [58, -46], [40, -44], [30, -44]]), skin);
  solid(c, outline([[36, -47], [56, -45.4], [78, -42.6], [54, -40], [38, -42]]), dark);
  eyeball(c, 39, -53.5, 2.4, '#e0a41e', true);
  c.save();
  c.translate(0, Math.sin(life * 2) * 0.4);
  wing(true);
  c.restore();
}

/** A treasure chest; `open` once it has been emptied. */
export function drawChest(c: CanvasRenderingContext2D, open: boolean): void {
  const wood = '#8a5228';
  const gold = '#d9a520';
  if (!open) glow(c, 0, -18, 62, '#ffd860', 0.5);
  solid(c, outline([[-28, -20], [28, -20], [30, -20], [27, 0], [26, 1], [-26, 1], [-27, 0], [-30, -20]]), wood);
  if (open) {
    solid(c, outline([[-28, -22], [-30, -44], [-22, -50], [22, -50], [30, -44], [28, -22]]), '#4e2c14');
  } else {
    solid(c, outline([[-30, -20], [-31, -34], [-20, -44], [20, -44], [31, -34], [30, -20]]), wood);
    solid(c, outline([[-6, -26], [6, -26], [7, -14], [0, -10], [-7, -14]]), gold);
  }
  for (const x of [-20, 20]) solid(c, tube([[x, 0], [x, open ? -20 : -42]], [5, 5]), gold);
}

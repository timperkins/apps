// All the art is drawn with canvas shapes: cartoony, original and no image files.
// Each draw function puts the character's feet at (0, 0), facing right.

export interface DinoLook {
  body: string;
  belly: string;
  spikes: string | null;
  stripes: string | null;
  crown: boolean;
}

/** The player's look for each morph (0 = no morph yet). */
export const MORPH_LOOKS: DinoLook[] = [
  { body: '#5cbf4a', belly: '#c9ec8f', spikes: null, stripes: null, crown: false },
  { body: '#23a99a', belly: '#a8f0dc', spikes: '#ff9a3c', stripes: null, crown: false },
  { body: '#3a74e0', belly: '#b9d4ff', spikes: '#ffd23c', stripes: '#2a55b0', crown: false },
  { body: '#8a4fd8', belly: '#e2c9ff', spikes: '#ffd23c', stripes: '#6a33b0', crown: true },
];

export const HELPER_LOOK: DinoLook = { body: '#f2a33a', belly: '#ffe2a8', spikes: null, stripes: '#d9822a', crown: false };

export interface DinoPose {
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

  // Spikes along the back.
  if (look.spikes) {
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
  // Eye.
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(12, -4, 6, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#1d2a1a';
  c.beginPath();
  c.arc(14, -4, 3, 0, Math.PI * 2);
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
export function humanLookFor(kind: 'normal' | 'strong' | 'gold', look: HumanLook): HumanLook {
  if (kind === 'gold') return GOLD_LOOK;
  if (kind === 'strong') return { ...look, shirt: STRONG_LOOK_SHIRT, hat: '#5b5f66' };
  return look;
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

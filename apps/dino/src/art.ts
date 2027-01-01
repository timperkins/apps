import { urlOf } from './icons';
import { eyeball, fillOf, glow, blend, outline, person, puff, solid, tube, coin } from './real';

// All the art is painted with canvas code: lifelike hides, skin and stone, and no image files.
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
  /** A running clock, for breathing and blinking. */
  life?: number;
  /** Paints single scales, wrinkles and warm breath. For the dinos you look at most. */
  detail?: boolean;
  /** Seconds of walking, drives the leg swing (0 when standing). */
  walk: number;
  /** 0..1, how far the mouth is open. */
  mouth: number;
  /** True for a white flash when hurt. */
  flash: boolean;
}

/** Mixes a play colour with earth tones so it reads as a real animal's hide. */
const natural = (color: string) => blend(color, '#5e5644', 0.42);

export function drawDino(c: CanvasRenderingContext2D, look: DinoLook, pose: DinoPose): void {
  const phase = pose.walk * 12;
  const bob = pose.walk ? Math.abs(Math.sin(phase)) * 2 : 0;
  const swing = pose.walk ? Math.sin(phase) * 0.6 : 0;
  const base = pose.flash ? '#f4e6e0' : natural(look.body);
  const hide = (col: string) => fillOf(c, 'leather', 0, 0, 34, col);
  const skin = hide(base);
  const far = hide(blend(base, '#1a1712', 0.38));
  const pale = pose.flash ? '#ffffff' : blend(look.belly, '#d8c8a0', 0.45);
  const wag = Math.sin(phase * 0.5) * 3;
  c.save();
  c.lineJoin = 'round';
  c.translate(0, -bob);
  const life = pose.life ?? 0;
  // The chest rises and falls, slower at rest.
  const breath = Math.sin(life * (pose.walk ? 5 : 2.2));

  const leg = (hx: number, a: number, near: boolean) => {
    const hy = -34;
    const lift = pose.walk ? Math.max(0, -Math.cos(phase + (near ? 0 : Math.PI))) * 5 : 0;
    const fy = bob - lift;
    const kx = hx + Math.sin(a) * 17 + 6;
    const ax = hx + Math.sin(a) * 29 - 4;
    const tx = ax + 5;
    const fill = near ? skin : far;
    solid(c, tube([[hx, hy], [kx, hy + 15], [ax, hy + 26.5], [tx, fy - 2]], [19, 12.5, 7, 6.2]), fill, 4);
    solid(c, outline([[tx - 5, fy - 4], [tx + 5, fy - 4.4], [tx + 11, fy - 1], [tx + 10, fy + 1], [tx - 5, fy + 1]]), fill, 1.8);
    c.fillStyle = '#2b2620';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(tx + 3.8 + i * 3, fy - 1.4);
      c.lineTo(tx + 8.8 + i * 2.8, fy + 1.2);
      c.lineTo(tx + 4.2 + i * 2.5, fy + 1);
      c.fill();
    }
  };

  leg(-4, -swing, false);
  const body = tube([[-68, -40 + wag], [-44, -45 + wag * 0.5], [-20, -45], [0, -45], [15, -54], [22, -66]], [2, 9, 21, 30 + breath * 0.9, 23 + breath * 0.6, 17]);
  if (look.kind === 'spino') {
    // A tall skin sail held up by long spines.
    const sail = outline([[-46, -46], [-36, -66], [-20, -84], [-4, -90], [10, -82], [17, -62], [6, -48], [-20, -46]]);
    solid(c, sail, hide(pose.flash ? '#ffffff' : blend(look.spikes ?? look.body, '#7a3a22', 0.4)), 5, 0.2);
    c.save();
    c.clip(sail);
    c.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      c.strokeStyle = i % 2 ? 'rgba(20,8,4,0.45)' : 'rgba(255,230,180,0.3)';
      c.beginPath();
      c.moveTo(-38 + i * 6, -44);
      c.quadraticCurveTo(-36 + i * 6, -70, -40 + i * 7, -94);
      c.stroke();
    }
    c.restore();
  } else if (look.kind === 'stego') {
    const plate = hide(pose.flash ? '#ffffff' : blend(look.spikes ?? look.body, '#6a4a2a', 0.35));
    for (const [x, y, h] of [[-46, -48, 13], [-33, -55, 20], [-17, -59, 25], [0, -62, 21], [13, -72, 14]]) solid(c, outline([[x - 6, y + 6], [x - 9, y - h * 0.45], [x, y - h * 1.15], [x + 9, y - h * 0.4], [x + 6, y + 6]]), plate, 3.4);
  } else if (look.spikes) {
    const spike = hide(pose.flash ? '#ffffff' : blend(look.spikes, '#6a4a2a', 0.35));
    const at: [number, number, number][] = [[-50, -47, 7], [-38, -52, 10], [-26, -56, 13], [-13, -60, 14], [0, -63, 13], [10, -72, 10]];
    for (const [x, y, h] of at) solid(c, outline([[x - 4.6, y + 5], [x - 5, y - h * 0.4], [x - 2, y - h], [x + 4.4, y - h * 0.2], [x + 4.6, y + 5]]), spike, 2.4);
  }
  solid(c, body, skin, 11);
  c.save();
  c.clip(body);
  puff(c, 10, -32, 18, pale, 0.75);
  puff(c, 17, -52, 12, pale, 0.4);
  // Bands across the back, stronger on striped dinos.
  c.fillStyle = look.stripes && !pose.flash ? blend(look.stripes, '#1a120a', 0.5) : 'rgba(20,14,8,0.26)';
  c.globalAlpha = look.stripes ? 0.6 : 1;
  for (let q = -62; q < 14; q += 7) {
    c.beginPath();
    c.moveTo(q - 2.6, -68);
    c.quadraticCurveTo(q + 1, -55, q - 4, -42);
    c.quadraticCurveTo(q + 4, -55, q + 2.6, -68);
    c.fill();
  }
  c.globalAlpha = 1;
  // The underside is in shade, and daylight catches the top of the back.
  puff(c, -6, -27, 24, '#0c0906', 0.42);
  puff(c, -12, -62, 20, '#fff2cf', 0.2);
  if (pose.detail) {
    const up = new Path2D();
    const down = new Path2D();
    for (let row = 0; row < 13; row++) {
      for (let col = 0; col < 24; col++) {
        const x = -62 + col * 3.9 + (row % 2) * 1.95;
        const y = -74 + row * 3.5;
        up.moveTo(x - 1.5, y);
        up.quadraticCurveTo(x, y - 1.8, x + 1.5, y);
        down.moveTo(x - 1.5, y + 0.7);
        down.quadraticCurveTo(x, y + 2.2, x + 1.5, y + 0.7);
      }
    }
    c.lineWidth = 0.55;
    c.strokeStyle = 'rgba(255,246,214,0.2)';
    c.stroke(up);
    c.strokeStyle = 'rgba(8,6,2,0.34)';
    c.stroke(down);
    // Skin folds where the neck and the thigh bend.
    c.strokeStyle = 'rgba(8,5,2,0.42)';
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.moveTo(6 + i * 4, -62 - i * 3);
      c.quadraticCurveTo(13 + i * 4, -54 - i * 3, 24 + i * 2, -52 - i * 4);
    }
    c.moveTo(-14, -52);
    c.quadraticCurveTo(-18, -38, -8, -29);
    c.stroke();
  }
  c.restore();

  if (look.kind === 'raptor') {
    // Shaggy feathers down the neck and at the end of the tail.
    c.lineCap = 'round';
    const dark = blend(base, '#1c120a', 0.55);
    for (let i = 0; i < 46; i++) {
      const u = i / 46;
      const tail = i % 3 === 0;
      const x = tail ? -68 + u * 22 : 22 - u * 44;
      const y = tail ? -41 + wag * (1 - u * 0.5) : -78 + u * 20;
      c.strokeStyle = i % 2 ? dark : blend(base, '#ffe2b0', 0.35);
      c.lineWidth = 1.7;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x - 6, y - 4, x - 11 - (i % 5), y + (tail ? -5 + (i % 4) * 4 : (i % 4) * 2 - 3));
      c.stroke();
    }
  }
  // The lower jaw swings open to bite.
  c.save();
  c.translate(20, -64);
  c.rotate(0.1 + pose.mouth * 0.5);
  solid(c, outline([[-4, -3], [12, -1], [27, 0], [28, 4], [16, 7], [0, 6]]), far, 3);
  if (pose.mouth > 0.1) {
    c.fillStyle = '#8c3a3a';
    c.beginPath();
    c.ellipse(13, -1.4, 11, 2.2, 0, 0, Math.PI * 2);
    c.fill();
  }
  teeth(c, 10, 0.4, 6, 3, -3.6);
  c.restore();
  teeth(c, 26, -66, 8, 2.8, 5.4);
  solid(c, outline([[13, -72], [20, -82], [31, -81], [36, -78], [48, -75], [51, -69], [48, -65], [34, -64], [22, -62], [14, -64]]), skin, 6);
  solid(c, tube([[25, -80.4], [33, -78]], [3, 2]), far, 1.2);
  if (look.kind === 'carno') {
    const horn = blend('#d8c8a0', '#4a3a24', 0.25);
    solid(c, tube([[23, -80], [24, -88], [30, -93]], [6, 4.4, 1]), horn, 2, 0.3);
    solid(c, tube([[29, -80], [32, -86], [38, -89]], [4.6, 3.2, 0.9]), horn, 1.6, 0.3);
  } else if (look.kind === 'crest') {
    const fan = outline([[17, -79], [16, -92], [25, -100], [37, -95], [43, -80], [33, -79]]);
    solid(c, fan, hide(blend('#d8452e', '#5a2a1a', 0.25)), 3, 0.25);
    c.strokeStyle = 'rgba(255,215,120,0.45)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.moveTo(23 + i * 4, -80);
      c.lineTo(20 + i * 5.4, -94 + Math.abs(i - 1) * 2);
    }
    c.stroke();
  }
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillRect(46.6, -73, 1.8, 1.2);
  if (life && life % 3.7 < 0.13) {
    c.strokeStyle = 'rgba(10,8,4,0.8)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(27.8, -75.6);
    c.quadraticCurveTo(30, -74.4, 32.2, -75.8);
    c.stroke();
  } else eyeball(c, 30, -76, 2.1, '#e0a41e', true);
  if (pose.detail) {
    // Cheek muscle, lip line, bumps along the snout, and breath from the nose.
    puff(c, 22, -70, 7, '#fff0cc', 0.22);
    c.strokeStyle = 'rgba(8,5,2,0.5)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(24, -66.4);
    c.quadraticCurveTo(36, -68.4, 49, -66.6);
    c.stroke();
    c.fillStyle = 'rgba(8,6,2,0.32)';
    for (let i = 0; i < 6; i++) c.fillRect(36 + i * 2.2, -76.6 + i * 0.55, 1.1, 0.9);
    const out = (life * 0.35) % 1;
    if (!pose.walk) puff(c, 53 + out * 14, -72 + out * 3, 3 + out * 6, '#ffffff', 0.22 * (1 - out));
  }
  if (look.crown) {
    solid(c, outline([[14, -80], [11, -94], [17, -88], [21, -98], [25, -88], [32, -94], [30, -80], [22, -78]]), '#d9a520', 3, 0.6);
    for (const [x, col] of [[16, '#b3202a'], [22, '#2457b8'], [28, '#1f8a4c']] as const) solid(c, outline([[x - 1.5, -83], [x, -85], [x + 1.5, -83], [x, -81]]), col, 1, 0.7);
  }
  // The small two-fingered arm.
  const reach = Math.sin(phase) * 2 + pose.mouth * -3;
  solid(c, tube([[13, -47], [17, -39], [24, -39 + reach]], [6.4, 4.6, 2.8]), skin, 2);
  c.strokeStyle = '#2b2620';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(24, -39 + reach);
  c.lineTo(27, -36 + reach);
  c.moveTo(24, -39 + reach);
  c.lineTo(28, -38.4 + reach);
  c.stroke();
  leg(2, swing, true);
  c.restore();
}

/** A row of teeth; a negative length points them up. */
function teeth(c: CanvasRenderingContext2D, x: number, y: number, n: number, gap: number, len: number): void {
  c.fillStyle = '#efe6cf';
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.moveTo(x + i * gap, y);
    c.lineTo(x + i * gap + gap * 0.45, y + len * (i % 2 ? 0.8 : 1));
    c.lineTo(x + i * gap + gap * 0.92, y);
    c.fill();
  }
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
/** How many different outfits get painted. */
const CREW = 20;
/** Many look numbers share an outfit, so a big crowd still draws fast. */
const outfit = (n: number) => (Math.abs(Math.floor(n)) % CREW) * 37;
const lookCache = new Map<number, HumanLook>();
/** The look for a number, so a host can tell other players which look a human has. */
export function humanLook(n: number): HumanLook {
  n = outfit(n);
  let look = lookCache.get(n);
  if (!look) {
    let k = n % HUMAN_LOOKS;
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

/** A hunter with a wooden club, painted straight onto the canvas. */
function paintHuman(c: CanvasRenderingContext2D, look: HumanLook, phase: number, stride: number, swingClub: number, flash: boolean): void {
  const f = (col: string) => (flash ? '#ffe9e2' : col);
  const metal = look.hat === '#5b5f66';
  const reach = swingClub > 0.25 && swingClub < 0.75;
  const hand = person(
    c,
    0,
    0,
    62,
    { shirt: f(blend(look.shirt, '#6a6258', 0.25)), pants: f(look.pants), skin: f(look.skin), hat: metal ? 'helmet' : 'safari', hatColor: f(blend(look.hat, '#8a7a5c', metal ? 0 : 0.35)), head: 1.5 },
    { face: 1, walk: phase, stride, pose: reach ? 'aim' : swingClub > 0 && swingClub <= 0.25 ? 'throw' : 'walk' },
  );
  c.save();
  c.translate(hand[0] * 0.62, hand[1] * 0.62);
  c.rotate(-0.5 + swingClub * 1.9);
  solid(c, tube([[0, 5], [0, -10], [0, -22], [0, -29]], [3.4, 4.4, 9, 7]), fillOf(c, 'bark', 0, 0, 16, f('#9a6c3e')), 2.6);
  c.restore();
}

// Crowds can be over a hundred strong, so each look is painted once per step of the walk and reused.
const HUMAN_W = 110;
const HUMAN_H = 110;
const STEPS = 6;
const painted = new Map<string, HTMLCanvasElement>();
export function drawHuman(c: CanvasRenderingContext2D, look: HumanLook, walk: number, swingClub: number, flash: boolean): void {
  const step = walk ? Math.floor(((walk * 14) / (Math.PI * 2)) * STEPS) % STEPS : -1;
  const club = Math.round(Math.max(0, Math.min(1, swingClub)) * 4);
  const key = `${look.shirt}${look.skin}${look.hat}${look.pants}${step}|${club}|${flash}`;
  let pic = painted.get(key);
  if (!pic) {
    if (painted.size > 420) for (const k of [...painted.keys()].slice(0, 140)) painted.delete(k);
    pic = document.createElement('canvas');
    pic.width = HUMAN_W * 1.6;
    pic.height = HUMAN_H * 1.6;
    const g = pic.getContext('2d')!;
    g.setTransform(1.6, 0, 0, 1.6, 80, 160);
    paintHuman(g, look, (Math.max(0, step) / STEPS) * Math.PI * 2, step < 0 ? 0 : 0.8, club / 4, flash);
  } else painted.delete(key);
  painted.set(key, pic);
  c.drawImage(pic, -50, -100, HUMAN_W, HUMAN_H);
}

/** A roasted drumstick. */
export function drawMeat(c: CanvasRenderingContext2D, size = 1): void {
  c.save();
  c.scale(size, size);
  c.rotate(-0.5);
  solid(c, tube([[2, 0], [15, 0]], [4.6, 3.6]), '#e9dcc0', 1.6);
  solid(c, outline([[14, -1], [16, -5], [20, -4], [19, 0], [20, 4], [16, 5], [14, 1]]), '#efe4cb', 1.8);
  solid(c, outline([[-14, 0], [-10, -8], [-1, -8.6], [6, -3.4], [7, 0], [6, 3.4], [-1, 8.6], [-10, 8]]), fillOf(c, 'leather', 0, 0, 14, '#9a4a1e'), 4.6, 0.4);
  puff(c, -6, -4, 4, '#ffd9a0', 0.55);
  c.restore();
}

/** The game's coin: struck gold with an R in it. */
export function drawCoin(c: CanvasRenderingContext2D, r: number): void {
  coin(c, 0, 0, r);
  c.font = `900 ${Math.round(r * 1.15)}px Georgia, serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgba(255,244,190,0.9)';
  c.fillText('R', r * 0.05, r * 0.11);
  c.fillStyle = '#7a4d06';
  c.fillText('R', 0, r * 0.06);
}

const picture = (cls: string, px: number, py: number, draw: (g: CanvasRenderingContext2D) => void) => {
  if (typeof document === 'undefined') return '';
  const src = urlOf(`dino-${cls}`, () => {
    const cv = document.createElement('canvas');
    cv.width = px;
    cv.height = py;
    const g = cv.getContext('2d')!;
    g.translate(px / 2, py / 2);
    draw(g);
    return cv;
  });
  return `<img class="${cls}" src="${src}" alt="">`;
};
export const COIN_PIC = picture('coin', 96, 96, (g) => drawCoin(g, 42));
export const MEAT_PIC = picture('meat', 128, 96, (g) => {
  g.translate(-7, 3);
  drawMeat(g, 3.2);
});

/** The name of the game cut from stone, with claw marks across it. */
export const LOGO_PIC = picture('logo', 1080, 480, (g) => {
  g.textAlign = 'center';
  g.lineJoin = 'round';
  const carve = (text: string, y: number, size: number, mat: 'rock', color: string) => {
    g.font = `900 ${size}px Fredoka, system-ui, sans-serif`;
    for (let i = 16; i > 0; i--) {
      g.fillStyle = i > 14 ? 'rgba(0,0,0,0.35)' : `rgb(${46 - i},${38 - i},${30 - i})`;
      g.fillText(text, i * 0.5, y + i);
    }
    g.fillStyle = fillOf(g, mat, 0, 0, 260, color);
    g.fillText(text, 0, y);
    const shine = g.createLinearGradient(0, y - size * 0.75, 0, y);
    shine.addColorStop(0, 'rgba(255,246,214,0.6)');
    shine.addColorStop(0.45, 'rgba(255,246,214,0.05)');
    shine.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = shine;
    g.fillText(text, 0, y);
    g.strokeStyle = 'rgba(255,248,224,0.55)';
    g.lineWidth = 2.5;
    g.strokeText(text, 0, y - 1);
  };
  carve('Dino!!!', 40, 290, 'rock', '#c9ab7a');
  carve('ROAR', 200, 140, 'rock', '#ff8a3a');
});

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
/** The boss is far bigger than the crowd, so it is painted fresh to stay sharp. */
export function drawBoss(c: CanvasRenderingContext2D, map: number, walk: number, swingClub: number, flash: boolean): void {
  paintHuman(c, BOSS_LOOKS[map] ?? BOSS_LOOKS[0], walk * 9, walk ? 0.8 : 0, swingClub, flash);
}

/** The warm light around a glowing gold human. */
export function drawGoldGlow(c: CanvasRenderingContext2D, t: number): void {
  glow(c, 0, -34, 46, '#ffd860', 0.6 + Math.sin(t * 5) * 0.15);
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + i * 2.1;
    glow(c, Math.cos(a) * 22, -40 + Math.sin(a * 1.3) * 26, 5 + Math.sin(t * 8 + i) * 2, '#fff6c2', 0.9);
  }
}

/** Big shoulders for strong humans, drawn over the body. */
export function drawMuscles(c: CanvasRenderingContext2D, skin: string, flash: boolean): void {
  solid(c, outline([[-6, -45], [2, -47], [6, -43], [4, -34], [-2, -32], [-7, -38]]), flash ? '#ffe9e2' : skin, 3.4, 0.25);
}

/**
 * A dino turret: a stone post with a big dinosaur head on top that breathes fire.
 * (0, 0) is the bottom of the post. `aim` is the angle the head points at.
 */
export function drawDinoTurret(c: CanvasRenderingContext2D, aim: number, firing: boolean, t: number): void {
  c.save();
  c.lineJoin = 'round';
  // The post is built from three courses of weathered stone.
  for (let i = 0; i < 3; i++) {
    const y = -11 * i;
    const w = 19 - i * 1.6;
    solid(c, outline([[-w, y], [-w, y - 9], [-w + 3, y - 11], [w - 3, y - 11], [w, y - 9], [w, y]]), fillOf(c, 'rock', i * 9, i * 5, 30, '#a59d8e'), 4);
  }
  solid(c, outline([[-22, -31], [-22, -38], [-18, -41], [18, -41], [22, -38], [22, -31]]), fillOf(c, 'stone', 0, 0, 30, '#bab09c'), 4);

  // The head turns toward its target. Flip it so it never ends up upside down.
  c.translate(0, -50);
  c.rotate(aim);
  if (Math.cos(aim) < 0) c.scale(1, -1);
  const green = natural('#4cb544');
  const skin = fillOf(c, 'leather', 0, 0, 30, green);
  const dark = fillOf(c, 'leather', 0, 0, 30, blend(green, '#1a1712', 0.35));
  c.save();
  c.translate(-6, 4);
  c.rotate(firing ? 0.35 + Math.sin(t * 30) * 0.05 : 0.08);
  solid(c, outline([[0, -2], [20, -2], [36, -1], [37, 5], [24, 9], [2, 10]]), dark, 3.4);
  teeth(c, 10, -1.6, 6, 4, -5);
  c.restore();
  if (firing) glow(c, 26, 4, 24, '#ff9a30', 0.9);
  teeth(c, 6, 1, 8, 4.2, 6);
  for (let i = 0; i < 3; i++) solid(c, outline([[-18 + i * 9, -13 - i * 3], [-23 + i * 9, -29 - i * 3], [-8 + i * 9, -20 - i * 2]]), fillOf(c, 'leather', 0, 0, 20, '#b0713a'), 2.4);
  solid(c, outline([[-19, 7], [-20, -12], [-8, -23], [6, -24], [15, -19], [34, -14], [42, -8], [41, 1], [26, 3], [-6, 5]]), skin, 7);
  solid(c, tube([[3, -20], [17, -15]], [4.4, 3]), dark, 1.6);
  eyeball(c, 11, -13, 3.2, firing ? '#ff4a10' : '#e0a41e', true);
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.beginPath();
  c.ellipse(37, -9, 2.2, 1.3, 0.4, 0, Math.PI * 2);
  c.fill();
  if (firing) {
    const p = (t * 3) % 1;
    puff(c, 38 + p * 8, -16 - p * 14, 5 + p * 7, '#4a4640', 0.5 * (1 - p));
  }
  c.restore();
}

/** The flame a dino turret breathes, drawn from the mouth along +x. */
export function drawFlame(c: CanvasRenderingContext2D, len: number, t: number): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const cols = ['#e03a08', '#ff7a18', '#ffd070'];
  for (let layer = 0; layer < 3; layer++) {
    const w = 1 - layer * 0.28;
    for (let i = 0; i < 14; i++) {
      const k = (i / 14 + t * 2.4) % 1;
      const r = (8 + k * 34) * w * (0.85 + Math.sin(t * 40 + i * 3) * 0.15);
      puff(c, 30 + k * len * w, Math.sin(t * 25 + i * 1.7) * k * 9, r, cols[layer], (1 - k) * 0.75);
    }
  }
  c.restore();
}

/** An egg with its bottom at (0, 0). `crack` goes from 0 to 1 as it gets ready to hatch. */
export function drawEgg(c: CanvasRenderingContext2D, look: number, crack: number): void {
  const spot = BABY_LOOKS[look % BABY_LOOKS.length].body;
  const shell = outline([[-11, -8], [-9, -20], [0, -31], [9, -20], [11, -8], [5, 1], [-5, 1]]);
  solid(c, shell, fillOf(c, 'stone', 0, 0, 60, '#f3ead6'), 6, 0.35);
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
  solid(c, outline([[-13, 1], [-11, -11], [0, -18], [12, -10], [13, 1], [8, -3], [4, 2], [-1, -3], [-6, 2]]), '#f3ead6', 4, 0.35);
  puff(c, -3, -10, 4, BABY_LOOKS[look % BABY_LOOKS.length].body, 0.9);
  puff(c, 6, -6, 3, BABY_LOOKS[look % BABY_LOOKS.length].body, 0.9);
  c.restore();
}

const silhouettes = new Map<string, HTMLCanvasElement>();
/** The long shadow a body throws away from the low sun. Its feet are at (0, 0). */
export function castShadow(c: CanvasRenderingContext2D, who: 'dino' | 'human', sx: number, sy: number): void {
  let img = silhouettes.get(who);
  if (!img) {
    img = document.createElement('canvas');
    img.width = 160;
    img.height = 110;
    const g = img.getContext('2d')!;
    g.translate(80, 104);
    if (who === 'dino') drawDino(g, HELPER_LOOK, { walk: 0, mouth: 0, flash: false });
    else drawHuman(g, humanLook(0), 0, 0, false);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#0a0806';
    g.fillRect(0, 0, 160, 110);
    silhouettes.set(who, img);
  }
  c.save();
  c.globalAlpha *= 0.3;
  // The sun is up and to the left, so the shadow lies down to the right.
  c.transform(1, 0, -0.75, -0.42, 0, 0);
  c.scale(sx, sy);
  c.drawImage(img, -80, -104);
  c.restore();
}

/** A dino's head as a picture, for lists. */
export const dinoFace = (look: DinoLook, n: number): string =>
  urlOf(`face${n}`, () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    g.setTransform(2, 0, 0, 2, 2, 206);
    drawDino(g, look, { walk: 0, mouth: 0.4, flash: false, detail: true });
    return cv;
  });

/** A pterodactyl facing right, its feet at (0, 0). `flap` is -1 to 1 in the air; null when it sits with folded wings. */
export function drawPtero(c: CanvasRenderingContext2D, flap: number | null, life: number): void {
  const skin = fillOf(c, 'leather', 0, 0, 40, '#a8764a');
  const web = fillOf(c, 'leather', 0, 0, 60, '#c98f5c');
  const dark = fillOf(c, 'leather', 0, 0, 40, '#5c3d26');
  const wing = (near: boolean) => {
    if (flap === null) {
      solid(c, outline([[8, -40], [-6, -44], [-34, -22], [-44, 0], [-22, -10], [0, -14]]), near ? web : dark, 4);
      return;
    }
    const up = -flap * 62;
    const back = near ? -14 : 12;
    solid(c, outline([[20, -32], [back + 6, -34 + up * 0.7], [back - 34, -30 + up * 1.25], [back - 92, -22 + up], [back - 58, -16 + up * 0.5], [back - 40, -8 + up * 0.2], [-22, -18]]), near ? web : dark, 6);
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
  if (flap === null) for (const x of [-4, 6]) solid(c, tube([[x, -16], [x + 2, -8], [x + 1, 0]], [5, 3.6, 3]), dark, 1.6);
  solid(c, tube([[-44, -18], [-22, -23], [4, -28], [22, -36], [32, -48]], [2, 10, 19, 14, 9]), skin, 6);
  // A long crest behind the head and a longer beak in front.
  solid(c, outline([[34, -58], [18, -72], [4, -76], [20, -60], [32, -50]]), fillOf(c, 'leather', 0, 0, 30, '#c8482a'), 3, 0.25);
  solid(c, outline([[26, -50], [30, -59], [42, -60], [58, -54], [84, -44], [58, -46], [40, -44], [30, -44]]), skin, 3.4);
  solid(c, outline([[36, -47], [56, -45.4], [78, -42.6], [54, -40], [38, -42]]), dark, 1.6);
  eyeball(c, 39, -53.5, 2.4, '#e0a41e', true);
  c.save();
  c.translate(0, Math.sin(life * 2) * 0.4);
  wing(true);
  c.restore();
}

/** A treasure chest; `open` once it has been emptied. */
export function drawChest(c: CanvasRenderingContext2D, open: boolean): void {
  const wood = fillOf(c, 'wood', 0, 0, 40, '#8a5228');
  const gold = '#d9a520';
  if (!open) glow(c, 0, -18, 62, '#ffd860', 0.5);
  solid(c, outline([[-28, -20], [28, -20], [30, -20], [27, 0], [26, 1], [-26, 1], [-27, 0], [-30, -20]]), wood, 5);
  if (open) {
    solid(c, outline([[-28, -22], [-30, -44], [-22, -50], [22, -50], [30, -44], [28, -22]]), fillOf(c, 'wood', 0, 0, 40, '#4e2c14'), 5);
  } else {
    solid(c, outline([[-30, -20], [-31, -34], [-20, -44], [20, -44], [31, -34], [30, -20]]), wood, 5);
    solid(c, outline([[-6, -26], [6, -26], [7, -14], [0, -10], [-7, -14]]), gold, 2, 0.5);
  }
  for (const x of [-20, 20]) solid(c, tube([[x, 0], [x, open ? -20 : -42]], [5, 5]), gold, 1.8, 0.4);
}

import { blend, eyeball, fillOf, glow, outline, puff, shadow, solid, tube } from '../../../shared/real';
import { painting, urlOf } from '../../../shared/icons';

// Alien customers, drawn from a number so every device draws the same alien.

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

const NAMES_A = ['Zor', 'Bli', 'Qua', 'Glo', 'Fiz', 'Mub', 'Yop', 'Kri', 'Splo', 'Vex', 'Nub', 'Tri'];
const NAMES_B = ['p', 'bo', 'x', 'rk', 'zle', 'nk', 'mo', 'ff', 'gg', 'lu', 'tz', 'ble'];

export function alienName(seed: number): string {
  const r = rng(seed + 7);
  return NAMES_A[Math.floor(r() * NAMES_A.length)] + NAMES_B[Math.floor(r() * NAMES_B.length)];
}

export type Mood = 'happy' | 'ok' | 'grumpy' | 'mad';

/** The customer as an <img>, painted like a real creature and kept for the next time. */
export function alienPicture(seed: number, mood: Mood): string {
  const u = urlOf(`alien${seed}${mood}`, () => painting(224, (c) => paintAlien(c, seed, mood), 0.94));
  return `<img src="${u}" alt="" draggable="false">`;
}

function paintAlien(c: CanvasRenderingContext2D, seed: number, mood: Mood) {
  const r = rng(seed);
  const color = ['#5f8f3c', '#a84a78', '#3f7f96', '#b8743a', '#7a5aa8', '#4a8f78', '#a8443a', '#8a8a3c'][Math.floor(r() * 8)];
  const shape = Math.floor(r() * 3);
  const eyes = 1 + Math.floor(r() * 3);
  const feelers = Math.floor(r() * 3);
  const spots = r() < 0.5;
  const dark = blend(color, '#0c0810', 0.45);
  const pale = blend(color, '#fff0d8', 0.55);
  const skin = fillOf(c, spots ? 'leather' : 'snow', 0, 0, 34, color);
  const limb = fillOf(c, spots ? 'leather' : 'snow', 0, 0, 24, blend(color, '#0c0810', 0.18));
  shadow(c, 0, 46, 36, 6, 0.6);
  if (feelers)
    for (const s of feelers === 1 ? [0] : [-1, 1]) {
      solid(c, tube([[s * 9, -26], [s * 13, -38], [s * 20, -45]], [6, 4, 4]), limb, 2);
      glow(c, s * 20, -46, 9, '#ffd88a', 0.6);
      solid(c, outline([[s * 20 - 5, -46], [s * 20, -51], [s * 20 + 5, -46], [s * 20, -41]]), pale, 2, 0.5);
    }
  // arms resting on the counter, with three fingers
  for (const s of [-1, 1]) {
    solid(c, tube([[s * 24, 14], [s * 40, 24], [s * 32, 41]], [12, 10, 8]), limb, 4);
    for (let i = -1; i < 2; i++) solid(c, tube([[s * 32, 41], [s * (31 - i * 5), 47]], [5, 3.4]), limb, 1.4);
  }
  let body: Path2D;
  if (shape === 0) body = outline([[-20, -28], [20, -28], [37, 0], [36, 34], [20, 48], [-20, 48], [-36, 34], [-37, 0]]);
  else if (shape === 1) body = outline([[-13, -40], [13, -40], [25, -14], [22, 6], [36, 34], [26, 50], [-26, 50], [-36, 34], [-22, 6], [-25, -14]]);
  else {
    for (let i = -2; i < 3; i++) solid(c, tube([[i * 11, 26], [i * 14, 40], [i * 15 + 3, 49]], [14, 10, 5]), limb, 3);
    body = outline([[-18, -34], [18, -34], [40, -8], [32, 26], [18, 40], [-18, 40], [-32, 26], [-40, -8]]);
  }
  solid(c, body, skin, 15, 0.22);
  c.save();
  c.clip(body);
  puff(c, 0, 40, 26, pale, 0.55);
  // creases and blotches
  c.strokeStyle = dark;
  c.globalAlpha = 0.35;
  c.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-20 + i, 24 + i * 6);
    c.quadraticCurveTo(0, 29 + i * 6, 20 - i, 24 + i * 6);
    c.stroke();
  }
  c.globalAlpha = 1;
  if (spots) for (let i = 0; i < 12; i++) puff(c, (r() - 0.5) * 66, (r() - 0.5) * 84, 3 + r() * 6, i % 3 ? dark : pale, 0.55);
  c.restore();
  const ey = shape === 1 ? -14 : -8;
  const er = eyes === 1 ? 12 : eyes === 2 ? 8.6 : 7;
  const iris = ['#c79a2a', '#3c8fb8', '#8ab02c', '#c0502c'][Math.floor(r() * 4)];
  for (const x of eyes === 1 ? [0] : eyes === 2 ? [-12, 12] : [-17, 0, 17]) {
    const y = ey - (eyes === 3 && x === 0 ? 6 : 0);
    puff(c, x, y, er * 1.7, dark, 0.8);
    solid(c, outline([[x - er * 1.3, y], [x, y - er * 1.35], [x + er * 1.3, y], [x, y + er * 1.35]]), skin, 2);
    c.save();
    c.beginPath();
    c.ellipse(x, y, er * 1.02, er * (mood === 'happy' ? 0.98 : mood === 'ok' ? 0.8 : 0.58), 0, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = '#e8e0d0';
    c.fillRect(x - 20, y - 20, 40, 40);
    eyeball(c, x, y, er * 0.8, iris, seed % 2 === 0);
    puff(c, x, y - er, er * 1.1, '#0a0608', 0.5);
    c.restore();
    if (mood === 'grumpy' || mood === 'mad') {
      const tilt = (mood === 'mad' ? 5 : 2.4) * (x === 0 ? 0 : Math.sign(x));
      solid(c, tube([[x - er * 1.2, y - er * 0.7 - tilt * -0.5], [x + er * 1.2, y - er * 0.7 - tilt * 0.8]], [5, 5]), limb, 1.6);
    }
  }
  const my = ey + (eyes === 1 ? 25 : 21);
  const mouth = new Path2D();
  if (mood === 'happy') {
    mouth.moveTo(-14, my - 4);
    mouth.quadraticCurveTo(0, my - 1, 14, my - 4);
    mouth.quadraticCurveTo(0, my + 17, -14, my - 4);
    solid(c, mouth, '#4a1018', 3, 0);
    c.save();
    c.clip(mouth);
    puff(c, 0, my + 9, 8, '#d0606a', 1);
    for (let i = -3; i < 4; i++) solid(c, outline([[i * 4.4 - 2.2, my - 6], [i * 4.4 + 2.2, my - 6], [i * 4.4 + 1.4, my + 0.5], [i * 4.4 - 1.4, my + 0.5]]), '#f2ead6', 1);
    c.restore();
  } else {
    const bend = mood === 'ok' ? 3 : mood === 'grumpy' ? -2 : -7;
    mouth.moveTo(-11, my);
    mouth.quadraticCurveTo(0, my + bend, 11, my);
  }
  c.lineCap = 'round';
  c.lineWidth = mood === 'happy' ? 1.6 : 3;
  c.strokeStyle = dark;
  c.stroke(mouth);
  if (mood === 'mad') for (const s of [-1, 1]) solid(c, outline([[s * 6 - 1.6, my - 2], [s * 6 + 1.6, my - 2], [s * 6, my - 8]]), '#f2ead6', 0.8);
}

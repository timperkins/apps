// Lifelike little pictures of the things the games show as emoji: food, animals, people and
// objects, all painted by code. A game either draws one on its canvas with `icon`, or calls
// `realize()` once and every emoji on the page that has a painting is swapped for it.
import { blend, blob, coin, eyeball, fillOf, fire, fishy, gem, glass, glow, heart, key, outline, paint, puff, shadow, solid, sphere, star, tile, tinted, tire, tree, tube, type Material } from './real';

type Pt = [number, number];

/** The canvas being painted on. Every painter works in a box from -50 to 50. */
let c: CanvasRenderingContext2D;

// ---- small brushes ----

function rnd(seed: number) {
  let s = (seed * 7919 + 13) % 233280;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}
const mat = (kind: Material, color?: string, size = 60) => fillOf(c, kind, 0, 0, size, color);
const oval = (x: number, y: number, rx: number, ry: number, rot = 0) => {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  return p;
};
const box = (x: number, y: number, w: number, h: number, r = 3) => {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
};
const poly = (pts: Pt[]) => {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)));
  p.closePath();
  return p;
};
/** A soft wet highlight. */
function shine(x: number, y: number, rx: number, ry: number, rot = -0.6, a = 0.8) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalAlpha *= a;
  c.drawImage(blob('#ffffff'), -rx * 1.4, -ry * 1.4, rx * 2.8, ry * 2.8);
  c.restore();
}
function dab(x: number, y: number, rx: number, ry: number, color: string, a = 1) {
  const old = c.globalAlpha;
  c.globalAlpha = old * a;
  c.drawImage(blob(color), x - rx, y - ry, rx * 2, ry * 2);
  c.globalAlpha = old;
}
function line(pts: Pt[], color: string, w: number) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  pts.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q)));
  c.stroke();
}
function ball(x: number, y: number, r: number, color: string, kind?: Material, gloss = 0.7) {
  c.fillStyle = kind ? mat(kind, color, 50) : color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  sphere(c, x, y, r, gloss);
  dab(x + r * 0.25, y + r * 0.72, r * 0.6, r * 0.3, blend(color, '#ffffff', 0.4), 0.35);
}
/** Marks scattered inside a shape. */
function inside(path: Path2D, n: number, seed: number, size: number, mark: (x: number, y: number, r: () => number) => void) {
  const r = rnd(seed);
  c.save();
  c.clip(path);
  for (let i = 0; i < n; i++) mark((r() - 0.5) * 2 * size, (r() - 0.5) * 2 * size, r);
  c.restore();
}
function leaf(x: number, y: number, len: number, a: number, color = '#4d7a2c', wide = 0.34) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const p = new Path2D();
  p.moveTo(0, 0);
  p.bezierCurveTo(len * 0.25, -len * wide * 1.3, len * 0.75, -len * wide, len, 0);
  p.bezierCurveTo(len * 0.75, len * wide, len * 0.25, len * wide * 1.3, 0, 0);
  solid(c, p, mat('leaves', color, 70), len * 0.12, 0.2);
  line([[0, 0], [len * 0.92, 0]], blend(color, '#e8f2c0', 0.4), len * 0.03);
  for (let i = 1; i < 5; i++) for (const s of [-1, 1]) line([[len * i * 0.17, 0], [len * (i * 0.17 + 0.12), s * len * wide * 0.65]], blend(color, '#e8f2c0', 0.25), len * 0.014);
  c.restore();
}
/** Short hairs that follow the shape of a head or body. */
function hairs(path: Path2D, color: string, seed = 1, n = 420, len = 7, size = 44) {
  const dark = blend(color, '#120a06', 0.4);
  const light = blend(color, '#fff6e4', 0.45);
  c.lineCap = 'round';
  inside(path, n, seed, size, (x, y, r) => {
    const a = Math.atan2(y + 14, x) + (r() - 0.5) * 0.7;
    c.strokeStyle = r() < 0.5 ? dark : light;
    c.globalAlpha = 0.16 + r() * 0.2;
    c.lineWidth = 0.6 + r() * 0.6;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5, x + Math.cos(a + 0.35) * len, y + Math.sin(a + 0.35) * len);
    c.stroke();
  });
  c.globalAlpha = 1;
}
/** A real animal's eye: dark, wet, with the sky in it. */
function eye(x: number, y: number, r: number, iris = '#4a2a12', slit = false) {
  dab(x, y, r * 1.7, r * 1.5, '#0c0604', 0.7);
  c.fillStyle = '#0b0705';
  c.beginPath();
  c.ellipse(x, y, r * 1.12, r, 0, 0, Math.PI * 2);
  c.fill();
  const g = c.createRadialGradient(x, y + r * 0.3, r * 0.2, x, y, r * 0.95);
  g.addColorStop(0, blend(iris, '#ffe6b0', 0.5));
  g.addColorStop(0.7, iris);
  g.addColorStop(1, '#0b0705');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r * 0.9, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#040302';
  c.beginPath();
  c.ellipse(x, y, r * (slit ? 0.2 : 0.5), r * (slit ? 0.75 : 0.5), 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.beginPath();
  c.ellipse(x - r * 0.32, y - r * 0.4, r * 0.26, r * 0.2, -0.5, 0, Math.PI * 2);
  c.fill();
}
/** A plate or bowl seen from a little above. */
function plate(y = 26, w = 44, color = '#f1efea') {
  shadow(c, 0, y + 9, w, 9, 0.5);
  solid(c, oval(0, y, w, w * 0.3), color, 5, 0.3);
  c.strokeStyle = 'rgba(60,50,50,0.28)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.ellipse(0, y - 1, w * 0.72, w * 0.19, 0, 0, Math.PI * 2);
  c.stroke();
}
function bowl(fill: string, color = '#d9d2c6', kind?: Material) {
  shadow(c, 0, 40, 36, 8, 0.55);
  const p = new Path2D();
  p.moveTo(-42, -6);
  p.bezierCurveTo(-40, 26, -24, 40, 0, 40);
  p.bezierCurveTo(24, 40, 40, 26, 42, -6);
  p.closePath();
  solid(c, p, kind ? mat(kind, color) : color, 12, 0.35);
  solid(c, oval(0, -6, 42, 13), blend(color, '#ffffff', 0.25), 3, 0.3);
  solid(c, oval(0, -5, 37, 10.5), fill, 4, 0.12);
}
function jarOf(color: string, label: string) {
  shadow(c, 0, 42, 30, 7, 0.5);
  solid(c, box(-27, -26, 54, 68, 12), color, 12, 0.35);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.fillRect(-20, -18, 5, 50);
  solid(c, box(-24, -42, 48, 15, 4), mat('metal', '#c9a04a'), 5, 0.4);
  solid(c, box(-20, -6, 40, 28, 3), mat('cloth', '#f0e6cf'), 2);
  c.fillStyle = label;
  c.beginPath();
  c.ellipse(0, 8, 9, 7, 0, 0, Math.PI * 2);
  c.fill();
}

// ---- heads ----

interface HeadLook {
  fur: string;
  ear?: 'floppy' | 'point' | 'round' | 'long' | 'none';
  inner?: string;
  muzzle?: string;
  nose?: string;
  eye?: string;
  slit?: boolean;
  /** how wide and tall the head is */
  w?: number;
  h?: number;
  snout?: number;
  marks?: () => void;
  after?: () => void;
  seed?: number;
}

/** An animal's face, looking at you. */
function head(o: HeadLook) {
  const w = o.w ?? 34;
  const h = o.h ?? 33;
  const inner = o.inner ?? '#c98a82';
  const coat = mat('fur', o.fur, 60);
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    if (o.ear === 'point') {
      solid(c, outline([[10, -26], [27, -52], [35, -44], [35, -12], [20, -14]]), coat, 6);
      solid(c, outline([[18, -27], [27, -43], [31, -34], [30, -18]]), mat('fur', inner, 40), 4);
    } else if (o.ear === 'round') {
      solid(c, oval(w * 0.8, -h * 0.8, 13, 13), coat, 5);
      solid(c, oval(w * 0.8, -h * 0.76, 7.5, 7.5), mat('fur', inner, 40), 4);
    } else if (o.ear === 'long') {
      solid(c, tube([[11, -22], [15, -40], [17, -48]], [15, 15, 7]), coat, 5);
      solid(c, tube([[12, -22], [15.5, -38], [17, -45]], [7, 8, 3]), mat('fur', inner, 40), 3);
    }
    c.restore();
  }
  const skull = outline([[-w * 0.55, -h], [w * 0.55, -h], [w * 1.08, -h * 0.35], [w, h * 0.55], [w * 0.42, h * 1.05], [-w * 0.42, h * 1.05], [-w, h * 0.55], [-w * 1.08, -h * 0.35]]);
  solid(c, skull, coat, 13, 0.16);
  if (o.marks) {
    c.save();
    c.clip(skull);
    o.marks();
    c.restore();
  }
  hairs(skull, o.fur, o.seed ?? 3);
  if (o.ear === 'floppy')
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      const p = outline([[18, -34], [32, -36], [46, -14], [44, 16], [33, 16], [28, -8]]);
      solid(c, p, mat('fur', blend(o.fur, '#2a1408', 0.38), 50), 8);
      hairs(p, blend(o.fur, '#2a1408', 0.3), 9, 260, 8, 50);
      c.restore();
    }
  const mz = o.muzzle ?? blend(o.fur, '#fff4e2', 0.6);
  const sn = o.snout ?? 1;
  for (const s of [-1, 1]) {
    const p = oval(s * 7.5 * sn, 15, 11 * sn, 9.5 * sn);
    solid(c, p, mat('fur', mz, 50), 5, 0.14);
    for (let i = 0; i < 3; i++) dab(s * (7 + i * 3) * sn, 13 + i * 2.2, 1.1, 1.1, '#2a1a12', 0.8);
  }
  solid(c, oval(0, 21 * (0.8 + sn * 0.2), 7 * sn, 5), mat('fur', blend(mz, '#3a201a', 0.1), 50), 3);
  line([[0, 9], [0, 17]], 'rgba(25,12,8,0.85)', 1.6);
  c.strokeStyle = 'rgba(25,12,8,0.85)';
  c.lineWidth = 1.7;
  c.beginPath();
  c.arc(-5, 15, 5.4, 0.1, 1.9);
  c.moveTo(5 - Math.cos(1.9 - Math.PI) * 5.4, 0);
  c.stroke();
  c.beginPath();
  c.arc(5, 15, 5.4, Math.PI - 1.9, Math.PI - 0.1);
  c.stroke();
  const nose = outline([[-7, 3], [7, 3], [5.5, 9], [0, 12], [-5.5, 9]]);
  solid(c, nose, mat('leather', o.nose ?? '#2a1f1c', 30), 3, 0.3);
  shine(-1.6, 4.8, 3, 1.5, -0.2, 0.8);
  for (const s of [-1, 1]) eye(s * 14, -6, 6, o.eye, o.slit);
  o.after?.();
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(255,250,240,0.6)';
  c.lineWidth = 0.6;
  if (o.ear !== 'floppy' && o.ear !== 'none')
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(s * 13, 15 + i * 2.5);
        c.quadraticCurveTo(s * 28, 10 + i * 5, s * 42, 14 + i * 6);
        c.stroke();
      }
}

interface FaceLook {
  skin?: string;
  hair?: string;
  style?: 'short' | 'long' | 'bun' | 'curly' | 'none';
  beard?: string;
  shirt?: string;
  old?: boolean;
  child?: boolean;
  mood?: 'grin' | 'sad' | 'shock' | 'sleep' | 'sick' | 'cold' | 'yum' | 'dizzy';
  after?: () => void;
}

/** A person's head and shoulders. */
function portrait(o: FaceLook) {
  const skin = o.skin ?? '#d9a47c';
  const hair = o.hair ?? '#3a2418';
  const deep = blend(skin, '#5a1f14', 0.4);
  const hf = mat('fur', hair, 34);
  if (o.style === 'long') solid(c, outline([[-22, -38], [22, -38], [31, -10], [31, 30], [14, 38], [-14, 38], [-31, 30], [-31, -10]]), hf, 9);
  if (o.style === 'bun') solid(c, oval(0, -42, 11, 9), hf, 5);
  // shoulders and neck
  solid(c, outline([[-14, 27], [14, 27], [40, 36], [46, 56], [-46, 56], [-40, 36]]), mat('cloth', o.shirt ?? '#4a6a8c', 30), 9);
  solid(c, box(-9, 16, 18, 19, 7), blend(skin, '#5a1f14', 0.22), 6);
  c.strokeStyle = blend(o.shirt ?? '#4a6a8c', '#0a0a10', 0.35);
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 26, 13, 0.25, Math.PI - 0.25);
  c.stroke();
  for (const s of [-1, 1]) solid(c, oval(s * 25, -4, 5, 8), blend(skin, '#7a2a1c', 0.18), 3);
  const w = o.child ? 26 : 25;
  const jaw = o.child ? 22 : 25;
  const p = outline([[-w * 0.62, -36], [w * 0.62, -36], [w * 1.08, -14], [w * 0.98, 8], [w * 0.45, jaw + 2], [-w * 0.45, jaw + 2], [-w * 0.98, 8], [-w * 1.08, -14]]);
  const g = c.createLinearGradient(-26, -36, 26, 26);
  g.addColorStop(0, blend(skin, '#ffffff', 0.2));
  g.addColorStop(0.5, skin);
  g.addColorStop(1, blend(skin, '#4a1a10', 0.35));
  solid(c, p, g, 9, 0.14);
  c.save();
  c.clip(p);
  for (const s of [-1, 1]) {
    dab(s * 14, 7, 9, 7, '#d8553c', 0.24);
    dab(s * 10, -8, 9, 6, deep, 0.45);
  }
  if (o.old) for (let i = 0; i < 3; i++) line([[-12, -24 + i * 3.6], [0, -25 + i * 3.6], [12, -24 + i * 3.6]], blend(skin, '#5a1f14', 0.35), 0.8);
  c.restore();
  const shut = o.mood === 'sleep' || o.mood === 'yum' || o.mood === 'grin';
  const wide = o.mood === 'shock' ? 1.7 : 1;
  // eyes
  for (const s of [-1, 1]) {
    if (shut) {
      c.strokeStyle = '#2a160e';
      c.lineWidth = 2;
      c.beginPath();
      if (o.mood === 'sleep') c.arc(s * 10, -9, 5.4, 0.4, Math.PI - 0.4);
      else c.arc(s * 10, -3, 5.4, Math.PI + 0.4, -0.4);
      c.stroke();
      line([[s * 4.5, -14], [s * 10, -17], [s * 16, -14]], blend(hair, '#0c0806', 0.25), 2.4);
      continue;
    }
    c.save();
    c.beginPath();
    c.ellipse(s * 10, -6, 5.6, (o.child ? 4 : 3.1) * wide, 0, 0, Math.PI * 2);
    c.clip();
    if (wide > 1) {
      c.fillStyle = '#f4f0ea';
      c.fillRect(s * 10 - 7, -14, 14, 16);
      eyeball(c, s * 10, -6, 2.8, '#5a3a1e');
    } else eyeball(c, s * 10 + (o.mood === 'dizzy' ? s * -3 : 0), -6, o.mood === 'dizzy' ? 3.4 : 5.6, '#5a3a1e');
    c.restore();
    c.strokeStyle = '#1c100a';
    c.lineWidth = 1.4;
    c.beginPath();
    c.ellipse(s * 10, -6, 5.8, (o.child ? 4.2 : 3.3) * wide, 0, Math.PI, 0);
    c.stroke();
    const sad = o.mood === 'sad' || o.mood === 'shock' || o.mood === 'cold' || o.mood === 'sick' ? 3.5 : 0;
    line([[s * 4.5, -13.5 - sad], [s * 10, -15.5 - sad * 0.6], [s * 16, -13]], blend(hair, o.old ? '#ffffff' : '#0c0806', 0.25), 2.4);
  }
  // nose and mouth
  dab(3, 2, 4.5, 8, deep, 0.42);
  shine(-1, 0, 2, 7, 0, 0.45);
  for (const s of [-1, 1]) dab(s * 2.8, 6.3, 1.8, 1.2, '#3a120a', 0.85);
  if (o.mood === 'sad' || o.mood === 'sick' || o.mood === 'dizzy') {
    c.strokeStyle = blend(skin, '#7a1a18', 0.75);
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(0, 21, 8, Math.PI + 0.6, -0.6);
    c.stroke();
  } else if (o.mood === 'shock') {
    solid(c, oval(0, 16, 6, 8.5), '#3c0c0c', 3, 0);
    dab(0, 21, 4, 3, '#b8483e', 0.8);
  } else if (o.mood === 'sleep') {
    solid(c, oval(0, 14, 3.4, 3), '#3c0c0c', 1, 0);
  } else if (o.mood === 'cold') {
    c.fillStyle = '#f2ebe0';
    c.fill(box(-9, 11, 18, 7, 2));
    for (let i = -8; i <= 8; i += 3) line([[i, 11], [i, 18]], 'rgba(60,30,30,0.6)', 0.8);
    line([[-9, 14.5], [9, 14.5]], 'rgba(60,30,30,0.8)', 1);
  } else {
    const m = new Path2D();
    m.moveTo(-8, 12);
    m.quadraticCurveTo(0, 13.6, 8, 12);
    m.quadraticCurveTo(0, 21, -8, 12);
    c.fillStyle = '#5a1614';
    c.fill(m);
    c.fillStyle = '#f2ebe0';
    c.beginPath();
    c.ellipse(0, 13.7, 5.6, 1.6, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = blend(skin, '#a83a34', 0.55);
    c.lineWidth = 1.8;
    c.stroke(m);
    if (o.mood === 'grin' || o.mood === 'yum') {
      const wideMouth = new Path2D('M-11 10 Q0 13 11 10 Q8 24 0 24 Q-8 24 -11 10 Z');
      c.fillStyle = '#4a1210';
      c.fill(wideMouth);
      c.save();
      c.clip(wideMouth);
      c.fillStyle = '#f6f0e6';
      c.fillRect(-12, 9, 24, 6);
      dab(0, 23, 8, 5, '#c0504a', 1);
      c.restore();
    }
  }
  if (o.beard) {
    const b = outline([[-25, -4], [-20, 5], [-9, 9.5], [0, 10.5], [9, 9.5], [20, 5], [25, -4], [22, 20], [9, 33], [-9, 33], [-22, 20]]);
    c.save();
    const hole = new Path2D();
    hole.rect(-60, -60, 120, 120);
    hole.ellipse(0, 14.5, 8.5, 4, 0, 0, Math.PI * 2);
    c.clip(hole, 'evenodd');
    solid(c, b, mat('fur', o.beard, 30), 5);
    hairs(b, o.beard, 5, 260, 6, 34);
    c.restore();
  }
  // hair on top
  if (o.style !== 'none') {
    const top =
      o.style === 'curly'
        ? outline([[-27, -8], [-35, -22], [-28, -42], [-8, -50], [12, -49], [30, -40], [35, -20], [27, -8], [22, -22], [8, -29], [-10, -28], [-22, -22]])
        : outline([[-26, -4], [-30, -24], [-20, -42], [2, -46], [22, -42], [30, -24], [26, -4], [22, -20], [10, -30], [-8, -24], [-22, -22]]);
    solid(c, top, hf, 6, 0.2);
    hairs(top, hair, 8, 420, 10, 50);
  }
  o.after?.();
}

// ---- the paintings ----

const cakeSlice = (body: string, cream: string) => {
  plate(30);
  solid(c, poly([[-34, 4], [30, -8], [34, 24], [-30, 32]]), mat('sand', body, 40), 6);
  solid(c, poly([[-34, 14], [31, 4], [32, 9], [-33, 20]]), cream, 2);
  solid(c, poly([[-34, 4], [4, -20], [30, -8]]), cream, 4, 0.3);
  ball(-2, -18, 9, '#b81d28');
  leaf(-2, -27, 9, -0.4);
};

function scoop(x: number, y: number, r: number, color: string) {
  const p = new Path2D();
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const q = r * (1 + (Math.sin(a) > 0.2 ? 0.1 * Math.sin(i * 2.6) : 0.02 * Math.sin(i * 3)));
    if (i) p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    else p.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  solid(c, p, mat('snow', color, 40), r * 0.42, 0.25);
  shine(x - r * 0.35, y - r * 0.45, r * 0.35, r * 0.2);
}
function cone(y = 2) {
  const p = poly([[-19, y], [19, y], [0, 48]]);
  solid(c, p, '#c98d48', 6, 0.2);
  c.save();
  c.clip(p);
  for (let i = -8; i < 9; i++) {
    line([[i * 7, -20], [i * 7 + 32, 60]], 'rgba(96,52,16,0.7)', 1.6);
    line([[i * 7, -20], [i * 7 - 32, 60]], 'rgba(96,52,16,0.7)', 1.6);
  }
  c.restore();
}
function balloonFish(color: string) {
  ball(0, 2, 30, color, 'leather', 0.45);
  dab(0, 20, 26, 14, '#f7efd8', 0.85);
  const r = rnd(4);
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28;
    const q = 14 + r() * 18;
    line([[Math.cos(a) * q, 2 + Math.sin(a) * q], [Math.cos(a) * (q + 6), 2 + Math.sin(a) * (q + 6)]], '#efe3bf', 1.5);
  }
  for (const s of [-1, 1]) solid(c, outline([[s * 27, 0], [s * 46, -9], [s * 47, 10], [s * 28, 9]]), blend(color, '#fff0c0', 0.3), 3);
  for (const s of [-1, 1]) eyeball(c, s * 13, -7, 7, '#c79a2a');
  solid(c, oval(0, 9, 6, 4), '#b5755c', 2);
  dab(0, 9, 3, 1.6, '#200a08');
}
function house(wall: string, roof: string, lit = '#ffdf96') {
  shadow(c, 0, 40, 44, 7, 0.6);
  solid(c, box(-32, -8, 64, 48, 1), mat('snow', wall, 50), 5);
  solid(c, poly([[-42, -4], [0, -44], [42, -4], [36, 0], [-36, 0]]), mat('brick', roof, 30), 5);
  solid(c, box(-8, 12, 17, 28, 1), mat('wood', '#5a3420', 40), 3);
  coin(c, 5, 27, 1.6);
  for (const x of [-26, 14]) {
    solid(c, box(x, 5, 13, 14, 1), lit, 2);
    line([[x + 6.5, 5], [x + 6.5, 19]], '#f4efe4', 1.6);
    line([[x, 12], [x + 13, 12]], '#f4efe4', 1.6);
    glow(c, x + 6, 12, 14, lit, 0.35);
  }
}
function medal(color: string, n: string) {
  solid(c, poly([[-22, -50], [-6, -50], [6, -8], [-6, -4]]), mat('cloth', '#2b4f9a', 30), 3);
  solid(c, poly([[22, -50], [6, -50], [-6, -8], [6, -4]]), mat('cloth', '#a8232c', 30), 3);
  coinBlank(0, 16, 29, color);
  c.font = '900 30px Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.fillText(n, -0.8, 17.4);
  c.fillStyle = blend(color, '#1c0e04', 0.6);
  c.fillText(n, 0, 18.4);
}
function coinBlank(x: number, y: number, r: number, color: string) {
  const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, blend(color, '#ffffff', 0.75));
  g.addColorStop(0.45, color);
  g.addColorStop(1, blend(color, '#2a1604', 0.5));
  solid(c, oval(x, y, r, r), g, 4, 0.4);
  c.strokeStyle = blend(color, '#2a1604', 0.4);
  c.lineWidth = r * 0.08;
  c.beginPath();
  c.arc(x, y, r * 0.8, 0, Math.PI * 2);
  c.stroke();
}
function tuna(color: string) {
  c.save();
  c.scale(3.3, 3.3);
  fishy(c, -1, 0, 1, color, 0.4);
  c.restore();
}
function noodles(color: string, y: number, w: number, n = 26) {
  const r = rnd(8);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * w * 1.3;
    const yy = y + (r() - 0.5) * 12;
    const q = 6 + r() * 11;
    c.beginPath();
    c.ellipse(x, yy, q, q * 0.42, (r() - 0.5) * 1.2, r() * 3, 3.4 + r() * 3);
    c.strokeStyle = blend(color, '#5a2c08', 0.5);
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.stroke();
    c.strokeStyle = blend(color, '#ffffff', r() * 0.35);
    c.lineWidth = 2.6;
    c.stroke();
  }
}
function pepperoni(x: number, y: number, r: number) {
  solid(c, oval(x, y, r, r), mat('leather', '#a3261c', 30), r * 0.2, 0.25);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    dab(x + Math.cos(a) * r * 0.2 * Math.sqrt(i), y + Math.sin(a) * r * 0.2 * Math.sqrt(i), r * 0.13, r * 0.11, i % 3 ? '#e9a48c' : '#4a0d08', 0.8);
  }
  shine(x - r * 0.3, y - r * 0.35, r * 0.3, r * 0.16, -0.6, 0.5);
}
/** Seen from above. `toppings` are painter names from the pizza game. */
function wheel(toppings: string[], bake: number, burnt: boolean) {
  const dough = burnt ? '#2c211b' : blend('#f0dcb0', '#c5813a', bake);
  shadow(c, 0, 5, 46, 45, 0.45);
  const rim = new Path2D();
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const q = 45 + Math.sin(a * 5) * 0.8 + Math.sin(a * 9 + 1) * 0.6;
    if (i) rim.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    else rim.moveTo(q, 0);
  }
  solid(c, rim, mat('sand', dough, 40), 7, 0.3);
  if (bake >= 1 || burnt) inside(rim, 60, 5, 48, (x, y, r) => Math.hypot(x, y) > 38 && dab(x, y, 2 + r() * 4, 1.5 + r() * 3, '#4a210a', 0.45));
  const well = oval(0, 0, 38, 38);
  c.fillStyle = mat('sand', blend(dough, '#fff2d0', burnt ? 0 : 0.35), 40);
  c.fill(well);
  c.strokeStyle = 'rgba(40,16,4,0.35)';
  c.lineWidth = 2.5;
  c.stroke(well);
  const has = (t: string) => toppings.includes(t);
  if (burnt) {
    inside(well, 40, 3, 40, (x, y, r) => dab(x, y, 5 + r() * 6, 4 + r() * 5, '#0c0806', 0.7));
    for (let i = 0; i < 7; i++) puff(c, Math.sin(i * 2.2) * 18, -6 - i * 6, 10 + i * 1.8, '#8a8580', 0.35);
    return;
  }
  if (has('sauce')) {
    solid(c, oval(0, 0, 37, 37), mat('snow', '#d23a1c', 40), 3, 0.2);
    inside(well, 30, 6, 38, (x, y, r) => dab(x, y, 2 + r() * 3, 1.4 + r() * 2, r() < 0.5 ? '#7d1408' : '#ff7a4a', 0.4));
  }
  if (has('choco')) {
    solid(c, oval(0, 0, 37, 37), mat('snow', '#4a2412', 40), 3, 0.5);
    inside(well, 18, 6, 36, (x, y) => shine(x, y, 6, 1.6, -0.5, 0.35));
  }
  if (has('cheese')) {
    const r = rnd(12);
    if (bake >= 1) {
      const p = new Path2D();
      for (let i = 0; i <= 90; i++) {
        const a = (i / 90) * Math.PI * 2;
        const q = 33.6 + Math.sin(a * 11) * 1.3 + Math.sin(a * 4) * 1.4;
        if (i) p.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        else p.moveTo(q, 0);
      }
      solid(c, p, mat('snow', '#f3c65c', 44), 3, 0.3);
      inside(p, 22, 9, 34, (x, y, q) => {
        const s = 2.4 + q() * 4;
        dab(x, y, s * 1.5, s * 1.3, '#fff3c4', 0.8);
        dab(x, y, s * 0.9, s * 0.7, '#b0601a', 0.6);
      });
      inside(p, 14, 21, 32, (x, y) => shine(x, y, 4, 1.4, -0.5, 0.55));
    } else
      for (let i = 0; i < 150; i++) {
        const a = r() * 6.28;
        const q = Math.sqrt(r()) * 34;
        const x = Math.cos(a) * q;
        const y = Math.sin(a) * q;
        const b = r() * 3.14;
        line([[x, y], [x + Math.cos(b) * 7, y + Math.sin(b) * 7]], blend('#fbe9a6', '#c99a3c', r() * 0.5), 1.5);
      }
  }
  let seed = 1;
  for (const t of toppings) {
    seed += 5;
    if (t === 'sauce' || t === 'cheese' || t === 'choco') continue;
    const r = rnd(seed);
    const n = t === 'pepperoni' ? 9 : t === 'olives' || t === 'olive' ? 11 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 * (n > 8 ? 2 : 1) + seed + r() * 0.6;
      const q = 9 + ((i * 11) % 22) + r() * 3;
      c.save();
      c.translate(Math.cos(a) * q, Math.sin(a) * q);
      shadow(c, 1, 1.6, 6.5, 6, 0.55);
      c.rotate(r() * 6.28);
      PIECES[t]?.();
      c.restore();
    }
  }
}
const PIECES: Record<string, () => void> = {
  corn: () => {
    for (const [x, y] of [[-4, -2], [0, 2.6], [4, -2.4], [1, -5]]) {
      solid(c, oval(x, y, 2.5, 2.1), '#efb92a', 1.4);
      shine(x - 0.6, y - 0.8, 1, 0.5, -0.4, 0.8);
    }
  },
  chili: () => {
    solid(c, outline([[-8, -3], [0, 0.5], [8, -4], [7, 1], [0, 5], [-7, 2]]), '#c31d12', 2, 0.6);
    line([[-8, -1], [-11, -3]], '#4d7a24', 1.8);
  },
  egg: () => {
    solid(c, outline([[-8, -3], [-2, -8], [6, -6], [9, 1], [3, 7], [-6, 6]]), '#f7f2e6', 2);
    solid(c, oval(0, -0.4, 3.9, 3.7), '#f0a51c', 2, 0.6);
  },
  basil: () => {
    solid(c, outline([[-8, 0], [-2, -4.6], [5, -3], [9, 1], [3, 4.4], [-4, 3.6]]), '#3f7f28', 2, 0.35);
    line([[-7, 0], [8, 0.8]], '#8fbf62', 0.8);
  },
  fish: () => {
    solid(c, outline([[-9, 0], [-3, -3], [5, -2], [9, -4], [8, 0], [9, 4], [5, 2], [-3, 3]]), '#8c979c', 2, 0.7);
    line([[-6, 0], [6, 0]], '#4f5a60', 0.9);
  },
  strawberry: () => {
    solid(c, outline([[-6, -5], [0, -6.5], [6, -5], [5, 2], [0, 8], [-5, 2]]), '#d32234', 2, 0.6);
    solid(c, outline([[-3, -3], [3, -3], [0, 4]]), '#f3a7a0', 1);
  },
  banana: () => {
    solid(c, oval(0, 0, 6.4, 6), '#f4e3a4', 2, 0.35);
    for (const a of [0, 2.1, 4.2]) line([[Math.cos(a) * 1.2, Math.sin(a) * 1.2], [Math.cos(a) * 3, Math.sin(a) * 3]], '#a88344', 1);
  },
  pepperoni: () => pepperoni(0, 0, 7.4),
  mushroom: () => {
    solid(c, outline([[-7, 0], [-5, -7], [5, -7], [7, 0], [2.4, 1], [2.4, 7], [-2.4, 7], [-2.4, 1]]), '#e0cfb0', 2);
    line([[-5, -0.4], [5, -0.4]], '#8d7350', 1.1);
  },
  pepper: () => {
    c.lineCap = 'round';
    for (const [col, w] of [['#234d10', 4], ['#5f9a2c', 2.6], ['#b9dc7a', 0.7]] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, 6, 0.4, 5.2);
      c.stroke();
    }
  },
  olive: () => {
    c.strokeStyle = '#17131a';
    c.lineWidth = 3.2;
    c.beginPath();
    c.arc(0, 0, 3.5, 0, 6.3);
    c.stroke();
    c.strokeStyle = 'rgba(190,180,210,0.6)';
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(0, 0, 4, 3.4, 4.8);
    c.stroke();
  },
  bacon: () => {
    solid(c, tube([[-9, 1], [-4, -2.4], [1, 2], [5, -1.6], [9, 1.4]], [5, 5.6, 5, 5.6, 5]), '#9c3a22', 1.6);
    line([[-9, 0.4], [-4, -2.8], [1, 1.2], [5, -2.4], [9, 0.6]], '#efc9a4', 1.4);
  },
  pineapple: () => {
    const p = poly([[-6, 5], [0, -6], [6, 5]]);
    solid(c, p, mat('sand', '#f2cb3a', 20), 2, 0.3);
    for (let i = -2; i < 3; i++) line([[0, -5], [i * 2.6, 4.6]], 'rgba(150,90,10,0.5)', 0.6);
  },
  tomato: () => {
    solid(c, oval(0, 0, 6.4, 6), '#c5301e', 1.6, 0.3);
    for (let i = 0; i < 5; i++) dab(Math.cos(i * 1.26) * 3.4, Math.sin(i * 1.26) * 3.2, 1.7, 1.5, '#f6c07a', 0.8);
  },
};
PIECES.peppers = PIECES.pepper;
PIECES.olives = PIECES.olive;
PIECES.mushrooms = PIECES.mushroom;

const berry = (x: number, y: number, r: number) => {
  c.save();
  c.translate(x, y);
  c.scale(r / 40, r / 40);
  const p = outline([[-34, -26], [0, -34], [34, -26], [38, 0], [16, 38], [0, 46], [-16, 38], [-38, 0]]);
  const g = c.createLinearGradient(-20, -30, 20, 40);
  g.addColorStop(0, '#e8372f');
  g.addColorStop(1, '#a50f1c');
  solid(c, p, g, 14, 0.3);
  c.save();
  c.clip(p);
  for (let j = 0; j < 7; j++)
    for (let i = -4; i < 5; i++) {
      const sx = i * 11 + (j % 2) * 5.5;
      const sy = -22 + j * 10;
      dab(sx, sy, 3.6, 4, '#6d0812', 0.7);
      solid(c, oval(sx, sy, 1.4, 2.2), '#efcf6a', 0.5);
    }
  shine(-15, -12, 9, 14, 0.4, 0.55);
  c.restore();
  for (let i = 0; i < 7; i++) leaf(0, -30, 24, Math.PI * (0.02 + (i / 6) * 0.96) + (i % 2 ? 0.1 : -0.1), '#4f8a2a', 0.26);
  line([[0, -32], [3, -46]], '#5f8a34', 4);
  c.restore();
};
const cherries = (x: number, y: number, s: number) => {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  line([[-18, 12], [-6, -20], [10, -42]], '#5c7a2c', 3);
  line([[20, 18], [16, -14], [10, -42]], '#5c7a2c', 3);
  leaf(10, -42, 30, 0.35);
  for (const [bx, by] of [[-18, 20], [20, 26]] as Pt[]) {
    ball(bx, by, 19, '#9c0f1c');
    dab(bx - 1, by - 16, 6, 3, '#3a0408', 0.8);
    shine(bx - 7, by - 8, 6, 4);
  }
  c.restore();
};
const bucketOf = () => {
  shadow(c, 0, 42, 32, 7, 0.5);
  solid(c, poly([[-30, -20], [30, -20], [24, 42], [-24, 42]]), mat('metal', '#8d959b', 40), 8, 0.3);
  c.save();
  for (let i = -2; i < 3; i++) line([[i * 11, -14], [i * 8.6, 38]], 'rgba(20,24,28,0.4)', 2.4);
  c.restore();
  solid(c, box(-35, -30, 70, 11, 4), mat('metal', '#a9b0b5', 40), 4, 0.4);
  solid(c, box(-10, -37, 20, 7, 3), mat('metal', '#7b848a', 40), 2, 0.3);
};

const P: Record<string, () => void> = {
  // fruit and vegetables
  '🍓': () => berry(0, 2, 40),
  '🍒': () => cherries(0, 0, 1),
  '🫐': () => {
    for (const [x, y, r] of [[-17, 14, 20], [19, 16, 21], [2, -14, 22]] as const) {
      ball(x, y, r, '#33457d', 'snow', 0.35);
      star(c, x + 2, y - r * 0.3, r * 0.42, 0.3);
      c.fillStyle = '#141c3a';
      c.fill();
    }
    leaf(8, -30, 26, -0.4);
  },
  '🍋': () => {
    c.rotate(-0.35);
    const p = outline([[-44, 2], [-32, -16], [-8, -28], [18, -25], [34, -10], [47, 0], [34, 13], [14, 27], [-12, 28], [-34, 14]]);
    solid(c, p, mat('leather', '#f0ce2c', 26), 13, 0.3);
    shine(-10, -12, 14, 7, -0.2, 0.6);
  },
  '🍉': () => {
    const p = new Path2D();
    p.arc(0, -14, 46, 0.12, Math.PI - 0.12);
    p.closePath();
    solid(c, p, mat('leaves', '#3a7a2c', 60), 4);
    c.fillStyle = '#e8f0c4';
    c.beginPath();
    c.arc(0, -14, 41, 0.1, Math.PI - 0.1);
    c.fill();
    const q = new Path2D();
    q.arc(0, -14, 38, 0.08, Math.PI - 0.08);
    q.closePath();
    solid(c, q, mat('snow', '#dd3440', 30), 4, 0.2);
    for (let i = 0; i < 11; i++) {
      const a = 0.4 + (i / 10) * 2.35;
      const r = i % 2 ? 28 : 17;
      solid(c, oval(Math.cos(a) * r, -14 + Math.sin(a) * r, 1.8, 3.2, a - 1.57), '#1c0f0a', 0.8, 0.5);
    }
  },
  '🍍': () => {
    for (let i = 0; i < 9; i++) leaf(0, -14, 34 - Math.abs(i - 4) * 2.4, -Math.PI / 2 + (i - 4) * 0.27, '#4f7d3c', 0.15);
    const p = oval(0, 16, 24, 31);
    solid(c, p, '#d08d20', 11, 0.2);
    c.save();
    c.clip(p);
    for (let i = -9; i < 10; i++) {
      line([[i * 9, -20], [i * 9 + 50, 50]], 'rgba(70,38,6,0.75)', 1.8);
      line([[i * 9, -20], [i * 9 - 50, 50]], 'rgba(70,38,6,0.75)', 1.8);
    }
    for (let j = 0; j < 12; j++) for (let i = -4; i < 5; i++) dab(i * 9 + (j % 2) * 4.5, -16 + j * 6.3, 2.6, 2, '#ffe48a', 0.65);
    c.restore();
  },
  '🍅': () => {
    const p = outline([[-34, -18], [-12, -27], [0, -23], [12, -27], [34, -18], [42, 6], [28, 32], [0, 38], [-28, 32], [-42, 6]]);
    const g = c.createLinearGradient(-25, -28, 22, 38);
    g.addColorStop(0, '#ea4a2c');
    g.addColorStop(1, '#a8180f');
    solid(c, p, g, 15, 0.3);
    shine(-18, -8, 11, 7);
    for (let i = 0; i < 5; i++) leaf(0, -22, 20, (i / 5) * 6.28 + 0.3, '#47752a', 0.17);
    line([[0, -23], [4, -38]], '#5a7a34', 5);
  },
  '🌶️': () => {
    solid(c, tube([[-26, -26], [-20, 0], [4, 24], [42, 28]], [25, 25, 18, 2]), '#c21c14', 9, 0.4);
    shine(-19, -4, 4, 15, -0.3, 0.7);
    solid(c, outline([[-40, -28], [-26, -37], [-13, -28], [-16, -21], [-36, -19]]), '#4d7f2c', 4);
    solid(c, tube([[-26, -33], [-28, -42], [-20, -49]], [6, 5, 4]), '#5c8f36', 2);
  },
  '🫑': () => {
    const p = outline([[-26, -26], [-8, -22], [8, -22], [26, -26], [38, -6], [30, 26], [14, 38], [0, 33], [-14, 38], [-30, 26], [-38, -6]]);
    solid(c, p, '#3f8226', 13, 0.32);
    for (const x of [-11, 12]) dab(x, 6, 3.4, 30, '#173d0c', 0.7);
    shine(-22, -4, 6, 15, 0.15, 0.7);
    shine(1, -4, 4, 13, 0, 0.45);
    solid(c, tube([[0, -20], [-1, -32], [6, -44]], [13, 8, 9]), '#5f9438', 3);
  },
  '🫒': () => {
    leaf(4, -22, 40, -0.5, '#6d8049', 0.17);
    leaf(0, -22, 36, 3.6, '#6d8049', 0.17);
    for (const [x, y] of [[-15, 12], [18, 16]] as Pt[]) {
      solid(c, oval(x, y, 17, 23, 0.2), '#66752a', 9, 0.3);
      shine(x - 6, y - 9, 5, 7);
      dab(x + 1, y + 13, 5, 5, '#a02a1c', 0.9);
    }
  },
  '🥔': () => {
    const p = outline([[-38, -8], [-22, -28], [6, -28], [34, -20], [44, 4], [30, 26], [2, 30], [-26, 28], [-42, 12]]);
    solid(c, p, mat('sand', '#b98a50', 50), 15, 0.18);
    inside(p, 26, 5, 44, (x, y, r) => dab(x, y, 1.5 + r() * 3, 1 + r() * 1.6, '#5c3a18', 0.6));
  },
  '🥬': () => {
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.36;
      leaf(0, 34, 72 - Math.abs(i - 4) * 5, a, i % 2 ? '#7fb83c' : '#5c9a2c', 0.34);
    }
    for (let i = 0; i < 5; i++) leaf(0, 36, 50, -Math.PI / 2 + (i - 2) * 0.32, '#a5d060', 0.3);
    solid(c, outline([[-10, 20], [10, 20], [8, 44], [-8, 44]]), '#eaf2d0', 4);
  },
  '🌽': () => {
    c.rotate(0.35);
    const p = tube([[0, 34], [0, 0], [0, -44]], [30, 32, 12]);
    solid(c, p, '#d99a1c', 11, 0.2);
    c.save();
    c.clip(p);
    for (let j = 0; j < 16; j++)
      for (let i = -3; i < 4; i++) {
        const x = i * 6 + (j % 2) * 0.8;
        solid(c, box(x - 2.7, -44 + j * 5.2, 5.4, 4.8, 1.8), i % 2 ? '#f6cd48' : '#f0bf36', 1.6, 0.45);
      }
    c.restore();
    leaf(-2, 46, 66, -Math.PI / 2 - 0.42, '#5f9434', 0.2);
    leaf(2, 46, 62, -Math.PI / 2 + 0.45, '#76a840', 0.2);
    leaf(0, 48, 40, -Math.PI / 2 + 0.05, '#86b84c', 0.24);
  },
  '🎃': () => {
    shadow(c, 0, 36, 42, 8, 0.5);
    for (const [x, w] of [[-26, 18], [26, 18], [-14, 19], [14, 19], [0, 17]] as Pt[]) solid(c, oval(x, 6, w, 31), mat('leather', '#d06a14', 50), 9, 0.25);
    solid(c, tube([[0, -20], [-2, -34], [8, -44]], [11, 8, 9]), mat('wood', '#6a7a3a', 30), 3);
    shine(-20, -10, 8, 12, 0.3, 0.4);
  },
  '🍄': () => {
    shadow(c, 0, 42, 24, 6, 0.5);
    solid(c, outline([[-9, 0], [9, 0], [14, 38], [0, 43], [-14, 38]]), mat('snow', '#e9dcc4', 30), 7);
    solid(c, oval(0, 4, 40, 9), '#d9c7a4', 3);
    for (let i = -7; i < 8; i++) line([[i * 1.2, 2], [i * 5.3, 7]], 'rgba(90,66,40,0.5)', 0.8);
    const p = new Path2D();
    p.moveTo(-44, 5);
    p.bezierCurveTo(-46, -50, 46, -50, 44, 5);
    p.quadraticCurveTo(0, -9, -44, 5);
    solid(c, p, '#b3251a', 13, 0.32);
    c.save();
    c.clip(p);
    for (const [x, y, r] of [[-18, -18, 7], [8, -28, 6], [22, -10, 7.5], [-34, -3, 5], [0, -8, 5], [36, -1, 4]] as const) solid(c, oval(x, y, r, r * 0.75), mat('snow', '#f4ecdc', 20), 2);
    c.restore();
  },
  '🌾': () => {
    for (let k = -2; k < 3; k++) {
      c.save();
      c.translate(k * 6, 44);
      c.rotate(k * 0.2);
      line([[0, 0], [0, -52]], '#b58c3a', 2.4);
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) solid(c, oval(s * 4, -46 - i * 5.4, 2.9, 5.4, s * 0.5), '#ddb252', 1.6, 0.35);
      for (let i = -2; i < 3; i++) line([[i, -80], [i * 4, -96]], '#caa046', 0.8);
      c.restore();
    }
    solid(c, tube([[-12, 18], [0, 21], [12, 18]], [6, 6, 6]), mat('cloth', '#a43a2a', 20), 2);
  },

  // things to cook with
  '🥚': () => {
    shadow(c, 0, 37, 28, 6, 0.5);
    const p = new Path2D();
    p.moveTo(0, -42);
    p.bezierCurveTo(24, -42, 33, -2, 32, 12);
    p.bezierCurveTo(30, 46, -30, 46, -32, 12);
    p.bezierCurveTo(-33, -2, -24, -42, 0, -42);
    solid(c, p, mat('snow', '#ecd2b0', 60), 15, 0.22);
    inside(p, 40, 9, 40, (x, y, r) => dab(x, y, 0.7 + r(), 0.7 + r(), '#a87a50', 0.5));
  },
  '🧈': () => {
    plate(24, 46);
    solid(c, poly([[-32, -4], [20, -4], [20, 26], [-32, 26]]), '#eec44c', 4, 0.2);
    solid(c, poly([[20, -4], [36, -18], [36, 10], [20, 26]]), '#c99a30', 3);
    solid(c, poly([[-32, -4], [-15, -18], [36, -18], [20, -4]]), '#fbe08a', 3, 0.4);
    solid(c, poly([[-32, -4], [-22, -4], [-22, 26], [-32, 26]]), '#fdeaa8', 2);
  },
  '🍚': () => {
    const top = outline([[-34, -6], [-24, -28], [0, -38], [24, -28], [34, -6], [0, 4]]);
    bowl('#e8e2d4', '#4a6a94');
    solid(c, top, '#f1ece0', 9, 0.2);
    inside(top, 220, 4, 38, (x, y, r) => {
      const a = r() * 3.14;
      line([[x, y], [x + Math.cos(a) * 3, y + Math.sin(a) * 3]], r() < 0.4 ? '#cfc4ac' : '#fffdf6', 1.7);
    });
  },
  '🥛': () => {
    shadow(c, 0, 42, 24, 6, 0.5);
    const p = poly([[-24, -42], [24, -42], [19, 42], [-19, 42]]);
    c.fillStyle = 'rgba(196,216,226,0.4)';
    c.fill(p);
    solid(c, poly([[-21, -24], [21, -24], [17, 38], [-17, 38]]), '#f7f3ea', 8, 0.2);
    solid(c, oval(0, -24, 21, 5), '#fffdf7', 1.5);
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 1.6;
    c.stroke(p);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fillRect(-16, -38, 4, 70);
  },
  '🍯': () => {
    shadow(c, 0, 41, 32, 7, 0.5);
    solid(c, outline([[-22, -26], [22, -26], [36, 0], [30, 36], [-30, 36], [-36, 0]]), mat('leather', '#a5642c', 40), 13, 0.3);
    solid(c, oval(0, -27, 25, 8), '#6d3a14', 3);
    solid(c, oval(0, -27, 20, 5.6), '#e8960f', 2, 0.4);
    solid(c, tube([[13, -26], [16, -10], [15, 8]], [12, 8, 9]), '#f0a21a', 4, 0.6);
    solid(c, tube([[-2, -28], [18, -48]], [4, 5]), mat('wood', '#c49356', 30), 2);
  },
  '🧀': () => {
    const front = poly([[-42, 4], [40, 4], [40, 32], [-42, 32]]);
    solid(c, poly([[-42, 4], [24, -30], [40, 4]]), '#f8d768', 4, 0.3);
    solid(c, front, '#e9b330', 6, 0.18);
    for (const [x, y, r] of [[-24, 18, 7], [2, 23, 5], [22, 14, 8], [14, -9, 4.6], [-6, -5, 5]] as const) {
      dab(x, y, r * 1.1, r, '#8a5a0c', 0.9);
      solid(c, oval(x + 0.6, y + 0.8, r * 0.85, r * 0.78), '#c48a1c', 2);
    }
  },
  '🥓': () => {
    for (const [dy, s] of [[-13, 1], [13, -1]] as Pt[]) {
      const pts: Pt[] = [-44, -22, 0, 22, 44].map((x, i) => [x, dy + (i % 2 ? 6 : -6) * s]);
      solid(c, tube(pts, [22, 22, 22, 22, 22]), '#8e2c1c', 6, 0.35);
      for (const [o, w, col] of [[-7, 3.4, '#f1cba6'], [2, 4.6, '#e8b48c'], [8, 1.8, '#5c140c']] as const) line(tubeLine(pts, o), col, w);
    }
  },
  '🔴': () => pepperoni(0, 0, 40),
  '🍖': () => {
    c.rotate(-0.5);
    solid(c, tube([[-46, 0], [46, 0]], [8, 8]), '#efe6d2', 3);
    for (const s of [-1, 1]) for (const d of [-1, 1]) solid(c, oval(s * 45, d * 5, 6, 6), '#f3ebd9', 3);
    const p = outline([[-28, -14], [-6, -26], [20, -22], [32, -4], [24, 20], [-2, 26], [-24, 18], [-32, 2]]);
    solid(c, p, mat('leather', '#7d3a1a', 50), 12, 0.35);
    inside(p, 26, 3, 32, (x, y, r) => dab(x, y, 3 + r() * 5, 1.6 + r() * 2, r() < 0.5 ? '#3c1406' : '#d0803a', 0.4));
    shine(-8, -13, 13, 5, -0.1, 0.65);
  },
  '🪱': () => {
    solid(c, tube([[-42, 24], [-26, -4], [-8, 18], [10, -10], [24, 8], [38, -26]], [9, 13, 13, 13, 12, 8]), mat('leather', '#b8685c', 20), 5, 0.4);
    solid(c, tube([[-14, 15], [-6, 17], [0, 8]], [14, 15, 14]), '#c98478', 4, 0.4);
  },
  '👁️': () => {
    ball(0, 0, 38, '#efe6dc');
    for (let i = 0; i < 12; i++) {
      const a = i * 0.52;
      line([[Math.cos(a) * 36, Math.sin(a) * 36], [Math.cos(a + 0.1) * 28, Math.sin(a + 0.1) * 28], [Math.cos(a - 0.06) * 21, Math.sin(a - 0.06) * 21]], 'rgba(178,30,26,0.55)', 1.1);
    }
    dab(0, 0, 25, 25, '#3a1a10', 0.5);
    c.scale(3, 3);
    eye(0, 0, 7, '#5a9a2a');
  },
  '🟢': () => {
    const p = outline([[-32, -18], [-6, -34], [24, -26], [40, -2], [36, 26], [14, 32], [6, 44], [-4, 32], [-30, 30], [-42, 8]]);
    c.globalAlpha = 0.92;
    solid(c, p, '#55b02a', 13, 0.45);
    c.globalAlpha = 1;
    for (const [x, y, r] of [[-14, 6, 6], [12, -6, 8], [18, 16, 4.5], [-4, 19, 3.5]] as const) {
      dab(x, y, r, r, '#c9f59a', 0.5);
      shine(x - r * 0.3, y - r * 0.4, r * 0.35, r * 0.25);
    }
    shine(-16, -16, 13, 7, -0.4, 0.85);
  },
  '🫠': () => {
    P['🟢']();
  },
  '⚫': () => {
    const p = outline([[-30, -22], [2, -32], [30, -18], [36, 10], [18, 32], [-14, 30], [-38, 12]]);
    solid(c, p, mat('rock', '#2c2623', 40), 12, 0.2);
    for (const [x, y] of [[-10, 2], [12, 10], [4, -12]] as Pt[]) glow(c, x, y, 12, '#ff4a10', 0.6);
    for (let i = 0; i < 4; i++) puff(c, Math.sin(i * 2) * 10, -28 - i * 5, 11, '#6a6460', 0.35);
  },
  '🧊': () => {
    const f = (pts: Pt[], a: string) => {
      c.fillStyle = a;
      c.fill(poly(pts));
    };
    shadow(c, 0, 38, 36, 7, 0.4);
    f([[-34, -16], [2, -6], [2, 40], [-34, 26]], '#8fc4de');
    f([[2, -6], [36, -18], [36, 24], [2, 40]], '#5e9cc0');
    f([[-34, -16], [0, -34], [36, -18], [2, -6]], '#d8f0fa');
    c.globalAlpha = 0.45;
    c.fillStyle = mat('ice', undefined, 60);
    c.fill(poly([[-34, -16], [0, -34], [36, -18], [36, 24], [2, 40], [-34, 26]]));
    c.globalAlpha = 1;
    line([[-34, -16], [2, -6], [36, -18]], 'rgba(255,255,255,0.9)', 2);
    line([[2, -6], [2, 40]], 'rgba(255,255,255,0.8)', 1.6);
    shine(-20, 4, 7, 15, 0.2, 0.8);
    shine(18, 6, 4, 11, -0.2, 0.55);
  },

  // meals
  '🍕': () => {
    const p = poly([[-36, -30], [36, -30], [2, 46]]);
    solid(c, p, mat('snow', '#f0bf52', 40), 5, 0.25);
    solid(c, tube([[-40, -31], [0, -39], [40, -31]], [15, 17, 15]), mat('sand', '#b87434', 40), 6, 0.3);
    for (const [x, y] of [[-14, -14], [15, -12], [1, 10]] as Pt[]) pepperoni(x, y, 9.5);
    for (const [x, y] of [[0, -20], [-7, 2], [10, 4], [2, 27]] as Pt[]) leaf(x, y, 8, x, '#3f7a28', 0.35);
    solid(c, tube([[9, 24], [10, 36]], [5, 6]), '#f6d070', 2);
  },
  '🍔': () => {
    shadow(c, 0, 38, 42, 7, 0.5);
    solid(c, box(-37, 18, 74, 19, 9), mat('sand', '#c5823a', 40), 6);
    solid(c, box(-39, 7, 78, 14, 6), mat('sand', '#7a4426', 30), 5);
    solid(c, poly([[-40, 4], [40, 4], [26, 15], [16, 6], [-12, 6], [-20, 17], [-30, 6]]), '#f2b632', 2, 0.4);
    for (const x of [-20, 6, 26]) solid(c, box(x - 13, -3, 26, 7, 3), '#c02c1c', 2, 0.4);
    const pts: Pt[] = [-42, -30, -18, -6, 6, 18, 30, 42].map((x, i) => [x, -4 + (i % 2 ? 4 : -1)]);
    solid(c, tube(pts, pts.map(() => 6)), '#7db83a', 2, 0.3);
    const p = new Path2D();
    p.moveTo(-40, -6);
    p.bezierCurveTo(-42, -46, 42, -46, 40, -6);
    p.closePath();
    solid(c, p, mat('sand', '#c9813a', 50), 9, 0.35);
    inside(p, 40, 11, 38, (x, y) => y < -12 && solid(c, oval(x, y, 2.2, 1.4, x), '#f7e6bf', 0.7));
  },
  '🍳': () => {
    solid(c, tube([[20, 18], [48, 42]], [9, 10]), mat('wood', '#4a2a18', 30), 3);
    solid(c, oval(-6, -4, 40, 36), mat('metal', '#33373a', 40), 5, 0.4);
    solid(c, oval(-6, -4, 34, 30), mat('metal', '#24282b', 40), 5);
    solid(c, outline([[-32, -6], [-20, -24], [4, -26], [22, -12], [16, 12], [-6, 20], [-28, 12]]), '#fbf8f0', 4, 0.2);
    ball(-6, -4, 11, '#f2a414');
    shine(-10, -9, 4, 3);
  },
  '🍲': () => {
    bowl('#a04818', '#7a8a94', 'metal');
    c.save();
    c.clip(oval(0, -5, 37, 10.5));
    for (const [x, y, col] of [[-20, -6, '#e08a2a'], [-6, -2, '#6da03a'], [10, -8, '#e4c06a'], [22, -3, '#8a3c1c'], [2, -11, '#d2542c']] as const) solid(c, oval(x, y, 7, 4), col, 2.4, 0.35);
    c.restore();
    for (let i = 0; i < 4; i++) puff(c, Math.sin(i * 1.9) * 12, -24 - i * 7, 11, '#ffffff', 0.2);
  },
  '🥘': () => {
    solid(c, box(-50, -8, 100, 9, 4), mat('metal', '#3a3d40', 40), 3);
    P['🍲']();
  },
  '🫕': () => P['🍲'](),
  '🍜': () => {
    bowl('#9a4a18', '#b83226');
    c.save();
    c.beginPath();
    c.rect(-37, -40, 74, 38);
    c.clip();
    noodles('#f1cf7c', -8, 46, 30);
    c.restore();
    solid(c, oval(16, -11, 9, 6), '#fbf6ea', 2);
    solid(c, oval(16, -11, 4.6, 3), '#f0a020', 1.4);
    for (const d of [0, 7]) line([[-8 + d, -10], [28 + d, -50]], '#6a3a1c', 3);
  },
  '🍝': () => {
    plate(24, 48);
    noodles('#efc668', 10, 44, 60);
    solid(c, outline([[-22, 2], [-8, -14], [14, -13], [24, 2], [8, 11], [-12, 11]]), mat('snow', '#c23618', 30), 6, 0.35);
    ball(-6, -6, 7, '#6d3018', 'mud', 0.4);
    ball(8, -8, 7.5, '#6d3018', 'mud', 0.4);
    leaf(0, -14, 14, -0.7);
  },
  '🌮': () => {
    const back = new Path2D();
    back.arc(4, 26, 44, Math.PI, 0);
    back.closePath();
    solid(c, back, mat('sand', '#d79a3c', 30), 4);
    for (let i = 0; i < 9; i++) solid(c, outline([[-38 + i * 9, 6 - Math.sin((i / 8) * 3.14) * 28], [-30 + i * 9, -6 - Math.sin((i / 8) * 3.14) * 28], [-22 + i * 9, 6 - Math.sin((i / 8) * 3.14) * 26], [-30 + i * 9, 16 - Math.sin((i / 8) * 3.14) * 24]]), ['#7cb63c', '#c42f20', '#6d3018'][i % 3], 3, 0.35);
    const f = new Path2D();
    f.arc(-4, 32, 42, Math.PI, 0);
    f.closePath();
    solid(c, f, mat('sand', '#edb552', 30), 7, 0.25);
    inside(f, 24, 5, 42, (x, y, r) => dab(x, y, 2 + r() * 3, 1.4 + r() * 2, '#93581a', 0.4));
  },
  '🍡': () => {
    c.rotate(0.5);
    solid(c, tube([[0, -48], [0, 50]], [3, 3]), mat('wood', '#c8a064', 20), 1);
    ball(0, -28, 15, '#e88ea0', 'snow', 0.5);
    ball(0, -2, 15, '#f3ecdc', 'snow', 0.5);
    ball(0, 24, 15, '#8fb75c', 'snow', 0.5);
  },
  '🥤': () => {
    shadow(c, 0, 44, 22, 5, 0.5);
    solid(c, tube([[6, -30], [12, -50], [24, -52]], [5, 5, 5]), '#f2ede4', 2);
    solid(c, poly([[-25, -22], [25, -22], [18, 44], [-18, 44]]), mat('cloth', '#b8242c', 60), 8, 0.3);
    solid(c, poly([[-22, 4], [22, 4], [20.5, 18], [-20.5, 18]]), '#f5efe2', 2);
    solid(c, box(-28, -31, 56, 10, 4), '#efe9de', 3, 0.4);
  },
  '🍨': () => {
    bowl('#e9d9c2', '#a9c6d6');
    scoop(-14, -12, 17, '#7a4a2a');
    scoop(15, -12, 17, '#ef9fb4');
    scoop(0, -26, 17, '#f6e6bc');
    cherries(4, -44, 0.24);
  },
  '🍽️': () => {
    solid(c, oval(0, 0, 32, 32), '#f1eee8', 6, 0.3);
    c.strokeStyle = 'rgba(70,60,60,0.3)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(0, 0, 22, 0, 6.3);
    c.stroke();
    const steel = mat('metal', '#c4c9cd', 40);
    solid(c, tube([[-43, 44], [-43, -12]], [5, 4]), steel, 2, 0.4);
    for (const d of [-5, 0, 5]) solid(c, tube([[-43 + d, -12], [-43 + d, -42]], [3, 2.4]), steel, 1, 0.4);
    solid(c, tube([[43, 44], [43, 4]], [5, 5]), steel, 2, 0.4);
    solid(c, poly([[40, 4], [46, 4], [47, -44], [40, -30]]), steel, 2, 0.4);
  },

  // sweets
  '🍦': () => {
    cone(6);
    scoop(0, -4, 23, '#f3e4bd');
    scoop(0, -22, 17, '#f6e9c6');
    solid(c, outline([[-8, -34], [8, -34], [2, -50], [-3, -44]]), mat('snow', '#f8eecd', 30), 4, 0.3);
  },
  '🍫': () => {
    c.rotate(-0.25);
    solid(c, box(-28, -42, 56, 80, 4), '#4a2412', 6, 0.3);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) solid(c, box(-25 + i * 17.4, -39 + j * 17, 15, 14.6, 2), '#5c2f18', 3.4, 0.5);
    solid(c, poly([[-32, 8], [-16, 2], [0, 9], [16, 2], [32, 8], [31, 48], [-31, 48]]), mat('metal', '#a4252e', 30), 5, 0.4);
    solid(c, tube([[-30, 7], [-16, 1], [0, 8], [16, 1], [30, 7]], [5, 5, 5, 5, 5]), mat('metal', '#d9dde0', 20), 1.4, 0.5);
  },
  '🍬': () => {
    c.rotate(-0.4);
    for (const s of [-1, 1]) {
      const p = poly([[s * 20, -3], [s * 47, -19], [s * 42, -6], [s * 49, 1], [s * 42, 7], [s * 47, 19], [s * 20, 3]]);
      c.globalAlpha = 0.9;
      solid(c, p, mat('cloth', '#e0416a', 30), 3, 0.45);
      c.globalAlpha = 1;
      for (let i = -1; i < 2; i++) line([[s * 22, i], [s * 44, i * 11]], 'rgba(255,255,255,0.6)', 1);
    }
    const p = oval(0, 0, 26, 22);
    solid(c, p, '#d42a56', 9, 0.4);
    c.save();
    c.clip(p);
    for (let i = -3; i < 4; i++) line([[i * 14 - 10, -26], [i * 14, 0], [i * 14 + 10, 26]], 'rgba(255,240,240,0.9)', 5);
    c.restore();
    sphere(c, 0, 0, 25, 0.3);
    shine(-9, -10, 9, 5);
  },
  '🍭': () => {
    solid(c, tube([[0, 0], [0, 50]], [5, 5]), '#f3eee4', 2);
    for (let i = 60; i > 0; i--) {
      c.fillStyle = ['#d72c5a', '#f7e9dc', '#e98a2c', '#f7e9dc'][((i / 5) | 0) % 4];
      c.beginPath();
      c.arc(0, -14, (i / 60) * 34, 0, 6.3);
      c.fill();
    }
    c.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      c.strokeStyle = ['#d72c5a', '#fbf1e4', '#8e3cb0', '#f0b12c'][k];
      c.lineWidth = 6.6;
      c.beginPath();
      for (let i = 0; i < 40; i++) {
        const a = i * 0.13 + (k * Math.PI) / 2;
        c.lineTo(Math.cos(a) * i * 0.82, -14 + Math.sin(a) * i * 0.82);
      }
      c.stroke();
    }
    sphere(c, 0, -14, 34.5, 0.4);
    shine(-14, -28, 11, 6);
  },
  '🍩': () => {
    shadow(c, 0, 34, 40, 9, 0.5);
    const ring = (r: number, q: number, y: number) => {
      const p = new Path2D();
      p.ellipse(0, y, r, r * 0.86, 0, 0, 6.3);
      p.ellipse(0, y, q, q * 0.8, 0, 0, 6.3, true);
      return p;
    };
    solid(c, ring(43, 12, 3), mat('sand', '#c07c34', 40), 10, 0.25);
    const p = new Path2D();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * 6.283;
      const q = 37 + Math.sin(a * 9) * 2;
      if (i) p.lineTo(Math.cos(a) * q, -2 + Math.sin(a) * q * 0.86);
      else p.moveTo(q, -2);
    }
    p.ellipse(0, -1, 14, 11, 0, 0, 6.3, true);
    solid(c, p, '#e07a98', 7, 0.45);
    const r = rnd(6);
    for (let i = 0; i < 38; i++) {
      const a = r() * 6.28;
      const q = 18 + r() * 15;
      const x = Math.cos(a) * q;
      const y = -2 + Math.sin(a) * q * 0.86;
      const b = r() * 3;
      line([[x, y + 0.8], [x + Math.cos(b) * 5, y + 0.8 + Math.sin(b) * 5]], 'rgba(80,20,30,0.5)', 2.2);
      line([[x, y], [x + Math.cos(b) * 5, y + Math.sin(b) * 5]], ['#f7d23c', '#4aa0d8', '#fffaf0', '#6fb84a'][i % 4], 1.9);
    }
  },
  '🧁': () => {
    const p = poly([[-30, 4], [30, 4], [22, 44], [-22, 44]]);
    shadow(c, 0, 44, 26, 5, 0.5);
    solid(c, p, '#b8703a', 7);
    for (let i = -4; i < 5; i++) line([[i * 6.6, 6], [i * 4.9, 43]], i % 2 ? 'rgba(60,24,6,0.6)' : 'rgba(255,226,180,0.5)', 2);
    for (const [y, w] of [[2, 36], [-12, 28], [-25, 19], [-36, 10]] as Pt[]) solid(c, outline([[-w, y], [-w * 0.7, y - 11], [w * 0.7, y - 13], [w, y - 2], [w * 0.7, y + 7], [-w * 0.7, y + 8]]), mat('snow', '#f2a9bd', 40), 6, 0.35);
    cherries(3, -44, 0.24);
  },
  '🎂': () => {
    plate(32, 47);
    solid(c, box(-37, -4, 74, 36, 5), mat('sand', '#e6c994', 40), 7);
    solid(c, box(-37, 12, 74, 5, 1), '#d4495c', 1.4);
    solid(c, poly([[-37, -8], [37, -8], [37, 4], [29, 13], [22, 4], [14, 9], [6, 3], [-3, 12], [-12, 4], [-20, 9], [-29, 3], [-37, 9]]), '#fbf4ea', 3, 0.3);
    solid(c, oval(0, -8, 37, 8), '#fffaf2', 3, 0.3);
    for (const x of [-20, 0, 20]) {
      solid(c, box(x - 2, -30, 4, 22, 1), x ? '#4a86c4' : '#d4495c', 1.4);
      glow(c, x, -36, 13, '#ffb030', 0.9);
      solid(c, outline([[x - 2.6, -34], [x, -44], [x + 2.6, -34], [x, -30]]), '#ffe49a', 1);
      berry(x + (x ? 10 : -10), -8, 5);
    }
  },
  '🍰': () => cakeSlice('#edc983', '#fff4e6'),
  '🍪': () => {
    const p = outline([[-26, -32], [4, -40], [32, -26], [41, 4], [28, 32], [-2, 40], [-32, 28], [-41, -2]]);
    solid(c, p, mat('sand', '#c4873f', 40), 10, 0.25);
    inside(p, 40, 8, 40, (x, y, r) => dab(x, y, 2 + r() * 4, 1.4 + r() * 3, r() < 0.5 ? '#7a4616' : '#f0c37e', 0.45));
    for (const [x, y, s] of [[-18, -14, 6], [8, -22, 5], [20, 0, 6.5], [-4, 4, 6], [-22, 14, 5], [8, 22, 6], [25, 20, 4]] as const) solid(c, outline([[x - s, y - s * 0.6], [x + s * 0.6, y - s], [x + s, y + s * 0.5], [x - s * 0.5, y + s]]), '#3a1a0c', 2.4, 0.5);
  },
  '🌈': () => {
    ['#c92c2c', '#e8842a', '#f2cc3a', '#4e9e3e', '#3a7cc0', '#6a44a0'].forEach((col, i) => {
      const r = 45 - i * 6;
      const p = new Path2D();
      p.arc(0, 24, r, Math.PI, 0);
      p.arc(0, 24, r - 6.4, 0, Math.PI, true);
      p.closePath();
      solid(c, p, mat('snow', col, 26), 2.4, 0.4);
    });
    const r = rnd(5);
    for (let i = 0; i < 90; i++) {
      const a = Math.PI + r() * Math.PI;
      const q = 11 + r() * 33;
      c.fillStyle = 'rgba(255,255,255,0.8)';
      c.fillRect(Math.cos(a) * q, 24 + Math.sin(a) * q, 1.1, 1.1);
    }
  },

  // plants, sky and weather
  '🌸': () => {
    for (let i = 0; i < 5; i++) {
      c.save();
      c.rotate((i / 5) * 6.283);
      const p = new Path2D();
      p.moveTo(0, -4);
      p.bezierCurveTo(-24, -14, -20, -44, -4, -46);
      p.lineTo(0, -40);
      p.lineTo(4, -46);
      p.bezierCurveTo(20, -44, 24, -14, 0, -4);
      const g = c.createRadialGradient(0, 0, 4, 0, 0, 46);
      g.addColorStop(0, '#d8527e');
      g.addColorStop(0.4, '#f4a9c0');
      g.addColorStop(1, '#fde2ea');
      solid(c, p, g, 5, 0.25);
      for (const x of [-7, 0, 7]) line([[0, -8], [x, -36]], 'rgba(200,80,120,0.25)', 0.8);
      c.restore();
    }
    for (let i = 0; i < 12; i++) {
      const a = i * 0.52;
      line([[0, 0], [Math.cos(a) * 12, Math.sin(a) * 12]], '#f6d9a0', 1);
      dab(Math.cos(a) * 13, Math.sin(a) * 13, 2.6, 2.6, '#d08a10');
    }
    ball(0, 0, 5, '#d9a024');
  },
  '🌱': () => {
    solid(c, outline([[-34, 34], [-14, 24], [14, 24], [34, 34], [20, 46], [-20, 46]]), mat('dirt', undefined, 40), 6);
    solid(c, tube([[0, 32], [-2, 10], [2, -12]], [6, 5, 4]), '#7fae4a', 2);
    leaf(1, -8, 40, -0.55, '#6fae3a', 0.36);
    leaf(1, -8, 38, Math.PI + 0.5, '#5f9e32', 0.36);
  },
  '🌿': () => {
    const pts: Pt[] = [[-16, 46], [-4, 14], [6, -16], [20, -44]];
    solid(c, tube(pts, [5, 4.4, 3.4, 2]), '#5c7a34', 1.6);
    for (let i = 0; i < 7; i++) {
      const t = i / 6.5;
      const x = -14 + t * 32;
      const y = 34 - t * 76;
      leaf(x, y, 32 - t * 13, -0.35, '#4f8634', 0.24);
      leaf(x, y, 32 - t * 13, Math.PI + 0.75 - 1.1 * 0.2, '#437a2c', 0.24);
    }
  },
  '☀️': () => {
    glow(c, 0, 0, 62, '#ffb42a', 0.9);
    glow(c, 0, 0, 50, '#ff8a1a', 0.7);
    ball(0, 0, 27, '#ffcf4a', 'snow', 0.2);
    glow(c, 0, 0, 34, '#ffc23a', 1);
    glow(c, 0, 0, 24, '#fff3b8', 1);
  },
  '🌙': () => {
    glow(c, 0, 0, 52, '#cfe0ff', 0.4);
    const p = new Path2D();
    p.arc(0, 0, 36, 0.9, 5.1);
    p.arc(17, -8, 30, 4.5, 1.25, true);
    p.closePath();
    solid(c, p, mat('moon', '#e8e2d0', 60), 5, 0.25);
  },
  '🌍': () => {
    glow(c, 0, 0, 56, '#4a94ff', 0.5);
    ball(0, 0, 40, '#1d4f8f', 'snow', 0.2);
    c.save();
    c.clip(oval(0, 0, 40, 40));
    for (const p of [outline([[-14, -36], [14, -34], [20, -18], [6, -10], [12, 6], [4, 26], [-6, 30], [-10, 8], [-22, -4], [-24, -22]]), outline([[24, -8], [44, -14], [44, 18], [28, 14]]), outline([[-44, -10], [-34, -4], [-32, 16], [-46, 20]])]) solid(c, p, mat('leaves', '#5f7d3a', 40), 2);
    for (const [x, y, w] of [[-20, 12, 22], [14, 20, 24], [6, -24, 26], [-26, -16, 18], [26, 2, 18]] as const) dab(x, y, w, 5, '#ffffff', 0.75);
    dab(0, -40, 26, 9, '#ffffff');
    dab(0, 40, 22, 8, '#ffffff');
    c.restore();
    sphere(c, 0, 0, 40.5, 0.35);
  },
  '⭐': () => {
    glow(c, 0, 0, 46, '#ffb42a', 0.45);
    const p = new Path2D();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const q = i % 2 ? 20 : 45;
      if (i) p.lineTo(Math.cos(a) * q, 3 + Math.sin(a) * q);
      else p.moveTo(Math.cos(a) * q, 3 + Math.sin(a) * q);
    }
    p.closePath();
    c.lineJoin = 'round';
    for (let i = 0; i < 10; i++) {
      const v = (k: number): Pt => {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const q = k % 2 ? 20 : 45;
        return [Math.cos(a) * q, 3 + Math.sin(a) * q];
      };
      const [a, b] = [v(i), v(i + 1)];
      const lit = Math.max(0, -((a[0] + b[0]) * 0.5 * 0.6 + (a[1] + b[1]) * 0.5 * 0.8) / 34) + (i % 2 ? 0.24 : 0);
      c.fillStyle = c.strokeStyle = blend('#c17a10', '#fff0b4', Math.min(1, 0.12 + lit * 0.8));
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(0, 3);
      c.lineTo(...a);
      c.lineTo(...b);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.strokeStyle = 'rgba(120,66,4,0.55)';
    c.lineWidth = 1.4;
    c.stroke(p);
    shine(-9, -12, 6, 3.5);
  },
  '❄️': () => {
    glow(c, 0, 0, 44, '#8fd0ff', 0.4);
    for (let k = 0; k < 6; k++) {
      c.save();
      c.rotate((k * Math.PI) / 3);
      for (const [col, w] of [['#6a9ec4', 6], ['#e8f7ff', 3.4]] as const) {
        line([[0, 0], [0, -44]], col, w);
        for (const [y, l] of [[-16, 10], [-28, 12]] as Pt[]) for (const s of [-1, 1]) line([[0, y], [s * l, y - l * 0.75]], col, w * 0.8);
      }
      c.restore();
    }
  },
  '🔥': () => {
    glow(c, 0, 8, 54, '#ff6a10', 0.55);
    const f = (k: number, a: string, b: string) => {
      c.save();
      c.translate(0, 42);
      c.scale(k, k);
      const p = new Path2D();
      p.moveTo(0, 0);
      p.bezierCurveTo(-34, 0, -38, -28, -24, -46);
      p.bezierCurveTo(-22, -36, -18, -34, -14, -34);
      p.bezierCurveTo(-18, -56, -6, -76, 6, -88);
      p.bezierCurveTo(4, -66, 18, -58, 20, -42);
      p.bezierCurveTo(24, -46, 25, -50, 24, -56);
      p.bezierCurveTo(42, -32, 34, 0, 0, 0);
      const g = c.createLinearGradient(0, -86, 0, 0);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      c.fillStyle = g;
      c.fill(p);
      c.restore();
    };
    f(1, '#c8280a', '#f0560e');
    f(0.76, '#ee6a12', '#ffa01e');
    f(0.5, '#ffc23a', '#fff0b0');
    glow(c, 0, 26, 24, '#fff2b0', 0.7);
  },
  '💧': () => {
    const p = new Path2D();
    p.moveTo(0, -46);
    p.bezierCurveTo(8, -22, 31, -4, 31, 15);
    p.bezierCurveTo(31, 52, -31, 52, -31, 15);
    p.bezierCurveTo(-31, -4, -8, -22, 0, -46);
    const g = c.createLinearGradient(-20, -40, 20, 44);
    g.addColorStop(0, '#d5f0fb');
    g.addColorStop(0.45, '#4aa2d6');
    g.addColorStop(1, '#134f86');
    solid(c, p, g, 9, 0.5);
    dab(9, 28, 15, 9, '#b8ecff', 0.75);
    shine(-13, 6, 6, 13, 0.25, 0.95);
  },
  '⚡': () => {
    glow(c, 0, 0, 50, '#ffd23a', 0.6);
    solid(c, poly([[10, -48], [-28, 6], [-4, 6], [-12, 48], [28, -10], [4, -10]]), paint(c, '#f4b51c', -48, 48), 4, 0.5);
  },
  '🌊': () => {
    solid(c, outline([[-48, 40], [-46, 0], [-20, -32], [14, -34], [32, -14], [14, -18], [6, 0], [20, 16], [48, 14], [48, 40]]), paint(c, '#2d7ba0', -36, 60), 8, 0.4);
    for (let i = 0; i < 16; i++) puff(c, -30 + i * 4.4, -26 - Math.sin(i / 5) * 9, 6, '#ffffff', 0.7);
  },
  '🫧': () => {
    for (const [x, y, r] of [[-12, 8, 28], [24, -18, 17], [26, 26, 10], [-20, -34, 9]] as const) {
      const g = c.createRadialGradient(x, y, r * 0.55, x, y, r);
      g.addColorStop(0, 'rgba(200,236,255,0.10)');
      g.addColorStop(0.8, 'rgba(150,205,240,0.35)');
      g.addColorStop(0.93, 'rgba(240,190,235,0.75)');
      g.addColorStop(1, 'rgba(255,255,255,0.9)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, 6.3);
      c.fill();
      shine(x - r * 0.4, y - r * 0.45, r * 0.32, r * 0.18);
      shine(x + r * 0.45, y + r * 0.5, r * 0.2, r * 0.1, -0.7, 0.6);
    }
  },

  // animals
  '🐶': () =>
    head({
      fur: '#b57a42',
      ear: 'floppy',
      snout: 1.12,
      marks: () => solid(c, outline([[-6, -40], [6, -40], [7, -10], [16, 14], [-16, 14], [-7, -10]]), mat('fur', '#f4ead8', 50), 2),
      after: () => solid(c, outline([[-5, 24], [5, 24], [5.5, 34], [0, 38], [-5.5, 34]]), '#d0606a', 2.4, 0.35),
    }),
  '🐱': () =>
    head({
      fur: '#c98a4c',
      ear: 'point',
      eye: '#8fae2c',
      slit: true,
      nose: '#c9716a',
      snout: 0.85,
      marks: () => {
        for (const x of [-8, 0, 8]) line([[x, -34], [x * 0.8, -20]], '#6d3a14', 3.6);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line([[s * 36, -4 + i * 9], [s * 25, -1 + i * 7]], '#6d3a14', 3);
      },
    }),
  '😾': () => {
    P['🐱']();
    for (const s of [-1, 1]) line([[s * 5, -10], [s * 21, -18]], '#4a260c', 4);
  },
  '🐹': () =>
    head({
      fur: '#cf9a5a',
      ear: 'round',
      w: 37,
      nose: '#d18a80',
      snout: 0.85,
      marks: () => {
        for (const s of [-1, 1]) dab(s * 24, 16, 22, 20, '#fbf2e2');
        dab(0, 26, 26, 16, '#fbf2e2');
      },
      after: () => solid(c, box(-3.2, 21, 6.4, 6, 1), '#f6efdc', 1.2),
    }),
  '🐰': () => {
    c.translate(0, 6);
    head({ fur: '#c9b7a2', ear: 'long', w: 28, h: 29, nose: '#cf8078', snout: 0.88, muzzle: '#f5eee2', after: () => solid(c, box(-3.2, 21, 6.4, 7, 1), '#f8f3e8', 1.2) });
  },
  '🐻': () => head({ fur: '#6d4426', ear: 'round', muzzle: '#b98d62', snout: 1.1 }),
  '🐼': () =>
    head({
      fur: '#efeae0',
      ear: 'round',
      inner: '#1c1a1a',
      muzzle: '#f7f3ea',
      marks: () => {
        for (const s of [-1, 1]) {
          c.save();
          c.translate(s * 15, -4);
          c.rotate(s * 0.5);
          solid(c, oval(0, 0, 9.5, 13), mat('fur', '#262222', 30), 3);
          c.restore();
        }
      },
    }),
  '🦊': () =>
    head({
      fur: '#c9601e',
      ear: 'point',
      inner: '#f0dcc4',
      eye: '#b07a1c',
      muzzle: '#f6eadb',
      h: 31,
      marks: () => {
        for (const s of [-1, 1]) solid(c, outline([[s * 40, -6], [s * 18, 0], [s * 8, 12], [s * 6, 40], [s * 40, 40]]), mat('fur', '#f6eadb', 50), 4);
      },
    }),
  '🐷': () => {
    const skin = '#e2a094';
    for (const s of [-1, 1]) solid(c, outline([[s * 14, -30], [s * 34, -46], [s * 40, -28], [s * 30, -14]]), mat('snow', blend(skin, '#b05a50', 0.25), 40), 5);
    const p = oval(0, 0, 37, 35);
    solid(c, p, mat('snow', skin, 50), 13, 0.2);
    hairs(p, skin, 4, 200, 6);
    for (const s of [-1, 1]) eye(s * 16, -9, 5, '#4a3222');
    solid(c, oval(0, 10, 17, 12), mat('snow', '#d48678', 40), 6, 0.25);
    for (const s of [-1, 1]) solid(c, oval(s * 6, 10, 3, 5), '#4c1c16', 1.5);
    line([[-11, 25], [0, 28], [11, 25]], '#7a342c', 2);
  },
  '🐢': () => {
    for (const [x, y, a] of [[-30, 26, 2.4], [30, 26, 0.7], [-30, -8, 3.8], [30, -8, -0.7]] as const) solid(c, tube([[x * 0.6, y * 0.6 + 4], [x + Math.cos(a) * 10, y + Math.sin(a) * 6]], [14, 9]), mat('leather', '#6f8a4a', 24), 4);
    solid(c, tube([[0, -14], [0, -34]], [14, 20]), mat('leather', '#7c9654', 24), 5);
    for (const s of [-1, 1]) eye(s * 6, -37, 3.4, '#8a6a1c');
    const p = oval(0, 8, 33, 30);
    solid(c, p, mat('leather', '#6a5a2a', 50), 10, 0.25);
    c.save();
    c.clip(p);
    const hex = (x: number, y: number, r: number) => {
      const h = new Path2D();
      for (let i = 0; i < 6; i++) h.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r);
      h.closePath();
      solid(c, h, mat('leather', '#8a7a3c', 30), 4, 0.3);
      c.strokeStyle = '#2e2410';
      c.lineWidth = 1.6;
      c.stroke(h);
    };
    hex(0, 8, 13);
    for (let i = 0; i < 6; i++) hex(Math.cos(0.52 + (i * Math.PI) / 3) * 23, 8 + Math.sin(0.52 + (i * Math.PI) / 3) * 23, 13);
    c.restore();
  },
  '🦜': () => {
    solid(c, tube([[4, 18], [16, 50]], [16, 7]), mat('leaves', '#23548f', 30), 4);
    const p = outline([[-14, -40], [8, -42], [22, -22], [26, 10], [10, 34], [-10, 28], [-20, 4], [-22, -20]]);
    solid(c, p, mat('leaves', '#c02a1c', 30), 11, 0.25);
    const w = outline([[8, -16], [24, -8], [30, 20], [20, 44], [6, 18]]);
    solid(c, w, mat('leaves', '#2f7a34', 24), 6);
    c.save();
    c.clip(w);
    for (let i = 0; i < 7; i++) line([[4, -4 + i * 8], [20, 2 + i * 8], [34, -4 + i * 8]], i < 3 ? '#e8c02c' : '#1d4c86', 2.6);
    c.restore();
    solid(c, oval(-10, -27, 11, 10), '#f3ece0', 3);
    eye(-9, -28, 4.2, '#d8b03a');
    solid(c, outline([[-18, -34], [-34, -28], [-36, -10], [-28, -16], [-19, -18]]), '#2a2422', 4, 0.5);
    solid(c, tube([[-34, 38], [36, 36]], [7, 6]), mat('bark', undefined, 30), 3);
    for (const x of [-6, 4]) solid(c, tube([[x, 28], [x, 38]], [5, 6]), '#5a5048', 2);
  },
  '🦄': () => {
    const coat = '#e9e3dc';
    solid(c, outline([[4, -34], [30, -20], [44, 14], [44, 54], [6, 54], [8, 14]]), mat('fur', coat, 60), 10);
    solid(c, outline([[-2, -36], [16, -44], [40, -20], [48, 20], [44, 50], [30, 30], [22, 0], [8, -20]]), mat('fur', '#8a5aa8', 26), 6);
    solid(c, outline([[4, -28], [14, -48], [18, -26]]), mat('fur', coat, 40), 4);
    const p = outline([[-2, -32], [18, -26], [22, -4], [4, 14], [-20, 34], [-36, 30], [-38, 16], [-22, -4], [-12, -24]]);
    solid(c, p, mat('fur', coat, 60), 9, 0.2);
    hairs(p, coat, 6, 260, 7);
    dab(-30, 24, 12, 10, '#c99a94', 0.7);
    dab(-33, 21, 2.6, 2, '#2a1614');
    line([[-36, 29], [-24, 27]], '#6a4a44', 1.6);
    eye(-4, -10, 4.8, '#3a2a5a');
    const h = poly([[-14, -24], [-5, -28], [-26, -52]]);
    solid(c, h, '#dcb860', 3, 0.5);
    for (let i = 1; i < 5; i++) line([[-14 - i * 2.4, -24 - i * 5.4], [-5 - i * 4.1, -27 - i * 4.8]], '#7d5a1a', 1);
  },
  '🐉': () => {
    const s = '#3f7a3c';
    for (const k of [-1, 1]) solid(c, tube([[k * 16, -26], [k * 28, -40], [k * 26, -52]], [10, 7, 2]), mat('wood', '#cbb68a', 20), 3);
    const p = outline([[-24, -30], [0, -37], [24, -30], [36, -6], [26, 18], [18, 40], [-18, 40], [-26, 18], [-36, -6]]);
    solid(c, p, mat('leather', s, 26), 13, 0.25);
    for (const k of [-1, 1]) solid(c, outline([[k * 32, -12], [k * 49, -20], [k * 46, 4], [k * 31, 8]]), mat('leather', '#a8481c', 26), 4);
    for (let i = 0; i < 4; i++) solid(c, poly([[-4, -28 + i * 9], [0, -38 + i * 9], [4, -28 + i * 9]]), '#a8481c', 1.4);
    solid(c, outline([[-18, 8], [18, 8], [21, 32], [10, 42], [-10, 42], [-21, 32]]), mat('leather', blend(s, '#d8d08a', 0.35), 24), 7, 0.25);
    for (const k of [-1, 1]) {
      eye(k * 15, -9, 6.4, '#e0a01c', true);
      line([[k * 7, -15], [k * 23, -20]], blend(s, '#081408', 0.5), 5);
      dab(k * 8, 18, 3, 2.4, '#0c1408');
      solid(c, poly([[k * 11 - 2.4, 33], [k * 11 + 2.4, 33], [k * 11, 41]]), '#f3ecd8', 1);
    }
    line([[-17, 32], [0, 35], [17, 32]], '#122410', 1.8);
  },
  '🐸': () => {
    for (const s of [-1, 1]) solid(c, oval(s * 19, -24, 13, 13), mat('leather', '#5c9a34', 30), 5);
    const p = outline([[-28, -20], [28, -20], [44, 6], [32, 32], [-32, 32], [-44, 6]]);
    solid(c, p, mat('leather', '#5c9a34', 40), 12, 0.3);
    dab(0, 28, 34, 12, '#dfe6a8', 0.8);
    for (const s of [-1, 1]) {
      eyeball(c, s * 19, -25, 9, '#c79a2a');
      dab(s * 4, -4, 1.8, 1.3, '#0e1a06');
    }
    c.strokeStyle = '#24410e';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-34, 8);
    c.quadraticCurveTo(0, 26, 34, 8);
    c.stroke();
  },
  '🐟': () => tuna('#5b86a4'),
  '🐠': () => tuna('#e07a1e'),
  '🐡': () => balloonFish('#b8923e'),
  '🦈': () => {
    solid(c, outline([[-48, 4], [-20, -14], [16, -14], [34, -2], [48, -22], [46, 4], [50, 22], [33, 8], [10, 18], [-20, 18]]), mat('sand', '#66747f', 60), 8, 0.25);
    dab(-12, 15, 30, 7, '#e9ecec', 0.9);
    solid(c, outline([[-6, -12], [8, -40], [14, -14]]), mat('sand', '#55636d', 40), 3);
    solid(c, outline([[-10, 12], [2, 36], [8, 14]]), mat('sand', '#55636d', 40), 3);
    eye(-32, -1, 2.8, '#1c1c1c');
    for (let i = 0; i < 4; i++) line([[-20 + i * 4, -4], [-21 + i * 4, 7]], 'rgba(20,26,30,0.7)', 1.2);
    line([[-44, 9], [-34, 11], [-26, 8]], '#3a1a18', 2);
  },
  '🐙': () => {
    const k = '#a8432c';
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1;
      const j = i % 3;
      solid(c, tube([[s * (4 + j * 7), 8], [s * (14 + j * 11), 28 - j * 5], [s * (8 + j * 15), 44 - j * 9], [s * (17 + j * 15), 44 - j * 14]], [11, 9, 6, 3]), mat('leather', k, 24), 3, 0.3);
    }
    solid(c, outline([[-24, -34], [0, -46], [24, -34], [28, -8], [18, 14], [-18, 14], [-28, -8]]), mat('leather', k, 34), 12, 0.3);
    shine(-9, -31, 9, 6, -0.4, 0.5);
    for (const s of [-1, 1]) eyeball(c, s * 11, -1, 6.6, '#d8a83a');
  },
  '🦑': () => {
    const k = '#c07a72';
    for (let i = -3; i < 4; i++) solid(c, tube([[i * 3.4, 10], [i * 6, 28], [i * 5 + 4, 46]], [6, 5, 2]), mat('leather', k, 20), 2);
    for (const s of [-1, 1]) solid(c, outline([[s * 6, -44], [s * 32, -24], [s * 14, -14]]), mat('leather', k, 24), 3);
    solid(c, outline([[0, -52], [12, -34], [15, 4], [8, 16], [-8, 16], [-15, 4], [-12, -34]]), mat('leather', k, 30), 7, 0.35);
    for (const s of [-1, 1]) eyeball(c, s * 8, 8, 5, '#d8c03a');
  },
  '🦀': () => {
    const k = '#b83c1a';
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) solid(c, tube([[s * 20, 10 + i * 4], [s * (38 + i), 6 + i * 9], [s * (44 - i * 3), 24 + i * 9]], [6, 5, 2]), mat('leather', k, 20), 2);
      solid(c, tube([[s * 22, 0], [s * 38, -8], [s * 34, -22]], [8, 7, 7]), mat('leather', k, 20), 3);
      solid(c, outline([[s * 24, -22], [s * 22, -44], [s * 32, -34], [s * 42, -47], [s * 46, -26], [s * 34, -15]]), mat('leather', '#cc4a20', 26), 5, 0.4);
      line([[s * 9, -8], [s * 11, -20]], k, 3);
      ball(s * 11, -22, 4.6, '#141010');
    }
    solid(c, outline([[-26, -10], [0, -16], [26, -10], [33, 8], [18, 26], [-18, 26], [-33, 8]]), mat('leather', '#c24418', 34), 9, 0.4);
  },
  '🐚': () => {
    shadow(c, 0, 38, 36, 6, 0.4);
    const p = outline([[-10, 38], [10, 38], [24, 26], [44, 2], [30, -26], [0, -40], [-30, -26], [-44, 2], [-24, 26]]);
    const g = c.createRadialGradient(0, 40, 6, 0, 30, 76);
    g.addColorStop(0, '#fbe7d6');
    g.addColorStop(0.5, '#e6a58c');
    g.addColorStop(0.75, '#f6d9c4');
    g.addColorStop(1, '#c97c66');
    solid(c, p, g, 9, 0.35);
    c.save();
    c.clip(p);
    for (let i = -6; i < 7; i++) {
      const a = -Math.PI / 2 + i * 0.2;
      line([[0, 38], [Math.cos(a) * 82, 38 + Math.sin(a) * 82]], 'rgba(120,52,36,0.5)', 1.8);
      line([[1.6, 38], [2 + Math.cos(a) * 82, 38 + Math.sin(a) * 82]], 'rgba(255,246,236,0.6)', 1.2);
    }
    c.restore();
  },
  '🦪': () => {
    solid(c, outline([[-40, -8], [-20, -36], [16, -38], [42, -14], [30, 4], [-26, 6]]), mat('rock', '#7c7468', 40), 8);
    solid(c, outline([[-30, -8], [-14, -28], [14, -30], [32, -12], [20, 0], [-20, 2]]), '#d9d2de', 6, 0.4);
    solid(c, outline([[-42, 8], [-20, 2], [22, 0], [42, 8], [30, 32], [0, 40], [-30, 32]]), mat('rock', '#857c6e', 40), 8);
    solid(c, oval(0, 12, 31, 12), '#cfc6d6', 5, 0.4);
    ball(2, 7, 11, '#f3eef0');
    shine(-2, 3, 4, 3);
  },
  '🪸': () => {
    const branch = (x: number, y: number, a: number, l: number, w: number, d: number) => {
      const e: Pt = [x + Math.cos(a) * l, y + Math.sin(a) * l];
      solid(c, tube([[x, y], [x + Math.cos(a + 0.2) * l * 0.5, y + Math.sin(a + 0.2) * l * 0.5], e], [w, w * 0.85, w * 0.72]), mat('leather', '#d8536a', 20), w * 0.28, 0.3);
      if (d) for (const s of [-0.5, 0.42]) branch(e[0], e[1], a + s, l * 0.74, w * 0.7, d - 1);
      else dab(e[0], e[1], w * 0.6, w * 0.6, '#ffe2dc', 0.9);
    };
    solid(c, outline([[-34, 36], [0, 30], [34, 36], [26, 46], [-26, 46]]), mat('rock', undefined, 40), 5);
    for (const a of [-2.3, -1.6, -0.85]) branch((a + 1.57) * 14, 36, a, 28, 12, 2);
  },

  // people
  '👩‍🍳': () => portrait({ hair: '#4a2a18', style: 'bun', shirt: '#f0ece4', after: chefHat }),
  '👨‍🍳': () => portrait({ skin: '#c98d62', hair: '#241812', shirt: '#f0ece4', beard: '#2c1c14', after: chefHat }),
  '🧑‍🍳': () => portrait({ skin: '#a8714a', hair: '#1c1410', shirt: '#f0ece4', after: chefHat }),
  '👨': () => portrait({ hair: '#3a2416', style: 'short', shirt: '#3c5a7c' }),
  '👩': () => portrait({ skin: '#e2b08c', hair: '#6a3a1c', style: 'long', shirt: '#8c3a4c' }),
  '🧑': () => portrait({ skin: '#b27a50', hair: '#1c1410', style: 'curly', shirt: '#c08a2c' }),
  '👧': () => portrait({ skin: '#e6b896', hair: '#8a5424', style: 'long', shirt: '#4c8c7c', child: true }),
  '👦': () => portrait({ skin: '#8f5c3a', hair: '#17100c', style: 'curly', shirt: '#b8412c', child: true }),
  '🧒': () => portrait({ skin: '#dfa982', hair: '#c08a3c', style: 'short', shirt: '#5a7a3c', child: true }),
  '👵': () => portrait({ skin: '#e0b496', hair: '#d9d5cf', style: 'bun', shirt: '#7a5a8c', old: true, after: spectacles }),
  '👴': () => portrait({ skin: '#d8a888', hair: '#cfcac2', style: 'none', shirt: '#5c5a4c', old: true, beard: '#dcd8d0', after: spectacles }),
  '🧔': () => portrait({ skin: '#cf9a74', hair: '#5a2f16', beard: '#5a2f16', shirt: '#4a4f3c' }),
  '👱': () => portrait({ skin: '#e6b896', hair: '#d2a650', style: 'short', shirt: '#3c6a5a' }),
  '🧙': () =>
    portrait({
      hair: '#d8d4cc',
      beard: '#e4e0d8',
      old: true,
      style: 'long',
      shirt: '#3a2c6c',
      after: () => {
        solid(c, outline([[-42, -22], [0, -32], [42, -22], [30, -14], [0, -20], [-30, -14]]), mat('cloth', '#33285e', 30), 4);
        solid(c, outline([[-24, -24], [-6, -50], [16, -56], [10, -44], [24, -24], [0, -30]]), mat('cloth', '#3f3272', 30), 6);
        star(c, 0, -36, 5);
        c.fillStyle = '#e8c04a';
        c.fill();
      },
    }),
  '🦸': () => {
    solid(c, outline([[-30, 22], [30, 22], [50, 56], [-50, 56]]), mat('cloth', '#a81c24', 30), 6);
    portrait({
      hair: '#1c1614',
      shirt: '#23489a',
      after: () => {
        const m = new Path2D();
        m.moveTo(-25, -13);
        m.quadraticCurveTo(0, -8, 25, -13);
        m.quadraticCurveTo(24, 3, 11, 2);
        m.quadraticCurveTo(0, -2, -11, 2);
        m.quadraticCurveTo(-24, 3, -25, -13);
        for (const s of [-1, 1]) m.ellipse(s * 10, -5.6, 5.4, 3.2, 0, 0, 6.3, true);
        solid(c, m, mat('leather', '#a81c24', 20), 2);
      },
    });
  },
  '🧑‍🎤': () => portrait({ skin: '#c78c66', hair: '#a02c5c', style: 'curly', shirt: '#1c1a20' }),
  '🧑‍🚀': () => {
    solid(c, oval(0, -6, 45, 43), mat('snow', '#e4e4e2', 60), 9, 0.3);
    c.save();
    c.beginPath();
    c.ellipse(0, -4, 34, 31, 0, 0, 6.3);
    c.clip();
    c.fillStyle = '#10151c';
    c.fillRect(-50, -50, 100, 100);
    c.scale(0.86, 0.86);
    portrait({ skin: '#cf9a74', hair: '#2a1a12', shirt: '#dcdcd8' });
    c.restore();
    c.strokeStyle = '#9aa0a4';
    c.lineWidth = 4;
    c.beginPath();
    c.ellipse(0, -4, 34, 31, 0, 0, 6.3);
    c.stroke();
    shine(-15, -20, 14, 7, -0.6, 0.55);
    solid(c, outline([[-34, 30], [34, 30], [46, 56], [-46, 56]]), mat('cloth', '#e2e2de', 30), 6);
  },
  '👽': () => {
    const p = outline([[-24, -40], [0, -48], [24, -40], [38, -14], [26, 14], [8, 42], [-8, 42], [-26, 14], [-38, -14]]);
    solid(c, p, mat('snow', '#8f9a86', 60), 13, 0.2);
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * 15, -4);
      c.rotate(s * -0.5);
      dab(0, 0, 14, 19, '#2a3026', 0.6);
      solid(c, oval(0, 0, 9, 15), '#0a0b0e', 3, 0.5);
      shine(-2, -7, 3, 5, 0, 0.85);
      c.restore();
      dab(s * 2, 19, 1.2, 1.8, '#1c2218');
    }
    line([[-6, 29], [0, 30], [6, 29]], '#3c4436', 1.8);
  },
  '🤖': () => {
    solid(c, tube([[0, -34], [0, -46]], [4, 3]), '#7c858c', 1);
    glow(c, 0, -47, 12, '#ff4a30', 0.9);
    ball(0, -47, 4.4, '#d2301c');
    for (const s of [-1, 1]) solid(c, box(s * 38 - 6, -14, 12, 24, 4), mat('metal', '#6c757c', 30), 3, 0.3);
    solid(c, box(-34, -34, 68, 66, 13), mat('metal', '#aeb6bb', 50), 9, 0.35);
    solid(c, box(-27, -22, 54, 24, 9), '#0e1418', 4, 0.3);
    for (const s of [-1, 1]) {
      glow(c, s * 12, -10, 15, '#38c8ff', 1);
      ball(s * 12, -10, 5.6, '#a8ecff');
    }
    for (let i = -3; i < 4; i++) solid(c, box(i * 6 - 2, 12, 4, 11, 1), '#23292d', 1);
    for (const [x, y] of [[-29, -29], [29, -29], [-29, 27], [29, 27]] as Pt[]) ball(x, y, 2.2, '#7c858c');
  },

  // buildings and machines
  '🏠': () => house('#f0b898', '#b4624a'),
  '🏪': () => {
    house('#f6dcb0', '#a86a48');
    for (let i = 0; i < 8; i++) solid(c, poly([[-34 + i * 8.5, -4], [-25.5 + i * 8.5, -4], [-25.5 + i * 8.5, 8], [-34 + i * 8.5, 8]]), i % 2 ? '#f2ece0' : '#b8302a', 2);
  },
  '🏨': () => {
    shadow(c, 0, 44, 36, 6, 0.6);
    solid(c, box(-30, -42, 60, 86, 2), mat('brick', '#f0c0a0', 40), 6);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) solid(c, box(-24 + i * 13, -34 + j * 16, 8, 10, 1), (i * 3 + j) % 4 ? '#ffe0a0' : '#33404c', 1.4);
    solid(c, box(-9, 26, 18, 18, 1), glass(c, 26, 44), 2);
    solid(c, box(-15, 21, 30, 5, 1), mat('cloth', '#8a1f2a', 20), 1.4);
  },
  '🏫': () => {
    house('#f0d0a0', '#c0503c');
    solid(c, oval(0, -20, 8, 8), '#f3eee0', 2);
    line([[0, -20], [0, -25]], '#1c1614', 1.4);
    line([[0, -20], [4, -18]], '#1c1614', 1.4);
  },
  '🏭': () => {
    shadow(c, 0, 40, 46, 6, 0.6);
    for (const [x, h] of [[-30, 44], [-14, 36]] as Pt[]) {
      for (let i = 0; i < 5; i++) puff(c, x + i * 5, 2 - h - i * 7, 6 + i * 2.4, '#d6d2cc', 0.5);
      solid(c, poly([[x - 5, 4 - h], [x + 5, 4 - h], [x + 7, 14], [x - 7, 14]]), mat('brick', '#e08464', 26), 3);
    }
    solid(c, poly([[-44, 6], [-6, 6], [-6, -6], [10, 6], [10, -6], [26, 6], [26, -6], [44, 6], [44, 40], [-44, 40]]), mat('brick', '#eaa480', 44), 5);
    for (let i = 0; i < 5; i++) solid(c, box(-38 + i * 16.5, 16, 10, 11, 1), i % 2 ? '#ffdf98' : '#3a4854', 1.6);
  },
  '🏰': () => {
    shadow(c, 0, 42, 46, 6, 0.6);
    const s = mat('stone', '#f0dcba', 40);
    for (const x of [-34, 34]) {
      solid(c, box(x - 11, -18, 22, 60, 1), s, 5);
      solid(c, poly([[x - 14, -16], [x, -46], [x + 14, -16]]), mat('leather', '#3a5a8c', 22), 4);
    }
    solid(c, box(-26, 2, 52, 40, 1), s, 5);
    solid(c, box(-12, -26, 24, 40, 1), s, 5);
    solid(c, poly([[-16, -24], [0, -52], [16, -24]]), mat('leather', '#46689c', 22), 4);
    const d = new Path2D();
    d.moveTo(-9, 42);
    d.lineTo(-9, 26);
    d.arc(0, 26, 9, Math.PI, 0);
    d.lineTo(9, 42);
    d.closePath();
    solid(c, d, mat('wood', '#4c2c18', 24), 3);
    for (const [x, y] of [[-34, 0], [34, 0], [0, -12]] as Pt[]) {
      solid(c, box(x - 2.6, y - 5, 5.2, 10, 2.6), '#ffdf96', 1);
      glow(c, x, y, 9, '#ffc86a', 0.5);
    }
  },
  '🚀': () => {
    c.rotate(0.6);
    glow(c, 0, 46, 24, '#ff7a1a', 0.9);
    solid(c, outline([[-7, 32], [7, 32], [4, 48], [0, 56], [-4, 48]]), '#ffce5a', 2);
    for (const s of [-1, 1]) solid(c, outline([[s * 12, 6], [s * 28, 24], [s * 27, 38], [s * 11, 30]]), mat('metal', '#a8282a', 30), 4, 0.3);
    solid(c, box(-9, 28, 18, 7, 2), mat('metal', '#4c5358', 20), 2);
    const p = new Path2D();
    p.moveTo(0, -52);
    p.bezierCurveTo(22, -32, 17, 10, 12, 30);
    p.lineTo(-12, 30);
    p.bezierCurveTo(-17, 10, -22, -32, 0, -52);
    solid(c, p, mat('metal', '#e2e4e4', 50), 8, 0.3);
    c.save();
    c.clip(p);
    c.fillStyle = 'rgba(168,40,42,0.92)';
    c.fillRect(-30, -56, 60, 23);
    c.fillRect(-30, 14, 60, 4);
    c.restore();
    solid(c, oval(0, -15, 8.4, 8.4), '#7c858a', 2, 0.4);
    solid(c, oval(0, -15, 6, 6), glass(c, -21, -9), 1.4, 0.4);
  },
  '🛸': () => {
    glow(c, 0, 24, 36, '#6affc0', 0.55);
    const d = new Path2D();
    d.arc(0, -4, 21, Math.PI, 0);
    d.closePath();
    c.globalAlpha = 0.85;
    solid(c, d, glass(c, -26, -2), 5, 0.5);
    c.globalAlpha = 1;
    shine(-8, -17, 7, 4);
    solid(c, outline([[-48, 4], [-24, -9], [24, -9], [48, 4], [22, 20], [-22, 20]]), mat('metal', '#a6b0b5', 50), 7, 0.4);
    for (let i = -2; i < 3; i++) {
      glow(c, i * 16, 6 - Math.abs(i), 9, i % 2 ? '#ffb23a' : '#58ffc0', 1);
      ball(i * 16, 6 - Math.abs(i), 2.8, i % 2 ? '#ffd890' : '#c8ffe8');
    }
  },
  '🚚': () => {
    shadow(c, 0, 38, 48, 6, 0.6);
    solid(c, box(-48, -26, 60, 54, 3), mat('metal', '#e9e4da', 60), 5, 0.2);
    solid(c, box(-48, 4, 60, 7, 0), '#c0304c', 1);
    solid(c, outline([[12, -10], [30, -12], [40, 6], [49, 10], [49, 28], [12, 28]]), paint(c, '#c0304c', -14, 40), 4, 0.3);
    solid(c, poly([[19, -6], [30, -7], [37, 7], [19, 7]]), glass(c, -7, 7), 2);
    dab(47, 17, 4, 4, '#fff2b8');
    for (const x of [-28, 30]) tire(c, x, 29, 11, 0.4);
  },
  '🚗': () => {
    shadow(c, 0, 30, 46, 6, 0.6);
    solid(c, outline([[-48, 6], [-34, 0], [-20, -20], [14, -21], [30, -1], [47, 4], [48, 24], [-48, 24]]), paint(c, '#a8242a', -22, 30), 5, 0.3);
    solid(c, poly([[-27, 0], [-16, -15], [-3, -16], [-3, 0]]), glass(c, -16, 0), 2);
    solid(c, poly([[1, 0], [1, -16], [12, -16], [23, 0]]), glass(c, -16, 0), 2);
    dab(45, 9, 5, 4, '#fff4c0');
    dab(-46, 9, 4, 4, '#ff3a2a');
    for (const x of [-27, 28]) tire(c, x, 24, 11, 0.4);
  },
  '🚲': () => bike('#2f6a8c', false),
  '🛵': () => bike('#4a8c6a', true),
  '🏍️': () => bike('#a83a1c', true),
  '🚁': () => {
    solid(c, tube([[6, -6], [46, -14]], [13, 4]), paint(c, '#b83a24', -20, 6), 3);
    solid(c, outline([[42, -28], [49, -28], [48, -8], [43, -8]]), '#8c2a1a', 2);
    const p = outline([[-42, 4], [-32, -16], [-8, -24], [16, -18], [20, 6], [6, 20], [-28, 20]]);
    solid(c, p, paint(c, '#b83a24', -26, 26), 7, 0.3);
    solid(c, outline([[-38, 2], [-30, -13], [-12, -18], [-12, 4]]), glass(c, -18, 4), 3, 0.4);
    line([[-30, 34], [18, 34]], '#4c5358', 3.6);
    for (const x of [-18, 6]) line([[x, 18], [x, 34]], '#4c5358', 2.6);
    line([[-6, -24], [-6, -36]], '#4c5358', 4);
    c.globalAlpha = 0.6;
    solid(c, oval(-6, -37, 46, 3), '#3c4246', 1);
    c.globalAlpha = 1;
  },

  // objects
  '🪙': () => coin(c, 0, 0, 42, 0),
  '🍎': () => {
    shadow(c, 0, 38, 28, 6, 0.55);
    solid(c, outline([[0, -20], [20, -28], [37, -10], [32, 20], [14, 38], [0, 34], [-14, 38], [-32, 20], [-37, -10], [-20, -28]]), '#b3141c', 15, 0.5);
    inside(oval(0, 6, 33, 31), 60, 9, 60, (x, y, r) => dab(x, y, 0.8, 2 + r() * 4, r() < 0.5 ? '#ffb070' : '#5a0408', 0.3));
    dab(0, -19, 14, 6, '#3a0608', 0.8);
    line([[0, -18], [4, -38]], '#5a3a1c', 4);
    solid(c, outline([[5, -32], [18, -44], [33, -38], [20, -29]]), '#4d8a2c', 4, 0.3);
    shine(-17, -9, 8, 11, 0.4, 0.7);
  },
  '⚔️': () => {
    for (const s of [-1, 1]) {
      c.save();
      c.rotate(s * 0.78);
      solid(c, poly([[-5, 18], [-5, -38], [0, -48], [5, -38], [5, 18]]), mat('metal', '#cfd8de', 60), 3.4, 0.8);
      line([[0, 14], [0, -36]], 'rgba(40,50,60,0.45)', 1.4);
      solid(c, tube([[-14, 19], [14, 19]], [6, 6]), '#c79a34', 2.4, 0.7);
      solid(c, tube([[0, 22], [0, 38]], [6, 6]), mat('leather', '#6a3a1e', 16), 2);
      ball(0, 41, 4.6, '#c79a34');
      c.restore();
    }
  },
  '💪': () => {
    solid(c, outline([[-8, -44], [6, -46], [12, -34], [6, -22], [2, -8], [14, -12], [34, -2], [42, 18], [30, 36], [0, 40], [-26, 34], [-34, 14], [-26, -14], [-16, -30]]), '#c98d62', 15, 0.16);
    line([[2, -8], [-8, 6], [-6, 20]], 'rgba(90,40,20,0.45)', 2.4);
    line([[14, 14], [24, 22], [36, 20]], 'rgba(90,40,20,0.3)', 2);
    for (let i = 0; i < 3; i++) line([[-7 + i * 5, -43], [-5 + i * 5, -34]], 'rgba(90,40,20,0.5)', 1.4);
    dab(16, -2, 14, 8, '#ffd9b8', 0.6);
  },
  '👊': () => {
    solid(c, outline([[-34, -22], [-10, -30], [16, -30], [36, -18], [40, 6], [30, 28], [0, 36], [-30, 28], [-40, 4]]), '#c98d62', 14, 0.16);
    for (let i = 0; i < 4; i++) solid(c, box(-36 + i * 18, -30, 18, 36, 8), blend('#c98d62', '#e8b890', 0.2 + i * 0.1), 6, 0.16);
    solid(c, outline([[-30, 8], [10, 4], [22, 12], [12, 22], [-24, 24]]), '#d29a70', 7, 0.18);
  },
  '👆': () => {
    solid(c, outline([[-24, 4], [22, 0], [32, 14], [24, 46], [-18, 46], [-32, 24]]), '#d9a47c', 12, 0.14);
    for (let i = 0; i < 3; i++) solid(c, box(-4 + i * 12, -4 + i * 3, 13, 26, 6), '#d6a078', 5, 0.14);
    solid(c, tube([[-13, 18], [-13, -10], [-13, -44]], [16, 14, 11]), '#dfac86', 6, 0.16);
    solid(c, tube([[-22, 34], [-38, 14]], [14, 9]), '#d6a078', 5, 0.14);
    c.fillStyle = '#f3d2ba';
    c.fill(box(-17, -48, 8, 9, 4));
  },
  '👋': () => {
    c.save();
    c.rotate(-0.3);
    solid(c, outline([[-22, 0], [20, -2], [26, 18], [14, 42], [-14, 42], [-26, 20]]), '#d9a47c', 11, 0.14);
    for (const [x, y, a, l] of [[-17, 4, -0.2, 38], [-5, 0, -0.06, 44], [8, 0, 0.08, 42], [19, 6, 0.24, 34]] as const) solid(c, tube([[x, y + 8], [x + Math.sin(a) * l, y - Math.cos(a) * l]], [13, 9]), '#dba880', 5, 0.15);
    solid(c, tube([[18, 30], [42, 10]], [14, 9]), '#d6a078', 5, 0.14);
    line([[-14, 16], [2, 22], [16, 16]], 'rgba(120,60,30,0.35)', 1.6);
    c.restore();
  },
  '💤': () => {
    for (const [x, y, k] of [[-22, 24, 0.7], [2, 0, 1], [26, -28, 1.3]] as const) {
      const p = poly([[-11, -11], [11, -11], [11, -5], [-2, 6], [11, 6], [11, 12], [-12, 12], [-12, 6], [1, -5], [-11, -5]].map(([a, b]) => [x + a * k, y + b * k] as Pt));
      solid(c, p, '#7ba6dc', 4 * k, 0.5);
    }
  },
  '🎲': () => {
    shadow(c, 0, 38, 36, 7, 0.55);
    solid(c, poly([[0, -40], [36, -22], [0, -4], [-36, -22]]), '#f4eee0', 4, 0.3);
    solid(c, poly([[-36, -22], [0, -4], [0, 40], [-36, 20]]), '#d9d0bd', 4, 0.2);
    solid(c, poly([[36, -22], [0, -4], [0, 40], [36, 20]]), '#b9af9b', 4, 0.2);
    c.fillStyle = '#8c1a1a';
    const pips: [number, number, number, number, number][] = [[0, -22, 6, 3.6, 0], [-27, -4, 3, 5, -0.4], [-10, 22, 3, 5, -0.4], [-18, 9, 3, 5, -0.4], [27, -4, 3, 5, 0.4], [10, 22, 3, 5, 0.4]];
    for (const [x, y, a, b, r] of pips) c.fill(oval(x, y, a, b, r));
  },
  '⚙️': () => {
    const p = new Path2D();
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = i % 5 < 2 ? 44 : 33;
      p.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    p.closePath();
    p.arc(0, 0, 13, 0, Math.PI * 2, true);
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.save();
    c.translate(2, 4);
    c.fill(p, 'evenodd');
    c.restore();
    solid(c, p, mat('metal', '#a3adb5', 70), 6, 0.6);
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(20,26,32,0.5)';
    c.beginPath();
    c.arc(0, 0, 22, 0, 6.3);
    c.stroke();
    dab(0, 0, 15, 15, '#14181c', 0.95);
  },
  '💨': () => {
    for (let i = 0; i < 26; i++) {
      const k = i / 26;
      dab(38 - k * 74, Math.sin(k * 9) * 13 + (i % 3) * 5 - 5, 18 - k * 9, 14 - k * 7, i % 2 ? '#f2f4f5' : '#b9c2c8', 0.75);
    }
  },
  '🌰': () => {
    shadow(c, 0, 34, 32, 6, 0.5);
    solid(c, outline([[0, -40], [24, -18], [36, 10], [24, 32], [-24, 32], [-36, 10], [-24, -18]]), mat('wood', '#8a4420', 60), 14, 0.5);
    solid(c, outline([[-31, 18], [0, 12], [31, 18], [22, 33], [-22, 33]]), mat('sand', '#d2ab7c', 30), 5, 0.1);
    shine(-12, -12, 6, 13, 0.4, 0.6);
  },
  '🫛': () => {
    c.save();
    c.rotate(-0.5);
    solid(c, outline([[-46, 0], [-26, -14], [0, -18], [26, -14], [46, 0], [26, 14], [0, 18], [-26, 14]]), mat('leaves', '#8fbf4a', 60), 8, 0.2);
    solid(c, outline([[-38, 0], [-20, -8], [0, -10], [20, -8], [38, 0], [20, 8], [0, 10], [-20, 8]]), '#3f6a1c', 3, 0.1);
    for (let i = -2; i <= 2; i++) ball(i * 13, 0, 9 - Math.abs(i), '#7fb634');
    c.restore();
  },
  '✏️': () => {
    c.save();
    c.rotate(0.78);
    solid(c, box(-7, -36, 14, 60, 1), mat('wood', '#e0a42a', 40), 3, 0.4);
    solid(c, box(-7, -46, 14, 10, 3), '#d07a7a', 3, 0.2);
    solid(c, box(-7.4, -37, 14.8, 6, 1), mat('metal', '#b9c2c8', 20), 2, 0.6);
    solid(c, poly([[-7, 24], [7, 24], [0, 44]]), mat('wood', '#e6c79a', 20), 2);
    c.fillStyle = '#26221e';
    c.fill(poly([[-2.4, 37], [2.4, 37], [0, 44]]));
    c.restore();
  },
  '🏕️': () => {
    shadow(c, 0, 36, 46, 7, 0.5);
    tree(c, 24, 36, 78, 1, 'pine');
    solid(c, poly([[-12, -16], [22, 36], [-46, 36]]), mat('cloth', '#c07a34', 40), 7, 0.1);
    c.fillStyle = 'rgba(16,10,4,0.92)';
    c.fill(poly([[-12, -4], [-2, 36], [-22, 36]]));
  },
  '✨': () => {
    for (const [x, y, r] of [[-8, 6, 34], [26, -26, 17], [24, 28, 13]] as const) {
      glow(c, x, y, r * 1.2, '#ffd860', 0.7);
      const p = new Path2D();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const q = i % 2 ? r * 0.2 : r;
        p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      p.closePath();
      solid(c, p, '#ffe9a0', r * 0.14, 0.8);
    }
  },
  '🪐': () => {
    const ring = (from: number, to: number) => {
      for (const [r, col] of [[1, '#c9ad80'], [0.86, '#8d744e'], [0.76, '#d9c39c']] as const) {
        c.strokeStyle = col;
        c.lineWidth = 4.4;
        c.beginPath();
        c.ellipse(0, 0, 48 * r, 13 * r, -0.35, from, to);
        c.stroke();
      }
    };
    ring(Math.PI, Math.PI * 2);
    ball(0, 0, 27, '#d8a864', 'sand', 0.3);
    c.save();
    c.beginPath();
    c.arc(0, 0, 27, 0, 6.3);
    c.clip();
    c.rotate(-0.35);
    for (const [y, h, a] of [[-14, 5, 0.3], [-2, 7, 0.28], [11, 4, 0.34]]) {
      c.fillStyle = `rgba(110,60,24,${a})`;
      c.fillRect(-30, y, 60, h);
    }
    c.restore();
    ring(0, Math.PI);
  },
  '💻': () => {
    shadow(c, 0, 36, 46, 6, 0.5);
    solid(c, box(-32, -34, 64, 46, 4), mat('metal', '#8a9299', 60), 3, 0.4);
    const g = c.createLinearGradient(-28, -30, 28, 8);
    g.addColorStop(0, '#2f7fae');
    g.addColorStop(1, '#0a2438');
    c.fillStyle = g;
    c.fill(box(-28, -30, 56, 38, 2));
    c.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 4; i++) c.fillRect(-23, -25 + i * 7, 20 + ((i * 13) % 18), 2.4);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fill(poly([[6, -30], [28, -30], [28, 8], [-10, 8]]));
    solid(c, poly([[-34, 14], [34, 14], [46, 34], [-46, 34]]), mat('metal', '#aab2b8', 60), 3, 0.5);
    c.fillStyle = '#2b3036';
    for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) c.fillRect(-30 + i * 6.8 - j, 17 + j * 4, 5.4, 2.8);
  },
  '⏳': () => {
    solid(c, box(-26, -46, 52, 8, 3), mat('wood', '#8a5a30', 40), 3, 0.3);
    solid(c, box(-26, 38, 52, 8, 3), mat('wood', '#8a5a30', 40), 3, 0.3);
    const p = new Path2D('M-19 -38 L19 -38 C19 -14 5 -8 4 0 C5 8 19 14 19 38 L-19 38 C-19 14 -5 8 -4 0 C-5 -8 -19 -14 -19 -38Z');
    c.fillStyle = 'rgba(205,228,236,0.4)';
    c.fill(p);
    c.save();
    c.clip(p);
    c.fillStyle = mat('sand', '#e2b860', 30);
    c.fill(poly([[-20, -20], [20, -20], [3, 0], [-3, 0]]));
    c.fill(poly([[0, 12], [24, 40], [-24, 40]]));
    c.fillRect(-0.9, 0, 1.8, 20);
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 1.6;
    c.stroke(p);
    shine(-11, -26, 3, 8, 0.1, 0.8);
  },
  '🎁': () => {
    shadow(c, 0, 40, 40, 7, 0.55);
    solid(c, box(-34, -8, 68, 48, 2), mat('cloth', '#b0262c', 60), 7, 0.2);
    solid(c, box(-38, -20, 76, 15, 2), mat('cloth', '#c9343a', 60), 4, 0.25);
    solid(c, box(-7, -20, 14, 60, 1), '#e2b548', 3, 0.7);
    for (const s of [-1, 1]) solid(c, outline([[0, -20], [s * 10, -40], [s * 28, -42], [s * 28, -26]]), '#e2b548', 5, 0.7);
    ball(0, -22, 6, '#e8c060');
  },
  '🏁': () => {
    solid(c, tube([[-34, 46], [-34, -46]], [6, 5]), mat('wood', '#8a6238', 20), 2);
    const p = new Path2D('M-31 -42 C-12 -52 8 -34 44 -42 L44 6 C8 14 -12 -4 -31 6Z');
    solid(c, p, '#ece8de', 2, 0.1);
    c.save();
    c.clip(p);
    c.fillStyle = '#1d1c20';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) c.fillRect(-31 + i * 13, -50 + j * 13 + Math.sin(i) * 3, 13, 13);
    dab(-8, -20, 9, 40, '#000000', 0.3);
    dab(12, -20, 9, 40, '#ffffff', 0.35);
    c.restore();
  },
  '⏱️': () => {
    solid(c, box(-6, -48, 12, 14, 2), mat('metal', '#9aa4ac', 20), 2.4, 0.6);
    c.save();
    c.rotate(0.75);
    solid(c, box(-4, -45, 8, 8, 2), mat('metal', '#9aa4ac', 20), 2, 0.6);
    c.restore();
    ball(0, 6, 38, '#aab4bc', 'metal', 0.5);
    ball(0, 6, 31, '#f3efe4', undefined, 0.1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      line([[Math.sin(a) * 24, 6 - Math.cos(a) * 24], [Math.sin(a) * 28, 6 - Math.cos(a) * 28]], '#33302c', i % 3 ? 1.4 : 2.8);
    }
    line([[0, 6], [13, -10]], '#c0261c', 3);
    ball(0, 6, 3.6, '#33302c');
  },
  '👻': () => {
    const p = new Path2D('M-28 42 C-32 0 -30 -46 0 -46 C30 -46 32 0 28 42 C22 34 16 34 11 43 C6 34 -4 34 -9 43 C-14 34 -22 34 -28 42Z');
    glow(c, 0, 0, 50, '#bcd8ea', 0.6);
    c.globalAlpha = 0.9;
    solid(c, p, mat('cloth', '#dfe8ee', 60), 14, 0.1);
    c.globalAlpha = 1;
    for (const s of [-1, 1]) dab(s * 10, -14, 7, 10, '#0c1016', 1);
    dab(0, 8, 6, 9, '#0c1016', 0.95);
  },
  '🎉': () => {
    solid(c, poly([[-44, 44], [-20, -6], [14, 26]]), mat('cloth', '#c9343a', 30), 7, 0.4);
    line([[-34, 24], [-20, 36]], '#e8c060', 4);
    line([[-28, 10], [-4, 32]], '#e8c060', 4);
    const r = rnd(4);
    for (let i = 0; i < 34; i++) {
      c.save();
      c.translate(-10 + r() * 56, 24 - r() * 68);
      c.rotate(r() * 6);
      c.fillStyle = ['#d8382e', '#e8b838', '#3f8fc8', '#4aa05a', '#b45ac0'][i % 5];
      c.fillRect(-3, -1.6, 6, 3.2);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(-3, -1.6, 3, 3.2);
      c.restore();
    }
  },
  '🪵': () => {
    shadow(c, 0, 28, 44, 7, 0.55);
    solid(c, outline([[-30, -20], [38, -18], [46, 0], [38, 22], [-30, 24]]), mat('bark', '#8a6844', 60), 11, 0.1);
    solid(c, oval(-30, 2, 13, 22), mat('wood', '#d2a870', 30), 3, 0.1);
    c.strokeStyle = 'rgba(110,66,28,0.6)';
    c.lineWidth = 1.2;
    for (let i = 1; i < 5; i++) c.stroke(oval(-30, 2, 13 - i * 2.6, 22 - i * 4.4));
  },
  '💦': () => {
    for (const [x, y, k, a] of [[-20, 6, 1, -0.6], [16, -16, 1.25, 0.5], [20, 26, 0.8, 1]] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.scale(k, k);
      solid(c, new Path2D('M0 -24 C6 -10 15 -2 15 8 C15 18 7 23 0 23 C-7 23 -15 18 -15 8 C-15 -2 -6 -10 0 -24Z'), '#3f9ad0', 7, 0.8);
      shine(-6, 7, 3, 6, 0.3);
      c.restore();
    }
  },
  '🔔': () => {
    ball(0, 36, 8, '#8a5a18');
    solid(c, new Path2D('M0 -42 C24 -42 22 -10 28 12 C30 20 38 22 38 30 L-38 30 C-38 22 -30 20 -28 12 C-22 -10 -24 -42 0 -42Z'), '#d8a02c', 14, 0.9);
    ball(0, -43, 5, '#c08a20');
    line([[-31, 20], [31, 20]], 'rgba(90,50,8,0.5)', 1.8);
  },
  '⛵': () => {
    c.fillStyle = '#2a6f94';
    c.fill(oval(0, 38, 46, 8));
    solid(c, tube([[0, 26], [0, -46]], [4, 3]), mat('wood', '#8a5c34', 20), 1.6);
    solid(c, new Path2D('M4 -44 C26 -22 34 0 34 18 L4 20Z'), mat('cloth', '#f0e8d6', 40), 6, 0.1);
    solid(c, new Path2D('M-4 -34 C-12 -10 -22 8 -30 18 L-4 20Z'), mat('cloth', '#d8cdb6', 40), 5, 0.1);
    solid(c, outline([[-42, 22], [44, 22], [32, 40], [-28, 40]]), mat('wood', '#9a5c30', 40), 6, 0.3);
    line([[-28, 42], [-4, 40], [20, 43], [42, 39]], 'rgba(255,255,255,0.8)', 2);
  },
  '🪓': () => {
    c.save();
    c.rotate(0.5);
    solid(c, tube([[2, 46], [-2, 10], [2, -40]], [8, 6, 7]), mat('wood', '#b07a44', 40), 2.6, 0.2);
    solid(c, outline([[-4, -38], [8, -40], [16, -40], [38, -48], [42, -26], [36, -8], [16, -20], [-4, -20]]), mat('metal', '#8f999f', 50), 5, 0.6);
    line([[39, -46], [42, -27], [37, -10]], '#f2f6f8', 2.4);
    c.restore();
  },
  '⛳': () => {
    c.fillStyle = mat('grass', '#a6c060', 40);
    c.fill(oval(0, 36, 44, 11));
    dab(8, 37, 11, 4, '#140c04', 1);
    solid(c, tube([[8, 37], [8, -46]], [3.4, 3]), '#e4e4e0', 1.2, 0.6);
    solid(c, new Path2D('M8 -46 C-6 -42 -18 -40 -34 -30 C-18 -24 -6 -22 8 -20Z'), mat('cloth', '#c8282c', 30), 4, 0.2);
    ball(-22, 35, 5, '#f6f6f2');
  },
  '🔍': () => {
    solid(c, tube([[12, 14], [40, 42]], [10, 12]), mat('wood', '#6a3f22', 30), 4, 0.4);
    c.fillStyle = 'rgba(190,220,232,0.45)';
    c.fill(oval(-10, -10, 27, 27));
    c.strokeStyle = mat('metal', '#b8a060', 30);
    c.lineWidth = 7;
    c.stroke(oval(-10, -10, 28, 28));
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 1.6;
    c.stroke(oval(-10.6, -10.8, 30, 30));
    shine(-20, -20, 6, 12, 0.7, 0.9);
  },
  '✅': () => {
    solid(c, box(-40, -40, 80, 80, 14), '#2f9a4a', 9, 0.6);
    line([[-20, 2], [-6, 17], [22, -18]], 'rgba(0,40,10,0.5)', 12);
    line([[-20, 0], [-6, 15], [22, -20]], '#f6fbf4', 10);
  },
  '💣': () => {
    shadow(c, 0, 40, 30, 6, 0.6);
    ball(-4, 8, 32, '#24262b', undefined, 0.9);
    solid(c, box(8, -34, 16, 12, 2), mat('metal', '#5a6068', 20), 2.4, 0.6);
    line([[17, -33], [24, -44], [36, -40]], '#b89a68', 3.4);
    fire(c, 38, -40, 6, 1);
  },
  '🔨': () => {
    c.save();
    c.rotate(0.7);
    solid(c, tube([[0, 46], [0, -22]], [9, 7]), mat('wood', '#b8864e', 30), 2.6, 0.2);
    solid(c, outline([[-26, -40], [22, -40], [30, -30], [22, -20], [-26, -20]]), mat('metal', '#7d878e', 40), 5, 0.6);
    c.restore();
  },
  '🌲': () => {
    shadow(c, 0, 44, 26, 5, 0.5);
    tree(c, 0, 48, 98, 0, 'pine');
  },
  '🌳': () => {
    shadow(c, 0, 44, 28, 5, 0.5);
    tree(c, 0, 48, 98, 1, 'broad');
  },
  '🕷️': () => {
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) line([[s * 8, -2 + i * 4], [s * (26 + (i % 2) * 5), -26 + i * 13], [s * (38 + (i === 1 || i === 2 ? 6 : 0)), -10 + i * 16]], '#1c1614', 4);
    ball(0, 15, 20, '#2c211c', 'fur', 0.3);
    ball(0, -10, 12, '#3a2c24', 'fur', 0.3);
    for (const x of [-6, -2, 2, 6]) ball(x, -16, 2, '#b8241c');
    dab(0, 16, 6, 9, '#b8241c', 0.9);
  },
  '🐞': () => {
    shadow(c, 0, 32, 32, 7, 0.5);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line([[s * 20, 2 + i * 10], [s * 40, -4 + i * 16]], '#17120f', 3.6);
    ball(0, -22, 15, '#1c1614');
    solid(c, oval(0, 6, 33, 30), '#c4241c', 15, 0.8);
    line([[0, -24], [0, 36]], '#1c1210', 2.4);
    for (const [x, y] of [[-15, -6], [15, -6], [-20, 12], [20, 12], [-10, 22], [10, 22]]) c.fill(((c.fillStyle = '#17100e'), oval(x, y, 5, 5)));
    for (const s of [-1, 1]) ball(s * 8, -28, 3, '#f0ece2');
  },
  '🐜': () => {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line([[0, i * 5 - 2], [s * 20, -10 + i * 12], [s * 32, 4 + i * 16]], '#2a1812', 3);
    for (const s of [-1, 1]) line([[s * 4, -30], [s * 12, -42], [s * 22, -40]], '#2a1812', 2.4);
    ball(0, 28, 17, '#4a2416');
    ball(0, 3, 10, '#5a2c1a');
    ball(0, -20, 13, '#5a2c1a');
    for (const s of [-1, 1]) ball(s * 8, -22, 2.6, '#120a08');
  },
  '🐝': () => {
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * 6, -14);
      c.rotate(s * 0.7);
      c.fillStyle = 'rgba(214,230,238,0.65)';
      c.fill(oval(0, -18, 10, 22));
      c.strokeStyle = 'rgba(90,90,80,0.5)';
      c.lineWidth = 1;
      c.stroke(oval(0, -18, 10, 22));
      c.restore();
    }
    const p = oval(0, 14, 21, 28);
    solid(c, p, mat('fur', '#e0a424', 40), 11, 0.3);
    c.save();
    c.clip(p);
    c.fillStyle = '#231812';
    for (const y of [2, 16, 30]) c.fillRect(-24, y, 48, 7);
    c.restore();
    ball(0, -18, 13, '#2c2018', 'fur', 0.3);
    for (const s of [-1, 1]) ball(s * 7, -20, 4, '#0e0a08');
  },
  '🌋': () => {
    solid(c, outline([[-12, -22], [12, -22], [30, 10], [48, 42], [-48, 42], [-30, 10]]), mat('rock', '#7a625a', 60), 9, 0.1);
    c.save();
    c.clip(poly([[-12, -22], [12, -22], [48, 42], [-48, 42]]));
    line([[0, -22], [4, 0], [-4, 16], [4, 42]], '#e8480e', 8);
    line([[0, -22], [4, 0], [-4, 16], [4, 42]], '#ffc860', 3);
    c.restore();
    glow(c, 0, -26, 30, '#ff7a20', 0.9);
    for (let i = 0; i < 12; i++) dab(Math.sin(i * 2.4) * (4 + i * 1.6), -28 - i * 1.6, 8 + i * 0.6, 7 + i * 0.5, i < 5 ? '#ff8a30' : '#5a504c', 0.75);
  },
  '🦖': () => {
    solid(c, tube([[-44, 20], [-20, 14], [0, 6], [10, -12], [14, -26]], [3, 13, 26, 18, 13]), mat('leather', '#5f7a3a', 24), 9, 0.15);
    for (const x of [-8, 6]) solid(c, tube([[x, 12], [x + 6, 28], [x, 42], [x + 8, 45]], [16, 9, 6, 5]), mat('leather', '#56703a', 24), 4, 0.1);
    solid(c, outline([[8, -20], [30, -14], [30, -8], [14, -8]]), mat('leather', '#46602c', 20), 2.4);
    c.fillStyle = '#f0e8d4';
    for (let i = 0; i < 6; i++) c.fill(poly([[17 + i * 4, -21], [19 + i * 4, -15], [21 + i * 4, -21]]));
    solid(c, outline([[4, -28], [12, -42], [26, -41], [42, -33], [43, -22], [24, -19], [8, -20]]), mat('leather', '#66823e', 24), 6, 0.15);
    eyeball(c, 21, -33, 3.6, '#e0a41e', true);
    solid(c, tube([[10, -4], [18, 2], [23, 0]], [5, 4, 2.6]), mat('leather', '#5f7a3a', 24), 1.6);
  },
  '🐺': () => {
    const fur = mat('fur', '#8d9096', 60);
    for (const s of [-1, 1]) solid(c, poly([[s * 34, -46], [s * 8, -24], [s * 34, -8]]), fur, 5, 0.1);
    solid(c, outline([[-34, -14], [-14, -32], [14, -32], [34, -14], [38, 12], [16, 28], [0, 44], [-16, 28], [-38, 12]]), fur, 12, 0.06);
    solid(c, outline([[-14, 6], [0, -2], [14, 6], [10, 30], [0, 42], [-10, 30]]), mat('fur', '#d8d6d0', 40), 6, 0.05);
    for (const s of [-1, 1]) {
      eyeball(c, s * 15, -4, 5, '#e0a41e', false);
      line([[s * 8, -10], [s * 24, -15]], '#3a3c42', 3);
    }
    ball(0, 24, 6, '#1a1618');
    line([[0, 30], [0, 36], [-7, 38]], '#3a3034', 1.6);
  },
  '🥕': () => {
    for (const a of [-0.5, -0.1, 0.35]) solid(c, tube([[14, -20], [14 + Math.sin(a + 0.5) * 30, -20 - Math.cos(a) * 26]], [4, 7]), mat('leaves', '#6fae3a', 20), 2);
    solid(c, outline([[20, -26], [28, -14], [6, 14], [-36, 44], [-18, 4], [8, -24]]), '#e07a1c', 9, 0.4);
    for (let i = 0; i < 5; i++) line([[8 - i * 8, -10 + i * 9], [15 - i * 8, -6 + i * 9]], 'rgba(120,50,4,0.5)', 1.4);
  },
  '🍌': () => {
    solid(c, outline([[-34, -34], [-24, -36], [-18, -10], [6, 14], [40, 18], [38, 28], [6, 36], [-24, 16], [-36, -14]]), '#e8c038', 10, 0.3);
    line([[-28, -28], [-24, -6], [0, 22], [36, 24]], 'rgba(130,90,10,0.4)', 1.6);
    dab(-29, -36, 6, 5, '#4a3410', 1);
    dab(40, 23, 4, 6, '#4a3410', 1);
  },
  '📱': () => {
    solid(c, box(-24, -46, 48, 92, 9), '#26282d', 4, 0.6);
    const g = c.createLinearGradient(0, -38, 0, 36);
    g.addColorStop(0, '#5a86b8');
    g.addColorStop(1, '#3a2c5a');
    c.fillStyle = g;
    c.fill(box(-20, -39, 40, 76, 3));
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 9; i++) c.fill(box(-15 + (i % 3) * 11, -28 + Math.floor(i / 3) * 12, 8, 8, 2));
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.fill(poly([[2, -39], [20, -39], [20, 37], [-14, 37]]));
  },
  '💵': () => {
    for (let i = 3; i >= 0; i--) solid(c, box(-44 + i * 1.6, -20 + i * 5, 84, 38, 2), mat('cloth', '#a3bd92', 40), 2, 0.1);
    c.strokeStyle = '#3f6a42';
    c.lineWidth = 2;
    c.stroke(box(-39, -15, 74, 28, 2));
    c.fill(((c.fillStyle = '#5f8a5c'), oval(-2, -1, 12, 13)));
    c.fillStyle = '#e4eed8';
    c.font = 'bold 20px Georgia, serif';
    c.textAlign = 'center';
    c.fillText('$', -2, 6);
  },
  '☁️': () => {
    for (const [x, y, r] of [[-22, 10, 20], [22, 10, 21], [0, -4, 26], [-10, 12, 22], [12, 14, 22]]) dab(x, y, r * 1.25, r * 1.1, '#aab6c0', 0.9);
    for (const [x, y, r] of [[-22, 5, 18], [20, 5, 19], [0, -10, 24]]) dab(x, y, r * 1.1, r, '#ffffff', 1);
  },
  '🌵': () => {
    shadow(c, 0, 44, 22, 5, 0.5);
    const g = mat('leather', '#5c8a44', 30);
    solid(c, tube([[-10, 14], [-30, 12], [-31, -8]], [11, 12, 9]), g, 4, 0.1);
    solid(c, tube([[10, 4], [29, 2], [30, -20]], [11, 12, 9]), g, 4, 0.1);
    solid(c, tube([[0, 46], [0, 0], [0, -40]], [22, 25, 17]), g, 9, 0.1);
    for (let i = 0; i < 3; i++) line([[-7 + i * 7, -36], [-7 + i * 7, 44]], 'rgba(20,50,20,0.4)', 1.3);
    inside(oval(0, 0, 32, 44), 40, 5, 40, (x, y) => line([[x, y], [x + 1.6, y - 2.4]], '#efe6c0', 0.8));
  },
  '🎒': () => {
    shadow(c, 0, 42, 32, 6, 0.5);
    c.strokeStyle = '#4a2f1a';
    c.lineWidth = 5;
    c.stroke(oval(0, -36, 10, 9));
    solid(c, outline([[-26, -24], [0, -38], [26, -24], [32, 20], [28, 42], [-28, 42], [-32, 20]]), mat('cloth', '#a8483a', 40), 10, 0.12);
    solid(c, box(-20, 6, 40, 28, 5), mat('leather', '#8a5a34', 30), 5, 0.2);
    line([[-18, 14], [18, 14]], '#d8c08a', 1.8);
    ball(0, 16, 3, '#d8b04c');
  },
  '🌀': () => {
    c.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const a = i * 0.13;
      const r = 3 + i * 0.28;
      dab(Math.cos(a) * r, Math.sin(a) * r, 5 + i * 0.03, 5 + i * 0.03, i % 3 ? '#3f86c4' : '#d6ecfa', 0.8);
    }
  },
  '📸': () => {
    shadow(c, 0, 34, 42, 6, 0.5);
    solid(c, box(-18, -34, 30, 14, 3), mat('metal', '#8a9299', 30), 3, 0.5);
    solid(c, box(-42, -24, 84, 56, 7), mat('leather', '#33343a', 30), 6, 0.3);
    solid(c, box(-42, -24, 84, 12, 5), mat('metal', '#b4bcc2', 40), 3, 0.5);
    ball(0, 8, 22, '#5a6068', 'metal', 0.5);
    ball(0, 8, 15, '#16203a', undefined, 1);
    glow(c, 28, -18, 16, '#ffffff', 0.9);
  },
  '🪲': () => {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line([[s * 16, -2 + i * 11], [s * 38, -8 + i * 18]], '#17201a', 3.6);
    ball(0, -26, 13, '#1f4a3a');
    solid(c, oval(0, 8, 28, 33), '#2a7a56', 14, 1);
    line([[0, -22], [0, 40]], '#0e2a1e', 2);
    solid(c, outline([[-22, -20], [0, -27], [22, -20], [18, -8], [-18, -8]]), '#348a64', 5, 0.9);
  },
  '💰': () => {
    shadow(c, 0, 38, 36, 7, 0.55);
    solid(c, outline([[-14, -22], [-36, 8], [-34, 34], [0, 41], [34, 34], [36, 8], [14, -22]]), mat('cloth', '#b88a52', 50), 14, 0.12);
    solid(c, outline([[-12, -24], [-22, -42], [-6, -37], [2, -44], [10, -37], [23, -41], [12, -24]]), mat('cloth', '#a67a44', 40), 6, 0.1);
    line([[-14, -23], [0, -19], [14, -23]], '#5a3a18', 5);
    line([[-14, -24], [0, -20], [14, -24]], '#d9b070', 1.6);
    for (const [x, y] of [[-26, 36], [22, 38], [34, 34]] as const) coin(c, x, y, 9);
    line([[-14, -8], [-20, 12]], 'rgba(60,34,12,0.4)', 2);
    line([[12, -8], [19, 14]], 'rgba(60,34,12,0.4)', 2);
  },
  '🗺️': () => {
    shadow(c, 0, 38, 40, 6, 0.4);
    const p = outline([[-42, -26], [-14, -34], [14, -27], [42, -34], [41, 28], [14, 35], [-14, 28], [-42, 35]]);
    solid(c, p, mat('sand', '#e8cd94', 90), 4, 0.1);
    c.save();
    c.clip(p);
    for (const x of [-14, 14]) dab(x, 0, 6, 60, '#5a3a14', 0.35);
    solid(c, outline([[-26, 2], [-14, -16], [8, -16], [26, -4], [18, 16], [-10, 20]]), mat('grass', '#b8c07a', 40), 2, 0);
    c.setLineDash([5, 4]);
    line([[-32, 22], [-12, 8], [4, 12], [14, -2]], '#7a2a1a', 2.4);
    c.setLineDash([]);
    line([[11, -9], [21, 1]], '#b01c14', 4);
    line([[21, -9], [11, 1]], '#b01c14', 4);
    c.restore();
  },
  '⚓': () => {
    const iron = mat('metal', '#77828c', 60);
    c.lineWidth = 6;
    c.strokeStyle = '#4a545c';
    c.beginPath();
    c.arc(0, -34, 8, 0, 6.3);
    c.stroke();
    solid(c, tube([[-20, -18], [20, -18]], [7, 7]), iron, 3, 0.5);
    solid(c, tube([[0, -28], [0, 38]], [8, 9]), iron, 3, 0.5);
    solid(c, tube([[-36, 6], [-26, 28], [0, 40], [26, 28], [36, 6]], [4, 9, 12, 9, 4]), iron, 4, 0.5);
    for (const s of [-1, 1]) solid(c, poly([[s * 46, 12], [s * 34, -8], [s * 26, 10]]), iron, 3, 0.5);
  },
  '🎈': () => {
    line([[0, 28], [4, 36], [-3, 42], [2, 50]], '#8a7a6a', 1.4);
    solid(c, outline([[0, -46], [24, -34], [30, -10], [16, 16], [0, 26], [-16, 16], [-30, -10], [-24, -34]]), '#c8222c', 12, 0.4);
    solid(c, poly([[-5, 31], [0, 24], [5, 31]]), '#9a1420', 1.6);
    shine(-12, -26, 7, 12, 0.5);
  },
  '🌴': () => {
    shadow(c, 0, 44, 28, 5, 0.5);
    tree(c, 0, 48, 96, 1, 'palm');
  },
  '⛺': () => {
    shadow(c, 0, 34, 46, 8, 0.5);
    solid(c, poly([[0, -34], [46, 32], [-46, 32]]), mat('cloth', '#b99a62', 50), 8, 0.1);
    c.fillStyle = 'rgba(16,10,4,0.92)';
    c.fill(poly([[0, -20], [13, 32], [-13, 32]]));
    solid(c, poly([[0, -22], [-6, 8], [-24, 32], [-13, 32]]), mat('cloth', '#d4b680', 40), 2, 0.1);
    line([[0, -44], [0, -20]], '#5a3a1c', 3);
  },
  '🔊': () => {
    solid(c, poly([[-40, -14], [-20, -14], [4, -36], [4, 36], [-20, 14], [-40, 14]]), mat('metal', '#aab4bc', 60), 7, 0.6);
    c.lineCap = 'round';
    c.strokeStyle = '#e9eef2';
    c.lineWidth = 6;
    for (const r of [16, 31]) {
      c.beginPath();
      c.arc(8, 0, r, -0.85, 0.85);
      c.stroke();
    }
  },
  '🔇': () => {
    solid(c, poly([[-40, -14], [-20, -14], [4, -36], [4, 36], [-20, 14], [-40, 14]]), mat('metal', '#8a9299', 60), 7, 0.6);
    line([[16, -13], [42, 13]], '#d8382e', 8);
    line([[42, -13], [16, 13]], '#d8382e', 8);
  },
  '👥': () => {
    for (const [x, y, k, col] of [[14, -4, 0.82, '#5a7a94'], [-10, 2, 1, '#8a5a3c']] as const) {
      solid(c, outline([[x - 28 * k, y + 42 * k], [x - 24 * k, y + 18 * k], [x - 8 * k, y + 9 * k], [x + 8 * k, y + 9 * k], [x + 24 * k, y + 18 * k], [x + 28 * k, y + 42 * k]]), mat('cloth', col, 40), 8, 0.15);
      ball(x, y - 9 * k, 16 * k, '#d9a47c', undefined, 0.3);
      solid(c, outline([[x - 17 * k, y - 8 * k], [x - 14 * k, y - 25 * k], [x + 2 * k, y - 29 * k], [x + 16 * k, y - 20 * k], [x + 17 * k, y - 7 * k], [x + 9 * k, y - 16 * k], [x - 8 * k, y - 17 * k]]), '#3a261a', 4, 0.2);
    }
  },
  '⚪': () => {
    ball(0, 0, 36, '#efe9ea');
    dab(12, 14, 20, 16, '#f3c9d6', 0.5);
    dab(-6, 20, 16, 9, '#cfe2f2', 0.6);
    shine(-13, -14, 11, 8);
  },
  '💎': () => gem(c, 0, 4, 42, '#4ab8e8'),
  '🪨': () => {
    shadow(c, 0, 32, 42, 8, 0.5);
    const p = outline([[-34, -8], [-16, -30], [12, -32], [34, -14], [42, 12], [28, 32], [-26, 33], [-42, 14]]);
    solid(c, p, mat('rock', '#c8bcae', 70), 14, 0.2);
    line([[-12, -26], [-4, -6], [-16, 12]], 'rgba(20,16,14,0.55)', 1.6);
    line([[-4, -6], [16, 4], [20, 24]], 'rgba(20,16,14,0.45)', 1.3);
  },
  '🔒': () => {
    c.lineCap = 'butt';
    for (const [col, w] of [['#4a5054', 13], ['#a4abb0', 10], ['#e6eaec', 2.6]] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(-17, 4);
      c.lineTo(-17, -16);
      c.arc(0, -16, 17, Math.PI, 0);
      c.lineTo(17, 4);
      c.stroke();
    }
    solid(c, box(-31, -4, 62, 48, 7), mat('metal', '#c49a48', 50), 9, 0.35);
    dab(0, 14, 7, 7, '#1c1206');
    solid(c, poly([[-3, 15], [3, 15], [5, 30], [-5, 30]]), '#1c1206', 1);
  },
  '🗑️': bucketOf,
  '🧺': () => {
    shadow(c, 0, 40, 38, 6, 0.5);
    c.strokeStyle = '#7a4c22';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, -2, 30, Math.PI, 0);
    c.stroke();
    for (const [x, y, k] of [[-20, -4, '🥔'], [0, -9, '🍅'], [20, -4, '🌽']] as const) {
      c.save();
      c.translate(x, y);
      c.scale(0.36, 0.36);
      P[k]();
      c.restore();
    }
    const p = poly([[-42, 0], [42, 0], [32, 40], [-32, 40]]);
    solid(c, p, '#a86c34', 8);
    c.save();
    c.clip(p);
    for (let j = 0; j < 6; j++) for (let i = -5; i < 6; i++) solid(c, box(i * 9 + (j % 2) * 4.5 - 4.5, j * 7, 8.4, 6, 2.6), '#bd8242', 2, 0.3);
    c.restore();
    solid(c, box(-45, -4, 90, 8, 4), mat('wood', '#a86c34', 30), 3);
  },
  '🛁': () => {
    shadow(c, 0, 42, 38, 6, 0.5);
    for (const x of [-27, 27]) solid(c, tube([[x, 28], [x * 1.1, 42]], [9, 6]), mat('metal', '#c49a48', 20), 2, 0.4);
    solid(c, tube([[34, 0], [36, -26], [24, -30]], [5, 5, 6]), mat('metal', '#c4c9cc', 20), 2, 0.5);
    for (const [x, y, r] of [[-26, -6, 10], [-12, -11, 12], [6, -9, 12], [20, -4, 9], [-4, -22, 8]] as const) {
      ball(x, y, r, '#eaf4f8', undefined, 0.7);
    }
    const p = new Path2D();
    p.moveTo(-44, -2);
    p.bezierCurveTo(-42, 34, -30, 36, 0, 36);
    p.bezierCurveTo(30, 36, 42, 34, 44, -2);
    p.closePath();
    solid(c, p, '#f0eee9', 11, 0.3);
    solid(c, box(-49, -6, 98, 8, 4), '#faf8f4', 3, 0.3);
  },
  '🎾': () => {
    ball(0, 0, 38, '#c4d32c', 'fur', 0.4);
    c.strokeStyle = 'rgba(245,245,235,0.95)';
    c.lineWidth = 4;
    c.save();
    c.clip(oval(0, 0, 38, 38));
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(s * 46, s * -8, 34, 0, 6.3);
      c.stroke();
    }
    c.restore();
  },
  '🧹': () => {
    c.rotate(0.55);
    solid(c, tube([[0, -54], [0, 8]], [5, 5.6]), mat('wood', '#a8743c', 30), 2);
    const p = outline([[-10, 6], [10, 6], [22, 46], [0, 52], [-22, 46]]);
    solid(c, p, '#c79a44', 7);
    c.save();
    c.clip(p);
    for (let i = -14; i < 15; i++) line([[i * 0.7, 4], [i * 1.7, 54]], i % 2 ? 'rgba(92,58,14,0.6)' : 'rgba(255,226,150,0.55)', 1);
    c.restore();
    solid(c, box(-12, 9, 24, 6, 2), mat('cloth', '#a83030', 16), 2);
  },
  '🛏️': () => {
    shadow(c, 0, 36, 48, 6, 0.5);
    solid(c, box(-48, -26, 9, 62, 3), mat('wood', '#7a4826', 30), 3);
    solid(c, box(40, -4, 8, 40, 3), mat('wood', '#7a4826', 30), 3);
    solid(c, box(-42, 14, 84, 14, 2), mat('wood', '#8a552e', 30), 3);
    solid(c, box(-40, -2, 81, 19, 5), mat('cloth', '#f1ece2', 30), 4);
    solid(c, outline([[-38, -12], [-14, -13], [-13, 2], [-38, 3]]), mat('cloth', '#fbf8f2', 30), 5);
    solid(c, outline([[-14, -8], [18, -10], [42, -4], [42, 20], [-14, 20]]), mat('cloth', '#41689a', 30), 5);
  },
  '🚪': () => {
    solid(c, box(-28, -48, 56, 96, 2), mat('wood', '#4c2c18', 40), 4);
    solid(c, box(-23, -43, 46, 91, 1), mat('wood', '#8c5a30', 50), 5);
    for (const y of [-36, 4]) for (const x of [-18, 3]) solid(c, box(x, y, 15, 33, 1), mat('wood', '#7a4c28', 40), 3, 0.25);
    ball(17, 3, 3.6, '#d0a448');
  },
  '🛎️': () => {
    shadow(c, 0, 34, 40, 6, 0.5);
    solid(c, box(-38, 24, 76, 10, 3), mat('wood', '#5a3420', 30), 3);
    const p = new Path2D();
    p.arc(0, 22, 33, Math.PI, 0);
    p.closePath();
    solid(c, p, paint(c, '#d2a23c', -12, 36), 7, 0.5);
    shine(-13, 4, 8, 11, 0.5, 0.8);
    solid(c, box(-4, -20, 8, 10, 1), '#9c7424', 2);
    ball(0, -22, 7, '#d8ab48');
  },
  '🧰': () => {
    shadow(c, 0, 36, 42, 6, 0.5);
    const lid = new Path2D();
    lid.moveTo(-40, -4);
    lid.bezierCurveTo(-40, -36, 40, -36, 40, -4);
    lid.closePath();
    solid(c, lid, mat('wood', '#a8683a', 40), 7);
    solid(c, box(-40, -2, 80, 38, 2), mat('wood', '#96582e', 40), 6);
    const brass = mat('metal', '#c49a48', 30);
    for (const x of [-30, 22]) solid(c, box(x, -26, 8, 62, 1), brass, 2, 0.4);
    solid(c, box(-41, -5, 82, 6, 1), brass, 2, 0.4);
    solid(c, box(-8, -8, 16, 17, 3), brass, 3, 0.4);
    dab(0, 0, 3, 4, '#1c1206');
  },
  '🥣': () => {
    bowl('#eed9a4', '#e8e2d8');
    solid(c, tube([[4, -6], [32, -46]], [6, 5]), mat('wood', '#b98448', 30), 2);
  },
  '🥄': () => {
    c.rotate(0.6);
    solid(c, tube([[0, -10], [0, 48]], [6, 9]), mat('metal', '#c4c9cc', 40), 3, 0.5);
    solid(c, oval(0, -28, 14, 20), mat('metal', '#c4c9cc', 40), 6, 0.5);
    dab(1, -26, 9, 14, '#5a6268', 0.5);
  },
  '🎨': () => {
    const p = outline([[-34, -20], [0, -38], [36, -22], [42, 8], [20, 14], [16, 34], [-12, 38], [-40, 16]]);
    solid(c, p, mat('wood', '#c08a50', 50), 5);
    ['#c4262c', '#e8b02c', '#3a7cc0', '#4e9a3e', '#8a48a0'].forEach((k, i) => solid(c, outline(blobPts(-24 + i * 12, -14 + Math.abs(i - 2) * 6 - 8, 7)), k, 3, 0.5));
    dab(4, 18, 7, 6, '#3a2010');
  },
  '🛡️': () => {
    const p = new Path2D();
    p.moveTo(0, -44);
    p.quadraticCurveTo(20, -32, 38, -34);
    p.bezierCurveTo(40, 8, 24, 32, 0, 46);
    p.bezierCurveTo(-24, 32, -40, 8, -38, -34);
    p.quadraticCurveTo(-20, -32, 0, -44);
    solid(c, p, mat('metal', '#9aa3a9', 50), 6, 0.35);
    c.save();
    c.scale(0.78, 0.78);
    solid(c, p, mat('metal', '#33588c', 50), 6, 0.3);
    c.restore();
    star(c, 0, -4, 16);
    c.fillStyle = '#d8b04c';
    c.fill();
  },
  '🫙': () => jarOf('#a85a34', '#7a2c1c'),
  '📦': () => {
    shadow(c, 0, 38, 40, 7, 0.5);
    solid(c, poly([[-38, -16], [2, -4], [2, 42], [-38, 26]]), mat('sand', '#b98a56', 60), 4);
    solid(c, poly([[2, -4], [38, -18], [38, 24], [2, 42]]), mat('sand', '#97693a', 60), 4);
    solid(c, poly([[-38, -16], [0, -32], [38, -18], [2, -4]]), mat('sand', '#d0a470', 60), 3);
    solid(c, poly([[-22, -23], [-14, -26], [24, -12], [16, -9]]), '#d9c9a0', 1);
  },
  '🛒': () => {
    const w = mat('metal', '#b4bbc0', 20);
    solid(c, tube([[-48, -34], [-34, -32], [-20, 20], [32, 20]], [5, 5, 4, 4]), w, 1.6, 0.5);
    const p = poly([[-31, -24], [44, -20], [34, 10], [-22, 10]]);
    c.save();
    c.clip(p);
    for (let i = -6; i < 9; i++) line([[i * 8 - 4, -30], [i * 6.6, 12]], '#8c959b', 1.6);
    for (let j = 0; j < 5; j++) line([[-34, -22 + j * 8], [46, -20 + j * 7.6]], '#8c959b', 1.6);
    c.restore();
    c.strokeStyle = '#d6dbde';
    c.lineWidth = 3;
    c.stroke(p);
    for (const x of [-12, 26]) tire(c, x, 33, 7, 0);
  },
  '🏆': () => {
    const gold = mat('metal', '#dba93a', 40);
    c.lineWidth = 6;
    c.strokeStyle = '#b8862a';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 27, -22, 14, 13, 0, 0, 6.3);
      c.stroke();
    }
    solid(c, box(-20, 34, 40, 12, 2), mat('wood', '#4c2c18', 20), 3);
    solid(c, outline([[-5, 6], [5, 6], [6, 24], [16, 34], [-16, 34], [-6, 24]]), gold, 4, 0.4);
    const p = new Path2D();
    p.moveTo(-29, -44);
    p.lineTo(29, -44);
    p.bezierCurveTo(28, -6, 16, 14, 0, 14);
    p.bezierCurveTo(-16, 14, -28, -6, -29, -44);
    solid(c, p, paint(c, '#dba93a', -46, 40), 8, 0.4);
    solid(c, oval(0, -44, 29, 5), '#8a5e14', 2);
    shine(-14, -24, 5, 14, 0.15, 0.85);
  },
  '🥇': () => medal('#dca838', '1'),
  '🥈': () => medal('#b8bec4', '2'),
  '🥉': () => medal('#b87542', '3'),
  '❤️': () => heart(c, 0, 2, 40),
  '💖': () => {
    glow(c, 0, 0, 50, '#ff6a9a', 0.5);
    heart(c, 0, 2, 38, '#d63a68');
  },
  '💛': () => heart(c, 0, 2, 40, '#dfa91c'),
  '👑': () => {
    const p = poly([[-40, 26], [-44, -18], [-21, 2], [0, -34], [21, 2], [44, -18], [40, 26]]);
    solid(c, p, mat('metal', '#dba93a', 40), 6, 0.4);
    solid(c, box(-41, 20, 82, 13, 3), mat('metal', '#c4922c', 40), 4, 0.4);
    for (const [x, y] of [[-44, -20], [0, -36], [44, -20]] as Pt[]) ball(x * 0.97, y, 5, '#f0ead8');
    for (const [x, k] of [[-24, '#2c5cb0'], [0, '#b0202c'], [24, '#2c5cb0']] as const) ball(x, 26, 4.6, k);
  },
  '📞': () => {
    c.rotate(0.7);
    solid(c, tube([[-34, 6], [-20, -12], [20, -12], [34, 6]], [18, 15, 15, 18]), '#a8242a', 6, 0.5);
    for (const s of [-1, 1]) solid(c, oval(s * 35, 12, 13, 9), '#8c1c22', 4, 0.4);
  },
  '🌡️': () => {
    solid(c, box(-9, -48, 18, 74, 9), '#e6ecee', 4, 0.4);
    ball(0, 32, 16, '#c0242a');
    solid(c, box(-3.4, -20, 6.8, 46, 3), '#c0242a', 1.4);
    for (let i = 0; i < 7; i++) line([[9, -38 + i * 8], [16, -38 + i * 8]], '#5a6268', 1.6);
  },
  '👟': () => {
    solid(c, outline([[-42, -20], [-22, -22], [-4, -6], [26, 4], [45, 12], [45, 24], [-42, 24]]), mat('cloth', '#b8302c', 30), 7, 0.25);
    solid(c, box(-44, 20, 91, 10, 5), '#f2eee6', 3);
    for (let i = 0; i < 4; i++) line([[-12 + i * 8, -10 + i * 4], [-20 + i * 8, 2 + i * 3]], '#f6f2ea', 2.4);
  },
  '🔑': () => key(c, 0, 0, 40),
  '☄️': () => {
    for (let i = 0; i < 9; i++) glow(c, 10 + i * 4.4, -10 - i * 4.4, 26 - i * 2, i < 4 ? '#ff7a1a' : '#c02c0a', 0.6);
    ball(-10, 14, 19, '#5a4438', 'rock', 0.2);
    glow(c, -17, 21, 20, '#ffb23a', 0.8);
  },
  '💥': () => {
    fire(c, 0, 0, 30, 1);
    for (let i = 0; i < 9; i++) line([[Math.cos(i * 0.7) * 24, Math.sin(i * 0.7) * 24], [Math.cos(i * 0.7) * 46, Math.sin(i * 0.7) * 46]], 'rgba(255,214,120,0.8)', 2);
  },
  '🌟': () => {
    glow(c, 0, 0, 56, '#ffd86a', 0.8);
    P['⭐']();
  },
  '⛏️': () => {
    c.rotate(0.7);
    solid(c, tube([[0, -34], [0, 48]], [6, 7]), mat('wood', '#8a5a30', 30), 2);
    solid(c, tube([[-42, -20], [-20, -36], [20, -36], [42, -20]], [3, 10, 10, 3]), mat('metal', '#8c959a', 30), 3, 0.4);
  },
  // ---- moods, jobs and more things ----
  '😊': () => portrait({ skin: '#d9a47c', hair: '#4a2e1c', style: 'short', shirt: '#4a7a5c', mood: 'grin' }),
  '😋': () =>
    portrait({ skin: '#c98d62', hair: '#2c1c14', style: 'curly', shirt: '#b8662c', mood: 'yum', after: () => solid(c, oval(6, 22, 4, 5.4, -0.4), '#c8564e', 2, 0.3) }),
  '😱': () => {
    portrait({ skin: '#dcb090', hair: '#6a4a2c', style: 'short', shirt: '#3c5a8a', mood: 'shock' });
    for (const s of [-1, 1]) solid(c, outline([[s * 34, 50], [s * 22, 30], [s * 19, 4], [s * 25, 0], [s * 29, 10], [s * 36, 26], [s * 46, 48]]), '#cf9a78', 5, 0.16);
  },
  '🥶': () => {
    portrait({ skin: '#9db8cc', hair: '#c8d8e2', style: 'short', shirt: '#3c5a7a', mood: 'cold' });
    for (let i = 0; i < 9; i++) solid(c, tube([[-24 + i * 6, -34 + Math.abs(i - 4) * 2], [-24 + i * 6, -24 + ((i * 7) % 9)]], [4, 0.6]), '#dff0fa', 1.2, 0.5);
    for (let i = 0; i < 14; i++) dab(((i * 37) % 80) - 40, ((i * 53) % 84) - 42, 2.4, 2.4, '#ffffff', 0.9);
  },
  '😵': () => {
    portrait({ skin: '#d9b48c', hair: '#4a2e1c', style: 'short', shirt: '#7a4a6a', mood: 'dizzy' });
    for (let i = 0; i < 3; i++) gilt(Math.cos(i * 2.1) * 32, -40 + Math.sin(i * 2.1) * 6, 6, i);
  },
  '😴': () => {
    portrait({ skin: '#d9a47c', hair: '#3a2418', style: 'short', shirt: '#5a6a9a', mood: 'sleep' });
    P['💤']();
  },
  '😢': () => {
    portrait({ skin: '#dfa982', hair: '#7a5230', style: 'short', shirt: '#4a6a8c', mood: 'sad' });
    for (const [x, y] of [[-12, 6], [12, 2]] as Pt[]) solid(c, new Path2D(`M${x} ${y - 6} Q${x + 5} ${y + 3} ${x} ${y + 6} Q${x - 5} ${y + 3} ${x} ${y - 6}Z`), '#8cc4e8', 2, 0.6);
  },
  '🤢': () => portrait({ skin: '#a3b36a', hair: '#3a2c1c', style: 'short', shirt: '#6a6a5a', mood: 'sick' }),
  '😬': () => portrait({ skin: '#d9a47c', hair: '#2c1c14', style: 'short', shirt: '#8a4a3a', mood: 'cold' }),
  '🤫': () => {
    portrait({ skin: '#c98d62', hair: '#1c1210', style: 'bun', shirt: '#5a3a6a' });
    solid(c, tube([[4, 52], [2, 32], [0, 6]], [16, 11, 7]), '#c08458', 3.4, 0.18);
    solid(c, oval(0, 8, 2.4, 3), '#ecc4a8', 1, 0.4);
  },
  '😀': () => portrait({ skin: '#dfa982', hair: '#7a5230', style: 'short', shirt: '#b8863a', mood: 'grin', child: true }),
  '👤': () => {
    solid(c, outline([[-14, 24], [14, 24], [40, 36], [46, 56], [-46, 56], [-40, 36]]), '#4a525c', 9);
    solid(c, oval(0, -8, 24, 30), '#59626d', 9, 0.16);
  },
  '🙋': () => {
    portrait({ skin: '#c98d62', hair: '#1c1210', style: 'long', shirt: '#2f7a8a', mood: 'grin' });
    solid(c, tube([[34, 48], [42, 10], [38, -22]], [16, 11, 8]), '#c08458', 4, 0.16);
    for (let i = 0; i < 4; i++) solid(c, tube([[34 + i * 3, -24], [31 + i * 5, -42 + Math.abs(i - 1.5) * 3]], [4.4, 3]), '#c98d62', 1.4, 0.2);
  },
  '🧑‍🌾': () =>
    portrait({
      skin: '#cf9870', hair: '#6a4424', style: 'short', shirt: '#a83a2e', beard: '#6a4424',
      after: () => {
        solid(c, outline([[-23, -24], [-21, -46], [0, -53], [21, -46], [23, -24]]), mat('cloth', '#c86a24', 24), 6, 0.2);
        solid(c, tube([[-26, -25], [0, -28], [26, -25]], [11, 11, 11]), mat('fur', '#e8dcc4', 20), 4, 0.14);
      },
    }),
  '💂': () =>
    portrait({
      skin: '#d9a47c', hair: '#3a2418', style: 'none', shirt: '#a8202a',
      after: () => {
        const p = outline([[-28, -14], [-30, -44], [0, -56], [30, -44], [28, -14], [0, -20]]);
        solid(c, p, mat('fur', '#1c1a1e', 30), 8, 0.16);
        hairs(p, '#2c2a30', 4, 300, 8, 50);
        line([[-24, -12], [-18, 20], [0, 28], [18, 20], [24, -12]], '#c9a04a', 2.2);
      },
    }),
  '🤠': () =>
    portrait({
      skin: '#cf9870', hair: '#5a3a20', style: 'short', shirt: '#8a4a2a', beard: '#5a3a20',
      after: () => {
        solid(c, outline([[-18, -26], [-19, -50], [-8, -56], [0, -50], [8, -56], [19, -50], [18, -26]]), mat('leather', '#8a5c30', 40), 6, 0.2);
        solid(c, outline([[-50, -34], [-30, -26], [0, -24], [30, -26], [50, -34], [40, -18], [0, -12], [-40, -18]]), mat('leather', '#7a4e28', 40), 5, 0.2);
      },
    }),
  '🕵️': () =>
    portrait({
      skin: '#d9a47c', hair: '#2c1c14', style: 'short', shirt: '#6a5a40',
      after: () => {
        solid(c, outline([[-20, -26], [-18, -52], [18, -52], [20, -26]]), mat('cloth', '#5a4a34', 20), 6);
        c.fillStyle = '#1c1612';
        c.fillRect(-20, -34, 40, 6);
        solid(c, outline([[-40, -28], [0, -31], [40, -28], [34, -20], [0, -17], [-34, -20]]), mat('cloth', '#66553c', 20), 3);
      },
    }),
  '🥷': () =>
    portrait({
      skin: '#d9a47c', hair: '#101014', style: 'none', shirt: '#1c1c24',
      after: () => {
        const p = new Path2D();
        p.addPath(outline([[-28, -20], [-18, -44], [18, -44], [28, -20], [27, 14], [12, 32], [-12, 32], [-27, 14]]));
        p.rect(-21, -13, 42, 14);
        c.save();
        c.clip(p, 'evenodd');
        solid(c, outline([[-28, -20], [-18, -44], [18, -44], [28, -20], [27, 14], [12, 32], [-12, 32], [-27, 14]]), mat('cloth', '#26262f', 24), 9, 0.12);
        c.restore();
        solid(c, tube([[-26, -20], [0, -23], [26, -20]], [7, 7, 7]), mat('cloth', '#a8242a', 20), 2);
      },
    }),
  '👹': () =>
    portrait({
      skin: '#b8302a', hair: '#1c1210', style: 'curly', shirt: '#3a2a20', mood: 'cold',
      after: () => {
        for (const s of [-1, 1]) {
          solid(c, tube([[s * 14, -38], [s * 22, -48], [s * 20, -56]], [10, 7, 1]), '#e6d8b0', 3, 0.3);
          solid(c, tube([[s * 7, 17], [s * 8.5, 7]], [4.6, 0.6]), '#f4ecd6', 1.2, 0.3);
          line([[s * 3, -10], [s * 18, -20]], '#140a08', 4);
        }
      },
    }),
  '🧟': () =>
    portrait({
      skin: '#8a9a62', hair: '#2c2a1c', style: 'short', shirt: '#4a4438', mood: 'dizzy',
      after: () => {
        for (const [x, y, w] of [[-14, 6, 8], [15, -20, 7], [10, 12, 5]]) dab(x, y, w, w * 0.6, '#5a1a14', 0.7);
        for (let i = 0; i < 4; i++) line([[-20 + i * 3.4, 2 + i], [-18 + i * 3.4, 9 + i]], '#1c120c', 1.2);
        for (const s of [-1, 1]) dab(s * 10, 1, 9, 5, '#2a1a24', 0.6);
      },
    }),
  '💀': () => {
    const bone = '#e4dcc6';
    solid(c, outline([[-14, 14], [14, 14], [15, 36], [8, 42], [-8, 42], [-15, 36]]), mat('stone', bone, 90), 6);
    solid(c, outline([[-22, -40], [22, -40], [36, -16], [30, 8], [18, 20], [-18, 20], [-30, 8], [-36, -16]]), mat('stone', bone, 120), 13, 0.18);
    for (const s of [-1, 1]) solid(c, oval(s * 14, -6, 9.4, 10.4, s * 0.2), '#120c0a', 3, 0);
    solid(c, poly([[0, 2], [6, 14], [-6, 14]]), '#120c0a', 1.4, 0);
    for (let i = -3; i <= 3; i++) line([[i * 4, 24], [i * 4, 36]], 'rgba(30,20,14,0.75)', 1.4);
    line([[-13, 30], [13, 30]], 'rgba(30,20,14,0.75)', 1.4);
    line([[8, -40], [12, -30], [8, -24]], 'rgba(60,44,30,0.6)', 1);
  },
  '🙈': () => {
    head({ fur: '#7a5230', ear: 'round', inner: '#d8a888', muzzle: '#d8b090', w: 32 });
    for (const s of [-1, 1]) {
      solid(c, tube([[s * 46, 46], [s * 38, 14], [s * 18, -6]], [20, 16, 15]), mat('fur', '#6a4426', 30), 6);
      for (let i = 0; i < 4; i++) solid(c, tube([[s * 22, -14 + i * 5], [s * 5, -14 + i * 5]], [6, 5]), '#c0957a', 2, 0.2);
    }
  },
  '🦌': () => {
    for (const s of [-1, 1]) {
      solid(c, tube([[s * 9, -26], [s * 22, -38], [s * 26, -54]], [5, 4, 1.4]), '#b08a5c', 1.6, 0.2);
      solid(c, tube([[s * 18, -36], [s * 34, -40], [s * 40, -50]], [4, 3, 1]), '#b08a5c', 1.4, 0.2);
      solid(c, tube([[s * 24, -46], [s * 14, -54]], [3, 1]), '#b08a5c', 1);
      leaf(s * 22, -14, 20, s > 0 ? -0.2 : Math.PI + 0.2, '#8a6038', 0.4);
    }
    head({ fur: '#9a6c40', ear: 'none', muzzle: '#c8a47c', w: 25, h: 34, nose: '#1c1412' });
  },
  '🫎': () => {
    for (const s of [-1, 1]) solid(c, outline([[s * 8, -24], [s * 26, -26], [s * 34, -50], [s * 40, -36], [s * 48, -46], [s * 46, -24], [s * 34, -14], [s * 14, -18]]), mat('bark', '#a8865a', 60), 4);
    head({ fur: '#5a3c26', ear: 'none', muzzle: '#8a6a4c', w: 26, h: 36, snout: 1.3 });
  },
  '🐐': () => {
    for (const s of [-1, 1]) {
      solid(c, tube([[s * 9, -28], [s * 20, -48], [s * 36, -44], [s * 40, -28]], [9, 8, 6, 1]), mat('bark', '#8a7a60', 40), 3);
      leaf(s * 20, -12, 24, s > 0 ? 0.35 : Math.PI - 0.35, '#c8beb0', 0.36);
    }
    head({ fur: '#e2dacc', ear: 'none', muzzle: '#d0b8a4', w: 24, h: 32, eye: '#c8a03a', nose: '#8a5a50' });
    solid(c, outline([[-7, 32], [7, 32], [2, 52], [-3, 52]]), mat('fur', '#d8cebc', 30), 3);
  },
  '🐆': () =>
    head({
      fur: '#d8a24a', ear: 'round', muzzle: '#f0e4cc', eye: '#8aa03a',
      marks: () => {
        const q = rnd(5);
        for (let i = 0; i < 60; i++) dab((q() - 0.5) * 76, (q() - 0.7) * 66, 3.4, 3, '#1c120a', 0.95);
      },
    }),
  '🐄': () => {
    for (const s of [-1, 1]) {
      solid(c, tube([[s * 18, -30], [s * 32, -36], [s * 34, -48]], [8, 6, 1]), '#e0d2b0', 2.4);
      leaf(s * 28, -18, 22, s > 0 ? 0 : Math.PI, '#3a2c26', 0.42);
    }
    head({ fur: '#efeae2', ear: 'none', muzzle: '#dca898', w: 29, h: 36, snout: 1.35, nose: '#c08478', marks: () => { dab(-22, -16, 20, 24, '#1c1614', 1); dab(24, 8, 14, 20, '#1c1614', 1); } });
  },
  '🐧': () => {
    shadow(c, 0, 44, 26, 6, 0.5);
    for (const s of [-1, 1]) solid(c, oval(s * 10, 42, 10, 4), '#d88a24', 2);
    solid(c, outline([[-14, -38], [14, -38], [26, -8], [28, 26], [16, 42], [-16, 42], [-28, 26], [-26, -8]]), mat('fur', '#1e242e', 40), 10);
    solid(c, outline([[-8, -14], [8, -14], [18, 8], [16, 32], [0, 40], [-16, 32], [-18, 8]]), mat('fur', '#f0ece2', 40), 7);
    dab(0, -10, 12, 6, '#e8b040', 0.8);
    for (const s of [-1, 1]) { solid(c, tube([[s * 24, -10], [s * 34, 10], [s * 30, 26]], [9, 9, 3]), mat('fur', '#171c24', 40), 3); eye(s * 7, -29, 3); }
    solid(c, poly([[-5, -25], [5, -25], [0, -15]]), '#d8902c', 2);
  },
  '🐊': () => {
    shadow(c, 0, 30, 46, 6, 0.5);
    const skin = mat('leather', '#566a34', 26);
    solid(c, tube([[-48, 4], [-30, 14], [0, 14], [18, 8]], [3, 16, 24, 20]), skin, 7);
    solid(c, tube([[14, 14], [34, 17], [48, 16]], [12, 8, 5]), mat('leather', '#6a7a42', 26), 3);
    solid(c, tube([[12, 4], [32, 7], [49, 7]], [17, 9, 6]), skin, 4);
    for (let i = 0; i < 7; i++) solid(c, poly([[21 + i * 4, 10], [24 + i * 4, 10], [22.5 + i * 4, 15]]), '#f2ead4', 0.8);
    for (let i = 0; i < 10; i++) solid(c, poly([[-40 + i * 5.4, 6 - Math.sin(i / 3) * 4], [-34 + i * 5.4, 6 - Math.sin(i / 3) * 4], [-37 + i * 5.4, -3 - Math.sin(i / 3) * 5]]), '#43542a', 1);
    for (const x of [-20, 6]) solid(c, tube([[x, 20], [x + 3, 30]], [10, 7]), skin, 3);
    eye(16, -2, 3.6, '#c8a028', true);
  },
  '🦂': () => {
    const sh = (k = 0) => mat('leather', blend('#8a4a1e', '#000000', k), 20);
    solid(c, tube([[0, 20], [4, 38], [26, 38], [34, 14], [20, -4]], [12, 11, 9, 8, 6]), sh(), 4, 0.3);
    solid(c, tube([[20, -4], [12, -8], [8, -2]], [9, 6, 0.8]), '#3a1a0c', 2, 0.4);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) solid(c, tube([[s * 6, 14 - i * 8], [s * 22, 10 - i * 10], [s * 28, 20 - i * 9]], [4, 3, 1]), sh(0.2), 1.2);
      solid(c, tube([[s * 6, -20], [s * 22, -26], [s * 20, -38]], [6, 6, 8]), sh(), 2.4, 0.3);
      solid(c, tube([[s * 20, -38], [s * 26, -50]], [8, 1]), sh(), 2);
      solid(c, tube([[s * 18, -38], [s * 12, -48]], [7, 1]), sh(0.1), 2);
    }
    solid(c, outline([[-9, -26], [9, -26], [12, 0], [7, 24], [-7, 24], [-12, 0]]), sh(), 6, 0.3);
    for (let i = 0; i < 6; i++) line([[-10, -14 + i * 6], [10, -14 + i * 6]], 'rgba(20,8,2,0.5)', 1.2);
  },
  '🦩': () => {
    solid(c, tube([[2, 16], [4, 48]], [3, 2.4]), '#c87a72', 1);
    solid(c, tube([[-6, 16], [-14, 28], [-2, 34]], [3, 2.6, 2.2]), '#c87a72', 1);
    solid(c, tube([[14, 2], [30, -8], [12, -24], [18, -42], [30, -40]], [10, 7, 6, 6, 9]), mat('fur', '#e88a94', 30), 3);
    solid(c, outline([[-36, 8], [-16, -8], [14, -6], [20, 8], [4, 22], [-20, 18]]), mat('fur', '#e07884', 40), 7);
    solid(c, tube([[33, -39], [42, -34], [41, -28]], [6, 5, 1.4]), '#2a1c1c', 1.6);
    eye(28, -41, 1.8, '#e0c040');
  },
  '🦞': () => {
    const sh = mat('leather', '#b8301c', 24);
    for (const s of [-1, 1]) {
      line([[s * 4, -22], [s * 14, -46]], '#a02a18', 1.6);
      for (let i = 0; i < 3; i++) solid(c, tube([[s * 8, i * 7], [s * 24, i * 8 - 2], [s * 28, i * 9 + 8]], [4, 3, 1]), sh, 1.2);
      solid(c, tube([[s * 8, -10], [s * 26, -14], [s * 30, -28]], [6, 6, 8]), sh, 2.4);
      solid(c, outline([[s * 22, -26], [s * 24, -48], [s * 34, -34], [s * 42, -46], [s * 42, -26], [s * 32, -20]]), sh, 4, 0.3);
    }
    solid(c, outline([[-9, -24], [9, -24], [13, 2], [8, 16], [-8, 16], [-13, 2]]), sh, 6, 0.3);
    for (let i = 0; i < 4; i++) solid(c, box(-9 + i, 14 + i * 6, 18 - i * 2, 8, 4), sh, 2.6, 0.3);
    for (const a of [-0.7, 0, 0.7]) solid(c, oval(Math.sin(a) * 11, 42, 5, 8, -a), sh, 2);
    for (const s of [-1, 1]) ball(s * 5, -23, 2.6, '#120a0a');
  },
  // clothes and tools
  '🧥': () => {
    const f = mat('cloth', '#a84430', 30);
    for (const s of [-1, 1]) solid(c, tube([[s * 20, -28], [s * 34, 0], [s * 36, 28]], [17, 14, 12]), f, 5);
    solid(c, outline([[-16, -42], [16, -42], [27, -30], [25, 42], [-25, 42], [-27, -30]]), f, 9);
    solid(c, outline([[-16, -44], [0, -14], [16, -44], [22, -34], [8, 0], [0, 8], [-8, 0], [-22, -34]]), mat('fur', '#e8dcc4', 26), 4);
    line([[0, 6], [0, 41]], 'rgba(20,8,6,0.6)', 1.4);
    for (let i = 0; i < 3; i++) ball(5, 12 + i * 11, 2.6, '#2a1c14');
    for (const s of [-1, 1]) solid(c, box(s * 15 - 6, 20, 12, 10, 2), blend('#a84430', '#000000', 0.2), 2);
  },
  '🧢': () => {
    solid(c, outline([[-34, 14], [-32, -18], [-6, -32], [22, -22], [30, 12]]), mat('cloth', '#2f62a8', 30), 10);
    line([[-4, -30], [-10, 13]], 'rgba(10,20,50,0.45)', 1.2);
    solid(c, outline([[-2, 12], [28, 6], [50, 20], [44, 28], [10, 24], [-34, 22]]), mat('cloth', '#254e8a', 30), 5);
    ball(-4, -30, 3, '#2f62a8');
  },
  '🎩': () => {
    solid(c, oval(0, 28, 46, 11), mat('cloth', '#1e1f26', 30), 5, 0.24);
    solid(c, outline([[-26, 26], [-29, -40], [0, -46], [29, -40], [26, 26], [0, 34]]), mat('cloth', '#23252d', 30), 10, 0.22);
    solid(c, oval(0, -39, 27, 6), '#2c2e38', 2, 0.2);
    solid(c, outline([[-27, 6], [0, 13], [27, 6], [26, 22], [0, 30], [-26, 22]]), '#9c2028', 4, 0.24);
  },
  '⛑️': () => {
    solid(c, outline([[-34, 16], [-32, -16], [0, -36], [32, -16], [34, 16]]), paint(c, '#b8bec6', -36, 20), 9, 0.4);
    solid(c, tube([[-36, 16], [0, 22], [36, 16]], [10, 10, 10]), mat('metal', '#8a7040', 30), 3, 0.3);
    for (const s of [-1, 1]) solid(c, tube([[s * 30, 4], [s * 44, -8], [s * 42, -34]], [11, 9, 1]), '#e8dab6', 3, 0.3);
    solid(c, tube([[0, -34], [0, 18]], [7, 8]), mat('metal', '#8a7040', 30), 2, 0.3);
  },
  '🥾': () => {
    solid(c, outline([[-24, -44], [8, -44], [10, -10], [34, 6], [44, 18], [42, 28], [-26, 28]]), mat('leather', '#8a5a30', 40), 9);
    solid(c, box(-28, 26, 74, 12, 4), '#2a2220', 3);
    for (let i = 0; i < 7; i++) c.clearRect(-22 + i * 10, 35, 4, 4);
    solid(c, tube([[-24, -42], [9, -42]], [9, 9]), mat('fur', '#d8c8aa', 20), 3);
    for (let i = 0; i < 4; i++) line([[2 + i * 3, -28 + i * 8], [14 + i * 5, -30 + i * 8]], '#e8d8b0', 2);
  },
  '⛸️': () => {
    solid(c, outline([[-22, -44], [6, -44], [8, -14], [28, -2], [38, 10], [36, 20], [-24, 20]]), mat('leather', '#eeebe4', 40), 8);
    for (let i = 0; i < 4; i++) line([[1 + i * 2, -34 + i * 8], [13 + i * 4, -36 + i * 8]], '#5a6a7a', 1.6);
    for (const x of [-14, 24]) solid(c, box(x, 19, 5, 14, 1), mat('metal', '#a8b0b8', 20), 1.4);
    solid(c, tube([[-30, 36], [30, 36], [44, 28]], [5, 5, 2]), mat('metal', '#c8d0d6', 20), 1.8, 0.5);
  },
  '🎣': () => {
    solid(c, tube([[-40, 42], [10, -20], [34, -46]], [6, 3.4, 1.4]), mat('wood', '#9a6a38', 30), 1.4);
    solid(c, tube([[-42, 45], [-28, 27]], [9, 8]), '#2a2220', 2);
    solid(c, oval(-20, 24, 7, 7), mat('metal', '#a8b0b8', 20), 2.4, 0.5);
    line([[34, -46], [34, 4]], 'rgba(230,238,244,0.9)', 1);
    c.save();
    c.translate(32, 22);
    c.rotate(-1.2);
    fishy(c, 0, 0, 1.15, '#c8763a');
    c.restore();
  },
  '🪝': () => {
    solid(c, tube([[4, -40], [4, 12], [-8, 32], [-26, 22], [-26, 6]], [7, 7, 8, 7, 1.4]), mat('metal', '#a8b0b8', 20), 2.4, 0.5);
    c.strokeStyle = '#8c949c';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(4, -42, 6, 0, 6.3);
    c.stroke();
  },
  '🪧': () => {
    solid(c, box(-4, -4, 8, 54, 1), mat('wood', '#7a5230', 30), 2);
    solid(c, box(-42, -40, 84, 48, 3), mat('wood', '#b88850', 70), 4);
    for (const y of [-24, -8]) line([[-41, y], [41, y]], 'rgba(50,26,10,0.45)', 1);
    for (let i = 0; i < 3; i++) line([[-30, -30 + i * 14], [i === 2 ? 8 : 30, -30 + i * 14]], '#3a2414', 3.4);
  },
  '🛷': () => {
    shadow(c, 0, 40, 44, 5, 0.5);
    for (const y of [36, 28]) solid(c, tube([[-42, y], [26, y], [44, y - 12], [40, y - 24]], [4, 4, 4, 3]), mat('metal', '#a8322a', 20), 1.4, 0.4);
    for (const x of [-28, 0, 24]) solid(c, tube([[x, 8], [x, 34]], [4, 4]), mat('wood', '#7a4e28', 20), 1.4);
    for (let i = 0; i < 3; i++) solid(c, box(-40, -2 + i * 6, 76 + i * 2, 5, 2), mat('wood', '#b8834a', 60), 1.6);
  },
  '🪚': () => {
    c.rotate(-0.35);
    const p = new Path2D('M-14 -10 L48 -4 L48 10 ' + Array.from({ length: 15 }, (_, i) => `L${44 - i * 4} ${i % 2 ? 11 : 15}`).join(' ') + ' L-14 14 Z');
    solid(c, p, mat('metal', '#c0c8ce', 40), 3, 0.4);
    const h = new Path2D('M-46 -16 Q-46 -22 -38 -22 L-16 -20 Q-10 -18 -10 -8 L-10 14 Q-12 24 -22 24 L-38 22 Q-46 20 -46 12 Z M-36 -8 L-36 8 Q-36 12 -30 12 L-24 12 L-22 -10 L-32 -12 Q-36 -12 -36 -8 Z');
    solid(c, h, mat('wood', '#a86a34', 40), 3);
  },
  '🪄': () => {
    c.rotate(0.75);
    solid(c, tube([[0, -30], [0, 46]], [6, 8]), '#1c1820', 2, 0.4);
    solid(c, tube([[0, -40], [0, -26]], [6, 6]), '#f0ece2', 2, 0.3);
    glow(c, 0, -40, 26, '#ffe08a', 1);
    c.rotate(-0.75);
    for (const [x, y, k] of [[14, -40, 6], [44, -14, 5], [10, -10, 4]]) gilt(x, y, k, x);
  },
  '🏮': () => {
    glow(c, 0, 2, 50, '#ffb84a', 0.8);
    c.strokeStyle = '#5a6068';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, -30, 16, Math.PI, 0);
    c.stroke();
    const g = c.createLinearGradient(0, -24, 0, 30);
    g.addColorStop(0, '#ffcf6a');
    g.addColorStop(0.5, '#fff6cc');
    g.addColorStop(1, '#ff9a34');
    solid(c, box(-18, -24, 36, 54, 9), g, 4, 0.3);
    solid(c, outline([[-14, -24], [-8, -36], [8, -36], [14, -24]]), mat('metal', '#6a7278', 20), 2.4, 0.4);
    solid(c, box(-22, 28, 44, 10, 3), mat('metal', '#6a7278', 20), 2.4, 0.4);
    fire(c, 0, 8, 7, 1);
    for (const x of [-18, 18]) line([[x, -20], [x, 28]], '#4a5258', 2.6);
  },
  '🛞': () => tire(c, 0, 0, 42, 0.2, 18),
  '🔧': () => {
    c.rotate(0.75);
    solid(c, box(-6, -26, 12, 66, 5), mat('metal', '#9aa3aa', 30), 3, 0.4);
    solid(c, new Path2D('M-17 -46 L-6 -40 L-6 -30 L6 -30 L6 -40 L17 -46 Q22 -26 8 -16 L-8 -16 Q-22 -26 -17 -46Z'), mat('metal', '#a8b1b8', 30), 4, 0.4);
    c.fillStyle = '#1c2024';
    c.fill(oval(0, 32, 3, 3));
  },
  '🛠️': () => {
    c.save();
    P['🔧']();
    c.restore();
    c.save();
    P['🔨']();
    c.restore();
  },
  '🧲': () => {
    solid(c, new Path2D('M-32 -34 L-14 -34 L-14 6 A14 14 0 0 0 14 6 L14 -34 L32 -34 L32 8 A32 32 0 0 1 -32 8 Z'), paint(c, '#c0282c', -34, 40), 6, 0.4);
    for (const x of [-32, 14]) solid(c, box(x, -44, 18, 16, 1), mat('metal', '#c8d0d6', 20), 3, 0.4);
  },
  '🧱': () => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) solid(c, box(-44 + x * 30 + (y % 2) * 12 - 6, -36 + y * 18, 28, 16, 1.6), mat('brick', blend('#a84e34', '#6a2c1c', ((x * 3 + y * 5) % 4) / 8), 90), 2.4);
  },
  '🎯': () => {
    ['#e8e2d4', '#1c1c20', '#2c6aa8', '#b82a2c', '#e0b030'].forEach((k, i) => solid(c, oval(0, 0, 44 - i * 9, 44 - i * 9), mat('cloth', k, 26), i ? 1 : 4));
    solid(c, tube([[2, -2], [34, -34]], [3, 3]), mat('wood', '#8a5a30', 20), 1);
    for (const s of [-1, 1]) solid(c, outline([[30, -30], [30 + (s > 0 ? 14 : 2), -30 - (s > 0 ? 2 : 14)], [46, -46]]), '#b82a2c', 1.4);
  },
  '📖': () => {
    shadow(c, 0, 34, 46, 6, 0.5);
    solid(c, outline([[-48, -24], [0, -18], [48, -24], [48, 32], [0, 38], [-48, 32]]), mat('leather', '#6a3420', 40), 4);
    for (const s of [-1, 1]) {
      solid(c, new Path2D(`M0 -20 Q${s * 22} -34 ${s * 44} -26 L${s * 44} 28 Q${s * 22} 20 0 34 Z`), mat('snow', '#efe5cc', 80), 5, 0.08);
      for (let i = 0; i < 6; i++) line([[s * 8, -14 + i * 7], [s * 36, -18 + i * 7]], 'rgba(50,36,24,0.6)', 1.3);
    }
  },
  '📝': () => {
    solid(c, box(-30, -42, 60, 84, 2), mat('snow', '#f0ead8', 90), 3, 0.08);
    for (let i = 0; i < 7; i++) line([[-22, -30 + i * 10], [i === 6 ? 2 : 22, -30 + i * 10]], 'rgba(40,50,80,0.6)', 1.6);
    solid(c, tube([[42, -18], [14, 28]], [8, 8]), '#d8a020', 2.4, 0.3);
    solid(c, poly([[10, 26], [17, 31], [9, 38]]), '#e8cfa0', 1);
  },
  '📐': () => {
    const p = new Path2D('M-42 40 L42 40 L-42 -42 Z M-26 26 L-26 -4 L6 26 Z');
    solid(c, p, mat('wood', '#d0a050', 60), 2, 0.2);
    for (let i = 0; i < 9; i++) line([[-34 + i * 8, 40], [-34 + i * 8, i % 2 ? 35 : 32]], '#3a2410', 1.2);
  },
  '🎟️': () => {
    c.rotate(-0.25);
    solid(c, new Path2D('M-46 -22 H46 V-7 A7 7 0 0 0 46 7 V22 H-46 V7 A7 7 0 0 0 -46 -7 Z'), mat('cloth', '#c88a30', 40), 3);
    line([[22, -20], [22, 20]], 'rgba(60,30,6,0.6)', 1.6);
    gilt(-10, 0, 13);
  },
  '🖨️': () => {
    shadow(c, 0, 36, 44, 5, 0.5);
    solid(c, box(-26, -42, 52, 34, 1), mat('snow', '#f2eee4', 60), 2, 0.05);
    solid(c, box(-44, -14, 88, 42, 5), paint(c, '#5a626c', -14, 28), 6, 0.24);
    solid(c, box(-30, 10, 60, 30, 1), mat('snow', '#f2eee4', 60), 2, 0.05);
    ball(34, -4, 3, '#48d06a');
    for (let i = 0; i < 3; i++) line([[-22, 20 + i * 6], [18, 20 + i * 6]], 'rgba(40,50,70,0.6)', 1.4);
  },
  '🕹️': () => {
    solid(c, box(-38, 14, 76, 28, 6), mat('metal', '#2c323a', 40), 6, 0.2);
    solid(c, tube([[0, 18], [6, -20]], [8, 7]), mat('metal', '#a8b0b8', 20), 2.4, 0.4);
    ball(8, -30, 14, '#b8222a');
    ball(-24, 18, 5.4, '#d8a020');
  },
  '🔫': () => {
    solid(c, outline([[-8, -4], [12, -4], [6, 18], [2, 40], [-20, 38], [-12, 16]]), mat('leather', '#33383f', 24), 5, 0.24);
    solid(c, box(-26, -26, 60, 24, 7), paint(c, '#4a78a8', -26, 0), 5, 0.35);
    solid(c, tube([[-24, -15], [-46, -15]], [12, 9]), mat('metal', '#a8b0b8', 20), 3, 0.4);
    glow(c, -48, -15, 13, '#6af0ff', 1);
    for (let i = 0; i < 3; i++) line([[-14 + i * 10, -22], [-14 + i * 10, -8]], '#7ae8ff', 2.4);
  },
  // places
  '🌌': () => {
    solid(c, box(-46, -40, 92, 80, 6), '#070a18', 2, 0.1);
    const q = rnd(9);
    c.save();
    c.clip(box(-46, -40, 92, 80, 6));
    for (let i = 0; i < 60; i++) { const k = (q() - 0.5) * 2; dab(k * 50, -k * 26 + (q() - 0.5) * 26, 16, 10, ['#5a4aa8', '#a85a9a', '#3a6ac0'][i % 3], 0.22); }
    for (let i = 0; i < 130; i++) dab((q() - 0.5) * 92, (q() - 0.5) * 80, 1.1 + q(), 1.1 + q(), '#ffffff', 0.4 + q() * 0.6);
    c.restore();
  },
  '🏗️': () => {
    const y = '#d89a1c';
    for (const x of [-22, -10]) line([[x, 46], [x, -34]], y, 3);
    for (let i = 0; i < 9; i++) line([[-22, 44 - i * 9], [-10, 36 - i * 9]], y, 1.8);
    line([[-44, -34], [46, -34]], y, 3);
    line([[-44, -26], [46, -26]], y, 2.4);
    for (let i = 0; i < 11; i++) line([[-44 + i * 8, -26], [-40 + i * 8, -34]], y, 1.6);
    line([[-16, -48], [-42, -34]], '#4a5058', 1.4);
    line([[-16, -48], [40, -34]], '#4a5058', 1.4);
    solid(c, box(-46, -26, 14, 13, 1), mat('concrete', undefined, 40), 2);
    line([[30, -26], [30, 8]], '#2c3036', 1.4);
    solid(c, box(14, 8, 32, 8, 1), mat('metal', '#a8482c', 20), 2);
    solid(c, box(-34, 42, 38, 7, 1), mat('concrete', undefined, 40), 2);
  },
  '🗼': () => {
    for (const s of [-1, 1]) {
      line([[s * 26, 46], [s * 9, 4], [s * 2, -44]], '#a8542c', 4);
      line([[s * 20, 46], [s * 5, 4]], '#8a4020', 2);
    }
    for (let i = 0; i < 9; i++) { const w = 23 - i * 2.6; line([[-w, 40 - i * 9], [w, 32 - i * 9]], '#94481f', 1.8); line([[w, 40 - i * 9], [-w, 32 - i * 9]], '#94481f', 1.8); }
    for (const [y, w] of [[8, 14], [-16, 8]]) solid(c, box(-w, y, w * 2, 5, 1), mat('metal', '#b8602c', 20), 1.6);
    ball(0, -46, 3, '#ff4a3a');
  },
  '🛕': () => {
    const s = '#b89a68';
    for (let i = 0; i < 5; i++) solid(c, box(-44 + i * 7, 30 - i * 12, 88 - i * 14, 13, 1), mat('stone', blend(s, '#4a5a34', i % 2 ? 0.2 : 0.05), 60), 3);
    solid(c, box(-14, -38, 28, 22, 1), mat('stone', s, 40), 3);
    solid(c, outline([[-20, -36], [0, -52], [20, -36]]), mat('stone', '#8a7a50', 40), 3);
    c.fillStyle = '#140e08';
    c.fillRect(-5, -34, 10, 17);
    for (let i = 0; i < 9; i++) line([[-7, -14 + i * 7], [7, -14 + i * 7]], 'rgba(40,28,14,0.7)', 1.4);
    leaf(-40, 28, 20, -0.9);
    leaf(38, 18, 18, -2);
  },
  '⛩️': () => {
    const k = mat('wood', '#b8321e', 40);
    for (const x of [-24, 24]) solid(c, tube([[x, 46], [x * 0.94, -24]], [9, 8]), k, 2.6);
    solid(c, box(-34, -16, 68, 7, 1), k, 2);
    solid(c, outline([[-48, -40], [0, -34], [48, -40], [44, -26], [0, -24], [-44, -26]]), mat('wood', '#2c1c18', 40), 3);
    solid(c, box(-6, -26, 12, 13, 1), '#c89a3a', 2);
  },
  '🏟️': () => {
    shadow(c, 0, 30, 48, 8, 0.5);
    solid(c, oval(0, 8, 47, 28), mat('concrete', '#c0b8aa', 60), 8);
    solid(c, oval(0, 0, 44, 24), '#4a5058', 4);
    const q = rnd(3);
    inside(oval(0, 0, 42, 22), 500, 4, 44, (x, y) => dab(x, y, 1.6, 1.6, ['#c84a3a', '#e8d8b0', '#3a6aa8', '#e0b040'][Math.floor(q() * 4)], 0.9));
    solid(c, oval(0, 3, 25, 11), mat('grass', '#8ab04e', 30), 3);
    line([[0, -7], [0, 13]], 'rgba(255,255,255,0.8)', 1);
    for (let i = 0; i < 9; i++) solid(c, box(-40 + i * 9.4, 24 - Math.abs(i - 4) * 2.6, 5, 9, 2.4), '#1c1a1c', 1);
  },
  '🏛️': () => {
    const s = mat('stone', '#d8d0c0', 60);
    solid(c, poly([[-46, -18], [0, -44], [46, -18]]), s, 4);
    solid(c, box(-44, -18, 88, 8, 1), s, 2);
    for (let i = 0; i < 5; i++) solid(c, tube([[-34 + i * 17, -10], [-34 + i * 17, 28]], [8, 9]), s, 3);
    for (let i = 0; i < 3; i++) solid(c, box(-42 - i * 3, 28 + i * 6, 84 + i * 6, 6, 1), s, 1.6);
  },
  '🏙️': () => {
    const g = c.createLinearGradient(0, -44, 0, 40);
    g.addColorStop(0, '#5a86b8');
    g.addColorStop(1, '#e8c8a0');
    c.fillStyle = g;
    c.fill(box(-46, -42, 92, 84, 5));
    [[-44, -4, 18], [-24, -28, 17], [-5, -10, 20], [17, -34, 15], [33, -8, 12]].forEach(([x, y, w], i) => {
      solid(c, box(x, y, w, 46 - y - 4, 1), mat('concrete', ['#6a7480', '#8a8078', '#56606e', '#7a868e', '#6a6460'][i], 40), 3);
      for (let k = 0; k < 24; k++) { c.fillStyle = (k * 7 + i) % 3 ? '#26303a' : '#ffd88a'; c.fillRect(x + 2.5 + (k % 3) * (w / 3.4), y + 4 + Math.floor(k / 3) * 6, w / 6, 3.4); }
    });
  },
  '🏘️': () => {
    c.save();
    c.translate(-16, 8);
    c.scale(0.62, 0.62);
    P['🏠']();
    c.restore();
    c.save();
    c.translate(20, 14);
    c.scale(0.56, 0.56);
    P['🏠']();
    c.restore();
  },
  '🗿': () => {
    const s = mat('rock', '#8a8880', 70);
    solid(c, outline([[-20, -44], [18, -44], [26, -20], [24, 20], [16, 44], [-18, 44], [-26, 16], [-26, -20]]), s, 11);
    solid(c, outline([[-28, -24], [0, -30], [26, -24], [24, -14], [-26, -14]]), s, 5);
    for (const k of [-1, 1]) dab(k * 11, -9, 9, 7, '#14120f', 0.95);
    solid(c, outline([[-6, -20], [5, -20], [10, 12], [0, 17], [-10, 12]]), s, 5, 0.2);
    line([[-13, 26], [0, 24], [13, 26]], 'rgba(20,18,14,0.8)', 3.4);
  },
  '🛶': () => {
    c.save();
    c.beginPath();
    c.rect(-50, 16, 100, 30);
    c.clip();
    solid(c, oval(0, 30, 48, 14), '#2c6a88', 6, 0.3);
    c.restore();
    solid(c, new Path2D('M-48 -10 Q-34 4 0 4 Q34 4 48 -10 Q38 26 0 26 Q-38 26 -48 -10Z'), mat('wood', '#9a5c2c', 60), 6);
    solid(c, new Path2D('M-44 -5 Q-30 6 0 6 Q30 6 44 -5 Q30 11 0 11 Q-30 11 -44 -5Z'), '#3a2212', 2);
    solid(c, tube([[-14, -40], [16, 18]], [3.4, 3.4]), mat('wood', '#c89858', 30), 1.2);
    solid(c, oval(20, 26, 6, 11, -0.47), mat('wood', '#c89858', 30), 2);
  },
  '🌧️': () => {
    puff(c, 0, 0, 1, '#000000', 0);
    for (let i = 0; i < 9; i++) line([[-28 + i * 7, 10 + (i % 3) * 8], [-32 + i * 7, 24 + (i % 3) * 8]], '#8ab8d8', 2);
    for (const [x, y, k] of [[-20, -6, 18], [18, -8, 20], [0, -20, 22], [-2, -2, 20]]) { dab(x, y + 4, k * 1.1, k, '#6a7480', 1); dab(x - 3, y - 4, k * 0.9, k * 0.8, '#b0bac4', 0.9); }
  },
  '🌩️': () => {
    P['🌧️']();
    solid(c, poly([[4, 4], [-10, 26], [0, 25], [-6, 46], [16, 18], [5, 19], [14, 4]]), '#ffd24a', 2, 0.4);
  },
  '⛄': () => {
    shadow(c, 0, 44, 30, 6, 0.5);
    const s = mat('snow', '#f4f8fc', 60);
    solid(c, oval(0, 24, 25, 21), s, 9);
    solid(c, oval(0, -6, 17, 15), s, 7);
    solid(c, oval(0, -28, 13, 12), s, 5);
    solid(c, tube([[0, -27], [15, -24]], [5, 1]), '#d87a24', 1.4);
    for (const x of [-5, 5]) ball(x, -31, 1.9, '#14120f');
    for (let i = 0; i < 3; i++) ball(0, -10 + i * 9, 2, '#14120f');
    for (const k of [-1, 1]) line([[k * 15, -8], [k * 40, -24]], '#4a3020', 2.6);
    solid(c, tube([[-13, -17], [0, -14], [13, -17], [16, 2]], [6, 6, 6, 5]), mat('cloth', '#b82a2c', 20), 2);
    solid(c, box(-15, -42, 30, 5, 2), '#22252c', 1.4);
    solid(c, box(-9, -56, 18, 16, 2), '#22252c', 3);
  },
  // food
  '🍑': () => {
    const g = c.createRadialGradient(-14, -8, 4, 0, 6, 44);
    g.addColorStop(0, '#ffd0a0');
    g.addColorStop(0.5, '#f0966a');
    g.addColorStop(1, '#b84a3a');
    solid(c, outline([[-16, -30], [16, -30], [42, -8], [34, 28], [0, 44], [-34, 28], [-42, -8]]), g, 11, 0.16);
    c.strokeStyle = 'rgba(130,40,30,0.55)';
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(0, -30);
    c.quadraticCurveTo(18, 4, 2, 40);
    c.stroke();
    leaf(0, -30, 30, -0.4);
    solid(c, tube([[0, -28], [-3, -42]], [5, 3]), '#5a3a1c', 1.4);
  },
  '🥭': () => {
    const g = c.createLinearGradient(-30, -30, 30, 36);
    g.addColorStop(0, '#c84a2a');
    g.addColorStop(0.5, '#e8a030');
    g.addColorStop(1, '#8a9a34');
    solid(c, outline([[-8, -36], [22, -26], [40, 6], [22, 36], [-14, 38], [-38, 16], [-32, -16]]), g, 11, 0.3);
    solid(c, tube([[-6, -34], [-10, -44]], [6, 3]), '#5a3a1c', 1.4);
  },
  '🍇': () => {
    leaf(4, -32, 28, 0.1);
    for (const [y, n] of [[-20, 4], [-7, 5], [6, 4], [19, 3], [31, 2], [41, 1]]) for (let i = 0; i < n; i++) ball((i - (n - 1) / 2) * 13, y, 7.6, '#5a2a6a', undefined, 0.8);
    solid(c, tube([[0, -26], [-2, -46]], [4, 3]), '#6a4a24', 1.2);
  },
  '🍆': () => {
    solid(c, tube([[18, -26], [10, 0], [-14, 26]], [20, 34, 40]), paint(c, '#4a2560', -30, 46), 9, 0.45);
    for (const a of [-0.2, 0.8, 1.8, 2.8]) leaf(20, -28, 19, a, '#5a7a34', 0.4);
    solid(c, tube([[20, -28], [30, -46]], [8, 6]), '#5a7a34', 2);
  },
  '🥞': () => {
    plate(30);
    for (let i = 0; i < 4; i++) solid(c, box(-32 + (i % 2) * 3, 18 - i * 10, 62, 12, 6), mat('sand', i % 2 ? '#d89a4a' : '#e0a858', 40), 3.4);
    solid(c, oval(0, -11, 30, 8), mat('sand', '#b8702c', 40), 3);
    solid(c, outline([[-26, -13], [0, -18], [26, -12], [28, 14], [22, 4], [10, -4], [-12, -4], [-22, 12]]), '#8a4412', 3, 0.5);
    solid(c, box(-8, -25, 16, 9, 2), '#f4dc80', 2.4, 0.3);
  },
  '🌭': () => {
    solid(c, tube([[-38, 10], [0, 16], [38, 6]], [28, 32, 28]), mat('sand', '#d89a50', 50), 8);
    solid(c, tube([[-44, -2], [0, 4], [44, -6]], [16, 17, 16]), paint(c, '#a8442a', -10, 14), 5, 0.4);
    line(Array.from({ length: 24 }, (_, i) => [-36 + i * 3.2, 0 + Math.sin(i * 1.6) * 4 - i * 0.15] as Pt), '#e0b01c', 3);
  },
  '🥨': () => {
    c.lineCap = 'round';
    for (const [w, k] of [[14, '#6a3614'], [11, '#a8622c'], [4, '#d8a060']] as const) {
      c.strokeStyle = k;
      c.lineWidth = w;
      c.stroke(new Path2D('M-26 34 Q18 8 20 -18 Q18 -38 0 -22 Q-18 -38 -20 -18 Q-18 8 26 34 M-24 -10 Q-44 20 -4 28 M24 -10 Q44 20 4 28'));
    }
    const q = rnd(6);
    for (let i = 0; i < 26; i++) { c.fillStyle = '#fbf6ea'; c.fillRect((q() - 0.5) * 48, (q() - 0.5) * 50, 2.4, 2.4); }
  },
  '🥧': () => {
    plate(30);
    solid(c, new Path2D('M-38 4 L38 4 L28 28 L-28 28 Z'), mat('metal', '#a8b0b6', 30), 4, 0.3);
    solid(c, oval(0, 0, 42, 18), mat('sand', '#d89a4c', 40), 5);
    solid(c, oval(0, -2, 33, 13), '#8a2430', 3, 0.3);
    for (let i = -2; i <= 2; i++) { solid(c, tube([[i * 12 - 12, -14 + Math.abs(i)], [i * 12 + 12, 10 - Math.abs(i)]], [5, 5]), mat('sand', '#e0a85c', 40), 1.6); solid(c, tube([[i * 12 + 12, -14 + Math.abs(i)], [i * 12 - 12, 10 - Math.abs(i)]], [5, 5]), mat('sand', '#e0a85c', 40), 1.6); }
    for (let i = 0; i < 22; i++) ball(Math.cos(i * 0.286) * 40, Math.sin(i * 0.286) * 17, 3.6, '#c8863c', 'sand', 0.2);
  },
  '🧂': () => {
    solid(c, outline([[-16, -20], [16, -20], [22, 42], [-22, 42]]), 'rgba(214,228,236,0.9)', 6, 0.4);
    solid(c, poly([[-17, 6], [17, 2], [20, 38], [-20, 38]]), mat('snow', '#f6f4ee', 40), 3);
    solid(c, outline([[-17, -18], [-15, -40], [0, -46], [15, -40], [17, -18]]), mat('metal', '#a8b0b6', 20), 5, 0.45);
    for (const [x, y] of [[-6, -38], [0, -41], [6, -38], [0, -34]] as Pt[]) dab(x, y, 1.6, 1.4, '#14161a', 1);
  },
  '🍀': () => {
    solid(c, tube([[0, 4], [6, 28], [2, 46]], [4, 4, 3]), '#4a7a2c', 1.4);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate(i * 1.571 + 0.785);
      solid(c, new Path2D('M0 0 C-26 -10 -26 -38 -11 -40 Q-3 -40 0 -33 Q3 -40 11 -40 C26 -38 26 -10 0 0Z'), mat('leaves', '#4c8a30', 60), 5, 0.16);
      line([[0, -4], [0, -28]], 'rgba(200,230,150,0.6)', 1.4);
      c.restore();
    }
  },
  '🦷': () => {
    solid(c, outline([[-26, -34], [0, -26], [26, -34], [34, -8], [24, 16], [18, 44], [10, 42], [6, 14], [-6, 14], [-10, 42], [-18, 44], [-24, 16], [-34, -8]]), '#f2ecde', 10, 0.35);
    shine(-14, -16, 6, 12, 0.3, 0.8);
  },
  // sport, music, wheels
  '🎸': () => {
    c.rotate(0.6);
    solid(c, box(-4, -48, 8, 60, 1), mat('wood', '#4a2c18', 30), 2);
    solid(c, box(-7, -54, 14, 13, 2), mat('wood', '#3a2010', 30), 2);
    solid(c, outline([[-10, 2], [10, 2], [20, 10], [15, 22], [26, 38], [14, 50], [-14, 50], [-26, 38], [-15, 22], [-20, 10]]), mat('wood', '#c87a30', 60), 6, 0.3);
    solid(c, oval(0, 22, 7, 7), '#1c100a', 2, 0);
    for (let i = -1.5; i <= 1.5; i++) line([[i * 1.8, -46], [i * 1.8, 40]], 'rgba(240,236,220,0.8)', 0.6);
    solid(c, box(-9, 37, 18, 4, 1), '#2a1810', 1);
  },
  '🎷': () => {
    solid(c, tube([[-24, -44], [-10, -38], [-6, 20], [10, 36], [26, 20], [30, -6]], [5, 7, 11, 16, 20, 30]), paint(c, '#d8a030', -44, 44), 5, 0.45);
    solid(c, oval(30, -8, 15, 5), '#5a3808', 2);
    for (let i = 0; i < 5; i++) solid(c, oval(-7 + i * 0.6, -22 + i * 10, 4, 3.4), mat('metal', '#e8c878', 14), 1.2, 0.4);
  },
  '🛹': () => {
    solid(c, tube([[-46, -10], [-34, 2], [34, 2], [46, -10]], [6, 8, 8, 6]), mat('wood', '#c8863c', 50), 2.4);
    for (const x of [-24, 24]) { solid(c, box(x - 6, 6, 12, 6, 1), mat('metal', '#a8b0b8', 20), 1.6); ball(x, 16, 7.4, '#e8dcc0'); dab(x, 16, 3, 3, '#3a3430', 1); }
  },
  '🛝': () => {
    for (const x of [-34, -20]) line([[x, 44], [x, -34]], '#a8b0b8', 3.4);
    for (let i = 0; i < 6; i++) line([[-34, 34 - i * 11], [-20, 34 - i * 11]], '#a8b0b8', 2.6);
    solid(c, tube([[-24, -24], [-4, -14], [16, 26], [44, 36]], [12, 13, 13, 12]), paint(c, '#c8342a', -30, 40), 4, 0.4);
  },
  '🥅': () => {
    for (let i = 0; i < 11; i++) line([[-38 + i * 7.6, -28], [-30 + i * 6, 34]], 'rgba(230,236,240,0.7)', 0.9);
    for (let i = 0; i < 9; i++) line([[-38 + i, -28 + i * 7.6], [38 - i, -28 + i * 7.6]], 'rgba(230,236,240,0.7)', 0.9);
    solid(c, tube([[-42, 40], [-42, -32]], [5, 5]), '#e8ecf0', 1.6, 0.4);
    solid(c, tube([[42, 40], [42, -32]], [5, 5]), '#e8ecf0', 1.6, 0.4);
    solid(c, tube([[-42, -32], [42, -32]], [5, 5]), '#e8ecf0', 1.6, 0.4);
  },
  '🏎️': () => {
    shadow(c, 0, 26, 48, 6, 0.6);
    solid(c, outline([[-46, 4], [-40, -14], [-28, -14], [-20, -4], [-6, -14], [8, -12], [16, 0], [48, 12], [46, 18], [-44, 18]]), paint(c, '#c0201c', -16, 20), 5, 0.45);
    ball(-1, -13, 7, '#e8c030');
    solid(c, box(-50, -20, 13, 5, 1), '#1c1e22', 1.4);
    solid(c, box(38, 16, 12, 4, 1), '#1c1e22', 1.4);
    for (const x of [-28, 28]) tire(c, x, 14, 12, 0.3);
  },
  '🚜': () => {
    shadow(c, 0, 42, 46, 5, 0.5);
    solid(c, box(-4, -6, 46, 24, 4), paint(c, '#3f7a2c', -8, 20), 5, 0.4);
    solid(c, box(-32, -36, 32, 5, 2), '#3f7a2c', 1.6);
    solid(c, box(-28, -31, 24, 32, 1), glass(c, -31, 4), 2);
    for (const x of [-29, -4]) line([[x, -32], [x, 6]], '#2c5a1e', 2.6);
    solid(c, tube([[28, -6], [28, -24]], [4.4, 5]), '#2a2c30', 1.4);
    tire(c, -20, 20, 23, 0.2, 14);
    tire(c, 32, 30, 13, 0.4, 10);
  },
  '🛬': () => {
    c.rotate(0.35);
    solid(c, tube([[-42, -6], [0, 0], [40, 2]], [7, 15, 9]), paint(c, '#e6eaee', -12, 12), 5, 0.4);
    solid(c, poly([[-44, -8], [-50, -28], [-40, -28], [-28, -6]]), '#2c62a8', 2.4);
    solid(c, poly([[-8, 2], [12, 2], [-10, 30], [-20, 30]]), mat('metal', '#b8c0c8', 30), 3);
    for (let i = 0; i < 7; i++) dab(-20 + i * 7, -3 + i * 0.5, 2, 2, '#26323e', 1);
    solid(c, outline([[34, -3], [42, -1], [43, 2], [34, 1]]), '#26323e', 1);
  },
  '🚩': () => {
    solid(c, tube([[-24, 48], [-24, -46]], [5, 4]), mat('metal', '#a8b0b8', 20), 1.6, 0.4);
    const p = new Path2D('M-22 -44 C-4 -52 12 -30 40 -38 C34 -24 34 -14 42 -4 C16 4 -2 -16 -22 -6 Z');
    solid(c, p, mat('cloth', '#c0282c', 30), 6);
    ball(-24, -48, 4, '#d8a830');
  },
  '🏴‍☠️': () => {
    solid(c, tube([[-38, 48], [-38, -46]], [5, 4]), mat('wood', '#7a5230', 20), 1.6);
    solid(c, new Path2D('M-36 -42 C-14 -50 10 -32 44 -40 L44 12 C14 20 -10 2 -36 12 Z'), mat('cloth', '#1c1c20', 30), 6);
    c.save();
    c.translate(6, -14);
    c.scale(0.42, 0.42);
    P['💀']();
    c.restore();
  },
  '🎓': () => {
    solid(c, outline([[-24, -4], [24, -4], [22, 22], [0, 30], [-22, 22]]), mat('cloth', '#1c1e26', 30), 6);
    solid(c, poly([[0, -34], [48, -12], [0, 10], [-48, -12]]), mat('cloth', '#282b36', 40), 3, 0.2);
    line([[0, -12], [34, -4], [36, 22]], '#d8a830', 2.4);
    solid(c, tube([[36, 20], [36, 36]], [5, 7]), '#d8a830', 2);
  },
  // hands and feet
  '👍': () => {
    const s = '#d0986e';
    solid(c, box(-44, -2, 18, 42, 3), mat('cloth', '#3a5a8a', 24), 4);
    solid(c, outline([[-26, 0], [-10, -8], [-2, -42], [10, -44], [14, -30], [8, -8], [34, -8], [38, 36], [-10, 40], [-26, 34]]), s, 9, 0.16);
    for (let i = 0; i < 4; i++) solid(c, box(8, -9 + i * 12, 34 - i * 2.4, 12, 6), blend(s, '#ffe0c0', 0.08), 3.4, 0.14);
  },
  '✋': () => {
    const s = '#d0986e';
    solid(c, box(-16, 34, 32, 16, 3), mat('cloth', '#3a5a8a', 24), 4);
    [[-16, -34, 0.1], [-4, -44, 0.02], [9, -40, -0.04], [21, -28, -0.12]].forEach(([x, y, a]) => solid(c, tube([[x * 0.8 + a, 8], [x, y]], [12, 9]), s, 3.6, 0.16));
    solid(c, tube([[-18, 24], [-34, 4], [-40, -8]], [14, 11, 8]), s, 3.6, 0.16);
    solid(c, outline([[-20, 0], [22, 0], [22, 22], [14, 38], [-14, 38], [-22, 20]]), s, 7, 0.14);
    for (const q of [[[-16, 14], [4, 8], [18, 12]], [[-14, 24], [2, 16], [10, 34]]] as Pt[][]) line(q, 'rgba(110,50,30,0.45)', 1.3);
  },
  '🤝': () => {
    solid(c, box(-50, -16, 20, 30, 3), mat('cloth', '#2f5a8a', 24), 4);
    solid(c, box(30, -16, 20, 30, 3), mat('cloth', '#8a3a2c', 24), 4);
    solid(c, outline([[-32, -12], [-6, -16], [16, -6], [24, 8], [8, 18], [-14, 14], [-32, 10]]), '#d9a47c', 7, 0.16);
    for (let i = 0; i < 4; i++) solid(c, tube([[20 - i * 7, 0 + i], [2 - i * 6, 14 + i * 3]], [10, 8]), '#8d5a3a', 3, 0.16);
    solid(c, outline([[32, -12], [12, -16], [-2, -8], [2, 0], [18, 2], [32, 10]]), '#8d5a3a', 6, 0.16);
  },
  '🏃': () => {
    c.scale(0.9, 0.9);
    solid(c, tube([[0, 8], [-14, 22], [-34, 22]], [13, 10, 7]), mat('cloth', '#2c3a5a', 24), 3);
    solid(c, tube([[4, -22], [-14, -14], [-20, 2]], [9, 7, 6]), '#c08a62', 3);
    solid(c, tube([[4, -26], [0, 8]], [21, 17]), mat('cloth', '#c84a2a', 24), 5);
    solid(c, tube([[2, 8], [22, 16], [16, 42]], [14, 11, 7]), mat('cloth', '#35456a', 24), 3);
    solid(c, tube([[14, 43], [27, 43]], [8, 6]), '#e8e2d6', 2);
    solid(c, tube([[-34, 18], [-38, 28]], [8, 6]), '#e8e2d6', 2);
    solid(c, tube([[6, -22], [20, -10], [34, -20]], [9, 7, 6]), '#d0986e', 3);
    solid(c, oval(9, -40, 9.6, 11), '#d0986e', 4, 0.2);
    solid(c, outline([[-2, -40], [0, -52], [14, -54], [19, -46], [8, -46], [2, -36]]), mat('fur', '#3a2418', 20), 2.4);
  },
  '🚶': () => {
    c.scale(0.9, 0.9);
    solid(c, tube([[0, 6], [-8, 24], [-14, 46]], [13, 10, 7]), mat('cloth', '#2c3a5a', 24), 3);
    solid(c, tube([[0, -28], [0, 8]], [21, 17]), mat('cloth', '#4a7a5a', 24), 5);
    solid(c, tube([[0, 6], [9, 24], [11, 46]], [14, 11, 7]), mat('cloth', '#35456a', 24), 3);
    solid(c, tube([[0, -24], [8, -6], [16, 6]], [9, 7, 5]), '#d0986e', 3);
    solid(c, oval(3, -42, 9.6, 11), '#d0986e', 4, 0.2);
    solid(c, outline([[-8, -42], [-6, -54], [8, -56], [13, -48], [2, -48], [-4, -38]]), mat('fur', '#3a2418', 20), 2.4);
  },
  '👣': () => {
    for (const [x, y, s] of [[-16, 14, 1], [18, -14, -1]] as const) {
      solid(c, outline([[x - 8, y - 14], [x + 8, y - 14], [x + 7, y + 4], [x + 6, y + 22], [x - 6, y + 22], [x - 6, y + 4]]), '#8a6a4a', 5);
      for (let i = 0; i < 5; i++) solid(c, oval(x + s * (-9 + i * 4.4), y - 23 - (i < 2 ? 2 - i : 0), 4 - i * 0.35, 4.8 - i * 0.5), '#8a6a4a', 1.4);
    }
  },
  '🦶': () => solid(c, outline([[-16, -46], [6, -46], [8, -6], [40, 14], [46, 26], [36, 34], [-20, 34], [-24, 16]]), '#d0986e', 11, 0.16),
  '👀': () => {
    for (const x of [-21, 21]) {
      solid(c, oval(x, 0, 19, 24), '#f2eee6', 7, 0.3);
      eyeball(c, x + 5, 3, 9, '#5a3a1e');
    }
  },
  '💫': () => {
    c.strokeStyle = 'rgba(255,220,130,0.7)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, 6, 40, 16, -0.3, 0.4, 5.6);
    c.stroke();
    gilt(14, -14, 22, 0.2);
    gilt(-30, 16, 9, 1);
  },
  // hearts and signs
  '💗': () => heart(c, 0, 2, 40, '#dc5a86'),
  '💜': () => heart(c, 0, 2, 40, '#7a3aa8'),
  '🖤': () => heart(c, 0, 2, 40, '#26242a'),
  '♥️': () => heart(c, 0, 2, 40),
  '❓': () => sign('?', '#b83a2c'),
  '❔': () => sign('?', '#8a929a'),
  '➕': () => {
    for (const p of [box(-10, -38, 20, 76, 3), box(-38, -10, 76, 20, 3)]) solid(c, p, paint(c, '#3f9a4c', -38, 38), 4, 0.35);
  },
  '🔄': () => turnArrows('#2f7ac0'),
  '🔁': () => turnArrows('#d88a24'),
  '📤': () => {
    solid(c, new Path2D('M-42 6 L-28 6 L-20 20 L20 20 L28 6 L42 6 L42 42 L-42 42 Z'), mat('metal', '#8a939c', 40), 4, 0.24);
    solid(c, new Path2D('M0 -46 L24 -18 L10 -18 L10 12 L-10 12 L-10 -18 L-24 -18 Z'), paint(c, '#3f8ac8', -46, 12), 4, 0.35);
  },
};

/** A small gold star. */
function gilt(x: number, y: number, r: number, turn = 0) {
  const p = new Path2D();
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.44 : r;
    p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  p.closePath();
  solid(c, p, '#e0a828', r * 0.2, 0.45);
}
function sign(text: string, color: string) {
  c.font = '900 92px Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let i = 6; i >= 0; i--) {
    c.fillStyle = i ? blend(color, '#000000', 0.45) : paint(c, color, -40, 40);
    c.fillText(text, i * 0.5, 4 + i);
  }
}
function turnArrows(color: string) {
  for (const a of [0, Math.PI]) {
    c.save();
    c.rotate(a);
    const p = new Path2D();
    p.arc(0, 0, 38, Math.PI * 1.05, Math.PI * 1.78);
    p.lineTo(42, -34);
    p.lineTo(40, -2);
    p.lineTo(10, -14);
    p.lineTo(17, -20);
    p.arc(0, 0, 26, Math.PI * 1.72, Math.PI * 1.05, true);
    p.closePath();
    solid(c, p, paint(c, color, -40, 10), 4, 0.35);
    c.restore();
  }
}

function blobPts(x: number, y: number, r: number): Pt[] {
  return Array.from({ length: 7 }, (_, i) => [x + Math.cos(i * 0.9) * r * (1 + (i % 2) * 0.2), y + Math.sin(i * 0.9) * r * (1 + (i % 3) * 0.12)] as Pt);
}
function tubeLine(pts: Pt[], off: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= 40; i++) {
    const x = pts[0][0] + ((pts[pts.length - 1][0] - pts[0][0]) * i) / 40;
    const k = (i / 40) * (pts.length - 1);
    const a = pts[Math.floor(k)];
    const b = pts[Math.min(pts.length - 1, Math.floor(k) + 1)];
    const t = (1 - Math.cos((k % 1) * Math.PI)) / 2;
    out.push([x, a[1] + (b[1] - a[1]) * t + off]);
  }
  return out;
}
function bike(color: string, motor: boolean) {
  shadow(c, 0, 38, 46, 5, 0.5);
  for (const x of [-28, 28]) {
    if (motor) tire(c, x, 24, 14, 0.4);
    else {
      c.strokeStyle = '#1c1a1a';
      c.lineWidth = 3.4;
      c.beginPath();
      c.arc(x, 20, 17, 0, 6.3);
      c.stroke();
      for (let i = 0; i < 10; i++) line([[x, 20], [x + Math.cos(i * 0.63) * 16, 20 + Math.sin(i * 0.63) * 16]], 'rgba(200,206,210,0.8)', 0.7);
    }
  }
  if (motor) {
    solid(c, outline([[-34, 2], [-10, -4], [8, 6], [20, -14], [28, -10], [24, 12], [6, 24], [-22, 20]]), paint(c, color, -14, 30), 6, 0.3);
    solid(c, tube([[-34, -4], [-6, -6]], [8, 9]), mat('leather', '#231c1a', 20), 3);
  } else {
    for (const [a, b] of [[[-28, 20], [-10, -8]], [[-10, -8], [18, -8]], [[18, -8], [-2, 20]], [[-10, -8], [-2, 20]], [[-28, 20], [-2, 20]]] as [Pt, Pt][]) solid(c, tube([a, b], [4, 4]), color, 1.4, 0.5);
    solid(c, tube([[-18, -13], [-4, -13]], [6, 4]), '#231c1a', 2);
  }
  solid(c, tube([[28, 20], [18, -14], [16, -28]], [4.6, 4.6, 4]), mat('metal', '#a8b0b5', 20), 1.4, 0.4);
  solid(c, tube([[8, -28], [22, -29]], [4, 4]), '#231c1a', 1.4);
}
function chefHat() {
  for (const [x, y, r] of [[-16, -45, 13], [16, -45, 13], [0, -50, 15]] as const) solid(c, oval(x, y, r, r), mat('cloth', '#f6f3ec', 40), 5, 0.2);
  solid(c, box(-24, -44, 48, 16, 3), mat('cloth', '#efebe2', 30), 4, 0.2);
}
function spectacles() {
  c.strokeStyle = '#5a4a3a';
  c.lineWidth = 1.7;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 10, -5, 8, 6.6, 0, 0, 6.3);
    c.stroke();
    shine(s * 10 - 3, -8, 3, 1.4, -0.4, 0.6);
  }
  line([[-2, -5], [2, -5]], '#5a4a3a', 1.7);
}

// ---- using them ----

const bare = (s: string) => s.replace(/\uFE0F/g, '');
const PAINT = new Map(Object.entries(P).map(([k, f]) => [bare(k), f]));

/** Paints onto a fresh square canvas, working from -50 to 50. */
export function painting(px: number, draw: (ctx: CanvasRenderingContext2D) => void, zoom = 0.96): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const old = c;
  c = cv.getContext('2d')!;
  c.scale((px / 100) * zoom, (px / 100) * zoom);
  c.translate(50 / zoom, 50 / zoom);
  try {
    draw(c);
  } finally {
    c = old;
  }
  return cv;
}

const made = new Map<string, HTMLCanvasElement>();
export const hasIcon = (e: string) => PAINT.has(bare(e));

/** The painting for an emoji, big enough to be shown `px` screen pixels wide. */
export function iconCanvas(e: string, px = 128): HTMLCanvasElement | null {
  const f = PAINT.get(bare(e));
  if (!f) return null;
  const size = px <= 40 ? 48 : px <= 84 ? 96 : px <= 170 ? 192 : 320;
  const k = `${bare(e)}${size}`;
  let cv = made.get(k);
  if (!cv) made.set(k, (cv = painting(size, f)));
  return cv;
}

/** Draws an emoji's painting centred on (x, y); emoji without one are written as text. */
export function icon(ctx: CanvasRenderingContext2D, e: string, x: number, y: number, size: number) {
  const m = ctx.getTransform();
  const cv = iconCanvas(e, size * 1.15 * Math.hypot(m.a, m.b));
  if (cv) {
    const s = size * 1.15;
    ctx.drawImage(cv, x - s / 2, y - s / 2, s, s);
    return;
  }
  ctx.save();
  ctx.font = `${size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e, x, y);
  ctx.restore();
}

const urls = new Map<string, string>();
/** A picture address, for CSS backgrounds and <img>. */
export function urlOf(name: string, make: () => HTMLCanvasElement, photo = false): string {
  let u = urls.get(name);
  if (!u) urls.set(name, (u = photo ? make().toDataURL('image/jpeg', 0.86) : make().toDataURL()));
  return u;
}

/** A pizza from above as an <img>. */
export function pizzaImg(toppings: readonly string[], bake: number, burnt: boolean): string {
  const u = urlOf(`pizza${[...toppings].join()}|${bake}|${burnt}`, () => painting(256, () => wheel([...toppings], bake, burnt), 1));
  return `<img src="${u}" alt="" draggable="false">`;
}

/** Surfaces for a page's CSS: use them as var(--m-name). */
export function surfaces(want: Record<string, [Material, string?]>) {
  for (const [name, [kind, color]] of Object.entries(want)) {
    const u = urlOf(`surface${kind}${color}`, () => (color ? tinted(kind, color) : tile(kind)), true);
    document.documentElement.style.setProperty(`--m-${name}`, `url(${u})`);
  }
}

let sheet: HTMLStyleElement | null = null;
const classes = new Map<string, string>();
function classOf(e: string): string {
  const k = bare(e);
  let name = classes.get(k);
  if (!name) {
    name = `ri${classes.size}`;
    classes.set(k, name);
    sheet!.append(`.${name}{background-image:url(${iconCanvas(k, 170)!.toDataURL()})}`);
  }
  return name;
}

let found: RegExp | null = null;
/** Matches every emoji that has a painting, longest first. */
function finder(): RegExp {
  if (found) return found;
  const names = [...PAINT.keys()].sort((a, b) => b.length - a.length);
  found = new RegExp(`(?:${names.map((n) => n.replace(/\u200d/g, '\uFE0F?\u200d')).join('|')})\uFE0F?(?!\u200d)`, 'gu');
  return found;
}

/** Splits text into plain words and paintings, once for each different line. */
const lines = new Map<string, { s: string; pic: boolean }[] | null>();
function split(text: string) {
  let parts = lines.get(text);
  if (parts !== undefined) return parts;
  const list: { s: string; pic: boolean }[] = [];
  const find = finder();
  find.lastIndex = 0;
  let from = 0;
  for (let m = find.exec(text); m; m = find.exec(text)) {
    if (m.index > from) list.push({ s: text.slice(from, m.index), pic: false });
    list.push({ s: m[0], pic: true });
    from = m.index + m[0].length;
  }
  if (from < text.length) list.push({ s: text.slice(from), pic: false });
  parts = list.some((l) => l.pic) ? list : null;
  if (lines.size > 400) lines.clear();
  lines.set(text, parts);
  return parts;
}

/** fillText (or strokeText) for a line that may hold emoji: the words as usual, the emoji as paintings. */
export function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max?: number, how: 'fill' | 'stroke' = 'fill') {
  const plain = (s: string, at: number) => {
    if (how === 'stroke') ctx.strokeText(s, at, y, max);
    else ctx.fillText(s, at, y, max);
  };
  const parts = /[^\u0000-\u2190]/.test(text) ? split(text) : null;
  if (!parts) return plain(text, x);
  const size = parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? '16');
  const wide = parts.map((p) => (p.pic ? size * 1.2 : ctx.measureText(p.s).width));
  const all = wide.reduce((a, b) => a + b, 0);
  const align = ctx.textAlign, base = ctx.textBaseline;
  let at = align === 'center' ? x - all / 2 : align === 'right' || align === 'end' ? x - all : x;
  const mid = y + (base === 'middle' ? 0 : base === 'top' || base === 'hanging' ? size * 0.5 : base === 'bottom' ? -size * 0.5 : -size * 0.34);
  ctx.textAlign = 'left';
  parts.forEach((p, i) => {
    if (!p.pic) plain(p.s, at);
    else if (how === 'fill') icon(ctx, p.s, at + wide[i] / 2, mid, size);
    at += wide[i];
  });
  ctx.textAlign = align;
}

/** Swaps every emoji on the page that has a painting, now and whenever the page changes. */
export function realize(root: HTMLElement = document.body) {
  if (!sheet) {
    sheet = document.createElement('style');
    // the emoji itself stays in the page, unseen, so the text still reads the same
    sheet.append('r-i{display:inline-block;width:1.28em;height:1.28em;vertical-align:-0.32em;margin:-0.06em 0;background:center/contain no-repeat;line-height:0;overflow:hidden}r-t{font-size:0;opacity:0}');
    document.head.append(sheet);
  }
  const find = finder();
  const swap = (t: Text) => {
    const s = t.data;
    const p = t.parentElement;
    if (!s || !p || p.tagName === 'R-T' || p.closest('script,style,textarea,title,option,svg')) return;
    find.lastIndex = 0;
    let m = find.exec(s);
    if (!m) return;
    const w = document.createElement('r-w');
    let from = 0;
    while (m) {
      if (m.index > from) w.append(s.slice(from, m.index));
      const i = document.createElement('r-i');
      i.className = classOf(m[0]);
      const h = document.createElement('r-t');
      h.textContent = m[0];
      i.append(h);
      w.append(i);
      from = m.index + m[0].length;
      m = find.exec(s);
    }
    if (from < s.length) w.append(s.slice(from));
    t.replaceWith(w);
  };
  const walk = (n: Node) => {
    if (n.nodeType === 3) return swap(n as Text);
    if (n.nodeType !== 1 || (n as Element).tagName === 'R-W') return;
    const it = document.createTreeWalker(n, 4);
    const all: Text[] = [];
    while (it.nextNode()) all.push(it.currentNode as Text);
    all.forEach(swap);
  };
  walk(root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') walk(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}


// Tim's page: "Cookies Cookies should be WAY more realistic." Every cookie is now a baked-looking chocolate chunk
// cookie: a lumpy golden edge that browns toward the rim, dough speckles, cracks, sugar glints and glossy melted
// chocolate chunks. Each one is painted once into an offscreen canvas and then just stamped, so it stays fast.

type C = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A closed, smooth, lumpy loop around (cx, cy). */
function lumpyPath(c: C | Path2D, cx: number, cy: number, r: number, rnd: () => number, bump = 1, n = 72) {
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  const am = [0.03, 0.022, 0.014, 0.01].map((a) => a * bump * (0.6 + rnd() * 0.8));
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + am[0] * Math.sin(2 * a + ph[0]) + am[1] * Math.sin(3 * a + ph[1]) + am[2] * Math.sin(7 * a + ph[2]) + am[3] * Math.sin(13 * a + ph[3]);
    pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
  }
  c.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  c.closePath();
}

/** An irregular chunk (a broken piece of chocolate) as a list of points. */
function chunkPts(cx: number, cy: number, r: number, rnd: () => number) {
  const n = 5 + Math.floor(rnd() * 3);
  const rot = rnd() * 6.28;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const rr = r * (0.7 + rnd() * 0.45);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * (0.75 + rnd() * 0.3)]);
  }
  return pts;
}

function roundedPoly(c: C, pts: [number, number][]) {
  const n = pts.length;
  c.beginPath();
  c.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  c.closePath();
}

function paintCookie(size: number, seed: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  const m = size / 2;
  const R = size * 0.46;
  const rnd = rng(seed);
  const outline = new Path2D();
  lumpyPath(outline, m, m, R, rnd, 0.6);

  // Soft contact shadow just outside the edge.
  c.save();
  c.shadowColor = 'rgba(40,20,5,.45)';
  c.shadowBlur = size * 0.03;
  c.shadowOffsetY = size * 0.012;
  c.fillStyle = '#9a5a24';
  c.fill(outline);
  c.restore();

  c.save();
  c.clip(outline);
  // Base dough: pale golden middle, browned caramel rim.
  const base = c.createRadialGradient(m - R * 0.12, m - R * 0.15, R * 0.05, m, m, R * 1.02);
  base.addColorStop(0, '#e9b871');
  base.addColorStop(0.45, '#dca25a');
  base.addColorStop(0.78, '#c7843e');
  base.addColorStop(0.93, '#a9662b');
  base.addColorStop(1, '#7f461b');
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  // Uneven browning blotches, more of them near the rim.
  for (let i = 0; i < 70; i++) {
    const a = rnd() * 6.28;
    const d = Math.sqrt(rnd()) * R;
    const x = m + Math.cos(a) * d;
    const y = m + Math.sin(a) * d;
    const rr = R * (0.05 + rnd() * 0.18);
    const dark = rnd() < 0.35 + (d / R) * 0.4;
    const g = c.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, dark ? 'rgba(120,62,20,.22)' : 'rgba(250,215,150,.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  // Lumpy dough surface: little raised bumps lit from the top left.
  for (let i = 0; i < 220; i++) {
    const a = rnd() * 6.28;
    const d = Math.sqrt(rnd()) * R * 0.97;
    const x = m + Math.cos(a) * d;
    const y = m + Math.sin(a) * d;
    const rr = R * (0.015 + rnd() * 0.05);
    const g = c.createRadialGradient(x - rr * 0.35, y - rr * 0.35, 0, x, y, rr);
    g.addColorStop(0, 'rgba(255,230,175,.32)');
    g.addColorStop(0.6, 'rgba(200,130,60,.05)');
    g.addColorStop(1, 'rgba(90,45,15,.18)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, rr, 0, 6.28);
    c.fill();
  }
  // Fine speckles (flour, brown sugar).
  for (let i = 0; i < size * 9; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const s = size * (0.002 + rnd() * 0.004);
    c.fillStyle = rnd() < 0.5 ? `rgba(90,45,12,${0.1 + rnd() * 0.25})` : `rgba(255,236,190,${0.1 + rnd() * 0.25})`;
    c.fillRect(x, y, s, s);
  }
  // Cracks where the dough split while baking.
  const nc = 6 + Math.floor(rnd() * 5);
  for (let i = 0; i < nc; i++) {
    const a = rnd() * 6.28;
    const d = R * (0.2 + rnd() * 0.65);
    let x = m + Math.cos(a) * d;
    let y = m + Math.sin(a) * d;
    let dir = rnd() * 6.28;
    const steps = 4 + Math.floor(rnd() * 6);
    const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < steps; k++) {
      dir += (rnd() - 0.5) * 1.2;
      const len = R * (0.04 + rnd() * 0.06);
      x += Math.cos(dir) * len;
      y += Math.sin(dir) * len;
      pts.push([x, y]);
    }
    const w = size * (0.004 + rnd() * 0.006);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const stroke = (dx: number, dy: number, col: string, lw: number) => {
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.beginPath();
      pts.forEach(([px, py], j) => (j ? c.lineTo(px + dx, py + dy) : c.moveTo(px + dx, py + dy)));
      c.stroke();
    };
    stroke(w * 0.6, w * 0.6, 'rgba(255,225,165,.35)', w * 1.4); // lit lip
    stroke(0, 0, 'rgba(85,42,12,.55)', w); // the dark gap
  }
  // Chocolate chunks: a shadow, the chunk, its shading and a glossy highlight.
  const nk = 15 + Math.floor(rnd() * 5);
  const placed: [number, number, number][] = [];
  for (let i = 0; i < nk * 4 && placed.length < nk; i++) {
    const a = rnd() * 6.28;
    const d = Math.sqrt(rnd()) * R * 0.82;
    const x = m + Math.cos(a) * d;
    const y = m + Math.sin(a) * d;
    const r = R * (0.055 + rnd() * 0.075);
    if (placed.some(([px, py, pr]) => Math.hypot(px - x, py - y) < (pr + r) * 0.9)) continue;
    placed.push([x, y, r]);
  }
  for (const [x, y, r] of placed) {
    const pts = chunkPts(x, y, r, rnd);
    // Sunk into the dough: a darker ring of toasted dough around it.
    c.save();
    c.translate(r * 0.12, r * 0.18);
    roundedPoly(c, pts.map(([px, py]) => [x + (px - x) * 1.22, y + (py - y) * 1.22]));
    c.fillStyle = 'rgba(80,38,10,.35)';
    c.fill();
    c.restore();
    roundedPoly(c, pts);
    const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
    g.addColorStop(0, '#5a3218');
    g.addColorStop(0.45, '#3a1d0c');
    g.addColorStop(1, '#1e0d05');
    c.fillStyle = g;
    c.fill();
    // Melted, glossy top.
    const hl = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.35, y - r * 0.4, r * 0.75);
    hl.addColorStop(0, 'rgba(255,235,215,.55)');
    hl.addColorStop(0.35, 'rgba(160,100,70,.25)');
    hl.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = hl;
    c.fill();
    // A crisp little shine.
    c.fillStyle = 'rgba(255,250,240,.6)';
    c.beginPath();
    c.ellipse(x - r * 0.38, y - r * 0.42, r * 0.16, r * 0.08, -0.6, 0, 6.28);
    c.fill();
    // Tiny smear of melted chocolate.
    if (rnd() < 0.4) {
      c.strokeStyle = 'rgba(50,24,8,.55)';
      c.lineWidth = r * 0.25;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y);
      const sa = rnd() * 6.28;
      c.lineTo(x + Math.cos(sa) * r * 1.3, y + Math.sin(sa) * r * 1.3);
      c.stroke();
    }
  }
  // Sugar glints.
  for (let i = 0; i < 90; i++) {
    const a = rnd() * 6.28;
    const d = Math.sqrt(rnd()) * R * 0.95;
    c.fillStyle = `rgba(255,255,245,${0.3 + rnd() * 0.5})`;
    const s = size * (0.002 + rnd() * 0.003);
    c.fillRect(m + Math.cos(a) * d, m + Math.sin(a) * d, s, s);
  }
  // Dome shading: light from the top left, darker toward the rim so it looks thick and round.
  const dome = c.createRadialGradient(m - R * 0.3, m - R * 0.35, R * 0.1, m, m, R * 1.05);
  dome.addColorStop(0, 'rgba(255,240,205,.22)');
  dome.addColorStop(0.55, 'rgba(255,240,205,0)');
  dome.addColorStop(0.85, 'rgba(70,35,10,.12)');
  dome.addColorStop(1, 'rgba(50,22,5,.5)');
  c.fillStyle = dome;
  c.fillRect(0, 0, size, size);
  c.restore();
  // A thin crisp edge.
  c.strokeStyle = 'rgba(95,50,18,.55)';
  c.lineWidth = size * 0.006;
  c.stroke(outline);
  return cv;
}

/** A broken crumb: an irregular piece cut from a cookie texture. */
function paintCrumb(size: number, seed: number, from: HTMLCanvasElement): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d')!;
  const rnd = rng(seed);
  const pts = chunkPts(size / 2, size / 2, size * 0.4, rnd);
  c.save();
  c.shadowColor = 'rgba(40,20,5,.4)';
  c.shadowBlur = size * 0.06;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = '#b8783a';
  c.fill();
  c.restore();
  c.save();
  c.clip();
  const span = from.width * (0.18 + rnd() * 0.1);
  const sx = from.width * (0.15 + rnd() * 0.5);
  const sy = from.height * (0.15 + rnd() * 0.5);
  c.drawImage(from, sx, sy, span, span, 0, 0, size, size);
  c.restore();
  return cv;
}

const BIG = 512;
const SMALL = 128;
let big: HTMLCanvasElement[] | null = null;
let small: HTMLCanvasElement[] | null = null;
let crumbs: HTMLCanvasElement[] | null = null;
const SEEDS = [7919, 104729, 1299709, 15485863];

function ensure() {
  if (big) return;
  big = SEEDS.map((s) => paintCookie(BIG, s));
  small = SEEDS.map((s) => paintCookie(SMALL, s));
  crumbs = [0, 1, 2, 3, 4, 5].map((i) => paintCrumb(48, 31 + i * 977, big![i % big!.length]));
}

/** Stamps a realistic cookie of radius r centred on (x, y). `flat` squashes it (lying on a floor). */
export function realCookie(c: C, x: number, y: number, r: number, flat = 1, rot = 0, variant = 0) {
  ensure();
  const set = r > 40 ? big! : small!;
  const img = set[Math.abs(variant) % set.length];
  const d = (r * 2) / 0.92; // the painted cookie fills 92% of its square
  c.save();
  c.translate(x, y);
  c.scale(1, flat);
  if (flat < 0.8) {
    // Lying down: show its thickness as a baked side edge.
    c.fillStyle = '#8a4e20';
    c.beginPath();
    c.ellipse(0, r * 0.22, r * 0.97, r * 0.97, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.rotate(rot);
  const q = c.imageSmoothingQuality;
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, -d / 2, -d / 2, d, d);
  c.imageSmoothingQuality = q;
  c.restore();
}

/** A broken crumb of cookie, about r across. */
export function realCrumb(c: C, x: number, y: number, r: number, rot = 0, variant = 0) {
  ensure();
  const img = crumbs![Math.abs(variant) % crumbs!.length];
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.drawImage(img, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
  c.restore();
}

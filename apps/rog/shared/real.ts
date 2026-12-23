// The realistic look shared by the ROG games: lit materials, skies, soft light and shadow, all for a
// plain 2D canvas. Textures are made in code once, on first use, and tile without seams.

type Ctx = CanvasRenderingContext2D;
const N = 256;

/** Smooth noise that repeats every `cells` cells across the texture. */
function layer(cells: number, seed: number, out: Float32Array, amp: number, stretchX = 1) {
  const cx = Math.max(1, Math.round(cells * stretchX));
  const g = new Float32Array(cx * cells);
  let s = (seed * 7919 + 13) % 2147483647;
  for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < N; y++) {
    const fy = (y / N) * cells;
    const y0 = Math.floor(fy);
    const v = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
    const r0 = y0 * cx;
    const r1 = ((y0 + 1) % cells) * cx;
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * cx;
      const x0 = Math.floor(fx);
      const u = (fx - x0) ** 2 * (3 - 2 * (fx - x0));
      const x1 = (x0 + 1) % cx;
      const a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * u;
      const b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * u;
      out[y * N + x] += (a + (b - a) * v) * amp;
    }
  }
}
function fbm(cells: number, octaves: number, seed: number, stretchX = 1): Float32Array {
  const out = new Float32Array(N * N);
  let amp = 0.5;
  for (let o = 0; o < octaves && cells <= N; o++, cells *= 2, amp /= 2) layer(cells, seed + o * 31, out, amp, stretchX);
  return out;
}

export type Material =
  | 'grass' | 'dirt' | 'sand' | 'snow' | 'rock' | 'stone' | 'wood' | 'bark' | 'metal' | 'asphalt'
  | 'concrete' | 'moon' | 'leaves' | 'brick' | 'cloth' | 'ice' | 'mud' | 'lava' | 'leather' | 'fur';

type RGB = [number, number, number];
/** Dark and light ends of each material, how bumpy it is, and how shiny. */
const LOOK: Record<Material, { lo: RGB; hi: RGB; bump: number; gloss: number }> = {
  grass: { lo: [34, 52, 18], hi: [112, 134, 58], bump: 5, gloss: 0 },
  leaves: { lo: [18, 34, 12], hi: [84, 116, 44], bump: 7, gloss: 0.12 },
  dirt: { lo: [58, 40, 26], hi: [132, 100, 70], bump: 5, gloss: 0 },
  mud: { lo: [38, 26, 17], hi: [92, 68, 46], bump: 4, gloss: 0.5 },
  sand: { lo: [178, 146, 100], hi: [226, 200, 154], bump: 2.4, gloss: 0 },
  snow: { lo: [196, 210, 228], hi: [250, 252, 255], bump: 1.8, gloss: 0.1 },
  ice: { lo: [142, 182, 208], hi: [222, 240, 250], bump: 1.4, gloss: 0.6 },
  rock: { lo: [62, 60, 58], hi: [152, 146, 138], bump: 7, gloss: 0.05 },
  stone: { lo: [92, 88, 82], hi: [168, 160, 148], bump: 5, gloss: 0.05 },
  brick: { lo: [104, 48, 34], hi: [168, 92, 68], bump: 4, gloss: 0 },
  wood: { lo: [92, 60, 34], hi: [168, 120, 76], bump: 2.4, gloss: 0.08 },
  bark: { lo: [44, 33, 25], hi: [112, 90, 70], bump: 8, gloss: 0 },
  metal: { lo: [104, 108, 114], hi: [176, 180, 186], bump: 1.4, gloss: 0.6 },
  asphalt: { lo: [46, 47, 50], hi: [92, 93, 96], bump: 3, gloss: 0.05 },
  concrete: { lo: [124, 122, 118], hi: [172, 169, 163], bump: 2, gloss: 0 },
  moon: { lo: [84, 84, 88], hi: [164, 163, 162], bump: 6, gloss: 0 },
  leather: { lo: [130, 130, 130], hi: [215, 215, 215], bump: 1.5, gloss: 0.12 },
  fur: { lo: [105, 105, 105], hi: [225, 225, 225], bump: 1.4, gloss: 0 },
  cloth: { lo: [150, 150, 150], hi: [226, 226, 226], bump: 1.6, gloss: 0 },
  lava: { lo: [30, 14, 10], hi: [84, 44, 32], bump: 6, gloss: 0.1 },
};

const tiles = new Map<string, HTMLCanvasElement>();

/** A seamless 256 px tile of a material, already lit from the top left. */
export function tile(kind: Material): HTMLCanvasElement {
  const old = tiles.get(kind);
  if (old) return old;
  const L = LOOK[kind];
  const seed = kind.length * 5 + kind.charCodeAt(0);
  const big = fbm(3, 7, seed);
  const fine = fbm(48, 3, seed + 7);
  const grain = kind === 'wood' ? fbm(4, 5, 3, 12) : kind === 'bark' ? fbm(6, 5, 9, 5) : kind === 'grass' || kind === 'leaves' ? fbm(16, 4, 5, 3) : kind === 'metal' ? fbm(1, 6, 4, 40) : null;
  const h = new Float32Array(N * N);
  const tone = new Float32Array(N * N);
  const craters: [number, number, number][] = [];
  if (kind === 'moon') for (let i = 0; i < 16; i++) craters.push([(i * 97) % N, (i * 61 + i * i * 13) % N, 6 + ((i * 23) % 22)]);
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const y = (i / N) | 0;
    const b = big[i];
    const f = fine[i];
    let hh = b * 1.6 + f * 0.5;
    let t = 0.1 + b * 0.6 + f * 0.35;
    if (grain) {
      hh = grain[i] * 1.2 + b * 0.5;
      t = grain[i] * 0.75 + b * 0.35 - 0.02;
      if (kind === 'metal') hh = grain[i] * 0.3 + b * 0.6;
    }
    if (kind === 'stone' || kind === 'brick') {
      const rows = kind === 'brick' ? 8 : 4;
      const cols = kind === 'brick' ? 4 : 2;
      const rh = N / rows;
      const cw = N / cols;
      const row = (y / rh) | 0;
      const wob = (f - 0.44) * (kind === 'brick' ? 3 : 7);
      const px = (x + (row % 2) * (cw / 2) + N) % cw;
      const edge = Math.min(px, cw - px, y % rh, rh - (y % rh)) + wob;
      const seam = Math.max(0, Math.min(1, (edge - 1) / (kind === 'brick' ? 3 : 7)));
      const col = (((x + (row % 2) * (cw / 2)) / cw) | 0) % cols;
      hh = seam * 1.6 + f * 0.6 + b * 0.5;
      t = (t + (((row * 7 + col * 13) % 5) - 2) * 0.06) * (0.35 + 0.65 * seam);
    } else if (kind === 'sand' || kind === 'snow') {
      hh = b * 1.4 + f * (kind === 'sand' ? 0.8 : 0.35);
      t = 0.25 + b * 0.7 + (f - 0.4) * 0.35;
    } else if (kind === 'asphalt') {
      hh = f * 1.5 + b * 0.3;
      t = f * 0.9 + b * 0.25 - 0.05;
    } else if (kind === 'leather') {
      // pebbly scales
      const row = (y / 16) | 0;
      const px = ((x + (row % 2) * 8 + (f - 0.4) * 9 + N) % 16) - 8;
      const py = (y % 16) - 8 + (b - 0.5) * 8;
      const d = Math.min(1, Math.hypot(px, py) / 9);
      hh = (1 - d * d) * 2.4 + b;
      t = 0.95 - d * 0.6 + (b - 0.5) * 0.7;
    } else if (kind === 'fur') {
      const w = Math.sin(((x + b * 60) / N) * Math.PI * 64 + Math.sin((y / N) * Math.PI * 12) * 2.4 + f * 7);
      hh = w * 0.5 + b;
      t = 0.45 + w * 0.22 + (b - 0.5) * 0.8;
    } else if (kind === 'cloth') {
      const w = Math.sin((x / N) * Math.PI * 128) * Math.sin((y / N) * Math.PI * 128);
      hh = w * 0.25 + b;
      t = 0.4 + b * 0.5 + w * 0.08;
    } else if (kind === 'moon') {
      for (const [cx, cy, r] of craters) {
        let dx = Math.abs(x - cx);
        let dy = Math.abs(y - cy);
        dx = Math.min(dx, N - dx);
        dy = Math.min(dy, N - dy);
        const d = Math.hypot(dx, dy) / r;
        if (d < 1.4) hh += d < 1 ? (d * d - 0.6) * 0.05 * r : (1.4 - d) * 0.05 * r;
      }
    } else if (kind === 'rock' || kind === 'lava' || kind === 'ice') {
      const crack = Math.abs(b - 0.5) < 0.012 ? 1 : 0;
      hh -= crack * 0.5;
      t -= crack * 0.22;
    }
    h[i] = hh;
    tone[i] = t;
  }
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const d = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const y = (i / N) | 0;
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
    const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const nx = -dx * L.bump;
    const ny = -dy * L.bump;
    const l = Math.hypot(nx, ny, 1);
    // a sun up and to the left
    const lit = Math.max(0, (nx * -0.5 + ny * -0.62 + 0.6) / l);
    const shade = 0.45 + lit * 0.92;
    const spec = L.gloss * lit ** 14 * 130;
    const t = Math.max(0, Math.min(1, tone[i]));
    for (let k = 0; k < 3; k++) d.data[i * 4 + k] = (L.lo[k] + (L.hi[k] - L.lo[k]) * t) * shade + spec;
    d.data[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  tiles.set(kind, c);
  return c;
}

let probe: Ctx | null = null;
/** Any CSS color as numbers. */
const rgb = (c: string): RGB => {
  if (c.length !== 7 || c[0] !== '#') {
    probe ??= document.createElement('canvas').getContext('2d')!;
    probe.fillStyle = '#888888';
    probe.fillStyle = c;
    c = probe.fillStyle as string;
    if (c[0] !== '#') return (c.match(/[\d.]+/g) ?? ['136', '136', '136']).slice(0, 3).map(Number) as RGB;
  }
  return [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) as RGB;
};
/** Blends two #rrggbb colors; t = 0 is all `a`. */
export function blend(a: string, b: string, t: number): string {
  const p = rgb(a);
  const q = rgb(b);
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** A material tinted to a color (for painted wood, team cloth, colored metal). */
export function tinted(kind: Material, color: string): HTMLCanvasElement {
  const key = `${kind}|${color}`;
  const old = tiles.get(key);
  if (old) return old;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const d = tile(kind).getContext('2d')!.getImageData(0, 0, N, N);
  const [r, gg, b] = rgb(color);
  for (let i = 0; i < d.data.length; i += 4) {
    const l = Math.min(255, (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) * 1.35) / 255;
    d.data[i] = r * l;
    d.data[i + 1] = gg * l;
    d.data[i + 2] = b * l;
  }
  g.putImageData(d, 0, 0);
  // colors that keep changing must not fill up the phone's memory
  if (tiles.size > 150) for (const k of [...tiles.keys()].slice(0, 90)) if (k.includes('|')) tiles.delete(k);
  tiles.set(key, c);
  return c;
}

const patterns = new WeakMap<Ctx, Map<string, CanvasPattern>>();
/**
 * A fill style of a material. (ox, oy) is where the texture is pinned on screen, so it scrolls with the
 * world; `size` is how many screen pixels one tile covers.
 */
export function fillOf(ctx: Ctx, kind: Material, ox: number, oy: number, size: number, color?: string): CanvasPattern {
  let m = patterns.get(ctx);
  if (!m) patterns.set(ctx, (m = new Map()));
  const key = color ? `${kind}|${color}` : kind;
  let p = m.get(key);
  if (!p && m.size > 150) m.clear();
  if (!p) m.set(key, (p = ctx.createPattern(color ? tinted(kind, color) : tile(kind), 'repeat')!));
  const k = size / N;
  p.setTransform(new DOMMatrix([k, 0, 0, k, ox % size, oy % size]));
  return p;
}

// ---- light and shadow ----

const blobs = new Map<string, HTMLCanvasElement>();
/** A soft round blob of one color, for shadows, glows, smoke and dust. */
export function blob(color: string): HTMLCanvasElement {
  let c = blobs.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) r.addColorStop(i / 8, `rgba(0,0,0,${(1 - i / 8) ** 1.7})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, 64, 64);
  if (blobs.size > 80) blobs.clear();
  blobs.set(color, c);
  return c;
}
/** The soft shadow something casts on the ground. */
export function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, dark = 0.5) {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * dark;
  ctx.drawImage(blob('#0a0806'), x - rx * 1.25, y - ry * 1.25, rx * 2.5, ry * 2.5);
  ctx.globalAlpha = a;
}
/** Light that adds up: fire, lamps, lasers. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, power = 0.8) {
  const a = ctx.globalAlpha;
  const op = ctx.globalCompositeOperation;
  ctx.globalAlpha = a * power;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(blob(color), x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = a;
}
/** Smoke, dust, mist: a soft puff. */
export function puff(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  ctx.drawImage(blob(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = a;
}

let lens: HTMLCanvasElement | null = null;
let lensKey = '';
/** The camera's finish, drawn over the world and under the HUD: darker corners, sunlight from one side, film grain. */
export function finish(ctx: Ctx, w: number, h: number, sun = 'rgba(255,214,150,0.16)', dark = 0.42) {
  const key = `${Math.round(w)}x${Math.round(h)}${sun}${dark}`;
  if (!lens || lensKey !== key) {
    lensKey = key;
    lens = document.createElement('canvas');
    lens.width = Math.max(1, w >> 1);
    lens.height = Math.max(1, h >> 1);
    const g = lens.getContext('2d')!;
    const W = lens.width;
    const H = lens.height;
    const l = g.createLinearGradient(0, 0, W * 0.7, H);
    l.addColorStop(0, sun);
    l.addColorStop(0.6, 'rgba(0,0,0,0)');
    g.fillStyle = l;
    g.fillRect(0, 0, W, H);
    const v = g.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.hypot(W, H) * 0.56);
    v.addColorStop(0, 'rgba(6,8,14,0)');
    v.addColorStop(1, `rgba(6,8,14,${dark})`);
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
  }
  ctx.drawImage(lens, 0, 0, w, h);
}

/** Rounds off a flat disc: sun on the upper left, shade on the lower right. Draw the disc first. */
export function sphere(ctx: Ctx, x: number, y: number, r: number, gloss = 0.6) {
  const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.05, x, y, r * 1.04);
  g.addColorStop(0, `rgba(255,250,235,${gloss})`);
  g.addColorStop(0.35, 'rgba(255,240,210,0.06)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
/** The same for a box face: lit top left, shaded bottom right. */
export function bevel(ctx: Ctx, x: number, y: number, w: number, h: number, light = 0.3, dark = 0.45) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, `rgba(255,236,200,${light})`);
  g.addColorStop(0.35, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(8,5,3,${dark})`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

// ---- things found in many of the games, painted once and reused ----

function rand(seed: number) {
  let s = (seed * 48271 + 11) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const props = new Map<string, HTMLCanvasElement>();
function prop(key: string, w: number, h: number, paint: (g: Ctx, r: () => number) => void, seed: number) {
  let c = props.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d')!, rand(seed + 3));
    props.set(key, c);
  }
  return c;
}

/** Heaps of leaves in a round crown: dark underneath, sunlit on the upper left. */
function leaves(g: Ctx, r: () => number, cx: number, cy: number, R: number, hue: number, n: number, size: number) {
  for (let i = 0; i < n; i++) {
    const k = i / n; // later leaves sit higher and catch more sun
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * R * (1 - k * 0.35);
    const x = cx + Math.cos(a) * d - k * R * 0.16;
    const y = cy + Math.sin(a) * d - k * R * 0.2;
    const sun = Math.max(0, -(Math.cos(a) * 0.6 + Math.sin(a) * 0.75) * (d / R));
    const l = 9 + k * 20 + sun * 20 * k + r() * 7;
    g.fillStyle = `hsl(${hue + (r() - 0.5) * 22 - k * 6}, ${34 + r() * 18}%, ${l}%)`;
    g.save();
    g.translate(x, y);
    g.rotate(r() * Math.PI);
    g.beginPath();
    g.ellipse(0, 0, size * (0.6 + r() * 0.8), size * (0.25 + r() * 0.3), 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}
/** A leafy tree seen from above, with its shadow. (x, y) is the middle of the crown. */
export function crown(ctx: Ctx, x: number, y: number, r: number, seed = 0, hue = 96) {
  const v = Math.abs(Math.floor(seed)) % 4;
  const c = prop(`crown${v}|${hue}`, 256, 256, (g, rnd) => {
    const lobes = 7;
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + rnd();
      leaves(g, rnd, 128 + Math.cos(a) * 52, 128 + Math.sin(a) * 52, 56, hue, 260, 8);
    }
    leaves(g, rnd, 122, 120, 66, hue, 620, 8);
  }, v * 91);
  shadow(ctx, x + r * 0.35, y + r * 0.45, r * 1.15, r, 0.75);
  ctx.drawImage(c, x - r * 1.16, y - r * 1.16, r * 2.32, r * 2.32);
}
/** A tree seen from the side, `h` tall, standing on (x, y). `kind` picks its shape. */
export function tree(ctx: Ctx, x: number, y: number, h: number, seed = 0, kind: 'broad' | 'pine' | 'snowpine' | 'palm' = 'broad', haze = 0, hazeColor = '#b9c4b0') {
  const v = Math.abs(Math.floor(seed)) % 4;
  const step = Math.round(haze * 10) / 10;
  const c = prop(`tree${kind}${v}|${step}${hazeColor}`, 320, 400, (g, r) => {
    g.lineCap = 'round';
    const limb = (x0: number, y0: number, x1: number, y1: number, w: number) => {
      g.strokeStyle = fillOf(g, 'bark', x0, y0, 90);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 + (r() - 0.5) * 14, (y0 + y1) / 2, x1, y1);
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = w * 0.4;
      g.translate(w * 0.28, 0);
      g.stroke();
      g.translate(-w * 0.28, 0);
    };
    if (kind === 'broad') {
      limb(160, 398, 158 + (r() - 0.5) * 20, 190, 26);
      for (let i = 0; i < 6; i++) limb(159, 270 - i * 14, 70 + i * 36, 130 + r() * 50, 9);
      for (let i = 0; i < 9; i++) leaves(g, r, 160 + (r() - 0.5) * 190, 120 + (r() - 0.5) * 120, 62, 94, 300, 7);
      leaves(g, r, 150, 95, 84, 92, 900, 7);
    } else if (kind === 'pine' || kind === 'snowpine') {
      limb(160, 398, 160, 30, 15);
      for (let i = 0; i < 1900; i++) {
        const k = i / 1900;
        const yy = 370 - k * 358;
        const tier = 0.72 + 0.28 * (1 - ((k * 9) % 1));
        const wide = (1 - k) * 118 * tier + 4;
        const side = r() * 2 - 1;
        const px = 160 + side * wide;
        g.strokeStyle = `hsl(${128 + r() * 24}, ${22 + r() * 14}%, ${9 + k * 7 + (side < 0 ? -side * 12 : 0) + r() * 8}%)`;
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(px - side * 12, yy - 9);
        g.lineTo(px + side * 7, yy + 6 + r() * 7);
        g.stroke();
        // snow lies along the top of each layer of branches
        if (kind === 'snowpine' && (k * 9) % 1 < 0.55 && r() < 0.5) puff(g, px, yy - 5, 5 + r() * 6, side < 0.2 ? '#fdfbf6' : '#b4c6de', 0.85);
      }
    } else {
      limb(160, 398, 186 - v * 14, 96, 17);
      const tx = 186 - v * 14;
      for (let i = 0; i < 13; i++) {
        const a = Math.PI + (i / 12) * Math.PI;
        const len = 105 + r() * 30;
        for (let k = 0; k < 46; k++) {
          const u = k / 46;
          const px = tx + Math.cos(a) * len * u;
          const py = 94 + Math.sin(a) * len * u * 0.75 + u * u * 92;
          g.strokeStyle = `hsl(${88 + r() * 16}, ${36 + r() * 14}%, ${15 + (1 - Math.abs(i - 5) / 9) * 13 + r() * 8}%)`;
          g.lineWidth = 2.4;
          for (const s of [-1, 1]) {
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(px + Math.cos(a) * 9 + s * 4, py + 17 * (1 - u * 0.6) + s * 4);
            g.stroke();
          }
        }
      }
    }
    if (step) {
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = step;
      g.fillStyle = hazeColor;
      g.fillRect(0, 0, 320, 400);
    }
  }, v * 57 + kind.length);
  ctx.drawImage(c, x - h * 0.4, y - h * 0.99, h * 0.8, h);
}
/** A boulder. (x, y) is its middle; rx and ry its half size. */
export function boulder(ctx: Ctx, x: number, y: number, rx: number, ry: number, seed = 0, kind: Material = 'rock') {
  const v = Math.abs(Math.floor(seed)) % 5;
  const c = prop(`boulder${v}|${kind}`, 160, 160, (g, r) => {
    const p = new Path2D();
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const d = 62 + r() * 14;
      p.lineTo(80 + Math.cos(a) * d, 80 + Math.sin(a) * d);
    }
    p.closePath();
    g.lineJoin = 'round';
    g.save();
    g.clip(p);
    g.fillStyle = fillOf(g, kind, v * 40, v * 70, 170);
    g.fillRect(0, 0, 160, 160);
    // a few flat faces
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.28;
      g.fillStyle = Math.cos(a + 2.3) > 0 ? 'rgba(255,236,206,0.16)' : 'rgba(0,0,0,0.2)';
      g.beginPath();
      g.moveTo(80 + (r() - 0.5) * 40, 80 + (r() - 0.5) * 40);
      g.lineTo(80 + Math.cos(a) * 90, 80 + Math.sin(a) * 90);
      g.lineTo(80 + Math.cos(a + 0.9) * 90, 80 + Math.sin(a + 0.9) * 90);
      g.fill();
    }
    sphere(g, 80, 80, 78, 0.35);
    g.restore();
  }, v * 17);
  shadow(ctx, x + rx * 0.25, y + ry * 0.45, rx * 1.2, ry, 0.7);
  ctx.drawImage(c, x - rx * 1.05, y - ry * 1.05, rx * 2.1, ry * 2.1);
}

/** Banks of soft cloud across the top of the sky. `scroll` is in screen pixels. */
export function clouds(ctx: Ctx, w: number, h: number, scroll: number, light = '#fff3e0', shade = '#9aa6b0', alpha = 0.4, seed = 0) {
  const c = prop(`clouds${seed}|${light}|${shade}`, 1024, 256, (g, r) => {
    for (let b = 0; b < 11; b++) {
      const bx = r() * 1024;
      const by = 60 + r() * 130;
      const bw = 70 + r() * 120;
      for (let i = 0; i < 46; i++) {
        const u = r() * 2 - 1;
        const rr = (1 - u * u) * 34 + 10 + r() * 12;
        const px = bx + u * bw;
        const up = r();
        const py = by - up * (1 - u * u) * 40;
        // wraps round so the strip repeats
        for (const o of [-1024, 0, 1024]) {
          puff(g, px + o, py + 10, rr, shade, 0.2);
          puff(g, px + o - 4, py - 6 - up * 8, rr * 0.85, light, 0.3);
        }
      }
    }
  }, seed * 7);
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * Math.min(1, alpha * 2);
  const ch = h;
  const cw = ch * 4;
  for (let x = -(((scroll % cw) + cw) % cw); x < w; x += cw) ctx.drawImage(c, x, 0, cw + 1, ch);
  ctx.globalAlpha = a;
}

/**
 * A mountain range standing on `base`, `tall` pixels high, with rock faces lit from the left.
 * `snow` is how far down the snow comes (0 to 1); `haze` fades it into the distance.
 */
export function mountains(ctx: Ctx, w: number, base: number, tall: number, scroll: number, seed: number, snow = 0.4, haze = 0.4, hazeColor = '#c3ced6', rock = '#6f6a66') {
  const c = prop(`mtn${seed}|${snow}|${haze}|${hazeColor}|${rock}`, 1024, 256, (g, r) => {
    const W = 1024;
    // midpoint ridge line that repeats
    let pts = [70 + r() * 60, 120 + r() * 60, 40 + r() * 60, 130 + r() * 60];
    let amp = 62;
    while (pts.length < 512) {
      const next: number[] = [];
      pts.forEach((p, i) => next.push(p, (p + pts[(i + 1) % pts.length]) / 2 + (r() - 0.5) * amp));
      pts = next;
      amp *= 0.56;
    }
    const at = (x: number) => Math.max(4, pts[Math.floor(((((x % W) + W) % W) / W) * pts.length)]);
    const d = g.createImageData(W, 256);
    const n1 = fbm(6, 6, seed + 3);
    const rc = [1, 3, 5].map((k) => parseInt(rock.slice(k, k + 2), 16));
    const hz = [1, 3, 5].map((k) => parseInt(hazeColor.slice(k, k + 2), 16));
    for (let x = 0; x < W; x++) {
      const top = at(x);
      for (let y = Math.floor(top); y < 256; y++) {
        const down = y - top;
        const n = n1[((y * 2) % N) * N + (x % N)];
        // gullies run down and away from the ridge
        const bend = (n - 0.5) * 60;
        const slope = at(x + bend + down * 0.32 + 3) - at(x + bend + down * 0.32 - 3);
        const lit = Math.max(0.28, Math.min(1.25, 0.72 - slope * 0.075 + (n - 0.48) * 1.1));
        const cover = snow > 0 && y < 256 * snow + (n - 0.5) * 170 + slope * 3;
        const f = Math.min(1, haze + (y / 256) * 0.35);
        const i = (y * W + x) * 4;
        for (let k = 0; k < 3; k++) {
          const col = cover ? [226, 234, 246][k] * (0.55 + lit * 0.42) : rc[k] * lit * 1.15;
          d.data[i + k] = col + (hz[k] - col) * f;
        }
        d.data[i + 3] = 255;
      }
    }
    g.putImageData(d, 0, 0);
  }, seed);
  const cw = tall * 4;
  for (let x = -(((scroll % cw) + cw) % cw); x < w; x += cw) ctx.drawImage(c, x, base - tall, cw + 1, tall);
}

/** The front of a building, windows and all. Each `seed` is a different one; `night` lights some rooms. */
export function facade(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, night: boolean, unit = 30) {
  const v = Math.abs(Math.floor(seed)) % 6;
  const c = prop(`facade${v}|${night}`, 256, 256, (g, r) => {
    const walls: [Material, string][] = [
      ['brick', '#a07060'], ['concrete', '#a8a49c'], ['brick', '#8c8478'], ['concrete', '#8a96a0'], ['stone', '#b0a490'], ['brick', '#6c4a42'],
    ];
    const [m, col] = walls[v];
    g.fillStyle = fillOf(g, m, 0, 0, 128, col);
    g.fillRect(0, 0, 256, 256);
    if (night) {
      g.fillStyle = 'rgba(12,14,34,0.72)';
      g.fillRect(0, 0, 256, 256);
    }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const wx = i * 64 + 17;
      const wy = j * 64 + 13;
      const on = night && r() < 0.34;
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(wx - 3, wy - 3, 36, 44);
      const gl = g.createLinearGradient(wx, wy, wx + 20, wy + 38);
      if (on) {
        gl.addColorStop(0, '#ffdf9c');
        gl.addColorStop(1, '#c9803a');
      } else {
        gl.addColorStop(0, night ? '#27304a' : '#a9c2d2');
        gl.addColorStop(0.5, night ? '#141a2a' : '#4c6272');
        gl.addColorStop(1, night ? '#0c101c' : '#26333c');
      }
      g.fillStyle = gl;
      g.fillRect(wx, wy, 30, 38);
      if (on) {
        glow(g, wx + 15, wy + 19, 40, '#ff9a3a', 0.35);
        g.fillStyle = 'rgba(60,30,14,0.55)';
        g.fillRect(wx, wy, 5 + r() * 9, 38);
      }
      g.fillStyle = night ? '#1a1c26' : '#d5d0c6';
      g.fillRect(wx + 14, wy, 2, 38);
      g.fillRect(wx, wy + 17, 30, 2);
      g.fillRect(wx - 5, wy + 39, 40, 4);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(wx - 5, wy + 43, 40, 3);
    }
    for (let i = 0; i < 12; i++) puff(g, r() * 256, r() * 256, 40, '#0a0806', 0.18);
  }, v * 23);
  const key = `facade${v}|${night}`;
  let m = patterns.get(ctx);
  if (!m) patterns.set(ctx, (m = new Map()));
  let p = m.get(key);
  if (!p && m.size > 150) m.clear();
  if (!p) m.set(key, (p = ctx.createPattern(c, 'repeat')!));
  const k = unit / 64;
  p.setTransform(new DOMMatrix([k, 0, 0, k, x, y]));
  ctx.fillStyle = p;
  ctx.fillRect(x, y, w, h);
  // daylight falls across the front
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, night ? 'rgba(130,140,210,0.1)' : 'rgba(255,232,190,0.2)');
  g.addColorStop(1, 'rgba(0,0,10,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** Water seen from the side, from its surface at `top` down to `bottom`. */
export function water(ctx: Ctx, x: number, top: number, w: number, bottom: number, t: number, s: number, colors: [string, string, string] = ['#a9c4b8', '#4f7a72', '#10292a']) {
  const g = ctx.createLinearGradient(0, top - 3 * s, 0, bottom);
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.1, colors[1]);
  g.addColorStop(1, colors[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, bottom);
  for (let px = 0; px <= w + 6; px += 6) {
    const wx = x + Math.min(px, w);
    ctx.lineTo(wx, top + (Math.sin(wx / (13 * s) + t * 2.1) + Math.sin(wx / (5 * s) - t * 3.3) * 0.4) * 2 * s);
  }
  ctx.lineTo(x + w, bottom);
  ctx.fill();
  for (let i = 0; i < Math.min(60, w / (14 * s)); i++) {
    const k = (i * 0.6180339) % 1;
    const y = top + 5 * s + k * k * (bottom - top) * 0.55;
    const a = 0.32 * (1 - k) * Math.max(0, Math.sin(t * 2.2 + i * 1.7));
    ctx.fillStyle = `rgba(255,248,226,${a})`;
    ctx.fillRect(x + (((i * 0.381966 + t * 0.006) % 1) * w), y, (10 + (i % 5) * 6) * s, 1.1 * s);
  }
}

// ---- bodies ----

/**
 * Fills a shape and rounds it into something solid: sun from the upper left of the screen, whichever
 * way the shape is turned. `depth` is how far the shading reaches in from the edge.
 */
export function solid(ctx: Ctx, path: Path2D, fill: string | CanvasPattern | CanvasGradient, depth: number, gloss = 0.14) {
  ctx.fillStyle = fill;
  ctx.fill(path);
  const m = ctx.getTransform();
  const det = m.a * m.d - m.b * m.c || 1;
  const k = Math.sqrt(Math.abs(det));
  // the sun's direction on screen, turned into the shape's own space
  const lx = ((-0.55 * m.d + 0.83 * m.c) / det) * k;
  const ly = ((0.55 * m.b - 0.83 * m.a) / det) * k;
  ctx.save();
  ctx.clip(path);
  ctx.lineJoin = 'round';
  ctx.translate(lx * depth * 0.5, ly * depth * 0.5);
  // small things need fewer steps to look smooth
  const n = Math.max(2, Math.min(9, Math.round((depth * k) / 2.2)));
  ctx.strokeStyle = `rgba(6,4,10,${(1 - Math.pow(0.47, 1 / n)).toFixed(3)})`;
  for (let i = 1; i <= n; i++) {
    ctx.lineWidth = (depth * 2 * i) / n;
    ctx.stroke(path);
  }
  ctx.translate(-lx * depth, -ly * depth);
  ctx.strokeStyle = `rgba(255,238,208,${((gloss * 3) / n).toFixed(3)})`;
  for (let i = 1; i <= n; i++) {
    ctx.lineWidth = (depth * 1.1 * i) / n;
    ctx.stroke(path);
  }
  ctx.restore();
}

type Pt = [x: number, y: number];
/** A tapering arm, leg, neck or tail through some points, `w` thick at each one. */
export function tube(pts: Pt[], w: number[]): Path2D {
  // smooth the bends first
  const P: Pt[] = [];
  const Wd: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      P.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      Wd.push(w[i] + (w[i + 1] - w[i]) * t);
    }
  }
  P.push(pts[pts.length - 1]);
  Wd.push(w[w.length - 1]);
  const L: Pt[] = [];
  const R: Pt[] = [];
  const dir = (i: number) => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(P.length - 1, i + 1)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  P.forEach((p, i) => {
    const a = dir(i);
    const h = Wd[i] / 2;
    L.push([p[0] + Math.sin(a) * h, p[1] - Math.cos(a) * h]);
    R.push([p[0] - Math.sin(a) * h, p[1] + Math.cos(a) * h]);
  });
  const path = new Path2D();
  L.forEach((q, i) => (i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])));
  const e = P.length - 1;
  path.arc(P[e][0], P[e][1], Wd[e] / 2, dir(e) - Math.PI / 2, dir(e) + Math.PI / 2);
  R.reverse().forEach((q) => path.lineTo(q[0], q[1]));
  path.arc(P[0][0], P[0][1], Wd[0] / 2, dir(0) + Math.PI / 2, dir(0) + Math.PI * 1.5);
  path.closePath();
  return path;
}
/** A smooth closed outline through some points. */
export function outline(pts: Pt[]): Path2D {
  const p = new Path2D();
  const n = pts.length;
  const mid = (i: number): Pt => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  p.moveTo(...mid(n - 1));
  for (let i = 0; i < n; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], ...mid(i));
  p.closePath();
  return p;
}

export interface Look {
  shirt: string;
  pants?: string;
  skin?: string;
  hair?: string;
  shoes?: string;
  hat?: 'none' | 'helmet' | 'safari' | 'cowboy' | 'straw' | 'hood' | 'beanie' | 'cap' | 'space';
  hatColor?: string;
  /** Bigger heads read better on small screens: 1 is lifelike. */
  head?: number;
  cape?: string;
  /** Covers the mouth and nose. */
  mask?: string;
}
export interface Stance {
  /** -1 left, 1 right, 0 toward the camera. */
  face?: number;
  /** Where in the walk cycle (radians), and how big the strides are (0 standing, 1 running). */
  walk?: number;
  stride?: number;
  pose?: 'walk' | 'air' | 'hang' | 'ride' | 'throw' | 'skate' | 'aim';
  /** 0 to 1: how low they crouch. */
  crouch?: number;
  lean?: number;
}
const SKINS = ['#e0ac84', '#c98d62', '#8d5a3a', '#f0c4a0', '#6b432b'];
/** A lifelike skin tone picked by any number or name. */
export const skinOf = (id: number | string) => SKINS[(typeof id === 'number' ? id : [...id].reduce((a, c) => a + c.charCodeAt(0), 0)) % SKINS.length];

/** A person `h` pixels tall standing on (x, y), with working knees and elbows. */
export function person(ctx: Ctx, x: number, y: number, h: number, look: Look, st: Stance = {}) {
  const skin = look.skin ?? '#d9a47c';
  const pants = look.pants ?? '#3d4658';
  const shoes = look.shoes ?? '#2a2420';
  const face = st.face ?? 0;
  const front = face === 0;
  const crouch = st.crouch ?? 0;
  const pose = st.pose ?? 'walk';
  const A = (st.stride ?? 0) * 0.75;
  const ph = st.walk ?? 0;
  const s = Math.sin(ph);
  const cl = (c: string, dark: number, size = 40) => fillOf(ctx, 'cloth', 0, 0, size, dark ? blend(c, '#0a0a12', dark) : c);
  const at = (p: Pt, a: number, l: number): Pt => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((h / 100) * (face < 0 ? -1 : 1), h / 100);
  if (st.lean) ctx.rotate(st.lean * (face < 0 ? -1 : 1));
  const drop = crouch * 16 + (pose === 'walk' ? Math.abs(Math.cos(ph)) * A * 3 : 0);
  const hip: Pt = [0, -48 + drop];
  const tilt = front ? 0 : crouch * 0.45 + A * 0.18 + (pose === 'ride' ? 0.12 : 0);
  const neck: Pt = [hip[0] + Math.sin(tilt) * 33, hip[1] - Math.cos(tilt) * 33];

  const leg = (side: number, dark: number) => {
    const sw = s * side;
    let t: number;
    let k: number;
    if (pose === 'air') [t, k] = side > 0 ? [0.75, 1.25] : [-0.35, 0.8];
    else if (pose === 'ride') [t, k] = [1.05, 1.35];
    else if (pose === 'hang') [t, k] = [0.25 * side + s * 0.15, 0.55];
    else if (pose === 'skate') [t, k] = side > 0 ? [0.45 + crouch * 0.6, 0.35 + crouch * 1.1] : [-0.4 + crouch * 0.35, 0.05 + crouch * 0.7];
    else [t, k] = [sw * A + crouch * 0.8, A * (0.25 + 1.1 * Math.max(0, Math.cos(ph) * side)) + crouch * 1.5];
    const root: Pt = [hip[0] + (front ? side * 4.6 : side * 0.8), hip[1]];
    let knee: Pt;
    let foot: Pt;
    if (front) {
      const up = Math.max(0, sw) * A * 9 + (pose === 'air' ? (side > 0 ? 12 : 5) : 0);
      knee = [root[0] + side * 1.4, (hip[1] - 4) / 2 - up * 0.5 + 1];
      foot = [root[0] + side * 1.2, -4 - up];
    } else {
      knee = at(root, t, 22.5);
      foot = at(knee, t - k, 22);
    }
    solid(ctx, tube([root, knee, foot], [11.5, 8.6, 6]), cl(pants, dark), 5);
    const shoe = front
      ? outline([[foot[0] - 4, foot[1] - 1], [foot[0] + 4, foot[1] - 1], [foot[0] + 4.6, foot[1] + 4.4], [foot[0] - 4.6, foot[1] + 4.4]])
      : outline([[foot[0] - 4.6, foot[1] - 2], [foot[0] + 3, foot[1] - 2.6], [foot[0] + 11, foot[1] + 1.4], [foot[0] + 11, foot[1] + 4.6], [foot[0] - 5, foot[1] + 4.6]]);
    solid(ctx, shoe, blend(shoes, '#000000', dark), 3);
  };
  const arm = (side: number, dark: number) => {
    const sw = -s * side;
    let u = sw * A * 0.9 + 0.08;
    let e = 0.25 + A * 0.9;
    if (pose === 'air') [u, e] = side > 0 ? [1.9, 0.5] : [-1.3, 0.4];
    if (pose === 'hang') [u, e] = [Math.PI - 0.12 * side, 0.12];
    if (pose === 'ride') [u, e] = [0.75, 0.8];
    if (pose === 'skate') [u, e] = side > 0 ? [1.35 - crouch * 0.4, 0.35] : [-1.3 + crouch * 0.4, -0.35];
    if (pose === 'throw' && side > 0) [u, e] = [2.7, -0.6];
    if (pose === 'aim' && side > 0) [u, e] = [front ? Math.PI * 0.92 : 1.5, 0.05];
    const root: Pt = [neck[0] + (front ? side * 9.4 : 0), neck[1] + 5];
    if (front) {
      u = Math.abs(u) > 1 ? u * side : (0.16 + Math.abs(sw) * A * 0.2) * side;
      e = pose === 'aim' ? 0 : -e * 0.35 * side;
    }
    const elbow = at(root, u, 16.5);
    const hand = at(elbow, u + e, 15.5);
    solid(ctx, tube([root, elbow, hand], [8, 6.4, 4.4]), cl(look.shirt, dark), 3.6);
    solid(ctx, tube([hand, at(hand, u + e, 3.6)], [5, 4.4]), blend(skin, '#1a0f0a', dark), 2.4);
    return hand;
  };

  if (look.cape) {
    const wave = Math.sin(performance.now() / 160 + x * 0.02) * 4;
    const back = front ? 0 : -1;
    solid(ctx, outline([[neck[0] - 9 + back * 2, neck[1] + 2], [neck[0] + 9 + back * 9, neck[1] + 2], [back * (24 + A * 26) + 15, -22 + wave], [back * (28 + A * 34) - 14, -20 - wave]]), cl(look.cape, 0.1), 7);
  }
  arm(-1, front ? 0 : 0.35);
  leg(-1, front ? 0 : 0.35);
  if (front) leg(1, 0);
  // the trunk: chest, waist and hips
  const chest = front ? 23 : 16;
  const mx = (hip[0] + neck[0]) / 2;
  const my = (hip[1] + neck[1]) / 2;
  const trunk = outline([
    [neck[0] - chest * 0.46, neck[1] - 0.5], [neck[0] + chest * 0.46, neck[1] - 0.5],
    [neck[0] + chest * 0.62, neck[1] + 8], [mx + chest * 0.47, my + 4],
    [hip[0] + chest * 0.5, hip[1] + 2], [hip[0] + chest * 0.25, hip[1] + 6], [hip[0] - chest * 0.25, hip[1] + 6], [hip[0] - chest * 0.5, hip[1] + 2],
    [mx - chest * 0.45, my + 4], [neck[0] - chest * 0.6, neck[1] + 8],
  ]);
  if (!front) leg(1, 0);
  solid(ctx, trunk, cl(look.shirt, 0), 8);
  // folds and a belt
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(mx - chest * 0.3, my + 6);
  ctx.quadraticCurveTo(mx, my + 2, mx + chest * 0.36, my + 7);
  ctx.moveTo(mx - chest * 0.1, my - 4);
  ctx.quadraticCurveTo(mx + chest * 0.2, my - 1, mx + chest * 0.4, my - 6);
  ctx.stroke();

  // neck and head
  const k = look.head ?? 1.3;
  const hx = neck[0] + Math.sin(tilt) * 6 + (front ? 0 : 1.4);
  const hy = neck[1] - 9.5 * (0.45 + k * 0.55);
  solid(ctx, tube([[neck[0], neck[1] + 2], [hx, hy + 4]], [6.4, 6]), blend(skin, '#2a140c', 0.25), 3);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.scale(k, k);
  if (!front) ctx.rotate(-tilt * 0.35 + 0.02);
  const hood = look.hat === 'hood';
  const hair = look.hair ?? '#35241a';
  const headShape = front
    ? outline([[-6, -7], [0, -9.4], [6, -7], [6.6, -1], [4.6, 5.6], [0, 8.6], [-4.6, 5.6], [-6.6, -1]])
    : outline([[-6.4, -6], [-1, -9.6], [5, -8], [6.6, -3.6], [6.6, -1], [8.6, 1.6], [6.8, 2.4], [6.6, 5.4], [3, 7.8], [-2, 5.4], [-6.6, 2]]);
  if (!hood && look.hat !== 'space') solid(ctx, front ? outline([[-7.4, -7], [0, -11.4], [7.4, -7], [7.6, 1], [5.6, 4], [-5.6, 4], [-7.6, 1]]) : outline([[-8.4, -6], [-2, -11.4], [5, -9.4], [5, -5], [-1, -3], [-3, 5], [-8, 3]]), hair, 3);
  solid(ctx, headShape, skin, 4, 0.2);
  if (!hood && look.hat !== 'space') {
    const top = front
      ? outline([[-7.2, 0.5], [-7.4, -7], [0, -12], [7.4, -7], [7.2, 0.5], [6, -4], [2.4, -6.2], [-3, -5.4], [-6, -4]])
      : outline([[5.8, -6.4], [4.6, -10], [-2, -12], [-8.2, -7], [-8, 1.5], [-5, 3.4], [-3.4, -1], [-0.4, -2.6], [1, -6]]);
    solid(ctx, top, hair, 2.6, 0.18);
  }
  // eyes, brows, nose and mouth
  ctx.fillStyle = '#f4efe8';
  const eyes = front ? [-2.8, 2.8] : [4];
  for (const ex of eyes) {
    ctx.beginPath();
    ctx.ellipse(ex, -1.2, front ? 1.6 : 1.3, 1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#24160f';
  for (const ex of eyes) {
    ctx.beginPath();
    ctx.arc(ex + (front ? 0 : 0.5), -1.2, 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(ex - 1.9, -3.6, 3.8, 0.8);
  }
  if (look.mask) solid(ctx, front ? outline([[-6.4, 0.6], [0, 0], [6.4, 0.6], [5, 6], [0, 9.4], [-5, 6]]) : outline([[-6, 0], [6, 0], [9, 1.6], [7, 6], [3, 8.6], [-3, 6.4]]), cl(look.mask, 0), 2.6);
  else {
    ctx.strokeStyle = 'rgba(80,30,20,0.65)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    if (front) {
      ctx.moveTo(-0.9, 2.2);
      ctx.lineTo(0.9, 2.2);
      ctx.moveTo(-1.9, 4.8);
      ctx.quadraticCurveTo(0, 5.7, 1.9, 4.8);
    } else {
      ctx.moveTo(4, 4.7);
      ctx.lineTo(6.6, 4.4);
      ctx.moveTo(-2, -1);
      ctx.arc(-2, 0.6, 1.4, -1.5, 1.5);
    }
    ctx.stroke();
  }
  const hc = look.hatColor ?? look.shirt;
  const brim = (w: number, yy: number, col: string) => solid(ctx, outline([[-w, yy - 1], [0, yy - 2.6], [w, yy - 1], [w * 0.9, yy + 1], [0, yy + 2], [-w * 0.9, yy + 1]]), cl(col, 0, 20), 1.6);
  const dome = (w: number, top: number, bot: number, col: string) => solid(ctx, outline([[-w, bot], [-w, top + 3], [0, top - 1.5], [w, top + 3], [w, bot]]), cl(col, 0, 20), 3.6, 0.2);
  if (look.hat === 'helmet') {
    solid(ctx, outline([[-8.8, -2], [-8, -9], [0, -13.6], [8, -9.4], [8.6, -3.4], [0, -4.8]]), hc, 4, 0.34);
  } else if (look.hat === 'safari' || look.hat === 'straw' || look.hat === 'cowboy') {
    const col = look.hatColor ?? (look.hat === 'straw' ? '#d8b56a' : look.hat === 'safari' ? '#b8a272' : '#5d4128');
    dome(6.4, look.hat === 'cowboy' ? -15 : -12.6, -6, col);
    ctx.fillStyle = 'rgba(40,20,10,0.8)';
    ctx.fillRect(-6.2, -8, 12.4, 1.8);
    brim(look.hat === 'safari' ? 11.5 : 14, -5.8, col);
  } else if (look.hat === 'beanie') {
    dome(7.8, -13, -4, hc);
    solid(ctx, tube([[-7.4, -4.8], [7.4, -4.8]], [3.4, 3.4]), cl(blend(hc, '#ffffff', 0.35), 0, 16), 1.6);
  } else if (look.hat === 'cap') {
    dome(7.4, -12.4, -4.6, hc);
    if (front) brim(6, -4.6, blend(hc, '#000000', 0.3));
    else solid(ctx, outline([[3, -7], [13, -5], [13.4, -3.6], [3, -4]]), blend(hc, '#000000', 0.3), 1.2);
  } else if (hood) {
    const cloth = new Path2D();
    cloth.addPath(front ? outline([[-7.6, -6], [0, -11.6], [7.6, -6], [7.6, 3], [4.6, 8.4], [0, 10.4], [-4.6, 8.4], [-7.6, 3]]) : outline([[-8.4, -5], [-2, -11.6], [6.6, -8.6], [8, -2], [9.4, 1.6], [7, 6.4], [2.6, 9.4], [-4, 7], [-8, 3]]));
    cloth.rect(front ? -6 : 0.6, -3.4, front ? 12 : 8.8, 3.8);
    ctx.fillStyle = cl(hc, 0, 24);
    ctx.fill(cloth, 'evenodd');
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(front ? -6 : 0.6, -3.4, front ? 12 : 8.8, 1);
  } else if (look.hat === 'space') {
    ctx.beginPath();
    ctx.arc(0, -1, 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(180,210,235,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(235,240,245,0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -1, 9.4, Math.PI * 1.08, Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.restore();
  const hand = arm(1, 0);
  ctx.restore();
  return hand;
}

/** A fish swimming left, `s` = 1 is about 26 px long. */
export function fishy(ctx: Ctx, x: number, y: number, s: number, color: string, wag = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const dark = blend(color, '#0a1420', 0.45);
  solid(ctx, outline([[6, -1], [15, -7 + wag], [13, wag], [15, 7 + wag], [6, 1]]), dark, 2);
  solid(ctx, outline([[-3, -4], [2, -9], [5, -3]]), dark, 1.5);
  const body = outline([[-13, 0.4], [-8, -4.6], [0, -6], [8, -2], [9, 0], [8, 2], [0, 5.6], [-8, 4]]);
  const g = ctx.createLinearGradient(0, -6, 0, 6);
  g.addColorStop(0, dark);
  g.addColorStop(0.5, color);
  g.addColorStop(1, blend(color, '#ffffff', 0.75));
  solid(ctx, body, g, 3, 0.25);
  ctx.save();
  ctx.clip(body);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.5;
  for (let i = -4; i < 8; i += 2) for (let j = -4; j < 5; j += 2) {
    ctx.beginPath();
    ctx.arc(i + (j % 4 ? 1 : 0), j, 1.3, -1.4, 1.4);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(-8.5, 0, 3.6, -0.9, 0.9);
  ctx.stroke();
  solid(ctx, outline([[-3, 1], [3, 5], [2, 1]]), dark, 1);
  ctx.fillStyle = '#e9e4cf';
  ctx.beginPath();
  ctx.arc(-8.6, -1.4, 1.5, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#0c0c10';
  ctx.beginPath();
  ctx.arc(-8.7, -1.4, 0.95, 0, 7);
  ctx.fill();
  ctx.restore();
}

/** An eye that catches the light. */
export function eyeball(ctx: Ctx, x: number, y: number, r: number, iris = '#6b4a1e', slit = false) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.35, r * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#08070a';
  ctx.beginPath();
  ctx.ellipse(x, y, slit ? r * 0.25 : r * 0.55, slit ? r * 0.9 : r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

// ---- things to collect, and weather ----

/** A cut gemstone that catches the light. */
export function gem(ctx: Ctx, x: number, y: number, r: number, color: string) {
  glow(ctx, x, y, r * 2.2, color, 0.4);
  const top = y - r * 0.55;
  const mid = y - r * 0.12;
  const P: Pt[] = [[x - r * 0.5, top - r * 0.2], [x + r * 0.5, top - r * 0.2], [x + r * 0.95, mid], [x, y + r], [x - r * 0.95, mid]];
  const face = (a: Pt, b: Pt, c: Pt, k: number) => {
    ctx.fillStyle = blend(color, k > 0 ? '#ffffff' : '#05030c', Math.abs(k));
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineTo(...c);
    ctx.closePath();
    ctx.fill();
  };
  const L: Pt = [x - r * 0.38, mid];
  const R: Pt = [x + r * 0.38, mid];
  const T: Pt = [x, top - r * 0.2];
  face(P[4], P[0], L, 0.35);
  face(P[0], T, L, 0.75);
  face(T, L, R, 0.55);
  face(T, P[1], R, 0.25);
  face(P[1], P[2], R, -0.15);
  face(P[4], L, P[3], 0.1);
  face(L, R, P[3], -0.12);
  face(R, P[2], P[3], -0.45);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x - r * 0.35, top + r * 0.05, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
}

/** A stamped metal coin; `turn` (radians) spins it. */
export function coin(ctx: Ctx, x: number, y: number, r: number, turn = 0, color = '#e2ab35') {
  const w = Math.max(0.12, Math.abs(Math.cos(turn)));
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = blend(color, '#2a1604', 0.6);
  ctx.beginPath();
  ctx.ellipse(r * 0.16 * Math.sin(turn), 0, r * w, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(w, 1);
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, blend(color, '#ffffff', 0.7));
  g.addColorStop(0.45, color);
  g.addColorStop(1, blend(color, '#3a1e04', 0.5));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = blend(color, '#3a1e04', 0.45);
  ctx.lineWidth = r * 0.1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
  ctx.stroke();
  star(ctx, 0, 0, r * 0.5);
  ctx.fillStyle = blend(color, '#3a1e04', 0.35);
  ctx.fill();
  ctx.restore();
}
/** Traces a five-pointed star (fill or stroke it yourself). */
export function star(ctx: Ctx, x: number, y: number, r: number, turn = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.44 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
}

const cloudCache = new Map<string, HTMLCanvasElement>();
/** One billowing cloud, `w` wide in all, lit from above. */
export function cloud(ctx: Ctx, x: number, y: number, w: number, light: string, shade: string, seed = 0, alpha = 1) {
  const v = Math.abs(Math.floor(seed)) % 4;
  const key = `${light}|${shade}|${v}`;
  let c = cloudCache.get(key);
  if (!c) {
    if (cloudCache.size > 40) cloudCache.clear();
    c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    const g = c.getContext('2d')!;
    let q = v * 91 + 7;
    const rnd = () => ((q = (q * 16807) % 2147483647) % 1000) / 1000;
    const mid = blend(light, shade, 0.5);
    for (let i = 0; i < 170; i++) {
      const k = i / 170;
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd());
      const px = 160 + Math.cos(a) * d * 112;
      const dome = Math.sqrt(Math.max(0, 1 - ((px - 160) / 125) ** 2));
      const lump = 0.75 + 0.25 * Math.sin(px / 19 + v * 2);
      const py = 142 - rnd() * 92 * dome * lump * (0.35 + k * 0.65);
      const r = (13 + rnd() * 26) * (0.6 + dome * 0.6);
      puff(g, px, py + (1 - k) * 16, r, k < 0.35 ? shade : k < 0.68 ? mid : light, 0.42);
    }
    cloudCache.set(key, c);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(c, x - w * 0.6, y - w * 0.44, w * 1.2, w * 0.75);
  ctx.restore();
}

/** A ball of fire. */
export function fire(ctx: Ctx, x: number, y: number, r: number, t: number) {
  glow(ctx, x, y, r * 2.4, '#ff6a1a', 0.7);
  for (let i = 0; i < 7; i++) {
    const a = t * 7 + i * 2.4;
    puff(ctx, x + Math.cos(a) * r * 0.35, y + Math.sin(a * 1.3) * r * 0.35, r * (0.5 + 0.2 * Math.sin(a * 2)), i % 2 ? '#ff8a1e' : '#e8420f', 0.7);
  }
  glow(ctx, x, y, r * 0.9, '#ffe9a0', 1);
}

/** A forked lightning bolt from one point to another. */
export function lightning(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, seed: number) {
  let q = (Math.floor(seed) * 7919 + 13) % 2147483647 || 1;
  const rnd = () => ((q = (q * 16807) % 2147483647) % 1000) / 1000 - 0.5;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const main = new Path2D();
  const forks = new Path2D();
  main.moveTo(x0, y0);
  const n = 14;
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const off = i === n ? 0 : 1;
    const px = x0 + (x1 - x0) * k + rnd() * len * 0.11 * off;
    const py = y0 + (y1 - y0) * k + rnd() * len * 0.03 * off;
    main.lineTo(px, py);
    if (i % 4 === 2) {
      forks.moveTo(px, py);
      const s = Math.sign(rnd());
      for (let j = 1; j <= 4; j++) forks.lineTo(px + s * j * len * 0.035 + rnd() * len * 0.03, py + j * len * 0.04);
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [k, a, c] of [[7, 0.1, '120,140,255'], [4, 0.2, '150,170,255'], [1.6, 0.6, '205,215,255'], [0.8, 1, '255,255,255']] as const) {
    ctx.strokeStyle = `rgba(${c},${a})`;
    ctx.lineWidth = w * k;
    ctx.stroke(main);
    ctx.lineWidth = w * k * 0.4;
    ctx.stroke(forks);
  }
  ctx.restore();
}

/** A tire with a knobbly tread and a steel rim, standing at (x, y). */
export function tire(ctx: Ctx, x: number, y: number, r: number, spin = 0, knobs = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.rotate(spin);
  ctx.fillStyle = '#17161a';
  if (knobs) {
    ctx.beginPath();
    for (let i = 0; i < knobs * 4; i++) {
      const a = (i / (knobs * 4)) * Math.PI * 2;
      const q = i % 4 < 2 ? r * 1.03 : r * 0.92;
      ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    ctx.fill();
  }
  ctx.fillStyle = '#26252b';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = r * 0.03;
  for (const q of [0.84, 0.66]) {
    ctx.beginPath();
    ctx.arc(0, 0, r * q, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = fillOf(ctx, 'metal', 0, 0, r * 2);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#101014';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r * 0.33, Math.sin(a) * r * 0.33, r * 0.1, r * 0.075, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c9ccd2';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // the light stays put while the wheel turns
  sphere(ctx, 0, 0, r * 0.95, 0.22);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.53, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Shiny car paint for a shape between y = top and y = bottom. */
export function paint(ctx: Ctx, color: string, top: number, bottom: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, blend(color, '#ffffff', 0.62));
  g.addColorStop(0.16, blend(color, '#ffffff', 0.18));
  g.addColorStop(0.45, color);
  g.addColorStop(0.55, blend(color, '#0a0608', 0.38));
  g.addColorStop(0.72, blend(color, '#0a0608', 0.18));
  g.addColorStop(1, blend(color, '#0a0608', 0.68));
  return g;
}
/** Window glass reflecting the sky. */
export function glass(ctx: Ctx, top: number, bottom: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, '#b4cbd8');
  g.addColorStop(0.42, '#5a7486');
  g.addColorStop(0.5, '#1f2a33');
  g.addColorStop(1, '#36444e');
  return g;
}

// ---- animals ----

export type BeastKind = 'cow' | 'horse' | 'dog' | 'cat' | 'rabbit';
/** A four-legged animal `h` tall at the shoulder, standing on (x, y), facing right (face = 1) or left. */
export function beast(ctx: Ctx, x: number, y: number, h: number, kind: BeastKind, color: string, st: { face?: number; walk?: number; stride?: number; patch?: string } = {}) {
  const ph = st.walk ?? 0;
  const A = st.stride ?? 0;
  const t = performance.now() / 1000;
  const coat = fillOf(ctx, 'fur', 0, 0, 46, color);
  const far = fillOf(ctx, 'fur', 0, 0, 46, blend(color, '#0c0806', 0.42));
  const small = kind === 'cat' || kind === 'rabbit';
  const heavy = kind === 'cow' ? 1.25 : kind === 'horse' ? 1 : kind === 'dog' ? 0.85 : 0.8;
  const long = kind === 'cow' ? 78 : kind === 'horse' ? 70 : kind === 'dog' ? 64 : kind === 'cat' ? 72 : 52;
  const hoof = kind === 'cow' || kind === 'horse';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((h / 80) * ((st.face ?? 1) < 0 ? -1 : 1), h / 80);
  const L = -long / 2;
  const R = long / 2;
  const bob = Math.abs(Math.sin(ph)) * A * 2;
  ctx.translate(0, -bob);
  const leg = (lx: number, phase: number, fill: CanvasPattern, back: boolean) => {
    const sw = Math.sin(ph + phase) * A * 0.6;
    const lift = Math.max(0, Math.cos(ph + phase)) * A * 9;
    const top = -40;
    const kx = lx + Math.sin(sw) * 18 + (back ? -4 : 2);
    const fx = lx + Math.sin(sw) * 36 + (back ? 1 : 0);
    const fy = bob - lift;
    solid(ctx, tube([[lx, top], [kx, -20 - lift * 0.4], [fx - 1, fy - 4]], [18 * heavy, 9 * heavy, 6.4 * heavy]), fill, 4);
    if (hoof) solid(ctx, outline([[fx - 4 * heavy, fy - 6], [fx + 3 * heavy, fy - 6], [fx + 6 * heavy, fy], [fx - 5 * heavy, fy]]), '#2e2620', 1.6);
    else solid(ctx, outline([[fx - 5, fy - 6], [fx + 4, fy - 7], [fx + 9, fy - 2], [fx + 8, fy + 0.5], [fx - 5, fy + 0.5]]), fill, 2);
  };
  // tail
  const wag = Math.sin(t * (kind === 'dog' ? 11 : 2.2)) * (kind === 'dog' ? 7 : 4);
  if (kind === 'cow') {
    solid(ctx, tube([[L - 2, -60], [L - 10, -46], [L - 9 + wag, -22]], [5, 3, 2.4]), far, 1.4);
    solid(ctx, outline([[L - 12 + wag, -24], [L - 6 + wag, -24], [L - 5 + wag, -10], [L - 12 + wag, -10]]), '#2c211a', 2);
  } else if (kind === 'horse') solid(ctx, outline([[L, -62], [L - 12, -52], [L - 16 + wag, -20], [L - 8 + wag, -14], [L - 2, -40]]), fillOf(ctx, 'fur', 0, 0, 30, '#2a1c14'), 4);
  else if (kind === 'dog') solid(ctx, tube([[L + 2, -52], [L - 12, -66], [L - 14 + wag, -84]], [10, 9, 4]), coat, 3);
  else if (kind === 'cat') solid(ctx, tube([[L + 2, -48], [L - 18, -54], [L - 26, -80], [L - 16 + wag, -98]], [9, 8, 7.6, 5]), coat, 3);
  else solid(ctx, outline([[L - 8, -40], [L + 2, -44], [L + 3, -30], [L - 7, -29]]), '#f3efe8', 3);
  leg(L + 11, 2, far, true);
  leg(R - 12, 5.2, far, false);
  const belly = kind === 'cow' ? 40 : kind === 'horse' ? 34 : small ? 30 : 28;
  const hull = tube([[L + 9, -50], [0, kind === 'cow' ? -47 : -48], [R - 9, -51]], [belly * 0.94, belly, belly * 0.95]);
  solid(ctx, hull, coat, 13);
  if (st.patch) {
    ctx.save();
    ctx.clip(hull);
    for (const [a, b, r] of [[-20, -54, 15], [8, -60, 13], [24, -42, 10], [-30, -36, 7]]) {
      const blot = outline([[a - r, b - 2], [a - r * 0.2, b - r * 0.9], [a + r, b - r * 0.3], [a + r * 0.6, b + r * 0.8], [a - r * 0.5, b + r * 0.6]]);
      solid(ctx, blot, fillOf(ctx, 'fur', 0, 0, 46, st.patch), 2, 0.05);
    }
    ctx.restore();
  }
  // neck and head
  const hx = R + (kind === 'horse' ? 20 : kind === 'cow' ? 17 : 11);
  const hy = kind === 'horse' ? -96 : kind === 'cow' ? -72 : -76;
  solid(ctx, tube([[R - 10, -52], [R + 3, (-52 + hy) / 2 - 3], [hx - 4, hy + 2]], [belly * 0.8, belly * 0.6, 17]), coat, 7);
  if (kind === 'horse') solid(ctx, outline([[R - 12, -66], [R - 2, -92], [hx - 8, hy - 14], [hx + 2, hy - 12], [hx - 4, hy], [R + 4, -72]]), fillOf(ctx, 'fur', 0, 0, 30, '#2a1c14'), 3);
  const ear = (dx: number, f: CanvasPattern) => {
    if (kind === 'cow') solid(ctx, outline([[hx - 9 + dx, hy - 6], [hx - 23 + dx, hy - 9], [hx - 22 + dx, hy - 1], [hx - 10 + dx, hy]]), f, 2);
    else if (kind === 'dog') solid(ctx, outline([[hx - 9 + dx, hy - 11], [hx - 1 + dx, hy - 11], [hx - 2 + dx, hy + 9], [hx - 10 + dx, hy + 11], [hx - 13 + dx, hy]]), far, 3);
    else if (kind === 'rabbit') {
      solid(ctx, outline([[hx - 8 + dx, hy - 8], [hx - 13 + dx, hy - 30], [hx - 8 + dx, hy - 44], [hx - 2 + dx, hy - 30], [hx - 1 + dx, hy - 8]]), f, 3);
      solid(ctx, outline([[hx - 7 + dx, hy - 12], [hx - 9 + dx, hy - 30], [hx - 7 + dx, hy - 38], [hx - 4 + dx, hy - 30]]), '#d59a90', 1.4);
    } else solid(ctx, outline([[hx - 8 + dx, hy - 8], [hx - 6 + dx, hy - 24], [hx - 1 + dx, hy - 22], [hx + 3 + dx, hy - 9]]), f, 2);
  };
  ear(6, far);
  if (kind === 'cow') for (const d of [5, -3]) solid(ctx, tube([[hx - 5 + d, hy - 10], [hx - 7 + d, hy - 18], [hx - 1 + d, hy - 23]], [4, 3, 1]), '#d9ceb2', 1);
  const head =
    kind === 'cow' ? outline([[hx - 13, hy - 9], [hx, hy - 13], [hx + 11, hy - 4], [hx + 22, hy + 9], [hx + 21, hy + 18], [hx + 11, hy + 20], [hx - 8, hy + 12]])
    : kind === 'horse' ? outline([[hx - 13, hy - 6], [hx - 2, hy - 12], [hx + 10, hy - 3], [hx + 27, hy + 15], [hx + 27, hy + 24], [hx + 18, hy + 25], [hx - 6, hy + 13]])
    : kind === 'dog' ? outline([[hx - 13, hy - 4], [hx - 6, hy - 14], [hx + 6, hy - 11], [hx + 11, hy - 3], [hx + 25, hy], [hx + 26, hy + 8], [hx + 12, hy + 12], [hx - 8, hy + 11]])
    : outline([[hx - 13, hy - 2], [hx - 8, hy - 13], [hx + 5, hy - 13], [hx + 13, hy - 4], [hx + 17, hy + 2], [hx + 12, hy + 9], [hx - 6, hy + 11]]);
  solid(ctx, head, coat, 6);
  const nx = kind === 'cow' ? hx + 17 : kind === 'horse' ? hx + 22 : kind === 'dog' ? hx + 24 : hx + 15.5;
  const ny = kind === 'cow' ? hy + 13 : kind === 'horse' ? hy + 19 : kind === 'dog' ? hy + 2 : hy + 0.6;
  if (kind === 'cow') solid(ctx, outline([[hx + 11, hy + 6], [hx + 20, hy + 6], [hx + 23, hy + 13], [hx + 18, hy + 19], [hx + 10, hy + 18]]), '#c99a8c', 3, 0.25);
  ctx.fillStyle = kind === 'rabbit' ? '#b06a66' : '#17100e';
  ctx.beginPath();
  ctx.ellipse(nx, ny, hoof ? 1.8 : kind === 'dog' ? 3 : 1.8, hoof ? 1.3 : 2, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,14,10,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(nx, ny + 4);
  ctx.quadraticCurveTo(nx - 7, ny + 8, nx - 12, ny + 4);
  ctx.stroke();
  if (small) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (const a of [-3, 0, 3]) {
      ctx.moveTo(nx - 3, ny + 3);
      ctx.lineTo(nx + 9, ny + 3 + a * 1.4);
    }
    ctx.stroke();
  }
  eyeball(ctx, hx + (kind === 'cow' || kind === 'horse' ? 2 : 5), hy - 3, small ? 2.8 : 2.2, kind === 'cat' ? '#8db04a' : '#4a2c16', kind === 'cat');
  ear(0, coat);
  if (kind === 'cow') solid(ctx, outline([[-16, -31], [2, -31], [0, -24], [-12, -24]]), '#d9a79a', 3);
  leg(L + 7, 5.2, coat, true);
  leg(R - 8, 2, coat, false);
  ctx.restore();
}

/** A coiled snake with its head up, about `r` in radius. */
export function snake(ctx: Ctx, x: number, y: number, r: number, color = '#7d6a3c') {
  const t = performance.now() / 1000;
  shadow(ctx, x, y + r * 0.55, r * 1.2, r * 0.5, 0.7);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 30, r / 30);
  const skin = fillOf(ctx, 'leather', 0, 0, 24, color);
  const sway = Math.sin(t * 3 + x) * 3;
  const coil = (cy: number, rx: number, ry: number, w: number) => {
    const p = tube(Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2 + 0.4) * rx, cy + Math.sin((i / 12) * Math.PI * 2 + 0.4) * ry] as Pt), Array(13).fill(w));
    solid(ctx, p, skin, 4);
    ctx.save();
    ctx.clip(p);
    ctx.fillStyle = 'rgba(40,24,10,0.6)';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * rx, cy + Math.sin(a) * ry, 3.2, 5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  solid(ctx, tube([[20, 12], [30, 10], [34, 2 + sway * 0.5]], [7, 5, 2]), skin, 2);
  coil(12, 21, 10, 12);
  coil(4, 13, 6, 11);
  solid(ctx, tube([[2, 2], [-9, -8], [-3 + sway * 0.5, -21], [2 + sway, -26]], [11, 10, 8, 8]), skin, 3);
  solid(ctx, outline([[-6 + sway, -32], [2 + sway, -35], [12 + sway, -30], [16 + sway, -25], [11 + sway, -21], [-4 + sway, -23]]), skin, 3);
  eyeball(ctx, 6 + sway, -29, 1.8, '#d8b020', true);
  if (Math.sin(t * 5) > 0) {
    ctx.strokeStyle = '#a01c28';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(15 + sway, -25);
    ctx.lineTo(22 + sway, -24);
    ctx.lineTo(25 + sway, -26);
    ctx.moveTo(22 + sway, -24);
    ctx.lineTo(25 + sway, -22);
    ctx.stroke();
  }
  ctx.restore();
}

/** A world or moon hanging in the sky, lit from the upper left. */
export function planet(ctx: Ctx, x: number, y: number, r: number, color: string, kind: Material = 'moon', ring?: string) {
  const band = (from: number, to: number) => {
    if (!ring) return;
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = blend(ring, '#0a0610', 0.15 + (i % 2) * 0.35);
      ctx.globalAlpha *= 0.8;
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.ellipse(x, y, r * (1.4 + i * 0.09), r * (0.3 + i * 0.022), -0.35, from, to);
      ctx.stroke();
      ctx.globalAlpha /= 0.8;
    }
  };
  glow(ctx, x, y, r * 1.7, color, 0.25);
  band(Math.PI, Math.PI * 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = fillOf(ctx, kind, x, y, r * 2.3, color);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const g = ctx.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.2, x - r * 0.3, y - r * 0.3, r * 1.45);
  g.addColorStop(0, 'rgba(255,250,235,0.25)');
  g.addColorStop(0.45, 'rgba(0,0,0,0)');
  g.addColorStop(0.8, 'rgba(0,0,8,0.72)');
  g.addColorStop(1, 'rgba(0,0,8,0.94)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  band(0, Math.PI);
}

/** A slab of building wall with one window, for games that knock buildings down block by block. */
export function wallBlock(ctx: Ctx, size: number, wall: string, seed: number, window: { w: number; h: number; round?: number } | null, lit: string | null, cracked = false) {
  ctx.fillStyle = fillOf(ctx, 'concrete', seed * 37, seed * 53, size * 2.6, wall);
  ctx.fillRect(0, 0, size, size);
  const u = size / 40;
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(0, 0, size, 1.4 * u);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(0, size - 2 * u, size, 2 * u);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(size - 1.4 * u, 0, 1.4 * u, size);
  // rain streaks
  for (let i = 0; i < 5; i++) {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, 'rgba(20,14,10,0.2)');
    g.addColorStop(1, 'rgba(20,14,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect((((i * 61 + seed * 17) % 100) / 100) * size, 0, (1 + (i % 3)) * u, size);
  }
  if (window) {
    const w = window.w * u;
    const h = window.h * u;
    const x = (size - w) / 2;
    const y = (size - h) / 2 - u;
    const r = Math.min(w, h, (window.round ?? 1) * u * 2) / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(x - 2 * u, y - 2 * u, w + 4 * u, h + 4 * u, r + 2 * u);
    ctx.fill();
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    if (lit) {
      g.addColorStop(0, blend(lit, '#ffffff', 0.4));
      g.addColorStop(1, blend(lit, '#2a1404', 0.45));
    } else {
      g.addColorStop(0, '#5c7080');
      g.addColorStop(0.5, '#1b242c');
      g.addColorStop(1, '#2b3842');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(10,8,6,0.75)';
    ctx.fillRect(x + w / 2 - 0.7 * u, y, 1.4 * u, h);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.7);
    ctx.lineTo(x + w * 0.7, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x - 2 * u, y + h + 1.6 * u, w + 4 * u, 1.6 * u);
  }
  if (cracked) {
    for (const [dx, col] of [[0.7, 'rgba(255,255,255,0.25)'], [0, 'rgba(8,5,8,0.85)']] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.3 * u;
      ctx.beginPath();
      for (const line of [[3, 7, 14, 16, 11, 25, 23, 30, 27, 39], [14, 16, 27, 11, 37, 18], [23, 30, 36, 27], [11, 25, 2, 31], [27, 11, 29, 2]])
        for (let i = 0; i < line.length; i += 2) i ? ctx.lineTo((line[i] + dx) * u, (line[i + 1] + dx) * u) : ctx.moveTo((line[i] + dx) * u, (line[i + 1] + dx) * u);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(6,4,6,0.45)';
    ctx.beginPath();
    ctx.arc(14 * u, 16 * u, 4 * u, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A heart, wet and glossy. */
export function heart(ctx: Ctx, x: number, y: number, r: number, color = '#b81f2e') {
  const p = new Path2D();
  p.moveTo(x, y + r);
  p.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.9, y - r * 1.3, x, y - r * 0.45);
  p.bezierCurveTo(x + r * 0.9, y - r * 1.3, x + r * 1.6, y - r * 0.1, x, y + r);
  solid(ctx, p, color, r * 0.4, 0.35);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.45, y - r * 0.45, r * 0.2, r * 0.11, -0.7, 0, Math.PI * 2);
  ctx.fill();
}

/** A ghost: a hooded shape of cold mist with a skull-like face, about `h` tall, floating over (x, y). */
export function spirit(ctx: Ctx, x: number, y: number, h: number, t: number, face = 0, tint = '#cfe0ff') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(h / 60, h / 60);
  glow(ctx, 0, -28, 52, tint, 0.45);
  // the tattered hem trails off into smoke
  for (let i = 0; i < 9; i++) {
    const k = (t * 0.6 + i / 9) % 1;
    puff(ctx, Math.sin(i * 2.4 + t * 2) * (9 + k * 7) - face * k * 9, -8 + k * 14, 9 + k * 6, tint, 0.3 * (1 - k));
  }
  const p = new Path2D();
  p.moveTo(-15, -2);
  p.bezierCurveTo(-17, -24, -13, -34, -11, -44);
  p.bezierCurveTo(-9, -57, 9, -57, 11, -44);
  p.bezierCurveTo(13, -34, 17, -24, 15, -2);
  for (let i = 0; i < 6; i++) {
    const x0 = 15 - (i + 0.5) * 5;
    p.quadraticCurveTo(x0 + 1, (i % 2 ? 3 : 8) + Math.sin(t * 5 + i) * 3, 15 - (i + 1) * 5, -2 + Math.sin(t * 4 + i) * 2);
  }
  p.closePath();
  const g = ctx.createLinearGradient(0, -54, 0, 6);
  g.addColorStop(0, 'rgba(246,249,255,0.95)');
  g.addColorStop(0.5, 'rgba(196,210,236,0.78)');
  g.addColorStop(1, 'rgba(150,170,215,0.12)');
  solid(ctx, p, g, 8, 0.12);
  // folds in the cloth
  ctx.save();
  ctx.clip(p);
  ctx.strokeStyle = 'rgba(40,52,84,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 3.4, -33);
    ctx.quadraticCurveTo(i * 5 + Math.sin(t * 3 + i) * 2, -18, i * 6, 4);
    ctx.stroke();
  }
  ctx.restore();
  // hollow face
  const f = face * 2.4;
  ctx.fillStyle = '#0a0b14';
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(d * 4 + f, -42, 2.7, 3.8, d * 0.25, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, d * 4 + f, -41.6, 4, '#8fd0ff', 0.9);
  }
  ctx.fillStyle = 'rgba(10,11,20,0.9)';
  ctx.beginPath();
  ctx.ellipse(f, -33, 2.4, 4.2 + Math.sin(t * 2) * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  // thin reaching arms
  for (const d of [-1, 1]) solid(ctx, tube([[d * 11, -31], [d * 18, -25 + Math.sin(t * 3 + d) * 2], [d * 21 + f, -31 + Math.sin(t * 3 + d) * 3]], [6, 4, 2]), 'rgba(205,218,242,0.8)', 1.6);
  ctx.restore();
}

/** An old iron or brass key, `r` tall. */
export function key(ctx: Ctx, x: number, y: number, r: number, color = '#c99a3a') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.6);
  ctx.scale(r / 20, r / 20);
  const p = new Path2D();
  p.arc(0, -9, 7, 0, Math.PI * 2);
  p.moveTo(3.4, -9);
  p.arc(0, -9, 3.4, 0, Math.PI * 2, true);
  p.rect(-1.7, -3, 3.4, 21);
  p.rect(1.7, 9, 5, 2.8);
  p.rect(1.7, 14, 6.4, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.translate(1, 1.5);
  ctx.fill(p, 'evenodd');
  ctx.translate(-1, -1.5);
  const g = ctx.createLinearGradient(-6, -14, 7, 18);
  g.addColorStop(0, blend(color, '#ffffff', 0.7));
  g.addColorStop(0.4, color);
  g.addColorStop(1, blend(color, '#1a0c02', 0.6));
  ctx.fillStyle = g;
  ctx.fill(p, 'evenodd');
  ctx.restore();
}

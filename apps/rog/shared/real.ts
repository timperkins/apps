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
  | 'concrete' | 'moon' | 'leaves' | 'brick' | 'cloth' | 'ice' | 'mud' | 'lava';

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

/** A material tinted to a color (for painted wood, team cloth, colored metal). */
export function tinted(kind: Material, color: string): HTMLCanvasElement {
  const key = `${kind}|${color}`;
  const old = tiles.get(key);
  if (old) return old;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  g.filter = 'grayscale(1) brightness(1.35)';
  g.drawImage(tile(kind), 0, 0);
  g.filter = 'none';
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = color;
  g.fillRect(0, 0, N, N);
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

// ---- photos ----

export interface Photo {
  img: HTMLImageElement;
  ready: boolean;
}
const photos = new Map<string, Photo>();
/** A picture file. Until it has loaded, `ready` is false and the game draws its own shape instead. */
export function photo(url: string): Photo {
  let p = photos.get(url);
  if (!p) {
    p = { img: new Image(), ready: false };
    const q = p;
    q.img.onload = () => (q.ready = true);
    q.img.src = url;
    photos.set(url, q);
  }
  return p;
}
/** Fills the screen with a photo that slides slowly as the camera moves; the picture mirrors to repeat. */
export function backdrop(ctx: Ctx, p: Photo, w: number, h: number, scroll: number, horizon = 1): boolean {
  if (!p.ready) return false;
  const hh = h * horizon;
  const iw = (p.img.width / p.img.height) * hh;
  let i = Math.floor(scroll / iw);
  for (let x = i * iw - scroll; x < w; x += iw, i++) {
    if (i & 1) {
      ctx.save();
      ctx.translate(x + iw, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(p.img, 0, 0, iw + 1, hh);
      ctx.restore();
    } else ctx.drawImage(p.img, x, 0, iw + 1, hh);
  }
  return true;
}
/** One picture out of a sheet. Sizes are in the sheet's own pixels. */
export type Cut = [x: number, y: number, w: number, h: number];
export function sprite(ctx: Ctx, p: Photo, c: Cut, x: number, y: number, w: number, h: number, flip = false): boolean {
  if (!p.ready) return false;
  if (flip) {
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(p.img, c[0], c[1], c[2], c[3], 0, 0, w, h);
    ctx.restore();
  } else ctx.drawImage(p.img, c[0], c[1], c[2], c[3], x, y, w, h);
  return true;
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
export function tree(ctx: Ctx, x: number, y: number, h: number, seed = 0, kind: 'broad' | 'pine' | 'palm' = 'broad', haze = 0, hazeColor = '#b9c4b0') {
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
    } else if (kind === 'pine') {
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

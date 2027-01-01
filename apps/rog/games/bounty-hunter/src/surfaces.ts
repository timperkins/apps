// Textures made in code: the bumps, wear and grain that make things look real.
import * as THREE from 'three';

const N = 256;

/** Smooth noise that repeats, so textures tile without seams. */
function layer(cells: number, seed: number): Float32Array {
  const g = new Float32Array(cells * cells);
  let s = seed * 7919 + 13;
  for (let i = 0; i < g.length; i++) {
    s = (s * 16807) % 2147483647;
    g[i] = s / 2147483647;
  }
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = (x / N) * cells;
    const fy = (y / N) * cells;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const u = (fx - x0) ** 2 * (3 - 2 * (fx - x0));
    const v = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
    const x1 = (x0 + 1) % cells;
    const y1 = (y0 + 1) % cells;
    const a = g[y0 * cells + x0] * (1 - u) + g[y0 * cells + x1] * u;
    const b = g[y1 * cells + x0] * (1 - u) + g[y1 * cells + x1] * u;
    out[y * N + x] = a * (1 - v) + b * v;
  }
  return out;
}
function fbm(cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(N * N);
  let amp = 0.5;
  for (let o = 0; o < octaves && cells <= N; o++, cells *= 2, amp /= 2) {
    const l = layer(cells, seed + o * 31);
    for (let i = 0; i < out.length; i++) out[i] += l[i] * amp;
  }
  return out;
}

function canvas(fill: (i: number) => [number, number, number], srgb: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const d = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const [r, gg, b] = fill(i);
    d.data[i * 4] = r * 255;
    d.data[i * 4 + 1] = gg * 255;
    d.data[i * 4 + 2] = b * 255;
    d.data[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function normals(h: Float32Array, strength: number): THREE.CanvasTexture {
  const at = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)];
  return canvas((i) => {
    const x = i % N;
    const y = Math.floor(i / N);
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [(dx / l) * 0.5 + 0.5, (dy / l) * 0.5 + 0.5, 0.5 / l + 0.5];
  }, false);
}

export interface Surface {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}
export type Kind = 'cloth' | 'leather' | 'metal' | 'plates' | 'rock' | 'ground' | 'skin' | 'bark' | 'deck' | 'wood' | 'panel';

const made = new Map<Kind, Surface>();

/** Splits a square into panels of many sizes: for each pixel, how far to the nearest seam and which panel it is. */
function split(): { edge: Float32Array; tone: Float32Array } {
  const edge = new Float32Array(N * N);
  const tone = new Float32Array(N * N);
  let s = 4242;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cut = (x: number, y: number, w: number, h: number, deep: number) => {
    if (deep > 0 && Math.max(w, h) > 26 && (deep > 3 || R() < 0.6)) {
      const k = Math.round(((w > h ? w : h) * (R() < 0.5 ? 0.5 : R() < 0.5 ? 0.3 : 0.7)) / 2) * 2;
      if (w > h) {
        cut(x, y, k, h, deep - 1);
        cut(x + k, y, w - k, h, deep - 1);
      } else {
        cut(x, y, w, k, deep - 1);
        cut(x, y + k, w, h - k, deep - 1);
      }
      return;
    }
    const v = R();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const n = (y + j) * N + x + i;
      edge[n] = Math.min(i, j, w - 1 - i, h - 1 - j);
      tone[n] = v;
    }
  };
  cut(0, 0, N, N, 6);
  return { edge, tone };
}

export function surface(kind: Kind): Surface {
  const old = made.get(kind);
  if (old) return old;
  const big = fbm(4, 6, kind.length * 3 + kind.charCodeAt(0));
  const fine = fbm(32, 3, 77);
  const h = new Float32Array(N * N);
  // color is multiplied with the material's own, so it stays near white
  const col = new Float32Array(N * N);
  const rough = new Float32Array(N * N);
  let power = 4;
  const parts = kind === 'panel' ? split() : null;
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const y = Math.floor(i / N);
    const b = big[i];
    const f = fine[i];
    if (parts) {
      const seam = Math.min(1, parts.edge[i] / 1.6);
      const tone = parts.tone[i];
      const streak = layerAt(x, 7) * 0.5 + layerAt(x * 3, 2) * 0.5;
      const worn = Math.max(0, b - 0.52) * 2.2;
      h[i] = seam * 0.55 + tone * 0.5 + b * 0.12;
      col[i] = (0.74 + seam * 0.12) * (0.84 + tone * 0.24) - worn * 0.22 - streak * 0.09;
      rough[i] = Math.min(1, 0.42 + tone * 0.22 + worn * 0.6 + f * 0.16 + (1 - seam) * 0.4);
      power = 1.2;
    } else if (kind === 'cloth') {
      const weave = (Math.sin((x / N) * Math.PI * 2 * 48) * Math.sin((y / N) * Math.PI * 2 * 48) + 1) / 2;
      h[i] = weave * 0.35 + b * 1.6;
      col[i] = 0.72 + b * 0.3 + weave * 0.1 - 0.04;
      rough[i] = 0.92 + f * 0.1;
      power = 2;
    } else if (kind === 'leather' || kind === 'skin') {
      h[i] = f * (kind === 'skin' ? 0.35 : 1.3) + b * 0.5;
      col[i] = kind === 'skin' ? 0.92 + b * 0.1 : 0.55 + b * 0.6;
      rough[i] = kind === 'skin' ? 0.85 + f * 0.3 : 0.6 + b * 0.6;
      power = 2.4;
    } else if (kind === 'metal') {
      const grain = layerAt(x, 0) * 0.5 + layerAt(x * 3, 5) * 0.5;
      const worn = Math.max(0, b - 0.52) * 4;
      h[i] = b * 0.9 + grain * 0.12;
      col[i] = 0.86 - worn * 0.35 + grain * 0.08;
      rough[i] = Math.min(1, 0.62 + worn * 0.6 + f * 0.25);
      power = 1.6;
    } else if (kind === 'plates' || kind === 'deck') {
      // two rows of panels with seams and bolts
      const cell = kind === 'deck' ? 128 : 64;
      const row = Math.floor(y / 128);
      const px = kind === 'deck' ? x % cell : (x + row * 32) % (cell * 2);
      const w = kind === 'deck' ? cell : cell * 2;
      const py = y % 128;
      const edge = Math.min(px, w - px, py, 128 - py);
      const seam = edge < 3 ? edge / 3 : 1;
      const bolt = Math.hypot(Math.min(px, w - px) - 12, Math.min(py, 128 - py) - 12);
      const tread = kind === 'deck' && edge > 20 ? Math.max(0, Math.sin(((x + y) / 16) * Math.PI) * Math.sin(((x - y) / 16) * Math.PI) - 0.55) * 1.3 : 0;
      const tint = (((Math.floor((x + (kind === 'deck' ? 0 : row * 32)) / w) * 7 + row * 13) % 5) - 2) * 0.03;
      const worn = Math.max(0, b - 0.5) * 2.4;
      h[i] = seam * 1.3 + (bolt < 4 ? 0.7 : 0) + b * 0.45 + tread;
      col[i] = (0.4 + seam * 0.45) * (1 - worn * 0.45) + tint + f * 0.1;
      rough[i] = Math.min(1, 0.5 + worn * 0.8 + f * 0.3 + (1 - seam) * 0.4);
      power = 2.6;
    } else if (kind === 'bark' || kind === 'wood') {
      const g = layerAt(x * 2, 9) * 0.7 + layerAt(x * 5 + b * 60, 3) * 0.5;
      h[i] = g * (kind === 'bark' ? 3 : 0.9) + b;
      col[i] = 0.5 + g * 0.45;
      rough[i] = 0.9;
      power = 2.5;
    } else {
      const cracks = kind === 'rock' && Math.abs(b - 0.48) < 0.008 ? 0.5 : 0;
      h[i] = b * (kind === 'rock' ? 5 : 3.6) + f * 1.3 - cracks;
      col[i] = 0.42 + b * 0.75 + (f - 0.4) * 0.35 - cracks * 0.3;
      rough[i] = 0.9 + f * 0.12;
      power = 3;
    }
  }
  const s: Surface = {
    map: canvas((i) => {
      const v = Math.max(0, Math.min(1, col[i]));
      return [v, v, v];
    }, true),
    normalMap: normals(h, power),
    roughnessMap: canvas((i) => [0, Math.max(0, Math.min(1, rough[i])), 0], false),
  };
  // panels are big: one square of them covers several meters
  if (parts) for (const t of [s.map, s.normalMap, s.roughnessMap]) t.repeat.setScalar(0.42);
  made.set(kind, s);
  return s;
}
const rows = layer(128, 5);
function layerAt(x: number, seed: number) {
  return rows[((seed * 17) % N) * N + (Math.floor(x) % N)];
}

/** Ground height noise for hills and rocks. */
export function noise3(x: number, y: number, z: number): number {
  let v = 0;
  let a = 0.5;
  for (let o = 0; o < 4; o++) {
    v += a * vnoise(x, y, z);
    x = x * 2.03 + 11.3;
    y = y * 2.03 + 4.7;
    z = z * 2.03 + 7.9;
    a /= 2;
  }
  return v;
}
function hash(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number, z: number) {
  const X = Math.floor(x);
  const Y = Math.floor(y);
  const Z = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - X);
  const v = f(y - Y);
  const w = f(z - Z);
  const L = THREE.MathUtils.lerp;
  return L(
    L(L(hash(X, Y, Z), hash(X + 1, Y, Z), u), L(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v),
    L(L(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), L(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v),
    w,
  );
}

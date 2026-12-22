// Bubble data and the pure helpers that place them. Kept free of the DOM so it can be unit tested.

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Bubble {
  id: string;
  text: string;
  color: string;
  /** Centre of the bubble, as a fraction of the viewport (0..1). */
  x: number;
  y: number;
  items: TodoItem[];
  createdAt: number;
  /** An emoji the person chose; without one, the AI drawing (or a guessed emoji) shows. */
  icon?: string;
  /** An AI-drawn cartoon as a small PNG data URL, and the name it was drawn for. */
  art?: string;
  artFor?: string;
  /** The style the picture was drawn in (ART_STYLE in prompt.ts). */
  artStyle?: string;
  /** How the picture sits in its circle: zoom (1 = fit) and offset as fractions of the circle. */
  artZoom?: number;
  artX?: number;
  artY?: number;
  /** What the person asked the picture to look like, if they described it. */
  artDesc?: string;
}

/** The background photo's pixel size. */
export interface PhotoSize {
  width: number;
  height: number;
}

/**
 * Soft, slightly translucent colours drawn from Tim's photo: hazy sky, sage shorts, misty water,
 * slate hills, weathered wood and warm skin tones.
 */
export const PALETTE = [
  'rgba(168, 191, 160, 0.82)', // sage
  'rgba(159, 186, 196, 0.82)', // misty lake blue
  'rgba(226, 194, 172, 0.82)', // dusty peach
  'rgba(214, 202, 170, 0.82)', // warm sand
  'rgba(184, 176, 200, 0.82)', // lavender haze
  'rgba(169, 201, 191, 0.82)', // seafoam
  'rgba(205, 180, 168, 0.82)', // rosy stone
  'rgba(148, 167, 160, 0.82)', // slate green
];

/** A point in the photo, as fractions of its width and height. */
export interface PhotoPoint {
  x: number;
  y: number;
}

/**
 * Each person marks the top of their head in their photo. The head (an ellipse that tails start
 * from, facing their bubble) and the face (which new bubbles stay off) are placed relative to that
 * mark, sized as in a typical portrait photo (measured on a 992x1323 one). Without a photo or a
 * mark, the same spots are used on a plain sky.
 */
export const DEFAULT_PHOTO: PhotoSize = { width: 992, height: 1323 };
export const DEFAULT_HEAD: PhotoPoint = { x: 305 / 992, y: 292 / 1323 };

function headParts(top: PhotoPoint) {
  return {
    head: { cx: top.x - 5 / 992, cy: top.y + 93 / 1323, rx: 100 / 992, ry: 100 / 1323 },
    face: { x: top.x - 90 / 992, y: top.y - 42 / 1323, w: 190 / 992, h: 230 / 1323 },
  };
}

export interface Layout {
  scale: number;
  offsetX: number;
  offsetY: number;
  photo: PhotoSize;
  top: PhotoPoint;
}

/** How far past "the whole photo fits" the photo may be enlarged to fill more of the screen. */
export const MAX_ZOOM = 1.2;

/**
 * Show the photo large but not so zoomed in that it turns soft: it fills the screen when that
 * needs little enlargement, and otherwise shows nearly all of it, with the gaps filled by a
 * blurred copy. Where the photo is bigger than the screen, the head sits about a third of the way
 * across and a bit under halfway down.
 */
export function coverLayout(
  vw: number,
  vh: number,
  photo: PhotoSize = DEFAULT_PHOTO,
  top: PhotoPoint = DEFAULT_HEAD,
): Layout {
  const cover = Math.max(vw / photo.width, vh / photo.height);
  const contain = Math.min(vw / photo.width, vh / photo.height);
  const scale = Math.min(cover, contain * MAX_ZOOM);
  const w = photo.width * scale;
  const h = photo.height * scale;
  const fit = (view: number, size: number, at: number, mark: number) =>
    clamp(view * at - mark * size, view - size, 0);
  // Narrower than the screen: centre it. Shorter: sit it on the bottom, leaving room above the
  // head for bubbles.
  const offsetX = w >= vw ? fit(vw, w, 0.3, top.x) : (vw - w) / 2;
  const offsetY = h >= vh ? fit(vh, h, 0.45, top.y) : vh - h;
  return { scale, offsetX, offsetY, photo, top };
}

/** Photo fractions to screen pixels. */
function toScreen(layout: Layout, fx: number, fy: number): { x: number; y: number } {
  return {
    x: layout.offsetX + fx * layout.photo.width * layout.scale,
    y: layout.offsetY + fy * layout.photo.height * layout.scale,
  };
}

/** How much bigger the head is shown when it's cut out and centred (head-only backgrounds). */
export const HEAD_ZOOM = 1.15;

/**
 * The layout for the head-only backgrounds: the same photo scale as coverLayout (a little larger),
 * moved so the head sits in the middle of the screen, a touch below centre to leave room above.
 */
export function headLayout(
  vw: number,
  vh: number,
  photo: PhotoSize = DEFAULT_PHOTO,
  top: PhotoPoint = DEFAULT_HEAD,
): Layout {
  const head = headParts(top).head;
  // At least a fifth of the screen's short side across, so it isn't tiny on a phone.
  const minScale = (0.2 * Math.min(vw, vh)) / (head.rx * photo.width * 1.5);
  const scale = Math.max(coverLayout(vw, vh, photo, top).scale * HEAD_ZOOM, minScale);
  return {
    scale,
    offsetX: vw / 2 - head.cx * photo.width * scale,
    offsetY: vh * 0.56 - head.cy * photo.height * scale,
    photo,
    top,
  };
}

/** The head cut-out on screen: centre and radii in px (a bit larger than the head, for hair). */
export function headCutout(layout: Layout): { x: number; y: number; rx: number; ry: number } {
  const head = headParts(layout.top).head;
  const rx = head.rx * layout.photo.width * layout.scale * 1.5;
  const ry = head.ry * layout.photo.height * layout.scale * 1.6;
  const c = toScreen(layout, head.cx, head.cy);
  return { x: c.x, y: c.y - ry * 0.1, rx, ry };
}

export function headPoint(layout: Layout): { x: number; y: number } {
  return toScreen(layout, layout.top.x, layout.top.y);
}

/** Screen pixels to a point in the photo. */
export function toPhoto(layout: Layout, x: number, y: number): PhotoPoint {
  return {
    x: clamp((x - layout.offsetX) / (layout.photo.width * layout.scale), 0, 1),
    y: clamp((y - layout.offsetY) / (layout.photo.height * layout.scale), 0, 1),
  };
}

/** Where a tail toward (x, y) leaves the head: on the head's outline, facing that point. */
export function tailStart(layout: Layout, x: number, y: number): { x: number; y: number } {
  const HEAD = headParts(layout.top).head;
  const { x: cx, y: cy } = toScreen(layout, HEAD.cx, HEAD.cy);
  const rx = HEAD.rx * layout.photo.width * layout.scale;
  const ry = HEAD.ry * layout.photo.height * layout.scale;
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const r = 1 / Math.sqrt((ux * ux) / (rx * rx) + (uy * uy) / (ry * ry));
  return { x: cx + ux * r, y: cy + uy * r };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Pick the palette colour least used by the current bubbles, so neighbours differ. */
export function nextColor(bubbles: Bubble[], palette: readonly string[] = PALETTE): string {
  const counts = palette.map((c) => bubbles.filter((b) => b.color === c).length);
  const min = Math.min(...counts);
  const last = bubbles[bubbles.length - 1]?.color;
  const choices = palette.filter((c, i) => counts[i] === min && c !== last);
  return choices[0] ?? palette[counts.indexOf(min)];
}

/** Give each bubble a colour from a new palette, in the order they were made, so neighbours differ. */
export function recolor(bubbles: Bubble[], palette: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  [...bubbles]
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((b, i) => out.set(b.id, palette[i % palette.length]));
  return out;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)) as [number, number, number];
}

const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/**
 * Soft, translucent cloud colours that suit a photo: its main colours (by a small k-means over
 * the pixels, RGBA bytes), turned into gentle pastels that differ enough from each other.
 */
export function paletteFromPixels(px: Uint8ClampedArray | number[], count = 8): string[] {
  const points: [number, number, number][] = [];
  for (let i = 0; i + 3 < px.length; i += 4) if (px[i + 3] > 128) points.push([px[i], px[i + 1], px[i + 2]]);
  if (points.length === 0) return [...PALETTE];
  // k-means, seeded evenly through the pixels so the result doesn't depend on chance.
  const k = Math.min(10, points.length);
  let centres = Array.from({ length: k }, (_, i) => [...points[Math.floor(((i + 0.5) * points.length) / k)]]);
  let sizes = new Array(k).fill(0);
  for (let round = 0; round < 8; round++) {
    const sums = centres.map(() => [0, 0, 0]);
    sizes = new Array(k).fill(0);
    for (const p of points) {
      let best = 0;
      let bestD = Infinity;
      centres.forEach((c, j) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      });
      sizes[best]++;
      for (let n = 0; n < 3; n++) sums[best][n] += p[n];
    }
    centres = centres.map((c, j) => (sizes[j] ? sums[j].map((v) => v / sizes[j]) : c));
  }
  // Biggest areas first; colourful ones get a boost so a small bright accent still counts.
  const ranked = centres
    .map((c, j) => {
      const [h, s] = rgbToHsl(c[0], c[1], c[2]);
      return { h, s, weight: sizes[j] * (0.5 + s) };
    })
    .filter((c) => c.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  const hues: { h: number; s: number }[] = [];
  for (const c of ranked) {
    if (c.s < 0.06 && hues.some((x) => x.s < 0.12)) continue; // one grey is plenty
    if (hues.every((x) => hueGap(x.h, c.h) > 14 || Math.abs(x.s - c.s) > 0.2)) hues.push(c);
  }
  // Fill up with neighbouring hues of the main colours, so there are always enough to go round.
  for (let step = 1; hues.length < count && step < 8; step++) {
    for (const base of [...hues]) {
      if (hues.length >= count) break;
      const h = (base.h + (step % 2 ? 1 : -1) * 24 * Math.ceil(step / 2) + 360) % 360;
      if (hues.every((x) => hueGap(x.h, h) > 12)) hues.push({ h, s: Math.max(base.s, 0.2) });
    }
  }
  return hues.slice(0, count).map(({ h, s }, i) => {
    const [r, g, b] = hslToRgb(h, clamp(s, 0.16, 0.42), [0.74, 0.68, 0.78, 0.71][i % 4]);
    return `rgba(${r}, ${g}, ${b}, 0.82)`;
  });
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Find the centre for a new bubble of the given size: in the open sky around and above the head,
 * overlapping existing bubbles and the face as little as possible, and fairly close to the head.
 * `taken` are the existing bubbles' boxes in pixels. Returns viewport fractions.
 */
export function placeBubble(
  taken: Rect[],
  size: { w: number; h: number },
  vw: number,
  vh: number,
  layout: Layout,
): { x: number; y: number } {
  const head = headPoint(layout);
  const FACE = headParts(layout.top).face;
  const faceTopLeft = toScreen(layout, FACE.x, FACE.y);
  const face: Rect = {
    ...faceTopLeft,
    w: FACE.w * layout.photo.width * layout.scale,
    h: FACE.h * layout.photo.height * layout.scale,
  };
  const addButton: Rect = { x: vw - 100, y: vh - 110, w: 100, h: 110 };
  const ideal = Math.max(130, Math.min(vw, vh) * 0.38);
  const margin = 8;
  const maxY = Math.max(head.y + vh * 0.25, vh * 0.55);
  let best = { x: 0.5, y: 0.2 };
  let bestCost = Infinity;
  for (let cy = margin + size.h / 2; cy <= Math.min(maxY, vh - margin - size.h / 2); cy += 12) {
    for (let cx = margin + size.w / 2; cx <= vw - margin - size.w / 2; cx += 12) {
      const r: Rect = { x: cx - size.w / 2, y: cy - size.h / 2, w: size.w, h: size.h };
      let cost = overlap(r, face) * 20 + overlap(r, addButton) * 20;
      for (const t of taken) cost += overlap(r, t) * 10;
      const dist = Math.hypot(cx - head.x, cy - head.y);
      cost += Math.abs(dist - ideal);
      // Thoughts rise: a gentle preference for spots above the head.
      if (cy > head.y) cost += (cy - head.y) * 2;
      if (cost < bestCost) {
        bestCost = cost;
        best = { x: cx / vw, y: cy / vh };
      }
    }
  }
  return best;
}

export interface Circle {
  cx: number;
  cy: number;
  r: number;
}

/** A cloud: overlapping puffs around a rounded body, all inside a w by h box. */
export interface CloudShape {
  puffs: Circle[];
  body: { x: number; y: number; w: number; h: number; r: number };
}

/** A small repeatable random number generator, so each cloud keeps its own shape. */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/**
 * A cumulus-like cloud: big uneven puffs billowing across the top, smaller ones down the sides,
 * and a flatter base, around a solid rounded body. `seed` makes each bubble's cloud its own.
 */
export function cloudShape(w: number, h: number, seed = ''): CloudShape {
  const rand = seeded(`${seed}:${Math.round(w / 8)}x${Math.round(h / 8)}`);
  if (w >= h * 0.9 && w < 420) return cumulus(w, h, rand);
  const d = clamp(Math.min(w, h) * 0.2, 9, 70);
  const top = d * 1.35;
  const side = d * 1.05;
  const bottom = d * 0.7;
  const puffs: Circle[] = [];
  // Puffs along one edge, from (x1, y1) to (x2, y2), with radii between rMin and rMax.
  const edge = (x1: number, y1: number, x2: number, y2: number, rMin: number, rMax: number, bulge = 0) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.round(len / (((rMin + rMax) / 2) * 1.25)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // Bigger in the middle of the top edge, like a cumulus heaping up.
      const mid = Math.sin(Math.PI * t) * bulge;
      const r = rMin + (rMax - rMin) * (0.5 * rand() + 0.5 * mid);
      puffs.push({ cx: x1 + (x2 - x1) * t, cy: y1 + (y2 - y1) * t + (rand() - 0.5) * r * 0.25, r });
    }
  };
  const left = side;
  const right = w - side;
  edge(left + d * 0.3, top, right - d * 0.3, top, d * 0.85, top - 1, 1);
  edge(left, top + d * 0.4, left, h - bottom - d * 0.2, side * 0.75, side - 1);
  edge(right, top + d * 0.4, right, h - bottom - d * 0.2, side * 0.75, side - 1);
  edge(left + d * 0.2, h - bottom, right - d * 0.2, h - bottom, bottom * 0.8, bottom - 1);
  // Keep every puff inside the box.
  for (const c of puffs) {
    c.r = Math.max(1, Math.min(c.r, c.cx - 1, w - 1 - c.cx, c.cy - 1, h - 1 - c.cy));
  }
  return {
    puffs,
    body: { x: left, y: top, w: right - left, h: h - bottom - top, r: d * 0.5 },
  };
}

/**
 * A wide cartoon cumulus: a few big, uneven puffs heaped along the top, a smaller one at each end,
 * and a flat, rounded base.
 */
function cumulus(w: number, h: number, rand: () => number): CloudShape {
  const baseH = h * 0.42;
  const body = { x: h * 0.12, y: h - baseH - 1, w: w - h * 0.24, h: baseH, r: baseH / 2 };
  const puffs: Circle[] = [];
  // Big puffs heaped along the top, tallest a little left of centre.
  const n = clamp(Math.round((w / h) * 2), 3, 7);
  const span = w - h * 0.7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const heap = Math.max(0, 1 - Math.abs(t - 0.42) * 1.5);
    const r = Math.min(h * (0.24 + 0.2 * heap + 0.05 * rand()), (span / (n - 1)) * 0.95 + h * 0.1);
    const cx = h * 0.35 + span * t + (rand() - 0.5) * (span / n) * 0.25;
    const cy = Math.max(r + 1, h * 0.5 - heap * h * 0.12 - rand() * h * 0.04);
    puffs.push({ cx, cy, r });
  }
  // Rounder puffs low on each end and along the base, so it billows all the way round.
  const endR = h * (0.27 + rand() * 0.05);
  puffs.push({ cx: endR + 1, cy: h - endR - 1, r: endR });
  puffs.push({ cx: w - endR - 1, cy: h - endR - 1, r: endR });
  const m = Math.max(1, Math.round(w / (h * 0.45)) - 1);
  for (let i = 1; i < m; i++) {
    const r = h * (0.2 + rand() * 0.05);
    puffs.push({ cx: endR + ((w - 2 * endR) * i) / m, cy: h - r - 1, r });
  }
  for (const c of puffs) {
    c.r = Math.max(1, Math.min(c.r, c.cx - 1, w - 1 - c.cx, c.cy - 1, h - 1 - c.cy));
  }
  return { puffs, body };
}

/** The cloud as SVG: a white rim drawn under the coloured puffs, both inside one group. */
export function cloudSvg(w: number, h: number, seed: string, rim = 1.5): string {
  const { puffs, body } = cloudShape(w, h, seed);
  const shapes = (grow: number) =>
    puffs.map((c) => `<circle cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${(c.r + grow).toFixed(1)}"/>`).join('') +
    `<rect x="${(body.x - grow).toFixed(1)}" y="${(body.y - grow).toFixed(1)}" width="${(body.w + 2 * grow).toFixed(1)}" height="${(body.h + 2 * grow).toFixed(1)}" rx="${body.r}"/>`;
  return `<g class="cloud"><g class="rim">${shapes(rim)}</g><g class="fill">${shapes(0)}</g></g>`;
}

/** How many to-dos in a bubble are still open. */
export function openCount(b: Bubble): number {
  return b.items.filter((i) => !i.done).length;
}

/** Open items first (in their order), then done ones. */
export function sortedItems(items: TodoItem[]): TodoItem[] {
  return [...items.filter((i) => !i.done), ...items.filter((i) => i.done)];
}

export const LIMITS = { title: 80, item: 300, items: 200 };

// ---- Keeping bubbles apart -----------------------------------------------------------------------

/** A bubble's centre (px) and its natural (unscaled) size. */
export interface Placed {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Smallest scale bubbles shrink to before they're allowed to overlap. */
export const MIN_BUBBLE_SCALE = 0.55;

/**
 * The largest scale (up to 1) at which no two bubbles overlap where they are. Pairs that overlap
 * even at the smallest scale (stacked on purpose, say) are left out, since shrinking can't help.
 */
export function fitScale(items: Placed[], gap = 6): number {
  let s = 1;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const need = Math.max(
        Math.abs(a.x - b.x) / ((a.w + b.w) / 2 + gap),
        Math.abs(a.y - b.y) / ((a.h + b.h) / 2 + gap),
      );
      if (need >= MIN_BUBBLE_SCALE) s = Math.min(s, need);
    }
  }
  return Math.max(MIN_BUBBLE_SCALE, s);
}

function rectOf(p: { x: number; y: number }, w: number, h: number): Rect {
  return { x: p.x - w / 2, y: p.y - h / 2, w, h };
}

/**
 * Spread bubbles out evenly around and above the head: start them on a fan around the head (in
 * their current order around it), then nudge them apart until nothing overlaps, staying on screen
 * and off the face and the given areas (buttons). Shrinks them only if they can't all fit.
 * Returns screen-fraction positions and the scale to show them at.
 */
/** The ways Tidy up can arrange bubbles; each tap moves on to the next. */
export const ARRANGEMENTS = ['fan', 'circle', 'rows', 'grid', 'spiral'] as const;
export type Arrangement = (typeof ARRANGEMENTS)[number];

export const ARRANGEMENT_NAMES: Record<Arrangement, string> = {
  fan: 'in a fan',
  circle: 'in a circle',
  rows: 'in rows',
  grid: 'evenly spaced',
  spiral: 'in a spiral',
};

export function tidyLayout(
  items: Placed[],
  vw: number,
  vh: number,
  layout: Layout,
  avoid: Rect[] = [],
  mode: Arrangement = 'fan',
): { scale: number; positions: Map<string, { x: number; y: number }> } {
  const head = headPoint(layout);
  const FACE = headParts(layout.top).face;
  const faceTopLeft = toScreen(layout, FACE.x, FACE.y);
  const face: Rect = {
    ...faceTopLeft,
    w: FACE.w * layout.photo.width * layout.scale,
    h: FACE.h * layout.photo.height * layout.scale,
  };
  const blocked = [face, ...avoid];
  const margin = 18; // room for the × buttons that poke out of each bubble
  // Keep the current order around the head, left to right over the top.
  const ordered = [...items].sort(
    (a, b) => angleOver(a.x - head.x, a.y - head.y) - angleOver(b.x - head.x, b.y - head.y),
  );

  let fallback: { x: number; y: number }[] = [];
  for (let s = 1; s >= MIN_BUBBLE_SCALE - 1e-9; s -= 0.05) {
    const { pts, ok } = spread(ordered, s, vw, vh, head, blocked, margin, mode);
    fallback = pts;
    if (ok) return { scale: s, positions: new Map(ordered.map((b, i) => [b.id, { x: pts[i].x / vw, y: pts[i].y / vh }])) };
  }
  return {
    scale: MIN_BUBBLE_SCALE,
    positions: new Map(ordered.map((b, i) => [b.id, { x: fallback[i].x / vw, y: fallback[i].y / vh }])),
  };
}

/** 0 for straight left of the head, rising over the top to 1 for straight right; below is >1. */
function angleOver(dx: number, dy: number): number {
  let a = Math.atan2(dy, dx); // -PI..PI, negative is above.
  if (a > Math.PI / 2) a -= Math.PI * 2; // lower left wraps round to the start
  return (a + Math.PI) / Math.PI;
}

/**
 * Give each bubble an evenly spaced target on a fan around and above the head, then put it at the
 * free spot nearest its target (no overlap with bubbles already placed or the blocked areas).
 * ok is false if some bubble found no free spot at this scale.
 */
function spread(
  items: Placed[],
  s: number,
  vw: number,
  vh: number,
  head: { x: number; y: number },
  blocked: Rect[],
  margin: number,
  mode: Arrangement = 'fan',
): { pts: { x: number; y: number }[]; ok: boolean } {
  const n = items.length;
  const avgW = items.reduce((t, b) => t + b.w * s, 0) / Math.max(1, n);
  const avgH = items.reduce((t, b) => t + b.h * s, 0) / Math.max(1, n);
  // Room for everyone on one arc, or two staggered arcs when there are many.
  const rings = n > 6 ? 2 : 1;
  const perRing = Math.ceil(n / rings);
  const base = clamp((perRing * (avgW + 16)) / Math.PI / 1.3, avgH * 1.6, Math.min(vw, vh) * 0.42);
  const usableW = vw - margin * 2;
  // Where bubble i is aimed for each arrangement other than the fan.
  const targetFor = (m: Arrangement, i: number): { x: number; y: number } => {
    if (m === 'circle') {
      const R = clamp((n * (avgW + 14)) / (Math.PI * 2 * 1.1), avgH * 1.8, Math.min(vw, vh) * 0.42);
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2 - Math.PI / 2 + Math.PI / n;
      return { x: head.x + Math.cos(a) * R * 1.15, y: head.y + Math.sin(a) * R };
    }
    if (m === 'rows') {
      const cols = Math.max(1, Math.min(n, Math.floor(usableW / (avgW + 14))));
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, n - row * cols);
      const col = i % cols;
      const top = margin + 56 + avgH / 2;
      return { x: vw / 2 + (col - (inRow - 1) / 2) * (avgW + 14), y: top + row * (avgH + 14) };
    }
    if (m === 'grid') {
      // An even grid over the whole screen, filled row by row.
      const cols = Math.max(1, Math.round(Math.sqrt((n * vw) / vh)));
      const rows = Math.ceil(n / cols);
      const cells = [];
      for (let r = 0; r < rows + 1; r++)
        for (let c = 0; c < cols; c++) cells.push({ x: ((c + 0.5) / cols) * vw, y: ((r + 0.5) / (rows + 1)) * vh });
      const free = cells
        .filter((c) => !blocked.some((q) => overlap({ x: c.x - 4, y: c.y - 4, w: 8, h: 8 }, q) > 0))
        .sort((p, q) => p.y - q.y || p.x - q.x);
      return free[i] ?? cells[i % cells.length];
    }
    // Spiral: golden-angle steps outwards from just above the head.
    const golden = Math.PI * (3 - Math.sqrt(5));
    const step = Math.max(avgW, avgH) * 0.62;
    const r = step * (1.3 + Math.sqrt(i + 1) * 1.05);
    const a = -Math.PI / 2 + i * golden;
    return { x: head.x + Math.cos(a) * r * 1.2, y: head.y + Math.sin(a) * r };
  };
  const placed: Rect[] = [];
  const pts: { x: number; y: number }[] = [];
  let ok = true;
  items.forEach((b, i) => {
    const w = b.w * s;
    const h = b.h * s;
    const ring = rings === 2 ? i % 2 : 0;
    const k = rings === 2 ? Math.floor(i / 2) : i;
    const count = rings === 2 ? (ring === 0 ? Math.ceil(n / 2) : Math.floor(n / 2)) : n;
    const f = count === 1 ? 0.5 : (k + (ring ? 0.5 : 0)) / Math.max(1, count - (ring ? 0 : 1));
    const a = Math.PI + Math.min(1, f) * Math.PI;
    const r = base * (ring ? 1.55 : 1);
    const aim = mode === 'fan' ? { x: head.x + Math.cos(a) * r * 1.3, y: head.y + Math.sin(a) * r } : targetFor(mode, i);
    const target = {
      x: clamp(aim.x, margin + w / 2, vw - margin - w / 2),
      y: clamp(aim.y, margin + h / 2, vh - margin - h / 2),
    };
    let best: { x: number; y: number } | null = null;
    let bestCost = Infinity;
    for (let cy = margin + h / 2; cy <= vh - margin - h / 2; cy += 8) {
      for (let cx = margin + w / 2; cx <= vw - margin - w / 2; cx += 8) {
        const rect = { x: cx - w / 2 - 5, y: cy - h / 2 - 5, w: w + 10, h: h + 10 };
        if (blocked.some((q) => overlap(rect, q) > 0) || placed.some((q) => overlap(rect, q) > 0)) continue;
        // Nearest the target, and rather above the head than below it.
        const below = mode === 'fan' || mode === 'rows' ? Math.max(0, cy - head.y) * 0.8 : 0;
        const cost = Math.hypot(cx - target.x, cy - target.y) + below;
        if (cost < bestCost) {
          bestCost = cost;
          best = { x: cx, y: cy };
        }
      }
    }
    if (!best) {
      ok = false;
      best = target;
    }
    // For the fan and rows, far down past the head doesn't count as fitting: better to shrink them
    // a little instead. The other arrangements may go all round.
    if ((mode === 'fan' || mode === 'rows') && best.y > head.y + Math.max(80, vh * 0.12)) ok = false;
    // Too far from where it was meant to go spoils the shape, so shrink and try again.
    if ((mode === 'circle' || mode === 'grid') && Math.hypot(best.x - target.x, best.y - target.y) > Math.max(w, h) * 1.2) ok = false;
    pts.push(best);
    placed.push({ x: best.x - w / 2 - 5, y: best.y - h / 2 - 5, w: w + 10, h: h + 10 });
  });
  return { pts, ok };
}

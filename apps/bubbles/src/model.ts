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
  /** A picture the person chose; without one, it's guessed from the name. */
  icon?: string;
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
export function nextColor(bubbles: Bubble[]): string {
  const counts = PALETTE.map((c) => bubbles.filter((b) => b.color === c).length);
  const min = Math.min(...counts);
  const last = bubbles[bubbles.length - 1]?.color;
  const choices = PALETTE.filter((c, i) => counts[i] === min && c !== last);
  return choices[0] ?? PALETTE[counts.indexOf(min)];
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

/**
 * A cloud outline in pixel units: round puffs of roughly equal size all the way around an
 * ellipse, so small and large clouds look alike.
 */
export function cloudPath(w: number, h: number): string {
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2 - 2;
  const ry = h / 2 - 2;
  const d = clamp(Math.min(w, h) * 0.12, 8, 26);
  const perimeter = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
  const puffs = Math.max(7, Math.round(perimeter / (d * 3)));
  const at = (a: number, r: number) =>
    [cx + Math.cos(a) * (rx - d + r), cy + Math.sin(a) * (ry - d + r)].map((v) => v.toFixed(1)).join(',');
  let path = `M${at(0, 0)}`;
  for (let i = 0; i < puffs; i++) {
    const a1 = ((i + 0.5) / puffs) * Math.PI * 2;
    const a2 = ((i + 1) / puffs) * Math.PI * 2;
    // A quadratic curve peaks halfway to its control point, so 2d puts the puff's top on the ellipse.
    path += ` Q${at(a1, 2 * d)} ${at(a2, 0)}`;
  }
  return path + 'Z';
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

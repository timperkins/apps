// Saved Pixel Art, kept on this device in localStorage so other games can use it.
// Tim's page: "you can use your pixel art as your avatar character or background".
//
// For other games (like Party), read with:
//   import { getAvatarArt, getBackgroundArt, onPixelArtChange } from '../pixel-art/store';
//   getAvatarArt()?.sprite     -> PNG data URL cropped to just the drawn part (transparent around it): use as a character.
//   getBackgroundArt()?.png    -> PNG data URL of the whole 800 x 600 picture (unpainted squares are transparent,
//                                 so draw it over white or any colour you like): use as a background.
// Both return null when the player hasn't picked one.
//
// Party also reads two small ready-made copies, kept in step here:
//   localStorage 'party.pixelAvatar' -> the avatar's drawn part, scaled to fit 64 x 64 (transparent around it)
//   localStorage 'party.pixelBg'     -> the background picture at 400 x 300, unpainted squares white
// Each key is removed when nothing is picked.

export const PIXEL_ART_KEY = 'pixel-art-v1';
export const ART_W = 800;
export const ART_H = 600;
const CHANGE_EVENT = 'pixel-art-change';

export interface PixelArt {
  id: string;
  name: string;
  created: number;
  updated: number;
  /** Whole picture, 800 x 600 PNG data URL. */
  png: string;
  /** Just the drawn part (bounding box of painted squares), PNG data URL. */
  sprite: string;
  /** Size of `sprite` in squares. */
  spriteW: number;
  spriteH: number;
}

interface Saved {
  arts: PixelArt[];
  avatar: string | null;
  background: string | null;
}

function read(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(PIXEL_ART_KEY) || 'null') as Partial<Saved> | null;
    if (s && Array.isArray(s.arts)) return { arts: s.arts, avatar: s.avatar ?? null, background: s.background ?? null };
  } catch { /* broken or missing */ }
  return { arts: [], avatar: null, background: null };
}

/** Throws if the device is out of room. */
function write(s: Saved) {
  localStorage.setItem(PIXEL_ART_KEY, JSON.stringify(s));
  syncParty(s);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Newest first. */
export function listArt(): PixelArt[] {
  return read().arts.slice().sort((a, b) => b.updated - a.updated);
}

export function getArt(id: string): PixelArt | null {
  return read().arts.find((a) => a.id === id) ?? null;
}

export function getAvatarArt(): PixelArt | null {
  const s = read();
  return s.arts.find((a) => a.id === s.avatar) ?? null;
}

export function getBackgroundArt(): PixelArt | null {
  const s = read();
  return s.arts.find((a) => a.id === s.background) ?? null;
}

export const PARTY_AVATAR_KEY = 'party.pixelAvatar';
export const PARTY_BG_KEY = 'party.pixelBg';

/** Rewrites Party's small copies of the avatar and background. */
function syncParty(s: Saved) {
  const av = s.arts.find((a) => a.id === s.avatar);
  const bg = s.arts.find((a) => a.id === s.background);
  if (!av) localStorage.removeItem(PARTY_AVATAR_KEY);
  else scaled(av.sprite, 64, 64, null, (url) => store(PARTY_AVATAR_KEY, url));
  if (!bg) localStorage.removeItem(PARTY_BG_KEY);
  else scaled(bg.png, 400, 300, '#ffffff', (url) => store(PARTY_BG_KEY, url));
}

function store(key: string, url: string) {
  try { localStorage.setItem(key, url); } catch { /* out of room */ }
}

/** Fits a picture inside w x h without smoothing (so squares stay sharp), and only ever shrinks it. */
function scaled(src: string, w: number, h: number, bg: string | null, done: (url: string) => void) {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, w / img.width, h / img.height);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k));
    c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(img, 0, 0, c.width, c.height);
    done(c.toDataURL('image/png'));
  };
  img.src = src;
}

export function avatarId() { return read().avatar; }
export function backgroundId() { return read().background; }

/** Calls `fn` when saved art, the avatar or the background changes (in this tab or another). Returns an unsubscribe. */
export function onPixelArtChange(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === PIXEL_ART_KEY) fn(); };
  window.addEventListener(CHANGE_EVENT, fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, fn);
    window.removeEventListener('storage', onStorage);
  };
}

/** Saves a picture (new when `id` is null). Returns its id. Throws if the device is out of room. */
export function saveArt(id: string | null, name: string, canvas: HTMLCanvasElement): string {
  const s = read();
  const now = Date.now();
  const { sprite, w, h } = cropSprite(canvas);
  const png = canvas.toDataURL('image/png');
  const old = id ? s.arts.find((a) => a.id === id) : undefined;
  if (old) {
    Object.assign(old, { name, updated: now, png, sprite, spriteW: w, spriteH: h });
  } else {
    id = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    s.arts.push({ id, name, created: now, updated: now, png, sprite, spriteW: w, spriteH: h });
  }
  write(s);
  return id!;
}

export function deleteArt(id: string) {
  const s = read();
  s.arts = s.arts.filter((a) => a.id !== id);
  if (s.avatar === id) s.avatar = null;
  if (s.background === id) s.background = null;
  write(s);
}

export function setAvatar(id: string | null) {
  const s = read();
  s.avatar = id;
  write(s);
}

export function setBackground(id: string | null) {
  const s = read();
  s.background = id;
  write(s);
}

/** The painted part of the canvas, cropped to its bounding box. A blank canvas gives a 1 x 1 clear PNG. */
function cropSprite(canvas: HTMLCanvasElement): { sprite: string; w: number; h: number } {
  const ctx = canvas.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  const c = document.createElement('canvas');
  if (x1 < 0) {
    c.width = c.height = 1;
    return { sprite: c.toDataURL('image/png'), w: 1, h: 1 };
  }
  c.width = x1 - x0 + 1;
  c.height = y1 - y0 + 1;
  c.getContext('2d')!.drawImage(canvas, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  return { sprite: c.toDataURL('image/png'), w: c.width, h: c.height };
}

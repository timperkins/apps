// AI-drawn cartoons for bubbles. The app's server (/api/draw) asks Gemini's image model using
// the project's GEMINI_API_KEY secret, after checking the person is signed in and under their
// daily allowance. Each picture is shrunk here to a small transparent PNG and stored on the
// bubble, so it's drawn once, not on every visit.
import { auth } from './firebase';

/**
 * Stored sizes in pixels, largest first: shown at about 64px in a bubble and 100px in an open one,
 * so this stays sharp on high-density screens. A smaller one is used if the PNG would be too big
 * for the bubble's document (firestore.rules allows 100,000 characters).
 */
const SIZES = [200, 168, 140, 112];
const MAX_CHARS = 95_000;

/**
 * Sent with each drawing request. The server refuses requests without it, so a page still open
 * from an older version (which redrew pictures whose style it didn't know) can't redraw them.
 */
const DRAW_CLIENT = '2';

/** Draw a cartoon for a bubble's name; resolves with a small PNG data URL. */
export async function drawArt(name: string, description?: string): Promise<string> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in first.');
  const res = await fetch('/api/draw', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'x-bubbles-client': DRAW_CLIENT },
    body: JSON.stringify({ name, description }),
  });
  const body = (await res.json().catch(() => ({}))) as { mimeType?: string; data?: string; error?: string };
  if (!res.ok || !body.data) throw new Error(body.error ?? `The drawing server answered ${res.status}.`);
  return fitPicture(`data:${body.mimeType ?? 'image/png'};base64,${body.data}`);
}

/**
 * Turn the white background transparent, crop to the drawing itself, and centre it in a square
 * without stretching (the model doesn't always answer with a square picture).
 */
export async function fitPicture(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  // Work at up to 512px on the long side, keeping the picture's own shape.
  const k = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d', { willReadFrequently: true })!;
  wctx.imageSmoothingQuality = 'high';
  wctx.drawImage(img, 0, 0, w, h);
  const data = wctx.getImageData(0, 0, w, h);
  clearBackground(data.data, w, h);
  wctx.putImageData(data, 0, 0);
  const box = contentBox(data.data, w, h) ?? { x: 0, y: 0, w, h };

  let url = '';
  for (const size of SIZES) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    // Fit the drawing in the square with a little room round it.
    const fit = (size * 0.9) / Math.max(box.w, box.h);
    const dw = box.w * fit;
    const dh = box.h * fit;
    ctx.drawImage(work, box.x, box.y, box.w, box.h, (size - dw) / 2, (size - dh) / 2, dw, dh);
    url = canvas.toDataURL('image/png');
    if (url.length <= MAX_CHARS) return url;
  }
  return url;
}

/** The bounding box of pixels that aren't (nearly) transparent. */
export function contentBox(px: Uint8ClampedArray, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Make near-white pixels that touch the edge transparent (a flood fill from the border), with a
 * soft edge, leaving white parts inside the drawing alone.
 */
export function clearBackground(px: Uint8ClampedArray, w: number, h: number): void {
  const light = (i: number) => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    seen[i] = 1;
    const l = light(i);
    if (l < 215) continue;
    // Fade from fully clear (pure white) to solid (light grey), which smooths the outline.
    px[i * 4 + 3] = Math.round(Math.min(px[i * 4 + 3], ((255 - l) / 40) * 255));
    const x = i % w;
    const y = (i - x) / w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
}

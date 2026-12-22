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

/** Draw a cartoon for a bubble's name; resolves with a small PNG data URL. */
export async function drawArt(name: string, description?: string): Promise<string> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in first.');
  const res = await fetch('/api/draw', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ name, description }),
  });
  const body = (await res.json().catch(() => ({}))) as { mimeType?: string; data?: string; error?: string };
  if (!res.ok || !body.data) throw new Error(body.error ?? `The drawing server answered ${res.status}.`);
  return shrink(`data:${body.mimeType ?? 'image/png'};base64,${body.data}`);
}

/** Scale down and turn the white background transparent. */
async function shrink(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  let url = '';
  for (const size of SIZES) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size);
    clearBackground(data.data, size, size);
    ctx.putImageData(data, 0, 0);
    url = canvas.toDataURL('image/png');
    if (url.length <= MAX_CHARS) return url;
  }
  return url;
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

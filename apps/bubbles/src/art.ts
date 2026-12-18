// AI-drawn cartoons for bubbles, made in the browser with Firebase AI Logic (Gemini's image
// model, billed to the Firebase project). Each picture is shrunk to a small transparent PNG and
// stored on the bubble, so it's drawn once, not on every visit.
import { GoogleAIBackend, ResponseModality, getAI, getGenerativeModel } from 'firebase/ai';
import { app } from './firebase';

const MODEL = 'gemini-3.1-flash-image';
/** Stored size in pixels (shown at about 36px, so this stays sharp on high-density screens). */
const SIZE = 112;

let model: ReturnType<typeof getGenerativeModel> | null = null;

function imageModel() {
  model ??= getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), {
    model: MODEL,
    generationConfig: { responseModalities: [ResponseModality.IMAGE] },
  });
  return model;
}

export function artPrompt(name: string, description?: string): string {
  return [
    description
      ? `A single cute, simple cartoon icon of: ${description}. It stands for "${name}", a category of things to do in someone's life.`
      : `A single cute, simple cartoon icon that represents "${name}", as a category of things to do in someone's life.`,
    'Friendly sticker style: bold rounded shapes, thick soft dark outline, flat warm muted colours.',
    'One object or scene, centred, filling most of the frame.',
    'Plain pure white background. No text, letters, numbers or borders.',
  ].join(' ');
}

/** Draw a cartoon for a bubble's name; resolves with a small PNG data URL. */
export async function drawArt(name: string, description?: string): Promise<string> {
  const result = await imageModel().generateContent(artPrompt(name, description));
  const part = result.response.inlineDataParts()?.[0]?.inlineData;
  if (!part) throw new Error('No picture came back.');
  return shrink(`data:${part.mimeType};base64,${part.data}`);
}

/** Scale to SIZE and turn the white background transparent. */
async function shrink(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  const data = ctx.getImageData(0, 0, SIZE, SIZE);
  clearBackground(data.data, SIZE, SIZE);
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL('image/png');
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

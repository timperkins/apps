// The pilot's face: take a photo with the front camera and turn it into five
// different pictures to pick from. Without a camera, pick one of five faces.

import { icon } from './icons';

const SIZE = 240;

export async function openCamera(video: HTMLVideoElement): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
      audio: false,
    });
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
    return stream;
  } catch {
    return null;
  }
}

export function closeCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

/** Grabs a square, mirrored frame from the video (so it looks like a mirror). */
export function snap(video: HTMLVideoElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const vw = video.videoWidth || SIZE;
  const vh = video.videoHeight || SIZE;
  const side = Math.min(vw, vh);
  g.translate(SIZE, 0);
  g.scale(-1, 1);
  g.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return c;
}

type PixelFn = (r: number, g: number, b: number) => [number, number, number];

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

const FILTERS: { name: string; fn: PixelFn | null; tint?: string }[] = [
  { name: 'Normal', fn: null },
  {
    name: 'Black & white',
    fn: (r, g, b) => {
      const y = clamp((0.3 * r + 0.59 * g + 0.11 * b - 128) * 1.25 + 128);
      return [y, y, y];
    },
  },
  {
    name: 'Sunny',
    fn: (r, g, b) => [clamp(r * 1.15 + 25), clamp(g * 1.02 + 12), clamp(b * 0.75)],
  },
  {
    name: 'Comic',
    fn: (r, g, b) => {
      const q = (v: number) => Math.round(v / 64) * 64;
      const y = (r + g + b) / 3;
      const sat = (v: number) => clamp(y + (v - y) * 1.8);
      return [clamp(q(sat(r))), clamp(q(sat(g))), clamp(q(sat(b)))];
    },
  },
  {
    name: 'Alien',
    fn: (r, g, b) => [clamp(b * 0.6), clamp(r * 1.1 + 30), clamp(g * 0.7)],
  },
];

/** Five different pictures made from one photo, as JPEG data URLs. */
export function makeVariants(src: HTMLCanvasElement): { name: string; url: string }[] {
  const base = src.getContext('2d')!.getImageData(0, 0, SIZE, SIZE);
  return FILTERS.map(({ name, fn }) => {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d')!;
    const img = new ImageData(new Uint8ClampedArray(base.data), SIZE, SIZE);
    if (fn) {
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const [r, gg, b] = fn(d[i], d[i + 1], d[i + 2]);
        d[i] = r;
        d[i + 1] = gg;
        d[i + 2] = b;
      }
    }
    g.putImageData(img, 0, 0);
    return { name, url: c.toDataURL('image/jpeg', 0.8) };
  });
}

/** Faces to pick when there is no camera. */
export function fallbackFaces(): { name: string; url: string }[] {
  const faces: [string, string, string][] = [
    ['Happy kid', '🧒', '#ffe08a'],
    ['Puppy', '🐶', '#b9e4ff'],
    ['Kitty', '🐱', '#ffd1e8'],
    ['Robot', '🤖', '#d7dbe0'],
    ['Alien', '👽', '#c6f5c0'],
  ];
  return faces.map(([name, emoji, bg]) => {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d')!;
    const sky = g.createRadialGradient(SIZE * 0.4, SIZE * 0.3, 10, SIZE / 2, SIZE / 2, SIZE * 0.75);
    sky.addColorStop(0, bg);
    sky.addColorStop(1, '#2a3440');
    g.fillStyle = sky;
    g.fillRect(0, 0, SIZE, SIZE);
    icon(g, emoji, SIZE / 2, SIZE * 0.53, SIZE * 0.78);
    return { name, url: c.toDataURL('image/png') };
  });
}

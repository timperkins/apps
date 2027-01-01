// Texture packs, bought once with O-coins in the shop (shop.ts). Tim's page: "you use O-coins for bonus stuff (new
// texture packs…)". One pack is on at a time, in every game: a 3D game gets it painted on everything (packs3d.ts), any
// other game gets a see-through pattern over the picture.
import { owned, saveShop, shop } from './boosts';
import { realNow } from './mods/clock';

export interface Pack { id: string; icon: string; name: string; note: string; price: number; /** For 3D games, see packs3d.ts. */ glsl: string; /** For flat games: one tile, and how strong. */ tile: string; size: number; fade: number }

const svg = (n: number, body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 ${n} ${n}">${body}</svg>`)}")`;
const LUM = 'dot(c, vec3(0.3, 0.59, 0.11))';
const squares = (n: number) => Array.from({ length: n * n }, (_, i) => {
  const v = (Math.sin(i * 91.7) * 4375.5) % 1;
  return `<rect x="${(i % n) * 6}" y="${Math.floor(i / n) * 6}" width="6" height="6" fill="${v > 0 ? '#fff' : '#000'}" opacity="${Math.abs(v) * 0.7}"/>`;
}).join('');

export const PACKS: Pack[] = [
  { id: 'toy', icon: '🧱', name: 'Toy blocks', note: 'Everything is built from little bricks with studs.', price: 100, size: 32, fade: 0.5,
    glsl: `vec2 g = fract(u * 2.0) - 0.5; float r = length(g); float e = max(abs(g.x), abs(g.y));
      c *= mix(1.0, (r < 0.3 ? 1.14 : 0.94) * (1.0 - 0.35 * smoothstep(0.45, 0.49, e)) * (1.0 + 0.45 * smoothstep(0.05, 0.0, abs(r - 0.3)) * sign(g.y - g.x)), f);`,
    tile: svg(32, '<rect width="32" height="32" fill="none" stroke="#000" stroke-width="2" opacity=".7"/><circle cx="17" cy="17" r="9" fill="#000" opacity=".6"/><circle cx="16" cy="16" r="9" fill="#fff" opacity=".8"/>') },
  { id: 'pixel', icon: '👾', name: 'Pixel', note: 'Chunky squares, like a game from 1985.', price: 120, size: 48, fade: 0.45,
    glsl: `vec2 q = floor(u * 8.0); float h = fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.5); c = mix(c, floor(c * 10.0 + h) / 10.0 * (0.78 + 0.44 * h), f);`,
    tile: svg(48, squares(8)) },
  { id: 'wood', icon: '🪵', name: 'Wood', note: 'Carved out of planks.', price: 140, size: 64, fade: 0.55,
    glsl: `float p = floor(u.y * 2.0); float w = sin(u.x * 3.0 + p * 9.0) * 0.8 + sin(u.x * 1.3 + p * 4.0); float g = sin((u.y * 2.0 - p) * 22.0 + w * 2.0);
      vec3 w3 = vec3(0.62, 0.34, 0.14) * (0.35 + 1.5 * ${LUM}); c = mix(c, w3, 0.45); c *= mix(1.0, (0.86 + 0.14 * g) * (1.0 - 0.5 * smoothstep(0.46, 0.5, abs(fract(u.y * 2.0) - 0.5))), f);`,
    tile: svg(64, '<rect width="64" height="64" fill="#a5642a" opacity=".55"/><path d="M0 1H64M0 33H64" stroke="#2b1405" stroke-width="2"/><path d="M0 9Q16 4 32 9T64 9M0 17Q16 24 32 17T64 17M0 25Q16 21 32 25T64 25M0 42Q16 48 32 42T64 42M0 50Q16 44 32 50T64 50M0 58Q16 62 32 58T64 58" fill="none" stroke="#3d1f08" stroke-width="1.6" opacity=".7"/>') },
  { id: 'comic', icon: '💥', name: 'Comic book', note: 'Printed dots and bright ink.', price: 160, size: 12, fade: 0.45,
    glsl: `float l = ${LUM}; c = mix(vec3(l), c, 1.35); vec2 g = fract(mat2(0.707, -0.707, 0.707, 0.707) * u * 6.0) - 0.5; float r = 0.42 - 0.3 * clamp(l, 0.0, 1.0);
      c = max(c, 0.0) * mix(1.0, mix(0.62, 1.12, smoothstep(r - 0.06, r + 0.06, length(g))), f);`,
    tile: svg(12, '<circle cx="3" cy="3" r="2.2" fill="#000"/><circle cx="9" cy="9" r="2.2" fill="#000"/>') },
  { id: 'candy', icon: '🍭', name: 'Candy', note: 'Pink and white sugar stripes.', price: 180, size: 40, fade: 0.4,
    glsl: `float s = smoothstep(0.44, 0.5, abs(fract((u.x + u.y) * 1.5) - 0.5) * 2.0); vec3 k = mix(vec3(1.0, 0.32, 0.55), vec3(1.0, 0.93, 0.96), s) * (0.3 + 0.9 * ${LUM}); c = mix(c, k, 0.2 + 0.3 * f);`,
    tile: svg(40, '<rect width="40" height="40" fill="#fff"/><path d="M-10 10L10 -10M-10 50L50 -10M30 50L50 30" stroke="#ff4f93" stroke-width="14"/>') },
  { id: 'knit', icon: '🧶', name: 'Knitted', note: 'Grandma made the whole game.', price: 220, size: 16, fade: 0.55,
    glsl: `vec2 q = u * vec2(6.0, 7.0); float s = abs(fract(q.x) - 0.5) * 2.0; float r = fract(q.y + s * 0.7); float y = sin(r * 3.1416); c *= mix(1.0, (0.55 + 0.6 * sqrt(y)) * (0.75 + 0.35 * sin(s * 3.1416)), f);`,
    tile: svg(16, '<path d="M1 2Q7 5 8 13Q2 11 1 2M15 2Q9 5 8 13Q14 11 15 2" fill="#fff" opacity=".8"/><path d="M0 9L8 16L16 9M8 0V16" fill="none" stroke="#000" stroke-width="1.6"/>') },
  { id: 'galaxy', icon: '🌌', name: 'Galaxy', note: 'Made of stars and purple space.', price: 300, size: 96, fade: 0.6,
    glsl: `float l = ${LUM}; float n = sin(u.x * 1.7 + sin(u.y * 2.3)) * sin(u.y * 1.9 + sin(u.x * 1.1)); c = mix(c, mix(vec3(0.10, 0.05, 0.32), vec3(0.45, 0.12, 0.55), 0.5 + 0.5 * n) * (0.5 + 1.6 * l), 0.6);
      vec2 q = floor(u * 5.0), g = fract(u * 5.0) - 0.5; float h = fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5); c += f * step(0.8, h) * smoothstep(0.03 + 0.12 * fract(h * 57.0), 0.0, length(g)) * vec3(0.9, 0.95, 1.0);`,
    tile: svg(96, '<rect width="96" height="96" fill="#3a1470" opacity=".75"/><g fill="#fff"><circle cx="12" cy="16" r="1.8"/><circle cx="40" cy="30" r="1"/><circle cx="70" cy="12" r="1.4"/><circle cx="86" cy="50" r="2"/><circle cx="26" cy="60" r="1.5"/><circle cx="56" cy="72" r="2.2"/><circle cx="10" cy="86" r="1"/><circle cx="78" cy="86" r="1.2"/></g>') },
  { id: 'gold', icon: '🏆', name: 'Solid gold', note: 'Shiny. For players with a lot of O-coins.', price: 400, size: 48, fade: 0.6,
    glsl: `float l = ${LUM}; vec2 g = fract(u * 3.0) - 0.5; float b = 1.0 - 0.3 * smoothstep(0.3, 0.7, length(g)); float s = smoothstep(0.94, 1.0, sin((u.x - u.y) * 2.2)); c = mix(c, mix(vec3(0.30, 0.13, 0.01), vec3(1.0, 0.72, 0.18), sqrt(clamp(l, 0.0, 1.0))), 0.7) * mix(1.0, b, f) + s * f * vec3(0.25, 0.2, 0.08);`,
    tile: svg(48, '<rect width="48" height="48" fill="#f5b21e"/><path d="M-6 30L30 -6M18 54L54 18" stroke="#fff3b8" stroke-width="5"/><path d="M0 48L48 0" stroke="#8a5200" stroke-width="3"/>') },
];

export const packOn = () => PACKS.find((p) => p.id === shop().pack && shop().packs.includes(p.id));
export function wearPack(id: string) { if (!id || owned(id)) { const s = shop(); s.pack = id; saveShop(s); } }

let threeD: typeof import('./packs3d') | null = null, painted = '';
/** Before a game starts: gets the 3D half ready. Changing packs in the middle of a 3D game shows the next time it opens. */
export async function readyPack() {
  const p = packOn();
  if (!p && !threeD) return;
  try { threeD ??= await import('./packs3d'); } catch { return; } // offline: play without it
  painted = p?.id ?? '';
  threeD.paint3d(p?.glsl ?? null);
}

let layer: HTMLElement | null = null, look = 0, opened = 0;
/** The flat half: a pattern over the picture, unless the game turns out to be 3D. */
function cover() {
  const p = packOn(), is3d = !!painted && !!threeD?.used3d();
  // give a 3D game a moment to show itself, so the pattern doesn't blink on and off
  if (!p || is3d || (painted && realNow() - opened < 1500)) { layer?.remove(); layer = null; return; }
  if (layer?.dataset.pack === p.id) return;
  layer?.remove();
  layer = document.createElement('div');
  layer.className = 'pack-layer';
  layer.dataset.pack = p.id;
  layer.style.cssText = `background-image:${p.tile};background-size:${p.size}px;opacity:${p.fade}`;
  document.body.appendChild(layer);
}
export function packFor() { packGone(); opened = realNow(); cover(); look = window.setInterval(cover, 500); }
export function packGone() { clearInterval(look); layer?.remove(); layer = null; }

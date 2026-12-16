// Tim's page: "in tanks add a thing so you can customize your tank's look".
// A look is paint + pattern + treads + hat, packed into one number so it fits in the roster.
// In battles your body keeps its team color (so you can tell friends from enemies);
// the pattern is drawn in your paint color, and in space (the lobby) the whole tank is your paint.

export interface Look { paint: number; pattern: number; tread: number; hat: number }

export const PAINTS: { name: string; c: string; d: string }[] = [
  { name: 'Blue', c: '#2f7df6', d: '#1a4fa8' },
  { name: 'Red', c: '#e8413c', d: '#9c2522' },
  { name: 'Green', c: '#2ecc71', d: '#1b7f45' },
  { name: 'Yellow', c: '#ffd23f', d: '#b08a0c' },
  { name: 'Orange', c: '#ff8a1f', d: '#a5520a' },
  { name: 'Purple', c: '#9b59b6', d: '#5e2d73' },
  { name: 'Pink', c: '#ff6fb5', d: '#b02e6f' },
  { name: 'Teal', c: '#1abc9c', d: '#0e7462' },
  { name: 'White', c: '#f4f4f4', d: '#9a9a9a' },
  { name: 'Black', c: '#3b3b44', d: '#121216' },
  { name: 'Brown', c: '#9b6a3c', d: '#5a3a1c' },
  { name: 'Gold', c: '#e6b422', d: '#8a6a0a' },
];
export const PATTERNS = ['None', 'Stripes', 'Spots', 'Camo', 'Flames', 'Stars', 'Checkers', 'Lightning', 'Hearts', 'Tiger'] as const;
export const TREADS: { name: string; c: string; d: string; l: string }[] = [
  { name: 'Gray', c: '#3a3a44', d: '#17171d', l: '#5c5c68' },
  { name: 'Black', c: '#1d1d22', d: '#000', l: '#3a3a42' },
  { name: 'Brown', c: '#5a3b22', d: '#2a1a0c', l: '#7d5634' },
  { name: 'Red', c: '#8f2420', d: '#4a0f0c', l: '#c0423a' },
  { name: 'Blue', c: '#24418f', d: '#0f1f4a', l: '#4566c0' },
  { name: 'Gold', c: '#a8841a', d: '#5a440a', l: '#e0b93a' },
  { name: 'Rainbow', c: '#444', d: '#111', l: '#fff' },
];
export const HATS = [
  { name: 'None', icon: '—' }, { name: 'Crown', icon: '👑' }, { name: 'Cap', icon: '🧢' }, { name: 'Top hat', icon: '🎩' },
  { name: 'Party hat', icon: '🥳' }, { name: 'Horns', icon: '😈' }, { name: 'Flag', icon: '🚩' }, { name: 'Antenna', icon: '📡' },
  { name: 'Bow', icon: '🎀' }, { name: 'Cowboy hat', icon: '🤠' }, { name: 'Halo', icon: '😇' }, { name: 'Propeller', icon: '🌀' },
];

export const DEFAULT_LOOK: Look = { paint: 0, pattern: 0, tread: 0, hat: 0 };
const clampI = (v: unknown, n: number) => { const x = Math.floor(Number(v)); return Number.isFinite(x) && x >= 0 && x < n ? x : 0; };
export const fixLook = (l: Partial<Look> | undefined): Look => ({
  paint: clampI(l?.paint, PAINTS.length), pattern: clampI(l?.pattern, PATTERNS.length), tread: clampI(l?.tread, TREADS.length), hat: clampI(l?.hat, HATS.length),
});
export const packLook = (l: Look) => l.paint + l.pattern * 16 + l.tread * 256 + l.hat * 4096;
export const unpackLook = (n: number): Look => fixLook({ paint: n & 15, pattern: (n >> 4) & 15, tread: (n >> 8) & 15, hat: (n >> 12) & 15 });
/** Bots get a random look so the arena is colorful. */
export const randomLook = (): number => packLook({
  paint: Math.floor(Math.random() * PAINTS.length), pattern: Math.floor(Math.random() * PATTERNS.length),
  tread: Math.floor(Math.random() * TREADS.length), hat: Math.random() < 0.6 ? 1 + Math.floor(Math.random() * (HATS.length - 1)) : 0,
});

const LOOK_KEY = 'tanks-look';
export function loadLook(): Look {
  try { return fixLook(JSON.parse(localStorage.getItem(LOOK_KEY) || '{}') as Partial<Look>); } catch { return { ...DEFAULT_LOOK }; }
}
export function saveLook(l: Look) { try { localStorage.setItem(LOOK_KEY, JSON.stringify(l)); } catch { /* private mode */ } }

const star = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
};
const heart = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number) => {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.8);
  ctx.bezierCurveTo(x - s * 1.4, y - s * 0.2, x - s * 0.6, y - s * 1.2, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.4, y - s * 0.2, x, y + s * 0.8);
  ctx.fill();
};

/** The pattern on the body, in the tank's own frame (pointing right). Call with the body shape as the clip. */
export function drawPattern(ctx: CanvasRenderingContext2D, pattern: number, R: number, c: string, d: string, seed: number) {
  const w = R * 1.7, h = R * 1.24, x0 = -w / 2, y0 = -h / 2;
  ctx.fillStyle = c; ctx.strokeStyle = c;
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  switch (PATTERNS[pattern]) {
    case 'Stripes': for (let x = x0 - h; x < -x0; x += R * 0.42) { ctx.beginPath(); ctx.moveTo(x, y0 + h); ctx.lineTo(x + h, y0); ctx.lineTo(x + h + R * 0.18, y0); ctx.lineTo(x + R * 0.18, y0 + h); ctx.fill(); } break;
    case 'Spots': for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(x0 + rnd() * w, y0 + rnd() * h, R * (0.1 + rnd() * 0.12), 0, Math.PI * 2); ctx.fill(); } break;
    case 'Camo': for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? c : d;
      const cx = x0 + rnd() * w, cy = y0 + rnd() * h;
      ctx.beginPath();
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, rr = R * (0.18 + rnd() * 0.16); ctx.lineTo(cx + Math.cos(a) * rr * 1.4, cy + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    } break;
    case 'Flames': for (const side of [-1, 1]) {
      // flames are always fire colored, with your paint as the outline
      ctx.fillStyle = '#ff7a1a'; ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, side * h * 0.5);
      for (let i = 0; i <= 8; i++) { const x = x0 + (i / 8) * w * 0.9; ctx.lineTo(x, side * (h * 0.5 - (i % 2 ? R * 0.42 * (1 - i / 10) : R * 0.12))); }
      ctx.lineTo(x0 + w * 0.9, side * h * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(x0, side * h * 0.5);
      for (let i = 0; i <= 6; i++) { const x = x0 + (i / 6) * w * 0.6; ctx.lineTo(x, side * (h * 0.5 - (i % 2 ? R * 0.26 * (1 - i / 8) : R * 0.06))); }
      ctx.lineTo(x0 + w * 0.6, side * h * 0.5); ctx.closePath(); ctx.fill();
    } break;
    case 'Stars': for (let i = 0; i < 5; i++) star(ctx, x0 + R * 0.25 + rnd() * (w - R * 0.5), y0 + R * 0.2 + rnd() * (h - R * 0.4), R * 0.15); break;
    case 'Checkers': { const k = R * 0.31; for (let i = 0; i * k < w; i++) for (let j = 0; j * k < h; j++) if ((i + j) % 2) ctx.fillRect(x0 + i * k, y0 + j * k, k, k); break; }
    case 'Lightning': ctx.lineWidth = R * 0.14; ctx.lineJoin = 'miter'; ctx.beginPath(); ctx.moveTo(x0, 0);
      for (let i = 1; i <= 6; i++) ctx.lineTo(x0 + (i / 6) * w, (i % 2 ? -1 : 1) * h * 0.22); ctx.stroke(); break;
    case 'Hearts': for (let i = 0; i < 5; i++) heart(ctx, x0 + R * 0.25 + rnd() * (w - R * 0.5), y0 + R * 0.25 + rnd() * (h - R * 0.5), R * 0.13); break;
    case 'Tiger': ctx.fillStyle = d; for (let i = 0; i < 6; i++) {
      const x = x0 + (i + 0.5) * (w / 6);
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x - R * 0.08, side * h * 0.5); ctx.lineTo(x + R * 0.08, side * h * 0.5); ctx.lineTo(x + R * 0.03, side * h * (0.05 + rnd() * 0.15)); ctx.closePath(); ctx.fill(); }
    } break;
  }
}

/** Tread colors; Rainbow cycles. */
export function treadColors(tread: number, time: number) {
  const t = TREADS[tread] ?? TREADS[0];
  if (t.name !== 'Rainbow') return t;
  const h = (time * 90) % 360;
  return { name: t.name, c: `hsl(${h},70%,45%)`, d: `hsl(${h},70%,22%)`, l: `hsl(${(h + 60) % 360},80%,70%)` };
}

/** A hat sitting on the turret, drawn upright (not turned with the tank) so it always looks like a hat. */
export function drawHat(ctx: CanvasRenderingContext2D, hat: number, R: number, paint: string, time: number) {
  const name = HATS[hat]?.name;
  if (!name || name === 'None') return;
  const y = -R * 0.42;
  ctx.save();
  ctx.translate(0, y);
  ctx.lineWidth = 2; ctx.strokeStyle = '#222'; ctx.lineJoin = 'round';
  const s = R * 0.5;
  switch (name) {
    case 'Crown':
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(-s, -s * 0.9); ctx.lineTo(-s * 0.5, -s * 0.4); ctx.lineTo(0, -s * 1.1);
      ctx.lineTo(s * 0.5, -s * 0.4); ctx.lineTo(s, -s * 0.9); ctx.lineTo(s, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8413c'; ctx.beginPath(); ctx.arc(0, -s * 0.3, s * 0.15, 0, Math.PI * 2); ctx.fill(); break;
    case 'Cap':
      ctx.fillStyle = paint; ctx.beginPath(); ctx.arc(0, 0, s * 0.8, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(s * 0.85, 0, s * 0.6, s * 0.16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break;
    case 'Top hat':
      ctx.fillStyle = '#1b1b22'; ctx.beginPath(); ctx.ellipse(0, 0, s * 1.05, s * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.rect(-s * 0.6, -s * 1.3, s * 1.2, s * 1.3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = paint; ctx.fillRect(-s * 0.6, -s * 0.45, s * 1.2, s * 0.25); break;
    case 'Party hat':
      ctx.fillStyle = paint; ctx.beginPath(); ctx.moveTo(-s * 0.65, 0); ctx.lineTo(0, -s * 1.6); ctx.lineTo(s * 0.65, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-s * 0.2 + i * s * 0.2, -s * (0.3 + i * 0.4), s * 0.1, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, -s * 1.6, s * 0.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break;
    case 'Horns':
      ctx.fillStyle = '#e8413c';
      for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(k * s * 0.4, 0); ctx.quadraticCurveTo(k * s * 1.1, -s * 0.4, k * s * 0.9, -s * 1.2); ctx.quadraticCurveTo(k * s * 0.7, -s * 0.4, k * s * 0.05, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      break;
    case 'Flag': {
      ctx.strokeStyle = '#555'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 2.2); ctx.stroke();
      const wv = Math.sin(time * 6) * s * 0.15;
      ctx.fillStyle = paint; ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -s * 2.2); ctx.quadraticCurveTo(s * 0.6, -s * 2.2 + wv, s * 1.3, -s * 1.9); ctx.quadraticCurveTo(s * 0.6, -s * 1.5 - wv, 0, -s * 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'Antenna':
      ctx.strokeStyle = '#666'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.sin(time * 4) * s * 0.4, -s, 0, -s * 1.8); ctx.stroke();
      ctx.fillStyle = Math.sin(time * 5) > 0 ? '#ff3b3b' : '#ffd23f'; ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, -s * 1.8, s * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break;
    case 'Bow':
      ctx.fillStyle = '#ff6fb5';
      for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -s * 0.3); ctx.lineTo(k * s * 0.9, -s * 0.8); ctx.lineTo(k * s * 0.9, s * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, -s * 0.3, s * 0.22, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break;
    case 'Cowboy hat':
      ctx.fillStyle = '#9b6a3c'; ctx.beginPath(); ctx.moveTo(-s * 1.3, -s * 0.1); ctx.quadraticCurveTo(0, s * 0.35, s * 1.3, -s * 0.1); ctx.quadraticCurveTo(0, s * 0.05, -s * 1.3, -s * 0.1); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.6, 0); ctx.lineTo(-s * 0.5, -s * 0.9); ctx.quadraticCurveTo(0, -s * 0.6, s * 0.5, -s * 0.9); ctx.lineTo(s * 0.6, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = paint; ctx.fillRect(-s * 0.58, -s * 0.3, s * 1.16, s * 0.18); break;
    case 'Halo':
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(0, -s * 1.1 + Math.sin(time * 3) * 2, s * 0.9, s * 0.3, 0, 0, Math.PI * 2); ctx.stroke(); break;
    case 'Propeller':
      ctx.fillStyle = paint; ctx.beginPath(); ctx.arc(0, 0, s * 0.75, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#444'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -s * 0.75); ctx.lineTo(0, -s * 1.15); ctx.stroke();
      { const k = Math.cos(time * 20); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, -s * 1.2, s * 1.1 * Math.abs(k) + 2, s * 0.14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      break;
  }
  ctx.restore();
}

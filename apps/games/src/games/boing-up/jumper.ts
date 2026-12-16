// The jumper, drawn on a canvas in parts (Tim's page: "it should all be made in parts: head, hair, body and legs",
// with "little more legs"). It uses the same blocky layout as My Character's picture (src/hub/character.ts,
// viewBox 0 -8 100 128) so everything you pick there shows up here, but the legs are longer and each part moves:
// the legs squash when you land, the arms go up while you fly, and the cape flaps.
import { DEFAULT_CHARACTER, getCharacter, shade, type Character } from '../../hub/character';

const SAVE_KEY = 'character-v1';

/** Tim's drawing: a blocky guy with wavy hair. Used until you make your own in My Character. */
export const JUMPER_DEFAULT: Character = { ...DEFAULT_CHARACTER, hair: 'wavy', shirtColor: '#e0443c', pantsColor: '#2c3e66' };

export function hasOwnCharacter() {
  try { return localStorage.getItem(SAVE_KEY) !== null; } catch { return false; }
}

export function myJumper(): Character {
  return hasOwnCharacter() ? getCharacter() : { ...JUMPER_DEFAULT };
}

export interface Pose {
  /** 0 standing, 1 fully squashed (just landed). */
  squash?: number;
  /** 0 arms down, 1 arms straight up. */
  arms?: number;
  /** 1 faces right, -1 faces left. */
  facing?: number;
  /** Seconds, for the cape and hair wiggle. */
  t?: number;
  /** Knocked out: X eyes. */
  ko?: boolean;
}

/** Feet bottom in the character's own units. The picture is about 124 units tall and 100 wide. */
const FEET = 116;
/** How tall the jumper is, in its own units, from feet to the top of the head. */
export const JUMPER_HEIGHT = FEET - 10;

/**
 * Draws the jumper with its feet at (0, 0). `size` is how tall it is on screen (feet to top of head),
 * so a size of 64 draws a jumper 64 pixels tall.
 */
export function drawJumper(ctx: CanvasRenderingContext2D, c: Character, size: number, pose: Pose = {}) {
  const squash = Math.max(0, Math.min(1, pose.squash ?? 0));
  const arms = Math.max(0, Math.min(1, pose.arms ?? 0));
  const t = pose.t ?? 0;
  const k = size / JUMPER_HEIGHT;
  ctx.save();
  ctx.scale((pose.facing ?? 1) < 0 ? -k : k, k);
  ctx.translate(-50, -FEET);
  ctx.lineJoin = 'round';

  const R = (x: number, y: number, w: number, h: number, fill: string, r = 0) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (r) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fill();
  };
  const P = (d: string, fill: string | null, stroke?: string, lw = 1) => {
    const p = new Path2D(d);
    if (fill) { ctx.fillStyle = fill; ctx.fill(p); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(p); }
  };
  const C = (x: number, y: number, r: number, fill: string, stroke?: string, lw = 1) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };

  const sk = c.skin, s = c.shirtColor, p = c.pantsColor, hc = c.hairColor;
  // The upper body sits on the legs; squashing shortens the legs and drops everything above them.
  const legTop = 74 + squash * 16;
  const drop = squash * 16;

  // ---------- cape (behind everything) ----------
  if (c.cape !== 'none') {
    const long = c.cape === 'long';
    const flap = Math.sin(t * 9) * 4 + arms * 8;
    const bottom = (long ? 112 : 92);
    P(`M32 ${44 + drop} L68 ${44 + drop} L${(long ? 76 : 72) + flap} ${bottom} L${(long ? 24 : 28) + flap} ${bottom} Z`, shade(c.capeColor, -0.12), shade(c.capeColor, -0.35), 1.5);
  }

  // ---------- legs ("little more legs") ----------
  const legH = 110 - legTop;
  if (c.pants === 'skirt') {
    R(38, legTop + 2, 9, legH - 2, sk);
    R(53, legTop + 2, 9, legH - 2, sk);
  } else {
    R(38, legTop, 10, legH, c.pants === 'shorts' ? sk : p);
    R(52, legTop, 10, legH, c.pants === 'shorts' ? sk : p);
    if (c.pants === 'shorts') { R(38, legTop, 10, 12, p); R(52, legTop, 10, 12, p); }
    // a line down the middle so the two legs read as two
    R(48, legTop, 4, Math.min(6, legH), shade(p, -0.25));
  }
  R(36, 110, 14, 6, c.shoes, 2);
  R(51, 110, 14, 6, c.shoes, 2);
  R(44, 110, 6, 2, shade(c.shoes, 0.25));
  R(59, 110, 6, 2, shade(c.shoes, 0.25));

  ctx.save();
  ctx.translate(0, drop);

  // ---------- arms (they swing up while flying) ----------
  const sleeves = c.shirt !== 'tank';
  const arm = (side: -1 | 1) => {
    const sx = side < 0 ? 27 : 73;
    ctx.save();
    ctx.translate(sx, 48);
    ctx.rotate(-side * (0.15 + arms * 2.5));
    R(-5, -2, 10, 28, sleeves ? s : sk);
    if (c.shirt === 'tee' || c.shirt === 'stripes') R(-5, 12, 10, 14, sk);
    R(-5, 24, 10, 6, sk, 2);
    ctx.restore();
  };
  arm(-1);
  arm(1);

  // ---------- body ----------
  R(32, 44, 36, 32, s, 2);
  if (c.shirt === 'stripes') for (let y = 48; y < 76; y += 8) R(32, y, 36, 4, shade(s, 0.35));
  if (c.shirt === 'hoodie') { R(40, 62, 20, 8, shade(s, -0.12)); P('M40 44 L50 54 L60 44', null, shade(s, -0.25), 2); }
  if (c.shirt === 'jacket') { R(48, 44, 4, 32, shade(s, -0.3)); R(36, 56, 6, 4, shade(s, -0.2)); }
  if (c.shirt === 'suit') { P('M44 44 L50 60 L56 44 Z', '#fff'); R(49, 48, 2, 16, '#c62828'); }
  if (c.pants === 'skirt') P('M34 72 L66 72 L72 90 L28 90 Z', p);
  else R(32, 72, 36, 5, p); // belt line where the legs join the body
  if (c.pants === 'overalls') { R(38, 56, 24, 20, p); R(36, 44, 4, 14, p); R(60, 44, 4, 14, p); }

  // ---------- necklace ----------
  if (c.necklace === 'gold') P('M38 44 Q50 58 62 44', null, '#ffd23f', 2.5);
  if (c.necklace === 'pearls') [40, 44, 48, 52, 56, 60].forEach((x, i) => C(x, 46 + Math.sin((i / 5) * Math.PI) * 6, 2, '#f8f4ee', '#cfc6b8', 0.5));
  if (c.necklace === 'medal') { P('M42 44 L50 56 L58 44', null, '#3c7be0', 3); C(50, 59, 5, '#ffd23f', '#c99a00'); }
  if (c.necklace === 'bowtie') { P('M42 44 L50 48 L42 52 Z M58 44 L50 48 L58 52 Z', '#e0443c'); C(50, 48, 2, '#a52a2a'); }
  if (c.necklace === 'scarf') { R(32, 42, 36, 7, '#e0443c', 3); R(56, 46, 7, 18 + Math.sin(t * 9) * 2, '#e0443c', 2); }

  // ---------- head ----------
  const bob = Math.sin(t * 6) * 0.6;
  ctx.translate(0, bob);
  if (c.hair === 'long') { R(28, 14, 7, 36, hc); R(65, 14, 7, 36, hc); }
  R(34, 14, 32, 30, sk, 3);
  if (pose.ko) {
    P('M41 26 L46 31 M46 26 L41 31 M54 26 L59 31 M59 26 L54 31', null, '#222', 2);
    C(50, 38, 3, shade(sk, -0.35));
  } else {
    R(41, 26, 5, 5, '#222');
    R(54, 26, 5, 5, '#222');
    R(42, 26, 2, 2, '#fff');
    R(55, 26, 2, 2, '#fff');
    if (arms > 0.5) P('M44 36 Q50 41 56 36', null, shade(sk, -0.4), 2); // big grin while flying
    else R(44, 36, 12, 3, shade(sk, -0.3));
  }

  // ---------- hair ----------
  if (c.hair === 'short') { R(32, 10, 36, 8, hc, 2); R(32, 14, 4, 10, hc); R(64, 14, 4, 10, hc); }
  if (c.hair === 'spiky') P('M32 18 L36 6 L42 14 L48 4 L54 14 L60 5 L64 14 L68 8 L68 18 Z', hc);
  if (c.hair === 'long') R(30, 10, 40, 8, hc, 2);
  if (c.hair === 'ponytail') {
    R(32, 10, 36, 8, hc, 2);
    R(66, 14, 10, 8, hc);
    ctx.save(); ctx.translate(74, 20); ctx.rotate(Math.sin(t * 8) * 0.25 - arms * 0.5); R(-4, 0, 8, 22, hc, 3); ctx.restore();
  }
  if (c.hair === 'afro') {
    C(50, 16, 20, hc);
    R(34, 18, 32, 26, sk, 3);
    R(41, 26, 5, 5, '#222'); R(54, 26, 5, 5, '#222');
    R(44, 36, 12, 3, shade(sk, -0.3));
  }
  if (c.hair === 'wavy') {
    const w = Math.sin(t * 7) * 1.2;
    P(`M31 20 L31 12 Q34 ${4 + w} 40 9 Q44 ${2 - w} 50 8 Q55 ${1 + w} 60 8 Q66 ${3 - w} 69 12 L69 20 Q66 15 63 18 Q60 13 56 16 Q52 11 48 15 Q44 11 40 16 Q36 13 34 18 Z`, hc, shade(hc, -0.25), 1);
  }
  if (c.hair === 'curly') {
    for (const [x, y] of [[34, 14], [41, 9], [50, 7], [59, 9], [66, 14], [33, 22], [67, 22], [45, 13], [55, 13]]) C(x, y, 6, hc, shade(hc, -0.18), 1);
  }

  // ---------- glasses ----------
  if (c.glasses === 'round') { ctx.beginPath(); ctx.arc(43.5, 28.5, 5, 0, 7); ctx.moveTo(61.5, 28.5); ctx.arc(56.5, 28.5, 5, 0, 7); ctx.moveTo(48.5, 28.5); ctx.lineTo(51.5, 28.5); ctx.strokeStyle = '#222'; ctx.lineWidth = 2; ctx.stroke(); }
  if (c.glasses === 'sun') { R(37, 25, 12, 7, '#111', 2); R(51, 25, 12, 7, '#111', 2); R(48, 27, 4, 2, '#111'); }
  if (c.glasses === 'eyepatch') { R(39, 24, 9, 9, '#111', 2); P('M34 22 L66 30', null, '#111', 1.5); }

  // ---------- hats ----------
  const h = c.hatColor;
  if (c.hat === 'cap') { R(32, 6, 36, 10, h, 4); R(50, 13, 24, 4, shade(h, -0.2), 2); }
  if (c.hat === 'beanie') { R(32, 4, 36, 14, h, 6); R(31, 14, 38, 5, shade(h, -0.15)); C(50, 4, 4, shade(h, 0.3)); }
  if (c.hat === 'top') { R(38, -8, 24, 22, '#1a1a1a'); R(38, 8, 24, 4, h); R(30, 13, 40, 4, '#1a1a1a'); }
  if (c.hat === 'pirate') { P('M26 16 Q50 -4 74 16 Z', '#1a1a1a'); C(50, 9, 3, '#fff'); R(26, 14, 48, 3, h); }
  if (c.hat === 'cowboy') { R(38, 2, 24, 13, h, 3); R(24, 13, 52, 4, shade(h, -0.15), 2); R(38, 10, 24, 3, shade(h, -0.35)); }
  if (c.hat === 'crown') { P('M34 16 L34 4 L40 10 L45 2 L50 10 L55 2 L60 10 L66 4 L66 16 Z', '#ffd23f', '#c99a00', 1); C(50, 12, 2, '#e0443c'); }
  if (c.hat === 'party') { P('M38 16 L50 -6 L62 16 Z', h); C(50, -6, 3, '#ffd23f'); P('M42 10 L58 10', null, '#fff', 2); }

  ctx.restore();
  ctx.restore();
}

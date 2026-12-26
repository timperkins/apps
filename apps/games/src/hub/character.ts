// My Character, from Tim's handwritten page: "add an avatar (custom) thing. It starts with [a plain blocky person]
// but you can add things like a color background or different shirt/pants/etc types and colors. Also you can add
// accessories like a necklace, hat, cape, etc. It is your character in ALL games."
//
// The character lives in localStorage under `character-v1`, so a profile's cloud saves carry it to every device
// (see ./sync.ts). Games read it with getCharacter(), draw it flat with characterSvg(), or build it in 3D from the
// same fields (Ship Wars does). onCharacterChange() fires when it changes.

export interface Character {
  skin: string;
  /** Left out for people the games make up: faceOf() picks one that goes with their looks. */
  face?: string;
  hair: string; hairColor: string;
  shirt: string; shirtColor: string;
  pants: string; pantsColor: string;
  shoes: string;
  hat: string; hatColor: string;
  necklace: string;
  cape: string; capeColor: string;
  glasses: string;
  bg: string;
}

export const SKINS = ['#f6d7b8', '#f2c9a0', '#e0a878', '#c68a5a', '#9a6440', '#6b4428', '#7ed957', '#8fd3ff'];
export const COLORS = ['#e0443c', '#f08a3a', '#f0c43a', '#3cb85a', '#2fbfb0', '#3c7be0', '#9a5ae0', '#ff7eb6', '#ffffff', '#9aa3ad', '#3a3f4a', '#1a1a1a', '#8a5a2b', '#2c3e66'];
export const HAIR_COLORS = ['#2a1a10', '#5a3618', '#a86b2d', '#e8c66a', '#d8d8d8', '#e0443c', '#3c7be0', '#9a5ae0', '#3cb85a', '#ff7eb6'];
export const BG_COLORS = ['#4fc3f7', '#8fd3ff', '#ffd23f', '#ff8a65', '#ff7eb6', '#b39ddb', '#81c784', '#26323f', '#ffffff', '#f4e3c8'];

export const OPTIONS = {
  face: [['happy', 'Happy'], ['cool', 'Cool'], ['grin', 'Big grin'], ['calm', 'Calm']],
  hair: [['none', 'Bald'], ['short', 'Short'], ['spiky', 'Spiky'], ['long', 'Long'], ['ponytail', 'Ponytail'], ['afro', 'Puffy'], ['wavy', 'Wavy'], ['curly', 'Curly']],
  shirt: [['tee', 'T-shirt'], ['tank', 'Tank top'], ['stripes', 'Stripes'], ['hoodie', 'Hoodie'], ['jacket', 'Jacket'], ['suit', 'Suit']],
  pants: [['pants', 'Pants'], ['shorts', 'Shorts'], ['skirt', 'Skirt'], ['overalls', 'Overalls']],
  hat: [['none', 'None'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['top', 'Top hat'], ['pirate', 'Pirate hat'], ['cowboy', 'Cowboy hat'], ['crown', 'Crown'], ['party', 'Party hat']],
  necklace: [['none', 'None'], ['gold', 'Gold chain'], ['pearls', 'Pearls'], ['medal', 'Medal'], ['bowtie', 'Bow tie'], ['scarf', 'Scarf']],
  cape: [['none', 'None'], ['cape', 'Cape'], ['long', 'Long cape']],
  glasses: [['none', 'None'], ['round', 'Round glasses'], ['sun', 'Sunglasses'], ['eyepatch', 'Eye patch']],
} as const;

/** Who you are before you change anything. Tim: "curvy brown hair in a black shirt and black shorts with kind of pale skin". */
export const DEFAULT_CHARACTER: Character = {
  skin: SKINS[0], face: 'happy', hair: 'wavy', hairColor: HAIR_COLORS[1],
  shirt: 'tee', shirtColor: '#1a1a1a', pants: 'shorts', pantsColor: '#1a1a1a', shoes: '#ffffff',
  hat: 'none', hatColor: '#e0443c', necklace: 'none', cape: 'none', capeColor: '#e0443c', glasses: 'none',
  bg: '#4fc3f7',
};

const KEY = 'character-v1';
const listeners = new Set<() => void>();

export function getCharacter(): Character {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_CHARACTER, ...(JSON.parse(raw) as Partial<Character>) };
  } catch { /* a broken save: start over */ }
  return { ...DEFAULT_CHARACTER };
}

export function saveCharacter(c: Character) {
  localStorage.setItem(KEY, JSON.stringify(c));
  for (const f of listeners) f();
}

export function onCharacterChange(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** A random character (for bots and the 🎲 button). Pass your own `rand` for one that comes out the same on every screen. */
export function randomCharacter(rand: () => number = Math.random): Character {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const opt = (k: keyof typeof OPTIONS) => pick(OPTIONS[k] as readonly (readonly string[])[])[0];
  return {
    skin: pick(SKINS.slice(0, 6)), face: opt('face'), hair: opt('hair'), hairColor: pick(HAIR_COLORS),
    shirt: opt('shirt'), shirtColor: pick(COLORS), pants: opt('pants'), pantsColor: pick(COLORS), shoes: pick(COLORS),
    hat: rand() < 0.5 ? 'none' : opt('hat'), hatColor: pick(COLORS),
    necklace: rand() < 0.6 ? 'none' : opt('necklace'), cape: rand() < 0.75 ? 'none' : opt('cape'), capeColor: pick(COLORS),
    glasses: rand() < 0.7 ? 'none' : opt('glasses'), bg: pick(BG_COLORS),
  };
}

/** Keeps only known values, for characters that come over the network. */
export function cleanCharacter(x: unknown): Character {
  const c = { ...DEFAULT_CHARACTER };
  if (!x || typeof x !== 'object') return c;
  const o = x as Record<string, unknown>;
  const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const opt = (k: keyof typeof OPTIONS, v: unknown) => ((OPTIONS[k] as readonly (readonly string[])[]).some((p) => p[0] === v) ? (v as string) : DEFAULT_CHARACTER[k]!);
  for (const k of ['skin', 'hairColor', 'shirtColor', 'pantsColor', 'shoes', 'hatColor', 'capeColor', 'bg'] as const) c[k] = color(o[k], c[k]);
  for (const k of Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]) c[k] = opt(k, o[k]);
  return c;
}

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}

export type Mood = 'happy' | 'cool' | 'grin' | 'calm';
const MOODS: Mood[] = ['happy', 'cool', 'grin', 'calm'];
const IRISES = ['#5aa9e6', '#6cc26a', '#c98a3c', '#9a78e0', '#3fb8ae'];

/** Someone's expression and eye color. Eye color comes from their skin and hair, so it stays theirs in every game. */
export function faceOf(c: Pick<Character, 'skin' | 'hair' | 'hairColor' | 'face'>): { mood: Mood; iris: string } {
  let n = 7;
  for (const ch of c.skin + c.hairColor) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  let m = n;
  for (const ch of c.hair) m = (m * 31 + ch.charCodeAt(0)) >>> 0;
  return { mood: MOODS.includes(c.face as Mood) ? (c.face as Mood) : MOODS[m % MOODS.length], iris: IRISES[n % IRISES.length] };
}

/** Black clothes come out as a very dark grey, so their folds and edges still show. */
export const cloth = (hex: string) => (/^#[0-2]\w[0-2]\w[0-2]\w$/i.test(hex) ? shade(hex, 0.085) : hex);

/** Brows: the hair color, a little darker, and always darker than the skin. */
export function browOf(c: Pick<Character, 'skin' | 'hairColor'>) {
  const light = (h: string) => { const n = parseInt(h.slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; };
  const b = shade(c.hairColor.length === 7 ? c.hairColor : '#2a1a10', -0.08);
  return light(b) > light(c.skin) - 30 ? shade(c.skin, -0.34) : b;
}

/**
 * The character, drawn flat (viewBox 0 -8 100 128). bg: false leaves out the background color. It is the same person
 * buildPerson (zombie-invasion/models.ts) makes in 3D: a big head with ears, thick brows and two-tone eyes, layered hair,
 * loose clothes with cuffs, square fists and big sneakers.
 */
export function characterSvg(c: Character, opts: { bg?: boolean; size?: number } = {}) {
  const r = (x: number, y: number, w: number, h: number, fill: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  const out: string[] = [];
  const s = cloth(c.shirtColor), p = cloth(c.pantsColor), sk = c.skin, hc = c.hairColor, hi = shade(hc, 0.09), lo = shade(hc, -0.07);
  /** A block with a shaded side and a lit top edge, so it looks solid. `turn` tilts it around its middle. */
  const block = (x: number, y: number, w: number, h: number, fill: string, rx = 3, turn = 0) => {
    const parts = r(x, y, w, h, fill, `rx="${rx}"`) + r(x + w * 0.8, y + rx * 0.6, w * 0.2, h - rx * 1.2, shade(fill, -0.09), `rx="${Math.min(rx, w * 0.1)}"`) + r(x + rx, y + 0.7, w - rx * 2, 1.4, shade(fill, 0.1), 'rx=".7"');
    return turn ? `<g transform="rotate(${turn} ${x + w / 2} ${y + h / 2})">${parts}</g>` : parts;
  };
  const both = (f: (side: number) => string) => out.push(f(-1), f(1));
  /** Left edge of a piece w wide whose middle is d from the center line. */
  const at = (side: number, d: number, w: number) => 50 + side * d - w / 2;
  if (opts.bg !== false) out.push(r(0, -8, 100, 128, c.bg, 'rx="10"'), `<ellipse cx="50" cy="111" rx="31" ry="4.5" fill="#000" opacity=".16"/>`);

  // everything above the legs sits a little higher, and the head is a bit smaller than it is drawn here
  const UP = '<g transform="translate(0 -4)">', HEAD = '<g transform="translate(50 48) scale(.9) translate(-50 -48)">';
  out.push(UP);
  // behind everything: cape, hood and long hair
  if (c.cape !== 'none') out.push(`<path d="M31 50 L69 50 L${c.cape === 'long' ? '79 106 L21 106' : '77 88 L23 88'} Z" fill="${shade(c.capeColor, -0.1)}" stroke="${shade(c.capeColor, -0.1)}" stroke-width="3" stroke-linejoin="round"/>`);
  if (c.shirt === 'hoodie') out.push(r(31, 40, 38, 16, shade(s, -0.16), 'rx="6"'));
  out.push(HEAD);
  if (c.hair === 'long') out.push(r(23, 14, 54, 47, lo, 'rx="7"'));
  if (c.hair === 'ponytail') out.push(block(71, 20, 13, 15, hc, 4, -18), block(75, 32, 11, 17, lo, 4, -6), r(70, 20, 5, 9, '#f4f0e6', 'rx="1.5"'));
  if (c.hair === 'afro') out.push(r(17, -3, 66, 44, lo, 'rx="16"'));
  out.push('</g></g>');

  // legs and sneakers
  const sole = c.shoes === '#ffffff' ? '#c9ced8' : '#f4f1ea';
  both((d) => {
    const g: string[] = [];
    if (c.pants === 'shorts' || c.pants === 'skirt') g.push(block(at(d, 9.5, 13), 76, 13, 26, sk, 2), r(at(d, 9.5, 14.5), 94, 14.5, 5, '#f7f4ec', 'rx="1.5"'));
    if (c.pants !== 'skirt') { const h = c.pants === 'shorts' ? 14 : 24; g.push(block(at(d, 9.5, 17), 73, 17, h, p, 2), r(at(d, 9.5, 18.6), 70 + h, 18.6, 4.4, shade(p, -0.09), 'rx="1.6"')); }
    return g.join('') + block(at(d, 10, 19), 97.5, 19, 11, c.shoes, 4.5) + r(at(d, 10, 11), 99.5, 11, 2.2, sole, 'rx="1"') + r(at(d, 10, 20.5), 106.5, 20.5, 4.2, sole, 'rx="1.6"');
  });
  if (c.pants === 'skirt') out.push(`<path d="M32 71 L68 71 L74 88 L26 88 Z" fill="${p}" stroke="${p}" stroke-width="2" stroke-linejoin="round"/>`, r(25, 85.6, 50, 3.4, shade(p, -0.09), 'rx="1.6"'));

  out.push(UP);
  // arms lean out a little: sleeve, cuff, forearm and a square fist
  const long = c.shirt === 'hoodie' || c.shirt === 'jacket' || c.shirt === 'suit';
  const cuff = c.shirt === 'suit' || c.shirt === 'stripes' ? '#f7f4ec' : shade(s, -0.1);
  both((d) => {
    const g: string[] = [];
    if (!long) g.push(block(at(d, 25, 11), 52, 11, 25, sk, 3.5));
    if (c.shirt !== 'tank') { g.push(block(at(d, 25, 14.5), 49, 14.5, long ? 26 : 16, s, 4.5)); g.push(r(at(d, 25, long ? 13.5 : 15.8), long ? 72 : 62, long ? 13.5 : 15.8, 4, cuff, 'rx="1.5"')); }
    g.push(block(at(d, 25, 13.5), 74.5, 13.5, 11.5, sk, 3.6), r(at(d, 19.4, 4.4), 76, 4.4, 6, shade(sk, -0.05), 'rx="2"'));
    return `<g transform="rotate(${d * -7} ${50 + d * 22} 51)">${g.join('')}</g>`;
  });

  // body: broad shoulders and a loose hem
  out.push(`<path d="M34 48 L66 48 Q70 48 69.8 52 L69 79 L31 79 L30.2 52 Q30 48 34 48 Z" fill="${s}"/>`, `<path d="M62.5 48 L66 48 Q70 48 69.8 52 L69 79 L62.5 79 Z" fill="${shade(s, -0.09)}"/>`);
  if (c.shirt === 'stripes') for (const y of [54, 61.5, 69]) out.push(r(30.2, y, 39.6, 3.6, '#f7f4ec'));
  if (c.pants !== 'overalls') out.push(r(29.8, 75.4, 40.4, 4.2, shade(s, -0.12), 'rx="1.7"'));
  if (c.shirt === 'tee' && c.pants !== 'overalls') out.push(`<path d="M52 54 L46 64 L50 64 L47.5 72 L55 61.5 L51 61.5 L54.5 54 Z" fill="${shade(s, s === '#ffffff' ? -0.3 : 0.28)}"/>`);
  if (c.shirt === 'tee' || c.shirt === 'stripes') out.push(r(39, 46, 22, 4.4, cuff, 'rx="2"'));
  if (c.shirt === 'tank') out.push(`<path d="M41 47 H59 V52 Q59 57 50 57 Q41 57 41 52 Z" fill="${sk}"/>`, r(34.5, 52, 5, 23, shade(s, 0.24)));
  if (c.shirt === 'hoodie') out.push(r(37, 64, 26, 9.5, shade(s, -0.11), 'rx="3"'), `<path d="M37 48 L47 53 M63 48 L53 53" stroke="${shade(s, -0.16)}" stroke-width="5" stroke-linecap="round"/>`, r(45, 54, 1.8, 8, '#f7f4ec', 'rx=".9"'), r(53.2, 54, 1.8, 8, '#f7f4ec', 'rx=".9"'));
  if (c.shirt === 'jacket') out.push(r(44, 48, 12, 29, '#f7f4ec'), r(41.8, 48, 3, 30, shade(s, -0.12), 'rx="1"'), r(55.2, 48, 3, 30, shade(s, -0.12), 'rx="1"'), `<path d="M38 48.5 L44 53.5 M62 48.5 L56 53.5" stroke="${shade(s, 0.12)}" stroke-width="5.4" stroke-linecap="round"/>`, r(33, 66, 7, 2, shade(s, -0.14), 'rx="1"'), r(60, 66, 7, 2, shade(s, -0.14), 'rx="1"'));
  if (c.shirt === 'suit') out.push(`<path d="M42 48 H58 L51.5 66 H48.5 Z" fill="#f7f4ec"/>`, `<path d="M48 48.5h4l-.8 3.4 1.6 8.4-2.8 3.6-2.8-3.6 1.6-8.4z" fill="#d8343c"/>`, `<path d="M39.5 48 L43 48 L49.5 67 L46 67 L38 55 Z M60.5 48 L57 48 L50.5 67 L54 67 L62 55 Z" fill="${shade(s, 0.12)}"/>`, `<circle cx="50" cy="71" r="1.3" fill="#f3c13a"/>`);
  if (c.pants === 'overalls') { out.push(r(29.8, 69, 40.4, 11, p, 'rx="2.5"'), r(37, 57, 26, 18, p, 'rx="2.5"'), r(44, 61, 12, 7, shade(p, -0.09), 'rx="1.5"')); both((d) => r(at(d, 11, 5), 47.5, 5, 13, p, 'rx="1"') + `<circle cx="${50 + d * 11}" cy="59" r="1.9" fill="#f3c13a"/>`); }

  // necklaces
  if (c.necklace === 'gold' || c.necklace === 'pearls') for (let i = 0; i < 7; i++) { const a = i / 3 - 1; out.push(`<rect x="${50 + a * 11.5 - 1.8}" y="${49 + (1 - a * a) * 6}" width="3.6" height="3.4" rx="${c.necklace === 'pearls' ? 1.7 : 0.8}" fill="${c.necklace === 'pearls' ? '#f8f4ee' : '#ffd23f'}" stroke="${c.necklace === 'pearls' ? '#cfc6b8' : '#c99a00'}" stroke-width=".5"/>`); }
  if (c.necklace === 'medal') out.push(`<path d="M42 48 L50 60 L58 48" fill="none" stroke="#3c7be0" stroke-width="3.4"/>`, r(45, 58, 10, 10, '#ffd23f', 'rx="3" stroke="#c99a00"'));
  if (c.necklace === 'bowtie') out.push(`<path d="M42.5 48.5 L50 51.5 L42.5 55 Z M57.5 48.5 L50 51.5 L57.5 55 Z" fill="#e0443c" stroke="#e0443c" stroke-width="1.6" stroke-linejoin="round"/>`, r(48, 49.6, 4, 4, '#a52a2a', 'rx="1"'));
  if (c.necklace === 'scarf') out.push(r(32, 45, 36, 8, '#e0443c', 'rx="3.5"'), block(56, 50, 8.5, 20, '#e0443c', 2, -4), r(56.6, 63, 8.6, 2.6, '#f7f4ec', 'transform="rotate(-4 60 60)"'));

  // head and ears
  out.push(HEAD);
  both((d) => r(at(d, 24.4, 6), 25, 6, 10, shade(sk, d > 0 ? -0.12 : -0.04), 'rx="2.6"'));
  out.push(block(26, 9, 48, 39, sk, 7.5));
  const { mood, iris } = faceOf(c), cool = mood === 'cool', brow = browOf(c), dark = '#231a2b';
  both((d) => {
    const x = 50 + d * 11, y = 30;
    // the cool look has its lids halfway down, lower on the inside
    const top = cool ? `L${x + 5} ${y - (d > 0 ? 5 : 2)} Q${x + 5} ${y - (d > 0 ? 5.6 : 2.4)} ${x + 3.6} ${y - (d > 0 ? 5.2 : 2.8)} L${x - 3.6} ${y - (d > 0 ? 2.8 : 5.2)} Q${x - 5} ${y - (d > 0 ? 2.4 : 5.6)} ${x - 5} ${y - (d > 0 ? 2 : 5)}` : `L${x + 5} ${y - 3} Q${x + 5} ${y - 7} ${x + 1} ${y - 7} L${x - 1} ${y - 7} Q${x - 5} ${y - 7} ${x - 5} ${y - 3}`;
    const by = y - (cool ? 9.4 : 12.6) - (mood === 'grin' && d > 0 ? 2 : 0);
    return `<path d="M${x - 5} ${y + 3} Q${x - 5} ${y + 7} ${x - 1} ${y + 7} L${x + 1} ${y + 7} Q${x + 5} ${y + 7} ${x + 5} ${y + 3} ${top} Z" fill="${dark}"/>`
      + r(x - 3.5, y + 0.2, 7, 5.6, iris, 'rx="2.7"') + r(x - 3.5, y - (cool ? 2 : 5), 3.6, 3.8, '#fff', 'rx="1.6"') + r(x + 1.2, y + 2.6, 2, 2, '#fff', 'rx="1"')
      + r(x - 6, by, 12, 3.1, brow, `rx="1.2" transform="rotate(${d * (cool ? -13 : mood === 'happy' ? 3 : -3)} ${x} ${by + 1.5})"`);
  });
  out.push(r(47.4, 35.4, 5.2, 3.2, shade(sk, -0.12), 'rx="1.4"'));
  const lip = '#5b2430', teeth = '#fffaf0';
  out.push('<g transform="translate(0 1.4)">');
  if (mood === 'happy') out.push(`<path d="M43 38 H57 Q57.5 45.6 50 45.6 Q42.5 45.6 43 38 Z" fill="${lip}"/>`, r(44.4, 38.6, 11.2, 2.1, teeth, 'rx=".8"'), `<ellipse cx="50" cy="44" rx="3" ry="1.2" fill="#f0707a"/>`);
  if (mood === 'grin') out.push(`<path d="M41 37.4 Q50 41 59.6 36.8 Q58.6 45 50 45 Q42.4 45 41 37.4 Z" fill="${lip}"/>`, `<path d="M42.7 39.2 Q50 42.2 58 38.7 Q56.6 43.6 50 43.6 Q44.4 43.6 42.7 39.2 Z" fill="${teeth}"/>`);
  if (cool) out.push(`<path d="M45.6 41.6 L53 41.2 Q56 40.8 58 37.6" fill="none" stroke="${lip}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
  if (mood === 'calm') out.push(`<path d="M44.4 39 Q50 44.4 55.6 39" fill="none" stroke="${lip}" stroke-width="2" stroke-linecap="round"/>`);

  out.push('</g>');

  // hair: thick overlapping blocks. Hats that cover it leave only the sides.
  out.push('<g transform="translate(0 -1.6)">');
  const covered = ['cap', 'beanie', 'top', 'cowboy', 'pirate'].includes(c.hat);
  const sides = (h: number) => both((d) => r(at(d, 24, 5.4), 10, 5.4, h, d > 0 ? lo : hc, 'rx="2"'));
  if (c.hair === 'short') { sides(15); if (!covered) out.push(block(33, 0, 34, 9, hc, 3.5), block(23.5, 5, 53, 9, hc, 4), block(25, 7, 22, 10.5, hc, 3.5, -7), block(44, 4.5, 20, 11.5, hi, 3.5, 5), block(61, 6.5, 14, 11, hc, 3, 16)); }
  if (c.hair === 'wavy') { sides(20); if (!covered) for (let i = 0; i < 4; i++) out.push(block(23.5 + i * 13, i % 2 ? -1 : 2, 14.5, 13, i % 2 ? hi : hc, 5), block(24 + i * 12.6, i % 2 ? 8 : 6.5, 14, 9.5, i % 2 ? hc : hi, 4, i % 2 ? -13 : 11)); }
  if (c.hair === 'spiky') {
    sides(13);
    if (!covered) {
      const spike = (x: number, y: number, tx: number, ty: number, w: number, f: string) => `<path d="M${x - w} ${y} L${tx - 1.6} ${ty} L${tx + 1.6} ${ty} L${x + w} ${y} Z" fill="${f}" stroke="${f}" stroke-width="2.4" stroke-linejoin="round"/>`;
      out.push(spike(32, 10, 23, -2, 7, hc), spike(68, 10, 77, -2, 7, lo), spike(40, 9, 35, -6, 7, hc), spike(60, 9, 65, -6, 7, hc), spike(50, 9, 50, -7, 8, hi), block(23.5, 6, 53, 8, hc, 3), spike(34, 11, 38, 18, 8, hc), spike(50, 11, 51, 18, 8, hi), spike(66, 11, 62, 18, 8, hc));
    }
  }
  if (c.hair === 'long') { both((d) => block(at(d, 23.6, 7.6), 10, 7.6, 46, hc, 3)); if (!covered) out.push(block(23, 2.5, 54, 10, hc, 4.5), block(25, 5, 27, 11.5, hi, 4, -9), block(48, 5, 27, 11.5, hc, 4, 9)); }
  if (c.hair === 'ponytail') { sides(17); if (!covered) out.push(block(23.5, 3, 53, 10, hc, 4.5), block(25, 5.5, 34, 11, hi, 4, -6), block(57, 6, 17, 11, hc, 4, 17)); }
  if (c.hair === 'afro') { if (!covered) out.push(block(18, -5, 64, 21, hc, 9), r(29, -7.5, 42, 10, hi, 'rx="5"')); both((d) => r(at(d, 27, 13), 8, 13, 28, hc, 'rx="5.5"')); }
  if (c.hair === 'curly') {
    both((d) => block(at(d, 27, 11), 8, 11, 10, hc, 4, d * 14) + block(at(d, 27.5, 10), 17, 10, 10, lo, 4, d * -10));
    if (!covered) { for (let i = 0; i < 4; i++) out.push(block(25 + i * 12.6, i % 2 ? -4 : -1, 13.6, 13, i % 2 ? hi : hc, 5, i % 2 ? 14 : -10)); for (let i = 0; i < 4; i++) out.push(block(23.5 + i * 13, i % 2 ? 4 : 6, 14, 12, i % 2 ? hc : hi, 5, i % 2 ? -14 : 12)); }
  }
  out.push('</g>');

  // glasses
  if (c.glasses === 'round') out.push(`<g fill="none" stroke="#1b1a22" stroke-width="2.4"><circle cx="39" cy="30" r="8.4"/><circle cx="61" cy="30" r="8.4"/><path d="M47.4 29h5.2M30.6 28.5H26M69.4 28.5H74"/></g>`);
  if (c.glasses === 'sun') { out.push(r(26, 24.5, 48, 3.4, '#1b1a22', 'rx="1"')); both((d) => r(at(d, 11, 20), 24, 20, 12.5, '#1b1a22', 'rx="4"') + r(at(d, 11, 20) + 3, 26.1, 7, 2.2, '#8fb4d8', 'rx="1.1"')); }
  if (c.glasses === 'eyepatch') out.push(`<path d="M26 17 L74 23" stroke="#1b1a22" stroke-width="2.4"/>`, r(53.5, 22.5, 15, 15, '#1b1a22', 'rx="4.5"'));
  // hats
  const h = c.hatColor, hd = shade(h, -0.13), k = '#26222e', gold = '#ffd23f';
  if (c.hat === 'cap') out.push(block(22.5, -4, 55, 20, h, 8), r(42, 0, 16, 9.5, '#fffaf0', 'rx="2.4"'), r(28, 12.4, 44, 5.4, hd, 'rx="2.7"'));
  if (c.hat === 'beanie') out.push(r(43.5, -7.6, 13, 11, '#f4f0e6', 'rx="4.5"'), block(23, -1, 54, 17, h, 8), block(21.5, 9.5, 57, 8.6, hd, 3.6));
  if (c.hat === 'top') out.push(block(30, -8, 40, 20, k, 2.5), r(30, 5, 40, 5.4, h), r(17, 10, 66, 4.6, k, 'rx="2.2"'));
  if (c.hat === 'cowboy') out.push(block(30, -5, 40, 17, h, 6), r(30, 6, 40, 4.6, '#3a2416'), `<path d="M14 5 Q22 12.5 50 12.5 Q78 12.5 86 5" fill="none" stroke="${hd}" stroke-width="5" stroke-linecap="round"/>`);
  if (c.hat === 'pirate') out.push(`<path d="M17 12 Q30 -7 50 -5 Q70 -7 83 12 Z" fill="${k}" stroke="${k}" stroke-width="3" stroke-linejoin="round"/>`, r(17, 10.4, 66, 3.8, h, 'rx="1.8"'), r(45, -1, 10, 8.4, '#fffaf0', 'rx="3"'), r(47, 2, 2.2, 2.6, k, 'rx=".9"'), r(50.8, 2, 2.2, 2.6, k, 'rx=".9"'));
  if (c.hat === 'crown') out.push(`<path d="M25 11 V-3 L34 3 L42 -6 L50 2 L58 -6 L66 3 L75 -3 V11 Z" fill="${gold}" stroke="${gold}" stroke-width="2.4" stroke-linejoin="round"/>`, r(23.8, 6.6, 52.4, 5.8, '#eeb522', 'rx="1.6"'), r(47.4, 6.4, 5.2, 5.2, '#e0443c', 'rx="1" transform="rotate(45 50 9)"'), r(33, 7.2, 3.8, 3.8, '#3c9be0', 'rx=".8" transform="rotate(45 34.9 9.1)"'), r(63.2, 7.2, 3.8, 3.8, '#3c9be0', 'rx=".8" transform="rotate(45 65.1 9.1)"'));
  if (c.hat === 'party') out.push(`<path d="M36 6 L50 -4 L64 6 Z" fill="${h}" stroke="${h}" stroke-width="3" stroke-linejoin="round"/>`, `<path d="M42 3 H58" stroke="#fff" stroke-width="2.4"/>`, r(45.8, -8, 8.4, 7.4, gold, 'rx="2.6"'));
  out.push('</g></g>');
  const size = opts.size ? `width="${opts.size}" height="${Math.round((opts.size * 128) / 100)}"` : '';
  return `<svg viewBox="0 -8 100 128" ${size} aria-hidden="true">${out.join('')}</svg>`;
}

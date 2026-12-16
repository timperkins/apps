// My Character, from Tim's handwritten page: "add an avatar (custom) thing. It starts with [a plain blocky person]
// but you can add things like a color background or different shirt/pants/etc types and colors. Also you can add
// accessories like a necklace, hat, cape, etc. It is your character in ALL games."
//
// The character lives in localStorage under `character-v1`, so a profile's cloud saves carry it to every device
// (see ./sync.ts). Games read it with getCharacter(), draw it flat with characterSvg(), or build it in 3D from the
// same fields (Ship Wars does). onCharacterChange() fires when it changes.

export interface Character {
  skin: string;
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
  hair: [['none', 'Bald'], ['short', 'Short'], ['spiky', 'Spiky'], ['long', 'Long'], ['ponytail', 'Ponytail'], ['afro', 'Puffy'], ['wavy', 'Wavy'], ['curly', 'Curly']],
  shirt: [['tee', 'T-shirt'], ['tank', 'Tank top'], ['stripes', 'Stripes'], ['hoodie', 'Hoodie'], ['jacket', 'Jacket'], ['suit', 'Suit']],
  pants: [['pants', 'Pants'], ['shorts', 'Shorts'], ['skirt', 'Skirt'], ['overalls', 'Overalls']],
  hat: [['none', 'None'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['top', 'Top hat'], ['pirate', 'Pirate hat'], ['cowboy', 'Cowboy hat'], ['crown', 'Crown'], ['party', 'Party hat']],
  necklace: [['none', 'None'], ['gold', 'Gold chain'], ['pearls', 'Pearls'], ['medal', 'Medal'], ['bowtie', 'Bow tie'], ['scarf', 'Scarf']],
  cape: [['none', 'None'], ['cape', 'Cape'], ['long', 'Long cape']],
  glasses: [['none', 'None'], ['round', 'Round glasses'], ['sun', 'Sunglasses'], ['eyepatch', 'Eye patch']],
} as const;

/** Tim's drawing: a plain blocky person to start with. */
export const DEFAULT_CHARACTER: Character = {
  skin: SKINS[1], hair: 'short', hairColor: HAIR_COLORS[1],
  shirt: 'tee', shirtColor: '#3c7be0', pants: 'pants', pantsColor: '#2c3e66', shoes: '#3a3f4a',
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

/** A random character (for bots and the 🎲 button). */
export function randomCharacter(): Character {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
  const opt = (k: keyof typeof OPTIONS) => pick(OPTIONS[k] as readonly (readonly string[])[])[0];
  return {
    skin: pick(SKINS.slice(0, 6)), hair: opt('hair'), hairColor: pick(HAIR_COLORS),
    shirt: opt('shirt'), shirtColor: pick(COLORS), pants: opt('pants'), pantsColor: pick(COLORS), shoes: pick(COLORS),
    hat: Math.random() < 0.5 ? 'none' : opt('hat'), hatColor: pick(COLORS),
    necklace: Math.random() < 0.6 ? 'none' : opt('necklace'), cape: Math.random() < 0.75 ? 'none' : opt('cape'), capeColor: pick(COLORS),
    glasses: Math.random() < 0.7 ? 'none' : opt('glasses'), bg: pick(BG_COLORS),
  };
}

/** Keeps only known values, for characters that come over the network. */
export function cleanCharacter(x: unknown): Character {
  const c = { ...DEFAULT_CHARACTER };
  if (!x || typeof x !== 'object') return c;
  const o = x as Record<string, unknown>;
  const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const opt = (k: keyof typeof OPTIONS, v: unknown) => ((OPTIONS[k] as readonly (readonly string[])[]).some((p) => p[0] === v) ? (v as string) : DEFAULT_CHARACTER[k]);
  for (const k of ['skin', 'hairColor', 'shirtColor', 'pantsColor', 'shoes', 'hatColor', 'capeColor', 'bg'] as const) c[k] = color(o[k], c[k]);
  for (const k of Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]) c[k] = opt(k, o[k]);
  return c;
}

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}

/** The character, drawn flat and blocky (viewBox 0 -8 100 128). bg: false leaves out the background color. */
export function characterSvg(c: Character, opts: { bg?: boolean; size?: number } = {}) {
  const r = (x: number, y: number, w: number, h: number, fill: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  const out: string[] = [];
  const s = c.shirtColor, p = c.pantsColor, sk = c.skin, hc = c.hairColor;
  if (opts.bg !== false) out.push(r(0, -8, 100, 128, c.bg, 'rx="10"'));
  // cape behind
  if (c.cape !== 'none') out.push(`<path d="M32 44 L68 44 L${c.cape === 'long' ? '76 112 L24 112' : '72 88 L28 88'} Z" fill="${shade(c.capeColor, -0.12)}"/>`);
  // legs and shoes
  const legH = c.pants === 'shorts' ? 12 : 26;
  if (c.pants === 'skirt') {
    out.push(r(38, 76, 9, 26, sk), r(53, 76, 9, 26, sk));
    out.push(`<path d="M34 72 L66 72 L72 90 L28 90 Z" fill="${p}"/>`);
  } else {
    out.push(r(38, 74, 10, 28, sk), r(52, 74, 10, 28, sk));
    out.push(r(38, 74, 10, legH, p), r(52, 74, 10, legH, p));
  }
  out.push(r(36, 102, 13, 6, c.shoes, 'rx="2"'), r(51, 102, 13, 6, c.shoes, 'rx="2"'));
  // body and arms
  const sleeves = c.shirt !== 'tank';
  out.push(r(22, 46, 10, 28, sleeves ? s : sk), r(68, 46, 10, 28, sleeves ? s : sk));
  if (c.shirt === 'tee' || c.shirt === 'stripes') out.push(r(22, 60, 10, 14, sk), r(68, 60, 10, 14, sk));
  out.push(r(22, 72, 10, 6, sk), r(68, 72, 10, 6, sk));
  out.push(r(32, 44, 36, 32, s));
  if (c.shirt === 'stripes') for (let y = 48; y < 76; y += 8) out.push(r(32, y, 36, 4, shade(s, 0.35)));
  if (c.shirt === 'hoodie') out.push(r(40, 62, 20, 8, shade(s, -0.12)), `<path d="M40 44 L50 54 L60 44" fill="none" stroke="${shade(s, -0.25)}" stroke-width="2"/>`);
  if (c.shirt === 'jacket') out.push(r(48, 44, 4, 32, shade(s, -0.3)), r(36, 56, 6, 4, shade(s, -0.2)));
  if (c.shirt === 'suit') out.push(`<path d="M44 44 L50 60 L56 44 Z" fill="#fff"/>`, r(49, 48, 2, 16, '#c62828'));
  if (c.pants === 'overalls') out.push(r(38, 56, 24, 20, p), r(36, 44, 4, 14, p), r(60, 44, 4, 14, p));
  // head
  out.push(r(34, 14, 32, 30, sk, 'rx="3"'));
  out.push(r(41, 26, 5, 5, '#222'), r(54, 26, 5, 5, '#222'), r(44, 36, 12, 3, shade(sk, -0.3)));
  // hair
  if (c.hair === 'short') out.push(r(32, 10, 36, 8, hc, 'rx="2"'), r(32, 14, 4, 10, hc), r(64, 14, 4, 10, hc));
  if (c.hair === 'spiky') out.push(`<path d="M32 18 L36 6 L42 14 L48 4 L54 14 L60 5 L64 14 L68 8 L68 18 Z" fill="${hc}"/>`);
  if (c.hair === 'long') out.push(r(30, 10, 40, 8, hc, 'rx="2"'), r(28, 14, 7, 36, hc), r(65, 14, 7, 36, hc));
  if (c.hair === 'ponytail') out.push(r(32, 10, 36, 8, hc, 'rx="2"'), r(66, 14, 10, 8, hc), r(70, 20, 8, 22, hc, 'rx="3"'));
  // Wavy and Curly come from Tim's Boing Up page ("his hair should kinda be wavy", "add curly hair!")
  if (c.hair === 'wavy') out.push(`<path d="M31 20 L31 12 Q34 4 40 9 Q44 2 50 8 Q55 1 60 8 Q66 3 69 12 L69 20 Q66 15 63 18 Q60 13 56 16 Q52 11 48 15 Q44 11 40 16 Q36 13 34 18 Z" fill="${hc}"/>`);
  if (c.hair === 'curly') out.push([[34, 14], [41, 9], [50, 7], [59, 9], [66, 14], [33, 22], [67, 22], [45, 13], [55, 13]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${hc}" stroke="${shade(hc, -0.18)}" stroke-width="1"/>`).join(''));
  if (c.hair === 'afro') out.push(`<circle cx="50" cy="16" r="20" fill="${hc}"/>`, r(34, 18, 32, 26, sk, 'rx="3"'), r(41, 26, 5, 5, '#222'), r(54, 26, 5, 5, '#222'), r(44, 36, 12, 3, shade(sk, -0.3)));
  // glasses
  if (c.glasses === 'round') out.push(`<g fill="none" stroke="#222" stroke-width="2"><circle cx="43.5" cy="28.5" r="5"/><circle cx="56.5" cy="28.5" r="5"/><path d="M48.5 28.5h3"/></g>`);
  if (c.glasses === 'sun') out.push(r(37, 25, 12, 7, '#111', 'rx="2"'), r(51, 25, 12, 7, '#111', 'rx="2"'), r(48, 27, 4, 2, '#111'));
  if (c.glasses === 'eyepatch') out.push(r(39, 24, 9, 9, '#111', 'rx="2"'), `<path d="M34 22 L66 30" stroke="#111" stroke-width="1.5"/>`);
  // hats
  const h = c.hatColor;
  if (c.hat === 'cap') out.push(r(32, 6, 36, 10, h, 'rx="4"'), r(50, 13, 24, 4, shade(h, -0.2), 'rx="2"'));
  if (c.hat === 'beanie') out.push(r(32, 4, 36, 14, h, 'rx="6"'), r(31, 14, 38, 5, shade(h, -0.15)), `<circle cx="50" cy="4" r="4" fill="${shade(h, 0.3)}"/>`);
  if (c.hat === 'top') out.push(r(38, -8, 24, 22, '#1a1a1a'), r(38, 8, 24, 4, h), r(30, 13, 40, 4, '#1a1a1a'));
  if (c.hat === 'pirate') out.push(`<path d="M26 16 Q50 -4 74 16 Z" fill="#1a1a1a"/>`, `<circle cx="50" cy="9" r="3" fill="#fff"/>`, r(26, 14, 48, 3, h));
  if (c.hat === 'cowboy') out.push(r(38, 2, 24, 13, h, 'rx="3"'), r(24, 13, 52, 4, shade(h, -0.15), 'rx="2"'), r(38, 10, 24, 3, shade(h, -0.35)));
  if (c.hat === 'crown') out.push(`<path d="M34 16 L34 4 L40 10 L45 2 L50 10 L55 2 L60 10 L66 4 L66 16 Z" fill="#ffd23f" stroke="#c99a00" stroke-width="1"/>`, `<circle cx="50" cy="12" r="2" fill="#e0443c"/>`);
  if (c.hat === 'party') out.push(`<path d="M38 16 L50 -6 L62 16 Z" fill="${h}"/>`, `<circle cx="50" cy="-6" r="3" fill="#ffd23f"/>`, `<path d="M42 10 L58 10" stroke="#fff" stroke-width="2"/>`);
  // necklaces
  if (c.necklace === 'gold') out.push(`<path d="M38 44 Q50 58 62 44" fill="none" stroke="#ffd23f" stroke-width="2.5"/>`);
  if (c.necklace === 'pearls') out.push([40, 44, 48, 52, 56, 60].map((x, i) => `<circle cx="${x}" cy="${46 + Math.sin((i / 5) * Math.PI) * 6}" r="2" fill="#f8f4ee" stroke="#cfc6b8" stroke-width=".5"/>`).join(''));
  if (c.necklace === 'medal') out.push(`<path d="M42 44 L50 56 L58 44" fill="none" stroke="#3c7be0" stroke-width="3"/>`, `<circle cx="50" cy="59" r="5" fill="#ffd23f" stroke="#c99a00"/>`);
  if (c.necklace === 'bowtie') out.push(`<path d="M42 44 L50 48 L42 52 Z M58 44 L50 48 L58 52 Z" fill="#e0443c"/>`, `<circle cx="50" cy="48" r="2" fill="#a52a2a"/>`);
  if (c.necklace === 'scarf') out.push(r(32, 42, 36, 7, '#e0443c', 'rx="3"'), r(56, 46, 7, 18, '#e0443c', 'rx="2"'));
  const size = opts.size ? `width="${opts.size}" height="${Math.round((opts.size * 128) / 100)}"` : '';
  return `<svg viewBox="0 -8 100 128" ${size} aria-hidden="true">${out.join('')}</svg>`;
}

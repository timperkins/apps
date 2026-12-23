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

/**
 * The character, drawn as a chunky toy block person (viewBox 0 -8 100 128). bg: false leaves out the background color.
 * Tim: "all characters should look like this", with a picture of a blocky toy person. This is our own one: a wide block
 * head with big shiny eyes and rosy cheeks, a body that gets wider toward the belt, mitten hands and big boots.
 */
export function characterSvg(c: Character, opts: { bg?: boolean; size?: number } = {}) {
  const r = (x: number, y: number, w: number, h: number, fill: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  const out: string[] = [];
  const s = c.shirtColor, p = c.pantsColor, sk = c.skin, hc = c.hairColor;
  /** A block with a lit top edge and a shaded side, so it looks solid. */
  const block = (x: number, y: number, w: number, h: number, fill: string, rx = 3) =>
    r(x, y, w, h, fill, `rx="${rx}"`) + r(x + w * 0.76, y + rx * 0.5, w * 0.24, h - rx, shade(fill, -0.09), `rx="${Math.min(rx, w * 0.12)}"`) + r(x + rx * 0.7, y + 0.8, w - rx * 1.4, 1.8, shade(fill, 0.12), 'rx=".9"');
  // hair, hats and glasses are drawn for a narrower head, then stretched to fit this one
  const fit = (parts: string[]) => out.push(`<g transform="translate(50 44) scale(1.26 1.05) translate(-50 -44)">${parts.join('')}</g>`);
  if (opts.bg !== false) out.push(r(0, -8, 100, 128, c.bg, 'rx="10"'), `<ellipse cx="50" cy="110" rx="30" ry="5" fill="#000" opacity=".16"/>`);
  if (c.cape !== 'none') out.push(`<path d="M32 46 L68 46 L${c.cape === 'long' ? '80 110 L20 110' : '76 88 L24 88'} Z" fill="${shade(c.capeColor, -0.12)}"/>`);
  // hair that goes behind the head
  if (c.hair === 'afro') out.push(`<circle cx="50" cy="16" r="27" fill="${hc}"/>`);
  if (c.hair === 'long') out.push(r(24, 12, 52, 44, shade(hc, -0.08), 'rx="7"'));
  // legs and boots
  const legH = c.pants === 'shorts' ? 11 : 24;
  if (c.pants === 'skirt') {
    out.push(block(36, 80, 12, 22, sk), block(52, 80, 12, 22, sk));
    out.push(`<path d="M32 74 L68 74 L75 91 L25 91 Z" fill="${p}"/>`);
  } else {
    out.push(block(34, 78, 15, 25, sk), block(51, 78, 15, 25, sk));
    out.push(block(34, 76, 15, legH, p, 2), block(51, 76, 15, legH, p, 2));
  }
  out.push(block(31, 99, 18, 11, c.shoes, 4), block(51, 99, 18, 11, c.shoes, 4), r(31, 107.5, 18, 2.5, shade(c.shoes, -0.2), 'rx="1.2"'), r(51, 107.5, 18, 2.5, shade(c.shoes, -0.2), 'rx="1.2"'));
  // arms lean out a little, with mitten hands
  const long = c.shirt === 'hoodie' || c.shirt === 'jacket' || c.shirt === 'suit';
  for (const side of [-1, 1]) {
    out.push(`<g transform="rotate(${side * -9} ${50 + side * 20} 49)">`, block(side < 0 ? 18 : 70, 48, 12, 27, c.shirt === 'tank' ? sk : s, 5));
    if (!long && c.shirt !== 'tank') out.push(block(side < 0 ? 18.5 : 70.5, 61, 11, 14, sk, 3));
    out.push(r(side < 0 ? 17 : 69, 72, 14, 11, sk, 'rx="5.5"'), `<circle cx="${side < 0 ? 30 : 70}" cy="75.5" r="2.8" fill="${sk}"/></g>`);
  }
  // body: wider toward the belt
  out.push(`<path d="M35 45 L65 45 Q68 45 68.5 48 L71 77 Q71 79 69 79 L31 79 Q29 79 29 77 L31.5 48 Q32 45 35 45 Z" fill="${s}"/>`, `<path d="M61 45 L65 45 Q68 45 68.5 48 L71 77 Q71 79 69 79 L62 79 Z" fill="${shade(s, -0.09)}"/>`);
  if (c.shirt === 'stripes') for (let y = 51; y < 74; y += 8) out.push(r(31.5 - (y - 48) * 0.07, y, 37 + (y - 48) * 0.14, 4, shade(s, 0.35)));
  if (c.shirt === 'hoodie') out.push(r(39, 61, 22, 10, shade(s, -0.12), 'rx="4"'), `<path d="M40 45 L50 55 L60 45" fill="none" stroke="${shade(s, -0.25)}" stroke-width="2.5"/>`);
  if (c.shirt === 'jacket') out.push(r(48.5, 45, 3, 34, shade(s, -0.3)), r(36, 56, 8, 5, shade(s, -0.2), 'rx="1"'));
  if (c.shirt === 'suit') out.push(`<path d="M42 45 L50 64 L58 45 Z" fill="#fff"/>`, `<path d="M48.5 47h3l1.2 12-2.7 4-2.7-4z" fill="#c62828"/>`);
  if (c.pants === 'overalls') out.push(r(37, 57, 26, 22, p, 'rx="3"'), r(36, 45, 5, 16, p), r(59, 45, 5, 16, p), `<circle cx="38.5" cy="59" r="1.8" fill="#ffd23f"/><circle cx="61.5" cy="59" r="1.8" fill="#ffd23f"/>`);
  else out.push(r(29.4, 74, 41.2, 5, shade(p, -0.14), 'rx="1.5"'), r(46, 73.4, 8, 6.2, '#ffd23f', 'rx="1.5"'));
  // head: a wide block with a chin
  out.push(block(29, 11, 42, 34, sk, 9));
  const eye = (x: number) => `<ellipse cx="${x}" cy="28" rx="3.7" ry="5" fill="#2a1c2e"/><circle cx="${x + 1.2}" cy="26" r="1.5" fill="#fff"/><circle cx="${x - 1}" cy="30.4" r=".8" fill="#fff" opacity=".7"/>`;
  out.push(eye(41), eye(59), `<ellipse cx="34.5" cy="35" rx="3" ry="2" fill="#ff6a6a" opacity=".38"/><ellipse cx="65.5" cy="35" rx="3" ry="2" fill="#ff6a6a" opacity=".38"/>`);
  out.push(`<path d="M45.5 35.5 h9 q-.6 5.2-4.5 5.2 t-4.5-5.2z" fill="#7a2f35"/><path d="M47.4 39.4 q2.6-1.8 5.2 0 q-1 1.3-2.6 1.3 t-2.6-1.3z" fill="#ff8a8a"/>`);
  // hair
  const hair: string[] = [];
  if (c.hair === 'short') hair.push(r(32, 10, 36, 8, hc, 'rx="3"'), r(32, 13, 4, 11, hc, 'rx="1.5"'), r(64, 13, 4, 11, hc, 'rx="1.5"'), r(44, 15, 16, 5, hc, 'rx="2.5"'));
  if (c.hair === 'spiky') hair.push(`<path d="M32 18 L36 6 L42 14 L48 4 L54 14 L60 5 L64 14 L68 8 L68 18 Z" fill="${hc}"/>`);
  if (c.hair === 'long') hair.push(r(31, 9, 38, 9, hc, 'rx="4"'), r(31, 13, 5, 26, hc, 'rx="2.5"'), r(64, 13, 5, 26, hc, 'rx="2.5"'));
  if (c.hair === 'ponytail') hair.push(r(32, 10, 36, 8, hc, 'rx="3"'), r(66, 14, 8, 7, hc), r(68, 18, 8, 22, hc, 'rx="4"'));
  // Wavy and Curly come from Tim's Boing Up page ("his hair should kinda be wavy", "add curly hair!")
  if (c.hair === 'wavy') hair.push(`<path d="M31 20 L31 12 Q34 4 40 9 Q44 2 50 8 Q55 1 60 8 Q66 3 69 12 L69 20 Q66 15 63 18 Q60 13 56 16 Q52 11 48 15 Q44 11 40 16 Q36 13 34 18 Z" fill="${hc}"/>`);
  if (c.hair === 'curly') hair.push([[34, 14], [41, 9], [50, 7], [59, 9], [66, 14], [33, 22], [67, 22], [45, 13], [55, 13]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.4" fill="${hc}" stroke="${shade(hc, -0.18)}" stroke-width="1"/>`).join(''));
  if (c.hair === 'afro') hair.push(r(33, 8, 34, 9, hc, 'rx="4"'));
  if (hair.length) fit(hair);
  // glasses
  if (c.glasses === 'round') out.push(`<g fill="none" stroke="#222" stroke-width="2"><circle cx="41" cy="28" r="7"/><circle cx="59" cy="28" r="7"/><path d="M48 28h4"/></g>`);
  if (c.glasses === 'sun') out.push(r(32, 23, 16, 10, '#111', 'rx="3"'), r(52, 23, 16, 10, '#111', 'rx="3"'), r(47, 25, 6, 2.5, '#111'), r(35, 25, 5, 2, '#fff', 'rx="1" opacity=".5"'), r(55, 25, 5, 2, '#fff', 'rx="1" opacity=".5"'));
  if (c.glasses === 'eyepatch') out.push(r(35, 22, 12, 12, '#111', 'rx="4"'), `<path d="M29 18 L71 31" stroke="#111" stroke-width="1.8"/>`);
  // hats
  const h = c.hatColor;
  const hat: string[] = [];
  if (c.hat === 'cap') hat.push(r(32, 6, 36, 10, h, 'rx="4"'), r(50, 13, 24, 4, shade(h, -0.2), 'rx="2"'));
  if (c.hat === 'beanie') hat.push(r(32, 4, 36, 14, h, 'rx="6"'), r(31, 14, 38, 5, shade(h, -0.15)), `<circle cx="50" cy="4" r="4" fill="${shade(h, 0.3)}"/>`);
  if (c.hat === 'top') hat.push(r(38, -8, 24, 22, '#1a1a1a'), r(38, 8, 24, 4, h), r(30, 13, 40, 4, '#1a1a1a'));
  if (c.hat === 'pirate') hat.push(`<path d="M26 16 Q50 -4 74 16 Z" fill="#1a1a1a"/>`, `<circle cx="50" cy="9" r="3" fill="#fff"/>`, r(26, 14, 48, 3, h));
  if (c.hat === 'cowboy') hat.push(r(38, 2, 24, 13, h, 'rx="3"'), r(24, 13, 52, 4, shade(h, -0.15), 'rx="2"'), r(38, 10, 24, 3, shade(h, -0.35)));
  if (c.hat === 'crown') hat.push(`<path d="M34 16 L34 4 L40 10 L45 2 L50 10 L55 2 L60 10 L66 4 L66 16 Z" fill="#ffd23f" stroke="#c99a00" stroke-width="1"/>`, `<circle cx="50" cy="12" r="2" fill="#e0443c"/>`);
  if (c.hat === 'party') hat.push(`<path d="M38 16 L50 -6 L62 16 Z" fill="${h}"/>`, `<circle cx="50" cy="-6" r="3" fill="#ffd23f"/>`, `<path d="M42 10 L58 10" stroke="#fff" stroke-width="2"/>`);
  if (hat.length) fit(hat);
  // necklaces
  if (c.necklace === 'gold') out.push(`<path d="M38 44 Q50 58 62 44" fill="none" stroke="#ffd23f" stroke-width="2.5"/>`);
  if (c.necklace === 'pearls') out.push([40, 44, 48, 52, 56, 60].map((x, i) => `<circle cx="${x}" cy="${46 + Math.sin((i / 5) * Math.PI) * 6}" r="2" fill="#f8f4ee" stroke="#cfc6b8" stroke-width=".5"/>`).join(''));
  if (c.necklace === 'medal') out.push(`<path d="M42 44 L50 56 L58 44" fill="none" stroke="#3c7be0" stroke-width="3"/>`, `<circle cx="50" cy="59" r="5" fill="#ffd23f" stroke="#c99a00"/>`);
  if (c.necklace === 'bowtie') out.push(`<path d="M42 44 L50 48 L42 52 Z M58 44 L50 48 L58 52 Z" fill="#e0443c"/>`, `<circle cx="50" cy="48" r="2" fill="#a52a2a"/>`);
  if (c.necklace === 'scarf') out.push(r(32, 42, 36, 7, '#e0443c', 'rx="3"'), r(56, 46, 7, 18, '#e0443c', 'rx="2"'));
  const size = opts.size ? `width="${opts.size}" height="${Math.round((opts.size * 128) / 100)}"` : '';
  return `<svg viewBox="0 -8 100 128" ${size} aria-hidden="true">${out.join('')}</svg>`;
}

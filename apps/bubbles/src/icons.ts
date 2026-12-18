// Little pictures for bubbles. Each bubble gets an emoji inferred from its name: first from a
// short hand-picked list for the most common life areas, then by matching the name against the
// labels and keywords of every emoji (~1,700, from emojibase). The person can search them all and
// choose another by tapping the picture in an opened bubble.

/** Hand-picked pictures and the words that suggest them (matched at the start of words). */
const CURATED: [string, string[]][] = [
  ['💼', ['work', 'job', 'office', 'career', 'boss', 'meeting', 'client', 'business']],
  ['🧒', ['kid', 'child', 'son', 'daughter', 'baby']],
  ['🏠', ['house', 'home', 'chore', 'yard', 'lawn', 'roof', 'diy']],
  ['💪', ['health', 'exercise', 'fitness', 'gym', 'workout', 'training']],
  ['💰', ['money', 'finance', 'budget', 'bill', 'tax', 'bank', 'saving', 'invest', 'debt']],
  ['🧑‍🤝‍🧑', ['friend', 'social', 'neighbo']],
  ['❤️', ['love', 'partner', 'wife', 'husband', 'spouse', 'marriage', 'relationship', 'romance']],
  ['🛒', ['grocer', 'shopping', 'errand']],
  ['✈️', ['travel', 'trip', 'vacation', 'holiday', 'flight']],
  ['📚', ['study', 'learn', 'reading', 'homework', 'course']],
  ['🏫', ['school', 'class', 'college', 'university']],
  ['🧘', ['meditat', 'relax', 'mental', 'self care', 'selfcare', 'me time']],
  ['📅', ['plan', 'schedule', 'calendar', 'admin', 'paperwork', 'organiz']],
  ['👪', ['family', 'parent']],
  ['🤝', ['volunteer', 'charity', 'service']],
  ['🎉', ['event', 'celebrat', 'party']],
];

/** What the picker shows before anything is typed into its search box. */
export const ICON_CHOICES = [
  ...new Set([
    ...CURATED.map(([icon]) => icon),
    '🩺', '🍳', '🚗', '🐶', '🎨', '🎵', '✍️', '💻', '🌱', '⛪', '🧺', '👵', '⭐', '🔥', '🌈', '☀️', '🎯',
    '🧩', '🛠️', '🧹', '🧾', '📦', '📞', '🎮', '⚽', '🚴', '🏊', '🥗', '☕', '🎁', '💡', '🐱', '🌻', '⛰️', '💭',
  ]),
];

export const FALLBACK_ICON = '💭';

interface EmojiEntry {
  unicode: string;
  /** Words of the label and keywords, lowercased. */
  label: string[];
  tags: string[];
  group: number;
  order: number;
}

let emojis: EmojiEntry[] = [];

interface CompactEmoji {
  unicode: string;
  label: string;
  tags?: string[];
  group?: number;
  order?: number;
}

/** Index emojibase's compact data, leaving out skin-tone parts, flags and lone letters. */
export function indexEmoji(data: CompactEmoji[]): void {
  emojis = data
    .filter((e) => e.group !== undefined && e.group !== 2 && e.group !== 9)
    .map((e) => ({
      unicode: e.unicode,
      label: words(e.label),
      tags: (e.tags ?? []).map((t) => t.toLowerCase()),
      group: e.group!,
      order: e.order ?? 99999,
    }));
}

/** Load the full emoji list in the background (it's a separate download). */
export async function loadEmoji(): Promise<void> {
  if (emojis.length) return;
  const mod = await import('emojibase-data/en/compact.json');
  indexEmoji(mod.default as CompactEmoji[]);
}

const STOP = new Set([
  'a', 'an', 'and', 'the', 'of', 'for', 'to', 'my', 'our', 'with', 'in', 'on', 'at', 'stuff', 'things',
  'thing', 'misc', 'other', 'new', 'thought', 'list', 'todo', 'todos', 'do', 'get', 'go', 'make',
]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** A word and its likely singular, so "plants" matches "plant" and "dishes" matches "dish". */
function forms(w: string): string[] {
  const out = [w];
  if (w.length > 4 && w.endsWith('ies')) out.push(w.slice(0, -3) + 'y');
  if (w.length > 4 && w.endsWith('es')) out.push(w.slice(0, -2));
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) out.push(w.slice(0, -1));
  return out;
}

/** How well an emoji fits these words; 0 means not at all. Earlier words count a bit more. */
function score(e: EmojiEntry, ws: string[]): number {
  let total = 0;
  ws.forEach((w, i) => {
    const weight = 1 - Math.min(i, 5) * 0.1;
    let best = 0;
    for (const f of forms(w)) {
      if (e.label.includes(f)) best = Math.max(best, 4);
      if (e.tags.includes(f)) best = Math.max(best, 3);
      if (f.length >= 4) {
        if (e.label.some((l) => l.startsWith(f))) best = Math.max(best, 2);
        if (e.tags.some((t) => t.startsWith(f))) best = Math.max(best, 1.5);
      }
    }
    total += best * weight;
  });
  if (!total) return 0;
  // Prefer things over faces and abstract symbols, and short, specific labels.
  if (e.group === 0) total -= 1;
  if (e.group === 8) total -= 0.5;
  return total - e.label.length * 0.05;
}

/** The best few emoji for some text, best first. */
export function searchEmoji(text: string, limit = 60): string[] {
  const ws = words(text).filter((w) => !STOP.has(w));
  if (!ws.length) return [];
  return emojis
    .map((e) => ({ e, s: score(e, ws) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.e.order - b.e.order)
    .slice(0, limit)
    .map((x) => x.e.unicode);
}

/** The picture a bubble shows: the one the person chose, or one inferred from its name. */
export function iconFor(text: string, chosen?: string): string {
  if (chosen) return chosen;
  const lower = text.toLowerCase();
  const ws = words(text);
  for (const [icon, keys] of CURATED) {
    if (keys.some((k) => k.includes(' ') && lower.includes(k))) return icon;
  }
  // The earliest word that suggests something wins: "House projects" is a house.
  for (const w of ws) {
    for (const [icon, keys] of CURATED) {
      if (keys.some((k) => w.startsWith(k))) return icon;
    }
  }
  return searchEmoji(text, 1)[0] ?? FALLBACK_ICON;
}

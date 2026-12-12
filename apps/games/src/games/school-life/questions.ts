// Class questions. Tim's page: going to class gives S.P. (smart points), which makes math and the rest easier.
// "At average S.P. math in elementary school is like 2+1=? but if you skip it gets to around 15+3."
import { COLOR_MIX, READING, SCIENCE, SPELL_EMOJI, SPELL_WORDS, type QuizQ } from './data';

export interface Question { prompt: string; big?: string; right: string; options: string[] }

const ri = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/** How hard questions are: the grade sets the base, and S.P. below average (50) makes them harder. */
export function tierFor(grade: number, sp: number): number {
  const base = [0, 0, 1, 1, 2, 2, 4, 5, 6, 7, 8, 9, 10][Math.min(12, grade)] ?? 11;
  const college = grade > 12 ? Math.min(3, grade - 12) : 0;
  const bump = sp < 50 ? (50 - sp) / 10 : -(sp - 50) / 30;
  return Math.max(0, Math.round(base + college + bump));
}

function numOptions(right: number, spread: number): string[] {
  const s = new Set<number>([right]);
  while (s.size < 4) { const w = right + ri(-spread, spread); if (w !== right && w >= 0) s.add(w); else if (w < 0) s.add(right + s.size); }
  return shuffle([...s].map(String));
}

export function mathQ(tier: number): Question {
  let q: string, a: number;
  if (tier <= 0) { const x = ri(0, 3), y = ri(1, 2); q = `${x} + ${y}`; a = x + y; }
  else if (tier === 1) { const x = ri(1, 5), y = ri(1, 4); q = `${x} + ${y}`; a = x + y; }
  else if (tier === 2) { if (Math.random() < 0.5) { const x = ri(3, 9), y = ri(1, x); q = `${x} − ${y}`; a = x - y; } else { const x = ri(2, 9), y = ri(2, 9); q = `${x} + ${y}`; a = x + y; } }
  else if (tier === 3) { const x = ri(11, 19), y = ri(2, 9); q = `${x} + ${y}`; a = x + y; } // like 15 + 3
  else if (tier === 4) { if (Math.random() < 0.5) { const x = ri(12, 60), y = ri(11, 39); q = `${x} + ${y}`; a = x + y; } else { const x = ri(30, 90), y = ri(11, 29); q = `${x} − ${y}`; a = x - y; } }
  else if (tier === 5) { const x = ri(2, 6), y = ri(2, 9); q = `${x} × ${y}`; a = x * y; }
  else if (tier === 6) { const x = ri(3, 12), y = ri(3, 12); q = `${x} × ${y}`; a = x * y; }
  else if (tier === 7) { const y = ri(2, 12), a0 = ri(2, 12); q = `${y * a0} ÷ ${y}`; a = a0; }
  else if (tier === 8) { const x = ri(2, 30), b = ri(x + 2, 60); q = `x + ${x} = ${b}. x = ?`; a = b - x; }
  else if (tier === 9) { const k = ri(2, 9), x = ri(2, 12); q = `${k}x = ${k * x}. x = ?`; a = x; }
  else if (tier === 10) { const x = ri(4, 15); q = `${x}²`; a = x * x; }
  else if (tier === 11) { const k = ri(2, 9), x = ri(2, 12), b = ri(1, 20); q = `${k}x + ${b} = ${k * x + b}. x = ?`; a = x; }
  else if (tier === 12) { const x = ri(12, 45), y = ri(12, 45); q = `${x} × ${y}`; a = x * y; }
  else { const b = ri(2, 3), e = ri(4, 8), c = ri(10, 99); q = `${b}^${e} + ${c}`; a = b ** e + c; }
  return { prompt: 'Solve it!', big: `${q.includes('=') ? q : q + ' = ?'}`, right: String(a), options: numOptions(a, Math.max(3, Math.ceil(Math.abs(a) * 0.25))) };
}

function misspell(w: string): string {
  const i = ri(1, Math.max(1, w.length - 2));
  const r = Math.random();
  const vow = 'aeiou';
  if (r < 0.25 && w.length > 3) return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2); // swap
  if (r < 0.5) return w.slice(0, i) + w[i] + w.slice(i); // double
  if (r < 0.7 && w.length > 3) return w.slice(0, i) + w.slice(i + 1); // drop
  const v = [...w].map((c, k) => ({ c, k })).filter(({ c }) => vow.includes(c.toLowerCase()));
  if (v.length) { const { k } = pick(v); return w.slice(0, k) + pick([...vow].filter((c) => c !== w[k])) + w.slice(k + 1); }
  return w + 'e';
}
export function spellQ(tier: number): Question {
  const words = SPELL_WORDS[Math.min(SPELL_WORDS.length - 1, Math.floor(tier / 2.2))];
  const w = pick(words);
  const s = new Set<string>([w]);
  for (let k = 0; s.size < 4 && k < 40; k++) { const m = misspell(w); if (m !== w) s.add(m); }
  return { prompt: 'Which one is spelled right?', big: SPELL_EMOJI[w] ?? '🔤', right: w, options: shuffle([...s]) };
}
export function readQ(tier: number): Question {
  const set = READING[Math.min(READING.length - 1, Math.floor(tier / 3))];
  const r = pick(set);
  return { prompt: r.q, big: r.text, right: r.right, options: shuffle([r.right, ...r.wrong]) };
}
const quiz = (list: QuizQ[]): Question => { const r = pick(list); return { prompt: r.q, right: r.right, options: shuffle([r.right, ...r.wrong]) }; };
export const scienceQ = () => quiz(SCIENCE);
export const artQ = () => ({ ...quiz(COLOR_MIX), prompt: 'Mix the paint!' } as Question);

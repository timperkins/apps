import { TOPPINGS, type Topping } from './game';

// Pizza drawings as SVG strings. Every topping has its own fixed spots, so a pizza looks the
// same each time it is drawn.

function spots(seed: number, n: number): [number, number][] {
  const out: [number, number][] = [];
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.9;
    const r = 10 + rnd() * 22;
    out.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]);
  }
  return out;
}

const ICON = Object.fromEntries(TOPPINGS.map((t) => [t.id, t.icon]));

/** A pizza seen from above. `bake` 0..1 browns the crust and melts the cheese. */
export function pizzaSvg(toppings: Topping[], opts: { bake?: number; burnt?: boolean } = {}): string {
  const bake = opts.bake ?? 1;
  const has = new Set(toppings);
  const crust = opts.burnt ? '#3b2a22' : bake >= 1 ? '#d9963f' : '#f1d39b';
  const parts: string[] = [];
  parts.push(`<circle cx="50" cy="50" r="46" fill="${crust}"/>`);
  parts.push(`<circle cx="50" cy="50" r="46" fill="none" stroke="#0002" stroke-width="2"/>`);
  parts.push(`<circle cx="50" cy="50" r="39" fill="${opts.burnt ? '#2a1d18' : '#f7e2b6'}"/>`);
  if (!opts.burnt) {
    if (has.has('sauce')) parts.push(`<circle cx="50" cy="50" r="38" fill="#d7392b"/>`);
    if (has.has('cheese')) {
      const c = bake >= 1 ? '#ffcf4a' : '#fff1b8';
      parts.push(
        `<path d="M50 16 C64 14 80 26 84 42 C88 58 80 76 64 82 C50 88 30 84 22 70 C14 56 16 36 28 24 C34 19 42 16 50 16Z" fill="${c}" opacity="0.95"/>`,
      );
      if (bake >= 1) for (const [x, y] of spots(3, 6)) parts.push(`<circle cx="${x}" cy="${y}" r="3" fill="#f0a830" opacity="0.6"/>`);
    }
    let seed = 10;
    for (const t of TOPPINGS) {
      seed += 7;
      if (!has.has(t.id) || t.id === 'sauce' || t.id === 'cheese') continue;
      if (t.id === 'pepperoni') {
        for (const [x, y] of spots(seed, 7))
          parts.push(`<circle cx="${x}" cy="${y}" r="6.5" fill="#b3261e"/><circle cx="${x - 1.5}" cy="${y - 1.5}" r="2" fill="#d9483e"/>`);
      } else {
        for (const [x, y] of spots(seed, 5))
          parts.push(`<text x="${x}" y="${y}" font-size="11" text-anchor="middle" dominant-baseline="central">${ICON[t.id]}</text>`);
      }
    }
  } else {
    parts.push(`<text x="50" y="52" font-size="34" text-anchor="middle" dominant-baseline="central">💨</text>`);
  }
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${parts.join('')}</svg>`;
}

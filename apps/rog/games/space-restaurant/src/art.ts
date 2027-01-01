// Alien customers, drawn from a number so every device draws the same alien.

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

const NAMES_A = ['Zor', 'Bli', 'Qua', 'Glo', 'Fiz', 'Mub', 'Yop', 'Kri', 'Splo', 'Vex', 'Nub', 'Tri'];
const NAMES_B = ['p', 'bo', 'x', 'rk', 'zle', 'nk', 'mo', 'ff', 'gg', 'lu', 'tz', 'ble'];

export function alienName(seed: number): string {
  const r = rng(seed + 7);
  return NAMES_A[Math.floor(r() * NAMES_A.length)] + NAMES_B[Math.floor(r() * NAMES_B.length)];
}

export type Mood = 'happy' | 'ok' | 'grumpy' | 'mad';

export function alienSvg(seed: number, mood: Mood): string {
  const r = rng(seed);
  const hue = Math.floor(r() * 360);
  const body = `hsl(${hue} 70% 58%)`;
  const dark = `hsl(${hue} 60% 38%)`;
  const belly = `hsl(${hue} 80% 75%)`;
  const shape = Math.floor(r() * 3);
  const eyes = 1 + Math.floor(r() * 3);
  const antennae = Math.floor(r() * 3);
  const spots = r() < 0.5;
  const hornHue = (hue + 180) % 360;

  let bodyPath: string;
  if (shape === 0) bodyPath = `<ellipse cx="50" cy="62" rx="34" ry="32" fill="${body}" stroke="${dark}" stroke-width="3"/>`;
  else if (shape === 1)
    bodyPath = `<path d="M22 92 Q18 30 50 22 Q82 30 78 92 Z" fill="${body}" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>`;
  else
    bodyPath = `<path d="M16 92 Q14 50 30 40 Q50 26 70 40 Q86 50 84 92 Q75 84 66 92 Q58 84 50 92 Q42 84 34 92 Q25 84 16 92 Z" fill="${body}" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>`;

  let ant = '';
  const antXs = antennae === 1 ? [50] : antennae === 2 ? [38, 62] : [];
  for (const x of antXs) {
    const tipX = x + (x < 50 ? -8 : x > 50 ? 8 : 0);
    ant += `<path d="M${x} 34 Q${x} 18 ${tipX} 10" fill="none" stroke="${dark}" stroke-width="3" stroke-linecap="round"/><circle cx="${tipX}" cy="10" r="5" fill="hsl(${hornHue} 90% 60%)" stroke="${dark}" stroke-width="2"/>`;
  }

  let spotSvg = '';
  if (spots)
    for (let i = 0; i < 3; i++)
      spotSvg += `<circle cx="${28 + r() * 44}" cy="${70 + r() * 14}" r="${3 + r() * 3}" fill="${dark}" opacity="0.35"/>`;

  const eyeY = shape === 1 ? 46 : 52;
  const eyeXs = eyes === 1 ? [50] : eyes === 2 ? [40, 60] : [36, 50, 64];
  const er = eyes === 1 ? 11 : 8;
  let eyeSvg = '';
  for (const x of eyeXs) {
    eyeSvg += `<circle cx="${x}" cy="${eyeY}" r="${er}" fill="#fff" stroke="${dark}" stroke-width="2"/>`;
    eyeSvg += `<circle cx="${x + 1}" cy="${eyeY + 1}" r="${er * 0.45}" fill="#1b1030"/>`;
    eyeSvg += `<circle cx="${x + 3}" cy="${eyeY - 2}" r="${er * 0.18}" fill="#fff"/>`;
    if (mood === 'mad' || mood === 'grumpy')
      eyeSvg += `<path d="M${x - er} ${eyeY - er - 2} L${x + er} ${eyeY - er + (mood === 'mad' ? 6 : 3)}" stroke="${dark}" stroke-width="3" stroke-linecap="round"/>`;
  }

  const my = eyeY + 20;
  let mouth: string;
  if (mood === 'happy') mouth = `<path d="M38 ${my} Q50 ${my + 14} 62 ${my}" fill="#5a1530" stroke="${dark}" stroke-width="2.5" stroke-linecap="round"/>`;
  else if (mood === 'ok') mouth = `<path d="M40 ${my + 2} Q50 ${my + 8} 60 ${my + 2}" fill="none" stroke="${dark}" stroke-width="3" stroke-linecap="round"/>`;
  else if (mood === 'grumpy') mouth = `<path d="M40 ${my + 4} L60 ${my + 4}" stroke="${dark}" stroke-width="3" stroke-linecap="round"/>`;
  else mouth = `<path d="M38 ${my + 8} Q50 ${my - 4} 62 ${my + 8}" fill="none" stroke="${dark}" stroke-width="3" stroke-linecap="round"/>`;

  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    ${ant}${bodyPath}
    <ellipse cx="50" cy="80" rx="20" ry="10" fill="${belly}" opacity="0.6"/>
    ${spotSvg}${eyeSvg}${mouth}
  </svg>`;
}

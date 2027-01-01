// Draws the rocket (and the engine, battery, launch pad and remote) as SVG strings.

import { blend } from './real';
import { hull } from './scene';

export type Pattern = 'plain' | 'stripes' | 'stars' | 'spots';
export type Kind = 'engine' | 'power';

export interface Design {
  wings: boolean;
  name: string;
  color: string;
  pattern: Pattern;
  kind: Kind;
  /** A data URL of the pilot's face, shown in the round window. */
  face: string | null;
}

export interface RocketState {
  /** The engine is in the hole (engine rockets). */
  engineIn?: boolean;
  /** How many batteries are in (power rockets, 0 to 2). */
  batteries?: number;
  /** Show fire (or sparks) coming out of the bottom. */
  flame?: boolean;
  /** Make the hole / battery box glow to show where the part goes. */
  glow?: boolean;
}

export const COLORS = ['#e63946', '#f4802a', '#f7c531', '#3fa34d', '#2f7fe0', '#8a4fd8', '#ee6fb1', '#f2f2f2'];
export const PATTERNS: { id: Pattern; label: string }[] = [
  { id: 'plain', label: 'Plain' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'stars', label: 'Stars' },
  { id: 'spots', label: 'Spots' },
];

let uid = 0;

/** Mixes a hex color toward black (amt < 0) or white (amt > 0). */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt),
  );
  return `rgb(${ch.join(',')})`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const BODY = 'M50 4 C70 22 80 52 80 88 L80 168 Q80 178 70 178 L30 178 Q20 178 20 168 L20 88 C20 52 30 22 50 4 Z';

function patternShapes(p: Pattern, color: string): string {
  const ink = color === '#f2f2f2' ? '#e63946' : color === '#f7c531' ? '#f4802a' : 'rgba(255,255,255,0.55)';
  if (p === 'stripes') {
    return [60, 100, 140].map((y) => `<rect x="0" y="${y}" width="100" height="12" fill="${ink}"/>`).join('');
  }
  if (p === 'stars') {
    const star = (x: number, y: number, r: number) => {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r;
        pts.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${ink}"/>`;
    };
    return star(32, 108, 7) + star(68, 132, 7) + star(36, 156, 6) + star(64, 100, 5) + star(50, 40, 6);
  }
  if (p === 'spots') {
    return [
      [30, 104, 6],
      [66, 116, 7],
      [42, 140, 5],
      [70, 156, 5],
      [30, 166, 4],
      [58, 42, 5],
    ]
      .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}"/>`)
      .join('');
  }
  return '';
}

/** Light across a round steel part, from left to right. */
const steel = (id: string, a = '#5a626b', b = '#e6eaee', c = '#2c3137') =>
  `<linearGradient id="${id}"><stop offset="0" stop-color="${a}"/><stop offset=".28" stop-color="${b}"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;

/** The engine: pumps and pipes on a steel bell. Centered on (0,0). */
export function engineShape(): string {
  const id = `e${++uid}`;
  return `<defs>${steel(id)}${steel(id + 'c', '#8a4a22', '#f0b07a', '#4a220c')}</defs>
    <path d="M-7 -2 C-8 6 -14 12 -18 19 Q0 23 18 19 C14 12 8 6 7 -2 Z" fill="url(#${id})" stroke="#1a1d21" stroke-width=".8"/>
    <path d="M-10 6 Q0 8.5 10 6 M-13 11 Q0 14 13 11 M-16 16 Q0 19.5 16 16" stroke="#1a1d21" stroke-opacity=".5" stroke-width=".8" fill="none"/>
    <ellipse cx="0" cy="19.4" rx="17.6" ry="2.4" fill="#120d0b"/>
    <rect x="-13" y="-12" width="26" height="10" rx="2.5" fill="url(#${id})" stroke="#1a1d21" stroke-width=".8"/>
    <path d="M-13 -7 C-19 -6 -17 3 -9 4 M13 -7 C19 -6 17 3 9 4" stroke="url(#${id}c)" stroke-width="2.6" fill="none"/>
    <path d="M-13 -7 C-19 -6 -17 3 -9 4 M13 -7 C19 -6 17 3 9 4" stroke="#fff" stroke-opacity=".35" stroke-width=".7" fill="none"/>
    ${[-10, -5, 0, 5, 10].map((x) => `<circle cx="${x}" cy="-9.6" r="1" fill="#2a2e33"/><circle cx="${x - 0.3}" cy="-9.9" r=".5" fill="#f2f4f6"/>`).join('')}`;
}

/** A battery, centered on (0,0), standing up. */
export function batteryShape(): string {
  const id = `b${++uid}`;
  return `<defs>${steel(id)}${steel(id + 'g', '#1f7a3a', '#7fd894', '#0a3216')}${steel(id + 'k', '#24272b', '#8a9098', '#08090a')}</defs>
    <rect x="-4.5" y="-17" width="9" height="4.4" rx="1.4" fill="url(#${id})"/>
    <rect x="-9" y="-14" width="18" height="30" rx="2.4" fill="url(#${id}g)"/>
    <path d="M-9 5 H9 V13.6 Q9 16 6.6 16 H-6.6 Q-9 16 -9 13.6 Z" fill="url(#${id}k)"/>
    <rect x="-9" y="-14" width="18" height="2" rx="1" fill="url(#${id})"/>
    <rect x="-9" y="4.2" width="18" height="1.2" fill="#e6c56a"/>
    <path d="M0,-9 v8 M-4,-5 h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
}

export function rocketSvg(d: Design, s: RocketState = {}, cls = ''): string {
  const id = `r${++uid}`;
  const nose = d.color === '#e63946' ? '#f2f2f2' : '#e63946';

  const fin = (flip: string) => `<g transform="${flip}">
      <path d="M22 112 L-8 166 L-8 186 L22 170 Z" fill="url(#${id}n)"/>
      <path d="M22 112 L-8 166 L-8 186 L22 170 Z" fill="url(#${id}f)"/>
      <path d="M22 112 L-8 166 L-8 186" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.4"/>
      <path d="M18 128 L-1 164 M18 150 L-4 176" stroke="#000" stroke-opacity=".3" stroke-width=".8"/>
      ${[[16, 130], [10, 141], [4, 152], [-2, 163]].map(([x, y]) => `<circle cx="${x + 3}" cy="${y + 3}" r=".9" fill="#000" opacity=".45"/>`).join('')}</g>`;
  const wings = d.wings ? fin('') + fin('translate(100 0) scale(-1 1)') : '';

  const face = d.face
    ? `<image href="${d.face}" x="32" y="56" width="36" height="36" clip-path="url(#${id}w)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="50" cy="74" r="18" fill="url(#${id}g)"/>`;

  const name = d.name.trim().slice(0, 12);
  const size = Math.min(13, 88 / Math.max(1, name.length * 0.62));
  const nameFill = d.color === '#f2f2f2' || d.color === '#f7c531' ? '#1d2228' : '#fff';
  const nameEl = name
    ? `<text x="50" y="${122 + size / 3}" text-anchor="middle" font-size="${size.toFixed(1)}" font-family="'Lilita One', system-ui, sans-serif" fill="${nameFill}" stroke="${shade(d.color, -0.5)}" stroke-width="2.4" paint-order="stroke">${esc(name)}</text>`
    : '';

  let bottom = '';
  if (d.kind === 'engine') {
    const glow = s.glow && !s.engineIn ? `<ellipse cx="50" cy="178" rx="22" ry="11" fill="#ffe14d" opacity="0.7" class="pulse"/>` : '';
    bottom = s.engineIn
      ? `<g transform="translate(50 190)">${engineShape()}</g>`
      : `${glow}<ellipse cx="50" cy="177" rx="15" ry="6.5" fill="#0a0b0d" stroke="#8a929a" stroke-width="1.6"/>`;
  } else {
    const n = s.batteries ?? 0;
    const glow = s.glow && n < 2 ? `<rect x="31" y="137" width="38" height="38" rx="8" fill="#ffe14d" opacity="0.7" class="pulse"/>` : '';
    bottom = `${glow}<rect x="34" y="140" width="32" height="32" rx="3" fill="#0c0e11" stroke="#8a929a" stroke-width="1.8"/>
      ${n >= 1 ? `<g transform="translate(42 156) scale(0.78)">${batteryShape()}</g>` : ''}
      ${n >= 2 ? `<g transform="translate(58 156) scale(0.78)">${batteryShape()}</g>` : ''}`;
  }

  let flame = '';
  if (s.flame) {
    flame =
      d.kind === 'engine'
        ? `<g class="flame" transform="translate(50 ${s.engineIn ? 206 : 182})">
             <path d="M-15 0 Q-24 38 0 92 Q24 38 15 0 Z" fill="url(#${id}h)" filter="url(#${id}s)"/>
             <path d="M-10 0 Q-13 30 0 66 Q13 30 10 0 Z" fill="url(#${id}m)" filter="url(#${id}s)"/>
             <path d="M-5 0 Q-6 16 0 34 Q6 16 5 0 Z" fill="#fffbe8" filter="url(#${id}t)"/>
           </g>`
        : `<g class="flame" transform="translate(50 180)">
             <path d="M-14 0 Q-20 38 0 84 Q20 38 14 0 Z" fill="url(#${id}i)" filter="url(#${id}s)"/>
             <path d="M-6 2 L4 24 L-4 26 L6 54 L-10 22 L-2 20 Z" fill="#dff2ff" filter="url(#${id}t)"/>
             <path d="M-5 3 L3 24 L-4 25.5 L4 50" fill="none" stroke="#fff" stroke-width="1.4"/>
           </g>`;
  }

  return `<svg class="rocket ${cls}" viewBox="-14 0 128 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <clipPath id="${id}b"><path d="${BODY}"/></clipPath>
      <clipPath id="${id}w"><circle cx="50" cy="74" r="18"/></clipPath>
      <pattern id="${id}p" width="70" height="70" patternUnits="userSpaceOnUse"><image href="${hull(d.color)}" width="70" height="70"/></pattern>
      <pattern id="${id}n" width="70" height="70" patternUnits="userSpaceOnUse"><image href="${hull(nose)}" width="70" height="70"/></pattern>
      <linearGradient id="${id}r" x1="20" x2="80" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset=".14" stop-color="#000" stop-opacity=".12"/>
        <stop offset=".25" stop-color="#fff" stop-opacity=".5"/><stop offset=".34" stop-color="#fff" stop-opacity=".12"/>
        <stop offset=".55" stop-color="#000" stop-opacity=".06"/><stop offset=".86" stop-color="#000" stop-opacity=".58"/>
        <stop offset=".95" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/>
      </linearGradient>
      <linearGradient id="${id}f"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
      <linearGradient id="${id}q" x2="1" y2="1"><stop offset="0" stop-color="#fff6d8"/><stop offset=".35" stop-color="#d3a748"/><stop offset=".7" stop-color="#6d4a14"/><stop offset="1" stop-color="#e6c57c"/></linearGradient>
      <radialGradient id="${id}g" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#9cc4dc"/><stop offset=".4" stop-color="#2d5572"/><stop offset="1" stop-color="#07121c"/></radialGradient>
      ${s.flame ? `<linearGradient id="${id}h" x2="0" y2="1"><stop offset="0" stop-color="#ffb545"/><stop offset=".5" stop-color="#f4641a" stop-opacity=".9"/><stop offset="1" stop-color="#a81f08" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}m" x2="0" y2="1"><stop offset="0" stop-color="#fff4c4"/><stop offset=".6" stop-color="#ffc43a"/><stop offset="1" stop-color="#ff8a1e" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}i" x2="0" y2="1"><stop offset="0" stop-color="#d9f2ff"/><stop offset=".4" stop-color="#4aa8f4" stop-opacity=".9"/><stop offset="1" stop-color="#1b3fb0" stop-opacity="0"/></linearGradient>
      <filter id="${id}s" x="-.5" y="-.2" width="2" height="1.4"><feGaussianBlur stdDeviation="2.6"/></filter>
      <filter id="${id}t" x="-.5" y="-.2" width="2" height="1.4"><feGaussianBlur stdDeviation="1.1"/></filter>` : ''}
    </defs>
    ${flame}
    ${wings}
    <path d="${BODY}" fill="${d.color}"/>
    <path d="${BODY}" fill="url(#${id}p)"/>
    <g clip-path="url(#${id}b)">
      ${patternShapes(d.pattern, d.color)}
      <path d="M0 0 H100 V34 Q50 44 0 34 Z" fill="url(#${id}n)"/>
      <g fill="none" stroke="#000" stroke-opacity=".38" stroke-width=".9"><path d="M0 34 Q50 44 100 34 M0 98 Q50 106 100 98 M0 131 Q50 139 100 131 M0 164 Q50 172 100 164"/></g>
      <g fill="none" stroke="#fff" stroke-opacity=".4" stroke-width=".7"><path d="M0 35 Q50 45 100 35 M0 99 Q50 107 100 99 M0 132 Q50 140 100 132 M0 165 Q50 173 100 165"/></g>
      ${[95, 128, 161].map((y) => [25, 33, 42, 58, 67, 75].map((x) => `<circle cx="${x}" cy="${(y + 4 - ((x - 50) / 25) ** 2 * 2).toFixed(1)}" r=".85" fill="#000" opacity=".4"/><circle cx="${x - 0.3}" cy="${(y + 3.7 - ((x - 50) / 25) ** 2 * 2).toFixed(1)}" r=".45" fill="#fff" opacity=".7"/>`).join('')).join('')}
      <rect x="0" y="0" width="100" height="200" fill="url(#${id}r)"/>
      <path d="M20 172 H80 V182 H20 Z" fill="#000" opacity=".3"/>
    </g>
    <path d="${BODY}" fill="none" stroke="${blend(d.color, '#000000', 0.75)}" stroke-opacity=".7" stroke-width="1"/>
    ${face}
    <circle cx="50" cy="74" r="17" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="3"/>
    <path d="M37.5 70 A13.5 13.5 0 0 1 52 60.5" stroke="#fff" stroke-opacity=".75" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <circle cx="50" cy="74" r="20" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="5.4"/>
    <circle cx="50" cy="74" r="19.6" fill="none" stroke="url(#${id}q)" stroke-width="4.6"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<circle cx="${(50 + Math.cos(i * 0.785 + 0.39) * 19.6).toFixed(1)}" cy="${(74 + Math.sin(i * 0.785 + 0.39) * 19.6).toFixed(1)}" r="1" fill="#3a2608"/>`).join('')}
    ${nameEl}
    ${bottom}
  </svg>`;
}

/** The launch pad: a tripod with a little platform, like the drawing. */
export function padSvg(): string {
  const id = `p${++uid}`;
  const leg = (x: number) => `<path d="M${77 + (x - 80) * 0.05} 14 L${x - 4} 84 H${x + 4} L${83 + (x - 80) * 0.05} 14 Z" fill="url(#${id})" stroke="#15181b" stroke-width=".6"/>`;
  return `<svg class="pad" viewBox="0 0 160 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>${steel(id)}${steel(id + 'y', '#c98f14', '#ffe08a', '#6a4604')}
      <linearGradient id="${id}t" x2="0" y2="1"><stop offset="0" stop-color="#eef1f4"/><stop offset=".25" stop-color="#9aa2aa"/><stop offset="1" stop-color="#3a4047"/></linearGradient>
      <pattern id="${id}h" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="skewX(-30)"><rect width="12" height="12" fill="#e0a822"/><rect width="6" height="12" fill="#1c1c1c"/></pattern></defs>
    <ellipse cx="80" cy="85" rx="72" ry="4.5" fill="#000" opacity=".4"/>
    ${leg(80)}${leg(22)}${leg(138)}
    <path d="M46 52 H114 M36 66 H124" stroke="#15181b" stroke-width="4.4"/><path d="M46 51.4 H114 M36 65.4 H124" stroke="#a9b1b9" stroke-width="2.4"/>
    <path d="M50 52 L80 66 L110 52" stroke="#6a727a" stroke-width="1.8" fill="none"/>
    ${[22, 80, 138].map((x) => `<rect x="${x - 9}" y="82" width="18" height="4.6" rx="1.2" fill="url(#${id}y)" stroke="#15181b" stroke-width=".6"/>`).join('')}
    <rect x="42" y="5" width="76" height="14" rx="2" fill="url(#${id}t)" stroke="#15181b" stroke-width=".8"/>
    <rect x="42" y="12" width="76" height="5" fill="url(#${id}h)"/>
    <rect x="42" y="12" width="76" height="5" fill="url(#${id})" opacity=".3"/>
    ${[47, 58, 69, 80, 91, 102, 113].map((x) => `<circle cx="${x}" cy="9" r="1.1" fill="#22262a"/><circle cx="${x - 0.4}" cy="8.6" r=".5" fill="#fff"/>`).join('')}
  </svg>`;
}

/** The remote: a box with an antenna and a round button. */
export function remoteSvg(): string {
  const id = `c${++uid}`;
  return `<svg viewBox="0 0 120 170" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>${steel(id)}
      <linearGradient id="${id}b" x2="1" y2="1"><stop offset="0" stop-color="#f4c64a"/><stop offset=".5" stop-color="#d69a1c"/><stop offset="1" stop-color="#7d5206"/></linearGradient>
      <radialGradient id="${id}k" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#ff9c8c"/><stop offset=".3" stop-color="#d8242a"/><stop offset="1" stop-color="#5a060c"/></radialGradient>
      <pattern id="${id}p" width="80" height="80" patternUnits="userSpaceOnUse"><image href="${hull('#d9a024')}" width="80" height="80"/></pattern></defs>
    <rect x="32.4" y="6" width="3.4" height="40" fill="url(#${id})"/><rect x="31" y="26" width="6.2" height="20" rx="1" fill="url(#${id})"/>
    <circle cx="34" cy="6" r="4.6" fill="url(#${id}k)"/>
    <rect x="6" y="40" width="108" height="124" rx="14" fill="url(#${id}b)"/>
    <rect x="6" y="40" width="108" height="124" rx="14" fill="url(#${id}p)" opacity=".6"/>
    <rect x="7.4" y="41.4" width="105.2" height="121.2" rx="12.6" fill="none" stroke="#fff3c4" stroke-opacity=".6" stroke-width="1.6"/>
    <rect x="6" y="40" width="108" height="124" rx="14" fill="none" stroke="#2a1a02" stroke-width="1.4"/>
    ${[[15, 49], [105, 49], [15, 155], [105, 155]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="url(#${id})"/><path d="M${x - 2} ${y - 1.4} L${x + 2} ${y + 1.4}" stroke="#15181b" stroke-width="1"/>`).join('')}
    <text x="60" y="62" text-anchor="middle" font-family="'Lilita One', system-ui, sans-serif" font-size="12" letter-spacing="2" fill="#3a2504">LAUNCH</text>
    <circle cx="60" cy="112" r="36" fill="url(#${id})"/><circle cx="60" cy="112" r="32" fill="#0d0e10"/>
    <ellipse cx="60" cy="116" rx="28" ry="26" fill="#3c0408"/>
    <g class="btn-top"><circle cx="60" cy="108" r="28" fill="url(#${id}k)"/><ellipse cx="52" cy="94" rx="13" ry="6.5" fill="#fff" opacity=".45" transform="rotate(-24 52 94)"/></g>
  </svg>`;
}

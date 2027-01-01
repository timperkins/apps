// Draws the rocket (and the engine, battery, launch pad and remote) as SVG strings.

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

/** The engine: a shaded pentagon with a nozzle, like the drawing. Centered on (0,0). */
export function engineShape(): string {
  return `
    <polygon points="-15,-12 15,-12 19,6 0,20 -19,6" fill="#6d7480" stroke="#2c3038" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-15,-12 L-4,18 M-7,-12 L2,19 M1,-12 L8,15 M9,-12 L14,10 M-17,0 L17,0" stroke="#3d434d" stroke-width="1.6" opacity="0.8"/>
    <polygon points="-15,-12 15,-12 13,-6 -13,-6" fill="#a7afbb"/>`;
}

/** A battery, centered on (0,0), standing up. */
export function batteryShape(): string {
  return `
    <rect x="-5" y="-17" width="10" height="4" rx="1.5" fill="#c9ccd1"/>
    <rect x="-9" y="-14" width="18" height="30" rx="4" fill="#2ea44f" stroke="#145c28" stroke-width="2"/>
    <rect x="-9" y="6" width="18" height="10" rx="2" fill="#1d2228"/>
    <path d="M0,-9 v8 M-4,-5 h8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`;
}

export function rocketSvg(d: Design, s: RocketState = {}, cls = ''): string {
  const id = `r${++uid}`;
  const dark = shade(d.color, -0.3);
  const nose = d.color === '#e63946' ? '#f2f2f2' : '#e63946';

  const wings = d.wings
    ? `<path d="M22 112 L-8 166 L-8 186 L22 170 Z" fill="${dark}" stroke="#1d2228" stroke-width="3" stroke-linejoin="round"/>
       <path d="M78 112 L108 166 L108 186 L78 170 Z" fill="${dark}" stroke="#1d2228" stroke-width="3" stroke-linejoin="round"/>`
    : '';

  const face = d.face
    ? `<image href="${d.face}" x="32" y="56" width="36" height="36" clip-path="url(#${id}w)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="50" cy="74" r="18" fill="#9ad7ff"/><path d="M40 66 Q44 61 50 60" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>`;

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
      : `${glow}<ellipse cx="50" cy="178" rx="15" ry="7" fill="#14171c" stroke="#3d434d" stroke-width="2"/>`;
  } else {
    const n = s.batteries ?? 0;
    const glow = s.glow && n < 2 ? `<rect x="31" y="137" width="38" height="38" rx="8" fill="#ffe14d" opacity="0.7" class="pulse"/>` : '';
    bottom = `${glow}<rect x="34" y="140" width="32" height="32" rx="5" fill="#14171c" stroke="#3d434d" stroke-width="2"/>
      ${n >= 1 ? `<g transform="translate(42 156) scale(0.78)">${batteryShape()}</g>` : ''}
      ${n >= 2 ? `<g transform="translate(58 156) scale(0.78)">${batteryShape()}</g>` : ''}`;
  }

  let flame = '';
  if (s.flame) {
    flame =
      d.kind === 'engine'
        ? `<g class="flame" transform="translate(50 ${s.engineIn ? 206 : 182})">
             <path d="M-16 0 Q-20 40 0 90 Q20 40 16 0 Z" fill="#ff7b1c"/>
             <path d="M-10 0 Q-12 28 0 60 Q12 28 10 0 Z" fill="#ffd23f"/>
             <path d="M-5 0 Q-6 14 0 30 Q6 14 5 0 Z" fill="#fff6cc"/>
           </g>`
        : `<g class="flame" transform="translate(50 180)">
             <path d="M-14 0 Q-18 40 0 80 Q18 40 14 0 Z" fill="#4fc3ff" opacity="0.85"/>
             <path d="M-6 2 L4 24 L-4 26 L6 54 L-10 22 L-2 20 Z" fill="#fff36b" stroke="#fff" stroke-width="1.5"/>
           </g>`;
  }

  return `<svg class="rocket ${cls}" viewBox="-14 0 128 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <clipPath id="${id}b"><path d="${BODY}"/></clipPath>
      <clipPath id="${id}w"><circle cx="50" cy="74" r="18"/></clipPath>
    </defs>
    ${flame}
    ${wings}
    <path d="${BODY}" fill="${d.color}"/>
    <g clip-path="url(#${id}b)">
      ${patternShapes(d.pattern, d.color)}
      <path d="M0 0 H100 V34 Q50 44 0 34 Z" fill="${nose}"/>
      <rect x="62" y="20" width="10" height="170" fill="#fff" opacity="0.18"/>
      <rect x="20" y="20" width="8" height="170" fill="#000" opacity="0.12"/>
    </g>
    <path d="${BODY}" fill="none" stroke="#1d2228" stroke-width="3.5" stroke-linejoin="round"/>
    ${face}
    <circle cx="50" cy="74" r="18" fill="none" stroke="#c9ccd1" stroke-width="5"/>
    <circle cx="50" cy="74" r="20.5" fill="none" stroke="#1d2228" stroke-width="1.5"/>
    ${nameEl}
    ${bottom}
  </svg>`;
}

/** The launch pad: a tripod with a little platform, like the drawing. */
export function padSvg(): string {
  return `<svg class="pad" viewBox="0 0 160 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g stroke="#3a3f47" stroke-width="6" stroke-linecap="round">
      <line x1="80" y1="14" x2="22" y2="86"/>
      <line x1="80" y1="14" x2="138" y2="86"/>
      <line x1="80" y1="14" x2="80" y2="86"/>
    </g>
    <g stroke="#7d8591" stroke-width="3" stroke-linecap="round">
      <line x1="48" y1="54" x2="112" y2="54"/>
    </g>
    <rect x="44" y="6" width="72" height="12" rx="4" fill="#9aa3ad" stroke="#3a3f47" stroke-width="3"/>
  </svg>`;
}

/** The remote: a box with an antenna and a round button. */
export function remoteSvg(): string {
  return `<svg viewBox="0 0 120 170" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <line x1="34" y1="44" x2="34" y2="4" stroke="#2c3038" stroke-width="5" stroke-linecap="round"/>
    <circle cx="34" cy="5" r="5" fill="#e63946"/>
    <rect x="6" y="40" width="108" height="124" rx="16" fill="#ffcf33" stroke="#2c3038" stroke-width="5"/>
    <rect x="18" y="52" width="84" height="12" rx="6" fill="#2c3038" opacity="0.25"/>
    <circle cx="60" cy="112" r="34" fill="#2c3038"/>
    <circle class="btn-top" cx="60" cy="108" r="28" fill="#e63946" stroke="#9c1b26" stroke-width="3"/>
    <circle cx="51" cy="99" r="7" fill="#fff" opacity="0.5"/>
  </svg>`;
}

// Drawn art: the big cookie and the rolling pin icon (no emoji for that one).

function wobblyCircle(cx: number, cy: number, r: number, seed: number): string {
  const pts: string[] = [];
  const n = 36;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + 0.025 * Math.sin(a * 5 + seed) + 0.018 * Math.sin(a * 11 + seed * 2));
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

// Chocolate chunks: x, y, size, turn
const CHIPS: [number, number, number, number][] = [
  [70, 62, 13, 20], [128, 52, 11, -15], [150, 98, 14, 40], [96, 104, 12, 0], [56, 118, 11, 60],
  [112, 150, 14, -30], [156, 146, 10, 10], [74, 158, 10, 80], [132, 80, 7, 0], [92, 70, 7, 30],
  [170, 120, 7, 0], [40, 90, 7, 50],
];

export function cookieSvg(): string {
  const chips = CHIPS.map(
    ([x, y, s, t]) =>
      `<g transform="translate(${x} ${y}) rotate(${t})"><path d="M${-s} ${-s * 0.3} Q${-s * 0.6} ${-s} 0 ${-s * 0.8} Q${s} ${-s * 0.6} ${s * 0.9} ${s * 0.1} Q${s * 0.6} ${s * 0.9} ${-s * 0.2} ${s * 0.8} Q${-s} ${s * 0.6} ${-s} ${-s * 0.3}Z" fill="url(#chip)"/><ellipse cx="${-s * 0.3}" cy="${-s * 0.35}" rx="${s * 0.3}" ry="${s * 0.15}" fill="#fff" opacity=".22"/></g>`,
  ).join('');
  return `<svg viewBox="0 0 210 210" aria-hidden="true">
  <defs>
    <radialGradient id="dough" cx="42%" cy="38%" r="70%">
      <stop offset="0" stop-color="#f6c77d"/>
      <stop offset=".65" stop-color="#e0a052"/>
      <stop offset="1" stop-color="#b56d2c"/>
    </radialGradient>
    <linearGradient id="chip" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6b3a1e"/>
      <stop offset="1" stop-color="#341707"/>
    </linearGradient>
  </defs>
  <path d="${wobblyCircle(105, 112, 94, 1)}" fill="#7a4318" opacity=".35"/>
  <path d="${wobblyCircle(105, 105, 94, 1)}" fill="url(#dough)" stroke="#9b5a24" stroke-width="3"/>
  <path d="M48 70 Q60 52 82 44" stroke="#fff3d6" stroke-width="6" stroke-linecap="round" fill="none" opacity=".45"/>
  <g fill="#c9853c" opacity=".55"><circle cx="118" cy="120" r="3"/><circle cx="82" cy="134" r="2.5"/><circle cx="140" cy="68" r="2.5"/><circle cx="60" cy="96" r="2"/><circle cx="104" cy="40" r="2"/></g>
  ${chips}
</svg>`;
}

export function rollingPinSvg(): string {
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
  <g transform="rotate(-30 32 32)">
    <rect x="2" y="28" width="12" height="8" rx="4" fill="#a8652c"/>
    <rect x="50" y="28" width="12" height="8" rx="4" fill="#a8652c"/>
    <rect x="12" y="21" width="40" height="22" rx="8" fill="#e6b678" stroke="#a8652c" stroke-width="2"/>
    <rect x="16" y="25" width="30" height="4" rx="2" fill="#fff3d6" opacity=".6"/>
  </g>
</svg>`;
}

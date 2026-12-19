// Cover pictures for the game cards (cartoon scenes, 240x160).
// Each one uses its own id prefix so gradients don't clash on the list page.

const INK = '#1c1233';

export const MOONLIGHT_MAYHEM_ART = `<svg viewBox="0 0 240 160" aria-hidden="true">
  <defs>
    <linearGradient id="cvmm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1230"/><stop offset=".55" stop-color="#243a6a"/><stop offset="1" stop-color="#2f6a4a"/></linearGradient>
    <radialGradient id="cvmm-moon" cx=".5" cy=".5" r=".5"><stop offset=".6" stop-color="#fff6c0" stop-opacity=".55"/><stop offset="1" stop-color="#fff6c0" stop-opacity="0"/></radialGradient>
    <radialGradient id="cvmm-aura" cx=".5" cy=".5" r=".5"><stop offset=".5" stop-color="#8ff0ff" stop-opacity="0"/><stop offset=".9" stop-color="#8ff0ff" stop-opacity=".35"/><stop offset="1" stop-color="#8ff0ff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="240" height="160" fill="url(#cvmm-sky)"/>
  <g fill="#fff">
    <circle cx="20" cy="14" r="1"/><circle cx="62" cy="8" r="1.2"/><circle cx="110" cy="20" r=".9"/><circle cx="140" cy="6" r="1"/><circle cx="160" cy="30" r=".8"/><circle cx="40" cy="36" r=".8"/><circle cx="88" cy="40" r="1"/>
  </g>
  <circle cx="196" cy="34" r="34" fill="url(#cvmm-moon)"/>
  <circle cx="196" cy="34" r="20" fill="#fff6c0" stroke="${INK}" stroke-width="1.5"/>
  <circle cx="189" cy="29" r="3" fill="#f0e098"/><circle cx="203" cy="42" r="4" fill="#f0e098"/>
  <circle cx="190" cy="35" r="1.8" fill="${INK}"/><circle cx="202" cy="35" r="1.8" fill="${INK}"/><path d="M191 41q5 4 10 0" stroke="${INK}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
  <path d="M0 92q30-14 60-6t60 0 60-8 60 4v78H0z" fill="#1f4a36"/>
  <path d="M0 104q40-10 80-2t80-2 80 4v56H0z" fill="#2e6a44"/>
  <g fill="#173a28"><path d="M14 92l8-26 8 26z"/><path d="M28 90l7-20 7 20z"/><path d="M212 96l9-28 9 28z"/><path d="M226 98l7-18 7 18z"/></g>
  <g stroke="#57a45a" stroke-width="1.2" stroke-linecap="round"><path d="M30 140l-2-6M34 141l1-6M150 150l-2-6M154 150l1-6M200 132l-2-5M204 133l1-5"/></g>
  <g fill="#7ef0ff" stroke="${INK}" stroke-width=".8"><path d="M44 130l4-5 4 5-4 5z"/><path d="M178 146l3-4 3 4-3 4z"/><path d="M90 150l3-4 3 4-3 4z"/></g>
  <g fill="#ffd84a" stroke="${INK}" stroke-width=".8"><path d="M196 116l3-4 3 4-3 4z"/></g>
  <circle cx="120" cy="112" r="40" fill="url(#cvmm-aura)"/>
  <circle cx="120" cy="112" r="34" fill="none" stroke="#c8f0ff" stroke-width="1.4" stroke-dasharray="5 6" opacity=".7"/>
  <g fill="#8ae04a" stroke="${INK}" stroke-width="1" stroke-linejoin="round">
    <path d="M154 112l14-3-14-3z"/><path d="M86 112l-14 3 14 3z"/><path d="M120 78l-3-14-3 14z" transform="translate(3 0)"/><path d="M144 88l10-10-13 5z"/><path d="M96 136l-10 10 13-5z"/><path d="M98 86l-10-9 5 12z"/>
  </g>
  <path d="M160 60l10 6-4 2 8 6" stroke="#ffe84a" stroke-width="2.4" fill="none" stroke-linejoin="round"/>
  <path d="M160 60l10 6-4 2 8 6" stroke="#fff" stroke-width="1" fill="none" stroke-linejoin="round"/>
  <g transform="translate(120 116)">
    <ellipse cx="0" cy="16" rx="16" ry="4" fill="#000" opacity=".25"/>
    <path d="M-20 0q-2-6 0-10l4 3 1-8 5 5 3-9 4 7 4-8 3 8 5-6 1 8 5-3q2 6 0 12z" fill="#6a4424" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
    <ellipse cx="0" cy="4" rx="17" ry="13" fill="#a0693a" stroke="${INK}" stroke-width="1.5"/>
    <ellipse cx="3" cy="7" rx="11" ry="9" fill="#f3d4a4"/>
    <circle cx="-1" cy="2" r="2.6" fill="${INK}"/><circle cx="7" cy="2" r="2.6" fill="${INK}"/>
    <circle cx="-.2" cy="1.2" r=".9" fill="#fff"/><circle cx="7.8" cy="1.2" r=".9" fill="#fff"/>
    <circle cx="12" cy="8" r="2.2" fill="${INK}"/>
    <path d="M1 11q3 3 6 0" stroke="${INK}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    <circle cx="-6" cy="8" r="2.4" fill="#ff9aa0" opacity=".7"/>
    <path d="M-8 16l-2 4M8 16l2 4" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
  </g>
  <g stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
    <g transform="translate(36 112)"><path d="M-12 12q-2-26 12-26t12 26l-4-4-4 4-4-4-4 4-4-4z" fill="#8a52e0"/><circle cx="-4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="-3.4" cy="-1.6" r="1.2" fill="${INK}"/><circle cx="4.6" cy="-1.6" r="1.2" fill="${INK}"/><path d="M-3 5q3-2 6 0" fill="none"/></g>
    <g transform="translate(64 136) scale(.85)"><path d="M-12 12q-2-26 12-26t12 26l-4-4-4 4-4-4-4 4-4-4z" fill="#6a3ec0"/><circle cx="-4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="-3.4" cy="-1.6" r="1.2" fill="${INK}"/><circle cx="4.6" cy="-1.6" r="1.2" fill="${INK}"/></g>
    <g transform="translate(196 104)"><path d="M-12 12q-2-26 12-26t12 26l-4-4-4 4-4-4-4 4-4-4z" fill="#8a52e0"/><circle cx="-4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="-4.6" cy="-1.6" r="1.2" fill="${INK}"/><circle cx="3.4" cy="-1.6" r="1.2" fill="${INK}"/><path d="M-3 5q3-2 6 0" fill="none"/></g>
    <g transform="translate(176 140) scale(.9)"><path d="M-12 12q-2-26 12-26t12 26l-4-4-4 4-4-4-4 4-4-4z" fill="#b04ad8"/><circle cx="-4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="-4.6" cy="-1.6" r="1.2" fill="${INK}"/><circle cx="3.4" cy="-1.6" r="1.2" fill="${INK}"/></g>
    <g transform="translate(212 132) scale(.7)"><path d="M-12 12q-2-26 12-26t12 26l-4-4-4 4-4-4-4 4-4-4z" fill="#6a3ec0"/><circle cx="-4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="4" cy="-2" r="3" fill="#ffe8a0"/></g>
    <g transform="translate(16 140) scale(.75)"><path d="M-12 12q-2-26 12-26t12 26l-4-4-4 4-4-4-4 4-4-4z" fill="#b04ad8"/><circle cx="-4" cy="-2" r="3" fill="#ffe8a0"/><circle cx="4" cy="-2" r="3" fill="#ffe8a0"/></g>
    <g transform="translate(70 62)" fill="#4a3a6a"><path d="M0 0q-8-8-18-4 6 2 6 8 6-4 12-4z"/><path d="M0 0q8-8 18-4-6 2-6 8-6-4-12-4z"/><circle r="5"/><circle cx="-2" cy="-1" r="1.2" fill="#ff5a5a" stroke="none"/><circle cx="2" cy="-1" r="1.2" fill="#ff5a5a" stroke="none"/></g>
    <g transform="translate(150 50) scale(.8)" fill="#4a3a6a"><path d="M0 0q-8-8-18-4 6 2 6 8 6-4 12-4z"/><path d="M0 0q8-8 18-4-6 2-6 8-6-4-12-4z"/><circle r="5"/><circle cx="-2" cy="-1" r="1.2" fill="#ff5a5a" stroke="none"/><circle cx="2" cy="-1" r="1.2" fill="#ff5a5a" stroke="none"/></g>
  </g>
  <g font-family="system-ui,sans-serif" font-weight="900" font-size="9" stroke="${INK}" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round">
    <text x="56" y="98" fill="#ffe84a">18</text><text x="182" y="88" fill="#ffe84a">24</text>
  </g>
  <rect x="8" y="6" width="96" height="8" rx="4" fill="#1c1233" opacity=".7"/>
  <rect x="9.5" y="7.5" width="62" height="5" rx="2.5" fill="#6ef0ff"/>
  <g font-family="system-ui,sans-serif" font-weight="900" font-size="8" fill="#fff" stroke="${INK}" stroke-width="2.2" paint-order="stroke" stroke-linejoin="round"><text x="112" y="14">LV 7</text></g>
</svg>`;

export const HAMSTER_HURL_ART = `<svg viewBox="0 0 240 160" aria-hidden="true">
  <defs>
    <linearGradient id="cvhh-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a7ae0"/><stop offset=".7" stop-color="#8ccaf8"/><stop offset="1" stop-color="#c8ecff"/></linearGradient>
    <radialGradient id="cvhh-flame" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6a0"/><stop offset=".5" stop-color="#ffa030"/><stop offset="1" stop-color="#ff5020" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="240" height="160" fill="url(#cvhh-sky)"/>
  <circle cx="206" cy="30" r="20" fill="#ffd84a" stroke="${INK}" stroke-width="1.6"/>
  <g fill="#f0b830"><circle cx="198" cy="24" r="4"/><circle cx="212" cy="36" r="5"/><circle cx="214" cy="21" r="2.5"/><circle cx="199" cy="38" r="2.5"/></g>
  <path d="M190 42q4-4 8-1" stroke="${INK}" stroke-width="1.2" fill="none" opacity=".5"/>
  <g fill="#fff" stroke="#c8dcf0" stroke-width="1"><path d="M10 54a10 10 0 0 1 16-8 12 12 0 0 1 22 2 8 8 0 0 1 4 14H12a8 8 0 0 1-2-8z"/><path d="M140 80a9 9 0 0 1 14-7 11 11 0 0 1 20 2 7 7 0 0 1 3 12h-35a7 7 0 0 1-2-7z"/></g>
  <path d="M0 120q30-12 60-4t70-6 60 2 50-8v56H0z" fill="#6ab85a"/>
  <path d="M0 132q40-10 90-2t90-4 60 0v34H0z" fill="#4e9a44"/>
  <path d="M0 146h240v14H0z" fill="#8a5a32"/>
  <path d="M0 146q60-4 120 0t120 0" stroke="#3e8a3a" stroke-width="3" fill="none"/>
  <g stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
    <path d="M22 146l-3-34M34 146l3-34" stroke="#7a4a22" stroke-width="4" stroke-linecap="round"/>
    <path d="M19 112q9 10 18 0" stroke="#d84a4a" stroke-width="2" fill="none"/>
    <g transform="translate(176 140)"><rect x="-2" y="-10" width="4" height="12" fill="#fff4e0"/><path d="M-12 -8a12 9 0 0 1 24 0z" fill="#e8403a"/><circle cx="-5" cy="-12" r="2" fill="#fff" stroke="none"/><circle cx="4" cy="-11" r="2.4" fill="#fff" stroke="none"/></g>
    <g transform="translate(214 128)"><rect x="-4" y="-16" width="8" height="20" rx="4" fill="#4aa040"/><path d="M-4 -8h-5v-6M4 -4h5v-7" fill="none" stroke="#4aa040" stroke-width="4" stroke-linecap="round"/><circle cx="0" cy="-17" r="2" fill="#ff80c0"/></g>
    <g transform="translate(118 30)"><ellipse rx="9" ry="11" fill="#ff6ab0"/><path d="M0 11l-2 4h4z" fill="#ff6ab0"/><path d="M0 15q-3 8 2 14" fill="none" stroke-width="1"/><ellipse cx="-3" cy="-4" rx="2.4" ry="3.6" fill="#fff" stroke="none" opacity=".6"/></g>
    <g transform="translate(150 18) scale(.8)"><ellipse rx="9" ry="11" fill="#a06aff"/><path d="M0 11l-2 4h4z" fill="#a06aff"/><path d="M0 15q-3 8 2 14" fill="none" stroke-width="1"/></g>
  </g>
  <g fill="#ffd84a" stroke="${INK}" stroke-width="1"><g transform="translate(150 60)"><circle r="4"/><circle r="1.6" fill="#8a5a22" stroke="none"/></g><g transform="translate(166 52)"><circle r="4"/><circle r="1.6" fill="#8a5a22" stroke="none"/></g><g transform="translate(182 48)"><circle r="4"/><circle r="1.6" fill="#8a5a22" stroke="none"/></g></g>
  <path d="M18 128q30-40 60-50t44-10" stroke="#fff" stroke-width="2" stroke-dasharray="3 5" fill="none" opacity=".8" stroke-linecap="round"/>
  <g transform="translate(110 72) rotate(-22)">
    <ellipse cx="-30" cy="0" rx="18" ry="7" fill="url(#cvhh-flame)"/>
    <rect x="-22" y="-6" width="12" height="12" rx="3" fill="#d8d8e8" stroke="${INK}" stroke-width="1.4"/>
    <rect x="-22" y="-2" width="12" height="4" fill="#e84a4a"/>
    <path d="M-6 -4q-14-12-22-8 6 4 8 10z" fill="#fff" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round" opacity=".95"/>
    <ellipse cx="0" cy="0" rx="16" ry="12" fill="#e8a860" stroke="${INK}" stroke-width="1.6"/>
    <ellipse cx="4" cy="4" rx="9" ry="7" fill="#fff0dc"/>
    <circle cx="-6" cy="-11" r="4.5" fill="#e8a860" stroke="${INK}" stroke-width="1.4"/><circle cx="-6" cy="-11" r="2" fill="#ffb0b8"/>
    <circle cx="5" cy="-11" r="4.5" fill="#e8a860" stroke="${INK}" stroke-width="1.4"/><circle cx="5" cy="-11" r="2" fill="#ffb0b8"/>
    <path d="M-1 -10q4-6 10-4l-2 5z" fill="#ffe0f0" stroke="${INK}" stroke-width="1"/>
    <rect x="2" y="-6" width="14" height="6" rx="3" fill="#7ad0ff" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="6" cy="-3" r="1.6" fill="${INK}"/><circle cx="12" cy="-3" r="1.6" fill="${INK}"/>
    <ellipse cx="15" cy="2" rx="2" ry="1.6" fill="#ff7a9a" stroke="${INK}" stroke-width=".8"/>
    <path d="M8 5q4 5 8 1" fill="#fff" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="2" cy="4" r="2.2" fill="#ff9aa0" opacity=".7"/>
    <path d="M14 0l6-4M14 1l6 0" stroke="${INK}" stroke-width=".7"/>
    <path d="M-2 10l-3 5M6 10l3 5" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
  </g>
  <g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"><path d="M66 70h-18M70 80h-24M64 90h-14"/></g>
  <g font-family="system-ui,sans-serif" font-weight="900" fill="#fff" stroke="${INK}" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round">
    <text x="8" y="18" font-size="12">1,284 m</text>
  </g>
</svg>`;

export const BUBBLE_BREW_ART = `<svg viewBox="0 0 240 160" aria-hidden="true">
  <defs>
    <linearGradient id="cvbb-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4a8a"/><stop offset="1" stop-color="#4a2a5a"/></linearGradient>
    <radialGradient id="cvbb-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb84a" stop-opacity=".7"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient>
    <radialGradient id="cvbb-brew" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#b8ffda"/><stop offset="1" stop-color="#3ad08a"/></radialGradient>
  </defs>
  <rect width="240" height="160" fill="url(#cvbb-wall)"/>
  <g stroke="#5a3268" stroke-width="1" opacity=".6"><path d="M0 30h240M0 60h240M30 0v30M90 0v30M150 0v30M210 0v30M60 30v30M120 30v30M180 30v30"/></g>
  <g transform="translate(196 8)"><rect width="36" height="30" rx="3" fill="#3a5aa0" stroke="${INK}" stroke-width="1.5"/><rect x="3" y="3" width="30" height="24" fill="#20305a"/><circle cx="24" cy="11" r="5" fill="#fff6c0"/><circle cx="9" cy="8" r=".9" fill="#fff"/><circle cx="14" cy="19" r=".8" fill="#fff"/><path d="M18 3v24M3 15h30" stroke="#3a5aa0" stroke-width="2"/></g>
  <g stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
    <rect x="4" y="34" width="70" height="5" fill="#a06a3a"/>
    <rect x="4" y="66" width="70" height="5" fill="#a06a3a"/>
    <g transform="translate(14 34)"><path d="M-5 0v-10q0-4 3-6v-4h4v4q3 2 3 6v10z" fill="#ff6ab0"/><rect x="-2" y="-23" width="4" height="3" fill="#c08a4a"/></g>
    <g transform="translate(30 34)"><circle cy="-8" r="8" fill="#6ad0ff"/><rect x="-2" y="-19" width="4" height="4" fill="#c08a4a"/></g>
    <g transform="translate(48 34)"><rect x="-5" y="-16" width="10" height="16" rx="2" fill="#ffd84a"/><rect x="-3" y="-19" width="6" height="3" fill="#c08a4a"/></g>
    <g transform="translate(64 34)"><path d="M-6 0l3-14h6l3 14z" fill="#a06aff"/><rect x="-2" y="-17" width="4" height="3" fill="#c08a4a"/></g>
    <g transform="translate(16 66)"><circle cy="-7" r="7" fill="#7ae04a"/><rect x="-2" y="-17" width="4" height="4" fill="#c08a4a"/></g>
    <g transform="translate(34 66)"><path d="M-5 0v-10q0-4 3-6v-4h4v4q3 2 3 6v10z" fill="#ff8a3a"/><rect x="-2" y="-23" width="4" height="3" fill="#c08a4a"/></g>
    <g transform="translate(54 66)"><path d="M0 -16l4 8 8 1-6 5 2 8-8-4-8 4 2-8-6-5 8-1z" fill="#ffe84a"/></g>
  </g>
  <path d="M0 116h240v44H0z" fill="#8a5a32"/>
  <path d="M0 116h240" stroke="${INK}" stroke-width="1.5"/>
  <g stroke="#6a4222" stroke-width="1"><path d="M0 130h240M0 146h240M40 116v14M120 116v14M200 116v14M80 130v16M160 130v16"/></g>
  <circle cx="110" cy="112" r="40" fill="url(#cvbb-glow)"/>
  <g stroke="${INK}" stroke-width="1.6" stroke-linejoin="round">
    <path d="M92 144l-4 10M128 144l4 10" stroke-width="3" stroke-linecap="round"/>
    <path d="M94 136q-4 12 2 14M126 136q4 12-2 14" fill="none"/>
    <path d="M100 150q10 6 20 0" fill="#ff8a3a"/>
    <path d="M78 104q0 40 32 40t32-40z" fill="#3a3a4a"/>
    <ellipse cx="110" cy="104" rx="34" ry="8" fill="#2a2a38"/>
    <ellipse cx="110" cy="104" rx="29" ry="6" fill="url(#cvbb-brew)"/>
    <path d="M86 116q4 18 18 22" stroke="#6a6a7a" stroke-width="2" fill="none" stroke-linecap="round"/>
  </g>
  <path d="M120 106l24-30" stroke="#a06a3a" stroke-width="4" stroke-linecap="round"/>
  <path d="M120 106l24-30" stroke="${INK}" stroke-width="1" stroke-linecap="round" opacity=".4"/>
  <g stroke="${INK}" stroke-width="1" fill="#b8ffda" opacity=".95"><circle cx="100" cy="90" r="5"/><circle cx="112" cy="76" r="4"/><circle cx="104" cy="62" r="6"/><circle cx="118" cy="50" r="3"/><circle cx="96" cy="44" r="3.5"/></g>
  <g fill="#fff" opacity=".9"><circle cx="98.5" cy="88.5" r="1.4"/><circle cx="102" cy="60" r="1.8"/></g>
  <g fill="#ffe84a"><path d="M134 60l2 4 4 1-4 2-2 4-2-4-4-2 4-1z"/><path d="M84 70l1.5 3 3 1-3 1.5-1.5 3-1.5-3-3-1.5 3-1z"/></g>
  <g transform="translate(196 112)" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round">
    <rect x="-34" y="0" width="68" height="8" fill="#c08a4a"/>
    <circle cx="0" cy="-26" r="20" fill="#b07a4a"/>
    <circle cx="-15" cy="-42" r="7" fill="#b07a4a"/><circle cx="-15" cy="-42" r="3.5" fill="#e8b890"/>
    <circle cx="15" cy="-42" r="7" fill="#b07a4a"/><circle cx="15" cy="-42" r="3.5" fill="#e8b890"/>
    <ellipse cx="0" cy="-18" rx="10" ry="8" fill="#e8c8a0"/>
    <circle cx="-7" cy="-30" r="2.4" fill="${INK}"/><circle cx="7" cy="-30" r="2.4" fill="${INK}"/>
    <ellipse cx="0" cy="-22" rx="3.5" ry="2.6" fill="${INK}"/>
    <path d="M-4 -15q4 4 8 0" fill="none"/>
    <path d="M-18 0q-4-8 4-8h28q8 0 4 8z" fill="#e84a4a"/>
  </g>
  <g transform="translate(156 48)" stroke="${INK}" stroke-width="1.3">
    <rect x="-22" y="-14" width="44" height="26" rx="10" fill="#fff"/>
    <path d="M10 12l8 8-2-8z" fill="#fff"/>
    <path d="M-9 -2q-2-8 5-8 4 0 4 4 0-4 4-4 7 0 5 8-3 7-9 10-6-3-9-10z" fill="#ff5a8a"/>
  </g>
  <g transform="translate(36 108)" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
    <ellipse cx="0" cy="4" rx="22" ry="9" fill="#3a3a4a"/>
    <circle cx="-16" cy="-2" r="9" fill="#3a3a4a"/>
    <path d="M-23 -8l2-8 5 6zM-9 -8l-2-8-5 6z" fill="#3a3a4a"/>
    <path d="M-20 -1q2 2 4 0M-14 -1q2 2 4 0" stroke="#ffe84a" fill="none"/>
    <path d="M20 6q10 0 8-10" fill="none" stroke="#3a3a4a" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g font-family="system-ui,sans-serif" font-weight="900" font-size="10" fill="#ffe84a" stroke="${INK}" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round"><text x="46" y="92">z</text><text x="52" y="84" font-size="8">z</text></g>
</svg>`;

export const SATCHEL_OF_SPELLS_ART = `<svg viewBox="0 0 240 160" aria-hidden="true">
  <defs>
    <linearGradient id="cvss-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a6a5a"/><stop offset="1" stop-color="#173a30"/></linearGradient>
    <radialGradient id="cvss-zap" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c0"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="240" height="160" fill="url(#cvss-bg)"/>
  <g fill="#123028"><path d="M0 0h18l-4 100H0z"/><path d="M222 0h18v96h-14z"/><circle cx="8" cy="20" r="22"/><circle cx="232" cy="16" r="24"/></g>
  <g fill="#c8ff8a" opacity=".7"><circle cx="40" cy="20" r="1.4"/><circle cx="70" cy="40" r="1"/><circle cx="190" cy="30" r="1.2"/><circle cx="160" cy="12" r="1"/></g>
  <path d="M0 104q60-8 120-2t120-4v62H0z" fill="#3a7a4a"/>
  <ellipse cx="62" cy="106" rx="26" ry="5" fill="#000" opacity=".25"/>
  <ellipse cx="174" cy="104" rx="34" ry="6" fill="#000" opacity=".25"/>
  <g transform="translate(62 82)" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round">
    <path d="M-8 -20q-6-26 2-28 6 0 6 26z" fill="#fff"/><path d="M-5 -22q-3-18 1-20" stroke="#ffb0c8" stroke-width="2.4" fill="none"/>
    <path d="M6 -20q4-26 12-24 6 2-4 26z" fill="#fff"/>
    <path d="M-16 22q-2-24 16-24t16 24z" fill="#8a9ab0"/>
    <circle cx="0" cy="-8" r="15" fill="#fff"/>
    <path d="M-15 -10q0-14 15-14t15 14l-4 2h-22z" fill="#a8b8c8"/>
    <rect x="-12" y="-10" width="24" height="5" rx="2" fill="#6a7a90"/>
    <path d="M0 -24v-8l6 3" fill="#e84a4a"/>
    <circle cx="5" cy="-1" r="2.2" fill="${INK}"/><circle cx="-4" cy="-1" r="2.2" fill="${INK}"/>
    <ellipse cx="1" cy="4" rx="2" ry="1.4" fill="#ff8aa8"/>
    <path d="M-2 7q3 3 6 0" fill="none"/>
    <path d="M18 -6l22-22" stroke="#e8e8f0" stroke-width="4" stroke-linecap="round"/>
    <path d="M14 -2l8-8" stroke="#a06a3a" stroke-width="4" stroke-linecap="round"/>
    <path d="M-22 4q-6 12 4 18 10-4 8-18z" fill="#3a6ad8"/><path d="M-18 8l2 8" stroke="#ffe84a" stroke-width="2"/>
  </g>
  <circle cx="112" cy="70" r="16" fill="url(#cvss-zap)"/>
  <path d="M100 60l10 6-4 2 10 8" stroke="#ffe84a" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
  <g transform="translate(176 70)" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round">
    <path d="M-28 34q-6-30 4-46l8 10 4-20 8 18 8-22 6 22 8-16 4 18 8-8q8 20-2 44z" fill="#3a8a3a"/>
    <path d="M-18 -10l4-14 6 10 6-14 6 14 6-10 4 14z" fill="#ffd84a"/>
    <circle cx="-14" cy="-24" r="2.4" fill="#e84a8a"/><circle cx="2" cy="-30" r="2.6" fill="#4ad8ff"/><circle cx="18" cy="-24" r="2.4" fill="#e84a8a"/>
    <ellipse cx="0" cy="6" rx="22" ry="20" fill="#6ac04a"/>
    <path d="M-10 -2l6 3M10 -2l-6 3" stroke-width="2"/>
    <circle cx="-8" cy="4" r="3" fill="#ffe84a"/><circle cx="8" cy="4" r="3" fill="#ffe84a"/>
    <circle cx="-8" cy="4.5" r="1.4" fill="${INK}"/><circle cx="8" cy="4.5" r="1.4" fill="${INK}"/>
    <path d="M-10 14q10 8 20 0" fill="#7a2a3a"/><path d="M-6 15l2 3 2-3M2 15l2 3 2-3" fill="#fff" stroke-width="1"/>
    <path d="M-30 10l-8-6M30 10l8-6" stroke="#2a6a2a" stroke-width="3" stroke-linecap="round"/>
    <g fill="#ff6a9a"><circle cx="-20" cy="-4" r="4"/><circle cx="22" cy="20" r="4"/></g>
  </g>
  <g transform="translate(176 22)" font-family="system-ui,sans-serif" font-weight="900" font-size="9" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round">
    <rect x="-14" y="-8" width="28" height="14" rx="4" fill="#fff"/>
    <path d="M-8 -3l6 6-2 2-6-6z" fill="#e84a4a" stroke-width=".8"/>
    <text x="1" y="3" fill="#e84a4a" stroke="none">14</text>
  </g>
  <rect x="146" y="40" width="60" height="5" rx="2.5" fill="${INK}"/><rect x="147" y="41" width="40" height="3" rx="1.5" fill="#e84a4a"/>
  <rect x="32" y="40" width="60" height="5" rx="2.5" fill="${INK}"/><rect x="33" y="41" width="48" height="3" rx="1.5" fill="#4ae04a"/>
  <g stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" font-family="system-ui,sans-serif" font-weight="900">
    <g transform="translate(78 140) rotate(-14)"><rect x="-16" y="-22" width="32" height="44" rx="4" fill="#fff4e0"/><rect x="-12" y="-14" width="24" height="16" rx="2" fill="#e8705a"/><path d="M-6 -6l12 0M0 -12v12" stroke="#fff" stroke-width="2.4"/><circle cx="-12" cy="-18" r="5" fill="#4a8ad8"/><text x="-14.3" y="-15" font-size="7" fill="#fff" stroke="none">1</text></g>
    <g transform="translate(120 134)"><rect x="-16" y="-22" width="32" height="44" rx="4" fill="#fff4e0"/><rect x="-12" y="-14" width="24" height="16" rx="2" fill="#5a8ae8"/><path d="M0 -12l7 3v4q0 5-7 7-7-2-7-7v-4z" fill="#d8e8ff" stroke-width="1"/><circle cx="-12" cy="-18" r="5" fill="#4a8ad8"/><text x="-14.3" y="-15" font-size="7" fill="#fff" stroke="none">1</text></g>
    <g transform="translate(162 140) rotate(14)"><rect x="-16" y="-22" width="32" height="44" rx="4" fill="#fff4e0"/><rect x="-12" y="-14" width="24" height="16" rx="2" fill="#a05ae8"/><path d="M-4 -10l8 0-4 8z" fill="#7aff6a" stroke-width="1"/><circle cx="-4" cy="-3" r="2" fill="#7aff6a" stroke-width=".8"/><circle cx="-12" cy="-18" r="5" fill="#4a8ad8"/><text x="-14.3" y="-15" font-size="7" fill="#fff" stroke="none">2</text></g>
  </g>
  <g transform="translate(22 136)" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round">
    <path d="M-14 -6h28v20h-28z" fill="#a06a3a"/><path d="M-14 -6q14-12 28 0z" fill="#c08a4a"/><rect x="-3" y="-2" width="6" height="6" rx="1" fill="#ffd84a"/>
    <path d="M-6 -12l2-6M6 -12l2-8" stroke="#ffe84a" stroke-width="1.6"/>
  </g>
</svg>`;

export const TRADE_WINDS_ART = `<svg viewBox="0 0 240 160" aria-hidden="true">
  <defs>
    <linearGradient id="cvtw-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a6a"/><stop offset=".5" stop-color="#ffd08a"/><stop offset="1" stop-color="#ffe8b0"/></linearGradient>
    <linearGradient id="cvtw-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a8ad8"/><stop offset="1" stop-color="#1a4a90"/></linearGradient>
  </defs>
  <rect width="240" height="160" fill="url(#cvtw-sky)"/>
  <circle cx="60" cy="70" r="18" fill="#fff0a0" opacity=".9"/>
  <g fill="#fff" opacity=".85"><path d="M140 26a8 8 0 0 1 13-6 10 10 0 0 1 18 2 6 6 0 0 1 2 10h-31a6 6 0 0 1-2-6z"/><path d="M14 30a6 6 0 0 1 10-4 8 8 0 0 1 14 1 5 5 0 0 1 2 8h-24a5 5 0 0 1-2-5z"/></g>
  <g stroke="${INK}" stroke-width="1.3" stroke-linejoin="round">
    <path d="M168 78q10-18 30-20t34 20z" fill="#e8c87a"/>
    <path d="M176 76q8-12 22-14t26 14z" fill="#5ab84a"/>
    <g transform="translate(212 62)"><path d="M0 12q2-10-2-18" fill="none" stroke="#7a4a22" stroke-width="2.4"/><path d="M-2 -6q-10-2-12 4M-2 -6q8-6 12 0M-2 -6q-4-8-10-6M-2 -6q6-4 6 6" fill="none" stroke="#3a8a3a" stroke-width="2.4" stroke-linecap="round"/></g>
    <g transform="translate(190 68)"><rect x="-5" y="-6" width="10" height="8" fill="#fff4e0"/><path d="M-7 -6l7-6 7 6z" fill="#e84a3a"/></g>
    <g transform="translate(180 72)"><rect x="-3" y="-30" width="6" height="30" fill="#fff"/><path d="M-3 -24h6M-3 -14h6" stroke="#e84a3a" stroke-width="3"/><rect x="-5" y="-38" width="10" height="8" fill="#ffe84a"/><path d="M-6 -38l6-6 6 6z" fill="#e84a3a"/></g>
  </g>
  <path d="M0 76h240v84H0z" fill="url(#cvtw-sea)"/>
  <g stroke="#8ad0ff" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".8"><path d="M10 90q4-3 8 0t8 0"/><path d="M60 100q4-3 8 0t8 0"/><path d="M150 92q4-3 8 0t8 0"/><path d="M200 120q4-3 8 0t8 0"/><path d="M20 140q4-3 8 0t8 0"/><path d="M180 148q4-3 8 0t8 0"/></g>
  <g transform="translate(176 94) scale(.62)" stroke="${INK}" stroke-width="2" stroke-linejoin="round">
    <path d="M-34 0h68l-10 16h-48z" fill="#3a2a2a"/>
    <path d="M0 0v-56" stroke-width="3"/>
    <path d="M2 -52q24 14 0 46z" fill="#2a2a32"/>
    <path d="M-2 -50q-22 12 0 40z" fill="#2a2a32"/>
    <path d="M0 -56l14 4-14 4z" fill="#e84a3a"/>
    <circle cx="10" cy="-32" r="5" fill="#fff" stroke-width="1.2"/><circle cx="8.5" cy="-33" r="1" fill="${INK}" stroke="none"/><circle cx="11.5" cy="-33" r="1" fill="${INK}" stroke="none"/>
  </g>
  <g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M126 112q12-6 22 0"/></g>
  <g fill="#3a3a4a" stroke="${INK}" stroke-width="1"><circle cx="140" cy="104" r="3.4"/></g>
  <g fill="#fff" opacity=".85"><circle cx="152" cy="100" r="4"/><circle cx="157" cy="96" r="3"/><circle cx="148" cy="96" r="2.6"/></g>
  <g transform="translate(86 128)" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round">
    <path d="M-60 6q0 0 6 0" fill="none"/>
    <path d="M-50 0h96l-12 20h-74z" fill="#a06a3a"/>
    <path d="M-50 0h96" stroke-width="2.4"/>
    <path d="M-44 8h84" stroke="#7a4a22" stroke-width="1.4"/>
    <g fill="#3a3a4a"><circle cx="-26" cy="8" r="2.4"/><circle cx="-6" cy="8" r="2.4"/><circle cx="14" cy="8" r="2.4"/></g>
    <path d="M44 0l14-6-2 6z" fill="#a06a3a"/>
    <path d="M-12 0v-78M18 0v-60" stroke-width="3"/>
    <path d="M-10 -74q30 14 0 30z" fill="#fff8e8"/>
    <path d="M-10 -40q34 14 0 34z" fill="#fff8e8"/>
    <path d="M20 -56q22 12 0 26z" fill="#fff8e8"/>
    <path d="M20 -26q22 10 0 22z" fill="#fff8e8"/>
    <path d="M-14 -40q-22 8-30 30h30z" fill="#fff4e0"/>
    <path d="M-12 -78l16 4-16 5z" fill="#4a8ad8"/>
    <rect x="-40" y="-14" width="12" height="10" fill="#c08a4a"/><path d="M-40 -9h12" stroke-width="1"/>
    <rect x="-26" y="-12" width="10" height="8" fill="#c08a4a"/>
    <g transform="translate(30 -8)"><circle r="6" fill="#ffd8b0"/><path d="M-7 -3q7-8 14 0z" fill="#e84a3a"/><circle cx="2" cy="0" r="1.2" fill="${INK}"/><path d="M0 3q2 1 4 0" fill="none" stroke-width="1"/></g>
  </g>
  <g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M20 150q20-6 40 0M100 152q30-8 52 0"/></g>
  <g font-family="system-ui,sans-serif" font-weight="900" font-size="11" fill="#ffe84a" stroke="${INK}" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round"><text x="8" y="16">🪙 2,450</text></g>
</svg>`;

export const ARCADIA_DRIFT_ART = `<svg viewBox="0 0 240 160" aria-hidden="true">
  <defs>
    <linearGradient id="cvad-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1238"/><stop offset="1" stop-color="#3e2a62"/></linearGradient>
    <linearGradient id="cvad-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb070"/><stop offset="1" stop-color="#6a4aa0"/></linearGradient>
    <radialGradient id="cvad-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff3fb4" stop-opacity=".7"/><stop offset="1" stop-color="#ff3fb4" stop-opacity="0"/></radialGradient>
    <linearGradient id="cvad-screen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16283a"/><stop offset="1" stop-color="#0a1220"/></linearGradient>
  </defs>
  <rect width="240" height="160" fill="url(#cvad-wall)"/>
  <g fill="url(#cvad-win)" stroke="${INK}" stroke-width="2"><path d="M14 70V30a18 18 0 0 1 36 0v40z"/><path d="M190 70V30a18 18 0 0 1 36 0v40z"/></g>
  <rect y="104" width="240" height="56" fill="#221a3e"/>
  <g stroke="#ff3fb4" stroke-opacity=".35" fill="none"><circle cx="40" cy="132" r="6"/><circle cx="200" cy="140" r="6"/></g>
  <g stroke="${INK}" stroke-width="2">
    <rect x="58" y="44" width="34" height="62" rx="4" fill="#3a2e5a"/><rect x="62" y="52" width="26" height="20" rx="2" fill="#1a1630"/>
    <rect x="148" y="44" width="34" height="62" rx="4" fill="#4a1e3a"/><rect x="152" y="52" width="26" height="20" rx="2" fill="#3a8a3a"/>
  </g>
  <g fill="#d8b040"><rect x="64" y="64" width="5" height="5"/><rect x="75" y="64" width="5" height="5"/></g><g fill="#6a6478"><rect x="70" y="64" width="5" height="5"/><rect x="80" y="64" width="5" height="5"/></g>
  <g fill="#ff3fb4"><rect x="156" y="56" width="4" height="4"/><rect x="166" y="62" width="4" height="4"/><rect x="172" y="54" width="4" height="4"/></g>
  <circle cx="120" cy="80" r="56" fill="url(#cvad-glow)"/>
  <g stroke="${INK}" stroke-width="2.2">
    <rect x="112" y="104" width="7" height="22" rx="3" fill="#d8d2c4"/><rect x="121" y="104" width="7" height="22" rx="3" fill="#d8d2c4"/>
    <rect x="102" y="70" width="36" height="40" rx="5" fill="#a8423c"/><rect x="106" y="90" width="28" height="12" rx="2" fill="#e6dcc6"/>
    <rect x="98" y="38" width="44" height="34" rx="6" fill="#b8483e"/><rect x="103" y="43" width="34" height="24" rx="4" fill="url(#cvad-screen)"/>
  </g>
  <g fill="none" stroke="#6ef0ff" stroke-width="2.6" stroke-linecap="round"><path d="M110 54q3-4 6 0M124 54q3-4 6 0"/><path d="M114 59q6 5 12 0"/></g>
  <g fill="#e8484a"><circle cx="112" cy="96" r="2"/></g><g fill="#ffd23f"><circle cx="118" cy="96" r="2"/></g><g fill="#3d8bff"><circle cx="124" cy="96" r="2"/></g>
  <path d="M98 44c-8 14 6 22-2 40M142 60c6 12-6 20 0 34" stroke="#3e8c3c" stroke-width="2.4" fill="none"/>
  <g stroke="${INK}" stroke-width="1.6">
    <g transform="translate(36 136)"><ellipse cx="0" cy="8" rx="9" ry="3" fill="#000" opacity=".3" stroke="none"/><rect x="-7" y="-14" width="14" height="14" rx="5" fill="#5a7bd8"/><circle cx="0" cy="-20" r="8" fill="#8ea4c8"/><rect x="-6" y="-22" width="12" height="6" rx="2" fill="#f2c9a0"/></g>
    <g transform="translate(70 142)"><rect x="-7" y="-14" width="14" height="14" rx="5" fill="#5b3a8e"/><circle cx="0" cy="-20" r="8" fill="#f6d2b2"/><path d="M-12 -24h24l-8-2-4-14-4 14z" fill="#5b3a8e"/></g>
    <g transform="translate(172 142)"><rect x="-7" y="-14" width="14" height="14" rx="5" fill="#eef1f8"/><circle cx="0" cy="-21" r="9" fill="#eef1f8"/><circle cx="0" cy="-20" r="6" fill="#8c5a3c"/></g>
    <g transform="translate(206 136)"><rect x="-7" y="-14" width="14" height="14" rx="5" fill="#2c2a3a"/><circle cx="0" cy="-20" r="8" fill="#f0c49c"/><path d="M-8 -22a8 8 0 0 1 16 0z" fill="#151320"/><rect x="-8" y="-23" width="16" height="2.5" fill="#e2384a" stroke="none"/></g>
  </g>
  <g fill="#ff3fb4"><rect x="222" y="96" width="6" height="6"/><rect x="230" y="104" width="6" height="6"/><rect x="214" y="110" width="6" height="6"/><rect x="230" y="88" width="6" height="6"/></g>
  <g fill="#1a0a24"><rect x="224" y="110" width="6" height="6"/><rect x="232" y="96" width="6" height="6"/></g>
  <text x="120" y="24" font-family="system-ui,sans-serif" font-weight="900" font-size="20" text-anchor="middle" fill="#ffe8f6" stroke="#b0207e" stroke-width="3" paint-order="stroke" stroke-linejoin="round">ARCADIA DRIFT</text>
</svg>`;

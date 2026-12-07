// Party avatars and backgrounds (Tim's page: "a snowman, jack-o-lantern, a person from one of the games, or a
// monster, enemy or boss. You can choose its color or the default color. You can choose the background too.")
// All drawn here in SVG, our own versions of characters from the site's games. A Pixel Art drawing can be an
// avatar or a background too: Pixel Art saves them as small PNGs in localStorage (party.pixelAvatar, party.pixelBg).

export interface PartyLook {
  name: string;
  /** Avatar kind id from AVATARS, or 'pixel'. */
  kind: string;
  /** Main color, or '' for the avatar's own color. */
  color: string;
  /** Background id from BACKGROUNDS, 'pixel' or 'color'. */
  bg: string;
  bgColor: string;
}

export const PIXEL_AVATAR_KEY = 'party.pixelAvatar';
export const PIXEL_BG_KEY = 'party.pixelBg';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const pixelAvatar = () => read(PIXEL_AVATAR_KEY);
export const pixelBg = () => read(PIXEL_BG_KEY);

interface AvatarKind {
  id: string;
  name: string;
  group: 'Holiday' | 'People' | 'Monsters' | 'Bosses';
  from?: string;
  color: string;
  draw: (c: string) => string;
}

/** Darker or lighter version of a #rrggbb color. */
export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('');
}

const eyes = (x1: number, x2: number, y: number, r = 2.6) =>
  `<circle cx="${x1}" cy="${y}" r="${r}" fill="#1b1b26"/><circle cx="${x2}" cy="${y}" r="${r}" fill="#1b1b26"/><circle cx="${x1 + 0.8}" cy="${y - 0.9}" r="${r * 0.35}" fill="#fff"/><circle cx="${x2 + 0.8}" cy="${y - 0.9}" r="${r * 0.35}" fill="#fff"/>`;

export const AVATARS: AvatarKind[] = [
  {
    id: 'snowman', name: 'Snowman', group: 'Holiday', color: '#f4f8ff',
    draw: (c) => `<ellipse cx="32" cy="60" rx="18" ry="3" fill="rgba(0,0,0,.18)"/>
      <circle cx="32" cy="46" r="15" fill="${c}" stroke="${shade(c, -0.25)}" stroke-width="1.5"/>
      <circle cx="32" cy="24" r="11" fill="${c}" stroke="${shade(c, -0.25)}" stroke-width="1.5"/>
      <rect x="22" y="31" width="20" height="5" rx="2" fill="#e04848"/><rect x="34" y="33" width="5" height="11" rx="2" fill="#c63a3a"/>
      <rect x="23" y="12" width="18" height="3" rx="1" fill="#26263a"/><rect x="26" y="2" width="12" height="11" rx="1" fill="#26263a"/><rect x="26" y="9" width="12" height="2.5" fill="#e04848"/>
      ${eyes(28, 36, 22, 1.8)}<path d="M32 25l9 2-9 2z" fill="#ff8c1a"/>
      <circle cx="32" cy="42" r="1.6" fill="#26263a"/><circle cx="32" cy="48" r="1.6" fill="#26263a"/><circle cx="32" cy="54" r="1.6" fill="#26263a"/>
      <path d="M18 40L7 32M46 40l11-8" stroke="#7a4a26" stroke-width="2" stroke-linecap="round"/>`,
  },
  {
    id: 'pumpkin', name: 'Jack-o-lantern', group: 'Holiday', color: '#ff8c1a',
    draw: (c) => `<ellipse cx="32" cy="60" rx="20" ry="3" fill="rgba(0,0,0,.18)"/>
      <path d="M31 14c0-5 2-8 6-9" stroke="#4f7a2a" stroke-width="4" fill="none" stroke-linecap="round"/>
      <ellipse cx="20" cy="37" rx="12" ry="21" fill="${shade(c, -0.12)}"/><ellipse cx="44" cy="37" rx="12" ry="21" fill="${shade(c, -0.12)}"/>
      <ellipse cx="32" cy="37" rx="13" ry="22" fill="${c}"/>
      <path d="M18 30l6-6 6 6zM34 30l6-6 6 6z" fill="#ffd84a"/><path d="M30 34l2-4 2 4z" fill="#ffd84a"/>
      <path d="M16 40q16 14 32 0l-4 3-3-2-3 4-3-3-3 3-3-4-3 2-3-3z" fill="#ffd84a"/>`,
  },
  {
    id: 'owen', name: 'Owen', group: 'People', from: 'Booty Man', color: '#3d7be0',
    draw: (c) => `<ellipse cx="32" cy="61" rx="13" ry="2.5" fill="rgba(0,0,0,.18)"/>
      <rect x="25" y="50" width="5" height="10" rx="2" fill="#f1c9a5"/><rect x="34" y="50" width="5" height="10" rx="2" fill="#f1c9a5"/>
      <rect x="23" y="44" width="18" height="9" rx="2" fill="#6b4a2b"/>
      <rect x="22" y="30" width="20" height="16" rx="4" fill="${c}"/><rect x="16" y="31" width="6" height="12" rx="3" fill="${c}"/><rect x="42" y="31" width="6" height="12" rx="3" fill="${c}"/>
      <circle cx="32" cy="20" r="11" fill="#f1c9a5"/>
      <g fill="#6b3d1e"><circle cx="23" cy="13" r="4"/><circle cx="28" cy="10" r="4"/><circle cx="34" cy="9.5" r="4"/><circle cx="40" cy="12" r="4"/><circle cx="42" cy="17" r="3"/><circle cx="22" cy="18" r="3"/></g>
      ${eyes(28, 36, 21, 1.7)}<path d="M28 26q4 3 8 0" stroke="#8a3a2a" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  },
  {
    id: 'remy', name: 'Remy', group: 'People', from: 'Booty Man', color: '#2fa66b',
    draw: (c) => `<ellipse cx="32" cy="61" rx="13" ry="2.5" fill="rgba(0,0,0,.18)"/>
      <rect x="25" y="46" width="6" height="14" rx="2" fill="#2b3a5a"/><rect x="33" y="46" width="6" height="14" rx="2" fill="#2b3a5a"/>
      <rect x="22" y="28" width="20" height="20" rx="4" fill="${c}"/><rect x="16" y="29" width="6" height="14" rx="3" fill="${c}"/><rect x="42" y="29" width="6" height="14" rx="3" fill="${c}"/>
      <circle cx="32" cy="17" r="10.5" fill="#f1c9a5"/>
      <path d="M21 15q0-10 11-10t11 10l-2-3h-18z" fill="#2a1d14"/><rect x="21" y="9" width="22" height="5" fill="#2a1d14"/>
      <rect x="23.5" y="15" width="7" height="5.5" rx="1.5" fill="#cfe8ff" stroke="#111" stroke-width="1.8"/><rect x="33.5" y="15" width="7" height="5.5" rx="1.5" fill="#cfe8ff" stroke="#111" stroke-width="1.8"/><path d="M30.5 17h3" stroke="#111" stroke-width="1.8"/>
      <circle cx="27" cy="18" r="1.3" fill="#111"/><circle cx="37" cy="18" r="1.3" fill="#111"/><path d="M28.5 23.5q3.5 2.5 7 0" stroke="#8a3a2a" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  },
  {
    id: 'stickman', name: 'Stick man', group: 'People', from: 'Stick Man Wars', color: '#e64545',
    draw: (c) => `<ellipse cx="32" cy="61" rx="12" ry="2.5" fill="rgba(0,0,0,.18)"/>
      <g stroke-linecap="round" stroke-linejoin="round" fill="none"><g stroke="#1b1b26" stroke-width="7"><path d="M22 60L32 42L42 60M32 42V24M32 30L20 38M32 30L46 22"/></g>
      <g stroke="${c}" stroke-width="4"><path d="M22 60L32 42L42 60M32 42V24M32 30L20 38M32 30L46 22"/></g><path d="M46 22L56 8" stroke="#d8dde6" stroke-width="3.5"/></g>
      <circle cx="32" cy="15" r="9" fill="${c}" stroke="#1b1b26" stroke-width="2.5"/><circle cx="29" cy="14" r="1.5" fill="#1b1b26"/><circle cx="35" cy="14" r="1.5" fill="#1b1b26"/>`,
  },
  {
    id: 'baker', name: 'Baker', group: 'People', from: 'Cook', color: '#e0453a',
    draw: (c) => `<ellipse cx="32" cy="61" rx="13" ry="2.5" fill="rgba(0,0,0,.18)"/>
      <rect x="24" y="48" width="7" height="12" fill="#3a3f66"/><rect x="33" y="48" width="7" height="12" fill="#3a3f66"/>
      <rect x="22" y="30" width="20" height="19" fill="${c}"/><rect x="26" y="32" width="12" height="17" fill="#fff"/><rect x="15" y="30" width="7" height="16" fill="${c}"/><rect x="42" y="30" width="7" height="16" fill="${c}"/>
      <rect x="22" y="12" width="20" height="18" fill="#f1c9a5"/><rect x="25" y="19" width="4" height="3" fill="#2b2b55"/><rect x="35" y="19" width="4" height="3" fill="#2b2b55"/><rect x="28" y="25" width="8" height="2" fill="#a8664a"/>
      <rect x="21" y="8" width="22" height="6" fill="#fff"/><circle cx="25" cy="5" r="5" fill="#fff"/><circle cx="32" cy="3.5" r="5.5" fill="#fff"/><circle cx="39" cy="5" r="5" fill="#fff"/>`,
  },
  {
    id: 'slime', name: 'Slime', group: 'Monsters', from: 'Booty Man', color: '#5fd35f',
    draw: (c) => `<ellipse cx="32" cy="60" rx="22" ry="3" fill="rgba(0,0,0,.18)"/>
      <path d="M8 58q0-34 24-34t24 34z" fill="${c}" stroke="${shade(c, -0.3)}" stroke-width="2"/>
      <ellipse cx="22" cy="34" rx="5" ry="3" fill="#fff" opacity=".55"/>${eyes(25, 39, 44, 3.4)}<path d="M28 51q4 3 8 0" stroke="#1b1b26" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  },
  {
    id: 'ghost', name: 'Spook the Ghost', group: 'Monsters', from: 'H&S', color: '#e9ecff',
    draw: (c) => `<ellipse cx="32" cy="61" rx="14" ry="2.5" fill="rgba(0,0,0,.15)"/>
      <path d="M14 56V28q0-20 18-20t18 20v28l-6-5-6 5-6-5-6 5-6-5z" fill="${c}" stroke="${shade(c, -0.25)}" stroke-width="1.5" opacity=".95"/>
      <ellipse cx="25" cy="27" rx="3.5" ry="5" fill="#1b1b26"/><ellipse cx="39" cy="27" rx="3.5" ry="5" fill="#1b1b26"/><ellipse cx="32" cy="39" rx="4" ry="5" fill="#1b1b26"/>
      <path d="M14 34L6 40M50 34l8 6" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`,
  },
  {
    id: 'moss', name: 'Moss Monster', group: 'Monsters', from: 'H&S', color: '#4c8f3a',
    draw: (c) => `<ellipse cx="32" cy="61" rx="16" ry="2.5" fill="rgba(0,0,0,.18)"/>
      <rect x="20" y="48" width="8" height="12" rx="3" fill="${shade(c, -0.25)}"/><rect x="36" y="48" width="8" height="12" rx="3" fill="${shade(c, -0.25)}"/>
      <path d="M12 50q-2-34 20-38t20 38z" fill="${c}"/>
      <g fill="${shade(c, 0.25)}"><circle cx="18" cy="26" r="4"/><circle cx="44" cy="22" r="5"/><circle cx="30" cy="16" r="4"/><circle cx="46" cy="40" r="3.5"/><circle cx="17" cy="42" r="3"/></g>
      <g fill="#e04848"><circle cx="40" cy="14" r="2"/><circle cx="20" cy="18" r="1.6"/></g>
      <circle cx="25" cy="32" r="4.5" fill="#ffe680"/><circle cx="39" cy="32" r="4.5" fill="#ffe680"/><circle cx="25" cy="33" r="2" fill="#1b1b26"/><circle cx="39" cy="33" r="2" fill="#1b1b26"/>
      <path d="M24 42h16l-3 3-2-2-3 3-3-3-2 2z" fill="#1b1b26"/>`,
  },
  {
    id: 'bug', name: 'Alien bug', group: 'Monsters', from: 'Explorer', color: '#8a4fd8',
    draw: (c) => `<ellipse cx="32" cy="60" rx="22" ry="3" fill="rgba(0,0,0,.18)"/>
      <g stroke="#2a1840" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 40l-10 6-2 10M18 34L6 34 2 42M22 46l-6 10-1 4M44 40l10 6 2 10M46 34h12l4 8M42 46l6 10 1 4"/></g>
      <ellipse cx="32" cy="38" rx="16" ry="12" fill="${c}" stroke="#2a1840" stroke-width="2"/><path d="M32 27v22M20 34h24M20 42h24" stroke="${shade(c, -0.3)}" stroke-width="1.5"/>
      <circle cx="32" cy="22" r="9" fill="${shade(c, -0.15)}" stroke="#2a1840" stroke-width="2"/>
      <path d="M26 15q-4-6-10-8M38 15q4-6 10-8" stroke="#2a1840" stroke-width="2" fill="none"/><circle cx="16" cy="7" r="2" fill="#7fffd4"/><circle cx="48" cy="7" r="2" fill="#7fffd4"/>
      <circle cx="28" cy="21" r="2.6" fill="#7fffd4"/><circle cx="36" cy="21" r="2.6" fill="#7fffd4"/><path d="M27 28l-3 4M37 28l3 4" stroke="#2a1840" stroke-width="2.5" stroke-linecap="round"/>`,
  },
  {
    id: 'goblin', name: 'Sneaky Goblin', group: 'Monsters', from: 'Tower Defence', color: '#7dbb3c',
    draw: (c) => `<ellipse cx="32" cy="61" rx="13" ry="2.5" fill="rgba(0,0,0,.18)"/>
      <rect x="24" y="48" width="6" height="12" rx="2" fill="${shade(c, -0.2)}"/><rect x="34" y="48" width="6" height="12" rx="2" fill="${shade(c, -0.2)}"/>
      <path d="M21 34h22l3 16H18z" fill="#7a4a26"/><rect x="29" y="38" width="6" height="4" fill="#ffd23f"/>
      <path d="M10 18l12 4M54 18l-12 4" stroke="${c}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="32" cy="22" r="12" fill="${c}"/>${eyes(27, 37, 20, 2.4)}<path d="M26 28q6 4 12 0" stroke="#1b1b26" stroke-width="2" fill="none"/><path d="M28 29l1 3 1-3M34 29l1 3 1-3" fill="#fff"/>
      <path d="M20 14q12-10 24 0l-12-2z" fill="#4a2c18"/>`,
  },
  {
    id: 'wizard', name: 'Dark Wizard', group: 'Bosses', from: 'Booty Man', color: '#5b2a86',
    draw: (c) => `<ellipse cx="32" cy="61" rx="16" ry="2.5" fill="rgba(0,0,0,.2)"/>
      <path d="M14 60l8-30h20l8 30z" fill="${c}"/><path d="M22 30l10 30 10-30z" fill="${shade(c, -0.3)}"/>
      <circle cx="32" cy="25" r="9" fill="#cdb7a0"/><path d="M24 28q8 18 16 0q-2 8-8 10q-6-2-8-10z" fill="#d8d8e0"/>
      <circle cx="28.5" cy="23" r="1.8" fill="#ff3b3b"/><circle cx="35.5" cy="23" r="1.8" fill="#ff3b3b"/>
      <path d="M18 19h28l-6-4-6-14-6 6-4 8z" fill="${c}" stroke="${shade(c, -0.35)}" stroke-width="1.5"/><path d="M34 3l2 4 4 0-3 3 1 4-4-2-3 2 1-4-3-3h4z" fill="#ffd23f"/>
      <path d="M50 58V22" stroke="#6b4a2b" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="20" r="4.5" fill="#b05cff" stroke="#e8c8ff" stroke-width="1.5"/>`,
  },
  {
    id: 'drake', name: 'Ember the Fire Drake', group: 'Bosses', from: 'Booty Man', color: '#e0453a',
    draw: (c) => `<ellipse cx="32" cy="61" rx="20" ry="2.5" fill="rgba(0,0,0,.2)"/>
      <path d="M22 30L4 14l4 20zM42 30l18-16-4 20z" fill="${shade(c, -0.2)}" stroke="${shade(c, -0.4)}" stroke-width="1.5"/>
      <ellipse cx="32" cy="44" rx="15" ry="14" fill="${c}"/><ellipse cx="32" cy="48" rx="9" ry="9" fill="#ffd27a"/>
      <path d="M44 52q12 2 14-8" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M58 44l3-5 1 6z" fill="#ffd23f"/>
      <ellipse cx="32" cy="22" rx="12" ry="10" fill="${c}"/><path d="M24 14l-3-8 7 5zM40 14l3-8-7 5z" fill="#ffd27a"/>
      <circle cx="27" cy="20" r="3" fill="#ffd23f"/><circle cx="37" cy="20" r="3" fill="#ffd23f"/><rect x="26.2" y="18" width="1.6" height="4" fill="#1b1b26"/><rect x="36.2" y="18" width="1.6" height="4" fill="#1b1b26"/>
      <circle cx="29" cy="27" r="1" fill="#1b1b26"/><circle cx="35" cy="27" r="1" fill="#1b1b26"/>`,
  },
  {
    id: 'troll', name: 'Big Bonk the Troll', group: 'Bosses', from: 'Booty Man', color: '#7f8fa0',
    draw: (c) => `<ellipse cx="32" cy="61" rx="20" ry="2.5" fill="rgba(0,0,0,.2)"/>
      <rect x="18" y="50" width="10" height="10" rx="3" fill="${shade(c, -0.25)}"/><rect x="36" y="50" width="10" height="10" rx="3" fill="${shade(c, -0.25)}"/>
      <path d="M12 52q-2-30 20-30t20 30z" fill="${c}"/><path d="M18 40h28v12H18z" fill="#7a4a26"/>
      <circle cx="10" cy="40" r="6" fill="${c}"/><path d="M54 46l6-26" stroke="#8a5a35" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="18" r="6" fill="#8a5a35"/>
      <circle cx="32" cy="20" r="12" fill="${c}"/><path d="M20 15h24" stroke="${shade(c, -0.35)}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="27" cy="19" r="2.3" fill="#1b1b26"/><circle cx="37" cy="19" r="2.3" fill="#1b1b26"/><ellipse cx="32" cy="24" rx="4" ry="3" fill="${shade(c, -0.15)}"/>
      <path d="M25 29h14" stroke="#1b1b26" stroke-width="2"/><path d="M27 29l1-4 1 4M35 29l1-4 1 4" fill="#fff"/>`,
  },
  {
    id: 'golem', name: 'Grumble the Ice Golem', group: 'Bosses', from: 'Booty Man', color: '#8fd3ff',
    draw: (c) => `<ellipse cx="32" cy="61" rx="20" ry="2.5" fill="rgba(0,0,0,.2)"/>
      <path d="M18 60l2-12h8l-1 12zM46 60l-2-12h-8l1 12z" fill="${shade(c, -0.2)}"/>
      <path d="M14 26l18-6 18 6 2 24H12z" fill="${c}" stroke="${shade(c, -0.35)}" stroke-width="1.5"/>
      <path d="M8 28l6-2 2 18-8 2zM56 28l-6-2-2 18 8 2z" fill="${shade(c, -0.1)}" stroke="${shade(c, -0.35)}" stroke-width="1.5"/>
      <path d="M20 8l12-4 12 4 2 14-14 4-14-4z" fill="${shade(c, 0.2)}" stroke="${shade(c, -0.35)}" stroke-width="1.5"/>
      <path d="M24 13h6M34 13h6" stroke="#1b4a7a" stroke-width="3" stroke-linecap="round"/><path d="M26 20h12" stroke="#1b4a7a" stroke-width="2"/>
      <path d="M22 32l6 4-2 6M40 30l-4 8 6 4" stroke="#fff" stroke-width="1.5" fill="none" opacity=".8"/>`,
  },
];

export const AVATAR_GROUPS = ['Holiday', 'People', 'Monsters', 'Bosses'] as const;

export interface Background { id: string; name: string; css: string }

export const BACKGROUNDS: Background[] = [
  { id: 'cabin', name: 'Cabin night', css: 'radial-gradient(circle at 75% 22%, #fff6c8 0 6%, transparent 7%), radial-gradient(circle at 20% 30%, #fff 0 1%, transparent 1.5%), radial-gradient(circle at 45% 15%, #fff 0 .8%, transparent 1.3%), linear-gradient(#1b1f44 0 62%, #2c4a2e 62%)' },
  { id: 'snow', name: 'Snowy hills', css: 'radial-gradient(circle at 20% 25%, #fff 0 1.5%, transparent 2%), radial-gradient(circle at 70% 40%, #fff 0 1.5%, transparent 2%), radial-gradient(circle at 45% 60%, #fff 0 1.2%, transparent 1.8%), radial-gradient(ellipse at 30% 110%, #ffffff 0 45%, transparent 46%), radial-gradient(ellipse at 85% 115%, #e8f2ff 0 50%, transparent 51%), linear-gradient(#7fb4e8, #cfe6ff)' },
  { id: 'beach', name: 'Island beach', css: 'radial-gradient(circle at 80% 20%, #fff2a0 0 8%, transparent 9%), linear-gradient(#7fd3ff 0 55%, #2fb5d8 55% 70%, #f2d78a 70%)' },
  { id: 'lava', name: 'Lava lands', css: 'radial-gradient(circle at 25% 85%, #ffd23f 0 6%, transparent 9%), radial-gradient(circle at 70% 90%, #ff8c1a 0 8%, transparent 12%), linear-gradient(#2a0d0d 0 55%, #5a1a10 55% 72%, #e0453a 72%)' },
  { id: 'space', name: 'Outer space', css: 'radial-gradient(circle at 75% 30%, #e07ad8 0 9%, transparent 10%), radial-gradient(circle at 15% 20%, #fff 0 .8%, transparent 1.3%), radial-gradient(circle at 40% 70%, #fff 0 .8%, transparent 1.3%), radial-gradient(circle at 85% 80%, #fff 0 1%, transparent 1.5%), radial-gradient(circle at 55% 35%, #fff 0 .6%, transparent 1%), linear-gradient(#07071a, #1c1450)' },
  { id: 'forest', name: 'Forest', css: 'radial-gradient(circle at 15% 70%, #2f6b2a 0 16%, transparent 17%), radial-gradient(circle at 50% 66%, #3c8a34 0 18%, transparent 19%), radial-gradient(circle at 88% 72%, #2f6b2a 0 16%, transparent 17%), linear-gradient(#a8e0ff 0 60%, #4c8f3a 60%)' },
  { id: 'desert', name: 'Desert', css: 'radial-gradient(circle at 70% 25%, #fff5b0 0 9%, transparent 10%), radial-gradient(ellipse at 20% 105%, #e6b45a 0 45%, transparent 46%), linear-gradient(#ffcf8a 0 60%, #f2c06a 60%)' },
  { id: 'ocean', name: 'Under the sea', css: 'radial-gradient(circle at 20% 40%, rgba(255,255,255,.5) 0 1.5%, transparent 2%), radial-gradient(circle at 26% 30%, rgba(255,255,255,.5) 0 1%, transparent 1.5%), radial-gradient(circle at 75% 55%, rgba(255,255,255,.5) 0 1.3%, transparent 1.8%), linear-gradient(#1aa0c8, #0a3a6a 80%, #d8c08a 80%)' },
  { id: 'candy', name: 'Candy land', css: 'repeating-linear-gradient(45deg, #ffd1e8 0 14px, #fff 14px 28px)' },
  { id: 'sunset', name: 'Sunset', css: 'radial-gradient(circle at 50% 70%, #ffe680 0 12%, transparent 13%), linear-gradient(#3a1f6b, #e0457a 50%, #ff9a3c 70%, #2b1a3a 70%)' },
  { id: 'dungeon', name: 'Dungeon', css: 'repeating-linear-gradient(0deg, #3a3a4a 0 2px, transparent 2px 20px), repeating-linear-gradient(90deg, #3a3a4a 0 2px, transparent 2px 40px), linear-gradient(#55556a, #2a2a38)' },
];

export const DEFAULT_LOOK: PartyLook = { name: '', kind: 'snowman', color: '', bg: 'cabin', bgColor: '#4fc3f7' };

const escAttr = (s: string) => s.replace(/[&"<>]/g, (ch) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[ch]!);
const safeColor = (c: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : '');
const safePng = (u: string | null | undefined) => (u && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(u) ? u : '');

/** Just the character, as SVG or an <img> (Pixel Art). `pixel` is the drawing to show for 'pixel' looks. */
export function avatarArt(look: Pick<PartyLook, 'kind' | 'color'>, pixel?: string | null) {
  if (look.kind === 'pixel') {
    const u = safePng(pixel);
    if (u) return `<img class="pa-pixel" src="${escAttr(u)}" alt="">`;
  }
  const k = AVATARS.find((a) => a.id === look.kind) ?? AVATARS[0];
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${k.draw(safeColor(look.color) || k.color)}</svg>`;
}

/** The CSS background for a look. */
export function backgroundCss(look: Pick<PartyLook, 'bg' | 'bgColor'>, pixel?: string | null) {
  if (look.bg === 'pixel') {
    const u = safePng(pixel);
    if (u) return `center / cover no-repeat url("${u}"), #fff`;
  }
  if (look.bg === 'color') return safeColor(look.bgColor) || '#4fc3f7';
  return (BACKGROUNDS.find((b) => b.id === look.bg) ?? BACKGROUNDS[0]).css;
}

export function avatarName(kind: string) {
  return kind === 'pixel' ? 'My pixel art' : AVATARS.find((a) => a.id === kind)?.name ?? 'Snowman';
}

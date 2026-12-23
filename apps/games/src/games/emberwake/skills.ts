// Emberwake's Flame Tree: every level gives you a spark to spend. Three branches everyone shares, and two paths for
// each role that change what its special does. No DOM: the host's sim and the screen both read it.
import { ROLES } from './data';

export interface Talent { id: string; branch: 0 | 1 | 2; icon: string; name: string; max: number; /** What one more spark gives you. */ about: string }
export const BRANCHES = [
  { icon: '🔥', name: 'Blaze', color: '#ff7a4a' },
  { icon: '🪶', name: 'Wind', color: '#6ac8ff' },
  { icon: '🏮', name: 'Hearth', color: '#ffd45a' },
] as const;
/** Where each talent sits in the saved list. Add new ones at the end only. */
export const TL = { might: 0, quick: 1, burst: 2, ember: 3, breath: 4, climber: 5, feather: 6, tailwind: 7, heart: 8, lantern: 9, kindle: 10, second: 11 } as const;
export const TALENTS: Talent[] = [
  { id: 'might', branch: 0, icon: '💪', name: 'Might', max: 3, about: '10% more damage' },
  { id: 'quick', branch: 0, icon: '⚡', name: 'Quick hands', max: 3, about: 'attack 8% faster' },
  { id: 'burst', branch: 0, icon: '💥', name: 'Fifth spark', max: 2, about: 'every 5th hit bursts and hurts everything around it' },
  { id: 'ember', branch: 0, icon: '🔥', name: 'Clinging embers', max: 2, about: 'shadows you hit keep burning for 4 seconds' },
  { id: 'breath', branch: 1, icon: '🌬️', name: 'Deep breath', max: 3, about: '25 more stamina' },
  { id: 'climber', branch: 1, icon: '🧗', name: 'Goat feet', max: 2, about: 'climb faster and tire less' },
  { id: 'feather', branch: 1, icon: '🪂', name: 'Feather glider', max: 2, about: 'glide faster and much longer' },
  { id: 'tailwind', branch: 1, icon: '👟', name: 'Tailwind', max: 3, about: 'run 7% faster' },
  { id: 'heart', branch: 2, icon: '❤️', name: 'Warm heart', max: 3, about: '20 more health' },
  { id: 'lantern', branch: 2, icon: '🏮', name: 'Bright lantern', max: 3, about: 'paint a wider trail of color' },
  { id: 'kindle', branch: 2, icon: '🎆', name: 'Kindler', max: 2, about: 'lamps you light reach farther and heal everyone near' },
  { id: 'second', branch: 2, icon: '🕯️', name: 'Last candle', max: 1, about: 'once every 90 seconds, get back up instead of going down' },
];

/** The level when your role's two paths open. Choosing one is free, and you can swap any time. */
export const PATH_LV = 4;
export interface Path { icon: string; name: string; about: string }
export const PATHS: [Path, Path][] = [
  [{ icon: '🏰', name: 'Bulwark', about: 'Shield Wall covers every friend near you, too.' }, { icon: '☀️', name: 'Sun Slam', about: 'Shield Wall starts with a slam that hurts and holds everything close.' }],
  [{ icon: '🌧️', name: 'Arrow storm', about: 'Volley shoots 13 arrows.' }, { icon: '🔆', name: 'Sunlance', about: 'Volley becomes one giant arrow that flies through everything in a line.' }],
  [{ icon: '🌟', name: 'Supernova', about: 'Starburst reaches half again as far.' }, { icon: '☄️', name: 'Falling stars', about: 'Stars drop on up to 5 shadows, even far ones.' }],
  [{ icon: '🎶', name: 'Encore', about: 'Friends who hear Hearthsong hit 30% harder for 6 seconds.' }, { icon: '😴', name: 'Lullaby', about: 'Hearthsong also hurts shadows and makes them slow and sleepy.' }],
  [{ icon: '❄️', name: 'Frost turret', about: 'Turrets slow what they hit and last 28 seconds.' }, { icon: '👯', name: 'Twin turrets', about: 'Put down two turrets at once (up to 4).' }],
  [{ icon: '💨', name: 'Double dash', about: 'Comet Dash is ready again in half the time.' }, { icon: '🌠', name: 'Comet trail', about: 'Your dash paints the ground bright and heals you.' }],
  [{ icon: '🥀', name: 'Thorn garden', about: 'Roots hold longer and hurt much more.' }, { icon: '🌳', name: 'Healing grove', about: 'Rootsnare also heals every friend near you.' }],
  [{ icon: '👑', name: 'Alpha', about: 'Pack Howl lasts 12 seconds and heals the pack.' }, { icon: '😱', name: 'Terror', about: 'Pack Howl also hurts shadows and freezes them with fear.' }],
];

export interface Tree { t: number[]; p: number[] }
export const newTree = (): Tree => ({ t: TALENTS.map(() => 0), p: ROLES.map(() => 0) });
export const spent = (t: number[]) => t.reduce((a, b) => a + b, 0);

/** Makes any saved or sent tree legal for a level (old saves have none, so all their sparks are waiting). */
export function cleanTree(raw: unknown, lv: number): Tree {
  const out = newTree();
  const r = raw as Partial<Tree> | undefined;
  let left = Math.max(0, lv - 1);
  if (Array.isArray(r?.t)) TALENTS.forEach((k, i) => {
    const n = Math.min(k.max, left, Math.max(0, Math.floor(Number(r!.t![i])) || 0));
    out.t[i] = n; left -= n;
  });
  if (Array.isArray(r?.p) && lv >= PATH_LV) ROLES.forEach((_, i) => { const n = Number(r!.p![i]); out.p[i] = n === 1 || n === 2 ? n : 0; });
  return out;
}

/** What a tree does to how you attack. */
export const atkCd = (role: number, tr: Tree) => ROLES[role].cd * (1 - 0.08 * tr.t[TL.quick]);
export const spCd = (role: number, tr: Tree) => ROLES[role].specialCd * (ROLES[role].special === 'dash' && tr.p[role] === 1 ? 0.5 : 1);

// ---------- the freed beasts' gifts (for everyone in the world, forever) ----------
export const GIFT = { stag: 1, toad: 2, owl: 4 } as const;

/** How the tree and the gifts change the way you move. */
export interface Moves { stamina: number; climb: number; climbDrain: number; glide: number; glideDrain: number; run: number; sprintDrain: number; sprint: number; jump: number; flap: boolean }
export const PLAIN: Moves = { stamina: 100, climb: 1, climbDrain: 1, glide: 1, glideDrain: 1, run: 1, sprintDrain: 1, sprint: 1, jump: 1, flap: false };
export function movesFor(tr: Tree, gifts: number): Moves {
  const t = tr.t;
  return {
    stamina: 100 + 25 * t[TL.breath], climb: 1 + 0.25 * t[TL.climber], climbDrain: 1 - 0.25 * t[TL.climber],
    glide: 1 + 0.12 * t[TL.feather], glideDrain: 1 - 0.35 * t[TL.feather], run: 1 + 0.07 * t[TL.tailwind],
    sprintDrain: gifts & GIFT.stag ? 0 : 1, sprint: gifts & GIFT.stag ? 1.2 : 1, jump: gifts & GIFT.toad ? 1.5 : 1, flap: !!(gifts & GIFT.owl),
  };
}

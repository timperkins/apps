// Your hero and what they've learned at the academy: level, XP and powers. Saved in the browser.

export const COLORS = ['#e8334a', '#2f7bff', '#ffc21a', '#2fbf5a', '#9b4dff', '#ff8a1a', '#ff5fb0', '#19c9c2'];
export const EMBLEMS = ['⚡', '★', '♥', '✚', '◆', '☀', '❄', '☾'];

export type PowerId = 'punch' | 'laser' | 'dash' | 'shield' | 'ice' | 'thunder' | 'mega';

export interface Power {
  id: PowerId;
  name: string;
  icon: string;
  level: number;
  /** Seconds before it can be used again (0 for passive). */
  cool: number;
  what: string;
  key: string;
}

export const POWERS: Power[] = [
  { id: 'punch', name: 'Power Punch', icon: '👊', level: 1, cool: 0.35, what: 'Smash robots next to you.', key: 'Space' },
  { id: 'laser', name: 'Laser Eyes', icon: '👀', level: 2, cool: 0, what: 'Zaps the closest robot by itself.', key: '' },
  { id: 'dash', name: 'Speed Dash', icon: '💨', level: 3, cool: 2.5, what: 'Zoom ahead and bash through robots.', key: '1' },
  { id: 'shield', name: 'Force Shield', icon: '🛡️', level: 4, cool: 10, what: 'Nothing can hurt you for 4 seconds.', key: '2' },
  { id: 'ice', name: 'Ice Blast', icon: '❄️', level: 5, cool: 8, what: 'Freeze every robot around you.', key: '3' },
  { id: 'thunder', name: 'Thunder Clap', icon: '🌩️', level: 6, cool: 12, what: 'A huge lightning blast all around you.', key: '4' },
  { id: 'mega', name: 'Mega Size', icon: '🦸', level: 8, cool: 20, what: 'Grow giant: double punches for 7 seconds.', key: '5' },
];

/** Buttons you press (not passive ones). */
export const ACTIVE = POWERS.filter(p => p.cool > 0);

export const RANKS = ['Rookie', 'Cadet', 'Sidekick', 'Hero', 'Super Hero', 'Champion', 'Guardian', 'Legend', 'Mega Legend', 'Cosmic Legend'];

/** Total XP needed to reach a level. Level 2 at 100, 3 at 300, 4 at 600... */
export const xpFor = (level: number) => (100 * (level - 1) * level) / 2;
export function levelOf(xp: number) {
  let l = 1;
  while (xp >= xpFor(l + 1)) l++;
  return l;
}
export const rankOf = (level: number) => RANKS[Math.min(RANKS.length - 1, level - 1)];
export const powersAt = (level: number) => POWERS.filter(p => p.level <= level);
export const hasPower = (level: number, id: PowerId) => POWERS.find(p => p.id === id)!.level <= level;

export interface Hero {
  name: string;
  color: string;
  emblem: string;
  xp: number;
  missions: number;
  wins: number;
  best: number;
}

const KEY = 'superhero-academy-hero';
const NAMES = ['Captain Comet', 'Blaze Kid', 'Thunder Fox', 'Nova Girl', 'Iron Owl', 'Turbo Tiger', 'Star Spark', 'Mighty Mo'];

export function loadHero(): Hero {
  try {
    const h = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<Hero> | null;
    if (h && typeof h.name === 'string')
      return {
        name: h.name,
        color: COLORS.includes(h.color!) ? h.color! : COLORS[0],
        emblem: EMBLEMS.includes(h.emblem!) ? h.emblem! : EMBLEMS[0],
        xp: Math.max(0, Number(h.xp) || 0),
        missions: Number(h.missions) || 0,
        wins: Number(h.wins) || 0,
        best: Number(h.best) || 0,
      };
  } catch {
    /* start fresh */
  }
  return {
    name: NAMES[Math.floor(Math.random() * NAMES.length)],
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    emblem: EMBLEMS[Math.floor(Math.random() * EMBLEMS.length)],
    xp: 0,
    missions: 0,
    wins: 0,
    best: 0,
  };
}

export function saveHero(h: Hero) {
  localStorage.setItem(KEY, JSON.stringify(h));
}

// Tanks 2 in Advanced mode: a power card for every 4 tanks you destroy, and a Titan tank that shows up now and then.
// Cards and mods only help whoever's game it is, and cards last until you're destroyed.
import { modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import type { TankStats } from './data';

export const CARD_EVERY = 4;
export const TITAN_EVERY = 75;
const CARDS: Card[] = [
  { id: 'dmg', icon: '💪', name: 'Bigger Boom', note: 'Your bullets hurt 25% more.' },
  { id: 'rate', icon: '⚡', name: 'Greased Gun', note: 'You shoot 18% faster.' },
  { id: 'multi', icon: '🔱', name: 'One More Barrel', note: 'Shoot one more bullet every time.', max: 4 },
  { id: 'hp', icon: '🛡️', name: 'Thick Armor', note: '30% more health.' },
  { id: 'spd', icon: '🏎️', name: 'Turbo Treads', note: 'Drive 12% faster.', max: 4 },
  { id: 'regen', icon: '🔧', name: 'Tiny Mechanic', note: 'Fixes your tank all the time.', max: 4 },
  { id: 'bounce', icon: '🎾', name: 'Bouncy Bullets', note: 'Bullets bounce off one more wall.', max: 3 },
  { id: 'steal', icon: '🧛', name: 'Scrap Collector', note: 'Heal 10% of the damage you do.', max: 3 },
  { id: 'chain', icon: '🌩️', name: 'Static Shock', note: 'Hits zap one more tank close by.', max: 3 },
  { id: 'xp', icon: '⭐', name: 'Quick Learner', note: 'Get 40% more XP.', max: 3 },
];
export const tankCard = (kills: number, after: () => void) => offerCards(`${kills} tanks destroyed!`, CARDS, after);

/** Your tank's numbers with your cards and mods on top. */
export function tuned<T extends TankStats>(st: T): T {
  return {
    ...st,
    dmg: st.dmg * (1 + perk('dmg') * 0.25) * (modOn('mega') ? 4 : 1),
    reload: st.reload * Math.pow(0.82, perk('rate')) * (modOn('quick') ? 0.45 : 1),
    count: st.count + perk('multi') + (modOn('multishot') ? 4 : 0),
    spreadStep: st.spreadStep || 0.14,
    maxHp: st.maxHp * (1 + perk('hp') * 0.3),
    speed: st.speed * (1 + perk('spd') * 0.12) * (modOn('turbo') ? 1.6 : 1),
    regen: st.regen + perk('regen') * 3,
    bounce: st.bounce + perk('bounce') + (modOn('bouncy') ? 5 : 0),
    lifesteal: st.lifesteal + perk('steal') * 0.1,
    chain: st.chain + perk('chain'),
    seeker: st.seeker || modOn('homing'),
    turn: st.turn || 3,
    xpMul: st.xpMul * (1 + perk('xp') * 0.4) * (modOn('smart') ? 5 : 1),
  };
}

export const titan = <T extends TankStats>(st: T): T => ({ ...st, maxHp: st.maxHp * 6, dmg: st.dmg * 1.3, ring: 10, speed: st.speed * 0.75 });

// Quests, weapons and the numbers that tune the game.

export type QuestKind = 'rescue' | 'clear' | 'kills' | 'fetch' | 'collect' | 'deliver' | 'bring' | 'beacons' | 'captain';

export interface QuestDef {
  id: string;
  giver: string; // NPC name
  place: string; // where the giver stands
  title: string;
  ask: string;
  thanks: string;
  kind: QuestKind;
  target?: string; // camp / place id
  captive?: string;
  count?: number;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'brother', giver: 'Mira', place: 'fernhollow', title: 'Save my brother', kind: 'rescue', target: 'mirefen', captive: 'Tob',
    ask: 'Please help! The Dragon Knights dragged my brother Tob to Mirefen Camp. Beat every knight there and open his cage!',
    thanks: 'Tob is home! I can never thank you enough. Here, this charm will make you tougher.',
  },
  {
    id: 'fields', giver: 'Old Bram', place: 'brookend', title: 'Clear Blackthorn Camp', kind: 'clear', target: 'blackthorn',
    ask: 'Knights from Blackthorn Camp keep stomping on our fields. Clear out every one of them.',
    thanks: 'The fields are safe again. Take this, you have earned it.',
  },
  {
    id: 'hunt', giver: 'Ysolde', place: 'hunter', title: 'Thin the knights', kind: 'kills', count: 8,
    ask: 'There are too many Dragon Knights in these woods. Defeat 8 of them, anywhere on the island.',
    thanks: 'Eight knights! You fight like a real hunter.',
  },
  {
    id: 'compass', giver: 'Nell', place: 'saltmeadow', title: 'The lost compass', kind: 'fetch', target: 'lighthouse',
    ask: 'I dropped my lucky compass by the Old Lighthouse when the knights chased me. Could you find it?',
    thanks: 'My compass! It still points the right way. Thank you!',
  },
  {
    id: 'moss', giver: 'Quill', place: 'highcairn', title: 'Glowmoss', kind: 'collect', target: 'glimmer', count: 6,
    ask: 'I need 6 pieces of glowmoss for my medicine. It grows in the Glimmer Woods, east of the colosseum.',
    thanks: 'Lovely glowing moss! This will heal half the village.',
  },
  {
    id: 'gears', giver: 'Pip', place: 'tinker', title: 'Deliver the gears', kind: 'deliver', target: 'highcairn',
    ask: 'Can you take this bag of gears to Fenwick in Highcairn? My legs are too tired for the walk.',
    thanks: 'Fenwick got the gears? Great! Here is something for your trouble.',
  },
  {
    id: 'bow', giver: 'Hadra', place: 'saltmeadow', title: 'A knight\'s bow', kind: 'bring',
    ask: 'I am a smith. I want to study how the Dragon Knights make their bows. Bring me one of their bows.',
    thanks: 'Ooh, look at this string. Fine work. Thank you!',
  },
  {
    id: 'daughter', giver: 'Joss', place: 'brookend', title: 'Rescue Wren', kind: 'rescue', target: 'cinder', captive: 'Wren',
    ask: 'My daughter Wren was picking berries and the knights took her to Cinder Camp! Please bring her back.',
    thanks: 'Wren! You are safe! Hero, take this, with all our love.',
  },
  {
    id: 'beacons', giver: 'Elder Rowan', place: 'fernhollow', title: 'Light the watchfires', kind: 'beacons', count: 3,
    ask: 'The three old watchfires on the hills have gone out. Light them all so the island can watch for danger.',
    thanks: 'All three watchfires burn again. The island is watching.',
  },
  {
    id: 'captain', giver: 'Warden Kael', place: 'highcairn', title: 'The Knight Captain', kind: 'captain', target: 'redhelm',
    ask: 'A Dragon Knight Captain with a huge horned helmet holds Redhelm Fort in the north. Defeat him.',
    thanks: 'The Captain is beaten! You are the bravest person on this island.',
  },
];

// NPCs who stand around but do not give quests
export const EXTRA_NPCS = [
  { name: 'Fenwick', place: 'highcairn', line: 'Gears? For me? Oh, Pip finally remembered!' },
  { name: 'Tob', place: 'fernhollow', line: 'Thanks for getting me out of that cage!', after: 'brother' },
  { name: 'Wren', place: 'brookend', line: 'Those knights smelled like old smoke. Yuck.', after: 'daughter' },
];

export interface Weapon {
  id: number;
  kind: 'sword' | 'bow';
  dmg: number;
  dur: number;
  maxDur: number;
  master?: boolean;
  rusty?: boolean;
  weakUntil?: number; // master sword: game time when its power comes back
}

export function weaponName(w: Weapon) {
  if (w.master) return 'Master Sword';
  if (w.rusty) return 'Rusty Sword';
  const d = w.dmg;
  if (w.kind === 'sword') {
    if (d <= 3) return 'Chipped Blade';
    if (d <= 6) return 'Knight Sword';
    if (d <= 12) return 'Dragonsteel Sword';
    if (d <= 24) return 'Ember Blade';
    return 'Doom Blade';
  }
  if (d <= 3) return 'Short Bow';
  if (d <= 6) return 'Knight Bow';
  if (d <= 12) return 'Dragonbone Bow';
  if (d <= 24) return 'Ember Bow';
  return 'Doom Bow';
}

export const MASTER_DMG = 20;
export const MASTER_VS_DRAGON = 2.5;
export const MASTER_REST = 300; // seconds without power when it "breaks"
export const START_HEARTS = 3;
export const MASTER_HEARTS = 12;
export const MAX_TIER = 13; // weapon range 1-5, 1-8, ... 1-44
export const tierMax = (tier: number) => Math.min(44, 5 + 3 * tier);
export const TIER_KILLS = 20;
export const TIER_MIN_TIME = 180;
export const BAG_SIZE = 10;
export const BOSS_HP = 330;

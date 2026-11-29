// Quests, weapons and the numbers that tune the game.

export type QuestKind = 'rescue' | 'clear' | 'collect' | 'vents' | 'captain';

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
    id: 'grandpa', giver: 'Lena', place: 'emberfall', title: 'Save Grandpa Orrin', kind: 'rescue', target: 'scorch', captive: 'Orrin',
    ask: 'The Dragon Knights dragged my grandpa Orrin to Scorch Camp, up north! Beat every knight there and open his cage. Please!',
    thanks: 'Grandpa is home! He says you swing that glowing sword like a real hero. Here, this will make you tougher.',
  },
  {
    id: 'gravel', giver: 'Bastian', place: 'stonebrook', title: 'Clear Gravel Camp', kind: 'clear', target: 'gravel',
    ask: 'Knights from Gravel Camp, to the west, keep smashing our carts. Clear out every last one of them.',
    thanks: 'The road is safe again. Thank you, friend!',
  },
  {
    id: 'petals', giver: 'Ivy', place: 'hermit', title: 'Sunpetals', kind: 'collect', target: 'meadow', count: 6,
    ask: 'Sunpetals keep the gloom away from my camp. Could you pick 6 of them in the Sunpetal Meadow, south-east of the coliseum?',
    thanks: 'They smell like summer! The gloom won\'t come near my camp now.',
  },
  {
    id: 'vents', giver: 'Elder Maro', place: 'stonebrook', title: 'Seal the gloom vents', kind: 'vents', count: 3,
    ask: 'Since the dragon woke up, three gloom vents have opened in the ground. Only a sword like yours can seal them. Will you?',
    thanks: 'All three vents are sealed. The air already feels lighter.',
  },
  {
    id: 'captain', giver: 'Warden Sora', place: 'emberfall', title: 'The Knight Captain', kind: 'captain', target: 'obsidian',
    ask: 'A Dragon Knight Captain with a huge horned helmet holds Obsidian Fort, far to the south. While he is there, nobody is safe. Defeat him.',
    thanks: 'The Captain is beaten! Now only the dragon is left.',
  },
];

// NPCs who stand around but do not give quests
export const EXTRA_NPCS = [
  { name: 'Orrin', place: 'emberfall', line: 'Seven hundred years ago my great-great-great... well, a LOT of greats... grandpa knew a knight named Samuel.', after: 'grandpa' },
  { name: 'Pell', place: 'hermit', line: 'Nobody has gone inside the coliseum for hundreds of years. The gloom wall won\'t let anyone in.' },
  { name: 'Dot', place: 'stonebrook', line: 'Did you come from the sea? Nobody comes from the sea!' },
];

export interface Weapon {
  id: number;
  kind: 'sword' | 'bow';
  dmg: number;
  dur: number;
  maxDur: number;
  master?: boolean;
  weakUntil?: number; // master sword: game time when its power comes back
}

export function weaponName(w: Weapon) {
  if (w.master) return 'Master Sword';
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
/** Tim's page: on the Power Island the Master Sword (with the Power Stone on it) does 3.15x damage... */
export const POWER_X = 3.15;
/** ...and every enemy has 3x health. */
export const HEALTH_X = 3;
export const MASTER_USES = 100;
export const MASTER_REST = 180; // seconds without power when it "breaks"
export const START_HEARTS = 15;
export const START_TIER = 2;
export const MAX_TIER = 13; // weapon range 1-5, 1-8, ... 1-44
export const tierMax = (tier: number) => Math.min(44, 5 + 3 * tier);
export const TIER_KILLS = 20;
export const TIER_MIN_TIME = 180;
export const BAG_SIZE = 10;
// the first game's dragon had 330 + 660 health; this one has 3x that
export const BOSS_HP = 990 * HEALTH_X;
/** Free play after the opening before the Gloom Dragon forms, then before Samuel speaks (seconds). */
export const AMBUSH_AFTER = 30;
export const SAMUEL_AFTER = 10;

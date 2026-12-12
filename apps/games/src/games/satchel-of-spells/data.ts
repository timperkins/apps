// Satchel of Spells: every card, monster, charm and mystery event (all original).

export type HeroId = 'knight' | 'witch' | 'rogue';
export type CType = 'attack' | 'skill' | 'power';

/** What a card does. Numbers are for the plain card; `up` holds the upgraded numbers. */
export interface Fx {
  dmg?: number; hits?: number; aoe?: boolean; block?: number; draw?: number; energy?: number; heal?: number; selfDmg?: number;
  poison?: number; weak?: number; dizzy?: number; str?: number; thorns?: number; exhaust?: boolean; cost?: number;
  // powers that last the whole fight
  endBlock?: number; startPoison?: number; extraDraw?: number; keepBlock?: boolean; atkPoison?: number;
  // special cards, worked out in the game
  special?: 'blockDmg' | 'poisonDmg' | 'doublePoison' | 'execute' | 'sneak' | 'combo';
}
export interface CardDef { id: string; name: string; hero: HeroId | 'any'; type: CType; rarity: 1 | 2 | 3; art: string; cost: number; fx: Fx; up: Fx; lvl?: number }

export const CARDS: CardDef[] = [
  // ---- anyone
  { id: 'strike', name: 'Strike', hero: 'any', type: 'attack', rarity: 1, art: '🗡️', cost: 1, fx: { dmg: 6 }, up: { dmg: 9 } },
  { id: 'defend', name: 'Defend', hero: 'any', type: 'skill', rarity: 1, art: '🛡️', cost: 1, fx: { block: 5 }, up: { block: 8 } },
  { id: 'quickstep', name: 'Quick Step', hero: 'any', type: 'skill', rarity: 1, art: '👟', cost: 0, fx: { block: 3, draw: 1 }, up: { block: 5, draw: 1 } },
  { id: 'bigswing', name: 'Big Swing', hero: 'any', type: 'attack', rarity: 1, art: '🪓', cost: 2, fx: { dmg: 14 }, up: { dmg: 19 } },
  { id: 'snack', name: 'Snack Break', hero: 'any', type: 'skill', rarity: 2, art: '🥪', cost: 1, fx: { heal: 5, exhaust: true }, up: { heal: 8, exhaust: true } },
  { id: 'swipe', name: 'Swipe', hero: 'any', type: 'attack', rarity: 1, art: '🌀', cost: 1, fx: { dmg: 5, aoe: true }, up: { dmg: 8, aoe: true } },
  { id: 'focus', name: 'Focus', hero: 'any', type: 'skill', rarity: 1, art: '🧠', cost: 1, fx: { draw: 2 }, up: { draw: 2, cost: 0 } },
  { id: 'battlecry', name: 'Battle Cry', hero: 'any', type: 'skill', rarity: 2, art: '📣', cost: 1, fx: { str: 2, exhaust: true }, up: { str: 3, exhaust: true } },
  { id: 'shieldbash', name: 'Shield Bash', hero: 'any', type: 'attack', rarity: 2, art: '🔰', cost: 1, fx: { special: 'blockDmg' }, up: { special: 'blockDmg', cost: 0 } },
  { id: 'spark', name: 'Spark', hero: 'any', type: 'skill', rarity: 2, art: '✨', cost: 0, fx: { energy: 1, draw: 1, exhaust: true }, up: { energy: 2, draw: 1, exhaust: true }, lvl: 2 },
  { id: 'wildmagic', name: 'Wild Magic', hero: 'any', type: 'attack', rarity: 3, art: '🌈', cost: 2, fx: { dmg: 7, hits: 3, aoe: true }, up: { dmg: 9, hits: 3, aoe: true }, lvl: 4 },
  // ---- Sir Hopsworth (bunny knight)
  { id: 'clobber', name: 'Carrot Clobber', hero: 'knight', type: 'attack', rarity: 1, art: '🥕', cost: 2, fx: { dmg: 8, dizzy: 2 }, up: { dmg: 10, dizzy: 3 } },
  { id: 'ironwall', name: 'Iron Wall', hero: 'knight', type: 'skill', rarity: 1, art: '🧱', cost: 2, fx: { block: 13 }, up: { block: 17 } },
  { id: 'lunge', name: 'Lunge', hero: 'knight', type: 'attack', rarity: 1, art: '🤺', cost: 1, fx: { dmg: 7, draw: 1 }, up: { dmg: 10, draw: 1 } },
  { id: 'twinhop', name: 'Twin Hop', hero: 'knight', type: 'attack', rarity: 1, art: '🐇', cost: 1, fx: { dmg: 5, hits: 2 }, up: { dmg: 7, hits: 2 } },
  { id: 'rally', name: 'Rally', hero: 'knight', type: 'power', rarity: 2, art: '🚩', cost: 1, fx: { str: 2 }, up: { str: 3 } },
  { id: 'fortress', name: 'Fortress', hero: 'knight', type: 'power', rarity: 2, art: '🏰', cost: 2, fx: { endBlock: 5 }, up: { endBlock: 7 } },
  { id: 'spinslash', name: 'Spin Slash', hero: 'knight', type: 'attack', rarity: 1, art: '💫', cost: 1, fx: { dmg: 8, aoe: true }, up: { dmg: 11, aoe: true } },
  { id: 'counter', name: 'Prickly Guard', hero: 'knight', type: 'skill', rarity: 2, art: '🌵', cost: 1, fx: { block: 6, thorns: 3 }, up: { block: 8, thorns: 4 } },
  { id: 'warhammer', name: 'Warhammer', hero: 'knight', type: 'attack', rarity: 3, art: '🔨', cost: 3, fx: { dmg: 28 }, up: { dmg: 36 } },
  { id: 'bunnyhop', name: 'Bunny Hop', hero: 'knight', type: 'attack', rarity: 1, art: '🦘', cost: 0, fx: { dmg: 3, draw: 1 }, up: { dmg: 5, draw: 1 }, lvl: 2 },
  { id: 'hotcarrot', name: 'Hot Carrot', hero: 'knight', type: 'skill', rarity: 2, art: '🌶️', cost: 0, fx: { selfDmg: 3, energy: 2 }, up: { selfDmg: 1, energy: 2 }, lvl: 4 },
  { id: 'taunt', name: 'Taunt', hero: 'knight', type: 'skill', rarity: 1, art: '😝', cost: 1, fx: { weak: 2, aoe: true, block: 4 }, up: { weak: 3, aoe: true, block: 7 } },
  { id: 'lasthop', name: 'Last Hop', hero: 'knight', type: 'attack', rarity: 2, art: '⚔️', cost: 2, fx: { dmg: 12, special: 'execute' }, up: { dmg: 16, special: 'execute' }, lvl: 5 },
  { id: 'unbreakable', name: 'Unbreakable', hero: 'knight', type: 'power', rarity: 3, art: '💎', cost: 2, fx: { keepBlock: true }, up: { keepBlock: true, cost: 1 }, lvl: 7 },
  // ---- Mossy (toad witch)
  { id: 'toxicspit', name: 'Toxic Spit', hero: 'witch', type: 'attack', rarity: 1, art: '🤢', cost: 1, fx: { dmg: 3, poison: 4 }, up: { dmg: 5, poison: 6 } },
  { id: 'hex', name: 'Hex', hero: 'witch', type: 'skill', rarity: 1, art: '🔮', cost: 1, fx: { weak: 2, dizzy: 2 }, up: { weak: 3, dizzy: 3 } },
  { id: 'bubbleshield', name: 'Bubble Shield', hero: 'witch', type: 'skill', rarity: 1, art: '🫧', cost: 1, fx: { block: 8 }, up: { block: 11 } },
  { id: 'swampgas', name: 'Swamp Gas', hero: 'witch', type: 'skill', rarity: 1, art: '💨', cost: 2, fx: { poison: 5, aoe: true }, up: { poison: 7, aoe: true } },
  { id: 'bubbleup', name: 'Bubble Up', hero: 'witch', type: 'skill', rarity: 2, art: '🧪', cost: 1, fx: { special: 'doublePoison', exhaust: true }, up: { special: 'doublePoison', cost: 0, exhaust: true } },
  { id: 'bog', name: 'Noxious Bog', hero: 'witch', type: 'power', rarity: 2, art: '🐸', cost: 1, fx: { startPoison: 2 }, up: { startPoison: 3 } },
  { id: 'leech', name: 'Leech', hero: 'witch', type: 'attack', rarity: 1, art: '🩸', cost: 1, fx: { dmg: 6, heal: 3 }, up: { dmg: 9, heal: 4 } },
  { id: 'tongue', name: 'Tongue Lash', hero: 'witch', type: 'attack', rarity: 1, art: '👅', cost: 1, fx: { dmg: 3, hits: 3 }, up: { dmg: 4, hits: 3 } },
  { id: 'mirror', name: 'Mossy Mirror', hero: 'witch', type: 'skill', rarity: 2, art: '🪞', cost: 2, fx: { block: 10, thorns: 3 }, up: { block: 14, thorns: 4 } },
  { id: 'witchfire', name: 'Witchfire', hero: 'witch', type: 'attack', rarity: 2, art: '🔥', cost: 2, fx: { dmg: 18 }, up: { dmg: 24 } },
  { id: 'brew', name: 'Quick Brew', hero: 'witch', type: 'skill', rarity: 1, art: '⚗️', cost: 0, fx: { draw: 2, exhaust: true }, up: { draw: 2 }, lvl: 2 },
  { id: 'bigcurse', name: 'Big Curse', hero: 'witch', type: 'skill', rarity: 2, art: '🌑', cost: 2, fx: { dizzy: 3, weak: 3, aoe: true, exhaust: true }, up: { dizzy: 3, weak: 3, aoe: true, exhaust: true, cost: 1 }, lvl: 4 },
  { id: 'venomburst', name: 'Venom Burst', hero: 'witch', type: 'attack', rarity: 3, art: '☠️', cost: 2, fx: { special: 'poisonDmg' }, up: { special: 'poisonDmg', cost: 1 }, lvl: 5 },
  { id: 'cauldron', name: 'Cauldron Boil', hero: 'witch', type: 'attack', rarity: 3, art: '🫕', cost: 3, fx: { dmg: 10, poison: 6, aoe: true }, up: { dmg: 14, poison: 8, aoe: true }, lvl: 7 },
  // ---- Pip (squirrel rogue)
  { id: 'acorn', name: 'Acorn Shot', hero: 'rogue', type: 'attack', rarity: 1, art: '🌰', cost: 0, fx: { dmg: 4 }, up: { dmg: 6 } },
  { id: 'dash', name: 'Dash', hero: 'rogue', type: 'skill', rarity: 1, art: '💨', cost: 1, fx: { block: 7, draw: 1 }, up: { block: 10, draw: 1 } },
  { id: 'flurry', name: 'Flurry', hero: 'rogue', type: 'attack', rarity: 1, art: '🐾', cost: 1, fx: { dmg: 2, hits: 4 }, up: { dmg: 3, hits: 4 } },
  { id: 'sneak', name: 'Sneak Attack', hero: 'rogue', type: 'attack', rarity: 1, art: '🥷', cost: 1, fx: { dmg: 8, special: 'sneak' }, up: { dmg: 11, special: 'sneak' } },
  { id: 'prepare', name: 'Prepare', hero: 'rogue', type: 'skill', rarity: 1, art: '🎒', cost: 0, fx: { draw: 2, exhaust: true }, up: { draw: 3, exhaust: true } },
  { id: 'dodge', name: 'Dodge Roll', hero: 'rogue', type: 'skill', rarity: 1, art: '🌀', cost: 1, fx: { block: 6, weak: 1 }, up: { block: 9, weak: 2 } },
  { id: 'acornrain', name: 'Acorn Rain', hero: 'rogue', type: 'attack', rarity: 2, art: '🌧️', cost: 2, fx: { dmg: 4, hits: 3, aoe: true }, up: { dmg: 6, hits: 3, aoe: true } },
  { id: 'nutrush', name: 'Nut Rush', hero: 'rogue', type: 'skill', rarity: 2, art: '⚡', cost: 1, fx: { energy: 2, exhaust: true }, up: { energy: 2, exhaust: true, cost: 0 } },
  { id: 'combo', name: 'Combo', hero: 'rogue', type: 'attack', rarity: 2, art: '🔁', cost: 1, fx: { dmg: 3, special: 'combo' }, up: { dmg: 5, special: 'combo' }, lvl: 2 },
  { id: 'quickhands', name: 'Quick Hands', hero: 'rogue', type: 'power', rarity: 2, art: '🤹', cost: 1, fx: { extraDraw: 1 }, up: { extraDraw: 1, cost: 0 }, lvl: 4 },
  { id: 'stickysap', name: 'Sticky Sap', hero: 'rogue', type: 'power', rarity: 2, art: '🍯', cost: 1, fx: { atkPoison: 1 }, up: { atkPoison: 2 } },
  { id: 'shadowstep', name: 'Shadow Step', hero: 'rogue', type: 'skill', rarity: 2, art: '🌘', cost: 1, fx: { block: 14, exhaust: true }, up: { block: 19, exhaust: true }, lvl: 5 },
  { id: 'backstab', name: 'Backstab', hero: 'rogue', type: 'attack', rarity: 3, art: '🗡️', cost: 0, fx: { dmg: 12, exhaust: true }, up: { dmg: 16, exhaust: true }, lvl: 7 },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c])) as Record<string, CardDef>;

export interface HeroDef { id: HeroId; name: string; title: string; hp: number; deck: string[]; color: string; needLvl: number }
export const HEROES: HeroDef[] = [
  { id: 'knight', name: 'Sir Hopsworth', title: 'the Bunny Knight', hp: 80, deck: ['strike', 'strike', 'strike', 'strike', 'strike', 'defend', 'defend', 'defend', 'defend', 'clobber'], color: '#f4f0f8', needLvl: 1 },
  { id: 'witch', name: 'Mossy', title: 'the Toad Witch', hp: 70, deck: ['strike', 'strike', 'strike', 'strike', 'defend', 'defend', 'defend', 'defend', 'toxicspit', 'hex'], color: '#6ac86a', needLvl: 3 },
  { id: 'rogue', name: 'Pip', title: 'the Squirrel Rogue', hp: 72, deck: ['strike', 'strike', 'strike', 'strike', 'defend', 'defend', 'defend', 'defend', 'acorn', 'acorn', 'dodge'], color: '#c87a3a', needLvl: 6 },
];

export interface CharmDef { id: string; name: string; e: string; desc: string; lvl?: number }
export const CHARMS: CharmDef[] = [
  { id: 'acorn', name: 'Lucky Acorn', e: '🌰', desc: '+1 energy on your first turn of every fight.' },
  { id: 'vest', name: 'Bramble Vest', e: '🌿', desc: 'Start every fight with 3 Thorns.' },
  { id: 'honey', name: 'Honey Pot', e: '🍯', desc: 'Heal 6 after every fight.' },
  { id: 'kettle', name: 'Iron Kettle', e: '🫖', desc: 'Start every fight with 10 Block.' },
  { id: 'quill', name: 'Feather Quill', e: '🪶', desc: 'Draw 2 more cards on your first turn.' },
  { id: 'pebble', name: 'Sharp Pebble', e: '🪨', desc: 'Start every fight with 1 Strength.' },
  { id: 'heart', name: 'Spare Heart', e: '💗', desc: '+12 max health.' },
  { id: 'bell', name: 'Golden Bell', e: '🔔', desc: '+30% gold from fights.' },
  { id: 'fang', name: 'Wolf Fang', e: '🦷', desc: 'Your first attack in every fight deals double damage.' },
  { id: 'teapot', name: 'Sleepy Teapot', e: '☕', desc: 'Resting at a camp heals 15 more.', lvl: 3 },
  { id: 'moon', name: 'Moon Charm', e: '🌙', desc: 'Every 3rd turn, gain 1 extra energy.', lvl: 5 },
  { id: 'toadstool', name: 'Toad Stool', e: '🍄', desc: 'Whenever you poison something, add 1 more.', lvl: 7 },
  { id: 'snail', name: 'Snail Shell', e: '🐚', desc: 'Keep up to 6 Block from turn to turn.', lvl: 8 },
  { id: 'crown', name: 'Tiny Crown', e: '👑', desc: 'Gain 1 energy every turn.', lvl: 9 },
];
export const CHARM = Object.fromEntries(CHARMS.map((c) => [c.id, c])) as Record<string, CharmDef>;

/** What a monster plans to do next. */
export interface Intent { dmg?: number; hits?: number; block?: number; str?: number; weak?: number; dizzy?: number; poison?: number; heal?: number }
export interface Look { shape: 'blob' | 'round' | 'tall' | 'wide' | 'flyer' | 'worm'; color: string; eyes: 1 | 2 | 3; extra?: 'horns' | 'cap' | 'leaves' | 'shell' | 'crystals' | 'crown' | 'hat' | 'helmet' | 'claws' | 'lantern' | 'none'; size: number }
export interface MonDef { id: string; name: string; hp: [number, number]; moves: Intent[]; look: Look }
export const MONS: Record<string, MonDef> = {
  slime: { id: 'slime', name: 'Slimelet', hp: [12, 15], moves: [{ dmg: 5 }, { dmg: 3, block: 4 }, { weak: 1, dmg: 3 }], look: { shape: 'blob', color: '#6ad86a', eyes: 2, size: 0.8 } },
  shroom: { id: 'shroom', name: 'Grumpy Shroom', hp: [20, 24], moves: [{ dmg: 7 }, { poison: 3, dmg: 2 }, { block: 6, str: 1 }], look: { shape: 'tall', color: '#f0e0c0', eyes: 2, extra: 'cap', size: 0.9 } },
  goblin: { id: 'goblin', name: 'Twig Goblin', hp: [18, 22], moves: [{ dmg: 4, hits: 2 }, { dmg: 9 }, { dizzy: 1, dmg: 4 }], look: { shape: 'round', color: '#8ab84a', eyes: 2, extra: 'horns', size: 0.85 } },
  bat: { id: 'bat', name: 'Cave Bat', hp: [9, 11], moves: [{ dmg: 3, hits: 2 }, { dmg: 5 }], look: { shape: 'flyer', color: '#6a4a8a', eyes: 2, size: 0.65 } },
  ent: { id: 'ent', name: 'Old Barkbeard', hp: [62, 66], moves: [{ block: 12, str: 2 }, { dmg: 12 }, { dmg: 6, hits: 2 }, { weak: 2, dmg: 8 }], look: { shape: 'tall', color: '#8a5a3a', eyes: 2, extra: 'leaves', size: 1.3 } },
  rhino: { id: 'rhino', name: 'Rumble Rhino', hp: [54, 58], moves: [{ dmg: 15 }, { block: 10, str: 3 }, { dmg: 20 }], look: { shape: 'wide', color: '#9aa0b0', eyes: 2, extra: 'horns', size: 1.25 } },
  thornia: { id: 'thornia', name: 'Queen Thornia', hp: [130, 130], moves: [{ dmg: 10, hits: 2 }, { block: 15, poison: 4 }, { str: 3, dmg: 8 }, { dmg: 24 }, { weak: 2, dizzy: 2 }], look: { shape: 'tall', color: '#c84a8a', eyes: 2, extra: 'crown', size: 1.6 } },
  crab: { id: 'crab', name: 'Crab Knight', hp: [34, 38], moves: [{ block: 10, dmg: 6 }, { dmg: 12 }, { dmg: 5, hits: 2 }], look: { shape: 'wide', color: '#ff6a4a', eyes: 2, extra: 'claws', size: 1 } },
  jelly: { id: 'jelly', name: 'Glow Jelly', hp: [26, 30], moves: [{ poison: 4, dmg: 4 }, { heal: 8, block: 6 }, { dmg: 10 }], look: { shape: 'blob', color: '#6ae8ff', eyes: 2, size: 0.95 } },
  mole: { id: 'mole', name: 'Rock Mole', hp: [30, 34], moves: [{ dmg: 14 }, { block: 14 }, { str: 2, dmg: 7 }], look: { shape: 'round', color: '#7a6a5a', eyes: 2, extra: 'claws', size: 1 } },
  spider: { id: 'spider', name: 'Cave Spider', hp: [22, 26], moves: [{ dmg: 4, hits: 3 }, { weak: 2, dmg: 5 }, { poison: 3, dmg: 4 }], look: { shape: 'round', color: '#3a2a4a', eyes: 3, size: 0.85 } },
  golem: { id: 'golem', name: 'Crystal Golem', hp: [100, 104], moves: [{ block: 20 }, { dmg: 22 }, { dmg: 8, hits: 3 }, { str: 3, block: 10 }], look: { shape: 'wide', color: '#8a7ae8', eyes: 1, extra: 'crystals', size: 1.4 } },
  lantern: { id: 'lantern', name: 'Lantern Witch', hp: [82, 86], moves: [{ poison: 6, dmg: 5 }, { dizzy: 2, weak: 2 }, { dmg: 9, hits: 2 }, { heal: 15 }], look: { shape: 'tall', color: '#4a5a8a', eyes: 2, extra: 'lantern', size: 1.3 } },
  worm: { id: 'worm', name: 'The Gloomworm', hp: [230, 230], moves: [{ dmg: 14, hits: 2 }, { block: 20, str: 2 }, { poison: 6, dmg: 10 }, { dmg: 34 }, { weak: 3, dizzy: 2, dmg: 6 }], look: { shape: 'worm', color: '#5a3a7a', eyes: 3, size: 1.6 } },
  sprite: { id: 'sprite', name: 'Storm Sprite', hp: [30, 34], moves: [{ dmg: 6, hits: 3 }, { dizzy: 2, dmg: 8 }], look: { shape: 'flyer', color: '#ffe04a', eyes: 2, size: 0.85 } },
  gargoyle: { id: 'gargoyle', name: 'Gargoyle', hp: [50, 56], moves: [{ block: 16, dmg: 8 }, { dmg: 18 }, { str: 2, block: 8 }], look: { shape: 'round', color: '#7a8088', eyes: 2, extra: 'horns', size: 1.1 } },
  shadow: { id: 'shadow', name: 'Shadow Knight', hp: [46, 50], moves: [{ dmg: 20 }, { weak: 2, dmg: 10 }, { dmg: 7, hits: 3 }], look: { shape: 'tall', color: '#2a2440', eyes: 2, extra: 'helmet', size: 1.15 } },
  puff: { id: 'puff', name: 'Puff Cloud', hp: [36, 40], moves: [{ heal: 10, block: 10 }, { weak: 2, dizzy: 2 }, { dmg: 12 }], look: { shape: 'blob', color: '#e8f0ff', eyes: 2, size: 1 } },
  roc: { id: 'roc', name: 'Thunder Roc', hp: [150, 150], moves: [{ dmg: 10, hits: 3 }, { str: 3, block: 15 }, { dmg: 30 }, { dizzy: 3, dmg: 12 }], look: { shape: 'flyer', color: '#4a6ad8', eyes: 2, extra: 'crown', size: 1.45 } },
  grimble: { id: 'grimble', name: 'King Grimble', hp: [340, 340], moves: [{ dmg: 16, hits: 2 }, { block: 30, str: 3 }, { poison: 8, weak: 2, dmg: 10 }, { dmg: 45 }, { dmg: 8, hits: 4 }, { heal: 30, block: 10 }], look: { shape: 'round', color: '#6ab84a', eyes: 2, extra: 'hat', size: 1.7 } },
};

export interface ActDef { name: string; sky: [string, string]; ground: string; easy: string[][]; hard: string[][]; elites: string[][]; boss: string }
export const ACTS: ActDef[] = [
  { name: 'Whisperwood', sky: ['#4a8ad8', '#a8e0ff'], ground: '#4a9a3a', easy: [['slime'], ['goblin'], ['shroom'], ['bat', 'bat']], hard: [['slime', 'slime'], ['goblin', 'slime'], ['shroom', 'bat'], ['bat', 'bat', 'bat'], ['goblin', 'shroom']], elites: [['ent'], ['rhino']], boss: 'thornia' },
  { name: 'Sunken Caves', sky: ['#1a2a4a', '#3a5a7a'], ground: '#4a4a5a', easy: [['crab'], ['jelly'], ['mole']], hard: [['crab', 'jelly'], ['spider', 'spider'], ['mole', 'spider'], ['jelly', 'jelly', 'spider']], elites: [['golem'], ['lantern']], boss: 'worm' },
  { name: 'Sky Castle', sky: ['#c86a8a', '#ffd0a0'], ground: '#a8a0b8', easy: [['gargoyle'], ['shadow'], ['sprite', 'sprite']], hard: [['gargoyle', 'sprite'], ['shadow', 'puff'], ['sprite', 'sprite', 'puff'], ['shadow', 'gargoyle']], elites: [['roc']], boss: 'grimble' },
];

export interface EventChoice { label: string; need?: { gold?: number }; out: { cost?: number; gold?: number; hp?: number; maxHp?: number; charm?: boolean; card?: 'rare' | 'any'; upgrade?: number; remove?: boolean; chance?: number; text: string; failText?: string; failHp?: number; failGold?: number } }
export interface EventDef { id: string; e: string; title: string; text: string; choices: EventChoice[] }
export const EVENTS: EventDef[] = [
  { id: 'well', e: '⛲', title: 'The Wishing Well', text: 'A mossy old well hums with magic. Coins glitter at the bottom.', choices: [
    { label: 'Toss in 25 gold and wish', need: { gold: 25 }, out: { cost: 25, charm: true, chance: 0.6, text: 'Your wish came true! A charm floats up.', failText: 'Plip. Nothing happens... maybe next time.' } },
    { label: 'Walk on', out: { text: 'You walk on, whistling.' } }] },
  { id: 'ring', e: '🍄', title: 'Mushroom Ring', text: 'A circle of glowing mushrooms. One looks very tasty...', choices: [
    { label: 'Eat it!', out: { maxHp: 6, chance: 0.6, text: 'Yum! You feel stronger. +6 max health.', failText: 'Bleh! Tummy ache. -7 health.', failHp: -7 } },
    { label: 'Leave it alone', out: { text: 'Probably smart.' } }] },
  { id: 'cub', e: '🐉', title: 'Sleeping Dragon Cub', text: 'A baby dragon naps on a little pile of gold.', choices: [
    { label: 'Grab some gold (-10 health)', out: { gold: 80, hp: -10, text: 'It sneezes a tiny flame on you, but you get 80 gold!' } },
    { label: 'Tiptoe past', out: { text: 'It mumbles "five more minutes" in its sleep.' } }] },
  { id: 'wizard', e: '🧙', title: 'A Friendly Wizard', text: '"Hello, little hero! Let me help your satchel."', choices: [
    { label: 'Upgrade 2 random cards', out: { upgrade: 2, text: 'Your cards sparkle!' } },
    { label: 'Remove a card', out: { remove: true, text: 'Poof! Gone.' } }] },
  { id: 'traveler', e: '🎒', title: 'Lost Traveler', text: 'A lost hedgehog needs gold to get home. They offer a strange card in thanks.', choices: [
    { label: 'Give 35 gold', need: { gold: 35 }, out: { cost: 35, card: 'rare', text: 'They hand you a shiny rare card!' } },
    { label: 'Say good luck', out: { text: 'They wave goodbye.' } }] },
  { id: 'fountain', e: '💧', title: 'Healing Spring', text: 'Warm, sparkly water bubbles out of the rocks.', choices: [
    { label: 'Drink', out: { hp: 22, text: 'Ahh. +22 health.' } },
    { label: 'Fill your bottle (a card)', out: { card: 'any', text: 'You find a card at the bottom!' } }] },
  { id: 'gnome', e: '🎲', title: 'Gnome Gambler', text: '"Double or nothing, friend? 50/50!"', choices: [
    { label: 'Bet 30 gold', need: { gold: 30 }, out: { gold: 30, chance: 0.5, text: 'You win! +30 gold.', failText: 'Aww, you lose 30 gold.', failGold: -30 } },
    { label: 'No thanks', out: { text: 'The gnome shrugs.' } }] },
];

/** Hero levels: what you unlock at each one. */
export const UNLOCK_TEXT: Record<number, string> = {
  2: 'New cards: Spark, Bunny Hop, Quick Brew, Combo',
  3: 'Mossy the Toad Witch joins! Charm: Sleepy Teapot',
  4: 'New cards: Wild Magic, Hot Carrot, Big Curse, Quick Hands',
  5: 'New cards: Last Hop, Venom Burst, Shadow Step. Charm: Moon Charm',
  6: 'Pip the Squirrel Rogue joins!',
  7: 'New cards: Unbreakable, Cauldron Boil, Backstab. Charm: Toad Stool',
  8: 'Charm: Snail Shell',
  9: 'Charm: Tiny Crown',
};
export const xpForLevel = (lvl: number) => 150 + (lvl - 1) * 90; // xp to go from lvl to lvl+1

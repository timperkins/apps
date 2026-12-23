// The deeper half of Mythmash: second skills, combo marks, class mastery with talents, growing beasts, and the
// Ember Hall, the burned halls hanging under the academy (Year Two, then as deep as you can go).
// Numbers and words only: no DOM and no three.js, so the host's game can run it headless.
import type { ClassId } from './data';

// ---------- second skills (R), one per class, in CLASSES order ----------
export interface Skill2 { name: string; icon: string; cd: number; about: string }
export const SKILL2: Skill2[] = [
  { name: 'Shield Throw', icon: '🥏', cd: 8, about: 'Your shield bounces between 4 enemies and stuns them.' },
  { name: 'Whirlwind', icon: '🌀', cd: 7, about: 'Spin your daggers for 1.5 seconds and hit everything around you. You can keep running!' },
  { name: 'Wild Call', icon: '🦁', cd: 16, about: 'Your beast grows giant for 9 seconds and bites much harder and faster.' },
  { name: 'Spring Mines', icon: '🧨', cd: 9, about: 'Drop 3 mines in front of you. They blow up when an enemy steps on one.' },
  { name: 'Frost Storm', icon: '❄️', cd: 12, about: 'Freeze every enemy in a big circle where you are aiming.' },
  { name: 'Gravity Gadget', icon: '🧲', cd: 12, about: 'Pull enemies into one spot, then pop! Great before a big special.' },
  { name: 'Battle Drum', icon: '🥁', cd: 14, about: 'You and every friend near you hit 40% harder for 6 seconds.' },
  { name: 'Hawk Shot', icon: '🦅', cd: 8, about: 'One huge arrow that flies straight through everything.' },
];

// ---------- combo marks ----------
// Every hit leaves your class's mark on an enemy. A special from a DIFFERENT class sets the mark off.
export interface Mark { icon: string; name: string; color: string; about: string }
export const MARKS: Mark[] = [
  { icon: '🛡️', name: 'Dazed', color: '#4a8cff', about: 'stuns the enemy' },
  { icon: '⚡', name: 'Charged', color: '#ffcf3a', about: 'lightning jumps to 3 more enemies' },
  { icon: '🐾', name: 'Clawed', color: '#3fcf6a', about: 'extra-big damage' },
  { icon: '🔨', name: 'Cracked', color: '#ff8a3a', about: 'everyone hurts it more for a while' },
  { icon: '🔮', name: 'Hexed', color: '#a96bff', about: 'explodes and hurts everyone close' },
  { icon: '⚙️', name: 'Magnetic', color: '#2fd0c8', about: 'pulls other enemies in' },
  { icon: '🎵', name: 'Humming', color: '#ff6fb0', about: 'heals your whole team' },
  { icon: '🏹', name: 'Pinned', color: '#9ad04a', about: 'the enemy slows right down' },
];

// ---------- class mastery and talents ----------
export const MAX_MASTERY = 5;
/** XP to go from mastery l to l + 1. */
export const masteryFor = (l: number) => 60 + l * 70;
export function masteryLevel(xp: number) { let l = 0; while (l < MAX_MASTERY && xp >= masteryFor(l)) { xp -= masteryFor(l); l++; } return { level: l, into: xp, need: l < MAX_MASTERY ? masteryFor(l) : 0 }; }
/** Mastery stars needed for the first and second talent. */
export const TALENT_AT = [1, 3];
export interface Talent { name: string; icon: string; about: string }
/** Two choices at 1 star, two more at 3 stars. Change your mind any time. */
export const TALENTS: Record<ClassId, [[Talent, Talent], [Talent, Talent]]> = {
  knight: [
    [{ name: 'Second Breath', icon: '💗', about: 'Shield Bash heals you too.' }, { name: 'Earthshaker', icon: '🌍', about: 'Shield Bash reaches much farther.' }],
    [{ name: 'Ricochet', icon: '🥏', about: 'Shield Throw bounces to 3 more enemies.' }, { name: 'Stand Firm', icon: '🗿', about: 'You always take less damage as a Knight.' }],
  ],
  racer: [
    [{ name: 'Static Trail', icon: '⚡', about: 'Lightning Dash hits a lot harder.' }, { name: 'Quick Feet', icon: '👟', about: 'Beat an enemy and your dash is ready again.' }],
    [{ name: 'Hurricane', icon: '🌪️', about: 'Whirlwind is bigger and lasts longer.' }, { name: 'Sneaky Daggers', icon: '🗡️', about: 'Hits from behind hurt much more.' }],
  ],
  tamer: [
    [{ name: 'Loyal Heart', icon: '💞', about: 'Every bite from your beast heals you.' }, { name: 'Sharp Fangs', icon: '🦷', about: 'Your beast bites much harder.' }],
    [{ name: 'Long Howl', icon: '🌕', about: 'Wild Call lasts twice as long.' }, { name: 'Triple Pounce', icon: '🐯', about: 'Beast Pounce hits 3 enemies.' }],
  ],
  builder: [
    [{ name: 'Third Turret', icon: '🏗️', about: 'Have 3 turrets up at once.' }, { name: 'Sticky Bolts', icon: '🕸️', about: 'Your turrets slow enemies down.' }],
    [{ name: 'Big Boomers', icon: '🧨', about: 'Spring Mines make a much bigger blast.' }, { name: 'Repair Beam', icon: '🩹', about: 'Your turrets heal friends close to them.' }],
  ],
  mage: [
    [{ name: 'Wildfire', icon: '🔥', about: 'Fire Nova leaves enemies burning.' }, { name: 'Supernova', icon: '🌟', about: 'Fire Nova is much bigger.' }],
    [{ name: 'Deep Freeze', icon: '🧊', about: 'Frost Storm freezes for longer.' }, { name: 'Twin Bolts', icon: '✌️', about: 'Every spell shoots 2 bolts.' }],
  ],
  inventor: [
    [{ name: 'Cluster Bomb', icon: '💣', about: 'Throw 3 smaller bombs at once.' }, { name: 'Overclock', icon: '🔋', about: 'Your spark blaster hits harder.' }],
    [{ name: 'Black Hole', icon: '🕳️', about: 'Gravity Gadget lasts longer and pops harder.' }, { name: 'Spare Parts', icon: '🔩', about: 'Beating an enemy makes your bomb ready sooner.' }],
  ],
  bard: [
    [{ name: 'Encore', icon: '👏', about: 'Healing Song heals a lot more.' }, { name: 'Power Chord', icon: '🎸', about: 'Every 4th note explodes.' }],
    [{ name: 'Marching Band', icon: '🥁', about: 'Battle Drum lasts longer.' }, { name: 'Lullaby', icon: '😴', about: 'Healing Song also puts close enemies to sleep.' }],
  ],
  ranger: [
    [{ name: 'Sharp Tips', icon: '📌', about: 'Your arrows fly through the first enemy.' }, { name: 'Fire Arrows', icon: '🔥', about: 'Your arrows set enemies on fire.' }],
    [{ name: 'Twin Hawks', icon: '🦅', about: 'Hawk Shot fires 2 giant arrows.' }, { name: 'Eagle Eye', icon: '👁️', about: 'Far-away enemies take much more damage.' }],
  ],
};

// ---------- beasts that grow ----------
/** Friendship needed for each size. Beasts gain it by fighting with you and by being petted. */
export const BOND_AT = [0, 150, 500];
export const bondStage = (n: number) => (n >= BOND_AT[2] ? 2 : n >= BOND_AT[1] ? 1 : 0);
/** Names by beast (fox, turtle, owl, griffin) and stage, and the power each one gets when it grows. */
export const BEAST_FORMS = [
  ['Ember Fox', 'Blaze Fox', 'Inferno Fox'],
  ['Moss Turtle', 'Grove Turtle', 'Forest Titan'],
  ['Star Owl', 'Comet Owl', 'Galaxy Owl'],
  ['Skyclaw Griffin', 'Stormclaw Griffin', 'Thunder King'],
];
export const BEAST_POWER = ['Bites set enemies on fire', 'Heals you while you fight', 'Swoops slow enemies down', 'Lightning jumps to a second enemy'];
export const BEAST_MULT = [1, 1.6, 2.3];

// ---------- blessings (one after every floor of the Ember Hall) ----------
export interface Boon { id: string; name: string; icon: string; about: string }
export const BOONS: Boon[] = [
  { id: 'heart', name: 'Big Heart', icon: '❤️', about: '+20% health' },
  { id: 'sharp', name: 'Sharp Steel', icon: '⚔️', about: '+15% damage' },
  { id: 'quick', name: 'Quick Hands', icon: '⏩', about: 'Both your skills are ready 15% sooner' },
  { id: 'sip', name: 'Healing Sparks', icon: '✨', about: 'Beating an enemy heals you' },
  { id: 'chain', name: 'Storm Touch', icon: '⚡', about: 'Your hits sometimes send lightning to another enemy' },
  { id: 'ember', name: 'Warm Hands', icon: '🔥', about: 'Your hits sometimes set enemies on fire' },
  { id: 'skin', name: 'Stone Skin', icon: '🪨', about: 'Take 12% less damage' },
  { id: 'thorn', name: 'Rose Armor', icon: '🌹', about: 'Enemies that hit you get hurt back' },
  { id: 'wind', name: 'Second Wind', icon: '🍃', about: 'Once a floor, stay up instead of being knocked out' },
  { id: 'combo', name: 'Team Spirit', icon: '🤝', about: 'Combos hit 35% harder' },
  { id: 'beast', name: 'Beast Snacks', icon: '🍖', about: 'Your beast bites 50% harder' },
  { id: 'spell', name: 'Big Finish', icon: '🎆', about: 'Your two skills hit 25% harder' },
];
export const BOON_IX: Record<string, number> = Object.fromEntries(BOONS.map((b, i) => [b.id, i]));

// ---------- champions ----------
export const AFFIXES = ['', 'Blazing', 'Swift', 'Giant', 'Armored', 'Splitting'];

// ---------- floors ----------
export type FloorKind = 'horde' | 'lamps' | 'champion' | 'memory' | 'boss';
const ORDER: FloorKind[] = ['horde', 'lamps', 'champion', 'memory', 'boss'];
export const floorKind = (f: number): FloorKind => ORDER[(f - 1) % 5];
export const floorBoss = (f: number): 'warden' | 'flame' | 'colossus' => (['warden', 'flame', 'colossus'] as const)[(Math.floor(f / 5) - 1) % 3];
export const FLOOR_ICON: Record<FloorKind, string> = { horde: '⚔️', lamps: '🏮', champion: '👑', memory: '💭', boss: '🔥' };
export const FLOOR_GOAL: Record<FloorKind, string> = {
  horde: 'Clear out the monsters', lamps: 'Light the 3 lamps (E on each)', champion: 'Beat the champion', memory: 'Touch the glowing memory (E)', boss: 'Beat the boss',
};
export const FLOOR_NAMES = ['The Scorched Stairs', 'The Lamp Room', 'The Dueling Hall', 'A Quiet Room', 'The Furnace', 'The Broken Library', 'The Dark Chapel', 'The Old Arena', 'Two Empty Beds', 'The Heart of the Fire'];
export const floorName = (f: number) => FLOOR_NAMES[(f - 1) % FLOOR_NAMES.length];
/** Floor heat: monsters get tougher the deeper you go. */
export const floorHp = (f: number) => 1.3 + (f - 1) * 0.2;
export const floorDmg = (f: number) => 1.25 + (f - 1) * 0.09;

/** Kit: what a player's own device tells the host about their mastery, talents and beasts. */
export interface Kit { m: number[]; t: number[]; b: number[] }
export function cleanKit(k: unknown): Kit {
  const o = (k ?? {}) as Partial<Kit>;
  const nums = (a: unknown, n: number, max: number) => Array.from({ length: n }, (_, i) => Math.max(0, Math.min(max, Math.floor(Number(Array.isArray(a) ? a[i] : 0) || 0))));
  const kit = { m: nums(o.m, 8, MAX_MASTERY), t: nums(o.t, 16, 2), b: nums(o.b, 4, 2) };
  for (let i = 0; i < 16; i++) if (kit.m[i >> 1] < TALENT_AT[i & 1]) kit.t[i] = 0;
  return kit;
}

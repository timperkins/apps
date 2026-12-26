// Mythmash Academy's numbers and words: the 8 hero classes, the beasts, the enemies, the zones, the story
// steps and every line of dialogue. No DOM and no three.js here, so the host's game can run it headless.
//
// From Tim's idea page: "High above the clouds floats an academy where every tower teaches a different kind of
// hero: knight, racer, beast tamer, builder, spellcaster, inventor, bard and ranger. You can switch classes any
// time. The school year has classes, field trips into dangerous ruins and the Grand Tourney, until a former
// student returns to burn it all down." Vesper's sad backstory is the heart of the story.

export type ClassId = 'knight' | 'racer' | 'tamer' | 'builder' | 'mage' | 'inventor' | 'bard' | 'ranger';

export interface HeroClass {
  id: ClassId; name: string; icon: string; color: string; tower: string;
  hp: number; speed: number;
  /** The main attack. melee hits everything in an arc in front; proj shoots a bolt. */
  atk: { kind: 'melee' | 'proj'; dmg: number; cd: number; range: number; arc?: number; speed?: number; auto?: boolean; proj?: ProjKind };
  special: { name: string; icon: string; cd: number; about: string };
  about: string;
  /** Teacher of this tower, for the class picker. */
  teacher: string;
}

export type ProjKind = 'bolt' | 'spark' | 'note' | 'arrow' | 'orb' | 'rock' | 'bomb' | 'turret' | 'hawk' | 'ember';

export const CLASSES: HeroClass[] = [
  {
    id: 'knight', name: 'Knight', icon: '🛡️', color: '#4a8cff', tower: 'Tower of Oaths', teacher: 'Sir Brannoc',
    hp: 150, speed: 5.1,
    atk: { kind: 'melee', dmg: 24, cd: 0.5, range: 2.7, arc: 1.4 },
    special: { name: 'Shield Bash', icon: '💥', cd: 6, about: 'Slam your shield down: hurts and pushes back everything close, and you take half damage for 3 seconds.' },
    about: 'Tough, brave and up close. Sword and shield.',
  },
  {
    id: 'racer', name: 'Racer', icon: '⚡', color: '#ffcf3a', tower: 'Windrunner Spire', teacher: 'Coach Zephyra',
    hp: 95, speed: 7.4,
    atk: { kind: 'melee', dmg: 13, cd: 0.24, range: 2.3, arc: 1.2 },
    special: { name: 'Lightning Dash', icon: '💨', cd: 3, about: 'Zip forward, hitting everything you pass through.' },
    about: 'The fastest hero in the school. Twin daggers.',
  },
  {
    id: 'tamer', name: 'Beast Tamer', icon: '🐾', color: '#3fcf6a', tower: 'Wildheart Roost', teacher: 'Ms. Wren',
    hp: 115, speed: 5.4,
    atk: { kind: 'melee', dmg: 16, cd: 0.42, range: 3.6, arc: 0.9 },
    special: { name: 'Beast Pounce', icon: '🐯', cd: 6, about: 'Your beast leaps at the closest enemy for big damage. Your beast hits twice as hard as anyone else\'s.' },
    about: 'Fights side by side with a loyal beast. Whip.',
  },
  {
    id: 'builder', name: 'Builder', icon: '🔨', color: '#ff8a3a', tower: 'Forgeworks', teacher: 'Master Dunmore',
    hp: 125, speed: 5.0,
    atk: { kind: 'melee', dmg: 28, cd: 0.62, range: 2.5, arc: 1.2 },
    special: { name: 'Crossbow Turret', icon: '🏗️', cd: 11, about: 'Build a turret that shoots enemies for 40 seconds. Up to 2 at a time.' },
    about: 'Builds turrets and hits hard. War hammer.',
  },
  {
    id: 'mage', name: 'Spellcaster', icon: '🔮', color: '#a96bff', tower: 'Astral Observatory', teacher: 'Professor Hale',
    hp: 85, speed: 5.2,
    atk: { kind: 'proj', dmg: 21, cd: 0.42, range: 30, speed: 26, proj: 'bolt' },
    special: { name: 'Fire Nova', icon: '🔥', cd: 8, about: 'A ring of fire bursts out around you.' },
    about: 'Arcane bolts from far away and big fire spells. Staff.',
  },
  {
    id: 'inventor', name: 'Inventor', icon: '⚙️', color: '#2fd0c8', tower: 'Cogwhistle Lab', teacher: 'Dr. Pim',
    hp: 95, speed: 5.3,
    atk: { kind: 'proj', dmg: 8, cd: 0.13, range: 24, speed: 34, auto: true, proj: 'spark' },
    special: { name: 'Boom Bomb', icon: '💣', cd: 6, about: 'Throw a bomb that blows up a second later.' },
    about: 'Hold to fire a spark blaster. Gadgets and bombs.',
  },
  {
    id: 'bard', name: 'Bard', icon: '🎵', color: '#ff6fb0', tower: 'Hall of Echoes', teacher: 'Maestro Lyle',
    hp: 100, speed: 5.4,
    atk: { kind: 'proj', dmg: 13, cd: 0.36, range: 24, speed: 20, proj: 'note' },
    special: { name: 'Healing Song', icon: '💖', cd: 10, about: 'Heals everyone near you and makes them faster for 5 seconds.' },
    about: 'Music notes that hurt enemies and songs that heal friends. Lute.',
  },
  {
    id: 'ranger', name: 'Ranger', icon: '🏹', color: '#9ad04a', tower: 'Greenwatch Tower', teacher: 'Ranger Thessaly',
    hp: 95, speed: 5.7,
    atk: { kind: 'proj', dmg: 28, cd: 0.6, range: 45, speed: 46, proj: 'arrow' },
    special: { name: 'Arrow Rain', icon: '🌧️', cd: 8, about: 'Shoot 7 arrows at once in a wide fan.' },
    about: 'Long-range arrows that hit hard. Bow.',
  },
];
export const CLASS_INDEX: Record<ClassId, number> = Object.fromEntries(CLASSES.map((c, i) => [c.id, i])) as Record<ClassId, number>;
export const classOf = (i: number) => CLASSES[((i % CLASSES.length) + CLASSES.length) % CLASSES.length];

// ---------- beasts ----------
export type BeastId = 'fox' | 'turtle' | 'owl' | 'griffin';
export interface Beast { id: BeastId; name: string; icon: string; about: string; dmg: number; speed: number; locked?: boolean }
export const BEASTS: Beast[] = [
  { id: 'fox', name: 'Ember Fox', icon: '🦊', about: 'Quick and fiery. Its tail is a little flame.', dmg: 7, speed: 7.5 },
  { id: 'turtle', name: 'Moss Turtle', icon: '🐢', about: 'Slow but tough, with a tiny garden on its shell.', dmg: 9, speed: 5.5 },
  { id: 'owl', name: 'Star Owl', icon: '🦉', about: 'Flies above you and swoops at enemies.', dmg: 6, speed: 8 },
  { id: 'griffin', name: 'Skyclaw Griffin', icon: '🦅', about: 'The wild griffin from the Jade Ruins. Tame it on the field trip first!', dmg: 13, speed: 8.5, locked: true },
];
export const BEAST_INDEX: Record<BeastId, number> = { fox: 0, turtle: 1, owl: 2, griffin: 3 };

// ---------- robes ----------
export const ROBES = ['#26305c', '#3a1f4f', '#1f4a3a', '#5a1f24', '#2e2e34', '#f2ead8', '#1f3f6a', '#5a3a1a', '#c8481a', '#10183a', '#d8a820'];
/** What unlocks the last robes (empty: always there). */
export const ROBE_LOCK = ['', '', '', '', '', '', '', '', 'Beat floor 5 of the Ember Hall', 'Beat floor 10 of the Ember Hall', 'Get 5 mastery stars in any class'];
export const ROBE_NAMES = ['Midnight Blue', 'Royal Purple', 'Forest Green', 'Crimson', 'Shadow Gray', 'Cloud White', 'Sky Blue', 'Oak Brown', 'Ember Orange', 'Starry Night', 'Master Gold'];

// ---------- enemies ----------
export type EnemyId = 'guardian' | 'thornling' | 'colossus' | 'shade' | 'shadowknight' | 'vesper' | 'dummy' | 'critter' | 'target' | 'ring' | 'gear' | 'cinderling' | 'ashmage' | 'husk' | 'warden' | 'flame' | 'wisp' | 'friend';
export interface EnemyDef {
  id: EnemyId; name: string; hp: number; speed: number; dmg: number; range: number; cd: number; r: number; h: number;
  xp: number; boss?: boolean; flies?: boolean;
  /** Lesson things: 'touch' ones are picked up by walking into them (rings, gears) and can't be hit; 'prop' ones
   *  get hit but don't fight back, and show no name or health bar. */
  touch?: boolean; prop?: boolean;
}
export const ENEMIES: EnemyDef[] = [
  { id: 'guardian', name: 'Stone Guardian', hp: 90, speed: 2.7, dmg: 13, range: 2.2, cd: 1.4, r: 0.8, h: 2.4, xp: 12 },
  { id: 'thornling', name: 'Thornling', hp: 32, speed: 4.6, dmg: 6, range: 1.4, cd: 0.9, r: 0.45, h: 0.9, xp: 5 },
  { id: 'colossus', name: 'The Jade Colossus', hp: 1300, speed: 2.1, dmg: 26, range: 4.2, cd: 2.2, r: 2.2, h: 7, xp: 200, boss: true },
  { id: 'shade', name: 'Shadow Shade', hp: 46, speed: 3.7, dmg: 7, range: 1.6, cd: 1.0, r: 0.5, h: 1.9, xp: 6, flies: true },
  { id: 'shadowknight', name: 'Shadow Knight', hp: 150, speed: 2.9, dmg: 17, range: 2.3, cd: 1.5, r: 0.6, h: 2.1, xp: 16 },
  { id: 'vesper', name: 'Vesper, the Expelled', hp: 1700, speed: 3.4, dmg: 14, range: 2.0, cd: 1.6, r: 0.7, h: 2.2, xp: 300, boss: true, flies: true },
  // lesson things
  { id: 'dummy', name: 'Training Golem', hp: 34, speed: 2.4, dmg: 4, range: 1.9, cd: 1.6, r: 0.6, h: 1.8, xp: 3 },
  { id: 'critter', name: 'Runaway Critter', hp: 1, speed: 4.7, dmg: 0, range: 0, cd: 9, r: 0.5, h: 0.8, xp: 3, prop: true },
  { id: 'target', name: 'Target', hp: 1, speed: 0, dmg: 0, range: 0, cd: 9, r: 0.7, h: 2.2, xp: 2, prop: true },
  { id: 'ring', name: 'Ring', hp: 1, speed: 0, dmg: 0, range: 0, cd: 9, r: 1.5, h: 3, xp: 2, prop: true, touch: true },
  { id: 'gear', name: 'Gear', hp: 1, speed: 0, dmg: 0, range: 0, cd: 9, r: 0.7, h: 1.2, xp: 2, prop: true, touch: true },
  // the Ember Hall
  { id: 'cinderling', name: 'Cinderling', hp: 34, speed: 4.9, dmg: 18, range: 1.3, cd: 9, r: 0.42, h: 0.9, xp: 6 },
  { id: 'ashmage', name: 'Ash Mage', hp: 58, speed: 3.1, dmg: 11, range: 15, cd: 2.4, r: 0.5, h: 1.9, xp: 10, flies: true },
  { id: 'husk', name: 'Iron Husk', hp: 120, speed: 2.7, dmg: 18, range: 2.3, cd: 1.6, r: 0.65, h: 2.1, xp: 18 },
  { id: 'warden', name: 'The Cinder Warden', hp: 2300, speed: 2.7, dmg: 24, range: 3.4, cd: 1.9, r: 1.6, h: 4.6, xp: 160, boss: true },
  { id: 'flame', name: 'The First Flame', hp: 3300, speed: 2.6, dmg: 16, range: 3, cd: 1.8, r: 1.3, h: 4, xp: 260, boss: true, flies: true },
  { id: 'wisp', name: 'Living Spark', hp: 95, speed: 3.6, dmg: 10, range: 1.6, cd: 1.1, r: 0.55, h: 1.5, xp: 10, flies: true },
  // Vesper fighting on your side: nothing can hit her
  { id: 'friend', name: 'Vesper', hp: 1, speed: 4, dmg: 0, range: 0, cd: 1.3, r: 0.4, h: 2, xp: 0, prop: true, touch: true, flies: true },
];
export const EN: Record<EnemyId, number> = Object.fromEntries(ENEMIES.map((e, i) => [e.id, i])) as Record<EnemyId, number>;

// ---------- leveling ----------
export const xpFor = (lvl: number) => 60 + lvl * 40;
export const MAX_LEVEL = 30;
/** Every level: +4% health and damage. */
export const lvlBonus = (lvl: number) => 1 + (Math.min(MAX_LEVEL, lvl) - 1) * 0.04;

// ---------- zones ----------
export const Z = { academy: 0, ruins: 1, tourney: 2, siege: 3, grounds: 4, under: 5 } as const;
export type ZoneId = (typeof Z)[keyof typeof Z];
export const ZONE_NAMES = ['Mythmash Academy', 'The Jade Ruins', 'The Grand Tourney', 'Vesper Returns', 'The Practice Grounds', 'The Ember Hall'];
export const ZONE_ICONS = ['🏰', '🌿', '🏆', '🔥', '🎯', '🕯️'];

// ---------- houses and lessons ----------
// Everyone is sorted into one of 4 houses. Every lesson game earns points for your house, and the House Cup
// goes to the first house to CUP_GOAL points (then a new term starts).
export interface House { id: string; name: string; icon: string; color: string }
export const HOUSES: House[] = [
  { id: 'ember', name: 'Ember', icon: '🔥', color: '#ff6a3a' },
  { id: 'tide', name: 'Tide', icon: '🌊', color: '#3aa8ff' },
  { id: 'grove', name: 'Grove', icon: '🌿', color: '#4ad06a' },
  { id: 'storm', name: 'Storm', icon: '⚡', color: '#ffd23a' },
];
export const CUP_GOAL = 300;
/** How long the Beat Keeper song lasts (seconds). */
export const BEAT_LEN = 36;
/** Points a lesson's winning house gets on top of what it scored. */
export const WIN_BONUS = 15;

/** One lesson game per tower, in CLASSES order. Everyone plays it as that tower's class. */
export interface Lesson { name: string; icon: string; about: string; how: string }
export const LESSONS: Lesson[] = [
  { name: 'Golem Smash', icon: '🛡️', about: 'Training golems march out in 3 waves. Smash them!', how: 'Every golem you smash is a point for your house. Shield Bash (Q) hits everything around you.' },
  { name: 'Ring Rush', icon: '💨', about: 'One glowing ring lights up at a time. Be first through it!', how: 'Run through the lit ring for 3 points. Dash with Q, and the bounce pads throw you up to the high ones.' },
  { name: 'Critter Catch', icon: '🐾', about: 'The stables left the gate open! Catch the runaway critters.', how: 'Get close and attack to catch one. They run from you, so team up and corner them. Q sends your beast after one.' },
  { name: 'Egg Guard', icon: '🥚', about: 'Thornlings want the Golden Egg. Build turrets and guard it through 3 waves!', how: 'Q builds a turret. Every thornling you or your turrets beat is a point. Keep the egg safe for a big bonus.' },
  { name: 'Spell Ball', icon: '🔮', about: 'House against house! Bonk students from other houses with spell bolts.', how: 'Each bonk is a point for your house. Q is a Starburst that bonks everyone close. Bonks don\'t hurt, they just knock you back.' },
  { name: 'Gear Hunt', icon: '⚙️', about: 'Professor Pim dropped all his gears! Find them everywhere, even up high.', how: 'Walk into a gear to grab it. Bounce pads throw you onto the high platforms. Gears up high are worth 2.' },
  { name: 'Beat Keeper', icon: '🎵', about: 'Keep the beat with Maestro Zephyra\'s band!', how: 'Hit the notes when they reach the line: D F J K on a keyboard, or tap the lanes. Perfect hits score the most.' },
  { name: 'Target Pop', icon: '🏹', about: 'Targets pop up all around the field. Pop them before anyone else!', how: 'Shoot targets for points; far ones are worth more. Q is a Volley of 7 arrows.' },
];

// ---------- the story ----------
// Each step is one goal on the quest tracker. The host's game moves through them; everyone else sees the same.
export interface Step { id: string; chapter: string; goal: string; zone: ZoneId; hint?: string }
export const STEPS: Step[] = [
  { id: 'arrive', chapter: 'Chapter 1: First Day', goal: 'Arrive at the academy', zone: Z.academy },
  { id: 'headmaster', chapter: 'Chapter 1: First Day', goal: 'Talk to Headmaster Orrin in the courtyard', zone: Z.academy, hint: 'He\'s by the glowing Heartstone in the middle.' },
  { id: 'class', chapter: 'Chapter 1: First Day', goal: 'Pick your first class at a tower\'s glowing circle', zone: Z.academy, hint: 'Each of the 8 towers has a circle in front. Stand on one and press E.' },
  { id: 'beast', chapter: 'Chapter 1: First Day', goal: 'Meet Ms. Wren at the stables and choose a beast', zone: Z.academy, hint: 'The stables are on the east side.' },
  { id: 'board', chapter: 'Chapter 2: Field Trip', goal: 'Board the airship at the south dock for the Jade Ruins', zone: Z.academy, hint: 'Walk up the dock and press E by the airship.' },
  { id: 'guardians', chapter: 'Chapter 2: Field Trip', goal: 'Beat the stone guardians at the ruins gate', zone: Z.ruins },
  { id: 'runes', chapter: 'Chapter 2: Field Trip', goal: 'Light all 3 rune pillars (E on each)', zone: Z.ruins, hint: 'Every pillar you light wakes up more guardians!' },
  { id: 'griffin', chapter: 'Chapter 2: Field Trip', goal: 'Calm the wild griffin (stand close, press E again and again)', zone: Z.ruins, hint: 'Beast Tamers calm beasts much faster.' },
  { id: 'colossus', chapter: 'Chapter 2: Field Trip', goal: 'Defeat the Jade Colossus in the temple', zone: Z.ruins, hint: 'Watch for the red ring: get out before it slams!' },
  { id: 'return', chapter: 'Chapter 2: Field Trip', goal: 'Take the airship back to the academy', zone: Z.ruins },
  { id: 'tourney', chapter: 'Chapter 3: The Grand Tourney', goal: 'Enter the Grand Tourney at the west arena gate', zone: Z.academy },
  { id: 'race', chapter: 'Chapter 3: The Grand Tourney', goal: 'Race to the golden trophy!', zone: Z.tourney },
  { id: 'siege', chapter: 'Chapter 4: Vesper Returns', goal: 'Protect the Heartstone from Vesper\'s shadows', zone: Z.siege },
  { id: 'vesper', chapter: 'Chapter 4: Vesper Returns', goal: 'Stop Vesper', zone: Z.siege },
  { id: 'free', chapter: 'Year Two: Finding Vesper', goal: 'Talk to Professor Hale in the courtyard', zone: Z.academy, hint: 'Hale has something to tell you about the Ember Hall.' },
  { id: 'under', chapter: 'Year Two: Finding Vesper', goal: 'Go down the stairs into the Ember Hall and beat floor 5', zone: Z.academy, hint: 'The stairs are on the north side, between the dorms and the library.' },
  { id: 'deeper', chapter: 'Year Two: The Truth', goal: 'Vesper is farther down. Beat floor 10', zone: Z.academy, hint: 'You can start again from floor 6.' },
  { id: 'home', chapter: 'Year Three', goal: 'Free play: how deep can you go in the Ember Hall?', zone: Z.academy, hint: 'Field trips, the Tourney, lessons and battle practice are open too.' },
];
export const STEP: Record<string, number> = Object.fromEntries(STEPS.map((s, i) => [s.id, i]));

// ---------- dialogue ----------
export interface Line { who: string; text: string; color?: string }
const ORRIN = '#ffd27a', HALE = '#c8a8ff', WREN = '#8fe0a0', VESPER = '#ff7ad0', PIM = '#7fe8e0', ZEPH = '#ffe27a', NARR = '#cfd8ff';
const o = (text: string): Line => ({ who: 'Headmaster Orrin', text, color: ORRIN });
const h = (text: string): Line => ({ who: 'Professor Hale', text, color: HALE });
const w = (text: string): Line => ({ who: 'Ms. Wren', text, color: WREN });
const v = (text: string): Line => ({ who: 'Vesper', text, color: VESPER });
const n = (text: string): Line => ({ who: '', text, color: NARR });

export const SCENES: Record<string, Line[]> = {
  intro: [
    n('High above the clouds, where the sky turns gold, floats a school for heroes.'),
    n('Eight towers. Eight ways to be a hero. And this year, eight new students.'),
    n('Your airship drifts through the clouds... and there it is.'),
    { who: 'Captain Bellamy', text: 'Hold on to your hats, first-years! Next stop: Mythmash Academy!', color: '#ffb07a' },
  ],
  headmaster: [
    o('Welcome, welcome! I am Headmaster Orrin. You made it through the clouds, and that is the hardest test of all. Mostly.'),
    o('Here at Mythmash, nobody is just one thing. Each of the 8 towers teaches a different kind of hero.'),
    o('Knights and racers. Beast tamers and builders. Spellcasters, inventors, bards and rangers.'),
    o('And the best part: you can switch classes any time you like. Press C, or visit a tower\'s circle.'),
    h('Headmaster... should we tell them about the Ember Hall? About... last year?'),
    o('Not today, Professor Hale. Today is for happy things.'),
    o('Go on, pick your first class! Every tower has a glowing circle in front of its door.'),
  ],
  classPicked: [
    o('Splendid choice! Now, every hero needs a friend. Ms. Wren keeps the beasts at the stables, on the east side.'),
  ],
  beast: [
    w('Oh! New faces! Careful, the fox bites. Only a little.'),
    w('Every student gets a beast to care for. Pick one, and it will follow you everywhere and help you fight.'),
    w('Come back and pet them now and then. A happy beast fights harder!'),
  ],
  beastPicked: [
    w('They like you already. I can tell.'),
    o('One more thing! Every tower runs a lesson game, any time you like. Press E at a tower door to start one.'),
    o('Every lesson wins points for your house. First house to 300 takes the House Cup!'),
    o('Attention, first-years! Your very first field trip leaves NOW. The airship is at the south dock.'),
    o('The Jade Ruins have been quiet for a hundred years. I\'m sure it will be perfectly safe.'),
  ],
  ruinsArrive: [
    { who: 'Captain Bellamy', text: 'Jade Ruins! Everybody off. I\'ll wait right here with the engine running. Just in case.', color: '#ffb07a' },
    h('Stay together. The stone guardians at the gate wake up when they sense magic.'),
    h('...and there is a LOT of magic here now. More than there should be. Strange.'),
  ],
  guardiansDone: [
    h('Well fought! The temple door is sealed by three rune pillars. Light all three and it should open.'),
  ],
  runesDone: [
    h('The door is open! But listen... something big is breathing in there.'),
    w('And look up there! A wild griffin, all tangled in vines. The poor thing is scared. Calm it down, gently!'),
  ],
  griffinDone: [
    w('It trusts you! A Skyclaw Griffin! It will fly back to the stables. Anyone can choose it now.'),
    h('Now, the temple. Be brave. Be careful.'),
  ],
  colossusIntro: [
    n('The ground shakes. A giant of jade and stone pulls itself out of the temple wall.'),
    h('The Jade Colossus! It should be asleep! Something woke it up on purpose!'),
  ],
  colossusDone: [
    n('The Colossus crumbles. Behind it, burned into the temple wall, is a purple mark shaped like a broken star.'),
    h('No... that is Vesper\'s mark.'),
    { who: 'Student', text: 'Who\'s Vesper?', color: '#e0e0e0' },
    h('She was a student here. The best one we ever had. She was... expelled. Last year.'),
    n('Next to the mark, someone scratched a message: "THEY KNOW WHAT REALLY HAPPENED."'),
    h('We should go back. Quickly. The airship is waiting.'),
  ],
  tourneyIntro: [
    o('Welcome back, heroes! And you are just in time for the GRAND TOURNEY!'),
    o('One obstacle course. Spinning hammers, bounce pads, falling floors. And at the end... the golden trophy!'),
    { who: 'Coach Zephyra', text: 'First one to grab the trophy wins! Tip: Racers are FAST. Just saying.', color: ZEPH },
  ],
  raceStart: [
    { who: 'Coach Zephyra', text: 'On your marks... get set...', color: ZEPH },
  ],
  vesperArrives: [
    n('As the trophy rises into the air, the sky goes dark. Purple fire rains down on the courtyard.'),
    v('Congratulations, champions. Enjoy your shiny little trophy.'),
    v('I won one too, once. Then they took everything away from me.'),
    o('Vesper! You are not welcome here!'),
    v('I never was, Headmaster. Not after the Ember Hall. Shadows, take the Heartstone!'),
    o('Students! Protect the Heartstone! If it breaks, the academy will fall out of the sky!'),
  ],
  vesperFight: [
    v('Enough. If you want something done right, you do it yourself.'),
  ],
  vesperEnd: [
    n('Vesper drops to one knee. Her shadows fade away.'),
    v('You\'re good. Better than I was, maybe.'),
    v('Do you know why they threw me out? A spell went wrong in the Ember Hall, and someone got hurt.'),
    v('It wasn\'t my spell. I said it was, to protect my best friend. My friend never said a word. Not one.'),
    v('I don\'t want to destroy the academy. I just want someone to finally tell the truth.'),
    v('Ask your precious Professor Hale what happened. Ask them.'),
    n('Vesper vanishes in a swirl of purple smoke.'),
    h('...'),
    o('Professor Hale? Is it true?'),
    h('I... I was so scared. I was going to tell everyone. And then it was too late.'),
    h('I\'m sorry. I am so, so sorry.'),
    n('END OF YEAR ONE. Vesper is still out there, alone. Maybe next year, someone will find her and bring her home.'),
    n('Thanks for playing! Keep exploring: field trips, the Tourney, all 8 classes, your beast and the library quiz.'),
  ],
  yearTwo: [
    h('You came. Good. I have to say this out loud before I get scared again.'),
    h('The spell in the Ember Hall was mine. Vesper took the blame so I could stay. I let her.'),
    h('The fire never went out. It is still burning down there, under the school. That is why the Headmaster locked the stairs.'),
    h('And last night I saw a purple light in the windows. Vesper is down there, trying to put it out alone.'),
    o('Then we stop hiding it. The stairs are open. Go in as a team, and use every class you know.'),
    h('Remember: when one class marks an enemy, a DIFFERENT class can set the mark off with a skill. Nobody wins down there alone.'),
  ],
  freeHale: [h('Any sign of her? Keep going down. I will be right here. I am not running away this time.')],
  haleHome: [h('Vesper and I had tea. We talked for four hours. It was awful, and then it was wonderful.')],
  vesperHome: [
    v('They gave me my old room back. It still has my drawings on the wall.'),
    v('Want to go back down there? The fire is small now, but things keep crawling out of it. I miss the exercise.'),
  ],
  memory4: [
    n('The memory shows two students, sneaking down the stairs at night with one candle.'),
    { who: 'Young Hale', text: 'Just one spell. If it works, we both pass the exam. Nobody will know.', color: HALE },
    { who: 'Young Vesper', text: 'It is too big for us. Hale, wait... Hale!', color: VESPER },
    n('The memory goes white. When it clears, only one of them is still standing in the smoke.'),
  ],
  memory9: [
    n('The memory shows a door, with two teachers and two students in front of it.'),
    { who: 'Headmaster Orrin', text: 'Whose spell was this? Tell me the truth, and we will fix it together.', color: ORRIN },
    n('Young Hale is shaking too hard to talk.'),
    { who: 'Young Vesper', text: 'Mine. It was mine.', color: VESPER },
    n('Behind Vesper\'s back, two hands were holding on tight. Then one of them let go.'),
  ],
  wardenIntro: [
    n('A suit of armor as big as a house stands up from the coals.'),
    { who: 'The Cinder Warden', text: 'NO STUDENTS PAST THIS POINT.', color: '#ff9a4a' },
  ],
  wardenDone: [
    n('The Warden falls apart. Inside the armor there was nobody at all. Just an old order that nobody ever took back.'),
    n('Purple footprints lead down the next stairs. They are still warm.'),
  ],
  flameIntro: [
    n('At the very bottom, the spell is still burning. And in front of it, someone is holding it back with a broken staff.'),
    v('You? Go home! I can hold it. I have held it for a year!'),
    n('The staff cracks.'),
    v('...All right. Maybe I can\'t. Stand next to me?'),
  ],
  flameDone: [
    n('The First Flame shrinks to the size of a candle. Vesper cups it in both hands and blows it out.'),
    v('It\'s quiet. I forgot what quiet sounds like.'),
    n('Footsteps on the stairs. Professor Hale has run down all ten floors.'),
    h('It was my spell. I told Orrin. I told everyone. I am so sorry, Vesper. I should have held on.'),
    v('Yes. You should have.'),
    v('...You came down here, though. You hate stairs.'),
    n('END OF YEAR TWO. Vesper came home. It will take a while to be friends again, but there is time now.'),
  ],
  halePre: [h('Oh! Hello. Sorry, I was miles away. Welcome to the academy. Be careful out there, all right?')],
  freeOrrin: [
    o('The academy is still floating, thanks to you! The airship can take you back to the Jade Ruins any time, and the arena is always open.'),
  ],
  wrenPet: [w('Give your beast a pat now and then. Look at it wiggle!')],
  library: [
    { who: 'Librarian Quill', text: 'Shhh! Welcome to the library. Answer my questions about the academy and I\'ll give you some XP for studying.', color: '#a8c8ff' },
  ],
  wardrobe: [n('Your dorm wardrobe. Pick a robe color. Everyone at school will see it.')],
};

/** Library study questions (Peace mode). Answers stay true to the story. */
export const QUIZ: { q: string; a: string[]; right: number }[] = [
  { q: 'How many towers does the academy have?', a: ['6', '8', '12'], right: 1 },
  { q: 'Which class can build turrets?', a: ['Builder', 'Bard', 'Racer'], right: 0 },
  { q: 'Who keeps the beasts at the stables?', a: ['Professor Hale', 'Coach Zephyra', 'Ms. Wren'], right: 2 },
  { q: 'What does the Bard\'s special do?', a: ['Throws a bomb', 'Heals friends', 'Calls a griffin'], right: 1 },
  { q: 'What must you protect from Vesper\'s shadows?', a: ['The Heartstone', 'The trophy', 'The airship'], right: 0 },
  { q: 'Where did the spell go wrong?', a: ['The Jade Ruins', 'The Ember Hall', 'The stables'], right: 1 },
  { q: 'What wild beast lives in the Jade Ruins?', a: ['A dragon', 'A griffin', 'A turtle'], right: 1 },
  { q: 'Which class is the fastest?', a: ['Knight', 'Builder', 'Racer'], right: 2 },
  { q: 'Who is the headmaster?', a: ['Orrin', 'Pim', 'Brannoc'], right: 0 },
  { q: 'Which class shoots arrows?', a: ['Ranger', 'Spellcaster', 'Inventor'], right: 0 },
  { q: 'What is Vesper\'s mark shaped like?', a: ['A crown', 'A broken star', 'A moon'], right: 1 },
  { q: 'What sets off a combo mark?', a: ['A skill from a different class', 'Jumping', 'Waiting'], right: 0 },
  { q: 'What does an Inventor\'s Magnetic mark do?', a: ['Heals you', 'Pulls enemies in', 'Makes gold'], right: 1 },
  { q: 'How do you get through an Iron Husk\'s armor?', a: ['Ask nicely', 'Run away', 'Set off a combo'], right: 2 },
  { q: 'What does the Spellcaster\'s special do?', a: ['Fire Nova', 'Arrow Rain', 'Shield Bash'], right: 0 },
];

export const NPC_LINES: Record<string, Line[]> = {
  pim: [{ who: 'Dr. Pim', text: 'Did you know the whole academy floats on ONE crystal? The Heartstone! Don\'t sneeze on it.', color: PIM }],
  bellamy: [{ who: 'Captain Bellamy', text: 'Need a lift? Step aboard and press E, and we\'ll be off.', color: '#ffb07a' }],
  zephyra: [{ who: 'Coach Zephyra', text: 'The arena gate is right behind me! Race any time. Racers go zoom!', color: ZEPH }],
};

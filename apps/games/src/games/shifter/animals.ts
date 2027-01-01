// Every animal the wand can turn you into: how it moves, its two abilities, the little quest that earns the second
// one, and how it looks. No DOM in here, so the rules can run headless.

export type Kind = 'dash' | 'speed' | 'leap' | 'burst' | 'shield' | 'hide' | 'heal' | 'shoot' | 'sonar' | 'dig' | 'copy';

export interface Ability {
  name: string;
  icon: string;
  /** What it does, in one short line. */
  note: string;
  kind: Kind;
  /** Seconds before it can be used again. */
  cd: number;
  /** Speed (dash, shoot, leap up). */
  v?: number;
  /** Leap forward speed. */
  vx?: number;
  /** How long it lasts, seconds. */
  t?: number;
  /** Damage. */
  hit?: number;
  /** Seconds it stuns for. */
  stun?: number;
  /** Radius in pixels. */
  r?: number;
  /** How many shots, hearts, or times faster. */
  n?: number;
  /** Breaks cracked rock. */
  smash?: boolean;
  homing?: boolean;
  color?: string;
}

export type QuestEvent = 'use' | 'escape' | 'ko' | 'eat' | 'high' | 'deep' | 'dig' | 'smash' | 'run' | 'swim' | 'fly' | 'climb' | 'friend' | 'dodge';
export interface Quest { ev: QuestEvent; n: number; text: string }
export type Group = 'land' | 'tiny' | 'sky' | 'water';

export interface QuadArt {
  t: 'quad'; c: string; b: string; L: number; H: number; leg: number; lw: number; neck: number; head: number; snout: number;
  ear: 'point' | 'round' | 'long' | 'flop' | 'big' | 'small'; tail: 'long' | 'bushy' | 'tuft' | 'puff' | 'short' | 'thick' | 'up';
  pat?: 'spots' | 'stripes' | 'patch' | 'skunk' | 'giraffe'; x?: string[]; c2?: string;
}
export interface BirdArt { t: 'bird'; c: string; b: string; s: number; beak: string; bill: 'hook' | 'flat' | 'needle' | 'small'; head?: string; x?: string[] }
export interface FishArt { t: 'fish'; c: string; b: string; L: number; H: number; x?: string[]; c2?: string }
export interface OtherArt { t: 'frog' | 'spider' | 'bee' | 'bat' | 'octopus' | 'snake' | 'eel' | 'puffer' | 'kangaroo' | 'monkey' | 'penguin' | 'croc' | 'turtle' | 'dragon'; c: string; b: string; s: number }
export type Art = QuadArt | BirdArt | FishArt | OtherArt;

export interface Animal {
  id: string; name: string; icon: string; group: Group;
  w: number; h: number; hp: number;
  run: number; jump: number; swim: number;
  /** Seconds it can hold its breath under water (0: breathes there). */
  breath: number;
  /** Seconds it lasts out of water (0: fine on land). */
  dry: number;
  fly?: number; climb?: boolean; dig?: boolean; smash?: boolean; eyes?: boolean;
  /** Strong enough to fly through the storm. */
  storm?: boolean;
  about: string;
  a: [Ability, Ability];
  quest: Quest;
  /** Who hunts it, by where it is. */
  foe: { land?: string; water?: string; air?: string };
  art: Art;
  secret?: boolean;
}

const dash = (name: string, icon: string, note: string, v: number, t: number, cd: number, x: Partial<Ability> = {}): Ability => ({ name, icon, note, kind: 'dash', v, t, cd, ...x });
const burst = (name: string, icon: string, note: string, r: number, hit: number, stun: number, cd: number, x: Partial<Ability> = {}): Ability => ({ name, icon, note, kind: 'burst', r, hit, stun, cd, ...x });
const shoot = (name: string, icon: string, note: string, n: number, hit: number, cd: number, color: string, x: Partial<Ability> = {}): Ability => ({ name, icon, note, kind: 'shoot', n, hit, cd, color, v: 520, ...x });
const shield = (name: string, icon: string, note: string, t: number, cd: number, hit = 0): Ability => ({ name, icon, note, kind: 'shield', t, cd, hit });
const leap = (name: string, icon: string, note: string, v: number, vx: number, cd: number, hit = 0): Ability => ({ name, icon, note, kind: 'leap', v, vx, cd, hit });
const speed = (name: string, icon: string, note: string, n: number, t: number, cd: number): Ability => ({ name, icon, note, kind: 'speed', n, t, cd });
const hide = (name: string, icon: string, note: string, t: number, cd: number): Ability => ({ name, icon, note, kind: 'hide', t, cd });
const heal = (name: string, icon: string, note: string, n: number, cd: number): Ability => ({ name, icon, note, kind: 'heal', n, cd });
const sonar = (name: string, icon: string, note: string, t: number, cd: number): Ability => ({ name, icon, note, kind: 'sonar', t, cd });
const q = (ev: QuestEvent, n: number, text: string): Quest => ({ ev, n, text });
const quad = (o: Omit<QuadArt, 't'>): QuadArt => ({ t: 'quad', ...o });
const bird = (o: Omit<BirdArt, 't'>): BirdArt => ({ t: 'bird', ...o });
const fish = (o: Omit<FishArt, 't'>): FishArt => ({ t: 'fish', ...o });

const LAND = { jump: 560, swim: 95, breath: 9, dry: 0 };
const SMALL_FOE = { land: 'wolf', water: 'shark', air: 'eagle' };
const MID_FOE = { land: 'lion', water: 'shark', air: 'eagle' };
const TINY_FOE = { land: 'fox', water: 'shark', air: 'owl' };
const SEA_FOE = { water: 'shark', land: 'wolf', air: 'eagle' };

export const HUMAN: Animal = {
  id: 'human', name: 'You', icon: '🧙', group: 'land', w: 22, h: 50, hp: 5, run: 190, ...LAND,
  about: 'Just you and your magic wand.',
  a: [
    shoot('Wand Zap', '✨', 'Zap a hunter with sparkles.', 1, 1, 0.55, '#ffe66a', { stun: 0.5, homing: true }),
    { name: 'Copy Animal', icon: '🪄', note: 'Turn into the animal next to you.', kind: 'copy', cd: 0.5 },
  ],
  quest: q('friend', 1, ''), foe: { land: 'wolf', water: 'shark' }, art: { t: 'frog', c: '#fff', b: '#fff', s: 1 },
};

export const ANIMALS: Animal[] = [
  // ---------- land ----------
  { id: 'cat', name: 'Cat', icon: '🐱', group: 'land', w: 34, h: 28, hp: 4, run: 235, ...LAND, jump: 640, climb: true, eyes: true, about: 'Climbs walls and sees in the dark.',
    a: [leap('Pounce', '🐾', 'Jump far and land on hunters.', 480, 480, 2.2, 1), heal('Cat Nap', '💤', 'A quick nap heals 2 hearts.', 2, 14)],
    quest: q('climb', 25, 'Climb 25 blocks of wall'), foe: { ...SMALL_FOE },
    art: quad({ c: '#f0943a', b: '#ffe2bd', L: 32, H: 14, leg: 11, lw: 5, neck: 4, head: 10, snout: 4, ear: 'point', tail: 'long', pat: 'stripes', c2: '#c4661a' }) },
  { id: 'dog', name: 'Dog', icon: '🐶', group: 'land', w: 40, h: 34, hp: 5, run: 245, ...LAND, about: 'Best friend, best nose.',
    a: [sonar('Super Sniff', '👃', 'Sniff out hidden gems and snacks.', 8, 7), burst('Big Bark', '📣', 'WOOF! Scares hunters back.', 190, 1, 1.6, 5)],
    quest: q('eat', 6, 'Eat 6 snacks'), foe: { ...SMALL_FOE },
    art: quad({ c: '#c98a4a', b: '#fff0d8', L: 36, H: 17, leg: 14, lw: 6, neck: 6, head: 11, snout: 8, ear: 'flop', tail: 'up', pat: 'patch', c2: '#7a4a22' }) },
  { id: 'rabbit', name: 'Rabbit', icon: '🐰', group: 'land', w: 28, h: 26, hp: 3, run: 255, ...LAND, jump: 700, about: 'Hops high and digs burrows.',
    a: [leap('Mega Hop', '🐇', 'One giant hop.', 960, 200, 2.5), { name: 'Burrow', icon: '🕳️', note: 'Dig through dirt for 6 seconds.', kind: 'dig', t: 6, cd: 9 }],
    quest: q('escape', 1, 'Get away from a hunter'), foe: { land: 'fox', water: 'shark', air: 'eagle' },
    art: quad({ c: '#e9e2dc', b: '#ffffff', L: 24, H: 17, leg: 7, lw: 6, neck: 3, head: 9, snout: 3, ear: 'long', tail: 'puff' }) },
  { id: 'fox', name: 'Fox', icon: '🦊', group: 'land', w: 38, h: 30, hp: 4, run: 275, ...LAND, jump: 600, eyes: true, about: 'Quick, quiet and clever.',
    a: [dash('Fox Dash', '💨', 'Zip past a hunter.', 640, 0.28, 1.8), hide('Sneaky Tail', '🍂', 'Hide in leaves so hunters lose you.', 5, 11)],
    quest: q('run', 150, 'Run 150 blocks'), foe: { ...SMALL_FOE },
    art: quad({ c: '#e8682a', b: '#fff4e6', L: 34, H: 14, leg: 13, lw: 5, neck: 5, head: 10, snout: 8, ear: 'point', tail: 'bushy', x: ['socks'] }) },
  { id: 'wolf', name: 'Wolf', icon: '🐺', group: 'land', w: 48, h: 40, hp: 6, run: 270, ...LAND, eyes: true, about: 'The leader of the pack.',
    a: [shoot('Call the Pack', '🐺', 'Howl! Three ghost wolves chase hunters.', 3, 1, 5, '#a8d4ff', { homing: true, stun: 0.4 }), burst('Moon Howl', '🌕', 'Everyone freezes to listen.', 320, 0, 3, 10)],
    quest: q('ko', 1, 'Beat a hunter'), foe: { ...MID_FOE },
    art: quad({ c: '#7c8798', b: '#d8dee8', L: 42, H: 19, leg: 17, lw: 6, neck: 8, head: 12, snout: 10, ear: 'point', tail: 'bushy' }) },
  { id: 'horse', name: 'Horse', icon: '🐴', group: 'land', w: 62, h: 60, hp: 6, run: 320, ...LAND, jump: 650, about: 'Runs all day long.',
    a: [speed('Gallop', '🏇', 'Run much faster for 4 seconds.', 1.7, 4, 7), burst('Back Kick', '🦵', 'Kick hunters far away.', 110, 2, 1, 2.6)],
    quest: q('run', 250, 'Run 250 blocks'), foe: { ...MID_FOE },
    art: quad({ c: '#9a5c30', b: '#b87a48', L: 54, H: 24, leg: 30, lw: 7, neck: 26, head: 12, snout: 15, ear: 'small', tail: 'long', x: ['mane', 'socks'], c2: '#3a2012' }) },
  { id: 'cheetah', name: 'Cheetah', icon: '🐆', group: 'land', w: 54, h: 40, hp: 4, run: 350, ...LAND, about: 'The fastest feet on land.',
    a: [speed('Turbo Sprint', '⚡', 'Nothing on land can catch you.', 2, 3, 6), dash('Swipe Dash', '🐾', 'Dash right through a hunter.', 800, 0.25, 2.4, { hit: 2 })],
    quest: q('escape', 1, 'Outrun a hunter'), foe: { ...MID_FOE },
    art: quad({ c: '#f2bd52', b: '#fff2cf', L: 50, H: 16, leg: 20, lw: 5, neck: 8, head: 10, snout: 5, ear: 'round', tail: 'long', pat: 'spots', c2: '#4a3010' }) },
  { id: 'lion', name: 'Lion', icon: '🦁', group: 'land', w: 62, h: 48, hp: 7, run: 265, ...LAND, eyes: true, about: 'King of the savanna.',
    a: [burst('Mighty Roar', '🦁', 'Hunters freeze with fright.', 260, 1, 2.4, 5), leap('King’s Leap', '👑', 'Crash down on a hunter.', 560, 520, 3.5, 3)],
    quest: q('ko', 2, 'Beat 2 hunters'), foe: { land: 'rhino', water: 'shark', air: 'eagle' },
    art: quad({ c: '#dca048', b: '#f6dca8', L: 52, H: 22, leg: 19, lw: 8, neck: 7, head: 13, snout: 8, ear: 'round', tail: 'tuft', x: ['bigmane'], c2: '#8a4a18' }) },
  { id: 'bear', name: 'Bear', icon: '🐻', group: 'land', w: 66, h: 52, hp: 9, run: 205, ...LAND, swim: 140, smash: true, about: 'Strong enough to break cracked rock.',
    a: [burst('Bear Slam', '💥', 'Slam the ground and break cracks.', 150, 2, 1.2, 3, { smash: true }), heal('Honey Break', '🍯', 'Yum! Heals 4 hearts.', 4, 16)],
    quest: q('eat', 8, 'Eat 8 snacks'), foe: { ...MID_FOE },
    art: quad({ c: '#7a4c2a', b: '#a87446', L: 54, H: 32, leg: 15, lw: 12, neck: 5, head: 15, snout: 8, ear: 'round', tail: 'short' }) },
  { id: 'elephant', name: 'Elephant', icon: '🐘', group: 'land', w: 92, h: 82, hp: 12, run: 180, ...LAND, jump: 430, breath: 25, smash: true, about: 'Huge. Its trunk is a snorkel.',
    a: [shoot('Trunk Blast', '💦', 'Spray three big splashes.', 3, 1, 2.6, '#6ad0ff', { v: 600 }), burst('Earth Stomp', '🌋', 'BOOM! Shakes everyone nearby.', 260, 3, 2, 7, { smash: true })],
    quest: q('smash', 3, 'Break 3 cracked rocks'), foe: { land: 'lion', water: 'shark', air: 'eagle' },
    art: quad({ c: '#93a0b4', b: '#aab6c8', L: 76, H: 48, leg: 28, lw: 17, neck: 4, head: 23, snout: 0, ear: 'big', tail: 'tuft', x: ['trunk'] }) },
  { id: 'rhino', name: 'Rhino', icon: '🦏', group: 'land', w: 80, h: 58, hp: 11, run: 215, ...LAND, jump: 440, smash: true, about: 'Charges first, thinks later.',
    a: [dash('Horn Charge', '🦏', 'Charge through hunters and cracked rock.', 720, 0.55, 3, { hit: 3, smash: true }), shield('Tough Skin', '🛡️', 'Nothing hurts for 4 seconds.', 4, 11)],
    quest: q('smash', 4, 'Break 4 cracked rocks'), foe: { land: 'lion', water: 'shark', air: 'eagle' },
    art: quad({ c: '#8a8880', b: '#a6a49a', L: 66, H: 36, leg: 18, lw: 13, neck: 5, head: 17, snout: 14, ear: 'small', tail: 'tuft', x: ['horn'] }) },
  { id: 'giraffe', name: 'Giraffe', icon: '🦒', group: 'land', w: 58, h: 118, hp: 7, run: 255, ...LAND, breath: 20, about: 'So tall it eats from treetops.',
    a: [burst('Neck Swing', '🌀', 'Swing that long neck around.', 150, 2, 1, 2.4), speed('Long Legs', '🦵', 'Giant steps for 4 seconds.', 1.6, 4, 8)],
    quest: q('eat', 8, 'Eat 8 snacks'), foe: { ...MID_FOE },
    art: quad({ c: '#f0c468', b: '#fbe6b4', L: 44, H: 24, leg: 46, lw: 7, neck: 56, head: 10, snout: 10, ear: 'small', tail: 'tuft', pat: 'giraffe', x: ['knobs'], c2: '#a8642a' }) },
  { id: 'kangaroo', name: 'Kangaroo', icon: '🦘', group: 'land', w: 36, h: 56, hp: 6, run: 265, ...LAND, jump: 820, about: 'Boing! Boing! Boing!',
    a: [leap('Sky Bounce', '🦘', 'Bounce up over the treetops.', 1080, 260, 2.6), burst('Boxing Combo', '🥊', 'One-two punch!', 100, 3, 0.8, 2.4)],
    quest: q('use', 8, 'Sky Bounce 8 times'), foe: { ...MID_FOE }, art: { t: 'kangaroo', c: '#b8804c', b: '#ecd0a4', s: 1 } },
  { id: 'goat', name: 'Mountain Goat', icon: '🐐', group: 'land', w: 40, h: 40, hp: 5, run: 230, ...LAND, jump: 700, climb: true, about: 'Walks straight up cliffs.',
    a: [dash('Headbutt', '🐐', 'Ram a hunter.', 600, 0.3, 2, { hit: 2, smash: true }), leap('Cliff Hop', '⛰️', 'Hop up a whole cliff.', 920, 240, 2.4)],
    quest: q('climb', 40, 'Climb 40 blocks of wall'), foe: { ...SMALL_FOE },
    art: quad({ c: '#eeeae0', b: '#ffffff', L: 34, H: 20, leg: 16, lw: 6, neck: 9, head: 10, snout: 7, ear: 'flop', tail: 'short', x: ['curl', 'beard'] }) },
  { id: 'monkey', name: 'Monkey', icon: '🐵', group: 'land', w: 28, h: 38, hp: 5, run: 235, ...LAND, jump: 720, climb: true, about: 'Swings, climbs and giggles.',
    a: [shoot('Banana Toss', '🍌', 'Throw two bananas.', 2, 1, 1.6, '#ffe14a', { homing: true }), leap('Vine Swing', '🌿', 'Swing up and away.', 820, 520, 2.4)],
    quest: q('climb', 30, 'Climb 30 blocks of wall'), foe: { land: 'cheetah', water: 'croc', air: 'eagle' }, art: { t: 'monkey', c: '#7a4a2a', b: '#ecc49a', s: 1 } },
  { id: 'skunk', name: 'Skunk', icon: '🦨', group: 'land', w: 34, h: 26, hp: 4, run: 205, ...LAND, about: 'Nobody wants to eat a skunk.',
    a: [burst('Stink Cloud', '🤢', 'PEEE-YEW! Hunters run away dizzy.', 180, 1, 3, 5, { color: '#a8d84a' }), dash('Tail Puff', '💨', 'Zoom away on a puff.', 620, 0.3, 2.4)],
    quest: q('ko', 1, 'Beat a hunter'), foe: { ...SMALL_FOE },
    art: quad({ c: '#2a2a34', b: '#f4f4f8', L: 28, H: 15, leg: 8, lw: 6, neck: 3, head: 9, snout: 5, ear: 'round', tail: 'bushy', pat: 'skunk' }) },
  { id: 'porcupine', name: 'Porcupine', icon: '🦔', group: 'land', w: 34, h: 28, hp: 5, run: 185, ...LAND, about: 'Look, don’t touch!',
    a: [shield('Spike Ball', '🌵', 'Anyone who bites you gets poked.', 3.5, 6, 2), shoot('Quill Burst', '🪡', 'Shoot five quills.', 5, 1, 3.5, '#f0e6d0')],
    quest: q('dodge', 2, 'Block 2 bites with Spike Ball'), foe: { ...SMALL_FOE },
    art: quad({ c: '#6a4e3a', b: '#d8b48a', L: 28, H: 17, leg: 7, lw: 6, neck: 2, head: 9, snout: 7, ear: 'round', tail: 'short', x: ['quills'] }) },
  { id: 'chameleon', name: 'Chameleon', icon: '🦎', group: 'land', w: 32, h: 24, hp: 4, run: 165, ...LAND, climb: true, about: 'Now you see it, now you don’t.',
    a: [hide('Blend In', '🌈', 'Turn invisible. Hunters lose you.', 6, 9), shoot('Tongue Snap', '👅', 'A super long sticky tongue.', 1, 2, 1.6, '#ff7a9a', { v: 900, stun: 1 })],
    quest: q('escape', 1, 'Hide from a hunter'), foe: { ...SMALL_FOE },
    art: quad({ c: '#5ac85a', b: '#c8f0a0', L: 30, H: 14, leg: 8, lw: 4, neck: 2, head: 10, snout: 6, ear: 'small', tail: 'up', x: ['crest', 'dome'] }) },
  // ---------- tiny ----------
  { id: 'mouse', name: 'Mouse', icon: '🐭', group: 'tiny', w: 18, h: 14, hp: 2, run: 210, ...LAND, jump: 470, climb: true, about: 'Fits in the tiniest holes.',
    a: [dash('Scurry', '💨', 'A quick scurry.', 560, 0.25, 1.1), hide('Freeze!', '🤫', 'So still that nobody sees you.', 4, 8)],
    quest: q('escape', 1, 'Get away from a hunter'), foe: { land: 'cat', water: 'shark', air: 'owl' },
    art: quad({ c: '#a8a4b0', b: '#e6e2ea', L: 15, H: 9, leg: 3, lw: 3, neck: 1, head: 6, snout: 4, ear: 'round', tail: 'long', x: ['bigear'] }) },
  { id: 'frog', name: 'Frog', icon: '🐸', group: 'tiny', w: 22, h: 18, hp: 3, run: 150, jump: 680, swim: 200, breath: 0, dry: 0, about: 'Happy in water and on land.',
    a: [leap('Big Leap', '🐸', 'Leap over trouble.', 780, 420, 1.6), shoot('Tongue Flick', '👅', 'Flick your sticky tongue.', 1, 2, 1.2, '#ff8aa8', { v: 850, stun: 0.6 })],
    quest: q('use', 10, 'Big Leap 10 times'), foe: { land: 'snake', water: 'croc', air: 'eagle' }, art: { t: 'frog', c: '#58c04a', b: '#d8f0a0', s: 1 } },
  { id: 'spider', name: 'Spider', icon: '🕷️', group: 'tiny', w: 20, h: 14, hp: 3, run: 180, ...LAND, jump: 480, climb: true, eyes: true, about: 'Walks up any wall.',
    a: [leap('Web Zip', '🕸️', 'Zip up on a web.', 900, 120, 1.8), shoot('Web Trap', '🕸️', 'Wrap a hunter in web.', 1, 1, 3, '#ffffff', { stun: 3.5, homing: true })],
    quest: q('climb', 40, 'Climb 40 blocks of wall'), foe: { ...TINY_FOE }, art: { t: 'spider', c: '#4a3a5a', b: '#c04a6a', s: 1 } },
  { id: 'mole', name: 'Mole', icon: '⛏️', group: 'tiny', w: 24, h: 18, hp: 4, run: 150, ...LAND, jump: 380, climb: true, dig: true, eyes: true, about: 'Digs through dirt just by walking.',
    a: [dash('Drill Dash', '🌀', 'Drill forward, fast.', 420, 0.5, 1.8, { hit: 1 }), burst('Dirt Bomb', '🟤', 'Throw dirt everywhere.', 130, 2, 1.5, 4)],
    quest: q('dig', 40, 'Dig 40 blocks'), foe: { ...TINY_FOE },
    art: quad({ c: '#4a3c44', b: '#7a6470', L: 22, H: 14, leg: 4, lw: 6, neck: 1, head: 8, snout: 7, ear: 'small', tail: 'short', x: ['pinknose', 'claws'] }) },
  { id: 'bee', name: 'Bee', icon: '🐝', group: 'tiny', w: 18, h: 14, hp: 2, run: 90, ...LAND, jump: 300, fly: 220, about: 'Small, buzzy and busy.',
    a: [shoot('Swarm', '🐝', 'Four bee friends chase hunters.', 4, 1, 4, '#ffd23f', { homing: true, v: 380 }), dash('Buzz Dash', '💨', 'Buzz off in a hurry.', 560, 0.3, 1.8)],
    quest: q('eat', 5, 'Eat 5 snacks'), foe: { land: 'frog', water: 'shark', air: 'bat' }, art: { t: 'bee', c: '#ffc82a', b: '#2a1e14', s: 1 } },
  { id: 'snake', name: 'Snake', icon: '🐍', group: 'tiny', w: 28, h: 14, hp: 4, run: 185, ...LAND, jump: 420, swim: 170, climb: true, about: 'Slides into thin tunnels.',
    a: [dash('Strike', '🐍', 'Strike like lightning.', 700, 0.2, 1.5, { hit: 2 }), shoot('Venom Spit', '🟢', 'Three drops of venom.', 3, 1, 2.8, '#8ae04a')],
    quest: q('ko', 1, 'Beat a hunter'), foe: { land: 'fox', water: 'croc', air: 'eagle' }, art: { t: 'snake', c: '#4cae5a', b: '#e6e08a', s: 1 } },
  // ---------- sky ----------
  { id: 'eagle', name: 'Eagle', icon: '🦅', group: 'sky', w: 42, h: 28, hp: 5, run: 110, ...LAND, fly: 330, storm: true, about: 'Strong enough to fly through storms.',
    a: [dash('Sky Dive', '🦅', 'Dive at top speed.', 820, 0.35, 2.2, { hit: 2 }), shoot('Feather Storm', '🪶', 'Five sharp feathers.', 5, 1, 3.5, '#f4e8d0')],
    quest: q('high', 1, 'Fly above the storm clouds'), foe: { air: 'eagle', land: 'wolf', water: 'shark' },
    art: bird({ c: '#6a4426', b: '#8a5e38', s: 1.25, beak: '#ffb820', bill: 'hook', head: '#ffffff' }) },
  { id: 'owl', name: 'Owl', icon: '🦉', group: 'sky', w: 32, h: 30, hp: 5, run: 90, ...LAND, fly: 250, eyes: true, about: 'Flies without a sound and sees at night.',
    a: [hide('Silent Wings', '🌙', 'No sound, no trouble.', 5, 9), burst('Big Hoot', '📢', 'HOOOO! Spooks everyone.', 200, 1, 2, 5)],
    quest: q('fly', 200, 'Fly 200 blocks'), foe: { air: 'eagle', land: 'fox', water: 'shark' },
    art: bird({ c: '#9a7a56', b: '#ecd8b4', s: 1.05, beak: '#e8a83a', bill: 'small', x: ['bigeyes', 'tufts'] }) },
  { id: 'bat', name: 'Bat', icon: '🦇', group: 'sky', w: 26, h: 18, hp: 3, run: 70, ...LAND, fly: 270, about: 'Sees with its ears.',
    a: [sonar('Echo Sonar', '📡', 'Light up caves and find hidden things.', 9, 5), burst('Screech', '🔊', 'A squeak that makes hunters dizzy.', 190, 1, 2, 5)],
    quest: q('use', 4, 'Use Echo Sonar 4 times'), foe: { air: 'owl', land: 'snake', water: 'shark' }, art: { t: 'bat', c: '#5a4668', b: '#8a6a98', s: 1 } },
  { id: 'hummingbird', name: 'Hummingbird', icon: '🌺', group: 'sky', w: 18, h: 16, hp: 2, run: 60, ...LAND, fly: 300, about: 'Tiny, and stops on a dime.',
    a: [dash('Zip', '💫', 'Zip! You’re over there now.', 1000, 0.16, 0.9), heal('Nectar Sip', '🌺', 'Sweet! Heals 2 hearts.', 2, 10)],
    quest: q('eat', 6, 'Eat 6 snacks'), foe: { air: 'eagle', land: 'cat', water: 'shark' },
    art: bird({ c: '#1fb88a', b: '#eafff4', s: 0.62, beak: '#2a2a34', bill: 'needle', x: ['throat'] }) },
  { id: 'duck', name: 'Duck', icon: '🦆', group: 'sky', w: 30, h: 26, hp: 4, run: 120, ...LAND, jump: 480, swim: 190, breath: 20, fly: 230, about: 'Flies, swims and walks. Quack!',
    a: [burst('Quack Attack', '🦆', 'QUACK! QUACK! QUACK!', 170, 1, 1.5, 3.5), dash('Splash Dash', '💦', 'Skim away over the water.', 620, 0.35, 2)],
    quest: q('swim', 60, 'Swim 60 blocks'), foe: { air: 'eagle', land: 'fox', water: 'croc' },
    art: bird({ c: '#8a7a6a', b: '#e8dccb', s: 0.95, beak: '#ffa820', bill: 'flat', head: '#1f8a56', x: ['ring'] }) },
  // ---------- water ----------
  { id: 'fish', name: 'Fish', icon: '🐠', group: 'water', w: 28, h: 18, hp: 3, run: 60, jump: 330, swim: 240, breath: 0, dry: 9, about: 'Small and quick. Watch out for sharks!',
    a: [speed('Swim Fast', '💨', 'Swim super fast for 3 seconds.', 2.3, 3, 5), shield('Bubble Shield', '🫧', 'A bubble that bites can’t pop.', 4, 9)],
    quest: q('escape', 1, 'Get away from a shark with Swim Fast'), foe: { ...SEA_FOE },
    art: fish({ c: '#ff7a2a', b: '#ffb070', L: 28, H: 17, x: ['bands'] }) },
  { id: 'shark', name: 'Shark', icon: '🦈', group: 'water', w: 78, h: 34, hp: 8, run: 50, jump: 300, swim: 285, breath: 0, dry: 10, about: 'Now you’re the scary one.',
    a: [dash('Chomp Rush', '🦈', 'Rush in with a giant chomp.', 700, 0.35, 2, { hit: 3 }), sonar('Super Smell', '👃', 'Smell snacks and gems far away.', 8, 8)],
    quest: q('ko', 2, 'Beat 2 hunters'), foe: { water: 'orca', land: 'wolf' },
    art: fish({ c: '#7a90a8', b: '#eef4fa', L: 80, H: 30, x: ['fin', 'teeth', 'gills'] }) },
  { id: 'dolphin', name: 'Dolphin', icon: '🐬', group: 'water', w: 64, h: 28, hp: 6, run: 50, jump: 380, swim: 310, breath: 0, dry: 12, about: 'Leaps right out of the sea.',
    a: [dash('Rocket Leap', '🐬', 'Shoot up out of the water.', 900, 0.32, 1.8, { hit: 1 }), sonar('Click Sonar', '📡', 'Clicks that find hidden things.', 9, 6)],
    quest: q('use', 6, 'Rocket Leap 6 times'), foe: { ...SEA_FOE },
    art: fish({ c: '#5aa0d0', b: '#e4f4ff', L: 64, H: 24, x: ['fin', 'nose'] }) },
  { id: 'whale', name: 'Whale', icon: '🐳', group: 'water', w: 150, h: 66, hp: 14, run: 40, jump: 220, swim: 210, breath: 0, dry: 14, smash: true, about: 'The biggest animal of them all.',
    a: [dash('Tail Ram', '🐋', 'Ram cracked ice and rock to bits.', 560, 0.5, 3, { hit: 3, smash: true }), burst('Whale Song', '🎶', 'A song so big that hunters stop.', 420, 2, 3, 8)],
    quest: q('smash', 2, 'Break 2 cracked blocks'), foe: { water: 'squid', land: 'wolf' },
    art: fish({ c: '#3a6ea8', b: '#dcecf8', L: 150, H: 66, x: ['whale'] }) },
  { id: 'orca', name: 'Orca', icon: '🐋', group: 'water', w: 96, h: 44, hp: 10, run: 45, jump: 300, swim: 290, breath: 0, dry: 12, about: 'Even sharks swim away from orcas.',
    a: [dash('Black Flash', '🖤', 'A lightning-fast strike.', 760, 0.35, 2.2, { hit: 3 }), burst('Tail Slap', '🌊', 'Slap up a huge wave.', 260, 2, 1.6, 5)],
    quest: q('ko', 2, 'Beat 2 hunters'), foe: { water: 'squid', land: 'wolf' },
    art: fish({ c: '#1e2430', b: '#ffffff', L: 96, H: 42, x: ['fin', 'orca'] }) },
  { id: 'octopus', name: 'Octopus', icon: '🐙', group: 'water', w: 28, h: 28, hp: 5, run: 90, jump: 340, swim: 190, breath: 0, dry: 20, climb: true, about: 'No bones! Squeezes through small gaps.',
    a: [hide('Ink Cloud', '🖤', 'Poof! They can’t see you.', 5, 7), burst('Arm Whirl', '🐙', 'Eight arms, all at once.', 130, 2, 1.4, 3)],
    quest: q('escape', 1, 'Vanish from a hunter'), foe: { ...SEA_FOE }, art: { t: 'octopus', c: '#e0607a', b: '#ffb8c4', s: 1 } },
  { id: 'squid', name: 'Giant Squid', icon: '🦑', group: 'water', w: 88, h: 60, hp: 10, run: 40, jump: 240, swim: 230, breath: 0, dry: 10, eyes: true, about: 'A legend from the deep dark sea.',
    a: [dash('Jet Blast', '🚀', 'Jet away backwards. Or forwards!', 780, 0.35, 2), shoot('Ink Shots', '🖤', 'Three balls of ink.', 3, 2, 3, '#4a2a6a', { stun: 0.8 })],
    quest: q('deep', 1, 'Touch the bottom of the trench'), foe: { water: 'orca', land: 'wolf' }, art: { t: 'octopus', c: '#a83a5a', b: '#f0a0b0', s: 2.3 } },
  { id: 'puffer', name: 'Pufferfish', icon: '🐡', group: 'water', w: 26, h: 22, hp: 4, run: 50, jump: 280, swim: 185, breath: 0, dry: 9, about: 'Swallows water to look scary.',
    a: [shield('Puff Up', '🐡', 'Spikes out! Biters get poked.', 4, 5, 2), burst('Spike Pop', '💥', 'POP! Spikes in every direction.', 160, 2, 1, 4)],
    quest: q('dodge', 2, 'Block 2 bites with Puff Up'), foe: { ...SEA_FOE }, art: { t: 'puffer', c: '#f0c840', b: '#fff8dc', s: 1 } },
  { id: 'eel', name: 'Electric Eel', icon: '⚡', group: 'water', w: 40, h: 16, hp: 5, run: 80, jump: 260, swim: 215, breath: 0, dry: 14, eyes: true, about: 'Zzzzap! Glows in the dark.',
    a: [burst('Zap Shock', '⚡', 'Shock everyone around you.', 170, 2, 1.8, 3, { color: '#fff04a' }), shoot('Lightning Bolt', '🌩️', 'Bolts that find hunters.', 2, 2, 3.5, '#aef4ff', { homing: true, stun: 1 })],
    quest: q('ko', 1, 'Beat a hunter'), foe: { ...SEA_FOE }, art: { t: 'eel', c: '#3a5a8a', b: '#ffe14a', s: 1 } },
  { id: 'swordfish', name: 'Swordfish', icon: '🗡️', group: 'water', w: 64, h: 24, hp: 5, run: 50, jump: 300, swim: 335, breath: 0, dry: 9, about: 'The fastest fish in the sea.',
    a: [dash('Sword Lunge', '🗡️', 'Lunge with your pointy nose.', 860, 0.26, 1.5, { hit: 2 }), speed('Jet Stream', '🌊', 'Ride a fast stream for 4 seconds.', 1.8, 4, 8)],
    quest: q('swim', 200, 'Swim 200 blocks'), foe: { ...SEA_FOE },
    art: fish({ c: '#2f5a9a', b: '#d8e6f4', L: 58, H: 20, x: ['sword', 'fin'] }) },
  { id: 'penguin', name: 'Penguin', icon: '🐧', group: 'water', w: 24, h: 34, hp: 5, run: 130, jump: 470, swim: 290, breath: 0, dry: 0, about: 'Waddles on land, zooms in water.',
    a: [dash('Belly Slide', '🐧', 'Wheee! Slide on your tummy.', 620, 0.5, 1.8, { hit: 1 }), shoot('Snowballs', '❄️', 'Throw three snowballs.', 3, 1, 2.4, '#ffffff', { stun: 0.8 })],
    quest: q('swim', 100, 'Swim 100 blocks'), foe: { water: 'orca', land: 'wolf', air: 'eagle' }, art: { t: 'penguin', c: '#26304a', b: '#ffffff', s: 1 } },
  { id: 'croc', name: 'Crocodile', icon: '🐊', group: 'water', w: 82, h: 28, hp: 9, run: 170, jump: 380, swim: 235, breath: 0, dry: 0, about: 'Waits… waits… SNAP!',
    a: [dash('Snap Lunge', '🐊', 'The strongest bite there is.', 640, 0.3, 2, { hit: 4 }), hide('Log Trick', '🪵', 'Just a floating log. Nothing to see.', 6, 10)],
    quest: q('ko', 2, 'Beat 2 hunters'), foe: { water: 'shark', land: 'lion' }, art: { t: 'croc', c: '#5a8a4a', b: '#d8dca0', s: 1 } },
  { id: 'turtle', name: 'Sea Turtle', icon: '🐢', group: 'water', w: 46, h: 28, hp: 7, run: 80, jump: 300, swim: 185, breath: 0, dry: 0, about: 'Slow, calm and very hard to bite.',
    a: [shield('Shell Hide', '🐢', 'Tuck in. Nothing gets through.', 5, 7), dash('Shell Spin', '🌀', 'Spin like a bowling ball.', 560, 0.7, 3, { hit: 2 })],
    quest: q('dodge', 2, 'Block 2 bites with Shell Hide'), foe: { ...SEA_FOE }, art: { t: 'turtle', c: '#5aa05a', b: '#e0d8a0', s: 1 } },
  { id: 'dragon', name: 'Dragon', icon: '🐉', group: 'sky', w: 80, h: 58, hp: 15, run: 230, jump: 600, swim: 220, breath: 0, dry: 0, fly: 380, storm: true, smash: true, eyes: true, secret: true, about: 'The secret shape. You beat Mixo to get it!',
    a: [shoot('Fire Breath', '🔥', 'Breathe five fireballs.', 5, 2, 1.6, '#ff8a2a', { v: 620, smash: true }), burst('Thunder Wings', '🌩️', 'One flap shakes the sky.', 340, 4, 2, 5, { smash: true })],
    quest: q('ko', 3, 'Beat 3 hunters'), foe: { land: 'lion', water: 'orca', air: 'eagle' }, art: { t: 'dragon', c: '#7a4ae0', b: '#ffd27a', s: 1 } },
];

const byId = new Map<string, Animal>([[HUMAN.id, HUMAN], ...ANIMALS.map((a) => [a.id, a] as const)]);
export const animal = (id: string): Animal => byId.get(id) ?? HUMAN;

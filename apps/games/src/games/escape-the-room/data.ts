// Escape the Room: the six levels, the story and the numbers. From Tim's handwritten page (original story,
// characters, rooms and art). No DOM here, so the rules (sim.ts) and the level check (scripts) can use it headless.

export const T = 40; // one tile, in pixels
export const MAX_PLAYERS = 6;
export const STEP = 1 / 60;
export const SPEED = 165, SHIELD_SPEED = 95, RADIUS = 13;
export const MAX_HP = 5;
export const TK_MAX = 100, TK_COST = 22, TK_REGEN = 24, TK_HOLD_DRAIN = 6, TK_RANGE = 8 * T;
export const FUSE = 4, BOOM_R = 78;
export const BOLT_SPEED = 620, BOLT_DMG = 2;

/** The villain. Tim's page calls him the protagonist; he is the one trying to stop you. */
export const VILLAIN = 'Doctor Silas Crowe';

export type Item = 'key-red' | 'key-blue' | 'key-gold' | 'screwdriver' | 'paper' | 'extinguisher' | 'crossbow' | 'bolts' | 'shield' | 'grenade' | 'heart';
export const ITEM_INFO: Record<Item, { icon: string; name: string }> = {
  'key-red': { icon: '🔑', name: 'Red key' },
  'key-blue': { icon: '🗝️', name: 'Blue key' },
  'key-gold': { icon: '🔑', name: 'Gold key' },
  screwdriver: { icon: '🪛', name: 'Screwdriver' },
  paper: { icon: '📜', name: 'Blank paper' },
  extinguisher: { icon: '🧯', name: 'Fire extinguisher' },
  crossbow: { icon: '🏹', name: 'Crossbow' },
  bolts: { icon: '➶', name: 'Crossbow bolts' },
  shield: { icon: '🛡️', name: 'Shield' },
  grenade: { icon: '💣', name: 'Grenade' },
  heart: { icon: '❤️', name: 'Heart' },
};
export const KEY_COLORS: Record<string, string> = { 'key-red': '#e04848', 'key-blue': '#3d7fe0', 'key-gold': '#f2c230' };
/** How many bolts one "bolts" pickup gives. */
export const BOLTS_PER = 8;

/** An item string: 'key-red', 'bolts', or 'paper:4719' (a paper with a code written in hidden ink). */
export type ItemStr = string;
export const itemKind = (s: ItemStr) => s.split(':')[0] as Item;

export type AssassinKind = 'blade' | 'bow' | 'bomb';

export type ThingDef =
  | { k: 'door'; key?: Item; by?: string[]; hidden?: boolean }
  | { k: 'drawer'; items?: ItemStr[] }
  | { k: 'lever'; sig: string }
  | { k: 'plate'; sig: string }
  | { k: 'button'; sig: string; time: number }
  | { k: 'secret'; items?: ItemStr[]; by?: string; screws?: boolean }
  | { k: 'vent'; items?: ItemStr[] }
  | { k: 'keypad'; code: string; sig: string }
  | { k: 'item'; item: ItemStr }
  | { k: 'tube'; link: string; items?: ItemStr[]; sendBy?: string }
  | { k: 'ptube'; link: string; by?: string }
  | { k: 'gas'; by?: string; trap?: boolean }
  | { k: 'device'; name: string; mode: 'e' | 'boom'; by?: string[] }
  | { k: 'note'; text: string }
  | { k: 'gen' }
  | { k: 'boss' };

export interface Line { who: string; text: string }

export interface Level {
  name: string;
  place: string;
  /** What Crowe is up to this time: the evil thing to stop. */
  evil: string;
  floor: string; wall: string;
  map: string[];
  things: Record<string, ThingDef>;
  intro: Line[];
  outro: Line[];
  /** Crowe on the loudspeaker partway through. */
  taunt: string;
}

// Map letters every level shares:
//  # wall   (space) outside   . floor   @ start   X escape hatch   C crate   h heart
//  g gas vent (puffs on and off)   f fire   c candle   % cracked wall (a grenade breaks it)   ^ pit
//  k bookshelf   t table   | bars (you can't get through, small things can)   w glass
//  z blade assassin   y crossbow assassin   x grenade assassin   r tripwire (sets off a grenade)
// Every other letter is a thing listed in the level's `things`.

const M = 'Agent Marigold';
const C = VILLAIN;

export const LEVELS: Level[] = [
  {
    name: 'The Locked Study',
    place: 'Crowe Manor',
    evil: 'Crowe is shredding the plans of the Great Lantern, the light that keeps the city of Lanternport safe at night.',
    floor: '#7a5636', wall: '#3b2a1e',
    map: [
      '#########################',
      '#kkkk#........#kkk.....V#',
      '#....#..C.....#.........#',
      '#.@..#........#......c..#',
      '#..@.A....P...D.........#',
      '#a...#........#........L#',
      '#b.@.#........#.........#',
      '#t...#........#S####K#E##',
      '######........#.........#',
      '     #........#....M....#',
      '     ##########....X....#',
      '              ###########',
    ],
    things: {
      A: { k: 'door', key: 'key-red' },
      a: { k: 'drawer', items: [] },
      b: { k: 'drawer', items: ['key-red'] },
      P: { k: 'plate', sig: 'p1' },
      D: { k: 'door', by: ['p1'] },
      L: { k: 'lever', sig: 'l1' },
      S: { k: 'secret', items: ['screwdriver'], by: 'l1' },
      V: { k: 'vent', items: ['paper:4719'] },
      K: { k: 'keypad', code: '4719', sig: 'k1' },
      E: { k: 'door', by: ['k1'] },
      M: { k: 'device', name: 'Blueprint Shredder', mode: 'e' },
    },
    intro: [
      { who: M, text: 'Agents, wake up! Crowe knocked you out and locked you in his study.' },
      { who: C, text: 'Welcome to Crowe Manor, little agents. While you nap, my shredder eats the plans of the Great Lantern. Without them, nobody can fix it when I break it. Mwahaha!' },
      { who: M, text: 'Get out of that study and stop the shredder. Search the drawers. A crate on a floor button might help: use your telekinesis gloves.' },
    ],
    outro: [
      { who: M, text: 'Shredder off! The Lantern plans are safe. Nice work.' },
      { who: C, text: 'You found my little escape hatch? No matter. My real plan is already moving…' },
    ],
    taunt: 'Still looking for the key? It is under your nose, agents. Or is it?',
  },
  {
    name: 'The Gas Works',
    place: 'Lanternport Gas Works',
    evil: 'Crowe is about to pump sleeping gas into every street of Lanternport so nobody can stop him.',
    floor: '#5f6b5c', wall: '#2c3530',
    map: [
      '###########################',
      '#.....#.....g.....g....#..#',
      '#.@...#.....g.....g....#.1#',
      '#..@..D.....g.....g....B..#',
      '#.@..b#.....g.....g....#..#',
      '#a....#.....g.....g..V.#..#',
      '##########.################',
      '#qq..q..2#.#.......C.....h#',
      '#........#.#..............#',
      '#.q..p.q...............z..#',
      '#q...q...#.#.....P........#',
      '####e####################S#',
      '#############.....3....M..#',
      '#############....X........#',
      '###########################',
    ],
    things: {
      a: { k: 'drawer', items: ['screwdriver'] },
      b: { k: 'button', sig: 'b1', time: 6 },
      D: { k: 'door', by: ['b1'] },
      V: { k: 'vent', items: ['key-blue'] },
      B: { k: 'door', key: 'key-blue' },
      1: { k: 'lever', sig: 'v1' },
      2: { k: 'lever', sig: 'v2' },
      p: { k: 'plate', sig: 'trap' },
      q: { k: 'gas', by: 'trap', trap: true },
      P: { k: 'plate', sig: 'p1' },
      S: { k: 'door', by: ['p1'], hidden: true },
      e: { k: 'secret', by: 'v2', items: ['heart'] },
      3: { k: 'lever', sig: 'v3' },
      M: { k: 'device', name: 'Sleeping Gas Main', mode: 'e', by: ['v1', 'v2', 'v3'] },
    },
    intro: [
      { who: M, text: 'Crowe is at the Gas Works. He wants to put the whole city to sleep.' },
      { who: C, text: 'One turn of my Gas Main and Lanternport snores for a week. And my assassins are waiting for you.' },
      { who: M, text: 'Close all three valves, then shut the Gas Main. Watch the gas vents: cross when they stop puffing. And do not step on strange floor plates…' },
    ],
    outro: [
      { who: M, text: 'Gas Main shut! The city can breathe.' },
      { who: C, text: 'Fine. I will just send my orders by tube instead. My assassins never sleep.' },
    ],
    taunt: 'Smell that? That is the smell of me winning.',
  },
  {
    name: 'The Mail Room',
    place: 'Crowe Post Office',
    evil: 'Crowe is sending orders through his pneumatic tubes, telling his assassins to kidnap the Mayor.',
    floor: '#6d5b7b', wall: '#2e2538',
    map: [
      '############################',
      '#.......#j................l#',
      '#.@..W..#...y.....C....y...#',
      '#..@....#..................#',
      '#.@.....K.....wwwww........#',
      '#c......D.....wU..w....z...#',
      '#a......#.....wwwww.....h..#',
      '#.......#..................#',
      '#########...C.........#....#',
      '#wwwwwwww..............O...#',
      '#...Q...w###################',
      '#.......w                   ',
      '#...M...w                   ',
      '#...X...w                   ',
      '#wwwwwwww                   ',
    ],
    things: {
      W: { k: 'tube', link: 'j', items: ['paper:3826'] },
      j: { k: 'tube', link: 'W' },
      a: { k: 'drawer', items: ['bolts'] },
      K: { k: 'keypad', code: '3826', sig: 'k1' },
      D: { k: 'door', by: ['k1'] },
      U: { k: 'tube', link: 'j', items: ['crossbow'], sendBy: 's1' },
      l: { k: 'lever', sig: 's1' },
      O: { k: 'ptube', link: 'Q' },
      Q: { k: 'ptube', link: 'O' },
      M: { k: 'device', name: 'Order Telegraph', mode: 'e' },
    },
    intro: [
      { who: M, text: 'Crowe has a whole post office of pneumatic tubes. He is sending orders to kidnap the Mayor!' },
      { who: C, text: 'Here, agents, have a letter. It is blank, of course. Unless you know my little trick.' },
      { who: M, text: 'Hidden ink! Hold the paper to a candle flame to read it. There is a crossbow in the glass vault: the tubes can send it to you.' },
    ],
    outro: [
      { who: M, text: 'Telegraph smashed. The Mayor is safe, and the assassins have no orders.' },
      { who: C, text: 'You think a few orders matter? Wait until you see my armory.' },
    ],
    taunt: 'Assassins! The agents are in the sorting hall. Do not let them reach the telegraph!',
  },
  {
    name: 'The Armory',
    place: 'The Old Fort',
    evil: 'Crowe has a stash of grenades for his assassins. Tonight they hand them out.',
    floor: '#6b5d4a', wall: '#33291f',
    map: [
      '##############################',
      '#.......#....r.......x.......#',
      '#.@...a.#....................#',
      '#..@....fff.......C.....r....#',
      '#.@.....#.........z..........#',
      '#s......#....r....n....x.....#',
      '#############.################',
      '#...b....#.......f...........#',
      '#........%.......f...|||||...#',
      '#...d....#.......f...|.M.|...#',
      '#........#.......f...|...|...#',
      '##########.......f...|||||.G.#',
      '###########################X##',
      '##############################',
    ],
    things: {
      a: { k: 'drawer', items: ['extinguisher'] },
      s: { k: 'item', item: 'shield' },
      n: { k: 'item', item: 'grenade' },
      b: { k: 'drawer', items: ['grenade', 'grenade', 'grenade'] },
      d: { k: 'drawer', items: ['key-gold', 'heart'] },
      M: { k: 'device', name: 'Grenade Stash', mode: 'boom' },
      G: { k: 'door', key: 'key-gold' },
    },
    intro: [
      { who: M, text: 'The Old Fort is Crowe\'s armory. He is handing out grenades to his assassins tonight.' },
      { who: C, text: 'I lit a little fire at your door. Toasty! And mind the tripwires.' },
      { who: M, text: 'Put the fire out. Find grenades, press G to pull the pin, then T to throw it. Through the bars, onto the stash. Cracked walls break too!' },
    ],
    outro: [
      { who: M, text: 'BOOM! The stash is gone. No grenades for Crowe\'s gang.' },
      { who: C, text: 'My armory! You will pay for that. I will ring the Doom Bell and crack the Great Lantern myself!' },
    ],
    taunt: 'Grenadiers! Give the agents a warm welcome.',
  },
  {
    name: 'The Clock Tower',
    place: 'Lanternport Clock Tower',
    evil: 'Crowe wants to ring the Doom Bell. Its sound is so loud it will crack the glass of the Great Lantern.',
    floor: '#5a5f73', wall: '#262a38',
    map: [
      '#############################',
      '#......#^^^#...........y....#',
      '#.@..C.#^^^#................#',
      '#..@....^^^D....C........P..#',
      '#.@.C..#^^^#................#',
      '#....C.#^R^#.....z..........#',
      '#.C...h#^^^#.........C......#',
      '##################.##########',
      '#..............#.......Q....#',
      '#..C..g.g.g....#.....y......#',
      '#.....g.g.g....#.........o..#',
      '#..p..g.g.g....#............#',
      '#..O...........#........M.X.#',
      '#############################',
    ],
    things: {
      R: { k: 'item', item: 'key-red' },
      D: { k: 'door', key: 'key-red' },
      P: { k: 'plate', sig: 'b1' },
      p: { k: 'plate', sig: 'b2' },
      O: { k: 'ptube', link: 'Q' },
      Q: { k: 'ptube', link: 'O' },
      o: { k: 'item', item: 'crossbow' },
      M: { k: 'device', name: 'Doom Bell', mode: 'e', by: ['b1', 'b2'] },
    },
    intro: [
      { who: M, text: 'The Doom Bell! If Crowe rings it, the Great Lantern cracks.' },
      { who: C, text: 'Ding, dong, agents. My tower is full of holes. Do try not to fall in.' },
      { who: M, text: 'Push crates into the pits to make bridges. Telekinesis can pull things across: I pulls, A pushes, T throws, L levitates. The bell brake needs both floor plates held down.' },
    ],
    outro: [
      { who: M, text: 'The brake is on! The bell can\'t ring.' },
      { who: C, text: 'ENOUGH! Come up to my Crow\'s Nest, agents. My Gloom Rocket will cover the sky in black smoke forever!' },
    ],
    taunt: 'Tick tock, agents. The bell rings at midnight!',
  },
  {
    name: 'The Crow\'s Nest',
    place: 'Crowe\'s Sky Lab',
    evil: 'Crowe is launching the Gloom Rocket to blanket the sky in black smoke and put out the Great Lantern forever.',
    floor: '#3f3a52', wall: '#1b1726',
    map: [
      '##############################',
      '#.......#...................G#',
      '#.@..a..#....C...............#',
      '#..@....#..........x.........#',
      '#.@..b............B..........#',
      '#.......#....................#',
      '#h..d...#..G......y......C...#',
      '#########....................#',
      '#.......%.........z......h...#',
      '#...e...#............G.......#',
      '#.......#####.######.#########',
      '#############.#....M..X......#',
      '#############.......f........#',
      '##############################',
    ],
    things: {
      a: { k: 'drawer', items: ['crossbow', 'bolts'] },
      b: { k: 'drawer', items: ['shield', 'bolts'] },
      d: { k: 'drawer', items: ['grenade', 'grenade'] },
      e: { k: 'drawer', items: ['extinguisher', 'grenade', 'grenade', 'bolts'] },
      G: { k: 'gen' },
      B: { k: 'boss' },
      M: { k: 'device', name: 'Gloom Rocket', mode: 'e', by: ['boss'] },
    },
    intro: [
      { who: M, text: 'This is it: the Crow\'s Nest. Crowe is about to launch the Gloom Rocket.' },
      { who: C, text: 'My force field cannot be broken, agents. Three generators keep it running, and you will never reach them all!' },
      { who: M, text: 'Break the three generators (grenades, bolts or a thrown crate), then hit Crowe until he gives up. Then stop the launch. Grab what you need from the drawers first.' },
    ],
    outro: [
      { who: C, text: 'No! My rocket! My beautiful smoke! Curse you, agents!' },
      { who: M, text: 'Crowe is caught and the Gloom Rocket is grounded. The Great Lantern shines over Lanternport. You did it, agents!' },
    ],
    taunt: 'You broke a generator? I have more assassins than you have hearts!',
  },
];

/** Things the level parser makes from shared letters. */
export const SHARED = '#. @XCh gfc%^kt|wzyxr';

export function levelSize(lv: Level) {
  return { w: Math.max(...lv.map.map((r) => r.length)), h: lv.map.length };
}

export const BOT_NAMES = ['Agent Bolt', 'Agent Pixel', 'Agent Comet', 'Agent Juniper', 'Agent Rook'];
export const COLORS = ['#ff6b4a', '#4aa8ff', '#5fd06a', '#ffc93c', '#c27cff', '#2ed1c4'];

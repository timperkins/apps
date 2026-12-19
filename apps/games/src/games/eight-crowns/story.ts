// Eight Crowns' story: the chapters you play through (the host's sim.ts walks through STEPS), what Old Maren says at
// each one, the cutscenes, the council's choices and the two endings. From Tim's chosen idea: the Crown of Aldermere
// shatters into eight pieces, one for each heir; peace seasons to rebuild, war seasons against the Hollow King and
// his iron golems, feasts and council votes; and the sad secret that the Hollow King is Prince Cael, the oldest
// sibling, who put the cursed crown on his own head to save the others.

export type StepKind = 'shards' | 'peace' | 'war' | 'feast' | 'council' | 'march' | 'boss' | 'ending';
export type Line = [speaker: string, text: string];

export interface Step {
  kind: StepKind;
  chapter: string;
  title: string;
  goal: string;
  /** shards: how many shards in all; peace: buildings to build this season; war: number of waves. */
  need?: number;
  /** war: how tough (1, 2, 3...). */
  war?: number;
  feast?: 'catch' | 'hill';
  council?: number;
  /** Seconds the season lasts (peace). */
  lines: Line[];
}

export const MAREN = 'Old Maren';

export const STEPS: Step[] = [
  {
    kind: 'shards', chapter: 'Chapter 1', title: 'The Pieces Fall', need: 2,
    goal: 'Follow the beams of light. Beat the Thornlings guarding them and bring back 2 crown shards.',
    lines: [
      [MAREN, 'Children! You\'re all right. Thank the stars.'],
      [MAREN, 'The crown is broken, and its eight pieces flew out over Thornwood. See the beams of light past the walls? Each one is a shard.'],
      [MAREN, 'Thornlings will be guarding them. Stay together, and bring them home.'],
    ],
  },
  {
    kind: 'peace', chapter: 'Chapter 2', title: 'Peace Season: Rebuild Aldermere', need: 3,
    goal: 'Gather wood, stone and gold outside the walls (E), then build 3 buildings on the empty plots. Take your time: ring the war bell by the altar when you\'re ready.',
    lines: [
      [MAREN, 'Two shards home! The crown glows a little brighter already.'],
      [MAREN, 'But look at our town. Half of it burned the night the crown broke. Each of you has a district. Rebuild it.'],
      [MAREN, 'Chop trees, break rocks and dig gold out past the walls. Cottages bring villagers, a Barracks gives you soldiers, and a Griffin Roost... well. You\'ll see.'],
      [MAREN, 'Take your time. The Hollow King\'s army only comes when we ring the war bell, here by the altar.'],
    ],
  },
  {
    kind: 'war', chapter: 'Chapter 3', title: 'War Season: The Battle of Greyvale', need: 3, war: 1,
    goal: 'The Hollow King\'s army marches from the north. Keep the Crown Altar safe for 3 waves. Ring the war bell to start each wave.',
    lines: [
      [MAREN, 'His army is gathering in the Greyvale. Iron golems, Thornlings, archers... Ring the war bell when you\'re ready to face them.'],
      [MAREN, 'They want the Crown Altar. If it breaks, the shards are his. Hold the north gate!'],
    ],
  },
  {
    kind: 'feast', chapter: 'Chapter 4', title: 'Feast Night: Crown Catch', feast: 'catch',
    goal: 'The whole town is celebrating! First to catch 15 falling gems wins the Crown Catch!',
    lines: [
      [MAREN, 'You did it! The golems are scrap and the town is still standing.'],
      [MAREN, 'Tonight we feast. Your brother Cael used to love Crown Catch. He always let Pip win.'],
      [MAREN, '...Never mind. Go on, the gems are falling!'],
    ],
  },
  {
    kind: 'council', chapter: 'Chapter 5', title: 'The First Council', council: 0,
    goal: 'The eight heirs vote. What should Aldermere do?',
    lines: [
      [MAREN, 'An heir doesn\'t just fight. An heir decides. The council is called.'],
      [MAREN, 'Whatever you choose, the whole kingdom lives with it.'],
    ],
  },
  {
    kind: 'shards', chapter: 'Chapter 6', title: 'Whispers in Thornwood', need: 5,
    goal: 'Find more crown shards (5 in all). The camps are bigger now, and golems guard some of them.',
    lines: [
      [MAREN, 'There\'s something I never told you. You had an older brother. Cael.'],
      [MAREN, 'He vanished the same night the thorn curse came for you, when you were all small. We never found him.'],
      [MAREN, 'The shards remember things. Maybe they\'ll remember him. Go find more.'],
    ],
  },
  {
    kind: 'peace', chapter: 'Chapter 7', title: 'Peace Season: Stronger Walls', need: 3,
    goal: 'Build 3 more buildings. Towers, a Forge and Barracks will help in the next war. Ring the war bell when you\'re ready.',
    lines: [
      [MAREN, 'The scouts say the next army is twice as big. And there is a knight leading it, all in thorns.'],
      [MAREN, 'Build towers. Build a forge. Your villagers believe in you.'],
    ],
  },
  {
    kind: 'war', chapter: 'Chapter 8', title: 'War Season: The Thorn Knight', need: 4, war: 2,
    goal: 'A bigger army, led by the Thorn Knight. Keep the Crown Altar safe for 4 waves.',
    lines: [
      [MAREN, 'Here they come. Stand together. You\'re stronger with every shard you bring home.'],
    ],
  },
  {
    kind: 'feast', chapter: 'Chapter 9', title: 'Feast Night: King of the Fountain', feast: 'hill',
    goal: 'Stand in the glowing ring by the fountain to score. First to 30 wins. Bump everyone else out!',
    lines: [
      [MAREN, 'The Thorn Knight dropped this. It\'s... a little wooden sword.'],
      [MAREN, 'Pip, isn\'t this yours? Cael carved it for you on your fourth birthday. How would the Hollow King\'s knight have it?'],
      [MAREN, 'Let\'s not think about it tonight. King of the Fountain! Everyone into the ring!'],
    ],
  },
  {
    kind: 'council', chapter: 'Chapter 10', title: 'The Second Council', council: 1,
    goal: 'The heirs vote again. This choice changes what happens next.',
    lines: [
      [MAREN, 'One more council before the end. The Hollow King has sent a letter. It only says: "I can\'t hold it much longer."'],
    ],
  },
  {
    kind: 'shards', chapter: 'Chapter 11', title: 'The Last Pieces', need: 8,
    goal: 'Bring home every last crown shard (all 8). Then the crown will be strong enough to face him.',
    lines: [
      [MAREN, 'The last shards are in the darkest parts of Thornwood. With all eight, the crown can break any curse.'],
      [MAREN, 'Or heal one. I\'ve been reading the old books...'],
    ],
  },
  {
    kind: 'march', chapter: 'Chapter 12', title: 'The Road North',
    goal: 'March up the Greyvale to the Throne of Thorns at the far north end. Fly there if you have griffins!',
    lines: [
      [MAREN, 'All eight shards. I haven\'t seen the crown glow like this since you were babies.'],
      [MAREN, 'It\'s time. Go north to the Throne of Thorns and end this. Whatever you find there, remember: you are a family.'],
    ],
  },
  {
    kind: 'boss', chapter: 'Chapter 13', title: 'The Hollow King',
    goal: 'Defeat the Hollow King! Dodge his thorn waves and stay away when he raises his sword.',
    lines: [
      ['The Hollow King', 'Turn back. Please. I don\'t want to hurt you.'],
      ['The Hollow King', 'The crown won\'t let me stop.'],
    ],
  },
  {
    kind: 'ending', chapter: 'The End', title: 'Aldermere',
    goal: 'The story is over, but the kingdom lives on. Keep building, find every shard and play the feasts again!',
    lines: [],
  },
];

/** After the ending: seasons keep coming, each war a bit tougher. */
export const LOOP: Step[] = [
  { kind: 'peace', chapter: 'Endless Seasons', title: 'Peace Season', need: 2, goal: 'Build, gather and explore. Ring the war bell by the altar when you\'re ready.', lines: [[MAREN, 'Another peace season. The kingdom keeps growing!']] },
  { kind: 'war', chapter: 'Endless Seasons', title: 'War Season', need: 4, war: 3, goal: 'Thorn remnants attack! Keep the Crown Altar safe.', lines: [[MAREN, 'Leftover thorn armies, still marching. Show them who rules Aldermere.']] },
  { kind: 'feast', chapter: 'Endless Seasons', title: 'Feast Night', feast: 'catch', goal: 'First to 15 gems wins!', lines: [] },
  { kind: 'feast', chapter: 'Endless Seasons', title: 'Feast Night', feast: 'hill', goal: 'Hold the ring by the fountain! First to 30 wins.', lines: [] },
];

export function stepAt(i: number): Step {
  if (i < STEPS.length) return STEPS[i];
  return LOOP[(i - STEPS.length) % LOOP.length];
}
export const ENDING_STEP = STEPS.findIndex((s) => s.kind === 'ending');
/** How many endless wars have happened by step i (for toughness). */
export const loopWar = (i: number) => (i < STEPS.length ? 0 : Math.floor((i - STEPS.length) / LOOP.length) + 1);

// ---------- council votes ----------
export interface Decree { q: string; a: [string, string]; b: [string, string] }
export const DECREES: Decree[] = [
  {
    q: 'Winter is coming. What should Aldermere do with the royal treasure?',
    a: ['Open the granaries', 'Bakeries heal twice as fast, and every cottage brings 2 more villagers.'],
    b: ['Melt it into swords', 'Every hero hits 15% harder from now on.'],
  },
  {
    q: 'The Hollow King\'s letter: "I can\'t hold it much longer." What do we send back?',
    a: ['Send Pip\'s wooden sword', 'A message of hope. His next army is smaller, and he might remember who he is.'],
    b: ['Build the Great Wall', 'The Crown Altar gets 50% more health in every war.'],
  },
];

// ---------- cutscenes ----------
export interface Slide { img: 'c1' | 'c2' | 'c3' | 'c4'; text: string; speaker?: string }
export const INTRO: Slide[] = [
  { img: 'c1', text: 'For a thousand years, the Crown of Aldermere kept the kingdom safe. Then, on the night of the Thorn Moon, it shattered into eight glowing pieces.' },
  { img: 'c1', text: 'One piece flew to each of the eight young heirs: Aric, Lyra, Finn, Pip, Tobin, Seren, Bram and Mira. And then the pieces flew away, out over the dark forest.' },
  { img: 'c3', text: 'From the north came the Hollow King, in armor made of thorns, with an army of iron golems. Nobody has ever seen his face.' },
  { img: 'c2', text: 'Now the heirs must find their shards, rebuild their burned town, and stand together. Or Aldermere will fall.' },
];
export const REVEAL: Slide[] = [
  { img: 'c4', text: 'The Hollow King drops to one knee. His thorned helmet cracks... and falls away.' },
  { img: 'c4', speaker: 'Pip', text: 'Cael?' },
  { img: 'c4', text: 'When you were little, the thorn curse came for all eight of you. Your oldest brother put the cursed crown on his own head so it would take him instead. It has been emptying him out ever since.' },
  { img: 'c4', text: 'In his hand is a little wooden sword. The one he carved for Pip.' },
  { img: 'c4', speaker: 'Cael', text: 'I\'m so sorry. I tried to hold it back for as long as I could. You all grew up so much.' },
];
export const CHOICE = {
  q: 'The crown is in your hands. What do you do?',
  a: ['Defeat him', 'The crown becomes whole again and Aldermere is safe forever. But Cael is gone.'] as [string, string],
  b: ['Give up your shards to heal him', 'The crown is gone forever. But your brother comes home.'] as [string, string],
};
export const ENDINGS: Record<'defeat' | 'heal', Slide[]> = {
  defeat: [
    { img: 'c4', text: 'The eight shards fly together into one blazing crown. The Hollow King falls, and the thorns melt away like snow.' },
    { img: 'c4', speaker: 'Cael', text: 'Thank you. It doesn\'t hurt anymore. Take care of each other.' },
    { img: 'c1', text: 'Cael\'s armor is empty now. Only the little wooden sword is left, and Pip keeps it forever.' },
    { img: 'c2', text: 'Aldermere is safe. The eight heirs rule together, and every year on Thorn Moon night, they light nine candles. THE END.' },
  ],
  heal: [
    { img: 'c4', text: 'One by one, the heirs hold out their shards. Eight beams of light pour into Cael, and the thorns begin to crumble.' },
    { img: 'c4', speaker: 'Cael', text: 'I can feel my hands again. I can see your faces. Pip... you kept the sword.' },
    { img: 'c1', text: 'The crown is gone forever. There is no king in Aldermere anymore.' },
    { img: 'c2', text: 'Instead there are nine: eight heirs and one brother, ruling together around the old altar. And Cael always lets Pip win at Crown Catch. THE END.' },
  ],
};

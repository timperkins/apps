// The two campaigns: the Concord's "Hold the Coast" and the Dominion's
// "Embers Rising", the same war on the planet Halcyon seen from each side.
// Each mission is one small world (a map from maps.ts), a start for each
// side, what you may build, what you must do, and the moments along the way.
// More missions follow the same pattern: see types.ts.
import { CONCORD, DOMINION } from '../v2/sides';
import type { Campaign, Mission } from './types';

const VOSS = 'General Voss';
const KADE = 'Marshal Kade';

// ---------- The Concord: Hold the Coast ----------

const c1: Mission = {
  id: 'c1',
  side: CONCORD,
  n: 1,
  title: 'Landfall',
  place: 'Saltmarsh Flats, the eastern coast',
  briefing: [
    'Commander, a Concord survey team went silent this morning on the Saltmarsh Flats. Their last signal said Dominion raiders were moving in from the dunes.',
    'You have one squad and no base. Get to the survey camp, bring our people home, then burn out the outpost the raiders came from.',
    'Keep your Grenadiers back and let them do the work against the flame bunker. Good luck.',
  ],
  hint: 'Drag a box to select your squad, then tap where to go. Tap an enemy to attack it.',
  map: 'skirmish',
  setup: {
    home: [0.22, 0.22],
    enemy: [0.74, 0.66],
    start: [
      ['inf', 5],
      ['rocket', 2],
      ['gren', 2],
    ],
    credits: 0,
    tech: [],
    foe: { base: ['barracks', 'power', 'fbunk'], army: [['levy', 5], ['flamer', 2]] },
    outposts: [{ at: [0.55, 0.3], base: [], army: [['levy', 3]] }],
    derricks: false,
  },
  objectives: [
    { id: 'camp', text: 'Reach the survey camp to the east', when: { k: 'reach', at: [0.55, 0.3], r: 90 } },
    { id: 'outpost', text: 'Destroy the Dominion outpost', when: { k: 'destroyAll' }, hidden: true },
  ],
  triggers: [
    { when: { k: 'time', s: 1 }, do: [{ a: 'reveal', at: [0.55, 0.3], r: 120 }, { a: 'say', text: 'The survey camp is east of you. Move out.' }] },
    {
      when: { k: 'done', id: 'camp' },
      do: [
        { a: 'reinforce', units: [['inf', 3], ['eng', 1]], at: [0.55, 0.3], text: 'You found them. The survey team has joined your squad.' },
        { a: 'say', text: 'They saw where the raiders came from: south-east, over the dunes. Take that outpost apart.' },
        { a: 'reveal', at: [0.74, 0.66], r: 140 },
        { a: 'show', id: 'outpost' },
        { a: 'wave', units: [['levy', 3]], at: [0.78, 0.2] },
      ],
    },
    { when: { k: 'time', s: 240 }, do: [{ a: 'reinforce', units: [['inf', 3], ['gren', 1]], at: [0.22, 0.22], text: 'A second squad has landed behind you.' }] },
  ],
};

const c2: Mission = {
  id: 'c2',
  side: CONCORD,
  n: 2,
  title: 'Foothold',
  place: 'Brookside, west of the Ember Hills',
  briefing: [
    'We have landed a construction vehicle on the west bank at Brookside. The Dominion has dug in across the stream.',
    'Deploy the MCU, get power and a Barracks up, then an Ore refinery to pay for the fight. Their camp is east, over the fords.',
    'They will probe you. Pillboxes cut their conscripts to ribbons. When you are ready, cross the stream and clear them out.',
  ],
  hint: 'Select the MCU and tap Deploy. Then open Build to put up a Power plant.',
  map: 'brook',
  setup: {
    home: [0.24, 0.42],
    enemy: [0.76, 0.42],
    start: [
      ['mcv', 1],
      ['inf', 4],
      ['gren', 2],
    ],
    credits: 4000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'pillbox', 'wall', 'inf', 'gren', 'rocket'],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'refinery', 'fbunk', 'fbunk'], army: [['levy', 6], ['flamer', 2]] },
    derricks: false,
  },
  bot: { level: 'easy', tune: { firstAttack: 420, every: 240, army: 5 } },
  objectives: [
    { id: 'refinery', text: 'Build an Ore refinery', when: { k: 'have', kinds: ['refinery'] } },
    { id: 'camp', text: 'Destroy the Dominion camp across the stream', when: { k: 'destroyAll' } },
    { id: 'pill', text: 'Build a Pillbox', when: { k: 'have', kinds: ['pillbox'] }, bonus: true },
  ],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Deploy the MCU somewhere open, then get a Power plant down.' }] },
    { when: { k: 'have', kinds: ['barracks'] }, do: [{ a: 'say', text: 'Barracks are up. Train some soldiers, and a Pillbox or two would not hurt.' }] },
    { when: { k: 'time', s: 200 }, do: [{ a: 'say', text: 'Movement at the northern ford. Here they come.' }, { a: 'wave', units: [['levy', 4]], at: [0.5, 0.15] }] },
    { when: { k: 'done', id: 'refinery' }, do: [{ a: 'say', text: 'Ore is flowing. Build up, then take the fight to them.' }] },
  ],
};

const c3: Mission = {
  id: 'c3',
  side: CONCORD,
  n: 3,
  title: 'The Sandbar',
  place: 'Twin Isles, off the southern cape',
  briefing: [
    'The Twin Isles are joined by a sandbar at low tide, and the Dominion holds the eastern island. We hold the western one, and the harbor behind it.',
    'For the next ten minutes the sandbar is open and they will throw everything across it. Your Vehicle works is ready: Lancer tanks are yours.',
    'Hold the Construction yard. If you can, go over the sandbar and finish their base, but holding comes first.',
  ],
  hint: 'Turrets tear into tanks and Pillboxes stop soldiers. Put them where the sandbar meets your island.',
  map: 'twins',
  setup: {
    home: [0.26, 0.5],
    enemy: [0.74, 0.5],
    start: [
      ['light', 2],
      ['inf', 4],
      ['rocket', 2],
    ],
    base: ['yard', 'power', 'power', 'barracks', 'refinery', 'factory'],
    credits: 3000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'pillbox', 'tower', 'wall', 'inf', 'gren', 'rocket', 'eng', 'buggy', 'light', 'apc', 'hauler'],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'factory', 'refinery', 'fbunk', 'coil'], army: [['brute', 2], ['levy', 6], ['flamer', 2]] },
    derricks: false,
  },
  objectives: [
    { id: 'hold', text: 'Hold out for 10 minutes', when: { k: 'time', s: 600 } },
    { id: 'base', text: 'Destroy the Dominion base on the eastern island', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'lost', kinds: ['yard'] }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'The sandbar is east of your base. Dig in there.' }, { a: 'reveal', at: [0.5, 0.5], r: 160 }] },
    { when: { k: 'time', s: 70 }, do: [{ a: 'wave', units: [['levy', 5], ['flamer', 1]], at: [0.62, 0.5] }] },
    { when: { k: 'time', s: 160 }, do: [{ a: 'say', text: 'Tanks on the sandbar!' }, { a: 'wave', units: [['brute', 2], ['levy', 4]], at: [0.62, 0.5] }] },
    { when: { k: 'time', s: 260 }, do: [{ a: 'wave', units: [['flak', 2], ['flamer', 3], ['levy', 4]], at: [0.62, 0.5] }] },
    { when: { k: 'time', s: 300 }, do: [{ a: 'say', text: 'Halfway there. Reinforcements are coming ashore.' }, { a: 'reinforce', units: [['light', 2], ['gren', 3]], at: [0.2, 0.5] }] },
    { when: { k: 'time', s: 370 }, do: [{ a: 'wave', units: [['brute', 3], ['scorch', 1], ['levy', 4]], at: [0.62, 0.5] }] },
    { when: { k: 'time', s: 470 }, do: [{ a: 'say', text: 'A big push is forming. Brace yourselves.' }, { a: 'wave', units: [['brute', 3], ['flak', 2], ['flamer', 3], ['levy', 6]], at: [0.62, 0.5] }] },
    { when: { k: 'time', s: 540 }, do: [{ a: 'wave', units: [['brute', 2], ['scorch', 2], ['levy', 4]], at: [0.62, 0.5] }] },
    { when: { k: 'done', id: 'hold' }, do: [{ a: 'say', text: 'The tide is in. The sandbar is under water and the island is ours.' }] },
  ],
};

// ---------- The Dominion: Embers Rising ----------

const d1: Mission = {
  id: 'd1',
  side: DOMINION,
  n: 1,
  title: 'Spark',
  place: 'Saltmarsh Flats, the eastern coast',
  briefing: [
    'The coast dwellers have put a listening post on the Saltmarsh Flats. It hears every move we make in the dunes.',
    'The Overseer wants it silenced. You have a fire squad and a company of conscripts. Burn the radar, then get out before their patrols arrive.',
    'Flame troopers are wasted on stone walls of men. Use the conscripts to soak up the bullets and let the fire do its work.',
  ],
  hint: 'Drag a box to select your squad, then tap where to go. Tap an enemy to attack it.',
  map: 'skirmish',
  setup: {
    home: [0.22, 0.22],
    enemy: [0.72, 0.64],
    start: [
      ['flamer', 4],
      ['levy', 6],
    ],
    credits: 0,
    tech: [],
    foe: { base: ['radar', 'power', 'pillbox'], army: [['inf', 5], ['dog', 2]] },
    derricks: false,
  },
  objectives: [
    { id: 'radar', text: 'Destroy the radar at the listening post', when: { k: 'destroy', kinds: ['radar'] } },
    { id: 'out', text: 'Get back to the landing site', when: { k: 'reach', at: [0.22, 0.22], r: 100 }, hidden: true },
    { id: 'all', text: 'Leave nothing of the post standing', when: { k: 'destroyAll' }, bonus: true },
  ],
  triggers: [
    { when: { k: 'time', s: 1 }, do: [{ a: 'reveal', at: [0.72, 0.64], r: 130 }, { a: 'say', text: 'The listening post is south-east. Move.' }] },
    { when: { k: 'time', s: 90 }, do: [{ a: 'reinforce', units: [['levy', 4]], at: [0.22, 0.22], text: 'More conscripts have come over the dunes to join you.' }] },
    {
      when: { k: 'done', id: 'radar' },
      do: [
        { a: 'say', text: 'The radar is ash. Their patrols are coming. Back to the landing site, now.' },
        { a: 'show', id: 'out' },
        { a: 'wave', units: [['inf', 4], ['buggy', 1]], at: [0.95, 0.3] },
        { a: 'wave', units: [['inf', 3], ['dog', 1]], at: [0.45, 0.9] },
      ],
    },
  ],
};

const d2: Mission = {
  id: 'd2',
  side: DOMINION,
  n: 2,
  title: 'Kindling',
  place: 'Brookside, west of the Ember Hills',
  briefing: [
    'The Concord have pushed a camp onto the west bank at Brookside, and they are digging our ore out of the ground.',
    'Deploy your Foundry vehicle east of the stream. Raise a Tesla reactor, a Drill hall and an Ore smelter of our own.',
    'Then cross the fords and take that camp apart. Flame bunkers will stop any rifle squad they send at you.',
  ],
  hint: 'Select the MCU and tap Deploy. Then open Build to put up a Tesla reactor.',
  map: 'brook',
  setup: {
    home: [0.76, 0.6],
    enemy: [0.24, 0.42],
    start: [
      ['mcv', 1],
      ['levy', 5],
      ['flamer', 2],
    ],
    credits: 4000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'fbunk', 'wall', 'levy', 'flamer', 'flaker'],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'refinery', 'pillbox', 'pillbox'], army: [['inf', 6], ['gren', 2]] },
    derricks: false,
  },
  bot: { level: 'easy', tune: { firstAttack: 420, every: 240, army: 5 } },
  objectives: [
    { id: 'refinery', text: 'Build an Ore smelter', when: { k: 'have', kinds: ['refinery'] } },
    { id: 'camp', text: 'Destroy the Concord camp across the stream', when: { k: 'destroyAll' } },
    { id: 'bunk', text: 'Build a Flame bunker', when: { k: 'have', kinds: ['fbunk'] }, bonus: true },
  ],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Deploy the Foundry vehicle on open ground, then a Tesla reactor.' }] },
    { when: { k: 'have', kinds: ['barracks'] }, do: [{ a: 'say', text: 'Drill hall ready. Conscripts are cheap. Make many.' }] },
    { when: { k: 'time', s: 200 }, do: [{ a: 'say', text: 'Concord riflemen at the southern ford.' }, { a: 'wave', units: [['inf', 4], ['gren', 1]], at: [0.5, 0.65] }] },
    { when: { k: 'done', id: 'refinery' }, do: [{ a: 'say', text: 'The ore is ours now. Build, then burn them out.' }] },
  ],
};

const d3: Mission = {
  id: 'd3',
  side: DOMINION,
  n: 3,
  title: 'Blackout',
  place: 'Gull Islet, in the outer sound',
  briefing: [
    'The Concord base on Gull Islet guards the way into the outer sound. Its turrets would shred any fleet we send past.',
    'Every turret runs on power. Destroy all of their Power plants and the defenses go dark. Your Tank works is ready: Brute tanks are yours.',
    'Their base is just down the beach. They will not wait for you to come to them.',
  ],
  hint: 'A Power plant knocked out leaves their turrets weak. Mass Brute tanks and go for the plants.',
  map: 'islet',
  setup: {
    home: [0.38, 0.5],
    enemy: [0.63, 0.5],
    start: [
      ['brute', 3],
      ['levy', 4],
      ['flamer', 2],
    ],
    base: ['yard', 'power', 'power', 'barracks', 'refinery', 'factory'],
    credits: 3000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'fbunk', 'coil', 'wall', 'levy', 'flamer', 'flaker', 'eng', 'brute', 'flak', 'hauler'],
    foe: { base: ['yard', 'power', 'power', 'power', 'barracks', 'factory', 'refinery', 'tower', 'tower', 'pillbox', 'pillbox'], army: [['light', 3], ['inf', 6], ['rocket', 2]] },
    derricks: false,
  },
  bot: { level: 'normal', tune: { firstAttack: 300, every: 180 } },
  objectives: [
    { id: 'power', text: 'Destroy every Concord Power plant', when: { k: 'destroy', kinds: ['power'] } },
    { id: 'all', text: 'Destroy the whole Concord base', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'lost', kinds: ['yard'] }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Their base is east, down the beach.' }, { a: 'reveal', at: [0.63, 0.5], r: 100 }] },
    { when: { k: 'time', s: 180 }, do: [{ a: 'say', text: 'Concord tanks coming up the beach!' }, { a: 'wave', units: [['light', 2], ['inf', 3]], at: [0.56, 0.45] }] },
    { when: { k: 'time', s: 360 }, do: [{ a: 'reinforce', units: [['brute', 2], ['flamer', 2]], at: [0.36, 0.5], text: 'The Overseer sends two more Brutes.' }] },
  ],
};

export const CAMPAIGNS: Campaign[] = [
  {
    side: CONCORD,
    title: 'Hold the Coast',
    blurb: 'Defend the settled coast of Halcyon against the Dominion uprising.',
    commander: VOSS,
    missions: [c1, c2, c3],
  },
  {
    side: DOMINION,
    title: 'Embers Rising',
    blurb: 'Take the ore coast for the Dominion, by fire and lightning.',
    commander: KADE,
    missions: [d1, d2, d3],
  },
];

export const campaignOf = (side: number): Campaign => CAMPAIGNS.find((c) => c.side === side) ?? CAMPAIGNS[0];
export const missionById = (id: string): Mission | undefined => CAMPAIGNS.flatMap((c) => c.missions).find((m) => m.id === id);

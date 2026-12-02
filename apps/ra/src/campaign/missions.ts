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

// ---------- The Concord, missions 4 to 8 ----------

const c4: Mission = {
  id: 'c4',
  side: CONCORD,
  n: 4,
  title: 'Dark Coil',
  place: 'Brookside, the night after',
  briefing: [
    'The Dominion has ringed the Brookside fords with Arc coils. Nothing we land there lasts a minute.',
    'One Commando can get through where an army cannot. Swim the stream, get close, and plant charges on every coil.',
    'When the last coil falls, the main force lands behind you and we finish their base together.',
  ],
  hint: 'Your Commando picks off soldiers from range and blows up buildings with timed charges. Keep away from the coils themselves until you strike.',
  map: 'brook',
  setup: {
    home: [0.2, 0.7],
    enemy: [0.74, 0.4],
    start: [
      ['cmdo', 1],
      ['eng', 1],
    ],
    credits: 0,
    tech: [],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'refinery', 'coil', 'coil', 'fbunk'], army: [['levy', 6], ['flamer', 2]] },
    outposts: [{ at: [0.56, 0.62], base: ['coil', 'power'], army: [['levy', 3]] }],
    derricks: false,
  },
  objectives: [
    { id: 'coils', text: 'Destroy every Arc coil', when: { k: 'destroy', kinds: ['coil'] } },
    { id: 'base', text: 'Destroy the Dominion base', when: { k: 'destroyAll' }, hidden: true },
  ],
  lose: [{ k: 'wiped' }],
  triggers: [
    { when: { k: 'time', s: 1 }, do: [{ a: 'say', text: 'There is a coil on this side of the stream, then more round their base to the north-east.' }, { a: 'reveal', at: [0.56, 0.62], r: 110 }] },
    {
      when: { k: 'done', id: 'coils' },
      do: [
        { a: 'say', text: 'The coils are down. The main force is landing now.' },
        { a: 'reinforce', units: [['light', 4], ['inf', 6], ['gren', 3], ['rocket', 2]], at: [0.42, 0.66] },
        { a: 'show', id: 'base' },
      ],
    },
  ],
};

const c5: Mission = {
  id: 'c5',
  side: CONCORD,
  n: 5,
  title: 'Harbor',
  place: 'Twin Isles harbor',
  briefing: [
    'Dominion submarines have closed the Twin Isles harbor. Nothing gets in or out, and our island is starving for steel.',
    'Build a Naval yard and Destroyers. Their sonar finds submarines under the water, and their depth charges sink them.',
    'Sink their wolf packs and the sea lanes are open again.',
  ],
  hint: 'Only Destroyers can hit a submarine under the water. Keep them together near your Naval yard.',
  map: 'twins',
  setup: {
    home: [0.26, 0.5],
    enemy: [0.74, 0.5],
    start: [
      ['light', 2],
      ['inf', 4],
    ],
    base: ['yard', 'power', 'power', 'barracks', 'refinery', 'factory'],
    credits: 5000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'navy', 'pillbox', 'tower', 'wall', 'inf', 'gren', 'rocket', 'eng', 'buggy', 'light', 'apc', 'hauler', 'destroyer', 'otter'],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'factory', 'fbunk', 'coil'], army: [['brute', 2], ['levy', 6]] },
    derricks: false,
  },
  objectives: [
    { id: 'navy', text: 'Build a Naval yard', when: { k: 'have', kinds: ['navy'] } },
    { id: 'subs', text: 'Sink 6 submarines', when: { k: 'killed', n: 6, kinds: ['sub'] } },
    { id: 'base', text: 'Destroy the Dominion base on the eastern island', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'lost', kinds: ['yard'] }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Put the Naval yard on the open water next to your base.' }] },
    { when: { k: 'done', id: 'navy' }, do: [{ a: 'say', text: 'Sonar contacts to the south. Build Destroyers, fast.' }] },
    { when: { k: 'done', id: 'navy' }, every: 75, until: { k: 'done', id: 'subs' }, do: [{ a: 'wave', units: [['sub', 2]], at: [0.3, 0.85] }] },
    { when: { k: 'time', s: 150 }, every: 120, until: { k: 'done', id: 'subs' }, do: [{ a: 'wave', units: [['levy', 4], ['brute', 1]], at: [0.62, 0.5] }] },
    { when: { k: 'done', id: 'subs' }, do: [{ a: 'say', text: 'The last wolf pack is on the bottom. The harbor is open.' }] },
  ],
};

const c6a: Mission = {
  id: 'c6a',
  side: CONCORD,
  n: 6,
  title: 'Skyfall',
  place: 'Saltmarsh Flats, the coast road',
  briefing: [
    'Scouts report Dominion Airships, huge armored balloons that drop bombs, moving towards the coast road. Your base is right under their path.',
    'You have an Air command now. Skyguard batteries and Skyguard tanks shoot down aircraft. Nothing else will touch an Airship.',
    'Bring down the fleet before it flattens the base.',
  ],
  hint: 'Build Skyguard batteries round your base and keep Skyguard tanks with your army.',
  map: 'skirmish',
  setup: {
    home: [0.25, 0.3],
    enemy: [0.76, 0.76],
    start: [
      ['light', 3],
      ['skyguard', 2],
      ['inf', 4],
    ],
    base: ['yard', 'power', 'power', 'power', 'barracks', 'refinery', 'factory', 'radar'],
    credits: 4000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'radar', 'aa', 'pillbox', 'tower', 'wall', 'depot', 'inf', 'gren', 'rocket', 'eng', 'buggy', 'light', 'apc', 'hauler', 'skyguard', 'arty', 'jet'],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'factory', 'refinery', 'radar', 'coil', 'fbunk'], army: [['brute', 3], ['levy', 6], ['flak', 2]] },
    derricks: false,
  },
  objectives: [
    { id: 'ships', text: 'Shoot down 5 Airships', when: { k: 'killed', n: 5, kinds: ['airship'] } },
    { id: 'base', text: 'Destroy the Dominion airfield', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'lost', kinds: ['yard'] }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'They will come from the south-east. Get Skyguard batteries up.' }] },
    { when: { k: 'time', s: 120 }, do: [{ a: 'say', text: 'Airship sighted!' }, { a: 'wave', units: [['airship', 1]], at: [0.7, 0.7] }] },
    { when: { k: 'time', s: 240 }, every: 110, until: { k: 'done', id: 'ships' }, do: [{ a: 'wave', units: [['airship', 1], ['brute', 2], ['levy', 3]], at: [0.68, 0.62] }] },
    { when: { k: 'done', id: 'ships' }, do: [{ a: 'say', text: 'The sky is clear. Well done, Commander.' }] },
  ],
};

const c6b: Mission = {
  id: 'c6b',
  side: CONCORD,
  n: 6,
  title: 'Night Run',
  place: 'Gull Islet, in the outer sound',
  briefing: [
    'The Airships are being built and launched from Gull Islet. Hit the factory before they can fly.',
    'You go in light: a strike force and no base. Destroy their Tank works and their Radar station, then hold until we pull you out.',
  ],
  hint: 'Artillery outranges their Arc coils. Shell the defenses before your tanks go in.',
  map: 'islet',
  setup: {
    home: [0.37, 0.5],
    enemy: [0.63, 0.5],
    start: [
      ['light', 5],
      ['arty', 3],
      ['inf', 6],
      ['gren', 3],
      ['eng', 1],
    ],
    credits: 0,
    tech: [],
    foe: { base: ['yard', 'power', 'power', 'power', 'barracks', 'factory', 'radar', 'refinery', 'coil', 'coil', 'fbunk', 'fbunk'], army: [['brute', 3], ['levy', 6], ['flamer', 2], ['flak', 1]] },
    derricks: false,
  },
  objectives: [
    { id: 'works', text: 'Destroy the Tank works and the Radar station', when: { k: 'destroy', kinds: ['factory', 'radar'] } },
    { id: 'all', text: 'Destroy the whole base', when: { k: 'destroyAll' }, bonus: true },
  ],
  triggers: [
    { when: { k: 'time', s: 1 }, do: [{ a: 'reveal', at: [0.63, 0.5], r: 120 }, { a: 'say', text: 'Their base is east along the beach.' }] },
    { when: { k: 'time', s: 200 }, do: [{ a: 'reinforce', units: [['light', 2], ['rocket', 3]], at: [0.37, 0.5], text: 'A second landing craft is ashore.' }] },
    { when: { k: 'done', id: 'works' }, do: [{ a: 'say', text: 'Their factory is burning. No more Airships from this island.' }] },
  ],
};

const c7: Mission = {
  id: 'c7',
  side: CONCORD,
  n: 7,
  title: 'Long Night',
  place: 'Lakelands, inland',
  briefing: [
    'The Dominion has thrown everything at the inland lakes. Your base is the last thing between them and the coast cities.',
    'Your Tech lab is up: Lumen towers, Bastion tanks and Lumen tanks are yours. Use them.',
    'Hold for fifteen minutes. Relief is coming, but not before.',
  ],
  hint: 'Lumen towers next to each other add their beams together. Build them in groups.',
  map: 'lakes',
  setup: {
    home: [0.24, 0.3],
    enemy: [0.49, 0.3],
    start: [
      ['heavy', 2],
      ['light', 4],
      ['skyguard', 2],
      ['inf', 6],
      ['rocket', 3],
    ],
    base: ['yard', 'power', 'power', 'power', 'power', 'barracks', 'refinery', 'factory', 'radar', 'lab', 'tower', 'pillbox'],
    credits: 6000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'radar', 'lab', 'depot', 'aa', 'prism', 'pillbox', 'tower', 'wall', 'inf', 'gren', 'rocket', 'eng', 'buggy', 'light', 'apc', 'hauler', 'skyguard', 'arty', 'heavy', 'lumen', 'jet'],
    foe: { base: ['yard', 'power', 'power', 'power', 'barracks', 'factory', 'refinery', 'radar', 'coil', 'coil', 'fbunk'], army: [['brute', 4], ['levy', 8], ['flak', 2]] },
    derricks: false,
  },
  objectives: [
    { id: 'hold', text: 'Hold out for 15 minutes', when: { k: 'time', s: 900 } },
    { id: 'base', text: 'Destroy the Dominion forward base to the east', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'lost', kinds: ['yard'] }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Their forward base is east of you. Expect them from there.' }] },
    { when: { k: 'time', s: 60 }, every: 80, until: { k: 'time', s: 840 }, do: [{ a: 'wave', units: [['brute', 2], ['levy', 4], ['flamer', 2]], at: [0.38, 0.3] }] },
    { when: { k: 'time', s: 200 }, every: 150, until: { k: 'time', s: 840 }, do: [{ a: 'wave', units: [['airship', 1], ['arctank', 1], ['shock', 2]], at: [0.36, 0.42] }] },
    { when: { k: 'time', s: 420 }, do: [{ a: 'say', text: 'Halfway. Two Bastion tanks are coming up from the coast.' }, { a: 'reinforce', units: [['heavy', 2]], at: [0.14, 0.3] }] },
    { when: { k: 'time', s: 600 }, every: 120, until: { k: 'time', s: 840 }, do: [{ a: 'wave', units: [['jugg', 1], ['brute', 2], ['flak', 1], ['levy', 4]], at: [0.38, 0.22] }] },
    { when: { k: 'done', id: 'hold' }, do: [{ a: 'say', text: 'Dawn, and the relief column is here. You held, Commander.' }] },
  ],
};

const c8: Mission = {
  id: 'c8',
  side: CONCORD,
  n: 8,
  title: 'Ashfall',
  place: 'The Equator, the Dominion heartland',
  briefing: [
    'This is it. The Dominion capital sits across the equator belt, and the Overseer is inside it.',
    'You have an MCU, a full army and everything we can build. They have everything they have left.',
    'Take the capital. End the war.',
  ],
  hint: 'They will attack early and often. Get a Refinery and defenses up before you push.',
  map: 'ring',
  setup: {
    home: [0.25, 0.5],
    enemy: [0.56, 0.5],
    start: [
      ['mcv', 1],
      ['light', 4],
      ['heavy', 2],
      ['skyguard', 2],
      ['arty', 2],
      ['inf', 6],
      ['rocket', 3],
      ['eng', 1],
    ],
    credits: 8000,
    enemyCredits: 10000,
    foe: { base: ['yard', 'power', 'power', 'power', 'power', 'barracks', 'factory', 'refinery', 'refinery', 'radar', 'lab', 'coil', 'coil', 'coil', 'fbunk', 'fbunk', 'aa'], army: [['jugg', 2], ['brute', 4], ['arctank', 2], ['flak', 2], ['levy', 8], ['shock', 3], ['airship', 1]] },
    derricks: true,
  },
  bot: { level: 'normal', tune: { firstAttack: 300, every: 150 } },
  objectives: [{ id: 'capital', text: 'Destroy the Dominion capital', when: { k: 'destroyAll' } }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Deploy the MCU and build up. Their capital is east along the belt.' }] },
    { when: { k: 'time', s: 480 }, do: [{ a: 'reinforce', units: [['heavy', 2], ['lumen', 2]], at: [0.2, 0.5], text: 'The coast cities have sent their last tanks. Make them count.' }] },
  ],
};

// ---------- The Dominion, missions 4 to 8 ----------

const d4: Mission = {
  id: 'd4',
  side: DOMINION,
  n: 4,
  title: 'The Coil Wakes',
  place: 'Saltmarsh Flats, the dunes',
  briefing: [
    'Our engineers have raised the first great Arc coil on the Flats. While it charges, it is helpless.',
    'The Concord know it. They will throw everything at it for the next eight minutes.',
    'Keep the coil standing. When it wakes, nothing on the coast will stand against us.',
  ],
  hint: 'Flame bunkers stop soldiers. Brute tanks stop tanks. Keep both near the coil.',
  map: 'skirmish',
  setup: {
    home: [0.25, 0.3],
    enemy: [0.76, 0.76],
    start: [
      ['brute', 3],
      ['flak', 1],
      ['levy', 6],
      ['flamer', 2],
    ],
    base: ['yard', 'power', 'power', 'barracks', 'refinery', 'factory', 'coil'],
    credits: 4000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'fbunk', 'wall', 'depot', 'levy', 'flamer', 'flaker', 'eng', 'brute', 'flak', 'hauler'],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'factory', 'refinery', 'tower', 'pillbox'], army: [['light', 3], ['inf', 6]] },
    derricks: false,
  },
  objectives: [
    { id: 'hold', text: 'Keep the Arc coil standing for 8 minutes', when: { k: 'time', s: 480 } },
    { id: 'base', text: 'Destroy the Concord base', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'lost', kinds: ['coil'] }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'The coil is charging. They come from the south-east.' }] },
    { when: { k: 'time', s: 50 }, every: 70, until: { k: 'time', s: 440 }, do: [{ a: 'wave', units: [['light', 2], ['inf', 4], ['gren', 1]], at: [0.6, 0.6] }] },
    { when: { k: 'time', s: 180 }, every: 120, until: { k: 'time', s: 440 }, do: [{ a: 'wave', units: [['arty', 2], ['rocket', 3]], at: [0.62, 0.42] }] },
    { when: { k: 'time', s: 300 }, do: [{ a: 'say', text: 'Their Kestrel copters are coming. Flak!' }, { a: 'wave', units: [['heli', 2]], at: [0.7, 0.5] }] },
    { when: { k: 'done', id: 'hold' }, do: [{ a: 'say', text: 'The coil is awake. Listen to it sing.' }] },
  ],
};

const d5: Mission = {
  id: 'd5',
  side: DOMINION,
  n: 5,
  title: 'Undertow',
  place: 'Twin Isles, the eastern island',
  briefing: [
    'The Concord fleet guards the Twin Isles. While it sails, our island is cut off.',
    'Build a Naval yard and Submarines. Under the water only their Destroyers can find you. Surface, strike, and dive.',
    'Sink their warships and the islands are ours.',
  ],
  hint: 'A Submarine has to surface to fire. Strike their Destroyers in packs so they cannot pick you off one at a time.',
  map: 'twins',
  setup: {
    home: [0.74, 0.5],
    enemy: [0.26, 0.5],
    start: [
      ['brute', 2],
      ['levy', 5],
      ['flaker', 2],
    ],
    base: ['yard', 'power', 'power', 'barracks', 'refinery', 'factory'],
    credits: 5000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'navy', 'fbunk', 'coil', 'wall', 'levy', 'flamer', 'flaker', 'eng', 'brute', 'flak', 'hauler', 'sub', 'otter'],
    foe: { base: ['yard', 'power', 'power', 'barracks', 'factory', 'pillbox', 'tower'], army: [['light', 2], ['inf', 6]] },
    derricks: false,
  },
  objectives: [
    { id: 'navy', text: 'Build a Naval yard', when: { k: 'have', kinds: ['navy'] } },
    { id: 'ships', text: 'Sink 6 Concord warships', when: { k: 'killed', n: 6, kinds: ['destroyer', 'cruiser'] } },
    { id: 'base', text: 'Destroy the Concord base on the western island', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'lost', kinds: ['yard'] }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Build the Naval yard on the water beside the base.' }] },
    { when: { k: 'time', s: 90 }, every: 80, until: { k: 'done', id: 'ships' }, do: [{ a: 'wave', units: [['destroyer', 2]], at: [0.7, 0.15] }] },
    { when: { k: 'time', s: 200 }, every: 140, until: { k: 'done', id: 'ships' }, do: [{ a: 'wave', units: [['light', 2], ['inf', 3]], at: [0.38, 0.5] }] },
    { when: { k: 'done', id: 'ships' }, do: [{ a: 'say', text: 'Their fleet is on the bottom. The islands are ours.' }] },
  ],
};

const d6a: Mission = {
  id: 'd6a',
  side: DOMINION,
  n: 6,
  title: 'Iron Sky',
  place: 'Brookside, the Concord rear',
  briefing: [
    'The Overseer has given you the first Airship squadron. Let the coast see what is coming.',
    'Their Air command and Tech lab are behind the lines at Brookside. Fly over the defenses and bomb them flat.',
    'Watch for Skyguard batteries. Send the tanks in first to clear them.',
  ],
  hint: 'Select an Airship and tap a building. It drifts there over anything and drops its bombs.',
  map: 'brook',
  setup: {
    home: [0.76, 0.6],
    enemy: [0.24, 0.42],
    start: [
      ['airship', 3],
      ['brute', 4],
      ['flak', 2],
      ['levy', 6],
    ],
    credits: 0,
    tech: [],
    foe: { base: ['yard', 'power', 'power', 'power', 'barracks', 'factory', 'refinery', 'radar', 'lab', 'aa', 'aa', 'tower', 'pillbox'], army: [['light', 4], ['skyguard', 2], ['inf', 6], ['rocket', 3]] },
    derricks: false,
  },
  objectives: [
    { id: 'air', text: 'Destroy the Air command and the Tech lab', when: { k: 'destroy', kinds: ['radar', 'lab'] } },
    { id: 'aa', text: 'Destroy every Skyguard battery', when: { k: 'destroy', kinds: ['aa'] }, bonus: true },
  ],
  triggers: [
    { when: { k: 'time', s: 1 }, do: [{ a: 'reveal', at: [0.24, 0.42], r: 120 }, { a: 'say', text: 'Their base is west, over the stream.' }] },
    { when: { k: 'time', s: 180 }, do: [{ a: 'reinforce', units: [['airship', 2], ['brute', 2]], at: [0.76, 0.6], text: 'Two more Airships have arrived from the factory.' }] },
  ],
};

const d6b: Mission = {
  id: 'd6b',
  side: DOMINION,
  n: 6,
  title: 'Scorched Earth',
  place: 'Lakelands, the ore country',
  briefing: [
    'The coast runs on ore from the lakes. Three Concord refineries feed it.',
    'Take a strike force, find each refinery and burn it to the ground. No base, no mercy.',
  ],
  hint: 'Scorch tanks and Flame troopers set buildings alight. Keep the Brutes in front to take the fire.',
  map: 'lakes',
  setup: {
    home: [0.24, 0.3],
    enemy: [0.4, 0.42],
    start: [
      ['brute', 5],
      ['scorch', 2],
      ['flak', 2],
      ['flamer', 4],
      ['levy', 6],
    ],
    credits: 0,
    tech: [],
    foe: { base: ['refinery', 'power', 'pillbox', 'tower'], army: [['light', 2], ['inf', 4]] },
    outposts: [
      { at: [0.38, 0.18], base: ['refinery', 'power', 'pillbox'], army: [['inf', 4], ['rocket', 2]] },
      { at: [0.5, 0.3], base: ['refinery', 'power', 'tower', 'pillbox'], army: [['light', 2], ['inf', 4]] },
    ],
    derricks: false,
  },
  objectives: [{ id: 'ref', text: 'Destroy all three Concord refineries', when: { k: 'destroy', kinds: ['refinery'] } }],
  triggers: [
    { when: { k: 'time', s: 1 }, do: [{ a: 'say', text: 'Scouts have marked all three refineries. East of you.' }, { a: 'reveal', at: [0.38, 0.18], r: 100 }, { a: 'reveal', at: [0.4, 0.42], r: 100 }, { a: 'reveal', at: [0.5, 0.3], r: 100 }] },
    { when: { k: 'time', s: 240 }, do: [{ a: 'reinforce', units: [['brute', 2], ['flamer', 3]], at: [0.24, 0.3], text: 'More fire for the lakes.' }] },
    { when: { k: 'time', s: 300 }, do: [{ a: 'wave', units: [['light', 3], ['arty', 1]], at: [0.56, 0.4] }] },
  ],
};

const d7: Mission = {
  id: 'd7',
  side: DOMINION,
  n: 7,
  title: 'The Lighthouse',
  place: 'Highlands, the coast watch',
  briefing: [
    'The Concord watch the whole coast from the Lighthouse, a fortress with an Air command and a Satellite uplink.',
    'Your Tech lab is ready. Juggernauts and Airships are yours. Build a base, then break the fortress.',
    'Bring down the uplink and the Air command, and the coast is blind.',
  ],
  hint: 'Juggernauts are slow but nearly unstoppable. Arc tanks deal with their Bastions.',
  map: 'high',
  setup: {
    home: [0.24, 0.3],
    enemy: [0.42, 0.3],
    start: [
      ['mcv', 1],
      ['brute', 4],
      ['arctank', 2],
      ['flak', 2],
      ['levy', 6],
      ['shock', 2],
    ],
    credits: 7000,
    enemyCredits: 8000,
    tech: ['power', 'barracks', 'refinery', 'silo', 'factory', 'dradar', 'lab', 'depot', 'aa', 'fbunk', 'coil', 'wall', 'levy', 'flamer', 'flaker', 'shock', 'eng', 'brute', 'flak', 'hauler', 'scorch', 'arctank', 'jugg', 'airship'],
    foe: { base: ['yard', 'power', 'power', 'power', 'barracks', 'factory', 'refinery', 'radar', 'lab', 'uplink', 'prism', 'prism', 'tower', 'tower', 'pillbox', 'aa'], army: [['heavy', 2], ['light', 4], ['skyguard', 2], ['inf', 6], ['rocket', 3]] },
    derricks: true,
  },
  bot: { level: 'normal', tune: { firstAttack: 360, every: 180 } },
  objectives: [
    { id: 'eyes', text: 'Destroy the Satellite uplink and the Air command', when: { k: 'destroy', kinds: ['uplink', 'radar'] } },
    { id: 'all', text: 'Destroy the whole fortress', when: { k: 'destroyAll' }, bonus: true },
  ],
  lose: [{ k: 'wiped' }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Deploy and build. The Lighthouse is east of you.' }] },
    { when: { k: 'time', s: 420 }, do: [{ a: 'reinforce', units: [['jugg', 1], ['brute', 2]], at: [0.18, 0.3], text: 'The Overseer sends a Juggernaut. Do not waste it.' }] },
  ],
};

const d8: Mission = {
  id: 'd8',
  side: DOMINION,
  n: 8,
  title: 'Last Light',
  place: 'The Equator, Concord command',
  briefing: [
    'Concord command sits across the equator belt. General Voss is inside.',
    'You have a Foundry vehicle, our best army and everything the Dominion can build.',
    'Burn it all. Halcyon is ours.',
  ],
  hint: 'They will attack early and often. Get an Ore smelter and defenses up before you push.',
  map: 'ring',
  setup: {
    home: [0.25, 0.5],
    enemy: [0.56, 0.5],
    start: [
      ['mcv', 1],
      ['brute', 5],
      ['arctank', 2],
      ['flak', 2],
      ['levy', 6],
      ['shock', 3],
    ],
    credits: 8000,
    enemyCredits: 10000,
    foe: { base: ['yard', 'power', 'power', 'power', 'power', 'barracks', 'factory', 'refinery', 'refinery', 'radar', 'lab', 'uplink', 'prism', 'prism', 'tower', 'tower', 'pillbox', 'pillbox', 'aa'], army: [['heavy', 3], ['light', 4], ['lumen', 2], ['skyguard', 2], ['arty', 2], ['inf', 8], ['rocket', 4]] },
    derricks: true,
  },
  bot: { level: 'normal', tune: { firstAttack: 300, every: 150 } },
  objectives: [{ id: 'hq', text: 'Destroy Concord command', when: { k: 'destroyAll' } }],
  triggers: [
    { when: { k: 'time', s: 2 }, do: [{ a: 'say', text: 'Deploy and build. Their command is east along the belt.' }] },
    { when: { k: 'time', s: 480 }, do: [{ a: 'reinforce', units: [['airship', 2], ['jugg', 1]], at: [0.2, 0.5], text: 'The Overseer sends the last of the Airship fleet.' }] },
  ],
};

export const CAMPAIGNS: Campaign[] = [
  {
    side: CONCORD,
    title: 'Hold the Coast',
    blurb: 'Defend the settled coast of Halcyon against the Dominion uprising.',
    commander: VOSS,
    missions: [c1, c2, c3, c4, c5, c6a, c6b, c7, c8],
  },
  {
    side: DOMINION,
    title: 'Embers Rising',
    blurb: 'Take the ore coast for the Dominion, by fire and lightning.',
    commander: KADE,
    missions: [d1, d2, d3, d4, d5, d6a, d6b, d7, d8],
  },
];

export const campaignOf = (side: number): Campaign => CAMPAIGNS.find((c) => c.side === side) ?? CAMPAIGNS[0];
export const missionById = (id: string): Mission | undefined => CAMPAIGNS.flatMap((c) => c.missions).find((m) => m.id === id);

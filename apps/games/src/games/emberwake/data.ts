// Emberwake's numbers and words: the eight Lightbearer roles, the Umbral Legion, the quest line and the story.
// No DOM here, so the host's sim (and the headless check) can use it.

export const MAX_PLAYERS = 8;

export type Special = 'wall' | 'volley' | 'nova' | 'song' | 'turret' | 'dash' | 'roots' | 'howl';

export interface Role {
  id: string;
  name: string;
  icon: string;
  color: string;
  about: string;
  /** Basic attack: melee (reach in meters) or a shot (speed in m/s). */
  melee: boolean;
  dmg: number;
  cd: number;
  reach: number;
  speed: number;
  splash: number;
  slow: number;
  hp: number;
  special: Special;
  specialName: string;
  specialAbout: string;
  specialCd: number;
  weapon: 'sword' | 'bow' | 'staff' | 'lute' | 'crossbow' | 'fists' | 'thorn' | 'claws';
}

export const ROLES: Role[] = [
  { id: 'knight', name: 'Knight', icon: '🛡️', color: '#3c7be0', about: 'Sword and shield. Tough, and keeps the Legion busy.', melee: true, dmg: 26, cd: 0.5, reach: 2.6, speed: 0, splash: 0, slow: 0, hp: 160, special: 'wall', specialName: 'Shield Wall', specialAbout: 'Take half damage for 5 seconds and pull every enemy nearby onto you.', specialCd: 14, weapon: 'sword' },
  { id: 'ranger', name: 'Ranger', icon: '🏹', color: '#3cb85a', about: 'A longbow that hits hard from far away.', melee: false, dmg: 22, cd: 0.55, reach: 0, speed: 46, splash: 0, slow: 0, hp: 110, special: 'volley', specialName: 'Volley', specialAbout: 'Shoot 7 arrows in a fan.', specialCd: 8, weapon: 'bow' },
  { id: 'mage', name: 'Mage', icon: '🔮', color: '#9a5ae0', about: 'Throws balls of sunlight that burst on hit.', melee: false, dmg: 18, cd: 0.7, reach: 0, speed: 24, splash: 2.6, slow: 0, hp: 100, special: 'nova', specialName: 'Starburst', specialAbout: 'A blast of light all around you.', specialCd: 10, weapon: 'staff' },
  { id: 'bard', name: 'Bard', icon: '🪕', color: '#f0c43a', about: 'Plays notes that hurt shadows and heals the team.', melee: false, dmg: 13, cd: 0.4, reach: 0, speed: 30, splash: 0, slow: 0, hp: 110, special: 'song', specialName: 'Hearthsong', specialAbout: 'Heal everyone near you and get downed friends back up.', specialCd: 12, weapon: 'lute' },
  { id: 'tinker', name: 'Tinker', icon: '⚙️', color: '#f08a3a', about: 'A fast crossbow and little clockwork helpers.', melee: false, dmg: 11, cd: 0.25, reach: 0, speed: 40, splash: 0, slow: 0, hp: 115, special: 'turret', specialName: 'Spark Turret', specialAbout: 'Put down a turret that shoots for 18 seconds.', specialCd: 16, weapon: 'crossbow' },
  { id: 'monk', name: 'Monk', icon: '👊', color: '#e0443c', about: 'Super fast punches and a dashing strike.', melee: true, dmg: 14, cd: 0.22, reach: 2.2, speed: 0, splash: 0, slow: 0, hp: 130, special: 'dash', specialName: 'Comet Dash', specialAbout: 'Dash forward and hit everything in your way.', specialCd: 6, weapon: 'fists' },
  { id: 'druid', name: 'Druid', icon: '🌿', color: '#2fbfb0', about: 'Thorn darts that slow enemies down.', melee: false, dmg: 15, cd: 0.5, reach: 0, speed: 34, splash: 0, slow: 2.5, hp: 115, special: 'roots', specialName: 'Rootsnare', specialAbout: 'Roots grab every enemy near you so they can\'t move.', specialCd: 13, weapon: 'thorn' },
  { id: 'beastkin', name: 'Beastkin', icon: '🐺', color: '#8a5a2b', about: 'Wolf-friend with claws that hit everything in front.', melee: true, dmg: 20, cd: 0.42, reach: 2.8, speed: 0, splash: 0, slow: 0, hp: 140, special: 'howl', specialName: 'Pack Howl', specialAbout: 'Everyone near you hits 50% harder for 8 seconds.', specialCd: 15, weapon: 'claws' },
];

// ---------- the Umbral Legion ----------
export const EK = { shade: 0, wisp: 1, brute: 2, king: 3, chain: 4 } as const;
export interface EnemyKind { name: string; hp: number; dmg: number; speed: number; reach: number; cd: number; ranged: boolean; embers: number; xp: number; size: number }
export const ENEMIES: EnemyKind[] = [
  { name: 'Shade', hp: 60, dmg: 9, speed: 3.6, reach: 1.7, cd: 1.1, ranged: false, embers: 3, xp: 10, size: 1 },
  { name: 'Wisp Archer', hp: 42, dmg: 8, speed: 3.0, reach: 22, cd: 2.2, ranged: true, embers: 4, xp: 12, size: 0.9 },
  { name: 'Gloom Brute', hp: 340, dmg: 24, speed: 2.4, reach: 2.6, cd: 1.8, ranged: false, embers: 18, xp: 50, size: 1.9 },
  { name: 'The Umbral King', hp: 4000, dmg: 30, speed: 0, reach: 0, cd: 0, ranged: true, embers: 200, xp: 600, size: 5 },
  { name: 'Moon Chain', hp: 700, dmg: 0, speed: 0, reach: 0, cd: 0, ranged: false, embers: 30, xp: 60, size: 1 },
];

// ---------- leveling ----------
export const xpFor = (lv: number) => 80 + lv * 60;
export const levelHp = (role: Role, lv: number) => role.hp + (lv - 1) * 12;
export const levelDmg = (lv: number) => 1 + (lv - 1) * 0.07;

// ---------- the day and night ----------
/** Solenne is sick: every day is shorter than it should be. Each shrine you light gives some daylight back. */
export const dayLength = (night: number, shrines: number, done: boolean) =>
  done ? 360 : night === 0 ? 260 : Math.max(110, 170 - night * 12) + shrines * 45;
export const NIGHT_SECS = 95;
export const DAWN_SECS = 6;

export const nightCount = (night: number, players: number) => Math.round((9 + night * 4) * (1 + 0.55 * (players - 1)));
export const enemyHpScale = (players: number) => 1 + 0.35 * (players - 1);

// ---------- peace: farming and cooking ----------
export const GROW_SECS = 40;
export const RECIPES = [
  { id: 'pie', name: 'Pumpkin Pie', icon: '🥧', cost: 1, about: 'Heals you to full.' },
  { id: 'stew', name: 'Ember Stew', icon: '🍲', cost: 3, about: 'Warms the whole team: +25% damage and slow healing for 3 minutes.' },
  { id: 'feast', name: 'Harvest Feast', icon: '🍗', cost: 6, about: 'The Hearth heals 500 and everyone is warmed for 5 minutes.' },
] as const;
export const WARM_SECS = 180;

// ---------- war: things to build at the Last Wall ----------
export const BALLISTA = { cost: 30, up: 60, range: 38, cd: 1.3, dmg: 34 };
export const PUMPKIN_LAMP = { cost: 2, r: 6.5, dps: 14 };
export const HEARTH_HP = 1500;

// ---------- party: the Lantern Relay ----------
export const RACE_SECS = 150;

// ---------- the story ----------
export interface Slide { img: 'e1' | 'e2' | 'e3' | 'e4'; title: string; text: string }

export const INTRO: Slide[] = [
  { img: 'e4', title: 'The sun is a dragon', text: 'The sun was never a star. It is Solenne, a great dragon of fire who circles the sky, and every morning her light wakes the world.' },
  { img: 'e3', title: 'The falling moon', text: 'A thousand years ago a moon fell toward the world. Solenne flew up and swallowed it to save everyone. Its cold has been putting out her fire ever since.' },
  { img: 'e2', title: 'The days get shorter', text: 'Now Solenne is dying. Every day is shorter than the last, and in the growing dark the Umbral Legion crawls out of the shadows to attack Emberhollow.' },
  { img: 'e1', title: 'The Lightbearers', text: 'The Last Lantern still holds a spark of her fire. Carry it to the three Ember Shrines, then to Solenne\'s Crater, and light her again before the final sunset.' },
];

export const ENDING: Slide[] = [
  { img: 'e4', title: 'The last chain breaks', text: 'The Umbral King was never a king. He is the spirit of the moon Solenne swallowed, trapped inside her for a thousand years, only trying to get home.' },
  { img: 'e1', title: 'Going home', text: 'Free at last, he rises into the night sky and becomes the moon again. The cold leaves Solenne, and the Last Lantern\'s spark lights her fire.' },
  { img: 'e2', title: 'Dawn', text: 'Solenne wakes and climbs into the sky. The days grow long again, and every night the moon shines down on Emberhollow, keeping watch over her.' },
];

export interface Quest { id: string; title: string; text: string }
export const QUESTS: Quest[] = [
  { id: 'arrive', title: 'The Last Lantern', text: 'Talk to Elder Maren by the Hearth in Emberhollow.' },
  { id: 'farm', title: 'Seeds of Light', text: 'Plant glowpumpkins in the garden and harvest 3.' },
  { id: 'cook', title: 'Warm Bellies', text: 'Cook Ember Stew at Pip\'s pot (3 pumpkins).' },
  { id: 'night', title: 'Hold the Last Wall', text: 'Night is coming. Build ballistas on the Wall and protect the Hearth until dawn.' },
  { id: 'shrines', title: 'The Three Shrines', text: 'Carry the Last Lantern to the three Ember Shrines and light them.' },
  { id: 'crater', title: 'Solenne\'s Crater', text: 'Bring the Lantern to the dragon\'s crater in the far north.' },
  { id: 'king', title: 'The Umbral King', text: 'Break the 4 Moon Chains to free the Umbral King.' },
  { id: 'done', title: 'A New Dawn', text: 'Solenne is lit! Explore, farm, cook and race. The Legion still comes at night.' },
];

export interface Line { who: string; text: string }
export const TALK: Record<string, Line[][]> = {
  // Elder Maren, one list of lines for each quest step
  maren: [
    [
      { who: 'Elder Maren', text: 'Lightbearers! You came. Look at the sky... the sun sets earlier every evening.' },
      { who: 'Elder Maren', text: 'Solenne, our sun-dragon, is sick. When the light goes out for good, the Umbral Legion will cover the world.' },
      { who: 'Elder Maren', text: 'This is the Last Lantern. It holds the final spark of her fire. Whoever carries it lights the way, and the shadows hate it.' },
      { who: 'Elder Maren', text: 'But a long road needs full bellies. Go to the garden and grow some glowpumpkins first.' },
    ],
    [{ who: 'Elder Maren', text: 'The garden is just past the Hearth. Press E on a patch to plant, and again when the pumpkin glows.' }],
    [{ who: 'Elder Maren', text: 'Good harvest! Take the pumpkins to Pip. Ember Stew makes a Lightbearer twice as brave.' }],
    [
      { who: 'Elder Maren', text: 'Do you hear the horns? Night comes fast now. The Legion will march on the Last Wall.' },
      { who: 'Elder Maren', text: 'Spend embers to build ballistas on the Wall, and pumpkins for Pumpkin Lamps at the gate. Shadows burn in their light.' },
    ],
    [
      { who: 'Elder Maren', text: 'You held the wall! Now the real journey begins.' },
      { who: 'Elder Maren', text: 'Three Ember Shrines still stand in the ruined kingdoms: Dawn in the west, Embers on the eastern mesa, and the Hollow in the north.' },
      { who: 'Elder Maren', text: 'Climb anything. Hold Space in the air to glide. Light all three, and Solenne may live long enough for you to reach her.' },
    ],
    [{ who: 'Elder Maren', text: 'All three shrines burn! Their light has opened the way. Go north, to Solenne\'s Crater. Be brave, little lights.' }],
    [{ who: 'Elder Maren', text: 'The Umbral King... I always wondered why he never left her. Free him, but don\'t lose her.' }],
    [{ who: 'Elder Maren', text: 'Look at that sunrise. You did it. Every night the moon will watch over us now. Thank you, Lightbearers.' }],
  ],
  pip: [[
    { who: 'Pip the Cook', text: 'Hungry? Bring me glowpumpkins and I\'ll cook something warm. Stew for the whole team, if you bring three!' },
  ]],
  tula: [[
    { who: 'Tula', text: 'Harvest Night is the best night of the year! Want to run the Lantern Relay? Through every ring, fastest Lightbearer wins.' },
  ]],
  bram: [[
    { who: 'Old Bram', text: 'I\'ve stood on this wall for forty winters. The Legion gets bolder every night. Build those ballistas, young one.' },
  ]],
};

export const SHRINE_NAMES = ['Shrine of Dawn', 'Shrine of Embers', 'Shrine of the Hollow'];

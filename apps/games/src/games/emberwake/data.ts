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
export const EK = { shade: 0, wisp: 1, brute: 2, king: 3, chain: 4, heart: 5, hound: 6, moth: 7, mender: 8, stag: 9, toad: 10, owl: 11 } as const;
export interface EnemyKind { name: string; hp: number; dmg: number; speed: number; reach: number; cd: number; ranged: boolean; xp: number; size: number }
export const ENEMIES: EnemyKind[] = [
  { name: 'Shade', hp: 60, dmg: 9, speed: 3.6, reach: 1.7, cd: 1.1, ranged: false, xp: 10, size: 1 },
  { name: 'Wisp Archer', hp: 42, dmg: 8, speed: 3.0, reach: 22, cd: 2.2, ranged: true, xp: 12, size: 0.9 },
  { name: 'Gloom Brute', hp: 340, dmg: 24, speed: 2.4, reach: 2.6, cd: 1.8, ranged: false, xp: 50, size: 1.9 },
  { name: 'The Umbral King', hp: 4000, dmg: 30, speed: 0, reach: 0, cd: 0, ranged: true, xp: 600, size: 5 },
  { name: 'Moon Chain', hp: 700, dmg: 0, speed: 0, reach: 0, cd: 0, ranged: false, xp: 60, size: 1 },
  { name: 'Gloom Heart', hp: 900, dmg: 0, speed: 0, reach: 0, cd: 0, ranged: false, xp: 150, size: 2.2 },
  { name: 'Gloom Hound', hp: 48, dmg: 8, speed: 7.4, reach: 1.7, cd: 0.9, ranged: false, xp: 12, size: 0.8 },
  { name: 'Dusk Moth', hp: 36, dmg: 10, speed: 6, reach: 1.8, cd: 1.8, ranged: false, xp: 14, size: 0.7 },
  { name: 'Mender', hp: 80, dmg: 6, speed: 3, reach: 16, cd: 2.8, ranged: true, xp: 26, size: 1 },
  { name: 'The Umbral Stag', hp: 3600, dmg: 26, speed: 4.6, reach: 0, cd: 0, ranged: false, xp: 420, size: 2.6 },
  { name: 'The Mire Toad', hp: 4400, dmg: 28, speed: 2.5, reach: 0, cd: 0, ranged: false, xp: 420, size: 2.7 },
  { name: 'The Ash Owl', hp: 3800, dmg: 22, speed: 9, reach: 0, cd: 0, ranged: true, xp: 420, size: 2.3 },
];
/** Things that don't walk around like the rest of the Legion: the King, his chains, the Gloom Hearts. */
export const isFixed = (k: number) => k === EK.king || k === EK.chain || k === EK.heart;
export const isBeast = (k: number) => k >= EK.stag;

/** Now and then a shadow is special. The number travels in the snapshots. */
export const ELITES = [
  { name: '', color: '', hp: 1, about: '' },
  { name: 'Swift', color: '#6ae0ff', hp: 1.8, about: 'fast' },
  { name: 'Giant', color: '#ff7a5a', hp: 3.4, about: 'huge and strong' },
  { name: 'Splitting', color: '#9aff7a', hp: 1.8, about: 'bursts into hounds' },
  { name: 'Shielded', color: '#ffe066', hp: 2, about: 'takes half damage until it\'s in the light' },
] as const;

/** The three great beasts the Legion caught. Beat one and its shadow falls off, and it gives everyone a gift. */
export const BEASTS = [
  { k: EK.stag, icon: '🦌', name: 'The Umbral Stag', tip: 'It charges in a straight line. Get it to crash into something!', gift: 'Stag\'s gift: sprint faster, and never get tired from it.' },
  { k: EK.toad, icon: '🐸', name: 'The Mire Toad', tip: 'Get out of the circle before it lands.', gift: 'Toad\'s gift: everyone jumps much higher.' },
  { k: EK.owl, icon: '🦉', name: 'The Ash Owl', tip: 'It\'s dizzy after a dive. That\'s your chance!', gift: 'Owl\'s gift: press jump while you glide to flap up into the air.' },
] as const;

/** After the ending, Maren can call a New Dawn: the grey comes back, stronger every time. */
export const dawnHp = (d: number) => 1 + 0.55 * d;
export const dawnDmg = (d: number) => 1 + 0.3 * d;
export const dawnXp = (d: number) => 1 + 0.4 * d;

// ---------- leveling ----------
export const xpFor = (lv: number) => 80 + lv * 60;
export const levelHp = (role: Role, lv: number) => role.hp + (lv - 1) * 12;
export const levelDmg = (lv: number) => 1 + (lv - 1) * 0.07;
export const enemyHpScale = (players: number) => 1 + 0.35 * (players - 1);

// ---------- painting the world ----------
/** How far your own lantern paints color as you walk (and glide). */
export const TRAIL_R = 5;
/** How far a lit Ember Lamp brings the color back. */
export const LAMP_R = 32;
/** A broken Gloom Heart floods this much with color. */
export const HEART_R = 36;
/** Down? You get back up at the nearest lamp after this many seconds (or right away if a friend helps). */
export const RESPAWN_SECS = 4;

// ---------- day and night ----------
/** Tim: "day should be 2 times longer ... night should be normal": twice the first version's day (260 seconds), and
 *  its night (95 seconds). Night isn't a countdown: more shadows come out in the grey and the sky goes dark. */
export const DAY_SECS = 520;
export const NIGHT_SECS = 95;

// ---------- the story ----------
export interface Slide { img: 'e1' | 'e2' | 'e3' | 'e4'; title: string; text: string }

export const INTRO: Slide[] = [
  { img: 'e4', title: 'The sun is a dragon', text: 'The sun was never a star. It is Solenne, a great dragon of fire who circles the sky, and her light gives the world its colors.' },
  { img: 'e3', title: 'The falling moon', text: 'A thousand years ago a moon fell toward the world. Solenne flew up and swallowed it to save everyone. Its cold has been putting out her fire ever since.' },
  { img: 'e2', title: 'The grey', text: 'Now Solenne is fading, and the color is draining out of the world. Grass, flowers, rivers, all grey. In the grey, the Umbral Legion creeps out of the shadows.' },
  { img: 'e1', title: 'The Lightbearers', text: 'Every Lightbearer carries a lantern with a spark of her fire. Wherever you walk, the color comes back. Paint the world bright again, and carry the light to Solenne.' },
];

export const ENDING: Slide[] = [
  { img: 'e4', title: 'The last chain breaks', text: 'The Umbral King was never a king. He is the spirit of the moon Solenne swallowed, trapped inside her for a thousand years, only trying to get home.' },
  { img: 'e1', title: 'Going home', text: 'Free at last, he rises into the night sky and becomes the moon again. The cold leaves Solenne, and all the light you gathered rushes into her heart.' },
  { img: 'e2', title: 'Color', text: 'Solenne wakes and climbs into the sky, and the color pours back over the whole world. Every night the moon shines down on Emberhollow, keeping watch over her.' },
];

export interface Quest { id: string; title: string; text: string }
export const QUESTS: Quest[] = [
  { id: 'arrive', title: 'A Spark Each', text: 'Talk to Elder Maren by the Hearth in Emberhollow.' },
  { id: 'lamps', title: 'Bring Back the Color', text: 'Go out into the grey and light 3 Ember Lamps.' },
  { id: 'heart', title: 'The Gloom Hearts', text: 'Smash a Gloom Heart. Nothing can be lit near one.' },
  { id: 'shrines', title: 'The Three Shrines', text: 'Each Ember Shrine is guarded by a Gloom Heart. Smash it, then light the shrine.' },
  { id: 'crater', title: 'Solenne\'s Crater', text: 'Go to the dragon\'s crater in the far north.' },
  { id: 'king', title: 'The Umbral King', text: 'Break the 4 Moon Chains to free the Umbral King.' },
  { id: 'done', title: 'Paint It All', text: 'Solenne is lit! Paint the whole world, or ask Elder Maren for a New Dawn.' },
];

export interface Line { who: string; text: string }
export const TALK: Record<string, Line[][]> = {
  // Elder Maren, one list of lines for each quest step
  maren: [
    [
      { who: 'Elder Maren', text: 'Lightbearers! You came. Look around you... Emberhollow is the last place with any color left.' },
      { who: 'Elder Maren', text: 'Solenne, our sun-dragon, is fading. As her fire goes, the color goes with it, and the Umbral Legion lives in the grey.' },
      { who: 'Elder Maren', text: 'Hold out your lanterns. There... a spark of her fire for each of you. Wherever you walk, the color will follow.' },
      { who: 'Elder Maren', text: 'Out past the Wall are the old Ember Lamps. Light them and the color will come rushing back. Take your time. The grey isn\'t going anywhere.' },
    ],
    [{ who: 'Elder Maren', text: 'Look at the map (M): the lamps are the little flames. Shadows hate the light, so they burn where the color is bright.' }],
    [
      { who: 'Elder Maren', text: 'Those purple crystals are Gloom Hearts. They drink the light. Nothing can be lit near one.' },
      { who: 'Elder Maren', text: 'Smash one, and all the color it stole comes back at once.' },
    ],
    [
      { who: 'Elder Maren', text: 'Three Ember Shrines still stand: Dawn on a ruined tower in the west, Embers on the eastern mesa, and the Hollow in the north.' },
      { who: 'Elder Maren', text: 'Each has a Gloom Heart beside it. Climb anything, hold Space in the air to glide, and ride the warm air up.' },
    ],
    [{ who: 'Elder Maren', text: 'All three shrines burn! The mist over the crater is gone. Go north, to Solenne. Be brave, little lights.' }],
    [{ who: 'Elder Maren', text: 'The Umbral King... I always wondered why he never left her. Free him, but don\'t lose her.' }],
    [{ who: 'Elder Maren', text: 'Look at that sky. You did it. There\'s still grey out there, though. Paint it all, Lightbearers!' }],
  ],
  pip: [[
    { who: 'Pip', text: 'My mum painted the sign over the bakery. Bright red, with a yellow loaf. It went grey last winter, and she... she went out to find the old lamps and didn\'t come back.' },
    { who: 'Pip', text: 'If you light enough of them, maybe I\'ll see that red again. Maybe she\'ll see it too, wherever she is.' },
  ]],
  tula: [[
    { who: 'Tula', text: 'Want a tip? Your lantern paints as you glide, and it paints a lot wider than you\'d think. Jump off the Wall and swoop!' },
    { who: 'Tula', text: 'Splitting up paints the world way faster. Meet back at a lamp if you get in trouble.' },
  ]],
  bram: [[
    { who: 'Old Bram', text: 'Forty winters I stood on this wall. We built it to keep the Legion out. But walls don\'t stop the grey.' },
    { who: 'Old Bram', text: 'Light does. Go on. You young ones don\'t need a wall, you need to go out there.' },
  ]],
};

export const SHRINE_NAMES = ['Shrine of Dawn', 'Shrine of Embers', 'Shrine of the Hollow'];

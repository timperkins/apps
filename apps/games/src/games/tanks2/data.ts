// Tanks 2 Never-Ending Destruction: numbers and upgrade lists. Shared by the host's sim and every player's screen.
// Built on Tanks, with Tim's new page: a cooler map with fewer walls, more super upgrades, every super upgrade
// bringing normal upgrades with weird effects (the shop ones too), Body damage, sprint boosts, Grinder,
// Multi-shot giving 2 bullets at a time, and in Normal mode picking a super upgrade again powers it up.

/** World units per tile. */
export const TS = 20;
export const ARENA_TILES = 250;
export const TANK_R = 20;
export const MAX_PLAYERS = 10;

/** Zones: the space lobby and the two kinds of battle. */
export const LOBBY = 0, FFA = 1, TEAMS = 2;
export type Zone = typeof LOBBY | typeof FFA | typeof TEAMS;
export const ZONE_NAMES = ['Space', '1 Player', 'Team'];

/** Teams. -1 means everyone for themselves (1 Player). */
export const BLUE = 0, RED = 1;
export const TEAM_NAMES = ['Blue', 'Red'];
export const TEAM_COLORS = ['#2f7df6', '#e8413c'];
export const TEAM_DARK = ['#1a4fa8', '#9c2522'];

export const MAX_BOTS = 100;
export const DEFAULT_BOTS = 8;

/** "Normal" (Tim: "not messed up mode"): 1 super upgrade, and every time you get another you power it up.
 *  "Messed up": pick super upgrades again and again, more bullets every time. */
export type Mode = 'messed' | 'good';
export const MODES: { k: Mode; name: string; text: string }[] = [
  { k: 'good', name: 'Normal', text: 'Pick 1 super upgrade. Every 6 levels after that, power it up: you choose how.' },
  { k: 'messed', name: 'Messed up', text: 'Pick super upgrades again and again: more bullets every time.' },
];

// ---------- sprint (Tim's page: "5 times speed for half a second, or just dash forward. You can choose on settings.") ----------
export type SprintMode = 'turbo' | 'dash';
export const SPRINTS: { k: SprintMode; name: string; text: string }[] = [
  { k: 'turbo', name: '🚀 Turbo', text: '5× speed for half a second' },
  { k: 'dash', name: '💨 Dash', text: 'Zoom straight forward' },
];
/** Seconds to recharge (the Sprint recharge upgrade makes it shorter). */
export const SPRINT_CD = 4;
export const TURBO_TIME = 0.5, TURBO_MUL = 5;
export const DASH_TIME = 0.13, DASH_DIST = 250;

// ---------- what super upgrades and upgrades change ----------
/** Numbers marked × multiply (1 = no change); the rest add up. */
export interface Mod {
  /** × */ dmg?: number; reload?: number; bspeed?: number; size?: number; range?: number; hp?: number; speed?: number; blockMul?: number; xp?: number; body?: number; sprintCd?: number;
  /** extra healing per second, as a share of max health */
  regen?: number;
  count?: number; wide?: number; back?: number; side?: boolean; ring?: number;
  burn?: { dps: number; time: number; kind: 0 | 1 | 2 };
  slow?: { amt: number; time: number };
  stun?: number; seek?: boolean; turn?: number; pierce?: number; knock?: number;
  splash?: number; bounce?: number; split?: number; lifesteal?: number; chain?: number; ghost?: boolean;
  grow?: number; crit?: number; accel?: number; mine?: number; wave?: boolean; shield?: number;
  boomerang?: boolean; rail?: boolean; thorns?: number;
  // Tanks 2's weird effects
  /** Grinder: spinning blades on the tank; noGun takes the gun out completely. */
  grind?: boolean; noGun?: boolean;
  /** Bullets circle your tank for this many seconds before flying off. */
  orbit?: number;
  /** Hits pull the enemy toward you. */
  pull?: number;
  /** Every bullet is random: size, speed, look. */
  chaos?: boolean;
  /** Zaps the closest enemy this close to you, twice a second. */
  aura?: number;
  /** Every shot fires again a moment later (this many times). */
  echo?: number;
  /** Bullets split in two while flying (this many times). */
  splitter?: number;
  /** Bullets drop burning embers behind them. */
  trail?: number;
  /** Shooting blasts your tank backward. */
  recoil?: number;
  /** Bullets curve (turns per second): spirals. */
  curve?: number;
  /** Heal this share of your health when you destroy a tank. */
  feast?: number;
  /** Hitting something makes you drive faster for a moment (+this much). */
  rush?: number;
  /** When you're destroyed you explode (this × your health in damage). */
  deathBoom?: number;
  /** Fire: the flames get wider (doubling until they go all the way around, then they reach farther). */
  widen?: number;
}

const MUL: (keyof Mod)[] = ['dmg', 'reload', 'bspeed', 'size', 'range', 'hp', 'speed', 'blockMul', 'xp', 'body', 'sprintCd'];

// ---------- normal upgrades ----------
export type StatKey = string;
export interface StatDef { k: StatKey; name: string; icon: string; max: number; text: string; need?: SuperKey; per?: Mod }

const BASIC: StatDef[] = [
  { k: 'dmg', name: 'Damage', icon: '💥', max: 10, text: '+12% bullet damage' },
  { k: 'spd', name: 'Speed', icon: '💨', max: 10, text: '+6% tank speed' },
  { k: 'rate', name: 'Shooting speed', icon: '🔫', max: 10, text: 'Shoot 8% faster' },
  { k: 'bspd', name: 'Bullet speed', icon: '➡️', max: 10, text: '+8% bullet speed' },
  { k: 'hp', name: 'Health', icon: '❤️', max: 10, text: '+15% health' },
  { k: 'regen', name: 'Regeneration', icon: '💚', max: 10, text: 'Heal faster' },
  { k: 'size', name: 'Bullet size', icon: '⚪', max: 10, text: '+12% bullet size' },
  // Tim's page: "you can upgrade upgrades like body damage"
  { k: 'body', name: 'Body damage', icon: '🦾', max: 10, text: '+35% damage to anything your tank touches' },
  { k: 'sprint', name: 'Sprint recharge', icon: '⚡', max: 10, text: 'Sprint recharges 9% faster' },
  { k: 'range', name: 'Bullet range', icon: '📏', max: 10, text: '+12% bullet range' },
];

/** The first six keep their own upgrades from Tanks (worked out in statsOf). */
const FIRST: StatDef[] = [
  { k: 'spread', name: 'Tighter spread', icon: '🎯', max: 5, text: 'Multi-shot bullets fly closer together', need: 'multi' },
  { k: 'twin', name: 'Twin power', icon: '👯', max: 5, text: '+6% damage for every extra bullet', need: 'multi' },
  { k: 'burn', name: 'Burning time lasts 35% longer', icon: '⏳', max: 5, text: 'Fire burns 35% longer', need: 'fire' },
  { k: 'dot', name: 'More damage over time', icon: '🔥', max: 5, text: '+30% burn damage', need: 'fire' },
  { k: 'cold', name: 'Colder ice', icon: '🥶', max: 5, text: 'Ice slows 6% more', need: 'ice' },
  { k: 'freeze', name: 'Freeze lasts 35% longer', icon: '🧊', max: 5, text: 'The slow lasts 35% longer', need: 'ice' },
  { k: 'seek', name: 'Sharper seeking', icon: '🧲', max: 5, text: 'Seekers turn harder toward enemies', need: 'seeker' },
  { k: 'bonus', name: 'Bigger tile bonus', icon: '📐', max: 5, text: '+1% more damage per tile flown', need: 'seeker' },
  { k: 'drops', name: 'Bigger drops', icon: '💧', max: 5, text: 'Shower bullets 15% bigger', need: 'shower' },
  { k: 'pour', name: 'Downpour', icon: '🌧️', max: 5, text: 'Shower shoots 10% faster', need: 'shower' },
  { k: 'pierce', name: 'Crush through', icon: '🔨', max: 5, text: 'Crusher bullets go through 1 more thing', need: 'crusher' },
  { k: 'crush', name: 'Block smasher', icon: '🧱', max: 5, text: '+30% damage to blocks', need: 'crusher' },
  { k: 'knock', name: 'Knockback', icon: '🥊', max: 5, text: 'Crusher bullets push tanks back', need: 'crusher' },
];

/** Tim's page: "upgrades with weird effects for each [super upgrade], including the ones that you buy in store". */
const w = (need: SuperKey, k: string, icon: string, name: string, text: string, per: Mod, max = 5): StatDef => ({ k, name, icon, max, text, need, per });
const WEIRD: StatDef[] = [
  w('multi', 'mcurl', '🌀', 'Curly bullets', 'Your bullets curl around as they fly', { curve: 0.5 }),
  w('fire', 'fember', '♨️', 'Ember trail', 'Flames drop burning embers on the ground', { trail: 1 }, 3),
  w('ice', 'ishatter', '💠', 'Shatter', 'Ice bursts into 2 icicles when it hits', { split: 2 }),
  w('seeker', 'sorbit', '🪐', 'Warm-up lap', 'Seekers circle you first, then go hunting', { orbit: 0.4 }, 3),
  w('shower', 'schaos', '🌪️', 'Wild weather', 'Every drop is a random size and speed', { chaos: true, dmg: 1.04 }, 3),
  w('crusher', 'cquake', '🫨', 'Earthquake', 'Crusher bullets shake everything nearby', { splash: 16 }),
  w('rail', 'rwide', '📡', 'Fat laser', 'A 25% wider laser', { size: 1.25 }),
  w('rail', 'rzap', '⚡', 'Laser zaps', 'The laser zaps 1 more enemy nearby', { chain: 1 }),
  w('grinder', 'gteeth', '🦷', 'Sharper teeth', '+30% grinding damage', { body: 1.3 }),
  w('grinder', 'gsnack', '🍖', 'Shred snack', 'Heal 6% of the damage you do', { lifesteal: 0.06 }),
  w('poison', 'pcloud', '☁️', 'Toxic cloud', 'Poison splashes on everything close by', { splash: 20 }),
  w('poison', 'pcatch', '🤧', 'Catching', 'Poison jumps to 1 more enemy', { chain: 1 }),
  w('acid', 'apuddle', '🟩', 'Acid puddles', 'Acid drips puddles behind it', { trail: 1 }, 3),
  w('acid', 'amelt', '🫠', 'Meltdown', '+30% damage to shapes', { blockMul: 1.3 }),
  w('lightning', 'lbolt', '🌩️', 'Longer bolts', 'Zaps 1 more enemy', { chain: 1 }),
  w('lightning', 'lshock', '😵', 'Shocking', 'Zapped tanks freeze for a blink', { stun: 0.12 }),
  w('storm', 'sthunder', '📢', 'Thunderclap', 'Hits shove tanks away', { knock: 40 }),
  w('storm', 'sstatic', '🔌', 'Static', 'Zap enemies that come close to you', { aura: 40 }),
  w('rocket', 'rburn', '🔥', 'Afterburner', 'Rockets speed up even faster', { accel: 0.8 }),
  w('rocket', 'rpods', '🎇', 'Rocket pods', 'Rockets burst into 2 mini rockets', { split: 2 }),
  w('grenade', 'gboom', '💣', 'Bigger boom', '+20 explosion size', { splash: 20 }),
  w('grenade', 'gbounce', '🏀', 'Bouncy grenades', 'Grenades bounce off 1 more wall', { bounce: 1 }),
  w('cluster', 'cbits', '✨', 'More bits', '2 more little bullets', { split: 2 }),
  w('cluster', 'csmart', '🧠', 'Smart bits', 'Bullets steer toward enemies', { seek: true }, 1),
  w('sniper', 'sscope', '🔭', 'Scope', '+15% range', { range: 1.15 }),
  w('sniper', 'spierce', '🪡', 'Through and through', 'Shots go through 1 more thing', { pierce: 1 }),
  w('shotgun', 'gslug', '🔩', 'Slugs', 'Bigger, harder pellets', { size: 1.1, dmg: 1.1 }),
  w('shotgun', 'gblast', '💨', 'Blast back', 'Each shot blasts you backward', { recoil: 25, knock: 30 }),
  w('minigun', 'mspin', '⚙️', 'Spin up', 'Shoot 7% faster', { reload: 0.93 }),
  w('minigun', 'mshake', '🫨', 'Shaky hands', 'Bullets wiggle all over', { wave: true, dmg: 1.05 }, 3),
  w('bouncer', 'bbounce', '🏓', 'Extra bounce', '1 more bounce', { bounce: 1 }),
  w('bouncer', 'bangry', '😡', 'Angry balls', 'Bullets grow as they fly', { grow: 4 }),
  w('ghost', 'gphase', '👻', 'Phase speed', '+12% bullet speed', { bspeed: 1.12 }),
  w('ghost', 'gspook', '😱', 'Spooky', 'Scared tanks freeze for a blink', { stun: 0.1 }),
  w('boomerang', 'bthrow', '💪', 'Long throw', '+15% range', { range: 1.15 }),
  w('boomerang', 'bcurve', '↪️', 'Curveball', 'Boomerangs curve sideways', { curve: 0.6 }),
  w('mines', 'mfuse', '⏲️', 'Long fuse', 'Mines wait 2 seconds longer', { mine: 2 }),
  w('mines', 'mbig', '💥', 'Big mines', 'Mines blow up everything close by', { splash: 25 }),
  w('vampire', 'vbite', '🦷', 'Deeper bite', 'Heal 6% more of your damage', { lifesteal: 0.06 }),
  w('vampire', 'vfeast', '🍷', 'Blood feast', 'Heal 10% when you destroy a tank', { feast: 0.1 }),
  w('medic', 'mregen', '💗', 'Faster healing', 'Heal even faster', { regen: 0.01 }),
  w('medic', 'mband', '🩹', 'Bandages', '+8% health', { hp: 1.08 }),
  w('ironwall', 'ithick', '🧱', 'Thicker', '+12% health', { hp: 1.12 }),
  w('ironwall', 'iram', '🐏', 'Wrecking wall', '+40% body damage', { body: 1.4 }),
  w('speedster', 'snitro', '🧪', 'Nitro', 'Sprint recharges 15% faster', { sprintCd: 0.85 }),
  w('speedster', 'sslip', '🏁', 'Slipstream', 'Hitting things makes you faster for a moment', { rush: 0.2 }),
  w('stun', 'slong', '💫', 'Longer stun', 'Stuns last longer', { stun: 0.15 }),
  w('stun', 'schain', '🔗', 'Stun chain', 'Zaps 1 more enemy', { chain: 1 }),
  w('frost', 'fdeep', '🥶', 'Deep freeze', 'Frozen tanks freeze solid for a blink', { stun: 0.08 }),
  w('frost', 'ficicle', '🧊', 'Icicles', 'Bursts into 2 icicles', { split: 2 }),
  w('backfire', 'bmore', '🔙', 'Double back', '1 more bullet out the back', { back: 1 }, 3),
  w('backfire', 'bbutt', '🍑', 'Rocket butt', 'Shooting shoves your tank forward... backward... somewhere', { recoil: -25 }, 3),
  w('broadside', 'bwide', '↔️', 'Side swipe', 'Side bullets spread wider', { wide: 0.08 }),
  w('broadside', 'bcurl', '🌀', 'Curveballs', 'Bullets curve as they fly', { curve: 0.7 }),
  w('star', 'spoints', '⭐', 'More points', '2 more directions', { ring: 2 }),
  w('star', 'sspin', '💫', 'Spinning star', 'Bullets curve into a pinwheel', { curve: 0.7 }),
  w('twister', 'tlong', '🌬️', 'Long wiggle', '+15% range', { range: 1.15 }),
  w('twister', 'tsplit', '🪓', 'Twist split', 'Bullets split in two once while flying', { splitter: 1 }, 1),
  w('snowball', 'savalanche', '🏔️', 'Avalanche', 'Snowballs grow even faster', { grow: 6 }),
  w('snowball', 'schill', '❄️', 'Snowy', 'Hits slow tanks a bit', { slow: { amt: 0.08, time: 1.5 } }),
  w('lucky', 'lclover', '🍀', 'Four-leaf clover', '+8% chance of a lucky shot', { crit: 0.08 }),
  w('lucky', 'ljackpot', '🎰', 'Jackpot', '+10% XP', { xp: 1.1 }),
  w('boulder', 'broll', '🪨', 'Rolling', 'Rolls through 1 more thing', { pierce: 1 }),
  w('boulder', 'brumble', '🫨', 'Rumble', 'Boulders shove tanks back', { knock: 40 }),
  w('needle', 'nstorm', '📌', 'Needle storm', '1 more needle', { count: 1 }),
  w('needle', 'nvenom', '🐍', 'Venom tips', 'Needles poison a little', { burn: { dps: 0.06, time: 3, kind: 1 } }),
  w('shockwave', 'swide', '🔊', 'Bigger ring', '+20% range', { range: 1.2 }),
  w('shockwave', 'sshove', '🫸', 'Mega shove', 'Shoves even harder', { knock: 60 }),
  w('harvester', 'hreap', '🌾', 'Reaper', '+20% damage to shapes', { blockMul: 1.2 }),
  w('harvester', 'hcrop', '🌽', 'Bumper crop', '+12% XP', { xp: 1.12 }),
  w('heatseeker', 'hturn', '🧲', 'Sharper turns', 'Turn harder toward enemies', { turn: 0.8 }),
  w('heatseeker', 'hhot', '🌶️', 'Hotter', 'Burns hurt more', { burn: { dps: 0.06, time: 3, kind: 0 } }),
  w('plasma', 'pbig', '🟣', 'Bigger plasma', '+15% bullet size', { size: 1.15 }),
  w('plasma', 'ppop', '🫧', 'Plasma pop', 'Plasma splashes when it hits', { splash: 18 }),
  w('thorns', 'tspike', '🌵', 'Spikier', 'Send back 12% more damage', { thorns: 0.12 }),
  w('thorns', 'thug', '🤗', 'Cactus hug', '+40% body damage', { body: 1.4 }),
  w('forcefield', 'fthick', '🔰', 'Thicker field', 'Block 6% more damage', { shield: 0.06 }),
  w('forcefield', 'frepel', '🧲', 'Repel', 'Hits shove tanks away', { knock: 40 }),
  w('bubble', 'bbig', '🫧', 'Bigger bubbles', '+15% bubble size', { size: 1.15 }),
  w('bubble', 'bfloat', '🎈', 'Floaty', 'Bubbles slow tanks more', { slow: { amt: 0.06, time: 2 } }),
  w('scatter', 'smore', '🌈', 'More scatter', '1 more bullet', { count: 1 }),
  w('scatter', 'sbounce', '🏓', 'Rainbow bounce', 'Bullets bounce off 1 wall', { bounce: 1 }),
  w('meteor', 'mimpact', '☄️', 'Bigger impact', '+18 explosion size', { splash: 18 }),
  w('meteor', 'mshower', '🌠', 'Meteor shower', 'Meteors burst into 2 rocks', { split: 2 }),
  w('sawblade', 'ssharp', '🪚', 'Sharper saws', '+10% damage', { dmg: 1.1 }),
  w('sawblade', 'sbounce', '↩️', 'Ricochet saws', 'Saws bounce off 1 wall', { bounce: 1 }),
  w('shuriken', 'smorestar', '✴️', 'More stars', '1 more star', { count: 1 }),
  w('shuriken', 'scurve', '🌀', 'Curving stars', 'Stars curve as they fly', { curve: 0.8 }),
  w('blackhole', 'bpull', '🕳️', 'Event horizon', 'Hits pull tanks in', { pull: 60 }),
  w('blackhole', 'bbighole', '⚫', 'Bigger hole', '+15% size', { size: 1.15 }),
  // the new ones
  w('orbiter', 'olong', '🪐', 'Longer orbit', 'Bullets circle you longer', { orbit: 0.6 }),
  w('orbiter', 'omoons', '🌕', 'Moons', '+15% bullet size', { size: 1.15 }),
  w('magnet', 'mpull', '🧲', 'Stronger pull', 'Pull tanks in harder', { pull: 60 }),
  w('magnet', 'mstatic', '⚡', 'Static cling', 'Hits zap 1 more enemy', { chain: 1 }),
  w('chaos', 'cmore', '🎲', 'More chaos', '1 more bullet', { count: 1 }),
  w('chaos', 'cweird', '🤪', 'Even weirder', 'Bullets curve randomly', { curve: 0.6 }),
  w('tesla', 'trange', '🔌', 'Longer arcs', 'Zap from farther away', { aura: 40 }),
  w('tesla', 'tchain', '⛓️', 'Arc chain', 'Zaps jump to 1 more enemy', { chain: 1 }),
  w('echo', 'emore', '🔁', 'Double echo', 'Every shot echoes 1 more time', { echo: 1 }, 2),
  w('echo', 'eloud', '📣', 'Loud', '+8% damage', { dmg: 1.08 }),
  w('splitter', 'smoresplit', '✂️', 'More splits', 'Bullets split 1 more time', { splitter: 1 }, 2),
  w('splitter', 'ssharp2', '🔪', 'Sharp splits', '+10% damage', { dmg: 1.1 }),
  w('trail', 'tlonger', '🛤️', 'Longer trail', 'Drop embers more often', { trail: 1 }, 3),
  w('trail', 'tcoals', '🔥', 'Hot coals', 'Embers burn hotter', { burn: { dps: 0.08, time: 2, kind: 0 } }),
  w('recoil', 'rkick', '🦵', 'Bigger kick', 'Bigger shots, bigger kick', { recoil: 30, dmg: 1.1 }),
  w('recoil', 'rram', '🐏', 'Rebound ram', '+40% body damage', { body: 1.4 }),
  w('spiral', 'stight', '🌀', 'Tighter spiral', 'Bullets spin faster', { curve: 0.8 }),
  w('spiral', 'slong', '🧵', 'Long spiral', '+15% range', { range: 1.15 }),
  w('juggernaut', 'jplate', '🛡️', 'Plating', '+12% health', { hp: 1.12 }),
  w('juggernaut', 'jspikes', '🦔', 'Spikes', '+30% body damage', { body: 1.3 }),
  w('lastlaugh', 'lboom', '💥', 'Bigger boom', 'Your last explosion hurts more', { deathBoom: 1 }),
  w('lastlaugh', 'lspite', '😤', 'Spite', 'Send back 10% of damage', { thorns: 0.1 }),
  w('adrenaline', 'arush', '🫀', 'More rush', 'Even faster after hitting', { rush: 0.25 }),
  w('adrenaline', 'awind', '🌬️', 'Second wind', 'Heal faster', { regen: 0.01 }),
  w('feast', 'fbig', '🍗', 'Bigger feast', 'Heal 15% more for each tank', { feast: 0.15 }),
  w('feast', 'fsnack', '🍪', 'Snack XP', '+10% XP', { xp: 1.1 }),
];

export const STATS: StatDef[] = [...BASIC, ...FIRST, ...WEIRD];
export const BASE_STATS = BASIC;

// ---------- super upgrades ----------
export type GunStyle = 'basic' | 'flame' | 'ice' | 'radar' | 'sprinkler' | 'stubby' | 'rail' | 'long' | 'launcher' | 'tube' | 'saw' | 'fork' | 'orb' | 'spike' | 'needle' | 'drum' | 'leaf' | 'vent' | 'nub' | 'coil' | 'magnet' | 'twin';
export type ShotStyle = 'ball' | 'fire' | 'ice' | 'seek' | 'crush' | 'poison' | 'acid' | 'spark' | 'rocket' | 'bomb' | 'bubble' | 'star' | 'saw' | 'needle' | 'plasma' | 'ghost' | 'mine' | 'leaf' | 'meteor' | 'boomerang' | 'heart' | 'ember';
export const SHOTS: ShotStyle[] = ['ball', 'fire', 'ice', 'seek', 'crush', 'poison', 'acid', 'spark', 'rocket', 'bomb', 'bubble', 'star', 'saw', 'needle', 'plasma', 'ghost', 'mine', 'leaf', 'meteor', 'boomerang', 'heart', 'ember'];

export type SuperKey = string;
export interface SuperDef { k: SuperKey; name: string; icon: string; color: string; text: string; gun: GunStyle; shot: ShotStyle; mod: Mod; cost?: number }
export const SUPERS: SuperDef[] = [
  // free ones
  { k: 'multi', name: 'Multi-shot', icon: '🔱', color: '#7c4dff', text: 'Shoot 3 bullets at once: +2 more every time you upgrade it.', gun: 'fork', shot: 'ball', mod: { count: 2 } },
  { k: 'fire', name: 'Fire', icon: '🔥', color: '#ff7a1a', text: 'A flamethrower! Anything it hits keeps burning for 5 seconds.', gun: 'flame', shot: 'fire', mod: {} },
  { k: 'ice', name: 'Ice', icon: '❄️', color: '#5ad1f5', text: 'Shoots ice. Enemies it hits are 20% slower for 5 seconds.', gun: 'ice', shot: 'ice', mod: {} },
  { k: 'seeker', name: 'Seeker', icon: '🎯', color: '#2bbf6a', text: 'Bullets fly 3× as far, steer toward enemies, and do +5% damage for every tile they fly.', gun: 'radar', shot: 'seek', mod: {} },
  { k: 'shower', name: 'Shower', icon: '🌧️', color: '#3fa9f5', text: 'Small bullets that do 40% less damage, but you shoot 4× faster.', gun: 'sprinkler', shot: 'ball', mod: {} },
  { k: 'crusher', name: 'Crusher', icon: '🪨', color: '#8d6e63', text: 'Big heavy bullets: 50% more damage, double damage to shapes, and they crush through 1 thing.', gun: 'stubby', shot: 'crush', mod: {} },
  { k: 'rail', name: 'Railgun', icon: '⚡', color: '#00e5ff', text: 'Shoots a laser the instant you click. It hits everything in a line, but takes longer to charge.', gun: 'rail', shot: 'ball', mod: { rail: true, dmg: 2.6, reload: 2.4, range: 1.3 } },
  // Tim's page: "add a super upgrade called Grinder"
  { k: 'grinder', name: 'Grinder', icon: '⚙️', color: '#b0bec5', text: 'Spinning blades! Anything your tank touches gets ground up. Your bullets get super tiny (same damage).', gun: 'nub', shot: 'ball', mod: { grind: true, body: 6, size: 0.12, speed: 1.08 } },
  // the shop ones
  { k: 'poison', name: 'Poison', icon: '🧪', color: '#7ed321', text: 'Poison darts: anything hit keeps losing health for 8 seconds.', gun: 'needle', shot: 'poison', mod: { burn: { dps: 0.22, time: 8, kind: 1 } }, cost: 150 },
  { k: 'acid', name: 'Acid', icon: '🟢', color: '#b6e600', text: 'Acid melts shapes: 3× damage to shapes, and it keeps eating them.', gun: 'tube', shot: 'acid', mod: { blockMul: 3, burn: { dps: 0.15, time: 4, kind: 2 } }, cost: 150 },
  { k: 'lightning', name: 'Lightning', icon: '⚡', color: '#ffe14d', text: 'Every hit zaps 2 more enemies nearby.', gun: 'spike', shot: 'spark', mod: { chain: 2 }, cost: 300 },
  { k: 'storm', name: 'Storm', icon: '🌩️', color: '#9b8cff', text: 'Every hit zaps 4 more enemies, but each zap is weaker.', gun: 'spike', shot: 'spark', mod: { chain: 4, dmg: 0.75 }, cost: 500 },
  { k: 'rocket', name: 'Rockets', icon: '🚀', color: '#ff5252', text: 'Rockets start slow, speed up, and explode.', gun: 'launcher', shot: 'rocket', mod: { accel: 2.5, splash: 70, bspeed: 0.55, reload: 1.6, dmg: 1.3 }, cost: 350 },
  { k: 'grenade', name: 'Grenades', icon: '💣', color: '#5d6b2f', text: 'Lob grenades that blow up everything close by.', gun: 'launcher', shot: 'bomb', mod: { splash: 95, range: 0.6, bspeed: 0.7, reload: 1.8, dmg: 1.4 }, cost: 300 },
  { k: 'cluster', name: 'Cluster', icon: '🎆', color: '#ff4fa3', text: 'Bullets burst into 6 little bullets when they hit or stop.', gun: 'drum', shot: 'star', mod: { split: 6 }, cost: 400 },
  { k: 'sniper', name: 'Sniper', icon: '🔭', color: '#455a64', text: 'Long, fast, hard-hitting shots, but slow to reload.', gun: 'long', shot: 'needle', mod: { dmg: 2.3, bspeed: 1.9, range: 1.9, reload: 2.2, size: 0.7 }, cost: 250 },
  { k: 'shotgun', name: 'Shotgun', icon: '💥', color: '#c0392b', text: '5 more bullets in a wide spray, but they don\'t fly far.', gun: 'drum', shot: 'ball', mod: { count: 4, wide: 0.22, range: 0.5, dmg: 0.75 }, cost: 250 },
  { k: 'minigun', name: 'Minigun', icon: '🔫', color: '#7f8c8d', text: 'Shoot almost 3× as fast, a little less damage per bullet.', gun: 'drum', shot: 'ball', mod: { reload: 0.36, dmg: 0.55 }, cost: 300 },
  { k: 'bouncer', name: 'Bouncer', icon: '🏓', color: '#ff9f1c', text: 'Bullets bounce off walls 3 times.', gun: 'orb', shot: 'ball', mod: { bounce: 3 }, cost: 150 },
  { k: 'ghost', name: 'Ghost Shots', icon: '👻', color: '#dfe6e9', text: 'Bullets fly straight through walls.', gun: 'vent', shot: 'ghost', mod: { ghost: true, dmg: 0.9 }, cost: 450 },
  { k: 'boomerang', name: 'Boomerang', icon: '🪃', color: '#e67e22', text: 'Bullets fly out and come back, hitting things both ways.', gun: 'fork', shot: 'boomerang', mod: { boomerang: true, pierce: 2 }, cost: 250 },
  { k: 'mines', name: 'Mines', icon: '🧨', color: '#d63031', text: 'Bullets stop and wait as mines for 8 seconds. Big damage.', gun: 'tube', shot: 'mine', mod: { mine: 8, bspeed: 0.5, range: 0.4, reload: 1.5, dmg: 2.2 }, cost: 300 },
  { k: 'vampire', name: 'Vampire', icon: '🧛', color: '#8e44ad', text: 'Heal 25% of the damage you do.', gun: 'spike', shot: 'heart', mod: { lifesteal: 0.25 }, cost: 400 },
  { k: 'medic', name: 'Medic', icon: '💚', color: '#00b894', text: 'Heal a lot faster all the time.', gun: 'basic', shot: 'heart', mod: { regen: 0.04 }, cost: 200 },
  { k: 'ironwall', name: 'Iron Wall', icon: '🧱', color: '#636e72', text: '+80% health, but a little slower.', gun: 'stubby', shot: 'crush', mod: { hp: 1.8, speed: 0.88 }, cost: 250 },
  { k: 'speedster', name: 'Speedster', icon: '🏎️', color: '#fdcb6e', text: 'Drive 45% faster, and sprint recharges faster.', gun: 'long', shot: 'ball', mod: { speed: 1.45, sprintCd: 0.75 }, cost: 200 },
  { k: 'stun', name: 'Stun Gun', icon: '💫', color: '#fff200', text: 'Enemies hit can\'t move for a moment.', gun: 'spike', shot: 'spark', mod: { stun: 0.6, dmg: 0.8 }, cost: 400 },
  { k: 'frost', name: 'Frost Ray', icon: '🥶', color: '#74b9ff', text: 'Super cold: enemies hit are 60% slower for 2 seconds.', gun: 'ice', shot: 'ice', mod: { slow: { amt: 0.6, time: 2 } }, cost: 300 },
  { k: 'backfire', name: 'Backfire', icon: '🔙', color: '#a29bfe', text: 'Also shoots behind you.', gun: 'basic', shot: 'ball', mod: { back: 1 }, cost: 150 },
  { k: 'broadside', name: 'Broadside', icon: '↔️', color: '#0984e3', text: 'Also shoots out both sides.', gun: 'basic', shot: 'ball', mod: { side: true }, cost: 250 },
  { k: 'star', name: 'Star Burst', icon: '🌟', color: '#ffeaa7', text: 'Shoot in 8 directions at once, each a bit weaker.', gun: 'orb', shot: 'star', mod: { ring: 8, dmg: 0.5 }, cost: 450 },
  { k: 'twister', name: 'Twister', icon: '🌀', color: '#00cec9', text: 'Bullets wiggle as they fly: hard to dodge.', gun: 'vent', shot: 'ball', mod: { wave: true, dmg: 1.1 }, cost: 150 },
  { k: 'snowball', name: 'Snowball', icon: '☃️', color: '#ecf0f1', text: 'Bullets grow bigger (and hit harder) the farther they roll.', gun: 'ice', shot: 'ice', mod: { grow: 14 }, cost: 300 },
  { k: 'lucky', name: 'Lucky Shot', icon: '🍀', color: '#27ae60', text: '1 in 4 bullets does 2.5× damage.', gun: 'leaf', shot: 'leaf', mod: { crit: 0.25 }, cost: 350 },
  { k: 'boulder', name: 'Boulder', icon: '🗿', color: '#7f6a55', text: 'Giant slow bullets that roll through 2 things.', gun: 'stubby', shot: 'crush', mod: { size: 2.4, dmg: 2, bspeed: 0.6, reload: 1.6, pierce: 2 }, cost: 400 },
  { k: 'needle', name: 'Needles', icon: '📌', color: '#e84393', text: 'Tiny super fast needles that go through 3 things.', gun: 'needle', shot: 'needle', mod: { size: 0.4, bspeed: 2, pierce: 3, dmg: 0.8 }, cost: 300 },
  { k: 'shockwave', name: 'Shockwave', icon: '🔊', color: '#6c5ce7', text: 'A short ring of 12 bullets that shoves tanks away.', gun: 'orb', shot: 'spark', mod: { ring: 12, range: 0.35, dmg: 0.45, knock: 140 }, cost: 450 },
  { k: 'harvester', name: 'Harvester', icon: '🌾', color: '#e1b12c', text: '+60% XP and +50% damage to shapes.', gun: 'saw', shot: 'leaf', mod: { xp: 1.6, blockMul: 1.5 }, cost: 500 },
  { k: 'heatseeker', name: 'Heat Seeker', icon: '☄️', color: '#ff6b35', text: 'Fire bullets that steer toward enemies.', gun: 'radar', shot: 'fire', mod: { seek: true, burn: { dps: 0.2, time: 3, kind: 0 } }, cost: 500 },
  { k: 'plasma', name: 'Plasma', icon: '🟣', color: '#be2edd', text: 'Big glowing bullets: more damage and faster.', gun: 'rail', shot: 'plasma', mod: { dmg: 1.4, size: 1.3, bspeed: 1.2, reload: 1.15 }, cost: 350 },
  { k: 'thorns', name: 'Thorns', icon: '🌵', color: '#2ecc71', text: 'Anyone who hits you gets 35% of it back.', gun: 'spike', shot: 'ball', mod: { thorns: 0.35 }, cost: 300 },
  { k: 'forcefield', name: 'Force Field', icon: '🔰', color: '#48dbfb', text: 'Blocks 35% of the damage you take.', gun: 'orb', shot: 'bubble', mod: { shield: 0.35 }, cost: 400 },
  { k: 'bubble', name: 'Bubbles', icon: '🫧', color: '#81ecec', text: 'Floaty big bubbles that slow what they pop on.', gun: 'tube', shot: 'bubble', mod: { slow: { amt: 0.3, time: 2 }, bspeed: 0.55, size: 1.7, dmg: 0.9 }, cost: 200 },
  { k: 'scatter', name: 'Scatter', icon: '🌈', color: '#fd79a8', text: '2 more bullets in a wide spread.', gun: 'fork', shot: 'star', mod: { count: 2, wide: 0.35 }, cost: 300 },
  { k: 'meteor', name: 'Meteor', icon: '🌠', color: '#e17055', text: 'Flaming rocks that explode and set things on fire.', gun: 'launcher', shot: 'meteor', mod: { splash: 60, burn: { dps: 0.2, time: 3, kind: 0 }, bspeed: 0.8, reload: 1.3 }, cost: 450 },
  { k: 'sawblade', name: 'Saw Blades', icon: '🪚', color: '#b2bec3', text: 'Spinning saws that cut through 5 things.', gun: 'saw', shot: 'saw', mod: { pierce: 5, size: 1.3, dmg: 0.9, bspeed: 0.8 }, cost: 400 },
  { k: 'shuriken', name: 'Shuriken', icon: '✴️', color: '#2f3640', text: '2 more ninja stars that bounce off a wall once.', gun: 'fork', shot: 'star', mod: { count: 2, bounce: 1, size: 0.75 }, cost: 350 },
  { k: 'blackhole', name: 'Black Hole', icon: '🕳️', color: '#30336b', text: 'Slow dark orbs that stop, slow everything inside, and go through anything.', gun: 'orb', shot: 'mine', mod: { mine: 4, slow: { amt: 0.5, time: 1 }, size: 1.8, dmg: 0.6, pierce: 99, bspeed: 0.5, range: 0.5, reload: 1.4 }, cost: 600 },
  // Tanks 2's new ones
  { k: 'orbiter', name: 'Orbiter', icon: '🪐', color: '#a0e7ff', text: 'Bullets circle your tank like moons for 2 seconds, then fly off.', gun: 'orb', shot: 'plasma', mod: { orbit: 2, dmg: 1.1 }, cost: 350 },
  { k: 'magnet', name: 'Magnet', icon: '🧲', color: '#e53935', text: 'Every hit yanks the enemy toward you.', gun: 'magnet', shot: 'ball', mod: { pull: 160 }, cost: 300 },
  { k: 'chaos', name: 'Chaos Cannon', icon: '🎲', color: '#ff00c8', text: 'Every bullet is random: tiny or huge, slow or fast, any look.', gun: 'drum', shot: 'star', mod: { chaos: true, dmg: 1.15 }, cost: 250 },
  { k: 'tesla', name: 'Tesla Coil', icon: '🔌', color: '#7df9ff', text: 'Zaps the closest enemy near you twice a second, all by itself.', gun: 'coil', shot: 'spark', mod: { aura: 230 }, cost: 500 },
  { k: 'echo', name: 'Echo', icon: '🔁', color: '#b388ff', text: 'Every shot fires again a moment later.', gun: 'twin', shot: 'ball', mod: { echo: 1, dmg: 0.85 }, cost: 450 },
  { k: 'splitter', name: 'Splitter', icon: '✂️', color: '#ffab40', text: 'Bullets split in two while they fly, twice.', gun: 'fork', shot: 'star', mod: { splitter: 2, dmg: 0.8 }, cost: 450 },
  { k: 'trail', name: 'Trailblazer', icon: '🛤️', color: '#ff7043', text: 'Bullets leave a line of burning embers behind them.', gun: 'flame', shot: 'fire', mod: { trail: 1 }, cost: 350 },
  { k: 'recoil', name: 'Recoil Rocket', icon: '🦘', color: '#8bc34a', text: 'Huge shots that blast your tank backward. Shoot to fly!', gun: 'launcher', shot: 'crush', mod: { recoil: 90, dmg: 1.8, size: 1.4, reload: 1.3 }, cost: 300 },
  { k: 'spiral', name: 'Spiral', icon: '🍥', color: '#f48fb1', text: 'Bullets spin out in a spiral.', gun: 'vent', shot: 'ball', mod: { curve: 2.6, count: 1, range: 1.2 }, cost: 250 },
  { k: 'juggernaut', name: 'Juggernaut', icon: '🦏', color: '#795548', text: 'Ram everything: 4× body damage and +50% health.', gun: 'stubby', shot: 'crush', mod: { body: 4, hp: 1.5, speed: 0.95 }, cost: 400 },
  { k: 'lastlaugh', name: 'Last Laugh', icon: '😈', color: '#ff1744', text: 'When you get destroyed, you explode and hurt everyone close by.', gun: 'spike', shot: 'bomb', mod: { deathBoom: 3 }, cost: 300 },
  { k: 'adrenaline', name: 'Adrenaline', icon: '🫀', color: '#ff5252', text: 'Every hit makes you drive 50% faster for a moment.', gun: 'long', shot: 'ball', mod: { rush: 0.5 }, cost: 250 },
  { k: 'feast', name: 'Feast', icon: '🍖', color: '#c62828', text: 'Destroying a tank heals 40% of your health.', gun: 'saw', shot: 'heart', mod: { feast: 0.4 }, cost: 300 },
];
export const superIndex = (k: SuperKey) => SUPERS.findIndex((s) => s.k === k);
export const superOf = (k: SuperKey) => SUPERS.find((s) => s.k === k);
/** The free ones; the rest are bought in the shop. */
export const FREE_SUPERS = SUPERS.filter((s) => !s.cost).map((s) => s.k);
/** Every 6 levels you pick a super upgrade. */
export const SUPER_EVERY = 6;
/** Messed up mode: picking again adds bullets, at most 100 times. */
export const SUPER_MAX_AGAIN = 100;
/** More bullets than this at once would freeze phones, so extra ones past it add damage instead. */
export const MAX_BULLETS = 30;

// ---------- Normal mode: powering up your super upgrade ----------
/** Tim's page: "if you do railgun, you can choose: the railgun does more damage, shoots faster, or does something else.
 *  And that should be the case for every super upgrade." Fire just gets wider and wider, then reaches farther. */
export type BoostKey = 'p' | 'f' | 'x';
export interface Boost { name: string; icon: string; text: string; mod: Mod }
const b = (icon: string, name: string, text: string, mod: Mod): Boost => ({ icon, name, text, mod });
/** The "something else" for each super upgrade. A list is a path: the 1st pick, the 2nd, … (the last one repeats). */
export const SPECIAL: Record<SuperKey, Boost[]> = {
  multi: [b('🔱', '+2 bullets', '2 more bullets every time', { count: 2 })],
  fire: [b('🔥', 'Bigger flames', 'Flames twice as wide, until they go all the way around you. Then they reach farther.', { widen: 1 })],
  ice: [b('🥶', 'Colder', 'Slows 10% more, for longer', { slow: { amt: 0.1, time: 1 } })],
  seeker: [b('🧠', 'Smarter seekers', 'Turn harder and fly 20% farther', { turn: 1.2, range: 1.2 })],
  shower: [b('🌧️', 'Downpour', '1 more stream of bullets', { count: 1 })],
  crusher: [b('🪨', 'Heavier', 'Bigger, and crushes through 1 more thing', { pierce: 1, size: 1.15 })],
  rail: [b('📡', 'Zappy laser', 'A wider laser that also zaps 1 enemy nearby', { size: 1.4, chain: 1 })],
  // Tim's page: Grinder "takes out your gun, or just makes your gun bullets very, very, very tiny"
  grinder: [b('🪓', 'Rip off the gun', 'No more shooting. Grinding does 2.5× damage and you drive faster.', { noGun: true, body: 2.5, speed: 1.15 }), b('⚙️', 'Bigger blades', '+40% grinding damage', { body: 1.4 })],
  poison: [b('☠️', 'Stronger poison', 'Poison hurts more', { burn: { dps: 0.12, time: 0, kind: 1 } })],
  acid: [b('🫠', 'Acid splash', 'Acid splashes on everything close by', { splash: 30 })],
  lightning: [b('⚡', '+1 zap', 'Zap 1 more enemy', { chain: 1 })],
  storm: [b('🌩️', '+2 zaps', 'Zap 2 more enemies', { chain: 2 })],
  rocket: [b('💥', 'Bigger boom', 'Bigger explosions', { splash: 25 })],
  grenade: [b('💥', 'Bigger boom', 'Bigger explosions', { splash: 25 })],
  cluster: [b('🎆', '+3 bits', '3 more little bullets', { split: 3 })],
  sniper: [b('🎯', 'Piercing shot', 'Goes through 1 more thing, and 15% farther', { pierce: 1, range: 1.15 })],
  shotgun: [b('💥', '+2 pellets', '2 more pellets', { count: 2 })],
  minigun: [b('🔫', 'More barrels', '1 more bullet', { count: 1 })],
  bouncer: [b('🏓', '+2 bounces', '2 more bounces', { bounce: 2 })],
  ghost: [b('👻', 'Spookier', 'Faster, and goes through 1 more tank', { bspeed: 1.2, pierce: 1 })],
  boomerang: [b('🪃', '+1 boomerang', '1 more boomerang', { count: 1 })],
  mines: [b('🧨', 'Mega mines', 'Mines explode, and wait longer', { splash: 30, mine: 2 })],
  vampire: [b('🧛', 'Thirstier', 'Heal 12% more of your damage', { lifesteal: 0.12 })],
  medic: [b('💚', 'Super heal', 'Heal a lot faster', { regen: 0.03 })],
  ironwall: [b('🧱', 'Thicker walls', '+35% health', { hp: 1.35 })],
  speedster: [b('🏎️', 'Even faster', '+15% speed and faster sprint', { speed: 1.15, sprintCd: 0.8 })],
  stun: [b('💫', 'Longer stun', 'Stuns last longer', { stun: 0.3 })],
  frost: [b('🥶', 'Colder', 'Slows 10% more', { slow: { amt: 0.1, time: 0.5 } })],
  backfire: [b('🔙', '+1 back gun', '1 more bullet out the back', { back: 1 })],
  broadside: [b('↔️', 'Fuller sides', '1 more bullet each way', { count: 1 })],
  star: [b('🌟', '+4 directions', 'Shoot 4 more ways', { ring: 4 })],
  twister: [b('🌀', 'Wilder', '1 more wiggly bullet', { count: 1 })],
  snowball: [b('☃️', 'Faster growing', 'Snowballs grow faster', { grow: 10 })],
  lucky: [b('🍀', 'Luckier', '+12% chance of a lucky shot', { crit: 0.12 })],
  boulder: [b('🗿', 'Bigger boulders', 'Bigger and harder', { size: 1.25, dmg: 1.1 })],
  needle: [b('📌', '+1 needle', '1 more needle, goes through 1 more thing', { count: 1, pierce: 1 })],
  shockwave: [b('🔊', 'Bigger wave', '4 more bullets and a bigger shove', { ring: 4, knock: 60 })],
  harvester: [b('🌾', 'More XP', '+25% XP', { xp: 1.25 })],
  heatseeker: [b('☄️', 'Hotter', 'Burns more and turns harder', { burn: { dps: 0.1, time: 0, kind: 0 }, turn: 1 })],
  plasma: [b('🟣', 'Bigger plasma', 'Bigger, and it splashes', { size: 1.25, splash: 20 })],
  thorns: [b('🌵', 'Sharper thorns', 'Send back 20% more', { thorns: 0.2 })],
  forcefield: [b('🔰', 'Stronger field', 'Block 10% more', { shield: 0.1 })],
  bubble: [b('🫧', 'Bigger bubbles', 'Bigger, and slows more', { size: 1.25, slow: { amt: 0.1, time: 0 } })],
  scatter: [b('🌈', '+2 bullets', '2 more bullets', { count: 2 })],
  meteor: [b('🌠', 'Bigger meteors', 'Bigger explosions', { splash: 25 })],
  sawblade: [b('🪚', '+2 cuts', 'Cuts through 2 more things', { pierce: 2 })],
  shuriken: [b('✴️', '+2 stars', '2 more stars', { count: 2 })],
  blackhole: [b('🕳️', 'Stronger pull', 'Pulls tanks in, and bigger', { pull: 100, size: 1.2 })],
  orbiter: [b('🪐', 'More moons', '1 more bullet that circles longer', { orbit: 1, count: 1 })],
  magnet: [b('🧲', 'Stronger magnet', 'Yank tanks in harder', { pull: 100 })],
  chaos: [b('🎲', 'More chaos', '2 more random bullets', { count: 2 })],
  tesla: [b('🔌', 'Bigger coil', 'Zap from farther away', { aura: 60 })],
  echo: [b('🔁', '+1 echo', 'Every shot echoes 1 more time', { echo: 1 })],
  splitter: [b('✂️', '+1 split', 'Bullets split 1 more time', { splitter: 1 })],
  trail: [b('🛤️', 'Longer trail', 'More embers', { trail: 1 })],
  recoil: [b('🦘', 'Bigger blast', 'Hit harder and fly farther', { recoil: 50, dmg: 1.2 })],
  spiral: [b('🍥', '+1 spiral', '1 more spiraling bullet', { count: 1 })],
  juggernaut: [b('🦏', 'Heavier', '+40% body damage, +15% health', { body: 1.4, hp: 1.15 })],
  lastlaugh: [b('😈', 'Bigger boom', 'Your last explosion is bigger', { deathBoom: 2 })],
  adrenaline: [b('🫀', 'More rush', 'Even faster after hitting', { rush: 0.4 })],
  feast: [b('🍖', 'Bigger feast', 'Heal 20% more for each tank', { feast: 0.2 })],
};
export const specialFor = (k: SuperKey, nth: number): Boost => { const l = SPECIAL[k] ?? [b('⭐', 'Stronger', '+15% damage', { dmg: 1.15 })]; return l[Math.min(nth, l.length - 1)]; };
/** The three choices (Fire only gets wider). */
export function boostChoices(k: SuperKey, nth: number): { key: BoostKey; boost: Boost }[] {
  const x = { key: 'x' as BoostKey, boost: specialFor(k, nth) };
  if (k === 'fire') return [x];
  const grind = k === 'grinder', rail = k === 'rail';
  return [
    { key: 'p', boost: b('💪', grind ? 'Sharper' : 'More damage', grind ? '+25% grinding and bullet damage' : '+25% damage', {}) },
    { key: 'f', boost: b('⏩', rail ? 'Charges faster' : grind ? 'Faster' : 'Shoots faster', rail ? 'The laser charges 20% faster' : grind ? 'Shoot 20% faster and drive 8% faster' : 'Shoot 20% faster', {}) },
    x,
  ];
}

// ---------- shop (diamonds) ----------
export type PerkKey = 'shield' | 'treads' | 'armor' | 'magnet' | 'start' | 'gold' | 'tracker';
export interface PerkDef { k: PerkKey; name: string; icon: string; cost: number; text: string }
export const SHOP: PerkDef[] = [
  { k: 'tracker', name: 'Shape Tracker', icon: '📡', cost: 250, text: 'Arrows point to the best shapes near you, and shapes show on your map.' },
  { k: 'shield', name: 'Shield', icon: '🛡️', cost: 300, text: 'Blocks 50% of the damage you take. You still shoot normally.' },
  { k: 'treads', name: 'Turbo Treads', icon: '⚙️', cost: 200, text: 'Your tank drives 20% faster.' },
  { k: 'armor', name: 'Heavy Armor', icon: '🧱', cost: 250, text: '+50% health.' },
  { k: 'magnet', name: 'XP Magnet', icon: '⭐', cost: 400, text: 'Earn 50% more XP.' },
  { k: 'start', name: 'Head Start', icon: '🚀', cost: 600, text: 'Start every battle at level 6, so you pick a super upgrade right away.' },
  { k: 'gold', name: 'Gold Paint', icon: '✨', cost: 150, text: 'Shiny gold trim on your tank. Everyone sees it.' },
];

export const PERM_MAX = 5;
export const permCost = (level: number) => 80 * 2 ** level;

// ---------- levels ----------
export const needFor = (level: number) => Math.round(15 + 7 * level + 0.5 * level * level);
export function totalXp(level: number, xp: number) {
  let t = xp;
  for (let l = 1; l < level; l++) t += needFor(l);
  return t;
}
export const KILL_XP_MIN = 0.08, KILL_XP_MAX = 0.2;

// ---------- shapes ----------
export interface ShapeKind { sides: number; name: string; color: string; dark: string; size: number; hp: number; xp: number; dia: number }
const SHAPE_NAMES = ['Triangle', 'Square', 'Pentagon', 'Hexagon', 'Heptagon', 'Octagon', 'Nonagon', 'Decagon', 'Hendecagon', 'Dodecagon'];
const SHAPE_COLORS = [
  ['#fdfdfd', '#7a7f87'], ['#ff6b6b', '#a33232'], ['#4dabf7', '#1c5d99'], ['#69db7c', '#2b8a3e'], ['#b197fc', '#5f3dc4'],
  ['#ffa94d', '#c05f00'], ['#f783ac', '#a61e4d'], ['#3bc9db', '#0b7285'], ['#a9e34b', '#5c940d'], ['#e599f7', '#862e9c'],
  ['#ff8787', '#c92a2a'], ['#74c0fc', '#1864ab'], ['#ffe066', '#e67700'], ['#8ce99a', '#2f9e44'], ['#d0bfff', '#6741d9'],
  ['#fab005', '#7a5600'], ['#ff922b', '#a34700'], ['#212529', '#ffd43b'],
];
export const SHAPES: ShapeKind[] = Array.from({ length: 18 }, (_, i) => {
  const n = i + 3;
  return {
    sides: n, name: SHAPE_NAMES[i] ?? `${n}-sided shape`, color: SHAPE_COLORS[i][0], dark: SHAPE_COLORS[i][1],
    size: Math.round(24 + i * 2.4), hp: Math.round(14 + 9 * Math.pow(i + 1, 1.65)), xp: Math.round(5 + 3 * Math.pow(i + 1, 1.75)),
    dia: n >= 8 ? n - 6 : 0,
  };
});
export const SHAPE_WEIGHTS = SHAPES.map((_, i) => 1 / Math.pow(i + 1, 1.6));

// ---------- a tank's numbers ----------
export interface Build {
  ups: Partial<Record<StatKey, number>>;
  /** Super upgrade tiers: 1 when first picked, +1 each time it's picked again (Messed up mode). */
  supers: Partial<Record<SuperKey, number>>;
  perks: PerkKey[];
  perm?: Partial<Record<StatKey, number>>;
  /** Normal mode: how many times you powered up your super upgrade each way. */
  boost?: Partial<Record<BoostKey, number>>;
}

export interface TankStats {
  maxHp: number; regen: number; speed: number; reload: number;
  bspeed: number; bsize: number; range: number; dmg: number;
  count: number; spreadStep: number;
  fire: boolean; burnDps: number; burnTime: number; burnKind: number;
  ice: boolean; slow: number; slowTime: number;
  seeker: boolean; turn: number; perTile: number;
  crusher: boolean; pierce: number; blockMul: number; knock: number;
  shield: boolean; guard: number;
  wide: number; back: number; side: boolean; ring: number; stun: number;
  splash: number; bounce: number; split: number; lifesteal: number; chain: number; ghost: boolean;
  grow: number; crit: number; accel: number; mine: number; wave: boolean; xpMul: number;
  boomerang: boolean; rail: boolean; thorns: number;
  /** Body damage per second to anything you touch. */
  body: number; grind: boolean; noGun: boolean;
  orbit: number; pull: number; chaos: boolean; aura: number; echo: number; splitter: number; trail: number;
  recoil: number; curve: number; feast: number; rush: number; deathBoom: number;
  /** Fire's flame width (radians; 0 = not a flamethrower). */
  fireArc: number;
  /** Seconds for your sprint to recharge. */
  sprintCd: number;
  /** Normal mode: how many times your super upgrade was powered up (the gun looks fancier). */
  tier: number;
  /** SHOTS index for how bullets look. */
  look: number;
}

export const BASE = { hp: 100, speed: 170, reload: 0.5, bspeed: 430, bsize: 6, range: 520, dmg: 10, body: 12 };

type Acc = Omit<TankStats, 'maxHp' | 'regen' | 'speed' | 'spreadStep' | 'perTile' | 'crusher' | 'shield' | 'look' | 'fire' | 'ice' | 'fireArc' | 'tier'> & { hpMul: number; speedMul: number; regenAdd: number; widen: number };

function applyMod(st: Acc, m: Mod, n: number) {
  if (n <= 0) return;
  const acc = st as unknown as Record<string, number | boolean>;
  for (const key of MUL) {
    const v = m[key] as number | undefined;
    if (v == null) continue;
    const f = Math.pow(v, n);
    if (key === 'hp') st.hpMul *= f;
    else if (key === 'speed') st.speedMul *= f;
    else if (key === 'size') st.bsize *= f;
    else if (key === 'xp') st.xpMul *= f;
    else acc[key] = (acc[key] as number) * f;
  }
  if (m.regen) st.regenAdd += m.regen * n;
  if (m.count) st.count += m.count * n;
  if (m.wide) st.wide += m.wide * n;
  if (m.back) st.back += m.back * n;
  if (m.side) st.side = true;
  if (m.ring) st.ring = st.ring ? st.ring + m.ring * n : m.ring * n;
  if (m.burn) { st.burnDps += m.burn.dps * n; st.burnTime = Math.max(st.burnTime, m.burn.time); if (m.burn.time || !st.burnKind) st.burnKind = m.burn.kind; }
  if (m.slow) { st.slow = Math.min(0.85, st.slow + m.slow.amt * n); st.slowTime = Math.max(st.slowTime, m.slow.time, 1); }
  if (m.stun) st.stun += m.stun * n;
  if (m.seek) st.seeker = true;
  if (m.turn) st.turn += m.turn * n;
  if (m.pierce) st.pierce += m.pierce * n;
  if (m.knock) st.knock += m.knock * n;
  if (m.splash) st.splash += m.splash * n;
  if (m.bounce) st.bounce += m.bounce * n;
  if (m.split) st.split += m.split * n;
  if (m.lifesteal) st.lifesteal += m.lifesteal * n;
  if (m.chain) st.chain += m.chain * n;
  if (m.ghost) st.ghost = true;
  if (m.grow) st.grow += m.grow * n;
  if (m.crit) st.crit = Math.min(0.8, st.crit + m.crit * n);
  if (m.accel) st.accel += m.accel * n;
  if (m.mine) st.mine += m.mine * n;
  if (m.wave) st.wave = true;
  if (m.shield) st.guard = Math.min(0.75, st.guard + m.shield * n);
  if (m.boomerang) st.boomerang = true;
  if (m.rail) st.rail = true;
  if (m.thorns) st.thorns += m.thorns * n;
  if (m.grind) st.grind = true;
  if (m.noGun) st.noGun = true;
  if (m.orbit) st.orbit += m.orbit * n;
  if (m.pull) st.pull += m.pull * n;
  if (m.chaos) st.chaos = true;
  if (m.aura) st.aura += m.aura * n;
  if (m.echo) st.echo += m.echo * n;
  if (m.splitter) st.splitter += m.splitter * n;
  if (m.trail) st.trail += m.trail * n;
  if (m.recoil) st.recoil += m.recoil * n;
  if (m.curve) st.curve += m.curve * n;
  if (m.feast) st.feast += m.feast * n;
  if (m.rush) st.rush += m.rush * n;
  if (m.deathBoom) st.deathBoom += m.deathBoom * n;
  if (m.widen) st.widen += m.widen * n;
}

/** The first super picked decides the gun and bullet look. */
export function statsOf(b: Build, first?: SuperKey): TankStats {
  const u = (k: StatKey) => (b.ups[k] ?? 0) + (b.perm?.[k] ?? 0);
  const s = (k: SuperKey) => b.supers[k] ?? 0;
  const has = (k: PerkKey) => b.perks.includes(k);
  const st: Acc = {
    dmg: BASE.dmg * (1 + 0.12 * u('dmg')), reload: BASE.reload * Math.pow(0.92, u('rate')), bsize: BASE.bsize * (1 + 0.12 * u('size')),
    bspeed: BASE.bspeed * (1 + 0.08 * u('bspd')), range: BASE.range * (1 + 0.12 * u('range')), body: BASE.body * (1 + 0.35 * u('body')),
    sprintCd: SPRINT_CD * Math.pow(0.91, u('sprint')),
    hpMul: 1, speedMul: 1, regenAdd: 0, count: 1, widen: 0,
    burnDps: 0, burnTime: 0, burnKind: 0, slow: 0, slowTime: 0, seeker: false, turn: 0, pierce: 0, blockMul: 1, knock: 0,
    wide: 0, back: 0, side: false, ring: 0, stun: 0, splash: 0, bounce: 0, split: 0, lifesteal: 0, chain: 0, ghost: false,
    grow: 0, crit: 0, accel: 0, mine: 0, wave: false, xpMul: 1, guard: 0, boomerang: false, rail: false, thorns: 0,
    grind: false, noGun: false, orbit: 0, pull: 0, chaos: false, aura: 0, echo: 0, splitter: 0, trail: 0, recoil: 0, curve: 0, feast: 0, rush: 0, deathBoom: 0,
  };
  // Messed up mode: every super upgrade picked again adds a bullet; Multi-shot adds 2 (Tim's page)
  for (const sd of SUPERS) { const again = Math.max(0, s(sd.k) - 1); st.count += sd.k === 'multi' ? 2 * again : again; }
  const owned = SUPERS.filter((sd) => s(sd.k) > 0);
  for (const sd of owned) applyMod(st, sd.mod, 1);
  for (const d of STATS) if (d.per && u(d.k)) applyMod(st, d.per, u(d.k));
  // Normal mode power-ups
  const bo = b.boost ?? {};
  const main = first ? superOf(first) : owned[0];
  const tier = (bo.p ?? 0) + (bo.f ?? 0) + (bo.x ?? 0);
  if (main && tier) {
    if (bo.p) { st.dmg *= Math.pow(1.25, bo.p); st.body *= Math.pow(1.25, bo.p); }
    if (bo.f) { st.reload *= Math.pow(0.8, bo.f); if (main.k === 'grinder') st.speedMul *= Math.pow(1.08, bo.f); }
    for (let i = 0; i < (bo.x ?? 0); i++) applyMod(st, specialFor(main.k, i).mod, 1);
  }
  // the first six keep their own extra normal upgrades
  let fire = false, ice = false, fireArc = 0;
  if (s('fire')) {
    fire = true; st.burnKind = 0;
    st.burnDps = Math.max(st.burnDps, 0.3 * (1 + 0.3 * u('dot'))); st.burnTime = Math.max(st.burnTime, 5 * (1 + 0.35 * u('burn')));
    // a flamethrower: short, fast, wide. Tim's page: "make the fire range double the size until it reaches all the way
    // around your tank, and then it will make it shoot farther"
    st.range *= 0.5; st.reload *= 0.45; st.dmg *= 0.5; st.bspeed *= 0.8; st.pierce += 1;
    const full = Math.PI * 2;
    let arc = Math.PI / 6, extra = 0;
    for (let i = 0; i < st.widen; i++) { if (arc >= full) extra++; else arc = Math.min(full, arc * 2); }
    fireArc = arc;
    st.range *= Math.pow(1.4, extra);
  }
  if (s('ice')) { ice = true; st.slow = Math.max(st.slow, Math.min(0.6, 0.2 + 0.06 * u('cold'))); st.slowTime = Math.max(st.slowTime, 5 * (1 + 0.35 * u('freeze'))); }
  if (st.slow) ice = true;
  if (st.burnDps) fire = true;
  if (st.count > MAX_BULLETS) { st.dmg *= st.count / MAX_BULLETS; st.count = MAX_BULLETS; }
  if (s('multi')) st.dmg *= 1 + 0.06 * u('twin') * (st.count - 1);
  if (s('shower')) { st.bsize *= 0.5 * (1 + 0.15 * u('drops')); st.dmg *= 0.6; st.reload /= 4 * (1 + 0.1 * u('pour')); }
  if (s('crusher')) { st.bsize *= 1.6; st.dmg *= 1.5; st.bspeed *= 0.85; st.pierce += 1 + u('pierce'); st.blockMul *= 2 * (1 + 0.3 * u('crush')); st.knock += 60 + 40 * u('knock'); }
  if (s('seeker')) { st.range *= 3; st.seeker = true; }
  const maxHp = BASE.hp * (1 + 0.15 * u('hp')) * (has('armor') ? 1.5 : 1) * st.hpMul;
  const firstDef = first ? superOf(first) : owned[0];
  const { hpMul: _h, speedMul, regenAdd, widen: _w, ...rest } = st;
  return {
    ...rest,
    fire, ice, fireArc, tier,
    maxHp,
    regen: maxHp * (0.01 + regenAdd) + 1.5 * u('regen'),
    speed: BASE.speed * (1 + 0.06 * u('spd')) * (has('treads') ? 1.2 : 1) * speedMul,
    spreadStep: Math.max(0.04, 0.2 * (1 - 0.13 * u('spread')) + st.wide),
    burnDps: st.burnDps * st.dmg, turn: 2 + 0.8 * u('seek') + st.turn, perTile: s('seeker') ? 0.05 + 0.01 * u('bonus') : 0,
    crusher: !!s('crusher'),
    shield: has('shield'),
    look: Math.max(0, SHOTS.indexOf(firstDef?.shot ?? 'ball')),
  };
}

/** Normal upgrades this build can see: the basics plus the ones its super upgrades unlocked. */
export const statsFor = (b: Build) => STATS.filter((s) => !s.need || (b.supers[s.need] ?? 0) > 0);

export const BOT_NAMES = ['Rusty', 'Boomer', 'Clank', 'Tread', 'Sparky', 'Bolt', 'Dozer', 'Gizmo', 'Turbo', 'Chomp', 'Pickle', 'Biscuit', 'Nugget', 'Waffles', 'Blitz', 'Moose', 'Havoc', 'Rampage', 'Crusher', 'Vortex'];

// Each game's own mods and what its Advanced mode adds. A game reads them with modOn('id') and advanced() from
// ./state. A game with no entry here still gets every mod in list.ts and the Advanced mode in advanced.ts.
import type { Mod } from './list';

type Own = Omit<Mod, 'group'>;
export interface GameExtras {
  mods?: Own[];
  /** What Advanced mode adds in this game, one line each. */
  advanced?: string[];
}

// Mods that mean the same thing in lots of games. `p` marks the ones that make you stronger: they rest while someone
// else is playing with you.
const p = (id: string, icon: string, name: string, note: string): Own => ({ id, icon, name, note, power: true });
const god = p('god', '😇', 'Can’t be hurt', 'Nothing can hurt you.');
const mega = p('mega', '💪', 'Mega strong', 'You hit four times as hard.');
const quick = p('quick', '⚡', 'Super quick', 'You attack more than twice as fast.');
const rich = p('rich', '💰', 'Rich', 'You get five times the money.');
const magnet = p('magnet', '🧲', 'Magnet', 'Everything you can pick up flies to you.');
const moon = p('moon', '🌙', 'Moon jumps', 'Jump much higher and float down.');
const sleepy = (who: string) => p('sleepy', '😴', `Sleepy ${who}`, `The ${who} are half as fast.`);
const bigheads: Own = { id: 'bigheads', icon: '🎈', name: 'Big heads', note: 'Everyone else has a giant head.' };

const tankExtras: GameExtras = {
  mods: [
    god, mega, quick, sleepy('bots'),
    p('multishot', '🔱', 'Bullet fan', 'Shoot four more bullets every time.'),
    p('homing', '🧲', 'Homing bullets', 'Your bullets turn toward enemy tanks.'),
    p('bouncy', '🎾', 'Bouncy bullets', 'Bullets bounce off walls again and again.'),
    p('turbo', '🏎️', 'Turbo', 'Your tank drives much faster.'),
    p('smart', '📚', 'Fast learner', 'You get five times the XP.'),
  ],
  advanced: ['Pick a power card for every 4 tanks you destroy', 'A 👑 TITAN tank rolls in with six times the health'],
};

/** For the tap-and-buy games that use ./clicker.ts. */
const CLICKER: GameExtras = {
  mods: [
    p('rich', '💰', 'Rich', 'Everything makes five times as much.'),
    p('mega', '👆', 'Mega taps', 'Taps give four times as much.'),
    p('auto', '🤖', 'Auto tapper', 'Taps for you, eight times a second.'),
  ],
  advanced: ['Pick a power card every time you have made ten times as much', 'Raiders try to steal from you: tap them to chase them off', 'Tap challenges with big prizes'],
};

export const EXTRAS: Record<string, GameExtras> = {
  'diamond-mine': {
    mods: [god, mega, quick, rich, magnet, sleepy('bad guys')],
    advanced: ['Pick a power card after every rush or battle you win', 'More miners get suspicious, and they are tougher', 'Bigger enemy armies'],
  },
  'zombie-invasion': {
    mods: [
      god, mega, quick, rich, moon, sleepy('zombies'), bigheads,
      p('multishot', '🎯', 'Arrow storm', 'Shoot four more arrows every time.'),
      p('boomshot', '💥', 'Boom arrows', 'Every arrow explodes.'),
    ],
    advanced: ['Pick a power card after every wave', 'Glowing zombies that are tough, fast or go pop'],
  },
  battle: {
    mods: [
      god, mega, quick, moon, sleepy('bots'), bigheads,
      p('ammo', '♾️', 'Endless ammo', 'You never run out.'),
      p('arsenal', '🧰', 'Full bag', 'Start every round with five weapons.'),
    ],
    advanced: ['Pick a power card after every round', 'Bots get better every round and a 👑 Champion shows up', 'Supply drops with strong weapons'],
  },
  'nova-blitz': {
    mods: [
      god, mega, quick, magnet,
      p('multishot', '🔱', 'Cannons everywhere', 'Shoots to the sides and behind you too.'),
      p('bombs', '💣', 'Endless bombs', 'Bombs never run out.'),
    ],
    advanced: ['Pick a power card halfway through and after every boss', 'Glowing elite ships that drop more'],
  },
  'moonlight-mayhem': {
    mods: [god, mega, quick, rich, magnet, sleepy('monsters'), p('smart', '📚', 'Fast learner', 'You level up three times as fast.')],
    advanced: ['Weapons at the top level can turn into SUPER weapons', 'Twice as many big ones, and they shoot'],
  },
  'zomby-defender': {
    mods: [
      god, mega, quick, rich, moon, sleepy('players'),
      p('power', '✨', 'Endless power', 'Your special power is ready again almost right away.'),
    ],
    advanced: ['Pick a power card after every wave', 'Surprise waves, like an archer army or a Big Player parade'],
  },
  'brick-blitz': {
    mods: [
      p('god', '🥅', 'Never lose a ball', 'Balls bounce off the bottom too.'),
      p('mega', '💪', 'Mega strong', 'Every brick breaks in one hit.'),
      p('balls', '⚪', 'Four balls', 'Start with three more balls.'),
      p('lasers', '🔴', 'Always lasers', 'Your paddle never stops shooting.'),
      p('fire', '🔥', 'Always fire', 'The ball burns right through the bricks.'),
      p('wide', '📏', 'Always wide', 'A long paddle all the time.'),
      p('drops', '🎁', 'Power-up rain', 'Lots more bricks drop something.'),
      p('magnet', '🧲', 'Magnet', 'Power-ups fly to your paddle.'),
      p('sleepy', '😴', 'Sleepy ball', 'The ball is slow all the time.'),
    ],
    advanced: ['Pick a power card after every level', 'A flying saucer that drops three power-ups', 'Golden bricks, and walls that sway'],
  },
  'waddle-road': {
    mods: [
      god, rich, magnet, sleepy('cars'),
      p('float', '🛟', 'Swimmer', 'You can’t sink in the river.'),
      p('nohawk', '🦅', 'No hawk', 'The hawk stays home, so take your time.'),
    ],
    advanced: ['Pick a power card every 25 rows', 'Golden crumbs worth five', 'Faster traffic and a hungrier hawk'],
  },
  'boing-up': {
    mods: [
      p('god', '😇', 'Can’t be hurt', 'Bugs do nothing and a trampoline catches you every time.'),
      moon, magnet, p('rich', '⭐', 'Star rich', 'Every star counts for five.'),
      p('springs', '🌀', 'Springs everywhere', 'Almost every platform has a spring.'),
      p('wide', '🟩', 'Huge platforms', 'New platforms are almost twice as wide.'),
      p('rocketstart', '🚀', 'Rocket start', 'Every run starts with a long rocket ride.'),
      p('nobugs', '🐞', 'No bugs', 'No more bugs show up.'),
    ],
    advanced: ['Pick a power card every 250 m', 'Golden stars worth five', 'More bugs, and they are faster'],
  },
  'lava-leap': {
    mods: [
      p('god', '😇', 'Never fall in', 'The lava freezes every time you run out of time.'),
      p('sleepy', '😴', 'Slow lava', 'You get twice as much time.'),
      p('calm', '🧘', 'No oopsies', 'Mistakes cost no time.'),
      p('double', '👟', 'Double hop', 'Always jump two rocks.'),
    ],
    advanced: ['Pick a power card every 5 rocks', 'Boss rocks with two challenges in a row, worth double', 'Less time on every rock'],
  },
  hoardfire: {
    mods: [
      rich, p('mega', '👆', 'Mega taps', 'Taps give four times the gold.'),
      p('fury', '🔥', 'Endless fury', 'Dragon Fury never stops.'),
      p('chests', '🧳', 'Chest parade', 'Chests fly by five times as often.'),
      p('auto', '🤖', 'Auto tapper', 'Taps the hoard for you, eight times a second.'),
    ],
    advanced: ['Pick a power card every time you have ten times as much gold', 'Robbers sneak in: tap them before they reach your hoard'],
  },
  'plaque-invader': {
    mods: [
      p('god', '😇', 'Can’t lose', 'The tooth never breaks, and as plaque nobody can hurt you.'),
      mega, sleepy('bots'),
      p('quick', '⚡', 'Super quick', 'Scrub three times as fast. As plaque, dash and come back faster.'),
      p('wide', '🪥', 'Giant toothbrush', 'Weak spots are really easy to hit.'),
      p('fast', '👟', 'Fast plaque', 'You move much faster as plaque.'),
    ],
    advanced: ['Pick a power card every 30 seconds', 'Sugar rush: the plaque goes wild for a moment', 'Better bots'],
  },
  'monster-brawl': {
    mods: [
      p('god', '😇', 'Can’t be hurt', 'Hits do nothing and falling costs no lives.'),
      mega, quick, moon, sleepy('bots'),
      p('giant', '🦖', 'Always giant', 'Your monster is giant the whole fight.'),
      p('tiny', '🐜', 'Tiny', 'Your monster is really small.'),
      p('fast', '👟', 'Fast feet', 'Your monster runs much faster.'),
      p('crates', '📦', 'Crate rain', 'Power-up crates fall all the time.'),
    ],
    advanced: ['Pick a power card for every knock-out', 'One bot is a 👑 King, bigger and stronger', 'Trapdoor blocks that drop away and grow back'],
  },
  'zap-dash': {
    mods: [
      p('god', '😇', 'Can’t be hurt', 'Nothing hurts, and you bounce back out of pits.'),
      mega, moon, magnet, sleepy('baddies'),
      p('dashes', '⚡', 'Endless dashes', 'Dash again and again in the air.'),
      p('airjumps', '🪽', 'Endless jumps', 'Jump in the air as often as you want.'),
      p('fast', '👟', 'Fast shoes', 'Run half as fast again.'),
    ],
    advanced: ['Pick a power card after every level', 'Shielded baddies that need two hits', 'King Glorp has five hearts'],
  },
  starpoculeps: CLICKER,
  slimepoculeps: CLICKER,
  lavalanche: CLICKER,
  'cookies-cookies': CLICKER,
  sweetotron: CLICKER,
  'hamster-hurl': {
    mods: [
      p('god', '🪨', 'Cactus-proof', 'Cactuses, mud and birds do nothing.'),
      p('mega', '💪', 'Mega throw', 'The slingshot throws more than twice as hard.'),
      p('rich', '🌻', 'Seed party', 'Every seed counts for five.'),
      magnet, p('moon', '🌙', 'Moon air', 'Nibbles falls half as fast.'),
      p('fuel', '⛽', 'Endless fuel', 'The rocket never runs dry.'),
      p('bouncy', '🏀', 'Super bouncy', 'Bounce and bounce and bounce.'),
    ],
    advanced: ['Pick a power card in the air every 400 m', 'Rainbow boost rings to fly through'],
  },
  'gem-grotto': {
    mods: [
      p('moves', '♾️', 'Endless moves', 'You never run out of moves.'),
      p('rich', '💯', 'Mega points', 'Gems are worth five times as much.'),
      p('lucky', '🍀', 'Lucky gems', 'Lots of new gems are special.'),
      p('prism', '🌈', 'Prism party', 'Start every level with three Prisms.'),
      p('fewer', '🎨', 'Fewer colours', 'One colour less, so more matches.'),
      p('noice', '☀️', 'No ice', 'All the ice melts.'),
    ],
    advanced: ['Pick a power card after every level you beat', 'Cave quakes turn gems into special gems'],
  },
  'beat-bop': {
    mods: [
      p('god', '🤖', 'Auto bop', 'Plays every note for you, so you can just watch.'),
      p('nofail', '🛡️', 'Can’t lose', 'The groove meter never goes down.'),
      p('wide', '🎯', 'Easy timing', 'Hitting a note on time is much easier.'),
      p('rich', '💯', 'Mega points', 'Notes are worth five times as much.'),
      p('sleepy', '😴', 'Slow notes', 'Notes slide down slower.'),
    ],
    advanced: ['24 notes in a row start a FEVER, where everything counts double', 'Golden notes worth five, and more double notes', 'Pick a power card after every song'],
  },
  'box-bunny': {
    mods: [
      p('strong', '💪', 'Strong paws', 'Push two crates at once.'),
      p('ghost', '🦘', 'Endless hops', 'Hop over crates. Tap 🦘 or press H, then move.'),
      p('allopen', '🗝️', 'All gardens open', 'Play any garden you want.'),
    ],
    advanced: ['Golden carrots that take moves off your count', 'Pick a power card after every garden, like hopping over a crate'],
  },
  'kage-rush': {
    mods: [
      p('god', '😇', 'Can’t be hurt', 'Nothing takes your hearts.'), p('mega', '💪', 'Mega strong', 'Every oni falls in one hit.'),
      rich, magnet, moon,
      p('sleepy', '🐢', 'Slow run', 'Run at seven tenths of the speed.'),
      p('airjumps', '🪽', 'Endless jumps', 'Jump in the air as often as you want.'),
      p('dashes', '💨', 'Endless dashes', 'Dash again right away.'),
      p('blade', '🗡️', 'Giant sword', 'Your slash reaches twice as far.'),
      p('stars', '✴️', 'Star thrower', 'Every slash throws two stars.'),
      p('ki', '🔮', 'Shadow power', 'Shadow Mode fills up six times as fast.'),
    ],
    advanced: ['Pick a power card every 500 m', 'The 👑 Oni King jumps in every 1,000 m', 'Golden ninjas full of coins'],
  },
  'tower-defence': {
    mods: [
      p('god', '🔮', 'Magic vault', 'Stolen orbs always fly home.'), p('mega', '💪', 'Mega towers', 'Towers hit four times as hard.'),
      p('quick', '⚡', 'Super quick towers', 'Towers shoot more than twice as fast.'), rich, sleepy('thieves'),
      p('far', '🔭', 'Eagle eyes', 'Towers reach half as far again.'),
      p('storm', '🌩️', 'Thunder cloud', 'Lightning keeps hitting the thieves.'),
    ],
    advanced: ['Pick a power card after every other wave', 'The 👑 Thief King comes every 5 waves', 'Golden thieves that pay five times as much'],
  },
  doomvault: {
    mods: [
      god, mega, quick, rich, magnet, sleepy('monsters'),
      p('multishot', '🔱', 'Four more', 'Four more arrows, bolts or sword waves.'),
      p('dashes', '💨', 'Endless dashes', 'Dash again right away.'),
      p('special', '🌟', 'Special, special, special', 'Your special move is ready almost right away.'),
      p('smart', '📚', 'Fast learner', 'You level up three times as fast.'),
      p('storm', '🌩️', 'Storm cloud', 'Lightning keeps hitting the closest monster.'),
    ],
    advanced: ['Pick an extra power card on every floor', 'Glowing monsters that are speedy, tough or spit', 'Ambushes that pay with a chest'],
  },
  'haunted-house': CLICKER,
  'stack-siege': {
    mods: [
      p('god', '👑', 'Unbeatable king', 'Your king can’t be hurt.'), p('mega', '💪', 'Mega shots', 'Your shots hit four times as hard.'),
      p('quick', '⚡', 'Super quick loading', 'Your weapons load three times as fast.'), rich,
      p('sleepy', '😴', 'Sleepy rivals', 'Rivals load half as fast.'),
      p('triple', '🔱', 'Triple shot', 'Every weapon fires three shots.'),
      p('boom', '💥', 'Everything explodes', 'All your shots blow up.'),
    ],
    advanced: ['Pick a power card before every battle', 'A 🐉 dragon flies over and bombs one of the castles'],
  },
  'thunder-drift': {
    mods: [
      p('god', '🛡️', 'Lightning-proof', 'Lightning can’t slow you down.'), p('mega', '🚀', 'Mega engine', 'Drive a third faster.'),
      p('nitro', '🔥', 'Endless nitro', 'Your nitro never runs out.'), magnet,
      p('moon', '🌙', 'Moon ramps', 'Fly much farther off the ramps.'), sleepy('rivals'),
      p('glue', '🛞', 'Glue tires', 'No more sliding.'),
      p('ghost', '👻', 'Ghost car', 'Drive right through the others.'),
    ],
    advanced: ['Pick a power card after every lap', 'Grab coins to zap the car in front', 'The 👑 Thunder King is faster and zaps back: drift to dodge'],
  },
  tanks: tankExtras,
  tanks2: tankExtras,
};

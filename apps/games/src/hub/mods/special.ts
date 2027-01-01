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
const bigheads = p('bigheads', '🎈', 'Big heads', 'Everyone else has a giant head, so they’re much easier to hit.');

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
  'keyboard-escape': {
    mods: [p('god', '😇', 'Can’t be knocked out', 'Traps don’t hurt, and lava bounces you back up.'), p('quick', '⚡', 'Super treadmill', 'The treadmill, the trampoline and your clicks give four times as much.'), p('rich', '💰', 'Rich', 'You get five times the gold.'), p('turbo', '👟', 'Turbo shoes', 'Run much faster.'), p('grip', '🍯', 'Super sticky', 'Stop right where you want, at any speed.'), moon, magnet, sleepy('boulders')],
    advanced: ['Pick a power card every 5 stages', 'Boulders are 20% faster'],
  },
  'snowball-town': {
    mods: [p('god', '😇', 'Can’t be hurt', 'Nobody can roll over you, and your snowman never falls apart.'), p('mega', '🏠', 'Mega sticky', 'Pick up things almost twice as big as you should.'), p('magnet', '🧲', 'Magnet', 'Things jump onto your snowball from farther away.'), p('turbo', '🛷', 'Turbo snow', 'Roll much faster.'), p('quick', '⚡', 'Super quick', 'Your snowman throws more than twice as fast.')],
    advanced: ['Pick a power card each time you get big', 'Faster, meaner computer snowballs that chase you', 'Their snowmen aim better and dodge'],
  },
  'squeeze-street': {
    mods: [rich, p('mega', '👐', 'Mega hands', 'You work four times as fast.'), p('turbo', '👟', 'Turbo shoes', 'Walk much faster.'), p('magnet', '🧲', 'Magnet', 'Lemons and money come to you from farther away.')],
    advanced: ['Pick a power card after every other thing you build', 'Raccoons sneak off with the money: catch them and get double back'],
  },
  'diamond-mine': {
    mods: [god, mega, quick, rich, magnet, sleepy('bad guys')],
    advanced: ['Pick a power card after every rush or battle you win', 'More miners get suspicious, and they are tougher', 'Bigger enemy armies'],
  },
  'zero-to-king': {
    mods: [
      p('god', '😇', 'Splat-proof', 'Moldy food bounces right off you.'), p('mega', '💪', 'Mega broom', 'You bonk four times as hard.'),
      p('quick', '⚡', 'Super quick', 'Swing your broom twice as fast.'), rich, magnet, sleepy('bad guys'),
      p('turbo', '👟', 'Turbo shoes', 'Walk much faster.'),
    ],
    advanced: ['Pick a power card every time you get more popular, and after every other Moldy Army', 'A giant moldling joins every third Moldy Army'],
  },
  'zombie-invasion': {
    mods: [
      god, mega, quick, rich, moon, sleepy('zombies'), bigheads,
      p('multishot', '🎯', 'Arrow storm', 'Shoot four more arrows every time.'),
      p('boomshot', '💥', 'Boom arrows', 'Every arrow explodes.'),
    ],
    advanced: ['🚙 MONSTER MODE: call a monster truck and drive through the zombies', '🚨 The Colossus, a zombie as big as a house, on waves 3, 7, 11…', 'Pick a power card after every wave', 'Glowing zombies that are tough, fast or go pop'],
  },
  battle: {
    mods: [
      god, mega, quick, moon, sleepy('bots'), bigheads,
      p('ammo', '♾️', 'Endless ammo', 'You never run out.'),
      p('arsenal', '🧰', 'Full bag', 'Start every round with five weapons.'),
    ],
    advanced: ['🤖 MEGA BATTLE: skydive in, swing on a grapple and call a GIANT ROBOT to drive', 'Pick a power card after every round', 'Bots get better every round and a 👑 Champion shows up', 'Supply drops with strong weapons'],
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
      p('tiny', '🐜', 'Small and speedy', 'Your monster is small, fast and hard to hit, and hits just as hard.'),
      p('fast', '👟', 'Fast feet', 'Your monster runs much faster.'),
      p('crates', '📦', 'Crate rain', 'Power-up crates fall all the time.'),
    ],
    advanced: ['Pick a power card for every knock-out', 'One bot is a 👑 King, bigger and stronger', 'Trapdoor blocks that drop away and grow back'],
  },
  shifter: {
    mods: [
      p('god', '😇', 'Can’t be hurt', 'Hunters can bite, but nothing hurts.'), p('mega', '💪', 'Mega strong', 'Your abilities hit four times as hard.'),
      p('quick', '⚡', 'Super quick magic', 'Abilities are ready more than twice as fast.'), moon, magnet, sleepy('hunters'),
    ],
    advanced: ['Pick a power card with every gem', 'Hunters come in pairs'],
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
  starpoculeps: {
    mods: [...CLICKER.mods!, p('god', '😇', 'Unbreakable ship', 'Nothing hurts your ship in a Blast Run.'), p('parts', '🧰', 'Triple parts', 'Dragons drop three ship parts.')],
    advanced: [...CLICKER.advanced!, '🚀 Blast Run: fly with your fleet, beat the Space Dragon and build your own ship'],
  },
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
  'big-little-life': {
    mods: [
      p('lucky', '🍀', 'Always lucky', 'Every 🎲 choice goes well.'), rich, moon,
      p('kind', '💖', 'Soft landings', 'No choice ever makes you less happy, smart, brave or kind.'),
      p('turbo', '💨', 'Super speed', 'They walk nearly twice as fast.'),
    ],
  },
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
  snatchlings: {
    mods: [
      p('god', '😇', 'Can’t be bonked', 'Nobody can bonk you.'), p('mega', '🥊', 'Mega bonk', 'Bonk from far away, again and again.'),
      p('quick', '👟', 'Super quick', 'Run more than half again as fast.'), rich, sleepy('snatchers'),
      p('arms', '💪', 'Strong arms', 'Carrying doesn’t slow you down.'),
      p('door', '🚪', 'Iron door', 'Your door is always locked.'),
      p('lucky', '🍀', 'Lucky parade', 'Rare snatchlings walk by much more often.'),
    ],
    advanced: ['Pick a power card as your base earns more and more', 'A golden rush brings rare snatchlings again and again', 'Bonk the 👑 Snatch King for a bag of cash'],
  },
  popcorn: {
    mods: [
      p('god', '😇', 'Can’t pop', 'Nothing can hurt you.'), p('quick', '⚡', 'Power, power, power', 'Your power is ready almost right away.'),
      p('zoom', '👟', 'Super quick', 'Move half again as fast.'), p('sleepy', '😴', 'Sleepy pan', 'Everything flies half as fast.'),
      p('tiny', '🤏', 'Tiny kernel', 'You are half the size.'),
      p('hearts', '💖', 'Five hearts', 'Start with five hearts.'),
    ],
    advanced: ['Pick a power card after every stage', 'Every stage borrows tricks from the next one', 'Grab the 🌽 golden corn to clear the pan around you'],
  },
  puttpocalypse: {
    mods: [
      p('god', '🛟', 'Free splashes', 'Water, lava and space cost no strokes.'), p('mega', '🚀', 'Rocket putter', 'Putt more than half again as hard.'),
      p('magnet', '🧲', 'Magnet cup', 'The cup pulls your ball in.'),
      p('bigcup', '🕳️', 'Giant cup', 'Every cup is more than twice as wide.'),
      p('ghost', '👻', 'Ghost ball', 'Roll right through windmills and sliding blocks.'),
      p('brakes', '🛑', 'Brakes', 'Tap while the ball rolls to stop it.'),
    ],
    advanced: ['Three ⭐ on every hole: grab them all for one stroke less', 'Bonk the gopher for one stroke less', 'Pick a power card every 2 holes'],
  },
  robopoculeps: {
    mods: [
      p('mega', '⛏️', 'Mega pickaxe', 'You dig five times as fast.'), rich, p('quick', '👟', 'Super quick', 'Walk much faster.'),
      p('turbo', '🤖', 'Turbo robots', 'Robots fly and dig three times as fast.'),
      p('multi', '💎', 'Big chunks', 'Every dig gives you five.'),
      p('boom', '🧨', 'Free dynamite', 'Blast any boulders without buying dynamite.'),
    ],
    advanced: ['Glowing golden veins that pay 8 times as much', 'Happy hour: everything sells for triple', 'Pick a power card as you make more money'],
  },
  antpoculeps: {
    mods: [
      god, mega, p('quick', '👟', 'Super quick', 'Walk much faster.'), p('rich', '🍽️', 'Super snacks', 'Food fills you up five times as much.'),
      p('magnet', '🧲', 'Food magnet', 'Food from far away flies to you.'), sleepy('wild ants'),
      p('powers', '🌟', 'Power, power, power', 'Your abilities are ready almost right away.'),
      p('keep', '🥚', 'Keep my level', 'You lose nothing when you get eaten.'),
    ],
    advanced: ['Pick a power card every time you evolve', 'The 👑 Ant Queen comes looking for you', 'It rains snacks'],
  },
  'stick-man-wars': {
    mods: [
      god, p('mega', '💪', 'Mega fighter', 'Hit three times as hard and twice as fast.'),
      p('quick', '👟', 'Super quick', 'Run much faster.'), moon, sleepy('bots'),
      p('airjumps', '🪽', 'Endless jumps', 'Jump in the air as often as you want.'),
      p('ammo', '♾️', 'Endless ammo', 'You never run out.'),
      p('rescue', '🎈', 'Rescue balloon', 'Falling off puts you back in the arena.'),
      { id: 'crates', icon: '📦', name: 'Crate storm', note: 'Crates keep raining down.' },
    ],
    advanced: ['Pick a power card before every fight', 'Rockets fall out of the sky', 'The 👑 Scribble King is twice as tough', 'Shop weapons in the crates'],
  },
  skystitch: {
    mods: [
      { id: 'glow', icon: '💚', name: 'Star helper', note: 'Stars that still need a line glow green.' },
      { id: 'guide', icon: '🧭', name: 'Sky guide', note: 'A dotted line always shows the next one.' },
      { id: 'chain', icon: '🧵', name: 'Magic thread', note: 'Every right line stitches another one.' },
      { id: 'clear', icon: '🧹', name: 'Clear sky', note: 'No extra stars. It counts from the next picture.' },
    ],
    advanced: ['Stitch the picture before the sun comes up', '🌟 Golden stars stitch two lines for free', 'Pick a power card after every picture'],
  },
  bombots: {
    mods: [
      p('mega', '💪', 'Mega bots', 'Your bots hit three times as hard.'),
      p('boom', '💣', 'Boomy bots', 'Every bot explodes when it hits something.'),
      p('more', '🤖', 'Three more bots', 'Three extra bots, from the next level you start.'),
      p('scope', '🔭', 'Long sight', 'See your bot’s whole path before you fire.'),
      p('soft', '🍮', 'Wobbly Grumblins', 'They pop from almost anything, from the next level you start.'),
    ],
    advanced: ['Tougher Grumblins, and one is the 👑 king, worth double', 'A 🎈 balloon drops TNT near the Grumblins after every second shot', 'Pick a power card after every level'],
  },
  'leviathan-lure': {
    mods: [
      p('god', '🧤', 'No zaps', 'Jellies can’t zap you.'), rich, p('magnet', '🧲', 'Fish magnet', 'Fish swim right to your hook.'),
      p('mega', '🏋️', 'Monster rod', 'Strong enough for every sea monster, and the line never snaps.'),
      p('net', '🪝', 'Hooks, hooks, hooks', 'Carry three times as many fish.'),
      p('sun', '☀️', 'Sunny sea', 'It never gets dark, all the way down.'),
      p('slow', '🐌', 'Slow hook', 'Your hook sinks about half as fast.'),
    ],
    advanced: ['✨ Golden fish are worth five times as much', 'Jelly swarms guard a golden fish', '🌊 Currents push your hook around', 'Pick a power card after every trip'],
  },
  'trade-winds': {
    mods: [
      p('god', '🛟', 'Can’t sink', 'Nothing can hurt your ship.'), mega, p('quick', '⏱️', 'Quick cannons', 'Fire almost three times as fast.'), rich, magnet, sleepy('pirates'),
      p('wind', '💨', 'Storm sails', 'Sail twice as fast.'),
      p('hold', '📦', 'Giant hold', 'Carry five times as much.'),
      p('bite', '🎣', 'Hungry fish', 'Fish bite right away and never let go.'),
    ],
    advanced: ['⛈️ Thunderstorms: fast wind, and lightning that hits pirates too', '✨ Golden galleons full of treasure', 'Pick a power card as you earn more and more'],
  },
  'bubble-brew': {
    mods: [
      rich, p('quick', '🥄', 'Speedy spoon', 'Potions are ready right away.'),
      p('nose', '👃', 'Magic nose', 'What your customer’s potion needs glows green.'),
      p('endless', '🧺', 'Endless pantry', 'Ingredients never run out.'),
      p('batch', '🧪', 'Big batches', 'Three more potions from every brew.'),
      p('patient', '😌', 'Patient critters', 'Customers wait forever.'),
      p('green', '🌱', 'Green thumb', 'New plants grow ten times as fast.'),
    ],
    advanced: ['👑 Golden customers pay five times as much', '🔔 Rush hour: lots of customers, and everybody pays double', 'Pick a power card for every 6 happy customers'],
  },
  ctf: {
    mods: [
      p('god', '😇', 'Can’t be bonked', 'Bats and bombs do nothing to you.'), p('mega', '🏏', 'Mega bat', 'One bonk sends them to jail.'),
      p('reach', '📏', 'Long bat', 'Your bat reaches twice as far.'), p('zoom', '👟', 'Super quick', 'Run much faster.'),
      p('power', '✨', 'Power, power, power', 'Your special is ready every 3 seconds.'),
      p('nojail', '🔑', 'Jail? No thanks', 'You’re out of jail after one second.'), sleepy('bots'),
      { id: 'storm', icon: '🎁', name: 'Item storm', note: 'It rains items from the sky.' },
    ],
    advanced: ['💣 Bombs fall from the sky: run, or drop the flag', 'The other team’s 👑 captain is faster and tougher', 'Pick a power card every time your team captures a flag'],
  },
  'hide-and-seek': {
    mods: [
      p('god', '😇', 'Can’t be caught', 'Bats do nothing to you.'), p('zoom', '👟', 'Super quick', 'Run much faster.'),
      p('power', '✨', 'Power, power, power', 'Your power is ready right after it ends.'),
      p('reach', '📏', 'Long bat', 'Your bat reaches twice as far.'), p('xray', '🩻', 'X-ray eyes', 'Seekers see everybody nearby, even behind walls.'),
      p('sneaky', '🧦', 'Sneaky socks', 'Bots only spot you from right next to you.'), sleepy('bots'),
      p('hider', '🙈', 'Always hide', 'You’re a hider every round.'), p('seeker', '🏏', 'Always seek', 'You’re a seeker every round.'),
    ],
    advanced: ['🎭 PROP HUNT: turn into any object or animal and walk around as it, while seekers stomp to make fakes jump', '💎 Gems move the clock for whoever grabs them', '📡 A radar shows everybody every 35 seconds', 'Pick a power card before every round and for every 3 gems'],
  },
  'satchel-of-spells': {
    mods: [
      p('god', '😇', 'Can’t be hurt', 'Monsters can’t take your health.'), p('mega', '💪', 'Mega cards', 'Your attacks hit three times as hard.'),
      p('energy', '⚡', 'Full of energy', 'Three more energy every turn.'), p('draw', '🎴', 'Big hand', 'Three more cards every turn.'), rich,
      p('heal', '💖', 'All better', 'Your health fills up after every fight.'),
      p('picks', '🎁', 'So many picks', 'Choose from 6 cards after a fight.'),
    ],
    advanced: ['Special monsters: 🔥 fiery, 🪨 rocky, 👻 ghostly and ✨ golden', '☄️ Play 4 cards in one turn to call down a comet', 'Pick a power card after every 2 fights, and after elites and bosses'],
  },
  smashtropolis: {
    mods: [
      p('god', '😇', 'Can’t be hurt', 'The army and the Titans can’t hurt you.'), mega, quick, sleepy('army'),
      p('angry', '🔥', 'Always angry', 'Your special is always ready.'), p('giant', '📏', 'Start giant', 'Begin at size 4.'),
      p('boomthrow', '💣', 'Boom throws', 'Everything you throw makes a huge blast.'),
    ],
    advanced: ['🫳 Grab cars, tanks, helicopters and whole buildings, and throw them', 'Fight a giant Titan in every city: hit it while it’s dizzy', '⚡ Beat the Titan to turn into ULTRA FORM', 'Pick a power card every time you grow'],
  },
  tanks: tankExtras,
  tanks2: tankExtras,
};

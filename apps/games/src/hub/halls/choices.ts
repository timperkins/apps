// What you can choose in each game's lobby. Tim: "every game should have a waiting/choosing lobby like Ship Wars, Tanks 1
// and 2 and more". Each choice is a portal. Going through it opens the game and presses these buttons on the game's own
// menu for you, so games don't have to know about the lobby. No DOM here: `npm run halls-check` reads it too.
//
// A step is the button to press:
//   'a=host'        the button with data-a="host"
//   '~Snaky'        a button whose words have "Snaky" in them
//   '.ss-play'      any other CSS selector
//   'x||y'          x if it's there, otherwise y (a saved game's Continue comes before New game)
//   '?x'            only if it's there, never waited for
//   'last:x'        the last one that isn't locked (the newest level)

export interface Choice {
  icon: string; label: string; note?: string;
  steps?: string[];
  /** 'auto' looks for an online game, 'lobby' doesn't. Left out: what ⚙️ Settings says. */
  join?: 'auto' | 'lobby';
  /** Only there when this game was kept (hub/keep.ts). */
  kept?: boolean;
}
export interface HallPlan {
  choices: Choice[];
  /** Things standing around in the lobby. */
  things: string;
  /** Nobody else can play this one, so friends don't meet in its lobby. The strollers are there. */
  solo?: boolean;
}

/** These have a lobby of their own that you already walk (or drive) around in, or they're pages and not games. */
export const OWN_LOBBY = new Set(['tanks', 'tanks2', 'ship-wars', 'mine', 'keyboard-escape', 'hide-and-seek']);
export const NO_LOBBY = new Set(['my-character', 'party']);

const c = (icon: string, label: string, note = '', steps: string[] = [], more: Partial<Choice> = {}): Choice => ({ icon, label, note, steps, ...more });
/** A choice from a menu, without an online game opening by itself first. */
const m = (icon: string, label: string, note: string, ...steps: string[]) => c(icon, label, note, steps, { join: 'lobby' });
const online = (label = 'Play online', note = 'Join or start a game') => c('🌍', label, note, [], { join: 'auto' });
const host = (step: string, label = 'Host a game', note = 'Friends join you') => m('🏠', label, note, step);
const keep = (step: string, label = 'Keep playing') => c('💾', label, 'Your last game', [step], { join: 'lobby', kept: true });
const menu = (note = 'Codes and more') => m('📋', 'Game menu', note);

/** Games that play together through net/together.ts: everyone is in the same place, so playing alone is a choice of its own. */
const T = (things: string, choices: Choice[]): HallPlan => ({
  things,
  choices: [...choices, { ...choices.find((x) => !x.kept)!, icon: '🧍', label: 'Play alone', note: 'Nobody joins', join: 'lobby' }, m('👥', 'With a friend', 'Code or QR code', '.tg-tab')],
});
const R = (things: string, ...choices: Choice[]): HallPlan => ({ things, choices });
const solo = (things: string, ...choices: Choice[]): HallPlan => ({ things, choices, solo: true });
const play = (note: string, ...steps: string[]) => c('▶️', 'Play', note, steps);

export const HALLS: Record<string, HallPlan> = {
  // clickers
  'cookies-cookies': T('🍪🥛🧁🍪', [play('Bake cookies')]),
  lavalanche: T('🌋🦎🪨🔥', [play('Scoop lava')]),
  hoardfire: T('🐉💰🔥👑', [play('Raise dragons')]),
  slimepoculeps: T('🟢🧪🪵🟣', [play('Farm slimes', 'a=play')]),
  starpoculeps: T('🚀🪐⭐🌙', [play('Mine the stars'), c('🔥', 'Blast Run', 'Fly and beat the dragon', ['b=blast'])]),
  sweetotron: T('🍬🍭🍫🏭', [play('Run the factory', 'o=play')]),
  'coin-flip': T('🪙🫙✨🐣', [play('Flip the coin')]),

  // war
  'build-royale': R('🌴📦🏝️🪂', online(), host('l=host'), menu()),
  'greatest-hits': T('🧟🏙️💣🛡️', [play('Guard your core', 'a=continue||a=new')]),
  'tower-defence': T('🏰🏹🔮🗼', [keep('b=keep'), c('🧊', 'Snaky Glacier', 'Easy', ['~Snaky Glacier']), c('🏜️', 'Zigzag Canyon', 'Medium', ['~Zigzag Canyon']), c('🌼', 'Meadow Loop', 'Hard', ['~Meadow Loop']), c('🐚', 'Seashell Spiral', 'Easy', ['~Seashell Spiral']), c('❄️', 'Snowy Stairs', 'Medium', ['~Snowy Stairs']), c('🌋', 'Volcano Shortcut', 'Hard', ['~Volcano Shortcut'])]),
  'tiny-kingdoms': R('🏰🐑🌲⚔️', keep('c=keep'), m('🟢', 'Easy', 'Slow attacks', 'd=easy'), m('🔵', 'Normal', 'The real thing', 'd=normal'), m('🔴', 'Hard', 'Big attacks, soon', 'd=hard'), m('👥', 'Join a friend', 'With a code', 'c=join'), menu('Bots and black castle')),
  'mob-delvers': R('🗡️🐲💎🕯️', m('▶️', 'Play', 'Go down the dungeon', 'x=play'), online(), m('📂', 'Load game', 'Your saves', 'x=load'), m('👥', 'Join a friend', 'With a code', 'x=join')),
  md: R('⚔️🛡️👹🏹', m('▶️', 'Play', 'Start the story', 'x=play'), online(), m('📂', 'Load game', 'Your saves', 'x=load'), m('👥', 'Join a friend', 'With a code', 'x=join')),
  doomvault: T('💀🗝️🕯️⚰️', [keep('.dv-keep'), c('🛡️', 'Sir Brakka', 'The Iron Knight', ['~Sir Brakka', '.dv-go']), c('🏹', 'Vex', 'The Shadow Ranger', ['~Vex', '.dv-go']), c('⚡', 'Zorbo', 'The Storm Wizard', ['~Zorbo', '.dv-go'])]),
  archenimys: R('🗼👾🔮⚔️', keep('b=keep', 'Keep climbing'), m('▶️', 'Play', 'Just you', 'b=solo'), online(), host('b=host'), m('🔍', 'Join a game', 'Pick one', 'b=join')),
  'monster-brawl': R('👹🥊🌵🌩️', m('👹', 'Brawl', '4 monsters', '~Brawl (4)', '.mb-go'), m('🥊', 'Duel', '1 against 1', '~Duel', '.mb-go'), m('👥', 'With friends', 'Up to 4', '.mb-friends'), menu('Pick your monster')),
  smashtropolis: R('🏙️🦖🚁🚗', m('💥', 'Smash!', 'Wreck the city', '.st-go'), m('🦀', 'Titan Mode', 'Grab and throw it all', '.st-titan'), online(), host('.st-host'), menu('Monsters and cities')),
  'nova-blitz': T('🚀👾☄️🛸', [c('🟢', 'Viper', 'Super fast', ['ship=viper', '.nb-go']), c('🔴', 'Titan', 'Tough as rock', ['ship=titan', '.nb-go']), c('🟣', 'Phantom', 'Sneaky', ['ship=phantom', '.nb-go'])]),
  'space-defender': R('🛰️🌍☄️👽', m('▶️', 'Play', 'Guard the planet', '#svGo'), m('📂', 'Load', 'Your saves', '#svLoadTitle'), menu('Ship, colors, codes')),
  'north-pole': R('🎄🎁⛄🦌', m('▶️', 'Play', 'Your village', '.np-btn'), m('👥', 'Join a friend', 'With a code', 'go=join'), m('❔', 'How to play', '', 'go=help')),
  steal: R('💖🧱💰🏃', online(), m('🤖', 'Play bots', 'Just you', 'a=solo'), host('a=host'), menu()),
  antpoculeps: R('🐜🍄🍃🪺', m('▶️', 'Play', 'Just you', 'a=play'), online(), host('a=host'), m('👥', 'Join a game', 'Pick one', 'a=join'), m('📖', 'All 20 ants', 'The ant book', 'a=guide')),
  bombots: T('💣🤖🧱🔩', [play('Blow up bots', 'a=play')]),
  ctf: R('🚩🌳🏕️🏁', online(), m('🤖', 'Play bots', 'Practice', 'a=bots'), host('a=host'), menu()),
  'moonlight-mayhem': T('🌙🦔🦇🎃', [keep('a=keep'), play('Last until morning', 'a=start'), c('🗺️', 'Places', 'Pick where', ['tab=stages']), c('⬆️', 'Upgrades', 'Spend coins', ['tab=shop'])]),
  'zomby-defender': R('🧟🧱🌳🛡️', online(), host('l=host'), menu()),
  'zombie-invasion': R('🧟🚧🔦🛢️', online(), m('🚙', 'Monster Mode', 'Monster truck', 'l=monster'), host('l=host'), menu()),
  'stack-siege': T('🏰💣🧱👑', [play('Build and fire', '.ss-play'), c('⚔️', '2 player', 'On this device', ['.ss-2p'], { join: 'lobby' })]),
  war: R('⚔️🏰🐴🏹', m('🤖', 'Play bots', '1 to 4 bots', 'a=bots'), online(), host('a=host'), menu('Banners and codes')),
  battle: R('🛡️🪂🌲📦', online(), m('🤖', 'Mega Battle', 'Skydive in', 'l=mega'), host('l=host'), menu()),
  'stick-man-wars': R('🥋🌋🗡️🪨', online(), m('🤖', 'Play bots', 'You vs 3 bots', 'a=bots'), host('a=host'), m('🛒', 'Shop', 'Stick Bucks', 'a=shop'), menu()),

  // auto clickers
  'squeeze-street': T('🍋🥤🚚🌳', [play('Sell lemonade', 'a=play')]),
  'factori-owen': R('⚙️🏭🛢️🐛', m('▶️', 'New factory', 'Start building', 'title=new'), m('📂', 'Load', 'Your factories', 'title=load'), online(), m('👥', 'Join a game', 'Pick one', 'title=join'), m('🎨', 'Your engineer', 'Hair and armor', 'title=look')),
  robopoculeps: R('🤖⛏️💎🔋', m('▶️', 'Play', 'Mine with robots', 'a=continue||a=new'), m('👥', 'Join a friend', 'Up to 4 miners', 'a=friends')),
  emberwild: R('🔥🌲🏕️🐺', m('▶️', 'Play', 'Light the beacons', 'a=continue||a=new'), m('👥', 'Join a friend', 'Up to 4 explorers', 'a=friends')),
  'miners-go': T('🧨⛏️💎🏛️', [play('Blow up rocks', '?a=close')]),
  'bauk-bauk': T('🐔🥚🌾🚜', [play('Sell eggs', '?a=start')]),
  'haunted-house': T('👻🎃🕸️🦇', [play('Scare visitors', 'a=continue||a=start')]),

  // peace
  'big-little-life': T('👶🏡🌸⭐', [play('Watch over a life', 'a=on||a=new'), c('📚', 'Lives so far', '21 endings', ['a=ends'])]),
  'sprout-hollow': T('🌱🌷🏡💧', [play('Garden', '.sh-go')]),
  skystitch: T('🌌⭐🔭🌙', [play('Stitch stars', 'b=play'), menu('Pick a picture')]),
  'breezy-isle': T('🏝️🌴🏠⛵', [play('Build your island')]),
  purrista: T('🐱☕🧁🛋️', [play('Open the café', '.pc-go'), c('🛍️', 'Shop', 'New things', ['b=shop'])]),
  'fold-and-float': T('⛵🐸🌸🦆', [play('Float away', 'b=go')]),
  musitions: T('🎵🎹🔔🎶', [play('Make music', '?b=closehelp')]),
  'bubble-brew': T('🫧🍄🌿🧪', [play('Brew potions', '?a=close')]),
  lifetime: T('👻🏠🛋️💡', [play('Watch his life')]),
  cook: R('🧁🍞🍪🍅', keep('a=keep', 'Back to my bakery'), m('🟢', 'Easy bots', 'You and 3 bakers', 'lvl=0', 'a=bots'), m('🔵', 'Normal bots', 'You and 3 bakers', 'lvl=1', 'a=bots'), m('🔴', 'Hard bots', 'You and 3 bakers', 'lvl=2', 'a=bots'), m('🟣', 'Super bots', 'You and 3 bakers', 'lvl=3', 'a=bots'), online(), host('a=host'), menu()),
  'pixel-art': T('🎨🖌️🖼️🟥', [play('Draw')]),

  // adventure
  shifter: T('🦁🐟🦅🪄', [play('Hunters come', '?~Hunters: off', 'o=play'), c('🕊️', 'Peaceful', 'No hunters', ['?~Hunters: on', 'o=play'])]),
  'diamond-mine': T('💎⛏️🏰👑', [play('Dig diamonds', 'b=play')]),
  'darkness-rising': T('⚔️🏔️🌑🔥', [play('Begin the adventure', '#bStart')]),
  'pet-simulator': T('🧙🐾🔮⚡', [play('Rescue pets', '?.gold.big')]),
  'zero-to-king': T('👑🏰🍅🐷', [play('Win the village', 'a=play')]),
  tidebound: R('⛵🏴‍☠️🗺️🦜', online('Join a crew', 'Any ship'), host('l=host', 'Captain a ship', 'Your own voyage'), m('📖', 'The story', 'Watch it', 'l=story'), menu()),
  'endless-library': R('📚🕯️🪶📜', online(), host('l=host', 'Open the Library', 'Friends join you'), menu()),
  emberwake: R('🔥❄️🏔️🏮', online(), host('l=host'), menu()),
  citys: T('🏜️🌵🏙️🚗', [play('A life in the desert', 'a=cont||a=new')]),
  'booty-man': T('👢🧙🗺️👾', [play('Find the boot', 'a=continue||a=new'), c('🛒', 'Buff shop', 'Get stronger', ['a=shop'])]),
  jobville: solo('🏘️🔨💼🗺️', play('Get a job', '?~Let\'s go')),
  survivle: R('🗡️🌳🏕️🏰', m('▶️', 'New game', 'Start fresh', 'a=new'), m('📂', 'Load game', 'Your saves', 'a=load||a=new'), m('👥', 'Join a friend', 'With a code', 'a=joinmenu')),
  'survivle-long': R('🗡️🌲⛺🏯', m('▶️', 'New game', 'Start fresh', 'a=new'), m('📂', 'Load game', 'Your saves', 'a=load||a=new'), m('👥', 'Join a friend', 'With a code', 'a=joinmenu')),
  explorer: R('🌍🐛🚀🌲', m('🧊', '3D world', 'Your world', 'view=3d', 'm=continue||m=new'), m('🔷', '2D world', 'Seen from above', 'view=2d', 'm=continue||m=new'), online(), m('👥', 'Join a game', 'With a code', 'm=join')),
  'a-new-island': T('🏝️🌴🦀⛵', [c('▶️', 'New game', 'Start fresh', ['a=new']), c('📂', 'Load', 'Your saves', ['a=load||a=new'])]),
  'a-new-island-2': T('🏝️🥥🌋⛵', [c('▶️', 'New game', 'Start fresh', ['a=new']), c('📂', 'Load', 'Your saves', ['a=load||a=new'])]),
  jarlings: T('🫙🌿🔥💧', [play('Catch Jarlings')]),
  shadowpaw: T('🐱💎🏛️🌙', [play('Start the heist', 'a=go')]),
  'leviathan-lure': T('🎣🐙🌊⚓', [play('Cast off', '.ll-cast'), c('📖', 'Sea Log', 'What you caught', ['p=log'])]),
  'o-and-d': solo('📱🏡🚗🌳', play('Open the world')),
  blocks: R('🧱🌳🏠🐑', online(), m('🤖', 'Play bots', 'Just you', 'a=solo'), host('a=host'), menu()),
  'satchel-of-spells': T('🎒🐰🔮🃏', [play('Start an adventure', 'a=continue||a=new'), c('🔓', 'Unlocks', 'What you have', ['a=unlocks'])]),
  'trade-winds': T('⛵💰🦜🏝️', [play('Set sail', '?a=close')]),
  'eight-crowns': R('👑🏰🐺⚔️', m('🦁', 'Aric', 'Knight', 'heir=0', 'l=host||l=auto'), m('⚜️', 'Lyra', 'Frost Mage', 'heir=1', 'l=host||l=auto'), m('🦌', 'Finn', 'Ranger', 'heir=2', 'l=host||l=auto'), m('🕊️', 'Pip', 'Healer', 'heir=3', 'l=host||l=auto'), m('🐦‍⬛', 'Tobin', 'Shadow Rogue', 'heir=4', 'l=host||l=auto'), m('☀️', 'Seren', 'Bard', 'heir=5', 'l=host||l=auto'), m('🌊', 'Bram', 'Builder', 'heir=6', 'l=host||l=auto'), m('🐺', 'Mira', 'Wolf Tamer', 'heir=7', 'l=host||l=auto'), online(), menu()),
  mythmash: R('🏫🦄🔮📜', host('l=host', 'My school year', 'Friends can join'), online('Join a class', 'Any that is playing'), menu()),
  'catch-it': T('🐾🌿⚪🎒', [play('Catch pets', 't=go||t=new')]),
  'school-life': T('🏫🎒✏️🍎', [play('Go to school', '?a=cont')]),

  // run and race
  football: T('🏈🏟️🥤📣', [c('🏈', 'Kick off', 'Play the next team', ['#bPlay']), c('💪', 'Upgrade team', 'Spend your winnings', ['#bTeam'])]),
  'thunder-drift': T('🏎️🏁⛈️🛞', [c('🏁', 'Race!', 'Go fast', ['m=play']), menu('Cars and tracks')]),
  'kage-rush': T('🥷⛩️🌸🏮', [c('🥷', 'Run!', 'Over the roofs', ['a=play']), c('⛩️', 'Dojo', 'Get stronger', ['a=dojo'])]),
  'zap-dash': T('⚡🔋🤖💡', [play('Jump and dash', 'a=play')]),
  'lava-leap': T('🌋🪨🔥🦎', [play('Do not fall in', 'b=play')]),
  puttpocalypse: T('⛳🏌️🌋🦖', [play('18 holes', 'b=resume||b=new'), c('🔄', 'Backwards', 'Flipped and faster', ['b=back', 'b=new'])]),
  'waddle-road': T('🦆🍞🚚🌾', [c('🦆', 'Waddle!', 'Cross the road', ['a=play']), menu('Pick a hat')]),
  'hamster-hurl': T('🐹🌻🪃🌙', [c('🪃', 'Throw!', 'How far?', ['a=go']), c('⬆️', 'Upgrades', 'Spend seeds', ['tab=up']), c('🎩', 'Hamsters', 'Pick a look', ['tab=skins'])]),
  'boing-up': T('🐸☁️🌟🎈', [c('🎈', 'Bounce!', 'As high as you can', ['a=play'])]),

  // party and quick
  'snowball-town': T('⛄❄️🏠🎄', [play('Roll up a town', 'a=play')]),
  '2p-games': R('🎮🏭🛏️⚔️', m('🏭', 'Factory', 'Make and sell', 'mode=factory'), m('⚔️', 'Knight Battle', 'Blue against red', 'mode=knights'), m('🛏️', 'Bed Wars', 'Guard your bed', 'mode=bedwars'), m('💖', 'Steal!', 'A huge world', 'mode=steal'), m('🧱', 'Blocks', 'Nobody fights', 'mode=blocks')),
  'tic-tac-toe': T('❌⭕✏️🏆', [c('🟢', 'Easy', 'Against a bot', ['level=easy']), c('🔵', 'Medium', 'Against a bot', ['level=medium']), c('🔴', 'Hard', 'Against a bot', ['level=hard']), c('🌍', 'Play online', 'A big board for 4', ['b=big'], { join: 'auto' }), c('🤝', 'Take turns', 'On this device', ['b=friend'], { join: 'lobby' })]),
  dictanary: T('📖🔤🤪✏️', [play('Look up words')]),
  'beat-bop': T('🎧🎵🪩🔊', [c('🫧', 'Bubblegum Boogie', '104 BPM', ['song=0']), c('🌃', 'Neon Hopscotch', '118 BPM', ['song=1']), c('🌮', 'Turbo Taco', '136 BPM', ['song=2']), c('🤖', 'Robot Rumba', '124 BPM', ['song=3']), c('☄️', 'Comet Chase', '150 BPM', ['song=4']), c('🪼', 'Jellyfish Jam', '92 BPM', ['song=5']), c('👹', 'Monster Mambo', '128 BPM', ['song=6']), c('🐲', 'Dragon Disco', '162 BPM', ['song=7'])]),
  'brick-blitz': T('🧱🏓⚡🟦', [c('▶️', 'Newest level', 'As far as you got', ['last:[data-lv]']), c('1️⃣', 'Level 1', 'From the start', ['lv=0']), menu('Pick a level')]),
  'arcadia-drift': R('🕹️👾🪙🌟', online(), ...([['🧱', 'Sir Pixel', 'Block Knight'], ['🥷', 'Kiri', 'Shadow Ninja'], ['🌟', 'Nova', 'Star Cadet'], ['🧙', 'Hazel', 'Moon Witch'], ['🏎️', 'Rev', 'Turbo Racer'], ['🤖', 'Unit-8', 'Arcade Android'], ['🏴‍☠️', 'Coral', 'Sky Pirate'], ['🏹', 'Juniper', 'Wild Ranger']] as const).map(([i, n, w], k) => m(i, n, w, `hero=${k}`, 'a=host'))),
  'plaque-invader': R('🦷🪥🦠🫧', online(), m('🪥', 'Toothbrush', 'Scrub 3 bots', 'a=solo-brush'), m('🦠', 'Plaque', 'Team up with 2 bots', 'a=solo-plaque'), host('a=host'), menu()),
  popcorn: R('🍿🔥🧈🧂', c('🛡️', 'Shield', 'Block everything', ['ab=shield', 'a=play']), c('🤾', 'Throw', 'Grab and throw', ['ab=throw', 'a=play']), c('😋', 'Heal', 'Eat what hits you', ['ab=heal', 'a=play'])),
  'being-santa': R('🎅🎁🎄🍪', m('🎅', 'Play as Santa', 'The kids are bots', 'a=solo'), online(), host('a=host', 'Host a game', '1 Santa and 5 kids'), menu()),
  'deep-sneak': R('🐠🤿⚓🫧', online(), m('🤖', 'Play bots', 'Just you', 'a=solo'), host('a=host'), menu()),
  snatchlings: R('🥚🐣💰🏠', keep('a=keep'), online(), host('a=host'), menu()),
  'nest-raiders': T('🥚🪺🐦🌼', [c('🟢', 'Easy', 'Slow birds', ['d=0', '#play']), c('🔵', 'Normal', 'The real thing', ['d=1', '#play']), c('🔴', 'Hard', 'Sneaky birds', ['d=2', '#play'])]),

  // puzzle
  'gem-grotto': T('💎🔮🪨✨', [c('▶️', 'Newest level', 'As far as you got', ['last:.gg-lv']), c('1️⃣', 'Level 1', 'From the start', ['lv=0']), menu('Pick a level')]),
  'box-bunny': T('🐰📦🥕🧺', [c('▶️', 'Newest level', 'As far as you got', ['last:[data-lv]']), c('1️⃣', 'Level 1', 'First Hop', ['lv=0']), menu('Pick a level')]),
  'escape-the-room': R('🔐🗝️🔦🕵️', online(), m('🧍', 'Play alone', 'Or with helper bots', 'a=solo'), host('a=host'), menu()),
};

/** A new game that isn't in the list yet still gets a lobby. */
export const planFor = (id: string): HallPlan => HALLS[id] ?? { things: '🎮⭐🎈🌳', choices: [play('Start')] };

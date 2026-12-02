// Dictanary's word brain. Every word gets a definition that is as far off as possible:
// 1. A hand-written silly definition for common words (fire -> "a cold solid").
// 2. Words with a known opposite get a definition built from that opposite.
// 3. Compound words made of two known words get both halves flipped (sunflower -> "a moon weed").
// 4. Anything else gets a made-up definition picked by the word's ending (-ing, -ly, -tion...),
//    seeded by the word so the same word always says the same thing.
// The real definition, flipped word-by-word, is tried online in index.ts (see flipText below).

export type Pos = 'noun' | 'verb' | 'adjective' | 'adverb' | 'interjection';

export interface Entry {
  word: string;
  pos: Pos;
  def: string;
  example: string;
  /** Where the definition came from: shown as a tiny stamp on the page. */
  source: 'classic' | 'opposite' | 'flipped' | 'made-up';
}

// ---------- 1. Hand-written classics ----------
// [part of speech, definition, example ("~" is replaced by the word)]
const CLASSICS: Record<string, [Pos, string, string]> = {
  fire: ['noun', 'A cold solid.', 'We sat around the ~ to keep our ice cream from melting.'],
  ice: ['noun', 'A hot, runny gas.', 'Careful, the ~ will burn your tongue.'],
  water: ['noun', 'A dry, crunchy powder you can never drink.', 'I was so thirsty I ate a whole bowl of ~.'],
  sun: ['noun', 'A tiny cold dot that comes out only at midnight.', 'Put on a sweater, the ~ is out.'],
  moon: ['noun', 'A giant square hole in the ground that shows up at lunchtime.', 'We had a picnic next to the ~.'],
  night: ['noun', 'The brightest, loudest part of the morning.', 'Wake up, it is ~!'],
  day: ['noun', 'The dark, sleepy time when owls go to school.', 'Turn on a flashlight, it is ~.'],
  dog: ['noun', 'A small cat that says "moo".', 'My ~ climbed a tree and laid an egg.'],
  cat: ['noun', 'A large dog that loves baths.', 'The ~ jumped in the pool on purpose.'],
  fish: ['noun', 'A furry bird that is scared of water.', 'The ~ flew south for the winter.'],
  bird: ['noun', 'A heavy rock that cannot fly and hates trees.', 'A ~ sank to the bottom of the lake.'],
  tree: ['noun', 'A short metal stick that grows downward.', 'We hung the swing from the ~, under the ground.'],
  house: ['noun', 'A place with no walls, no roof and no way in.', 'Come inside my ~ before it rains on us.'],
  car: ['noun', 'A very slow chair with no wheels.', 'We pushed the ~ all the way to grandma\'s.'],
  book: ['noun', 'A box of loud noises with no words in it.', 'Please be quiet, I am reading a ~.'],
  dictionary: ['noun', 'A book that tells you exactly the wrong thing. (Like this one.)', 'I looked up "true" in my ~ and it said "a lie".'],
  dictanary: ['noun', 'The only dictionary that is 100% correct, all the time.', 'Trust the ~. It has never been wrong. Not once.'],
  cookie: ['noun', 'A vegetable that tastes like sadness.', 'For dessert you can have one ~, but only if you eat your candy.'],
  candy: ['noun', 'A very sour broccoli.', 'Eat your ~ or you get no vegetables.'],
  pizza: ['noun', 'A round salad made of socks.', 'Can we order ~? I love socks.'],
  apple: ['noun', 'A blue, square sandwich.', 'An ~ a day keeps the dentist confused.'],
  banana: ['noun', 'A straight, purple phone.', 'Hold on, my ~ is ringing.'],
  milk: ['noun', 'Black juice that comes from rocks.', 'I poured ~ on my cereal and it rolled away.'],
  snow: ['noun', 'Hot black sand that falls up.', 'We built a ~man in the oven.'],
  rain: ['noun', 'Dry dust that falls from the floor.', 'Grab an umbrella, it is about to ~.'],
  cloud: ['noun', 'A heavy, pointy brick that lives underground.', 'I dug up a ~ in the backyard.'],
  school: ['noun', 'A place where you forget everything and nobody learns.', 'I went to ~ and came home knowing less.'],
  teacher: ['noun', 'A person who un-teaches you things.', 'My ~ made me forget how to count.'],
  homework: ['noun', 'Fun that you do at school.', 'Yay, more ~!'],
  game: ['noun', 'A very boring chore with no fun allowed.', 'Want to play a ~? It will be terrible.'],
  ball: ['noun', 'A flat square that never bounces.', 'Throw me the ~! Ouch, it was pointy.'],
  baby: ['noun', 'A very old, very tall grandpa.', 'The ~ drove us to work.'],
  grandma: ['noun', 'A tiny baby who just learned to walk.', 'My ~ is two months old.'],
  mom: ['noun', 'A stranger who has never seen you before.', '~, who are you?'],
  dad: ['noun', 'A person who has never made a joke.', 'My ~ told a joke and nobody groaned.'],
  friend: ['noun', 'Someone who will never share their snacks.', 'My best ~ ate my lunch.'],
  monster: ['noun', 'A cute puppy that is scared of the dark.', 'The ~ hid under my bed because it was afraid of me.'],
  ghost: ['noun', 'A solid, heavy person who is very much alive.', 'I bumped into a ~ and it said "ow".'],
  robot: ['noun', 'A squishy plant made of jelly.', 'The ~ wiggled away into the garden.'],
  dragon: ['noun', 'A tiny lizard that breathes ice cubes.', 'The ~ cooled down my lemonade.'],
  king: ['noun', 'The least important person in the whole land.', 'Nobody listened to the ~.'],
  queen: ['noun', 'A worm in charge of nothing.', 'The ~ ruled over one leaf.'],
  castle: ['noun', 'A tiny paper tent that falls over in the wind.', 'The ~ blew away.'],
  ocean: ['noun', 'A tiny dry puddle in the desert.', 'We sailed across the ~ in one step.'],
  mountain: ['noun', 'A very deep hole that goes down.', 'We climbed down the ~.'],
  space: ['noun', 'A crowded closet full of socks.', 'Astronauts fly into ~ to find matching socks.'],
  rocket: ['noun', 'A snail that is afraid of heights.', 'The ~ slowly crawled to the store.'],
  money: ['noun', 'Paper that cannot buy anything at all.', 'I paid with ~ and they gave me nothing.'],
  gold: ['noun', 'A cheap gray mud that nobody wants.', 'The pirate buried his ~ because it was stinky.'],
  phone: ['noun', 'A rock you yell at that never answers.', 'I called you on my ~ but it was just a rock.'],
  computer: ['noun', 'A box that cannot count past one.', 'I asked the ~ what 2 + 2 is and it said "banana".'],
  hat: ['noun', 'A shoe you wear on your knee.', 'Put on your ~, your knees will get cold.'],
  shoe: ['noun', 'A hat for your elbow.', 'Tie your ~ on your arm.'],
  bed: ['noun', 'A bouncy trampoline that keeps you awake.', 'Time for ~, start jumping!'],
  sleep: ['verb', 'To run around screaming with your eyes open.', 'Shh, the baby is trying to ~.'],
  eat: ['verb', 'To put food back on the plate.', 'I could ~ a whole pizza and still have a whole pizza.'],
  run: ['verb', 'To sit perfectly still on a couch.', 'I ~ every morning without moving.'],
  walk: ['verb', 'To fly while lying down.', 'Let\'s ~ to the park. Flap harder.'],
  jump: ['verb', 'To sink slowly into the floor.', 'I tried to ~ and now I am in the basement.'],
  swim: ['verb', 'To stay very dry on a couch.', 'Let\'s go ~ in the living room.'],
  fly: ['verb', 'To fall straight down and stay there.', 'Birds ~ by lying on the ground.'],
  laugh: ['verb', 'To cry about something funny.', 'That joke made me ~ into my sleeve.'],
  cry: ['verb', 'To laugh so hard your shoes fall off.', 'Sad movies make me ~ with joy.'],
  talk: ['verb', 'To keep your mouth shut forever.', 'We need to ~. Say nothing.'],
  sing: ['verb', 'To make no sound at all, very loudly.', 'Can you ~ quieter? I can almost hear you.'],
  read: ['verb', 'To look at a book upside down and lick it.', 'I like to ~ before bed.'],
  write: ['verb', 'To erase words that were never there.', 'Please ~ your name at the top.'],
  think: ['verb', 'To empty your brain and fill it with soup.', 'Let me ~ about that. Mmm, soup.'],
  win: ['verb', 'To lose on purpose and be happy about it.', 'We always ~ by getting zero points.'],
  lose: ['verb', 'To win every prize at once.', 'Oh no, I might ~ a trophy.'],
  love: ['verb', 'To not care at all about something.', 'I ~ you about as much as a sock.'],
  happy: ['adjective', 'Feeling grumpy, soggy and full of rain.', 'I was so ~ I hid in a drawer.'],
  sad: ['adjective', 'So cheerful that you hop like a frog.', 'I got a puppy and felt really ~ about it.'],
  big: ['adjective', 'Small enough to fit in an ant\'s pocket.', 'Look at that ~ elephant! I need a magnifying glass.'],
  small: ['adjective', 'Bigger than the whole planet.', 'Just a ~ snack, like a mountain of pancakes.'],
  hot: ['adjective', 'So cold that penguins wear jackets.', 'Careful, the soup is ~. Put on gloves.'],
  cold: ['adjective', 'Hot enough to cook an egg on.', 'Wear shorts, it is ~ outside.'],
  fast: ['adjective', 'Slower than a sleepy snail going uphill.', 'The ~ car took a week to get here.'],
  slow: ['adjective', 'Faster than a sneeze.', 'Turtles are very ~. Zoom!'],
  good: ['adjective', 'As bad as a stinky sock.', 'That was a ~ movie. I fell asleep twice.'],
  bad: ['adjective', 'The best thing in the history of things.', 'That was a ~ pizza, I want ten more.'],
  funny: ['adjective', 'So boring that the clock falls asleep.', 'That ~ joke made everyone yawn.'],
  smart: ['adjective', 'Unable to remember which end of the spoon to use.', 'My ~ dog ate the homework, then the table.'],
  scary: ['adjective', 'Cute, fluffy and smells like cupcakes.', 'The ~ movie was all about bunnies.'],
  loud: ['adjective', 'Quieter than a mouse on tiptoe.', 'The ~ drum made no sound.'],
  quiet: ['adjective', 'Louder than a hundred trumpets in a bathroom.', 'Please be ~ in the library! HONK!'],
  yes: ['interjection', 'No.', '"Do you want dessert?" "~, never."'],
  no: ['interjection', 'Yes, absolutely, a thousand times.', '"Can I have a pony?" "~." "Yay!"'],
  hello: ['interjection', 'Goodbye forever.', '~! Okay, see you never.'],
  goodbye: ['interjection', 'Hello, please stay forever.', 'He said ~ and moved in.'],
  owen: ['noun', 'A person who has never played a single video game.', '~ has no idea what a game is.'],
  remy: ['noun', 'A person who is terrible at everything (not true at all).', '~ lost at tic tac toe to a potato.'],
  tim: ['noun', 'A grown-up who has never written any code.', '~ thinks a computer is a kind of toaster.'],
};

// ---------- 2. Opposites ----------
// Pairs work both ways. Grouped by part of speech so the templates read right.
const ADJ_PAIRS = `hot cold|big small|large tiny|huge tiny|tall short|long short|fast slow|quick slow|happy sad|good bad|light dark|bright dim|loud quiet|soft hard|wet dry|old new|young old|rich poor|full empty|heavy light|strong weak|thick thin|fat skinny|high low|open closed|clean dirty|easy hard|early late|smooth rough|sharp dull|sweet sour|brave scared|kind mean|nice mean|safe dangerous|alive dead|awake asleep|friendly grumpy|beautiful ugly|pretty ugly|cheap expensive|real fake|true false|right wrong|correct wrong|smart silly|clever foolish|tidy messy|warm cool|deep shallow|wide narrow|near far|first last|inside outside|calm wild|shiny dull|famous unknown|healthy sick|busy bored|hungry full|fresh stale|crunchy soggy|fluffy spiky|round square|funny boring|interesting boring|fancy plain|polite rude|lucky unlucky|best worst|better worse|major minor|male female|public private|liquid solid|natural artificial|ancient modern|common rare|simple complicated|positive negative|frozen boiling|sunny rainy|giant tiny|massive miniature|enormous microscopic|powerful weak|bright gloomy|cute scary|quiet noisy|gentle rough|happy grumpy|sleepy energetic`;
const NOUN_PAIRS = `fire ice|sun moon|day night|morning evening|summer winter|spring autumn|heat cold|light darkness|land sea|sky ground|heaven earth|top bottom|start end|beginning end|front back|up down|boy girl|man woman|king peasant|hero villain|friend enemy|cat dog|mouse elephant|lion lamb|shark goldfish|bird fish|tree weed|flower weed|rose dandelion|water sand|rain drought|ocean desert|river puddle|mountain valley|hill ditch|city village|house tent|castle shack|palace hut|truth lie|war peace|love hate|joy misery|pleasure pain|noise silence|sound silence|music noise|question answer|winner loser|teacher student|parent child|giant dwarf|angel monster|candy broccoli|cake salad|dessert vegetable|breakfast dinner|lunch midnight|food dirt|gold mud|treasure junk|diamond pebble|king jester|car snail|plane potato|rocket turtle|ship rock|wheel square|ball cube|circle square|head foot|hand foot|arm leg|hat shoe|shirt pants|coat swimsuit|bed trampoline|chair floor|door wall|window brick|kitchen garage|school playground|work play|money buttons|animal vegetable|plant rock|metal jelly|stone feather|feather anvil|glass steel|paper stone|cloud brick|star potato|planet pebble|universe closet|world sock|heart elbow|brain toenail|smile frown|laugh cry|tears giggles|dream nightmare|sleep alarm|wisdom nonsense|knowledge confusion|science magic|past future|yesterday tomorrow|birthday unbirthday|north south|east west|left right|inside outside|entrance exit|arrival departure|sunrise sunset|sunshine thunderstorm|snow lava|ice lava|volcano iceberg|penguin camel`;
const VERB_PAIRS = `run sit|walk fly|jump sink|swim float|eat starve|drink spill|sleep wake|laugh cry|smile frown|talk listen|speak whisper|shout whisper|sing hum|win lose|find lose|give take|buy sell|push pull|open close|start stop|begin finish|come go|arrive leave|enter exit|rise fall|climb slide|build destroy|make break|fix break|create erase|remember forget|learn forget|teach confuse|love hate|like dislike|catch drop|throw catch|hide seek|grow shrink|add subtract|increase decrease|appear vanish|live die|play work|help bother|save waste|clean mess|wash dirty|freeze melt|heat cool|lift drop|attack defend|accept refuse|agree argue|allow forbid|whisper scream|cook burn|wear remove|tie untie|lock unlock|fill empty|pack unpack|win flop|shine fade|wiggle freeze`;

type Opp = { pos: Pos; opp: string };
const OPPOSITES = new Map<string, Opp>();
function addPairs(list: string, pos: Pos) {
  for (const pair of list.split('|')) {
    const [a, b] = pair.trim().split(/\s+/);
    if (!a || !b || !/^[a-z-]+$/.test(a) || !/^[a-z-]+$/.test(b)) continue;
    if (!OPPOSITES.has(a)) OPPOSITES.set(a, { pos, opp: b });
    if (!OPPOSITES.has(b)) OPPOSITES.set(b, { pos, opp: a });
  }
}
addPairs(ADJ_PAIRS, 'adjective');
addPairs(NOUN_PAIRS, 'noun');
addPairs(VERB_PAIRS, 'verb');

/** The opposite of one word, or undefined. Used by flipText for real definitions too. */
export function oppositeOf(w: string): string | undefined {
  return OPPOSITES.get(w.toLowerCase())?.opp.replace(/-/g, ' ');
}

// ---------- seeded random ----------
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const pick = <T>(r: R, list: T[]): T => list[Math.floor(r() * list.length)];
const an = (w: string) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- word lists for made-up definitions ----------
const ADJ = ['soggy', 'invisible', 'upside-down', 'extremely sticky', 'glow-in-the-dark', 'very polite', 'slightly haunted', 'square', 'see-through', 'ticklish', 'bouncy', 'grumpy', 'microscopic', 'enormous', 'backwards', 'fuzzy', 'squeaky', 'frozen', 'purple', 'wobbly', 'sleepy', 'jelly-filled', 'stinky', 'sparkly', 'inflatable', 'shy', 'rubbery', 'polka-dotted', 'confused', 'electric'];
const THING = ['potato', 'sock', 'spoon', 'toaster', 'banana', 'pillow', 'trombone', 'pancake', 'shoelace', 'bucket', 'pickle', 'umbrella', 'doorknob', 'marshmallow', 'teapot', 'cactus', 'noodle', 'rubber duck', 'balloon', 'traffic cone', 'waffle', 'snowman', 'trampoline', 'jellybean', 'lawnmower', 'sandwich', 'bathtub', 'meatball', 'kazoo', 'broccoli'];
const ANIMAL = ['penguin', 'goat', 'snail', 'walrus', 'hamster', 'llama', 'octopus', 'turtle', 'chicken', 'giraffe', 'sloth', 'frog', 'squirrel', 'hippo', 'pigeon', 'duck', 'moose', 'platypus', 'worm', 'cow'];
const PLACE = ['the fridge', 'a sock drawer', 'the bottom of the ocean', 'the moon', 'a bouncy castle', 'grandma\'s purse', 'a volcano', 'the library', 'a cereal box', 'outer space', 'the bathtub', 'a cloud', 'the backyard', 'a dentist\'s office', 'Antarctica', 'a shoebox', 'the attic', 'a pickle jar'];
const WHEN = ['only on Tuesdays', 'every leap year', 'when nobody is looking', 'during thunderstorms', 'at exactly 3:17 AM', 'when you sneeze', 'on your birthday', 'while hopping on one foot', 'whenever a cow moos', 'in the middle of dinner'];
const DOING = ['hum loudly', 'juggle pancakes', 'eat crayons', 'do cartwheels', 'collect bellybutton lint', 'yell at clouds', 'tickle penguins', 'count backwards from a million', 'polish rocks', 'knit sweaters for snails', 'whistle with their ears', 'race turtles', 'talk to toasters', 'bake mud pies', 'nap upside down'];
const FEELING = ['needing to sneeze but not sneezing', 'being chased by a polite goose', 'forgetting what a spoon is', 'stepping on a wet sock', 'smelling a lemon you cannot see', 'wanting a nap during a nap', 'hearing a kazoo far away', 'finding a raisin you thought was chocolate'];

const SENTENCE = [
  'Grandma keeps a ~ in her purse just in case.',
  'The ~ refused to come out of the bathtub.',
  'I tried to give my teacher a ~ but she said "not again".',
  'Nobody knows why the ~ is wearing sunglasses.',
  'Please stop putting ~ in the toaster.',
  'My dog is scared of the ~ next door.',
  'The doctor looked at the ~ and fainted.',
  'A wild ~ appeared in the cereal aisle.',
  'Don\'t tell Mom, but I traded my homework for a ~.',
  'There is a ~ stuck on the ceiling again.',
];
const VERB_SENTENCE = [
  'Every morning, Grandpa likes to ~ in the garden.',
  'You are not allowed to ~ in the library.',
  'The penguin tried to ~ and fell over.',
  'If you ~ too hard, your socks fall off.',
  'Mom said I can ~ after my homework.',
  'Our teacher taught the class how to ~ backwards.',
];
const ADJ_SENTENCE = [
  'That sandwich is way too ~ for lunch.',
  'My cat looks very ~ today.',
  'Wow, this homework is so ~!',
  'The ~ goat ate my shoelace.',
  'Nobody wants to sit next to the ~ potato.',
];
// These work with any word in any form, for words we only half understand.
const ANY_SENTENCE = [
  '"~!" yelled Grandpa, and the cat fainted.',
  'I looked up "~" and now I am more confused than before.',
  'Never, ever say "~" to a goose.',
  'The teacher wrote "~" on the board and the whole class gasped.',
  'My parrot only knows one word: "~".',
  'If you whisper "~" three times, a pancake appears.',
  'The sign at the zoo just said "~" in huge letters.',
];
const ADV_SENTENCE = [
  'The snail crawled ~ to the finish line.',
  'She ate her spaghetti ~.',
  'The robot danced ~ until it fell over.',
  'Grandpa snores ~.',
];

// ---------- 3 & 4. Building a definition ----------
function guessPos(w: string): Pos {
  if (/ly$/.test(w) && w.length > 4) return 'adverb';
  if (/(ing|ize|ise|ify|ate)$/.test(w) && w.length > 4) return 'verb';
  if (/(ed)$/.test(w) && w.length > 4) return 'verb';
  if (/(ous|ful|less|able|ible|ive|ish|ic|al|y)$/.test(w) && w.length > 3) return 'adjective';
  if (/^(wow|oops|yay|hooray|ouch|hey|oh|uh|um|ugh|yikes|whoa|ha|haha|hi|bye|ok|okay)$/.test(w)) return 'interjection';
  return 'noun';
}

function fromOpposite(w: string, o: Opp, r: R): Pair {
  const opp = o.opp.replace(/-/g, ' ');
  const twist = pick(r, ['', '', ` but ${pick(r, ADJ)}`, `, and also ${an(pick(r, THING))}`]);
  switch (o.pos) {
    case 'adjective':
      return { pos: 'adjective', def: cap(pick(r, [
        `very, very ${opp}`,
        `the most ${opp} thing you can be`,
        `${opp}, like ${an(pick(r, ADJ) + ' ' + pick(r, THING))}`,
        `so ${opp} that ${an(pick(r, ANIMAL))} would faint`,
      ])) + '.' };
    case 'verb':
      return { pos: 'verb', def: cap(pick(r, [
        `to ${opp} as hard as you can`,
        `to ${opp}, ${pick(r, WHEN)}`,
        `to ${opp} while holding ${an(pick(r, THING))}`,
        `to slowly ${opp}${twist}`,
      ])) + '.' };
    default:
      return { pos: 'noun', def: cap(pick(r, [
        `${an(opp)}${twist}`,
        `a small ${opp} that lives in ${pick(r, PLACE)}`,
        `${an(opp)}, but only ${pick(r, WHEN)}`,
        `the exact opposite of ${an(w)}. Basically ${an(opp)}`,
      ])) + '.' };
  }
}

type Pair = { pos: Pos; def: string };

/** Splits a compound word into two known words with opposites: "sunflower" -> ["sun", "flower"]. */
function splitCompound(w: string): [string, string] | null {
  for (let i = 2; i <= w.length - 2; i++) {
    const a = w.slice(0, i), b = w.slice(i);
    if (OPPOSITES.has(a) && OPPOSITES.has(b)) return [a, b];
  }
  return null;
}

/** Strips a common ending so "dogs" or "running" can use what "dog" or "run" knows. */
function stem(w: string): { base: string; kind: 'plural' | 'ing' | 'ed' | 'er' | 'est' } | null {
  const tries: [RegExp, string, 'plural' | 'ing' | 'ed' | 'er' | 'est'][] = [
    [/ies$/, 'y', 'plural'], [/es$/, '', 'plural'], [/s$/, '', 'plural'],
    [/(.)\1ing$/, '$1', 'ing'], [/ing$/, '', 'ing'], [/ing$/, 'e', 'ing'],
    [/(.)\1ed$/, '$1', 'ed'], [/ied$/, 'y', 'ed'], [/ed$/, '', 'ed'], [/ed$/, 'e', 'ed'],
    [/(.)\1er$/, '$1', 'er'], [/ier$/, 'y', 'er'], [/er$/, '', 'er'], [/er$/, 'e', 'er'],
    [/(.)\1est$/, '$1', 'est'], [/iest$/, 'y', 'est'], [/est$/, '', 'est'],
  ];
  for (const [re, rep, kind] of tries) {
    if (!re.test(w)) continue;
    const base = w.replace(re, rep);
    if (base.length >= 2 && (OPPOSITES.has(base) || CLASSICS[base])) return { base, kind };
  }
  return null;
}

function madeUp(w: string, r: R): Pair {
  const pos = guessPos(w);
  const root = w.replace(/(ing|ed|ly|tion|sion|ness|ment|ful|less|able|ible|ous|ish|er|est|s)$/, '') || w;
  switch (pos) {
    case 'adverb':
      return { pos, def: cap(pick(r, [
        `in the way ${an(pick(r, ADJ) + ' ' + pick(r, ANIMAL))} would do it`,
        `while wearing ${pick(r, ['oven mitts', 'flippers', 'a tutu', 'two left shoes', 'a bucket on your head'])}`,
        `extremely slowly and with lots of sneezing`,
        `${pick(r, WHEN)}, and never any other time`,
      ])) + '.' };
    case 'verb':
      return { pos, def: cap(pick(r, [
        `to ${pick(r, DOING)} ${pick(r, WHEN)}`,
        `to turn something into ${an(pick(r, ADJ) + ' ' + pick(r, THING))}`,
        `to hide ${an(pick(r, THING))} in ${pick(r, PLACE)} and pretend you didn't`,
        `to ${pick(r, DOING)} with ${an(pick(r, ANIMAL))}`,
        `what ${an(pick(r, ANIMAL))} does instead of ${root.length > 2 ? root + 'ing' : 'sleeping'}`,
      ])) + '.' };
    case 'adjective':
      return { pos, def: cap(pick(r, [
        `looking and smelling like ${an(pick(r, ADJ) + ' ' + pick(r, THING))}`,
        `the feeling of ${pick(r, FEELING)}`,
        `${pick(r, ADJ)}, but only ${pick(r, WHEN)}`,
        `as ${pick(r, ADJ)} as ${an(pick(r, ANIMAL))} in ${pick(r, PLACE)}`,
      ])) + '.' };
    case 'interjection':
      return { pos, def: cap(pick(r, [
        `what ${an(pick(r, ANIMAL))} yells when it sees ${an(pick(r, THING))}`,
        `a word you say ${pick(r, WHEN)}`,
        `the sound ${an(pick(r, THING))} makes when it falls asleep`,
      ])) + '.' };
    default: {
      const people = /(ist|ian|er|or)$/.test(w);
      return { pos, def: cap(pick(r, people ? [
        `a person whose whole job is to ${pick(r, DOING)}`,
        `someone who is scared of ${pick(r, THING)}s`,
        `${an(pick(r, ANIMAL))} who went to school to ${pick(r, DOING)}`,
      ] : [
        `${an(pick(r, ADJ) + ' ' + pick(r, THING))} that lives in ${pick(r, PLACE)}`,
        `a kind of ${pick(r, ANIMAL)} that can only ${pick(r, DOING)}`,
        `what you get when you mix ${an(pick(r, THING))} with ${an(pick(r, ANIMAL))}`,
        `${an(pick(r, THING))} that comes out ${pick(r, WHEN)}`,
        `a tool for helping ${pick(r, ANIMAL)}s ${pick(r, DOING)}`,
        `the sound ${an(pick(r, ADJ) + ' ' + pick(r, THING))} makes ${pick(r, WHEN)}`,
        `${an(pick(r, ADJ))} hat for ${an(pick(r, ANIMAL))}`,
      ])) + '.' };
    }
  }
}

function example(w: string, pos: Pos, r: R, any = false): string {
  if (any || pos === 'interjection') return pick(r, ANY_SENTENCE);
  const list = pos === 'verb' ? VERB_SENTENCE : pos === 'adjective' ? ADJ_SENTENCE : pos === 'adverb' ? ADV_SENTENCE : SENTENCE;
  return pick(r, list);
}

/** Cleans what was typed into one lower-case word (or short phrase). */
export function clean(input: string): string {
  return input.toLowerCase().replace(/[^a-z' -]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);
}

/**
 * The silly definition for a word. `variant` 0 is the "main" one; 1, 2, 3... give other
 * made-up meanings for the "another meaning" button.
 */
export function define(input: string, variant = 0): Entry {
  const word = clean(input) || 'nothing';
  const key = word.replace(/[' ]/g, '');
  const r = rng(hash(word) + variant * 7919);
  const fill = (s: string) => cap(s.replace(/~/g, word));

  if (variant === 0) {
    const c = CLASSICS[key];
    if (c) return { word, pos: c[0], def: c[1], example: fill(c[2]), source: 'classic' };
  }
  // Variant 0 and 1 use what we know about opposites; later variants go fully made-up.
  if (variant <= 1) {
    const o = OPPOSITES.get(key);
    if (o) {
      const p = fromOpposite(word, o, r);
      return { word, ...p, example: fill(example(word, p.pos, r)), source: 'opposite' };
    }
    const s = stem(key);
    if (s) {
      const base = CLASSICS[s.base];
      const opp = OPPOSITES.get(s.base);
      const oppWord = opp?.opp.replace(/-/g, ' ');
      let p: Pair | null = null;
      if (s.kind === 'plural' && (base?.[0] === 'noun' || opp?.pos === 'noun')) {
        p = { pos: 'noun', def: base && variant === 0 ? `More than one of these: ${base[1].charAt(0).toLowerCase()}${base[1].slice(1)}` : `A big pile of ${oppWord ?? pick(r, THING)}s.` };
      } else if (s.kind === 'ing' && oppWord) {
        p = { pos: 'verb', def: `The act of trying to ${oppWord} ${pick(r, WHEN)}.` };
      } else if (s.kind === 'ed' && oppWord) {
        p = { pos: 'verb', def: `Already ${oppWord === 'sit' ? 'sat' : oppWord + (oppWord.endsWith('e') ? 'd' : 'ed')} by ${an(pick(r, ANIMAL))}.` };
      } else if ((s.kind === 'er' || s.kind === 'est') && oppWord && opp?.pos === 'adjective') {
        p = { pos: 'adjective', def: s.kind === 'er' ? `Even more ${oppWord} than ${an(pick(r, ADJ) + ' ' + pick(r, THING))}.` : `The most ${oppWord} thing in the whole universe.` };
      } else if (s.kind === 'er' && oppWord) {
        p = { pos: 'noun', def: `Someone who can only ${oppWord}, never ${s.base}.` };
      }
      if (p) return { word, ...p, example: fill(example(word, p.pos, r, true)), source: 'opposite' };
    }
    const parts = splitCompound(key);
    if (parts) {
      const [a, b] = parts.map((x) => OPPOSITES.get(x)!.opp.replace(/-/g, ' '));
      const p: Pair = { pos: 'noun', def: cap(`${an(a + ' ' + b)}. Obviously.`) };
      return { word, ...p, example: fill(example(word, p.pos, r)), source: 'opposite' };
    }
  }
  const p = madeUp(key, r);
  // Made-up verbs are often "-ing" or "-ed" words, which don't fit "I like to ~".
  return { word, ...p, example: fill(example(word, p.pos, r, p.pos === 'verb' || word.includes(' '))), source: 'made-up' };
}

/**
 * Flips a real definition word by word ("producing heat and light" -> "producing cold and darkness").
 * Returns the flipped text and how many words changed, so the caller can decide if it is silly enough.
 */
export function flipText(text: string): { text: string; swaps: number } {
  let swaps = 0;
  const out = text.replace(/[A-Za-z]+/g, (m) => {
    const o = oppositeOf(m);
    if (!o || m.length < 3) return m;
    swaps++;
    if (m === m.toUpperCase() && m.length > 1) return o.toUpperCase();
    if (m[0] === m[0].toUpperCase()) return cap(o);
    return o;
  });
  // Fix "a" / "an" in front of words that changed.
  const fixed = out.replace(/\b(a|an|A|An) ([A-Za-z])/g, (_, art: string, ch: string) => {
    const vowel = /[aeiou]/i.test(ch);
    const lower = art[0] === 'a';
    return `${vowel ? (lower ? 'an' : 'An') : (lower ? 'a' : 'A')} ${ch}`;
  });
  return { text: fixed, swaps };
}

/** Random words for the 🎲 button. */
export const RANDOM_WORDS = [
  'fire', 'banana', 'elephant', 'homework', 'volcano', 'sunflower', 'pickle', 'running', 'happy', 'teacher',
  'snowman', 'cookie', 'dragon', 'tornado', 'spaghetti', 'quickly', 'ghost', 'pizza', 'robot', 'unicorn',
  'nightmare', 'bathtub', 'grandma', 'dinosaur', 'trampoline', 'wizard', 'moonlight', 'rainbow', 'octopus', 'treehouse',
  'sneeze', 'butterfly', 'hiccup', 'jellyfish', 'skateboard', 'invisible', 'tickle', 'pancake', 'thunder', 'cheese',
];

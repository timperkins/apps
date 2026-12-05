// Citys: items, crops, townspeople and their backstories. All names and stories are original.

export type Season = 'spring' | 'summer' | 'fall' | 'winter';
export const SEASONS: Season[] = ['spring', 'summer', 'fall', 'winter'];
export const SEASON_NAME: Record<Season, string> = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
export const SEASON_ICON: Record<Season, string> = { spring: '🌷', summer: '☀️', fall: '🍂', winter: '❄️' };
export const DAYS_PER_SEASON = 28;

/** Every day of the year has this chance of rain (snow in winter). */
export const RAIN_CHANCE: Record<Season, number> = { spring: 0.4, summer: 0.15, fall: 0.15, winter: 0.15 };

export type ItemKind = 'seed' | 'crop' | 'forage' | 'trash' | 'goods';
export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  kind: ItemKind;
  /** What the seed store pays you for one. */
  sell: number;
  /** Price in the seed store, if it sells it. */
  buy?: number;
  /** Seeds only: what they grow into, in which seasons, and how many days it takes. */
  grows?: string;
  seasons?: Season[];
  days?: number;
}

export const ITEMS: ItemDef[] = [
  // seeds
  { id: 'onion-seeds', name: 'Onion Seeds', icon: '🌰', kind: 'seed', sell: 10, buy: 20, grows: 'onion', seasons: ['spring'], days: 4 },
  { id: 'potato-seeds', name: 'Potato Seeds', icon: '🌰', kind: 'seed', sell: 15, buy: 30, grows: 'potato', seasons: ['spring'], days: 6 },
  { id: 'strawberry-seeds', name: 'Strawberry Seeds', icon: '🌰', kind: 'seed', sell: 25, buy: 50, grows: 'strawberry', seasons: ['spring'], days: 8 },
  { id: 'tomato-seeds', name: 'Tomato Seeds', icon: '🌰', kind: 'seed', sell: 20, buy: 40, grows: 'tomato', seasons: ['summer'], days: 6 },
  { id: 'corn-seeds', name: 'Corn Seeds', icon: '🌰', kind: 'seed', sell: 25, buy: 50, grows: 'corn', seasons: ['summer', 'fall'], days: 9 },
  { id: 'melon-seeds', name: 'Melon Seeds', icon: '🌰', kind: 'seed', sell: 40, buy: 80, grows: 'melon', seasons: ['summer'], days: 11 },
  { id: 'carrot-seeds', name: 'Carrot Seeds', icon: '🌰', kind: 'seed', sell: 15, buy: 30, grows: 'carrot', seasons: ['fall'], days: 5 },
  { id: 'grape-seeds', name: 'Grape Seeds', icon: '🌰', kind: 'seed', sell: 30, buy: 60, grows: 'grape', seasons: ['fall'], days: 8 },
  { id: 'pumpkin-seeds', name: 'Pumpkin Seeds', icon: '🌰', kind: 'seed', sell: 50, buy: 100, grows: 'pumpkin', seasons: ['fall'], days: 12 },
  { id: 'frostberry-seeds', name: 'Frostberry Seeds', icon: '🌰', kind: 'seed', sell: 30, buy: 60, grows: 'frostberry', seasons: ['winter'], days: 7 },
  // crops
  { id: 'onion', name: 'Onion', icon: '🧅', kind: 'crop', sell: 45 },
  { id: 'potato', name: 'Potato', icon: '🥔', kind: 'crop', sell: 70 },
  { id: 'strawberry', name: 'Strawberry', icon: '🍓', kind: 'crop', sell: 130 },
  { id: 'tomato', name: 'Tomato', icon: '🍅', kind: 'crop', sell: 85 },
  { id: 'corn', name: 'Corn', icon: '🌽', kind: 'crop', sell: 120 },
  { id: 'melon', name: 'Melon', icon: '🍈', kind: 'crop', sell: 230 },
  { id: 'carrot', name: 'Carrot', icon: '🥕', kind: 'crop', sell: 65 },
  { id: 'grape', name: 'Grapes', icon: '🍇', kind: 'crop', sell: 140 },
  { id: 'pumpkin', name: 'Pumpkin', icon: '🎃', kind: 'crop', sell: 300 },
  { id: 'frostberry', name: 'Frostberry', icon: '🫐', kind: 'crop', sell: 150 },
  // things from bushes
  { id: 'stick', name: 'Stick', icon: '🪵', kind: 'forage', sell: 5 },
  { id: 'wild-berry', name: 'Wild Berry', icon: '🍒', kind: 'forage', sell: 25 },
  { id: 'daisy', name: 'Daisy', icon: '🌼', kind: 'forage', sell: 30 },
  { id: 'sunberry', name: 'Sunberry', icon: '🟠', kind: 'forage', sell: 35 },
  { id: 'feather', name: 'Feather', icon: '🪶', kind: 'forage', sell: 40 },
  { id: 'acorn', name: 'Acorn', icon: '🌰', kind: 'forage', sell: 20 },
  { id: 'red-leaf', name: 'Red Leaf', icon: '🍁', kind: 'forage', sell: 25 },
  { id: 'blackberry', name: 'Blackberry', icon: '🫐', kind: 'forage', sell: 35 },
  { id: 'holly', name: 'Holly', icon: '🎄', kind: 'forage', sell: 60 },
  { id: 'pinecone', name: 'Pinecone', icon: '🌲', kind: 'forage', sell: 30 },
  // trash
  { id: 'soda-can', name: 'Soda Can', icon: '🥫', kind: 'trash', sell: 3 },
  { id: 'old-boot', name: 'Old Boot', icon: '🥾', kind: 'trash', sell: 2 },
  { id: 'paper', name: 'Crumpled Paper', icon: '📰', kind: 'trash', sell: 1 },
  { id: 'bottle', name: 'Glass Bottle', icon: '🍾', kind: 'trash', sell: 4 },
  // shop goods (good gifts)
  { id: 'bouquet', name: 'Bouquet', icon: '💐', kind: 'goods', sell: 50, buy: 150 },
  { id: 'cake', name: 'Cake', icon: '🎂', kind: 'goods', sell: 60, buy: 200 },
  { id: 'cookie', name: 'Cookie', icon: '🍪', kind: 'goods', sell: 10, buy: 35 },
  { id: 'tea', name: 'Cactus Tea', icon: '🍵', kind: 'goods', sell: 15, buy: 45 },
];
const byId = new Map(ITEMS.map((i) => [i.id, i]));
export const item = (id: string): ItemDef => byId.get(id) ?? { id, name: id, icon: '❔', kind: 'trash', sell: 0 };

/** What a shaken bush can drop, by season. Winter bushes have holly on them. */
export const BUSH_DROPS: Record<Season, string[]> = {
  spring: ['wild-berry', 'wild-berry', 'daisy', 'daisy', 'stick'],
  summer: ['sunberry', 'sunberry', 'feather', 'stick', 'wild-berry'],
  fall: ['acorn', 'red-leaf', 'blackberry', 'blackberry', 'stick'],
  winter: ['holly', 'holly', 'holly', 'pinecone'],
};
export const TRASH = ['soda-can', 'old-boot', 'paper', 'bottle'];

/** House sizes the carpenter can build. */
export const HOUSE_LEVELS = [
  { name: 'Little Hut', cost: 0, w: 7, h: 6 },
  { name: 'Cozy Cottage', cost: 2500, w: 9, h: 7 },
  { name: 'Family House', cost: 8000, w: 11, h: 8 },
  { name: 'Sunstone Villa', cost: 20000, w: 13, h: 9 },
];

/** XP needed for the next heart: 1000 for the first, then +20% of that, then +40%, and so on. */
export const heartCost = (heartsHave: number) => Math.round(1000 * (1 + 0.2 * heartsHave));
export const MAX_HEARTS = 10;
export const FRIENDS_AT = 3;
export const BEST_FRIENDS_AT = 6;
export const MARRY_AT = 10;
export const XP_TALK = 10;
export const XP_LOVED = 80;
export const XP_LIKED = 40;
export const XP_DISLIKED = 10;
/** In-game minutes between talks that give XP. */
export const TALK_COOLDOWN = 6 * 60;

export interface StoryPart {
  hearts: number;
  mood: 'happy' | 'sad';
  title: string;
  lines: string[];
}
export interface Person {
  id: string;
  name: string;
  job: string;
  /** body, skin, hair */
  colors: [string, string, string];
  hairStyle: 'short' | 'long' | 'bun' | 'bald' | 'curly' | 'cap';
  loved: string[];
  liked: string[];
  greetings: string[];
  stories: StoryPart[];
}

export const PEOPLE: Person[] = [
  {
    id: 'rosa', name: 'Rosa Dunewell', job: 'Baker', colors: ['#e86a8a', '#f2c7a5', '#7a3b1e'], hairStyle: 'bun',
    loved: ['strawberry', 'cake', 'wild-berry'], liked: ['daisy', 'melon', 'cookie', 'potato', 'bouquet'],
    greetings: ['The ovens have been hot since four this morning!', 'Smell that? Cinnamon swirls.', 'You look like someone who needs a muffin.', 'The desert wind keeps stealing my flour.'],
    stories: [
      { hearts: 3, mood: 'happy', title: 'The First Loaf', lines: ['When I was little my grandma let me knead my first loaf.', 'It came out flat as a pancake and hard as a brick.', 'She ate the whole thing anyway and said it was the best bread in the world.', 'That is why I became a baker. Every loaf is still for her.'] },
      { hearts: 6, mood: 'sad', title: 'The Empty Chair', lines: ['Grandma passed away the winter I opened this bakery.', 'She never got to see the sign go up over the door.', 'I still bake one tiny loaf every morning and leave it by the window.', 'Silly, I know. But it makes the shop feel less empty.'] },
      { hearts: 9, mood: 'happy', title: 'Her Recipe Box', lines: ['Guess what I found in the attic? Grandma\'s old recipe box!', 'Forty cards in her curly handwriting. Some I never tasted.', 'The last card says: "For Rosa, when she has her own shop."', 'I am going to bake every single one. And you get to try them first.'] },
    ],
  },
  {
    id: 'milo', name: 'Milo Quillfeather', job: 'Librarian', colors: ['#4a6fb5', '#d9a679', '#2b2b2b'], hairStyle: 'short',
    loved: ['feather', 'tea', 'grape'], liked: ['paper', 'acorn', 'carrot', 'cookie', 'red-leaf'],
    greetings: ['Shh... oh, it is only you. Hello!', 'I just finished a book about sand worms. Fiction, I hope.', 'Did you know the library is the oldest building in town?', 'Every book is a little door to somewhere else.'],
    stories: [
      { hearts: 3, mood: 'sad', title: 'The Lost Letters', lines: ['I used to write letters to my brother every week.', 'One day he moved away and never wrote back.', 'I kept writing for a whole year. Then I stopped.', 'I still wonder if the letters ever reached him.'] },
      { hearts: 6, mood: 'happy', title: 'A Box at the Door', lines: ['Something happened. A box arrived at the library today.', 'Inside were all my letters. Every one. Opened and read many times.', 'And a note: "I was too ashamed to answer. I am coming home."', 'My brother is coming home!'] },
      { hearts: 9, mood: 'happy', title: 'Two Quills', lines: ['My brother and I are writing a book together now.', 'It is about two brothers who get lost in the desert and find a city.', 'Sound familiar? You are in it, you know.', 'Chapter twelve: "The Friend Who Wandered In."'] },
    ],
  },
  {
    id: 'juniper', name: 'Juniper Vale', job: 'Gardener', colors: ['#5aa04a', '#a86c45', '#f0d36b'], hairStyle: 'long',
    loved: ['pumpkin', 'daisy', 'frostberry'], liked: ['onion', 'tomato', 'corn', 'sunberry', 'pinecone', 'bouquet'],
    greetings: ['Plants are good listeners. Better than people sometimes.', 'Have you hugged a cactus today? Carefully, I mean.', 'The oasis palms are extra happy this week.', 'Dirt under your nails means a good day.'],
    stories: [
      { hearts: 3, mood: 'happy', title: 'The Seed in My Pocket', lines: ['I came here with nothing but one sunflower seed in my pocket.', 'Everyone said nothing grows in the desert.', 'I planted it next to the oasis and watered it with my canteen.', 'It grew taller than me. That is when I knew this was home.'] },
      { hearts: 6, mood: 'sad', title: 'The Dry Year', lines: ['Six years ago the oasis almost dried up.', 'Every garden in town died. Mine too. Even the big sunflower.', 'I sat in the dust and cried for three days.', 'People left the town. Only a few of us stayed.'] },
      { hearts: 9, mood: 'happy', title: 'The Spring Comes Back', lines: ['Then one morning I heard bubbling.', 'The spring under the oasis had found its way back up!', 'And right next to it, a tiny sunflower sprout. From the old one\'s seeds.', 'That is why the town is called Mirage Springs. It came back, like a mirage that turned out to be real.'] },
    ],
  },
  {
    id: 'barnaby', name: 'Barnaby Saltbeard', job: 'Retired Sailor', colors: ['#2f4a6b', '#e0b08a', '#e8e8e8'], hairStyle: 'bald',
    loved: ['bottle', 'tea', 'melon'], liked: ['old-boot', 'soda-can', 'potato', 'stick', 'cake'],
    greetings: ['Ahoy there, landlubber!', 'Funny thing, a sailor in the desert. Sand is just dry sea.', 'I build little ships inside bottles. Bring me bottles!', 'Smells like a storm. Or maybe that is just Rosa\'s burnt toast.'],
    stories: [
      { hearts: 3, mood: 'happy', title: 'The Seven Seas', lines: ['I sailed every ocean there is. Some twice.', 'Saw whales as big as this whole town.', 'Saw a sky full of green lights at the bottom of the world.', 'Best years of my life. Well, almost.'] },
      { hearts: 6, mood: 'sad', title: 'The Storm', lines: ['My ship, the Merry Gull, sank in a storm one night.', 'All my crew got to the lifeboats. All but my best mate, Finn.', 'I looked for him for a week. The sea never gave him back.', 'After that I wanted to be as far from water as a man can get.'] },
      { hearts: 9, mood: 'happy', title: 'A Letter from Finn', lines: ['Fifty years. Fifty years, and today I got a letter.', 'Finn! He washed up on an island and lived there with a fishing village!', 'He has a dozen grandkids now. He found me through Milo\'s library.', 'He is sailing here next spring. I had better build him a big bottle ship.'] },
    ],
  },
  {
    id: 'zuri', name: 'Zuri Solano', job: 'Painter', colors: ['#f2a03d', '#7a4a2e', '#1a1a1a'], hairStyle: 'curly',
    loved: ['red-leaf', 'sunberry', 'bouquet'], liked: ['daisy', 'grape', 'feather', 'blackberry', 'holly'],
    greetings: ['The light at sunset here is pure gold. I could paint it forever.', 'Hold still! ...okay, you moved. Never mind.', 'Orange is the best color. Do not argue.', 'I have paint on my nose, don\'t I.'],
    stories: [
      { hearts: 3, mood: 'sad', title: 'No One Bought One', lines: ['In the big city, I painted for ten years.', 'I had a show in a gallery once. Not one painting sold.', 'Someone wrote in the guest book: "Too bright."', 'I almost threw my brushes away.'] },
      { hearts: 6, mood: 'happy', title: 'Too Bright Is Just Right', lines: ['I came out here to quit painting and just be quiet.', 'But then I saw the desert sunset. Orange, pink, purple, gold.', 'Nothing here was too bright. The whole sky was too bright!', 'I painted it that same night. It hangs in the town hall now.'] },
      { hearts: 9, mood: 'happy', title: 'The Big Wall', lines: ['The town asked me to paint a mural on the big wall by the fountain.', 'I want to paint everyone in Mirage Springs on it.', 'Rosa with her bread, Barnaby with his bottles, Theo with his gadgets...', 'And you, right in the middle. You are the one who made us all friends.'] },
    ],
  },
  {
    id: 'theo', name: 'Theo Sprocket', job: 'Inventor', colors: ['#8a5ac2', '#f0c8a0', '#c0502a'], hairStyle: 'cap',
    loved: ['soda-can', 'corn', 'cookie'], liked: ['bottle', 'stick', 'paper', 'carrot', 'acorn'],
    greetings: ['Do you have any spare gears? No? Okay.', 'I am building a robot that waters plants. It mostly sprays me.', 'Did you hear a bang earlier? That was not me. Probably.', 'Science is just trying stuff until it explodes in a good way.'],
    stories: [
      { hearts: 3, mood: 'happy', title: 'The Toaster', lines: ['When I was six I took apart my family\'s toaster.', 'My mom was mad. Then I put it back together.', 'It made toast in four seconds! Also it shot the toast at the ceiling.', 'Mom kept it. She says it is her favorite toaster.'] },
      { hearts: 6, mood: 'sad', title: 'Dad\'s Workshop', lines: ['My dad was an inventor too. He made the town\'s water pump.', 'He got sick last year. He can\'t work in the shop anymore.', 'All his half-finished machines are covered in sheets.', 'Sometimes I sit in there and just look at them.'] },
      { hearts: 9, mood: 'happy', title: 'Finishing the Pump', lines: ['I finished one of Dad\'s machines! The new solar pump!', 'I wheeled him down to see it. He watched the water come out.', 'He did not say anything for a long time. Then he said: "Better than mine."', 'We are going to finish the rest together. He tells me how, I build it.'] },
    ],
  },
];
export const person = (id: string) => PEOPLE.find((p) => p.id === id)!;

export function giftXp(p: Person, itemId: string): { xp: number; mood: 'loved' | 'liked' | 'disliked' } {
  if (p.loved.includes(itemId)) return { xp: XP_LOVED, mood: 'loved' };
  if (p.liked.includes(itemId)) return { xp: XP_LIKED, mood: 'liked' };
  return { xp: XP_DISLIKED, mood: 'disliked' };
}

export const BABY_NAMES = ['Sunny', 'Pip', 'Wren', 'Ollie', 'Juno', 'Kit', 'Nova', 'Bean'];

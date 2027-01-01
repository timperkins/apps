// School Life: the numbers, names and words. Everything here comes from Tim's three handwritten pages.

/** Tim's page: "each 8 sec is 30 min of game world". */
export const GAME_MIN_PER_SEC = 30 / 8;

/** College years count up in big jumps so the 9,004,000,000th year really does come. */
export const COLLEGE_YEARS = [1, 2, 3, 4, 50, 9_000, 4_000_000, 900_000_000, 9_004_000_000];
export const LAST_GRADE = 13 + COLLEGE_YEARS.length - 1; // index of the 9,004,000,000th year
export const DAYS_PER_YEAR = 3;

export function gradeName(g: number): string {
  if (g === 0) return 'Kindergarten';
  if (g <= 12) return `${g}${g === 1 ? 'st' : g === 2 ? 'nd' : g === 3 ? 'rd' : 'th'} grade`;
  const y = COLLEGE_YEARS[g - 13];
  const n = y.toLocaleString('en-US');
  const last = y % 100 >= 11 && y % 100 <= 13 ? 'th' : y % 10 === 1 ? 'st' : y % 10 === 2 ? 'nd' : y % 10 === 3 ? 'rd' : 'th';
  return `${n}${last} year of college`;
}
export const stageOf = (g: number) => (g === 0 ? 'kinder' : g <= 5 ? 'elem' : g <= 8 ? 'middle' : g <= 12 ? 'high' : g >= 18 ? 'late' : 'college');
/** Late college starts at the 9,000th year: that's when the goal is to marry someone. */
export const isLateCollege = (g: number) => g >= 18;

/** Tim's page: each grade has a goal. */
export function goalText(g: number, partner: 'girlfriend' | 'boyfriend'): string {
  if (g === 0) return "See the teacher's rules and explore the school";
  if (g <= 5) return 'Survive and make 3 friends';
  if (isLateCollege(g)) return 'Marry someone';
  return `Get a ${partner}`;
}

/** The school day, in minutes after midnight. Each class is one hour. */
export interface Period { start: number; end: number; kind: 'free' | 'class' | 'lunch' | 'field'; label: string; slot?: number }
export const DAY_START = 8 * 60;
export const DAY_END = 15 * 60;
export const PERIODS: Period[] = [
  { start: 480, end: 510, kind: 'free', label: 'Before school' },
  { start: 510, end: 570, kind: 'class', label: 'Class 1', slot: 0 },
  { start: 570, end: 630, kind: 'class', label: 'Class 2', slot: 1 },
  { start: 630, end: 690, kind: 'free', label: 'Recess' },
  { start: 690, end: 750, kind: 'lunch', label: 'Lunch' },
  { start: 750, end: 810, kind: 'class', label: 'Class 3', slot: 2 },
  { start: 810, end: 870, kind: 'class', label: 'Class 4', slot: 3 },
  { start: 870, end: 900, kind: 'free', label: 'After class' },
];
export type Subject = 'reading' | 'math' | 'pe' | 'spelling';
export const SUBJECT_NAME: Record<Subject, string> = { reading: 'Reading', math: 'Math', pe: 'Phys. Ed.', spelling: 'Spelling' };
export const SUBJECT_ICON: Record<Subject, string> = { reading: '📖', math: '➗', pe: '🏐', spelling: '🔤' };
/** Which room each class is in (room ids from world.ts). */
export const SUBJECT_ROOM: Record<Subject, string> = { reading: 'reading', math: 'math', pe: 'gym', spelling: 'spelling' };
/** Day 1, 2, 3 of each year. Day 3 afternoon is Field Day. */
export const SCHEDULE: Subject[][] = [
  ['reading', 'math', 'pe', 'spelling'],
  ['math', 'spelling', 'reading', 'pe'],
  ['spelling', 'reading'],
];
export const FIELD_DAY_DAY = 2; // 0-based: the third day

export type Extra = 'art' | 'music' | 'science';
export const EXTRA_NAME: Record<Extra, string> = { art: 'Art', music: 'Music', science: 'Science' };

// ---------- people ----------
export type Personality = 'nice' | 'shy' | 'funny' | 'sporty' | 'smart';
export interface Look {
  skin: string; hair: string; hairStyle: number; shirt: string; pants: string; shoes: string; glasses?: boolean; freckles?: boolean;
}
export interface StudentDef { id: string; name: string; g: 'b' | 'g'; p: Personality; look: Look }
export interface TeacherDef { id: string; name: string; g: 'b' | 'g'; room: string; subject?: Subject; extra?: Extra; look: Look }

const SK = ['#f6d2b3', '#e8b48f', '#c98d62', '#9c6542', '#6e4529', '#f1c7a0'];
const HR = ['#3b2414', '#6b3f1d', '#c88a3a', '#1c1c22', '#e6c25a', '#a4381f', '#5a3a2a'];
const L = (s: number, h: number, hs: number, shirt: string, pants: string, shoes = '#3a3a44', extra: Partial<Look> = {}): Look =>
  ({ skin: SK[s], hair: HR[h], hairStyle: hs, shirt, pants, shoes, ...extra });

export const STUDENTS: StudentDef[] = [
  { id: 'ava', name: 'Ava', g: 'g', p: 'nice', look: L(0, 4, 3, '#ff8fb3', '#4d6fd1', '#f2f2f2') },
  { id: 'ben', name: 'Ben', g: 'b', p: 'funny', look: L(1, 1, 0, '#4fb06a', '#394a7a') },
  { id: 'chloe', name: 'Chloe', g: 'g', p: 'smart', look: L(5, 3, 4, '#9b7bff', '#2f3550', '#7a4a2a', { glasses: true }) },
  { id: 'dev', name: 'Dev', g: 'b', p: 'smart', look: L(3, 3, 1, '#f2c14e', '#3d3d48', '#d64545', { glasses: true }) },
  { id: 'ella', name: 'Ella', g: 'g', p: 'sporty', look: L(2, 0, 5, '#ff6b4a', '#26324f', '#ffffff') },
  { id: 'finn', name: 'Finn', g: 'b', p: 'sporty', look: L(0, 5, 2, '#3fa7e0', '#2b2b33', '#ffd23f', { freckles: true }) },
  { id: 'grace', name: 'Grace', g: 'g', p: 'shy', look: L(4, 3, 3, '#7fd1c1', '#6b4b8a') },
  { id: 'hugo', name: 'Hugo', g: 'b', p: 'shy', look: L(1, 6, 0, '#c26a3a', '#4b5a3a') },
  { id: 'ivy', name: 'Ivy', g: 'g', p: 'funny', look: L(1, 5, 4, '#ffd23f', '#3a7a5a', '#3a3a44', { freckles: true }) },
  { id: 'jay', name: 'Jay', g: 'b', p: 'nice', look: L(4, 3, 1, '#ff9a3c', '#2f4d7a') },
  { id: 'kira', name: 'Kira', g: 'g', p: 'smart', look: L(5, 3, 5, '#5a7bff', '#2f2f3a', '#ff8fb3') },
  { id: 'leo', name: 'Leo', g: 'b', p: 'funny', look: L(2, 0, 2, '#e04a6a', '#3a3a44') },
  { id: 'mia', name: 'Mia', g: 'g', p: 'nice', look: L(3, 0, 3, '#b6e35a', '#4a3a6a') },
  { id: 'noah', name: 'Noah', g: 'b', p: 'sporty', look: L(0, 4, 0, '#2f7df6', '#d8d8d8', '#2f2f3a') },
];
export const BULLIES: StudentDef[] = [
  { id: 'moose', name: 'Moose', g: 'b', p: 'sporty', look: L(1, 3, 6, '#5a5a66', '#2a2a30', '#1a1a1a') },
  { id: 'spike', name: 'Spike', g: 'b', p: 'funny', look: L(5, 5, 2, '#8a2b2b', '#2a2a30', '#1a1a1a') },
  { id: 'rocco', name: 'Rocco', g: 'b', p: 'sporty', look: L(3, 3, 6, '#3d5a2b', '#3a2a20', '#1a1a1a') },
];
export const TEACHERS: TeacherDef[] = [
  { id: 'maple', name: 'Ms. Maple', g: 'g', room: 'reading', subject: 'reading', look: L(0, 1, 3, '#d9543a', '#5a3a2a', '#5a3a2a', { glasses: true }) },
  { id: 'pickett', name: 'Mr. Pickett', g: 'b', room: 'math', subject: 'math', look: L(2, 3, 7, '#f4f1e6', '#3a3f55', '#2a2a2a', { glasses: true }) },
  { id: 'quill', name: 'Mrs. Quill', g: 'g', room: 'spelling', subject: 'spelling', look: L(5, 6, 5, '#6a5acd', '#2f2f3a', '#2a2a2a') },
  { id: 'bruno', name: 'Coach Bruno', g: 'b', room: 'gym', subject: 'pe', look: L(1, 3, 8, '#e33b3b', '#2a2a30', '#ffffff') },
  { id: 'doodle', name: 'Mr. Doodle', g: 'b', room: 'art', extra: 'art', look: L(3, 4, 2, '#ffb347', '#3a5a8a', '#3a3a44') },
  { id: 'melody', name: 'Ms. Melody', g: 'g', room: 'music', extra: 'music', look: L(4, 3, 4, '#ff8fb3', '#3a2a4a', '#3a3a44') },
  { id: 'fizz', name: 'Dr. Fizz', g: 'b', room: 'science', extra: 'science', look: L(0, 4, 7, '#ffffff', '#4a4a55', '#3a3a44', { glasses: true }) },
  { id: 'higgins', name: 'Principal Higgins', g: 'b', room: 'office', look: L(1, 3, 7, '#2b3a6b', '#2b3a6b', '#1a1a1a') },
];
export const STAFF = [
  { id: 'dumpling', name: 'Mrs. Dumpling', g: 'g' as const, room: 'cafeteria', look: L(0, 3, 5, '#ffffff', '#8aa0c8', '#f2f2f2') },
  { id: 'nurse', name: 'Nurse Patch', g: 'g' as const, room: 'nurse', look: L(2, 0, 4, '#bfe8ff', '#bfe8ff', '#f2f2f2') },
  { id: 'clerk', name: 'Gus the store guy', g: 'b' as const, room: 'store', look: L(4, 3, 1, '#ffd23f', '#3a3a44') },
];

// ---------- shops ----------
export interface Food { id: string; name: string; icon: string; cost: number; food: number; mood: number }
export const CAFETERIA: Food[] = [
  { id: 'pizza', name: 'Pizza slice', icon: '🍕', cost: 4, food: 40, mood: 6 },
  { id: 'burger', name: 'Burger', icon: '🍔', cost: 5, food: 50, mood: 5 },
  { id: 'taco', name: 'Taco Tuesday taco', icon: '🌮', cost: 3, food: 30, mood: 5 },
  { id: 'salad', name: 'Salad', icon: '🥗', cost: 3, food: 35, mood: 1 },
  { id: 'milk', name: 'Chocolate milk', icon: '🥛', cost: 1, food: 10, mood: 4 },
];
export const VENDING: Food[] = [
  { id: 'chips', name: 'Chips', icon: '🥔', cost: 2, food: 15, mood: 3 },
  { id: 'candy', name: 'Candy bar', icon: '🍫', cost: 2, food: 12, mood: 6 },
  { id: 'soda', name: 'Fizzy soda', icon: '🥤', cost: 2, food: 6, mood: 5 },
  { id: 'cookie', name: 'Giant cookie', icon: '🍪', cost: 3, food: 18, mood: 7 },
];
export interface StoreItem { id: string; name: string; icon: string; cost: number; info: string }
export const STORE: StoreItem[] = [
  { id: 'aid', name: 'First aid kit', icon: '🩹', cost: 25, info: '+40 health (press H)' },
  { id: 'snack', name: 'Snack to share', icon: '🍬', cost: 3, info: 'Give it to someone for friendship points' },
  { id: 'clothes', name: 'Clean new clothes', icon: '👕', cost: 60, info: 'You look cleaner (popularity up)' },
  { id: 'ring', name: 'Wedding ring', icon: '💍', cost: 300, info: 'For late college: marry someone' },
  { id: 'pickaxe', name: 'Pickaxe', icon: '⛏️', cost: 1000, info: 'Dig a tiny room behind the cracked cafeteria wall' },
];

// ---------- class questions ----------
export const SPELL_WORDS: string[][] = [
  ['cat', 'dog', 'sun', 'hat', 'bus', 'pig', 'cup', 'bed'],
  ['frog', 'fish', 'tree', 'star', 'cake', 'boat', 'duck', 'milk'],
  ['school', 'pencil', 'rabbit', 'castle', 'rocket', 'turtle', 'pirate', 'garden'],
  ['friend', 'because', 'beautiful', 'library', 'February', 'science', 'tomorrow', 'different'],
  ['necessary', 'rhythm', 'separate', 'definitely', 'restaurant', 'Wednesday', 'conscience', 'embarrass'],
  ['onomatopoeia', 'questionnaire', 'mischievous', 'surveillance', 'bureaucracy', 'pharaoh', 'millennium', 'chrysanthemum'],
];
export const SPELL_EMOJI: Record<string, string> = {
  cat: '🐱', dog: '🐶', sun: '☀️', hat: '🎩', bus: '🚌', pig: '🐷', cup: '☕', bed: '🛏️', frog: '🐸', fish: '🐟', tree: '🌳', star: '⭐',
  cake: '🎂', boat: '⛵', duck: '🦆', milk: '🥛', school: '🏫', pencil: '✏️', rabbit: '🐰', castle: '🏰', rocket: '🚀', turtle: '🐢',
  pirate: '🏴‍☠️', garden: '🌻', friend: '🤝', because: '❓', beautiful: '🌈', library: '📚', February: '📅', science: '🔬', tomorrow: '🌅',
  different: '🔀', necessary: '❗', rhythm: '🥁', separate: '↔️', definitely: '✅', restaurant: '🍽️', Wednesday: '🗓️', conscience: '😇',
  embarrass: '😳', onomatopoeia: '💥', questionnaire: '📋', mischievous: '😈', surveillance: '📹', bureaucracy: '🗂️', pharaoh: '🏺',
  millennium: '⏳', chrysanthemum: '🌼',
};
export interface ReadingQ { text: string; q: string; right: string; wrong: string[] }
export const READING: ReadingQ[][] = [
  [
    { text: 'The cat sat on the mat.', q: 'Where did the cat sit?', right: 'On the mat', wrong: ['On a hat', 'In a tree'] },
    { text: 'Sam has a red ball.', q: 'What color is the ball?', right: 'Red', wrong: ['Blue', 'Green'] },
    { text: 'The dog ran to the park.', q: 'Where did the dog run?', right: 'To the park', wrong: ['To school', 'To bed'] },
    { text: 'Mom made a big cake.', q: 'What did Mom make?', right: 'A cake', wrong: ['A boat', 'A hat'] },
  ],
  [
    { text: 'Lily planted seeds in spring. By summer, tall sunflowers waved in her garden.', q: 'What grew in the garden?', right: 'Sunflowers', wrong: ['Carrots', 'Roses'] },
    { text: 'The bus was late, so Max walked to school in the rain.', q: 'Why did Max walk?', right: 'The bus was late', wrong: ['He likes rain', 'He had a bike'] },
    { text: 'Owls sleep in the day and hunt at night.', q: 'When do owls hunt?', right: 'At night', wrong: ['In the morning', 'At lunch'] },
    { text: 'Pip the puppy hid under the bed when it thundered.', q: 'Why did Pip hide?', right: 'Thunder scared him', wrong: ['He was hungry', 'He was playing'] },
  ],
  [
    { text: 'Although the map said the cave was empty, Nora heard soft dripping and a far-off echo.', q: 'What did Nora hear?', right: 'Dripping and an echo', wrong: ['Music', 'Nothing at all'] },
    { text: 'The bakery sold out by noon because a famous chef praised its bread on TV.', q: 'Why did the bakery sell out?', right: 'A chef praised it on TV', wrong: ['It opened late', 'The bread was free'] },
    { text: 'Glaciers move slowly, carving valleys over thousands of years.', q: 'How do glaciers make valleys?', right: 'By carving slowly', wrong: ['By exploding', 'By melting in a day'] },
    { text: 'Theo practiced piano every day, so the recital felt easy.', q: 'Why was the recital easy?', right: 'He practiced', wrong: ['It was short', 'He skipped it'] },
  ],
  [
    { text: 'The inventor\'s first hundred lamps failed, yet she called each failure "one more way that doesn\'t work."', q: 'How did she feel about failing?', right: 'It taught her something', wrong: ['She gave up', 'She was angry'] },
    { text: 'Because bees carry pollen between flowers, many fruits could not grow without them.', q: 'Why are bees important?', right: 'They carry pollen', wrong: ['They make noise', 'They eat fruit'] },
    { text: 'The narrator never says his name, which makes the story feel mysterious.', q: 'What makes the story mysterious?', right: 'The narrator has no name', wrong: ['It is short', 'It has pictures'] },
    { text: 'Despite the storm warning, the captain sailed, sure his ship could outrun the clouds.', q: 'What was the captain?', right: 'Overconfident', wrong: ['Scared', 'Asleep'] },
  ],
];
export interface QuizQ { q: string; right: string; wrong: string[] }
export const SCIENCE: QuizQ[] = [
  { q: 'What do plants need to make food?', right: 'Sunlight', wrong: ['Pizza', 'Darkness'] },
  { q: 'What is ice made of?', right: 'Frozen water', wrong: ['Glass', 'Salt'] },
  { q: 'Which planet do we live on?', right: 'Earth', wrong: ['Mars', 'The Moon'] },
  { q: 'What pulls things down to the ground?', right: 'Gravity', wrong: ['Magnets', 'Wind'] },
  { q: 'What gas do we breathe in?', right: 'Oxygen', wrong: ['Helium', 'Smoke'] },
  { q: 'How many legs does a spider have?', right: '8', wrong: ['6', '10'] },
  { q: 'What is the biggest planet?', right: 'Jupiter', wrong: ['Earth', 'Venus'] },
  { q: 'Which is a mammal?', right: 'Whale', wrong: ['Shark', 'Frog'] },
  { q: 'What do bees make?', right: 'Honey', wrong: ['Milk', 'Jam'] },
  { q: 'What do we call a baby frog?', right: 'A tadpole', wrong: ['A puppy', 'A cub'] },
  { q: 'Which one is hottest?', right: 'The Sun', wrong: ['The Moon', 'A campfire'] },
  { q: 'What is the closest star to Earth?', right: 'The Sun', wrong: ['The North Star', 'Mars'] },
  { q: 'What do lungs help you do?', right: 'Breathe', wrong: ['Think', 'Hear'] },
  { q: 'What pumps blood around your body?', right: 'Your heart', wrong: ['Your knees', 'Your ears'] },
  { q: 'How many planets go around the Sun?', right: '8', wrong: ['5', '12'] },
  { q: 'What does a caterpillar turn into?', right: 'A butterfly', wrong: ['A spider', 'A bird'] },
  { q: 'What do magnets pull on?', right: 'Iron', wrong: ['Wood', 'Paper'] },
  { q: 'When water gets very hot, it turns into…', right: 'Steam', wrong: ['Ice', 'Sand'] },
  { q: 'Which animal can fly?', right: 'A bat', wrong: ['A penguin', 'An ostrich'] },
  { q: 'How many bones does a grown-up have?', right: 'About 206', wrong: ['About 20', 'About 2,000'] },
  { q: 'What makes a rainbow?', right: 'Sunlight and rain', wrong: ['Snow and wind', 'Paint'] },
  { q: 'What do fish breathe with?', right: 'Gills', wrong: ['Noses', 'Fins'] },
  { q: 'What is the fastest land animal?', right: 'The cheetah', wrong: ['The horse', 'The turtle'] },
  { q: 'What is at the center of an atom?', right: 'The nucleus', wrong: ['The moon', 'A battery'] },
  { q: 'What is lava?', right: 'Melted rock', wrong: ['Hot water', 'Red paint'] },
  { q: 'Why do we have day and night?', right: 'Earth spins', wrong: ['The Sun turns off', 'The Moon blocks it'] },
  { q: 'What do dinosaurs leave behind in rocks?', right: 'Fossils', wrong: ['Feathers only', 'Eggshell paint'] },
  { q: 'Which part of a plant drinks water?', right: 'The roots', wrong: ['The petals', 'The seeds'] },
  { q: 'Which planet has big, bright rings?', right: 'Saturn', wrong: ['Mars', 'Mercury'] },
  { q: 'What does a thermometer measure?', right: 'Temperature', wrong: ['Weight', 'Speed'] },
];
export const COLOR_MIX: QuizQ[] = [
  { q: '🔴 red + 🟡 yellow = ?', right: '🟠 orange', wrong: ['🟢 green', '🟣 purple'] },
  { q: '🔵 blue + 🟡 yellow = ?', right: '🟢 green', wrong: ['🟠 orange', '🟤 brown'] },
  { q: '🔴 red + 🔵 blue = ?', right: '🟣 purple', wrong: ['🟢 green', '⚪ white'] },
  { q: '🔴 red + ⚪ white = ?', right: '🩷 pink', wrong: ['🟤 brown', '🔵 blue'] },
  { q: '⚫ black + ⚪ white = ?', right: '🩶 gray', wrong: ['🟡 yellow', '🟣 purple'] },
];

/** Talking lines, so chats don't feel the same every time. */
export const CHAT_LINES = [
  'You talk about your favorite cartoons.', 'You both agree lunch pizza is the best.', 'You share a funny video you saw.',
  'You talk about the field day races.', 'You swap stories about weird dreams.', 'You argue about which dinosaur is coolest.',
  'You talk about the hardest math question ever.', 'You compare your sneakers.', 'You plan what to build in the sandbox. Wait, there is no sandbox.',
];
export const JOKES = [
  'Why did the student eat his homework? The teacher said it was a piece of cake!',
  'What do you call a sleeping dinosaur? A dino-snore!',
  'Why was the math book sad? It had too many problems.',
  'Why did the pencil go to the doctor? It felt dull.',
  'What does a ghost eat for lunch? Boo-loney!',
];
export const LOCKER_JUNK = ['an old sock 🧦', 'a broken pencil ✏️', 'a moldy sandwich 🥪', 'a lost homework page 📄', 'a pet rock 🪨', 'nothing but dust 💨', 'a bouncy ball 🔴', 'a love note (not for you) 💌'];

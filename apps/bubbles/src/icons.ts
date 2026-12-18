// Little pictures for bubbles. Each bubble gets one picked from its name, which the person can
// change by tapping the picture in the opened bubble.

/** Pictures and the words in a bubble's name that suggest them (matched at the start of words). */
const ICONS: [string, string[]][] = [
  ['💼', ['work', 'job', 'office', 'career', 'boss', 'meeting', 'client', 'project', 'business']],
  ['🧒', ['kid', 'child', 'son', 'daughter', 'school', 'parent', 'baby', 'family']],
  ['🏠', ['house', 'home', 'repair', 'chore', 'clean', 'yard', 'garden', 'lawn', 'roof', 'diy', 'fix']],
  ['💪', ['health', 'exercise', 'fitness', 'gym', 'workout', 'run', 'training', 'sport', 'yoga', 'walk']],
  ['🩺', ['doctor', 'dentist', 'medical', 'medicine', 'appointment', 'therapy', 'sleep']],
  ['💰', ['money', 'finance', 'budget', 'bill', 'tax', 'bank', 'save', 'saving', 'invest', 'pay', 'debt', 'bills']],
  ['🧑‍🤝‍🧑', ['friend', 'social', 'party', 'people', 'community', 'neighbo']],
  ['❤️', ['love', 'partner', 'wife', 'husband', 'spouse', 'date', 'marriage', 'relationship', 'romance']],
  ['🛒', ['grocer', 'shop', 'food', 'errand', 'store', 'buy']],
  ['🍳', ['cook', 'meal', 'dinner', 'lunch', 'breakfast', 'recipe', 'kitchen']],
  ['✈️', ['travel', 'trip', 'vacation', 'holiday', 'flight', 'visit']],
  ['🚗', ['car', 'drive', 'vehicle', 'commute', 'auto']],
  ['🐶', ['pet', 'dog', 'cat', 'puppy', 'vet']],
  ['📚', ['study', 'learn', 'read', 'book', 'class', 'course', 'homework', 'college', 'university']],
  ['🎨', ['art', 'craft', 'paint', 'draw', 'creative', 'hobby', 'hobbies']],
  ['🎵', ['music', 'piano', 'guitar', 'song', 'band', 'sing', 'practice']],
  ['✍️', ['write', 'writing', 'journal', 'blog', 'novel']],
  ['💻', ['code', 'coding', 'computer', 'tech', 'app', 'website', 'software', 'email']],
  ['🌱', ['plant', 'grow', 'self', 'habit', 'goal', 'personal']],
  ['🧘', ['calm', 'mind', 'meditat', 'relax', 'rest', 'mental', 'peace', 'me time']],
  ['⛪', ['church', 'faith', 'god', 'pray', 'spirit', 'bible']],
  ['🤝', ['volunteer', 'service', 'help', 'charity', 'church']],
  ['🎉', ['event', 'birthday', 'celebrat', 'wedding', 'christmas', 'gift', 'present']],
  ['📅', ['plan', 'schedule', 'calendar', 'admin', 'paperwork', 'organiz']],
  ['🧺', ['laundry', 'wash', 'tidy', 'declutter']],
  ['👵', ['grandma', 'grandpa', 'mom', 'dad', 'mother', 'father', 'parents', 'relatives', 'sister', 'brother']],
];

/** Everything the picker offers, in order. */
export const ICON_CHOICES = [
  ...new Set([
    ...ICONS.map(([icon]) => icon),
    '⭐', '🔥', '🌈', '☀️', '🌙', '🎯', '🧩', '🏡', '🛠️', '🧹', '🧾', '📦', '📞', '🎮', '⚽', '🚴', '🏊', '🥗',
    '☕', '🍰', '🎁', '💡', '🗂️', '🐱', '🌻', '🏖️', '⛰️', '💭',
  ]),
];

/** The picture a bubble shows: the one the person chose, or one guessed from its name. */
export function iconFor(text: string, chosen?: string): string {
  if (chosen) return chosen;
  const lower = text.toLowerCase();
  const words = lower.split(/[^a-z]+/).filter(Boolean);
  for (const [icon, keys] of ICONS) {
    if (keys.some((k) => k.includes(' ') && lower.includes(k))) return icon;
  }
  // The earliest word that suggests something wins: "House projects" is a house.
  for (const w of words) {
    for (const [icon, keys] of ICONS) {
      if (keys.some((k) => w.startsWith(k))) return icon;
    }
  }
  return '💭';
}

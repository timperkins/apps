// Names for computer players. Tim: "they should have real names and not have a robot emoji and some can have nicknames".
// Every game's bots get their names here. No DOM, so rules that run headless can use it.

const REAL = ['Emma', 'Noah', 'Olivia', 'Liam', 'Ava', 'Lucas', 'Sophia', 'Mason', 'Mia', 'Ethan', 'Chloe', 'Logan', 'Lily', 'James', 'Zoe', 'Henry', 'Grace', 'Jack', 'Ella', 'Levi',
  'Nora', 'Wyatt', 'Hazel', 'Caleb', 'Ruby', 'Isaac', 'Maya', 'Miles', 'Lucy', 'Jordan', 'Violet', 'Dylan', 'Ivy', 'Carlos', 'Priya', 'Mateo', 'Aisha', 'Kenji', 'Sofia', 'Omar',
  'Leila', 'Diego', 'Hannah', 'Theo', 'Naomi', 'Jasper', 'Elena', 'Marcus', 'Piper', 'Felix', 'Sadie', 'Adam', 'Clara', 'Simon', 'Tessa', 'Andre', 'Julia', 'Victor', 'Amara', 'Gavin'];
const NICK = ['Big Mike', 'JayJay', 'Coop', 'LilyBug', 'Ace', 'Speedy Sam', 'Benji', 'Mads', 'Ollie B', 'Tater', 'Sunny', 'KatieCat', 'Bubba', 'Izzy', 'Doodle', 'Captain Kai', 'Nate Dog', 'Peanut', 'Ziggy', 'AJ',
  'Lil Leo', 'Rosie Posie', 'Mr Max', 'Beanie', 'DJ Drew', 'Scooter', 'EllieBean', 'Tank Tommy', 'Birdie', 'Gabester', 'Goose', 'Jellybean', 'MiloMoves', 'Cookie', 'Wild Will', 'Pip', 'Snacks', 'Charlie G', 'Smiley', 'Dash'];
/** Names are cut to 14 letters in most games, so none is longer. */
export const PEOPLE = [...REAL, ...NICK].filter((n) => n.length <= 14);

/** A name nobody in `used` has. About one in three is a nickname. */
export function personName(used: Iterable<string> = [], rand: () => number = Math.random): string {
  const taken = new Set([...used].map((n) => n.toLowerCase()));
  const free = (l: string[]) => l.filter((n) => n.length <= 14 && !taken.has(n.toLowerCase()));
  const a = free(REAL), b = free(NICK), l = (rand() < 0.35 && b.length) || !a.length ? b : a;
  if (l.length) return l[Math.floor(rand() * l.length)];
  // a hundred bots in one game: "Emma 2"
  for (let k = 2; ; k++) { const m = PEOPLE.map((n) => `${n.slice(0, 11)} ${k}`).filter((n) => !taken.has(n.toLowerCase())); if (m.length) return m[Math.floor(rand() * m.length)]; }
}

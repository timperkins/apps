// The teams: cartoon teams from the 32 NFL cities, in colors like the city's
// real team but with their own names and mascots (not the real names or logos). Stats go from 1 to 9: speed (how fast everyone runs),
// power (breaking tackles and blocking), passing (how far and how straight
// throws go, and how well receivers catch) and defense (tackling and covering).

export type StatKey = 'speed' | 'power' | 'passing' | 'defense';
export const STAT_KEYS: StatKey[] = ['speed', 'power', 'passing', 'defense'];
export const STAT_NAMES: Record<StatKey, string> = {
  speed: 'Speed',
  power: 'Power',
  passing: 'Passing',
  defense: 'Defense',
};
export const MAX_STAT = 9;

export interface Stats extends Record<StatKey, number> {
  /** Extra quarterback speed (from the shop). */
  qbSpeed: number;
  /** How far a dash or tackle dive slides (from the shop). */
  slide: number;
}

export interface Team {
  id: string;
  city: string;
  name: string;
  emoji: string;
  /** Jersey color. */
  main: string;
  /** Helmet and number color. */
  trim: string;
  stats: Stats;
}

function T(
  id: string,
  city: string,
  name: string,
  emoji: string,
  main: string,
  trim: string,
  speed: number,
  power: number,
  passing: number,
  defense: number,
): Team {
  return { id, city, name, emoji, main, trim, stats: { speed, power, passing, defense, qbSpeed: 0, slide: 0 } };
}

export const TEAMS: Team[] = [
  T('kc', 'Kansas City', 'Comets', '☄️', '#d6202f', '#ffb612', 4, 4, 5, 3),
  T('buf', 'Buffalo', 'Snowplows', '🚜', '#00338d', '#c60c30', 4, 5, 5, 3),
  T('mia', 'Miami', 'Flamingos', '🦩', '#008e97', '#fc4c02', 5, 3, 4, 3),
  T('ne', 'New England', 'Lobsters', '🦞', '#002244', '#c60c30', 3, 4, 3, 4),
  T('nyj', 'New York', 'Jet Packs', '🎒', '#125740', '#ffffff', 3, 3, 3, 4),
  T('bal', 'Baltimore', 'Crabs', '🦀', '#241773', '#9e7c0c', 5, 4, 4, 4),
  T('cin', 'Cincinnati', 'Chili Dogs', '🌭', '#fb4f14', '#000000', 4, 3, 5, 3),
  T('cle', 'Cleveland', 'Rock Dogs', '🐶', '#311d00', '#ff3c00', 3, 4, 2, 4),
  T('pit', 'Pittsburgh', 'Steel Bots', '🤖', '#101820', '#ffb612', 3, 4, 3, 5),
  T('hou', 'Houston', 'Astronauts', '🚀', '#03202f', '#a71930', 4, 3, 4, 3),
  T('ind', 'Indianapolis', 'Racecars', '🏎️', '#002c5f', '#ffffff', 4, 3, 3, 3),
  T('jax', 'Jacksonville', 'Gators', '🐊', '#006778', '#d7a22a', 4, 3, 3, 3),
  T('ten', 'Tennessee', 'Guitars', '🎸', '#0c2340', '#4b92db', 3, 5, 2, 4),
  T('den', 'Denver', 'Mountain Goats', '🐐', '#fb4f14', '#002244', 3, 4, 3, 5),
  T('lv', 'Las Vegas', 'Dice', '🎲', '#000000', '#a5acaf', 3, 4, 3, 3),
  T('lac', 'Los Angeles', 'Lightning Bugs', '⚡', '#0080c6', '#ffc20e', 4, 3, 5, 3),
  T('lar', 'Los Angeles', 'Movie Stars', '⭐', '#003594', '#ffa300', 4, 3, 4, 4),
  T('dal', 'Dallas', 'Cowpokes', '🤠', '#041e42', '#869397', 4, 4, 4, 3),
  T('phi', 'Philadelphia', 'Pretzels', '🥨', '#004c54', '#a5acaf', 4, 5, 4, 4),
  T('nyg', 'New York', 'Big Apples', '🍎', '#0b2265', '#a71930', 3, 4, 3, 3),
  T('was', 'Washington', 'Monuments', '🏛️', '#5a1414', '#ffb612', 4, 3, 4, 3),
  T('chi', 'Chicago', 'Deep Dishes', '🥧', '#0b162a', '#c83803', 3, 4, 2, 5),
  T('det', 'Detroit', 'Motor Cats', '🐱', '#0076b6', '#b0b7bc', 4, 5, 4, 4),
  T('gb', 'Green Bay', 'Cheese Heads', '🧀', '#203731', '#ffb612', 4, 4, 5, 3),
  T('min', 'Minnesota', 'Moose', '🫎', '#4f2683', '#ffc62f', 4, 4, 4, 3),
  T('atl', 'Atlanta', 'Peaches', '🍑', '#a71930', '#000000', 4, 3, 4, 3),
  T('car', 'Carolina', 'Prowlers', '🐆', '#0085ca', '#101820', 3, 3, 3, 3),
  T('no', 'New Orleans', 'Jazz Gators', '🎷', '#101820', '#d3bc8d', 3, 4, 4, 3),
  T('tb', 'Tampa Bay', 'Pirates', '🏴‍☠️', '#d50a0a', '#34302b', 4, 4, 4, 4),
  T('ari', 'Arizona', 'Cactus', '🌵', '#97233f', '#ffb612', 4, 3, 3, 3),
  T('sf', 'San Francisco', 'Gold Diggers', '⛏️', '#aa0000', '#b3995d', 5, 4, 4, 5),
  T('sea', 'Seattle', 'Rain Clouds', '🌧️', '#002244', '#69be28', 4, 3, 4, 4),
];

export function teamById(id: string): Team {
  return TEAMS.find((t) => t.id === id) ?? TEAMS[0];
}

export function fullName(t: Team): string {
  return `${t.city} ${t.name}`;
}

/** How good a team is overall (for picking opponents). */
export function rating(t: Team): number {
  const s = t.stats;
  return s.speed + s.power + s.passing + s.defense;
}

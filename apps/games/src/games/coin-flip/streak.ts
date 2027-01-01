// Coin Flip streaks (Tim's pick from the hooks list): the same side 3 times in a row turns the coin to ice,
// 5 sets it on fire, and 10 is a surprise. No page code here, just the rules.

export type Mood = 'plain' | 'ice' | 'fire' | 'rainbow';
export const ICE_AT = 3, FIRE_AT = 5, SURPRISE_AT = 10;

export const moodOf = (streak: number): Mood => (streak >= SURPRISE_AT ? 'rainbow' : streak >= FIRE_AT ? 'fire' : streak >= ICE_AT ? 'ice' : 'plain');
/** How many times more pennies a flip pays, and how long it takes (a special coin flips faster, so a streak gets exciting). */
export const PAYS: Record<Mood, number> = { plain: 1, ice: 3, fire: 10, rainbow: 50 };
export const FLIP_MS: Record<Mood, number> = { plain: 1500, ice: 1100, fire: 800, rainbow: 800 };

/** The Lucky Magnet pulls the coin toward the side it landed on last. Without one it's always a fair 50/50. */
export const MAGNET_STEP = 0.02, MAGNET_MAX = 10;
export function nextSide(last: 'H' | 'T' | '', magnets: number, roll = Math.random()): 'H' | 'T' {
  if (!last) return roll < 0.5 ? 'H' : 'T';
  const other = last === 'H' ? 'T' : 'H';
  return roll < 0.5 + MAGNET_STEP * magnets ? last : other;
}

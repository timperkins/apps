// Something to do in a lobby while you wait. Tim: "in waiting rooms you can fight if it is about a way of fighting, and
// more". In games about fighting you fight the way that game does (swords, bows, magic, snowballs...). In the others you
// throw something from the game at each other, which only makes people hop. No DOM: `npm run halls-check` reads it too.
import { planFor } from './choices';

export interface Toy {
  /** swing: close by. shoot: flies straight and fast. lob: thrown in a bow. */
  how: 'swing' | 'shoot' | 'lob';
  /** What you hold, what flies, and the word on the button. */
  held: string; shot: string; word: string;
  /** Takes hearts. */
  hurts: boolean;
}
const swing = (held: string, word = 'Swing'): Toy => ({ how: 'swing', held, shot: '', word, hurts: true });
const shoot = (held: string, shot: string, word = 'Shoot'): Toy => ({ how: 'shoot', held, shot, word, hurts: true });
const lob = (shot: string, word = 'Throw', hurts = true): Toy => ({ how: 'lob', held: shot, shot, word, hurts });

/** Games about fighting, and how they fight. */
export const FIGHTS: Record<string, Toy> = {
  'build-royale': shoot('🔫', '🟡'), 'greatest-hits': shoot('🔫', '🟡'), 'tower-defence': shoot('🏹', '➡️'), 'tiny-kingdoms': swing('⚔️'), 'mob-delvers': swing('🗡️'), md: swing('⚔️'),
  doomvault: swing('🗡️'), archenimys: shoot('🪄', '🔮', 'Cast'), 'monster-brawl': swing('🥊', 'Punch'), smashtropolis: lob('🚗', 'Throw'), 'nova-blitz': shoot('🚀', '⚡'), 'space-defender': shoot('🛰️', '☄️'),
  'north-pole': lob('⚪', 'Snowball'), steal: swing('🏏', 'Bonk'), antpoculeps: shoot('🐜', '🟢', 'Spit'), bombots: lob('💣', 'Bomb'), ctf: shoot('🔫', '🔵'), 'moonlight-mayhem': shoot('🌙', '✨', 'Cast'),
  'zomby-defender': shoot('🔫', '🟡'), 'zombie-invasion': shoot('🔫', '🟡'), 'stack-siege': lob('💣', 'Fire'), war: swing('⚔️'), battle: swing('🗡️'), 'stick-man-wars': swing('🦯', 'Hit'),
  'darkness-rising': swing('⚔️'), 'pet-simulator': shoot('🪄', '⚡', 'Cast'), tidebound: shoot('🔫', '⚫', 'Fire'), emberwake: shoot('🔥', '🔥', 'Fire'), 'booty-man': lob('👢', 'Kick'),
  survivle: swing('🗡️'), 'survivle-long': swing('🗡️'), 'satchel-of-spells': shoot('🪄', '🔮', 'Cast'), 'eight-crowns': swing('⚔️'), mythmash: shoot('🪄', '🌟', 'Cast'), blocks: swing('⛏️'),
  'kage-rush': lob('✴️', 'Star'), 'arcadia-drift': shoot('🕹️', '👾', 'Zap'), 'plaque-invader': swing('🪥', 'Scrub'), popcorn: lob('🍿'), '2p-games': swing('⚔️'), shifter: swing('🐾', 'Paw'), 'snowball-town': lob('⚪', 'Snowball'),
};

/** What you throw in the others, when the first thing standing around isn't something you'd throw. */
const THROWS: Record<string, string> = {
  football: '🏈', 'hamster-hurl': '🌻', cook: '🍅', 'box-bunny': '🥕', 'waddle-road': '🍞', purrista: '🧶', 'haunted-house': '🎃', 'catch-it': '⚪', 'leviathan-lure': '🐟', 'being-santa': '🎁', puttpocalypse: '⚪',
  'school-life': '✏️', dictanary: '🔤', 'beat-bop': '🎵', musitions: '🎶', 'tic-tac-toe': '❌', 'big-little-life': '🌸', 'thunder-drift': '🛞', 'sprout-hollow': '🌷', citys: '🌵', jobville: '💼', 'zero-to-king': '🍅',
  'breezy-isle': '🥥', 'a-new-island': '🥥', 'a-new-island-2': '🥥', lavalanche: '🪨', 'o-and-d': '🍎', explorer: '🍎', 'deep-sneak': '🫧', 'bubble-brew': '🫧', 'endless-library': '📜', lifetime: '💡',
};
export const toyFor = (id: string): Toy => FIGHTS[id] ?? lob(THROWS[id] ?? [...new Intl.Segmenter().segment(planFor(id).things)][0].segment, 'Throw', false);

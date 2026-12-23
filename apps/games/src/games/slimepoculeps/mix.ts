// Slimepoculeps mixing (Tim's pick from the hooks list): drag one slime onto another and they squish into a brand-new one.
// Every pair of the 10 slimes makes its own slime, and two of the same make a mega one, so there are 55 to find.
import { SLIMES, SLIME_BY_ID, type SlimeId, type SlimeInfo } from './data';

/** A mixed slime's key: both kinds, cheapest first, like "blue+lava". */
export type MixKey = string;
export interface MixInfo extends SlimeInfo { mix: [SlimeId, SlimeId]; look: number }

/** A mixed slime makes this many times what its two slimes made together, in just one spot in the pen. */
export const MIX_POWER = 3;
/** Every new kind you find makes all your goo this much better, forever. */
export const FIND_BONUS = 0.02;

const FRONT: Record<SlimeId, string> = { green: 'Blobby', blue: 'Drippy', pink: 'Bubble', lava: 'Magma', crystal: 'Gem', gold: 'Glitter', frost: 'Frosty', rainbow: 'Prism', galaxy: 'Star', king: 'Royal' };
const BACK: Record<SlimeId, string> = { green: 'Blob', blue: 'Splash', pink: 'Gum', lava: 'Roast', crystal: 'Shard', gold: 'Nugget', frost: 'Pop', rainbow: 'Swirl', galaxy: 'Nova', king: 'Majesty' };
const ABOUT = ['It has horns now. Nobody knows why.', 'Its antennae pick up goo radio.', 'The third eye sees tomorrow\'s goo.', 'Pointy, but still huggable.', 'Those ears can hear a goo drop fall.'];

const rank = (id: SlimeId) => SLIMES.findIndex((s) => s.id === id);
export const mixKey = (a: SlimeId, b: SlimeId): MixKey => (rank(a) <= rank(b) ? `${a}+${b}` : `${b}+${a}`);

export const MIXES: MixInfo[] = SLIMES.flatMap((a, i) => SLIMES.slice(i).map((b, j) => {
  const same = a === b, look = (i * 3 + j) % ABOUT.length;
  return {
    id: `${a.id}+${b.id}` as SlimeId, mix: [a.id, b.id] as [SlimeId, SlimeId], look,
    name: same ? `Mega ${a.name}` : `${FRONT[a.id]} ${BACK[b.id]}`,
    cost: 0, gps: (a.gps + b.gps) * MIX_POWER, body: a.body, dark: same ? a.dark : b.body,
    about: same ? 'Two of the same? One HUGE slime!' : ABOUT[look],
  };
}));
export const MIX_BY_KEY: Record<MixKey, MixInfo> = Object.fromEntries(MIXES.map((m) => [m.id, m]));

/** Any slime on the farm, plain or mixed. */
export const infoOf = (type: string): SlimeInfo | MixInfo => MIX_BY_KEY[type] ?? SLIME_BY_ID[type as SlimeId];
export const isMix = (i: SlimeInfo | MixInfo): i is MixInfo => 'mix' in i;

/** Throws away anything in a save that isn't a real mixed slime. */
export function cleanMixes(mash: unknown, book: unknown) {
  const out: Record<MixKey, number> = {};
  for (const [k, n] of Object.entries((mash ?? {}) as Record<string, unknown>)) if (MIX_BY_KEY[k] && typeof n === 'number' && n > 0) out[k] = Math.floor(n);
  const found = [...new Set([...(Array.isArray(book) ? book : []), ...Object.keys(out)])].filter((k) => MIX_BY_KEY[k]) as MixKey[];
  return { mash: out, book: found };
}

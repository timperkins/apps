// Tanks 2's breaking ground (Tim's pick from the hooks list): every shot cracks the ground, and when it's cracked enough
// the whole map breaks and everybody falls to a crazier map below. It never ends: after the 7 layers they come around
// again, in new colors and with two crazy rules at once. No page code here, so the host's rules and the tests can use it.

export interface Rule {
  /** Everything is times this, except bounce (added). */
  range?: number; size?: number; speed?: number; reload?: number; xp?: number; bspeed?: number; bounce?: number;
}
export interface Layer { name: string; icon: string; text: string; rule: Rule; /** Its two grounds, as numbers in GROUND_COLORS. */ ground: [number, number]; glow: string }

export const LAYERS: Layer[] = [
  { name: 'Candy Cave', icon: '🍭', text: 'Sugar rush! Everyone drives 40% faster.', rule: { speed: 1.4 }, ground: [5, 6], glow: '255, 120, 200' },
  { name: 'Jelly Floor', icon: '🟢', text: 'Bullets bounce off the walls 3 more times.', rule: { bounce: 3 }, ground: [7, 8], glow: '140, 255, 120' },
  { name: 'Moon Cellar', icon: '🌙', text: 'Low gravity: bullets fly twice as far.', rule: { range: 2.2 }, ground: [9, 10], glow: '210, 220, 255' },
  { name: 'Toy Box', icon: '🧸', text: 'GIANT bullets!', rule: { size: 2.2 }, ground: [11, 12], glow: '255, 210, 60' },
  { name: 'Disco Basement', icon: '🪩', text: 'Everybody shoots nearly twice as fast.', rule: { reload: 0.55 }, ground: [13, 14], glow: '190, 110, 255' },
  { name: 'Gold Vault', icon: '👑', text: 'Everything gives triple XP!', rule: { xp: 3 }, ground: [15, 16], glow: '255, 215, 80' },
  { name: 'The Glass Nothing', icon: '🌌', text: 'Bullets zoom twice as fast, and there is nothing below. Or is there?', rule: { bspeed: 2, range: 1.5 }, ground: [17, 18], glow: '120, 240, 255' },
];

/** Which layer you're on at this depth. Depth 0 is the normal map on top. */
export const layerAt = (depth: number): Layer | null => (depth > 0 ? LAYERS[(depth - 1) % LAYERS.length] : null);
/** Once you've fallen through all of them, every layer borrows one more rule. */
export const extraAt = (depth: number): Layer | null => {
  const lap = Math.floor((depth - 1) / LAYERS.length);
  return depth > 0 && lap > 0 ? LAYERS[(depth - 1 + ((lap - 1) % (LAYERS.length - 1)) + 1) % LAYERS.length] : null;
};
export const layerName = (depth: number) => {
  const l = layerAt(depth), lap = Math.floor((depth - 1) / LAYERS.length);
  return l ? `${l.name}${lap ? ` ${lap + 1}` : ''}` : 'The top';
};
const NONE: Required<Rule> = { range: 1, size: 1, speed: 1, reload: 1, xp: 1, bspeed: 1, bounce: 0 };
const cache = new Map<number, Required<Rule>>();
/** All the rules of a depth put together. Every layer down also gives a bit more XP. */
export function ruleAt(depth: number): Required<Rule> {
  if (depth <= 0) return NONE;
  let r = cache.get(depth);
  if (r) return r;
  r = { ...NONE, xp: 1 + Math.min(1.5, depth * 0.1) };
  for (const l of [layerAt(depth), extraAt(depth)]) if (l) for (const [k, v] of Object.entries(l.rule) as [keyof Rule, number][]) r[k] = k === 'bounce' ? r[k] + v : r[k] * v;
  cache.set(depth, r);
  return r;
}

/** How much one shot cracks the ground: slow big guns crack more, and bots crack less than people. */
export const crackOf = (reload: number, bot: boolean) => Math.max(0.15, Math.min(1.6, reload * 2.5)) * (bot ? 0.25 : 1);
/** How much cracking the ground can take. About a minute and a half of battle. */
export const toughness = (people: number, bots: number) => 150 + 115 * people + 22 * bots;
/** From this much on, the ground shakes. */
export const SHAKY = 0.85;
/** Seconds between the last crack and the fall. */
export const BREAK_TIME = 1.6;

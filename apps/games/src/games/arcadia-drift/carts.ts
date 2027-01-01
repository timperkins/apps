// Power cartridges: what makes every trip into Blockdeep different. A chest (or a fallen boss) offers three, you keep
// one, and they stack. Two that belong together make a LINK, which does something neither can do alone.
// They last until you go home to the arcade. No DOM here.

export type CartId = 'echo' | 'zap' | 'burn' | 'frost' | 'vamp' | 'crit' | 'pop' | 'haste' | 'wall' | 'magnet' | 'quick' | 'step' | 'orbit' | 'rage';

export interface Cart { id: CartId; icon: string; name: string; desc: string; max: number }

export const CARTS: Cart[] = [
  { id: 'echo', icon: '🔱', name: 'Echo Shot', desc: 'Every attack also fires an extra bolt.', max: 3 },
  { id: 'zap', icon: '⚡', name: 'Chain Zap', desc: 'Hits can jump to another enemy close by.', max: 3 },
  { id: 'burn', icon: '🔥', name: 'Hot Pixels', desc: 'Hits set enemies on fire.', max: 3 },
  { id: 'frost', icon: '❄️', name: 'Cold Boot', desc: 'Hits slow enemies down.', max: 2 },
  { id: 'vamp', icon: '💚', name: 'Extra Life', desc: 'Beating an enemy heals you.', max: 3 },
  { id: 'crit', icon: '🍀', name: 'Lucky Byte', desc: 'Some hits do huge damage.', max: 4 },
  { id: 'pop', icon: '🍿', name: 'Pop Rocks', desc: 'Beaten enemies explode.', max: 3 },
  { id: 'haste', icon: '⏩', name: 'Overclock', desc: 'Attack faster.', max: 4 },
  { id: 'wall', icon: '🛡️', name: 'Firewall', desc: 'A bubble blocks one hit, then grows back.', max: 3 },
  { id: 'magnet', icon: '🧲', name: 'Ticket Magnet', desc: 'Loot flies to you from far away, and there is more of it.', max: 2 },
  { id: 'quick', icon: '⭐', name: 'Quick Load', desc: 'Your special is ready sooner.', max: 3 },
  { id: 'step', icon: '💨', name: 'Glitch Step', desc: 'Rolling leaves a blast behind.', max: 3 },
  { id: 'orbit', icon: '🧊', name: 'Orbit Cubes', desc: 'Cubes circle around you and bonk enemies.', max: 4 },
  { id: 'rage', icon: '😤', name: 'Last Life', desc: 'Hit much harder when your health is low.', max: 3 },
];
export const cartOf = (id: string) => CARTS.find((c) => c.id === id);

export type LinkId = 'fireworks' | 'storm' | 'speedrun' | 'phase' | 'cannon' | 'comeback';
export interface Link { id: LinkId; a: CartId; b: CartId; icon: string; name: string; desc: string }
export const LINKS: Link[] = [
  { id: 'fireworks', a: 'burn', b: 'pop', icon: '🎆', name: 'Fireworks', desc: 'Explosions are bigger and set everything on fire.' },
  { id: 'storm', a: 'zap', b: 'frost', icon: '🌩️', name: 'Static Storm', desc: 'Zaps always jump, to three enemies at once.' },
  { id: 'speedrun', a: 'haste', b: 'crit', icon: '🏁', name: 'Speedrun', desc: 'Lucky hits charge up your special.' },
  { id: 'phase', a: 'wall', b: 'step', icon: '👻', name: 'Phase Shift', desc: 'Rolling grows your bubble back right away.' },
  { id: 'cannon', a: 'echo', b: 'orbit', icon: '🛰️', name: 'Cube Cannon', desc: 'Your orbiting cubes shoot too.' },
  { id: 'comeback', a: 'vamp', b: 'rage', icon: '🔄', name: 'Comeback', desc: 'Low health? You stay angry up to 70%, and heal double.' },
];

export type Bag = Partial<Record<CartId, number>>;
export const hasLink = (b: Bag, id: LinkId) => { const l = LINKS.find((x) => x.id === id)!; return !!b[l.a] && !!b[l.b]; };

/** Three different ones this hero can still take. Leans toward finishing a link about half the time. */
export function offer(b: Bag, rand = Math.random): CartId[] {
  const left = CARTS.filter((c) => (b[c.id] ?? 0) < c.max).map((c) => c.id);
  const out: CartId[] = [];
  const near = LINKS.filter((l) => !!b[l.a] !== !!b[l.b]).map((l) => (b[l.a] ? l.b : l.a));
  if (near.length && rand() < 0.5) out.push(near[Math.floor(rand() * near.length)]);
  while (out.length < 3) {
    const pool = left.filter((c) => !out.includes(c));
    if (!pool.length) break;
    out.push(pool[Math.floor(rand() * pool.length)]);
  }
  return out;
}

/** What sits at the bottom of each cave floor. They take turns, tougher every time round. */
export const FLOOR_BOSS = ['warden', 'prism', 'rex'] as const;
export const bossOf = (floor: number) => FLOOR_BOSS[(Math.max(1, floor) - 1) % 3];
export const FLOOR_NAMES = ['Stone Halls', 'Crystal Vein', 'Rust Works'];
export const floorName = (floor: number) => FLOOR_NAMES[(Math.max(1, floor) - 1) % 3];

/** Cabinets get a twist from level 2 on. 0 is the plain game. The twist is part of the seed, so friends see the same. */
export const TOWER_TWISTS = ['', '🧊 Ice ledges: slippery!', '🌙 Moon gravity: float!', '🌬️ Windy: the wind pushes you!'];

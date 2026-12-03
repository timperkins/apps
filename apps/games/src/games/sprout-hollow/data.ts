// Sprout Hollow: the seeds and decorations you can unlock with petals.

export type PlantLook = 'daisy' | 'tulip' | 'carrot' | 'sunflower' | 'berry' | 'lavender' | 'pumpkin' | 'moon' | 'tree' | 'rainbow';

export interface PlantDef {
  id: string;
  name: string;
  icon: string;
  cost: number; // petals to unlock (planting is always free)
  grow: number; // seconds per stage while watered (3 stages to bloom)
  reward: number; // petals when picked
  /** Comes back to a bud after picking, so it never needs replanting. */
  regrows?: boolean;
  look: PlantLook;
  color: string;
  center?: string;
  about: string;
}

export const PLANTS: PlantDef[] = [
  { id: 'daisy', name: 'Daisy', icon: '🌼', cost: 0, grow: 5, reward: 2, look: 'daisy', color: '#ffffff', center: '#ffd23f', about: 'Quick and happy.' },
  { id: 'tulip', name: 'Tulip', icon: '🌷', cost: 12, grow: 6, reward: 4, look: 'tulip', color: '#ff5d8a', about: 'A little cup of color.' },
  { id: 'carrot', name: 'Carrot', icon: '🥕', cost: 30, grow: 7, reward: 6, look: 'carrot', color: '#ff8a2a', about: 'Pull it up when the top is leafy.' },
  { id: 'sunflower', name: 'Sunflower', icon: '🌻', cost: 60, grow: 8, reward: 9, look: 'sunflower', color: '#ffc61a', center: '#6b3d1a', about: 'Tall and sunny.' },
  { id: 'berry', name: 'Berry Bush', icon: '🍓', cost: 100, grow: 9, reward: 8, regrows: true, look: 'berry', color: '#ff3b4e', about: 'Grows more berries after you pick it.' },
  { id: 'lavender', name: 'Lavender', icon: '💜', cost: 160, grow: 9, reward: 10, regrows: true, look: 'lavender', color: '#a77bff', about: 'Smells lovely. Bees love it. Regrows.' },
  { id: 'pumpkin', name: 'Pumpkin', icon: '🎃', cost: 250, grow: 12, reward: 26, look: 'pumpkin', color: '#ff8f1f', about: 'Big and round. Worth a lot.' },
  { id: 'moon', name: 'Moonbloom', icon: '🌙', cost: 400, grow: 11, reward: 34, look: 'moon', color: '#bfe6ff', center: '#ffffff', about: 'Glows softly at night.' },
  { id: 'tree', name: 'Star Tree', icon: '⭐', cost: 650, grow: 13, reward: 30, regrows: true, look: 'tree', color: '#ffe36b', about: 'A tiny tree that grows little stars. Regrows.' },
  { id: 'rainbow', name: 'Rainbow Rose', icon: '🌈', cost: 1000, grow: 14, reward: 80, look: 'rainbow', color: '#ff6b6b', about: 'The rarest flower. Its petals change color.' },
];

export type DecorLook =
  | 'path' | 'fence' | 'mushroom' | 'lantern' | 'bench' | 'birdbath' | 'sprinkler'
  | 'chime' | 'bush' | 'pond' | 'bunny' | 'fountain';

export interface DecorDef {
  id: DecorLook;
  name: string;
  icon: string;
  cost: number;
  about: string;
  /** Waters soil within this many tiles, all by itself. */
  waters?: number;
}

export const DECOR: DecorDef[] = [
  { id: 'path', name: 'Stepping Stone', icon: '🪨', cost: 0, about: 'Make little paths.' },
  { id: 'fence', name: 'Fence', icon: '🪵', cost: 10, about: 'Joins up with fences next to it.' },
  { id: 'mushroom', name: 'Mushrooms', icon: '🍄', cost: 20, about: 'Spotty and cute.' },
  { id: 'lantern', name: 'Lantern', icon: '🏮', cost: 35, about: 'Glows at night.' },
  { id: 'sprinkler', name: 'Sprinkler', icon: '💦', cost: 50, about: 'Waters the 8 tiles around it for you.', waters: 1 },
  { id: 'bench', name: 'Bench', icon: '🪑', cost: 70, about: 'A spot to sit and relax.' },
  { id: 'birdbath', name: 'Bird Bath', icon: '🐦', cost: 90, about: 'Little birds come to splash.' },
  { id: 'chime', name: 'Wind Chime', icon: '🎐', cost: 120, about: 'Plays soft notes in the breeze.' },
  { id: 'bush', name: 'Round Bush', icon: '🌳', cost: 150, about: 'Neat and green.' },
  { id: 'pond', name: 'Lily Pond', icon: '🐸', cost: 200, about: 'A frog lives here.' },
  { id: 'bunny', name: 'Bunny Statue', icon: '🐰', cost: 300, about: 'A stone bunny keeps watch.' },
  { id: 'fountain', name: 'Fountain', icon: '⛲', cost: 500, about: 'Waters everything 2 tiles away.', waters: 2 },
];

export const plantById = (id: string) => PLANTS.find((p) => p.id === id) ?? PLANTS[0];
export const decorById = (id: string) => DECOR.find((d) => d.id === id) ?? DECOR[0];

export const COLS = 9;
export const ROWS = 9;
export const DAY_LENGTH = 300; // seconds for a whole day and night

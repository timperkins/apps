// Leviathan Lure: every sea creature, the five zones of the sea, the boat upgrades and the save file.

export type Shape = 'fish' | 'long' | 'eel' | 'jelly' | 'squid' | 'ray' | 'angler' | 'shark' | 'puffer' | 'turtle' | 'crab' | 'leviathan';

export interface Species {
  id: string;
  name: string;
  zone: number; // 0..4, see ZONES
  minM: number; // shallowest depth in meters
  maxM: number;
  value: number;
  size: number; // body length in world units (10 units = 1 m of depth)
  shape: Shape;
  c1: string; // body
  c2: string; // fins / belly / stripes
  glow?: string; // glows in the dark
  weight: number; // how common, bigger = more
  speed: number;
  giant?: number; // tier: needs Line Strength >= tier to fight it
  hazard?: boolean; // jellies zap you
  desc: string;
}

export interface Zone {
  name: string;
  fromM: number;
  toM: number;
  top: string; // water color at the top of the zone
}

export const ZONES: Zone[] = [
  { name: 'Sunlit Shallows', fromM: 0, toM: 100, top: '#38b6e8' },
  { name: 'Twilight Reef', fromM: 100, toM: 250, top: '#1670a8' },
  { name: 'Midnight Deep', fromM: 250, toM: 500, top: '#0a2f5c' },
  { name: 'The Abyss', fromM: 500, toM: 800, top: '#06173a' },
  { name: 'Leviathan Trench', fromM: 800, toM: 1000, top: '#120626' },
];
export const FLOOR_M = 1000;

export const zoneAt = (m: number) => {
  for (let i = ZONES.length - 1; i >= 0; i--) if (m >= ZONES[i].fromM) return i;
  return 0;
};

export const SPECIES: Species[] = [
  // ---- Sunlit Shallows ----
  { id: 'sunnyminnow', name: 'Sunny Minnow', zone: 0, minM: 3, maxM: 60, value: 4, size: 22, shape: 'fish', c1: '#ffd84a', c2: '#ff9a2a', weight: 10, speed: 70, desc: 'Tiny and shiny. Always in a hurry.' },
  { id: 'bubblebass', name: 'Bubble Bass', zone: 0, minM: 8, maxM: 90, value: 8, size: 34, shape: 'fish', c1: '#6fd06a', c2: '#2e8a3a', weight: 8, speed: 55, desc: 'Blows bubbles when it is happy, which is always.' },
  { id: 'stripesnap', name: 'Stripe Snapper', zone: 0, minM: 20, maxM: 100, value: 12, size: 38, shape: 'fish', c1: '#ff6a5a', c2: '#fff1e0', weight: 6, speed: 65, desc: 'Its stripes help it hide. They do not work.' },
  { id: 'puffpop', name: 'Puff Pop', zone: 0, minM: 30, maxM: 110, value: 18, size: 28, shape: 'puffer', c1: '#ffe9a0', c2: '#c9a04a', weight: 4, speed: 35, desc: 'Puffs up into a spiky ball when it is surprised.' },
  { id: 'shellback', name: 'Shellback Turtle', zone: 0, minM: 40, maxM: 120, value: 35, size: 52, shape: 'turtle', c1: '#5aa86a', c2: '#a7744a', weight: 2, speed: 30, desc: 'A slow old swimmer. Has seen everything twice.' },
  { id: 'reefjelly', name: 'Zap Jelly', zone: 0, minM: 25, maxM: 140, value: 0, size: 30, shape: 'jelly', c1: '#ff9ad8', c2: '#ffd2f0', weight: 3, speed: 15, hazard: true, desc: 'Watch out! A zap makes you drop a fish.' },

  // ---- Twilight Reef ----
  { id: 'glasssquid', name: 'Glass Squid', zone: 1, minM: 100, maxM: 220, value: 28, size: 36, shape: 'squid', c1: '#bfe8ff', c2: '#7ab8e8', glow: '#9fe8ff', weight: 7, speed: 50, desc: 'You can see right through it. Rude!' },
  { id: 'ribboneel', name: 'Ribbon Eel', zone: 1, minM: 110, maxM: 250, value: 40, size: 70, shape: 'eel', c1: '#3a7aff', c2: '#ffe04a', weight: 5, speed: 60, desc: 'Dances like a ribbon in the current.' },
  { id: 'lanterncod', name: 'Lantern Cod', zone: 1, minM: 120, maxM: 260, value: 45, size: 40, shape: 'fish', c1: '#7a6ad8', c2: '#c8b8ff', glow: '#fff07a', weight: 6, speed: 50, desc: 'Has little lights down its sides like a tiny ship.' },
  { id: 'moonray', name: 'Moon Ray', zone: 1, minM: 140, maxM: 260, value: 65, size: 70, shape: 'ray', c1: '#5a6aa8', c2: '#c8d8ff', weight: 3, speed: 40, desc: 'Glides like a silver kite under the moon.' },
  { id: 'swordling', name: 'Swordling', zone: 1, minM: 150, maxM: 280, value: 80, size: 64, shape: 'long', c1: '#4a7ab8', c2: '#bcd8f0', weight: 2, speed: 110, desc: 'The fastest fish in the reef. Pointy, too.' },
  { id: 'twijelly', name: 'Storm Jelly', zone: 1, minM: 100, maxM: 300, value: 0, size: 36, shape: 'jelly', c1: '#8a7aff', c2: '#d8d0ff', glow: '#b8a8ff', weight: 4, speed: 18, hazard: true, desc: 'Crackles with tiny lightning.' },

  // ---- Midnight Deep ----
  { id: 'fangtooth', name: 'Fangtooth', zone: 2, minM: 250, maxM: 450, value: 85, size: 36, shape: 'fish', c1: '#4a3a4a', c2: '#ff5a5a', glow: '#ff7a7a', weight: 7, speed: 55, desc: 'Teeth so big it cannot close its mouth.' },
  { id: 'glowangler', name: 'Glow Angler', zone: 2, minM: 270, maxM: 500, value: 120, size: 42, shape: 'angler', c1: '#3a3048', c2: '#7a6a8a', glow: '#7affd8', weight: 5, speed: 40, desc: 'Waves a glowing lure. Do not follow the light!' },
  { id: 'viperfin', name: 'Viperfin', zone: 2, minM: 280, maxM: 500, value: 140, size: 56, shape: 'long', c1: '#2a3a5a', c2: '#8ab8ff', glow: '#5ab8ff', weight: 4, speed: 85, desc: 'Sneaks around in the dark with blue lights.' },
  { id: 'vampsquid', name: 'Vampire Squid', zone: 2, minM: 320, maxM: 520, value: 180, size: 46, shape: 'squid', c1: '#8a1a3a', c2: '#ff5a7a', glow: '#ff5a9a', weight: 3, speed: 45, desc: 'Wears a spooky cape. Actually very shy.' },
  { id: 'midjelly', name: 'Phantom Jelly', zone: 2, minM: 250, maxM: 550, value: 0, size: 44, shape: 'jelly', c1: '#4affd0', c2: '#c0fff0', glow: '#4affd0', weight: 5, speed: 20, hazard: true, desc: 'A ghostly jelly. Its zap is extra strong.' },

  // ---- The Abyss ----
  { id: 'gulper', name: 'Gulper Eel', zone: 3, minM: 500, maxM: 780, value: 220, size: 90, shape: 'eel', c1: '#1a1a2a', c2: '#ff4ad8', glow: '#ff4ad8', weight: 6, speed: 55, desc: 'Mostly mouth. Can swallow fish bigger than itself.' },
  { id: 'bonecrab', name: 'Bone Crab', zone: 3, minM: 520, maxM: 800, value: 260, size: 40, shape: 'crab', c1: '#e8e0d0', c2: '#a89880', weight: 4, speed: 25, desc: 'Lives on old whale bones. Clicks a lot.' },
  { id: 'abyssangler', name: 'Abyss Angler', zone: 3, minM: 540, maxM: 800, value: 320, size: 56, shape: 'angler', c1: '#1a1424', c2: '#5a4a6a', glow: '#ffea4a', weight: 4, speed: 35, desc: 'Its lure shines like a little sun.' },
  { id: 'starray', name: 'Starfield Ray', zone: 3, minM: 560, maxM: 800, value: 380, size: 90, shape: 'ray', c1: '#10122a', c2: '#3a3a7a', glow: '#c8d8ff', weight: 3, speed: 40, desc: 'Covered in glowing dots like the night sky.' },
  { id: 'abyssjelly', name: 'Void Jelly', zone: 3, minM: 500, maxM: 850, value: 0, size: 52, shape: 'jelly', c1: '#ff5a3a', c2: '#ffc8a0', glow: '#ff7a4a', weight: 5, speed: 22, hazard: true, desc: 'A huge jelly that glows like lava.' },

  // ---- Leviathan Trench ----
  { id: 'emberfin', name: 'Ember Fin', zone: 4, minM: 800, maxM: 990, value: 480, size: 44, shape: 'fish', c1: '#3a0a10', c2: '#ff6a2a', glow: '#ff8a3a', weight: 6, speed: 70, desc: 'Lives near the hot vents. Warm to the touch.' },
  { id: 'crystalsquid', name: 'Crystal Squid', zone: 4, minM: 820, maxM: 990, value: 650, size: 50, shape: 'squid', c1: '#5affff', c2: '#ffffff', glow: '#8affff', weight: 4, speed: 55, desc: 'Made of something like living glass.' },
  { id: 'trenchdragon', name: 'Trench Dragon', zone: 4, minM: 850, maxM: 990, value: 900, size: 100, shape: 'eel', c1: '#2a0a3a', c2: '#c84aff', glow: '#d87aff', weight: 3, speed: 70, desc: 'A tiny cousin of the Leviathan. Still huge.' },
  { id: 'trenchjelly', name: 'Crown Jelly', zone: 4, minM: 800, maxM: 990, value: 0, size: 60, shape: 'jelly', c1: '#ffd84a', c2: '#fff4c0', glow: '#ffe04a', weight: 5, speed: 24, hazard: true, desc: 'The king of all jellies. Its zap stings!' },

  // ---- Giants (sea monsters you can fight) ----
  { id: 'hammertitan', name: 'Hammer Titan', zone: 0, minM: 60, maxM: 240, value: 600, size: 170, shape: 'shark', c1: '#7a8a9a', c2: '#d8e0e8', weight: 1, speed: 60, giant: 2, desc: 'A giant hammerhead shark the size of a bus.' },
  { id: 'megajaw', name: 'Megajaw', zone: 1, minM: 180, maxM: 450, value: 1800, size: 230, shape: 'shark', c1: '#4a5a6a', c2: '#c8d0d8', weight: 1, speed: 70, giant: 3, desc: 'An ancient shark with teeth like swords.' },
  { id: 'colossquid', name: 'Colossal Squid', zone: 2, minM: 350, maxM: 700, value: 4500, size: 220, shape: 'squid', c1: '#c83a3a', c2: '#ff9a7a', glow: '#ff6a5a', weight: 1, speed: 45, giant: 4, desc: 'Eyes as big as dinner plates. Arms as long as a street.' },
  { id: 'kraken', name: 'Abyss Kraken', zone: 3, minM: 580, maxM: 900, value: 10000, size: 260, shape: 'squid', c1: '#3a1a5a', c2: '#a86aff', glow: '#c08aff', weight: 1, speed: 40, giant: 5, desc: 'Sailors tell stories about it. Now you can too.' },
  { id: 'leviathan', name: 'The Leviathan', zone: 4, minM: 960, maxM: 990, value: 30000, size: 420, shape: 'leviathan', c1: '#1a0a2a', c2: '#ff3a8a', glow: '#ff5aa8', weight: 0, speed: 50, giant: 6, desc: 'The king of the deep. Catch it to win the game!' },
];

export const SPECIES_BY_ID: Record<string, Species> = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

// ---- Upgrades ----
export type UpgradeId = 'line' | 'hooks' | 'lamp' | 'strength' | 'boat';
export interface Upgrade {
  id: UpgradeId;
  name: string;
  icon: string;
  costs: number[]; // cost to reach each level; costs[0] = 0 is the starting level
  values: number[];
  label: (v: number) => string;
  desc: string;
}

export const UPGRADES: Upgrade[] = [
  { id: 'line', name: 'Fishing Line', icon: '🧵', costs: [0, 50, 160, 420, 1000, 2400, 5200, 10500], values: [60, 120, 200, 320, 480, 650, 850, 1000], label: (v) => `${v} m deep`, desc: 'How deep your hook can go.' },
  { id: 'hooks', name: 'Hooks', icon: '🪝', costs: [0, 70, 260, 800, 2200, 5500], values: [3, 5, 7, 10, 14, 18], label: (v) => `${v} fish per trip`, desc: 'How many fish you can carry up.' },
  { id: 'lamp', name: 'Deep Lamp', icon: '🔦', costs: [0, 140, 480, 1400, 3800, 8000], values: [60, 95, 135, 180, 230, 290], label: (v) => `${Math.round(v / 10)} m of light`, desc: 'Lights up the dark deep sea.' },
  { id: 'strength', name: 'Line Strength', icon: '💪', costs: [0, 350, 1400, 3800, 8500, 17000], values: [1, 2, 3, 4, 5, 6], label: (v) => `Strength ${v}`, desc: 'Fight bigger sea monsters without snapping.' },
  { id: 'boat', name: 'Boat', icon: '⛵', costs: [0, 450, 1900, 6500, 15000], values: [1, 1.25, 1.5, 2, 2.5], label: (v) => `Sells for ×${v}`, desc: 'A fancier boat sells your catch for more.' },
];
export const BOAT_NAMES = ['Rowboat', 'Skiff', 'Fishing Boat', 'Trawler', 'Deep Cruiser'];

export interface SaveData {
  v: 1;
  coins: number;
  lv: Record<UpgradeId, number>;
  log: Record<string, number>; // species id -> how many caught
  seen: Record<string, boolean>;
  bestM: number;
  trips: number;
  won: boolean;
  earned: number;
}

export const newSave = (): SaveData => ({
  v: 1,
  coins: 0,
  lv: { line: 0, hooks: 0, lamp: 0, strength: 0, boat: 0 },
  log: {},
  seen: {},
  bestM: 0,
  trips: 0,
  won: false,
  earned: 0,
});

export const upVal = (s: SaveData, id: UpgradeId) => {
  const u = UPGRADES.find((x) => x.id === id)!;
  return u.values[s.lv[id]];
};

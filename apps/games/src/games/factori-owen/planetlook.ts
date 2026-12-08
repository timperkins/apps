// How each planet looks: ground colours, tree colours and the alien critters that live there.
// Pure data, so the renderer, minimap and combat can all read it.

export interface PlanetInfo {
  name: string;
  /** one line for the space panel */
  blurb: string;
  /** km from Sulvise along the space route */
  km: number;
  /** colours of the planet seen from space: deep, light, glow */
  sky: [string, string, string];
}

export const PLANETS: PlanetInfo[] = [
  { name: 'Sulvise', blurb: 'Your home planet: grass, lakes and alien bugs.', km: 0, sky: ['#2c6bc4', '#5aa0e8', 'rgba(120,180,255,0)'] },
  { name: 'Magmora', blurb: 'The lava planet: carbon and lava make molten Owen and copper in a foundry.', km: 1500, sky: ['#7a1f0c', '#e2622a', 'rgba(255,140,60,0)'] },
  { name: 'Frostholm', blurb: 'The ice planet: melt ice into water, then wash ore in it for plates.', km: 3000, sky: ['#5b8fb8', '#d8f0ff', 'rgba(220,245,255,0)'] },
  { name: 'Jellora', blurb: 'The plant planet: jungle full of jelly trees. Jelly heals you and makes you fast.', km: 4500, sky: ['#1f6b2a', '#7ad64a', 'rgba(150,255,120,0)'] },
  { name: 'Voltaris', blurb: 'The thunder planet: its only ore is debris, and recyclers turn it into everything.', km: 6000, sky: ['#3a2a6b', '#f2c94e', 'rgba(255,220,90,0)'] },
];

/** Ground colours per planet, for Ground.Grass, Dry, Dirt, Sand and Water (lava on Magmora). */
export const GROUND_RGB: [number, number, number][][] = [
  [[86, 122, 66], [118, 128, 74], [122, 100, 70], [196, 178, 128], [48, 92, 140]],
  [[74, 58, 54], [96, 70, 58], [58, 46, 44], [120, 84, 60], [232, 92, 28]],
  [[214, 226, 236], [188, 206, 222], [160, 178, 196], [236, 242, 248], [92, 150, 196]],
  [[54, 132, 58], [92, 150, 52], [96, 84, 50], [170, 170, 96], [52, 110, 92]],
  [[78, 70, 104], [98, 88, 120], [62, 56, 84], [138, 124, 150], [40, 50, 110]],
];

/** Tree (or rock spire, or crystal) colours per planet. */
export const TREE_COLORS: string[][] = [
  ['#2f6b3a', '#3a7d3f', '#2b5e3d', '#4b7f36'],
  ['#3b2a26', '#4a332c', '#2f2220', '#5a3a2c'],
  ['#2f5b4a', '#3e6e5c', '#e8f2fa', '#cfe2ee'],
  ['#d0469a', '#9a4ad6', '#46b8d0', '#e88a2a'],
  ['#c9a43a', '#8a7ae0', '#e8d25a', '#6a5ac0'],
];

/** One alien critter: what it is called on a planet and its colours. */
export interface Critter { name: string; color: string; shell: string; glow: string }

/**
 * Owen's page: the bugs on Sulvise aren't real bugs, they're alien "bugs". Every planet has its own.
 * Rows are planets; columns are the five kinds (small, big, huge, spitter, big spitter).
 */
export const CRITTERS: Critter[][] = [
  [
    { name: 'Skitterling', color: '#9bc24a', shell: '#4f6e22', glow: '#e9ff6b' },
    { name: 'Chomper', color: '#e0943a', shell: '#8a4a18', glow: '#ffe07a' },
    { name: 'Behemoth', color: '#a66ad8', shell: '#55287a', glow: '#ff7ae0' },
    { name: 'Spitter', color: '#5fd0b0', shell: '#2a6e5c', glow: '#b8ff9a' },
    { name: 'Big spitter', color: '#e06a8a', shell: '#7a2a44', glow: '#ffd06b' },
  ],
  [
    { name: 'Ember mite', color: '#ff8a3c', shell: '#5a1a0c', glow: '#ffe14a' },
    { name: 'Magma crawler', color: '#e2482a', shell: '#3a120a', glow: '#ffb23c' },
    { name: 'Lava titan', color: '#c2241a', shell: '#2a0a08', glow: '#ff7a1a' },
    { name: 'Fire spitter', color: '#ffb23c', shell: '#6a2a0c', glow: '#fff07a' },
    { name: 'Big fire spitter', color: '#ff5a2a', shell: '#4a140a', glow: '#ffe14a' },
  ],
  [
    { name: 'Frost tick', color: '#bfe6ff', shell: '#4a7aa0', glow: '#ffffff' },
    { name: 'Ice stalker', color: '#8ac8f0', shell: '#2a5a86', glow: '#d8f6ff' },
    { name: 'Glacier beast', color: '#e8f6ff', shell: '#5a86ac', glow: '#7fe0ff' },
    { name: 'Snow spitter', color: '#d8eef8', shell: '#6a96b8', glow: '#a8f0ff' },
    { name: 'Big snow spitter', color: '#a8d8f8', shell: '#3a6a96', glow: '#ffffff' },
  ],
  [
    { name: 'Thorn bud', color: '#7ad64a', shell: '#2a6a1a', glow: '#ff7ad0' },
    { name: 'Vine snapper', color: '#4ab84a', shell: '#1a5a2a', glow: '#ffe14a' },
    { name: 'Bramble brute', color: '#3a8a2a', shell: '#5a3a1a', glow: '#ff4a8a' },
    { name: 'Seed spitter', color: '#b8e05a', shell: '#4a6a1a', glow: '#ffb0f0' },
    { name: 'Big seed spitter', color: '#d0469a', shell: '#5a1a4a', glow: '#b8ff7a' },
  ],
  [
    { name: 'Spark mite', color: '#f2d24e', shell: '#5a4a1a', glow: '#ffffff' },
    { name: 'Volt runner', color: '#8a7ae0', shell: '#2a225a', glow: '#f2f24e' },
    { name: 'Storm golem', color: '#5a5a8a', shell: '#22223a', glow: '#7ae0ff' },
    { name: 'Zap spitter', color: '#e0e05a', shell: '#4a4a1a', glow: '#bff2ff' },
    { name: 'Big zap spitter', color: '#b07ae0', shell: '#3a1a5a', glow: '#fff07a' },
  ],
];

export const critter = (planet: number, kind: number): Critter => (CRITTERS[planet] ?? CRITTERS[0])[kind] ?? CRITTERS[0][0];

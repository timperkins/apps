// Squeeze Street: everything you can build, hire and upgrade, and where it stands. No DOM and no drawing in here.
// The ground: x goes right, z goes toward the camera. The street is in front (z 7 and up), the grove is on the left,
// the factory is at the back.

export interface Spot { x: number; z: number }

export interface StandDef { id: number; name: string; icon: string; x: number; price: number; color: string; drink: string }
/** The counters. You work one from the pad behind it (`padOf`). */
export const STANDS: StandDef[] = [
  { id: 0, name: 'Lemonade stand', icon: '🍋', x: 0, price: 2, color: '#ffd23f', drink: '#ffe98a' },
  { id: 1, name: 'Pink lemonade stand', icon: '🍓', x: 9, price: 7, color: '#ff7eb6', drink: '#ff9ccb' },
  { id: 2, name: 'Lemon slush cart', icon: '🧊', x: 18, price: 24, color: '#4fc3f7', drink: '#8fe3ff' },
];
export const STAND_Z = 2;
export const PAD_Z = -0.7;
export const PAD_R = 1.15;

export interface MachineDef { id: number; name: string; icon: string; x: number; secs: number }
/** The factory line, left to right: lemons, juice, bottles, crates, truck. */
export const MACHINES: MachineDef[] = [
  { id: 0, name: 'Squeezer', icon: '🍋', x: 5, secs: 0.9 },
  { id: 1, name: 'Bottler', icon: '🍾', x: 11, secs: 0.45 },
  { id: 2, name: 'Packer', icon: '📦', x: 17, secs: 1.8 },
];
export const MACHINE_Z = -17;
export const MACHINE_PAD_Z = -14.3;
export const DOCK: Spot = { x: 21.5, z: -17 };
export const FACTORY = { x0: -1, x1: 23, z0: -21.5, z1: -12.2 };
export const ROCKET: Spot = { x: -9, z: -17 };
export const LAUNCH: Spot = { x: -9, z: -12.6 };

export type BuildId =
  | 'trees2' | 'seller0' | 'trees3' | 'stand1' | 'picker1' | 'seller1' | 'orchard' | 'stand2' | 'seller2' | 'picker2'
  | 'factory' | 'worker0' | 'worker1' | 'worker2' | 'picker3' | 'robot' | 'billboard' | 'pink' | 'truck2' | 'fizz' | 'rocket';

export interface BuildDef extends Spot { id: BuildId; name: string; icon: string; cost: number; needs: BuildId[]; note: string }
/** Pads on the ground: stand on one to pay for it. One shows up when everything it `needs` is there. */
export const BUILDS: BuildDef[] = [
  { id: 'trees2', name: 'More trees', icon: '🌳', cost: 18, x: -11, z: -2.6, needs: [], note: 'Two more lemon trees!' },
  { id: 'seller0', name: 'Hire a seller', icon: '🙋', cost: 45, x: 0, z: -3.8, needs: ['trees2'], note: 'Now Zesty sells for you, so you can do other things!' },
  { id: 'stand1', name: 'Pink stand', icon: '🍓', cost: 110, x: 9, z: 1.2, needs: ['seller0'], note: 'Pink lemonade costs more!' },
  { id: 'picker1', name: 'Hire a picker', icon: '🧺', cost: 190, x: -3.6, z: -4.6, needs: ['seller0'], note: 'Now somebody picks lemons and carries them for you!' },
  { id: 'trees3', name: 'More trees', icon: '🌳', cost: 240, x: -8, z: -6.2, needs: ['picker1'], note: 'Two more lemon trees!' },
  { id: 'seller1', name: 'Hire a seller', icon: '🙋', cost: 380, x: 9, z: -3.8, needs: ['stand1', 'picker1'], note: 'The pink stand runs by itself!' },
  { id: 'stand2', name: 'Slush cart', icon: '🧊', cost: 900, x: 18, z: 1.2, needs: ['seller1'], note: 'Ice-cold lemon slush, the fanciest cup on the street!' },
  { id: 'orchard', name: 'Orchard', icon: '🌳', cost: 1200, x: -14.4, z: -4.6, needs: ['trees3', 'stand2'], note: 'Four more trees!' },
  { id: 'picker2', name: 'Hire a picker', icon: '🧺', cost: 1600, x: -3.6, z: -7.4, needs: ['stand2'], note: 'Twice as many lemons on the way!' },
  { id: 'seller2', name: 'Hire a seller', icon: '🙋', cost: 2400, x: 18, z: -3.8, needs: ['stand2'], note: 'All three stands run by themselves!' },
  { id: 'factory', name: 'FACTORY', icon: '🏭', cost: 7500, x: 11, z: -11, needs: ['seller2', 'orchard'], note: 'Your own lemonade factory! Run each machine from its circle.' },
  { id: 'worker0', name: 'Squeezer worker', icon: '👷', cost: 9000, x: 5, z: -10.9, needs: ['factory'], note: 'The Squeezer runs by itself!' },
  { id: 'worker1', name: 'Bottler worker', icon: '👷', cost: 13000, x: 11, z: -10.9, needs: ['factory'], note: 'The Bottler runs by itself!' },
  { id: 'worker2', name: 'Packer worker', icon: '👷', cost: 18000, x: 17, z: -10.9, needs: ['factory'], note: 'The Packer runs by itself!' },
  { id: 'picker3', name: 'Lemon drone', icon: '🚁', cost: 22000, x: -3.6, z: -10.2, needs: ['worker0'], note: 'A flying picker! It carries a whole lot.' },
  { id: 'robot', name: 'Money robot', icon: '🤖', cost: 30000, x: 4.5, z: -5, needs: ['worker0'], note: 'It picks up all the money for you!' },
  { id: 'pink', name: 'Pink tank', icon: '🍓', cost: 60000, x: 8, z: -7.6, needs: ['worker0', 'worker1', 'worker2'], note: 'Pink bottles! Every crate is worth twice as much.' },
  { id: 'billboard', name: 'Big billboard', icon: '📣', cost: 75000, x: 13.5, z: -4.6, needs: ['robot'], note: 'Everybody sees it! The stands sell for five times as much.' },
  { id: 'truck2', name: 'Giant truck', icon: '🚛', cost: 120000, x: 20.5, z: -7.6, needs: ['pink'], note: 'It takes three times as many crates!' },
  { id: 'fizz', name: 'Fizz tank', icon: '🫧', cost: 200000, x: 14.2, z: -8.4, needs: ['pink'], note: 'Fizzy lemonade! Every crate is worth twice as much again.' },
  { id: 'rocket', name: 'Lemon rocket', icon: '🚀', cost: 500000, x: -9, z: -12.6, needs: ['fizz', 'truck2'], note: 'Lemonade for the moon! Stand on the LAUNCH circle.' },
];
export const BUILD = Object.fromEntries(BUILDS.map((b) => [b.id, b])) as Record<BuildId, BuildDef>;

export interface TreeDef extends Spot { needs?: BuildId }
export const TREES: TreeDef[] = [
  { x: -5.6, z: -1.4 }, { x: -8.4, z: 1.4 },
  { x: -9.4, z: -4, needs: 'trees2' }, { x: -12.6, z: -0.9, needs: 'trees2' },
  { x: -6.6, z: -7.8, needs: 'trees3' }, { x: -10, z: -7.6, needs: 'trees3' },
  { x: -16.2, z: 1.6, needs: 'orchard' }, { x: -16.8, z: -3, needs: 'orchard' }, { x: -13.4, z: -7.2, needs: 'orchard' }, { x: -17, z: -7.6, needs: 'orchard' },
];
export const TREE_MAX = 5;

export type UpId = 'recipe' | 'shoes' | 'bag' | 'hands' | 'sign' | 'crew' | 'gears';
export interface UpDef { id: UpId; name: string; icon: string; note: string; base: number; grow: number; max: number; needs?: BuildId }
export const UPS: UpDef[] = [
  { id: 'recipe', name: 'Tastier recipe', icon: '🍯', note: 'Everything sells for 20% more', base: 60, grow: 2.6, max: 15 },
  { id: 'shoes', name: 'Fast shoes', icon: '👟', note: 'You walk faster', base: 35, grow: 2.8, max: 7 },
  { id: 'bag', name: 'Bigger basket', icon: '🧺', note: 'Carry 4 more lemons', base: 40, grow: 2.7, max: 9 },
  { id: 'hands', name: 'Quick hands', icon: '👐', note: 'You work 20% faster', base: 50, grow: 2.7, max: 9 },
  { id: 'sign', name: 'Street signs', icon: '🪧', note: 'More customers come', base: 90, grow: 2.9, max: 8, needs: 'seller0' },
  { id: 'crew', name: 'Happy crew', icon: '🎶', note: 'Helpers work and walk 15% faster', base: 150, grow: 2.7, max: 10, needs: 'seller0' },
  { id: 'gears', name: 'Oiled gears', icon: '⚙️', note: 'Factory machines run 20% faster', base: 6000, grow: 2.4, max: 8, needs: 'factory' },
];
export const UP = Object.fromEntries(UPS.map((u) => [u.id, u])) as Record<UpId, UpDef>;

export interface Town { name: string; icon: string; grass: string; grass2: string; path: string; road: string; leaf: string; sky: string; roof: string[] }
/** Launch the rocket and you can start over in the next town, where everything pays more. After the last one they go around again. */
export const TOWNS: Town[] = [
  { name: 'Sunny Street', icon: '☀️', grass: '#84c95a', grass2: '#76ba4e', path: '#f0dcae', road: '#6d7480', leaf: '#4caf50', sky: '#a8e2ff', roof: ['#e0644a', '#4f8fd8', '#8a68c8', '#f0a43a'] },
  { name: 'Sandy Shore', icon: '🏖️', grass: '#ecd28c', grass2: '#e0c47a', path: '#fbeccb', road: '#a08d78', leaf: '#35b07a', sky: '#8fe6f2', roof: ['#2fbfb0', '#ff8a65', '#4fc3f7', '#ffd23f'] },
  { name: 'Snowflake Lane', icon: '❄️', grass: '#d9e6f2', grass2: '#c8d9ea', path: '#b4c4d6', road: '#66738a', leaf: '#3a8f78', sky: '#cfe6fa', roof: ['#c8434a', '#3c6fa8', '#5a8f5a', '#7a5a9a'] },
  { name: 'Moon Base', icon: '🌙', grass: '#a9a6c0', grass2: '#9a96b4', path: '#cfcbe4', road: '#4a4768', leaf: '#7ae0b8', sky: '#2a2550', roof: ['#ff7eb6', '#7ae0ff', '#ffd23f', '#b388ff'] },
];

/** The names of the people you hire. */
export const CREW: Partial<Record<BuildId, string>> = {
  seller0: 'Zesty', seller1: 'Rosie', seller2: 'Frosty', picker1: 'Pip', picker2: 'Peel', picker3: 'Buzz', worker0: 'Crank', worker1: 'Pop', worker2: 'Boxer', robot: 'Penny',
};

export const fmt = (n: number) => {
  if (n < 1000) return `${Math.floor(n)}`;
  for (const [v, s] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const) if (n >= v) { const k = n / v; return (k >= 100 ? Math.floor(k) : (Math.floor(k * 10) / 10)).toString() + s; }
  return `${Math.floor(n)}`;
};

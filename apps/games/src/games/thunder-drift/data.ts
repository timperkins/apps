// Thunder Drift: cars, tracks and rivals. All numbers live here so the feel is easy to tune.

export interface CarDef {
  id: string;
  name: string;
  blurb: string;
  top: number; // top speed, m/s
  accel: number; // m/s² from a standstill
  turn: number; // steering, rad/s
  grip: number; // how fast sideways sliding stops
  mass: number; // bumps: heavier cars push lighter ones
  // shape
  len: number;
  wid: number;
  hgt: number;
  cabin: number; // cabin length as a share of the body
  cabinBack: number; // where the cabin sits (0 front … 1 back)
  spoiler: boolean;
  fins: boolean;
}

export const CARS: CarDef[] = [
  { id: 'bolt', name: 'Bolt', blurb: 'All-rounder. Good at everything.', top: 62, accel: 27, turn: 2.35, grip: 9, mass: 1, len: 4.2, wid: 2, hgt: 0.62, cabin: 0.42, cabinBack: 0.55, spoiler: true, fins: false },
  { id: 'viper', name: 'Viper', blurb: 'Fastest top speed. Slides a lot.', top: 68, accel: 23, turn: 2.15, grip: 7.5, mass: 0.95, len: 4.6, wid: 1.95, hgt: 0.5, cabin: 0.32, cabinBack: 0.6, spoiler: true, fins: true },
  { id: 'gecko', name: 'Gecko', blurb: 'Sticks to the road. Turns super sharp.', top: 59, accel: 29, turn: 2.7, grip: 11.5, mass: 0.85, len: 3.8, wid: 1.9, hgt: 0.7, cabin: 0.5, cabinBack: 0.5, spoiler: false, fins: false },
  { id: 'rhino', name: 'Rhino', blurb: 'Big and heavy. Bash others out of the way!', top: 61, accel: 31, turn: 2.1, grip: 9.5, mass: 1.7, len: 4.5, wid: 2.25, hgt: 0.85, cabin: 0.55, cabinBack: 0.62, spoiler: false, fins: true },
];

export const PAINTS = ['#ffd23f', '#ff4d5a', '#3fa7ff', '#4fe08a', '#b56bff', '#ff8a2a', '#f5f5f5', '#262a33'];

export type Theme = 'meadow' | 'desert' | 'neon' | 'snow';

export interface TrackDef {
  id: string;
  name: string;
  blurb: string;
  theme: Theme;
  width: number;
  /** Control points [x, z, height] in metres, driven in order and joined into a loop. */
  pts: [number, number, number][];
  /** Jump ramps: [distance along the track in m, ramp length, ramp height]. */
  ramps: [number, number, number][];
  /** Boost pads: distance along the track and side (-1 left, 0 middle, 1 right). */
  pads: [number, number][];
  /** Coin rows: distance along the track and side. */
  coins: [number, number][];
  grip: number; // 1 = normal, lower is icy
}

export const TRACKS: TrackDef[] = [
  {
    id: 'sunny',
    name: 'Sunny Speedway',
    blurb: 'Green hills, big sweeping turns. A good first race.',
    theme: 'meadow',
    width: 17,
    pts: [
      [0, 0, 0], [180, 0, 0], [290, 30, 0], [340, 130, 3], [300, 230, 6], [190, 260, 8], [110, 215, 6],
      [30, 240, 4], [-70, 270, 8], [-170, 230, 6], [-215, 130, 2], [-175, 40, 0], [-90, 0, 0],
    ],
    ramps: [[1090, 28, 3]],
    pads: [[120, 0], [480, -1], [1050, 0], [1450, 1], [1780, 0]],
    coins: [[60, 0], [380, 1], [650, -1], [900, 0], [1250, -1], [1600, 1], [1820, 0]],
    grip: 1,
  },
  {
    id: 'canyon',
    name: 'Canyon Blaze',
    blurb: 'Sunset desert with a HUGE jump. Watch the tight bends!',
    theme: 'desert',
    width: 16,
    pts: [
      [0, 0, 0], [260, 0, 0], [370, 60, 0], [390, 180, 4], [310, 260, 9], [210, 225, 9], [150, 300, 6],
      [40, 340, 2], [-80, 300, 0], [-125, 190, 0], [-75, 120, 4], [-160, 55, 2], [-120, -15, 0],
    ],
    ramps: [[130, 34, 5], [1100, 30, 4]],
    pads: [[80, 0], [600, 1], [1060, 0], [1400, -1], [2000, 1]],
    coins: [[250, 0], [480, -1], [760, 1], [1200, 0], [1450, 1], [1700, -1], [1960, 0]],
    grip: 1,
  },
  {
    id: 'neon',
    name: 'Neon Night City',
    blurb: 'Glowing streets after dark. Drift every corner!',
    theme: 'neon',
    width: 16,
    pts: [
      [0, 0, 0], [220, 0, 0], [300, 30, 0], [320, 120, 0], [300, 210, 0], [220, 250, 0], [140, 220, 0],
      [100, 150, 0], [20, 130, 0], [-60, 160, 0], [-110, 240, 0], [-200, 250, 0], [-260, 180, 0],
      [-250, 70, 0], [-160, 10, 0],
    ],
    ramps: [[1880, 28, 3.5]],
    pads: [[100, 0], [500, 0], [1100, 1], [1600, -1], [1840, 0]],
    coins: [[250, 0], [700, 1], [1000, -1], [1300, 0], [1550, 1], [1950, 0]],
    grip: 1,
  },
  {
    id: 'frost',
    name: 'Frostbite Peaks',
    blurb: 'Slippery ice, a mountain climb and a scary drop.',
    theme: 'snow',
    width: 17,
    pts: [
      [0, 0, 0], [200, 0, 2], [310, 50, 8], [340, 160, 16], [270, 250, 22], [160, 250, 24], [90, 300, 22],
      [-20, 330, 16], [-130, 290, 10], [-170, 190, 6], [-120, 110, 4], [-180, 40, 2], [-110, -20, 0],
    ],
    ramps: [[1000, 30, 4.5]],
    pads: [[80, 0], [300, 1], [950, 0], [1200, -1], [1850, 0]],
    coins: [[200, 0], [450, -1], [650, 1], [1100, 0], [1300, -1], [1700, 1], [1900, 0]],
    grip: 0.72,
  },
  {
    id: 'lakeloop',
    name: 'Lazy Lake Loop',
    blurb: 'Short and very fast. Hardly a brake in sight!',
    theme: 'meadow',
    width: 19,
    pts: [
      [0, 0, 0], [160, -10, 0], [270, 40, 2], [310, 140, 4], [260, 235, 5], [150, 270, 4], [20, 262, 2],
      [-90, 225, 0], [-140, 130, 0], [-100, 35, 0],
    ],
    ramps: [[700, 26, 3]],
    pads: [[60, 0], [420, 1], [660, 0], [1000, -1], [1240, 0]],
    coins: [[200, 0], [540, -1], [820, 0], [950, 1], [1150, 0]],
    grip: 1,
  },
  {
    id: 'mesa',
    name: 'Double Dune Dash',
    blurb: 'Two big jumps and a snaky middle bit.',
    theme: 'desert',
    width: 17,
    pts: [
      [0, 0, 0], [240, 0, 0], [350, 50, 2], [360, 160, 4], [260, 210, 6], [270, 310, 8], [170, 370, 8],
      [50, 330, 6], [-40, 380, 4], [-150, 340, 2], [-180, 230, 0], [-110, 150, 0], [-190, 70, 0], [-120, -5, 0],
    ],
    ramps: [[150, 32, 4.5], [1400, 28, 3]],
    pads: [[100, 0], [560, -1], [900, 1], [1350, 0], [1900, 0]],
    coins: [[280, 0], [480, 1], [760, -1], [1050, 0], [1520, 1], [1700, -1], [2050, 0]],
    grip: 1,
  },
  {
    id: 'rink',
    name: 'Midnight Ice Rink',
    blurb: 'Neon lights on slippery ice. Drift like never before!',
    theme: 'neon',
    width: 20,
    pts: [
      [0, 0, 0], [200, 0, 0], [310, 60, 0], [300, 180, 0], [190, 230, 0], [170, 330, 0], [60, 390, 0],
      [-60, 350, 0], [-90, 240, 0], [-200, 190, 0], [-220, 70, 0], [-120, 0, 0],
    ],
    ramps: [[1080, 26, 3]],
    pads: [[90, 0], [520, 1], [1040, 0], [1500, -1], [1800, 0]],
    coins: [[240, 0], [450, -1], [700, 1], [950, 0], [1300, 1], [1600, 0], [1880, -1]],
    grip: 0.7,
  },
];

export const RIVALS = [
  { name: 'Turbo Tina', color: '#ff4fa3' },
  { name: 'Rocket Rex', color: '#ff6a2a' },
  { name: 'Zippy Zoe', color: '#2fd4ff' },
  { name: 'Captain Skid', color: '#8cff4f' },
  { name: 'Nitro Nate', color: '#b46bff' },
];

export const DIFFICULTY = [
  { id: 'easy', name: 'Chill', speed: 0.86, corner: 0.82, nitro: false },
  { id: 'normal', name: 'Fast', speed: 0.95, corner: 0.93, nitro: false },
  { id: 'hard', name: 'THUNDER', speed: 1.01, corner: 1.02, nitro: true },
];

export const LAPS = 3;
export const GRAVITY = 26;
/** Drift charge (seconds of drifting) needed for each mini-turbo level. */
export const DRIFT_LEVELS = [0.8, 1.7, 2.8];
export const DRIFT_BOOST = [0, 0.7, 1.15, 1.7];
export const DRIFT_COLORS = ['#ffffff', '#4cc9ff', '#ff9a2a', '#d06bff'];

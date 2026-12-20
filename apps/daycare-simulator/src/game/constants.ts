// World is a fixed 760 x 470 canvas: the daycare room, the sidewalk where parents line up,
// and the rival daycare on the right.
export const W = 760;
export const H = 470;

export const ROOM = { x0: 16, y0: 16, x1: 624, y1: 396 };
export const WALK = { x0: 28, y0: 30, x1: 612, y1: 386 };
export const FLOOR = { x0: 70, y0: 110, x1: 490, y1: 340 };

export const PHONE = { x: 60, y: 46 };
export const BOTTLE = { x: 165, y: 46 };
export const TABLES = [
  { x: 285, y: 46 },
  { x: 360, y: 46 },
];
export const BIN = { x: 455, y: 46 };
export const CRATE = { x: 560, y: 60 };
export const DESK = { x: 110, y: 372 };
export const DOOR = { x: 46, y: 396 };
export const CRIBS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({
  x: i % 2 === 0 ? 538 : 592,
  y: 128 + Math.floor(i / 2) * 54,
}));
export const LINE_Y = 436;
export const lineX = (slot: number) => 110 + slot * 46;

export const REACH = 42;
export const PLAYER_R = 13;
export const SPEED = 150;

export const DAYS = 7;
export const DAY_LENGTH = 200;
export const OVERTIME = 45;
export const INTRO_TIME = 6;
export const HEIST_TIME = 30;
export const PICKUP_START = 0.66;

export const MAX_MESSES = 40;
export const MAX_TOYS = 26;

// Seconds to finish each hold-to-do chore, before items.
export const T_PHONE = 2.2;
export const T_CHANGE = 3.2;
export const T_FEED = 2.6;
export const T_MOP = 1.6;
export const T_CRATE = 3;
export const MINI_TIMEOUT = 25;

// Seconds an active need can wait before it counts as neglect.
export const GRACE = 8;

export const COLORS = ['#ff5d73', '#3fa7ff', '#ffc53d', '#53d769', '#b07cff', '#ff8a3d'];
export const BABY_LOOKS = ['👶', '👶🏻', '👶🏼', '👶🏽', '👶🏾', '👶🏿'];
export const TOYS = ['🧸', '🪀', '🚂', '🧩', '🦆', '🎾', '🪁', '🧱', '🦖', '🥁'];

export function babyCount(players: number): number {
  return [3, 5, 6, 8, 9, 10][Math.max(0, Math.min(5, players - 1))];
}

export function clock(t: number, dayLength: number): string {
  const minutes = 7 * 60 + Math.floor((t / dayLength) * 11 * 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m - (m % 5)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

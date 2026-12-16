// Zombie Invasion's map, from Tim's message: "you are on a platform with, in the top left corner, a part that goes
// slightly downwards with a ramp, and then a ramp going upwards even higher than the main floor, going up to a
// taller platform." No DOM here, so the host's sim and the drawing both use it.
//
// Units are meters. North (the top of the map) is -z, west (left) is -x, so the top left corner is (-x, -z).

export const HALF = 30;
/** The main floor. */
export const FLOOR_Y = 0;
/** The dirt the zombies walk in on, around the platform. */
export const GROUND_Y = -5;

export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** Top left: the lowered part. */
export const PIT: Rect & { y: number } = { x0: -HALF, x1: -10, z0: -HALF, z1: -12, y: -1.6 };
/** From the main floor down into the lowered part (going north). */
export const DOWN_RAMP: Rect = { x0: -24, x1: -16, z0: -12, z1: -4 };
/** The tall platform in the very corner. */
export const HIGH: Rect & { y: number } = { x0: -HALF, x1: -21, z0: -HALF, z1: -20, y: 4 };
/** From the lowered part up to the tall platform (going west). */
export const UP_RAMP: Rect = { x0: -21, x1: -11, z0: -28, z1: -22 };

/** Where the zombies come up onto the platform: ramps from the ground on the south, east and north sides. */
export const GATES = [
  { name: 'south', x: 0, z: HALF, dx: 0, dz: 1, w: 8 },
  { name: 'east', x: HALF, z: 6, dx: 1, dz: 0, w: 8 },
  { name: 'north', x: 12, z: -HALF, dx: 0, dz: -1, w: 8 },
] as const;
export const GATE_LEN = 12;

const inR = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));

/** The floor's height at (x, z), or null off the edge (you fall to the ground). */
export function floorAt(x: number, z: number): number {
  if (inR(HIGH, x, z)) return HIGH.y;
  if (inR(UP_RAMP, x, z)) return lerp(PIT.y, HIGH.y, (UP_RAMP.x1 - x) / (UP_RAMP.x1 - UP_RAMP.x0));
  if (inR(PIT, x, z)) return PIT.y;
  if (inR(DOWN_RAMP, x, z)) return lerp(FLOOR_Y, PIT.y, (DOWN_RAMP.z1 - z) / (DOWN_RAMP.z1 - DOWN_RAMP.z0));
  if (Math.abs(x) <= HALF && Math.abs(z) <= HALF) return FLOOR_Y;
  for (const g of GATES) {
    // along the gate's direction, 0 at the platform's edge, GATE_LEN at the ground
    const along = g.dx ? (x - g.x) * g.dx : (z - g.z) * g.dz;
    const across = g.dx ? z - g.z : x - g.x;
    if (along >= 0 && along <= GATE_LEN && Math.abs(across) <= g.w / 2) return lerp(FLOOR_Y, GROUND_Y, along / GATE_LEN);
  }
  return GROUND_Y;
}

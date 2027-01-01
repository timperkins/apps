// Things that appear in town because of a choice, and the room they take (render.ts draws them).
import type { Box } from './world';
const at = (x: number, z: number, w: number, d = w): Box => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
export const EXTRA_BOXES: Record<string, Box> = {
  sapling: at(-38.5, -8.5, 0.7), treehouse: at(-39.5, -13.5, 1), trampoline: at(-39, -3.8, 0.1), lemonade: at(-14.8, 3.8, 2.2, 1.2), wooddino: at(-31, -5.6, 0.8, 0.8),
  sandcastle: at(-73.6, 1.8, 2.6), cowstatue: at(-6.6, 6.4, 2.2, 1.6), pumpkin: at(38, -36.6, 3.4), dino: at(47.6, 29, 0.9, 0.9), lighthouse: at(-77.6, 32, 3.4),
  hallslide: at(8.6, -13, 2, 3), mural: at(-31, 23, 0.1), secondtree: at(-41, -5.6, 0.3),
};

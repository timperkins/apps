// The jumper: you, from My Character, drawn on a canvas in parts (Tim's page: "it should all be made in parts: head,
// hair, body and legs"). The legs squash when you land, the arms go up while you fly, and the cape flaps.
import { lookOf, drawBlocky, type Walk } from '../../hub/blocky';
import { DEFAULT_CHARACTER, getCharacter, type Character } from '../../hub/character';

const SAVE_KEY = 'character-v1';

/** Used until you make your own in My Character. */
export const JUMPER_DEFAULT: Character = DEFAULT_CHARACTER;

export function hasOwnCharacter() {
  try { return localStorage.getItem(SAVE_KEY) !== null; } catch { return false; }
}

export const myJumper = getCharacter;

export interface Pose {
  /** 0 standing, 1 fully squashed (just landed). */
  squash?: number;
  /** 0 arms down, 1 arms straight up. */
  arms?: number;
  /** 1 faces right, -1 faces left. */
  facing?: number;
  /** Seconds, for the cape. */
  t?: number;
  /** Walking (from gait() in hub/blocky). */
  walk?: Walk;
  /** Seen from behind. */
  back?: boolean;
  /** Knocked out: X eyes. */
  ko?: boolean;
}

/** Draws the jumper with its feet at (0, 0). `size` is how tall it is on screen, feet to the top of the head. */
export function drawJumper(ctx: CanvasRenderingContext2D, c: Character, size: number, pose: Pose = {}) {
  drawBlocky(ctx, 0, 0, size, lookOf(c), {
    look: (pose.facing ?? 1) < 0 ? -0.45 : 0.45, arms: pose.arms, squash: pose.squash, ko: pose.ko, walk: pose.walk, back: pose.back, noShadow: true,
    wind: Math.sin((pose.t ?? 0) * 9) * 0.4 - (pose.facing ?? 1) * 0.5,
  });
}

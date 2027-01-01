// Aim assist. A game that has aiming tells the hub where its targets are on the screen with aimAt(); the hub does the
// rest (see input.ts): it bends the pointer toward the closest one, or turns the view a little when the mouse is locked.
export interface AimPoint { x: number; y: number }

let source: (() => AimPoint[]) | null = null;

/** Targets in page pixels (clientX/clientY), only the ones worth hitting. Returns a function that stops it. */
export function aimAt(f: () => AimPoint[]) {
  source = f;
  return () => { if (source === f) source = null; };
}
export const hasAim = () => !!source;
export const clearAim = () => { source = null; };

export function closest(x: number, y: number, within: number): AimPoint | null {
  if (!source) return null;
  let best: AimPoint | null = null, bd = within;
  for (const p of source()) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

interface Vec3 { x: number; y: number; z: number }
interface Cam { matrixWorldInverse: { elements: ArrayLike<number> }; projectionMatrix: { elements: ArrayLike<number> } }
/** Where a spot in a 3D (three.js) game is on the screen, or null when it's behind you. */
export function onScreen(p: Vec3, cam: Cam, canvas: Element): AimPoint | null {
  const v = cam.matrixWorldInverse.elements, m = cam.projectionMatrix.elements;
  const x = v[0] * p.x + v[4] * p.y + v[8] * p.z + v[12], y = v[1] * p.x + v[5] * p.y + v[9] * p.z + v[13], z = v[2] * p.x + v[6] * p.y + v[10] * p.z + v[14];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w <= 0) return null;
  const r = canvas.getBoundingClientRect();
  return {
    x: r.left + (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2) * r.width,
    y: r.top + ((1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2) * r.height,
  };
}

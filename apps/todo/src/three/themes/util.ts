import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** A rounded box with its top-left-front corner at the origin (extends +x, -y, -z). */
export function roundedBox(w: number, h: number, d: number, r: number, material: THREE.Material, segments = 4): THREE.Mesh {
  const radius = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  const geometry = new RoundedBoxGeometry(w, h, d, segments, Math.max(0.01, radius));
  geometry.translate(w / 2, -h / 2, -d / 2);
  return new THREE.Mesh(geometry, material);
}

/** A flat rounded rectangle shape, origin top-left, facing +z. */
export function roundedPlane(w: number, h: number, r: number, material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  const rr = Math.min(r, w / 2, h / 2);
  shape.moveTo(rr, 0);
  shape.lineTo(w - rr, 0);
  shape.quadraticCurveTo(w, 0, w, -rr);
  shape.lineTo(w, -h + rr);
  shape.quadraticCurveTo(w, -h, w - rr, -h);
  shape.lineTo(rr, -h);
  shape.quadraticCurveTo(0, -h, 0, -h + rr);
  shape.lineTo(0, -rr);
  shape.quadraticCurveTo(0, 0, rr, 0);
  return new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), material);
}

export function shade(color: string, amount: number): string {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

/** A vertical gradient texture for scene backgrounds. */
export function gradientTexture(stops: [number, string][]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A small seeded random generator, so decorations are the same on every load. */
export function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

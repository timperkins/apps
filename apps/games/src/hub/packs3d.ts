// The 3D half of a texture pack (packs.ts). three.js builds every material from the same little pieces of shader text
// (ShaderChunk), so adding the pack to those pieces before a game starts paints everything in it: walls, ground,
// characters. The pattern is worked out from each thing's own shape, so it sticks to things that move and needs no images.
import { ShaderChunk } from 'three';

const chunks = ShaderChunk as unknown as Record<string, string>;
const plain = { common: chunks.common, project: chunks.project_vertex, color: chunks.color_fragment };
let used = false;

/** `paint` is GLSL that changes the color `c`: `u` is where we are on the surface (about 1 per meter), `f` fades out far away. */
export function paint3d(paint: string | null) {
  used = false;
  const set = (k: string, value: string) => Object.defineProperty(chunks, k, { value, writable: true, enumerable: true, configurable: true });
  if (!paint) {
    set('common', plain.common); set('project_vertex', plain.project); set('color_fragment', plain.color);
    return;
  }
  set('common', `${plain.common}
varying vec3 vPack;`);
  set('project_vertex', `${plain.project}
{
  mat4 pkM = modelMatrix;
  #ifdef USE_INSTANCING
    pkM = pkM * instanceMatrix;
  #endif
  vPack = transformed * vec3(length(pkM[0].xyz), length(pkM[1].xyz), length(pkM[2].xyz));
}`);
  const color = `${plain.color}
{
  vec3 pkX = dFdx(vPack), pkY = dFdy(vPack), pkN = abs(cross(pkX, pkY));
  float pkW = max(length(pkX), length(pkY));
  if (diffuseColor.a > 0.95 && pkW > 0.0 && pkW < 2.0) {
    vec2 pkU = pkN.y >= pkN.x && pkN.y >= pkN.z ? vPack.xz : pkN.x >= pkN.z ? vPack.zy : vPack.xy;
    // far away the pattern gets four times bigger, then fades out, so it never flickers
    float pkFar = smoothstep(0.03, 0.06, pkW);
    vec3 pkA = diffuseColor.rgb, pkB = pkA;
    { vec3 c = pkA; vec2 u = pkU; float f = 1.0 - pkFar; ${paint} pkA = c; }
    { vec3 c = pkB; vec2 u = pkU * 0.25; float f = 1.0 - smoothstep(0.12, 0.35, pkW); ${paint} pkB = c; }
    diffuseColor.rgb = mix(pkA, pkB, pkFar);
  }
}`;
  // a game that asks for this piece really is 3D, so it doesn't need the flat pattern on top
  Object.defineProperty(chunks, 'color_fragment', { enumerable: true, configurable: true, get: () => { used = true; return color; } });
}
export const used3d = () => used;

// Things on the map that move: blades, creatures, fire, coins, pads, flags, the boulder and its gate.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Fx } from './fx';
import { BOULDER_R, CANNON_TILT, type Ride } from './ride';
import { bar, loft, mat, mesh, plate, type V3 } from './shapes';
import type { Theme } from './themes';
import { hazardAt, ROAD, SEABED, zipAt, type Carry, type Zone, sharkUp, SWING, type Hazard, type Spot } from './track';
import { rockShape, type World } from './world';

const glow = (c: string, k = 2.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

function sawShape(r: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const n = Math.round(r * 20);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 0.72) / n) * Math.PI * 2;
    // teeth lean the way the blade turns
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
    s.lineTo(Math.cos(b) * r, Math.sin(b) * r);
  }
  s.closePath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    s.holes.push(new THREE.Path().absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.09, 0, Math.PI * 2, true));
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -0.03);
}
const steel = () => mat('#c3c8cf', 'metal', { metalness: 1, roughness: 0.42 });
function saw(r: number) {
  const g = new THREE.Group();
  g.add(mesh(sawShape(r), steel()));
  g.add(mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.24, 0.2, 24).rotateX(Math.PI / 2), mat('#c2241a', 'metal', { metalness: 0.4, roughness: 0.6 })));
  return g;
}

/** Big fish and reptiles: a smooth body with a mouth that opens. Nose points to +x, about 4 m long. */
function leaper(kind: Theme['leaper'], lamp: string) {
  const g = new THREE.Group();
  const jaw = new THREE.Group();
  const tail = new THREE.Group();
  const teeth = mat('#f5f1e4', null, { roughness: 0.3 });
  const gum = mat('#8c2430', null, { roughness: 0.4 });
  const eye = mat('#050505', null, { roughness: 0.05, clearcoat: 1 });
  const tooth = (x: number, y: number, z: number, s: number, down: boolean) => new THREE.ConeGeometry(0.045 * s, 0.17 * s, 5).rotateX(down ? Math.PI : 0).translate(x, y, z);
  if (kind === 'croc') {
    const hide = mat('#4f5f2d', 'rock', { roughness: 0.75 }, 3);
    const belly = mat('#b9b27c', 'leather', { roughness: 0.8 }, 2);
    g.add(mesh(loft([[-1.6, 0, 0.24, 0.3], [-0.9, 0.05, 0.42, 0.55], [0, 0.06, 0.42, 0.58], [0.6, 0.06, 0.32, 0.42], [1, 0.13, 0.2, 0.36, 2.6], [1.7, 0.1, 0.1, 0.25, 3], [2.25, 0.12, 0.1, 0.2, 3], [2.42, 0.1, 0.04, 0.1]], 22), hide));
    g.add(mesh(loft([[-1.5, -0.12, 0.16, 0.24], [-0.9, -0.18, 0.28, 0.46], [0, -0.18, 0.28, 0.48], [0.8, -0.1, 0.16, 0.3]]), belly));
    jaw.position.set(0.85, -0.02, 0);
    jaw.add(mesh(loft([[-0.1, -0.08, 0.12, 0.3], [0.5, -0.07, 0.09, 0.25, 3], [1.4, -0.03, 0.05, 0.17, 3], [1.52, -0.02, 0.02, 0.08]]), hide));
    jaw.add(mesh(loft([[0, 0.0, 0.03, 0.24, 3], [0.7, 0.01, 0.02, 0.2, 3], [1.38, 0.02, 0.01, 0.12, 3]]), gum));
    const up: THREE.BufferGeometry[] = [];
    const lo: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) for (const s of [1, -1]) {
      up.push(tooth(1.05 + i * 0.12, -0.05, s * (0.26 - i * 0.008), 0.9 + (i % 3) * 0.3, true));
      lo.push(tooth(0.3 + i * 0.11, 0.06, s * (0.24 - i * 0.008), 0.8 + ((i + 1) % 3) * 0.3, false));
    }
    g.add(mesh(mergeGeometries(up), teeth));
    jaw.add(mesh(mergeGeometries(lo), teeth));
    const bumps: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 13; i++) for (const s of [-0.2, 0, 0.2]) bumps.push(new THREE.ConeGeometry(0.075, 0.16, 5).translate(-1.6 + i * 0.18, 0.42 - Math.abs(s) * 0.4 - Math.max(0, i - 9) * 0.05 - Math.max(0, 3 - i) * 0.05, s));
    g.add(mesh(mergeGeometries(bumps), hide));
    for (const s of [1, -1]) {
      g.add(mesh(new THREE.SphereGeometry(0.11, 14, 10), hide, [0.92, 0.32, 0.2 * s]));
      g.add(mesh(new THREE.SphereGeometry(0.062, 12, 10), mat('#e0b52a', null, { roughness: 0.08, clearcoat: 1, emissive: '#5a4300' }), [0.97, 0.35, 0.26 * s]));
      g.add(mesh(bar([0.35, -0.1, 0.4 * s], [0.6, -0.55, 0.78 * s], 0.13, 0.07), hide), mesh(bar([-0.9, -0.1, 0.38 * s], [-1.1, -0.6, 0.75 * s], 0.15, 0.08), hide));
    }
    tail.add(mesh(loft([[-2.2, 0.05, 0.05, 0.02], [-1.3, 0.02, 0.2, 0.09], [-0.5, 0, 0.25, 0.19], [0.1, 0, 0.24, 0.28]]), hide));
    tail.position.x = -1.6;
  } else if (kind === 'serpent') {
    const hide = mat('#1a1012', 'rock', { roughness: 0.6, emissive: new THREE.Color(lamp), emissiveIntensity: 0.05 }, 3);
    const hot = glow(lamp, 3);
    g.add(mesh(loft([[-2.4, -0.3, 0.3, 0.3], [-1.2, 0.05, 0.42, 0.42], [0, 0.1, 0.4, 0.4], [0.8, 0.12, 0.34, 0.36], [1.2, 0.2, 0.3, 0.42], [1.8, 0.2, 0.16, 0.28], [2.2, 0.12, 0.05, 0.12]], 22), hide));
    jaw.position.set(0.95, 0, 0);
    jaw.add(mesh(loft([[-0.1, -0.06, 0.12, 0.33], [0.5, -0.07, 0.09, 0.26], [1.1, -0.02, 0.03, 0.12]]), hide));
    jaw.add(mesh(loft([[0, 0.02, 0.03, 0.22], [0.5, 0.0, 0.03, 0.18], [0.95, 0.02, 0.01, 0.08]]), hot));
    const spikes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 12; i++) spikes.push(new THREE.ConeGeometry(0.11, 0.55 - Math.abs(i - 7) * 0.03, 6).rotateZ(0.5).translate(-2.1 + i * 0.27, 0.56 - Math.max(0, 3 - i) * 0.1, 0));
    g.add(mesh(mergeGeometries(spikes), hot));
    for (const s of [1, -1]) {
      g.add(mesh(new THREE.SphereGeometry(0.075, 12, 10), hot, [1.45, 0.34, 0.27 * s]));
      g.add(mesh(new THREE.ConeGeometry(0.08, 0.75, 8).rotateZ(1.15).translate(1.0, 0.62, 0.24 * s), teeth));
      for (let i = 0; i < 5; i++) { g.add(mesh(tooth(1.4 + i * 0.16, 0.02, s * (0.24 - i * 0.025), 1.2, true), teeth)); jaw.add(mesh(tooth(0.45 + i * 0.13, 0.08, s * (0.22 - i * 0.03), 1.1, false), teeth)); }
    }
    tail.add(mesh(loft([[-2, -0.4, 0.04, 0.04], [-1, -0.2, 0.18, 0.18], [0.1, 0, 0.29, 0.29]]), hide));
    tail.position.set(-2.4, -0.3, 0);
  } else {
    const orca = kind === 'orca';
    const skin = mat(orca ? '#0d1116' : '#56697a', 'skin', { roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25 });
    const pale = mat(orca ? '#f2f5f7' : '#e3e8ea', 'skin', { roughness: 0.4, clearcoat: 0.5 });
    g.add(mesh(loft([[-2.1, 0.05, 0.1, 0.07], [-1.4, 0.03, 0.3, 0.24], [-0.5, 0.02, 0.56, 0.48], [0.5, 0.04, 0.6, 0.54], [1.3, 0.14, 0.42, 0.44], [1.85, 0.2, 0.22, 0.27], [2.2, 0.2, 0.05, 0.07]], 26), skin));
    g.add(mesh(loft([[-1.6, -0.12, 0.14, 0.13], [-0.5, -0.19, 0.4, 0.4], [0.5, -0.2, 0.42, 0.46], [1.0, -0.14, 0.34, 0.4], [1.3, -0.1, 0.16, 0.3]], 24), pale));
    g.add(mesh(loft([[0.95, -0.02, 0.2, 0.28], [1.5, 0.04, 0.12, 0.27], [1.95, 0.1, 0.03, 0.1]]), gum));
    jaw.position.set(1.02, -0.16, 0);
    jaw.add(mesh(loft([[-0.15, -0.08, 0.2, 0.34], [0.35, -0.08, 0.13, 0.28], [0.78, -0.02, 0.04, 0.12]]), pale));
    for (let i = 0; i < 9; i++) for (const s of [1, -1]) {
      g.add(mesh(tooth(1.12 + i * 0.09, -0.04 + i * 0.016, s * (0.33 - i * i * 0.0034), 1.15, true), teeth));
      if (i < 7) jaw.add(mesh(tooth(0.12 + i * 0.09, 0.08, s * (0.28 - i * i * 0.004), 1.05, false), teeth));
    }
    const fin = orca ? 1.5 : 1.05;
    g.add(mesh(plate([[-0.55, 0.45], [-0.62, 0.55 + fin * 0.75], [-0.42, 0.6 + fin * 0.8], [0.4, 0.55]], 0.03, 0.03, false), skin));
    for (const s of [1, -1]) {
      const f = mesh(plate([[0.5, 0], [-0.25, 1.2], [-0.42, 1.2], [-0.12, 0]], 0.03, 0.025, false), skin, [0.35, -0.2, 0.42 * s]);
      f.rotation.set(1.95 * s, 0, 0);
      g.add(f);
      g.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), eye, [1.5, 0.22, 0.375 * s]));
      if (orca) g.add(mesh(new THREE.SphereGeometry(0.16, 14, 10).scale(1.7, 0.8, 0.4), pale, [1.15, 0.36, 0.38 * s]));
      else for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(0.018, 0.3 - i * 0.02, 0.02), eye, [0.92 - i * 0.1, 0.04, 0.505 * s + i * 0.004 * s]));
    }
    tail.position.x = -2.05;
    const fluke = mesh(plate([[0.1, 0.08], [-0.75, 0.95], [-0.9, 0.9], [-0.42, 0], [-0.75, -0.65], [-0.6, -0.68], [0.1, -0.05]], 0.03, 0.03, false), skin);
    if (orca) fluke.rotation.x = Math.PI / 2;
    tail.add(fluke);
  }
  g.add(jaw, tail);
  return { g, jaw, tail };
}

/** Something that bites up out of the road. Its mouth is at the top; it's about 2.4 m tall. */
function biter(kind: Theme['biter'], color: string) {
  const g = new THREE.Group();
  const jaws: THREE.Group[] = [];
  const teeth = mat('#f4efdc', null, { roughness: 0.3 });
  const flesh = mat('#a02236', 'skin', { roughness: 0.35, clearcoat: 0.6 });
  if (kind === 'plant') {
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -1.6, 0], [0.25, -0.6, 0], [-0.15, 0.3, 0], [0, 1, 0]].map((p) => new THREE.Vector3(...(p as V3)))), 24, 0.2, 12), mat('#3f7a24', 'bark', { roughness: 0.7 }, 2)));
    for (const s of [1, -1]) {
      const j = new THREE.Group();
      j.position.y = 1.02;
      const half = new THREE.SphereGeometry(0.85, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.6, 1, 0.95).rotateZ(-Math.PI / 2 * s).scale(0.62, 1.12, 1).translate(0, 0.86, 0);
      j.add(mesh(half, mat('#4d8f2a', 'leather', { roughness: 0.55, side: THREE.DoubleSide }, 2)));
      j.add(mesh(half.clone().scale(0.86, 0.95, 0.93).translate(0, 0.045, 0), mat(color, 'skin', { roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide })));
      const t: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 17; i++) { const a = -0.55 + (i / 16) * (Math.PI + 1.1); t.push(new THREE.ConeGeometry(0.05, 0.42, 6).rotateZ(Math.PI / 2 * s).translate(-0.17 * s, 0.86 + Math.sin(a) * 0.9, Math.cos(a) * 0.76)); }
      j.add(mesh(mergeGeometries(t), teeth));
      g.add(j);
      jaws.push(j);
    }
  } else if (kind === 'croc') {
    const hide = mat(color, 'rock', { roughness: 0.75 }, 3);
    g.add(mesh(loft([[-1.6, 0, 0.62, 0.6], [0, 0, 0.58, 0.6], [0.75, 0, 0.46, 0.52], [0.95, 0, 0.3, 0.42]]).rotateZ(Math.PI / 2), hide));
    for (const s of [1, -1]) {
      const j = new THREE.Group();
      j.position.set(0.2 * s, 0.7, 0);
      const shape = loft([[-0.1, 0, 0.26, 0.5, 2.6], [0.7, 0, 0.18, 0.38, 3], [1.5, 0.0, 0.14, 0.3, 3], [1.7, 0, 0.05, 0.16]]).rotateZ(Math.PI / 2);
      j.add(mesh(shape, hide));
      j.add(mesh(loft([[0, 0, 0.03, 0.4, 3], [0.8, 0, 0.03, 0.3, 3], [1.5, 0, 0.02, 0.2, 3]]).rotateZ(Math.PI / 2).translate(-0.17 * s, 0, 0), flesh));
      const t: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 9; i++) for (const z of [1, -1]) t.push(new THREE.ConeGeometry(0.055, 0.26, 6).rotateZ(Math.PI / 2 * s).translate(-0.25 * s, 0.35 + i * 0.145, z * (0.38 - i * 0.015)));
      j.add(mesh(mergeGeometries(t), teeth));
      if (s < 0) for (const z of [1, -1]) j.add(mesh(new THREE.SphereGeometry(0.12, 14, 10), mat('#e6b822', null, { roughness: 0.08, clearcoat: 1, emissive: '#4a3600' }), [-0.24, 0.12, 0.26 * z]));
      g.add(j);
      jaws.push(j);
    }
  } else {
    // worm: ringed body, three jaws, circles of teeth
    const slices: [number, number, number, number][] = [];
    for (let i = 0; i <= 14; i++) slices.push([-1.7 + i * 0.19, 0, 0.6 + (i % 2) * 0.08, 0.6 + (i % 2) * 0.08]);
    slices.push([1.06, 0, 0.5, 0.5]);
    g.add(mesh(loft(slices, 26, 3).rotateZ(Math.PI / 2), mat(color, 'leather', { roughness: 0.5, clearcoat: 0.4 }, 2)));
    g.add(mesh(new THREE.ConeGeometry(0.5, 0.9, 24, 1, true).rotateX(Math.PI).translate(0, 0.66, 0), new THREE.MeshPhysicalMaterial({ color: '#7a1626', roughness: 0.35, side: THREE.DoubleSide })));
    for (let ring = 0; ring < 3; ring++) {
      const t: THREE.BufferGeometry[] = [];
      const n = 16 - ring * 4;
      for (let i = 0; i < n; i++) t.push(new THREE.ConeGeometry(0.045, 0.3, 5).rotateZ(1.15).translate(0.44 - ring * 0.12, 1.06 - ring * 0.22, 0).rotateY((i / n) * Math.PI * 2));
      g.add(mesh(mergeGeometries(t), teeth));
    }
    for (let i = 0; i < 4; i++) {
      const spin = new THREE.Group();
      spin.rotation.y = (i / 4) * Math.PI * 2 + 0.4;
      const j = new THREE.Group();
      j.position.set(0.5, 1, 0);
      j.add(mesh(loft([[-0.1, 0, 0.09, 0.32], [0.35, 0.04, 0.09, 0.28], [0.85, -0.04, 0.03, 0.06]]).rotateZ(Math.PI / 2), mat(color, 'leather', { roughness: 0.5 }, 2)));
      j.add(mesh(new THREE.ConeGeometry(0.07, 0.4, 6).rotateZ(0.5).translate(-0.06, 0.95, 0), teeth));
      spin.add(j);
      g.add(spin);
      jaws.push(j);
    }
  }
  return { g, jaws, kind };
}

function banner(text: string, checker: boolean, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 192;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 192);
  if (checker) for (let i = 0; i < 32; i++) for (let j = 0; j < 6; j++) if (i < 7 || i > 24) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 32, j * 32, 32, 32); }
  g.fillStyle = checker ? '#111' : '#fff';
  g.font = "italic 900 128px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 512, 102);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Things {
  readonly group = new THREE.Group();
  private moves: ((t: number, dt: number) => void)[] = [];
  private coins: THREE.InstancedMesh;
  private coinAge: number[];
  readonly boulder = new THREE.Group();
  private stone: THREE.Mesh;
  private cracks: THREE.MeshBasicMaterial;
  private tnts: THREE.Object3D[] = [];
  private dropped: THREE.Object3D;
  private gates: THREE.Object3D[] = [];
  private flags: THREE.MeshBasicMaterial[] = [];
  private lastBx = 0;

  constructor(private world: World, private ride: Ride, private fx: Fx) {
    const { track, theme } = world;
    for (const h of track.hazards) this.hazard(h, theme);

    const face = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 30).rotateX(Math.PI / 2);
    const rim = new THREE.TorusGeometry(0.4, 0.055, 8, 30);
    const star = plate(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i / 10) * Math.PI * 2; const r = i % 2 ? 0.11 : 0.25; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; }), 0.1, 0.012, false);
    const flat = [face, rim, star].map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; });
    this.coins = new THREE.InstancedMesh(mergeGeometries(flat), new THREE.MeshPhysicalMaterial({ color: '#ffb81c', metalness: 1, roughness: 0.22, emissive: '#6b3c00', emissiveIntensity: 0.6 }), track.coins.length);
    this.coins.castShadow = true;
    this.coins.frustumCulled = false;
    this.coinAge = track.coins.map(() => 0);
    this.group.add(this.coins);

    for (const b of track.boosts) this.pad(b, theme);
    for (const b of track.springs) this.springPad(b);
    track.blasts.forEach((b, i) => this.barrels(b, i));
    track.cannons.forEach((b, i) => this.cannon(b, i, theme));
    track.crates.forEach((b, i) => this.crates(b, i));
    track.rings.forEach((_, i) => this.ring(i));
    track.carries.forEach((c, i) => (c.kind === 'lift' ? this.lift(c, i, theme) : this.zip(c, i, theme)));
    for (const z of track.dives) this.sealife(z, theme);
    if (track.jets.length) this.rocket();
    track.strips.forEach((q, i) => { if (q.pts.some((p) => p.style === 'crumble')) this.crumble(i, theme); });
    track.checks.forEach((c, i) => { if (i) this.arch(c, 'CHECKPOINT', false); });
    this.arch(track.finish, 'FINISH', true);

    // the boulder
    const rock = mat(new THREE.Color(theme.wall2).lerp(new THREE.Color('#77706a'), 0.5), 'rock', {}, 1.6);
    this.stone = mesh(rockShape(BOULDER_R * 1.13, 5, 21), rock);
    this.cracks = glow('#ff6a1a', 0);
    const band: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) band.push(new THREE.TorusGeometry(BOULDER_R * 0.965, 0.045, 5, 26, 1.6 + (i % 3) * 0.4).rotateX(i * 1.3).rotateY(i * 2.1));
    this.stone.add(mesh(mergeGeometries(band), this.cracks, undefined, false));
    this.boulder.add(this.stone);
    this.boulder.visible = false;
    this.group.add(this.boulder);
    for (const s of track.tnt) {
      const o = tnt();
      o.position.set(s.x, s.y + 1.1, s.z);
      const ring = mesh(new THREE.TorusGeometry(0.95, 0.045, 8, 40), glow('#ff3b1f', 2), undefined, false);
      o.add(ring);
      this.tnts.push(o);
      this.group.add(o);
    }
    this.dropped = tnt();
    this.dropped.visible = false;
    this.group.add(this.dropped);
    for (const c of track.chases) {
      const p = ride.below(c.x1 + 1, 99);
      const o = new THREE.Group();
      const wall = mat(theme.wall2, 'plates', { roughness: 0.9 });
      for (const z of [-1, 1]) for (let k = 0; k < 3; k++) { const b = mesh(new THREE.BoxGeometry(1, 1.9, 2.15), wall, [0, 0.95 + k * 1.92, z * 1.08]); b.rotation.y = z * k * 0.02; o.add(b); }
      const sign = mesh(new THREE.PlaneGeometry(3.6, 0.8), new THREE.MeshStandardMaterial({ map: banner('STOP THE BOULDER', false, '#a3160d') }), [-0.56, 3.4, 0]);
      sign.rotation.y = -Math.PI / 2;
      o.add(sign);
      const frame = mesh(mergeGeometries([bar([0, -1, 2.6], [0, 7, 2.6], 0.4), bar([0, -1, -2.6], [0, 7, -2.6], 0.4), bar([0, 6.8, -3], [0, 6.8, 3], 0.4)]), mat(theme.metal, 'metal', { metalness: 0.7 }));
      frame.position.set(c.x1 + 1.6, p?.y ?? 0, p?.z ?? 0);
      o.position.copy(frame.position);
      this.group.add(o, frame);
      this.gates.push(o);
    }
  }

  private at(o: THREE.Object3D, s: { x: number; y: number; z: number }) { o.position.set(s.x, s.y, s.z); this.group.add(o); return o; }

  private hazard(h: Hazard, theme: Theme) {
    const lamp = glow('#ff2a12', 2.5);
    const dark = mat('#1c1d20', 'metal', { metalness: 0.6 });
    const slot = (len: number) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(len, 0.05, 0.5), dark, [0, 0.03, 0]));
      const stripe = mergeGeometries([0.42, -0.42].map((z) => new THREE.BoxGeometry(len + 0.3, 0.07, 0.26).translate(0, 0.03, z)));
      g.add(mesh(stripe, mat('#e2b012', 'metal', { roughness: 0.8 })));
      for (const z of [0.42, -0.42]) for (let i = 0; i < len / 0.7; i++) { const b = mesh(new THREE.BoxGeometry(0.2, 0.075, 0.27), dark, [-len / 2 + 0.35 + i * 0.7, 0.03, z]); g.add(b); }
      return this.at(g, h);
    };
    if (h.kind === 'swim') return this.hungrySwimmer(h, theme);
    if (h.kind === 'mine') return this.mine(h);
    if (h.kind === 'crush') return this.crusher(h, theme);
    const spin = (o: THREE.Object3D, speed = 14) => (dt: number) => { o.rotation.z -= dt * speed; };
    if (h.kind === 'saw' || h.kind === 'pop' || h.kind === 'slide') {
      const s = saw(h.r);
      const turn = spin(s);
      slot(h.kind === 'slide' ? 11.5 : h.r * 2.3);
      this.group.add(s);
      this.moves.push((t, dt) => {
        const p = hazardAt(h, t);
        s.position.set(p.x, p.y, p.z);
        turn(dt);
        if (p.on && Math.random() < dt * 14 && Math.abs(h.x - this.ride.st.x) < 30) this.fx.add({ x: p.x - h.r * 0.75, y: h.y + 0.1, z: p.z, vx: -4 - Math.random() * 4, vy: 3 + Math.random() * 3, vz: (Math.random() - 0.5) * 2, life: 0.5, size: 0.09, color: new THREE.Color(5, 3, 1), glow: true, fall: 16 });
      });
    } else if (h.kind === 'high') {
      const s = saw(h.r);
      s.position.set(h.x, h.y + 4.6, h.z);
      const turn = spin(s);
      this.group.add(s);
      const f = mergeGeometries([bar([0, -1, 2.9], [0, 6.4, 2.9], 0.14), bar([0, -1, -2.9], [0, 6.4, -2.9], 0.14), bar([0, 6.3, -3.1], [0, 6.3, 3.1], 0.16), bar([0, 6.3, 0.3], [0, 4.6, 0.3], 0.09), bar([0, 6.3, -0.3], [0, 4.6, -0.3], 0.09)]);
      this.at(mesh(f, mat(theme.metal, 'metal', { metalness: 0.7, roughness: 0.7 })), h);
      this.moves.push((_, dt) => turn(dt));
    } else if (h.kind === 'swing') {
      const top = h.y + 1.1 + SWING;
      const f = mergeGeometries([bar([0, -1, 4.2], [0, top - h.y, 3.4], 0.2, 0.13), bar([0, -1, -4.2], [0, top - h.y, -3.4], 0.2, 0.13), bar([0, top - h.y, -3.6], [0, top - h.y, 3.6], 0.18)]);
      this.at(mesh(f, mat(theme.metal, 'metal', { metalness: 0.7, roughness: 0.7 })), h);
      const arm = new THREE.Group();
      arm.position.set(h.x, top, h.z);
      // the blade is in the plane it swings in, so it cuts across the road
      const s = new THREE.Shape();
      s.absarc(0, 0, h.r * 1.15, Math.PI * 1.08, Math.PI * 1.92, false);
      s.absarc(0, h.r * 0.85, h.r * 1.25, Math.PI * 1.82, Math.PI * 1.18, true);
      const blade = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 20 }).translate(0, 0, -0.03).rotateY(Math.PI / 2);
      arm.add(mesh(bar([0, 0, 0], [0, -SWING + 0.35, 0], 0.08), dark));
      arm.add(mesh(blade, steel(), [0, -SWING + 0.45, 0]));
      arm.add(mesh(new THREE.SphereGeometry(0.2, 16, 12), dark, [0, -SWING + 0.25, 0]));
      this.group.add(arm);
      const go = new THREE.MeshBasicMaterial();
      const red = new THREE.Color(3.2, 0.2, 0.1);
      const green = new THREE.Color(0.2, 3, 0.5);
      for (const z of [3.1, -3.1]) this.group.add(mesh(new THREE.SphereGeometry(0.2, 14, 10), go, [h.x - 0.2, h.y + 2.4, h.z + z], false));
      this.moves.push((t) => {
        const p = hazardAt(h, t);
        arm.rotation.x = -Math.asin(Math.max(-1, Math.min(1, (p.z - h.z) / SWING)));
        go.color.copy(p.on ? red : green);
      });
    } else if (h.kind === 'fire') {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.16, 24), dark, [0, 0.04, 0]));
      const hot = mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 24).rotateX(Math.PI / 2), lamp, [0, 0.13, 0], false);
      g.add(hot);
      this.at(g, h);
      const colors = [new THREE.Color(4, 1.7, 0.35), new THREE.Color(3, 0.7, 0.1), new THREE.Color(1.6, 0.2, 0.03)];
      this.moves.push((t, dt) => {
        const w = Math.sin((t / h.period + h.phase) * Math.PI * 2);
        lamp.color.setRGB(w > -0.45 ? 4 : 0.5, w > -0.45 ? 0.8 : 0.1, 0.05);
        if (Math.abs(h.x - this.ride.st.x) > 45) return;
        if (w > 0) for (let i = 0; i < 90 * dt; i++) this.fx.add({ x: h.x + (Math.random() - 0.5) * 0.8, y: h.y + 0.2, z: h.z + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 1.5, vy: 9 + Math.random() * 4, vz: (Math.random() - 0.5) * 1.5, life: 0.5, size: 0.9, grow: 2.2, color: colors[Math.floor(Math.random() * 3)], alpha: 0.55, glow: true });
        else if (Math.random() < dt * 9) this.fx.add({ x: h.x, y: h.y + 0.2, z: h.z, vy: 1.6, life: 1, size: 0.4, grow: 0.8, color: new THREE.Color('#444'), alpha: 0.4 });
      });
    } else if (h.kind === 'shark') {
      const { g, jaw, tail } = leaper(theme.leaper, theme.lamp);
      g.scale.setScalar(0.92);
      this.group.add(g);
      const foam = new THREE.Color(theme.foam);
      let was = -1;
      // before it jumps you see it circling under the water
      const fin = theme.leaper === 'shark' || theme.leaper === 'orca' ? mesh(plate([[-0.5, -0.3], [-0.55, 0.85], [-0.35, 0.95], [0.5, -0.3]], 0.04, 0.03, false), mat(theme.leaper === 'orca' ? '#0d1116' : '#4d6070', null, { roughness: 0.3, clearcoat: 0.8 })) : null;
      if (fin) this.group.add(fin);
      this.moves.push((t) => {
        const u = sharkUp(h, t);
        const p = hazardAt(h, t);
        g.visible = u >= 0;
        if (fin) {
          const a = t * 1.7 + h.phase * 9;
          fin.visible = u < 0;
          fin.position.set(h.x + Math.cos(a) * 2.2, 0.15, h.z + Math.sin(a) * 2.2);
          fin.rotation.y = -a - Math.PI / 2;
        }
        if (u >= 0) {
          g.position.set(p.x - 0.7 + (u - 0.5) * 1.6, p.y, p.z);
          g.rotation.z = Math.cos(u * Math.PI) * 1.35;
          jaw.rotation.z = -0.95 * Math.sin(Math.min(1, u * 1.7) * Math.PI) - 0.08;
          tail.rotation.y = Math.sin(t * 14) * 0.4;
        }
        const near = Math.abs(h.x - this.ride.st.x) < 45;
        if (near && ((was < 0 && u >= 0) || (was >= 0 && u < 0))) this.fx.splash(h.x, h.z, foam, 0.8);
        was = u;
      });
    } else {
      const b = biter(theme.biter, theme.biterColor);
      this.group.add(b.g);
      const hole = mesh(new THREE.TorusGeometry(0.95, 0.3, 8, 26).rotateX(Math.PI / 2).scale(1, 0.55, 1), mat(theme.side, 'ground'), [h.x, h.y - 0.02, h.z]);
      this.group.add(hole, mesh(new THREE.CircleGeometry(0.9, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#080504' }), [h.x, h.y + 0.02, h.z], false));
      const dust = new THREE.Color(theme.road);
      let was = false;
      this.moves.push((t) => {
        const p = hazardAt(h, t);
        b.g.position.set(p.x, p.y + 0.35, p.z);
        b.g.visible = p.y > h.y - 3;
        b.g.rotation.y = b.kind === 'worm' ? t : Math.sin(t * 2) * 0.12;
        const bite = 0.5 + 0.5 * Math.sin(t * 8);
        b.jaws.forEach((j, i) => { j.rotation.z = b.kind === 'worm' ? -0.1 - bite * 0.75 : (i ? 1 : -1) * (0.12 + bite * 0.55); });
        if (p.on !== was && Math.abs(h.x - this.ride.st.x) < 45) this.fx.burst(16, h.x, h.y + 0.2, h.z, 3, { life: 0.8, size: 0.5, grow: 1, color: dust, alpha: 0.6, fall: 5 }, 4);
        was = p.on;
      });
    }
  }

  private hungrySwimmer(h: Hazard, theme: Theme) {
    const { g, jaw, tail } = leaper(theme.leaper, theme.lamp);
    g.scale.setScalar(0.78);
    this.group.add(g);
    let last = h.x;
    let turn = 0;
    this.moves.push((t) => {
      const p = hazardAt(h, t);
      const to = p.x < last ? Math.PI : 0;
      turn += (to - turn) * 0.12;
      last = p.x;
      g.position.set(p.x, p.y + 0.1 + Math.sin(t * 2) * 0.12, p.z);
      g.rotation.y = turn;
      tail.rotation.y = Math.sin(t * 8) * 0.45;
      jaw.rotation.z = -0.25 - 0.45 * Math.max(0, Math.sin(t * 5));
    });
  }
  private mine(h: Hazard) {
    const iron = mat('#33363d', 'metal', { metalness: 0.8, roughness: 0.55 });
    const g = new THREE.Group();
    const spikes: THREE.BufferGeometry[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 14; i++) {
      const y = 1 - (2 * (i + 0.5)) / 14;
      const a = i * 2.4;
      const d = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      spikes.push(new THREE.ConeGeometry(0.15, 0.42, 7).translate(0, h.r * 0.95, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)));
    }
    g.add(mesh(new THREE.SphereGeometry(h.r * 0.82, 20, 14), iron), mesh(mergeGeometries(spikes), iron));
    const lamp = glow('#ff2a12', 2.5);
    g.add(mesh(new THREE.TorusGeometry(h.r * 0.83, 0.06, 6, 28), lamp, undefined, false));
    this.group.add(g);
    this.moves.push((t) => {
      const p = hazardAt(h, t);
      g.position.set(p.x, p.y, p.z);
      g.rotation.set(t * 0.5, t * 0.8 + h.x, 0);
      lamp.color.setRGB(4, 0.35, 0.15).multiplyScalar(0.35 + 0.65 * Math.max(0, Math.sin(t * 7 + h.y)));
    });
  }
  private crusher(h: Hazard, theme: Theme) {
    const steelM = mat(theme.metal, 'metal', { metalness: 0.7, roughness: 0.7 });
    const frame = mergeGeometries([bar([0, -1, 3], [0, 9.8, 3], 0.26), bar([0, -1, -3], [0, 9.8, -3], 0.26), bar([0, 9.6, -3.3], [0, 9.6, 3.3], 0.34)]);
    this.at(mesh(frame, steelM), h);
    this.at(mesh(new THREE.BoxGeometry(3.3, 0.06, 4.4), mat('#e2b012', 'metal', { roughness: 0.8 }), undefined), { x: h.x, y: h.y + 0.02, z: h.z });
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(2.9, 2.1, 4.5), mat('#6a7078', 'plates', { metalness: 0.5, roughness: 0.7 }), [0, 1.35, 0]));
    g.add(mesh(new THREE.BoxGeometry(3, 0.34, 4.6), mat('#c41d10', 'metal', { metalness: 0.3, roughness: 0.6 }), [0, 0.52, 0]));
    const teeth: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) teeth.push(new THREE.ConeGeometry(0.27, 0.5, 8).rotateX(Math.PI).translate(-1.05 + i * 0.7, 0.2, -1.85 + k * 0.74));
    g.add(mesh(mergeGeometries(teeth), steel()));
    // angry eyes, so you know to watch out
    const eye = glow('#ffb21a', 2);
    for (const s of [0.95, -0.95]) { const e = mesh(plate([[-0.42, 0.24], [0.42, -0.04], [0.3, -0.26], [-0.34, -0.22]], 0.05, 0.01, false), eye, [s * 0.72, 1.6, 2.28], false); e.scale.x = s > 0 ? -1 : 1; g.add(e); }
    g.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 7, 18), steelM, [0, 5.8, 0]));
    this.group.add(g);
    const dust = new THREE.Color(theme.road);
    let was = 9;
    this.moves.push((t) => {
      const p = hazardAt(h, t);
      g.position.set(h.x, p.y, h.z);
      const c = ((t / h.period + h.phase) % 1 + 1) % 1;
      // shakes just before it drops
      if (c > 0.4 && c < 0.52) g.position.x += Math.sin(t * 90) * 0.06;
      eye.color.setRGB(4, c > 0.36 && c < 0.75 ? 0.3 : 2, 0.1);
      const down = p.y - h.y;
      if (down < 0.25 && was >= 0.25 && Math.abs(h.x - this.ride.st.x) < 45) { this.fx.burst(26, h.x, h.y + 0.2, h.z, 7, { life: 0.8, size: 0.7, grow: 1.6, color: dust, alpha: 0.5, drag: 2 }, 1); this.slam?.(Math.abs(h.x - this.ride.st.x)); }
      was = down;
    });
  }
  /** Called when a stomper hits the ground, with how far away it is. */
  slam?: (far: number) => void;

  private lift(c: Carry, i: number, theme: Theme) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(5.7, 0.24, ROAD + 0.3), mat('#8c9097', 'plates', { metalness: 0.7, roughness: 0.7 }), [0, -0.13, 0]));
    g.add(mesh(new THREE.BoxGeometry(5.8, 0.1, 0.3), mat('#e2b012', 'metal', {}), [0, 0.02, 2.2]), mesh(new THREE.BoxGeometry(5.8, 0.1, 0.3), mat('#e2b012', 'metal', {}), [0, 0.02, -2.2]));
    const lamp = glow('#35e06a', 2);
    for (let k = 0; k < 2; k++) g.add(mesh(plate([[-0.8, 0], [0, 0.9], [0.8, 0], [0.8, 0.5], [0, 1.4], [-0.8, 0.5]], 0.02, 0, false).rotateX(-Math.PI / 2), lamp, [0, 0.03, 0.9 - k * 1.1], false));
    this.group.add(g);
    const x = c.from.x + 3;
    const top = c.to.y + 5;
    const s = mat(theme.metal, 'metal', { metalness: 0.75, roughness: 0.7 });
    const beams: THREE.BufferGeometry[] = [];
    for (const z of [2.75, -2.75]) for (const q of [-2.4, 2.4]) beams.push(bar([x + q, -2, c.from.z + z], [x + q, top, c.from.z + z], 0.13));
    for (let y = 1; y < top - 3; y += 4) for (const z of [-2.75]) beams.push(bar([x - 2.4, y, c.from.z + z], [x + 2.4, y + 4, c.from.z + z], 0.07), bar([x + 2.4, y, c.from.z + z], [x - 2.4, y + 4, c.from.z + z], 0.07));
    for (const q of [-2.4, 2.4]) beams.push(bar([x + q, top, c.from.z - 2.9], [x + q, top, c.from.z + 2.9], 0.16));
    beams.push(bar([x - 2.7, top, c.from.z], [x + 2.7, top, c.from.z], 0.16));
    this.group.add(mesh(mergeGeometries(beams), s));
    const wheel = mesh(new THREE.TorusGeometry(0.75, 0.13, 8, 28), mat('#c8261a', 'metal', { metalness: 0.4 }), [x, top + 0.1, c.from.z]);
    this.group.add(wheel);
    const rope = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, 0.5, 0), mat('#202226', null));
    this.group.add(rope);
    let y = c.from.y;
    this.moves.push((t, dt) => {
      const st = this.ride.st;
      const was = y;
      if (st.carry === i) y = st.y;
      else {
        // waits at the top while you ride off, then comes back down
        const want = st.x > c.from.x + 1 && st.x < c.to.x + 30 ? c.to.y : c.from.y;
        y += Math.max(-9 * dt, Math.min(9 * dt, want - y));
      }
      g.position.set(x, y, c.from.z);
      wheel.rotation.z -= (y - was) * 1.3;
      rope.position.set(x, y, c.from.z - 2.3);
      rope.scale.y = Math.max(0.1, top - y);
      lamp.color.setRGB(0.3, 3, 0.8).multiplyScalar(0.4 + 0.6 * Math.sin(t * 6) ** 2);
    });
  }
  private zip(c: Carry, i: number, theme: Theme) {
    const up = 3.1;
    const at = (u: number) => { const p = zipAt(c.from.x, c.from.y, c.to.x + 4, c.to.y, u); return new THREE.Vector3(p.x, p.y + up, c.from.z); };
    const line = [new THREE.Vector3(c.from.x - 5, c.from.y + up + 2.2, c.from.z), ...Array.from({ length: 21 }, (_, k) => at(k / 20)), new THREE.Vector3(c.to.x + 10, c.to.y + up + 1.6, c.from.z)];
    this.group.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 90, 0.06, 7), mat('#2a2c31', 'metal', { metalness: 0.8 })));
    const wood = mat(theme.metal, 'metal', { metalness: 0.6, roughness: 0.7 });
    for (const [x, y, top] of [[c.from.x - 5, c.from.y, c.from.y + up + 2.2], [c.to.x + 10, c.to.y, c.to.y + up + 1.6]]) this.group.add(mesh(mergeGeometries([bar([x, y - 1, c.from.z + 2.7], [x, top, c.from.z + 2.2], 0.2), bar([x, y - 1, c.from.z - 2.7], [x, top, c.from.z - 2.2], 0.2), bar([x, top, c.from.z - 2.6], [x, top, c.from.z + 2.6], 0.2)]), wood));
    const g = new THREE.Group();
    const red = mat('#c8261a', 'metal', { metalness: 0.5, roughness: 0.5 });
    for (const q of [-0.4, 0.4]) g.add(mesh(new THREE.TorusGeometry(0.2, 0.08, 8, 20), red, [q, 0.22, 0]));
    g.add(mesh(new THREE.BoxGeometry(1.2, 0.18, 0.2), red, [0, 0.02, 0.16]));
    const hook = new THREE.Group();
    hook.add(mesh(bar([0, 0, 0], [0, -up + 1.75, 0], 0.055), steel()), mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 20, 4.6).rotateZ(-2.4), steel(), [0, -up + 1.5, 0]));
    g.add(hook);
    this.group.add(g);
    const sign = mesh(plate([[-0.5, -0.3], [0.2, -0.3], [0.2, -0.75], [1.1, 0], [0.2, 0.75], [0.2, 0.3], [-0.5, 0.3]], 0.1, 0.02, false), glow('#35e06a', 2), [c.from.x - 5, c.from.y + up + 3.4, c.from.z], false);
    this.group.add(sign);
    let u = 0;
    this.moves.push((t, dt) => {
      const st = this.ride.st;
      if (st.carry === i) u = Math.min(1, st.carryT / c.time);
      else if (st.x < c.from.x) u = Math.max(0, u - dt);
      g.position.copy(at(u));
      hook.rotation.z = st.carry === i ? 0 : Math.sin(t * 2) * 0.12;
      sign.position.y = c.from.y + up + 3.4 + Math.sin(t * 5) * 0.15;
      if (st.carry === i && Math.random() < dt * 50) this.fx.add({ x: g.position.x - 0.4, y: g.position.y + 0.1, z: g.position.z, vx: -3 - Math.random() * 4, vy: Math.random() * 2 - 1, vz: (Math.random() - 0.5) * 3, life: 0.5, size: 0.1, color: new THREE.Color(6, 4, 1), glow: true, fall: 9 });
    });
  }
  /** Two rockets on the bike while it flies, and a stand where you pick them up. */
  private rocket() {
    const build = () => {
      const g = new THREE.Group();
      for (const z of [0.42, -0.42]) {
        g.add(mesh(loft([[-0.75, 0, 0.13, 0.13], [-0.6, 0, 0.19, 0.19], [0.35, 0, 0.19, 0.19], [0.7, 0, 0.1, 0.1], [0.88, 0, 0.01, 0.01]]), mat('#e8eaee', 'metal', { metalness: 0.4, roughness: 0.4 }), [-0.35, 0.95, z]));
        g.add(mesh(loft([[0.3, 0, 0.198, 0.198], [0.7, 0, 0.11, 0.11], [0.9, 0, 0.012, 0.012]]), mat('#d3200f', null, { roughness: 0.35, clearcoat: 1 }), [-0.35, 0.95, z]));
        for (const a of [0, 2.1, 4.2]) { const f = mesh(plate([[-0.75, 0.15], [-0.95, 0.46], [-0.72, 0.46], [-0.3, 0.17]], 0.03, 0.01, false), mat('#d3200f', null, { roughness: 0.4 }), [-0.35, 0.95, z]); f.rotation.x = a; g.add(f); }
      }
      return g;
    };
    const mine = build();
    this.group.add(mine);
    this.moves.push((_, dt) => {
      const st = this.ride.st;
      mine.visible = st.jet >= 0 && st.mode === 'air';
      if (!mine.visible) return;
      mine.position.set(st.x, st.y, st.z);
      mine.rotation.z = st.ang;
      const hot = st.vy > -10;
      for (let k = 0; k < 90 * dt; k++) this.fx.add({ x: st.x - 1.2, y: st.y + 0.9, z: st.z + (k % 2 ? 0.42 : -0.42), vx: 3 - Math.random() * 6, vy: -4 - Math.random() * 3, vz: (Math.random() - 0.5) * 1.5, life: 0.3, size: 0.34, grow: 1, color: hot ? new THREE.Color(5, 2, 0.4) : new THREE.Color(1, 1, 1), alpha: 0.7, glow: true });
      if (Math.random() < dt * 40) this.fx.add({ x: st.x - 1.8, y: st.y + 0.6, z: st.z, vx: 2, vy: -2, life: 1.3, size: 0.6, grow: 2, color: new THREE.Color('#cfc8bd'), alpha: 0.35 });
    });
    for (const j of this.world.track.jets) {
      const g = build();
      g.scale.setScalar(1.3);
      this.group.add(g);
      const ring = mesh(new THREE.TorusGeometry(1.9, 0.09, 8, 44).rotateY(Math.PI / 2), glow('#35c8ff', 2), [j.x0 - 1, j.y + 1.5, j.z], false);
      this.group.add(ring);
      this.moves.push((t) => {
        g.visible = ring.visible = this.ride.st.x < j.x0 - 1;
        g.position.set(j.x0 - 0.6, j.y + 0.5 + Math.sin(t * 3) * 0.15, j.z);
        g.rotation.y = t * 1.5;
      });
    }
  }
  /** Sharks that circle the glass tubes, and schools of fish. */
  private sealife(z: Zone, theme: Theme) {
    const mid = (z.x0 + z.x1) / 2;
    for (let i = 0; i < 5; i++) {
      const { g, jaw, tail } = leaper(i === 2 ? 'orca' : theme.leaper === 'serpent' ? 'shark' : theme.leaper, theme.lamp);
      const big = 0.8 + (i % 3) * 0.35;
      g.scale.setScalar(big);
      this.group.add(g);
      const x = z.x0 + 20 + ((z.x1 - z.x0 - 40) * i) / 4;
      const r = 6 + (i % 2) * 3;
      this.moves.push((t) => {
        const a = (t * 0.45 + i * 1.7) * (i % 2 ? 1 : -1);
        // stays behind the road, or you would bump into it
        g.position.set(x + Math.cos(a) * r, SEABED + 3.5 + (i % 3) * 1.6 + Math.sin(t * 0.7 + i) * 0.8, -8.5 - big * 1.5 + Math.sin(a) * r * 0.5);
        g.rotation.y = i % 2 ? -a - Math.PI / 2 : -a + Math.PI / 2;
        tail.rotation.y = Math.sin(t * 5 + i) * 0.4;
        jaw.rotation.z = -0.12 - 0.4 * Math.max(0, Math.sin(t * 1.5 + i * 2));
      });
    }
    const n = 150;
    const body = mergeGeometries([new THREE.SphereGeometry(0.2, 10, 7).scale(1.6, 1, 0.4), new THREE.ConeGeometry(0.17, 0.3, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-0.4, 0, 0)]);
    const fish = new THREE.InstancedMesh(body, new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.2 }), n);
    fish.frustumCulled = false;
    const colors = ['#ffb01e', '#ff5a3c', '#3fc6ff', '#f5f06a', '#ff7ad0'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) fish.setColorAt(i, colors[Math.floor(i / 30)]);
    this.group.add(fish);
    const o = new THREE.Object3D();
    this.moves.push((t) => {
      if (Math.abs(this.ride.st.x - mid) > (z.x1 - z.x0) / 2 + 40) return;
      for (let i = 0; i < n; i++) {
        const s = Math.floor(i / 30);
        const a = t * (0.35 + s * 0.05) + s * 1.3 + (i % 30) * 0.035;
        const cx = z.x0 + ((z.x1 - z.x0) * (s + 0.5)) / 5;
        o.position.set(cx + Math.cos(a) * 13 + Math.sin(i * 7.1) * 1.6, SEABED + 5 + s * 0.7 + Math.sin(i * 3.3) * 1.3 + Math.sin(a * 2) * 0.8, -9 + Math.sin(a) * 5 + Math.sin(i * 5.7));
        o.rotation.set(0, -a - Math.PI / 2, 0);
        o.updateMatrix();
        fish.setMatrixAt(i, o.matrix);
      }
      fish.instanceMatrix.needsUpdate = true;
    });
  }

  private pad(s: Spot, theme: Theme) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(2.8, 0.05, 2.6), mat('#1d2026', 'metal', { metalness: 0.7 }), [1, 0.02, 0]));
    const mats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial());
    const c = new THREE.Color(theme.liquid === 'lava' ? '#35c8ff' : '#ffb21a');
    mats.forEach((m, i) => {
      const a = mesh(plate([[-0.35, -1.05], [0.1, -1.05], [0.6, 0], [0.1, 1.05], [-0.35, 1.05], [0.15, 0]], 0.02, 0, false).rotateX(-Math.PI / 2), m, [0.15 + i * 0.85, 0.06, 0], false);
      g.add(a);
    });
    this.at(g, s);
    this.moves.push((t) => mats.forEach((m, i) => m.color.copy(c).multiplyScalar(0.5 + 2.6 * Math.max(0, Math.sin(t * 9 - i * 1.2)) ** 2)));
  }
  /** Red barrels across the road. Ride into them! */
  private barrels(s: Spot, i: number) {
    const g = new THREE.Group();
    const red = mat('#c9210f', 'metal', { metalness: 0.35, roughness: 0.55 });
    const band = mat('#ffcf1a', 'metal', { metalness: 0.2, roughness: 0.6 });
    const steelRim = mat('#4a4d52', 'metal', { metalness: 0.8, roughness: 0.6 });
    for (const [x, y, z, lay] of [[0.3, 0.55, -1.5, 0], [0.3, 0.55, -0.5, 0], [0.3, 0.55, 0.5, 0], [0.3, 0.55, 1.5, 0], [1.2, 0.55, -1, 0], [1.2, 0.55, 0, 0], [1.2, 0.55, 1, 0], [0.6, 1.66, -1, 0], [0.6, 1.66, 0, 0], [0.6, 1.66, 1, 0]]) {
      const b = new THREE.Group();
      b.add(mesh(new THREE.CylinderGeometry(0.43, 0.43, 1.08, 22), red), mesh(new THREE.CylinderGeometry(0.438, 0.438, 0.26, 22), band));
      for (const h of [0.54, 0.2, -0.2, -0.54]) b.add(mesh(new THREE.TorusGeometry(0.43, 0.028, 6, 22).rotateX(Math.PI / 2), steelRim, [0, h, 0]));
      b.position.set(x, y, z);
      b.rotation.set(lay, x * 7 + z * 3, 0);
      g.add(b);
    }
    this.at(g, s);
    const lamp = glow('#ff3b1f', 2);
    const arrow = mesh(plate([[-0.5, -0.3], [0.2, -0.3], [0.2, -0.75], [1.1, 0], [0.2, 0.75], [0.2, 0.3], [-0.5, 0.3]], 0.1, 0.02, false), lamp, [s.x - 0.2, s.y + 4, s.z], false);
    arrow.rotation.z = 0.8;
    this.group.add(arrow);
    this.moves.push((t) => {
      g.visible = arrow.visible = !(this.ride.st.blown & (1 << i));
      lamp.color.setRGB(4, 1.4, 0.2).multiplyScalar(0.5 + 0.5 * Math.sin(t * 9) ** 2);
      arrow.position.y = s.y + 3.7 + Math.sin(t * 5) * 0.2;
    });
  }
  private cannon(s: Spot, i: number, theme: Theme) {
    const g = new THREE.Group();
    const iron = mat('#2b2e35', 'metal', { metalness: 0.85, roughness: 0.5, side: THREE.DoubleSide });
    const brass = mat('#d39a2c', 'metal', { metalness: 1, roughness: 0.35 });
    const wood = mat('#7a4a22', 'wood', { roughness: 0.9 });
    const tube = new THREE.Group();
    // the barrel is a profile spun around, open at the front
    const line = [[0, -2.1], [0.6, -2.05], [1.1, -1.7], [1.35, -1.1], [1.3, 0.2], [1.12, 2.3], [1.16, 2.7], [1.34, 2.8], [1.34, 3.1], [0.98, 3.1], [0.96, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    tube.add(mesh(new THREE.LatheGeometry(line, 36).rotateZ(-Math.PI / 2), iron));
    for (const [x, r] of [[-0.9, 1.36], [0.9, 1.27], [2.3, 1.15]]) tube.add(mesh(new THREE.TorusGeometry(r, 0.09, 10, 36).rotateY(Math.PI / 2), brass, [x, 0, 0]));
    tube.position.y = 1.9;
    tube.rotation.z = CANNON_TILT;
    g.add(tube);
    for (const z of [1.55, -1.55]) {
      g.add(mesh(new THREE.TorusGeometry(0.95, 0.13, 10, 30), wood, [-0.3, 1.05, z]), mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 16).rotateX(Math.PI / 2), brass, [-0.3, 1.05, z]));
      for (let k = 0; k < 4; k++) g.add(mesh(new THREE.BoxGeometry(1.85, 0.11, 0.11).rotateZ((k / 4) * Math.PI), wood, [-0.3, 1.05, z]));
      g.add(mesh(bar([-1.4, 0.2, z * 0.8], [0.7, 1.9, z * 0.8], 0.14), wood));
    }
    // a wooden ramp up to the back of it, so it's clear where to go
    const arrows = [0, 1, 2].map(() => new THREE.MeshBasicMaterial());
    arrows.forEach((m, k) => g.add(mesh(plate([[-0.35, -1.05], [0.1, -1.05], [0.6, 0], [0.1, 1.05], [-0.35, 1.05], [0.15, 0]], 0.02, 0, false).rotateX(-Math.PI / 2), m, [-5.6 + k * 1, 0.06, 0], false)));
    const fire = new THREE.Color(theme.liquid === 'lava' ? '#35c8ff' : '#ff8a1a');
    this.at(g, s);
    this.moves.push((t) => {
      arrows.forEach((m, k) => m.color.copy(fire).multiplyScalar(0.5 + 2.6 * Math.max(0, Math.sin(t * 9 - k * 1.2)) ** 2));
      const st = this.ride.st;
      const mine = st.cannon === i;
      // it swells up, then kicks back
      const load = mine && st.fuse > 0 ? 1 - st.fuse / 0.75 : 0;
      const kick = mine && st.fuse <= 0 && st.big ? Math.max(0, 1 - st.air * 2.5) : 0;
      tube.scale.set(1 - load * 0.16 + kick * 0.1, 1 + load * 0.14, 1 + load * 0.14);
      tube.position.set(-Math.cos(CANNON_TILT) * kick * 0.9, 1.9 - Math.sin(CANNON_TILT) * kick * 0.5, load * Math.sin(t * 70) * 0.05);
      if (load > 0) this.fx.add({ x: s.x - 1.7, y: s.y + 1.9, z: s.z + 0.3, vx: -2 + Math.random() * 2, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.35, size: 0.13, color: new THREE.Color(6, 3.5, 1), glow: true, fall: 9 });
    });
  }
  private crates(s: Spot, i: number) {
    const g = new THREE.Group();
    const wood = mat('#b98646', 'wood', { roughness: 0.9 });
    const edge = mat('#7d5426', 'wood', { roughness: 0.9 });
    const parts: { o: THREE.Group; x: number; y: number; z: number; vx: number; vy: number; vz: number }[] = [];
    for (let row = 0; row < 2; row++) for (let k = 0; k < 4 - row; k++) {
      const o = new THREE.Group();
      o.add(mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), wood));
      const slats: THREE.BufferGeometry[] = [];
      for (const a of [0.43, -0.43]) for (const b of [0.43, -0.43]) slats.push(new THREE.BoxGeometry(0.98, 0.12, 0.12).translate(0, a, b), new THREE.BoxGeometry(0.12, 0.98, 0.12).translate(a, 0, b), new THREE.BoxGeometry(0.12, 0.12, 0.98).translate(a, b, 0));
      for (const z of [0.46, -0.46]) slats.push(new THREE.BoxGeometry(1.15, 0.12, 0.05).rotateZ(0.78).translate(0, 0, z));
      for (const x of [0.46, -0.46]) slats.push(new THREE.BoxGeometry(0.05, 0.12, 1.15).rotateX(0.78).translate(x, 0, 0));
      o.add(mesh(mergeGeometries(slats), edge));
      const z = (k - (3 - row) / 2) * 1.02;
      parts.push({ o, x: 0, y: 0.5 + row * 0.98, z, vx: 9 + Math.random() * 9, vy: 4 + Math.random() * 8, vz: z * 3 + (Math.random() - 0.5) * 5 });
      g.add(o);
    }
    this.at(g, s);
    let age = 0;
    this.moves.push((_, dt) => {
      const hit = !!(this.ride.st.smashed & (1 << i));
      age = hit ? age + dt : 0;
      g.visible = age < 2.2;
      for (const p of parts) {
        p.o.position.set(p.x + p.vx * age, p.y + p.vy * age - 9 * age * age, p.z + p.vz * age);
        p.o.rotation.set(p.vz * age, p.vx * age * 0.3, -p.vx * age * 0.6);
      }
    });
  }
  private ring(i: number) {
    const k = this.world.track.rings[i];
    const m = new THREE.MeshBasicMaterial({ transparent: true });
    const o = mesh(new THREE.TorusGeometry(2.3, 0.13, 10, 48).rotateY(Math.PI / 2), m, [k.x, k.y, k.z], false);
    o.rotation.z = k.a;
    this.group.add(o);
    let age = 0;
    this.moves.push((t, dt) => {
      if (this.ride.through[i]) age += dt * 2.5; else age = 0;
      o.visible = age < 1;
      o.scale.setScalar(1 + age * 0.8);
      m.opacity = 1 - age;
      m.color.setRGB(4, 2.3, 0.2).multiplyScalar(0.55 + 0.45 * Math.sin(t * 6 - i * 0.9) ** 2 + age);
    });
  }
  /** A bridge that falls down behind you, plank by plank. */
  private crumble(strip: number, theme: Theme) {
    const pts = this.world.track.strips[strip].pts.filter((p) => p.style === 'crumble');
    const n = Math.floor((pts.length - 1) / 2);
    const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.14, ROAD), mat('#a06d3c', 'wood', { roughness: 0.95 }), n);
    planks.castShadow = planks.receiveShadow = true;
    planks.frustumCulled = false;
    const tint = new THREE.Color();
    for (let i = 0; i < n; i++) planks.setColorAt(i, tint.setScalar(0.55 + Math.random() * 0.55));
    this.group.add(planks);
    const a = pts[0];
    const b = pts[pts.length - 1];
    const wood = mat('#5d3d1f', 'wood');
    const rope = mat('#c9a667', 'cloth', { roughness: 1 });
    for (const s of [1, -1]) {
      for (const p of [a, b]) this.group.add(mesh(bar([p.x, -2, p.z + s * 2.4], [p.x, p.y + 1.5, p.z + s * 2.4], 0.14), wood));
      const sag = Array.from({ length: 13 }, (_, i) => new THREE.Vector3(a.x + ((b.x - a.x) * i) / 12, a.y + 1.35 - Math.sin((i / 12) * Math.PI) * 0.75, a.z + s * 2.4));
      this.group.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sag), 40, 0.045, 6), rope));
    }
    const o = new THREE.Object3D();
    const dust = new THREE.Color(theme.road);
    let age = 0;
    this.moves.push((t, dt) => {
      const st = this.ride.st;
      if (st.fall === strip) age = t - st.fallAt;
      else if (st.x > b.x && age > 0) age += dt;
      else age = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i * 2 + 1];
        const own = age - 0.5 - (i * 0.5) / 15;
        const shaky = age > 0 && own < 0 && own > -0.4 ? Math.sin(t * 60 + i * 2) * 0.05 : 0;
        const d = Math.max(0, own);
        o.position.set(p.x, p.y - 0.07 + shaky - 11 * d * d, p.z);
        o.rotation.set((i % 2 ? 1 : -1) * d * 1.6, 0, d * (1 + (i % 5)));
        o.updateMatrix();
        planks.setMatrixAt(i, o.matrix);
        if (own > 0 && own < dt * 1.01 && i % 3 === 0) this.fx.add({ x: p.x, y: p.y, z: p.z, vy: -1, life: 0.9, size: 0.7, grow: 1.5, color: dust, alpha: 0.45 });
      }
      planks.instanceMatrix.needsUpdate = true;
    });
  }
  private springPad(s: Spot) {
    const g = new THREE.Group();
    const mat1 = mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.1, 30), mat('#1769d2', 'cloth', { roughness: 0.6 }), [0, 0.32, 0]);
    const rim = mesh(new THREE.TorusGeometry(1.15, 0.11, 10, 34).rotateX(Math.PI / 2), mat('#e33021', null, { roughness: 0.35, clearcoat: 1 }), [0, 0.32, 0]);
    g.add(mat1, rim);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; for (let k = 0; k < 4; k++) g.add(mesh(new THREE.TorusGeometry(0.09, 0.02, 5, 12).rotateX(Math.PI / 2), mat('#cfd3d8', null, { metalness: 1, roughness: 0.25 }), [Math.cos(a), 0.05 + k * 0.07, Math.sin(a)])); }
    this.at(g, s);
    this.moves.push(() => { const d = this.ride.st.x - s.x; const k = d > 0 && d < 9 && this.ride.st.mode === 'air' ? Math.sin(d * 3) * 0.35 * (1 - d / 9) : 0; mat1.position.y = rim.position.y = 0.32 + k; });
  }
  private arch(s: Spot, text: string, finish: boolean) {
    const g = new THREE.Group();
    const post = finish ? mat('#e9e9e6', 'metal', { metalness: 0.3 }) : mat('#cc1f14', 'metal', { metalness: 0.3 });
    g.add(mesh(mergeGeometries([bar([0, -1, 2.7], [0, 6, 2.7], 0.15), bar([0, -1, -2.7], [0, 6, -2.7], 0.15), bar([0, 6, -2.9], [0, 6, 2.9], 0.12), bar([0, 4.9, -2.7], [0, 4.9, 2.7], 0.07)]), post));
    const m = new THREE.MeshBasicMaterial({ map: banner(text, finish, finish ? '#ffce1f' : '#c21c12'), side: THREE.DoubleSide, color: '#d8d8d8' });
    // turned a little so the words face the camera
    const b = mesh(new THREE.BoxGeometry(5.3, 1.02, 0.08), m, [-0.12, 5.46, 0]);
    b.rotation.y = -Math.PI / 2;
    g.add(b);
    this.at(g, s);
    this.flags.push(m);
  }
  check(i: number) { this.flags[i - 1]?.color.set('#7dff8a'); }

  /** Puts everything where it is at map time t. */
  update(t: number, dt: number) {
    for (const f of this.moves) f(t, dt);
    const { track } = this.world;
    const o = new THREE.Object3D();
    track.coins.forEach((c, i) => {
      if (this.ride.got[i]) this.coinAge[i] += dt * 4;
      const a = this.coinAge[i];
      o.position.set(c.x, c.y + a * 1.6, c.z);
      o.rotation.y = t * 3 + c.x * 0.2 + a * 6;
      o.scale.setScalar(Math.max(0.0001, 1 - a));
      o.updateMatrix();
      this.coins.setMatrixAt(i, o.matrix);
    });
    this.coins.instanceMatrix.needsUpdate = true;

    const s = this.ride.st;
    this.boulder.visible = s.chase >= 0;
    if (s.chase >= 0) {
      const y = this.ride.boulderY(s.bx);
      const road = this.ride.below(s.bx, 99);
      this.boulder.position.set(s.bx, y + BOULDER_R * 0.95, road ? road.z : this.boulder.position.z);
      const d = s.bx - this.lastBx;
      if (Math.abs(d) < 3) this.stone.rotation.z -= d / BOULDER_R;
      const hurt = 1 - s.hits / track.chases[s.chase].hits;
      this.cracks.color.setRGB(3 * hurt, 0.9 * hurt, 0.2 * hurt);
      this.cracks.visible = hurt > 0;
      if (road && dt > 0) for (let i = 0; i < 2; i++) this.fx.add({ x: s.bx - 0.6 + Math.random(), y: y + 0.2, z: road.z + (Math.random() - 0.5) * 3, vx: 2, vy: 1.5 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.9, size: 0.7, grow: 1.8, color: new THREE.Color(this.world.theme.road), alpha: 0.4, drag: 1 });
      this.lastBx = s.bx;
    }
    this.tnts.forEach((q, i) => {
      q.visible = !(s.took & (1 << i));
      q.rotation.y = t * 1.6;
      q.position.y = track.tnt[i].y + 1.15 + Math.sin(t * 3 + i) * 0.12;
    });
    this.dropped.visible = s.drop >= 0;
    if (s.drop >= 0) {
      const road = this.ride.below(s.drop, 99);
      this.dropped.position.set(s.drop, (road ? road.y : 3) + 0.25, road ? road.z : 0);
      if (dt > 0) this.fx.add({ x: s.drop + 0.35, y: this.dropped.position.y + 0.55, z: this.dropped.position.z, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.3, size: 0.13, color: new THREE.Color(6, 4, 1.4), glow: true, fall: 8 });
    }
    this.gates.forEach((q, i) => {
      const open = !!(s.won & (1 << i));
      const y = this.ride.below(track.chases[i].x1 + 1, 99)?.y ?? 0;
      q.position.y += ((open ? y - 6.4 : y) - q.position.y) * Math.min(1, dt * 3.5);
    });
  }
}

function tnt() {
  const g = new THREE.Group();
  const red = mat('#c4180f', 'leather', { roughness: 0.6 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI * 2;
    const [x, z] = i === 6 ? [0, 0] : [Math.cos(a) * 0.2, Math.sin(a) * 0.2];
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.72, 14), red, [x, 0, z]));
    g.add(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.74, 14), mat('#d9b98a', null), [x, 0, z]));
  }
  for (const y of [0.17, -0.17]) g.add(mesh(new THREE.TorusGeometry(0.31, 0.03, 8, 24).rotateX(Math.PI / 2), mat('#1b1b1b', 'cloth'), [0, y, 0]));
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.36, 0], [0.05, 0.55, 0], [0.25, 0.62, 0], [0.34, 0.52, 0]].map((p) => new THREE.Vector3(...(p as V3)))), 14, 0.018, 6), mat('#e8dfc6', null)));
  return g;
}

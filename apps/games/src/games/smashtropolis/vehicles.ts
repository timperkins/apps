// The army vehicles a player can drive: their numbers, 3D models and menu pictures.
import * as THREE from 'three';

export type VehicleKind = 'tank' | 'heli' | 'jet';

export interface VehicleDef {
  id: VehicleKind;
  name: string;
  blurb: string;
  fire: string;
  special: string;
  color: string;
  hp: number;
  speed: number;
  power: number;
}

export const VEHICLES: VehicleDef[] = [
  {
    id: 'tank',
    name: 'Tank',
    blurb: 'Drives on the roads and blasts monsters with its big cannon. Tough, but buildings get in the way.',
    fire: 'Cannon shell (aims at the nearest monster by itself)',
    special: 'Big Barrage: fires 6 shells in a row.',
    color: '#4f8a3a',
    hp: 90,
    speed: 0.7,
    power: 1.1,
  },
  {
    id: 'heli',
    name: 'Helicopter',
    blurb: 'Flies over the buildings and fires homing missiles. Fast and handy.',
    fire: 'Homing missile',
    special: 'Missile Storm: 8 missiles at once.',
    color: '#3a7ad8',
    hp: 70,
    speed: 1,
    power: 1,
  },
  {
    id: 'jet',
    name: 'Jet',
    blurb: 'Super fast and never stops flying. Swoop over monsters and drop bombs.',
    fire: 'Bomb',
    special: 'Carpet Bomb: 12 bombs in a line.',
    color: '#c8c8d8',
    hp: 55,
    speed: 1.4,
    power: 1.3,
  },
];

export interface VehicleModel {
  root: THREE.Group;
  turret: THREE.Object3D | null;
  rotor: THREE.Object3D | null;
  mats: THREE.MeshStandardMaterial[];
}

function mat(color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2, flatShading: true, ...extra });
}
function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

/** A player's vehicle, a bit bigger than the army's own and with a stripe in the player's colour. */
export function buildVehicle(def: VehicleDef, stripe: string): VehicleModel {
  const root = new THREE.Group();
  const mats: THREE.MeshStandardMaterial[] = [];
  const M = (c: string, e: Partial<THREE.MeshStandardMaterialParameters> = {}) => { const m = mat(c, e); mats.push(m); return m; };
  const body = M(def.color), dark = M('#2a2e34'), band = M(stripe, { emissive: new THREE.Color(stripe), emissiveIntensity: 0.35 });
  const glass = M('#8fd0ff', { metalness: 0.5, roughness: 0.2 });
  if (def.id === 'tank') {
    root.add(mesh(new THREE.BoxGeometry(3.6, 1.4, 5), body, 0, 1.3, 0));
    root.add(mesh(new THREE.BoxGeometry(3.7, 0.35, 5.1), band, 0, 1.9, 0));
    for (const s of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.9, 1.2, 5.4), dark, s * 1.95, 0.7, 0));
    const tur = new THREE.Group();
    tur.position.y = 2.4;
    tur.add(mesh(new THREE.BoxGeometry(2.2, 1.1, 2.4), body));
    tur.add(mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.6, 7).rotateX(Math.PI / 2).translate(0, 0.1, 2), dark));
    tur.add(mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), band, 0, 0.8, -0.4));
    root.add(tur);
    return { root, turret: tur, rotor: null, mats };
  }
  if (def.id === 'heli') {
    const b = mesh(new THREE.SphereGeometry(1.6, 10, 8), body);
    b.scale.set(1, 0.9, 1.5);
    root.add(b);
    const g = mesh(new THREE.SphereGeometry(1.6, 10, 8), glass, 0, 0.25, 1.5);
    g.scale.set(0.7, 0.6, 0.6);
    root.add(g);
    root.add(mesh(new THREE.BoxGeometry(0.45, 0.45, 4.6).translate(0, 0.2, -3.4), body));
    root.add(mesh(new THREE.BoxGeometry(0.2, 1.4, 0.9), band, 0, 0.7, -5.4));
    root.add(mesh(new THREE.BoxGeometry(3.3, 0.3, 0.5), band, 0, 0, 0.4));
    for (const s of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.15, 0.15, 3.2), dark, s * 1.1, -1.5, 0));
    const rotor = new THREE.Group();
    rotor.position.y = 1.7;
    rotor.add(mesh(new THREE.BoxGeometry(8, 0.1, 0.45), dark));
    rotor.add(mesh(new THREE.BoxGeometry(8, 0.1, 0.45), dark).rotateY(Math.PI / 2));
    root.add(rotor);
    return { root, turret: null, rotor, mats };
  }
  root.add(mesh(new THREE.ConeGeometry(1, 8, 7).rotateX(Math.PI / 2), body));
  const w = mesh(new THREE.BoxGeometry(8, 0.22, 2.4), body, 0, 0, -0.8);
  root.add(w);
  for (const s of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.6, 0.25, 2.5), band, s * 3.7, 0.02, -0.8));
  root.add(mesh(new THREE.BoxGeometry(0.22, 1.8, 1.5), band, 0, 0.9, -3));
  const c = mesh(new THREE.SphereGeometry(0.6, 8, 6), glass, 0, 0.5, 1);
  c.scale.set(0.8, 0.7, 1.6);
  root.add(c);
  return { root, turret: null, rotor: null, mats };
}

/** Little SVG pictures for the menu cards. */
export function vehiclePortrait(id: string): string {
  if (id === 'tank') {
    return `<svg viewBox="0 0 100 100"><g stroke="#10180c" stroke-width="2.5" stroke-linejoin="round">
      <rect x="44" y="34" width="44" height="7" rx="3" fill="#2a2e34"/>
      <rect x="30" y="30" width="26" height="18" rx="5" fill="#4f8a3a"/>
      <rect x="14" y="46" width="72" height="18" rx="5" fill="#4f8a3a"/><rect x="14" y="46" width="72" height="5" fill="#ffe066"/>
      <rect x="10" y="62" width="80" height="16" rx="8" fill="#2a2e34"/>
      <g fill="#6a6e74"><circle cx="22" cy="70" r="4"/><circle cx="36" cy="70" r="4"/><circle cx="50" cy="70" r="4"/><circle cx="64" cy="70" r="4"/><circle cx="78" cy="70" r="4"/></g></g></svg>`;
  }
  if (id === 'heli') {
    return `<svg viewBox="0 0 100 100"><g stroke="#0c1424" stroke-width="2.5" stroke-linejoin="round">
      <rect x="10" y="22" width="80" height="5" rx="2" fill="#2a2e34"/><rect x="47" y="25" width="6" height="12" fill="#2a2e34"/>
      <path d="M58 52 L92 46 L92 54 L58 60z" fill="#3a7ad8"/><rect x="86" y="38" width="6" height="16" fill="#ffe066"/>
      <ellipse cx="44" cy="54" rx="26" ry="18" fill="#3a7ad8"/><path d="M22 52a22 14 0 0 1 22-12v14z" fill="#8fd0ff"/>
      <path d="M26 78h40M34 72v6M56 72v6" fill="none"/></g></svg>`;
  }
  return `<svg viewBox="0 0 100 100"><g stroke="#14141c" stroke-width="2.5" stroke-linejoin="round">
    <path d="M50 8 L58 40 L92 62 L92 70 L58 60 L56 82 L66 90 L66 94 L34 94 L34 90 L44 82 L42 60 L8 70 L8 62 L42 40z" fill="#c8c8d8"/>
    <path d="M8 62 L20 55 L20 66z M92 62 L80 55 L80 66z" fill="#ffe066"/>
    <ellipse cx="50" cy="32" rx="4" ry="9" fill="#8fd0ff"/></g></svg>`;
}

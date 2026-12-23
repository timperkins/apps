// Who looks like what.
import * as THREE from 'three';
import { ARMOR, GUNS, type Boss, type FoeKind } from './data';
import { Beast, Slug, type BeastLook, type Body } from './creatures';
import { makeGun, Rig, type Look } from './models';

export function hunterLook(armor: number): Look {
  const a = ARMOR[armor];
  return { kind: 'human', scale: 1, main: a.cloth, dark: a.dark, trim: a.plate, helmet: a.plate, stripe: a.stripe, eye: a.visor, armor: true, shine: 0.75 + armor * 0.06, bulk: 1.06 };
}
export function makeHunter(armor: number, gun: number): Rig {
  const r = new Rig(hunterLook(armor));
  arm(r, gun);
  return r;
}
/** Puts a gun in the hand, or one in each. */
export function arm(r: Rig, gun: number) {
  for (const h of [r.handL, r.handR]) h.getObjectByName('gun')?.removeFromParent();
  const g = GUNS[gun];
  r.hold = g.hold;
  for (const h of g.hold === 'two' ? [r.handR, r.handL] : [r.handR]) {
    const m = makeGun(g.color, gun);
    m.name = 'gun';
    h.add(m);
  }
}

const LIZARD: Look = { kind: 'human', scale: 0.98, main: '#5b4a36', dark: '#33291f', trim: '#7d6a4a', skin: '#6f8f3a', eye: '#ffd21a', hood: '#4a3b2b' };
const RIDER: Look = { ...LIZARD, scale: 0.8, main: '#7a3a26', hood: '#5c2a1c', skin: '#8f7a3a' };
const ROBOTS: Look[] = [
  { kind: 'robot', scale: 0.98, main: '#9a5a34', dark: '#3d2a20', trim: '#7a4024', eye: '#ff2416' },
  { kind: 'robot', scale: 1.02, main: '#8a6a52', dark: '#352a26', trim: '#9c4a26', eye: '#ff2416', bulk: 1.12 },
];
const BEASTS: BeastLook[] = [
  { hide: '#8a6a4c', plate: '#5c4636', horn: '#d8c8a4', eye: '#ffb01e', scale: 0.92, rider: RIDER },
  { hide: '#6f7a86', plate: '#3f4a58', horn: '#e4e0d4', eye: '#7adfff', scale: 0.92, rider: { ...RIDER, main: '#40566e', hood: '#33475c', skin: '#7f9a8a' } },
  { hide: '#5e7a48', plate: '#3b4a30', horn: '#d6cf9c', eye: '#ffe01e', scale: 0.92, rider: { ...RIDER, main: '#4f5a2e', hood: '#3f4a26' } },
  { hide: '#5a3a34', plate: '#2c2020', horn: '#d08a4a', eye: '#ff5a1e', scale: 0.95, rider: { ...RIDER, main: '#3a2422', hood: '#2a1a1a', skin: '#a0502e' } },
  { hide: '#7a5a96', plate: '#46326a', horn: '#d8c0ff', eye: '#ff7ae0', scale: 0.95, rider: { ...RIDER, main: '#4a3a6e', hood: '#3a2c5a', skin: '#8a7ab8' } },
  { hide: '#8a5a44', plate: '#c08a30', horn: '#f0e0b8', eye: '#ff3a1e', scale: 1, rider: { ...RIDER, main: '#5a1c2a', hood: '#4a1420' } },
];

const gunFor = (color: string, kind = 0) => {
  const g = makeGun(color, kind);
  g.name = 'gun';
  return g;
};

export function foeBody(kind: FoeKind, planet: number): Body {
  if (kind === 'beast') return new Beast(BEASTS[planet % BEASTS.length]);
  const r = new Rig(kind === 'robot' ? ROBOTS[Math.random() < 0.5 ? 0 : 1] : LIZARD);
  r.handR.add(gunFor(kind === 'robot' ? '#ff4a2a' : '#b8ff4a'));
  return r;
}

export function bossBody(b: Boss): Body {
  if (b.body === 'glub') return new Slug(1.05);
  if (b.body === 'tusk') return new Beast({ hide: '#c6d4de', plate: '#5f7c96', horn: '#eef6ff', eye: '#5ae0ff', scale: 1.75 });
  const looks: Record<string, [Look, number, boolean]> = {
    rustjaw: [{ kind: 'robot', scale: 1.8, main: '#a5542a', dark: '#33231c', trim: '#6e3a22', eye: '#ff1e10', bulk: 1.35, spikes: '#8d7a6a', horns: 2 }, 2, false],
    viss: [{ kind: 'human', scale: 1.5, main: '#2f4a2a', dark: '#1c2a1a', trim: '#b89a3a', skin: '#4fae3a', eye: '#ffe600', hood: '#22381f', crown: '#e0b040', cape: '#26401f' }, 0, true],
    cinder: [{ kind: 'human', scale: 1.3, main: '#2a1a18', dark: '#141012', trim: '#2c2a30', helmet: '#25232a', stripe: '#ff5a14', eye: '#ff7a1e', armor: true, shine: 0.8, bulk: 1.18 }, 3, false],
    zik: [{ kind: 'robot', scale: 1.45, main: '#3f7f96', dark: '#182630', trim: '#8adfff', eye: '#4adfff', bulk: 1.1, horns: 2 }, 2, false],
    zak: [{ kind: 'robot', scale: 1.45, main: '#8f3f7c', dark: '#2a1828', trim: '#ff9ae0', eye: '#ff5ad0', bulk: 1.25, spikes: '#e0a8d0' }, 0, true],
    guard: [{ kind: 'robot', scale: 2, main: '#4a4650', dark: '#1a1820', trim: '#d8a63a', eye: '#ffb02e', bulk: 1.45, spikes: '#d8a63a', crown: undefined }, 3, false],
  };
  const [look, gun, two] = looks[b.body];
  const r = new Rig(look);
  r.hold = two ? 'two' : gun >= 2 ? 'long' : 'one';
  r.handR.add(gunFor(b.color, gun));
  if (two) r.handL.add(gunFor(b.color, gun));
  return r;
}

/** Where the bolts come out. */
export function muzzle(b: Body, out: THREE.Vector3): THREE.Vector3 {
  if (b instanceof Rig) {
    const g = b.handR.getObjectByName('gun');
    if (g) return g.localToWorld(out.set(0, 0.05, 0.6));
  }
  return b.root.localToWorld(out.set(0, b instanceof Slug ? 3 : 1.2, b instanceof Slug ? 1.2 : 1.6));
}

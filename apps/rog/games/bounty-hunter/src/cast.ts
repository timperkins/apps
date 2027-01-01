// Who looks like what.
import * as THREE from 'three';
import { ARMOR, GUNS, type Boss, type FoeKind } from './data';
import { Beast, Crawler, Slug, type BeastLook, type Body } from './creatures';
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

const LIZARD: Look = { kind: 'human', scale: 0.98, main: '#2a2426', dark: '#151214', trim: '#4f4438', skin: '#9fab8c', eye: '#d8ff2a', hood: '#1d191d', creepy: true };
const RIDER: Look = { ...LIZARD, scale: 0.8, main: '#3a1c18', hood: '#2a1412', skin: '#a8a08a' };
const ROBOTS: Look[] = [
  { kind: 'robot', scale: 0.98, main: '#4a3830', dark: '#1a1616', trim: '#5a3222', eye: '#ff2416', skull: '#b3a88c', creepy: true },
  { kind: 'robot', scale: 1.02, main: '#34343a', dark: '#141416', trim: '#5e2c1c', eye: '#ff2416', bulk: 1.12, skull: '#948a74', creepy: true },
];
const BEASTS: BeastLook[] = [
  { hide: '#33292a', plate: '#a89c82', horn: '#c8bc9c', eye: '#ff3a14', scale: 0.95, rider: RIDER },
  { hide: '#3a4450', plate: '#a8b4bc', horn: '#dce4e8', eye: '#6ae4ff', scale: 0.95, rider: { ...RIDER, main: '#1e2c3a', hood: '#16202c' } },
  { hide: '#26301f', plate: '#8a906a', horn: '#b8b488', eye: '#c8ff1e', scale: 0.95, rider: { ...RIDER, main: '#262c18', hood: '#1a2012' } },
  { hide: '#241a1a', plate: '#6a4a3c', horn: '#a86a3c', eye: '#ff4a0e', scale: 0.98, rider: { ...RIDER, main: '#2a1614', hood: '#1a0e0e', skin: '#a0705c' } },
  { hide: '#30243e', plate: '#8a78a8', horn: '#c0a8e0', eye: '#ff4ad8', scale: 0.98, rider: { ...RIDER, main: '#281e3c', hood: '#1c142c', skin: '#a8a0b8' } },
  { hide: '#2c1c1e', plate: '#a8803c', horn: '#d8c89c', eye: '#ff1e0e', scale: 1.02, rider: { ...RIDER, main: '#3a0e1a', hood: '#240810' } },
];

const CRAWL = ['#a8968a', '#a4b4c4', '#94a486', '#8a5c50', '#a494b8', '#a88490'];
const gunFor = (color: string, kind = 0) => {
  const g = makeGun(color, kind);
  g.name = 'gun';
  return g;
};

export function foeBody(kind: FoeKind, planet: number): Body {
  if (kind === 'beast') return new Beast(BEASTS[planet % BEASTS.length]);
  // most of the lizards are something worse
  if (kind === 'lizard' && Math.random() < 0.65) return new Crawler(CRAWL[planet % CRAWL.length], '#e8ff6a');
  const r = new Rig(kind === 'robot' ? ROBOTS[Math.random() < 0.5 ? 0 : 1] : LIZARD);
  r.handR.add(gunFor(kind === 'robot' ? '#ff4a2a' : '#b8ff4a'));
  return r;
}

export function bossBody(b: Boss): Body {
  if (b.body === 'glub') return new Slug(1.25);
  if (b.body === 'tusk') return new Beast({ hide: '#262629', plate: '#b8c0c4', horn: '#eef6ff', eye: '#5ae0ff', scale: 2.05 });
  const looks: Record<string, [Look, number, boolean]> = {
    rustjaw: [{ kind: 'robot', scale: 2.15, main: '#5e3424', dark: '#1c1412', trim: '#43221a', eye: '#ff1e10', bulk: 1.35, spikes: '#a89c84', horns: 4, skull: '#c4b894', headScale: 1.25, creepy: true }, 2, false],
    viss: [{ kind: 'human', scale: 1.8, main: '#18201a', dark: '#0c100d', trim: '#6a5a2a', skin: '#a4bc94', eye: '#e8ff00', hood: '#0e140f', crown: '#8a7434', cape: '#101812', creepy: true }, 0, true],
    cinder: [{ kind: 'human', scale: 1.55, main: '#1a0e0e', dark: '#141012', trim: '#2c2a30', helmet: '#25232a', stripe: '#ff5a14', eye: '#ff7a1e', armor: true, shine: 0.8, bulk: 1.18, horns: 4, cape: '#1c0806' }, 3, false],
    zik: [{ kind: 'robot', scale: 1.65, main: '#1e3c4a', dark: '#0c141a', trim: '#3c7c94', eye: '#4adfff', bulk: 1.1, horns: 2, skull: '#a4bcc4', creepy: true }, 2, false],
    zak: [{ kind: 'robot', scale: 1.65, main: '#441c3c', dark: '#160c16', trim: '#8c3c78', eye: '#ff5ad0', bulk: 1.25, spikes: '#c8a0bc', skull: '#c4a4bc', creepy: true }, 0, true],
    guard: [{ kind: 'robot', scale: 2.25, main: '#2c2a32', dark: '#0e0d12', trim: '#8a6a2a', eye: '#ff7a1e', bulk: 1.45, spikes: '#a88438', skull: '#8c8270', headScale: 1.15, creepy: true }, 3, false],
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
  return b.root.localToWorld(out.set(0, b instanceof Slug ? 3 : 1.2, b instanceof Slug ? 1.2 : b instanceof Crawler ? 0.7 : 1.6));
}

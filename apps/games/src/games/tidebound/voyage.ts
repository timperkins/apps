// The second half of a Tidebound voyage: the three great sea monsters, the relics you wear on the mast, the bounty
// board, captain ranks, the kinds of shot, and what floats on the open sea. Just numbers and words (sim.ts plays them).
import { FISH } from './data';

// ---------- the great sea monsters ----------
export interface Beast { id: 'fin' | 'shell' | 'maw'; name: string; e: string; x: number; z: number; hp: number; pearl: 'hope' | 'wisdom' | 'wonder'; relic: string; coins: number; hint: string; about: string }
/** Each one sleeps in its own corner of the open sea, and each is a different kind of ship fight. */
export const BEASTS: Beast[] = [
  { id: 'fin', name: 'Thunderfin', e: '🦈', x: 250, z: 270, hp: 800, pearl: 'hope', relic: 'keep-tooth', coins: 250, hint: 'She circles, then CHARGES in a straight line. Sail across her path at full speed! After a miss she is dizzy: fire everything!', about: 'A shark as long as three ships' },
  { id: 'shell', name: 'Old Barnacle', e: '🐢', x: -260, z: -190, hp: 1000, pearl: 'wisdom', relic: 'keep-plate', coins: 250, hint: 'His face is all armor. Sail around behind him and hit the glowing crystals on his back!', about: 'A turtle who thinks he is an island' },
  { id: 'maw', name: 'The Maw', e: '🌀', x: 290, z: -470, hp: 1100, pearl: 'wonder', relic: 'keep-eye', coins: 300, hint: 'The whirlpool pulls you in. Keep full sails, and fire when the big eye opens!', about: 'A whirlpool with an eye in the middle' },
];
export const BEAST_WAKE = 130, BEAST_LOSE = 300;

// ---------- relics: keepsakes with a power ----------
/** Keepsakes from the Treasure Log hang on the mast. Each one does something for the whole ship. */
export const RELICS: Record<string, string> = {
  'keep-spyglass': 'Cannonballs hit 25% harder',
  'keep-bottle': 'The ship slowly mends herself',
  'keep-crown': 'Half again as many coins from enemies and cargo',
  'keep-comb': 'Leaks take two pushes to fix, and open half as often',
  'keep-glass': 'The ship takes 25% less damage',
  'keep-compass': 'Carry 5 treasure maps, and find more cargo',
  'keep-duck': 'Ram enemy ships! Bumping them hurts them, not you',
  'keep-shell': 'Everyone on deck slowly heals',
  'keep-tooth': 'Cannons reload a third faster (from Thunderfin)',
  'keep-plate': 'Blocks one hit every 12 seconds (from Old Barnacle)',
  'keep-eye': 'Every hit bursts and hurts enemies close by (from The Maw)',
};
/** Relics only a monster can give you: these are never buried. */
export const WON_RELICS = BEASTS.map((b) => b.relic);

// ---------- captain ranks ----------
export interface Rank { at: number; name: string; e: string; perk: string; slots: number }
export const RANKS: Rank[] = [
  { at: 0, name: 'Deckhand', e: '🧽', perk: 'Hang 1 relic on the mast', slots: 1 },
  { at: 3, name: 'Sailor', e: '⚓', perk: 'Chain shot: slows enemies down', slots: 1 },
  { at: 7, name: 'First Mate', e: '🎖️', perk: 'Hang a 2nd relic, and fire shot: burns for a while', slots: 2 },
  { at: 13, name: 'Captain', e: '🏴‍☠️', perk: 'Hang a 3rd relic, and Bram has something to give you', slots: 3 },
  { at: 22, name: 'Sea Legend', e: '👑', perk: 'Hang a 4th relic, and bounties pay double', slots: 4 },
];
export const rankOf = (renown: number) => { let r = 0; RANKS.forEach((k, i) => { if (renown >= k.at) r = i; }); return r; };

// ---------- shot ----------
export interface Shot { id: number; name: string; e: string; about: string; rank: number; dmg: number }
export const SHOTS: Shot[] = [
  { id: 0, name: 'Round shot', e: '⚫', about: 'Plain and strong', rank: 0, dmg: 1 },
  { id: 1, name: 'Chain shot', e: '⛓️', about: 'Slows an enemy for 6 seconds', rank: 1, dmg: 0.7 },
  { id: 2, name: 'Fire shot', e: '🔥', about: 'Burns an enemy for 8 seconds', rank: 2, dmg: 0.6 },
];

// ---------- the bounty board ----------
export type JobKind = 'ghost' | 'fish' | 'dig' | 'cargo' | 'claw' | 'wind' | 'race' | 'deliver';
/** s: which fish, or which dock the crate goes to. */
export interface Job { k: JobKind; n: number; need: number; s: string; pay: number }
export const JOB_ICONS: Record<JobKind, string> = { ghost: '👻', fish: '🎣', dig: '⛏️', cargo: '📦', claw: '🦀', wind: '💨', race: '🛢️', deliver: '⚓' };
export const DOCK_NAMES: Record<string, string> = { haven: 'Haven Rock', market: 'the Raft Market', coral: 'Coral Reach' };
export function jobText(j: Job): string {
  switch (j.k) {
    case 'ghost': return `Sink ${j.need} ghost ${j.need === 1 ? 'ship' : 'ships'}`;
    case 'fish': return `Catch ${j.need} ${FISH.find((f) => f.id === j.s)?.name ?? 'fish'}`;
    case 'dig': return `Dig up ${j.need} buried ${j.need === 1 ? 'treasure' : 'treasures'}`;
    case 'cargo': return `Scoop up ${j.need} floating crates`;
    case 'claw': return `Beat ${j.need} crabs or eels`;
    case 'wind': return `Ride ${j.need} wind streams`;
    case 'race': return 'Finish a Barrel Race in the top 3';
    case 'deliver': return `Bring this crate to ${DOCK_NAMES[j.s] ?? 'the dock'}`;
  }
}
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** A new job that isn't the same kind as the ones already on the board. */
export function newJob(have: Job[], rank: number, dock: string, sailed: boolean): Job {
  const kinds: JobKind[] = sailed ? ['ghost', 'fish', 'dig', 'cargo', 'claw', 'wind', 'race', 'deliver'] : ['fish', 'dig', 'deliver', 'cargo'];
  const k = pick(kinds.filter((x) => !have.some((j) => j.k === x)));
  const big = Math.min(2, Math.floor(rank / 2));
  switch (k) {
    case 'ghost': return { k, n: 0, need: 1 + big, s: '', pay: 90 + 60 * big };
    case 'fish': { const f = pick(FISH.filter((x) => (x.where === 'any' || x.where === 'warm' || x.where === 'reef') && x.id !== 'boot' && x.id !== 'goldcarp')); const need = f.rare > 6 ? 2 + big : 1; return { k, n: 0, need, s: f.id, pay: 40 + f.price * need * 2 }; }
    case 'dig': return { k, n: 0, need: 1 + big, s: '', pay: 60 + 50 * big };
    case 'cargo': return { k, n: 0, need: 4 + 2 * big, s: '', pay: 70 + 30 * big };
    case 'claw': return { k, n: 0, need: 4 + 2 * big, s: '', pay: 70 + 30 * big };
    case 'wind': return { k, n: 0, need: 3 + big, s: '', pay: 60 + 25 * big };
    case 'race': return { k, n: 0, need: 1, s: '', pay: 90 };
    case 'deliver': return { k, n: 0, need: 1, s: pick(Object.keys(DOCK_NAMES).filter((d) => d !== dock)), pay: 110 + 20 * big };
  }
}
export function cleanJob(x: unknown): Job | null {
  const j = x as Partial<Job> | null;
  if (!j || typeof j !== 'object' || !(String(j.k) in JOB_ICONS)) return null;
  const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
  const out: Job = { k: j.k as JobKind, n: n(j.n, 0, 99), need: n(j.need, 1, 20), s: String(j.s ?? ''), pay: n(j.pay, 0, 1000) };
  if (out.k === 'fish' && !FISH.some((f) => f.id === out.s)) return null;
  if (out.k === 'deliver' && !DOCK_NAMES[out.s]) return null;
  return out;
}

// ---------- on the open sea ----------
/** 0 a crate, 1 a barrel with a map in it, 2 a wind stream (sail along it for a burst of speed). */
export const FLOAT = { crate: 0, bottle: 1, wind: 2 } as const;
export const FL = 5; // numbers per floating thing in a snapshot

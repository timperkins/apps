// Works out what a player's two buttons would do right now. The host uses it to run the game;
// every device uses it to show the "[E] pick up Mia" hints.
import {
  BIN,
  BOTTLE,
  CRATE,
  CRIBS,
  DESK,
  PHONE,
  REACH,
  RIVAL_WINDOW,
  TABLES,
  GUARD,
  RIVAL_DOOR,
  RIVAL_FRONT_WINDOW,
} from './constants';
import type { Baby, GameState, Player } from './types';

export type GrabTarget =
  | { kind: 'pickBaby'; id: number }
  | { kind: 'pickThing'; id: number }
  | { kind: 'crib'; crib: number; transfer: boolean }
  | { kind: 'table'; table: number }
  | { kind: 'handover'; parentId: number }
  | { kind: 'receive'; parentId: number }
  | { kind: 'steal'; index: number }
  | { kind: 'bribe' }
  | { kind: 'bin' }
  | { kind: 'drop' };

export type UseTarget =
  | { kind: 'feed'; babyId: number }
  | { kind: 'phone' }
  | { kind: 'window' }
  | { kind: 'lock' }
  | { kind: 'bottle' }
  | { kind: 'change'; table: number }
  | { kind: 'rock'; babyId: number }
  | { kind: 'mop'; messId: number }
  | { kind: 'crate' }
  | { kind: 'pat'; babyId: number };

// Where tonight's way in is.
export function entrySpot(s: GameState): { x: number; y: number } {
  if (s.entry === 'side') return RIVAL_WINDOW;
  if (s.entry === 'front') return { x: RIVAL_FRONT_WINDOW.x, y: RIVAL_FRONT_WINDOW.y + 14 };
  if (s.entry === 'guard') return GUARD;
  return { x: RIVAL_DOOR.x, y: RIVAL_DOOR.y + 14 };
}

export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

const near = (p: Player, o: { x: number; y: number }, reach = REACH) => dist(p.x, p.y, o.x, o.y) <= reach;

export function babyPos(s: GameState, b: Baby): { x: number; y: number } {
  if (b.at === 'held' && b.heldBy && s.players[b.heldBy]) {
    const p = s.players[b.heldBy];
    return { x: p.x, y: p.y - 4 };
  }
  if (b.at === 'crib') return CRIBS[b.crib];
  if (b.at === 'table') return { x: TABLES[b.table].x, y: TABLES[b.table].y + 4 };
  return { x: b.x, y: b.y };
}

export const isPresent = (b: Baby) => b.at === 'floor' || b.at === 'held' || b.at === 'crib' || b.at === 'table';
export const isHungry = (b: Baby) => b.hunger >= 1;
export const isDirty = (b: Baby) => b.dirty >= 1;
export const isTired = (b: Baby) => b.tired >= 1 && !b.asleep;

// Parents at the desk: the first two in line can hand a baby over, the first three can take one.
export function lineParents(s: GameState) {
  return s.parents.filter((p) => p.state === 'queue' || p.state === 'waitBaby');
}

export function grabTarget(s: GameState, p: Player): GrabTarget | null {
  if (p.mini) return null;
  if (s.phase === 'heist') {
    if (p.stole) return null;
    let best: GrabTarget | null = null;
    let bestD = REACH;
    s.pedestals.forEach((ped, i) => {
      const d = dist(p.x, p.y, ped.x, ped.y);
      if (!ped.takenBy && d < bestD) {
        bestD = d;
        best = { kind: 'steal', index: i };
      }
    });
    if (best) return best;
    // Guard nights: the guard can be bought off with a toy for his kid.
    const h = p.holding;
    if (s.entry === 'guard' && !s.windowBroken && h?.kind === 'toy' && near(p, GUARD, REACH + 10)) return { kind: 'bribe' };
    if (h) return { kind: 'drop' };
    for (const t of s.things) {
      const d = dist(p.x, p.y, t.x, t.y);
      if (t.kind === 'toy' && d < bestD) {
        bestD = d;
        best = { kind: 'pickThing', id: t.id };
      }
    }
    return best;
  }
  const h = p.holding;
  if (h?.kind === 'baby') {
    const baby = s.babies.find((b) => b.id === h.id);
    if (near(p, DESK, REACH + 14)) {
      const parent = lineParents(s)
        .slice(0, 3)
        .find((q) => q.kind === 'pick' && q.babyId === h.id && q.state === 'waitBaby');
      if (parent) return { kind: 'handover', parentId: parent.id };
    }
    for (let i = 0; i < TABLES.length; i++) {
      if (s.tables[i] === null && near(p, TABLES[i])) return { kind: 'table', table: i };
    }
    let best = -1;
    let bestD = Infinity;
    CRIBS.forEach((c, i) => {
      const d = dist(p.x, p.y, c.x, c.y);
      if (s.cribs[i] === null && d < REACH && d < bestD) {
        best = i;
        bestD = d;
      }
    });
    if (best >= 0) return { kind: 'crib', crib: best, transfer: !!baby?.asleep };
    return { kind: 'drop' };
  }
  if (h?.kind === 'toy') {
    if (near(p, BIN, REACH + 6)) return { kind: 'bin' };
    // One hand is still free: scoop up a second toy.
    if (!h.second) {
      let best: GrabTarget | null = null;
      let bestD = REACH;
      for (const t of s.things) {
        const d = dist(p.x, p.y, t.x, t.y);
        if (t.kind === 'toy' && d < bestD) {
          bestD = d;
          best = { kind: 'pickThing', id: t.id };
        }
      }
      if (best) return best;
    }
    return { kind: 'drop' };
  }
  if (h?.kind === 'bottle') return { kind: 'drop' };

  // Empty hands: take a baby from a parent at drop-off, or the nearest baby or thing on the floor.
  if (near(p, DESK, REACH + 14)) {
    const parent = lineParents(s)
      .slice(0, 2)
      .find((q) => q.kind === 'drop' && q.state === 'queue');
    if (parent) return { kind: 'receive', parentId: parent.id };
  }
  let target: GrabTarget | null = null;
  let bestD = REACH;
  for (const b of s.babies) {
    if (b.at !== 'floor' && b.at !== 'table' && b.at !== 'crib') continue;
    const pos = babyPos(s, b);
    const d = dist(p.x, p.y, pos.x, pos.y);
    if (d < bestD) {
      bestD = d;
      target = { kind: 'pickBaby', id: b.id };
    }
  }
  for (const t of s.things) {
    const d = dist(p.x, p.y, t.x, t.y) + 4; // babies win ties
    if (d < bestD) {
      bestD = d;
      target = { kind: 'pickThing', id: t.id };
    }
  }
  return target;
}

export function useTarget(s: GameState, p: Player): UseTarget | null {
  if (p.mini) return null;
  if (s.phase === 'heist') {
    if (s.windowBroken) return null;
    const spot = entrySpot(s);
    if (s.entry === 'guard' || dist(p.x, p.y, spot.x, spot.y) >= REACH + 6) return null;
    return s.entry === 'lock' ? { kind: 'lock' } : { kind: 'window' };
  }
  const h = p.holding;
  if (h?.kind === 'bottle') {
    let best: UseTarget | null = null;
    let bestD = REACH + 6;
    for (const b of s.babies) {
      if (!isPresent(b) || !isHungry(b) || b.asleep) continue;
      const pos = babyPos(s, b);
      const d = b.heldBy === p.id ? 0 : dist(p.x, p.y, pos.x, pos.y);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'feed', babyId: b.id };
      }
    }
    if (best) return best;
  }
  if (s.phone.ringing && near(p, PHONE)) return { kind: 'phone' };
  if (!h && near(p, BOTTLE)) return { kind: 'bottle' };
  if (!h) {
    for (let i = 0; i < TABLES.length; i++) {
      const id = s.tables[i];
      if (id === null || !near(p, TABLES[i])) continue;
      const b = s.babies.find((x) => x.id === id);
      if (b && isDirty(b)) return { kind: 'change', table: i };
    }
  }
  if (h?.kind === 'baby') return { kind: 'rock', babyId: h.id };
  let mess: UseTarget | null = null;
  let bestD = REACH - 6;
  for (const m of s.messes) {
    const d = dist(p.x, p.y, m.x, m.y);
    if (d < bestD) {
      bestD = d;
      mess = { kind: 'mop', messId: m.id };
    }
  }
  if (mess) return mess;
  if (s.crate.present && near(p, CRATE)) return { kind: 'crate' };
  if (!h) {
    for (const b of s.babies) {
      if ((b.at === 'floor' || b.at === 'crib' || b.at === 'table') && b.cry > 0.05 && near(p, babyPos(s, b))) {
        return { kind: 'pat', babyId: b.id };
      }
    }
  }
  return null;
}

export function babyName(s: GameState, id: number): string {
  return s.babies.find((b) => b.id === id)?.name ?? 'baby';
}

export function grabLabel(s: GameState, t: GrabTarget | null, p: Player): string {
  if (!t) return '';
  switch (t.kind) {
    case 'pickBaby':
      return `Pick up ${babyName(s, t.id)}`;
    case 'pickThing': {
      const thing = s.things.find((x) => x.id === t.id);
      if (p.holding?.kind === 'toy') return 'Grab a 2nd toy';
      return thing?.kind === 'bottle' ? 'Pick up bottle' : 'Pick up toy';
    }
    case 'crib':
      return t.transfer ? 'Lower into crib' : 'Put in crib';
    case 'table':
      return 'Put on changing table';
    case 'handover':
      return 'Hand to parent';
    case 'receive': {
      const parent = s.parents.find((q) => q.id === t.parentId);
      return `Take ${parent ? babyName(s, parent.babyId) : 'baby'}`;
    }
    case 'steal':
      return 'Steal it!';
    case 'bribe':
      return 'Bribe the guard';
    case 'bin':
      return 'Toss in toy bin';
    case 'drop':
      return p.holding?.kind === 'baby' ? 'Put down' : 'Drop';
  }
}

export function useLabel(s: GameState, t: UseTarget | null): string {
  if (!t) return '';
  switch (t.kind) {
    case 'feed':
      return `Feed ${babyName(s, t.babyId)}`;
    case 'phone':
      return 'Answer phone';
    case 'window':
      return 'Break the window';
    case 'lock':
      return 'Pick the lock';
    case 'bottle':
      return s.formula > 0 ? 'Make a bottle' : 'Out of formula!';
    case 'change':
      return s.diapers > 0 ? 'Change diaper' : 'Out of diapers!';
    case 'rock': {
      const b = s.babies.find((x) => x.id === t.babyId);
      if (b && isTired(b) && b.cry < 0.3) return 'Rock to sleep';
      return b?.asleep ? 'Keep rocking' : 'Soothe';
    }
    case 'mop':
      return 'Clean mess';
    case 'crate':
      return 'Unpack delivery';
    case 'pat':
      return `Pat ${babyName(s, t.babyId)}`;
  }
}

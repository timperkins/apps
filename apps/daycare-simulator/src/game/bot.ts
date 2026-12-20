// A simple greedy worker used by the tests (and the balance script) to play whole days
// without a browser. `skill` is the chance it wins each mini-game.
import { babyPos, isDirty, isHungry, isTired, lineParents } from './actions';
import { BIN, BOTTLE, CRATE, CRIBS, DESK, PHONE, TABLES } from './constants';
import { ITEM_IDS } from './items';
import { addPlayer, createState, grab, miniResult, setInput, setReady, startGame, step, steal, type Rand } from './sim';
import type { GameState, Player } from './types';

interface Goal {
  key: string;
  x: number;
  y: number;
  act: 'grab' | 'press' | 'hold';
}

const claimed = new Map<string, string>();

function goalFor(s: GameState, p: Player): Goal | null {
  const free = (key: string) => !claimed.has(key) || claimed.get(key) === p.id;
  const h = p.holding;
  if (h?.kind === 'bottle') {
    const b = s.babies.find(
      (x) => isHungry(x) && !x.asleep && (x.at === 'floor' || x.at === 'crib' || x.at === 'table' || x.heldBy === p.id),
    );
    if (b) {
      const pos = babyPos(s, b);
      return { key: `feed${b.id}`, ...pos, act: 'hold' };
    }
    return null;
  }
  if (h?.kind === 'toy') return { key: 'bin', ...BIN, act: 'grab' };
  if (h?.kind === 'baby') {
    const b = s.babies.find((x) => x.id === h.id)!;
    if (lineParents(s).some((q) => q.state === 'waitBaby' && q.babyId === b.id)) return { key: 'desk', ...DESK, act: 'grab' };
    if (b.asleep) {
      const crib = s.cribs.findIndex((c) => c === null);
      if (crib >= 0) return { key: `crib${crib}`, ...CRIBS[crib], act: 'grab' };
    }
    if (isDirty(b)) {
      const t = s.tables.findIndex((c) => c === null);
      if (t >= 0) return { key: `table${t}`, ...TABLES[t], act: 'grab' };
    }
    if (isTired(b) || b.cry > 0.2) return { key: `rock${b.id}`, x: p.x, y: p.y, act: 'hold' };
    return { key: `drop${b.id}`, x: p.x, y: p.y, act: 'grab' };
  }
  if (s.phone.ringing && free('phone')) return { key: 'phone', ...PHONE, act: 'hold' };
  const talk = lineParents(s)
    .slice(0, 2)
    .find((q) => q.state === 'queue' && q.talksLeft > 0 && (!q.talking || q.talking === p.id));
  if (talk && free(`talk${talk.id}`)) return { key: `talk${talk.id}`, ...DESK, act: 'press' };
  const wanted = lineParents(s)
    .slice(0, 3)
    .find((q) => q.state === 'waitBaby');
  if (wanted) {
    const b = s.babies.find((x) => x.id === wanted.babyId);
    if (b && b.at !== 'held' && free(`get${b.id}`)) return { key: `get${b.id}`, ...babyPos(s, b), act: 'grab' };
  }
  for (let i = 0; i < TABLES.length; i++) {
    const b = s.babies.find((x) => x.id === s.tables[i]);
    if (b && isDirty(b)) {
      const helpers = [...claimed.entries()].filter(([k, v]) => k.startsWith(`change${i}`) && v !== p.id).length;
      if (helpers < (b.blowout ? 2 : 1)) {
        claimed.set(`change${i}:${p.id}`, p.id);
        return { key: `change${i}:${p.id}`, ...TABLES[i], act: 'hold' };
      }
    }
  }
  for (const b of s.babies) {
    if (b.at === 'floor' && isDirty(b) && free(`get${b.id}`)) return { key: `get${b.id}`, x: b.x, y: b.y, act: 'grab' };
  }
  const bottlesInFlight =
    Object.values(s.players).filter((x) => x.holding?.kind === 'bottle' || x.mini?.kind === 'bottle').length +
    [...claimed.keys()].filter((k) => k.startsWith('bottle')).length;
  const hungry = s.babies.filter((b) => isHungry(b) && (b.at === 'floor' || b.at === 'crib' || b.at === 'table')).length;
  if (hungry > bottlesInFlight && s.formula > 0) return { key: `bottle:${p.id}`, ...BOTTLE, act: 'press' };
  if (s.crate.present) {
    const helpers = [...claimed.keys()].filter((k) => k.startsWith('crate')).length;
    if (helpers < 2 || claimed.get(`crate:${p.id}`)) return { key: `crate:${p.id}`, ...CRATE, act: 'hold' };
  }
  for (const b of s.babies) {
    if (b.at === 'floor' && (isTired(b) || b.cry > 0.6) && free(`get${b.id}`))
      return { key: `get${b.id}`, x: b.x, y: b.y, act: 'grab' };
  }
  const mess = s.messes.find((m) => free(`mess${m.id}`));
  if (mess) return { key: `mess${mess.id}`, x: mess.x, y: mess.y, act: 'hold' };
  const toy = s.things.find((t) => free(`thing${t.id}`));
  if (toy) return { key: `thing${toy.id}`, x: toy.x, y: toy.y, act: 'grab' };
  return null;
}

const goals = new Map<string, Goal | null>();

export function resetBots() {
  claimed.clear();
  goals.clear();
}

export function botTick(s: GameState, p: Player, skill: number, rand: Rand) {
  if (s.phase === 'review') {
    if (!p.ready) setReady(s, p.id, rand);
    return;
  }
  if (s.phase === 'heist') {
    if (!p.stole) steal(s, p.id, p.stealOptions[0] ?? ITEM_IDS[0], rand);
    return;
  }
  if (s.phase !== 'day') return;
  const m = p.mini;
  if (m) {
    const ok = rand() < skill;
    const choice = m.kind === 'talk' ? (ok ? m.options.findIndex((o) => o.q === 2) : Math.floor(rand() * 3)) : 0;
    miniResult(s, p.id, m.id, ok, choice, rand);
    return;
  }
  let g = goals.get(p.id) ?? null;
  // Re-plan often; plans go stale fast in a daycare.
  if (!g || rand() < 0.15) {
    for (const [k, v] of claimed) if (v === p.id) claimed.delete(k);
    g = goalFor(s, p);
    goals.set(p.id, g);
    if (g) claimed.set(g.key, p.id);
  }
  if (!g) {
    setInput(s, p.id, 0, 0, false, rand);
    return;
  }
  const dx = g.x - p.x;
  const dy = g.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 26) {
    setInput(s, p.id, dx / d, dy / d, false, rand);
    return;
  }
  if (g.act === 'grab') {
    setInput(s, p.id, 0, 0, false, rand);
    grab(s, p.id, rand);
    goals.set(p.id, null);
  } else if (g.act === 'press') {
    setInput(s, p.id, 0, 0, false, rand);
    setInput(s, p.id, 0, 0, true, rand);
    goals.set(p.id, null);
  } else {
    setInput(s, p.id, 0, 0, true, rand);
  }
}

export function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function playGame(players: number, skill: number, seed: number, check?: (s: GameState) => void) {
  const rand = seeded(seed);
  resetBots();
  const s = createState('p0');
  for (let i = 0; i < players; i++) addPlayer(s, `p${i}`, `Bot ${i}`, '');
  startGame(s, rand);
  const dt = 1 / 20;
  let ticks = 0;
  while (s.phase !== 'won' && s.phase !== 'closed' && ticks < 20 * 60 * 60) {
    for (const p of Object.values(s.players)) botTick(s, p, skill, rand);
    step(s, dt, rand);
    check?.(s);
    ticks++;
  }
  return s;
}

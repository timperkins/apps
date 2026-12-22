// The whole game, run by the host's device. Pure functions over GameState so it can be tested
// without a browser; every other device just draws the snapshots the host sends.
import {
  babyPos,
  grabTarget,
  isDirty,
  isHungry,
  isPresent,
  isTired,
  lineParents,
  useLabel,
  useTarget,
  dist,
  entrySpot,
} from './actions';
import {
  BABY_LOOKS,
  BOTTLE,
  CRATE,
  CRIBS,
  DAY_LENGTH,
  DAYS,
  DESK,
  DOOR,
  FLOOR,
  GRACE,
  HEIST_TIME,
  INTRO_TIME,
  LINE_Y,
  MAX_MESSES,
  MAX_TOYS,
  MINI_TIMEOUT,
  OVERTIME,
  PICKUP_START,
  NAP_TIME,
  PEDESTALS,
  PHONE,
  RIVAL_WINDOW,
  T_WINDOW,
  SPEED,
  T_CHANGE,
  T_CRATE,
  T_FEED,
  T_MOP,
  T_PHONE,
  TABLES,
  TOYS,
  WALK,
  babyCount,
  lineX,
  GUARD,
  RIVAL_DOOR,
  RIVAL_FRONT_WINDOW,
} from './constants';
import {
  BABY_NAMES,
  CALLERS,
  CONTEXT_TAUNTS,
  DROP_COMPLAINTS,
  HAPPY_PICKUP,
  HEIST_LINES,
  IMPATIENT,
  PARENT_EMOJI,
  PICK_COMPLAINTS,
  PICKUP_PROBLEMS,
  STORM_OFF,
  TAUNTS,
  VOICEMAILS,
  fill,
} from './content';
import { ITEMS, ITEM_IDS, MAX_LEVEL, level, type ItemId } from './items';
import { rateDay } from './rating';
import type { Baby, DayStats, Entry, GameState, Mini, Parent, Player } from './types';
import { DECOR, DECOR_IDS, type DecorId } from './decor';

export type Rand = () => number;

const between = (rand: Rand, a: number, b: number) => a + rand() * (b - a);
const pick = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function shuffle<T>(rand: Rand, list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function emptyStats(babies = 0): DayStats {
  return {
    babies,
    babySec: 0,
    neglect: 0,
    crySec: 0,
    messSec: 0,
    calls: 0,
    answered: 0,
    missed: 0,
    parentScores: [],
    stormed: 0,
    burnt: 0,
    woken: 0,
    changes: 0,
    feeds: 0,
    naps: 0,
    cleaned: 0,
    toysBinned: 0,
    toysEnd: 0,
    messesEnd: 0,
    badPickups: [],
    overtime: 0,
  };
}

export function createState(hostId: string): GameState {
  return {
    phase: 'lobby',
    day: 0,
    t: 0,
    dayLength: DAY_LENGTH,
    timer: 0,
    players: {},
    hostId,
    babies: [],
    messes: [],
    things: [],
    parents: [],
    phone: { ringing: false, age: 0, nextRing: 10, p: 0, caller: '' },
    crate: { present: false, age: 0, p: 0, next: 999 },
    napTime: false,
    decor: [],
    decorOptions: [],
    diapers: 0,
    formula: 0,
    items: {},
    stats: emptyStats(),
    results: [],
    events: [],
    seq: 0,
    nextId: 1,
    taunt: null,
    nextTaunt: 12,
    heistText: '',
    windowHP: 1,
    windowBroken: false,
    entry: 'side',
    pedestals: [],
    roomba: null,
    tables: TABLES.map(() => null),
    cribs: CRIBS.map(() => null),
  };
}

export // With only one player, chores that need two people can be done alone.
const crew = (s: GameState) => Math.min(2, Object.keys(s.players).length);

export function event(
  s: GameState,
  kind: string,
  extra: { text?: string; pid?: string; x?: number; y?: number; baby?: number } = {},
) {
  s.seq += 1;
  s.events.push({ seq: s.seq, kind, ...extra });
  if (s.events.length > 40) s.events.splice(0, s.events.length - 40);
}

function taunt(s: GameState, rand: Rand, context?: string) {
  const list = context ? CONTEXT_TAUNTS[context] : undefined;
  if (context && (!list || rand() < 0.5)) return;
  s.taunt = { text: pick(rand, list ?? TAUNTS), until: s.t + 6 };
  s.nextTaunt = between(rand, 16, 26);
  event(s, 'taunt');
}

// ---------------------------------------------------------------- players

export function addPlayer(s: GameState, id: string, name: string, interview: string): Player {
  const existing = s.players[id];
  if (existing) {
    existing.connected = true;
    existing.name = name || existing.name;
    return existing;
  }
  const used = new Set(Object.values(s.players).map((p) => p.color));
  let color = 0;
  while (used.has(color)) color++;
  const n = Object.keys(s.players).length;
  const player: Player = {
    id,
    name: name.slice(0, 14) || `New Hire ${n + 1}`,
    color,
    x: 240 + (n % 3) * 50,
    y: 220 + Math.floor(n / 3) * 50,
    mx: 0,
    my: 0,
    use: false,
    holding: null,
    mini: null,
    act: null,
    ready: false,
    vote: null,
    interview,
    stole: null,
    look: Math.floor(Math.random() * 1000),
    connected: true,
  };
  s.players[id] = player;
  event(s, 'join', { text: `${player.name} was hired.` });
  return player;
}

function dropEverything(s: GameState, p: Player) {
  cancelMini(s, p);
  const h = p.holding;
  if (h?.kind === 'baby') {
    const b = s.babies.find((x) => x.id === h.id);
    if (b) putOnFloor(s, b, p.x, p.y);
  } else if (h) {
    dropThings(s, p, 0);
  }
  p.holding = null;
}

function dropThings(s: GameState, p: Player, dy: number) {
  const h = p.holding;
  if (h?.kind === 'bottle') s.things.push({ id: s.nextId++, x: p.x, y: p.y + dy, kind: 'bottle', emoji: '🍼' });
  if (h?.kind === 'toy') {
    s.things.push({ id: s.nextId++, x: p.x, y: p.y + dy, kind: 'toy', emoji: h.emoji });
    if (h.second) s.things.push({ id: s.nextId++, x: p.x + 10, y: p.y + dy, kind: 'toy', emoji: h.second });
  }
}

export function removePlayer(s: GameState, id: string) {
  const p = s.players[id];
  if (!p) return;
  dropEverything(s, p);
  delete s.players[id];
  event(s, 'leave', { text: `${p.name} quit. Can't blame them.` });
}

export function playerCount(s: GameState): number {
  return Object.keys(s.players).length;
}

// ---------------------------------------------------------------- game flow

export function startGame(s: GameState, rand: Rand) {
  s.items = {};
  s.results = [];
  s.decor = [];
  s.decorOptions = [];
  s.day = 1;
  startDay(s, rand);
}

const BACKLOG = [1, 0.45, 0.35, 0.3, 0.25, 0.2, 0.2];

function startDay(s: GameState, rand: Rand) {
  const players = Math.max(1, playerCount(s));
  const n = babyCount(players);
  const day = s.day;
  const backlog = BACKLOG[day - 1] ?? 0.2;
  // Day 1 is the worst day: everything is behind and the babies are extra needy.
  const ramp = day === 1 ? 1.25 : 1 + 0.04 * (day - 1);
  const puffs = 0.75 ** level(s.items, 'puffs');

  s.phase = 'intro';
  s.timer = INTRO_TIME;
  s.t = 0;
  s.dayLength = DAY_LENGTH;
  s.messes = [];
  s.things = [];
  s.parents = [];
  s.tables = TABLES.map(() => null);
  s.cribs = CRIBS.map(() => null);
  s.taunt = null;
  s.nextTaunt = 14;
  s.stats = emptyStats(n);
  s.diapers = 4 + players;
  s.formula = 3 + players;
  s.roomba = level(s.items, 'roomba') > 0 ? { x: 300, y: 250 } : null;

  const names = shuffle(rand, BABY_NAMES).slice(0, n);
  const alreadyIn = Math.round(n * backlog * 0.5);
  s.babies = names.map((name, i) => {
    const inside = i < alreadyIn;
    const parentEmoji = pick(rand, PARENT_EMOJI);
    const b: Baby = {
      id: s.nextId++,
      name,
      look: Math.floor(rand() * BABY_LOOKS.length),
      x: between(rand, FLOOR.x0, FLOOR.x1),
      y: between(rand, FLOOR.y0, FLOOR.y1),
      at: inside ? 'floor' : 'outside',
      heldBy: null,
      crib: -1,
      table: -1,
      hunger: inside ? between(rand, 0.6, 1) : between(rand, 0, 0.5),
      dirty: inside ? between(rand, 0.6, 1) : between(rand, 0, 0.5),
      tired: inside ? between(rand, 0.4, 0.9) : between(rand, 0.1, 0.35),
      hungrySince: -1,
      dirtySince: -1,
      tiredSince: -1,
      blowout: false,
      asleep: false,
      sleepP: 0,
      napLeft: 0,
      wakeIn: 0,
      cry: inside ? 0.5 : 0,
      feedP: 0,
      changeP: 0,
      leakIn: 0,
      tx: between(rand, FLOOR.x0, FLOOR.x1),
      ty: between(rand, FLOOR.y0, FLOOR.y1),
      toyIn: between(rand, 6, 20),
      parent: `${name}'s ${parentEmoji.includes('👨') || parentEmoji.includes('🧔') ? 'Dad' : parentEmoji === '👵' ? 'Grandma' : parentEmoji.includes('🧑') ? 'Parent' : 'Mom'}`,
      parentEmoji,
      hr: (between(rand, 70, 100) * puffs ** -1) / ramp,
      dr: between(rand, 75, 110) / ramp,
      // Everyone gets sleepy around late morning, so naps line up into a real nap time before pickup.
      tr: between(rand, 45, 65) / ramp,
    };
    return b;
  });

  // Morning drop-offs arrive early and fast; pick-ups trickle in near closing.
  const dropWindow = s.dayLength * 0.28;
  const outside = s.babies.filter((b) => b.at === 'outside');
  outside.forEach((b, i) => {
    s.parents.push(newParent(s, rand, b, 'drop', (i / Math.max(1, outside.length)) * dropWindow * (0.6 + rand() * 0.4)));
  });
  const pickStart = s.dayLength * PICKUP_START;
  const spacing = (s.dayLength * 0.94 - pickStart) / n;
  shuffle(rand, s.babies).forEach((b, i) => {
    s.parents.push(newParent(s, rand, b, 'pick', pickStart + i * spacing + rand() * spacing * 0.5));
  });

  // The mess the last shift left behind.
  const messes = Math.round(10 * backlog);
  for (let i = 0; i < messes; i++) addMess(s, rand, between(rand, FLOOR.x0, FLOOR.x1), between(rand, FLOOR.y0, FLOOR.y1));
  const toys = Math.round(14 * backlog);
  for (let i = 0; i < toys; i++) addToy(s, rand, between(rand, FLOOR.x0, FLOOR.x1), between(rand, FLOOR.y0, FLOOR.y1));

  const machine = level(s.items, 'machine');
  s.phone = { ringing: false, age: 0, nextRing: day === 1 ? 1 : between(rand, 6, 14) * (1 + 0.4 * machine), p: 0, caller: '' };
  s.crate = { present: false, age: 0, p: 0, next: day === 1 ? 20 : 50 };
  s.napTime = false;

  const ids = Object.keys(s.players);
  ids.forEach((id, i) => {
    const p = s.players[id];
    p.x = 220 + (i % 3) * 60;
    p.y = 200 + Math.floor(i / 3) * 60;
    p.holding = null;
    p.mini = null;
    p.act = null;
    p.ready = false;
    p.stole = null;
  });
}

function newParent(s: GameState, rand: Rand, b: Baby, kind: 'drop' | 'pick', arrive: number): Parent {
  return {
    id: s.nextId++,
    babyId: b.id,
    kind,
    who: b.parent,
    emoji: b.parentEmoji,
    arrive,
    state: 'waiting',
    patience: 1,
    look: b.id * 7 + (kind === 'pick' ? 0 : 0),
    x: -40,
    y: LINE_Y,
    bubble: '',
    bubbleUntil: 0,
    honkIn: between(rand, 6, 12),
  };
}

function addMess(s: GameState, rand: Rand, x: number, y: number) {
  if (s.messes.length >= MAX_MESSES) return;
  s.messes.push({
    id: s.nextId++,
    x: clamp(x + between(rand, -14, 14), WALK.x0 + 8, WALK.x1 - 8),
    y: clamp(y + between(rand, -10, 10), WALK.y0 + 70, WALK.y1 - 8),
    kind: Math.floor(rand() * 4),
    p: 0,
  });
}

function addToy(s: GameState, rand: Rand, x: number, y: number) {
  if (s.things.filter((t) => t.kind === 'toy').length >= MAX_TOYS) return;
  s.things.push({
    id: s.nextId++,
    x: clamp(x + between(rand, -30, 30), FLOOR.x0 - 30, FLOOR.x1 + 20),
    y: clamp(y + between(rand, -30, 30), FLOOR.y0 - 30, FLOOR.y1 + 30),
    kind: 'toy',
    emoji: pick(rand, TOYS),
  });
}

// ---------------------------------------------------------------- input

export function setInput(s: GameState, id: string, mx: number, my: number, use: boolean, rand: Rand) {
  const p = s.players[id];
  if (!p) return;
  const len = Math.hypot(mx, my);
  p.mx = len > 1 ? mx / len : mx;
  p.my = len > 1 ? my / len : my;
  const pressed = use && !p.use;
  p.use = use;
  if (pressed && s.phase === 'day') pressUse(s, p);
  void rand;
}

function pressUse(s: GameState, p: Player) {
  const t = useTarget(s, p);
  if (!t) return;
  if (t.kind === 'bottle') {
    if (s.formula <= 0) {
      event(s, 'nope', { pid: p.id, text: 'Out of formula! Unpack a delivery.' });
      return;
    }
    s.formula -= 1;
    const warmer = level(s.items, 'warmer');
    p.mini = { id: s.nextId++, kind: 'bottle', difficulty: clamp(0.8 - warmer * 0.25 - (s.day - 1) * 0.02, 0, 1), started: s.t };
    return;
  }
}

function putOnFloor(s: GameState, b: Baby, x: number, y: number) {
  b.at = 'floor';
  b.heldBy = null;
  b.x = clamp(x, WALK.x0 + 10, WALK.x1 - 10);
  b.y = clamp(y + 10, WALK.y0 + 60, WALK.y1 - 10);
  b.tx = b.x;
  b.ty = b.y;
  if (b.asleep) {
    wake(s, b, 'Who puts a sleeping baby on the floor?!');
  }
}

function wake(s: GameState, b: Baby, text: string) {
  b.asleep = false;
  b.sleepP = 0;
  b.cry = 1;
  s.stats.woken += 1;
  const pos = babyPos(s, b);
  event(s, 'woken', { text: `${b.name} woke up! ${text}`, x: pos.x, y: pos.y });
}

export function grab(s: GameState, id: string, rand: Rand) {
  const p = s.players[id];
  if (!p || (s.phase !== 'day' && s.phase !== 'heist')) return;
  const t = grabTarget(s, p);
  if (!t) return;
  switch (t.kind) {
    case 'pickBaby': {
      const b = s.babies.find((x) => x.id === t.id);
      if (!b) return;
      if (b.at === 'crib') {
        s.cribs[b.crib] = null;
        if (b.asleep) b.wakeIn = 6;
      }
      if (b.at === 'table') {
        s.tables[b.table] = null;
        b.changeP = 0;
      }
      b.at = 'held';
      b.heldBy = p.id;
      p.holding = { kind: 'baby', id: b.id };
      break;
    }
    case 'pickThing': {
      const i = s.things.findIndex((x) => x.id === t.id);
      if (i < 0) return;
      const thing = s.things[i];
      s.things.splice(i, 1);
      const h = p.holding;
      if (h?.kind === 'toy' && !h.second) h.second = thing.emoji;
      else p.holding = thing.kind === 'bottle' ? { kind: 'bottle' } : { kind: 'toy', emoji: thing.emoji };
      break;
    }
    case 'crib': {
      const h = p.holding;
      if (h?.kind !== 'baby') return;
      const b = s.babies.find((x) => x.id === h.id);
      if (!b) return;
      if (t.transfer) {
        const overdue = b.tiredSince >= 0 ? (s.t - b.tiredSince) / 40 : 0;
        const sacks = level(s.items, 'sacks');
        s.cribs[t.crib] = b.id;
        p.mini = {
          id: s.nextId++,
          kind: 'crib',
          babyId: b.id,
          crib: t.crib,
          difficulty: clamp(0.35 + overdue * 0.45 + (s.day === 1 ? 0.1 : 0) - sacks * 0.2, 0.05, 1),
          started: s.t,
        };
      } else {
        b.at = 'crib';
        b.crib = t.crib;
        b.heldBy = null;
        s.cribs[t.crib] = b.id;
        p.holding = null;
      }
      break;
    }
    case 'table': {
      const h = p.holding;
      if (h?.kind !== 'baby') return;
      const b = s.babies.find((x) => x.id === h.id);
      if (!b) return;
      if (b.asleep) wake(s, b, 'Changing tables are not beds.');
      b.at = 'table';
      b.table = t.table;
      b.heldBy = null;
      b.changeP = 0;
      s.tables[t.table] = b.id;
      p.holding = null;
      break;
    }
    case 'handover':
      handOver(s, p, t.parentId, rand);
      break;
    case 'receive': {
      const parent = s.parents.find((q) => q.id === t.parentId);
      const b = parent && s.babies.find((x) => x.id === parent.babyId);
      if (!parent || !b) return;
      finishParent(s, parent, 0);
      parent.bubble = pick(rand, ['Finally.', "Don't lose him.", 'Ugh. Bye.', "I'm watching you."]);
      parent.bubbleUntil = s.t + 3;
      b.at = 'held';
      b.heldBy = p.id;
      p.holding = { kind: 'baby', id: b.id };
      event(s, 'dropoff', { text: `${b.name} has arrived. Good luck.` });
      break;
    }
    case 'steal':
      takePedestal(s, p, t.index);
      break;
    case 'bribe':
      p.holding = null;
      s.windowBroken = true;
      event(s, 'bribe', { pid: p.id, text: `The guard pockets the toy, shrugs and opens the door. "I didn't see nothin'."` });
      break;
    case 'bin':
      s.stats.toysBinned += p.holding?.kind === 'toy' && p.holding.second ? 2 : 1;
      p.holding = null;
      event(s, 'bin', { pid: p.id });
      break;
    case 'drop': {
      const h = p.holding;
      if (h?.kind === 'baby') {
        const b = s.babies.find((x) => x.id === h.id);
        if (b) putOnFloor(s, b, p.x, p.y);
      } else if (h) {
        dropThings(s, p, 8);
      }
      p.holding = null;
      break;
    }
  }
}

function handOver(s: GameState, p: Player, parentId: number, rand: Rand) {
  const parent = s.parents.find((q) => q.id === parentId);
  const h = p.holding;
  if (!parent || h?.kind !== 'baby') return;
  const b = s.babies.find((x) => x.id === h.id);
  if (!b) return;
  let penalty = 0;
  const problems: string[] = [];
  if (b.cry > 0.4) {
    penalty += 0.25;
    problems.push(pick(rand, PICKUP_PROBLEMS.crying));
  }
  if (isDirty(b)) {
    penalty += 0.3;
    problems.push(pick(rand, PICKUP_PROBLEMS.dirty));
  }
  if (isHungry(b)) {
    penalty += 0.2;
    problems.push(pick(rand, PICKUP_PROBLEMS.hungry));
  }
  if (isTired(b)) {
    penalty += 0.1;
    problems.push(pick(rand, PICKUP_PROBLEMS.tired));
  }
  const text = fill(problems[0] ?? pick(rand, HAPPY_PICKUP), b.name);
  if (problems.length) s.stats.badPickups.push(`${parent.who}: "${text}"`);
  finishParent(s, parent, penalty);
  parent.bubble = text;
  parent.bubbleUntil = s.t + 4;
  b.at = 'home';
  b.heldBy = null;
  b.asleep = false;
  p.holding = null;
  event(s, problems.length ? 'angry' : 'pickup', { text: `${parent.who}: "${text}"`, x: DESK.x, y: DESK.y });
}

function finishParent(s: GameState, parent: Parent, penalty: number) {
  const score = clamp(0.3 + 0.7 * parent.patience - penalty, 0, 1);
  s.stats.parentScores.push(score);
  parent.state = 'leaving';
}

export function miniResult(s: GameState, id: string, miniId: number, ok: boolean, choice: number, rand: Rand) {
  const p = s.players[id];
  const m = p?.mini;
  if (!p || !m || m.id !== miniId) return;
  p.mini = null;
  void choice;
  resolveMini(s, p, m, ok, rand);
}

function resolveMini(s: GameState, p: Player, m: Mini, ok: boolean, rand: Rand) {
  if (m.kind === 'bottle') {
    if (ok) {
      p.holding = { kind: 'bottle' };
      event(s, 'bottle', { pid: p.id });
    } else {
      s.stats.burnt += 1;
      event(s, 'burnt', { pid: p.id, text: `${p.name} scorched a bottle. Start over!`, x: BOTTLE.x, y: BOTTLE.y });
      taunt(s, rand, 'burnt');
    }
    return;
  }
  if (m.kind === 'lock') {
    if (ok && !s.windowBroken) {
      s.windowBroken = true;
      event(s, 'unlock', { pid: p.id, text: `Click. ${p.name} picked the lock. Get in!` });
    } else if (!ok) {
      event(s, 'nope', { pid: p.id, text: 'The pins dropped. Try again, quietly.' });
    }
    return;
  }
  if (m.kind === 'crib') {
    const b = s.babies.find((x) => x.id === m.babyId);
    if (!b) return;
    if (ok && b.heldBy === p.id) {
      b.at = 'crib';
      b.crib = m.crib;
      b.heldBy = null;
      b.napLeft = NAP_TIME * (1 + 0.25 * level(s.items, 'nightlight'));
      p.holding = null;
      s.stats.naps += 1;
      event(s, 'nap', { pid: p.id, baby: b.id, text: `${b.name} is down for a nap. Miracle.` });
    } else {
      s.cribs[m.crib] = null;
      if (b.heldBy === p.id) wake(s, b, 'The crib transfer failed.');
      taunt(s, rand, 'woken');
    }
    return;
  }
}

function cancelMini(s: GameState, p: Player) {
  const m = p.mini;
  if (!m) return;
  p.mini = null;
  if (m.kind === 'crib') s.cribs[m.crib] = null;
}

// ---------------------------------------------------------------- between days

export function setReady(s: GameState, id: string, rand: Rand) {
  const p = s.players[id];
  if (!p || s.phase !== 'review') return;
  p.ready = true;
  if (Object.values(s.players).every((x) => x.ready)) afterReview(s, rand);
}

export function voteDecor(s: GameState, id: string, decor: DecorId) {
  const p = s.players[id];
  if (!p || s.phase !== 'review' || !s.decorOptions.includes(decor)) return;
  p.vote = decor;
}

function afterReview(s: GameState, rand: Rand) {
  const last = s.results[s.results.length - 1];
  // Most votes wins; ties go to the first option shown, and no votes picks one anyway.
  if (s.decorOptions.length) {
    const votes = s.decorOptions.map((d) => Object.values(s.players).filter((p) => p.vote === d).length);
    const pickD = s.decorOptions[votes.indexOf(Math.max(...votes))];
    s.decor.push(pickD);
    event(s, 'decor', { text: `New look: ${DECOR[pickD].name}!` });
    s.decorOptions = [];
  }
  Object.values(s.players).forEach((p) => (p.ready = false));
  if (last && last.stars >= 10) {
    s.phase = 'won';
    event(s, 'won');
    return;
  }
  if (s.day >= DAYS) {
    s.phase = 'closed';
    event(s, 'closed');
    return;
  }
  startHeist(s, rand);
}

function startHeist(s: GameState, rand: Rand) {
  s.phase = 'heist';
  s.timer = HEIST_TIME;
  s.heistText = pick(rand, HEIST_LINES);
  s.windowBroken = false;
  s.windowHP = 1;
  // A different way in every night: night 1 is the side window, then the others in turn.
  const order: Entry[] = ['side', 'lock', 'guard', 'front'];
  s.entry =
    s.day <= order.length
      ? order[s.day - 1]
      : pick(
          rand,
          order.filter((e) => e !== s.entry),
        );
  if (s.entry === 'guard') {
    // Leave a few toys lying around at home for the bribe.
    const toys = s.things.filter((t) => t.kind === 'toy').length;
    for (let i = toys; i < 3; i++) addToy(s, rand, between(rand, 380, 560), between(rand, 300, 370));
  }
  s.taunt = null;
  const n = Math.min(PEDESTALS.length, Math.max(4, playerCount(s) + 2));
  const pool = ITEM_IDS.filter((id) => level(s.items, id) < MAX_LEVEL);
  // Prefer things nobody has stolen yet.
  const ranked = shuffle(rand, pool).sort((a, b) => level(s.items, a) - level(s.items, b));
  s.pedestals = shuffle(rand, PEDESTALS.slice(0, PEDESTALS.length))
    .slice(0, n)
    .map((pos, i) => ({ item: ranked[i % ranked.length], x: pos.x, y: pos.y, takenBy: null }));
  Object.values(s.players).forEach((p, i) => {
    p.stole = null;
    p.holding = null;
    p.mini = null;
    p.x = 470 + (i % 3) * 40;
    p.y = 330 + Math.floor(i / 3) * 30;
  });
}

function takePedestal(s: GameState, p: Player, index: number) {
  const ped = s.pedestals[index];
  if (!ped || ped.takenBy || p.stole) return;
  ped.takenBy = p.id;
  p.stole = ped.item;
  event(s, 'steal', { pid: p.id, text: `${p.name} swiped the ${ITEMS[ped.item].name}!` });
  // Everyone has loot: run home after a short beat so the last swipe is seen.
  if (Object.values(s.players).every((x) => x.stole)) s.timer = Math.min(s.timer, 2.5);
}

// Used by the bots: walks no-one anywhere, just takes the pedestal holding that item.
export function steal(s: GameState, id: string, item: ItemId) {
  const p = s.players[id];
  if (!p || s.phase !== 'heist') return;
  const index = s.pedestals.findIndex((x) => x.item === item && !x.takenBy);
  if (index >= 0) takePedestal(s, p, index);
}

function endHeist(s: GameState, rand: Rand) {
  // Anyone still empty-handed when the alarm goes off gets whatever was left.
  for (const p of Object.values(s.players)) {
    if (!p.stole) {
      const free = s.pedestals.find((x) => !x.takenBy);
      if (free) {
        free.takenBy = p.id;
        p.stole = free.item;
      }
    }
    if (p.stole) s.items[p.stole] = Math.min(MAX_LEVEL, (s.items[p.stole] ?? 0) + 1);
  }
  void rand;
  s.day += 1;
  startDay(s, rand);
}

export function backToLobby(s: GameState) {
  s.phase = 'lobby';
  s.day = 0;
  s.babies = [];
  s.parents = [];
  s.messes = [];
  s.things = [];
  s.items = {};
  s.results = [];
  for (const p of Object.values(s.players)) {
    p.holding = null;
    p.mini = null;
    p.ready = false;
  }
}

// ---------------------------------------------------------------- the tick

export function step(s: GameState, dt: number, rand: Rand) {
  if (s.phase === 'intro') {
    s.timer -= dt;
    if (s.timer <= 0) {
      s.phase = 'day';
      event(s, 'open', { text: 'Doors are open. Brace yourselves.' });
    }
    return;
  }
  if (s.phase === 'heist') {
    s.timer -= dt;
    s.t += dt;
    for (const p of Object.values(s.players)) {
      movePlayer(s, p, dt);
      p.act = null;
      if (p.mini && s.t - p.mini.started > MINI_TIMEOUT) p.mini = null;
      const ut = p.use ? useTarget(s, p) : null;
      if (ut?.kind === 'lock') {
        p.mini = { id: s.nextId++, kind: 'lock', difficulty: clamp(0.3 + s.day * 0.08, 0, 1), started: s.t };
      } else if (ut?.kind === 'window') {
        const spot = entrySpot(s);
        s.windowHP -= dt / T_WINDOW;
        p.act = { kind: 'window', label: 'Break the window', p: 1 - s.windowHP, x: spot.x, y: spot.y };
        if (s.windowHP <= 0 && !s.windowBroken) {
          s.windowBroken = true;
          event(s, 'glass', { text: 'CRASH! The window is open. Grab something and GO.' });
        }
      }
    }
    if (s.timer <= 0) endHeist(s, rand);
    return;
  }
  if (s.phase !== 'day') return;

  s.t += dt;
  const players = Object.values(s.players);
  for (const p of players) {
    if (p.mini && s.t - p.mini.started > MINI_TIMEOUT) {
      const m = p.mini;
      p.mini = null;
      resolveMini(s, p, m, false, rand);
    }
    movePlayer(s, p, dt);
  }
  doChores(s, players, dt, rand);
  tickBabies(s, dt, rand);
  tickParents(s, dt, rand);
  tickPhone(s, dt, rand);
  tickCrate(s, dt, rand);
  tickRoomba(s, dt);

  s.nextTaunt -= dt;
  if (s.nextTaunt <= 0) taunt(s, rand);
  if (s.taunt && s.t > s.taunt.until) s.taunt = null;

  s.stats.messSec += s.messes.length * dt;
  if (s.t > s.dayLength) s.stats.overtime = s.t - s.dayLength;

  const parentsLeft = s.parents.some((q) => q.state === 'waiting' || q.state === 'queue' || q.state === 'waitBaby');
  if ((s.t >= s.dayLength && !parentsLeft) || s.t >= s.dayLength + OVERTIME) endDay(s, rand);
}

function movePlayer(s: GameState, p: Player, dt: number) {
  if (p.mini) return;
  let speed = SPEED * (1 + 0.18 * level(s.items, 'skates'));
  if (s.messes.some((m) => dist(p.x, p.y, m.x, m.y) < 14)) speed *= 0.5;
  else if (s.things.some((t) => t.kind === 'toy' && dist(p.x, p.y, t.x, t.y) < 12)) speed *= 0.7;
  if (p.holding?.kind === 'baby') speed *= 0.9;
  const nx = p.x + p.mx * speed * dt;
  const ny = p.y + p.my * speed * dt;
  if (walkable(s, nx, p.y)) p.x = nx;
  if (walkable(s, p.x, ny)) p.y = ny;
  if (!walkable(s, p.x, p.y)) {
    p.x = clamp(p.x, WALK.x0, WALK.x1);
    p.y = clamp(p.y, WALK.y0, WALK.y1);
  }
}

const inside = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// Where a player can stand. During the day that is just our room; at night the door, the
// sidewalk, the grass next door and (once the window is broken) the rival's daycare open up.
export function walkable(s: GameState, x: number, y: number): boolean {
  if (inside(x, y, WALK.x0, WALK.y0, WALK.x1, WALK.y1)) return true;
  if (s.phase !== 'heist') return false;
  if (inside(x, y, DOOR.x - 22, WALK.y1, DOOR.x + 22, 412)) return true;
  if (inside(x, y, 12, 408, 998, 460)) return true;
  if (inside(x, y, 634, 28, 678, 460)) return true;
  if (s.entry === 'guard' && !s.windowBroken && dist(x, y, GUARD.x, GUARD.y) < 16) return false;
  if (!s.windowBroken) return false;
  if (
    s.entry === 'side' &&
    inside(x, y, 670, RIVAL_WINDOW.y - RIVAL_WINDOW.half + 8, 712, RIVAL_WINDOW.y + RIVAL_WINDOW.half - 8)
  )
    return true;
  if (
    s.entry === 'front' &&
    inside(x, y, RIVAL_FRONT_WINDOW.x - RIVAL_FRONT_WINDOW.half + 8, 376, RIVAL_FRONT_WINDOW.x + RIVAL_FRONT_WINDOW.half - 8, 412)
  )
    return true;
  if (
    (s.entry === 'lock' || s.entry === 'guard') &&
    inside(x, y, RIVAL_DOOR.x - RIVAL_DOOR.half + 6, 376, RIVAL_DOOR.x + RIVAL_DOOR.half - 6, 412)
  )
    return true;
  return inside(x, y, 704, 30, 980, 384);
}

function doChores(s: GameState, players: Player[], dt: number, rand: Rand) {
  const espresso = 1 + 0.2 * level(s.items, 'espresso');
  const rockMul = (1 + 0.4 * level(s.items, 'rocker')) * espresso;
  const tableHelpers = TABLES.map(() => [] as Player[]);
  const crateHelpers: Player[] = [];
  const rocked = new Set<number>();

  for (const p of players) {
    p.act = null;
    if (!p.use || p.mini) continue;
    const t = useTarget(s, p);
    if (!t) continue;
    const label = useLabel(s, t);
    switch (t.kind) {
      case 'phone': {
        s.phone.p += (dt / T_PHONE) * espresso * (1 + 0.3 * level(s.items, 'machine'));
        p.act = { kind: 'phone', label, p: s.phone.p, x: PHONE.x, y: PHONE.y };
        if (s.phone.p >= 1) {
          s.phone.ringing = false;
          s.phone.p = 0;
          s.stats.answered += 1;
          s.phone.nextRing = between(rand, 12, 24) * (1 + 0.5 * level(s.items, 'machine'));
          event(s, 'call', { pid: p.id, text: `📞 "${s.phone.caller}"` });
        }
        break;
      }
      case 'change':
        tableHelpers[t.table].push(p);
        break;
      case 'crate':
        crateHelpers.push(p);
        break;
      case 'feed': {
        const b = s.babies.find((x) => x.id === t.babyId);
        if (!b) break;
        b.feedP += (dt / T_FEED) * espresso;
        const pos = babyPos(s, b);
        p.act = { kind: 'feed', label, p: b.feedP, x: pos.x, y: pos.y };
        if (b.feedP >= 1) {
          b.feedP = 0;
          b.hunger = 0;
          b.hungrySince = -1;
          b.cry = Math.max(0, b.cry - 0.6);
          p.holding = null;
          s.stats.feeds += 1;
          event(s, 'fed', { pid: p.id, x: pos.x, y: pos.y, baby: b.id });
          if (rand() < 0.25) {
            addMess(s, rand, pos.x, pos.y + 10);
            event(s, 'spit', { text: `${b.name} spat up. Of course.`, x: pos.x, y: pos.y });
          }
        }
        break;
      }
      case 'rock':
      case 'pat': {
        const b = s.babies.find((x) => x.id === t.babyId);
        if (!b) break;
        rocked.add(b.id);
        const hungerDrag = isHungry(b) ? 1 / (2.5 + (s.t - b.hungrySince) / 15) : 1;
        const rate = (t.kind === 'rock' ? 0.5 : 0.25) * rockMul * (1 + 0.5 * level(s.items, 'pacis')) * hungerDrag;
        const wasCrying = b.cry >= 0.15;
        b.cry = Math.max(0, b.cry - rate * dt);
        if (wasCrying && b.cry < 0.15) event(s, 'calmed', { pid: p.id, baby: b.id });
        let shown = 1 - b.cry;
        if (t.kind === 'rock' && isTired(b) && b.cry < 0.3) {
          b.sleepP += (dt / 4.5) * rockMul * (1 + 0.3 * level(s.items, 'nightlight')) * (isHungry(b) ? 0.4 : 1);
          shown = b.sleepP;
          if (b.sleepP >= 1) {
            b.asleep = true;
            b.sleepP = 1;
            b.wakeIn = 8;
            event(s, 'asleep', { pid: p.id, baby: b.id, text: `${b.name} is asleep! Get them into a crib. Gently.` });
          }
        }
        if (b.asleep) {
          b.wakeIn = 8;
          shown = 1;
        }
        const pos = babyPos(s, b);
        p.act = { kind: t.kind, label, p: shown, x: pos.x, y: pos.y };
        break;
      }
      case 'mop': {
        const m = s.messes.find((x) => x.id === t.messId);
        if (!m) break;
        m.p += (dt / T_MOP) * espresso;
        p.act = { kind: 'mop', label, p: m.p, x: m.x, y: m.y };
        if (m.p >= 1) {
          s.messes = s.messes.filter((x) => x !== m);
          s.stats.cleaned += 1;
          event(s, 'clean', { pid: p.id });
        }
        break;
      }
      default:
        break;
    }
  }

  TABLES.forEach((pos, i) => {
    const helpers = tableHelpers[i];
    if (!helpers.length) return;
    const b = s.babies.find((x) => x.id === s.tables[i]);
    if (!b) return;
    const label = b.blowout ? 'BLOWOUT! Change together' : 'Change diaper';
    if (s.diapers <= 0) {
      helpers.forEach(
        (p) => (p.act = { kind: 'change', label: 'Out of diapers!', p: 0, x: pos.x, y: pos.y, waiting: 'Unpack the delivery' }),
      );
      return;
    }
    const need = b.blowout ? crew(s) : 1;
    if (helpers.length < need) {
      helpers.forEach(
        (p) => (p.act = { kind: 'change', label, p: b.changeP, x: pos.x, y: pos.y, waiting: 'Needs a 2nd person!' }),
      );
      return;
    }
    b.changeP += (dt / T_CHANGE) * espresso * (1 + 0.6 * level(s.items, 'genie'));
    helpers.forEach((p) => (p.act = { kind: 'change', label, p: b.changeP, x: pos.x, y: pos.y }));
    if (b.changeP >= 1) {
      b.changeP = 0;
      b.dirty = 0;
      b.dirtySince = -1;
      b.blowout = false;
      s.diapers -= 1;
      s.stats.changes += 1;
      event(s, 'changed', { pid: helpers[0].id, baby: b.id, text: `${b.name} is fresh. For now.` });
    }
  });

  if (crateHelpers.length && s.crate.present) {
    const need = level(s.items, 'truck') > 0 ? 1 : crew(s);
    if (crateHelpers.length < need) {
      crateHelpers.forEach(
        (p) =>
          (p.act = {
            kind: 'crate',
            label: 'Unpack delivery',
            p: s.crate.p,
            x: CRATE.x,
            y: CRATE.y,
            waiting: 'Too heavy! Needs 2 people',
          }),
      );
    } else {
      s.crate.p += (dt / T_CRATE) * espresso;
      crateHelpers.forEach((p) => (p.act = { kind: 'crate', label: 'Unpack delivery', p: s.crate.p, x: CRATE.x, y: CRATE.y }));
      if (s.crate.p >= 1) {
        const extra = 2 * level(s.items, 'truck');
        s.diapers += 6 + extra;
        s.formula += 5 + extra;
        s.crate.present = false;
        s.crate.p = 0;
        s.crate.next = s.t + between(rand, 60, 80);
        event(s, 'unpacked', { text: `Supplies! +${6 + extra} diapers, +${5 + extra} formula.` });
      }
    }
  }

  // Sleeping babies in arms or on the floor wake up unless someone keeps rocking.
  for (const b of s.babies) {
    if (!b.asleep || b.at === 'crib' || rocked.has(b.id)) continue;
    if (b.heldBy && s.players[b.heldBy]?.mini?.kind === 'crib') continue;
    b.wakeIn -= dt;
    if (b.wakeIn <= 0) wake(s, b, 'Nobody kept rocking.');
  }
}

function tickBabies(s: GameState, dt: number, rand: Rand) {
  const here = s.babies.filter(isPresent);
  const napping = here.filter((b) => b.asleep && b.at === 'crib').length;
  if (!s.napTime && here.length >= 2 && napping >= Math.ceil(here.length * 0.6)) {
    s.napTime = true;
    event(s, 'naptime', { text: 'Nap time. Shhh. Clean this place up before they wake.' });
  }
  const pacis = level(s.items, 'pacis');
  const onesies = level(s.items, 'onesies');
  for (const b of s.babies) {
    if (!isPresent(b)) continue;
    s.stats.babySec += dt;
    const sleeping = b.asleep;
    const slow = sleeping ? 0.25 : 1;
    b.hunger += (dt / b.hr) * slow;
    b.dirty += (dt / b.dr) * slow;
    if (!sleeping) b.tired += dt / b.tr;

    if (b.hunger >= 1 && b.hungrySince < 0) {
      b.hunger = 1;
      b.hungrySince = s.t;
    }
    if (b.dirty >= 1 && b.dirtySince < 0) {
      b.dirty = 1;
      b.dirtySince = s.t;
      b.blowout = rand() < 0.3 * 0.5 ** onesies;
      b.leakIn = b.blowout ? 6 : 16;
      if (b.blowout) event(s, 'blowout', { text: `${b.name} had a BLOWOUT.${crew(s) > 1 ? ' This is a two-person job.' : ''}` });
    }
    if (b.tired >= 1 && b.tiredSince < 0) {
      b.tired = 1;
      b.tiredSince = s.t;
    }
    b.hunger = Math.min(b.hunger, 1);
    b.dirty = Math.min(b.dirty, 1);
    b.tired = Math.min(b.tired, 1);

    if (b.at === 'crib' && sleeping) {
      b.napLeft -= dt;
      if (b.napLeft <= 0) {
        b.asleep = false;
        b.tired = 0;
        b.tiredSince = -1;
        b.sleepP = 0;
        b.tr *= 2.5; // one good nap a day
      }
    }

    // Unmet needs make crying worse the longer they wait.
    const needs = [b.hungrySince, b.dirtySince, isTired(b) ? b.tiredSince : -1].filter((x) => x >= 0);
    if (sleeping) {
      b.cry = 0;
    } else if (needs.length) {
      const waited = Math.max(...needs.map((x) => s.t - x));
      b.cry = Math.min(1, b.cry + dt * (0.04 + 0.03 * needs.length + waited / 900) * 0.6 ** pacis);
    } else {
      b.cry = Math.max(0, b.cry - dt * 0.05);
    }
    for (const since of needs) if (s.t - since > GRACE) s.stats.neglect += dt;
    if (b.cry > 0.3) s.stats.crySec += dt;

    // Dirty diapers leak onto the floor.
    if (isDirty(b) && s.t - b.dirtySince > (b.blowout ? 4 : 14)) {
      b.leakIn -= dt;
      if (b.leakIn <= 0) {
        const pos = babyPos(s, b);
        addMess(s, rand, pos.x, pos.y + 12);
        b.leakIn = (b.blowout ? 5 : 10) * (1 + 0.6 * onesies);
        event(s, 'leak', { x: pos.x, y: pos.y });
      }
    }

    if (b.at === 'floor' && !sleeping) {
      if (b.cry < 0.5) {
        const d = dist(b.x, b.y, b.tx, b.ty);
        if (d < 3) {
          b.tx = between(rand, FLOOR.x0, FLOOR.x1);
          b.ty = between(rand, FLOOR.y0, FLOOR.y1);
        } else {
          b.x += ((b.tx - b.x) / d) * 10 * dt;
          b.y += ((b.ty - b.y) / d) * 10 * dt;
        }
      }
      b.toyIn -= dt;
      if (b.toyIn <= 0) {
        addToy(s, rand, b.x, b.y);
        b.toyIn = between(rand, 12, 24);
        if (rand() < 0.25) addMess(s, rand, b.x, b.y + 10);
      }
    }
  }
}

function tickParents(s: GameState, dt: number, rand: Rand) {
  const sign = 0.7 ** level(s.items, 'sign');
  const script = 1 - 0.12 * level(s.items, 'script');
  const line = lineParents(s);
  for (const q of s.parents) {
    if (q.state === 'waiting' && s.t >= q.arrive) {
      const b = s.babies.find((x) => x.id === q.babyId);
      // Nobody comes to pick up a baby that never arrived or was taken away.
      if (q.kind === 'pick' && (!b || b.at === 'outside' || b.at === 'gone')) {
        q.state = 'done';
        continue;
      }
      q.state = q.kind === 'drop' ? 'queue' : 'waitBaby';
      q.x = -30;
      const b2 = s.babies.find((x) => x.id === q.babyId);
      q.bubble = fill(pick(rand, q.kind === 'drop' ? DROP_COMPLAINTS : PICK_COMPLAINTS).says, b2?.name ?? 'the baby');
      q.bubbleUntil = s.t + 6;
      event(s, 'arrive', { text: `${q.who} is at the door${q.kind === 'pick' ? ` for ${b2?.name ?? 'their baby'}` : ''}.` });
    }
  }
  line.forEach((q, slot) => {
    const target = lineX(slot);
    q.x += Math.sign(target - q.x) * Math.min(Math.abs(target - q.x), 90 * dt);
    q.y = LINE_Y;
    q.patience = Math.max(0, q.patience - (dt / 70) * sign * script * (slot < 2 ? 1.2 : 1));
    q.honkIn -= dt * (1.5 - q.patience);
    if (q.honkIn <= 0) {
      q.honkIn = between(rand, 6, 12);
      q.bubble = pick(rand, IMPATIENT);
      q.bubbleUntil = s.t + 2.5;
      event(s, 'impatient', { x: q.x, y: q.y });
    }
    if (q.patience <= 0 && q.kind === 'drop') {
      const b = s.babies.find((x) => x.id === q.babyId);
      if (b) b.at = 'gone';
      s.stats.stormed += 1;
      s.stats.parentScores.push(0);
      q.state = 'leaving';
      q.bubble = fill(pick(rand, STORM_OFF), b?.name ?? 'the baby');
      q.bubbleUntil = s.t + 4;
      event(s, 'stormed', { text: `${q.who} stormed off to the rival daycare!` });
      taunt(s, rand, 'stormed');
    }
  });
  for (const q of s.parents) {
    if (q.state !== 'leaving') continue;
    q.x -= 110 * dt;
    if (q.x < -40) q.state = 'done';
  }
  // Past closing time, the last parents give up and grab their kids themselves.
  if (s.t >= s.dayLength + OVERTIME - 0.05) {
    for (const q of line) {
      const b = s.babies.find((x) => x.id === q.babyId);
      if (b && q.kind === 'pick') {
        if (b.heldBy && s.players[b.heldBy]) s.players[b.heldBy].holding = null;
        if (b.at === 'crib') s.cribs[b.crib] = null;
        if (b.at === 'table') s.tables[b.table] = null;
        b.at = 'home';
        b.heldBy = null;
      }
      s.stats.parentScores.push(0.05);
      s.stats.badPickups.push(`${q.who}: "I had to come in and GET ${b?.name ?? 'my baby'} MYSELF."`);
      q.state = 'done';
    }
  }
}

function tickPhone(s: GameState, dt: number, rand: Rand) {
  const ph = s.phone;
  if (!ph.ringing) {
    ph.nextRing -= dt;
    if (ph.nextRing <= 0 && s.t < s.dayLength) {
      ph.ringing = true;
      ph.age = 0;
      ph.p = 0;
      ph.caller = pick(rand, CALLERS);
      s.stats.calls += 1;
    }
    return;
  }
  ph.age += dt;
  if (ph.age > 22) {
    ph.ringing = false;
    ph.p = 0;
    s.stats.missed += 1;
    ph.nextRing = between(rand, 8, 18) * (1 + 0.5 * level(s.items, 'machine'));
    event(s, 'missed', { text: pick(rand, VOICEMAILS) });
    taunt(s, rand, 'missed');
  }
}

function tickCrate(s: GameState, dt: number, rand: Rand) {
  const c = s.crate;
  if (c.present) {
    c.age += dt;
    return;
  }
  if (s.t >= c.next && s.t < s.dayLength * 0.9) {
    c.present = true;
    c.age = 0;
    c.p = 0;
    c.next = Infinity;
    event(s, 'delivery', {
      text: crew(s) > 1 ? 'Supply delivery! Heavy box, needs two people.' : 'Supply delivery! Go unpack it.',
    });
    void rand;
  }
}

function tickRoomba(s: GameState, dt: number) {
  const r = s.roomba;
  if (!r) return;
  const lvl = level(s.items, 'roomba');
  let target = null as null | (typeof s.messes)[number];
  let best = Infinity;
  for (const m of s.messes) {
    const d = dist(r.x, r.y, m.x, m.y);
    if (d < best) {
      best = d;
      target = m;
    }
  }
  if (!target) return;
  if (best > 4) {
    const sp = (40 + 15 * lvl) * dt;
    r.x += ((target.x - r.x) / best) * Math.min(sp, best);
    r.y += ((target.y - r.y) / best) * Math.min(sp, best);
  } else {
    target.p += dt * (0.25 + 0.1 * lvl);
    if (target.p >= 1) {
      s.messes = s.messes.filter((m) => m !== target);
      s.stats.cleaned += 1;
    }
  }
}

function endDay(s: GameState, rand: Rand) {
  for (const p of Object.values(s.players)) {
    cancelMini(s, p);
    p.holding = null;
    p.act = null;
  }
  s.stats.toysEnd = s.things.filter((t) => t.kind === 'toy').length;
  s.stats.messesEnd = s.messes.length;
  const result = rateDay(s.day, s.stats, s.dayLength, rand);
  s.results.push(result);
  s.phase = 'review';
  s.taunt = null;
  // Tonight's décor choices (none after the last day or a win).
  const left = DECOR_IDS.filter((d) => !s.decor.includes(d));
  s.decorOptions = result.stars >= 10 || s.day >= DAYS ? [] : shuffle(rand, left).slice(0, 3);
  for (const p of Object.values(s.players)) p.vote = null;
  s.phone.ringing = false;
  event(s, 'review', { text: `${result.stars} stars` });
}

// Exposed for tests and for DOOR-side rendering.
export const _internals = { DOOR, startDay, endDay };

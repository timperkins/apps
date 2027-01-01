// Turn-based battles between two monsters. Both sides pick a move, then the turn plays out.
// Pure functions, so the same rules run for solo battles and on the device hosting a park.
import { BIG_MOVE_LEVEL, DOUBLE_LEVEL, SLURP_LEVEL, ELEMENT_INFO, elementMult, type Card, type Element, type Look, type Rng } from './monster';

export type MoveId = 'tackle' | 'special' | 'guard' | 'big' | 'snack' | 'double' | 'slurp';
export type Side = 'a' | 'b';

export interface Fighter {
  name: string;
  element: Element;
  look: Look;
  level: number;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  cooldown: number; // turns until the special move works again
  snackUsed: boolean;
}

export interface TurnEvent {
  by: Side;
  move: MoveId;
  text: string;
  dmg?: number;
  heal?: number;
  miss?: boolean;
  crit?: boolean;
  eff?: 'strong' | 'weak';
  aHp: number;
  bHp: number;
}

export interface MoveInfo {
  id: MoveId;
  name: string;
  emoji: string;
  power: number;
  hint: string;
}

export function moveInfo(f: Pick<Fighter, 'element'>, id: MoveId): MoveInfo {
  switch (id) {
    case 'tackle':
      return { id, name: 'Bonk', emoji: '👊', power: 10, hint: 'A sure hit' };
    case 'special':
      return { id, name: ELEMENT_INFO[f.element].special, emoji: ELEMENT_INFO[f.element].emoji, power: 16, hint: `${ELEMENT_INFO[f.element].name} power. Rests 2 turns after` };
    case 'guard':
      return { id, name: 'Curl Up', emoji: '🛡️', power: 0, hint: 'Take half damage, heal a little' };
    case 'big':
      return { id, name: 'Mega Stomp', emoji: '💥', power: 26, hint: 'Huge, but misses sometimes' };
    case 'double':
      return { id, name: 'Double Whack', emoji: '💫', power: 8, hint: 'Hits twice, if both land' };
    case 'slurp':
      return { id, name: 'Big Slurp', emoji: '🥤', power: 12, hint: 'Hits and heals you. Rests 2 turns' };
    case 'snack':
      return { id, name: 'Snack', emoji: '🍪', power: 0, hint: 'Heal a lot, once per battle' };
  }
}

export const ALL_MOVES: MoveId[] = ['tackle', 'special', 'guard', 'big', 'snack', 'double', 'slurp'];

export function fighterFromCard(c: Card): Fighter {
  return {
    name: c.name,
    element: c.element,
    look: c.look,
    level: c.level,
    maxHp: c.stats.hp,
    hp: c.stats.hp,
    atk: c.stats.atk,
    def: c.stats.def,
    spd: c.stats.spd,
    cooldown: 0,
    snackUsed: false,
  };
}

/** Whether a move can be picked right now. */
export function canUse(f: Fighter, id: MoveId): boolean {
  if (id === 'special') return f.cooldown === 0;
  if (id === 'slurp') return f.level >= SLURP_LEVEL && f.cooldown === 0;
  if (id === 'double') return f.level >= DOUBLE_LEVEL;
  if (id === 'big') return f.level >= BIG_MOVE_LEVEL;
  if (id === 'snack') return !f.snackUsed;
  return true;
}

export function cleanMove(f: Fighter, m: unknown): MoveId {
  return ALL_MOVES.includes(m as MoveId) && canUse(f, m as MoveId) ? (m as MoveId) : 'tackle';
}

const other = (s: Side): Side => (s === 'a' ? 'b' : 'a');
const PRIORITY: Record<MoveId, number> = { guard: 2, snack: 1, tackle: 0, special: 0, big: 0, double: 0, slurp: 0 };

/** Plays one turn. Changes the fighters in place and returns what happened, in order. */
export function playTurn(fs: Record<Side, Fighter>, moves: Record<Side, MoveId>, r: Rng): TurnEvent[] {
  const events: TurnEvent[] = [];
  const order: Side[] = ['a', 'b'];
  order.sort((x, y) => {
    const p = PRIORITY[moves[y]] - PRIORITY[moves[x]];
    if (p) return p;
    const s = fs[y].spd - fs[x].spd;
    return s || (r() < 0.5 ? -1 : 1);
  });
  const guarding: Record<Side, boolean> = { a: moves.a === 'guard', b: moves.b === 'guard' };
  const push = (e: Omit<TurnEvent, 'aHp' | 'bHp'>) => events.push({ ...e, aHp: fs.a.hp, bHp: fs.b.hp });

  for (const side of order) {
    const me = fs[side];
    const foe = fs[other(side)];
    if (me.hp <= 0 || foe.hp <= 0) break;
    const id = moves[side];
    const info = moveInfo(me, id);
    if (id === 'guard') {
      const heal = Math.min(me.maxHp - me.hp, Math.ceil(me.maxHp * 0.06));
      me.hp += heal;
      push({ by: side, move: id, text: `${me.name} curls up tight.`, heal });
      continue;
    }
    if (id === 'snack') {
      const heal = Math.min(me.maxHp - me.hp, Math.ceil(me.maxHp * 0.35));
      me.hp += heal;
      me.snackUsed = true;
      push({ by: side, move: id, text: `${me.name} munches a snack. Yum!`, heal });
      continue;
    }
    if (id === 'big' && r() < 0.3) {
      push({ by: side, move: id, text: `${me.name} used ${info.name}... and missed!`, miss: true });
      continue;
    }
    const mult = id === 'special' ? elementMult(me.element, foe.element) : 1;
    const crit = r() < 0.07;
    let hits = 1;
    if (id === 'double') hits = (r() < 0.9 ? 1 : 0) + (r() < 0.9 ? 1 : 0);
    if (!hits) {
      push({ by: side, move: id, text: `${me.name} used ${info.name}... and missed twice!`, miss: true });
      continue;
    }
    const scale = 0.6 + me.level * 0.12;
    let dmg = info.power * hits * scale * (2 * me.atk) / (me.atk + foe.def) * mult * (0.85 + r() * 0.15);
    if (crit) dmg *= 1.5;
    if (guarding[other(side)]) dmg *= 0.5;
    const d = Math.max(1, Math.round(dmg));
    foe.hp = Math.max(0, foe.hp - d);
    if (id === 'special' || id === 'slurp') me.cooldown = 3; // counts down once this turn, so 2 turns of rest
    const eff = mult > 1 ? 'strong' : mult < 1 ? 'weak' : undefined;
    let text = `${me.name} used ${info.name}!`;
    if (crit) text += ' A great hit!';
    if (eff === 'strong') text += " It's super strong!";
    if (eff === 'weak') text += " It's not very strong...";
    if (id === 'double' && hits === 1) text += ' Only one landed.';
    let heal: number | undefined;
    if (id === 'slurp') {
      heal = Math.min(me.maxHp - me.hp, Math.ceil(d * 0.6));
      me.hp += heal;
    }
    push({ by: side, move: id, text, dmg: d, crit, eff, heal });
    if (foe.hp <= 0) push({ by: other(side), move: 'tackle', text: `${foe.name} is out of puff!` });
  }
  for (const s of order) if (fs[s].cooldown > 0) fs[s].cooldown--;
  return events;
}

export function winner(fs: Record<Side, Fighter>): Side | null {
  if (fs.a.hp <= 0) return 'b';
  if (fs.b.hp <= 0) return 'a';
  return null;
}

/** The computer's pick for wild monsters. */
export function aiMove(me: Fighter, foe: Fighter, r: Rng): MoveId {
  if (!me.snackUsed && me.hp < me.maxHp * 0.35 && r() < 0.7) return 'snack';
  if (canUse(me, 'special') && elementMult(me.element, foe.element) >= 1 && r() < 0.6) return 'special';
  if (canUse(me, 'slurp') && me.hp < me.maxHp * 0.7 && r() < 0.5) return 'slurp';
  if (canUse(me, 'double') && r() < 0.35) return 'double';
  if (canUse(me, 'big') && r() < 0.3) return 'big';
  if (r() < 0.12) return 'guard';
  return 'tackle';
}

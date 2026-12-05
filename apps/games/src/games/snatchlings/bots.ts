// Computer players: buy the best thing they can afford, guard home, and sneak off to steal.
import { BASES, CREATURES, LANE_Y } from './data';
import { action, baseAt, isLocked, rand, type Player, type State } from './sim';

interface Brain { goal: 'buy' | 'steal' | 'home' | 'chase' | 'sell' | 'idle'; target: { x: number; y: number } | null; base: number; ped: number; uid: number; chase: number; until: number; think: number; noticed: number }
const brains = new Map<number, Brain>();

export function forgetBot(id: number) {
  brains.delete(id);
}

const BOT_NAMES = ['Sneaky Sal', 'Grabby Gus', 'Pocket Pip', 'Swipey Sue', 'Nabby Ned', 'Filch Fran', 'Pinchy Pete', 'Loot Lola'];
export const botName = (i: number) => BOT_NAMES[i % BOT_NAMES.length];

/** Picks where to walk next on the way to a spot: through the door of whichever base is in the way. */
function waypoint(p: Player, tx: number, ty: number) {
  const from = baseAt(p.x, p.y), to = baseAt(tx, ty);
  if (from === to) return { x: tx, y: ty };
  if (from >= 0) {
    // line up with the door, then walk straight out
    const b = BASES[from];
    return Math.abs(p.x - b.doorIn.x) < 45 ? b.doorOut : b.doorIn;
  }
  if (to >= 0) {
    const b = BASES[to];
    return Math.abs(p.x - b.doorOut.x) < 45 && Math.abs(p.y - b.doorOut.y) < 70 ? b.doorIn : b.doorOut;
  }
  return { x: tx, y: ty };
}

export function botStep(s: State, p: Player, dt: number) {
  let b = brains.get(p.id);
  if (!b) brains.set(p.id, (b = { goal: 'idle', target: null, base: -1, ped: -1, uid: -1, chase: -1, until: 0, think: 0, noticed: -1 }));
  b.think -= dt;
  const mine = s.bases[p.base];
  const free = mine.peds.indexOf(-1);

  // defend: someone is running off with one of ours
  const thief = s.players.find((q) => q.carry?.base === p.base && q.stunUntil <= s.t);
  // (they take a moment to notice, so a quick thief can get away)
  if (!thief) b.noticed = -1;
  else if (b.noticed < 0) b.noticed = s.t + 0.6 + rand(s) * 1.2;
  if (thief && !p.carry && b.noticed <= s.t) { b.goal = 'chase'; b.chase = thief.id; }

  if (b.think <= 0 && b.goal !== 'chase') {
    b.think = 0.8 + rand(s) * 0.8;
    if (p.carry) b.goal = 'home';
    else if (b.goal === 'idle' || b.until < s.t) {
      // the best thing on the parade we can afford and that hasn't walked past yet
      const affordable = free >= 0 ? s.parade.filter((w) => CREATURES[w.cid].price <= p.cash && w.x < 1700) : [];
      affordable.sort((a, c) => CREATURES[c.cid].income - CREATURES[a.cid].income);
      const worth = affordable[0];
      const stealable: { base: number; ped: number; v: number }[] = [];
      if (free >= 0) s.bases.forEach((o, bi) => {
        if (bi === p.base || isLocked(s, bi)) return;
        o.peds.forEach((cid, i) => { if (cid >= 0 && !o.out[i]) stealable.push({ base: bi, ped: i, v: CREATURES[cid].income * (o.owner < 0 ? 2 : 1) }); });
      });
      stealable.sort((a, c) => c.v - a.v);
      const myBest = Math.max(1, ...mine.peds.map((c) => (c >= 0 ? CREATURES[c].income : 0)));
      // base full: make room if something much better is walking by
      if (free < 0) {
        let cheap = 0;
        mine.peds.forEach((c, i) => { if (CREATURES[c].income < CREATURES[mine.peds[cheap]].income) cheap = i; });
        const better = s.parade.some((w) => CREATURES[w.cid].price <= p.cash + CREATURES[mine.peds[cheap]].price / 2 && CREATURES[w.cid].income > CREATURES[mine.peds[cheap]].income * 1.5 && w.x < 1500);
        if (better && !mine.out[cheap]) { b.goal = 'sell'; b.ped = cheap; b.until = s.t + 8; return move(p, b, s, p.x, p.y); }
      }
      if (s.t > 45 && stealable.length && (stealable[0].v >= myBest || rand(s) < 0.25) && rand(s) < 0.6) {
        const t = stealable[Math.floor(rand(s) * Math.min(3, stealable.length))];
        b.goal = 'steal'; b.base = t.base; b.ped = t.ped; b.until = s.t + 25;
      } else if (worth) {
        b.goal = 'buy'; b.uid = worth.uid; b.until = s.t + 20;
      } else if (!isLocked(s, p.base) && mine.lockReadyAt <= s.t && rand(s) < 0.3) {
        b.goal = 'home'; b.until = s.t + 10;
      } else {
        b.goal = 'idle'; b.until = s.t + 2;
      }
    }
  }

  let tx = p.x, ty = p.y;
  let wantGrab = false, wantBonk = false;
  if (p.carry) b.goal = 'home';
  if (b.goal === 'chase') {
    const q = s.players.find((x) => x.id === b.chase);
    if (!q || !q.carry || q.carry.base !== p.base) b.goal = 'idle';
    else {
      tx = q.x; ty = q.y;
      if (Math.hypot(q.x - p.x, q.y - p.y) < 60) wantBonk = true;
    }
  } else if (b.goal === 'buy') {
    const w = s.parade.find((x) => x.uid === b.uid);
    if (!w || CREATURES[w.cid].price > p.cash) b.goal = 'idle';
    else {
      // aim a little ahead of it, it keeps walking
      tx = w.x + 30; ty = LANE_Y;
      const a = action(s, p);
      if (a.kind === 'buy' && a.walker.uid === w.uid) wantGrab = true;
    }
  } else if (b.goal === 'steal') {
    const o = s.bases[b.base];
    if (o.peds[b.ped] < 0 || o.out[b.ped] || (isLocked(s, b.base) && baseAt(p.x, p.y) !== b.base)) b.goal = 'idle';
    else {
      const q = BASES[b.base].peds[b.ped];
      tx = q.x; ty = q.y;
      const a = action(s, p);
      if (a.kind === 'steal' && a.base === b.base && a.ped === b.ped) wantGrab = true;
    }
  } else if (b.goal === 'sell') {
    const q = BASES[p.base].peds[b.ped];
    if (mine.peds[b.ped] < 0) b.goal = 'idle';
    else {
      tx = q.x; ty = q.y;
      const a = action(s, p);
      if (a.kind === 'sell' && a.ped === b.ped) wantGrab = true;
    }
  } else if (b.goal === 'home') {
    const home = BASES[p.base];
    if (p.carry) { tx = home.spawn.x; ty = home.spawn.y; }
    else {
      tx = home.button.x; ty = home.button.y;
      if (action(s, p).kind === 'lock') { wantGrab = true; b.goal = 'idle'; }
    }
  }
  // bonk a thief standing in our base
  for (const q of s.players) if (q !== p && baseAt(q.x, q.y) === p.base && Math.hypot(q.x - p.x, q.y - p.y) < 60 && p.bonkAt <= s.t) wantBonk = true;

  if (wantGrab) p.input.grab++;
  if (wantBonk && p.bonkAt <= s.t) p.input.bonk++;
  move(p, b, s, tx, ty);
}

function move(p: Player, b: Brain, s: State, tx: number, ty: number) {
  const wp = waypoint(p, tx, ty);
  const dx = wp.x - p.x, dy = wp.y - p.y, len = Math.hypot(dx, dy);
  // bots are slower than people, and only just faster than someone carrying, so a thief can get away
  const slow = b.goal === 'chase' ? 0.64 : 0.8;
  p.input.mx = len > 6 ? (dx / len) * slow : 0;
  p.input.my = len > 6 ? (dy / len) * slow : 0;
  void s;
}

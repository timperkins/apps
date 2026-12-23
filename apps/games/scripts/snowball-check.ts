// Plays Snowball Town without a browser. `npm run snowball-check`.
// 1. Rounds with only computer snowballs: they must grow at a good pace, steal, fight, and somebody must win.
// 2. Two devices in one room with a slow connection: both must agree on who has what and who won.
import { CYCLE, KINDS, makeTown, ROLL } from '../src/games/snowball-town/data';
import { Sim, type Out, type Tell } from '../src/games/snowball-town/sim';

const fail = (m: string) => { console.error('✗ ' + m); process.exitCode = 1; };
let seed = 11;
const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const DT = 1 / 60;

/** A person who always goes for the closest thing they can pick up, and throws a lot. */
function person(s: Sim, dt: number) {
  const b = s.me!; let best = 1e9;
  if (s.phase === 'fight') { b.in = { x: Math.sin(s.T), z: Math.cos(s.T * 0.7) }; s.throwAt(b); if (rand() < dt) s.dash(b); return; }
  for (const it of s.items) { if (it.o || it.path || KINDS[it.k].need > b.r) continue; const d = Math.hypot(it.x - b.x, it.z - b.z); if (d - KINDS[it.k].vol * 2 < best) { best = d - KINDS[it.k].vol * 2; b.in = { x: (it.x - b.x) / d, z: (it.z - b.z) / d }; } }
}

const town = makeTown(5);
const all = Math.cbrt(town.reduce((n, i) => n + KINDS[i.k].vol, 0));
console.log(`${town.length} things in a town, ${all.toFixed(1)} big if one snowball got it all`);
if (JSON.stringify(town) !== JSON.stringify(makeTown(5))) fail('the same seed made two different towns');

let wins = 0, steals = 0; const ends: number[] = [];
const ROUNDS = 6, s = new Sim(1234, 'me', rand);
s.enter('Tester');
for (let n = 0; n < ROUNDS; n++) {
  const at: string[] = []; let next = 0, winner = '', fightEnd = 0;
  while (s.n === n) {
    person(s, DT); s.step(DT); s.out.length = 0;
    if (s.phase === 'roll' && s.t >= next) { const l = [...s.balls.values()].map((b) => b.r).sort((a, b) => b - a); at.push(`${next}s ${s.me!.r.toFixed(1)}/${l[0].toFixed(1)}/${l[l.length - 1].toFixed(1)}`); next += 30; if (process.argv.includes('--why')) for (const b of s.balls.values()) console.log(b.u, b.r.toFixed(2), b.x.toFixed(0), b.z.toFixed(0), 'can reach', s.items.filter((i) => !i.o && KINDS[i.k].need <= b.r).length, 'after', KINDS[s.items[Math.max(0, b.ai.item)].k].id); }
    for (const e of s.events.splice(0)) { if (e.k === 'over') steals++; if (e.k === 'phase' && e.p === 'over') { winner = s.rank[0]; fightEnd = s.standings().filter((b) => !b.out).length; } }
    for (const b of s.balls.values()) if (![b.x, b.z, b.r, b.hp].every(Number.isFinite)) { fail('a number went bad'); process.exit(1); }
  }
  if (!winner) fail(`round ${n} had no winner`);
  if (winner === 'me') wins++;
  ends.push(+at[at.length - 1].split('/')[1]);
  console.log(`town ${n + 1}: you/biggest/smallest ${at.join('  ')}  winner ${winner}, ${fightEnd} left`);
}
if (Math.min(...ends) < 4.5) fail('the biggest snowball stays too small to pick up houses');
if (!steals) fail('nobody ever rolled over anybody');
console.log(`✓ ${ROUNDS} towns, ${steals} snowballs rolled over, the tester won ${wins}`);

// ---------- two devices ----------
const A = new Sim(77, 'aa', rand), B = new Sim(77, 'bb', rand), LAG = 0.09;
A.enter('Ann'); B.host = false; B.enter('Bob');
const wire: { at: number; to: Sim; m: Out }[] = []; let now = 0; const tells: { at: number; to: Sim; l: Tell[]; T: number }[] = [];
let agree = 0;
while (A.n < 2) {
  now += DT;
  person(A, DT); person(B, DT);
  for (const [x, y] of [[A, B], [B, A]]) {
    x.step(DT); x.events.length = 0;
    for (const m of x.out.splice(0)) wire.push({ at: now + LAG, to: y, m: JSON.parse(JSON.stringify(m)) });
    tells.push({ at: now + LAG, to: y, l: [...x.balls.values()].filter((b) => b.mine).map((b) => x.tell(b)), T: x.T });
  }
  while (wire.length && wire[0].at <= now) { const w = wire.shift()!; w.to.hear(w.m); }
  while (tells.length && tells[0].at <= now) { const w = tells.shift()!; for (const t of w.l) w.to.told(t, t[0][0] === 'b' && t[0] !== 'bb', DT); w.to.keep(new Set(w.l.map((t) => t[0])), DT); if (w.to === B) B.clock(w.T + LAG); }
  if (A.phase === 'roll' && Math.abs(A.t - (ROLL - 1)) < DT / 2) {
    const same = A.items.filter((it, i) => it.o === B.items[i].o).length / A.items.length;
    console.log(`  both devices agree on ${(same * 100).toFixed(1)}% of the town, ${A.balls.size} and ${B.balls.size} snowballs`);
    if (same < 0.97) fail('the two devices see different towns');
    if (A.balls.size !== 5 || B.balls.size !== 5) fail('not everybody is there');
  }
  if (A.phase === 'over' && A.left < 4 && agree < A.n + 1) { agree++; if (A.rank.join() !== B.rank.join()) fail(`they disagree about who won: ${A.rank} and ${B.rank}`); else console.log(`  both say ${A.rank[0]} won`); }
}
if (agree < 2) fail('the two devices never got to the prizes');
console.log(`✓ two devices, ${(now / CYCLE).toFixed(1)} rounds with ${LAG * 1000} ms of lag`);

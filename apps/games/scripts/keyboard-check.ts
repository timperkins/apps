// Plays Keyboard Escape without a browser. `npm run keyboard-check`.
// 1. A careful player has to get through every kind of stage, walking and running, with no upgrades but the speed the boulder asks for.
// 2. Money: the first treadmill has to come quickly, and 25,000,000 speed has to be possible.
import { buy, clean, jumpHeight, perBounce, costOf, fresh, metersOf, mostOf, needFor, perClick, Sim, slip, stagePay, under, LOBBY } from '../src/games/keyboard-escape/sim';
import { crushY, kindOf, slideX, spinAngle, spikeUp, startOf, HALF, type Block } from '../src/games/keyboard-escape/world';

let bad = 0; const ok = (what: string, v: boolean) => { if (!v) { bad++; process.exitCode = 1; } console.log(`${v ? 'ok  ' : 'FAIL'} ${what}`); };
const DT = 1 / 60;

/** Somebody careful: looks at the next key, waits for traps, jumps at the edge. */
let goal: Block | null = null;
function play(s: Sim, run: boolean) {
  const st = s.stage(s.at), flat = [...st.blocks, ...s.stage(s.at + 1).blocks].sort((a, b) => a.d - b.d);
  const i = flat.findIndex((b) => s.d <= b.d + b.l / 2 + 0.2), here = flat[i] as Block, next = flat[i + 1];
  const edge = here.d + here.l / 2, gap = next.d - next.l / 2 - edge, v = metersOf(s.points) * s.boost.speed, nx = (t: number) => slideX(next, t);
  if (goal?.k === 'tramp' && !s.ground && s.vy > 11) goal = flat[flat.indexOf(goal) + 1];
  s.in.run = run || !!st.chase; s.in.d = 1; s.in.x = 0;
  const aim = s.ground ? (gap > 0.1 && s.d > here.d - 0.5 ? Math.max(here.x - here.w / 2 + 0.3, Math.min(here.x + here.w / 2 - 0.3, nx(s.t + 0.5))) : s.x) : goal ? slideX(goal, s.t + 0.1) : s.x, dx = aim - s.x; if (Math.abs(dx) > 0.3 && !(s.ground && here.k === 'floor')) s.in.x = Math.sign(dx) * Math.min(1, Math.abs(dx));
  if (s.ground) {
    if (here.k === 'slide') s.in.x = 0;
    if (gap > 0.1 && here.k !== 'tramp' && s.d > edge - 0.9) {
      const fly = 0.45 + gap / v * 0.3, off = Math.abs(nx(s.t + fly) - s.x), far = here.k === 'slide' || next.k === 'slide' ? next.w / 2 - 0.3 : next.w / 2 + 1.6;
      if (off < far) { s.jump(); goal = next; } else s.in.d = s.d > edge - 0.5 ? -0.3 : 0;
    }
  } else if (goal && s.d > goal.d - goal.l / 2 + Math.min(0.5, goal.l * 0.25)) s.in.d = 0;
  for (const c of st.crush) if (s.d < c.d - c.l / 2 && s.d > c.d - c.l / 2 - 1.8) { for (let t = 0; t < (c.l + 2.4) / v + 0.15; t += 0.04) if (crushY(c, s.t + t) < 4) { s.in.d = 0; break; } }
  for (const p of st.spin) { const a = spinAngle(p, s.t + 0.12), dd = s.d - p.d; if (Math.hypot(s.x, dd) < 6.3 && s.ground && Math.abs(s.x * Math.sin(a) - dd * Math.cos(a)) < 1.3) { s.jump(); goal = s.d > edge - 5 ? next : null; } if (Math.abs(s.x - 3) > 0.4 && (s.d > p.d - 11)) s.in.x = Math.sign(3 - s.x); if (s.x < 2 && s.d > p.d - 7 && s.d < p.d) s.in.d = 0; }
  for (const p of st.spikes) if (s.d < p.d - p.l / 2 && s.d > p.d - p.l / 2 - 1.6 && s.x * p.side >= 0) { const T = (p.l + 1.8) / v; if (spikeUp(p, s.t) > 0.1 || spikeUp(p, s.t + T) > 0.5) s.in.d = 0; }
  if (st.spikes.length && Math.abs(s.x) < 1) s.in.x = 1;
}

const LAST = 60, rows: string[] = [];
for (const [run, jump] of [[false, 100], [true, 100], [true, 1e7]] as const) {
  const s = new Sim({ ...fresh(), jump }), tries = new Map<number, number>(), took = new Map<number, number>(); let stuck = 0, since = 0;
  s.d = -3; s.in.d = 1;
  for (let f = 0; f < 60 * 60 * 60 && s.at <= LAST; f++) {
    if (!s.at) { s.in.d = 1; s.in.x = 0; s.step(DT); continue; }
    // trained just enough for the next boulder, and running slowly where it isn't a chase, like the custom speeds are for
    const st = s.stage(s.at); s.save.max = Math.max(165, needFor(s.at)); s.slot = st.chase ? -1 : 2; s.save.slots[2] = 140;
    play(s, run); const was = s.at; s.step(DT); since += DT;
    for (const e of s.events.splice(0)) { if (e.k === 'out') tries.set(s.check, (tries.get(s.check) ?? 0) + 1); if (e.k === 'stage') { took.set(e.n, since); since = 0; } }
    if ((tries.get(s.check) ?? 0) > 25) { stuck = was; break; }
    if (since > 90) { stuck = was; break; }
  }
  ok(`${run ? 'running' : 'walking'}${jump > 100 ? ' with a huge jump' : ''}: gets through ${LAST} stages${stuck ? `, stuck in ${stuck} (${kindOf(stuck)}) at ${(s.d - startOf(stuck)).toFixed(1)} m` : ''}`, !stuck && s.at > LAST);
  const by = new Map<string, number[]>(); for (let n = 1; n <= LAST; n++) { const k = kindOf(n), l = by.get(k) ?? []; l.push(tries.get(n) ?? 0); by.set(k, l); }
  rows.push(`${run ? 'run ' : 'walk'} knocked out per stage: ${[...by].map(([k, l]) => `${k} ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1)}`).join(', ')}; ${[...took.values()].reduce((a, b) => a + b, 0).toFixed(0)} s`);
}
rows.forEach((r) => console.log(r));

/** Runs the chase of a stage flat out. */
function chase(n: number, max: number, run = true) { const s = new Sim({ ...fresh(), max, best: n }); s.go(Math.floor((n - 1) / 10) + 1); s.d = startOf(n) + 1; s.at = s.check = n; for (let i = 0; i < 1800 && s.at === n; i++) { s.in.d = 1; s.in.run = run; const c = s.stage(n).chase!; if (s.d > c.to - 0.7 && s.ground) s.jump(); s.step(DT); if (s.events.splice(0).some((e) => e.k === 'out' && e.by === 'boulder')) return false; } return true; }
ok('walking isn’t enough for the first boulder, running is', !chase(3, 165, false) && chase(3, 165));
ok('keyboard 1 can be done without training', [3, 6, 10].every((n) => chase(n, 165)));
ok('keyboard 2 needs the treadmill', !chase(20, 165));
ok('the number on the boulder sign is right', [13, 20, 50, 100, 400].every((n) => chase(n, needFor(n)) && (needFor(n) < 200 || !chase(n, needFor(n) * 0.7))));
/** How high you get above a trampoline, or above the floor without one. */
function height(tramp: boolean, jump: boolean) { const s = new Sim(fresh()); if (tramp) { s.x = LOBBY.tramp.x; s.d = LOBBY.tramp.d; s.y = 2; s.ground = false; } let top = 0; for (let i = 0; i < 150; i++) { if (jump) s.jump(); s.step(DT); if (!tramp || s.vy > 0) top = Math.max(top, s.y - (tramp ? 0.35 : 0)); } return top; }
const [floor, boing, high] = [height(false, true), height(true, false), height(true, true)]; ok(`a trampoline goes higher: jump ${floor.toFixed(1)} m, trampoline ${boing.toFixed(1)} m, with a jump ${high.toFixed(1)} m`, boing > floor * 2 && high > boing);
ok('you need the trampoline for the high keys', Array.from({ length: 90 }, (_, i) => new Sim(fresh()).stage(i + 1)).filter((s) => s.kind === 'bounce').every((s) => s.blocks.filter((b) => b.y > 3).length === 4 && s.blocks[2].y > floor + 0.5 && s.blocks[2].y < boing - 0.5));
const r = new Sim(fresh()); r.x = LOBBY.tramp.x; r.d = LOBBY.tramp.d; r.y = 1; r.ground = false; let n0 = 0; for (let i = 0; i < 1200; i++) { r.step(DT); n0 += r.events.splice(0).filter((e) => e.k === 'boing').length; }
ok(`the trampoline trains by itself (${n0} bounces in 20 s)`, n0 >= 12 && Math.abs(r.save.jump - 100 - n0) < 1e-6);
ok('jumping in time gives half more, and the upgrades work', perBounce(r.save, true) === 1.5 && (r.save.caps = 1000, buy(r.save, 'bounce') && buy(r.save, 'spring')) && perBounce(r.save, false) === 2 && perBounce(r.save, true) === 2 * 1.625);
const up = (p: number, hold: boolean) => { const q = new Sim({ ...fresh(), jump: p }); let top = 0; q.jump(); q.hold = hold; for (let i = 0; i < 3000; i++) { q.step(DT); top = Math.max(top, q.y); if (i > 5 && q.ground) break; } return top; };
ok(`holding jump goes ${up(100, true).toFixed(1)} m at 100, ${up(200, true).toFixed(1)} m at 200, ${up(1000, true).toFixed(1)} m at 1,000, ${up(1e5, true).toFixed(1)} m at 100,000`, up(1000, true) > up(100, true) * 1.8 && up(200, true) > up(100, true) && up(1e12, true) > 1000);
ok(`there's no top: ${up(1e7, true).toFixed(0)} m at 10 million, ${up(1e9, true).toFixed(0)} m at a billion, and you land again`, up(1e9, true) > up(1e7, true) * 3.5 && (() => { const q = new Sim({ ...fresh(), jump: 1e9 }); q.jump(); q.hold = true; let i = 0; do q.step(DT); while (!q.ground && ++i < 2000); return q.ground && i > 300; })());
ok('holding jump on the training room’s trampoline goes all the way up too', (() => { const q = new Sim({ ...fresh(), jump: 1e7 }); q.x = LOBBY.tramp.x; q.d = LOBBY.tramp.d; q.y = 2; q.ground = false; q.hold = true; let top = 0; for (let i = 0; i < 400; i++) { q.step(DT); top = Math.max(top, q.y); } return top > jumpHeight(1e7); })());
ok('a tap is a normal jump however much you trained', Math.abs(up(1e7, false) - up(100, true)) < 0.5);
ok('a save from before the jump training still works', clean({ max: 500, caps: 10 }).jump === 100 && jumpHeight(100) > 1.8);
console.log('boulder needs:', [3, 10, 20, 30, 50, 100, 200, 400, 600].map((n) => `stage ${n}: ${needFor(n).toLocaleString()}`).join(', '));

const s = new Sim({ ...fresh(), has: true, start: true }); s.x = LOBBY.mill.x; s.d = LOBBY.mill.d;
for (let i = 0; i < 600; i++) s.step(DT);
ok('10 seconds on the treadmill: 10 speed and 1 sticky', Math.abs(s.save.max - 175) < 0.2 && Math.abs(s.save.sticky - 1) < 0.05);
ok('a click gives half a second’s worth, +25% more with the upgrade', s.click() === 0.5 && (s.save.click = 1, s.click() === 0.625) && perClick(s.save) === 0.625);
const p = fresh(); p.caps = 1e5; ok('upgrades need a treadmill', !buy(p, 'rate') && buy(p, 'mill') && !buy(p, 'mill')); const m = mostOf(p, 'rate'); ok(`100,000 gold buy +${m} a second`, m > 100 && costOf(p, 'rate', m) <= p.caps && costOf(p, 'rate', m + 1) > p.caps && buy(p, 'rate', m) && p.caps >= 0 && p.rate === m + 1);
ok('a higher stage always gives more gold', Array.from({ length: 300 }, (_, i) => stagePay(i + 2) > stagePay(i + 1)).every(Boolean)); ok('keycaps from before are still there as gold', clean({ caps: 77 }).caps === 77);
let t = 0, n = 0; while (t < 25) t += stagePay(++n); ok(`the treadmill takes ${n} stages`, n <= 4);
ok('sticky points stop you sooner', slip(0) > slip(20) * 1.3 && slip(1e9) > 0);
ok('custom speeds stay under the top speed', under(500, 165) === 164 && under(-4, 165) === 10);
ok('a broken save still works', clean('x').max === 165 && clean({ max: 'a', slots: [null, 1e9], caps: NaN }).slots.every((v) => v < 165));
ok('25,000,000 speed still moves in a way you can see', metersOf(25e6) > 150 && metersOf(25e6) < 260 && HALF === 6);
const z = new Sim({ ...fresh(), max: 25e6 }); z.go(1); for (let i = 0; i < 3000; i++) { z.in.d = 1; z.in.run = true; if (i % 40 === 0) z.jump(); z.step(DT); } ok('going that fast doesn’t break anything', [z.x, z.y, z.d, z.save.caps].every(Number.isFinite));
console.log(bad ? `${bad} failed` : 'all good');

// H&S noises check: hiders get asked, points add up, rings don't give away more than they should, bots play along, and
// a whole round with bots still ends. npm run hs-check
import { BURP, HICCUP, NOISES, PICK_TIME, QUACK, SQUEAK, botNoise, ringAt } from '../src/games/hide-and-seek/noises';
import { HIDER, Host, SEEKER, packP, unpackP, type Fx, type P } from '../src/games/hide-and-seek/sim';

let bad = 0;
const ok = (good: boolean, m: string) => { console.log(`  ${good ? '✓' : '✗'} ${m}`); if (!good) bad++; };
const DT = 1 / 20;
/** A host with its own clock. */
function make(prop: boolean, people: number, bots: number, seekers: number) {
  const h = new Host();
  let t = 0;
  h.now = () => t;
  h.prop = prop;
  const ps = Array.from({ length: people }, (_, i) => h.add(`P${i + 1}`));
  for (let i = 0; i < bots; i++) h.addBot();
  h.setSeekers(seekers); h.setMinutes(3);
  h.start();
  return { h, ps, time: () => t, step() { t += DT; h.tick(DT); return h.takeFx(); } };
}

{
  // three people, nobody moves: one seeker far away
  const { h, step, time } = make(false, 4, 0, 1);
  const all = [...h.players.values()], seeker = all.find((p) => p.role === SEEKER)!, [a, b, c] = all.filter((p) => p.role === HIDER);
  let n = 0;
  while (!h.noiseEnd && n++ < 2000) step();
  ok(h.phase === 'seek' && !!h.noiseEnd, `the first noise comes ${time().toFixed(0)} s into the round`);
  const s = h.snapshot();
  ok(s.t === 's' && !!s.nz && s.nz > s.time, 'everyone is told how long there is to pick');
  h.handle(a.id, { t: 'noise', n: BURP }); h.handle(b.id, { t: 'noise', n: SQUEAK });
  h.handle(a.id, { t: 'noise', n: BURP }); h.handle(seeker.id, { t: 'noise', n: BURP }); h.handle(c.id, { t: 'noise', n: HICCUP }); h.handle(c.id, { t: 'noise', n: 77 });
  ok(a.pts === 10 && b.pts === 1 && seeker.pts === 0 && !c.noisy, 'a burp is 10, a squeak is 1, one each, and only for hiders');
  const heard: Fx[] = [...h.takeFx()];
  for (let i = 0; i < (PICK_TIME + 1) / DT; i++) heard.push(...step());
  const noises = heard.filter((f) => f.k === 'noise');
  ok(noises.length === 3 && noises.some((f) => f.id === c.id && f.n === HICCUP) && c.pts === 0, 'not picking gives you the hiccups for 0');
  const burp = noises.find((f) => f.n === BURP)!;
  ok(Math.hypot(burp.x! - a.x, burp.y! - a.y) < 0.02, 'a burp shows the exact spot');
  ok(!h.noiseEnd, 'then it is quiet again');
  const back = unpackP(packP(a), {} as Partial<P>);
  ok(back.pts === 10 && back.noisy === true, 'friends see the points');
  h.handle(a.id, { t: 'noise', n: BURP });
  ok(a.pts === 10, 'no noises in between');
  // run it out: nobody gets found
  n = 0;
  while (h.phase === 'seek' && n++ < 6000) step();
  ok(a.pts === 20 && h.win.startsWith('Hiders win') && h.win.includes(`${a.name}, 20 points`), `the end: "${h.win}"`);
}
{
  let far = 0, inside = true;
  for (let i = 0; i < 4000; i++) for (const k of [SQUEAK, QUACK]) { const r = ringAt(10, 10, k), d = Math.hypot(r.x - 10, r.y - 10); if (d > NOISES[k].r) inside = false; if (k === SQUEAK) far += d / 4000; }
  ok(inside && far > 2, `the hider is always inside the ring, and a squeak's ring is off by ${far.toFixed(1)} steps`);
  const count = (d: number) => { let b = 0; for (let i = 0; i < 4000; i++) if (botNoise(d) === BURP) b++; return b / 40; };
  ok(count(40) > 40 && count(5) < 8, `bots burp ${count(40).toFixed(0)}% of the time when it's safe, ${count(5).toFixed(0)}% when it isn't`);
}
for (const prop of [false, true]) {
  // whole rounds with bots only
  let caught = 0, made = 0, hic = 0, rounds = 0, secs = 0;
  for (let r = 0; r < 6; r++) {
    const { h, step, time } = make(prop, 0, 9, 2);
    let n = 0;
    while (h.phase !== 'end' && n++ < 5000) for (const f of step()) { if (f.k === 'noise') { made++; if (f.n === HICCUP) hic++; } if (f.k === 'caught') caught++; }
    if (h.phase === 'end') rounds++;
    secs += time() / 6;
  }
  ok(rounds === 6 && made > 40 && hic === 0, `${prop ? 'Prop Hunt' : 'normal'}: 6 bot rounds end (about ${secs.toFixed(0)} s), ${made} noises, ${caught} of 42 hiders caught`);
}
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('H&S noises ok');

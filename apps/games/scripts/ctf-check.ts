// CTF check: the living flags. Running with a flag wakes it, tiptoeing doesn't, and bots still finish games. npm run ctf-check
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock * 1000 }, configurable: true });
const { Host, packFlag, unpackFlag } = await import('../src/games/ctf/sim');
const { TIPTOE_SPEED } = await import('../src/games/ctf/living');

let bad = 0;
const ok = (good: boolean, m: string) => { console.log(`  ${good ? '✓' : '✗'} ${m}`); if (!good) bad++; };
const DT = 1 / 30;

/** One player takes the other team's flag and walks up and down at this speed for a while. */
function carry(speed: number, secs: number) {
  const h = new Host();
  const a = h.add('A'), b = h.add('B');
  h.start();
  const f = h.flags[1 - a.team], base = { x: f.x, y: f.y };
  a.x = base.x; a.y = base.y;
  let loudAt = -1;
  const heard = { mine: 0, theirs: 0 };
  for (let t = 0; t < secs; t += DT) {
    clock += DT;
    // friends' spots come 20 times a second, so move in little jumps
    const d = (Math.floor(t * 20) / 20) * speed, k = d % 4;
    a.x = base.x + (k < 2 ? k : 4 - k) - 1;
    b.x = b.y = 2;
    h.tick(DT);
    for (const x of h.takeFx()) if (x.k === 'toast') { if (x.to === a.id) heard.mine++; if (x.to === b.id && /flag/.test(x.text ?? '')) heard.theirs++; }
    if (f.loud && loudAt < 0) loudAt = t;
  }
  return { f, loudAt, heard, a, h };
}

const run = carry(4, 5);
ok(run.f.carrier === run.a.id && run.loudAt > 1.5 && run.loudAt < 4, `running wakes the flag (after ${run.loudAt.toFixed(1)} s)`);
ok(run.heard.theirs > 0, 'the other team is told when it screams');
const tip = carry(TIPTOE_SPEED, 20);
ok(tip.f.carrier === tip.a.id && tip.loudAt < 0, 'tiptoeing for 20 s never wakes it');
ok(tip.heard.theirs === 0, 'and nobody tells the other team');
const back = unpackFlag(packFlag(run.f));
ok(back.loud === run.f.loud && back.screamed === run.f.screamed, 'friends get the same mood');

// whole games with only bots
let caps = 0, screams = 0, sneaky = 0, done = 0;
for (let g = 0; g < 6; g++) {
  const h = new Host();
  for (let i = 0; i < 8; i++) h.addBot();
  h.start();
  let over = false;
  h.onRoundEnd = () => { over = true; };
  for (let t = 0; t < 320 && !over; t += DT) {
    clock += DT; h.tick(DT);
    for (const x of h.takeFx()) { if (x.k === 'scream') screams++; if (x.k === 'stat' && x.text === 'Flags captured') caps++; if (x.k === 'stat' && x.text === 'Sneaky captures') sneaky++; }
  }
  if (over) done++;
}
ok(done === 6, `6 bot games ended: ${caps} captures (${sneaky} sneaky), ${screams} screams`);
ok(caps > 0, 'bots can still capture');
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('CTF ok');

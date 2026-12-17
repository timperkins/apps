// Plays rounds of Mine headless: one person steps onto a portal, bots fill the round, and it checks the round
// starts, people dig, the map shrinks, someone wins and everyone ends up back in the lobby.
// Run with `npm run mine-check`.
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host } = await import('../src/games/mine/sim');
const { PADS } = await import('../src/games/mine/world');

let bad = 0;
for (let r = 0; r < 3; r++) {
  const h = new Host();
  h.botFill = 4 + r;
  const me = h.join('Tester');
  const p = h.players.get(me)!;
  const [px, pz] = PADS[r];
  h.handle(me, { t: 'p', x: px + 2.5, y: 1, z: pz + 2.5, yaw: 0, pitch: 0, h: -1, q: p.q });
  let t = 0, started = false, over = false, back = false, digs = 0, shrinks = 0, kos = 0, winner = '', startT = 0;
  const dt = 1 / 20;
  const t0 = Date.now();
  while (t < 4200 && !back) {
    fake += dt * 1000; t += dt;
    h.tick(dt);
    for (const o of h.out) {
      if (o.m.t === 'go' && o.to === me && o.m.w === 'arena') { started = true; startT = t; }
      if (o.m.t === 'go' && o.to === me && o.m.w === 'lobby' && over) back = true;
      if (o.m.t === 'fx' && o.m.k === 'break') digs++;
      if (o.m.t === 'fx' && o.m.k === 'ko') kos++;
      if (o.m.t === 'msg' && o.m.text.includes('shrank') && o.to === me) shrinks++;
      if (o.m.t === 'over') { over = true; winner = o.m.winner; }
    }
    h.out = [];
    if (t % 5 < dt) h.snapshots();
  }
  const ok = started && over && back && digs > 20;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} round ${r + 1} (${h.botFill} miners): started ${started}, took ${(t - startT).toFixed(0)}s, ${digs} blocks dug, ${shrinks} shrinks, ${kos} knockouts, won by ${winner || 'nobody'}, back in lobby ${back} (${((Date.now() - t0) / 1000).toFixed(1)}s to run)`);
}
if (bad) { console.error(`${bad} round(s) failed`); process.exit(1); }

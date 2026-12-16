// Plays one round of Battle with bots only on each of the 20 maps, headless, and checks every round ends with a
// winner. Run with `npm run battle-check`.
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host } = await import('../src/games/battle/sim');
const { MAPS, World } = await import('../src/games/battle/maps');

let bad = 0;
for (let m = 0; m < MAPS.length; m++) {
  const w = new World(m);
  const h = new Host(m);
  h.botFill = 8;
  h.newRound(m);
  let t = 0, over = false, picks = 0, opens = 0, kos = 0;
  const dt = 1 / 30;
  while (t < 400 && !over) {
    fake += dt * 1000; t += dt;
    h.tick(dt);
    for (const o of h.out) {
      if (o.m.t === 'over') over = true;
      if (o.m.t === 'fx' && o.m.k === 'pick') picks++;
      if (o.m.t === 'fx' && o.m.k === 'open') opens++;
      if (o.m.t === 'fx' && o.m.k === 'ko') kos++;
    }
    h.out = [];
  }
  const ok = over && h.winner && w.spawns.length >= 8 && w.chests.length >= 5;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${MAPS[m].name.padEnd(17)} ${w.boxes.length} boxes, ${w.chests.length} chests, ${w.spawns.length} spawns · round took ${t.toFixed(0)}s, ${picks} pickups, ${opens} chests opened, ${kos} knockouts, won by ${h.winner || 'nobody'}`);
}
if (bad) { console.error(`${bad} map(s) failed`); process.exit(1); }

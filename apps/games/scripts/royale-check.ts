// Checks Build Royale headless: every named place has loot, then bots-only rounds must each end with one winner.
// Run with `npm run royale-check` (ROUNDS=n for more).
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host, WEAPONS, SLOTS } = await import('../src/games/build-royale/sim');
const { MODE, PLACES, SURF_WIDE, chute, fall, island } = await import('../src/games/build-royale/world');

let bad = 0;
const check = (ok: unknown, text: string) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${text}`); };
const w = island();
console.log(`${w.boxes.length} boxes, ${w.trees.length} trees, ${w.chests.length} chests, ${w.spots.length} loot spots`);
for (const p of PLACES) {
  const near = (l: [number, number, number][]) => l.filter(([x, , z]) => Math.hypot(x - p.x, z - p.z) < p.r + 4).length;
  const c = near(w.chests), s = near(w.spots);
  check(c >= 2 && s >= 3 && Math.abs(w.height(p.x, p.z) - p.y) < 0.5, `${p.name.padEnd(14)} ${c} chests, ${s} spots`);
}

for (let r = 0; r < Number(process.env.ROUNDS ?? 4); r++) {
  const h = new Host();
  const used = new Map<string, number>();
  let t = 0, over = false, picks = 0, opens = 0, kos = 0, tsunami = 0, half = 0, land = 0;
  const dt = 1 / 30, real = Date.now();
  while (t < 480 && !over) {
    fake += dt * 1000; t += dt;
    h.tick(dt);
    if (!half && h.alive() <= 12) half = t;
    if (!land && t > 10 && [...h.players.values()].every((p) => p.mode === 3)) land = t;
    for (const { m } of h.out) {
      if (m.t === 'over') over = true;
      if (m.t === 'feed') { if (m.text.includes('tsunami')) tsunami++; for (const wp of WEAPONS) if (m.text.includes(` ${wp.icon} `)) used.set(wp.name, (used.get(wp.name) ?? 0) + 1); }
      if (m.t === 'fx') { if (m.k === 'pick') picks++; if (m.k === 'open') opens++; if (m.k === 'ko') kos++; }
    }
    h.out = [];
    for (const p of h.players.values()) if (!Number.isFinite(p.x + p.y + p.z + p.hp) || p.slots.length !== SLOTS || p.y < -2) { check(false, `${p.name} is broken at ${t}`); over = true; }
  }
  check(over && kos >= 22, `round ${r + 1}: ${t.toFixed(0)}s (all landed ${land.toFixed(0)}s, half left ${half.toFixed(0)}s), ${kos} out (${tsunami} by the tsunami), ${picks} pickups, ${opens} chests, won by ${h.winner || 'nobody'} · ${Date.now() - real}ms · ${[...used].map(([k, n]) => `${k} ${n}`).join(', ')}`);
}

// A player: 1 to 5 pick a slot, guns reload, healing heals, and what you drop lands on the ground.
{
  const h = new Host();
  h.fill = 2;
  const id = h.join('Tester');
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); } };
  run(10);
  const p = h.players.get(id)!;
  for (const q of h.players.values()) if (q.bot) { q.mode = 3; q.ai!.think = 1e9; q.x = q.body.x = 90; q.z = q.body.z = 90; q.body.y = q.y = 6; }
  const at = (slot: number) => h.handle(id, { t: 'p', x: 0, y: 40, z: 60, yaw: 0, pitch: 0, slot, m: 3 });
  const fire = (slot: number) => h.handle(id, { t: 'atk', slot, ox: 0, oy: 41.4, oz: 60, dx: 0, dy: 0.2, dz: 1 });
  const g = (n: string) => WEAPONS.findIndex((x) => x.id === n);
  p.slots = [{ w: g('pistol'), r: 0, n: 1 }, { w: g('shotgun'), r: 4, n: 5 }, { w: g('juice'), r: 2, n: 2 }, { w: g('bomb'), r: 1, n: 1 }, { w: g('rocket'), r: 4, n: 1 }];
  p.ammo = 600;
  for (let s = 0; s < 5; s++) { at(s); check(h.held(p) === p.slots[s]!.w, `slot ${s + 1} holds the ${WEAPONS[h.held(p)].name}`); }
  fire(0); check(p.slots[0]!.n === 0, 'the pistol fires its last shot');
  run(0.5); fire(0); run(1.6); check(p.slots[0]!.n === 14 && p.ammo < 600, 'an empty gun reloads from the ammo pool');
  fire(2); run(2.5); check(p.shield === 50 && p.slots[2]!.n === 1, 'juice gives 50 shield');
  at(3); fire(3); check(p.slots[3] === null, 'the last bomb leaves an empty slot');
  const n = h.players.size, late = h.join('Late friend');
  check(h.players.size === n && !h.players.get(late)!.dead, 'a friend who joins mid-round takes over a bot');
  h.out = []; h.leave(late);
  h.handle(id, { t: 'swap', a: 0, b: 4 }); check(p.slots[0]!.w === g('rocket'), 'slots can be swapped');
  h.handle(id, { t: 'drop', slot: 1 }); check(p.slots[1] === null, 'dropping empties the slot');
}
// The start: everyone surfs side by side, the wave throws them all up, and Space drops or opens the parachute.
{
  const h = new Host(), id = h.join('Surfer');
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); } };
  run(4);
  const all = [...h.players.values()], me = h.players.get(id)!;
  check(all.every((p) => p.mode === MODE.surf && p.y > 0 && p.y < 12), 'everyone is surfing at the start');
  h.handle(id, { t: 'p', x: me.x + 500, y: 80, z: me.z + 500, yaw: 0, pitch: 0, slot: 0, m: MODE.foot });
  run(0.1);
  check(me.mode === MODE.surf && Math.abs(me.off) <= SURF_WIDE, 'nobody can leave the wave early');
  run(8.5);
  check(all.filter((p) => p.bot).every((p) => p.y > 60 && (p.mode === MODE.glide || p.mode === MODE.dive)), 'the wave throws everyone way up');
  const w = island(), b = { x: 0, y: 110, z: 60, vy: -5.5, ground: false };
  let m = chute(w, b, MODE.glide), t = 0;
  check(m === MODE.dive, 'letting go drops you');
  check(chute(w, b, m) === MODE.glide, 'and it opens again');
  while (m !== MODE.foot && t < 60) { m = fall(w, b, m, 0, 0, false, 1 / 30); t += 1 / 30; }
  check(t < 12, `dropping from 110 m takes ${t.toFixed(0)}s, and the parachute opens near the ground`);
  run(50); check(me.mode === MODE.foot, 'someone whose screen is asleep still comes down');
}
if (bad) { console.error(`${bad} check(s) failed`); process.exit(1); }

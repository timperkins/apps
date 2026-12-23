// Checks Build Royale headless: every named place has loot, then bots-only rounds must each end with one winner.
// Run with `npm run royale-check` (ROUNDS=n for more).
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host, WEAPONS, SLOTS } = await import('../src/games/build-royale/sim');
const { PLACES, island } = await import('../src/games/build-royale/world');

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
  let t = 0, over = false, picks = 0, opens = 0, kos = 0, storm = 0, half = 0, land = 0;
  const dt = 1 / 30, real = Date.now();
  while (t < 480 && !over) {
    fake += dt * 1000; t += dt;
    h.tick(dt);
    if (!half && h.alive() <= 12) half = t;
    if (!land && t > 8 && [...h.players.values()].every((p) => p.mode === 3)) land = t;
    for (const { m } of h.out) {
      if (m.t === 'over') over = true;
      if (m.t === 'feed') { if (m.text.includes('storm')) storm++; for (const wp of WEAPONS) if (m.text.includes(` ${wp.icon} `)) used.set(wp.name, (used.get(wp.name) ?? 0) + 1); }
      if (m.t === 'fx') { if (m.k === 'pick') picks++; if (m.k === 'open') opens++; if (m.k === 'ko') kos++; }
    }
    h.out = [];
    for (const p of h.players.values()) if (!Number.isFinite(p.x + p.y + p.z + p.hp) || p.slots.length !== SLOTS || p.y < -2) { check(false, `${p.name} is broken at ${t}`); over = true; }
  }
  check(over && kos >= 22, `round ${r + 1}: ${t.toFixed(0)}s (all landed ${land.toFixed(0)}s, half left ${half.toFixed(0)}s), ${kos} out (${storm} by storm), ${picks} pickups, ${opens} chests, won by ${h.winner || 'nobody'} · ${Date.now() - real}ms · ${[...used].map(([k, n]) => `${k} ${n}`).join(', ')}`);
}

// A player: 1 to 5 pick a slot, guns reload, healing heals, and what you drop lands on the ground.
{
  const h = new Host();
  h.fill = 2;
  const id = h.join('Tester');
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); } };
  run(7);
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
// Building, editing, mantling and the pickaxe.
{
  const { KIND, WALL_H, TILE, aim } = await import('../src/games/build-royale/builds');
  const { step } = await import('../src/games/build-royale/world');
  const h = new Host();
  h.fill = 2;
  const id = h.join('Builder');
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); } };
  run(7);
  for (const q of h.players.values()) if (q.bot) { q.mode = 3; q.ai!.think = 1e9; q.x = q.body.x = 90; q.z = q.body.z = 90; q.body.y = q.y = 6; }
  const p = h.players.get(id)!, b = w.builds;
  // an open, flat spot in the middle of a tile
  let sx = 0, sz = 0;
  find: for (let i = -30; i < 30; i++) for (let j = -30; j < 30; j++) {
    const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE;
    if (w.height(x, z) < 1.5) continue;
    let ok = true;
    for (let u = -3; u <= 3 && ok; u += 0.5) for (let v = -5; v <= 12 && ok; v += 0.5) if (w.boxesAt(x + u, z + v).length || Math.abs(w.height(x + u, z + v) - w.height(x, z)) > 0.6) ok = false;
    if (ok) { sx = x; sz = z; break find; }
  }
  const g0 = w.height(sx, sz), H = (x: number, z: number) => w.height(x, z);
  const at = (x: number, y: number, z: number, slot = 5) => h.handle(id, { t: 'p', x, y, z, yaw: 0, pitch: 0, slot, m: 3 });
  const put = (k: number, x = p.x, y = p.y, z = p.z, yaw = 0, pitch = 0) => { const s = aim(b, k, x, y, z, yaw, pitch, H); h.handle(id, { t: 'build', ...s }); return [...b.all.values()].find((q) => q.k === s.k && q.ix === s.ix && q.iz === s.iz && q.d === s.d && q.y === s.y) ?? null; };
  const walk = (x: number, z: number, y: number, mx: number, mz: number, secs: number, jump = false) => { const c = { x, y, z, vy: 0, ground: true }; for (let i = 0; i < secs * 60; i++) step(w, c, mx, mz, jump, 5.8, 1 / 60); return c; };
  check(sx !== 0, `an open spot to build on at ${sx}, ${sz}`);
  at(sx, g0, sz);
  check(WEAPONS[h.held(p)].id === 'pickaxe', 'the pickaxe is in your hands after the five slots');
  const wall = put(KIND.wall)!;
  check(wall && p.mats === 90, 'Z puts up a wall for 10 planks');
  put(KIND.wall); check(b.all.size === 1 && p.mats === 90, 'you can’t put two in the same place');
  check(walk(sx, sz, g0, 0, 1, 2).z < sz + 2, 'a wall stops you');
  check(walk(sx, sz, g0, 0, 1, 3, true).z < sz + 2, 'and you can’t climb over a whole one');
  check(w.ray(sx, g0 + 1.4, sz, 0, 0, 1, 30) < 2, 'a wall stops shots');
  h.handle(id, { t: 'edit', id: wall.id, m: 0b010010 });
  check(walk(sx, sz, g0, 0, 1, 1.2).z > sz + 3, 'F cuts a door you can walk through');
  h.handle(id, { t: 'edit', id: wall.id, m: 511 }); check(b.all.get(wall.id)!.m === 0b010010, 'you can’t cut everything away');
  h.handle(id, { t: 'edit', id: wall.id, m: 0b111111000 });
  const over = walk(sx, sz, g0, 0, 1, 1.5, true); check(over.z > sz + 2.3, 'holding jump climbs over a low wall');
  // up a ramp and onto a floor at the top
  b.clear(); p.mats = 500; at(sx, g0, sz);
  const ramp = put(KIND.ramp)!; check(ramp?.d === 0 && ramp.iz === Math.floor(sz / TILE) + 0 || ramp?.iz === Math.floor(sz / TILE) + 1, 'C puts a ramp in front of you, going up');
  const rz = ramp.iz * TILE, mid = w.floorAt(sx, rz + 2, g0 + 2); check(Math.abs(mid - ramp.y - WALL_H / 2) < 0.1, 'you stand on the ramp, not in it');
  at(sx, mid, rz + 2); const next = put(KIND.ramp)!; check(next?.iz === ramp.iz + 1 && Math.abs(next.y - ramp.y - WALL_H) < 0.01, 'the next ramp carries on from the top');
  const up = walk(sx, rz - 1, g0, 0, 1, 1.6); check(up.y > g0 + WALL_H, `you can run up both (${(up.y - g0).toFixed(1)} m)`);
  h.damage(b.all.get(ramp.id)!, 999, 0, 0, 0); check(b.all.size === 0, 'break the bottom ramp and the one it held up falls');
  b.clear(); at(sx, g0, sz); put(KIND.wall); const tucked = put(KIND.ramp); check(tucked?.iz === Math.floor(sz / TILE), 'a ramp goes on your side of a wall you just built');
  // floors and cones
  b.clear(); at(sx, g0, sz); put(KIND.wall); const roof = put(KIND.floor, sx, g0, sz, 0, 0.8)!; check(roof && Math.abs(roof.y - g0 - WALL_H) < 0.9, 'X looking up puts a floor over your head');
  const cone = put(KIND.cone, sx, g0, sz, 0, -1)!; check(cone && w.floorAt(sx, sz, cone.y + 1.6) > cone.y + 1.3, 'V puts up a cone');
  const pushed = walk(sx, sz, g0, 0, 0, 0.1); check(!w.blocked(pushed.x, pushed.z, pushed.y), 'something built on top of you moves you out, not in');
  const air = { k: KIND.floor, ix: Math.floor(sx / TILE) - 2, iz: Math.floor(sz / TILE), d: 0, y: g0 + 6 }, n = b.all.size; h.handle(id, { t: 'build', ...air }); check(b.all.size === n, 'nothing can float in the air');
  // sliding and crouching
  const { slide, SLIDE_V } = await import('../src/games/build-royale/world');
  b.clear();
  const sl = { x: sx, y: g0, z: sz, vy: 0, ground: true, low: true }, sv = { dx: 0, dz: 1, v: SLIDE_V };
  let st = 0; while (slide(w, sl, sv, 0, 0, false, 1 / 60) && st < 5) st += 1 / 60;
  check(st > 0.5 && st < 2 && sl.z - sz > 5, `Ctrl while sprinting slides ${(sl.z - sz).toFixed(1)} m in ${st.toFixed(1)}s`);
  b.put(9999, { k: KIND.floor, ix: Math.floor(sx / TILE), iz: Math.floor(sz / TILE) + 1, d: 0, y: g0 + 1.75 });
  check(walk(sx, sz, g0, 0, 1, 1).z < sz + 2, 'a gap too low to walk under');
  const duck = { x: sx, y: g0, z: sz, vy: 0, ground: true, low: true }; for (let i = 0; i < 90; i++) step(w, duck, 0, 1, false, 2.9, 1 / 60);
  check(duck.z > sz + 3, 'can be crouched under');
  // the pickaxe gets planks from trees
  const tree = w.trees.find((q) => q.k === 'round' && w.floorAt(q.x, q.z - 1.6, q.y + 1) - w.height(q.x, q.z - 1.6) < 0.1)!;
  b.clear(); p.mats = 0; run(1); const ty = w.height(tree.x, tree.z - 1.6); at(tree.x, ty, tree.z - 1.6);
  h.handle(id, { t: 'atk', slot: 5, ox: tree.x, oy: ty + 1.4, oz: tree.z - 1.6, dx: 0, dy: 0, dz: 1 }); check(p.mats === 12, 'a pickaxe swing at a tree gives 12 planks');
  p.mats = 50; at(sx, g0, sz + 0.8); put(KIND.wall); let swings = 0;
  while (b.all.size && swings < 9) { run(0.6); swings++; h.handle(id, { t: 'atk', slot: 5, ox: p.x, oy: p.y + 1.4, oz: p.z, dx: 0, dy: 0, dz: 1 }); }
  check(swings === 3, `a wall takes ${swings} pickaxe swings`);
  h.newRound(); check(b.all.size === 0, 'a new round clears everything built');
}
if (bad) { console.error(`${bad} check(s) failed`); process.exit(1); }

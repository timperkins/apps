// Checks Build Royale headless: every named place has loot, then bots-only rounds must each end with one winner.
// Run with `npm run royale-check` (ROUNDS=n for more).
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host, WEAPONS, SLOTS, LEVEL, TEAM, BOSS_HP, CLOG_SECS } = await import('../src/games/build-royale/sim');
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
  {
    const box = p.slots[0], projs = (h as unknown as { projs: { x: number; y: number; z: number; owner: number }[] }).projs, n = projs.length;
    p.slots[0] = { w: g('crossbow'), r: 1, n: 4 }; p.cd = 0; p.busyKind = '';
    h.handle(id, { t: 'atk', slot: 0, ox: p.x, oy: p.y + 1.4, oz: p.z, dx: 0, dy: 0, dz: 1 });
    const bolt = projs[n], z0 = bolt?.z, y0 = bolt?.y; for (let i = 0; i < 30; i++) { fake += 1000 / 30; h.tick(1 / 30); }
    check(bolt && bolt.z - z0 > 20 && Math.abs(bolt.y - y0) < 0.01, 'a crossbow bolt flies straight, without falling');
    p.slots[0] = box;
  }
  h.handle(id, { t: 'drop', slot: 1 });
  {
    const mine = () => [...h.loot.values()].find((l) => l.from === id), l = mine()!, x = p.x, z = p.z, until = fake + 5000;
    while (fake < until) { fake += 1000 / 30; h.tick(1 / 30); p.x = x; p.z = z; }
    check(!!l && h.loot.has(l.id) && p.slots[1] === null, 'and it stays on the ground while you stand there');
  }
  const n = h.players.size, late = h.join('Late friend');
  check(h.players.size === n && !h.players.get(late)!.dead, 'a friend who joins mid-round takes over a bot');
  h.out = []; h.leave(late);
  h.handle(id, { t: 'swap', a: 0, b: 4 }); check(p.slots[0]!.w === g('rocket'), 'slots can be swapped');
  h.handle(id, { t: 'drop', slot: 2 }); check(p.slots[2] === null, 'dropping empties the slot');
}
// Stairs: walk up every one from different sides, at different angles, speeds and frame rates. Nobody may get stuck.
{
  const { step } = await import('../src/games/build-royale/world');
  let tries = 0; const stuck: string[] = [];
  for (const f of w.flights) for (const side of [-0.45, -0.25, 0, 0.25, 0.45]) for (const lean of [-0.3, 0, 0.3]) for (const [sp, dt] of [[5.8, 1 / 60], [8, 1 / 30], [8, 1 / 20]]) {
    const bx = f.x + f.dz * side * f.w - f.dx * 0.9, bz = f.z + f.dx * side * f.w - f.dz * 0.9, c = { x: bx, y: w.floorAt(bx, bz, f.y + 0.5), z: bz, vy: 0, ground: true };
    if (w.blocked(c.x, c.z, c.y)) continue; // something else is parked there
    tries++;
    let top = false, last = 0, along = 0;
    for (let i = 0; i < 4 / dt && !top; i++) {
      // walk up at a slant until close to the edge, then straight on, like a person would
      const off = (c.x - f.x) * f.dz + (c.z - f.z) * f.dx, l = Math.abs(off) > f.w * 0.3 && Math.sign(off) === Math.sign(lean) ? 0 : lean, n = Math.hypot(1, l);
      step(w, c, (f.dx + f.dz * l) / n, (f.dz + f.dx * l) / n, false, sp, dt);
      along = (c.x - f.x) * f.dx + (c.z - f.z) * f.dz; last = c.y - f.y;
      top = last > f.n * 0.5 - 0.1;
    }
    if (!top) stuck.push(`${f.x.toFixed(0)},${f.z.toFixed(0)} side ${side} lean ${lean} v${sp} dt${dt.toFixed(3)}: ${last.toFixed(1)}/${f.n * 0.5} m up, ${along.toFixed(1)}/${f.n * 0.75} along`);
  }
  check(!stuck.length, `${tries} walks up ${w.flights.length} staircases, ${stuck.length} got stuck`);
  for (const t of stuck.slice(0, Number(process.env.SHOW ?? 6))) console.log(`    ${t}`);
}

// Building, editing, mantling and the pickaxe.
{
  const { KIND, WALL_H, TILE, aim, gridAt, cellAt, swipe } = await import('../src/games/build-royale/builds');
  const { step } = await import('../src/games/build-royale/world');
  const h = new Host();
  h.fill = 3;
  const id = h.join('Builder');
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); } };
  run(10);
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
  {
    const from = (tx: number, ty: number) => { const o = [sx, g0 + 1.6, sz], d = [tx - o[0], ty - o[1], wall.iz * TILE - o[2]], l = Math.hypot(...d); return [o, d.map((v) => v / l)] as const; };
    const x0 = wall.ix * TILE, cells = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((c) => { const [o, d] = from(x0 + ((c % 3) + 0.5) * TILE / 3, wall.y + (Math.floor(c / 3) + 0.5) * WALL_H / 3), g = gridAt(wall, [...o], d, 13); return g ? cellAt(wall.k, g) : -1; });
    check(cells.join() === '0,1,2,3,4,5,6,7,8', 'aiming at each square of a wall picks that one, holes too');
    const [o, d] = from(x0 + TILE / 2, wall.y + 0.5); check(b.look([...o], d, 9, (q) => q.owner === id)?.id === wall.id, 'a wall can be edited again by aiming through its door');
    check(swipe(wall.k, [0.5, 0.5], [2.5, 0.5]).join() === '0,1,2', 'a quick swipe misses no squares');
  }
  h.handle(id, { t: 'edit', id: wall.id, m: 511 }); check(b.all.get(wall.id)!.m === 0b010010, 'you can’t cut everything away');
  h.handle(id, { t: 'edit', id: wall.id, m: 0b111111000 });
  const over = walk(sx, sz, g0, 0, 1, 1.5, true); check(over.z > sz + 2.3, 'holding jump climbs over a low wall');
  { const c = { x: sx, y: g0, z: sz + 1, vy: 0, ground: true }; for (let i = 0; i < 90; i++) step(w, c, 0, 1, i < 2, 5.8, 1 / 60); check(c.z > sz + 2.3, 'and so does a quick tap'); }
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
  // the healing base
  {
    b.clear(); p.mats = 49; at(sx, g0, sz);
    check(!put(KIND.base), 'a healing base needs 50 planks'); p.mats = 60;
    const base = put(KIND.base)!, [q, foe] = [...h.players.values()].filter((x) => x.bot);
    check(base && p.mats === 10, 'B puts one up for 50');
    const c = { x: base.ix * TILE + 2, z: base.iz * TILE + 2 }, by = (x: number, y = g0) => { at(c.x + x, y, c.z); };
    const mate = (x: number, team: number) => { q.team = team; q.hp = 50; q.x = q.body.x = q.ai!.gx = c.x + x; q.z = q.body.z = q.ai!.gz = c.z + 1; q.y = q.body.y = g0; };
    // no water, and nobody fights
    for (let i = 2; i < h.tsunami.length; i += 8) { h.tsunami[i + 2] = h.tsunami[i + 5] = 999; }
    p.shield = 0; p.hp = 50; by(2); mate(3, 0); run(5); check(Math.abs(p.hp - 60) < 0.5 && p.shield === 0, `it slowly heals you (${(p.hp - 50).toFixed(0)} health in 5s)`);
    check(q.hp === 50, 'but not someone who isn’t on your team');
    p.team = TEAM.nine; foe.team = TEAM.boss; mate(3, TEAM.nine); run(5); check(Math.abs(q.hp - 60) < 0.5, 'teammates get healed too');
    p.hp = 50; by(9); run(2); check(p.hp === 50, 'outside its circle nothing happens');
    p.hp = 99.5; by(2); run(2); check(p.hp === 100, 'and it stops at full health');
    h.handle(id, { t: 'edit', id: base.id, m: 1 }); check(b.all.get(base.id)!.m === 0, 'you can’t cut holes in it');
    p.hp = 50; for (let i = 2; i < h.tsunami.length; i += 8) h.tsunami[i + 2] = h.tsunami[i + 5] = 0.1;
    run(1); check(p.hp < 50, 'it doesn’t work in the tsunami');
    for (let i = 2; i < h.tsunami.length; i += 8) h.tsunami[i + 2] = h.tsunami[i + 5] = 999;
    p.hp = 50; h.damage(b.all.get(base.id)!, 999, 0, 0, 0); run(1); check(!b.all.size && p.hp === 50, 'once it’s broken it stops healing');
    p.mats = 60; at(sx, g0, sz); put(KIND.floor); const f = [...b.all.values()][0], on = put(KIND.base)!; check(on && f && on.y === f.y, 'it can stand on a floor');
    p.team = q.team = foe.team = 0; q.x = q.body.x = 90; q.z = q.body.z = 90;
  }
  h.newRound(); check(b.all.size === 0, 'a new round clears everything built');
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
// Once you're out: a fast cloud, and zaps for 1.
{
  const { fly, SKY_SPEED, SKY_LOW, SKY_TOP } = await import('../src/games/build-royale/world');
  const h = new Host(); h.fill = 3;
  const id = h.join('Cloud');
  for (let i = 0; i < 300; i++) { fake += 1000 / 30; h.tick(1 / 30); }
  const p = h.players.get(id)!, q = [...h.players.values()].find((x) => x.bot)!;
  for (const b of h.players.values()) if (b.bot) { b.mode = 3; b.ai!.think = 1e9; b.x = b.body.x = 100; b.z = b.body.z = 100; }
  q.x = 0; q.z = 60; q.y = 40; q.hp = 100; q.shield = 0; p.dead = 1;
  const c = { x: 0, y: w.height(0, 40), z: 40, vy: 0, ground: false };
  for (let i = 0; i < 90; i++) fly(w, c, 0, 0, 0, 0, 0, SKY_SPEED, 1 / 30);
  check(c.y >= w.height(c.x, c.z) + SKY_LOW - 0.1, 'a cloud floats up into the sky');
  const z0 = c.z; for (let i = 0; i < 30; i++) fly(w, c, 0, 0, 1, 0, 1, SKY_SPEED, 1 / 30);
  check(c.z - z0 > 18 && c.y <= SKY_TOP, 'and it is fast');
  const zap = (hy: number) => { fake += 200; const oy = 61.4, oz = 40, dy = 40 + hy - oy; h.handle(id, { t: 'p', x: 0, y: 60, z: 40, yaw: 0, pitch: 0, slot: 0, m: 3 }); h.handle(id, { t: 'atk', slot: 0, ox: 0, oy, oz, dx: 0, dy, dz: 20 }); };
  zap(0.6); check(Math.abs(q.hp - 99) < 1e-6, `a zap does 1 damage (${q.hp} left)`);
  zap(1.4); check(Math.abs(q.hp - 98) < 1e-6, 'a headshot too');
  h.handle(id, { t: 'p', x: 0, y: w.height(0, 40), z: 40, yaw: 0, pitch: 0, slot: 0, m: 3 }); fake += 200; h.handle(id, { t: 'atk', slot: 0, ox: 0, oy: w.height(0, 40) + 1.4, oz: 40, dx: 0, dy: 40.6 - w.height(0, 40) - 1.4, dz: 20 });
  check(Math.abs(q.hp - 98) < 1e-6, 'but only from the sky');
  h.newRound(); check(!p.dead && h.held(p) !== WEAPONS.findIndex((x) => x.id === 'zap'), 'the next round puts you back in the game');
}
// The lobby, 9 vs 1 and the Clogger.
{
  const h = new Host(), run = (s: number) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); } };
  h.openLobby();
  const a = h.join('Host'); run(60);
  check(h.phase === 'lobby' && h.players.size === 1, 'the lobby waits for the host');
  h.setLevel(LEVEL.nine);
  const b = h.join('Friend'); check(h.endAt > 0, 'but not for ever once a friend is there');
  h.setHold(true); run(60); check(h.phase === 'lobby', 'unless the host says to wait');
  const picked = new Set<number>(); let right = true;
  for (let i = 0; i < 40; i++) {
    h.newRound(); h.out = [];
    const all = [...h.players.values()], boss = all.filter((p) => p.team === TEAM.boss);
    if (all.length !== 10 || boss.length !== 1 || boss[0].bot || boss[0].hp !== BOSS_HP || new Set(boss[0].slots.map((s) => s!.w)).size !== 5) right = false;
    if (all.some((p) => p.team === TEAM.nine && (p.hp !== 100 || p.slots.some(Boolean)))) right = false;
    picked.add(boss[0].id);
  }
  check(right, `9 vs 1: nine people against one with ${BOSS_HP} health and 5 weapons`);
  check(picked.has(a) && picked.has(b), 'who is a random real player, never a bot');
  while (h.players.get(a)!.team !== TEAM.boss) h.newRound();
  run(10);
  const boss = h.players.get(a)!, mate = h.players.get(b)!, other = [...h.players.values()].find((p) => p.bot)!, g = (n: string) => WEAPONS.findIndex((x) => x.id === n);
  for (const p of h.players.values()) { p.mode = 3; if (p.ai) p.ai.think = 1e9; p.x = p.body.x = 90 + p.id % 7; p.z = p.body.z = 90; p.y = p.body.y = 6; }
  const put = (p: typeof boss, z: number) => { p.x = p.body.x = 0; p.z = p.body.z = z; p.y = p.body.y = 40; };
  const fire = (p: typeof boss, dz: number) => { p.cd = 0; p.busyKind = ''; h.attack(p, p.x, p.y + 1.1, p.z, 0, 0, dz); };
  put(mate, 60); put(other, 64); put(boss, 68);
  mate.slot = 0; mate.slots[0] = { w: g('sniper'), r: 0, n: 3 }; fire(mate, 1);
  check(other.hp === 100 && boss.hp < BOSS_HP, 'shots go past your own team and hit the powerful player');
  boss.hp = BOSS_HP; boss.slot = 4; mate.shield = 0; other.x = other.body.x = 50; fire(boss, -1);
  check(boss.slots[4]!.w === g('clogger') && mate.hp === 100 && mate.clogT > h.now() + 4, 'the Clogger does 0 damage, but clogs');
  mate.slots[0] = { w: g('rifle'), r: 0, n: 9 }; fire(mate, 1);
  check(mate.hp === 75 && boss.hp === BOSS_HP, `shooting while clogged hits yourself for 125% (${100 - mate.hp} of the rifle's 20)`);
  mate.slots[1] = { w: g('sword'), r: 0, n: 0 }; mate.slot = 1; fire(mate, 1); check(mate.hp === 75, 'a sword still works');
  const until = h.now() + CLOG_SECS + 0.1; while (h.now() < until) { fake += 100; }
  mate.slot = 0; fire(mate, 1); check(mate.hp === 75 && boss.hp < BOSS_HP, `after ${CLOG_SECS} seconds it shoots again`);
  h.out = []; boss.hp = 1; fire(mate, 1); h.tick(1 / 30);
  check(h.out.some(({ m }) => m.t === 'over' && m.team === TEAM.nine), 'knock out the powerful player and the team wins');
  run(12); check(h.phase === 'lobby' && ![...h.players.values()].some((p) => p.bot), 'then everyone is back in the lobby');
}
// Reviving a fallen ally.
{
  const { REVIVE_SECS, REVIVE_HP, FALLEN_SECS } = await import('../src/games/build-royale/sim');
  const h = new Host(), run = (s: number) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); } };
  h.level = LEVEL.nine;
  const a = h.join('Ann'), b = h.join('Ben');
  do h.newRound(); while (h.players.get(a)!.team === TEAM.boss || h.players.get(b)!.team === TEAM.boss ? !(h.players.get(a)!.team = h.players.get(b)!.team = TEAM.nine) : false);
  const bots = [...h.players.values()].filter((p) => p.bot), boss = bots[0], helper = bots[1];
  boss.team = TEAM.boss; boss.hp = BOSS_HP;
  run(9.5);
  const pa = h.players.get(a)!, pb = h.players.get(b)!, sx = w.spots[0][0], sz = w.spots[0][2], sy = w.spots[0][1];
  for (const p of h.players.values()) { p.mode = 3; if (p.ai) { p.ai.think = Infinity; p.ai.target = -1; } p.x = p.body.x = p.ai ? p.ai.gx = 90 + p.id % 7 : sx; p.z = p.body.z = p.ai ? p.ai.gz = 90 : sz; p.y = p.body.y = p.ai ? w.floorAt(90, 90, 60) : sy; }
  const hurt = (q: typeof pa, by: typeof pa | null = boss) => (h as unknown as { hurt: (q: unknown, n: number, by: unknown, wp: unknown) => void }).hurt(q, 99999, by, WEAPONS[1]);
  hurt(pb); run(0.1);
  check(pb.dead && pb.fallen && h.out.some(({ m }) => m.t === 'fallen' && m.fs[0] === b), 'a knocked out ally can be revived where they fell');
  h.handle(b, { t: 'p', x: sx, y: 60, z: sz + 30, yaw: 0, pitch: 0, slot: 0, m: 3 });
  h.handle(a, { t: 'revive', id: b }); run(REVIVE_SECS - 0.5); check(pb.dead && pb.fallen!.by === a, 'it takes a few seconds');
  h.handle(a, { t: 'revive', id: -1 }); run(1); check(pb.dead && pb.fallen!.by === -1, 'letting go of E stops it');
  h.handle(a, { t: 'revive', id: b }); run(1); pa.x += 9; run(REVIVE_SECS); check(pb.dead, 'and so does walking away'); pa.x = sx;
  h.handle(a, { t: 'revive', id: b }); run(1); h.attack(pa, pa.x, pa.y + 1.4, pa.z, 0, 0, 1); run(REVIVE_SECS); check(pb.dead, 'and attacking');
  h.out = []; h.handle(a, { t: 'revive', id: b }); run(REVIVE_SECS + 0.1);
  check(!pb.dead && !pb.fallen && pb.hp === REVIVE_HP && Math.hypot(pb.x - sx, pb.z - sz) < 0.1 && h.out.some(({ to, m }) => to === b && m.t === 'back'), `then they're back with ${REVIVE_HP} health`);
  h.handle(b, { t: 'p', x: sx, y: 60, z: sz + 30, yaw: 0, pitch: 0, slot: 0, m: 3 }); check(pb.y < 59, 'late news from their cloud doesn’t move them');
  hurt(boss, null); check(!boss.fallen, 'nobody can revive the powerful player'); boss.dead = 0; boss.hp = BOSS_HP;
  boss.x = pb.x; boss.z = pb.z; boss.y = pb.y; hurt(pb); h.handle(boss.id, { t: 'revive', id: b }); h.revive(boss, b); check(boss.busyKind !== 'revive', 'and enemies can’t revive you');
  boss.x = boss.body.x = 90; boss.z = boss.body.z = 90;
  pa.x = 60; helper.x = helper.body.x = sx + 1; helper.z = helper.body.z = sz; helper.y = helper.body.y = sy; helper.ai!.think = 0; helper.shield = 100;
  run(REVIVE_SECS + 4); check(!pb.dead, 'bots revive their allies by themselves'); helper.ai!.think = Infinity;
  hurt(pb); helper.x = helper.body.x = helper.ai!.gx = 90; helper.z = helper.body.z = helper.ai!.gz = 90;
  run(FALLEN_SECS + 1); check(pb.dead && !pb.fallen, `after ${FALLEN_SECS} seconds it's too late`);
  h.level = LEVEL.royale; h.newRound(); run(9.5); hurt(pb, null); check(!pb.fallen, 'in Battle Royale there are no allies, so nobody is revived');
}
// 9 vs 1 with only bots, to see that it ends and that either side can win.
{
  const wins = [0, 0, 0], secs: number[] = [];
  for (let r = 0; r < Number(process.env.NINES ?? 6); r++) {
    const h = new Host(); h.level = LEVEL.nine; h.newRound();
    let t = 0, over = false;
    while (t < 480 && !over) { fake += 1000 / 30; t += 1 / 30; h.tick(1 / 30); for (const { m } of h.out) if (m.t === 'over') { over = true; wins[m.team]++; } h.out = []; }
    secs.push(Math.round(t)); if (!over) check(false, 'a 9 vs 1 round never ended');
  }
  check(wins[0] === 0, `9 vs 1 with bots: the team won ${wins[1]}, the powerful one ${wins[2]} (${secs.join('s, ')}s)`);
}
if (bad) { console.error(`${bad} check(s) failed`); process.exit(1); }

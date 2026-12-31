// Checks Build Royale's Hunt mode headless: the bigger island and its houses, 20 bots at all times, making friends,
// shared knockouts, and how a hunt ends. Run with `npm run hunt-check` (MINUTES=n for a longer hunt).
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host, WEAPONS, LEVEL, HUNT_BOTS } = await import('../src/games/build-royale/sim');
const { HUNT_HOUSE, HUNT_SCALE, MODE, island, step } = await import('../src/games/build-royale/world');
type H = InstanceType<typeof Host>;

let bad = 0;
const check = (ok: unknown, text: string) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${text}`); };
const small = island(), made = Date.now(), w = island(true);
console.log(`${w.boxes.length} boxes, ${w.trees.length} trees, ${w.chests.length} chests, ${w.spots.length} loot spots, made in ${Date.now() - made}ms`);

// The island.
{
  const land = (i: typeof w) => { let n = 0; for (let x = -i.edge; x < i.edge; x += 4) for (let z = -i.edge; z < i.edge; z += 4) if (i.height(x, z) > 0) n++; return n; };
  const times = land(w) / land(small);
  check(Math.abs(times - 5) < 0.1, `the island has ${times.toFixed(2)} times as much land`);
  w.places.forEach((p, i) => {
    const q = small.places[i], near = (l: [number, number, number][]) => l.filter(([x, , z]) => Math.hypot(x - p.x, z - p.z) < p.r + 8).length, c = near(w.chests), s = near(w.spots);
    check(c >= 2 && s >= 5 && Math.abs((p.r / q.r) ** 2 - 5) < 0.01 && Math.abs(w.height(p.x, p.z) - p.y) < 0.5, `${p.name.padEnd(14)} is 5x bigger, with ${c} chests and ${s} spots`);
  });
  const roofs = (i: typeof w, k: number) => i.boxes.filter((b) => b.c === '#4c5560' && b.y1 - b.y0 < 0.4).map((b) => ((b.x1 - b.x0 - 0.9) / k).toFixed(2)).sort().join();
  check(HUNT_HOUSE === 2 && roofs(small, 1) === roofs(w, 2), 'every house is twice as wide');
  const lost = [...w.chests, ...w.spots].filter(([x, y, z]) => w.blocked(x, z, y, 0.2) || Math.hypot(x, z) > 200 * HUNT_SCALE).length;
  check(!lost, 'no loot is stuck in a wall or out at sea');
  let tries = 0, stuck = 0;
  for (const f of w.flights) for (const side of [-0.35, 0, 0.35]) for (const lean of [-0.3, 0, 0.3]) {
    const bx = f.x + f.dz * side * f.w - f.dx * 0.9, bz = f.z + f.dx * side * f.w - f.dz * 0.9, c = { x: bx, y: w.floorAt(bx, bz, f.y + 0.5), z: bz, vy: 0, ground: true };
    if (w.blocked(c.x, c.z, c.y)) continue;
    tries++;
    let top = false;
    for (let i = 0; i < 240 && !top; i++) {
      const off = (c.x - f.x) * f.dz + (c.z - f.z) * f.dx, l = Math.abs(off) > f.w * 0.3 && Math.sign(off) === Math.sign(lean) ? 0 : lean, n = Math.hypot(1, l);
      step(w, c, (f.dx + f.dz * l) / n, (f.dz + f.dx * l) / n, false, 8, 1 / 30);
      top = c.y - f.y > f.n * 0.5 - 0.1;
    }
    if (!top) { stuck++; if (stuck < 5) console.log(`    stuck at ${f.x.toFixed(0)}, ${f.z.toFixed(0)} side ${side} lean ${lean}, ${(c.y - f.y).toFixed(1)} of ${f.n / 2} m up`); }
  }
  check(tries > 90 && !stuck, `${tries} walks up ${w.flights.length} staircases, ${stuck} got stuck`);
}

const run = (h: H, s: number, each?: () => void) => { for (let i = 0; i < s * 30; i++) { fake += 1000 / 30; h.tick(1 / 30); each?.(); } };
const g = (n: string) => WEAPONS.findIndex((x) => x.id === n);
const bots = (h: H) => [...h.players.values()].filter((p) => p.bot && !p.dead);

// A long hunt. The hunter hides on a cloud of health, so only the bots fight.
{
  const h = new Host(); h.level = LEVEL.hunt; h.skill = 1;
  const id = h.join('Hunter'), real = Date.now();
  h.newRound(); run(h, 9.5);
  const p = h.players.get(id)!, mins = Number(process.env.MINUTES ?? 6);
  check(h.phase === 'fight' && h.world === w && !h.tsunami.length, 'a hunt is on the big island, without a tsunami');
  let low = 99, high = 0, kos = 0, wrong = 0, hits = 0, loot = 0, asked = 0;
  run(h, mins * 60, () => {
    const n = bots(h).length; low = Math.min(low, n); high = Math.max(high, n); loot = Math.max(loot, (h as unknown as { loot: Map<number, unknown> }).loot.size);
    if (p.mode !== MODE.foot) { p.mode = MODE.foot; const [x, y, z] = w.spots[40]; p.x = x; p.y = y; p.z = z; }
    if (p.hp < 100) { hits++; p.hp = 100; }
    for (const { m } of h.out) { if (m.t === 'fx' && m.k === 'ko') kos++; if (m.t === 'ask') asked++; }
    h.out = [];
    for (const q of h.players.values()) if (!Number.isFinite(q.x + q.y + q.z + q.hp) || q.y < -2 || Math.hypot(q.x, q.z) > w.edge + 20) wrong++;
  });
  check(h.phase === 'fight' && !wrong, `${mins} minutes of hunting goes fine: ${kos} knocked out, the hunter was hit ${hits} times and asked to be friends ${asked} times (${Date.now() - real}ms)`);
  check(high === HUNT_BOTS && low >= HUNT_BOTS - 5 && kos > 10, `always about 20 bots (${low} to ${high})`);
  run(h, 0); check(loot < 1500, `loot stays tidy (at most ${loot} things)`);
}

// Friends.
{
  const h = new Host(); h.level = LEVEL.hunt; h.skill = 0;
  const a = h.join('Ann'), b = h.join('Ben');
  h.newRound(); run(h, 9.5);
  const pa = h.players.get(a)!, pb = h.players.get(b)!, [q, r, s] = bots(h);
  for (const p of h.players.values()) if (p.ai) p.ai.think = Infinity;
  const put = (p: typeof pa, z: number, x = 0) => { p.mode = MODE.foot; p.x = p.body.x = x; p.z = p.body.z = z; p.y = p.body.y = 60; p.hp = 100; p.shield = 0; };
  // held up in the air, well away from everything
  const hold = (secs: number) => run(h, secs, () => { put(pa, 100); put(pb, 104); put(q, 108); put(r, 112); put(s, 116); });
  hold(0.1);
  const fire = (p: typeof pa, weapon = 'sniper') => { p.slot = 0; p.slots[0] = { w: g(weapon), r: 0, n: 3 }; p.cd = 0; p.busyKind = ''; h.attack(p, p.x, p.y + 1.1, p.z, 0, 0, 1); };
  h.out = []; h.handle(a, { t: 'friend', id: b });
  check(h.out.some(({ to, m }) => to === b && m.t === 'ask' && m.id === a), 'E asks the other person');
  h.handle(b, { t: 'answer', id: a, yes: false }); check(!pa.team, 'N says no');
  h.handle(a, { t: 'friend', id: b }); check(!(h as unknown as { asks: unknown[] }).asks.length, 'and you can’t ask again right away');
  h.handle(b, { t: 'friend', id: a }); h.handle(a, { t: 'answer', id: b, yes: true });
  check(pa.team && pa.team === pb.team, 'but they can ask you, and Y says yes');
  fire(pa, 'pistol'); check(pb.hp === 100 && q.hp < 100, 'shots don’t hurt friends, they go past');
  put(q, 108); q.hp = 1; fire(pa, 'pistol');
  check(q.dead && pa.kills === 1 && pb.kills === 1, 'friends share knockouts');
  // a bot answers by itself
  let yes = 0, no = 0;
  for (let i = 0; i < 60; i++) {
    r.team = 0; (h as unknown as { noes: Map<string, number> }).noes.clear();
    h.out = []; h.handle(a, { t: 'friend', id: r.id }); hold(1.7);
    for (const { m } of h.out) if (m.t === 'fx' && m.k === 'friend') { if (m.r) yes++; else no++; }
  }
  check(yes > 15 && no > 3 && yes + no === 60, `bots say yes ${yes} times and NO ${no} times`);
  const friend = [...h.players.values()].find((p) => p.id === r.id)!;
  friend.team = pa.team; friend.ai!.think = 0; friend.ai!.target = -1;
  put(friend, 101); check(h.players.get(a)!.team === friend.team, 'a bot can be on your team');
  const team = pa.team; pa.dead = 1; hold(0.1); check(h.phase === 'fight' && pb.team === team, 'the hunt goes on while a friend is still in it');
  const before = bots(h).length, late = h.join('Late'), l = h.players.get(late)!;
  check(bots(h).length === before && !l.dead && l.mode === MODE.glide && l.y > 30, 'someone who joins late floats in, and no bot leaves');
  h.out = []; l.dead = 1; pb.hp = 1; h.attack(s, 0, 0, 0, 0, 0, 1);
  (h as unknown as { hurt: (q: unknown, n: number, by: unknown, wp: unknown) => void }).hurt(pb, 50, s, WEAPONS[1]);
  h.tick(1 / 30);
  check(h.phase === 'fight' && pb.fallen && !h.out.some(({ m }) => m.t === 'over'), 'a bot friend can still revive the last person, so the hunt goes on');
  hold(0); put(friend, 101); friend.dead = 1; h.tick(1 / 30);
  check(h.out.some(({ to, m }) => to === b && m.t === 'out' && (m.secs ?? 0) > 60) && h.out.some(({ m }) => m.t === 'over'), 'it’s over when everyone is out, and you see how long you lasted');
  h.openLobby(); check(h.world === small, 'and the lobby is back on the normal island');
  h.level = LEVEL.royale; h.newRound(); check(h.world === small && h.tsunami.length > 0 && h.players.size === 24, 'other levels are the same as before');
}
if (bad) { console.error(`${bad} check(s) failed`); process.exit(1); }

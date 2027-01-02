// Tim: "there should always be 20 bots wandering around in all games that are multiplayer ... they enter portals (but some
// don't actually join that round) and they should have real names and not have a robot emoji". npm run crowd-check
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { PEOPLE, personName } = await import('../src/hub/people');
const Tanks = await import('../src/games/tanks/sim'), Tanks2 = await import('../src/games/tanks2/sim');
const Mine = await import('../src/games/mine/sim'), { PADS: MINE_PADS } = await import('../src/games/mine/world');
const Ships = await import('../src/games/ship-wars/sim'), Hide = await import('../src/games/hide-and-seek/sim');
const { isBlock, tileAt } = await import('../src/games/hide-and-seek/map');

const { crowdToday, noSchool } = await import('../src/hub/school'), { Crowd } = await import('../src/hub/crowd');
const DT = 1 / 20;
let bad = 0;
const ok = (good: boolean, m: string) => { console.log(`  ${good ? '✓' : '✗'} ${m}`); if (!good) bad++; };
const fine = (names: Iterable<string>) => { const l = [...names]; return l.length > 0 && l.every((n) => n.length <= 14 && !/🤖|\bbot\b/i.test(n)); };

// Tim's next page: 17 to 20 all the time, 28 to 33 when at least one school around is off
{
  const at = (d: string, z = 'America/New_York') => noSchool(new Date(`${d}T12:00:00`), z), sizes = (off: boolean) => Array.from({ length: 400 }, () => crowdToday(off));
  const a = sizes(false), b = sizes(true);
  ok(Math.min(...a) === 17 && Math.max(...a) === 20 && Math.min(...b) === 28 && Math.max(...b) === 33, '17 to 20 people on a school day, 28 to 33 when there is no school');
  ok(['2027-01-02', '2027-01-18', '2027-07-06', '2026-11-26', '2026-11-27', '2026-12-25', '2027-02-15', '2027-03-26', '2027-09-06'].every((d) => at(d)), 'no school: weekends, holidays, summer, winter and spring break');
  ok(['2027-01-12', '2027-02-03', '2027-05-12', '2026-10-06', '2026-11-18', '2026-12-09', '2027-09-15'].every((d) => !at(d)), 'school: plain days in between');
  ok(at('2027-01-20', 'Australia/Sydney') && !at('2027-06-08', 'Australia/Sydney') && at('2027-08-10', 'Europe/London') && !at('2027-01-12', 'Europe/London') && at('2027-04-05', 'Europe/Paris'), 'other countries have their own breaks');
}
// nobody walks to nowhere: they look at things, chat, and stop for the shop
{
  let n = 1; const P = [{ x: 100, y: 100, r: 60, kind: 'shop' as const }, { x: 700, y: 100, r: 60 }, { x: 700, y: 500, r: 60 }, { x: 100, y: 500, r: 60 }];
  const c = new Crowd<number>({ size: 20, near: 16, id: () => n++, look: () => 1, names: () => [], spot: () => [Math.random() * 800, Math.random() * 600], door: () => [400, 590], gates: () => [], places: () => P, free: (x, y) => x > 0 && y > 0 && x < 800 && y < 600, enter: () => 'stay' });
  let stand = 0, face = 0, shop = 0, chat = 0, close = 0, all = 0;
  for (let i = 0; i < 20 * 120; i++) { c.step(DT); for (const w of c.list) { w.x += w.dx * 120 * DT; w.y += w.dy * 120 * DT; if (i < 400) continue; all++; if (w.going) continue; stand++; if (w.face) face++; if (w.place?.kind === 'shop') shop++; if (w.pal >= 0) chat++; if (c.list.some((q) => q !== w && !q.going && Math.hypot(q.x - w.x, q.y - w.y) < 12)) close++; } }
  const pc = (v: number, of: number) => Math.round((v / of) * 100);
  ok(face / stand > 0.85 && shop / stand > 0.1 && chat / stand > 0.1 && stand / all > 0.35 && close / stand < 0.05, `they stand still ${pc(stand, all)}% of the time, ${pc(face, stand)}% of that looking at something (${pc(shop, stand)}% at the shop, ${pc(chat, stand)}% chatting), and ${pc(close, stand)}% inside each other`);
}

const many: string[] = [];
for (let i = 0; i < 400; i++) many.push(personName(many));
ok(new Set(many).size === 400 && fine(many) && fine(PEOPLE), 'even 400 bots all have their own name, 14 letters at most');

for (const [what, Host] of [['Tanks', Tanks.Host], ['Tanks 2', Tanks2.Host]] as const) {
  const h = new Host({ bots: 8 }), me = h.add('Tester'), names = new Set<string>();
  ok(me.id === 1, `${what}: whoever hosts is still tank 1`);
  const space = () => [...h.tanks.values()].filter((t) => t.zone === 0 && t.bot);
  let least = 99, went = 0, joined = 0, before = new Set<number>(), stuck = 0;
  const was = new Map<number, string>();
  h.go(me, 1);
  for (let i = 0; i < 20 * 150; i++) {
    me.hp = me.st.maxHp; me.alive = true;
    h.tick(DT); h.takeFx();
    const now = space(), ids = new Set(now.map((t) => t.id));
    least = Math.min(least, now.length);
    for (const id of before) if (!ids.has(id)) { went++; if (h.tanks.get(id)?.zone) joined++; }
    before = ids;
    for (const t of h.tanks.values()) names.add(t.name);
    if (i % 400 === 0) for (const t of now) { const k = `${Math.round(t.x)},${Math.round(t.y)}`; if (was.get(t.id) === k) stuck++; was.set(t.id, k); }
  }
  // you can shoot each other while you wait, and it costs nothing
  h.go(me, 0); const foe = space()[0], lv = me.level, hp0 = foe.hp; let hurt = false, back = false; h.takeFx();
  for (let i = 0; i < 20 * 25; i++) { me.x = foe.x - 120; me.y = foe.y; if (me.x < 40) me.x = foe.x + 120; h.handle(me.id, { t: 'me', x: me.x, y: me.y, a: 0, ta: Math.atan2(foe.y - me.y, foe.x - me.x), f: 1, tp: me.tp } as never); h.tick(DT); if (foe.hp < hp0) hurt = true; if (hurt && !foe.alive) back = true; }
  ok(hurt && back && me.level === lv && !h.takeFx().some((f) => f.k === 'dia'), `${what}: you can practice shooting in space, and nobody gets XP or diamonds for it`);
  for (let i = 0; i < 100; i++) h.tick(DT);
  ok(space().length === h.crowd.size && h.crowd.list.filter((w) => w.down).length < h.crowd.size / 2, `${what}: everybody knocked out comes back`);
  h.go(me, 1); h.tick(DT);
  names.delete('👑 TITAN');
  const fighters = [...h.tanks.values()].filter((t) => t.zone === 1 && t.bot).length;
  ok(least === h.crowd.size, `${what}: never fewer than ${least} in space`);
  ok(went > 10 && joined > 0 && joined < went, `${what}: ${went} went through a battle portal, ${joined} of them joined the battle`);
  ok(fighters === 8, `${what}: still the 8 bots the host picked in the battle`);
  ok(stuck <= 2, `${what}: nobody is stuck (${stuck})`);
  ok(fine(names), `${what}: real names, like ${[...names].slice(1, 7).join(', ')}`);
}

{
  const h = new Mine.Host(), id = h.join('Tester'), me = h.players.get(id)!;
  const here = () => [...h.players.values()].filter((p) => p.bot && p.where === 'lobby');
  let least = 99, went = 0, before = new Set<number>(), low = 99;
  const run = (secs: number) => { for (let i = 0; i < secs / DT; i++) { fake += DT * 1000; h.tick(DT); h.out = []; const now = here(), ids = new Set(now.map((p) => p.id)); least = Math.min(least, now.length); for (const p of now) low = Math.min(low, p.y); for (const b of before) if (!ids.has(b)) went++; before = ids; } };
  run(90);
  ok(least === h.crowd.size && went > 3 && !h.matches.some(Boolean), `Mine: always ${least} in the lobby, ${went} went through a portal, and they don't start rounds alone`);
  { // fighting in the lobby
    const q = here()[0], c0 = me.coins; let low = 100, koed = false, back = false;
    for (let i = 0; i < 20 * 20; i++) { h.handle(id, { t: 'p', x: q.x + 1.2, y: 1, z: q.z, yaw: 0, pitch: 0, h: -1, q: me.q }); h.handle(id, { t: 'hit', id: q.id }); run(DT); low = Math.min(low, q.hp); if (q.hp <= 0) koed = true; if (koed && q.hp === 100) back = true; }
    ok(low <= 0 && koed && back && me.coins === c0 && me.where === 'lobby', 'Mine: you can fight in the lobby, and everybody is back in a moment');
  }
  let crowd = 0, fought = 0, rounds = 0, left = 0;
  h.botFill = 6;
  for (let r = 0; r < 6; r++) {
    const [x, z] = MINE_PADS[r % 3];
    h.handle(id, { t: 'p', x: x + 2.5, y: 1, z: z + 2.5, yaw: 0, pitch: 0, h: -1, q: me.q });
    const waiting = new Set<number>();
    for (let i = 0; i < 400 && me.where === 'lobby'; i++) { waiting.clear(); for (const w of h.crowd.list) if (w.inside && w.gate === r % 3) waiting.add(w.id); run(DT); }
    const m = h.matches[r % 3]!; rounds++; crowd += waiting.size;
    for (const w of waiting) if (m.people.has(w)) fought++; else left++;
    ok(m.people.size === 6, `Mine: round ${r + 1} has 6 miners, ${waiting.size} were waiting on the pad`);
    h.handle(id, { t: 'lobby' }); h.handle(id, { t: 'lobby' }); h.matches[r % 3] = null;
  }
  ok(fought > 0 && left > 0, `Mine: of ${crowd} waiting on a pad, ${fought} played and ${left} didn't`);
  ok(least === h.crowd.size && low > 0.9 && fine([...h.players.values()].filter((p) => p.bot).map((p) => p.name)), 'Mine: still everyone in the lobby during rounds, on the floor, with real names');
}

{
  const h = new Ships.Host(), id = h.join('Tester'), me = h.players.get(id)!;
  const here = () => [...h.players.values()].filter((p) => p.bot && !p.ai);
  let least = 99, wet = 0;
  const run = (secs: number) => { for (let i = 0; i < secs / DT; i++) { fake += DT * 1000; h.tick(DT); h.out = []; least = Math.min(least, here().length); wet += here().filter((p) => p.y < Ships.PLAT_Y - 0.5).length; } };
  run(40);
  ok(id === 0 && h.phase === 'lobby' && least === h.crowd.size, `Ship Wars: always ${least} on the platform, and they don't start a round alone`);
  { const q = here()[0]; let hit = false; const m0 = me.money;
    for (let i = 0; i < 20 * 12; i++) { me.x = q.x; me.z = q.z + 1.2; me.y = q.y; h.handle(id, { t: 'use', s: 0, x: me.x, y: me.y, z: me.z, dx: 0, dy: 0, dz: -1 }); run(DT); if (q.hp < 100) hit = true; }
    me.dead = 0; ok(hit && me.money === m0, 'Ship Wars: you can bonk each other on the platform, for no money'); if (h.phase !== 'lobby') { me.x = 0; me.z = 9; } }
  me.x = Ships.PADS[1].x; me.z = Ships.PADS[1].z; me.y = Ships.PLAT_Y;
  run(0.2); ok(h.phase === 'count', 'Ship Wars: you do start one');
  run(29); const pad = h.crowd.list.filter((w) => w.inside && w.gate === 1).map((w) => w.name), money = me.money;
  run(2);
  const crew = [...h.players.values()].filter((p) => p.team >= 0), from = crew.filter((p) => pad.includes(p.name)).length;
  ok(h.phase === 'round' && crew.length === 4 * Ships.CREW[4] && from > 0, `Ship Wars: ${pad.length} waited on the pad, ${from} of them are in the ${crew.length} sailors`);
  run(20);
  ok(least === h.crowd.size && here().every((p) => p.team === -1) && wet === 0 && me.money >= money, 'Ship Wars: still everyone on the platform during the round, and nobody falls off');
  ok(fine([...h.players.values()].filter((p) => p.bot).map((p) => p.name)), 'Ship Wars: real names');
}

{
  const h = new Hide.Host(); h.add('Tester');
  ok(!h.canStart(), 'Hide and seek: strollers don’t count as players');
  const was = new Map([...h.strollers.values()].map((p) => [p.id, [p.x, p.y]])); let wall = 0, least = 99, changed = 0; const ch = new Map([...h.strollers.values()].map((p) => [p.id, p.ch]));
  for (let i = 0; i < 20 * 90; i++) { fake += DT * 1000; h.tick(DT); least = Math.min(least, h.strollers.size); for (const p of h.strollers.values()) { if (isBlock(tileAt(h.lobby, p.x, p.y))) wall++; } }
  let moved = 0; for (const p of h.strollers.values()) { const a = was.get(p.id); if (a && Math.hypot(a[0] - p.x, a[1] - p.y) > 0.5) moved++; if (ch.get(p.id) !== p.ch) changed++; }
  ok(least === h.crowd.size && moved > 15 && wall === 0, `Hide and seek: ${least} stroll around the lobby (${changed} picked another character)`);
  { const me = [...h.players.values()][0], q = [...h.strollers.values()][0]; let hit = false; h.takeFx();
    for (let i = 0; i < 20 * 8; i++) { fake += DT * 1000; me.x = q.x - 0.9; me.y = q.y; h.handle(me.id, { t: 'swing', x: me.x, y: me.y, f: 0 }); h.tick(DT); if (q.hp < 3) hit = true; }
    ok(hit && h.strollers.size === h.crowd.size && h.phase === 'lobby', 'Hide and seek: you can bonk each other in the lobby'); }
  const b = h.addBot(); ok(h.players.size === 2 && fine([b.name]), `Hide and seek: ${b.name} joins when the host adds a bot`);
  h.start(); const s = h.snapshot(); ok(s.t === 's' && s.p.length === 2, 'Hide and seek: only players are in the round');
}
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('people everywhere');

// Tim: "there should always be 20 bots wandering around in all games that are multiplayer ... they enter portals (but some
// don't actually join that round) and they should have real names and not have a robot emoji". npm run crowd-check
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { PEOPLE, personName } = await import('../src/hub/people');
const Tanks = await import('../src/games/tanks/sim'), Tanks2 = await import('../src/games/tanks2/sim');
const Mine = await import('../src/games/mine/sim'), { PADS: MINE_PADS } = await import('../src/games/mine/world');
const Ships = await import('../src/games/ship-wars/sim'), Hide = await import('../src/games/hide-and-seek/sim');
const { isBlock, tileAt } = await import('../src/games/hide-and-seek/map');

let bad = 0;
const ok = (good: boolean, m: string) => { console.log(`  ${good ? '✓' : '✗'} ${m}`); if (!good) bad++; };
const DT = 1 / 20;
const fine = (names: Iterable<string>) => { const l = [...names]; return l.length > 0 && l.every((n) => n.length <= 14 && !/🤖|\bbot\b/i.test(n)); };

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
  names.delete('👑 TITAN');
  const fighters = [...h.tanks.values()].filter((t) => t.zone === 1 && t.bot).length;
  ok(least === 20, `${what}: never fewer than ${least} in space`);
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
  ok(least === 20 && went > 3 && !h.matches.some(Boolean), `Mine: always ${least} in the lobby, ${went} went through a portal, and they don't start rounds alone`);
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
  ok(least === 20 && low > 0.9 && fine([...h.players.values()].filter((p) => p.bot).map((p) => p.name)), 'Mine: still 20 in the lobby during rounds, on the floor, with real names');
}

{
  const h = new Ships.Host(), id = h.join('Tester'), me = h.players.get(id)!;
  const here = () => [...h.players.values()].filter((p) => p.bot && !p.ai);
  let least = 99, wet = 0;
  const run = (secs: number) => { for (let i = 0; i < secs / DT; i++) { fake += DT * 1000; h.tick(DT); h.out = []; least = Math.min(least, here().length); wet += here().filter((p) => p.y < Ships.PLAT_Y - 0.5).length; } };
  run(40);
  ok(id === 0 && h.phase === 'lobby' && least === 20, `Ship Wars: always ${least} on the platform, and they don't start a round alone`);
  me.x = Ships.PADS[1].x; me.z = Ships.PADS[1].z; me.y = Ships.PLAT_Y;
  run(0.2); ok(h.phase === 'count', 'Ship Wars: you do start one');
  run(29); const pad = h.crowd.list.filter((w) => w.inside && w.gate === 1).map((w) => w.name), money = me.money;
  run(2);
  const crew = [...h.players.values()].filter((p) => p.team >= 0), from = crew.filter((p) => pad.includes(p.name)).length;
  ok(h.phase === 'round' && crew.length === 4 * Ships.CREW[4] && from > 0, `Ship Wars: ${pad.length} waited on the pad, ${from} of them are in the ${crew.length} sailors`);
  run(20);
  ok(least === 20 && here().every((p) => p.team === -1) && wet === 0 && me.money >= money, 'Ship Wars: still 20 on the platform during the round, and nobody falls off');
  ok(fine([...h.players.values()].filter((p) => p.bot).map((p) => p.name)), 'Ship Wars: real names');
}

{
  const h = new Hide.Host(); h.add('Tester');
  ok(!h.canStart(), 'Hide and seek: strollers don’t count as players');
  const was = new Map([...h.strollers.values()].map((p) => [p.id, [p.x, p.y]])); let wall = 0, least = 99, changed = 0; const ch = new Map([...h.strollers.values()].map((p) => [p.id, p.ch]));
  for (let i = 0; i < 20 * 90; i++) { fake += DT * 1000; h.tick(DT); least = Math.min(least, h.strollers.size); for (const p of h.strollers.values()) { if (isBlock(tileAt(h.lobby, p.x, p.y))) wall++; } }
  let moved = 0; for (const p of h.strollers.values()) { const a = was.get(p.id); if (a && Math.hypot(a[0] - p.x, a[1] - p.y) > 0.5) moved++; if (ch.get(p.id) !== p.ch) changed++; }
  ok(least === 20 && moved > 15 && wall === 0, `Hide and seek: ${least} stroll around the lobby (${changed} picked another character)`);
  const b = h.addBot(); ok(h.players.size === 2 && fine([b.name]), `Hide and seek: ${b.name} joins when the host adds a bot`);
  h.start(); const s = h.snapshot(); ok(s.t === 's' && s.p.length === 2, 'Hide and seek: only players are in the round');
}
if (bad) { console.log(`${bad} problem(s)`); process.exit(1); }
console.log('20 people everywhere');

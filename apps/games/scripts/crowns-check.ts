// Plays Eight Crowns' whole story headless with one pretend hero, and checks every chapter can be finished:
// shards, peace seasons, wars, feasts, council votes, the march north, the Hollow King and both endings.
// Also checks that an undefended war really reaches the Crown Altar (so the armies find their way through the gates).
// Run with `npm run crowns-check`.
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host, EK } = await import('../src/games/eight-crowns/sim');
const { STEPS, ENDING_STEP, stepAt } = await import('../src/games/eight-crowns/story');
const { SHARDS, PLOTS, KEEP, heightAt, blocked } = await import('../src/games/eight-crowns/world');

type AnyHost = InstanceType<typeof Host> & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let bad = 0;
const fail = (msg: string) => { bad++; console.error('✗ ' + msg); };
const dt = 1 / 30;

function run(h: AnyHost, secs: number, each?: () => void) {
  for (let t = 0; t < secs; t += dt) { fake += dt * 1000; h.tick(dt); each?.(); h.out = []; }
}
const killAll = (h: AnyHost, id: number, groups: string[]) => { for (const e of [...h.ents.values()]) if (groups.includes(e.group)) h.hurtEnt(e, 1e7, id); };
const goTo = (h: AnyHost, id: number, x: number, z: number) => h.handle(id, { t: 'p', x, y: heightAt(x, z), z, yaw: 0, pitch: 0, fly: 0 });

// ---------- the whole story ----------
for (const ending of ['defeat', 'heal'] as const) {
  const h = new Host() as AnyHost;
  const id = h.join('Tester', 3, { lvl: 1, xp: 0 });
  const seen: string[] = [];
  let guard = 0;
  while (h.k.step < ENDING_STEP && guard++ < 60) {
    const s = stepAt(h.k.step);
    const at = h.k.step;
    seen.push(`${s.kind}`);
    if (s.kind === 'shards') {
      for (const sh of SHARDS) {
        if (h.shardCount() >= (s.need ?? 8)) break;
        if (h.k.shards & (1 << sh.heir)) continue;
        goTo(h, id, sh.x, sh.z + 30);
        run(h, 1);
        if (![...h.ents.values()].some((e) => e.group === 'camp' && e.camp === sh.heir)) fail(`camp ${sh.name} never spawned`);
        killAll(h, id, ['camp']);
        run(h, 0.5);
        goTo(h, id, sh.x, sh.z);
        run(h, 0.5);
        if (!(h.k.shards & (1 << sh.heir))) fail(`couldn't pick up ${sh.name}`);
      }
      run(h, 6);
    } else if (s.kind === 'peace') {
      h.k.wood += 2000; h.k.stone += 2000; h.k.gold += 2000;
      let built = 0;
      h.handle(id, { t: 'bell' });
      run(h, 5);
      if (h.k.step !== at) fail('the war bell rang before anything was built');
      for (const p of PLOTS) { if (built >= (s.need ?? 3)) break; if (h.k.plots[p.id] < 0) { h.handle(id, { t: 'build', plot: p.id, kind: (p.id % 8) }); built++; } }
      run(h, 400);
      if (h.k.step !== at) fail('a peace season ended by itself (there should be no clock)');
      h.handle(id, { t: 'bell' });
      run(h, 5);
    } else if (s.kind === 'war') {
      run(h, 120);
      if (h.sub !== 'prep') fail('a war started by itself (it should wait for the bell)');
      h.handle(id, { t: 'bell' });
      let waves = 0;
      run(h, 200, () => { if (h.sub === 'rest' || h.sub === 'prep') h.handle(id, { t: 'bell' }); if (h.sub === 'wave') { killAll(h, id, ['war']); waves = Math.max(waves, h.wave); } });
      if (waves < (s.need ?? 3)) fail(`war at step ${at} only reached wave ${waves}`);
    } else if (s.kind === 'feast') {
      h.skip();
      goTo(h, id, 0, 11);
      run(h, 70);
    } else if (s.kind === 'council') {
      run(h, 120);
      if (h.k.step !== at) fail('a council vote ended by itself before anyone voted');
      h.handle(id, { t: 'vote', opt: 1 });
      run(h, 10);
    } else if (s.kind === 'march') {
      goTo(h, id, KEEP.x, KEEP.z + 25);
      run(h, 1);
    } else if (s.kind === 'boss') {
      const king = [...h.ents.values()].find((e) => e.kind === EK.king);
      if (!king) { fail('no Hollow King'); break; }
      run(h, 3);
      h.hurtEnt(king, king.max * 0.5, id);
      run(h, 3);
      h.hurtEnt(king, king.max, id);
      if (h.sub !== 'reveal') fail(`the Hollow King should be unmasked, sub is ${h.sub}`);
      h.skip(); run(h, 1);
      if (h.sub !== 'choice') fail(`no choice after the reveal (sub ${h.sub})`);
      h.handle(id, { t: 'vote', opt: ending === 'heal' ? 1 : 0 });
      run(h, 3);
    }
    if (h.k.step === at) { fail(`stuck at step ${at} (${s.kind}, sub ${h.sub})`); break; }
  }
  if (h.k.step !== ENDING_STEP) fail(`${ending}: never reached the end`);
  else if (h.k.ending !== ending) fail(`wanted the ${ending} ending, got ${h.k.ending}`);
  else console.log(`✓ the ${ending} ending: ${seen.join(' → ')} (${STEPS.length} chapters, level ${h.players.get(id).lvl}, decrees ${h.k.decrees.join(',')})`);
  // keep playing after the end
  h.skip(); run(h, 1);
  if (h.k.step <= ENDING_STEP) fail('could not keep playing after the end');
  // saving and loading
  const saved = h.save();
  const h2 = new Host(saved) as AnyHost;
  if (h2.k.step !== saved.step || h2.shardCount() !== 8) fail('a saved kingdom did not load back');
}

// ---------- an undefended war reaches the altar ----------
{
  const h = new Host() as AnyHost;
  const warStep = STEPS.findIndex((s) => s.kind === 'war');
  h.k.step = warStep;
  h['enterStep'](warStep);
  const id = h.join('Idle', 0);
  goTo(h, id, 120, 120); // far away, doing nothing
  h.skip();
  let lost = false, t = 0, closest = 999;
  for (; t < 400 && !lost; t += dt) {
    fake += dt * 1000; h.tick(dt);
    for (const o of h.out) if (o.m.t === 'k' && o.m.k.sub === 'lost') lost = true;
    for (const e of h.ents.values()) if (e.group === 'war') closest = Math.min(closest, Math.hypot(e.x, e.z));
    if (h.sub === 'rest') h.skip();
    h.out = [];
  }
  if (!lost) fail(`an undefended war never reached the altar (closest an enemy got: ${closest.toFixed(1)} m)`);
  else console.log(`✓ an undefended war breaks the altar after ${t.toFixed(0)}s, so the armies find the gate`);
}

// ---------- the world: shards and plots are reachable ----------
for (const s of SHARDS) if (blocked(s.x, s.z, 0.4)) fail(`${s.name} is inside something`);
for (const p of PLOTS) if (Math.hypot(p.x, p.z) > 50) fail(`plot ${p.id} is outside the walls`);
if (blocked(KEEP.x, KEEP.z + 20, 0.4)) fail('the keep entrance is blocked');


// ---------- loot: golems drop chests, walking over one gives a piece of gear ----------
{
  const h = new Host() as AnyHost;
  const id = h.join('Looter', 0, { lvl: 5, xp: 0 });
  for (let i = 0; i < 20; i++) { const e = h.spawn(EK.golem, 70 + i, 70, 'wild'); h.hurtEnt(e, 1e7, id); }
  const chests = h.items.filter((it: { kind: number }) => it.kind >= 2);
  if (chests.length < 5) fail(`20 golems only dropped ${chests.length} loot chests`);
  let got = 0;
  for (const c of chests) {
    goTo(h, id, c.x, c.z);
    fake += dt * 1000; h.tick(dt);
    got += h.out.filter((o: { to: number; m: { t: string } }) => o.to === id && o.m.t === 'loot').length;
    h.out = [];
  }
  if (got !== chests.length) fail(`picked up ${got} of ${chests.length} chests`);
  const p = h.players.get(id);
  const before = h.dmgMul(p), hpBefore = h.maxHp(p);
  h.handle(id, { t: 'gear', w: 100, a: 120, c: 0 });
  if (!(h.dmgMul(p) > before * 1.9) || !(h.maxHp(p) > hpBefore * 1.9)) fail('gear did not make the heir stronger');
  h.handle(id, { t: 'gear', w: 1e9, a: -5, c: 0 });
  if (p.gw > 400 || p.ga < 0) fail('gear power was not clamped');
  if (!bad) console.log(`✓ loot: ${chests.length} chests from 20 golems, all picked up, gear makes you stronger`);
}
// ---------- the deeper kingdom: upgrades, orders, broken buildings, warlords, omens, Crown Powers, legendary loot ----------
const { LANES, ORDERS, ORD, OMENS, omenAt, GROW, tier } = await import('../src/games/eight-crowns/kingdom');
const { cleanKingdom, WARLORDS, DEFS } = await import('../src/games/eight-crowns/sim');
const { HEIRS, BUILDINGS } = await import('../src/games/eight-crowns/world');
const { LEGENDS } = await import('../src/games/eight-crowns/loot');
const peace = STEPS.findIndex((s) => s.kind === 'peace'), war = STEPS.findIndex((s) => s.kind === 'war');
const at = (stepNo: number, heir = 0): [AnyHost, number] => {
  const h = new Host() as AnyHost;
  h.k.shards = 255; h.k.wood = h.k.stone = h.k.gold = 1e6;
  h.enterStep(stepNo);
  const id = h.join('Tester', heir, { lvl: 10, xp: 0 });
  run(h, 0.2);
  return [h, id];
};
{
  // every building can be improved twice, and both crests work
  for (let kind = 0; kind < BUILDINGS.length; kind++) for (const crest of [0, 1]) {
    const [h, id] = at(peace);
    goTo(h, id, PLOTS[0].x * 0.9, PLOTS[0].z * 0.9); run(h, 0.1);
    h.handle(id, { t: 'build', plot: 0, kind });
    const gold = h.k.gold;
    h.handle(id, { t: 'up', plot: 0, crest: 0 });
    h.handle(id, { t: 'up', plot: 0, crest });
    h.handle(id, { t: 'up', plot: 0, crest: 1 - crest }); // already finished: nothing more happens
    if (h.k.lv[0] !== 2 + crest || tier(h.k.lv[0]) !== 2) fail(`${BUILDINGS[kind].name} ended at ${h.k.lv[0]}, wanted ${GROW[kind].crests[crest].name}`);
    if (h.k.gold >= gold) fail(`improving the ${BUILDINGS[kind].name} was free`);
    if (cleanKingdom(JSON.parse(JSON.stringify(h.save()))).lv![0] !== 2 + crest) fail('a crest was not saved');
  }
  // kingdoms saved before upgrades existed still load
  const old = { step: 5, wood: 1, stone: 2, gold: 3, plots: PLOTS.map((_, i) => (i < 4 ? i : -1)), shards: 3, decrees: [], ending: '' };
  const k = cleanKingdom(old);
  if (k.lv!.length !== PLOTS.length || k.lv!.some((v) => v) || k.plots[3] !== 3) fail('an old kingdom did not load');
  // no gold, no upgrade
  const [h, id] = at(peace);
  h.handle(id, { t: 'build', plot: 0, kind: 0 }); h.k.gold = h.k.wood = h.k.stone = 0; h.handle(id, { t: 'up', plot: 0, crest: 0 });
  if (h.k.lv[0]) fail('an upgrade worked with no money');
}
{
  // orders cost gold once, and last until the war ends
  for (let i = 0; i < ORDERS.length; i++) {
    const [h, id] = at(war);
    h.offers = [i];
    const gold = h.k.gold;
    h.handle(id, { t: 'order', i }); h.handle(id, { t: 'order', i });
    if (h.k.gold >= gold) fail(`order ${ORDERS[i].name} did nothing`);
    h.handle(id, { t: 'bell' }); run(h, 12);
    if (h.sub !== 'wave') fail(`the war did not start after ordering ${ORDERS[i].name} (${h.sub})`);
  }
}
{
  // a ram breaks a building and a hero can fix it
  const [h, id] = at(war);
  h.k.plots[1] = 0;
  goTo(h, id, 120, 120);
  h.handle(id, { t: 'bell' }); h.wave = 1;
  h.spawn(EK.ram, PLOTS[1].x * 1.15, PLOTS[1].z * 1.15, 'war');
  let t = 0;
  while (t < 60 && !h.broken.has(1)) { run(h, 1); t++; }
  if (!h.broken.has(1)) fail('a battering ram never broke a building');
  killAll(h, id, ['war']);
  goTo(h, id, PLOTS[1].x * 0.88, PLOTS[1].z * 0.88);
  for (let i = 0; i < 20 && h.broken.has(1); i++) { goTo(h, id, PLOTS[1].x * 0.88, PLOTS[1].z * 0.88); h.handle(id, { t: 'use' }); run(h, 0.6); }
  if (h.broken.has(1)) fail('a broken building could not be fixed');
}
{
  // the army reaches the altar from every gate, and each warlord fights without getting stuck
  for (const [li, l] of LANES.entries()) for (const kind of [EK.thornling, EK.wraith, ...WARLORDS]) {
    const [h, id] = at(war);
    goTo(h, id, 120, 120);
    h.sub = 'wave'; h.queue = []; h.wave = 1;
    h.spawn(kind, l.x, l.z, 'war');
    const hp = h.altar;
    let t = 0;
    while (t < 120 && h.altar >= hp && h.sub === 'wave') { run(h, 2); t += 2; }
    if (h.altar >= hp && h.sub === 'wave') { const e = [...h.ents.values()].find((q: { group: string }) => q.group === 'war') as { x: number; z: number } | undefined; fail(`${DEFS[kind].name} from lane ${li} never hurt the altar (at ${e?.x.toFixed(0)}, ${e?.z.toFixed(0)})`); }
  }
  const omens = new Set<number>();
  for (let loop = 1; loop <= OMENS.length; loop++) omens.add(omenAt(loop));
  if (omens.size !== OMENS.length || omenAt(0) !== -1) fail('the omens do not take turns');
}
{
  // all eight Crown Powers: locked without the shard, need a full crown, and do something
  for (let heir = 0; heir < HEIRS.length; heir++) {
    const [h, id] = at(war, heir);
    const p = h.players.get(id);
    goTo(h, id, 0, -30); run(h, 0.2);
    h.sub = 'wave'; h.wave = 1; h.queue = [];
    const foes = [0, 1, 2, 3].map((i) => h.spawn(EK.golem, -3 + i * 2, -34, 'war'));
    p.crown = 100; h.k.shards = 255 & ~(1 << p.heir);
    h.handle(id, { t: 'crown', tx: 0, tz: -34 });
    if (p.crown !== 100) fail(`${HEIRS[heir].name}'s Crown Power worked without the shard`);
    h.k.shards = 255; p.crown = 50;
    h.handle(id, { t: 'crown', tx: 0, tz: -34 });
    if (p.crown !== 50) fail(`${HEIRS[heir].name}'s Crown Power worked half full`);
    p.crown = 100; p.hp = 10;
    const ents = h.ents.size, total = () => [...h.ents.values()].filter((e: { group: string }) => e.group === 'war').reduce((a: number, e: { hp: number }) => a + e.hp, 0), before = total();
    h.handle(id, { t: 'crown', tx: 0, tz: -34 });
    if (p.crown >= 100) fail(`${HEIRS[heir].name}'s Crown Power did not go off`);
    const more = h.ents.size > ents, healed = p.hp > 10 || p.buff > 0;
    run(h, 4);
    if (!foes.length || !(more || healed || total() < before)) fail(`${HEIRS[heir].name}'s Crown Power did nothing`);
  }
}
{
  // legendary gear: kept in saves, wrong slots and made-up numbers thrown away
  const [h, id] = at(war);
  LEGENDS.forEach((l, f) => {
    if (!l || !f) return;
    const fx = [0, 0, 0]; fx[l.slot] = f;
    h.handle(id, { t: 'gear', w: 50, a: 50, c: 50, fx });
    if (!h.players.get(id).fx.includes(f)) fail(`${l.name} was not worn`);
    const wrong = [0, 0, 0]; wrong[(l.slot + 1) % 3] = f;
    h.handle(id, { t: 'gear', w: 50, a: 50, c: 50, fx: wrong });
    if (h.players.get(id).fx.includes(f)) fail(`${l.name} was worn in the wrong slot`);
  });
  h.handle(id, { t: 'gear', w: 50, a: 50, c: 50, fx: [99, -1, 'x'] as unknown as number[] });
  if (h.players.get(id).fx.some((f: number) => f)) fail('made-up legendary numbers were accepted');
  if (!bad) console.log(`✓ the deeper kingdom: ${BUILDINGS.length * 2} crests, ${ORDERS.length} orders (${Object.keys(ORD).length} named), broken buildings, ${WARLORDS.length} warlords from ${LANES.length} gates, ${OMENS.length} omens, 8 Crown Powers, legendary gear, old saves`);
}
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log('All good.');

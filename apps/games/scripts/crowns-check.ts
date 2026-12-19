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
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log('All good.');

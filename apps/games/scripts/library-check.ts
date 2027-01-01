// Plays The Endless Library headless with simple bot heroes and checks the whole story works: each book's cocoons
// get their story words (and the surprise blanks while you play), open and free their folk, its boss appears and goes down, the
// Margin's Blank is beaten and the last chapter is read, Page's two stories after that, plus a Story Night round. Then
// every word spell is said once, and the Unwritten Book is played for a while, by bots that can be knocked out.
// Run with `npm run library-check` (add `books`, `spells` or `pages` to run one part).
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host, COCOON } = await import('../src/games/endless-library/sim');
const { AREAS, ENEMIES, CH, PLAYER_SPEED, SWORDS, SPLASHES } = await import('../src/games/endless-library/data');
const { step, heightAt } = await import('../src/games/endless-library/world');
const { ADJS, NOUNS, MARKS, ALL_VOCAB, vocabFor, wordName } = await import('../src/games/endless-library/words');
type HostT = InstanceType<typeof Host>;
type AreaId = keyof typeof AREAS;

const part = process.argv[2] ?? '';
const dt = 1 / 30;
let bad = 0;
const check = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}`); };

/** One bot hero: walks to the closest thing to fight (or the place it's told), swings and shoots. */
function botTick(h: HostT, id: number, goal: { x: number; z: number } | null, gear: number, mode: 'fight' | 'go' = 'fight') {
  const p = h.players.get(id)!;
  if (p.dead) return;
  let tx = goal?.x ?? p.x, tz = goal?.z ?? p.z, target = null as null | { x: number; z: number; r: number };
  if (mode === 'fight') {
    let best = Infinity;
    for (const e of h.enemies.values()) {
      if (e.flag === 1) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < best) { best = d; target = { x: e.x, z: e.z, r: e.k === COCOON ? 1 : ENEMIES[e.k].r }; }
    }
    if (target && (best < 25 || !goal)) { tx = target.x; tz = target.z; }
    // the story's own things come first: letters, grey circles and the cart
    const things = [...h.magic.things.values()].filter((t) => (t.k === 20) || (t.k === 21 && t.data < 100) || t.k === 22);
    if (things.length) {
      const mine = things.map((t) => ({ t, d: Math.hypot(t.x - p.x, t.z - p.z) + (t.k === 20 ? ((t.id + id) % 3) * 6 : 0) })).sort((a, b) => a.d - b.d)[0].t;
      const d = Math.hypot(mine.x - p.x, mine.z - p.z), near = mine.k === 20 ? 0 : 3.5;
      if (mine.k === 20 ? best > 3 || d < 5 : d > near) { tx = mine.x; tz = mine.z; if (best > 6) target = null; }
      else if (best > 9) { tx = p.x; tz = p.z; target = null; }
    }
  }
  // step out of red circles about as well as a person does
  let dx = tx - p.x, dz = tz - p.z;
  const w = h.warns.find((q) => !q.done && Math.hypot(q.x - p.x, q.z - p.z) < q.r + 0.5);
  if (w && (id * 7 + Math.floor(w.at * 3)) % 4) { dx = p.x - w.x || 0.1; dz = p.z - w.z || 0.1; target = null; }
  const d = Math.hypot(dx, dz) + (w && !target ? 5 : 0);
  const b = { x: p.x, y: p.y, z: p.z, vy: 0, ground: true };
  const stop = target ? target.r + 1.4 : 0.8;
  if (d > stop) step(h.state.area as AreaId, b, dx / (Math.hypot(dx, dz) || 1), dz / (Math.hypot(dx, dz) || 1), false, PLAYER_SPEED, dt);
  const yaw = Math.atan2(dx, dz);
  h.handle(id, { t: 'p', x: b.x, y: b.y, z: b.z, yaw, held: target && d > 4 ? 1 : 0, riding: false });
  if (target) {
    const q = h.players.get(id)!;
    h.handle(id, { t: 'atk', dx: Math.sin(yaw), dy: 0, dz: Math.cos(yaw) });
    if (q.burst >= 160) h.handle(id, { t: 'burst' });
    if (h.now() >= q.spellAt && d < 16) h.handle(id, { t: 'spell', dx, dz });
  }
  void gear;
}

function travel(h: HostT, ids: number[], to: AreaId, kind = 'book') {
  const pad = AREAS[h.state.area as AreaId].pads.find((p) => p.to === to && (kind === 'any' || p.kind === kind))!;
  for (let t = 0; t < 30 && h.state.area !== to; t += dt) {
    fake += dt * 1000;
    for (const id of ids) botTick(h, id, pad, 0, 'go');
    h.tick(dt); h.out = [];
  }
  return h.state.area === to;
}

function playBook(h: HostT, ids: number[], book: 'gulch' | 'frost' | 'jungle' | 'margin' | 'candy' | 'moon', limit = 900) {
  const a = AREAS[book];
  let t = 0, deaths = 0, frees = 0, wordsAt = -1, suddens = 0;
  const start = Date.now();
  for (; t < limit; t += dt) {
    fake += dt * 1000;
    const s = h.state;
    let goal: { x: number; z: number } | null = null;
    if (s.phase === 'words') { for (const id of ids) if (h.players.get(id)!.vote < 0) h.handle(id, { t: 'vote', i: Math.floor(Math.random() * 3) }); }
    else if (wordsAt < 0) wordsAt = t;
    if (s.sudden.length) { suddens += ids.some((id) => h.players.get(id)!.svote >= 0) ? 0 : 1; for (const id of ids) if (h.players.get(id)!.svote < 0) h.handle(id, { t: 'sudden', i: Math.floor(Math.random() * 3) }); }
    if (s.phase === 'explore' && a.rescues.length && s.cocoons.some((c) => c !== 3)) {
      const i = s.cocoons.findIndex((c) => c !== 3);
      goal = a.rescues[i];
    } else if (s.phase === 'boss' || s.phase === 'explore') goal = { x: a.bossAt![0], z: a.bossAt![1] };
    else if (s.phase === 'read') {
      for (const id of ids) { const p = h.players.get(id)!; h.handle(id, { t: 'p', x: a.bossAt![0], y: 0, z: a.bossAt![1] + 8, yaw: 0, held: 0, riding: false }); h.handle(id, { t: 'read', on: true }); void p; }
    }
    if (s.phase !== 'read' && s.phase !== 'words') for (const id of ids) botTick(h, id, goal, 0);
    h.tick(dt);
    for (const o of h.out) {
      if (o.m.t === 'fx' && o.m.k === 'ko' && o.m.r === -1) deaths++;
      if (o.m.t === 'fx' && o.m.k === 'free') frees++;
    }
    h.out = [];
    if (s.phase === 'cleared' || s.phase === 'end') break;
  }
  void start;
  return { t, deaths, frees, phase: h.state.phase, words: wordsAt, suddens, story: h.state.story.join(' '), fear: h.state.fear };
}

if (!part || part === 'books') for (const n of [1, 4, 8]) {
  fake = 0;
  const h = new Host();
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(h.join(`Bot ${i + 1}`, undefined, { ink: 0, sword: Math.min(SWORDS.length - 1, 1 + Math.floor(i / 3)), splash: Math.min(SPLASHES.length - 1, 1), hpLv: 4, steed: false }));
  h.out = [];
  console.log(`--- ${n} hero${n > 1 ? 'es' : ''} ---`);
  for (const book of ['gulch', 'frost', 'jungle', 'margin', 'candy', 'moon'] as const) {
    const ok = travel(h, ids, book);
    check(ok, `${n}p: jumped into ${AREAS[book].name}`);
    if (!ok) break;
    const r = playBook(h, ids, book);
    const done = r.phase === (book === 'margin' ? 'end' : 'cleared');
    check(done && (h.state.chapters & CH[book]) > 0, `${n}p: ${AREAS[book].name} saved in ${Math.round(r.t)}s (words picked at ${Math.round(r.words)}s, ${r.suddens} surprise blanks, ${r.frees} freed, ${r.deaths} times turned to paper)`);
    if (n === 1) console.log(`   story: ${r.story} (boss scared of ${r.fear})`);
    if (!done) { console.log('   stuck in phase', h.state.phase, 'cocoons', h.state.cocoons, 'enemies', h.enemies.size); break; }
    check(travel(h, ids, 'stacks', 'door'), `${n}p: back to the Great Stacks`);
  }
  if (n === 4) {
    // Story Night
    check(travel(h, ids, 'hearth', 'party'), '4p: went to Story Night');
    for (const id of ids) h.handle(id, { t: 'vote', i: id % 3 });
    let saw = new Set<string>();
    for (let t = 0; t < 260; t += dt) {
      fake += dt * 1000;
      saw.add(h.state.phase);
      if (h.state.phase === 'vote') { for (const id of ids) if (h.players.get(id)!.vote < 0) h.handle(id, { t: 'vote', i: id % 3 }); }
      else if (h.state.phase === 'pages') {
        for (const id of ids) { const k = [...h.picks.values()].find((x) => x.k >= 2); if (k) botTick(h, id, k, 0, 'go'); }
      } else if (h.state.phase === 'race') {
        for (const id of ids) {
          const p = h.players.get(id)!;
          const i = p.cp % 8, a = (i / 8) * Math.PI * 2;
          const b = { x: p.x, y: p.y, z: p.z, vy: 0, ground: true };
          const tx = Math.sin(a) * 26, tz = Math.cos(a) * 26, d = Math.hypot(tx - p.x, tz - p.z);
          step('hearth', b, (tx - p.x) / d, (tz - p.z) / d, false, 9.5, dt);
          h.handle(id, { t: 'p', x: b.x, y: b.y, z: b.z, yaw: 0, held: 0, riding: true });
        }
      }
      h.tick(dt); h.out = [];
      if (saw.has('race') && h.state.phase === 'results') break;
    }
    check(saw.has('vote') && saw.has('pages') && saw.has('race') && saw.has('results'), `4p: Story Night ran a vote, Page Scramble and a Steed Race (${[...saw].join(', ')}), winner ${h.state.scores[0]?.[0]}`);
    // garden plot
    check(travel(h, ids, 'stacks', 'door'), '4p: left Story Night');
    check(travel(h, ids, 'hearth', 'door'), '4p: walked to Hearthpage');
    const p = h.players.get(ids[0])!;
    h.handle(ids[0], { t: 'p', x: 0, y: 0, z: 0, yaw: 0, held: 0, riding: false });
    const plot = h.world.plots.findIndex((q) => q[0] < 0);
    const [px, pz] = [Math.sin((plot / 8) * Math.PI * 2 + Math.PI / 8) * 12, Math.cos((plot / 8) * Math.PI * 2 + Math.PI / 8) * 12];
    h.handle(ids[0], { t: 'p', x: px, y: heightAt('hearth', px, pz), z: pz, yaw: 0, held: 0, riding: false });
    h.handle(ids[0], { t: 'plot', i: plot });
    check(h.world.plots[plot][0] >= 0, `4p: planted a flower (${h.world.folk.length} story folk live in Hearthpage: ${h.world.folk.join(', ')})`);
    void p;
  }
}

// ---------- word spells ----------
if (!part || part === 'spells') {
  console.log('--- word spells ---');
  const h = new Host({ chapters: 15 });
  const id = h.join('Poet', undefined, { vocab: ALL_VOCAB, sword: 1 });
  const p = h.players.get(id)!;
  h.arrive('gulch', 'book');
  const ready = () => { h.state.phase = 'explore'; h.enemies.clear(); h.magic.clear(); h.projs = []; h.warns = []; h.picks.clear(); p.dead = false; p.hp = p.max; p.x = 0; p.z = 0; p.spellAt = 0; p.stolen = -1; h.out = []; };
  const run = (t: number) => { for (let i = 0; i < t; i += dt) { fake += dt * 1000; h.state.cocoons = [0, 0, 0]; h.magic.tick(dt); (h as unknown as { time: number }).time += dt; for (const e of h.enemies.values()) h.magic.burn(e, dt); } };
  const dummy = (k: number, x: number, z: number) => { const e = h.spawnEnemy(k, x, z, 0, -1); e.hp = e.max = 1e6; return e; };
  const lost = (adj: number, noun: number, mark: number, k = 3) => {
    ready();
    const a = dummy(k, 0, 7), b = dummy(k, 3, 9);
    h.handle(id, { t: 'write', adj, noun, mark });
    h.handle(id, { t: 'spell', dx: 0, dz: 1 });
    run(16);
    return { a: 1e6 - a.hp, all: 2e6 - a.hp - b.hp, ink: h.picks.size, froze: a.noFreeze > 0, x: b.x, out: h.out };
  };
  const table: string[] = [];
  let zero = 0;
  for (let n = 0; n < NOUNS.length; n++) {
    const row = ADJS.map((_, a) => Math.round(lost(a, n, 0).all));
    zero += row.filter((v) => v <= 0).length;
    table.push(`   ${NOUNS[n].name.padEnd(9)} ${row.map((v) => String(v).padStart(5)).join('')}`);
  }
  console.log(`   damage     ${ADJS.map((a) => a.name.slice(0, 4).padStart(5)).join('')}\n${table.join('\n')}`);
  check(zero === 0, `all ${ADJS.length * NOUNS.length} spells hurt monsters`);
  check(lost(2, 0, 0).froze, 'Frozen freezes');
  check(lost(4, 0, 0).ink > 0, 'Golden knocks ink out');
  check(lost(1, 2, 0).all > lost(5, 2, 0).all * 1.2, 'Bouncy lands again');
  check(lost(0, 0, 0, 4).a > lost(0, 0, 0, 6).a * 1.4, 'a Frost Wolf cannot stand Flaming');
  check(lost(5, 0, 1).a > lost(5, 0, 0).a * 1.4, `${MARKS[1].name} is louder`);
  check(lost(5, 0, 2).a > lost(5, 0, 0).a * 1.4, `${MARKS[2].name} echoes`);
  check(lost(5, 0, 3).all > lost(5, 0, 0).all, `${MARKS[3].name} brings a second thing`);
  ready(); p.hp = 10; dummy(3, 0, 4);
  h.handle(id, { t: 'write', adj: 7, noun: 7, mark: 0 }); h.handle(id, { t: 'spell', dx: 0, dz: 1 }); run(9);
  check(p.hp > 60, `Friendly Pancakes heal (10 to ${Math.round(p.hp)})`);
  ready(); p.stolen = 3; dummy(3, 0, 7); h.handle(id, { t: 'write', adj: 0, noun: 0, mark: 0 }); h.handle(id, { t: 'spell', dx: 0, dz: 1 });
  check([...h.magic.things.values()].some((t) => t.adjs.length === 2 && t.size > 1.4) && p.stolen === -1, 'a word taken from a monster goes on the next spell');
  ready(); const el = h.spawnEnemy(0, 0, 3, 0, 3); h.hurtEnemy(el, 1e6, p, 'sword');
  check(p.stolen === 3 && p.spellAt <= h.now(), 'beating a Giant monster gives you Giant and readies your spell');
  const old = vocabFor(7, ['dot', 'bolt', 'cinder']);
  const words = Array.from({ length: 22 }, (_, i) => 1 << i).filter((b) => old & b).map(wordName).filter(Boolean);
  check(words.length === 17, `an old save that finished three books knows ${words.length} words`);
}

// ---------- the Unwritten Book ----------
if (!part || part === 'pages') {
  const { cartPath } = await import('../src/games/endless-library/pages');
  const { collide } = await import('../src/games/endless-library/world');
  for (const id of ['gulch', 'frost', 'jungle', 'candy', 'moon'] as const) {
    const [r0, r1] = AREAS[id].rescues, end = AREAS[id].bossAt!;
    const way = cartPath(id, [[0, 32], [r0.x * 0.6, r0.z + 6], [r1.x * 0.55, r1.z - 6], end]);
    let hits = 0;
    for (const [x, z] of way) { const p = { x, z }; collide(id, p, 1); if (Math.hypot(p.x - x, p.z - z) > 0.01) hits++; }
    const last = way[way.length - 1];
    check(way.length > 30 && !hits && Math.hypot(last[0] - end[0], last[1] - end[1]) < 4, `the cart finds its way in ${AREAS[id].name} (${way.length} steps)`);
  }
}
if (!part || part === 'pages') for (const [n, goal] of [[1, 9], [4, 12]]) {
  console.log(`--- the Unwritten Book, ${n} hero${n > 1 ? 'es' : ''} ---`);
  const h = new Host({ chapters: 1 });
  const ids = Array.from({ length: n }, (_, i) => h.join(`Bot ${i + 1}`, undefined, { sword: 2, splash: 1, hpLv: 4 }));
  const pad = AREAS.stacks.pads.find((p) => p.kind === 'unwritten')!;
  for (let t = 0; t < 20 && !h.state.un; t += dt) { fake += dt * 1000; for (const id of ids) botTick(h, id, pad, 0, 'go'); h.tick(dt); h.out = []; }
  check(h.state.un === 1, `${n}p: opened the Unwritten Book in ${AREAS[h.state.area].name}`);
  const log: string[] = [];
  let ch = 0, from = 0, torn = 0, kos = 0;
  for (let t = 0; t < 2400 && h.world.page < goal; t += dt) {
    fake += dt * 1000;
    const s = h.state;
    if (['words', 'cards'].includes(s.phase)) for (const id of ids) if (h.players.get(id)!.vote < 0) h.handle(id, { t: 'vote', i: Math.floor(Math.random() * 3) });
    if (s.sudden.length) for (const id of ids) if (h.players.get(id)!.svote < 0) h.handle(id, { t: 'sudden', i: Math.floor(Math.random() * 3) });
    if (s.un !== ch && s.quest) { ch = s.un; from = t; torn = 0; kos = 0; }
    const i = s.cocoons.findIndex((c) => c !== 3);
    const goalAt = i >= 0 ? AREAS[s.area].rescues[i] : { x: 0, z: -8 };
    if (s.phase === 'explore' || s.phase === 'boss') for (const id of ids) botTick(h, id, goalAt, 0);
    const was = s.quest;
    h.tick(dt);
    for (const o of h.out) {
      if (o.m.t === 'msg' && o.m.text.startsWith('The page tore')) torn++;
      if (o.m.t === 'fx' && o.m.k === 'ko' && o.m.r === -1) kos++;
      if (o.m.t === 'page') log.push(`${o.m.ch} ${was} ${ADJS[s.trouble].name}: ${Math.round(t - from)}s${kos ? `/${kos} paper` : ''}${torn ? `/${torn} torn` : ''}`);
    }
    h.out = [];
  }
  check(h.world.page >= goal, `${n}p: wrote ${h.world.page} pages`);
  console.log(`   ${log.join('\n   ')}`);
  if (h.world.page < goal) console.log('   stuck:', h.state.quest, h.state.phase, h.state.area, h.state.letters, 'enemies', h.enemies.size, JSON.stringify([...h.magic.things.values()].map((t) => [t.k, Math.round(t.x), Math.round(t.z), Math.round(t.data)])), JSON.stringify([...h.players.values()].map((p) => [Math.round(p.x), Math.round(p.z), p.hp])));
  const again = new Host(JSON.parse(JSON.stringify(h.world)));
  check(again.world.page === h.world.page, `${n}p: the pages are saved`);
}
if (bad) { console.error(`${bad} check(s) failed`); process.exit(1); }
console.log('All good!');

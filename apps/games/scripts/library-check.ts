// Plays The Endless Library headless with simple bot heroes and checks the whole story works: each book's cocoons
// get their story words, get painted back to life, open and free their folk, its boss appears and goes down, the
// Margin's Blank is beaten and the last chapter is read, plus a Story Night round. Run with `npm run library-check`.
let fake = 0;
(globalThis as unknown as { performance: { now: () => number } }).performance = { now: () => fake };
const { Host, COCOON } = await import('../src/games/endless-library/sim');
const { AREAS, ENEMIES, CH, PLAYER_SPEED, SWORDS, SPLASHES } = await import('../src/games/endless-library/data');
const { step, heightAt, paintGrid } = await import('../src/games/endless-library/world');
type HostT = InstanceType<typeof Host>;
type AreaId = keyof typeof AREAS;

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
  }
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  const b = { x: p.x, y: p.y, z: p.z, vy: 0, ground: true };
  const stop = target ? target.r + 1.4 : 1;
  if (d > stop) step(h.state.area as AreaId, b, dx / d, dz / d, false, PLAYER_SPEED, dt);
  const yaw = Math.atan2(dx, dz);
  h.handle(id, { t: 'p', x: b.x, y: b.y, z: b.z, yaw, held: target && d > 4 ? 1 : 0, riding: false });
  if (target) {
    const q = h.players.get(id)!;
    h.handle(id, { t: 'atk', dx: Math.sin(yaw), dy: 0, dz: Math.cos(yaw) });
    if (q.burst >= 160) h.handle(id, { t: 'burst' });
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

/** The nearest grey patch of ground for a bot to go and paint. */
function greySpot(h: HostT, x: number, z: number, salt: number) {
  const paint = (h as unknown as { paint: Uint8Array }).paint;
  const g = paintGrid(h.state.area as AreaId);
  let best: { x: number; z: number } | null = null, bd = Infinity;
  for (let i = 0; i < paint.length; i++) {
    if (paint[i] || !g.inside(i)) continue;
    const cx = (i % g.G) * g.cell - g.R + g.cell / 2, cz = Math.floor(i / g.G) * g.cell - g.R + g.cell / 2;
    const d = Math.hypot(cx - x, cz - z) + ((i * 7 + salt * 13) % 9);
    if (d < bd) { bd = d; best = { x: cx, z: cz }; }
  }
  return best;
}

function playBook(h: HostT, ids: number[], book: 'gulch' | 'frost' | 'jungle' | 'margin', limit = 900) {
  const a = AREAS[book];
  let t = 0, deaths = 0, frees = 0, wordsAt = -1, paintedAt = -1;
  const start = Date.now();
  for (; t < limit; t += dt) {
    fake += dt * 1000;
    const s = h.state;
    let goal: { x: number; z: number } | null = null;
    const needPaint = s.phase === 'explore' && s.color < s.colorNeed;
    if (s.phase === 'words') { for (const id of ids) if (h.players.get(id)!.vote < 0) h.handle(id, { t: 'vote', i: Math.floor(Math.random() * 3) }); }
    else if (wordsAt < 0) wordsAt = t;
    if (paintedAt < 0 && s.color >= s.colorNeed) paintedAt = t;
    if (s.phase === 'explore' && a.rescues.length && s.cocoons.some((c) => c !== 3)) {
      const i = s.cocoons.findIndex((c) => c !== 3);
      goal = a.rescues[i];
    } else if (s.phase === 'boss' || (s.phase === 'explore' && !needPaint)) goal = { x: a.bossAt![0], z: a.bossAt![1] };
    else if (s.phase === 'read') {
      for (const id of ids) { const p = h.players.get(id)!; h.handle(id, { t: 'p', x: a.bossAt![0], y: 0, z: a.bossAt![1] + 8, yaw: 0, held: 0, riding: false }); h.handle(id, { t: 'read', on: true }); void p; }
    }
    if (s.phase !== 'read' && s.phase !== 'words') for (const id of ids) {
      const p = h.players.get(id)!;
      // free folk first, then go paint the grey parts (shooting ink ahead) until the book is colorful enough
      const g = needPaint && !(a.rescues.length && s.cocoons.some((c) => c !== 3)) ? greySpot(h, p.x, p.z, id) : goal;
      botTick(h, id, g, 0);
      if (needPaint && g && !p.dead) { const yaw = Math.atan2(g.x - p.x, g.z - p.z); h.handle(id, { t: 'p', x: p.x, y: p.y, z: p.z, yaw, held: 1, riding: false }); h.handle(id, { t: 'atk', dx: Math.sin(yaw), dy: -0.25, dz: Math.cos(yaw) }); }
    }
    h.tick(dt);
    for (const o of h.out) {
      if (o.m.t === 'fx' && o.m.k === 'ko' && o.m.r === -1) deaths++;
      if (o.m.t === 'fx' && o.m.k === 'free') frees++;
    }
    h.out = [];
    if (s.phase === 'cleared' || s.phase === 'end') break;
  }
  void start;
  return { t, deaths, frees, phase: h.state.phase, words: wordsAt, painted: paintedAt, story: h.state.words.join(','), fear: h.state.fear };
}

for (const n of [1, 4, 8]) {
  fake = 0;
  const h = new Host();
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(h.join(`Bot ${i + 1}`, undefined, { ink: 0, sword: Math.min(SWORDS.length - 1, 1 + Math.floor(i / 3)), splash: Math.min(SPLASHES.length - 1, 1), hpLv: 4, steed: false }));
  h.out = [];
  console.log(`--- ${n} hero${n > 1 ? 'es' : ''} ---`);
  for (const book of ['gulch', 'frost', 'jungle', 'margin'] as const) {
    const ok = travel(h, ids, book);
    check(ok, `${n}p: jumped into ${AREAS[book].name}`);
    if (!ok) break;
    const r = playBook(h, ids, book);
    const done = r.phase === (book === 'margin' ? 'end' : 'cleared');
    check(done && (h.state.chapters & CH[book]) > 0, `${n}p: ${AREAS[book].name} saved in ${Math.round(r.t)}s (words picked at ${Math.round(r.words)}s [${r.story}, ${r.fear}], ${h.state.colorNeed}% painted at ${Math.round(r.painted)}s, ${r.frees} freed, ${r.deaths} times turned to paper)`);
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
if (bad) { console.error(`${bad} check(s) failed`); process.exit(1); }
console.log('All good!');

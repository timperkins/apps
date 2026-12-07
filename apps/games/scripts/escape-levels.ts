// Checks that every Escape the Room level can be finished, and runs each one headless for a while.
// npm run escape-check
import { LEVELS, itemKind, type ItemStr } from '../src/games/escape-the-room/data';
import { Host, parse, solidWalk, FLOOR, BARS, TABLE, initialState } from '../src/games/escape-the-room/sim';

let bad = 0;
const fail = (m: string) => { bad++; console.log('  ✗ ' + m); };

LEVELS.forEach((lv, li) => {
  console.log(`Level ${li + 1}: ${lv.name}`);
  const widths = new Set(lv.map.map((r) => r.length));
  if (widths.size > 1) fail(`rows have different widths: ${[...widths].join(', ')}`);
  for (const [ch, def] of Object.entries(lv.things)) if (!lv.map.some((r) => r.includes(ch))) fail(`thing ${ch} (${def.k}) is not on the map`);
  const P = parse(lv);
  const st = initialState(P);
  const W = P.w;
  const items = new Set<string>();
  const papers = new Set<string>();
  const sigs = new Set<string>();
  const tubes = new Map<number, ItemStr[]>();
  P.things.forEach((th, i) => { if (th.def?.k === 'tube' && th.def.items) tubes.set(i, [...th.def.items]); });
  const floorItems = P.items.map((it) => ({ ...it, got: false }));
  let crates = P.crates.length;
  let bossDown = !P.foes.some((f) => f.kind === 'boss');
  let gens = P.things.filter((t) => t.k === 'gen').length;
  const give = (it: ItemStr) => { const k = itemKind(it); items.add(k); if (k === 'paper') papers.add(it.split(':')[1]); };
  const passable = (tx: number, ty: number) => {
    const i = P.at[ty * W + tx];
    if (i >= 0 && P.things[i].k === 'fire') return items.has('extinguisher') || st[i] === 0;
    return !solidWalk(P, st, tx, ty);
  };
  // tiles telekinesis can reach across (pits and bars)
  const tkPass = (tx: number, ty: number) => {
    const tile = P.tiles[ty * W + tx];
    const i = P.at[ty * W + tx];
    if (i >= 0 && P.things[i].k === 'pit') return true;
    return tile === FLOOR || tile === BARS || tile === TABLE ? (i < 0 || !['door', 'crack'].includes(P.things[i].k) || st[i] === (P.things[i].k === 'door' ? 1 : 0)) : false;
  };
  let solved = false;
  for (let round = 0; round < 60 && !solved; round++) {
    // where people can walk
    const reach = new Set<number>();
    const q: number[] = [];
    for (const s of P.spawns) { const i = Math.floor(s.y / 40) * W + Math.floor(s.x / 40); reach.add(i); q.push(i); }
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi], cx = c % W, cy = Math.floor(c / W);
      const ti = P.at[c];
      if (ti >= 0 && P.things[ti].k === 'ptube' && st[ti]) {
        const def = P.things[ti].def;
        const to = P.things.findIndex((t) => t.k === 'ptube' && def?.k === 'ptube' && t.ch === def.link);
        if (to >= 0) { const n = P.things[to].ty * W + P.things[to].tx; if (!reach.has(n)) { reach.add(n); q.push(n); } }
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, n = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= P.h || reach.has(n) || !passable(nx, ny)) continue;
        reach.add(n); q.push(n);
      }
    }
    // where telekinesis can reach from there
    const tk = new Set(reach);
    const q2 = [...reach];
    for (let qi = 0; qi < q2.length; qi++) {
      const c = q2[qi], cx = c % W, cy = Math.floor(c / W);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, n = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= P.h || tk.has(n) || !tkPass(nx, ny)) continue;
        tk.add(n); q2.push(n);
      }
    }
    const near = (tx: number, ty: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach.has((ty + dy) * W + tx + dx));
    const nearTk = (tx: number, ty: number) => [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]].some(([dx, dy]) => tk.has((ty + dy) * W + tx + dx));
    for (const it of floorItems) if (!it.got && tk.has(Math.floor(it.y / 40) * W + Math.floor(it.x / 40))) { it.got = true; give(it.item); }
    const fireNear = P.things.some((t, i) => (t.k === 'candle' || (t.k === 'fire' && st[i])) && near(t.tx, t.ty));
    if (items.has('grenade')) { /* grenades are used below */ }
    P.things.forEach((th, i) => {
      const d = th.def;
      const nr = near(th.tx, th.ty);
      switch (th.k) {
        case 'drawer': if (nr && !st[i]) { st[i] = 1; for (const it of (d?.k === 'drawer' ? d.items ?? [] : [])) give(it); } break;
        case 'vent': if (nr && !st[i] && items.has('screwdriver')) { st[i] = 1; for (const it of (d?.k === 'vent' ? d.items ?? [] : [])) give(it); } break;
        case 'secret': if (nr && !st[i] && d?.k === 'secret' && d.by && sigs.has(d.by)) { st[i] = 2; for (const it of d.items ?? []) give(it); } break;
        case 'lever': if (nr && d?.k === 'lever') sigs.add(d.sig); break;
        case 'button': if (nr && d?.k === 'button') sigs.add(d.sig); break;
        case 'plate': if (d?.k === 'plate' && reach.has(th.ty * W + th.tx) && (crates > 0 || d.sig === 'trap')) sigs.add(d.sig); break;
        case 'keypad': if (nr && d?.k === 'keypad' && papers.has(d.code) && fireNear) sigs.add(d.sig); break;
        case 'door': if (d?.k === 'door' && !st[i] && ((d.key && items.has(d.key) && nr) || (d.by && d.by.every((s) => sigs.has(s))))) st[i] = 1; break;
        case 'tube': if (d?.k === 'tube' && tubes.get(i)?.length) {
          if (nr) { for (const it of tubes.get(i)!) give(it); tubes.delete(i); }
          else if (d.sendBy && sigs.has(d.sendBy)) { const to = P.things.findIndex((t) => t.k === 'tube' && t.ch === d.link); tubes.set(to, tubes.get(i)!); tubes.delete(i); }
        } break;
        case 'crack': if (st[i] && items.has('grenade') && nearTk(th.tx, th.ty)) st[i] = 0; break;
        case 'gen': if (st[i] && (items.has('grenade') || items.has('crossbow')) && nearTk(th.tx, th.ty)) { st[i] = 0; gens--; } break;
        case 'device': if (d?.k === 'device' && !st[i]) {
          const ready = (d.by ?? []).every((s) => sigs.has(s) || (s === 'boss' && bossDown));
          if (d.mode === 'e' && nr && ready) st[i] = 1;
          if (d.mode === 'boom' && items.has('grenade') && nearTk(th.tx, th.ty)) st[i] = 1;
        } break;
      }
    });
    // crates into pits: the shortest run of pits from where people stand to new floor
    if (crates > 0) {
      const isPit = (n: number) => { const i = P.at[n]; return i >= 0 && P.things[i].k === 'pit' && st[i] === 1; };
      const prev = new Map<number, number>();
      const q3: number[] = [];
      for (const c of reach) { const cx = c % W, cy = Math.floor(c / W); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (cy + dy) * W + cx + dx; if (isPit(n) && !prev.has(n)) { prev.set(n, -1); q3.push(n); } } }
      let goal = -1;
      for (let qi = 0; qi < q3.length && goal < 0; qi++) {
        const c = q3[qi], cx = c % W, cy = Math.floor(c / W);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = (cy + dy) * W + cx + dx;
          if (prev.has(n) || reach.has(n)) continue;
          if (isPit(n)) { prev.set(n, c); q3.push(n); }
          else if (passable(n % W, Math.floor(n / W)) || (P.at[n] >= 0 && P.things[P.at[n]].k === 'door')) { goal = c; break; }
        }
      }
      const run: number[] = [];
      for (let c = goal; c >= 0; c = prev.get(c)!) run.push(c);
      if (goal >= 0 && run.length <= crates) { for (const c of run) st[P.at[c]] = 0; crates -= run.length; }
    }
    if (!gens && P.foes.some((f) => f.kind === 'boss') && (items.has('crossbow') || items.has('grenade'))) bossDown = true;
    if (P.device < 0 || st[P.device]) {
      const ex = P.things[P.exit];
      if (ex && reach.has(ex.ty * W + ex.tx)) solved = true;
    }
  }
  if (!solved) fail('could not reach the escape hatch with the device stopped');
  else console.log('  ✓ can be finished');

  // run it headless with two bots and a still player for 20 seconds
  try {
    const h = new Host();
    h.add('Tester');
    h.addBot(); h.addBot();
    h.pick(li);
    for (let i = 0; i < 10; i++) h.next();
    for (let i = 0; i < 20 * 60; i++) h.tick(1 / 60);
    const s = JSON.stringify(h.snapshot());
    console.log(`  ✓ ran 20 s headless (phase ${h.phase}, snapshot ${s.length} bytes, ${h.foes.length} assassins left)`);
  } catch (e) { fail('crashed: ' + (e as Error).stack); }
});

if (bad) { console.log(`\n${bad} problem(s)`); process.exit(1); }
console.log('\nAll levels OK');

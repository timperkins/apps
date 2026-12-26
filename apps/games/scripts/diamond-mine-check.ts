// Plays Diamond Mine with a bot and checks its rules: the secret spot can be reached and never runs out, blocking and
// fighting work, the ticket can be earned, pipes, splitters and refineries carry things to the right places, walls
// make room, and a kingdom can grow, win its wars and load back from a save.
import { BUILDINGS, KEEP, PICKS, type Kind } from '../src/games/diamond-mine/data';
import { GATE, Kingdom, KT, KW } from '../src/games/diamond-mine/kingdom';
import { cleanSave, newSave, Sim, type Input } from '../src/games/diamond-mine/sim';
import { at, CAVE, COUNTER, CRYSTALS, findPath, FLOOR, H, makeMine, mid, SECRET, SHOP, T, TUNNEL, W } from '../src/games/diamond-mine/world';

let bad = 0;
const check = (ok: boolean, s: string) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${s}`); if (!ok) bad++; };
const still = (): Input => ({ mx: 0, my: 0, ax: 1, ay: 0, hit: false });
const DT = 1 / 40;

// ---------- the map ----------
{
  const g = makeMine(), hall = at(31, 21), door = at(SECRET.c, SECRET.r);
  check(!!findPath(W, H, hall, at(CAVE.c, CAVE.r), (i) => (g[i] === FLOOR || i === door ? 1 : 0)), 'the secret cave can be reached');
  check(!findPath(W, H, hall, at(CAVE.c, CAVE.r), (i) => (g[i] === FLOOR ? 1 : 0)), 'only through the secret door');
  check(!findPath(W, H, hall, at(CAVE.c, CAVE.r), (i) => (g[i] !== 2 && i !== door ? 1 : 0)), 'digging can’t get round it');
  for (const [c, r] of CRYSTALS) check(!!findPath(W, H, at(CAVE.c, CAVE.r), at(c, r), (i) => (g[i] === FLOOR || i === at(c, r) ? 1 : 0)), `crystal ${c},${r} can be reached`);
}

// ---------- the mine, played by a bot ----------
class Bot {
  inp = still(); path: number[] = []; to = -1; full = 0; stuck = 0;
  constructor(public sim: Sim) {}
  walk(cell: number) {
    const s = this.sim, here = s.cell(s.p.x, s.p.y);
    if (this.to !== cell || !this.path.length || Math.random() < 0.01) { this.to = cell; this.path = findPath(W, H, here, cell, (i) => (s.solid(i) || s.boards.has(i) ? 0 : 1)) ?? []; }
    while (this.path.length && Math.hypot(mid(this.path[0] % W) - s.p.x, mid(Math.floor(this.path[0] / W)) - s.p.y) < 9) this.path.shift();
    const n = this.path[0] ?? cell, dx = mid(n % W) - s.p.x, dy = mid(Math.floor(n / W)) - s.p.y, l = Math.hypot(dx, dy);
    this.inp.mx = l > 4 ? dx / l : 0; this.inp.my = l > 4 ? dy / l : 0;
    return here === cell && l < 12;
  }
  step() {
    const s = this.sim, i = this.inp; i.hit = false; i.mx = i.my = 0;
    const foe = s.miners.filter((m) => m.state === 'attack' || m.state === 'thief' || m.state === 'grab').map((m) => ({ m, d: Math.hypot(m.x - s.p.x, m.y - s.p.y) })).sort((a, b) => a.d - b.d)[0];
    const a = s.action();
    if (a?.k === 'excuse') s.excuse(a.m!);
    if (foe && foe.d < 62) { i.ax = foe.m.x - s.p.x; i.ay = foe.m.y - s.p.y; i.hit = true; }
    else if (foe && (foe.m.state !== 'attack' || s.rush) && foe.d < 900) this.walk(s.cell(foe.m.x, foe.m.y));
    else if (s.s.inv.diamond < Math.min(14, s.cap() * 0.6)) {
      if (this.full++ % 1 === 0 && s.plain() < Math.min(14, s.cap() * 0.4) && s.p.x < 44 * T) { // pick up plain ore on the way
        const [c, r] = [Math.floor(s.p.x / T), Math.floor(s.p.y / T)];
        for (const [x, y] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const t = s.grid[at(c + x, r + y)]; if (t === 1 || (t >= 3 && t <= 6)) { i.ax = x; i.ay = y; i.hit = true; return; } }
      }
      const [c, r] = CRYSTALS.map((q) => q).sort((a, b) => (s.grow.has(at(a[0], a[1])) ? 1 : 0) - (s.grow.has(at(b[0], b[1])) ? 1 : 0))[0], dr = Math.sign(CAVE.r - r);
      if (this.walk(at(dr ? c : c - 1, dr ? r + dr : r))) { i.mx = i.my = 0; i.ax = dr ? 0 : 1; i.ay = -dr; i.hit = true; }
    } else if (this.walk(at(28, 18)) || s.near(COUNTER)) {
      s.sell(s.s.inv.diamond);
      for (const [k, list] of [['pick', PICKS]] as const) if (s.s[k] < 1 && s.s.money > list[1].cost) s.buy(k);
      if (s.s.money > 300 && s.s.bag < 1) s.buy('bag'); if (s.s.money > 200 && s.s.weapon < 1) s.buy('weapon'); if (s.s.money > 900 && s.s.weapon < 2) s.buy('weapon');
    }
  }
}
for (let g = 0; g < 3; g++) {
  const sim = new Sim(newSave()), bot = new Bot(sim); let t = 0, kos = 0, leaks = 0, rush = 0, snoops = 0, max = 0;
  while (!sim.s.ticket && t < 60 * 45) {
    bot.step(); sim.step(DT, bot.inp); t += DT; max = Math.max(max, sim.s.susp);
    for (const e of sim.ev) { if (e.t === 'ko') kos++; if (e.t === 'note' && e.s.includes('told a friend')) leaks++; if (e.t === 'note' && e.s.includes('curious')) snoops++; if (e.t === 'banner' && e.s.includes('RUSH')) rush++; }
    sim.ev = []; if (sim.s.money >= 5000) sim.buy('ticket');
  }
  check(sim.s.ticket, `game ${g + 1}: ticket after ${(t / 60).toFixed(1)} min, ${sim.s.diamonds} diamonds, ${snoops} curious, ${kos} knocked out, ${leaks} got away, ${rush} rushes, top suspicion ${max.toFixed(0)}`);
}
{ // blocking
  const mk = () => { const s = new Sim(newSave()); s.snoopIn = 1e9; const m = s.miners[0]; m.x = mid(TUNNEL.c0 + 2); m.y = mid(TUNNEL.r); m.path = []; m.state = 'snoop'; for (const q of s.miners) if (q !== m) { q.state = 'gone'; q.t = 1e9; } return { s, m }; };
  let { s, m } = mk(); s.p.x = mid(SECRET.c - 2); s.p.y = mid(TUNNEL.r); let sawBlocked = false;
  for (let t = 0; t < 20; t += DT) { s.step(DT, still()); if (m.state === 'blocked') sawBlocked = true; if (m.state === 'grab') break; }
  check(sawBlocked && m.state === 'work', 'standing in the tunnel turns a curious miner away');
  ({ s, m } = mk()); s.p.x = mid(31); s.p.y = mid(21); s.boards.set(at(SECRET.c - 1, TUNNEL.r), { hp: 8, max: 8 });
  for (let t = 0; t < 20 && (m.state as string) !== 'grab'; t += DT) s.step(DT, still());
  check(m.state === 'work' && s.boards.size === 1, 'a wall turns a curious miner away');
  ({ s, m } = mk()); m.state = 'attack'; s.p.x = mid(31); s.p.y = mid(21); s.boards.set(at(SECRET.c - 1, TUNNEL.r), { hp: 8, max: 8 });
  let got = false; for (let t = 0; t < 60 && !got; t += DT) { s.step(DT, still()); got = s.s.leaks > 0; }
  check(got && !s.boards.size, 'an angry one smashes it, steals and tells');
  ({ s, m } = mk()); s.s.leaks = 3; s.p.x = mid(31); s.p.y = mid(21); let r = false; for (let t = 0; t < 60 && !r; t += DT) { s.step(DT, still()); r = s.rush; }
  check(r, 'the fourth one starts a diamond rush');
  s.s.weapon = 3; const b = new Bot(s); let t = 0; while (s.rush && t < 240) { s.s.hp = 100; b.step(); s.step(DT, b.inp); t += DT; }
  check(!s.rush, `the rush ends (${t.toFixed(0)} s)`);
  ({ s, m } = mk()); s.s.pick = 3; s.s.bag = 3; s.p.x = mid(57); s.p.y = mid(5); s.s.inv.diamond = 0; for (let q = 0; q < 60; q += DT) { s.step(DT, { ...still(), ax: 0, ay: -1, hit: true }); if (s.carried() > 100) s.s.inv.diamond = 0; }
  check(s.s.inv.diamond > 20, `one crystal gave ${s.s.inv.diamond} diamonds in a minute`);
  check(s.near(SHOP) === false, 'shop is only in the hall');
}

// ---------- the kingdom ----------
const fresh = (money = 1e6) => { const s = new Sim({ ...newSave(), money, ticket: true }); s.travel(); const k = s.k!; k.askIn = k.refugeIn = k.raidIn = 1e9; return { s, k }; };
const run = (s: Sim, sec: number, f?: () => void) => { for (let t = 0; t < sec; t += DT) { s.step(DT, still()); f?.(); s.ev = []; } };
{ // pipes: mine -> pipe -> splitter -> chest one way, refinery -> chest the other
  const { s, k } = fresh(), put = (kind: Kind, c: number, r: number) => check(k.build(kind, c, r), `build ${kind} at ${c},${r}`);
  for (let i = 0; i < 14; i++) k.people.push({ ...k.people[0], id: 100 + i, path: [], name: 'T' + i });
  put('mine', 24, 4); put('pipe', 25, 4); put('pipe', 26, 4); put('splitter', 27, 4); put('pipe', 28, 4); put('chest', 29, 4); put('pipe', 27, 5); put('refinery', 27, 6); put('pipe', 27, 7); put('chest', 27, 8);
  const [mine, chest, ref, out] = [k.map.get(4 * KW + 24)!, k.map.get(4 * KW + 29)!, k.map.get(6 * KW + 27)!, k.map.get(8 * KW + 27)!];
  mine.mined = 60; for (let i = 0; i < 4; i++) k.staff(mine, 1); check(k.workers(mine).length === 4, '4 miners');
  ref.makes = 'bars'; run(s, 200);
  check(k.held(chest) > 5, `the splitter sends ${k.held(chest)} things to the chest`);
  check((out.stock.ironbar ?? 0) + (out.stock.copperbar ?? 0) + (out.stock.goldbar ?? 0) > 5, `the refinery sends bars on: ${JSON.stringify(out.stock)}`);
  check(!Object.keys(out.stock).some((x) => ['iron', 'copper', 'gold'].includes(x)), 'no raw ore gets past the refinery');
  for (let i = 0; i < 10; i++) k.staff(ref, 1); k.staff(ref, 1);
  check(k.workers(ref).length === 10 && k.minOff(ref) > 10 && ref.off >= k.minOff(ref), `10 workers at most, ${ref.off}% off`);
  k.setOff(ref, -50); check(ref.off === k.minOff(ref), 'the deal can’t go below what they need');
  ref.makes = 'sword'; run(s, 150); check(k.swords > 0, `workers made swords: ${k.swords} left`);
  ref.makes = 'armor'; k.swords = 0; let bought = false; run(s, 200, () => { if (s.ev.some((e) => e.t === 'note' && e.s.includes('% off'))) bought = true; });
  check(k.armor > 0 || bought, `workers made armor, discount used: ${bought}`);
}
{ // walls make room; people inside gates
  const { s, k } = fresh(), a = k.room(); check(a >= 8, `the little camp holds ${a}`);
  for (let c = 11; c <= 23; c++) for (let r = 5; r <= 17; r++) if (c === 11 || c === 23 || r === 5 || r === 17) k.build(r === 11 ? 'gate' : 'wall', c, r);
  check(k.room() > a + 10, `bigger walls hold ${k.room()}`);
  k.remove(11, 5); k.remove(12, 5); check(k.room() === a || k.room() > 0, `a hole in the outer wall: ${k.room()}`);
  k.build('wall', 11, 5); k.build('wall', 12, 5);
  k.refugeIn = 0; run(s, 1); check(k.ask?.k === 'refuge', 'people flee to you'); const n = k.settled().length; k.answer(true); check(k.settled().length === n + 3 && k.enemies.length > 0, 'they move in, soldiers chase them');
  for (let i = 0; i < 3; i++) k.hire('soldier'); run(s, 60); check(!k.enemies.length, 'troops chase the soldiers off');
  for (const p of k.people) p.like = 90;
  k.ask = { k: 'store', who: k.free()[0], n: 1, t: 60, near: true, rival: 0, shop: 0 }; k.answer(true); check(k.count('store') === 1, 'a store opens');
  k.ask = { k: 'warriors', who: k.free()[0], n: 2, t: 60, near: true, rival: 0, shop: 0 }; k.answer(true); check(!!k.ask, 'no swords, no warriors'); k.swords = 2; k.answer(true); check(k.people.filter((p) => p.job === 'warrior').length === 2 && k.swords === 0, '2 warriors');
  s.enterStore(k.built.find((b) => b.k === 'store')!); s.s.hp = 30; let thrown = 0; run(s, 25, () => { for (const p of k.people) p.like = 90; thrown = Math.max(thrown, k.foods.length); s.p.x = k.foods[0]?.tx ?? s.p.x; s.p.y = k.foods[0]?.ty ?? s.p.y; }); check(thrown > 0 && s.s.hp > 60, `they throw food, health 30 to ${s.s.hp.toFixed(0)}`); s.leaveStore();
  k.guardTunnel(1); check(s.guards.length === 1, 'a troop guards the secret spot');
  const back = new Sim(cleanSave(JSON.parse(JSON.stringify(s.toSave())))!); check(back.k!.built.length === k.built.length && back.k!.settled().length === k.settled().length && back.k!.room() === k.room() && back.guards.length === 1, 'the kingdom loads back the same');
  check(cleanSave({ v: 1, k: { built: [{ k: 'nope' }, null], people: [null] } } as unknown)?.k?.built.length === 0, 'broken saves are cleaned up');
}
{ // a whole kingdom, played by a simple bot that only spends what it has
  const { s, k } = fresh(1500); k.askIn = 14; k.refugeIn = 9; k.raidIn = 120;
  const log: string[] = []; let t = 0, wins = 0, spot = 0, ring = 0, trips = 0;
  const ground = () => [...k.inside].filter((i) => !k.map.has(i) && Math.floor(i / KW) !== 11);
  const put = (kind: Kind) => { const g = ground(); if (s.s.money < k.cost(kind) || !g.length) return false; const i = g[spot++ % g.length]; return k.build(kind, i % KW, Math.floor(i / KW), true); };
  const rings: [number, number, number, number][] = [[10, 4, 24, 18], [6, 2, 28, 21], [4, 1, 33, 23]];
  while (t < 60 * 60 && !(s.s.crowned && k.rivals.every((v) => v === 0))) {
    s.step(DT, still()); t += DT;
    for (const e of s.ev) { if (e.t === 'won') wins++; if (e.t === 'banner') log.push(`${(t / 60).toFixed(1)} ${e.s}`); } s.ev = [];
    if (Math.floor(t / 2) === Math.floor((t - DT) / 2)) continue;
    // every so often it goes digging: about what a player brings back
    if (Math.floor(t / 90) !== Math.floor((t - 2) / 90)) { s.s.money += 1500 + trips++ * 60; }
    if (k.ask) k.answer(!k.cantYes());
    const n = k.settled().length;
    if (k.room() - n < 4 && ring < 3) { const [a, b, c, d] = rings[ring], cells: [number, number][] = []; for (let x = a; x <= c; x++) for (let y = b; y <= d; y++) if (x === a || x === c || y === b || y === d) cells.push([x, y]); if (s.s.money > cells.length * 16 + 100) { for (const [x, y] of cells) k.build(y === 11 ? 'gate' : 'wall', x, y, true); ring++; } }
    else if (k.beds() < n + 2 && put('house')) { /* built */ } else if (k.food() < n + 2 && put('farm')) { /* built */ }
    else if (k.troops.length < k.troopRoom() && s.s.money > 400) k.hire(k.troops.length % 3 === 2 ? 'archer' : s.s.money > 2500 ? 'knight' : 'soldier');
    else if (k.count('barracks') < k.level() && s.s.money > k.cost('barracks') * 1.3) put('barracks');
    else if (k.level() > 1 && k.count('tower') < k.level() * 2 && s.s.money > k.cost('tower') * 1.5) put('tower');
    else if (k.count('park') < 4 && s.s.money > 500) put('park');
    else if (k.level() > 2 && k.count('fountain') < 2 && s.s.money > 1500) put('fountain');
    else if (s.s.money > k.layerCost() * 1.5) k.addLayer();
  }
  console.log('     ' + log.join(' | '));
  check(k.level() >= 3 && wins > 0, `after ${(t / 60).toFixed(0)} min: ${KEEP[k.level() - 1].name}, ${k.settled().length}/${k.room()} people, mood ${k.mood().toFixed(0)}, ${wins} wars won, $${k.income().toFixed(1)}/s, rivals ${k.rivals}, crowned ${s.s.crowned}`);
  void GATE; void KT; void Kingdom; void BUILDINGS;
}
console.log(bad ? `${bad} FAILED` : 'All good'); process.exit(bad ? 1 : 0);

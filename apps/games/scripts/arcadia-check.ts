// Headless checks for Arcadia Drift: every cavern can be finished, every world runs without errors,
// every cabinet can be finished, and snapshots stay small enough for the fast lane. Run with `npm run arcadia-check`.
import { caveMap, T, tileAt } from '../src/games/arcadia-drift/maps';
import { TILE } from '../src/games/arcadia-drift/data';
import { addPlayer, enterZone, newState, packView, step, toView, unpackView, type State } from '../src/games/arcadia-drift/sim';
import { TT, newBody, stepBody, towerMap } from '../src/games/arcadia-drift/tower';
import { HEART_Y } from '../src/games/arcadia-drift/breaker';
import { pickCart } from '../src/games/arcadia-drift/sim';
import { CARTS, LINKS, bossOf, hasLink, offer } from '../src/games/arcadia-drift/carts';
import { noInput } from '../src/games/arcadia-drift/sim';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } };

// 1. caverns: the start reaches all 3 keys and the gate, and the gate leads to the Warden
function reach(m: ReturnType<typeof caveMap>['map'], sx: number, sy: number, passGate: boolean) {
  const seen = new Uint8Array(m.w * m.h);
  const q = [Math.floor(sy / TILE) * m.w + Math.floor(sx / TILE)];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], x = c % m.w, y = (c / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const v = tileAt(m, x + dx, y + dy);
      const n = (y + dy) * m.w + x + dx;
      if (seen[n]) continue;
      if (v === T.floor || (passGate && v === T.gate)) { seen[n] = 1; q.push(n); }
    }
  }
  return (x: number, y: number) => seen[Math.floor(y / TILE) * m.w + Math.floor(x / TILE)] === 1;
}
for (let seed = 1; seed <= 300; seed++) {
  const c = caveMap(seed * 7919);
  ok(c.keys.length === 3, `seed ${seed}: ${c.keys.length} keys`);
  const r = reach(c.map, c.start.x, c.start.y, false);
  for (const k of c.keys) ok(r(k.x, k.y), `seed ${seed}: key at ${k.x},${k.y} not reachable`);
  const gates = [...c.map.t].filter((v) => v === T.gate).length;
  ok(gates === 2, `seed ${seed}: ${gates} gate tiles`);
  ok(!r(c.boss.x, c.boss.y), `seed ${seed}: the Warden can be reached without the keys`);
  const r2 = reach(c.map, c.start.x, c.start.y, true);
  ok(r2(c.boss.x, c.boss.y), `seed ${seed}: the Warden can't be reached even with the gate open`);
}
console.log('caverns checked');

// 2. every world runs, with 8 players mashing buttons
function mash(s: State, secs: number, seed = 1) {
  let r = seed;
  const rand = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < secs * 60; i++) {
    for (const p of s.players) {
      if (p.bot) continue;
      if (i % 20 === 0) { p.input.mx = rand() * 2 - 1; p.input.my = rand() * 2 - 1; }
      p.input.atk = rand() < 0.7 ? 1 : 0;
      if (rand() < 0.01) p.input.spc++;
      if (rand() < 0.01) p.input.roll++;
      if (rand() < 0.005) p.input.use++;
    }
    step(s, 1 / 60);
    s.events = [];
  }
}
const s = newState();
for (let i = 0; i < 8; i++) addPlayer(s, i, `P${i}`, i);
s.prog.shards = 2;
s.prog.cubes = 200;
enterZone(s, 'hub');
mash(s, 20);
ok(s.players.length === 8, 'hub: 8 players');
enterZone(s, 'blockdeep');
const bigSnap = JSON.stringify(packView(toView(s))).length;
mash(s, 60, 3);
ok(s.zone === 'blockdeep', 'blockdeep: still there after a minute');
console.log(`blockdeep ok (${s.enemies.length} enemies left, first snapshot ${bigSnap} bytes)`);
ok(bigSnap < 12000, `snapshot too big for the fast lane: ${bigSnap}`);
// grab the keys and beat the Warden by force, to check the ending works
for (const k of s.pickups.filter((x) => x.kind === 'key')) { s.players[0].x = k.x; s.players[0].y = k.y; mash(s, 1); }
ok(s.keys === 3, `blockdeep: got ${s.keys} keys`);
ok(![...s.map!.t].includes(T.gate), 'blockdeep: the gate opened');
const warden = s.enemies.find((e) => e.kind === 'warden');
if (warden) { warden.hp = 1; warden.awake = 1; s.players[0].x = warden.x - 40; s.players[0].y = warden.y; s.players[0].input.atk = 1; s.players[0].input.ax = 1; s.players[0].input.ay = 0; }
for (let i = 0; i < 120; i++) step(s, 1 / 60);
ok(!!s.portal, 'blockdeep: a portal home after the Warden');
ok(s.prog.shards >= 1, 'blockdeep: shard');

// 3. the Glitch Tower: a jump clears 3 tiles, every tower's ledges link up to the top, and the top gives the shard
{
  const m = towerMap(5);
  const inp = noInput();
  const b = newBody(m.start.x, m.start.y, inp);
  let minY = b.y;
  for (let i = 0; i < 10; i++) stepBody(m, b, inp, 250, 700, 1 / 60);
  ok(b.ground, 'tower: standing on the floor');
  inp.spc++;
  for (let i = 0; i < 90; i++) { stepBody(m, b, inp, 250, 700, 1 / 60); minY = Math.min(minY, b.y); }
  ok(m.start.y - minY > 3.3 * TILE, `tower: a jump goes ${((m.start.y - minY) / TILE).toFixed(1)} tiles up`);
  ok(b.ground, 'tower: lands on something after a jump');
}
for (let seed = 1; seed <= 200; seed++) {
  const m = towerMap(seed * 104729);
  // ledges: runs of platform tiles in a row
  const ledges: { y: number; x0: number; x1: number }[] = [];
  for (let y = 0; y < m.h; y++) {
    let x0 = -1;
    for (let x = 0; x <= m.w; x++) {
      const v = x < m.w ? m.t[y * m.w + x] : 0;
      const on = v === TT.plat || (v === TT.solid && y >= m.h - 2 && x > 0 && x < m.w - 1);
      if (on && x0 < 0) x0 = x;
      if (!on && x0 >= 0) { ledges.push({ y, x0, x1: x - 1 }); x0 = -1; }
    }
  }
  const start = ledges.findIndex((l) => l.y === m.h - 2);
  const seen = new Set([start]);
  const q = [start];
  for (let k = 0; k < q.length; k++) {
    const a = ledges[q[k]];
    ledges.forEach((l, i) => {
      if (seen.has(i)) return;
      const gap = Math.max(0, l.x0 - a.x1 - 1, a.x0 - l.x1 - 1);
      // up to 3 tiles up and 4 across, or any drop down
      if ((a.y - l.y <= 3 && gap <= 4) || (l.y > a.y && gap <= 6)) { seen.add(i); q.push(i); }
    });
  }
  const top = ledges.findIndex((l) => l.y === m.goal.y / TILE);
  ok(seen.has(top), `tower seed ${seed}: the top can't be reached`);
  ok(m.flags.length >= 4, `tower seed ${seed}: only ${m.flags.length} flags`);
}
console.log('towers checked');
enterZone(s, 'tower');
mash(s, 60, 5);
ok(s.zone === 'tower', 'tower: still there after a minute');
const towerSnap = JSON.stringify(packView(toView(s))).length;
ok(towerSnap < 12000, `tower snapshot too big: ${towerSnap}`);
{
  const b = s.tower!.bodies.get(0)!;
  b.x = s.tower!.map.goal.x; b.y = s.tower!.map.goal.y - 40; b.vy = 0;
  for (let i = 0; i < 60; i++) { s.players[0].input = { ...s.players[0].input, mx: 0, my: 0, atk: 0 }; step(s, 1 / 60); }
  ok(!!s.tower!.top, 'tower: reaching the cabinet counts');
  ok(s.prog.shards >= 2, `tower: second shard (${s.prog.shards})`);
  console.log(`tower ok (snapshot ${towerSnap} bytes, best row ${s.tower!.best})`);
}

// 4. Pixel Serpents: 8 serpents mash about, snapshots stay small with long tails, and trapping every worm wins
enterZone(s, 'snake');
mash(s, 60, 7);
ok(s.zone === 'snake', 'snake: still there after a minute');
for (const sn of s.snake!.snakes.values()) sn.len = 90;
for (let i = 0; i < 300; i++) step(s, 1 / 60);
s.events = [];
const snakeSnap = JSON.stringify(packView(toView(s))).length;
ok(snakeSnap < 14000, `snake snapshot too big: ${snakeSnap}`);
for (let i = 0; i < 60 * 300 && !s.snake!.done; i++) {
  const st = s.snake!;
  const body = st.snakes.get(0)!.segs;
  // steer every worm's head into player 0's tail
  for (const w of st.worms) if (w.hit <= 0 && i % 30 === 0) { w.x = body[20]; w.y = body[21]; }
  step(s, 1 / 60);
  s.events = [];
}
ok(s.snake!.done, `snake: all waves trapped (wave ${s.snake!.wave}, ${s.snake!.worms.length} worms left)`);
ok(s.prog.shards === 3, `snake: third shard (${s.prog.shards})`);
console.log(`snake ok (snapshot with long tails ${snakeSnap} bytes)`);

// 4b. Heart Breaker: balls bounce for a minute without escaping, then the Heart can be beaten
enterZone(s, 'breaker');
mash(s, 60, 9);
const st = s.brk!;
ok(st.balls.every((b) => b.x >= 0 && b.x <= 1400 && b.y >= 0 && b.y < 960), 'breaker: balls stay in the field');
ok(st.heart.hp < st.heart.max || [...st.bricks].filter(Boolean).length < 120, 'breaker: something got hit in a minute');
const brkSnap = JSON.stringify(packView(toView(s))).length;
ok(brkSnap < 12000, `breaker snapshot too big: ${brkSnap}`);
console.log(`breaker ok (heart ${st.heart.hp}/${st.heart.max}, bricks left ${[...st.bricks].filter(Boolean).length}, snapshot ${brkSnap} bytes)`);
st.heart.hp = 1;
st.balls.push({ id: 9999, owner: 0, x: st.heart.x, y: HEART_Y + 70, vx: 0, vy: -560, held: false, fire: 0, extra: true });
for (let i = 0; i < 30; i++) step(s, 1 / 60);
ok(st.done && s.prog.finale, 'breaker: the Heart is saved');

// 4c. the deeper floors: each boss can be beaten by a hero with cartridges, stairs lead down, lives run out
{
  for (let i = 0; i < 500; i++) { const ids = offer({ burn: 3, pop: 1 }); ok(ids.length === 3 && new Set(ids).size === 3 && !ids.includes('burn'), 'offer: three different ones that still fit'); }
  ok(offer(Object.fromEntries(CARTS.map((c) => [c.id, c.max]))).length === 0, 'offer: nothing left when everything is full');
  ok(LINKS.every((l) => hasLink({ [l.a]: 1, [l.b]: 1 }, l.id)), 'links');
  for (let floor = 1; floor <= 4; floor++) {
    const w = newState();
    addPlayer(w, 0, 'Solo', (floor * 3) % 8);
    enterZone(w, 'blockdeep', floor);
    const p = w.players[0];
    ok(p.offers.length > 0, 'a cartridge at the top of each floor');
    const t0 = w.t; step(w, 1 / 60);
    ok(w.enemies.length > 0 && p.offers.length > 0 && w.t > t0, 'alone, the caves wait while you pick');
    for (let k = 0; k < floor * 5; k++) { if (!p.offers.length) p.offers.push(offer(p.bag)); if (p.offers[0]?.length) pickCart(w, 0, p.offers[0][k % p.offers[0].length]); }
    p.offers = [];
    const boss = w.enemies.find((e) => e.id === w.bossId)!;
    ok(boss.kind === bossOf(floor), `floor ${floor}: ${boss.kind}`);
    p.x = w.cave!.boss.x - 120; p.y = w.cave!.boss.y + 60;
    let secs = 0, downs = 0;
    for (let i = 0; i < 60 * 240 && !w.portal; i++) {
      const e = w.enemies.find((x) => x.id === w.bossId) ?? boss;
      const a = Math.atan2(e.y - p.y, e.x - p.x), d = Math.hypot(e.x - p.x, e.y - p.y);
      p.input = { ...p.input, mx: Math.cos(a + (d > 130 ? 0.5 : d < 80 ? 2.6 : 1.5)), my: Math.sin(a + (d > 130 ? 0.5 : d < 80 ? 2.6 : 1.5)), atk: 1, spc: Math.floor(i / 120), roll: Math.floor(i / 90) };
      step(w, 1 / 60);
      while (p.offers.length) pickCart(w, 0, p.offers[0][0]);
      downs += w.events.filter((x) => x.k === 'down').length;
      w.events = [];
      if (w.zone !== 'blockdeep') break;
      secs = i / 60;
    }
    console.log(`floor ${floor}: ${boss.kind} took a simple bot ${secs.toFixed(0)}s, knocked out ${downs} times${w.portal ? '' : ' (not beaten)'}`);
    if (!w.portal && w.zone === 'blockdeep') { ok(false, `floor ${floor}: the boss never fell`); }
    if (w.portal) {
      ok(w.prog.deep === floor, 'deepest floor saved');
      p.down = 0; p.x = w.stairs!.x; p.y = w.stairs!.y; p.input = { ...noInput(), use: p.seenUse + 1, roll: p.seenRoll, spc: p.seenSpc };
      for (let i = 0; i < 180; i++) step(w, 1 / 60);
      ok(w.floor === floor + 1 && Object.keys(p.bag).length > 0, 'the stairs go down and you keep your cartridges');
    }
  }
}
// 4d. every cabinet at higher levels
for (let lv = 1; lv <= 6; lv++) {
  s.prog.lv = { tower: lv, snake: lv, breaker: lv };
  enterZone(s, 'tower'); mash(s, 8, lv);
  ok(s.tower!.map.twist === 1 + ((lv - 1) % 3), 'tower twist');
  enterZone(s, 'snake'); mash(s, 15, lv);
  s.snake!.freeze = 0; for (const k of [1, 2, 3] as const) { const sn = s.snake!.snakes.get(0)!; s.snake!.food.push({ id: 5e6 + k, x: sn.x, y: sn.y, c: 0, gold: false, pow: k }); step(s, 1 / 60); }
  ok(s.snake!.snakes.get(0)!.star > 0 && s.snake!.freeze > 0, 'snake: power pixels work');
  enterZone(s, 'breaker'); mash(s, 15, lv);
  ok(s.brk!.bricks.length === 126 && [...s.brk!.bricks].every((b) => b <= 4), 'breaker: wall');
  s.brk!.heart.hp = 1; s.brk!.guards = [];
  s.brk!.balls.push({ id: 1e6 + lv, owner: 0, x: s.brk!.heart.x, y: HEART_Y + 70, vx: 0, vy: -560, held: false, fire: 0, extra: true });
  for (let i = 0; i < 40; i++) step(s, 1 / 60);
  ok(s.prog.lv.breaker === lv + 1, `breaker level goes up (${s.prog.lv.breaker})`);
  s.events = [];
}

// 5. snapshots survive the trip
const v = unpackView(JSON.parse(JSON.stringify(packView(toView(s)))));
ok(!!v && v.players.length === s.players.length, 'snapshot round trip');

console.log(fails ? `${fails} checks failed` : 'all Arcadia Drift checks passed');
if (fails) process.exit(1);

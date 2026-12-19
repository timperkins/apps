// Headless checks for Arcadia Drift: every cavern can be finished, every world runs without errors,
// the race can be won, and snapshots stay small enough for the fast lane. Run with `npm run arcadia-check`.
import { caveMap, T, tileAt } from '../src/games/arcadia-drift/maps';
import { TILE } from '../src/games/arcadia-drift/data';
import { addPlayer, enterZone, newState, packView, step, toView, track, unpackView, type State } from '../src/games/arcadia-drift/sim';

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

// 3. the race: one human driving like a bot finishes and everyone gets placed
enterZone(s, 'rail');
ok(s.players.length === 8, `rail: ${s.players.length} racers`);
const human = s.players[0];
for (let i = 0; i < 60 * 240 && s.race?.phase !== 'done'; i++) {
  for (const p of s.players) {
    if (p.bot) continue;
    const ti = (p.rc.ti + 16) % track.n;
    const dx = track.xs[ti] - p.rc.x, dy = track.ys[ti] - p.rc.y, d = Math.hypot(dx, dy) || 1;
    p.input.mx = dx / d; p.input.my = dy / d; p.input.atk = i % 90 === 0 ? 1 : 0;
  }
  step(s, 1 / 60);
  s.events = [];
}
ok(s.race?.phase === 'done', `rail: race finished (phase ${s.race?.phase}, lap ${human.lap})`);
ok(s.players.every((p) => p.place > 0), 'rail: everyone placed');
console.log(`race ok: human placed ${human.place} (lap ${human.lap}, done ${human.done}), bots ${s.players.filter((p) => p.bot).map((p) => p.place + '/' + p.lap).join(' ')}, best lap ${s.prog.bestLap}s, track ${Math.round(track.len)}px`);

// 3b. one human against 7 computer racers
{
  const r = newState();
  addPlayer(r, 0, 'Solo', 4);
  enterZone(r, 'rail');
  ok(r.players.length === 8 && r.players.filter((p) => p.bot).length === 7, 'rail: 7 bots fill the grid');
  const me = r.players[0];
  for (let i = 0; i < 60 * 240 && r.race?.phase !== 'done'; i++) {
    const ti = (me.rc.ti + 16) % track.n;
    const dx = track.xs[ti] - me.rc.x, dy = track.ys[ti] - me.rc.y, d = Math.hypot(dx, dy) || 1;
    me.input.mx = dx / d; me.input.my = dy / d;
    step(r, 1 / 60);
    r.events = [];
  }
  ok(r.race?.phase === 'done', 'rail solo: race finished');
  console.log(`solo race: you ${me.place}, bots ${r.players.filter((p) => p.bot).map((p) => p.place).join(' ')}`);
  ok(me.place <= 4, `rail solo: a good driver should place well (got ${me.place})`);
}

// 4. the Glitch Tide: with nobody defending, the beacon falls and the tide restarts; with a strong team it can be won
enterZone(s, 'tide');
for (const p of s.players) { p.x = 30; p.y = 80; }
for (let i = 0; i < 60 * 200 && s.tide?.phase !== 'lost'; i++) { for (const p of s.players) { p.inv = 99; p.input = { ...p.input, mx: 0, my: 0, atk: 0 }; } step(s, 1 / 60); s.events = []; }
ok(s.tide?.phase === 'lost', `tide: an undefended beacon falls (phase ${s.tide?.phase}, wave ${s.tide?.wave})`);
enterZone(s, 'tide');
s.prog.up.power = 4;
for (let i = 0; i < 60 * 600 && s.tide?.phase !== 'won' && s.tide?.phase !== 'lost'; i++) {
  for (const [j, p] of s.players.entries()) {
    p.inv = 99;
    const tgt = s.enemies[j % Math.max(1, s.enemies.length)];
    if (tgt) { const dx = tgt.x - p.x, dy = tgt.y - p.y, d = Math.hypot(dx, dy) || 1; p.input.mx = d > 120 ? dx / d : 0; p.input.my = d > 120 ? dy / d : 0; }
    p.input.atk = 1; if (i % 200 === j) p.input.spc++;
  }
  step(s, 1 / 60);
  s.events = [];
}
ok(s.tide?.phase === 'won', `tide: a strong team wins (phase ${s.tide?.phase}, wave ${s.tide?.wave}, beacon ${s.tide?.hp})`);
ok(s.prog.shards === 3, 'tide: third shard');

// 5. snapshots survive the trip
const v = unpackView(JSON.parse(JSON.stringify(packView(toView(s)))));
ok(!!v && v.players.length === s.players.length, 'snapshot round trip');

console.log(fails ? `${fails} checks failed` : 'all Arcadia Drift checks passed');
if (fails) process.exit(1);

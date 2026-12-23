// Plays Tanks headless and checks the power towers, the gadgets and the bots. Run with `npm run tanks-check`.
const { Host } = await import('../src/games/tanks/sim');
const { FFA, GADGETS, TEAMS, TOWER_CAP, TOWER_DIA, sideKey } = await import('../src/games/tanks/data');
const { hitsWall, makeArena } = await import('../src/games/tanks/map');

let bad = 0;
const check = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}`); };
const DT = 1 / 30;
type H = InstanceType<typeof Host>;
const run = (h: H, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += DT) { h.tick(DT); each?.(); } };

// every tower stands in a clearing, on lots of maps, and the outside wall stays whole
let blocked = 0, holes = 0;
for (let s = 1; s <= 20; s++) for (const z of [FFA, TEAMS] as const) {
  const m = makeArena(z, s * 977);
  for (const p of m.towers) for (let a = 0; a < 6.28; a += 0.3) if (hitsWall(m, p.x + Math.cos(a) * TOWER_CAP * 0.8, p.y + Math.sin(a) * TOWER_CAP * 0.8, 20)) blocked++;
  for (let i = 0; i < m.w; i++) if (!m.walls[i] || !m.walls[i * m.w] || !m.walls[i * m.w + m.w - 1] || !m.walls[(m.h - 1) * m.w + i]) holes++;
}
check(!blocked && !holes, 'towers are in the open on 40 maps');

// one player alone takes a tower, keeps it, and earns from it
const setup = (gad: string, bots = 0, zone: typeof FFA | typeof TEAMS = FFA) => {
  const h = new Host({ mode: 'good', bots });
  h.seed = 977; // the same map every time
  const a = h.add('A'), b = h.add('B');
  h.handle(a.id, { t: 'hello', name: 'A', perks: [], gad: gad as never });
  h.go(a, zone, 0); h.go(b, zone, 1);
  const p = h.map(zone).towers[0], w = h.arena(zone).towers[0];
  a.x = p.x + 100; a.y = p.y; b.x = 60; b.y = 60;
  h.takeFx();
  return { h, a, b, p, w };
};
{
  const { h, a, b, p, w } = setup('repair');
  run(h, 3); check(w.own === 0 && w.prog > 0.5, 'a tower is half taken after 3 seconds');
  run(h, 2.5); check(w.own === sideKey(a.team, a.id), 'and taken after 5');
  check(h.takeFx().some((f) => f.k === 'cap' && f.to === a.id && f.n === TOWER_DIA), 'taking it pays diamonds');
  const xp = a.xp + a.level * 1000; run(h, 11); check(a.xp + a.level * 1000 > xp, 'it keeps giving XP');
  a.x = 200; a.y = 4800; b.x = p.x + 100; b.y = p.y;
  const hp = b.hp; run(h, 2); check(b.hp < hp, 'it shoots enemies');
  b.hp = b.st.maxHp = 1e6; run(h, 4); check(w.own === b.id, 'an enemy can take it away');
  a.hp = a.st.maxHp = 1e6; a.x = p.x - 100; a.y = p.y; run(h, 8); check(w.own === b.id, 'nobody takes it while both are there');
  h.remove(b.id); a.x = 200; h.tick(DT); check(w.own === 0, 'it goes free when its owner leaves');
}
{
  const { h, a, b, w } = setup('repair', 0, TEAMS);
  run(h, 5.5); check(w.own === -1 && a.team === 0 && b.team === 1, 'in Team, Blue takes it for the whole team');
}
// gadgets
{
  const { h, a } = setup('repair'); a.hp = 20; h.useGadget(a); check(a.hp === 70, 'Repair Kit fixes half');
  a.hp = 20; h.useGadget(a); check(a.hp === 20, 'and has to recharge');
}
{
  const { h, a, b } = setup('bubble'); b.x = a.x - 170; b.y = a.y; b.ta = 0; b.st.dmg = 1; b.firing = true;
  h.useGadget(a); run(h, 2.5); check(a.hp === a.st.maxHp, 'Bubble blocks everything'); run(h, 2); check(a.hp < a.st.maxHp, 'and then pops');
}
{
  const { h, a, b } = setup('wave'); b.x = a.x - 170; b.y = a.y; b.ta = 0; b.firing = true; b.st.range = 9000; run(h, 0.1); b.firing = false;
  const n = h.bullets.length; h.useGadget(a);
  check(n > 0 && !h.bullets.length && b.hp < b.st.maxHp && h.takeFx().some((f) => f.k === 'push' && f.to === b.id), 'Blast Wave shoves enemies and wipes out bullets');
}
{
  const { h, a, b } = setup('turret'); h.useGadget(a); b.x = a.x; b.y = a.y + 100; a.x = 200; const hp = b.hp;
  run(h, 1.5); check(b.hp < hp, 'Mini Turret shoots by itself'); b.x = 60; b.y = 60; run(h, 15); check(!h.arena(FFA).turrets.length, 'and packs up after 15 seconds');
}
// a full game with 30 bots, then 100 for speed
for (const [bots, zone] of [[30, FFA], [30, TEAMS], [100, FFA]] as const) {
  const { h, a } = setup('repair', bots, zone);
  const used = new Set<string>(); let taken = 0, kills = 0, far = 0, slow = 0;
  const own = h.arena(zone).towers.map(() => 0);
  const t0 = performance.now();
  run(h, 90, () => {
    const s = performance.now(); h.snapFor(a.id); slow = Math.max(slow, performance.now() - s);
    h.arena(zone).towers.forEach((w, i) => { if (w.own !== own[i]) { own[i] = w.own; if (w.own) taken++; } });
    for (const t of h.tanks.values()) { if (t.bot && t.gadgetAt > h.now()) used.add(t.gadget); if (!Number.isFinite(t.x + t.y + t.hp) || t.x < 0 || t.y < 0 || t.x > 5000 || t.y > 5000) far++; }
    for (const f of h.takeFx()) if (f.k === 'kill') kills++;
    h.takeBlocks();
  });
  const ms = (performance.now() - t0) / (90 / DT);
  check(taken > 0 && kills > 0 && used.size >= (zone === FFA ? GADGETS.length : 2) && !far && ms < 8, `${bots} bots, ${zone === FFA ? '1 Player' : 'Team'}: ${taken} towers taken, ${kills} kills, ${used.size} gadgets used, ${ms.toFixed(2)} ms a tick`);
}
if (bad) { console.error(`${bad} checks failed`); process.exit(1); }
export {};

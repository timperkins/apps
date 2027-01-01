// Castle Wars (first called Stack & Siege) check: builds every rival castle, then plays bot-vs-bot battles headless and checks
// each one settles without falling down by itself and ends with a winner. npm run siege-check
import { KINGDOMS, LAND, STARTER, buildBotCastle, canPlace, cleanDesign, designCost } from '../src/games/stack-siege/data';
import { Battle, solveAim } from '../src/games/stack-siege/sim';
import { DuelGuest, DuelHost, type Snap } from '../src/games/stack-siege/duel';
import { WEAPONS, type WeaponKind } from '../src/games/stack-siege/data';

let bad = 0;
const fail = (m: string) => { console.log('  ✗ ' + m); bad++; };

// the starter castle is legal and fits the first land
if (cleanDesign(STARTER, LAND[0].w, LAND[0].h).length !== STARTER.length) fail('starter castle does not fit');

KINGDOMS.forEach((K, level) => {
  const secs: number[] = [];
  let rivalWins = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const d = buildBotCastle(level, seed);
    if (designCost(d) > K.budget) fail(`${K.name} seed ${seed}: over budget ${designCost(d)} > ${K.budget}`);
    if (d.filter((c) => c.k === 'king').length !== 1) fail(`${K.name} seed ${seed}: needs exactly one king`);
    const rebuilt: typeof d = [];
    for (const c of [...d].sort((a, b) => a.y - b.y)) { const e = canPlace(rebuilt, c.x, c.y, c.k, K.w, K.h); if (e) fail(`${K.name}: ${e} at ${c.x},${c.y}`); rebuilt.push(c); }
    // settle check: before anyone can fire, nothing slides or tips over by itself
    const still = new Battle(d, K.w, buildBotCastle(level, seed + 50), K.w, level, seed);
    const start = still.parts.map((q) => ({ x: q.body.getPosition().x, y: q.body.getPosition().y }));
    for (let i = 0; i < 90; i++) still.step(1 / 60);
    const moved = still.parts.filter((q, i) => Math.hypot(q.body.getPosition().x - start[i].x, q.body.getPosition().y - start[i].y) > 0.25 || Math.abs(q.body.getAngle()) > 0.2);
    if (moved.length) fail(`${K.name} seed ${seed}: ${moved.length} parts moved while settling (${moved.map((q) => q.k).join(', ')})`);
    // a full bot-vs-bot battle (left side is the same-level castle played by a good bot)
    const b = new Battle(buildBotCastle(level, seed + 100), K.w, d, K.w, level, seed);
    b.autoBoth = true;
    let t = 0;
    while (!b.over && t < 400) { b.step(1 / 60); t += 1 / 60; }
    if (!b.over) fail(`${K.name} seed ${seed}: no winner after 400s`);
    else { secs.push(Math.round(t)); if (b.winner === 1) rivalWins++; }
  }
  console.log(`${String(level + 1).padStart(2)} ${K.name.padEnd(16)} battles: ${secs.join(', ')}s  rival won ${rivalWins}/6  cost ~${designCost(buildBotCastle(level, 1))}`);
});
// 2 player: a host and a friend, each aiming at the other's king, with snaps going through JSON like on the network
for (let seed = 1; seed <= 4; seed++) {
  const a = buildBotCastle(3 + seed, seed), b = buildBotCastle(2 + seed, seed + 9);
  const aw = KINGDOMS[3 + seed].w, bw = KINGDOMS[2 + seed].w;
  const host = new DuelHost(seed, a, aw, b, bw, seed);
  const guest = new DuelGuest(seed, b, bw, a, aw, seed);
  const aimAt = (bt: Battle, p: Battle['parts'][number]) => {
    const k = bt.king(1)!; const t = k.body.getPosition(); const m = bt.muzzle(p);
    const W = WEAPONS[p.k as WeaponKind];
    return solveAim(t.x - m.x, t.y - m.y, W.speed, W.lob);
  };
  let t = 0, worst = 0, guestShots = 0;
  while (!host.battle.over && t < 300) {
    host.battle.step(1 / 60);
    host.remember(host.battle.events.splice(0));
    t += 1 / 60;
    if (Math.round(t * 60) % 4 === 0) {
      const snap = JSON.parse(JSON.stringify(host.snap())) as Snap;
      guest.apply(snap, t * 1000);
      for (let i = 0; i < 30; i++) guest.ease(1 / 30);
      guest.battle.events.length = 0;
      // the guest's castle sits where the host has it, turned around
      host.battle.parts.forEach((q, i) => {
        if (q.gone) return;
        const g = guest.battle.parts[guest.mine(i)];
        const d = Math.abs(host.battle.fieldW - q.body.getPosition().x - g.body.getPosition().x) + Math.abs(q.body.getPosition().y - g.body.getPosition().y);
        worst = Math.max(worst, d);
      });
      // host fires from the left, guest fires from its own left
      for (const p of host.battle.weapons(0)) if (host.battle.canFire(p) && Math.random() < 0.3) { const s = aimAt(host.battle, p); if (s) host.battle.fire(p, s.angle + (Math.random() - 0.5) * 0.1, s.power); }
      for (const p of guest.battle.weapons(0)) if (guest.battle.canFire(p) && Math.random() < 0.3) {
        const s = aimAt(guest.battle, p);
        if (s && host.friendFires(guest.hostIndex(guest.battle.parts.indexOf(p)), s.angle + (Math.random() - 0.5) * 0.1, s.power)) { guestShots++; p.reload = WEAPONS[p.k as WeaponKind].reload; }
      }
    }
  }
  for (let i = 0; i < 10; i++) { host.battle.step(1 / 60); guest.apply(JSON.parse(JSON.stringify(host.snap())), t * 1000 + i); }
  const ok = host.battle.over && guest.battle.over && guest.battle.winner === 1 - (host.battle.winner ?? 0);
  if (!ok) fail(`duel ${seed}: host over ${host.battle.over} winner ${host.battle.winner}, guest over ${guest.battle.over} winner ${guest.battle.winner}`);
  if (worst > 0.05) fail(`duel ${seed}: friend's view is off by ${worst.toFixed(2)} m`);
  if (!guestShots) fail(`duel ${seed}: the friend never got a shot off`);
  const size = JSON.stringify(host.snap()).length;
  console.log(`duel ${seed}: ${Math.round(t)}s, winner ${host.battle.winner === 0 ? 'host' : 'friend'}, friend fired ${guestShots}, view off by ≤${worst.toFixed(3)} m, snap ${size} bytes`);
}
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exit(bad ? 1 : 0);

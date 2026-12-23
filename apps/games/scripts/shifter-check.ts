// Checks Shifter headless: every gem can be reached by some animal, every animal can shift, move and use its
// abilities, hunters show up and can be escaped, and Mixo can be beaten.
import { ANIMALS, animal, HUMAN } from '../src/games/shifter/animals';
import { createSim, newSave, tuning } from '../src/games/shifter/sim';
import { AIR, CRACK, H, isPlatform, isSoft, isSolid, T, W } from '../src/games/shifter/world';

let bad = 0;
const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('  ✗', m); } };
let seed = 5;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

if (process.argv.includes('--map')) {
  const { world } = createSim(newSave());
  const ch = ' #S.X~=I|"BW';
  for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) { const t = world.tiles[y * W + x]; const g = world.gems.find((q) => Math.floor(q.x / T) === x && Math.floor(q.y / T) === y); s += g ? '*' : t ? ch[t] : world.water[y * W + x] ? '-' : ' '; } console.log(s); }
}

// ---------- gems: flood from home, with a body of this size that can fly and swim ----------
{
  const sim = createSim(newSave(), tuning(), rand);
  const { world } = sim;
  const flood = (w: number, h: number, o: { dig?: boolean; smash?: boolean }) => {
    const cw = Math.max(1, Math.ceil((w - 1) / T)), chh = Math.max(1, Math.ceil((h - 1) / T));
    const free = (x: number, y: number) => { for (let a = 0; a < cw; a++) for (let b = 0; b < chh; b++) { const t = sim.tile(x + a, y - b); if (isSolid(t) && !(o.dig && isSoft(t)) && !(o.smash && t === CRACK)) return false; } return y - chh + 1 >= 0; };
    const seen = new Uint8Array(W * H);
    const q: [number, number][] = [[165, Math.floor(world.camps[0].y / T) - 1]];
    while (q.length) { const [x, y] = q.pop()!; if (x < 0 || y < 0 || x >= W || y >= H || seen[y * W + x] || !free(x, y)) continue; seen[y * W + x] = 1; q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    return (gx: number, gy: number) => { for (let a = 0; a < cw; a++) for (let b = 0; b < chh; b++) if (seen[(gy + b) * W + gx - a]) return true; return false; };
  };
  const tiny = flood(24, 18, {}), dig = flood(24, 18, { dig: true }), smash = flood(66, 52, { smash: true }), person = flood(22, 50, {});
  for (const g of world.gems) {
    const x = Math.floor(g.x / T), y = Math.floor(g.y / T);
    const how = [person(x, y) && 'person-size', tiny(x, y) && 'tiny', dig(x, y) && 'digger', smash(x, y) && 'smasher'].filter(Boolean);
    console.log(`${g.name}: ${how.join(', ') || 'NOBODY'}`);
    ok(sim.tile(x, y) === AIR, `${g.name} is inside a block`);
    ok(how.length > 0 || g.id === 'ice', `${g.name} can't be reached`);
  }
  for (const w of sim.wild) ok(!sim.blocked(w.x, w.y, animal(w.id).w, animal(w.id).h), `wild ${w.id} at ${Math.round(w.x / T)},${Math.round(w.y / T)} is stuck in a block`);
  for (const w of world.wild) { const a = animal(w.id); if (a.dry > 0) ok(sim.wetAt(w.x, w.y - a.h / 2), `wild ${w.id} at ${Math.round(w.x / T)},${Math.round(w.y / T)} is out of water`); }
  for (let i = 0; i < world.camps.length; i++) { const c = world.camps[i]; sim.goCamp(i); ok(!sim.blocked(sim.player.x, sim.player.y, HUMAN.w, HUMAN.h), `camp ${c.name} is blocked`); }
}

// ---------- every animal ----------
const run = (sim: ReturnType<typeof createSim>, s: number, f?: (t: number) => void) => { for (let t = 0; t < s; t += 1 / 60) { f?.(t); sim.step(1 / 60); sim.fx.length = 0; } };
for (const a of ANIMALS) {
  const save = { ...newSave(), boss: true, stars: ANIMALS.map((x) => x.id) };
  const sim = createSim(save, tuning(), rand);
  const p = sim.player;
  if (a.dry > 0) { p.x = 90 * T; p.y = 72 * T; } else { p.x = 145 * T; p.y = 50 * T; }
  if (a.dry === 0) run(sim, 1);
  ok(sim.shift(a.id), `${a.name} can't shift`);
  ok(p.form === a, `${a.name} form`);
  run(sim, 0.5);
  const x0 = p.x;
  sim.input.right = true; run(sim, 2, () => { if (a.fly) { sim.input.up = p.y > 45 * T; if (!p.flying) sim.pressJump(); } });
  ok(p.x - x0 > 60, `${a.name} hardly moves (${Math.round(p.x - x0)}px)`);
  for (const i of [0, 1] as const) { p.hp = Math.max(1, p.hp - 1); p.cd = [0, 0]; ok(sim.ability(i), `${a.name}'s ${a.a[i].name} doesn't work`); run(sim, 1.2); }
  ok(!sim.blocked(p.x, p.y, p.w, p.h), `${a.name} ended inside a block`);
  ok(Number.isFinite(p.x + p.y), `${a.name} position`);
}

// ---------- hunters: running without the ability gets you bitten, using it gets you away ----------
const chase = (id: string, x: number, y: number, use: boolean) => {
  let bites = 0, got = 0;
  for (let k = 0; k < 20; k++) {
    const sim = createSim(newSave(), tuning(), rand);
    const p = sim.player; p.x = x * T; p.y = y * T; p.shiftCd = 0; sim.shift(id); run(sim, 0.4);
    if (animal(id).fly) { sim.pressJump(); run(sim, 0.4); }
    const h = sim.callHunter();
    if (!h) continue;
    got++;
    const hp = p.hp;
    for (let t = 0; t < 18 && h.out === 'no' && p.form.id === id; t += 1 / 60) {
      const dir = Math.sign(p.x - h.x) || 1;
      sim.input.right = dir > 0; sim.input.left = dir < 0;
      if (animal(id).fly) sim.input.up = Math.abs(p.vx) < 5; // over the treetops
      if (use && Math.abs(p.x - h.x) < 260) sim.ability(0);
      sim.step(1 / 60); sim.fx.length = 0;
    }
    bites += p.form.id === id ? hp - p.hp : animal(id).hp;
  }
  return { got, bites: bites / Math.max(1, got) };
};
for (const [id, x, y] of [['fish', 92, 74], ['octopus', 92, 74], ['cheetah', 295, 50], ['rabbit', 145, 50], ['eagle', 240, 20], ['bat', 160, 40], ['turtle', 92, 74], ['mouse', 145, 50], ['shark', 92, 74], ['skunk', 145, 50]] as const) {
  const no = chase(id, x, y, false), yes = chase(id, x, y, true);
  console.log(`${animal(id).name}: hunter came ${yes.got}/20, bites ${no.bites.toFixed(1)} without the ability, ${yes.bites.toFixed(1)} with it`);
  ok(yes.got >= 15, `${id}: hunters hardly come`);
  ok(yes.bites <= no.bites + 0.5, `${id}: the ability doesn't help`);
}

// ---------- Mixo ----------
for (const id of ['human', 'lion', 'porcupine', 'elephant', 'monkey']) {
  let wins = 0, time = 0;
  for (let k = 0; k < 6; k++) {
    const sim = createSim({ ...newSave(), gems: Array.from({ length: 8 }, (_, i) => `g${i}`), stars: [id], camp: 5 }, tuning(), rand);
    const p = sim.player; run(sim, 0.5); 
    let t = 0;
    for (; t < 240 && !sim.save.boss; t += 1 / 60) {
      const b = sim.boss, near = b.on ? Math.abs(b.x - p.x) : 999;
      if (!b.on) { sim.input.right = true; sim.input.left = false; sim.input.jump = false; }
      else {
        // a so-so player: keeps some distance, turns back at the walls, jumps when he comes
        if (p.form.id !== id && id !== 'human') sim.shift(id);
        const left = p.x < 392 * T, right = p.x > 412 * T;
        const dir = near < (id === 'lion' ? 110 : 220) && b.stun <= 0 ? (left ? 1 : right ? -1 : Math.sign(p.x - b.x) || 1) : near > (id === 'lion' ? 200 : 330) || b.stun > 0 ? Math.sign(b.x - p.x) : 0;
        sim.input.right = dir > 0; sim.input.left = dir < 0;
        const danger = b.state === 'charge' || b.state === 'swoop' || b.state === 'leap';
        if (danger && near < 230) sim.pressJump();
        sim.input.jump = danger;
      }
      if (b.on) { sim.ability(0); sim.ability(1); }
      sim.step(1 / 60); sim.fx.length = 0;
    }
    if (sim.save.boss) { wins++; time += t; } else if (process.argv.includes('-v')) console.log(id, 'boss', sim.boss.on, sim.boss.phase, sim.boss.hp, 'me', Math.round(p.x / T), Math.round(p.y / T), p.form.id, p.hp);
  }
  console.log(`Mixo as ${id}: ${wins}/6 wins, ${Math.round(time / Math.max(1, wins))} s`);
  if (id !== 'human') ok(wins > 0, `${id} never beats Mixo`);
}
void isPlatform;
console.log(bad ? `${bad} problems` : 'All good');
process.exit(bad ? 1 : 0);

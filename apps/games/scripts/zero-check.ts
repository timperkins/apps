// Plays Zero to King from start to finish with a bot: from Town Stinker to a kingdom of your own, all the way to beating
// the Moldy King. Checks that nothing gets stuck and says how long each part takes. GAMES=3 SKILL=0.7 KID=swamp
import { CASTLE_PEOPLE, KINGDOMS, RANKS, SHOP, buildCost, kingdom, plotsOf, spot, type KId, type Place } from '../src/games/zero-to-king/data';
import { Game, freshSave } from '../src/games/zero-to-king/sim';

declare const process: { env: Record<string, string | undefined>; exit(n: number): never };
const GAMES = Number(process.env.GAMES ?? 3), SKILL = Number(process.env.SKILL ?? 0.7), KID = (process.env.KID ?? 'swamp') as KId;
const DT = 1 / 30;
let bad = 0;
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

for (let g = 0; g < GAMES; g++) {
  const G = new Game(freshSave());
  let rank = 0, castle = 0, bought = 0, stuckAt = { x: 0, y: 0, t: 0 }, plan = '', planT = 0, react = 0;
  const log: string[] = [], kinds: Record<string, number[]> = {};
  const near = (o: { x: number; y: number }, r: number) => Math.hypot(o.x - G.p.x, o.y - G.p.y) < r;
  const to = (o: { x: number; y: number }, stop = 40) => { if (near(o, stop)) { G.move = { x: 0, y: 0 }; return true; } G.move = G.way(G.p, o.x, o.y, 16); return false; };
  while (G.s.t < 5400 && !G.ended) {
    G.fx = [];
    G.move = { x: 0, y: 0 };
    const now = G.quest?.kind ?? '';
    if (now !== plan) { if (plan) (kinds[plan] ??= []).push(G.s.t - planT); plan = now; planT = G.s.t; }
    if (G.s.t - planT > 300 && plan) { console.log(`STUCK on ${plan}, done=${G.quest?.done}`, G.p, G.guide()); bad++; break; }
    react -= DT;
    if (G.flies.some((f) => f.from !== 'me' && f.from !== 'fan' && f.from !== 'tower' && f.t > f.dur * 0.6 && near(f, 75)) && react < 0) { react = 0.5; if (Math.random() < SKILL) G.swing(); }
    if (G.show) { for (const n of G.show.notes) if (!n.state && G.show.t >= n.at) { if (Math.random() < SKILL) G.hitNote(n.lane); else n.state = 2; } }
    else if (G.place === 'town') {
      const s = G.s, q = G.quest;
      if (G.foes.length && G.foes.some((f) => near(f, 80))) G.swing();
      const want = SHOP.find((i) => i.id !== 'broom' && s.items[i.id] < 2 && s.coins >= i.costs[s.items[i.id]]);
      let u = G.use();
      if (q?.kind === 'fix' && !q.done && u?.icon === '🔨') { if (Math.abs(q.pos - 0.5) < 0.12 && Math.random() < 0.3) G.press(); }
      else if (G.p.stink >= 4) { if (to({ x: 1200, y: 990 }, 30)) G.press(); }
      else if (G.canBuy && s.coins >= kingdom(KID).price) { if (to({ x: spot('office').x, y: spot('office').y + 20 })) { G.buyKingdom(KID); bought = s.t; log.push(`bought ${KID} at ${mmss(s.t)}, coins ${Math.round(s.coins)}`); } }
      else if (G.town || q) {
        const t = G.guide() ?? G.p;
        const home = G.town?.kind === 'fire' && G.bucket;
        const foe = G.town?.kind === 'bandits' || (q?.kind === 'rats' && !q.done);
        if (to(home ? { x: t.x, y: t.y + 30 } : t.x === 1200 && t.y === 900 ? { x: 1200, y: 990 } : t, foe ? 60 : q?.kind === 'chicken' && !q.done ? 10 : 45)) { u = G.use(); if (u && u.icon !== '💬' && u.icon !== '🥖' && !u.open) G.press(); }
      } else if (want && !G.canBuy) { if (to({ x: spot('shop').x, y: spot('shop').y + 20 })) G.buy(want.id); }
      else if (s.food >= G.basket - 1) { if (to({ x: 390, y: 1560 }, 60)) G.press(); }
      else if (s.rank >= 1 && G.showCd <= 0) { if (to({ x: 780, y: 890 }, 30)) G.press(); }
      else { const t = G.guide(); if (t && to(t, 50)) { u = G.use(); if (u?.icon === '❗') G.press(); } }
    } else {
      const k = G.k!, plots = plotsOf(G.place as KId);
      if (k.b[0] !== castle) { castle = k.b[0]; log.push(`castle ${castle} at ${mmss(G.s.t)} (${k.people.toFixed(0)} people, ${G.income().toFixed(1)}/s, happy ${G.happy().toFixed(0)}, coins ${Math.round(G.s.coins)})`); }
      const boss = G.foes.find((f) => f.kind === 'king');
      if (G.foes.length) {
        const f = G.foes.reduce((a, b) => (Math.hypot(a.x - G.p.x, a.y - G.p.y) < Math.hypot(b.x - G.p.x, b.y - G.p.y) ? a : b));
        if (near(f, f === boss ? 115 : 80)) G.swing();
        to(f, f === boss ? 100 : 55);
      } else {
        const dirty = k.dirty.findIndex(Boolean);
        const next = plots.map((p, i) => ({ p, i, c: buildCost(p.kind, k.b[i]), ok: i ? k.b[i] < k.b[0] : k.b[0] < 5 && k.people >= CASTLE_PEOPLE[k.b[0]] })).filter((o) => o.ok).sort((a, b) => (a.i ? a.c : a.c * 0.4) - (b.i ? b.c : b.c * 0.4))[0];
        const broom = SHOP.find((i) => i.id === 'broom')!;
        if (G.s.items.broom < castle - 1 && G.s.coins >= broom.costs[G.s.items.broom]) G.buy('broom');
        const front = (i: number) => ({ x: plots[i].x, y: plots[i].y + 30 });
        if (dirty >= 0) { if (to(front(dirty), 25)) G.press(); }
        else if (G.asker) { if (to(G.asker, 50)) { G.openAsk = G.asker.i; G.answer(Math.random() < 0.5 ? 'a' : 'b'); } }
        else if (next && G.s.coins >= next.c) { if (to(front(next.i), 25)) G.press(); }
        else if (k.b[0] >= 5) { if (to(front(0), 25)) { log.push(`bell at ${mmss(G.s.t)}, broom ${G.s.items.broom}`); G.press(); } }
        else to({ x: plots[0].x + 190, y: plots[0].y + 40 }, 30);
      }
    }
    G.step(DT);
    if (G.s.rank !== rank) { rank = G.s.rank; log.push(`${RANKS[rank].name} at ${mmss(G.s.t)} (${G.s.favors} favors, ${Math.round(G.s.coins)} coins)`); }
    if (Math.hypot(G.p.x - stuckAt.x, G.p.y - stuckAt.y) > 30) stuckAt = { x: G.p.x, y: G.p.y, t: G.s.t };
    else if (G.s.t - stuckAt.t > 150 && G.place === 'town') { console.log('STANDING STILL', G.p, G.task(), G.guide(), G.use()?.label); bad++; break; }
    if (![G.p.x, G.p.y, G.s.coins, G.pop].every(Number.isFinite)) { console.log('NaN!'); bad++; break; }
  }
  // a save must load back the same, in every place
  const back = new Game(JSON.parse(JSON.stringify(G.s)));
  for (const p of ['town', ...KINGDOMS.map((k) => k.id)] as Place[]) { back.go(p); for (let i = 0; i < 60; i++) back.step(DT); }
  if (Math.abs(back.pop - G.pop) > 1) { console.log('save came back different'); bad++; }
  console.log(`\nGame ${g + 1}: ${G.ended ? `WON at ${mmss(G.s.t)}` : `not finished at ${mmss(G.s.t)} (${G.task()})`}, kingdom took ${mmss(G.s.t - bought)}, splats ${G.s.splats}, caught ${G.s.caught}`);
  for (const l of log) console.log('  ' + l);
  console.log('  seconds per favor:', Object.entries(kinds).map(([k, v]) => `${k} ${(v.reduce((a, b) => a + b) / v.length).toFixed(0)}`).join(', '));
  if (!G.ended) bad++;
}
if (bad) { console.log(`\n${bad} problem(s)`); process.exit(1); }
console.log('\nAll good.');

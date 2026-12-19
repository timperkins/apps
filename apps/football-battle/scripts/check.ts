// Plays whole games headless to check the rules always reach an end:
// computer against computer, and with pretend people pressing random buttons.
// npm run check
import { hike, callPlays, cpuCall, cpuDefense, fgOdds, kickDistance, kickFieldGoal, newMatch, punt, step, type Input, type Match, type Side } from '../src/sim';
import { TEAMS } from '../src/teams';
import { cpuRoster, lineupOf } from '../src/roster';

let seed = 1;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Run the play-calling the game screen does. */
function call(m: Match) {
  const off = cpuCall(m, rand);
  if (off === 'kick') kickFieldGoal(m, rand() < fgOdds(kickDistance(m)));
  else if (off === 'punt') punt(m, rand);
  else callPlays(m, off, cpuDefense(m, rand));
}

function play(humans: { id: string; name: string; side: Side }[], g: number) {
  const a = TEAMS[g % TEAMS.length];
  const b = TEAMS[(g * 3 + 1) % TEAMS.length];
  const m = newMatch(a.stats, b.stats, 21, humans, rand, [lineupOf(cpuRoster(a)), lineupOf(cpuRoster(b, 1))]);
  let ticks = 0;
  const counts: Record<string, number> = {};
  let longest = 0;
  let playTicks = 0;
  while (m.phase !== 'over') {
    if (m.phase === 'call') call(m);
    if (m.phase === 'pre' && humans.some((h) => h.side === m.poss) && rand() < 0.05) {
      hike(m, rand);
    }
    const inputs: Record<string, Input> = {};
    for (const h of humans) {
      const me = m.players[m.humans.find((x) => x.id === h.id)!.ctl];
      inputs[h.id] = {
        moveTo: rand() < 0.7 ? { x: me.x + (rand() - 0.5) * 10, y: me.y + (rand() - 0.3) * 10 * (h.side === 0 ? 1 : -1) } : null,
        dir: null,
        throwAt: m.clock > 2 && rand() < 0.05 ? { x: 5 + rand() * 43, y: m.los + (h.side === 0 ? 1 : -1) * rand() * 30 } : null,
        dash: rand() < 0.02,
        tackle: rand() < 0.03,
        switchPlayer: rand() < 0.005,
      };
    }
    step(m, 1 / 30, inputs, rand);
    for (const e of m.events) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    m.events.length = 0;
    if (m.phase === 'live') {
      playTicks++;
      longest = Math.max(longest, playTicks);
    } else playTicks = 0;
    // Pretend people button-mash, so their games can go on a while; just check plays keep coming.
    if (humans.length && m.plays > 300) break;
    if (++ticks > 30 * 60 * 120) throw new Error(`game ${g} never ended: ${m.score} plays ${m.plays}`);
    for (const p of m.players) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new Error('NaN position');
  }
  return { m, counts, longest: longest / 30, minutes: ticks / 30 / 60 };
}

const totals: Record<string, number> = {};
let homeWins = 0;
const N = 40;
for (let g = 0; g < N; g++) {
  const humans: { id: string; name: string; side: Side }[] =
    g % 2 === 0 ? [] : [
      { id: 'a', name: 'A', side: 0 },
      { id: 'b', name: 'B', side: 0 },
      { id: 'c', name: 'C', side: 1 },
      { id: 'd', name: 'D', side: 1 },
      { id: 'e', name: 'E', side: 1 },
    ];
  const r = play(humans, g);
  if (r.m.winner === 0) homeWins++;
  for (const [k, v] of Object.entries(r.counts)) totals[k] = (totals[k] ?? 0) + v;
  console.log(`game ${g}: ${r.m.score.join('-')} in ${r.m.plays} plays, ${r.minutes.toFixed(1)} min, longest play ${r.longest.toFixed(1)}s${humans.length ? ' (with people)' : ''}`);
}
console.log('events per game:', Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, +(v / N).toFixed(1)])));
console.log(`home won ${homeWins}/${N}`);
console.log('ok');

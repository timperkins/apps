// Plaque Invader balance check: bots on both sides, many rounds, no browser. npm run plaque-check
import { Game, setBiteDps, setBiteScale } from '../src/games/plaque-invader/sim';

const env = (k: string, d: string) => (process.env[k] ?? d).split(',').map(Number);
for (const dps of env('DPS', '7')) for (const k of env('K', '1.7')) for (const skill of env('SKILL', '0.2,0.4,0.6')) {
  setBiteDps(dps); setBiteScale(k);
  const row: string[] = [];
  for (const n of [3, 4, 5, 6]) {
    let brushWins = 0;
    const N = 80;
    for (let r = 0; r < N; r++) {
      const g = new Game({ id: 0, name: 'Bot', bot: true }, Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'P' + i, bot: true })));
      g.botSkill = skill;
      while (!g.over) g.step(1 / 60);
      if (g.over === 'brush') brushWins++;
    }
    row.push(`${n}p ${String(Math.round((brushWins / N) * 100)).padStart(3)}%`);
  }
  console.log(`dps ${dps} k ${k} skill ${skill}: toothbrush wins  ${row.join('  ')}`);
}

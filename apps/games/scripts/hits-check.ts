// Greatest Hits check: a bot plays whole games headless and we see how far it gets. npm run hits-check
// GAMES=6 SKILL=0.6 npm run hits-check
import { Sim } from '../src/games/greatest-hits/sim';
import { CORE, BASE_R, LAST_WAVE, SHOP } from '../src/games/greatest-hits/data';
import type { ShopId } from '../src/games/greatest-hits/data';

const GAMES = Number(process.env.GAMES ?? 5);
const SKILL = Number(process.env.SKILL ?? 0.7); // how well the bot plays, 0..1
const MAX_T = 60 * 70;
const SHOPS = Number(process.env.SHOPS ?? 1); // 0 = the bot never buys anything

function play(seed: number) {
  const s = new Sim(seed);
  const dt = 1 / 60;
  let spots = 0;
  const started = Date.now();
  let worstFrame = 0, bossesSeen = 0, maxEnemies = 0, nightAt = 0, stalled = '', minCore = 1;
  while (s.phase !== 'over' && s.t < MAX_T && s.wave <= LAST_WAVE + 1) {
    const p = s.player;
    while (s.pendingLevels > 0) { const c = s.rollChoices(); s.choose(c.length ? c[Math.floor(Math.random() * c.length)] : null); }
    // shopping: income first, then defenses
    const wants: ShopId[] = ['digger', 'turret', 'pickaxe', 'knights', 'barricade', 'towers', 'archers', 'dragon', 'bomb', 'repair'];
    for (const id of SHOPS ? wants : []) {
      if (SHOP.find((d) => d.id === id) && s.price(id) <= s.gold * (id === 'digger' ? 0.6 : 0.9) && !s.soldOut(id)) {
        if (id === 'repair' && s.core.hp > s.core.max * 0.6) continue;
        if ((id === 'turret' || id === 'barricade' || id === 'bomb')) {
          if (Math.hypot(p.x - CORE.x, p.y - CORE.y) > BASE_R - 40) continue;
        }
        if (!s.buy(id)) { spots++; break; }
      }
    }
    // move and shoot
    let tx = CORE.x, ty = CORE.y + 200;
    let target: { x: number; y: number } | null = null;
    let bd = Infinity;
    for (const e of s.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; target = e; } }
    if (s.phase === 'day') {
      let bb = Infinity, blk: { x: number; y: number } | null = null;
      for (const b of s.blocks) { const d = Math.hypot(b.x - p.x, b.y - p.y) + Math.hypot(b.x - CORE.x, b.y - CORE.y) * 0.4; if (d < bb) { bb = d; blk = b; } }
      if (blk) { tx = blk.x; ty = blk.y; if (!target || bd > 500) { target = blk; bd = Math.hypot(blk.x - p.x, blk.y - p.y); } }
      if (s.dayT < 10) { tx = CORE.x + 200; ty = CORE.y + 200; }
    } else if (target) {
      const near = s.enemies.reduce((m, e) => Math.min(m, Math.hypot(e.x - CORE.x, e.y - CORE.y)), Infinity);
      tx = CORE.x + Math.cos(s.t * 0.3) * Math.min(400, near * 0.6); ty = CORE.y + Math.sin(s.t * 0.3) * Math.min(400, near * 0.6);
    }
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    s.input.mx = d > 120 ? dx / d : 0; s.input.my = d > 120 ? dy / d : 0;
    if (target) {
      const j = (1 - SKILL) * 0.5;
      s.input.aimX = target.x + (Math.random() - 0.5) * j * 200; s.input.aimY = target.y + (Math.random() - 0.5) * j * 200;
      s.input.fire = bd < 650 && Math.random() < 0.4 + SKILL * 0.6;
    } else { s.input.aimX = 0; s.input.aimY = 0; s.input.fire = false; }
    if (p.mega >= 100 && s.enemies.length > 10) s.activateMega();
    if (s.phase === 'day' && s.dayT < DAY_SKIP && s.wave > 1) s.startNight();
    const f0 = performance.now();
    s.update(dt);
    worstFrame = Math.max(worstFrame, performance.now() - f0);
    minCore = Math.min(minCore, s.core.hp / s.core.max);
    maxEnemies = Math.max(maxEnemies, s.enemies.length);
    for (const ev of s.events) { if (ev.t === 'boss') bossesSeen++; if (ev.t === 'night') nightAt = s.t; }
    if (s.phase === 'night' && s.t - nightAt > 240) { stalled = s.enemies.slice(0, 3).map((e) => `${e.kind}@${e.x.toFixed(0)},${e.y.toFixed(0)}:${e.target} v=${e.vx.toFixed(0)},${e.vy.toFixed(0)} fd=${(s as any).flowDir(e.x, e.y).map((v: number) => v.toFixed(2))} blocks=${s.blocks.filter((b) => Math.hypot(b.x - e.x, b.y - e.y) < 80).map((b) => b.kind + '@' + b.x.toFixed(0) + ',' + b.y.toFixed(0))} bld=${s.buildings.filter((b) => b.alive && e.x > b.x - 60 && e.x < b.x + b.w + 60 && e.y > b.y - 60 && e.y < b.y + b.h + 60).map((b) => [b.x, b.y, b.w, b.h].map(Math.round).join(','))} flow=${s.flow[Math.floor(e.y / 40) * 80 + Math.floor(e.x / 40)]}`).join(' | ') + ` left=${s.spawnLeft}`; break; }
    s.events.length = 0;
    for (const v of [p.x, p.y, p.hp, s.gold, s.core.hp]) if (!Number.isFinite(v) && v !== Infinity) throw new Error('NaN in sim at t=' + s.t);
    for (const e of s.enemies) if (!Number.isFinite(e.x + e.y + e.hp)) throw new Error('enemy NaN ' + e.kind);
  }
  // a saved game loads back
  const back = Sim.load(JSON.parse(JSON.stringify(s.save())));
  if (back.wave !== s.wave || back.turrets.length !== s.turrets.length) throw new Error('save did not load back');
  return {
    wave: s.wave, over: s.phase === 'over', won: s.won, level: s.player.level, kills: s.kills, mins: (s.t / 60).toFixed(1),
    turrets: s.turrets.length, soldiers: s.soldiers.length, diggers: s.diggers, buys: spots, bosses: s.bossesBeaten + '/' + bossesSeen,
    minCore: minCore.toFixed(2), stalled, worstMs: worstFrame.toFixed(1), maxEnemies, realS: ((Date.now() - started) / 1000).toFixed(1),
  };
}
const DAY_SKIP = 0; // the bot waits out the whole day

for (let g = 0; g < GAMES; g++) console.log(JSON.stringify(play(1000 + g)));

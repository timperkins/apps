// Tower Defence, from Tim's handwritten note: 6 kinds of thieves walk the path to your orbs,
// each grabs 1/20 of them and walks back. Build towers (turret, inferno, laser, comet launcher,
// meteorite, tesla and more) to pop them and get the orbs back.
import { resetPerks } from '../../hub/mods/state';
import './style.css';
import type { GameModule } from '../types';
import { autoKeep, dropRun, keepRun, keptNote, keptRun } from '../../hub/keep';
import { recordBest, recordStat } from '../../hub/account';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { nameTag, together } from '../../net/together';
import { ENEMIES, ENEMY_ORDER, LAST_WAVE, MAPS, ORBS, TILE, TOWER, TOWERS, WORLD_H, WORLD_W, waveGroups, type MapDef, type TowerId } from './data';
import { Game, towerStats } from './sim';
import { drawBackground, enemyIcon, render, towerIcon, type UiState } from './render';
import { isMuted, play, setMuted, unlockAudio } from './audio';

const GAME_ID = 'tower-defence';
const bestKey = (map: string) => `tower-defence-best-${map}`;
const winKey = (map: string) => `tower-defence-won-${map}`;

function load(key: string) {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}
function save(key: string, v: number) {
  try {
    localStorage.setItem(key, String(v));
  } catch {
    /* ignore */
  }
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Tower Defence';
    root.innerHTML = '';
    const wrap = h('div', 'td');
    root.appendChild(wrap);

    let g: Game | null = null;
    let bg: HTMLCanvasElement | null = null;
    let raf = 0;
    let last = 0;
    let speed = 1;
    let paused = false;
    let autoWave = false;
    let autoTimer = 0;
    const ui: UiState = { hover: null, placing: null, selected: null };
    let touchPreview: { col: number; row: number } | null = null;

    // Pictures for the shop and guide, made once.
    const icons = Object.fromEntries(TOWERS.map((t) => [t.id, towerIcon(t.id)])) as Record<TowerId, string>;

    /** Remembers the game you're in, or forgets it when it's over. */
    function remember() {
      if (!g) return;
      if (g.phase === 'lost' || g.phase === 'won') dropRun(GAME_ID);
      else if (g.wave || g.towers.length) keepRun(GAME_ID, `${g.map.name}, wave ${g.wave}`, g.keep());
    }

    // ---------- Title screen ----------
    // Friends each guard their own orbs. You see where friends on your map are pointing, a cleared wave sends everybody
    // coins.
    const friends = together<{ m: number; x: number; y: number }>(root, {
      game: GAME_ID, format: (n) => `wave ${Math.floor(n)}`,
      mix: (a, b, f) => (a.m !== b.m ? b : { m: b.m, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    let point = { x: -1, y: -1 };
    friends.listen<number>('cleared', (from, n) => {
      if (!g || g.phase === 'won' || g.phase === 'lost') return;
      const coins = 10 + Math.min(60, Math.max(0, Math.round(Number(n) || 0)));
      g.coins += coins;
      friends.say(`🪙 ${from.name} cleared wave ${Math.round(Number(n) || 0)}! You get ${coins} coins`);
    });
    function drawFriends() {
      if (!g) return;
      friends.score(g.wave);
      friends.share({ m: MAPS.indexOf(g.map), x: Math.round(point.x), y: Math.round(point.y) });
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || MAPS[v.m] !== g.map || v.x < 0) continue;
        ctx.globalAlpha = 0.85; ctx.fillStyle = o.color; ctx.strokeStyle = '#1a1030'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(v.x + 5, v.y + 17); ctx.lineTo(v.x + 9, v.y + 10); ctx.lineTo(v.x + 17, v.y + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.globalAlpha = 1;
        nameTag(ctx, o, v.x + 10, v.y - 5, 13);
      }
    }

    function title() {
      friends.playing(false);
      remember();
      stop();
      g = null;
      ui.placing = null;
      ui.selected = null;
      wrap.innerHTML = '';
      const t = h('div', 'td-title');
      const kept = keptNote(GAME_ID);
      const enemyGuide = new Game(MAPS[0]);
      t.innerHTML = `
        <button class="td-x" data-b="exit" title="Back to games">✕</button>
        <h1>Tower <span>Defence</span></h1>
        <p class="td-sub">Thieves are coming for your orbs! Each one grabs <b>1/20</b> of them and runs back to its cave.
        Build towers to pop them, and the orbs they drop roll back home. Survive ${LAST_WAVE} waves to win.</p>
        ${kept ? `<button class="td-wave td-keep" data-b="keep">▶ Keep playing<small>${kept}</small></button>` : ''}
        <h2>Pick a map</h2>
        <div class="td-maps"></div>
        <h2>The thieves</h2>
        <div class="td-guide"></div>
        <h2>The towers</h2>
        <div class="td-guide td-guide-t"></div>
        <p class="td-help">Pick a tower at the bottom, then click a grass tile to build it (on a phone, tap once to see its range and tap again to build).
        Click a tower to upgrade or sell it. Keys: 1–9 towers, Space next wave, U upgrade, Delete sell, F speed, P pause, Esc cancel.</p>`;
      const maps = t.querySelector('.td-maps')!;
      for (const m of MAPS) {
        const best = load(bestKey(m.id));
        const won = load(winKey(m.id));
        const b = h('button', 'td-map');
        b.innerHTML = `<canvas width="220" height="130"></canvas><b>${m.name}</b><small>${m.level}${won ? ' · 🏆 won' : best ? ` · best wave ${best}` : ''}</small>`;
        const c = b.querySelector('canvas')!;
        const mg = new Game(m);
        c.getContext('2d')!.drawImage(drawBackground(mg), 0, 0, 220, 130);
        b.onclick = () => start(m);
        maps.appendChild(b);
      }
      const guide = t.querySelector('.td-guide')!;
      for (const id of ENEMY_ORDER) {
        const d = ENEMIES[id];
        const c = h('div', 'td-card');
        c.innerHTML = `<img src="${enemyIcon(id, enemyGuide)}" alt=""><div><b>${d.name}</b><small>${d.blurb}</small></div>`;
        guide.appendChild(c);
      }
      const tg = t.querySelector('.td-guide-t')!;
      for (const d of TOWERS) {
        const c = h('div', 'td-card');
        c.innerHTML = `<img src="${icons[d.id]}" alt=""><div><b>${d.name} <i>🪙${d.cost}</i></b><small>${d.blurb}</small></div>`;
        tg.appendChild(c);
      }
      t.querySelector<HTMLButtonElement>('[data-b=exit]')!.onclick = () => onExit();
      const keepBtn = t.querySelector<HTMLButtonElement>('[data-b=keep]');
      if (keepBtn) keepBtn.onclick = () => {
        const k = keptRun<ReturnType<Game['keep']>>(GAME_ID);
        const m = k && MAPS.find((x) => x.id === k.map);
        if (k && m) start(m, k); else title();
      };
      wrap.appendChild(t);
    }

    // ---------- Playing ----------
    let canvas: HTMLCanvasElement;
    let ctx: CanvasRenderingContext2D;
    let stage: HTMLDivElement;
    let hud: Record<string, HTMLElement> = {};
    let panel: HTMLDivElement;
    let shopBtns: Partial<Record<TowerId, HTMLButtonElement>> = {};
    let waveBtn: HTMLButtonElement;
    let view = { s: 1, ox: 0, oy: 0 };

    function start(map: MapDef, kept?: ReturnType<Game['keep']>) {
      unlockAudio();
      if (!kept) resetPerks();
      g = new Game(map);
      if (kept) g.restore(kept);
      else if (takeBoost('cash')) g.coins += 150;
      g.onSfx = play;
      g.onEvent = onEvent;
      bg = drawBackground(g);
      speed = 1;
      paused = !!kept && g.phase === 'wave'; // a moment to look around first
      ui.placing = null;
      ui.selected = null;
      if (!kept) recordStat(GAME_ID, 'Games played');
      friends.playing(true);
      buildScreen();
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }

    function buildScreen() {
      wrap.innerHTML = `
        <div class="td-top">
          <button class="td-x" data-b="menu" title="Menu">✕</button>
          <div class="td-stat" title="Orbs left"><span class="td-orb"></span><b data-h="orbs"></b></div>
          <div class="td-stat" title="Coins">🪙<b data-h="coins"></b></div>
          <div class="td-stat" title="Wave">🌊<b data-h="wave"></b></div>
          <div class="td-next" data-h="next"></div>
          <div class="td-sp"></div>
          <button class="td-small" data-b="speed" title="Speed (F)"></button>
          <button class="td-small" data-b="pause" title="Pause (P)"></button>
          <button class="td-small" data-b="mute" title="Sound"></button>
        </div>
        <div class="td-stage"><canvas></canvas><div class="td-panel" hidden></div><div class="td-over" hidden></div></div>
        <div class="td-bottom"><div class="td-shop"></div><div class="td-go"><button class="td-wave" data-b="wave"></button><label class="td-auto"><input type="checkbox" data-b="auto"> auto</label></div></div>`;
      stage = wrap.querySelector('.td-stage')!;
      canvas = stage.querySelector('canvas')!;
      ctx = canvas.getContext('2d')!;
      panel = stage.querySelector('.td-panel')!;
      hud = {};
      wrap.querySelectorAll<HTMLElement>('[data-h]').forEach((e) => (hud[e.dataset.h!] = e));
      const shop = wrap.querySelector('.td-shop')!;
      shopBtns = {};
      for (const d of TOWERS) {
        const b = h('button', 'td-buy');
        b.innerHTML = `<img src="${icons[d.id]}" alt=""><span>${d.name}</span><small>🪙${d.cost}</small><kbd>${d.key}</kbd>`;
        b.title = d.blurb;
        b.onclick = () => pickTower(d.id);
        shop.appendChild(b);
        shopBtns[d.id] = b;
      }
      waveBtn = wrap.querySelector('[data-b=wave]')!;
      waveBtn.onclick = () => nextWave();
      const auto = wrap.querySelector<HTMLInputElement>('[data-b=auto]')!;
      auto.checked = autoWave;
      auto.onchange = () => (autoWave = auto.checked);
      wrap.querySelector<HTMLButtonElement>('[data-b=menu]')!.onclick = () => askQuit();
      wrap.querySelector<HTMLButtonElement>('[data-b=speed]')!.onclick = () => toggleSpeed();
      wrap.querySelector<HTMLButtonElement>('[data-b=pause]')!.onclick = () => togglePause();
      wrap.querySelector<HTMLButtonElement>('[data-b=mute]')!.onclick = () => {
        setMuted(!isMuted());
        refreshButtons();
      };
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointerleave', () => {
        if (!touchPreview) ui.hover = null;
      });
      canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        ui.placing = null;
        ui.selected = null;
        refreshPanel();
      });
      resize();
      refreshButtons();
      refreshHud();
    }

    function resize() {
      if (!g || !canvas) return;
      const r = stage.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const s = Math.min(r.width / WORLD_W, r.height / WORLD_H);
      const w = WORLD_W * s;
      const hh = WORLD_H * s;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${hh}px`;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hh * dpr);
      view = { s: s * dpr, ox: 0, oy: 0 };
    }

    function tileAt(e: PointerEvent) {
      const r = canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * WORLD_W;
      const y = ((e.clientY - r.top) / r.height) * WORLD_H;
      point = { x, y };
      return { x, y, col: Math.floor(x / TILE), row: Math.floor(y / TILE) };
    }

    function onMove(e: PointerEvent) {
      if (e.pointerType !== 'mouse') return;
      const p = tileAt(e);
      ui.hover = { col: p.col, row: p.row };
    }

    function onDown(e: PointerEvent) {
      if (!g) return;
      unlockAudio();
      e.preventDefault();
      if (e.button === 2) return;
      const p = tileAt(e);
      ui.hover = { col: p.col, row: p.row };
      if (ui.placing) {
        const touch = e.pointerType !== 'mouse';
        if (touch && (!touchPreview || touchPreview.col !== p.col || touchPreview.row !== p.row)) {
          touchPreview = { col: p.col, row: p.row };
          return;
        }
        touchPreview = null;
        if (g.build(ui.placing, p.col, p.row)) {
          // Keep placing the same tower with Shift on a computer; otherwise stop.
          if (!e.shiftKey || g.coins < TOWER[ui.placing].cost) ui.placing = null;
          refreshButtons();
        }
        return;
      }
      const t = g.towers.find((t) => t.col === p.col && t.row === p.row) ?? null;
      ui.selected = t;
      refreshPanel();
    }

    function pickTower(id: TowerId) {
      if (!g) return;
      unlockAudio();
      ui.selected = null;
      touchPreview = null;
      ui.placing = ui.placing === id ? null : id;
      refreshPanel();
      refreshButtons();
    }

    function nextWave() {
      if (!g || g.phase === 'won' || g.phase === 'lost') return;
      unlockAudio();
      g.startWave();
      refreshButtons();
    }

    function toggleSpeed() {
      speed = speed === 1 ? 2 : speed === 2 ? 3 : 1;
      refreshButtons();
    }
    function togglePause() {
      paused = !paused;
      refreshButtons();
    }

    function refreshButtons() {
      if (!g) return;
      wrap.querySelector('[data-b=speed]')!.textContent = `${speed}×`;
      wrap.querySelector('[data-b=pause]')!.textContent = paused ? '▶' : 'II';
      wrap.querySelector('[data-b=mute]')!.textContent = isMuted() ? '🔇' : '🔊';
      for (const d of TOWERS) {
        const b = shopBtns[d.id]!;
        b.classList.toggle('on', ui.placing === d.id);
        b.disabled = g.coins < d.cost || g.phase === 'lost';
      }
      const done = g.phase === 'won' || g.phase === 'lost';
      waveBtn.disabled = done || (g.phase === 'wave' && g.wave >= LAST_WAVE && !g.endless);
      waveBtn.innerHTML = g.phase === 'wave' ? `Next wave<small>early: +🪙10</small>` : `Start wave ${g.wave + 1}`;
    }

    function refreshHud() {
      if (!g) return;
      hud.orbs.textContent = `${g.orbsLeft()}`;
      hud.coins.textContent = `${Math.floor(g.coins)}`;
      hud.wave.textContent = g.endless ? `${g.wave}` : `${g.wave}/${LAST_WAVE}`;
      // What's coming next.
      if (g.phase === 'build' && !g.endless && g.wave < LAST_WAVE) {
        const kinds = waveGroups(g.wave + 1).map((x) => ENEMIES[x.type].name.split(' ').pop());
        hud.next.textContent = `Next: ${[...new Set(kinds)].join(', ')}`;
      } else hud.next.textContent = '';
      for (const d of TOWERS) shopBtns[d.id]!.disabled = g.coins < d.cost || g.phase === 'lost';
      if (ui.selected) refreshPanelCosts();
    }

    function refreshPanel() {
      if (!g) return;
      const t = ui.selected;
      if (!t) {
        panel.hidden = true;
        return;
      }
      const d = TOWER[t.type];
      const L = towerStats(t.type, t.level);
      const N = t.level < 2 ? d.levels[t.level + 1] : null;
      const stat = (label: string, a: number | string, b?: number | string) =>
        `<div><span>${label}</span><b>${a}${b !== undefined && b !== a ? ` <em>→ ${b}</em>` : ''}</b></div>`;
      let rows = '';
      if (t.type === 'magnet') rows += stat('Orbs per pull', L.extra, N?.extra) + stat('Every', `${L.rate}s`, N ? `${N.rate}s` : undefined);
      else if (t.type === 'inferno') rows += stat('Heat', `${L.dmg}→${L.extra}/s`, N ? `${N.dmg}→${N.extra}/s` : undefined);
      else if (t.type === 'frost') rows += stat('Slow', `${Math.round(L.extra * 100)}%`, N ? `${Math.round(N.extra * 100)}%` : undefined);
      else rows += stat('Damage', L.dmg, N?.dmg) + stat('Every', `${L.rate}s`, N ? `${N.rate}s` : undefined);
      if (t.type === 'tesla') rows += stat('Jumps', L.extra, N?.extra);
      if (t.type === 'comet' || t.type === 'meteor') rows += stat('Blast', L.extra, N?.extra);
      rows += stat('Range', L.range, N?.range);
      panel.innerHTML = `
        <div class="td-ph"><img src="${icons[t.type]}" alt=""><div><b>${d.name}</b><small>${'★'.repeat(t.level + 1)}${'☆'.repeat(2 - t.level)} level ${t.level + 1}</small></div><button class="td-px" data-b="close">✕</button></div>
        <div class="td-rows">${rows}</div>
        <div class="td-pb"><button class="td-up" data-b="up"></button><button class="td-sell" data-b="sell"></button></div>`;
      panel.querySelector<HTMLButtonElement>('[data-b=close]')!.onclick = () => {
        ui.selected = null;
        refreshPanel();
      };
      panel.querySelector<HTMLButtonElement>('[data-b=up]')!.onclick = () => upgradeSelected();
      panel.querySelector<HTMLButtonElement>('[data-b=sell]')!.onclick = () => sellSelected();
      panel.hidden = false;
      refreshPanelCosts();
    }

    function refreshPanelCosts() {
      if (!g || !ui.selected || panel.hidden) return;
      const t = ui.selected;
      const up = panel.querySelector<HTMLButtonElement>('[data-b=up]');
      const sell = panel.querySelector<HTMLButtonElement>('[data-b=sell]');
      if (!up || !sell) return;
      const c = g.upgradeCost(t);
      up.textContent = t.level >= 2 ? 'Max level' : `Upgrade 🪙${c}`;
      up.disabled = t.level >= 2 || g.coins < c;
      sell.textContent = `Sell 🪙${g.sellValue(t)}`;
    }

    function upgradeSelected() {
      if (!g || !ui.selected) return;
      if (g.upgrade(ui.selected)) refreshPanel();
    }
    function sellSelected() {
      if (!g || !ui.selected) return;
      g.sell(ui.selected);
      ui.selected = null;
      refreshPanel();
    }

    function overlay(html: string, buttons: [string, () => void, string?][]) {
      const o = stage.querySelector<HTMLDivElement>('.td-over')!;
      o.innerHTML = `<div class="td-box">${html}<div class="td-btns"></div></div>`;
      const bx = o.querySelector('.td-btns')!;
      for (const [label, fn, cls] of buttons) {
        const b = h('button', `td-btn ${cls ?? ''}`, label);
        b.onclick = () => {
          o.hidden = true;
          fn();
        };
        bx.appendChild(b);
      }
      o.hidden = false;
    }

    function askQuit() {
      if (!g) return;
      const wasPaused = paused;
      paused = true;
      refreshButtons();
      overlay(`<h2>Paused</h2><p>Wave ${g.wave}, ${g.orbsLeft()} orbs left.</p>`, [
        [
          'Keep playing',
          () => {
            paused = wasPaused;
            refreshButtons();
          },
          'go',
        ],
        ['Restart map', () => g && start(g.map)],
        ['Pick another map', () => title()],
        ['Back to games', () => onExit()],
      ]);
    }

    function onEvent(e: 'cleared' | 'won' | 'lost') {
      if (!g) return;
      const m = g.map;
      const reached = e === 'lost' ? g.wave - 1 : g.wave;
      if (reached > load(bestKey(m.id))) save(bestKey(m.id), reached);
      recordBest(GAME_ID, 'Best wave', reached);
      if (e === 'cleared') {
        if (autoWave) autoTimer = 2;
        friends.send('cleared', g.wave);
        refreshButtons();
        return;
      }
      roundOver(e === 'won');
      if (e === 'won') {
        save(winKey(m.id), 1);
        recordStat(GAME_ID, 'Wins');
        overlay(`<h2>🏆 You saved the orbs!</h2><p>All ${LAST_WAVE} waves beaten on ${m.name} with ${g.orbsLeft()} of ${ORBS} orbs left.</p>`, [
          [
            'Keep going (endless)',
            () => {
              if (!g) return;
              g.endless = true;
              g.phase = 'build';
              refreshButtons();
            },
            'go',
          ],
          ['Pick another map', () => title()],
        ]);
      } else {
        friends.playing(false);
        overlay(`<h2>The thieves got every orb!</h2><p>You made it through ${reached} wave${reached === 1 ? '' : 's'} on ${m.name}.</p>`, [
          ['Try again', () => g && start(g.map), 'go'],
          ['Pick another map', () => title()],
        ]);
      }
      remember();
      refreshButtons();
    }

    let hudT = 0;
    function loop(now: number) {
      raf = requestAnimationFrame(loop);
      if (!g || !bg) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused) {
        // Small fixed steps so fast speeds stay accurate.
        const steps = speed * 2;
        for (let i = 0; i < steps; i++) g.update(dt / 2);
        if (autoTimer > 0) {
          autoTimer -= dt * speed;
          if (autoTimer <= 0 && autoWave && g.phase === 'build') nextWave();
        }
      }
      if (ui.selected && !g.towers.includes(ui.selected)) {
        ui.selected = null;
        refreshPanel();
      }
      ctx.setTransform(view.s, 0, 0, view.s, 0, 0);
      render(ctx, g, bg, ui);
      drawFriends();
      if (paused) {
        ctx.fillStyle = 'rgba(20,10,40,.25)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.1;
        refreshHud();
        if (g.phase === 'build' || g.phase === 'wave') refreshButtonsLight();
      }
    }

    let lastPhase = '';
    function refreshButtonsLight() {
      if (!g) return;
      const key = `${g.phase}${g.wave}`;
      if (key !== lastPhase) {
        lastPhase = key;
        refreshButtons();
      }
    }

    function stop() {
      cancelAnimationFrame(raf);
    }

    function onKey(e: KeyboardEvent) {
      if (!g || !canvas) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key;
      const tower = TOWERS.find((t) => t.key === k);
      if (tower) pickTower(tower.id);
      else if (k === ' ') {
        e.preventDefault();
        nextWave();
      } else if (k === 'Escape') {
        if (ui.placing || ui.selected) {
          ui.placing = null;
          ui.selected = null;
          refreshPanel();
          refreshButtons();
        } else askQuit();
      } else if (k === 'u' || k === 'U') upgradeSelected();
      else if (k === 'Delete' || k === 'Backspace') sellSelected();
      else if (k === 'f' || k === 'F') toggleSpeed();
      else if (k === 'p' || k === 'P') togglePause();
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    // Lets the local dev server poke at the game while testing.
    if (import.meta.env.DEV) (window as unknown as { __td: () => Game | null }).__td = () => g;
    title();
    const stopKeep = autoKeep(remember);

    return () => {
      stopKeep();
      stop();
      friends.close();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      root.innerHTML = '';
    };
  },
};

export default game;

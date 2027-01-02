// Lavalanche: a volcano lava factory. Scoop lava from the volcano, hire salamanders, pumps, golems and
// dragons that make lava for you, buy upgrades, catch flying lava bombs, then set off a Mega Eruption
// to start again with obsidian that makes everything faster. Numbers go up!
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { clicker } from '../../hub/mods/clicker';
import {
  BOMB_MAX_GAP, BOMB_MIN_GAP, ERUPT_MIN, OBSIDIAN_BONUS, PERKS, STAGES, UPGRADES, WORKERS, type WorkerId,
} from './data';
import { Game, costOf, fmt, type BuyAmount, type SaveData } from './game';
import { Scene } from './render';
import { isMuted, setMuted, sfx } from './audio';

const GAME_ID = 'lavalanche';
const SAVE_KEY = 'lavalanche-save-v1';
const MUTE_KEY = 'lavalanche-muted';
const AMOUNTS: BuyAmount[] = [1, 10, 100, 'max'];

function readSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const s = raw ? (JSON.parse(raw) as SaveData) : null;
    return s && s.v === 1 ? s : null;
  } catch {
    return null;
  }
}

function fmtTime(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m` : `${Math.floor(sec)}s`;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Lavalanche';
    try { setMuted(localStorage.getItem(MUTE_KEY) === '1'); } catch { /* ignore */ }
    const loaded = readSave();
    const g = new Game(loaded);
    g.onEvent = (n) => sfx(n);

    root.innerHTML = `
      <div class="lv" tabindex="0">
        <div class="lv-stage">
          <canvas class="lv-canvas"></canvas>
          <div class="lv-hud">
            <div class="lv-top">
              <button class="lv-ib" data-b="exit" title="Back to games">✕</button>
              <div class="lv-money"><span class="lv-lava">0</span> <small>lava</small></div>
              <button class="lv-ib" data-b="mute" title="Sound"></button>
            </div>
            <div class="lv-lps"></div>
            <div class="lv-stage-name"></div>
            <div class="lv-frenzy" hidden></div>
          </div>
          <div class="lv-tip"></div>
        </div>
        <div class="lv-panel">
          <div class="lv-tabs">
            <button data-tab="workers" class="on">Workers</button>
            <button data-tab="upgrades">Upgrades <span class="lv-badge" hidden></span></button>
            <button data-tab="erupt">🌋 Eruption <span class="lv-badge lv-erupt-badge" hidden>!</span></button>
          </div>
          <div class="lv-amounts">
            <span>Buy</span>${AMOUNTS.map((a) => `<button data-amt="${a}">${a === 'max' ? 'Max' : '×' + a}</button>`).join('')}
            <small>Shift-click buys max</small>
          </div>
          <div class="lv-list lv-workers"></div>
          <div class="lv-list lv-upgrades" hidden></div>
          <div class="lv-list lv-erupt" hidden></div>
        </div>
        <div class="lv-modal" hidden></div>
      </div>`;
    const el = root.querySelector<HTMLDivElement>('.lv')!;
    const $ = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.lv-canvas');
    const scene = new Scene(canvas);
    const lavaEl = $('.lv-lava'), lpsEl = $('.lv-lps'), stageEl = $('.lv-stage-name'), frenzyEl = $('.lv-frenzy'), tipEl = $('.lv-tip');
    const workersEl = $('.lv-workers'), upgradesEl = $('.lv-upgrades'), eruptEl = $('.lv-erupt'), badgeEl = $('.lv-badge'), eruptBadge = $('.lv-erupt-badge'), modal = $('.lv-modal');
    const amountsEl = $('.lv-amounts');

    let tab: 'workers' | 'upgrades' | 'erupt' = 'workers';
    let amount: BuyAmount = 1;
    let shift = false;
    let bombIn = BOMB_MIN_GAP * 0.5;
    let lastStage = g.stage();
    let fingerAcc = 0;

    const boost = clicker({
      stage: canvas.parentElement!, thing: 'lava', raider: { name: 'Ice golem', skin: '#a8dcff', shirt: '#5a9ae0', legs: '#2f5f9a' },
      have: () => g.s.lava, made: () => g.s.allLava, perSec: () => g.lps(), perTap: () => g.clickValue(),
      earn: (n) => g.earn(n), lose: (n) => { g.s.lava = Math.max(0, g.s.lava - n); },
      tap: () => { const c = scene.crater(g); scoopAt(c.x + (Math.random() - 0.5) * c.base, c.y + (scene.ground - c.y) * (0.3 + Math.random() * 0.5)); },
      fmt: (n) => fmt(n), changed: () => drawPanel(),
      gifts: {
        money: 'lava', fmt: (n) => `🔥 ${fmt(n)}`, have: () => g.s.lava, addMoney: (n) => { g.s.lava = Math.max(0, g.s.lava + n); }, perSec: () => g.lps(),
        things: WORKERS.map((w) => ({ id: w.id, name: w.name, icon: w.icon, own: () => g.s.owned[w.id], add: (n) => { g.s.owned[w.id] = Math.max(0, g.s.owned[w.id] + n); } })),
        upgrades: UPGRADES, hasUpgrade: (id) => g.has(id),
        facts: () => [['🌋 Mega Eruptions', fmt(g.s.eruptions)], ['🖤 Obsidian', fmt(g.s.obsidian)], ['Volcano', STAGES[g.stage()].name], ['Lava made ever', fmt(g.s.allLava)]],
        changed: () => { drawPanel(); save(); },
      },
    });
    g.income = boost.income;
    g.tapPower = boost.tapPower;

    // ---------- saving ----------
    function save() {
      g.s.savedAt = Date.now();
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(g.s)); } catch { /* full */ }
      recordBest(GAME_ID, 'Most lava per second', Math.floor(g.lps(false)));
    }

    // ---------- workers list (rows built once, updated in place so clicks never land on a replaced button) ----------
    const rows = new Map<WorkerId, HTMLButtonElement>();
    for (const w of WORKERS) {
      const b = document.createElement('button');
      b.className = 'lv-row';
      b.dataset.worker = w.id;
      b.innerHTML = `<span class="lv-icon">${w.icon}</span>
        <span class="lv-mid"><b class="lv-name"></b><small class="lv-sub"></small></span>
        <span class="lv-right"><span class="lv-cost"></span><span class="lv-owned"></span></span>`;
      workersEl.appendChild(b);
      rows.set(w.id, b);
    }
    function workerVisible(i: number) {
      if (i === 0) return true;
      const w = WORKERS[i];
      return g.s.owned[w.id] > 0 || g.s.runLava >= w.cost * 0.4 || g.s.owned[WORKERS[i - 1].id] > 0;
    }
    function drawWorkers() {
      const amt: BuyAmount = shift ? 'max' : amount;
      let lastShown = -1;
      WORKERS.forEach((w, i) => {
        const row = rows.get(w.id)!;
        const vis = workerVisible(i);
        const peek = !vis && i === lastShown + 1;
        row.hidden = !vis && !peek;
        if (vis) lastShown = i;
        row.classList.toggle('lv-locked', peek);
        const owned = g.s.owned[w.id];
        const n = g.buyCount(w.id, amt);
        const cost = costOf(w.id, owned, n);
        const can = !peek && cost <= g.s.lava && (amt !== 'max' || n > 0);
        row.classList.toggle('can', can);
        row.disabled = peek;
        set(row, '.lv-name', peek ? '???' : w.name);
        set(row, '.lv-sub', peek ? `Make ${fmt(w.cost * 0.4)} lava to see it` : owned
          ? `${fmt(g.workerLps(w.id) / owned)}/s each · ${fmt(g.workerLps(w.id))}/s total`
          : `${w.blurb} ${fmt(w.lps * g.workerMult(w.id) * g.globalMult())}/s each`);
        set(row, '.lv-cost', peek ? '' : `🔥 ${fmt(cost)}${n > 1 ? ` <small>(×${n})</small>` : ''}`);
        set(row, '.lv-owned', peek ? '' : String(owned));
      });
    }
    function set(parent: HTMLElement, sel: string, html: string) {
      const e = parent.querySelector<HTMLElement>(sel)!;
      if (e.innerHTML !== html) e.innerHTML = html;
    }

    // ---------- upgrades list (rebuilt only when the set of upgrades changes) ----------
    let upKey = '';
    function drawUpgrades() {
      const list = g.shopUpgrades();
      const key = list.map((u) => u.id).join(',');
      if (key !== upKey) {
        upKey = key;
        upgradesEl.innerHTML = (list.length ? `<button class="lv-buyall" data-b="buyall">Buy every upgrade I can afford</button>` : '') +
          (list.map((u) => `
          <button class="lv-row lv-up" data-up="${u.id}">
            <span class="lv-icon">${u.icon}</span>
            <span class="lv-mid"><b>${u.name}</b><small>${u.desc}</small></span>
            <span class="lv-right"><span class="lv-cost">🔥 ${fmt(u.cost)}</span></span>
          </button>`).join('') || `<p class="lv-empty">No upgrades right now. Buy more workers and make more lava to find new ones!</p>`);
      }
      let can = 0;
      for (const u of list) {
        const ok = g.s.lava >= u.cost;
        if (ok) can++;
        upgradesEl.querySelector(`[data-up="${u.id}"]`)?.classList.toggle('can', ok);
      }
      upgradesEl.querySelector('.lv-buyall')?.classList.toggle('can', can > 0);
      badgeEl.hidden = can === 0;
      badgeEl.textContent = String(can);
    }

    // ---------- eruption tab ----------
    let eruptKey = '';
    /** Time to erupt: everything would get at least 20% faster, or a perk unlocks. */
    const worthIt = () => g.canErupt() && (g.eruptBoost() >= 1.2 || PERKS.some((p) => p.need > g.s.obsidian && p.need <= g.s.obsidian + g.eruptGain()));
    const faster = () => `${Math.max(1, Math.round((g.eruptBoost() - 1) * 100))}% faster`;
    function drawErupt() {
      const gain = g.eruptGain();
      const ready = g.canErupt();
      const need = Math.max(0, ERUPT_MIN - g.s.runLava);
      eruptBadge.hidden = !worthIt();
      const key = [g.s.obsidian, gain, worthIt(), ready, need > 0 ? fmt(need) : '', g.s.eruptions].join('|');
      if (key === eruptKey) return;
      eruptKey = key;
      eruptEl.innerHTML = `
        <div class="lv-obs">
          <div class="lv-obs-big">🖤 ${fmt(g.s.obsidian)} <small>obsidian</small></div>
          <div>Everything makes <b>+${fmt(g.s.obsidian * OBSIDIAN_BONUS * 100)}%</b> lava</div>
          ${g.s.eruptions ? `<div class="lv-dim">Mega Eruptions so far: ${g.s.eruptions}</div>` : ''}
        </div>
        <p class="lv-good">${ready ? `👍 <b>Starting over is how you get rich!</b> Erupt now and everything goes <b>${faster()}</b>, forever.${worthIt() ? '' : ' It gets even better if you wait a little.'}`
          : '👍 <b>An eruption is a good thing!</b> You start over, but much faster each time.'}</p>
        <p>A <b>Mega Eruption</b> blows the whole volcano up! You trade your lava, workers and upgrades for
        <b>obsidian</b>, which you never lose. Each obsidian makes everything ${OBSIDIAN_BONUS * 100}% faster, forever.</p>
        <button class="lv-big-btn ${ready ? 'can' : ''}" data-b="erupt" ${ready ? '' : 'disabled'}>
          🌋 MEGA ERUPTION ${ready ? `<small>Get ${fmt(gain)} obsidian</small>` : need > 0
            ? `<small>Make ${fmt(need)} more lava this run</small>` : `<small>Make more lava to get your next obsidian</small>`}
        </button>
        <h3>Perks you keep forever</h3>
        ${PERKS.map((p) => {
          const on = g.s.obsidian >= p.need;
          return `<div class="lv-perk ${on ? 'on' : ''}"><span class="lv-icon">${p.icon}</span>
            <span class="lv-mid"><b>${p.name}</b><small>${p.desc}</small></span>
            <span class="lv-right">${on ? '✅' : `🖤 ${p.need}`}</span></div>`;
        }).join('')}`;
    }

    function drawHud() {
      lavaEl.textContent = fmt(g.s.lava);
      lpsEl.textContent = `🔥 ${fmt(g.lps())} lava per second · ${fmt(g.clickValue())} per scoop`;
      stageEl.textContent = `🌋 ${STAGES[g.stage()].name}`;
      frenzyEl.hidden = g.s.frenzy <= 0;
      if (g.s.frenzy > 0) frenzyEl.textContent = `🔥 LAVA FRENZY ×7 · ${Math.ceil(g.s.frenzy)}s`;
      const tip = g.s.clicks < 8 ? `${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} the volcano to scoop lava!` : g.totalWorkers() === 0 ? 'Buy a Scoop Salamander. It scoops lava for you!' : worthIt() && tab !== 'erupt' ? `🌋 Ready to erupt! Everything will go ${faster()}` : '';
      tipEl.textContent = tip;
      tipEl.hidden = !tip;
      $<HTMLButtonElement>('[data-b="mute"]').textContent = isMuted() ? '🔇' : '🔊';
      amountsEl.querySelectorAll<HTMLButtonElement>('[data-amt]').forEach((b) =>
        b.classList.toggle('on', String(shift ? 'max' : amount) === b.dataset.amt));
    }

    function drawPanel() {
      drawWorkers();
      drawUpgrades();
      drawErupt();
      drawHud();
    }

    function showTab(t: typeof tab) {
      tab = t;
      el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
      workersEl.hidden = t !== 'workers';
      upgradesEl.hidden = t !== 'upgrades';
      eruptEl.hidden = t !== 'erupt';
      amountsEl.hidden = t !== 'workers';
    }

    function openModal(html: string) {
      modal.innerHTML = `<div class="lv-card">${html}</div>`;
      modal.hidden = false;
    }
    function closeModal() { modal.hidden = true; modal.innerHTML = ''; }

    // ---------- input ----------
    function scoopAt(x: number, y: number) {
      const v = g.scoop();
      boost.tapped();
      sfx('scoop');
      scene.addFloat(x, y - 10, v);
      scene.splash(x, y, 5);
    }
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (scene.hitBomb(x, y)) {
        const p = scene.bombPos(scene.bomb!);
        scene.bomb = null;
        const res = g.catchBomb();
        if (res.kind === 'frenzy') scene.addFloatText(p.x, p.y, 'LAVA FRENZY! ×7');
        else scene.addFloat(p.x, p.y, res.amount, true);
        scene.splash(p.x, p.y, 24);
        scene.shake = 0.5;
        recordStat(GAME_ID, 'Lava bombs caught');
        return;
      }
      scoopAt(x, y);
    });

    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-b],[data-tab],[data-amt],[data-worker],[data-up]');
      if (!b) {
        if (t === modal) closeModal();
        return;
      }
      const max = (e as MouseEvent).shiftKey;
      if (b.dataset.tab) return showTab(b.dataset.tab as typeof tab);
      if (b.dataset.amt) {
        amount = b.dataset.amt === 'max' ? 'max' : (Number(b.dataset.amt) as BuyAmount);
        return drawPanel();
      }
      if (b.dataset.worker) {
        const id = b.dataset.worker as WorkerId;
        if (!g.buyWorker(id, max ? 'max' : amount)) sfx('nope');
        return drawPanel();
      }
      if (b.dataset.up) {
        if (!g.buyUpgrade(b.dataset.up)) sfx('nope');
        return drawPanel();
      }
      switch (b.dataset.b) {
        case 'exit':
          save();
          onExit();
          return;
        case 'mute':
          setMuted(!isMuted());
          try { localStorage.setItem(MUTE_KEY, isMuted() ? '1' : '0'); } catch { /* ignore */ }
          return drawHud();
        case 'buyall':
          if (!g.buyAllUpgrades()) sfx('nope');
          return drawPanel();
        case 'erupt':
          if (!g.canErupt()) return;
          return openModal(`<h2>🌋 Mega Eruption?</h2>
            <p>Good choice! Your next volcano grows <b>${faster()}</b>.</p>
            <p>You trade in your <b>${fmt(g.s.lava)} lava</b>, all your workers and all your upgrades.</p>
            <p>You will get <b>🖤 ${fmt(g.eruptGain())} obsidian</b>, so everything makes
            <b>+${fmt((g.s.obsidian + g.eruptGain()) * OBSIDIAN_BONUS * 100)}%</b> lava from now on.</p>
            <div class="lv-card-btns"><button class="lv-big-btn" data-b="close">Not yet</button>
            <button class="lv-big-btn can" data-b="erupt-yes">BOOM! 🌋</button></div>`);
        case 'erupt-yes': {
          const gain = g.erupt();
          closeModal();
          if (gain) {
            scene.burst(g, 80);
            scene.addFloatText(scene.w / 2, scene.h * 0.35, `+${fmt(gain)} obsidian!`);
            recordStat(GAME_ID, 'Mega eruptions');
            recordBest(GAME_ID, 'Obsidian', g.s.obsidian);
            upKey = '';
            showTab('workers');
            save();
          }
          return drawPanel();
        }
        case 'close':
          return closeModal();
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Shift') { shift = e.type === 'keydown'; drawPanel(); return; }
      if (e.type !== 'keydown') return;
      if (e.key === 'Escape' && !modal.hidden) return closeModal();
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && modal.hidden && !(e.target as HTMLElement).closest('button')) {
        e.preventDefault();
        const c = scene.crater(g);
        scoopAt(c.x + (Math.random() - 0.5) * c.base, c.y + (scene.ground - c.y) * (0.3 + Math.random() * 0.5));
      }
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    const onBlur = () => { shift = false; save(); };
    addEventListener('blur', onBlur);
    const onHide = () => { if (document.hidden) save(); };
    document.addEventListener('visibilitychange', onHide);
    const ro = new ResizeObserver(() => scene.resize());
    ro.observe(canvas);
    scene.resize();

    // ---------- welcome back ----------
    if (loaded) {
      const away = (Date.now() - (loaded.savedAt || Date.now())) / 1000;
      if (away > 60) {
        const made = g.offline(away);
        if (made > 0) {
          openModal(`<h2>🌋 Welcome back!</h2>
            <p>You were away for <b>${fmtTime(away)}</b>.</p>
            <p>Your workers made <b>🔥 ${fmt(made)} lava</b> while you were gone${g.perk('nap') ? '' : ' (half speed, up to 8 hours)'}.</p>
            <div class="lv-card-btns"><button class="lv-big-btn can" data-b="close">Yay!</button></div>`);
        }
      }
    }

    // ---------- loop ----------
    let raf = 0, last = performance.now(), panelAt = 0, saveAt = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      g.tick(dt);
      if (modal.hidden) boost.step(dt);
      if (g.perk('fingers')) {
        fingerAcc += dt * 5;
        while (fingerAcc >= 1) {
          fingerAcc--;
          const v = g.scoop();
          if (Math.random() < 0.4) {
            const c = scene.crater(g);
            scene.addFloat(c.x + (Math.random() - 0.5) * c.base, c.y + (scene.ground - c.y) * 0.6, v);
          }
        }
      }
      bombIn -= dt * (g.perk('magnet') ? 2 : 1);
      if (bombIn <= 0 && !scene.bomb) {
        scene.launchBomb();
        sfx('whoosh');
        bombIn = BOMB_MIN_GAP + Math.random() * (BOMB_MAX_GAP - BOMB_MIN_GAP);
      }
      const st = g.stage();
      if (st > lastStage) {
        scene.burst(g, 40);
        scene.addFloatText(scene.w / 2, scene.h * 0.3, `Your volcano is now a ${STAGES[st].name}!`);
        sfx('upgrade');
      }
      lastStage = st;
      scene.update(g, dt);
      scene.draw(g);
      if (now - panelAt > 150) { panelAt = now; drawPanel(); }
      if (now - saveAt > 10_000) { saveAt = now; save(); }
    }
    drawPanel();
    showTab('workers');
    raf = requestAnimationFrame(frame);
    el.focus();
    if (import.meta.env.DEV) (window as unknown as { __lv: Game }).__lv = g;

    return () => {
      save();
      boost.stop();
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHide);
      root.innerHTML = '';
    };
  },
};
export default game;

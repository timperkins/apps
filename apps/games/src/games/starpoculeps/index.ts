// Starpoculeps: a space asteroid-mining idle game (original code and art, all drawn in code).
// Tap the asteroid for $, buy a fleet of mining machines that mine for you, upgrade them, fly to richer sectors,
// and build the Golden Asteroid. Warp to start over with Stardust that makes everything faster.
import './style.css';
import type { GameModule } from '../types';
import { recordBest } from '../../hub/account';
import { gameEvent, modOn } from '../../hub/mods/state';
import { clicker } from '../../hub/mods/clicker';
import { GOLDEN, LUCKY_RATE, ROCK_HP, MACHINES, SECTORS, STARDUST_BONUS, WARP_MIN, fmt, money } from './data';
import * as G from './game';
import { Scene, drawMachine } from './render';
import { PARTS, PART_MAX, RW, Run, TIERS, TIER_COLORS, drawRun, drawShipPicture } from './run';

const GAME_ID = 'starpoculeps';
const SAVE_KEY = 'starpoculeps-save-v1';
const MUTE_KEY = 'starpoculeps-muted';

function load(): G.Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return G.clean(raw ? (JSON.parse(raw) as Partial<G.Save>) : null);
  } catch {
    return G.fresh();
  }
}

// ---------- sound: tiny Web Audio blips, no files ----------
let actx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* private mode */
}
function unlockAudio() {
  if (!actx) {
    try {
      actx = new AudioContext();
    } catch {
      return;
    }
  }
  if (actx.state === 'suspended') void actx.resume();
}
function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!actx || muted) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function noise(dur: number, vol: number) {
  if (!actx || muted) return;
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = actx.createBufferSource();
  const g = actx.createGain();
  g.gain.value = vol;
  src.buffer = buf;
  src.connect(g).connect(actx.destination);
  src.start();
}
const sfx = {
  /** Owen's page: a meatier rock "thunk" that climbs in pitch as the asteroid gets close to breaking. */
  tap: (hpLeft: number) => {
    const crack = 1 - hpLeft / ROCK_HP;
    noise(0.05, 0.14);
    tone(150 + crack * 260 + Math.random() * 30, 0.1, 'triangle', 0.16, -90);
    tone(900 + crack * 900, 0.03, 'sine', 0.04);
  },
  boom: () => {
    noise(0.7, 0.4);
    tone(110, 0.5, 'sawtooth', 0.1, -80);
    tone(55, 0.6, 'sine', 0.22, -20);
    [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.14, 'triangle', 0.07, 0, 0.12 + i * 0.05));
  },
  buy: () => { tone(660, 0.08, 'triangle', 0.15); tone(990, 0.12, 'triangle', 0.13, 0, 0.07); },
  upgrade: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, 0, i * 0.07)),
  fly: () => { tone(200, 1.2, 'sawtooth', 0.06, 1400); tone(300, 1.2, 'sine', 0.08, 1800); },
  comet: () => [880, 1175, 1568, 2093].forEach((f, i) => tone(f, 0.18, 'sine', 0.12, 0, i * 0.06)),
  win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.13, 0, i * 0.13)),
  no: () => tone(160, 0.12, 'square', 0.05, -40),
};

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="stp">
      <div class="stp-stage">
        <canvas class="stp-canvas"></canvas>
        <div class="stp-count"><div class="stp-logo">Starpoculeps</div><b>$0</b><small></small><em class="stp-boost" hidden></em></div>
        <div class="stp-top">
          <button data-b="menu" title="Menu">☰</button>
          <button data-b="mute" title="Sound"></button>
          <button data-b="exit" title="Back to games">✕</button>
        </div>
        <div class="stp-sector"></div>
        <button class="stp-blast" data-b="blast"><canvas width="96" height="96"></canvas><span><b>BLAST RUN</b><small>Fly! Beat the dragon!</small></span></button>
        <div class="stp-toast" hidden></div>
      </div>
      <div class="stp-panel">
        <div class="stp-trip"></div>
        <div class="stp-h">Upgrades <button class="stp-all" data-b="all" hidden>Buy all</button></div>
        <div class="stp-ups"></div>
        <div class="stp-h">Fleet
          <span class="stp-amt"><button data-n="1" class="on">×1</button><button data-n="10">×10</button><button data-n="100">×100</button><button data-n="max">MAX</button></span>
        </div>
        <div class="stp-list"></div>
        <p class="stp-hint for-keys">Shift-click buys as many as you can afford.</p>
      </div>
      <div class="stp-run" hidden><canvas></canvas>
        <div class="stp-run-top"><b class="stp-run-hp"></b><span class="stp-run-gems"></span><button data-b="runquit" title="Go home">✕</button></div>
        <div class="stp-run-foe" hidden><small>SPACE DRAGON</small><i><u></u></i></div>
        <button class="stp-nova">💥<em></em></button></div>
      <div class="stp-menu" hidden></div>
    </div>`;
    const el = root.querySelector<HTMLElement>('.stp')!;
    const stage = root.querySelector<HTMLElement>('.stp-stage')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.stp-canvas')!;
    const countB = root.querySelector<HTMLElement>('.stp-count b')!;
    const countS = root.querySelector<HTMLElement>('.stp-count small')!;
    const boostEl = root.querySelector<HTMLElement>('.stp-boost')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const sectorEl = root.querySelector<HTMLElement>('.stp-sector')!;
    const toastEl = root.querySelector<HTMLElement>('.stp-toast')!;
    const tripEl = root.querySelector<HTMLElement>('.stp-trip')!;
    const upsEl = root.querySelector<HTMLElement>('.stp-ups')!;
    const allBtn = root.querySelector<HTMLButtonElement>('.stp-all')!;
    const listEl = root.querySelector<HTMLElement>('.stp-list')!;
    const menuEl = root.querySelector<HTMLElement>('.stp-menu')!;

    const scene = new Scene(canvas);
    let S = load();
    let amount: number | 'max' = 1;
    let frenzyT = 0, stormT = 0;
    /** Lucky Star makes comets come 20% more often. */
    const cometGap = (min: number, spread: number) => (min + Math.random() * spread) / (G.has(S, 'lucky') ? LUCKY_RATE : 1);
    let cometT = cometGap(40, 40);
    /** How long the comet on screen has been flying (Auto Click waits a moment so you can see it). */
    let cometAge = 0;
    let hacking = false;
    let stopped = false, raf = 0, last = performance.now();
    let saveT = 0, bestT = 0, uiT = 0;
    let wonShown = S.won;
    const boost = clicker({
      stage, thing: 'space bucks', raider: { name: 'Space pirate', skin: '#7ee08a', shirt: '#7a3fd0', legs: '#2c2050', eyes: '#ff5f5f' },
      have: () => S.money, made: () => S.ever, perSec: () => G.rate(S, frenzy()), perTap: () => G.tapValue(S, frenzy(), storm()),
      earn: (n) => G.earn(S, n), lose: (n) => { S.money = Math.max(0, S.money - n); },
      tap: () => tapAt(scene.cx + (Math.random() - 0.5) * scene.R, scene.cy + (Math.random() - 0.5) * scene.R), fmt: (n) => money(n).replace('$', ''),
      gifts: {
        money: 'space bucks', fmt: (n) => money(n), have: () => S.money, addMoney: (n) => { S.money = Math.max(0, S.money + n); }, perSec: () => G.rate(S, frenzy()),
        things: MACHINES.map((mc, m) => ({ id: mc.id, name: mc.name, icon: () => icon(m), own: () => S.owned[m], add: (n) => { S.owned[m] = Math.max(0, S.owned[m] + n); } })),
        upgrades: G.UPGRADES, hasUpgrade: (id) => G.has(S, id),
        facts: () => [['🌀 Warps', fmt(S.warps)], ['✨ Stardust', fmt(S.stardust)], ['🚀 Sector', SECTORS[S.sector].name], ['⭐ Golden Asteroid', S.golden ? 'Yes!' : 'Not yet'], ['Money made ever', money(S.ever)]],
        changed: () => { refreshUI(); save(); },
      },
    });
    const frenzy = () => (frenzyT > 0 ? 7 : 1) * boost.income();
    const storm = () => (stormT > 0 ? 25 : 1) * boost.tapPower();

    // ---------- money while away ----------
    const away = G.awayEarnings(S);
    S.at = Date.now();
    if (away.amt > 0) G.earn(S, away.amt);

    const save = () => {
      S.at = Date.now();
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(S));
      } catch {
        /* full or private */
      }
    };
    const best = () => {
      recordBest(GAME_ID, 'Most $ mined', Math.floor(S.ever));
      recordBest(GAME_ID, 'Farthest sector', S.sector + 1);
      if (S.stardust) recordBest(GAME_ID, 'Stardust', S.stardust);
    };

    let toastTimer = 0;
    function toast(html: string, ms = 3500) {
      toastEl.innerHTML = html;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => (toastEl.hidden = true), ms);
    }
    toastEl.addEventListener('click', () => (toastEl.hidden = true));

    const setMute = () => (muteBtn.textContent = muted ? '🔇' : '🔊');
    setMute();

    // ---------- shop icons: the same drawings as the ships ----------
    function icon(m: number) {
      const cv = document.createElement('canvas');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = cv.height = 48 * dpr;
      const c = cv.getContext('2d')!;
      c.scale(dpr, dpr);
      c.translate(24, 24);
      drawMachine(c, m, 38, 0.3);
      return cv;
    }

    // machine rows are built once and updated in place, so clicks never land on a row that just got replaced
    const rows = MACHINES.map((mc, m) => {
      const b = document.createElement('button');
      b.className = 'stp-row';
      b.dataset.m = String(m);
      b.innerHTML = `<span class="stp-ic"></span><span class="stp-txt"><b></b><small></small></span><span class="stp-right"><em class="stp-price"></em><i class="stp-own"></i></span>`;
      b.querySelector('.stp-ic')!.appendChild(icon(m));
      b.title = mc.about;
      listEl.appendChild(b);
      return {
        b,
        name: b.querySelector<HTMLElement>('.stp-txt b')!,
        sub: b.querySelector<HTMLElement>('.stp-txt small')!,
        price: b.querySelector<HTMLElement>('.stp-price')!,
        own: b.querySelector<HTMLElement>('.stp-own')!,
      };
    });

    /** A machine shows once you've had half its price, or own the one before it. */
    const seen = (m: number) => m === 0 || S.owned[m] > 0 || S.owned[m - 1] > 0 || S.run >= MACHINES[m].cost * 0.5;

    function refreshRows() {
      rows.forEach((r, m) => {
        const show = seen(m);
        const firstHidden = !show && (m === 0 || seen(m - 1));
        r.b.hidden = !show && !firstHidden;
        if (!show) {
          r.b.classList.add('locked');
          r.name.textContent = '???';
          r.sub.textContent = `Costs ${money(MACHINES[m].cost)}`;
          r.price.textContent = '';
          r.own.textContent = '';
          return;
        }
        r.b.classList.remove('locked');
        const n = amount === 'max' ? Math.max(1, G.maxAfford(S, m)) : amount;
        const p = G.priceOf(m, S.owned[m], n);
        r.name.textContent = MACHINES[m].name;
        r.sub.textContent = `+${money(G.machineRate(S, m, frenzy()), true)}/s each`;
        r.price.textContent = (n > 1 ? `×${n} ` : '') + money(p);
        r.own.textContent = S.owned[m] ? String(S.owned[m]) : '';
        r.b.classList.toggle('poor', p > S.money);
      });
    }

    let upsKey = '';
    function refreshUps() {
      const list = G.shopUpgrades(S);
      const shown = list.slice(0, 8);
      const key = 'k:' + shown.map((u) => u.id).join(','); // never '' so resetting upsKey always redraws
      if (key !== upsKey) {
        upsKey = key;
        upsEl.innerHTML = shown.length
          ? shown
              .map((u) => `<button class="stp-up" data-u="${u.id}" title="${u.about}">
                <span class="stp-uic">${u.icon ?? ''}</span>
                <span class="stp-txt"><b>${u.name}</b><small>${u.about}</small></span><em class="stp-price">${money(u.cost)}</em></button>`)
              .join('')
          : `<p class="stp-none">Buy more machines to find upgrades.</p>`;
        upsEl.querySelectorAll<HTMLElement>('.stp-up').forEach((b) => {
          const u = G.UPGRADES.find((x) => x.id === b.dataset.u)!;
          if (u.m >= 0) b.querySelector('.stp-uic')!.appendChild(icon(u.m));
        });
      }
      upsEl.querySelectorAll<HTMLButtonElement>('.stp-up').forEach((b) => {
        const u = G.UPGRADES.find((x) => x.id === b.dataset.u)!;
        b.classList.toggle('poor', u.cost > S.money);
      });
      const affordable = list.filter((u) => u.cost <= S.money).length;
      allBtn.hidden = affordable < 2;
      allBtn.textContent = `Buy all (${affordable})`;
    }

    function refreshTrip() {
      const nx = G.nextSector(S);
      let html: string;
      if (nx) {
        const pct = Math.min(100, (S.money / nx.cost) * 100);
        html = `<button class="stp-go ${S.money >= nx.cost ? 'ready' : ''}" data-b="fly">
          <span><b>🚀 Fly to ${nx.name}</b><small>Everything makes ×2 · ${nx.rockName}s</small></span><em>${money(nx.cost)}</em>
          <i style="width:${pct}%"></i></button>`;
      } else if (!S.golden) {
        const pct = Math.min(100, (S.money / GOLDEN) * 100);
        html = `<button class="stp-go gold ${S.money >= GOLDEN ? 'ready' : ''}" data-b="golden">
          <span><b>⭐ Build the Golden Asteroid</b><small>The richest rock in space. Win the game!</small></span><em>${money(GOLDEN)}</em>
          <i style="width:${pct}%"></i></button>`;
      } else {
        html = `<div class="stp-go gold done"><span><b>⭐ You own the Golden Asteroid!</b><small>Everything makes ×3. Warp for Stardust to go even faster.</small></span></div>`;
      }
      const gain = G.warpGain(S);
      if (gain > 0) html += `<button class="stp-warp" data-b="warpask">🌀 Warp: start over for +${fmt(gain)} Stardust</button>`;
      if (tripEl.innerHTML !== html) tripEl.innerHTML = html;
    }

    function refreshTop() {
      countB.textContent = money(S.money);
      countS.textContent = `${money(G.rate(S, frenzy()), true)} per second`;
      const boosts: string[] = [];
      if (frenzyT > 0) boosts.push(`☄️ Comet frenzy ×7 · ${Math.ceil(frenzyT)}s`);
      if (stormT > 0) boosts.push(`👊 Mega taps ×25 · ${Math.ceil(stormT)}s`);
      boostEl.hidden = !boosts.length;
      boostEl.textContent = boosts.join('  ');
      const sec = `${SECTORS[S.sector].name}${S.stardust ? ` · ✨ ${fmt(S.stardust)} Stardust (+${fmt(S.stardust * STARDUST_BONUS * 100)}%)` : ''}`;
      if (sectorEl.textContent !== sec) sectorEl.textContent = sec;
    }

    function refreshUI() {
      refreshTop();
      refreshRows();
      refreshUps();
      refreshTrip();
    }

    // ---------- tapping ----------
    function tapAt(x: number, y: number) {
      unlockAudio();
      if (scene.hitComet(x, y)) return catchComet();
      if (!scene.hitRock(x, y) || scene.arrive < 0.6) return;
      boost.tapped();
      const r = G.tap(S, frenzy(), storm());
      scene.chip(x, y, S.sector, 5);
      scene.float(x + (Math.random() - 0.5) * 30, y - 20, '+' + money(r.gained - (r.broke ? r.gained * 10 / 11 : 0), true), stormT > 0 ? '#ffb0f4' : '#ffe066', 20);
      sfx.tap(S.hp);
      if (r.broke) {
        scene.boom(S.sector, S.golden);
        scene.float(scene.cx, scene.cy - scene.R * 0.3, `CRUNCH! +${money(r.gained)}`, '#7dff8a', 30);
        sfx.boom();
      }
      refreshTop();
    }

    type CometPrize = 'cash' | 'frenzy' | 'storm';
    /** Catches the comet on screen, or (hack mode) gives a comet's prize with no comet. */
    function catchComet(prize?: CometPrize, auto = false) {
      const k = scene.comet ?? { x: scene.cx, y: scene.cy - scene.R };
      scene.comet = null;
      S.comets++;
      sfx.comet();
      const roll = prize === 'cash' ? 0 : prize === 'frenzy' ? 0.5 : prize === 'storm' ? 0.9 : Math.random();
      let text: string;
      if (roll < 0.45) {
        const amt = Math.max(G.rate(S) * 600, G.tapValue(S) * 60, 50);
        G.earn(S, amt);
        text = `Lucky comet! +${money(amt)}`;
      } else if (roll < 0.8) {
        frenzyT = 30;
        text = 'Comet frenzy! Everything ×7 for 30 seconds!';
      } else {
        stormT = 15;
        text = 'Mega taps! Taps ×25 for 15 seconds. Tap tap tap!';
      }
      for (let i = 0; i < 20; i++) scene.chip(k.x, k.y, S.sector, 1);
      scene.float(k.x, k.y, '☄️', '#fff', 34);
      toast(`${auto ? '🤖 Auto Click caught a comet! ' : ''}<b>${text}</b>`);
      refreshUI();
    }

    // ---------- Owen's page: Shift+H hack mode ----------
    function showHack() {
      hacking = true;
      menuEl.innerHTML = `<div class="stp-card stp-hack">
        <h2>🕹️ HACK MODE</h2>
        <p class="stp-dim">Shift+H or Esc to close.</p>
        <div class="stp-hack-btns">
          <button class="stp-btn" data-b="hack-comet">☄️ Send a comet</button>
          <button class="stp-btn" data-b="hack-cash">💰 Lucky comet</button>
          <button class="stp-btn" data-b="hack-frenzy">🔥 Comet frenzy</button>
          <button class="stp-btn" data-b="hack-storm">👊 Mega taps</button>
          <button class="stp-btn" data-b="hack-money">💵 ×10 money</button>
          <button class="stp-btn" data-b="hack-million">💵 +$1 Million</button>
          <button class="stp-btn" data-b="hack-ships">🚀 +10 of every ship</button>
          <button class="stp-btn" data-b="hack-ups">⬆️ Every upgrade free</button>
          <button class="stp-btn" data-b="hack-sector">🌌 Next sector free</button>
          <button class="stp-btn" data-b="hack-stardust">✨ +10 Stardust</button>
        </div>
        <div class="stp-menu-btns"><button class="stp-btn ghost" data-b="close">Close</button></div>
      </div>`;
      menuEl.hidden = false;
    }
    function hack(a: string) {
      if (a === 'comet') {
        menuEl.hidden = true;
        hacking = false;
        if (!scene.comet) { scene.spawnComet(); cometAge = 0; }
        return;
      }
      if (a === 'cash' || a === 'frenzy' || a === 'storm') {
        scene.comet = null;
        catchComet(a);
        return;
      }
      if (a === 'money') G.earn(S, Math.max(S.money * 9, 1000));
      else if (a === 'million') G.earn(S, 1e6);
      else if (a === 'ships') S.owned = S.owned.map((n) => n + 10);
      else if (a === 'ups') {
        S.comets = Math.max(S.comets, 3);
        for (const u of G.UPGRADES) if (!G.has(S, u.id) && u.open(S)) S.ups.push(u.id);
        upsKey = '';
      } else if (a === 'sector') {
        if (G.nextSector(S)) { S.sector++; sfx.fly(); }
      } else if (a === 'stardust') S.stardust += 10;
      toast('<b>🕹️ Hacked!</b>', 1200);
      refreshUI();
    }

    let downId = -1;
    canvas.addEventListener('pointerdown', (e) => {
      if (downId !== -1 && e.pointerType === 'mouse') return;
      downId = e.pointerId;
      const r = canvas.getBoundingClientRect();
      tapAt(e.clientX - r.left, e.clientY - r.top);
    });
    canvas.addEventListener('pointerup', () => (downId = -1));
    canvas.addEventListener('pointercancel', () => (downId = -1));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // ---------- buying ----------
    listEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.stp-row');
      if (!b || b.classList.contains('locked')) return;
      unlockAudio();
      const m = +b.dataset.m!;
      const n = e.shiftKey ? 'max' : amount;
      const got = G.buyMachine(S, m, n);
      if (got) {
        sfx.buy();
        if (got > 1) toast(`Bought ${got} ${MACHINES[m].name}s!`, 1800);
      } else sfx.no();
      refreshUI();
    });
    upsEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.stp-up');
      if (!b) return;
      unlockAudio();
      if (e.shiftKey) return buyAll();
      if (G.buyUpgrade(S, b.dataset.u!)) sfx.upgrade();
      else sfx.no();
      refreshUI();
    });
    function buyAll() {
      const n = G.buyAllUpgrades(S);
      if (n) {
        sfx.upgrade();
        toast(`Bought ${n} upgrades!`, 1800);
      } else sfx.no();
      refreshUI();
    }
    root.querySelectorAll<HTMLButtonElement>('.stp-amt button').forEach((b) =>
      b.addEventListener('click', () => {
        amount = b.dataset.n === 'max' ? 'max' : +b.dataset.n!;
        root.querySelectorAll('.stp-amt button').forEach((x) => x.classList.toggle('on', x === b));
        refreshRows();
      }),
    );

    function fly() {
      const nx = G.nextSector(S);
      if (!nx || !G.flyOn(S)) return sfx.no();
      sfx.fly();
      scene.warpFx = 1;
      scene.boom(S.sector, false);
      toast(`<b>Welcome to ${nx.name}!</b> ${nx.rockName}s are worth twice as much.`);
      save();
      best();
      refreshUI();
    }
    function golden() {
      if (!G.buildGolden(S)) return sfx.no();
      sfx.win();
      scene.boom(S.sector, true);
      save();
      best();
      refreshUI();
      showWin();
    }

    // ---------- Blast Run: fly your own ship ----------
    const runEl = root.querySelector<HTMLElement>('.stp-run')!, runCv = runEl.querySelector('canvas')!, runC = runCv.getContext('2d')!;
    const runHp = runEl.querySelector<HTMLElement>('.stp-run-hp')!, runGems = runEl.querySelector<HTMLElement>('.stp-run-gems')!;
    const foeEl = runEl.querySelector<HTMLElement>('.stp-run-foe')!, foeBar = foeEl.querySelector<HTMLElement>('u')!;
    const novaBtn = runEl.querySelector<HTMLElement>('.stp-nova')!, novaN = novaBtn.querySelector<HTMLElement>('em')!;
    const blastPic = root.querySelector<HTMLCanvasElement>('.stp-blast canvas')!;
    let run: Run | null = null, runScale = 1, runLast = 0;
    const aim = { x: RW / 2, y: 500, nova: false };
    const runKeys = new Set<string>();
    drawShipPicture(blastPic, S.parts);

    function shipCard() {
      return `<canvas class="stp-shippic" width="220" height="220"></canvas>
        <div class="stp-parts">${PARTS.map((p, i) => `<div style="--c:${TIER_COLORS[S.parts[i]]}" title="${p.does}"><span>${p.icon}</span><b>${p.name}</b><small>${S.parts[i] ? TIERS[S.parts[i]] : 'Not found yet'}</small></div>`).join('')}</div>`;
    }
    const drawShipCard = () => { const cv = menuEl.querySelector<HTMLCanvasElement>('.stp-shippic'); if (cv) drawShipPicture(cv, S.parts); };
    function askRun() {
      menuEl.innerHTML = `<div class="stp-card">
        <h2>🚀 Blast Run</h2>
        <p>Fly your own ship! Everything in your fleet flies with you. Blast rocks and aliens, grab gems, then beat the <b>Space Dragon</b> to win a ship part.</p>
        ${shipCard()}
        <p class="stp-dim">Every part level makes everything 10% faster, forever. Dragons beaten: ${S.dragons} · Best score: ${fmt(S.bestRun)}</p>
        <div class="stp-menu-btns"><button class="stp-btn warp" data-b="launch">🚀 Blast off!</button><button class="stp-btn ghost" data-b="close">Not now</button></div>
      </div>`;
      menuEl.hidden = false;
      drawShipCard();
    }
    function sizeRun() {
      const w = runEl.clientWidth || 390, h = runEl.clientHeight || 660, dpr = Math.min(2, window.devicePixelRatio || 1);
      // a tall slice of space in the middle on wide screens, the whole screen on a phone
      const cw = Math.min(w, h * 0.72);
      runCv.style.width = `${cw}px`;
      runCv.width = Math.round(cw * dpr); runCv.height = Math.round(h * dpr);
      runScale = runCv.width / RW;
      if (run) run.h = runCv.height / runScale;
    }
    function launch() {
      menuEl.hidden = true;
      runEl.hidden = false;
      runKeys.clear();
      sizeRun();
      const h = runCv.height / runScale;
      run = new Run({ h, owned: S.owned, parts: S.parts, dragons: S.dragons, mega: modOn('mega'), god: modOn('god') });
      Object.assign(aim, { x: RW / 2, y: h * 0.78, nova: false });
      runLast = 0;
      sfx.fly();
    }
    function endRun() {
      const r = run;
      if (!r) return;
      run = null;
      runEl.hidden = true;
      const won = r.over === 'win';
      const cash = r.got * G.gemValue(S) + (won ? G.dragonValue(S) : 0);
      G.earn(S, cash);
      const newBest = r.score > S.bestRun;
      S.bestRun = Math.max(S.bestRun, r.score);
      let prize = '';
      if (won) {
        S.dragons++;
        gameEvent('win');
        const open = S.parts.map((v, i) => (v < PART_MAX ? i : -1)).filter((i) => i >= 0);
        for (let k = 0; k < (modOn('parts') ? 3 : 1) && open.length; k++) {
          const i = open[Math.floor(Math.random() * open.length)];
          if (S.parts[i] >= PART_MAX) continue;
          S.parts[i]++;
          prize += `<div class="stp-prize" style="--c:${TIER_COLORS[S.parts[i]]}"><span>${PARTS[i].icon}</span><b>${TIERS[S.parts[i]]} ${PARTS[i].name}!</b><small>${PARTS[i].does}</small></div>`;
        }
      }
      recordBest(GAME_ID, 'Best Blast Run score', S.bestRun);
      if (S.dragons) recordBest(GAME_ID, 'Space Dragons beaten', S.dragons);
      drawShipPicture(blastPic, S.parts);
      save();
      menuEl.innerHTML = `<div class="stp-card ${won ? 'win' : ''}">
        <h2>${won ? '🐉 You beat the Space Dragon!' : r.dragon ? 'So close! The dragon got away.' : 'Your ship needs a fix-up!'}</h2>
        ${prize}
        <p>💎 ${r.got} gems${won ? ' and dragon treasure' : ''}: <b>+${money(cash)}</b><br>Score ${fmt(r.score)}${newBest ? ' <b>NEW BEST!</b>' : ''}</p>
        ${won ? shipCard() : '<p class="stp-dim">Tip: keep moving, grab ⚡ for more lasers, and save a 💥 Nova for the dragon.</p>'}
        <div class="stp-menu-btns"><button class="stp-btn warp" data-b="launch">🚀 Fly again</button><button class="stp-btn ghost" data-b="close">Back to mining</button></div>
      </div>`;
      menuEl.hidden = false;
      drawShipCard();
      refreshUI();
    }
    function stepRun(r: Run, dt: number) {
      const k = runKeys, sp = 460 * dt;
      if (k.size) {
        aim.x = Math.max(16, Math.min(RW - 16, aim.x + ((k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)) * sp));
        aim.y = Math.max(60, Math.min(r.h - 24, aim.y + ((k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0)) * sp));
      }
      for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 60) { r.step(Math.min(left, 1 / 60), aim); aim.nova = false; }
      const ev = new Set(r.events);
      r.events.length = 0;
      if (ev.has('shoot')) tone(880, 0.04, 'square', 0.012, -400);
      if (ev.has('boom')) { noise(0.18, 0.12); tone(120, 0.15, 'sawtooth', 0.05, -70); }
      if (ev.has('gem')) tone(1400 + Math.random() * 300, 0.06, 'sine', 0.05);
      if (ev.has('power')) sfx.upgrade();
      if (ev.has('hurt')) { noise(0.3, 0.3); tone(200, 0.3, 'square', 0.1, -150); }
      if (ev.has('nova')) sfx.boom();
      if (ev.has('dragon')) { tone(70, 1.1, 'sawtooth', 0.2, 60); tone(105, 1.1, 'sawtooth', 0.12, -40, 0.1); }
      if (ev.has('win')) sfx.win();
      if (ev.has('lose')) sfx.boom();
      drawRun(runC, r, S.sector, S.parts, runScale);
      const hp = '❤️'.repeat(Math.max(0, r.hearts)) + '🖤'.repeat(Math.max(0, r.maxHearts - r.hearts));
      if (runHp.textContent !== hp) runHp.textContent = hp;
      runGems.textContent = `💎 ${r.got}`;
      const g = r.dragon;
      foeEl.hidden = !g || g.state === 'dead';
      if (g) foeBar.style.width = `${Math.max(0, (g.hp / g.max) * 100)}%`;
      if (novaN.textContent !== String(r.novas)) novaN.textContent = String(r.novas);
      novaBtn.classList.toggle('none', !r.novas);
      if (r.endT > (r.over === 'win' ? 3.6 : 1.8)) endRun();
    }
    // Drag anywhere: the ship moves as much as your finger does, so your finger never hides it. A mouse is followed.
    const drag = { id: -1, x: 0, y: 0 };
    const toRun = (v: number) => (v * (runCv.width / Math.max(1, runCv.clientWidth))) / runScale;
    runEl.addEventListener('pointerdown', (e) => {
      unlockAudio();
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      if (drag.id !== -1 && e.pointerType !== 'mouse') return;
      Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
    });
    runEl.addEventListener('pointermove', (e) => {
      if (!run) return;
      if (e.pointerType === 'mouse') { const b = runCv.getBoundingClientRect(); aim.x = toRun(e.clientX - b.left); aim.y = toRun(e.clientY - b.top); return; }
      if (e.pointerId !== drag.id) return;
      aim.x = Math.max(16, Math.min(RW - 16, aim.x + toRun(e.clientX - drag.x) * 1.25));
      aim.y = Math.max(60, Math.min(run.h - 24, aim.y + toRun(e.clientY - drag.y) * 1.25));
      drag.x = e.clientX; drag.y = e.clientY;
    });
    const dragEnd = (e: PointerEvent) => { if (e.pointerId === drag.id) drag.id = -1; };
    runEl.addEventListener('pointerup', dragEnd);
    runEl.addEventListener('pointercancel', dragEnd);
    novaBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); aim.nova = true; });

    // ---------- menu ----------
    function fmtTime(sec: number) {
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
      return h ? `${h}h ${m}m` : `${m}m`;
    }
    function showMenu() {
      hacking = false;
      const gain = G.warpGain(S);
      const machines = S.owned.reduce((a, b) => a + b, 0);
      menuEl.innerHTML = `<div class="stp-card">
        <h2>Starpoculeps</h2>
        <div class="stp-stats">
          <div><span>Mined this trip</span><b>${money(S.run)}</b></div>
          <div><span>Mined ever</span><b>${money(S.ever)}</b></div>
          <div><span>Machines</span><b>${fmt(machines)}</b></div>
          <div><span>Asteroid taps</span><b>${fmt(S.taps)}</b></div>
          <div><span>Asteroids crunched</span><b>${fmt(S.rocks)}</b></div>
          <div><span>Sector</span><b>${S.sector + 1} of ${SECTORS.length}</b></div>
          <div><span>Stardust</span><b>✨ ${fmt(S.stardust)}</b></div>
          <div><span>Warps</span><b>${fmt(S.warps)}</b></div>
          <div><span>Time played</span><b>${fmtTime(S.time)}</b></div>
        </div>
        <div class="stp-warpbox">
          <b>🌀 Warp</b>
          <p>Start over from the Home Belt with nothing, but keep your Stardust. Each Stardust makes everything 10% faster, forever.</p>
          ${gain > 0
            ? `<button class="stp-btn warp" data-b="warp">Warp now for +${fmt(gain)} Stardust</button>`
            : `<p class="stp-dim">${S.run < WARP_MIN ? `Mine ${money(WARP_MIN)} in one trip to warp.` : 'Mine more to earn your next Stardust.'}</p>`}
        </div>
        <div class="stp-menu-btns">
          <button class="stp-btn" data-b="close">Keep mining</button>
          <button class="stp-btn ghost" data-b="reset">Start over (lose everything)</button>
        </div>
        <p class="stp-dim">Tap the asteroid<span class="for-keys"> · Space taps too (hold it to keep tapping) · F breaks the asteroid · Shift-click buys as many as you can</span> · Catch golden comets! · Your fleet mines at 2/3 speed while you're away (up to 8 hours).</p>
      </div>`;
      menuEl.hidden = false;
    }
    function askWarp() {
      const gain = G.warpGain(S);
      if (gain <= 0) return;
      menuEl.innerHTML = `<div class="stp-card">
        <h2>🌀 Warp?</h2>
        <p>You'll go back to the Home Belt with $0 and no machines or upgrades.</p>
        <p>You'll get <b>+${fmt(gain)} Stardust</b>, so everything will make <b>+${fmt((S.stardust + gain) * STARDUST_BONUS * 100)}%</b> from now on.</p>
        <div class="stp-menu-btns"><button class="stp-btn warp" data-b="warp">Warp!</button><button class="stp-btn ghost" data-b="close">Not yet</button></div>
      </div>`;
      menuEl.hidden = false;
    }
    function doWarp() {
      const gain = G.warp(S);
      if (!gain) return;
      menuEl.hidden = true;
      scene.warpFx = 2;
      scene.boom(0, false);
      sfx.fly();
      toast(`<b>Warp!</b> +${fmt(gain)} Stardust. Everything makes +${fmt(S.stardust * STARDUST_BONUS * 100)}% now.`, 5000);
      upsKey = '';
      save();
      best();
      refreshUI();
    }
    function showWin() {
      wonShown = true;
      menuEl.innerHTML = `<div class="stp-card win">
        <div class="stp-star">⭐</div>
        <h2>You built the Golden Asteroid!</h2>
        <p>The richest rock in all of space is yours, in ${fmtTime(S.time)}. Everything now makes ×3. You beat Starpoculeps!</p>
        <p class="stp-dim">Keep going: warp for Stardust and see how fast you can do it again.</p>
        <div class="stp-menu-btns"><button class="stp-btn" data-b="close">Keep mining</button></div>
      </div>`;
      menuEl.hidden = false;
    }
    let resetAsk = false;
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
      if (!b) return;
      unlockAudio();
      const a = b.dataset.b;
      if (a === 'exit') onExit();
      else if (a === 'blast') askRun();
      else if (a === 'launch') launch();
      else if (a === 'runquit') endRun();
      else if (a === 'menu') showMenu();
      else if (a === 'mute') {
        muted = !muted;
        try {
          localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
        } catch {
          /* ignore */
        }
        setMute();
      } else if (a === 'close') {
        menuEl.hidden = true;
        hacking = false;
        resetAsk = false;
      } else if (a?.startsWith('hack-')) hack(a.slice(5));
      else if (a === 'all') buyAll();
      else if (a === 'fly') fly();
      else if (a === 'golden') golden();
      else if (a === 'warpask') askWarp();
      else if (a === 'warp') doWarp();
      else if (a === 'reset') {
        if (!resetAsk) {
          resetAsk = true;
          b.textContent = 'Really? Tap again to lose everything';
          return;
        }
        resetAsk = false;
        S = G.fresh();
        drawShipPicture(blastPic, S.parts);
        wonShown = false;
        frenzyT = stormT = 0;
        upsKey = '';
        save();
        menuEl.hidden = true;
        refreshUI();
      }
    });

    const HOLD_EVERY = 0.5;
    let spaceHeld = false, holdT = 0;
    /** A tap somewhere on the asteroid, for keys. */
    function keyTap() {
      const a = Math.random() * Math.PI * 2, d = Math.random() * scene.R * 0.6;
      tapAt(scene.cx + Math.cos(a) * d, scene.cy + Math.sin(a) * d);
    }
    const onKey = (e: KeyboardEvent) => {
      if (run) {
        const key = e.key.toLowerCase();
        if (key === 'escape') endRun();
        else if (key === ' ' || key === 'n') { if (!e.repeat) aim.nova = true; }
        else runKeys.add(key);
        if (key.startsWith('arrow') || key === ' ') e.preventDefault();
        return;
      }
      if (e.shiftKey && (e.key === 'H' || e.key === 'h')) {
        e.preventDefault();
        if (hacking && !menuEl.hidden) { menuEl.hidden = true; hacking = false; }
        else showHack();
      } else if (e.key === 'Escape') {
        hacking = false;
        if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
      } else if ((e.key === ' ' || e.key === 'Enter') && menuEl.hidden && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (e.repeat) return;
        keyTap();
        // Owen's page: holding Space keeps tapping, every half second
        if (e.key === ' ') { spaceHeld = true; holdT = HOLD_EVERY; }
      } else if ((e.key === 'f' || e.key === 'F') && !e.shiftKey && menuEl.hidden && !e.repeat) {
        // Owen's page: F breaks the asteroid
        e.preventDefault();
        if (scene.arrive < 0.6) return;
        S.hp = 1;
        keyTap();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      runKeys.delete(e.key.toLowerCase());
      if (e.key === ' ') spaceHeld = false;
    };
    const onBlur = () => { spaceHeld = false; runKeys.clear(); };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKeyUp);
    addEventListener('blur', onBlur);
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onHide);
    const ro = new ResizeObserver(() => {
      const r = stage.getBoundingClientRect();
      scene.resize(r.width, r.height);
      if (run) sizeRun();
    });
    ro.observe(stage);
    const r0 = stage.getBoundingClientRect();
    scene.resize(r0.width || 600, r0.height || 400);

    // ---------- loop ----------
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      G.tick(S, dt, frenzy());
      if (run) {
        stepRun(run, runLast ? dt : 0.016);
        runLast = now;
        raf = requestAnimationFrame(frame);
        return;
      }
      if (menuEl.hidden) boost.step(dt);
      frenzyT = Math.max(0, frenzyT - dt);
      stormT = Math.max(0, stormT - dt);
      if (spaceHeld && menuEl.hidden && (holdT -= dt) <= 0) {
        holdT += HOLD_EVERY;
        keyTap();
      }
      cometT -= dt;
      if (cometT <= 0 && !scene.comet) {
        scene.spawnComet();
        cometAge = 0;
        cometT = cometGap(60, 80);
      }
      if (scene.comet) {
        cometAge += dt;
        if (G.has(S, 'autoclick') && cometAge > 1.2) catchComet(undefined, true);
      }
      scene.update(dt, S.owned, S.sector);
      scene.draw(S.owned, S.sector, S.hp, S.golden, frenzyT > 0);
      uiT -= dt;
      if (uiT <= 0) {
        uiT = 0.2;
        refreshUI();
      } else refreshTop();
      if ((saveT += dt) > 5) {
        saveT = 0;
        save();
      }
      if ((bestT += dt) > 60) {
        bestT = 0;
        best();
      }
      if (S.won && !wonShown) showWin();
      raf = requestAnimationFrame(frame);
    };
    refreshUI();
    if (away.amt > 0) toast(`<b>Welcome back!</b> Your fleet mined ${money(away.amt)} while you were away.`, 6000);
    else if (!S.taps) toast('<b>Tap the asteroid</b> to mine it, then buy a Pebble Drone to mine for you!', 6000);
    raf = requestAnimationFrame(frame);
    el.focus();
    if (import.meta.env.DEV) (window as unknown as { __stp: unknown }).__stp = { scene, get S() { return S; }, get run() { return run; }, aim };

    return () => {
      stopped = true;
      boost.stop();
      cancelAnimationFrame(raf);
      save();
      best();
      clearTimeout(toastTimer);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHide);
      ro.disconnect();
      root.innerHTML = '';
    };
  },
};
export default game;

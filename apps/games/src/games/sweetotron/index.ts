// Sweetotron: a candy factory idle game (original code and art). Crank out candy by hand, buy machines that
// make it on their own, hire gnomes, taste testers and candy bots, and save up to launch the Candy Moon.
// Every machine costs 15% more than the one before. Shift-click (or Max) buys as many as you can afford.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { clicker } from '../../hub/mods/clicker';
import {
  CANDY_MOON, LINES, MAX_BUY, UPGRADES, WORKERS, affordable, crankValue, fmt, fresh, lineIncome, machineIncome, machinePrice, money, priceMany,
  totalIncome, upgradeVisible, workerPrice, type State, type Upgrade, type WorkerId,
} from './data';
import { drawBot, drawCandy, drawGnome, drawMachine, drawTester } from './render';

const GAME_ID = 'sweetotron';
const SAVE_KEY = 'sweetotron-save-v1';
const MUTE_KEY = 'sweetotron-muted';
const N = LINES.length;
/** Offline earnings: half speed, for up to 2 hours. */
const AWAY_RATE = 0.5;
const AWAY_MAX = 2 * 3600;
const RUSH_MULT = 5;
const RUSH_TIME = 20;

function readSave(): State | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const s = raw ? (JSON.parse(raw) as State) : null;
    if (!s || s.v !== 1) return null;
    const f = fresh();
    return { ...f, ...s, machines: LINES.map((_, i) => s.machines?.[i] ?? 0), workers: { ...f.workers, ...s.workers } };
  } catch {
    return null;
  }
}

// ---------- sound ----------
let actx: AudioContext | null = null;
let muted = localStorage.getItem(MUTE_KEY) === '1';
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, slide = 0) {
  if (muted) return;
  try {
    actx ??= new AudioContext();
    if (actx.state === 'suspended') void actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur);
  } catch {
    /* no sound on this device */
  }
}
const sfx = {
  crank: () => tone(520 + Math.random() * 120, 0.08, 'triangle', 0.1, 1.6),
  buy: () => {
    tone(660, 0.08, 'square', 0.06);
    setTimeout(() => tone(990, 0.12, 'square', 0.06), 70);
  },
  nope: () => tone(160, 0.15, 'sawtooth', 0.06, 0.7),
  gold: () => [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.15, 'triangle', 0.09), i * 70)),
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.1), i * 120)),
};

interface Candy {
  x: number; // 0..1 along the belt
  seed: number;
  hop: number; // drops onto the belt from the chute
}
interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
  size: number;
}
interface Walker {
  x: number;
  speed: number;
  step: number;
  hat: string;
}

const HATS = ['#e8303a', '#2fae5a', '#ff9a2a', '#a66bff', '#2f7de0'];

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="sw">
      <div class="sw-stage">
        <canvas class="sw-canvas"></canvas>
        <div class="sw-hud">
          <div class="sw-money"><b>$0</b><span></span></div>
          <div class="sw-btns">
            <button data-b="menu" title="Stats">☰</button>
            <button data-b="mute" title="Sound"></button>
            <button data-b="exit" title="Back to games">✕</button>
          </div>
        </div>
        <div class="sw-rush" hidden></div>
        <div class="sw-toast" hidden></div>
      </div>
      <div class="sw-panel">
        <div class="sw-tabs">
          <button data-tab="machines" class="on">Machines</button>
          <button data-tab="workers">Workers</button>
          <button data-tab="ups">Upgrades <i class="sw-badge" hidden></i></button>
        </div>
        <div class="sw-amt">Buy <button data-n="1" class="on">×1</button><button data-n="10">×10</button><button data-n="max">Max</button><small class="for-keys">Shift-click = Max</small></div>
        <div class="sw-list" data-list="machines"></div>
        <div class="sw-list" data-list="workers" hidden></div>
        <div class="sw-list" data-list="ups" hidden></div>
      </div>
      <div class="sw-over"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.sw')!;
    const stage = root.querySelector<HTMLElement>('.sw-stage')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.sw-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const moneyB = root.querySelector<HTMLElement>('.sw-money b')!;
    const rateEl = root.querySelector<HTMLElement>('.sw-money span')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const rushEl = root.querySelector<HTMLElement>('.sw-rush')!;
    const toastEl = root.querySelector<HTMLElement>('.sw-toast')!;
    const badge = root.querySelector<HTMLElement>('.sw-badge')!;
    const over = root.querySelector<HTMLElement>('.sw-over')!;
    const lists = {
      machines: root.querySelector<HTMLElement>('[data-list="machines"]')!,
      workers: root.querySelector<HTMLElement>('[data-list="workers"]')!,
      ups: root.querySelector<HTMLElement>('[data-list="ups"]')!,
    };

    let S: State = readSave() ?? fresh();
    const hadSave = S.made > 0;
    const boost = clicker({
      stage, thing: 'dollars', raider: { name: 'Candy thief', skin: '#ffd0b0', shirt: '#ff7ab8', legs: '#5a2f8a' },
      have: () => S.money, made: () => S.made, perSec: () => perSec * mult(), perTap: () => crankValue(S, perSec) * mult() * boost.tapPower(),
      earn: (n) => earn(n), lose: (n) => { S.money = Math.max(0, S.money - n); },
      tap: () => crank(0), fmt: (n) => money(n).replace('$', ''),
      gifts: {
        money: 'dollars', fmt: (n) => money(n), have: () => S.money, addMoney: (n) => { S.money = Math.max(0, S.money + n); }, perSec: () => perSec * mult(),
        things: [
          ...LINES.map((l, li) => ({
            id: l.id as string, name: l.machine, icon: () => icon((c) => drawCandy(c, l.id, 22, 22, 14, li, 0)), own: () => S.machines[li],
            // lanes open one after the other, so the last machine of a lane stays while the next lane is open
            spare: () => S.machines[li] - (S.machines[li + 1] ? 1 : 0),
            add: (n: number) => { S.machines[li] = Math.max(0, S.machines[li] + n); if (n > 0) bounce[li] = 1; },
            full: () => (li && !S.machines[li - 1] ? `needs a ${LINES[li - 1].machine} first` : ''),
          })),
          ...WORKERS.map((w) => ({ id: w.id as string, name: w.name, icon: w.id === 'gnome' ? '🧙' : w.id === 'tester' ? '😋' : '🤖', own: () => S.workers[w.id], add: (n: number) => { S.workers[w.id] = Math.max(0, S.workers[w.id] + n); } })),
        ],
        upgrades: UPGRADES, hasUpgrade: (id) => S.ups.includes(id),
        facts: () => [['🌙 Candy Moon', S.won ? 'Launched!' : 'Not yet'], ['Money made ever', money(S.made)]],
        changed: () => { recompute(); syncWalkers(); layout(); render(true); save(); },
      },
    });
    let perLine = lineIncome(S);
    let perSec = totalIncome(S);
    let buyN: number | 'max' = 1;
    let stopped = false;
    let playing = false;
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let rushT = 0;
    let goldT = 40;
    let gold: { x: number; y: number; vx: number; life: number; seed: number } | null = null;
    let toastT = 0;
    let saveT = 0;
    let gnomeT = 0;
    let incomeT = 0;
    let uiT = 0;

    const recompute = () => {
      perLine = lineIncome(S);
      perSec = totalIncome(S);
    };
    const mult = () => (rushT > 0 ? RUSH_MULT : 1) * boost.income();
    const earn = (n: number) => {
      S.money += n;
      S.made += n;
    };
    const save = () => {
      S.savedAt = Date.now();
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(S));
      } catch {
        /* storage full or blocked */
      }
    };
    const toast = (html: string, sec = 3) => {
      toastEl.innerHTML = html;
      toastEl.hidden = false;
      toastT = sec;
    };

    // ---------- scene state ----------
    const belts: Candy[][] = LINES.map(() => []);
    const spawnAcc = new Array(N).fill(0);
    const bounce = new Array(N).fill(0);
    const crate = new Array(N).fill(0);
    const crankA = new Array(N).fill(0);
    const floaters: Floater[] = [];
    const gnomes: Walker[] = [];
    const testers: Walker[] = [];
    let W = 0, H = 0, dpr = 1;
    const L = { top: 0, floor: 0, lh: 0, mw: 0, cw: 0, beltX0: 0, beltX1: 0 };

    const layout = () => {
      const r = stage.getBoundingClientRect();
      W = r.width;
      H = r.height;
      dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      L.top = 62;
      L.floor = Math.max(44, Math.min(70, H * 0.11));
      L.lh = Math.max(30, (H - L.top - L.floor) / Math.max(6, shownLanes()));
      L.mw = Math.max(60, Math.min(140, L.lh * 1.5));
      L.cw = Math.max(36, Math.min(90, L.lh * 1.05));
      L.beltX0 = 8 + L.mw;
      L.beltX1 = W - 10 - L.cw;
    };
    const laneY = (i: number) => L.top + i * L.lh;
    const beltY = (i: number) => laneY(i) + L.lh * 0.72;
    /** Which lanes to show: every lane you own, plus the next one to buy. */
    const shownLanes = () => {
      let n = 0;
      while (n < N && S.machines[n] > 0) n++;
      return Math.min(N, Math.max(1, n + 1));
    };
    const syncWalkers = () => {
      const want = (arr: Walker[], n: number) => {
        while (arr.length < Math.min(n, 14)) arr.push({ x: Math.random(), speed: (0.04 + Math.random() * 0.05) * (Math.random() < 0.5 ? -1 : 1), step: Math.random() * 6, hat: HATS[arr.length % HATS.length] });
        arr.length = Math.min(arr.length, Math.min(n, 14));
      };
      want(gnomes, S.workers.gnome);
      want(testers, S.workers.tester);
    };
    syncWalkers();

    const floatText = (x: number, y: number, text: string, color = '#fff', size = 16) => {
      if (floaters.length > 70) floaters.shift();
      floaters.push({ x, y, text, life: 1.1, color, size });
    };

    // ---------- the crank ----------
    const crank = (lane: number, x?: number, y?: number) => {
      if (!playing) return;
      const v = crankValue(S, perSec) * mult() * boost.tapPower();
      boost.tapped();
      earn(v);
      S.cranks++;
      crankA[lane] += Math.PI * 0.7;
      bounce[lane] = 1;
      belts[lane].push({ x: 0, seed: (Math.random() * 1000) | 0, hop: 1 });
      sfx.crank();
      floatText(x ?? 8 + L.mw * 0.3, (y ?? laneY(lane) + L.lh * 0.3) - 6, '+' + money(v, true), '#fff', 18);
    };

    // ---------- buying ----------
    const howMany = (price: (k: number) => number, owned: number, shift: boolean) => {
      const want = shift ? 'max' : buyN;
      if (want === 'max') return affordable(price, owned, S.money, MAX_BUY);
      return { n: want, cost: priceMany(price, owned, want) };
    };
    const buyMachine = (li: number, shift = false) => {
      if (li > 0 && S.machines[li - 1] === 0) return;
      const p = (k: number) => machinePrice(li, k);
      const { n, cost } = howMany(p, S.machines[li], shift);
      if (n <= 0 || cost > S.money) return sfx.nope();
      S.money -= cost;
      S.machines[li] += n;
      sfx.buy();
      bounce[li] = 1;
      recompute();
      if (S.machines[li] === n) layout();
      if (S.machines[li] === n) toast(`<b>${LINES[li].machine}!</b> It makes ${LINES[li].candy}s on its own.`);
      render(true);
    };
    const buyWorker = (id: WorkerId, shift = false) => {
      const w = WORKERS.find((x) => x.id === id)!;
      const p = (k: number) => workerPrice(w, k);
      const { n, cost } = howMany(p, S.workers[id], shift);
      if (n <= 0 || cost > S.money) return sfx.nope();
      S.money -= cost;
      S.workers[id] += n;
      sfx.buy();
      recompute();
      syncWalkers();
      render(true);
    };
    const buyUpgrade = (u: Upgrade) => {
      if (S.ups.includes(u.id) || S.money < u.cost) return sfx.nope();
      S.money -= u.cost;
      S.ups.push(u.id);
      sfx.buy();
      recompute();
      toast(`<b>${u.name}</b> ${u.desc}`);
      render(true);
    };
    const launchMoon = () => {
      if (S.won || S.money < CANDY_MOON) return sfx.nope();
      S.money -= CANDY_MOON;
      S.won = true;
      sfx.win();
      recordStat(GAME_ID, 'Candy Moons launched');
      save();
      showWin();
      render(true);
    };

    // ---------- the shop panel ----------
    const icon = (draw: (c: CanvasRenderingContext2D) => void) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 88;
      const c = cv.getContext('2d')!;
      c.scale(2, 2);
      draw(c);
      return cv;
    };
    interface Row {
      el: HTMLButtonElement;
      name: HTMLElement;
      sub: HTMLElement;
      price: HTMLElement;
      count: HTMLElement;
    }
    const makeRow = (parent: HTMLElement, ic: HTMLCanvasElement | string, onClick: (shift: boolean) => void): Row => {
      const el = document.createElement('button');
      el.className = 'sw-row';
      el.innerHTML = `<span class="sw-ic"></span><span class="sw-txt"><b></b><small></small></span><span class="sw-right"><em></em><i></i></span>`;
      const icEl = el.querySelector('.sw-ic')!;
      if (typeof ic === 'string') icEl.textContent = ic;
      else icEl.appendChild(ic);
      el.addEventListener('click', (e) => {
        onClick(e.shiftKey);
        wrap.focus();
      });
      parent.appendChild(el);
      return { el, name: el.querySelector('b')!, sub: el.querySelector('small')!, price: el.querySelector('em')!, count: el.querySelector('i')! };
    };
    const machineRows = LINES.map((l, li) => makeRow(lists.machines, icon((c) => drawCandy(c, l.id, 22, 22, 14, li, 0)), (sh) => buyMachine(li, sh)));
    const moonRow = makeRow(lists.machines, '🚀', () => launchMoon());
    moonRow.el.classList.add('sw-moon');
    const workerRows = WORKERS.map((w) =>
      makeRow(
        lists.workers,
        icon((c) => (w.id === 'gnome' ? drawGnome(c, 22, 40, 24, 0, 1, '#e8303a') : w.id === 'tester' ? drawTester(c, 22, 42, 22, 0, 1) : drawBot(c, 22, 26, 26, 0))),
        (sh) => buyWorker(w.id, sh),
      ),
    );
    const upEmpty = document.createElement('div');
    upEmpty.className = 'sw-empty';
    lists.ups.appendChild(upEmpty);
    let upKey = '';
    let upRows: { u: Upgrade; row: Row }[] = [];

    const setRow = (r: Row, name: string, sub: string, price: number | string, count: string, can: boolean, hide = false) => {
      r.el.hidden = hide;
      r.name.textContent = name;
      r.sub.textContent = sub;
      r.price.textContent = typeof price === 'number' ? money(price) : price;
      r.count.textContent = count;
      r.el.classList.toggle('can', can);
    };
    const render = (force = false) => {
      if (!force && uiT > 0) return;
      uiT = 0.15;
      const shown = shownLanes();
      LINES.forEach((l, li) => {
        const owned = S.machines[li];
        const p = (k: number) => machinePrice(li, k);
        const { n, cost } = howMany(p, owned, false);
        const each = perLine[li] / Math.max(1, owned) || l.income;
        const sub = owned ? `${money(perLine[li] * mult(), true)}/s · each ${money(each, true)}/s` : `Makes ${l.candy}s: ${money(each, true)}/s`;
        const nn = buyN === 'max' ? Math.max(1, n) : n;
        const label = buyN === 'max' ? (n ? `${money(cost)} (×${n})` : money(p(owned))) : nn > 1 ? `${money(cost)} (×${nn})` : money(cost);
        setRow(machineRows[li], l.machine, sub, label, owned ? String(owned) : '', n > 0 && cost <= S.money, li >= shown);
      });
      setRow(
        moonRow,
        S.won ? 'Candy Moon launched!' : 'Launch the Candy Moon',
        S.won ? 'You won! Keep making candy as long as you like.' : 'The giant candy rocket. Buy it to win!',
        S.won ? '✓' : CANDY_MOON,
        '',
        !S.won && S.money >= CANDY_MOON,
      );
      WORKERS.forEach((w, i) => {
        const owned = S.workers[w.id];
        const p = (k: number) => workerPrice(w, k);
        const { n, cost } = howMany(p, owned, false);
        const label = buyN === 'max' ? (n ? `${money(cost)} (×${n})` : money(p(owned))) : n > 1 ? `${money(cost)} (×${n})` : money(cost);
        setRow(workerRows[i], w.name, w.about, label, owned ? String(owned) : '', n > 0 && cost <= S.money, S.made < w.cost * 0.4 && owned === 0);
      });
      // upgrades: rebuild the list only when which ones are showing changes
      const vis = UPGRADES.filter((u) => upgradeVisible(S, u)).slice(0, 15);
      const key = vis.map((u) => u.id).join();
      if (key !== upKey) {
        upKey = key;
        upRows.forEach((r) => r.row.el.remove());
        upRows = vis.map((u) => {
          const k = u.kind;
          const ic = k.t === 'crank' ? '⚙️' : icon((c) => drawCandy(c, LINES[k.line].id, 22, 22, 14, 3, 0));
          return { u, row: makeRow(lists.ups, ic, () => buyUpgrade(u)) };
        });
        upEmpty.textContent = vis.length ? '' : 'No upgrades yet. Buy more machines (10 of one kind) or make more $ to find some.';
        upEmpty.hidden = vis.length > 0;
      }
      let affordableUps = 0;
      upRows.forEach(({ u, row }) => {
        const can = S.money >= u.cost;
        if (can) affordableUps++;
        setRow(row, u.name, u.desc, u.cost, '', can);
      });
      badge.hidden = !affordableUps;
      badge.textContent = String(affordableUps);
      moneyB.textContent = money(S.money);
      rateEl.textContent = `${money(perSec * mult(), true)} per second · crank ${money(crankValue(S, perSec) * mult(), true)}`;
    };

    // ---------- overlays ----------
    const fmtTime = (sec: number) => {
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
      return h ? `${h}h ${m}m` : `${m}m ${Math.floor(sec % 60)}s`;
    };
    const LOGO = `<div class="sw-logo">${'SWEETOTRON'.split('').map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('')}</div>`;
    const showTitle = () => {
      over.hidden = false;
      over.innerHTML = `<div class="sw-card sw-title">${LOGO}
        <p>The candy factory that never stops. Click a machine to crank out candy, buy more machines, hire workers and launch the Candy Moon!</p>
        <button class="sw-big" data-o="play">${hadSave ? '▶ Continue' : '▶ Start the factory'}</button>
        <button class="sw-small" data-o="exit">Back to games</button>
        <div class="sw-keys"><span class="for-keys"><b>Click a machine</b> or <b>Space</b>: crank · <b>1–9</b> buy a machine · <b>Shift-click</b> buy as many as you can</span><span class="for-touch"><b>Tap a machine</b>: crank · <b>Max</b> buys as many as you can</span></div></div>`;
    };
    const showMenu = () => {
      over.hidden = false;
      over.innerHTML = `<div class="sw-card"><h2>Factory stats</h2>
        <div class="sw-stats">
          <div>Money made</div><b>${money(S.made)}</b>
          <div>Per second</div><b>${money(perSec, true)}</b>
          <div>Crank pulls</div><b>${fmt(S.cranks)}</b>
          <div>Machines</div><b>${fmt(S.machines.reduce((a, b) => a + b, 0))}</b>
          <div>Workers</div><b>${fmt(S.workers.gnome + S.workers.tester + S.workers.bot)}</b>
          <div>Upgrades</div><b>${S.ups.length} / ${UPGRADES.length}</b>
          <div>Time played</div><b>${fmtTime(S.time)}</b>
          <div>Candy Moon</div><b>${S.won ? 'Launched! 🚀' : money(CANDY_MOON)}</b>
        </div>
        <button class="sw-big" data-o="close">Back to the factory</button>
        <button class="sw-small sw-danger" data-o="reset">Start over</button></div>`;
    };
    const showWin = () => {
      over.hidden = false;
      over.innerHTML = `<div class="sw-card sw-win"><div class="sw-moonart">🚀🌕</div><h2>You launched the Candy Moon!</h2>
        <p>Your factory made ${money(S.made)} in ${fmtTime(S.time)}. Everyone on Earth can see a giant candy in the sky now.</p>
        <button class="sw-big" data-o="close">Keep making candy</button></div>`;
    };
    over.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-o]');
      if (!b) return;
      const o = b.dataset.o;
      if (o === 'play') {
        playing = true;
        over.hidden = true;
        tone(1, 0.01, 'sine', 0.001); // wakes up sound on iPhones
        giveAwayMoney();
      } else if (o === 'exit') onExit();
      else if (o === 'close') over.hidden = true;
      else if (o === 'reset') {
        if (b.dataset.sure !== '1') {
          b.dataset.sure = '1';
          b.textContent = 'Really start over? Tap again';
          return;
        }
        S = fresh();
        belts.forEach((b2) => (b2.length = 0));
        recompute();
        syncWalkers();
        upKey = '';
        save();
        over.hidden = true;
        render(true);
      }
      wrap.focus();
    });
    const giveAwayMoney = () => {
      const away = Math.min(AWAY_MAX, (Date.now() - S.savedAt) / 1000);
      const v = (machineIncome(S) + S.workers.gnome * crankValue(S, perSec, false)) * AWAY_RATE * away;
      if (hadSave && away > 30 && v >= 1) {
        earn(v);
        toast(`While you were away your factory made <b>${money(v)}</b>!`, 5);
      }
      S.savedAt = Date.now();
    };

    // ---------- input ----------
    root.querySelectorAll<HTMLButtonElement>('.sw-tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        root.querySelectorAll('.sw-tabs button').forEach((x) => x.classList.toggle('on', x === b));
        for (const [k, el] of Object.entries(lists)) el.hidden = k !== b.dataset.tab;
        wrap.focus();
      }),
    );
    root.querySelectorAll<HTMLButtonElement>('.sw-amt button').forEach((b) =>
      b.addEventListener('click', () => {
        root.querySelectorAll('.sw-amt button').forEach((x) => x.classList.toggle('on', x === b));
        buyN = b.dataset.n === 'max' ? 'max' : Number(b.dataset.n);
        render(true);
        wrap.focus();
      }),
    );
    root.querySelector('.sw-btns')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-b]');
      if (!b) return;
      if (b.dataset.b === 'exit') onExit();
      else if (b.dataset.b === 'menu') showMenu();
      else if (b.dataset.b === 'mute') {
        muted = !muted;
        localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
        muteBtn.textContent = muted ? '🔇' : '🔊';
      }
    });
    muteBtn.textContent = muted ? '🔇' : '🔊';

    canvas.addEventListener('pointerdown', (e) => {
      if (!playing) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (gold && Math.hypot(x - gold.x, y - gold.y) < 34) {
        catchGold();
        return;
      }
      const lane = Math.floor((y - L.top) / L.lh);
      if (lane < 0 || lane >= N) return;
      if (lane > 0 && S.machines[lane] === 0) return;
      crank(lane, x, y);
    });
    const catchGold = () => {
      if (!gold) return;
      sfx.gold();
      if (Math.random() < 0.6 || perSec < 1) {
        rushT = RUSH_TIME;
        floatText(gold.x, gold.y, `SUGAR RUSH ×${RUSH_MULT}!`, '#ffe23a', 24);
      } else {
        const v = Math.max(50, perSec * 90);
        earn(v);
        floatText(gold.x, gold.y, `Candy bag! +${money(v)}`, '#ffe23a', 24);
      }
      gold = null;
      goldT = 50 + Math.random() * 60;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!over.hidden && playing) over.hidden = true;
        else onExit();
        return;
      }
      if (!playing || !over.hidden) return;
      if ((e.key === ' ' || e.key === 'Enter') && !(e.target instanceof HTMLButtonElement && e.key === 'Enter')) {
        e.preventDefault();
        const owned = S.machines.map((m, i) => (m || i === 0 ? i : -1)).filter((i) => i >= 0);
        crank(owned[(Math.random() * owned.length) | 0]);
      } else if (!e.repeat && e.key >= '1' && e.key <= '9') buyMachine(Number(e.key) - 1, e.shiftKey);
    };
    addEventListener('keydown', onKey);
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onHide);
    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);
    layout();

    // ---------- drawing ----------
    const draw = () => {
      const c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      // wall and floor
      c.fillStyle = '#ffeaf3';
      c.fillRect(0, 0, W, H);
      const shown = shownLanes();
      for (let i = 0; i < Math.max(6, shown); i++) {
        const y = laneY(i);
        const l = LINES[i];
        const owned = S.machines[i];
        const locked = i >= shown;
        c.fillStyle = locked ? '#efe6ec' : l.wall;
        c.fillRect(0, y, W, L.lh);
        c.fillStyle = 'rgba(58,29,58,.12)';
        c.fillRect(0, y + L.lh - 2, W, 2);
        if (locked) {
          c.fillStyle = 'rgba(58,29,58,.25)';
          c.font = `900 ${Math.min(22, L.lh * 0.4)}px ui-rounded, system-ui, sans-serif`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('? ? ?', W / 2, y + L.lh / 2);
          continue;
        }
        const by = beltY(i), bh = Math.max(8, L.lh * 0.2);
        // belt
        c.fillStyle = '#4a4458';
        c.beginPath();
        c.roundRect(L.beltX0 - 4, by - bh / 2, L.beltX1 - L.beltX0 + 8, bh, bh / 2);
        c.fill();
        c.strokeStyle = '#ffd23a';
        c.lineWidth = 2;
        const run = owned > 0 ? time : 0;
        const gap = 22;
        const off = ((run * 40) % gap) + L.beltX0;
        c.save();
        c.beginPath();
        c.rect(L.beltX0, by - bh / 2, L.beltX1 - L.beltX0, bh);
        c.clip();
        for (let x = off - gap; x < L.beltX1; x += gap) {
          c.beginPath();
          c.moveTo(x, by - bh * 0.25);
          c.lineTo(x + bh * 0.25, by);
          c.lineTo(x, by + bh * 0.25);
          c.stroke();
        }
        c.restore();
        // candies on the belt
        const r = Math.max(6, Math.min(16, L.lh * 0.2));
        for (const cd of belts[i]) {
          const x = L.beltX0 + cd.x * (L.beltX1 - L.beltX0);
          drawCandy(c, l.id, x, by - bh / 2 - r * 0.75 - cd.hop * L.lh * 0.2, r, cd.seed, time);
        }
        // crate at the end
        const cx = L.beltX1 + 4, cs = Math.min(L.cw, L.lh * 0.85), cy = y + L.lh - cs - 3;
        const sq = 1 + crate[i] * 0.1;
        c.save();
        c.translate(cx + cs / 2, cy + cs);
        c.scale(sq, 1 / sq);
        c.fillStyle = '#c98a4a';
        c.strokeStyle = '#3a1d3a';
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(-cs / 2, -cs * 0.75, cs, cs * 0.75, 4);
        c.fill();
        c.stroke();
        c.strokeStyle = '#8a5a2a';
        c.beginPath();
        c.moveTo(-cs / 2 + 4, -cs * 0.4);
        c.lineTo(cs / 2 - 4, -cs * 0.4);
        c.stroke();
        if (owned > 0) {
          for (let k = 0; k < 3; k++) drawCandy(c, l.id, -cs * 0.25 + k * cs * 0.25, -cs * 0.78, r * 0.75, k + i, 0);
        }
        c.restore();
        // the machine
        const mh = Math.min(L.lh * 0.95, L.mw * 0.9);
        drawMachine(c, l.id, 8, y + L.lh - mh - 2, L.mw * 0.92, mh, time, bounce[i], crankA[i], owned > 0);
        // labels
        c.textAlign = 'left';
        c.textBaseline = 'top';
        c.font = `800 ${Math.max(11, Math.min(14, L.lh * 0.22))}px ui-rounded, system-ui, sans-serif`;
        c.fillStyle = '#3a1d3a';
        const label = owned ? `${l.machine} ×${owned}` : i === 0 ? 'Click the machine to crank out gumdrops!' : `${l.machine}: buy one in the shop`;
        c.fillText(label, L.beltX0 + 6, y + 4);
        if (owned) {
          c.textAlign = 'right';
          c.fillStyle = '#2a8a4a';
          c.fillText(`${money(perLine[i] * mult(), true)}/s`, L.beltX1 - 2, y + 4);
        }
      }
      // floor
      const fy = H - L.floor;
      c.fillStyle = '#c9a0d8';
      c.fillRect(0, fy, W, L.floor);
      c.fillStyle = '#b48ac6';
      for (let x = 0; x < W; x += 40) c.fillRect(x, fy, 20, L.floor);
      c.fillStyle = '#3a1d3a';
      c.fillRect(0, fy, W, 3);
      const ws = Math.min(30, L.floor * 0.55);
      for (const g of testers) drawTester(c, g.x * (W - 40) + 20, fy + L.floor * 0.8, ws * 0.9, g.step, g.speed > 0 ? 1 : -1);
      for (const g of gnomes) drawGnome(c, g.x * (W - 40) + 20, fy + L.floor * 0.85, ws, g.step, g.speed > 0 ? 1 : -1, g.hat);
      const bots = Math.min(10, S.workers.bot);
      for (let k = 0; k < bots; k++) {
        const lane = k % Math.max(1, shown - (shown < N || S.machines[N - 1] === 0 ? 1 : 0));
        const bx = 8 + L.mw * 0.5 + Math.sin(time * 0.7 + k * 2.1) * L.mw * 0.6 + (k * 53) % Math.max(1, W * 0.3);
        const byy = laneY(lane) + L.lh * 0.25 + Math.sin(time * 3 + k) * 4;
        drawBot(c, bx, byy, Math.min(22, L.lh * 0.4), time + k);
      }
      // the golden candy
      if (gold) {
        c.save();
        c.translate(gold.x, gold.y);
        c.rotate(Math.sin(time * 3) * 0.3);
        c.shadowColor = '#ffe23a';
        c.shadowBlur = 24;
        c.fillStyle = '#ffd23a';
        c.strokeStyle = '#a8701a';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-34, -10);
        c.lineTo(-18, 0);
        c.lineTo(-34, 10);
        c.closePath();
        c.moveTo(34, -10);
        c.lineTo(18, 0);
        c.lineTo(34, 10);
        c.closePath();
        c.fill();
        c.stroke();
        c.beginPath();
        c.ellipse(0, 0, 20, 15, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.shadowBlur = 0;
        c.fillStyle = '#fff6c0';
        c.beginPath();
        c.ellipse(-6, -5, 6, 4, -0.4, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // floating numbers
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const f of floaters) {
        c.globalAlpha = Math.min(1, f.life * 2);
        c.font = `900 ${f.size}px ui-rounded, system-ui, sans-serif`;
        c.lineWidth = 4;
        c.strokeStyle = '#3a1d3a';
        c.strokeText(f.text, f.x, f.y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x, f.y);
      }
      c.globalAlpha = 1;
    };

    // ---------- loop ----------
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      time += dt;
      if (playing) {
        S.time += dt;
        earn(perSec * mult() * dt);
        if (over.hidden) boost.step(dt);
        // gnomes pull the crank once a second each
        gnomeT += dt;
        if (gnomeT >= 1) {
          gnomeT -= 1;
          if (S.workers.gnome > 0) {
            const v = crankValue(S, perSec, false) * S.workers.gnome * mult();
            earn(v);
            crankA[0] += Math.PI * 0.5;
            if (gnomes.length) floatText(gnomes[0].x * (W - 40) + 20, H - L.floor - 10, '+' + money(v, true), '#ffe9a8', 14);
          }
        }
        // each line shows what it made at its crate, once a second
        incomeT += dt;
        if (incomeT >= 1) {
          incomeT -= 1;
          for (let i = 0; i < N; i++) if (S.machines[i]) floatText(L.beltX1 + L.cw / 2, laneY(i) + L.lh * 0.25, '+' + money(perLine[i] * mult(), true), '#bfffc8', 13);
        }
        // golden candy
        if (!gold) {
          goldT -= dt;
          if (goldT <= 0 && S.made > 100) {
            const fromLeft = Math.random() < 0.5;
            gold = { x: fromLeft ? -40 : W + 40, y: L.top + 30 + Math.random() * (H - L.top - L.floor - 60), vx: (fromLeft ? 1 : -1) * Math.max(50, W / 10), life: 14, seed: 0 };
          }
        } else {
          gold.x += gold.vx * dt;
          gold.life -= dt;
          if (gold.life <= 0 || gold.x < -60 || gold.x > W + 60) {
            gold = null;
            goldT = 50 + Math.random() * 60;
          }
        }
        if (rushT > 0) {
          rushT -= dt;
          rushEl.hidden = rushT <= 0;
          rushEl.textContent = `🍬 SUGAR RUSH ×${RUSH_MULT} · ${Math.ceil(rushT)}s`;
        }
      }
      // belts: machines drop candy at a rate you can see (capped so a huge factory doesn't flood the belt)
      const speed = 0.33 * (rushT > 0 ? 2 : 1);
      for (let i = 0; i < N; i++) {
        bounce[i] = Math.max(0, bounce[i] - dt * 5);
        crate[i] = Math.max(0, crate[i] - dt * 5);
        const owned = S.machines[i];
        if (owned && playing) {
          spawnAcc[i] += dt * Math.min(5, 0.5 + owned * 0.2) * (rushT > 0 ? 2 : 1);
          if (spawnAcc[i] >= 1) {
            spawnAcc[i] -= 1;
            if (belts[i].length < 30) belts[i].push({ x: 0, seed: (Math.random() * 1000) | 0, hop: 1 });
            bounce[i] = Math.max(bounce[i], 0.4);
          }
        }
        const b = belts[i];
        for (let k = b.length - 1; k >= 0; k--) {
          const cd = b[k];
          cd.hop = Math.max(0, cd.hop - dt * 4);
          cd.x += speed * dt;
          if (cd.x >= 1) {
            b.splice(k, 1);
            crate[i] = 1;
          }
        }
      }
      for (const g of [...gnomes, ...testers]) {
        g.x += g.speed * dt;
        g.step += dt * 10;
        if (g.x < 0 || g.x > 1) {
          g.speed = -g.speed;
          g.x = Math.max(0, Math.min(1, g.x));
        }
      }
      for (let k = floaters.length - 1; k >= 0; k--) {
        const f = floaters[k];
        f.life -= dt;
        f.y -= dt * 40;
        if (f.life <= 0) floaters.splice(k, 1);
      }
      if (toastT > 0 && (toastT -= dt) <= 0) toastEl.hidden = true;
      uiT -= dt;
      render();
      saveT += dt;
      if (saveT > 5 && playing) {
        saveT = 0;
        save();
        recordBest(GAME_ID, 'Most $ made', Math.floor(S.made));
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    showTitle();
    render(true);
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      boost.stop();
      if (playing) {
        save();
        recordBest(GAME_ID, 'Most $ made', Math.floor(S.made));
      }
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      ro.disconnect();
      root.innerHTML = '';
    };
  },
};
export default game;

// Slimepoculeps: a slime farm idle game. Squish slimes for goo, buy more slimes, pens to keep them in,
// machines that squish and breed for you, and upgrades. Launch the Slime Rocket for Star Jelly and go again.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { clicker } from '../../hub/mods/clicker';
import { Farm, slimeIcon } from './render';
import {
  BASE_IDLE, GROWTH, JELLY_BONUS, MACHINES, PEN_COST, PEN_GROWTH, PEN_ROOM, ROCKET_MIN, SLIMES, SLIME_BY_ID, UPGRADES,
  fmt, jellyFor, type MachineId, type SlimeId,
} from './data';
import { FIND_BONUS, MIXES, MIX_BY_KEY, MIX_POWER, cleanMixes, mixKey, type MixKey } from './mix';

const GAME_ID = 'slimepoculeps';
const SAVE_KEY = 'slimepoculeps-save-v1';
const MUTE_KEY = 'slimepoculeps-muted';
/** Goo made while the game is closed: half speed, for up to 8 hours. */
const AWAY_MAX = 8 * 3600;
const AWAY_RATE = 0.5;

interface State {
  v: 1;
  goo: number;
  /** Goo made this run (since the last rocket) and ever. */
  run: number;
  all: number;
  jelly: number;
  launches: number;
  owned: Record<SlimeId, number>;
  /** Mixed slimes on the farm, and every kind you ever found (the rocket doesn't take the book). */
  mash: Record<MixKey, number>;
  book: MixKey[];
  pens: number;
  mach: Record<MachineId, number>;
  ups: string[];
  squishes: number;
  babies: number;
  /** Furthest slime shown in the shop (so the next one is a mystery). */
  seen: number;
  t: number;
}

const zeroOwned = () => Object.fromEntries(SLIMES.map((s) => [s.id, 0])) as Record<SlimeId, number>;
const zeroMach = () => Object.fromEntries(MACHINES.map((m) => [m.id, 0])) as Record<MachineId, number>;
function fresh(): State {
  const owned = zeroOwned();
  owned.green = 1;
  return { v: 1, goo: 0, run: 0, all: 0, jelly: 0, launches: 0, owned, mash: {}, book: [], pens: 1, mach: zeroMach(), ups: [], squishes: 0, babies: 0, seen: 1, t: Date.now() };
}
function load(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as State | null;
    if (!s || s.v !== 1) return null;
    s.owned = { ...zeroOwned(), ...s.owned };
    s.mach = { ...zeroMach(), ...s.mach };
    Object.assign(s, cleanMixes(s.mash, s.book));
    return s;
  } catch {
    return null;
  }
}

/** Sum of n prices starting at base·g^have. */
const priceMany = (base: number, g: number, have: number, n: number) => base * Math.pow(g, have) * (Math.pow(g, n) - 1) / (g - 1);
/** How many you can afford with `money`. */
const maxAfford = (base: number, g: number, have: number, money: number) => {
  const first = base * Math.pow(g, have);
  if (money < first) return 0;
  return Math.max(0, Math.floor(Math.log((money * (g - 1)) / first + 1) / Math.log(g) + 1e-9));
};

// Tiny sounds made with Web Audio.
let actx: AudioContext | null = null;
function beep(freq: number, to: number, dur: number, type: OscillatorType = 'sine', vol = 0.12) {
  if (localStorage.getItem(MUTE_KEY) === '1') return;
  try {
    actx ??= new AudioContext();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
  } catch { /* no sound */ }
}
const sfx = {
  squish: () => beep(420 + Math.random() * 120, 140, 0.12, 'sine', 0.1),
  buy: () => { beep(520, 780, 0.08, 'triangle'); setTimeout(() => beep(780, 1040, 0.1, 'triangle'), 70); },
  no: () => beep(200, 140, 0.15, 'square', 0.05),
  lucky: () => [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => beep(f, f * 1.2, 0.12, 'triangle'), i * 70)),
  mash: () => { beep(180, 90, 0.25, 'sine', 0.2); setTimeout(() => beep(240, 900, 0.22, 'triangle', 0.14), 130); },
  baby: () => beep(900, 1300, 0.08, 'sine', 0.06),
  rocket: () => beep(120, 1600, 1.4, 'sawtooth', 0.08),
};

const LOGO_SLIME = `<svg class="sp-logo-slime" viewBox="0 0 120 100" aria-hidden="true">
  <ellipse cx="60" cy="94" rx="44" ry="6" fill="rgba(0,0,0,.25)"/>
  <path d="M12 90C12 44 34 16 60 16S108 44 108 90Q60 100 12 90Z" fill="#6fdc5a" stroke="#2f8f2a" stroke-width="4"/>
  <ellipse cx="34" cy="40" rx="7" ry="11" fill="rgba(255,255,255,.55)" transform="rotate(-25 34 40)"/>
  <ellipse cx="44" cy="56" rx="8" ry="11" fill="#fff"/><ellipse cx="76" cy="56" rx="8" ry="11" fill="#fff"/>
  <circle cx="46" cy="59" r="5" fill="#1a1420"/><circle cx="78" cy="59" r="5" fill="#1a1420"/>
  <path d="M50 72q10 9 20 0" stroke="#1a1420" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M42 18l-4-16 14 8 8-10 8 10 14-8-4 16z" fill="#ffd23a" stroke="#8a5a00" stroke-width="2.5"/>
</svg>`;

type Tab = 'slimes' | 'book' | 'pens' | 'machines' | 'ups' | 'rocket';

const game: GameModule = {
  mount(root, { onExit }) {
    let S = load() ?? fresh();
    const el = document.createElement('div');
    el.className = 'sp';
    el.tabIndex = 0;
    el.innerHTML = `
      <div class="sp-farm">
        <canvas></canvas>
        <div class="sp-top">
          <div class="sp-goo"><b class="sp-goo-n">0</b><span>goo</span></div>
          <div class="sp-rate"></div>
          <div class="sp-room"></div>
          <button class="sp-room sp-pair" data-a="pair" hidden>💥 Squish 2 together</button>
          <div class="sp-btns">
            <button class="sp-ib" data-a="mute" title="Sound"></button>
            <button class="sp-ib" data-a="menu" title="Menu">☰</button>
          </div>
        </div>
        <div class="sp-hint">Tap the slimes to squish out goo!</div>
        <div class="sp-new" hidden></div>
        <div class="sp-toast" hidden></div>
      </div>
      <div class="sp-shop">
        <div class="sp-tabs">
          <button data-tab="slimes">🟢 Slimes</button>
          <button data-tab="book">📖 Mixes</button>
          <button data-tab="pens">🪵 Pens</button>
          <button data-tab="machines">⚙️ Machines</button>
          <button data-tab="ups">⭐ Upgrades <i class="sp-badge" hidden></i></button>
          <button data-tab="rocket">🚀 Rocket</button>
        </div>
        <div class="sp-mode">Buy: <button data-mode="1">×1</button><button data-mode="10">×10</button><button data-mode="max">Max</button><span class="for-keys">Shift-click buys as many as you can</span></div>
        <div class="sp-list"></div>
      </div>
      <div class="sp-over"></div>`;
    root.appendChild(el);

    const cv = el.querySelector('canvas')!;
    const farm = new Farm(cv);
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const gooEl = $('.sp-goo-n'), rateEl = $('.sp-rate'), roomEl = $('.sp-room'), pairEl = $('.sp-pair'), listEl = $('.sp-list');
    const toastEl = $('.sp-toast'), hintEl = $('.sp-hint'), overEl = $('.sp-over'), newEl = $('.sp-new'), badgeEl = $('.sp-badge');
    const muteBtn = $<HTMLButtonElement>('[data-a="mute"]');
    let tab: Tab = 'slimes';
    let mode: '1' | '10' | 'max' = '1';
    let running = false;

    // ---- the numbers ----
    const boost = clicker({
      stage: el.querySelector<HTMLElement>('.sp-farm')!, thing: 'goo', raider: { name: 'Goo goblin', skin: '#8fce4a', shirt: '#7a4a2a', legs: '#4a2c18', eyes: '#ffe14a' },
      have: () => S.goo, made: () => S.all, perSec: () => gps(), perTap: () => squishPower(),
      earn: (n) => earn(n), lose: (n) => { S.goo = Math.max(0, S.goo - n); },
      tap: () => { const c = farm.center(); squish(c.x + (Math.random() - 0.5) * 200, c.y + (Math.random() - 0.5) * 120, true); }, fmt: (n) => fmt(n),
      gifts: {
        money: 'goo', fmt: (n) => fmt(n), have: () => S.goo, addMoney: (n) => { S.goo = Math.max(0, S.goo + n); }, perSec: () => gps(),
        things: [
          ...SLIMES.map((s) => ({
            id: s.id as string, name: s.name, icon: slimeIcon(s), own: () => S.owned[s.id], add: (n: number) => { S.owned[s.id] = Math.max(0, S.owned[s.id] + n); },
            full: (n: number) => (n > space() ? 'needs more pens first' : ''),
          })),
          ...MIXES.map((m) => ({
            id: m.id as string, name: m.name, icon: slimeIcon(m), own: () => S.mash[m.id] ?? 0,
            add: (n: number) => {
              const now = Math.max(0, (S.mash[m.id] ?? 0) + n);
              if (now) S.mash[m.id] = now; else delete S.mash[m.id];
              if (n > 0 && !S.book.includes(m.id)) S.book.push(m.id);
            },
            full: (n: number) => (n > space() ? 'needs more pens first' : ''),
          })),
          ...MACHINES.map((m) => ({ id: m.id as string, name: m.name, icon: m.icon, own: () => S.mach[m.id], add: (n: number) => { S.mach[m.id] = Math.max(0, S.mach[m.id] + n); } })),
        ],
        upgrades: UPGRADES, hasUpgrade: (id) => S.ups.includes(id),
        facts: () => [['🚀 Rocket launches', fmt(S.launches)], ['⭐ Star Jelly', fmt(S.jelly)], ['📖 Mixes found', `${S.book.length} of ${MIXES.length}`], ['🪵 Pens', fmt(S.pens)], ['Goo made ever', fmt(S.all)]],
        changed: () => { farm.sync(S.owned, S.mash, S.pens, roomPerPen()); update(true); save(); },
      },
    });
    const has = (id: string) => S.ups.includes(id);
    const penUps = () => UPGRADES.filter((u) => u.id.startsWith('pen-') && has(u.id)).length;
    const roomPerPen = () => PEN_ROOM + 5 * penUps();
    const room = () => S.pens * roomPerPen();
    const mashes = () => Object.entries(S.mash);
    const count = () => SLIMES.reduce((a, s) => a + S.owned[s.id], 0) + mashes().reduce((a, [, n]) => a + n, 0);
    /** How many of a slime you have, counting the ones inside mixed slimes (so mixing never makes the next one cheaper). */
    const had = (id: SlimeId) => S.owned[id] + mashes().reduce((a, [k, n]) => a + n * MIX_BY_KEY[k].mix.filter((m) => m === id).length, 0);
    const hadAll = () => Object.fromEntries(SLIMES.map((s) => [s.id, had(s.id)])) as Record<SlimeId, number>;
    const space = () => Math.max(0, room() - count());
    const globalMult = () => (1 + S.jelly * JELLY_BONUS) * (1 + S.book.length * FIND_BONUS) * Math.pow(1.05, S.mach.feeder) * boost.income();
    const slimeMult = (id: SlimeId) => Math.pow(2, [0, 1, 2, 3].filter((i) => has(`${id}-${i}`)).length);
    const oneGps = (id: SlimeId) => SLIME_BY_ID[id].gps * slimeMult(id) * globalMult();
    const mixGps = (k: MixKey) => { const [a, b] = MIX_BY_KEY[k].mix; return (oneGps(a) + oneGps(b)) * MIX_POWER; };
    const slimeGps = () => SLIMES.reduce((a, s) => a + S.owned[s.id] * oneGps(s.id), 0) + mashes().reduce((a, [k, n]) => a + n * mixGps(k), 0);
    const gps = () => BASE_IDLE * globalMult() + slimeGps();
    const squishPower = () => {
      const gloves = UPGRADES.filter((u) => u.id.startsWith('glove-') && has(u.id)).length;
      return (Math.pow(2, gloves) * globalMult() + S.mach.press * 0.02 * gps()) * boost.tapPower();
    };
    const slimeCost = (id: SlimeId) => SLIME_BY_ID[id].cost * Math.pow(GROWTH, had(id));
    const penCost = () => PEN_COST * Math.pow(PEN_GROWTH, S.pens - 1);
    const machCost = (id: MachineId) => { const m = MACHINES.find((x) => x.id === id)!; return m.cost * Math.pow(m.growth, S.mach[id]); };
    const jellyGain = () => Math.max(0, jellyFor(S.all) - S.jelly);

    const earn = (n: number) => { S.goo += n; S.run += n; S.all += n; };

    // ---- buying ----
    /** How many to buy for this click: 1, 10 or as many as you can. */
    function howMany(base: number, g: number, have: number, cap: number, max: boolean) {
      const afford = maxAfford(base, g, have, S.goo);
      const want = max ? afford : Math.min(Number(mode === 'max' ? Infinity : mode), afford);
      return Math.min(want, cap);
    }
    function buy(what: string, shift: boolean) {
      const [kind, id] = what.split(':');
      const max = shift || mode === 'max';
      let n = 0;
      if (kind === 'slime') {
        const sid = id as SlimeId, info = SLIME_BY_ID[sid];
        if (!space()) { sfx.no(); return toast(pair() ? 'Your pens are full! Press 💥 Squish 2 together to make room. 🪵' : 'Your pens are full! Buy another pen first. 🪵'); }
        n = howMany(info.cost, GROWTH, had(sid), space(), max);
        if (!n) return sfx.no();
        S.goo -= priceMany(info.cost, GROWTH, had(sid), n);
        const first = had(sid) === 0;
        S.owned[sid] += n;
        if (first) toast(`New slime: ${info.name}! ${info.about}`);
      } else if (kind === 'pen') {
        n = howMany(PEN_COST, PEN_GROWTH, S.pens - 1, Infinity, max);
        if (!n) return sfx.no();
        S.goo -= priceMany(PEN_COST, PEN_GROWTH, S.pens - 1, n);
        S.pens += n;
      } else if (kind === 'mach') {
        const mid = id as MachineId, m = MACHINES.find((x) => x.id === mid)!;
        n = howMany(m.cost, m.growth, S.mach[mid], Infinity, max);
        if (!n) return sfx.no();
        S.goo -= priceMany(m.cost, m.growth, S.mach[mid], n);
        S.mach[mid] += n;
      } else if (kind === 'up') {
        const list = shift ? availableUps().filter((u) => u.cost <= S.goo) : availableUps().filter((u) => u.id === id);
        for (const u of list) if (u.cost <= S.goo && !has(u.id)) { S.goo -= u.cost; S.ups.push(u.id); n++; }
        if (!n) return sfx.no();
        renderList();
      }
      S.goo = Math.max(0, S.goo);
      sfx.buy();
      farm.sync(S.owned, S.mash, S.pens, roomPerPen());
      update(true);
    }
    const availableUps = () => { const had_ = hadAll(); return UPGRADES.filter((u) => !has(u.id) && u.shows({ owned: had_, total: S.all })).sort((a, b) => a.cost - b.cost); };

    function squish(x: number, y: number, auto = false) {
      const at = farm.squishAt(x, y);
      const n = squishPower();
      earn(n);
      boost.tapped();
      S.squishes++;
      if (at && (!auto || Math.random() < 0.5)) farm.float(at.x, at.y, '+' + fmt(n, true));
      if (!auto) { sfx.squish(); if (S.squishes > 3) hint(); }
    }

    /** After a few taps, the hint shows how to mix (until you have done it once). */
    function hint() {
      const show = !S.book.length && count() > 1;
      hintEl.classList.toggle('gone', !show);
      if (show) hintEl.textContent = 'Drag one slime onto another. Squish!';
    }
    /** The two slimes to squish when the pens are full: a mix you haven't found if there is one, else the two cheapest kinds you have. */
    function pair(): [SlimeId, SlimeId] | null {
      const mine = SLIMES.filter((s) => S.owned[s.id] > 0);
      let any: [SlimeId, SlimeId] | null = null;
      for (const a of mine) for (const b of mine) {
        if (a === b && S.owned[a.id] < 2) continue;
        if (!S.book.includes(mixKey(a.id, b.id))) return [a.id, b.id];
        any ??= [a.id, b.id];
      }
      return any;
    }
    let newTimer = 0;
    /** Two slimes were dragged together. Squish! */
    function combine(a: SlimeId, b: SlimeId, x: number, y: number) {
      if (a === b ? S.owned[a] < 2 : !S.owned[a] || !S.owned[b]) return false;
      const key = mixKey(a, b), info = MIX_BY_KEY[key];
      S.owned[a]--; S.owned[b]--;
      S.mash[key] = (S.mash[key] ?? 0) + 1;
      const isNew = !S.book.includes(key);
      sfx.mash();
      hintEl.classList.add('gone');
      if (isNew) {
        S.book.push(key);
        const bonus = Math.max(20, gps() * 30);
        earn(bonus);
        setTimeout(sfx.lucky, 250);
        recordBest(GAME_ID, 'Mixed slimes found', S.book.length);
        newEl.innerHTML = `${slimeIcon(info)}<div><small>NEW SLIME! ${S.book.length} of ${MIXES.length}</small><b>${info.name}</b><span>${info.about} All goo +${FIND_BONUS * 100}% forever, and here's ${fmt(bonus)} goo!</span></div>`;
        newEl.hidden = false;
        clearTimeout(newTimer); newTimer = window.setTimeout(() => (newEl.hidden = true), 4500);
      } else farm.float(x, y - 30, `${info.name}! +${fmt(mixGps(key), true)} goo/s`, '#fff2a8', true);
      update(true);
      return true;
    }

    function launch() {
      const gain = jellyGain();
      if (gain < 1) return;
      sfx.rocket();
      S.jelly += gain; S.launches++;
      recordStat(GAME_ID, 'Rocket launches');
      recordBest(GAME_ID, 'Star Jelly', S.jelly);
      const keep = { jelly: S.jelly, launches: S.launches, all: S.all, squishes: S.squishes, babies: S.babies, book: S.book };
      S = { ...fresh(), ...keep };
      farm.sync(S.owned, S.mash, S.pens, roomPerPen());
      save();
      showPanel(`<h2>🚀 Whoosh!</h2><p>Your slimes flew to the Slime Moon and sent back <b>${fmt(gain)} Star Jelly</b>.</p>
        <p>You have <b>${fmt(S.jelly)} Star Jelly</b> now, so every slime makes <b>+${fmt(S.jelly * JELLY_BONUS * 100)}%</b> goo. Time to build the farm again, faster!</p>
        <button class="sp-big" data-a="close">Let's go!</button>`);
      tab = 'slimes'; renderList();
    }

    // ---- saving ----
    function save() {
      S.t = Date.now();
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch { /* full */ }
      recordBest(GAME_ID, 'Most goo', Math.floor(S.all));
    }

    // ---- UI ----
    let toastTimer = 0;
    function toast(text: string) {
      toastEl.textContent = text; toastEl.hidden = false;
      clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (toastEl.hidden = true), 3200);
    }
    function showPanel(html: string) { overEl.innerHTML = `<div class="sp-panel">${html}</div>`; overEl.classList.add('on'); }
    function closePanel() { overEl.classList.remove('on'); overEl.innerHTML = ''; el.focus(); }
    const setMute = () => (muteBtn.textContent = localStorage.getItem(MUTE_KEY) === '1' ? '🔇' : '🔊');

    function title() {
      const saved = load();
      showPanel(`${LOGO_SLIME}<h1 class="sp-logo">SLIMEPOCULEPS</h1>
        <p class="sp-sub">Squish slimes. Get goo. Buy more slimes. Get MORE goo.</p>
        ${saved ? `<p class="sp-saved">Your farm: ${fmt(saved.goo)} goo · ${SLIMES.reduce((a, s) => a + saved.owned[s.id], 0) + Object.values(saved.mash).reduce((a, n) => a + n, 0)} slimes${saved.jelly ? ` · ${fmt(saved.jelly)} Star Jelly` : ''}</p>` : ''}
        <button class="sp-big" data-a="play">${saved ? 'Keep farming' : 'Start farming'}</button>
        <div class="sp-how">
          <div>👆 Tap slimes to squish out goo<span class="for-keys"> (or press Space)</span></div>
          <div>🫠 <b>Drag one slime onto another</b> to squish them into a brand-new slime. There are 55 to find!</div>
          <div>🟢 Buy slimes: they make goo all by themselves</div>
          <div>🪵 Slimes need room: buy pens · ⚙️ machines squish and breed for you</div>
          <div><span class="for-keys">⇧ Shift-click (or Max)</span><span class="for-touch">🛒 Max</span> buys as many as you can afford</div>
          <div>✨ Tap the golden goo drop when it shows up!</div>
          <div>🚀 At 1M goo, launch the Slime Rocket for Star Jelly (+10% goo each)</div>
        </div>
        <button class="sp-link" data-a="exit">← Back to games</button>`);
    }
    function menu() {
      showPanel(`<h2>Menu</h2>
        <p class="sp-stats">Goo ever made: <b>${fmt(S.all)}</b><br>Squishes: <b>${fmt(S.squishes)}</b> · Babies born: <b>${fmt(S.babies)}</b><br>Rocket launches: <b>${S.launches}</b> · Star Jelly: <b>${fmt(S.jelly)}</b></p>
        <button class="sp-big" data-a="close">Back to the farm</button>
        <button class="sp-btn" data-a="save">💾 Save</button>
        <button class="sp-btn" data-a="reset">🗑️ Start over</button>
        <button class="sp-link" data-a="exit">← Save and back to games</button>`);
    }

    function row(what: string, icon: string, name: string, about: string, owned: string, cost: number, ok: boolean, extra = '') {
      return `<button class="sp-row${ok ? '' : ' no'}" data-buy="${what}">
        <span class="sp-ic">${icon}</span>
        <span class="sp-mid"><b>${name}</b><small>${about}</small>${extra}</span>
        <span class="sp-right"><span class="sp-own">${owned}</span><span class="sp-cost">${fmt(Math.ceil(cost))} goo</span></span>
      </button>`;
    }
    function multInfo(base: number, g: number, have: number, cap: number) {
      const n = mode === 'max' ? Math.max(1, Math.min(cap, maxAfford(base, g, have, S.goo))) : Math.max(1, Math.min(Number(mode), cap === 0 ? Number(mode) : cap));
      return { n, cost: priceMany(base, g, have, n) };
    }
    let lastList = '';
    function renderList() {
      el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      el.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
      $('.sp-mode').hidden = tab === 'ups' || tab === 'rocket' || tab === 'book';
      let html = '';
      if (tab === 'slimes') {
        SLIMES.forEach((s, i) => {
          if (i > S.seen) return;
          if (i === S.seen && had(s.id) === 0 && S.goo < s.cost * 0.6) {
            html += `<div class="sp-row no locked"><span class="sp-ic">${slimeIcon(s, true)}</span><span class="sp-mid"><b>???</b><small>A new slime! Save up ${fmt(s.cost)} goo.</small></span></div>`;
            return;
          }
          const { n, cost } = multInfo(s.cost, GROWTH, had(s.id), space());
          html += row(`slime:${s.id}`, slimeIcon(s), s.name + (n > 1 ? ` ×${n}` : ''), s.about, String(S.owned[s.id]), cost,
            S.goo >= cost && space() > 0, `<small class="sp-g">+${fmt(oneGps(s.id), true)} goo/s each</small>`);
        });
      } else if (tab === 'book') {
        const mine = SLIMES.filter((s) => S.owned[s.id]);
        let idea: string | undefined;
        for (const a of mine) for (const b of mine) if ((a !== b || S.owned[a.id] > 1) && !S.book.includes(mixKey(a.id, b.id))) idea = `Try a <b>${a.name}</b> on ${a === b ? 'another one' : `a <b>${b.name}</b>`}!`;
        html += `<p class="sp-empty">Drag one slime onto another to squish them together. A mixed slime makes ${MIX_POWER}× what its two slimes made and only needs one spot. Each new kind makes all goo +${FIND_BONUS * 100}% forever.</p>
          <p class="sp-found"><b>${S.book.length} / ${MIXES.length} found</b> · +${fmt(S.book.length * FIND_BONUS * 100)}% goo${idea ? `<br>${idea}` : ''}</p><div class="sp-book">`;
        for (const m of MIXES) {
          const found = S.book.includes(m.id), [a, b] = m.mix;
          html += `<div class="${found ? '' : 'q'}" title="${found ? `${SLIME_BY_ID[a].name} + ${SLIME_BY_ID[b].name}` : 'Not found yet'}">${slimeIcon(m, !found)}<b>${found ? m.name : '???'}</b>${S.mash[m.id] ? `<i>×${S.mash[m.id]}</i>` : ''}</div>`;
        }
        html += '</div>';
      } else if (tab === 'pens') {
        const { n, cost } = multInfo(PEN_COST, PEN_GROWTH, S.pens - 1, Infinity);
        html += row('pen:', '🪵', 'Slime Pen' + (n > 1 ? ` ×${n}` : ''), `Room for ${roomPerPen()} more slimes.`, String(S.pens), cost, S.goo >= cost,
          `<small class="sp-g">${count()} / ${room()} slimes</small>`);
      } else if (tab === 'machines') {
        for (const m of MACHINES) {
          const { n, cost } = multInfo(m.cost, m.growth, S.mach[m.id], Infinity);
          const now = m.id === 'vacuum' ? `${S.mach.vacuum} squishes a second` : m.id === 'hut' ? (S.mach.hut ? `a baby every ${fmt(babyEvery(), true)}s` : 'no babies yet')
            : m.id === 'press' ? `+${S.mach.press * 2}% of goo/s per squish` : `+${fmt((Math.pow(1.05, S.mach.feeder) - 1) * 100)}% goo`;
          html += row(`mach:${m.id}`, m.icon, m.name + (n > 1 ? ` ×${n}` : ''), m.about, String(S.mach[m.id]), cost, S.goo >= cost, `<small class="sp-g">Now: ${now}</small>`);
        }
      } else if (tab === 'ups') {
        const ups = availableUps();
        if (!ups.length) html += `<p class="sp-empty">No upgrades right now. Get 10 of a slime, or make more goo, to find new ones.</p>`;
        else html += `<p class="sp-empty for-keys">Shift-click buys every upgrade you can afford.</p>`;
        for (const u of ups) {
          const sid = u.id.split('-')[0] as SlimeId;
          const icon = SLIME_BY_ID[sid] ? slimeIcon(SLIME_BY_ID[sid]) : u.id.startsWith('glove') ? '🧤' : '🏡';
          html += row(`up:${u.id}`, icon, u.name, u.about, '', u.cost, S.goo >= u.cost);
        }
      } else {
        const gain = jellyGain();
        const next = Math.pow(S.jelly + gain + 1, 2) * ROCKET_MIN;
        html += `<div class="sp-rocket">
          <div class="sp-rocket-art">🚀</div>
          <p>Launch your slimes to the Slime Moon! You start the farm over, but you get <b>Star Jelly</b>. Each Star Jelly makes all goo <b>+10%</b> forever.</p>
          <p>Star Jelly: <b>${fmt(S.jelly)}</b> (+${fmt(S.jelly * JELLY_BONUS * 100)}% goo)</p>
          <p>${S.all < ROCKET_MIN ? `Make ${fmt(ROCKET_MIN)} goo in all to fuel the rocket (${fmt(S.all)} so far).` : `Launching now gives <b>+${fmt(gain)} Star Jelly</b>. Next one at ${fmt(next)} goo made in all.`}</p>
          <button class="sp-big" data-a="launch" ${gain < 1 ? 'disabled' : ''}>Launch! (+${fmt(gain)} 🌟)</button>
        </div>`;
      }
      if (html !== lastList) { listEl.innerHTML = html; lastList = html; }
    }

    const babyEvery = () => 20 / Math.max(1, S.mach.hut);
    let shown = { slimes: -1, pens: -1 };
    function update(force = false) {
      gooEl.textContent = fmt(S.goo);
      rateEl.textContent = `${fmt(gps(), true)} goo/s`;
      roomEl.textContent = `🟢 ${count()} / ${room()}`;
      roomEl.classList.toggle('full', space() === 0);
      pairEl.hidden = space() > 0 || !pair();
      const next = SLIMES[S.seen + 1];
      if (S.seen < SLIMES.length - 1 && (had(SLIMES[S.seen].id) > 0 || (next && S.goo >= next.cost * 0.6))) S.seen++;
      const nUps = availableUps().filter((u) => u.cost <= S.goo).length;
      badgeEl.hidden = !nUps; badgeEl.textContent = String(nUps);
      if (force || shown.slimes !== count() || shown.pens !== S.pens) { farm.sync(S.owned, S.mash, S.pens, roomPerPen()); shown = { slimes: count(), pens: S.pens }; }
      renderList();
    }

    // ---- the loop ----
    let raf = 0, last = performance.now(), uiT = 0, vacT = 0, babyT = 0, saveT = 0;
    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      const real = Math.min(3600, (now - last) / 1000);
      last = now;
      if (running) { step(real); if (!overEl.classList.contains('on')) boost.step(real); }
      farm.frame(Math.min(0.1, real));
      uiT += real;
      if (uiT > 0.2) { uiT = 0; update(); }
    }
    function step(dt: number) {
      earn(gps() * dt);
      // Goo Vacuum.
      if (S.mach.vacuum) {
        vacT += dt * S.mach.vacuum;
        const n = Math.floor(vacT);
        if (n > 0) {
          vacT -= n;
          earn(n * squishPower()); S.squishes += n;
          for (let i = 0; i < Math.min(n, 3); i++) {
            const at = farm.squishRandom();
            if (at && Math.random() < 0.4) farm.float(at.x, at.y, '+' + fmt(squishPower() * Math.max(1, n / 3), true), '#bfe8ff');
          }
        }
      }
      // Breeding Huts.
      if (S.mach.hut) {
        babyT += dt;
        const every = babyEvery();
        let born = Math.floor(babyT / every);
        if (born > 0) {
          babyT -= born * every;
          born = Math.min(born, space());
          const parents = SLIMES.filter((s) => S.owned[s.id] >= 2);
          if (born > 0 && parents.length) {
            const total = parents.reduce((a, s) => a + S.owned[s.id], 0);
            for (let i = 0; i < born; i++) {
              let r = Math.random() * total;
              const p = parents.find((s) => (r -= S.owned[s.id]) < 0) ?? parents[0];
              S.owned[p.id]++; S.babies++;
            }
            if (born < 5) { const c = farm.center(); farm.float(c.x, c.y, `💕 baby slime${born > 1 ? ' ×' + born : ''}!`, '#ffc8e6'); sfx.baby(); }
          }
        }
      }
      saveT += dt;
      if (saveT > 15) { saveT = 0; save(); }
    }

    function start() {
      closePanel();
      if (running) return;
      running = true;
      el.querySelector<HTMLElement>('.sp-top')!.hidden = false;
      // Goo made while you were away.
      const away = Math.min(AWAY_MAX, (Date.now() - S.t) / 1000);
      if (S.t && away > 30 && slimeGps() > 0) {
        const got = slimeGps() * away * AWAY_RATE;
        earn(got);
        showPanel(`<h2>Welcome back!</h2><p>While you were gone, your slimes made <b>${fmt(got)} goo</b>.</p><button class="sp-big" data-a="close">Yay!</button>`);
      }
      S.t = Date.now();
      update(true);
    }

    // ---- input ----
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const tb = t.closest<HTMLElement>('[data-tab]');
      if (tb) { tab = tb.dataset.tab as Tab; return renderList(); }
      const mb = t.closest<HTMLElement>('[data-mode]');
      if (mb) { mode = mb.dataset.mode as typeof mode; return renderList(); }
      const bb = t.closest<HTMLElement>('[data-buy]');
      if (bb) return running && buy(bb.dataset.buy!, e.shiftKey);
      const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'play') start();
      else if (a === 'close') closePanel();
      else if (a === 'pair') { const q = pair(); if (q) combine(q[0], q[1], listEl.clientWidth / 2, 160); }
      else if (a === 'menu') menu();
      else if (a === 'save') { save(); toast('Saved! 💾'); closePanel(); }
      else if (a === 'mute') { localStorage.setItem(MUTE_KEY, localStorage.getItem(MUTE_KEY) === '1' ? '0' : '1'); setMute(); }
      else if (a === 'launch') {
        const b = t.closest<HTMLButtonElement>('button')!;
        if (b.dataset.sure) launch();
        else { b.dataset.sure = '1'; b.textContent = 'Tap again to launch! 🚀'; }
      } else if (a === 'reset') {
        const b = t.closest<HTMLButtonElement>('button')!;
        if (b.dataset.sure) { S = fresh(); save(); closePanel(); farm.sync(S.owned, S.mash, S.pens, roomPerPen()); update(true); toast('A brand new farm!'); }
        else { b.dataset.sure = '1'; b.textContent = 'Tap again to erase everything'; }
      } else if (a === 'exit') { if (running) save(); onExit(); }
    };
    const onPointer = (e: PointerEvent) => {
      if (!running || overEl.classList.contains('on')) return;
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (farm.hitLucky(x, y)) {
        const bonus = Math.max(100, gps() * 60, squishPower() * 30);
        earn(bonus); farm.lucky = null; sfx.lucky();
        farm.float(x, y, `✨ +${fmt(bonus)} goo!`, '#ffe066', true);
        return;
      }
      squish(x, y);
      if (farm.grab(x, y)) { drag = { id: e.pointerId, x, y, moved: false }; cv.setPointerCapture(e.pointerId); }
    };
    // Dragging a slime onto another one squishes them together.
    let drag: { id: number; x: number; y: number; moved: boolean } | null = null;
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 9) return;
      drag.moved = true;
      farm.dragTo(x, y, (a, b) => { const k = mixKey(a, b); return S.book.includes(k) ? MIX_BY_KEY[k].name : '???'; });
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved && e.type === 'pointerup';
      drag = null;
      const hit = farm.drop();
      if (moved && hit) { if (hit.a === null || hit.b === null) { sfx.no(); farm.float(hit.x, hit.y, 'Too squishy already!', '#ffd0a0'); } else if (combine(hit.a, hit.b, hit.x, hit.y)) farm.mashed(mixKey(hit.a, hit.b), hit.x, hit.y); }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); if (overEl.classList.contains('on') && running) closePanel(); else if (running) menu(); }
      else if ((e.key === ' ' || e.key === 'Enter') && running && !overEl.classList.contains('on')) {
        e.preventDefault();
        if (e.repeat) return;
        const c = farm.center(); squish(c.x + (Math.random() - 0.5) * 200, c.y + (Math.random() - 0.5) * 120);
      }
    };
    const onHide = () => { if (running && document.hidden) save(); };
    const ro = new ResizeObserver(() => farm.resize());

    el.addEventListener('click', onClick);
    cv.addEventListener('pointerdown', onPointer);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    el.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    ro.observe(cv);
    farm.resize();
    farm.sync(S.owned, S.mash, S.pens, roomPerPen());
    setMute();
    el.querySelector<HTMLElement>('.sp-top')!.hidden = true;
    renderList();
    title();
    raf = requestAnimationFrame(tick);
    el.focus();

    return () => {
      if (running) save();
      boost.stop();
      cancelAnimationFrame(raf);
      clearTimeout(toastTimer); clearTimeout(newTimer);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      el.remove();
    };
  },
};

export default game;

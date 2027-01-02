// Haunted House (Tim's handwritten page): "you start with a house and you make a haunted house. You can use
// g.coins to buy spooky items like spider webs. The scarier your house, the more people come to go through it.
// You choose how much they pay, but if it's too much they will slow down in coming. Your goal is to get
// 10,000,000,000 g.coins. Also you can use g.coins to get a bigger house. Also you can buy posters and signs
// etc. to get bonus customers." Original code and art, all drawn in code.
import { clicker } from '../../hub/mods/clicker';
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import {
  ADS, AD_MAX, GOAL, HOUSES, ITEMS, adMult, adPrice, fairPrice, fmt, fresh, full, houseFull, income, itemPrice, mood,
  scare, stepPrice, visitorRate, type State,
} from './data';
import { BOOTH_X, GROUND, HOUSE_X, PATH_Y, ROAD_Y, WH, WW, drawBooth, drawBus, drawCoin, drawHouse, drawSky, drawWalker, type Walker } from './render';

const GAME_ID = 'haunted-house';
const SAVE_KEY = 'haunted-house-v1';
const MUTE_KEY = 'haunted-house-muted';
/** While you're away: half speed, for up to 2 hours. */
const AWAY_RATE = 0.5;
const AWAY_MAX = 2 * 3600;

export const COIN_SVG = `<svg class="hh-coin" viewBox="0 0 20 24" aria-hidden="true"><ellipse cx="10" cy="12" rx="9" ry="11" fill="#7a5a10"/><ellipse cx="10" cy="11.4" rx="7.6" ry="9.6" fill="#ffd23a"/><path d="M6 10a4 4 0 0 1 8 0v5.5l-1.4-1.3-1.3 1.3-1.3-1.3-1.3 1.3-1.3-1.3L6 15.5z" fill="#fff"/><circle cx="8.6" cy="10" r=".9" fill="#222"/><circle cx="11.4" cy="10" r=".9" fill="#222"/></svg>`;

function readSave(): State | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const s = raw ? (JSON.parse(raw) as State) : null;
    if (!s || s.v !== 1) return null;
    const f = fresh();
    return { ...f, ...s, items: { ...s.items }, ads: { ...s.ads } };
  } catch {
    return null;
  }
}

// ---------- sound ----------
let actx: AudioContext | null = null;
let muted = localStorage.getItem(MUTE_KEY) === '1';
function audio() {
  if (muted) return null;
  try {
    actx ??= new AudioContext();
    if (actx.state === 'suspended') void actx.resume();
    return actx;
  } catch {
    return null;
  }
}
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.1, slide = 0, delay = 0) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur);
}
const sfx = {
  buy: () => {
    tone(392, 0.12, 'triangle', 0.08);
    tone(523, 0.16, 'triangle', 0.08, 0, 0.08);
  },
  nope: () => tone(140, 0.15, 'square', 0.04),
  coin: () => tone(1300 + Math.random() * 200, 0.06, 'triangle', 0.025),
  boo: () => {
    tone(180, 0.35, 'sawtooth', 0.05, 0.5);
    tone(90, 0.4, 'sine', 0.1, 0.6);
  },
  scream: () => tone(900 + Math.random() * 400, 0.35, 'sawtooth', 0.025, 1.6),
  house: () => [262, 311, 370, 466, 523].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, 0, i * 0.09)),
  bus: () => {
    tone(330, 0.12, 'square', 0.05);
    tone(330, 0.12, 'square', 0.05, 0, 0.18);
  },
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, 0, i * 0.14)),
};

const SKINS = ['#f2c9a0', '#e0ac7e', '#c68c5c', '#8d5a3a', '#5a3a26', '#ffdcbc'];
const SHIRTS = ['#e0443c', '#3c7be0', '#3cbf5a', '#e0b43c', '#a04ce0', '#e07a3c', '#3ccfd0', '#f06aa8'];
const HAIRS = ['#2a1a10', '#5a3a1a', '#d8b050', '#111', '#8a2a10', '#c8c8c8'];
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];

type Tab = 'items' | 'house' | 'ads';
interface Floater { x: number; y: number; text: string; color: string; life: number; size: number; coin?: boolean }

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Haunted House';
    root.innerHTML = `<div class="hh" tabindex="-1">
      <div class="hh-stage">
        <canvas class="hh-canvas"></canvas>
        <div class="hh-hud">
          <div class="hh-money"><b>${COIN_SVG}<span data-v="coins">0</span></b><span data-v="rate"></span></div>
          <div class="hh-btns"><button data-a="mute" title="Sound">${muted ? '🔇' : '🔊'}</button><button data-a="exit" title="Back to games">✕</button></div>
        </div>
        <div class="hh-goal"><div class="hh-goal-fill"></div><span data-v="goal"></span></div>
        <div class="hh-toast" hidden></div>
        <p class="hh-tip">Tap the house to BOO! for tips</p>
      </div>
      <div class="hh-panel">
        <div class="hh-ticket">
          <div class="hh-ticket-top"><span>🎟️ Ticket price</span><span class="hh-mood" data-v="mood"></span></div>
          <div class="hh-price">
            <button data-a="down" aria-label="Lower the price">−</button>
            <b>${COIN_SVG}<span data-v="price"></span></b>
            <button data-a="up" aria-label="Raise the price">+</button>
            <button class="hh-fair" data-a="fair">Fair price</button>
          </div>
          <small data-v="fairNote"></small>
        </div>
        <div class="hh-stats">
          <span>😱 Scare <b data-v="scare"></b></span>
          <span>🚶 <b data-v="people"></b></span>
          <span>📣 <b data-v="ads"></b></span>
        </div>
        <div class="hh-full" data-v="full" hidden>🚪 Your house is full! Raise the price or get a bigger house.</div>
        <div class="hh-tabs">
          <button data-tab="items" class="on">🕸️ Spooky</button>
          <button data-tab="house">🏠 House</button>
          <button data-tab="ads">📜 Ads</button>
        </div>
        <div class="hh-amt" data-v="amt"><span>Buy</span><button data-amt="1" class="on">×1</button><button data-amt="10">×10</button><button data-amt="max">Max</button></div>
        <div class="hh-list"></div>
      </div>
      <div class="hh-over"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.hh')!;
    const stage = el.querySelector<HTMLDivElement>('.hh-stage')!;
    const canvas = el.querySelector<HTMLCanvasElement>('.hh-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const list = el.querySelector<HTMLDivElement>('.hh-list')!;
    const over = el.querySelector<HTMLDivElement>('.hh-over')!;
    const toastEl = el.querySelector<HTMLDivElement>('.hh-toast')!;
    const tipEl = el.querySelector<HTMLParagraphElement>('.hh-tip')!;
    const amtEl = el.querySelector<HTMLDivElement>('[data-v="amt"]')!;
    const goalFill = el.querySelector<HTMLDivElement>('.hh-goal-fill')!;
    const v = (k: string) => el.querySelector<HTMLElement>(`[data-v="${k}"]`)!;

    let S: State = readSave() ?? fresh();
    let playing = false;
    let stopped = false;
    let tab: Tab = 'items';
    let amt: 1 | 10 | 'max' = 1;
    let raf = 0;
    let last = performance.now();
    let T = 0;
    let W = 800, H = 500, dpr = 1, k = 1, ox = 0, oy = 0;
    const walkers: Walker[] = [];
    const floaters: Floater[] = [];
    let acc = 0;
    let spawnT = 0;
    let saveT = 0;
    let uiT = 0;
    let toastT = 0;
    let screamT = 0;
    let coinT = 0;
    let bus: { x: number } | null = null;
    let busT = 45 + Math.random() * 30;
    let booTaps = 0;
    let scaredSinceStat = 0;
    let hiddenAt = 0;

    const layout = () => {
      const r = stage.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      // fit the 800 × 500 world, keeping the ground near the bottom
      k = Math.min(W / WW, H / (WH - 40));
      ox = (W - WW * k) / 2;
      oy = H - WH * k;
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
    const float = (x: number, y: number, text: string, color = '#ffe23a', size = 16, coin = false) => {
      if (floaters.length > 40) floaters.shift();
      floaters.push({ x, y, text, color, life: 1.3, size, coin });
    };
    const earn = (n: number) => {
      S.coins += n;
      S.made += n;
    };
    const boost = clicker({
      stage, thing: 'g.coins', raider: { name: 'Coin bandit', skin: '#9fd08a', shirt: '#4a3a7a', legs: '#2a2440', eyes: '#ffe23a' },
      have: () => S.coins, made: () => S.made, perSec: () => income(S) * pays(), perTap: () => booTip(),
      earn: (n) => { earn(n); }, lose: (n) => { S.coins = Math.max(0, S.coins - n); },
      tap: () => boo(HOUSE_X + (Math.random() - 0.5) * 140, GROUND - 40 - Math.random() * 90), fmt: (n) => fmt(n),
      gifts: {
        money: 'g.coins', fmt: (n) => fmt(n), have: () => S.coins, addMoney: (n) => { S.coins = Math.max(0, S.coins + n); }, perSec: () => income(S) * pays(),
        things: ITEMS.map((it) => ({
          id: it.id, name: it.name, icon: it.emoji, own: () => S.items[it.id] ?? 0, add: (n) => { S.items[it.id] = Math.max(0, (S.items[it.id] ?? 0) + n); },
          full: () => (it.house > S.house ? `needs the ${HOUSES[it.house].name} first` : ''),
        })),
        upgrades: ADS, hasUpgrade: (id) => S.ads[id] ?? 0,
        facts: () => [['🏠 House', HOUSES[S.house].name], ['🎟️ Ticket price', fmt(S.price)], ['👥 Visitors', fmt(S.visitors)], ['Coins made ever', fmt(S.made)]],
        changed: () => { syncPrice(); render(true); save(); },
      },
    });
    // every couple of minutes a full moon comes up and everybody pays triple for a while
    const MOON = { every: 100, lasts: 30, pays: 3 };
    let moonT = -45;
    const pays = () => boost.income() * (moonT > 0 ? MOON.pays : 1);
    const stepMoon = (dt: number) => {
      if (S.made < 100) return;
      if (moonT > 0) {
        moonT -= dt;
        if (moonT <= 0) { moonT = -MOON.every; toast('The full moon went down. Another one is on its way.'); }
        else toast(`🌕 <b>FULL MOON! Everyone pays ×${MOON.pays}</b> · ${Math.ceil(moonT)}s`, 0.5);
      } else if ((moonT += dt) >= 0) { moonT = MOON.lasts; sfx.bus(); }
    };
    const booTip = () => Math.max(1, Math.floor(S.price * 0.5 * boost.tapPower() * (moonT > 0 ? MOON.pays : 1)));
    const boo = (wx: number, wy: number) => {
      const tip = booTip();
      earn(tip);
      sfx.boo();
      float(wx, wy - 10, 'BOO!', '#e8d8ff', 26);
      float(wx + 10, wy + 14, `+${fmt(tip)}`, '#ffe23a', 15, true);
      for (const p of walkers) if (p.phase !== 'inside' && Math.hypot(p.x - wx, p.y - wy) < 80) p.jump = 1;
    };
    const syncPrice = () => {
      if (!S.priceSet) S.price = fairPrice(S);
    };
    const awayPay = (sec: number) => {
      const secs = Math.min(AWAY_MAX, Math.max(0, sec));
      if (secs < 30) return;
      syncPrice();
      const got = Math.floor(income(S) * secs * AWAY_RATE);
      if (got <= 0) return;
      earn(got);
      S.visitors += Math.floor(visitorRate(S) * secs * AWAY_RATE);
      toast(`👻 While you were away, people kept coming: <b>+${fmt(got)} g.coins</b>`, 5);
    };

    // ---------- buying ----------
    const howMany = (price: (i: number) => number, max: number) => {
      const want = amt === 'max' ? Infinity : amt;
      let n = 0, total = 0;
      while (n < want && n < max) {
        const p = price(n);
        if (total + p > S.coins) break;
        total += p;
        n++;
      }
      return { n, total };
    };
    const itemBuy = (id: string) => {
      const it = ITEMS.find((i) => i.id === id)!;
      if (it.house > S.house) return;
      const have = S.items[id] ?? 0;
      const { n, total } = howMany((i) => Math.ceil(it.cost * 1.15 ** (have + i)), Infinity);
      if (!n) return sfx.nope();
      S.coins -= total;
      S.items[id] = have + n;
      sfx.buy();
      syncPrice();
      recordStat(GAME_ID, 'Spooky items bought', n);
      float(HOUSE_X, GROUND - 120, `${it.emoji} +${fmt(it.scare * n * HOUSES[S.house].mult)} scare`, '#c9ff8a', 18);
      render(true);
    };
    const adBuy = (id: string) => {
      const ad = ADS.find((a) => a.id === id)!;
      const lvl = S.ads[id] ?? 0;
      const { n, total } = howMany((i) => Math.ceil(ad.cost * 4 ** (lvl + i)), AD_MAX - lvl);
      if (!n) return sfx.nope();
      S.coins -= total;
      S.ads[id] = lvl + n;
      sfx.buy();
      float(BOOTH_X, PATH_Y - 120, `${ad.emoji} +${Math.round(ad.bonus * n * 100)}% customers`, '#8ae0ff', 18);
      render(true);
    };
    const houseBuy = () => {
      const next = HOUSES[S.house + 1];
      if (!next) return;
      if (S.coins < next.cost) return sfx.nope();
      S.coins -= next.cost;
      S.house++;
      sfx.house();
      syncPrice();
      recordBest(GAME_ID, 'Biggest house', S.house + 1);
      toast(`🏠 You moved into the <b>${next.name}</b>! New spooky things to buy.`, 4);
      tab = 'items';
      render(true);
    };

    // ---------- the side panel ----------
    const moodText = {
      cheap: '😀 Cheap! A few more people come',
      fair: '🙂 Fair price',
      pricey: '😬 Pricey: fewer people come',
      tooMuch: '😡 Way too much! Hardly anyone comes',
    };
    const listHtml = () => {
      if (tab === 'items') {
        return ITEMS.filter((it) => it.house <= S.house + 1).map((it) => {
          const locked = it.house > S.house;
          const have = S.items[it.id] ?? 0;
          return `<div class="hh-row${locked ? ' locked' : ''}" data-buy="item" data-id="${it.id}" role="button" tabindex="0">
            <span class="hh-ic">${it.emoji}</span>
            <span class="hh-info"><b>${it.name}${have ? ` <em>×${have}</em>` : ''}</b>
              <small>${locked ? `🔒 Needs the ${HOUSES[it.house].name}` : `+${fmt(it.scare * HOUSES[S.house].mult)} scare each. ${it.blurb}`}</small></span>
            <span class="hh-cost" data-cost></span>
          </div>`;
        }).join('');
      }
      if (tab === 'ads') {
        return ADS.map((ad) => {
          const lvl = S.ads[ad.id] ?? 0;
          const stars = '★'.repeat(lvl) + '☆'.repeat(AD_MAX - lvl);
          return `<div class="hh-row${lvl >= AD_MAX ? ' done' : ''}" data-buy="ad" data-id="${ad.id}" role="button" tabindex="0">
            <span class="hh-ic">${ad.emoji}</span>
            <span class="hh-info"><b>${ad.name} <em class="hh-stars">${stars}</em></b>
              <small>+${Math.round(ad.bonus * 100)}% customers each level. ${ad.blurb}</small></span>
            <span class="hh-cost" data-cost></span>
          </div>`;
        }).join('');
      }
      const next = HOUSES[S.house + 1];
      const cur = HOUSES[S.house];
      const newItems = ITEMS.filter((it) => it.house === S.house + 1).map((it) => it.emoji + ' ' + it.name).join(', ');
      return `<div class="hh-housecard">
          <small>Your house</small><b>🏠 ${cur.name}</b>
          <span>Up to <b>${cur.cap * 60}</b> people a minute · scare ×${cur.mult}</span>
        </div>
        ${next ? `<div class="hh-row hh-next" data-buy="house" role="button" tabindex="0">
          <span class="hh-ic">🏚️</span>
          <span class="hh-info"><b>Move to the ${next.name}</b>
            <small>Up to ${next.cap * 60} people a minute, every item's scare ×${next.mult}${newItems ? `, and new spooky things: ${newItems}` : ''}.</small></span>
          <span class="hh-cost" data-cost></span>
        </div>` : `<p class="hh-note">👑 You have the biggest house there is!</p>`}
        <div class="hh-houses">${HOUSES.map((h, i) => `<span class="${i < S.house ? 'past' : i === S.house ? 'now' : ''}">${i <= S.house ? '✓' : '·'} ${h.name}</span>`).join('')}</div>`;
    };
    const costOf = (row: HTMLElement): { price: number; can: boolean; label: string } => {
      const id = row.dataset.id!;
      if (row.dataset.buy === 'item') {
        const it = ITEMS.find((i) => i.id === id)!;
        if (it.house > S.house) return { price: 0, can: false, label: '' };
        const have = S.items[id] ?? 0;
        const { n, total } = howMany((i) => Math.ceil(it.cost * 1.15 ** (have + i)), Infinity);
        const p = n ? total : itemPrice(S, it);
        return { price: p, can: n > 0, label: `${n > 1 ? `×${n} ` : ''}${fmt(p)}` };
      }
      if (row.dataset.buy === 'ad') {
        const ad = ADS.find((a) => a.id === id)!;
        const lvl = S.ads[id] ?? 0;
        if (lvl >= AD_MAX) return { price: 0, can: false, label: 'MAX' };
        const { n, total } = howMany((i) => Math.ceil(ad.cost * 4 ** (lvl + i)), AD_MAX - lvl);
        const p = n ? total : adPrice(S, ad);
        return { price: p, can: n > 0, label: `${n > 1 ? `×${n} ` : ''}${fmt(p)}` };
      }
      const next = HOUSES[S.house + 1];
      return { price: next?.cost ?? 0, can: !!next && S.coins >= next.cost, label: next ? fmt(next.cost) : '' };
    };

    const render = (rebuild = false) => {
      if (rebuild) {
        list.innerHTML = listHtml();
        el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
        amtEl.hidden = tab === 'house';
      }
      list.querySelectorAll<HTMLElement>('[data-buy]').forEach((row) => {
        const c = costOf(row);
        row.classList.toggle('can', c.can);
        const costEl = row.querySelector<HTMLElement>('[data-cost]');
        if (costEl) costEl.innerHTML = c.label ? (c.label === 'MAX' ? 'MAX' : `${COIN_SVG}${c.label}`) : '';
      });
      syncPrice();
      v('coins').textContent = fmt(S.coins);
      v('coins').title = full(S.coins);
      const rate = visitorRate(S);
      const inc = income(S) * pays();
      v('rate').textContent = `+${inc < 10 ? inc.toFixed(1) : fmt(inc)} a second`;
      v('price').textContent = fmt(S.price);
      v('mood').textContent = moodText[mood(S)];
      v('fairNote').textContent = S.priceSet ? `Fair price now: ${fmt(fairPrice(S))} g.coins` : 'Following the fair price as your house gets scarier';
      el.querySelector('[data-a="fair"]')!.classList.toggle('on', !S.priceSet);
      v('scare').textContent = fmt(scare(S));
      v('people').textContent = `${rate * 60 >= 100 ? fmt(rate * 60) : (rate * 60).toFixed(0)} people a min`;
      v('ads').textContent = `+${Math.round((adMult(S) - 1) * 100)}%`;
      v('full').hidden = !houseFull(S);
      const pct = Math.min(1, S.coins / GOAL);
      goalFill.style.width = `${Math.max(0.5, Math.log10(S.coins + 1) / 10 * 100)}%`;
      v('goal').textContent = `Goal: ${full(Math.min(S.coins, GOAL))} / ${full(GOAL)} g.coins${pct >= 1 ? ' ✓' : ''}`;
    };

    // ---------- screens ----------
    const showTitle = () => {
      const saved = readSave();
      over.hidden = false;
      over.innerHTML = `<div class="hh-card">
        <div class="hh-big">🏚️👻</div>
        <h1>Haunted House</h1>
        <p>Start with a little house and turn it into the scariest haunted house in town! Buy spooky things with ${COIN_SVG} <b>g.coins</b>. The scarier your house, the more people come. You pick the ticket price, but if it's too much, people stop coming.</p>
        <p class="hh-goaltext">🏆 Goal: <b>${full(GOAL)}</b> g.coins</p>
        ${saved && saved.made > 0 ? `<button class="hh-go" data-a="continue">Keep haunting (${fmt(saved.coins)} g.coins)</button>
          <button class="hh-small" data-a="new">New house</button>` : `<button class="hh-go" data-a="start">Start haunting!</button>`}
        <button class="hh-small" data-a="exit">← Games</button>
      </div>`;
    };
    const showWin = () => {
      over.hidden = false;
      const mins = Math.round(S.time / 60);
      over.innerHTML = `<div class="hh-card hh-win">
        <div class="hh-big">🏆👻🏆</div>
        <h1>You did it!</h1>
        <p>You got <b>${full(GOAL)}</b> g.coins! Your ${HOUSES[S.house].name} is the scariest haunted house in the world.</p>
        <p>😱 ${full(S.visitors)} people scared · ⏱️ ${mins} minutes</p>
        <button class="hh-go" data-a="keep">Keep playing</button>
        <button class="hh-small" data-a="exit">← Games</button>
      </div>`;
      sfx.win();
    };
    const startPlay = (fromSave: boolean) => {
      over.hidden = true;
      over.innerHTML = '';
      playing = true;
      if (fromSave) awayPay((Date.now() - S.savedAt) / 1000);
      syncPrice();
      render(true);
      el.focus();
    };

    // ---------- input ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a) {
        if (a === 'exit') return onExit();
        if (a === 'mute') {
          muted = !muted;
          localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
          t.closest('button')!.textContent = muted ? '🔇' : '🔊';
        } else if (a === 'start') {
          S = fresh();
          startPlay(false);
        } else if (a === 'continue') {
          S = readSave() ?? fresh();
          startPlay(true);
        } else if (a === 'new') {
          const b = t.closest('button')!;
          if (b.dataset.sure) {
            S = fresh();
            save();
            startPlay(false);
          } else {
            b.dataset.sure = '1';
            b.textContent = 'Sure? Your house will be gone. Tap again';
          }
        } else if (a === 'keep') {
          over.hidden = true;
          over.innerHTML = '';
        } else if (a === 'up' || a === 'down') {
          S.price = stepPrice(S.price, a === 'up');
          S.priceSet = true;
          tone(a === 'up' ? 700 : 500, 0.05, 'triangle', 0.05);
          render();
        } else if (a === 'fair') {
          S.priceSet = false;
          syncPrice();
          tone(600, 0.08, 'triangle', 0.05);
          render();
        }
        return;
      }
      const tb = t.closest<HTMLElement>('[data-tab]');
      if (tb) {
        tab = tb.dataset.tab as Tab;
        render(true);
        return;
      }
      const am = t.closest<HTMLElement>('[data-amt]');
      if (am) {
        amt = am.dataset.amt === 'max' ? 'max' : (Number(am.dataset.amt) as 1 | 10);
        amtEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === am));
        render();
        return;
      }
      const row = t.closest<HTMLElement>('[data-buy]');
      if (row && playing) {
        if (row.dataset.buy === 'item') itemBuy(row.dataset.id!);
        else if (row.dataset.buy === 'ad') adBuy(row.dataset.id!);
        else houseBuy();
      }
    });

    // tapping the scene: the tour bus, or BOO!
    canvas.addEventListener('pointerdown', (e) => {
      if (!playing || !over.hidden) return;
      const r = canvas.getBoundingClientRect();
      const wx = (e.clientX - r.left - ox) / k;
      const wy = (e.clientY - r.top - oy) / k;
      if (bus && Math.abs(wx - bus.x) < 60 && wy > ROAD_Y - 80 && wy < ROAD_Y + 20) {
        const bonus = Math.max(30, Math.floor(income(S) * pays() * 45));
        const people = Math.max(12, Math.floor(visitorRate(S) * 45));
        earn(bonus);
        S.visitors += people;
        scaredSinceStat += people;
        sfx.bus();
        float(bus.x, ROAD_Y - 60, `🚌 A whole tour! +${fmt(bonus)}`, '#ffe23a', 22, true);
        for (let i = 0; i < 6; i++) spawn(1, true, bus.x + (i - 3) * 14);
        bus = null;
        busT = 70 + Math.random() * 60;
        return;
      }
      boost.tapped();
      boo(wx, wy);
      booTaps++;
      if (booTaps === 8) tipEl.hidden = true;
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (playing && !over.hidden && over.querySelector('[data-a="keep"]')) {
          over.hidden = true;
          return;
        }
        onExit();
        return;
      }
      if (!playing || !over.hidden) return;
      if (e.key === '+' || e.key === '=' || e.key === ']') el.querySelector<HTMLButtonElement>('[data-a="up"]')!.click();
      else if (e.key === '-' || e.key === '_' || e.key === '[') el.querySelector<HTMLButtonElement>('[data-a="down"]')!.click();
      else if (e.key === 'f' || e.key === 'F') el.querySelector<HTMLButtonElement>('[data-a="fair"]')!.click();
      else if (e.key === '1' || e.key === '2' || e.key === '3') {
        tab = (['items', 'house', 'ads'] as Tab[])[Number(e.key) - 1];
        render(true);
      }
    };
    addEventListener('keydown', onKey);
    const onSave = () => save();
    window.addEventListener('games:save', onSave);
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        if (playing) save();
        hiddenAt = Date.now();
      } else if (hiddenAt && playing) {
        awayPay((Date.now() - hiddenAt) / 1000);
        hiddenAt = 0;
        render();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);
    layout();

    // ---------- people ----------
    function spawn(n: number, paid = false, x = -20) {
      walkers.push({
        x, y: paid ? ROAD_Y - 20 : PATH_Y, phase: 'in', wp: paid ? 1 : 0, wait: 0, n, paid,
        skin: pick(SKINS), shirt: pick(SHIRTS), hair: pick(HAIRS), kid: Math.random() < 0.35, jump: 0,
      });
    }
    const IN_PATH: [number, number][] = [[BOOTH_X + 18, PATH_Y], [HOUSE_X, PATH_Y], [HOUSE_X, GROUND + 2]];
    const OUT_PATH: [number, number][] = [[HOUSE_X + 14, PATH_Y + 6], [WW + 40, PATH_Y + 6]];
    const moveTo = (p: Walker, tx: number, ty: number, sp: number, dt: number) => {
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d <= sp * dt) {
        p.x = tx;
        p.y = ty;
        return true;
      }
      p.x += (dx / d) * sp * dt;
      p.y += (dy / d) * sp * dt;
      return false;
    };
    const stepPeople = (dt: number) => {
      const rate = visitorRate(S);
      acc += rate * dt;
      spawnT -= dt;
      if (spawnT <= 0 && acc >= 1 && walkers.length < 40) {
        const n = Math.floor(acc);
        acc -= n;
        spawn(n);
        spawnT = Math.max(0.45, 1 / Math.max(rate, 0.01)) * (0.7 + Math.random() * 0.6);
      }
      for (let i = walkers.length - 1; i >= 0; i--) {
        const p = walkers[i];
        if (p.jump > 0) p.jump -= dt * 4;
        if (p.phase === 'in') {
          if (p.wait > 0) {
            p.wait -= dt;
            continue;
          }
          const [tx, ty] = IN_PATH[p.wp];
          if (moveTo(p, tx, ty, 85, dt)) {
            if (p.wp === 0 && !p.paid) {
              p.paid = true;
              p.wait = 0.35;
              const got = Math.floor(p.n * S.price * pays());
              earn(got);
              S.visitors += p.n;
              scaredSinceStat += p.n;
              coinT -= 1;
              if (coinT <= 0) {
                sfx.coin();
                coinT = 3;
              }
              float(BOOTH_X, PATH_Y - 100, `+${fmt(got)}`, '#ffe23a', 15, true);
            }
            p.wp++;
            if (p.wp >= IN_PATH.length) {
              p.phase = 'inside';
              p.wait = 1.2 + Math.random() * 1.6;
            }
          }
        } else if (p.phase === 'inside') {
          p.wait -= dt;
          if (p.wait <= 0) {
            p.phase = 'out';
            p.wp = 0;
            p.wait = 1.4;
            if (screamT <= 0) {
              sfx.scream();
              screamT = 0.8;
            }
          }
        } else {
          p.wait -= dt;
          const [tx, ty] = OUT_PATH[p.wp];
          if (moveTo(p, tx, ty, 170, dt) && ++p.wp >= OUT_PATH.length) walkers.splice(i, 1);
        }
      }
    };

    // ---------- drawing ----------
    const draw = () => {
      const c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#070818';
      c.fillRect(0, 0, W, H);
      c.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
      const x0 = -ox / k, y0 = -oy / k, w = W / k, h = H / k;
      const sc = scare(S);
      drawSky(c, x0, y0, w, h, T, sc);
      drawHouse(c, S, sc, T);
      drawBooth(c, fmt(S.price), T);
      const sorted = walkers.filter((p) => p.phase !== 'inside').sort((a, b) => a.y - b.y);
      for (const p of sorted) drawWalker(c, p, T);
      for (const p of sorted) {
        if (p.phase === 'out' && p.wait > 0) {
          c.fillStyle = '#fff';
          c.beginPath();
          c.roundRect(p.x - 22, p.y - 62, 44, 16, 8);
          c.fill();
          c.fillStyle = '#c8203a';
          c.font = 'bold 10px sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('AAAH!', p.x, p.y - 54);
        }
      }
      if (bus) drawBus(c, bus.x, T);
      for (const f of floaters) {
        const a = Math.min(1, f.life * 1.5);
        c.globalAlpha = a;
        c.font = `900 ${f.size}px ui-rounded, system-ui, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = 4;
        c.strokeStyle = 'rgba(10,5,20,.8)';
        const tw = f.coin ? c.measureText(f.text).width / 2 + f.size * 0.6 : 0;
        if (f.coin) drawCoin(c, f.x - tw + f.size * 0.3, f.y, f.size * 0.5);
        c.strokeText(f.text, f.x + (f.coin ? f.size * 0.4 : 0), f.y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x + (f.coin ? f.size * 0.4 : 0), f.y);
        c.globalAlpha = 1;
      }
    };

    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      T += dt;
      if (playing) {
        S.time += dt;
        syncPrice();
        stepPeople(dt);
        boost.step(dt);
        stepMoon(dt);
        screamT -= dt;
        busT -= dt;
        if (!bus && busT <= 0 && S.made > 50) {
          bus = { x: WW + 60 };
          sfx.bus();
        }
        if (bus) {
          bus.x -= 55 * dt;
          if (bus.x < -80) {
            bus = null;
            busT = 50 + Math.random() * 50;
          }
        }
        if (!S.won && S.coins >= GOAL) {
          S.won = true;
          recordStat(GAME_ID, 'Games won');
          save();
          showWin();
        }
        saveT += dt;
        if (saveT > 5) {
          saveT = 0;
          save();
          recordBest(GAME_ID, 'Most g.coins made', Math.floor(S.made));
          if (scaredSinceStat > 0) {
            recordStat(GAME_ID, 'People scared', scaredSinceStat);
            scaredSinceStat = 0;
          }
        }
        uiT -= dt;
        if (uiT <= 0) {
          uiT = 0.2;
          render();
        }
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life -= dt;
        f.y -= dt * 40;
        if (f.life <= 0) floaters.splice(i, 1);
      }
      if (toastT > 0 && (toastT -= dt) <= 0) toastEl.hidden = true;
      draw();
      raf = requestAnimationFrame(frame);
    };
    // the house stands behind the title screen
    showTitle();
    render(true);
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      boost.stop();
      if (playing) {
        save();
        recordBest(GAME_ID, 'Most g.coins made', Math.floor(S.made));
        if (scaredSinceStat > 0) recordStat(GAME_ID, 'People scared', scaredSinceStat);
      }
      removeEventListener('keydown', onKey);
      window.removeEventListener('games:save', onSave);
      document.removeEventListener('visibilitychange', onHide);
      ro.disconnect();
      root.innerHTML = '';
    };
  },
};
export default game;

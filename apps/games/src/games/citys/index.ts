// Citys: you wander out of the desert into the town of Mirage Springs. Farm, pick up trash, shake bushes,
// sell things, make friends (and maybe get married), upgrade your house, and don't stay up past midnight!
import './style.css';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { isSoundOff, setSoundOff, sfx, stopAudio, unlockAudio } from './audio';
import {
  BABY_NAMES, BEST_FRIENDS_AT, BUSH_DROPS, DAYS_PER_SEASON, FRIENDS_AT, HOUSE_LEVELS, ITEMS, MARRY_AT, MAX_HEARTS, PEOPLE,
  RAIN_CHANCE, SEASONS, SEASON_ICON, SEASON_NAME, TALK_COOLDOWN, TRASH, XP_TALK, giftXp, heartCost, item, person,
  type Person, type Season,
} from './data';
import { BUILDINGS, ENTRANCE, FOUNTAIN, G, H, HANGOUTS, W, buildTown, roomFor, type Room } from './map';
import { together, nameTag as friendTag } from '../../net/together';
import { drawBlocky, lookOf, stride } from '../../hub/blocky';
import { onBoost, pile } from '../../hub/boosts';
import { drawBuilding, drawBush, drawFurn, drawPalm, drawPerson, emoji, hash, round, type Hair } from './render';

const GAME_ID = 'citys';
const SAVE_KEY = 'citys-save-v1';
const START_MIN = 6 * 60;
const MIDNIGHT = 24 * 60;
const PLAYER_COLORS: [string, string, string] = ['#2fa59a', '#f0c8a0', '#5a3a20'];

interface Friend { xp: number; hearts: number; lastTalk: number; seen: number; known: Record<string, string> }
interface Plot { seed: string | null; age: number; ripe: boolean }
interface Kid { name: string; born: number; adopted: boolean }
interface Save {
  v: 1;
  day: number;
  minute: number;
  money: number;
  inv: [string, number][];
  sel: string;
  scene: string;
  px: number;
  py: number;
  dir: number;
  houseLevel: number;
  plots: Record<string, Plot>;
  trash: { x: number; y: number; id: string }[];
  shaken: number[];
  rain: boolean;
  friends: Record<string, Friend>;
  spouse: string | null;
  kids: Kid[];
  babyDue: number | null;
  babyAdopt: boolean;
}
interface Npc { id: string; x: number; y: number; tx: number; ty: number; dir: number; walk: number; wait: number; talking: number }
interface Drop { x: number; y: number; v: number; len: number }
interface Pop { x: number; y: number; text: string; life: number }

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]]; // down, left, right, up

function freshSave(): Save {
  const friends: Record<string, Friend> = {};
  for (const p of PEOPLE) friends[p.id] = { xp: 0, hearts: 0, lastTalk: -99999, seen: 0, known: {} };
  return {
    v: 1, day: 0, minute: 9 * 60, money: 500, inv: [['onion-seeds', 6]], sel: 'hand', scene: 'town',
    px: ENTRANCE.x, py: ENTRANCE.y - 2, dir: 3, houseLevel: 0, plots: {}, trash: [], shaken: [], rain: false,
    friends, spouse: null, kids: [], babyDue: null, babyAdopt: false,
  };
}
function loadSave(): Save | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Save;
    if (s.v !== 1) return null;
    const f = freshSave();
    for (const p of PEOPLE) s.friends[p.id] ??= f.friends[p.id];
    return s;
  } catch {
    return null;
  }
}

const HOE_SVG = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M5 21L17 6" stroke="#8a5a32" stroke-width="2.6" stroke-linecap="round"/><path d="M14 3h7l-2 5h-4z" fill="#9aa3ad" stroke="#4a5058" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="ct">
      <canvas class="ct-canvas"></canvas>
      <div class="ct-hud" hidden>
        <div class="ct-clock"><div class="ct-date"></div><div class="ct-time"></div></div>
        <div class="ct-right">
          <div class="ct-money">🪙 <b>0</b></div>
          <button data-b="friends" title="Friends (F)">📖</button>
          <button data-b="menu" title="Menu (Esc)">☰</button>
          <button data-b="exit" title="Back to games">✕</button>
        </div>
      </div>
      <div class="ct-bottom" hidden>
        <div class="ct-hint"></div>
        <div class="ct-bar"></div>
      </div>
      <div class="ct-toasts"></div>
      <div class="ct-modal" hidden><div class="ct-card"></div></div>
      <button class="ct-skip" hidden>Skip ⏭</button>
    </div>`;
    const el = root.querySelector('.ct') as HTMLDivElement;
    const canvas = el.querySelector('canvas') as HTMLCanvasElement;
    const c = canvas.getContext('2d')!;
    const hud = el.querySelector('.ct-hud') as HTMLDivElement;
    const bottom = el.querySelector('.ct-bottom') as HTMLDivElement;
    const dateEl = el.querySelector('.ct-date') as HTMLDivElement;
    const timeEl = el.querySelector('.ct-time') as HTMLDivElement;
    const moneyEl = el.querySelector('.ct-money b') as HTMLElement;
    const hintEl = el.querySelector('.ct-hint') as HTMLDivElement;
    const barEl = el.querySelector('.ct-bar') as HTMLDivElement;
    const toastsEl = el.querySelector('.ct-toasts') as HTMLDivElement;
    const modal = el.querySelector('.ct-modal') as HTMLDivElement;
    const card = el.querySelector('.ct-card') as HTMLDivElement;
    const skipBtn = el.querySelector('.ct-skip') as HTMLButtonElement;

    const town = buildTown();
    let S: Save = loadSave() ?? freshSave();
    let mode: 'title' | 'intro' | 'play' = 'title';
    let introT = 0;
    let stopped = false;
    let raf = 0;
    let last = performance.now();
    let t = 0;
    let dpr = 1;
    let vw = 0;
    let vh = 0;
    let ts = 40; // tile size in css px
    let room: Room | null = null;
    let walkT = 0;
    let moving = false;
    let fade = 0; // screen fade for sleeping / fainting
    let saveTimer = 0;
    let modalOpen = false;
    let fainting = false;
    let onModalClose: (() => void) | null = null;
    const keys = new Set<string>();
    let target: { x: number; y: number; act: { x: number; y: number } | null; npc: string | null; stuck: number } | null = null;
    let holding = false;
    const npcs: Npc[] = PEOPLE.map((p) => ({ id: p.id, x: HANGOUTS[p.id].x + 0.5, y: HANGOUTS[p.id].y + 0.5, tx: HANGOUTS[p.id].x + 0.5, ty: HANGOUTS[p.id].y + 0.5, dir: 0, walk: 0, wait: rand(0, 3), talking: 0 }));
    const shakeAnim = new Map<number, number>();
    const pops: Pop[] = [];
    let drops: Drop[] = [];
    let lastMinuteShown = -1;

    // ---------- helpers ----------
    const season = (): Season => SEASONS[Math.floor(S.day / DAYS_PER_SEASON) % 4];
    const winter = () => season() === 'winter';
    const absMin = () => S.day * 1440 + S.minute;
    const count = (id: string) => S.inv.find((e) => e[0] === id)?.[1] ?? 0;
    function addItem(id: string, n = 1) {
      const e = S.inv.find((x) => x[0] === id);
      if (e) e[1] += n;
      else S.inv.push([id, n]);
      renderBar();
    }
    function takeItem(id: string, n = 1) {
      const e = S.inv.find((x) => x[0] === id);
      if (!e) return false;
      e[1] -= n;
      if (e[1] <= 0) {
        S.inv = S.inv.filter((x) => x !== e);
        if (S.sel === id) S.sel = 'hand';
      }
      renderBar();
      return true;
    }
    onBoost('cash', () => { if (mode !== 'play') return false; setMoney(S.money + pile(200, S.money)); });
    function setMoney(v: number) {
      S.money = Math.max(0, Math.floor(v));
      moneyEl.textContent = S.money.toLocaleString();
    }
    function toast(text: string, ms = 2800) {
      const d = document.createElement('div');
      d.className = 'ct-toast';
      d.textContent = text;
      toastsEl.appendChild(d);
      while (toastsEl.children.length > 3) toastsEl.firstElementChild?.remove();
      setTimeout(() => d.remove(), ms);
    }
    function pop(x: number, y: number, text: string) {
      pops.push({ x, y, text, life: 1.4 });
    }
    function save() {
      if (mode !== 'play') return;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch { /* full or private */ }
    }
    const hourOf = (m: number) => Math.floor(m / 60) % 24;
    function clockText(m: number) {
      const h = hourOf(m);
      const mm = Math.floor(m % 60);
      return `${h % 12 === 0 ? 12 : h % 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
    }
    function weatherText() {
      if (!S.rain) return winter() ? '⛅ Cold' : '☀️ Sunny';
      return winter() ? '🌨️ Snow' : '🌧️ Rain';
    }
    function updateHud() {
      const sea = season();
      dateEl.textContent = `${SEASON_ICON[sea]} ${SEASON_NAME[sea]} ${(S.day % DAYS_PER_SEASON) + 1} · Year ${Math.floor(S.day / (DAYS_PER_SEASON * 4)) + 1} · ${weatherText()}`;
      const m = Math.floor(S.minute);
      if (m !== lastMinuteShown) {
        lastMinuteShown = m;
        timeEl.textContent = clockText(m);
        timeEl.classList.toggle('late', m >= 22 * 60);
      }
    }
    const statusOf = (f: Friend, id: string) =>
      S.spouse === id ? 'Married 💍' : f.hearts >= MARRY_AT && !S.spouse ? 'Could marry 💍' : f.hearts >= BEST_FRIENDS_AT ? 'Best friends' : f.hearts >= FRIENDS_AT ? 'Friends' : f.hearts >= 1 ? 'Getting to know you' : 'Stranger';
    function heartsHtml(f: Friend) {
      let s = '';
      for (let i = 0; i < MAX_HEARTS; i++) s += `<span class="${i < f.hearts ? 'on' : ''}">${i < f.hearts ? '❤️' : '🤍'}</span>`;
      return `<div class="ct-hearts">${s}</div>`;
    }
    function xpHtml(f: Friend) {
      if (f.hearts >= MAX_HEARTS) return `<div class="ct-xp"><i style="width:100%"></i><span>Max hearts!</span></div>`;
      const need = heartCost(f.hearts);
      return `<div class="ct-xp"><i style="width:${(f.xp / need) * 100}%"></i><span>${f.xp} / ${need} XP to next heart</span></div>`;
    }

    // ---------- hotbar ----------
    function renderBar() {
      const slots: { key: string; html: string; label: string; n?: number }[] = [
        { key: 'hand', html: '✋', label: 'Hand' },
        { key: 'hoe', html: HOE_SVG, label: 'Hoe' },
        ...S.inv.map(([id, n]) => ({ key: id, html: item(id).icon, label: item(id).name, n })),
      ];
      if (!slots.some((s) => s.key === S.sel)) S.sel = 'hand';
      barEl.innerHTML = slots
        .map((s, i) => `<button class="ct-slot${s.key === S.sel ? ' sel' : ''}${item(s.key).kind === 'seed' ? ' seed' : ''}" data-k="${s.key}" title="${s.label}${i < 9 ? ` (${i + 1})` : ''}"><i>${s.html}</i>${s.n !== undefined ? `<b>${s.n}</b>` : ''}<span>${s.label}</span></button>`)
        .join('');
      updateHint();
    }
    barEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('.ct-slot') as HTMLElement | null;
      if (!b) return;
      S.sel = b.dataset.k!;
      renderBar();
    });
    function selectIndex(i: number) {
      const b = barEl.children[i] as HTMLElement | undefined;
      if (b) { S.sel = b.dataset.k!; renderBar(); }
    }
    function updateHint() {
      const s = S.sel;
      let h = '';
      if (s === 'hoe') h = 'Hoe: tap empty ground near you to make a farm zone.';
      else if (item(s).kind === 'seed') {
        const d = item(s);
        h = `${d.name}: plant on hoed ground. Grows in ${d.days} days (${d.seasons!.map((x) => SEASON_NAME[x]).join(', ')}).`;
      } else if (s !== 'hand') h = `${item(s).name}: give it as a gift or sell it at Sprout & Sell (${item(s).sell} 🪙).`;
      else h = 'Tap things near you to use them. WASD / arrows to walk, E or Space to use, 1-9 picks a slot.';
      hintEl.textContent = h;
    }

    // ---------- world queries ----------
    function solidAt(x: number, y: number): boolean {
      if (room) {
        if (y === room.h && x === Math.floor(room.w / 2)) return false;
        if (x < 0 || y < 0 || x >= room.w || y >= room.h) return true;
        return room.furn.some((f) => f.solid && x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h);
      }
      if (x < 0 || y < 0 || x >= W || y >= H) return true;
      return town.solid[y * W + x] === 1;
    }
    function blocked(x: number, y: number, r = 0.28) {
      for (const [ox, oy] of [[-r, -r * 0.5], [r, -r * 0.5], [-r, r * 0.6], [r, r * 0.6]]) if (solidAt(Math.floor(x + ox), Math.floor(y + oy))) return true;
      return false;
    }
    const isDay = () => S.minute >= 7 * 60 && S.minute < 19 * 60;
    function townNpcs() { return isDay() ? npcs : []; }
    function roomNpcs(): { id: string; x: number; y: number }[] {
      if (!room || isDay()) return [];
      if (room.id === 'home' && S.spouse) return [{ id: S.spouse, x: 2.5, y: room.h - 1.6 }];
      if (PEOPLE.some((p) => p.id === room!.id) && S.spouse !== room.id) return [{ id: room.id, x: 3.5, y: 3.6 }];
      return [];
    }
    function npcAt(wx: number, wy: number): string | null {
      const list = room ? roomNpcs() : townNpcs();
      let best: string | null = null;
      let bd = 9;
      for (const n of list) {
        const dx = Math.abs(n.x - wx);
        const dy = wy - n.y;
        if (dx < 0.55 && dy > -1.35 && dy < 0.45) {
          const d = dx + Math.abs(dy + 0.4);
          if (d < bd) { bd = d; best = n.id; }
        }
      }
      return best;
    }
    function npcPos(id: string) {
      const list = room ? roomNpcs() : townNpcs();
      return list.find((n) => n.id === id) ?? null;
    }
    const plotKey = (x: number, y: number) => `${x},${y}`;
    function bushIndexAt(x: number, y: number) {
      return room ? -1 : town.bushes.findIndex((b) => b.x === x && b.y === y);
    }
    function trashAt(x: number, y: number) {
      return room ? -1 : S.trash.findIndex((tr) => tr.x === x && tr.y === y);
    }
    function canTill(x: number, y: number) {
      if (room || x < 2 || y < 2 || x >= W - 2 || y >= H - 1) return false;
      const i = y * W + x;
      return town.solid[i] === 0 && town.noTill[i] === 0 && (town.ground[i] === G.Sand || town.ground[i] === G.Grass) && trashAt(x, y) < 0;
    }
    function isSpecial(x: number, y: number) {
      if (room) {
        const f = room.furn.find((f) => x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h);
        if (f && (f.kind === 'bed' || f.kind === 'counter' || f.kind === 'crib')) return true;
        if (room.keeper && Math.floor(room.keeper.x) === x && Math.floor(room.keeper.y) === y) return true;
        return false;
      }
      if (bushIndexAt(x, y) >= 0 || trashAt(x, y) >= 0) return true;
      const p = S.plots[plotKey(x, y)];
      if (p?.ripe) return true;
      return false;
    }

    // ---------- doing things ----------
    function act(tx: number, ty: number): boolean {
      if (room) return actRoom(tx, ty);
      const k = plotKey(tx, ty);
      const plot = S.plots[k];
      // harvest
      if (plot?.seed && plot.ripe) {
        const crop = item(plot.seed).grows!;
        const n = Math.random() < 0.2 ? 2 : 1;
        addItem(crop, n);
        pals.send('crop', { id: crop });
        pop(tx + 0.5, ty, `+${n} ${item(crop).icon}`);
        plot.seed = null; plot.ripe = false; plot.age = 0;
        sfx('pick');
        recordStat(GAME_ID, 'Crops harvested', n);
        return true;
      }
      // shake a bush
      const bi = bushIndexAt(tx, ty);
      if (bi >= 0) {
        shakeAnim.set(bi, 1);
        sfx('shake');
        if (S.shaken.includes(bi)) { pop(tx + 0.5, ty, 'Nothing left today'); return true; }
        S.shaken.push(bi);
        const got = pick(BUSH_DROPS[season()]);
        addItem(got);
        pop(tx + 0.5, ty, `+1 ${item(got).icon} ${item(got).name}`);
        recordStat(GAME_ID, 'Bushes shaken');
        return true;
      }
      // pick up trash
      const ti = trashAt(tx, ty);
      if (ti >= 0) {
        const tr = S.trash[ti];
        S.trash.splice(ti, 1);
        addItem(tr.id);
        pop(tx + 0.5, ty, `+1 ${item(tr.id).icon} ${item(tr.id).name}`);
        sfx('pick');
        recordStat(GAME_ID, 'Trash picked up');
        return true;
      }
      // hoe
      if (S.sel === 'hoe') {
        if (plot && !plot.seed) { delete S.plots[k]; sfx('hoe'); return true; }
        if (!plot && canTill(tx, ty)) {
          S.plots[k] = { seed: null, age: 0, ripe: false };
          sfx('hoe');
          return true;
        }
        if (!plot) { sfx('nope'); pop(tx + 0.5, ty, "Can't hoe here"); return true; }
        return false;
      }
      // plant
      const sel = item(S.sel);
      if (sel.kind === 'seed') {
        if (!plot) { sfx('nope'); pop(tx + 0.5, ty, 'Use the hoe first'); return true; }
        if (plot.seed) { pop(tx + 0.5, ty, 'Something is growing here'); return true; }
        if (!sel.seasons!.includes(season())) { sfx('nope'); toast(`${sel.name} only grow in ${sel.seasons!.map((s) => SEASON_NAME[s]).join(' and ')}.`); return true; }
        plot.seed = sel.id; plot.age = 0; plot.ripe = false;
        takeItem(sel.id);
        sfx('plant');
        return true;
      }
      if (plot?.seed) {
        const d = item(plot.seed);
        pop(tx + 0.5, ty, `${item(d.grows!).name}: ${Math.max(0, d.days! - plot.age)} days left`);
        return true;
      }
      return false;
    }
    function actRoom(tx: number, ty: number): boolean {
      if (!room) return false;
      const f = room.furn.find((f) => tx >= f.x && tx < f.x + f.w && ty >= f.y && ty < f.y + f.h);
      if (room.keeper && (f?.kind === 'counter' || (Math.floor(room.keeper.x) === tx && Math.floor(room.keeper.y) === ty))) {
        if (room.id === 'seeds') openShop('buy');
        else openCarpenter();
        return true;
      }
      if (room.id === 'home' && f?.kind === 'bed') { askSleep(); return true; }
      if (room.id === 'home' && f?.kind === 'crib') {
        const cribs = room.furn.filter((x) => x.kind === 'crib');
        const kid = S.kids[cribs.indexOf(f)];
        if (kid) { sfx('talk'); pop(tx + 0.5, ty, `${kid.name} giggles! 😊`); }
        return true;
      }
      if (f?.kind === 'bed') { pop(tx + 0.5, ty, "That's not your bed!"); return true; }
      return false;
    }
    function actFacing() {
      if (modalOpen || mode !== 'play') return;
      const [dx, dy] = DIRS[S.dir];
      const fx = S.px + dx * 0.8;
      const fy = S.py + dy * 0.8;
      // someone in front of you (or right next to you)?
      let id: string | null = null;
      let bd = 9;
      for (const n of room ? roomNpcs() : townNpcs()) {
        const vx = n.x - S.px;
        const vy = n.y - S.py;
        const d = Math.hypot(vx, vy);
        if (d < 1.5 && (d < 0.8 || (vx * dx + vy * dy) / d > 0.5) && d < bd) { bd = d; id = n.id; }
      }
      if (id) { openPerson(id); return; }
      act(Math.floor(fx), Math.floor(fy));
    }

    // ---------- entering and leaving ----------
    function enter(id: string) {
      if (PEOPLE.some((p) => p.id === id)) {
        const f = S.friends[id];
        if (f.hearts < FRIENDS_AT && S.spouse !== id) {
          sfx('nope');
          toast(`The door is locked. Become friends with ${person(id).name.split(' ')[0]} (${FRIENDS_AT} ❤️) to visit.`);
          const b = BUILDINGS.find((x) => x.id === id)!;
          S.py = b.door.y + 1.5; S.dir = 0; target = null;
          return;
        }
      }
      sfx('door');
      room = roomFor(id, S.houseLevel, S.kids.length);
      S.scene = id;
      S.px = Math.floor(room.w / 2) + 0.5;
      S.py = room.h - 0.6;
      S.dir = 3;
      target = null;
      save();
      if (PEOPLE.some((p) => p.id === id)) {
        const p = person(id);
        const f = S.friends[id];
        const next = p.stories[f.seen];
        if (next && f.hearts >= next.hearts) {
          f.seen++;
          setTimeout(() => showStory(p, next, true), 350);
        }
      }
    }
    function leave() {
      if (!room) return;
      const b = BUILDINGS.find((x) => x.id === room!.id)!;
      room = null;
      S.scene = 'town';
      S.px = b.door.x + 0.5;
      S.py = b.door.y + 1.5;
      S.dir = 0;
      target = null;
      sfx('door');
      save();
    }

    // ---------- days ----------
    function newDay() {
      const oldSeason = season();
      S.day++;
      S.minute = START_MIN;
      S.shaken = [];
      const sea = season();
      S.rain = Math.random() < RAIN_CHANCE[sea];
      let withered = 0;
      for (const p of Object.values(S.plots)) {
        if (!p.seed) continue;
        const d = item(p.seed);
        if (!d.seasons!.includes(sea)) { p.seed = null; p.age = 0; p.ripe = false; withered++; continue; }
        p.age++;
        if (p.age >= d.days!) p.ripe = true;
      }
      if (withered) setTimeout(() => toast(`${withered} crop${withered > 1 ? 's' : ''} withered because it's ${SEASON_NAME[sea]} now.`), 600);
      if (sea !== oldSeason) setTimeout(() => toast(`${SEASON_ICON[sea]} It's ${SEASON_NAME[sea]}!${sea === 'winter' ? ' The bushes have holly on them.' : ''}`), 300);
      // new trash blows into town
      const want = Math.floor(rand(3, 7));
      for (let i = 0, tries = 0; i < want && S.trash.length < 18 && tries < 200; tries++) {
        const x = Math.floor(rand(2, W - 2));
        const y = Math.floor(rand(2, H - 1));
        const ix = y * W + x;
        if (town.solid[ix] || S.plots[plotKey(x, y)] || trashAt(x, y) >= 0 || BUILDINGS.some((b) => b.door.x === x && b.door.y + 1 >= y && b.door.y <= y)) continue;
        S.trash.push({ x, y, id: pick(TRASH) });
        i++;
      }
      recordStat(GAME_ID, 'Days lived');
      if (S.babyDue !== null && S.day >= S.babyDue) setTimeout(babyArrives, 900);
      save();
    }
    function askSleep() {
      confirmBox('🛏️ Go to sleep?', 'You will wake up tomorrow at 6:00 AM.', 'Sleep', () => {
        sfx('sleep');
        fade = 1.6;
        setTimeout(() => {
          newDay();
          if (room) { S.px = Math.floor(room.w / 2) + 0.5; S.py = room.h - 1.5; }
          toast(`☀️ Good morning! ${SEASON_NAME[season()]} ${(S.day % DAYS_PER_SEASON) + 1}. ${weatherText()} today.`);
        }, 700);
      });
    }
    function faint() {
      sfx('faint');
      fade = 2.2;
      const lost: string[] = [];
      for (let i = 0; i < 2 && S.inv.length; i++) {
        const e = pick(S.inv);
        lost.push(`${item(e[0]).icon} ${item(e[0]).name}`);
        takeItem(e[0], 1);
      }
      const lostMoney = Math.ceil(S.money / 2);
      setMoney(S.money - lostMoney);
      setTimeout(() => {
        room = roomFor('home', S.houseLevel, S.kids.length);
        S.scene = 'home';
        target = null;
        newDay();
        S.px = Math.floor(room.w / 2) + 0.5; S.py = room.h - 1.5; S.dir = 0;
        fainting = false;
        message('😵 You fainted!', `You stayed up past midnight and fainted. Someone carried you home.<br><br>You lost ${lost.length ? lost.join(' and ') : 'no items'} and ${lostMoney.toLocaleString()} 🪙 (half your money).<br><br>Go to bed before 12:00 AM next time!`);
        recordStat(GAME_ID, 'Times fainted');
      }, 900);
    }
    function babyArrives() {
      const adopted = S.babyAdopt;
      S.babyDue = null;
      const sp = S.spouse ? person(S.spouse).name.split(' ')[0] : '';
      openModal(`
        <h2>${adopted ? '🏡 Your new child is here!' : '👶 The baby is here!'}</h2>
        <p>${adopted ? `You and ${sp} brought your new child home today.` : `You and ${sp} have a brand new baby!`} What will you name them?</p>
        <input class="ct-input" maxlength="14" value="${pick(BABY_NAMES)}">
        <div class="ct-row"><button class="ct-btn main" data-a="name">Name them</button></div>`);
      const inp = card.querySelector('input') as HTMLInputElement;
      inp.select();
      const done = () => {
        const name = inp.value.trim().slice(0, 14) || pick(BABY_NAMES);
        S.kids.push({ name, born: S.day, adopted });
        if (room?.id === 'home') room = roomFor('home', S.houseLevel, S.kids.length);
        closeModal();
        sfx('heart');
        toast(`Welcome to the family, ${name}! 💕`);
        recordStat(GAME_ID, 'Children');
        save();
      };
      (card.querySelector('[data-a=name]') as HTMLButtonElement).onclick = done;
      inp.onkeydown = (e) => { if (e.key === 'Enter') done(); e.stopPropagation(); };
    }

    // ---------- friendship ----------
    function addXp(id: string, xp: number) {
      const f = S.friends[id];
      const p = person(id);
      const first = p.name.split(' ')[0];
      if (f.hearts >= MAX_HEARTS) return;
      f.xp += xp;
      while (f.hearts < MAX_HEARTS && f.xp >= heartCost(f.hearts)) {
        f.xp -= heartCost(f.hearts);
        f.hearts++;
        sfx('heart');
        recordStat(GAME_ID, 'Hearts earned');
        recordBest(GAME_ID, 'Most hearts with one friend', f.hearts);
        if (f.hearts === FRIENDS_AT) toast(`❤️ You and ${first} are friends now! You can visit ${first}'s house.`, 4000);
        else if (f.hearts === BEST_FRIENDS_AT) toast(`💖 You and ${first} are best friends!`, 4000);
        else if (f.hearts === MARRY_AT) toast(`💍 ${first} has 10 hearts! You could ask ${first} to marry you.`, 4500);
        else toast(`❤️ ${first} now has ${f.hearts} heart${f.hearts > 1 ? 's' : ''}!`);
      }
      if (f.hearts >= MAX_HEARTS) f.xp = 0;
    }
    function portrait(p: { colors: [string, string, string]; hairStyle: Hair }, baby = false) {
      const cv = document.createElement('canvas');
      cv.width = 160; cv.height = 160;
      cv.className = 'ct-portrait';
      const pc = cv.getContext('2d')!;
      pc.fillStyle = '#fff3dc'; pc.beginPath(); pc.arc(80, 80, 78, 0, Math.PI * 2); pc.fill();
      drawPerson(pc, 80, baby ? 140 : 150, 130, p.colors, p.hairStyle, 0, 0, { baby });
      return cv;
    }
    function openPerson(id: string, said?: string) {
      const p = person(id);
      const f = S.friends[id];
      const n = npcs.find((x) => x.id === id);
      if (n) { n.talking = 1.5; n.dir = S.px < n.x ? 1 : S.px > n.x ? 2 : 0; }
      const canMarry = f.hearts >= MARRY_AT && !S.spouse;
      const canFamily = S.spouse === id && S.babyDue === null && S.kids.length < 3;
      openModal(`
        <div class="ct-who"><div class="ct-pic"></div><div><h2>${p.name}</h2><div class="ct-job">${p.job} · ${statusOf(f, id)}</div>${heartsHtml(f)}${xpHtml(f)}</div></div>
        <p class="ct-say">${said ?? `"${pick(p.greetings)}"`}</p>
        <div class="ct-row">
          <button class="ct-btn main" data-a="talk">💬 Talk</button>
          <button class="ct-btn" data-a="gift">🎁 Give a gift</button>
          ${canMarry ? '<button class="ct-btn love" data-a="marry">💍 Ask to marry</button>' : ''}
          ${canFamily ? '<button class="ct-btn love" data-a="family">👶 Talk about a family</button>' : ''}
          ${S.spouse === id && S.babyDue !== null ? `<span class="ct-note">${S.babyAdopt ? 'Your new child' : 'The baby'} comes in ${S.babyDue - S.day} day${S.babyDue - S.day === 1 ? '' : 's'}!</span>` : ''}
          <button class="ct-btn" data-a="bye">Bye</button>
        </div>`);
      card.querySelector('.ct-pic')!.appendChild(portrait(p));
      card.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => (b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'bye') closeModal();
        else if (a === 'talk') talkTo(id);
        else if (a === 'gift') giftMenu(id);
        else if (a === 'marry') propose(id);
        else if (a === 'family') family(id);
      }));
    }
    function talkTo(id: string) {
      const p = person(id);
      const f = S.friends[id];
      sfx('talk');
      const wait = TALK_COOLDOWN - (absMin() - f.lastTalk);
      let line = `"${pick(p.greetings)}"`;
      if (wait <= 0) {
        f.lastTalk = absMin();
        addXp(id, XP_TALK);
        line += ` <em class="ct-plus">+${XP_TALK} XP</em>`;
      } else {
        const h = Math.ceil(wait / 60);
        line += ` <em class="ct-dim">(You chatted recently. Talk again in ${h} hour${h > 1 ? 's' : ''} for more XP.)</em>`;
      }
      openPerson(id, line);
    }
    function giftMenu(id: string) {
      const p = person(id);
      const f = S.friends[id];
      const giftable = S.inv;
      const mark = (iid: string) => (f.known[iid] === 'loved' ? '💖' : f.known[iid] === 'liked' ? '🙂' : f.known[iid] === 'disliked' ? '😕' : '');
      openModal(`
        <h2>🎁 Give ${p.name.split(' ')[0]} a gift</h2>
        <p class="ct-dim">Loved gifts give 80 XP, liked 40 XP, others 10 XP.</p>
        <div class="ct-grid">${giftable.length ? giftable.map(([iid, n]) => `<button class="ct-gift" data-i="${iid}"><i>${item(iid).icon}</i><span>${item(iid).name}</span><b>×${n}</b><u>${mark(iid)}</u></button>`).join('') : '<p>You have nothing to give. Shake bushes, farm, or buy something!</p>'}</div>
        <div class="ct-row"><button class="ct-btn" data-a="back">Back</button></div>`);
      (card.querySelector('[data-a=back]') as HTMLButtonElement).onclick = () => openPerson(id);
      card.querySelectorAll<HTMLButtonElement>('.ct-gift').forEach((b) => (b.onclick = () => {
        const iid = b.dataset.i!;
        if (!takeItem(iid)) return;
        const r = giftXp(p, iid);
        f.known[iid] = r.mood;
        addXp(id, r.xp);
        sfx(r.mood === 'disliked' ? 'nope' : 'heart');
        const say = r.mood === 'loved' ? `"${item(iid).name}! I LOVE this! You're the best!" 💖` : r.mood === 'liked' ? `"Oh, ${item(iid).name.toLowerCase()}! That's really nice, thanks!" 🙂` : `"Um... a ${item(iid).name.toLowerCase()}. Thanks, I guess." 😕`;
        recordStat(GAME_ID, 'Gifts given');
        openPerson(id, `${say} <em class="ct-plus">+${r.xp} XP</em>`);
      }));
    }
    function propose(id: string) {
      const p = person(id);
      const first = p.name.split(' ')[0];
      confirmBox(`💍 Ask ${first} to marry you?`, `${first} will move into your house.`, 'Ask!', () => {
        S.spouse = id;
        sfx('heart');
        message('💒 Just married!', `${first} said <b>YES!</b><br><br>"I was hoping you'd ask! Let's make your little house our home."<br><br>${first} lives with you now and comes home every evening. Later you can talk about having a family.`);
        recordStat(GAME_ID, 'Got married');
        save();
      });
    }
    function family(id: string) {
      const first = person(id).name.split(' ')[0];
      openModal(`
        <div class="ct-who"><div class="ct-pic"></div><div><h2>${first}</h2><div class="ct-job">Your spouse 💍</div></div></div>
        <p class="ct-say">"I've been thinking... should we grow our family?"</p>
        <div class="ct-row">
          <button class="ct-btn love" data-a="baby">👶 Have a baby</button>
          <button class="ct-btn love" data-a="adopt">🏡 Adopt a child</button>
          <button class="ct-btn" data-a="no">Not right now</button>
        </div>`);
      card.querySelector('.ct-pic')!.appendChild(portrait(person(id)));
      card.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => (b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'no') { openPerson(id, '"Okay! Maybe someday." 😊'); return; }
        S.babyDue = S.day + 8;
        S.babyAdopt = a === 'adopt';
        sfx('heart');
        save();
        openPerson(id, a === 'adopt' ? '"Really?! I\'ll call the adoption center today. Our child comes home in 8 days!" 🥹' : '"Really?! Our baby will be here in 8 days!" 🥹');
      }));
    }
    function showStory(p: Person, part: Person['stories'][number], fresh: boolean) {
      sfx('talk');
      let i = 0;
      const show = () => {
        openModal(`
          <div class="ct-who"><div class="ct-pic"></div><div><div class="ct-job">${fresh ? 'New backstory uncovered!' : 'Backstory'} · ${part.mood === 'happy' ? '😊 Happy' : '😢 Sad'}</div><h2>${p.name.split(' ')[0]}: ${part.title}</h2></div></div>
          <p class="ct-say story ${part.mood}">"${part.lines[i]}"</p>
          <div class="ct-row"><span class="ct-dim">${i + 1} / ${part.lines.length}</span><button class="ct-btn main" data-a="next">${i < part.lines.length - 1 ? 'Next ▶' : 'Close'}</button></div>`);
        card.querySelector('.ct-pic')!.appendChild(portrait(p));
        (card.querySelector('[data-a=next]') as HTMLButtonElement).onclick = () => { i++; if (i < part.lines.length) show(); else closeModal(); };
      };
      show();
      if (fresh) recordStat(GAME_ID, 'Backstories uncovered');
    }
    function openFriends() {
      const rows = PEOPLE.map((p) => {
        const f = S.friends[p.id];
        const loved = Object.entries(f.known).filter(([, m]) => m === 'loved').map(([i]) => item(i).icon).join('');
        const liked = Object.entries(f.known).filter(([, m]) => m === 'liked').map(([i]) => item(i).icon).join('');
        const stories = p.stories.map((s, si) => si < f.seen ? `<button class="ct-story" data-p="${p.id}" data-s="${si}">${s.mood === 'happy' ? '😊' : '😢'} ${s.title}</button>` : `<span class="ct-story locked">🔒 ${s.hearts} ❤️ + visit</span>`).join('');
        return `<div class="ct-friend"><div class="ct-pic" data-p="${p.id}"></div><div class="ct-fi"><h3>${p.name} <small>${p.job} · ${statusOf(f, p.id)}</small></h3>${heartsHtml(f)}${xpHtml(f)}
          <div class="ct-known">${loved ? `💖 ${loved}` : ''} ${liked ? `🙂 ${liked}` : ''}${!loved && !liked ? '<span class="ct-dim">Give gifts to learn what they like.</span>' : ''}</div><div class="ct-stories">${stories}</div></div></div>`;
      }).join('');
      const fam = S.spouse
        ? `<p>💍 Married to <b>${person(S.spouse).name}</b>.${S.kids.length ? ` Kids: ${S.kids.map((k) => `<b>${k.name}</b>${k.adopted ? ' (adopted)' : ''}`).join(', ')}.` : ''}${S.babyDue !== null ? ` ${S.babyAdopt ? 'Your new child' : 'The baby'} comes in ${S.babyDue - S.day} day(s)!` : ''}</p>`
        : `<p class="ct-dim">Talk (10 XP, every 6 hours) and give gifts to make friends. 3 ❤️ friends (visit their house), 6 ❤️ best friends, 10 ❤️ you can marry.</p>`;
      openModal(`<h2>📖 Friends</h2>${fam}<div class="ct-friends">${rows}</div><div class="ct-row"><button class="ct-btn main" data-a="close">Close</button></div>`, 'wide');
      card.querySelectorAll<HTMLElement>('.ct-pic[data-p]').forEach((d) => d.appendChild(portrait(person(d.dataset.p!))));
      (card.querySelector('[data-a=close]') as HTMLButtonElement).onclick = closeModal;
      card.querySelectorAll<HTMLButtonElement>('.ct-story').forEach((b) => (b.onclick = () => {
        const p = person(b.dataset.p!);
        showStory(p, p.stories[Number(b.dataset.s)], false);
      }));
    }

    // ---------- shops ----------
    function openShop(tab: 'buy' | 'sell') {
      sfx('talk');
      const sea = season();
      let body = '';
      if (tab === 'buy') {
        const list = ITEMS.filter((i) => i.buy && (i.kind !== 'seed' || i.seasons!.includes(sea)));
        body = list.map((i) => `<div class="ct-line"><i>${i.kind === 'seed' ? item(i.grows!).icon : i.icon}</i><div><b>${i.name}</b><small>${i.kind === 'seed' ? `Grows in ${i.days} days · ${i.seasons!.map((s) => SEASON_NAME[s]).join(', ')}` : 'A nice gift'}</small></div><span>${i.buy} 🪙</span>
          <button class="ct-btn" data-buy="${i.id}" data-n="1" ${S.money < i.buy! ? 'disabled' : ''}>Buy 1</button><button class="ct-btn" data-buy="${i.id}" data-n="5" ${S.money < i.buy! * 5 ? 'disabled' : ''}>Buy 5</button></div>`).join('');
        body += `<p class="ct-dim">Seeds for other seasons come in when the season changes.</p>`;
      } else {
        body = S.inv.length
          ? S.inv.map(([id, n]) => `<div class="ct-line"><i>${item(id).icon}</i><div><b>${item(id).name}</b><small>You have ${n}</small></div><span>${item(id).sell} 🪙</span>
            <button class="ct-btn" data-sell="${id}" data-n="1">Sell 1</button><button class="ct-btn" data-sell="${id}" data-n="${n}">Sell all</button></div>`).join('')
          : '<p>You have nothing to sell.</p>';
      }
      openModal(`
        <div class="ct-who"><div class="ct-pic"></div><div><h2>Sprout & Sell Seeds</h2><div class="ct-job">Pip Marigold: "Buying or selling today?"</div><div class="ct-money2">You have <b>${S.money.toLocaleString()}</b> 🪙</div></div></div>
        <div class="ct-tabs"><button class="${tab === 'buy' ? 'on' : ''}" data-t="buy">Buy</button><button class="${tab === 'sell' ? 'on' : ''}" data-t="sell">Sell</button></div>
        <div class="ct-list">${body}</div>
        <div class="ct-row"><button class="ct-btn main" data-a="close">Done</button></div>`, 'wide');
      card.querySelector('.ct-pic')!.appendChild(portrait({ colors: room!.keeper!.colors, hairStyle: room!.keeper!.hair }));
      (card.querySelector('[data-a=close]') as HTMLButtonElement).onclick = closeModal;
      card.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => (b.onclick = () => openShop(b.dataset.t as 'buy' | 'sell')));
      card.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => (b.onclick = () => {
        const i = item(b.dataset.buy!);
        const n = Number(b.dataset.n);
        if (S.money < i.buy! * n) return;
        setMoney(S.money - i.buy! * n);
        addItem(i.id, n);
        sfx('coin');
        openShop('buy');
      }));
      card.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => (b.onclick = () => {
        const id = b.dataset.sell!;
        const n = Math.min(Number(b.dataset.n), count(id));
        if (!n) return;
        takeItem(id, n);
        setMoney(S.money + item(id).sell * n);
        sfx('coin');
        recordStat(GAME_ID, 'Coins earned selling', item(id).sell * n);
        openShop('sell');
      }));
    }
    function openCarpenter() {
      sfx('talk');
      const cur = HOUSE_LEVELS[S.houseLevel];
      const next = HOUSE_LEVELS[S.houseLevel + 1];
      openModal(`
        <div class="ct-who"><div class="ct-pic"></div><div><h2>Plank & Nail Carpentry</h2><div class="ct-job">Bruno Plank: "Want a bigger place? I can build it!"</div><div class="ct-money2">You have <b>${S.money.toLocaleString()}</b> 🪙</div></div></div>
        <p>Your house now: <b>${cur.name}</b> (${cur.w}×${cur.h} rooms)</p>
        ${next ? `<div class="ct-line big"><i>🏠</i><div><b>Upgrade to ${next.name}</b><small>${next.w}×${next.h} inside, more furniture, and a fancier outside.</small></div><span>${next.cost.toLocaleString()} 🪙</span><button class="ct-btn main" data-a="up" ${S.money < next.cost ? 'disabled' : ''}>Upgrade</button></div>` : '<p>🏰 Your house is as big as it gets!</p>'}
        <div class="ct-row"><button class="ct-btn" data-a="close">Done</button></div>`);
      card.querySelector('.ct-pic')!.appendChild(portrait({ colors: room!.keeper!.colors, hairStyle: room!.keeper!.hair }));
      (card.querySelector('[data-a=close]') as HTMLButtonElement).onclick = closeModal;
      const up = card.querySelector('[data-a=up]') as HTMLButtonElement | null;
      if (up) up.onclick = () => {
        if (!next || S.money < next.cost) return;
        setMoney(S.money - next.cost);
        S.houseLevel++;
        sfx('coin');
        recordBest(GAME_ID, 'House level', S.houseLevel + 1);
        save();
        message('🔨 Done!', `Bruno built your <b>${next.name}</b>! Go take a look.`);
      };
    }

    // ---------- modals ----------
    function openModal(html: string, cls = '') {
      card.className = `ct-card ${cls}`;
      card.innerHTML = html;
      modal.hidden = false;
      modalOpen = true;
      keys.clear();
      target = null;
    }
    function closeModal() {
      modal.hidden = true;
      modalOpen = false;
      card.innerHTML = '';
      const f = onModalClose;
      onModalClose = null;
      f?.();
    }
    function message(title: string, html: string, then?: () => void) {
      openModal(`<h2>${title}</h2><p>${html}</p><div class="ct-row"><button class="ct-btn main" data-a="ok">OK</button></div>`);
      onModalClose = then ?? null;
      (card.querySelector('[data-a=ok]') as HTMLButtonElement).onclick = closeModal;
    }
    function confirmBox(title: string, text: string, yes: string, onYes: () => void) {
      openModal(`<h2>${title}</h2><p>${text}</p><div class="ct-row"><button class="ct-btn main" data-a="yes">${yes}</button><button class="ct-btn" data-a="no">Cancel</button></div>`);
      (card.querySelector('[data-a=yes]') as HTMLButtonElement).onclick = () => { closeModal(); onYes(); };
      (card.querySelector('[data-a=no]') as HTMLButtonElement).onclick = closeModal;
    }
    function openMenu() {
      openModal(`
        <h2>☰ Citys</h2>
        <div class="ct-col">
          <button class="ct-btn main" data-a="resume">Keep playing</button>
          <button class="ct-btn" data-a="help">How to play</button>
          <button class="ct-btn" data-a="sound">Sound: ${isSoundOff() ? 'off 🔇' : 'on 🔊'}</button>
          <button class="ct-btn" data-a="new">Start a new game</button>
          <button class="ct-btn" data-a="exit">Save and go back to games</button>
        </div>`);
      card.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => (b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'resume') closeModal();
        else if (a === 'help') help();
        else if (a === 'sound') { setSoundOff(!isSoundOff()); openMenu(); }
        else if (a === 'new') confirmBox('Start over?', 'Your town, farm, friends and family will be gone.', 'Start over', () => { try { localStorage.removeItem(SAVE_KEY); } catch { /* */ } S = freshSave(); room = null; startIntro(); });
        else if (a === 'exit') { save(); onExit(); }
      }));
    }
    function help() {
      message('How to play', `
        <b>Walk:</b> WASD / arrow keys, or tap where you want to go.<br>
        <b>Use:</b> tap something next to you, or press E / Space.<br><br>
        🌱 Buy seeds at <b>Sprout & Sell</b>, pick the hoe and tap ground to make a farm zone, then pick seeds and tap the hoed ground. Pick crops when they're ripe.<br>
        🥫 Pick up trash and 🌿 shake bushes (once a day each). In winter, bushes have holly.<br>
        🪙 Sell anything at Sprout & Sell.<br>
        🔨 Upgrade your house at <b>Plank & Nail Carpentry</b>.<br>
        💬 Talk to people (10 XP every 6 hours) and give gifts (loved 80, liked 40, others 10). 3 ❤️ = friends (visit their house and learn their story), 6 ❤️ = best friends, 10 ❤️ = you can marry. Once married you can have a baby or adopt; they arrive 8 days later.<br>
        ⏰ 1 second = 1 minute. Tap your bed to sleep. If you're still up at 12:00 AM you faint and lose 2 items and half your money!<br>
        🌧️ Every day has a 15% chance of rain (40% in spring). In winter it snows instead.`);
    }
    modal.addEventListener('pointerdown', (e) => { if (e.target === modal && card.querySelector('[data-a=close],[data-a=bye],[data-a=ok],[data-a=resume]')) closeModal(); });

    // ---------- title & intro ----------
    function showTitle() {
      mode = 'title';
      hud.hidden = true; bottom.hidden = true;
      const has = !!loadSave();
      openModal(`
        <div class="ct-title">CITYS</div>
        <p class="ct-sub">A life in the desert town of Mirage Springs</p>
        <div class="ct-col">
          ${has ? '<button class="ct-btn main" data-a="cont">Continue</button>' : ''}
          <button class="ct-btn ${has ? '' : 'main'}" data-a="new">${has ? 'New game' : 'Start'}</button>
          <button class="ct-btn" data-a="help">How to play</button>
          <button class="ct-btn" data-a="exit">Back to games</button>
        </div>`, 'title');
      card.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => (b.onclick = () => {
        unlockAudio();
        const a = b.dataset.a;
        if (a === 'cont') { closeModal(); startPlay(); }
        else if (a === 'new') {
          if (has) { confirmBox('Start a new game?', 'Your old town will be replaced.', 'Start new', () => { S = freshSave(); startIntro(); }); onModalClose = showTitle; }
          else { closeModal(); S = freshSave(); startIntro(); }
        } else if (a === 'help') { help(); onModalClose = showTitle; }
        else if (a === 'exit') onExit();
      }));
    }
    function startIntro() {
      mode = 'intro';
      introT = 0;
      room = null;
      hud.hidden = true; bottom.hidden = true;
      skipBtn.hidden = false;
      if (modalOpen) closeModal();
    }
    function startPlay() {
      mode = 'play';
      skipBtn.hidden = true;
      hud.hidden = false; bottom.hidden = false;
      room = S.scene !== 'town' ? roomFor(S.scene, S.houseLevel, S.kids.length) : null;
      setMoney(S.money);
      renderBar();
      updateHud();
      save();
    }
    function endIntro() {
      S.minute = 9 * 60;
      S.px = ENTRANCE.x; S.py = ENTRANCE.y - 1.5; S.dir = 3;
      startPlay();
      const n = playerName();
      toast(`Welcome to Mirage Springs${n ? `, ${n}` : ''}! Your house is to the left, next to the big field.`, 4500);
      setTimeout(() => toast('Tip: buy seeds at Sprout & Sell, then hoe the ground and plant them.', 4500), 4800);
    }
    skipBtn.onclick = () => { if (mode === 'intro') endIntro(); };
    const INTRO = [
      { at: 0, text: 'You have been walking through the desert for three days...' },
      { at: 4.5, text: 'Your water bottle is almost empty. The sun is so hot.' },
      { at: 9, text: 'Wait... what is that over the dunes? Palm trees? Buildings?' },
      { at: 14, text: "A city! It's real! It's not a mirage!" },
      { at: 19, text: '"Whoa, you look thirsty! Welcome to Mirage Springs!" says a friendly gardener.' },
      { at: 24, text: '"That little empty hut by the field? It\'s yours now. Make yourself at home!"' },
    ];
    const INTRO_LEN = 29;

    function drawIntro(dt: number) {
      introT += dt;
      if (introT >= INTRO_LEN) { endIntro(); return; }
      const w = vw;
      const h = vh;
      const k = Math.min(w, h) / 600;
      const near = clamp((introT - 8) / 12, 0, 1); // how close the city is
      // sky
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffb35c'); g.addColorStop(0.55, '#ffe3a3'); g.addColorStop(1, '#f6c77a');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,220,.9)';
      c.beginPath(); c.arc(w * 0.8, h * 0.18, 50 * k, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,240,180,.35)';
      c.beginPath(); c.arc(w * 0.8, h * 0.18, 80 * k + Math.sin(t * 2) * 5, 0, Math.PI * 2); c.fill();
      const horizon = h * 0.6;
      // the city on the horizon
      if (introT > 8) {
        c.fillStyle = '#f0c47a';
        c.fillRect(0, horizon, w, h - horizon);
        const sc = (0.25 + near * 0.9) * k;
        const cx = w * 0.5;
        c.save();
        c.globalAlpha = clamp((introT - 8) / 2, 0, 1) * (0.6 + near * 0.4);
        c.translate(cx, horizon + 6 * k);
        c.scale(sc, sc);
        const blds = [[-260, 90, 120, '#e8c9a0', '#b5653a'], [-130, 130, 110, '#f6e3b0', '#5ea04a'], [0, 180, 140, '#e8d7c0', '#4a6fb5'], [150, 110, 120, '#fbe0d0', '#e86a8a'], [280, 80, 100, '#d6e4ef', '#2f4a6b']] as const;
        for (const [bx, bh, bw, wall, roof] of blds) {
          c.fillStyle = wall; c.fillRect(bx - bw / 2, -bh, bw, bh);
          c.fillStyle = roof; c.fillRect(bx - bw / 2 - 8, -bh - 22, bw + 16, 26);
          c.fillStyle = '#9fd3ea'; for (let i = 0; i < 3; i++) c.fillRect(bx - bw / 2 + 15 + i * (bw / 3), -bh + 30, 18, 22);
        }
        for (const px of [-340, -200, 70, 220, 350]) drawPalm(c, px - 50, -110, 100, t, false);
        c.restore();
        if (introT > 14) {
          // welcome sign
          const a = clamp((introT - 14) / 1.5, 0, 1);
          c.save(); c.globalAlpha = a;
          const sx = w * 0.5 - 150 * k;
          const sy = horizon + 30 * k;
          c.fillStyle = '#8a5a32'; c.fillRect(sx + 20 * k, sy, 10 * k, 70 * k); c.fillRect(sx + 270 * k, sy, 10 * k, 70 * k);
          c.fillStyle = '#fff3d6'; round(c, sx, sy - 10 * k, 300 * k, 50 * k, 10 * k); c.fill();
          c.strokeStyle = '#8a5a32'; c.lineWidth = 4 * k; c.stroke();
          c.fillStyle = '#b5653a'; c.font = `900 ${26 * k}px ui-rounded, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('MIRAGE SPRINGS', sx + 150 * k, sy + 15 * k);
          c.restore();
        }
      }
      // dunes (scroll while walking)
      const walking = introT < 18;
      const scroll = Math.min(introT, 18) * 60 * k;
      const dunes = [[horizon, '#f0c47a', 0.3, 30], [horizon + 50 * k, '#e9b866', 0.6, 40], [horizon + 120 * k, '#dfa955', 1, 55]] as const;
      for (const [y0, col, sp, amp] of dunes) {
        if (introT > 8 && y0 === horizon) continue;
        c.fillStyle = col;
        c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w + 10; x += 10) c.lineTo(x, y0 + Math.sin((x + scroll * sp) / (140 * k)) * amp * k + Math.sin((x + scroll * sp) / (53 * k)) * amp * 0.3 * k);
        c.lineTo(w, h); c.fill();
      }
      // heat shimmer
      c.fillStyle = 'rgba(255,255,255,.08)';
      for (let i = 0; i < 6; i++) c.fillRect(0, horizon - 10 * k + Math.sin(t * 3 + i) * 4 * k + i * 6 * k, w, 2 * k);
      // the player walking
      const px = walking ? w * 0.35 : w * 0.35 + (introT - 18) * 30 * k;
      const py = h * 0.86;
      drawPerson(c, px, py, 110 * k, PLAYER_COLORS, 'short', 2, walking ? introT : introT < 19 ? introT : 0, { hat: '#e8d9a8' });
      if (introT > 18) {
        const jx = w * 0.72 - clamp(introT - 18, 0, 3) * 30 * k;
        const j = person('juniper');
        drawPerson(c, jx, py, 110 * k, j.colors, j.hairStyle, 1, introT < 21 ? introT : 0);
      }
      // caption
      const cap = [...INTRO].reverse().find((x) => introT >= x.at);
      if (cap) {
        const a = clamp((introT - cap.at) / 0.6, 0, 1);
        c.save(); c.globalAlpha = a;
        c.font = `700 ${Math.max(15, 22 * k)}px ui-rounded, system-ui, sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        const lines = wrap(cap.text, w * 0.86);
        const lh = Math.max(20, 30 * k);
        const bh = lines.length * lh + 20;
        c.fillStyle = 'rgba(40,25,10,.72)'; round(c, w * 0.05, h * 0.06, w * 0.9, bh, 14); c.fill();
        c.fillStyle = '#fff8e8';
        lines.forEach((l, i) => c.fillText(l, w / 2, h * 0.06 + 10 + lh / 2 + i * lh));
        c.restore();
      }
      if (introT > INTRO_LEN - 1.5) { c.fillStyle = `rgba(0,0,0,${(introT - (INTRO_LEN - 1.5)) / 1.5})`; c.fillRect(0, 0, w, h); }
    }
    function wrap(text: string, maxW: number) {
      const words = text.split(' ');
      const out: string[] = [];
      let line = '';
      for (const wd of words) {
        const tryL = line ? `${line} ${wd}` : wd;
        if (c.measureText(tryL).width > maxW && line) { out.push(line); line = wd; } else line = tryL;
      }
      if (line) out.push(line);
      return out;
    }

    // ---------- update ----------
    function update(dt: number) {
      if (modalOpen || fade > 1.2) return;
      // the clock: 1 real second = 1 minute
      S.minute += dt;
      if (S.minute >= MIDNIGHT) { S.minute = MIDNIGHT; if (!fainting) { fainting = true; faint(); } return; }
      if (S.minute >= 23 * 60 && S.minute - dt < 23 * 60) toast('🌙 It is 11 PM. Get to bed before midnight or you will faint!', 4000);
      // walking
      let mx = 0;
      let my = 0;
      if (keys.has('arrowleft') || keys.has('a')) mx -= 1;
      if (keys.has('arrowright') || keys.has('d')) mx += 1;
      if (keys.has('arrowup') || keys.has('w')) my -= 1;
      if (keys.has('arrowdown') || keys.has('s')) my += 1;
      if (mx || my) target = null;
      if (target) {
        let tx = target.x;
        let ty = target.y;
        if (target.npc) { const n = npcPos(target.npc); if (n) { tx = n.x; ty = n.y; } }
        const dx = tx - S.px;
        const dy = ty - S.py;
        const d = Math.hypot(dx, dy);
        const reach = target.act ? Math.hypot(target.act.x + 0.5 - S.px, target.act.y + 0.5 - S.py) : target.npc ? d : 99;
        if (target.npc && reach < 1.2) { const id = target.npc; target = null; openPerson(id); return; }
        if (target.act && reach < 1.25) { const a = target.act; target = null; faceTo(a.x + 0.5, a.y + 0.5); act(a.x, a.y); }
        else if (d < 0.12) target = null;
        else { mx = dx / d; my = dy / d; }
      }
      moving = false;
      if (mx || my) {
        const len = Math.hypot(mx, my);
        const sp = 4.4 * dt;
        const vx = (mx / len) * sp;
        const vy = (my / len) * sp;
        const ox = S.px;
        const oy = S.py;
        if (!blocked(S.px + vx, S.py)) S.px += vx;
        if (!blocked(S.px, S.py + vy)) S.py += vy;
        if (Math.abs(mx) > Math.abs(my)) S.dir = mx < 0 ? 1 : 2;
        else S.dir = my < 0 ? 3 : 0;
        const moved = Math.hypot(S.px - ox, S.py - oy);
        moving = moved > 0.001;
        if (target) { if (moved < sp * 0.3) { target.stuck += dt; if (target.stuck > 0.5) target = null; } else target.stuck = 0; }
        walkT += dt;
      }
      // doors
      const tx = Math.floor(S.px);
      const ty = Math.floor(S.py);
      if (!room) {
        const b = BUILDINGS.find((b) => b.door.x === tx && b.door.y === ty);
        if (b) enter(b.id);
      } else if (S.py > room.h - 0.05) leave();
      // townspeople wander near their spots
      for (const n of npcs) {
        if (n.talking > 0) { n.talking -= dt; continue; }
        if (n.wait > 0) { n.wait -= dt; continue; }
        const dx = n.tx - n.x;
        const dy = n.ty - n.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.1) {
          n.wait = rand(1.5, 5);
          const hgo = HANGOUTS[n.id];
          for (let i = 0; i < 10; i++) {
            const nx = hgo.x + 0.5 + rand(-2.5, 2.5);
            const ny = hgo.y + 0.5 + rand(-2, 2);
            if (!solidAt(Math.floor(nx), Math.floor(ny)) && !BUILDINGS.some((b) => b.door.x === Math.floor(nx) && b.door.y === Math.floor(ny))) { n.tx = nx; n.ty = ny; break; }
          }
          continue;
        }
        const sp = Math.min(d, 1.5 * dt);
        const nx = n.x + (dx / d) * sp;
        const ny = n.y + (dy / d) * sp;
        if (solidAt(Math.floor(nx), Math.floor(ny))) { n.tx = n.x; n.ty = n.y; continue; }
        n.x = nx; n.y = ny;
        n.walk += dt;
        n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0;
      }
      for (const [k, v] of shakeAnim) { const nv = v - dt * 2.5; if (nv <= 0) shakeAnim.delete(k); else shakeAnim.set(k, nv); }
      saveTimer += dt;
      if (saveTimer > 20) { saveTimer = 0; save(); }
    }
    function faceTo(x: number, y: number) {
      const dx = x - S.px;
      const dy = y - S.py;
      if (Math.abs(dx) > Math.abs(dy)) S.dir = dx < 0 ? 1 : 2;
      else S.dir = dy < 0 ? 3 : 0;
    }

    // ---------- friends ----------
    // friends walk around the same town, each with their own farm and house
    interface Seen { x: number; y: number; dir: number; mov: boolean; at: string }
    const pals = together<Seen>(el, {
      game: 'citys', unit: ' 🪙', onChange: () => { if (mode === 'play') pals.playing(true); },
      mix: (a, b, f) => (a.at === b.at ? { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f } : b),
    });
    pals.listen<{ id?: string }>('crop', (from, d) => {
      const it = item(String(d?.id));
      if (mode !== 'play' || it.kind !== 'crop') return;
      addItem(it.id);
      pals.say(`${from.name} picked ${it.icon} and gave you one!`);
    });
    let palsOn = false;
    function withPals() {
      const on = mode === 'play';
      if (on !== palsOn) { palsOn = on; pals.playing(on); }
      if (!on) return;
      pals.score(S.money);
      pals.share({ x: +S.px.toFixed(2), y: +S.py.toFixed(2), dir: S.dir, mov: moving, at: room?.id ?? 'town' });
    }
    function addFriends(things: { y: number; draw: () => void }[], ox: number, oy: number, s: number) {
      for (const o of pals.others()) {
        const v = o.view;
        if (!v || v.at !== (room?.id ?? 'town')) continue;
        things.push({ y: v.y, draw: () => {
          const x = ox + v.x * s, y = oy + v.y * s + s * 0.25;
          drawBlocky(c, x, y, s * 1.05, lookOf(o.char), { look: v.dir === 1 ? -1 : v.dir === 2 ? 1 : 0, back: v.dir === 3, walk: stride(t * 10, !!v.mov, v.dir === 1 ? -1 : v.dir === 2 ? 1 : 0) });
          friendTag(c, o, x, y - s * 1.25, Math.max(11, s * 0.28));
        } });
      }
    }

    // ---------- drawing ----------
    function nightAmount() {
      const m = S.minute;
      if (m < 7 * 60) return 0.35 * (1 - (m - START_MIN) / 60);
      if (m < 18 * 60) return 0;
      if (m < 21 * 60) return ((m - 18 * 60) / 180) * 0.6;
      return 0.6;
    }
    function camera() {
      const mw = room ? room.w : W;
      const mh = room ? room.h + 1 : H;
      const viewW = vw / ts;
      const viewH = vh / ts;
      let cx = S.px - viewW / 2;
      let cy = S.py - 0.5 - viewH / 2;
      if (room) {
        cx = viewW > mw ? (mw - viewW) / 2 : clamp(cx, -0.5, mw - viewW + 0.5);
        cy = viewH > mh + 1 ? (mh - 1 - viewH) / 2 : clamp(cy, -1.5, mh - viewH + 0.5);
      } else {
        cx = clamp(cx, 0, mw - viewW);
        cy = clamp(cy, 0, mh - viewH);
        if (viewW > mw) cx = (mw - viewW) / 2;
      }
      return { ox: -cx * ts, oy: -cy * ts, cx, cy, viewW, viewH };
    }
    function groundColor(g: number, x: number, y: number) {
      const n = hash(x, y);
      const win = winter();
      if (g === G.Grass) return win ? (n < 0.5 ? '#eef3f7' : '#e6edf3') : n < 0.5 ? '#98c95e' : '#92c358';
      if (g === G.Road) return win ? '#d3d8de' : n < 0.5 ? '#cdb48c' : '#c7ad84';
      if (g === G.Water) return win ? '#bfe0ee' : '#4fb3d9';
      if (g === G.Dune) return win ? '#dfe5ea' : '#d9a85a';
      return win ? (n < 0.5 ? '#f4f6f8' : '#eef1f4') : n < 0.5 ? '#ecd29c' : '#e7cb92';
    }
    function drawTown() {
      const { ox, oy, cx, cy, viewW, viewH } = camera();
      const x0 = Math.max(0, Math.floor(cx));
      const y0 = Math.max(0, Math.floor(cy));
      const x1 = Math.min(W - 1, Math.ceil(cx + viewW));
      const y1 = Math.min(H - 1, Math.ceil(cy + viewH));
      const s = ts;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const g = town.ground[y * W + x];
        const px = ox + x * s;
        const py = oy + y * s;
        c.fillStyle = groundColor(g, x, y);
        c.fillRect(Math.floor(px), Math.floor(py), Math.ceil(s) + 1, Math.ceil(s) + 1);
        const n = hash(x + 7, y + 3);
        if (g === G.Road) {
          c.strokeStyle = 'rgba(90,60,30,.12)'; c.lineWidth = 1;
          c.strokeRect(px + 1, py + 1, s / 2 - 1, s / 2 - 1); c.strokeRect(px + s / 2, py + s / 2, s / 2 - 1, s / 2 - 1);
        } else if (g === G.Water) {
          c.strokeStyle = winter() ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.35)'; c.lineWidth = 2;
          const wv = Math.sin(t * 2 + x * 0.8 + y) * s * 0.08;
          c.beginPath(); c.moveTo(px + s * 0.15, py + s * 0.5 + wv); c.quadraticCurveTo(px + s * 0.4, py + s * 0.35 + wv, px + s * 0.65, py + s * 0.5 + wv); c.stroke();
        } else if (g === G.Dune) {
          if (n < 0.25) { c.fillStyle = winter() ? '#c8d0d6' : '#a8814a'; c.beginPath(); c.ellipse(px + s * 0.5, py + s * 0.6, s * 0.3, s * 0.2, 0, 0, Math.PI * 2); c.fill(); }
        } else if (n < 0.12) {
          c.fillStyle = g === G.Grass ? (winter() ? '#dfe7ee' : '#6fae45') : winter() ? '#e2e7ec' : '#d4b276';
          c.fillRect(px + n * s * 6, py + s * 0.6, s * 0.08, s * 0.12);
          c.fillRect(px + n * s * 6 + s * 0.12, py + s * 0.55, s * 0.08, s * 0.17);
        } else if (n > 0.96 && g === G.Sand && !winter()) {
          emoji(c, '🌵', px + s * 0.5, py + s * 0.5, s * 0.55);
        }
      }
      // farm plots
      for (const [k, p] of Object.entries(S.plots)) {
        const [x, y] = k.split(',').map(Number);
        if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;
        const px = ox + x * s;
        const py = oy + y * s;
        c.fillStyle = winter() ? '#8a6a55' : '#8b5a3c';
        round(c, px + 1, py + 1, s - 2, s - 2, s * 0.12); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = Math.max(1, s * 0.04);
        for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(px + s * 0.12, py + (i * s) / 4); c.lineTo(px + s * 0.88, py + (i * s) / 4); c.stroke(); }
        if (S.rain && !winter()) { c.fillStyle = 'rgba(40,20,10,.25)'; round(c, px + 1, py + 1, s - 2, s - 2, s * 0.12); c.fill(); }
        if (p.seed) {
          const d = item(p.seed);
          const frac = Math.min(1, p.age / d.days!);
          if (p.ripe) {
            const bob = Math.sin(t * 3 + x) * s * 0.03;
            c.fillStyle = '#3f8f3a'; c.fillRect(px + s * 0.47, py + s * 0.5, s * 0.06, s * 0.35);
            emoji(c, item(d.grows!).icon, px + s * 0.5, py + s * 0.45 + bob, s * 0.62);
          } else {
            c.strokeStyle = '#3f9a3a'; c.lineWidth = Math.max(1.5, s * 0.06); c.lineCap = 'round';
            const hgt = s * (0.12 + frac * 0.45);
            c.beginPath(); c.moveTo(px + s * 0.5, py + s * 0.8); c.lineTo(px + s * 0.5, py + s * 0.8 - hgt); c.stroke();
            c.fillStyle = '#4fb348';
            c.beginPath(); c.ellipse(px + s * 0.4, py + s * 0.8 - hgt * 0.7, s * 0.1 * (0.5 + frac), s * 0.05 * (0.5 + frac), -0.5, 0, Math.PI * 2); c.ellipse(px + s * 0.6, py + s * 0.8 - hgt * 0.8, s * 0.1 * (0.5 + frac), s * 0.05 * (0.5 + frac), 0.5, 0, Math.PI * 2); c.fill();
          }
        }
      }
      // highlight the tile you would use
      if (!modalOpen && mode === 'play') {
        const [dx, dy] = DIRS[S.dir];
        const fx = Math.floor(S.px + dx * 0.8);
        const fy = Math.floor(S.py + dy * 0.8);
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2;
        c.setLineDash([4, 4]);
        c.strokeRect(ox + fx * s + 2, oy + fy * s + 2, s - 4, s - 4);
        c.setLineDash([]);
      }
      // sort everything that stands up by its feet
      const things: { y: number; draw: () => void }[] = [];
      const inView = (x: number, y: number, m = 3) => x > cx - m && x < cx + viewW + m && y > cy - m && y < cy + viewH + m + 2;
      const night = nightAmount();
      for (const b of BUILDINGS) {
        if (!inView(b.x + b.w / 2, b.y + b.h / 2, 6)) continue;
        const locked = PEOPLE.some((p) => p.id === b.id) && S.friends[b.id].hearts < FRIENDS_AT && S.spouse !== b.id;
        things.push({ y: b.y + b.h, draw: () => drawBuilding(c, b, s, ox, oy, night, winter(), S.houseLevel, locked) });
      }
      for (const p of town.palms) if (inView(p.x, p.y)) things.push({ y: p.y + 0.9, draw: () => drawPalm(c, ox + p.x * s, oy + p.y * s, s, t, winter()) });
      town.bushes.forEach((b, i) => { if (inView(b.x, b.y)) things.push({ y: b.y + 0.85, draw: () => drawBush(c, ox + b.x * s, oy + b.y * s, s, season(), S.shaken.includes(i), shakeAnim.get(i) ?? 0) }); });
      for (const tr of S.trash) if (inView(tr.x, tr.y)) things.push({ y: tr.y + 0.5, draw: () => { c.fillStyle = 'rgba(0,0,0,.15)'; c.beginPath(); c.ellipse(ox + tr.x * s + s / 2, oy + tr.y * s + s * 0.7, s * 0.25, s * 0.08, 0, 0, Math.PI * 2); c.fill(); emoji(c, item(tr.id).icon, ox + tr.x * s + s / 2, oy + tr.y * s + s * 0.5, s * 0.5); } });
      // fountain
      things.push({ y: FOUNTAIN.y + 2, draw: () => drawFountain(ox + FOUNTAIN.x * s, oy + FOUNTAIN.y * s, s) });
      for (const n of townNpcs()) {
        if (!inView(n.x, n.y)) continue;
        const p = person(n.id);
        things.push({ y: n.y, draw: () => { drawPerson(c, ox + n.x * s, oy + n.y * s + s * 0.25, s, p.colors, p.hairStyle, n.dir, n.wait > 0 || n.talking > 0 ? 0 : n.walk); nameTag(p.name.split(' ')[0], ox + n.x * s, oy + n.y * s - s * 0.95, S.friends[n.id].hearts); } });
      }
      addFriends(things, ox, oy, s);
      things.push({ y: S.py, draw: () => drawPerson(c, ox + S.px * s, oy + S.py * s + s * 0.25, s, PLAYER_COLORS, 'short', S.dir, moving ? walkT : 0, { hat: '#e8d9a8' }) });
      things.sort((a, b) => a.y - b.y);
      for (const th of things) th.draw();
      drawPops(ox, oy);
      drawWeather();
      if (night > 0) {
        c.fillStyle = `rgba(16,22,70,${night})`;
        c.fillRect(0, 0, vw, vh);
        // windows and lamps glow at night
        c.globalCompositeOperation = 'lighter';
        for (const b of BUILDINGS) {
          if (!inView(b.x + b.w / 2, b.y + b.h / 2, 6)) continue;
          const gx = ox + (b.x + b.w / 2) * s;
          const gy = oy + (b.y + 2.5) * s;
          const rg = c.createRadialGradient(gx, gy, 0, gx, gy, s * 3);
          rg.addColorStop(0, `rgba(255,200,90,${night * 0.45})`); rg.addColorStop(1, 'rgba(255,200,90,0)');
          c.fillStyle = rg; c.fillRect(gx - s * 3, gy - s * 3, s * 6, s * 6);
        }
        c.globalCompositeOperation = 'source-over';
      }
    }
    function drawFountain(x: number, y: number, s: number) {
      c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(x + s, y + s * 1.8, s * 1.05, s * 0.3, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = winter() ? '#dfe5ea' : '#c9b9a0'; c.beginPath(); c.ellipse(x + s, y + s * 1.2, s * 1, s * 0.75, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = winter() ? '#bfe0ee' : '#5fc0e3'; c.beginPath(); c.ellipse(x + s, y + s * 1.15, s * 0.8, s * 0.55, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#b7a68a'; c.fillRect(x + s * 0.9, y + s * 0.3, s * 0.2, s * 0.85);
      if (!winter()) {
        c.fillStyle = 'rgba(200,240,255,.8)';
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t; const r = s * (0.25 + ((t * 0.8 + i * 0.13) % 1) * 0.4); c.beginPath(); c.arc(x + s + Math.cos(a) * r, y + s * 0.4 + Math.sin(a) * r * 0.4 + ((t * 0.8 + i * 0.13) % 1) * s * 0.6, s * 0.04, 0, Math.PI * 2); c.fill(); }
      }
    }
    function nameTag(name: string, x: number, y: number, hearts: number) {
      c.font = `800 ${Math.max(10, ts * 0.26)}px ui-rounded, system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const label = hearts ? `${name} ❤${hearts}` : name;
      const w = c.measureText(label).width + 10;
      c.fillStyle = 'rgba(40,25,15,.6)'; round(c, x - w / 2, y - ts * 0.17, w, ts * 0.34, ts * 0.12); c.fill();
      c.fillStyle = '#fff'; c.fillText(label, x, y);
    }
    function drawPops(ox: number, oy: number) {
      for (const p of pops) {
        c.globalAlpha = Math.min(1, p.life);
        c.font = `900 ${Math.max(12, ts * 0.32)}px ui-rounded, system-ui, sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        const y = oy + p.y * ts - (1.4 - p.life) * ts * 0.6;
        c.lineWidth = 4; c.strokeStyle = 'rgba(40,25,15,.75)';
        c.strokeText(p.text, ox + p.x * ts, y);
        c.fillStyle = '#fff8e0'; c.fillText(p.text, ox + p.x * ts, y);
        c.globalAlpha = 1;
      }
    }
    function drawWeather() {
      if (!S.rain) { drops = []; return; }
      const snow = winter();
      const want = snow ? 120 : 160;
      while (drops.length < want) drops.push({ x: Math.random() * vw, y: Math.random() * vh, v: snow ? rand(30, 70) : rand(500, 800), len: snow ? rand(1.5, 3.5) : rand(8, 16) });
      if (snow) {
        c.fillStyle = 'rgba(255,255,255,.9)';
        for (const d of drops) { c.beginPath(); c.arc(d.x + Math.sin(t + d.len * 3) * 8, d.y, d.len, 0, Math.PI * 2); c.fill(); }
      } else {
        c.strokeStyle = 'rgba(180,210,255,.6)'; c.lineWidth = 1.5;
        c.beginPath();
        for (const d of drops) { c.moveTo(d.x, d.y); c.lineTo(d.x - d.len * 0.25, d.y + d.len); }
        c.stroke();
        c.fillStyle = 'rgba(60,80,120,.12)'; c.fillRect(0, 0, vw, vh);
      }
    }
    function stepWeather(dt: number) {
      for (const d of drops) {
        d.y += d.v * dt;
        d.x -= d.v * dt * (winter() ? 0.05 : 0.25);
        if (d.y > vh) { d.y = -10; d.x = Math.random() * (vw + 100); }
      }
    }
    function drawRoom() {
      if (!room) return;
      const { ox, oy } = camera();
      const s = ts;
      c.fillStyle = '#2a1e18'; c.fillRect(0, 0, vw, vh);
      // back wall
      c.fillStyle = room.wall; c.fillRect(ox - s * 0.2, oy - s * 1.2, room.w * s + s * 0.4, s * 1.2);
      c.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < room.w * 2; i++) c.fillRect(ox + i * s * 0.5, oy - s * 1.2, s * 0.06, s * 1.2);
      c.fillStyle = '#8a5a32'; c.fillRect(ox - s * 0.2, oy - s * 0.12, room.w * s + s * 0.4, s * 0.12);
      // floor
      for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
        c.fillStyle = (x + y) % 2 ? room.floor : shade(room.floor, -8);
        c.fillRect(ox + x * s, oy + y * s, s + 1, s + 1);
        c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(ox + x * s, oy + y * s + s * 0.48, s, 2);
      }
      // door mat
      const dx = Math.floor(room.w / 2);
      c.fillStyle = '#7a3b2a'; round(c, ox + dx * s + s * 0.1, oy + room.h * s - s * 0.05, s * 0.8, s * 0.5, s * 0.1); c.fill();
      c.fillStyle = '#fff'; c.font = `800 ${Math.max(9, s * 0.22)}px ui-rounded, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('EXIT', ox + dx * s + s / 2, oy + room.h * s + s * 0.2);
      const things: { y: number; draw: () => void }[] = [];
      for (const f of room.furn) {
        if (f.kind === 'rug') { drawFurn(c, f, s, ox, oy, t); continue; }
        things.push({ y: f.y + f.h - 0.01, draw: () => drawFurn(c, f, s, ox, oy, t) });
      }
      if (room.id === 'home') {
        const cribs = room.furn.filter((f) => f.kind === 'crib');
        S.kids.forEach((k, i) => {
          const cf = cribs[i];
          if (!cf) return;
          const grown = S.day - k.born >= 14;
          const colors: [string, string, string] = [['#f7a8c4', '#9fd3ea', '#ffe08a'][i % 3], PLAYER_COLORS[1], S.spouse ? person(S.spouse).colors[2] : PLAYER_COLORS[2]];
          if (grown) {
            const kx = cf.x + 0.5 + Math.sin(t * 0.7 + i) * 0.6;
            const ky = cf.y + 1.6;
            things.push({ y: ky, draw: () => { drawPerson(c, ox + kx * s, oy + ky * s, s, colors, 'short', 0, t, { baby: true }); nameTag(k.name, ox + kx * s, oy + ky * s - s * 0.75, 0); } });
          } else {
            things.push({ y: cf.y + 0.99, draw: () => { drawPerson(c, ox + (cf.x + 0.5) * s, oy + (cf.y + 0.75) * s, s * 0.8, colors, 'short', 0, 0, { baby: true }); nameTag(k.name, ox + (cf.x + 0.5) * s, oy + cf.y * s - s * 0.1, 0); } });
          }
        });
      }
      if (room.keeper) {
        const kp = room.keeper;
        things.push({ y: kp.y, draw: () => { drawPerson(c, ox + kp.x * s, oy + kp.y * s + s * 0.25, s, kp.colors, kp.hair, 0, 0); nameTag(kp.name, ox + kp.x * s, oy + kp.y * s - s * 0.95, 0); } });
      }
      for (const n of roomNpcs()) {
        const p = person(n.id);
        things.push({ y: n.y, draw: () => { drawPerson(c, ox + n.x * s, oy + n.y * s + s * 0.25, s, p.colors, p.hairStyle, 0, 0); nameTag(p.name.split(' ')[0], ox + n.x * s, oy + n.y * s - s * 0.95, S.friends[n.id].hearts); } });
      }
      addFriends(things, ox, oy, s);
      things.push({ y: S.py, draw: () => drawPerson(c, ox + S.px * s, oy + S.py * s + s * 0.25, s, PLAYER_COLORS, 'short', S.dir, moving ? walkT : 0, { hat: '#e8d9a8' }) });
      things.sort((a, b) => a.y - b.y);
      for (const th of things) th.draw();
      // room name
      c.font = `900 ${Math.max(13, s * 0.36)}px ui-rounded, system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#5a3a20'; c.fillText(room.title, ox + (room.w * s) / 2, oy - s * 0.6);
      drawPops(ox, oy);
      const night = nightAmount() * 0.4;
      if (night > 0) { c.fillStyle = `rgba(16,22,70,${night})`; c.fillRect(0, 0, vw, vh); }
    }
    function shade(hex: string, d: number) {
      const v = parseInt(hex.slice(1), 16);
      const ch = (x: number) => clamp(((v >> x) & 255) + d, 0, 255);
      return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
    }

    // ---------- loop ----------
    function frame(now: number) {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      withPals();
      if (mode === 'intro') { drawIntro(dt); return; }
      if (mode === 'title') { drawTitleBg(); return; }
      update(dt);
      stepWeather(dt);
      for (const p of pops) p.life -= dt;
      while (pops.length && pops[0].life <= 0) pops.shift();
      if (room) drawRoom();
      else drawTown();
      if (fade > 0) {
        c.fillStyle = `rgba(0,0,0,${Math.min(1, fade)})`;
        c.fillRect(0, 0, vw, vh);
        fade -= dt;
      }
      updateHud();
    }
    function drawTitleBg() {
      const g = c.createLinearGradient(0, 0, 0, vh);
      g.addColorStop(0, '#ff9f5a'); g.addColorStop(0.6, '#ffd89a'); g.addColorStop(1, '#e7b866');
      c.fillStyle = g; c.fillRect(0, 0, vw, vh);
      c.fillStyle = '#dfa955';
      c.beginPath(); c.moveTo(0, vh);
      for (let x = 0; x <= vw + 10; x += 10) c.lineTo(x, vh * 0.75 + Math.sin(x / 120 + t * 0.3) * 18);
      c.lineTo(vw, vh); c.fill();
      for (let i = 0; i < 5; i++) drawPalm(c, (vw / 5) * i + 20, vh * 0.75 - 70, 70, t, false);
    }

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      vw = el.clientWidth;
      vh = el.clientHeight;
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ts = clamp(Math.min(vw / 16, vh / 11), 30, 58);
    }

    // ---------- input ----------
    function onKey(e: KeyboardEvent) {
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); return; }
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      unlockAudio();
      if (k === 'escape') {
        if (modalOpen && mode === 'play') closeModal();
        else if (mode === 'play') openMenu();
        else if (mode === 'intro') endIntro();
        return;
      }
      if (modalOpen || mode !== 'play') return;
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); e.preventDefault(); return; }
      if (k === 'e' || k === ' ' || k === 'enter') { e.preventDefault(); actFacing(); return; }
      if (k === 'f') { openFriends(); return; }
      if (/^[1-9]$/.test(k)) selectIndex(Number(k) - 1);
    }
    function worldAt(ev: PointerEvent) {
      const r = canvas.getBoundingClientRect();
      const { ox, oy } = camera();
      return { x: (ev.clientX - r.left - ox) / ts, y: (ev.clientY - r.top - oy) / ts };
    }
    function onPointerDown(ev: PointerEvent) {
      unlockAudio();
      if (mode !== 'play' || modalOpen) return;
      const w = worldAt(ev);
      const id = npcAt(w.x, w.y);
      if (id) {
        const n = npcPos(id)!;
        if (Math.hypot(n.x - S.px, n.y - S.py) < 1.6) openPerson(id);
        else target = { x: n.x, y: n.y, act: null, npc: id, stuck: 0 };
        return;
      }
      const tx = Math.floor(w.x);
      const ty = Math.floor(w.y);
      const dist = Math.hypot(tx + 0.5 - S.px, ty + 0.5 - S.py);
      // click the bed from anywhere in your house to sleep
      if (room?.id === 'home' && room.furn.some((f) => f.kind === 'bed' && tx >= f.x && tx < f.x + f.w && ty >= f.y && ty < f.y + f.h)) { askSleep(); return; }
      if (dist < 1.6 && dist > 0.3) {
        faceTo(tx + 0.5, ty + 0.5);
        if (act(tx, ty)) return;
      }
      if (isSpecial(tx, ty) || (!room && (S.sel === 'hoe' || item(S.sel).kind === 'seed') && (canTill(tx, ty) || S.plots[plotKey(tx, ty)]))) {
        target = { x: tx + 0.5, y: ty + 0.5, act: { x: tx, y: ty }, npc: null, stuck: 0 };
        return;
      }
      target = { x: w.x, y: w.y, act: null, npc: null, stuck: 0 };
      holding = true;
      canvas.setPointerCapture(ev.pointerId);
    }
    function onPointerMove(ev: PointerEvent) {
      if (!holding || !target || target.act || target.npc) return;
      const w = worldAt(ev);
      target.x = w.x; target.y = w.y;
    }
    function onPointerUp() { holding = false; }

    el.querySelector('.ct-right')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!b || modalOpen) return;
      unlockAudio();
      if (b.dataset.b === 'friends') openFriends();
      else if (b.dataset.b === 'menu') openMenu();
      else if (b.dataset.b === 'exit') { save(); onExit(); }
    });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    addEventListener('resize', resize);
    const onBlur = () => keys.clear();
    addEventListener('blur', onBlur);
    resize();
    showTitle();
    raf = requestAnimationFrame(frame);

    // debugging hook for tests
    (window as unknown as { __citys?: unknown }).__citys = { get S() { return S; }, npcs, newDay, addItem, addXp, setMinute: (m: number) => (S.minute = m), enter, leave };

    return () => {
      pals.close();
      save();
      stopped = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('resize', resize);
      removeEventListener('blur', onBlur);
      delete (window as unknown as { __citys?: unknown }).__citys;
      stopAudio();
      root.innerHTML = '';
    };
  },
};
export default game;

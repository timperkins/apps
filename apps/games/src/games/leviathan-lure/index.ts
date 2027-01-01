// Leviathan Lure: drop your hook from the boat, steer it past zap jellies, hook fish all the way down and up,
// fight giant sea monsters in a tension battle, sell the catch and upgrade until you can reach the
// Leviathan Trench and land the king of the deep. Creatures are in data.ts, drawing in draw.ts.
import './style.css';
import type { GameModule } from '../types';
import {
  BOAT_NAMES, FLOOR_M, SPECIES, SPECIES_BY_ID, UPGRADES, ZONES, newSave, upVal, zoneAt,
  type SaveData, type Species, type UpgradeId,
} from './data';
import { boatBob, drawBoat, drawCreature, rodTip } from './draw';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import { recordResult } from '../../stats';
import { nameTag, together } from '../../net/together';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { onBoost, pile } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';

const SAVE_KEY = 'leviathan-lure-v1';
const WW = 480; // world width in units
const M = 10; // units per meter
const HOOK_R = 13;

/** Advanced mode's power cards: one after every trip with a catch. They last until you leave the game. */
const CARDS: Card[] = [
  { id: 'cap', icon: '🪝', name: 'More hooks', note: 'Carry two more fish.' },
  { id: 'gold', icon: '✨', name: 'Golden sea', note: 'More golden fish swim by.', max: 4 },
  { id: 'sell', icon: '🪙', name: 'Good prices', note: 'Your catch sells for 15% more.' },
  { id: 'zap', icon: '🧤', name: 'Rubber gloves', note: 'One zap every trip does nothing.', max: 3 },
  { id: 'line', icon: '🧵', name: 'Longer line', note: 'Go 40 meters deeper.' },
  { id: 'tough', icon: '💪', name: 'Steady hands', note: 'The green part is 15% wider in monster fights.', max: 4 },
  { id: 'pull', icon: '🧲', name: 'Yummy bait', note: 'Fish swim toward your hook.', max: 3 },
];

interface Fish {
  gold?: boolean; // Advanced mode: worth five times as much
  sp: Species;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  t0: number;
  hooked: boolean;
  panic: number;
  cd: number; // can't be hooked / can't zap again for a moment
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  kind: 'bubble' | 'spark' | 'text' | 'coin';
  text?: string;
}
interface Flyer {
  gold?: boolean;
  sp: Species;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  delay: number;
  popped: boolean;
}
type Mode = 'harbor' | 'drop' | 'reel' | 'fight' | 'surface';

function loadSave(): SaveData {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as SaveData | null;
    if (s && s.v === 1) return { ...newSave(), ...s, lv: { ...newSave().lv, ...s.lv } };
  } catch {
    /* bad save */
  }
  return newSave();
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

function pickWeighted<T>(list: T[], w: (t: T) => number): T | null {
  const total = list.reduce((s, x) => s + w(x), 0);
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (const x of list) {
    r -= w(x);
    if (r <= 0) return x;
  }
  return list[list.length - 1];
}

function mixColor(a: string, b: string, k: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(',')})`;
}

/** Water color at a depth in meters. */
function waterAt(m: number) {
  const z = zoneAt(m);
  const zone = ZONES[z];
  const next = ZONES[z + 1]?.top ?? '#05020c';
  return mixColor(zone.top, next, clamp((m - zone.fromM) / (zone.toM - zone.fromM), 0, 1));
}

/** A little picture of a creature for the Sea Log and the trip report. */
function thumb(sp: Species, px: number, hidden = false) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = px * dpr;
  c.style.width = c.style.height = `${px}px`;
  const g = c.getContext('2d')!;
  const span = sp.shape === 'jelly' ? sp.size * 1.3 : sp.shape === 'eel' || sp.shape === 'leviathan' ? sp.size * 1.15 : sp.size * 1.45;
  const k = (px * dpr) / span;
  g.translate((px * dpr) / 2, (px * dpr) / 2 - (sp.shape === 'jelly' ? sp.size * 0.2 * k : 0));
  g.scale(k, k);
  if (hidden) g.filter = 'brightness(0) opacity(.45)';
  drawCreature(g, sp, 0.6);
  return c;
}

function mount(root: HTMLElement, { onExit }: { onExit: () => void }) {
  document.title = 'Leviathan Lure';
  const save = loadSave();
  resetPerks();
  /** An upgrade's value with mods and power cards on top. */
  const val = (id: UpgradeId) => {
    const v = upVal(save, id);
    if (id === 'hooks') return v * (modOn('net') ? 3 : 1) + 2 * perk('cap');
    if (id === 'line') return Math.min(FLOOR_M, v + 40 * perk('line'));
    if (id === 'strength') return modOn('mega') ? 6 : v;
    if (id === 'boat') return Math.round(v * (1 + 0.15 * perk('sell')) * 100) / 100;
    return v;
  };
  /** Somebody at the market wants this fish: it pays WANTED_PAYS times as much this trip. */
  const WANTED_PAYS = 4;
  let wanted = '';
  const worth = (f: { sp: Species; gold?: boolean }) => Math.round(f.sp.value * val('boat') * (f.gold ? 5 : 1) * (f.sp.id === wanted ? WANTED_PAYS : 1) * (modOn('rich') ? 5 : 1));
  const persist = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
      /* full or private */
    }
  };

  const wrap = document.createElement('div');
  wrap.className = 'll';
  wrap.innerHTML = `
    <canvas class="ll-canvas"></canvas>
    <div class="ll-hud">
      <button class="ll-icon" data-b="exit" title="Back to games">✕</button>
      <div class="ll-depth"></div>
      <div class="ll-pill ll-hooks"></div>
      <div class="ll-pill ll-coins"></div>
      <button class="ll-icon" data-b="mute" title="Sound"></button>
    </div>
    <div class="ll-meter" hidden><div class="ll-meter-zones"></div><div class="ll-meter-max"></div><div class="ll-meter-hook"></div></div>
    <button class="ll-reel" hidden>⤒ REEL UP</button>
    <div class="ll-fight" hidden>
      <div class="ll-fight-name"></div>
      <div class="ll-bar"><div class="ll-zone"></div><div class="ll-needle"></div></div>
      <div class="ll-prog"><i></i></div>
      <div class="ll-fight-tip">Hold to reel in! Keep the needle in the green. Too much and the line snaps!</div>
    </div>
    <div class="ll-banner"></div>
    <div class="ll-flash"></div>
    <div class="ll-panel" hidden></div>`;
  root.appendChild(wrap);

  const $ = <T extends HTMLElement>(q: string) => wrap.querySelector<T>(q)!;
  const canvas = $<HTMLCanvasElement>('.ll-canvas');
  const ctx = canvas.getContext('2d')!;
  const dark = document.createElement('canvas');
  const dctx = dark.getContext('2d')!;
  const depthEl = $('.ll-depth');
  const hooksEl = $('.ll-hooks');
  const coinsEl = $('.ll-coins');
  const muteBtn = $<HTMLButtonElement>('[data-b="mute"]');
  const meterEl = $('.ll-meter');
  const reelBtn = $<HTMLButtonElement>('.ll-reel');
  const fightEl = $('.ll-fight');
  const bannerEl = $('.ll-banner');
  const flashEl = $('.ll-flash');
  const panel = $('.ll-panel');
  const cleanups: (() => void)[] = [];
  const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions) => {
    t.addEventListener(type, fn as EventListener, opts);
    cleanups.push(() => t.removeEventListener(type, fn as EventListener));
  };

  // depth meter zones
  $('.ll-meter-zones').innerHTML = ZONES.map(
    (z) => `<i style="height:${((z.toM - z.fromM) / FLOOR_M) * 100}%;background:${z.top}" title="${z.name}"></i>`,
  ).join('');

  // ---------- state ----------
  let mode: Mode = 'harbor';
  let cw = 0;
  let ch = 0;
  let dpr = 1;
  let s = 1; // pixels per world unit
  let viewL = 0;
  let viewR = WW;
  let camY = -150;
  let time = 0;
  let shake = 0;
  let fishes: Fish[] = [];
  let particles: Particle[] = [];
  let flyers: Flyer[] = [];
  const hook = { x: WW / 2, y: 0, stun: 0, targetX: WW / 2 };
  let hooked: Fish[] = [];
  let maxY = 0; // deepest the line goes this trip, in units
  let tripBest = 0;
  let lastZone = 0;
  let tripEarn = 0;
  let surfaceTimer = 0;
  let newSpecies: string[] = [];
  let caughtLeviathan = false;
  let fight: { f: Fish; tension: number; prog: number; zoneC: number; zoneW: number; t: number; nextYank: number } | null = null;
  let holding = false; // fight: holding the reel
  const keys = new Set<string>();
  let pointerSteer = false;
  let gloves = 0; // zaps you can shrug off this trip
  let current = 0, currentT = 6; // Advanced mode: which way the sea pushes, and until when

  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = wrap.clientWidth;
    ch = wrap.clientHeight;
    canvas.width = dark.width = Math.round(cw * dpr);
    canvas.height = dark.height = Math.round(ch * dpr);
    s = Math.min(cw / WW, ch / 620);
    const vw = cw / s;
    viewL = WW / 2 - vw / 2;
    viewR = WW / 2 + vw / 2;
  };
  resize();
  on(window, 'resize', resize);

  const viewH = () => ch / s;
  const toScreenY = (y: number) => (y - camY) * s;
  onBoost('cash', () => { if (mode !== 'harbor') return false; save.coins += pile(60, save.earned); persist(); hud(); });
  const toScreenX = (x: number) => (x - viewL) * s;

  // ---------- HUD ----------
  const hud = () => {
    coinsEl.innerHTML = `🪙 ${fmt(save.coins)}`;
    muteBtn.textContent = isMuted() ? '🔇' : '🔊';
    const diving = mode !== 'harbor';
    hooksEl.hidden = !diving;
    meterEl.hidden = !diving;
    reelBtn.hidden = mode !== 'drop';
    if (diving) hooksEl.innerHTML = `🪝 ${hooked.length}/${val('hooks')}`;
  };

  const banner = (text: string, sub = '') => {
    bannerEl.innerHTML = `<b>${text}</b>${sub ? `<small>${sub}</small>` : ''}`;
    bannerEl.classList.remove('show');
    void bannerEl.offsetWidth;
    bannerEl.classList.add('show');
  };
  const flash = (color: string) => {
    flashEl.style.background = color;
    flashEl.classList.remove('go');
    void flashEl.offsetWidth;
    flashEl.classList.add('go');
  };
  const popText = (x: number, y: number, text: string, color = '#fff', size = 18) =>
    particles.push({ x, y, vx: 0, vy: -50, life: 1.3, max: 1.3, color, size, kind: 'text', text });
  const burst = (x: number, y: number, color: string, n: number, speed = 160, kind: Particle['kind'] = 'spark') => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(0.3, 1) * speed;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.9), max: 0.9, color, size: rand(2, 5), kind });
    }
  };
  const bubbles = (x: number, y: number, n: number) => {
    for (let i = 0; i < n; i++)
      particles.push({ x: x + rand(-8, 8), y: y + rand(-6, 6), vx: rand(-15, 15), vy: rand(-90, -40), life: rand(0.8, 1.6), max: 1.6, color: '#fff', size: rand(2, 5), kind: 'bubble' });
  };

  const markSeen = (sp: Species) => {
    if (!save.seen[sp.id]) {
      save.seen[sp.id] = true;
      return true;
    }
    return false;
  };

  // ---------- trips ----------
  // Friends drop their hooks in the same water. Anyone who lands a sea monster shares the prize money.
  const friends = together<{ x: number; y: number; n: number }>(root, { game: 'leviathan-lure', unit: ' m' });
  friends.listen<{ id: string }>('giant', (from, d) => {
    const sp = SPECIES_BY_ID[String(d?.id)];
    if (!sp?.giant) return;
    const gift = Math.max(5, Math.round(sp.value * 0.1));
    save.coins += gift;
    save.earned += gift;
    play('coin');
    friends.say(`🎣 ${from.name} landed the ${sp.name}! You get 🪙 ${fmt(gift)}`);
    if (mode !== 'harbor') hud();
  });
  function drawFriends() {
    friends.score(Math.round(Math.max(save.bestM, tripBest)));
    if (mode === 'harbor') return;
    const vh = viewH();
    friends.share({ x: Math.round(hook.x), y: Math.round(hook.y), n: hooked.length });
    for (const o of friends.others()) {
      const v = o.view;
      if (!v) continue;
      const off = v.y < camY + 20 ? -1 : v.y > camY + vh - 20 ? 1 : 0;
      ctx.save();
      if (off) { // above or below the screen: an arrow with how far
        const y = off < 0 ? camY + 74 : camY + vh - 16;
        nameTag(ctx, { name: `${off < 0 ? '▲' : '▼'} ${o.name} ${Math.round(v.y / M)} m`, color: o.color }, clamp(v.x, viewL + 60, viewR - 60), y);
      } else {
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = o.color; ctx.lineCap = 'round';
        ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(WW / 2, Math.min(0, v.y)); ctx.lineTo(v.x, v.y - 10); ctx.stroke();
        ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(v.x, v.y - 10); ctx.lineTo(v.x, v.y + 4); ctx.arc(v.x - 5, v.y + 4, 5, 0, Math.PI * 0.95); ctx.stroke();
        nameTag(ctx, { name: v.n > 0.5 ? `${o.name} 🐟${Math.round(v.n)}` : o.name, color: o.color }, v.x, v.y - 18);
      }
      ctx.restore();
    }
  }

  function startTrip() {
    unlockAudio();
    closePanel();
    mode = 'drop';
    hooked = [];
    particles = [];
    flyers = [];
    fight = null;
    newSpecies = [];
    caughtLeviathan = false;
    tripEarn = 0;
    tripBest = 0;
    // every trip somebody at the market wants a different fish
    const deep = val('line'), near = SPECIES.filter((q) => !q.hazard && !q.giant && q.id !== wanted && q.minM < deep * 0.9);
    wanted = near.length ? near[Math.floor(Math.random() * near.length)].id : '';
    if (wanted) banner(`Wanted: ${SPECIES_BY_ID[wanted].name}!`, `Pays ×${WANTED_PAYS} this trip · ${SPECIES_BY_ID[wanted].minM} to ${Math.min(deep, SPECIES_BY_ID[wanted].maxM)} m down`);
    lastZone = 0;
    maxY = val('line') * M;
    hook.x = hook.targetX = WW / 2;
    hook.y = 0;
    hook.stun = 0;
    save.trips++;
    friends.playing(true);
    gloves = perk('zap'); current = 0; currentT = 4;
    // fill the sea
    fishes = [];
    const vw = viewR - viewL;
    const gap = 46 * (WW / Math.max(WW, vw)) ** 0.5;
    const regular = SPECIES.filter((sp) => !sp.giant);
    for (let y = 4 * M; y < Math.min(maxY + 40 * M, (FLOOR_M - 8) * M); y += rand(gap * 0.6, gap * 1.4)) {
      const m = y / M;
      const sp = pickWeighted(regular.filter((x) => m >= x.minM && m <= x.maxM), (x) => x.weight);
      if (sp) addFish(sp, rand(viewL, viewR), y);
    }
    if (advanced()) {
      for (const f of fishes) if (!f.sp.hazard && Math.random() < 0.05 * (1 + perk('gold'))) f.gold = true;
      // jelly swarms, each with a golden fish hiding in the middle
      for (let y = 45 * M; y < Math.min(maxY, (FLOOR_M - 30) * M); y += rand(90, 150) * M) {
        const m = y / M, x = rand(viewL + 120, viewR - 120);
        const jelly = regular.find((q) => q.hazard && m >= q.minM && m <= q.maxM);
        const prize = pickWeighted(regular.filter((q) => !q.hazard && m >= q.minM && m <= q.maxM), (q) => q.value);
        if (!jelly || !prize) continue;
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; addFish(jelly, x + Math.cos(a) * 95, y + Math.sin(a) * 95); }
        addFish(prize, x, y);
        const f = fishes[fishes.length - 1];
        f.gold = true; f.vx *= 0.1;
      }
    }
    for (const sp of SPECIES.filter((x) => x.giant)) {
      const top = sp.minM * M;
      const bottom = Math.min(sp.maxM, val('line') - 10) * M;
      if (sp.id === 'leviathan') {
        if (val('line') >= 990) addFish(sp, rand(viewL, viewR), 975 * M);
      } else if (bottom > top && Math.random() < 0.65) addFish(sp, rand(viewL, viewR), rand(top, bottom));
    }
    play('splash');
    bubbles(hook.x, 4, 20);
    burst(hook.x, 0, '#dff6ff', 18, 200);
    hud();
  }

  function addFish(sp: Species, x: number, y: number) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    fishes.push({ sp, x, y, baseY: y, vx: dir * sp.speed * rand(0.7, 1.3), t0: Math.random() * 10, hooked: false, panic: 0, cd: 0 });
  }

  function startReel() {
    if (mode !== 'drop') return;
    mode = 'reel';
    play('reel');
    hud();
  }

  function hookFish(f: Fish) {
    f.hooked = true;
    hooked.push(f);
    gameEvent('score');
    play('hook');
    bubbles(f.x, f.y, 8);
    burst(hook.x, hook.y, f.sp.c1, 12, 140);
    const isNew = markSeen(f.sp);
    popText(hook.x, hook.y - 20, (isNew ? `NEW! ${f.sp.name}` : f.sp.name) + (f.gold ? ' ✨ GOLDEN!' : ''), isNew || f.gold ? '#ffe066' : '#fff', isNew ? 20 : 16);
    if (isNew) play('new');
    if (hooked.length >= val('hooks') && mode === 'drop') {
      popText(hook.x, hook.y - 44, 'Hooks full!', '#7affd8', 18);
      startReel();
    }
    hud();
  }

  function zap(f: Fish) {
    f.cd = 1.6;
    if (modOn('god')) return;
    if (gloves > 0) { gloves--; markSeen(f.sp); popText(hook.x, hook.y - 24, '🧤 No zap!', '#7affd8', 18); return; }
    hook.stun = 0.7;
    shake = Math.max(shake, 10);
    play('zap');
    flash('rgba(255,255,255,.55)');
    burst(hook.x, hook.y, f.sp.glow ?? f.sp.c1, 24, 220);
    markSeen(f.sp);
    const lost = hooked.pop();
    if (lost) {
      lost.hooked = false;
      lost.panic = 1;
      lost.cd = 2;
      lost.x = hook.x;
      lost.y = lost.baseY = hook.y + 20;
      lost.vx = (Math.random() < 0.5 ? -1 : 1) * 220;
      popText(hook.x, hook.y - 24, `ZAP! ${lost.sp.name} got away`, '#ff8ad8', 16);
    } else popText(hook.x, hook.y - 24, 'ZAP!', '#ff8ad8', 22);
    hud();
  }

  function touchGiant(f: Fish) {
    markSeen(f.sp);
    if (val('strength') < f.sp.giant!) {
      f.cd = 3;
      f.panic = 1;
      hook.stun = 0.9;
      shake = 16;
      play('snap');
      flash('rgba(255,60,60,.35)');
      popText(hook.x, hook.y - 30, `${f.sp.name} is TOO STRONG!`, '#ff6a5a', 18);
      popText(hook.x, hook.y - 8, `Needs Line Strength ${f.sp.giant}`, '#ffd0c0', 14);
      hook.x += f.vx > 0 ? 60 : -60;
      return;
    }
    mode = 'fight';
    const lvGap = val('strength') - f.sp.giant!;
    fight = { f, tension: 0.35, prog: 0.25, zoneC: 0.5, zoneW: clamp(0.2 + lvGap * 0.06 - (f.sp.id === 'leviathan' ? 0.03 : 0), 0.15, 0.36) * (1 + 0.15 * perk('tough')) * (modOn('mega') ? 1.6 : 1), t: 0, nextYank: 1 };
    holding = false;
    play('giant');
    shake = 20;
    flash('rgba(0,0,0,.4)');
    banner(f.sp.name.toUpperCase(), 'SEA MONSTER!');
    $('.ll-fight-name').textContent = `${f.sp.name} · ${fmt(f.sp.value)} coins`;
    fightEl.hidden = false;
    hud();
  }

  function endFight(won: boolean) {
    const f = fight!.f;
    fight = null;
    fightEl.hidden = true;
    holding = false;
    if (won) {
      gameEvent('ko');
      f.hooked = true;
      hooked.push(f);
      play('caught');
      flash('rgba(255,230,120,.45)');
      burst(hook.x, hook.y, '#ffe066', 40, 260);
      popText(hook.x, hook.y - 40, `CAUGHT THE ${f.sp.name.toUpperCase()}!`, '#ffe066', 22);
      mode = 'reel';
    } else {
      f.cd = 4;
      f.panic = 1;
      f.vx = (f.vx > 0 ? 1 : -1) * f.sp.speed * 3;
      hook.stun = 0.8;
      mode = 'reel';
    }
    hud();
  }

  function surface() {
    mode = 'surface';
    hook.y = 0;
    play('splash');
    burst(hook.x, 0, '#dff6ff', 24, 240);
    flyers = hooked.map((f, i) => ({
      gold: f.gold,
      sp: f.sp,
      x: hook.x,
      y: -5,
      vx: rand(-90, 90),
      vy: -rand(380, 520) - (f.sp.giant ? 0 : 0),
      rot: 0,
      vr: rand(-6, 6),
      delay: i * 0.22,
      popped: false,
    }));
    for (const f of hooked) {
      save.log[f.sp.id] = (save.log[f.sp.id] ?? 0) + 1;
      if (save.log[f.sp.id] === 1) newSpecies.push(f.sp.id);
      tripEarn += worth(f);
      if (f.sp.id === 'leviathan') caughtLeviathan = true;
      if (f.sp.giant) friends.send('giant', { id: f.sp.id });
    }
    save.bestM = Math.max(save.bestM, tripBest);
    surfaceTimer = 0;
    hud();
  }

  // ---------- panels ----------
  function closePanel() {
    panel.hidden = true;
    panel.innerHTML = '';
  }

  function harbor() {
    mode = 'harbor';
    friends.playing(false);
    fishes = [];
    hooked = [];
    flyers = [];
    fight = null;
    fightEl.hidden = true;
    hook.y = 0;
    persist();
    hud();
    panel.hidden = false;
    panel.className = 'll-panel ll-harbor';
    const caught = SPECIES.filter((x) => (save.log[x.id] ?? 0) > 0).length;
    const total = SPECIES.filter((x) => !x.hazard).length;
    panel.innerHTML = `
      <h1 class="ll-title">LEVIATHAN<span>LURE</span></h1>
      <p class="ll-sub">${save.won ? '👑 You caught the Leviathan! Can you do it again?' : 'Hook fish, fight sea monsters, and catch the Leviathan at the bottom of the sea!'}</p>
      <div class="ll-stats"><span>⛵ ${BOAT_NAMES[save.lv.boat]}</span><span>📏 Best ${fmt(save.bestM)} m</span><span>📖 ${caught}/${total}</span></div>
      <button class="ll-cast">🎣 CAST OFF</button>
      <div class="ll-ups">${UPGRADES.map((u) => {
        const lv = save.lv[u.id];
        const max = lv >= u.costs.length - 1;
        const cost = max ? 0 : u.costs[lv + 1];
        return `<div class="ll-up">
          <div class="ll-up-icon">${u.icon}</div>
          <div class="ll-up-info"><b>${u.name}</b><small>${u.label(u.values[lv])}${max ? '' : ` → <em>${u.label(u.values[lv + 1])}</em>`}</small>
            <div class="ll-pips">${u.costs.map((_, i) => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</div></div>
          <button class="ll-buy" data-up="${u.id}" ${max || save.coins < cost ? 'disabled' : ''}>${max ? 'MAX' : `🪙 ${fmt(cost)}`}</button>
        </div>`;
      }).join('')}</div>
      <div class="ll-row"><button class="ll-btn" data-p="log">📖 Sea Log</button><button class="ll-btn" data-p="help">❓ How to play</button></div>`;
  }

  function buy(id: string) {
    const u = UPGRADES.find((x) => x.id === id);
    if (!u) return;
    const lv = save.lv[u.id];
    const cost = u.costs[lv + 1];
    if (cost === undefined || save.coins < cost) return play('deny');
    save.coins -= cost;
    save.lv[u.id]++;
    play('buy');
    harbor();
    const card = panel.querySelector(`[data-up="${id}"]`)?.closest('.ll-up');
    card?.classList.add('ll-bought');
  }

  function seaLog() {
    panel.hidden = false;
    panel.className = 'll-panel ll-log';
    panel.innerHTML = `<div class="ll-log-head"><button class="ll-icon" data-p="back">←</button><h2>Sea Log</h2></div>
      <div class="ll-grid"></div><div class="ll-detail">Tap a creature to read about it.</div>`;
    const grid = panel.querySelector('.ll-grid')!;
    const detail = panel.querySelector<HTMLElement>('.ll-detail')!;
    for (const sp of SPECIES) {
      const seen = !!save.seen[sp.id];
      const n = save.log[sp.id] ?? 0;
      const b = document.createElement('button');
      b.className = `ll-cell${sp.giant ? ' giant' : ''}${sp.hazard ? ' hazard' : ''}`;
      b.appendChild(thumb(sp, 64, !seen));
      const lbl = document.createElement('span');
      lbl.textContent = seen ? sp.name : '???';
      b.appendChild(lbl);
      if (n) {
        const badge = document.createElement('em');
        badge.textContent = `×${n}`;
        b.appendChild(badge);
      }
      b.onclick = () => {
        play('tap');
        detail.innerHTML = seen
          ? `<b>${sp.name}</b> · ${ZONES[zoneAt(sp.minM)].name} (${sp.minM}–${sp.maxM} m)<br>${sp.desc}<br>${
              sp.hazard ? '⚡ Hazard: avoid it!' : `🪙 ${fmt(sp.value)} coins${sp.giant ? ` · 💪 Needs Line Strength ${sp.giant}` : ''} · Caught ${n}`
            }`
          : `<b>???</b> · Lives around ${sp.minM}–${sp.maxM} m. Go find it!`;
      };
      grid.appendChild(b);
    }
  }

  function help() {
    panel.hidden = false;
    panel.className = 'll-panel ll-help';
    panel.innerHTML = `<div class="ll-log-head"><button class="ll-icon" data-p="back">←</button><h2>How to play</h2></div>
      <ul>
        <li>🎣 <b>Cast off</b> and your hook sinks down into the sea.</li>
        <li>👆 <b>Steer</b> by dragging your finger, moving the mouse, or using ← → keys.</li>
        <li>🐟 Touch fish to <b>hook</b> them, on the way down <i>and</i> back up.</li>
        <li>⚡ Dodge <b>jellies</b>! A zap makes you drop a fish.</li>
        <li>⤒ Tap <b>Reel up</b> (or Space) any time. It reels up by itself when your hooks are full or the line runs out.</li>
        <li>🦈 Touch a <b>sea monster</b> to fight it. Hold down (mouse, finger or Space) to reel. Keep the needle in the green until the bar fills. Too much and the line snaps!</li>
        <li>🔦 It gets dark down deep. Upgrade the <b>lamp</b> to see.</li>
        <li>👑 The <b>Leviathan</b> waits at the very bottom, at 975 m. Catch it to win!</li>
      </ul>`;
  }

  function report() {
    roundOver(hooked.length > 0);
    panel.hidden = false;
    panel.className = 'll-panel ll-report';
    const counts = new Map<string, number>();
    for (const f of hooked) counts.set(f.sp.id, (counts.get(f.sp.id) ?? 0) + 1);
    panel.innerHTML = `<h2>${hooked.length ? 'Trip report' : 'Nothing this time!'}</h2>
      <p class="ll-sub">Deepest: <b>${fmt(tripBest)} m</b>${tripBest >= save.bestM && tripBest > 0 ? ' 🏅 best ever!' : ''}</p>
      <div class="ll-catch"></div>
      <div class="ll-total">🪙 +${fmt(tripEarn)}${save.lv.boat ? ` <small>(×${val('boat')} boat bonus)</small>` : ''}</div>
      <button class="ll-cast" data-p="harbor">⚓ Back to the harbor</button>`;
    const list = panel.querySelector('.ll-catch')!;
    for (const [id, n] of counts) {
      const sp = SPECIES_BY_ID[id];
      const row = document.createElement('div');
      row.className = 'll-catch-row';
      row.appendChild(thumb(sp, 44));
      const t = document.createElement('span');
      t.innerHTML = `${sp.name}${n > 1 ? ` ×${n}` : ''}${newSpecies.includes(id) ? ' <em>NEW!</em>' : ''}`;
      row.appendChild(t);
      const v = document.createElement('b');
      v.textContent = `🪙 ${fmt(hooked.reduce((a, f) => a + (f.sp.id === id ? worth(f) : 0), 0))}`;
      row.appendChild(v);
      list.appendChild(row);
    }
    if (hooked.length) offerCards('Good catch!', CARDS);
    if (!hooked.length) list.innerHTML = '<p class="ll-sub">Steer into fish to hook them. Watch out for jellies!</p>';
    persist();
  }

  function winScreen() {
    panel.hidden = false;
    panel.className = 'll-panel ll-win';
    panel.innerHTML = `<div class="ll-crown">👑</div><h1 class="ll-title">YOU CAUGHT<span>THE LEVIATHAN!</span></h1>
      <p class="ll-sub">The king of the deep is yours. You are the greatest angler on all the seven seas!</p>
      <div class="ll-win-art"></div>
      <div class="ll-total">🪙 +${fmt(tripEarn)} this trip</div>
      <button class="ll-cast" data-p="report">Keep going ➜</button>`;
    panel.querySelector('.ll-win-art')!.appendChild(thumb(SPECIES_BY_ID.leviathan, 220));
    play('win');
    for (let i = 0; i < 6; i++) setTimeout(() => flash(['rgba(255,90,168,.3)', 'rgba(255,230,100,.3)'][i % 2]), i * 300);
  }

  // ---------- input ----------
  on(panel, 'click', (e: MouseEvent) => {
    const t = e.target as HTMLElement;
    const up = t.closest<HTMLElement>('[data-up]');
    if (up) return buy(up.dataset.up!);
    if (t.closest('.ll-cast:not([data-p])')) return startTrip();
    const p = t.closest<HTMLElement>('[data-p]')?.dataset.p;
    if (!p) return;
    play('tap');
    if (p === 'log') seaLog();
    else if (p === 'help') help();
    else if (p === 'back' || p === 'harbor') harbor();
    else if (p === 'report') report();
  });
  on(wrap.querySelector('.ll-hud')!, 'click', (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
    if (b === 'exit') {
      persist();
      onExit();
    } else if (b === 'mute') {
      setMuted(!isMuted());
      unlockAudio();
      hud();
    }
  });
  on(reelBtn, 'pointerdown', (e: PointerEvent) => {
    e.stopPropagation();
    unlockAudio();
    startReel();
  });

  const steerTo = (clientX: number) => {
    const r = canvas.getBoundingClientRect();
    hook.targetX = viewL + (clientX - r.left) / s;
  };
  on(canvas, 'pointerdown', (e: PointerEvent) => {
    unlockAudio();
    if (mode === 'fight') {
      holding = true;
      return;
    }
    pointerSteer = true;
    steerTo(e.clientX);
  });
  on(canvas, 'pointermove', (e: PointerEvent) => {
    if (mode === 'fight') return;
    if (e.pointerType === 'mouse' || e.buttons) {
      pointerSteer = true;
      steerTo(e.clientX);
    }
  });
  on(window, 'pointerup', () => (holding = false));
  on(window, 'pointercancel', () => (holding = false));
  on(window, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (!panel.hidden && mode === 'harbor' && !panel.querySelector('.ll-cast')) harbor();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D'].includes(e.key)) {
      keys.add(e.key.toLowerCase());
      pointerSteer = false;
    }
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
      e.preventDefault();
      unlockAudio();
      if (mode === 'fight') holding = true;
      else if (mode === 'drop') startReel();
      else if (mode === 'harbor' && panel.querySelector('.ll-cast:not([data-p])') && e.key === ' ') startTrip();
    }
  });
  on(window, 'keyup', (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase());
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') holding = false;
  });

  // ---------- update ----------
  function update(dt: number) {
    time += dt;
    shake = Math.max(0, shake - dt * 30);
    const vh = viewH();

    // fish swim, even in the harbor view
    for (const f of fishes) {
      if (f.hooked) continue;
      if (fight && fight.f === f) continue;
      f.cd = Math.max(0, f.cd - dt);
      f.panic = Math.max(0, f.panic - dt * 0.6);
      f.x += f.vx * dt * (1 + f.panic * 1.5);
      const pull = f.sp.hazard || f.sp.giant || f.cd > 0 || (mode !== 'drop' && mode !== 'reel') ? 0 : (modOn('magnet') ? 210 : 0) + 45 * perk('pull');
      if (pull) {
        const dx = hook.x - f.x, dy = hook.y - f.baseY, d = Math.hypot(dx, dy);
        if (d < pull && d > 1) { f.x += (dx / d) * 260 * dt; f.baseY += (dy / d) * 260 * dt; }
      }
      f.y = f.baseY + Math.sin(time * 1.3 + f.t0) * (f.sp.hazard ? 14 : 6);
      if (f.sp.giant) {
        // sea monsters patrol back and forth so they stay mostly on screen
        const edge = f.sp.size * 0.15;
        if (f.x > viewR - edge && f.vx > 0) f.vx = -Math.abs(f.vx);
        if (f.x < viewL + edge && f.vx < 0) f.vx = Math.abs(f.vx);
      } else {
        const pad = f.sp.size;
        if (f.x > viewR + pad) f.x = viewL - pad;
        if (f.x < viewL - pad) f.x = viewR + pad;
      }
      if (f.panic <= 0 && f.sp.speed && Math.abs(f.vx) > f.sp.speed * 1.4) f.vx *= 0.98;
    }

    if (mode === 'drop' || mode === 'reel') {
      hook.stun = Math.max(0, hook.stun - dt);
      if (!pointerSteer) {
        const dir = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
        hook.targetX = hook.x + dir * 80;
      }
      hook.targetX = clamp(hook.targetX, viewL + 16, viewR - 16);
      if (hook.stun <= 0) {
        const dx = hook.targetX - hook.x;
        hook.x += clamp(dx * 10 * dt, -520 * dt, 520 * dt);
      }
      if (advanced()) {
        currentT -= dt;
        if (currentT <= 0) {
          current = current ? 0 : Math.random() < 0.5 ? -1 : 1;
          currentT = current ? rand(2.5, 4) : rand(3, 6);
          if (current) popText(hook.x, hook.y - 40, current > 0 ? '🌊 Current! →' : '← Current! 🌊', '#9fe8ff', 18);
        }
        if (current) {
          hook.x += current * (110 + hook.y / M * 0.12) * dt;
          if (Math.random() < dt * 30) particles.push({ x: hook.x - current * rand(60, 220), y: hook.y + rand(-160, 160), vx: current * 320, vy: 0, life: 0.7, max: 0.7, color: '#fff', size: rand(1.5, 3), kind: 'bubble' });
        }
      }
      hook.x = clamp(hook.x, viewL + 16, viewR - 16);
      const m = hook.y / M;
      if (mode === 'drop') {
        hook.y += (135 + m * 0.6) * (modOn('slow') ? 0.55 : 1) * dt * (hook.stun > 0 ? 0.4 : 1);
        if (hook.y >= maxY) {
          hook.y = maxY;
          shake = 6;
          popText(hook.x, hook.y - 20, maxY >= FLOOR_M * M - 1 ? 'The bottom!' : 'End of the line!', '#bfe8ff', 16);
          startReel();
        }
      } else hook.y -= (420 + m * 0.9) * dt * (hook.stun > 0 ? 0.4 : 1);
      tripBest = Math.max(tripBest, Math.round(hook.y / M));
      if (Math.random() < dt * 14) bubbles(hook.x, hook.y, 1);

      // zone banners
      const z = zoneAt(hook.y / M);
      if (z > lastZone && mode === 'drop') {
        lastZone = z;
        banner(ZONES[z].name.toUpperCase(), `${ZONES[z].fromM} m`);
        play('bubble');
      }

      // collisions
      const cap = val('hooks');
      for (const f of fishes) {
        if (f.hooked || f.cd > 0) continue;
        // hit area: an oval around the body (wide and flat for long creatures)
        const L = f.sp.size;
        const rx = (f.sp.shape === 'jelly' ? L * 0.4 : f.sp.shape === 'eel' || f.sp.shape === 'leviathan' ? L * 0.48 : L * 0.42) + HOOK_R;
        const ry = (f.sp.shape === 'jelly' ? L * 0.45 : f.sp.giant ? L * 0.13 : Math.max(L * 0.24, 8)) + HOOK_R;
        const dy = f.y + (f.sp.shape === 'jelly' ? L * 0.1 : 0) - hook.y;
        if (Math.abs(dy) > ry) continue;
        const dx = f.x - hook.x;
        if ((dx / rx) ** 2 + (dy / ry) ** 2 > 1) continue;
        if (f.sp.hazard) zap(f);
        else if (f.sp.giant) {
          touchGiant(f);
          if ((mode as Mode) === 'fight') break;
        } else if (hooked.length < cap) hookFish(f);
      }

      if (mode === 'reel' && hook.y <= 0) surface();
      const target = hook.y - vh * (mode === 'drop' ? 0.33 : 0.6);
      camY += (target - camY) * Math.min(1, dt * 6);
    } else if (mode === 'fight' && fight) {
      const F = fight;
      const tier = F.f.sp.giant!;
      F.t += dt;
      F.tension += (holding ? 0.8 : -0.62) * dt;
      F.nextYank -= dt;
      if (F.nextYank <= 0) {
        F.nextYank = rand(0.5, 1.4) - tier * 0.05;
        const yank = rand(0.06, 0.12 + tier * 0.025) * (Math.random() < 0.7 ? 1 : -1);
        F.tension += yank;
        if (yank > 0) {
          shake = Math.max(shake, 6 + tier * 2);
          bubbles(hook.x, hook.y, 6);
        }
      }
      F.zoneC = 0.5 + Math.sin(F.t * (0.5 + tier * 0.12)) * (0.05 + tier * 0.025);
      F.tension = clamp(F.tension, 0, 1.05);
      const inZone = Math.abs(F.tension - F.zoneC) < F.zoneW / 2;
      if (modOn('mega')) { F.tension = Math.min(F.tension, 0.95); F.prog += 0.2 * dt; }
      F.prog += (inZone ? 0.14 - tier * 0.008 : -0.075) * dt;
      if (!inZone && Math.random() < dt * 8) play('tension');
      if (inZone && Math.random() < dt * 6) play('reel');
      // the monster bites the hook with its mouth and thrashes
      F.f.x = hook.x - Math.sign(F.f.vx || 1) * F.f.sp.size * 0.4 + Math.sin(F.t * 7) * 6;
      F.f.y = hook.y + Math.sin(F.t * 5) * 4;
      F.f.panic = 1;
      shake = Math.max(shake, 2);
      // HUD
      $('.ll-zone').style.cssText = `left:${(F.zoneC - F.zoneW / 2) * 100}%;width:${F.zoneW * 100}%`;
      const needle = $('.ll-needle');
      needle.style.left = `${clamp(F.tension, 0, 1) * 100}%`;
      needle.classList.toggle('bad', !inZone);
      $<HTMLElement>('.ll-prog i').style.width = `${clamp(F.prog, 0, 1) * 100}%`;
      if (F.tension >= 1) {
        play('snap');
        flash('rgba(255,60,60,.45)');
        shake = 22;
        popText(hook.x, hook.y - 30, 'SNAP! The line broke!', '#ff6a5a', 20);
        endFight(false);
      } else if (F.prog <= 0) {
        play('deny');
        popText(hook.x, hook.y - 30, 'It got away!', '#ffb0a0', 20);
        endFight(false);
      } else if (F.prog >= 1) endFight(true);
      camY += (hook.y - vh * 0.45 - camY) * Math.min(1, dt * 4);
    } else if (mode === 'surface') {
      surfaceTimer += dt;
      let allDone = true;
      for (const fl of flyers) {
        if (fl.delay > 0) {
          fl.delay -= dt;
          allDone = false;
          if (fl.delay <= 0) play('bubble');
          continue;
        }
        if (fl.popped) continue;
        allDone = false;
        fl.vy += 700 * dt;
        fl.x += fl.vx * dt;
        fl.y += fl.vy * dt;
        fl.rot += fl.vr * dt;
        if (fl.vy > 40) {
          fl.popped = true;
          const v = worth(fl);
          save.coins += v;
          save.earned += v;
          play('coin');
          burst(fl.x, fl.y, '#ffe066', fl.sp.giant ? 50 : 14, fl.sp.giant ? 320 : 170, 'coin');
          popText(fl.x, fl.y - 10, `+${fmt(v)}`, '#ffe066', fl.sp.giant ? 30 : 20);
          if (fl.sp.giant) {
            shake = 14;
            flash('rgba(255,230,120,.4)');
          }
          hud();
        }
      }
      camY += (-vh * 0.62 - camY) * Math.min(1, dt * 3);
      if (allDone && surfaceTimer > 1 && panel.hidden) {
        if (caughtLeviathan && !save.won) {
          save.won = true;
          recordResult({ game: 'leviathan-lure', outcome: 'win' });
          winScreen();
        } else if (caughtLeviathan) winScreen();
        else report();
        persist();
      }
    } else {
      // harbor: the boat sits near the top, above the shop panel
      camY += (-Math.min(vh * 0.24, 190) - camY) * Math.min(1, dt * 3);
    }

    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark' || p.kind === 'coin') {
        p.vx *= 0.94;
        p.vy = p.vy * 0.94 + (p.kind === 'coin' ? 240 : 30) * dt;
      }
      if (p.kind === 'bubble') {
        p.vx += Math.sin(time * 6 + p.x) * 20 * dt;
        if (p.y < 0) p.life = 0;
      }
    }
    particles = particles.filter((p) => p.life > 0);
  }

  // ---------- draw ----------
  function draw() {
    const W = canvas.width;
    const H = canvas.height;
    const k = s * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const vh = viewH();
    const topM = camY / M;
    const botM = (camY + vh) / M;

    // water and sky
    if (camY < 0) {
      const skyH = Math.min(H, -camY * k);
      const g = ctx.createLinearGradient(0, 0, 0, skyH);
      g.addColorStop(0, '#5ab0f0');
      g.addColorStop(1, '#ffd9a8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, skyH);
      // sun and clouds
      ctx.fillStyle = 'rgba(255,240,180,.9)';
      ctx.beginPath();
      ctx.arc(W * 0.8, skyH - 140 * k, 34 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 4; i++) {
        const cx = (((i * 260 + time * 8) % (W / k + 300)) - 150) * k;
        const cy = skyH - (200 + (i % 2) * 60) * k;
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.arc(cx + j * 22 * k, cy - (j === 1 ? 10 : 0) * k, (18 + (j === 1 ? 8 : 0)) * k, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const waterTop = Math.max(0, -camY * k);
    if (waterTop < H) {
      const g = ctx.createLinearGradient(0, waterTop, 0, H);
      g.addColorStop(0, waterAt(Math.max(0, topM)));
      g.addColorStop(1, waterAt(Math.max(0, botM)));
      ctx.fillStyle = g;
      ctx.fillRect(0, waterTop, W, H - waterTop);
    }

    ctx.setTransform(k, 0, 0, k, -viewL * k + (Math.random() - 0.5) * shake * dpr, -camY * k + (Math.random() - 0.5) * shake * dpr);

    // sun rays near the surface
    if (topM < 120) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const x = viewL + ((i * 137 + Math.sin(time * 0.3 + i) * 30) % (viewR - viewL + 100));
        const g = ctx.createLinearGradient(0, 0, 0, 900);
        g.addColorStop(0, 'rgba(255,255,220,.12)');
        g.addColorStop(1, 'rgba(255,255,220,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 40, 0);
        ctx.lineTo(x - 80, 900);
        ctx.lineTo(x - 160, 900);
        ctx.fill();
      }
      ctx.restore();
    }

    // marine snow
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    const vw = viewR - viewL;
    for (let i = 0; i < 70; i++) {
      const x = viewL + ((i * 97.3 + Math.sin(time * 0.5 + i) * 10) % vw);
      const span = vh + 40;
      const y = camY - 20 + ((((i * 211.7 - camY * 0.6 + time * 12) % span) + span) % span);
      if (y > 0) ctx.fillRect(x, y, 1.6, 1.6);
    }

    // sea floor
    const floorY = FLOOR_M * M;
    if (camY + vh > floorY - 200) {
      ctx.fillStyle = '#1a0c22';
      ctx.beginPath();
      ctx.moveTo(viewL - 50, floorY + 400);
      for (let x = viewL - 50; x <= viewR + 50; x += 30) ctx.lineTo(x, floorY + 8 + Math.sin(x * 0.05) * 12 + Math.sin(x * 0.13) * 6);
      ctx.lineTo(viewR + 50, floorY + 400);
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        const x = WW / 2 + (i - 1.5) * 150;
        ctx.fillStyle = '#2a1430';
        ctx.beginPath();
        ctx.moveTo(x - 20, floorY + 10);
        ctx.lineTo(x - 8, floorY - 50);
        ctx.lineTo(x + 8, floorY - 50);
        ctx.lineTo(x + 20, floorY + 10);
        ctx.fill();
        if (Math.random() < 0.3) particles.push({ x: x + rand(-5, 5), y: floorY - 52, vx: rand(-8, 8), vy: rand(-60, -30), life: 2, max: 2, color: '#ff8a5a', size: rand(2, 4), kind: 'bubble' });
      }
    }

    // creatures
    const visible = (y: number, size: number) => y > camY - size && y < camY + vh + size;
    for (const f of fishes) {
      if (f.hooked || !visible(f.y, f.sp.size)) continue;
      ctx.save();
      ctx.translate(f.x, f.y);
      if (f.vx < 0 && f.sp.shape !== 'jelly') ctx.scale(-1, 1);
      if (fight && fight.f === f) ctx.rotate(Math.sin(time * 9) * 0.25);
      drawCreature(ctx, f.sp, time + f.t0, f.panic);
      if (f.gold) {
        ctx.strokeStyle = `rgba(255,214,70,${0.65 + 0.3 * Math.sin(time * 5 + f.t0)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(0, 0, f.sp.size * 0.62, f.sp.size * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    // line and hook
    if (mode !== 'harbor') {
      const [rx, ry] = rodTip(save.lv.boat);
      const bx = WW / 2 - 40;
      const lineStartX = bx + rx;
      const lineStartY = ry + boatBob(time);
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(lineStartX, lineStartY);
      if (mode === 'surface') ctx.lineTo(hook.x, -2);
      else {
        ctx.lineTo(hook.x + (lineStartX - hook.x) * 0.02, 0);
        ctx.lineTo(hook.x, hook.y - 8);
      }
      ctx.stroke();
      if (mode !== 'surface') {
        // hooked fish dangle
        hooked.forEach((f, i) => {
          ctx.save();
          const sway = Math.sin(time * 4 + i) * 0.35;
          const off = f.sp.giant ? 10 : 6 + (i % 4) * 3;
          ctx.translate(hook.x + Math.sin(i * 2.1) * (f.sp.giant ? 0 : 8), hook.y + off);
          ctx.rotate(Math.PI / 2 + sway);
          ctx.translate(f.sp.size * (f.sp.giant ? 0.35 : 0.42), 0);
          ctx.scale(-1, 1);
          drawCreature(ctx, f.sp, time * 1.5 + i, 0.6);
          ctx.restore();
        });
        // the hook
        ctx.save();
        ctx.translate(hook.x, hook.y);
        ctx.strokeStyle = hook.stun > 0 ? '#ff8ad8' : '#e8eef8';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(0, 4);
        ctx.arc(-5, 4, 5, 0, Math.PI * 0.95);
        ctx.stroke();
        ctx.fillStyle = '#ff5a5a';
        ctx.beginPath();
        ctx.arc(0, -12, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // darkness: a dark layer with holes for the lamp and glowing creatures
    const midM = (camY + vh / 2) / M;
    const darkness = modOn('sun') ? 0 : clamp((midM - 70) / 330, 0, 0.94);
    if (darkness > 0.02) {
      dctx.setTransform(1, 0, 0, 1, 0, 0);
      dctx.globalCompositeOperation = 'source-over';
      dctx.clearRect(0, 0, W, H);
      dctx.fillStyle = `rgba(0,3,12,${darkness})`;
      dctx.fillRect(0, 0, W, H);
      dctx.globalCompositeOperation = 'destination-out';
      const hole = (x: number, y: number, r: number, a: number) => {
        const sx = toScreenX(x) * dpr;
        const sy = toScreenY(y) * dpr;
        const rr = r * k;
        if (sx < -rr || sx > W + rr || sy < -rr || sy > H + rr) return;
        const g = dctx.createRadialGradient(sx, sy, 0, sx, sy, rr);
        g.addColorStop(0, `rgba(0,0,0,${a})`);
        g.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = g;
        dctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
      };
      if (mode !== 'harbor' && mode !== 'surface') hole(hook.x, hook.y, val('lamp') * (1 + Math.sin(time * 3) * 0.03), 1);
      for (const f of fishes) if (f.sp.glow && !f.hooked && visible(f.y, f.sp.size)) hole(f.x, f.y, f.sp.size * 0.75, 0.75);
      if (camY + vh > floorY - 200) for (let i = 0; i < 4; i++) hole(WW / 2 + (i - 1.5) * 150, floorY - 50, 70, 0.6);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(dark, 0, 0);
      ctx.setTransform(k, 0, 0, k, -viewL * k, -camY * k);
      // glow halos on top
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of fishes) {
        if (!f.sp.glow || f.hooked || !visible(f.y, f.sp.size)) continue;
        const r = f.sp.size * 0.5;
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
        g.addColorStop(0, f.sp.glow + '40');
        g.addColorStop(1, f.sp.glow + '00');
        ctx.fillStyle = g;
        ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }

    ctx.setTransform(k, 0, 0, k, -viewL * k + (Math.random() - 0.5) * shake * dpr, -camY * k + (Math.random() - 0.5) * shake * dpr);

    // waves and boat (above the darkness)
    if (camY < 60) {
      ctx.save();
      ctx.translate(WW / 2 - 40, 0);
      drawBoat(ctx, save.lv.boat, time, mode === 'fight' ? 1 : mode === 'reel' ? 0.4 : 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.moveTo(viewL - 20, 6);
      for (let x = viewL - 20; x <= viewR + 20; x += 10) ctx.lineTo(x, Math.sin(x * 0.04 + time * 2) * 3);
      ctx.lineTo(viewR + 20, 6);
      ctx.fill();
    }

    drawFriends();

    // flying catch at the surface
    for (const fl of flyers) {
      if (fl.delay > 0 || fl.popped) continue;
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.rotate(fl.rot);
      const sc = fl.sp.giant ? Math.min(1, 160 / fl.sp.size) : 1;
      ctx.scale(sc, sc);
      drawCreature(ctx, fl.sp, time * 3, 1);
      ctx.restore();
    }

    // particles
    for (const p of particles) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'text') {
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.font = `900 ${p.size}px ui-rounded, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText(p.text!, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text!, p.x, p.y);
      } else if (p.kind === 'bubble') {
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'coin') {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffd23a';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * Math.abs(Math.sin(time * 10 + p.x)) + 1, p.size, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;

    // HUD text
    if (mode !== 'harbor') {
      const m = Math.max(0, Math.round(hook.y / M));
      depthEl.innerHTML = `<b>${m} m</b> <span>${ZONES[zoneAt(m)].name}</span>`;
      $('.ll-meter-hook').style.top = `${(hook.y / (FLOOR_M * M)) * 100}%`;
      $('.ll-meter-max').style.top = `${(maxY / (FLOOR_M * M)) * 100}%`;
    } else depthEl.innerHTML = '';
  }

  let last = performance.now();
  let raf = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  harbor();

  return () => {
    cancelAnimationFrame(raf);
    persist();
    friends.close();
    for (const c of cleanups) c();
    wrap.remove();
  };
}

const mod: GameModule = { mount };
export default mod;

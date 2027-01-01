// Satchel of Spells: a card adventure (original code, heroes, cards, monsters and art, all drawn in code).
// Pick a hero, climb three lands one stop at a time (fights, shops, camps, mysteries, treasure), build your deck of
// cards and charms, and beat the boss of each land. Every run earns hero XP that unlocks new cards, charms and heroes,
// and every win opens a spicier difficulty.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { ACTS, CARD, CARDS, CHARM, CHARMS, EVENTS, HEROES, MONS, UNLOCK_TEXT, xpForLevel } from './data';
import type { CardDef, EventDef, Fx, HeroId, Intent, Look, MonDef } from './data';

const GAME_ID = 'satchel-of-spells';
const SAVE_KEY = 'satchel-of-spells-v1';
const INK = '#1c1420';
const FLOORS = 10; // the 11th stop of each land is its boss

type NodeKind = 'fight' | 'elite' | 'shop' | 'camp' | 'mystery' | 'treasure' | 'boss';
const NODE: Record<NodeKind, { e: string; name: string; tip: string }> = {
  fight: { e: '⚔️', name: 'Fight', tip: 'Monsters! Win a new card and gold.' },
  elite: { e: '💀', name: 'Elite', tip: 'A tough monster. Win a charm!' },
  shop: { e: '🛒', name: 'Shop', tip: 'Buy cards and charms, or remove a card.' },
  camp: { e: '🔥', name: 'Camp', tip: 'Rest to heal, or upgrade a card.' },
  mystery: { e: '❓', name: 'Mystery', tip: 'Something strange happens...' },
  treasure: { e: '🎁', name: 'Treasure', tip: 'A chest with a charm!' },
  boss: { e: '👑', name: 'Boss', tip: 'The boss of this land!' },
};

interface DeckCard { id: string; up: boolean; uid: number }
interface RunSave {
  hero: HeroId; hp: number; maxHp: number; gold: number; deck: DeckCard[]; charms: string[]; act: number; floor: number; spice: number;
  choices: NodeKind[]; elites: number; bosses: number; fights: number; nextUid: number;
}
interface Save { xp: number; hero: HeroId; spice: Partial<Record<HeroId, number>>; wins: number; runs: number; run: RunSave | null; muted: boolean; bestFloor: number }
function loadSave(): Save {
  const f: Save = { xp: 0, hero: 'knight', spice: {}, wins: 0, runs: 0, run: null, muted: false, bestFloor: 0 };
  try { return { ...f, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { return f; }
}
function levelOf(xp: number) { let l = 1, need = xpForLevel(1); while (xp >= need && l < 20) { xp -= need; l++; need = xpForLevel(l); } return { lvl: l, into: xp, need }; }

function makeSfx(save: Save) {
  let ac: AudioContext | null = null;
  const tone = (f: number, d: number, type: OscillatorType = 'sine', v = 0.08, slide = 0, delay = 0) => {
    if (save.muted) return;
    try {
      ac ??= new AudioContext();
      if (ac.state === 'suspended') void ac.resume();
      const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
    } catch { /* no audio */ }
  };
  return {
    card: () => tone(700, 0.06, 'triangle', 0.06, 200),
    hit: () => { tone(180, 0.12, 'square', 0.07, -100); tone(90, 0.15, 'triangle', 0.08, -40); },
    block: () => tone(400, 0.12, 'triangle', 0.08, -150),
    hurt: () => tone(140, 0.25, 'sawtooth', 0.09, -70),
    poison: () => tone(300, 0.2, 'sine', 0.06, -200),
    buff: () => [500, 700].forEach((f, i) => tone(f, 0.12, 'triangle', 0.07, 0, i * 0.06)),
    coin: () => tone(1300, 0.08, 'square', 0.04, 400),
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, 0, i * 0.1)),
    lose: () => [400, 330, 260, 200].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, 0, i * 0.15)),
    close() { void ac?.close(); },
  };
}

// ---------------------------------------------------------------- drawing
function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, lw = 3) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
}
function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angry = false) {
  ell(ctx, x, y, r, r, '#fff', 2);
  ell(ctx, x - r * 0.15, y + r * 0.1, r * 0.55, r * 0.55, INK, 0);
  ell(ctx, x - r * 0.35, y - r * 0.15, r * 0.18, r * 0.18, '#fff', 0);
  if (angry) { ctx.beginPath(); ctx.moveTo(x - r * 1.2, y - r * 1.4); ctx.lineTo(x + r * 1.1, y - r * 0.8); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
}
function drawHero(ctx: CanvasRenderingContext2D, id: HeroId, x: number, y: number, s: number, t: number) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 2.5) * 2); ctx.scale(s, s);
  ell(ctx, 0, 62, 40, 9, 'rgba(0,0,0,.25)', 0);
  if (id === 'knight') {
    // ears poking out of the helmet
    for (const sd of [-1, 1]) { ctx.save(); ctx.translate(sd * 12, -58); ctx.rotate(sd * (0.15 + Math.sin(t * 3) * 0.05)); ell(ctx, 0, -20, 9, 26, '#f4f0f8'); ell(ctx, 0, -18, 4, 18, '#ffb0c8', 0); ctx.restore(); }
    ell(ctx, 0, 30, 30, 32, '#b8c0d0'); // armor body
    ctx.fillStyle = '#d83a3a'; ctx.fillRect(-6, 4, 12, 50);
    ell(ctx, 0, -28, 30, 28, '#f4f0f8');
    ctx.beginPath(); ctx.arc(0, -34, 32, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(28, -30); ctx.lineTo(-28, -30); ctx.closePath(); ctx.fillStyle = '#9aa4b8'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    eye(ctx, 10, -24, 6); eye(ctx, -8, -24, 6);
    ell(ctx, 2, -12, 4, 3, '#ff8aa8', 0);
    ctx.beginPath(); ctx.moveTo(-4, -6); ctx.quadraticCurveTo(2, -1, 8, -6); ctx.lineWidth = 2; ctx.stroke();
    // sword and shield
    ctx.save(); ctx.translate(38, 20); ctx.rotate(-0.5 + Math.sin(t * 2) * 0.05);
    ctx.fillStyle = '#e8eef8'; ctx.fillRect(-4, -60, 8, 58); ctx.strokeRect(-4, -60, 8, 58);
    ctx.fillStyle = '#c8a040'; ctx.fillRect(-12, -4, 24, 6); ctx.strokeRect(-12, -4, 24, 6); ctx.fillRect(-3, 2, 6, 14);
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(-50, 0); ctx.lineTo(-22, 0); ctx.lineTo(-22, 26); ctx.quadraticCurveTo(-36, 46, -50, 26); ctx.closePath(); ctx.fillStyle = '#3a6ad8'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd84a'; ctx.font = 'bold 18px serif'; ctx.textAlign = 'center'; ctx.fillText('🥕', -36, 24);
  } else if (id === 'witch') {
    ell(ctx, 0, 28, 38, 32, '#5a3a8a');
    ell(ctx, 0, -14, 40, 28, '#6ac86a');
    ell(ctx, -18, -38, 13, 13, '#6ac86a'); ell(ctx, 18, -38, 13, 13, '#6ac86a');
    eye(ctx, -18, -38, 8); eye(ctx, 18, -38, 8);
    ctx.beginPath(); ctx.arc(0, -10, 22, 0.2, Math.PI - 0.2); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ell(ctx, -26, -6, 6, 4, 'rgba(255,120,150,.5)', 0); ell(ctx, 26, -6, 6, 4, 'rgba(255,120,150,.5)', 0);
    ctx.beginPath(); ctx.moveTo(-46, -46); ctx.lineTo(46, -46); ctx.lineTo(12, -60); ctx.lineTo(4, -108); ctx.lineTo(-14, -60); ctx.closePath(); ctx.fillStyle = '#3a2a6a'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd84a'; ctx.fillRect(-14, -58, 26, 6);
    // staff with a glowing orb
    ctx.fillStyle = '#8a5a3a'; ctx.fillRect(40, -40, 6, 100); ctx.strokeRect(40, -40, 6, 100);
    ctx.save(); ctx.shadowColor = '#9aff6a'; ctx.shadowBlur = 16 + Math.sin(t * 4) * 6; ell(ctx, 43, -48, 11, 11, '#b8ff8a'); ctx.restore();
  } else {
    ctx.save(); ctx.rotate(Math.sin(t * 3) * 0.06);
    ctx.beginPath(); ctx.moveTo(-20, 50); ctx.bezierCurveTo(-90, 40, -80, -60, -30, -50); ctx.bezierCurveTo(-60, -30, -50, 20, -10, 30); ctx.closePath(); ctx.fillStyle = '#d8945a'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
    ell(ctx, 0, 28, 28, 30, '#c87a3a');
    ell(ctx, 0, 34, 16, 20, '#f8e0c0', 0);
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 10, -46); ctx.lineTo(sd * 22, -70); ctx.lineTo(sd * 28, -40); ctx.closePath(); ctx.fillStyle = '#c87a3a'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke(); }
    ell(ctx, 0, -24, 30, 26, '#c87a3a');
    ctx.fillStyle = '#2a2a3a'; ctx.fillRect(-30, -34, 60, 14); // mask
    eye(ctx, -12, -27, 6); eye(ctx, 12, -27, 6);
    ell(ctx, 0, -10, 12, 8, '#f8e0c0', 0); ell(ctx, 0, -14, 4, 3, INK, 0);
    ctx.fillStyle = '#d83a3a'; ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(28, 0); ctx.lineTo(10, 14); ctx.lineTo(-10, 14); ctx.closePath(); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    ell(ctx, 34, 20, 9, 11, '#8a5a2a'); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(29, 9, 10, 5);
  }
  ctx.restore();
}
function drawMon(ctx: CanvasRenderingContext2D, L: Look, x: number, y: number, t: number, flash: boolean, ph: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(L.size, L.size);
  const c = flash ? '#ffffff' : L.color;
  const bob = Math.sin(t * 2.5 + ph) * 3;
  ell(ctx, 0, 52, 42, 8, 'rgba(0,0,0,.25)', 0);
  ctx.translate(0, bob);
  let ey = -6, eg = 14, er = 8;
  switch (L.shape) {
    case 'blob': {
      const w = Math.sin(t * 4 + ph) * 3;
      ctx.beginPath(); ctx.moveTo(-44 - w, 48); ctx.quadraticCurveTo(-48, -40 + w, 0, -40 + w); ctx.quadraticCurveTo(48, -40 + w, 44 + w, 48); ctx.closePath();
      ctx.fillStyle = c; ctx.globalAlpha = L.color === '#6ae8ff' ? 0.85 : 1; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      ell(ctx, -16, -20, 8, 5, 'rgba(255,255,255,.5)', 0);
      ey = 4; break;
    }
    case 'round': ell(ctx, 0, 14, 42, 38, c); ell(ctx, 0, 26, 24, 20, 'rgba(255,255,255,.25)', 0); ey = 0; break;
    case 'tall': ctx.beginPath(); ctx.roundRect(-30, -50, 60, 100, 26); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); ey = -22; break;
    case 'wide': ctx.beginPath(); ctx.roundRect(-56, -26, 112, 76, 30); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); ey = -2; eg = 18; break;
    case 'flyer': {
      const f = Math.sin(t * 10 + ph) * 14;
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 14, -4); ctx.lineTo(sd * 66, -30 + f); ctx.lineTo(sd * 54, 6 + f / 2); ctx.lineTo(sd * 36, 0); ctx.lineTo(sd * 24, 16); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
      ell(ctx, 0, 0, 28, 26, c); ey = -4; er = 7; break;
    }
    case 'worm': {
      for (let i = 4; i >= 0; i--) ell(ctx, -60 + i * 20 + Math.sin(t * 3 + i) * 4, 34 - i * 14, 26 - i * 0, 22, i % 2 ? c : shade(c));
      ctx.translate(26, -40); ey = 0; eg = 12; break;
    }
  }
  // eyes
  if (L.eyes === 1) eye(ctx, 0, ey, er * 1.4, true);
  else if (L.eyes === 2) { eye(ctx, -eg, ey, er, true); eye(ctx, eg, ey, er, true); }
  else { eye(ctx, -eg - 4, ey, er * 0.8, true); eye(ctx, 0, ey - 8, er * 0.8, true); eye(ctx, eg + 4, ey, er * 0.8, true); }
  // mouth with little teeth
  ctx.beginPath(); ctx.moveTo(-12, ey + 18); ctx.quadraticCurveTo(0, ey + 26, 12, ey + 18); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-8, ey + 20); ctx.lineTo(-5, ey + 26); ctx.lineTo(-2, ey + 21.5); ctx.moveTo(2, ey + 21.5); ctx.lineTo(5, ey + 26); ctx.lineTo(8, ey + 20); ctx.fill();
  // extras
  ctx.lineWidth = 3; ctx.strokeStyle = INK;
  const top = L.shape === 'tall' ? -50 : L.shape === 'wide' ? -26 : L.shape === 'blob' ? -36 : -24;
  switch (L.extra) {
    case 'horns': for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 18, top + 6); ctx.quadraticCurveTo(sd * 34, top - 14, sd * 26, top - 26); ctx.quadraticCurveTo(sd * 22, top - 8, sd * 8, top + 4); ctx.closePath(); ctx.fillStyle = '#f0e8d0'; ctx.fill(); ctx.stroke(); } break;
    case 'cap': ctx.beginPath(); ctx.ellipse(0, top + 4, 52, 32, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#d83a3a'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; for (const [a, b, r] of [[-26, -12, 7], [4, -24, 8], [28, -10, 6]]) ell(ctx, a, top + b, r, r, '#fff', 0); break;
    case 'leaves': for (let i = -3; i <= 3; i++) ell(ctx, i * 14, top - 10 - Math.abs(i) * -3, 14, 18, i % 2 ? '#3a9a3a' : '#5ab84a'); break;
    case 'crown': ctx.beginPath(); ctx.moveTo(-22, top + 4); ctx.lineTo(-22, top - 22); ctx.lineTo(-11, top - 10); ctx.lineTo(0, top - 28); ctx.lineTo(11, top - 10); ctx.lineTo(22, top - 22); ctx.lineTo(22, top + 4); ctx.closePath(); ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.stroke(); ell(ctx, 0, top - 6, 4, 4, '#ff4a6a', 0); break;
    case 'crystals': for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 20 - 9, top + 4); ctx.lineTo(i * 20, top - 30 + Math.abs(i) * 8); ctx.lineTo(i * 20 + 9, top + 4); ctx.closePath(); ctx.fillStyle = '#c8b0ff'; ctx.fill(); ctx.stroke(); } break;
    case 'hat': ctx.beginPath(); ctx.moveTo(-40, top + 6); ctx.lineTo(40, top + 6); ctx.lineTo(8, top - 10); ctx.lineTo(0, top - 56); ctx.lineTo(-12, top - 10); ctx.closePath(); ctx.fillStyle = '#4a2a8a'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd84a'; ctx.font = '16px serif'; ctx.textAlign = 'center'; ctx.fillText('⭐', -2, top - 14); break;
    case 'helmet': ctx.beginPath(); ctx.arc(0, top + 18, 34, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#4a4a5a'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#d83a3a'; ctx.beginPath(); ctx.moveTo(0, top - 16); ctx.quadraticCurveTo(30, top - 30, 40, top - 4); ctx.lineTo(0, top - 4); ctx.fill(); ctx.stroke(); break;
    case 'claws': for (const sd of [-1, 1]) { ctx.save(); ctx.translate(sd * 58, 10); ctx.rotate(sd * Math.sin(t * 3 + ph) * 0.2); ell(ctx, 0, 0, 16, 14, L.color === '#7a6a5a' ? '#d8c8b8' : shade(L.color)); ctx.beginPath(); ctx.moveTo(sd * 4, -4); ctx.lineTo(sd * 20, -12); ctx.stroke(); ctx.restore(); } break;
    case 'lantern': ctx.save(); ctx.translate(44, 4); ctx.strokeRect(-1, -30, 2, 18); ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.roundRect(-10, -12, 20, 26, 4); ctx.fillStyle = '#ffe86a'; ctx.fill(); ctx.stroke(); ctx.restore(); break;
  }
  ctx.restore();
}
function shade(hex: string) { const n = parseInt(hex.slice(1), 16); const f = (v: number) => Math.max(0, Math.round(v * 0.75)); return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`; }

// ---------------------------------------------------------------- combat types
interface Mon { def: MonDef; hp: number; max: number; block: number; str: number; weak: number; dizzy: number; poison: number; move: number; intent: Intent; flash: number; lunge: number; ph: number; dead: boolean; trait?: Trait; rect: [number, number, number, number] }
interface Fight {
  swapped?: boolean;
  mons: Mon[]; block: number; str: number; weak: number; dizzy: number; poison: number; thorns: number; energy: number;
  draw: DeckCard[]; discard: DeckCard[]; exhaust: DeckCard[]; hand: DeckCard[]; turn: number; played: number; firstAtk: boolean;
  endBlock: number; startPoison: number; extraDraw: number; keepBlock: boolean; atkPoison: number; busy: boolean; kind: NodeKind; heroFlash: number; heroLunge: number;
}
interface Floater { x: number; y: number; s: string; c: string; life: number }

/** Advanced mode's power cards: after every 2 fights, and after every elite and boss. */
const POWERS: Card[] = [
  { id: 'str', icon: '💪', name: 'Strong arms', note: 'Start every fight with 1 more Strength.' },
  { id: 'wall', icon: '🛡️', name: 'Big shield', note: 'Start every fight with 6 Block.' },
  { id: 'zap', icon: '⚡', name: 'Head start', note: 'One more energy on your first turn.', max: 3 },
  { id: 'crit', icon: '🎯', name: 'Lucky hits', note: 'More of your hits do double damage.' },
  { id: 'munch', icon: '🍪', name: 'Victory snack', note: 'Heal 3 for every monster you beat.' },
  { id: 'combo', icon: '☄️', name: 'Bigger comet', note: 'Your comet hits for 5 more.' },
  { id: 'gold', icon: '🪙', name: 'Deep pockets', note: 'Get 20% more gold from fights.' },
];
/** Advanced mode: some monsters are special. */
type Trait = 'fire' | 'rock' | 'ghost' | 'gold';
const TRAITS: Record<Trait, { e: string; name: string; tip: string; glow: string }> = {
  fire: { e: '🔥', name: 'Fiery', tip: 'It gets 1 stronger every turn.', glow: '255,110,40' },
  rock: { e: '🪨', name: 'Rocky', tip: 'It gets 6 Block every turn.', glow: '170,170,190' },
  ghost: { e: '👻', name: 'Ghostly', tip: 'One in three hits goes right through it.', glow: '190,150,255' },
  gold: { e: '✨', name: 'Golden', tip: 'Beat it for lots of gold!', glow: '255,214,70' },
};

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Satchel of Spells';
    resetPerks();
    const save = loadSave();
    const sfx = makeSfx(save);
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };
    let alive = true;
    const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

    root.innerHTML = `<div class="ss">
      <div class="ss-top" data-top></div>
      <div class="ss-main"><canvas class="ss-field"></canvas>
        <div class="ss-energy" data-energy hidden></div><div class="ss-piles" data-piles hidden></div>
        <button class="ss-endturn" data-a="end" hidden>End turn ▶</button>
        <button class="ss-newhand" data-a="newhand" hidden>↻ New hand</button>
        <div class="ss-hand" data-hand></div>
      </div>
      <div class="ss-ov" data-ov><div class="ss-panel" data-panel></div></div>
      <div class="ss-toast" data-toast hidden></div>
    </div>`;
    const wrap = root.firstElementChild as HTMLElement;
    const main = wrap.querySelector<HTMLElement>('.ss-main')!;
    const cv = wrap.querySelector('canvas')!;
    const ctx = cv.getContext('2d')!;
    const topEl = wrap.querySelector<HTMLElement>('[data-top]')!;
    const handEl = wrap.querySelector<HTMLElement>('[data-hand]')!;
    const energyEl = wrap.querySelector<HTMLElement>('[data-energy]')!;
    const pilesEl = wrap.querySelector<HTMLElement>('[data-piles]')!;
    const newHandBtn = wrap.querySelector<HTMLElement>('[data-a="newhand"]')!;
    const endBtn = wrap.querySelector<HTMLElement>('[data-a="end"]')!;
    const ov = wrap.querySelector<HTMLElement>('[data-ov]')!;
    const panel = wrap.querySelector<HTMLElement>('[data-panel]')!;
    const toastEl = wrap.querySelector<HTMLElement>('[data-toast]')!;
    let toastT = 0;
    const toast = (s: string) => { toastEl.innerHTML = s; toastEl.hidden = false; toastEl.style.opacity = '1'; toastT = 2.4; };

    let W = 0, H = 0, dpr = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = main.clientWidth; H = main.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); renderHand(); };
    const ro = new ResizeObserver(resize);

    let run: RunSave | null = save.run;
    let fight: Fight | null = null;
    let sel = -1;
    let floaters: Floater[] = [];
    let screen: 'title' | 'map' | 'fight' | 'other' = 'title';
    const has = (id: string) => !!run?.charms.includes(id);
    const lvl = () => levelOf(save.xp).lvl;
    const cardOpen = (c: CardDef) => (c.lvl ?? 1) <= lvl();
    const charmOpen = (id: string) => (CHARM[id].lvl ?? 1) <= lvl();

    // ---------- card text
    const fxOf = (dc: DeckCard): Fx => (dc.up ? CARD[dc.id].up : CARD[dc.id].fx);
    const costOf = (dc: DeckCard) => fxOf(dc).cost ?? CARD[dc.id].cost;
    function cardText(dc: DeckCard) {
      const f = fxOf(dc), parts: string[] = [];
      const all = f.aoe ? ' to ALL' : '';
      if (f.special === 'blockDmg') parts.push('Deal damage equal to your Block.');
      if (f.special === 'poisonDmg') parts.push(`Deal ${dc.up ? 3 : 2}× the enemy's Poison as damage.`);
      if (f.special === 'doublePoison') parts.push('Double an enemy\'s Poison.');
      if (f.dmg) parts.push(`Deal ${f.dmg}${f.hits ? `×${f.hits}` : ''} damage${all}.`);
      if (f.special === 'execute') parts.push('Double if the enemy is under half health.');
      if (f.special === 'sneak') parts.push('Double if it\'s your first card this turn.');
      if (f.special === 'combo') parts.push('+3 for each card played this turn.');
      if (f.block) parts.push(`Gain ${f.block} Block.`);
      if (f.poison) parts.push(`Apply ${f.poison} Poison${all}.`);
      if (f.weak) parts.push(`Apply ${f.weak} Weak${all}.`);
      if (f.dizzy) parts.push(`Apply ${f.dizzy} Dizzy${all}.`);
      if (f.str) parts.push(`Gain ${f.str} Strength.`);
      if (f.thorns) parts.push(`Gain ${f.thorns} Thorns.`);
      if (f.heal) parts.push(`Heal ${f.heal}.`);
      if (f.selfDmg) parts.push(`Lose ${f.selfDmg} health.`);
      if (f.energy) parts.push(`Gain ${f.energy} energy.`);
      if (f.draw) parts.push(`Draw ${f.draw} card${f.draw > 1 ? 's' : ''}.`);
      if (f.endBlock) parts.push(`At the end of each turn, gain ${f.endBlock} Block.`);
      if (f.startPoison) parts.push(`Each turn, apply ${f.startPoison} Poison to ALL enemies.`);
      if (f.extraDraw) parts.push('Draw 1 more card each turn.');
      if (f.keepBlock) parts.push('Block stays between turns.');
      if (f.atkPoison) parts.push(`Your attacks also apply ${f.atkPoison} Poison.`);
      if (f.exhaust) parts.push('<i>Used up.</i>');
      return parts.join(' ');
    }
    function cardHtml(dc: DeckCard, attrs = '', extra = '') {
      const d = CARD[dc.id];
      return `<button class="ss-card ${d.type} r${d.rarity} ${dc.up ? 'up' : ''} ${extra}" ${attrs}><span class="cost">${costOf(dc)}</span><span class="nm">${d.name}${dc.up ? '+' : ''}</span><span class="art">${d.art}</span><span class="ty">${d.type}</span><span class="tx">${cardText(dc)}</span></button>`;
    }

    // ---------- top bar
    function renderTop() {
      if (!run) { topEl.innerHTML = `<span>🎒 Satchel of Spells</span><span class="sp"></span><button data-a="mute">${save.muted ? '🔇' : '🔊'}</button>`; return; }
      const h = HEROES.find((x) => x.id === run!.hero)!;
      topEl.innerHTML = `<span>❤️ ${run.hp}/${run.maxHp}</span><span>🪙 ${run.gold}</span><span>${ACTS[run.act].name} · ${run.floor >= FLOORS ? 'Boss' : `Stop ${run.floor + 1}`}</span>${run.spice ? `<span>🌶️${run.spice}</span>` : ''}
        <span class="ss-charms">${run.charms.map((c) => `<span title="${CHARM[c].name}: ${CHARM[c].desc}">${CHARM[c].e}</span>`).join('')}</span><span class="sp"></span>
        <button data-a="deck">🎴 ${run.deck.length}</button><button data-a="mute">${save.muted ? '🔇' : '🔊'}</button>`;
      void h;
    }

    // ---------- title
    function title() {
      screen = 'title'; fight = null; renderHand(); renderTop();
      const L = levelOf(save.xp);
      const heroes = HEROES.map((h) => {
        const open = lvl() >= h.needLvl;
        return `<button class="ss-hero ${save.hero === h.id ? 'on' : ''} ${open ? '' : 'lock'}" data-hero="${h.id}"><canvas width="240" height="240" data-hc="${h.id}"></canvas><b>${h.name}</b><small>${h.title} · ❤️ ${h.hp}</small><small>${open ? `Best: ${save.spice[h.id] !== undefined ? `won on 🌶️${save.spice[h.id]}` : 'no wins yet'}` : `🔒 Hero level ${h.needLvl}`}</small></button>`;
      }).join('');
      const maxSpice = Math.min(10, (save.spice[save.hero] ?? -1) + 1);
      const spice = Math.min(maxSpice, (save as unknown as { pickSpice?: number }).pickSpice ?? maxSpice);
      showOv(`<h1>🎒 Satchel of Spells</h1><p>Hero level <b>${L.lvl}</b> <small>(${L.into}/${L.need} XP)</small> · Wins ${save.wins} · Runs ${save.runs}</p>
        <div class="ss-row">${heroes}</div>
        ${maxSpice > 0 ? `<p>🌶️ Spice level: ${Array.from({ length: maxSpice + 1 }, (_, i) => `<button class="ss-big ${i === spice ? '' : 'alt'}" style="padding:6px 12px;font-size:15px" data-spice="${i}">${i}</button>`).join('')}<br><small>Each spice level makes monsters tougher and gives more XP. Win to unlock the next one.</small></p>` : ''}
        ${run ? `<button class="ss-big" data-a="continue">▶ Continue your adventure</button><button class="ss-big alt" data-a="new">✨ New adventure</button>` : `<button class="ss-big" data-a="new">▶ Start adventure</button>`}
        <button class="ss-big alt" data-a="unlocks">🔓 Unlocks</button>`);
    }
    function unlocks() {
      const l = lvl();
      showOv(`<h2>🔓 Unlocks</h2><p>Every adventure gives hero XP, even if you lose. Level up to unlock more!</p><div class="ss-unlocks">${Object.entries(UNLOCK_TEXT).map(([k, v]) => `<div class="${l >= +k ? 'got' : ''}">${l >= +k ? '✅' : '🔒'} <b>Level ${k}:</b> ${v}</div>`).join('')}</div><button class="ss-big" data-a="title">Back</button>`);
    }
    function newRun() {
      const h = HEROES.find((x) => x.id === save.hero)!;
      const maxSpice = Math.min(10, (save.spice[save.hero] ?? -1) + 1);
      const spice = Math.min(maxSpice, (save as unknown as { pickSpice?: number }).pickSpice ?? maxSpice);
      let uid = 1;
      const bonus = takeBoost('cash') ? 100 : 0, health = h.hp - spice * 2 + (takeBoost('life') ? 15 : 0);
      run = { hero: h.id, hp: health, maxHp: health, gold: 99 + bonus, deck: h.deck.map((id) => ({ id, up: false, uid: uid++ })), charms: [], act: 0, floor: 0, spice, choices: [], elites: 0, bosses: 0, fights: 0, nextUid: uid };
      run.choices = makeChoices();
      resetPerks();
      save.run = run; save.runs++; persist();
      recordStat(GAME_ID, 'Adventures');
      mapScreen();
    }
    function makeChoices(): NodeKind[] {
      const r = run!;
      if (r.floor >= FLOORS) return ['boss'];
      if (r.floor === 0) return ['fight', 'fight'];
      if (r.floor === 5) return ['treasure'];
      if (r.floor === FLOORS - 1) return ['camp', 'shop'];
      const pool: NodeKind[] = ['fight', 'fight', 'fight', 'fight', 'mystery', 'mystery', 'shop', 'camp', 'elite', 'elite'];
      if (r.floor < 3) pool.splice(pool.indexOf('elite'), 2);
      const out: NodeKind[] = [];
      while (out.length < 3) { const k = pool[(Math.random() * pool.length) | 0]; if (!out.includes(k) || k === 'fight' && out.filter((x) => x === 'fight').length < 2) out.push(k); }
      return out;
    }

    // ---------- map
    function mapScreen() {
      screen = 'map'; fight = null; sel = -1; renderHand(); renderTop();
      const r = run!;
      if (!r.choices.length) r.choices = makeChoices();
      save.run = r; persist();
      const dots = Array.from({ length: FLOORS + 1 }, (_, i) => `<i class="${i < r.floor ? 'd' : ''} ${i === FLOORS ? 'b' : ''}"></i>`).join('');
      showOv(`<h2>🗺️ ${ACTS[r.act].name}</h2><p>Land ${r.act + 1} of 3</p><div class="ss-dots">${dots}</div><p>Where to next?</p>
        <div class="ss-row">${r.choices.map((k, i) => `<button class="ss-node" data-node="${i}"><span class="e">${NODE[k].e}</span><b>${k === 'boss' ? MONS[ACTS[r.act].boss].name : NODE[k].name}</b><small>${NODE[k].tip}</small></button>`).join('')}</div>
        <button class="ss-big alt" data-a="deck">🎴 Look at your deck</button>`);
    }
    function goNode(k: NodeKind) {
      const r = run!;
      if (k === 'fight' || k === 'elite' || k === 'boss') startFight(k);
      else if (k === 'shop') shopScreen();
      else if (k === 'camp') campScreen();
      else if (k === 'mystery') eventScreen(EVENTS[(Math.random() * EVENTS.length) | 0]);
      else if (k === 'treasure') {
        const c = randomCharm();
        if (c) addCharm(c);
        const gold = 30 + ((Math.random() * 20) | 0); r.gold += gold;
        showOv(`<h2>🎁 Treasure!</h2>${c ? `<p style="font-size:44px;margin:0">${CHARM[c].e}</p><p><b>${CHARM[c].name}</b>: ${CHARM[c].desc}</p>` : ''}<p>+🪙 ${gold}</p><button class="ss-big" data-a="next">Onward!</button>`);
        sfx.win();
      }
    }
    function nextFloor() {
      const r = run!;
      r.floor++; r.choices = makeChoices();
      save.bestFloor = Math.max(save.bestFloor, r.act * (FLOORS + 1) + r.floor);
      mapScreen();
    }
    function randomCharm() {
      const pool = CHARMS.filter((c) => charmOpen(c.id) && !run!.charms.includes(c.id));
      return pool.length ? pool[(Math.random() * pool.length) | 0].id : null;
    }
    function addCharm(id: string) {
      run!.charms.push(id);
      if (id === 'heart') { run!.maxHp += 12; run!.hp += 12; }
      renderTop();
    }
    function cardPool(rare = false) {
      const h = run!.hero;
      return CARDS.filter((c) => (c.hero === h || c.hero === 'any') && cardOpen(c) && c.id !== 'strike' && c.id !== 'defend' && (!rare || c.rarity >= 2));
    }
    function pickCards(n: number, eliteBoost = 0) {
      const pool = cardPool(), out: CardDef[] = [];
      while (out.length < n && out.length < pool.length) {
        const roll = Math.random() + eliteBoost;
        const want = roll > 0.92 ? 3 : roll > 0.62 ? 2 : 1;
        const sub = pool.filter((c) => c.rarity === want && !out.includes(c));
        const from = sub.length ? sub : pool.filter((c) => !out.includes(c));
        out.push(from[(Math.random() * from.length) | 0]);
      }
      return out;
    }
    const addCard = (id: string, up = false) => { run!.deck.push({ id, up, uid: run!.nextUid++ }); };

    // ---------- shop, camp, events
    let shopStock: { cards: { id: string; price: number; sold: boolean }[]; charms: { id: string; price: number; sold: boolean }[]; removed: boolean } | null = null;
    function shopScreen(fresh = true) {
      screen = 'other';
      if (fresh || !shopStock) {
        const price = (c: CardDef) => [0, 45, 72, 115][c.rarity] + ((Math.random() * 12) | 0);
        const charms: { id: string; price: number; sold: boolean }[] = [];
        for (let i = 0; i < 2; i++) { const c = randomCharm(); if (c && !charms.some((x) => x.id === c)) charms.push({ id: c, price: 140 + ((Math.random() * 30) | 0), sold: false }); }
        shopStock = { cards: pickCards(5).map((c) => ({ id: c.id, price: price(c), sold: false })), charms, removed: false };
      }
      const s = shopStock, r = run!;
      showOv(`<h2>🛒 The Wandering Shop</h2><p>A friendly raccoon waves at you. You have 🪙 <b>${r.gold}</b></p>
        <div class="ss-row">${s.cards.map((c, i) => c.sold ? '' : `<div class="ss-shopitem">${cardHtml({ id: c.id, up: false, uid: 0 }, `data-buycard="${i}"`)}<span class="ss-price">🪙 ${c.price}</span></div>`).join('')}</div>
        <div class="ss-row">${s.charms.map((c, i) => c.sold ? '' : `<button class="ss-charm" data-buycharm="${i}"><span class="e">${CHARM[c.id].e}</span><span><b>${CHARM[c.id].name}</b> <span class="ss-price">🪙 ${c.price}</span><small>${CHARM[c.id].desc}</small></span></button>`).join('')}
        ${s.removed ? '' : `<button class="ss-charm" data-a="remove"><span class="e">🗑️</span><span><b>Remove a card</b> <span class="ss-price">🪙 60</span><small>Fewer weak cards = your best cards come up more.</small></span></button>`}</div>
        <button class="ss-big" data-a="next">Leave the shop</button>`);
    }
    function campScreen() {
      screen = 'other';
      const heal = Math.round(run!.maxHp * 0.3) + (has('teapot') ? 15 : 0);
      showOv(`<h2>🔥 Cozy Camp</h2><p>The fire crackles. Marshmallows!</p><div class="ss-row">
        <button class="ss-node" data-a="rest"><span class="e">😴</span><b>Rest</b><small>Heal ${heal} health</small></button>
        <button class="ss-node" data-a="smith"><span class="e">⚒️</span><b>Upgrade</b><small>Make one card stronger</small></button></div>`);
    }
    let pickMode: 'upgrade' | 'remove' | null = null;
    let pickThen: (() => void) | null = null;
    let pickCancel: (() => void) | null = null;
    function deckPicker(mode: 'upgrade' | 'remove', then: () => void, cancel: () => void) {
      pickMode = mode; pickThen = then; pickCancel = cancel;
      const list = run!.deck.filter((d) => mode === 'remove' || !d.up);
      showOv(`<h2>${mode === 'upgrade' ? '⚒️ Pick a card to upgrade' : '🗑️ Pick a card to remove'}</h2><div class="ss-row">${list.map((d) => cardHtml(mode === 'upgrade' ? { ...d, up: true } : d, `data-pickcard="${d.uid}"`)).join('')}</div>
        ${list.length ? '' : '<p>Nothing to pick!</p>'}<button class="ss-big alt" data-a="pickcancel">Never mind</button>`);
    }
    function deckView() {
      const prev = panel.innerHTML, wasShown = ov.classList.contains('show');
      const sorted = [...run!.deck].sort((a, b) => CARD[a.id].type.localeCompare(CARD[b.id].type) || a.id.localeCompare(b.id));
      showOv(`<h2>🎴 Your deck (${sorted.length})</h2><div class="ss-row">${sorted.map((d) => cardHtml(d)).join('')}</div><button class="ss-big" data-a="deckclose">Close</button>`);
      deckClose = () => { if (wasShown && screen !== 'fight') { panel.innerHTML = prev; } else hideOv(); };
    }
    let deckClose: (() => void) | null = null;
    let curEvent: EventDef | null = null;
    function eventScreen(ev: EventDef) {
      screen = 'other'; curEvent = ev;
      showOv(`<h2>${ev.e} ${ev.title}</h2><p>${ev.text}</p><div class="ss-row">${ev.choices.map((c, i) => {
        const ok = !c.need?.gold || run!.gold >= c.need.gold;
        return `<button class="ss-big ${i ? 'alt' : ''}" data-ev="${i}" ${ok ? '' : 'disabled'}>${c.label}</button>`;
      }).join('')}</div>`);
    }
    function doEvent(i: number) {
      const ev = curEvent!, c = ev.choices[i], o = c.out, r = run!;
      const ok = o.chance === undefined || Math.random() < o.chance;
      let text = ok ? o.text : (o.failText ?? o.text);
      if (o.cost) r.gold = Math.max(0, r.gold - o.cost);
      if (ok) {
        if (o.gold) r.gold = Math.max(0, r.gold + o.gold);
        if (o.hp) r.hp = Math.max(1, Math.min(r.maxHp, r.hp + o.hp));
        if (o.maxHp) { r.maxHp += o.maxHp; r.hp += o.maxHp; }
        if (o.charm) { const ch = randomCharm(); if (ch) { addCharm(ch); text += ` <b>${CHARM[ch].e} ${CHARM[ch].name}</b>: ${CHARM[ch].desc}`; } }
        if (o.card) { const pool = cardPool(o.card === 'rare'); const cd = pool[(Math.random() * pool.length) | 0]; if (cd) { addCard(cd.id); text += ` You got <b>${cd.name}</b>!`; } }
        if (o.upgrade) { const can = r.deck.filter((d) => !d.up); for (let k = 0; k < o.upgrade && can.length; k++) can.splice((Math.random() * can.length) | 0, 1)[0].up = true; }
      } else {
        if (o.failHp) r.hp = Math.max(1, r.hp + o.failHp);
        if (o.failGold) r.gold = Math.max(0, r.gold + o.failGold);
      }
      renderTop();
      const done = () => showOv(`<h2>${ev.e} ${ev.title}</h2><p>${text}</p><button class="ss-big" data-a="next">Onward!</button>`);
      if (ok && o.remove) { deckPicker('remove', done, done); return; }
      showOv(`<h2>${ev.e} ${ev.title}</h2><p>${text}</p><button class="ss-big" data-a="next">Onward!</button>`);
    }

    // ---------- fights
    function scaleMon(def: MonDef): Mon {
      const r = run!;
      const hpMul = (1 + 0.07 * r.spice) * (r.act === 0 && r.floor < 3 ? 0.9 : 1);
      const hp = Math.round((def.hp[0] + Math.random() * (def.hp[1] - def.hp[0])) * hpMul);
      const m: Mon = { def, hp, max: hp, block: 0, str: Math.floor(r.spice / 3), weak: 0, dizzy: 0, poison: 0, move: (Math.random() * def.moves.length) | 0, intent: {}, flash: 0, lunge: 0, ph: Math.random() * 7, dead: false, rect: [0, 0, 0, 0] };
      if (['thornia', 'worm', 'grimble'].includes(def.id)) m.move = 0;
      m.intent = def.moves[m.move];
      if (advanced() && (r.floor > 0 || r.act > 0) && Math.random() < 0.45) {
        m.trait = (['fire', 'rock', 'ghost', 'gold'] as Trait[])[(Math.random() * 4) | 0];
        if (m.trait === 'gold') m.hp = m.max = Math.round(m.max * 1.3);
      }
      return m;
    }
    function startFight(kind: NodeKind) {
      const r = run!, act = ACTS[r.act];
      let ids: string[];
      if (kind === 'boss') ids = [act.boss];
      else if (kind === 'elite') ids = act.elites[(Math.random() * act.elites.length) | 0];
      else { const pool = r.floor < 3 ? act.easy : act.hard; ids = pool[(Math.random() * pool.length) | 0]; }
      const deck = r.deck.map((d) => ({ ...d }));
      shuffle(deck);
      fight = {
        mons: ids.map((id) => scaleMon(MONS[id])), block: has('kettle') ? 10 : 0, str: (has('pebble') ? 1 : 0) + perk('str'), weak: 0, dizzy: 0, poison: 0, thorns: has('vest') ? 3 : 0, energy: 0,
        draw: deck, discard: [], exhaust: [], hand: [], turn: 0, played: 0, firstAtk: has('fang'), endBlock: 0, startPoison: 0, extraDraw: 0, keepBlock: false, atkPoison: 0, busy: false, kind, heroFlash: 0, heroLunge: 0,
      };
      screen = 'fight'; hideOv(); renderTop();
      startTurn();
    }
    function shuffle<T>(a: T[]) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } }
    function drawCards(n: number) {
      const f = fight!;
      for (let i = 0; i < n; i++) {
        if (f.hand.length >= 10) break;
        if (!f.draw.length) { if (!f.discard.length) break; f.draw = f.discard; f.discard = []; shuffle(f.draw); }
        f.hand.push(f.draw.pop()!);
      }
    }
    function startTurn() {
      const f = fight!, r = run!;
      f.turn++; f.played = 0;
      if (!f.keepBlock) f.block = has('snail') ? Math.min(6, f.block) : 0;
      if (f.turn === 1 && has('kettle')) f.block = Math.max(f.block, 10);
      if (f.turn === 1) f.block += 6 * perk('wall');
      if (f.poison > 0 && modOn('god')) f.poison = 0;
      if (f.poison > 0) { r.hp -= f.poison; float(heroX(), heroY() - 60, `-${f.poison} ☠️`, '#9aff6a'); f.poison--; sfx.poison(); if (r.hp <= 0) { lose(); return; } }
      f.energy = 3 + (f.turn === 1 && has('acorn') ? 1 : 0) + (has('crown') ? 1 : 0) + (has('moon') && f.turn % 3 === 0 ? 1 : 0) + (f.turn === 1 ? perk('zap') : 0) + (modOn('energy') ? 3 : 0);
      if (f.startPoison) for (const m of f.mons) if (!m.dead) addPoison(m, f.startPoison);
      drawCards(5 + f.extraDraw + (f.turn === 1 && has('quill') ? 2 : 0) + (modOn('draw') ? 3 : 0));
      f.busy = false; sel = -1;
      renderTop(); renderHand();
    }
    /** A bad first hand can be swapped for new cards, once each fight. */
    function newHand() {
      const f = fight;
      if (!f || f.busy || f.turn !== 1 || f.played > 0 || f.swapped) return;
      f.swapped = true;
      const n = f.hand.length;
      f.draw.unshift(...f.hand); f.hand = [];
      drawCards(n);
      shuffle(f.draw);
      sel = -1;
      renderHand();
    }
    const heroX = () => W * 0.2, heroY = () => Math.max(110, Math.min(H * 0.42, H - 270));
    function float(x: number, y: number, s: string, c: string) { floaters.push({ x, y, s, c, life: 1.2 }); }
    function addPoison(m: Mon, n: number) { m.poison += n + (has('toadstool') ? 1 : 0); }
    function dmgToMon(m: Mon, base: number) {
      const f = fight!;
      let d = base + f.str;
      if (f.weak > 0) d *= 0.75;
      if (m.dizzy > 0) d *= 1.5;
      if (modOn('mega')) d *= 3;
      if (perk('crit') && Math.random() < 0.09 * perk('crit')) { d *= 2; float(m.rect[0] + m.rect[2] / 2, m.rect[1] - 10, '🎯 Lucky!', '#ffd84a'); }
      if (m.trait === 'ghost' && Math.random() < 1 / 3) { float(m.rect[0] + m.rect[2] / 2, m.rect[1] + 10, 'Whoosh!', '#d8c8ff'); return; }
      d = Math.max(0, Math.floor(d));
      const blocked = Math.min(m.block, d);
      m.block -= blocked; d -= blocked;
      m.hp -= d; m.flash = 0.15;
      float(m.rect[0] + m.rect[2] / 2 + (Math.random() - 0.5) * 30, m.rect[1] + 20, d ? `-${d}` : 'Blocked!', d ? '#fff' : '#8ac8ff');
      if (d) sfx.hit(); else sfx.block();
      if (m.hp <= 0) { m.hp = 0; m.dead = true; }
    }
    function targets(f: Fx, t: Mon | null) { return f.aoe ? fight!.mons.filter((m) => !m.dead) : t && !t.dead ? [t] : []; }
    function needsTarget(dc: DeckCard) {
      const f = fxOf(dc);
      return !f.aoe && !!(f.dmg || f.poison || f.weak || f.dizzy || f.special);
    }
    async function play(i: number, target: Mon | null) {
      const f = fight!, r = run!;
      if (f.busy) return;
      const dc = f.hand[i];
      if (!dc) return;
      const c = costOf(dc);
      if (c > f.energy) { toast('Not enough energy ⚡'); return; }
      const fx = fxOf(dc), def = CARD[dc.id];
      if (needsTarget(dc) && (!target || target.dead)) {
        const living = f.mons.filter((m) => !m.dead);
        if (living.length === 1) target = living[0]; else { sel = i; renderHand(); toast('Now tap a monster!'); return; }
      }
      f.energy -= c; f.hand.splice(i, 1); sel = -1; sfx.card();
      f.played++;
      if (def.type === 'attack') { f.heroLunge = 0.25; }
      const tg = targets(fx, target);
      // damage
      let base = fx.dmg ?? 0;
      if (fx.special === 'blockDmg') base = f.block - f.str;
      if (fx.special === 'combo') base += 3 * (f.played - 1);
      if (fx.special === 'sneak' && f.played === 1) base *= 2;
      if (fx.special === 'poisonDmg' && target) base = target.poison * (dc.up ? 3 : 2) - f.str;
      if (fx.special === 'doublePoison' && target) { target.poison *= 2; float(target.rect[0] + target.rect[2] / 2, target.rect[1], '☠️×2', '#9aff6a'); sfx.poison(); }
      if (base > 0 || fx.special === 'blockDmg' || fx.special === 'poisonDmg') {
        let mult = 1;
        if (def.type === 'attack' && f.firstAtk) { mult = 2; f.firstAtk = false; }
        for (let h = 0; h < (fx.hits ?? 1); h++) {
          for (const m of tg) {
            if (m.dead) continue;
            let b = base * mult;
            if (fx.special === 'execute' && m.hp < m.max / 2) b *= 2;
            dmgToMon(m, b);
            if (f.atkPoison && def.type === 'attack' && !m.dead) addPoison(m, f.atkPoison);
          }
          if ((fx.hits ?? 1) > 1) await sleep(140);
          if (!alive) return;
        }
      } else if (def.type === 'attack' && f.atkPoison) for (const m of tg) addPoison(m, f.atkPoison);
      if (fx.block) { f.block += fx.block; sfx.block(); float(heroX(), heroY() - 40, `+${fx.block} 🛡️`, '#8ac8ff'); }
      if (fx.poison) { for (const m of tg) if (!m.dead) addPoison(m, fx.poison); sfx.poison(); }
      if (fx.weak) for (const m of tg) m.weak += fx.weak;
      if (fx.dizzy) for (const m of tg) m.dizzy += fx.dizzy;
      if (fx.str) { f.str += fx.str; sfx.buff(); float(heroX(), heroY() - 70, `+${fx.str} 💪`, '#ffb84a'); }
      if (fx.thorns) f.thorns += fx.thorns;
      if (fx.heal) { const hh = Math.min(fx.heal, r.maxHp - r.hp); r.hp += hh; float(heroX(), heroY() - 50, `+${hh} ❤️`, '#7dffb0'); }
      if (fx.selfDmg) { r.hp = Math.max(1, r.hp - fx.selfDmg); f.heroFlash = 0.2; }
      if (fx.energy) f.energy += fx.energy;
      if (fx.endBlock) f.endBlock += fx.endBlock;
      if (fx.startPoison) f.startPoison += fx.startPoison;
      if (fx.extraDraw) f.extraDraw += fx.extraDraw;
      if (fx.keepBlock) f.keepBlock = true;
      if (fx.atkPoison) f.atkPoison += fx.atkPoison;
      if (fx.draw) drawCards(fx.draw);
      // Advanced mode: every 4th card in one turn calls down a comet
      if (advanced() && f.played % 4 === 0 && f.mons.some((m) => !m.dead)) {
        toast('☄️ Four cards! A comet!');
        sfx.hit();
        for (const m of f.mons) if (!m.dead) {
          m.hp -= 8 + 5 * perk('combo'); m.flash = 0.3;
          float(m.rect[0] + m.rect[2] / 2, m.rect[1] + 5, `☄️ -${8 + 5 * perk('combo')}`, '#ffb84a');
          if (m.hp <= 0) { m.hp = 0; m.dead = true; }
        }
      }
      if (def.type === 'power') { /* powers stay in play */ }
      else if (fx.exhaust) f.exhaust.push(dc);
      else f.discard.push(dc);
      renderTop(); renderHand();
      if (f.mons.every((m) => m.dead)) { await sleep(500); if (alive && fight === f) winFight(); }
    }
    async function endTurn() {
      const f = fight!, r = run!;
      if (f.busy) return;
      f.busy = true; sel = -1;
      f.discard.push(...f.hand); f.hand = [];
      if (f.endBlock) f.block += f.endBlock;
      if (f.weak) f.weak--;
      if (f.dizzy) f.dizzy--;
      renderHand();
      await sleep(300);
      for (const m of f.mons) {
        if (!alive || fight !== f) return;
        if (m.dead) continue;
        m.block = 0;
        if (m.poison > 0) { m.hp -= m.poison; float(m.rect[0] + m.rect[2] / 2, m.rect[1], `-${m.poison} ☠️`, '#9aff6a'); m.poison--; m.flash = 0.15; sfx.poison(); if (m.hp <= 0) { m.hp = 0; m.dead = true; await sleep(300); continue; } }
        const it = m.intent;
        if (m.trait === 'fire') m.str += 1;
        if (m.trait === 'rock') m.block += 6;
        if (it.block) m.block += it.block;
        if (it.str) m.str += it.str;
        if (it.heal) { m.hp = Math.min(m.max, m.hp + it.heal); float(m.rect[0] + m.rect[2] / 2, m.rect[1], `+${it.heal}`, '#7dffb0'); }
        if (it.weak) f.weak += it.weak;
        if (it.dizzy) f.dizzy += it.dizzy;
        if (it.poison) f.poison += it.poison;
        if (it.block || it.str || it.heal) sfx.buff();
        if (it.dmg) {
          for (let h = 0; h < (it.hits ?? 1); h++) {
            m.lunge = 0.25;
            let d = it.dmg + m.str + Math.floor(r.spice / 2);
            if (m.weak > 0) d *= 0.75;
            if (f.dizzy > 0) d *= 1.5;
            d = modOn('god') ? 0 : Math.floor(d);
            const b = Math.min(f.block, d); f.block -= b; d -= b;
            r.hp -= d; f.heroFlash = 0.2;
            float(heroX() + (Math.random() - 0.5) * 30, heroY() - 30, d ? `-${d}` : 'Blocked!', d ? '#ff6a6a' : '#8ac8ff');
            if (d) sfx.hurt(); else sfx.block();
            if (f.thorns) { m.hp -= f.thorns; m.flash = 0.15; float(m.rect[0] + m.rect[2] / 2, m.rect[1] + 30, `-${f.thorns} 🌵`, '#ffb84a'); if (m.hp <= 0) { m.hp = 0; m.dead = true; } }
            renderTop();
            if (r.hp <= 0) { await sleep(400); lose(); return; }
            await sleep(260);
            if (!alive || fight !== f || m.dead) break;
          }
        }
        if (m.weak) m.weak--;
        if (m.dizzy) m.dizzy--;
        m.move = (m.move + 1) % m.def.moves.length;
        m.intent = m.def.moves[m.move];
        await sleep(240);
      }
      if (!alive || fight !== f) return;
      if (f.mons.every((m) => m.dead)) { winFight(); return; }
      startTurn();
    }
    // Friends on their own adventures stand beside you. Winning a fight heals everyone else a little,
    // and beating a boss gives them gold.
    const friends = together<{ h: number; p: number; a: number; f: number }>(root, { game: GAME_ID, unit: ' ⚔️', mix: (_a, b) => b, onChange: () => friends.playing(true) });
    friends.playing(true);
    let wins = 0;
    const cheers = new Map<number, number>();
    friends.listen<{ boss: boolean }>('won', (from, d) => {
      cheers.set(from.id, performance.now());
      if (!run) return;
      const heal = Math.min(run.maxHp - run.hp, d?.boss ? 8 : 3);
      if (heal > 0) { run.hp += heal; if (fight) float(heroX() - 40, heroY() - 40, `+${heal} 💚 ${from.name}`, from.color); }
      if (d?.boss) { run.gold += 25; friends.say(`👑 ${from.name} beat a boss! You get 🪙 25`); }
      renderTop();
    });
    function drawFriends(x: number, y: number, s: number, t: number, step: number) {
      friends.score(wins);
      friends.share({ h: Math.max(0, HEROES.findIndex((h) => h.id === run?.hero)), p: run ? Math.round((run.hp / run.maxHp) * 100) : 100, a: run?.act ?? 0, f: run ? run.floor : -1 });
      friends.others().forEach((o, i) => {
        const v = o.view, hero = v && HEROES[v.h];
        if (!v || !hero) return;
        const fx = x + step * (i === 0 ? -0.9 : 0.35 + i * 0.75), fy = y - (i % 2 ? 58 : 30) * s, up = performance.now() - (cheers.get(o.id) ?? -1e9) < 900;
        ctx.save(); ctx.globalAlpha = 0.85;
        drawHero(ctx, hero.id, fx, fy - (up ? Math.abs(Math.sin(t * 10)) * 16 * s : 0), s * 0.62, t + i);
        ctx.restore();
        nameTag(ctx, o, fx, fy - 66 * s, 11);
      });
    }

    function winFight() {
      const f = fight!, r = run!;
      fight = null; renderHand();
      r.fights++; wins++;
      friends.send('won', { boss: f.kind === 'boss' });
      if (has('honey')) r.hp = Math.min(r.maxHp, r.hp + 6);
      let gold = f.kind === 'boss' ? 90 : f.kind === 'elite' ? 32 + ((Math.random() * 12) | 0) : 12 + ((Math.random() * 9) | 0);
      if (has('bell')) gold = Math.round(gold * 1.3);
      gold += 35 * f.mons.filter((m) => m.trait === 'gold').length;
      gold = Math.round(gold * (1 + 0.2 * perk('gold')) * (modOn('rich') ? 5 : 1));
      if (perk('munch')) r.hp = Math.min(r.maxHp, r.hp + 3 * perk('munch') * f.mons.length);
      if (modOn('heal')) r.hp = r.maxHp;
      gameEvent('ko', f.mons.length);
      r.gold += gold;
      recordStat(GAME_ID, 'Monsters beaten', f.mons.length);
      sfx.win();
      let charm: string | null = null;
      if (f.kind === 'elite') { r.elites++; charm = randomCharm(); if (charm) addCharm(charm); }
      if (f.kind === 'boss') {
        r.bosses++;
        recordStat(GAME_ID, 'Bosses beaten');
        if (r.act === ACTS.length - 1) { winRun(); return; }
      }
      const picks = pickCards(modOn('picks') ? 6 : 3, f.kind === 'boss' ? 0.5 : f.kind === 'elite' ? 0.2 : 0);
      rewardPicks = picks.map((c) => c.id);
      showOv(`<h2>🎉 Victory!</h2><p>+🪙 ${gold}${has('honey') ? ' · 🍯 +6 health' : ''}</p>
        ${charm ? `<p style="font-size:40px;margin:0">${CHARM[charm].e}</p><p><b>${CHARM[charm].name}</b>: ${CHARM[charm].desc}</p>` : ''}
        <p>Pick a card to add to your satchel:</p><div class="ss-row">${picks.map((c, i) => cardHtml({ id: c.id, up: false, uid: 0 }, `data-reward="${i}"`)).join('')}</div>
        <button class="ss-big alt" data-a="${f.kind === 'boss' ? 'nextact' : 'next'}">Skip</button>`);
      rewardNext = f.kind === 'boss' ? 'nextact' : 'next';
      if (f.kind !== 'fight' || r.fights % 2 === 0) offerCards(f.kind === 'fight' ? 'Two more fights won!' : 'Big win!', POWERS);
      renderTop();
    }
    let rewardPicks: string[] = [];
    let rewardNext: 'next' | 'nextact' = 'next';
    function nextAct() {
      const r = run!;
      r.act++; r.floor = 0; r.hp = r.maxHp; r.choices = [];
      r.choices = makeChoices();
      toast(`❤️ Fully healed! On to ${ACTS[r.act].name}!`);
      mapScreen();
    }
    function runXp(won: boolean) {
      const r = run!;
      return Math.round(((r.act * (FLOORS + 1) + r.floor) * 6 + r.elites * 15 + r.bosses * 40 + (won ? 120 : 0)) * (1 + 0.15 * r.spice));
    }
    function endRunScreen(won: boolean) {
      roundOver(won, Math.min(3, run!.spice));
      const r = run!, before = lvl(), xp = runXp(won);
      save.xp += xp;
      if (won) { save.wins++; save.spice[r.hero] = Math.max(save.spice[r.hero] ?? -1, r.spice); }
      save.run = null; run = null; fight = null; persist(); renderHand(); renderTop();
      recordBest(GAME_ID, 'Hero level', lvl());
      if (won) { recordStat(GAME_ID, 'Wins'); recordBest(GAME_ID, 'Spiciest win', r.spice); }
      const after = lvl();
      const news = Array.from({ length: after - before }, (_, i) => UNLOCK_TEXT[before + i + 1]).filter(Boolean);
      showOv(`<h2>${won ? '🏆 You beat King Grimble!' : '💫 Your adventure ends here'}</h2>
        <p>${won ? 'The three lands are safe! The whole kingdom throws a party.' : `You reached ${ACTS[r.act].name}, stop ${Math.min(FLOORS, r.floor) + 1}.`}</p>
        <p>+<b>${xp}</b> hero XP${after > before ? ` · ⭐ <b>Level ${after}!</b>` : ''}</p>
        ${news.map((n) => `<p>🔓 ${n}</p>`).join('')}
        ${won && r.spice < 10 ? `<p>🌶️ Spice level ${r.spice + 1} is open for ${HEROES.find((h) => h.id === r.hero)!.name}!</p>` : ''}
        <button class="ss-big" data-a="title">OK</button>`);
    }
    function winRun() { sfx.win(); endRunScreen(true); }
    function lose() { if (!run) return; sfx.lose(); fight = null; endRunScreen(false); }

    // ---------- hand UI
    function renderHand() {
      const f = fight;
      energyEl.hidden = pilesEl.hidden = endBtn.hidden = !f;
      newHandBtn.hidden = !f || f.turn !== 1 || f.played > 0 || f.swapped === true;
      if (!f) { handEl.innerHTML = ''; return; }
      energyEl.textContent = `${f.energy}`;
      pilesEl.textContent = `📚 ${f.draw.length}  🗑️ ${f.discard.length}${f.exhaust.length ? `  💨 ${f.exhaust.length}` : ''}`;
      const n = f.hand.length, cw = W < 600 ? 92 : 118, span = Math.min(W - 20, n * (cw + 6));
      const step = n > 1 ? (span - cw) / (n - 1) : 0;
      handEl.innerHTML = f.hand.map((dc, i) => cardHtml(dc, `data-hand="${i}" style="left:${(W - span) / 2 + i * step - W / 2}px;transform:rotate(${(i - (n - 1) / 2) * 3}deg)"`, `${i === sel ? 'sel' : ''} ${costOf(dc) > f.energy ? 'no' : ''}`)).join('');
      handEl.style.left = '50%'; handEl.style.right = 'auto';
    }

    // ---------- the battlefield
    function drawField(t: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = 'round';
      const act = ACTS[run?.act ?? 0];
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, act.sky[0]); g.addColorStop(0.65, act.sky[1]); g.addColorStop(0.65, act.ground); g.addColorStop(1, shade(act.ground));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // scenery
      const gy = H * 0.65;
      if ((run?.act ?? 0) === 0) { for (let i = 0; i < 7; i++) { const x = (i * 173) % (W + 100) - 50; ctx.fillStyle = '#5a3a2a'; ctx.fillRect(x - 6, gy - 90, 12, 90); ell(ctx, x, gy - 100, 40, 36, i % 2 ? '#3a8a3a' : '#2a7a3a', 0); } }
      else if (run?.act === 1) { for (let i = 0; i < 8; i++) { const x = (i * 151) % W; ctx.fillStyle = '#2a3a5a'; ctx.beginPath(); ctx.moveTo(x - 20, 0); ctx.lineTo(x, 40 + (i % 3) * 30); ctx.lineTo(x + 20, 0); ctx.fill(); ctx.save(); ctx.shadowColor = '#6ae8ff'; ctx.shadowBlur = 12; ctx.fillStyle = '#8af0ff'; ctx.beginPath(); ctx.moveTo(x + 50, gy); ctx.lineTo(x + 58, gy - 28); ctx.lineTo(x + 66, gy); ctx.fill(); ctx.restore(); } }
      else { for (let i = 0; i < 5; i++) { const x = (i * 241) % W; ctx.fillStyle = 'rgba(255,255,255,.8)'; ell(ctx, x + Math.sin(t * 0.3 + i) * 20, 60 + (i % 3) * 40, 50, 18, 'rgba(255,255,255,.75)', 0); } ctx.fillStyle = '#8a80a0'; ctx.fillRect(W * 0.05, gy - 140, 40, 140); ctx.fillRect(W * 0.9, gy - 160, 40, 160); }
      if (!fight) {
        if (screen === 'title' || !run) HEROES.forEach((h, i) => { if (lvl() >= h.needLvl) drawHero(ctx, h.id, W * (0.25 + i * 0.25), gy - 20, Math.min(1, H / 500), t + i); });
        else { drawFriends(W * 0.5, gy - 20, Math.min(1, H / 500), t, 90); drawHero(ctx, run.hero, W * 0.5, gy - 20, Math.min(1, H / 500), t); }
        return;
      }
      const f = fight, r = run!;
      const s = Math.min(1, H / 520, W / 800);
      drawFriends(heroX(), heroY(), s, t, 62 * s);
      // hero
      ctx.save(); if (f.heroFlash > 0) { ctx.globalAlpha = 0.6; }
      drawHero(ctx, r.hero, heroX() + (f.heroLunge > 0 ? Math.sin(f.heroLunge / 0.25 * Math.PI) * 40 : 0), heroY(), s, t);
      ctx.restore();
      bar(heroX() - 60 * s, heroY() + 80 * s, 120 * s, r.hp, r.maxHp, f.block);
      statusRow(heroX() - 60 * s, heroY() + 100 * s, { '💪': f.str, '🥴': f.weak, '😵': f.dizzy, '☠️': f.poison, '🌵': f.thorns });
      // monsters
      const alive2 = f.mons;
      const n = alive2.length, x0 = W * 0.48, x1 = W * 0.84;
      alive2.forEach((m, i) => {
        const x = n === 1 ? (x0 + x1) / 2 + 40 : x0 + ((x1 - x0) * i) / (n - 1) + 30, y = heroY() + 10 * s;
        const ms = s * (n > 2 ? 0.8 : 1);
        const sz = 70 * m.def.look.size * ms;
        m.rect = [x - sz, y - sz * 1.2, sz * 2, sz * 2.2];
        if (m.dead) return;
        const lx = m.lunge > 0 ? -Math.sin(m.lunge / 0.25 * Math.PI) * 40 : 0;
        if (sel >= 0) { ctx.beginPath(); ctx.ellipse(x, y + 52 * m.def.look.size * ms, 50 * m.def.look.size * ms, 12, 0, 0, 7); ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 4; ctx.stroke(); }
        if (m.trait) {
          const tr = TRAITS[m.trait], rad = sz * (1.25 + 0.08 * Math.sin(t * 4 + m.ph)), gl = ctx.createRadialGradient(x, y - 10, sz * 0.3, x, y - 10, rad);
          gl.addColorStop(0, `rgba(${tr.glow},.6)`); gl.addColorStop(1, `rgba(${tr.glow},0)`);
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y - 10, rad, 0, 7); ctx.fill();
        }
        drawMon(ctx, m.def.look, x + lx, y, t, m.flash > 0, m.ph);
        // intent bubble
        const it = m.intent, iy = m.rect[1] - 24;
        const parts: string[] = m.trait ? [TRAITS[m.trait].e] : [];
        if (it.dmg) { let d = it.dmg + m.str + Math.floor(r.spice / 2); if (m.weak > 0) d *= 0.75; if (f.dizzy > 0) d *= 1.5; parts.push(`⚔️${Math.floor(d)}${it.hits ? `×${it.hits}` : ''}`); }
        if (it.block) parts.push('🛡️'); if (it.str) parts.push('💪'); if (it.heal) parts.push('💚'); if (it.weak || it.dizzy || it.poison) parts.push('🌀');
        ctx.font = 'bold 17px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const txt = parts.join(' '), tw = ctx.measureText(txt).width + 16;
        ctx.fillStyle = 'rgba(20,16,40,.85)'; ctx.beginPath(); ctx.roundRect(x - tw / 2, iy - 14 + Math.sin(t * 3 + m.ph) * 2, tw, 28, 10); ctx.fill();
        ctx.fillStyle = it.dmg ? '#ff8a8a' : '#fff'; ctx.fillText(txt, x, iy + Math.sin(t * 3 + m.ph) * 2);
        bar(x - 55 * ms, m.rect[1] + m.rect[3] + 2, 110 * ms, m.hp, m.max, m.block);
        ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(13 * Math.max(0.8, ms))}px sans-serif`; ctx.fillText(m.def.name, x, m.rect[1] + m.rect[3] + 30);
        statusRow(x - 55 * ms, m.rect[1] + m.rect[3] + 40, { '💪': m.str, '🥴': m.weak, '😵': m.dizzy, '☠️': m.poison });
      });
    }
    function bar(x: number, y: number, w: number, hp: number, max: number, block: number) {
      ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(x - 2, y - 2, w + 4, 16, 6); ctx.fill();
      ctx.fillStyle = '#d83a4a'; ctx.beginPath(); ctx.roundRect(x, y, w * Math.max(0, hp / max), 12, 5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`${Math.max(0, hp)}/${max}`, x + w / 2, y + 6.5);
      if (block > 0) { ell(ctx, x - 8, y + 6, 12, 12, '#4a8ad8', 2); ctx.fillStyle = '#fff'; ctx.fillText(String(block), x - 8, y + 6.5); }
    }
    function statusRow(x: number, y: number, st: Record<string, number>) {
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      let cx = x;
      for (const [k, v] of Object.entries(st)) if (v) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.roundRect(cx, y - 10, 38, 20, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(`${k}${v}`, cx + 3, y); cx += 42; }
    }

    // ---------- loop
    let raf = 0, lastT = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
      const t = now / 1000;
      if (toastT > 0) { toastT -= dt; if (toastT < 0.4) toastEl.style.opacity = '0'; if (toastT <= 0) toastEl.hidden = true; }
      if (fight) { fight.heroFlash = Math.max(0, fight.heroFlash - dt); fight.heroLunge = Math.max(0, fight.heroLunge - dt); for (const m of fight.mons) { m.flash = Math.max(0, m.flash - dt); m.lunge = Math.max(0, m.lunge - dt); } }
      drawField(t);
      ctx.font = '900 22px ui-rounded, sans-serif'; ctx.textAlign = 'center';
      for (const fl of floaters) { fl.life -= dt; fl.y -= 40 * dt; ctx.globalAlpha = Math.min(1, fl.life * 2); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText(fl.s, fl.x, fl.y); ctx.fillStyle = fl.c; ctx.fillText(fl.s, fl.x, fl.y); }
      ctx.globalAlpha = 1;
      floaters = floaters.filter((f) => f.life > 0);
      panel.querySelectorAll<HTMLCanvasElement>('[data-hc]').forEach((c) => { const pc = c.getContext('2d')!; pc.clearRect(0, 0, 240, 240); drawHero(pc, c.dataset.hc as HeroId, 120, 140, 1.25, t); });
    };

    // ---------- input
    function showOv(html: string) { panel.innerHTML = html; ov.classList.add('show'); panel.scrollTop = 0; }
    function hideOv() { ov.classList.remove('show'); }
    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const hc = el.closest<HTMLElement>('[data-hand]');
      if (hc && fight) {
        const i = Number(hc.dataset.hand);
        if (sel === i) { sel = -1; renderHand(); return; }
        void play(i, null); return;
      }
      const hero = el.closest<HTMLElement>('[data-hero]');
      if (hero) { const h = HEROES.find((x) => x.id === hero.dataset.hero)!; if (lvl() >= h.needLvl) { save.hero = h.id; persist(); title(); } else toast(`🔒 Reach hero level ${h.needLvl}!`); return; }
      const sp = el.closest<HTMLElement>('[data-spice]');
      if (sp) { (save as unknown as { pickSpice?: number }).pickSpice = Number(sp.dataset.spice); title(); return; }
      const nd = el.closest<HTMLElement>('[data-node]');
      if (nd && run) { goNode(run.choices[Number(nd.dataset.node)]); return; }
      const rw = el.closest<HTMLElement>('[data-reward]');
      if (rw && run) { addCard(rewardPicks[Number(rw.dataset.reward)]); sfx.coin(); if (rewardNext === 'nextact') nextAct(); else nextFloor(); return; }
      const bc = el.closest<HTMLElement>('[data-buycard]');
      if (bc && run && shopStock) { const it = shopStock.cards[Number(bc.dataset.buycard)]; if (run.gold < it.price) { toast('Not enough gold!'); return; } run.gold -= it.price; it.sold = true; addCard(it.id); sfx.coin(); renderTop(); shopScreen(false); return; }
      const bch = el.closest<HTMLElement>('[data-buycharm]');
      if (bch && run && shopStock) { const it = shopStock.charms[Number(bch.dataset.buycharm)]; if (run.gold < it.price) { toast('Not enough gold!'); return; } run.gold -= it.price; it.sold = true; addCharm(it.id); sfx.coin(); renderTop(); shopScreen(false); return; }
      const pc = el.closest<HTMLElement>('[data-pickcard]');
      if (pc && run && pickMode) {
        const uid = Number(pc.dataset.pickcard), d = run.deck.find((x) => x.uid === uid);
        if (d) { if (pickMode === 'upgrade') d.up = true; else run.deck.splice(run.deck.indexOf(d), 1); }
        sfx.buff(); pickMode = null; renderTop(); const then = pickThen; pickThen = null; then?.(); return;
      }
      const ev = el.closest<HTMLElement>('[data-ev]');
      if (ev && run) { doEvent(Number(ev.dataset.ev)); return; }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'new') newRun();
      else if (a === 'continue' && run) mapScreen();
      else if (a === 'title') title();
      else if (a === 'unlocks') unlocks();
      else if (a === 'next') nextFloor();
      else if (a === 'nextact') nextAct();
      else if (a === 'end' && fight) void endTurn();
      else if (a === 'newhand') newHand();
      else if (a === 'deck' && run) deckView();
      else if (a === 'deckclose') { deckClose?.(); deckClose = null; }
      else if (a === 'mute') { save.muted = !save.muted; persist(); renderTop(); }
      else if (a === 'rest' && run) { const heal = Math.round(run.maxHp * 0.3) + (has('teapot') ? 15 : 0); run.hp = Math.min(run.maxHp, run.hp + heal); sfx.buff(); renderTop(); nextFloor(); }
      else if (a === 'smith' && run) deckPicker('upgrade', () => nextFloor(), () => campScreen());
      else if (a === 'remove' && run && shopStock) { if (run.gold < 60) { toast('Not enough gold!'); return; } deckPicker('remove', () => { run!.gold -= 60; shopStock!.removed = true; renderTop(); shopScreen(false); }, () => shopScreen(false)); }
      else if (a === 'pickcancel') { pickMode = null; pickThen = null; const c = pickCancel; pickCancel = null; c?.(); }
    });
    cv.addEventListener('click', (e) => {
      if (!fight || fight.busy) return;
      const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      const m = fight.mons.find((q) => !q.dead && x >= q.rect[0] && x <= q.rect[0] + q.rect[2] && y >= q.rect[1] && y <= q.rect[1] + q.rect[3]);
      if (m && sel >= 0) void play(sel, m);
      else if (m) toast(`${m.trait ? `${TRAITS[m.trait].e} ${TRAITS[m.trait].name} ` : ''}${m.def.name}: ${intentText(m.intent)}${m.trait ? `. ${TRAITS[m.trait].tip}` : ''}`);
    });
    function intentText(it: Intent) {
      const p: string[] = [];
      if (it.dmg) p.push(`attack for ${it.dmg}${it.hits ? ` × ${it.hits}` : ''}`);
      if (it.block) p.push(`block ${it.block}`); if (it.str) p.push(`get ${it.str} stronger`); if (it.heal) p.push(`heal ${it.heal}`);
      if (it.weak) p.push(`make you Weak ${it.weak}`); if (it.dizzy) p.push(`make you Dizzy ${it.dizzy}`); if (it.poison) p.push(`poison you ${it.poison}`);
      return `will ${p.join(', ')}`;
    }
    const onKey = (e: KeyboardEvent) => {
      if (!fight || fight.busy) return;
      if (/^Digit[1-9]$/.test(e.code)) { const i = Number(e.code.slice(5)) - 1; if (sel >= 0 && fight.mons.filter((m) => !m.dead)[i]) { void play(sel, fight.mons.filter((m) => !m.dead)[i]); } else void play(i, null); }
      if (e.code === 'KeyE' || e.code === 'Enter') void endTurn();
      if (e.code === 'Escape' && sel >= 0) { sel = -1; renderHand(); }
    };
    window.addEventListener('keydown', onKey);
    const onSave = () => { if (run) save.run = run; persist(); };
    window.addEventListener('pagehide', onSave);
    window.addEventListener('games:save', onSave);

    ro.observe(main); resize();
    title();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __ss?: unknown }).__ss = { save, get run() { return run; }, get fight() { return fight; }, play, endTurn, startFight, winFight };
    void onExit;

    return () => {
      alive = false;
      friends.close();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', onSave);
      window.removeEventListener('games:save', onSave);
      persist();
      sfx.close();
    };
  },
};

export default game;

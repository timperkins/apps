// Moonlight Mayhem: survive 10 minutes of a spooky night while your weapons fire by themselves (original code and art,
// all drawn in code). Grab glowing gems to level up and pick new powers, beat the boss at 10:00, then spend your
// gold on forever upgrades, new heroes and harder places. Quests give big gold and unlock new weapons.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { autoKeep, dropRun, keepRun, keptNote, keptRun } from '../../hub/keep';
import { advanced, gameEvent, modOn } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { nameTag, together } from '../../net/together';

const GAME_ID = 'moonlight-mayhem';
/** Playing with friends: monsters you beat before each of them gets a present, and how close counts as side by side. */
const GIFT_EVERY = 40, SIDE_BY_SIDE = 170;
/** What friends see of you. `m` is 1 while walking. */
interface Seen { x: number; y: number; f: number; m: number; h: string }
const SAVE_KEY = 'moonlight-mayhem-v1';
const RUN_TIME = 600; // the boss comes at 10:00
const INK = '#1c1233';

// ---------------------------------------------------------------- data
type WId = 'thorns' | 'seed' | 'boomer' | 'zap' | 'bubbles' | 'fire' | 'frost' | 'stars';
type PId = 'might' | 'boots' | 'magnet' | 'heart' | 'clock' | 'shell' | 'clover' | 'growth';
type HeroId = 'bramble' | 'luna' | 'fizz' | 'clank' | 'ruby' | 'nova';
type StageId = 'meadow' | 'swamp' | 'caves';

const WEAPONS: Record<WId, { name: string; icon: string; desc: string }> = {
  thorns: { name: 'Thorn Burst', icon: '🌵', desc: 'Shoots spikes all around you.' },
  seed: { name: 'Seed Shooter', icon: '🌰', desc: 'Fires seeds at the closest monster.' },
  boomer: { name: 'Moon Boomerang', icon: '🌙', desc: 'Flies out and comes back, hitting everything.' },
  zap: { name: 'Zap Chain', icon: '⚡', desc: 'Lightning jumps from monster to monster.' },
  bubbles: { name: 'Bubble Orbit', icon: '🫧', desc: 'Bubbles spin around you and pop monsters.' },
  fire: { name: 'Fire Trail', icon: '🔥', desc: 'Leaves burning puddles where you walk.' },
  frost: { name: 'Frost Ring', icon: '❄️', desc: 'A freezing ring that hurts and slows monsters near you.' },
  stars: { name: 'Star Shower', icon: '🌠', desc: 'Stars crash down on monsters.' },
};
const W_MAX = 6;
/** Advanced mode: a weapon at the top level can turn into its super version (level 7). */
const SUPER: Record<WId, { name: string; desc: string }> = {
  thorns: { name: 'Cactus Storm', desc: 'Three times the spikes, and they go through everything.' },
  seed: { name: 'Seed Cannon', desc: 'A giant spray of seeds that never misses a monster.' },
  boomer: { name: 'Full Moon', desc: 'Huge moons fly out on every side.' },
  zap: { name: 'Thunder Web', desc: 'Lightning jumps to 20 monsters.' },
  bubbles: { name: 'Bubble Fortress', desc: 'A second ring of bubbles goes around you.' },
  fire: { name: 'Dragon Path', desc: 'Giant puddles of blue fire.' },
  frost: { name: 'Blizzard', desc: 'The frost ring fills half the screen.' },
  stars: { name: 'Meteor Rain', desc: 'Stars fall everywhere, all the time.' },
};
const PASSIVES: Record<PId, { name: string; icon: string; desc: string }> = {
  might: { name: 'Moon Muscle', icon: '💪', desc: '+12% damage' },
  boots: { name: 'Zoomy Boots', icon: '👟', desc: '+8% walking speed' },
  magnet: { name: 'Gem Magnet', icon: '🧲', desc: '+35% pickup range' },
  heart: { name: 'Big Heart', icon: '❤️', desc: '+25 max health (and heal 25)' },
  clock: { name: 'Tick Tock', icon: '⏱️', desc: 'Weapons fire 7% faster' },
  shell: { name: 'Snail Shell', icon: '🐚', desc: '+1 armor (take less damage)' },
  clover: { name: 'Lucky Clover', icon: '🍀', desc: '+20% gold' },
  growth: { name: 'Grow Juice', icon: '🧪', desc: '+12% weapon size' },
};
const P_MAX = 5;

interface HeroDef { id: HeroId; name: string; desc: string; weapon: WId; hp: number; speed: number; might: number; area: number; armor: number; cost: number; color: string }
const HEROES: HeroDef[] = [
  { id: 'bramble', name: 'Bramble', desc: 'A brave hedgehog. Starts with Thorn Burst.', weapon: 'thorns', hp: 120, speed: 1, might: 1, area: 1, armor: 0, cost: 0, color: '#a0693a' },
  { id: 'luna', name: 'Luna', desc: 'A quick owl. Starts with Moon Boomerang. +15% speed.', weapon: 'boomer', hp: 95, speed: 1.15, might: 1, area: 1, armor: 0, cost: 300, color: '#8a6ad8' },
  { id: 'fizz', name: 'Fizz', desc: 'A frog wizard. Starts with Bubble Orbit. +15% size.', weapon: 'bubbles', hp: 100, speed: 1, might: 1, area: 1.15, armor: 0, cost: 700, color: '#4fc26a' },
  { id: 'clank', name: 'Clank', desc: 'A tough robot. Starts with Zap Chain. +50 health, +1 armor, slower.', weapon: 'zap', hp: 170, speed: 0.9, might: 1, area: 1, armor: 1, cost: 1200, color: '#9aa6b8' },
  { id: 'ruby', name: 'Ruby', desc: 'A speedy fox. Starts with Fire Trail. +25% speed.', weapon: 'fire', hp: 100, speed: 1.25, might: 1, area: 1, armor: 0, cost: 2000, color: '#ff7a2e' },
  { id: 'nova', name: 'Nova', desc: 'A star kid. Starts with Star Shower. +25% damage. Beat the Crystal Caves to unlock.', weapon: 'stars', hp: 85, speed: 1.05, might: 1.25, area: 1, armor: 0, cost: -1, color: '#ffd84a' },
];

interface StageDef { id: StageId; name: string; boss: string; hp: number; grass: [string, string]; deco: string; fog: string; needs?: StageId }
const STAGES: StageDef[] = [
  { id: 'meadow', name: 'Moonlit Meadow', boss: 'The Gloom King', hp: 1, grass: ['#1f4a3c', '#24543f'], deco: '#f2a6ff', fog: 'rgba(40,60,140,' },
  { id: 'swamp', name: 'Spooky Swamp', boss: 'Murka the Bog Queen', hp: 1.7, grass: ['#2b3d27', '#33462b'], deco: '#c8ff6a', fog: 'rgba(40,90,50,', needs: 'meadow' },
  { id: 'caves', name: 'Crystal Caves', boss: 'The Crystal Tyrant', hp: 2.6, grass: ['#2a2446', '#302a52'], deco: '#6ae8ff', fog: 'rgba(80,40,140,', needs: 'swamp' },
];

type MId = 'might' | 'hp' | 'speed' | 'magnet' | 'greed' | 'cooldown' | 'armor' | 'regen' | 'xp' | 'reroll' | 'revive';
const META: { id: MId; name: string; icon: string; desc: string; max: number; base: number }[] = [
  { id: 'might', name: 'Strength', icon: '💪', desc: '+6% damage per level', max: 5, base: 80 },
  { id: 'hp', name: 'Toughness', icon: '❤️', desc: '+12 max health per level', max: 5, base: 70 },
  { id: 'speed', name: 'Quick Feet', icon: '👟', desc: '+4% speed per level', max: 5, base: 70 },
  { id: 'magnet', name: 'Attraction', icon: '🧲', desc: '+15% pickup range per level', max: 5, base: 50 },
  { id: 'greed', name: 'Greed', icon: '💰', desc: '+12% gold per level', max: 5, base: 90 },
  { id: 'cooldown', name: 'Hurry Up', icon: '⏱️', desc: 'Weapons 3% faster per level', max: 5, base: 120 },
  { id: 'armor', name: 'Tough Skin', icon: '🛡️', desc: '+1 armor per level', max: 3, base: 160 },
  { id: 'regen', name: 'Healing', icon: '💚', desc: 'Heal 0.25 health a second per level', max: 5, base: 110 },
  { id: 'xp', name: 'Smarts', icon: '📚', desc: '+8% XP per level', max: 5, base: 100 },
  { id: 'reroll', name: 'Reroll', icon: '🎲', desc: '+1 reroll of your level-up choices per run', max: 3, base: 150 },
  { id: 'revive', name: 'Second Chance', icon: '✨', desc: 'Come back once with half health', max: 1, base: 900 },
];
const metaCost = (base: number, lvl: number) => Math.round(base * Math.pow(1.7, lvl));

interface Totals { kills: number; runs: number; best: number; bestLevel: number; bosses: number; gold: number; wins: Partial<Record<StageId, number>> }
interface QuestDef { id: string; name: string; goal: number; reward: number; unlock?: WId | HeroId; val: (t: Totals, s: Save) => number }
const QUESTS: QuestDef[] = [
  { id: 'k300', name: 'Defeat 300 monsters', goal: 300, reward: 100, val: (t) => t.kills },
  { id: 's3', name: 'Survive 3 minutes', goal: 180, reward: 80, val: (t) => t.best },
  { id: 'k1000', name: 'Defeat 1,000 monsters (unlocks Frost Ring)', goal: 1000, reward: 200, unlock: 'frost', val: (t) => t.kills },
  { id: 'l20', name: 'Reach level 20 in one night (unlocks Star Shower)', goal: 20, reward: 200, unlock: 'stars', val: (t) => t.bestLevel },
  { id: 's7', name: 'Survive 7 minutes', goal: 420, reward: 250, val: (t) => t.best },
  { id: 'wm', name: 'Beat the Gloom King', goal: 1, reward: 400, val: (t) => t.wins.meadow ?? 0 },
  { id: 'g3000', name: 'Pick up 3,000 gold', goal: 3000, reward: 400, val: (t) => t.gold },
  { id: 'k5000', name: 'Defeat 5,000 monsters', goal: 5000, reward: 600, val: (t) => t.kills },
  { id: 'ws', name: 'Beat Murka the Bog Queen', goal: 1, reward: 800, val: (t) => t.wins.swamp ?? 0 },
  { id: 'h4', name: 'Unlock 4 heroes', goal: 4, reward: 500, val: (_t, s) => s.heroes.length },
  { id: 'l40', name: 'Reach level 40 in one night', goal: 40, reward: 700, val: (t) => t.bestLevel },
  { id: 'wc', name: 'Beat the Crystal Tyrant (unlocks Nova)', goal: 1, reward: 1500, unlock: 'nova', val: (t) => t.wins.caves ?? 0 },
  { id: 'b10', name: 'Beat 10 bosses', goal: 10, reward: 1500, val: (t) => t.bosses },
  { id: 'k25000', name: 'Defeat 25,000 monsters', goal: 25000, reward: 2500, val: (t) => t.kills },
  { id: 'all', name: 'Max every forever upgrade', goal: META.reduce((a, m) => a + m.max, 0), reward: 5000, val: (_t, s) => META.reduce((a, m) => a + (s.meta[m.id] ?? 0), 0) },
];

interface Save {
  coins: number; meta: Partial<Record<MId, number>>; heroes: HeroId[]; hero: HeroId; stage: StageId;
  claimed: string[]; unlockedW: WId[]; totals: Totals; muted: boolean;
}
function freshSave(): Save {
  return { coins: 0, meta: {}, heroes: ['bramble'], hero: 'bramble', stage: 'meadow', claimed: [], unlockedW: ['thorns', 'seed', 'boomer', 'zap', 'bubbles', 'fire'],
    totals: { kills: 0, runs: 0, best: 0, bestLevel: 0, bosses: 0, gold: 0, wins: {} }, muted: false };
}
function loadSave(): Save {
  const f = freshSave();
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>;
    return { ...f, ...s, totals: { ...f.totals, ...(s.totals ?? {}) } };
  } catch { return f; }
}

// ---------------------------------------------------------------- sound
function makeSfx(save: Save) {
  let ac: AudioContext | null = null;
  let last: Record<string, number> = {};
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
  const lim = (k: string, ms: number) => { const n = performance.now(); if (n - (last[k] ?? 0) < ms) return false; last[k] = n; return true; };
  return {
    gem: () => lim('gem', 40) && tone(900 + Math.random() * 300, 0.05, 'sine', 0.04, 300),
    hit: () => lim('hit', 60) && tone(200 + Math.random() * 60, 0.05, 'square', 0.025, -80),
    hurt: () => lim('hurt', 200) && tone(160, 0.2, 'sawtooth', 0.08, -90),
    level: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'triangle', 0.09, 0, i * 0.07)),
    coin: () => lim('coin', 50) && tone(1300, 0.07, 'square', 0.03, 400),
    zap: () => lim('zap', 80) && tone(1400, 0.12, 'sawtooth', 0.03, -1100),
    boom: () => lim('boom', 90) && tone(120, 0.3, 'sawtooth', 0.07, -70),
    chest: () => [660, 880, 990, 1320].forEach((f, i) => tone(f, 0.18, 'square', 0.05, 0, i * 0.09)),
    boss: () => { tone(90, 1.2, 'sawtooth', 0.12, -40); tone(70, 1.2, 'square', 0.06, -30, 0.2); },
    win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.12)),
    lose: () => [400, 330, 260, 200].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, 0, i * 0.15)),
    close() { void ac?.close(); },
  };
}

// ---------------------------------------------------------------- drawing helpers
function blob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, lw = 3) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
}
function eyes(ctx: CanvasRenderingContext2D, x: number, y: number, gap: number, r: number, look = 0, color = '#fff') {
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(x + s * gap, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + s * gap + look * r * 0.35, y + r * 0.1, r * 0.55, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath(); ctx.arc(x + s * gap + look * r * 0.35 - r * 0.2, y - r * 0.15, r * 0.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  }
}

function drawHero(ctx: CanvasRenderingContext2D, id: HeroId, x: number, y: number, s: number, t: number, face: number, moving: boolean) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const bob = moving ? Math.abs(Math.sin(t * 12)) * 3 : Math.sin(t * 3) * 1;
  // shadow
  ctx.beginPath(); ctx.ellipse(0, 18, 16, 5, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fill();
  ctx.translate(0, -bob);
  const look = face;
  // feet
  const step = moving ? Math.sin(t * 12) * 4 : 0;
  ctx.fillStyle = INK;
  if (id !== 'nova') { blob(ctx, -7 + step, 15, 5, 3.5, id === 'clank' ? '#6a7488' : id === 'fizz' ? '#3a9a52' : '#5a3a22', 2); blob(ctx, 7 - step, 15, 5, 3.5, id === 'clank' ? '#6a7488' : id === 'fizz' ? '#3a9a52' : '#5a3a22', 2); }
  if (id === 'bramble') {
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI, r = i % 2 ? 22 : 15;
      ctx.lineTo(Math.cos(a) * r - look * 3, Math.sin(a) * r + 2);
    }
    ctx.closePath(); ctx.fillStyle = '#6a4424'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    blob(ctx, 0, 4, 15, 13, '#a0693a');
    blob(ctx, look * 5, 6, 10, 9, '#f0d0a0', 2);
    eyes(ctx, look * 5, 1, 5, 3.6, look);
    blob(ctx, look * 12, 7, 3, 2.5, INK, 1);
  } else if (id === 'luna') {
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 8, -10); ctx.lineTo(sd * 14, -22); ctx.lineTo(sd * 15, -8); ctx.fillStyle = '#6a4ab8'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke(); }
    blob(ctx, -15, 4, 6, 11, '#6a4ab8', 2.5); blob(ctx, 15, 4, 6, 11, '#6a4ab8', 2.5);
    blob(ctx, 0, 2, 16, 17, '#8a6ad8');
    blob(ctx, 0, 8, 10, 9, '#e8dcff', 2);
    ctx.fillStyle = '#ffd84a';
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 6 + look * 2, -4, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke(); }
    eyes(ctx, look * 2, -4, 6, 4.2, look);
    ctx.beginPath(); ctx.moveTo(-3 + look * 2, 2); ctx.lineTo(3 + look * 2, 2); ctx.lineTo(look * 2, 7); ctx.closePath(); ctx.fillStyle = '#ffa630'; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
  } else if (id === 'fizz') {
    blob(ctx, 0, 5, 18, 14, '#4fc26a');
    blob(ctx, 0, 9, 11, 8, '#c8f0a0', 2);
    blob(ctx, -8, -8, 7, 7, '#4fc26a', 2.5); blob(ctx, 8, -8, 7, 7, '#4fc26a', 2.5);
    eyes(ctx, look * 1.5, -8, 8, 4.5, look);
    ctx.beginPath(); ctx.arc(look * 2, 4, 8, 0.2, Math.PI - 0.2); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    // wizard hat
    ctx.beginPath(); ctx.moveTo(-12, -13); ctx.lineTo(12, -13); ctx.lineTo(3, -34); ctx.closePath(); ctx.fillStyle = '#3a4ad8'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(-1, -21, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(4, -27, 1.6, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'clank') {
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, -28); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -29, 4, 0, Math.PI * 2); ctx.fillStyle = `hsl(${50 + Math.sin(t * 6) * 10},100%,${60 + Math.sin(t * 6) * 15}%)`; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-17, -18, 34, 34, 7); ctx.fillStyle = '#9aa6b8'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-12 + look * 2, -13, 24, 15, 4); ctx.fillStyle = '#1a3a4a'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#6affe0';
    ctx.fillRect(-7 + look * 3, -9, 4, 5); ctx.fillRect(3 + look * 3, -9, 4, 5);
    ctx.fillRect(-4 + look * 3, -2, 8, 1.6);
    blob(ctx, -21, 2, 4, 7, '#7a8698', 2); blob(ctx, 21, 2, 4, 7, '#7a8698', 2);
    ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(-8, 9, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5aff7a'; ctx.beginPath(); ctx.arc(0, 9, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'ruby') {
    ctx.save(); ctx.rotate(Math.sin(t * 5) * 0.2);
    ctx.beginPath(); ctx.ellipse(-look * 18, 8, 13, 6, -look * 0.5, 0, Math.PI * 2); ctx.fillStyle = '#ff7a2e'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-look * 27, 6, 5, 4, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
    ctx.restore();
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 5, -12); ctx.lineTo(sd * 13, -26); ctx.lineTo(sd * 15, -6); ctx.fillStyle = '#ff7a2e'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke(); }
    blob(ctx, 0, 2, 16, 16, '#ff7a2e');
    ctx.beginPath(); ctx.moveTo(-10 + look * 4, 2); ctx.quadraticCurveTo(look * 6, 22, 10 + look * 4, 2); ctx.quadraticCurveTo(look * 4, 8, -10 + look * 4, 2); ctx.fillStyle = '#fff4e8'; ctx.fill();
    eyes(ctx, look * 3, -3, 6, 3.8, look);
    blob(ctx, look * 6, 6, 2.6, 2, INK, 1);
  } else {
    ctx.save(); ctx.rotate(Math.sin(t * 2) * 0.08);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 10 : 22; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + 2); }
    ctx.closePath(); ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
    eyes(ctx, look * 2, 0, 5, 3.6, look);
    ctx.beginPath(); ctx.arc(look * 2, 5, 4, 0.2, Math.PI - 0.2); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#ff9ab8'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(-8, 5, 2.5, 0, 7); ctx.arc(8, 5, 2.5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- run types
type EKind = 'blob' | 'bat' | 'beetle' | 'ghost' | 'golem' | 'boss';
interface Enemy { x: number; y: number; vx: number; vy: number; hp: number; max: number; kind: EKind; r: number; sp: number; dmg: number; xp: number;
  elite: boolean; flash: number; slow: number; hitAt: Partial<Record<WId, number>>; dead: boolean; ph: number; shoot: number; dash: number }
interface Proj { x: number; y: number; vx: number; vy: number; r: number; dmg: number; pierce: number; life: number; w: WId; hits: Set<Enemy>; t: number; back?: boolean; ang: number }
interface Area { x: number; y: number; r: number; dmg: number; life: number; max: number; tick: number; w: WId; delay: number }
interface Gem { x: number; y: number; v: number; kind: 'gem' | 'gold' | 'heart' | 'chest' | 'bomb'; pull: boolean }
interface Bullet { x: number; y: number; vx: number; vy: number; r: number; dmg: number; life: number }
interface Txt { x: number; y: number; s: string; life: number; c: string }
interface Bolt { pts: [number, number][]; life: number }
interface Part { x: number; y: number; vx: number; vy: number; life: number; c: string; r: number }

interface Run {
  stage: StageDef; hero: HeroDef; t: number;
  x: number; y: number; face: number; dx: number; dy: number; moving: boolean;
  hp: number; maxHp: number; invuln: number; level: number; xp: number; need: number;
  weapons: { id: WId; lvl: number; cd: number }[]; passives: { id: PId; lvl: number }[];
  enemies: Enemy[]; projs: Proj[]; areas: Area[]; gems: Gem[]; bullets: Bullet[]; txts: Txt[]; bolts: Bolt[]; parts: Part[];
  kills: number; gold: number; spawnAcc: number; nextElite: number; nextSwarm: number; boss: Enemy | null; bossSpawned: boolean;
  rerolls: number; revives: number; /** The fireflies help once a night, past the middle of it. */ rescued?: boolean; pendingLevels: number; dropT: number; won: boolean; shake: number; bubbleAng: number; frostTick: number;
}

// ---------------------------------------------------------------- the game
const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Moonlight Mayhem';
    const save = loadSave();
    const sfx = makeSfx(save);
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };

    root.innerHTML = `<div class="mm">
      <canvas class="mm-cv"></canvas>
      <div class="mm-top"><button class="mm-btn" data-a="pause" title="Pause">⏸</button><button class="mm-btn" data-a="mute" title="Sound"></button></div>
      <div class="mm-ov" data-ov><div class="mm-panel" data-panel></div></div>
      <div class="mm-toast" data-toast hidden></div>
    </div>`;
    const wrap = root.firstElementChild as HTMLElement;
    const cv = wrap.querySelector('canvas')!;
    const ctx = cv.getContext('2d')!;
    const ov = wrap.querySelector<HTMLElement>('[data-ov]')!;
    const panel = wrap.querySelector<HTMLElement>('[data-panel]')!;
    const toastEl = wrap.querySelector<HTMLElement>('[data-toast]')!;
    const muteBtn = wrap.querySelector<HTMLElement>('[data-a="mute"]')!;
    const pauseBtn = wrap.querySelector<HTMLElement>('[data-a="pause"]')!;
    muteBtn.textContent = save.muted ? '🔇' : '🔊';

    let W = 0, H = 0, dpr = 1, zoom = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = wrap.clientWidth; H = wrap.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      zoom = Math.max(0.6, Math.min(1.3, Math.min(W, H) / 640));
    };
    const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

    let mode: 'title' | 'play' | 'choose' | 'pause' | 'over' = 'title';
    let tab: 'heroes' | 'stages' | 'shop' | 'quests' = 'heroes';
    let run: Run | null = null;
    let toastT = 0;
    const toast = (s: string) => { toastEl.textContent = s; toastEl.hidden = false; toastEl.style.opacity = '1'; toastT = 2.6; };

    // ---------- friends
    // Heroes share the night: everyone fights their own monsters, side by side you all hit 25% harder, and beating
    // monsters sends friends hearts and bombs. Starting late puts you next to a friend.
    let gifts = 0, buddy = false;
    const friends = together<Seen>(root, { game: GAME_ID, unit: ' 💀' });
    friends.listen('go', () => { if (mode === 'title' || mode === 'over') startRun(); });
    friends.listen('gift', (from) => {
      if (!run) return;
      run.gems.push({ x: run.x + 60, y: run.y, v: 1, kind: Math.random() < 0.6 ? 'heart' : 'bomb', pull: false });
      toast(`🎁 A present from ${from.name}!`);
    });
    function meetFriends(r: Run) {
      const all = friends.others().filter((o) => o.view);
      buddy = all.some((o) => Math.hypot(o.view!.x - r.x, o.view!.y - r.y) < SIDE_BY_SIDE);
      friends.score(r.kills);
      friends.share({ x: Math.round(r.x), y: Math.round(r.y), f: r.face, m: r.moving && mode === 'play' ? 1 : 0, h: r.hero.id });
      if (friends.count > 1 && r.kills >= gifts + GIFT_EVERY) { gifts = r.kills; friends.send('gift'); }
    }
    function drawFriends(r: Run, t: number) {
      const hw = W / 2 / zoom, hh = H / 2 / zoom;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v) continue;
        const dx = v.x - r.x, dy = v.y - r.y;
        if (Math.abs(dx) < hw + 30 && Math.abs(dy) < hh + 30) {
          ctx.save(); ctx.globalAlpha = 0.85;
          drawHero(ctx, HEROES.find((h) => h.id === v.h)?.id ?? HEROES[0].id, v.x, v.y, 1, t + o.id, v.f < 0 ? -1 : 1, v.m > 0.5);
          ctx.restore();
          nameTag(ctx, o, v.x, v.y - 40, 13);
        } else {
          // an arrow at the edge of the screen shows the way to them
          const k = Math.min((hw - 50) / (Math.abs(dx) || 1), (hh - 90) / (Math.abs(dy) || 1)), x = r.x + dx * k, y = r.y + dy * k;
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(dy, dx));
          ctx.fillStyle = o.color; ctx.strokeStyle = INK; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
          nameTag(ctx, o, x, y - 14, 12);
        }
      }
    }

    // ---------- stats
    const passiveLvl = (r: Run, id: PId) => r.passives.find((p) => p.id === id)?.lvl ?? 0;
    const mlv = (id: MId) => save.meta[id] ?? 0;
    const might = (r: Run) => (buddy ? 1.25 : 1) * r.hero.might * (1 + 0.12 * passiveLvl(r, 'might') + 0.06 * mlv('might'));
    const area = (r: Run) => r.hero.area * (1 + 0.12 * passiveLvl(r, 'growth'));
    const cdMul = (r: Run) => Math.max(0.4, 1 - 0.07 * passiveLvl(r, 'clock') - 0.03 * mlv('cooldown'));
    const speed = (r: Run) => 165 * r.hero.speed * (1 + 0.08 * passiveLvl(r, 'boots') + 0.04 * mlv('speed'));
    const magnet = (r: Run) => 70 * (1 + 0.35 * passiveLvl(r, 'magnet') + 0.15 * mlv('magnet'));
    const armor = (r: Run) => r.hero.armor + passiveLvl(r, 'shell') + mlv('armor');
    const greed = (r: Run) => 1 + 0.2 * passiveLvl(r, 'clover') + 0.12 * mlv('greed');
    const xpNeed = (lvl: number) => Math.round(6 + lvl * 7 + Math.pow(lvl, 1.6));

    function startRun() {
      const pals = friends.others();
      if (!pals.some((o) => o.playing)) friends.send('go');
      friends.playing(true);
      gifts = 0; buddy = false;
      const hero = HEROES.find((h) => h.id === save.hero)!;
      const stage = STAGES.find((s) => s.id === save.stage)!;
      const maxHp = hero.hp + 12 * mlv('hp');
      run = {
        stage, hero, t: 0, x: 0, y: 0, face: 1, dx: 0, dy: 0, moving: false,
        hp: maxHp, maxHp, invuln: 0, level: 1, xp: 0, need: xpNeed(1),
        weapons: [{ id: hero.weapon, lvl: 1, cd: 0.5 }], passives: [],
        enemies: [], projs: [], areas: [], gems: [], bullets: [], txts: [], bolts: [], parts: [],
        kills: 0, gold: 0, spawnAcc: 4, nextElite: 75, nextSwarm: 140, boss: null, bossSpawned: false,
        rerolls: mlv('reroll'), revives: mlv('revive'), pendingLevels: 0, dropT: 0, won: false, shake: 0, bubbleAng: 0, frostTick: 0,
      };
      const pal = friends.others().find((o) => o.view)?.view;
      if (pal) { run.x = pal.x + 40; run.y = pal.y + 20; }
      save.totals.runs++; persist();
      if (takeBoost('life')) run.revives++;
      if (takeBoost('reroll')) run.rerolls += 3;
      recordStat(GAME_ID, 'Nights played');
      hideOv(); mode = 'play'; pauseBtn.hidden = false;
    }

    // ---------- keeping a night you're in the middle of
    type Kept = Omit<Run, 'stage' | 'hero' | 'projs' | 'txts' | 'bolts' | 'parts'> & { stage: StageId; hero: HeroId };
    const remember = () => {
      if (!run) return;
      const { projs: _p, txts: _t, bolts: _b, parts: _q, ...rest } = run; // shots and sparkles are gone in a second anyway
      keepRun(GAME_ID, `${run.hero.name}, ${fmt(run.t)}, level ${run.level}`, { ...rest, stage: run.stage.id, hero: run.hero.id } satisfies Kept);
    };
    function keepGoing() {
      const k = keptRun<Kept>(GAME_ID);
      const hero = HEROES.find((h) => h.id === k?.hero), stage = STAGES.find((s) => s.id === k?.stage);
      if (!k || !hero || !stage) return title();
      run = { ...k, hero, stage, projs: [], txts: [], bolts: [], parts: [] };
      run.invuln = Math.max(run.invuln, 2);
      friends.playing(true);
      gifts = run.kills; buddy = false;
      hideOv(); mode = 'play'; pauseBtn.hidden = false;
      togglePause();
    }

    // ---------- spawning
    const EDEF: Record<EKind, { hp: number; sp: number; r: number; dmg: number; xp: number }> = {
      blob: { hp: 9, sp: 62, r: 13, dmg: 8, xp: 1 },
      bat: { hp: 6, sp: 95, r: 10, dmg: 6, xp: 1 },
      beetle: { hp: 32, sp: 42, r: 15, dmg: 12, xp: 3 },
      ghost: { hp: 20, sp: 70, r: 13, dmg: 10, xp: 2 },
      golem: { hp: 110, sp: 36, r: 24, dmg: 20, xp: 8 },
      boss: { hp: 5200, sp: 60, r: 52, dmg: 30, xp: 0 },
    };
    function spawn(r: Run, kind: EKind, x?: number, y?: number, elite = false) {
      const d = EDEF[kind];
      if (x === undefined || y === undefined) {
        const a = Math.random() * Math.PI * 2, dist = Math.max(W, H) / 2 / zoom + 50;
        x = r.x + Math.cos(a) * dist; y = r.y + Math.sin(a) * dist;
      }
      const scale = r.stage.hp * (1 + r.t / 110) * (elite ? 9 : 1);
      const e: Enemy = { x, y, vx: 0, vy: 0, hp: d.hp * scale, max: d.hp * scale, kind, r: d.r * (elite ? 1.6 : 1), sp: d.sp * (elite ? 0.9 : 1) * (1 + r.t / 1500),
        dmg: d.dmg * (1 + r.t / 400) * (elite ? 1.5 : 1), xp: d.xp * (elite ? 10 : 1), elite, flash: 0, slow: 0, hitAt: {}, dead: false, ph: Math.random() * 7, shoot: 3, dash: 0 };
      if (kind === 'boss') { e.hp = e.max = d.hp * r.stage.hp; e.sp = d.sp; e.dmg = d.dmg * r.stage.hp; }
      r.enemies.push(e);
      return e;
    }
    function spawner(r: Run, dt: number) {
      if (r.bossSpawned) {
        r.spawnAcc += dt * 1.5;
      } else {
        r.spawnAcc += dt * Math.min(22, 1.3 + r.t / 22 + Math.pow(r.t / 100, 2));
      }
      const pool: EKind[] = ['blob'];
      if (r.t > 40) pool.push('bat');
      if (r.t > 110) pool.push('beetle');
      if (r.t > 200) pool.push('ghost', 'bat');
      if (r.t > 320) pool.push('golem', 'beetle');
      if (r.t > 450) pool.push('golem', 'ghost');
      while (r.spawnAcc >= 1 && r.enemies.length < 380) {
        r.spawnAcc -= 1;
        spawn(r, pool[(Math.random() * pool.length) | 0]);
      }
      if (r.spawnAcc > 5) r.spawnAcc = 5;
      if (r.t >= r.nextElite && !r.bossSpawned) {
        r.nextElite += advanced() ? 40 : 70;
        spawn(r, r.t > 300 ? 'golem' : r.t > 150 ? 'beetle' : 'blob', undefined, undefined, true);
        toast('⭐ A big one is coming! Beat it for a treasure chest.');
      }
      if (r.t >= r.nextSwarm && !r.bossSpawned) {
        r.nextSwarm += 150;
        const kind: EKind = r.t > 400 ? 'ghost' : 'bat';
        const n = 26 + Math.floor(r.t / 25);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2, d = Math.hypot(W, H) / 2 / zoom + 30;
          spawn(r, kind, r.x + Math.cos(a) * d, r.y + Math.sin(a) * d);
        }
        toast('🦇 A swarm surrounds you!');
      }
      if (r.t >= RUN_TIME && !r.bossSpawned) {
        r.bossSpawned = true;
        r.boss = spawn(r, 'boss');
        sfx.boss(); r.shake = 0.8;
        toast(`👑 ${r.stage.boss} is here!`);
      }
    }

    // ---------- weapons
    function nearest(r: Run, x: number, y: number, max = 1e9, skip?: Set<Enemy>) {
      let best: Enemy | null = null, bd = max * max;
      for (const e of r.enemies) {
        if (e.dead || skip?.has(e)) continue;
        const d = (e.x - x) ** 2 + (e.y - y) ** 2;
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }
    function hurt(r: Run, e: Enemy, dmg: number, kx = 0, ky = 0) {
      if (e.dead) return;
      if (modOn('mega')) dmg *= 4;
      const crit = Math.random() < 0.05;
      const d = Math.round(dmg * (crit ? 2 : 1) * (0.9 + Math.random() * 0.2));
      e.hp -= d; e.flash = 0.12;
      if (e.kind !== 'boss') { const k = e.elite ? 0.3 : 1; e.vx += kx * k; e.vy += ky * k; }
      if (r.txts.length < 60) r.txts.push({ x: e.x + (Math.random() - 0.5) * 10, y: e.y - e.r, s: String(d), life: 0.6, c: crit ? '#ffd84a' : '#fff' });
      sfx.hit();
      if (e.hp <= 0) kill(r, e);
    }
    function kill(r: Run, e: Enemy) {
      e.dead = true; r.kills++; gameEvent('ko');
      for (let i = 0; i < (e.kind === 'boss' ? 40 : 6); i++) {
        const a = Math.random() * 7, s = 40 + Math.random() * 120;
        r.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, c: enemyColor(e.kind, r.stage), r: 3 + Math.random() * 3 });
      }
      if (e.kind === 'boss') {
        gameEvent('win');
        r.boss = null; r.won = true; r.invuln = 99;
        for (let i = 0; i < 30; i++) r.gems.push({ x: e.x + (Math.random() - 0.5) * 120, y: e.y + (Math.random() - 0.5) * 120, v: 10, kind: 'gold', pull: false });
        setTimeout(() => endRun(true), 1800);
        return;
      }
      if (e.elite) { r.gems.push({ x: e.x, y: e.y, v: 1, kind: 'chest', pull: false }); }
      r.gems.push({ x: e.x, y: e.y, v: e.xp, kind: 'gem', pull: false });
      const roll = Math.random();
      if (roll < 0.05) r.gems.push({ x: e.x + 8, y: e.y, v: 1 + ((Math.random() * 3) | 0), kind: 'gold', pull: false });
      else if (roll < 0.058) r.gems.push({ x: e.x, y: e.y + 8, v: 1, kind: 'heart', pull: false });
      else if (roll < 0.061) r.gems.push({ x: e.x, y: e.y + 8, v: 1, kind: 'bomb', pull: false });
      // too many gems lying around: fold far ones together
      if (r.gems.length > 420) {
        let big: Gem | null = null;
        r.gems = r.gems.filter((g) => {
          if (g.kind !== 'gem' || (g.x - r.x) ** 2 + (g.y - r.y) ** 2 < 600 ** 2) return true;
          if (!big) { big = g; return true; }
          big.v += g.v; return false;
        });
      }
    }
    function fire(r: Run, w: { id: WId; lvl: number; cd: number }) {
      const L = w.lvl, m = might(r), ar = area(r);
      switch (w.id) {
        case 'thorns': {
          const n = (6 + L * 2) * (L > W_MAX ? 2.5 : 1) | 0, off = Math.random();
          for (let i = 0; i < n; i++) {
            const a = ((i + off) / n) * Math.PI * 2;
            r.projs.push({ x: r.x, y: r.y, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, r: 7 * ar, dmg: (8 + 3 * L) * m, pierce: L > W_MAX ? 99 : 1 + Math.floor(L / 3), life: 0.55 + 0.04 * L, w: 'thorns', hits: new Set(), t: 0, ang: a });
          }
          return 1.5 - 0.08 * L;
        }
        case 'seed': {
          const n = 1 + Math.floor(L / 2) + (L > W_MAX ? 5 : 0);
          const tgt = nearest(r, r.x, r.y, 520);
          const base = tgt ? Math.atan2(tgt.y - r.y, tgt.x - r.x) : (r.face > 0 ? 0 : Math.PI);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.16;
            r.projs.push({ x: r.x, y: r.y, vx: Math.cos(a) * 480, vy: Math.sin(a) * 480, r: 7 * ar, dmg: (11 + 4 * L) * m, pierce: L >= 5 ? 2 : 1, life: 1.2, w: 'seed', hits: new Set(), t: 0, ang: a });
          }
          return 0.85 - 0.05 * L;
        }
        case 'boomer': {
          const n = L > W_MAX ? 8 : 1 + Math.floor((L - 1) / 2);
          const tgt = nearest(r, r.x, r.y, 450);
          const base = tgt ? Math.atan2(tgt.y - r.y, tgt.x - r.x) : (r.face > 0 ? 0 : Math.PI);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * (L > W_MAX ? Math.PI / 4 : 0.7);
            r.projs.push({ x: r.x, y: r.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, r: 15 * ar, dmg: (15 + 5 * L) * m, pierce: 999, life: 2.2, w: 'boomer', hits: new Set(), t: 0, ang: 0 });
          }
          return 1.7 - 0.1 * L;
        }
        case 'zap': {
          let from: [number, number] = [r.x, r.y];
          const hit = new Set<Enemy>();
          const pts: [number, number][] = [from];
          const jumps = L > W_MAX ? 20 : 2 + L;
          for (let i = 0; i < jumps; i++) {
            const e = nearest(r, from[0], from[1], i === 0 ? 380 : 200 * ar, hit);
            if (!e) break;
            hit.add(e); pts.push([e.x, e.y]);
            hurt(r, e, (16 + 6 * L) * m);
            from = [e.x, e.y];
          }
          if (pts.length > 1) { r.bolts.push({ pts, life: 0.22 }); sfx.zap(); }
          return 1.5 - 0.1 * L;
        }
        case 'fire': {
          r.areas.push({ x: r.x + (Math.random() - 0.5) * 10, y: r.y + 10, r: (24 + 3 * L) * ar * (L > W_MAX ? 1.7 : 1), dmg: (6 + 2.5 * L) * m * (L > W_MAX ? 2 : 1), life: 1.8 + 0.3 * L, max: 1.8 + 0.3 * L, tick: 0, w: 'fire', delay: 0 });
          return 0.32;
        }
        case 'stars': {
          const n = 1 + Math.floor(L / 2) + (L > W_MAX ? 6 : 0);
          for (let i = 0; i < n; i++) {
            const pool = r.enemies.filter((e) => !e.dead && Math.abs(e.x - r.x) < W / 2 / zoom && Math.abs(e.y - r.y) < H / 2 / zoom);
            const e = pool[(Math.random() * pool.length) | 0];
            const x = e ? e.x : r.x + (Math.random() - 0.5) * 300, y = e ? e.y : r.y + (Math.random() - 0.5) * 300;
            r.areas.push({ x, y, r: (46 + 4 * L) * ar, dmg: (28 + 11 * L) * m, life: 0.35, max: 0.35, tick: 0, w: 'stars', delay: 0.45 + i * 0.12 });
          }
          return 1.9 - 0.12 * L;
        }
        default: return 1; // bubbles and frost work all the time
      }
    }

    // ---------- level ups
    interface Choice { kind: 'w' | 'p' | 'gold' | 'heal'; id?: WId | PId; lvl: number; icon: string; name: string; desc: string }
    function makeChoices(r: Run): Choice[] {
      const opts: Choice[] = [];
      if (advanced()) for (const w of r.weapons) if (w.lvl === W_MAX) opts.push({ kind: 'w', id: w.id, lvl: W_MAX + 1, icon: `🌟${WEAPONS[w.id].icon}`, name: `SUPER: ${SUPER[w.id].name}`, desc: SUPER[w.id].desc });
      for (const w of r.weapons) if (w.lvl < W_MAX) opts.push({ kind: 'w', id: w.id, lvl: w.lvl + 1, icon: WEAPONS[w.id].icon, name: WEAPONS[w.id].name, desc: wLevelText(w.id, w.lvl + 1) });
      if (r.weapons.length < 5) for (const id of save.unlockedW) if (!r.weapons.some((w) => w.id === id)) opts.push({ kind: 'w', id, lvl: 1, icon: WEAPONS[id].icon, name: WEAPONS[id].name, desc: WEAPONS[id].desc });
      for (const p of r.passives) if (p.lvl < P_MAX) opts.push({ kind: 'p', id: p.id, lvl: p.lvl + 1, icon: PASSIVES[p.id].icon, name: PASSIVES[p.id].name, desc: PASSIVES[p.id].desc });
      if (r.passives.length < 5) for (const id of Object.keys(PASSIVES) as PId[]) if (!r.passives.some((p) => p.id === id)) opts.push({ kind: 'p', id, lvl: 1, icon: PASSIVES[id].icon, name: PASSIVES[id].name, desc: PASSIVES[id].desc });
      const out: Choice[] = [];
      while (out.length < 3 && opts.length) out.push(opts.splice((Math.random() * opts.length) | 0, 1)[0]);
      if (out.length < 3) out.push({ kind: 'gold', lvl: 0, icon: '💰', name: 'Bag of gold', desc: '+25 gold' });
      if (out.length < 3) out.push({ kind: 'heal', lvl: 0, icon: '🍗', name: 'Snack', desc: 'Heal 40 health' });
      return out;
    }
    function wLevelText(id: WId, l: number): string {
      const t: Record<WId, string> = {
        thorns: l % 3 === 0 ? 'More spikes, and they go through one more monster' : 'More spikes and more damage',
        seed: l % 2 === 0 ? 'One more seed each shot' : l === 5 ? 'Seeds go through 2 monsters' : 'More damage, faster',
        boomer: l % 2 === 1 ? 'One more boomerang' : 'More damage, faster',
        zap: 'Jumps to one more monster, more damage',
        bubbles: 'One more bubble, more damage',
        fire: 'Bigger, hotter, longer puddles',
        frost: 'Bigger ring, more damage, more slow',
        stars: l % 2 === 0 ? 'One more star' : 'Bigger, stronger stars',
      };
      return t[id];
    }
    function apply(r: Run, c: Choice) {
      if (c.kind === 'w') {
        const w = r.weapons.find((x) => x.id === c.id);
        if (w) w.lvl++; else r.weapons.push({ id: c.id as WId, lvl: 1, cd: 0.2 });
      } else if (c.kind === 'p') {
        const p = r.passives.find((x) => x.id === c.id);
        if (p) p.lvl++; else r.passives.push({ id: c.id as PId, lvl: 1 });
        if (c.id === 'heart') { r.maxHp += 25; r.hp = Math.min(r.maxHp, r.hp + 25); }
      } else if (c.kind === 'gold') { r.gold += 25; }
      else { r.hp = Math.min(r.maxHp, r.hp + 40); }
    }
    let choices: Choice[] = [];
    let chestMode = false;
    function showChoices(r: Run, chest = false) {
      mode = 'choose'; chestMode = chest;
      choices = makeChoices(r);
      const body = choices.map((c, i) => `<button class="mm-choice" data-pick="${i}"><span class="ic">${c.icon}</span><span><b>${c.name}</b>${c.kind === 'w' || c.kind === 'p' ? (c.lvl === 1 ? '<span class="new">NEW!</span>' : ` <small style="display:inline">level ${c.lvl}</small>`) : ''}<small>${c.desc}</small></span></button>`).join('');
      showOv(`<h2>${chest ? '🎁 Treasure chest!' : `⭐ Level ${r.level}!`}</h2><p>${chest ? 'Pick a prize.' : 'Pick a power. (Keys 1, 2, 3)'}</p>
        <div class="mm-choices">${body}</div>
        ${r.rerolls > 0 ? `<button class="mm-big alt" data-a="reroll">🎲 Reroll (${r.rerolls} left)</button>` : ''}`);
      setTimeout(() => panel.querySelector<HTMLElement>('.mm-choice')?.focus(), 30);
    }
    function pick(i: number) {
      if (!run || mode !== 'choose' || !choices[i]) return;
      apply(run, choices[i]);
      sfx.coin();
      if (!chestMode && run.pendingLevels > 0) { run.pendingLevels--; run.level++; showChoices(run); return; }
      hideOv(); mode = 'play';
    }

    // ---------- end of a run
    function endRun(won: boolean) {
      const r = run;
      if (!r || mode === 'over') return;
      roundOver(won);
      mode = 'over';
      dropRun(GAME_ID);
      friends.playing(false);
      const survived = Math.floor(Math.min(r.t, RUN_TIME));
      const bonus = Math.floor(survived / 60) * 10 + (won ? 250 * r.stage.hp : 0);
      const earned = Math.round(r.gold * greed(r)) + bonus;
      save.coins += earned;
      const T = save.totals;
      T.kills += r.kills; T.gold += earned; T.best = Math.max(T.best, survived); T.bestLevel = Math.max(T.bestLevel, r.level);
      if (won) { T.wins[r.stage.id] = (T.wins[r.stage.id] ?? 0) + 1; T.bosses++; }
      persist();
      recordStat(GAME_ID, 'Monsters defeated', r.kills);
      recordBest(GAME_ID, 'Best level', r.level);
      recordBest(GAME_ID, 'Longest night (seconds)', survived);
      if (won) recordStat(GAME_ID, 'Bosses beaten');
      if (won) sfx.win(); else sfx.lose();
      const next = STAGES.find((s) => s.needs === r.stage.id);
      const questReady = QUESTS.filter((q) => !save.claimed.includes(q.id) && q.val(save.totals, save) >= q.goal).length;
      showOv(`<h2>${won ? `🎉 You beat ${r.stage.boss}!` : '💫 The night got you!'}</h2>
        ${won && next && (save.totals.wins[r.stage.id] ?? 0) === 1 ? `<p>🔓 <b>${next.name}</b> is open now!</p>` : ''}
        <div class="mm-stats">
          <span>Time</span><b>${fmt(survived)}</b>
          <span>Level</span><b>${r.level}</b>
          <span>Monsters</span><b>${r.kills.toLocaleString()}</b>
          <span>Gold picked up</span><b>${Math.round(r.gold * greed(r))}</b>
          <span>Time bonus${won ? ' + win' : ''}</span><b>${bonus}</b>
          <span>Total gold</span><b>🪙 ${save.coins.toLocaleString()}</b>
        </div>
        ${questReady ? `<p>📜 <b>${questReady} quest${questReady > 1 ? 's' : ''}</b> ready to claim!</p>` : ''}
        <button class="mm-big" data-a="again">▶ Play again</button><button class="mm-big alt" data-a="title">🏠 Camp</button>`);
      run = null; pauseBtn.hidden = true;
    }
    const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

    // ---------- menus
    function showOv(html: string) { panel.innerHTML = html; ov.classList.add('show'); }
    function hideOv() { ov.classList.remove('show'); }
    const portraits: HTMLCanvasElement[] = [];
    function title() {
      mode = 'title'; pauseBtn.hidden = true;
      const tabs = `<div class="mm-tabs">${(['heroes', 'stages', 'shop', 'quests'] as const).map((k) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${{ heroes: '🦔 Heroes', stages: '🗺️ Places', shop: '⬆️ Upgrades', quests: '📜 Quests' }[k]}${k === 'quests' && QUESTS.some((q) => !save.claimed.includes(q.id) && q.val(save.totals, save) >= q.goal) ? ' ❗' : ''}</button>`).join('')}</div>`;
      let body = '';
      if (tab === 'heroes') {
        body = `<div class="mm-grid">${HEROES.map((h) => {
          const owned = save.heroes.includes(h.id);
          return `<button class="mm-card ${save.hero === h.id ? 'on' : ''} ${owned ? '' : 'locked'}" data-hero="${h.id}"><canvas width="144" height="144" data-portrait="${h.id}"></canvas><b>${h.name}</b><small>${h.desc}</small>
            ${owned ? (save.hero === h.id ? '<span class="mm-cost">✔ Picked</span>' : '<span class="mm-cost">Pick</span>') : h.cost < 0 ? '<span class="mm-cost">🔒 Quest</span>' : `<span class="mm-cost">🪙 ${h.cost}</span>`}</button>`;
        }).join('')}</div>`;
      } else if (tab === 'stages') {
        body = `<div class="mm-grid">${STAGES.map((s) => {
          const open = !s.needs || (save.totals.wins[s.needs] ?? 0) > 0;
          return `<button class="mm-card ${save.stage === s.id ? 'on' : ''} ${open ? '' : 'locked'}" data-stage="${s.id}" style="background:linear-gradient(${s.grass[0]},${s.grass[1]})"><b>${open ? '' : '🔒 '}${s.name}</b>
            <small>Boss: ${s.boss}</small><small>Monsters ×${s.hp} health</small><small>${(save.totals.wins[s.id] ?? 0) ? `🏆 Beaten ${save.totals.wins[s.id]}×` : open ? 'Not beaten yet' : `Beat ${STAGES.find((x) => x.id === s.needs)!.name} first`}</small></button>`;
        }).join('')}</div>`;
      } else if (tab === 'shop') {
        body = `<p>Forever upgrades help every hero, every night.</p><div class="mm-grid">${META.map((m) => {
          const l = mlv(m.id), maxed = l >= m.max;
          return `<button class="mm-card" data-meta="${m.id}"><span style="font-size:34px">${m.icon}</span><b>${m.name}</b><small>${m.desc}</small>
            <span class="mm-pips">${Array.from({ length: m.max }, (_, i) => `<i class="${i < l ? 'f' : ''}"></i>`).join('')}</span>
            <span class="mm-cost">${maxed ? 'MAX' : `🪙 ${metaCost(m.base, l)}`}</span></button>`;
        }).join('')}</div>`;
      } else {
        body = QUESTS.map((q) => {
          const v = Math.min(q.goal, q.val(save.totals, save)), done = save.claimed.includes(q.id), ready = !done && v >= q.goal;
          return `<div class="mm-quest ${done ? 'done' : ''}"><div class="q"><b>${q.name}</b><br><small>Reward 🪙 ${q.reward}${q.unlock ? ' + unlock' : ''}</small>
            <div class="mm-bar"><i style="width:${(v / q.goal) * 100}%"></i></div></div>${done ? '✅' : ready ? `<button data-claim="${q.id}">Claim!</button>` : `<small>${v.toLocaleString()}/${q.goal.toLocaleString()}</small>`}</div>`;
        }).join('');
      }
      const kept = keptNote(GAME_ID);
      const st = STAGES.find((s) => s.id === save.stage)!, he = HEROES.find((h) => h.id === save.hero)!;
      showOv(`<h1>🌙 Moonlight Mayhem</h1><p>Survive the night! Your weapons fire by themselves. Beat the boss at <b>10:00</b>.</p>
        ${kept ? `<div><button class="mm-big" data-a="keep">▶ Keep going<br><small>${kept}</small></button></div>` : ''}<span class="mm-coins">🪙 ${save.coins.toLocaleString()}</span>${tabs}${body}
        <div><button class="mm-big${kept ? ' alt' : ''}" data-a="start">▶ Play as ${he.name} in ${st.name}</button></div>`);
      portraits.length = 0;
      panel.querySelectorAll<HTMLCanvasElement>('[data-portrait]').forEach((c) => portraits.push(c));
    }

    // ---------- update
    let keys = new Set<string>();
    let joy: { id: number; sx: number; sy: number; x: number; y: number } | null = null;
    function update(r: Run, dt: number) {
      r.t += dt;
      // input
      let dx = 0, dy = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
      if (joy) { const jx = joy.x - joy.sx, jy = joy.y - joy.sy, l = Math.hypot(jx, jy); if (l > 8) { dx = jx / Math.max(l, 40); dy = jy / Math.max(l, 40); } }
      const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      r.moving = l > 0.1;
      const sp = speed(r);
      r.x += dx * sp * dt; r.y += dy * sp * dt;
      if (Math.abs(dx) > 0.1) r.face = Math.sign(dx);
      r.invuln = Math.max(0, r.invuln - dt);
      r.hp = Math.min(r.maxHp, r.hp + 0.25 * mlv('regen') * dt);
      r.shake = Math.max(0, r.shake - dt);

      spawner(r, dt);

      // weapons
      const cm = cdMul(r);
      for (const w of r.weapons) {
        w.cd -= dt;
        if (w.cd <= 0) w.cd = fire(r, w) * cm * (modOn('quick') ? 0.45 : 1);
      }
      const m = might(r), ar = area(r);
      const bub = r.weapons.find((w) => w.id === 'bubbles');
      r.bubbleAng += dt * (2.4 + (bub?.lvl ?? 0) * 0.15);
      const bubbles: [number, number][] = [];
      if (bub) {
        const n = Math.min(8, 2 + bub.lvl), rad = (78 + bub.lvl * 4) * ar;
        if (bub.lvl > W_MAX) for (let i = 0; i < 12; i++) { const a = -r.bubbleAng * 0.7 + (i / 12) * Math.PI * 2; bubbles.push([r.x + Math.cos(a) * rad * 1.7, r.y + Math.sin(a) * rad * 1.7]); }
        for (let i = 0; i < n; i++) { const a = r.bubbleAng + (i / n) * Math.PI * 2; bubbles.push([r.x + Math.cos(a) * rad, r.y + Math.sin(a) * rad]); }
      }
      const fro = r.weapons.find((w) => w.id === 'frost');
      const frostR = fro ? (70 + 12 * fro.lvl) * ar * (fro.lvl > W_MAX ? 1.7 : 1) : 0;
      r.frostTick -= dt;
      const frostNow = fro && r.frostTick <= 0;
      if (frostNow) r.frostTick = 0.5;

      // enemies
      const grid = new Map<number, Enemy[]>();
      for (const e of r.enemies) {
        const k = Math.floor(e.x / 48) * 73856093 ^ Math.floor(e.y / 48) * 19349663;
        let b = grid.get(k); if (!b) grid.set(k, (b = [])); b.push(e);
      }
      for (const e of r.enemies) {
        if (e.dead) continue;
        e.flash = Math.max(0, e.flash - dt);
        e.slow = Math.max(0, e.slow - dt);
        const ex = r.x - e.x, ey = r.y - e.y, d = Math.hypot(ex, ey) || 1;
        let sp2 = e.sp * (e.slow > 0 ? 0.55 - (fro?.lvl ?? 0) * 0.04 : 1);
        if (e.kind === 'boss') {
          e.shoot -= dt;
          if (e.dash > 0) { e.dash -= dt; sp2 *= 4; }
          if (e.shoot <= 0) {
            e.shoot = 2.6;
            const n = 14 + Math.floor(r.stage.hp * 4), off = Math.random();
            for (let i = 0; i < n; i++) { const a = ((i + off) / n) * Math.PI * 2; r.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, r: 8, dmg: 12 * r.stage.hp, life: 5 }); }
            if (Math.random() < 0.4) e.dash = 0.6;
            if (Math.random() < 0.5) for (let i = 0; i < 6; i++) spawn(r, 'bat', e.x + (Math.random() - 0.5) * 80, e.y + (Math.random() - 0.5) * 80);
          }
        }
        // Advanced: big ones throw glowing balls at you
        if (e.elite && advanced()) {
          e.shoot -= dt;
          if (e.shoot <= 0 && d < 520) {
            e.shoot = 2.4;
            const base = Math.atan2(ey, ex);
            for (let i = -1; i <= 1; i++) r.bullets.push({ x: e.x, y: e.y, vx: Math.cos(base + i * 0.3) * 170, vy: Math.sin(base + i * 0.3) * 170, r: 8, dmg: 10 * r.stage.hp, life: 4 });
          }
        }
        if (modOn('sleepy')) sp2 *= 0.5;
        let mx = (ex / d) * sp2, my = (ey / d) * sp2;
        if (e.kind === 'bat') { const w = Math.sin(r.t * 6 + e.ph) * 50; mx += (-ey / d) * w; my += (ex / d) * w; }
        // push apart from neighbours
        const gx = Math.floor(e.x / 48), gy = Math.floor(e.y / 48);
        let px = 0, py = 0, cnt = 0;
        for (let ox = -1; ox <= 1 && cnt < 6; ox++) for (let oy = -1; oy <= 1 && cnt < 6; oy++) {
          const b = grid.get((gx + ox) * 73856093 ^ (gy + oy) * 19349663);
          if (!b) continue;
          for (const o of b) {
            if (o === e || e.kind === 'ghost') continue;
            const qx = e.x - o.x, qy = e.y - o.y, qd = qx * qx + qy * qy, rr = e.r + o.r;
            if (qd < rr * rr && qd > 0.01) { const q = Math.sqrt(qd); px += (qx / q) * (rr - q); py += (qy / q) * (rr - q); cnt++; }
          }
        }
        e.x += (mx + e.vx) * dt + px * 0.3; e.y += (my + e.vy) * dt + py * 0.3;
        e.vx *= Math.pow(0.02, dt); e.vy *= Math.pow(0.02, dt);
        // touch the player
        if (d < e.r + 14 && r.invuln <= 0 && !modOn('god')) {
          const dmg = Math.max(1, e.dmg - armor(r));
          r.hp -= dmg; r.invuln = 0.5; sfx.hurt(); r.shake = 0.2;
          r.txts.push({ x: r.x, y: r.y - 30, s: `-${Math.round(dmg)}`, life: 0.8, c: '#ff6a6a' });
        }
        // far behind: bring it around in front
        if (d > 1400 && e.kind !== 'boss') { const a = Math.random() * 7; e.x = r.x + Math.cos(a) * 700; e.y = r.y + Math.sin(a) * 700; }
        // bubbles
        if (bub) for (const [bx, by] of bubbles) {
          const rr = e.r + 14 * ar;
          if ((e.x - bx) ** 2 + (e.y - by) ** 2 < rr * rr && (e.hitAt.bubbles ?? -9) < r.t - 0.45) {
            e.hitAt.bubbles = r.t; hurt(r, e, (8 + 3.5 * bub.lvl) * m, (e.x - r.x) / d * -60, (e.y - r.y) / d * -60);
          }
        }
        if (frostNow && fro && d < frostR + e.r) { e.slow = 0.6; hurt(r, e, (4 + 2.5 * fro.lvl) * m); }
      }
      if (r.boss && r.boss.dead) r.boss = null;

      // projectiles
      for (const p of r.projs) {
        p.t += dt; p.life -= dt;
        if (p.w === 'boomer') {
          if (p.t > 0.55 && !p.back) { p.back = true; p.hits.clear(); }
          if (p.back) {
            const bx = r.x - p.x, by = r.y - p.y, bd = Math.hypot(bx, by) || 1;
            p.vx += (bx / bd) * 1500 * dt; p.vy += (by / bd) * 1500 * dt;
            const s = Math.hypot(p.vx, p.vy); if (s > 520) { p.vx *= 520 / s; p.vy *= 520 / s; }
            if (bd < 24 && p.t > 0.7) p.life = 0;
          } else { p.vx *= Math.pow(0.15, dt); p.vy *= Math.pow(0.15, dt); }
          p.ang += dt * 16;
        }
        p.x += p.vx * dt; p.y += p.vy * dt;
        for (const e of r.enemies) {
          if (e.dead || p.hits.has(e)) continue;
          const rr = e.r + p.r;
          if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < rr * rr) {
            p.hits.add(e);
            const s = Math.hypot(p.vx, p.vy) || 1;
            hurt(r, e, p.dmg, (p.vx / s) * 120, (p.vy / s) * 120);
            if (--p.pierce <= 0) { p.life = 0; break; }
          }
        }
      }
      r.projs = r.projs.filter((p) => p.life > 0);
      // areas
      for (const a of r.areas) {
        if (a.delay > 0) { a.delay -= dt; if (a.delay <= 0 && a.w === 'stars') { sfx.boom(); r.shake = Math.max(r.shake, 0.08); for (const e of r.enemies) if (!e.dead && (e.x - a.x) ** 2 + (e.y - a.y) ** 2 < (a.r + e.r) ** 2) hurt(r, e, a.dmg, (e.x - a.x) * 2, (e.y - a.y) * 2); } continue; }
        a.life -= dt;
        if (a.w === 'fire') {
          a.tick -= dt;
          if (a.tick <= 0) { a.tick = 0.4; for (const e of r.enemies) if (!e.dead && (e.x - a.x) ** 2 + (e.y - a.y) ** 2 < (a.r + e.r) ** 2) hurt(r, e, a.dmg); }
        }
      }
      r.areas = r.areas.filter((a) => a.life > 0 || a.delay > 0);
      // enemy bullets
      for (const b of r.bullets) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if ((b.x - r.x) ** 2 + (b.y - r.y) ** 2 < (b.r + 12) ** 2 && r.invuln <= 0 && !modOn('god')) {
          const dmg = Math.max(1, b.dmg - armor(r));
          r.hp -= dmg; r.invuln = 0.5; b.life = 0; sfx.hurt();
          r.txts.push({ x: r.x, y: r.y - 30, s: `-${Math.round(dmg)}`, life: 0.8, c: '#ff6a6a' });
        }
      }
      r.bullets = r.bullets.filter((b) => b.life > 0);
      r.enemies = r.enemies.filter((e) => !e.dead);

      // pickups
      const mag = modOn('magnet') ? 2000 : magnet(r);
      for (const g of r.gems) {
        const gx = r.x - g.x, gy = r.y - g.y, gd = Math.hypot(gx, gy);
        if (gd < mag || g.kind === 'chest' && gd < 40) g.pull = true;
        if (g.pull) { const s = Math.max(300, 700 - gd); g.x += (gx / (gd || 1)) * s * dt; g.y += (gy / (gd || 1)) * s * dt; }
        if (gd < 20) {
          g.v = -g.v || -1; // mark taken
          if (g.kind === 'gem') { r.xp += Math.abs(g.v) * (1 + 0.08 * mlv('xp')) * (modOn('smart') ? 3 : 1); sfx.gem(); }
          else if (g.kind === 'gold') { r.gold += Math.abs(g.v) * (modOn('rich') ? 5 : 1); gameEvent('coin'); sfx.coin(); }
          else if (g.kind === 'heart') { r.hp = Math.min(r.maxHp, r.hp + 30); r.txts.push({ x: r.x, y: r.y - 30, s: '+30', life: 0.8, c: '#7dffb0' }); }
          else if (g.kind === 'bomb') { sfx.boom(); r.shake = 0.4; for (const e of r.enemies) if (e.kind !== 'boss' && Math.abs(e.x - r.x) < W / zoom / 2 && Math.abs(e.y - r.y) < H / zoom / 2) hurt(r, e, 9999); }
          else if (g.kind === 'chest') { sfx.chest(); r.gold += 20; showChoices(r, true); }
        }
      }
      r.gems = r.gems.filter((g) => g.v > 0);
      // vacuum gems every so often so a level up doesn't need running all over
      // level ups
      while (r.xp >= r.need) {
        r.xp -= r.need; r.pendingLevels++; r.need = xpNeed(r.level + r.pendingLevels);
      }
      if (r.pendingLevels > 0 && mode === 'play') { r.pendingLevels--; r.level++; sfx.level(); showChoices(r); }

      // effects
      for (const t of r.txts) { t.life -= dt; t.y -= 40 * dt; }
      r.txts = r.txts.filter((t) => t.life > 0);
      for (const b of r.bolts) b.life -= dt;
      r.bolts = r.bolts.filter((b) => b.life > 0);
      for (const p of r.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
      r.parts = r.parts.filter((p) => p.life > 0);

      if (r.hp <= 0) {
        const fireflies = r.revives <= 0 && !r.rescued && r.t >= RUN_TIME / 2; // losing near the end of a long night hurts
        if (r.revives > 0 || fireflies) {
          if (fireflies) r.rescued = true; else r.revives--;
          r.hp = r.maxHp / 2; r.invuln = 2; toast(fireflies ? '✨ The fireflies picked you up! Just this once!' : '✨ Second Chance!');
          for (const e of r.enemies) if (e.kind !== 'boss' && Math.hypot(e.x - r.x, e.y - r.y) < 250) hurt(r, e, 9999);
        } else endRun(false);
      }
    }

    // ---------- draw
    function enemyColor(k: EKind, s: StageDef) {
      const base: Record<EKind, string> = { blob: '#7a4ad8', bat: '#4a3a6a', beetle: '#3a8ad8', ghost: '#e8f0ff', golem: '#d8584a', boss: '#5a2a9a' };
      if (s.id === 'swamp') return ({ blob: '#5aa83a', bat: '#3a4a2a', beetle: '#8a6a2a', ghost: '#c8ffd8', golem: '#7a8a3a', boss: '#2a6a3a' } as Record<EKind, string>)[k];
      if (s.id === 'caves') return ({ blob: '#3ad8d8', bat: '#5a3a8a', beetle: '#d83ac8', ghost: '#d8e8ff', golem: '#6a5ae8', boss: '#2a4ab8' } as Record<EKind, string>)[k];
      return base[k];
    }
    function drawEnemy(e: Enemy, r: Run, t: number) {
      const c = e.flash > 0 ? '#ffffff' : enemyColor(e.kind, r.stage);
      const look = Math.sign(r.x - e.x);
      ctx.save(); ctx.translate(e.x, e.y);
      const s = e.r / EDEF[e.kind].r;
      ctx.scale(s, s);
      ctx.beginPath(); ctx.ellipse(0, EDEF[e.kind].r * 0.9, EDEF[e.kind].r, 4, 0, 0, 7); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
      if (e.elite) { ctx.beginPath(); ctx.arc(0, 0, EDEF[e.kind].r + 6, 0, 7); ctx.fillStyle = 'rgba(255,216,74,.25)'; ctx.fill(); }
      switch (e.kind) {
        case 'blob': {
          const w = Math.sin(t * 8 + e.ph) * 2;
          ctx.beginPath(); ctx.moveTo(-14 - w, 10); ctx.quadraticCurveTo(-15, -14 + w, 0, -14 + w); ctx.quadraticCurveTo(15, -14 + w, 14 + w, 10); ctx.closePath();
          ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
          eyes(ctx, look * 2, -3, 4.5, 3.2, look, '#ffe8a0');
          break;
        }
        case 'bat': {
          const f = Math.sin(t * 20 + e.ph) * 8;
          ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2;
          for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 4, -2); ctx.lineTo(sd * 20, -8 + f); ctx.lineTo(sd * 16, 2 + f / 2); ctx.lineTo(sd * 10, 0); ctx.lineTo(sd * 6, 5); ctx.closePath(); ctx.fill(); ctx.stroke(); }
          blob(ctx, 0, 0, 8, 8, c, 2);
          eyes(ctx, look, -1, 3, 2.2, look, '#ff5a5a');
          break;
        }
        case 'beetle': {
          blob(ctx, 0, 0, 15, 13, c);
          ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
          ctx.fillStyle = 'rgba(0,0,0,.3)'; for (const [a, b] of [[-6, -4], [6, 2], [-5, 6], [7, -6]]) { ctx.beginPath(); ctx.arc(a, b, 2.4, 0, 7); ctx.fill(); }
          blob(ctx, look * 13, -2, 6, 6, '#2a2a3a', 2);
          eyes(ctx, look * 14, -3, 2.3, 1.6, look);
          break;
        }
        case 'ghost': {
          ctx.globalAlpha = 0.75 + Math.sin(t * 3 + e.ph) * 0.15;
          ctx.beginPath(); ctx.arc(0, -3, 13, Math.PI, 0);
          for (let i = 0; i <= 6; i++) ctx.lineTo(13 - i * (26 / 6), 12 + (i % 2 ? -4 : 0) + Math.sin(t * 6 + i) * 1.5);
          ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(-5 + look * 2, -4, 2.5, 4, 0, 0, 7); ctx.ellipse(5 + look * 2, -4, 2.5, 4, 0, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.ellipse(look * 2, 4, 3, 2.5, 0, 0, 7); ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case 'golem': {
          blob(ctx, 0, 8, 13, 14, '#f0e0c0');
          ctx.beginPath(); ctx.ellipse(0, -6, 24, 15, 0, Math.PI, 0); ctx.quadraticCurveTo(0, 2, -24, -6); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          ctx.fillStyle = '#fff'; for (const [a, b, rr] of [[-12, -12, 4], [4, -16, 3], [14, -9, 3.5]]) { ctx.beginPath(); ctx.arc(a, b, rr, 0, 7); ctx.fill(); }
          eyes(ctx, look * 2, 6, 5, 3.2, look);
          ctx.beginPath(); ctx.moveTo(-5, 14); ctx.lineTo(5, 14); ctx.lineWidth = 2; ctx.stroke();
          break;
        }
        case 'boss': {
          const w = Math.sin(t * 3) * 3;
          ctx.beginPath(); ctx.moveTo(-50 - w, 40); ctx.quadraticCurveTo(-56, -50 + w, 0, -50 + w); ctx.quadraticCurveTo(56, -50 + w, 50 + w, 40); ctx.quadraticCurveTo(0, 52, -50 - w, 40);
          ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
          eyes(ctx, look * 4, -12, 16, 10, look, '#ffe8a0');
          ctx.beginPath(); ctx.moveTo(-18, 14); for (let i = 0; i <= 6; i++) ctx.lineTo(-18 + i * 6, 14 + (i % 2 ? 7 : 0)); ctx.lineTo(18, 14); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
          if (r.stage.id === 'meadow') {
            ctx.beginPath(); ctx.moveTo(-24, -44); ctx.lineTo(-24, -68); ctx.lineTo(-12, -56); ctx.lineTo(0, -74); ctx.lineTo(12, -56); ctx.lineTo(24, -68); ctx.lineTo(24, -44); ctx.closePath();
            ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
            ctx.fillStyle = '#ff4a6a'; ctx.beginPath(); ctx.arc(0, -52, 4, 0, 7); ctx.fill();
          } else if (r.stage.id === 'swamp') {
            for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(i * 12, -50, 6, 14, i * 0.3, 0, 7); ctx.fillStyle = '#3a8a2a'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke(); }
            ctx.fillStyle = '#ff6ab8'; ctx.beginPath(); ctx.arc(0, -62, 6, 0, 7); ctx.fill(); ctx.stroke();
          } else {
            for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 14 - 7, -44); ctx.lineTo(i * 14, -72 + Math.abs(i) * 8); ctx.lineTo(i * 14 + 7, -44); ctx.closePath(); ctx.fillStyle = '#9af0ff'; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke(); }
          }
          break;
        }
      }
      ctx.restore();
    }
    function hash(x: number, y: number) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function drawGround(r: Run, t: number, x0: number, y0: number, x1: number, y1: number) {
      const T = 64, s = r.stage;
      for (let tx = Math.floor(x0 / T); tx <= Math.floor(x1 / T); tx++) for (let ty = Math.floor(y0 / T); ty <= Math.floor(y1 / T); ty++) {
        const h = hash(tx, ty);
        ctx.fillStyle = (tx + ty) & 1 ? s.grass[0] : s.grass[1];
        ctx.fillRect(tx * T, ty * T, T + 1, T + 1);
        const cx = tx * T + 10 + h * 44, cy = ty * T + 10 + hash(ty, tx) * 44;
        if (h < 0.18) { // grass tuft
          ctx.strokeStyle = 'rgba(140,220,140,.35)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx - 4, cy + 4); ctx.lineTo(cx - 6, cy - 4); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy - 6); ctx.moveTo(cx + 4, cy + 4); ctx.lineTo(cx + 6, cy - 3); ctx.stroke();
        } else if (h < 0.24) { // glowing flower / crystal / lily
          ctx.save(); ctx.shadowColor = s.deco; ctx.shadowBlur = 10;
          if (s.id === 'caves') { ctx.fillStyle = s.deco; ctx.beginPath(); ctx.moveTo(cx - 5, cy + 6); ctx.lineTo(cx, cy - 10); ctx.lineTo(cx + 5, cy + 6); ctx.closePath(); ctx.fill(); }
          else { ctx.fillStyle = s.deco; for (let i = 0; i < 5; i++) { const a = i * 1.256 + t * 0.3; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, 3, 0, 7); ctx.fill(); } ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, 7); ctx.fill(); }
          ctx.restore();
        } else if (h < 0.27) { // rock / puddle
          if (s.id === 'swamp') { ctx.fillStyle = 'rgba(20,40,30,.6)'; ctx.beginPath(); ctx.ellipse(cx, cy, 18, 9, 0, 0, 7); ctx.fill(); }
          else { ctx.fillStyle = '#5a6078'; ctx.beginPath(); ctx.ellipse(cx, cy, 10, 7, 0, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.ellipse(cx - 3, cy - 2, 4, 2, 0, 0, 7); ctx.fill(); }
        } else if (h < 0.29) { // mushroom
          ctx.fillStyle = '#f0e0c0'; ctx.fillRect(cx - 2, cy - 2, 4, 8);
          ctx.beginPath(); ctx.ellipse(cx, cy - 2, 7, 5, 0, Math.PI, 0); ctx.fillStyle = s.id === 'swamp' ? '#c8ff6a' : '#ff5a8a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
        }
      }
    }
    function draw(t: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = 'round';
      const r = run;
      if (!r) {
        // title backdrop: a slow pan across the meadow with the heroes
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d1530'); g.addColorStop(1, '#1f4a3c');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        drawMoon(t);
        for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,255,200,${0.3 + 0.3 * Math.sin(t * 2 + i)})`; ctx.beginPath(); ctx.arc((hash(i, 1) * W + t * 10 * (i % 3)) % W, hash(i, 2) * H, 1.5 + hash(i, 3) * 1.5, 0, 7); ctx.fill(); }
        HEROES.forEach((h, i) => { if (save.heroes.includes(h.id)) drawHero(ctx, h.id, W * (0.12 + i * 0.15), H - 50 + Math.sin(t * 2 + i) * 4, 1.4, t + i, 1, true); });
        portraits.forEach((c) => { const pc = c.getContext('2d')!; pc.clearRect(0, 0, 144, 144); drawHero(pc, c.dataset.portrait as HeroId, 72, 80, 2.4, t, 1, false); if (!save.heroes.includes(c.dataset.portrait as HeroId)) { pc.globalCompositeOperation = 'source-atop'; pc.fillStyle = 'rgba(10,10,30,.75)'; pc.fillRect(0, 0, 144, 144); pc.globalCompositeOperation = 'source-over'; } });
        return;
      }
      const sh = r.shake > 0 ? (Math.random() - 0.5) * 10 * r.shake * 4 : 0;
      ctx.translate(W / 2 + sh, H / 2 + sh); ctx.scale(zoom, zoom); ctx.translate(-r.x, -r.y);
      const hw = W / 2 / zoom + 70, hh = H / 2 / zoom + 70;
      drawGround(r, t, r.x - hw, r.y - hh, r.x + hw, r.y + hh);
      // frost ring
      const fro = r.weapons.find((w) => w.id === 'frost');
      if (fro) {
        const fr = (70 + 12 * fro.lvl) * area(r) * (fro.lvl > W_MAX ? 1.7 : 1);
        ctx.beginPath(); ctx.arc(r.x, r.y, fr, 0, 7); ctx.fillStyle = 'rgba(150,220,255,.13)'; ctx.fill();
        ctx.setLineDash([8, 10]); ctx.lineDashOffset = -t * 30; ctx.strokeStyle = 'rgba(200,240,255,.6)'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
      }
      // areas
      for (const a of r.areas) {
        if (a.w === 'fire') {
          const k = Math.min(1, a.life / a.max * 2);
          ctx.globalAlpha = k;
          const g = ctx.createRadialGradient(a.x, a.y, 2, a.x, a.y, a.r);
          g.addColorStop(0, '#fff2a0'); g.addColorStop(0.5, '#ff8a2a'); g.addColorStop(1, 'rgba(255,60,20,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(a.x, a.y, a.r, a.r * 0.7, 0, 0, 7); ctx.fill();
          for (let i = 0; i < 3; i++) { const fx = a.x + Math.sin(t * 7 + i * 2 + a.x) * a.r * 0.4, fy = a.y - 4 - ((t * 30 + i * 9) % 14); ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(fx, fy, 3, 0, 7); ctx.fill(); }
          ctx.globalAlpha = 1;
        } else {
          if (a.delay > 0) {
            ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 7); ctx.strokeStyle = 'rgba(255,230,120,.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
            const fy = a.y - a.delay * 700;
            drawStar(a.x + a.delay * 200, fy, 12, t);
          } else {
            ctx.globalAlpha = a.life / a.max;
            const g = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.r);
            g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#ffe46a'); g.addColorStop(1, 'rgba(255,150,40,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
          }
        }
      }
      // pickups
      for (const g of r.gems) {
        if (Math.abs(g.x - r.x) > hw || Math.abs(g.y - r.y) > hh) continue;
        if (g.kind === 'gem') {
          const c = g.v >= 20 ? '#ff5a8a' : g.v >= 5 ? '#4ae86a' : '#5ac8ff', s = g.v >= 20 ? 9 : g.v >= 5 ? 7 : 5;
          ctx.beginPath(); ctx.moveTo(g.x, g.y - s); ctx.lineTo(g.x + s * 0.7, g.y); ctx.lineTo(g.x, g.y + s); ctx.lineTo(g.x - s * 0.7, g.y); ctx.closePath();
          ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(g.x - 1.5, g.y - s * 0.5, 2, 3);
        } else if (g.kind === 'gold') {
          blob(ctx, g.x, g.y, 6, 6, '#ffd84a', 2); ctx.fillStyle = '#c89a1a'; ctx.fillRect(g.x - 1, g.y - 3, 2, 6);
        } else if (g.kind === 'heart') {
          ctx.font = '18px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🍗', g.x, g.y);
        } else if (g.kind === 'bomb') {
          ctx.font = '18px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💣', g.x, g.y);
        } else {
          ctx.save(); ctx.translate(g.x, g.y + Math.sin(t * 4) * 2);
          ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = 16;
          ctx.beginPath(); ctx.roundRect(-14, -8, 28, 18, 3); ctx.fillStyle = '#b8742a'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.beginPath(); ctx.roundRect(-15, -14, 30, 9, 4); ctx.fillStyle = '#d8944a'; ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffd84a'; ctx.fillRect(-3, -8, 6, 7); ctx.strokeRect(-3, -8, 6, 7);
          ctx.restore();
        }
      }
      for (const e of r.enemies) if (Math.abs(e.x - r.x) < hw + 40 && Math.abs(e.y - r.y) < hh + 40) drawEnemy(e, r, t);
      drawFriends(r, t);
      // player
      if (r.invuln <= 0 || Math.floor(t * 20) % 2) drawHero(ctx, r.hero.id, r.x, r.y, 1, t, r.face, r.moving);
      // bubbles
      const bub = r.weapons.find((w) => w.id === 'bubbles');
      if (bub) {
        const n = Math.min(8, 2 + bub.lvl), rad = (78 + bub.lvl * 4) * area(r), br = 14 * area(r);
        for (let i = 0; i < n; i++) {
          const a = r.bubbleAng + (i / n) * Math.PI * 2, bx = r.x + Math.cos(a) * rad, by = r.y + Math.sin(a) * rad;
          const g = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 1, bx, by, br);
          g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.5, 'rgba(140,220,255,.4)'); g.addColorStop(1, 'rgba(200,140,255,.7)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
        }
        // the super version's second ring
        if (bub.lvl > W_MAX) for (let i = 0; i < 12; i++) {
          const a = -r.bubbleAng * 0.7 + (i / 12) * Math.PI * 2;
          ctx.fillStyle = 'rgba(160,240,255,.55)'; ctx.beginPath(); ctx.arc(r.x + Math.cos(a) * rad * 1.7, r.y + Math.sin(a) * rad * 1.7, br, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke();
        }
      }
      // projectiles
      for (const p of r.projs) {
        ctx.save(); ctx.translate(p.x, p.y);
        if (p.w === 'thorns') {
          ctx.rotate(p.ang); ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -4); ctx.lineTo(-6, 4); ctx.closePath(); ctx.fillStyle = '#7ad84a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
        } else if (p.w === 'seed') {
          ctx.rotate(p.ang); blob(ctx, 0, 0, 8, 5.5, '#c8823a', 2); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-3, -3, 5, 1.6);
        } else {
          ctx.rotate(p.ang); ctx.shadowColor = '#fff6b0'; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.arc(0, 0, p.r, 0.5, Math.PI * 2 - 0.5); ctx.arc(p.r * 0.45, 0, p.r * 0.7, Math.PI * 2 - 0.9, 0.9, true); ctx.closePath();
          ctx.fillStyle = '#fff2a0'; ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.restore();
      }
      for (const b of r.bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fillStyle = '#ff4a8a'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      for (const b of r.bolts) {
        ctx.strokeStyle = `rgba(160,230,255,${b.life * 4})`; ctx.lineWidth = 4; ctx.shadowColor = '#6ae8ff'; ctx.shadowBlur = 12;
        ctx.beginPath();
        for (let i = 0; i < b.pts.length - 1; i++) {
          const [ax, ay] = b.pts[i], [bx, by] = b.pts[i + 1];
          ctx.moveTo(ax, ay);
          for (let k = 1; k <= 4; k++) ctx.lineTo(ax + (bx - ax) * k / 4 + (k < 4 ? (Math.random() - 0.5) * 18 : 0), ay + (by - ay) * k / 4 + (k < 4 ? (Math.random() - 0.5) * 18 : 0));
        }
        ctx.stroke(); ctx.shadowBlur = 0;
      }
      for (const p of r.parts) { ctx.globalAlpha = p.life * 2; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.font = 'bold 15px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const tx of r.txts) { ctx.globalAlpha = Math.min(1, tx.life * 3); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeText(tx.s, tx.x, tx.y); ctx.fillStyle = tx.c; ctx.fillText(tx.s, tx.x, tx.y); }
      ctx.globalAlpha = 1;

      // screen space: darkness around the edges and the HUD
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      vg.addColorStop(0, r.stage.fog + '0)'); vg.addColorStop(1, r.stage.fog + '.55)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      // xp bar
      ctx.fillStyle = 'rgba(10,10,40,.8)'; ctx.fillRect(0, 0, W, 26);
      ctx.fillStyle = '#5ac8ff'; ctx.fillRect(0, 0, W * Math.min(1, r.xp / r.need), 26);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, 0, W * Math.min(1, r.xp / r.need), 8);
      ctx.font = 'bold 16px ui-rounded, system-ui, sans-serif'; ctx.textBaseline = 'middle';
      ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = INK;
      const lv = `LV ${r.level}`; ctx.strokeText(lv, W - 10, 13); ctx.fillStyle = '#fff'; ctx.fillText(lv, W - 10, 13);
      // timer
      ctx.textAlign = 'center'; ctx.font = '900 30px ui-rounded, system-ui, sans-serif';
      const tm = r.bossSpawned ? '👑 BOSS' : fmt(r.t);
      ctx.lineWidth = 5; ctx.strokeText(tm, W / 2, 50); ctx.fillStyle = r.t > RUN_TIME - 30 && !r.bossSpawned ? '#ff8a8a' : '#fff'; ctx.fillText(tm, W / 2, 50);
      ctx.font = 'bold 15px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'right';
      const kg = `💀 ${r.kills}   🪙 ${r.gold}`; ctx.lineWidth = 3; ctx.strokeText(kg, W - 10, 44); ctx.fillStyle = '#ffe27a'; ctx.fillText(kg, W - 10, 44);
      // weapons and passives
      ctx.font = '20px serif'; ctx.textAlign = 'left';
      r.weapons.forEach((w, i) => { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(100 + i * 34, 32, 30, 30); ctx.fillStyle = '#fff'; ctx.fillText(WEAPONS[w.id].icon, 103 + i * 34, 48); ctx.font = 'bold 10px sans-serif'; ctx.fillText(String(w.lvl), 122 + i * 34, 58); ctx.font = '20px serif'; });
      r.passives.forEach((p, i) => { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(100 + i * 34, 66, 30, 30); ctx.fillStyle = '#fff'; ctx.fillText(PASSIVES[p.id].icon, 103 + i * 34, 82); ctx.font = 'bold 10px sans-serif'; ctx.fillText(String(p.lvl), 122 + i * 34, 92); ctx.font = '20px serif'; });
      // health bar under the hero
      const hx = W / 2 - 22, hy = H / 2 + 26 * zoom;
      ctx.fillStyle = INK; ctx.fillRect(hx - 2, hy - 2, 48, 9);
      ctx.fillStyle = '#ff4a5a'; ctx.fillRect(hx, hy, 44 * Math.max(0, r.hp / r.maxHp), 5);
      // boss bar
      if (r.boss) {
        const bw = Math.min(500, W - 40);
        ctx.fillStyle = INK; ctx.fillRect(W / 2 - bw / 2 - 3, H - 40, bw + 6, 20);
        ctx.fillStyle = '#c83aff'; ctx.fillRect(W / 2 - bw / 2, H - 37, bw * Math.max(0, r.boss.hp / r.boss.max), 14);
        ctx.font = 'bold 14px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(r.stage.boss, W / 2, H - 50);
      }
      // joystick
      if (joy) {
        ctx.beginPath(); ctx.arc(joy.sx, joy.sy, 46, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.stroke();
        const jx = joy.x - joy.sx, jy = joy.y - joy.sy, l = Math.min(1, 40 / (Math.hypot(jx, jy) || 1));
        ctx.beginPath(); ctx.arc(joy.sx + jx * l, joy.sy + jy * l, 20, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
      }
    }
    function drawStar(x: number, y: number, s: number, t: number) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 5);
      ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rr = i % 2 ? s * 0.45 : s; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fillStyle = '#ffe46a'; ctx.shadowColor = '#ffe46a'; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    function drawMoon(t: number) {
      const x = W * 0.82, y = H * 0.18, r = Math.min(W, H) * 0.09;
      ctx.save(); ctx.shadowColor = '#fff6c0'; ctx.shadowBlur = 40;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#fff6c0'; ctx.fill(); ctx.restore();
      ctx.fillStyle = 'rgba(200,190,140,.5)';
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.2, r * 0.18, 0, 7); ctx.arc(x + r * 0.35, y + r * 0.3, r * 0.12, 0, 7); ctx.fill();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x - r * 0.25, y + r * 0.1, r * 0.07, 0, 7); ctx.arc(x + r * 0.15, y + r * 0.1, r * 0.07, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.05, y + r * 0.25, r * 0.15, 0.3, Math.PI - 0.3); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      void t;
    }

    // ---------- loop
    let raf = 0, lastT = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - lastT) / 1000 || 0);
      lastT = now;
      if (toastT > 0) { toastT -= dt; if (toastT <= 0.4) toastEl.style.opacity = '0'; if (toastT <= 0) toastEl.hidden = true; }
      if (run && mode === 'play') update(run, dt);
      if (run) meetFriends(run);
      draw(now / 1000);
    };

    // ---------- input
    const togglePause = () => {
      if (mode === 'play' && run) {
        mode = 'pause';
        showOv(`<h2>⏸ Paused</h2><div class="mm-stats"><span>Time</span><b>${fmt(run.t)}</b><span>Level</span><b>${run.level}</b><span>Monsters</span><b>${run.kills}</b></div>
          <p>${run.weapons.map((w) => `${WEAPONS[w.id].icon} ${WEAPONS[w.id].name} ${w.lvl}`).join(' · ')}</p><p>${run.passives.map((p) => `${PASSIVES[p.id].icon} ${PASSIVES[p.id].name} ${p.lvl}`).join(' · ')}</p>
          <button class="mm-big" data-a="resume">▶ Keep going</button><button class="mm-big alt" data-a="giveup">🏳️ End the night</button>`);
      } else if (mode === 'pause') { hideOv(); mode = 'play'; }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.type === 'keyup') { keys.delete(e.code); return; }
      keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (mode === 'choose' && /^Digit[1-3]$/.test(e.code)) pick(Number(e.code.slice(5)) - 1);
      if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
      if (e.code === 'Enter' && mode === 'title') startRun();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); if (mode === 'play') togglePause(); };
    window.addEventListener('blur', onBlur);
    cv.addEventListener('pointerdown', (e) => { if (mode !== 'play') return; joy = { id: e.pointerId, sx: e.clientX - wrap.getBoundingClientRect().left, sy: e.clientY - wrap.getBoundingClientRect().top, x: 0, y: 0 }; joy.x = joy.sx; joy.y = joy.sy; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (joy && e.pointerId === joy.id) { const b = wrap.getBoundingClientRect(); joy.x = e.clientX - b.left; joy.y = e.clientY - b.top; } });
    const endJoy = (e: PointerEvent) => { if (joy && e.pointerId === joy.id) joy = null; };
    cv.addEventListener('pointerup', endJoy); cv.addEventListener('pointercancel', endJoy);

    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const pickEl = el.closest<HTMLElement>('[data-pick]');
      if (pickEl) { pick(Number(pickEl.dataset.pick)); return; }
      const tb = el.closest<HTMLElement>('[data-tab]');
      if (tb) { tab = tb.dataset.tab as typeof tab; title(); return; }
      const he = el.closest<HTMLElement>('[data-hero]');
      if (he) {
        const h = HEROES.find((x) => x.id === he.dataset.hero)!;
        if (save.heroes.includes(h.id)) save.hero = h.id;
        else if (h.cost > 0 && save.coins >= h.cost) { save.coins -= h.cost; save.heroes.push(h.id); save.hero = h.id; sfx.chest(); recordStat(GAME_ID, 'Heroes unlocked'); }
        else toast(h.cost < 0 ? '🔒 Beat the Crystal Caves quest to unlock Nova!' : `You need 🪙 ${h.cost - save.coins} more.`);
        persist(); title(); return;
      }
      const st = el.closest<HTMLElement>('[data-stage]');
      if (st) {
        const s = STAGES.find((x) => x.id === st.dataset.stage)!;
        if (!s.needs || (save.totals.wins[s.needs] ?? 0) > 0) { save.stage = s.id; persist(); title(); }
        else toast('🔒 Beat the place before it first!');
        return;
      }
      const me = el.closest<HTMLElement>('[data-meta]');
      if (me) {
        const m = META.find((x) => x.id === me.dataset.meta)!, l = mlv(m.id), c = metaCost(m.base, l);
        if (l >= m.max) return;
        if (save.coins < c) { toast(`You need 🪙 ${c - save.coins} more.`); return; }
        save.coins -= c; save.meta[m.id] = l + 1; sfx.coin(); persist(); title(); return;
      }
      const cl = el.closest<HTMLElement>('[data-claim]');
      if (cl) {
        const q = QUESTS.find((x) => x.id === cl.dataset.claim)!;
        if (save.claimed.includes(q.id) || q.val(save.totals, save) < q.goal) return;
        save.claimed.push(q.id); save.coins += q.reward; sfx.chest();
        if (q.unlock && q.unlock in WEAPONS && !save.unlockedW.includes(q.unlock as WId)) { save.unlockedW.push(q.unlock as WId); toast(`🔓 ${WEAPONS[q.unlock as WId].name} can now show up when you level up!`); }
        if (q.unlock === 'nova' && !save.heroes.includes('nova')) { save.heroes.push('nova'); toast('🔓 Nova the star kid joined you!'); }
        recordStat(GAME_ID, 'Quests done');
        persist(); title(); return;
      }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'start' || a === 'again') startRun();
      else if (a === 'keep') keepGoing();
      else if (a === 'title') title();
      else if (a === 'mute') { save.muted = !save.muted; muteBtn.textContent = save.muted ? '🔇' : '🔊'; persist(); }
      else if (a === 'pause' || a === 'resume') togglePause();
      else if (a === 'giveup') { hideOv(); mode = 'play'; endRun(false); }
      else if (a === 'reroll' && run && run.rerolls > 0) { run.rerolls--; showChoices(run, chestMode); }
    });
    const onSave = () => persist();
    window.addEventListener('pagehide', onSave);
    window.addEventListener('games:save', onSave);

    title();
    const stopKeep = autoKeep(remember);
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __mm?: unknown }).__mm = { get run() { return run; }, save, startRun, endRun };
    void onExit;

    return () => {
      stopKeep();
      cancelAnimationFrame(raf);
      friends.close();
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onSave);
      window.removeEventListener('games:save', onSave);
      persist();
      sfx.close();
    };
  },
};

export default game;

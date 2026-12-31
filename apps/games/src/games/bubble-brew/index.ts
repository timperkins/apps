// Bubble & Brew: run a little potion shop in the woods (original code, recipes, critters and art, drawn in code).
// Mix ingredients in the cauldron to discover 31 secret recipes, grow ingredients in your garden (they keep growing
// while you're away), sell potions to critter customers, earn stars to unlock rarer ingredients and upgrades,
// and brew the legendary Potion of Everything.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { drawBlocky, lookOf } from '../../hub/blocky';
import { onBoost, pile } from '../../hub/boosts';
import { nameTag, together } from '../../net/together';

/** Advanced mode's power cards. They last until you leave the game. */
const CARDS: Card[] = [
  { id: 'pay', icon: '🪙', name: 'Big tips', note: 'Everybody pays 15% more.' },
  { id: 'calm', icon: '🎵', name: 'Nice music', note: 'Customers wait 20% longer.' },
  { id: 'spoon', icon: '🥄', name: 'Fast stirring', note: 'Potions brew 20% faster.', max: 4 },
  { id: 'twin', icon: '🧪', name: 'Lucky batch', note: 'More of your brews make twice as many potions.', max: 4 },
  { id: 'thrift', icon: '🍄', name: 'Careful cook', note: 'More often you get an ingredient back.', max: 4 },
  { id: 'vip', icon: '👑', name: 'Famous shop', note: 'More golden customers come by.', max: 3 },
];

const GAME_ID = 'bubble-brew';
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const SAVE_KEY = 'bubble-brew-v1';
const INK = '#2a1424';

type IId = 'shroom' | 'mint' | 'dew' | 'honey' | 'pepper' | 'frost' | 'feather' | 'petal' | 'star' | 'moon' | 'shell' | 'clover' | 'rainbow' | 'thunder' | 'crystal';
interface Ing { id: IId; name: string; e: string; tier: number; price: number; grow: number }
const INGS: Ing[] = [
  { id: 'shroom', name: 'Mushroom', e: '🍄', tier: 1, price: 3, grow: 40 },
  { id: 'mint', name: 'Mint Leaf', e: '🌿', tier: 1, price: 3, grow: 40 },
  { id: 'dew', name: 'Dew Drop', e: '💧', tier: 1, price: 3, grow: 40 },
  { id: 'honey', name: 'Honey', e: '🍯', tier: 1, price: 4, grow: 50 },
  { id: 'pepper', name: 'Fire Pepper', e: '🌶️', tier: 2, price: 8, grow: 90 },
  { id: 'frost', name: 'Frost Berry', e: '🫐', tier: 2, price: 8, grow: 90 },
  { id: 'feather', name: 'Feather', e: '🪶', tier: 2, price: 9, grow: 100 },
  { id: 'petal', name: 'Rose Petal', e: '🌸', tier: 2, price: 9, grow: 100 },
  { id: 'star', name: 'Star Dust', e: '✨', tier: 3, price: 20, grow: 180 },
  { id: 'moon', name: 'Moon Moss', e: '🌙', tier: 3, price: 20, grow: 180 },
  { id: 'shell', name: 'Sea Shell', e: '🐚', tier: 3, price: 22, grow: 200 },
  { id: 'clover', name: 'Lucky Clover', e: '🍀', tier: 3, price: 24, grow: 200 },
  { id: 'rainbow', name: 'Rainbow Drop', e: '🌈', tier: 4, price: 55, grow: 360 },
  { id: 'thunder', name: 'Thunder Seed', e: '⚡', tier: 4, price: 55, grow: 360 },
  { id: 'crystal', name: 'Crystal Shard', e: '💎', tier: 4, price: 60, grow: 400 },
];
const ING = Object.fromEntries(INGS.map((i) => [i.id, i])) as Record<IId, Ing>;
const TIER_STARS = [0, 1, 2, 4, 6]; // tier n unlocks at this many stars

interface Potion { id: string; name: string; color: string; mix: IId[]; ask: string; hint: string }
const POTIONS: Potion[] = [
  { id: 'heal', name: 'Healing Tea', color: '#6ad86a', mix: ['mint', 'dew'], ask: 'I scraped my knee! Got something leafy and wet?', hint: 'A leaf in a drop of water.' },
  { id: 'sleep', name: 'Sleepy Syrup', color: '#8a8ae8', mix: ['honey', 'dew'], ask: 'I can\'t fall asleep! Something sweet and watery?', hint: 'Sweet and wet, like warm milk.' },
  { id: 'giggle', name: 'Giggle Juice', color: '#ffd84a', mix: ['shroom', 'honey'], ask: 'I\'m so grumpy. Make me laugh with something sweet from the forest floor!', hint: 'A silly forest cap with something sticky.' },
  { id: 'breath', name: 'Fresh Breath', color: '#9affd8', mix: ['mint', 'honey'], ask: 'I ate an onion... help! Something minty and sweet.', hint: 'Minty and sweet.' },
  { id: 'bounce', name: 'Bouncy Brew', color: '#ff9ad8', mix: ['shroom', 'dew'], ask: 'I want to jump super high! Mushrooms are bouncy, right?', hint: 'A spongy cap that drank the morning dew.' },
  { id: 'shrink', name: 'Shrinking Soup', color: '#c8a86a', mix: ['shroom', 'mint'], ask: 'I\'m too big for my house. A mushroom and a leaf might shrink me!', hint: 'The two smallest things on the forest floor.' },
  { id: 'warm', name: 'Warm-Up Tonic', color: '#ff8a3a', mix: ['pepper', 'honey'], ask: 'Brrr! I\'m freezing! Something spicy-sweet!', hint: 'Hot, but sweet enough to drink.' },
  { id: 'cool', name: 'Cool-Down Cooler', color: '#6ad8ff', mix: ['frost', 'dew'], ask: 'It\'s soooo hot today. Something icy and wet!', hint: 'A cold berry in cold water.' },
  { id: 'float', name: 'Floaty Fizz', color: '#e8f4ff', mix: ['feather', 'dew'], ask: 'I want to float like a bubble! Something light as a feather...', hint: 'Light as a feather, wet as a drop.' },
  { id: 'friend', name: 'Friendship Fizz', color: '#ff7ab8', mix: ['petal', 'honey'], ask: 'I want to make a new friend! Something sweet and flowery.', hint: 'Flowers and sweetness.' },
  { id: 'firebreath', name: 'Dragon Breath', color: '#ff4a2a', mix: ['pepper', 'shroom'], ask: 'I want to breathe fire like a dragon! Spicy please!', hint: 'Something spicy and a forest cap.' },
  { id: 'snowball', name: 'Snowball Soda', color: '#d8f0ff', mix: ['frost', 'mint'], ask: 'I want it to snow in summer! Icy and leafy, maybe?', hint: 'A cold berry and a cool leaf.' },
  { id: 'flower', name: 'Flower Power', color: '#ffb0e0', mix: ['petal', 'mint'], ask: 'My garden won\'t grow! Something with petals and leaves.', hint: 'Everything a flower is made of.' },
  { id: 'speedy', name: 'Speedy Juice', color: '#ffe06a', mix: ['feather', 'pepper'], ask: 'I\'m late for everything! Something light and fiery!', hint: 'Light and fiery: zoom!' },
  { id: 'sneeze', name: 'Sneezy Spray', color: '#e8e86a', mix: ['feather', 'mint'], ask: 'My nose is stuffed up! Something tickly and leafy.', hint: 'Something tickly and something minty.' },
  { id: 'jelly', name: 'Berry Jelly', color: '#6a4ad8', mix: ['frost', 'honey'], ask: 'I want a cold, sweet treat potion!', hint: 'Berries cooked with something sweet.' },
  { id: 'glow', name: 'Glow Potion', color: '#f0ff6a', mix: ['star', 'dew', 'shroom'], ask: 'It\'s too dark in my burrow! Make something that shines.', hint: 'Star stuff, a drop and a cap.' },
  { id: 'nightvision', name: 'Night Eyes', color: '#4a3ab8', mix: ['moon', 'mint', 'star'], ask: 'I want to see in the dark like an owl!', hint: 'Everything from the night sky, and a leaf.' },
  { id: 'mermaid', name: 'Mermaid Tonic', color: '#3ac8c8', mix: ['shell', 'dew', 'frost'], ask: 'I want to swim like a fish in the cold sea!', hint: 'From the sea, wet, and icy cold.' },
  { id: 'invisible', name: 'Vanishing Vial', color: '#c8d8e8', mix: ['moon', 'feather', 'dew'], ask: 'Shh! I want to hide from my little brother. Can you make me disappear?', hint: 'Night, light and water: gone!' },
  { id: 'giant', name: 'Giant Grow', color: '#8ad84a', mix: ['shroom', 'star', 'honey'], ask: 'I want to be HUGE! A magic mushroom treat!', hint: 'A cap, a star and a treat.' },
  { id: 'weather', name: 'Weather in a Jar', color: '#8ab8ff', mix: ['shell', 'pepper', 'frost'], ask: 'I need sun AND snow for my party. Hot, cold and something from the sea!', hint: 'Hot, cold and the sea.' },
  { id: 'dream', name: 'Dream Drops', color: '#d8a8ff', mix: ['moon', 'honey', 'petal'], ask: 'I want sweet dreams about flowers tonight.', hint: 'Night, sweetness and flowers.' },
  { id: 'bubblebath', name: 'Bubble Bath Blast', color: '#a8e8ff', mix: ['shell', 'petal', 'dew'], ask: 'My bath is boring! Sea-y, flowery and splashy please.', hint: 'Sea, flowers and water.' },
  { id: 'lucky', name: 'Lucky Elixir', color: '#4ad86a', mix: ['clover', 'star', 'honey'], ask: 'I have a big test tomorrow. I need LUCK!', hint: 'Luck, a wish and a treat.' },
  { id: 'disguise', name: 'Leafy Disguise', color: '#5a9a3a', mix: ['clover', 'mint', 'shroom'], ask: 'I want to look just like a bush so I win hide and seek!', hint: 'Everything green and growing.' },
  { id: 'rainbow', name: 'Rainbow Potion', color: 'rainbow', mix: ['rainbow', 'petal', 'star'], ask: 'Make my fur every color at once!', hint: 'A rainbow, a flower and a star.' },
  { id: 'thunder', name: 'Thunder Tonic', color: '#ffe04a', mix: ['thunder', 'pepper', 'feather'], ask: 'I want to fly like a lightning bolt!', hint: 'Thunder, fire and flight.' },
  { id: 'clear', name: 'Crystal Clear', color: '#e8ffff', mix: ['crystal', 'dew', 'frost'], ask: 'My glasses are always foggy. Something crystal clear!', hint: 'A crystal, water and ice.' },
  { id: 'timefreeze', name: 'Time Freeze', color: '#a8c8ff', mix: ['crystal', 'moon', 'frost'], ask: 'Recess is too short! Can you stop time?', hint: 'Crystal, night and ice: everything stops.' },
  { id: 'animaltalk', name: 'Critter Chatter', color: '#ffb84a', mix: ['rainbow', 'feather', 'clover'], ask: 'I want to talk to the birds!', hint: 'A rainbow, a feather and luck.' },
  { id: 'everything', name: 'Potion of Everything', color: 'rainbow', mix: ['rainbow', 'thunder', 'crystal', 'star'], ask: 'Legend says there\'s a potion that does EVERYTHING...', hint: 'The four rarest, most magic things in the world.' },
];
const keyOf = (mix: IId[]) => [...mix].sort().join('+');
const RECIPE = new Map(POTIONS.map((p) => [keyOf(p.mix), p]));
/** What the owl asks to name one ingredient of a recipe. It never tells the last one. */
const clueCost = (p: Potion, told: number) => (10 + 15 * potTier(p)) * (told + 1);
const potTier = (p: Potion) => Math.max(...p.mix.map((i) => ING[i].tier));
const potValue = (p: Potion) => Math.round(p.mix.reduce((a, i) => a + ING[i].price, 0) * 2.6 + 6 * potTier(p) + (p.id === 'everything' ? 400 : 0));

type UId = 'cauldron' | 'stir' | 'batch' | 'cozy' | 'plots' | 'fert' | 'cat' | 'sign' | 'shelf';
const UPS: { id: UId; name: string; e: string; desc: (l: number) => string; costs: number[]; stars?: number[] }[] = [
  { id: 'cauldron', name: 'Bigger Cauldron', e: '🫕', desc: (l) => `Holds ${l + 3} ingredients`, costs: [250, 4000], stars: [2, 6] },
  { id: 'stir', name: 'Magic Spoon', e: '🥄', desc: () => 'Brews faster', costs: [80, 250, 700, 1600] },
  { id: 'batch', name: 'Big Batches', e: '🧪', desc: (l) => `Each brew makes ${l + 2} potions`, costs: [200, 900, 3000], stars: [1, 3, 5] },
  { id: 'cozy', name: 'Cozy Decor', e: '🪴', desc: () => 'Customers wait longer and tip more', costs: [60, 200, 600, 1500, 3500] },
  { id: 'plots', name: 'Garden Plot', e: '🌱', desc: (l) => `Plot number ${l + 4}`, costs: [50, 120, 300, 600, 1000, 1800] },
  { id: 'fert', name: 'Fairy Fertilizer', e: '🧚', desc: () => 'Plants grow faster and give more', costs: [100, 400, 1200, 3000] },
  { id: 'cat', name: 'Shop Cat', e: '🐈', desc: (l) => l ? 'Serves faster' : 'Serves customers for you if you have the potion', costs: [600, 2500], stars: [2, 4] },
  { id: 'sign', name: 'Fancy Sign', e: '🪧', desc: () => 'More customers come by', costs: [90, 350, 1000, 2500] },
  { id: 'shelf', name: 'Golden Shelf', e: '🏆', desc: () => 'Potions sell for 12% more', costs: [300, 1000, 2600, 6000] },
];
const STAR_XP = [0, 0, 25, 80, 180, 360, 650, 1100]; // xp needed for 1..7 stars

interface Critter { kind: number; color: string; potion: string; patience: number; max: number; x: number; leaving: number; happy: boolean; vip?: boolean }
interface Plot { ing: IId | null; at: number; ms: number }
interface Save {
  coins: number; xp: number; pantry: Partial<Record<IId, number>>; stock: Record<string, number>; found: string[]; up: Partial<Record<UId, number>>;
  plots: Plot[]; served: number; brewed: number; muted: boolean; won: boolean; tried: string[]; /** Ingredients the owl has told you, by recipe. */ clues: Record<string, number>;
}
function loadSave(): Save {
  const f: Save = { clues: {}, coins: 30, xp: 0, pantry: { shroom: 3, mint: 3, dew: 3, honey: 2 }, stock: {}, found: [], up: {}, plots: [{ ing: null, at: 0, ms: 0 }, { ing: null, at: 0, ms: 0 }, { ing: null, at: 0, ms: 0 }], served: 0, brewed: 0, muted: false, won: false, tried: [] };
  try { return { ...f, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { return f; }
}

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
    plop: () => tone(300 + Math.random() * 100, 0.15, 'sine', 0.1, -150),
    bubble: () => tone(500 + Math.random() * 400, 0.06, 'sine', 0.03, 300),
    ding: () => [880, 1320].forEach((f, i) => tone(f, 0.15, 'triangle', 0.08, 0, i * 0.08)),
    coin: () => { tone(1200, 0.07, 'square', 0.04); tone(1600, 0.1, 'square', 0.04, 0, 0.06); },
    sludge: () => tone(160, 0.4, 'sawtooth', 0.06, -80),
    found: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, 0, i * 0.09)),
    bell: () => { tone(1568, 0.5, 'sine', 0.06); tone(2093, 0.5, 'sine', 0.04, 0, 0.02); },
    close() { void ac?.close(); },
  };
}

function drawBottle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, t: number, known = true) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-4, -18); ctx.lineTo(-4, -10); ctx.quadraticCurveTo(-13, -6, -13, 4); ctx.quadraticCurveTo(-13, 14, 0, 14); ctx.quadraticCurveTo(13, 14, 13, 4); ctx.quadraticCurveTo(13, -6, 4, -10); ctx.lineTo(4, -18); ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  ctx.save(); ctx.clip();
  if (!known) ctx.fillStyle = '#5a4a5a';
  else if (color === 'rainbow') { const g = ctx.createLinearGradient(-13, 0, 13, 0); ['#ff4a4a', '#ffb84a', '#ffe84a', '#4ad86a', '#4ab8ff', '#a84aff'].forEach((c, i) => g.addColorStop(i / 5, c)); ctx.fillStyle = g; }
  else ctx.fillStyle = color;
  ctx.fillRect(-14, -4 + Math.sin(t * 3 + x) * 1, 28, 20);
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(-4, 6 - ((t * 8 + x) % 10), 1.5, 0, 7); ctx.arc(3, 9 - ((t * 6 + x * 2) % 12), 1.2, 0, 7); ctx.fill();
  ctx.restore();
  ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = '#a8703a'; ctx.fillRect(-5, -22, 10, 6); ctx.strokeRect(-5, -22, 10, 6);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-9, -2, 2.5, 8);
  if (!known) { ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 5); }
  ctx.restore();
}

// the critter customers: bunny, bear, cat, owl, fox, mouse, frog, hedgehog
const CRITTERS = [
  { name: 'Bunny', color: '#f4e8e0' }, { name: 'Bear', color: '#a8703a' }, { name: 'Cat', color: '#ffb05a' }, { name: 'Owl', color: '#a88ad8' },
  { name: 'Fox', color: '#ff7a3a' }, { name: 'Mouse', color: '#b8b8c8' }, { name: 'Frog', color: '#6ac86a' }, { name: 'Hedgehog', color: '#c8a070' },
];
function drawCritter(ctx: CanvasRenderingContext2D, kind: number, color: string, x: number, y: number, s: number, t: number, happy: boolean, sad: boolean) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 3 + kind) * 2); ctx.scale(s, s);
  ctx.lineWidth = 3; ctx.strokeStyle = INK;
  // ears
  ctx.fillStyle = color;
  if (kind === 0) { for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 12, -48, 8, 22, sd * 0.15, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffb0c8'; ctx.beginPath(); ctx.ellipse(sd * 12, -46, 4, 15, sd * 0.15, 0, 7); ctx.fill(); ctx.fillStyle = color; } }
  else if (kind === 1 || kind === 5) { for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 22, -26, kind === 5 ? 14 : 10, 0, 7); ctx.fill(); ctx.stroke(); } }
  else if (kind === 2 || kind === 4) { for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 8, -28); ctx.lineTo(sd * 22, -48); ctx.lineTo(sd * 26, -18); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  else if (kind === 3) { for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 10, -26); ctx.lineTo(sd * 22, -40); ctx.lineTo(sd * 24, -20); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  else if (kind === 7) { ctx.fillStyle = '#6a4a2a'; ctx.beginPath(); for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI, r = i % 2 ? 40 : 30; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r - 6); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = color; }
  // body and head
  ctx.beginPath(); ctx.ellipse(0, 30, 26, 22, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -8, kind === 6 ? 32 : 28, kind === 6 ? 22 : 26, 0, 0, 7); ctx.fill(); ctx.stroke();
  if (kind === 6) { for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 14, -26, 10, 0, 7); ctx.fill(); ctx.stroke(); } }
  // face
  const ey = kind === 6 ? -26 : -12;
  if (kind === 3) { ctx.fillStyle = '#fff'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 10, ey, 9, 0, 7); ctx.fill(); ctx.stroke(); } }
  ctx.fillStyle = INK;
  for (const sd of [-1, 1]) {
    if (happy) { ctx.beginPath(); ctx.arc(sd * 10, ey + 2, 4, Math.PI, 0); ctx.lineWidth = 2.5; ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(sd * 10, ey, 4, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sd * 10 - 1.4, ey - 1.4, 1.3, 0, 7); ctx.fill(); ctx.fillStyle = INK; }
  }
  if (kind === 3) { ctx.fillStyle = '#ffb02a'; ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(4, -4); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); }
  else if (kind === 4 || kind === 2) { ctx.fillStyle = '#fff4e8'; ctx.beginPath(); ctx.ellipse(0, 4, 12, 8, 0, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill(); }
  else if (kind !== 6) { ctx.fillStyle = kind === 0 || kind === 5 ? '#ff8aa8' : INK; ctx.beginPath(); ctx.arc(0, -2, 3.5, 0, 7); ctx.fill(); }
  ctx.lineWidth = 2.5; ctx.strokeStyle = INK;
  ctx.beginPath();
  if (sad) ctx.arc(0, 12, 6, Math.PI + 0.4, -0.4); else ctx.arc(0, 3, 7, 0.3, Math.PI - 0.3);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,150,.5)'; ctx.beginPath(); ctx.arc(-18, 0, 5, 0, 7); ctx.arc(18, 0, 5, 0, 7); ctx.fill();
  ctx.restore();
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Bubble & Brew';
    const save = loadSave();
    const sfx = makeSfx(save);
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };
    const ul = (id: UId) => save.up[id] ?? 0;
    const stars = () => { let s = 1; for (let i = 1; i < STAR_XP.length; i++) if (save.xp >= STAR_XP[i]) s = i; return Math.min(7, s); };
    const tierOpen = (tier: number) => stars() >= TIER_STARS[tier];
    const slots = () => 2 + ul('cauldron');

    root.innerHTML = `<div class="bb">
      <div class="bb-scene"><canvas></canvas>
        <div class="bb-hud"><span class="bb-pill">🪙 <b data-h="coins"></b></span><span class="bb-pill bb-stars" data-h="stars"></span><span class="bb-pill">📖 <b data-h="found"></b>/${POTIONS.length}</span><button data-a="mute"></button></div>
      </div>
      <div class="bb-bottom"><div class="bb-tabs" data-tabs></div><div class="bb-body" data-body></div></div>
      <div class="bb-toast" data-toast hidden></div>
      <div class="bb-ov" data-ov><div class="bb-card" data-card></div></div>
    </div>`;
    const wrap = root.firstElementChild as HTMLElement;
    const cv = wrap.querySelector('canvas')!;
    const ctx = cv.getContext('2d')!;
    const scene = wrap.querySelector<HTMLElement>('.bb-scene')!;
    const body = wrap.querySelector<HTMLElement>('[data-body]')!;
    const tabsEl = wrap.querySelector<HTMLElement>('[data-tabs]')!;
    const toastEl = wrap.querySelector<HTMLElement>('[data-toast]')!;
    const ov = wrap.querySelector<HTMLElement>('[data-ov]')!;
    const card = wrap.querySelector<HTMLElement>('[data-card]')!;
    const muteBtn = wrap.querySelector<HTMLElement>('[data-a="mute"]')!;
    muteBtn.textContent = save.muted ? '🔇' : '🔊';
    let toastT = 0;
    const toast = (s: string) => { toastEl.innerHTML = s; toastEl.hidden = false; toastEl.style.opacity = '1'; toastT = 2.8; };

    let W = 0, H = 0, dpr = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = scene.clientWidth; H = scene.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
    const ro = new ResizeObserver(resize); ro.observe(scene); resize();

    let tab: 'brew' | 'garden' | 'market' | 'book' | 'shop' = 'brew';
    let pot: IId[] = [];
    let brewing: { t: number; max: number; mix: IId[] } | null = null;
    let queue: Critter[] = [];
    let nextCustomer = 3;
    let catT = 0;
    let splash: { t: number; color: string } | null = null;
    let lastStars = stars();
    // Advanced mode: rush hours and a power card for every 6 customers
    let rush = 0, rushIn = 60, servedNow = 0;
    resetPerks();

    // ---------- friends
    // Every player keeps their own shop. A friend's sale sends you a tip, and a friend's discovery sends you a hint.
    let earned = 0;
    const friends = together<{ x: number }>(root, { game: GAME_ID, unit: ' 🪙' });
    friends.playing(true);
    onBoost('cash', () => { save.coins += pile(60, save.xp * 10); persist(); render(); });
    friends.listen<{ pay: number }>('sold', (from, d) => {
      const tip = Math.max(1, Math.round(Math.min((Number(d?.pay) || 0) * 0.2, 10 + save.xp / 2)));
      save.coins += tip;
      toast(`${esc(from.name)} sold a potion! You got a tip: <b>🪙 ${tip}</b>`);
      persist(); render();
    });
    friends.listen<{ id: string }>('found', (from, d) => {
      const p = POTIONS.find((x) => x.id === d?.id);
      if (!p) return;
      const hint = save.found.includes(p.id) ? '' : ` Psst: it has ${ING[p.mix[0]].e} ${ING[p.mix[0]].name} in it.`;
      toast(`📖 ${esc(from.name)} found <b>${p.name}</b>!${hint}`);
    });

    // ---------- customers
    function brewablePotions() {
      return POTIONS.filter((p) => p.id !== 'everything' && p.mix.length <= slots() && p.mix.every((i) => tierOpen(ING[i].tier)));
    }
    function newCustomer() {
      const pool = brewablePotions();
      if (!pool.length) return;
      const known = pool.filter((p) => save.found.includes(p.id)), unknown = pool.filter((p) => !save.found.includes(p.id));
      // mostly potions you know (and have!), sometimes a new one so you go looking
      const inStock = known.filter((p) => (save.stock[p.id] ?? 0) > 0);
      let p: Potion;
      const r = Math.random();
      if (inStock.length && r < 0.45) p = inStock[(Math.random() * inStock.length) | 0];
      else if (unknown.length && (r < 0.75 || !known.length)) p = unknown[(Math.random() * unknown.length) | 0];
      else p = (known.length ? known : pool)[(Math.random() * (known.length || pool.length)) | 0];
      const k = (Math.random() * CRITTERS.length) | 0;
      const vip = advanced() && Math.random() < 0.14 + 0.08 * perk('vip');
      const max = (55 + 14 * ul('cozy') + potTier(p) * 10) * (1 + 0.2 * perk('calm')) * (vip ? 0.65 : 1);
      if (vip) toast('👑 A golden customer! They pay five times as much, but they’re in a hurry.');
      queue.push({ kind: k, color: CRITTERS[k].color, potion: p.id, patience: max, max, x: 1.3, leaving: 0, happy: false, vip });
      sfx.bell();
    }
    function serve(c: Critter, byCat = false) {
      const p = POTIONS.find((x) => x.id === c.potion)!;
      if ((save.stock[p.id] ?? 0) <= 0) return false;
      save.stock[p.id]--;
      const tip = c.patience / c.max;
      const pay = Math.round(potValue(p) * (1 + 0.12 * ul('shelf')) * (1 + tip * (0.3 + 0.08 * ul('cozy'))) * (1 + 0.15 * perk('pay')) * (c.vip ? 5 : 1) * (rush > 0 ? 2 : 1) * (modOn('rich') ? 5 : 1));
      earned += pay; friends.score(earned); friends.send('sold', { pay });
      save.coins += pay; save.xp += 3 + potTier(p) * 3; save.served++;
      c.happy = true; c.leaving = 1;
      sfx.coin();
      toast(`${byCat ? '🐈 ' : ''}${CRITTERS[c.kind].name} paid <b>🪙 ${pay}</b> for ${p.name}!`);
      recordStat(GAME_ID, 'Customers served');
      gameEvent('coin');
      if (++servedNow % 6 === 0) offerCards(`${servedNow} happy customers!`, CARDS);
      persist(); checkStars(); render();
      return true;
    }
    function checkStars() {
      const s = stars();
      if (s > lastStars) {
        lastStars = s;
        const t = TIER_STARS.indexOf(s);
        showCard(`<h2>⭐ ${s} stars!</h2><p>Your shop is getting famous!</p>${t > 0 ? `<p>New ingredients: ${INGS.filter((i) => i.tier === t).map((i) => `${i.e} ${i.name}`).join(', ')}</p>` : ''}<p>New upgrades may be open in the 🏪 Upgrades tab.</p><button class="bb-btn" data-a="close">Yay!</button>`);
        sfx.found();
      }
    }

    // ---------- brewing
    function addToPot(id: IId) {
      if (brewing) return;
      if ((save.pantry[id] ?? 0) <= 0 && !modOn('endless')) { toast(`No ${ING[id].name} left. Buy some at the 🧺 Market or grow it in the 🌱 Garden.`); return; }
      if (pot.length >= slots()) { toast('The cauldron is full! Press Stir.'); return; }
      if (!modOn('endless')) save.pantry[id]!--;
      pot.push(id); sfx.plop(); render();
    }
    function takeFromPot(i: number) {
      if (brewing || !pot[i]) return;
      const id = pot.splice(i, 1)[0];
      if (!modOn('endless')) save.pantry[id] = (save.pantry[id] ?? 0) + 1;
      render();
    }
    const clues = (p: Potion) => save.clues[p.id] ?? 0;
    function stir() {
      if (brewing || pot.length < 2) { if (pot.length < 2) toast('Put in at least 2 ingredients.'); return; }
      const max = modOn('quick') ? 0.2 : Math.max(1, 4 - 0.7 * ul('stir')) * Math.pow(0.8, perk('spoon'));
      brewing = { t: 0, max, mix: [...pot] }; pot = []; render();
    }
    function finishBrew() {
      if (!brewing) return;
      const mix = brewing.mix; brewing = null;
      const p = RECIPE.get(keyOf(mix));
      const k = keyOf(mix);
      if (!save.tried.includes(k)) save.tried.push(k);
      if (!p) {
        sfx.sludge();
        // a helpful hint: are we close to something?
        const close = POTIONS.find((q) => !save.found.includes(q.id) && q.mix.length > mix.length && mix.every((i) => q.mix.includes(i)) && new Set(mix).size === mix.length);
        const near = POTIONS.find((q) => !save.found.includes(q.id) && q.mix.length === mix.length && q.mix.filter((i) => mix.includes(i)).length === mix.length - 1);
        splash = { t: 1, color: '#6a5a3a' };
        toast(`🤢 Gloopy sludge! ${close && close.mix.length <= slots() ? 'It smelled <b>almost right</b>... maybe it needs one more thing?' : near ? 'Hmm, <b>one</b> of those was right for something!' : 'That doesn\'t make anything.'}`);
        persist(); render(); return;
      }
      const n = (1 + ul('batch') + (modOn('batch') ? 3 : 0)) * (Math.random() < 0.18 * perk('twin') ? 2 : 1);
      if (Math.random() < 0.18 * perk('thrift')) { const back = mix[(Math.random() * mix.length) | 0]; save.pantry[back] = (save.pantry[back] ?? 0) + 1; }
      save.stock[p.id] = (save.stock[p.id] ?? 0) + n; save.brewed += n; save.xp += 1;
      recordStat(GAME_ID, 'Potions brewed', n);
      splash = { t: 1, color: p.color === 'rainbow' ? '#ff8ad8' : p.color };
      if (!save.found.includes(p.id)) {
        friends.send('found', { id: p.id });
        save.found.push(p.id); save.xp += 8 + potTier(p) * 6;
        recordBest(GAME_ID, 'Recipes found', save.found.length);
        sfx.found();
        if (p.id === 'everything') {
          save.won = true; save.coins += 5000;
          recordStat(GAME_ID, 'Potion of Everything');
          showCard(`<canvas width="180" height="240" data-bottle="${p.id}"></canvas><h2>🌟 THE POTION OF EVERYTHING! 🌟</h2><p>You brewed the most magic potion in the world! Every critter in the woods comes to cheer. You are a <b>Master Brewer</b>!</p><p>+🪙 5,000</p><p>Keep going: can you find every recipe and fill every shelf?</p><button class="bb-btn" data-a="close">Amazing!</button>`);
        } else showCard(`<canvas width="180" height="240" data-bottle="${p.id}"></canvas><h2>New recipe!</h2><p><b>${p.name}</b><br>${p.mix.map((i) => ING[i].e).join(' + ')}</p><p>It's in your 📖 Recipe Book now. Made ${n}.</p><button class="bb-btn" data-a="close">Brew more!</button>`);
      } else { sfx.ding(); toast(`Made ${n} × <b>${p.name}</b>!`); }
      persist(); checkStars(); render();
    }

    // ---------- garden
    function growMs(id: IId) { return ING[id].grow * 1000 * Math.pow(0.8, ul('fert')) * (modOn('green') ? 0.1 : 1); }
    function plotTap(i: number) {
      const pl = save.plots[i];
      if (!pl) return;
      if (pl.ing && Date.now() - pl.at >= pl.ms) {
        const n = 3 + ul('fert') + (Math.random() < 0.3 ? 1 : 0);
        save.pantry[pl.ing] = (save.pantry[pl.ing] ?? 0) + n;
        toast(`Picked ${n} × ${ING[pl.ing].e} ${ING[pl.ing].name}!`);
        sfx.ding(); pl.ing = null; persist(); render();
        return;
      }
      if (pl.ing) return;
      picking = i; render();
    }
    let picking = -1;
    function plant(id: IId) {
      const pl = save.plots[picking];
      const cost = ING[id].price;
      if (!pl || pl.ing) return;
      if (save.coins < cost) { toast(`Seeds cost 🪙 ${cost}.`); return; }
      save.coins -= cost; pl.ing = id; pl.at = Date.now(); pl.ms = growMs(id); picking = -1; sfx.plop(); persist(); render();
    }

    // ---------- UI
    const cardQueue: string[] = [];
    function showCard(html: string) { if (ov.classList.contains('show')) { cardQueue.push(html); return; } card.innerHTML = html; ov.classList.add('show'); }
    function closeCard() { ov.classList.remove('show'); const next = cardQueue.shift(); if (next) showCard(next); render(); }
    /** The magic nose mod: is this what the customer's potion still needs? */
    const sniffed = (id: IId) => {
      const c = queue[0];
      if (!modOn('nose') || !c || c.leaving) return false;
      return POTIONS.find((x) => x.id === c.potion)!.mix.includes(id) && !pot.includes(id);
    };
    const ingBtn = (i: Ing, extra = '') => {
      const open = tierOpen(i.tier), n = save.pantry[i.id] ?? 0;
      return `<button class="bb-ing ${!open ? 'locked' : n ? '' : 'zero'} ${open && sniffed(i.id) ? 'sniff' : ''}" ${extra} data-ing="${i.id}" title="${i.name}"><span class="e">${open ? i.e : '🔒'}</span><small>${open ? i.name : `${TIER_STARS[i.tier]}⭐`}</small>${open ? `<span class="n">${n}</span>` : ''}</button>`;
    };
    function render() {
      (wrap.querySelector('[data-h="coins"]') as HTMLElement).textContent = save.coins.toLocaleString();
      (wrap.querySelector('[data-h="stars"]') as HTMLElement).textContent = '★'.repeat(stars()) + '☆'.repeat(7 - stars());
      (wrap.querySelector('[data-h="found"]') as HTMLElement).textContent = String(save.found.length);
      const ready = save.plots.some((p) => p.ing && Date.now() - p.at >= p.ms);
      tabsEl.innerHTML = ([['brew', '🫕 Brew'], ['garden', `🌱 Garden${ready ? ' <span class="dot">●</span>' : ''}`], ['market', '🧺 Market'], ['book', '📖 Book'], ['shop', '🏪 Upgrades']] as const)
        .map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('');
      let h = '';
      if (tab === 'brew') {
        const sl = Array.from({ length: slots() }, (_, i) => pot[i] ? `<button class="bb-slot full" data-slot="${i}">${ING[pot[i]].e}</button>` : `<div class="bb-slot"></div>`).join('<b>+</b>');
        h = `<div class="bb-slots">${sl}</div>
          <div class="bb-row"><button class="bb-btn" data-a="stir" ${brewing || pot.length < 2 ? 'disabled' : ''}>${brewing ? '🫧 Brewing…' : '🥄 Stir!'}</button></div>
          <div class="bb-row">${INGS.map((i) => ingBtn(i)).join('')}</div>
          <h3 class="bb-h">Your potion shelf</h3>${shelfHtml(true)}`;
      } else if (tab === 'garden') {
        if (picking >= 0) {
          h = `<h3 class="bb-h">What should grow here? (seeds cost the ingredient's price)</h3><div class="bb-row">${INGS.filter((i) => tierOpen(i.tier)).map((i) => `<button class="bb-ing" data-plant="${i.id}"><span class="e">${i.e}</span><small>🪙 ${i.price}</small><small>${Math.round(growMs(i.id) / 1000)}s</small></button>`).join('')}</div><div class="bb-row"><button class="bb-btn alt" data-a="cancel">Back</button></div>`;
        } else {
          h = `<h3 class="bb-h">Tap an empty plot to plant. Plants keep growing while you're away!</h3><div class="bb-plots">${save.plots.map((p, i) => {
            if (!p.ing) return `<button class="bb-plot" data-plot="${i}"><span class="e">🟫</span><small>Plant</small></button>`;
            const k = Math.min(1, (Date.now() - p.at) / p.ms);
            return k >= 1 ? `<button class="bb-plot ready" data-plot="${i}"><span class="e">${ING[p.ing].e}</span><small>Pick!</small></button>`
              : `<button class="bb-plot" data-plot="${i}"><span class="e">${k < 0.5 ? '🌱' : '🌿'}</span><small>${ING[p.ing].name}</small><span class="bb-bar"><i style="width:${k * 100}%"></i></span></button>`;
          }).join('')}</div>`;
        }
      } else if (tab === 'market') {
        h = `<h3 class="bb-h">Buy ingredients</h3><div class="bb-row">${INGS.map((i) => tierOpen(i.tier)
          ? `<div style="display:flex;flex-direction:column;gap:4px;align-items:center">${ingBtn(i, 'disabled')}<button class="bb-btn sm" data-buy="${i.id}" data-n="1">🪙 ${i.price}</button><button class="bb-btn sm" data-buy="${i.id}" data-n="5">5 for ${i.price * 5}</button></div>`
          : ingBtn(i)).join('')}</div>
          <h3 class="bb-h">Sell extra potions to the traveling wagon (half price)</h3>${shelfHtml(false, true)}`;
      } else if (tab === 'book') {
        h = `<h3 class="bb-h">Recipe Book: ${save.found.length} of ${POTIONS.length} found</h3><div class="bb-shelf">${POTIONS.map((p) => {
          const f = save.found.includes(p.id), open = p.mix.every((i) => tierOpen(ING[i].tier));
          return `<div class="bb-pot ${f ? '' : 'unknown'}"><canvas width="60" height="80" data-bottle="${f ? p.id : '?'}"></canvas><span><b>${f ? p.name : '???'}</b>${f ? p.mix.map((i) => ING[i].e).join(' + ') : `<i>${open ? p.hint : 'Needs ingredients you don\'t have yet.'}</i>`}${!f && open && clues(p) ? `<br><b>${p.mix.slice(0, clues(p)).map((i) => ING[i].e).join(' + ')} + ?</b>` : ''}<br><small>${p.mix.length} ingredients${f ? ` · sells 🪙 ${potValue(p)}` : ''}</small>
            ${!f && open && clues(p) < p.mix.length - 1 ? `<button class="bb-btn sm" data-clue="${p.id}">🦉 Ask the owl: 🪙 ${clueCost(p, clues(p))}</button>` : ''}</span></div>`;
        }).join('')}</div>`;
      } else {
        h = `<div class="bb-ups">${UPS.map((u) => {
          const l = ul(u.id), max = l >= u.costs.length, need = u.stars?.[l] ?? 0, locked = !max && stars() < need;
          return `<button class="bb-up" data-up="${u.id}" ${locked ? 'style="opacity:.55"' : ''}><span class="e">${u.e}</span><b>${u.name}${l ? ` ${l}` : ''}</b><small>${max ? 'All done!' : u.desc(l)}</small><span class="c">${max ? 'MAX' : locked ? `Needs ${need}⭐` : `🪙 ${u.costs[l].toLocaleString()}`}</span></button>`;
        }).join('')}</div>
        <p style="text-align:center"><small>Potions brewed: ${save.brewed} · Customers served: ${save.served}${save.won ? ' · 🌟 Master Brewer' : ''}</small></p>`;
      }
      body.innerHTML = h;
      body.querySelectorAll<HTMLCanvasElement>('[data-bottle]').forEach((c) => {
        const p = POTIONS.find((x) => x.id === c.dataset.bottle);
        const pc = c.getContext('2d')!; pc.clearRect(0, 0, c.width, c.height);
        drawBottle(pc, c.width / 2, c.height * 0.58, c.width / 30, p?.color ?? '#888', 0, !!p);
      });
    }
    function shelfHtml(serveBtns: boolean, sellBtns = false) {
      const list = POTIONS.filter((p) => (save.stock[p.id] ?? 0) > 0);
      if (!list.length) return `<p style="text-align:center"><small>No potions yet. Put 2 ingredients in the cauldron and stir!</small></p>`;
      const want = queue[0] && queue[0].x <= 0.05 && !queue[0].leaving ? queue[0].potion : '';
      return `<div class="bb-shelf">${list.map((p) => `<div class="bb-pot"><canvas width="60" height="80" data-bottle="${p.id}"></canvas><span><b>${p.name}</b><small>🪙 ${potValue(p)}</small></span><span class="x">×${save.stock[p.id]}</span>
        ${serveBtns && want === p.id ? `<button class="bb-btn sm" data-a="serve">Give!</button>` : ''}${sellBtns ? `<button class="bb-btn sm" data-sell="${p.id}">Sell 🪙 ${Math.ceil(potValue(p) / 2)}</button>` : ''}</div>`).join('')}</div>`;
    }

    // ---------- scene drawing
    function draw(t: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = 'round';
      // wall and floor
      const wall = ctx.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, '#5a3a5a'); wall.addColorStop(1, '#7a4a5a');
      ctx.fillStyle = wall; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2;
      for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H * 0.72); ctx.stroke(); }
      // window with the moon and trees
      const wx = W * 0.06, wy = H * 0.2, ww = Math.min(140, W * 0.18), wh = ww * 0.8;
      ctx.fillStyle = '#1a2a5a'; ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = '#fff6c0'; ctx.beginPath(); ctx.arc(wx + ww * 0.7, wy + wh * 0.3, ww * 0.12, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a4a3a'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(wx + i * ww / 3 - 10, wy + wh); ctx.lineTo(wx + i * ww / 3 + 8, wy + wh * 0.45); ctx.lineTo(wx + i * ww / 3 + 26, wy + wh); ctx.fill(); }
      ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 6; ctx.strokeRect(wx, wy, ww, wh); ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
      // shelves with your potions
      const sx0 = W * 0.3, sw = W * 0.4;
      const list = POTIONS.filter((p) => (save.stock[p.id] ?? 0) > 0);
      for (let row = 0; row < 2; row++) {
        const y = H * (0.3 + row * 0.22);
        ctx.fillStyle = ul('shelf') ? '#e0b040' : '#a8703a'; ctx.fillRect(sx0, y, sw, 8); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(sx0, y, sw, 8);
        const per = Math.max(1, Math.floor(sw / 34));
        list.slice(row * per, row * per + per).forEach((p, i) => drawBottle(ctx, sx0 + 18 + i * 34, y - 15, 1, p.color, t));
      }
      // floor and counter
      ctx.fillStyle = '#8a5a3a'; ctx.fillRect(0, H * 0.72, W, H * 0.28);
      ctx.fillStyle = 'rgba(0,0,0,.15)'; for (let x = 0; x < W; x += 60) ctx.fillRect(x, H * 0.72, 3, H * 0.28);
      if (ul('cozy') > 0) { ctx.font = `${Math.round(H * 0.12)}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('🪴', W * 0.04 + 20, H * 0.78); if (ul('cozy') > 2) ctx.fillText('🕯️', W * 0.27, H * 0.28); }
      // customer at the counter
      queue.forEach((c, i) => {
        const x = W * (0.82 + c.x * 0.3) + i * 70, y = H * 0.55;
        if (c.vip && !c.leaving) { ctx.font = '30px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'rgba(255,214,70,.35)'; ctx.beginPath(); ctx.arc(x, y, 58 + Math.sin(t * 4) * 4, 0, 7); ctx.fill(); ctx.fillText('👑', x, y - 62); }
        if (i === 0 || c.x > 0) drawCritter(ctx, c.kind, c.color, x, y, Math.min(1, H / 260), t, c.happy, c.patience < c.max * 0.25 && !c.happy);
      });
      ctx.fillStyle = '#c88a4a'; ctx.fillRect(W * 0.62, H * 0.66, W * 0.38, H * 0.34); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(W * 0.62, H * 0.66, W * 0.38 + 4, H * 0.34 + 4);
      ctx.fillStyle = '#a86a3a'; ctx.fillRect(W * 0.62, H * 0.66, W * 0.38, 10);
      if (ul('cat')) { // the shop cat napping (or working)
        const cx = W * 0.68, cy = H * 0.64;
        ctx.fillStyle = '#ffb05a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(cx, cy, 24, 13, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx - 20, cy - 8, 11, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - 28, cy - 14); ctx.lineTo(cx - 28, cy - 24); ctx.lineTo(cx - 20, cy - 17); ctx.moveTo(cx - 16, cy - 17); ctx.lineTo(cx - 12, cy - 25); ctx.lineTo(cx - 11, cy - 13); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx - 24, cy - 8, 2.5, 0, Math.PI); ctx.arc(cx - 16, cy - 8, 2.5, 0, Math.PI); ctx.stroke();
        if (catT <= 0) { ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('z', cx - 4, cy - 22 - Math.sin(t * 2) * 3); ctx.fillText('Z', cx + 4, cy - 32 - Math.sin(t * 2) * 3); }
      }
      // the cauldron
      const kx = W * 0.47, ky = H * 0.82, kr = Math.min(W * 0.12, H * 0.22);
      // fire
      for (let i = 0; i < 5; i++) {
        const fx = kx - kr * 0.6 + i * kr * 0.3, fh = kr * (0.3 + 0.12 * Math.sin(t * 12 + i * 2));
        ctx.fillStyle = '#ff7a2a'; ctx.beginPath(); ctx.moveTo(fx - 10, ky + kr * 0.55); ctx.quadraticCurveTo(fx, ky + kr * 0.55 - fh * 2, fx + 10, ky + kr * 0.55); ctx.fill();
        ctx.fillStyle = '#ffe04a'; ctx.beginPath(); ctx.moveTo(fx - 5, ky + kr * 0.55); ctx.quadraticCurveTo(fx, ky + kr * 0.55 - fh, fx + 5, ky + kr * 0.55); ctx.fill();
      }
      ctx.fillStyle = '#2a2430'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(kx, ky, kr, kr * 0.62, 0, 0, Math.PI); ctx.lineTo(kx - kr, ky); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(kx, ky - kr * 0.05, kr * 1.02, kr * 0.75, 0, Math.PI * 1.05, Math.PI * 1.95, false); ctx.fill();
      // liquid color: mix of what's in it
      let liq = '#4a8a5a';
      const inside = brewing ? brewing.mix : pot;
      if (inside.length) {
        const p = RECIPE.get(keyOf(inside));
        liq = brewing && p && brewing.t > brewing.max * 0.5 ? (p.color === 'rainbow' ? `hsl(${(t * 120) % 360},80%,60%)` : p.color) : ['#6ab86a', '#8a6ad8', '#d86a8a', '#d8b84a', '#4ab8d8'][inside.reduce((a, i) => a + i.length, 0) % 5];
      }
      ctx.beginPath(); ctx.ellipse(kx, ky - kr * 0.32, kr * 0.92, kr * 0.22, 0, 0, 7); ctx.fillStyle = liq; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#1a1420'; ctx.stroke();
      // bubbles
      const bn = brewing ? 10 : 4;
      for (let i = 0; i < bn; i++) {
        const k = ((t * (brewing ? 1.6 : 0.6) + i * 0.37) % 1);
        const bx = kx + Math.sin(i * 7.3) * kr * 0.7, by = ky - kr * 0.32 - k * kr * (brewing ? 0.9 : 0.4);
        ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(bx, by, 3 + (i % 3) * 2 + k * 4, 0, 7); ctx.fillStyle = liq; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
        if (brewing && k < 0.03 && Math.random() < 0.3) sfx.bubble();
      }
      ctx.globalAlpha = 1;
      // the spoon
      if (brewing) {
        const a = t * 6;
        ctx.save(); ctx.translate(kx + Math.cos(a) * kr * 0.4, ky - kr * 0.35 + Math.sin(a) * kr * 0.08); ctx.rotate(0.4);
        ctx.fillStyle = ul('stir') ? '#ffd84a' : '#c8945a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.fillRect(-4, -kr * 0.9, 8, kr * 0.9); ctx.strokeRect(-4, -kr * 0.9, 8, kr * 0.9);
        ctx.restore();
        ctx.fillStyle = '#fff'; ctx.fillRect(kx - kr * 0.6, ky + kr * 0.7, kr * 1.2, 7);
        ctx.fillStyle = '#b85a9a'; ctx.fillRect(kx - kr * 0.6, ky + kr * 0.7, kr * 1.2 * (brewing.t / brewing.max), 7);
      }
      if (splash) {
        ctx.globalAlpha = splash.t;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, d = (1 - splash.t) * kr * 1.4; ctx.fillStyle = splash.color; ctx.beginPath(); ctx.arc(kx + Math.cos(a) * d, ky - kr * 0.4 + Math.sin(a) * d * 0.6 - (1 - splash.t) * 20, 6, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      if (rush > 0) {
        ctx.fillStyle = `rgba(255,190,60,${0.1 + 0.05 * Math.sin(t * 6)})`; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(0, H - 6, W * (rush / 30), 6);
      }
      // speech bubble with the order
      const c = queue[0];
      if (c && c.x <= 0.05 && !c.leaving) {
        const p = POTIONS.find((x) => x.id === c.potion)!;
        const known = save.found.includes(p.id);
        const bw = Math.min(W * 0.42, 300), bx = Math.max(8, Math.min(W - bw - 10, W * 0.82 - bw - 40)), by = 80;
        ctx.font = `bold ${W < 500 ? 12 : 14}px ui-rounded, sans-serif`;
        const lines = wrapText(known ? `${p.name}, please!` : p.ask, bw - 20);
        const bh = 18 + lines.length * 17 + 14;
        ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        lines.forEach((l, i) => ctx.fillText(l, bx + 10, by + 10 + i * 17));
        const k = c.patience / c.max;
        ctx.fillStyle = '#eee'; ctx.fillRect(bx + 10, by + bh - 12, bw - 20, 6);
        ctx.fillStyle = k > 0.5 ? '#6ad84a' : k > 0.25 ? '#ffb84a' : '#ff4a4a'; ctx.fillRect(bx + 10, by + bh - 12, (bw - 20) * k, 6);
      }
    }
    function wrapText(s: string, w: number) {
      const out: string[] = []; let line = '';
      for (const word of s.split(' ')) { const tryL = line ? line + ' ' + word : word; if (ctx.measureText(tryL).width > w && line) { out.push(line); line = word; } else line = tryL; }
      if (line) out.push(line);
      return out;
    }

    // ---------- loop
    let raf = 0, lastT = 0, uiT = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - lastT) / 1000 || 0);
      lastT = now;
      if (toastT > 0) { toastT -= dt; if (toastT < 0.4) toastEl.style.opacity = '0'; if (toastT <= 0) toastEl.hidden = true; }
      if (splash) { splash.t -= dt * 1.5; if (splash.t <= 0) splash = null; }
      if (brewing) { brewing.t += dt; if (brewing.t >= brewing.max) finishBrew(); }
      if (!ov.classList.contains('show')) {
        if (advanced()) {
          if (rush > 0) { rush -= dt; if (rush <= 0) { rushIn = 80 + Math.random() * 40; toast('Rush hour is over. Phew!'); } }
          else if ((rushIn -= dt) <= 0) { rush = 30; toast('🔔 RUSH HOUR! Everybody pays double for 30 seconds!'); sfx.bell(); }
        } else rush = 0;
        nextCustomer -= dt * (rush > 0 ? 3 : 1);
        if (nextCustomer <= 0 && queue.length < (rush > 0 ? 5 : 3)) { newCustomer(); nextCustomer = Math.max(5, 16 - 2.2 * ul('sign')) * (0.7 + Math.random() * 0.6); }
        const before = queue[0];
        for (let i = 0; i < queue.length; i++) {
          const c = queue[i];
          if (c.leaving) { c.leaving -= dt; c.x += dt * 1.2; continue; }
          if (i === 0) { c.x = Math.max(0, c.x - dt * 1.5); if (c.x <= 0.05 && !modOn('patient')) c.patience -= dt; }
          else c.x = Math.max(0.15, c.x - dt);
          if (c.patience <= 0) { c.leaving = 1; toast(`😢 ${CRITTERS[c.kind].name} got tired of waiting.`); }
        }
        queue = queue.filter((c) => !(c.leaving < 0 || (c.leaving > 0 && c.x > 1.5)));
        if (queue[0] !== before) render();
        // the shop cat
        if (ul('cat') && queue[0] && queue[0].x <= 0.05 && !queue[0].leaving && (save.stock[queue[0].potion] ?? 0) > 0) {
          catT += dt;
          if (catT > (ul('cat') > 1 ? 1.2 : 3)) { serve(queue[0], true); catT = 0; }
        } else catT = 0;
      }
      uiT -= dt;
      if (uiT <= 0) { uiT = 1; if (tab === 'garden' && picking < 0) render(); else if (tab === 'brew') { const want = queue[0] && queue[0].x <= 0.05 && !queue[0].leaving; const has = !!body.querySelector('[data-a="serve"]'); if (want !== has) render(); } }
      draw(now / 1000);
      friends.share({ x: 0 });
      // friends watch from the corner of the shop
      friends.others().slice(0, 7).forEach((o, i) => {
        const x = 24 + i * 40, y = H - 8;
        drawBlocky(ctx, x, y + Math.sin(now / 300 + i) * 1.5, 40, lookOf(o.char));
        nameTag(ctx, o, x, y - 46, 10);
      });
      card.querySelectorAll<HTMLCanvasElement>('[data-bottle]').forEach((c) => { const p = POTIONS.find((x) => x.id === c.dataset.bottle); const pc = c.getContext('2d')!; pc.clearRect(0, 0, c.width, c.height); drawBottle(pc, c.width / 2, c.height * 0.58, c.width / 30, p?.color ?? '#888', now / 1000, true); });
    };

    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const tb = el.closest<HTMLElement>('[data-tab]');
      if (tb) { tab = tb.dataset.tab as typeof tab; picking = -1; render(); return; }
      const ig = el.closest<HTMLElement>('[data-ing]');
      if (ig && tab === 'brew') { const i = ING[ig.dataset.ing as IId]; if (tierOpen(i.tier)) addToPot(i.id); return; }
      const sl = el.closest<HTMLElement>('[data-slot]');
      if (sl) { takeFromPot(Number(sl.dataset.slot)); return; }
      const pl = el.closest<HTMLElement>('[data-plot]');
      if (pl) { plotTap(Number(pl.dataset.plot)); return; }
      const pt = el.closest<HTMLElement>('[data-plant]');
      if (pt) { plant(pt.dataset.plant as IId); return; }
      const cl = el.closest<HTMLElement>('[data-clue]');
      if (cl) {
        const p = POTIONS.find((x) => x.id === cl.dataset.clue)!, c = clueCost(p, clues(p));
        if (save.coins < c) { toast(`The owl wants 🪙 ${c}.`); return; }
        save.coins -= c;
        save.clues[p.id] = clues(p) + 1;
        const i = ING[p.mix[clues(p) - 1]];
        sfx.bell(); toast(`🦉 Hoo! It needs ${i.e} <b>${i.name}</b>.`);
        persist(); render(); return;
      }
      const by = el.closest<HTMLElement>('[data-buy]');
      if (by) {
        const i = ING[by.dataset.buy as IId], n = Number(by.dataset.n), c = i.price * n;
        if (save.coins < c) { toast(`You need 🪙 ${c - save.coins} more.`); return; }
        save.coins -= c; save.pantry[i.id] = (save.pantry[i.id] ?? 0) + n; sfx.coin(); persist(); render(); return;
      }
      const se = el.closest<HTMLElement>('[data-sell]');
      if (se) {
        const p = POTIONS.find((x) => x.id === se.dataset.sell)!;
        if ((save.stock[p.id] ?? 0) <= 0) return;
        save.stock[p.id]--; save.coins += Math.ceil(potValue(p) / 2); sfx.coin(); persist(); render(); return;
      }
      const up = el.closest<HTMLElement>('[data-up]');
      if (up) {
        const u = UPS.find((x) => x.id === up.dataset.up)!, l = ul(u.id);
        if (l >= u.costs.length) return;
        const need = u.stars?.[l] ?? 0;
        if (stars() < need) { toast(`You need ${need} ⭐ for that. Serve customers and find recipes!`); return; }
        if (save.coins < u.costs[l]) { toast(`You need 🪙 ${(u.costs[l] - save.coins).toLocaleString()} more.`); return; }
        save.coins -= u.costs[l]; save.up[u.id] = l + 1; sfx.found();
        if (u.id === 'plots') save.plots.push({ ing: null, at: 0, ms: 0 });
        if (u.id === 'cauldron') toast(`🫕 Your cauldron holds ${slots()} ingredients now. New recipes are possible!`);
        recordStat(GAME_ID, 'Upgrades bought');
        persist(); render(); return;
      }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'stir') stir();
      else if (a === 'serve' && queue[0]) serve(queue[0]);
      else if (a === 'cancel') { picking = -1; render(); }
      else if (a === 'close') closeCard();
      else if (a === 'mute') { save.muted = !save.muted; muteBtn.textContent = save.muted ? '🔇' : '🔊'; persist(); }
    });
    // tapping the customer serves them too
    cv.addEventListener('click', (e) => {
      const b = cv.getBoundingClientRect();
      if (e.clientX - b.left > W * 0.6 && queue[0] && queue[0].x <= 0.05 && !queue[0].leaving) {
        if (!serve(queue[0])) toast(save.found.includes(queue[0].potion) ? 'You don\'t have that potion yet. Brew it!' : 'Read what they need and try to brew it!');
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && tab === 'brew') { e.preventDefault(); stir(); }
      if (e.code === 'Escape' && ov.classList.contains('show')) closeCard();
    };
    window.addEventListener('keydown', onKey);
    const onSave = () => persist();
    window.addEventListener('pagehide', onSave);
    window.addEventListener('games:save', onSave);
    const saveTimer = setInterval(persist, 10000);

    if (!save.found.length && !save.brewed) showCard(`<h2>🫕 Bubble & Brew</h2><p>Welcome to your very own potion shop in the woods!</p><p>Put <b>2 ingredients</b> in the cauldron and <b>stir</b> to discover recipes. Critters will come and ask for potions. Read their clues!</p><p>Try 🌿 + 💧 first...</p><button class="bb-btn" data-a="close">Let's brew!</button>`);
    render();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __bb?: unknown }).__bb = { save, render, get queue() { return queue; } };
    void onExit;

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      clearInterval(saveTimer);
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

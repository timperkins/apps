// Coin Flip (Tim's handwritten page): click the coin to flip it. Heads or tails, 50/50.
// Tim: every clicker game always gives you idle income. So flips pay pennies into a bank, pennies also roll in
// by themselves, and they buy penny jars (more every second) and polish (more every flip).
import './style.css';
import headsImg from './art/heads.webp';
import tailsImg from './art/tails.webp';
import type { GameModule } from '../types';
import { together } from '../../net/together';

// Heads is Tim's photo of a shiny gold 1964 penny; tails is drawn to match, with the Lincoln Memorial from that penny's back.
const FACE = (src: string) => `<img src="${src}" alt="" draggable="false">`;

const COUNT_KEY = 'coin-flip-count-v1';
const SAVE_KEY = 'coin-flip-save-v1';
/** Pennies per second before you buy anything, and what each jar adds. */
const BASE_IDLE = 0.2;
const JAR_IDLE = 0.3;
interface Bank { v: 1; pennies: number; jars: number; polish: number }
const jarCost = (b: Bank) => Math.ceil(10 * 1.15 ** b.jars);
const polishCost = (b: Bank) => Math.ceil(15 * 1.6 ** b.polish);
const idle = (b: Bank) => BASE_IDLE + JAR_IDLE * b.jars;
const perFlip = (b: Bank) => 1 + b.polish;
const whole = (n: number) => (n < 1e15 ? Math.floor(n).toLocaleString('en-US') : n.toExponential(2));

function loadBank(): Bank {
  const b: Bank = { v: 1, pennies: 0, jars: 0, polish: 0 };
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as Partial<Bank>;
    const num = (v: unknown) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : 0);
    b.pennies = num(d.pennies);
    b.jars = Math.floor(num(d.jars));
    b.polish = Math.floor(num(d.polish));
  } catch { /* start fresh */ }
  return b;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Coin Flip';
    root.innerHTML = `<div class="cf">
      <button class="cf-back" data-a="exit">← Games</button>
      <h1>Coin Flip</h1>
      <p class="cf-tip">Guess the side, then click the coin to flip it!</p>
      <p class="cf-guess"><button data-g="H">🙂 Heads</button><button data-g="T">🏛️ Tails</button></p>
      <button class="cf-coin" aria-label="Flip the coin"><div class="cf-spin">
        <div class="cf-face cf-h">${FACE(headsImg)}</div><div class="cf-face cf-t">${FACE(tailsImg)}</div>
      </div></button>
      <p class="cf-result" aria-live="polite">&nbsp;</p>
      <p class="cf-tally"><span>Heads: <b data-n="H">0</b></span><span>Tails: <b data-n="T">0</b></span></p>
      <p class="cf-points">Right guesses: <b>0</b></p>
      <p class="cf-friends"></p>
      <button class="cf-reset" data-a="reset">Reset count</button>
      <div class="cf-bank">
        <p class="cf-pennies"><b data-b="pennies">0</b> <span data-b="word">pennies</span> <small data-b="rate"></small></p>
        <div class="cf-shop">
          <button data-a="jar"><b>🫙 Penny jar</b><small data-b="jar"></small></button>
          <button data-a="polish"><b>✨ Polish</b><small data-b="polish"></small></button>
        </div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.cf')!;
    const spin = el.querySelector<HTMLDivElement>('.cf-spin')!;
    const result = el.querySelector<HTMLParagraphElement>('.cf-result')!;
    const count = { H: 0, T: 0 };
    try { // the count stays from last time
      const old = JSON.parse(localStorage.getItem(COUNT_KEY) || '{}') as Partial<typeof count>;
      count.H = Math.max(0, Number(old.H) || 0); count.T = Math.max(0, Number(old.T) || 0);
    } catch { /* a broken save: start at 0 */ }
    const showCount = () => {
      for (const k of ['H', 'T'] as const) el.querySelector(`[data-n="${k}"]`)!.textContent = String(count[k]);
    };
    const keepCount = () => { try { localStorage.setItem(COUNT_KEY, JSON.stringify(count)); } catch { /* storage full */ } };
    showCount();
    const bank = loadBank();
    const out = (k: string) => el.querySelector<HTMLElement>(`[data-b="${k}"]`)!;
    const jarBtn = el.querySelector<HTMLButtonElement>('[data-a="jar"]')!;
    const polishBtn = el.querySelector<HTMLButtonElement>('[data-a="polish"]')!;
    function save() {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(bank)); } catch { /* full or private */ }
    }
    function showBank() {
      out('pennies').textContent = whole(bank.pennies);
      out('word').textContent = Math.floor(bank.pennies) === 1 ? 'penny' : 'pennies';
      out('rate').textContent = `+${idle(bank).toFixed(1)} per second · +${whole(perFlip(bank))} per flip`;
      out('jar').textContent = `${whole(jarCost(bank))} pennies · +${JAR_IDLE} per second`;
      out('polish').textContent = `${whole(polishCost(bank))} pennies · +1 per flip`;
      jarBtn.disabled = bank.pennies < jarCost(bank);
      polishBtn.disabled = bank.pennies < polishCost(bank);
    }
    function buy(what: 'jars' | 'polish') {
      const cost = what === 'jars' ? jarCost(bank) : polishCost(bank);
      if (bank.pennies < cost) return;
      bank.pennies -= cost;
      bank[what]++;
      ding(1100, 0.2);
      showBank();
      save();
    }
    showBank();
    let last = performance.now(), saveIn = 5;
    const ticker = window.setInterval(() => {
      const now = performance.now(), dt = Math.min(2, (now - last) / 1000);
      last = now;
      bank.pennies += idle(bank) * dt;
      showBank();
      if ((saveIn -= dt) <= 0) { saveIn = 5; save(); }
    }, 200);
    let angle = 0; // degrees around the Y axis; a multiple of 360 shows heads
    let flipping = false;
    let timer = 0;
    let audio: AudioContext | null = null;

    function ding(freq: number, len: number) {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = 'triangle';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.18, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start();
        o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }

    // Playing with friends, everyone watches the same coin: the host's device flips it for the whole room.
    let guess: 'H' | 'T' | null = null, points = 0;
    const guesses = new Map<number, string>();
    const friends = together<object>(root, { game: 'coin-flip', unit: ' ✅', onChange: () => drawFriends() });
    friends.playing(true);
    interface Flip { side: 'H' | 'T'; turns: number; by: string }
    friends.listen('ask', (from) => { if (friends.isHost && !flipping) toss(from.name); });
    friends.listen<Flip>('flip', (_from, d) => { if (!friends.isHost && (d?.side === 'H' || d?.side === 'T')) show(d.side, Math.min(9, Math.max(3, Number(d.turns) || 5)), String(d.by)); });
    friends.listen<string>('guess', (from, g) => { guesses.set(from.id, g === 'H' ? 'Heads' : 'Tails'); drawFriends(); });
    function drawFriends() {
      const p = el.querySelector<HTMLElement>('.cf-friends');
      if (p) p.textContent = friends.others().map((o) => `${o.name}: ${guesses.get(o.id) ?? '…'}`).join('  ·  ');
    }
    function setGuess(g: 'H' | 'T') {
      if (flipping) return;
      guess = g;
      el.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => b.classList.toggle('on', b.dataset.g === g));
      friends.send('guess', g);
    }
    function toss(by: string) {
      const f: Flip = { side: Math.random() < 0.5 ? 'H' : 'T', turns: 5 + Math.floor(Math.random() * 3), by };
      friends.send('flip', f);
      show(f.side, f.turns, by);
    }
    function flip() {
      if (flipping) return;
      if (friends.isHost) toss(friends.name); else friends.send('ask');
    }

    function show(side: 'H' | 'T', turns: number, by: string) {
      clearTimeout(timer);
      flipping = true;
      el.querySelector('.cf-tip')!.textContent = friends.count > 1 ? `${by} flipped the coin!` : 'Guess the side, then click the coin to flip it!';
      const base = Math.ceil(angle / 360) * 360 + turns * 360;
      angle = base + (side === 'T' ? 180 : 0);
      result.innerHTML = '&nbsp;';
      el.classList.add('flipping');
      spin.style.transform = `rotateY(${angle}deg)`;
      ding(1400, 0.15);
      timer = window.setTimeout(() => {
        flipping = false;
        el.classList.remove('flipping');
        count[side]++;
        const right = guess === side;
        if (right) { points++; friends.score(points); el.querySelector('.cf-points b')!.textContent = String(points); }
        result.textContent = (side === 'H' ? 'Heads!' : 'Tails!') + (guess ? (right ? ' 🎉' : ' 😅') : '');
        guess = null;
        guesses.clear();
        el.querySelectorAll('[data-g]').forEach((b) => b.classList.remove('on'));
        drawFriends();
        bank.pennies += perFlip(bank);
        showBank();
        save();
        result.className = `cf-result ${side === 'H' ? 'heads' : 'tails'}`;
        showCount(); keepCount();
        ding(side === 'H' ? 880 : 660, 0.35);
      }, 1500);
    }

    el.querySelector('.cf-coin')!.addEventListener('click', flip);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') setGuess('H');
      if (e.code === 'KeyT') setGuess('T');
      const on = (e.target as HTMLElement).closest?.('button');
      const otherButton = on && !on.classList.contains('cf-coin'); // let the keys press the button you tabbed to
      if (!otherButton && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); flip(); }
      if (e.code === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    el.addEventListener('click', (e) => {
      const g = (e.target as HTMLElement).closest<HTMLElement>('[data-g]')?.dataset.g;
      if (g) { setGuess(g as 'H' | 'T'); if (e.detail > 0) (document.activeElement as HTMLElement | null)?.blur(); }
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      const a = btn?.dataset.a;
      if (e.detail > 0) btn?.blur(); // after a mouse click or tap, Space goes back to flipping
      if (a === 'exit') onExit();
      if (a === 'jar') buy('jars');
      if (a === 'polish') buy('polish');
      if (a === 'reset') {
        count.H = count.T = 0;
        showCount(); keepCount();
      }
    });

    return () => {
      clearTimeout(timer);
      friends.close();
      clearInterval(ticker);
      save();
      window.removeEventListener('keydown', onKey);
      void audio?.close();
    };
  },
};

export default game;

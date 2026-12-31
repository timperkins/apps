// Coin Flip (Tim's handwritten page): click the coin to flip it. Heads or tails, 50/50.
// Tim: every clicker game always gives you idle income. So flips pay pennies into a bank, pennies also roll in
// by themselves, and they buy penny jars (more every second) and polish (more every flip).
// Tim's pick from the hooks list: the same side 3 times in a row turns the coin to ice, 5 sets it on fire, and 10 is a surprise (streak.ts).
import { countFlip, goalNeed, goalPrize, goalText, type GoalSave } from './goals';
import './style.css';
import headsImg from './art/heads.webp';
import tailsImg from './art/tails.webp';
import type { GameModule } from '../types';
import { recordBest } from '../../hub/account';
import { onBoost, pile } from '../../hub/boosts';
import { FIRE_AT, FLIP_MS, ICE_AT, MAGNET_MAX, MAGNET_STEP, PAYS, SURPRISE_AT, moodOf, nextSide } from './streak';
import { CHICK, Sparkles } from './fx';
import { together } from '../../net/together';

// Heads is Tim's photo of a shiny gold 1964 penny; tails is drawn to match, with the Lincoln Memorial from that penny's back.
const FACE = (src: string) => `<img src="${src}" alt="" draggable="false">`;

const COUNT_KEY = 'coin-flip-count-v1';
const GOAL_KEY = 'coin-flip-goal';
const SAVE_KEY = 'coin-flip-save-v1';
/** Pennies per second before you buy anything, and what each jar adds. */
const BASE_IDLE = 0.2;
const JAR_IDLE = 0.3;
/** Every chick you hatch digs up pennies for you. */
const CHICK_IDLE = 2;
const CHICKS_SHOWN = 10;
interface Bank { v: 1; pennies: number; jars: number; polish: number; magnets: number; chicks: number; best: number }
const jarCost = (b: Bank) => Math.ceil(10 * 1.15 ** b.jars);
const polishCost = (b: Bank) => Math.ceil(15 * 1.6 ** b.polish);
const magnetCost = (b: Bank) => Math.ceil(40 * 1.9 ** b.magnets);
const idle = (b: Bank) => BASE_IDLE + JAR_IDLE * b.jars + CHICK_IDLE * b.chicks;
const perFlip = (b: Bank) => 1 + b.polish;
const whole = (n: number) => (n < 1e15 ? Math.floor(n).toLocaleString('en-US') : n.toExponential(2));

function loadBank(): Bank {
  const b: Bank = { v: 1, pennies: 0, jars: 0, polish: 0, magnets: 0, chicks: 0, best: 0 };
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as Partial<Bank>;
    const num = (v: unknown) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : 0);
    b.pennies = num(d.pennies);
    b.jars = Math.floor(num(d.jars));
    b.polish = Math.floor(num(d.polish));
    b.magnets = Math.min(MAGNET_MAX, Math.floor(num(d.magnets)));
    b.chicks = Math.floor(num(d.chicks));
    b.best = Math.floor(num(d.best));
  } catch { /* start fresh */ }
  return b;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Coin Flip';
    root.innerHTML = `<div class="cf">
      <canvas class="cf-fx"></canvas>
      <button class="cf-back" data-a="exit">← Games</button>
      <h1>Coin Flip</h1>
      <p class="cf-tip">Guess the side, then click the coin to flip it!</p>
      <div class="cf-streak" role="img">${Array.from({ length: SURPRISE_AT }, (_, i) => `<i>${i + 1 === ICE_AT ? '❄️' : i + 1 === FIRE_AT ? '🔥' : i + 1 === SURPRISE_AT ? '❓' : ''}</i>`).join('')}</div>
      <p class="cf-guess"><button data-g="H">🙂 Heads</button><button data-g="T">🏛️ Tails</button></p>
      <button class="cf-coin" aria-label="Flip the coin"><div class="cf-spin">
        <div class="cf-face cf-h">${FACE(headsImg)}</div><div class="cf-face cf-t">${FACE(tailsImg)}</div>
      </div></button>
      <p class="cf-result" aria-live="polite">&nbsp;<small>&nbsp;</small></p>
      <p class="cf-tally"><span>Heads: <b data-n="H">0</b></span><span>Tails: <b data-n="T">0</b></span></p>
      <p class="cf-goal" aria-live="polite"></p>
      <p class="cf-points">Right guesses: <b>0</b></p>
      <p class="cf-friends"></p>
      <button class="cf-reset" data-a="reset">Reset count</button>
      <div class="cf-bank">
        <p class="cf-pennies"><b data-b="pennies">0</b> <span data-b="word">pennies</span> <small data-b="rate"></small></p>
        <div class="cf-shop">
          <button data-a="jar"><b>🫙 Penny jar</b><small data-b="jar"></small></button>
          <button data-a="polish"><b>✨ Polish</b><small data-b="polish"></small></button>
          <button data-a="magnet"><b>🧲 Lucky magnet</b><small data-b="magnet"></small></button>
        </div>
        <div class="cf-chicks"></div>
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
    const goals: GoalSave = { goal: 0, got: 0 };
    try {
      const old = JSON.parse(localStorage.getItem(GOAL_KEY) || '{}') as Partial<GoalSave>;
      goals.goal = Math.max(0, Math.floor(Number(old.goal) || 0)); goals.got = Math.max(0, Math.floor(Number(old.got) || 0));
    } catch { /* a broken save: start with the first goal */ }
    const goalEl = el.querySelector<HTMLElement>('.cf-goal')!;
    const showGoal = () => {
      const need = goalNeed(goals);
      goalEl.innerHTML = `🎯 <b>${goalText(goals)}</b> ${need > 1 ? `${goals.got} of ${need} · ` : ''}<span>${whole(goalPrize(goals, idle(bank)))} pennies</span>`;
    };
    showGoal();
    const out = (k: string) => el.querySelector<HTMLElement>(`[data-b="${k}"]`)!;
    const jarBtn = el.querySelector<HTMLButtonElement>('[data-a="jar"]')!;
    const polishBtn = el.querySelector<HTMLButtonElement>('[data-a="polish"]')!;
    const magnetBtn = el.querySelector<HTMLButtonElement>('[data-a="magnet"]')!;
    const streakEl = el.querySelector<HTMLDivElement>('.cf-streak')!, chicksEl = el.querySelector<HTMLDivElement>('.cf-chicks')!;
    const sparkles = new Sparkles(el.querySelector<HTMLCanvasElement>('.cf-fx')!, el.querySelector<HTMLElement>('.cf-coin')!);
    function save() {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(bank)); } catch { /* full or private */ }
    }
    function showBank() {
      out('pennies').textContent = whole(bank.pennies);
      out('word').textContent = Math.floor(bank.pennies) === 1 ? 'penny' : 'pennies';
      out('rate').textContent = `+${idle(bank).toFixed(1)} per second · +${whole(perFlip(bank))} per flip${bank.best > 1 ? ` · best streak ${bank.best}` : ''}`;
      out('jar').textContent = `${whole(jarCost(bank))} pennies · +${JAR_IDLE} per second`;
      out('polish').textContent = `${whole(polishCost(bank))} pennies · +1 per flip`;
      const full = bank.magnets >= MAGNET_MAX;
      out('magnet').textContent = full ? `All ${MAGNET_MAX}! ${50 + MAGNET_MAX * MAGNET_STEP * 100}% same side again` : `${whole(magnetCost(bank))} pennies · +${MAGNET_STEP * 100}% same side again`;
      magnetBtn.disabled = full || bank.pennies < magnetCost(bank);
      jarBtn.disabled = bank.pennies < jarCost(bank);
      polishBtn.disabled = bank.pennies < polishCost(bank);
    }
    function buy(what: 'jars' | 'polish' | 'magnets') {
      const cost = what === 'jars' ? jarCost(bank) : what === 'polish' ? polishCost(bank) : magnetCost(bank);
      if (bank.pennies < cost || (what === 'magnets' && bank.magnets >= MAGNET_MAX)) return;
      bank.pennies -= cost;
      bank[what]++;
      ding(1100, 0.2);
      showBank();
      save();
    }
    onBoost('cash', () => { bank.pennies += pile(50, idle(bank) * 3000); showBank(); save(); });
    showBank();
    let last = performance.now(), saveIn = 5;
    const ticker = window.setInterval(() => {
      const now = performance.now(), dt = Math.min(2, (now - last) / 1000);
      last = now;
      bank.pennies += idle(bank) * dt;
      showBank();
      if ((saveIn -= dt) <= 0) { saveIn = 5; save(); }
    }, 200);
    function showChicks() {
      const n = Math.min(CHICKS_SHOWN, bank.chicks);
      chicksEl.innerHTML = CHICK.repeat(n) + (bank.chicks > n ? `<b>+${bank.chicks - n}</b>` : '');
      chicksEl.title = bank.chicks ? `Penny chicks: +${bank.chicks * CHICK_IDLE} pennies per second` : '';
    }
    showChicks();
    /** The same side this many times in a row, and which side. */
    let streak = 0;
    let lastSide: 'H' | 'T' | '' = '';
    function showStreak() {
      const mood = moodOf(streak);
      sparkles.mood = mood;
      el.dataset.mood = mood;
      [...streakEl.children].forEach((c, i) => c.classList.toggle('on', i < streak));
      streakEl.setAttribute('aria-label', `${streak} in a row`);
    }
    showStreak();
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
    /** A whoosh, crack or puff: a burst of noise through a filter that slides from one pitch to another. */
    function noise(from: number, to: number, len: number, loud = 0.2) {
      try {
        audio ??= new AudioContext();
        const n = Math.floor(audio.sampleRate * len), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
        const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
        s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
        f.frequency.setValueAtTime(from, audio.currentTime); f.frequency.exponentialRampToValueAtTime(to, audio.currentTime + len);
        g.gain.value = loud;
        s.connect(f).connect(g).connect(audio.destination); s.start();
      } catch { /* no sound */ }
    }

    let hatchTimer = 0;
    /** Ten in a row: the coin cracks open and a chick hops out. It stays with you for good. */
    function hatch() {
      bank.chicks++;
      sparkles.burst('spark', 90);
      const pop = document.createElement('div');
      pop.className = 'cf-hatch';
      pop.innerHTML = `${CHICK}<b>${SURPRISE_AT} IN A ROW!</b><span>Your coin was an egg! A penny chick hatched. It digs up ${CHICK_IDLE} pennies a second.</span>`;
      el.appendChild(pop);
      [523, 659, 784, 1047, 1319].forEach((f, i) => window.setTimeout(() => ding(f, 0.3), i * 110));
      clearTimeout(hatchTimer);
      hatchTimer = window.setTimeout(() => pop.remove(), 4200);
      showChicks();
    }
    /** What happens to the coin when it lands: colder, hotter, or back to a plain penny. */
    function landed(side: 'H' | 'T') {
      const before = moodOf(streak);
      const same = side === lastSide;
      streak = same ? streak + 1 : 1;
      lastSide = side;
      const now = moodOf(streak);
      if (streak > bank.best) { bank.best = streak; recordBest('coin-flip', 'Longest streak', streak); }
      let say = '';
      if (now !== before) {
        if (now === 'ice') { say = 'Your coin froze! Flips pay 3×'; noise(5000, 1500, 0.5); ding(1760, 0.6); }
        else if (now === 'fire') { say = 'Your coin is ON FIRE! Flips pay 10×'; noise(300, 1800, 0.8, 0.35); }
        else if (now === 'rainbow') { say = 'WHAT?!'; hatch(); }
        else if (before === 'ice') { say = 'Crack! The ice broke.'; sparkles.burst('shard', 40); noise(6000, 900, 0.35, 0.3); }
        else { say = 'Pssh. The fire went out.'; sparkles.burst('smoke', 26); noise(2500, 300, 0.7); }
      } else if (now === 'rainbow') {
        say = `${streak} in a row! Unbelievable!`;
        if (streak % SURPRISE_AT === 0) hatch();
      } else if (streak >= 2) say = `${streak} in a row!`;
      showStreak();
      return say;
    }

    // Playing with friends, everyone watches the same coin: the host's device flips it for the whole room.
    let guess: 'H' | 'T' | null = null, points = 0;
    const guesses = new Map<number, string>();
    const friends = together<object>(root, { game: 'coin-flip', unit: ' ✅', onChange: () => drawFriends() });
    friends.playing(true);
    interface Flip { side: 'H' | 'T'; turns: number; by: string; /** The coin's streak before this flip, so everybody sees the same ice and fire. */ run?: number; last?: string }
    friends.listen('ask', (from) => { if (friends.isHost && !flipping) toss(from.name); });
    friends.listen<Flip>('flip', (_from, d) => { if (!friends.isHost && (d?.side === 'H' || d?.side === 'T')) { streak = Math.max(0, Math.floor(Number(d.run) || 0)); lastSide = d.last === 'H' || d.last === 'T' ? d.last : ''; showStreak(); show(d.side, Math.min(9, Math.max(3, Number(d.turns) || 5)), String(d.by)); } });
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
      const f: Flip = { side: nextSide(lastSide, friends.count > 1 ? 0 : bank.magnets), turns: 5 + Math.floor(Math.random() * 3), by, run: streak, last: lastSide }; // with friends it's always a fair 50/50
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
      const ms = FLIP_MS[moodOf(streak)];
      el.style.setProperty('--flip', `${ms}ms`);
      const base = Math.ceil(angle / 360) * 360 + turns * 360;
      angle = base + (side === 'T' ? 180 : 0);
      result.innerHTML = '&nbsp;<small>&nbsp;</small>';
      el.classList.add('flipping');
      spin.style.transform = `rotateY(${angle}deg)`;
      ding(1400, 0.15);
      timer = window.setTimeout(() => {
        flipping = false;
        el.classList.remove('flipping');
        count[side]++;
        const right = guess === side, guessed = guess !== null;
        if (right) { points++; friends.score(points); el.querySelector('.cf-points b')!.textContent = String(points); }
        const say = landed(side);
        result.innerHTML = `${side === 'H' ? 'Heads!' : 'Tails!'}${guess ? (right ? ' 🎉' : ' 😅') : ''}<small>${say || '&nbsp;'}</small>`;
        guess = null;
        guesses.clear();
        el.querySelectorAll('[data-g]').forEach((b) => b.classList.remove('on'));
        drawFriends();
        bank.pennies += perFlip(bank) * PAYS[moodOf(streak)];
        const prize = goalPrize(goals, idle(bank));
        if (countFlip(goals, { side, right, guessed, streak })) {
          bank.pennies += prize;
          result.querySelector('small')!.textContent = `🎯 Goal done! +${whole(prize)} pennies`;
          [784, 988, 1319].forEach((q, i) => window.setTimeout(() => ding(q, 0.25), 150 + i * 90));
          sparkles.burst('spark', 40);
        }
        try { localStorage.setItem(GOAL_KEY, JSON.stringify(goals)); } catch { /* storage full */ }
        showGoal();
        showBank();
        save();
        result.className = `cf-result ${side === 'H' ? 'heads' : 'tails'}`;
        showCount(); keepCount();
        ding(side === 'H' ? 880 : 660, 0.35);
      }, ms);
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
      if (a === 'magnet') buy('magnets');
      if (a === 'reset') {
        count.H = count.T = 0;
        showCount(); keepCount();
      }
    });

    return () => {
      clearTimeout(timer);
      friends.close();
      clearTimeout(hatchTimer);
      clearInterval(ticker);
      sparkles.stop();
      save();
      window.removeEventListener('keydown', onKey);
      void audio?.close();
    };
  },
};

export default game;

// Lava Leap: your character stands on a rock that sinks into the lava.
// Finish the quick challenge before time runs out and you jump to the next rock.
// Too slow and you fall in the lava.
import './style.css';
import type { GameModule } from '../types';
import { nameTag, together } from '../../net/together';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import { recordBest, recordStat } from '../../hub/account';
import { gameFinished, gameStarted } from '../../lab';
import { onCharacterChange } from '../../hub/character';
import { drawJumper, myJumper } from '../boing-up/jumper';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';

// Advanced mode: pick one of these every 5 rocks
const CARDS: Card[] = [
  { id: 'time', icon: '⏰', name: 'More time', note: 'Every rock sinks slower.', max: 4 },
  { id: 'calm', icon: '🧘', name: 'Stay calm', note: 'Mistakes cost half as much time.', max: 2 },
  { id: 'double', icon: '👟', name: 'Double hop', note: 'A chance to jump two rocks at once.', max: 3 },
  { id: 'save', icon: '🧊', name: 'Ice block', note: 'Freezes the lava one time when time runs out.', max: 3 },
  { id: 'boss', icon: '🛡️', name: 'Boss buster', note: 'Boss rocks give you a lot more time.', max: 2 },
];

/** Every this many rocks, playing with friends, you send them all a heat wave. */
const HEAT_EVERY = 5;

// The scene is drawn in world units: the canvas is always 400 units tall.
const H = 400;
const LAVA_Y = 330;
const SAFE_TOP = 250; // where a fresh rock's top sits
const SINK_TOP = LAVA_Y - 6; // a rock's top when the time is up
const GAP = 150; // distance between rocks
const BEST_KEY = 'lava-leap-best';

type Phase = 'title' | 'play' | 'jump' | 'fall' | 'over';
type Kind = 'arrows' | 'math' | 'mash' | 'stop' | 'gems' | 'odd' | 'order' | 'count' | 'copy';
const KINDS: Kind[] = ['arrows', 'math', 'mash', 'stop', 'gems', 'odd', 'order', 'count', 'copy'];

interface Rock {
  x: number;
  top: number;
  seed: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
}
interface Challenge {
  title: string;
  time: number; // seconds allowed
  body: HTMLElement;
  key?: (k: string) => boolean; // true if the key was used
  tick?: (dt: number) => void;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
/** A button that reacts on pointerdown, so fast tapping on phones works. */
function tapButton(cls: string, text: string, onTap: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    onTap();
  });
  return b;
}
function loadBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}
function saveBest(n: number) {
  try {
    localStorage.setItem(BEST_KEY, String(n));
  } catch {
    /* private mode */
  }
}

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="ll">
      <canvas class="ll-canvas"></canvas>
      <div class="ll-hud" hidden>
        <div class="ll-score"></div>
      </div>
      <div class="ll-top">
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="ll-panel" hidden>
        <div class="ll-timer"><i></i><span></span></div>
        <div class="ll-title"></div>
        <div class="ll-body"></div>
      </div>
      <div class="ll-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.ll')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.ll-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const hud = root.querySelector<HTMLElement>('.ll-hud')!;
    const scoreEl = root.querySelector<HTMLElement>('.ll-score')!;
    const panel = root.querySelector<HTMLElement>('.ll-panel')!;
    const timerBar = panel.querySelector<HTMLElement>('.ll-timer i')!;
    const timerText = panel.querySelector<HTMLElement>('.ll-timer span')!;
    const titleEl = panel.querySelector<HTMLElement>('.ll-title')!;
    const bodyEl = panel.querySelector<HTMLElement>('.ll-body')!;
    const overlay = root.querySelector<HTMLElement>('.ll-overlay')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;

    let phase: Phase = 'title';
    let score = 0;
    let best = loadBest();
    let rocks: Rock[] = [];
    let cur = 0; // index of the rock you are on
    let camX = 0;
    let man = { x: 0, y: SAFE_TOP, vy: 0, visible: true };
    let jumpT = 0;
    let fallT = 0;
    let ch: Challenge | null = null;
    let lastKind: Kind | null = null;
    let timeLeft = 0;
    let timeMax = 1;
    let lastTickSec = 0;
    let bossPart = 0, saves = 0, shoes = 0;
    let me = myJumper();
    const offChar = onCharacterChange(() => { me = myJumper(); });
    let say = '';
    let sayT = 0;
    const bits: Bit[] = [];
    const embers: Bit[] = [];
    let clock = 0;
    let shake = 0;
    let stopped = false;

    // friends leap across the same lava, each on their own sinking rock
    interface Seen { x: number; y: number; t: number; m: string }
    const friends = together<Seen>(root, { game: 'lava-leap', unit: ' 🪨' });
    friends.listen('heat', (from) => {
      if (phase !== 'play') return;
      if (!modOn('god')) timeLeft = Math.max(0.6, timeLeft - 1);
      setSay(`🔥 Heat wave from ${from.name}!`, 1.6);
      shake = 0.7;
      play('tick');
    });

    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();

    // ---------- canvas size ----------
    let scale = 1;
    let viewW = 400;
    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      scale = canvas.height / H;
      viewW = canvas.width / scale;
    }
    resize();
    addEventListener('resize', resize);

    // ---------- challenges ----------
    function done() {
      if (phase !== 'play') return;
      if (bossRock() && bossPart < 1) {
        // a boss rock takes two challenges in a row
        bossPart++;
        play('blip', 5);
        setSay('One more!', 0.9);
        return newChallenge();
      }
      play('win');
      phase = 'jump';
      jumpT = 0;
      const hop = modOn('double') || Math.random() < perk('double') * 0.2 ? 2 : 1;
      const before = score;
      score += hop * (bossRock() ? 2 : 1);
      bossPart = 0;
      gameEvent('score', score - before);
      if (Math.floor(score / 5) > Math.floor(before / 5)) offerCards(`${score} rocks!`, CARDS);
      if (friends.count > 1 && Math.floor(score / HEAT_EVERY) > Math.floor(before / HEAT_EVERY)) friends.send('heat');
      if (score > best) {
        best = score;
        saveBest(best);
      }
      setSay(pick(['Yes!', 'Phew!', 'Whee!', 'Nice!', 'Hop!', 'Woo!']), 0.9);
      titleEl.textContent = pick(['Great job!', 'Made it!', 'Awesome!', 'So fast!']);
      bodyEl.innerHTML = '';
      updateHud();
      play('jump');
    }
    function miss(penalty = 1) {
      if (phase !== 'play') return;
      play('bad');
      if (!modOn('god') && !modOn('calm')) timeLeft = Math.max(0.05, timeLeft - penalty * Math.pow(0.5, perk('calm')) * (advanced() ? 1.2 : 1));
      panel.classList.remove('shake');
      void panel.offsetWidth;
      panel.classList.add('shake');
    }
    const bossRock = () => advanced() && score % 10 === 9;
    // How much harder things get: 1 at the start, smaller is faster.
    const speed = () => Math.max(0.55, 1 - score * 0.03);

    function makeArrows(): Challenge {
      const n = Math.min(8, 3 + Math.floor(score / 3));
      const dirs = ['←', '↑', '→', '↓'] as const;
      const seq = Array.from({ length: n }, () => pick(dirs));
      let at = 0;
      const body = el('div', 'll-arrows');
      const row = el('div', 'll-seq');
      const chips = seq.map((d) => row.appendChild(el('span', 'll-chip', d)));
      chips[0].classList.add('next');
      const pad = el('div', 'll-pad');
      const press = (d: string) => {
        if (d === seq[at]) {
          chips[at].classList.remove('next');
          chips[at].classList.add('ok');
          at++;
          play('blip', at);
          if (at >= seq.length) return done();
          chips[at].classList.add('next');
        } else {
          chips.forEach((c) => c.classList.remove('ok', 'next'));
          at = 0;
          chips[0].classList.add('next');
          miss(0.5);
        }
      };
      for (const d of dirs) pad.appendChild(tapButton(`ll-btn ll-arrow a${dirs.indexOf(d)}`, d, () => press(d)));
      body.append(row, pad);
      const keyMap: Record<string, string> = {
        ArrowLeft: '←', a: '←', ArrowUp: '↑', w: '↑', ArrowRight: '→', d: '→', ArrowDown: '↓', s: '↓',
      };
      return {
        title: 'Press the arrows in order!',
        time: (2.5 + n * 0.75) * speed(),
        body,
        key: (k) => {
          const d = keyMap[k] ?? keyMap[k.toLowerCase()];
          if (!d) return false;
          press(d);
          return true;
        },
      };
    }

    function makeMath(): Challenge {
      let a: number, b: number, op: string, ans: number;
      const r = Math.random();
      if (score < 4 || r < 0.35) {
        a = randInt(1, score < 4 ? 9 : 15);
        b = randInt(1, score < 4 ? 9 : 15);
        op = '+';
        ans = a + b;
      } else if (score < 9 || r < 0.7) {
        a = randInt(5, 20);
        b = randInt(1, a);
        op = '−';
        ans = a - b;
      } else {
        a = randInt(2, 10);
        b = randInt(2, 10);
        op = '×';
        ans = a * b;
      }
      const opts = new Set<number>([ans]);
      while (opts.size < 4) {
        const v = ans + pick([-1, 1]) * randInt(1, 5);
        if (v >= 0) opts.add(v);
      }
      const list = shuffle([...opts]);
      const body = el('div', 'll-math');
      body.appendChild(el('div', 'll-q', `${a} ${op} ${b} = ?`));
      const grid = el('div', 'll-choices');
      const btns = list.map((v, i) => {
        const btn = tapButton('ll-btn ll-choice', String(v), () => choose(i));
        btn.dataset.k = String(i + 1);
        return grid.appendChild(btn);
      });
      const choose = (i: number) => {
        if (btns[i].disabled) return;
        if (list[i] === ans) return done();
        btns[i].disabled = true;
        btns[i].classList.add('wrong');
        miss(1);
      };
      body.appendChild(grid);
      return {
        title: 'Pick the right answer!',
        time: (op === '×' ? 7 : 6) * speed(),
        body,
        key: (k) => {
          const i = Number(k) - 1;
          if (i >= 0 && i < 4) {
            choose(i);
            return true;
          }
          return false;
        },
      };
    }

    function makeMash(): Challenge {
      const need = Math.min(32, 12 + score);
      let got = 0;
      const body = el('div', 'll-mash');
      const bar = el('div', 'll-meter');
      const fill = bar.appendChild(el('i'));
      const count = el('div', 'll-count', `0 / ${need}`);
      const hit = () => {
        got++;
        fill.style.width = `${(got / need) * 100}%`;
        count.textContent = `${got} / ${need}`;
        play('tap', got / need);
        if (got >= need) done();
      };
      body.append(bar, count, tapButton('ll-btn ll-big', 'TAP!', hit));
      return {
        title: 'Tap super fast to build a bridge!',
        time: (need / 5 + 1.6) * Math.max(0.75, speed()),
        body,
        key: (k) => {
          if (k === ' ' || k === 'Enter') {
            hit();
            return true;
          }
          return false;
        },
      };
    }

    function makeStop(): Challenge {
      const zoneW = Math.max(0.1, 0.28 - score * 0.012);
      const zoneX = rand(0.35, 0.95 - zoneW);
      const spd = Math.min(1.9, 0.75 + score * 0.05);
      let pos = 0;
      let dir = 1;
      const body = el('div', 'll-stop');
      const bar = el('div', 'll-bar');
      const zone = bar.appendChild(el('div', 'll-zone'));
      zone.style.left = `${zoneX * 100}%`;
      zone.style.width = `${zoneW * 100}%`;
      const marker = bar.appendChild(el('div', 'll-marker'));
      const stop = () => {
        if (pos >= zoneX && pos <= zoneX + zoneW) done();
        else miss(1);
      };
      body.append(bar, tapButton('ll-btn ll-big', 'STOP!', stop));
      return {
        title: 'Stop the arrow in the green!',
        time: 5.5 * Math.max(0.7, speed()),
        body,
        tick: (dt) => {
          pos += dir * spd * dt;
          if (pos > 1) {
            pos = 1;
            dir = -1;
          } else if (pos < 0) {
            pos = 0;
            dir = 1;
          }
          marker.style.left = `${pos * 100}%`;
        },
        key: (k) => {
          if (k === ' ' || k === 'Enter') {
            stop();
            return true;
          }
          return false;
        },
      };
    }

    function makeGems(): Challenge {
      const n = Math.min(9, 4 + Math.floor(score / 3));
      const letters = shuffle('ASDFGHJKLQWERTYUIOP'.split('')).slice(0, n);
      const cells = shuffle(Array.from({ length: 15 }, (_, i) => i)).slice(0, n);
      const colors = ['#ff5a7a', '#5ad1ff', '#7dff6a', '#ffd84a', '#c48aff', '#ff9a3a'];
      let left = n;
      const body = el('div', 'll-gems');
      const btns = new Map<string, HTMLButtonElement>();
      letters.forEach((L, i) => {
        const btn = tapButton('ll-gem', L, () => popGem(L));
        const c = cells[i];
        btn.style.left = `${(c % 5) * 20 + rand(2, 6)}%`;
        btn.style.top = `${Math.floor(c / 5) * 33 + rand(1, 6)}%`;
        btn.style.setProperty('--c', pick(colors));
        btns.set(L, btn);
        body.appendChild(btn);
      });
      const popGem = (L: string) => {
        const btn = btns.get(L);
        if (!btn) return;
        btns.delete(L);
        btn.classList.add('pop');
        btn.disabled = true;
        left--;
        play('blip', n - left);
        if (left <= 0) done();
      };
      return {
        title: 'Pop all the gems! (tap them or press their letter)',
        time: (2 + n * 0.8) * speed(),
        body,
        key: (k) => {
          const L = k.toUpperCase();
          if (btns.has(L)) {
            popGem(L);
            return true;
          }
          return false;
        },
      };
    }

    function makeOdd(): Challenge {
      const pairs: [string, string][] = [
        ['🍎', '🍏'], ['🐶', '🐺'], ['😀', '😁'], ['🚗', '🚙'], ['⚽', '🏀'],
        ['🐸', '🐢'], ['🍩', '🍪'], ['🌕', '🌝'], ['🐱', '🦁'], ['🍋', '🍌'],
        ['⭐', '🌟'], ['🐧', '🐦'], ['🎃', '🍊'], ['🌲', '🌳'],
      ];
      const [same, odd] = shuffle([...pick(pairs)]);
      const size = score < 6 ? 9 : score < 14 ? 16 : 25;
      const oddAt = randInt(0, size - 1);
      const body = el('div', 'll-odd');
      body.style.setProperty('--cols', String(Math.sqrt(size)));
      const btns: HTMLButtonElement[] = [];
      for (let i = 0; i < size; i++) {
        const btn = tapButton('ll-cell', i === oddAt ? odd : same, () => {
          if (i === oddAt) return done();
          if (btn.disabled) return;
          btn.disabled = true;
          miss(1);
        });
        btns.push(body.appendChild(btn));
      }
      return {
        title: 'Find the one that is different!',
        time: (size === 9 ? 6 : size === 16 ? 7 : 8) * Math.max(0.7, speed()),
        body,
        key: (k) => {
          if (size !== 9) return false;
          const i = Number(k) - 1;
          if (i >= 0 && i < 9) {
            btns[i].dispatchEvent(new PointerEvent('pointerdown', { cancelable: true }));
            return true;
          }
          return false;
        },
      };
    }

    function makeOrder(): Challenge {
      const n = Math.min(8, 4 + Math.floor(score / 5));
      const nums = shuffle(Array.from({ length: score < 8 ? 9 : 30 }, (_, i) => i + 1)).slice(0, n);
      const want = [...nums].sort((a, b) => a - b);
      const body = el('div', 'll-odd');
      body.style.setProperty('--cols', '4');
      const btns = nums.map((v) => {
        const btn = tapButton('ll-cell ll-num', String(v), () => tapNum(v));
        body.appendChild(btn);
        return btn;
      });
      const tapNum = (v: number) => {
        if (v !== want[0]) { if (want.includes(v)) miss(0.7); return; }
        want.shift();
        btns[nums.indexOf(v)].classList.add('ok');
        play('blip', n - want.length);
        if (!want.length) done();
      };
      return {
        title: 'Tap the numbers from smallest to biggest!',
        time: (2.5 + n * 0.95) * Math.max(0.65, speed()),
        body,
        key: (k) => { const v = Number(k); if (!(v >= 1 && nums.includes(v)) || nums.some((x) => x > 9)) return false; tapNum(v); return true; },
      };
    }

    function makeCount(): Challenge {
      const [target, ...others] = shuffle(['🐸', '🐙', '🦖', '🍕', '🎈', '🐝']);
      const n = randInt(3, Math.min(9, 5 + Math.floor(score / 5)));
      const extra = score < 4 ? 3 : Math.min(9, 4 + Math.floor(score / 4));
      const body = el('div', 'll-math');
      const crowd = el('div', 'll-crowd', shuffle([...Array(n).fill(target), ...Array.from({ length: extra }, () => pick(others.slice(0, 2)))]).join(' '));
      const picks = shuffle([n, n + 1, n - 1, n + 2]);
      const row = el('div', 'll-odd');
      row.style.setProperty('--cols', '4');
      const answer = (v: number, btn: HTMLButtonElement) => {
        if (v === n) return done();
        if (btn.disabled) return;
        btn.disabled = true;
        miss(1.2);
      };
      const btns = new Map<number, HTMLButtonElement>();
      for (const v of picks) { const btn = tapButton('ll-cell ll-num', String(v), () => answer(v, btn)); btns.set(v, btn); row.appendChild(btn); }
      body.append(crowd, row);
      return {
        title: `How many ${target} are there?`,
        time: (4 + (n + extra) * 0.28) * Math.max(0.7, speed()),
        body,
        key: (k) => { const btn = btns.get(Number(k)); if (!btn || k.trim() === '') return false; answer(Number(k), btn); return true; },
      };
    }

    function makeCopy(): Challenge {
      const n = Math.min(6, 3 + Math.floor(score / 6));
      const colors = ['#ff5a7a', '#5ad1ff', '#7dff6a', '#ffd84a'];
      const seq = Array.from({ length: n }, () => randInt(0, 3));
      const flash = Math.max(0.32, 0.5 - score * 0.01);
      let shown = 0, at = 0;
      const body = el('div', 'll-odd');
      body.style.setProperty('--cols', '4');
      const press = (i: number) => {
        if (shown < n || at >= n) return;
        if (seq[at] !== i) { miss(1); return; }
        at++;
        play('blip', at);
        light(i);
        if (at >= n) done();
      };
      const btns = colors.map((c, i) => {
        const btn = tapButton('ll-cell ll-copy', String(i + 1), () => press(i));
        btn.style.setProperty('--c', c);
        body.appendChild(btn);
        return btn;
      });
      const light = (i: number) => { btns[i].classList.remove('lit'); void btns[i].offsetWidth; btns[i].classList.add('lit'); };
      let t = -0.5;
      return {
        title: `Watch the ${n} lights, then tap them in the same order!`,
        time: 0.5 + n * flash + (1.8 + n * 0.75) * Math.max(0.7, speed()),
        body,
        tick: (dt) => {
          if (shown >= n) return;
          t += dt;
          if (t >= 0) { light(seq[shown]); play('tap', seq[shown] / 3); shown++; t = -flash; }
        },
        key: (k) => { const i = Number(k) - 1; if (!(i >= 0 && i < 4)) return false; press(i); return true; },
      };
    }

    function newChallenge() {
      const kind = pick(KINDS.filter((k) => k !== lastKind));
      lastKind = kind;
      ch =
        kind === 'arrows' ? makeArrows()
        : kind === 'math' ? makeMath()
        : kind === 'mash' ? makeMash()
        : kind === 'stop' ? makeStop()
        : kind === 'gems' ? makeGems()
        : kind === 'order' ? makeOrder()
        : kind === 'count' ? makeCount()
        : kind === 'copy' ? makeCopy()
        : makeOdd();
      // the very first rock gives a little extra time to get going
      timeMax = (ch.time + (score === 0 ? 2 : 0)) * (advanced() ? 0.88 : 1) * (1 + perk('time') * 0.12) * (modOn('sleepy') ? 2 : 1) * (bossRock() ? 0.9 + perk('boss') * 0.35 : 1);
      timeLeft = timeMax;
      lastTickSec = Math.ceil(timeLeft);
      titleEl.textContent = (bossRock() ? `👹 BOSS ROCK ${bossPart + 1}/2: ` : '') + ch.title;
      bodyEl.innerHTML = '';
      bodyEl.appendChild(ch.body);
      panel.hidden = false;
      phase = 'play';
    }

    // ---------- game flow ----------
    function updateHud() {
      scoreEl.innerHTML = `🪨 <b>${score}</b> <small>Best ${best}</small>`;
    }
    function setSay(text: string, t: number) {
      say = text;
      sayT = t;
    }

    function start() {
      unlockAudio();
      play('start');
      resetPerks(); bossPart = 0; saves = 0; shoes = takeBoost('life') ? 1 : 0;
      score = 0;
      rocks = [
        { x: 0, top: SAFE_TOP, seed: Math.random() },
        { x: GAP, top: SAFE_TOP, seed: Math.random() },
      ];
      cur = 0;
      camX = 0;
      man = { x: 0, y: SAFE_TOP, vy: 0, visible: true };
      bits.length = 0;
      lastKind = null;
      overlay.innerHTML = '';
      overlay.hidden = true;
      hud.hidden = false;
      updateHud();
      setSay('Help!', 1.2);
      newChallenge();
      friends.score(0);
      friends.playing(true);
      gameStarted();
    }

    function timeUp() {
      if (modOn('god') || saves < perk('save') + shoes) {
        if (!modOn('god')) saves++;
        timeMax = Math.max(timeMax, 6);
        timeLeft = timeMax;
        setSay('Brrr! Saved!', 1.2);
        play('win');
        return;
      }
      phase = 'fall';
      fallT = 0;
      ch = null;
      man.vy = -150;
      titleEl.textContent = 'Too slow!';
      bodyEl.innerHTML = '';
      timerBar.style.width = '0%';
      timerText.textContent = '0.0';
      setSay('AAAH!', 2);
      play('crumble');
    }

    function gameOver() {
      phase = 'over';
      friends.playing(false);
      recordStat('lava-leap', 'Games played');
      recordBest('lava-leap', 'Most rocks', score);
      gameFinished(undefined, score);
      panel.hidden = true;
      const msg = pick([
        'You fell in the lava!',
        'Splash! Into the lava you go!',
        'Oh no, hot hot hot!',
      ]);
      overlay.hidden = false;
      overlay.innerHTML = `
        <div class="ll-card">
          <h1>Oh no!</h1>
          <p class="ll-big-msg">${msg}</p>
          <p>You made it across <b>${score}</b> rock${score === 1 ? '' : 's'}.${score > 0 && score >= best ? ' <b class="ll-new">New best!</b>' : ''}</p>
          <p class="ll-dim">Best: ${best}</p>
          <div class="ll-row">
            <button class="ll-btn ll-go" data-b="play">Play again</button>
            <button class="ll-btn ll-ghost" data-b="exit">Back to games</button>
          </div>
        </div>`;
    }

    function showTitle() {
      phase = 'title';
      panel.hidden = true;
      hud.hidden = true;
      overlay.hidden = false;
      overlay.innerHTML = `
        <div class="ll-card">
          <h1 class="ll-logo">Lava Leap</h1>
          <p class="ll-big-msg">You are stuck on a rock that is sinking into the lava!</p>
          <p>Do each quick challenge before the time runs out and he jumps to the next rock. Too slow, and he falls in.</p>
          <p class="ll-dim">Arrows, math, tapping, stop the arrow, pop the gems, find the odd one. It gets faster as you go!</p>
          ${best ? `<p>Your best: <b>${best}</b> rocks</p>` : ''}
          <div class="ll-row">
            <button class="ll-btn ll-go" data-b="play">Play</button>
            <button class="ll-btn ll-ghost" data-b="exit">Back to games</button>
          </div>
        </div>`;
    }

    // ---------- input ----------
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      if (b === 'play') start();
      else if (b === 'exit') onExit();
      else if (b === 'mute') {
        setMuted(!isMuted());
        showMute();
      }
    });
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      if (phase === 'play' && ch?.key?.(e.key)) {
        e.preventDefault();
        return;
      }
      if ((phase === 'title' || phase === 'over') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        start();
      } else if (e.key === 'Escape') {
        onExit();
      }
    }
    addEventListener('keydown', onKey);

    // ---------- update ----------
    function emit(x: number, y: number, n: number, colors: string[], power: number) {
      for (let i = 0; i < n; i++) {
        const a = rand(-Math.PI, 0);
        const s = rand(0.3, 1) * power;
        bits.push({
          x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0, max: rand(0.6, 1.3), r: rand(2, 5), color: pick(colors),
        });
      }
    }

    function update(dt: number) {
      clock += dt;
      if (sayT > 0) sayT -= dt;
      if (shake > 0) shake = Math.max(0, shake - dt * 2);
      const rock = rocks[cur];

      if (phase === 'play' && ch && rock) {
        timeLeft -= dt;
        ch.tick?.(dt);
        const sec = Math.ceil(timeLeft);
        if (sec !== lastTickSec && timeLeft < 3 && timeLeft > 0) play('tick');
        lastTickSec = sec;
        if (timeLeft < 2 && sayT <= 0) setSay(pick(['Hurry!', 'Hot!', 'Quick!', 'Eek!']), 0.8);
        if (timeLeft <= 0) timeUp();
      }

      // your rock sinks with the timer
      if (rock && (phase === 'play' || phase === 'jump')) {
        if (phase === 'play') {
          const f = Math.max(0, timeLeft / timeMax);
          rock.top = SINK_TOP - (SINK_TOP - SAFE_TOP) * f;
        }
        if (phase === 'play') man.y = rock.top;
      }
      // old rocks keep sinking
      for (let i = 0; i < cur; i++) rocks[i].top += 60 * dt;

      if (phase === 'jump') {
        const from = rocks[cur];
        const to = rocks[cur + 1];
        jumpT += dt / 0.6;
        const t = Math.min(1, jumpT);
        man.x = from.x + (to.x - from.x) * t;
        man.y = from.top + (to.top - from.top) * t - Math.sin(t * Math.PI) * 70;
        from.top += 80 * dt;
        if (t >= 1) {
          cur++;
          man.x = to.x;
          man.y = to.top;
          rocks.push({ x: to.x + GAP, top: SAFE_TOP, seed: Math.random() });
          if (rocks.length > 6) {
            rocks.shift();
            cur--;
          }
          play('land');
          newChallenge();
        }
      }

      if (phase === 'fall') {
        fallT += dt;
        if (rock) rock.top += 260 * dt;
        if (man.visible) {
          man.vy += 700 * dt;
          man.y += man.vy * dt;
          if (man.y > LAVA_Y + 8) {
            man.visible = false;
            shake = 1;
            play('splash');
            emit(man.x, LAVA_Y, 40, ['#ffdf5a', '#ff8a1a', '#ff4a1a', '#fff2b0'], 260);
            for (let i = 0; i < 12; i++) {
              bits.push({
                x: man.x + rand(-14, 14), y: LAVA_Y - rand(0, 10), vx: rand(-12, 12), vy: rand(-50, -25),
                life: 0, max: rand(1.2, 2), r: rand(7, 13), color: 'smoke',
              });
            }
          }
        }
        if (fallT > 2.3) gameOver();
      }

      camX += (man.x - camX) * Math.min(1, dt * 4);

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life += dt;
        if (b.color !== 'smoke') b.vy += 500 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life > b.max || (b.color !== 'smoke' && b.y > LAVA_Y + 20)) bits.splice(i, 1);
      }
      if (embers.length < 40 && Math.random() < dt * 25) {
        embers.push({
          x: camX + rand(-viewW / 2, viewW / 2), y: LAVA_Y, vx: rand(-8, 8), vy: rand(-40, -15),
          life: 0, max: rand(2, 5), r: rand(0.8, 2), color: pick(['#ffb43a', '#ff7a2a', '#ffe08a']),
        });
      }
      for (let i = embers.length - 1; i >= 0; i--) {
        const b = embers[i];
        b.life += dt;
        b.x += (b.vx + Math.sin(clock * 2 + i) * 6) * dt;
        b.y += b.vy * dt;
        if (b.life > b.max) embers.splice(i, 1);
      }

      // timer bar
      if (phase === 'play') {
        const f = Math.max(0, timeLeft / timeMax);
        timerBar.style.width = `${f * 100}%`;
        timerBar.style.background = f > 0.5 ? '#5bd36a' : f > 0.25 ? '#ffc53d' : '#ff4a3a';
        timerText.textContent = Math.max(0, timeLeft).toFixed(1);
        panel.classList.toggle('hot', f < 0.25);
      } else {
        panel.classList.remove('hot');
      }
    }

    // ---------- drawing ----------
    function drawRock(r: Rock) {
      const w = 64;
      const x = r.x - w / 2;
      const y = r.top;
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, '#5a4a44');
      g.addColorStop(0.5, '#7a665c');
      g.addColorStop(1, '#3e322e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 6);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x + w - 8, y + 1);
      ctx.lineTo(x + w + 4, y + 7);
      ctx.lineTo(x + w - 2, H + 20);
      ctx.lineTo(x + 2, H + 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9a8478';
      ctx.fillRect(x + 4, y + 1, w - 10, 4);
      // cracks
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const s = r.seed * 10;
      ctx.moveTo(x + 14 + s, y + 8);
      ctx.lineTo(x + 20 + s, y + 26);
      ctx.lineTo(x + 12 + s, y + 44);
      ctx.moveTo(x + w - 16 - s, y + 14);
      ctx.lineTo(x + w - 24 - s, y + 36);
      ctx.stroke();
      // glowing bottom where the lava heats it
      const hg = ctx.createLinearGradient(0, LAVA_Y - 30, 0, LAVA_Y);
      hg.addColorStop(0, 'rgba(255,90,20,0)');
      hg.addColorStop(1, 'rgba(255,120,30,.7)');
      ctx.fillStyle = hg;
      ctx.fillRect(x, Math.max(y, LAVA_Y - 30), w, LAVA_Y - Math.max(y, LAVA_Y - 30));
    }

    function drawMan() {
      if (!man.visible) return;
      const x = man.x;
      const y = man.y;
      const t = clock;
      const nervous = phase === 'play' && timeLeft / timeMax < 0.35;
      const jx = nervous ? Math.sin(t * 40) * 1.2 : 0;
      ctx.save();
      ctx.translate(x + jx, y);
      // your own My Character, or the blocky guy with wavy hair
      const pose = phase === 'jump' ? { arms: 1 }
        : phase === 'fall' ? { arms: 0.7 + Math.sin(t * 30) * 0.3, ko: true }
        : nervous ? { arms: 0.7 + Math.sin(t * 22) * 0.3, squash: 0.15 }
        : { arms: 0.15 + Math.max(0, Math.sin(t * 1.5)) * 0.5, squash: 0.06 + Math.sin(t * 3) * 0.06 };
      drawJumper(ctx, me, 52, { ...pose, facing: 1, t });
      // sweat drops when it's getting hot
      if (nervous) {
        ctx.fillStyle = '#9fdcff';
        const d = (t * 2) % 1;
        ctx.beginPath();
        ctx.ellipse(15, -50 + d * 10, 1.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawFriends(left: number, right: number) {
      if (phase === 'title') return;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.y > LAVA_Y + 8) continue;
        // a bit to one side, so people on the same rock don't hide each other
        const x = v.x - 26 + (o.id % 3) * 9;
        if (x < left + 30) nameTag(ctx, { name: `◀ ${o.name}`, color: o.color }, left + 62, 150 + (o.id % 8) * 13, 11);
        else if (x > right - 30) nameTag(ctx, { name: `${o.name} ▶`, color: o.color }, right - 78, 150 + (o.id % 8) * 13, 11);
        else {
          if (!rocks.some((r) => Math.abs(r.x - v.x) < 40)) drawRock({ x: Math.round(v.x / GAP) * GAP, top: v.t, seed: 0.5 });
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.translate(x, v.y);
          drawJumper(ctx, o.char, 46, { arms: v.m === 'jump' ? 1 : v.m === 'fall' ? 0.8 : 0.15, ko: v.m === 'fall', facing: 1, t: clock + o.id });
          ctx.restore();
          nameTag(ctx, o, x, v.y - 54 - (o.id % 3) * 11, 11);
        }
      }
    }

    function drawSay() {
      if (sayT <= 0 || !say || (!man.visible && phase !== 'fall')) return;
      const x = man.x + 18;
      const y = Math.min(man.y, LAVA_Y) - 70;
      ctx.font = 'bold 13px ui-rounded, system-ui, sans-serif';
      const w = ctx.measureText(say).width + 14;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(x, y - 12, w, 22, 9);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 9);
      ctx.lineTo(x - 2, y + 18);
      ctx.lineTo(x + 14, y + 9);
      ctx.fill();
      ctx.fillStyle = '#c0261a';
      ctx.textBaseline = 'middle';
      ctx.fillText(say, x + 7, y);
    }

    function drawLava(left: number, right: number) {
      const glow = ctx.createLinearGradient(0, LAVA_Y - 120, 0, LAVA_Y);
      glow.addColorStop(0, 'rgba(255,80,20,0)');
      glow.addColorStop(1, 'rgba(255,110,30,.35)');
      ctx.fillStyle = glow;
      ctx.fillRect(left, LAVA_Y - 120, right - left, 120);

      const g = ctx.createLinearGradient(0, LAVA_Y - 6, 0, H);
      g.addColorStop(0, '#ffd23a');
      g.addColorStop(0.15, '#ff8a1a');
      g.addColorStop(0.6, '#e2401a');
      g.addColorStop(1, '#8a1a0a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(left, H + 10);
      for (let x = Math.floor(left / 8) * 8; x <= right + 8; x += 8) {
        const y = LAVA_Y + Math.sin(x * 0.04 + clock * 2) * 3 + Math.sin(x * 0.11 - clock * 3) * 1.5;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(right + 8, H + 10);
      ctx.closePath();
      ctx.fill();
      // blobs and bubbles
      ctx.fillStyle = 'rgba(255,230,120,.5)';
      for (let i = 0; i < 14; i++) {
        const bx = Math.floor(left / 90) * 90 + i * 90 + ((i * 37) % 50);
        const p = (clock * 0.6 + i * 0.37) % 1;
        const by = LAVA_Y + 8 + ((i * 13) % 50);
        ctx.beginPath();
        ctx.ellipse(bx + Math.sin(clock + i) * 6, by, 14 + (i % 3) * 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        if (p > 0.75) {
          ctx.strokeStyle = 'rgba(255,240,170,.8)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(bx + 20, LAVA_Y - 1, (p - 0.75) * 24, Math.PI, 0);
          ctx.stroke();
        }
      }
    }

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // cave background
      const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
      bg.addColorStop(0, '#1a0a12');
      bg.addColorStop(0.6, '#4a1414');
      bg.addColorStop(1, '#8a2a10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const sx = shake ? rand(-4, 4) * shake : 0;
      const sy = shake ? rand(-4, 4) * shake : 0;
      ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - camX * scale + sx * scale, sy * scale);
      const left = camX - viewW / 2 - 20;
      const right = camX + viewW / 2 + 20;

      // far cave walls (parallax)
      ctx.fillStyle = '#2a0f12';
      const off = camX * 0.5; // walls drift at half speed
      for (let i = Math.floor((left - off) / 120) - 1; i * 120 + off < right; i++) {
        const wx = i * 120 + off;
        const h = 60 + ((((i * 53) % 70) + 70) % 70);
        ctx.beginPath();
        ctx.moveTo(wx, LAVA_Y);
        ctx.lineTo(wx + 30, LAVA_Y - h);
        ctx.lineTo(wx + 70, LAVA_Y - h * 0.7);
        ctx.lineTo(wx + 120, LAVA_Y);
        ctx.fill();
      }

      for (const b of embers) {
        ctx.globalAlpha = 1 - b.life / b.max;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.r, b.r);
      }
      ctx.globalAlpha = 1;

      drawFriends(left, right);
      for (const r of rocks) if (r.top < H) drawRock(r);
      drawMan();
      drawLava(left, right);
      for (const b of bits) {
        const a = 1 - b.life / b.max;
        if (b.color === 'smoke') {
          ctx.fillStyle = `rgba(80,70,70,${a * 0.6})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * (1 + b.life), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = a;
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      drawSay();
    }

    // ---------- loop ----------
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt);
      if (phase !== 'title' && phase !== 'over') {
        friends.score(score);
        friends.share({ x: Math.round(man.x), y: Math.round(man.visible ? man.y : H), t: Math.round(rocks[cur]?.top ?? SAFE_TOP), m: phase });
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    // a calm scene behind the title screen
    rocks = [{ x: 0, top: SAFE_TOP, seed: 0.3 }, { x: GAP, top: SAFE_TOP, seed: 0.7 }];
    showTitle();
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      friends.close();
      removeEventListener('keydown', onKey);
      offChar();
      removeEventListener('resize', resize);
      root.innerHTML = '';
    };
  },
};
export default game;

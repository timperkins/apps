// Coin Flip (Tim's handwritten page): click the coin to flip it. Heads or tails, 50/50.
import './style.css';
import headsImg from './art/heads.webp';
import tailsImg from './art/tails.webp';
import type { GameModule } from '../types';
import { together } from '../../net/together';

// Heads is Tim's photo of a shiny gold 1964 penny; tails is drawn to match, with the Lincoln Memorial from that penny's back.
const FACE = (src: string) => `<img src="${src}" alt="" draggable="false">`;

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
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.cf')!;
    const spin = el.querySelector<HTMLDivElement>('.cf-spin')!;
    const result = el.querySelector<HTMLParagraphElement>('.cf-result')!;
    const count = { H: 0, T: 0 };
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
        result.className = `cf-result ${side === 'H' ? 'heads' : 'tails'}`;
        el.querySelector(`[data-n="${side}"]`)!.textContent = String(count[side]);
        ding(side === 'H' ? 880 : 660, 0.35);
      }, 1500);
    }

    el.querySelector('.cf-coin')!.addEventListener('click', flip);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); flip(); }
      if (e.code === 'KeyH') setGuess('H');
      if (e.code === 'KeyT') setGuess('T');
      if (e.code === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    el.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      const g = (e.target as HTMLElement).closest<HTMLElement>('[data-g]')?.dataset.g;
      if (g) setGuess(g as 'H' | 'T');
      if (a === 'exit') onExit();
      if (a === 'reset') {
        count.H = count.T = 0;
        el.querySelectorAll('[data-n]').forEach((b) => (b.textContent = '0'));
      }
    });

    return () => {
      clearTimeout(timer);
      friends.close();
      window.removeEventListener('keydown', onKey);
      void audio?.close();
    };
  },
};

export default game;

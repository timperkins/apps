// Coin Flip (Tim's handwritten page): click the coin to flip it. Heads or tails, 50/50.
import './style.css';
import headsImg from './art/heads.webp';
import tailsImg from './art/tails.webp';
import type { GameModule } from '../types';

// Heads is Tim's photo of a shiny gold 1964 penny; tails is drawn to match, with the Lincoln Memorial from that penny's back.
const FACE = (src: string) => `<img src="${src}" alt="" draggable="false">`;

const SAVE_KEY = 'coin-flip-v1';

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Coin Flip';
    root.innerHTML = `<div class="cf">
      <button class="cf-back" data-a="exit">← Games</button>
      <h1>Coin Flip</h1>
      <p class="cf-tip">Click the coin to flip it!</p>
      <button class="cf-coin" aria-label="Flip the coin"><div class="cf-spin">
        <div class="cf-face cf-h">${FACE(headsImg)}</div><div class="cf-face cf-t">${FACE(tailsImg)}</div>
      </div></button>
      <p class="cf-result" aria-live="polite">&nbsp;</p>
      <p class="cf-tally"><span>Heads: <b data-n="H">0</b></span><span>Tails: <b data-n="T">0</b></span></p>
      <button class="cf-reset" data-a="reset">Reset count</button>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.cf')!;
    const spin = el.querySelector<HTMLDivElement>('.cf-spin')!;
    const result = el.querySelector<HTMLParagraphElement>('.cf-result')!;
    const count = { H: 0, T: 0 };
    try { // the count stays from last time
      const old = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<typeof count>;
      count.H = Math.max(0, Number(old.H) || 0); count.T = Math.max(0, Number(old.T) || 0);
    } catch { /* a broken save: start at 0 */ }
    const showCount = () => {
      for (const k of ['H', 'T'] as const) el.querySelector(`[data-n="${k}"]`)!.textContent = String(count[k]);
    };
    const keepCount = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(count)); } catch { /* storage full */ } };
    showCount();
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

    function flip() {
      if (flipping) return;
      flipping = true;
      const side: 'H' | 'T' = Math.random() < 0.5 ? 'H' : 'T';
      const turns = 5 + Math.floor(Math.random() * 3);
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
        result.textContent = side === 'H' ? 'Heads!' : 'Tails!';
        result.className = `cf-result ${side === 'H' ? 'heads' : 'tails'}`;
        showCount(); keepCount();
        ding(side === 'H' ? 880 : 660, 0.35);
      }, 1500);
    }

    el.querySelector('.cf-coin')!.addEventListener('click', flip);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); flip(); }
      if (e.code === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    el.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'exit') onExit();
      if (a === 'reset') {
        count.H = count.T = 0;
        showCount(); keepCount();
      }
    });

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      void audio?.close();
    };
  },
};

export default game;

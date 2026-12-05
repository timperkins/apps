// Coin Flip (Tim's handwritten page): click the coin to flip it. Heads or tails, 50/50.
import './style.css';
import type { GameModule } from '../types';

const FACE = (side: 'H' | 'T') => `<svg viewBox="0 0 200 200" aria-hidden="true">
  <circle cx="100" cy="100" r="98" fill="#b8860b"/>
  <circle cx="100" cy="100" r="90" fill="url(#cf-gold-${side})"/>
  <circle cx="100" cy="100" r="72" fill="none" stroke="#c99a1e" stroke-width="5" stroke-dasharray="3 7"/>
  <defs><radialGradient id="cf-gold-${side}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff2a8"/><stop offset=".5" stop-color="#ffd34a"/><stop offset="1" stop-color="#e0a820"/></radialGradient></defs>
  ${side === 'H'
    ? `<g fill="#a8740a"><circle cx="100" cy="86" r="26"/><path d="M58 150q42-50 84 0z"/></g><circle cx="92" cy="82" r="4" fill="#ffe27a"/>`
    : `<g fill="#a8740a"><path d="M100 46l14 30 32 4-24 22 6 32-28-16-28 16 6-32-24-22 32-4z"/></g>`}
  <text x="100" y="182" font-size="22" font-weight="900" text-anchor="middle" fill="#8a5c06" font-family="sans-serif" letter-spacing="3">${side === 'H' ? 'HEADS' : 'TAILS'}</text>
</svg>`;

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Coin Flip';
    root.innerHTML = `<div class="cf">
      <button class="cf-back" data-a="exit">← Games</button>
      <h1>Coin Flip</h1>
      <p class="cf-tip">Click the coin to flip it!</p>
      <button class="cf-coin" aria-label="Flip the coin"><div class="cf-spin">
        <div class="cf-face cf-h">${FACE('H')}</div><div class="cf-face cf-t">${FACE('T')}</div>
      </div></button>
      <p class="cf-result" aria-live="polite">&nbsp;</p>
      <p class="cf-tally"><span>Heads: <b data-n="H">0</b></span><span>Tails: <b data-n="T">0</b></span></p>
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
        el.querySelector(`[data-n="${side}"]`)!.textContent = String(count[side]);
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
        el.querySelectorAll('[data-n]').forEach((b) => (b.textContent = '0'));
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

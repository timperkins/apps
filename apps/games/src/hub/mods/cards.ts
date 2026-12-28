// The page where you pick a power card in Advanced mode. The game all but stops while it's up. Click one or press its number.
import { perksTaken, setCardPage, type Card } from './state';
import { isTouch, onTap } from './tap';
import { burst, setBoost } from './effects';

let box: HTMLElement | null = null;
export const cardsOpen = () => !!box;
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function closeCards() {
  if (!box) return;
  box.remove(); box = null;
  window.removeEventListener('keydown', onKey, true);
  setBoost(1);
}
let choose: (i: number) => void = () => {};
function onKey(e: KeyboardEvent) {
  if (!box) return;
  const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
  e.stopImmediatePropagation();
  if (n >= 0) { e.preventDefault(); choose(n); }
}

export function startCards() {
  setCardPage((title, cards, pick) => {
    closeCards();
    const locked = document.pointerLockElement as HTMLElement | null;
    document.exitPointerLock?.();
    setBoost(0.01);
    const have = perksTaken();
    box = document.createElement('div');
    box.className = 'rules-dim adv-dim';
    box.innerHTML = `<div class="adv-cards" role="dialog" aria-label="Pick a power"><h2>${esc(title)}</h2><p>${isTouch() ? 'Tap a power' : `Pick a power (or press 1 to ${cards.length})`}</p><div class="n${cards.length}">${cards.map((c: Card, i) => `<button data-i="${i}"><i>${c.icon}</i><b>${esc(c.name)}</b><small>${esc(c.note)}</small><em>${'★'.repeat(have[c.id] ?? 0)}${'☆'.repeat(Math.min(5, c.max ?? 5) - Math.min(5, have[c.id] ?? 0))}</em></button>`).join('')}</div></div>`;
    document.body.appendChild(box);
    const opened = Date.now();
    choose = (i) => {
      const c = cards[i];
      if (!c || Date.now() - opened < 350) return; // you may still be clicking from the fight
      const r = box?.querySelectorAll('button')[i]?.getBoundingClientRect();
      closeCards();
      if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 40, 'spark');
      pick(c);
      try { void (locked?.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* click the game to look around again */ }
    };
    onTap(box, (t) => { const b = t.closest<HTMLElement>('button'); if (b) choose(Number(b.dataset.i)); });
    window.addEventListener('keydown', onKey, true);
  });
}

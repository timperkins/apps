// Tim's page: "on all games press Esc to see rules and save, quit etc." Pressing Esc in any game opens this menu
// on top of it: Keep playing, Rules, Save, the game's own menu (sends the game the Esc it used to get) and Quit.
// While it's open the game's animation is held still (one-player games stop; online games keep going for others).
import type { GameEntry } from '../games/types';
import { saveNow } from './account';
import { musicFor, musicOn, setMusicOn } from './music';

let box: HTMLElement | null = null;
let forwarding = false;
let gameWin: Window = window;
let openRulesFn: (() => void) | null = null;

export const escMenuOpen = () => !!box;
export const isForwarding = () => forwarding;

// ---------- holding the game still ----------
// Every game draws with requestAnimationFrame, so while the menu is open frames are held back, and the time they
// see skips the paused part so nothing jumps when it comes back.
const realRaf = window.requestAnimationFrame.bind(window);
let held: { id: number; cb: FrameRequestCallback }[] = [];
let pausedAt = 0, pausedFor = 0, nextHeld = -1;
window.requestAnimationFrame = (cb: FrameRequestCallback) => {
  if (pausedAt) {
    const id = nextHeld--;
    held.push({ id, cb });
    return id;
  }
  return realRaf((t) => cb(t - pausedFor));
};
const realCancel = window.cancelAnimationFrame.bind(window);
window.cancelAnimationFrame = (id: number) => {
  if (id < 0) held = held.filter((h) => h.id !== id);
  else realCancel(id);
};

// Things holding the game still (the Esc menu, a message from the 32123 list); it moves again when none are left.
const holders = new Set<string>();
export function holdGame(who: string) {
  holders.add(who);
  if (!pausedAt) pausedAt = performance.now();
}
/** Whether who is holding the game still right now. */
export const heldBy = (who: string) => holders.has(who);
export function releaseGame(who: string) {
  holders.delete(who);
  if (!pausedAt || holders.size) return;
  pausedFor += performance.now() - pausedAt;
  pausedAt = 0;
  const list = held;
  held = [];
  for (const h of list) realRaf((t) => h.cb(t - pausedFor));
}

// ---------- the menu ----------
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function setRulesOpener(fn: () => void) {
  openRulesFn = fn;
}

export function closeEscMenu() {
  box?.remove();
  box = null;
  releaseGame('esc');
}

/** Sends the game the Esc it would have had, for its own pause or settings menu. */
function forwardEsc() {
  const w = gameWin;
  const target = (w.document.activeElement as HTMLElement | null) ?? w.document.body;
  forwarding = true;
  try {
    for (const type of ['keydown', 'keyup'] as const) {
      target.dispatchEvent(new ((w as unknown as typeof globalThis).KeyboardEvent ?? KeyboardEvent)(type, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true } as KeyboardEventInit));
    }
  } finally {
    forwarding = false;
  }
}

const musicLabel = () => (musicOn() ? '🎵 Music: on' : '🔇 Music: off');

export function openEscMenu(entry: GameEntry, from: Window) {
  if (box) return;
  gameWin = from;
  holdGame('esc');
  box = document.createElement('div');
  box.className = 'rules-dim esc-dim';
  box.innerHTML = `<div class="rules-card esc-card" role="dialog" aria-label="${esc(entry.title)} menu">
    <button class="rules-x" data-a="close" aria-label="Close">✕</button>
    <h2>⏸ ${esc(entry.title)}</h2>
    <div class="esc-btns">
      <button class="hub-btn" data-a="close">▶ Keep playing</button>
      <button class="hub-btn ghost" data-a="rules">📜 Rules</button>
      <button class="hub-btn ghost" data-a="save">💾 Save</button>
      ${musicFor(entry.id) ? `<button class="hub-btn ghost" data-a="music">${musicLabel()}</button>` : ''}
      <button class="hub-btn ghost" data-a="game">⚙️ Game's own menu</button>
      <button class="hub-btn ghost esc-quit" data-a="quit">🚪 Quit to games</button>
    </div>
    <p class="esc-note" hidden></p>
    <p class="rules-foot">Press <kbd>Esc</kbd> to keep playing</p>
  </div>`;
  const note = box.querySelector<HTMLElement>('.esc-note')!;
  box.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (t === box) { closeEscMenu(); return; }
    const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'close') closeEscMenu();
    else if (a === 'rules') { closeEscMenu(); openRulesFn?.(); }
    else if (a === 'music') { setMusicOn(!musicOn()); t.closest('button')!.textContent = musicLabel(); }
    else if (a === 'game') { closeEscMenu(); forwardEsc(); }
    else if (a === 'quit') {
      // let the game save on its way out, like when the page closes
      try { gameWin.dispatchEvent(new Event('pagehide')); } catch { /* ignore */ }
      closeEscMenu();
      location.hash = '';
    } else if (a === 'save') {
      note.hidden = false;
      note.textContent = 'Saving…';
      try {
        gameWin.dispatchEvent(new Event('pagehide'));
        gameWin.dispatchEvent(new Event('beforeunload'));
        gameWin.dispatchEvent(new Event('games:save'));
      } catch { /* a game's save handler failed: still upload what's there */ }
      const where = await saveNow().catch(() => 'device' as const);
      note.textContent = where === 'cloud' ? '✅ Saved to your profile. You can keep going on any device.'
        : where === 'guest' ? '⚠️ Guests don’t save. Make a profile on the first page to keep your games.'
        : '✅ Saved on this device.';
    }
  });
  document.body.appendChild(box);
  box.querySelector<HTMLElement>('.hub-btn')?.focus();
}

// Tim's page: "press r and u to see the rules in any game". Holding R and U together while a game is open shows
// that game's rules (from src/games/rules.ts) on top of it. R + U again, Esc, ✕ or a click outside closes them.
// Whichever of the two keys goes down second is kept from the game, so pressing U first never sets off a game's R.
// Tim's later page: "on all games press Esc to see rules and save, quit etc." Esc in any game opens the hub's menu
// (escmenu.ts) instead of going to the game; its "Game's own menu" button passes the Esc on to the game.
import { RULES } from '../games/rules';
import type { GameEntry } from '../games/types';
import { closeModsPanel, modsPanelOpen } from './mods/panel';
import { closeShop, shopOpen } from './shop';
import { closeComments, commentsOpen } from './comments';
import { closeEscMenu, escMenuOpen, heldBy, isForwarding, openEscMenu, setRulesOpener } from './escmenu';

let current: GameEntry | null = null;
let box: HTMLElement | null = null;
const down = new Set<string>();
const hooked = new WeakSet<Window>();

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/** Tells the rules which game is open (null on the hub's own pages). */
export function setRulesGame(entry: GameEntry | null) {
  current = entry;
  if (!entry) { closeRules(); closeEscMenu(); closeComments(); closeShop(); }
}

export function closeRules() {
  box?.remove();
  box = null;
}

export function openRules() {
  if (!current || box) return;
  const r = RULES[current.id];
  box = document.createElement('div');
  box.className = 'rules-dim';
  box.innerHTML = `<div class="rules-card" role="dialog" aria-label="${esc(current.title)} rules">
    <button class="rules-x" data-close aria-label="Close">✕</button>
    <h2>📜 ${esc(current.title)}</h2>
    ${r ? `<p class="rules-goal"><b>Goal:</b> ${fmt(r.goal)}</p>
    <h3>Rules</h3><ul>${r.rules.map((l) => `<li>${fmt(l)}</li>`).join('')}</ul>
    ${r.keys?.length ? `<h3>Controls</h3><ul class="rules-keys">${r.keys.map((l) => `<li>${fmt(l)}</li>`).join('')}</ul>` : ''}`
      : `<p class="rules-goal">${fmt(current.tagline)}</p>`}
    <p class="rules-foot">Press <kbd>R</kbd> + <kbd>U</kbd> or <kbd>Esc</kbd> to close</p>
  </div>`;
  box.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    if (t === box || t.closest('[data-close]')) {
      e.preventDefault();
      closeRules();
    }
  });
  document.body.appendChild(box);
}

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};

function onKeyDown(e: KeyboardEvent) {
  if (heldBy('msg')) {
    // A message from the 32123 list is up: typing goes to its reply box, nothing reaches the game.
    if (!typing(e.target)) e.stopImmediatePropagation();
    return;
  }
  if (commentsOpen()) {
    // A game's comments are up (also on the picker): typing goes to the comment box, Esc closes them.
    if (e.code === 'Escape' || e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) closeComments(); }
    else if (!typing(e.target)) e.stopImmediatePropagation();
    return;
  }
  if (shopOpen()) {
    // The O-coin shop, also on the picker.
    if (e.code === 'Escape' || e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) closeShop(); }
    else if (current) e.stopImmediatePropagation();
    return;
  }
  if (!current || isForwarding()) return;
  if (escMenuOpen()) {
    // While the menu is up, keys don't reach the game. Esc closes it.
    e.stopImmediatePropagation();
    if (e.code === 'Escape' || e.key === 'Escape') { e.preventDefault(); if (!e.repeat) closeEscMenu(); }
    return;
  }
  if (modsPanelOpen()) {
    // Same for the mods and settings page.
    e.stopImmediatePropagation();
    if (e.code === 'Escape' || e.key === 'Escape') { e.preventDefault(); if (!e.repeat) closeModsPanel(); }
    return;
  }
  if (typing(e.target)) return;
  if ((e.code === 'Escape' || e.key === 'Escape') && !box) {
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!e.repeat) openEscMenu(current, e.view ?? window);
    return;
  }
  const k = e.code === 'KeyR' || e.code === 'KeyU' ? e.code : (e.key ?? '').toLowerCase() === 'r' ? 'KeyR' : (e.key ?? '').toLowerCase() === 'u' ? 'KeyU' : '';
  if (box) {
    // While the rules are up, keys don't reach the game.
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); closeRules(); return; }
    if (k && !e.repeat) {
      down.add(k);
      if (down.has('KeyR') && down.has('KeyU')) closeRules();
    }
    return;
  }
  if (!k) return;
  const other = k === 'KeyR' ? 'KeyU' : 'KeyR';
  if (down.has(other)) {
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!e.repeat) openRules();
  }
  down.add(k);
}

function onKeyUp(e: KeyboardEvent) {
  if (current && !isForwarding() && (e.code === 'Escape' || e.key === 'Escape')) e.stopImmediatePropagation();
  const k = e.code === 'KeyR' || e.code === 'KeyU' ? e.code : (e.key ?? '').toLowerCase() === 'r' ? 'KeyR' : (e.key ?? '').toLowerCase() === 'u' ? 'KeyU' : '';
  if (k) down.delete(k);
}

function hook(w: Window) {
  if (hooked.has(w)) return;
  hooked.add(w);
  w.addEventListener('keydown', onKeyDown, true);
  w.addEventListener('keyup', onKeyUp, true);
  w.addEventListener('blur', () => down.clear());
}

/** Starts listening. Games that run in a same-site frame (Space Defender) get the keys too; O&D has its own. */
export function startRules() {
  setRulesOpener(openRules);
  hook(window);
  window.addEventListener('blur', () => {
    // Focus moved into a frame: listen there too if it's ours.
    setTimeout(() => {
      const f = document.activeElement;
      if (f instanceof HTMLIFrameElement) {
        try {
          const w = f.contentWindow;
          if (w && w.document) hook(w);
        } catch {
          /* another site's frame (O&D): it shows its own rules */
        }
      }
    }, 0);
  });
}

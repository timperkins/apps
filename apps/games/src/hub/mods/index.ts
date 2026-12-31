// Starts the mods for whichever game is open. main.ts calls gameOpened() and gameClosed(); see list.ts for the mods.
import './mods.css';
import type { GameEntry } from '../../games/types';
import { escMenuOpen, openEscMenu } from '../escmenu';
import { advancedFor, endAdvanced, startAdvanced } from './advanced';
import { clearAim } from './aim';
import { cardsOpen, closeCards, startCards } from './cards';
import { dropClock, hookClock } from './clock';
import { effectsFor, endEffects, hookSharp, hookSound, pickSharp, startEffects } from './effects';
import { hookInput, inputLive, startInput } from './input';
import { endKnow, knowFor, startKnow } from './know';
import { MODS } from './list';
import { inLobby } from './lobby';
import { closeModsPanel, modsPanelOpen, openModsPanel, setRestart } from './panel';
import { EXTRAS } from './special';
import { soundButton } from '../soundbutton';
import { payClose, payOpen, startPay } from '../ocoinpay';
import { boostsClosed } from '../boosts';
import { packFor, packGone } from '../packs';
import { shopOpen } from '../shop';
import { tapSounds, type TapSounds } from '../tapsounds';
import { isTouch, onTap } from './tap';
import { loadFor, markPower, onMods, resetPerks, setMenu, setOthers, settings } from './state';

type W = Window & typeof globalThis;
let tab: HTMLButtonElement | null = null, frame: HTMLIFrameElement | null = null, frameWin: W | null = null, root: HTMLElement | null = null;

// ---------- is anyone playing with you? ----------
const links = new Set<RTCPeerConnection>();
function watchLinks(w: W) {
  const Real = w.RTCPeerConnection;
  if (!Real) return;
  const count = () => {
    for (const p of links) if (p.connectionState === 'closed' || p.connectionState === 'failed') links.delete(p);
    setOthers([...links].some((p) => p.connectionState === 'connected'));
  };
  w.RTCPeerConnection = new Proxy(Real, {
    construct(T, args: [RTCConfiguration?], N) {
      const p = Reflect.construct(T, args, N) as RTCPeerConnection;
      links.add(p);
      p.addEventListener('connectionstatechange', count);
      const close = p.close.bind(p); // closing it yourself tells nobody
      p.close = () => { close(); count(); };
      return p;
    },
  });
}

/** Games that run in their own page inside a frame (Football, Lifetime...) get the same treatment. */
function hookFrame() {
  const f = root?.querySelector('iframe') ?? null;
  if (f !== frame) { if (frameWin) dropClock(frameWin); frame = f; frameWin = null; }
  if (!f) return;
  try {
    const w = f.contentWindow as W | null;
    if (!w || !w.document || w.location.href === 'about:blank' || w === frameWin) return;
    if (frameWin) dropClock(frameWin);
    frameWin = w;
    hookClock(w); hookInput(w); hookSound(w); hookSharp(w); watchLinks(w);
    taps?.watch(w.document);
  } catch { /* another site's page: only the looks work there */ }
}

export function startMods() {
  markPower(MODS.filter((m) => m.power).map((m) => m.id));
  for (const x of Object.values(EXTRAS)) markPower((x.mods ?? []).filter((m) => m.power).map((m) => m.id));
  watchLinks(window);
  hookSound(window);
  hookSharp(window);
  startEffects();
  startKnow();
  startAdvanced();
  startCards();
  startInput();
  startPay();
  inputLive(false, () => escMenuOpen() || modsPanelOpen() || cardsOpen() || shopOpen());
  onMods(() => tab?.classList.toggle('adv', settings().advanced));
}

let poll = 0;
/** The 🧩 tab shows in the game's lobby and hides while you play (Esc still opens it). Some games have no lobby at all:
 *  there it stays, or a phone could never open it. */
let hadLobby = false, away = 0;
let dropSound: () => void = () => {};
let taps: TapSounds | null = null;
function showTab() {
  if (!tab || !root) return;
  let here = inLobby(root, window);
  if (!here && frameWin) try { here = inLobby(frameWin.document, frameWin); } catch { /* another site's page */ }
  setMenu(here);
  if (here) { hadLobby = true; away = 0; } else away++;
  // two looks in a row, so it doesn't blink while a menu changes pages
  tab.classList.toggle('away', hadLobby && away > 1);
  // no lobby in this game: after a few seconds it gets slim, so it covers less of the game
  tab.classList.toggle('slim', !hadLobby && away > 15);
}
export function gameOpened(entry: GameEntry, el: HTMLElement, restart: () => void) {
  if (entry.id === 'my-character' || entry.id === 'party') return; // pages, not games
  root = el;
  setRestart(restart);
  payOpen(entry.id);
  packFor();
  effectsFor(el, () => { try { return frame?.contentDocument ?? null; } catch { return null; } });
  loadFor(entry.id);
  pickSharp();
  advancedFor(entry.id);
  knowFor(entry.id, () => { if (!escMenuOpen() && !modsPanelOpen() && !cardsOpen() && !shopOpen()) openEscMenu(entry, frameWin ?? window); });
  inputLive(true);
  taps = tapSounds(entry.id);
  hookFrame();
  hadLobby = false; away = 0;
  poll = window.setInterval(() => { hookFrame(); showTab(); }, 400);
  tab = document.createElement('button');
  // on a phone there is no Esc key, so this is the only way in: bigger, and it says what it is
  tab.className = `mods-tab${isTouch() ? ' touch' : ''}${settings().advanced ? ' adv' : ''}`;
  tab.innerHTML = isTouch() ? '🧩<small>Mods</small>' : '🧩';
  tab.title = 'Mods, settings and Advanced mode';
  tab.setAttribute('aria-label', tab.title);
  onTap(tab, () => { tab?.blur(); openModsPanel(entry); });
  document.body.appendChild(tab);
  dropSound = soundButton(entry.id);
}
export function gameClosed() {
  if (!root) return;
  payClose();
  boostsClosed();
  packGone();
  clearInterval(poll);
  tab?.remove(); tab = null;
  dropSound();
  taps?.stop(); taps = null;
  closeModsPanel();
  closeCards();
  resetPerks();
  inputLive(false);
  endAdvanced();
  endKnow();
  endEffects();
  clearAim();
  if (frameWin) dropClock(frameWin);
  frame = null; frameWin = null; root = null;
  setMenu(false);
  loadFor('');
}

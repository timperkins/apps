import './hub/compat';
import './launcher/launcher.css';
import './hub/hub.css';
import { CABIN_SVG } from './launcher/cabin';
import { GAMES } from './games/registry';
import type { GameEntry } from './games/types';
import * as account from './hub/account';
import { pickWeather, startWeather } from './hub/weather';
import { profilePage, showCredits, topBar, welcome } from './hub/ui';
import { getOcoins, OCOIN_NAME, OCOIN_SVG } from './hub/ocoins';

const app = document.querySelector<HTMLDivElement>('#app')!;
let stopGame: (() => void) | null = null;
let stopWeather: (() => void) | null = null;
/** Re-draws the current hub screen when the profile changes (null while a game is running). */
let refresh: (() => void) | null = null;

/** The cabin backdrop with a board on top, and maybe rain or snow. */
/** Owen's page 4: the background while choosing can be the cabin or plain gray. Kept per device. */
const BG_KEY = 'hub.bg';
const grayBg = () => localStorage.getItem(BG_KEY) === 'gray';
const bgButton = () =>
  `<button class="hub-btn ghost small hub-bg corner" data-a="bg" title="Change the background">🎨 ${grayBg() ? 'Gray' : 'Cabin'}</button>`;
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a="bg"]');
  if (!b) return;
  localStorage.setItem(BG_KEY, grayBg() ? 'cabin' : 'gray');
  const root = app.querySelector<HTMLElement>('.launcher');
  root?.classList.toggle('gray', grayBg());
  document.querySelectorAll('.hub-bg').forEach((x) => (x.textContent = `🎨 ${grayBg() ? 'Gray' : 'Cabin'}`));
});

function cabinScreen(): HTMLElement {
  app.innerHTML = `<div class="launcher${grayBg() ? ' gray' : ''}">${CABIN_SVG}<main class="board"></main>${bgButton()}</div>`;
  const root = app.querySelector<HTMLElement>('.launcher')!;
  stopWeather = startWeather(root, pickWeather());
  return app.querySelector<HTMLElement>('.board')!;
}

/** Owen's note to Remy, shown on the hub until 9 PM PT on Nov 30, 2026, then hidden automatically. */
const NOTE_UNTIL = Date.parse('2026-12-01T05:00:00Z');
const owenNote = () =>
  Date.now() < NOTE_UNTIL
    ? `<p style="margin:10px 0 14px;padding:10px 14px;border-radius:12px;background:#ffe3a0;color:#3a2416;font-size:18px;font-weight:600;line-height:1.35">💬 hi remy I got it on and yeah try it and the other games from Owen 11/30 4:00 time have a good time</p>`
    : '';

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Tim's page: a visible O-coins counter before choosing a game. O-coins are earned in Booty Man. */
const ocoinsPill = () => `<a class="hub-ocoins" href="#booty-man" title="${OCOIN_NAME} are earned in Booty Man. Spend them on special buffs there.">
  ${OCOIN_SVG}<b>${getOcoins()}</b> ${OCOIN_NAME}<span>Get more in Booty Man ›</span></a>`;

const card = (g: GameEntry) => `<a class="card" href="#${g.id}" data-q="${(g.title + ' ' + g.tagline).toLowerCase().replace(/"/g, '')}">
  <div class="card-art">${g.art}</div>
  <div class="card-text"><h2>${g.title}</h2><p>${g.tagline}</p></div>
  <span class="play">Play</span>
</a>`;

function launcher() {
  document.title = 'Games by Owen';
  const board = cabinScreen();
  // No set order: the games come out shuffled every time, three to a row.
  board.innerHTML = `
    <div class="hub-top">${ocoinsPill()}<span class="hub-top-me">${topBar()}</span></div>
    <h1>Games by Owen</h1>
    ${owenNote()}
    <div class="hub-tools">
      <input class="hub-search" type="search" placeholder="🔍 Search games" aria-label="Search games" autocomplete="off">
      <button class="hub-btn ghost small" data-a="credits">Credits</button>
    </div>
    <div class="cards">${shuffle(GAMES).map(card).join('')}</div>
    <p class="hub-none" hidden>No games match that.</p>`;
  const search = board.querySelector<HTMLInputElement>('.hub-search')!;
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    board.querySelectorAll<HTMLElement>('.card').forEach((c) => {
      const hit = !q || c.dataset.q!.includes(q);
      c.hidden = !hit;
      if (hit) shown++;
    });
    board.querySelector<HTMLElement>('.hub-none')!.hidden = shown > 0;
  });
  board.querySelector('[data-a="credits"]')!.addEventListener('click', showCredits);
  refresh = () => {
    board.querySelector('.hub-top')!.innerHTML = ocoinsPill() + `<span class="hub-top-me">${topBar()}</span>`;
  };
}

function firstPage() {
  document.title = 'Games by Owen';
  const board = cabinScreen();
  welcome(board);
  board.querySelector('h1')?.insertAdjacentHTML('afterend', owenNote());
}

function profile() {
  document.title = 'My profile';
  const board = cabinScreen();
  board.classList.add('hub-profile');
  refresh = profilePage(board);
}

let lastMode = account.getMode();

/** A friendly card when a game won't open, instead of a stuck "Loading…" or a blank page. */
function gameProblem(title: string, err: unknown) {
  console.error(err);
  const msg = String((err as Error)?.message ?? err).replace(/[<>&"]/g, '');
  app.innerHTML = `<div class="loading"><div style="text-align:center;max-width:460px;padding:20px;line-height:1.45">
    😕 ${title} hit a glitch and couldn’t start.<br><small style="opacity:.8">Check the internet, then try again.</small>
    <br><small style="display:block;margin-top:8px;font:500 12px ui-monospace,monospace;opacity:.6">${msg}</small><br>
    <button class="hub-btn" data-a="retry">Try again</button> <button class="hub-btn ghost" data-a="home">Back to games</button></div></div>`;
  app.querySelector<HTMLElement>('[data-a="retry"]')!.onclick = () => location.reload();
  app.querySelector<HTMLElement>('[data-a="home"]')!.onclick = () => { location.hash = ''; };
}

/** After a new version goes live, an open page asks for old file names that are gone. Reload once to get the new ones. */
const isStaleChunk = (err: unknown) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch/i.test(String((err as Error)?.message ?? err));
const RELOAD_KEY = 'hub.chunkReload';

async function route() {
  try { stopGame?.(); } catch (err) { console.error(err); }
  stopGame = null;
  stopWeather?.();
  stopWeather = null;
  refresh = null;
  document.querySelectorAll('.hub-dim').forEach((d) => d.remove());

  if (account.getMode() === 'loading') {
    app.innerHTML = `<div class="loading">Loading…</div>`;
    await account.ready;
  }
  lastMode = account.getMode();
  const id = location.hash.slice(1);
  if (lastMode === 'out') return firstPage();
  if (id === 'me') return profile();
  const entry = GAMES.find((g) => g.id === id);
  if (!entry) return launcher();
  document.title = entry.title;
  app.innerHTML = `<div class="loading">Loading ${entry.title}…</div>`;
  let mod: Awaited<ReturnType<GameEntry['load']>>;
  try {
    mod = await entry.load();
    sessionStorage.removeItem(RELOAD_KEY);
  } catch (err) {
    if (isStaleChunk(err) && !sessionStorage.getItem(RELOAD_KEY)) {
      sessionStorage.setItem(RELOAD_KEY, '1');
      location.reload();
      return;
    }
    if (location.hash.slice(1) === id) gameProblem(entry.title, err);
    return;
  }
  if (location.hash.slice(1) !== id) return;
  app.innerHTML = '';
  const holder = document.createElement('div');
  holder.className = 'game-root';
  app.appendChild(holder);
  try {
    stopGame = mod.default.mount(holder, {
      onExit: () => {
        stopGame = null;
        location.hash = '';
      },
    });
  } catch (err) {
    gameProblem(entry.title, err);
  }
}

account.onChange(() => {
  const m = account.getMode();
  if (m === 'loading') return;
  // Logging in, out or picking guest moves between the first page and the games.
  if (m !== lastMode && (m === 'out' || lastMode === 'out')) {
    lastMode = m;
    if (stopGame) return; // never yank someone out of a game
    void route();
    return;
  }
  lastMode = m;
  refresh?.();
});

account.start();
window.addEventListener('hashchange', route);
void route();

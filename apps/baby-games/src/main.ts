import './style.css';
import { isMuted, playMusic, setMuted, unlockAudio, type Track } from './audio';
import { createBubbles } from './games/bubbles';
import { createShapes } from './games/shapes';
import { runGame, type Game } from './stage';

interface Entry {
  id: Track;
  title: string;
  art: string;
  create: () => Game;
}

// To add a game: make it in src/games/, add its music track in audio.ts, and list it here.
const GAMES: Entry[] = [
  {
    id: 'bubbles',
    title: 'Bubble Pop',
    create: createBubbles,
    art: `<svg viewBox="0 0 200 130" aria-hidden="true">
      <g fill="#fff" fill-opacity=".16" stroke="#fff" stroke-opacity=".85" stroke-width="3">
        <circle cx="66" cy="72" r="38"/><circle cx="135" cy="44" r="25"/><circle cx="150" cy="99" r="15"/>
      </g>
      <g fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round">
        <path d="M43 61a26 26 0 0 1 14-14"/><path d="M121 37a16 16 0 0 1 8-8"/>
      </g></svg>`,
  },
  {
    id: 'shapes',
    title: 'Sliding Shapes',
    create: createShapes,
    art: `<svg viewBox="0 0 200 130" aria-hidden="true">
      <circle cx="52" cy="78" r="33" fill="#e4572e"/>
      <rect x="88" y="20" width="54" height="54" rx="9" fill="#2a7f9e" transform="rotate(9 115 47)"/>
      <path d="M150 71l31 47a5 5 0 0 1-4 8h-62a5 5 0 0 1-4-8l31-47a5 5 0 0 1 8 0z" fill="#f2b134"/></svg>`,
  },
];

const HOLD_MS = 900;
const app = document.querySelector<HTMLDivElement>('#app')!;
let leave: (() => void) | null = null;

function show(): void {
  leave?.();
  leave = null;
  app.replaceChildren();
  const entry = GAMES.find((game) => `#${game.id}` === location.hash);
  document.body.dataset.screen = entry?.id ?? 'menu';
  playMusic(entry?.id ?? null);
  if (entry) showGame(entry);
  else showMenu();
}

function showMenu(): void {
  const menu = document.createElement('main');
  menu.className = 'menu';
  menu.innerHTML = `
    <h1>Baby Games</h1>
    <nav>${GAMES.map(
      ({ id, title, art }) => `<a class="card card-${id}" href="#${id}">${art}<span>${title}</span></a>`,
    ).join('')}</nav>
    <button class="sound" type="button"></button>`;
  const sound = menu.querySelector<HTMLButtonElement>('.sound')!;
  const label = () => (sound.textContent = isMuted() ? 'Sound is off' : 'Sound is on');
  label();
  sound.addEventListener('click', () => {
    setMuted(!isMuted());
    label();
  });
  menu.querySelectorAll('.card').forEach((card) => card.addEventListener('click', goFullscreen));
  app.append(menu);
}

function showGame(entry: Entry): void {
  const stop = runGame(app, entry.create());
  const button = document.createElement('button');
  button.className = 'home';
  button.type = 'button';
  button.setAttribute('aria-label', 'Hold to go back to the menu');
  button.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">
      <circle class="home-ring" cx="24" cy="24" r="21" pathLength="1"/>
      <path d="M14 24l10-9 10 9v10h-7v-6h-6v6h-7z"/></svg><span>Hold to leave</span>`;

  // Leaving takes a long press, so a baby's taps don't end the game.
  let hold = 0;
  let hint = 0;
  const cancel = () => {
    clearTimeout(hold);
    button.classList.remove('holding');
  };
  button.addEventListener('pointerdown', () => {
    cancel();
    button.classList.add('holding', 'hinting');
    clearTimeout(hint);
    hint = window.setTimeout(() => button.classList.remove('hinting'), 1800);
    hold = window.setTimeout(goHome, HOLD_MS);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, cancel);
  // Keyboards and screen readers click without a pointer.
  button.addEventListener('click', (event) => {
    if (event.detail === 0) goHome();
  });
  app.append(button);
  void keepAwake();

  leave = () => {
    clearTimeout(hold);
    clearTimeout(hint);
    stop();
    void wakeLock?.release().catch(() => {});
    wakeLock = null;
  };
}

function goHome(): void {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  location.hash = '';
}

function goFullscreen(): void {
  // iPhones don't support this; there the home-screen app is already full screen.
  void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}

let wakeLock: WakeLockSentinel | null = null;

async function keepAwake(): Promise<void> {
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if (!lock) return;
    if (leave) wakeLock = lock;
    else await lock.release();
  } catch {
    // Not supported or refused, for example on low battery.
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && leave) void keepAwake();
});

// Sound needs a user gesture, and on iOS only the end of a touch counts.
for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) {
  window.addEventListener(type, unlockAudio, { capture: true });
}
// Stop long-press menus, pinch zoom and double-tap zoom from interrupting play.
for (const type of ['contextmenu', 'gesturestart', 'dblclick']) {
  document.addEventListener(type, (event) => event.preventDefault());
}
document.addEventListener(
  'touchmove',
  (event) => {
    if (leave && event.cancelable) event.preventDefault();
  },
  { passive: false },
);

window.addEventListener('hashchange', show);
show();

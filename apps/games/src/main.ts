import './hub/compat';
import { characterSvg, getCharacter } from './hub/character';
import './launcher/launcher.css';
import './hub/hub.css';
import { CABIN_SVG } from './launcher/cabin';
import { GAMES } from './games/registry';
import { MORE_LABEL, ROWS, SHOW_KINDS } from './launcher/rows';
import { sceneFor } from './launcher/scenes';
import { isLiked, markPlayed, takeOut, toggleLike, topRows } from './launcher/mylists';
import type { GameEntry } from './games/types';
import * as account from './hub/account';
import { pickWeather, startWeather } from './hub/weather';
import { profilePage, showCredits, topBar, welcome } from './hub/ui';
import { addOcoins, getOcoins, OCOIN_NAME, OCOIN_SVG, onOcoins } from './hub/ocoins';
import { openShop } from './hub/shop';
import { boostToast, dailyPresent } from './hub/boosts';
import { readyPack } from './hub/packs';
import * as gamestats from './hub/gamestats';
import { setRulesGame, startRules } from './hub/rules';
import { datesHtml, showUpdates } from './launcher/updates';
import { hasTicket, inParty, partyRoute } from './party/link';
import { showSettings } from './hub/settings';
import { hostAsked, joinThisTime, markForceHost, setOpenGame } from './hub/joinmode';
import { applyNameToGames, hubName, NAME_MAX, setHubName } from './hub/name';
import { countOnline, SECRET_CODE, setPresence, startPresence, type Online } from './hub/presence';
import { composeTo, joinPlayer, startMessages } from './hub/messages';
import { askForChange, COMMENTS_CODE, openComments, showAllComments } from './hub/comments';
import { musicFor, setMusic, startMusic } from './hub/music';
import { gameClosed, gameOpened, startMods } from './hub/mods';
import { openHall } from './hub/halls/hall';
import { NO_LOBBY, OWN_LOBBY, type Choice } from './hub/halls/choices';
import { pressSteps } from './hub/halls/enter';
import { payWaits } from './hub/ocoinpay';
import { setLobbyWay } from './hub/escmenu';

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

/** Tim's page: a visible O-coins counter before choosing a game. A later page says O-coins should not come from Booty Man. */
const ocoinsPill = () => `<button class="hub-ocoins" data-a="ocoins" title="${OCOIN_NAME} shop: texture packs and boosts">${OCOIN_SVG}<b>${getOcoins()}</b> <span>O-coin shop</span></button>`;

/** The heart on every card; in the two top rows there's also a ✕ to take the game out. */
const heartHtml = (id: string) => {
  const on = isLiked(id);
  const label = on ? 'Stop liking this game' : 'Like: put this game in the top row';
  return `<span class="card-btn card-like${on ? ' on' : ''}" data-like role="button" tabindex="0" aria-pressed="${on}" aria-label="${label}" title="${label}">${on ? '❤️' : '🤍'}</span>`;
};
const OUT_HTML = '<span class="card-btn" data-out role="button" tabindex="0" aria-label="Take out of the top rows" title="Take out of the top rows">✕</span>';

/** The big drawn scene that tells the game's story, or the small picture for a game that doesn't have one yet. */
const artHtml = (g: GameEntry) => {
  const scene = sceneFor(g.id);
  return scene ? `<img class="card-scene" src="${scene}" alt="" width="960" height="640" loading="lazy" decoding="async">` : g.art;
};

const card = (g: GameEntry, inTopRow = false) => `<a class="card" href="#${g.id}" data-id="${g.id}" data-q="${(g.title + ' ' + g.tagline + ' ' + (g.subGames ?? []).join(' ')).toLowerCase().replace(/"/g, '')}">
  <div class="card-art">${artHtml(g)}</div>
  <div class="card-text"><h2>${g.title}</h2><p>${g.tagline}</p></div>
  <div class="card-dates">${datesHtml(g.id)}<button class="card-more" data-comments type="button" aria-label="Comments about this game">💬 Comments</button></div>
  <div class="card-nums">${numsHtml(g.id)}</div>
  <div class="card-stars">${starsHtml(g.id)}</div>
  <div class="card-btns"><span class="card-heart">${heartHtml(g.id)}</span>${inTopRow ? OUT_HTML : ''}</div>
  <span class="play">Play</span>
</a>`;

/** One of the two top rows. It scrolls sideways, two big cards at a time, so a long list doesn't push the other games down. */
const stripHtml = (label: string, cards: string, row: string) => `<section class="hub-cat" data-row="${row}">
    <h3>${label}</h3>
    <div class="hub-cat-wrap">
      <button class="hub-cat-arrow left" data-scroll="-1" aria-label="Scroll left" hidden>‹</button>
      <div class="cards hub-cat-cards">${cards}</div>
      <button class="hub-cat-arrow right" data-scroll="1" aria-label="Scroll right">›</button>
    </div>
  </section>`;

/** Tim: "rows of 2 games, going down". A labeled group of games, with all its cards two by two down the page. */
const gridHtml = (label: string, cards: string) => `<section class="hub-cat">
    <h3>${label}</h3>
    <div class="cards">${cards}</div>
  </section>`;

/** Tim: games you like in the top row, games you've played in the second. They stay in their own rows below too. */
function topRowsHtml() {
  const { liked, played } = topRows(GAMES.map((g) => g.id));
  const cards = (ids: string[]) => ids.map((id) => card(GAMES.find((g) => g.id === id)!, true)).join('');
  return (liked.length ? stripHtml('❤️ Games you like', cards(liked), 'liked') : '<p class="hub-like-tip">Tap 🤍 on a game to put it in a row up here.</p>')
    + (played.length ? stripHtml('🕹️ Played before', cards(played), 'played') : '');
}

/** Every game in one shuffled list, or (with SHOW_KINDS, Owen's pages) grouped by kind and shuffled inside each group. */
function rowsHtml() {
  if (!SHOW_KINDS) return gridHtml('🎮 All games', shuffle(GAMES).map((g) => card(g)).join(''));
  const byId = new Map(GAMES.map((g) => [g.id, g]));
  const listed = new Set(ROWS.flatMap((r) => r.ids));
  const rows = ROWS.map((r) => ({ label: r.label, games: r.ids.map((id) => byId.get(id)).filter((g): g is GameEntry => !!g) }));
  rows.push({ label: MORE_LABEL, games: GAMES.filter((g) => !listed.has(g.id)) });
  return rows.filter((r) => r.games.length)
    .map((r) => gridHtml(r.label, shuffle(r.games).map((g) => card(g)).join(''))).join('');
}

/** Shows a top row's arrows only when there's more to see that way. */
function wireRows(board: HTMLElement) {
  const update = (strip: HTMLElement) => {
    const wrap = strip.parentElement!;
    const max = strip.scrollWidth - strip.clientWidth;
    wrap.querySelector<HTMLElement>('.left')!.hidden = strip.scrollLeft <= 4;
    wrap.querySelector<HTMLElement>('.right')!.hidden = strip.scrollLeft >= max - 4;
  };
  // The top rows are redrawn when a game is liked or taken out, so look the rows up each time.
  const strips = () => [...board.querySelectorAll<HTMLElement>('.hub-cat-cards')];
  const ro = new ResizeObserver(() => strips().forEach(update));
  const wire = () => {
    ro.disconnect();
    strips().forEach((s) => { update(s); ro.observe(s); });
  };
  wire();
  // Scroll events don't bubble, but they can be caught on the way down.
  board.addEventListener('scroll', (e) => {
    const s = e.target as HTMLElement;
    if (s.classList?.contains('hub-cat-cards')) update(s);
  }, { capture: true, passive: true });
  board.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-scroll]');
    if (!b) return;
    const strip = b.parentElement!.querySelector<HTMLElement>('.hub-cat-cards')!;
    strip.scrollBy({ left: Number(b.dataset.scroll) * strip.clientWidth * 0.85, behavior: 'smooth' });
  });
  return wire;
}

// ---------- Tim's page: game count, plays, ratings and search suggestions ----------

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Every game on the hub, counting the mini games inside 2p Games that aren't also listed on their own. */
function gameCount() {
  const titles = new Set(GAMES.map((g) => norm(g.title)));
  const inside = GAMES.flatMap((g) => g.subGames ?? []).filter((t) => !titles.has(norm(t)));
  return GAMES.length + inside.length;
}

/** "100+" once there are more than 100 games, then "125+", "150+" and so on. Up to 100 it's the exact number. */
function gameCountLabel() {
  const n = gameCount();
  return n > 100 ? `${Math.floor((n - 1) / 25) * 25}+` : `${n}`;
}

const fmt = (n: number) => n.toLocaleString('en-US');
let statsLoaded = false;

function numsHtml(id: string) {
  const n = gamestats.cached(id);
  if (!statsLoaded) return `<span title="Times played">▶ …</span>`;
  return `<span title="Times played by everyone">▶ <b>${fmt(n?.total ?? 0)}</b> played</span><span title="Times played today">📅 <b>${fmt(n?.today ?? 0)}</b> today</span>`;
}

function starsHtml(id: string) {
  const n = gamestats.cached(id);
  const { stars: mine, left } = gamestats.ratedToday(id);
  const avg = n && n.ratingCount ? n.ratingSum / n.ratingCount : 0;
  const lit = mine || Math.round(avg);
  const stars = [1, 2, 3, 4, 5].map((i) =>
    `<span class="star${i <= lit ? ' on' : ''}" ${left ? `data-star="${i}" role="button" tabindex="0" aria-label="Rate ${i} star${i > 1 ? 's' : ''}"` : ''}>★</span>`).join('');
  const label = !statsLoaded ? '' : mine ? `You gave ${mine}★ today${left ? ' (tap to change)' : ''}` : n?.ratingCount ? `${avg.toFixed(1)} (${fmt(n.ratingCount)})` : 'Rate it!';
  const tip = !left ? 'This device can rate again tomorrow' : mine ? 'Tap a star to change your rating (one more time today)' : 'Tap a star to rate (twice a day on each device)';
  return `<span class="stars${left ? '' : ' done'}" title="${tip}">${stars}</span><small>${label}</small>`;
}

function redrawStats(board: HTMLElement) {
  board.querySelectorAll<HTMLElement>('.card').forEach((c) => {
    const id = c.dataset.id!;
    c.querySelector('.card-nums')!.innerHTML = numsHtml(id);
    c.querySelector('.card-stars')!.innerHTML = starsHtml(id);
  });
}

interface Suggestion { id: string; title: string; note?: string }
function suggestions(q: string): Suggestion[] {
  const k = norm(q);
  if (!k) return [];
  const all: Suggestion[] = GAMES.flatMap((g) => [
    { id: g.id, title: g.title },
    ...(g.subGames ?? []).filter((t) => !GAMES.some((x) => norm(x.title) === norm(t))).map((t) => ({ id: g.id, title: t, note: `in ${g.title}` })),
  ]);
  const score = (s: Suggestion) => {
    const t = norm(s.title);
    if (t.startsWith(k)) return 0;
    if (s.title.toLowerCase().split(/[^a-z0-9]+/).some((w) => w.startsWith(k))) return 1;
    if (t.includes(k)) return 2;
    return 9;
  };
  return all.map((s) => [score(s), s] as const).filter(([sc]) => sc < 9)
    .sort((a, b) => a[0] - b[0] || a[1].title.localeCompare(b[1].title)).slice(0, 6).map(([, s]) => s);
}

function wireSuggestions(board: HTMLElement, search: HTMLInputElement) {
  const box = board.querySelector<HTMLElement>('.hub-suggest')!;
  let list: Suggestion[] = [];
  let pick = -1;
  const draw = () => {
    box.hidden = list.length === 0;
    box.innerHTML = list.map((s, i) => `<a href="#${s.id}" class="${i === pick ? 'on' : ''}" role="option">${s.title.replace(/[<>&]/g, '')}${s.note ? ` <small>${s.note}</small>` : ''}</a>`).join('');
  };
  search.addEventListener('input', () => { list = suggestions(search.value); pick = -1; draw(); });
  search.addEventListener('focus', () => { list = suggestions(search.value); draw(); });
  search.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 150));
  search.addEventListener('keydown', (e) => {
    if (box.hidden || !list.length) return;
    if (e.key === 'ArrowDown') { pick = (pick + 1) % list.length; draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { pick = (pick - 1 + list.length) % list.length; draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { location.hash = list[Math.max(0, pick)].id; e.preventDefault(); }
    else if (e.key === 'Escape') { box.hidden = true; }
  });
}

function launcher() {
  document.title = 'Games by Owen';
  const board = cabinScreen();
  // The games come out shuffled every time.
  board.innerHTML = `
    <div class="hub-top"><span class="hub-top-coins">${ocoinsPill()}</span>${nameBox()}<span class="hub-top-me">${topBar()}</span></div>
    <h1>Games by Owen</h1>
    ${owenNote()}
    <div class="hub-tools">
      <div class="hub-search-wrap">
        <input class="hub-search" type="search" placeholder="🔍 Search games" aria-label="Search games" autocomplete="off">
        <div class="hub-suggest" role="listbox" hidden></div>
      </div>
      <a class="hub-btn ghost small hub-mychar" href="#my-character" title="My Character: you in the games">${characterSvg(getCharacter(), { bg: false })}<span>My Character</span></a>
      <button class="hub-btn ghost small" data-a="settings">⚙️ Settings</button>
      <button class="hub-btn ghost small" data-a="credits">Credits</button>
    </div>
    <p class="hub-count">${gameCountLabel()} games</p>
    <div class="hub-online" hidden></div>
    <div class="hub-toprows">${topRowsHtml()}</div>
    <div class="hub-rows">${rowsHtml()}</div>
    <p class="hub-none" hidden>No games match that.</p>`;
  const search = board.querySelector<HTMLInputElement>('.hub-search')!;
  const rowsEl = board.querySelector<HTMLElement>('.hub-rows')!;
  const topRowsEl = board.querySelector<HTMLElement>('.hub-toprows')!;
  let code = '';
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    // Searching looks through the list below the top rows, which has every game, so nothing shows up twice.
    topRowsEl.hidden = !!q;
    // Tim's codes: 32123 shows how many devices are on the games right now, 424 shows every game's comments
    const secret = q === SECRET_CODE || q === COMMENTS_CODE ? q : '';
    if (secret !== code) {
      code = secret;
      stopOnline?.();
      const el = board.querySelector<HTMLElement>('.hub-online')!;
      stopOnline = secret === SECRET_CODE ? showOnline(el)
        : secret ? showAllComments(el, (id) => GAMES.find((g) => g.id === id)?.title ?? id) : null;
    }
    if (secret) {
      rowsEl.querySelectorAll<HTMLElement>('.card, .hub-cat').forEach((c) => { c.hidden = true; });
      board.querySelector<HTMLElement>('.hub-none')!.hidden = true;
      updateRows();
      return;
    }
    let shown = 0;
    rowsEl.querySelectorAll<HTMLElement>('.card').forEach((c) => {
      const hit = !q || c.dataset.q!.includes(q);
      c.hidden = !hit;
      if (hit) shown++;
    });
    rowsEl.querySelectorAll<HTMLElement>('.hub-cat').forEach((r) => {
      r.hidden = !r.querySelector('.card:not([hidden])');
    });
    board.querySelector<HTMLElement>('.hub-none')!.hidden = shown > 0;
    updateRows();
  });
  const updateRows = wireRows(board);
  wireSuggestions(board, search);
  wireNameBox(board);
  board.querySelector('.hub-top-coins')!.addEventListener('click', () => openShop());
  board.querySelector('[data-a="credits"]')!.addEventListener('click', showCredits);
  board.querySelector('[data-a="settings"]')!.addEventListener('click', showSettings);
  /** Redraws the two top rows and the hearts, keeping `anchor` where it is on the screen. */
  const redrawTop = (anchor?: HTMLElement) => {
    const before = anchor?.getBoundingClientRect().top ?? 0;
    const scrolled = new Map([...topRowsEl.querySelectorAll<HTMLElement>('[data-row]')].map((r) => [r.dataset.row, r.querySelector('.hub-cat-cards')!.scrollLeft]));
    topRowsEl.innerHTML = topRowsHtml();
    topRowsEl.querySelectorAll<HTMLElement>('[data-row]').forEach((r) => { r.querySelector('.hub-cat-cards')!.scrollLeft = scrolled.get(r.dataset.row) ?? 0; });
    rowsEl.querySelectorAll<HTMLElement>('.card').forEach((c) => { c.querySelector('.card-heart')!.innerHTML = heartHtml(c.dataset.id!); });
    updateRows();
    if (anchor?.isConnected) window.scrollBy(0, anchor.getBoundingClientRect().top - before);
  };
  /** The heart and ✕ sit inside the card's link, so stop them from opening the game. Returns whether one was pressed. */
  const onListButton = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-like], [data-out]');
    if (!b) return false;
    if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return true;
    e.preventDefault();
    const c = b.closest<HTMLElement>('.card')!;
    if (b.hasAttribute('data-out')) takeOut(c.dataset.id!);
    else toggleLike(c.dataset.id!);
    redrawTop(c);
    // The heart that was pressed got redrawn: keep the keyboard on the new one.
    if (e instanceof KeyboardEvent && c.isConnected) c.querySelector<HTMLElement>('[data-like]')?.focus({ preventScroll: true });
    return true;
  };
  // Tapping a star rates the game (the stars sit inside the card's link, so stop it from opening the game).
  const onStar = async (e: Event) => {
    const star = (e.target as HTMLElement).closest<HTMLElement>('[data-star]');
    if (!star) return;
    e.preventDefault();
    e.stopPropagation();
    if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
    const c = star.closest<HTMLElement>('.card')!;
    const err = await gamestats.rate(c.dataset.id!, Number(star.dataset.star));
    if (err) alertSoft(c, err);
    redrawStats(board);
  };
  board.addEventListener('click', (e) => {
    if (onListButton(e)) return;
    // Tim's Zombie Invasion message: Shift+click a game to host it right away instead of joining someone
    // (a plain Shift+click on a link would open a new window instead).
    const shiftCard = (e as MouseEvent).shiftKey ? (e.target as HTMLElement).closest<HTMLAnchorElement>('a.card') : null;
    if (shiftCard && !(e.target as HTMLElement).closest('[data-more],[data-comments],.card-stars')) {
      e.preventDefault();
      markForceHost(shiftCard.dataset.id!);
      location.hash = shiftCard.dataset.id!;
      return;
    }
    // The More button (Tim's page) sits inside the card's link too: show the game's updates instead of opening it.
    const more = (e.target as HTMLElement).closest<HTMLElement>('[data-more]');
    if (more) {
      e.preventDefault();
      e.stopPropagation();
      const g = GAMES.find((x) => x.id === more.dataset.more);
      if (g) showUpdates(g.id, g.title);
      return;
    }
    // Tim: comments about each game. This button is inside the card's link as well.
    const say = (e.target as HTMLElement).closest<HTMLElement>('[data-comments]');
    if (say) {
      e.preventDefault();
      e.stopPropagation();
      const g = GAMES.find((x) => x.id === say.closest<HTMLElement>('.card')!.dataset.id);
      if (g) openComments(g.id, g.title);
      return;
    }
    if ((e.target as HTMLElement).closest('.card-stars')) e.preventDefault();
    void onStar(e);
  });
  board.addEventListener('keydown', (e) => {
    if (onListButton(e)) return;
    if ((e.target as HTMLElement).closest('[data-star]')) void onStar(e);
  });
  void gamestats.loadAll()
    .then(() => { statsLoaded = true; })
    .catch((err) => console.warn('[hub] loading play counts failed', err))
    .finally(() => { if (board.isConnected) redrawStats(board); });
  refresh = () => {
    redrawTop(rowsEl);
    board.querySelector('.hub-top-coins')!.innerHTML = ocoinsPill();
    board.querySelector('.hub-top-me')!.innerHTML = topBar();
    const nameIn = board.querySelector<HTMLInputElement>('.hub-namebox input');
    if (nameIn) nameIn.placeholder = namePlaceholder();
  };
}

// ---------- Tim's page: a name box at the top for all games ----------

const namePlaceholder = () => (account.getMode() === 'in' && account.getProfile()?.username) || 'Type your name';
const escAttr = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const nameBox = () => `<label class="hub-namebox" title="Your name in every game">✏️ <span>Your name</span>
  <input maxlength="${NAME_MAX}" autocomplete="nickname" spellcheck="false" placeholder="${escAttr(namePlaceholder())}" value="${escAttr(hubName())}"></label>`;

function wireNameBox(board: HTMLElement) {
  const input = board.querySelector<HTMLInputElement>('.hub-namebox input')!;
  input.addEventListener('input', () => setHubName(input.value));
  input.addEventListener('change', () => { input.value = hubName(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
}

// ---------- Tim's page: code 32123 shows how many devices are on ----------

let stopOnline: (() => void) | null = null;

function onlineHtml(o: Online) {
  const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const games = [...o.games].sort((a, b) => b[1] - a[1])
    .map(([id, n]) => `<li><span>${escAttr(GAMES.find((g) => g.id === id)?.title ?? id)}</span><b>${n}</b></li>`).join('');
  return `<div class="hub-online-big"><b>${o.total.toLocaleString()}</b> ${o.total === 1 ? 'device is' : 'devices are'} on Games right now</div>
    <div class="hub-online-split"><span>🔑 ${plural(o.loggedIn, 'logged in', 'logged in')}</span><span>👤 ${plural(o.guests, 'guest', 'guests')}</span><span>🏕️ ${plural(o.picking, 'picking a game', 'picking a game')}</span></div>
    ${games ? `<ul class="hub-online-games">${games}</ul>` : ''}
    <h3 class="hub-online-h">💬 Players</h3>
    <ul class="hub-online-players">${o.devices.map((d) => {
      const myParty = o.devices.find((x) => x.me)?.party ?? '';
      const name = d.name || (d.loggedIn ? 'Player' : 'Guest');
      const where = d.game ? `in ${GAMES.find((g) => g.id === d.game)?.title ?? d.game}` : 'picking a game';
      const together = !!myParty && d.party === myParty;
      return d.me
        ? `<li><span class="hub-online-me">${escAttr(name)} (you)</span><small>${escAttr(where)}</small></li>`
        : `<li><span class="hub-online-who"><button type="button" data-msg="${escAttr(d.id)}" data-name="${escAttr(name)}" data-where="${escAttr(where)}">${d.loggedIn ? '🔑' : '👤'} ${escAttr(name)}</button>${together
          ? '<span class="hub-online-together">🤝 Together</span>'
          : `<button type="button" class="hub-online-join" data-join="${escAttr(d.id)}" data-name="${escAttr(name)}" data-party="${escAttr(d.party)}">🤝 Join</button>`}</span><small>${escAttr(where)}</small></li>`;
    }).join('')}</ul>
    <small>Counts every phone, tablet and computer with games.trom.dev open in the last 2 minutes, this one too. Updates every 10 seconds.</small>`;
}

/** Shows the count in el and keeps it fresh; returns a stop function. */
function showOnline(el: HTMLElement) {
  let stopped = false;
  el.hidden = false;
  el.innerHTML = '<div class="hub-online-big">Counting…</div>';
  // Tim's page: click a player to send them a message that pops up on their screen
  const onClick = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-msg]');
    if (b) composeTo(b.dataset.msg!, b.dataset.name!, b.dataset.where!);
    // Tim: "on 32123 you can join and if one person goes in a game it should pull the other people"
    const j = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-join]');
    if (j && !j.disabled) {
      j.disabled = true;
      j.textContent = '🤝 Joining…';
      joinPlayer({ id: j.dataset.join!, name: j.dataset.name!, party: j.dataset.party ?? '' })
        .then(() => { j.replaceWith(Object.assign(document.createElement('span'), { className: 'hub-online-together', textContent: '🤝 Together' })); })
        .catch((err) => { console.warn('[hub] joining failed', err); j.disabled = false; j.textContent = '😕 Try again'; });
    }
  };
  el.addEventListener('click', onClick);
  const load = () => countOnline()
    .then((o) => { if (!stopped) el.innerHTML = onlineHtml(o); })
    .catch((err) => { console.warn('[hub] counting devices failed', err); if (!stopped) el.innerHTML = '<div class="hub-online-big">Couldn’t count right now. Check the internet.</div>'; });
  void load();
  const t = setInterval(() => { if (el.isConnected) void load(); else stop(); }, 10_000);
  const stop = () => { stopped = true; clearInterval(t); el.removeEventListener('click', onClick); el.hidden = true; el.innerHTML = ''; if (stopOnline === stop) stopOnline = null; };
  return stop;
}

/** A little note on a card that fades away (no browser pop-ups). */
function alertSoft(cardEl: HTMLElement, text: string) {
  cardEl.querySelector('.card-note')?.remove();
  const n = document.createElement('div');
  n.className = 'card-note';
  n.textContent = text;
  cardEl.appendChild(n);
  setTimeout(() => n.remove(), 2600);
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

/** The game that's open, so leaving it can ask what you'd change. */
let playing: GameEntry | null = null;

/** Links with a join code (a friend's QR code) go straight into the game. Every game's own name for its code is here. */
const CODE_LINKS = ['with', 'battle', 'santa', 'royale', 'cook', 'ctf', 'ds', 'emberwake', 'crowns', 'library', 'etr', 'mythmash', 'pi', 'popcorn', 'st', 'smw', 'war', 'zomby', 'tide', 'zombies'];
/** Tim: "every game should have a waiting/choosing lobby". Not for games with their own, or when a friend is waiting for you inside. */
function wantsLobby(id: string) {
  if (OWN_LOBBY.has(id) || NO_LOBBY.has(id) || hasTicket(id) || inParty() || hostAsked(id)) return false;
  const q = new URLSearchParams(location.search);
  return !q.has('nolobby') && !CODE_LINKS.some((k) => q.has(k));
}

/** Goes up with every page change, so a lobby you already left can't open its game. */
let trip = 0;

async function route() {
  const here = ++trip;
  try { stopGame?.(); } catch (err) { console.error(err); }
  stopOnline?.();
  stopOnline = null;
  stopGame = null;
  const left = playing;
  playing = null;
  gameClosed();
  setRulesGame(null);
  setLobbyWay(null);
  joinThisTime(null);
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
  if (lastMode === 'out') { setMusic(null); return firstPage(); }
  const entry = GAMES.find((g) => g.id === id);
  // Party (Tim's page): tell it where we are before the game opens, so a game picked from a Party hosts by itself
  partyRoute(entry?.id ?? null);
  setOpenGame(entry?.id ?? '');
  setMusic(entry ? musicFor(entry.id) : 'picker');
  setPresence({ game: entry?.id ?? (id === 'me' ? 'me' : ''), loggedIn: lastMode === 'in' });
  if (id === 'me') return profile();
  if (!entry) {
    launcher();
    dailyPresent();
    if (left) askForChange(left.id, left.title);
    return;
  }
  document.title = entry.title;
  app.innerHTML = `<div class="loading">Loading ${entry.title}…</div>`;
  const lobby = wantsLobby(entry.id);
  // the game loads while you walk around in the lobby
  const loading = entry.load();
  loading.catch(() => { /* looked at below */ });
  const ready = async () => {
    try {
      const [mod] = await Promise.all([loading, readyPack()]);
      sessionStorage.removeItem(RELOAD_KEY);
      return mod;
    } catch (err) {
      if (here !== trip) return null;
      if (isStaleChunk(err) && !sessionStorage.getItem(RELOAD_KEY)) {
        sessionStorage.setItem(RELOAD_KEY, '1');
        location.reload();
      } else gameProblem(entry.title, err);
      return null;
    }
  };
  const first = lobby ? (await readyPack().catch(() => {}), null) : await ready();
  if (here !== trip || (!lobby && !first)) return;
  app.innerHTML = '';
  applyNameToGames();
  const holder = document.createElement('div');
  holder.className = 'game-root';
  app.appendChild(holder);
  const again = () => {
    try { window.dispatchEvent(new Event('pagehide')); } catch { /* a game's save handler failed */ }
    void route();
  };
  // Before the game starts, so it can already ask which mods are on.
  gameOpened(entry, holder, again);
  const quit = () => { stopGame = null; location.hash = ''; };
  let hall: ReturnType<typeof openHall> | null = null, choice: Choice | null = null, mod = first;
  if (lobby) {
    setRulesGame(entry);
    payWaits(true);
    hall = openHall(holder, entry, quit);
    stopGame = hall.close;
    choice = await hall.picked;
    if (!choice || here !== trip) return;
    mod = await ready();
    if (!mod || here !== trip) return;
    payWaits(false);
    joinThisTime(choice.join ?? null);
  }
  try {
    const stop = mod!.default.mount(holder, { onExit: quit });
    stopGame = () => { hall?.close(); stop(); };
    setRulesGame(entry);
    if (lobby) setLobbyWay(() => void route());
    markPlayed(entry.id);
    if (entry.id !== 'my-character' && entry.id !== 'party') playing = entry; // pages, not games
    void gamestats.recordPlay(entry.id);
  } catch (err) {
    gameProblem(entry.title, err);
    return;
  }
  if (hall && choice) {
    if (!(await pressSteps(holder, choice.steps ?? [], () => here !== trip))) console.warn('[lobby] a button was missing', entry.id, choice.label);
    if (here === trip) hall.done();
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
  setPresence({ loggedIn: m === 'in' });
  refresh?.();
});

onOcoins(() => { const e = document.querySelector('.hub-top-coins'); if (e) e.innerHTML = ocoinsPill(); });
// Tim: "click O and P to get 30 O-coins while choosing a game". Together or one right after the other, not while typing.
const pressed: Record<string, number> = {};
window.addEventListener('keydown', (e) => {
  if ((e.code !== 'KeyO' && e.code !== 'KeyP') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!document.querySelector('.hub-top-coins') || (e.target as HTMLElement).closest?.('input, textarea, select')) return;
  pressed[e.code] = e.timeStamp;
  if (!(e.timeStamp - pressed[e.code === 'KeyO' ? 'KeyP' : 'KeyO'] < 1500)) return;
  delete pressed.KeyO; delete pressed.KeyP; // the next 30 needs both again
  addOcoins(30);
  boostToast(`${OCOIN_SVG}<b>+30</b> ${OCOIN_NAME}`);
});
startRules();
startMods();
startMusic();
account.start();
startPresence();
startMessages();
// A Party stays together across reloads: pick it back up (the networking only loads when there is one).
try {
  if (localStorage.getItem('party.session')) void import('./party/core').then((p) => p.resume());
} catch { /* private mode */ }
window.addEventListener('hashchange', route);
void route();

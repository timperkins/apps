// Paying O-coins. Tim's page: "In all games once you play and finish you get O-coins. You get more for winning,
// harder bots and longer play."
//
// Every game is paid without knowing about it: when a round ends (roundOver() in ocoins.ts, a stat in ENDS below, or
// gameFinished() / recordResult(), which some games already call), and when you leave, for time not paid yet. So a game
// that never ends, like a farm, pays as well. Only time you're really playing counts: not menus, not a hidden tab, and
// not a game left alone for a minute.
import { isPaused, realNow } from './mods/clock';
import { onKey, onMove, onPress } from './mods/input';
import { onGameEvent } from './mods/state';
import { boostToast, takeDouble, withUpgrades } from './boosts';
import { addOcoins, OCOIN_NAME, OCOIN_SVG, payFor, type Over } from './ocoins';
import type { GameResult } from '../stats';

/** Games whose profile stats already say when a round ends: [stats at the end, stats for a win]. */
const ENDS: Record<string, [end: RegExp, win?: RegExp]> = {
  'build-royale': [/^Rounds played$/, /^Wins$/],
  battle: [/^Rounds played$/, /^Wins$/],
  'hide-and-seek': [/^Rounds played$/, /^Rounds won$/],
  'stick-man-wars': [/^Matches played$/, /^Matches won$/],
  ctf: [/^Games played$/, /^Games won$/],
  'deep-sneak': [/^Games played$/, /^Wins as/],
  'ship-wars': [/^Rounds played$/, /^Rounds won$/],
  'zombie-invasion': [/^Games played$/],
  'escape-the-room': [/^(Levels escaped|Times caught)$/, /^Levels escaped$/],
  popcorn: [/^(Stages cleared|Times popped)$/, /^Stages cleared$/],
  'hamster-hurl': [/^Throws$/, /^Moon trips$/],
  puttpocalypse: [/^Rounds played$/],
  'fold-and-float': [/^Trips$/],
  'kage-rush': [/^Runs$/],
  'waddle-road': [/^Waddles$/],
  'gem-grotto': [/^Levels (won|lost)$/, /^Levels won$/],
  mythmash: [/^(Lessons played|Tourney races)$/, /^(Lessons won|Tourney wins)$/],
  shadowpaw: [/^Heists done$/, /^Heists done$/],
  'eight-crowns': [/^(Wars won|Healed Cael|Defeated the Hollow King)$/, /./],
  'snowball-town': [/^Towns rolled up$/, /^Snowman fights won$/],
};

let game = '', secs = 0, wins = 0, touched = 0;
let waiting = false;
/** Standing in the lobby before a game isn't playing yet, so it pays nothing. */
export function payWaits(v: boolean) { waiting = v; }
let over: (Over & { timer: number }) | null = null;

/** O&D is another site's page, so its clicks can't be seen: it counts while it has the keyboard. */
function inOtherSite() {
  const f = document.activeElement;
  if (!(f instanceof HTMLIFrameElement)) return false;
  try { return !f.contentDocument; } catch { return true; }
}

function pay(ended: Over | null, quiet = false) {
  const n0 = payFor({ secs, wins, over: ended });
  if (!n0) return;
  const twice = takeDouble(n0 >= 5);
  const up = withUpgrades(n0 * (twice ? 2 : 1), !!ended, ended?.won), n = up.n, mins = Math.floor(secs / 60);
  secs = 0; wins = 0;
  addOcoins(n);
  if (quiet) return;
  const why = [ended?.won ? 'You won!' : '', ended?.level ? ['', 'Medium bots', 'Hard bots', 'Super hard bots'][ended.level] : '', mins ? `${mins} min` : '', twice ? '2× boost' : '', ...up.why].filter(Boolean).join(' · ');
  boostToast(`${OCOIN_SVG}<b>+${n}</b> ${OCOIN_NAME}${why ? `<small>${why}</small>` : ''}`);
}

/** Games often say the same end two ways (a round played, then a win), so wait a moment and pay once. */
function ending(o: Over) {
  if (!game) return;
  if (over) {
    if (o.won !== undefined) over.won = over.won || o.won;
    over.level = Math.max(over.level ?? 0, o.level ?? 0);
    return;
  }
  over = { ...o, timer: window.setTimeout(settle, 1000) };
}
function settle() {
  if (!over) return;
  const o = over;
  clearTimeout(o.timer);
  over = null;
  pay(o);
}

export function startPay() {
  const now = () => { touched = realNow(); };
  onPress(now); onMove(now); onKey(now);
  setInterval(() => {
    if (!game || waiting || document.hidden || isPaused()) return;
    if (realNow() - touched < 60_000 || inOtherSite()) secs++;
  }, 1000);
  onGameEvent((k) => { if (k === 'win') wins++; });
  window.addEventListener('games:over', (e) => ending((e as CustomEvent<Over>).detail));
  window.addEventListener('lab:finish', (e) => {
    const how = (e as CustomEvent<{ outcome?: string }>).detail.outcome;
    ending({ won: how ? how === 'win' : undefined });
  });
  window.addEventListener('games:result', (e) => {
    const r = (e as CustomEvent<GameResult>).detail;
    ending({ won: r.outcome === 'win', level: /hard/.test(r.mode ?? '') ? 2 : /medium|normal/.test(r.mode ?? '') ? 1 : 0 });
  });
  window.addEventListener('games:stat', (e) => {
    const d = (e as CustomEvent<{ gameId: string; label: string; by?: number }>).detail;
    const [end, win] = ENDS[d.gameId] ?? [];
    if (!d.by || d.gameId !== game) return;
    if (end?.test(d.label)) ending({ won: win && win.test(d.label) });
    else if (over && win?.test(d.label)) over.won = true;
  });
  // Closing the page counts as leaving. The Esc menu sends games a made-up pagehide to save: that isn't leaving.
  window.addEventListener('pagehide', (e) => { if (e.isTrusted && game) { settle(); pay(null, true); } });
}

export function payOpen(id: string) { game = id; waiting = false; secs = wins = 0; touched = realNow(); }
export function payClose() {
  if (!game) return;
  settle();
  pay(null);
  game = '';
}

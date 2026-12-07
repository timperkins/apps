// Tim's handwritten page: "By each game you should be able to see when it first came out, when the latest update was,
// and a More button. When clicked it shows all the updates and when."
// The dates come from src/games/updates.json, made from git history by `npm run updates` (scripts/updates.mjs).
import data from '../games/updates.json';

interface Update { d: string; t: string; pr?: number }
interface History { out: string; updates: Update[] }
const HISTORY = data as Record<string, History>;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** "Dec 6" this year, "Dec 6, 2026" otherwise (or always, with `long`). */
function when(ymd: string, long = false) {
  const [y, m, d] = ymd.split('-').map(Number);
  const short = `${MONTHS[m - 1]} ${d}`;
  return long || y !== new Date().getFullYear() ? `${short}, ${y}` : short;
}

/** The little line on a game's card: when it came out, its latest update, and the More button. */
export function datesHtml(id: string) {
  const h = HISTORY[id];
  if (!h) return '';
  const latest = h.updates[0]?.d ?? h.out;
  return `<span title="When it first came out">🆕 Out <b>${when(h.out)}</b></span>`
    + `<span title="The latest update">🔧 Updated <b>${when(latest)}</b></span>`
    + `<button class="card-more" data-more="${id}" type="button" aria-label="See every update">More</button>`;
}

/** Every update for a game, newest first, in a pop-up. */
export function showUpdates(id: string, title: string) {
  const h = HISTORY[id];
  if (!h) return;
  const el = document.createElement('div');
  el.className = 'hub-dim';
  const rows = h.updates.map((u, i) => {
    const first = i === h.updates.length - 1;
    return `<li${first ? ' class="first"' : ''}><time>${when(u.d, true)}</time><span>${first ? '🆕 ' : ''}${esc(u.t)}</span></li>`;
  }).join('');
  const n = Math.max(0, h.updates.length - 1);
  el.innerHTML = `<div class="hub-modal updates" role="dialog" aria-label="${esc(title)} updates">
    <h2>${esc(title)}</h2>
    <p class="updates-sum">Came out <b>${when(h.out, true)}</b> · ${n === 0 ? 'no updates yet' : `${n} update${n === 1 ? '' : 's'}`}</p>
    <ol class="updates-list">${rows}</ol>
    <button class="hub-btn" data-a="close">Close</button>
  </div>`;
  el.addEventListener('click', (e) => {
    if (e.target === el || (e.target as HTMLElement).closest('[data-a="close"]')) el.remove();
  });
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { el.remove(); document.removeEventListener('keydown', onKey); }
  });
  document.body.appendChild(el);
  el.querySelector<HTMLElement>('[data-a="close"]')!.focus();
}

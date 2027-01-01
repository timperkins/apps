// The O-coin shop: texture packs you keep, and boosts that are used up after one game. It opens from the O-coins on the
// first page, and in a game from the Esc menu or the 🧩 page.
import { GAMES } from '../games/registry';
import { BOOSTS, boostKey, boostsLeft, buyBoost, buyPack, DOUBLE, owned, type Boost } from './boosts';
import { holdGame, releaseGame } from './escmenu';
import { onTap } from './mods/tap';
import { getOcoins, OCOIN_NAME, OCOIN_SVG, onOcoins } from './ocoins';
import { packOn, PACKS, wearPack } from './packs';

let box: HTMLElement | null = null, stop = () => {};
export const shopOpen = () => !!box;
export function closeShop() { box?.remove(); box = null; stop(); releaseGame('shop'); }

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const titleOf = (id: string) => GAMES.find((g) => g.id === id)?.title ?? id;

/** With a game: its own boosts. Without one (the first page): pick the game first. */
export function openShop(gameId = '') {
  if (box) return;
  document.exitPointerLock?.();
  holdGame('shop');
  const before = document.activeElement as HTMLElement | null;
  const games = GAMES.filter((g) => BOOSTS[g.id]).sort((a, b) => a.title.localeCompare(b.title));
  let shown = gameId || games[0].id;
  box = document.createElement('div');
  box.className = 'rules-dim oc-dim';
  document.body.appendChild(box);

  const price = (n: number) => `${OCOIN_SVG}${n}`;
  const boostRow = (b: Boost, game: string) => {
    const n = boostsLeft(boostKey(game, b.id)), poor = getOcoins() < b.price;
    return `<li><i>${b.icon}</i><div><b>${esc(b.name)}</b><small>${esc(b.note)}${gameId && !b.now ? ' It waits for the next round to start.' : ''}</small>${n ? `<small class="oc-have">You have ${n}</small>` : ''}</div>
      <button class="hub-btn small" data-boost="${b.id}" data-game="${game}" ${poor || n >= 9 ? 'disabled' : ''} aria-label="Buy ${esc(b.name)} for ${b.price} ${OCOIN_NAME}">${price(b.price)}</button></li>`;
  };
  const draw = () => {
    if (!box) return;
    const top = box.querySelector('.rules-card')?.scrollTop ?? 0, on = packOn()?.id ?? '', coins = getOcoins(), mine = BOOSTS[shown] ?? [];
    box.innerHTML = `<div class="rules-card oc-card" role="dialog" aria-label="${OCOIN_NAME} shop">
      <button class="rules-x" data-a="close" aria-label="Close">✕</button>
      <h2>${OCOIN_SVG} ${coins.toLocaleString('en-US')} ${OCOIN_NAME}</h2>
      <p class="oc-how">Finish any game to get more. Winning, harder bots and longer games pay the most.</p>
      <h3>One-time boosts</h3>
      ${gameId ? '' : `<label class="oc-pick">For <select>${games.map((g) => `<option value="${g.id}"${g.id === shown ? ' selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>`}
      <ul class="oc-list">${mine.map((b) => boostRow(b, shown)).join('')}${boostRow(DOUBLE, shown)}</ul>
      <h3>Texture packs</h3>
      <p class="oc-how">A new look for every game. You keep them.${gameId ? ' In a 3D game, a new pack goes on everything the next time you open it.' : ''}</p>
      <div class="oc-packs">
        <button data-pack="" class="${on ? '' : 'on'}" aria-pressed="${!on}"><span class="oc-swatch">🎮</span><b>Normal</b><small>The games as they are.</small><em>${on ? 'Use' : 'On'}</em></button>
        ${PACKS.map((p) => {
          const have = owned(p.id);
          return `<button data-pack="${p.id}" class="${on === p.id ? 'on' : ''}" aria-pressed="${on === p.id}" ${!have && coins < p.price ? 'disabled' : ''}>
            <span class="oc-swatch"><u style='background-image:${p.tile};background-size:${p.size}px;opacity:${Math.min(1, p.fade + 0.3)}'></u>${p.icon}</span><b>${p.name}</b><small>${p.note}</small>
            <em>${on === p.id ? 'On' : have ? 'Use' : price(p.price)}</em></button>`;
        }).join('')}
      </div>
      <p class="rules-foot"><button class="hub-btn small" data-a="close">${gameId ? `▶ Back to ${esc(titleOf(gameId))}` : 'Done'}</button></p></div>`;
    box.querySelector('.rules-card')!.scrollTop = top;
  };
  onTap(box, (t) => {
    if (t === box) { closeShop(); return; }
    const b = t.closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.a === 'close') { closeShop(); before?.focus?.(); return; }
    if (d.boost) {
      const it = [...(BOOSTS[d.game!] ?? []), DOUBLE].find((x) => x.id === d.boost);
      if (it) buyBoost(d.game!, it);
    }
    if (d.pack !== undefined) {
      const p = PACKS.find((x) => x.id === d.pack);
      if (!p || owned(p.id)) wearPack(d.pack);
      else buyPack(p.id, p.price);
    }
    draw();
    box?.querySelector<HTMLElement>(d.boost ? `[data-boost="${d.boost}"]` : `[data-pack="${d.pack}"]`)?.focus();
  });
  box.addEventListener('change', (e) => { shown = (e.target as HTMLSelectElement).value; draw(); });
  stop = onOcoins(draw);
  draw();
  box.querySelector<HTMLElement>('.rules-x')?.focus();
}

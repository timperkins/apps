// The page with a game's settings, Advanced mode and mods. Open it with the 🧩 tab on the left edge or from the Esc menu.
import type { GameEntry } from '../../games/types';
import { holdGame, releaseGame } from '../escmenu';
import { hasAim } from './aim';
import { advSave, levelOf, setAdvanced, titleOf } from './advanced';
import { controlsOf } from './know';
import { GROUPS, LOOKS, MODS, type Mod } from './list';
import { bigCanvas } from './effects';
import { EXTRAS } from './special';
import { isTouch, onTap } from './tap';
import { openShop } from '../shop';
import { getOcoins, OCOIN_SVG } from '../ocoins';
import { isPower, modPicked, modsOn, setMod, setMods, setSetting, settings, withOthers, type Quality } from './state';

let box: HTMLElement | null = null;
let restart: () => void = () => {};
export const setRestart = (f: () => void) => { restart = f; };
export const modsPanelOpen = () => !!box;
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Can this one help in this game, on this device? */
function fits(m: Mod, id: string) {
  if (m.needs === 'keyboard') return !isTouch();
  if (m.needs === 'controls') return controlsOf(id).length > 0;
  if (m.needs === 'cards') return !!EXTRAS[id]?.advanced?.some((l) => /power card/.test(l));
  if (m.needs === 'picture') {
    try { return [document, ...Array.from(document.querySelectorAll('iframe'), (f) => f.contentDocument)].some((d) => d && bigCanvas(d)); } catch { return false; }
  }
  return true;
}

/** Every mod this game has: its own first, then the ones all games share. */
export function modsFor(id: string): Mod[] {
  const own = (EXTRAS[id]?.mods ?? []).map((m) => ({ ...m, group: 'game' as const }));
  return [...own, ...MODS.filter((m) => fits(m, id)).map((m) => (m.id === 'aim' && !hasAim() ? { ...m, name: 'Aim assist for taps', note: 'A tap that just misses a button still presses it.' } : m))];
}

function pick(m: Mod) {
  const v = !modPicked(m.id);
  if (v && m.one) for (const o of [...MODS, ...LOOKS]) if (o.one === m.one && o.id !== m.id && modPicked(o.id)) setMod(o.id, false);
  setMod(m.id, v);
}

export function closeModsPanel() { box?.remove(); box = null; releaseGame('mods'); }

export function openModsPanel(entry: GameEntry) {
  if (box) return;
  document.exitPointerLock?.();
  holdGame('mods');
  const list = modsFor(entry.id), extra = EXTRAS[entry.id];
  const wasAdv = settings().advanced;
  box = document.createElement('div');
  box.className = 'rules-dim mods-dim';
  document.body.appendChild(box);
  const draw = () => {
    if (!box) return;
    const s = settings(), top = box.querySelector('.rules-card')?.scrollTop ?? 0, lv = levelOf(advSave(entry.id).xp).lv;
    const q = (v: Quality, name: string) => `<button data-q="${v}" class="${s.quality === v ? 'on' : ''}">${name}</button>`;
    const range = (k: 'bright' | 'color' | 'volume', name: string, lo: number, hi: number) => `<label class="mods-row"><span>${name}</span><input type="range" data-k="${k}" min="${lo}" max="${hi}" value="${s[k]}"><span>${s[k]}%</span></label>`;
    const adv = ['Levels, missions and surprise events', ...(extra?.advanced ?? [])];
    box.innerHTML = `<div class="rules-card mods-card" role="dialog" aria-label="${esc(entry.title)} mods and settings">
      <button class="rules-x" data-a="close" aria-label="Close">✕</button>
      <h2>🧩 ${esc(entry.title)}</h2>
      <div class="mods-modes">
        <button data-adv="0" class="${s.advanced ? '' : 'on'}" aria-pressed="${!s.advanced}"><b>🙂 Normal</b><small>The game as it always was.</small></button>
        <button data-adv="1" class="${s.advanced ? 'on' : ''}" aria-pressed="${s.advanced}"><b>🔥 Advanced</b><small>${lv > 1 ? `You’re level ${lv}, ${titleOf(lv)}. ` : ''}${adv.map(esc).join('. ')}.</small></button>
      </div>
      ${s.advanced !== wasAdv && extra?.advanced ? '<p class="mods-new"><button class="hub-btn small" data-a="restart">🔁 Start the game again to switch</button></p>' : ''}
      <p class="oc-open"><button class="hub-btn small" data-a="shop">${OCOIN_SVG} O-coin shop <b>${getOcoins()}</b></button></p>
      <h3>Settings</h3>
      <div class="mods-row"><span>Graphics</span>${q('basic', 'Basic')}${q('pretty', 'Pretty')}${q('ultra', 'Ultra glow')}</div>
      ${range('bright', 'Brightness', 50, 150)}${range('color', 'Colors', 0, 200)}${range('volume', 'Game sound', 0, 100)}
      <div class="mods-bar"><span>${list.length} helpful mods, ${modsOn().filter((i) => list.some((m) => m.id === i)).length} on</span>
        <button data-a="random">🎲 Surprise me</button><button data-a="none">🧹 All off</button></div>
      ${withOthers() ? '<p class="rules-goal">👥 Someone is playing with you, so mods that make you stronger or faster are resting.</p>' : ''}
      ${(Object.keys(GROUPS) as Mod['group'][]).map((g) => {
        const l = [...list, ...LOOKS].filter((m) => m.group === g);
        return l.length ? `<h3>${GROUPS[g]}</h3><div class="mods-list${g === 'look' ? ' show' : ''}">${l.map((m) => `<button data-mod="${m.id}" aria-pressed="${modPicked(m.id)}" class="${modPicked(m.id) ? (withOthers() && isPower(m.id) ? 'rest' : 'on') : ''}"><i>${m.icon}</i><span><b>${esc(m.name)}</b><small>${esc(m.note)}</small></span></button>`).join('')}</div>` : '';
      }).join('')}
      ${isTouch() ? '<p class="rules-foot"><button class="hub-btn small" data-a="close">▶ Keep playing</button></p>' : '<p class="rules-foot">Press <kbd>Esc</kbd> to keep playing</p>'}</div>`;
    box.querySelector('.rules-card')!.scrollTop = top;
  };
  onTap(box, (t) => {
    if (t === box) { closeModsPanel(); return; }
    const b = t.closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.a === 'close') { closeModsPanel(); return; }
    if (d.a === 'shop') { closeModsPanel(); openShop(entry.id); return; }
    if (d.a === 'restart') { closeModsPanel(); restart(); return; }
    if (d.adv) setAdvanced(d.adv === '1');
    if (d.q) setSetting('quality', d.q as Quality);
    const s0 = settings();
    if (d.a === 'none') setMods([]);
    if (d.a === 'random') {
      const looks = LOOKS.filter((m) => modPicked(m.id)).map((m) => m.id);
      const bag = list.filter((m) => m.id !== 'autoclick' && m.id !== 'snail' && (m.group !== 'adv' || s0.advanced)).sort(() => Math.random() - 0.5), got: Mod[] = [];
      for (const m of bag) if (got.length < 4 && !got.some((o) => o.one && o.one === m.one)) got.push(m);
      setMods([...got.map((m) => m.id), ...looks]);
    }
    const m = d.mod && [...list, ...LOOKS].find((x) => x.id === d.mod);
    if (m) pick(m);
    draw();
  });
  box.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement, k = i.dataset.k as 'bright' | 'color' | 'volume' | undefined;
    if (!k) return;
    setSetting(k, Number(i.value));
    i.nextElementSibling!.textContent = `${i.value}%`;
  });
  draw();
}

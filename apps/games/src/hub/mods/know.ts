// The mods that tell you things (goal, tips, controls, breaks), keep the screen on, and pause when you go away.
import { RULES, type GameRules } from '../../games/rules';
import { isPaused, onFrame, realNow } from './clock';
import { inMenu, modOn, onMods, withOthers } from './state';
import { isTouch } from './tap';

const TIP_EVERY = 30_000, GOAL_EVERY = 180_000, SHOW = 8000, BREAK_EVERY = 20 * 60;
let rules: GameRules | null = null;
let played = 0, last = 0, tipAt = 0, goalAt = 0, hideAt = 0, restAt = BREAK_EVERY, bag: string[] = [];
let note: HTMLElement | null = null, keys: HTMLElement | null = null;
let pause: () => void = () => {};

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

const FINGERS = /phone|tablet|touch|tap|drag|swipe|finger|thumb/i;
/** The lines that fit this device: a phone has no keys to press. */
export function controlsOf(id: string): string[] {
  const all = RULES[id]?.keys ?? [];
  const mine = isTouch() ? all.filter((l) => FINGERS.test(l)) : all.filter((l) => !/^(on )?(a )?(phone|tablet|touch)/i.test(l));
  return mine.length ? mine : all;
}

function say(icon: string, text: string, t: number) {
  if (!note) return;
  note.innerHTML = `${icon} ${fmt(text)}`;
  note.classList.add('on');
  hideAt = t + SHOW;
}
function showKeys(id: string) {
  if (!keys) return;
  const lines = modOn('keys') && !inMenu() ? controlsOf(id) : [];
  keys.hidden = !lines.length;
  keys.innerHTML = lines.map((l) => `<div>${fmt(l)}</div>`).join('');
}

// ---------- keeping the screen on ----------
let lock: { release(): Promise<void> } | null = null, asking = false;
async function stayOn() {
  const want = modOn('awake') && !document.hidden && !!note;
  if (!want) { void lock?.release().catch(() => {}); lock = null; return; }
  const w = (navigator as unknown as { wakeLock?: { request(k: 'screen'): Promise<{ release(): Promise<void>; addEventListener(t: 'release', f: () => void): void }> } }).wakeLock;
  if (lock || asking || !w) return;
  asking = true;
  try {
    const l = await w.request('screen');
    l.addEventListener('release', () => { if (lock === l) lock = null; });
    lock = l;
  } catch { /* the device says no, like when the battery is low */ }
  asking = false;
  if (!modOn('awake') || !note) { void lock?.release().catch(() => {}); lock = null; }
}

let game = '';
export function startKnow() {
  onMods(() => { if (note) { showKeys(game); void stayOn(); } });
  document.addEventListener('visibilitychange', () => {
    if (!note) return;
    if (document.hidden && modOn('autopause') && !withOthers()) pause();
    void stayOn();
  });
  onFrame(() => {
    if (!note) return;
    const t = realNow(), dt = Math.min(1000, t - last);
    last = t;
    if (hideAt && t > hideAt) { hideAt = 0; note.classList.remove('on'); }
    if (isPaused() || inMenu()) return;
    played += dt / 1000;
    if (modOn('break') && played > restAt) { restAt = played + BREAK_EVERY; say('🥤', 'You’ve played for a while. Look out of a window, stretch and drink something!', t); return; }
    if (hideAt || !rules) return;
    if (modOn('goal') && t > goalAt) { goalAt = t + GOAL_EVERY; say('🏁', rules.goal, t); return; }
    if (modOn('tips') && t > tipAt && rules.rules.length) {
      tipAt = t + TIP_EVERY;
      if (!bag.length) bag = [...rules.rules].sort(() => Math.random() - 0.5);
      say('💬', bag.pop()!, t);
    }
  });
}

/** onAway: opens the Esc menu, so the game waits. */
export function knowFor(id: string, onAway: () => void) {
  game = id; rules = RULES[id] ?? null; pause = onAway;
  played = 0; restAt = BREAK_EVERY; bag = []; hideAt = 0;
  last = realNow(); goalAt = last + 1500; tipAt = last + 12_000;
  const layer = document.querySelector('.mods-layer');
  if (!layer) return;
  note = document.createElement('div'); note.className = 'mods-note';
  keys = document.createElement('div'); keys.className = 'mods-keys';
  layer.append(note, keys);
  showKeys(id);
  void stayOn();
}
export function endKnow() { note?.remove(); keys?.remove(); note = keys = null; rules = null; void stayOn(); }

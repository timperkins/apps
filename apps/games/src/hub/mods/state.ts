// Which mods and settings are on for the game that's open. Tim: "settings with (at least) 30 mods and 1 can be aim
// assistant and more (for all games)", and "add a mode for each game to be advanced".
//
// Games read this file only: modOn('god') inside a game says whether that mod is on right now, and advanced() whether
// the player picked Advanced mode. Nothing here touches the page, so game rules that run in Node can import it.
//
// Choices are kept per game and per device (`hub.` keys don't go to the cloud).

export type Quality = 'basic' | 'pretty' | 'ultra';
export interface GameSettings {
  mods: string[];
  advanced: boolean;
  quality: Quality;
  bright: number; // percent
  color: number; // percent
  volume: number; // percent
}

const DEFAULTS: GameSettings = { mods: [], advanced: false, quality: 'pretty', bright: 100, color: 100, volume: 100 };

let game = '';
let cur: GameSettings = { ...DEFAULTS };
let on = new Set<string>();
/** Mods that change how strong or fast you are. They rest while someone else is playing with you, so games stay fair. */
const power = new Set<string>();
let others = false;
const listeners = new Set<() => void>();

const key = (id: string) => `hub.mods.${id}`;
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : d);

export function loadFor(id: string) {
  game = id;
  cur = { ...DEFAULTS, mods: [] };
  if (id) {
    try {
      const s = JSON.parse(localStorage.getItem(key(id)) || '{}') as Partial<GameSettings>;
      cur = {
        mods: Array.isArray(s.mods) ? s.mods.filter((m) => typeof m === 'string') : [],
        advanced: s.advanced === true,
        quality: s.quality === 'basic' || s.quality === 'ultra' ? s.quality : 'pretty',
        bright: num(s.bright, 50, 150, 100), color: num(s.color, 0, 200, 100), volume: num(s.volume, 0, 100, 100),
      };
    } catch { /* a broken save: start plain */ }
  }
  on = new Set(cur.mods);
  tell();
}

function tell() { for (const f of listeners) f(); }
function save() {
  cur.mods = [...on];
  try { if (game) localStorage.setItem(key(game), JSON.stringify(cur)); } catch { /* private mode */ }
  tell();
}

export const currentGame = () => game;
export const settings = (): Readonly<GameSettings> => cur;
export function setSetting<K extends Exclude<keyof GameSettings, 'mods'>>(k: K, v: GameSettings[K]) { cur[k] = v; save(); }

/** Picked in the menu (it may still be resting, see modOn). */
export const modPicked = (id: string) => on.has(id);
/** On and working right now. */
export const modOn = (id: string) => on.has(id) && !(others && power.has(id));
/** Advanced mode is on for the open game. */
export const advanced = () => cur.advanced;

export function setMods(ids: Iterable<string>) { on = new Set(ids); save(); }
export function setMod(id: string, v: boolean) { if (v) on.add(id); else on.delete(id); save(); }
export const modsOn = () => [...on];

export function markPower(ids: Iterable<string>) { for (const i of ids) power.add(i); }
export const isPower = (id: string) => power.has(id);
/** Someone else is connected to this game (or left). */
export function setOthers(v: boolean) { if (v !== others) { others = v; tell(); } }
export const withOthers = () => others;

/** The game shows a menu: things on top of the picture wait until you play. */
let menu = false;
export const inMenu = () => menu;
export function setMenu(v: boolean) { if (v !== menu) { menu = v; tell(); } }

export function onMods(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }

// ---------- things that happen in a game, for Advanced mode's missions ----------
/** ko: beat a bad guy. coin: got money or loot. win: won a round or level. score: made a point. */
export type GameEventKind = 'ko' | 'coin' | 'win' | 'score';
const eventFns = new Set<(kind: GameEventKind, n: number) => void>();
export function gameEvent(kind: GameEventKind, n = 1) { for (const f of eventFns) f(kind, n); }
export function onGameEvent(f: (kind: GameEventKind, n: number) => void) { eventFns.add(f); return () => { eventFns.delete(f); }; }

// ---------- power cards: in Advanced mode, a game gives you a pick of three after a wave, round or boss ----------
export interface Card { id: string; icon: string; name: string; note: string; /** How many times you can take it (5 if left out). */ max?: number }
let taken: Record<string, number> = {};
let showCards: ((title: string, cards: Card[], pick: (c: Card) => void) => void) | null = null;
export function setCardPage(f: typeof showCards) { showCards = f; }
/** How many of a card you have (0 when Advanced mode is off or someone else is playing with you). */
export const perk = (id: string) => (cur.advanced && !others ? taken[id] ?? 0 : 0);
export const perksTaken = () => ({ ...taken });
/** Puts the cards of a kept game back (hub/keep.ts). */
export function setPerks(p: Record<string, number>) { taken = { ...p }; }
/** Call when a new run starts. */
export function resetPerks() { taken = {}; }
/** Offers three random cards (four with the One more card mod) out of these. Does nothing outside Advanced mode or while friends are playing. */
export function offerCards(title: string, cards: Card[], after?: (id: string) => void) {
  if (!cur.advanced || others || !showCards) return;
  const left = cards.filter((c) => (taken[c.id] ?? 0) < (c.max ?? 5)).sort(() => Math.random() - 0.5).slice(0, modOn('fourth') ? 4 : 3);
  if (!left.length) return;
  showCards(title, left, (c) => {
    for (let n = modOn('twocards') ? 2 : 1; n > 0; n--) {
      if ((taken[c.id] ?? 0) >= (c.max ?? 5)) return;
      taken[c.id] = (taken[c.id] ?? 0) + 1;
      after?.(c.id);
    }
  });
}

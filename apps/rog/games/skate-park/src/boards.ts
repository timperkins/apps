// Boards you unlock with coins. Each one looks different and skates a little differently.

export interface Board {
  id: string;
  name: string;
  /** Coins to unlock it. */
  cost: number;
  /** What it does, in a few words. */
  perk: string;
  /** Deck graphic colors (bottom of the board), grip tape on top. */
  deck: string[];
  grip: string;
  wheels: string;
  /** Trail behind it: none, fire, sparks, stars, rainbow, glow (a hoverboard has no wheels). */
  trail: 'none' | 'fire' | 'sparks' | 'stars' | 'rainbow' | 'glow';
  speed: number;
  pop: number;
  /** Tricks spin this much faster. */
  trick: number;
  /** Gravity: under 1 floats longer. */
  grav: number;
  /** Points multiplier. */
  points: number;
}

export const BOARDS: Board[] = [
  { id: 'plank', name: 'Plain Plank', cost: 0, perk: 'A good start', deck: ['#c8935a', '#a8723f'], grip: '#2a2a2a', wheels: '#f4f1e8', trail: 'none', speed: 1, pop: 1, trick: 1, grav: 1, points: 1 },
  { id: 'bubblegum', name: 'Bubblegum', cost: 300, perk: 'Pops higher', deck: ['#ff7ac8', '#ffd1ec'], grip: '#3a1a30', wheels: '#ffffff', trail: 'none', speed: 1, pop: 1.1, trick: 1, grav: 1, points: 1 },
  { id: 'flame', name: 'Flame', cost: 800, perk: 'Faster, leaves fire', deck: ['#ff4a1a', '#ffd23f'], grip: '#1a1a1a', wheels: '#ffb02e', trail: 'fire', speed: 1.08, pop: 1.1, trick: 1, grav: 1, points: 1.05 },
  { id: 'lightning', name: 'Lightning', cost: 1600, perk: 'Super fast tricks', deck: ['#2a5cff', '#fff24a'], grip: '#101830', wheels: '#fff24a', trail: 'sparks', speed: 1.05, pop: 1.12, trick: 1.35, grav: 1, points: 1.1 },
  { id: 'galaxy', name: 'Galaxy', cost: 3000, perk: 'Floaty space air', deck: ['#2b1055', '#7a3cff', '#ff6fd8'], grip: '#0a0618', wheels: '#9ef0ff', trail: 'stars', speed: 1.05, pop: 1.15, trick: 1.25, grav: 0.82, points: 1.15 },
  { id: 'rainbow', name: 'Rainbow', cost: 5000, perk: 'Way more points', deck: ['#ff4a4a', '#ffb02e', '#ffe14a', '#4ad66d', '#3aa0ff', '#a05aff'], grip: '#222', wheels: '#ffffff', trail: 'rainbow', speed: 1.08, pop: 1.18, trick: 1.3, grav: 0.85, points: 1.4 },
  { id: 'gold', name: 'Solid Gold', cost: 8000, perk: 'Double points', deck: ['#ffd700', '#fff1a0', '#c89b00'], grip: '#3a2a00', wheels: '#fff7cc', trail: 'sparks', speed: 1.1, pop: 1.2, trick: 1.35, grav: 0.82, points: 2 },
  { id: 'hover', name: 'Hoverboard', cost: 12000, perk: 'No wheels. Floats!', deck: ['#2ee6c5', '#ffffff', '#ff6fd8'], grip: '#0d2b2b', wheels: '#2ee6c5', trail: 'glow', speed: 1.12, pop: 1.25, trick: 1.45, grav: 0.72, points: 2.2 },
];

export const boardById = (id: string | undefined) => BOARDS.find(b => b.id === id) ?? BOARDS[0];

// ---- what you have (saved on this device) ----

const KEY = 'skate-park-save';

export interface Save {
  coins: number;
  owned: string[];
  board: string;
  best: number;
}

export function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Save>;
    const owned = Array.isArray(s.owned) ? s.owned.filter(id => BOARDS.some(b => b.id === id)) : [];
    if (!owned.includes('plank')) owned.unshift('plank');
    const board = owned.includes(String(s.board)) ? String(s.board) : 'plank';
    return { coins: Math.max(0, Math.floor(Number(s.coins) || 0)), owned, board, best: Math.max(0, Number(s.best) || 0) };
  } catch {
    return { coins: 0, owned: ['plank'], board: 'plank', best: 0 };
  }
}

export function storeSave(s: Save) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** Coins for a run's score. */
export const coinsFor = (score: number) => Math.floor(score / 10);

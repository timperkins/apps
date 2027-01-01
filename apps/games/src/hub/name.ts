// Tim's handwritten page: "you can enter a name at the top for all games, that being your name."
// The game picker has a name box at the top. Whatever is typed there is the name every game uses:
// it's copied into each game's own saved name (the games still read their own keys), and playerName()
// in account.ts returns it before the profile's username.

const KEY = 'hub.name';
export const NAME_MAX = 14;

// Every game's own saved-name key. A new game that keeps its own name should be added here.
const GAME_NAME_KEYS = [
  '2p-name', 'antpoculeps-name', 'archenimys-name', 'being-santa-name', 'cook-name', 'ctf-name', 'deep-sneak-name',
  'dv-name', 'escape-the-room-name', 'explorer-name', 'hide-and-seek-name', 'md-name', 'ship-wars-name',
  'snatchlings-name', 'stick-man-wars-name', 'tanks-name', 'tanks2-name', 'war-name', 'zombie-invasion-name',
  'zomby-defender-name', 'battle-name', 'mine-name', 'plaque-invader-name', 'emberwake-name', 'mythmash-name', 'arcadia-drift-name', 'endless-library-name', 'tidebound-name', 'eight-crowns-name', 'popcorn-name', 'build-royale-name',
];

export function cleanName(raw: string) {
  return raw.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

/** The name from the box at the top of the game picker ('' when it's empty). */
export function hubName(): string {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}

export function setHubName(raw: string) {
  const name = cleanName(raw);
  try {
    if (name) localStorage.setItem(KEY, name);
    else localStorage.removeItem(KEY);
  } catch { /* private mode */ }
  applyNameToGames();
}

/** Copies the name into every game's own saved name (called when it changes and before a game opens). */
export function applyNameToGames() {
  const name = hubName();
  if (!name) return;
  try {
    for (const k of GAME_NAME_KEYS) localStorage.setItem(k, name);
  } catch { /* private mode */ }
}

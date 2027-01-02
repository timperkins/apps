// The small piece of Party that games and the hub import (no networking here, so it costs nothing to load).
//
// Tim's page: in a Party, when someone picks a game, everyone else gets "Join <name> in <game>". Saying Yes
// joins right away: no QR code and no code, because you already joined the Party. To make that work a game
// asks for its "ticket" when its menu opens:
//   - { mode: 'host' }: this player picked the game from the Party, so host straight away and tell the Party
//     the code with partyHosted(). The Party sends that code with the invite.
//   - { mode: 'join', code }: this player said Yes, so join that code straight away.
// Games that don't do this (one-player games) are played as a Party Race instead: see core.ts.

export type Ticket = { mode: 'host' } | { mode: 'join'; code: string };

/** Games that host and join by themselves when you come from a Party. */
export const PARTY_WIRED = new Set(['endless-library', 'hide-and-seek', 'stick-man-wars', 'cook', 'smashtropolis', 'escape-the-room', 'deep-sneak', 'ctf', 'tanks', 'tanks2', 'ship-wars', 'zomby-defender', 'zombie-invasion', 'war', 'battle', 'build-royale', 'mine', 'plaque-invader', 'emberwake', 'mythmash', 'eight-crowns', 'tidebound', 'popcorn',
  // these play together through net/together.ts
  'boing-up', 'waddle-road', 'lava-leap', 'tic-tac-toe', 'coin-flip',
  'cookies-cookies', 'lavalanche', 'hoardfire', 'slimepoculeps', 'sweetotron', 'starpoculeps', 'haunted-house', 'bauk-bauk', 'miners-go', 'squeeze-street', 'snowball-town', 'keyboard-escape',
  'box-bunny', 'brick-blitz', 'gem-grotto', 'beat-bop', 'bubble-brew', 'hamster-hurl', 'fold-and-float', 'kage-rush', 'thunder-drift', 'puttpocalypse', 'zap-dash', 'bombots', 'nova-blitz', 'moonlight-mayhem',
  'breezy-isle', 'pixel-art', 'dictanary', 'skystitch', 'leviathan-lure', 'musitions', 'trade-winds', 'purrista', 'satchel-of-spells', 'greatest-hits', 'stack-siege', 'tower-defence', 'shadowpaw', 'sprout-hollow', 'zero-to-king', 'shifter', 'diamond-mine',
  'football', 'lifetime', 'nest-raiders', 'pet-simulator', 'darkness-rising',
  'a-new-island', 'a-new-island-2', 'doomvault', 'citys', 'catch-it', 'jarlings', 'booty-man', 'school-life', 'big-little-life',
]);

interface Hooks {
  hosted(gameId: string, code: string): void;
  roundOver(gameId: string): void;
  route(gameId: string | null): void;
}

let active = false;
let myName: string | null = null;
const tickets = new Map<string, Ticket>();
let hooks: Hooks | null = null;
const queued: ((h: Hooks) => void)[] = [];
const call = (f: (h: Hooks) => void) => (hooks ? f(hooks) : queued.push(f));

/** For games: what to do when the menu opens. Read once (a second call returns null). */
export function partyTicket(gameId: string): Ticket | null {
  const t = tickets.get(gameId) ?? null;
  tickets.delete(gameId);
  return t;
}

/** Whether a game would get a ticket (only looks): then there's no time to stand in a lobby. */
export const hasTicket = (gameId: string) => tickets.has(gameId);

/** For games: you hosted from a Party ticket and got this code (or online-list id). */
export function partyHosted(gameId: string, code: string) {
  if (active) call((h) => h.hosted(gameId, code));
}

/** For games: a round just ended. Party members who picked "Next round" get the invite again. */
let lastOver = { game: '', at: 0 };
export function partyRoundOver(gameId: string) {
  if (!active) return;
  // some games report the end once per player: count it once
  const now = Date.now();
  if (lastOver.game === gameId && now - lastOver.at < 5000) return;
  lastOver = { game: gameId, at: now };
  call((h) => h.roundOver(gameId));
}

/** For games: the name picked in the Party (null when not in one). */
export function partyName(): string | null {
  return active ? myName : null;
}

export function inParty() {
  return active;
}

// ---------- for the hub and core.ts ----------

/** main.ts calls this before a game mounts (or with null on the hub's own pages). */
export function partyRoute(gameId: string | null) {
  if (active && gameId && gameId !== 'party' && !tickets.has(gameId) && PARTY_WIRED.has(gameId)) tickets.set(gameId, { mode: 'host' });
  if (active) call((h) => h.route(gameId));
}

export function setTicket(gameId: string, t: Ticket | null) {
  if (t) tickets.set(gameId, t);
  else tickets.delete(gameId);
}

export function setPartyState(on: boolean, name: string | null) {
  active = on;
  myName = name;
  if (!on) tickets.clear();
}

export function registerHooks(h: Hooks) {
  hooks = h;
  for (const f of queued.splice(0)) f(h);
}

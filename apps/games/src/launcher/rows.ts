// Every game's kind. It picks the game's music (hub/music.ts) and its lobby floor (hub/halls/hall.ts), so give every
// new game a row here even while the picker doesn't show the kinds.
// With SHOW_KINDS on, the picker groups the games into these labeled rows (Owen's page). A game not listed here then
// goes in a last row, "More games", so a new game always shows up. That row is hidden while it's empty.

/** Handwritten page: "For now take all categories out but keep the music for all games." Set to true to bring them back. */
export const SHOW_KINDS: boolean = false;

export interface GameRow {
  label: string;
  ids: string[];
}

export const ROWS: GameRow[] = [
  { label: '👆 Clicker', ids: ['cookies-cookies', 'lavalanche', 'hoardfire', 'slimepoculeps', 'starpoculeps', 'sweetotron', 'coin-flip'] },
  { label: '⚔️ War', ids: ['build-royale', 'greatest-hits', 'tower-defence', 'tiny-kingdoms', 'mob-delvers', 'md', 'doomvault', 'archenimys', 'monster-brawl', 'smashtropolis', 'nova-blitz', 'space-defender', 'north-pole', 'steal', 'antpoculeps', 'bombots', 'ctf', 'moonlight-mayhem', 'ship-wars', 'zomby-defender', 'zombie-invasion', 'stack-siege', 'war', 'battle', 'mine', 'stick-man-wars', 'tanks', 'tanks2'] },
  { label: '🤖 Auto clicker', ids: ['squeeze-street', 'factori-owen', 'robopoculeps', 'emberwild', 'miners-go', 'bauk-bauk', 'haunted-house'] },
  { label: '🌷 Peace', ids: ['big-little-life', 'sprout-hollow', 'skystitch', 'breezy-isle', 'purrista', 'fold-and-float', 'musitions', 'bubble-brew', 'lifetime', 'cook', 'pixel-art', 'my-character'] },
  { label: '🗺️ Adventure', ids: ['shifter', 'diamond-mine', 'darkness-rising', 'pet-simulator', 'zero-to-king', 'tidebound', 'endless-library', 'emberwake', 'citys', 'booty-man', 'jobville', 'survivle', 'survivle-long', 'explorer', 'a-new-island', 'a-new-island-2', 'jarlings', 'shadowpaw', 'leviathan-lure', 'o-and-d', 'blocks', 'satchel-of-spells', 'trade-winds', 'eight-crowns', 'mythmash', 'catch-it', 'school-life'] },
  { label: '🏃 Run & race', ids: ['keyboard-escape', 'football', 'thunder-drift', 'kage-rush', 'zap-dash', 'lava-leap', 'puttpocalypse', 'waddle-road', 'hamster-hurl', 'boing-up'] },
  { label: '🎲 Party & quick', ids: ['snowball-town', 'party', '2p-games', 'tic-tac-toe', 'dictanary', 'beat-bop', 'brick-blitz', 'arcadia-drift', 'plaque-invader', 'popcorn', 'being-santa', 'deep-sneak', 'hide-and-seek', 'snatchlings', 'nest-raiders'] },
  { label: '🧩 Puzzle', ids: ['gem-grotto', 'box-bunny', 'escape-the-room'] },
];

export const MORE_LABEL = '✨ More games';

// Owen's page: when choosing a game, the games sit in labeled rows by kind, each one scrolling sideways.
// A game not listed here goes in the last row, "More games", so a new game always shows up.

export interface GameRow {
  label: string;
  ids: string[];
}

export const ROWS: GameRow[] = [
  { label: '👆 Clicker', ids: ['cookies-cookies', 'lavalanche', 'hoardfire', 'slimepoculeps', 'starpoculeps', 'sweetotron', 'coin-flip'] },
  { label: '⚔️ War', ids: ['greatest-hits', 'tower-defence', 'tiny-kingdoms', 'mob-delvers', 'md', 'doomvault', 'archenimys', 'monster-brawl', 'smashtropolis', 'nova-blitz', 'space-defender', 'north-pole', 'steal', 'antpoculeps', 'bombots', 'ctf', 'moonlight-mayhem', 'ship-wars', 'zomby-defender', 'zombie-invasion'] },
  { label: '🤖 Auto clicker', ids: ['factori-owen', 'robopoculeps', 'emberwild', 'miners-go', 'bauk-bauk', 'haunted-house'] },
  { label: '🌷 Peace', ids: ['sprout-hollow', 'skystitch', 'breezy-isle', 'purrista', 'fold-and-float', 'musitions', 'bubble-brew', 'lifetime'] },
  { label: '🗺️ Adventure', ids: ['darkness-rising', 'pet-simulator', 'tidebound', 'endless-library', 'emberwake', 'citys', 'booty-man', 'jobville', 'survivle', 'survivle-long', 'explorer', 'a-new-island', 'a-new-island-2', 'jarlings', 'shadowpaw', 'leviathan-lure', 'o-and-d', 'blocks', 'satchel-of-spells', 'trade-winds'] },
  { label: '🏃 Run & race', ids: ['football', 'thunder-drift', 'kage-rush', 'zap-dash', 'lava-leap', 'puttpocalypse', 'waddle-road', 'hamster-hurl', 'boing-up'] },
  { label: '🎲 Party & quick', ids: ['party', '2p-games', 'tic-tac-toe', 'dictanary', 'beat-bop', 'brick-blitz'] },
  { label: '🧩 Puzzle', ids: ['gem-grotto', 'box-bunny'] },
];

export const MORE_LABEL = '✨ More games';

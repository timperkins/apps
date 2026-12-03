// The world map: one tall map you walk up from Bramble Town to Ember Peak.
import type { Zone } from './data';

// Tiles
//  .  path / short grass     ,  meadow tall grass (wild Jarlings)
//  ;  forest tall grass       :  cave moss (wild Jarlings)    c  cave floor
//  ^  ash grass (wild)        a  ash ground                   L  lava
//  T  tree   #  rock   ~  water   b  bridge   f  flowers   H  house
//  D  your house door   S  shop door   W  glow well (heals)   s  sign
export const MAP_ROWS = [
  '##############################', // 0
  '#LLLLLLLLLLaaaaaaaaLLLLLLLLLL#',
  '#LL^^^^^aaaaaaaaaaaaa^^^^^LLL#',
  '#L^^^^^^aaaLLLLLLaaaa^^^^^^LL#',
  '#L^^^LL^^aaLLLLLLaa^^^^LL^^^L#',
  '#L^^LLLL^^aaaaaaaaa^^^LLLL^^L#', // 5
  '#La^^LL^^^^^aaaa^^^^^^^LL^^aL#',
  '#Laa^^^^^^^^aaaa^^^^^^^^^^aaL#',
  '#LLaaaaaaaaaaaaaaaaaaaaaaaaLL#',
  '#LLLLLLLLLLLLLaLLLLLLLLLLLLLL#',
  '#############cccc#############', // 10
  '###cccccccc##cccc##::::::::###',
  '##cc::::::cc#cccc#::::##::::##',
  '##c::##:::cccccccc:::####::c##',
  '##c::##::::::##::::::::##::c##',
  '##cc::::::###~~###::::::::cc##', // 15
  '###cccc:::##~~~~##:::cccccc###',
  '####cccc::##~~~~##::cc########',
  '######ccc:::#~~#::::cc########',
  '#######cc::::::::::cc#########',
  '########cccc::::cccc##########', // 20
  '###########cccccc#############',
  '############cccc##############',
  '##############c###############',
  'TTTTTTTTTTTTT..TTTTTTTTTTTTTTT',
  'TT;;;;;;TTTT....TTTT;;;;;;;;TT', // 25
  'T;;;;;;;;;TT....TT;;;;;;;;;;;T',
  'T;;TTT;;;;;;....;;;;;TTTT;;;;T',
  'T;;TTT;;;;;;;..;;;;;;TTTT;;;;T',
  'T;;;;;;;;TT;;..;;TT;;;;;;;;;;T',
  'TT;;;;;;TTTT;..;TTTT;;;;;;;;TT', // 30
  'TTT;;;;;TT~~~..~~~TT;;;;;;TTTT',
  'TT;;;;;;T~~~~bb~~~~T;;;;;;;;TT',
  'TT;;;;;;T~~~~bb~~~~T;;;;;;;;TT',
  'T;;;;;;;TT~~~..~~~TT;;;;;;;;;T',
  'T;;;TT;;;;;;;..;;;;;;;;TT;;;;T', // 35
  'T;;;TT;;;;;;;..;;;;;;;;TT;;;;T',
  'TTT;;;;;;;;;;..;;;;;;;;;;;TTTT',
  'TTTTTTTTTTTTT.TTTTTTTTTTTTTTTT',
  'TTT,,,,,,,,,,..,,,,,,,,,,,,TTT',
  'TT,,,,,,,,,,,..,,,,,,,ff,,,,TT', // 40
  'T,,,,,ff,,,,,..,,,,,,,ff,,,,,T',
  'T,,,TT,,,,,,...........,,,,,,T',
  'T,,,TT,,,,,,.,,,,,,,,,.,,,TT,T',
  'T,,,,,,,,,,,.,,~~~~,,,.,,,TT,T',
  'T,,,,,ff,,,,.,,~~~~,,,.,,,,,,T', // 45
  'TT,,,,,,,,,,.,,,,,,,,,.,,,,,TT',
  'TTT,,,,,,,,,...........,,,,TTT',
  'TTTTT,,,,,,,,..,,,,,,,,,,TTTTT',
  'TTTTTTTTTTTT....TTTTTTTTTTTTTT',
  'TTT.........f..f.........TTTTT', // 50
  'TT..HHHHH.....s...HHHHH....TTT',
  'TT..HHHHH.........HHHHH....TTT',
  'TT..HHDHH.W.......HHSHH....TTT',
  'TT.........................TTT',
  'TT..ff...............ff....TTT', // 55
  'TT.........................TTT',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
];

export const W = MAP_ROWS[0].length;
export const H = MAP_ROWS.length;
export const START = { x: 13, y: 55 };

export function tileAt(x: number, y: number): string {
  if (x < 0 || y < 0 || x >= W || y >= H) return '#';
  return MAP_ROWS[y][x];
}

const SOLID = new Set(['T', '#', '~', 'L', 'H', 'D', 'S', 'W', 's']);
export const isSolid = (t: string) => SOLID.has(t);

export function wildZone(t: string): Zone | null {
  if (t === ',') return 'meadow';
  if (t === ';') return 'forest';
  if (t === ':') return 'cave';
  if (t === '^') return 'volcano';
  return null;
}

export function zoneAt(y: number): Zone | 'town' {
  if (y >= 50) return 'town';
  if (y >= 39) return 'meadow';
  if (y >= 24) return 'forest';
  if (y >= 10) return 'cave';
  return 'volcano';
}

export interface Npc {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Hat and shirt colors. */
  hat: string;
  shirt: string;
  /** What they say before a battle (or always, if they do not battle). */
  hello: string;
  /** What they say once beaten. */
  after?: string;
  team?: [string, number][];
  /** Coins for beating them. */
  prize?: number;
  /** Steps out of the way once beaten. */
  gate?: boolean;
  boss?: boolean;
}

export const NPCS: Npc[] = [
  { id: 'bramble', name: 'Grandpa Bramble', x: 7, y: 55, hat: '#8a6a4a', shirt: '#6a9a5a',
    hello: 'Jarlings hide in the tall grass. Weaken one, then toss a Glow Jar! The Glow Well heals your team for free.' },
  { id: 'kid', name: 'Little Tilly', x: 20, y: 55, hat: '#ff7ab8', shirt: '#ffd23a',
    hello: 'The shop sells jars and berries. Hold Shift when you tap Buy to buy as many as you can!' },
  { id: 'pip', name: 'Ranger Pip', x: 13, y: 38, hat: '#3aa0ff', shirt: '#2f6bd0', gate: true, prize: 120,
    hello: 'Nobody gets into Whisper Woods without beating me first!', after: 'Wow, you are good! The woods are all yours.',
    team: [['buzzlet', 5], ['fluffeather', 6]] },
  { id: 'meadowJo', name: 'Picnic Jo', x: 25, y: 45, hat: '#ffb347', shirt: '#e85a5a', prize: 60,
    hello: 'You stepped on my picnic blanket! Battle!', after: 'Want a sandwich? No? Okay.',
    team: [['pebblit', 5], ['creekit', 5]] },
  { id: 'fern', name: 'Ranger Fern', x: 14, y: 23, hat: '#2f9a4a', shirt: '#2a6a3a', gate: true, prize: 220,
    hello: 'Glowstone Cave is dark and twisty. Show me you are ready!', after: 'Bring a light heart. The cave is beautiful.',
    team: [['shroomp', 10], ['glimmoth', 11], ['thornet', 12]] },
  { id: 'forestMo', name: 'Bug Fan Mo', x: 25, y: 34, hat: '#7ccf4a', shirt: '#a07ae0', prize: 110,
    hello: 'My bugs are the buzziest bugs in the woods!', after: 'Bzzz... that means "good game".',
    team: [['thornet', 9], ['glimmoth', 9], ['buzzlet', 10]] },
  { id: 'caveRo', name: 'Miner Ro', x: 3, y: 12, hat: '#ffd23a', shirt: '#7a5a3a', prize: 180,
    hello: 'Mind the drips! And mind my Jarlings!', after: 'Found any shiny rocks? Me neither.',
    team: [['sparkmole', 13], ['crystalisk', 14]] },
  { id: 'flint', name: 'Ranger Flint', x: 14, y: 9, hat: '#c0392b', shirt: '#6a3a2a', gate: true, prize: 350,
    hello: 'Past me is Ember Peak, where the Keeper waits. Only the strong go up!', after: 'Go on up. Keeper Vulka is waiting.',
    team: [['squeakbat', 15], ['drippod', 15], ['crystalisk', 16], ['sparkmole', 17]] },
  { id: 'vulka', name: 'Keeper Vulka', x: 14, y: 2, hat: '#ffcf3a', shirt: '#8a1a3a', boss: true, prize: 1000,
    hello: 'So you made it to the top of Ember Peak. Beat me and you will be the Jarling Champion!',
    after: 'You are the Jarling Champion! Come back and battle me any time.',
    team: [['stormpuff', 20], ['bouldron', 20], ['tidehound', 21], ['lavagulp', 22], ['blazehorn', 23]] },
];

export const SIGNS: Record<string, string> = {
  '14,51': 'Bramble Town. North: Sunny Meadow, Whisper Woods, Glowstone Cave and Ember Peak.',
};

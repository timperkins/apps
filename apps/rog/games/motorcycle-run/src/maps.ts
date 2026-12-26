// The 50 maps. Each is a list of pieces, put together in order. `npm test` rides all of them.
import { Builder, type Track } from './track';

export type WorldId = 'canyon' | 'ocean' | 'jungle' | 'snow' | 'sawmill' | 'city' | 'volcano' | 'swamp' | 'moon' | 'storm';
export interface MapDef { name: string; world: WorldId; pieces: string }

type Piece = (b: Builder, d: number, r: () => number) => void;

/** Up or down a bit, without getting too high or too near the water. */
function drift(b: Builder, r: () => number) {
  const dy = (r() < 0.5 ? -1 : 1) * (2 + r() * 2.5);
  b.climb(b.height + dy > 13 ? -Math.abs(dy) : b.height + dy < 5 ? Math.abs(dy) : dy);
}
const step = (b: Builder, r: () => number, max = 2) => {
  const dy = (r() * 2 - 1) * max;
  return b.height + dy > 13 ? -Math.abs(dy) : b.height + dy < 5 ? Math.abs(dy) : dy;
};

// d goes from 0 (first map) to 1 (last map)
const PIECES: Record<string, Piece> = {
  road: (b, _, r) => { b.flat(8); drift(b, r); b.flat(8).coins(4); },
  hills: (b) => { b.flat(4).hill(2.4).flat(2).coins(3).hill(3.2).flat(6); },
  whoops: (b, d) => { b.flat(6).whoops(3 + Math.round(d * 2)).coins(4).flat(8); },
  drop: (b) => { if (b.height < 9) b.climb(5, 26); b.flat(6).climb(-4, 34, 12).flat(12).coins(4); },
  boost: (b) => { b.flat(8).boost().flat(18).coins(5); },

  // water
  hop: (b, d, r) => { b.flat(14).gap(9 + d * 3, step(b, r, 1), { coins: 3 }).flat(14); },
  leap: (b, d, r) => { b.flat(14).kick(20).gap(13 + d * 6, step(b, r), { coins: 5, high: 4, land: 14 }).flat(14); },
  big: (b, d, r) => { b.flat(8).boost().flat(14).kick(26).gap(26 + d * 8, step(b, r), { coins: 7, high: 7, land: 20 }).flat(16); },
  stones: (b, d, r) => {
    b.flat(12);
    for (let i = 0; i < 3; i++) b.gap(7.5 + d * 2, step(b, r, 1), { coins: 1 }).flat(16 - d * 2);
    b.flat(6);
  },
  bridge: (b, d) => {
    b.flat(12).gap(6 + d * 2, 0, { into: 'deck' }).flat(24).coins(5).gap(6 + d * 2).flat(12);
  },
  spring: (b) => { b.flat(14).spring().flat(3).gap(20, Math.max(-2, Math.min(3, 11 - b.height)), { coins: 6, high: 7, land: 10 }).flat(16); },

  // blades
  saw: (b) => { b.flat(20).saw().arc().flat(18); },
  saws: (b, d) => { b.flat(20).saw().flat(3 + d * 2).saw().arc().flat(24); },
  row: (b) => { b.flat(20).saw(0.9).arc().flat(30).saw(1).arc().flat(20); },
  pops: (b, d, r) => { b.flat(20).pop(2.8 - d * 0.6, r()).flat(28).pop(2.6 - d * 0.5, r()).flat(18); },
  slide: (b, d, r) => { b.flat(26).slide(3.4 - d * 0.8, r()).flat(24).coins(3); },
  swing: (b, d, r) => { b.flat(24).swing(3 - d * 0.6, r()).flat(18); },
  swings: (b, d, r) => { const p = r(); b.flat(24).swing(3 - d * 0.5, p).flat(10).swing(3 - d * 0.5, p + 0.12).flat(20); },
  high: (b) => { b.flat(18).high().flat(4).high().flat(4).high().coins(5).flat(14); },
  sandwich: (b) => { b.flat(20).saw(0.9).flat(24).high().flat(5).high().flat(24).saw(0.9).arc().flat(16); },
  sawgap: (b, d, r) => { b.flat(22).saw(0.9).flat(3).gap(5 + d * 3, step(b, r, 1), { coins: 3, high: 3 }).flat(18); },
  bladebridge: (b, d, r) => { b.flat(12).gap(6 + d * 2, 0, { into: 'deck' }).flat(26).pop(3 - d * 0.5, r(), 1.2).flat(22).gap(6 + d * 2).flat(12); },
  fire: (b, d, r) => { b.flat(22).fire(3 - d * 0.6, r()).flat(20); },
  fires: (b, d, r) => { const p = r(); b.flat(22).fire(3.2 - d * 0.5, p).flat(9).fire(3.2 - d * 0.5, p + 0.1).flat(20); },

  // loops and tubes
  loop: (b) => { b.flat(8).boost().flat(14).loop(6.5).flat(18).coins(3); },
  loops: (b) => { b.flat(8).boost().flat(14).loop(6.5).flat(12).boost().flat(12).loop(7.5).flat(18); },
  bigloop: (b) => { b.flat(8).boost().flat(16).loop(9).flat(20).coins(4); },
  loopleap: (b, d) => { b.flat(8).boost().flat(14).loop(6.5).flat(10).boost().flat(9).kick(22).gap(20 + d * 6, 0, { coins: 6, high: 6, land: 16 }).flat(14); },
  tube: (b) => {
    const up = b.height < 9 ? 1 : -1;
    b.flat(16).tube((t) => t.flat(10).climb(4 * up, 40, 9).flat(8).climb(-4 * up, 40, 9).flat(10)).flat(14);
  },
  tubeloop: (b) => { b.flat(16).tube((t) => t.flat(14).loop(8).flat(14)).flat(16); },
  tubeloops: (b) => { b.flat(16).tube((t) => t.flat(12).loop(8).flat(12).loop(9).flat(12)).flat(16); },
  tubehop: (b, d) => {
    b.flat(14).kick(18).gap(12 + d * 4, 0.5, { coins: 4, high: 3.5, into: 'tube' }).tube((t) => t.flat(16).climb(b.height < 8 ? 3 : -3, 34, 10).flat(12));
    b.as('ground').flat(16);
  },
  drain: (b) => {
    if (b.height < 11) b.climb(11 - b.height, 26);
    b.flat(10).tube((t) => t.flat(6).climb(-6.5, 62, 7).flat(10).loop(7).flat(10)).flat(16);
  },

  // things that want to eat you
  shark: (b, d, r) => { b.flat(14).kick(16).gap(16 + d * 3, 0, { coins: 3, high: 4 }).shark(3 - d * 0.5, r()).flat(18); },
  sharks: (b, d, r) => {
    b.flat(14);
    for (let i = 0; i < 2; i++) b.kick(16).gap(15 + d * 2, 0, { high: 4, coins: 2 }).shark(3.2 - d * 0.5, r()).flat(24);
  },
  bite: (b, d, r) => { b.flat(22).biter(3 - d * 0.5, r()).flat(20).coins(3); },
  bites: (b, d, r) => { b.flat(22).biter(3 - d * 0.4, r()).flat(30).biter(2.8 - d * 0.4, r()).flat(20); },
  feast: (b, d, r) => { b.flat(22).biter(2.8 - d * 0.3, r()).flat(26).kick(16).gap(13 + d * 2, 0, { high: 4 }).shark(2.8, r()).flat(24).biter(2.8, r()).flat(18); },

  // the boulder
  boulder: (b, d) => {
    b.chase(1, (c) => {
      c.flat(26).coins(4).flat(8).hill(2).flat(14).tnt().flat(30);
      c.gap(8 + d).flat(26).tnt().flat(40);
    });
  },
  boulders: (b, d) => {
    b.chase(d > 0.7 ? 3 : 2, (c) => {
      c.flat(24).tnt().flat(30).gap(6 + d).flat(24).tnt().flat(20).saw(0.85).arc().flat(26);
      c.tnt().flat(20).hill(2.4).flat(20).tnt().flat(18).gap(7).flat(22).tnt().flat(24);
    });
  },
};

const M = (name: string, world: WorldId, pieces: string): MapDef => ({ name, world, pieces });
export const MAPS: MapDef[] = [
  M('First Ride', 'canyon', 'road hop hills leap loop'),
  M('Saw Valley', 'canyon', 'road saw leap hills saw loop'),
  M('Shark Bay', 'ocean', 'road hop shark whoops leap shark loop'),
  M('Into the Tube', 'ocean', 'road tube leap saw tubeloop hop'),
  M('Rolling Rock', 'canyon', 'road leap boulder loop'),
  M('Jungle Jump', 'jungle', 'stones bite hills leap road bite loop'),
  M('Chomp River', 'jungle', 'road shark bite bridge leap shark loop'),
  M('Snow Day', 'snow', 'hills big whoops saw drop leap loop'),
  M('Ice Pipes', 'snow', 'road tubehop saw tubeloop hills leap'),
  M('Timber!', 'sawmill', 'saw road saws bridge pops leap'),

  M('Double Loop', 'canyon', 'road big saw loops hop saws'),
  M('Shark Hop', 'ocean', 'shark stones saw sharks tube big'),
  M('Worm Road', 'canyon', 'bite whoops bite leap loop bites'),
  M('Temple Run-Up', 'jungle', 'stones boulder tube bite loop'),
  M('Swing Time', 'sawmill', 'road swing saw swing leap high loop'),
  M('City Lights', 'city', 'boost leap tube saws loop big'),
  M('Rooftop Rush', 'city', 'stones hop spring stones loopleap saw'),
  M('Frozen Fangs', 'snow', 'shark bite tubeloop sharks hills big'),
  M('Lava Leap', 'volcano', 'road hop fire leap fire loop big'),
  M('Hot Rocks', 'volcano', 'fire stones boulder fire loop'),

  M('Swamp Snacks', 'swamp', 'bite bridge shark bites tube leap'),
  M('Low Gravity', 'moon', 'hills leap loop saw big whoops'),
  M('Moon Worms', 'moon', 'bite big bites tubeloop leap'),
  M('Saw Factory', 'sawmill', 'saws high pops bladebridge row loop'),
  M('Slide Rule', 'sawmill', 'slide saws swing slide tubehop leap'),
  M('Coral Pipes', 'ocean', 'tubehop sharks tubeloops shark big'),
  M('Neon Loops', 'city', 'loops boost loopleap saws bigloop'),
  M('Avalanche', 'snow', 'drop boulders tubeloop leap'),
  M('Big Teeth', 'jungle', 'feast stones tube bites loopleap'),
  M('Ring of Fire', 'volcano', 'fires leap loop fires tubehop big'),

  M('Gator Gulch', 'swamp', 'sharks bites sawgap feast loops'),
  M('Thunder Road', 'storm', 'boost swing leap sawgap loops saws'),
  M('Night Shift', 'city', 'pops tubeloop swings spring sandwich loop'),
  M('The Drain', 'ocean', 'shark drain sharks saws drain big'),
  M('Canyon Crusher', 'canyon', 'sawgap boulders bigloop leap saws'),
  M('Crater Jump', 'moon', 'spring big sawgap tubeloops big bites'),
  M('Blade Bridge', 'sawmill', 'bladebridge swings sawgap bladebridge loops'),
  M('Hungry Jungle', 'jungle', 'feast sawgap feast tube sharks loop'),
  M('Magma Pipes', 'volcano', 'fires drain sawgap fires tubeloops leap'),
  M('Blizzard', 'snow', 'swings sharks slide bigloop pops big'),

  M('Monster Marsh', 'swamp', 'feast boulders feast tubeloop sawgap'),
  M('Skyscraper Saws', 'city', 'sandwich spring sawgap swings loopleap pops'),
  M('Shark Storm', 'storm', 'sharks sawgap sharks bigloop feast big'),
  M('Dark Side', 'moon', 'pops sawgap bites tubeloops slide loopleap'),
  M('Inferno', 'volcano', 'fires boulders fires loops sawgap'),
  M('Buzz Buzz', 'sawmill', 'row sandwich swings sawgap slide bladebridge'),
  M('Deep Trouble', 'ocean', 'sharks drain feast loopleap sharks sawgap'),
  M('Lightning Loops', 'storm', 'loops sawgap bigloop swings tubeloops loopleap'),
  M('Boulder Alley', 'storm', 'sawgap boulders loops boulders feast'),
  M('The Craziest Map', 'storm', 'sawgap feast swings drain boulders loops sandwich sharks tubeloops big'),
];

export function buildMap(i: number): Track {
  const def = MAPS[i];
  let seed = (i + 1) * 7919;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  r();
  const d = i / (MAPS.length - 1);
  const b = new Builder(7, def.world === 'moon' ? 16 : 22);
  const list = def.pieces.split(' ');
  list.forEach((name, n) => {
    if (i === 0) hintFor(b, n);
    PIECES[name](b, d, r);
    if (n % 2 === 1 && n < list.length - 1 || name.startsWith('boulder')) b.check();
  });
  return b.end();
}
function hintFor(b: Builder, n: number) {
  if (n === 0) b.hint('go');
  if (n === 1) b.hint('jump');
  if (n === 3) b.hint('flip');
  if (n === 4) b.hint('loop');
}

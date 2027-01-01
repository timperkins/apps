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

const SKY = 42;
/** Bouncy clouds, a rainbow, and a long dive back down. Starts at the top of a tube. */
function clouds(b: Builder, d: number) {
  b.sky((c) => {
    c.as('cloud').flat(8).check().flat(16);
    for (let i = 0; i < 4; i++) c.gap(11 + d, i % 2 ? -0.5 : 0.5, { into: 'cloud', coins: 3, high: 4 }).flat(15);
    c.gap(10, 0, { into: 'rainbow' }).flat(10).hill(3.5, 28, 13).coins(4).flat(4).boost().flat(8).bend(22, 14).flat(0.5);
  });
  b.gap(44, 7 - b.height, { coins: 8, high: 8, land: 26 }).flat(44).coins(4);
}
/** The sea floor. Starts and ends in a tube. */
function seafloor(b: Builder, d: number, r: () => number) {
  b.as('seabed').flat(26).swim(4.4 - d, r()).flat(28).coins(4);
  b.gap(13 + d * 3, 0, { into: 'seabed', coins: 4, high: 3.5 }).flat(22).biter(3.2, r()).flat(24);
  if (d > 0.3) b.swim(4 - d, r()).flat(26);
}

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

  // big stunts
  blast: (b, _, r) => { b.flat(18).blast().flat(2.5).gap(42, step(b, r, 1.5), { land: 20 }).flat(24).coins(4); },
  cannon: (b, _, r) => { b.flat(16).cannon().gap(53, step(b, r, 1.5), { land: 20 }).flat(26).coins(4); },
  crash: (b) => { b.flat(12).crates().flat(11).crates().flat(11).crates().flat(10); },
  crumble: (b, d) => { b.flat(14).gap(6 + d * 2, 0, { into: 'crumble' }).flat(38).coins(7).gap(6 + d * 2).flat(14); },
  triple: (b, d) => {
    b.flat(12);
    for (let i = 0; i < 3; i++) b.kick(20).gap(13 + d * 3, 0, { coins: 3, high: 4, land: 16 }).flat(7);
    b.flat(10);
  },
  bowl: (b, d) => {
    if (b.height < 11) b.climb(11.5 - b.height, 28);
    b.flat(6).bend(-30, 24).flat(3).bend(30, 14).as('ramp').bend(28, 14).flat(1).gap(17 + d * 5, 1, { coins: 6, high: 6, land: 20 }).flat(16);
  },
  cliff: (b, d) => {
    if (b.height < 12.5) b.climb(13 - b.height, 30);
    b.flat(6).crates().flat(10).kick(20).gap(19 + d * 4, 5 - b.height, { coins: 5, high: 6, land: 24 }).flat(18);
  },
  steps: (b, d) => {
    if (b.height < 11) b.climb(11.5 - b.height, 28);
    b.flat(10);
    for (let i = 0; i < 3; i++) b.gap(6 + d * 2, -2.1, { coins: 2, high: 1.5 }).flat(12);
    b.flat(6);
  },
  wave: (b) => { b.flat(6).hill(3.2, 30, 11).hill(3.2, 30, 11).hill(3.2, 30, 11).flat(10).coins(3); },

  // other worlds
  dive: (b, d, r) => {
    b.flat(14).dive((c) => {
      c.tube((t) => t.flat(6).climb(-12 - t.height, 46, 12).flat(8));
      seafloor(c, d, r);
      c.tube((t) => t.flat(6).climb(19, 50, 12).flat(8));
    });
    b.as('ground').flat(18);
  },
  sky: (b, d) => {
    b.flat(14).tube((t) => t.flat(6).climb(SKY - t.height, 64, 14).flat(8));
    clouds(b, d);
  },
  seasky: (b, d, r) => {
    b.flat(14).dive((c) => {
      c.tube((t) => t.flat(6).climb(-12 - t.height, 46, 12).flat(8));
      seafloor(c, d, r);
      c.tube((t) => t.flat(6).climb(SKY + 12, 64, 14).flat(8));
    });
    clouds(b, d);
  },

  // other ways to travel
  jet: (b, d, r) => { b.flat(16).jet(3 + Math.round(d * 2), r).flat(40); },
  lift: (b, d, r) => {
    b.flat(12).lift(15).flat(20).coins(4).crush(3.4 - d * 0.5, r()).flat(20).gap(18, 7 - b.height, { coins: 5, high: 3, land: 26 }).flat(24);
  },
  zip: (b) => {
    if (b.height < 11) b.climb(11.5 - b.height, 28);
    b.flat(24).zip(56, 6 - b.height).flat(24);
  },
  crush: (b, d, r) => { b.flat(22).crush(3.4 - d * 0.6, r()).flat(20).coins(3); },
  crushes: (b, d, r) => { const p = r(); b.flat(22).crush(3.4 - d * 0.5, p).flat(13).crush(3.4 - d * 0.5, p + 0.2).flat(13).crush(3.4 - d * 0.5, p + 0.4).flat(18); },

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
  M('First Ride', 'canyon', 'road hop leap crash blast jet'),
  M('Saw Valley', 'canyon', 'road saw triple zip cannon saw loop'),
  M('Shark Bay', 'ocean', 'wave hop shark crash dive blast'),
  M('Into the Tube', 'ocean', 'road cliff saw seasky hop'),
  M('Rolling Rock', 'canyon', 'crash leap boulder lift zip'),
  M('Jungle Jump', 'jungle', 'stones bite crumble zip blast bite jet'),
  M('Chomp River', 'jungle', 'road shark bite dive crumble cannon'),
  M('Snow Day', 'snow', 'wave big crash crush bowl sky'),
  M('Ice Pipes', 'snow', 'cliff tubehop crush jet blast dive'),
  M('Timber!', 'sawmill', 'crash saws lift cannon crushes triple'),

  M('Double Loop', 'canyon', 'road big saw loops zip sky'),
  M('Shark Hop', 'ocean', 'shark stones seasky sharks jet'),
  M('Worm Road', 'canyon', 'bite wave lift crumble blast zip bites'),
  M('Temple Run-Up', 'jungle', 'stones boulder crumble crushes sky'),
  M('Swing Time', 'sawmill', 'crash swing triple crush swing cannon jet'),
  M('City Lights', 'city', 'boost leap lift saws jet cliff big'),
  M('Rooftop Rush', 'city', 'stones steps lift zip crumble sky'),
  M('Frozen Fangs', 'snow', 'shark bite dive cannon crushes wave'),
  M('Lava Leap', 'volcano', 'road fire triple jet fire blast zip'),
  M('Hot Rocks', 'volcano', 'fire crumble boulder crush cannon jet'),

  M('Swamp Snacks', 'swamp', 'bite crumble dive blast bites lift'),
  M('Low Gravity', 'moon', 'wave leap sky cannon crush bowl'),
  M('Moon Worms', 'moon', 'bite big blast jet lift triple'),
  M('Saw Factory', 'sawmill', 'saws high crushes cannon pops zip row'),
  M('Slide Rule', 'sawmill', 'slide triple lift crash slide jet swing'),
  M('Coral Pipes', 'ocean', 'tubehop seasky sharks cannon dive'),
  M('Neon Loops', 'city', 'loops blast zip crushes jet bigloop'),
  M('Avalanche', 'snow', 'bowl boulders cannon lift sky'),
  M('Big Teeth', 'jungle', 'feast dive blast zip bites triple'),
  M('Ring of Fire', 'volcano', 'fires jet crush cannon fires lift big'),

  M('Gator Gulch', 'swamp', 'sharks dive blast sawgap feast jet'),
  M('Thunder Road', 'storm', 'boost swing sky crumble crushes saws'),
  M('Night Shift', 'city', 'pops lift swings jet sandwich zip'),
  M('The Drain', 'ocean', 'shark drain seasky saws dive big'),
  M('Canyon Crusher', 'canyon', 'crushes boulders zip blast triple lift'),
  M('Crater Jump', 'moon', 'spring cannon jet sky sawgap bites'),
  M('Blade Bridge', 'sawmill', 'bladebridge lift swings crumble zip crushes'),
  M('Hungry Jungle', 'jungle', 'feast dive blast feast jet sharks'),
  M('Magma Pipes', 'volcano', 'fires drain crumble jet crushes cannon zip'),
  M('Blizzard', 'snow', 'swings seasky bowl slide crushes big'),

  M('Monster Marsh', 'swamp', 'feast boulders dive cannon feast zip'),
  M('Skyscraper Saws', 'city', 'sandwich lift steps jet swings sky pops'),
  M('Shark Storm', 'storm', 'sharks dive blast sharks jet feast'),
  M('Dark Side', 'moon', 'pops crumble jet cannon crushes sky'),
  M('Inferno', 'volcano', 'fires boulders jet blast fires lift zip'),
  M('Buzz Buzz', 'sawmill', 'row sandwich lift crushes sawgap jet bladebridge'),
  M('Deep Trouble', 'ocean', 'sharks seasky feast blast dive sawgap'),
  M('Lightning Loops', 'storm', 'loops sawgap sky bigloop swings jet'),
  M('Boulder Alley', 'storm', 'crushes boulders zip jet boulders feast'),
  M('The Craziest Map', 'storm', 'sawgap seasky cannon crushes boulders jet lift swings zip dive loops sky big'),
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
    if (i === 0) hintFor(b, name);
    PIECES[name](b, d, r);
    if (n % 2 === 1 && n < list.length - 1 || name.startsWith('boulder')) b.check();
  });
  return b.end();
}
const HINT: Record<string, string> = { road: 'go', hop: 'jump', leap: 'flip', blast: 'blast' };
function hintFor(b: Builder, piece: string) { if (HINT[piece]) b.hint(HINT[piece]); }

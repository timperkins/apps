// The Endless Library's word magic, and the Unwritten Book. A spell is a sentence you write yourself: a describing
// word, a thing and a punctuation mark ("A Flaming Whale!"). Story folk teach you their words when you free them,
// and monsters can carry a describing word too: beat one and your next spell gets that word on top.
// No DOM and no three.js here, like data.ts.
import type { AreaId } from './data';

// ---------- describing words ----------
/** cd, dmg and size multiply the spell's. */
export interface Adj { name: string; icon: string; color: string; about: string; cd: number; dmg: number; size: number }
export const ADJS: Adj[] = [
  { name: 'Flaming', icon: '🔥', color: '#ff7a2a', about: 'Sets monsters on fire', cd: 1, dmg: 1, size: 1 },
  { name: 'Bouncy', icon: '🏀', color: '#ff6fb4', about: 'Bounces on to another monster', cd: 1.1, dmg: 0.9, size: 1 },
  { name: 'Frozen', icon: '❄️', color: '#7ad8ff', about: 'Freezes monsters for a moment', cd: 1.1, dmg: 0.9, size: 1 },
  { name: 'Giant', icon: '🐘', color: '#b06aff', about: 'Much bigger, and hits harder', cd: 1.3, dmg: 1.35, size: 1.55 },
  { name: 'Golden', icon: '🪙', color: '#ffd23a', about: 'Knocks ink out of everything it hits', cd: 1, dmg: 1, size: 1 },
  { name: 'Speedy', icon: '⚡', color: '#ffe66a', about: 'Ready again almost twice as fast', cd: 0.55, dmg: 0.85, size: 1 },
  { name: 'Magnetic', icon: '🧲', color: '#e0443c', about: 'Pulls monsters in', cd: 1.1, dmg: 1, size: 1.1 },
  { name: 'Friendly', icon: '💚', color: '#5ad88a', about: 'Also heals every hero close to it', cd: 1.1, dmg: 0.9, size: 1 },
];

// ---------- things ----------
export interface Noun { name: string; icon: string; about: string; dmg: number; r: number; cd: number }
export const NOUNS: Noun[] = [
  { name: 'Piano', icon: '🎹', about: 'Falls on a monster and knocks it silly', dmg: 170, r: 2.8, cd: 8 },
  { name: 'Ducks', icon: '🦆', about: 'Four rubber ducks waddle off and go pop', dmg: 55, r: 1.9, cd: 9 },
  { name: 'Whale', icon: '🐋', about: 'A huge belly flop. Everything nearby feels it', dmg: 230, r: 5.2, cd: 14 },
  { name: 'Bees', icon: '🐝', about: 'A swarm that chases monsters around', dmg: 15, r: 1.7, cd: 10 },
  { name: 'Cannon', icon: '💣', about: 'Stands where you put it and shoots', dmg: 20, r: 1.4, cd: 13 },
  { name: 'Dragon', icon: '🐉', about: 'Zooms straight ahead through everything', dmg: 170, r: 2.2, cd: 9 },
  { name: 'Storm', icon: '⛈️', about: 'A cloud that throws lightning', dmg: 23, r: 7, cd: 12 },
  { name: 'Pancakes', icon: '🥞', about: 'Monsters run to eat them. Heroes get healed', dmg: 110, r: 3.2, cd: 13 },
];

// ---------- punctuation ----------
export const MARKS: { name: string; sign: string; about: string; from: string }[] = [
  { name: 'Full stop', sign: '.', about: 'A plain sentence', from: '' },
  { name: 'Exclamation mark', sign: '!', about: 'Louder! Half as much damage again', from: 'Beat Big Bristle in Dustwater Gulch' },
  { name: 'Dots', sign: '…', about: 'The spell echoes a moment later', from: 'Beat Hoarfang in the Frostspire Tales' },
  { name: 'And sign', sign: ' &', about: 'A second thing you know comes along', from: 'Beat Old Mossjaw in the Verdant Deep' },
  { name: 'Question mark', sign: '?', about: 'Adds a surprise describing word every time', from: 'Finish the Untitled Book' },
  { name: 'Star', sign: '*', about: 'Every monster it beats makes the next one ready sooner', from: 'Beat a villain in the Unwritten Book' },
];

/** What a hero knows is one number: bits 0-7 describing words, 8-15 things, 16-21 marks. */
export const adjBit = (i: number) => 1 << i;
export const nounBit = (i: number) => 1 << (8 + i);
export const markBit = (i: number) => 1 << (16 + i);
export const START_VOCAB = adjBit(0) | adjBit(1) | nounBit(0) | nounBit(1) | markBit(0);
export const ALL_VOCAB = 0x3fffff;

/** The word each of the story folk teaches you. */
export const FOLK_WORD: Record<string, number> = {
  dot: nounBit(4), bolt: adjBit(6), cinder: nounBit(5),
  aldous: adjBit(3), brindle: nounBit(7), wren: adjBit(2),
  marina: nounBit(2), juniper: nounBit(6), gus: adjBit(7),
  crumbs: adjBit(4), tilly: adjBit(5), queenie: nounBit(3),
};
export const BOSS_MARK: Record<number, number> = { 20: markBit(1), 21: markBit(2), 22: markBit(3), 23: markBit(4) };

/** The name of one word (one bit). */
export function wordName(bit: number): string {
  for (let i = 0; i < 8; i++) {
    if (bit === adjBit(i)) return `${ADJS[i].icon} ${ADJS[i].name}`;
    if (bit === nounBit(i)) return `${NOUNS[i].icon} ${NOUNS[i].name}`;
  }
  const m = MARKS.findIndex((_, i) => bit === markBit(i));
  return m >= 0 ? `“${MARKS[m].sign.trim()}” ${MARKS[m].name}` : '';
}

/** What someone who already freed these folk and saved these chapters (bits 1, 2, 4, 8) should know. */
export function vocabFor(chapters: number, folk: string[]): number {
  let v = START_VOCAB;
  const learn = (...who: string[]) => { for (const w of who) v |= FOLK_WORD[w] ?? 0; };
  learn(...folk);
  if (chapters & 1) { learn('dot', 'bolt', 'cinder'); v |= BOSS_MARK[20]; }
  if (chapters & 2) { learn('aldous', 'brindle', 'wren'); v |= BOSS_MARK[21]; }
  if (chapters & 4) { learn('marina', 'juniper', 'gus'); v |= BOSS_MARK[22]; }
  if (chapters & 8) v |= BOSS_MARK[23];
  return v;
}

export const spellName = (adj: number, noun: number, mark: number, extra = -1) =>
  `${extra >= 0 && extra !== adj ? `${ADJS[extra].name} ` : ''}${ADJS[adj].name} ${NOUNS[noun].name}${mark ? MARKS[mark].sign : ''}`;
export const spellCd = (adj: number, noun: number) => NOUNS[noun].cd * ADJS[adj].cd;

/** The describing word each monster can't stand: it does double. */
export const WEAK: Record<number, number> = {
  2: 0, 3: 6, 4: 0, 5: 0, 6: 2, 7: 2, 8: 4, 9: 0, 10: 2, 11: 6, 12: 0, 13: 6,
  20: 0, 21: 0, 22: 2, 23: 7, 24: 0, 25: 7,
};

/** Describing words monsters can have (everything but Magnetic). */
export const ELITE_WORDS = [0, 1, 2, 3, 4, 5, 7];
export const ELITE_ABOUT = ['bursts into fire when beaten', 'leaps about', 'leaves ice when beaten', 'is huge', 'is full of ink and runs away', 'is super fast', 'heals its friends', 'heals its friends'];

// ---------- rewriting a boss ----------
/** A boss starts writing its own ending twice. Collect the letters and your word happens instead. */
export type Fix = 'sleep' | 'ouch' | 'feast' | 'small';
export const FIXES: { word: string; fix: Fix; says: string }[] = [
  { word: 'NAP', fix: 'sleep', says: 'is having a nap!' },
  { word: 'HUG', fix: 'small', says: 'got a hug, and feels much less angry!' },
  { word: 'OW', fix: 'ouch', says: 'stubbed its toe!' },
  { word: 'OOPS', fix: 'ouch', says: 'fell flat on its face!' },
  { word: 'CAKE', fix: 'feast', says: 'has to share its cake with everyone!' },
  { word: 'TINY', fix: 'small', says: 'feels very small!' },
  { word: 'DREAM', fix: 'sleep', says: 'is dreaming of sheep!' },
  { word: 'PARTY', fix: 'feast', says: 'has to throw a party for you!' },
  { word: 'TICKLE', fix: 'ouch', says: 'is laughing so hard it hurts!' },
];

// ---------- the Unwritten Book ----------
export type Quest = 'rescue' | 'letters' | 'color' | 'cart' | 'boss';
export interface Card { place: AreaId; quest: Quest; trouble: number; ch: number }
export const QUESTS: Record<Quest, { icon: string; says: string; goal: string }> = {
  rescue: { icon: '🥚', says: 'opened every paper cocoon', goal: 'Beat the guards and open the cocoons' },
  letters: { icon: '🔤', says: 'found the missing letters', goal: 'Find the missing letters' },
  color: { icon: '🎨', says: 'painted the color back', goal: 'Stand in the grey circles to paint them. Keep monsters out!' },
  cart: { icon: '🛒', says: 'took the story cart home', goal: 'Stay close to the story cart. It only rolls when you are near' },
  boss: { icon: '👑', says: 'met the villain', goal: 'Beat the villain!' },
};
export const PLACES: { id: AreaId; says: string; icon: string }[] = [
  { id: 'gulch', says: 'in a dusty desert', icon: '🌵' },
  { id: 'frost', says: 'in a snowy kingdom', icon: '❄️' },
  { id: 'jungle', says: 'in a wild jungle', icon: '🌿' },
  { id: 'candy', says: 'in a land of cake', icon: '🍰' },
  { id: 'moon', says: 'on the paper moon', icon: '🌙' },
];
export const VILLAINS = [20, 21, 22, 24, 25];
export const LOST_WORDS = ['PIRATE', 'ROCKET', 'BANANA', 'COOKIE', 'WIZARD', 'CASTLE', 'FRIEND', 'DRAGON', 'MONKEY', 'PICKLE'];
export const unHp = (ch: number) => 1.2 + (ch - 1) * 0.3;
export const unDmg = (ch: number) => 1.3 + (ch - 1) * 0.14;
/** Every third chapter has a villain. */
export const isBossChapter = (ch: number) => ch % 3 === 0;
export const cardText = (c: Card) => {
  const p = PLACES.find((q) => q.id === c.place)!;
  return `On page ${c.ch}, ${p.says}, our heroes ${QUESTS[c.quest].says}, but the monsters were ${ADJS[c.trouble].name}.`;
};

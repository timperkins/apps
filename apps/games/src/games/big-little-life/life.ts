// One life: how old they are, what they're like, what has happened and what can happen next. No DOM in here, so
// scripts/life-check.ts can live hundreds of lives in a second.
import { HAIR_COLORS, SKINS, type Character, DEFAULT_CHARACTER } from '../../hub/character';
import { ENDINGS, EVENTS, FUNS, JOBS, KID_NAMES, NAMES, PEOPLE, PET_NAMES, STAGES, type Ending, type Ev, type Opt, type Out, type Stat } from './data';

export interface Memory { age: number; id: string; title: string; choice: string; out: string; photo?: string }
export interface Kid { name: string; look: Character }
export interface Life {
  v: 1; name: string; look: Character; stage: number; beat: number; age: number;
  st: Record<Stat, number>; money: number; flags: Record<string, 1>;
  open: string[]; used: string[]; log: Memory[]; funs: string[]; pals: Record<string, number>;
  pet: string; ride: string; job: string; partner: string; kids: Kid[];
  hair: string; hairColor: string; outfit: Partial<Character>;
  /** 'story' while living, 'party' for the last get-together, 'over' once the scrapbook has been shown. */
  phase: 'story' | 'party' | 'over'; gen: number; x: number; z: number; best?: number;
}

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function randomBaby(): { name: string; look: Character } {
  const hair = pick(['short', 'spiky', 'curly', 'wavy', 'ponytail', 'afro', 'long']);
  return { name: pick(NAMES), look: { ...DEFAULT_CHARACTER, skin: pick(SKINS.slice(0, 6)), hair, hairColor: pick(HAIR_COLORS.slice(0, 4)), shirt: pick(['tee', 'stripes', 'hoodie']), shirtColor: pick(['#e0443c', '#f08a3a', '#f0c43a', '#2fbfb0', '#3c7be0', '#9a5ae0', '#ff7eb6']), pantsColor: pick(['#2c3e66', '#8a5a2b', '#3cb85a', '#3a3f4a']) } };
}

export function newLife(name: string, look: Character, from?: Life): Life {
  const L: Life = {
    v: 1, name, look, stage: 0, beat: 0, age: 0, st: { h: 20, s: 8, b: 8, k: 8 }, money: 10, flags: {},
    open: [], used: [], log: [], funs: [], pals: {}, pet: '', ride: '', job: '', partner: '', kids: [],
    hair: look.hair, hairColor: look.hairColor, outfit: {}, phase: 'story', gen: 1, x: -25, z: -12,
  };
  if (from) {
    // the next one in the family grows up in the town their parent changed
    L.gen = from.gen + 1;
    for (const f of TOWN_FLAGS) if (from.flags[f]) L.flags[f] = 1;
  }
  fill(L);
  return L;
}
/** Choices that change the town for good, and stay for the next one in the family. */
export const TOWN_FLAGS = ['house-yellow', 'house-rainbow', 'house-castle', 'house-garden', 'treehouse', 'trampoline', 'lemonade', 'wooddino', 'sandcastle', 'mural', 'pinkpond', 'chocofountain', 'hallslide', 'lighthouse', 'cowstatue', 'pumpkin', 'dino', 'moonflag', 'cropcircle', 'raccoongang', 'cowhat'];

export const event = (id: string) => EVENTS.find((e) => e.id === id)!;
export const sub = (L: Life, s: string) => s
  .replaceAll('{n}', L.name)
  .replaceAll('{petkind}', L.pet || 'goldfish')
  .replaceAll('{pet}', L.pet ? PET_NAMES[L.pet] : 'the goldfish');

function fits(L: Life, e: Ev) {
  if (e.stage !== L.stage || L.used.includes(e.id) || L.open.includes(e.id)) return false;
  return !e.if || e.if.split(' ').every((f) => (f[0] === '!' ? !L.flags[f.slice(1)] : L.flags[f]));
}

/** Keeps up to 3 things to do on the map: what has to happen and what follows from earlier choices first. */
export function fill(L: Life) {
  if (L.phase !== 'story') { L.open = []; return; }
  const left = STAGES[L.stage].beats - L.beat;
  const want = Math.min(3, left);
  while (L.open.length < want) {
    const can = EVENTS.filter((e) => fits(L, e));
    if (!can.length) break;
    const spots = new Set(L.open.map((i) => event(i).at));
    const first = can.filter((e) => e.must || (e.if && !e.if.startsWith('!')));
    const free = (a: Ev[]) => { const f = a.filter((e) => !spots.has(e.at)); return f.length ? f : a; };
    L.open.push(pick(free(first.length ? first : can)).id);
  }
  // what must happen always gets its turn before the stage runs out
  const musts = EVENTS.filter((e) => fits(L, e) && e.must);
  for (const m of musts) {
    if (L.open.filter((i) => event(i).must).length >= left) break;
    const i = L.open.findIndex((id) => !event(id).must);
    if (i >= 0 && left <= L.open.length) L.open[i] = m.id;
  }
}

export function canPick(L: Life, op: Opt) {
  if (!op.need) return true;
  const n = Number(op.need.slice(1));
  return op.need[0] === 'm' ? L.money >= n : L.st[op.need[0] as Stat] >= n;
}
export const chanceOf = (L: Life, op: Opt, lucky = false) => (!op.risk ? 1 : lucky ? 1 : clamp(0.6 + (L.st[op.risk.stat] - op.risk.hard) / 60, 0.25, 0.95));

export interface Change { k: Stat | 'm'; n: number }
/** kind: nothing goes down but money. */
export function apply(L: Life, e: string, rich = false, kind = false): Change[] {
  const out: Change[] = [];
  for (const p of e.split(' ')) {
    const m = /^([hsbkm])([+-]\d+)$/.exec(p);
    if (!m) continue;
    const k = m[1] as Change['k'];
    let n = Number(m[2]);
    if (k === 'm') { if (rich && n > 0) n *= 5; const before = L.money; L.money = Math.max(0, L.money + n); n = L.money - before; }
    else if (kind && n < 0) continue;
    else { const before = L.st[k]; L.st[k] = clamp(before + (n > 0 ? n * 0.95 * (1 - before / 125) : n), 0, 100); n = Math.round(L.st[k]) - Math.round(before); }
    if (n) out.push({ k, n });
  }
  return out;
}

export interface Result { out: Out; changes: Change[]; won: boolean | null; stageUp: boolean; done: boolean }

function special(L: Life, cmd: string) {
  const [k, v] = [cmd.slice(0, cmd.indexOf(':')), cmd.slice(cmd.indexOf(':') + 1)];
  if (k === 'pet') L.pet = v;
  else if (k === 'ride') L.ride = v;
  else if (k === 'job') { L.job = v; L.flags[`job-${v}`] = 1; L.outfit = { ...JOBS[v].look }; }
  else if (k === 'partner') L.partner = v;
  else if (k === 'hair') L.hair = v;
  else if (k === 'haircolor') L.hairColor = v;
  else if (k === 'hat') { L.outfit.hat = v; L.outfit.hatColor = '#f0c43a'; }
  else if (k === 'pals') { const [who, n] = v.split('+'); befriend(L, who, Number(n)); }
  else if (k === 'kids') {
    const names = KID_NAMES.filter((n) => n !== L.name).sort(() => Math.random() - 0.5);
    for (let i = 0; i < Number(v); i++) {
      const b = randomBaby();
      L.kids.push({ name: names[i], look: { ...b.look, skin: L.partner && i % 2 ? '#c68a5a' : L.look.skin, hairColor: i % 2 ? b.look.hairColor : L.look.hairColor } });
    }
  } else if (k === 'outfit') {
    if (v === 'bright') L.outfit = { shirt: pick(['tee', 'stripes', 'hoodie']), shirtColor: pick(['#ff7eb6', '#f0c43a', '#2fbfb0', '#f08a3a']), pantsColor: pick(['#3c7be0', '#9a5ae0', '#3cb85a']) };
    if (v === 'fancy') L.outfit = { shirt: 'suit', shirtColor: pick(['#2c3e66', '#1a1a1a', '#9a5ae0']), pantsColor: '#1a1a1a', necklace: 'bowtie' };
    if (v === 'hat') { L.outfit.hat = pick(['party', 'pirate', 'cowboy', 'top', 'crown', 'beanie'].filter((h) => h !== L.outfit.hat)); L.outfit.hatColor = pick(['#e0443c', '#f0c43a', '#3cb85a', '#ff7eb6']); }
    if (v === 'cape') { L.outfit.cape = L.outfit.cape === 'long' ? 'cape' : 'long'; L.outfit.capeColor = pick(['#e0443c', '#9a5ae0', '#3c7be0']); }
  }
}

export function befriend(L: Life, who: string, n: number) { L.pals[who] = Math.min(5, (L.pals[who] ?? 0) + n); }
export const palCount = (L: Life) => Object.values(L.pals).filter((v) => v >= 3).length;

/** Runs a choice's effects: what it does to them, its flags and whether a risky one went well. */
export function take(L: Life, op: Opt, opts: { lucky?: boolean; rich?: boolean; kind?: boolean } = {}): { out: Out; changes: Change[]; won: boolean | null } {
  const won = op.risk ? Math.random() < chanceOf(L, op, opts.lucky) : null;
  const out: Out = won === false ? op.risk!.lose : op;
  const changes = apply(L, out.e, opts.rich, opts.kind);
  const flags = won === false ? op.risk!.lose.f : op.f;
  for (const f of flags?.split(' ') ?? []) L.flags[f] = 1;
  if (won !== false) for (const c of op.do?.split(' ') ?? []) special(L, c);
  return { out, changes, won };
}

/** Picks choice `i` of an event and moves life on: a few years pass, and maybe a whole new stage starts. */
export function choose(L: Life, id: string, i: number, opts: { lucky?: boolean; rich?: boolean; kind?: boolean } = {}): Result {
  const e = event(id), op = e.opts[i];
  const r = take(L, op, opts);
  const S = STAGES[L.stage];
  L.log.push({ age: Math.floor(L.age), id, title: e.title, choice: op.t, out: sub(L, r.out.out) });
  L.used.push(id);
  L.open = L.open.filter((x) => x !== id);
  L.beat++;
  if (L.job && L.stage >= 3 && L.stage < 5) L.money += 25;
  L.age = S.from + ((S.to - S.from) * L.beat) / S.beats;
  const stageUp = L.beat >= S.beats || (fill(L), !L.open.length);
  let done = false;
  if (stageUp) {
    if (L.stage === STAGES.length - 1) { L.phase = 'party'; L.age = 90; L.open = []; done = true; }
    else { L.stage++; L.beat = 0; L.age = STAGES[L.stage].from; L.open = []; fill(L); }
  }
  return { ...r, stageUp: stageUp && !done, done };
}

/** How they look now: their own hair, today's clothes, and silver hair in the end. */
export function lookNow(L: Life): Character {
  const c: Character = { ...L.look, hair: L.hair, hairColor: L.hairColor, ...L.outfit };
  if (L.stage === 0) { c.hair = L.hair === 'none' ? 'none' : 'short'; c.pants = 'shorts'; c.pantsColor = '#ffffff'; }
  if (L.stage === 5) c.hairColor = '#d8d8d8';
  return c;
}
export function personLook(L: Life, id: string): Character {
  const p = PEOPLE.find((q) => q.id === id)!;
  const c: Character = { ...DEFAULT_CHARACTER, ...p.look };
  if (L.stage === 5 || (L.stage === 4 && !p.peer)) c.hairColor = '#d8d8d8';
  if (p.peer && L.stage <= 1) { c.pants = 'shorts'; c.necklace = 'none'; }
  return c;
}
export const personScale = (L: Life, id: string) => (PEOPLE.find((q) => q.id === id)!.peer ? STAGES[Math.max(1, L.stage)].scale * 0.98 : 1.22);

/** The title their life ends with: one you haven't collected yet if any fits, the rarest first. */
export function ending(L: Life, have: readonly string[] = []): Ending {
  const l = { flags: L.flags, st: L.st, money: L.money, job: L.job, kids: L.kids.length, pals: palCount(L), funs: L.funs.length };
  const fit = ENDINGS.filter((e) => e.when(l));
  return fit.find((e) => !have.includes(e.id)) ?? fit[0];
}

/** A little thing around town: the first time it goes in the collection and pays a bit; after that it's just fun. */
export function tryFun(L: Life, id: string, op?: Opt, opts: { rich?: boolean; kind?: boolean } = {}): { text: string; fx: string; changes: Change[]; fresh: boolean } {
  const f = FUNS.find((q) => q.id === id)!;
  const fresh = !L.funs.includes(id);
  if (fresh) L.funs.push(id);
  if (op) {
    for (const c of op.do?.split(' ') ?? []) special(L, c);
    return { text: op.out, fx: op.fx, changes: fresh ? apply(L, op.e, opts.rich, opts.kind) : [], fresh };
  }
  return { text: pick(f.out!), fx: f.fx!, changes: fresh ? apply(L, f.e!, opts.rich, opts.kind) : [], fresh };
}

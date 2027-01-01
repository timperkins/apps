// Rewriting bosses letter by letter, and the Unwritten Book: a story that never ends, where the team picks every
// next page (a place, something to do and what's wrong with the monsters). Runs on the host, part of sim.ts.
import { AREAS, BURST, ENEMIES, type AreaId } from './data';
import { DIST, type E, type Host } from './sim';
import { CART, LETTER, WELL, type Thing } from './magic';
import { collide, heightAt } from './world';
import {
  ADJS, ALL_VOCAB, ELITE_WORDS, FIXES, LOST_WORDS, NOUNS, PLACES, QUESTS, VILLAINS, adjBit, cardText, isBossChapter, markBit, nounBit, unDmg, unHp,
  type Card, type Quest,
} from './words';

const any = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

/** A way for the cart through these places, round everything that stands in it (a flood fill over a coarse grid). */
export function cartPath(area: AreaId, stops: [number, number][]): [number, number][] {
  const G = 1.5, N = Math.ceil(AREAS[area].radius / G), W = 2 * N + 1;
  const free = (i: number) => {
    const at = { x: ((i % W) - N) * G, z: (Math.floor(i / W) - N) * G }, was = { ...at };
    collide(area, at, 1.4);
    return DIST(at.x, at.z, was.x, was.z) < 0.01;
  };
  const cell = ([x, z]: [number, number]) => {
    const pos = { x, z };
    for (let r = 0; r < 12; r += 0.5) for (let k = 0; k < 8; k++) {
      pos.x = x + Math.sin(k * 0.785) * r; pos.z = z + Math.cos(k * 0.785) * r;
      const i = (Math.round(pos.z / G) + N) * W + Math.round(pos.x / G) + N;
      if (free(i)) return i;
    }
    return N * W + N;
  };
  const out: [number, number][] = [];
  for (let s = 1; s < stops.length; s++) {
    // from the end back to the start, so the way comes out in order
    const from = cell(stops[s]), to = cell(stops[s - 1]);
    const back = new Map<number, number>([[from, -1]]);
    let edge = [from];
    while (edge.length && !back.has(to)) {
      const next: number[] = [];
      for (const i of edge) for (const j of [1, -1, W, -W, W + 1, W - 1, 1 - W, -W - 1]) {
        const n = i + j;
        if (n < 0 || n >= W * W || back.has(n) || !free(n)) continue;
        back.set(n, i); next.push(n);
      }
      edge = next;
    }
    for (let i = back.has(to) ? to : -1; i >= 0; i = back.get(i)!) out.push([((i % W) - N) * G, (Math.floor(i / W) - N) * G]);
  }
  return out;
}

export class Pages {
  /** The boss rewriting itself: which FIXES word is being collected. */
  private fix = -1;
  private card: Card | null = null;
  private tries = 0;
  private wave = 0;
  private waves = 0;
  private path: [number, number][] = [];
  private leg = 0;
  private nextAt = 0;
  constructor(private h: Host) {}

  clear() { this.fix = -1; this.card = null; this.h.state.letters = ''; this.h.state.cards = []; this.h.state.quest = ''; }

  // ---------- letters ----------
  private spread(word: string, x: number, z: number, r0: number, r1: number) {
    const a = this.h.state.area, turn = Math.random() * 6.28;
    [...word].forEach((c, i) => {
      let pos = { x, z };
      for (let n = 0; n < 20; n++) {
        const ang = turn + ((i + Math.random() * 0.5) / word.length) * Math.PI * 2, d = r0 + Math.random() * (r1 - r0);
        pos = { x: x + Math.sin(ang) * d, z: z + Math.cos(ang) * d };
        const was = { ...pos };
        collide(a, pos, 1);
        if (DIST(was.x, was.z, pos.x, pos.z) < 0.01 && DIST(pos.x, pos.z, AREAS[a].spawn[0], AREAS[a].spawn[1]) > 9) break;
      }
      this.h.magic.add(LETTER, pos.x, pos.z, { data: c.charCodeAt(0), size: i });
    });
    this.show(word);
  }
  private word = '';
  private show(word: string) {
    this.word = word;
    const left = new Set([...this.h.magic.things.values()].filter((t) => t.k === LETTER).map((t) => t.size));
    this.h.state.letters = [...word].map((c, i) => (left.has(i) ? '_' : c)).join('');
    this.h.touch();
  }
  private pickLetters() {
    const h = this.h;
    for (const t of [...h.magic.things.values()]) {
      if (t.k !== LETTER) continue;
      const p = [...h.players.values()].find((q) => !q.dead && DIST(q.x, q.z, t.x, t.z) < 1.9);
      if (!p) continue;
      h.magic.things.delete(t.id);
      h.fx('letter', t.x, t.y + 1.2, t.z, { c: p.id, s: String.fromCharCode(t.data) });
      this.show(this.word);
    }
    return this.word !== '' && !h.state.letters.includes('_');
  }

  // ---------- a boss writes its own ending ----------
  /** Called while a boss fights: at two thirds and one third of its health it hides behind its own words. */
  bossWrites(e: E) {
    const h = this.h, frac = e.hp / e.max;
    if (this.fix >= 0 || (e.wrote ?? 0) >= 2 || frac > ((e.wrote ?? 0) === 0 ? 0.67 : 0.34)) return;
    e.wrote = (e.wrote ?? 0) + 1;
    const n = h.players.size, max = n === 1 ? 3 : n < 4 ? 4 : 6, min = n === 1 ? 2 : n < 4 ? 3 : 4;
    const pool = FIXES.map((_, i) => i).filter((i) => FIXES[i].word.length >= min && FIXES[i].word.length <= max);
    this.fix = any(pool);
    e.flag = 1; e.writing = true; e.move = ''; e.dashUntil = 0; e.burnT = 0;
    this.spread(FIXES[this.fix].word, e.x, e.z, h.rad(e) + 5, h.rad(e) + 11);
    h.msg(`${ENEMIES[e.k].name} is writing its own ending! Nothing can hurt it. Collect the glowing letters and write yours!`, true);
    h.fx('boom', e.x, e.y, e.z, { r: h.rad(e) + 3, s: 'ink' });
    const kinds = AREAS[h.state.area].guards.length ? AREAS[h.state.area].guards : AREAS[h.state.area].roam;
    for (let i = 0; i < 2 + n; i++) {
      const ang = (i / (2 + n)) * 6.28;
      h.spawnEnemy(kinds[i % kinds.length], e.x + Math.sin(ang) * 7, e.z + Math.cos(ang) * 7, 11);
    }
  }
  private bossFixed() {
    const h = this.h, f = FIXES[this.fix];
    this.fix = -1; this.word = ''; h.state.letters = '';
    const e = h.enemies.get(h.state.boss);
    h.touch();
    if (!e) return;
    e.flag = 0; e.writing = false;
    const now = h.now();
    e.nextAt = now + 2;
    h.fx('fixed', e.x, e.y + 2, e.z, { s: `${f.word}!` });
    h.msg(`${f.word}! ${ENEMIES[e.k].name} ${f.says}`, true);
    h.state.story.push(`But our heroes wrote ${f.word}, and the villain ${f.says}`);
    if (f.fix === 'sleep') { e.sleep = now + 6; e.nextAt = now + 7; }
    else if (f.fix === 'small') { e.weak = now + 25; e.nextAt = now + 3; }
    else if (f.fix === 'feast') for (const p of h.players.values()) { p.hp = p.max; p.burst = BURST.fill; p.dirty = true; }
    else h.hurtEnemy(e, e.max * 0.09, null);
  }

  // ---------- the Unwritten Book ----------
  /** After the first blanks: start on page 1, or skip to just after the last villain you beat. */
  open() {
    const h = this.h, best = h.world.page;
    if (best >= 3) {
      const at = Math.floor(best / 3) * 3 + 1;
      const starts = [1, ...(at > 4 ? [Math.floor(at / 6) * 3 + 1] : []), at];
      this.offer([...new Set(starts)].map((ch) => this.deal(ch)));
    } else this.begin({ ...this.deal(1), quest: 'rescue', place: h.state.area });
  }

  private deal(ch: number, not: Card[] = []): Card {
    const last = this.card;
    const places = PLACES.map((p) => p.id).filter((id) => !not.some((c) => c.place === id) && (PLACES.length - not.length < 2 || id !== last?.place));
    const quests: Quest[] = isBossChapter(ch) ? ['boss'] : (['rescue', 'letters', 'color', 'cart'] as Quest[]).filter((q) => !not.some((c) => c.quest === q) && q !== last?.quest);
    const words = ELITE_WORDS.filter((w) => !not.some((c) => c.trouble === w));
    return { place: any(places), quest: any(quests), trouble: any(words), ch };
  }

  private offer(cards: Card[]) {
    const h = this.h, s = h.state;
    s.cards = cards; s.phase = 'cards'; s.endAt = 0; s.quest = '';
    s.votes = cards.map(() => 0);
    s.sudden = []; s.sVotes = [];
    for (const p of h.players.values()) p.vote = -1;
    h.touch();
  }
  cardsTick() {
    const h = this.h, s = h.state;
    if (!s.endAt || h.now() < s.endAt) return;
    this.tries = 0;
    this.begin(s.cards[h.winner()]);
  }

  private begin(c: Card) {
    const h = this.h, s = h.state;
    h.arrive(c.place, 'unwritten', true, c.quest === 'rescue');
    this.card = c;
    s.un = c.ch; s.quest = c.quest; s.trouble = c.trouble; s.cards = []; s.phase = 'explore';
    const easy = 0.85 ** this.tries;
    h.hpMul = unHp(c.ch) * easy; h.dmgMul = unDmg(c.ch) * easy;
    if (!this.tries) { s.story.push(cardText(c)); if (s.story.length > 9) s.story.splice(4, 1); }
    h.msg(`Page ${c.ch}! ${QUESTS[c.quest].goal}. The monsters are ${ADJS[c.trouble].icon} ${ADJS[c.trouble].name}.`, true);
    const a = AREAS[c.place];
    this.waves = 0; this.wave = h.now() + 6; this.word = '';
    if (c.quest === 'letters') {
      this.spread(any(LOST_WORDS), 0, -4, 14, a.radius - 14);
      const kinds = a.guards;
      let i = 0;
      for (const t of [...h.magic.things.values()]) for (let k = 0; k < 2 + Math.floor(h.players.size / 2); k++) h.spawnEnemy(kinds[i++ % kinds.length], t.x + Math.random() * 5 - 2.5, t.z + Math.random() * 5 - 2.5, 12);
    } else if (c.quest === 'color') {
      for (const r of a.rescues) h.magic.add(WELL, r.x, r.z, { size: 4.5 });
    } else if (c.quest === 'cart') {
      const [r0, r1] = a.rescues;
      this.path = cartPath(c.place, [[0, 32], [r0.x * 0.6, r0.z + 6], [r1.x * 0.55, r1.z - 6], a.bossAt!]);
      this.leg = 1;
      h.magic.add(CART, this.path[0][0], this.path[0][1], { yaw: Math.PI });
    } else if (c.quest === 'boss') h.callBoss(any(VILLAINS), 3);
    h.touch();
  }

  /** The page is finished: everyone gets ink (and sometimes a word), and picks the next one. */
  done() {
    const h = this.h, s = h.state, ch = s.un;
    if (!this.card || s.phase === 'cards') return;
    s.quest = '';
    for (const e of [...h.enemies.values()]) { h.fx('ko', e.x, e.y + 0.5, e.z, { r: e.k }); h.enemies.delete(e.id); }
    h.warns = []; h.magic.clear(); s.letters = ''; this.word = ''; this.fix = -1;
    if (ch > h.world.page) { h.world.page = ch; h.worldDirty = true; }
    s.best = h.world.page;
    const ink = 25 + 9 * ch + (isBossChapter(ch) ? 60 : 0);
    for (const p of h.players.values()) {
      h.give(p, ink);
      p.hp = p.max; p.dirty = true;
      if (isBossChapter(ch)) h.learn(p, markBit(5));
      if (isBossChapter(ch) || ch % 3 === 1) this.teach(p.id);
    }
    h.all({ t: 'page', ch, ink });
    this.nextAt = h.now() + 2.5;
    s.phase = 'cleared';
    h.touch();
  }
  /** A describing word or a thing this hero doesn't know yet. */
  teach(id: number) {
    const p = this.h.players.get(id)!;
    if ((p.vocab & ALL_VOCAB) === ALL_VOCAB) return;
    const left = [...ADJS.map((_, i) => adjBit(i)), ...NOUNS.map((_, i) => nounBit(i))].filter((b) => !(p.vocab & b));
    if (left.length) this.h.learn(p, any(left));
  }

  /** Everyone was paper at the same time: the page starts over, a little easier. */
  private torn() {
    this.tries++;
    const c = this.card!;
    this.h.msg('The page tore! Try it again: the monsters are a little weaker now.', true);
    this.begin(c);
  }

  tick(dt: number) {
    const h = this.h, s = h.state, now = h.now();
    if (this.fix >= 0) { if (!h.enemies.has(s.boss)) { this.fix = -1; s.letters = ''; } else if (this.pickLetters()) this.bossFixed(); }
    if (!s.un || !this.card) return;
    if (s.phase === 'cleared') {
      if (now > this.nextAt) { const a = this.deal(s.un + 1); const b = this.deal(s.un + 1, [a]); this.offer([a, b, this.deal(s.un + 1, [a, b])]); }
      return;
    }
    if (s.phase !== 'explore' && s.phase !== 'boss') return;
    if (h.players.size && [...h.players.values()].every((p) => p.dead)) { this.torn(); return; }
    if (s.quest === 'letters' && this.pickLetters()) { this.done(); return; }
    if (s.quest === 'color') this.wells(dt, now);
    else if (s.quest === 'cart') this.cart(dt, now);
  }

  private guard(x: number, z: number, n: number, d: number) {
    const h = this.h, kinds = AREAS[h.state.area].guards;
    if (h.enemies.size > 26) return;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + Math.random(); h.spawnEnemy(kinds[(i + this.waves) % kinds.length], x + Math.sin(a) * d, z + Math.cos(a) * d, 12); }
    this.waves++;
  }

  private wells(dt: number, now: number) {
    const h = this.h;
    const wells = [...h.magic.things.values()].filter((t): t is Thing => t.k === WELL);
    for (const w of wells) {
      if (w.data >= 100) continue;
      const n = [...h.players.values()].filter((p) => !p.dead && DIST(p.x, p.z, w.x, w.z) < w.size).length;
      if (!n) continue;
      if (!w.landed) { w.landed = true; w.nextAt = now + 7; this.guard(w.x, w.z, Math.min(9, 3 + h.players.size), 9); }
      else if (now > w.nextAt) { w.nextAt = now + 7; this.guard(w.x, w.z, Math.min(6, 2 + Math.ceil(h.players.size / 2)), 10); }
      const messy = [...h.enemies.values()].some((e) => DIST(e.x, e.z, w.x, w.z) < w.size && e.sleep < now);
      w.data = Math.min(100, w.data + dt * (messy ? 1.5 : 8) * (1 + 0.35 * (n - 1)));
      if (w.data >= 100) { h.fx('burst', w.x, w.y + 0.3, w.z, { r: 7 }); h.msg('🎨 The color is back!'); }
    }
    if (wells.every((w) => w.data >= 100)) this.done();
  }

  private cart(dt: number, now: number) {
    const h = this.h, a = h.state.area as AreaId;
    const c = [...h.magic.things.values()].find((t) => t.k === CART);
    if (!c) return;
    const near = [...h.players.values()].filter((p) => !p.dead && DIST(p.x, p.z, c.x, c.z) < 7).length;
    if (now > this.wave) { this.wave = now + 8; this.guard(c.x, c.z, Math.min(8, 2 + h.players.size), 11); }
    if (!near) return;
    const blocked = [...h.enemies.values()].some((e) => DIST(e.x, e.z, c.x, c.z) < 2.6 + h.rad(e));
    let go = (blocked ? 0.8 : 2.5) * (1 + 0.15 * (near - 1)) * dt;
    while (go > 0) {
      if (this.leg >= this.path.length) { h.fx('fixed', c.x, c.y + 2, c.z, { s: 'HOME!' }); this.done(); return; }
      const [tx, tz] = this.path[this.leg], d = DIST(tx, tz, c.x, c.z);
      if (d <= go) { c.x = tx; c.z = tz; go -= d; this.leg++; continue; }
      const turn = Math.atan2(tx - c.x, tz - c.z) - c.yaw;
      c.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 4);
      c.x += ((tx - c.x) / d) * go; c.z += ((tz - c.z) / d) * go;
      go = 0;
    }
    c.y = heightAt(a, c.x, c.z);
    c.data = Math.min(99, (100 * this.leg) / this.path.length);
  }
}

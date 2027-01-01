// Word spells and everything else that stands around in a story without being a monster: falling pianos, waddling
// ducks, letters to collect, grey circles to paint and the story cart. Runs on the host, part of sim.ts.
import { AREAS, ENEMIES } from './data';
import { DIST, type E, type Host, type P } from './sim';
import { collide, heightAt } from './world';
import { ADJS, MARKS, NOUNS, WEAK, adjBit, markBit, nounBit, spellCd } from './words';

/** Kinds of thing: 0-7 are the spell nouns (see NOUNS). */
export const DUCK = 1, LETTER = 20, WELL = 21, CART = 22;
export interface Thing {
  id: number; k: number; x: number; y: number; z: number; yaw: number;
  adjs: number[]; size: number; power: number; owner: number; star: boolean;
  born: number; until: number; nextAt: number; landed: boolean; bounces: number;
  hit: Set<number>;
  /** a letter's character code, or how painted a circle is (0-100), or how far the cart got (0-100) */
  data: number;
}
/** Snapshot stride for things. */
export const TH = 9;

/** How long after the words are said a piano or a whale lands. */
const FALL = [0.7, 0, 1.0, 0, 0.3, 0, 0, 0.4];
const LAST = [0.5, 9, 0.6, 7, 11, 1.1, 8, 7];

export class Magic {
  things = new Map<number, Thing>();
  private queue: { at: number; go: () => void }[] = [];
  constructor(private h: Host) {}

  clear() { this.things.clear(); this.queue = []; }

  add(k: number, x: number, z: number, more: Partial<Thing> = {}): Thing {
    const now = this.h.now();
    const t: Thing = {
      id: this.h.newId(), k, x, z, y: heightAt(this.h.state.area, x, z), yaw: 0, adjs: [], size: 1, power: 1, owner: -1, star: false,
      born: now, until: Infinity, nextAt: now, landed: false, bounces: 0, hit: new Set(), data: 0, ...more,
    };
    this.things.set(t.id, t);
    return t;
  }

  // ---------- saying a spell ----------
  cast(p: P, dx: number, dz: number) {
    const h = this.h, now = h.now(), s = h.state;
    if (p.dead || p.riding || now < p.spellAt - 0.05 || (s.phase !== 'explore' && s.phase !== 'boss')) return;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const adjs = [p.adj];
    if (p.stolen >= 0 && !adjs.includes(p.stolen)) adjs.push(p.stolen);
    if (p.mark === 4) {
      const more = ADJS.map((_, i) => i).filter((i) => !adjs.includes(i));
      adjs.push(more[Math.floor(Math.random() * more.length)]);
    }
    p.stolen = -1;
    const cd = spellCd(p.adj, p.noun);
    p.spellAt = now + cd; p.spellCd = cd; p.swing++; p.dirty = true;
    const power = (1 + 0.32 * Math.max(p.sword, p.splash)) * (p.mark === 1 ? 1.5 : 1);
    const at = this.aim(p, dx, dz);
    const yaw = Math.atan2(dx, dz);
    const say = `${adjs.map((a) => ADJS[a].name).join(' ')} ${NOUNS[p.noun].name}${MARKS[p.mark].sign}`;
    h.fx('spell', p.x, p.y + 2.1, p.z, { c: p.id, s: say, r: p.noun });
    this.summon(p, p.noun, adjs, at.x, at.z, yaw, power);
    if (p.mark === 2) this.queue.push({ at: now + 2.2, go: () => { const q = p.dead ? at : this.aim(p, dx, dz); this.summon(p, p.noun, adjs, q.x, q.z, yaw, power * 0.5); } });
    if (p.mark === 3) {
      const known = NOUNS.map((_, i) => i).filter((i) => i !== p.noun && p.vocab & nounBit(i));
      const n = known[Math.floor(Math.random() * known.length)];
      if (n !== undefined) this.queue.push({ at: now + 0.5, go: () => this.summon(p, n, adjs, at.x, at.z, yaw, power * 0.6) });
    }
  }

  /** The monster you're looking at, or a spot in front of you. */
  private aim(p: P, dx: number, dz: number) {
    let best: E | null = null, score = 0.55;
    for (const e of this.h.enemies.values()) {
      if (e.flag === 1) continue;
      const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez);
      if (d > 20) continue;
      const front = d < 1.5 ? 1 : (ex * dx + ez * dz) / d;
      const sc = front - d * 0.012;
      if (front > 0.55 && sc > score) { best = e; score = sc; }
    }
    if (best) return { x: best.x, z: best.z };
    const pos = { x: p.x + dx * 6, z: p.z + dz * 6 };
    collide(this.h.state.area, pos, 0.5);
    return pos;
  }

  private summon(p: P, noun: number, adjs: number[], x: number, z: number, yaw: number, power: number, bounces = adjs.includes(1) ? 1 : 0) {
    const now = this.h.now();
    let size = 1;
    for (const a of adjs) { size *= ADJS[a].size; power *= ADJS[a].dmg; }
    const base = { adjs, size, power, owner: p.id, star: p.mark === 5, yaw, bounces, until: now + FALL[noun] + LAST[noun] };
    if (noun === DUCK) {
      for (let i = 0; i < 4; i++) {
        const a = yaw + (i - 1.5) * 0.7;
        this.add(DUCK, p.x + Math.sin(a) * 1.6, p.z + Math.cos(a) * 1.6, { ...base, yaw: a, adjs: [...adjs] });
      }
    } else if (noun === 5) this.add(noun, p.x + Math.sin(yaw) * 1.5, p.z + Math.cos(yaw) * 1.5, base);
    else if (noun === 3) this.add(noun, p.x, p.z, base);
    else this.add(noun, x, z, base);
  }

  // ---------- hitting things ----------
  private strike(t: Thing, e: E, dmg: number) {
    const h = this.h;
    const by = h.players.get(t.owner) ?? null;
    const boss = ENEMIES[e.k]?.brain === 'boss';
    const weak = t.adjs.includes(WEAK[e.k] ?? -1);
    if (weak && !t.hit.has(-e.id)) { t.hit.add(-e.id); h.fx('word', e.x, e.y + 2.6, e.z, { s: 'DOUBLE!' }); }
    const now = h.now();
    if (t.adjs.includes(0)) { e.burnT = now + 3; e.burn = Math.max(e.burnT > now ? e.burn : 0, 9 * t.power); e.burnBy = t.owner; }
    if (t.adjs.includes(2) && now > e.noFreeze) {
      if (boss) { e.nextAt = Math.max(e.nextAt ?? 0, now + 1.2); e.noFreeze = now + 6; } else { e.freeze = now + 2.2; e.noFreeze = now + 4; }
    }
    if (t.adjs.includes(4) && !t.hit.has(1e7 + e.id) && t.hit.size < 40) { t.hit.add(1e7 + e.id); h.drop(e.x + Math.random() - 0.5, e.z + Math.random() - 0.5, 0, boss ? 8 : 4); }
    const alive = h.enemies.has(e.id);
    h.hurtEnemy(e, dmg * t.power * (weak ? 2 : 1), by, 'word');
    if (alive && !h.enemies.has(e.id) && t.star && by) { by.spellAt -= 1.6; by.dirty = true; }
  }

  private blast(t: Thing, r: number, dmg: number, stun = 0) {
    const h = this.h;
    let n = 0;
    for (const e of [...h.enemies.values()]) {
      if (e.flag === 1 || DIST(e.x, e.z, t.x, t.z) > r + h.rad(e)) continue;
      n++;
      if (t.adjs.includes(6) && ENEMIES[e.k]?.brain !== 'boss' && ENEMIES[e.k]?.speed) this.pull(t, e, 3);
      if (stun && ENEMIES[e.k]?.brain !== 'boss') e.sleep = Math.max(e.sleep, h.now() + stun);
      this.strike(t, e, dmg);
    }
    return n;
  }
  private pull(t: Thing, e: E, by: number) {
    const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz);
    if (d < 0.8) return;
    const k = Math.min(by, d - 0.8) / d;
    e.x += dx * k; e.z += dz * k;
  }
  private heal(x: number, z: number, r: number, hp: number) {
    for (const q of this.h.players.values()) {
      if (q.dead || q.hp >= q.max || DIST(q.x, q.z, x, z) > r) continue;
      q.hp = Math.min(q.max, q.hp + hp);
      this.h.fx('heal', q.x, q.y + 1, q.z, { c: q.id });
    }
  }
  private closest(x: number, z: number, r: number, not = -1) {
    let best: E | null = null, bd = r;
    for (const e of this.h.enemies.values()) {
      if (e.flag === 1 || e.id === not) continue;
      const d = DIST(e.x, e.z, x, z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ---------- every frame ----------
  tick(dt: number) {
    const h = this.h, now = h.now();
    for (const q of this.queue.filter((x) => now >= x.at)) q.go();
    this.queue = this.queue.filter((x) => now < x.at);
    for (const t of [...this.things.values()]) {
      if (t.k >= LETTER) continue; // letters, circles and the cart belong to the story (see pages.ts)
      this.spell(t, dt, now);
      if (now > t.until) this.end(t);
    }
  }

  /** A bouncy spell hops to one more monster. */
  private end(t: Thing) {
    this.things.delete(t.id);
    const p = this.h.players.get(t.owner);
    if (t.bounces <= 0 || !p) return;
    const e = this.closest(t.x, t.z, 16);
    if (!e) return;
    const now = this.h.now();
    this.add(t.k, t.k === 5 || t.k === DUCK || t.k === 3 ? t.x : e.x, t.k === 5 || t.k === DUCK || t.k === 3 ? t.z : e.z, {
      adjs: t.adjs, size: t.size, power: t.power * 0.7, owner: t.owner, star: t.star, bounces: t.bounces - 1,
      yaw: Math.atan2(e.x - t.x, e.z - t.z), until: now + FALL[t.k] + LAST[t.k] * 0.6,
    });
  }

  private spell(t: Thing, dt: number, now: number) {
    const h = this.h, n = NOUNS[t.k], a = h.state.area, r = n.r * t.size;
    const friendly = t.adjs.includes(7);
    if (!t.landed && now >= t.born + FALL[t.k]) {
      t.landed = true;
      if (t.k === 0 || t.k === 2) {
        h.fx('boom', t.x, t.y, t.z, { r, s: t.k === 2 ? 'whale' : 'piano' });
        this.blast(t, r, n.dmg, t.k === 0 ? 2 : 0.6);
      }
      if (friendly) this.heal(t.x, t.z, Math.max(6, r), 25);
      if (t.k === 7) { h.fx('boom', t.x, t.y, t.z, { r, s: 'ink' }); this.heal(t.x, t.z, 5 * t.size, 20); }
    }
    if (!t.landed) return;
    const pulse = (gap: number) => { if (now < t.nextAt) return false; t.nextAt = now + gap; return true; };
    switch (t.k) {
      case DUCK: {
        const e = this.closest(t.x, t.z, 18);
        if (e) {
          const dx = e.x - t.x, dz = e.z - t.z, d = Math.hypot(dx, dz) || 1;
          t.yaw = Math.atan2(dx, dz);
          t.x += (dx / d) * 7 * dt; t.z += (dz / d) * 7 * dt;
          if (d < h.rad(e) + 0.7) {
            h.fx('boom', t.x, t.y, t.z, { r, s: 'duck' });
            this.blast(t, r, n.dmg);
            if (friendly) this.heal(t.x, t.z, 6, 10);
            t.until = 0;
            return;
          }
        }
        this.settle(t, a);
        break;
      }
      case 3: {
        const e = this.closest(t.x, t.z, 22);
        const tx = e ? e.x : h.players.get(t.owner)?.x ?? t.x, tz = e ? e.z : h.players.get(t.owner)?.z ?? t.z;
        const d = DIST(t.x, t.z, tx, tz);
        if (d > 0.3) { const k = Math.min(1, (8.5 * dt) / d); t.x += (tx - t.x) * k; t.z += (tz - t.z) * k; }
        t.y = heightAt(a, t.x, t.z);
        if (pulse(0.35)) { this.blast(t, r, n.dmg); if (friendly) this.heal(t.x, t.z, 5, 4); }
        break;
      }
      case 4: {
        const e = this.closest(t.x, t.z, 20);
        if (e) t.yaw = Math.atan2(e.x - t.x, e.z - t.z);
        if (e && pulse(0.6)) {
          h.fx('shoot', t.x, t.y + 1.2, t.z, { c: -1 });
          h.fx('zap', e.x, e.y + 0.8, e.z, { r: t.id, s: 'ball' });
          this.strike(t, e, n.dmg);
          if (t.adjs.includes(6)) this.pull(t, e, 1.5);
          if (friendly) this.heal(t.x, t.z, 6, 4);
        }
        break;
      }
      case 5: {
        t.x += Math.sin(t.yaw) * 17 * dt; t.z += Math.cos(t.yaw) * 17 * dt;
        t.y = heightAt(a, t.x, t.z);
        for (const e of [...h.enemies.values()]) {
          if (e.flag === 1 || t.hit.has(e.id) || DIST(e.x, e.z, t.x, t.z) > r + h.rad(e)) continue;
          t.hit.add(e.id);
          this.strike(t, e, n.dmg);
        }
        if (friendly && pulse(0.4)) this.heal(t.x, t.z, 5, 10);
        if (Math.hypot(t.x, t.z) > AREAS[a].radius) t.until = 0;
        break;
      }
      case 6:
        if (pulse(0.5)) {
          const near = [...h.enemies.values()].filter((e) => e.flag !== 1 && DIST(e.x, e.z, t.x, t.z) < r + h.rad(e));
          const e = near[Math.floor(Math.random() * near.length)];
          if (e) {
            h.fx('zap', e.x, e.y + 0.5, e.z, { r: t.id, s: 'bolt' });
            if (t.adjs.includes(6)) for (const q of near) if (ENEMIES[q.k]?.brain !== 'boss' && ENEMIES[q.k]?.speed) this.pull(t, q, 0.8);
            this.strike(t, e, n.dmg);
          } else {
            const far = this.closest(t.x, t.z, 18);
            if (far) { t.x += (far.x - t.x) * 0.3; t.z += (far.z - t.z) * 0.3; }
          }
          if (friendly) this.heal(t.x, t.z, r, 4);
        }
        break;
      case 7:
        if (pulse(1)) this.heal(t.x, t.z, 4 * t.size, friendly ? 14 : 7);
        if (now > t.until - 0.06 && !t.hit.has(0)) { t.hit.add(0); h.fx('boom', t.x, t.y, t.z, { r, s: 'duck' }); this.blast(t, r, n.dmg); }
        break;
    }
  }

  private settle(t: Thing, a: Host['state']['area']) {
    const pos = { x: t.x, z: t.z };
    collide(a, pos, 0.4);
    t.x = pos.x; t.z = pos.z; t.y = heightAt(a, t.x, t.z);
  }

  /** Pancakes a monster would rather eat than fight you. */
  snackNear(x: number, z: number) {
    for (const t of this.things.values()) if (t.k === 7 && t.landed && DIST(t.x, t.z, x, z) < 11) return t;
    return null;
  }

  /** Burning monsters. */
  burn(e: E, dt: number) {
    if (this.h.now() > e.burnT || e.flag === 1) return;
    e.burnAcc += e.burn * dt;
    if (e.burnAcc < Math.max(4, e.burn * 0.5)) return;
    const d = e.burnAcc;
    e.burnAcc = 0;
    this.h.hurtEnemy(e, d, this.h.players.get(e.burnBy) ?? null, 'word');
  }

  /** Is this a spell this hero can write? */
  pick(p: P, adj: number, noun: number, mark: number) {
    if (!(p.vocab & adjBit(adj)) || !(p.vocab & nounBit(noun)) || !(p.vocab & markBit(mark))) return;
    p.adj = adj; p.noun = noun; p.mark = mark; p.dirty = true;
  }

  snapshot(): number[] {
    const out: number[] = [], now = this.h.now();
    const r = (v: number) => Math.round(v * 100);
    for (const t of this.things.values()) {
      let adjs = 0;
      for (const a of t.adjs) adjs |= 1 << a;
      const fall = t.k < 8 && !t.landed ? Math.max(0, (t.born + FALL[t.k] - now) / FALL[t.k]) : 0;
      out.push(t.id, t.k, r(t.x), r(t.y), r(t.z), r(t.yaw), adjs, r(t.size), t.k >= LETTER ? Math.round(t.data) : r(fall));
    }
    return out;
  }
}

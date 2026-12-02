import { describe, expect, it } from 'vitest';
import { TECH } from '../v2/tech';
import { MAPS } from '../v2/maps';
import { toWorld } from '../v2/stack';
import type { Troops } from '../v2/mission';
import { CAMPAIGNS } from './missions';
import { Director, FOE, botLevel, scaleTroops, scaledSetup, type World, type WUnit, type WBuilding } from './director';
import { loadProgress, medalOf, recordWin, saveProgress, unlocked, type Store } from './progress';
import type { Action, Cond, Mission } from './types';

const all = CAMPAIGNS.flatMap((c) => c.missions);

// The side a unit kind belongs to, if only one side can make it.
const unitSide = (kind: string): number | undefined => {
  const sides = new Set(TECH.filter((t) => t.unit === kind).map((t) => t.side));
  return sides.size === 1 ? [...sides][0] : undefined;
};
const buildingSide = (kind: string): number | undefined => {
  const sides = new Set(TECH.filter((t) => t.building === kind).map((t) => t.side));
  return sides.size === 1 ? [...sides][0] : undefined;
};
const actions = (m: Mission): Action[] => (m.triggers ?? []).flatMap((t) => t.do);
const conds = (m: Mission): Cond[] => [...m.objectives.map((o) => o.when), ...(m.triggers ?? []).flatMap((t) => [t.when, ...(t.until ? [t.until] : [])]), ...(m.lose ?? [])];

describe('the missions', () => {
  it('each side has a campaign, numbered in order', () => {
    expect(CAMPAIGNS.map((c) => c.side).sort()).toEqual([0, 1]);
    for (const c of CAMPAIGNS) {
      expect(c.missions.length).toBeGreaterThan(0);
      // numbered 1, 2, 3... with at most two missions (a choice) at a step
      const ns = c.missions.map((m) => m.n);
      expect([...new Set(ns)]).toEqual(Array.from({ length: new Set(ns).size }, (_, i) => i + 1));
      for (const n of new Set(ns)) expect(ns.filter((x) => x === n).length).toBeLessThanOrEqual(2);
      for (const m of c.missions) expect(m.side).toBe(c.side);
    }
    expect(new Set(all.map((m) => m.id)).size).toBe(all.length);
  });

  for (const m of all)
    describe(`${m.id}: ${m.title}`, () => {
      const foe = m.side === 0 ? 1 : 0;

      it('uses a real map', () => {
        expect(MAPS.some((d) => d.id === m.map)).toBe(true);
      });

      it('only allows build items that exist for its side', () => {
        for (const id of m.setup.tech ?? []) {
          const t = TECH.find((x) => x.id === id);
          expect(t, id).toBeDefined();
          expect(t!.side === undefined || t!.side === m.side, id).toBe(true);
        }
      });

      it('gives each side its own units and buildings', () => {
        const mine: Troops = [...m.setup.start, ...actions(m).flatMap((a) => (a.a === 'reinforce' ? a.units : []))];
        const theirs: Troops = [...m.setup.foe.army, ...(m.setup.outposts ?? []).flatMap((o) => o.army), ...actions(m).flatMap((a) => (a.a === 'wave' ? a.units : []))];
        for (const [k] of mine) expect([undefined, m.side], k).toContain(unitSide(k));
        for (const [k] of theirs) expect([undefined, foe], k).toContain(unitSide(k));
        for (const k of m.setup.base ?? []) expect([undefined, m.side], k).toContain(buildingSide(k));
        for (const k of [...m.setup.foe.base, ...(m.setup.outposts ?? []).flatMap((o) => o.base)]) expect([undefined, foe], k).toContain(buildingSide(k));
      });

      it('names only objectives it has', () => {
        const ids = new Set(m.objectives.map((o) => o.id));
        expect(ids.size).toBe(m.objectives.length);
        for (const c of conds(m)) if (c.k === 'done') expect(ids.has(c.id), c.id).toBe(true);
        for (const a of actions(m)) if (a.a === 'show') expect(ids.has(a.id), a.id).toBe(true);
        // a hidden objective is shown by some trigger
        for (const o of m.objectives) if (o.hidden) expect(actions(m).some((a) => a.a === 'show' && a.id === o.id), o.id).toBe(true);
        expect(m.objectives.some((o) => !o.bonus)).toBe(true);
      });

      it('has a briefing and places on the map', () => {
        expect(m.briefing.length).toBeGreaterThan(0);
        const places = [m.setup.home, m.setup.enemy, ...(m.setup.outposts ?? []).map((o) => o.at), ...actions(m).flatMap((a) => ('at' in a ? [a.at] : []))];
        for (const p of places) if (p) for (const v of p) expect(v >= 0 && v <= 1).toBe(true);
      });
    });
});

describe('difficulty', () => {
  it('scales the enemy and the credits', () => {
    expect(scaleTroops([['levy', 10], ['brute', 1]], 'easy')).toEqual([['levy', 6], ['brute', 1]]);
    expect(scaleTroops([['levy', 10]], 'hard')).toEqual([['levy', 14]]);
    const m = all.find((x) => x.setup.credits > 0)!;
    expect(scaledSetup(m, 'easy').credits).toBeGreaterThan(m.setup.credits);
    expect(scaledSetup(m, 'normal')).toMatchObject({ credits: m.setup.credits });
  });
  it('moves the computer player a level', () => {
    const m = all.find((x) => x.bot?.level === 'easy')!;
    expect(botLevel(m, 'easy')).toBe('easy');
    expect(botLevel(m, 'hard')).toBe('normal');
    expect(botLevel(all.find((x) => !x.bot)!, 'hard')).toBeNull();
  });
});

// ---------- The director, on a stand-in world ----------

class FakeWorld implements World {
  me = 0;
  w = 1000;
  h = 500;
  units: WUnit[] = [];
  buildings: WBuilding[] = [];
  eco = [{ credits: 0 }, { credits: 0 }];
  orders: { f: number; c: string }[] = [];
  revealed = 0;
  private id = 1;
  // a world point at a fraction of the map
  at(u: number, v: number): [number, number] {
    return toWorld(u * this.w, v * this.h, 0);
  }
  unit(f: number, kind: string, u: number, v: number): WUnit {
    const [x, y] = this.at(u, v);
    const o: WUnit = { id: this.id++, f, kind, x, y, moving: false };
    this.units.push(o);
    return o;
  }
  building(f: number, kind: string, u: number, v: number): WBuilding {
    const [x, y] = this.at(u, v);
    const b: WBuilding = { id: this.id++, f, kind, x, y, rise: 1 };
    this.buildings.push(b);
    return b;
  }
  spawnNear(list: Troops, f: number, sx: number, sy: number): { id: number }[] {
    const out: WUnit[] = [];
    for (const [k, n] of list) for (let i = 0; i < n; i++) out.push(this.unit(f, k, sx / this.w, sy / this.h));
    return out;
  }
  revealAt(): void {
    this.revealed++;
  }
  exec(f: number, cmd: { c: string }): void {
    this.orders.push({ f, c: cmd.c });
  }
}

const base: Mission = {
  id: 't',
  side: 0,
  n: 1,
  title: 'Test',
  place: 'Here',
  briefing: ['Go.'],
  map: 'skirmish',
  setup: { start: [], credits: 0, foe: { base: [], army: [] } },
  objectives: [],
};

function run(d: Director, s: number): void {
  for (let t = 0; t < s; t += 0.25) d.update(0.25);
}

describe('the director', () => {
  it('wins when every objective is done, and not on bonus ones', () => {
    const w = new FakeWorld();
    w.unit(0, 'inf', 0.1, 0.1);
    const hq = w.building(FOE, 'yard', 0.8, 0.8);
    const m: Mission = {
      ...base,
      objectives: [
        { id: 'go', text: 'Go there', when: { k: 'reach', at: [0.5, 0.5] } },
        { id: 'kill', text: 'Destroy them', when: { k: 'destroyAll' } },
        { id: 'b', text: 'Bonus', when: { k: 'time', s: 9999 }, bonus: true },
      ],
    };
    const d = new Director(w, m, 'normal', 'Boss');
    let ended: boolean | null = null;
    d.onEnd = (won) => (ended = won);
    run(d, 2);
    expect(ended).toBeNull();
    w.units[0].x = w.at(0.5, 0.5)[0];
    w.units[0].y = w.at(0.5, 0.5)[1];
    run(d, 1);
    expect(d.objectives().find((o) => o.id === 'go')?.done).toBe(true);
    expect(ended).toBeNull();
    hq.dead = true;
    run(d, 1);
    expect(ended).toBe(true);
    expect(d.stats().razed).toBe(1);
    expect(d.stats().bonusOf).toBe(1);
  });

  it('loses when you have nothing left, or lose what you must keep', () => {
    const w = new FakeWorld();
    const u = w.unit(0, 'inf', 0.1, 0.1);
    w.building(FOE, 'yard', 0.8, 0.8);
    const m: Mission = { ...base, objectives: [{ id: 'kill', text: 'Destroy them', when: { k: 'destroyAll' } }] };
    const d = new Director(w, m, 'normal', 'Boss');
    let why = '';
    d.onEnd = (won, w2) => (why = won ? 'won' : w2);
    run(d, 1);
    u.dead = true;
    run(d, 1);
    expect(why).toMatch(/nothing left/);

    const w2 = new FakeWorld();
    w2.unit(0, 'inf', 0.1, 0.1);
    const yard = w2.building(0, 'yard', 0.2, 0.2);
    w2.building(FOE, 'yard', 0.8, 0.8);
    const d2 = new Director(w2, { ...m, lose: [{ k: 'lost', kinds: ['yard'] }] }, 'normal', 'Boss');
    let lost = false;
    d2.onEnd = (won) => (lost = !won);
    run(d2, 1);
    expect(lost).toBe(false);
    yard.dead = true;
    run(d2, 1);
    expect(lost).toBe(true);
  });

  it('fires triggers once (or every so often), shows hidden objectives and sends waves hunting', () => {
    const w = new FakeWorld();
    w.unit(0, 'inf', 0.1, 0.1);
    w.building(0, 'yard', 0.1, 0.1);
    w.building(FOE, 'yard', 0.8, 0.8);
    const m: Mission = {
      ...base,
      objectives: [
        { id: 'a', text: 'Wait', when: { k: 'time', s: 5 } },
        { id: 'b', text: 'Then this', when: { k: 'time', s: 999 }, hidden: true },
      ],
      triggers: [
        { when: { k: 'time', s: 1 }, do: [{ a: 'say', text: 'Hello' }, { a: 'credits', n: 500 }] },
        { when: { k: 'done', id: 'a' }, do: [{ a: 'show', id: 'b' }, { a: 'wave', units: [['levy', 5]], at: [0.6, 0.6], tag: 'w1' }] },
        { when: { k: 'time', s: 2 }, every: 2, until: { k: 'time', s: 7 }, do: [{ a: 'reveal', at: [0.5, 0.5] }] },
      ],
    };
    const d = new Director(w, m, 'normal', 'Boss');
    const said: string[] = [];
    d.onSay = (who, text) => said.push(`${who}:${text}`);
    run(d, 4);
    expect(said).toContain('Boss:Hello');
    expect(w.eco[0].credits).toBe(500);
    expect(d.objectives().map((o) => o.id)).toEqual(['a']);
    run(d, 2);
    expect(d.objectives().map((o) => o.id)).toEqual(['a', 'b']);
    expect(w.units.filter((u) => u.f === FOE)).toHaveLength(5);
    run(d, 4);
    expect(w.orders.filter((o) => o.f === FOE && o.c === 'attack').length).toBeGreaterThanOrEqual(5);
    expect(w.eco[0].credits).toBe(500); // (once only)
    // revealed at 2, 4 and 6 seconds, then no more
    expect(w.revealed).toBe(3);
    expect(d.test({ k: 'cleared', tag: 'w1' })).toBe(false);
    for (const u of w.units) if (u.f === FOE) u.dead = true;
    expect(d.test({ k: 'cleared', tag: 'w1' })).toBe(true);
  });

  it('counts enemy units destroyed by kind, and units a trigger sent somewhere', () => {
    const w = new FakeWorld();
    w.building(0, 'yard', 0.1, 0.1);
    w.building(FOE, 'yard', 0.8, 0.8);
    const subs = [w.unit(FOE, 'sub', 0.5, 0.9), w.unit(FOE, 'sub', 0.5, 0.95)];
    w.unit(FOE, 'levy', 0.7, 0.7).dead = false;
    const m: Mission = {
      ...base,
      objectives: [
        { id: 'subs', text: 'Sink 2 submarines', when: { k: 'killed', n: 2, kinds: ['sub'] } },
        { id: 'convoy', text: 'Get the convoy there', when: { k: 'reach', at: [0.9, 0.1], tag: 'convoy', n: 2 } },
      ],
      triggers: [{ when: { k: 'time', s: 1 }, do: [{ a: 'reinforce', units: [['hauler', 2]], at: [0.2, 0.1], tag: 'convoy' }] }],
    };
    const d = new Director(w, m, 'normal', 'Boss');
    run(d, 2);
    for (const u of subs) u.dead = true;
    run(d, 3);
    expect(d.objectives().find((o) => o.id === 'subs')?.done).toBe(true);
    // (other units of yours there don't count)
    w.unit(0, 'inf', 0.9, 0.1);
    w.unit(0, 'inf', 0.9, 0.1);
    run(d, 1);
    expect(d.objectives().find((o) => o.id === 'convoy')?.done).toBe(false);
    for (const u of w.units) if (u.kind === 'hauler') [u.x, u.y] = w.at(0.9, 0.1);
    run(d, 1);
    expect(d.ended).toBe(true);
  });

  it('counts a unit as lost only once it has been gone a while', () => {
    const w = new FakeWorld();
    w.building(0, 'yard', 0.1, 0.1);
    w.building(FOE, 'yard', 0.8, 0.8);
    const u = w.unit(0, 'inf', 0.1, 0.1);
    const d = new Director(w, { ...base, objectives: [{ id: 'x', text: 'x', when: { k: 'time', s: 999 } }] }, 'normal', 'Boss');
    run(d, 1);
    // into a transport and out again
    w.units.splice(w.units.indexOf(u), 1);
    run(d, 5);
    w.units.push(u);
    run(d, 30);
    expect(d.stats().lost).toBe(0);
    u.dead = true;
    run(d, 30);
    expect(d.stats().lost).toBe(1);
  });
});

describe('progress', () => {
  const mem = (): Store & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  };
  it('keeps wins, best times and the hardest difficulty', () => {
    const s = mem();
    let p = loadProgress(s);
    expect(p).toEqual({ missions: {}, difficulty: 'normal' });
    p = recordWin(p, 'c1', 300, 0, 'hard');
    p = recordWin(p, 'c1', 200, 1, 'easy');
    expect(p.missions.c1).toEqual({ won: true, best: 200, bonus: 1, difficulty: 'hard' });
    saveProgress(p, s);
    expect(loadProgress(s)).toEqual(p);
  });
  it('opens each mission once the one before is won', () => {
    const ids = [
      { id: 'c1', n: 1 },
      { id: 'c2', n: 2 },
      { id: 'c3', n: 3 },
    ];
    const p = recordWin(loadProgress(mem()), 'c1', 100, 0, 'normal');
    expect(unlocked(p, ids, 'c1')).toBe(true);
    expect(unlocked(p, ids, 'c2')).toBe(true);
    expect(unlocked(p, ids, 'c3')).toBe(false);
  });
  it('opens the next mission when either of a choice of two is won', () => {
    const ids = [
      { id: 'a', n: 1 },
      { id: 'b1', n: 2 },
      { id: 'b2', n: 2 },
      { id: 'c', n: 3 },
    ];
    let p = recordWin(loadProgress(mem()), 'a', 100, 0, 'normal');
    expect(unlocked(p, ids, 'b1') && unlocked(p, ids, 'b2')).toBe(true);
    expect(unlocked(p, ids, 'c')).toBe(false);
    p = recordWin(p, 'b2', 100, 0, 'normal');
    expect(unlocked(p, ids, 'c')).toBe(true);
  });
  it('gives a medal for the hardest difficulty won, and a star for every bonus', () => {
    expect(medalOf({ won: true, difficulty: 'easy', bonus: 0 }, 1)).toEqual({ metal: 'Bronze', star: false });
    expect(medalOf({ won: true, difficulty: 'hard', bonus: 2 }, 2)).toEqual({ metal: 'Gold', star: true });
    expect(medalOf({ won: true, difficulty: 'normal' }, 0)).toEqual({ metal: 'Silver', star: false });
  });
  it('shrugs off a broken save', () => {
    const s = mem();
    s.setItem('ra-campaign', '{nope');
    expect(loadProgress(s).missions).toEqual({});
  });
});

describe('voiced briefings', () => {
  it('has a read-aloud clip for every mission, and only those', async () => {
    const { readdirSync } = await import('node:fs');
    const dir = new URL('../../public/briefing/', import.meta.url).pathname;
    const files = readdirSync(dir).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort();
    expect(files).toEqual(CAMPAIGNS.flatMap((c) => c.missions.map((m) => m.id)).sort());
  });
});

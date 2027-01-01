import { describe, expect, it, vi } from 'vitest';
import { Game, IDLE, MAX_HEROES } from '../src/game';
import { GuestNet, HostNet, type Link, type Room } from '../src/net';

/** Two ends of a connection, without a network. Everything is copied like it would be on the way over. */
function wire(): [Link, Link] {
  const make = () => ({ msg: [] as ((d: unknown) => void)[], close: [] as (() => void)[] });
  const a = make();
  const b = make();
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    [...a.close, ...b.close].forEach((f) => f());
  };
  const end = (me: typeof a, other: typeof a): Link => ({
    send: (d: unknown) => open && other.msg.forEach((f) => f(JSON.parse(JSON.stringify(d)))),
    onMessage: (f: (d: unknown) => void) => void me.msg.push(f),
    onClose: (f: () => void) => void me.close.push(f),
    close,
  });
  return [end(a, b), end(b, a)];
}

function table() {
  const g = new Game(null);
  let join!: (l: Link) => void;
  const host = new HostNet(g, { code: '1234', onLink: (f: (l: Link) => void) => void (join = f), close: () => {} } as unknown as Room);
  const add = () => {
    const [mine, theirs] = wire();
    const guest = new GuestNet(new Game(null), theirs);
    join(mine);
    return guest;
  };
  const step = (guests: GuestNet[], n: number, moves: Record<number, number> = {}) => {
    for (let i = 0; i < n; i++) {
      guests.forEach((q, k) => q.tick(0.03, moves[k] ? { ...IDLE, mx: moves[k], mag: 1 } : IDLE));
      g.update(0.03, host.inputs(IDLE));
      host.afterUpdate(0.03);
    }
  };
  return { g, host, add, step };
}

describe('4 players', () => {
  it('gives every friend their own robber, and everyone sees all four', () => {
    const { g, host, add, step } = table();
    const guests = [add(), add(), add()];
    expect(g.heroes.map((h) => h.id)).toEqual([0, 1, 2, 3]);
    expect(new Set(g.heroes.map((h) => h.player.shirt)).size).toBe(MAX_HEROES);
    step(guests, 5);
    guests.forEach((q, i) => {
      expect(q.g.cur.id).toBe(i + 1);
      expect(q.g.heroes.map((h) => h.id).sort()).toEqual([0, 1, 2, 3]);
    });
    expect(host.friends).toBe(3);
  });

  it("moves only the friend's own robber", () => {
    const { g, add, step } = table();
    const guests = [add(), add(), add()];
    step(guests, 3);
    const before = g.heroes.map((h) => ({ x: h.player.x, y: h.player.y }));
    step(guests, 15, { 1: -1 });
    const moved = g.heroes.map((h, i) => Math.hypot(h.player.x - before[i].x, h.player.y - before[i].y));
    expect(moved[2]).toBeGreaterThan(0.5);
    for (const i of [0, 1, 3]) expect(moved[i]).toBeLessThan(0.05);
  });

  it('says the game is full to a 5th player', () => {
    vi.useFakeTimers();
    const { g, add } = table();
    add();
    add();
    add();
    const fifth = add();
    let closed = false;
    fifth.onClose = () => (closed = true);
    vi.runAllTimers();
    vi.useRealTimers();
    expect(fifth.full).toBe(true);
    expect(closed).toBe(true);
    expect(g.heroes.length).toBe(4);
  });

  it('lets friends leave and come back while the rest play on', () => {
    const { g, host, add, step } = table();
    const [a, b, c] = [add(), add(), add()];
    step([a, b, c], 3);
    b.link.close();
    step([a, c], 5);
    expect(g.heroes.map((h) => h.id)).toEqual([0, 1, 3]);
    expect(a.g.heroes.map((h) => h.id).sort()).toEqual([0, 1, 3]);
    expect(c.g.cur.id).toBe(3);
    const d = add();
    step([a, c, d], 5);
    expect(d.g.cur.id).toBe(2);
    expect(host.friends).toBe(3);
    const x = g.heroes.find((h) => h.id === 2)!.player.x;
    const y3 = g.heroes.find((h) => h.id === 3)!.player.x;
    step([a, c, d], 15, { 2: -1 });
    expect(Math.abs(g.heroes.find((h) => h.id === 2)!.player.x - x)).toBeGreaterThan(0.5);
    expect(Math.abs(g.heroes.find((h) => h.id === 3)!.player.x - y3)).toBeLessThan(0.05);
  });
});

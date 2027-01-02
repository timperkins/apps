// Friends in the same lobby. Everybody who opens the same game tries the same room: the first one there opens it, the rest
// join. Only where people stand goes back and forth, and the host's strollers are the real ones, so everyone sees the
// same people. Without internet you're just there by yourself. The game makes its own room after the portal.
import { joinRoom, openRoom, type Host, type Link } from '../../games/coop/net';
import type { Character } from '../character';

const ROOM = 'HALL', MAX = 8, HZ = 10;
export interface Seen { id: number; name: string; look: Character; x: number; y: number; tx: number; ty: number }
export interface Stroller { id: number; name: string; seed: number; x: number; y: number }
interface Me { name: string; look: Character }
type Who = { id: number; name: string; look: Character };
type Msg =
  | { t: 'hi'; who: Me }
  | { t: 'you'; id: number }
  | { t: 'who'; list: Who[] }
  | { t: 'folk'; list: [number, string, number][] }
  | { t: 'at'; i?: number; x: number; y: number; f?: number[] }
  | { t: 'went'; i?: number; to: string }
  /** Somebody swings or throws: a friend (i), or a stroller (w). a: which way. */
  | { t: 'act'; i?: number; w?: number; x: number; y: number; a: number }
  /** Hearts left: a friend's (they say so themselves), or a stroller's (the host says so). */
  | { t: 'hp'; i?: number; w?: number; h: number };

const num = (v: unknown, max: number) => Math.max(0, Math.min(max, Number(v) || 0));
const clean = (w: Partial<Me>, was: Character): Me => {
  const look = { ...was } as unknown as Record<string, string>, from = (w.look ?? {}) as unknown as Record<string, unknown>;
  for (const k of Object.keys(look)) { const v = from[k]; if (typeof v === 'string' && /^[#\w-]{1,20}$/.test(v)) look[k] = v; }
  return { name: String(w.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Player', look: look as unknown as Character };
};

export class HallNet {
  friends = new Map<number, Seen>();
  /** The host's strollers when you aren't the host, otherwise null: your own are the real ones. */
  folk: Map<number, Stroller & { tx: number; ty: number }> | null = null;
  private links = new Map<number, Link>();
  private host: Host | null = null;
  private up: Link | null = null;
  private dead = false;
  private id = 0;
  private sent = 0;
  private told = '';
  /** Somebody else swings or throws, and somebody's hearts changed. A stroller's id is less than 0 (-1 - id). */
  onAct: (who: number, x: number, y: number, a: number) => void = () => {};
  onHp: (who: number, h: number) => void = () => {};

  constructor(private game: string, private me: Me, private mine: () => Stroller[], private say: (text: string) => void) { void this.start(); }
  private get prefix() { return `trom-hall-${this.game}-`; }

  private async start(n = 0): Promise<void> {
    if (this.dead || n > 3) return;
    try { this.join(await joinRoom(this.prefix, ROOM)); return; } catch { /* nobody is here yet */ }
    if (this.dead) return;
    try {
      const r = await openRoom(this.prefix, ROOM);
      if (this.dead) return r.close();
      // somebody opened it a moment before us: go to them
      if (r.code !== ROOM) { r.close(); return this.start(n + 1); }
      this.open(r);
    } catch { /* no internet */ }
  }

  private tell(m: Msg, not = -1) { for (const [id, l] of this.links) if (id !== not) l.send(m); }
  private roster(): Msg { return { t: 'who', list: [{ id: 0, ...this.me }, ...[...this.friends.values()].map(({ id, name, look }) => ({ id, name, look }))] }; }
  private folkMsg(): Msg { return { t: 'folk', list: this.mine().map((s) => [s.id, s.name, s.seed]) }; }

  private open(r: Host) {
    this.host = r;
    let next = 1;
    r.onLink((l) => {
      if (this.links.size >= MAX - 1) return l.close();
      const id = next++;
      this.links.set(id, l);
      l.send({ t: 'you', id } satisfies Msg);
      l.onMessage((raw) => {
        const m = raw as Msg;
        if (!m || this.links.get(id) !== l) return;
        if (m.t === 'hi' && !this.friends.has(id)) { this.add({ id, ...clean(m.who ?? {}, this.me.look) }); this.tell(this.roster()); l.send(this.folkMsg()); }
        else if (m.t === 'at') { this.move(id, m.x, m.y); for (const [j, x] of this.links) if (j !== id) x.sendFast({ t: 'at', i: id, x: num(m.x, 5000), y: num(m.y, 5000) } satisfies Msg); }
        else if (m.t === 'act') { const q: Msg = { t: 'act', i: id, x: num(m.x, 5000), y: num(m.y, 5000), a: Number(m.a) || 0 }; this.onAct(id, q.x, q.y, q.a); this.tell(q, id); }
        else if (m.t === 'hp') { const h = num(m.h, 9); this.onHp(id, h); this.tell({ t: 'hp', i: id, h }, id); }
        else if (m.t === 'went') { this.went(id, m.to); this.tell({ t: 'went', i: id, to: String(m.to).slice(0, 30) }, id); }
      });
      l.onClose(() => { if (this.links.get(id) !== l) return; this.links.delete(id); this.friends.delete(id); this.tell(this.roster()); });
    });
  }

  private join(l: Link) {
    if (this.dead) return l.close();
    this.up = l;
    l.onMessage((raw) => {
      const m = raw as Msg;
      if (!m || this.up !== l) return;
      if (m.t === 'you') { this.id = m.id; l.send({ t: 'hi', who: this.me } satisfies Msg); }
      else if (m.t === 'who' && Array.isArray(m.list)) {
        const ids = new Set(m.list.map((w) => w.id));
        for (const id of [...this.friends.keys()]) if (!ids.has(id)) this.friends.delete(id);
        for (const w of m.list.slice(0, MAX)) if (w.id !== this.id && !this.friends.has(w.id)) this.add({ id: w.id, ...clean(w, this.me.look) });
      } else if (m.t === 'folk' && Array.isArray(m.list)) {
        const was = this.folk;
        this.folk = new Map(m.list.slice(0, 40).map(([id, name, seed]) => [id, { x: -1, y: 0, tx: -1, ty: 0, ...was?.get(id), id, name: String(name).slice(0, 14), seed: num(seed, 1e6) }]));
      } else if (m.t === 'at') {
        this.move(m.i ?? 0, m.x, m.y);
        if (this.folk && Array.isArray(m.f)) for (let k = 0; k + 2 < m.f.length; k += 3) { const s = this.folk.get(m.f[k]); if (s) { s.tx = num(m.f[k + 1], 5000); s.ty = num(m.f[k + 2], 5000); if (s.x < 0) { s.x = s.tx; s.y = s.ty; } } }
      } else if (m.t === 'act') this.onAct(m.w != null ? -1 - num(m.w, 1e6) : m.i ?? 0, num(m.x, 5000), num(m.y, 5000), Number(m.a) || 0);
      else if (m.t === 'hp') this.onHp(m.w != null ? -1 - num(m.w, 1e6) : m.i ?? 0, num(m.h, 9));
      else if (m.t === 'went') this.went(m.i ?? 0, m.to);
    });
    l.onClose(() => {
      if (this.up !== l) return;
      this.up = null; this.folk = null; this.friends.clear();
      // the host went into the game: the ones still here meet again
      setTimeout(() => void this.start(), 300 + Math.random() * 1500);
    });
  }

  private add(w: Who) { this.friends.set(w.id, { ...w, x: -1, y: 0, tx: -1, ty: 0 }); this.say(`👋 ${w.name} is here!`); }
  private went(id: number, to: string) { const f = this.friends.get(id); if (f) this.say(`${f.name} went to ${String(to).slice(0, 30)}`); }
  private move(id: number, x: number, y: number) {
    const f = this.friends.get(id);
    if (!f) return;
    f.tx = num(x, 5000); f.ty = num(y, 5000);
    if (f.x < 0) { f.x = f.tx; f.y = f.ty; }
  }

  /** Every frame: says where you are, and slides everybody to where they said they are. */
  step(dt: number, x: number, y: number) {
    const k = 1 - Math.exp(-dt * 9), now = performance.now();
    for (const f of [...this.friends.values(), ...(this.folk?.values() ?? [])]) { f.x += (f.tx - f.x) * k; f.y += (f.ty - f.y) * k; }
    if (now - this.sent < 1000 / HZ || !(this.up || this.links.size)) return;
    this.sent = now;
    const at: Msg = { t: 'at', x: Math.round(x), y: Math.round(y) };
    if (this.up) return this.up.sendFast(at);
    const list = this.mine(), ids = list.map((s) => s.id).join();
    if (ids !== this.told) { this.told = ids; this.tell(this.folkMsg()); }
    at.f = list.flatMap((s) => [s.id, Math.round(s.x), Math.round(s.y)]);
    for (const l of this.links.values()) l.sendFast(at);
  }

  /** You (or, on the host, a stroller) swung or threw something. */
  act(x: number, y: number, a: number, w?: number) { const m: Msg = { t: 'act', x: Math.round(x), y: Math.round(y), a: Math.round(a * 100) / 100, ...(w != null ? { w } : {}) }; if (this.up) { if (w == null) this.up.send(m); } else this.tell(m); }
  hp(h: number, w?: number) { const m: Msg = { t: 'hp', h, ...(w != null ? { w } : {}) }; if (this.up) { if (w == null) this.up.send(m); } else this.tell(m); }
  goes(to: string) { const m: Msg = { t: 'went', to }; this.up?.send(m); this.tell(m); }
  close() {
    this.dead = true;
    const u = this.up; this.up = null; u?.close();
    for (const l of this.links.values()) l.close();
    this.links.clear(); this.host?.close(); this.host = null; this.friends.clear();
  }
}

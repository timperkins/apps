// Playing together: up to 8 players, each on their own device. One player hosts
// (gets a code and a QR code), friends join. Everyone keeps their own rockets,
// coins and upgrades; you see each other flying in space, and in the dragon land
// you fight the same dragons as a team. The host's device runs the dragons.
// Everything goes through the host: guests send it their spot, it passes that
// on to everyone else.

import { joinRoom, MAX_PLAYERS, openRoom, type Host, type Link } from './net';
import type { Design } from './rocket';
import { DragonWorld, type DragonEvent, type Snapshot } from './dragons';

export type Where = 'field' | 'sky' | 'space' | 'dragons';

export interface Member {
  id: string;
  /** The rocket, without the face photo (too big to send around). */
  look: Design;
  where: Where;
  x: number;
  y: number;
  a: number;
  strength: number;
  /** Knocked out in the dragon land, waiting to come back. */
  ko: boolean;
}

/** Someone else in the crew, with where we draw them (eased toward where they are). */
export interface Other extends Member {
  rx: number;
  ry: number;
  seen: number;
}

type Msg =
  | { t: 'me'; m: Member }
  | { t: 'bye'; id: string }
  | { t: 'full' }
  | { t: 'dw'; s: Snapshot; ev: DragonEvent[] };

const SEND_MS = 100;
const WORLD_MS = 33;
const SNAP_MS = 66;

const rid = () => Math.random().toString(36).slice(2, 10);

class Crew {
  mode: 'solo' | 'host' | 'guest' = 'solo';
  code = '';
  readonly id = rid();
  readonly others = new Map<string, Other>();
  me: Member = {
    id: this.id,
    look: { wings: true, name: '', color: '#e63946', pattern: 'plain', kind: 'engine', face: null },
    where: 'field',
    x: 0,
    y: 0,
    a: 0,
    strength: 0,
    ko: false,
  };
  /** The host's dragon land (only on the host, while someone is in it). */
  world: DragonWorld | null = null;
  /** The dragon land the black hole takes you to (a host takes everyone to theirs). */
  land = 0;
  /** The host's dragon land as a guest last heard it. */
  remote: { s: Snapshot; at: number } | null = null;

  private room: Host | null = null;
  private links = new Map<Link, string>();
  private hostLink: Link | null = null;
  private timers: number[] = [];
  private changeCbs = new Set<() => void>();
  private dragonCbs = new Set<(e: DragonEvent) => void>();
  private noteCbs = new Set<(text: string) => void>();
  private outbox: DragonEvent[] = [];
  private lastWorld = 0;
  /** The Dragon King was just beaten: no new land until everyone has left. */
  private landDone = false;

  /** True when there's anyone else to play with. */
  get together(): boolean {
    return this.mode !== 'solo' && this.others.size > 0;
  }
  get count(): number {
    return this.others.size + 1;
  }

  onChange(cb: () => void): () => void {
    this.changeCbs.add(cb);
    return () => this.changeCbs.delete(cb);
  }
  onDragon(cb: (e: DragonEvent) => void): () => void {
    this.dragonCbs.add(cb);
    return () => this.dragonCbs.delete(cb);
  }
  onNote(cb: (text: string) => void): () => void {
    this.noteCbs.add(cb);
    return () => this.noteCbs.delete(cb);
  }
  private changed(): void {
    for (const cb of this.changeCbs) cb();
  }
  private note(text: string): void {
    for (const cb of this.noteCbs) cb(text);
  }

  /** Updates what everyone else sees of you. Cheap: sending happens on a timer. */
  set(p: Partial<Member>): void {
    Object.assign(this.me, p);
  }
  setLook(d: Design): void {
    this.me.look = { ...d, face: null };
  }

  async host(): Promise<void> {
    if (this.mode !== 'solo') return;
    const room = await openRoom();
    this.room = room;
    this.code = room.code;
    this.mode = 'host';
    room.onLink((link) => {
      if (this.links.size >= MAX_PLAYERS - 1) {
        link.send({ t: 'full' } satisfies Msg);
        setTimeout(() => link.close(), 300);
        return;
      }
      this.links.set(link, '');
      link.onMessage((raw) => this.fromGuest(link, raw as Msg));
      link.onClose(() => {
        const id = this.links.get(link);
        this.links.delete(link);
        if (id) this.drop(id, true);
      });
      // Tell the newcomer about everyone already here.
      link.send({ t: 'me', m: this.me } satisfies Msg);
      for (const o of this.others.values()) link.send({ t: 'me', m: strip(o) } satisfies Msg);
    });
    this.startTimers();
    this.changed();
  }

  async join(code: string): Promise<void> {
    if (this.mode !== 'solo') return;
    const link = await joinRoom(code);
    this.hostLink = link;
    this.code = code;
    this.mode = 'guest';
    link.onMessage((raw) => this.fromHost(raw as Msg));
    link.onClose(() => {
      if (this.hostLink !== link) return;
      this.note('The host left the game. You’re playing solo now.');
      this.leave();
    });
    link.send({ t: 'me', m: this.me } satisfies Msg);
    this.startTimers();
    this.changed();
  }

  /** Back to playing solo. */
  leave(): void {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    if (this.mode === 'host') {
      for (const l of this.links.keys()) l.close();
      this.links.clear();
      this.room?.close();
      this.room = null;
    }
    const h = this.hostLink;
    this.hostLink = null;
    h?.close();
    this.mode = 'solo';
    this.code = '';
    this.others.clear();
    this.world = null;
    this.remote = null;
    this.changed();
  }

  private startTimers(): void {
    this.timers.push(
      window.setInterval(() => {
        const msg: Msg = { t: 'me', m: this.me };
        if (this.mode === 'host') for (const l of this.links.keys()) l.send(msg);
        else this.hostLink?.send(msg);
        // Forget anyone we haven't heard from in a long while.
        const now = performance.now();
        for (const o of this.others.values()) if (now - o.seen > 15000) this.drop(o.id, this.mode === 'host');
      }, SEND_MS),
    );
    if (this.mode === 'host') {
      this.lastWorld = performance.now();
      this.timers.push(window.setInterval(() => this.hostWorld(), WORLD_MS));
      this.timers.push(window.setInterval(() => this.sendSnap(), SNAP_MS));
    }
  }

  private fromGuest(link: Link, msg: Msg): void {
    if (msg.t !== 'me' || !msg.m?.id) return;
    const known = this.links.get(link);
    if (!known) this.links.set(link, msg.m.id);
    this.upsert(msg.m);
    // Pass it on to everyone else.
    for (const [l] of this.links) if (l !== link) l.send(msg);
  }

  private fromHost(msg: Msg): void {
    if (msg.t === 'me') {
      if (msg.m.id !== this.id) this.upsert(msg.m);
    } else if (msg.t === 'bye') {
      this.drop(msg.id, false);
    } else if (msg.t === 'full') {
      this.note('That game is full (8 players).');
      this.leave();
    } else if (msg.t === 'dw') {
      this.remote = { s: msg.s, at: performance.now() };
      for (const e of msg.ev) for (const cb of this.dragonCbs) cb(e);
    }
  }

  private upsert(m: Member): void {
    const o = this.others.get(m.id);
    if (o) {
      const jump = o.where !== m.where;
      Object.assign(o, m, { seen: performance.now() });
      if (jump) {
        o.rx = m.x;
        o.ry = m.y;
      }
      return;
    }
    this.others.set(m.id, { ...m, rx: m.x, ry: m.y, seen: performance.now() });
    this.note(`${m.look.name.trim() || 'A friend'} joined! 👋`);
    this.changed();
  }

  private drop(id: string, tell: boolean): void {
    const o = this.others.get(id);
    if (!o) return;
    this.others.delete(id);
    if (tell) for (const l of this.links.keys()) l.send({ t: 'bye', id } satisfies Msg);
    this.note(`${o.look.name.trim() || 'A friend'} left.`);
    this.changed();
  }

  /** On the host: keep the dragon land going while anyone is in it. */
  private hostWorld(): void {
    const now = performance.now();
    const dt = Math.min(2.5, (now - this.lastWorld) / 16.67);
    this.lastWorld = now;
    const inLand = [this.me, ...this.others.values()].filter((m) => m.where === 'dragons');
    if (!inLand.length) {
      this.world = null;
      this.landDone = false;
      return;
    }
    if (this.landDone) return;
    if (!this.world) this.world = new DragonWorld(this.land);
    const w = this.world;
    w.syncPlayers(inLand);
    for (const e of w.step(dt)) {
      this.outbox.push(e);
      for (const cb of this.dragonCbs) cb(e);
    }
    if (w.over) {
      this.world = null;
      this.landDone = true;
    }
  }

  private sendSnap(): void {
    if (!this.world && !this.outbox.length) return;
    const s = this.world?.snapshot() ?? null;
    const ev = this.outbox.splice(0);
    if (!s) {
      // The land just ended (someone beat the Dragon King): still send the news.
      if (!ev.length) return;
    }
    const msg = { t: 'dw', s: s ?? { d: [], s: [], k: true }, ev } as Msg;
    for (const [l, id] of this.links) if (this.others.get(id)?.where === 'dragons') l.send(msg);
  }

  /** Eases everyone toward where they really are; call once a frame. */
  ease(dt: number): void {
    const k = Math.min(1, 0.25 * dt);
    for (const o of this.others.values()) {
      o.rx += (o.x - o.rx) * k;
      o.ry += (o.y - o.ry) * k;
    }
  }
}

function strip(o: Other): Member {
  const { rx: _rx, ry: _ry, seen: _seen, ...m } = o;
  return m;
}

export const crew = new Crew();

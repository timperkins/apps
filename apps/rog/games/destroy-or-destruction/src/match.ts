// Getting a battle together: who is in the room, who they want to be, and bots for the empty places.
import { Battle, teamOf, type Entry, type Role, type Team } from './battle';
import type { Ctx } from './ground';
import type { Net } from './net';
import { COLORS } from './story';

/** Somebody waiting in the lobby. */
export interface Player {
  uid: string;
  name: string;
  role: Role;
  color: string;
}
const PICKS: Role[] = ['jedi', 'golden', 'shield'];
/** Fighters on each side, counting bots. Droids fall to one swing, so there are more of them. */
const SIDE: Record<Team, number> = { jedi: 4, bad: 6 };
const GENERAL = 99;

export class Match {
  players: Player[] = [];
  battle?: Battle;
  /** This device is in the battle, not in the lobby. */
  busy = false;
  /** The others are in the middle of a battle. */
  going = false;
  private entries: Entry[] = [];
  private nextId = 1;
  private count = 1;
  private left = false;
  /** Something in the lobby changed. */
  onLobby: () => void = () => {};
  /** The battle begins: make it with `create` once the screen is black. */
  onStart: () => void = () => {};
  /** The link to the host is gone. */
  onLost: () => void = () => {};

  constructor(private ctx: Ctx, readonly net?: Net) {
    this.uid = net?.uid ?? 'me';
    if (this.host) this.players.push({ uid: this.uid, name: 'Player 1', role: 'jedi', color: ctx.save.color });
    if (!net) return;
    net.onJoin = (uid) => {
      // seven friends at most, so the names stay short
      this.players.push({ uid, name: `Player ${++this.count}`, role: 'jedi', color: COLORS[0].id });
      this.tellLobby();
    };
    net.onLeave = (uid) => {
      if (!this.host) {
        if (!this.left) this.onLost();
        return;
      }
      this.players = this.players.filter((p) => p.uid !== uid);
      this.tellLobby();
      // a bot carries on in their place
      if (!this.battle) return;
      this.entries = this.entries.map((e) => (e.owner === uid ? { ...e, owner: null, name: '' } : e));
      this.tellRoster();
    };
    net.onMessage = (from, m) => this.receive(from, m);
    // a guest says who they'd like to be, starting with the color they already have
    if (!net.host) net.send({ t: 'role', role: 'jedi', color: ctx.save.color });
  }
  readonly uid: string;
  get host() {
    return !this.net || this.net.host;
  }
  get me() {
    return this.players.find((p) => p.uid === this.uid);
  }

  pick(role: Role) {
    if (!this.host) return this.net!.send({ t: 'role', role, color: this.ctx.save.color });
    const p = this.me!;
    p.role = role;
    this.tellLobby();
  }

  /** Host: everybody in, and bots for the rest. A guest can only join a battle that is going. */
  start() {
    if (this.busy) return;
    if (!this.host) return this.net!.send({ t: 'in' });
    const list: Entry[] = this.players.map((p) => ({ id: this.nextId++, owner: p.uid, role: p.role, name: p.name, color: p.color }));
    for (const team of ['jedi', 'bad'] as const) {
      const all = (t: Team) => list.filter((e) => teamOf(e.role) === t).length;
      // more friends on one side means more bots on the other
      const people = this.players.filter((p) => teamOf(p.role) !== team).length;
      const want = Math.max(SIDE[team], people + SIDE[team] - SIDE[team === 'jedi' ? 'bad' : 'jedi']);
      for (let i = all(team); i < want; i++) list.push(this.bot(team, i));
    }
    this.entries = list;
    this.net?.send({ t: 'start', entries: list, score: { jedi: 0, bad: 0 } });
    this.begin();
  }
  private bot(team: Team, i: number): Entry {
    const role: Role = team === 'jedi' ? 'jedi' : i % 2 ? 'shield' : 'golden';
    return { id: this.nextId++, owner: null, role, name: '', color: COLORS[(i + 1) % 4].id };
  }
  private score: Record<Team, number> = { jedi: 0, bad: 0 };
  private begin(score: Record<Team, number> = { jedi: 0, bad: 0 }) {
    this.score = score;
    this.busy = this.going = true;
    this.onStart();
  }
  create(): Battle {
    const b = new Battle(this.ctx, this.entries, this.net, this.score);
    this.battle = b;
    b.onGeneral = () => {
      this.entries = [...this.entries, { id: GENERAL, owner: null, role: 'general', name: 'General Greevax', color: '' }];
      this.tellRoster();
    };
    return b;
  }
  /** Back to the lobby. */
  finish() {
    this.battle = undefined;
    this.busy = this.going = false;
    if (this.host) this.tellLobby();
    else this.onLobby();
  }

  /** Somebody joins in the middle: they take over from a bot. */
  private takePlace(uid: string) {
    const p = this.players.find((x) => x.uid === uid);
    if (!p || !this.battle || this.entries.some((e) => e.owner === uid)) return;
    const bot = this.entries.find((e) => !e.owner && e.role === p.role);
    const mine: Entry = { id: bot?.id ?? this.nextId++, owner: uid, role: p.role, name: p.name, color: p.color };
    this.entries = [...this.entries.filter((e) => e !== bot), mine];
    this.battle.roster(this.entries);
    this.net!.to(uid, { t: 'start', entries: this.entries, score: this.battle.scores });
    this.net!.send({ t: 'roster', entries: this.entries });
  }

  private tellLobby() {
    this.net?.send({ t: 'lobby', players: this.players, going: this.going });
    this.onLobby();
  }
  private tellRoster() {
    this.battle?.roster(this.entries);
    this.net?.send({ t: 'roster', entries: this.entries });
    if (this.entries.some((e) => e.id === GENERAL)) this.greet();
  }
  private greeted?: Battle;
  private greet() {
    if (!this.battle || this.greeted === this.battle) return;
    this.greeted = this.battle;
    this.battle.general();
  }

  private receive(from: string, m: Record<string, unknown>) {
    if (this.host) {
      if (m.t === 'role') {
        const p = this.players.find((x) => x.uid === from);
        if (!p || !PICKS.includes(m.role as Role)) return;
        p.role = m.role as Role;
        if (COLORS.some((c) => c.id === m.color)) p.color = m.color as string;
        return this.tellLobby();
      }
      if (m.t === 'in') return this.takePlace(from);
    } else if (m.t === 'lobby') {
      this.players = m.players as Player[];
      this.going = m.going === true;
      return this.onLobby();
    } else if (m.t === 'start') {
      this.entries = m.entries as Entry[];
      return this.begin(m.score as Record<Team, number>);
    } else if (m.t === 'roster') {
      this.entries = m.entries as Entry[];
      this.battle?.roster(this.entries);
      if (this.entries.some((e) => e.id === GENERAL)) this.greet();
      return;
    }
    this.battle?.receive(from, m);
  }

  leave() {
    this.left = true;
    this.net?.close();
  }
}

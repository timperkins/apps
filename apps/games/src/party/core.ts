// Party (Tim's handwritten page): up to 6 players join once (QR code or code), pick a name and an avatar,
// then the Party leader presses "Choose" and everyone browses the games while staying connected. When someone
// picks a game, everyone else gets "Join <name> in <game>" with Yes (join right away, no code), No, or Next
// round (get asked again when this round is over).
//
// The Party is a PeerJS room (prefix trom-party-) run by the leader's device: everyone sends to the leader, the
// leader passes it on. It lives outside the games, so it stays connected while you play. A reload rejoins by
// itself (the session is kept in localStorage for a few hours).
//
// Games that can host and join by themselves are in PARTY_WIRED (link.ts). Every other game, one-player games
// included, is played as a **Party Race**: everyone plays their own copy at the same time, sees the others'
// screens live in little windows, and races on a scoreboard for 5-minute rounds.
import { currentRoom, joinRoom, openRoom, randomCode, cleanCode, type Host, type Link } from '../games/coop/net';
import { GAMES } from '../games/registry';
import { DEFAULT_LOOK, avatarArt, backgroundCss, pixelAvatar, pixelBg, type PartyLook } from './avatars';
import { PARTY_WIRED, registerHooks, setPartyState, setTicket } from './link';
import { setPresence } from '../hub/presence';
import './party.css';

export const PREFIX = 'trom-party-';
export const MAX = 6;
const SESSION_KEY = 'party.session';
const LOOK_KEY = 'party.look';
const ID_KEY = 'party.id';
const SESSION_HOURS = 6;
// Joined from the 32123 list (Tim: "if one person goes in a game it should pull the other people"):
// nobody is asked, everyone just goes along to whatever game someone opens.
const PULL_KEY = 'party.pull';
/** 5-minute race rounds (?partyrace=20 in the address makes them shorter, for testing). */
export const RACE_SECONDS = Number(new URLSearchParams(location.search).get('partyrace')) || 300;
const PIXEL_MAX = 250_000;

export interface Member {
  id: string;
  look: PartyLook;
  leader: boolean;
  /** The game they're in, or null on the hub. */
  where: string | null;
}

type Msg =
  | { t: 'hello'; id: string; look: PartyLook; pa: string; pb: string; where: string | null }
  | { t: 'welcome'; code: string; phase: Phase }
  | { t: 'full' }
  | { t: 'roster'; list: Member[]; phase: Phase }
  | { t: 'look'; from?: string; look: PartyLook; pa: string; pb: string }
  | { t: 'where'; from?: string; game: string | null }
  | { t: 'choose'; from?: string }
  | { t: 'invite'; from?: string; game: string; code?: string; round: number; left?: number; again?: boolean }
  | { t: 'roundover'; from?: string; game: string }
  | { t: 'end'; from?: string; game: string }
  | { t: 'score'; from?: string; game: string; label: string; v: number; best: boolean }
  | { t: 'thumb'; from?: string; game: string; img: string }
  | { t: 'emote'; from?: string; e: string }
  | { t: 'chat'; from?: string; text: string }
  | { t: 'bye'; from?: string }
  | { t: 'closed' };

export type Phase = 'lobby' | 'choose';

interface Invite { from: string; game: string; code?: string; round: number }

// ---------- state ----------

let role: 'leader' | 'member' | null = null;
let code = '';
let phase: Phase = 'lobby';
let room: Host | null = null;
const links = new Map<string, Link>();
let link: Link | null = null;
let leaving = false;
let reconnecting = false;
const members = new Map<string, Member>();
const pixels = new Map<string, { pa: string; pb: string }>();
let where: string | null = null;
let pull = (() => { try { return localStorage.getItem(PULL_KEY) === '1'; } catch { return false; } })();

/** Pull mode: go along to every game someone in the Party opens, without being asked. */
export function setPull(on: boolean) {
  pull = on;
  try { if (on) localStorage.setItem(PULL_KEY, '1'); else localStorage.removeItem(PULL_KEY); } catch { /* private mode */ }
  drawChat();
}

/**
 * Someone just joined me from the 32123 list: if I'm in a game, ask everyone along right now
 * (Tim: "it pulls you into their game if they are in one"), into my room when the game has one.
 */
export function bringToMyGame() {
  if (!role || !where) return;
  const r = currentRoom();
  startMine(where, r?.code);
}
const listeners = new Set<() => void>();

const myId = (() => {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem(ID_KEY, id); }
    return id;
  } catch { return Math.random().toString(36).slice(2, 10); }
})();

export function myLook(): PartyLook {
  try { return { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem(LOOK_KEY) || '{}') }; } catch { return { ...DEFAULT_LOOK }; }
}
export const hasName = () => !!myLook().name.trim();

const esc = (t: string) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const title = (id: string | null) => (id ? GAMES.find((g) => g.id === id)?.title ?? id : '');
const nameOf = (id: string) => members.get(id)?.look.name || 'Someone';
const changed = () => { for (const l of listeners) l(); drawBar(); drawChat(); };

export function onChange(cb: () => void) { listeners.add(cb); return () => listeners.delete(cb); }
export const state = () => ({ role, code, phase, members: [...members.values()], me: myId, connected: role !== null, reconnecting });
export const pixelsOf = (id: string) => pixels.get(id) ?? { pa: '', pb: '' };
export const joinUrl = () => `${location.origin}/?party=${code}#party`;

function saveSession() {
  try {
    if (role) localStorage.setItem(SESSION_KEY, JSON.stringify({ code, role, at: Date.now() }));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* private mode */ }
}
function savedSession(): { code: string; role: 'leader' | 'member' } | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (!s || Date.now() - s.at > SESSION_HOURS * 3600e3) return null;
    return s;
  } catch { return null; }
}

const cleanLook = (l: Partial<PartyLook>): PartyLook => ({
  name: String(l.name ?? '').replace(/[<>]/g, '').trim().slice(0, 14) || 'Player',
  kind: String(l.kind ?? 'snowman').slice(0, 20),
  color: /^#[0-9a-fA-F]{6}$/.test(String(l.color)) ? String(l.color) : '',
  bg: String(l.bg ?? 'cabin').slice(0, 20),
  bgColor: /^#[0-9a-fA-F]{6}$/.test(String(l.bgColor)) ? String(l.bgColor) : '#4fc3f7',
});
const cleanPng = (s: unknown) => (typeof s === 'string' && s.length < PIXEL_MAX && s.startsWith('data:image/png;base64,') ? s : '');
const myPixels = () => {
  const l = myLook();
  return { pa: l.kind === 'pixel' ? cleanPng(pixelAvatar()) : '', pb: l.bg === 'pixel' ? cleanPng(pixelBg()) : '' };
};

// ---------- leader ----------

function roster(): Msg {
  return { t: 'roster', list: [...members.values()], phase };
}

/** Leader: pass a message on to everyone (and to yourself). */
function broadcast(m: Msg, only?: (id: string) => boolean) {
  for (const [id, l] of links) if (!only || only(id)) l.send(m);
  onMsg(m);
}

/** Leader: a message from a member (or from yourself). */
function fromMember(from: string, m: Msg) {
  const mem = members.get(from);
  if (!mem) return;
  switch (m.t) {
    case 'look':
      mem.look = cleanLook(m.look);
      pixels.set(from, { pa: cleanPng(m.pa), pb: cleanPng(m.pb) });
      broadcast({ t: 'look', from, look: mem.look, pa: cleanPng(m.pa), pb: cleanPng(m.pb) });
      broadcast(roster());
      break;
    case 'where':
      mem.where = typeof m.game === 'string' ? m.game.slice(0, 40) : null;
      broadcast(roster());
      break;
    case 'choose':
      if (from !== myId) return;
      phase = 'choose';
      broadcast({ t: 'choose', from });
      broadcast(roster());
      break;
    case 'invite': case 'roundover': case 'end': case 'emote':
      broadcast({ ...m, from });
      break;
    case 'chat': {
      const text = String(m.text ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, CHAT_MAX);
      if (text) broadcast({ t: 'chat', from, text });
      break;
    }
    case 'score': case 'thumb': {
      const game = m.game;
      if (m.t === 'thumb' && (typeof m.img !== 'string' || m.img.length > 20000)) return;
      broadcast({ ...m, from }, (id) => members.get(id)?.where === game);
      break;
    }
    case 'bye':
      dropMember(from);
      break;
  }
}

function dropMember(id: string) {
  if (!members.delete(id)) return;
  links.get(id)?.close();
  links.delete(id);
  pixels.delete(id);
  broadcast(roster());
}

function acceptLink(l: Link) {
  let id = '';
  const timer = setTimeout(() => { if (!id) l.close(); }, 10000);
  l.onMessage((raw) => {
    const m = raw as Msg;
    if (!id) {
      if (m?.t !== 'hello' || typeof m.id !== 'string') return;
      clearTimeout(timer);
      const old = links.get(m.id);
      if (!members.has(m.id) && members.size >= MAX) { l.send({ t: 'full' }); setTimeout(() => l.close(), 400); return; }
      id = m.id.slice(0, 20);
      if (old && old !== l) old.close();
      links.set(id, l);
      members.set(id, { id, look: cleanLook(m.look), leader: false, where: m.where ?? null });
      pixels.set(id, { pa: cleanPng(m.pa), pb: cleanPng(m.pb) });
      l.send({ t: 'welcome', code, phase });
      // the newcomer gets everyone's pixel art once; after that only changes go out
      for (const [pid, px] of pixels) if (pid !== id && (px.pa || px.pb)) l.send({ t: 'look', from: pid, look: members.get(pid)!.look, pa: px.pa, pb: px.pb });
      if (pixels.get(id)!.pa || pixels.get(id)!.pb) broadcast({ t: 'look', from: id, look: members.get(id)!.look, ...pixels.get(id)! }, (x) => x !== id);
      broadcast(roster());
      return;
    }
    fromMember(id, m);
  });
  l.onClose(() => {
    if (id && links.get(id) === l) {
      links.delete(id);
      // give a phone that locked its screen a moment to come back before taking them off the list
      setTimeout(() => { if (!links.has(id)) dropMember(id); }, 15000);
    }
  });
}

// ---------- everyone ----------

function send(m: Msg) {
  if (role === 'leader') fromMember(myId, m);
  else link?.send(m);
}

function onMsg(m: Msg) {
  switch (m.t) {
    case 'roster': {
      members.clear();
      for (const mem of m.list) members.set(mem.id, mem);
      phase = m.phase;
      changed();
      break;
    }
    case 'look':
      if (m.from) pixels.set(m.from, { pa: cleanPng(m.pa), pb: cleanPng(m.pb) });
      changed();
      break;
    case 'choose':
      // everyone still on the Party screen goes to the games list; nobody gets pulled out of a game
      if (location.hash === '#party') location.hash = '';
      break;
    case 'invite': gotInvite(m); break;
    case 'roundover': gotRoundOver(m.from!, m.game); break;
    case 'end': gotEnd(m.from!, m.game); break;
    case 'score': gotScore(m.from!, m.game, m.label, m.v, m.best); break;
    case 'thumb': if (m.from !== myId && m.game === where) { thumbs.set(m.from!, m.img); drawRace(); } break;
    case 'emote': showEmote(m.from!, m.e); break;
    case 'chat': showChat(m.from!, m.text); break;
    // the leader closed the Party: members hear it right away instead of waiting for the link to time out
    case 'closed': if (role === 'member') { toast('The leader ended the Party.'); leave(false); } break;
  }
}

// ---------- start, join, leave ----------

/** Where we are right now (after a reload straight into a game, the hub's route came before the Party was back). */
function syncWhere() {
  const h = location.hash.slice(1);
  where = h !== 'party' && GAMES.some((g) => g.id === h) ? h : null;
}

function becomeActive(r: 'leader' | 'member', c: string) {
  role = r;
  code = c;
  leaving = false;
  setPartyState(true, myLook().name || null);
  setPresence({ party: c });
  saveSession();
  startHooks();
  changed();
}

export async function create(): Promise<void> {
  const r = await openRoom(PREFIX, randomCode());
  startLeader(r);
}

function startLeader(r: Host) {
  syncWhere();
  room = r;
  members.clear();
  members.set(myId, { id: myId, look: cleanLook(myLook()), leader: true, where });
  pixels.set(myId, myPixels());
  r.onLink(acceptLink);
  becomeActive('leader', r.code);
}

export async function join(raw: string): Promise<void> {
  const c = cleanCode(raw);
  if (!c) throw new Error('Type the Party code.');
  const l = await joinRoom(PREFIX, c);
  syncWhere();
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { l.close(); reject(new Error('The Party didn’t answer.')); }, 9000);
    let ok = false;
    l.onMessage((raw2) => {
      const m = raw2 as Msg;
      if (!ok) {
        if (m.t === 'full') { clearTimeout(timer); l.close(); reject(new Error(`That Party already has ${MAX} players.`)); return; }
        if (m.t !== 'welcome') return;
        ok = true;
        clearTimeout(timer);
        link = l;
        phase = m.phase;
        becomeActive('member', c);
        resolve();
        return;
      }
      onMsg(m);
    });
    l.onClose(() => {
      if (!ok) { clearTimeout(timer); reject(new Error('The Party closed.')); return; }
      if (link !== l) return;
      link = null;
      if (!leaving) void reconnect();
    });
    const px = myPixels();
    l.send({ t: 'hello', id: myId, look: cleanLook(myLook()), pa: px.pa, pb: px.pb, where });
  });
}

async function reconnect() {
  if (reconnecting || !code) return;
  reconnecting = true;
  changed();
  const c = code;
  for (let i = 0; i < 40 && !leaving && code === c; i++) {
    await new Promise((r) => setTimeout(r, i < 3 ? 1500 : 4000));
    try { await join(c); reconnecting = false; changed(); return; } catch (err) {
      if (/already has/.test((err as Error).message)) break;
    }
  }
  reconnecting = false;
  if (!leaving && code === c) { toast('The Party ended.'); leave(false); }
}

/** Picks the Party back up after a reload. */
export async function resume() {
  const s = savedSession();
  if (!s || role) return;
  try {
    if (s.role === 'leader') startLeader(await openRoom(PREFIX, s.code));
    else await join(s.code);
  } catch {
    if (s.role === 'member') { code = s.code; role = null; void reconnect(); }
    else try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  }
}

export function leave(tell = true) {
  leaving = true;
  if (tell && role === 'member') link?.send({ t: 'bye' });
  if (role === 'leader') { for (const l of links.values()) l.send({ t: 'closed' }); const r = room; room = null; setTimeout(() => r?.close(), 300); }
  else link?.close();
  links.clear();
  link = null;
  role = null;
  code = '';
  phase = 'lobby';
  members.clear();
  pixels.clear();
  race = null;
  thumbs.clear();
  saveSession();
  setPull(false);
  setPresence({ party: '' });
  setPartyState(false, null);
  stopHooks();
  closeInvite();
  changed();
}

export function choose() {
  if (role === 'leader') send({ t: 'choose' });
  location.hash = '';
}

/** Save my look (name, avatar, colors, background) and tell the Party. */
export function setLook(l: PartyLook) {
  const look = cleanLook(l);
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch { /* ignore */ }
  setPartyState(!!role, look.name);
  if (!role) return;
  // typing a name changes the look on every key: send it once the typing stops
  if (lookTimer) clearTimeout(lookTimer);
  lookTimer = setTimeout(() => {
    lookTimer = null;
    if (!role) return;
    const px = myPixels();
    send({ t: 'look', look: cleanLook(myLook()), pa: px.pa, pb: px.pb });
  }, 350);
}
let lookTimer: ReturnType<typeof setTimeout> | null = null;

export function emote(e: string) { if (role) send({ t: 'emote', e: e.slice(0, 4) }); }

// ---------- picking games and invites ----------

let acceptedGame: string | null = null;
let myRound = 0;
let waitHost: ReturnType<typeof setTimeout> | null = null;
/** What I picked and am hosting or racing in. */
let mine: { game: string; round: number } | null = null;

function onRoute(game: string | null) {
  const before = where;
  where = game === 'party' ? null : game;
  if (before === where) return;
  if (role) send({ t: 'where', game: where });
  thumbs.clear();
  // left the game I picked: tell everyone it's over
  if (mine && mine.game !== where) { send({ t: 'end', game: mine.game }); mine = null; }
  if (race && race.game !== where) race = null;
  if (waitHost) { clearTimeout(waitHost); waitHost = null; }
  const accepted = acceptedGame === where;
  acceptedGame = null;
  // before the leader presses Choose, opening a game is just playing it: no hosting, no invites
  // (a Party made from the 32123 list is always choosing)
  const choosing = phase === 'choose' || pull;
  if (where && !accepted && !choosing) setTicket(where, null);
  if (!where || !role || accepted || !choosing) { drawRace(); return; }
  // I picked this game
  if (PARTY_WIRED.has(where)) {
    const g = where;
    // the game hosts by itself and tells us its code; if that doesn't come, ask everyone to race instead
    waitHost = setTimeout(() => { if (where === g && !mine) startMine(g); }, 25000);
  } else startMine(where);
  drawRace();
}

function startMine(game: string, hostCode?: string, again = false) {
  mine = { game, round: ++myRound };
  const wired = !!hostCode;
  send({ t: 'invite', game, code: hostCode, round: mine.round, left: wired ? undefined : RACE_SECONDS, again });
}

function onHosted(game: string, c: string) {
  if (game !== where || !role) return;
  if (waitHost) { clearTimeout(waitHost); waitHost = null; }
  startMine(game, c.slice(0, 40));
}

function onRoundOver(game: string) {
  if (!role || game !== where) return;
  send({ t: 'roundover', game });
}

const nextRound = new Map<string, Invite>();
const queue: Invite[] = [];
let inviteEl: HTMLElement | null = null;
let showing: Invite | null = null;

function gotInvite(m: Extract<Msg, { t: 'invite' }>) {
  const inv: Invite = { from: m.from!, game: m.game, code: m.code, round: m.round };
  if (inv.from === myId) {
    if (!inv.code) startRace(inv.from, inv.game, m.left ?? RACE_SECONDS);
    return;
  }
  // already playing that same race: a new round starts for everyone in it
  if (!inv.code && where === inv.game && race?.owner === inv.from) { startRace(inv.from, inv.game, m.left ?? RACE_SECONDS); return; }
  if (!inv.code) pendingRace.set(inv.from, { game: inv.game, left: m.left ?? RACE_SECONDS, at: performance.now() });
  // the next round of a race only asks the people who picked "Next round"
  if (m.again && !nextRound.has(inv.from)) return;
  nextRound.delete(inv.from);
  // a newer invite from the same person replaces the old one
  const i = queue.findIndex((q) => q.from === inv.from);
  if (i >= 0) queue.splice(i, 1);
  if (showing?.from === inv.from) closeInvite();
  queue.push(inv);
  showNext();
}

function gotRoundOver(from: string, game: string) {
  if (race && race.owner === from && race.game === game) endRaceRound();
  const nr = nextRound.get(from);
  // a race asks again with its next round's invite, a moment after this
  if (nr && nr.game === game && nr.code) {
    nextRound.delete(from);
    queue.push(nr);
    showNext();
  }
}

function gotEnd(from: string, game: string) {
  nextRound.delete(from);
  const i = queue.findIndex((q) => q.from === from && q.game === game);
  if (i >= 0) queue.splice(i, 1);
  if (showing?.from === from && showing.game === game) { closeInvite(); showNext(); }
  if (race && race.owner === from) { race = null; drawRace(); }
  if (from !== myId && where === game) toast(`${nameOf(from)} left ${title(game)}.`);
}

function showNext() {
  if (inviteEl || !queue.length) return;
  const inv = queue.shift()!;
  if (inv.game === where && inv.from !== myId && (inv.code ? false : race?.owner === inv.from)) return showNext();
  showing = inv;
  if (pull) {
    // pulled along: no question, straight into their game
    toast(`Going with ${nameOf(inv.from)} to ${title(inv.game)}!`);
    answer('yes');
    return;
  }
  const mem = members.get(inv.from);
  if (document.pointerLockElement) document.exitPointerLock();
  inviteEl = document.createElement('div');
  inviteEl.className = 'pt-invite-dim';
  inviteEl.innerHTML = `<div class="pt-invite" role="dialog">
    ${mem ? `<div class="pt-av" style="background:${esc(backgroundCss(mem.look, pixelsOf(mem.id).pb))}">${avatarArt(mem.look, pixelsOf(mem.id).pa)}</div>` : ''}
    <h2>Join <b>${esc(nameOf(inv.from))}</b> in <b>${esc(title(inv.game))}</b>?</h2>
    ${inv.code ? '' : `<p class="pt-note">🏁 Party Race: everyone plays their own game and races on the scoreboard.</p>`}
    <div class="pt-answers">
      <button data-ans="yes" class="pt-yes">Yes<small>Y</small></button>
      <button data-ans="no" class="pt-no">No<small>N</small></button>
      <button data-ans="next" class="pt-next">Next round<small>X</small></button>
    </div>
  </div>`;
  inviteEl.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-ans]')?.dataset.ans;
    if (a) answer(a as 'yes' | 'no' | 'next');
  });
  document.body.appendChild(inviteEl);
}

function closeInvite() {
  inviteEl?.remove();
  inviteEl = null;
  showing = null;
}

function answer(a: 'yes' | 'no' | 'next') {
  const inv = showing;
  closeInvite();
  if (!inv) return;
  if (a === 'yes') {
    if (inv.code) setTicket(inv.game, { mode: 'join', code: inv.code });
    else {
      const pr = pendingRace.get(inv.from);
      const left = pr ? Math.max(20, pr.left - (performance.now() - pr.at) / 1000) : RACE_SECONDS;
      pendingRaceJoin = { owner: inv.from, game: inv.game, left };
    }
    queue.length = 0;
    acceptedGame = inv.game;
    if (where === inv.game) {
      // already here (e.g. playing the same game): join the race now
      acceptedGame = null;
      if (pendingRaceJoin) { startRace(pendingRaceJoin.owner, pendingRaceJoin.game, pendingRaceJoin.left); pendingRaceJoin = null; }
    } else location.hash = inv.game;
  } else if (a === 'next') {
    nextRound.set(inv.from, inv);
    toast(`OK! You'll be asked again when ${nameOf(inv.from)}'s round is over.`);
  }
  showNext();
}

function onKey(e: KeyboardEvent) {
  if (!inviteEl) return;
  const k = e.key.toLowerCase();
  const a = k === 'y' ? 'yes' : k === 'n' ? 'no' : k === 'x' ? 'next' : null;
  e.stopImmediatePropagation();
  if (a && e.type === 'keydown' && !e.repeat) { e.preventDefault(); answer(a); }
}

// ---------- Party Race (games that don't host by themselves, one-player games too) ----------

let race: { owner: string; game: string; endsAt: number; scores: Map<string, Map<string, { v: number; best: boolean }>>; over: boolean } | null = null;
const pendingRace = new Map<string, { game: string; left: number; at: number }>();
let pendingRaceJoin: { owner: string; game: string; left: number } | null = null;
const thumbs = new Map<string, string>();
let raceOpen = true;

function startRace(owner: string, game: string, left: number) {
  race = { owner, game, endsAt: performance.now() + left * 1000, scores: new Map(), over: false };
  drawRace();
}

function endRaceRound() {
  if (!race) return;
  race.over = true;
  drawRace();
}

function gotScore(from: string, game: string, label: string, v: number, best: boolean) {
  if (!race || race.game !== game) return;
  let s = race.scores.get(from);
  if (!s) race.scores.set(from, (s = new Map()));
  const cur = s.get(label);
  s.set(String(label).slice(0, 30), { v: best ? Math.max(cur?.v ?? -Infinity, v) : (cur?.v ?? 0) + v, best });
  drawRace();
}

function onStat(e: Event) {
  const d = (e as CustomEvent<{ gameId: string; label: string; by?: number; value?: number }>).detail;
  if (!race || race.over || !d || d.gameId !== race.game) return;
  const best = d.value !== undefined;
  const v = Number(best ? d.value : d.by ?? 1);
  if (!Number.isFinite(v)) return;
  send({ t: 'score', game: race.game, label: d.label, v, best });
}

const points = (s?: Map<string, { v: number; best: boolean }>) => {
  let p = 0;
  if (s) for (const x of s.values()) p += x.best ? x.v : x.v * 10;
  return p;
};

let tc: HTMLCanvasElement | null = null;
function grabThumb(): string | null {
  const rootEl = document.querySelector('.game-root');
  if (!rootEl) return null;
  let best: HTMLCanvasElement | null = null, area = 0;
  rootEl.querySelectorAll('canvas').forEach((c) => {
    const a = c.width * c.height;
    if (a > area && c.getClientRects().length) { best = c; area = a; }
  });
  const src = best as HTMLCanvasElement | null;
  if (!src || !src.width || !src.height) return null;
  tc ??= document.createElement('canvas');
  const w = 168, h = Math.max(40, Math.min(126, Math.round((168 * src.height) / src.width)));
  tc.width = w; tc.height = h;
  const ctx = tc.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    // a 3D game's picture can come out empty between frames: don't send a black box
    const d = ctx.getImageData(0, 0, w, h).data;
    let lit = 0;
    for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 24) lit++;
    if (lit < 3) return null;
    return tc.toDataURL('image/jpeg', 0.5);
  } catch { return null; }
}

function tick() {
  if (!role || !where || PARTY_WIRED.has(where)) return;
  const others = [...members.values()].filter((m) => m.id !== myId && m.where === where);
  if (others.length) {
    const img = grabThumb();
    if (img) send({ t: 'thumb', game: where, img });
  }
  if (race && !race.over && race.owner === myId && performance.now() >= race.endsAt) {
    // my race round is over: show the podium, then start the next round for everyone
    const g = race.game;
    send({ t: 'roundover', game: g });
    setTimeout(() => { if (where === g && role) startMine(g, undefined, true); }, 6000);
  }
  drawRace();
}

// ---------- the Party bar, race panel, toasts ----------

let barEl: HTMLElement | null = null;
let raceEl: HTMLElement | null = null;
let barOpen = false;
let timer: ReturnType<typeof setInterval> | null = null;

function avatarHtml(m: Member, cls = 'pt-av') {
  const px = pixelsOf(m.id);
  return `<span class="${cls}" style="background:${esc(backgroundCss(m.look, px.pb))}">${avatarArt(m.look, px.pa)}</span>`;
}

function drawBar() {
  if (!role) { barEl?.remove(); barEl = null; return; }
  if (!barEl) {
    barEl = document.createElement('div');
    barEl.className = 'pt-bar';
    barEl.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const a = t.closest<HTMLElement>('[data-pt]')?.dataset.pt;
      if (a === 'toggle') { barOpen = !barOpen; drawBar(); }
      else if (a === 'party') { barOpen = false; location.hash = 'party'; }
      else if (a === 'list') { barOpen = false; location.hash = ''; }
      else if (a === 'emote') emote(t.closest<HTMLElement>('[data-e]')!.dataset.e!);
    });
    ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((ev) => barEl!.addEventListener(ev, (e) => e.stopPropagation()));
    document.body.appendChild(barEl);
  }
  const list = [...members.values()];
  barEl.classList.toggle('open', barOpen);
  barEl.innerHTML = `<button class="pt-pill" data-pt="toggle" title="Party">🎉 <span class="pt-stack">${list.map((m) => avatarHtml(m, 'pt-mini')).join('')}</span>${reconnecting ? ' <i>reconnecting…</i>' : ''}</button>
    ${barOpen ? `<div class="pt-panel">
      <div class="pt-panel-head"><b>Party</b> <span>code ${esc(code)}</span></div>
      <ul>${list.map((m) => `<li>${avatarHtml(m, 'pt-mini')}<b>${esc(m.look.name)}</b>${m.leader ? ' 👑' : ''}${m.id === myId ? ' (you)' : ''}<small>${m.where ? '🎮 ' + esc(title(m.where)) : phase === 'choose' ? '🔎 choosing' : '🎨 in the lobby'}</small></li>`).join('')}</ul>
      <div class="pt-emotes">${['👋', '😂', '😮', '🔥', '👍', '❤️'].map((e) => `<button data-pt="emote" data-e="${e}">${e}</button>`).join('')}</div>
      <div class="pt-panel-btns"><button data-pt="party">🎨 Party &amp; avatar</button>${where ? `<button data-pt="list">🔎 Games list</button>` : ''}</div>
      ${phase === 'choose' && !where ? '<p class="pt-hint">Pick any game: everyone in the Party gets asked to join you.</p>' : ''}
    </div>` : ''}`;
}

function drawRace() {
  const show = role && race && where === race.game && !PARTY_WIRED.has(where);
  const others = role && where && !PARTY_WIRED.has(where) ? [...members.values()].filter((m) => m.id !== myId && m.where === where) : [];
  if (!show && !others.length) { raceEl?.remove(); raceEl = null; return; }
  if (!raceEl) {
    raceEl = document.createElement('div');
    raceEl.className = 'pt-race';
    raceEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-pt="race"]')) { raceOpen = !raceOpen; drawRace(); }
    });
    ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach((ev) => raceEl!.addEventListener(ev, (e) => e.stopPropagation()));
    document.body.appendChild(raceEl);
  }
  const everyone = [...members.values()].filter((m) => m.where === where);
  const ranked = race ? [...everyone].sort((a, b) => points(race!.scores.get(b.id)) - points(race!.scores.get(a.id))) : everyone;
  const left = race ? Math.max(0, Math.ceil((race.endsAt - performance.now()) / 1000)) : 0;
  const clock = race ? (race.over ? '🏆 Round over!' : `🏁 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`) : '👀 Watching';
  raceEl.innerHTML = `<button class="pt-race-head" data-pt="race">${clock} ${raceOpen ? '▾' : '▸'}</button>
    ${raceOpen ? ranked.map((m, i) => {
      const s = race?.scores.get(m.id);
      const line = s ? [...s.entries()].slice(0, 2).map(([k, v]) => `${esc(k)} ${v.v}`).join(' · ') : '';
      const medal = race?.over ? ['🥇', '🥈', '🥉'][i] ?? '' : '';
      const img = m.id !== myId ? thumbs.get(m.id) : '';
      return `<div class="pt-racer${m.id === myId ? ' me' : ''}">
        ${img ? `<img class="pt-thumb" src="${esc(img)}" alt="">` : ''}
        <div class="pt-racer-row">${avatarHtml(m, 'pt-mini')}<b>${medal}${esc(m.look.name)}</b>${race ? `<span>${points(s)}</span>` : ''}</div>
        ${line ? `<small>${line}</small>` : ''}
      </div>`;
    }).join('') : ''}`;
}

// ---------- the tiny chat bar (Tim: "it adds a text bar (tiny) on top left corner of the screen") ----------

const CHAT_MAX = 80;
let chatEl: HTMLElement | null = null;

/** Shows the bar while joined up from the 32123 list, on every screen, games included. */
function drawChat() {
  const on = !!role && pull;
  if (!on) { chatEl?.remove(); chatEl = null; return; }
  if (chatEl) return;
  chatEl = document.createElement('div');
  chatEl.className = 'pt-chat';
  chatEl.innerHTML = `<form><input maxlength="${CHAT_MAX}" placeholder="💬" aria-label="Message your friends" autocomplete="off" enterkeyhint="send"></form><div class="pt-chat-lines"></div>`;
  const form = chatEl.querySelector('form')!;
  const input = form.querySelector('input')!;
  // typing here never reaches the game
  for (const type of ['keydown', 'keyup', 'keypress'] as const) chatEl.addEventListener(type, (e) => {
    e.stopPropagation();
    if (type === 'keydown' && (e as KeyboardEvent).key === 'Escape') input.blur();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text) send({ t: 'chat', text: text.slice(0, CHAT_MAX) });
    input.value = '';
    input.blur();
  });
  document.body.appendChild(chatEl);
}

function showChat(from: string, text: string) {
  drawChat();
  const lines = chatEl?.querySelector('.pt-chat-lines');
  if (!lines) return;
  const el = document.createElement('div');
  el.className = 'pt-chat-line';
  el.innerHTML = `<b>${esc(from === myId ? 'You' : nameOf(from))}</b> ${esc(text)}`;
  lines.appendChild(el);
  while (lines.children.length > 4) lines.firstElementChild!.remove();
  setTimeout(() => el.remove(), 8000);
}

let toastEl: HTMLElement | null = null;
export function toast(t: string) {
  toastEl?.remove();
  const el = document.createElement('div');
  el.className = 'pt-toast';
  el.textContent = t;
  document.body.appendChild(el);
  toastEl = el;
  setTimeout(() => el.remove(), 3500);
}

function showEmote(from: string, e: string) {
  const m = members.get(from);
  if (!m) return;
  const el = document.createElement('div');
  el.className = 'pt-emote';
  el.innerHTML = `${avatarHtml(m, 'pt-mini')}<b>${esc(m.look.name)}</b> <span>${esc(e)}</span>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

let hooksOn = false;
function startHooks() {
  if (hooksOn) return;
  hooksOn = true;
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  window.addEventListener('games:stat', onStat);
  timer = setInterval(tick, 1500);
}
function stopHooks() {
  hooksOn = false;
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('keyup', onKey, true);
  window.removeEventListener('games:stat', onStat);
  if (timer) clearInterval(timer);
  timer = null;
  drawRace();
}

registerHooks({
  hosted: onHosted,
  roundOver: onRoundOver,
  route: (g) => {
    onRoute(g);
    // said Yes to a race: start it once we're in the game
    if (pendingRaceJoin && g === pendingRaceJoin.game) { startRace(pendingRaceJoin.owner, pendingRaceJoin.game, pendingRaceJoin.left); pendingRaceJoin = null; }
  },
});

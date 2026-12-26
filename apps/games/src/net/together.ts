// "Pretty much all games should be at least 4 player" (Tim). The shared way to make a one-player game a game for
// up to 8: every player runs their own copy, and this keeps them in one room and shows them to each other.
//
//   const t = together(root, { game: 'boing-up', mix });
//   t.playing(true / false)    a run started / ended
//   t.seed()                   the same number for everyone this round, so everyone gets the same course
//   t.share({ x, y })          every frame: where you are (sent 15 times a second on the fast lane)
//   t.others()                 every frame: the other players, `view` eased between what they sent
//   t.score(n)                 the number on the scoreboard
//   t.send(type, data) / t.listen(type, (from, data) => ...)   things that happen (a bonk, a gift)
//   t.world / t.setWorld(v)    one value the host keeps for everyone (a shared board, a team goal)
//   t.close()                  when the game unmounts
//
// Because your own player always runs on your own device, nothing you do waits for the network, for the host or for
// friends. The host only passes messages on. If the host leaves, the next player takes the room over.
//
// Rooms: PeerJS (../games/coop/net.ts), prefix trom-t-<game>-. Auto-join or Lobby (Tim's ⚙️ setting), Shift+click
// hosts, Party tickets, the online list and a QR code (games.trom.dev/?with=CODE#<game>) all work by themselves.
import './together.css';
import { cleanCode, joinRoom, openRoom, type Host, type Link } from '../games/coop/net';
import { getCharacter, type Character } from '../hub/character';
import { playerName } from '../hub/account';
import { autoJoinOn, autoJoinOrHost } from '../hub/joinmode';
import { advanced, modsOn } from '../hub/mods/state';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../party/link';
import { SnapBuffer } from './smooth';

export const MAX_TOGETHER = 8;
/** One color each, so everyone can tell who is who. */
export const TOGETHER_COLORS = ['#ffd23f', '#4fc3f7', '#ff6b9d', '#7ddc6a', '#ff9f43', '#b388ff', '#2fe0c8', '#f5f5f5'];
const SEND_HZ = 15;

export interface Other<S> {
  id: number;
  name: string;
  color: string;
  char: Character;
  score: number;
  playing: boolean;
  /** Where they are right now, or null if they aren't playing. In a game that asks for `seed()`, also null while they're on another course. */
  view: S | null;
}

export interface TogetherOpts<S> {
  /** The game's id in registry.ts. */
  game: string;
  /** Eases between two shared states. Left out: every number slides, everything else switches. */
  mix?: (a: S, b: S, f: number) => S;
  /** Written after the score: 'm', ' 🍪'. */
  unit?: string;
  /** How scores are written, for big clicker numbers. */
  format?: (n: number) => string;
  /** True while moving to another room would be rude (in the middle of a board game). */
  busy?: () => boolean;
  /** Only the 👥 button, no list of scores beside the game (it has its own). */
  compact?: boolean;
  /** Someone came, left, or the room changed. */
  onChange?: () => void;
  /** The host's shared value changed (also when you join). */
  onWorld?: (world: unknown) => void;
}

export interface Together<S> {
  /** In a room (maybe alone in it). */
  readonly on: boolean;
  readonly isHost: boolean;
  readonly me: number;
  readonly color: string;
  readonly name: string;
  readonly code: string;
  /** Everyone in the room, you too. */
  readonly count: number;
  readonly world: unknown;
  setWorld(v: unknown): void;
  others(): Other<S>[];
  seed(): number;
  playing(v: boolean): void;
  score(n: number): void;
  share(s: S): void;
  send(type: string, data?: unknown): void;
  listen<D = unknown>(type: string, cb: (from: Other<S>, data: D) => void): void;
  open(): void;
  /** A line at the top of the screen for a moment. */
  say(text: string): void;
  /** The box on the right edge with the 👥 button and the scores, for one more small thing. */
  readonly side: HTMLElement;
  close(): void;
}

interface Meta { name: string; char: Character; score: number; playing: boolean; course: number }
type Who = Meta & { id: number };
type Msg =
  | { t: 'hi'; meta: Meta; u?: string }
  | { t: 'meta'; meta: Partial<Meta> }
  | { t: 'you'; id: number }
  | { t: 'full' }
  | { t: 'who'; list: Who[]; base: number; round: number }
  | { t: 'world'; v: unknown }
  | { t: 's'; i?: number; k: number; s: unknown }
  | { t: 'e'; i?: number; ty: string; d: unknown };

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TESTING = new URLSearchParams(location.search).has('peer');

function slide<S>(a: S, b: S, f: number): S {
  const out = { ...b } as Record<string, unknown>, A = a as Record<string, unknown>;
  for (const k in out) { const x = A[k], y = out[k]; if (typeof x === 'number' && typeof y === 'number') out[k] = x + (y - x) * f; }
  return out as S;
}

/** A small random number maker: the same seed gives the same numbers on every device. */
export function seeded(seed: number, extra = 0) {
  let a = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(extra + 1, 0xc2b2ae35)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cleanMeta(m: Partial<Meta>, was?: Meta): Meta {
  const c = m.char && typeof m.char === 'object' ? m.char : was?.char ?? getCharacter();
  const char = { ...getCharacter() } as unknown as Record<string, string>;
  for (const k of Object.keys(char)) { const v = (c as unknown as Record<string, unknown>)[k]; if (typeof v === 'string' && /^[#\w-]{1,20}$/.test(v)) char[k] = v; }
  const n = Number(m.score ?? was?.score ?? 0);
  return {
    name: String(m.name ?? was?.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Player',
    char: char as unknown as Character,
    score: Number.isFinite(n) ? n : 0,
    playing: Boolean(m.playing ?? was?.playing),
    course: Number(m.course ?? was?.course ?? 0) || 0,
  };
}

export function together<S extends object>(root: HTMLElement, o: TogetherOpts<S>): Together<S> {
  const PREFIX = `trom-t-${o.game}-`;
  const mix = o.mix ?? slide;
  const fmt = (n: number) => (o.format ? o.format(n) : Math.floor(n).toLocaleString()) + (o.unit ?? '');
  const mine: Meta = cleanMeta({ name: partyName() ?? playerName() ?? 'Player', char: getCharacter() });

  let role: 'host' | 'friend' | null = null;
  let me = 0, code = '', base = 0, round = 0, dead = false, world: unknown = null;
  let room: Host | null = null, up: Link | null = null, stopList: (() => void) | null = null;
  const links = new Map<number, Link>();
  /** Tells the host it's you again after a dropped connection, so your old self doesn't linger in the room. */
  const uid = Math.random().toString(36).slice(2);
  const uids = new Map<number, string>();
  const who = new Map<number, Who>();
  const bufs = new Map<number, { b: SnapBuffer<S>; at: number }>();
  const cbs = new Map<string, ((from: Other<S>, d: never) => void)[]>();
  let ranThisRound = false, soloSeed = Math.floor(Math.random() * 2 ** 31), tries = 0;
  /** Counts joins and leaves, so a slow answer from an old try is ignored. */
  let turn = 0;

  // ---------- the room ----------
  const reset = () => {
    stopList?.(); stopList = null;
    for (const l of links.values()) l.close();
    links.clear(); room?.close(); room = null;
    const u = up; up = null; u?.close();
    who.clear(); bufs.clear(); uids.clear(); role = null; code = ''; me = 0;
  };
  const changed = () => { draw(); o.onChange?.(); };
  const roster = (): Msg => ({ t: 'who', list: [{ id: 0, ...mine }, ...who.values()], base, round });
  const tellAll = (m: Msg, except = -1) => { for (const [id, l] of links) if (id !== except) l.send(m); };

  /** Host: when everyone's run is over, the next one is on a new course. */
  function checkRound() {
    if (role !== 'host') return;
    const any = mine.playing || [...who.values()].some((w) => w.playing);
    if (any) ranThisRound = true;
    else if (ranThisRound) { ranThisRound = false; round++; if (who.size) partyRoundOver(o.game); }
  }

  function snapFrom(i: number, k: number, s: unknown) {
    if (typeof k !== 'number' || !s || typeof s !== 'object' || !who.has(i)) return;
    let b = bufs.get(i);
    if (!b) bufs.set(i, (b = { b: new SnapBuffer<S>(), at: 0 }));
    b.b.push(k, s as S);
    b.at = performance.now();
  }
  function eventFrom(i: number, ty: string, d: unknown) {
    const w = who.get(i);
    if (w) for (const cb of cbs.get(ty) ?? []) cb(other(w), d as never);
  }

  async function doHost(want?: string) {
    const my = ++turn;
    const r = await openRoom(PREFIX, want);
    if (dead || my !== turn) { r.close(); return; }
    reset();
    room = r; role = 'host'; code = r.code; me = 0;
    base ||= Math.floor(Math.random() * 2 ** 31);
    ranThisRound = mine.playing;
    let next = 1;
    r.onLink((l) => {
      if (role !== 'host' || room !== r) return l.close();
      if (links.size >= MAX_TOGETHER - 1) { l.send({ t: 'full' } satisfies Msg); setTimeout(() => l.close(), 500); return; }
      const id = next++;
      links.set(id, l);
      l.send({ t: 'you', id } satisfies Msg);
      l.onMessage((raw) => {
        const m = raw as Msg;
        if (!m || links.get(id) !== l) return;
        if (m.t === 'hi' || m.t === 'meta') {
          const isNew = !who.has(id);
          if (isNew && m.t === 'meta') return; // their hello, with the name, is still on its way
          if (m.t === 'hi' && typeof m.u === 'string') {
            for (const [old, u] of uids) if (u === m.u && old !== id) { const was = links.get(old); links.delete(old); who.delete(old); bufs.delete(old); uids.delete(old); was?.close(); }
            uids.set(id, m.u);
          }
          who.set(id, { id, ...cleanMeta(m.meta ?? {}, who.get(id)) });
          checkRound();
          tellAll(roster());
          if (isNew) { if (world !== null) l.send({ t: 'world', v: world } satisfies Msg); say(`${who.get(id)!.name} joined!`); }
          changed();
        } else if (m.t === 's') {
          snapFrom(id, m.k, m.s);
          for (const [j, x] of links) if (j !== id) x.sendFast({ ...m, i: id });
        } else if (m.t === 'e') {
          tellAll({ ...m, i: id }, id);
          eventFrom(id, String(m.ty), m.d);
        }
      });
      l.onClose(() => {
        if (links.get(id) !== l) return;
        links.delete(id);
        const w = who.get(id);
        who.delete(id); bufs.delete(id); uids.delete(id);
        if (w) say(`${w.name} left.`);
        checkRound(); tellAll(roster()); changed();
      });
    });
    if (!TESTING) void import('./online').then((n) => { if (room === r && !dead) stopList = n.listRoom(o.game, r.code, mine.name, () => 1 + who.size); });
    partyHosted(o.game, r.code);
    changed();
  }

  async function doJoin(raw: string) {
    const want = cleanCode(raw);
    if (!want) throw new Error('Type the code from your friend’s screen.');
    if (want === code) throw new Error('You’re already in that game.');
    const my = ++turn;
    const l = await joinRoom(PREFIX, want);
    if (dead || my !== turn) { l.close(); return; }
    await new Promise<void>((resolve, reject) => {
      let got = false;
      const timer = setTimeout(() => { l.close(); reject(new Error('Your friend’s game didn’t answer.')); }, 8000);
      l.onMessage((x) => {
        const m = x as Msg;
        if (!m) return;
        if (m.t === 'full') { clearTimeout(timer); l.close(); reject(new Error(`That game already has ${MAX_TOGETHER} players.`)); return; }
        if (m.t === 'you' && !got) {
          got = true; clearTimeout(timer);
          if (dead || my !== turn) { l.close(); return resolve(); }
          reset();
          up = l; role = 'friend'; code = want; me = m.id;
          l.send({ t: 'hi', meta: mine, u: uid } satisfies Msg);
          resolve();
          return;
        }
        if (up !== l) return;
        if (m.t === 'who') {
          base = m.base; round = m.round;
          const ids = new Set(m.list.map((w) => w.id));
          for (const id of [...who.keys()]) if (!ids.has(id)) { say(`${who.get(id)!.name} left.`); who.delete(id); bufs.delete(id); }
          for (const w of m.list) if (w.id !== me) { if (!who.has(w.id) && who.size) say(`${w.name} joined!`); who.set(w.id, { id: w.id, ...cleanMeta(w) }); }
          changed();
        } else if (m.t === 'world') { world = m.v; o.onWorld?.(world); }
        else if (m.t === 's') snapFrom(m.i ?? 0, m.k, m.s);
        else if (m.t === 'e') eventFrom(m.i ?? 0, String(m.ty), m.d);
      });
      l.onClose(() => {
        clearTimeout(timer);
        if (!got) return reject(new Error('That game just closed.'));
        if (up === l) void hostLeft();
      });
    });
  }

  /** The host left: the player who has been here longest opens the same room again and the others come back to it. */
  async function hostLeft() {
    const old = code, rank = [...who.keys()].filter((id) => id !== 0 && id < me).length;
    const alone = ![...who.keys()].some((id) => id !== 0);
    up = null; reset(); changed();
    const my = turn;
    say(alone ? 'The other player left.' : 'The host left. Getting everyone back together…');
    const still = () => !dead && my === turn && !role;
    try {
      if (rank > 0) {
        for (let i = 0; i < 4 && still(); i++) {
          await wait(1800 + i * 900);
          if (!still()) return;
          try { turn = my - 1; await doJoin(old); return; } catch { turn = my; }
        }
      }
      if (still()) await doHost(old);
    } catch { /* offline: carry on alone; the 👥 panel can try again */ }
  }

  async function auto() {
    await autoJoinOrHost({
      list: async () => (TESTING ? [] : (await import('./online')).listRooms(o.game)),
      join: doJoin, host: () => doHost(), max: MAX_TOGETHER, cancelled: () => dead || role !== null,
    });
  }

  // two players who opened the game at the same moment both host: the one with the later code moves over
  const mingle = setInterval(async () => {
    if (TESTING || dead || role !== 'host' || who.size || tries >= 10 || !autoStart || o.busy?.()) return;
    tries++;
    try {
      const r = (await (await import('./online')).listRooms(o.game)).find((g) => g.code !== code && g.players < MAX_TOGETHER && (g.players > 1 || g.code < code));
      if (r && !dead && role === 'host' && !who.size && !o.busy?.()) await doJoin(r.code);
    } catch { /* try again later */ }
  }, 30_000);

  // ---------- telling the others about you ----------
  let sent = '', lastMeta = 0, lastSnap = 0;
  function pushMeta(now = false) {
    const t = performance.now();
    if (!role || (!now && t - lastMeta < 400)) return;
    const s = `${mine.score}|${mine.playing}|${mine.course}`;
    if (s === sent) return;
    sent = s; lastMeta = t;
    if (role === 'host') { checkRound(); tellAll(roster()); } else up?.send({ t: 'meta', meta: { score: mine.score, playing: mine.playing, course: mine.course } } satisfies Msg);
    draw();
  }
  const beat = setInterval(() => pushMeta(), 250);

  /** Only a game that asked for the seed has a course. The rest are the same place for everyone, whenever they started. */
  let seeds = false;
  const seedNow = () => (role ? (Math.imul(base ^ 0x5bd1e995, round + 1) >>> 0) || 1 : soloSeed);
  function other(w: Who): Other<S> {
    const b = bufs.get(w.id);
    let view: S | null = null;
    if (b && w.playing && (!seeds || w.course === mine.course) && performance.now() - b.at < 3000) {
      const s = b.b.sample();
      if (s) view = s.a === s.b ? s.b : mix(s.a, s.b, s.f);
    }
    return { id: w.id, name: w.name, color: TOGETHER_COLORS[w.id % 8], char: w.char, score: w.score, playing: w.playing, view };
  }

  // ---------- the 👥 tab and its panel ----------
  const box = document.createElement('div');
  box.className = 'tg';
  box.innerHTML = `<div class="tg-side"><button class="tg-tab" title="Play together" aria-label="Play together">👥</button><div class="tg-who"></div></div><div class="tg-say" aria-live="polite" hidden></div>`;
  root.appendChild(box);
  const tab = box.querySelector<HTMLButtonElement>('.tg-tab')!, whoEl = box.querySelector<HTMLElement>('.tg-who')!, sayEl = box.querySelector<HTMLElement>('.tg-say')!;
  let panel: HTMLElement | null = null, msg = '', busy = false, qr = '', qrFor = '', sayT = 0;

  function say(text: string) {
    sayEl.textContent = text; sayEl.hidden = false;
    clearTimeout(sayT);
    sayT = window.setTimeout(() => { sayEl.hidden = true; }, 2600);
  }
  const ranking = () => [{ id: me, ...mine }, ...who.values()].sort((a, b) => b.score - a.score);

  function draw() {
    if (dead) return;
    const n = who.size;
    tab.textContent = n ? `👥${n + 1}` : '👥';
    whoEl.innerHTML = n && !o.compact ? ranking().map((w) => `<i class="${w.playing ? '' : 'off'}" style="--c:${TOGETHER_COLORS[w.id % 8]}"><b>${w.id === me ? 'You' : esc(w.name)}</b> ${fmt(w.score)}</i>`).join('') : '';
    if (panel) drawPanel();
  }
  function drawPanel() {
    const list = panel!.querySelector('.tg-list')!;
    list.innerHTML = role
      ? ranking().map((w) => `<li style="--c:${TOGETHER_COLORS[w.id % 8]}"><b>${esc(w.name)}</b>${w.id === me ? ' (you)' : ''}${w.id === 0 ? ' 👑' : ''}<span>${fmt(w.score)}</span></li>`).join('')
      : '<li>Just you right now.</li>';
    panel!.querySelector<HTMLElement>('.tg-room')!.hidden = !role;
    panel!.querySelector<HTMLElement>('[data-tg="host"]')!.hidden = !!role;
    panel!.querySelector<HTMLElement>('[data-tg="leave"]')!.hidden = !role;
    panel!.querySelector('.tg-code')!.textContent = code;
    panel!.querySelector('.tg-msg')!.textContent = msg;
    if (code && qrFor !== code) {
      qrFor = code; qr = '';
      const c = code;
      void import('qrcode').then((q) => q.default.toDataURL(`${location.origin}/?with=${c}#${o.game}`, { margin: 1, width: 220 })).then((u) => { if (qrFor === c) { qr = u; if (panel) drawPanel(); } }).catch(() => {});
    }
    const img = panel!.querySelector<HTMLImageElement>('.tg-qr')!;
    img.hidden = !qr; if (qr && img.src !== qr) img.src = qr;
  }
  function openPanel() {
    if (panel || dead) return;
    if (document.pointerLockElement) document.exitPointerLock();
    msg = '';
    panel = document.createElement('div');
    panel.className = 'tg-dim';
    panel.innerHTML = `<div class="tg-panel" role="dialog" aria-label="Play together">
      <button class="tg-x" data-tg="close" aria-label="Close">✕</button>
      <h2>👥 Play together</h2>
      <p>Up to ${MAX_TOGETHER} players, each on their own phone or computer.</p>
      <ul class="tg-list"></ul>
      <div class="tg-room"><img class="tg-qr" alt="QR code to join" hidden><p>Scan to join, or type the code<br><b class="tg-code"></b></p></div>
      <button class="tg-btn" data-tg="host">Host a game</button>
      <form><input maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Join code"><button class="tg-btn">Join</button></form>
      <button class="tg-btn alt" data-tg="find">Find players online</button>
      <button class="tg-btn alt" data-tg="leave">Play alone</button>
      <p class="tg-msg" aria-live="polite"></p>
    </div>`;
    const run = async (text: string, f: () => Promise<unknown>) => {
      if (busy) return;
      busy = true; msg = text; drawPanel();
      try { await f(); msg = ''; } catch (e) { msg = (e as Error).message || 'That didn’t work. Try again.'; }
      busy = false;
      if (panel) drawPanel();
    };
    panel.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-tg]')?.dataset.tg;
      if (a === 'close' || e.target === panel) return closePanel();
      if (a === 'host') void run('Making a room…', () => doHost());
      if (a === 'leave') { turn++; autoStart = false; reset(); changed(); }
      if (a === 'find') void run('Looking for players…', async () => {
        const r = (await (await import('./online')).listRooms(o.game)).filter((g) => g.code !== code && g.players < MAX_TOGETHER);
        if (!r.length) throw new Error('Nobody else is playing this right now. Show a friend your QR code!');
        await doJoin(r[0].code);
      });
    });
    panel.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = panel!.querySelector('input')!.value;
      void run('Joining…', () => doJoin(v));
    });
    // typing a code shouldn't play the game
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart', 'wheel']) {
      panel.addEventListener(ev, (e) => { e.stopPropagation(); if ((e as KeyboardEvent).key === 'Escape' && ev === 'keydown') closePanel(); });
    }
    box.appendChild(panel);
    drawPanel();
  }
  function closePanel() { panel?.remove(); panel = null; }
  tab.addEventListener('click', (e) => { e.stopPropagation(); tab.blur(); openPanel(); });
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) tab.addEventListener(ev, (e) => e.stopPropagation());

  // ---------- start ----------
  let autoStart = false;
  const ticket = partyTicket(o.game);
  const linkCode = cleanCode(new URLSearchParams(location.search).get('with') ?? '');
  const begin = async () => {
    try {
      if (ticket?.mode === 'join') await doJoin(ticket.code);
      else if (ticket) await doHost();
      else if (linkCode) {
        const u = new URL(location.href);
        u.searchParams.delete('with');
        history.replaceState(null, '', u);
        await doJoin(linkCode);
      }
      // strong mods and Advanced cards rest while others play, so people using them are left alone until they ask
      else if (autoJoinOn() && !advanced() && !modsOn().length) { autoStart = true; await auto(); }
    } catch (e) { say((e as Error).message || 'Couldn’t connect.'); }
  };
  draw();
  void begin();

  return {
    get on() { return !!role; },
    get isHost() { return role !== 'friend'; },
    get me() { return me; },
    get color() { return TOGETHER_COLORS[me % 8]; },
    get name() { return mine.name; },
    get code() { return code; },
    get count() { return 1 + who.size; },
    get world() { return world; },
    setWorld(v) { if (role === 'friend') return; world = v; tellAll({ t: 'world', v }); },
    others: () => [...who.values()].map(other),
    seed() { seeds = true; return seedNow(); },
    playing(v) {
      if (v) mine.course = seedNow();
      else if (!role) soloSeed = Math.floor(Math.random() * 2 ** 31);
      mine.playing = v;
      pushMeta(true);
    },
    score(n) { mine.score = n; },
    share(s) {
      const t = performance.now();
      if (!role || !who.size || t - lastSnap < 1000 / SEND_HZ - 4) return;
      lastSnap = t;
      const m = { t: 's', k: t / 1000, s } satisfies Msg;
      if (role === 'host') for (const l of links.values()) l.sendFast({ ...m, i: 0 });
      else up?.sendFast(m);
    },
    send(ty, d = null) {
      if (role === 'host') tellAll({ t: 'e', i: 0, ty, d });
      else up?.send({ t: 'e', ty, d } satisfies Msg);
    },
    listen(ty, cb) { cbs.set(ty, [...(cbs.get(ty) ?? []), cb as (from: Other<S>, d: never) => void]); },
    open: openPanel,
    say,
    side: box.querySelector<HTMLElement>('.tg-side')!,
    close() {
      dead = true; turn++;
      clearInterval(beat); clearInterval(mingle); clearTimeout(sayT);
      reset(); box.remove();
    },
  };
}

/** A name in the player's color, for drawing over their head on a 2D canvas. */
export function nameTag(ctx: CanvasRenderingContext2D, p: { name: string; color: string }, x: number, y: number, size = 12) {
  ctx.save();
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = size / 4; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(p.name, x, y);
  ctx.fillStyle = p.color; ctx.fillText(p.name, x, y);
  ctx.restore();
}

// Escape the Room, from Tim's handwritten page: six levels of locked rooms with keys, levers, buttons, drawers,
// secret compartments, hidden codes you read by burning paper, pneumatic tubes, screwdrivers, gas traps,
// grenades, fire extinguishers, crossbows, shields and telekinesis (I pull, A push, T throw, L levitate).
// One villain, Doctor Silas Crowe, runs through the whole story. Die and the level starts over.
// Up to 6 agents: the host's game runs the rooms (sim.ts); friends join by QR code, code or the online list,
// send the buttons they hold, move their own agent right away and draw everyone else a moment in the past
// (the shared smooth netcode in src/net/smooth.ts).
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { playerName, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { InputQueue, InputSender, SnapBuffer, lerp } from '../../net/smooth';
import { ITEM_INFO, KEY_COLORS, LEVELS, MAX_HP, MAX_PLAYERS, STEP, T, TK_MAX, VILLAIN, type Item } from './data';
import {
  DOWN, GREN, Host, LEFT, LEV, LOBBY, PULL, PUSH, RIGHT, SHIELD, SHOOT, THROW, UP, USE,
  initialState, parse, tkTargetOf, unpackP, useTargetOf, walk,
  type Body, type Fx, type Parsed, type Phase, type Seen, type Snap, type ToFriend, type ToHost,
} from './sim';
import { aimCamera, draw, type DBolt, type DFoe, type DObj, type Look, type Particle, type View } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';

const GAME_ID = 'escape-the-room';
const NAME_KEY = 'escape-the-room-name';
const SAVE_KEY = 'escape-the-room-v1';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function loadDone(): number[] {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as { done?: number[] }; return Array.isArray(s.done) ? s.done.filter((n) => Number.isInteger(n)) : []; }
  catch { return []; }
}
function saveDone(n: number) {
  const d = new Set(loadDone()); d.add(n);
  localStorage.setItem(SAVE_KEY, JSON.stringify({ done: [...d].sort() }));
}

const parsedCache = new Map<number, Parsed>();
const levelOf = (i: number) => {
  let p = parsedCache.get(i);
  if (!p) { p = parse(i >= 0 ? LEVELS[i] : LOBBY); parsedCache.set(i, p); }
  return p;
};

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Escape the Room';
    root.innerHTML = `<div class="etr">
      <canvas class="etr-canvas"></canvas>
      <div class="etr-screen"></div>
      <div class="etr-play" hidden>
        <div class="etr-top"><div class="etr-phase"></div><div class="etr-btns"><button data-a="invite">📱 Invite</button><button data-a="menu">☰</button></div></div>
        <div class="etr-hud"></div>
        <div class="etr-toasts"></div>
        <div class="etr-big" hidden></div>
        <div class="etr-lobby"></div>
        <div class="etr-story" hidden></div>
        <div class="etr-stick"><div class="etr-knob"></div></div>
        <div class="etr-pad">
          <button data-b="${PULL}" title="Pull (I)">🧲<small>I</small></button>
          <button data-b="${PUSH}" title="Push (A)">💨<small>A</small></button>
          <button data-b="${THROW}" title="Throw (T)">🤾<small>T</small></button>
          <button data-b="${LEV}" title="Levitate (L)">🪄<small>L</small></button>
          <button data-b="${GREN}" title="Grenade (G)">💣<small>G</small></button>
          <button data-b="${SHIELD}" title="Shield (Shift)">🛡️</button>
          <button data-b="${SHOOT}" title="Crossbow (Space)">🏹</button>
          <button class="big" data-b="${USE}" title="Use (E)">✋<small>E</small></button>
        </div>
        <div class="etr-pop etr-invite" hidden></div>
        <div class="etr-pop etr-keypad" hidden></div>
        <div class="etr-pop etr-pause" hidden><div class="etr-card"><h2>Paused</h2><p>The rooms keep going for everyone else.</p><button class="etr-go" data-a="resume">Keep playing</button><button class="etr-ghost" data-a="restart" data-host>🔁 Restart this level</button><button class="etr-ghost" data-a="levels" data-host>🗺️ Back to level select</button><button class="etr-ghost" data-a="leave">Leave game</button></div></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.etr')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.etr-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.etr-screen'), play = $('.etr-play');
    const phaseEl = $('.etr-phase'), hudEl = $('.etr-hud'), toastsEl = $('.etr-toasts'), bigEl = $('.etr-big');
    const lobbyEl = $('.etr-lobby'), storyEl = $('.etr-story'), inviteEl = $('.etr-invite'), keypadEl = $('.etr-keypad'), pauseEl = $('.etr-pause');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    const keyToId = new Map<number, number>();
    const sendTo = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    const queues = new Map<number, InputQueue<number>>();
    let code = '';
    let myId = -1;
    let playing = false;

    // ---------- what this player's game knows ----------
    let snap: Snap | null = null;
    const looks = new Map<number, Look>();
    const look = (id: number): Look => looks.get(id) ?? { name: '…', color: '#ccc', bot: false };
    let phase: Phase = 'lobby';
    let lvIndex = -1;
    const particles: Particle[] = [];
    const cam = { x: 0, y: 0, z: 0 };
    let shake = 0;

    // ---------- friends: your agent moves right away, everyone else is drawn a moment ago ----------
    let snaps = new SnapBuffer<Snap>(), lastSnapT = -1, sender = new InputSender<number>();
    let body: Body | null = null;
    let hist: { seq: number; b: number }[] = [];
    let tickAcc = 0, ticks = 0, offX = 0, offY = 0, freshSnap: Snap | null = null;
    function resetSmooth() {
      snaps = new SnapBuffer<Snap>(); lastSnapT = -1; sender = new InputSender<number>();
      body = null; hist = []; tickAcc = 0; offX = offY = 0; freshSnap = null;
    }
    const hasItem = (k: Item) => !!snap?.bag.some(([n, c]) => n === k && c > 0);
    const canWalk = () => phase === 'play' || phase === 'lobby';
    function reconcile(s: Snap) {
      const a = s.p.find((x) => x[0] === myId);
      const sv = a && unpackP(a);
      if (!sv || !sv.alive || !canWalk()) { body = null; hist = []; return; }
      const lv = levelOf(s.lv);
      if (!body) { body = { x: sv.x, y: sv.y, face: sv.face }; hist = []; return; }
      const ack = Number(s.ack) || 0;
      while (hist.length && hist[0].seq < ack) hist.shift();
      const h = hist[0];
      if (!h || h.seq !== ack) return;
      const was = { x: body.x, y: body.y };
      const nb: Body = { x: sv.x, y: sv.y, face: body.face };
      const shield = hasItem('shield');
      for (const e of hist.slice(1)) walk(nb, e.b, lv, s.st, STEP, shield && !!(e.b & SHIELD));
      body = nb;
      const dx = was.x - nb.x, dy = was.y - nb.y;
      if (Math.hypot(dx + offX, dy + offY) < 90) { offX += dx; offY += dy; } else { offX = 0; offY = 0; }
    }
    function friendTick(b: number) {
      if (!friend) return;
      const seq = sender.push(b);
      if (body && snap && canWalk()) {
        walk(body, b, levelOf(snap.lv), snap.st, STEP, hasItem('shield') && !!(b & SHIELD));
        hist.push({ seq, b });
        if (hist.length > 240) hist.shift();
      }
      if (++ticks % 2 === 0) friend.sendFast({ t: 'in', l: sender.packet() });
    }

    // ---------- menu ----------
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get('etr');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('etr');
      history.replaceState(history.state, '', u.toString());
    }
    let autoJoin = urlCode;

    /** Auto-join runs once, when the game first opens (not on every return to the lobby). */
    let autoTried = false;
    function showMenu(msg = '', bad = false) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      const done = loadDone();
      screen.innerHTML = `<div class="etr-card etr-menu">
        <button class="etr-back" data-a="exit">← Games</button>
        <h1>Escape<br><em>the Room</em></h1>
        <p class="etr-sub">${VILLAIN} has locked you up. Solve the rooms, dodge his traps and assassins, and stop his evil plan. ${done.length}/${LEVELS.length} levels escaped.</p>
        <label class="etr-name">Your agent name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <div class="etr-row"><button class="etr-go" data-a="host">Host a game<small>Up to ${MAX_PLAYERS} agents, join by QR code</small></button><button class="etr-go alt" data-a="solo">Play alone<small>Add helper bots if you like</small></button></div>
        <label class="etr-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="etr-join"><input class="etr-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="etr-online"><div class="etr-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="etr-online-list">Looking…</div></div>
        <p class="etr-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="etr-how"><summary>How to play</summary>
          <p>Pick one of ${LEVELS.length} levels. Search drawers, pull levers, step on buttons, unscrew vents, open secret compartments and type codes into keypads to get to the <b>escape hatch</b>. First stop whatever Crowe is up to in that level!</p>
          <p><b>Hidden codes:</b> blank paper has secret ink. Hold it to a candle or fire (E) and the numbers appear.</p>
          <p><b>Telekinesis:</b> face something and press <b>I</b> to pull it in, <b>A</b> to push it far away, <b>T</b> to throw it, <b>L</b> to levitate it (L again puts it down). Crates on floor buttons hold them down, and crates in pits make bridges.</p>
          <p><b>Fighting:</b> 🏹 crossbow (Space), 🛡️ shield (hold Shift), 💣 grenades (G pulls the pin, then T throws it). Watch out for gas vents, fire, tripwires and Crowe's assassins. If anyone is caught, the level starts over.</p>
          <p>${touchMode ? 'Drag the stick to walk. ✋ uses things.' : 'Arrow keys walk. E uses things. Hold R and U for the rules card.'}</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.etr-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.etr-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.etr-msg')!;
      const say = (t: string, isBad = false) => { msgEl.hidden = !t; msgEl.textContent = t; msgEl.classList.toggle('bad', isBad); };
      nameIn.addEventListener('input', () => { savedName = nameIn.value.trim(); localStorage.setItem(NAME_KEY, savedName); });
      codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
      const name = () => savedName || 'Agent';
      let busy = false;
      const doJoin = async (c: string) => {
        if (busy) return;
        busy = true; say('Joining…');
        try { await startFriend(c, name()); } catch (err) { busy = false; say((err as Error).message || "Couldn't join.", true); }
      };
      screen.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); void doJoin(codeIn.value); });
      screen.onclick = async (e) => {
        const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
        if (a === 'exit') onExit();
        else if (a === 'refresh') void refreshOnline();
        else if (a === 'solo' && !busy) void startHost(name(), false, true);
        else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub); }
          catch (err) { busy = false; say(`Couldn't make a code (${(err as Error).message}). You can still play alone.`, true); }
        } else if (a === 'online') {
          const c = (e.target as HTMLElement).closest<HTMLElement>('[data-code]')?.dataset.code;
          if (c) void doJoin(c);
        }
      };
      void refreshOnline();
      // Party: picked from a Party, host straight away; said Yes to an invite, join straight away
      const ticket = msg ? null : partyTicket(GAME_ID);
      if (ticket?.mode === 'join') void doJoin(ticket.code);
      else if (ticket?.mode === 'host') screen.querySelector<HTMLElement>('[data-a="host"]')!.click();
      else if (autoJoin && !msg) { const c = autoJoin; autoJoin = null; void doJoin(c); }
      else if (!msg && !autoTried && autoJoinOn()) {
        // Tim's setting on the game picker: auto-join an online game, or host one, instead of waiting in the lobby.
        autoTried = true; busy = true;
        void autoJoinOrHost({
          list: listOnline,
          join: (c) => startFriend(c, name()),
          host: () => startHost(name(), true),
          say: (t) => say(t),
          cancelled: () => !msgEl.isConnected,
        }).then((r) => { if (r === 'failed' && msgEl.isConnected) { busy = false; say('Couldn’t find or host a game online. Pick an option here instead.', true); } });
      }
    }

    async function refreshOnline() {
      const list = screen.querySelector<HTMLElement>('.etr-online-list');
      if (!list) return;
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!screen.contains(list)) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-a="online" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players}/${MAX_PLAYERS} · ${esc(g.code)}</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      } catch {
        list.innerHTML = '<i>Couldn’t load the online list.</i>';
      }
    }

    // ---------- hosting ----------
    async function startHost(name: string, pub: boolean, offline = false) {
      if (!offline) hostLink = await hostRoom();
      host = new Host();
      { const h = host; h.beforeStep = () => { for (const [id, q] of queues) h.input(id, q.next()); }; }
      const p = host.add(name);
      myId = p.id;
      for (const d of loadDone()) host.done.add(d);
      code = hostLink?.code ?? '';
      if (code) partyHosted(GAME_ID, code);
      host.onWin = () => partyRoundOver(GAME_ID);
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, s) => {
          if (!host || host.players.size >= MAX_PLAYERS) {
            // a full game: a friend takes a bot's place
            const bot = host && [...host.players.values()].find((q) => q.bot);
            if (!host || !bot) { s({ t: 'full' }); return; }
            host.remove(bot.id);
          }
          const np = host.add('Agent');
          keyToId.set(key, np.id);
          sendTo.set(key, s);
          s({ t: 'you', id: np.id });
          s({ t: 'roster', list: host.roster() });
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null) queues.delete(id);
          if (id != null && host) { const pl = host.players.get(id); host.remove(id); if (pl) toast(`${pl.name} left.`); }
        });
        hl.onMessage((key, m) => {
          const id = keyToId.get(key);
          if (id == null || !host) return;
          if (m.t === 'in') {
            if (!Array.isArray(m.l)) return;
            let q = queues.get(id);
            // a tick with no input yet: stand still but keep holding the other buttons, so nothing gets pressed twice
            if (!q) queues.set(id, (q = new InputQueue<number>(0, (last) => last & ~(UP | DOWN | LEFT | RIGHT))));
            q.receive(m.l.filter((x) => Array.isArray(x)).map(([n, b]) => [Number(n), Number(b) | 0]));
          } else if (m.t === 'hello') host.rename(id, String(m.name ?? ''));
          else if (m.t === 'code') host.enterCode(id, Number(m.i), String(m.code ?? '').slice(0, 8));
        });
        if (pub) stopListing = listMe(code, `${name}'s escape`, () => host?.players.size ?? 1);
      }
      enterPlay();
    }

    // ---------- joining ----------
    async function startFriend(c: string, name: string) {
      const link = await joinGame(c);
      friend = link;
      code = link.code;
      let gotId = false;
      link.onMessage((m) => {
        if (m.t === 'you') {
          myId = m.id; gotId = true;
          link.send({ t: 'hello', name } as ToHost);
        } else onFromHost(m);
      });
      link.onClose(() => {
        if (!playing && !gotId) return;
        leave(false);
        showMenu(gotId ? 'The host closed the game.' : 'That game is full.', true);
      });
      enterPlay();
    }

    function onFromHost(m: ToFriend) {
      if (m.t === 'roster') {
        looks.clear();
        for (const r of m.list) looks.set(r.id, { name: r.name, color: r.color, bot: r.bot });
      } else if (m.t === 's') applySnap(m);
      else if (m.t === 'fx') for (const f of m.list) onFx(f);
    }

    function applySnap(s: Snap) {
      if (!host) {
        if (s.time <= lastSnapT) return;
        lastSnapT = s.time;
        snaps.push(s.time, s);
        freshSnap = s;
      }
      const prevPhase = phase, prevLv = lvIndex;
      snap = s;
      phase = s.ph; lvIndex = s.lv;
      if (prevLv !== lvIndex) { cam.x = cam.y = 0; body = null; hist = []; }
      if (prevPhase !== phase) onPhase(prevPhase);
    }

    function onPhase(prev: Phase) {
      if (phase === 'won' && prev === 'play') {
        recordStat(GAME_ID, 'Levels escaped');
        if (lvIndex === LEVELS.length - 1) recordStat(GAME_ID, 'Crowe defeated');
        saveDone(lvIndex);
        tone(523, 0.15); setTimeout(() => tone(659, 0.15), 150); setTimeout(() => tone(784, 0.3), 300);
      }
      if (phase === 'dead') { recordStat(GAME_ID, 'Times caught'); tone(160, 0.6, 'sawtooth'); }
      if (phase === 'play' && prev === 'story') tone(660, 0.2, 'square');
      if (phase !== 'play') keypadEl.hidden = true;
    }

    // ---------- effects ----------
    function burst(x: number, y: number, color: string, n: number, speed = 220) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, max: 0.8, color, size: 3 + Math.random() * 4 });
      }
    }
    const text = (x: number, y: number, t: string, color: string, size = 16, life = 1.2) =>
      particles.push({ x, y, vx: 0, vy: -50, life, max: life, color, size, text: t });
    const mine = (f: Fx) => f.to == null || f.to === myId;

    function onFx(f: Fx) {
      const at = f.x != null && f.y != null;
      switch (f.k) {
        case 'toast': if (mine(f)) toast(f.text ?? ''); break;
        case 'say': toast(`🐦‍⬛ ${f.who === VILLAIN ? 'Crowe' : f.who}: “${f.text}”`, 'villain'); tone(110, 0.3, 'sawtooth'); break;
        case 'bad': if (f.to === myId) { toast(f.text ?? '', 'bad'); tone(150, 0.12, 'square'); } else if (f.to == null && at) text(f.x!, f.y!, f.text ?? '', '#ff6b6b', 20, 0.8); break;
        case 'boom':
          burst(f.x!, f.y!, '#ff7a2a', 30, 380); burst(f.x!, f.y!, '#ffd23f', 16, 260); burst(f.x!, f.y!, '#555', 12, 160);
          particles.push({ x: f.x!, y: f.y!, vx: 0, vy: 0, life: 0.45, max: 0.45, color: '#ffb02a', size: 90, ring: true });
          noise(0.45); shake = Math.max(shake, 0.4);
          break;
        case 'hit':
          burst(f.x!, f.y!, '#fff', 7, 160);
          tone(f.i === myId ? 140 : 300, 0.1, 'square');
          if (f.i === myId) { shake = Math.max(shake, 0.2); if (navigator.vibrate) navigator.vibrate(50); }
          break;
        case 'block': text(f.x!, f.y! - 20, f.text ?? 'Blocked!', '#9fd0ff', 15, 0.8); tone(900, 0.06, 'triangle'); break;
        case 'pick': if (at) text(f.x!, f.y! - 24, f.text ?? '', '#8dff9a', 16, 1.4); toast(`Found ${f.text}`); tone(880, 0.1); setTimeout(() => tone(1175, 0.12), 90); break;
        case 'puff':
          for (let i = 0; i < 4; i++) particles.push({ x: f.x! + (Math.random() - 0.5) * 20, y: f.y! + (Math.random() - 0.5) * 20, vx: (Math.random() - 0.5) * 30, vy: -20, life: 1, max: 1, color: 'rgba(140,230,90,.35)', size: 14, cloud: true });
          if (f.text) text(f.x!, f.y! - 20, f.text, '#d6ffb0', 15);
          break;
        case 'burn': burst(f.x!, f.y!, '#ff8a2a', 18, 120); burst(f.x!, f.y!, '#333', 8, 80); noise(0.2); break;
        case 'tube':
          if (f.x2 != null) particles.push({ x: f.x!, y: f.y!, vx: 0, vy: 0, life: 0.5, max: 0.5, color: 'rgba(240,220,160,.8)', size: 5, beam: { x2: f.x2, y2: f.y2! } });
          if (f.text) toast(`📨 ${f.text}`);
          sweep(300, 1200, 0.35);
          break;
        case 'zap':
          particles.push({ x: f.x!, y: f.y!, vx: 0, vy: 0, life: 0.6, max: 0.6, color: '#7fffd4', size: 60, ring: true });
          if (f.text) text(f.x!, f.y! - 26, f.text, '#7fffd4', 18, 1.6);
          tone(990, 0.15, 'triangle');
          break;
        case 'keypad': if (f.to === myId) openKeypad(f.i ?? -1); break;
        case 'click': if (at) { tone(420, 0.05, 'square'); if (f.text) text(f.x!, f.y! - 22, f.text, '#ffe08a', 15); } break;
        case 'fall': if (f.text) text(f.x!, f.y! - 10, f.text, '#ccc', 15); sweep(600, 120, 0.4); break;
        case 'shoot': tone(700, 0.05, 'square'); break;
        case 'tk': particles.push({ x: f.x!, y: f.y!, vx: 0, vy: 0, life: 0.3, max: 0.3, color: 'rgba(170,140,255,.85)', size: 6, beam: { x2: f.x2!, y2: f.y2! } }); sweep(500, 900, 0.15); break;
        case 'spray':
          for (let i = 0; i < 26; i++) { const k = Math.random(); particles.push({ x: lerp(f.x!, f.x2!, k) + (Math.random() - 0.5) * 30 * k, y: lerp(f.y!, f.y2!, k) + (Math.random() - 0.5) * 30 * k, vx: 0, vy: -10, life: 0.8, max: 0.8, color: 'rgba(255,255,255,.6)', size: 10, cloud: true }); }
          noise(0.4);
          break;
        case 'win': big(f.text ?? 'Escaped!', 2.5); break;
        case 'dead': big(f.text ?? 'Caught!', 2.8); shake = 0.5; break;
        case 'whoosh': sweep(200, 700, 0.2); if (f.text && at) text(f.x!, f.y! - 18, f.text, '#bff', 15); break;
        case 'code': tone(1046, 0.15, 'triangle'); break;
      }
    }

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'sine') {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0.08, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }
    function sweep(from: number, to: number, len: number) {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.setValueAtTime(from, audio.currentTime);
        o.frequency.exponentialRampToValueAtTime(to, audio.currentTime + len);
        g.gain.setValueAtTime(0.06, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }
    function noise(len: number) {
      try {
        audio ??= new AudioContext();
        const buf = audio.createBuffer(1, Math.floor(audio.sampleRate * len), audio.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
        const s = audio.createBufferSource(), g = audio.createGain();
        g.gain.value = 0.22;
        s.buffer = buf; s.connect(g).connect(audio.destination); s.start();
      } catch { /* no sound */ }
    }

    // ---------- HUD ----------
    function toast(t: string, kind = '') {
      if (!t) return;
      const d = document.createElement('div');
      d.className = `etr-toast ${kind}`;
      d.textContent = t;
      toastsEl.appendChild(d);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => d.classList.add('out'), kind === 'villain' ? 5000 : 3200);
      setTimeout(() => d.remove(), kind === 'villain' ? 5600 : 3800);
    }
    let bigUntil = 0;
    function big(t: string, secs: number) {
      bigEl.textContent = t; bigEl.hidden = false;
      bigEl.classList.remove('pop'); void bigEl.offsetWidth; bigEl.classList.add('pop');
      bigUntil = performance.now() / 1000 + secs;
    }

    let hudKey = '';
    function hud(me: Seen | undefined) {
      const lvl = lvIndex >= 0 ? LEVELS[lvIndex] : null;
      const s = snap;
      const n = s?.p.length ?? 1;
      const lv = levelOf(lvIndex);
      const stopped = lv.device < 0 || (s?.st[lv.device] ?? 0) === 1;
      const devName = lv.device >= 0 && lv.things[lv.device].def?.k === 'device' ? (lv.things[lv.device].def as { name: string }).name : '';
      phaseEl.innerHTML = phase === 'lobby' ? `<b>Agency HQ</b> · ${n}/${MAX_PLAYERS} agents${code ? ` · Code <b class="etr-codetag">${code}</b>` : ''}`
        : phase === 'dead' ? `<b>Caught!</b> Starting over in ${s?.left ?? 0}…`
        : lvl ? `<b>${lvIndex + 1}. ${esc(lvl.name)}</b> · ${phase === 'play' ? (stopped ? '🟢 Get to the escape hatch!' : `🎯 Stop the ${esc(devName)}`) : phase === 'won' ? 'Escaped!' : 'Story'}${code ? ` · <b class="etr-codetag">${code}</b>` : ''}` : '';
      if (bigUntil && performance.now() / 1000 > bigUntil) { bigEl.hidden = true; bigUntil = 0; }
      if (!s || !me) { hudEl.innerHTML = ''; hudKey = ''; return; }
      const key = `${me.hp}|${Math.round(me.tk / 10)}|${JSON.stringify(s.bag)}|${s.codes.join(',')}|${s.papers}|${phase}`;
      if (key === hudKey) return;
      hudKey = key;
      const hearts = Array.from({ length: MAX_HP }, (_, i) => `<span class="${i < me.hp ? '' : 'off'}">❤️</span>`).join('');
      const bag = s.bag.map(([k, c]) => {
        const info = ITEM_INFO[k as Item];
        if (!info) return '';
        const dot = KEY_COLORS[k] ? `<i style="background:${KEY_COLORS[k]}"></i>` : '';
        return `<div class="etr-item" title="${esc(info.name)}">${info.icon}${dot}${c > 1 || k === 'bolts' ? `<b>${c}</b>` : ''}</div>`;
      }).join('');
      hudEl.innerHTML = `<div class="etr-chip etr-life">${hearts}</div>
        <div class="etr-chip etr-tk"><span>🌀</span><div class="etr-bar"><div style="width:${Math.max(0, Math.min(100, (me.tk / TK_MAX) * 100))}%"></div></div></div>
        ${bag ? `<div class="etr-chip etr-bag">${bag}</div>` : ''}
        ${s.codes.length ? `<div class="etr-chip etr-codes">📝 Codes: <b>${s.codes.map(esc).join(' · ')}</b></div>` : ''}
        ${s.papers ? `<div class="etr-chip etr-codes">📜 ${s.papers} blank paper${s.papers > 1 ? 's' : ''}: burn at a candle (E)</div>` : ''}`;
    }

    // ---------- lobby: pick a level ----------
    let lobbyKey = '';
    function lobbyPanel() {
      if (phase !== 'lobby') { if (lobbyEl.innerHTML) { lobbyEl.innerHTML = ''; lobbyKey = ''; } return; }
      const bots = host ? [...host.players.values()].filter((o) => o.bot).length : 0;
      const ids = snap?.p.map((a) => a[0]) ?? [];
      const done = new Set([...(snap?.done ?? []), ...loadDone()]);
      const key = `${ids.map((id) => `${id}:${look(id).name}`).join('|')}#${bots}#${[...done].join(',')}#${!!host}`;
      if (key === lobbyKey) return;
      lobbyKey = key;
      lobbyEl.innerHTML = `<div class="etr-card etr-lobbycard">
        <div class="etr-players">${ids.map((id) => `<span style="--c:${look(id).color}">${esc(look(id).name)}${look(id).bot ? ' 🤖' : ''}${id === myId ? ' (you)' : ''}</span>`).join('')}</div>
        ${host ? `<div class="etr-set"><span>Helper bots 🤖</span><button data-a="bot-">−</button><b>${bots}</b><button data-a="bot+">+</button></div>
        <h3>Pick a level</h3>
        <div class="etr-levels">${LEVELS.map((l, i) => `<button data-a="level" data-i="${i}" class="${done.has(i) ? 'done' : ''}"><span class="n">${i + 1}</span><b>${esc(l.name)}</b><small>${esc(l.place)}${done.has(i) ? ' · ✓ escaped' : ''}</small></button>`).join('')}</div>`
        : '<p class="etr-wait">Walk around HQ while the host picks a level…</p>'}
      </div>`;
    }

    // ---------- story ----------
    let storyKey = '';
    function storyPanel() {
      const on = (phase === 'story' || phase === 'won') && lvIndex >= 0;
      storyEl.hidden = !on;
      if (!on) { storyKey = ''; return; }
      const lvl = LEVELS[lvIndex], lines = phase === 'story' ? lvl.intro : lvl.outro;
      const line = lines[Math.min(snap?.line ?? 0, lines.length - 1)];
      const key = `${phase}|${lvIndex}|${snap?.line}|${!!host}`;
      if (key === storyKey) return;
      storyKey = key;
      const villain = line.who === VILLAIN;
      storyEl.innerHTML = `<div class="etr-card etr-storycard ${villain ? 'villain' : ''}">
        ${phase === 'story' && (snap?.line ?? 0) === 0 ? `<div class="etr-mission">Mission ${lvIndex + 1} · ${esc(lvl.place)}</div><h2>${esc(lvl.name)}</h2><p class="etr-evil">😈 ${esc(lvl.evil)}</p>` : ''}
        ${phase === 'won' && (snap?.line ?? 0) === 0 ? `<h2>✅ Escaped: ${esc(lvl.name)}</h2>` : ''}
        <div class="etr-line"><div class="etr-face">${villain ? '🐦‍⬛' : '📻'}</div><div><b>${esc(line.who)}</b><p>${esc(line.text)}</p></div></div>
        ${host ? `<button class="etr-go" data-a="next">${(snap?.line ?? 0) + 1 >= lines.length ? (phase === 'story' ? 'Start the mission!' : 'Back to HQ') : 'Next ▶'}</button>` : '<p class="etr-wait">The host turns the pages…</p>'}
      </div>`;
    }

    // ---------- keypad ----------
    let keypadI = -1, typed = '';
    function openKeypad(i: number) {
      keypadI = i; typed = '';
      keypadEl.hidden = false;
      renderKeypad();
    }
    function renderKeypad(msg = '') {
      const codes = snap?.codes ?? [];
      keypadEl.innerHTML = `<div class="etr-card etr-keys"><h2>🔢 Keypad</h2>
        <div class="etr-display">${typed.padEnd(4, '·').split('').join(' ')}</div>
        <div class="etr-grid">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-k="${d}">${d}</button>`).join('')}<button data-k="c">⌫</button><button data-k="0">0</button><button data-k="ok" class="ok">✓</button></div>
        <p class="etr-hint">${codes.length ? `📝 Codes you found: <b>${codes.join(' · ')}</b>` : 'No code yet. Maybe some paper has hidden ink…'}</p>
        ${msg ? `<p class="etr-msg bad">${esc(msg)}</p>` : ''}
        <button class="etr-ghost" data-k="x">Close</button></div>`;
    }
    keypadEl.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
      if (!k) return;
      if (k === 'x') { keypadEl.hidden = true; return; }
      if (k === 'c') typed = typed.slice(0, -1);
      else if (k === 'ok') { submitCode(); return; }
      else if (typed.length < 6) { typed += k; tone(600 + Number(k) * 40, 0.06, 'square'); }
      renderKeypad();
    });
    function submitCode() {
      if (!typed) return;
      if (host) host.enterCode(myId, keypadI, typed);
      else friend?.send({ t: 'code', i: keypadI, code: typed });
      keypadEl.hidden = true;
    }

    async function showInvite() {
      if (!code) { toast('This game is just you (and bots), so there is no code. Host a game to invite friends.'); return; }
      const url = `${location.origin}${location.pathname}?etr=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="etr-card"><h2>Join my escape!</h2>
        <p>Scan this with a phone camera:</p><img class="etr-qr" alt="QR code to join">
        <p>Or open Escape the Room and type the code:</p><div class="etr-bigcode">${code}</div>
        <p class="etr-link">${esc(url)}</p>
        <button class="etr-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.etr-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.etr-qr')?.remove(); }
    }

    play.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      const a = btn?.dataset.a;
      if (!a) return;
      if (a === 'invite') void showInvite();
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') { pauseEl.hidden = false; for (const b of pauseEl.querySelectorAll<HTMLElement>('[data-host]')) b.hidden = !host || (b.dataset.a === 'restart' && phase !== 'play'); }
      else if (a === 'resume') pauseEl.hidden = true;
      else if (a === 'leave') { leave(true); showMenu(); }
      else if (host) {
        if (a === 'bot+') host.addBot();
        else if (a === 'bot-') host.removeBot();
        else if (a === 'level') host.pick(Number(btn!.dataset.i));
        else if (a === 'next') host.next();
        else if (a === 'restart') { host.restart(); pauseEl.hidden = true; }
        else if (a === 'levels') { host.toLobby(); pauseEl.hidden = true; }
      }
    });

    // ---------- input ----------
    const keys = new Set<string>();
    let touchBtns = 0, stickBits = 0;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const onKey = (e: KeyboardEvent) => {
      if (!playing || typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (k === 'escape') {
          if (!keypadEl.hidden) keypadEl.hidden = true;
          else if (!inviteEl.hidden) inviteEl.hidden = true;
          else pauseEl.hidden = !pauseEl.hidden;
          return;
        }
        if (!keypadEl.hidden) {
          if (/^[0-9]$/.test(k) && typed.length < 6) { typed += k; tone(600 + Number(k) * 40, 0.06, 'square'); renderKeypad(); }
          else if (k === 'backspace') { typed = typed.slice(0, -1); renderKeypad(); }
          else if (k === 'enter') submitCode();
          e.preventDefault();
          return;
        }
        if ((phase === 'story' || phase === 'won') && host && (k === 'enter' || k === ' ') && !e.repeat) { host.next(); e.preventDefault(); return; }
        keys.add(k);
        if (k.startsWith('arrow') || k === ' ') e.preventDefault();
      } else keys.delete(k);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); touchBtns = 0; stickBits = 0; };
    window.addEventListener('blur', onBlur);
    for (const b of el.querySelectorAll<HTMLButtonElement>('.etr-pad button')) {
      const bit = Number(b.dataset.b);
      const on = (e: PointerEvent) => { e.preventDefault(); touchBtns |= bit; b.classList.add('on'); b.setPointerCapture?.(e.pointerId); };
      const off = (e: PointerEvent) => { e.preventDefault(); touchBtns &= ~bit; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    // the stick: drag anywhere in the left part of the screen
    const stick = $('.etr-stick'), knob = $('.etr-knob');
    let stickId = -1, sx = 0, sy = 0;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || stickId >= 0 || e.clientX > window.innerWidth * 0.55) return;
      stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
      stick.style.left = `${sx}px`; stick.style.top = `${sy}px`; stick.classList.add('on');
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stickId) return;
      const dx = e.clientX - sx, dy = e.clientY - sy, d = Math.hypot(dx, dy);
      const k = Math.min(1, 44 / Math.max(1, d));
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      if (d < 12) { stickBits = 0; return; }
      const a = Math.atan2(dy, dx), oct = Math.round(a / (Math.PI / 4));
      const dirs = [RIGHT, RIGHT | DOWN, DOWN, DOWN | LEFT, LEFT, LEFT | UP, UP, UP | RIGHT];
      stickBits = dirs[(oct + 8) % 8];
    });
    const stickEnd = (e: PointerEvent) => { if (e.pointerId !== stickId) return; stickId = -1; stickBits = 0; stick.classList.remove('on'); knob.style.transform = ''; };
    canvas.addEventListener('pointerup', stickEnd);
    canvas.addEventListener('pointercancel', stickEnd);

    function buttons() {
      if (!pauseEl.hidden || !inviteEl.hidden || !keypadEl.hidden) return 0;
      const h = (...ks: string[]) => ks.some((k) => keys.has(k));
      return (h('arrowup') ? UP : 0) | (h('arrowdown') ? DOWN : 0) | (h('arrowleft') ? LEFT : 0) | (h('arrowright') ? RIGHT : 0)
        | (h('e', 'enter') ? USE : 0) | (h('i') ? PULL : 0) | (h('a') ? PUSH : 0) | (h('t') ? THROW : 0) | (h('l') ? LEV : 0)
        | (h(' ') ? SHOOT : 0) | (h('shift') ? SHIELD : 0) | (h('g') ? GREN : 0) | touchBtns | stickBits;
    }

    // ---------- play ----------
    function enterPlay() {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      pauseEl.hidden = true; inviteEl.hidden = true; keypadEl.hidden = true;
      phase = 'lobby'; lvIndex = -1; hudKey = ''; lobbyKey = ''; storyKey = ''; cam.x = cam.y = cam.z = 0;
      toast(touchMode ? 'Welcome to Agency HQ! Drag the stick to walk.' : 'Welcome to Agency HQ! Arrow keys walk.');
      if (host && code) setTimeout(() => void showInvite(), 300);
    }

    function leave(byMe: boolean) {
      playing = false;
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null;
      host = null;
      snap = null;
      looks.clear(); keyToId.clear(); sendTo.clear(); queues.clear(); resetSmooth();
      code = ''; myId = -1; phase = 'lobby'; lvIndex = -1;
      lobbyEl.innerHTML = ''; hudEl.innerHTML = ''; storyEl.hidden = true; bigEl.hidden = true; keypadEl.hidden = true;
    }

    let lastFrame = performance.now() / 1000, lastBroadcast = 0, raf = 0;
    const menuLv = levelOf(Math.floor(Math.random() * LEVELS.length));
    const menuSt = initialState(menuLv);

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = performance.now() / 1000;
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!playing) {
        // a room behind the menu
        aimCamera(cam, menuLv, undefined, W, H, dt);
        draw(ctx, W, H, { lv: menuLv, st: menuSt, players: [], look, me: -1, objs: menuLv.crates.map((c, i) => ({ id: i, kind: 0, x: c.x, y: c.y, v: 0, held: 0 })), foes: [], bolts: [], particles: [], time: t, cam, useT: -1, tk: null });
        return;
      }

      const b = buttons();
      if (host) {
        host.input(myId, b);
        host.tick(dt);
        if (host.rosterDirty) {
          host.rosterDirty = false;
          const r = { t: 'roster', list: host.roster() } as const;
          onFromHost(r);
          for (const s of sendTo.values()) s(r);
        }
        const s = host.snapshot();
        applySnap(s);
        const fx = host.takeFx();
        for (const f of fx) onFx(f);
        if (sendTo.size) {
          if (t - lastBroadcast > 1 / 20) {
            lastBroadcast = t;
            for (const [key, send] of sendTo) { const id = keyToId.get(key); send({ ...s, ack: id == null ? 0 : queues.get(id)?.ack ?? 0 }, true); }
          }
          if (fx.length) for (const [key, send] of sendTo) { const id = keyToId.get(key); const list = fx.filter((f) => f.to == null || f.to === id); if (list.length) send({ t: 'fx', list }); }
        }
      } else if (friend) {
        if (freshSnap) { reconcile(freshSnap); freshSnap = null; }
        tickAcc = Math.min(tickAcc + dt, 0.25);
        while (tickAcc >= STEP) { tickAcc -= STEP; friendTick(b); }
      }

      const s = snap;
      const lv = levelOf(lvIndex);
      const st = s && s.lv === lvIndex ? s.st : initialState(lv);
      // what to draw: the host draws its own game; friends draw themselves where their inputs put them
      // and everyone else between the two snapshots around a moment ago
      const smp = host ? null : snaps.sample();
      const ease = Math.exp(-dt * 12);
      offX *= ease; offY *= ease;
      let players: Seen[] = [], objs: DObj[] = [], foes: DFoe[] = [], bolts: DBolt[] = [];
      const toObj = (o: number[]): DObj => ({ id: o[0], kind: o[1], x: o[2], y: o[3], v: o[4], held: o[5] });
      const toFoe = (f: number[]): DFoe => ({ id: f[0], kind: f[1], x: f[2], y: f[3], hp: f[4], face: f[5] / 100, flags: f[6] });
      const toBolt = (q: number[]): DBolt => ({ id: q[0], x: q[1], y: q[2], vx: q[3], vy: q[4], foe: !!q[5] });
      if (s) {
        if (host || !smp || smp.b.lv !== lvIndex) {
          players = s.p.map(unpackP); objs = s.o.map(toObj); foes = s.f.map(toFoe); bolts = s.b.map(toBolt);
        } else {
          const A = new Map(smp.a.p.map((a) => [a[0], a]));
          players = smp.b.p.map((bp) => {
            const p = unpackP(bp), a = A.get(bp[0]);
            if (a && Math.hypot(a[1] - bp[1], a[2] - bp[2]) < 120) { p.x = lerp(a[1], bp[1], smp.f); p.y = lerp(a[2], bp[2], smp.f); }
            return p;
          });
          // hearts, telekinesis and what you hold come from the newest snapshot
          const latestMe = s.p.find((x) => x[0] === myId);
          const lerpList = (a: number[][], bl: number[][]) => { const m = new Map(a.map((x) => [x[0], x])); return bl.map((x) => { const o = m.get(x[0]); if (!o || Math.hypot(o[2] - x[2], o[3] - x[3]) > 150) return x; const y = x.slice(); y[2] = lerp(o[2], x[2], smp.f); y[3] = lerp(o[3], x[3], smp.f); return y; }); };
          objs = lerpList(smp.a.o, smp.b.o).map(toObj);
          foes = lerpList(smp.a.f, smp.b.f).map(toFoe);
          const ob = new Map(smp.a.b.map((x) => [x[0], x]));
          bolts = smp.b.b.map((x) => { const o = ob.get(x[0]); return toBolt(o ? [x[0], lerp(o[1], x[1], smp.f), lerp(o[2], x[2], smp.f), x[3], x[4], x[5]] : x); });
          if (latestMe) {
            const lm = unpackP(latestMe);
            players = players.filter((p) => p.id !== myId);
            if (body && lm.alive) { lm.x = body.x + offX; lm.y = body.y + offY; lm.face = body.face; }
            players.push(lm);
          }
        }
        // what you levitate floats in front of you right away
        const meP = players.find((p) => p.id === myId);
        if (meP?.held) { const o = objs.find((q) => q.id === meP.held); if (o) { o.x = meP.x + Math.cos(meP.face) * 30; o.y = meP.y + Math.sin(meP.face) * 30; } }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (!q.text && !q.ring && !q.cloud && !q.beam) { q.vx *= 0.9; q.vy *= 0.9; }
        if (q.life <= 0) particles.splice(i, 1);
      }
      const me = players.find((p) => p.id === myId);
      aimCamera(cam, lv, me, W, H, dt);
      shake = Math.max(0, shake - dt);
      const view: View = {
        lv, st, players, look, me: myId, objs, foes, bolts, particles, time: t,
        cam: shake ? { x: cam.x + (Math.random() - 0.5) * 14 * shake, y: cam.y + (Math.random() - 0.5) * 14 * shake, z: cam.z } : cam,
        useT: me && me.alive && phase === 'play' ? useTargetOf(lv, st, me) : -1,
        tk: null,
      };
      if (me && me.alive && phase === 'play' && !me.held) {
        const tg = tkTargetOf(lv, st, me, objs, foes.map((f) => ({ x: f.x, y: f.y, boss: f.kind === 3 })), myId);
        if (tg?.o != null) view.tk = objs[tg.o]; else if (tg?.f != null) view.tk = foes[tg.f];
      }
      draw(ctx, W, H, view);
      hud(me);
      lobbyPanel();
      storyPanel();
      void T;
    }
    raf = requestAnimationFrame(frame);
    showMenu();

    return () => {
      cancelAnimationFrame(raf);
      leave(true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      void audio?.close();
      root.innerHTML = '';
    };
  },
};

export default game;

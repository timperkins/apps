// Deep Sneak, from Tim's page ("make an among-us game"): an original hidden-traitor game. A crew of sea
// critters keeps the submarine "The Barnacle" running with tasks while one or two secret Sneaks ink them and
// sabotage the sub. Find a splat or ring the bell to call a meeting, talk it over, and vote someone out of the
// torpedo tube. Up to 6 players: friends join with a QR code, a code or the online list, and bots fill seats.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { playerName, recordStat } from '../../hub/account';
import { SnapBuffer, lerp } from '../../net/smooth';
import { BELL, C, FLOOR, HATCHES, LIGHTS, OUT, ROOMS, TASKS, VALVES, WALL, floatMove, hatchLinks, makeSub, move, roomAt } from './map';
import {
  BELL_RANGE, COLORS, CRITTERS, GHOST_SPEED, INK_CHOICES, INK_RANGE, MAX_PLAYERS, MEET_CHOICES, RADIUS, REPORT_RANGE, SPEED, USE_RANGE,
  Host, bodyColor, unpackP, type Body, type Chat, type Fx, type Mine, type P, type Phase, type Result, type SabKind, type Settings,
  type SnapMeet, type ToFriend, type ToHost, type Win,
} from './sim';
import { critterIcon, draw, tileSize, viewRange, type Look, type Particle, type View } from './render';
import { runTask } from './tasks';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';

const GAME_ID = 'deep-sneak';
const NAME_KEY = 'deep-sneak-name';
const LOOK_KEY = 'deep-sneak-look';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (s: number) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

type Snap = Extract<ToFriend, { t: 's' }>;
type Act = { k: 'task'; id: number } | { k: 'lights' } | { k: 'valve'; i: 0 | 1 } | { k: 'bell' } | { k: 'hatch' } | null;

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Deep Sneak';
    root.innerHTML = `<div class="ds">
      <canvas class="ds-canvas"></canvas>
      <div class="ds-screen"></div>
      <div class="ds-play" hidden>
        <div class="ds-top"><div class="ds-info"></div><div class="ds-btns"><button data-a="map">🗺️ Map</button><button data-a="invite">📱 Invite</button><button data-a="menu">☰</button></div></div>
        <div class="ds-tasks"></div>
        <div class="ds-alert" hidden></div>
        <div class="ds-toasts"></div>
        <div class="ds-banner" hidden></div>
        <div class="ds-lobby"></div>
        <div class="ds-hatchbar" hidden></div>
        <div class="ds-acts">
          <button class="ds-act ds-sabb" data-a="sabmenu" hidden>⚠️<small>Sabotage</small></button>
          <button class="ds-act ds-inkb" data-a="ink" hidden>🦑<small>Ink</small></button>
          <button class="ds-act ds-repb" data-a="report" hidden>📣<small>Report</small></button>
          <button class="ds-act ds-useb" data-a="use" hidden>✋<small>Use</small></button>
        </div>
        <button class="ds-gchat-btn" data-a="gchat" hidden>💬 Ghost chat</button>
        <div class="ds-gchat" hidden><div class="ds-chatlog"></div><form class="ds-chatform"><input maxlength="90" placeholder="Talk to other ghosts…" autocomplete="off"><button>Send</button></form></div>
        <div class="ds-stick" hidden><i></i></div>
        <div class="ds-pop ds-taskpop" hidden><div class="ds-card ds-taskcard"><div class="ds-taskhead"><h2></h2><button data-a="closetask">✕</button></div><div class="ds-taskbox"></div></div></div>
        <div class="ds-pop ds-sabpop" hidden><div class="ds-card"><h2>Sabotage!</h2>
          <button class="ds-go dark" data-a="sab-lights">💡 Lights out<small>The crew can barely see until someone flips the switches</small></button>
          <button class="ds-go flood" data-a="sab-flood">🌊 Flood<small>Two valves must be shut in 45 seconds or the Sneaks win</small></button>
          <button class="ds-ghost" data-a="closesab">Never mind</button></div></div>
        <div class="ds-full ds-reveal" hidden></div>
        <div class="ds-full ds-meet" hidden></div>
        <div class="ds-full ds-eject" hidden></div>
        <div class="ds-full ds-end" hidden></div>
        <div class="ds-pop ds-invite" hidden></div>
        <div class="ds-pop ds-mappop" data-a="closemap" hidden><div class="ds-card ds-mapcard"><canvas class="ds-mapc"></canvas><small>Tap anywhere to close</small></div></div>
        <div class="ds-pop ds-pause" hidden><div class="ds-card"><h2>Paused</h2><p>The game keeps going for everyone else.</p><button class="ds-go" data-a="resume">Keep playing</button><button class="ds-ghost" data-a="leave">Leave the sub</button></div></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ds')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.ds-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.ds-screen'), play = $('.ds-play');
    const infoEl = $('.ds-info'), tasksEl = $('.ds-tasks'), alertEl = $('.ds-alert'), toastsEl = $('.ds-toasts'), bannerEl = $('.ds-banner');
    const lobbyEl = $('.ds-lobby'), hatchBar = $('.ds-hatchbar');
    const useB = $<HTMLButtonElement>('.ds-useb'), repB = $<HTMLButtonElement>('.ds-repb'), inkB = $<HTMLButtonElement>('.ds-inkb'), sabB = $<HTMLButtonElement>('.ds-sabb');
    const gchatBtn = $('.ds-gchat-btn'), gchat = $('.ds-gchat'), stick = $('.ds-stick');
    const taskPop = $('.ds-taskpop'), taskBox = $('.ds-taskbox'), sabPop = $('.ds-sabpop');
    const revealEl = $('.ds-reveal'), meetEl = $('.ds-meet'), ejectEl = $('.ds-eject'), endEl = $('.ds-end');
    const inviteEl = $('.ds-invite'), pauseEl = $('.ds-pause'), mapPop = $('.ds-mappop'), mapC = $<HTMLCanvasElement>('.ds-mapc');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);
    const map = makeSub();

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    const keyToId = new Map<number, number>();
    const sendTo = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '';
    let myId = -1;
    let playing = false;

    // ---------- what this player's game knows ----------
    const players = new Map<number, P>();
    const looks = new Map<number, Look>();
    const shown = new Map<number, { x: number; y: number; tx: number; ty: number; moving: boolean }>();
    let snaps = new SnapBuffer<Snap>();
    let lastSnapTime = -1;
    let phase: Phase = 'lobby', end = 0, settings: Settings = { sneaks: 1, tasks: 4, ink: 25, meet: 60 };
    let bodies: Body[] = [];
    let sab: { kind: SabKind; end: number; valves: boolean[] } = { kind: '', end: 0, valves: [false, false] };
    let taskPct = 0;
    let meet: SnapMeet | null = null, res: Result | null = null, win: Win | null = null;
    let mine: Mine = { sneak: false, mates: [], tasks: [], inkAt: 0, sabAt: 0, bell: true };
    let clockOffset: number | null = null;
    const me = { x: BELL.x, y: BELL.y + 3, f: 0, tp: -1, moving: false };
    const particles: Particle[] = [];
    const chatLog: Chat[] = [];
    let myVote: number | null = null, picked: number | null = null;

    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    const myP = () => players.get(myId) ?? null;
    const look = (id: number): Look => looks.get(id) ?? { name: '…', ch: 0, color: '' };
    const iAmGhost = () => { const p = myP(); return !!p && (!p.alive || p.spec); };
    const inRound = () => phase === 'reveal' || phase === 'play' || phase === 'meet' || phase === 'eject';

    function send(m: ToHost) {
      if (host) host.handle(myId, m);
      else friend?.send(m);
    }

    // ---------- look (critter and color), saved on this device ----------
    let myLook: { ch: number; color: string } = { ch: Math.floor(Math.random() * CRITTERS.length), color: '' };
    try { const s = JSON.parse(localStorage.getItem(LOOK_KEY) || 'null'); if (s && Number.isInteger(s.ch) && s.ch >= 0 && s.ch < CRITTERS.length && COLORS.includes(s.color)) myLook = s; } catch { /* first time */ }
    const saveLook = () => localStorage.setItem(LOOK_KEY, JSON.stringify(myLook));

    // ---------- menu ----------
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get('ds');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('ds');
      history.replaceState(history.state, '', u.toString());
    }

    /** Auto-join runs once, when the game first opens (not on every return to the lobby). */
    let autoTried = false;
    function showMenu(msg = '', bad = false) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ds-card ds-menu">
        <button class="ds-back" data-a="exit">← Games</button>
        <h1>Deep <span>Sneak</span></h1>
        <p class="ds-sub">A crew of sea critters runs the submarine. One of them is secretly a <b>Sneak</b>. Do your tasks, find the splats, and vote out the Sneak before they sink the sub!</p>
        <div class="ds-crew">${CRITTERS.map((c, i) => `<img src="${critterIcon(i, c.color)}" alt="${c.name}">`).join('')}</div>
        <label class="ds-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <button class="ds-go" data-a="host">Host a game<small>Up to 6 players. Bots fill the empty seats.</small></button>
        <label class="ds-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="ds-join"><input class="ds-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="ds-online"><div class="ds-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="ds-online-list">Looking…</div></div>
        <button class="ds-ghost" data-a="solo">Play with bots only</button>
        <p class="ds-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="ds-tip">Press <b>R</b> + <b>U</b> any time for the rules.</p>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.ds-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.ds-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.ds-msg')!;
      const say = (t: string, isBad = false) => { msgEl.hidden = !t; msgEl.textContent = t; msgEl.classList.toggle('bad', isBad); };
      nameIn.addEventListener('input', () => { savedName = nameIn.value.trim(); localStorage.setItem(NAME_KEY, savedName); });
      codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
      const name = () => savedName || 'Player';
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
        else if (a === 'solo' && !busy) { busy = true; void startHost(name(), false, true); }
        else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub); }
          catch (err) { busy = false; say(`Couldn't make a code (${(err as Error).message}). You can still play with bots.`, true); }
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
      else if (urlCode && !msg) void doJoin(urlCode);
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
      setTimeout(() => (urlCode ? null : nameIn.value ? null : nameIn)?.focus(), 0);
    }

    async function refreshOnline() {
      const list = screen.querySelector<HTMLElement>('.ds-online-list');
      if (!list) return;
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!screen.contains(list)) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-a="online" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players}/${MAX_PLAYERS} aboard · ${esc(g.code)}</span></button>`).join('')
          : '<i>No subs online right now. Host one!</i>';
      } catch { list.innerHTML = '<i>Couldn’t load the online list.</i>'; }
    }

    // ---------- hosting ----------
    async function startHost(name: string, pub: boolean, offline = false) {
      if (!offline) hostLink = await hostRoom();
      host = new Host();
      const p = host.add(name);
      myId = p.id;
      host.handle(myId, { t: 'hello', name, ch: myLook.ch, color: myLook.color });
      code = hostLink?.code ?? '';
      if (code) partyHosted(GAME_ID, code);
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, s) => {
          if (!host) return;
          // a seat goes to the friend: a bot steps off if the sub is full
          if (host.players.size >= MAX_PLAYERS) host.removeBot();
          if (host.players.size >= MAX_PLAYERS) { s({ t: 'fx', list: [{ k: 'toast', text: 'That sub is full.' }] }); return; }
          const np = host.add('Player');
          keyToId.set(key, np.id);
          sendTo.set(key, s);
          s({ t: 'you', id: np.id });
          s({ t: 'roster', list: host.roster() });
          for (const c of chatLog.slice(-20)) if (!c.ghost) s({ t: 'chat', c });
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null && host) { const pl = host.players.get(id); host.remove(id); if (pl && !inRound()) toast(`${pl.name} left.`); }
        });
        hl.onMessage((key, m) => { const id = keyToId.get(key); if (id != null) host?.handle(id, m); });
        if (pub) stopListing = listMe(code, `${name}'s sub`, () => host?.players.size ?? 1);
      }
      // bots fill the seats; they step aside when friends join
      while (host.players.size < MAX_PLAYERS) host.addBot();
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
          link.send({ t: 'hello', name, ch: myLook.ch, color: myLook.color });
        } else onFromHost(m);
      });
      link.onClose(() => {
        if (!playing && !gotId) return;
        leave(false);
        showMenu(gotId ? 'The host closed the game.' : 'That sub is full.', true);
      });
      enterPlay();
    }

    function onFromHost(m: ToFriend) {
      if (m.t === 'roster') {
        looks.clear();
        for (const r of m.list) looks.set(r.id, { name: r.name, ch: r.ch, color: r.color });
        lobbyKey = ''; meetKey = '';
      } else if (m.t === 's') applySnap(m);
      else if (m.t === 'fx') for (const f of m.list) onFx(f);
      else if (m.t === 'mine') { mine = m.m; }
      else if (m.t === 'chat') addChat(m.c);
    }

    function applySnap(s: Snap) {
      if (!host) {
        if (s.time <= lastSnapTime) return;
        lastSnapTime = s.time;
        snaps.push(s.time, s);
        const sample = s.time - now();
        clockOffset = clockOffset == null ? sample : clockOffset + (sample - clockOffset) * 0.1;
      }
      const prev = phase;
      phase = s.ph; end = s.end; settings = s.set; taskPct = s.task; meet = s.meet; res = s.res; win = s.win;
      sab = { kind: s.sab[0], end: s.sab[1], valves: [s.sab[2] === 1, s.sab[3] === 1] };
      bodies = s.b.map((a) => ({ id: a[0], x: a[1], y: a[2] }));
      const seen = new Set<number>();
      for (const a of s.p) {
        const id = a[0];
        seen.add(id);
        const p = players.get(id) ?? ({} as P);
        unpackP(a, p);
        players.set(id, p);
        if (id === myId) {
          if (p.tp !== me.tp) { me.x = p.x; me.y = p.y; me.tp = p.tp; }
          continue;
        }
        const d = shown.get(id);
        if (!d || Math.hypot(d.x - p.x, d.y - p.y) > 4) shown.set(id, { x: p.x, y: p.y, tx: p.x, ty: p.y, moving: false });
        else { d.tx = p.x; d.ty = p.y; }
      }
      for (const id of [...players.keys()]) if (!seen.has(id)) { players.delete(id); shown.delete(id); }
      if (prev !== phase) onPhase(prev);
    }

    function onPhase(prev: Phase) {
      closeTask(); sabPop.hidden = true;
      revealEl.hidden = phase !== 'reveal';
      meetEl.hidden = phase !== 'meet';
      ejectEl.hidden = phase !== 'eject';
      endEl.hidden = phase !== 'end';
      if (phase === 'reveal') { revealKey = ''; showReveal(); }
      if (phase === 'meet') { myVote = null; picked = null; meetKey = ''; chatLog.length = 0; meetEl.innerHTML = ''; alarm(); }
      if (phase === 'eject') showEject();
      if (phase === 'end') showEnd(prev);
      if (phase === 'play' && prev === 'reveal') toast(mine.sneak ? 'Ink the crew when nobody is looking. Use hatches to sneak around!' : 'Do your tasks! The yellow glowing panels are yours.');
      if (phase === 'lobby') { particles.length = 0; lobbyKey = ''; chatLog.length = 0; }
    }

    function onFx(f: Fx) {
      if (f.to != null && f.to !== myId) return;
      switch (f.k) {
        case 'toast': toast(f.text ?? ''); break;
        case 'ink': {
          const seeIt = f.id === myId || iAmGhost() || mine.sneak || dist(me, { x: f.x!, y: f.y! }) < 7;
          if (seeIt) {
            burst(f.x!, f.y!, '#5b2a86', 22);
            particles.push({ x: f.x!, y: f.y! - 0.9, vx: 0, vy: -0.7, life: 1.4, max: 1.4, color: '#c79bff', size: 0.5, text: 'SPLAT!' });
            tone(140, 0.35, 'sawtooth');
          }
          if (f.id === myId) { banner('You got inked! 👻', 3); if (navigator.vibrate) navigator.vibrate(200); closeTask(); }
          break;
        }
        case 'meet': break;
        case 'sab':
          toast(f.text === 'flood' ? '🌊 FLOOD! Shut both valves before time runs out!' : '💡 Lights out! Flip the switches in the hallway by the Engine Room.');
          alarm();
          break;
        case 'fixed': toast(f.text ?? 'Fixed!'); tone(880, 0.3); break;
        case 'done': tone(990, 0.15); setTimeout(() => tone(1320, 0.2), 120); recordStat(GAME_ID, 'Tasks done'); break;
        case 'hatch': if (mine.sneak || iAmGhost()) burst(f.x!, f.y!, '#9aa5b0', 10); tone(220, 0.1, 'square'); break;
      }
    }

    function burst(x: number, y: number, color: string, n: number) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.5, max: 1, color, size: 0.07 + Math.random() * 0.08 });
      }
    }

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'sine', vol = 0.1) {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(vol, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }
    function alarm() { for (let i = 0; i < 4; i++) setTimeout(() => tone(i % 2 ? 520 : 780, 0.22, 'square', 0.07), i * 230); }

    // ---------- HUD ----------
    function toast(text: string) {
      if (!text) return;
      const t = document.createElement('div');
      t.className = 'ds-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 3) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 4000);
      setTimeout(() => t.remove(), 4600);
    }
    let bannerUntil = 0;
    function banner(text: string, secs: number) {
      bannerEl.textContent = text;
      bannerEl.hidden = false;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      bannerUntil = now() + secs;
    }

    /** What the Use button would do here. */
    function useHere(): Act {
      const p = myP();
      if (!p || phase !== 'play') return null;
      if (p.hatch >= 0) return null;
      if (p.alive && !p.spec) {
        if (sab.kind === 'lights' && !mine.sneak && dist(me, LIGHTS) < USE_RANGE) return { k: 'lights' };
        if (sab.kind === 'flood') for (const i of [0, 1] as const) if (!sab.valves[i] && dist(me, VALVES[i]) < USE_RANGE) return { k: 'valve', i };
      }
      if (!mine.sneak && !p.spec) for (const [id, done] of mine.tasks) if (!done && dist(me, TASKS[id]) < USE_RANGE) return { k: 'task', id };
      if (p.alive && !p.spec && dist(me, BELL) < BELL_RANGE && mine.bell && sab.kind !== 'flood') return { k: 'bell' };
      if (p.alive && mine.sneak && HATCHES.some((h) => dist(h, me) < USE_RANGE)) return { k: 'hatch' };
      return null;
    }
    function bodyHere(): Body | null {
      const p = myP();
      if (!p || !p.alive || p.spec || phase !== 'play' || p.hatch >= 0) return null;
      return bodies.find((b) => dist(b, me) < REPORT_RANGE) ?? null;
    }
    function inkTarget(): P | null {
      const p = myP();
      if (!p || !p.alive || !mine.sneak || phase !== 'play' || p.hatch >= 0) return null;
      let best: P | null = null, bd = INK_RANGE;
      for (const o of players.values()) {
        if (o.id === myId || !o.alive || o.spec || o.hatch >= 0 || mine.mates.includes(o.id)) continue;
        const s = shown.get(o.id) ?? o;
        const d = dist(s, me);
        if (d < bd) { bd = d; best = o; }
      }
      return best;
    }

    let hudKey = '';
    function hud() {
      const t = hostTime(), p = myP();
      const alive = [...players.values()].filter((o) => o.alive && !o.spec).length;
      infoEl.innerHTML = phase === 'lobby'
        ? `<b>Lobby</b> · ${players.size}/${MAX_PLAYERS} aboard${code ? ` · Code <b class="ds-codetag">${code}</b>` : ''}`
        : `<div class="ds-tbar"><span>Crew tasks</span><i style="width:${Math.round(taskPct * 100)}%"></i></div><small>${alive} critters left${code ? ` · Code <b class="ds-codetag">${code}</b>` : ''}</small>`;
      // my tasks
      const tk = phase === 'play' || phase === 'reveal' ? `${mine.tasks.map(([id, done]) => `${mine.sneak ? 'fake' : done}:${id}`).join(',')}|${mine.sneak}|${iAmGhost()}` : '';
      if (tk !== hudKey) {
        hudKey = tk;
        if (!tk) tasksEl.innerHTML = '';
        else {
          const head = mine.sneak
            ? `<b class="sneak">🦑 You are a Sneak!</b><small>Ink the crew, sabotage, use hatches. These tasks are fake: pretend to do them.</small>`
            : iAmGhost() ? '<b>👻 You are a ghost</b><small>Finish your tasks to help the crew win.</small>' : '<b>Your tasks</b>';
          tasksEl.innerHTML = `${head}<ul>${mine.tasks.map(([id, done]) => `<li class="${done && !mine.sneak ? 'done' : ''}">${TASKS[id].icon} ${esc(roomAt(map, TASKS[id].x, TASKS[id].y))}: ${esc(TASKS[id].name)}</li>`).join('')}</ul>`;
        }
      }
      // sabotage alert
      if (sab.kind && phase === 'play') {
        alertEl.hidden = false;
        alertEl.innerHTML = sab.kind === 'flood'
          ? `🌊 FLOOD! ${fmt(sab.end - t)} <small>Valves: ${VALVES.map((v, i) => `${roomAt(map, v.x, v.y)} ${sab.valves[i] ? '✅' : '❌'}`).join(' · ')}</small>`
          : '💡 LIGHTS OUT! <small>Flip the switches in the hallway by the Engine Room</small>';
      } else alertEl.hidden = true;
      if (bannerUntil && now() > bannerUntil) { bannerEl.hidden = true; bannerUntil = 0; }

      // action buttons
      const playingNow = phase === 'play' && !!p;
      const act = useHere();
      const climb = playingNow && p!.hatch >= 0;
      useB.hidden = !playingNow;
      useB.disabled = !act && !climb;
      useB.innerHTML = climb ? '🪜<small>Climb out</small>' : act?.k === 'task' ? `${TASKS[act.id].icon}<small>Do task</small>` : act?.k === 'bell' ? '🔔<small>Meeting</small>' : act?.k === 'hatch' ? '🕳️<small>Hatch</small>' : act?.k === 'lights' ? '💡<small>Fix</small>' : act?.k === 'valve' ? '🔧<small>Valve</small>' : '✋<small>Use</small>';
      const body = bodyHere();
      repB.hidden = !playingNow || !p?.alive || !!p?.spec;
      repB.disabled = !body;
      const sneakNow = playingNow && mine.sneak && !!p?.alive;
      inkB.hidden = !sneakNow;
      const inkWait = Math.max(0, mine.inkAt - t);
      inkB.disabled = inkWait > 0 || !inkTarget();
      inkB.innerHTML = inkWait > 0 ? `<b>${Math.ceil(inkWait)}</b><small>Ink</small>` : '🦑<small>Ink</small>';
      sabB.hidden = !sneakNow;
      const sabWait = Math.max(0, mine.sabAt - t);
      sabB.disabled = sabWait > 0 || !!sab.kind;
      sabB.innerHTML = sabWait > 0 ? `<b>${Math.ceil(sabWait)}</b><small>Sabotage</small>` : '⚠️<small>Sabotage</small>';
      // in a hatch
      const inHatch = playingNow && p!.hatch >= 0;
      hatchBar.hidden = !inHatch;
      if (inHatch) {
        const k = `h${p!.hatch}`;
        if (hatchBar.dataset.k !== k) {
          hatchBar.dataset.k = k;
          hatchBar.innerHTML = `<b>🕳️ In the hatch under ${esc(roomAt(map, HATCHES[p!.hatch].x, HATCHES[p!.hatch].y))}</b>
            ${hatchLinks(p!.hatch).map((j, n) => `<button data-hatch="${j}">${touchMode ? '' : `${n + 1} · `}Go to ${esc(roomAt(map, HATCHES[j].x, HATCHES[j].y))}</button>`).join('')}
            <button class="out" data-hatch="out">${touchMode ? '' : 'E · '}Climb out</button>`;
        }
      } else hatchBar.dataset.k = '';
      // ghost chat
      const ghostTalk = iAmGhost() && (phase === 'play' || phase === 'eject');
      gchatBtn.hidden = !ghostTalk || !gchat.hidden;
      if (!ghostTalk) gchat.hidden = true;
      if (!mapPop.hidden && now() - mapAt > 0.25) drawMap();
      lobbyPanel();
      if (phase === 'reveal') showReveal();
      if (phase === 'meet') meetPanel();
      if (phase === 'end') endTimer();
    }

    // ---------- lobby ----------
    let lobbyKey = '';
    function lobbyPanel() {
      if (phase !== 'lobby') { if (lobbyEl.innerHTML) { lobbyEl.innerHTML = ''; lobbyKey = ''; } return; }
      const bots = host ? [...host.players.values()].filter((o) => o.bot).length : 0;
      const list = [...players.values()].map((o) => `${o.id}:${look(o.id).name}:${look(o.id).ch}:${look(o.id).color}`).join('|');
      const key = `${list}#${JSON.stringify(settings)}#${bots}#${myLook.ch}${myLook.color}`;
      if (key === lobbyKey) return;
      lobbyKey = key;
      const n = players.size;
      const needed = 3;
      lobbyEl.innerHTML = `<div class="ds-card ds-lobbycard">
        <div class="ds-pick">${CRITTERS.map((c, i) => `<button data-ch="${i}" class="${myLook.ch === i ? 'on' : ''}" title="${c.name}"><img src="${critterIcon(i, bodyColor(i, myLook.color))}" alt=""><small>${c.name}</small></button>`).join('')}</div>
        <div class="ds-colors">${COLORS.map((c) => `<button data-color="${c}" class="${myLook.color === c ? 'on' : ''}" style="--c:${c || CRITTERS[myLook.ch].color}" title="${c ? 'Color' : 'Normal color'}">${c ? '' : '★'}</button>`).join('')}</div>
        <div class="ds-players">${[...players.values()].map((o) => `<span><img src="${critterIcon(look(o.id).ch, bodyColor(look(o.id).ch, look(o.id).color))}" alt="">${esc(look(o.id).name)}${o.id === myId ? ' (you)' : ''}</span>`).join('')}</div>
        ${host ? `<div class="ds-set">
          <div><span>Sneaks</span><button data-a="sn-">−</button><b title="${settings.sneaks ? '' : 'One or two: nobody knows!'}">${settings.sneaks ? Math.min(settings.sneaks, host.maxSneaks()) : '1 or 2?'}</b><button data-a="sn+">+</button></div>
          <div><span>Tasks each</span><button data-a="tk-">−</button><b>${settings.tasks}</b><button data-a="tk+">+</button></div>
          <div><span>Ink wait</span><button data-a="ik-">−</button><b>${settings.ink}s</b><button data-a="ik+">+</button></div>
          <div><span>Meetings</span><button data-a="mt-">−</button><b>${settings.meet}s</b><button data-a="mt+">+</button></div>
          <div><span>Bots</span><button data-a="bot-">−</button><b>${bots}</b><button data-a="bot+" ${n >= MAX_PLAYERS ? 'disabled' : ''}>+</button></div>
        </div>
        <button class="ds-go" data-a="start" ${n >= needed ? '' : 'disabled'}>${n >= needed ? 'Dive! 🌊' : `Need ${needed} critters (invite or add bots)`}</button>`
        : `<p class="ds-wait">Waiting for the host to dive… (${settings.sneaks || '1 or 2'} Sneak${settings.sneaks === 1 ? '' : 's'}, ${settings.tasks} tasks each)</p>`}
      </div>`;
    }

    // ---------- reveal ----------
    // a friend's role can arrive a moment after the reveal starts: redraw it when it does
    let revealKey = '';
    function showReveal() {
      const rk = `${mine.sneak}|${mine.mates.join(',')}|${players.size}`;
      if (rk === revealKey) return;
      const firstShow = !revealKey;
      revealKey = rk;
      const sneakCount = settings.sneaks;
      revealEl.className = `ds-full ds-reveal ${mine.sneak ? 'sneak' : 'crew'}`;
      const team = mine.sneak ? [myId, ...mine.mates] : [...players.keys()];
      revealEl.innerHTML = `<div class="ds-revealbox">
        <small>You are</small>
        <h1>${mine.sneak ? '🦑 A SNEAK' : 'CREW'}</h1>
        <div class="ds-row">${team.map((id) => `<figure><img src="${critterIcon(look(id).ch, bodyColor(look(id).ch, look(id).color))}" alt=""><figcaption>${esc(look(id).name)}</figcaption></figure>`).join('')}</div>
        <p>${mine.sneak ? (mine.mates.length ? 'Your fellow Sneak is shown in red. Ink the crew without getting caught!' : 'Ink the crew without getting caught!') : `${players.size >= 5 && sneakCount !== 1 ? (sneakCount ? 'Two Sneaks are' : 'One or two Sneaks are') : 'A Sneak is'} hiding on board. Do your tasks and stay sharp!`}</p>
      </div>`;
      if (firstShow || mine.sneak) tone(mine.sneak ? 180 : 520, 0.6, mine.sneak ? 'sawtooth' : 'triangle');
    }

    // ---------- meetings ----------
    let meetKey = '';
    function meetPanel() {
      if (!meet) return;
      const t = hostTime();
      const ghost = iAmGhost();
      const timer = meetEl.querySelector<HTMLElement>('.ds-mtimer');
      if (timer) timer.textContent = fmt(end - t);
      const key = `${meet.caller}|${meet.voted.join(',')}|${myVote}|${picked}|${[...players.values()].map((o) => `${o.id}${o.alive ? 1 : 0}`).join(',')}|${[...looks.values()].map((l) => l.name).join(',')}`;
      if (key === meetKey) return;
      const first = !meetKey;
      meetKey = key;
      const caller = look(meet.caller).name;
      const title = meet.body >= 0 ? `📣 ${esc(caller)} found ${esc(look(meet.body).name)}'s splat in ${esc(meet.room)}!` : `🔔 ${esc(caller)} rang the bell!`;
      const cards = [...players.values()].filter((o) => !o.spec).map((o) => {
        const L = look(o.id), voted = meet!.voted.includes(o.id);
        const cls = [o.alive ? '' : 'dead', picked === o.id ? 'picked' : '', myVote === o.id ? 'mine' : '', mine.sneak && mine.mates.includes(o.id) ? 'mate' : ''].join(' ');
        return `<button class="ds-vcard ${cls}" data-vote="${o.id}" ${!o.alive || ghost || myVote !== null ? 'disabled' : ''}>
          <img src="${critterIcon(L.ch, bodyColor(L.ch, L.color), !o.alive)}" alt=""><b>${esc(L.name)}${o.id === myId ? ' (you)' : ''}</b>
          ${o.id === meet!.caller ? '<i class="tag">📣</i>' : ''}${voted && o.alive ? '<i class="voted">✔ voted</i>' : ''}${!o.alive ? '<i class="voted">👻</i>' : ''}
          ${picked === o.id && myVote === null ? '<span class="ds-confirm" data-confirm="1">Vote!</span>' : ''}</button>`;
      }).join('');
      const listHtml = `<div class="ds-vgrid">${cards}</div>
        <div class="ds-vfoot">${ghost ? '<p>Ghosts can\'t vote, but you can watch (and talk to other ghosts).</p>'
          : myVote !== null ? `<p>You voted ${myVote === -1 ? 'to skip' : 'for ' + esc(look(myVote).name)}. Waiting for the others…</p>`
          : `<button class="ds-ghost" data-vote="-1">Skip vote</button><p>Tap someone to vote them out, or skip.</p>`}</div>`;
      if (first) {
        meetEl.innerHTML = `<div class="ds-meetbox">
          <div class="ds-mhead"><h2>${title}</h2><span class="ds-mtimer">${fmt(end - t)}</span></div>
          <div class="ds-mbody"><div class="ds-mvote"></div>
            <div class="ds-mchat"><div class="ds-chatlog"></div>
              <div class="ds-quick">${['Where?', 'Who?', 'I was doing tasks', 'I saw something!', 'Skip!', 'It\'s not me!'].map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
              <form class="ds-chatform"><input maxlength="90" placeholder="${ghost ? 'Talk to other ghosts…' : 'Say something…'}" autocomplete="off"><button>Send</button></form></div></div></div>`;
        renderChat();
      }
      meetEl.querySelector('.ds-mvote')!.innerHTML = listHtml;
    }

    meetEl.addEventListener('click', (e) => {
      const tg = e.target as HTMLElement;
      const q = tg.closest<HTMLElement>('[data-q]')?.dataset.q;
      if (q) { send({ t: 'chat', text: q }); return; }
      const vb = tg.closest<HTMLElement>('[data-vote]');
      if (!vb || iAmGhost() || myVote !== null || phase !== 'meet') return;
      const id = Number(vb.dataset.vote);
      if (id === -1) { myVote = -1; send({ t: 'vote', id: -1 }); tone(400, 0.15); return; }
      if (tg.closest('[data-confirm]') && picked === id) { myVote = id; send({ t: 'vote', id }); tone(600, 0.15); return; }
      picked = picked === id ? null : id;
    });
    el.addEventListener('submit', (e) => {
      const form = (e.target as HTMLElement).closest<HTMLFormElement>('.ds-chatform');
      if (!form) return;
      e.preventDefault();
      const input = form.querySelector('input')!;
      const text = input.value.trim();
      if (text) send({ t: 'chat', text });
      input.value = '';
    });

    function addChat(c: Chat) {
      chatLog.push(c);
      if (chatLog.length > 60) chatLog.shift();
      renderChat();
      if (c.from !== myId) tone(c.ghost ? 1200 : 900, 0.06, 'triangle', 0.05);
    }
    function renderChat() {
      for (const log of el.querySelectorAll<HTMLElement>('.ds-chatlog')) {
        log.innerHTML = chatLog.map((c) => {
          const L = look(c.from);
          return `<div class="ds-msgline${c.ghost ? ' ghost' : ''}"><img src="${critterIcon(L.ch, bodyColor(L.ch, L.color), c.ghost)}" alt=""><div><b style="color:${bodyColor(L.ch, L.color)}">${esc(L.name)}${c.ghost ? ' 👻' : ''}</b><span>${esc(c.text)}</span></div></div>`;
        }).join('');
        log.scrollTop = log.scrollHeight;
      }
    }

    // ---------- eject and end ----------
    function showEject() {
      const r = res;
      if (!r) return;
      const o = r.out >= 0 ? look(r.out) : null;
      const text = o ? `${o.name} was launched out of the torpedo tube…` : r.tie ? 'It was a tie. Nobody was launched.' : 'Nobody was launched. (Skipped)';
      const after = o ? (r.sneak ? `${o.name} WAS a Sneak! 🦑` : `${o.name} was not a Sneak. 😢`) : '';
      const tally = r.tally.map(([id, n]) => `${esc(look(id).name)} ${'🗳️'.repeat(n)}`).join(' · ') + (r.skip ? ` · Skip ${'🗳️'.repeat(r.skip)}` : '');
      ejectEl.innerHTML = `<div class="ds-ejectbox">
        <div class="ds-tube"></div>
        ${o ? `<img class="ds-fly" src="${critterIcon(o.ch, bodyColor(o.ch, o.color))}" alt="">` : ''}
        <h2 class="ds-type">${esc(text)}</h2>
        <h3 class="ds-after">${esc(after)}</h3>
        <p class="ds-tally">${tally || 'No votes'}</p>
      </div>`;
      tone(o ? 300 : 500, 0.5, 'triangle');
      if (o) setTimeout(() => tone(r.sneak ? 880 : 200, 0.6), 2600);
    }

    function showEnd(prev: Phase) {
      const w = win;
      if (!w) return;
      const p = myP();
      const iWasSneak = w.who.includes(myId);
      const iWon = w.sneaks === iWasSneak;
      endEl.className = `ds-full ds-end ${w.sneaks ? 'sneak' : 'crew'}`;
      endEl.innerHTML = `<div class="ds-revealbox">
        <h1>${w.sneaks ? '🦑 SNEAKS WIN!' : '🎉 CREW WINS!'}</h1>
        <p>${esc(w.text)}</p>
        <small>${w.who.length === 1 ? 'The Sneak was' : 'The Sneaks were'}</small>
        <div class="ds-row">${w.who.map((id) => `<figure><img src="${critterIcon(look(id).ch, bodyColor(look(id).ch, look(id).color))}" alt=""><figcaption>${esc(look(id).name)}</figcaption></figure>`).join('')}</div>
        <p class="ds-you">${p && !p.spec ? (iWon ? 'You won! 🏆' : 'You lost this time.') : ''}</p>
        <small class="ds-endt"></small>
      </div>`;
      if (host) partyRoundOver(GAME_ID);
      if (prev !== 'lobby' && p && !p.spec) {
        recordStat(GAME_ID, 'Games played');
        if (iWon) recordStat(GAME_ID, iWasSneak ? 'Wins as a Sneak' : 'Wins as crew');
      }
      if (iWon) { tone(660, 0.2); setTimeout(() => tone(880, 0.2), 180); setTimeout(() => tone(1100, 0.4), 360); } else tone(200, 0.6, 'sawtooth');
    }
    function endTimer() {
      const s = endEl.querySelector<HTMLElement>('.ds-endt');
      if (s) s.textContent = `Back to the lobby in ${Math.max(0, Math.ceil(end - hostTime()))}…`;
    }

    // ---------- tasks and fixing ----------
    let stopTask: (() => void) | null = null;
    let taskOpen: Act = null;
    function openTask(act: Exclude<Act, null>) {
      closeTask();
      taskOpen = act;
      taskPop.hidden = false;
      const h2 = taskPop.querySelector('h2')!;
      const finish = (m: ToHost, msg?: string) => { send(m); if (msg) toast(msg); closeTask(); };
      if (act.k === 'task') {
        const def = TASKS[act.id];
        h2.textContent = `${def.icon} ${def.name}`;
        stopTask = runTask(taskBox, def, () => finish({ t: 'done', task: def.id }), (f) => tone(f, 0.08, 'triangle', 0.06));
      } else if (act.k === 'lights') {
        h2.textContent = '💡 Flip the light switches';
        stopTask = switches(() => finish({ t: 'fix', k: 'lights' }));
      } else if (act.k === 'valve') {
        h2.textContent = `🔧 Shut valve ${act.i + 1}`;
        stopTask = valve(() => finish({ t: 'fix', k: act.i }));
      }
    }
    function closeTask() {
      stopTask?.(); stopTask = null;
      taskOpen = null;
      taskPop.hidden = true;
      taskBox.innerHTML = '';
    }
    function switches(done: () => void) {
      const on = [false, true, false, false, true].sort(() => Math.random() - 0.5);
      taskBox.innerHTML = `<p class="ds-thelp">Flip every switch up.</p><div class="ds-switches">${on.map((v, i) => `<button data-sw="${i}" class="${v ? 'up' : ''}"><i></i></button>`).join('')}</div>`;
      const click = (e: Event) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sw]');
        if (!b) return;
        const i = Number(b.dataset.sw);
        on[i] = !on[i]; b.classList.toggle('up', on[i]); tone(on[i] ? 700 : 400, 0.06, 'square', 0.05);
        if (on.every(Boolean)) setTimeout(done, 250);
      };
      taskBox.addEventListener('click', click);
      return () => taskBox.removeEventListener('click', click);
    }
    function valve(done: () => void) {
      let turns = 0;
      taskBox.innerHTML = `<p class="ds-thelp">Tap the wheel to turn it shut. <b class="ds-hits">0 / 5</b></p><button class="ds-wheel">🛞</button>`;
      const w = taskBox.querySelector<HTMLElement>('.ds-wheel')!, hits = taskBox.querySelector<HTMLElement>('.ds-hits')!;
      w.onclick = () => { turns++; w.style.transform = `rotate(${turns * 72}deg)`; hits.textContent = `${turns} / 5`; tone(300 + turns * 80, 0.08, 'square', 0.05); if (turns >= 5) setTimeout(done, 250); };
      return () => {};
    }

    function doUse() {
      if (!playing || phase !== 'play') return;
      const p = myP();
      if (p && p.hatch >= 0) { send({ t: 'hatch', to: 'out' }); return; }
      const act = useHere();
      if (!act) return;
      if (act.k === 'bell') { send({ t: 'bell' }); return; }
      if (act.k === 'hatch') { send({ t: 'hatch', to: 'in' }); return; }
      openTask(act);
    }
    function doReport() { const b = bodyHere(); if (b) send({ t: 'report', id: b.id }); }
    function doInk() { const v = inkTarget(); if (v && hostTime() >= mine.inkAt) send({ t: 'ink', id: v.id }); }
    function doSabMenu() { if (mine.sneak && phase === 'play' && hostTime() >= mine.sabAt && !sab.kind && myP()?.alive) sabPop.hidden = !sabPop.hidden; }

    // ---------- the map (Tim: the sub is a big donut, so you can't see all of it; this shows where things are) ----------
    let mapAt = 0;
    function drawMap() {
      mapAt = now();
      const box = Math.min(window.innerWidth - 60, window.innerHeight - 120, 560);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      mapC.style.width = mapC.style.height = `${box}px`;
      mapC.width = mapC.height = Math.round(box * dpr);
      const g = mapC.getContext('2d')!;
      const T = (box * dpr) / map.w;
      g.clearRect(0, 0, mapC.width, mapC.height);
      g.fillStyle = '#0b2f4f'; g.beginPath(); g.arc(C * T, C * T, (map.w / 2) * T, 0, Math.PI * 2); g.fill();
      for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
        const t = map.tiles[y * map.w + x];
        if (t === OUT) continue;
        const r = map.room[y * map.w + x];
        g.fillStyle = t === WALL ? '#9aa7b6' : t === FLOOR ? (r >= 0 ? ROOMS[r].floor : ROOMS[10].floor) : '#2b3138';
        g.fillRect(x * T, y * T, T + 0.5, T + 0.5);
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 ${Math.round(T * 1.25)}px system-ui, sans-serif`;
      ROOMS.forEach((r, i) => { if (i === 10) return; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(r.name, r.lx * T, r.ly * T); });
      const dot = (x: number, y: number, c: string, rad = 0.8) => { g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = T * 0.2; g.beginPath(); g.arc(x * T, y * T, rad * T, 0, Math.PI * 2); g.fill(); g.stroke(); };
      dot(BELL.x, BELL.y, '#e53935', 0.9);
      if (phase === 'play') {
        for (const [id, done] of mine.tasks) if (!done || mine.sneak) dot(TASKS[id].x, TASKS[id].y, mine.sneak ? '#ff8a8a' : '#ffe14d');
        if (sab.kind === 'flood') VALVES.forEach((v, i) => { if (!sab.valves[i]) dot(v.x, v.y, '#ff3030', 1.1); });
        if (sab.kind === 'lights') dot(LIGHTS.x, LIGHTS.y, '#ffe14d', 1.1);
        if (mine.sneak) for (const h of HATCHES) dot(h.x, h.y, '#7b2fbf', 0.6);
      }
      dot(me.x, me.y, '#ffffff', 1.1);
      g.fillStyle = '#13203a'; g.font = `900 ${Math.round(T * 1.1)}px system-ui, sans-serif`; g.fillText('YOU', me.x * T, (me.y - 2) * T);
    }

    // ---------- invite ----------
    async function showInvite() {
      if (!code) { toast('This game is just you and bots, so there is no code.'); return; }
      const url = `${location.origin}${location.pathname}?ds=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="ds-card"><h2>Join my sub!</h2>
        <p>Scan this with a phone camera:</p><img class="ds-qr" alt="QR code to join">
        <p>Or open Deep Sneak and type the code:</p><div class="ds-bigcode">${code}</div>
        <p class="ds-link">${esc(url)}</p>
        <button class="ds-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.ds-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.ds-qr')?.remove(); }
    }

    play.addEventListener('click', (e) => {
      const tg = e.target as HTMLElement;
      const hb = tg.closest<HTMLElement>('[data-hatch]');
      if (hb) { const to = hb.dataset.hatch!; send({ t: 'hatch', to: to === 'out' ? 'out' : Number(to) }); return; }
      const ch = tg.closest<HTMLElement>('[data-ch]');
      if (ch) { myLook.ch = Number(ch.dataset.ch); saveLook(); send({ t: 'look', ...myLook }); lobbyKey = ''; tone(700, 0.1); return; }
      const col = tg.closest<HTMLElement>('[data-color]');
      if (col) { myLook.color = col.dataset.color ?? ''; saveLook(); send({ t: 'look', ...myLook }); lobbyKey = ''; tone(800, 0.08); return; }
      const a = tg.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'invite') void showInvite();
      else if (a === 'map') { mapPop.hidden = false; drawMap(); }
      else if (a === 'closemap') mapPop.hidden = true;
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') pauseEl.hidden = false;
      else if (a === 'resume') pauseEl.hidden = true;
      else if (a === 'leave') { leave(true); showMenu(); }
      else if (a === 'closetask') closeTask();
      else if (a === 'use') doUse();
      else if (a === 'report') doReport();
      else if (a === 'ink') doInk();
      else if (a === 'sabmenu') doSabMenu();
      else if (a === 'closesab') sabPop.hidden = true;
      else if (a === 'sab-lights' || a === 'sab-flood') { send({ t: 'sab', k: a === 'sab-lights' ? 'lights' : 'flood' }); sabPop.hidden = true; }
      else if (a === 'gchat') { gchat.hidden = false; renderChat(); gchat.querySelector('input')?.focus(); }
      else if (host) {
        const step = (list: number[], v: number, d: number) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(v) + d))] ?? list[0];
        if (a === 'sn+') host.setSneaks(host.set.sneaks + 1);
        else if (a === 'sn-') host.setSneaks(host.set.sneaks - 1);
        else if (a === 'tk+') host.setTasks(host.set.tasks + 1);
        else if (a === 'tk-') host.setTasks(host.set.tasks - 1);
        else if (a === 'ik+' || a === 'ik-') host.set.ink = step(INK_CHOICES, host.set.ink, a === 'ik+' ? 1 : -1);
        else if (a === 'mt+' || a === 'mt-') host.set.meet = step(MEET_CHOICES, host.set.meet, a === 'mt+' ? 1 : -1);
        else if (a === 'bot+') host.addBot();
        else if (a === 'bot-') host.removeBot();
        else if (a === 'start') host.start();
      }
    });

    // ---------- input ----------
    const keys = new Set<string>();
    const joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    const typing = (e: Event) => { const t = (e.target as HTMLElement)?.tagName; return t === 'INPUT' || t === 'TEXTAREA'; };
    const onKey = (e: KeyboardEvent) => {
      if (!playing || typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (k === 'escape') {
          if (!taskPop.hidden) closeTask();
          else if (!sabPop.hidden) sabPop.hidden = true;
          else if (!inviteEl.hidden) inviteEl.hidden = true;
          else if (!mapPop.hidden) mapPop.hidden = true;
          else if (!gchat.hidden) gchat.hidden = true;
          else pauseEl.hidden = !pauseEl.hidden;
          return;
        }
        if (!taskPop.hidden) return; // the task has the keyboard
        if (!e.repeat) {
          const p = myP();
          if (!sabPop.hidden && (k === '1' || k === '2')) { send({ t: 'sab', k: k === '1' ? 'lights' : 'flood' }); sabPop.hidden = true; return; }
          if (p && p.hatch >= 0 && /^[1-3]$/.test(k)) { const j = hatchLinks(p.hatch)[Number(k) - 1]; if (j != null) send({ t: 'hatch', to: j }); return; }
          if (k === 'e' || k === ' ') { doUse(); e.preventDefault(); }
          else if (k === 'q') doReport();
          else if (k === 'f') doInk();
          else if (k === 'x') doSabMenu();
          else if (k === 'm') { mapPop.hidden = !mapPop.hidden; if (!mapPop.hidden) drawMap(); }
        }
        keys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      } else keys.delete(k);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => keys.clear();
    window.addEventListener('blur', onBlur);

    canvas.addEventListener('pointerdown', (e) => {
      if (!playing || joy.id !== -1) return;
      joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = 0; joy.y = 0;
      if (e.pointerType !== 'mouse') { stick.hidden = false; stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; }
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joy.id) return;
      let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
      const d = Math.hypot(dx, dy), max = 55;
      if (d > max) { dx *= max / d; dy *= max / d; }
      joy.x = dx / max; joy.y = dy / max;
      stick.querySelector('i')!.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    const endJoy = (e: PointerEvent) => { if (e.pointerId !== joy.id) return; joy.id = -1; joy.x = joy.y = 0; stick.hidden = true; };
    canvas.addEventListener('pointerup', endJoy);
    canvas.addEventListener('pointercancel', endJoy);

    // ---------- play ----------
    function enterPlay() {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      pauseEl.hidden = true; inviteEl.hidden = true;
      revealEl.hidden = meetEl.hidden = ejectEl.hidden = endEl.hidden = true;
      phase = 'lobby';
      me.tp = -1;
      lobbyKey = ''; hudKey = '';
      toast(touchMode ? 'Drag anywhere to walk around the sub.' : 'Walk with WASD or the arrow keys.');
      if (host && code) setTimeout(() => void showInvite(), 300);
    }

    function leave(byMe: boolean) {
      playing = false;
      closeTask();
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null;
      host = null;
      players.clear(); looks.clear(); shown.clear(); bodies = []; keyToId.clear(); sendTo.clear(); chatLog.length = 0;
      snaps = new SnapBuffer<Snap>(); lastSnapTime = -1;
      clockOffset = null; code = ''; myId = -1;
      mine = { sneak: false, mates: [], tasks: [], inkAt: 0, sabAt: 0, bell: true };
      lobbyEl.innerHTML = '';
      gchat.hidden = true;
    }

    const cam = { x: BELL.x, y: BELL.y };
    let lastSent = 0, lastFrame = now(), lastBroadcast = 0, raf = 0;
    let meSeq = 0;
    const sentPos = { x: 0, y: 0, f: 0, busy: false };

    function view(): View {
      const list: P[] = [];
      for (const p of players.values()) {
        if (p.id === myId) list.push({ ...p, x: me.x, y: me.y, f: me.f, busy: !!taskOpen, moving: me.moving } as P);
        else { const d = shown.get(p.id); list.push(d ? ({ ...p, x: d.x, y: d.y, moving: d.moving } as P) : p); }
      }
      const todo = new Set<number>(phase === 'play' && !myP()?.spec ? mine.tasks.filter(([, d]) => !d || mine.sneak).map(([id]) => id) : []);
      return {
        map, me: list.find((p) => p.id === myId) ?? null, sneak: mine.sneak && inRound(), mates: new Set(mine.mates), players: list, bodies, look,
        phase, time: hostTime(), sab, todo, particles, cam,
      };
    }

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!playing) {
        // drift past the sub behind the menu
        // drift round the ring behind the menu
        cam.x = C + Math.cos(t * 0.05) * 25; cam.y = C + Math.sin(t * 0.05) * 25;
        draw(ctx, W, H, { map, me: null, sneak: false, mates: new Set(), players: [], bodies: [], look, phase: 'lobby', time: t, sab: { kind: '', valves: [false, false] }, todo: new Set(), particles: [], cam });
        return;
      }

      if (host) {
        host.tick(dt);
        const hp = host.players.get(myId);
        if (hp && hp.tp === me.tp && hp.hatch < 0 && (host.phase === 'play' || host.phase === 'lobby' || host.phase === 'end')) { hp.x = me.x; hp.y = me.y; hp.f = me.f; }
        if (hp) hp.busy = !!taskOpen;
        if (host.rosterDirty) {
          host.rosterDirty = false;
          const r = { t: 'roster', list: host.roster() } as const;
          onFromHost(r);
          for (const s of sendTo.values()) s(r);
        }
        const myMine = host.mineFor(myId);
        if (myMine) mine = myMine;
        const snap = host.snapshot() as Snap;
        applySnap(snap);
        const fx = host.takeFx();
        for (const f of fx) onFx(f);
        const chats = host.takeChats();
        for (const c of chats) {
          const ghostOk = (id: number) => { const p = host!.players.get(id); return !!p && (!p.alive || p.spec); };
          if (!c.ghost || ghostOk(myId)) addChat(c);
          for (const [key, s] of sendTo) { const id = keyToId.get(key); if (id != null && (!c.ghost || ghostOk(id))) s({ t: 'chat', c }); }
        }
        if (sendTo.size) {
          if (t - lastBroadcast > 1 / 20) { lastBroadcast = t; const txt = snap; for (const s of sendTo.values()) s(txt, true); }
          for (const [key, s] of sendTo) {
            const id = keyToId.get(key);
            if (id == null) continue;
            const mm = host.mineFor(id);
            if (mm) s({ t: 'mine', m: mm });
            if (fx.length) { const list = fx.filter((f) => f.to == null || f.to === id); if (list.length) s({ t: 'fx', list }); }
          }
        }
      }

      const p = myP();
      if (p) {
        const ghost = !p.alive || p.spec;
        const canMove = pauseEl.hidden && taskPop.hidden && p.hatch < 0 && (phase === 'lobby' || phase === 'play' || phase === 'end');
        let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
        let my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.y;
        const len = Math.hypot(mx, my);
        if (len > 1) { mx /= len; my /= len; }
        me.moving = false;
        if (canMove && len > 0.15) {
          const sp = ghost ? GHOST_SPEED : SPEED;
          const n = ghost && phase === 'play' ? floatMove(map, me.x, me.y, mx * sp * dt, my * sp * dt) : move(map, me.x, me.y, mx * sp * dt, my * sp * dt, RADIUS);
          me.moving = Math.abs(n.x - me.x) + Math.abs(n.y - me.y) > 0.001;
          me.x = n.x; me.y = n.y; me.f = Math.atan2(my, mx);
        }
        if (p.hatch >= 0) { me.x = p.x; me.y = p.y; }
        // walked away from an open task
        if (taskOpen && taskOpen.k === 'task' && dist(me, TASKS[taskOpen.id]) > USE_RANGE + 0.6) closeTask();
        const busy = !!taskOpen;
        if (friend && t - lastSent > 0.05 && (Math.abs(sentPos.x - me.x) + Math.abs(sentPos.y - me.y) > 0.01 || sentPos.f !== me.f || sentPos.busy !== busy)) {
          lastSent = t;
          sentPos.x = me.x; sentPos.y = me.y; sentPos.f = me.f; sentPos.busy = busy;
          friend.sendFast({ t: 'me', x: me.x, y: me.y, f: me.f, n: ++meSeq, busy });
        }
      }

      // smooth everyone else
      const k = Math.min(1, dt * 14);
      const smp = host ? null : snaps.sample();
      for (const [id, d] of shown) {
        const ox = d.x, oy = d.y;
        if (smp) {
          const a = smp.a.p.find((q) => q[0] === id), b = smp.b.p.find((q) => q[0] === id);
          if (b) {
            if (a && a[5] === b[5]) { d.x = lerp(a[1], b[1], smp.f); d.y = lerp(a[2], b[2], smp.f); } else { d.x = b[1]; d.y = b[2]; }
          }
        } else { d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k; }
        d.moving = Math.hypot(d.x - ox, d.y - oy) > dt * 0.6;
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; if (!q.text) q.vy *= 0.92;
        if (q.life <= 0) particles.splice(i, 1);
      }

      cam.x += (me.x - cam.x) * Math.min(1, dt * 10);
      cam.y += (me.y - cam.y) * Math.min(1, dt * 10);
      if (Math.hypot(cam.x - me.x, cam.y - me.y) > 8) { cam.x = me.x; cam.y = me.y; }
      const v = view();
      draw(ctx, W, H, v);
      // a little arrow to the bell or valves during trouble
      pointers(v, W, H);
      hud();
    }

    function pointers(v: View, W: number, H: number) {
      if (phase !== 'play' || !myP()?.alive) return;
      const S = tileSize(W, H);
      const goals: { x: number; y: number; c: string }[] = [];
      if (sab.kind === 'flood') VALVES.forEach((vv, i) => { if (!sab.valves[i]) goals.push({ ...vv, c: '#ff5252' }); });
      if (sab.kind === 'lights' && !mine.sneak) goals.push({ ...LIGHTS, c: '#ffe14d' });
      for (const g of goals) {
        const dx = g.x - v.cam.x, dy = g.y - v.cam.y;
        const sx = W / 2 + dx * S, sy = H / 2 + dy * S;
        if (sx > 40 && sx < W - 40 && sy > 40 && sy < H - 40) continue;
        const a = Math.atan2(dy, dx), r = Math.min(W, H) / 2 - 36;
        const X = W / 2 + Math.cos(a) * r, Y = H / 2 + Math.sin(a) * r;
        ctx.save(); ctx.translate(X, Y); ctx.rotate(a);
        ctx.fillStyle = g.c; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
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

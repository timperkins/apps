// CTF (capture the flag), from Tim's handwritten page: "you try to capture the flag to win. You use arrow keys to
// move and you have a bat to get people in jail if they're on your side. On each side should be bushes to hide
// in." Three characters (Ghostly, Zip and Blocker) with a stats chart and a special every 30 seconds, and items
// that drop from the sky. Up to 10 players, host and join like H&S (QR code, code or the online list), with bots.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { modOn, offerCards, perk, resetPerks } from '../../hub/mods/state';
import { playerName, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { BLUE, RED, clampTo, makeField, move, type Field, type Team } from './map';
import {
  BAT_COOLDOWN, CAP_CHOICES, CHARACTERS, Host, ITEMS, JAIL_TIME, MAX_PLAYERS, MIN_CHOICES, RADIUS, STAT_NAMES,
  CARDS, TEAM_COLORS, TEAM_NAMES, ZIP, speedOf, unpackFlag, unpackItem, unpackP,
  type Flag, type Fx, type Item, type P, type Phase, type Settings, type ToFriend, type ToHost,
} from './sim';
import { character, draw, tileSize, type Look, type Particle, type View } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { TIPTOE_SPEED, asleep } from './living';
import { SnapBuffer, lerp } from '../../net/smooth';

const GAME_ID = 'ctf';
const NAME_KEY = 'ctf-name';
const CH_KEY = 'ctf-character';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Tim's stats chart: a column per character, a row per stat, filled squares out of 5. */
function statsChart(highlight = -1) {
  return `<table class="ctf-stats"><thead><tr><th></th>${CHARACTERS.map((c, i) => `<th class="${i === highlight ? 'on' : ''}">${c.name}</th>`).join('')}</tr></thead>
    <tbody>${STAT_NAMES.map((s, r) => `<tr><td>${s}</td>${CHARACTERS.map((c, i) => `<td class="${i === highlight ? 'on' : ''}"><span class="ctf-bar">${'<i class="f"></i>'.repeat(c.stats[r])}${'<i></i>'.repeat(5 - c.stats[r])}</span></td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'CTF';
    root.innerHTML = `<div class="ctf">
      <canvas class="ctf-canvas"></canvas>
      <div class="ctf-screen"></div>
      <div class="ctf-play" hidden>
        <div class="ctf-top"><div class="ctf-score"></div><div class="ctf-btns"><button data-a="invite">📱 Invite</button><button data-a="menu">☰</button></div></div>
        <div class="ctf-me"></div>
        <div class="ctf-toasts"></div>
        <div class="ctf-banner" hidden></div>
        <div class="ctf-lobby"></div>
        <div class="ctf-touch"><div class="ctf-stick" hidden><i></i></div><button class="ctf-tip" data-a="tiptoe" hidden>🤫</button><button class="ctf-bat" data-a="bat">🏏</button><button class="ctf-power" data-a="power">✨</button></div>
        <div class="ctf-pop ctf-invite" hidden></div>
        <div class="ctf-pop ctf-pause" hidden><div class="ctf-card"><h2>Paused</h2><p>The game keeps going for everyone else.</p><button class="ctf-go" data-a="resume">Keep playing</button><button class="ctf-ghost" data-a="leave">Leave game</button></div></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ctf')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.ctf-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.ctf-screen'), play = $('.ctf-play');
    const scoreEl = $('.ctf-score'), meEl = $('.ctf-me'), toastsEl = $('.ctf-toasts'), bannerEl = $('.ctf-banner');
    const lobbyEl = $('.ctf-lobby'), inviteEl = $('.ctf-invite'), pauseEl = $('.ctf-pause');
    const batBtn = $('.ctf-bat'), powerBtn = $('.ctf-power'), tipBtn = $('.ctf-tip'), stick = $('.ctf-stick');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    // ---------- session state ----------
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
    const shown = new Map<number, { x: number; y: number; tx: number; ty: number }>();
    type Snap = Extract<ToFriend, { t: 's' }>;
    let snaps = new SnapBuffer<Snap>();
    let lastSnapTime = -1;
    let phase: Phase = 'lobby', end = 0, seed = 1, win = '', settings: Settings = { caps: 3, minutes: 5 };
    let score = [0, 0], slow = [0, 0];
    let flags: Flag[] = [], items: Item[] = [];
    let clockOffset: number | null = null;
    const me = { x: 0, y: 0, f: 0, tp: -1 };
    let field: Field | null = null, fieldSeed = -1;
    const particles: Particle[] = [];
    let myChar = Math.max(0, Math.min(CHARACTERS.length - 1, Number(localStorage.getItem(CH_KEY)) || 0));

    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    const myP = () => players.get(myId) ?? null;
    const currentField = () => {
      if (!field || fieldSeed !== seed) { field = host ? host.field : makeField(seed); fieldSeed = seed; }
      return field;
    };
    const look = (id: number): Look => looks.get(id) ?? { name: '…', team: RED, ch: 0 };
    const myTeam = () => look(myId).team;

    function send(m: ToHost) {
      if (host) host.handle(myId, m);
      else friend?.send(m);
    }

    // ---------- menu ----------
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get('ctf');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('ctf');
      history.replaceState(history.state, '', u.toString());
    }

    /** Auto-join runs once, when the game first opens (not on every return to the lobby). */
    let autoTried = false;
    function showMenu(msg = '', bad = false) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ctf-card ctf-menu">
        <button class="ctf-back" data-a="exit">← Games</button>
        <h1><span>C</span>T<span>F</span></h1>
        <p class="ctf-sub">Capture the flag! Grab the other team's flag and bring it home. Careful: the flag is alive! Run and it screams, tiptoe and it stays asleep. Bonk enemies on your side with your bat to send them to jail.</p>
        <label class="ctf-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <button class="ctf-go" data-a="host">Host a game<small>Friends join with a QR code or a code</small></button>
        <button class="ctf-ghost" data-a="bots">Play with bots</button>
        <label class="ctf-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="ctf-join"><input class="ctf-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="ctf-online"><div class="ctf-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="ctf-online-list">Looking…</div></div>
        <p class="ctf-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="ctf-how"><summary>How to play &amp; stats</summary>
          <p>Two teams, <b style="color:${TEAM_COLORS[0]}">Red</b> and <b style="color:${TEAM_COLORS[1]}">Blue</b>. Run to the other side, grab their flag, and bring it back to your flag to score.</p>
          <p><b>The flags are alive.</b> A sleeping flag tells nobody it's being stolen. Run with it and it wakes up and <b>screams</b>, and the other team sees right where you are. <b>Tiptoe</b> (${touchMode ? 'tap 🤫 or push the stick just a little' : 'hold Shift or C while you carry it'}) to keep it asleep.</p>
          <p>Your bat only works on enemies who are <b>on your side</b>. Bonk them until their hearts run out and they go to <b>jail</b>. Run into your jail on their side to break your teammates out, or wait ${JAIL_TIME} seconds.</p>
          <p>Hide in <b>bushes</b>: the other team can't see you unless they're right next to you. Items drop from the sky: ${ITEMS.slice(0, 4).map((i) => `${i.icon} ${i.name}`).join(', ')}.</p>
          ${statsChart()}
          <ul>${CHARACTERS.map((c) => `<li><b>${c.name}:</b> ${esc(c.special)}</li>`).join('')}</ul>
          <p>${touchMode ? 'Drag on the left to walk. Tap 🏏 to swing, ✨ for your special.' : 'Arrow keys (or WASD) to move. Space or click to swing the bat. E or Shift for your special.'}</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.ctf-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.ctf-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.ctf-msg')!;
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
        else if (a === 'bots' && !busy) { busy = true; startHost(name(), false, true); }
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
      const list = screen.querySelector<HTMLElement>('.ctf-online-list');
      if (!list) return;
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!screen.contains(list)) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-a="online" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing · ${esc(g.code)}</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      } catch {
        list.innerHTML = '<i>Couldn’t load the online list.</i>';
      }
    }

    // ---------- hosting ----------
    async function startHost(name: string, pub: boolean, offline = false) {
      if (!offline) hostLink = await hostRoom();
      host = new Host();
      const p = host.add(name);
      host.handle(p.id, { t: 'pick', ch: myChar });
      myId = p.id;
      code = hostLink?.code ?? '';
      if (code) partyHosted(GAME_ID, code);
      host.me = p.id;
      host.onRoundEnd = () => { partyRoundOver(GAME_ID); resetPerks(); };
      host.onCapture = (team) => { if (team === myTeam()) offerCards('Flag captured!', CARDS); };
      resetPerks();
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, s) => {
          if (!host) return;
          // a friend joining a full game takes a bot's place
          if (host.players.size >= MAX_PLAYERS) host.removeBot();
          const np = host.add('Player');
          keyToId.set(key, np.id);
          sendTo.set(key, s);
          s({ t: 'you', id: np.id });
          s({ t: 'roster', list: host.roster() });
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null && host) { const pl = host.players.get(id); host.remove(id); if (pl) toast(`${pl.name} left.`); }
        });
        hl.onMessage((key, m) => { const id = keyToId.get(key); if (id != null) host?.handle(id, m); });
        if (pub) stopListing = listMe(code, `${name}'s game`, () => host?.players.size ?? 1);
      }
      // start with bots so there's someone to play against: 2 v 2
      host.addBot(); host.addBot(); host.addBot();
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
          link.send({ t: 'hello', name, ch: myChar });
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
        for (const r of m.list) looks.set(r.id, { name: r.name, team: r.team, ch: r.ch });
      } else if (m.t === 's') applySnap(m);
      else if (m.t === 'fx') for (const f of m.list) onFx(f);
    }

    function applySnap(s: Snap) {
      if (!host) {
        if (s.time <= lastSnapTime) return;
        lastSnapTime = s.time;
        snaps.push(s.time, s);
        const sample = s.time - now();
        clockOffset = clockOffset == null ? sample : clockOffset + (sample - clockOffset) * 0.1;
      }
      const prevPhase = phase;
      phase = s.ph; end = s.end; seed = s.seed; win = s.win; settings = s.set; score = s.score; slow = s.slow;
      flags = s.fl.map(unpackFlag);
      items = s.it.map(unpackItem);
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
        if (!d || Math.hypot(d.x - p.x, d.y - p.y) > 4) shown.set(id, { x: p.x, y: p.y, tx: p.x, ty: p.y });
        else { d.tx = p.x; d.ty = p.y; }
      }
      for (const id of [...players.keys()]) if (!seen.has(id)) { players.delete(id); shown.delete(id); }
      if (prevPhase !== phase) onPhase(prevPhase);
    }

    function onPhase(prev: Phase) {
      if (phase === 'play') banner(`You're on ${TEAM_NAMES[myTeam()]}! Go get their flag!`, 3);
      if (phase === 'end' && prev === 'play') {
        recordStat(GAME_ID, 'Games played');
        const won = win.startsWith(TEAM_NAMES[myTeam()]);
        if (won) recordStat(GAME_ID, 'Games won');
        tone(won ? 660 : 220, 0.5);
      }
      if (phase === 'lobby') particles.length = 0;
    }

    function onFx(f: Fx) {
      if (f.to != null && f.to !== myId) return;
      switch (f.k) {
        case 'toast': toast(f.text ?? ''); break;
        case 'stat': if (f.text) recordStat(GAME_ID, f.text); break;
        case 'hit':
          burst(f.x!, f.y!, '#ff5252', 10);
          particles.push({ x: f.x!, y: f.y! - 0.6, vx: 0, vy: -1.2, life: 1, max: 1, color: '#ff5252', size: 0.5, text: '-❤️' });
          tone(f.id === myId ? 150 : 300, 0.15, 'square');
          if (f.id === myId && navigator.vibrate) navigator.vibrate(120);
          break;
        case 'block':
          burst(f.x!, f.y!, '#ffd740', 12);
          tone(900, 0.12, 'triangle');
          break;
        case 'jail':
          burst(f.x!, f.y!, '#9e9e9e', 18);
          particles.push({ x: f.x!, y: f.y! - 0.8, vx: 0, vy: -0.8, life: 1.6, max: 1.6, color: '#ffd23f', size: 0.6, text: 'JAIL!' });
          if (f.id === myId) banner('To jail! 🔒', 2.5);
          tone(180, 0.35, 'sawtooth');
          break;
        case 'free':
          burst(f.x!, f.y!, TEAM_COLORS[f.team ?? 0], 24);
          particles.push({ x: f.x!, y: f.y! - 0.8, vx: 0, vy: -0.8, life: 1.6, max: 1.6, color: '#fff', size: 0.55, text: 'FREE!' });
          if (f.team === myTeam()) tone(740, 0.3);
          break;
        case 'grab':
          burst(f.x!, f.y!, TEAM_COLORS[f.team ?? 0], 16);
          // it's asleep, so the team that owns it hears nothing
          if (f.team !== myTeam()) tone(600, 0.25, 'triangle');
          if (f.id === myId) banner(`Shh! ${touchMode ? 'Tap 🤫 to tiptoe' : 'Hold Shift to tiptoe'}`, 2.5);
          break;
        case 'scream':
          burst(f.x!, f.y!, '#ff5252', 22);
          scream(f.id === myId || f.team === myTeam() ? 1 : 0.5);
          if (f.team === myTeam()) banner('Our flag is screaming! Get them! 🚩', 2.2);
          else if (f.id === myId) { banner('You woke it up! 😱', 1.6); if (navigator.vibrate) navigator.vibrate([80, 40, 80]); }
          break;
        case 'score':
          burst(f.x!, f.y!, '#ffd23f', 30);
          particles.push({ x: f.x!, y: f.y! - 1, vx: 0, vy: -0.7, life: 2, max: 2, color: '#ffd23f', size: 0.7, text: 'CAPTURED!' });
          banner(`${TEAM_NAMES[f.team ?? 0]} scores! 🚩`, 2.5);
          tone(f.team === myTeam() ? 880 : 200, 0.45);
          break;
        case 'item':
          burst(f.x!, f.y!, ITEMS[f.team ?? 0].color, 14);
          if (f.id === myId) tone(1000, 0.18);
          break;
        case 'swing': if (Math.hypot((f.x ?? 0) - me.x, (f.y ?? 0) - me.y) < 12) tone(f.id === myId ? 420 : 340, 0.08, 'triangle'); break;
        case 'power':
          burst(f.x!, f.y!, '#b388ff', 14);
          if (f.id === myId) tone(880, 0.25);
          break;
      }
    }

    function burst(x: number, y: number, color: string, n: number) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.4, max: 0.9, color, size: 0.08 + Math.random() * 0.06 });
      }
    }

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'sine') {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0.12, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }

    /** A tiny flag yelling its head off: a wobbly, squeaky "aaaAAAaah!" */
    function scream(loud: number) {
      try {
        audio ??= new AudioContext();
        const t = audio.currentTime, o = audio.createOscillator(), w = audio.createOscillator(), wg = audio.createGain(), band = audio.createBiquadFilter(), g = audio.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(500, t); o.frequency.linearRampToValueAtTime(980, t + 0.18); o.frequency.linearRampToValueAtTime(760, t + 1);
        w.frequency.value = 11; wg.gain.value = 60; w.connect(wg).connect(o.frequency);
        band.type = 'bandpass'; band.frequency.value = 1300; band.Q.value = 1.6;
        g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.16 * loud, t + 0.08); g.gain.setValueAtTime(0.16 * loud, t + 0.75); g.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
        o.connect(band).connect(g).connect(audio.destination);
        o.start(); w.start(); o.stop(t + 1.1); w.stop(t + 1.1);
      } catch { /* no sound */ }
    }

    // ---------- HUD ----------
    function toast(text: string) {
      if (!text) return;
      const t = document.createElement('div');
      t.className = 'ctf-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 3500);
      setTimeout(() => t.remove(), 4100);
    }
    let bannerUntil = 0;
    function banner(text: string, secs: number) {
      bannerEl.textContent = text;
      bannerEl.hidden = false;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      bannerUntil = now() + secs;
    }

    const fmt = (s: number) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    function hud() {
      const t = hostTime(), p = myP();
      const sc = `<span class="ctf-team" style="--c:${TEAM_COLORS[0]}">🚩 ${score[0]}</span><span class="ctf-dash">–</span><span class="ctf-team" style="--c:${TEAM_COLORS[1]}">${score[1]} 🚩</span>`;
      scoreEl.innerHTML = phase === 'lobby' ? `<b>Lobby</b> · ${players.size} here${code ? ` · Code <b class="ctf-codetag">${code}</b>` : ''}`
        : phase === 'play' ? `${sc}<span class="ctf-time">${fmt(end - t)} · first to ${settings.caps}</span>`
        : `${sc}<span class="ctf-time">Back to the lobby in ${fmt(end - t)}</span>`;
      if (bannerUntil && now() > bannerUntil) { bannerEl.hidden = true; bannerUntil = 0; }
      if (phase === 'end' && !bannerUntil) { bannerEl.textContent = win; bannerEl.hidden = false; }
      else if (phase !== 'end' && !bannerUntil) bannerEl.hidden = true;

      const inPlay = phase === 'play';
      if (p) {
        const lk = look(p.id), c = CHARACTERS[lk.ch];
        const ready = Math.max(0, p.cd - t), on = t < p.ab;
        const held = flags[1 - lk.team], mine = held?.carrier === p.id ? held : null;
        if (!mine) tipOn = false;
        tipBtn.hidden = !inPlay || !mine;
        tipBtn.classList.toggle('on', tipOn);
        const hearts = '❤️'.repeat(Math.max(0, p.hp)) + '🤍'.repeat(Math.max(0, c.hearts + perk('heart') - p.hp));
        const extras = [p.shield ? '🛡️' : '', t < p.fast ? `⚡${Math.ceil(p.fast - t)}` : '', t < slow[lk.team] ? `🐌${Math.ceil(slow[lk.team] - t)}` : '', mine ? `🚩 Bring it home! ${mine.loud ? '😱 AAAH! Tiptoe!' : mine.wake > 0.5 ? '😳 waking up…' : '😴 asleep'} <span class="ctf-wake${mine.loud ? ' loud' : ''}"><i style="width:${Math.round(mine.wake * 100)}%"></i></span>` : ''].filter(Boolean).join(' ');
        const sp = !inPlay ? '' : p.jail ? `🔒 In jail ${Math.ceil(p.jail - t)}s` : on && lk.ch !== ZIP ? 'Special on!' : ready > 0 ? `Special in ${Math.ceil(ready)}s` : `Special ready! (${touchMode ? '✨' : 'E'})`;
        meEl.innerHTML = `<b style="color:${TEAM_COLORS[lk.team]}">${esc(c.name)} · ${TEAM_NAMES[lk.team]}</b><span>${inPlay ? hearts : ''} ${extras}</span>${sp ? `<span class="ctf-pw${ready <= 0 && !p.jail ? ' ready' : ''}">${sp}</span>` : ''}`;
        batBtn.hidden = !inPlay || !!p.jail;
        batBtn.classList.toggle('cool', t - p.swing < BAT_COOLDOWN);
        powerBtn.hidden = !inPlay || !!p.jail;
        powerBtn.textContent = ready > 0 ? String(Math.ceil(ready)) : '✨';
        powerBtn.classList.toggle('cool', ready > 0);
      }
      lobbyPanel();
    }

    let lobbyKey = '';
    function lobbyPanel() {
      if (phase === 'play') { if (lobbyEl.innerHTML) { lobbyEl.innerHTML = ''; lobbyKey = ''; } return; }
      const p = myP();
      const bots = host ? [...host.players.values()].filter((o) => o.bot).length : 0;
      const list = [...players.values()].map((o) => `${o.id}:${look(o.id).name}:${look(o.id).ch}:${look(o.id).team}`).join('|');
      const key = `${list}#${settings.caps}#${settings.minutes}#${bots}#${phase}`;
      if (key === lobbyKey) return;
      lobbyKey = key;
      const mine = p ? look(p.id) : null;
      const team = (t: Team) => [...players.values()].filter((o) => look(o.id).team === t)
        .map((o) => `<span>${charIcon(look(o.id).ch, t)}${esc(look(o.id).name)}${o.id === myId ? ' (you)' : ''}</span>`).join('');
      const both = [RED, BLUE].every((t) => [...players.values()].some((o) => look(o.id).team === t));
      lobbyEl.innerHTML = `<div class="ctf-card ctf-lobbycard">
        <div class="ctf-teams">${([RED, BLUE] as Team[]).map((t) => `<div class="ctf-teamcol" style="--c:${TEAM_COLORS[t]}">
          <button data-a="team${t}" class="${mine?.team === t ? 'on' : ''}">${TEAM_NAMES[t]}${mine?.team === t ? ' ✓' : ''}</button>
          <div class="ctf-roster">${team(t)}</div></div>`).join('')}</div>
        <div class="ctf-chars">${CHARACTERS.map((c, i) => `<button data-a="ch${i}" class="${mine?.ch === i ? 'on' : ''}" title="${esc(c.special)}">${charIcon(i, mine?.team ?? RED)}<b>${c.name}</b></button>`).join('')}</div>
        <p class="ctf-special">${mine ? `<b>${CHARACTERS[mine.ch].name}:</b> ${esc(CHARACTERS[mine.ch].special)}` : ''}</p>
        ${statsChart(mine?.ch ?? -1)}
        ${host ? `<div class="ctf-set">
          <div><span>Flags to win</span><button data-a="cap-">−</button><b>${settings.caps}</b><button data-a="cap+">+</button></div>
          <div><span>Time</span><button data-a="min-">−</button><b>${settings.minutes} min</b><button data-a="min+">+</button></div>
          <div><span>Bots</span><button data-a="bot-">−</button><b>${bots}</b><button data-a="bot+">+</button></div>
        </div>
        <button class="ctf-go" data-a="start" ${both ? '' : 'disabled'}>${both ? 'Start!' : 'Each team needs someone'}</button>`
        : `<p class="ctf-wait">Waiting for the host to start… (first to ${settings.caps}, ${settings.minutes} min)</p>`}
      </div>`;
    }

    const iconCache = new Map<string, string>();
    function charIcon(ch: number, team: Team) {
      const k = `${ch}:${team}`;
      if (!iconCache.has(k)) {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const x = c.getContext('2d')!;
        character(x, ch, team, 32, 40, Math.PI / 2, 60, { swing: -1, t: 0, blocked: false, zip: false });
        iconCache.set(k, c.toDataURL());
      }
      return `<img class="ctf-icon" src="${iconCache.get(k)}" alt="">`;
    }

    async function showInvite() {
      if (!code) { toast('This game is just you and bots, so there is no code.'); return; }
      const url = `${location.origin}${location.pathname}?ctf=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="ctf-card"><h2>Join my game!</h2>
        <p>Scan this with a phone camera:</p><img class="ctf-qr" alt="QR code to join">
        <p>Or open CTF and type the code:</p><div class="ctf-bigcode">${code}</div>
        <p class="ctf-link">${esc(url)}</p>
        <button class="ctf-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.ctf-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.ctf-qr')?.remove(); }
    }

    play.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'invite') void showInvite();
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') pauseEl.hidden = false;
      else if (a === 'resume') pauseEl.hidden = true;
      else if (a === 'leave') { leave(true); showMenu(); }
      else if (a === 'team0' || a === 'team1') send({ t: 'team', team: Number(a.slice(4)) as Team });
      else if (a.startsWith('ch')) {
        myChar = Number(a.slice(2));
        localStorage.setItem(CH_KEY, String(myChar));
        send({ t: 'pick', ch: myChar });
        tone(700, 0.12);
      } else if (host) {
        if (a === 'cap+' || a === 'cap-') {
          const i = CAP_CHOICES.indexOf(host.set.caps) + (a === 'cap+' ? 1 : -1);
          host.setCaps(CAP_CHOICES[Math.max(0, Math.min(CAP_CHOICES.length - 1, i))]);
        } else if (a === 'min+' || a === 'min-') {
          const i = MIN_CHOICES.indexOf(host.set.minutes) + (a === 'min+' ? 1 : -1);
          host.setMinutes(MIN_CHOICES[Math.max(0, Math.min(MIN_CHOICES.length - 1, i))]);
        } else if (a === 'bot+') { if (host.players.size < MAX_PLAYERS) host.addBot(); }
        else if (a === 'bot-') host.removeBot();
        else if (a === 'start') host.start();
      }
    });

    // ---------- input ----------
    const keys = new Set<string>();
    const joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const onKey = (e: KeyboardEvent) => {
      if (!playing || typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (k === 'escape') { if (!inviteEl.hidden) inviteEl.hidden = true; else pauseEl.hidden = !pauseEl.hidden; return; }
        if (k === ' ' || k === 'j') { swing(); e.preventDefault(); }
        // with the flag, Shift tiptoes instead (E is still your special)
        const sneak = k === 'shift' && flags.some((f) => f.carrier === myId);
        if ((k === 'e' || k === 'shift' || k === 'k' || k === 'q') && !sneak && !e.repeat) power();
        keys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      } else keys.delete(k);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => keys.clear();
    window.addEventListener('blur', onBlur);

    /** The 🤫 button: tiptoe on or off. */
    let tipOn = false;
    const tiptoeing = () => tipOn || keys.has('shift') || keys.has('c');
    let lastSwing = 0;
    function swing(at?: number) {
      const p = myP();
      if (!p || phase !== 'play' || p.jail || now() - lastSwing < BAT_COOLDOWN) return;
      lastSwing = now();
      if (at != null) me.f = at;
      send({ t: 'swing', x: me.x, y: me.y, f: me.f });
    }
    function power() {
      const p = myP();
      if (!p || phase !== 'play' || p.jail) return;
      send({ t: 'power', f: me.f });
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (!playing) return;
      if (e.pointerType === 'mouse') {
        const S = tileSize(canvas.clientWidth, canvas.clientHeight);
        const wx = cam.x + (e.offsetX - canvas.clientWidth / 2) / S, wy = cam.y + (e.offsetY - canvas.clientHeight / 2) / S;
        swing(Math.atan2(wy - me.y, wx - me.x));
        return;
      }
      if (joy.id !== -1) return;
      joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = 0; joy.y = 0;
      stick.hidden = false;
      stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`;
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
    batBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); swing(); });
    powerBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); power(); });

    tipBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); tipOn = !tipOn; });

    // ---------- play ----------
    function enterPlay() {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      pauseEl.hidden = true; inviteEl.hidden = true;
      phase = 'lobby';
      me.tp = -1;
      lobbyKey = '';
      toast(touchMode ? 'Drag on the left side to walk around.' : 'Walk around with the arrow keys. Pick a team and a character!');
      if (host && code) setTimeout(() => void showInvite(), 300);
    }

    function leave(byMe: boolean) {
      playing = false;
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null;
      host = null;
      players.clear(); looks.clear(); shown.clear(); keyToId.clear(); sendTo.clear();
      flags = []; items = [];
      snaps = new SnapBuffer<Snap>(); lastSnapTime = -1;
      clockOffset = null; code = ''; myId = -1;
      lobbyEl.innerHTML = '';
    }

    const cam = { x: 28, y: 16 };
    let lastSent = 0, lastFrame = now(), lastBroadcast = 0, raf = 0;
    let meSeq = 0;
    const sentPos = { x: 0, y: 0, f: 0 };

    function view(): View {
      const list: P[] = [];
      for (const p of players.values()) {
        if (p.id === myId) list.push({ ...p, x: me.x, y: me.y, f: me.f });
        else { const d = shown.get(p.id); list.push(d ? { ...p, x: d.x, y: d.y } : p); }
      }
      // carried flags follow what's drawn
      const fl = flags.map((f) => { const c = list.find((p) => p.id === f.carrier); return c ? { ...f, x: c.x, y: c.y } : f; });
      return { field: currentField(), me: list.find((p) => p.id === myId) ?? null, players: list, look, flags: fl, items, phase, time: hostTime(), slow, particles, cam };
    }

    let menuField: Field | null = null;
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
        menuField ??= makeField(4242);
        cam.x = 28 + Math.sin(t * 0.07) * 18; cam.y = 16 + Math.cos(t * 0.05) * 8;
        const fl = [0, 1].map((i) => ({ x: menuField!.base[i].x, y: menuField!.base[i].y, carrier: -1, home: true, dropped: 0, ...asleep() }));
        draw(ctx, W, H, { field: menuField, me: null, players: [], look, flags: fl, items: [], phase: 'lobby', time: t, slow: [0, 0], particles: [], cam });
        return;
      }

      if (host) {
        host.tick(dt);
        const hp = host.players.get(myId);
        if (hp && hp.tp === me.tp) { hp.x = me.x; hp.y = me.y; hp.f = me.f; }
        if (host.rosterDirty) {
          host.rosterDirty = false;
          const r = { t: 'roster', list: host.roster() } as const;
          onFromHost(r);
          for (const s of sendTo.values()) s(r);
        }
        const snap = host.snapshot() as Snap;
        applySnap(snap);
        const fx = host.takeFx();
        for (const f of fx) onFx(f);
        if (sendTo.size) {
          if (t - lastBroadcast > 1 / 20) { lastBroadcast = t; for (const s of sendTo.values()) s(snap, true); }
          if (fx.length) for (const [key, s] of sendTo) { const id = keyToId.get(key); const mine = fx.filter((f) => f.to == null || f.to === id); if (mine.length) s({ t: 'fx', list: mine }); }
        }
      }

      const p = myP();
      const m = currentField();
      if (p) {
        let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
        let my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.y;
        const len = Math.hypot(mx, my);
        if (len > 1) { mx /= len; my /= len; }
        const lk = look(myId);
        const ht = hostTime();
        const carrying = flags.some((f) => f.carrier === myId);
        const run = speedOf({ ch: lk.ch, team: lk.team, fast: p.fast, carrying, behind: score[lk.team] < score[1 - lk.team] }, slow, ht) * (modOn('zoom') ? 1.4 : 1) * (1 + 0.07 * perk('run'));
        const sp = !pauseEl.hidden ? 0 : carrying && tiptoeing() ? Math.min(run, TIPTOE_SPEED) : run;
        if (len > 0.15 && sp > 0) {
          const n = move(m, me.x, me.y, mx * sp * dt, my * sp * dt, RADIUS);
          me.x = n.x; me.y = n.y; me.f = Math.atan2(my, mx);
        }
        if (p.jail && phase === 'play') { const c = clampTo(m.jail[1 - lk.team], me.x, me.y, RADIUS); me.x = c.x; me.y = c.y; }
        if (friend && t - lastSent > 0.05 && (Math.abs(sentPos.x - me.x) + Math.abs(sentPos.y - me.y) > 0.01 || sentPos.f !== me.f)) {
          lastSent = t;
          sentPos.x = me.x; sentPos.y = me.y; sentPos.f = me.f;
          friend.sendFast({ t: 'me', x: me.x, y: me.y, f: me.f, n: ++meSeq });
        }
      }
      // smooth everyone else's movement
      const k = Math.min(1, dt * 14);
      const smp = host ? null : snaps.sample();
      if (smp) {
        const A = new Map(smp.a.p.map((a) => [a[0], a])), B = new Map(smp.b.p.map((a) => [a[0], a]));
        for (const [id, d] of shown) {
          const a = A.get(id), b = B.get(id);
          if (!b) continue;
          if (a && a[12] === b[12]) { d.x = lerp(a[1], b[1], smp.f); d.y = lerp(a[2], b[2], smp.f); } else { d.x = b[1]; d.y = b[2]; }
        }
      } else {
        for (const d of shown.values()) { d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k; }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; if (!q.text) q.vy *= 0.92;
        if (q.life <= 0) particles.splice(i, 1);
      }

      cam.x += (me.x - cam.x) * Math.min(1, dt * 10);
      cam.y += (me.y - cam.y) * Math.min(1, dt * 10);
      if (Math.hypot(cam.x - me.x, cam.y - me.y) > 8) { cam.x = me.x; cam.y = me.y; }
      // keep the view on the field (no big empty edge)
      const S = tileSize(W, H), hw = W / 2 / S, hh = H / 2 / S;
      cam.x = m.w > hw * 2 - 2 ? Math.max(hw - 1, Math.min(m.w + 1 - hw, cam.x)) : m.w / 2;
      cam.y = m.h > hh * 2 - 2 ? Math.max(hh - 1, Math.min(m.h + 1 - hh, cam.y)) : m.h / 2;
      draw(ctx, W, H, view());
      hud();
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


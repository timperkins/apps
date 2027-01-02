// H&S (hide and seek), from Tim's handwritten page: walk around a lobby while everyone joins (QR code,
// a letter/number code, or the online list), pick a character, then hide in a big village full of random
// blocks while the seekers hunt you with bats.
import { PROP_NAMES, WIGGLE } from './props';
import { BURP, HICCUP, NOISES, PICK_TIME, playNoise } from './noises';
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { advanced, setSetting, modOn, offerCards, perk, resetPerks } from '../../hub/mods/state';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { PAD, makeLobby, makeVillage, move, tileAt, type GameMap } from './map';
import {
  BAT_COOLDOWN, CHARACTERS, HIDE_TIME, HIDER, HIDER_HEARTS, Host, LOBBY, MAX_SEEKERS, MOSS, RADIUS, ROUND_CHOICES, SEEKER, WALKERS, WATCH,
  CARDS, disguised, speedOf, unpackP, type Decoy, type Fx, type P, type Phase, type Settings, type ToFriend, type ToHost,
} from './sim';
import { RING_TIME, canSeePlayer, character, draw, drawNoises, tileSize, type Look, type Particle, type View } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { SnapBuffer, lerp } from '../../net/smooth';

const GAME_ID = 'hide-and-seek';
const NAME_KEY = 'hide-and-seek-name';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'H&S';
    root.innerHTML = `<div class="hs">
      <canvas class="hs-canvas"></canvas>
      <div class="hs-screen" data-s="menu"></div>
      <div class="hs-play" hidden>
        <div class="hs-top"><div class="hs-phase"></div><div class="hs-btns"><button data-a="invite">📱 Invite</button><button data-a="menu">☰</button></div></div>
        <div class="hs-me"></div>
        <div class="hs-toasts"></div>
        <div class="hs-banner" hidden></div>
        <div class="hs-blind" hidden></div>
        <div class="hs-lobby"></div>
        <div class="hs-touch"><div class="hs-stick" hidden><i></i></div><button class="hs-bat" data-a="bat" hidden>🏏</button><button class="hs-power" data-a="power" hidden>✨</button><button class="hs-morph" data-a="morph" hidden>🎭</button><div class="hs-noise" hidden></div></div>
        <div class="hs-pop hs-invite" hidden></div>
        <div class="hs-pop hs-pause" hidden><div class="hs-card"><h2>Paused</h2><p>The game keeps going for everyone else.</p><button class="hs-go" data-a="resume">Keep playing</button><button class="hs-ghost" data-a="leave">Leave game</button></div></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.hs')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.hs-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.hs-screen'), play = $('.hs-play');
    const phaseEl = $('.hs-phase'), meEl = $('.hs-me'), toastsEl = $('.hs-toasts'), bannerEl = $('.hs-banner'), blindEl = $('.hs-blind');
    const lobbyEl = $('.hs-lobby'), inviteEl = $('.hs-invite'), pauseEl = $('.hs-pause');
    const batBtn = $('.hs-bat'), powerBtn = $('.hs-power'), morphBtn = $('.hs-morph'), noiseEl = $('.hs-noise'), stick = $('.hs-stick');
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
    let decoys: Decoy[] = [];
    const decoyShown = new Map<number, { x: number; y: number }>();
    // friends draw everyone else a moment in the past, between two snapshots (see net/smooth.ts)
    type Snap = Extract<ToFriend, { t: 's' }>;
    let snaps = new SnapBuffer<Snap>();
    let lastSnapTime = -1;
    /** Pick a noise until this host time, and the rings to draw. */
    let noiseEnd = 0;
    let rings: { x: number; y: number; n: number; at: number; mine: boolean }[] = [];
    let gems: number[][] = [], radar = 0; // Advanced mode, from the host
    // Prop Hunt, from the host
    let prop = false;
    let animals: { k: number; x: number; y: number; f: number; tx: number; ty: number; walking: boolean }[] = [];
    const wiggle = new Map<number, number>(), moving = new Set<number>(), lastAt = new Map<number, { x: number; y: number; t: number }>();
    let stomps: { x: number; y: number; at: number }[] = [];
    let phase: Phase = 'lobby', end = 0, seed = 0, win = '', settings: Settings = { seekers: 1, minutes: 4 };
    let clockOffset: number | null = null;
    const me = { x: 0, y: 0, f: Math.PI / 2, tp: -1 };
    let lobbyMap = makeLobby();
    let villageMap: GameMap | null = null, villageSeed = -1;
    const particles: Particle[] = [];
    let lastPad = -1;
    let lastRole = -1;

    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    const myP = () => players.get(myId) ?? null;
    const currentMap = () => {
      if (phase === 'lobby') return lobbyMap;
      if (!villageMap || villageSeed !== seed) { villageMap = host ? host.village : makeVillage(seed); villageSeed = seed; }
      return villageMap;
    };
    const look = (id: number): Look => looks.get(id) ?? { name: '…', color: '#ccc', ch: 0 };

    function send(m: ToHost) {
      if (host) host.handle(myId, m);
      else friend?.send(m);
    }

    // ---------- menu ----------
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get('hs');
    if (urlCode) {
      // came from a QR code: take the code out of the address so a refresh doesn't rejoin
      const u = new URL(location.href);
      u.searchParams.delete('hs');
      history.replaceState(history.state, '', u.toString());
    }

    /** Auto-join runs once, when the game first opens (not on every return to the lobby). */
    let autoTried = false;
    function showMenu(msg = '', bad = false) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="hs-card hs-menu">
        <button class="hs-back" data-a="exit">← Games</button>
        <h1><span>H</span>&amp;<span>S</span></h1>
        <p class="hs-sub">Hide and seek! Hide in a big village full of blocks. The seekers have bats.</p>
        <label class="hs-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <button class="hs-go hs-propgo" data-a="prop">🎭 PROP HUNT<small>Turn into a crate, a tree or a cow and fool everybody</small></button>
        <button class="hs-go" data-a="host">Host a game<small>Friends join with a QR code or a code</small></button>
        <label class="hs-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="hs-join"><input class="hs-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="hs-online"><div class="hs-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="hs-online-list">Looking…</div></div>
        <p class="hs-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="hs-how"><summary>How to play</summary>
          <p>Everyone waits in the lobby (walk around!). Step on a pad to pick your character. The host picks how many seekers (up to 10) and they're chosen at random.</p>
          <p>Hiders get ${HIDE_TIME} seconds to hide while the seekers count. Hiders have 2 hearts. A seeker's bat does 1 heart. Seekers run 1.25× as fast. Get caught and you become a seeker too. If anyone is still hiding when time runs out, the hiders win.</p>
          <p><b>Noises:</b> now and then every hider has to make a noise and picks which. 🐭 A tiny squeak is safe (1 point). 🦆 A quack is risky (3). 💨 A GIANT BURP shows everybody exactly where you are, but it's 10 points! Don't pick and you get the hiccups. Points count double if you're never found.</p>
          <ul>${CHARACTERS.map((c) => `<li><b>${c.name}:</b> ${c.power}</li>`).join('')}</ul>
          <p>${touchMode ? 'Drag on the left to walk. Tap 🏏 to swing, ✨ for your power.' : 'WASD or arrows to walk. Space or click to swing the bat. E or Shift for your power. 1, 2 or 3 to pick a noise.'}</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.hs-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.hs-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.hs-msg')!;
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
        else if (a === 'prop' && !busy) {
          // straight in: with a code for friends if we can get one, and bots either way
          busy = true; say('Getting your village ready…');
          setSetting('advanced', true);
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub, false, true); }
          catch (err) { console.warn('H&S: no code, playing with bots', err); await startHost(name(), false, true, true); }
        } else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub); }
          catch (err) {
            busy = false;
            say(`Couldn't make a code (${(err as Error).message}). You can still play here with bots.`, true);
            const b = document.createElement('button');
            b.className = 'hs-ghost'; b.textContent = 'Play with bots';
            b.onclick = () => startHost(name(), false, true);
            msgEl.after(b);
          }
        } else if (a === 'online') {
          const c = (e.target as HTMLElement).closest<HTMLElement>('[data-code]')?.dataset.code;
          if (c) void doJoin(c);
        }
      };
      void refreshOnline();
      // Party: picked from a Party, host straight away; said Yes to an invite, join straight away
      const ticket = msg ? null : partyTicket('hide-and-seek');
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
      const list = screen.querySelector<HTMLElement>('.hs-online-list');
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
    async function startHost(name: string, pub: boolean, offline = false, now = false) {
      if (!offline) hostLink = await hostRoom();
      host = new Host();
      const p = host.add(name);
      myId = p.id;
      code = hostLink?.code ?? '';
      if (code) partyHosted('hide-and-seek', code);
      host.me = p.id;
      host.prop = advanced();
      host.onRoundEnd = () => partyRoundOver('hide-and-seek');
      host.onGems = (n) => offerCards(`${n} gems!`, CARDS);
      resetPerks();
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, s) => {
          const np = host!.add('Player');
          keyToId.set(key, np.id);
          sendTo.set(key, s);
          s({ t: 'you', id: np.id });
          s({ t: 'roster', list: host!.roster() });
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null) { const pl = host!.players.get(id); host!.remove(id); if (pl) toast(`${pl.name} left.`); }
        });
        hl.onMessage((key, m) => { const id = keyToId.get(key); if (id != null) host!.handle(id, m); });
        if (pub) stopListing = listMe(code, `${name}'s game`, () => host?.players.size ?? 1);
      }
      if (now) { for (let i = 0; i < 5; i++) host.addBot(); host.setMinutes(3); }
      else if (!hostLink) { host.addBot(); host.addBot(); }
      enterPlay(!now);
      if (now) { offerCards('Get ready!', CARDS); host.start(); }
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
          link.send({ t: 'hello', name, ch: 0 });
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
        for (const r of m.list) looks.set(r.id, { name: r.name, color: r.color, ch: r.ch });
      } else if (m.t === 's') applySnap(m);
      else if (m.t === 'fx') for (const f of m.list) onFx(f);
    }

    function applySnap(s: Extract<ToFriend, { t: 's' }>) {
      if (!host) {
        // snapshots come on the fast lane, which can deliver them out of order: an old one is no use
        if (s.time <= lastSnapTime) return;
        lastSnapTime = s.time;
        snaps.push(s.time, s);
        const sample = s.time - now();
        clockOffset = clockOffset == null ? sample : clockOffset + (sample - clockOffset) * 0.1;
      }
      const prevPhase = phase;
      gems = s.g ?? []; radar = s.ra ?? 0; noiseEnd = s.nz ?? 0; prop = !!s.prop; phase = s.ph; end = s.end; seed = s.seed; win = s.win; settings = s.set;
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
      decoys = s.d.map((a) => ({ id: a[0], owner: a[1], x: a[2], y: a[3], f: a[4], until: a[5] }));
      const an = s.an ?? [];
      if (animals.length !== an.length) animals = an.map(([k, x, y, f]) => ({ k, x, y, f, tx: x, ty: y, walking: false }));
      an.forEach(([k, x, y, f], i) => { const a = animals[i]; if (a.k !== k || Math.hypot(a.x - x, a.y - y) > 4) { a.x = x; a.y = y; } a.k = k; a.tx = x; a.ty = y; a.f = f; });
      if (prevPhase !== phase) onPhase(prevPhase);
    }

    function onPhase(prev: Phase) {
      const p = myP();
      if (phase === 'hide' && p) {
        if (p.role === SEEKER) banner('You are a SEEKER! 🏏', 3);
        else if (p.role === HIDER) banner(prop ? `Walk up to something, then ${touchMode ? 'tap 🎭' : 'press R'} to become it!` : 'HIDE! 🙈', prop ? 5 : 3);
      }
      if (phase === 'seek') banner('Ready or not, here they come!', 2.5);
      if (phase === 'end' && prev !== 'end' && p && p.role !== WATCH && p.role !== LOBBY) {
        recordStat(GAME_ID, 'Rounds played');
        const won = (win.startsWith('Hiders') && p.role === HIDER) || (win.startsWith('Seekers') && p.role === SEEKER && !p.caught);
        if (won) recordStat(GAME_ID, 'Rounds won');
        if (p.role === HIDER) recordStat(GAME_ID, 'Times never found');
        if (p.pts) recordBest(GAME_ID, 'Most noise points', p.pts);
        tone(won ? 660 : 220, 0.4);
      }
      if (phase === 'lobby') { particles.length = 0; lastPad = -1; }
    }

    function onFx(f: Fx) {
      if (f.to != null && f.to !== myId) return;
      const p = myP();
      switch (f.k) {
        case 'toast': toast(f.text ?? ''); break;
        case 'hit':
          burst(f.x!, f.y!, '#ff5252', 10);
          particles.push({ x: f.x!, y: f.y! - 0.6, vx: 0, vy: -1.2, life: 1, max: 1, color: '#ff5252', size: 0.5, text: '-❤️' });
          tone(f.id === myId ? 150 : 300, 0.15, 'square');
          if (f.id === myId && navigator.vibrate) navigator.vibrate(120);
          break;
        case 'pop': burst(f.x!, f.y!, '#ffffff', 16); tone(500, 0.2); break;
        case 'caught':
          burst(f.x!, f.y!, '#ffd23f', 20);
          particles.push({ x: f.x!, y: f.y! - 0.8, vx: 0, vy: -0.8, life: 1.6, max: 1.6, color: '#ffd23f', size: 0.6, text: 'CAUGHT!' });
          if (f.id === myId) banner('Caught! Now you seek 🏏', 3);
          break;
        case 'swing': if (p && view().map && Math.hypot((f.x ?? 0) - me.x, (f.y ?? 0) - me.y) < 12) tone(f.id === myId ? 420 : 340, 0.08, 'triangle'); break;
        case 'stomp': stomps = stomps.filter((q) => hostTime() - q.at < 1); stomps.push({ x: f.x!, y: f.y!, at: hostTime() }); if (Math.hypot(f.x! - me.x, f.y! - me.y) < 14) tone(70, 0.35, 'square'); break;
        case 'wiggle': wiggle.set(f.id!, hostTime() + WIGGLE); if (f.id === myId) tone(520, 0.2, 'triangle'); break;
        case 'noise': {
          const N = NOISES[f.n ?? 0], d = Math.hypot(f.x! - me.x, f.y! - me.y), mine = f.id === myId;
          if (!N || (!mine && d > N.hear)) break; // too far away to hear
          rings = rings.filter((q) => now() - q.at < RING_TIME);
          rings.push({ x: f.x!, y: f.y!, n: f.n ?? 0, at: now(), mine });
          try { audio ??= new AudioContext(); playNoise(audio, f.n ?? 0, mine ? 1 : Math.max(0.15, 1 - d / 45)); } catch { /* no sound */ }
          if (mine && N.pts) particles.push({ x: me.x, y: me.y - 0.9, vx: 0, vy: -0.8, life: 1.6, max: 1.6, color: '#8dff9a', size: 0.55, text: `+${N.pts}` });
          if (mine && f.n === BURP && navigator.vibrate) navigator.vibrate([60, 30, 60, 30, 200]);
          break;
        }
        case 'say': particles.push({ x: f.x!, y: f.y! - 0.7, vx: 0, vy: -0.8, life: 1.2, max: 1.2, color: '#ffffff', size: 0.5, text: f.text }); break;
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

    // ---------- HUD ----------
    function toast(text: string) {
      if (!text) return;
      const t = document.createElement('div');
      t.className = 'hs-toast';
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

    /** The three noises to pick from, with the time left. */
    let noiseKey = '', wasNoise = false;
    function noisePanel(p: P | null, t: number) {
      const open = noiseEnd > t && phase === 'seek', pick = open && !!p && p.role === HIDER && !p.noisy;
      if (open && !wasNoise && p) {
        if (p.role === HIDER) { banner('Make a noise! 🔊', 1.6); tone(620, 0.15, 'triangle'); }
        else if (p.role === SEEKER) { toast('👂 Shhh, listen! The hiders have to make a noise.'); tone(440, 0.2, 'triangle'); }
      }
      wasNoise = open;
      noiseEl.hidden = !pick;
      if (!pick) { noiseKey = ''; return; }
      if (noiseKey !== 'on') {
        noiseKey = 'on';
        noiseEl.innerHTML = `<div class="hs-ntime"><i></i></div><div class="hs-nrow">${NOISES.map((N, n) => (n === HICCUP ? '' : `<button data-n="${n}" class="n${n}"><kbd>${n}</kbd><span>${N.icon}</span><b>${N.name}</b><small>${N.note}</small><em>+${N.pts}</em></button>`)).join('')}</div>`;
      }
      noiseEl.querySelector<HTMLElement>('i')!.style.width = `${Math.max(0, ((noiseEnd - t) / PICK_TIME) * 100)}%`;
    }
    function makeNoise(n: number) {
      const p = myP();
      if (p && p.role === HIDER && !p.noisy && noiseEnd > hostTime()) send({ t: 'noise', n });
    }

    const fmt = (s: number) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    let hudKey = '';
    /** Everyone but the people who only stroll around the lobby. */
    const party = () => [...players.values()].filter((p) => p.id < WALKERS);
    function hud() {
      const t = hostTime(), p = myP();
      const counts = { h: 0, s: 0 };
      for (const o of players.values()) { if (o.role === HIDER) counts.h++; else if (o.role === SEEKER) counts.s++; }
      phaseEl.innerHTML = phase === 'lobby' ? `<b>Lobby</b> · ${party().length} here${code ? ` · Code <b class="hs-codetag">${code}</b>` : ''}`
        : phase === 'hide' ? `<b>Hide!</b> ${fmt(end - t)} · 🙈 ${counts.h} · 🏏 ${counts.s}`
        : phase === 'seek' ? `<b>Seek</b> ${fmt(end - t)} · 🙈 ${counts.h} left · 🏏 ${counts.s}`
        : `<b>Round over</b> · back to the lobby in ${fmt(end - t)}`;
      if (bannerUntil && now() > bannerUntil) { bannerEl.hidden = true; bannerUntil = 0; }
      if (phase === 'end' && !bannerUntil) { bannerEl.textContent = win; bannerEl.hidden = false; }
      else if (phase !== 'end' && !bannerUntil) bannerEl.hidden = true;

      blindEl.hidden = !(p && p.role === SEEKER && phase === 'hide');
      if (!blindEl.hidden) blindEl.innerHTML = `<div><b>You're a seeker! 🏏</b><span>Counting… ${Math.max(0, Math.ceil(end - t))}</span><small>The hiders are hiding. Find them all!</small></div>`;

      if (p) {
        const c = CHARACTERS[look(p.id).ch];
        const ready = Math.max(0, p.cd - t), on = t < p.ab;
        const roleText = p.role === SEEKER ? (p.caught ? 'Seeker (caught)' : 'Seeker') : p.role === HIDER ? 'Hider' : p.role === WATCH ? 'Watching (next round you play)' : 'In the lobby';
        const hearts = p.role === HIDER ? '❤️'.repeat(p.hp) + '🤍'.repeat(Math.max(0, HIDER_HEARTS + perk('heart') - p.hp)) : '';
        const pw = p.role === HIDER && phase !== 'lobby' && phase !== 'end'
          ? (p.blk ? (prop ? `You're a ${PROP_NAMES[p.blk]}!` : 'Block! ' + fmt(p.ab - t)) : on ? 'Power on! ' + fmt(p.ab - t) : ready > 0 ? 'Power in ' + Math.ceil(ready) + 's' : `Power ready! (${touchMode ? '✨' : 'E'})`)
          : prop && p.role === SEEKER && phase === 'seek' ? (p.mc > t ? `Stomp in ${Math.ceil(p.mc - t)}s` : `Stomp ready! (${touchMode ? '👣' : 'R'})`) : '';
        meEl.innerHTML = `<b>${esc(c.name)}</b><span>${roleText} ${hearts}</span>${pw ? `<span class="hs-pw${ready <= 0 && !on ? ' ready' : ''}">${pw}</span>` : ''}${phase !== 'lobby' && (p.role === HIDER || p.pts) ? `<span class="hs-pts">🔊 ${p.pts} noise point${p.pts === 1 ? '' : 's'}</span>` : ''}`;
        const canMorph = prop && ((p.role === HIDER && (phase === 'hide' || phase === 'seek')) || (p.role === SEEKER && phase === 'seek'));
        const wait = Math.max(0, p.mc - t);
        morphBtn.hidden = !canMorph;
        morphBtn.textContent = wait > 1.6 ? String(Math.ceil(wait)) : p.role === SEEKER ? '👣' : p.blk ? '🙂' : '🎭';
        morphBtn.classList.toggle('cool', wait > 0);
        batBtn.hidden = !(phase === 'lobby' || (p.role === SEEKER && phase === 'seek'));
        batBtn.classList.toggle('wait', phase === 'lobby');
        const batReady = t - p.swing >= BAT_COOLDOWN;
        batBtn.classList.toggle('cool', !batReady);
        powerBtn.hidden = !(p.role === HIDER && (phase === 'hide' || phase === 'seek'));
        powerBtn.textContent = p.blk && !prop ? '🌿' : ready > 0 && !on ? String(Math.ceil(ready)) : '✨';
        powerBtn.classList.toggle('cool', ready > 0 && (!p.blk || prop));
      }
      noisePanel(p, t);
      lobbyPanel();
      if (p && p.role !== lastRole) {
        lastRole = p.role;
        if (p.role === WATCH) toast('A round is going on. You can watch and you will play in the next round.');
      }
    }

    function lobbyPanel() {
      if (phase !== 'lobby') { if (lobbyEl.innerHTML) { lobbyEl.innerHTML = ''; hudKey = ''; } return; }
      const p = myP();
      const bots = host ? [...host.players.values()].filter((o) => o.bot).length : 0;
      const list = party().map((o) => `${o.id}:${look(o.id).name}:${look(o.id).ch}:${look(o.id).color}`).join('|');
      const key = `${host?.prop}#${list}#${settings.seekers}#${settings.minutes}#${bots}#${p ? look(p.id).ch : -1}`;
      if (key === hudKey) return;
      hudKey = key;
      const c = p ? CHARACTERS[look(p.id).ch] : CHARACTERS[0];
      const n = party().length;
      lobbyEl.innerHTML = `<div class="hs-card hs-lobbycard">
        <div class="hs-you">${p ? charIcon(look(p.id).ch, look(p.id).color) : ''}<div><b>${esc(c.name)}</b><small>${esc(c.power)}</small><small class="dim">Step on a pad at the top to change.</small></div></div>
        <div class="hs-players">${party().map((o) => `<span style="--c:${look(o.id).color}">${esc(look(o.id).name)}${o.id === myId ? ' (you)' : ''}</span>`).join('')}</div>
        ${host ? `<button class="hs-propbtn${host.prop ? ' on' : ''}" data-a="prop-flip">🎭 Prop Hunt: <b>${host.prop ? 'ON' : 'OFF'}</b><small>Everyone can turn into objects and animals</small></button>
        <div class="hs-set">
          <div><span>Seekers</span><button data-a="seek-">−</button><b>${settings.seekers}</b><button data-a="seek+">+</button></div>
          <div><span>Round</span><button data-a="min-">−</button><b>${settings.minutes} min</b><button data-a="min+">+</button></div>
          <div><span>Bots</span><button data-a="bot-">−</button><b>${bots}</b><button data-a="bot+">+</button></div>
        </div>
        <button class="hs-go" data-a="start" ${n >= 2 ? '' : 'disabled'}>${n >= 2 ? 'Start!' : 'Need 2 players (invite or add a bot)'}</button>`
        : `<p class="hs-wait">Waiting for the host to start… (${settings.seekers} seeker${settings.seekers === 1 ? '' : 's'}, ${settings.minutes} min)</p>`}
      </div>`;
    }

    const iconCache = new Map<string, string>();
    function charIcon(ch: number, color: string) {
      const k = ch + color;
      if (!iconCache.has(k)) {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const x = c.getContext('2d')!;
        character(x, ch, color, 32, 34, Math.PI / 2, 56, { seeker: false, alpha: 1, swing: -1, t: 0 });
        iconCache.set(k, c.toDataURL());
      }
      return `<img class="hs-icon" src="${iconCache.get(k)}" alt="">`;
    }

    async function showInvite() {
      if (!code) { toast('This game is just you and bots, so there is no code.'); return; }
      const url = `${location.origin}${location.pathname}?hs=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="hs-card"><h2>Join my game!</h2>
        <p>Scan this with a phone camera:</p><img class="hs-qr" alt="QR code to join">
        <p>Or open H&amp;S and type the code:</p><div class="hs-bigcode">${code}</div>
        <p class="hs-link">${esc(url)}</p>
        <button class="hs-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.hs-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.hs-qr')?.remove(); }
    }

    play.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'invite') void showInvite();
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') pauseEl.hidden = false;
      else if (a === 'resume') pauseEl.hidden = true;
      else if (a === 'leave') { leave(true); showMenu(); }
      else if (host) {
        if (a === 'seek+') host.setSeekers(host.set.seekers + 1);
        else if (a === 'seek-') host.setSeekers(host.set.seekers - 1);
        else if (a === 'min+' || a === 'min-') {
          const i = ROUND_CHOICES.indexOf(host.set.minutes) + (a === 'min+' ? 1 : -1);
          host.setMinutes(ROUND_CHOICES[Math.max(0, Math.min(ROUND_CHOICES.length - 1, i))]);
        } else if (a === 'bot+') { if (host.players.size < 24) host.addBot(); }
        else if (a === 'bot-') host.removeBot();
        else if (a === 'prop-flip') host.prop = !host.prop;
        else if (a === 'start') { if (host.canStart()) offerCards('Get ready!', CARDS); host.start(); }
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
        if ((k === 'e' || k === 'shift' || k === 'k' || k === 'q') && !e.repeat) power();
        if (k >= '1' && k <= '3' && !e.repeat) makeNoise(Number(k));
        if ((k === 'r' || k === 'f') && !e.repeat) morph();
        keys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      } else keys.delete(k);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => keys.clear();
    window.addEventListener('blur', onBlur);

    let lastSwing = 0;
    function swing(at?: number) {
      const p = myP();
      if (!p || !(phase === 'lobby' || (p.role === SEEKER && phase === 'seek')) || now() - lastSwing < BAT_COOLDOWN) return;
      lastSwing = now();
      if (at != null) me.f = at;
      send({ t: 'swing', x: me.x, y: me.y, f: me.f });
    }
    function morph() { if (prop && myP()) send({ t: 'morph' }); }
    function power() {
      const p = myP();
      if (!p || p.role !== HIDER) return;
      send({ t: 'power' });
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
    noiseEl.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (b) { e.preventDefault(); e.stopPropagation(); makeNoise(Number(b.dataset.n)); }
    });
    batBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); swing(); });
    morphBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); morph(); });
    powerBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); power(); });

    // ---------- play ----------
    function enterPlay(invite = true) {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      pauseEl.hidden = true; inviteEl.hidden = true;
      lobbyMap = makeLobby();
      phase = 'lobby';
      me.tp = -1;
      lastRole = -1;
      hudKey = '';
      if (invite) toast(touchMode ? 'Drag on the left side to walk around the lobby.' : 'Walk around with WASD or the arrow keys.');
      if (host && code && invite) setTimeout(() => void showInvite(), 300);
    }

    function leave(byMe: boolean) {
      playing = false;
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null;
      host = null;
      prop = false; animals = []; wiggle.clear(); moving.clear(); lastAt.clear(); stomps = [];
      noiseEnd = 0; rings = []; noiseEl.hidden = true;
      players.clear(); looks.clear(); shown.clear(); decoys = []; keyToId.clear(); sendTo.clear();
      snaps = new SnapBuffer<Snap>(); lastSnapTime = -1;
      clockOffset = null; code = ''; myId = -1;
      lobbyEl.innerHTML = '';
    }

    const cam = { x: 13, y: 8 };
    let lastSent = 0, lastFrame = now(), lastBroadcast = 0, raf = 0;
    let meSeq = 0;
    const sentPos = { x: 0, y: 0, f: 0 };

    function view(): View {
      const list: P[] = [];
      for (const p of players.values()) {
        if (p.id === myId) list.push({ ...p, x: me.x, y: me.y, f: me.f });
        else { const d = shown.get(p.id); list.push(d ? { ...p, x: d.x, y: d.y } : p); }
      }
      const shownDecoys = decoys.map((d) => { const s = decoyShown.get(d.id); return s ? { ...d, x: s.x, y: s.y } : d; });
      return { map: currentMap(), me: list.find((p) => p.id === myId) ?? null, players: list, decoys: shownDecoys, look, phase, time: hostTime(), particles, cam, gems, radar, animals, wiggle, moving, stomps };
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
        // a slow drifting village behind the menu
        if (!villageMap) { villageMap = makeVillage(12345); villageSeed = -99; }
        const vm = villageMap;
        cam.x = 46 + Math.sin(t * 0.05) * 20; cam.y = 46 + Math.cos(t * 0.04) * 20;
        draw(ctx, W, H, { map: vm, me: null, players: [], decoys: [], look, phase: 'lobby', time: t, particles: [], cam, gems: [], radar: 0 });
        return;
      }

      if (host) {
        host.tick(dt);
        // the host's own player
        const hp = host.players.get(myId);
        if (hp && (!hp.blk || host.prop) && hp.tp === me.tp) { hp.x = me.x; hp.y = me.y; hp.f = me.f; }
        if (host.rosterDirty) {
          host.rosterDirty = false;
          const r = { t: 'roster', list: host.roster() } as const;
          onFromHost(r);
          for (const s of sendTo.values()) s(r);
        }
        const snap = host.snapshot();
        applySnap(snap as Extract<ToFriend, { t: 's' }>);
        const fx = host.takeFx();
        for (const f of fx) onFx(f);
        if (sendTo.size) {
          if (t - lastBroadcast > 1 / 20) { lastBroadcast = t; for (const s of sendTo.values()) s(snap, true); }
          if (fx.length) for (const [key, s] of sendTo) { const id = keyToId.get(key); const mine = fx.filter((f) => f.to == null || f.to === id); if (mine.length) s({ t: 'fx', list: mine }); }
        }
      }

      const p = myP();
      const map = currentMap();
      if (p) {
        // move yourself
        let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
        let my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.y;
        const len = Math.hypot(mx, my);
        if (len > 1) { mx /= len; my /= len; }
        const sp = pauseEl.hidden ? speedOf(p, phase, hostTime(), prop) * (modOn('zoom') ? 1.4 : 1) * (1 + 0.06 * perk('run')) : 0;
        if (len > 0.15 && sp > 0) {
          const n = move(map, me.x, me.y, mx * sp * dt, my * sp * dt, RADIUS, phase === 'lobby' ? [] : disguised(players.values(), myId));
          me.x = n.x; me.y = n.y; me.f = Math.atan2(my, mx);
        }
        if (p.blk && !prop) { me.x = p.x; me.y = p.y; }
        // step on a pad in the lobby to pick that character
        if (phase === 'lobby' && tileAt(map, me.x, me.y) === PAD) {
          const pd = map.pads.find((q) => q.x === Math.floor(me.x) && q.y === Math.floor(me.y));
          if (pd && pd.ch !== lastPad) { lastPad = pd.ch; if (look(myId).ch !== pd.ch) { send({ t: 'pick', ch: pd.ch }); tone(700, 0.15); } }
        } else lastPad = -1;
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
        // friends: between the two snapshots around the moment being drawn
        const A = new Map(smp.a.p.map((a) => [a[0], a])), B = new Map(smp.b.p.map((a) => [a[0], a]));
        for (const [id, d] of shown) {
          const a = A.get(id), b = B.get(id);
          if (!b) continue;
          // a teleport (tp changed) jumps straight there
          if (a && a[11] === b[11]) { d.x = lerp(a[1], b[1], smp.f); d.y = lerp(a[2], b[2], smp.f); } else { d.x = b[1]; d.y = b[2]; }
        }
        const DA = new Map(smp.a.d.map((a) => [a[0], a])), DB = new Map(smp.b.d.map((a) => [a[0], a]));
        for (const d of decoys) {
          const a = DA.get(d.id), b = DB.get(d.id);
          const x = b ? (a ? lerp(a[2], b[2], smp.f) : b[2]) : d.x, y = b ? (a ? lerp(a[3], b[3], smp.f) : b[3]) : d.y;
          decoyShown.set(d.id, { x, y });
        }
      } else {
        for (const d of shown.values()) { d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k; }
        for (const d of decoys) {
          const s = decoyShown.get(d.id);
          if (!s) decoyShown.set(d.id, { x: d.x, y: d.y }); else { s.x += (d.x - s.x) * k; s.y += (d.y - s.y) * k; }
        }
      }
      for (const a of animals) {
        a.walking = Math.hypot(a.tx - a.x, a.ty - a.y) > 0.015;
        a.x += (a.tx - a.x) * k; a.y += (a.ty - a.y) * k;
      }
      if (prop) for (const pl of players.values()) {
        const x = pl.id === myId ? me.x : shown.get(pl.id)?.x ?? pl.x, y = pl.id === myId ? me.y : shown.get(pl.id)?.y ?? pl.y;
        const l = lastAt.get(pl.id);
        if (!l || t - l.t > 0.12) {
          if (l && Math.hypot(x - l.x, y - l.y) > 0.03) moving.add(pl.id); else moving.delete(pl.id);
          lastAt.set(pl.id, { x, y, t });
        }
      }
      for (const id of decoyShown.keys()) if (!decoys.some((d) => d.id === id)) decoyShown.delete(id);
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
      rings = rings.filter((q) => t - q.at < RING_TIME);
      drawNoises(ctx, W, H, cam, rings, t);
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

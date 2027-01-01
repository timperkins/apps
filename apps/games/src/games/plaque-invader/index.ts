// Plaque Invader: one player is the toothbrush, everyone else is plaque trying to give the tooth 4 cavities.
// The toothbrush clicks the glowing weak spots on the plaque (3 hits and it's scrubbed off, back in 10 seconds)
// and brushes the tooth to give a spot a 10 second shield (90% less damage). Rules are in ./sim.ts.
//
// Play solo against bots on either side, or host a room (PeerJS prefix trom-plaque-, see ../coop/net.ts) and
// friends join with a code or QR code. The host runs the game and sends snapshots; friends send their input.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { joinRoom, openRoom, cleanCode, type Host, type Link } from '../coop/net';
import { playerName, recordStat } from '../../hub/account';
import { advanced, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { aimAt, type AimPoint } from '../../hub/mods/aim';
import { roundOver } from '../../hub/ocoins';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import {
  CAVITIES_TO_WIN, COLORS, Game, H, MAX_PLAQUE, MIN_PLAQUE, PLAQUE_HP, PLAQUE_R, RESPAWN, ROUND, SHIELD_TIME, SPOT_HIT, W, ZONE_HP, ZONE_R,
  noBoost, spotPos, type Fx, type Member, type Side, type Spot,
} from './sim';

const GAME_ID = 'plaque-invader';
const PREFIX = 'trom-plaque-';
const NAME_KEY = 'plaque-invader-name';
const MAX_PLAYERS = 7; // 1 toothbrush + 6 plaque

// Advanced mode: pick one every 30 seconds
const slow: Card = { id: 'slow', icon: '🍯', name: 'Sticky syrup', note: 'The plaque moves slower.', max: 3 };
const BRUSH_CARDS: Card[] = [
  { id: 'wide', icon: '🪥', name: 'Bigger bristles', note: 'Weak spots are easier to hit.', max: 3 },
  { id: 'strong', icon: '💪', name: 'Power brush', note: 'Every hit takes one more weak spot.', max: 2 },
  { id: 'scrub', icon: '🌀', name: 'Quick scrub', note: 'Shields go up faster.', max: 3 },
  { id: 'mint', icon: '🌿', name: 'Super mint', note: 'Shields last longer.', max: 3 },
  { id: 'floss', icon: '🦷', name: 'Dentist visit', note: 'Heals every spot on the tooth right now.' },
  slow,
];
const PLAQUE_CARDS: Card[] = [
  { id: 'speed', icon: '👟', name: 'Slippery', note: 'You move faster.', max: 4 },
  { id: 'bite', icon: '😬', name: 'Sharp teeth', note: 'You chew faster.', max: 4 },
  { id: 'back', icon: '⏪', name: 'Quick comeback', note: 'You come back sooner.', max: 3 },
  { id: 'dash', icon: '💨', name: 'Dash again', note: 'Your dash is ready sooner.', max: 3 },
  { id: 'tough', icon: '🪨', name: 'Hard shell', note: 'Some hits just bounce off you.', max: 3 },
];

type Level = 'easy' | 'normal' | 'hard';
const SKILL: Record<Level, number> = { easy: 0.2, normal: 0.32, hard: 0.5 };

// ---------- messages ----------

/** One plaque in a snapshot: id, x, y, hp, respawn seconds (-1 alive), shuffle number, spots (k, a, d...), dashing, chewing zone. */
type PS = [number, number, number, number, number, number, number[], number, number];
interface Snap {
  t: 's'; tm: number; ov: '' | Side; z: number[]; p: PS[]; b: [number, number, number]; fx: [string, number, number][]; k: number;
}
interface Roster { brush: { id: number; name: string; bot: boolean }; plaque: { id: number; name: string; color: string; bot: boolean }[] }
type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'lobby'; players: { id: number; name: string }[]; brush: number; bots: number; level: Level }
  | { t: 'start'; roster: Roster }
  | { t: 'roster'; roster: Roster }
  | Snap;
type ToHost =
  | { t: 'hi'; name: string }
  | { t: 'in'; mx: number; my: number; dash: boolean }
  | { t: 'bin'; x: number; y: number; down: boolean }
  | { t: 'hit'; pid: number; k: number; gen: number }
  | { t: 'miss'; x: number; y: number };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const r1 = (v: number) => Math.round(v * 10) / 10;

function snapOf(g: Game, fx: Fx[]): Snap {
  return {
    t: 's', tm: r1(g.time), ov: g.over, k: g.kills,
    z: g.zones.flatMap((z) => [Math.round(z.hp), r1(z.shield), Math.round(z.scrub * 100) / 100]),
    p: g.plaques.map((p) => [p.id, Math.round(p.x), Math.round(p.y), p.hp, p.dead ? r1(p.respawn) : -1, p.gen,
      p.spots.flatMap((s) => [s.k, Math.round(s.a * 100) / 100, Math.round(s.d)]), p.dashT > 0 ? 1 : 0, p.bite]),
    b: [Math.round(g.brush.x), Math.round(g.brush.y), g.brush.down ? 1 : 0],
    fx: fx.map((f) => [f.k, Math.round(f.x), Math.round(f.y)]),
  };
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Plaque Invader';
    root.innerHTML = `<div class="pi">
      <canvas class="pi-canvas"></canvas>
      <div class="pi-hud" hidden>
        <div class="pi-top"><span class="pi-time"></span><span class="pi-cav"></span><span class="pi-kills"></span><button class="pi-menu-btn" data-a="leave">✕</button></div>
        <div class="pi-role"></div>
        <div class="pi-dead" hidden></div>
        <button class="pi-dash" data-a="dash" hidden>💨 Dash</button>
      </div>
      <div class="pi-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.pi')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.pi-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.pi-screen'), hud = $('.pi-hud');
    const timeEl = $('.pi-time'), cavEl = $('.pi-cav'), killsEl = $('.pi-kills'), roleEl = $('.pi-role'), deadEl = $('.pi-dead'), dashBtn = $('.pi-dash');
    const touch = matchMedia('(pointer: coarse)').matches;

    // ---------- session ----------
    let room: Host | null = null;
    const links = new Map<number, Link>();
    const names = new Map<number, string>(); // host: everyone in the room (0 is the host)
    let friend: Link | null = null;
    let myId = 0;
    let nextId = 1;
    let sim: Game | null = null; // only on the host (or solo)
    let roster: Roster | null = null;
    let brushPick = 0; // host: who is the toothbrush (-1 = a bot)
    let bots = 2;
    let level: Level = 'normal';
    let lobbyCode = '';
    let playing = false;
    let solo = false;
    let ended = false;
    let leaving = false;
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const myName = () => savedName || 'Player';

    // what we draw (the host builds it from the game, friends get it in snapshots)
    let view: Snap | null = null;
    const shown = new Map<number, { x: number; y: number }>();
    const parts: { k: string; x: number; y: number; t: number }[] = [];
    let flash: { k: string; t: number } | null = null;

    const mySide = (): Side | null => (!roster ? null : roster.brush.id === myId && !roster.brush.bot ? 'brush' : roster.plaque.some((p) => p.id === myId && !p.bot) ? 'plaque' : null);

    function toHost(m: ToHost) {
      if (sim) handle(myId, m);
      else friend?.send(m);
    }
    function toFriends(m: ToFriend, fast = false) {
      for (const l of links.values()) (fast ? l.sendFast(m) : l.send(m));
    }

    // ---------- host side ----------
    function handle(from: number, m: ToHost) {
      if (m.t === 'hi') {
        names.set(from, (m.name || 'Player').slice(0, 14));
        if (sim && playing) {
          // joined during a round: they come in as plaque
          const bot = sim.plaques.find((p) => p.bot);
          if (bot || sim.plaques.length < MAX_PLAQUE) {
            // take over a bot, or come in as a new plaque
            if (bot) { bot.bot = false; bot.id = from; bot.name = names.get(from)!; }
            else sim.addPlaque({ id: from, name: names.get(from)!, bot: false });
            roster = rosterOf(sim);
            links.get(from)?.send({ t: 'start', roster });
            toFriends({ t: 'roster', roster });
          }
        } else sendLobby();
        return;
      }
      if (!sim) return;
      if (m.t === 'in') sim.inputPlaque(from, Number(m.mx) || 0, Number(m.my) || 0, !!m.dash);
      else if (m.t === 'bin' && sim.brush.id === from && !sim.brush.bot) sim.inputBrush(Number(m.x) || 0, Number(m.y) || 0, !!m.down);
      else if (m.t === 'hit' && sim.brush.id === from) {
        if (!sim.hit(m.pid, m.k, m.gen)) { const p = sim.plaque(m.pid); if (p && !p.dead) sim.miss(p.x, p.y); }
      }
      else if (m.t === 'miss' && sim.brush.id === from) sim.miss(m.x, m.y);
    }

    function rosterOf(g: Game): Roster {
      return {
        brush: { id: g.brush.id, name: g.brush.name, bot: g.brush.bot },
        plaque: g.plaques.map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot })),
      };
    }

    function lobbyPlayers() { return [...names.entries()].map(([id, name]) => ({ id, name })); }

    function sendLobby() {
      if (!names.has(brushPick) && brushPick !== -1) brushPick = 0;
      toFriends({ t: 'lobby', players: lobbyPlayers(), brush: brushPick, bots, level });
      if (!playing) showLobby();
    }

    // ---------- mods and power cards ----------
    let cardT = 30, rushT = 25;
    /** Puts your mods and cards into the game. */
    function tune() {
      if (!sim) return;
      const side = mySide(), b = noBoost();
      if (!links.size && (side === 'brush' || side === 'plaque')) {
        b.side = side;
        b.god = modOn('god');
        b.speed = (1 + perk('speed') * 0.15) * (modOn('fast') ? 1.7 : 1);
        b.bite = (1 + perk('bite') * 0.25) * (modOn('mega') ? 4 : 1);
        b.respawn = Math.pow(0.7, perk('back')) * (modOn('quick') ? 0.2 : 1);
        b.dash = Math.pow(0.75, perk('dash')) * (modOn('quick') ? 0.2 : 1);
        b.tough = perk('tough') * 0.15;
        b.wide = perk('wide') * 5 + (modOn('wide') ? 22 : 0);
        b.strong = perk('strong') + (modOn('mega') ? 2 : 0);
        b.scrub = (1 + perk('scrub') * 0.4) * (modOn('quick') ? 3 : 1);
        b.shield = 1 + perk('mint') * 0.4;
        b.foes = (modOn('sleepy') ? 0.45 : 1) * (advanced() ? 1.12 : 1) * Math.pow(0.88, perk('slow'));
      }
      sim.boost = b;
      sim.botSkill = side === 'plaque' ? Math.min(1, SKILL[level] * (advanced() ? 1.25 : 1)) * (modOn('sleepy') ? 0.2 : 1) : SKILL[level];
    }
    /** Advanced mode: cards every 30 seconds, and a sugar rush now and then. */
    function stepAdvanced(dt: number) {
      if (!sim || sim.over) return;
      tune();
      if (!advanced() || links.size) return;
      cardT -= dt; rushT -= dt;
      if (rushT <= 0) { rushT = 32; sim.rush = 6; rushFlash = 2.5; }
      if (cardT <= 0) {
        cardT = 30;
        offerCards('Pick a power!', sim.boost.side === 'brush' ? BRUSH_CARDS : PLAQUE_CARDS, (id) => {
          if (id === 'floss' && sim) for (const z of sim.zones) if (z.hp > 0) z.hp = Math.min(ZONE_HP, z.hp + 35);
          tune();
        });
      }
    }
    let rushFlash = 0;

    function startRound() {
      const people = lobbyPlayers();
      const brushM: Member = brushPick === -1 || !names.has(brushPick)
        ? { id: -1, name: 'Toothbrush Bot', bot: true }
        : { id: brushPick, name: names.get(brushPick)!, bot: false };
      const plaqueM: Member[] = people.filter((p) => p.id !== brushM.id).slice(0, MAX_PLAQUE).map((p) => ({ ...p, bot: false }));
      const want = Math.min(MAX_PLAQUE, Math.max(MIN_PLAQUE, plaqueM.length + bots));
      const botNames = ['Gunk', 'Slime', 'Crusty', 'Ick', 'Fuzz', 'Grime'];
      for (let i = 0; plaqueM.length < want; i++) plaqueM.push({ id: 1000 + i, name: botNames[i % botNames.length], bot: true });
      sim = new Game(brushM, plaqueM);
      sim.botSkill = SKILL[level];
      resetPerks(); cardT = 30; rushT = 25;
      roster = rosterOf(sim);
      toFriends({ t: 'start', roster });
      beginPlay();
    }

    async function host() {
      screen.innerHTML = `<div class="pi-card"><h2>Opening a room…</h2></div>`;
      try {
        room = await openRoom(PREFIX);
      } catch (e) {
        room = null;
        showMenu(`Couldn't open a room: ${(e as Error).message}`);
        return;
      }
      lobbyCode = room.code;
      solo = false;
      myId = 0;
      names.clear();
      names.set(0, myName());
      brushPick = 0;
      partyHosted(GAME_ID, lobbyCode);
      room.onLink((l) => {
        if (names.size >= MAX_PLAYERS) { l.send({ t: 'full' }); setTimeout(() => l.close(), 500); return; }
        const id = nextId++;
        links.set(id, l);
        l.send({ t: 'welcome', id });
        if (roster) l.send({ t: 'roster', roster });
        l.onMessage((m) => handle(id, m as ToHost));
        l.onClose(() => {
          links.delete(id);
          names.delete(id);
          if (sim) {
            // they left: a bot takes over
            if (sim.brush.id === id) { sim.brush.bot = true; sim.brush.name = 'Toothbrush Bot'; }
            const p = sim.plaque(id);
            if (p) { p.bot = true; p.name += ' (bot)'; p.mx = p.my = 0; }
            roster = rosterOf(sim);
            toFriends({ t: 'roster', roster });
          }
          if (!playing) sendLobby();
        });
      });
      sendLobby();
    }

    function playSolo(side: Side) {
      solo = true;
      myId = 0;
      names.clear();
      names.set(0, myName());
      brushPick = side === 'brush' ? 0 : -1;
      bots = side === 'brush' ? 3 : 2;
      startRound();
    }

    // ---------- friend side ----------
    async function join(code: string) {
      code = cleanCode(code);
      if (!code) return;
      screen.innerHTML = `<div class="pi-card"><h2>Joining ${esc(code)}…</h2></div>`;
      try {
        friend = await joinRoom(PREFIX, code);
      } catch (e) {
        friend = null;
        showMenu((e as Error).message);
        return;
      }
      lobbyCode = code;
      solo = false;
      const f = friend;
      f.onMessage((raw) => {
        const m = raw as ToFriend;
        if (m.t === 'welcome') { myId = m.id; f.send({ t: 'hi', name: myName() } satisfies ToHost); }
        else if (m.t === 'full') { leave(); showMenu('That game is full.'); }
        else if (m.t === 'lobby') { if (!playing || ended) { lobbyState = m; showLobby(); } }
        else if (m.t === 'start') { roster = m.roster; view = null; shown.clear(); beginPlay(); }
        else if (m.t === 'roster') roster = m.roster;
        else if (m.t === 's') gotSnap(m);
      });
      f.onClose(() => { if (!leaving) { stopPlay(); friend = null; showMenu('The host left the game.'); } });
    }
    let lobbyState: Extract<ToFriend, { t: 'lobby' }> | null = null;

    function gotSnap(s: Snap) {
      for (const f of s.fx) addFx(f[0], f[1], f[2]);
      view = s;
      if (s.ov && !ended) endRound(s.ov);
    }

    // ---------- screens ----------
    function showMenu(msg = '') {
      stopPlay();
      hud.hidden = true;
      screen.hidden = false;
      const url = new URLSearchParams(location.search).get('pi') ?? '';
      screen.innerHTML = `<div class="pi-card pi-main">
        <button class="pi-back" data-a="exit">← Games</button>
        <div class="pi-logo">🪥<span>🦷</span>🦠</div>
        <h1>Plaque Invader</h1>
        <p class="pi-sub">One player is the <b>toothbrush</b>. Everyone else is <b>plaque</b> trying to break the tooth!</p>
        <label class="pi-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <h3>Play with friends</h3>
        <button class="pi-go" data-a="host">Host a game<small>Friends join with a code</small></button>
        <form class="pi-join"><input class="pi-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(url))}"><button type="submit">Join</button></form>
        <h3>Play against bots</h3>
        <div class="pi-row">
          <button class="pi-pick" data-a="solo-brush"><i>🪥</i><b>Toothbrush</b><span>Scrub 3 plaque bots</span></button>
          <button class="pi-pick" data-a="solo-plaque"><i>🦠</i><b>Plaque</b><span>Team up with 2 bots</span></button>
        </div>
        <div class="pi-levels">${(['easy', 'normal', 'hard'] as Level[]).map((l) => `<button data-level="${l}" class="${l === level ? 'on' : ''}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
        <p class="pi-msg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="pi-how"><summary>How to play</summary>
          <p><b>🪥 Toothbrush:</b> every plaque has ${PLAQUE_HP} glowing <b>weak spots</b>. ${touch ? 'Tap' : 'Click'} them to hurt it. ${PLAQUE_HP} hits and it's scrubbed off, but it comes back in ${RESPAWN} seconds. The spots move every couple of seconds! ${touch ? 'Drag' : 'Hold the mouse and scrub'} over a part of the tooth to brush it: a brushed part gets a <b>shield</b> for ${SHIELD_TIME} seconds and takes 90% less damage.</p>
          <p><b>🦠 Plaque:</b> sit on a part of the tooth to chew it. Chew a part all the way down and it becomes a <b>cavity</b>. Make ${CAVITIES_TO_WIN} cavities to break the tooth! ${touch ? 'Hold the screen to move toward your finger. Tap 💨 to dash.' : 'WASD or arrows to move (or hold the mouse). Space or Shift to dash away from the brush.'}</p>
          <p>The toothbrush wins if the tooth lasts ${Math.round(ROUND / 60 * 10) / 10} minutes. Bots fill the plaque team up to ${MIN_PLAQUE}.</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.pi-name input')!;
      nameIn.addEventListener('input', () => { savedName = nameIn.value.trim(); localStorage.setItem(NAME_KEY, savedName); });
      const codeIn = screen.querySelector<HTMLInputElement>('.pi-code')!;
      codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
      screen.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); void join(codeIn.value); });
    }

    function showLobby() {
      stopPlay();
      hud.hidden = true;
      screen.hidden = false;
      const isHost = !!room;
      const players = isHost ? lobbyPlayers() : lobbyState?.players ?? [];
      const bp = isHost ? brushPick : lobbyState?.brush ?? 0;
      const nb = isHost ? bots : lobbyState?.bots ?? 0;
      const lv = isHost ? level : lobbyState?.level ?? 'normal';
      const plaqueCount = Math.min(MAX_PLAQUE, Math.max(MIN_PLAQUE, players.filter((p) => p.id !== bp).length + nb));
      const botPlaque = plaqueCount - players.filter((p) => p.id !== bp).length;
      const link = `${location.origin}${location.pathname}?pi=${lobbyCode}#${GAME_ID}`;
      screen.innerHTML = `<div class="pi-card pi-lobby">
        <h2>Room code</h2>
        <div class="pi-bigcode">${esc(lobbyCode)}</div>
        <canvas class="pi-qr" width="150" height="150"></canvas>
        <p class="pi-small">Friends open Plaque Invader and type the code, or scan this.</p>
        <h3>Players (${players.length}/${MAX_PLAYERS})</h3>
        <ul class="pi-players">
          ${players.map((p) => `<li class="${p.id === bp ? 'brush' : ''}"><span>${p.id === bp ? '🪥' : '🦠'} ${esc(p.name)}${p.id === myId ? ' (you)' : ''}</span>${isHost && p.id !== bp ? `<button data-brush="${p.id}">Make toothbrush</button>` : p.id === bp ? '<b>Toothbrush</b>' : ''}</li>`).join('')}
          ${bp === -1 ? `<li class="brush"><span>🪥 Toothbrush Bot</span><b>Toothbrush</b></li>` : ''}
          ${botPlaque > 0 ? `<li class="bots"><span>🦠 ${botPlaque} plaque bot${botPlaque === 1 ? '' : 's'}</span></li>` : ''}
        </ul>
        ${isHost ? `
          <div class="pi-set"><span>Extra plaque bots</span><button data-a="bots-">−</button><b>${nb}</b><button data-a="bots+">+</button></div>
          <div class="pi-set"><button data-brush="-1" class="${bp === -1 ? 'on' : ''}">🤖 Bot is the toothbrush</button></div>
          <div class="pi-levels">${(['easy', 'normal', 'hard'] as Level[]).map((l) => `<button data-level="${l}" class="${l === lv ? 'on' : ''}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
          <button class="pi-go" data-a="start">Start!</button>` : `<p class="pi-wait">Waiting for the host to start…</p>`}
        <button class="pi-ghost" data-a="leave">Leave</button>
      </div>`;
      const qr = screen.querySelector<HTMLCanvasElement>('.pi-qr');
      if (qr) QRCode.toCanvas(qr, link, { width: 150, margin: 1 }).catch(() => { qr.hidden = true; });
    }

    screen.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!t) return;
      const a = t.dataset.a;
      if (t.dataset.level) {
        level = t.dataset.level as Level;
        if (room) sendLobby();
        else screen.querySelectorAll('.pi-levels button').forEach((b) => b.classList.toggle('on', b === t));
        return;
      }
      if (t.dataset.brush !== undefined) { brushPick = Number(t.dataset.brush); sendLobby(); return; }
      if (a === 'exit') onExit();
      else if (a === 'host') void host();
      else if (a === 'solo-brush') playSolo('brush');
      else if (a === 'solo-plaque') playSolo('plaque');
      else if (a === 'bots-') { bots = Math.max(0, bots - 1); sendLobby(); }
      else if (a === 'bots+') { bots = Math.min(MAX_PLAQUE, bots + 1); sendLobby(); }
      else if (a === 'start') startRound();
      else if (a === 'again') { if (solo) playSolo(mySide() ?? 'brush'); else if (room) { sim = null; playing = false; ended = false; sendLobby(); } }
      else if (a === 'leave' || a === 'menu') { leave(); showMenu(); }
    });

    // ---------- playing ----------
    let raf = 0;
    let last = 0;
    let sendT = 0;
    const keys = new Set<string>();
    let dashQueued = false;
    const ptr = { x: W / 2, y: H / 2, down: false, active: false };
    let scale = 1, ox = 0, oy = 0;

    function beginPlay() {
      playing = true;
      ended = false;
      parts.length = 0;
      shown.clear();
      view = sim ? snapOf(sim, []) : null;
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      const side = mySide();
      dashBtn.hidden = !(touch && side === 'plaque');
      roleEl.innerHTML = side === 'brush'
        ? `🪥 You're the <b>toothbrush</b>! ${touch ? 'Tap' : 'Click'} the glowing spots on the plaque. ${touch ? 'Drag' : 'Hold and scrub'} on the tooth to shield it.`
        : side === 'plaque' ? `🦠 You're <b>plaque</b>! Sit on the tooth to chew it. ${touch ? 'Tap 💨' : 'Space'} to dash.` : 'Watching';
      roleEl.classList.remove('fade');
      setTimeout(() => roleEl.classList.add('fade'), 6000);
      recordStat(GAME_ID, 'Games played');
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function stopPlay() {
      playing = false;
      cancelAnimationFrame(raf);
    }

    function endRound(w: Side) {
      ended = true;
      const side = mySide();
      const won = side === w;
      if (side) roundOver(won);
      if (side && won) recordStat(GAME_ID, side === 'brush' ? 'Wins as toothbrush' : 'Wins as plaque');
      partyRoundOver(GAME_ID);
      const kills = view?.k ?? 0;
      const cav = view ? countCav(view) : 0;
      setTimeout(() => {
        if (!playing) return;
        screen.hidden = false;
        screen.innerHTML = `<div class="pi-card pi-over ${w}">
          <div class="pi-logo">${w === 'brush' ? '🦷✨' : '🦷💥'}</div>
          <h1>${w === 'brush' ? 'The tooth is safe!' : 'Cavities win!'}</h1>
          <p class="pi-sub">${side ? (won ? '🎉 You won!' : 'You lost this time.') : ''}</p>
          <p>${w === 'brush' ? `The toothbrush held on with ${cav} cavit${cav === 1 ? 'y' : 'ies'}.` : `The plaque made ${CAVITIES_TO_WIN} cavities and broke the tooth.`} Plaque scrubbed off: <b>${kills}</b>.</p>
          ${solo || room ? `<button class="pi-go" data-a="again">${solo ? 'Play again' : 'Back to the lobby'}</button>` : '<p class="pi-wait">Waiting for the host…</p>'}
          <button class="pi-ghost" data-a="menu">Menu</button>
        </div>`;
      }, 1600);
    }

    function leave() {
      leaving = true;
      stopPlay();
      for (const l of links.values()) l.close();
      links.clear();
      room?.close();
      room = null;
      friend?.close();
      friend = null;
      sim = null;
      roster = null;
      view = null;
      lobbyState = null;
      names.clear();
      leaving = false;
    }

    const countCav = (s: Snap) => { let c = 0; for (let i = 0; i < s.z.length; i += 3) if (s.z[i] <= 0) c++; return c; };

    function addFx(k: string, x: number, y: number) {
      parts.push({ k, x, y, t: 0 });
      if (k === 'cavity') flash = { k, t: 0 };
    }

    function frame(t: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const side = mySide();
      // my input
      if (side === 'plaque') {
        let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        let my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
        const me = shown.get(myId);
        if (!mx && !my && ptr.down && me) {
          const dx = ptr.x - me.x, dy = ptr.y - me.y, d = Math.hypot(dx, dy);
          if (d > 12) { mx = dx / d; my = dy / d; }
        }
        sendT -= dt;
        if (sim) { sim.inputPlaque(myId, mx, my, dashQueued); dashQueued = false; }
        else if (sendT <= 0 || dashQueued) {
          sendT = 1 / 30;
          const m: ToHost = { t: 'in', mx: r1(mx), my: r1(my), dash: dashQueued };
          // a dash must not get lost, so it goes the reliable way
          if (dashQueued) friend?.send(m); else friend?.sendFast(m);
          dashQueued = false;
        }
      } else if (side === 'brush') {
        sendT -= dt;
        if (sim) sim.inputBrush(ptr.x, ptr.y, ptr.down);
        else if (sendT <= 0) { sendT = 1 / 30; friend?.sendFast({ t: 'bin', x: Math.round(ptr.x), y: Math.round(ptr.y), down: ptr.down } satisfies ToHost); }
      }
      // the host runs the game
      if (sim) {
        stepAdvanced(dt);
        rushFlash = Math.max(0, rushFlash - dt);
        if (!sim.over) sim.step(dt);
        const fx = sim.fx.splice(0);
        for (const f of fx) addFx(f.k, f.x, f.y);
        const s = snapOf(sim, fx);
        view = s;
        if (links.size) {
          sendT2 -= dt;
          if (sendT2 <= 0 || fx.length || s.ov) { sendT2 = 1 / 20; toFriends(s, !s.ov); }
        }
        if (s.ov && !ended) endRound(s.ov);
      }
      // smooth positions toward the latest snapshot
      if (view) {
        const k = sim ? 1 : 1 - Math.exp(-dt * 14);
        for (const p of view.p) {
          const sh = shown.get(p[0]);
          if (!sh || p[4] >= 0 || Math.hypot(sh.x - p[1], sh.y - p[2]) > 200) shown.set(p[0], { x: p[1], y: p[2] });
          else { sh.x += (p[1] - sh.x) * k; sh.y += (p[2] - sh.y) * k; }
        }
      }
      for (const p of parts) p.t += dt;
      while (parts.length && parts[0].t > 1.2) parts.shift();
      if (flash) { flash.t += dt; if (flash.t > 0.6) flash = null; }
      draw(t / 1000);
      hudUpdate();
    }
    let sendT2 = 0;

    function hudUpdate() {
      if (!view) return;
      const m = Math.floor(view.tm / 60), s = Math.floor(view.tm % 60);
      timeEl.textContent = `⏱ ${m}:${String(s).padStart(2, '0')}`;
      timeEl.classList.toggle('low', view.tm < 20);
      cavEl.textContent = `🕳️ ${countCav(view)} / ${CAVITIES_TO_WIN} cavities`;
      killsEl.textContent = `🧽 ${view.k} scrubbed`;
      const me = view.p.find((p) => p[0] === myId);
      if (me && me[4] >= 0 && mySide() === 'plaque') {
        deadEl.hidden = false;
        deadEl.innerHTML = `You got scrubbed off!<br><b>${Math.ceil(me[4])}</b><small>Back in ${Math.ceil(me[4])} second${Math.ceil(me[4]) === 1 ? '' : 's'}</small>`;
      } else deadEl.hidden = true;
      if (mySide() === 'plaque' && sim) {
        const p = sim.plaque(myId);
        dashBtn.classList.toggle('cool', !!p && p.dashCd > 0);
      }
    }

    // ---------- drawing ----------
    function resize() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(el.clientWidth * dpr);
      canvas.height = Math.round(el.clientHeight * dpr);
      scale = Math.min(canvas.width / W, canvas.height / H);
      ox = (canvas.width - W * scale) / 2;
      oy = (canvas.height - H * scale) / 2;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    function draw(time: number) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#3a0c16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      drawMouth();
      if (!view) return;
      drawTooth(view, time);
      const side = mySide();
      for (const p of view.p) if (p[4] < 0) drawPlaque(p, time, side);
      drawParts();
      if (roster) {
        const b = side === 'brush' ? { x: ptr.x, y: ptr.y, down: ptr.down } : { x: view.b[0], y: view.b[1], down: !!view.b[2] };
        drawBrush(b.x, b.y, b.down, time);
      }
      if (rushFlash > 0) {
        ctx.globalAlpha = Math.min(1, rushFlash);
        ctx.font = '900 54px ui-rounded, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 10; ctx.strokeStyle = '#5a1030'; ctx.strokeText('🍭 SUGAR RUSH!', W / 2, 130);
        ctx.fillStyle = '#ffd0ea'; ctx.fillText('🍭 SUGAR RUSH!', W / 2, 130);
        ctx.globalAlpha = 1;
      }
      if (flash) {
        ctx.fillStyle = `rgba(120,40,0,${0.35 * (1 - flash.t / 0.6)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    function drawMouth() {
      const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 760);
      g.addColorStop(0, '#7a1d2c');
      g.addColorStop(1, '#2e0810');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // the teeth next door
      for (const x of [-10, W + 10]) {
        ctx.fillStyle = '#e9e1cf';
        ctx.beginPath();
        ctx.ellipse(x, 400, 130, 230, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // gums
      ctx.fillStyle = '#e07a8c';
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, 690);
      for (let x = 0; x <= W; x += 40) ctx.quadraticCurveTo(x + 20, 660 + Math.sin(x * 0.02) * 10, x + 40, 690);
      ctx.lineTo(W, H);
      ctx.fill();
      ctx.fillStyle = '#c95a6e';
      ctx.fillRect(0, 740, W, 60);
    }

    function toothPath() {
      ctx.beginPath();
      ctx.moveTo(310, 640);
      ctx.bezierCurveTo(290, 520, 290, 300, 300, 230);
      // bumpy chewing top (cusps)
      ctx.bezierCurveTo(310, 150, 400, 130, 455, 175);
      ctx.bezierCurveTo(500, 140, 560, 140, 600, 180);
      ctx.bezierCurveTo(640, 140, 700, 140, 745, 175);
      ctx.bezierCurveTo(800, 130, 890, 150, 900, 230);
      ctx.bezierCurveTo(910, 300, 910, 520, 890, 640);
      // the roots go down into the gum
      ctx.bezierCurveTo(880, 720, 840, 760, 830, 800);
      ctx.lineTo(370, 800);
      ctx.bezierCurveTo(360, 760, 320, 720, 310, 640);
      ctx.closePath();
    }

    function drawTooth(s: Snap, time: number) {
      ctx.save();
      toothPath();
      const g = ctx.createLinearGradient(300, 0, 900, 0);
      g.addColorStop(0, '#e6dcc4');
      g.addColorStop(0.35, '#fffdf6');
      g.addColorStop(1, '#ddd2b8');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#b9a98a';
      ctx.stroke();
      ctx.clip();
      // gum line over the roots
      ctx.fillStyle = 'rgba(224,122,140,.95)';
      ctx.beginPath();
      ctx.moveTo(280, 800);
      ctx.lineTo(280, 690);
      for (let x = 280; x <= 920; x += 40) ctx.quadraticCurveTo(x + 20, 660 + Math.sin(x * 0.02) * 10, x + 40, 690);
      ctx.lineTo(920, 800);
      ctx.fill();
      ctx.restore();
      // the 8 parts of the tooth
      for (let i = 0; i < s.z.length / 3; i++) {
        const x = [390, 530, 670, 810][i % 4], y = [300, 470][Math.floor(i / 4)];
        const hp = s.z[i * 3], shield = s.z[i * 3 + 1], scrub = s.z[i * 3 + 2];
        const chewed = s.p.some((p) => p[4] < 0 && p[8] === i);
        if (hp <= 0) {
          // cavity: a dark hole
          ctx.fillStyle = '#2a1608';
          ctx.beginPath();
          for (let a = 0; a < 14; a++) {
            const ang = (a / 14) * Math.PI * 2, rr = ZONE_R * (0.72 + ((a * 37) % 7) / 30);
            ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#120802';
          ctx.beginPath();
          ctx.arc(x + 4, y + 6, ZONE_R * 0.45, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        const dmg = 1 - hp / ZONE_HP;
        // stains and cracks as it gets chewed
        ctx.strokeStyle = 'rgba(0,0,0,.08)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(x, y, ZONE_R - 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        if (dmg > 0.02) {
          ctx.fillStyle = `rgba(170,120,30,${0.15 + dmg * 0.55})`;
          ctx.beginPath();
          ctx.arc(x, y, (ZONE_R - 6) * (0.35 + dmg * 0.65), 0, Math.PI * 2);
          ctx.fill();
        }
        if (dmg > 0.4) {
          ctx.strokeStyle = '#5a3a10';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x - 20, y - 26); ctx.lineTo(x - 4, y - 6); ctx.lineTo(x - 14, y + 10);
          if (dmg > 0.7) { ctx.moveTo(x - 4, y - 6); ctx.lineTo(x + 22, y + 4); ctx.lineTo(x + 16, y + 26); }
          ctx.stroke();
        }
        // health bar
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(x - 36, y + ZONE_R - 14, 72, 8);
        ctx.fillStyle = hp > 60 ? '#5ad66a' : hp > 30 ? '#f0c030' : '#f05040';
        ctx.fillRect(x - 36, y + ZONE_R - 14, 72 * (hp / ZONE_HP), 8);
        if (chewed) {
          ctx.strokeStyle = `rgba(255,80,60,${0.5 + Math.sin(time * 10) * 0.3})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(x, y, ZONE_R, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (scrub > 0.01) {
          ctx.strokeStyle = 'rgba(120,220,255,.9)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(x, y, ZONE_R + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * scrub);
          ctx.stroke();
        }
        if (shield > 0) {
          const a = Math.min(1, shield * 2);
          ctx.fillStyle = `rgba(120,220,255,${0.22 * a})`;
          ctx.strokeStyle = `rgba(170,240,255,${0.9 * a})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(x, y, ZONE_R + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = `rgba(255,255,255,${a})`;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(x, y, ZONE_R + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (shield / SHIELD_TIME));
          ctx.stroke();
          // sparkles
          ctx.fillStyle = `rgba(255,255,255,${a})`;
          for (let k = 0; k < 4; k++) {
            const ang = time * 1.5 + (k * Math.PI) / 2, rr = ZONE_R * 0.7;
            star(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr, 6 + Math.sin(time * 6 + k) * 2);
          }
          ctx.font = 'bold 15px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#0a5a80';
          ctx.fillText(`🛡 ${Math.ceil(shield)}`, x, y - ZONE_R + 22);
        }
      }
    }

    function star(x: number, y: number, r: number) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.35 : r;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }

    function plaqueLook(id: number) {
      const r = roster?.plaque.find((p) => p.id === id);
      return { name: r?.name ?? '…', color: r?.color ?? COLORS[0], bot: r?.bot ?? true };
    }

    function spotsOf(p: PS): Spot[] {
      const out: Spot[] = [];
      for (let i = 0; i < p[6].length; i += 3) out.push({ k: p[6][i], a: p[6][i + 1], d: p[6][i + 2] });
      return out;
    }

    function drawPlaque(p: PS, time: number, side: Side | null) {
      const pos = shown.get(p[0]) ?? { x: p[1], y: p[2] };
      const look = plaqueLook(p[0]);
      const mine = p[0] === myId;
      const { x, y } = pos;
      const wob = time * 4 + p[0];
      // fuzzy blob
      ctx.save();
      if (p[7]) { ctx.globalAlpha = 0.7; }
      ctx.fillStyle = look.color;
      ctx.strokeStyle = 'rgba(60,70,10,.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const rr = PLAQUE_R + Math.sin(a * 5 + wob) * 3 + Math.sin(a * 3 - wob * 0.7) * 2;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // fuzz dots
      ctx.fillStyle = 'rgba(80,90,10,.35)';
      for (let i = 0; i < 6; i++) {
        const a = i * 1.7 + p[0];
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * PLAQUE_R * 0.6, y + Math.sin(a) * PLAQUE_R * 0.6, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // angry face
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x - 10, y - 6, 7, 0, Math.PI * 2); ctx.arc(x + 10, y - 6, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1a08';
      ctx.beginPath(); ctx.arc(x - 9, y - 4, 3.2, 0, Math.PI * 2); ctx.arc(x + 9, y - 4, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a1a08';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 17, y - 16); ctx.lineTo(x - 4, y - 11); ctx.moveTo(x + 17, y - 16); ctx.lineTo(x + 4, y - 11); ctx.stroke();
      // mouth: chomping when it's chewing
      const chomp = p[8] >= 0 ? Math.abs(Math.sin(time * 12)) * 6 : 1;
      ctx.fillStyle = '#4a1a08';
      ctx.beginPath(); ctx.ellipse(x, y + 12, 9, 2 + chomp, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // weak spots
      for (const s of spotsOf(p)) {
        const q = spotPos(pos, s);
        const pulse = 1 + Math.sin(time * 8 + s.k) * 0.15;
        ctx.fillStyle = 'rgba(255,60,90,.35)';
        ctx.beginPath(); ctx.arc(q.x, q.y, 11 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff3a6a';
        ctx.strokeStyle = '#fff3a0';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(q.x, q.y, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // name and hearts
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,.7)';
      const label = `${look.name}${mine ? ' (you)' : ''}`;
      ctx.strokeText(label, x, y - PLAQUE_R - 16);
      ctx.fillStyle = mine ? '#fff36a' : '#fff';
      ctx.fillText(label, x, y - PLAQUE_R - 16);
      for (let i = 0; i < PLAQUE_HP; i++) {
        ctx.fillStyle = i < p[3] ? '#ff3a6a' : 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.arc(x - (PLAQUE_HP - 1) * 7 + i * 14, y - PLAQUE_R - 6, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      if (mine && side === 'plaque') {
        ctx.strokeStyle = 'rgba(255,243,106,.8)';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.arc(x, y, PLAQUE_R + 9, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    function drawBrush(x: number, y: number, down: boolean, time: number) {
      ctx.save();
      const wig = down ? Math.sin(time * 40) * 4 : 0;
      ctx.translate(x + wig, y);
      ctx.rotate(-0.5);
      // handle
      ctx.fillStyle = '#3aa0e8';
      ctx.strokeStyle = '#1a5a90';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(30, -9, 190, 18, 9);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff55';
      ctx.fillRect(60, -6, 120, 4);
      // head and bristles
      ctx.fillStyle = '#3aa0e8';
      ctx.beginPath(); ctx.roundRect(-44, -10, 80, 20, 8); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : '#9fe0ff';
        ctx.fillRect(-40 + i * 9, -30 + (down ? Math.sin(time * 30 + i) * 2 : 0), 7, 22);
      }
      ctx.restore();
      // where the brush clicks
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 11, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 11, y); ctx.moveTo(x, y - 11); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 11); ctx.stroke();
      if (down) {
        // foam
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        for (let i = 0; i < 5; i++) {
          const a = time * 3 + i * 1.3;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * 26, y + Math.sin(a * 1.3) * 18, 5 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    function drawParts() {
      ctx.textAlign = 'center';
      for (const p of parts) {
        const a = 1 - p.t / 1.2, up = p.t * 40;
        ctx.globalAlpha = Math.max(0, a);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,.6)';
        const say = (txt: string, col: string, size: number) => {
          ctx.font = `900 ${size}px system-ui, sans-serif`;
          ctx.strokeText(txt, p.x, p.y - 20 - up);
          ctx.fillStyle = col;
          ctx.fillText(txt, p.x, p.y - 20 - up);
        };
        if (p.k === 'hit') {
          ctx.fillStyle = '#fff3a0';
          for (let i = 0; i < 8; i++) { const ang = (i / 8) * Math.PI * 2; star(p.x + Math.cos(ang) * p.t * 60, p.y + Math.sin(ang) * p.t * 60, 6); }
          say('Hit!', '#ffef6a', 20);
        } else if (p.k === 'miss') say('miss', '#ffb0b0', 16);
        else if (p.k === 'kill') {
          ctx.fillStyle = '#ffffff';
          for (let i = 0; i < 12; i++) { const ang = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.arc(p.x + Math.cos(ang) * p.t * 90, p.y + Math.sin(ang) * p.t * 90, 9 * a, 0, Math.PI * 2); ctx.fill(); }
          say('SCRUBBED!', '#8ff0ff', 28);
        } else if (p.k === 'shield') say('🛡 Shield!', '#aef0ff', 24);
        else if (p.k === 'cavity') say('CAVITY!', '#ff8a3a', 34);
        else if (p.k === 'spawn') { ctx.strokeStyle = '#c8d84a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, 20 + p.t * 50, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    }

    // ---------- input ----------
    const toWorld = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width;
      return { x: ((e.clientX - r.left) * dpr - ox) / scale, y: ((e.clientY - r.top) * dpr - oy) / scale };
    };
    // aim help points at the weak spots, for the toothbrush
    const offAim = aimAt(() => {
      const out: AimPoint[] = [];
      if (!view || !playing || ended || mySide() !== 'brush') return out;
      const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width;
      for (const p of view.p) {
        if (p[4] >= 0) continue;
        const pos = shown.get(p[0]) ?? { x: p[1], y: p[2] };
        for (const s of spotsOf(p)) { const q = spotPos(pos, s); out.push({ x: r.left + (q.x * scale + ox) / dpr, y: r.top + (q.y * scale + oy) / dpr }); }
      }
      return out;
    });
    function click(x: number, y: number) {
      if (!view || mySide() !== 'brush' || ended) return;
      if (sim) { sim.clickAt(x, y); return; }
      // a friend checks against what they see, so a moving plaque is where it looks
      let near = false;
      for (const p of view.p) {
        if (p[4] >= 0) continue;
        const pos = shown.get(p[0]) ?? { x: p[1], y: p[2] };
        if (Math.hypot(pos.x - x, pos.y - y) < PLAQUE_R + 6) near = true;
        for (const s of spotsOf(p)) {
          const q = spotPos(pos, s);
          if (Math.hypot(q.x - x, q.y - y) < SPOT_HIT + 2) { friend?.send({ t: 'hit', pid: p[0], k: s.k, gen: p[5] } satisfies ToHost); return; }
        }
      }
      if (near) friend?.send({ t: 'miss', x: Math.round(x), y: Math.round(y) } satisfies ToHost);
    }
    canvas.addEventListener('pointerdown', (e) => {
      const w = toWorld(e);
      ptr.x = w.x; ptr.y = w.y; ptr.down = true;
      canvas.setPointerCapture(e.pointerId);
      click(w.x, w.y);
    });
    canvas.addEventListener('pointermove', (e) => { const w = toWorld(e); ptr.x = w.x; ptr.y = w.y; });
    const up = () => { ptr.down = false; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    hud.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.a;
      if (a === 'dash') dashQueued = true;
      else if (a === 'leave') { leave(); showMenu(); }
    });
    const keydown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      keys.add(k);
      if ((k === ' ' || k === 'shift') && playing) { dashQueued = true; e.preventDefault(); }
      if (k.startsWith('arrow') && playing) e.preventDefault();
    };
    const keyup = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    const blur = () => keys.clear();
    window.addEventListener('blur', blur);

    // ---------- start ----------
    const ticket = partyTicket(GAME_ID);
    const urlCode = new URLSearchParams(location.search).get('pi');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('pi');
      history.replaceState(history.state, '', u.toString());
    }
    showMenu();
    if (ticket?.mode === 'host') void host();
    else if (ticket?.mode === 'join') void join(ticket.code);
    else if (urlCode) void join(urlCode);
    // a still picture behind the menu
    view = null;
    draw(0);

    if (import.meta.env.DEV) {
      (window as unknown as { __pi: unknown }).__pi = {
        get sim() { return sim; }, get view() { return view; }, solo: playSolo, click: (x: number, y: number) => click(x, y),
      };
    }

    return () => {
      offAim();
      leave();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
    };
  },
};

export default game;

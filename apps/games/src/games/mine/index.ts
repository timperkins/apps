// Mine, from Tim's handwritten page: "Make a new game called Mine where you start in a lobby and there are 3 tp
// start portals starting a round with whoever's in it. You are in a 300 by 300 zone, 100 high, with ore around it
// that takes 100 hours to mine. Your goal is to mine and fight each other, trying to be last one standing. You mine
// ores to sell for blocks and tools and weapons. Once 2 people left (or every 5 min) the map shrinks 25 blocks. If
// you die you go to a room with a vending machine and a computer. If you click the vending machine with a fake coin
// (you have infinite) it will give you a soda or chips. The soda you can drink by clicking on it (30 sips) and it
// should make a sipping or slurping sound. Eating chips makes crumbs drop on the edge of your screen (15 chips in
// bag) and makes a crunching sound. There should be a TV where you can see the game (still happening). Click on the
// remote to pick it up and use it to move the screen view, and press Shift to steal the remote (does not show how)."
//
// Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby screen otherwise,
// codes and QR links, Party tickets, Shift+click to host. Everyone plays as their own My Character, with the name
// from the box at the top of the game picker.
import './style.css';
import QRCode from 'qrcode';
import * as THREE from 'three';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import {
  ARENA, B, BLOCKS, CHIPS, HIT_REACH, HP_MAX, ITEM, ITEMS, ITEM_INDEX, ORES, REACH, SIPS, best, breakTime, type Item,
} from './data';
import { HELD, Host, MAX_PLAYERS, PS, type ToFriend, type ToHost, type Where } from './sim';
import { BODY_H, BODY_R, EYE, LOBBY, ROOM, World, collides, padOf, raycast, step, type Body, type RayHit } from './world';
import { View, type ShownP, type Stage } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { sound } from './audio';

const GAME_ID = 'mine';
const TITLE = 'Mine';
const NAME_KEY = 'mine-name';
const BOTS_KEY = 'mine-bots';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SHOP_TABS: { id: string; name: string; kinds: Item['kind'][] }[] = [
  { id: 'sell', name: '💰 Sell ore', kinds: [] },
  { id: 'tools', name: '⛏️ Tools', kinds: ['pick'] },
  { id: 'weapons', name: '🗡️ Weapons', kinds: ['sword', 'bow', 'arrows', 'tnt'] },
  { id: 'armor', name: '🛡️ Armor', kinds: ['armor'] },
  { id: 'blocks', name: '🧱 Blocks', kinds: ['block'] },
  { id: 'food', name: '🍎 Food', kinds: ['food'] },
];

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="mn">
      <canvas class="mn-canvas"></canvas>
      <div class="mn-hurt"></div>
      <div class="mn-crumbs"></div>
      <div class="mn-hud" hidden>
        <div class="mn-box mn-hp"><span></span><div class="mn-bar"><i></i></div></div>
        <div class="mn-box mn-top"></div>
        <div class="mn-right"><div class="mn-btns"><button data-a="shop" title="Shop (B)">🛒</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div><div class="mn-box mn-cash"></div><canvas class="mn-map" width="120" height="120"></canvas><div class="mn-feed"></div></div>
        <div class="mn-box mn-team"></div>
        <div class="mn-cross"></div>
        <div class="mn-charge"><i></i></div>
        <div class="mn-toasts"></div>
        <div class="mn-banner" hidden></div>
        <div class="mn-prompt" hidden></div>
        <div class="mn-snack" hidden></div>
        <div class="mn-remote" hidden>
          <b>📺 Remote</b>
          <div class="mn-rgrid">
            <button data-r="prev" title="Q">⏮</button><button data-r="up" title="↑">⬆</button><button data-r="next" title="E">⏭</button>
            <button data-r="left" title="←">⟲</button><button data-r="down" title="↓">⬇</button><button data-r="right" title="→">⟳</button>
            <button data-r="in" title="+">＋</button><button data-r="drop" title="G">Put down</button><button data-r="out" title="-">－</button>
          </div>
        </div>
        <div class="mn-slots"></div>
        <div class="mn-touch"><div class="mn-stick"><i></i></div><button class="mn-tjump">⤒</button><button class="mn-tuse">🧱</button><button class="mn-tsteal" hidden>🫳</button><button class="mn-tatk">⛏️</button></div>
        <div class="mn-hint"></div>
      </div>
      <div class="mn-pop mn-invite" hidden></div>
      <div class="mn-pop mn-menu" hidden></div>
      <div class="mn-pop mn-shop" hidden></div>
      <div class="mn-pop mn-vend" hidden></div>
      <div class="mn-pop mn-pc" hidden></div>
      <div class="mn-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.mn')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.mn-canvas');
    const hud = $('.mn-hud'), screen = $('.mn-screen'), hpEl = $('.mn-hp'), topEl = $('.mn-top'), teamEl = $('.mn-team'), feedEl = $('.mn-feed');
    const toastsEl = $('.mn-toasts'), bannerEl = $('.mn-banner'), slotsEl = $('.mn-slots'), hintEl = $('.mn-hint'), hurtEl = $('.mn-hurt');
    const promptEl = $('.mn-prompt'), inviteEl = $('.mn-invite'), menuEl = $('.mn-menu'), shopEl = $('.mn-shop'), vendEl = $('.mn-vend'), pcEl = $('.mn-pc');
    const cashEl = $('.mn-cash'), mapEl = $<HTMLCanvasElement>('.mn-map'), crumbsEl = $('.mn-crumbs'), snackEl = $('.mn-snack'), remoteEl = $('.mn-remote');
    const chargeEl = $('.mn-charge'), stealBtn = $('.mn-tsteal'), useBtn = $('.mn-tuse'), atkBtn = $('.mn-tatk');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas, touchMode);
    const lobbyStage = view.makeStage(new World('lobby'));
    const roomStage = view.makeStage(new World('room'));
    view.setStage(lobbyStage);
    let arenaStage: Stage | null = null;
    let arenaKey = '';
    let alive = true;

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    let hostTimer = 0, snapTimer = 0;
    const keyToId = new Map<number, number>();
    const idToSend = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '';
    let myId = -1;

    // ---------- what this screen knows ----------
    const roster = new Map<number, { name: string; look: Character; bot: boolean }>();
    let where: Where = 'lobby', matchM = -1, seed = 0, q = 0;
    let ps: number[] = [], ap: number[] = [], pr: number[] = [];
    let pads: [number, number, number][] = [];
    let round = { border: ARENA / 2, shrinkAt: 0, alive: 0, total: 0, over: false, winner: '', startedAt: 0 };
    let items: Record<string, number> = {}, ores: Record<string, number> = {}, coins = 0;
    let myHp = HP_MAX;
    let tv = { holder: -1, f: -1, yaw: 0.6, pitch: 0.45, dist: 9 };
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));

    let body: Body = { x: LOBBY.spawn[0], y: LOBBY.spawn[1], z: LOBBY.spawn[2], vy: 0, ground: true, fallFrom: LOBBY.spawn[1] };
    let nearest = ''; // where the closest other miner is
    const ARROWS = ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'];
    let yaw = Math.PI, pitch = 0, kbx = 0, kbz = 0, third = false;
    let selId = 'pick0';
    let snack: { kind: 'soda' | 'chips'; left: number } | null = null;
    let kills = 0, snacks = 0;

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Miner ${Math.floor(Math.random() * 900 + 100)}`;
    let botFill = Math.max(0, Math.min(11, Number(localStorage.getItem(BOTS_KEY) ?? 4)));

    const stageFor = (w: Where) => (w === 'lobby' ? lobbyStage : w === 'room' ? roomStage : arenaStage);
    const arenaWorld = () => arenaStage?.world ?? null;
    const myWorld = () => stageFor(where)?.world ?? lobbyStage.world;

    function ensureArena(m: number, s: number) {
      const k = `${m}:${s}`;
      if (k === arenaKey && arenaStage) return;
      arenaStage?.dispose();
      arenaKey = k;
      arenaStage = view.makeStage(new World('arena', s));
      view.tvStage = arenaStage;
    }
    function dropArena() {
      arenaStage?.dispose();
      arenaStage = null; arenaKey = ''; view.tvStage = null;
    }

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'roster':
          roster.clear();
          for (const [id, name, look, bot] of m.ps) roster.set(id, { name, look, bot: !!bot });
          drawTeam();
          break;
        case 'go': {
          const was = where;
          where = m.w; matchM = m.m; seed = m.seed; q = m.q;
          body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: false, fallFrom: m.y };
          kbx = kbz = 0;
          ps = []; ap = []; pr = [];
          closePops();
          if (where === 'lobby') {
            dropArena();
            view.setStage(lobbyStage);
            yaw = Math.PI; pitch = 0;
            snack = null; clearCrumbs(); drawSnack();
            if (was !== 'lobby') banner('🏠 Lobby', 'Step into a portal to start a round');
          } else {
            ensureArena(m.m, m.seed);
            if (where === 'arena') {
              if (was !== 'arena') for (const b of ['cash', 'pick', 'armor']) if (takeBoost(b)) send({ t: 'boost', b });
              view.setStage(arenaStage!);
              yaw = Math.atan2(ARENA / 2 - m.x, ARENA / 2 - m.z); pitch = -0.1;
              selId = 'pick0';
              kills = 0;
              banner('⛏️ MINE!', 'Dig for ore, sell it (B), buy gear, and be the last one standing');
              sound('go');
              recordStat(GAME_ID, 'Rounds played');
            } else {
              view.setStage(roomStage);
              yaw = Math.PI; pitch = -0.05;
              sound('portal');
              hintEl.textContent = touchMode ? 'Tap the vending machine, the remote or the computer' : 'Click the vending machine, the remote or the computer · Shift steals the remote';
              setTimeout(() => { hintEl.textContent = ''; }, 12000);
            }
          }
          drawSlots(); drawTop(); drawTeam();
          break;
        }
        case 'edits': {
          if (m.m !== matchM || !arenaStage) break;
          const w = arenaStage.world;
          for (let i = 0; i < m.e.length; i += 2) {
            const idx = m.e[i], b = m.e[i + 1];
            const x = idx % w.sx, z = Math.floor(idx / w.sx) % w.sz, y = Math.floor(idx / (w.sx * w.sz));
            if (w.get(x, y, z) === b) continue;
            w.set(x, y, z, b);
            arenaStage.voxels.markBlock(x, y, z);
          }
          break;
        }
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          ps = m.ps; ap = m.ap ?? []; pr = m.pr ?? [];
          if (where === 'arena') for (let i = 0; i < ps.length; i += PS) {
            if (ps[i] !== myId) continue;
            const hp = ps[i + 6];
            if (hp < myHp) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 80); }
            myHp = hp;
          }
          break;
        }
        case 'pads': pads = m.pads; break;
        case 'round': {
          const wasHalf = round.border;
          round = { border: m.border, shrinkAt: m.shrinkAt, alive: m.alive, total: m.total, over: m.over, winner: m.winner, startedAt: m.startedAt };
          if (m.border < wasHalf - 0.1 && where !== 'lobby') sound('shrink');
          drawTop();
          break;
        }
        case 'inv': {
          const before = coins;
          items = m.items; ores = m.ores; coins = m.coins;
          if (coins > before) sound('coin');
          drawSlots();
          if (!shopEl.hidden) showShop(shopTab);
          break;
        }
        case 'kb': body.vy = Math.max(body.vy, m.vy); body.ground = false; kbx += m.vx; kbz += m.vz; break;
        case 'fx': fx(m); break;
        case 'msg': toast(m.text); break;
        case 'kill':
          kills = m.n;
          recordStat(GAME_ID, 'Knockouts');
          recordBest(GAME_ID, 'Most knockouts in a round', kills);
          break;
        case 'feed': feed(m.text); break;
        case 'out': {
          roundOver(false);
          banner('Knocked out!', `${m.by ? `by ${m.by} · ` : ''}you placed #${m.place}`);
          sound('ko');
          break;
        }
        case 'over': {
          const me = m.id === myId;
          if (me) roundOver(true);
          banner(me ? '🏆 YOU WIN!' : m.winner ? `🏆 ${m.winner} wins!` : 'Nobody wins!', 'Back to the lobby in a few seconds…');
          sound(me ? 'win' : 'lose');
          if (me) recordStat(GAME_ID, 'Wins');
          partyRoundOver(GAME_ID);
          break;
        }
        case 'tv': {
          const was = tv.holder;
          if (m.holder === myId && was === myId) tv.holder = m.holder; // keep my own camera while I hold it
          else tv = { holder: m.holder, f: m.f, yaw: m.yaw, pitch: m.pitch, dist: m.dist };
          if (was === myId && m.holder !== myId) { /* someone took it */ }
          if (m.holder === myId && was !== myId) { sound('click'); toast('📺 You have the remote!'); }
          drawRemote();
          break;
        }
      }
    }

    function fx(m: Extract<ToFriend, { t: 'fx' }>) {
      const st = m.k === 'sip' || m.k === 'crunch' || m.k === 'slurp' || m.k === 'vend' ? roomStage : where === 'room' ? arenaStage : stageFor(where);
      const near = Math.hypot(m.x - body.x, m.z - body.z) < 24;
      const tvFx = where === 'room';
      const vol = tvFx ? 0.15 : 1;
      switch (m.k) {
        case 'break': {
          const bd = BLOCKS[m.b ?? 0];
          if (m.c !== myId) {
            st?.bits(m.x + 0.5, m.y + 0.5, m.z + 0.5, bd?.color ?? '#888');
            if (near || tvFx) sound(m.b && m.b >= B.coal && m.b <= B.diamond ? 'ore' : 'break', vol * 0.6);
          }
          break;
        }
        case 'put': if (m.c !== myId && near) sound('place', vol * 0.7); if (m.b === B.tnt) sound('fuse', vol); break;
        case 'hit':
          st?.bits(m.x, m.y, m.z, '#ffffff', 5, 0.3);
          st?.text(m.x, m.y + 0.8, m.z, `${m.b}`, m.c === myId ? '#ff6a5a' : '#ffdd55');
          if (m.c === myId) sound('hurt'); else if (near || tvFx) sound('hit', vol);
          break;
        case 'boom': st?.boom(m.x, m.y, m.z); if (Math.hypot(m.x - body.x, m.z - body.z) < 60 || tvFx) sound('boom', vol); break;
        case 'shoot': if (m.c !== myId && (near || tvFx)) sound('bow', vol); break;
        case 'ko': st?.puff(m.x, m.y + 1, m.z, '#ffd45a', 16); break;
        case 'sip': sound('sip', 0.35); break;
        case 'slurp': sound('slurp', 0.35); break;
        case 'crunch': sound('crunch', 0.35); break;
        case 'vend': sound('vend', 0.5); break;
      }
    }

    // ---------- host side ----------
    function flush() {
      if (!host) return;
      const out = host.out;
      host.out = [];
      for (const { to, m } of out) {
        if (to === -1 || to === myId) apply(m);
        if (to === -1) { for (const [id, s] of idToSend) if (id >= 0) s(m); }
        else if (to !== myId) idToSend.get(to)?.(m);
      }
    }

    async function startHosting() {
      leaveSession();
      host = new Host();
      host.botFill = botFill;
      myId = host.join(savedName, getCharacter());
      flush();
      let last = now();
      hostTimer = window.setInterval(() => {
        const t = now();
        host!.tick(Math.min(0.1, t - last));
        last = t;
        flush();
      }, 33);
      snapTimer = window.setInterval(() => {
        if (!host) return;
        for (const { to, m } of host.snapshots()) {
          if (to === myId) apply(m);
          else idToSend.get(to)?.(m, true);
        }
      }, 66);
      showGame();
      try {
        const link = await hostRoom();
        if (host === null || !alive) { link.close(); return; }
        hostLink = link;
        code = link.code;
        link.onJoin((k, sendFn) => { keyToId.set(k, -1); idToSend.set(-1000 - k, sendFn); });
        link.onMessage((k, m) => {
          if (!host) return;
          let id = keyToId.get(k) ?? -1;
          if (id < 0 && m.t === 'hi') {
            if (host.humans() >= MAX_PLAYERS) { idToSend.get(-1000 - k)?.({ t: 'full' }); return; }
            const s = idToSend.get(-1000 - k)!;
            idToSend.delete(-1000 - k);
            id = host.join(m.name, m.look);
            keyToId.set(k, id);
            idToSend.set(id, s);
            flush();
            return;
          }
          if (id >= 0) host.handle(id, m);
        });
        link.onLeave((k) => {
          const id = keyToId.get(k);
          keyToId.delete(k);
          idToSend.delete(-1000 - k);
          if (id !== undefined && id >= 0) { idToSend.delete(id); host?.leave(id); flush(); }
        });
        stopListing = listMe(code, savedName, () => host?.humans() ?? 1);
        partyHosted(GAME_ID, code);
        drawTeam();
      } catch (err) {
        console.warn('Mine: could not open the game to friends', err);
        toast('Playing with bots (friends can’t join right now)');
      }
    }

    // ---------- friend side ----------
    async function startJoining(raw: string) {
      const c = cleanCode(raw);
      const link = await joinGame(c);
      if (!alive) { link.close(); return; }
      leaveSession();
      friend = link;
      code = c;
      link.onMessage((m) => apply(m));
      link.onClose(() => {
        if (friend !== link) return;
        friend = null;
        toast(autoJoinOn() ? 'The host left. Finding another game…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, look: getCharacter() });
      showGame();
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { link.close(); friend = null; if (autoJoinOn()) void autoStart(true); else showLobby('That game is full.'); } }, 1500);
    }

    function leaveSession() {
      clearInterval(hostTimer); clearInterval(snapTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear();
      ps = []; ap = []; pr = []; code = ''; myId = -1; clockOffset = null;
      where = 'lobby'; matchM = -1; items = {}; ores = {}; coins = 0; snack = null;
      dropArena();
      view.setStage(lobbyStage);
      clearCrumbs();
    }

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    const title = `<h1>⛏️ MINE<small>MINE · SELL · FIGHT · LAST ONE STANDING</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="mn-card mn-lobby">${title}
        <label class="mn-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="mn-go" data-l="host">Host a game<small>Friends can join you, bots fill the rounds</small></button>
        <button class="mn-ghost" data-l="auto">Join any game</button>
        <div class="mn-join"><input class="mn-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="mn-online"><b>Online games</b><div class="mn-online-list">Looking…</div></div>
        <p class="mn-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="mn-tip">Tip: hold Shift when you click the game to host right away.</p>
        <button class="mn-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.mn-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.mn-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.mn-name input')!;
      nameIn.onchange = () => { savedName = nameIn.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
      let busy = false;
      const join = (c: string) => {
        if (busy || !c) return;
        busy = true; say('Joining…');
        startJoining(c).catch((err) => { busy = false; say(err instanceof Error ? err.message : 'Couldn’t join that game'); });
      };
      card.onclick = (e) => {
        const t = e.target as HTMLElement;
        const c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (c) { join(c); return; }
        const a = t.closest<HTMLElement>('[data-l]')?.dataset.l;
        if (a === 'exit') onExit();
        else if (busy) return;
        else if (a === 'host') { busy = true; void startHosting(); }
        else if (a === 'auto') { busy = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.mn-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.mn-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.mn-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="mn-card">${title}<p class="mn-spin">Looking for a game to join…</p>
        <button class="mn-ghost" data-a="host-now">Host my own game</button><button class="mn-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.mn-spin')!.textContent = `Joining ${g.name}’s game…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Mine: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawSlots(); drawTop(); drawTeam();
      hintEl.textContent = touchMode
        ? 'Left: move · drag right: look · ⛏️ dig / hit · 🧱 build · walk into a portal to play'
        : 'Click to look around · WASD move · Space jump · walk into a portal to play';
      setTimeout(() => { hintEl.textContent = ''; }, 15000);
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'mn-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 3800);
      setTimeout(() => t.remove(), 4300);
    }
    function feed(text: string) {
      const t = document.createElement('div');
      t.textContent = text;
      feedEl.prepend(t);
      while (feedEl.children.length > 5) feedEl.lastElementChild!.remove();
      setTimeout(() => t.remove(), 8000);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 3800);
    }

    let lastCount = 0;
    function drawTop() {
      const t = hostTime();
      let html: string;
      if (where === 'lobby') {
        const mine = pads.findIndex(([on, at], i) => on && at && padUnder() === i);
        if (mine >= 0) {
          const left = Math.max(0, Math.ceil(pads[mine][1] - t));
          html = `🌀 Portal ${mine + 1}<small>Starting in ${left}… (${pads[mine][0]} in)</small>`;
          if (left !== lastCount && left > 0 && left <= 3) sound('tick');
          lastCount = left;
        } else html = '🏠 Lobby<small>Step into a portal to start a round. You can fight here for practice!</small>';
      } else if (round.over) html = `${round.winner ? `🏆 ${esc(round.winner)}` : 'Round over'}<small>Back to the lobby soon</small>`;
      else {
        const size = Math.round(round.border * 2);
        const shrink = Math.max(0, round.shrinkAt - t);
        html = `👥 ${round.alive} left<small>🟥 ${size} × ${size} · shrinks in ${clock(shrink)}</small>${nearest ? `<small>🧭 ${nearest}</small>` : ''}`;
      }
      if (topEl.innerHTML !== html) topEl.innerHTML = html;
    }

    function drawTeam() {
      const html = [...roster].filter(([, r]) => !r.bot || where !== 'lobby').map(([id, r]) => `<div>${id === 0 ? '👑' : '👤'} ${esc(r.name)}${id === myId ? ' (you)' : ''}</div>`).join('')
        + (code ? `<div class="mn-code-tag">${host ? 'Hosting' : 'Code'} ${esc(code)}</div>` : host ? '<div class="mn-code-tag">Offline</div>' : '');
      if (teamEl.innerHTML !== html) teamEl.innerHTML = html;
    }

    // ---------- the hotbar ----------
    function hotbar(): string[] {
      const out: string[] = [];
      for (const k of ['pick', 'sword'] as const) { const b = best(items, k); if (b) out.push(b.id); }
      if (items.bow) out.push('bow');
      for (const it of ITEMS) if ((it.kind === 'block' || it.kind === 'tnt') && (items[it.id] ?? 0) > 0) out.push(it.id);
      for (const it of ITEMS) if (it.kind === 'food' && (items[it.id] ?? 0) > 0) out.push(it.id);
      return out.slice(0, 9);
    }
    const selItem = (): Item | null => (where === 'arena' && (items[selId] ?? 0) > 0 ? ITEM[selId] : null);
    function heldCode(): number {
      if (where === 'arena') { const it = selItem(); return it ? ITEM_INDEX[it.id] : -1; }
      if (where === 'room') return tv.holder === myId ? HELD.remote : snack ? (snack.kind === 'soda' ? HELD.soda : HELD.chips) : -1;
      return -1;
    }

    function drawSlots() {
      if (where !== 'arena') { slotsEl.innerHTML = ''; cashEl.hidden = true; return; }
      cashEl.hidden = false;
      const bar = hotbar();
      if (!bar.includes(selId)) selId = bar[0] ?? 'pick0';
      const html = bar.map((id, i) => {
        const it = ITEM[id];
        const n = items[id] ?? 0;
        const stack = it.kind === 'block' || it.kind === 'tnt' || it.kind === 'food';
        return `<button class="mn-slot${id === selId ? ' on' : ''}" data-slot="${esc(id)}"><b>${i + 1}</b><span class="mn-ic">${it.icon}</span><small>${esc(it.name)}</small>${stack ? `<em>${n}</em>` : ''}</button>`;
      }).join('');
      if (slotsEl.innerHTML !== html) slotsEl.innerHTML = html;
      const oreN = ORES.reduce((s, o) => s + (ores[o.id] ?? 0), 0);
      const arrows = items.bow ? ` · ➶ ${items.arrows ?? 0}` : '';
      const armor = best(items, 'armor');
      const c = `🪙 ${coins}<small>⛏️ ${oreN} ore to sell${arrows}${armor ? ` · ${armor.icon}` : ''}</small>`;
      if (cashEl.innerHTML !== c) cashEl.innerHTML = c;
      const it = selItem();
      atkBtn.textContent = it?.kind === 'sword' ? '🗡️' : it?.kind === 'bow' ? '🏹' : it?.kind === 'food' ? '😋' : '⛏️';
    }
    function setSlot(i: number) { const bar = hotbar(); if (bar[i]) { selId = bar[i]; drawSlots(); } }

    // ---------- the shop ----------
    let shopTab = 'sell';
    function showShop(tab = shopTab) {
      if (where !== 'arena') { toast('The shop is open during a round.'); return; }
      shopTab = tab;
      shopEl.hidden = false;
      document.exitPointerLock?.();
      const tabs = SHOP_TABS.map((t) => `<button data-tab="${t.id}" class="${t.id === tab ? 'on' : ''}">${t.name}</button>`).join('');
      let body2 = '';
      if (tab === 'sell') {
        const total = ORES.reduce((s, o) => s + (ores[o.id] ?? 0) * o.price, 0);
        body2 = `<div class="mn-items">${ORES.map((o) => {
          const n = ores[o.id] ?? 0;
          return `<button data-sell="${o.id}" ${n ? '' : 'disabled'}><span class="mn-ic">${o.icon}</span><b>${o.name}</b><small>🪙 ${o.price} each</small><i>× ${n}</i></button>`;
        }).join('')}</div><button class="mn-go" data-sell="" ${total ? '' : 'disabled'}>Sell everything for 🪙 ${total}</button>`;
      } else {
        const kinds = SHOP_TABS.find((t) => t.id === tab)!.kinds;
        body2 = `<div class="mn-items">${ITEMS.filter((it) => kinds.includes(it.kind) && it.price).map((it) => {
          const once = it.kind === 'pick' || it.kind === 'sword' || it.kind === 'armor' || it.kind === 'bow';
          const have = (items[it.id] ?? 0) > 0;
          const stat = it.speed ? `${it.speed}× faster` : it.kind === 'sword' ? `${it.dmg} damage` : it.guard ? `blocks ${Math.round(it.guard * 100)}%` : it.heal ? `+${it.heal} ❤️` : it.count ? `× ${it.count}` : '';
          const dis = (once && have) || coins < (it.price ?? 0);
          return `<button data-buy="${it.id}" ${dis ? 'disabled' : ''} class="${once && have ? 'have' : ''}"><span class="mn-ic">${it.icon}</span><b>${esc(it.name)}</b><small>${esc(stat)}${it.about ? ` · ${esc(it.about)}` : ''}</small><i>${once && have ? '✓ Yours' : `🪙 ${it.price}`}</i></button>`;
        }).join('')}</div>`;
      }
      shopEl.innerHTML = `<div class="mn-card mn-shopcard"><h2>🛒 Shop <span class="mn-cashbig">🪙 ${coins}</span></h2><div class="mn-tabs">${tabs}</div>${body2}<button class="mn-ghost" data-a="close-shop">Done (B)</button></div>`;
    }

    // ---------- the knocked-out room: vending machine, snacks, computer, remote ----------
    function showVend() {
      vendEl.hidden = false;
      document.exitPointerLock?.();
      vendEl.innerHTML = `<div class="mn-card mn-vendcard"><h2>🥤 SNACKS</h2>
        <p class="mn-small">Put in a fake coin 🪙 (you have ∞) and pick one:</p>
        <div class="mn-items"><button data-vend="soda"><span class="mn-ic">🥤</span><b>Soda</b><small>${SIPS} sips. Click to sip.</small></button>
        <button data-vend="chips"><span class="mn-ic">🍟</span><b>Chips</b><small>${CHIPS} chips in the bag. Click to eat.</small></button></div>
        <button class="mn-ghost" data-a="close-vend">Never mind</button></div>`;
    }
    function vend(kind: 'soda' | 'chips') {
      vendEl.hidden = true;
      sound('vend');
      send({ t: 'nom', k: 'vend' });
      setTimeout(() => {
        if (where !== 'room') return;
        snack = { kind, left: kind === 'soda' ? SIPS : CHIPS };
        sound(kind === 'soda' ? 'open-can' : 'open-bag');
        if (tv.holder === myId) send({ t: 'remote', a: 'drop' });
        drawSnack();
      }, 900);
    }
    function nom() {
      if (!snack) return;
      snack.left--;
      view.swingT = 0;
      if (snack.kind === 'soda') {
        const k = snack.left < 3 ? 'slurp' : 'sip';
        sound(k);
        send({ t: 'nom', k });
        if (!snack.left) { toast('🥤 All gone! Get another from the vending machine.'); snack = null; snacks++; recordStat(GAME_ID, 'Snacks'); }
      } else {
        sound('crunch');
        send({ t: 'nom', k: 'crunch' });
        dropCrumbs();
        if (!snack.left) { toast('🍟 The bag is empty! (The crumbs are all over your screen.)'); snack = null; snacks++; recordStat(GAME_ID, 'Snacks'); }
      }
      drawSnack();
    }
    function drawSnack() {
      snackEl.hidden = !snack || where !== 'room';
      if (!snack) { if (touchMode) useBtn.textContent = '🧱'; return; }
      const max = snack.kind === 'soda' ? SIPS : CHIPS;
      snackEl.innerHTML = snack.kind === 'soda'
        ? `🥤 <b>${snack.left}</b> / ${max} sips<div class="mn-bar"><i style="width:${(snack.left / max) * 100}%"></i></div><small>${touchMode ? 'Tap 🥤' : 'Click'} to sip</small>`
        : `🍟 <b>${snack.left}</b> / ${max} chips<div class="mn-bar"><i style="width:${(snack.left / max) * 100}%"></i></div><small>${touchMode ? 'Tap 🍟' : 'Click'} to eat one</small>`;
      if (touchMode) useBtn.textContent = snack.kind === 'soda' ? '🥤' : '🍟';
    }
    // Tim: crumbs drop on the edge of your screen
    function dropCrumbs() {
      const n = 4 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {
        const c = document.createElement('i');
        const side = Math.floor(Math.random() * 4);
        const along = Math.random() * 100, inset = Math.random() * 7;
        const s = 4 + Math.random() * 10;
        c.style.width = `${s}px`; c.style.height = `${s * (0.6 + Math.random() * 0.5)}px`;
        c.style.transform = `rotate(${Math.random() * 360}deg)`;
        c.style.background = ['#e8b84a', '#d8a030', '#f0c860', '#c88a28'][Math.floor(Math.random() * 4)];
        if (side === 0) { c.style.top = `${inset}%`; c.style.left = `${along}%`; }
        else if (side === 1) { c.style.bottom = `${inset}%`; c.style.left = `${along}%`; }
        else if (side === 2) { c.style.left = `${inset}%`; c.style.top = `${along}%`; }
        else { c.style.right = `${inset}%`; c.style.top = `${along}%`; }
        crumbsEl.appendChild(c);
      }
      while (crumbsEl.children.length > 160) crumbsEl.firstElementChild!.remove();
    }
    function clearCrumbs() { crumbsEl.innerHTML = ''; }

    function showComputer() {
      pcEl.hidden = false;
      document.exitPointerLock?.();
      const fighters = apPeople().map((p) => `<li>${'👤'} ${esc(p.name)} <span>❤️ ${Math.max(0, Math.round(p.hp))}</span></li>`).join('');
      pcEl.innerHTML = `<div class="mn-card mn-pccard"><h2>💻 MineOS</h2>
        <p>${round.over ? `Round over${round.winner ? `: 🏆 ${esc(round.winner)}` : ''}` : `<b>${round.alive}</b> of ${round.total} still mining. The map is ${Math.round(round.border * 2)} × ${Math.round(round.border * 2)}.`}</p>
        <ul class="mn-pclist">${fighters || '<li>Nobody left.</li>'}</ul>
        <button class="mn-go" data-a="to-lobby">🏠 Back to the lobby<small>Play another round from a portal</small></button>
        <button class="mn-ghost" data-a="close-pc">Keep watching</button></div>`;
    }

    function drawRemote() {
      const mine = tv.holder === myId && where === 'room';
      remoteEl.hidden = !mine;
      stealBtn.hidden = !(where === 'room' && tv.holder >= 0 && tv.holder !== myId);
    }

    function apPeople(): ShownP[] {
      const out: ShownP[] = [];
      const src = where === 'room' ? ap : ps;
      for (let i = 0; i < src.length; i += PS) {
        const id = src[i], r = roster.get(id);
        out.push({ id, me: id === myId, name: r?.name ?? '?', look: r?.look ?? getCharacter(), x: src[i + 1] / 100, y: src[i + 2] / 100, z: src[i + 3] / 100, yaw: src[i + 4] / 100, pitch: src[i + 5] / 100, hp: src[i + 6], held: src[i + 7], swing: src[i + 8] });
      }
      return out;
    }

    function remote(a: string) {
      if (tv.holder !== myId) return;
      const list = apPeople();
      const at = list.findIndex((p) => p.id === tv.f);
      if (a === 'prev' || a === 'next') { if (list.length) tv.f = list[(at + (a === 'next' ? 1 : list.length - 1) + list.length) % list.length].id; sound('click'); }
      else if (a === 'left') tv.yaw += 0.35;
      else if (a === 'right') tv.yaw -= 0.35;
      else if (a === 'up') tv.pitch = Math.min(1.4, tv.pitch + 0.15);
      else if (a === 'down') tv.pitch = Math.max(0.05, tv.pitch - 0.15);
      else if (a === 'in') tv.dist = Math.max(3, tv.dist - 1.5);
      else if (a === 'out') tv.dist = Math.min(40, tv.dist + 1.5);
      else if (a === 'drop') { send({ t: 'remote', a: 'drop' }); return; }
      tvDirty = true;
    }
    let tvDirty = false, lastTvSend = 0;

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?mine=${code}#mine`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="mn-card"><h2>Join my Mine game!</h2><img class="mn-qr" alt="QR code"><p>Scan it, or open Mine and type the code: <b class="mn-code">${esc(code)}</b></p><button class="mn-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.mn-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.mn-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="mn-card mn-menucard"><h2>⛏️ Mine</h2>
        <label class="mn-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="mn-go" data-a="close-menu">Keep playing</button>
        ${host ? `<div class="mn-set"><b>🤖 Bots</b><span>Fill rounds up to <button data-a="bots-" class="mn-mini">−</button> <b>${botFill}</b> <button data-a="bots+" class="mn-mini">+</button> miners</span><small>If fewer people step into a portal, bots join the round.</small></div>` : ''}
        <button class="mn-ghost" data-a="third">${third ? '👁️ First person view' : '🎥 Third person view'} (V)</button>
        ${where !== 'lobby' ? `<button class="mn-ghost" data-a="to-lobby">🏠 Back to the lobby${where === 'arena' ? ' (you’ll be out)' : ''}</button>` : ''}
        <button class="mn-ghost" data-a="invite">📱 Invite friends</button>
        ${friend ? '<button class="mn-ghost" data-a="host-own">Host my own game</button>' : '<button class="mn-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="mn-ghost" data-a="lobby">Back to the start screen</button>'}
        <div class="mn-join"><input class="mn-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <button class="mn-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.mn-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    function closePops() { shopEl.hidden = true; vendEl.hidden = true; pcEl.hidden = true; }

    // ---------- clicks on buttons ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-slot],[data-tab],[data-buy],[data-sell],[data-vend],[data-r]');
      if (!b) return;
      if (b.dataset.slot) { selId = b.dataset.slot; drawSlots(); return; }
      if (b.dataset.tab) { showShop(b.dataset.tab); return; }
      if (b.dataset.buy) { send({ t: 'buy', item: b.dataset.buy }); sound('buy'); return; }
      if (b.dataset.sell !== undefined) { send({ t: 'sell', ore: b.dataset.sell }); return; }
      if (b.dataset.vend) { vend(b.dataset.vend as 'soda' | 'chips'); return; }
      if (b.dataset.r) { remote(b.dataset.r); return; }
      const a = b.dataset.a;
      if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'shop') { if (shopEl.hidden) showShop(); else shopEl.hidden = true; }
      else if (a === 'close-shop') shopEl.hidden = true;
      else if (a === 'close-vend') vendEl.hidden = true;
      else if (a === 'close-pc') pcEl.hidden = true;
      else if (a === 'to-lobby') { pcEl.hidden = true; menuEl.hidden = true; send({ t: 'lobby' }); }
      else if (a === 'third') { third = !third; showMenu(); }
      else if (a === 'bots-' || a === 'bots+') {
        botFill = Math.max(0, Math.min(11, botFill + (a === 'bots+' ? 1 : -1)));
        localStorage.setItem(BOTS_KEY, String(botFill));
        if (host) host.botFill = botFill;
        showMenu();
      }
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.mn-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });

    // ---------- pointing at things ----------
    const eyePos = () => ({ x: body.x, y: body.y + EYE, z: body.z });
    const lookDir = () => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) });
    function targetBlock(): RayHit | null {
      if (where !== 'arena') return null;
      const e = eyePos(), d = lookDir();
      return raycast(myWorld(), e.x, e.y, e.z, d.x, d.y, d.z, REACH);
    }
    function targetPerson(maxD: number): ShownP | null {
      const e = eyePos(), d = lookDir();
      let bestT = maxD, out: ShownP | null = null;
      for (const p of apPeople()) {
        if (p.id === myId) continue;
        // ray against their box
        const lo = [p.x - 0.4, p.y, p.z - 0.4], hi = [p.x + 0.4, p.y + BODY_H + 0.05, p.z + 0.4];
        const o = [e.x, e.y, e.z], dv = [d.x, d.y, d.z];
        let t0 = 0, t1 = bestT;
        for (let k = 0; k < 3; k++) {
          if (Math.abs(dv[k]) < 1e-6) { if (o[k] < lo[k] || o[k] > hi[k]) { t0 = Infinity; break; } continue; }
          let a = (lo[k] - o[k]) / dv[k], b = (hi[k] - o[k]) / dv[k];
          if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        }
        if (t0 <= t1 && t0 < bestT) { bestT = t0; out = p; }
      }
      return out;
    }

    // ---------- doing things ----------
    let digT = 0, digKey = '', lastDigSound = 0, hitCd = 0, charge = 0, eatT = 0, tooHardMsg = '';
    function attackOrDig(dt: number) {
      const it = selItem();
      const t = now();
      if (where === 'lobby') {
        // only practice here: no digging, just friendly bonks
        if (t < hitCd) return;
        const q = targetPerson(HIT_REACH);
        hitCd = t + 0.42; view.swingT = 0; sound('swing'); send(q ? { t: 'hit', id: q.id } : { t: 'swing' });
        return;
      }
      if (it?.kind === 'bow') { if ((items.arrows ?? 0) > 0) charge = Math.min(1, charge + dt); else if (charge === 0 && t > hitCd) { toast('No arrows! Buy some in the shop (B).'); hitCd = t + 2; } return; }
      if (it?.kind === 'food') {
        if (myHp >= HP_MAX) { if (t > hitCd) { toast('You’re already full of health.'); hitCd = t + 2; } return; }
        eatT += dt;
        view.swingT = Math.min(view.swingT, 0.5);
        if (eatT > 0.8) { eatT = 0; send({ t: 'eat', item: it.id }); sound('eat'); }
        return;
      }
      const hit = targetBlock();
      const person = targetPerson(Math.min(HIT_REACH, hit ? hit.dist : HIT_REACH));
      if (person) {
        digT = 0;
        if (t >= hitCd) { hitCd = t + 0.42; view.swingT = 0; send({ t: 'hit', id: person.id }); sound('swing'); }
        return;
      }
      if (!hit) { digT = 0; return; }
      const key = `${hit.x},${hit.y},${hit.z}`;
      if (key !== digKey) { digKey = key; digT = 0; }
      const tm = breakTime(hit.block, best(items, 'pick'));
      if (!isFinite(tm)) {
        const msg = BLOCKS[hit.block]?.hard < 0 ? `${BLOCKS[hit.block].name} can’t be broken.` : `${BLOCKS[hit.block]?.name} needs a better pickaxe! (🛒 B)`;
        if (msg !== tooHardMsg) { tooHardMsg = msg; toast(msg); setTimeout(() => { tooHardMsg = ''; }, 3000); }
        return;
      }
      digT += dt;
      if (view.swingT >= 1) { view.swingT = 0; send({ t: 'swing' }); }
      if (t - lastDigSound > 0.22) { lastDigSound = t; sound(hit.block === B.dirt || hit.block === B.grass || hit.block === B.sand || hit.block === B.leaves ? 'dig-soft' : 'dig'); }
      if (digT >= tm) {
        digT = 0; digKey = '';
        const w = myWorld();
        w.set(hit.x, hit.y, hit.z, B.air);
        arenaStage?.voxels.markBlock(hit.x, hit.y, hit.z);
        arenaStage?.bits(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, BLOCKS[hit.block]?.color ?? '#888');
        sound(hit.block >= B.coal && hit.block <= B.diamond ? 'ore' : 'break');
        send({ t: 'dig', x: hit.x, y: hit.y, z: hit.z });
      }
    }
    function releaseAttack() {
      if (charge > 0.08 && selItem()?.kind === 'bow') {
        const e = eyePos(), d = lookDir();
        send({ t: 'shoot', x: e.x + d.x * 0.6, y: e.y + d.y * 0.6, z: e.z + d.z * 0.6, dx: d.x, dy: d.y + 0.03, dz: d.z, pow: charge });
        sound('bow');
        view.swingT = 0;
      }
      charge = 0; digT = 0; eatT = 0;
    }

    /** Right-click / 🧱: put a block where you're pointing. */
    function place() {
      if (where !== 'arena' || round.over) return;
      const it = selItem();
      let id = it && it.block !== undefined ? it.id : '';
      if (!id) id = hotbar().find((h) => ITEM[h].kind === 'block') ?? '';
      if (!id) { toast('You have no blocks. Dig some, or buy them in the shop (B).'); return; }
      const hit = targetBlock();
      if (!hit) return;
      const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
      const w = myWorld();
      if (!w.inside(x, y, z) || w.get(x, y, z) !== B.air) return;
      // not inside yourself
      if (x + 1 > body.x - BODY_R && x < body.x + BODY_R && z + 1 > body.z - BODY_R && z < body.z + BODY_R && y + 1 > body.y && y < body.y + BODY_H) return;
      w.set(x, y, z, ITEM[id].block!);
      arenaStage?.voxels.markBlock(x, y, z);
      sound('place');
      view.swingT = 0;
      send({ t: 'put', x, y, z, item: id });
      if (id === 'tnt') { sound('fuse'); toast('🧨 Run!'); }
    }

    /** Clicking in the room: the vending machine, the computer or the remote, or your snack. */
    function roomClick(nx = 0, ny = 0) {
      const act = view.pick(nx, ny);
      if (act === 'vend') { showVend(); return true; }
      if (act === 'computer') { showComputer(); sound('beep'); return true; }
      if (act === 'remote') {
        if (tv.holder < 0) { send({ t: 'remote', a: 'take' }); snack = null; drawSnack(); }
        else if (tv.holder !== myId) toast(touchMode ? 'Someone has the remote. Tap 🫳 to steal it!' : 'Someone has the remote. Press Shift to steal it!');
        return true;
      }
      if (act === 'tv') { toast(tv.holder === myId ? 'Use the remote buttons to move the view' : 'Pick up the remote on the table to change the view'); return true; }
      if (snack) { nom(); return true; }
      return false;
    }

    function steal() {
      if (where !== 'room' || tv.holder < 0 || tv.holder === myId) return;
      send({ t: 'remote', a: 'steal' });
      snack = null; drawSnack();
    }

    function padUnder() {
      return padOf(body.x, body.z);
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !inviteEl.hidden || !menuEl.hidden || !shopEl.hidden || !vendEl.hidden || !pcEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); if (k === 'f') { atkHeld = false; releaseAttack(); } return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (popOpen()) { menuEl.hidden = true; closePops(); }
        else showMenu();
        return;
      }
      if (k === 'b') { if (shopEl.hidden) showShop(); else shopEl.hidden = true; return; }
      if (popOpen()) return;
      keys.add(k);
      if (where === 'room' && tv.holder === myId) {
        const map: Record<string, string> = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', q: 'prev', e: 'next', '+': 'in', '=': 'in', '-': 'out', g: 'drop' };
        if (map[k]) { remote(map[k]); e.preventDefault(); return; }
      }
      if (k === 'shift' && where === 'room') steal();
      if (k >= '1' && k <= '9') setSlot(Number(k) - 1);
      else if (k === 'v') third = !third;
      else if (k === 'f') atkHeld = true;
      else if (k === 'e' && where === 'room') roomClick();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen() || hud.hidden) return;
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) {
        if (where === 'room') { roomClick(); return; }
        atkHeld = true;
      }
      if (e.button === 2) place();
    });
    const onUp = (e: MouseEvent) => { if (touchMode) return; if (e.button === 0 && atkHeld) { atkHeld = false; releaseAttack(); } };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * 0.0025;
      pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * 0.0025));
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => {
      if (popOpen()) return;
      if (where === 'room' && tv.holder === myId) { remote(e.deltaY > 0 ? 'out' : 'in'); return; }
      const bar = hotbar();
      if (!bar.length) return;
      const i = bar.indexOf(selId);
      selId = bar[(i + (e.deltaY > 0 ? 1 : bar.length - 1)) % bar.length];
      drawSlots();
    }, { passive: true });

    const stickEl = $('.mn-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, stickX = 0, stickY = 0, sx0 = 0, sy0 = 0, lookId = -1, lx0 = 0, ly0 = 0, touchJump = false, tapT = 0, tapMoved = 0;
    canvas.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.4 && stickId < 0) { stickId = t.identifier; sx0 = t.clientX; sy0 = t.clientY; stickEl.style.left = `${sx0 - 50}px`; stickEl.style.top = `${sy0 - 50}px`; stickEl.classList.add('on'); }
        else if (lookId < 0) { lookId = t.identifier; lx0 = t.clientX; ly0 = t.clientY; tapT = now(); tapMoved = 0; }
      }
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) {
          const dx = t.clientX - sx0, dy = t.clientY - sy0, l = Math.hypot(dx, dy), m = Math.min(1, l / 45);
          stickX = l ? (dx / l) * m : 0; stickY = l ? (dy / l) * m : 0;
          knob.style.transform = `translate(${stickX * 35}px, ${stickY * 35}px)`;
        } else if (t.identifier === lookId) {
          yaw -= (t.clientX - lx0) * 0.006;
          pitch = Math.max(-1.55, Math.min(1.55, pitch - (t.clientY - ly0) * 0.006));
          tapMoved += Math.abs(t.clientX - lx0) + Math.abs(t.clientY - ly0);
          lx0 = t.clientX; ly0 = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) { stickId = -1; stickX = stickY = 0; knob.style.transform = ''; stickEl.classList.remove('on'); }
        if (t.identifier === lookId) {
          lookId = -1;
          // a quick tap in the room clicks what you tapped
          if (where === 'room' && now() - tapT < 0.35 && tapMoved < 14) {
            const r = canvas.getBoundingClientRect();
            roomClick(((t.clientX - r.left) / r.width) * 2 - 1, -((t.clientY - r.top) / r.height) * 2 + 1);
          }
        }
      }
    };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);
    const hold = (b: HTMLElement, on: () => void, off: () => void) => {
      b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); off(); });
      b.addEventListener('touchcancel', off);
    };
    hold(atkBtn, () => { if (where === 'room') { if (snack) nom(); return; } atkHeld = true; }, () => { if (atkHeld) { atkHeld = false; releaseAttack(); } });
    hold($('.mn-tjump'), () => { touchJump = true; }, () => { touchJump = false; });
    hold(useBtn, () => { if (where === 'room') { if (snack) nom(); } else place(); }, () => {});
    hold(stealBtn, () => steal(), () => {});

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, lastPc = 0, stepAcc = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const st = stageFor(where);
      if (!hud.hidden && myId >= 0 && st) {
        const w = st.world;
        const blocked = popOpen();
        const remoteMode = where === 'room' && tv.holder === myId;
        let fwd = 0, side = 0, jump = false;
        if (!blocked) {
          if (keys.has('w') || (!remoteMode && keys.has('arrowup'))) fwd += 1;
          if (keys.has('s') || (!remoteMode && keys.has('arrowdown'))) fwd -= 1;
          if (keys.has('d')) side += 1;
          if (keys.has('a')) side -= 1;
          if (!remoteMode && keys.has('arrowleft')) yaw += 2.4 * dt;
          if (!remoteMode && keys.has('arrowright')) yaw -= 2.4 * dt;
          if (stickId >= 0) { fwd = -stickY; side = stickX; }
          jump = keys.has(' ') || touchJump;
        }
        const fx2 = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
        let mx = fx2 * fwd + rx * side, mz = fz * fwd + rz * side;
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        const sprint = keys.has('shift') && fwd > 0 && where === 'arena';
        // the arena's columns near you have to be there before you can walk on them
        const ready = where !== 'arena' || w.isMade(Math.floor(body.x / 16), Math.floor(body.z / 16));
        if (ready) {
          const fell = step(w, body, mx, mz, jump, sprint ? 5.6 : 4.3, dt, touchMode);
          if (fell > 3.6 && where === 'arena') send({ t: 'fall', d: fell });
          if (Math.abs(kbx) + Math.abs(kbz) > 0.05) {
            const nx = body.x + kbx * dt, nz = body.z + kbz * dt;
            if (!collides(w, nx, body.y, nz)) { body.x = nx; body.z = nz; } else kbx = kbz = 0;
            const k = Math.exp(-dt * (body.ground ? 9 : 1.5));
            kbx *= k; kbz *= k;
          }
          if (ml > 0.1 && body.ground) { view.bob += dt * (sprint ? 1.3 : 1); stepAcc += dt * (sprint ? 1.3 : 1); if (stepAcc > 0.42) { stepAcc = 0; } }
          if (body.y < -20 && where !== 'arena') { const s = where === 'lobby' ? LOBBY.spawn : ROOM.spawn; body = { x: s[0], y: s[1], z: s[2], vy: 0, ground: false, fallFrom: s[1] }; }
        } else w.ensure(body.x, body.z);
        // digging, hitting, shooting
        if ((where === 'lobby' || (where === 'arena' && !round.over)) && !blocked && atkHeld) attackOrDig(dt);
        else if (!atkHeld) { digT = 0; }
        const hit = where === 'arena' && !blocked ? targetBlock() : null;
        const tm = hit ? breakTime(hit.block, best(items, 'pick')) : Infinity;
        view.setTarget(hit, hit && atkHeld && isFinite(tm) && digKey === `${hit.x},${hit.y},${hit.z}` ? digT / tm : 0);
        chargeEl.style.display = charge > 0 ? 'block' : 'none';
        (chargeEl.firstElementChild as HTMLElement).style.width = `${charge * 100}%`;
        if (t - lastSend > 0.05) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch, h: heldCode(), q }, true);
        }
        if (remoteMode && tvDirty && t - lastTvSend > 0.12) { tvDirty = false; lastTvSend = t; send({ t: 'tv', f: tv.f, yaw: tv.yaw, pitch: tv.pitch, dist: tv.dist }); }
        // everyone to draw
        const list: ShownP[] = [];
        for (let i = 0; i < ps.length; i += PS) {
          const id = ps[i];
          if (id === myId) continue;
          const r = roster.get(id);
          if (!r) continue;
          list.push({ id, me: false, name: r.name, look: r.look, x: ps[i + 1] / 100, y: ps[i + 2] / 100, z: ps[i + 3] / 100, yaw: ps[i + 4] / 100, pitch: ps[i + 5] / 100, hp: ps[i + 6], held: ps[i + 7], swing: ps[i + 8] });
        }
        list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: body.y, z: body.z, yaw, pitch, hp: myHp, held: heldCode(), swing: 0 });
        st.setPeople(list, dt, !third);
        // a compass to the closest other miner, because the mine is huge
        nearest = '';
        if (where === 'arena') {
          let bd = Infinity;
          for (const q of list) {
            if (q.me || q.hp <= 0) continue;
            const dx = q.x - body.x, dz = q.z - body.z, d = Math.hypot(dx, dz, q.y - body.y);
            if (d >= bd) continue;
            bd = d;
            const turn = Math.atan2(dx * -Math.cos(yaw) + dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)); // 0 = straight ahead, + = right
            const deep = Math.round(q.y - body.y);
            nearest = `${ARROWS[(Math.round(turn / (Math.PI / 4)) + 8) % 8]} ${esc(q.name)} ${Math.round(d)}${deep < -3 ? ' (below)' : deep > 3 ? ' (above)' : ''}`;
          }
        }
        if (where === 'arena' || where === 'room') { arenaStage?.setBorder(round.border); arenaStage?.setArrows(pr); }
        if (where === 'lobby') st.setPads(pads, hostTime());
        // the TV in the room
        let tvOn = false;
        if (where === 'room' && arenaStage) {
          const people = apPeople();
          arenaStage.setPeople(people, dt, false);
          let fp = people.find((p) => p.id === tv.f);
          if (!fp && people.length) { fp = people[0]; if (tv.holder === myId) { tv.f = fp.id; tvDirty = true; } }
          const pos = fp ? arenaStage.personAt(fp.id) : null;
          const label = round.over ? (round.winner ? `ROUND OVER · 🏆 ${round.winner}` : 'ROUND OVER') : fp ? `LIVE · ${fp.name} · ❤️ ${Math.max(0, fp.hp)} · ${round.alive} left` : 'LIVE';
          view.setTv(pos ?? (fp ? new THREE.Vector3(fp.x, fp.y, fp.z) : null), tv.yaw, tv.pitch, tv.dist, label);
          view.setRemoteOnTable(tv.holder < 0);
          tvOn = !!fp;
          if (t - lastPc > 1) {
            lastPc = t;
            view.setComputer([
              round.over ? 'Round over' : `${round.alive} of ${round.total} still in`,
              `Map: ${Math.round(round.border * 2)} x ${Math.round(round.border * 2)}`,
              ...people.map((p) => `${p.name}  HP ${Math.max(0, p.hp)}`),
              'Click me to go back to the lobby',
            ]);
          }
        }
        // the sky fades and your head lamp comes on underground
        let under = 0;
        if (where === 'arena') under = Math.max(0, Math.min(1, (w.topAt(Math.floor(body.x), Math.floor(body.z)) - (body.y + EYE)) / 8));
        view.setHand(heldCode(), roster.get(myId)?.look ?? getCharacter(), where !== 'lobby' || false, snack?.left ?? 1);
        const eye = third ? { x: body.x, y: body.y + 1.5, z: body.z, yaw, pitch } : { x: body.x, y: body.y + EYE, z: body.z, yaw, pitch };
        view.frame(dt, eye, { underground: under, third, tv: tvOn });
        // the HUD
        if (t - lastHud > 0.2) {
          lastHud = t;
          drawTop(); drawTeam(); drawRemote();
          drawMap();
          let prompt = '';
          if (where === 'room' && !touchMode && !popOpen()) {
            const act = view.pick(0, 0);
            prompt = act === 'vend' ? '🥤 Click: get a snack' : act === 'computer' ? '💻 Click: use the computer' : act === 'remote' ? (tv.holder < 0 ? '📺 Click: pick up the remote' : '') : '';
          }
          if (where === 'arena' && hit && !isFinite(tm) && atkHeld) prompt = `${BLOCKS[hit.block]?.name} needs a better pickaxe`;
          promptEl.hidden = !prompt;
          promptEl.textContent = prompt;
          const outside = where === 'arena' && Math.max(Math.abs(body.x - ARENA / 2), Math.abs(body.z - ARENA / 2)) > round.border;
          el.classList.toggle('in-storm', outside);
          if (outside && t - lastStormMsg > 6) { lastStormMsg = t; toast('🟥 You’re outside the border! Get back in!'); }
          hpEl.hidden = where !== 'arena' && !(where === 'lobby' && myHp < HP_MAX);
        }
        hpEl.querySelector<HTMLElement>('i')!.style.width = `${Math.max(0, (myHp / HP_MAX) * 100)}%`;
        hpEl.querySelector('span')!.textContent = `❤️ ${Math.max(0, myHp)} / ${HP_MAX}`;
        hpEl.classList.toggle('low', myHp < 30);
      } else {
        // the start screen: drift around the lobby
        view.setStage(lobbyStage);
        lobbyStage.setPeople([], dt, true);
        view.setHand(-1, getCharacter(), false);
        view.setTarget(null, 0);
        view.frame(dt, { x: LOBBY.sx / 2 + Math.sin(t * 0.15) * 8, y: 5, z: LOBBY.sz - 9, yaw: Math.PI + Math.sin(t * 0.15) * 0.4, pitch: 0.1 }, { underground: 0, third: false, tv: false });
      }
    }
    let lastStormMsg = 0;
    raf = requestAnimationFrame(frame);
    // testing on a computer: window.__mine (only in dev)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__mine = {
      host: () => host,
      me: () => ({ where, myId, items, coins, hp: myHp, x: body.x, y: body.y, z: body.z, yaw, pitch, tv, snack }),
      tp: (x: number, y: number, z: number) => { body.x = x; body.y = y; body.z = z; body.vy = 0; },
      look: (y: number, p: number) => { yaw = y; pitch = p; },
      hold: (on: boolean) => { atkHeld = on; if (!on) releaseAttack(); },
      place, roomClick, steal, nom, vend, remote,
    };

    // the little map: the border, you, and (once only 2 are left) the other one
    function drawMap() {
      mapEl.hidden = where !== 'arena';
      if (where !== 'arena') return;
      const c = mapEl.getContext('2d')!;
      const S = 120, k = S / ARENA;
      c.clearRect(0, 0, S, S);
      c.fillStyle = 'rgba(10,12,16,.6)'; c.fillRect(0, 0, S, S);
      const h = round.border;
      c.strokeStyle = '#ff4a5a'; c.lineWidth = 2;
      c.strokeRect((ARENA / 2 - h) * k, (ARENA / 2 - h) * k, h * 2 * k, h * 2 * k);
      if (round.alive <= 2) for (let i = 0; i < ps.length; i += PS) {
        if (ps[i] === myId) continue;
        c.fillStyle = '#ffb23a';
        c.beginPath(); c.arc((ps[i + 1] / 100) * k, (ps[i + 3] / 100) * k, 3, 0, Math.PI * 2); c.fill();
      }
      c.save();
      c.translate(body.x * k, body.z * k);
      c.rotate(-yaw);
      c.fillStyle = '#5ad0ff';
      c.beginPath(); c.moveTo(0, 5); c.lineTo(3.5, -3); c.lineTo(-3.5, -3); c.closePath(); c.fill();
      c.restore();
    }

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('mine');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('mine');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
      screen.innerHTML = `<div class="mn-card">${title}<p class="mn-spin">Joining…</p></div>`;
    } else startOrLobby();

    void snacks;
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      leaveSession();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('mouseup', onUp);
      removeEventListener('mousemove', onMouse);
      removeEventListener('resize', onResize);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      lobbyStage.dispose(); roomStage.dispose();
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;

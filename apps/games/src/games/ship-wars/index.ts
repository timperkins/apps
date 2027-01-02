// Ship Wars, from Tim's handwritten page: start on a platform, step on a pad for a 2, 4 or 6 ship match, a 30
// second countdown, then join a ship (color) of your choice. Everyone has a tiny boat to get to other ships and a
// bat to break them. Break 60% of an enemy ship to sink it; the last ship afloat wins. Earn money by breaking
// things (bonus for winning) and buy a plane, gun, sniper, hammer, golden hammer, sword, bombs and a bazooka.
// Keys 1-9 and 0 pick items; bought items equip by themselves.
//
// Tim's second page: 3.5 seconds in the water without your boat and you drown (back in 5 seconds), each ship has 12
// spawn points (4 rows of 3) you can break, the plane costs 500 Ship Bucks and replaces an item you choose, every 1%
// of a ship you break pays 5 Ship Bucks, and you are your own character from My Character (src/hub/character.ts).
//
// Tim's rule on the same page: opening a multiplayer game joins a host by itself, and with no host you host and
// bots fill in. Tim's third page: with no host you host right away, so the game starts hosting at once and only
// moves over if it finds someone else's open game while nobody has joined you yet.
//
// Tim's third page also: once your boat is in the water you stay in it while you hold a weapon, you attack where
// your mouse is, items can be upgraded, the hotbar only shows items you have, a defeated ship's crew go back to the
// platform, and S on the platform takes you to your ship.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { DEFAULT_CHARACTER, getCharacter, type Character } from '../../hub/character';
import { autoJoinOn } from '../../hub/joinmode';
import { onBoost } from '../../hub/boosts';
import {
  BOAT, BOMB_SLOT, cleanKit, CREW, DROWN_TIME, Host, ownedShopItems, ITEMS, levelStats, MAX_LEVEL, MAX_PLAYERS, PLANE, PLANE_SLOT, PLAT, PLAT_Y, STAND, upgradeCost, SHIP_COLORS, SINK_AT, SLOT_KEYS, SNAP_FIELDS, WALK, World,
  newBody, rayBlock, step, type Body, type Phase, type ToFriend, type ToHost,
} from './sim';
import { View, blockColor, type Shown } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { sound } from './audio';

const GAME_ID = 'ship-wars';
const NAME_KEY = 'ship-wars-name';
// Tim: Ship Bucks have to save. Kept here (and in your profile, which syncs every key not starting with hub.).
const BUCKS_KEY = 'ship-wars-bucks';
const savedBucks = () => Math.max(0, Number(localStorage.getItem(BUCKS_KEY)) || 0);
// Tim: you don't lose your weapons. Items, bombs and upgrades save too.
const KIT_KEY = 'ship-wars-kit';
const savedKit = () => { try { return cleanKit(JSON.parse(localStorage.getItem(KIT_KEY) || 'null')); } catch { return cleanKit(null); } };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Ship Wars';
    if (!hasWebGL2()) return showNo3D(root, 'Ship Wars', onExit);
    root.innerHTML = `<div class="sw">
      <canvas class="sw-canvas"></canvas>
      <div class="sw-hud" hidden>
        <div class="sw-top">
          <div class="sw-status"></div>
          <div class="sw-btns"><button data-a="shop">🛒 Shop</button><button data-a="invite">📱 Invite</button><button data-a="menu">☰</button></div>
        </div>
        <div class="sw-ships"></div>
        <div class="sw-toasts"></div>
        <div class="sw-banner" hidden></div>
        <div class="sw-cross">+</div>
        <div class="sw-ko" hidden></div>
        <div class="sw-drown" hidden></div>
        <button class="sw-goship" data-a="goship" hidden></button>
        <div class="sw-pick" hidden></div>
        <div class="sw-me"><div class="sw-money"></div><div class="sw-hp"><i></i><span></span></div></div>
        <div class="sw-bar"></div>
        <div class="sw-touch"><div class="sw-stick"><i></i></div><button class="sw-tjump" data-a="jump">⤒</button><button class="sw-tuse" data-a="use">💥</button></div>
        <div class="sw-hint"></div>
      </div>
      <div class="sw-pop sw-shop" hidden></div>
      <div class="sw-pop sw-invite" hidden></div>
      <div class="sw-pop sw-menu" hidden></div>
      <div class="sw-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.sw')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.sw-canvas');
    const hud = $('.sw-hud'), screen = $('.sw-screen'), statusEl = $('.sw-status'), shipsEl = $('.sw-ships');
    const drownEl = $('.sw-drown'), goshipEl = $('.sw-goship'), toastsEl = $('.sw-toasts'), bannerEl = $('.sw-banner'), koEl = $('.sw-ko'), pickEl = $('.sw-pick');
    const moneyEl = $('.sw-money'), hpEl = $('.sw-hp'), barEl = $('.sw-bar'), hintEl = $('.sw-hint');
    const shopEl = $('.sw-shop'), inviteEl = $('.sw-invite'), menuEl = $('.sw-menu');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas);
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
    let world = new World();

    // ---------- what this screen knows ----------
    const roster = new Map<number, { name: string; bot: boolean; team: number; look: Character }>();
    let others: number[] = [];
    let projs: number[] = [];
    let phase: Phase = 'lobby', mode = 2, endAt = 0, winner = -1, shipStats: number[][] = [], picks: number[] = [];
    let money = 0, owned = 0, bombs = 0, lastMeSlot = 0, lv: number[] = ITEMS.map(() => 1);
    let myHp = 100, myDead = false, myOut = false, deadUntil = 0, wetFor = 0;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));

    // my sailor, moved right here on this screen
    let body: Body = newBody(0, PLAT_Y, 3);
    let yaw = Math.PI, pitch = -0.2, slot = 0, swing = 0, cdUntil = 0;
    let firstPerson = false, inBoat = false;
    const myTeam = () => roster.get(myId)?.team ?? -1;
    const has = (i: number) => i < 2 || !!(owned & (1 << i));
    // Tim's third page: put your boat in the water (2), then hold anything and you're still in it
    const moveMode = () => (slot === PLANE_SLOT && has(PLANE_SLOT) ? PLANE : slot === 1 || inBoat ? BOAT : WALK);
    const onPlatform = () => Math.abs(body.x) <= PLAT + 1 && Math.abs(body.z) <= PLAT + 1 && body.y > PLAT_Y - 1.5;

    onBoost('cash', () => { if (hud.hidden || phase !== 'round' || myOut) return false; send({ t: 'boost', b: 'cash' }); });
    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Sailor ${Math.floor(Math.random() * 900 + 100)}`;

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'world':
          if (!host) {
            if (m.mode) world.build(m.mode as 2 | 4 | 6); else world.clearShips();
            for (let i = 0; i < m.mods.length; i += 2) world.setHp(m.mods[i], m.mods[i + 1]);
          }
          break;
        case 'b':
          for (let i = 0; i < m.m.length; i += 4) {
            const k = m.m[i], hp = m.m[i + 1], t = m.m[i + 2], s = m.m[i + 3];
            if (!host) world.setHp(k, hp);
            if (hp === 0 && t >= 0) {
              const x = k % 1024 - 512, y = Math.floor(k / 1048576) - 16, z = Math.floor(k / 1024) % 1024 - 512;
              view.debris(x, y, z, blockColor(t, s));
              if (Math.hypot(x - body.x, y - body.y, z - body.z) < 20) sound('crack');
            }
          }
          break;
        case 'state': {
          const was = phase;
          phase = m.phase; mode = m.mode; endAt = m.endAt; winner = m.winner; shipStats = m.ships; picks = m.picks;
          if (was !== phase) onPhase(was);
          drawShips();
          drawPick();
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, bot, team, look] of m.ps) roster.set(id, { name, bot: !!bot, team, look: look ?? DEFAULT_CHARACTER });
          drawPick();
          drawShips();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps;
          projs = m.pr;
          for (let i = 0; i < m.ps.length; i += SNAP_FIELDS) {
            if (m.ps[i] !== myId) continue;
            myHp = m.ps[i + 6];
            const dead = !!m.ps[i + 10];
            if (dead && !myDead) { deadUntil = now() + 5; sound('ko'); inBoat = false; }
            myDead = dead;
          }
          break;
        }
        case 'me':
          if (m.money > money && phase === 'round') sound('coin');
          if (m.money !== money) localStorage.setItem(BUCKS_KEY, String(m.money));
          money = m.money; owned = m.owned; bombs = m.bombs; lv = m.lv ?? lv; myOut = !!m.out;
          if (myId >= 0) localStorage.setItem(KIT_KEY, JSON.stringify({ owned, bombs, lv }));
          if (m.slot !== lastMeSlot) { slot = m.slot; lastMeSlot = m.slot; }
          if (!has(slot)) slot = 0;
          drawBar();
          drawShop();
          break;
        case 'tp':
          body = newBody(m.x, m.y, m.z);
          inBoat = false;
          if (slot === PLANE_SLOT) slot = 0;
          break;
        case 'kb':
          body.kx += m.x; body.kz += m.z; body.vy = Math.max(body.vy, m.y);
          sound('bonk');
          break;
        case 'fx':
          if (m.k === 'boom') { view.boom(m.x, m.y, m.z, m.r ?? 3); sound('boom'); }
          else if (m.k === 'hit') view.ring(m.x, m.y, m.z, 0xff5050);
          else if (m.k === 'ko') view.ring(m.x, m.y, m.z, 0xffffff);
          else if (m.k === 'shot' && m.a) { view.shot([m.x, m.y, m.z], m.a); sound('shot'); }
          break;
        case 'msg': toast(m.text); break;
        case 'over':
          banner(m.win ? '🏆 Your ship wins!' : 'Your ship lost!', `You broke ${m.broke} blocks, knocked out ${m.kos} and earned ${m.earned} Ship Bucks`);
          sound(m.win ? 'win' : 'lose');
          if (m.broke) recordStat(GAME_ID, 'Blocks broken', m.broke);
          if (m.kos) recordStat(GAME_ID, 'Sailors knocked out', m.kos);
          if (m.win) recordStat(GAME_ID, 'Rounds won');
          recordStat(GAME_ID, 'Rounds played');
          recordBest(GAME_ID, 'Most blocks in a round', m.broke);
          partyRoundOver(GAME_ID);
          break;
      }
    }

    function onPhase(was: Phase) {
      if (phase === 'count') { sound('bell'); }
      if (phase === 'round') { banner('⚓ Go!', 'Break 60% of the other ships to sink them'); sound('bell'); slot = 0; }
      if (phase === 'lobby' && was !== 'lobby') { bannerEl.hidden = true; slot = 0; }
      if (phase !== 'count' && phase !== 'lobby') pickEl.hidden = true;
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
      world = host.world;
      myId = host.join(savedName, getCharacter(), savedBucks(), savedKit());
      flush();
      let last = now();
      hostTimer = window.setInterval(() => {
        const t = now();
        host!.tick(Math.min(0.1, t - last));
        last = t;
        flush();
      }, 50);
      snapTimer = window.setInterval(() => {
        if (!host) return;
        const s = host.snapshot();
        apply(s);
        for (const [id, f] of idToSend) if (id >= 0) f(s, true);
      }, 66);
      showGame();
      try {
        const link = await hostRoom();
        if (host === null || !alive) { link.close(); return; }
        hostLink = link;
        code = link.code;
        link.onJoin((k, sendFn) => {
          // wait for their hello before they get an id
          keyToId.set(k, -1);
          idToSend.set(-1000 - k, sendFn);
        });
        link.onMessage((k, m) => {
          if (!host) return;
          let id = keyToId.get(k) ?? -1;
          if (id < 0 && m.t === 'hi') {
            if (host.humans() >= MAX_PLAYERS) { idToSend.get(-1000 - k)?.({ t: 'full' }); return; }
            const s = idToSend.get(-1000 - k)!;
            idToSend.delete(-1000 - k);
            id = host.join(m.name, m.look, m.bucks, m.kit);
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
        drawStatus();
      } catch (err) {
        console.warn('Ship Wars: could not open the game to friends', err);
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
      world = new World();
      link.onMessage((m) => apply(m));
      link.onClose(() => {
        if (friend !== link) return;
        friend = null;
        toast(autoJoinOn() ? 'The host left. Finding another game…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, look: getCharacter(), bucks: savedBucks(), kit: savedKit() });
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
      others = []; projs = []; code = ''; myId = -1; clockOffset = null;
      money = 0; owned = 0; bombs = 0; slot = 0; lastMeSlot = 0; lv = ITEMS.map(() => 1); myOut = false; inBoat = false; phase = 'lobby'; shipStats = [];
    }

    /** Tim's setting on the game picker: auto-join (the default) or show the lobby. */
    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    /** The lobby, for players who picked "Lobby" in Settings: host, join from the online list, or join by code. */
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="sw-card sw-lobby"><h1>⚓ Ship Wars</h1>
        <label class="sw-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="sw-go" data-l="host">Host a game<small>Bots fill the empty spots</small></button>
        <button class="sw-ghost" data-l="auto">Join any game</button>
        <div class="sw-join"><input class="sw-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="sw-online"><b>Online games</b><div class="sw-online-list">Looking…</div></div>
        <p class="sw-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <button class="sw-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.sw-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.sw-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.sw-name input')!;
      nameIn.onchange = () => { savedName = nameIn.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
      let busy = false;
      const join = (c: string) => {
        if (busy || !c) return;
        busy = true; say('Joining…');
        startJoining(c).catch((err) => { busy = false; say(err instanceof Error ? err.message : 'Couldn’t join that game'); });
      };
      card.onclick = (e) => {
        const t = e.target as HTMLElement;
        const code = t.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (code) { join(code); return; }
        const a = t.closest<HTMLElement>('[data-l]')?.dataset.l;
        if (a === 'exit') onExit();
        else if (busy) return;
        else if (a === 'host') { busy = true; void startHosting(); }
        else if (a === 'auto') { busy = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.sw-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.sw-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.sw-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    /**
     * Tim's rule: join a host by itself; with no host, host and let bots fill in. Tim's third page: you become the host
     * at once, so there is no waiting. If an open game shows up while nobody has joined yours yet, you move over to
     * it. When two players host at the same moment, only the one with the later code moves, so they meet.
     */
    async function autoStart(skipJoin = false) {
      const looking = skipJoin ? null : Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 8000))]);
      await startHosting();
      const mine = host;
      if (!looking || !alive) return;
      try {
        const games = (await looking).filter((g) => g.players < MAX_PLAYERS && g.code && g.code !== code && (!code || g.code < code))
          .sort((x, y) => y.players - x.players);
        for (const g of games.slice(0, 2)) {
          if (!alive || !host || host !== mine || host.humans() > 1 || phase !== 'lobby') return;
          try { await startJoining(g.code); toast(`Joined ${g.name}’s game`); return; } catch { /* try the next one, or keep hosting */ }
        }
      } catch (err) { console.warn('Ship Wars: could not look for games', err); }
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawBar();
      drawStatus();
      hintEl.textContent = touchMode ? 'Left: move · drag right: look' : 'WASD move · right-drag or Q/E turn · click hits where your mouse is · Space jump · 1-9,0 items · B shop · V view';
      setTimeout(() => { hintEl.textContent = ''; }, 12000);
    }

    let toastN = 0;
    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'sw-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      const n = ++toastN;
      setTimeout(() => t.classList.add('out'), 3500);
      setTimeout(() => t.remove(), 4000 + n * 0);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 4500);
    }

    function drawStatus() {
      const left = Math.max(0, endAt - hostTime());
      let s = '';
      if (phase === 'lobby') s = '🏝️ Step on a pad: 2, 4 or 6 ships. Bonk someone while you wait!';
      else if (phase === 'count') s = `⏳ ${mode} ships in <b>${Math.ceil(left)}</b>`;
      else if (phase === 'round') s = `⚔️ ${fmt(left)}`;
      else s = winner >= 0 ? `🏆 ${SHIP_COLORS[winner].name} wins!` : 'Round over';
      const tag = code ? ` <span class="sw-code">${host ? 'Hosting' : 'Code'} ${esc(code)}</span>` : host ? ' <span class="sw-code">Offline</span>' : '';
      const html = s + tag;
      if (statusEl.innerHTML !== html) statusEl.innerHTML = html;
    }

    function drawShips() {
      if (phase !== 'round' && phase !== 'over') { shipsEl.innerHTML = ''; return; }
      const mine = myTeam();
      shipsEl.innerHTML = shipStats.map(([broken, total, sunk, spawns], i) => {
        const pct = Math.min(100, Math.round((broken / total / SINK_AT) * 100));
        const c = SHIP_COLORS[i];
        return `<div class="sw-ship ${sunk ? 'sunk' : ''} ${i === mine ? 'mine' : ''}"><b style="color:${c.css}">${i === mine ? '⭐ ' : ''}${c.name}</b>
          <div class="sw-meter"><i style="width:${pct}%;background:${c.css}"></i></div><span>${sunk ? '☠️ sunk' : `${100 - pct}% left · 📍${spawns ?? 0}`}</span></div>`;
      }).join('');
    }

    function drawPick() {
      const show = phase === 'count';
      pickEl.hidden = !show;
      if (!show) return;
      const wants = new Map<number, string[]>();
      for (let i = 0; i < picks.length; i += 2) {
        const who = roster.get(picks[i])?.name ?? '?';
        const w = picks[i + 1];
        if (!wants.has(w)) wants.set(w, []);
        wants.get(w)!.push(who);
      }
      const mineWant = (() => { for (let i = 0; i < picks.length; i += 2) if (picks[i] === myId) return picks[i + 1]; return -1; })();
      pickEl.innerHTML = `<b>Pick your ship</b><div class="sw-picks">${SHIP_COLORS.slice(0, mode).map((c, i) => `<button data-pick="${i}" class="${mineWant === i ? 'on' : ''}" style="--c:${c.css}">${c.name}<small>${esc((wants.get(i) ?? []).join(', ')) || `${CREW[mode as 2 | 4 | 6]} sailors`}</small></button>`).join('')}</div>
        ${host ? '<button class="sw-go" data-a="start">Start now</button>' : ''}`;
    }

    function drawBar() {
      // Tim's third page: don't show items you don't have, at all
      barEl.innerHTML = ITEMS.map((it, i) => {
        if (!has(i)) return '';
        const extra = i === BOMB_SLOT && bombs ? `<em>${bombs}</em>` : '';
        const level = (lv[i] ?? 1) > 1 ? `<u>${'★'.repeat(lv[i] - 1)}</u>` : '';
        return `<button data-slot="${i}" class="${i === slot ? 'on' : ''}" title="${esc(it.name)} (level ${lv[i] ?? 1})"><span>${it.icon}</span><small>${SLOT_KEYS[i]}</small>${extra}${level}</button>`;
      }).join('');
      moneyEl.textContent = `💵 ${money} Ship Bucks`;
    }

    let shopFocus = -1, trading = false;
    function drawShop() {
      if (shopEl.hidden) return;
      if (trading) {
        const mine = ownedShopItems(owned).filter((j) => j !== PLANE_SLOT);
        shopEl.innerHTML = `<div class="sw-card sw-shopcard"><h2>✈️ Trade for the plane</h2>
          <p>The plane costs 500 Ship Bucks and takes the place of one of your items. Which one do you give up?</p>
          <div class="sw-items">${mine.map((j) => `<button data-trade="${j}"><span class="sw-ic">${ITEMS[j].icon}</span><b>${esc(ITEMS[j].name)}</b></button>`).join('')}</div>
          <button class="sw-ghost" data-a="no-trade">Never mind</button></div>`;
        return;
      }
      shopEl.innerHTML = `<div class="sw-card sw-shopcard"><h2>🛒 Shop <span class="sw-cash">💵 ${money} Ship Bucks</span></h2>
        <p class="sw-small">Earn 5 Ship Bucks for every block you break, 30 for a knockout, 60 when a ship sinks and 250 for winning. Your items and upgrades save, so you keep them.</p>
        <div class="sw-items">${ITEMS.map((it, i) => {
          if (!it.price) return '';
          const own = has(i) && it.kind !== 'bomb';
          return `<button data-buy="${i}" class="${own ? 'own' : ''} ${i === shopFocus ? 'focus' : ''}" ${!own && money < it.price ? 'disabled' : ''}>
            <span class="sw-ic">${it.icon}</span><b>${esc(it.name)} <kbd>${SLOT_KEYS[i]}</kbd></b><small>${esc(it.about)}</small><i>${own ? 'Owned' : `${it.price} Ship Bucks`}</i></button>`;
        }).join('')}</div>
        <h3>⬆️ Upgrades</h3>
        <div class="sw-items sw-ups">${ITEMS.map((it, i) => {
          if (!has(i) || it.kind === 'plane') return '';
          const l = lv[i] ?? 1, max = l >= MAX_LEVEL, cost = upgradeCost(i, l);
          return `<button data-up="${i}" ${max || money < cost ? 'disabled' : ''}><span class="sw-ic">${it.icon}</span><b>${esc(it.name)} ${'★'.repeat(l)}${'☆'.repeat(MAX_LEVEL - l)}</b>
            <small>${esc(upText(i, l))}</small><i>${max ? 'Max level' : `${cost} Ship Bucks`}</i></button>`;
        }).join('')}</div>
        <button class="sw-go" data-a="close-shop">Done</button></div>`;
    }
    /** What the next level gives, in words. */
    function upText(i: number, l: number) {
      const it = ITEMS[i];
      if (l >= MAX_LEVEL) return 'All upgraded!';
      if (it.kind === 'boat') return `Level ${l + 1}: a faster boat`;
      const a = levelStats(it, l), b = levelStats(it, l + 1), parts: string[] = [];
      if (b.bd > a.bd) parts.push(`breaks ships faster (${a.bd}→${b.bd})`);
      if (b.pd > a.pd) parts.push(`${b.pd} damage to sailors`);
      if (b.n > a.n) parts.push(`${b.n} blocks a hit`);
      parts.push('quicker');
      return `Level ${l + 1}: ${parts.join(', ')}`;
    }
    function openShop(focus = -1) {
      shopFocus = focus;
      trading = false;
      shopEl.hidden = false;
      document.exitPointerLock?.();
      drawShop();
    }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?ships=${code}#ship-wars`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="sw-card"><h2>Join my ship battle!</h2><img class="sw-qr" alt="QR code"><p>Or open Ship Wars and it joins by itself. Code: <b class="sw-code">${esc(code)}</b></p><button class="sw-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.sw-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.sw-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="sw-card"><h2>⚓ Ship Wars</h2>
        <label class="sw-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="sw-go" data-a="close-menu">Keep playing</button>
        <button class="sw-ghost" data-a="invite">📱 Invite friends</button>
        ${friend ? '<button class="sw-ghost" data-a="host-own">Host my own game</button>' : '<button class="sw-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="sw-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="sw-join"><input class="sw-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <button class="sw-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.sw-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-slot],[data-buy],[data-pick],[data-trade],[data-up]');
      if (!b) return;
      if (b.dataset.trade !== undefined) { trading = false; send({ t: 'buy', i: PLANE_SLOT, drop: Number(b.dataset.trade) }); sound('coin'); drawShop(); return; }
      if (b.dataset.slot !== undefined) { pickSlot(Number(b.dataset.slot)); return; }
      if (b.dataset.up !== undefined) { send({ t: 'up', i: Number(b.dataset.up) }); sound('coin'); return; }
      if (b.dataset.buy !== undefined) {
        const i = Number(b.dataset.buy);
        // Tim's second page: the plane replaces an item you choose
        if (i === PLANE_SLOT && !has(i) && ownedShopItems(owned).length) { trading = true; drawShop(); return; }
        send({ t: 'buy', i }); sound('coin'); return;
      }
      if (b.dataset.pick !== undefined) { send({ t: 'pick', ship: Number(b.dataset.pick) }); return; }
      const a = b.dataset.a;
      if (a === 'shop') openShop();
      else if (a === 'close-shop') shopEl.hidden = true;
      else if (a === 'no-trade') { trading = false; drawShop(); }
      else if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'goship') goShip();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.sw-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'start') send({ t: 'start' });
      else if (a === 'exit') onExit();
    });

    /** Tim's third page: press S on the platform to go to your ship. */
    function goShip() {
      if (phase === 'round' && !myOut && !myDead && myTeam() >= 0 && onPlatform()) { send({ t: 'goship' }); sound('bell'); }
    }

    function pickSlot(i: number) {
      if (!has(i)) {
        if (ITEMS[i].price) openShop(i);
        return;
      }
      if (i === PLANE_SLOT && slot !== PLANE_SLOT) body.y += 1;
      slot = i;
      drawBar();
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let useHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); if (k === 'f') useHeld = false; return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!shopEl.hidden) shopEl.hidden = true;
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      keys.add(k);
      const si = SLOT_KEYS.indexOf(k);
      if (si >= 0) pickSlot(si);
      else if (k === 'b') { if (shopEl.hidden) openShop(); else shopEl.hidden = true; }
      else if (k === 'f') useHeld = true;
      else if (k === 's') goShip();
      else if (k === 'v') { firstPerson = !firstPerson; view.firstPerson = firstPerson; }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    let wasAtStand = false;
    const popOpen = () => !shopEl.hidden || !inviteEl.hidden || !menuEl.hidden;
    // Tim's third page: you attack where your mouse is. Left click (or F) hits there; right-drag, Q/E or the arrows turn.
    let mouseX = innerWidth / 2, mouseY = innerHeight / 2, turning = false;
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      mouseX = e.clientX; mouseY = e.clientY;
      if (e.button === 0) useHeld = true;
      else if (e.button === 2) { turning = true; e.preventDefault(); }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const onUp = (e: MouseEvent) => {
      if (touchMode) return;
      if (e.button === 0) useHeld = false;
      if (e.button === 2) turning = false;
    };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      mouseX = e.clientX; mouseY = e.clientY;
      if (!turning) return;
      yaw -= e.movementX * 0.005;
      pitch = Math.max(-1.3, Math.min(1.1, pitch - e.movementY * 0.004));
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => {
      const d = Math.sign(e.deltaY);
      let i = slot;
      for (let n = 0; n < ITEMS.length; n++) { i = (i + d + ITEMS.length) % ITEMS.length; if (has(i)) break; }
      pickSlot(i);
    }, { passive: true });

    // touch: a stick on the left, drag anywhere else to look
    const stickEl = $('.sw-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, stickX = 0, stickY = 0, sx0 = 0, sy0 = 0, lookId = -1, lx0 = 0, ly0 = 0, touchJump = false;
    canvas.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.4 && stickId < 0) { stickId = t.identifier; sx0 = t.clientX; sy0 = t.clientY; stickEl.style.left = `${sx0 - 50}px`; stickEl.style.top = `${sy0 - 50}px`; stickEl.classList.add('on'); }
        else if (lookId < 0) { lookId = t.identifier; lx0 = t.clientX; ly0 = t.clientY; }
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
          pitch = Math.max(-1.3, Math.min(1.1, pitch - (t.clientY - ly0) * 0.006));
          lx0 = t.clientX; ly0 = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) { stickId = -1; stickX = stickY = 0; knob.style.transform = ''; stickEl.classList.remove('on'); }
        if (t.identifier === lookId) lookId = -1;
      }
    };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);
    const tUse = $('.sw-tuse'), tJump = $('.sw-tjump');
    tUse.addEventListener('touchstart', (e) => { useHeld = true; e.preventDefault(); }, { passive: false });
    tUse.addEventListener('touchend', () => { useHeld = false; });
    tJump.addEventListener('touchstart', (e) => { touchJump = true; e.preventDefault(); }, { passive: false });
    tJump.addEventListener('touchend', () => { touchJump = false; });

    // ---------- using items ----------
    function useItem() {
      const t = now();
      if (t < cdUntil || myDead || phase === 'over') return;
      const it = ITEMS[slot];
      if (!it || it.kind === 'boat' || it.kind === 'plane' || !has(slot)) return;
      if (it.kind === 'bomb' && bombs <= 0) return;
      swing++;
      cdUntil = t + levelStats(it, lv[slot] ?? 1).cd;
      // Tim's third page: aim where the mouse is (on a phone, the middle of the screen)
      const { o, d } = touchMode ? view.aimRay() : view.rayAt(mouseX, mouseY);
      const hit = rayBlock(world, o.x, o.y, o.z, d.x, d.y, d.z, 150);
      let dist = hit ? hit.d : 150, onSailor = false;
      for (let i = 0; i < others.length; i += SNAP_FIELDS) {
        if (others[i] === myId || others[i + 10]) continue;
        const px = others[i + 1] / 100 - o.x, py = others[i + 2] / 100 + 0.9 - o.y, pz = others[i + 3] / 100 - o.z;
        const along = px * d.x + py * d.y + pz * d.z;
        if (along > 0 && along < dist && Math.hypot(px - d.x * along, py - d.y * along, pz - d.z * along) < 0.7) { dist = along; onSailor = true; }
      }
      const melee = it.kind === 'melee';
      const fromY = body.y + (melee ? 1.0 : 1.35);
      const tx = o.x + d.x * dist - body.x, ty = o.y + d.y * dist - fromY, tz = o.z + d.z * dist - body.z;
      const l = Math.hypot(tx, ty, tz) || 1;
      let dx = tx / l, dy = ty / l, dz = tz / l;
      if (it.kind === 'bomb') dy = Math.max(dy, -0.2);
      const tk = melee && !onSailor && hit && hit.k >= 0 ? hit.k : undefined;
      sound(melee ? 'swing' : it.kind === 'rocket' ? 'rocket' : it.kind === 'bomb' ? 'throw' : 'shot');
      send({ t: 'use', s: slot, x: body.x, y: body.y, z: body.z, dx, dy, dz, tk });
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      if (!hud.hidden && myId >= 0) {
        const blocked = popOpen();
        let fwd = 0, side = 0;
        if (!blocked && !myDead) {
          if (keys.has('w') || keys.has('arrowup')) fwd += 1;
          if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
          if (keys.has('d')) side += 1;
          if (keys.has('a')) side -= 1;
          if (keys.has('arrowleft') || keys.has('q')) yaw += 2.6 * dt;
          if (keys.has('arrowright') || keys.has('e')) yaw -= 2.6 * dt;
          if (stickId >= 0) { fwd = -stickY; side = stickX; }
        }
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
        let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        const jump = !blocked && !myDead && (keys.has(' ') || touchJump);
        if (slot === 1 && body.water) inBoat = true;
        const mm = moveMode();
        if (!myDead) step(world, body, mx, mz, jump, mm, dt, [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], levelStats(ITEMS[1], lv[1] ?? 1).boat);
        if (!body.water && slot !== 1) inBoat = false;
        // walking up to the stand on the platform opens the shop, once each time
        const atStand = !myDead && Math.hypot(body.x - STAND.x, body.z - STAND.z - 0.6) < STAND.r && Math.abs(body.y - PLAT_Y) < 1;
        if (atStand && !wasAtStand && !blocked) openShop();
        wasAtStand = atStand;
        if (useHeld && !blocked) useItem();
        // Tim's second page: 3.5 seconds in the water without your boat and you drown (third page: you sink, too)
        if (!myDead && phase !== 'over' && body.water && mm !== BOAT) {
          wetFor += dt;
          if (wetFor >= DROWN_TIME) { wetFor = 0; send({ t: 'drown' }); sound('ko'); }
        } else wetFor = Math.max(0, wetFor - dt * 2);
        drownEl.hidden = wetFor <= 0.05;
        if (!drownEl.hidden) drownEl.innerHTML = `🫧 Drowning! Press <b>2</b> for your boat <i style="width:${Math.max(0, 100 - (wetFor / DROWN_TIME) * 100)}%"></i>`;
        if (t - lastSend > 0.066) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch, m: mm, s: slot }, true);
        }
        // everyone to draw
        const list: Shown[] = [];
        for (let i = 0; i < others.length; i += SNAP_FIELDS) {
          const id = others[i];
          const r = roster.get(id);
          if (id === myId) continue;
          list.push({
            id, name: r?.name ?? '…', team: r?.team ?? -1, me: false, look: r?.look ?? DEFAULT_CHARACTER,
            x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100, pitch: others[i + 5] / 100,
            hp: others[i + 6], slot: others[i + 7], mode: others[i + 8], swing: others[i + 9], dead: !!others[i + 10],
          });
        }
        list.push({ id: myId, name: savedName, team: myTeam(), me: true, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: body.y, z: body.z, yaw, pitch, hp: myHp, slot, mode: mm, swing, dead: myDead });
        view.setPlayers(list, dt);
        view.setProjectiles(projs);
        view.syncWorld(world);
        view.setPads(mode, phase === 'count', phase === 'lobby');
        // pull the camera in when a wall is behind you, so it never ends up inside one
        let camDist = mm === PLANE ? 7 : 4.5;
        const back = rayBlock(world, body.x, body.y + 1.5, body.z, -Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch), camDist + 0.5);
        if (back && back.k >= 0) camDist = Math.max(0.6, back.d - 0.4);
        view.frame(dt, { x: body.x, y: body.y, z: body.z, yaw, pitch, dist: camDist });
        // the HUD
        drawStatus();
        hpEl.querySelector('i')!.style.width = `${myHp}%`;
        hpEl.querySelector('span')!.textContent = `❤️ ${myHp}`;
        koEl.hidden = !myDead;
        if (myDead) koEl.textContent = `Knocked out! Back in ${Math.max(1, Math.ceil(deadUntil - t))}…`;
        // Tim's third page: a defeated ship's crew wait on the platform; everyone else can press S to go back to their ship
        const plat = !myDead && phase === 'round' && myTeam() >= 0 && onPlatform();
        const gs = plat ? (myOut ? '☠️ Your ship is defeated. Watch from here until the round ends!' : touchMode ? '⚓ Tap to go to your ship' : '⚓ Press <b>S</b> to go to your ship') : '';
        goshipEl.hidden = !gs;
        if (goshipEl.innerHTML !== gs) goshipEl.innerHTML = gs;
        goshipEl.classList.toggle('out', myOut);
        const onBar = barEl.querySelector('.on');
        if (!onBar || Number((onBar as HTMLElement).dataset.slot) !== slot) drawBar();
      } else {
        view.syncWorld(world);
        view.frame(dt, { x: Math.sin(t * 0.1) * 30, y: 8, z: Math.cos(t * 0.1) * 30, yaw: t * 0.1 + Math.PI, pitch: -0.15, dist: 0 });
      }
    }
    raf = requestAnimationFrame(frame);

    // ---------- start: Party, a link, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('ships');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('ships');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
      screen.innerHTML = '<div class="sw-card sw-finding"><h1>⚓ Ship Wars</h1><p class="sw-spin">Joining…</p></div>';
    } else startOrLobby();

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
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;

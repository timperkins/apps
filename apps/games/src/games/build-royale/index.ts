// Build Royale, from Tim's ask: a battle royale with all the guns and weapons, where you can't build, and where you
// press 1, 2, 3, 4 or 5 (or click the slot) to switch to what's in it. Everyone starts on a surfboard, a huge
// wave throws them over one big island, and they float down, find weapons and fight until one is left. You play as your own My Character.
//
// Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby otherwise, codes and
// QR links, Party tickets, Shift+click to host. Bots fill the empty places.
import './style.css';
import QRCode from 'qrcode';
import { Color } from 'three';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import {
  AMMO_BOX, AMMO_MAX, HP_MAX, Host, LOOT, LS, MAX_PLAYERS, PLAYER_SPEED, PS, RARITY, SHIELD_MAX, SKILLS, SLOTS, START_SECS, WEAPONS,
  reloadTime, ringAt, spare, type Item, type Phase, type Skill, type ToFriend, type ToHost, type Tsunami,
} from './sim';
import { EDGE, FLING_UP, GLIDE_AT, JUMP, MODE, PLACES, SURF_WIDE, chute, fall, island, step, surfOff, surfer, type Body, type Surf } from './world';
import { View, type ShownP } from './render';
import { landColor } from './models';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { sound } from './audio';

const GAME_ID = 'build-royale', TITLE = 'Build Royale';
const NAME_KEY = 'build-royale-name', FILL_KEY = 'build-royale-fill', SKILL_KEY = 'build-royale-skill';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SOUNDS: Record<string, string> = { fists: 'swing', sword: 'swing', hammer: 'swing', smg: 'smg', rifle: 'gun', triple: 'gun', revolver: 'sniper', autoshot: 'shotgun', scout: 'pistol', minigun: 'smg', crossbow: 'twang', bouncer: 'thump', bomb: 'swing' };
const soundOf = (w: number) => { const id = WEAPONS[w]?.id ?? 'fists'; return SOUNDS[id] ?? id; };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="ri">
      <canvas class="ri-canvas"></canvas>
      <div class="ri-hurt"></div>
      <div class="ri-hud" hidden>
        <div class="ri-box ri-top"></div>
        <div class="ri-side"><canvas class="ri-mini" width="336" height="336"></canvas><div class="ri-box ri-count"></div>
          <div class="ri-btns"><button data-a="map" title="Map">🗺️</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div><div class="ri-feed"></div></div>
        <div class="ri-life"><div class="sh"><i></i><span></span></div><div class="hp"><i></i><span></span></div></div>
        <div class="ri-cross"><u></u><u></u><u></u><u></u></div><div class="ri-mark"></div>
        <div class="ri-toasts"></div>
        <div class="ri-banner" hidden></div>
        <div class="ri-out" hidden></div>
        <div class="ri-busy" hidden><b></b><div><i></i></div></div>
        <div class="ri-prompt" hidden></div>
        <div class="ri-ammo ri-box"></div>
        <div class="ri-touch"><div class="ri-stick"><i></i></div><button class="ri-tjump">⤒</button><button class="ri-tuse">✋</button><button class="ri-trel">🔄</button><button class="ri-tzoom">🔍</button><button class="ri-tatk">💥</button></div>
        <div class="ri-slots"></div>
        <div class="ri-bagtip" hidden>Click a slot to use it · drag one onto another to swap them · Tab closes</div>
        <div class="ri-hint"></div>
      </div>
      <div class="ri-map" hidden><canvas width="1000" height="1000"></canvas></div>
      <div class="ri-pop ri-invite" hidden></div>
      <div class="ri-pop ri-menu" hidden></div>
      <div class="ri-screen"><div class="ri-card"><h1>BUILD ROYALE</h1><p class="ri-spin">Building the island…</p></div></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ri')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.ri-canvas'), mini = $<HTMLCanvasElement>('.ri-mini');
    const hud = $('.ri-hud'), screen = $('.ri-screen'), topEl = $('.ri-top'), countEl = $('.ri-count'), feedEl = $('.ri-feed'), lifeEl = $('.ri-life');
    const toastsEl = $('.ri-toasts'), bannerEl = $('.ri-banner'), outEl = $('.ri-out'), slotsEl = $('.ri-slots'), hintEl = $('.ri-hint'), hurtEl = $('.ri-hurt');
    const promptEl = $('.ri-prompt'), ammoEl = $('.ri-ammo'), inviteEl = $('.ri-invite'), menuEl = $('.ri-menu'), crossEl = $('.ri-cross'), markEl = $('.ri-mark'), busyEl = $('.ri-busy'), mapEl = $('.ri-map'), bagTip = $('.ri-bagtip');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const world = island();
    const view = new View(canvas, touchMode);
    let alive = true;

    // ---------- session ----------
    let host: Host | null = null, hostLink: HostLink | null = null, friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    let hostTimer = 0, snapTimer = 0;
    const keyToId = new Map<number, number>();
    const idToSend = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '', myId = -1;

    // ---------- what this screen knows ----------
    const roster = new Map<number, { name: string; look: Character; bot: boolean }>();
    const loot = new Map<number, number[]>();
    let others: number[] = [], pr: number[] = [];
    const openChests = new Set<number>();
    let phase: Phase = 'start', endAt = 0, round = 0, tsunami: Tsunami = [], surf: Surf = [0, 0, 0, 1, 0], aliveN = 0, winner = '';
    let slots: (Item | null)[] = Array(SLOTS).fill(null), ammo = 0, kills = 0;
    let myHp = HP_MAX, myShield = 0, myDead = 0, watchId = -1;
    let drops: { x: number; z: number; until: number }[] = [];
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));

    let body: Body = { x: 0, y: 0, z: 0, vy: 0, ground: false }, mode: number = MODE.surf;
    /** On the wave: meters along it, how fast you're sliding, and a hop (height and speed). */
    let off = 0, slide = 0, hop = 0, hopV = 0;
    let yaw = 0, pitch = -0.1, slot = 0, cdUntil = 0, swing = 0, zoom = false, slowUntil = 0, lastPlace = '';
    let busy: { kind: 'reload' | 'heal'; slot: number; from: number; until: number } | null = null;
    let kbx = 0, kbz = 0, bag = false;

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Islander ${Math.floor(Math.random() * 900 + 100)}`;
    const num = (k: string, d: number, lo: number, hi: number) => { const v = Number(localStorage.getItem(k) ?? d); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    let fill = num(FILL_KEY, 24, 2, 32), skill = num(SKILL_KEY, 1, 0, 2) as Skill;
    const held = () => WEAPONS[slots[slot]?.w ?? 0];

    const faceIsland = () => { yaw = surfer(surf, 0, 0).yaw; pitch = -0.22; };

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': {
          const was = phase, wasRound = round;
          phase = m.phase; endAt = m.endAt; tsunami = m.tsunami; surf = m.surf; aliveN = m.alive; winner = m.winner; round = m.round;
          if (round !== wasRound) { kills = 0; watchId = -1; outEl.hidden = true; drops = []; busy = null; slot = 0; lastPlace = ''; if (mode === MODE.surf) faceIsland(); if (phase === 'start') banner('🏄 Surf’s up!', 'A huge wave is coming to throw you over the island. No building here: find weapons and be the last one standing!', 5); }
          if (phase === 'fight' && was === 'start' && round === wasRound) { banner('🌊 WHOOSH!', touchMode ? 'Drag to steer your parachute · tap ⤒ to drop, tap again to open it' : 'W A S D steers your parachute · Space lets go to drop, Space again opens it', 5); sound('wave'); sound('go'); }
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, look, bot] of m.ps) roster.set(id, { name, look, bot: !!bot });
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : clockOffset * 0.9 + Math.max(off, clockOffset - 0.2) * 0.1;
          others = m.ps; pr = m.pr;
          for (let i = 0; i < m.ps.length; i += PS) {
            if (m.ps[i] !== myId) continue;
            const hp = m.ps[i + 6], sh = m.ps[i + 7];
            if (hp + sh < myHp + myShield && !myDead) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 60); }
            myHp = hp; myShield = sh; myDead = m.ps[i + 11];
          }
          break;
        }
        case 'loot':
          if (m.all) { loot.clear(); view.clearLoot(); }
          for (let i = 0; i < m.ls.length; i += LS) loot.set(m.ls[i], m.ls.slice(i, i + LS));
          for (const id of m.gone) loot.delete(id);
          view.addLoot(m.ls); view.dropLoot(m.gone);
          break;
        case 'chests': openChests.clear(); for (const i of m.open) openChests.add(i); break;
        case 'me': {
          const count = slots.filter(Boolean).length;
          slots = Array.from({ length: SLOTS }, (_, i) => (m.slots[i * 3] < 0 ? null : { w: m.slots[i * 3], r: m.slots[i * 3 + 1], n: m.slots[i * 3 + 2] }));
          if (m.ammo > ammo || slots.filter(Boolean).length > count) sound('pick');
          ammo = m.ammo;
          if (m.slot !== undefined) slot = m.slot;
          if (m.kills > kills) { recordStat(GAME_ID, 'Knockouts', m.kills - kills); recordBest(GAME_ID, 'Most knockouts in a round', m.kills); }
          kills = m.kills;
          drawSlots();
          break;
        }
        case 'tp': body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: false }; mode = m.m; kbx = kbz = 0; off = m.off ?? 0; slide = hop = hopV = 0; if (mode === MODE.surf) faceIsland(); break;
        case 'kb': if (m.vy) { body.vy = Math.max(body.vy, m.vy); body.ground = false; } kbx += m.vx; kbz += m.vz; break;
        case 'slow': slowUntil = now() + m.s; break;
        case 'fx': {
          const d = Math.hypot(m.x - view.camera.position.x, m.z - view.camera.position.z), near = d < 45;
          if (m.k === 'boom') { if (d < 200) view.boom(m.x, m.y, m.z, m.r ?? 4); if (d < 120) sound('boom'); }
          else if (m.k === 'hit') {
            const mine = m.by === myId && m.c !== myId, head = !!((m.w ?? 0) & 1);
            if (mine || m.c === myId || m.by === watchId) view.text(m.x, m.y + 0.8, m.z, `${m.r}`, m.c === myId ? '#ff6a5a' : head ? '#ffd23a' : (m.w ?? 0) & 2 ? '#7fd0ff' : '#ffffff', head);
            if (near) view.puff(m.x, m.y, m.z, (m.w ?? 0) & 2 ? 0x7fd0ff : 0xffffff, 1.5, 0.09);
            if (m.c === myId) sound('hurt');
            else if (mine) { sound(head ? 'head' : 'hit'); markEl.className = `ri-mark${head ? ' head' : ''}`; void markEl.offsetWidth; markEl.classList.add('on'); }
          } else if (m.k === 'shot' && m.a) {
            if (d > 220) break;
            if (m.a.length) view.shot(view.muzzle(m.c ?? -1) ?? view.camera.position.clone().set(m.x, m.y - 0.25, m.z), m.a, m.w ?? 0);
            if (m.c !== myId && d < 90) sound(soundOf(m.w ?? 0));
          } else if (m.k === 'open') { view.sparkle(m.x, m.y, m.z); if (near) sound('chest'); }
          else if (m.k === 'pick') { if (near) view.sparkle(m.x, m.y, m.z, 0xffffff, 4); }
          else if (m.k === 'ko') {
            if (near) for (let i = 0; i < 18; i++) view.puff(m.x, m.y + 0.9, m.z, [0xffffff, 0xffd45a, 0x7fd0ff][i % 3], 3.5, 0.12);
            if (m.c === myId) sound('ko');
            else if (m.by === myId) { sound('out'); toast(`💫 You knocked out ${roster.get(m.c ?? -1)?.name ?? 'someone'}!`); }
          } else if (m.k === 'swing') { if (m.c !== myId && near) sound('swing'); }
          else if (m.k === 'heal') { view.sparkle(m.x, m.y + 0.4, m.z, m.r ? 0x5ab8ff : 0x6fe070, 14); if (m.c === myId) sound('heal'); }
          else if (m.k === 'boing') { if (near) sound('boing'); }
          else if (m.k === 'drop') { view.crate(m.x, m.y, m.z, m.r ?? 12); drops.push({ x: m.x, z: m.z, until: hostTime() + 60 }); sound('chest'); }
          break;
        }
        case 'msg': toast(m.text); break;
        case 'feed': feed(m.text); break;
        case 'out': {
          outEl.hidden = false;
          watchId = m.byId;
          outEl.innerHTML = `You placed #${m.place}!<small>${m.by ? `${esc(m.by)} knocked you out. ` : ''}${kills} knockout${kills === 1 ? '' : 's'} this round.</small><button data-a="watch">👀 Watch someone else</button><button class="go" data-a="next-now" hidden>▶ New round now</button>`;
          setBag(false); zoom = false; busy = null;
          recordStat(GAME_ID, 'Rounds played');
          break;
        }
        case 'over': {
          const me = m.id === myId;
          banner(me ? '👑 YOU WIN!' : m.winner ? `👑 ${m.winner} wins!` : 'Nobody wins!', me ? 'last one standing on the island!' : 'Grab your surfboard for the next round…');
          sound(me ? 'win' : 'lose');
          if (me) { recordStat(GAME_ID, 'Wins'); recordStat(GAME_ID, 'Rounds played'); }
          else watchId = m.id;
          partyRoundOver(GAME_ID);
          break;
        }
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
      const mine = (host = new Host());
      host.fill = fill; host.skill = skill;
      host.newRound();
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
        const s = host.snapshot();
        apply(s);
        for (const [id, f] of idToSend) if (id >= 0) f(s, true);
      }, 66);
      apply(host.snapshot());
      showGame();
      try {
        const link = await hostRoom();
        if (host !== mine || !alive) { link.close(); return; }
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
            flush();
            id = host.join(String(m.name ?? ''), m.look);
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
      } catch (err) {
        console.warn('Build Royale: could not open the game to friends', err);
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
      link.onMessage((m) => { if (friend === link) apply(m); });
      link.onClose(() => {
        if (friend !== link) return;
        friend = null;
        toast(autoJoinOn() ? 'The host left. Finding another game…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, look: getCharacter() });
      showGame();
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { friend = null; link.close(); if (autoJoinOn()) void autoStart(true); else showLobby('That game is full.'); } }, 1500);
    }

    function leaveSession() {
      clearInterval(hostTimer); clearInterval(snapTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      const f = friend; friend = null; f?.close();
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear(); openChests.clear(); loot.clear(); view.clearLoot();
      others = []; pr = []; code = ''; myId = -1; clockOffset = null; drops = []; busy = null;
      phase = 'start'; myDead = 0; slots = Array(SLOTS).fill(null); ammo = 0; slot = 0; round = 0; mode = MODE.surf;
      outEl.hidden = true;
    }

    function startOrLobby() { if (autoJoinOn()) void autoStart(); else showLobby(); }

    const title = `<h1>BUILD ROYALE<small>LAST ONE STANDING</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ri-card ri-lobby">${title}
        <label class="ri-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="ri-go" data-l="host">Host a game<small>Friends can join you, bots fill the rest</small></button>
        <button class="ri-ghost" data-l="auto">Join any game</button>
        <div class="ri-join"><input class="ri-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="ri-online"><b>Online games</b><div class="ri-online-list">Looking…</div></div>
        <p class="ri-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <button class="ri-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.ri-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.ri-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.ri-name input')!;
      nameIn.onchange = () => saveName(nameIn);
      let wait = false;
      const join = (c: string) => {
        if (wait || !c) return;
        wait = true; say('Joining…');
        startJoining(c).catch((err) => { wait = false; say(err instanceof Error ? err.message : 'Couldn’t join that game'); });
      };
      card.onclick = (e) => {
        const t = e.target as HTMLElement, c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (c) { join(c); return; }
        const a = t.closest<HTMLElement>('[data-l]')?.dataset.l;
        if (a === 'exit') onExit();
        else if (wait) return;
        else if (a === 'host') { wait = true; void startHosting(); }
        else if (a === 'auto') { wait = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.ri-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.ri-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing</span></button>`).join('') : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.ri-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }
    function saveName(i: HTMLInputElement) { savedName = i.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ri-card">${title}<p class="ri-spin">Looking for a game to join…</p>
        <button class="ri-ghost" data-s="host">Host my own game</button><button class="ri-ghost" data-s="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-s="host"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-s="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))])).filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.ri-spin')!.textContent = `Joining ${g.name}’s game…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Build Royale: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- the HUD ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawSlots();
      hintEl.textContent = touchMode
        ? 'Left: move · drag right: look · 💥 use · ✋ open or swap · tap a slot to switch'
        : 'Click to look around · 1 2 3 4 5 switch slots · R reload · E open or swap · Right-click zoom · M map · Tab click your slots';
      setTimeout(() => { hintEl.textContent = ''; }, 24000);
    }
    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'ri-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 3) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 3000);
      setTimeout(() => t.remove(), 3500);
    }
    function feed(text: string) {
      const t = document.createElement('div');
      t.textContent = text;
      if (text.startsWith(`${savedName} `) || text.endsWith(` ${savedName}`)) t.className = 'me';
      feedEl.prepend(t);
      while (feedEl.children.length > 5) feedEl.lastElementChild!.remove();
      setTimeout(() => t.remove(), 7000);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '', secs = 4) {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, secs * 1000);
    }

    let lastCount = 0;
    function drawTop() {
      const t = hostTime(), ring = ringAt(tsunami, t);
      let html = '', hot = false;
      if (phase === 'start') {
        const left = Math.max(0, Math.ceil(endAt - t));
        html = `🏄 Surf’s up!<small>The big wave hits in ${Math.min(left, START_SECS)}…</small>`;
        if (left !== lastCount && left > 0 && left <= 3) sound('tick');
        lastCount = left;
      } else if (phase === 'fight') {
        hot = ring.closing && !ring.done;
        const air = mode !== MODE.foot && !myDead, key = touchMode ? '⤒' : 'Space';
        html = air ? mode === MODE.glide ? body.y - world.floorAt(body.x, body.z, body.y) > GLIDE_AT + 3 ? `🪂 Floating down<small>${key}: drop fast</small>` : '🪂 Floating down<small>Almost there!</small>' : mode === MODE.dive ? `💨 Dropping!<small>${key}: open your parachute</small>` : '🌊 Whoosh!<small>Here we go!</small>'
          : ring.done ? '🌊 Last wave!<small>Nowhere left to hide</small>' : `🌊 ${clock(ring.left)}<small>${ring.closing ? 'The tsunami is coming in!' : ring.i ? 'until the tsunami moves again' : 'until the tsunami hits the island'}</small>`;
      } else html = `${winner ? `👑 ${esc(winner)}` : 'Round over'}<small>Next round in ${Math.max(0, Math.ceil(endAt - t))}s</small>`;
      topEl.classList.toggle('hot', hot);
      if (topEl.innerHTML !== html) topEl.innerHTML = html;
      const c = `<span>👥 ${aliveN} left</span><span>💫 ${kills}</span>`;
      if (countEl.innerHTML !== c) countEl.innerHTML = c;
    }

    function drawSlots() {
      let html = '';
      for (let i = 0; i < SLOTS; i++) {
        const it = slots[i], wp = it ? WEAPONS[it.w] : null, dry = !!wp?.mag && !it!.n && !spare(wp, ammo);
        html += `<button class="ri-slot${i === slot ? ' on' : ''}${wp ? '' : ' empty'}${dry ? ' dry' : ''}" data-slot="${i}"${it ? ` style="--c:${RARITY[it.r].color}"` : ''}><b>${i + 1}</b>${wp ? wp.icon : '✊'}<small>${wp ? esc(wp.name) : 'Empty'}</small>${wp && (wp.mag || wp.stack > 1) ? `<em>${wp.mag ? it!.n : `×${it!.n}`}</em>` : ''}</button>`;
      }
      if (slotsEl.innerHTML !== html) slotsEl.innerHTML = html;
      const it = slots[slot], wp = held(), boxes = `📦 ${Math.round((ammo / AMMO_BOX) * 10) / 10} / ${AMMO_MAX / AMMO_BOX}`;
      const a = wp.mag ? `${it!.n}<span> / ${spare(wp, ammo)}</span><small style="color:${RARITY[it!.r].color}">${RARITY[it!.r].name} ${esc(wp.name)}</small><small>${boxes}</small>` : wp.stack > 1 ? `×${it!.n}<small>${esc(wp.name)}</small><small>${boxes}</small>` : `${wp.icon}<small>${esc(wp.name)}</small><small>${boxes}</small>`;
      if (ammoEl.innerHTML !== a) ammoEl.innerHTML = a;
      crossEl.classList.toggle('dot', wp.kind === 'melee' || wp.kind === 'heal');
      crossEl.querySelectorAll<HTMLElement>('u').forEach((u) => u.style.setProperty('--g', `${Math.round(4 + wp.spread * 190)}px`));
    }

    // the map: the island painted once from above, then the tsunami and you on top
    const PX = 640, painted = document.createElement('canvas');
    painted.width = painted.height = PX;
    {
      const c = painted.getContext('2d')!, img = c.createImageData(PX, PX), col = new Color();
      for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
        const x = (i / PX - 0.5) * EDGE * 2, z = (j / PX - 0.5) * EDGE * 2, h = world.height(x, z), o = (j * PX + i) * 4;
        if (h < 0) col.set(h < -2 ? '#2b8fca' : '#58b9e4');
        else { landColor(world, x, z, col); col.multiplyScalar(Math.max(0.6, Math.min(1.35, 1 + (h - world.height(x - 3, z - 3)) * 0.11))); }
        col.convertLinearToSRGB();
        img.data[o] = col.r * 255; img.data[o + 1] = col.g * 255; img.data[o + 2] = col.b * 255; img.data[o + 3] = 255;
      }
      c.putImageData(img, 0, 0);
      const k = PX / (EDGE * 2);
      for (const b of world.boxes) { if (b.k === 'trunk') continue; c.fillStyle = b.k === 'rock' ? '#77736c' : b.c || '#ddd'; c.fillRect((b.x0 + EDGE) * k, (b.z0 + EDGE) * k, Math.max(1, (b.x1 - b.x0) * k), Math.max(1, (b.z1 - b.z0) * k)); }
      c.fillStyle = 'rgba(30,80,30,.55)';
      for (const t of world.trees) { c.beginPath(); c.arc((t.x + EDGE) * k, (t.z + EDGE) * k, 2, 0, 7); c.fill(); }
    }
    /** Draws the map with (cx, cz) in the middle, showing `span` meters across. */
    function drawMap(cv: HTMLCanvasElement, cx: number, cz: number, span: number, big: boolean) {
      const c = cv.getContext('2d')!, S = cv.width, k = S / span, X = (x: number) => (x - cx) * k + S / 2, Z = (z: number) => (z - cz) * k + S / 2;
      c.fillStyle = '#2b8fca'; c.fillRect(0, 0, S, S);
      c.drawImage(painted, X(-EDGE), Z(-EDGE), EDGE * 2 * k, EDGE * 2 * k);
      const ring = ringAt(tsunami, hostTime()), circ = (x: number, z: number, r: number) => c.arc(X(x), Z(z), Math.max(0, r * k), 0, 7);
      if (phase !== 'start') {
        c.fillStyle = 'rgba(16,92,190,.5)'; c.beginPath(); c.rect(0, 0, S, S); circ(ring.x, ring.z, ring.r); c.fill('evenodd');
        c.lineWidth = big ? 4 : 3; c.strokeStyle = '#bdf0ff'; c.beginPath(); circ(ring.x, ring.z, ring.r); c.stroke();
        c.strokeStyle = '#fff'; c.beginPath(); circ(ring.nx, ring.nz, ring.nr); c.stroke();
      }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (big) {
        for (const p of PLACES) { c.font = '800 25px system-ui, sans-serif'; c.lineWidth = 6; c.strokeStyle = 'rgba(12,24,44,.85)'; c.fillStyle = '#fff'; const s = `${p.icon} ${p.name}`; c.strokeText(s, X(p.x), Z(p.z)); c.fillText(s, X(p.x), Z(p.z)); }
      }
      c.font = `${big ? 34 : 24}px system-ui`;
      drops = drops.filter((d) => d.until > hostTime());
      for (const d of drops) c.fillText('🎈', X(d.x), Z(d.z));
      if (phase === 'start') {
        const s = surfer(surf, 0, hostTime()), half = SURF_WIDE * k, icon = big ? 34 : 24;
        c.save(); c.translate(X(s.x), Z(s.z)); c.rotate(-s.yaw); c.strokeStyle = '#fff'; c.lineWidth = big ? 7 : 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-half, -icon * 0.6); c.quadraticCurveTo(0, -icon * 0.2, half, -icon * 0.6); c.stroke(); c.restore();
        c.setLineDash([10, 8]); c.lineWidth = big ? 4 : 3; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(X(s.x), Z(s.z)); c.lineTo(X(surf[0] + surf[2] * 73), Z(surf[1] + surf[3] * 73)); c.stroke(); c.setLineDash([]);
      }
      const w = myDead ? shown(watchId) : null, mx = w ? w.x : body.x, mz = w ? w.z : body.z;
      c.save(); c.translate(X(mx), Z(mz)); c.rotate(Math.PI - (w ? w.yaw : yaw)); c.scale(big ? 1.5 : 1.35, big ? 1.5 : 1.35);
      c.fillStyle = '#ffe14a'; c.strokeStyle = '#1b2433'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(0, 4); c.lineTo(-8, 9); c.closePath(); c.fill(); c.stroke(); c.restore();
    }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?royale=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="ri-card"><h2>Join my island!</h2><img class="ri-qr" alt="QR code"><p>Scan it, or open Build Royale and type the code: <b class="ri-code">${esc(code)}</b></p><button class="ri-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.ri-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.ri-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="ri-card ri-menucard"><h2>🏝️ Build Royale</h2>
        <label class="ri-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="ri-go" data-a="close-menu">Keep playing</button>
        ${host ? `<div class="ri-set"><b>👥 Players (bots fill the empty places)</b><span><button data-a="fill-" class="ri-mini-btn">−</button> <b>${fill}</b> <button data-a="fill+" class="ri-mini-btn">+</button></span>
        <b>🤖 Bots</b><span>${SKILLS.map((s, i) => `<button data-skill="${i}" class="ri-mini-btn${skill === i ? '' : ' off'}">${s}</button>`).join('')}</span><small>Changes start next round.</small></div>
        <button class="ri-ghost" data-a="next-now">Start a new round now</button>` : ''}
        <button class="ri-ghost" data-a="invite">📱 Invite friends</button>
        ${friend ? '<button class="ri-ghost" data-a="host-own">Host my own game</button>' : '<button class="ri-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="ri-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="ri-join"><input class="ri-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <button class="ri-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.ri-name input')!;
      input.onchange = () => saveName(input);
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a],[data-skill]');
      if (!b) return;
      if (b.dataset.skill) { skill = Number(b.dataset.skill) as Skill; localStorage.setItem(SKILL_KEY, String(skill)); if (host) host.skill = skill; showMenu(); return; }
      const a = b.dataset.a;
      if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'map') mapEl.hidden = !mapEl.hidden;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'watch') nextWatch();
      else if (a === 'fill-' || a === 'fill+') {
        fill = Math.max(2, Math.min(32, fill + (a === 'fill+' ? 2 : -2)));
        localStorage.setItem(FILL_KEY, String(fill));
        if (host) host.fill = fill;
        showMenu();
      } else if (a === 'next-now') { if (host) { host.newRound(); flush(); } menuEl.hidden = true; }
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.ri-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });
    mapEl.addEventListener('click', () => { mapEl.hidden = true; });

    // the five slots: click (or tap) one to use it, drag one onto another to swap them
    let dragFrom = -1;
    const slotAt = (e: PointerEvent) => { const s = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]'); return s && slotsEl.contains(s) ? Number(s.dataset.slot) : -1; };
    slotsEl.addEventListener('pointerdown', (e) => { dragFrom = slotAt(e); if (dragFrom >= 0) setSlot(dragFrom); e.preventDefault(); });
    const onDrop = (e: PointerEvent) => {
      if (dragFrom < 0) return;
      const to = slotAt(e), from = dragFrom;
      dragFrom = -1;
      if (to >= 0 && to !== from) { [slots[from], slots[to]] = [slots[to], slots[from]]; send({ t: 'swap', a: from, b: to }); setSlot(to); drawSlots(); }
      else if (to === from && bag) { setBag(false); if (!touchMode) canvas.requestPointerLock?.(); }
    };
    addEventListener('pointerup', onDrop);

    /** Tab: lets go of the mouse so the slots can be clicked. */
    function setBag(on: boolean) {
      bag = on;
      hud.classList.toggle('ri-bag', on);
      bagTip.hidden = !on;
      if (on) { atkHeld = false; zoom = false; document.exitPointerLock?.(); }
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false, atkFresh = false, jumpFresh = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !inviteEl.hidden || !menuEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); if (k === 'f') atkHeld = false; return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!mapEl.hidden) mapEl.hidden = true;
        else if (bag) setBag(false);
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      keys.add(k);
      if ([' ', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      // 1 to 5 switch slots, on the number row or the number pad, with Shift held or not
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1] ?? (/^[1-5]$/.test(k) ? k : null);
      if (digit) { setSlot(Number(digit) - 1); return; }
      if (k === 'q') setSlot((slot + 1) % SLOTS);
      else if (k === 'e') use();
      else if (k === 'r') reload();
      else if (k === 'g') { if (slots[slot]) send({ t: 'drop', slot }); }
      else if (k === 'f') atkHeld = atkFresh = true;
      else if (k === 'z') zoom = !zoom;
      else if (k === 'm') mapEl.hidden = !mapEl.hidden;
      else if (k === 'tab') setBag(!bag);
      else if (k === ' ') jumpFresh = true;
      if (myDead && (k === ' ' || k === 'arrowright')) nextWatch();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); atkHeld = false; };
    addEventListener('blur', onBlur);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (document.pointerLockElement !== canvas) { setBag(false); canvas.requestPointerLock?.(); return; }
      if (e.button === 0) { atkHeld = atkFresh = true; if (myDead) nextWatch(); }
      if (e.button === 2) zoom = true;
    });
    const onUp = (e: MouseEvent) => { if (touchMode) return; if (e.button === 0) atkHeld = false; if (e.button === 2) zoom = false; };
    addEventListener('mouseup', onUp);
    const look = (dx: number, dy: number, s: number) => { yaw -= dx * s; pitch = Math.max(-1.35, Math.min(1.15, pitch - dy * s)); };
    const onMouse = (e: MouseEvent) => { if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0026 * (view.fov / 70)); };
    addEventListener('mousemove', onMouse);
    let wheelAt = 0;
    const onWheel = (e: WheelEvent) => { if (popOpen() || hud.hidden || Math.abs(e.deltaY) < 2 || now() - wheelAt < 0.07) return; wheelAt = now(); setSlot((slot + (e.deltaY > 0 ? 1 : SLOTS - 1)) % SLOTS); };
    canvas.addEventListener('wheel', onWheel, { passive: true });

    const stickEl = $('.ri-stick'), knob = stickEl.querySelector('i')!;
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
        } else if (t.identifier === lookId) { look(t.clientX - lx0, t.clientY - ly0, 0.0062 * (view.fov / 70)); lx0 = t.clientX; ly0 = t.clientY; }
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
    const hold = (sel: string, on: () => void, off: () => void) => {
      const b = $(sel);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); off(); });
      b.addEventListener('touchcancel', off);
    };
    hold('.ri-tatk', () => { atkHeld = atkFresh = true; if (myDead) nextWatch(); }, () => { atkHeld = false; });
    hold('.ri-tjump', () => { touchJump = jumpFresh = true; }, () => { touchJump = false; });
    hold('.ri-tuse', () => use(), () => {});
    hold('.ri-trel', () => reload(), () => {});
    hold('.ri-tzoom', () => { zoom = !zoom; }, () => {});

    // ---------- actions ----------
    function setSlot(n: number) { if (slot !== n) { slot = n; zoom = false; busy = null; cdUntil = Math.max(cdUntil, now() + 0.15); drawSlots(); sound('tick2'); } }

    /** E: open the chest in front of you, or swap for what's at your feet. */
    function use() {
      if (myDead || phase !== 'fight' || mode !== MODE.foot) return;
      const near = nearThing();
      if (near?.k === 'chest') send({ t: 'open' });
      else if (near) { busy = null; send({ t: 'grab', slot }); }
    }

    function nearThing(): { k: 'chest' } | { k: 'item'; w: number; r: number; swap: boolean } | null {
      if (myDead || mode !== MODE.foot) return null;
      for (let i = 0; i < world.chests.length; i++) {
        if (openChests.has(i)) continue;
        const [x, y, z] = world.chests[i];
        if (Math.hypot(x - body.x, z - body.z) < 2.4 && Math.abs(y - body.y) < 1.7) return { k: 'chest' };
      }
      let best: number[] | null = null, bd = 2.1;
      for (const l of loot.values()) {
        if (l[1] !== LOOT.weapon) continue;
        const d = Math.hypot(l[5] / 100 - body.x, l[7] / 100 - body.z);
        if (d < bd && Math.abs(l[6] / 100 - body.y) < 1.6) { bd = d; best = l; }
      }
      return best ? { k: 'item', w: best[2], r: best[3], swap: !slots.includes(null) } : null;
    }

    function reload() {
      const it = slots[slot], wp = held();
      if (!it || busy || !wp.mag || it.n >= wp.mag || !spare(wp, ammo) || myDead || mode !== MODE.foot) return;
      const t = now();
      busy = { kind: 'reload', slot, from: t, until: t + reloadTime(wp, it.r) };
      sound('reload');
      send({ t: 'reload', slot });
    }

    let lastDry = 0;
    function attack() {
      const t = now(), wp = held(), it = slots[slot];
      if (t < cdUntil || myDead || phase !== 'fight' || myId < 0 || mode !== MODE.foot) return;
      if (busy?.kind === 'heal') return;
      if (!wp.auto && !atkFresh && wp.kind !== 'melee') return;
      atkFresh = false;
      const ox = body.x - Math.cos(yaw) * 0.25, oy = body.y + 1.4, oz = body.z + Math.sin(yaw) * 0.25;
      let dx = Math.sin(yaw), dy = 0, dz = Math.cos(yaw);
      if (wp.kind === 'heal') {
        if ((wp.hp && myHp < HP_MAX) || (wp.shield && myShield < SHIELD_MAX)) busy = { kind: 'heal', slot, from: t, until: t + wp.cd };
        cdUntil = t + 0.4;
        send({ t: 'atk', slot, ox, oy, oz, dx, dy, dz });
        return;
      }
      if (wp.mag) {
        if (!it!.n) { if (spare(wp, ammo)) reload(); else if (t - lastDry > 0.4) { lastDry = t; sound('empty'); send({ t: 'atk', slot, ox, oy, oz, dx, dy, dz }); } return; }
        if (busy) busy = null;
        it!.n--;
      }
      cdUntil = t + wp.cd;
      swing++;
      if (wp.kind !== 'melee') {
        const p = view.aimPoint(myId, touchMode ? 1.1 : 0.42, view.camera.position.distanceTo(view.camera.position.clone().set(body.x, body.y + 1.6, body.z)) * 0.8);
        dx = p.x - ox; dy = p.y - oy; dz = p.z - oz;
      }
      sound(soundOf(it?.w ?? 0));
      send({ t: 'atk', slot, ox, oy, oz, dx, dy, dz });
      if (!wp.auto || t % 0.3 < 0.1) drawSlots();
      if (wp.kind === 'hit') pitch = Math.min(1.15, pitch + Math.min(0.022, wp.dmg * wp.pellets * 0.00022) * (view.fov / 70)); // a little kick
    }

    // who to watch while you're out
    function shown(id: number): ShownP | null {
      for (let i = 0; i < others.length; i += PS) if (others[i] === id) return row(i);
      return null;
    }
    function row(i: number): ShownP | null {
      const r = roster.get(others[i]);
      return r ? {
        id: others[i], me: false, name: r.name, look: r.look, x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100, pitch: others[i + 5] / 100,
        hp: others[i + 6], shield: others[i + 7], weapon: others[i + 8], swing: others[i + 10], dead: !!others[i + 11], mode: others[i + 12],
      } : null;
    }
    function nextWatch() {
      if (!myDead) return;
      const ids: number[] = [];
      for (let i = 0; i < others.length; i += PS) if (!others[i + 11] && others[i] !== myId) ids.push(others[i]);
      watchId = ids.length ? ids[(ids.indexOf(watchId) + 1) % ids.length] : -1;
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, watchYaw = 0, roarAt = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now(), dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const ht = hostTime();
      const ring = ringAt(tsunami, ht);
      if (!hud.hidden) {
        // it rises out of the sea before it starts to move
        view.setTsunami(ring, phase === 'start' || ring.r > 900 ? 0 : ring.i > 0 || ring.closing ? 1 : Math.max(0, 1 - ring.left / 40), phase !== 'start');
        view.setWave(ht < surf[4] + 5 ? surf : null, ht);
      }
      if (hud.hidden || myId < 0) {
        view.setPeople([], dt);
        view.setTsunami({ x: 0, z: 0, r: 212 + Math.sin(t * 0.3) * 6, nx: 0, nz: 0, nr: 0 }, 1, false);
        view.setWave(null, 0);
        view.frame(dt, { x: Math.sin(t * 0.04 + 2) * 60, y: 38, z: Math.cos(t * 0.04 + 2) * 60, yaw: t * 0.04 + 5, pitch: -0.3, dist: 30, side: 0 });
        return;
      }
      const blocked = popOpen();
      let fwd = 0, side = 0, jump = false;
      if (!blocked && !myDead) {
        if (keys.has('w') || keys.has('arrowup')) fwd += 1;
        if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
        // only the mouse turns the camera: the arrow keys walk, like W A S D
        if (keys.has('d') || keys.has('arrowright')) side += 1;
        if (keys.has('a') || keys.has('arrowleft')) side -= 1;
        if (stickId >= 0) { fwd = -stickY; side = stickX; }
        jump = keys.has(' ') || touchJump;
      }
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      let mx = fx * fwd - fz * side, mz = fz * fwd + fx * side;
      const ml = Math.hypot(mx, mz);
      if (ml > 1) { mx /= ml; mz /= ml; }
      if (!myDead) {
        if (mode === MODE.surf) {
          // steer along the wave, and Space for a little hop
          slide += (side * 11 - slide) * Math.min(1, dt * 4);
          off = Math.max(-SURF_WIDE, Math.min(SURF_WIDE, off + slide * dt));
          if (jump && !hop && phase === 'start') { hopV = JUMP; sound('jump'); }
          hopV -= 16 * dt; hop = Math.max(0, hop + hopV * dt); if (!hop) hopV = 0;
          const s = surfer(surf, off, Math.min(ht, surf[4]));
          body.x = s.x; body.y = s.y + hop; body.z = s.z; body.vy = 0;
          if (phase === 'fight') { mode = MODE.fling; body.vy = FLING_UP; hop = hopV = 0; }
        } else if (mode === MODE.fling) {
          mode = fall(world, body, mode, surf[2] + mx * 0.35, surf[3] + mz * 0.35, false, dt);
          if (mode === MODE.glide) sound('pop');
        } else if (mode !== MODE.foot) {
          const was = mode;
          if (jumpFresh && !blocked) mode = chute(world, body, mode);
          mode = fall(world, body, mode, mx, mz, fwd > 0 && pitch < -0.7, dt);
          if (was !== mode) sound(mode === MODE.glide ? 'pop' : mode === MODE.dive ? 'jump' : 'thump');
        } else {
          const sprint = keys.has('shift') && fwd > 0 && !zoom || (stickId >= 0 && fwd > 0.95);
          const sp = PLAYER_SPEED * (sprint ? 1.38 : zoom ? 0.6 : 1) * (t < slowUntil ? 0.45 : 1) * (busy?.kind === 'heal' ? 0.6 : 1);
          if (step(world, body, mx, mz, jump, sp, dt)) sound('boing');
          if (Math.abs(kbx) + Math.abs(kbz) > 0.05) {
            const nx = body.x + kbx * dt, nz = body.z + kbz * dt;
            if (!world.blocked(nx, nz, body.y)) { body.x = nx; body.z = nz; } else kbx = kbz = 0;
            const k = Math.exp(-dt * (body.ground ? 9 : 1.5));
            kbx *= k; kbz *= k;
          }
        }
      }
      jumpFresh = false;
      if (busy && t >= busy.until) busy = null;
      // a quick press right after switching slots still counts
      if (!blocked && (atkHeld || atkFresh)) attack();
      if (!atkHeld && (blocked || t >= cdUntil || cdUntil - t > 0.2)) atkFresh = false;
      // an empty gun reloads by itself
      if (!busy && t > cdUntil + 0.1 && held().mag && slots[slot]!.n === 0) reload();
      if (t - lastSend > 0.05) { lastSend = t; send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch, slot, m: mode }, true); }

      const list: ShownP[] = [];
      let watched: ShownP | null = null;
      for (let i = 0; i < others.length; i += PS) {
        if (others[i] === myId) continue;
        const s = row(i);
        if (!s) continue;
        list.push(s);
        if (s.id === watchId && !s.dead) watched = s;
      }
      const scoped = zoom && !myDead && mode === MODE.foot && held().zoom <= 28;
      const it = slots[slot];
      if (!scoped) list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: body.y, z: body.z, yaw, pitch, hp: myHp, shield: myShield, weapon: it?.w ?? 0, swing, dead: !!myDead, mode });
      if (myDead && !watched) nextWatch();
      view.setPeople(list, dt);
      view.setChests(openChests);
      view.setProjectiles(pr);
      view.fov = zoom && !myDead && mode === MODE.foot ? held().zoom : (mode === MODE.dive || mode === MODE.fling) && !myDead ? 82 : mode === MODE.surf ? 76 : 70;
      crossEl.classList.toggle('scope', scoped);
      crossEl.hidden = mode !== MODE.foot || !!myDead;
      if (watched) {
        let d = watched.yaw - watchYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); watchYaw += d * Math.min(1, dt * 6);
        view.frame(dt, { x: watched.x, y: watched.y, z: watched.z, yaw: watchYaw, pitch: -0.12, dist: watched.mode === MODE.foot ? 4.6 : 9 });
      } else view.frame(dt, { x: body.x, y: body.y, z: body.z, yaw, pitch, dist: mode === MODE.surf || mode === MODE.fling ? 11 : mode !== MODE.foot ? 9 : scoped ? 0.1 : zoom ? 1.7 : 3.5, side: mode === MODE.foot && !scoped ? 0.75 : 0, wave: mode === MODE.surf });

      busyEl.hidden = !busy || !!myDead;
      if (busy) { busyEl.querySelector('b')!.textContent = busy.kind === 'reload' ? 'Reloading…' : `Using ${held().name}…`; busyEl.querySelector<HTMLElement>('i')!.style.width = `${Math.min(100, ((t - busy.from) / (busy.until - busy.from)) * 100)}%`; }
      if (t - lastHud < 0.1) return;
      lastHud = t;
      drawTop(); drawSlots();
      const near = phase === 'fight' ? nearThing() : null, E = `<b>${touchMode ? '✋' : 'E'}</b>`;
      const say = !near ? '' : near.k === 'chest' ? `${E}Open the chest` : `${E}${near.swap ? `Swap ${esc(held().name)} for` : 'Take'} <span style="color:${RARITY[near.r].color}">${WEAPONS[near.w].icon} ${esc(WEAPONS[near.w].name)}</span>`;
      promptEl.hidden = !say;
      if (promptEl.dataset.t !== say) { promptEl.dataset.t = say; promptEl.innerHTML = say; }
      const [shB, hpB] = [lifeEl.children[0], lifeEl.children[1]];
      shB.querySelector<HTMLElement>('i')!.style.width = `${(myShield / SHIELD_MAX) * 100}%`; shB.querySelector('span')!.textContent = `🛡️ ${myShield}`;
      hpB.querySelector<HTMLElement>('i')!.style.width = `${(myHp / HP_MAX) * 100}%`; hpB.querySelector('span')!.textContent = `❤️ ${Math.max(0, myHp)}`;
      lifeEl.classList.toggle('low', myHp < 30);
      const gap = ring.r - Math.hypot(body.x - ring.x, body.z - ring.z), wet = phase === 'fight' && !myDead && mode === MODE.foot && gap < 0;
      el.classList.toggle('in-water', wet);
      if (phase === 'fight' && !myDead && gap < 40 && ring.closing && t > roarAt) { roarAt = t + 1.1; sound(gap < 14 ? 'roar' : 'roarfar'); }
      el.classList.toggle('cold', t < slowUntil);
      if (mode === MODE.foot && !myDead) { const p = world.placeAt(body.x, body.z); if (p && p.name !== lastPlace) { lastPlace = p.name; banner(`${p.icon} ${p.name}`, '', 2); } }
      const next = outEl.querySelector<HTMLElement>('.go');
      if (next) next.hidden = !(host && phase === 'fight' && host.humansIn() === 0);
      if (mapEl.hidden) { const at = watched ?? body; drawMap(mini, at.x, at.z, 150, false); } else drawMap(mapEl.querySelector('canvas')!, 0, 0, EDGE * 2, true);
    }
    raf = requestAnimationFrame(frame);

    // for testing by hand and in scripts
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('ritest')) {
      (window as unknown as { __ri: unknown }).__ri = {
        host: () => host, view, me: () => ({ ...body, mode, yaw, pitch, slot, slots, ammo, hp: myHp, shield: myShield, dead: myDead, phase, myId }),
        go: (x: number, z: number, y?: number, ya = yaw, pi = pitch) => { mode = MODE.foot; yaw = ya; pitch = pi; body = { x, y: y ?? world.floorAt(x, z, 60), z, vy: 0, ground: true }; },
        stop: () => cancelAnimationFrame(raf), frame,
      };
    }

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('royale');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('royale');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      screen.innerHTML = `<div class="ri-card">${title}<p class="ri-spin">Joining…</p></div>`;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
    } else startOrLobby();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      leaveSession();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('blur', onBlur);
      removeEventListener('mouseup', onUp);
      removeEventListener('pointerup', onDrop);
      removeEventListener('mousemove', onMouse);
      removeEventListener('resize', onResize);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;

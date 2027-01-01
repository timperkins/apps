// Battle, from Tim's handwritten page: 20 maps, you join a player to fight, you start with nothing and pick up
// weapons on the ground or in scattered chests (sword, bazooka, flamethrower, crossbow, guns...). Ammo is all the
// same kind: one box is 6 shots for a bazooka or rocket launcher but 60 for the gun. Last one standing wins the
// round, then everyone goes to the next map. You play as your own My Character.
//
// Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby otherwise, codes and
// QR links, Party tickets, Shift+click to host. Bots fill the empty seats.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { aimAt } from '../../hub/mods/aim';
import { advanced, modOn, resetPerks, setSetting } from '../../hub/mods/state';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import { takeBoost } from '../../hub/boosts';
import {
  AMMO_BOX, AMMO_MAX, HP_MAX, Host, maxHpOf, quickness, DIVE_FALL, DIVE_SPEED, GRAPPLE, ROBOT, ROBOT_GUN, LOOT, LS, MAX_PLAYERS, PLAYER_SPEED, PS, SLOTS, W, WEAPONS, shotsOf,
  type Phase, type ToFriend, type ToHost,
} from './sim';
import { MAPS, step, type Body } from './maps';
import { View, type ShownP } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { sound } from './audio';

const GAME_ID = 'battle';
const TITLE = 'Battle';
const NAME_KEY = 'battle-name';
const BOTS_KEY = 'battle-bots';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SHOT_SOUND: Record<string, string> = { fists: 'swing', sword: 'swing', axe: 'swing', pistol: 'pistol', gun: 'gun', shotgun: 'shotgun', sniper: 'sniper', crossbow: 'twang', flamethrower: 'flame', bazooka: 'rocket', rocket: 'rocket' };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="bt">
      <canvas class="bt-canvas"></canvas>
      <div class="bt-hurt"></div>
      <div class="bt-hud" hidden>
        <div class="bt-box bt-hp"><span></span><div class="bt-bar"><i></i></div></div>
        <div class="bt-box bt-top"></div>
        <div class="bt-right"><div class="bt-btns"><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div><div class="bt-feed"></div></div>
        <div class="bt-box bt-team"></div>
        <div class="bt-cross"></div>
        <div class="bt-toasts"></div>
        <div class="bt-banner" hidden></div>
        <div class="bt-out" hidden></div>
        <div class="bt-prompt" hidden></div>
        <div class="bt-ammo bt-box"></div>
        <div class="bt-slots"></div>
        <div class="bt-touch"><div class="bt-stick"><i></i></div><button class="bt-tjump">⤒</button><button class="bt-tuse">✋</button><button class="bt-tswap">🔁</button><button class="bt-tatk">💥</button></div>
        <button class="bt-mb bt-zip" hidden>🪝<small>R</small></button><button class="bt-mb bt-robot" hidden><b>🤖</b><small>X</small></button>
        <button class="bt-try" data-a="mega" hidden>🤖 MEGA BATTLE<small>Giant robots! Tap to start</small></button>
        <div class="bt-hint"></div>
      </div>
      <div class="bt-pop bt-invite" hidden></div>
      <div class="bt-pop bt-menu" hidden></div>
      <div class="bt-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.bt')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.bt-canvas');
    const hud = $('.bt-hud'), screen = $('.bt-screen'), hpEl = $('.bt-hp'), topEl = $('.bt-top'), teamEl = $('.bt-team'), feedEl = $('.bt-feed');
    const toastsEl = $('.bt-toasts'), bannerEl = $('.bt-banner'), outEl = $('.bt-out'), slotsEl = $('.bt-slots'), hintEl = $('.bt-hint'), hurtEl = $('.bt-hurt');
    const promptEl = $('.bt-prompt'), ammoEl = $('.bt-ammo'), inviteEl = $('.bt-invite'), menuEl = $('.bt-menu'), crossEl = $('.bt-cross');
    const zipBtn = $<HTMLButtonElement>('.bt-zip'), robotBtn = $<HTMLButtonElement>('.bt-robot'), tryBtn = $('.bt-try');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas, touchMode);
    const stopAim = aimAt(() => view.aimPoints());
    view.setMap(Math.floor(Math.random() * MAPS.length));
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
    let others: number[] = [], pr: number[] = [], ls: number[] = [];
    const openChests = new Set<number>();
    const weaponOf = new Map<number, number>();
    let phase: Phase = 'start', map = -1, endAt = 0, round = 0, ring: [number, number, number, number] = [1e9, 1e9, 100, 5], aliveN = 0, winner = '';
    let slots: number[] = [], ammo = 0, kills = 0, lastKills = 0, shownHp = NaN;
    let myHp = HP_MAX, myDead = 0, watchId = -1;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));

    let body: Body = { x: 0, y: 0, z: 0, vy: 0, ground: true };
    let yaw = 0, pitch = -0.1, slot = 0, cdUntil = 0, swing = 0, zoom = false;
    let kbx = 0, kbz = 0;
    // MEGA BATTLE: skydiving in, the grapple, and the giant robot
    let mega = false, power = 0, diving = false, robotHp = 0, robotUntil = 0, rocketsAt = 0;
    let zip: { x: number; y: number; z: number; until: number } | null = null, zipAt = 0;

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Fighter ${Math.floor(Math.random() * 900 + 100)}`;
    let botFill = Math.max(0, Math.min(11, Number(localStorage.getItem(BOTS_KEY) ?? 6)));

    const myWeapon = () => slots[slot] ?? W.fists;
    const inHand = () => (robotHp > 0 ? ROBOT_GUN : WEAPONS[myWeapon()]);

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': {
          const was = phase, wasRound = round;
          phase = m.phase; endAt = m.endAt; ring = m.ring; aliveN = m.alive; winner = m.winner; mega = !!m.mega;
          if (m.map !== map) { map = m.map; view.setMap(map); }
          round = m.round;
          if (phase === 'start' && (was !== 'start' || wasRound !== round)) {
            const d = MAPS[map];
            banner(mega ? `🤖 MEGA ${d.name}` : `${d.icon} ${d.name}`, mega ? 'Skydive in, swing on your 🪝 and call your giant robot!' : d.about);
            bannerEl.hidden = false;
            outEl.hidden = true;
            watchId = -1;
            kills = lastKills = 0;
            for (const b of ['gun', 'ammo']) if (takeBoost(b)) send({ t: 'boost', b });
          }
          if (phase === 'fight' && was === 'start') { banner('FIGHT!', 'Grab a weapon!'); sound('go'); }
          drawTop();
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, look, bot] of m.ps) roster.set(id, { name, look, bot: !!bot });
          drawTeam();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps; pr = m.pr;
          view.setRobots(m.rb ?? []);
          {
            const at = (m.rb ?? []).findIndex((v, i) => i % 2 === 0 && v === myId);
            const had = robotHp;
            robotHp = at < 0 ? 0 : m.rb![at + 1];
            if (robotHp > 0 && had <= 0) { robotUntil = now() + ROBOT.secs; rocketsAt = now() + 0.8; zoom = false; zip = null; banner('🤖 GIANT ROBOT!', touchMode ? 'Hold 💥 to shoot, tap 🚀 for rockets' : 'Hold click to shoot, X for rockets'); sound('giant'); }
          }
          for (let i = 0; i < m.ps.length; i += PS) {
            weaponOf.set(m.ps[i], m.ps[i + 7]);
            if (m.ps[i] !== myId) continue;
            const hp = m.ps[i + 6];
            if (hp < myHp && !myDead) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 60); }
            myHp = hp;
            myDead = m.ps[i + 9];
          }
          break;
        }
        case 'loot': ls = m.ls; break;
        case 'chests': openChests.clear(); for (const i of m.open) openChests.add(i); break;
        case 'me': {
          const had = slots.length;
          if (m.ammo > ammo || m.slots.length > slots.length) sound('pick');
          slots = m.slots; ammo = m.ammo;
          if ((m.power ?? 0) >= 100 && power < 100) { toast(`Your giant robot is ready! ${touchMode ? 'Tap 🤖' : 'Press X'}`); sound('chest'); }
          power = m.power ?? 0;
          if (!had && slots.length) slot = 0;
          if (m.kills > kills) { recordStat(GAME_ID, 'Knockouts', m.kills - Math.max(kills, lastKills)); lastKills = m.kills; recordBest(GAME_ID, 'Most knockouts in a round', m.kills); }
          kills = m.kills;
          drawSlots();
          break;
        }
        case 'tp': body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: true }; kbx = kbz = 0; zip = null; yaw = Math.atan2(-m.x, -m.z); diving = m.y > 30; pitch = diving ? -0.75 : -0.1; break;
        case 'kb': body.vy = Math.max(body.vy, m.vy); body.ground = false; kbx += m.vx; kbz += m.vz; break;
        case 'fx': {
          const near = Math.hypot(m.x - body.x, m.z - body.z) < 30;
          if (m.k === 'boom') { view.boom(m.x, m.y, m.z, m.r ?? 4); sound('boom'); }
          else if (m.k === 'hit') {
            view.puff(m.x, m.y, m.z, 0xffffff, 1.5, 0.08);
            view.text(m.x, m.y + 0.7, m.z, `${m.r}`, m.c === myId ? '#ff6a5a' : '#ffdd55');
            if (m.c === myId) sound('hurt'); else if (near) sound('whack');
          } else if (m.k === 'shot' && m.a) {
            const from = m.c !== undefined && m.c !== myId ? view.handPos(m.c) : null;
            view.shot(from ?? [m.x, m.y, m.z], m.a, WEAPONS[weaponOf.get(m.c ?? -1) ?? 0]?.id === 'sniper' ? 0xa0e0ff : 0xffe08a);
            if (m.c !== myId && near) sound(SHOT_SOUND[WEAPONS[weaponOf.get(m.c ?? -1) ?? 0]?.id ?? 'gun'] ?? 'gun');
          } else if (m.k === 'open') { view.sparkle(m.x, m.y, m.z); if (near) sound('chest'); }
          else if (m.k === 'pick') view.sparkle(m.x, m.y, m.z, 0xffffff, 5);
          else if (m.k === 'ko') { for (let i = 0; i < 18; i++) view.puff(m.x, m.y + 0.9, m.z, i % 2 ? 0xffffff : 0xffd45a, 3, 0.1); if (m.c === myId) sound('ko'); }
          else if (m.k === 'zip' && m.a) { if (m.c !== myId) { view.rope(m.c ?? -1, m.a, 0.7); if (near) sound('twang'); } }
          else if (m.k === 'call') { view.beacon(m.x, m.y, m.z); if (near) sound('bell'); }
          else if (m.k === 'swing' && m.c !== myId && near) sound('swing');
          break;
        }
        case 'msg': toast(m.text); break;
        case 'feed': feed(m.text); break;
        case 'out': {
          outEl.hidden = false;
          outEl.innerHTML = `Knocked out${m.by ? ` by ${esc(m.by)}` : ''}!<small>You placed #${m.place}. Watching until the next round…</small><button data-a="watch">👀 Watch someone else</button>`;
          recordStat(GAME_ID, 'Rounds played');
          break;
        }
        case 'over': {
          const me = m.id === myId;
          banner(me ? '🏆 YOU WIN!' : m.winner ? `🏆 ${m.winner} wins!` : 'Nobody wins!', 'Next map in a few seconds…');
          sound(me ? 'win' : 'lose');
          if (me) { recordStat(GAME_ID, 'Wins'); recordStat(GAME_ID, 'Rounds played'); }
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

    async function startHosting(big = advanced()) {
      leaveSession();
      resetPerks();
      host = new Host();
      host.botFill = botFill;
      host.mega = big;
      host.newRound(host.map);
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
        console.warn('Battle: could not open the game to friends', err);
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
      keyToId.clear(); idToSend.clear(); roster.clear(); openChests.clear(); weaponOf.clear();
      others = []; pr = []; ls = []; code = ''; myId = -1; clockOffset = null;
      phase = 'start'; myDead = 0; slots = []; ammo = 0; slot = 0; round = 0;
      mega = diving = false; power = robotHp = 0; zip = null;
    }

    /** The MEGA BATTLE button: turns on Advanced and starts a mega round, in the game you're already hosting if there is one. */
    function goMega() {
      setSetting('advanced', true);
      if (host) { host.mega = true; host.round = 1; host.newRound(host.map); flush(); }
      else void startHosting(true);
    }
    const megaBtn = (attr: string) => `<button class="bt-go bt-megago" ${attr}>🤖 MEGA BATTLE<small>Skydive in, swing on a grapple, drive a giant robot</small></button>`;

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    const title = `<h1>BATTLE<small>LAST ONE STANDING</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="bt-card bt-lobby">${title}
        <label class="bt-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        ${megaBtn('data-l="mega"')}
        <button class="bt-go" data-l="host">Host a game<small>Friends can join you, bots fill the rest</small></button>
        <button class="bt-ghost" data-l="auto">Join any game</button>
        <div class="bt-join"><input class="bt-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="bt-online"><b>Online games</b><div class="bt-online-list">Looking…</div></div>
        <p class="bt-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="bt-tip">Tip: hold Shift when you click the game to host right away.</p>
        <button class="bt-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.bt-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.bt-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.bt-name input')!;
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
        else if (a === 'mega') { busy = true; goMega(); }
        else if (a === 'auto') { busy = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.bt-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.bt-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.bt-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="bt-card">${title}<p class="bt-spin">Looking for a battle to join…</p>
        ${megaBtn('data-a="mega-now"')}
        <button class="bt-ghost" data-a="host-now">Host my own game</button><button class="bt-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="mega-now"]')!.onclick = (e) => { e.stopPropagation(); cancelled = true; goMega(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.bt-spin')!.textContent = `Joining ${g.name}’s battle…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Battle: could not look for games', err); }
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
        ? 'Left: move · drag right: look · 💥 attack · ✋ open chest / swap · 🔁 next weapon'
        : 'Click to look around · click attack · 1-5 weapons · E open chest / swap · G drop · right-click zoom · Space jump';
      setTimeout(() => { hintEl.textContent = ''; }, 15000);
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'bt-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 3500);
      setTimeout(() => t.remove(), 4000);
    }
    function feed(text: string) {
      const t = document.createElement('div');
      t.textContent = text;
      feedEl.prepend(t);
      while (feedEl.children.length > 5) feedEl.lastElementChild!.remove();
      setTimeout(() => t.remove(), 7000);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 3500);
    }

    const ringNow = () => {
      const t = hostTime();
      const [a, b, r0, r1] = ring;
      return t < a ? r0 : t > b ? r1 : r0 + (r1 - r0) * ((t - a) / (b - a));
    };

    let lastCount = 0;
    function drawTop() {
      const t = hostTime();
      const d = map >= 0 ? MAPS[map] : null;
      let html: string;
      if (phase === 'start') {
        const left = Math.max(0, Math.ceil(endAt - t));
        html = `${d ? `${d.icon} ${esc(d.name)}` : 'Battle'}<small>Starting in ${left}…</small>`;
        if (left !== lastCount && left > 0 && left <= 3) sound('tick');
        lastCount = left;
      } else if (phase === 'fight') {
        const storm = ring[0] - t;
        html = `👥 ${aliveN} left<small>${storm > 0 ? `🌪️ Storm in ${clock(storm)}` : t < ring[1] ? '🌪️ The storm is closing in!' : '🌪️ Stay in the circle!'}</small>`;
      } else html = `${winner ? `🏆 ${esc(winner)}` : 'Round over'}<small>Next map in ${Math.max(0, Math.ceil(endAt - t))}s</small>`;
      if (topEl.innerHTML !== html) topEl.innerHTML = html;
    }

    function drawTeam() {
      const out = new Set<number>();
      for (let i = 0; i < others.length; i += PS) if (others[i + 9]) out.add(others[i]);
      const html = [...roster].map(([id, r]) => `<div class="${out.has(id) ? 'dead' : ''}">${id === 0 ? '👑' : r.bot ? '🤖' : '👤'} ${esc(r.name.replace(' 🤖', ''))}${id === myId ? ' (you)' : ''}</div>`).join('')
        + (code ? `<div class="bt-code-tag">${host ? 'Hosting' : 'Code'} ${esc(code)}</div>` : host ? '<div class="bt-code-tag">Offline</div>' : '');
      if (teamEl.innerHTML !== html) teamEl.innerHTML = html;
    }

    function drawSlots() {
      if (slot >= SLOTS) slot = 0;
      let html = '';
      for (let i = 0; i < SLOTS; i++) {
        const wi = slots[i];
        const wp = wi !== undefined ? WEAPONS[wi] : null;
        const shots = wp && wp.perBox ? shotsOf(wp, ammo) : -1;
        html += `<button class="bt-slot${i === slot ? ' on' : ''}${wp ? '' : ' empty'}${shots === 0 ? ' dry' : ''}" data-slot="${i}"><b>${i + 1}</b>${wp ? wp.icon : '✊'}<small>${wp ? esc(wp.name) : 'Fists'}</small>${shots >= 0 ? `<em>${shots}</em>` : ''}</button>`;
      }
      if (slotsEl.innerHTML !== html) slotsEl.innerHTML = html;
      const wp = WEAPONS[myWeapon()];
      const boxes = ammo / AMMO_BOX;
      const amHtml = `📦 ${boxes % 1 ? boxes.toFixed(1) : boxes} / ${AMMO_MAX / AMMO_BOX}<small>${wp.perBox ? `${esc(wp.name)}: ${shotsOf(wp, ammo)} shots (${wp.perBox} a box)` : `${esc(wp.name)}: no ammo needed`}</small>`;
      if (ammoEl.innerHTML !== amHtml) ammoEl.innerHTML = amHtml;
      crossEl.classList.toggle('melee', wp.kind === 'melee');
    }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?battle=${code}#battle`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="bt-card"><h2>Join my Battle!</h2><img class="bt-qr" alt="QR code"><p>Scan it, or open Battle and type the code: <b class="bt-code">${esc(code)}</b></p><button class="bt-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.bt-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.bt-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      const next = host?.nextMap ?? -1;
      menuEl.innerHTML = `<div class="bt-card bt-menucard"><h2>⚔️ Battle</h2>
        <label class="bt-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="bt-go" data-a="close-menu">Keep playing</button>
        ${host?.mega ? '<button class="bt-ghost" data-a="mega-off">Go back to normal Battle</button>' : megaBtn('data-a="mega"')}
        ${host ? `<div class="bt-set"><b>🤖 Bots</b><span>Fill up to <button data-a="bots-" class="bt-mini">−</button> <b>${botFill}</b> <button data-a="bots+" class="bt-mini">+</button> fighters</span><small>Changes at the next round.</small></div>
        <div class="bt-set"><b>🗺️ Next map</b><div class="bt-maps"><button data-map="-1" class="${next < 0 ? 'on' : ''}">🎲 Random</button>${MAPS.map((d, i) => `<button data-map="${i}" class="${next === i ? 'on' : ''}">${d.icon} ${esc(d.name)}</button>`).join('')}</div>
        <button class="bt-ghost" data-a="next-now">Go to the next map now</button></div>` : ''}
        <button class="bt-ghost" data-a="invite">📱 Invite friends</button>
        ${friend ? '<button class="bt-ghost" data-a="host-own">Host my own game</button>' : '<button class="bt-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="bt-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="bt-join"><input class="bt-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <button class="bt-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.bt-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-slot],[data-map]');
      if (!b) return;
      if (b.dataset.slot) { setSlot(Number(b.dataset.slot)); return; }
      if (b.dataset.map !== undefined) { if (host) { host.nextMap = Number(b.dataset.map); showMenu(); } return; }
      const a = b.dataset.a;
      if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'watch') nextWatch();
      else if (a === 'mega') { menuEl.hidden = true; goMega(); }
      else if (a === 'mega-off') { menuEl.hidden = true; if (host) { host.mega = false; host.newRound(host.map); flush(); } }
      else if (a === 'bots-' || a === 'bots+') {
        botFill = Math.max(0, Math.min(11, botFill + (a === 'bots+' ? 1 : -1)));
        localStorage.setItem(BOTS_KEY, String(botFill));
        if (host) host.botFill = botFill;
        showMenu();
      } else if (a === 'next-now') {
        if (host) { const m = host.nextMap >= 0 ? host.nextMap : Math.floor(Math.random() * MAPS.length); host.nextMap = -1; host.round++; host.newRound(m); flush(); }
        menuEl.hidden = true;
      }
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.bt-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !inviteEl.hidden || !menuEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      keys.add(k);
      if (k >= '1' && k <= '5') setSlot(Number(k) - 1);
      else if (k === 'q') setSlot((slot + 1) % SLOTS);
      else if (k === 'e') use();
      else if (k === 'g') { if (slots[slot] !== undefined) send({ t: 'drop', slot }); }
      else if (k === 'f') attack();
      else if (k === 'z') zoom = !zoom;
      else if (k === 'r') grapple();
      else if (k === 'x') robot();
      if (myDead && (k === ' ' || k === 'arrowright')) nextWatch();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) { atkHeld = true; if (myDead) nextWatch(); }
      if (e.button === 2) zoom = true;
    });
    const onUp = (e: MouseEvent) => { if (touchMode) return; if (e.button === 0) atkHeld = false; if (e.button === 2) zoom = false; };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      const s = zoom ? 0.0011 : 0.0026;
      yaw -= e.movementX * s;
      pitch = Math.max(-1.2, Math.min(1.0, pitch - e.movementY * s));
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => { if (!popOpen()) setSlot((slot + (e.deltaY > 0 ? 1 : SLOTS - 1)) % SLOTS); }, { passive: true });

    const stickEl = $('.bt-stick'), knob = stickEl.querySelector('i')!;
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
          pitch = Math.max(-1.2, Math.min(1.0, pitch - (t.clientY - ly0) * 0.006));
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
    const hold = (sel: string, on: () => void, off: () => void) => {
      const b = $(sel);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); off(); });
      b.addEventListener('touchcancel', off);
    };
    hold('.bt-tatk', () => { atkHeld = true; if (myDead) nextWatch(); }, () => { atkHeld = false; });
    hold('.bt-tjump', () => { touchJump = true; }, () => { touchJump = false; });
    hold('.bt-tuse', () => use(), () => {});
    hold('.bt-zip', () => grapple(), () => {});
    hold('.bt-robot', () => robot(), () => {});
    zipBtn.onclick = () => grapple();
    robotBtn.onclick = () => robot();
    hold('.bt-tswap', () => setSlot((slot + 1) % SLOTS), () => {});

    // ---------- actions ----------
    function setSlot(n: number) { if (slot !== n) { slot = n; zoom = false; drawSlots(); } }

    /** E: open the chest in front of you, or swap for the weapon at your feet. */
    function use() {
      if (myDead || myId < 0 || phase !== 'fight') return;
      const near = nearThing();
      if (near === 'chest') send({ t: 'open' });
      else if (near === 'swap') send({ t: 'grab', slot });
    }

    function nearThing(): 'chest' | 'swap' | null {
      const w = view.world;
      if (!w || myDead) return null;
      for (let i = 0; i < w.chests.length; i++) {
        if (openChests.has(i)) continue;
        const [x, y, z] = w.chests[i];
        if (Math.hypot(x - body.x, z - body.z) < 2.2 && Math.abs(y - body.y) < 1.6) return 'chest';
      }
      if (slots.length >= SLOTS) for (let i = 0; i < ls.length; i += LS) {
        if (ls[i + 1] !== LOOT.weapon || slots.includes(ls[i + 2])) continue;
        if (Math.hypot(ls[i + 3] / 100 - body.x, ls[i + 5] / 100 - body.z) < 1.9) return 'swap';
      }
      return null;
    }

    /** Shoots a rope at whatever is in the middle of the screen and pulls you there. */
    function grapple() {
      const t = now();
      if (!mega || myDead || phase !== 'fight' || diving || robotHp !== 0 || !view.world) return;
      if (zip) { zip = null; body.vy = Math.max(body.vy, 6); return; }
      if (t < zipAt) return;
      const o = view.camera.position, p = view.aimWall();
      if (!p || p.distanceTo(o) > GRAPPLE.range) { sound('empty'); zipAt = t + 0.3; return; }
      zipAt = t + GRAPPLE.cd;
      zip = { x: p.x, y: p.y, z: p.z, until: t + 2.2 };
      body.ground = false;
      sound('twang');
      send({ t: 'zip', x: p.x, y: p.y, z: p.z });
    }

    /** Calls the robot when the meter is full. Inside it: rockets. */
    function robot() {
      if (!mega || myDead || phase !== 'fight' || diving) return;
      const t = now();
      if (robotHp > 0) { if (t < rocketsAt) return; rocketsAt = t + ROBOT.rocketCd; sound('rocket'); }
      else if (power < 100 || robotHp < 0) { if (robotHp === 0) toast(`Your robot is ${power}% ready. Hit people to fill it faster!`); return; }
      const p = view.aimPoint(myId);
      send({ t: 'robot', dx: p.x - body.x, dy: p.y - body.y - 3.75, dz: p.z - body.z });
    }

    /** The grapple's pull: straight to the spot, then a hop at the end so you land on top of things. */
    function pull(w: NonNullable<typeof view.world>, dt: number) {
      if (!zip) return;
      const dx = zip.x - body.x, dy = zip.y - (body.y + 1), dz = zip.z - body.z, d = Math.hypot(dx, dy, dz);
      const go = Math.min(d, GRAPPLE.speed * dt), nx = body.x + (dx / d) * go, nz = body.z + (dz / d) * go;
      body.ground = false;
      const stuck = w.blocked(nx, nz, body.y);
      if (!stuck) { body.x = nx; body.z = nz; }
      const up = (dy / d) * go;
      if (!(up > 0 && w.ceiling(body.x, body.z, body.y + up))) body.y = Math.max(body.y + up, w.floorAt(body.x, body.z, body.y));
      body.vy = 0;
      if (d < 1.3 || now() > zip.until || (stuck && Math.abs(dy) < 0.6)) {
        kbx += (dx / d) * 5; kbz += (dz / d) * 5;
        body.vy = 8.5;
        zip = null;
      }
    }

    let lastDry = 0;
    function attack() {
      const t = now();
      if (t < cdUntil || myDead || phase !== 'fight' || myId < 0) return;
      if (robotHp < 0) return;
      const wp = inHand();
      if (wp.perBox && shotsOf(wp, ammo) <= 0) {
        if (t - lastDry > 0.4) { lastDry = t; sound('empty'); }
        if (!wp.auto) cdUntil = t + 0.25;
        return;
      }
      cdUntil = t + wp.cd * (host ? quickness(myId) : 1);
      swing++;
      const ox = body.x - Math.cos(yaw) * 0.25, oy = body.y + (robotHp > 0 ? ROBOT.gun : 1.45), oz = body.z + Math.sin(yaw) * 0.25;
      let dx = Math.sin(yaw), dy = 0, dz = Math.cos(yaw);
      if (wp.kind !== 'melee') {
        const p = view.aimPoint(myId);
        dx = p.x - ox; dy = p.y - oy; dz = p.z - oz;
      }
      sound(SHOT_SOUND[wp.id] ?? 'gun');
      send({ t: 'atk', slot, ox, oy, oz, dx, dy, dz });
    }

    // who to watch while you're out
    function nextWatch() {
      if (!myDead) return;
      const ids: number[] = [];
      for (let i = 0; i < others.length; i += PS) if (!others[i + 9] && others[i] !== myId) ids.push(others[i]);
      if (!ids.length) { watchId = -1; return; }
      const at = ids.indexOf(watchId);
      watchId = ids[(at + 1) % ids.length];
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const w = view.world;
      if (!hud.hidden && myId >= 0 && w) {
        const blocked = popOpen();
        let fwd = 0, side = 0, jump = false;
        const frozen = phase === 'start' || !!myDead;
        if (!blocked && !frozen) {
          if (keys.has('w') || keys.has('arrowup')) fwd += 1;
          if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
          // only the mouse turns the camera: the arrow keys walk, like W A S D
          if (keys.has('d') || keys.has('arrowright')) side += 1;
          if (keys.has('a') || keys.has('arrowleft')) side -= 1;
          if (stickId >= 0) { fwd = -stickY; side = stickX; }
          jump = keys.has(' ') || touchJump;
        }
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
        let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        const sprint = keys.has('shift') && fwd > 0 && !zoom;
        if (!myDead && phase !== 'start') {
          if (zip) pull(w, dt);
          else {
            const hop = robotHp > 0 && jump && body.ground;
            step(w, body, mx, mz, jump, diving ? DIVE_SPEED : PLAYER_SPEED * (robotHp > 0 ? ROBOT.speed : 1) * (sprint ? 1.4 : zoom ? 0.6 : 1), dt, modOn('moon') && !diving);
            if (hop) body.vy = ROBOT.hop;
          }
          if (diving) {
            body.vy = Math.max(-DIVE_FALL, body.vy);
            if (body.ground) { diving = false; if (pitch < -0.3) pitch = -0.1; sound('whack'); for (let i = 0; i < 10; i++) view.puff(body.x, body.y + 0.2, body.z, 0xffffff, 3, 0.12); }
          }
          // blast pushes slide off quickly
          if (Math.abs(kbx) + Math.abs(kbz) > 0.05) {
            const nx = body.x + kbx * dt, nz = body.z + kbz * dt;
            if (!w.blocked(nx, nz, body.y)) { body.x = nx; body.z = nz; } else kbx = kbz = 0;
            const k = Math.exp(-dt * (body.ground ? 9 : 1.5));
            kbx *= k; kbz *= k;
          }
        }
        if (!blocked && atkHeld) attack();
        if (t - lastSend > 0.05) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch, slot }, true);
        }
        // everyone to draw
        const list: ShownP[] = [];
        let watched: ShownP | null = null;
        for (let i = 0; i < others.length; i += PS) {
          const id = others[i];
          if (id === myId) continue;
          const r = roster.get(id);
          if (!r) continue;
          const s: ShownP = {
            id, me: false, name: r.name, look: r.look, x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100, pitch: others[i + 5] / 100,
            hp: others[i + 6], weapon: others[i + 7], swing: others[i + 8], dead: !!others[i + 9],
          };
          list.push(s);
          if (id === watchId && !s.dead) watched = s;
        }
        list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: body.y, z: body.z, yaw, pitch, hp: myHp, weapon: myWeapon(), swing, dead: !!myDead });
        if (myDead && !watched) { nextWatch(); }
        view.setPeople(list, dt);
        if (zip) view.rope(myId, [zip.x, zip.y, zip.z], 0.05);
        view.setLoot(ls);
        view.setChests(openChests);
        view.setProjectiles(pr);
        view.setStorm(ringNow());
        const sniper = WEAPONS[myWeapon()].id === 'sniper';
        view.fov = zoom && !myDead ? (sniper ? 22 : 45) : 68;
        crossEl.classList.toggle('zoom', zoom && sniper && !myDead);
        if (watched) view.frame(dt, { x: watched.x, y: watched.y, z: watched.z, yaw: watched.yaw, pitch: watched.pitch * 0.5, dist: 4.2 });
        else {
          const big = robotHp > 0;
          view.frame(dt, { x: body.x, y: body.y + (big ? 2.6 : 0), z: body.z, yaw, pitch, dist: big ? 7.5 : diving ? 6 : zoom ? 1.6 : 3.3 });
        }
        // the HUD
        if (t - lastHud > 0.2) {
          lastHud = t;
          drawTop(); drawTeam(); drawSlots();
          const near = phase === 'fight' ? nearThing() : null;
          promptEl.hidden = !near;
          if (near) promptEl.textContent = near === 'chest' ? `${touchMode ? '✋' : 'E'} Open the chest` : `${touchMode ? '✋' : 'E'} Swap your ${WEAPONS[myWeapon()].name} for this`;
          if (myDead && watched) outEl.dataset.watch = watched.name;
        }
        const inBot = robotHp > 0;
        zipBtn.hidden = !mega || inBot || !!myDead;
        robotBtn.hidden = !mega || !!myDead;
        tryBtn.hidden = !host || host.mega || !(phase === 'start' || myDead);
        if (mega) {
          zipBtn.classList.toggle('wait', t < zipAt);
          const ready = inBot ? 1 - Math.max(0, rocketsAt - t) / ROBOT.rocketCd : power / 100;
          robotBtn.style.setProperty('--p', `${Math.round(ready * 100)}%`);
          robotBtn.classList.toggle('ready', ready >= 1);
          const ic = inBot ? '🚀' : '🤖', b = robotBtn.firstElementChild!;
          if (b.textContent !== ic) b.textContent = ic;
        }
        el.classList.toggle('in-robot', inBot);
        if (inBot) {
          shownHp = NaN;
          hpEl.querySelector<HTMLElement>('i')!.style.width = `${(robotHp / ROBOT.hp) * 100}%`;
          hpEl.querySelector('span')!.textContent = `🤖 ${robotHp} · ${Math.max(0, Math.ceil(robotUntil - t))}s left`;
          hpEl.classList.remove('low');
        } else if (myHp !== shownHp) {
          shownHp = myHp;
          hpEl.querySelector<HTMLElement>('i')!.style.width = `${Math.max(0, Math.min(1, myHp / maxHpOf(host ? myId : 1)) * 100)}%`;
          hpEl.querySelector('span')!.textContent = `❤️ ${Math.max(0, myHp)} / ${maxHpOf(host ? myId : 1)}`;
          hpEl.classList.toggle('low', myHp < 30);
        }
        const outside = phase === 'fight' && !myDead && Math.hypot(body.x, body.z) > ringNow();
        el.classList.toggle('in-storm', outside);
      } else {
        view.setPeople([], dt);
        const r = (view.world?.half ?? 30) * 0.8;
        view.frame(dt, { x: Math.sin(t * 0.08) * r, y: 4, z: Math.cos(t * 0.08) * r, yaw: t * 0.08 + Math.PI, pitch: -0.3, dist: 8 });
      }
    }
    raf = requestAnimationFrame(frame);

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('battle');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('battle');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
      screen.innerHTML = `<div class="bt-card">${title}<p class="bt-spin">Joining…</p></div>`;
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
      stopAim();
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;

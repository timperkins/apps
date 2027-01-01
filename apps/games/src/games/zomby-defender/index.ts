// Zomby Defender Calvin's Edition, from Calvin's handwritten page: a blocky mining world where YOU are the mob. Waves
// of players come to smash the Mob Heart; defend it with your own mob's attack and special. Mine trees for apples to
// eat and heal, mine gem ore for gems to buy upgrades, and mine power ore for power-ups (speed, strength, a shield,
// or a blaster). Big players come from wave 3, and every 5th wave brings a boss with 100x health: a Giant Head or a
// pair of Stompy Shoes. Real people can join with a code, a QR code or the online list, and play as a mob or as one
// of the players (even a boss).
//
// Tim's rule for multiplayer games (the ⚙️ Settings default): opening it joins an online game with room, or hosts one
// with bots filling in. With "Lobby" picked, it shows a lobby instead.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { aimAt } from '../../hub/mods/aim';
import { modOn, resetPerks } from '../../hub/mods/state';
import { autoJoinOn } from '../../hub/joinmode';
import { onBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import {
  ARMOR_COST, BL, BLOCK_HITS, DEN_Y, HEART, Host, JUMP, K, KINDS, MAX_LEVEL, MAX_PLAYERS, MINE_CD, MINE_REACH, MOB_KINDS, PLAYER_KINDS, POWERS,
  SNAP_FIELDS, UPGRADES, UP_COST, World, abilCdOf, blinkSpot, idx, lookFor, maxHpOf, newBody, rayBlock, speedOf, step,
  type Body, type Phase, type ToFriend, type ToHost,
} from './sim';
import { View, blockColor, type Shown } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { sound } from './audio';

const GAME_ID = 'zomby-defender';
const TITLE = 'Zomby Defender Calvin’s Edition';
const NAME_KEY = 'zomby-defender-name';
const KIND_KEY = 'zomby-defender-kind';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="zd">
      <canvas class="zd-canvas"></canvas>
      <div class="zd-hud" hidden>
        <div class="zd-top">
          <div class="zd-status"></div>
          <div class="zd-btns"><button data-a="pick">🎭</button><button data-a="shop">🛒</button><button data-a="invite">📱</button><button data-a="menu">☰</button></div>
        </div>
        <div class="zd-heart"><b>💜 Mob Heart</b><div class="zd-meter"><i></i></div><span></span></div>
        <div class="zd-boss" hidden><b></b><div class="zd-meter"><i></i></div></div>
        <div class="zd-toasts"></div>
        <div class="zd-banner" hidden></div>
        <div class="zd-cross">+</div>
        <div class="zd-ko" hidden></div>
        <div class="zd-pows"></div>
        <div class="zd-me">
          <div class="zd-hp"><i></i><span></span></div>
          <div class="zd-row"><span class="zd-gems"></span><button class="zd-eat" data-a="eat"></button><button class="zd-abil" data-a="abil"><i></i><span></span></button></div>
        </div>
        <div class="zd-touch"><div class="zd-stick"><i></i></div><button class="zd-tjump">⤒</button><button class="zd-tmine">⛏️</button><button class="zd-tatk">💥</button></div>
        <div class="zd-hint"></div>
      </div>
      <div class="zd-pop zd-pick" hidden></div>
      <div class="zd-pop zd-shop" hidden></div>
      <div class="zd-pop zd-invite" hidden></div>
      <div class="zd-pop zd-menu" hidden></div>
      <div class="zd-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.zd')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.zd-canvas');
    const hud = $('.zd-hud'), screen = $('.zd-screen'), statusEl = $('.zd-status'), heartEl = $('.zd-heart'), bossEl = $('.zd-boss');
    const toastsEl = $('.zd-toasts'), bannerEl = $('.zd-banner'), koEl = $('.zd-ko'), powsEl = $('.zd-pows');
    const hpEl = $('.zd-hp'), gemsEl = $('.zd-gems'), eatEl = $('.zd-eat'), abilEl = $('.zd-abil'), hintEl = $('.zd-hint');
    const pickEl = $('.zd-pick'), shopEl = $('.zd-shop'), inviteEl = $('.zd-invite'), menuEl = $('.zd-menu');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas);
    const stopAim = aimAt(() => view.aimPoints(KINDS[myKind].team));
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
    let world = new World(1);

    // ---------- what this screen knows ----------
    const roster = new Map<number, { name: string; bot: boolean; team: number; look: Character | null }>();
    let others: number[] = [];
    let projs: number[] = [];
    let phase: Phase = 'rest', wave = 0, endAt = 0, heart = 1, heartMax = 1, left = 0, boss: number[] = [], best = 0, armor = 0;
    let myKind: number = K.groaner, gems = 0, apples = 0, up = [0, 0, 0, 0, 0], pow = [0, 0, 0, 0], sprintLeft = 0, abilReady = 0, powAt = 0;
    let myHp = 100, myMax = 100, myDead = false, deadUntil = 0;
    let picked = false;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    const powLeft = (i: number) => Math.max(0, pow[i] - (now() - powAt));

    let body: Body = newBody(0.5, DEN_Y, 3, myKind);
    let yaw = Math.PI, pitch = -0.25, cdUntil = 0, mineUntil = 0, swing = 0;
    let firstPerson = false;

    onBoost('cash', () => { if (hud.hidden || phase === 'over') return false; send({ t: 'boost', b: 'cash' }); });
    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Mob ${Math.floor(Math.random() * 900 + 100)}`;
    const savedKind = () => { const n = Number(localStorage.getItem(KIND_KEY)); return KINDS[n] && !KINDS[n].boss ? n : K.groaner; };

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome':
          myId = m.id;
          if (!picked) { picked = true; send({ t: 'pick', kind: savedKind() }); setTimeout(() => { if (alive && !hud.hidden) showPick(true); }, 300); }
          break;
        case 'full': break;
        case 'world':
          if (!host) {
            world = new World(m.seed);
            for (let i = 0; i < m.mods.length; i += 2) world.set(m.mods[i], m.mods[i + 1]);
          }
          break;
        case 'b':
          for (let i = 0; i < m.m.length; i += 2) if (!host) world.set(m.m[i], m.m[i + 1]);
          break;
        case 'state': {
          const was = phase, wasWave = wave;
          phase = m.phase; wave = m.wave; endAt = m.endAt; heart = m.heart; heartMax = m.heartMax; left = m.left; boss = m.boss; best = m.best; armor = m.armor;
          if (phase === 'wave' && (was !== 'wave' || wasWave !== wave)) {
            const isBoss = wave % 5 === 0;
            banner(isBoss ? `⚠️ Wave ${wave}: BOSS!` : `🌊 Wave ${wave}`, myTeam() === 0 ? 'Defend the Mob Heart!' : 'Smash the Mob Heart!');
            sound(isBoss ? 'slam' : 'bell');
          }
          if (phase === 'rest' && was === 'wave') { sound('win'); }
          if (phase !== 'over' && was === 'over') bannerEl.hidden = true;
          drawShop();
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, bot, team, look] of m.ps) roster.set(id, { name, bot: !!bot, team, look });
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps;
          projs = m.pr;
          for (let i = 0; i < m.ps.length; i += SNAP_FIELDS) {
            if (m.ps[i] !== myId) continue;
            myHp = m.ps[i + 7]; myMax = m.ps[i + 8];
            const dead = !!m.ps[i + 10];
            if (dead && !myDead) { deadUntil = now() + 5; sound('ko'); }
            myDead = dead;
          }
          break;
        }
        case 'me': {
          const was = myKind;
          if (m.gems > gems && gems >= 0) sound('coin');
          if (m.apples > apples) sound('pop');
          if (m.pow.some((v, i) => v > powLeft(i) + 1)) sound('power');
          myKind = m.kind; gems = m.gems; apples = m.apples; up = m.up; pow = m.pow; powAt = now(); sprintLeft = m.sprint;
          abilReady = now() + m.abilIn;
          if (was !== myKind) { body = newBody(body.x, body.y, body.z, myKind); drawStatus(); }
          drawMe();
          drawShop();
          break;
        }
        case 'tp': body = newBody(m.x, m.y, m.z, myKind); break;
        case 'kb': body.kx += m.x; body.kz += m.z; body.vy = Math.max(body.vy, m.y); break;
        case 'fx': {
          if (m.k === 'boom') { view.boom(m.x, m.y, m.z, m.r ?? 3); sound('boom'); }
          else if (m.k === 'hit') { view.float(m.x, m.y + 0.4, m.z, `-${m.r ?? ''}`, '#ffdd55'); if (Math.hypot(m.x - body.x, m.z - body.z) < 20) sound('bonk'); }
          else if (m.k === 'ko') { view.ring(m.x, m.y, m.z, m.c === 0 ? 0x60ff80 : 0xffffff, 1); view.debris(m.x - 0.5, m.y - 0.5, m.z - 0.5, m.c === 0 ? 0x7fae6a : 0xe0443c, 8); }
          else if (m.k === 'shot' && m.a) { view.shot([m.x, m.y, m.z], m.a, m.c ?? 0xfff3a0); sound(m.c === 0x5ff0ff ? 'zap' : 'shot'); }
          else if (m.k === 'heal') { view.ring(m.x, m.y, m.z, 0x60ff80, m.r ?? 1.2); sound('heal'); }
          else if (m.k === 'blink') { view.boom(m.x, m.y, m.z, 1.5, 0x60f8ff); sound('blink'); }
          else if (m.k === 'slam') { view.ring(m.x, m.y + 0.2, m.z, 0xffb060, m.r ?? 4); view.ring(m.x, m.y + 0.2, m.z, 0xffffff, (m.r ?? 4) * 0.6); sound('slam'); }
          else if (m.k === 'splash') { view.boom(m.x, m.y, m.z, m.r ?? 2.5, 0xb070ff); sound('pop'); }
          else if (m.k === 'heart') { view.heartHit(); view.float(m.x, m.y + 2, m.z, `-${m.r ?? ''}`, '#ff6a6a'); sound('heart'); }
          else if (m.k === 'mine') {
            view.debris(m.x, m.y, m.z, blockColor(m.c ?? BL.stone), m.r ? 8 : 3);
            if (Math.hypot(m.x - body.x, m.z - body.z) < 12) sound(m.r ? 'crack' : 'mine');
          }
          break;
        }
        case 'msg': toast(m.text); break;
        case 'over':
          roundOver((myTeam() === 0) !== !!m.mobs);
          banner(m.mobs ? '💔 The Mob Heart broke!' : '😈 The players win!', `You made it to wave ${m.wave}. A new island in 10 seconds…`);
          sound(m.mobs ? 'lose' : 'win');
          if (m.kos) recordStat(GAME_ID, 'Knockouts', m.kos);
          recordStat(GAME_ID, 'Games played');
          if (m.mobs) recordBest(GAME_ID, 'Best wave', m.wave);
          partyRoundOver(GAME_ID);
          break;
      }
    }

    const myTeam = () => KINDS[myKind].team;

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
      resetPerks();
      host = new Host();
      world = host.world;
      myId = host.join(savedName, getCharacter());
      flush();
      let last = now();
      hostTimer = window.setInterval(() => {
        const t = now();
        host!.tick(Math.min(0.1, t - last));
        last = t;
        world = host!.world;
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
        drawStatus();
      } catch (err) {
        console.warn('Zomby Defender: could not open the game to friends', err);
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
      others = []; projs = []; code = ''; myId = -1; clockOffset = null; picked = false;
      gems = 0; apples = 0; up = [0, 0, 0, 0, 0]; pow = [0, 0, 0, 0]; phase = 'rest'; wave = 0; boss = [];
    }

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="zd-card zd-lobby"><h1>🧟 Zomby Defender<small>Calvin’s Edition</small></h1>
        <label class="zd-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="zd-go" data-l="host">Host a game<small>Bots fill in</small></button>
        <button class="zd-ghost" data-l="auto">Join any game</button>
        <div class="zd-join"><input class="zd-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="zd-online"><b>Online games</b><div class="zd-online-list">Looking…</div></div>
        <p class="zd-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <button class="zd-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.zd-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.zd-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.zd-name input')!;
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
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.zd-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.zd-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.zd-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="zd-card zd-finding"><h1>🧟 Zomby Defender<small>Calvin’s Edition</small></h1><p class="zd-spin">Looking for a game to join…</p>
        <button class="zd-ghost" data-a="host-now">Host my own game</button><button class="zd-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.zd-spin')!.textContent = `Joining ${g.name}’s game…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Zomby Defender: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawMe();
      drawStatus();
      hintEl.textContent = touchMode ? 'Left: move · drag right: look · 💥 attack · ⛏️ mine' : 'Click to aim · click/F attack · right-click/E mine · Q special · H eat · B shop · C change mob';
      setTimeout(() => { hintEl.textContent = ''; }, 14000);
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'zd-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 3500);
      setTimeout(() => t.remove(), 4000);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 4000);
    }

    function drawStatus() {
      const leftT = Math.max(0, endAt - hostTime());
      let s = '';
      if (phase === 'rest') s = `⏳ Wave ${wave + 1} in <b>${Math.ceil(leftT)}</b>${host ? ' <button class="zd-skip" data-a="skip">Start now</button>' : ''}`;
      else if (phase === 'wave') s = `🌊 Wave <b>${wave}</b> · ${left} left`;
      else s = '💔 Game over';
      const k = KINDS[myKind];
      const tag = code ? ` <span class="zd-code">${host ? 'Hosting' : 'Code'} ${esc(code)}</span>` : host ? ' <span class="zd-code">Offline</span>' : '';
      const html = `${s} · <span class="zd-who">${k.icon} ${esc(k.name)}</span>${best ? ` · 🏆 ${best}` : ''}${tag}`;
      if (statusEl.innerHTML !== html) statusEl.innerHTML = html;
      const pct = Math.max(0, Math.min(100, (heart / heartMax) * 100));
      heartEl.querySelector<HTMLElement>('i')!.style.width = `${pct}%`;
      heartEl.querySelector('span')!.textContent = `${heart} / ${heartMax}${armor ? ` 🛡️${armor}` : ''}`;
      heartEl.classList.toggle('low', pct < 30);
      bossEl.hidden = !boss.length;
      if (boss.length) {
        bossEl.querySelector('b')!.textContent = `${KINDS[boss[2]].icon} ${KINDS[boss[2]].name}: ${Math.ceil(boss[0])}`;
        bossEl.querySelector<HTMLElement>('i')!.style.width = `${(boss[0] / boss[1]) * 100}%`;
      }
    }

    function drawMe() {
      gemsEl.textContent = `💎 ${gems}`;
      eatEl.textContent = `🍎 ${apples}`;
      eatEl.classList.toggle('none', !apples);
      const k = KINDS[myKind];
      abilEl.querySelector('span')!.textContent = `${k.abil.icon} ${k.abil.name}`;
    }

    function drawPows() {
      const html = POWERS.map((p, i) => { const s = powLeft(i); return s > 0 ? `<span>${p.icon} ${Math.ceil(s)}</span>` : ''; }).join('')
        + (sprintLeft > 0 && myTeam() === 1 ? '' : '');
      if (powsEl.innerHTML !== html) powsEl.innerHTML = html;
    }

    function showPick(first = false) {
      pickEl.hidden = false;
      document.exitPointerLock?.();
      const card = (i: number) => {
        const k = KINDS[i];
        return `<button data-kind="${i}" class="${i === myKind ? 'on' : ''} ${k.boss ? 'boss' : ''}" style="--c:${k.color}"><span class="zd-ic">${k.icon}</span><b>${esc(k.name)}</b>
          <small>${esc(k.about)}</small><em>❤️ ${k.hp} · ${k.abil.icon} ${esc(k.abil.name)}</em></button>`;
      };
      pickEl.innerHTML = `<div class="zd-card zd-pickcard"><h2>${first ? 'Pick your mob!' : 'Change who you are'}</h2>
        <p class="zd-small">Mobs defend the Mob Heart. Players try to smash it.</p>
        <h3>🧟 Mobs</h3><div class="zd-kinds">${MOB_KINDS.map(card).join('')}</div>
        <h3>😈 Or be a player (a bad guy)</h3><div class="zd-kinds">${PLAYER_KINDS.map(card).join('')}</div>
        <button class="zd-go" data-a="close-pick">${first ? 'Keep this one' : 'Done'}</button></div>`;
    }

    function drawShop() {
      if (shopEl.hidden) return;
      const mob = myTeam() === 0;
      shopEl.innerHTML = `<div class="zd-card zd-shopcard"><h2>🛒 Upgrades <span class="zd-cash">💎 ${gems} gems</span></h2>
        <p class="zd-small">Get gems by mining 💎 gem ore (the stone with blue spots), knocking out ${mob ? 'players' : 'mobs'} and ${mob ? 'beating waves' : 'hitting the Mob Heart'}. Mine pink-spotted power ore for power-ups!</p>
        <div class="zd-items">${UPGRADES.map((u, i) => {
          const lvl = up[i] ?? 0, max = lvl >= MAX_LEVEL;
          return `<button data-buy="${i}" ${max || gems < UP_COST[lvl] ? 'disabled' : ''}><span class="zd-ic">${u.icon}</span><b>${esc(u.name)}</b><small>${esc(u.about)}</small>
            <span class="zd-lvl">${'●'.repeat(lvl)}${'○'.repeat(MAX_LEVEL - lvl)}</span><i>${max ? 'Max' : `💎 ${UP_COST[lvl]}`}</i></button>`;
        }).join('')}
        ${mob ? `<button data-buy="${UPGRADES.length}" ${armor >= MAX_LEVEL || gems < ARMOR_COST[armor] ? 'disabled' : ''}><span class="zd-ic">🛡️</span><b>Heart Armor</b><small>+200 health for the Mob Heart (for the whole team)</small>
          <span class="zd-lvl">${'●'.repeat(armor)}${'○'.repeat(MAX_LEVEL - armor)}</span><i>${armor >= MAX_LEVEL ? 'Max' : `💎 ${ARMOR_COST[armor]}`}</i></button>` : ''}
        </div><button class="zd-go" data-a="close-shop">Done</button></div>`;
    }
    function openShop() { shopEl.hidden = false; document.exitPointerLock?.(); drawShop(); }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?zomby=${code}#zomby-defender`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="zd-card"><h2>Join my Zomby Defender!</h2><img class="zd-qr" alt="QR code"><p>Scan it, or open Zomby Defender and type the code: <b class="zd-code">${esc(code)}</b></p><button class="zd-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.zd-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.zd-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="zd-card"><h2>🧟 Zomby Defender</h2>
        <label class="zd-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="zd-go" data-a="close-menu">Keep playing</button>
        <button class="zd-ghost" data-a="pick">🎭 Change mob or player</button>
        <button class="zd-ghost" data-a="invite">📱 Invite friends</button>
        ${friend ? '<button class="zd-ghost" data-a="host-own">Host my own game</button>' : '<button class="zd-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="zd-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="zd-join"><input class="zd-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <button class="zd-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.zd-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-buy],[data-kind]');
      if (!b) return;
      if (b.dataset.kind !== undefined) {
        const k = Number(b.dataset.kind);
        send({ t: 'pick', kind: k });
        if (!KINDS[k].boss) localStorage.setItem(KIND_KEY, String(k));
        pickEl.hidden = true;
        sound(KINDS[k].team === 0 ? 'groan' : 'bell');
        return;
      }
      if (b.dataset.buy !== undefined) { send({ t: 'buy', u: Number(b.dataset.buy) }); return; }
      const a = b.dataset.a;
      if (a === 'shop') openShop();
      else if (a === 'close-shop') shopEl.hidden = true;
      else if (a === 'pick') { menuEl.hidden = true; showPick(); }
      else if (a === 'close-pick') pickEl.hidden = true;
      else if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'eat') eat();
      else if (a === 'abil') useAbility();
      else if (a === 'skip') send({ t: 'skip' });
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.zd-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false, mineHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !shopEl.hidden || !inviteEl.hidden || !menuEl.hidden || !pickEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); if (k === 'f') atkHeld = false; if (k === 'e') mineHeld = false; return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!shopEl.hidden) shopEl.hidden = true;
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!pickEl.hidden) pickEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      keys.add(k);
      if (k === 'b') { if (shopEl.hidden) openShop(); else shopEl.hidden = true; }
      else if (k === 'c') { if (pickEl.hidden) showPick(); else pickEl.hidden = true; }
      else if (k === 'f') atkHeld = true;
      else if (k === 'e') mineHeld = true;
      else if (k === 'q') useAbility();
      else if (k === 'h') eat();
      else if (k === 'v') { firstPerson = !firstPerson; view.firstPerson = firstPerson; }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) atkHeld = true;
      if (e.button === 2) mineHeld = true;
    });
    const onUp = (e: MouseEvent) => { if (touchMode) return; if (e.button === 0) atkHeld = false; if (e.button === 2) mineHeld = false; };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * 0.0028;
      pitch = Math.max(-1.4, Math.min(1.3, pitch - e.movementY * 0.0028));
    };
    addEventListener('mousemove', onMouse);

    const stickEl = $('.zd-stick'), knob = stickEl.querySelector('i')!;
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
          pitch = Math.max(-1.4, Math.min(1.3, pitch - (t.clientY - ly0) * 0.006));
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
      b.addEventListener('touchstart', (e) => { on(); e.preventDefault(); }, { passive: false });
      b.addEventListener('touchend', off);
      b.addEventListener('touchcancel', off);
    };
    hold('.zd-tatk', () => { atkHeld = true; }, () => { atkHeld = false; });
    hold('.zd-tmine', () => { mineHeld = true; }, () => { mineHeld = false; });
    hold('.zd-tjump', () => { touchJump = true; }, () => { touchJump = false; });

    // ---------- actions ----------
    function aimDir() {
      const { o, d } = view.aimRay();
      // aim where the middle of the screen points
      const hit = rayBlock(world, o.x, o.y, o.z, d.x, d.y, d.z, 60);
      const dist = hit ? hit.d : 60;
      const k = KINDS[myKind];
      const ey = body.y + k.h * (k.fly ? 0.5 : 0.85);
      const tx = o.x + d.x * dist - body.x, ty = o.y + d.y * dist - ey, tz = o.z + d.z * dist - body.z;
      const l = Math.hypot(tx, ty, tz) || 1;
      return { dx: tx / l, dy: ty / l, dz: tz / l };
    }

    function attack() {
      const t = now();
      if (t < cdUntil || myDead || phase === 'over' || myId < 0) return;
      const k = KINDS[myKind];
      const blaster = powLeft(3) > 0;
      cdUntil = t + (blaster ? 0.15 : k.atk.cd) * (host ? host.quickness(myId) : 1);
      swing++;
      const d = aimDir();
      sound(blaster ? 'zap' : k.atk.type === 'melee' || k.atk.type === 'stomp' ? 'swing' : k.atk.type === 'potion' ? 'throw' : 'shot');
      send({ t: 'atk', x: body.x, y: body.y, z: body.z, ...d });
    }

    function useAbility() {
      const t = now();
      if (t < abilReady || myDead || phase === 'over' || myId < 0) return;
      const k = KINDS[myKind];
      abilReady = t + abilCdOf(myKind, up);
      const d = aimDir();
      let at: [number, number, number] = [body.x, body.y, body.z];
      if (k.id === 'blinkstalk') {
        const { o, d: cd } = view.aimRay();
        const spot = blinkSpot(world, o.x, o.y, o.z, cd.x, cd.y, cd.z, k.h);
        if (!spot) { abilReady = t + 0.3; toast('Can’t blink there'); return; }
        at = spot;
      }
      send({ t: 'abil', x: at[0], y: at[1], z: at[2], ...d });
    }

    function eat() {
      if (!apples) { toast('No apples. Mine trees (wood and leaves) to find some!'); return; }
      if (myHp >= myMax) { toast('You already have full health'); return; }
      send({ t: 'eat' });
      sound('eat');
    }

    /** The block in the middle of the screen, if it's close enough to mine. */
    function mineTarget() {
      const { o, d } = view.aimRay();
      const k = KINDS[myKind];
      const reach = MINE_REACH + k.scale * 1.5;
      const hit = rayBlock(world, o.x, o.y, o.z, d.x, d.y, d.z, 40);
      if (!hit) return null;
      const t = world.get(hit.x, hit.y, hit.z);
      if (!BLOCK_HITS[t]) return null;
      if (Math.hypot(hit.x + 0.5 - body.x, hit.y + 0.5 - (body.y + 1), hit.z + 0.5 - body.z) > reach) return null;
      return [hit.x, hit.y, hit.z] as [number, number, number];
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastStatus = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      view.syncWorld(world);
      if (!hud.hidden && myId >= 0) {
        const k = KINDS[myKind];
        const blocked = popOpen();
        let fwd = 0, side = 0, rise = 0;
        if (!blocked && !myDead) {
          if (keys.has('w') || keys.has('arrowup')) fwd += 1;
          if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
          if (keys.has('d')) side += 1;
          if (keys.has('a')) side -= 1;
          if (keys.has('arrowleft')) yaw += 2.6 * dt;
          if (keys.has('arrowright')) yaw -= 2.6 * dt;
          if (stickId >= 0) { fwd = -stickY; side = stickX; }
          if (keys.has(' ') || touchJump) rise += 1;
          if (keys.has('shift') || keys.has('control')) rise -= 1;
        }
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
        let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        const speed = speedOf(myKind, up, powLeft(0) > 0, sprintLeft > 0 && t - powAt < sprintLeft);
        if (!myDead) {
          // the Giant Head flies where you look: W along your view, Space up, Shift down
          const fly = k.fly ? Math.max(-1, Math.min(1, rise + (fwd > 0 ? Math.sin(pitch) * fwd * 1.2 : 0))) : undefined;
          step(world, body, mx, mz, rise > 0, speed, dt, fly, (k.jump ?? JUMP) * (modOn('moon') ? 1.7 : 1));
        }
        if (!blocked && atkHeld) attack();
        const target = !myDead && !blocked ? mineTarget() : null;
        view.setTarget(target);
        if (!blocked && mineHeld && target && t >= mineUntil && phase !== 'over') {
          mineUntil = t + MINE_CD;
          swing++;
          send({ t: 'mine', i: idx(target[0], target[1], target[2]) });
        }
        if (t - lastSend > 0.066) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch }, true);
        }
        // everyone to draw
        const list: Shown[] = [];
        let myFlags = 0;
        for (let i = 0; i < others.length; i += SNAP_FIELDS) {
          const id = others[i];
          if (id === myId) { myFlags = others[i + 11]; continue; }
          const r = roster.get(id);
          list.push({
            id, kind: others[i + 1], name: r?.name ?? '', me: false, human: !!r && !r.bot, look: r?.look ?? lookFor(id),
            x: others[i + 2] / 100, y: others[i + 3] / 100, z: others[i + 4] / 100, yaw: others[i + 5] / 100, pitch: others[i + 6] / 100,
            hp: others[i + 7], max: others[i + 8], swing: others[i + 9], dead: !!others[i + 10], flags: others[i + 11],
          });
        }
        list.push({ id: myId, kind: myKind, name: savedName, me: true, human: true, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: body.y, z: body.z, yaw, pitch, hp: myHp, max: myMax, swing, dead: myDead, flags: myFlags });
        view.setPlayers(list, dt);
        view.setProjectiles(projs);
        view.setHeart(heart, heartMax);
        // the camera: further back for big characters, pulled in when a wall is behind you
        const eye = k.fly ? k.h * 0.5 : k.h * 0.88;
        let camDist = 4 + k.scale * 1.6;
        const back = rayBlock(world, body.x, body.y + eye, body.z, -Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch), camDist + 0.5);
        if (back) camDist = Math.max(0.3, back.d - 0.4);
        view.frame(dt, { x: body.x, y: body.y, z: body.z, yaw, pitch, dist: camDist, eye });
        // the HUD
        if (t - lastStatus > 0.2) { lastStatus = t; drawStatus(); drawPows(); }
        hpEl.querySelector<HTMLElement>('i')!.style.width = `${Math.max(0, (myHp / myMax) * 100)}%`;
        hpEl.querySelector('span')!.textContent = `❤️ ${myHp} / ${myMax}`;
        const ready = Math.max(0, abilReady - t);
        abilEl.classList.toggle('wait', ready > 0);
        abilEl.querySelector<HTMLElement>('i')!.style.width = `${ready > 0 ? (ready / abilCdOf(myKind, up)) * 100 : 0}%`;
        koEl.hidden = !myDead;
        if (myDead) koEl.textContent = `Knocked out! Back in ${Math.max(1, Math.ceil(deadUntil - t))}…`;
      } else {
        view.setTarget(null);
        view.setHeart(heart, heartMax);
        view.frame(dt, { x: HEART.x + Math.sin(t * 0.1) * 26, y: 12, z: HEART.z + Math.cos(t * 0.1) * 26, yaw: t * 0.1 + Math.PI, pitch: -0.3, dist: 0, eye: 0 });
      }
    }
    raf = requestAnimationFrame(frame);

    // ---------- start: Party, a link, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('zomby');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('zomby');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
      screen.innerHTML = '<div class="zd-card zd-finding"><h1>🧟 Zomby Defender</h1><p class="zd-spin">Joining…</p></div>';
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

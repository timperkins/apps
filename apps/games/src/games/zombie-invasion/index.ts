// Zombie Invasion, from Tim's message: stand on a platform (with a lowered part and a tall platform in the top left
// corner) and hold off waves of zombies that get tougher every couple of waves. Knock them out for money; buy auto
// turrets (half the money for their knockouts), bombs and barricades; level up health (100 to 1,000), melee
// (bat to the Death Scythe) and ranged (crossbow to the bazooka). You play as your own My Character, with name tags
// over everyone else.
//
// Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby otherwise, codes and
// QR links, Party tickets. Tim's rule for this game: hold Shift and click the game to host it right away.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { aimAt } from '../../hub/mods/aim';
import { advanced, modOn, perk, setSetting } from '../../hub/mods/state';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import { onBoost } from '../../hub/boosts';
import {
  HP_LEVELS, Host, ITEMS, MAX_PLAYERS, MELEE, PLAYER_SPEED, PS, RANGED, SLAM, TRUCK, ZK, ZOMBIES, ZS, colossusWave, hpCost, maxHp, step,
  type Body, type Phase, type Save, type ToFriend, type ToHost,
  checkpoint,
} from './sim';
import { View, type ShownP } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { JOBS, cureTarget, helperName } from './helpers';
import { FLOOR_Y } from './map';
import { drive } from './truck';
import { sound } from './audio';

const GAME_ID = 'zombie-invasion';
const TITLE = 'Zombie Invasion';
const NAME_KEY = 'zombie-invasion-name';
const SAVE_KEY = 'zombie-invasion-v1';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money$ = (n: number) => `$${n.toLocaleString('en-US')}`;

function loadSave(): Save & { best: number } {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    if (s && typeof s === 'object') return { money: +s.money || 200, hpLv: +s.hpLv || 0, melee: +s.melee || 0, ranged: +s.ranged || 0, best: +s.best || 0 };
  } catch { /* start fresh */ }
  return { money: 200, hpLv: 0, melee: 0, ranged: 0, best: 0 };
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="zi">
      <canvas class="zi-canvas"></canvas>
      <div class="zi-hurt"></div>
      <div class="zi-hud" hidden>
        <div class="zi-box zi-hp"><span></span><div class="zi-bar"><i></i></div></div>
        <div class="zi-box zi-wave"></div>
        <div class="zi-right"><div class="zi-box zi-money"></div><div class="zi-btns"><button data-a="shop" title="Shop (B)">🛒</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div></div>
        <div class="zi-box zi-team"></div>
        <div class="zi-cross"></div>
        <div class="zi-toasts"></div>
        <div class="zi-banner" hidden></div>
        <div class="zi-ko" hidden></div>
        <div class="zi-cure" hidden></div>
        <div class="zi-slots"></div>
        <div class="zi-touch"><div class="zi-stick"><i></i></div><button class="zi-tjump">⤒</button><button class="zi-tswap">🔁</button><button class="zi-tatk">💥</button></div>
        <div class="zi-boss" hidden><b>COLOSSUS</b><i><em></em></i></div>
        <button class="zi-truck" hidden><b>🚙</b><small>T</small></button>
        <button class="zi-try" data-a="monster" hidden>🚙 MONSTER MODE<small>Drive a monster truck! Tap to turn on</small></button>
        <div class="zi-hint"></div>
      </div>
      <div class="zi-pop zi-shop" hidden></div>
      <div class="zi-pop zi-invite" hidden></div>
      <div class="zi-pop zi-menu" hidden></div>
      <div class="zi-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.zi')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.zi-canvas');
    const hud = $('.zi-hud'), screen = $('.zi-screen'), hpEl = $('.zi-hp'), waveEl = $('.zi-wave'), moneyEl = $('.zi-money'), teamEl = $('.zi-team');
    const toastsEl = $('.zi-toasts'), bannerEl = $('.zi-banner'), koEl = $('.zi-ko'), slotsEl = $('.zi-slots'), hintEl = $('.zi-hint'), hurtEl = $('.zi-hurt');
    const cureEl = $('.zi-cure'), shopEl = $('.zi-shop'), inviteEl = $('.zi-invite'), menuEl = $('.zi-menu');
    const bossEl = $('.zi-boss'), truckBtn = $('.zi-truck'), tryBtn = $('.zi-try');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas, touchMode);
    const stopAim = aimAt(() => view.aimPoints());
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
    const roster = new Map<number, { name: string; look: Character }>();
    let others: number[] = [], zs: number[] = [], os: number[] = [], pr: number[] = [], hs: number[] = [];
    let cures = 0, cureAt: string | null = null;
    let phase: Phase = 'rest', wave = 0, endAt = 0, left = 0, best = 0;
    const save = loadSave();
    let money = save.money, hpLv = save.hpLv, melee = save.melee, ranged = save.ranged, kills = 0, lastKills = 0;
    let myHp = maxHp(hpLv), myMax = maxHp(hpLv), myDead = false, deadUntil = 0;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));

    let body: Body = { x: 0, y: FLOOR_Y, z: 6, vy: 0, ground: true };
    let yaw = Math.PI, pitch = -0.1, held = 1, cdUntil = 0, swing = 0;
    // MONSTER MODE: the truck you drive
    let monster = false, fuel = 0, truckHp = 0, truckUntil = 0;
    const car = { v: 0 };

    const writeSave = () => {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ money, hpLv, melee, ranged, best: Math.max(best, save.best) })); } catch { /* full */ }
    };
    addEventListener('games:save', writeSave);
    addEventListener('pagehide', writeSave);

    onBoost('cash', () => { if (hud.hidden || phase === 'over') return false; send({ t: 'boost', b: 'cash' }); });
    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Survivor ${Math.floor(Math.random() * 900 + 100)}`;

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': {
          const was = phase, wasWave = wave;
          phase = m.phase; wave = m.wave; endAt = m.endAt; left = m.left; best = m.best; monster = !!m.monster;
          if (phase === 'wave' && (was !== 'wave' || wasWave !== wave)) {
            const giant = wave % 5 === 0;
            const huge = monster && colossusWave(wave);
            banner(`🧟 Wave ${wave}`, huge ? '🚨 THE COLOSSUS! Run from the red circles!' : giant ? '⚠️ A GIANT is coming!' : wave > 1 && wave % 2 === 1 ? 'They’re getting tougher…' : 'Here they come!');
            sound(giant || huge ? 'giant' : 'bell');
          }
          if (phase === 'rest' && was === 'wave') { sound('win'); recordBest(GAME_ID, 'Best wave', wave); }
          if (phase !== 'over' && was === 'over') bannerEl.hidden = true;
          drawWave();
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, look] of m.ps) roster.set(id, { name, look });
          drawTeam();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps; zs = m.zs; os = m.os; pr = m.pr; hs = m.hs;
          {
            const tr = m.tr ?? [], at = tr.findIndex((v, i) => i % 2 === 0 && v === myId), had = truckHp;
            view.setTrucks(tr);
            truckHp = at < 0 ? 0 : tr[at + 1];
            if (truckHp && !had) { car.v = 0; pitch = -0.2; truckUntil = now() + TRUCK.secs; banner('🚙 MONSTER TRUCK!', touchMode ? 'Push up to go, left and right to steer. Run them over!' : 'W to go, A and D to steer. Run them over!'); sound('rocket'); }
          }
          for (let i = 0; i < m.ps.length; i += PS) {
            if (m.ps[i] !== myId) continue;
            const hp = m.ps[i + 6];
            if (hp < myHp && !myDead) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 60); }
            myHp = hp; myMax = m.ps[i + 7];
            const dead = !!m.ps[i + 10];
            if (dead && !myDead) { deadUntil = now() + 6; sound('ko'); }
            myDead = dead;
          }
          break;
        }
        case 'me': {
          if (m.money > money) sound('coin');
          money = m.money; hpLv = m.hpLv; melee = m.melee; ranged = m.ranged; kills = m.kills; cures = m.cures;
          if (monster && (m.fuel ?? 0) >= 100 && fuel < 100) { toast(`Your monster truck is ready! ${touchMode ? 'Tap 🚙' : 'Press T'}`); sound('bell'); }
          fuel = m.fuel ?? 0;
          if (kills > lastKills) { recordStat(GAME_ID, 'Zombies knocked out', kills - lastKills); lastKills = kills; }
          writeSave();
          drawSlots(); drawShop();
          moneyEl.textContent = `💰 ${money$(money)}`;
          break;
        }
        case 'cured': {
          const J = JOBS[m.job], name = helperName(m.id, m.job);
          view.cured(m.x, m.y, m.z);
          sound('cure');
          if (m.by !== myId) { view.say(m.x, m.y + 2.4, m.z, J.thanks); break; }
          banner(`${J.icon} ${name}`, m.lv > 1 ? `Even better now: level ${m.lv}!` : `“${J.thanks}”`);
          recordStat(GAME_ID, 'People cured');
          break;
        }
        case 'tp': body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: true }; break;
        case 'fx': {
          const near = Math.hypot(m.x - body.x, m.z - body.z) < 24;
          if (m.k === 'boom') { view.boom(m.x, m.y, m.z, m.r ?? 4); sound('boom'); }
          else if (m.k === 'hit') { view.splat(m.x, m.y, m.z, 3); view.text(m.x, m.y + 0.6, m.z, `${m.r}`); if (near) sound('whack'); }
          else if (m.k === 'ko') { view.splat(m.x, m.y + 0.8, m.z, 10); }
          else if (m.k === 'shot' && m.a) { view.tracer([m.x, m.y, m.z], m.a); if (near) sound('turret'); }
          else if (m.k === 'say') view.say(m.x, m.y, m.z, m.s ?? '');
          else if (m.k === 'toss' && m.a) { view.toss([m.x, m.y, m.z], m.a, m.s ?? '⚽'); if (near) sound('toss'); }
          else if (m.k === 'tap') { for (let i = 0; i < 4; i++) view.puff(m.x, m.y, m.z, 0xffe27a, 2); if (near) sound('tap'); }
          else if (m.k === 'sing') { view.ring(m.x, m.y - 1.5, m.z, m.r ?? 9, 0xff7eea); view.notes(m.x, m.y, m.z); if (near) sound('sing'); }
          else if (m.k === 'break') { for (let i = 0; i < 10; i++) view.puff(m.x, m.y + 0.6, m.z, 0x7a5534, 3); sound('break'); }
          else if (m.k === 'fling' && m.a) { view.fling(m.c ?? -1, m.a[0], m.a[1]); if (near) sound('break'); }
          else if (m.k === 'warn') { view.warn(m.x, m.y, m.z, m.r ?? SLAM.r, SLAM.warn); if (near) sound('giant'); }
          else if (m.k === 'hurt' && m.c === myId) sound('hurt');
          break;
        }
        case 'msg': toast(m.text); break;
        case 'over':
          banner('💀 The zombies got everyone!', `You made it to wave ${m.wave}. ${checkpoint(m.wave) ? `Back to wave ${checkpoint(m.wave) + 1} with everything you built` : 'Starting over'} in 10 seconds…`);
          sound('lose');
          recordStat(GAME_ID, 'Games played');
          partyRoundOver(GAME_ID);
          break;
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
      host = new Host();
      host.monster = big;
      myId = host.join(savedName, getCharacter(), { money, hpLv, melee, ranged });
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
            id = host.join(m.name, m.look, m.save);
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
        console.warn('Zombie Invasion: could not open the game to friends', err);
        toast('Playing by yourself (friends can’t join right now)');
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
      link.send({ t: 'hi', name: savedName, look: getCharacter(), save: { money, hpLv, melee, ranged } });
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
      others = []; zs = []; os = []; pr = []; hs = []; cures = 0; code = ''; myId = -1; clockOffset = null;
      phase = 'rest'; wave = 0; myDead = false; monster = false; fuel = truckHp = 0;
    }

    /** The MONSTER MODE button: turns it on in the game you're hosting, or hosts one with the first wave coming fast. */
    function goMonster() {
      setSetting('advanced', true);
      if (host) { host.monster = true; host.toast(`🚙 MONSTER MODE is on! ${touchMode ? 'Tap 🚙' : 'Press T'} for your truck.`); fuel = 100; flush(); return; }
      void startHosting(true);
      host!.endAt = 6;
    }
    const monsterBtn = (attr: string) => `<button class="zi-go zi-monstergo" ${attr}>🚙 MONSTER MODE<small>Smash zombies in a monster truck and beat the Colossus</small></button>`;

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    const title = `<h1>ZOMBIE INVASION<small>HOLD THE PLATFORM</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="zi-card zi-lobby">${title}
        <label class="zi-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        ${monsterBtn('data-l="monster"')}
        <button class="zi-go" data-l="host">Host a game<small>Friends can join you</small></button>
        <button class="zi-ghost" data-l="auto">Join any game</button>
        <div class="zi-join"><input class="zi-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="zi-online"><b>Online games</b><div class="zi-online-list">Looking…</div></div>
        <p class="zi-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="zi-tip">Tip: hold Shift when you click the game to host right away.</p>
        <button class="zi-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.zi-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.zi-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.zi-name input')!;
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
        else if (a === 'monster') { busy = true; goMonster(); }
        else if (a === 'auto') { busy = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.zi-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.zi-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.zi-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="zi-card">${title}<p class="zi-spin">Looking for a game to join…</p>
        ${monsterBtn('data-a="monster-now"')}
        <button class="zi-ghost" data-a="host-now">Host my own game</button><button class="zi-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="monster-now"]')!.onclick = (e) => { e.stopPropagation(); cancelled = true; goMonster(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.zi-spin')!.textContent = `Joining ${g.name}’s game…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Zombie Invasion: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      moneyEl.textContent = `💰 ${money$(money)}`;
      drawSlots(); drawWave(); drawTeam();
      hintEl.textContent = touchMode ? 'Left: move · drag right: look · 💥 attack · 🔁 switch weapon · 💉 cure one zombie a wave' : 'Click to look around · click attack · 1/2 or Q switch weapon · 3 turret · 4 barricade · 5 bomb · G cure a zombie · B shop';
      setTimeout(() => { hintEl.textContent = ''; }, 15000);
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'zi-toast';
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

    function drawWave() {
      const t = Math.max(0, endAt - hostTime());
      let html: string;
      if (phase === 'rest') html = `${wave ? `Wave ${wave} cleared` : 'Get ready'}<small>Wave ${wave + 1} in ${Math.ceil(t)}s</small>${host ? '<button data-a="skip">Start now</button>' : ''}`;
      else if (phase === 'wave') html = `WAVE ${wave}<small>Zombies left: ${left}</small>`;
      else html = `GAME OVER<small>Starting over in ${Math.ceil(t)}s</small>`;
      if (waveEl.innerHTML !== html) waveEl.innerHTML = html;
    }

    function drawTeam() {
      const dead = new Set<number>();
      for (let i = 0; i < others.length; i += PS) if (others[i + 10]) dead.add(others[i]);
      const html = [...roster].map(([id, r]) => `<div class="${dead.has(id) ? 'dead' : ''}">${id === 0 ? '👑' : '👤'} ${esc(r.name)}${id === myId ? ' (you)' : ''}</div>`).join('')
        + (code ? `<div class="zi-code-tag">${host ? 'Hosting' : 'Code'} ${esc(code)}</div>` : host ? '<div class="zi-code-tag">Offline</div>' : '');
      if (teamEl.innerHTML !== html) teamEl.innerHTML = html;
    }

    function drawSlots() {
      const slot = (n: number, icon: string, label: string, on = false, poor = false) => `<button class="zi-slot${on ? ' on' : ''}${poor ? ' poor' : ''}" data-slot="${n}"><b>${n}</b>${icon}<small>${label}</small></button>`;
      slotsEl.innerHTML = slot(1, MELEE[melee].icon, MELEE[melee].name, !held) + slot(2, RANGED[ranged].icon, RANGED[ranged].name, !!held)
        + ITEMS.map((it, i) => slot(3 + i, it.icon, `${it.name.split(' ').pop()} $${it.cost}`, false, money < it.cost)).join('')
        + `<button class="zi-slot cure${cures ? '' : ' poor'}${cureAt ? ' near' : ''}" data-a="cure" title="Cure a zombie"><b>G</b>💉<small>${cures ? `Cure${cures > 1 ? ` x${cures}` : ''}` : 'Next wave'}</small></button>`;
    }

    function drawShop() {
      if (shopEl.hidden) return;
      const path = (list: { name: string }[], at: number) => `<div class="zi-path">${list.map((w, i) => `<span class="${i === at ? 'on' : i < at ? 'have' : ''}">${esc(w.name)}</span>`).join('')}</div>`;
      const nm = MELEE[melee + 1], nr = RANGED[ranged + 1];
      const hpMax = hpLv >= HP_LEVELS;
      shopEl.innerHTML = `<div class="zi-card zi-shopcard"><h2>🛒 Shop <span class="zi-cash">💰 ${money$(money)}</span></h2>
        <p class="zi-small">Knock out zombies for money. Turrets get you half the money for their knockouts. Your upgrades and money are saved.</p>
        <h3>Level up</h3>
        <div class="zi-items">
          <button data-buy="hp" ${hpMax || money < hpCost(hpLv) ? 'disabled' : ''} class="${hpMax ? 'max' : ''}"><span class="zi-ic">❤️</span><b>Health</b><small>+25 max health (up to 1,000)</small><em>${maxHp(hpLv)} / 1,000</em><i>${hpMax ? 'Max' : money$(hpCost(hpLv))}</i></button>
          <button data-buy="melee" ${!nm || money < nm.cost ? 'disabled' : ''} class="${nm ? '' : 'max'}"><span class="zi-ic">${(nm ?? MELEE[melee]).icon}</span><b>${nm ? esc(nm.name) : 'Melee maxed'}</b><small>${nm ? `${nm.dmg} damage${nm.hits > 1 ? `, hits ${nm.hits > 10 ? 'everything around you' : `${nm.hits} zombies`}` : ''}` : 'You have the Death Scythe!'}</small>${path(MELEE, melee)}<i>${nm ? money$(nm.cost) : 'Max'}</i></button>
          <button data-buy="ranged" ${!nr || money < nr.cost ? 'disabled' : ''} class="${nr ? '' : 'max'}"><span class="zi-ic">${(nr ?? RANGED[ranged]).icon}</span><b>${nr ? esc(nr.name) : 'Ranged maxed'}</b><small>${nr ? `${nr.dmg} damage${nr.shots > 1 ? ` x${nr.shots} arrows` : ''}${nr.splash ? ', explodes' : ''}, ${(1 / nr.cd).toFixed(1)} shots a second` : 'You have the Bazooka!'}</small>${path(RANGED, ranged)}<i>${nr ? money$(nr.cost) : 'Max'}</i></button>
        </div>
        <h3>Put down (keys 3, 4, 5)</h3>
        <div class="zi-items">${ITEMS.map((it, i) => `<button data-place="${i}" ${money < it.cost ? 'disabled' : ''}><span class="zi-ic">${it.icon}</span><b>${esc(it.name)}</b><small>${esc(it.about)}</small><em>${it.hp} health</em><i>${money$(it.cost)}</i></button>`).join('')}</div>
        <button class="zi-go" data-a="close-shop">Done</button></div>`;
    }
    function openShop() { shopEl.hidden = false; document.exitPointerLock?.(); drawShop(); }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?zombies=${code}#zombie-invasion`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="zi-card"><h2>Join my Zombie Invasion!</h2><img class="zi-qr" alt="QR code"><p>Scan it, or open Zombie Invasion and type the code: <b class="zi-code">${esc(code)}</b></p><button class="zi-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.zi-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.zi-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="zi-card"><h2>🧟 Zombie Invasion</h2>
        <label class="zi-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="zi-go" data-a="close-menu">Keep playing</button>
        ${host && !host.monster ? monsterBtn('data-a="monster"') : ''}
        <button class="zi-ghost" data-a="invite">📱 Invite friends</button>
        ${friend ? '<button class="zi-ghost" data-a="host-own">Host my own game</button>' : '<button class="zi-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="zi-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="zi-join"><input class="zi-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <button class="zi-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.zi-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-buy],[data-place],[data-slot]');
      if (!b) return;
      if (b.dataset.buy) { send({ t: 'buy', what: b.dataset.buy as 'hp' | 'melee' | 'ranged' }); sound('buy'); return; }
      if (b.dataset.place !== undefined) { shopEl.hidden = true; place(Number(b.dataset.place)); return; }
      if (b.dataset.slot) { useSlot(Number(b.dataset.slot)); return; }
      const a = b.dataset.a;
      if (a === 'shop') openShop();
      else if (a === 'close-shop') shopEl.hidden = true;
      else if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'monster') { menuEl.hidden = true; goMonster(); }
      else if (a === 'cure') cure();
      else if (a === 'skip') send({ t: 'skip' });
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.zi-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !shopEl.hidden || !inviteEl.hidden || !menuEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!shopEl.hidden) shopEl.hidden = true;
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      keys.add(k);
      if (k === 'b') { if (shopEl.hidden) openShop(); else shopEl.hidden = true; }
      else if (k === 'q') setHeld(held ? 0 : 1);
      else if (k >= '1' && k <= '5') useSlot(Number(k));
      else if (k === 'f') attack();
      else if (k === 't') truck();
      else if (k === 'g' && !e.repeat) cure();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) atkHeld = true;
      if (e.button === 2) setHeld(held ? 0 : 1);
    });
    const onUp = (e: MouseEvent) => { if (!touchMode && e.button === 0) atkHeld = false; };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * 0.0026;
      pitch = Math.max(-1.2, Math.min(0.9, pitch - e.movementY * 0.0026));
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => { if (!popOpen()) setHeld(e.deltaY > 0 ? 1 : 0); }, { passive: true });

    const stickEl = $('.zi-stick'), knob = stickEl.querySelector('i')!;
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
          pitch = Math.max(-1.2, Math.min(0.9, pitch - (t.clientY - ly0) * 0.006));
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
    hold('.zi-tatk', () => { atkHeld = true; }, () => { atkHeld = false; });
    hold('.zi-tjump', () => { touchJump = true; }, () => { touchJump = false; });
    hold('.zi-truck', () => truck(), () => {});
    truckBtn.onclick = () => truck();
    hold('.zi-tswap', () => setHeld(held ? 0 : 1), () => {});

    // ---------- actions ----------
    function setHeld(h: number) { if (held !== h) { held = h; drawSlots(); } }

    function useSlot(n: number) {
      if (n === 1 || n === 2) setHeld(n - 1);
      else place(n - 3);
    }

    function place(i: number) {
      const it = ITEMS[i];
      if (!it || myDead || myId < 0) return;
      if (money < it.cost) { toast(`${it.name} costs ${money$(it.cost)}. Knock out more zombies!`); return; }
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const d = it.type === 1 ? 2.8 : 2.2;
      send({ t: 'place', item: i, x: body.x + fx * d, z: body.z + fz * d, rot: yaw });
      sound('place');
    }

    /** Calls the monster truck when it's fueled up, or hops out of it. */
    function truck() {
      if (!monster || myDead || phase === 'over') return;
      if (!truckHp && fuel < 100) { toast(`Your truck has ${fuel}% fuel. Knock out zombies to fill it faster!`); return; }
      send({ t: 'truck' });
    }

    /** 💉 Once a wave: the zombie in front of you turns back into a person who stays to help. */
    function cure() {
      if (myDead || myId < 0) return;
      if (phase !== 'wave') { toast('💉 Wait for the zombies, then cure one'); return; }
      send({ t: 'cure' });
    }
    /** The name of the zombie a cure would hit right now. */
    function lookForCure() {
      const list: { x: number; y: number; z: number; kind: number }[] = [];
      if (cures && !myDead && phase === 'wave') for (let i = 0; i < zs.length; i += ZS) list.push({ kind: zs[i + 1] % 10, x: zs[i + 2] / 100, y: zs[i + 3] / 100, z: zs[i + 4] / 100 });
      const z = cureTarget(list, body.x, body.y, body.z, yaw), was = cureAt;
      cureAt = z ? ZOMBIES[z.kind].name : null;
      if (was === cureAt) return;
      cureEl.hidden = !cureAt;
      if (cureAt) cureEl.textContent = `💉 ${touchMode ? 'Tap the cure' : 'G'}: turn this ${cureAt} back into a person`;
      drawSlots();
    }

    function attack() {
      const t = now();
      if (t < cdUntil || myDead || phase === 'over' || myId < 0) return;
      const w = held ? RANGED[ranged] : MELEE[melee];
      cdUntil = t + w.cd * (host ? Math.pow(0.82, perk('rate')) * (modOn('quick') ? 0.45 : 1) : 1);
      swing++;
      const ox = body.x - Math.cos(yaw) * 0.25, oy = body.y + 1.45, oz = body.z + Math.sin(yaw) * 0.25;
      let dx = Math.sin(yaw), dy = 0, dz = Math.cos(yaw);
      if (held) {
        const p = view.aimPoint(zs);
        dx = p.x - ox; dy = p.y - oy; dz = p.z - oz;
      }
      sound(held ? (RANGED[ranged].splash ? 'rocket' : 'twang') : 'swing');
      send({ t: 'atk', ox, oy, oz, dx, dy, dz });
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, nextGroan = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      if (!hud.hidden && myId >= 0) {
        const blocked = popOpen();
        let fwd = 0, side = 0, jump = false;
        if (!blocked && !myDead) {
          if (keys.has('w') || keys.has('arrowup')) fwd += 1;
          if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
          if (keys.has('d')) side += 1;
          if (keys.has('a')) side -= 1;
          if (keys.has('arrowleft')) yaw += 2.6 * dt;
          if (keys.has('arrowright')) yaw -= 2.6 * dt;
          if (stickId >= 0) { fwd = -stickY; side = stickX; }
          jump = keys.has(' ') || touchJump;
        }
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
        let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        const sprint = keys.has('shift') && fwd > 0;
        if (truckHp && !myDead) yaw = drive(car, body, yaw, fwd, side + (keys.has('arrowright') ? 0.4 : 0) - (keys.has('arrowleft') ? 0.4 : 0), jump, dt);
        else if (!myDead) step(body, mx, mz, jump, PLAYER_SPEED * (sprint ? 1.45 : 1), dt, true);
        if (!blocked && atkHeld) attack();
        if (t - lastSend > 0.05) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch, held }, true);
        }
        // everyone to draw
        const list: ShownP[] = [];
        for (let i = 0; i < others.length; i += PS) {
          const id = others[i];
          if (id === myId) continue;
          const r = roster.get(id);
          if (!r) continue;
          list.push({
            id, me: false, name: r.name, look: r.look, x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100, pitch: others[i + 5] / 100,
            hp: others[i + 6], max: others[i + 7], held: others[i + 8], swing: others[i + 9], dead: !!others[i + 10], melee: others[i + 11], ranged: others[i + 12],
          });
        }
        list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: body.y, z: body.z, yaw, pitch, hp: myHp, max: myMax, held, swing, dead: myDead, melee, ranged });
        view.setPeople(list, dt);
        view.setZombies(zs, dt);
        view.setHelpers(hs, dt);
        view.setObjects(os);
        view.setProjectiles(pr);
        view.frame(dt, { x: body.x, y: body.y + (truckHp ? 1.9 : 0), z: body.z, yaw, pitch, dist: truckHp ? 9 : 3.4 });
        if (zs.length && t > nextGroan) { nextGroan = t + 4 + Math.random() * 5; sound('groan'); }
        // the HUD
        if (t - lastHud > 0.2) { lastHud = t; drawWave(); drawTeam(); lookForCure(); }
        hpEl.querySelector<HTMLElement>('i')!.style.width = `${Math.max(0, (myHp / myMax) * 100)}%`;
        hpEl.querySelector('span')!.textContent = `❤️ ${myHp} / ${myMax}`;
        if (truckHp) {
          hpEl.querySelector<HTMLElement>('i')!.style.width = `${(truckHp / TRUCK.hp) * 100}%`;
          hpEl.querySelector('span')!.textContent = `🚙 ${truckHp} · ${Math.max(0, Math.ceil(truckUntil - t))}s left`;
        }
        el.classList.toggle('in-truck', !!truckHp);
        truckBtn.hidden = !monster || myDead;
        truckBtn.style.setProperty('--p', `${truckHp ? Math.max(0, (truckUntil - t) / TRUCK.secs) * 100 : fuel}%`);
        truckBtn.classList.toggle('ready', !truckHp && fuel >= 100);
        tryBtn.hidden = !host || host.monster || phase !== 'rest' || wave > 0;
        let boss = -1;
        for (let i = 0; i < zs.length; i += ZS) if (zs[i + 1] % 10 === ZK.colossus) boss = zs[i + 6];
        bossEl.hidden = boss < 0;
        if (boss >= 0) bossEl.querySelector<HTMLElement>('em')!.style.width = `${boss}%`;
        hpEl.classList.toggle('low', myHp < myMax * 0.3);
        koEl.hidden = !myDead;
        if (myDead) koEl.textContent = `Knocked out! Back in ${Math.max(1, Math.ceil(deadUntil - t))}…`;
      } else {
        view.setZombies([], dt);
        view.setHelpers([], dt);
        view.frame(dt, { x: Math.sin(t * 0.08) * 14, y: 2, z: Math.cos(t * 0.08) * 14, yaw: t * 0.08 + Math.PI, pitch: -0.25, dist: 8 });
      }
    }
    raf = requestAnimationFrame(frame);

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('zombies');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('zombies');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
      screen.innerHTML = `<div class="zi-card">${title}<p class="zi-spin">Joining…</p></div>`;
    } else startOrLobby();

    return () => {
      stopAim();
      alive = false;
      writeSave();
      cancelAnimationFrame(raf);
      leaveSession();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('mouseup', onUp);
      removeEventListener('mousemove', onMouse);
      removeEventListener('resize', onResize);
      removeEventListener('games:save', writeSave);
      removeEventListener('pagehide', writeSave);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;


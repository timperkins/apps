// Emberwake, from Tim's game-ideas page: "The sun is a dragon, and she is dying." Eight Lightbearers carry the Last
// Lantern across a big open world to light three Ember Shrines and reach Solenne's Crater before the final sunset.
// Adventure (climb anything, glide, explore ruins), peace (farm glowpumpkins and cook in Emberhollow), war (hold the
// Last Wall when the Umbral Legion attacks at night) and party (the Lantern Relay race), with a story that starts with
// an intro and ends with freeing the Umbral King.
//
// Up to 8 players. Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby
// otherwise, room codes, QR links and Party tickets. Shift+click the game to host right away.
import './style.css';
import QRCode from 'qrcode';
import { Vector3 } from 'three';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import {
  BALLISTA, ENDING, INTRO, MAX_PLAYERS, PUMPKIN_LAMP, QUESTS, RECIPES, ROLES, SHRINE_NAMES, TALK, dayLength, xpFor, type Line, type Slide,
} from './data';
import { Host, PS, type Save, type ToFriend, type ToHost, type WorldSave, type WorldState } from './sim';
import { View, type ShownP } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import {
  BOARD, BUILD_SPOTS, CRATER, HEARTH, LAMP_SPOTS, M, NPCS, PLOTS, POT, RINGS, SHRINES, SIZE, STAMINA, VILLAGE, WALL, groundAt, move, newBody, terrain,
  WATER, type Body,
} from './world';
import { music, sound } from './audio';
import e1 from './img/e1.jpg';
import e2 from './img/e2.jpg';
import e3 from './img/e3.jpg';
import e4 from './img/e4.jpg';

const IMGS = { e1, e2, e3, e4 };
const GAME_ID = 'emberwake';
const TITLE = 'Emberwake';
const NAME_KEY = 'emberwake-name';
const SAVE_KEY = 'emberwake-v1';
const WORLD_KEY = 'emberwake-world-v1';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const bold = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

interface MySave extends Save { intro: boolean; music: boolean; ending: boolean }
function loadSave(): MySave {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    if (s && typeof s === 'object') return { role: +s.role || 0, lv: +s.lv || 1, xp: +s.xp || 0, intro: !!s.intro, music: s.music !== false, ending: !!s.ending };
  } catch { /* start fresh */ }
  return { role: -1, lv: 1, xp: 0, intro: false, music: true, ending: false };
}
function loadWorld(): Partial<WorldSave> | undefined {
  try { const s = JSON.parse(localStorage.getItem(WORLD_KEY) ?? 'null'); return s && typeof s === 'object' ? s : undefined; } catch { return undefined; }
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="ew">
      <canvas class="ew-canvas"></canvas>
      <div class="ew-hurt"></div>
      <div class="ew-hud" hidden>
        <div class="ew-top">
          <div class="ew-box ew-hp"><span></span><div class="ew-bar"><i></i></div><div class="ew-xp"><i></i></div></div>
          <div class="ew-compass"><div class="ew-cstrip"></div><b class="ew-cmark"></b></div>
          <div class="ew-right"><div class="ew-box ew-res"></div><div class="ew-btns"><button data-a="map" title="Map (M)">🗺️</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div></div>
        </div>
        <div class="ew-box ew-clock"></div>
        <div class="ew-box ew-quest"></div>
        <div class="ew-box ew-team"></div>
        <div class="ew-boss" hidden></div>
        <div class="ew-cross"></div>
        <svg class="ew-stam" viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" class="bg"/><circle cx="20" cy="20" r="16" class="fg"/></svg>
        <div class="ew-prompt" hidden></div>
        <div class="ew-toasts"></div>
        <div class="ew-banner" hidden></div>
        <div class="ew-down" hidden></div>
        <div class="ew-race" hidden></div>
        <div class="ew-skill"></div>
        <div class="ew-touch"><div class="ew-stick"><i></i></div><button class="t-use">✋</button><button class="t-jump">⤒</button><button class="t-sp">✨</button><button class="t-atk">⚔️</button><button class="t-run">🏃</button></div>
        <div class="ew-hint"></div>
      </div>
      <div class="ew-talk" hidden></div>
      <div class="ew-pop ew-cookpop" hidden></div>
      <div class="ew-pop ew-invite" hidden></div>
      <div class="ew-pop ew-menu" hidden></div>
      <div class="ew-pop ew-mappop" hidden><div class="ew-card ew-mapcard"><h2>🗺️ The World <button data-a="close-map">✕</button></h2><canvas width="500" height="500"></canvas><p class="ew-small">🏠 Emberhollow · 🧱 the Last Wall · 🔥 shrines · 🐉 Solenne's Crater · 🏮 the Last Lantern · ⬤ you</p></div></div>
      <div class="ew-pop ew-roles" hidden></div>
      <div class="ew-slides" hidden></div>
      <div class="ew-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ew')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.ew-canvas');
    const hud = $('.ew-hud'), screen = $('.ew-screen');
    const hpEl = $('.ew-hp'), resEl = $('.ew-res'), clockEl = $('.ew-clock'), questEl = $('.ew-quest'), teamEl = $('.ew-team'), bossEl = $('.ew-boss');
    const promptEl = $('.ew-prompt'), toastsEl = $('.ew-toasts'), bannerEl = $('.ew-banner'), downEl = $('.ew-down'), raceEl = $('.ew-race'), skillEl = $('.ew-skill'), hintEl = $('.ew-hint'), hurtEl = $('.ew-hurt');
    const talkEl = $('.ew-talk'), cookEl = $('.ew-cookpop'), inviteEl = $('.ew-invite'), menuEl = $('.ew-menu'), mapEl = $('.ew-mappop'), rolesEl = $('.ew-roles'), slidesEl = $('.ew-slides');
    const stamEl = el.querySelector<SVGSVGElement>('.ew-stam')!, stamFg = stamEl.querySelector<SVGCircleElement>('.fg')!;
    const cstrip = $('.ew-cstrip');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas, touchMode);
    let alive = true;

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    let hostTimer = 0, snapTimer = 0, worldTimer = 0;
    const keyToId = new Map<number, number>();
    const idToSend = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '';
    let myId = -1;

    // ---------- what this screen knows ----------
    const save = loadSave();
    const roster = new Map<number, { name: string; look: Character; role: number; lv: number }>();
    let others: number[] = [], es: number[] = [], pr: number[] = [], ts: number[] = [];
    let w: WorldState | null = null;
    let myRole = Math.max(0, save.role), myLv = save.lv, myXp = save.xp, myHp = 100, myMax = 100, myDown = false, downAt = 0;
    let myFlags = 0;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    let body: Body = newBody(HEARTH.x, HEARTH.z - 6);
    let yaw = Math.PI, pitch = -0.12, face = Math.PI, camDist = 5.2;
    let cdAtk = 0, cdSp = 0, faceCamUntil = 0, dashT = 0, swing = 0;
    let lastQuest = -1, lastPhase = '', lastShrines = -1, lastCarrier = -2;

    const writeSave = () => {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ role: myRole, lv: myLv, xp: myXp, intro: save.intro, music: save.music, ending: save.ending })); } catch { /* full */ }
      if (host) try { localStorage.setItem(WORLD_KEY, JSON.stringify(host.worldSave())); } catch { /* full */ }
    };
    addEventListener('games:save', writeSave);
    addEventListener('pagehide', writeSave);

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }
    const use = (what: Extract<ToHost, { t: 'use' }>['what'], i = 0) => send({ t: 'use', what, i });

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Lightbearer ${Math.floor(Math.random() * 900 + 100)}`;

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': {
          const { t: _t, ...rest } = m;
          void _t;
          w = rest as WorldState;
          onWorld();
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, look, role, lv] of m.ps) roster.set(id, { name, look: look as Character, role, lv });
          drawTeam();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps; es = m.es; pr = m.pr; ts = m.ts;
          for (let i = 0; i < m.ps.length; i += PS) {
            if (m.ps[i] !== myId) continue;
            myFlags = m.ps[i + 11];
            const down = !!m.ps[i + 8];
            if (down && !myDown) { downAt = now(); sound('down'); }
            myDown = down;
          }
          break;
        }
        case 'me': {
          if (m.hp < myHp && !myDown) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 80); sound('hurt'); }
          if (m.lv > myLv) { sound('level'); recordBest(GAME_ID, 'Best level', m.lv); }
          myHp = m.hp; myMax = m.max; myLv = m.lv; myXp = m.xp; myRole = m.role;
          writeSave();
          break;
        }
        case 'tp': body = newBody(m.x, m.z); body.y = Math.max(m.y, groundAt(m.x, m.z)); break;
        case 'fx': onFx(m); break;
        case 'msg':
          if (m.big) banner(m.big, m.text); else toast(m.text);
          break;
        case 'story':
          if (!save.ending) recordStat(GAME_ID, 'Story finished');
          save.ending = true; writeSave();
          showSlides(ENDING, 'Keep playing', () => banner('A New Dawn', 'Solenne flies again. The Legion still comes at night, so keep the Wall strong!'));
          partyRoundOver(GAME_ID);
          break;
      }
    }

    function onFx(m: Extract<ToFriend, { t: 'fx' }>) {
      const near = Math.hypot(m.x - body.x, m.z - body.z) < 40;
      switch (m.k) {
        case 'hit': view.text(m.x, m.y, m.z, String(m.r)); if (near) sound('whack'); for (let i = 0; i < 3; i++) view.puff(m.x, m.y, m.z, '#b080ff', 2); break;
        case 'ko': for (let i = 0; i < 14; i++) view.puff(m.x, m.y, m.z, i % 2 ? '#fff0b0' : '#6a4a9a', 3, (m.r ?? 1)); view.flash(m.x, m.y, m.z, '#ffd080', 30, 10); if (near) sound('ko'); break;
        case 'hurt': if (m.c !== myId) view.text(m.x, m.y + 0.6, m.z, String(m.r), '#ff7a6a'); break;
        case 'swing': if (near) sound('swing'); break;
        case 'burst': view.ring(m.x, m.y, m.z, (m.r ?? 2) * 1.2, '#fff2a0', 0.4); view.flash(m.x, m.y, m.z, '#fff2a0', 40, 10); if (near) sound('burst'); break;
        case 'nova': view.ring(m.x, m.y, m.z, m.r ?? 7, '#fff2a0'); view.ring(m.x, m.y + 0.5, m.z, (m.r ?? 7) * 0.7, '#ffd060'); view.flash(m.x, m.y, m.z, '#fff2a0', 90, 18); if (near) sound('nova'); break;
        case 'song': view.ring(m.x, m.y - 1, m.z, m.r ?? 10, '#9aff9a', 1); for (let i = 0; i < 12; i++) view.puff(m.x, m.y, m.z, '#c8ffb0', 3); if (near) sound('song'); break;
        case 'roots': view.ring(m.x, m.y, m.z, m.r ?? 9, '#5ad86a', 0.9); for (let i = 0; i < 16; i++) view.puff(m.x + (Math.random() - 0.5) * 12, m.y, m.z + (Math.random() - 0.5) * 12, '#3a8a3a', 1.5); if (near) sound('slam'); break;
        case 'howl': view.ring(m.x, m.y - 1, m.z, m.r ?? 12, '#ff6a4a', 0.9); if (near) sound('howl'); break;
        case 'wall': view.ring(m.x, m.y, m.z, m.r ?? 14, '#8ab8ff', 0.8); if (near) sound('wall'); break;
        case 'dash': for (let i = 0; i < 10; i++) view.puff(m.x + (m.a?.[0] ?? 0) * i, m.y, m.z + (m.a?.[1] ?? 0) * i, '#ff9a6a', 1); break;
        case 'slam': view.ring(m.x, m.y, m.z, m.r ?? 3, '#a070ff', 0.5); if (near) sound('slam'); break;
        case 'plant': for (let i = 0; i < 6; i++) view.puff(m.x, m.y + 0.3, m.z, '#6a4a2a', 1.5); sound('plant'); break;
        case 'harvest': for (let i = 0; i < 10; i++) view.puff(m.x, m.y, m.z, '#ffb040', 2.5); sound('harvest'); break;
        case 'cook': for (let i = 0; i < 14; i++) view.puff(m.x, m.y, m.z, '#ffffff', 1.6); sound('cook'); break;
        case 'build': for (let i = 0; i < 12; i++) view.puff(m.x, m.y + 0.5, m.z, '#c8b890', 2.5); if (near) sound('build'); break;
        case 'shrine': view.pillar(m.x, m.y, m.z, '#ffb347'); view.flash(m.x, m.y + 4, m.z, '#ffb347', 200, 50); sound('shrine'); recordStat(GAME_ID, 'Shrines lit'); break;
        case 'level': view.pillar(m.x, m.y - 1, m.z, '#ffe066'); break;
        case 'revive': view.pillar(m.x, m.y - 1, m.z, '#9aff9a'); sound('song'); break;
        case 'hearthhit': for (let i = 0; i < 4; i++) view.puff(m.x, m.y, m.z, '#6a4a9a', 2); break;
        case 'horn': sound('horn'); music(save.music ? 'night' : 'off'); break;
        case 'dawn': sound('dawn'); music(save.music ? 'day' : 'off'); break;
        case 'roar': sound('roar'); break;
        case 'mark': view.mark(m.x, m.y, m.z, m.r ?? 3, (m.c ?? 16) / 10); break;
        case 'shard': view.ring(m.x, m.y, m.z, m.r ?? 3, '#d0e0ff', 0.4); for (let i = 0; i < 8; i++) view.puff(m.x, m.y + 0.3, m.z, '#d0e0ff', 3); if (near) sound('shard'); break;
        case 'wave': view.ring(m.x, m.y, m.z, m.r ?? 15, '#b080ff', 0.9); if (near) sound('slam'); break;
      }
    }

    function onWorld() {
      if (!w) return;
      if (w.quest !== lastQuest) {
        if (lastQuest >= 0 && w.quest > lastQuest) { sound('win'); if (w.quest === 1) { /* the Lantern banner comes from the host */ } }
        lastQuest = w.quest;
      }
      if (w.phase !== lastPhase) {
        if (lastPhase === 'night' && w.phase === 'dawn') recordStat(GAME_ID, 'Nights survived');
        if (lastPhase === '') music(save.music ? (w.phase === 'night' ? 'night' : 'day') : 'off');
        lastPhase = w.phase;
      }
      lastShrines = w.shrines;
      if (w.carrier !== lastCarrier) { lastCarrier = w.carrier; }
      drawQuest();
      drawRes();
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
      host = new Host(loadWorld());
      myId = host.join(savedName, getCharacter(), { role: myRole, lv: myLv, xp: myXp });
      flush();
      let last = now();
      hostTimer = window.setInterval(() => {
        const t = now();
        // catch up in small steps if the device was busy (but never more than half a second)
        let dt = Math.min(0.5, t - last);
        last = t;
        while (dt > 0.0001 && host) { const s = Math.min(0.1, dt); host.tick(s); dt -= s; }
        flush();
      }, 33);
      snapTimer = window.setInterval(() => {
        if (!host) return;
        const s = host.snapshot();
        apply(s);
        for (const [id, f] of idToSend) if (id >= 0) f(s, true);
      }, 66);
      worldTimer = window.setInterval(writeSave, 15000);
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
        console.warn('Emberwake: could not open the game to friends', err);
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
      link.send({ t: 'hi', name: savedName, look: getCharacter(), save: { role: myRole, lv: myLv, xp: myXp } });
      showGame();
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { link.close(); friend = null; if (autoJoinOn()) void autoStart(true); else showLobby('That game is full.'); } }, 1500);
    }

    function leaveSession() {
      if (host) writeSave();
      clearInterval(hostTimer); clearInterval(snapTimer); clearInterval(worldTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear();
      others = []; es = []; pr = []; ts = []; code = ''; myId = -1; clockOffset = null; w = null;
      myDown = false; lastQuest = -1; lastPhase = '';
    }

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    const title = `<h1>EMBERWAKE<small>THE SUN IS A DRAGON, AND SHE IS DYING</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ew-card ew-lobby">${title}
        <label class="ew-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="ew-go" data-l="host">Host a game<small>Up to 8 Lightbearers can join you</small></button>
        <button class="ew-ghost" data-l="auto">Join any game</button>
        <div class="ew-join"><input class="ew-codein" maxlength="12" placeholder="ROOM CODE"><button data-l="code">Join</button></div>
        <div class="ew-online"><b>Online games</b><div class="ew-online-list">Looking…</div></div>
        <p class="ew-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="ew-tip">Friends can scan your 📱 QR code to join. Hold Shift when you click the game to host right away.</p>
        <button class="ew-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.ew-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.ew-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.ew-name input')!;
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
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.ew-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.ew-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} / ${MAX_PLAYERS} playing</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.ew-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ew-card">${title}<p class="ew-spin">Looking for Lightbearers to join…</p>
        <button class="ew-ghost" data-a="host-now">Host my own game</button><button class="ew-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.ew-spin')!.textContent = `Joining ${g.name}’s world…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Emberwake: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawTeam(); drawQuest(); drawRes();
      hintEl.textContent = touchMode
        ? 'Left: move · drag right: look · ⚔️ attack · ✨ special · ⤒ jump (again in the air to glide) · ✋ use'
        : 'Click to look · WASD move · Shift sprint · Space jump, Space in the air to glide · walk into walls to climb · click attack · Q / right-click special · E use · G pass the Lantern · M map';
      setTimeout(() => { hintEl.textContent = ''; }, 18000);
      if (!save.intro) showSlides(INTRO, 'Begin', () => { save.intro = true; writeSave(); if (save.role < 0) showRoles(true); });
      else if (save.role < 0) showRoles(true);
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'ew-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 4000);
      setTimeout(() => t.remove(), 4500);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 5000);
    }

    function showSlides(slides: Slide[], last: string, done: () => void) {
      let i = 0;
      document.exitPointerLock?.();
      slidesEl.hidden = false;
      const draw = () => {
        const s = slides[i];
        slidesEl.innerHTML = `<div class="ew-slide" style="background-image:url(${IMGS[s.img]})"><div class="ew-slide-text"><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>
          <div class="ew-slide-btns"><button class="ew-ghost" data-s="skip">Skip</button><span>${slides.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span><button class="ew-go" data-s="next">${i === slides.length - 1 ? esc(last) : 'Next ›'}</button></div></div></div>`;
      };
      slidesEl.onclick = (e) => {
        const a = (e.target as HTMLElement).closest<HTMLElement>('[data-s]')?.dataset.s;
        if (!a) return;
        sound('click');
        if (a === 'next' && i < slides.length - 1) { i++; draw(); return; }
        slidesEl.hidden = true; slidesEl.innerHTML = '';
        done();
      };
      draw();
    }

    function showRoles(first = false) {
      document.exitPointerLock?.();
      rolesEl.hidden = false;
      rolesEl.innerHTML = `<div class="ew-card ew-rolecard"><h2>${first ? 'Choose your Lightbearer' : 'Change your role'} ${first ? '' : '<button data-a="close-roles">✕</button>'}</h2>
        <p class="ew-small">Eight roles, and every one matters. You can change any time from the ☰ menu. Your level stays with you.</p>
        <div class="ew-rolegrid">${ROLES.map((r, i) => `<button data-role="${i}" class="${i === myRole && !first ? 'on' : ''}" style="--c:${r.color}"><span class="ew-ric">${r.icon}</span><b>${esc(r.name)}</b><small>${esc(r.about)}</small><em>✨ ${esc(r.specialName)}: ${esc(r.specialAbout)}</em></button>`).join('')}</div></div>`;
    }

    // ---------- talking ----------
    let talkLines: Line[] = [], talkAt = 0, talkDone: (() => void) | null = null, talkChoices: [string, () => void][] = [], talkX = 0, talkZ = 0;
    function talk(lines: Line[], done: (() => void) | null = null, choices: [string, () => void][] = []) {
      talkLines = lines; talkAt = 0; talkDone = done; talkChoices = choices; talkX = body.x; talkZ = body.z;
      document.exitPointerLock?.();
      drawTalk();
    }
    function drawTalk() {
      const l = talkLines[talkAt];
      if (!l) { talkEl.hidden = true; return; }
      talkEl.hidden = false;
      const lastLine = talkAt === talkLines.length - 1;
      talkEl.innerHTML = `<div class="ew-talkbox"><b>${esc(l.who)}</b><p>${esc(l.text)}</p><div class="ew-talkbtns">${lastLine && talkChoices.length
        ? talkChoices.map(([label], i) => `<button class="${i ? 'ew-ghost' : 'ew-go'}" data-choice="${i}">${esc(label)}</button>`).join('')
        : `<button class="ew-go" data-a="talk-next">${lastLine ? 'Bye!' : 'Next ›'} <small>E</small></button>`}</div></div>`;
      sound('talk');
    }
    function talkNext() {
      if (talkEl.hidden) return false;
      if (talkAt === talkLines.length - 1 && talkChoices.length) { talkChoices[0][1](); closeTalk(); return true; }
      talkAt++;
      if (talkAt >= talkLines.length) { const d = talkDone; closeTalk(); d?.(); }
      else drawTalk();
      return true;
    }
    function closeTalk() { talkEl.hidden = true; talkLines = []; talkChoices = []; talkDone = null; }

    function talkTo(i: number) {
      const npc = NPCS[i];
      if (!w) return;
      if (npc.id === 'maren') {
        const q = Math.min(w.quest, TALK.maren.length - 1);
        const lines = TALK.maren[q];
        if (w.quest === 0) talk(lines, () => use('talk', i));
        else if (w.quest === 3 && w.phase === 'day') talk(lines, null, [['We\'re ready! Bring on the night', () => use('talk', i)], ['Not yet', () => {}]]);
        else talk(lines);
      } else if (npc.id === 'pip') talk(TALK.pip[0], () => openCook());
      else if (npc.id === 'tula') {
        talk(TALK.tula[0], null, [['Start the Lantern Relay!', () => use('race')], ['Maybe later', () => {}]]);
      } else talk(TALK.bram[0]);
    }

    function openCook() {
      if (!w) return;
      cookEl.hidden = false;
      document.exitPointerLock?.();
      cookEl.innerHTML = `<div class="ew-card"><h2>🍲 Pip's Pot <span class="ew-cash">🎃 ${w.pantry}</span></h2>
        <p class="ew-small">The team shares one pantry. Grow more glowpumpkins in the garden.</p>
        <div class="ew-items">${RECIPES.map((r, i) => `<button data-cook="${i}" ${w!.pantry < r.cost ? 'disabled' : ''}><span class="ew-ic">${r.icon}</span><b>${esc(r.name)}</b><small>${esc(r.about)}</small><i>🎃 ${r.cost}</i></button>`).join('')}</div>
        <button class="ew-go" data-a="close-cook">Done</button></div>`;
    }

    // ---------- the HUD ----------
    function drawQuest() {
      if (!w) return;
      const q = QUESTS[Math.min(w.quest, QUESTS.length - 1)];
      let extra = '';
      if (w.quest === 1) extra = ` (${Math.min(3, w.harvested)}/3)`;
      if (w.quest === 4) extra = ` (${[0, 1, 2].filter((i) => w!.shrines & (1 << i)).length}/3)`;
      const lantern = w.carrier === myId ? '<div class="ew-qsub">🏮 You carry the Last Lantern. Press G near a friend to pass it.</div>'
        : w.carrier < 0 && w.quest > 0 ? '<div class="ew-qsub warn">🏮 The Lantern is on the ground! Find it (look at the compass).</div>'
          : w.carrier >= 0 ? `<div class="ew-qsub">🏮 ${esc(roster.get(w.carrier)?.name ?? 'A friend')} carries the Lantern</div>` : '';
      const html = `<b>${esc(q.title)}${extra}</b><span>${esc(q.text)}</span>${lantern}`;
      if (questEl.innerHTML !== html) questEl.innerHTML = html;
    }

    function drawRes() {
      if (!w) return;
      const html = `<span title="Embers (from shadows): build ballistas">🔥 ${w.embers}</span><span title="Glowpumpkins">🎃 ${w.pantry}</span>`;
      if (resEl.innerHTML !== html) resEl.innerHTML = html;
    }

    function drawClock() {
      if (!w) return;
      const t = hostTime();
      const left = Math.max(0, w.endAt - t);
      let html: string;
      if (w.race.on) html = `🏮 Lantern Relay<small>${t < w.race.startAt ? `Starts in ${Math.ceil(w.race.startAt - t)}` : fmt(Math.max(0, w.race.endAt - t))}</small>`;
      else if (w.phase === 'day') html = `☀️ Day ${w.night + 1}<small class="${left < 25 ? 'warn' : ''}">${left < 25 ? `Sunset in ${Math.ceil(left)}s! Get to the Wall!` : `Sunset in ${fmt(left)}`}</small>${host && w.quest >= 3 ? '<button data-a="night">Start night</button>' : ''}`;
      else if (w.phase === 'night') html = `🌑 Night ${w.night + 1}<small>Dawn in ${fmt(left)} · Hearth ${Math.max(0, Math.round((w.hearth / w.hearthMax) * 100))}%</small><div class="ew-hearth"><i style="width:${Math.max(0, (w.hearth / w.hearthMax) * 100)}%"></i></div>`;
      else html = `🌅 Dawn<small>The light returns…</small>`;
      if (clockEl.innerHTML !== html) clockEl.innerHTML = html;
      clockEl.classList.toggle('night', w.phase === 'night');
    }

    function drawTeam() {
      const down = new Set<number>();
      for (let i = 0; i < others.length; i += PS) if (others[i + 8]) down.add(others[i]);
      const html = [...roster].map(([id, r]) => `<div class="${down.has(id) ? 'down' : ''}">${ROLES[r.role]?.icon ?? '👤'} ${esc(r.name)} <small>Lv ${r.lv}</small>${w?.carrier === id ? ' 🏮' : ''}${id === myId ? ' (you)' : ''}</div>`).join('')
        + (code ? `<div class="ew-code-tag">${host ? 'Room' : 'Room'} ${esc(code)} · ${roster.size}/${MAX_PLAYERS}</div>` : host ? '<div class="ew-code-tag">Offline</div>' : '');
      if (teamEl.innerHTML !== html) teamEl.innerHTML = html;
    }

    function drawBoss() {
      if (!w || !w.boss.on) { bossEl.hidden = true; return; }
      bossEl.hidden = false;
      const html = `<b>🌑 The Umbral King</b><small>Break his Moon Chains to free him</small><div class="ew-chains">${w.boss.chains.map((h) => `<div class="${h > 0 ? '' : 'broken'}"><i style="width:${(h / w!.boss.max) * 100}%"></i></div>`).join('')}</div>`;
      if (bossEl.innerHTML !== html) bossEl.innerHTML = html;
    }

    // the compass: where things are, around the top of the screen
    function drawCompass() {
      if (!w) return;
      const marks: [string, number, number, boolean][] = [['🏠', HEARTH.x, HEARTH.z, w.quest <= 3 || w.phase === 'night']];
      SHRINES.forEach((s, i) => marks.push([w!.shrines & (1 << i) ? '🔥' : '◈', s.x, s.z, w!.quest === 4 && !(w!.shrines & (1 << i))]));
      if (w.quest >= 5) marks.push(['🐉', CRATER.x, CRATER.z, w.quest === 5 || w.quest === 6]);
      if (w.carrier < 0 && w.quest > 0) marks.push(['🏮', w.lantern[0], w.lantern[2], true]);
      if (w.phase === 'night') marks.push(['🧱', 0, (WALL.z0 + WALL.z1) / 2, true]);
      if (w.race.on) { const n = w.race.next[myId] ?? 0; const r = RINGS[n]; if (r) marks.push(['◯', r[0], r[2], true]); }
      const dirs: [string, number][] = [['N', Math.PI], ['E', -Math.PI / 2], ['S', 0], ['W', Math.PI / 2]];
      const half = cstrip.clientWidth / 2 || 170;
      const place = (ang: number) => {
        let rel = ang - yaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        if (Math.abs(rel) > Math.PI / 2) return null;
        return half - (rel / (Math.PI / 2)) * half;
      };
      let html = '';
      for (const [l, a] of dirs) { const x = place(a); if (x !== null) html += `<span class="d" style="left:${x}px">${l}</span>`; }
      for (const [icon, x, z, hot] of marks) {
        const d = Math.hypot(x - body.x, z - body.z);
        const px = place(Math.atan2(x - body.x, z - body.z));
        if (px === null) continue;
        html += `<span class="m${hot ? ' hot' : ''}" style="left:${px}px">${icon}${hot ? `<small>${Math.round(d)}m</small>` : ''}</span>`;
      }
      cstrip.innerHTML = html;
    }

    // the world map
    let mapImg: ImageData | null = null;
    function drawMap() {
      const cv = mapEl.querySelector('canvas')!;
      const c = cv.getContext('2d')!;
      const N = 250, sc = cv.width / N;
      if (!mapImg) {
        const img = c.createImageData(cv.width, cv.height);
        for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) {
          const x = (i / cv.width) * SIZE * 2 - SIZE, z = (j / cv.height) * SIZE * 2 - SIZE;
          const h = groundAt(x, z), t = terrain(x, z);
          let r = 106, g = 168, b = 74;
          if (h < WATER) { r = 74; g = 168; b = 216; }
          else if (h !== t) { r = 176; g = 166; b = 144; }
          else { const k = Math.max(0, Math.min(1, (h + 4) / 50)); r = 90 + k * 110; g = 150 + k * 60 - (h > 30 ? 30 : 0); b = 70 + k * 100; }
          const o = (j * cv.width + i) * 4;
          img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
        }
        mapImg = img;
      }
      c.putImageData(mapImg, 0, 0);
      const to = (x: number, z: number): [number, number] => [((x + SIZE) / (SIZE * 2)) * cv.width, ((z + SIZE) / (SIZE * 2)) * cv.height];
      c.font = '20px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const icon = (s: string, x: number, z: number) => { const [px, pz] = to(x, z); c.fillText(s, px, pz); };
      icon('🏠', VILLAGE.x, VILLAGE.z);
      SHRINES.forEach((s, i) => icon(w && w.shrines & (1 << i) ? '🔥' : '◈', s.x, s.z));
      icon('🐉', CRATER.x, CRATER.z);
      if (w && w.carrier < 0) icon('🏮', w.lantern[0], w.lantern[2]);
      for (let i = 0; i < others.length; i += PS) {
        if (others[i] === myId) continue;
        const [px, pz] = to(others[i + 1] / 100, others[i + 3] / 100);
        c.fillStyle = '#fff'; c.beginPath(); c.arc(px, pz, 5, 0, Math.PI * 2); c.fill();
      }
      const [mx, mz] = to(body.x, body.z);
      c.fillStyle = '#ffd23f'; c.strokeStyle = '#1a1020'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(mx + Math.sin(yaw) * 11, mz + Math.cos(yaw) * 11); c.lineTo(mx + Math.sin(yaw + 2.5) * 7, mz + Math.cos(yaw + 2.5) * 7); c.lineTo(mx + Math.sin(yaw - 2.5) * 7, mz + Math.cos(yaw - 2.5) * 7); c.closePath(); c.fill(); c.stroke();
      void sc;
    }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?emberwake=${code}#emberwake`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="ew-card"><h2>Join my Emberwake world!</h2><img class="ew-qr" alt="QR code"><p>Scan it with a phone or tablet, or open Emberwake anywhere and type the room code: <b class="ew-code">${esc(code)}</b></p><p class="ew-small">Up to ${MAX_PLAYERS} Lightbearers. ${roster.size} here now.</p><button class="ew-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.ew-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.ew-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="ew-card"><h2>🏮 Emberwake</h2>
        <label class="ew-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="ew-go" data-a="close-menu">Keep playing</button>
        <button class="ew-ghost" data-a="roles">${ROLES[myRole].icon} Change role (now ${esc(ROLES[myRole].name)})</button>
        <button class="ew-ghost" data-a="invite">📱 Invite friends (QR code)</button>
        <button class="ew-ghost" data-a="story">📖 Watch the story again</button>
        <button class="ew-ghost" data-a="music">${save.music ? '🔊 Music on' : '🔇 Music off'}</button>
        ${friend ? '<button class="ew-ghost" data-a="host-own">Host my own world</button>' : '<button class="ew-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="ew-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="ew-join"><input class="ew-codein" maxlength="12" placeholder="ROOM CODE"><button data-a="join-code">Join</button></div>
        ${host ? '<button class="ew-ghost ew-danger" data-a="reset">Start the story over (new world)</button>' : ''}
        <button class="ew-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.ew-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-cook],[data-role],[data-choice]');
      if (!b) return;
      if (b.dataset.cook !== undefined) { use('cook', Number(b.dataset.cook)); cookEl.hidden = true; return; }
      if (b.dataset.role !== undefined) {
        myRole = Number(b.dataset.role); save.role = myRole;
        use('role', myRole); writeSave(); rolesEl.hidden = true; sound('level');
        toast(`You are a ${ROLES[myRole].name}! ✨ ${ROLES[myRole].specialName}: Q or right-click.`);
        return;
      }
      if (b.dataset.choice !== undefined) { const c = talkChoices[Number(b.dataset.choice)]; closeTalk(); c?.[1](); return; }
      const a = b.dataset.a;
      if (a === 'talk-next') talkNext();
      else if (a === 'close-cook') cookEl.hidden = true;
      else if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'map') { mapEl.hidden = false; document.exitPointerLock?.(); drawMap(); }
      else if (a === 'close-map') mapEl.hidden = true;
      else if (a === 'roles') { menuEl.hidden = true; showRoles(); }
      else if (a === 'close-roles') rolesEl.hidden = true;
      else if (a === 'story') { menuEl.hidden = true; showSlides(save.ending ? [...INTRO, ...ENDING] : INTRO, 'Back to the game', () => {}); }
      else if (a === 'music') { save.music = !save.music; writeSave(); music(save.music ? (w?.phase === 'night' ? 'night' : 'day') : 'off'); showMenu(); }
      else if (a === 'night') use('night');
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'reset') {
        if (b.dataset.sure) { try { localStorage.removeItem(WORLD_KEY); } catch { /* ignore */ } host = null; menuEl.hidden = true; void startHosting(); }
        else { b.dataset.sure = '1'; b.textContent = 'Tap again to really start over'; }
      }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.ew-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });

    // ---------- what's nearby to use (E) ----------
    interface Act { label: string; go: () => void; hold?: boolean }
    function nearbyAction(): Act | null {
      if (!w || myDown) return null;
      const d = (x: number, z: number) => Math.hypot(x - body.x, z - body.z);
      // a friend who's down
      for (let i = 0; i < others.length; i += PS) {
        if (others[i] === myId || !others[i + 8]) continue;
        if (d(others[i + 1] / 100, others[i + 3] / 100) < 2.6) { const id = others[i]; return { label: `Hold E: help ${roster.get(id)?.name ?? 'them'} up`, go: () => use('revive', id), hold: true }; }
      }
      if (w.carrier < 0 && w.quest > 0 && d(w.lantern[0], w.lantern[2]) < 3) return { label: 'E: Pick up the Last Lantern', go: () => use('lantern') };
      for (let i = 0; i < NPCS.length; i++) if (d(NPCS[i].x, NPCS[i].z) < 3.6 && Math.abs(body.y - groundAt(NPCS[i].x, NPCS[i].z)) < 3) return { label: `E: Talk to ${NPCS[i].name}`, go: () => talkTo(i) };
      if (d(POT.x, POT.z) < 3.2) return { label: 'E: Cook at Pip\'s pot', go: openCook };
      if (d(BOARD.x, BOARD.z) < 3.4) return { label: 'E: The Lantern Relay board', go: () => talkTo(2) };
      for (let i = 0; i < PLOTS.length; i++) {
        if (d(PLOTS[i].x, PLOTS[i].z) > 2.4) continue;
        const r = w.plots[i], t = hostTime();
        if (r === 0) return { label: 'E: Plant a glowpumpkin', go: () => use('plot', i) };
        if (r <= t) return { label: 'E: Harvest the glowpumpkin 🎃', go: () => use('plot', i) };
        return { label: `Growing… ${Math.ceil(r - t)}s`, go: () => {} };
      }
      for (let i = 0; i < SHRINES.length; i++) {
        if (d(SHRINES[i].x, SHRINES[i].z) > 5 || w.shrines & (1 << i)) continue;
        return w.carrier === myId ? { label: `E: Light the ${SHRINE_NAMES[i]} 🔥`, go: () => use('shrine', i) } : { label: `Bring the Last Lantern to light the ${SHRINE_NAMES[i]}`, go: () => {} };
      }
      for (let i = 0; i < BUILD_SPOTS.length; i++) {
        if (d(BUILD_SPOTS[i].x, BUILD_SPOTS[i].z) > 3.2 || body.y < WALL.top - 1) continue;
        const lv = w.ballistas[i];
        if (lv >= 2) return { label: 'A big ballista (max level)', go: () => {} };
        return { label: `E: ${lv ? 'Upgrade' : 'Build a'} ballista (🔥 ${lv ? BALLISTA.up : BALLISTA.cost})`, go: () => use('build', i) };
      }
      for (let i = 0; i < LAMP_SPOTS.length; i++) {
        if (d(LAMP_SPOTS[i].x, LAMP_SPOTS[i].z) > 2.4 || w.lamps[i]) continue;
        return { label: `E: Light a Pumpkin Lamp (🎃 ${PUMPKIN_LAMP.cost}) · burns shadows until dawn`, go: () => use('lamp', i) };
      }
      return null;
    }

    function passLantern() {
      if (!w || w.carrier !== myId) return;
      let best = -1, bd = 5;
      for (let i = 0; i < others.length; i += PS) {
        if (others[i] === myId || others[i + 8]) continue;
        const dd = Math.hypot(others[i + 1] / 100 - body.x, others[i + 3] / 100 - body.z);
        if (dd < bd) { bd = dd; best = others[i]; }
      }
      if (best >= 0) use('pass', best);
      else toast('Stand next to a friend to pass them the Lantern');
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false, jumpPressed = false, usePressed = false, useHeld = false, sprintToggle = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !cookEl.hidden || !inviteEl.hidden || !menuEl.hidden || !mapEl.hidden || !rolesEl.hidden || !slidesEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); if (k === 'e') useHeld = false; return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!slidesEl.hidden) return;
        if (!talkEl.hidden) closeTalk();
        else if (!cookEl.hidden) cookEl.hidden = true;
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!mapEl.hidden) mapEl.hidden = true;
        else if (!rolesEl.hidden && save.role >= 0) rolesEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      if (e.repeat && k !== 'e') return;
      keys.add(k);
      if (k === 'e') { if (!talkNext()) { usePressed = true; useHeld = true; } }
      else if (k === ' ') { jumpPressed = true; e.preventDefault(); }
      else if (k === 'q') special();
      else if (k === 'f') attack();
      else if (k === 'g') passLantern();
      else if (k === 'm') { if (mapEl.hidden) { mapEl.hidden = false; document.exitPointerLock?.(); drawMap(); } else mapEl.hidden = true; }
      else if (k === 'c') { if (rolesEl.hidden) showRoles(); else if (save.role >= 0) rolesEl.hidden = true; }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (!talkEl.hidden) { talkNext(); return; }
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) { atkHeld = true; attack(); }
      if (e.button === 2) special();
    });
    const onUp = (e: MouseEvent) => { if (!touchMode && e.button === 0) atkHeld = false; };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * 0.0025;
      pitch = Math.max(-1.1, Math.min(0.75, pitch - e.movementY * 0.0025));
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => { camDist = Math.max(2.5, Math.min(11, camDist + Math.sign(e.deltaY) * 0.6)); }, { passive: true });

    const stickEl = $('.ew-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, stickX = 0, stickY = 0, sx0 = 0, sy0 = 0, lookId = -1, lx0 = 0, ly0 = 0;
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
          pitch = Math.max(-1.1, Math.min(0.75, pitch - (t.clientY - ly0) * 0.006));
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
    const tb = (sel: string, down: () => void, up?: () => void) => {
      const b = $(sel);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); down(); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); up?.(); }, { passive: false });
    };
    tb('.t-atk', () => { atkHeld = true; attack(); }, () => { atkHeld = false; });
    tb('.t-sp', () => special());
    tb('.t-jump', () => { jumpPressed = true; });
    tb('.t-use', () => { if (!talkNext()) { usePressed = true; useHeld = true; } }, () => { useHeld = false; });
    tb('.t-run', () => { sprintToggle = !sprintToggle; $('.t-run').classList.toggle('on', sprintToggle); });

    // ---------- fighting ----------
    function aimFrom() {
      const ox = body.x + Math.sin(face) * 0.3, oy = body.y + 1.45, oz = body.z + Math.cos(face) * 0.3;
      const p = view.aimPoint();
      return { ox, oy, oz, dx: p.x - ox, dy: p.y - oy, dz: p.z - oz };
    }
    function attack() {
      const t = now();
      const role = ROLES[myRole];
      if (t < cdAtk || myDown || myId < 0 || popOpen() || !talkEl.hidden || body.mode === M.glide || body.mode === M.climb) return;
      if (w?.race.on) return;
      cdAtk = t + role.cd;
      face = yaw; faceCamUntil = t + 0.7;
      swing++;
      sound(role.melee ? 'swing' : role.weapon === 'staff' ? 'orb' : role.weapon === 'lute' ? 'note' : 'twang');
      send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw: face, mode: body.mode }, true);
      send({ t: 'atk', ...aimFrom() });
    }
    function special() {
      const t = now();
      const role = ROLES[myRole];
      if (t < cdSp || myDown || myId < 0 || popOpen() || w?.race.on) return;
      cdSp = t + role.specialCd;
      face = yaw; faceCamUntil = t + 0.7;
      if (role.special === 'dash') dashT = 0.24;
      sound(role.special === 'volley' ? 'twang' : role.special === 'turret' ? 'build' : role.special);
      send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw: face, mode: body.mode }, true);
      send({ t: 'sp', ...aimFrom() });
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, reviveSent = 0, mistToast = 0, ringSent = -1, lastEv = 0;
    const focus = new Vector3();
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function lightNow() {
      if (!w) return { day: 1, sun: 0.4, sunset: 0, done: false };
      const t = hostTime(), left = Math.max(0, w.endAt - t), done = w.quest >= 7;
      if (w.phase === 'day') {
        const len = dayLength(w.night, [0, 1, 2].filter((i) => w!.shrines & (1 << i)).length, done) + (w.race.on ? 160 : 0);
        const p = Math.max(0, Math.min(1, 1 - left / len));
        const sunset = Math.max(0, Math.min(1, (30 - left) / 30));
        return { day: 1 - sunset * 0.65, sun: 0.08 + p * 0.84, sunset, done };
      }
      if (w.phase === 'night') return { day: 0, sun: 1.2, sunset: 0, done };
      const k = 1 - left / 6;
      return { day: 0.2 + k * 0.8, sun: 0.04 + k * 0.05, sunset: 1 - k, done };
    }
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      if (!hud.hidden && myId >= 0 && w) {
        if (!talkEl.hidden && Math.hypot(body.x - talkX, body.z - talkZ) > 3) closeTalk();
        const blocked = popOpen();
        let fwd = 0, side = 0;
        if (!blocked && !myDown) {
          if (keys.has('w') || keys.has('arrowup')) fwd += 1;
          if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
          if (keys.has('d')) side += 1;
          if (keys.has('a')) side -= 1;
          if (keys.has('arrowleft')) yaw += 2.4 * dt;
          if (keys.has('arrowright')) yaw -= 2.4 * dt;
          if (stickId >= 0) { fwd = -stickY; side = stickX; }
        }
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
        let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        let slow = 1;
        if (dashT > 0) { dashT -= dt; mx = Math.sin(face) * 1; mz = Math.cos(face) * 1; slow = 4.2; }
        const inp = { mx, mz, jump: jumpPressed && !blocked, glide: jumpPressed && !blocked, sprint: (keys.has('shift') || sprintToggle) && !blocked, yaw };
        jumpPressed = false;
        if (!myDown) {
          const ev = move(body, inp, dt, slow);
          if (ev && t - lastEv > 0.15) { lastEv = t; sound(ev); }
        }
        // the dark mist around the crater until the shrines are lit
        const dc = Math.hypot(body.x - CRATER.x, body.z - CRATER.z);
        if (w.shrines !== 7 && dc < CRATER.rim + 3) {
          const k = (CRATER.rim + 3.2) / dc;
          body.x = CRATER.x + (body.x - CRATER.x) * k; body.z = CRATER.z + (body.z - CRATER.z) * k;
          body.y = Math.max(body.y, groundAt(body.x, body.z));
          if (t > mistToast) { mistToast = t + 5; toast('🌑 The dark mist is too thick. Light the three shrines first!'); }
        }
        // face where you walk, or where you aim
        if (t < faceCamUntil) face = yaw;
        else if (ml > 0.2 && body.mode !== M.climb) {
          const want = body.mode === M.glide ? yaw : Math.atan2(mx, mz);
          let d = want - face;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          face += d * Math.min(1, dt * 12);
        } else if (body.mode === M.climb) face = Math.atan2(body.cdx, body.cdz);
        if (!blocked && atkHeld) attack();
        if (t - lastSend > 0.05) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw: face, mode: body.mode }, true);
        }
        // using things
        const act = nearbyAction();
        promptEl.hidden = !act || blocked;
        if (act && !blocked) {
          if (promptEl.textContent !== act.label) promptEl.textContent = act.label;
          if (usePressed && !act.hold) act.go();
          if (act.hold && useHeld && t - reviveSent > 0.22) { reviveSent = t; act.go(); }
        }
        usePressed = false;
        // the relay rings
        if (w.race.on && hostTime() > w.race.startAt) {
          const n = w.race.next[myId] ?? 0;
          view.setNextRing(n);
          const r = RINGS[n];
          if (r && ringSent !== n && Math.hypot(body.x - r[0], body.y + 1 - (groundAt(r[0], r[2]) + r[1]), body.z - r[2]) < r[3] + 1.5) { ringSent = n; send({ t: 'use', what: 'ring', i: n }); sound('ring'); }
          if (n === 0) ringSent = ringSent > 0 ? -1 : ringSent;
          raceEl.hidden = false;
          raceEl.textContent = n >= RINGS.length ? '🏁 Finished!' : `Ring ${n + 1} / ${RINGS.length}`;
        } else if (w.race.on) {
          raceEl.hidden = false; ringSent = -1;
          const c = Math.ceil(w.race.startAt - hostTime());
          raceEl.textContent = c > 0 ? `${c}…` : 'GO!';
          view.setNextRing(0);
        } else raceEl.hidden = true;
        // everyone to draw
        const list: ShownP[] = [];
        for (let i = 0; i < others.length; i += PS) {
          const id = others[i];
          if (id === myId) continue;
          const r = roster.get(id);
          if (!r) continue;
          list.push({ id, me: false, name: r.name, look: r.look, role: others[i + 10], x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100, mode: others[i + 5], hp: others[i + 6], max: others[i + 7], down: !!others[i + 8], swing: others[i + 9], flags: others[i + 11] });
        }
        list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), role: myRole, x: body.x, y: body.y, z: body.z, yaw: face, mode: body.mode, hp: myHp, max: myMax, down: myDown, swing, flags: myFlags });
        view.setPeople(list, dt);
        view.setEnemies(es, dt);
        view.setProjectiles(pr);
        view.setTurrets(ts);
        view.setWorld(w, hostTime(), w.carrier === myId);
        view.setLight(lightNow(), focus.set(body.x, body.y, body.z));
        view.frame(dt, { x: body.x, y: body.y, z: body.z, yaw, pitch, dist: body.mode === M.glide ? camDist + 2 : camDist });
        // the HUD
        if (t - lastHud > 0.2) { lastHud = t; drawClock(); drawTeam(); drawQuest(); drawBoss(); drawRes(); if (!mapEl.hidden) drawMap(); }
        drawCompass();
        hpEl.querySelector<HTMLElement>('.ew-bar i')!.style.width = `${Math.max(0, (myHp / myMax) * 100)}%`;
        hpEl.querySelector<HTMLElement>('.ew-xp i')!.style.width = `${Math.min(100, (myXp / xpFor(myLv)) * 100)}%`;
        hpEl.querySelector('span')!.textContent = `${ROLES[myRole].icon} Lv ${myLv} · ❤️ ${myHp} / ${myMax}${myFlags & 2 ? ' · 🍲 warm' : ''}`;
        hpEl.classList.toggle('low', myHp < myMax * 0.3);
        const st = body.stamina / STAMINA;
        stamEl.classList.toggle('show', st < 0.999);
        stamEl.classList.toggle('low', st < 0.25);
        stamFg.style.strokeDashoffset = String(100.5 * (1 - st));
        const role = ROLES[myRole];
        const spLeft = Math.max(0, cdSp - t);
        const sk = `<b>✨ ${esc(role.specialName)}</b>${spLeft > 0 ? `<i>${Math.ceil(spLeft)}s</i>` : `<i class="ready">${touchMode ? 'ready' : 'Q'}</i>`}`;
        if (skillEl.innerHTML !== sk) skillEl.innerHTML = sk;
        downEl.hidden = !myDown;
        if (myDown) downEl.textContent = `💫 You're down! A friend can help you up, or you'll wake at the nearest fire in ${Math.max(1, Math.ceil(12 - (t - downAt)))}…`;
      } else {
        view.setEnemies([], dt);
        const a = t * 0.05;
        view.setLight({ day: 0.75, sun: 0.85, sunset: 0.7, done: false }, focus.set(0, 30, 120));
        view.frame(dt, { x: Math.sin(a) * 40, y: 22, z: 120 + Math.cos(a) * 40, yaw: a + Math.PI, pitch: -0.18, dist: 6 });
      }
    }
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __ew: unknown }).__ew = {
      host: () => host, world: () => w, body: () => body, view,
      tp: (x: number, z: number, y?: number) => { body = newBody(x, z); if (y !== undefined) body.y = y; },
      look: (ya: number, pi: number) => { yaw = ya; pitch = pi; },
    };

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('emberwake');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('emberwake');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
      screen.innerHTML = `<div class="ew-card">${title}<p class="ew-spin">Joining…</p></div>`;
    } else startOrLobby();

    return () => {
      alive = false;
      writeSave();
      music('off');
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

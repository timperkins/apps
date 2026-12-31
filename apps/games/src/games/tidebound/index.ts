// Tidebound, one of the six "a little bit of every game" ideas Tim picked: the Great Lighthouse sank and became the
// Drowned Lantern, a ghost leviathan. Up to 8 crewmates sail the Second Chance with old Captain Bram, island to island,
// each one a different kind of game (a dive temple with a ring puzzle, a festival barrel race, ghost-ship cannon
// battles, fishing and ship upgrades), to gather the Tide Pearls and face the Drowned Lantern in the storm.
//
// Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby otherwise, a 📱 QR
// invite link and codes, Party tickets, Shift+click to host. The host's game is the real one (sim.ts).
import './style.css';
import * as THREE from 'three';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import { onBoost } from '../../hub/boosts';
import {
  BARREL_SPEED, FISH, NPCS, PEARLS, PLAYER_HP, RING_NAMES, STORIES, SYMBOLS, RING_ANSWER, TALK, TREASURES, UPGRADES, MAP_PRICE, MAX_MAPS, hullMax, pearlCount, pickFish, questFor,
  type Fish, type Flags, type Line, type Ups,
} from './data';
import { BALL_SPEED, CHESTS, EK, ES, Host, MAX_PLAYERS, PS, cleanSave, isBeast, freshSave, logHit, type Mode, type RaceState, type Save, type ToFriend, type ToHost } from './sim';
import { BEASTS, JOB_ICONS, RANKS, RELICS, SHOTS, WON_RELICS, jobText, rankOf, type Job } from './voyage';
import { View, type ShownP } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import {
  BRAM_SPOT, CORAL_ANCHOR, CORAL_CHANNEL, DECK_Y, DIG_SPOTS, GATES, GATE_R, HAVEN_DOCK, LEVERS, LOGS, MARKET_DOCK, MASTS, NEST_Y, PEDESTAL, PLACES, QUARTER_Y, STATIONS, TABLETS, TEMPLE, VENTS,
  blocked, clampDeck, deckY, floorAt, fogAt, groundAt, hullHalf, logAt, stormAt, toLocal, toWorld,
} from './world';
import { musicIsOn, setSea, sound, startSea, stopSea, toggleMusic } from './audio';

const GAME_ID = 'tidebound';
const TITLE = 'Tidebound';
const NAME_KEY = 'tidebound-name';
const SAVE_KEY = 'tidebound-v1';
const BAG_KEY = 'tidebound-bag';
const SEEN_KEY = 'tidebound-seen';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const md = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const DAY_SECS = 600;

function loadSave(): Save {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null'); if (s) return cleanSave(s); } catch { /* fresh */ }
  return freshSave();
}
function loadBag(): Record<string, number> {
  try { const b = JSON.parse(localStorage.getItem(BAG_KEY) ?? '{}'); if (b && typeof b === 'object') return b; } catch { /* empty */ }
  return {};
}
function loadSeen(): { intro: boolean; tablets: number[] } {
  try { const s = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null'); if (s) return { intro: !!s.intro, tablets: Array.isArray(s.tablets) ? s.tablets : [] }; } catch { /* none */ }
  return { intro: false, tablets: [] };
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="tb">
      <canvas class="tb-canvas"></canvas>
      <div class="tb-under"></div>
      <div class="tb-hurt"></div>
      <div class="tb-hud" hidden>
        <div class="tb-quest"><div class="tb-compass"><i></i></div><div class="tb-qtext"></div></div>
        <div class="tb-left"><div class="tb-box tb-coins"></div><div class="tb-box tb-pearls"></div></div>
        <div class="tb-right"><div class="tb-btns"><button data-a="map" title="Map (M)">🗺️</button><button data-a="log" title="Captain's log: bounties and relics (L)">📌</button><button data-a="bag" title="Fish bag (I)">🎒</button><button data-a="music" title="Music">🎵</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div><div class="tb-box tb-crew"></div></div>
        <div class="tb-bars"><div class="tb-bar tb-hp"><span></span><i></i></div><div class="tb-bar tb-hull"><span></span><i></i></div></div>
        <div class="tb-boss" hidden><b></b><div><i></i></div><small></small></div>
        <div class="tb-shots" hidden></div>
        <div class="tb-race" hidden></div>
        <div class="tb-marker" hidden>✦<small></small></div>
        <div class="tb-cross" hidden></div>
        <div class="tb-prompt" hidden></div>
        <div class="tb-fishui" hidden><div class="tb-reel"><i class="zone"></i><i class="fish">🐟</i></div><div class="tb-reelbar"><i></i></div><small>Hold F (or the 🎣 button) to keep the fish in the green!</small></div>
        <div class="tb-bite" hidden>❗</div>
        <div class="tb-toasts"></div>
        <div class="tb-banner" hidden></div>
        <div class="tb-ko" hidden></div>
        <div class="tb-say" hidden></div>
        <div class="tb-touch"><div class="tb-stick"><i></i></div><button class="tb-t" data-t="up">⤒</button><button class="tb-t" data-t="down">⤓</button><button class="tb-t" data-t="use">✋</button><button class="tb-t" data-t="atk">🗡️</button><button class="tb-t" data-t="fish">🎣</button></div>
        <div class="tb-hint"></div>
      </div>
      <div class="tb-pop tb-talk" hidden></div>
      <div class="tb-pop tb-shop" hidden></div>
      <div class="tb-pop tb-log" hidden></div>
      <div class="tb-pop tb-map" hidden></div>
      <div class="tb-pop tb-invite" hidden></div>
      <div class="tb-pop tb-menu" hidden></div>
      <div class="tb-story" hidden></div>
      <div class="tb-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.tb')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.tb-canvas');
    const hud = $('.tb-hud'), screen = $('.tb-screen'), questEl = $('.tb-qtext'), compassEl = $('.tb-compass i'), coinsEl = $('.tb-coins'), pearlsEl = $('.tb-pearls'), crewEl = $('.tb-crew');
    const hpEl = $('.tb-hp'), hullEl = $('.tb-hull'), bossEl = $('.tb-boss'), raceEl = $('.tb-race'), markerEl = $('.tb-marker'), crossEl = $('.tb-cross');
    const promptEl = $('.tb-prompt'), fishUi = $('.tb-fishui'), biteEl = $('.tb-bite'), toastsEl = $('.tb-toasts'), bannerEl = $('.tb-banner'), koEl = $('.tb-ko'), sayEl = $('.tb-say'), hintEl = $('.tb-hint');
    const talkEl = $('.tb-talk'), shopEl = $('.tb-shop'), logEl = $('.tb-log'), shotsEl = $('.tb-shots'), mapEl = $('.tb-map'), inviteEl = $('.tb-invite'), menuEl = $('.tb-menu'), storyEl = $('.tb-story'), underEl = $('.tb-under'), hurtEl = $('.tb-hurt');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    const view = new View(canvas, touchMode);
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
    let others: number[] = [], es: number[] = [], pr: number[] = [], lk: number[] = [], cn: number[] = [], rc: number[] = [];
    let sh = [HAVEN_DOCK.ship.x * 100, HAVEN_DOCK.ship.z * 100, 0, 0, 300, 300, 0, 0, 0];
    let flags: Flags = freshSave().flags, coins = 0, ups: Ups = freshSave().ups, rings = [0, 0, 0], chests: number[] = [], drops: number[] = [];
    let maps: number[] = [], owned: string[] = [], paint: [string, string] = ['sail-classic', 'flag-tide'], digs: Record<number, number> = {};
    let renown = 0, worn: string[] = [], jobs: Job[] = [], jobsDone = 0, fl: number[] = [], shot = 0, gustOn = false;
    const mapRoom = () => (worn.includes('keep-compass') ? 5 : MAX_MAPS);
    let race: RaceState = { ph: 'off', t0: 0, ng: {}, order: [] }, bossOn = false, day0 = 0;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    const bag = loadBag();
    const seen = loadSeen();
    const writeSeen = () => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* full */ } };
    const writeBag = () => { try { localStorage.setItem(BAG_KEY, JSON.stringify(bag)); } catch { /* full */ } };

    // me
    let mode: Mode = 0;
    const me = { x: 0, y: DECK_Y, z: 0, vy: 0, ground: true };
    let yaw = 0, pitch = -0.15, hp = PLAYER_HP, dead = false, swing = 0, atkCd = 0, station = -1, anim = 0, digT = 0;
    let camYaw = 0, camPitch = 0.35; // helm/nest camera
    let aimYaw = 0, aimPitch = 0.12, sail = 0, turn = 0;
    let racer = { speed: 0, hop: 0, vy: 0 };

    const writeSave = () => {
      if (!host) return;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(host.save)); } catch { /* full */ }
    };
    addEventListener('games:save', writeSave);
    addEventListener('pagehide', writeSave);
    const saveTimer = window.setInterval(writeSave, 15000);

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Sailor ${Math.floor(Math.random() * 900 + 100)}`;

    // ---------- messages from the host ----------
    let lastPearls = -1, lastBoss = false;
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': {
          const was = race.ph;
          flags = m.flags; coins = m.coins; ups = m.ups; rings = m.rings; chests = m.chests; race = m.race; bossOn = m.boss; day0 = m.day0; drops = m.drops;
          maps = m.maps ?? []; owned = m.owned ?? []; paint = m.paint ?? paint; digs = m.digs ?? {};
          renown = m.renown ?? 0; worn = m.worn ?? []; jobs = m.jobs ?? []; jobsDone = m.done ?? 0;
          view.setPaint(paint[0], paint[1]); view.setMaps(maps.map((k) => DIG_SPOTS[k]));
          view.setDigs(maps.map((k) => DIG_SPOTS[k]), maps.map((k) => digs[k] ?? 0));
          const pearls = pearlCount(flags);
          if (lastPearls >= 0 && pearls > lastPearls) {
            sound('pearl');
            const which = PEARLS.find((p) => flags[p.id] && !(lastFlags as Flags)[p.id]);
            if (which) banner(`✨ ${which.name}`, `${pearls} of 7 Tide Pearls found`);
            recordBest(GAME_ID, 'Tide Pearls', pearls);
            if (pearls < 3) setTimeout(() => showSay(TALK.bramPearl), 2500);
          }
          if (flags.boss && !lastBoss && lastPearls >= 0) { recordStat(GAME_ID, 'Chapters finished'); partyRoundOver(GAME_ID); }
          lastBoss = flags.boss;
          lastPearls = pearls;
          lastFlags = { ...flags };
          if (was !== 'go' && race.ph === 'go') { banner('GO!', 'Paddle through every gate!'); sound('go'); }
          if (race.ph === 'results' && was !== 'results') sound('win');
          drawTop();
          if (!shopEl.hidden) drawShop();
          if (!logEl.hidden) drawLog();
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, look] of m.ps) roster.set(id, { name, look });
          drawCrew();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps; es = m.es; pr = m.pr; lk = m.lk; cn = m.cn; rc = m.rc; sh = m.sh; fl = m.fl ?? [];
          if (!!sh[9] && !gustOn) { sound('swing'); toast('💨 Full wind in the sails!'); }
          gustOn = !!sh[9];
          for (let i = 0; i < m.ps.length; i += PS) if (m.ps[i] === myId) { const s = m.ps[i + 8]; if (s !== station && station >= 0 && s < 0) station = -1; }
          break;
        }
        case 'hp': {
          if (m.hp < hp && !m.dead) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 80); sound('hurt'); }
          if (m.dead && !dead) { koEl.hidden = false; koEl.textContent = 'Knocked out! Back on the ship in 3…'; station = -1; stopFishing(); }
          hp = m.hp; dead = m.dead;
          if (!dead) koEl.hidden = true;
          break;
        }
        case 'tp': {
          mode = m.m; me.x = m.x; me.y = m.y; me.z = m.z; me.vy = 0;
          if (m.yaw !== undefined) yaw = m.yaw;
          station = -1; stopFishing();
          racer = { speed: 0, hop: 0, vy: 0 };
          if (mode === 2) { yaw = Math.atan2(GATES[1].x - me.x, GATES[1].z - me.z) * 0 + Math.atan2(GATES[0].x - me.x, GATES[0].z - me.z); }
          break;
        }
        case 'fx': onFx(m); break;
        case 'msg': toast(m.text); break;
        case 'say': { const lines = TALK[m.lines]; if (lines) showSay(lines); break; }
        case 'story': showStory(m.id); if (m.id === 'home') { recordStat(GAME_ID, 'Lighthouses raised'); partyRoundOver(GAME_ID); } break;
        case 'job':
          if (m.rank >= 0) { const k = RANKS[m.rank]; setTimeout(() => { banner(`${k.e} You are a ${k.name}!`, k.perk); sound('win'); }, m.text ? 1500 : 0); recordBest(GAME_ID, 'Captain rank', m.rank + 1); }
          else { toast(`📌 Bounty done: ${m.text}! +${m.pay} coins, +1 renown`); sound('coin'); recordStat(GAME_ID, 'Bounties finished'); }
          break;
        case 'beast': { const b = BEASTS[m.i]; banner(`${b.e} ${b.name}`, b.about); sound('roar'); break; }
        case 'found': {
          const t = TREASURES.find((x) => x.id === m.id);
          sound('pearl');
          banner(t ? `${t.e} ${t.name}!` : '💰 Treasure!', t ? `${m.by} dug it up${t.kind === 'keep' ? ' for the Treasure Log' : `: hoist it from 🎒 Paint`} · +${m.coins} 🪙` : `${m.by} dug up 🪙 ${m.coins}`);
          recordStat(GAME_ID, 'Treasures dug up');
          break;
        }
      }
    }
    let lastFlags: Flags = { ...flags };

    function onFx(m: Extract<ToFriend, { t: 'fx' }>) {
      view.fx(m.k, m.x, m.y, m.z, m.n);
      const [mx, , mz] = myWorld();
      const d = Math.hypot(m.x - mx, m.z - mz), near = Math.max(0.15, Math.min(1, 1 - d / 160));
      if (m.k === 'cannon' || m.k === 'gcannon') sound('cannon', near);
      else if (m.k === 'boom' || m.k === 'shiphit') sound('boom', near);
      else if (m.k === 'splash') sound('splash', near * 0.7);
      else if (m.k === 'hit') sound('hit', near);
      else if (m.k === 'sink') { sound('ghost'); sound('coin'); recordStat(GAME_ID, 'Ghost ships sunk'); }
      else if (m.k === 'ko') sound('coin', near);
      else if (m.k === 'chest') sound('chest');
      else if (m.k === 'ring') sound('lever', near);
      else if (m.k === 'door') { sound('door'); banner('The Ring Door opens!', 'The Pearl of Courage is inside'); }
      else if (m.k === 'pearl') sound('pearl');
      else if (m.k === 'ghostrise') sound('ghost', near);
      else if (m.k === 'bossrise') { sound('roar'); sound('thunder'); }
      else if (m.k === 'bossdown') sound('roar');
      else if (m.k === 'slam') sound('boom');
      else if (m.k === 'bite' || m.k === 'pinch') sound('bite', near);
      else if (m.k === 'clank') sound('lever', near);
      else if (m.k === 'guard' || m.k === 'gust') sound('bell', near);
      else if (m.k === 'burst') sound('boom', near * 0.5);
      else if (m.k === 'growl') sound('roar', near * 0.5);
      else if (m.k === 'dizzy' || m.k === 'eye') sound('go');
      else if (m.k === 'duck') { sound('bite'); sound('boom', near); }
      else if (m.k === 'fixed') sound('buy', near);
      else if (m.k === 'shipsink') sound('roar', 0.5);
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

    onBoost('cash', () => { if (!host) return false; host.save.coins += 150; host.dirty(); });
    async function startHosting() {
      leaveSession();
      host = new Host(loadSave());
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
            id = host.join(String(m.name ?? 'Sailor'), m.look);
            keyToId.set(k, id);
            idToSend.set(id, s);
            s(host.state());
            flush();
            toast(`${String(m.name ?? 'A sailor').slice(0, 14)} joined the crew!`);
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
        drawCrew();
      } catch (err) {
        console.warn('Tidebound: could not open the game to friends', err);
        toast('Sailing solo (friends can’t join right now)');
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
        toast(autoJoinOn() ? 'The captain left. Finding another crew…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, look: getCharacter() });
      showGame();
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { link.close(); friend = null; if (autoJoinOn()) void autoStart(true); else showLobby('That crew is full.'); } }, 1500);
    }

    function leaveSession() {
      writeSave();
      clearInterval(hostTimer); clearInterval(snapTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear();
      others = []; es = []; pr = []; lk = []; rc = []; code = ''; myId = -1; clockOffset = null;
      station = -1; dead = false; hp = PLAYER_HP; lastPearls = -1;
    }

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    const title = `<h1>TIDEBOUND<small>The sea took your home. Now take it back.</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      const s = loadSave();
      const pearls = pearlCount(s.flags);
      screen.innerHTML = `<div class="tb-card tb-lobby">${title}
        <label class="tb-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="tb-go" data-l="host">Captain a ship<small>${s.flags.talked ? `Your voyage: ${pearls} of 7 pearls · 🪙 ${s.coins}` : 'Start a new voyage. Friends can join your crew'}</small></button>
        <button class="tb-ghost" data-l="auto">Join any crew</button>
        <div class="tb-join"><input class="tb-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="tb-online"><b>Ships sailing now</b><div class="tb-online-list">Looking…</div></div>
        <p class="tb-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="tb-tip">Up to 8 players. Scan a friend’s 📱 QR code to join their crew.</p>
        <button class="tb-ghost" data-l="story">📖 Watch the story</button>
        <button class="tb-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.tb-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.tb-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.tb-name input')!;
      nameIn.onchange = () => { savedName = nameIn.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
      let busy = false;
      const join = (c: string) => {
        if (busy || !c) return;
        busy = true; say('Joining…');
        startJoining(c).catch((err) => { busy = false; say(err instanceof Error ? err.message : 'Couldn’t join that crew'); });
      };
      card.onclick = (e) => {
        const t = e.target as HTMLElement;
        const c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (c) { join(c); return; }
        const a = t.closest<HTMLElement>('[data-l]')?.dataset.l;
        if (a === 'exit') onExit();
        else if (a === 'story') showStory('intro');
        else if (busy) return;
        else if (a === 'host') { busy = true; void startHosting(); }
        else if (a === 'auto') { busy = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.tb-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.tb-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}’s ship</b><span>${g.players} / 8 crew</span></button>`).join('')
          : '<i>No ships sailing right now. Captain one!</i>';
      }).catch(() => { const list = card.querySelector('.tb-online-list'); if (list) list.textContent = 'Couldn’t load the list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="tb-card">${title}<p class="tb-spin">Looking for a crew to join…</p>
        <button class="tb-ghost" data-a="host-now">Captain my own ship</button><button class="tb-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.tb-spin')!.textContent = `Joining ${g.name}’s crew…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Tidebound: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      startSea();
      drawTop(); drawCrew();
      hintEl.textContent = touchMode
        ? 'Left: move · drag right: look · ✋ use · 🗡️ attack · 🎣 fish · ⤒ jump/swim up · ⤓ dive'
        : 'Click to look around · WASD move · E use · click attack · F fish · Space jump/swim up · Shift run/dive · M map · L captain’s log';
      setTimeout(() => { hintEl.textContent = ''; }, 16000);
      if (!seen.intro) { seen.intro = true; writeSeen(); showStory('intro'); }
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'tb-toast';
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
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 4000);
    }

    // broadcast lines float by on their own, so nobody has to stop sailing
    let sayQueue: Line[] = [], sayTimer = 0;
    function showSay(lines: Line[]) {
      sayQueue.push(...lines);
      if (!sayTimer) nextSay();
    }
    function nextSay() {
      const l = sayQueue.shift();
      if (!l) { sayEl.hidden = true; sayTimer = 0; return; }
      const who = NPCS[l.who as keyof typeof NPCS];
      sayEl.hidden = false;
      sayEl.innerHTML = `<span class="tb-face">${who?.e ?? '💬'}</span><div><b>${esc(who?.name ?? '')}</b><p>${esc(l.text)}</p></div>`;
      sound('talk');
      sayTimer = window.setTimeout(nextSay, Math.max(3500, l.text.length * 55));
    }

    // talking to someone: click through the lines, then maybe do something
    let talkLines: Line[] = [], talkThen: (() => void) | null = null, talkButtons = '';
    function talk(lines: Line[], then: (() => void) | null = null, buttons = '') {
      talkLines = [...lines]; talkThen = then; talkButtons = buttons;
      document.exitPointerLock?.();
      nextTalk();
    }
    function nextTalk() {
      const l = talkLines.shift();
      if (!l) {
        talkEl.hidden = true;
        const f = talkThen; talkThen = null;
        f?.();
        return;
      }
      const who = NPCS[l.who as keyof typeof NPCS];
      talkEl.hidden = false;
      const last = !talkLines.length;
      talkEl.innerHTML = `<div class="tb-talkcard"><span class="tb-face big">${who?.e ?? '💬'}</span><div class="tb-talkbody"><b>${esc(who?.name ?? '')}</b><p>${md(l.text)}</p>
        <div class="tb-talkbtns">${last && talkButtons ? talkButtons : ''}<button class="tb-go" data-a="talk-next">${last ? (talkButtons ? 'Bye' : 'OK') : 'Next ▶'}</button></div></div></div>`;
      sound('talk');
    }

    // the story, with Tim's concept pictures
    let storyPanels: { img: string; text: string }[] = [], storyI = 0, storyTyping = 0;
    function showStory(id: string) {
      const p = STORIES[id];
      if (!p) return;
      storyPanels = p; storyI = 0;
      document.exitPointerLock?.();
      storyEl.hidden = false;
      drawStory();
    }
    function drawStory() {
      const p = storyPanels[storyI];
      if (!p) { storyEl.hidden = true; return; }
      storyEl.innerHTML = `<div class="tb-storyimg" style="background-image:url('${p.img}')"></div><div class="tb-storyshade"></div>
        <div class="tb-storytext"><p></p><div class="tb-storybtns"><button class="tb-ghost" data-a="story-skip">Skip</button><button class="tb-go" data-a="story-next">${storyI === storyPanels.length - 1 ? 'Set sail ⛵' : 'Next ▶'}</button></div></div>`;
      const img = storyEl.querySelector<HTMLElement>('.tb-storyimg')!;
      img.animate([{ transform: 'scale(1.12) translate(2%, 1%)' }, { transform: 'scale(1.02) translate(-1%, -1%)' }], { duration: 14000, fill: 'forwards', easing: 'ease-out' });
      const pEl = storyEl.querySelector('p')!;
      let n = 0;
      clearInterval(storyTyping);
      storyTyping = window.setInterval(() => { n += 2; pEl.textContent = p.text.slice(0, n); if (n >= p.text.length) clearInterval(storyTyping); }, 24);
    }
    function storyNext() {
      const p = storyPanels[storyI];
      const pEl = storyEl.querySelector('p');
      if (pEl && p && pEl.textContent!.length < p.text.length) { clearInterval(storyTyping); pEl.textContent = p.text; return; }
      storyI++;
      drawStory();
    }

    function drawTop() {
      coinsEl.innerHTML = `🪙 ${coins.toLocaleString('en-US')}<span class="tb-maps" title="Treasure maps">🗺️ ${maps.length}/${mapRoom()}</span>`;
      pearlsEl.innerHTML = `${PEARLS.map((p) => `<i class="tb-pearl${flags[p.id] ? ' on' : ''}" style="--c:${p.color}" title="${esc(p.name)}: ${esc(p.where)}"></i>`).join('')}<small>Tide Pearls</small>`;
    }

    function drawCrew() {
      const html = [...roster].map(([id, r]) => {
        let st = '';
        for (let i = 0; i < others.length; i += PS) if (others[i] === id) { const s = others[i + 8]; st = s === 0 ? ' ☸️' : s >= 1 && s <= 4 ? ' 💣' : s === 5 ? ' 🔭' : others[i + 1] === 1 ? (others[i + 11] === 2 ? ' 🤿' : '') : ''; if (others[i + 10]) st = ' 💫'; }
        return `<div>${id === 1 && host === null ? '⚓' : id === myId ? '🧭' : '👤'} ${esc(r.name)}${id === myId ? ' (you)' : ''}${st}</div>`;
      }).join('') + (code ? `<div class="tb-code-tag">${host ? 'Crew code' : 'Code'} ${esc(code)}</div>` : host ? '<div class="tb-code-tag">Solo voyage</div>' : '');
      if (crewEl.innerHTML !== html) crewEl.innerHTML = html;
    }

    function bagTotal() { let t = 0; for (const [id, n] of Object.entries(bag)) t += (FISH.find((f) => f.id === id)?.price ?? 0) * n; return t; }
    function bagHtml() {
      const items = Object.entries(bag).filter(([, n]) => n > 0);
      return items.length ? `<div class="tb-bag">${items.map(([id, n]) => { const f = FISH.find((x) => x.id === id)!; return `<span>${f.e} ${esc(f.name)} ×${n} <small>🪙${f.price}</small></span>`; }).join('')}</div>` : '<p class="tb-small">Your bag is empty. Press <b>F</b> near the water to fish!</p>';
    }
    let shopWho: 'wren' | 'coralie' | null = null;
    function drawShop() {
      if (shopEl.hidden) return;
      const total = bagTotal();
      shopEl.innerHTML = `<div class="tb-card tb-shopcard"><h2>${shopWho ? `${NPCS[shopWho].e} ${esc(NPCS[shopWho].name)}` : '🎒 Bag'} <span class="tb-cash">🪙 ${coins.toLocaleString('en-US')}</span></h2>
        <p class="tb-small">The whole crew shares one purse. Upgrades are for the ship and everyone on it.</p>
        <h3>Fish bag</h3>${bagHtml()}
        ${shopWho ? `<button class="tb-go" data-a="sell" ${total ? '' : 'disabled'}>Sell all fish for 🪙 ${total}</button>
        <h3>Upgrades</h3><div class="tb-items">${UPGRADES.map((u) => {
          const lv = ups[u.id], cost = u.costs[lv];
          return `<button data-buy="${u.id}" ${cost === undefined || coins < cost ? 'disabled' : ''}><span class="tb-ic">${u.e}</span><b>${esc(u.name)}</b><small>${esc(u.about)}</small><em>Level ${lv} / ${u.costs.length}</em><i>${cost === undefined ? 'Max' : `🪙 ${cost}`}</i></button>`;
        }).join('')}</div>
        <h3>Treasure maps <small>🗺️ ${maps.length} / ${mapRoom()}</small></h3>
        <button class="tb-go" data-a="buymap" ${coins < MAP_PRICE || maps.length >= mapRoom() ? 'disabled' : ''}>🗺️ Buy a treasure map for 🪙 ${MAP_PRICE}</button>` : '<p class="tb-small">Sell fish and buy maps from Wren at Haven Rock or Coralie at the Raft Market.</p>'}
        ${paintHtml()}
        <button class="tb-ghost" data-a="close-shop">Done</button></div>`;
    }
    /** The crew's sails, flags and keepsakes: tap a sail or flag to hoist it. */
    function paintHtml() {
      const row = (kind: 'sail' | 'flag' | 'keep') => TREASURES.filter((t) => t.kind === kind).map((t) => {
        const has = owned.includes(t.id), on = paint.includes(t.id);
        const sw = t.a ? `<i class="tb-sw" style="--a:${t.a};--b:${t.b}"></i>` : '';
        return kind === 'keep'
          ? `<span class="tb-keep${has ? '' : ' locked'}" title="${has ? esc(t.name) : '???'}">${has ? t.e : '❔'}</span>`
          : `<button class="tb-paint${on ? ' on' : ''}" data-paint="${t.id}" ${has ? '' : 'disabled'} title="${has ? esc(t.name) : 'Still buried somewhere…'}">${has ? sw + t.e : '❔'}</button>`;
      }).join('');
      const n = owned.length, all = TREASURES.length;
      return `<h3>🎨 Paint the ship <small>${n} / ${all} treasures</small></h3>
        <div class="tb-paints"><b>Sails</b>${row('sail')}</div><div class="tb-paints"><b>Flags</b>${row('flag')}</div>
        <h3>📜 Treasure Log</h3><div class="tb-keeps">${row('keep')}</div>`;
    }
    // ---------- the captain's log: rank, bounties and relics ----------
    function drawLog() {
      if (logEl.hidden) return;
      const ri = rankOf(renown), rank = RANKS[ri], next = RANKS[ri + 1];
      const top = logEl.querySelector('.tb-card')?.scrollTop ?? 0;
      logEl.innerHTML = `<div class="tb-card tb-shopcard"><h2>${rank.e} ${esc(rank.name)} <span class="tb-cash">⭐ ${renown}</span></h2>
        ${next ? `<div class="tb-renown"><i style="width:${Math.min(100, ((renown - rank.at) / (next.at - rank.at)) * 100)}%"></i><span>${next.at - renown} more renown to ${next.e} ${esc(next.name)}</span></div><p class="tb-small">${esc(next.name)}: ${esc(next.perk)}</p>` : '<p class="tb-small">There is no higher rank. Every sailor knows your name!</p>'}
        <h3>📌 Bounties <small>${jobsDone} done</small></h3>
        <div class="tb-jobs">${jobs.map((j, i) => `<div><span class="tb-ic">${JOB_ICONS[j.k]}</span><div><b>${esc(jobText(j))}</b><small>${j.need > 1 ? `${j.n} / ${j.need} · ` : ''}🪙 ${j.pay * (ri >= 4 ? 2 : 1)} · ⭐ 1</small></div><button data-swap="${i}" title="Get a different one">🔄</button></div>`).join('')}</div>
        <p class="tb-small">Bounties pay by themselves the moment you finish. No hurry!</p>
        <h3>🧿 Relics on the mast <small>${worn.length} / ${rank.slots}</small></h3>
        <div class="tb-relics">${TREASURES.filter((t) => t.kind === 'keep').map((t) => {
          const has = owned.includes(t.id), on = worn.includes(t.id);
          return `<button data-wear="${t.id}" class="${on ? 'on' : ''}" ${has ? '' : 'disabled'}><span>${has ? t.e : '❔'}</span><div><b>${has ? esc(t.name) : WON_RELICS.includes(t.id) ? 'A sea monster has it' : 'Still buried somewhere'}</b><small>${has ? esc(RELICS[t.id]) : ''}</small></div></button>`;
        }).join('')}</div>
        <h3>🌊 Sea monsters</h3>
        <div class="tb-jobs">${BEASTS.map((b) => `<div><span class="tb-ic">${b.e}</span><div><b>${esc(b.name)} ${flags[b.pearl] ? '✅' : ''}</b><small>${esc(b.about)}. ${esc(b.hint)}</small></div></div>`).join('')}</div>
        <button class="tb-go" data-a="close-log">Done</button></div>`;
      logEl.querySelector('.tb-card')!.scrollTop = top;
    }
    function openLog() { logEl.hidden = false; document.exitPointerLock?.(); drawLog(); }

    function drawShots() {
      const ri = rankOf(renown), show = station >= 0 && station <= 4 && ri >= 1;
      shotsEl.hidden = !show;
      if (!show) return;
      const html = SHOTS.map((x) => `<button data-shot="${x.id}" class="${shot === x.id ? 'on' : ''}" ${x.rank <= ri ? '' : 'disabled'} title="${esc(x.about)}"><span>${x.rank <= ri ? x.e : '🔒'}</span><small>${touchMode ? '' : `${x.id + 1} · `}${esc(x.name.split(' ')[0])}</small></button>`).join('');
      if (shotsEl.dataset.h !== html) { shotsEl.dataset.h = html; shotsEl.innerHTML = html; }
    }

    function openShop(who: 'wren' | 'coralie' | null) { shopWho = who; shopEl.hidden = false; document.exitPointerLock?.(); drawShop(); }

    function drawMap() {
      mapEl.hidden = false;
      document.exitPointerLock?.();
      mapEl.innerHTML = `<div class="tb-card tb-mapcard"><h2>🗺️ The Shattered Sea</h2><canvas width="640" height="640"></canvas><button class="tb-go" data-a="close-map">Close</button></div>`;
      const c = mapEl.querySelector('canvas')!.getContext('2d')!;
      const S = 640 / 1400, X = (x: number) => 320 + x * S, Z = (z: number) => 320 + z * S;
      const g = c.createRadialGradient(320, 320, 50, 320, 320, 460);
      g.addColorStop(0, '#2a8ab0'); g.addColorStop(1, '#0d3a5a');
      c.fillStyle = g; c.fillRect(0, 0, 640, 640);
      // land
      for (let z = -700; z < 700; z += 7) for (let x = -700; x < 700; x += 7) {
        const h = groundAt(x, z);
        if (h > -6) { c.fillStyle = h > 1.2 ? (x < -300 ? '#7d828a' : '#5aa04a') : h > -1.5 ? '#e8d6a0' : 'rgba(120,220,220,.5)'; c.fillRect(X(x), Z(z), 7 * S + 0.6, 7 * S + 0.6); }
      }
      // storm
      c.fillStyle = 'rgba(30,60,50,.55)'; c.beginPath(); c.arc(X(PLACES.lantern.x), Z(PLACES.lantern.z), PLACES.lantern.r * S, 0, 7); c.fill();
      c.font = '700 13px system-ui'; c.textAlign = 'center';
      for (const p of Object.values(PLACES)) { c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 3; c.strokeText(p.name, X(p.x), Z(p.z) - p.r * S * 0.4 - 10); c.fillText(p.name, X(p.x), Z(p.z) - p.r * S * 0.4 - 10); }
      // ghosts
      for (let i = 0; i < es.length; i += ES) if (es[i + 1] === EK.ghost || es[i + 1] === EK.galleon || es[i + 1] === EK.fire) { c.fillStyle = '#5affb0'; c.beginPath(); c.arc(X(es[i + 2] / 100), Z(es[i + 4] / 100), 4, 0, 7); c.fill(); }
      // the sea monsters' corners
      c.font = '26px system-ui';
      for (const b of BEASTS) { c.fillStyle = 'rgba(120,20,60,.35)'; c.beginPath(); c.arc(X(b.x), Z(b.z), 26, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(flags[b.pearl] ? b.e : '❓', X(b.x), Z(b.z) + 9); c.font = '700 12px system-ui'; c.lineWidth = 3; c.strokeText(flags[b.pearl] ? b.name : 'Here be monsters', X(b.x), Z(b.z) + 38); c.fillText(flags[b.pearl] ? b.name : 'Here be monsters', X(b.x), Z(b.z) + 38); c.font = '26px system-ui'; }
      // where a crate has to go
      for (const j of jobs) if (j.k === 'deliver') { const d = j.s === 'market' ? PLACES.market : j.s === 'coral' ? PLACES.coral : PLACES.haven; c.font = '20px system-ui'; c.fillText('⚓', X(d.x) + 24, Z(d.z) + 6); }
      // treasure maps
      c.font = '700 20px system-ui';
      for (const k of maps) { const d = DIG_SPOTS[k]; c.fillStyle = '#ff3a3a'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeText('✖', X(d.x), Z(d.z) + 7); c.fillText('✖', X(d.x), Z(d.z) + 7); }
      // quest
      const q = questTarget();
      if (q) { c.fillStyle = '#ffd36a'; c.font = '22px serif'; c.fillText('✦', X(q[0]), Z(q[2]) + 8); }
      // the ship
      const sx = sh[0] / 100, sz = sh[1] / 100, h = sh[2] / 1000;
      c.save(); c.translate(X(sx), Z(sz)); c.rotate(-h + Math.PI);
      c.fillStyle = '#ffb040'; c.strokeStyle = '#3a2416'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, -10); c.lineTo(6, 8); c.lineTo(-6, 8); c.closePath(); c.fill(); c.stroke();
      c.restore();
      const [mx, , mz] = myWorld();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(X(mx), Z(mz), 3, 0, 7); c.fill();
    }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the captain to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?tide=${code}#tidebound`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="tb-card"><h2>Join my crew!</h2><img class="tb-qr" alt="QR code"><p>Scan it with a phone or tablet, or open Tidebound and type the code: <b class="tb-code">${esc(code)}</b></p><p class="tb-small">${roster.size} / 8 crew aboard</p><button class="tb-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.tb-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.tb-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="tb-card"><h2>⚓ Tidebound</h2>
        <label class="tb-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="tb-go" data-a="close-menu">Keep sailing</button>
        <button class="tb-ghost" data-a="invite">📱 Invite friends</button>
        <button class="tb-ghost" data-a="story">📖 Watch the story again</button>
        ${friend ? '<button class="tb-ghost" data-a="host-own">Captain my own ship</button>' : '<button class="tb-ghost" data-a="find">Look for another crew</button>'}
        ${autoJoinOn() ? '' : '<button class="tb-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="tb-join"><input class="tb-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        ${host ? '<button class="tb-ghost danger" data-a="reset">Start a new voyage</button>' : ''}
        <button class="tb-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.tb-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    // ---------- clicks ----------
    let resetArmed = false;
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-buy],[data-paint],[data-wear],[data-swap],[data-shot]');
      if (!b) { if (!storyEl.hidden && storyEl.contains(t)) storyNext(); return; }
      if (b.dataset.buy) { send({ t: 'act', k: 'buy', s: b.dataset.buy }); sound('buy'); return; }
      if (b.dataset.paint) { send({ t: 'act', k: 'paint', s: b.dataset.paint }); sound('buy'); return; }
      if (b.dataset.wear) { send({ t: 'act', k: 'wear', s: b.dataset.wear }); sound('buy'); return; }
      if (b.dataset.swap) { send({ t: 'act', k: 'swap', i: Number(b.dataset.swap) }); sound('lever'); return; }
      if (b.dataset.shot) { pickShot(Number(b.dataset.shot)); return; }
      const a = b.dataset.a;
      if (a === 'log') openLog();
      else if (a === 'close-log') logEl.hidden = true;
      else if (a === 'map') drawMap();
      else if (a === 'close-map') mapEl.hidden = true;
      else if (a === 'bag') openShop(null);
      else if (a === 'music') { const on = toggleMusic(); b.style.opacity = on ? '1' : '.45'; }
      else if (a === 'close-shop') shopEl.hidden = true;
      else if (a === 'buymap') { send({ t: 'act', k: 'buymap' }); sound('coin'); }
      else if (a === 'sell') {
        const n = bagTotal();
        if (n) { send({ t: 'act', k: 'sell', n }); for (const k of Object.keys(bag)) delete bag[k]; writeBag(); sound('coin'); toast(`Sold your fish for 🪙 ${n}!`); setTimeout(drawShop, 100); }
      } else if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'story') { menuEl.hidden = true; showStory('intro'); }
      else if (a === 'story-next') storyNext();
      else if (a === 'story-skip') { storyI = storyPanels.length; drawStory(); }
      else if (a === 'talk-next') nextTalk();
      else if (a === 'race-start') { talkEl.hidden = true; talkThen = null; send({ t: 'act', k: 'race' }); }
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'reset') {
        if (!resetArmed) { resetArmed = true; b.textContent = 'Tap again to start over (your voyage is lost)'; return; }
        menuEl.hidden = true; resetArmed = false;
        localStorage.removeItem(SAVE_KEY);
        seen.tablets = []; writeSeen();
        void startHosting();
      } else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.tb-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that crew'));
      } else if (a === 'exit') onExit();
    });

    // ---------- where things are ----------
    function myWorld(): [number, number, number] {
      if (mode === 0) { const p = view.shipToWorld(me.x, me.y, me.z); return [p.x, p.y, p.z]; }
      return [me.x, me.y, me.z];
    }
    const shipPos = () => ({ x: sh[0] / 100, z: sh[1] / 100, h: sh[2] / 1000 });
    function questTarget(): [number, number, number] | null {
      const q = currentQuest();
      const s = shipPos();
      switch (q.target) {
        case 'bram': { const [x, z] = toWorld(s.x, s.z, s.h, BRAM_SPOT.x, BRAM_SPOT.z); return [x, QUARTER_Y + 2, z]; }
        case 'buoys': return [0, 1, 100];
        case 'coral': { const [mx, , mz] = myWorld(); return Math.hypot(mx - CORAL_CHANNEL.x, mz - CORAL_CHANNEL.z) < 40 || Math.hypot(s.x - CORAL_CHANNEL.x, s.z - CORAL_CHANNEL.z) < 40 ? [CORAL_ANCHOR.ship.x, 1, CORAL_ANCHOR.ship.z] : [CORAL_CHANNEL.x, 1, CORAL_CHANNEL.z]; }
        case 'temple': return [TEMPLE.x, TEMPLE.floor + 2, TEMPLE.z];
        case 'tablet': { const t = TABLETS.find((x) => !seen.tablets.includes(x.ring)); return t ? [t.x, t.y + 2, t.z] : [LEVERS[1].x, LEVERS[1].y + 2, LEVERS[1].z]; }
        case 'door': return [LEVERS[1].x, LEVERS[1].y + 2, LEVERS[1].z];
        case 'pedestal': return [PEDESTAL.x, PEDESTAL.y + 2, PEDESTAL.z];
        case 'market': return [MARKET_DOCK.ship.x, 1, MARKET_DOCK.ship.z];
        case 'pip': return [PLACES.market.x, 3, PLACES.market.z - 7];
        case 'grey': return drops.length ? [drops[0], 2, drops[1]] : [PLACES.grey.x, 2, PLACES.grey.z];
        case 'fin': case 'shell': case 'maw': { const b = BEASTS.find((x) => x.id === q.target)!; for (let i = 0; i < es.length; i += ES) if (isBeast(es[i + 1])) return [es[i + 2] / 100, 16, es[i + 4] / 100]; return [b.x, 4, b.z]; }
        case 'haven': return [HAVEN_DOCK.ship.x, 1, HAVEN_DOCK.ship.z];
        case 'lantern': return [PLACES.lantern.x, 10, PLACES.lantern.z];
        case 'map': {
          const [mx, , mz] = myWorld();
          let best: (typeof DIG_SPOTS)[number] | null = null, bd = Infinity;
          for (const k of maps) { const d = DIG_SPOTS[k], dd = Math.hypot(d.x - mx, d.z - mz); if (dd < bd) { bd = dd; best = d; } }
          return best ? [best.x, best.y + 1.5, best.z] : null;
        }
      }
      return null;
    }
    function currentQuest() {
      const [x, y, z] = myWorld();
      const s = shipPos();
      const nearCoral = Math.hypot(x - PLACES.coral.x, z - PLACES.coral.z) < 110 || Math.hypot(s.x - PLACES.coral.x, s.z - PLACES.coral.z) < 110;
      const nearMarket = Math.hypot(s.x - PLACES.market.x, s.z - PLACES.market.z) < 150 || Math.hypot(x - PLACES.market.x, z - PLACES.market.z) < 120;
      const underwater = mode === 1 && (y < -1 || Math.hypot(x - TEMPLE.x, z - TEMPLE.z) < 36);
      return questFor(flags, { coral: nearCoral, market: nearMarket, underwater, tablets: seen.tablets.length, maps: maps.length });
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !shopEl.hidden || !inviteEl.hidden || !menuEl.hidden || !mapEl.hidden || !logEl.hidden || !talkEl.hidden || !storyEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); return; }
      if (hud.hidden) return;
      if (!storyEl.hidden) { if (k === ' ' || k === 'enter' || k === 'e') { storyNext(); e.preventDefault(); } else if (k === 'escape') { storyI = storyPanels.length; drawStory(); } return; }
      if (!talkEl.hidden) { if (k === ' ' || k === 'enter' || k === 'e') { nextTalk(); e.preventDefault(); } else if (k === 'escape') { talkLines = []; nextTalk(); } return; }
      if (k === 'escape') {
        if (!shopEl.hidden) shopEl.hidden = true;
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!mapEl.hidden) mapEl.hidden = true;
        else if (!logEl.hidden) logEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else if (station >= 0) leaveStation();
        else showMenu();
        return;
      }
      if (popOpen()) { if (k === 'm' && !mapEl.hidden) mapEl.hidden = true; if (k === 'l' && !logEl.hidden) logEl.hidden = true; return; }
      keys.add(k);
      if (k === 'e') use();
      else if (k === 'm') drawMap();
      else if (k === 'i') openShop(null);
      else if (k === 'l') openLog();
      else if (station >= 0 && station <= 4 && (k === '1' || k === '2' || k === '3')) pickShot(Number(k) - 1);
      else if (k === 'f') fishKey(true);
      else if (station === 0 && (k === 'w' || k === 'arrowup')) { sail = Math.min(3, sail + 1); sendHelm(); sound('creak'); }
      else if (station === 0 && (k === 's' || k === 'arrowdown')) { sail = Math.max(0, sail - 1); sendHelm(); sound('creak'); }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'f') fishKey(false); };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    addEventListener('keyup', onKeyUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) { atkHeld = true; click(); }
    });
    const onUp = (e: MouseEvent) => { if (!touchMode && e.button === 0) atkHeld = false; };
    addEventListener('mouseup', onUp);
    const look = (dx: number, dy: number) => {
      if (station === 0 || station === 5) { camYaw -= dx; camPitch = Math.max(-0.2, Math.min(1.2, camPitch + dy)); }
      else if (station >= 1 && station <= 4) { aimYaw = Math.max(-0.75, Math.min(0.75, aimYaw - dx * STATIONS[station].side!)); aimPitch = Math.max(-0.05, Math.min(0.5, aimPitch - dy)); }
      else { yaw -= dx; pitch = Math.max(-1.2, Math.min(1.0, pitch - dy)); }
    };
    const onMouse = (e: MouseEvent) => { if (document.pointerLockElement === canvas) look(e.movementX * 0.0026, e.movementY * 0.0026); };
    addEventListener('mousemove', onMouse);

    const stickEl = $('.tb-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, stickX = 0, stickY = 0, sx0 = 0, sy0 = 0, lookId = -1, lx0 = 0, ly0 = 0;
    const touchHeld = new Set<string>();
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
          look((t.clientX - lx0) * 0.006, (t.clientY - ly0) * 0.006);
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
    for (const b of Array.from(el.querySelectorAll<HTMLElement>('.tb-t'))) {
      const k = b.dataset.t!;
      b.addEventListener('touchstart', (e) => {
        e.preventDefault(); touchHeld.add(k);
        if (k === 'use') use(); else if (k === 'atk') click(); else if (k === 'fish') fishKey(true);
      }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); touchHeld.delete(k); if (k === 'fish') fishKey(false); }, { passive: false });
    }

    // ---------- doing things ----------
    function pickShot(i: number) {
      const x = SHOTS[i];
      if (!x) return;
      if (x.rank > rankOf(renown)) { toast(`Become a ${RANKS[x.rank].name} to load ${x.name.toLowerCase()} (finish bounties: 📌)`); return; }
      shot = i; sound('lever'); toast(`${x.e} ${x.name}: ${x.about}`); drawShots();
    }
    function sendHelm() { send({ t: 'helm', turn, sail }); }
    function takeStation(s: number) {
      station = s;
      send({ t: 'st', s });
      document.exitPointerLock?.();
      if (!touchMode) canvas.requestPointerLock?.();
      const st = STATIONS[s];
      me.x = st.x - (st.side ?? 0) * 0.9; me.z = st.z - (s === 0 ? 0.8 : 0); me.y = deckY(me.z);
      if (s === 0) { sail = sh[6]; camYaw = 0; camPitch = 0.3; toast(touchMode ? 'Stick up and down: sails · left and right: steer · drag to look left or right, then 🗡️ fires' : 'W / S: sails up and down · A / D: steer · click: fire cannons on the side you look at · E: let go'); }
      else if (s === 5) { me.y = NEST_Y; camYaw = yaw; camPitch = 0.1; toast(`Look around for ghost ships and treasure · ${touchMode ? '✋' : 'E'}: climb down`); }
      else { aimYaw = 0; aimPitch = 0.12; toast(touchMode ? 'Drag to aim · 🗡️ fires · ✋ lets go' : 'Move the mouse to aim · click to fire · E: leave the cannon'); }
    }
    function leaveStation() {
      if (station < 0) return;
      const s = station;
      station = -1;
      send({ t: 'st', s: -1 });
      if (s === 5) { me.x = 0; me.z = 3.4; me.y = DECK_Y; }
      if (s === 0) { turn = 0; sendHelm(); }
    }

    let fishing: { st: 'cast' | 'wait' | 'bite' | 'reel'; t: number; bob: THREE.Vector3; fish: Fish; zone: number; pos: number; vel: number; prog: number; holding: boolean } | null = null;
    function stopFishing() { fishing = null; fishUi.hidden = true; biteEl.hidden = true; view.setBobber(null, null); anim = 0; }
    function fishArea(): Fish['where'] {
      const [x, , z] = myWorld();
      if (stormAt(x, z) > 0.3) return 'storm';
      if (fogAt(x, z) > 0.3) return 'grey';
      if (Math.hypot(x - PLACES.coral.x, z - PLACES.coral.z) < 120) return 'reef';
      if (Math.hypot(x, z) < 130 || Math.hypot(x - PLACES.market.x, z - PLACES.market.z) < 130) return 'warm';
      return 'any';
    }
    function fishKey(down: boolean) {
      if (!down) { if (fishing) fishing.holding = false; return; }
      if (dead || station >= 0 || mode === 2) return;
      if (fishing) {
        if (fishing.st === 'bite') { fishing.st = 'reel'; fishing.t = 0; fishing.prog = 0.3; fishing.zone = 0.5; fishing.pos = 0.5; fishUi.hidden = false; biteEl.hidden = true; }
        else if (fishing.st === 'reel') fishing.holding = true;
        else { stopFishing(); toast('Reeled in.'); }
        return;
      }
      if (mode === 1 && me.y < floorAt(me.x, me.z, me.y) + 0.05 && me.y < -0.3) { toast('Get out of the water to fish!'); return; }
      // cast ahead into the water
      const [wx, wy, wz] = myWorld();
      const wyaw = mode === 0 ? yaw + shipPos().h : yaw;
      const bx = wx + Math.sin(wyaw) * 9, bz = wz + Math.cos(wyaw) * 9;
      if (groundAt(bx, bz) > -1.2 || floorAt(bx, bz, 1) > 0.2) { toast('Face the open water to cast your line.'); return; }
      fishing = { st: 'cast', t: 0, bob: new THREE.Vector3(bx, 0, bz), fish: pickFish(fishArea(), Math.random()), zone: 0.5, pos: 0.5, vel: 0, prog: 0, holding: false };
      anim = 3;
      void wy;
      sound('swing');
    }
    function tickFishing(dt: number) {
      if (!fishing) return;
      const f = fishing;
      f.t += dt;
      const [wx, wy, wz] = myWorld();
      const rodTip = new THREE.Vector3(wx, wy + 2.4, wz);
      if (Math.hypot(wx - f.bob.x, wz - f.bob.z) > 18) { stopFishing(); toast('Your line came loose.'); return; }
      if (f.st === 'cast') { if (f.t > 0.6) { f.st = 'wait'; f.t = -(1.5 + Math.random() * 5); sound('splash', 0.4); } view.setBobber(rodTip.clone().lerp(f.bob, Math.min(1, f.t / 0.6)).setY(f.bob.y + Math.sin(Math.min(1, f.t / 0.6) * Math.PI) * 3), rodTip); return; }
      const bobY = Math.sin(now() * 3) * 0.06;
      if (f.st === 'wait') { view.setBobber(f.bob.clone().setY(bobY), rodTip); if (f.t > 0) { f.st = 'bite'; f.t = 0; biteEl.hidden = false; sound('splash', 0.6); } return; }
      if (f.st === 'bite') { view.setBobber(f.bob.clone().setY(-0.25 + bobY), rodTip); if (f.t > 1.1) { biteEl.hidden = true; f.st = 'wait'; f.t = -(1.5 + Math.random() * 4); toast('Too slow! Wait for another bite…'); } return; }
      // reeling: keep the green zone over the fish
      view.setBobber(f.bob.clone().setY(-0.2 + Math.sin(now() * 14) * 0.1), rodTip);
      const holding = f.holding || keys.has('f') || touchHeld.has('fish') || atkHeld;
      f.vel += ((holding ? 1.6 : -1.4) - f.vel * 2) * dt * 3;
      f.zone = Math.max(0.1, Math.min(0.9, f.zone + f.vel * dt));
      f.pos += Math.sin(now() * (1.2 + f.fish.fight) + f.fish.price) * dt * 0.5 * f.fish.fight + (Math.random() - 0.5) * dt * f.fish.fight;
      f.pos = Math.max(0.05, Math.min(0.95, f.pos));
      const inZone = Math.abs(f.pos - f.zone) < 0.13;
      f.prog += (inZone ? 0.32 : -0.22) * dt / Math.max(0.5, f.fish.fight * 0.8);
      if (Math.random() < dt * 8) sound('reel');
      fishUi.querySelector<HTMLElement>('.zone')!.style.bottom = `${(f.zone - 0.13) * 100}%`;
      fishUi.querySelector<HTMLElement>('.fish')!.style.bottom = `${(f.pos - 0.06) * 100}%`;
      fishUi.querySelector<HTMLElement>('.tb-reelbar i')!.style.width = `${Math.max(0, Math.min(1, f.prog)) * 100}%`;
      if (f.prog >= 1) {
        bag[f.fish.id] = (bag[f.fish.id] ?? 0) + 1; writeBag();
        banner(`${f.fish.e} ${f.fish.name}!`, `Worth 🪙 ${f.fish.price}. Sell it to Wren or Coralie.`);
        sound('catch');
        view.fx('catch', f.bob.x, 0.3, f.bob.z);
        recordStat(GAME_ID, 'Fish caught');
        send({ t: 'act', k: 'caught', s: f.fish.id });
        stopFishing();
      } else if (f.prog <= 0) { toast('It got away!'); stopFishing(); }
    }

    function click() {
      if (popOpen() || dead) return;
      if (station >= 1 && station <= 4) { send({ t: 'fire', a: shot }); return; }
      if (station === 0) {
        // fire the cannons on the side the camera looks toward
        const side = Math.sin(camYaw) > 0 ? -1 : 1;
        if (Math.abs(Math.sin(camYaw)) < 0.3) { toast('Look to the left or right side of the ship to fire.'); return; }
        send({ t: 'broad', side, a: shot });
        return;
      }
      if (fishing) { if (fishing.st === 'bite') fishKey(true); else if (fishing.st === 'reel') fishing.holding = true; return; }
      if (mode === 2) return;
      const t = now();
      if (t < atkCd) return;
      atkCd = t + 0.45;
      swing++;
      sound('swing');
      const [x, y, z] = myWorld();
      send({ t: 'atk', x, y, z, yaw: mode === 0 ? yaw + shipPos().h : yaw });
    }

    /** What E does right now, and its label. */
    function useTarget(): { label: string; go: () => void; hold?: boolean } | null {
      if (dead) return null;
      if (station >= 0) return { label: STATIONS[station].id === 5 ? 'Climb down' : 'Let go', go: leaveStation };
      const [wx, wy, wz] = myWorld();
      const s = shipPos();
      if (mode === 0) {
        const bramD = Math.hypot(me.x - BRAM_SPOT.x, me.z - BRAM_SPOT.z);
        if (bramD < 1.8 || (!flags.talked && bramD < 3.4)) return { label: 'Talk to Captain Bram', go: talkBram };
        for (const st of STATIONS) {
          const d = Math.hypot(me.x - st.x, me.z - st.z);
          if (d < (st.id === 5 ? 1.2 : 1.6)) {
            let busy = false;
            for (let i = 0; i < others.length; i += PS) if (others[i] !== myId && others[i + 8] === st.id) busy = true;
            if (busy) continue;
            return { label: st.id === 0 ? 'Take the wheel' : st.id === 5 ? 'Climb the crow’s nest' : `Man the ${st.name.toLowerCase()}`, go: () => takeStation(st.id) };
          }
        }
        if (bramD < 3.4) return { label: 'Talk to Captain Bram', go: talkBram };
        for (let i = 0; i < lk.length; i += 4) {
          if (Math.hypot(me.x - lk[i + 1] / 100, me.z - lk[i + 2] / 100) < 1.8) { const id = lk[i]; return { label: 'Hold E: fix the leak', go: () => send({ t: 'act', k: 'repair', i: id }), hold: true }; }
        }
      }
      // in the world
      for (let i = 0; i < CHESTS.length; i++) { const c = CHESTS[i]; if (!chests.includes(i) && Math.hypot(wx - c.x, wz - c.z) < 2.6 && Math.abs(wy - c.y) < 3) return { label: 'Open the treasure chest', go: () => send({ t: 'act', k: 'chest', i }) }; }
      if (mode === 1) {
        for (const k of maps) {
          const d = DIG_SPOTS[k];
          if (Math.hypot(wx - d.x, wz - d.z) < 2.6 && Math.abs(wy - d.y) < 2.5) {
            const done = Math.round((digs[k] ?? 0) * 100);
            return { label: `Hold E: dig for treasure${done ? ` (${done}%)` : ''}`, go: () => { send({ t: 'act', k: 'dig', i: k }); digT = 0.4; }, hold: true };
          }
        }
        if (Math.hypot(wx - TEMPLE.x, wz - TEMPLE.z) < 45) {
          if (!flags.door) for (let i = 0; i < 3; i++) { const L = LEVERS[i]; if (Math.hypot(wx - L.x, wz - L.z) < 2.4 && Math.abs(wy - L.y) < 3) return { label: `Turn the ${RING_NAMES[i]} ring (${SYMBOLS[rings[i]]} at the top)`, go: () => send({ t: 'act', k: 'lever', i }) }; }
          if (flags.door && !flags.courage && Math.hypot(wx - PEDESTAL.x, wz - PEDESTAL.z) < 2.6) return { label: 'Take the Pearl of Courage', go: () => send({ t: 'act', k: 'pearl' }) };
          for (const tb of TABLETS) if (Math.hypot(wx - tb.x, wz - tb.z) < 3 && Math.abs(wy - tb.y) < 4) return { label: 'Read the stone tablet', go: () => readTablet(tb.ring) };
          if (view.turtlePos.distanceTo(new THREE.Vector3(wx, wy, wz)) < 6) return { label: 'Talk to Old Shellby', go: () => { view.holdTurtle(); talk(TALK.shellby); } };
        }
        for (const [id, x, z] of [['wren', ...npcXZ('wren')], ['coralie', ...npcXZ('coralie')], ['pip', ...npcXZ('pip')]] as const) {
          if (Math.hypot(wx - x, wz - z) < 3) return { label: `Talk to ${NPCS[id].name}`, go: () => talkNpc(id) };
        }
        if (drops.length && Math.hypot(wx - drops[0], wz - drops[1]) < 5) return { label: 'Take the glowing pearl', go: () => send({ t: 'act', k: 'grab' }) };
        // climb back aboard
        const [lx, lz] = toLocal(s.x, s.z, s.h, wx, wz);
        if (Math.abs(lx) < hullHalf(Math.max(-9.5, Math.min(11, lz))) + 3.2 && lz > -11 && lz < 12.5 && wy > -3 && wy < 4) return { label: 'Climb aboard the ship', go: board };
      }
      return null;
    }
    function npcXZ(id: 'wren' | 'coralie' | 'pip'): [number, number] { const s = view.world.npcSpots[id]; return [s[0], s[2]]; }

    function use() {
      if (popOpen()) return;
      const u = useTarget();
      if (u) u.go();
    }
    function readTablet(ring: number) {
      if (!seen.tablets.includes(ring)) { seen.tablets.push(ring); writeSeen(); }
      talk([{ who: 'shellby', text: `The old stone says: the **${RING_NAMES[ring]} ring** must show **${SYMBOLS[RING_ANSWER[ring]]}** at the top.` }]);
    }
    function talkBram() {
      if (!flags.talked) talk(TALK.bramIntro, () => send({ t: 'act', k: 'talk', s: 'bram' }));
      else if (!flags.home && rankOf(renown) >= 3) talk(TALK.bramHome, () => send({ t: 'act', k: 'talk', s: 'home' }));
      else talk([{ who: 'bram', text: `${currentQuest().text}.` }, ...TALK.bramAgain]);
    }
    function talkNpc(id: 'wren' | 'coralie' | 'pip') {
      if (id === 'pip') {
        const lines = flags.joy ? TALK.pipAgain : TALK.pip;
        talk(lines, null, race.ph === 'off' ? '<button class="tb-go" data-a="race-start">🛢️ Start the Barrel Race!</button>' : '');
      } else talk(TALK[id], () => openShop(id));
    }
    function board() {
      const s = shipPos();
      const [lx, lz] = toLocal(s.x, s.z, s.h, me.x, me.z);
      mode = 0;
      me.z = Math.max(-1, Math.min(1, lz * 0)) ;
      me.x = Math.sign(lx || 1) * (hullHalf(0) - 0.8);
      me.y = DECK_Y + 0.2; me.vy = 0;
      yaw = yaw - s.h;
      sound('splash', 0.5);
    }

    // ---------- moving ----------
    const GRAV = 22;
    function moveInput(): [number, number] {
      let fwd = 0, side = 0;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
      if (keys.has('d')) side += 1;
      if (keys.has('a')) side -= 1;
      if (stickId >= 0) { fwd = -stickY; side = stickX; }
      return [fwd, side];
    }

    function tickMe(dt: number) {
      if (dead) return;
      const [fwd, side] = popOpen() ? [0, 0] : moveInput();
      const turnL = keys.has('arrowleft') || keys.has('q'), turnR = keys.has('arrowright');
      const up = keys.has(' ') || touchHeld.has('up'), down = keys.has('shift') || keys.has('c') || touchHeld.has('down');
      if (station === 0) {
        const t = (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0) + (stickId >= 0 ? -stickX : 0);
        if (Math.abs(t - turn) > 0.05) { turn = Math.max(-1, Math.min(1, t)); sendHelm(); }
        if (stickId >= 0) { const want = stickY < -0.6 ? 3 : stickY < -0.2 ? 2 : stickY > 0.6 ? 0 : sail; if (want !== sail) { sail = want; sendHelm(); } }
        return;
      }
      if (station >= 1) return;
      if (!turnL && !turnR) { /* mouse look */ } else yaw += (turnL ? 1 : -1) * 2.4 * dt;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
      let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
      const ml = Math.hypot(mx, mz);
      if (ml > 1) { mx /= ml; mz /= ml; }
      if (fishing && ml > 0.1) stopFishing();
      if (mode === 0) {
        const sp = keys.has('shift') ? 7 : 4.4;
        let nx = me.x + mx * sp * dt, nz = me.z + mz * sp * dt;
        for (const [ax, az] of MASTS) { const d = Math.hypot(nx - ax, nz - az); if (d < 0.6) { nx = ax + ((nx - ax) / (d || 1)) * 0.6; nz = az + ((nz - az) / (d || 1)) * 0.6; } }
        const c = clampDeck(nx, nz);
        if (!c) { overboard(nx, nz); return; }
        me.x = c[0]; me.z = c[1];
        const floor = deckY(me.z);
        if (up && me.ground) { me.vy = 7.5; me.ground = false; }
        me.vy -= GRAV * dt;
        me.y += me.vy * dt;
        if (me.y <= floor) { me.y = floor; me.vy = 0; me.ground = true; }
        else if (me.y > floor + 0.05) me.ground = false;
        if (me.ground && floor - me.y > -0.6) me.y = floor;
        anim = fishing ? 3 : 0;
        return;
      }
      if (mode === 2) { tickBarrel(dt, fwd, side); return; }
      // out in the world: walking, swimming or diving
      const doorOpen = flags.door;
      const floor = floorAt(me.x, me.z, me.y, doorOpen);
      const inWater = me.y < -0.35 && floor < me.y - 0.1;
      if (inWater) {
        const deep = me.y < -1.6;
        const sp = (keys.has('shift') && !deep ? 4.8 : 3.8);
        let vy = 0;
        if (up) vy = 3.5;
        else if (down) vy = -3.4;
        else if (!deep) vy = (-0.75 - me.y) * 3; // float at the surface
        else vy = 0.15;
        let nx = me.x + mx * sp * dt, nz = me.z + mz * sp * dt;
        if (blocked(nx, me.y, nz, doorOpen)) { nx = me.x; nz = me.z; }
        me.x = nx; me.z = nz;
        me.y = Math.min(-0.6, me.y + vy * dt);
        const f2 = floorAt(me.x, me.z, me.y, doorOpen);
        if (me.y < f2 + 0.2) me.y = f2 + 0.2;
        anim = me.y < -1.4 ? 2 : 1;
        me.vy = 0; me.ground = false;
        if (anim === 2 && f2 > me.y - 1.2 && !up && !down) { /* resting on the sea floor */ }
        // stepping out onto a beach or dock
        if (f2 > -0.6 && f2 <= me.y + 0.7) { me.y = f2; me.ground = true; anim = 0; }
      } else {
        const sp = keys.has('shift') ? 7 : 4.6;
        let nx = me.x + mx * sp * dt, nz = me.z + mz * sp * dt;
        const nf = floorAt(nx, nz, me.y, doorOpen);
        if (blocked(nx, me.y, nz, doorOpen) || nf > me.y + 0.7) { nx = me.x; nz = me.z; }
        me.x = nx; me.z = nz;
        const fl = floorAt(me.x, me.z, me.y, doorOpen);
        if (up && me.ground) { me.vy = 7.5; me.ground = false; }
        me.vy -= GRAV * dt;
        me.y += me.vy * dt;
        if (me.y <= fl) { me.y = fl; me.vy = 0; me.ground = true; }
        else if (me.ground && me.y - fl < 0.5 && me.vy <= 0) me.y = fl;
        else me.ground = false;
        digT = Math.max(0, digT - dt);
        anim = fishing ? 3 : digT > 0 ? 4 : 0;
      }
      // the bubble helmet never runs out (Tim: fewer time limits); the vents still bubble
      if (anim === 2 && Math.random() < dt * 6 && VENTS.some((v) => Math.hypot(me.x - v.x, me.z - v.z) < 2.2)) sound('bubble');
      me.x = Math.max(-740, Math.min(740, me.x)); me.z = Math.max(-740, Math.min(740, me.z));
    }

    function overboard(lx: number, lz: number) {
      const p = view.shipToWorld(lx, me.y, lz);
      const s = shipPos();
      mode = 1;
      me.x = p.x; me.y = p.y; me.z = p.z; me.vy = 3; me.ground = false;
      yaw = yaw + s.h;
      if (fishing) stopFishing();
      sound('splash', 0.6);
    }

    let gateCool = 0;
    function tickBarrel(dt: number, fwd: number, side: number) {
      const started = race.ph === 'go';
      if (!started) { racer.speed = 0; return; }
      yaw -= side * 2.3 * dt;
      const top = BARREL_SPEED;
      racer.speed += ((fwd > 0 ? top * fwd : fwd < 0 ? -3 : 0) - racer.speed) * Math.min(1, dt * (fwd > 0 ? 1.2 : 0.8));
      if ((keys.has(' ') || touchHeld.has('up')) && racer.hop <= 0) { racer.hop = 1; racer.vy = 6; }
      if (racer.hop > 0) { racer.vy -= 18 * dt; me.y += racer.vy * dt; if (me.y <= 0) { me.y = 0; racer.hop = 0; racer.vy = 0; } }
      for (let i = 0; i < LOGS; i++) {
        if (me.y > 0.7) break;
        if (logHit(me.x, me.z, logAt(i, hostTime()))) { racer.speed = -4; sound('hit'); }
      }
      me.x += Math.sin(yaw) * racer.speed * dt; me.z += Math.cos(yaw) * racer.speed * dt;
      // stay out of the rafts and on the course
      if (floorAt(me.x, me.z, 0) > 0.2) { me.x -= Math.sin(yaw) * racer.speed * dt * 2; me.z -= Math.cos(yaw) * racer.speed * dt * 2; racer.speed *= 0.3; }
      const d = Math.hypot(me.x - PLACES.market.x, me.z - PLACES.market.z);
      if (d > 120) { const k = 120 / d; me.x = PLACES.market.x + (me.x - PLACES.market.x) * k; me.z = PLACES.market.z + (me.z - PLACES.market.z) * k; }
      // gates
      gateCool -= dt;
      const ng = race.ng[myId];
      if (ng !== undefined && ng <= GATES.length && gateCool <= 0) {
        const gi = ng % GATES.length, g = GATES[gi];
        if (Math.hypot(me.x - g.x, me.z - g.z) < GATE_R) { send({ t: 'act', k: 'gate', i: gi }); sound('bell'); gateCool = 0.6; race.ng[myId] = ng + 1; }
      }
      anim = 4;
    }

    // ---------- the camera ----------
    const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
    let camFov = 62;
    function updateCamera(dt: number) {
      const s = shipPos();
      if (station === 0) {
        const a = s.h + camYaw + Math.PI, dist = 30, hgt = 6 + camPitch * 18;
        const sp = view.ship.g.position;
        camPos.set(sp.x + Math.sin(a) * dist, hgt, sp.z + Math.cos(a) * dist);
        camLook.set(sp.x, 5, sp.z);
        camFov = 62;
      } else if (station >= 1 && station <= 4) {
        const st = STATIONS[station], side = st.side!;
        const lx = side * Math.cos(aimYaw), lz = Math.sin(aimYaw);
        const base = view.shipToWorld(st.x - side * 1.6 - lx * 0.5, DECK_Y + 2.1, st.z - lz * 1.5);
        const tgt = view.shipToWorld(st.x + lx * 30, DECK_Y + 2 + Math.tan(aimPitch) * 30 - 3, st.z + lz * 30);
        camPos.copy(base); camLook.copy(tgt);
        camFov = 55;
        // the arc the cannonball will fly
        const pts: THREE.Vector3[] = [];
        const o = view.shipToWorld(st.x + side * 1.3, DECK_Y + 0.8, st.z);
        const c = Math.cos(s.h), sn = Math.sin(s.h), cp = Math.cos(aimPitch);
        const dlx = side * Math.cos(aimYaw) * cp, dlz = Math.sin(aimYaw) * cp;
        const vx = (dlx * c + dlz * sn) * BALL_SPEED, vz = (-dlx * sn + dlz * c) * BALL_SPEED, vy = Math.sin(aimPitch) * BALL_SPEED + 2;
        for (let i = 0; i < 40; i++) { const t = i * 0.12; const y = o.y + vy * t - 4.9 * t * t; if (y < 0) break; pts.push(new THREE.Vector3(o.x + vx * t, y, o.z + vz * t)); }
        view.setAim(pts);
      } else if (station === 5) {
        const base = view.shipToWorld(0, NEST_Y + 1.6, 2.2);
        const a = camYaw + s.h;
        camPos.copy(base);
        camLook.set(base.x + Math.sin(a) * 10, base.y - camPitch * 10, base.z + Math.cos(a) * 10);
        camFov = 38;
      } else {
        const wyaw = mode === 0 ? yaw + s.h : yaw;
        const [wx, wy, wz] = myWorld();
        const dist = mode === 2 ? 7 : anim === 2 ? 4.5 : 5;
        const p = mode === 2 ? 0.25 : pitch;
        const head = new THREE.Vector3(wx, wy + (anim >= 1 && anim <= 2 ? 0.6 : 1.25), wz);
        const back = new THREE.Vector3(-Math.sin(wyaw) * Math.cos(p), Math.sin(-p) * -1, -Math.cos(wyaw) * Math.cos(p));
        const right = new THREE.Vector3(-Math.cos(wyaw), 0, Math.sin(wyaw));
        camPos.copy(head).addScaledVector(back, dist).addScaledVector(right, 0.6);
        camPos.y = head.y + Math.sin(p) * -dist + 0.6;
        // keep the camera above the sea floor and out of walls
        const g = floorAt(camPos.x, camPos.z, camPos.y, flags.door) + 0.4;
        if (camPos.y < g) camPos.y = g;
        camLook.copy(head).addScaledVector(back, -6).setY(head.y - Math.sin(p) * 4 * -1 + 0.2);
        camFov = 62;
      }
      if (station < 1 || station > 4) view.setAim(null);
      void dt;
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, lastCreak = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    let promptHold: { go: () => void } | null = null, holdT = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const ht = hostTime();
      const tod = (((ht - day0) / DAY_SECS + 0.3) % 1 + 1) % 1;
      const s = shipPos();
      const storm = stormAt(s.x, s.z) * 0.5 + stormAt(...xz(myWorld())) * 0.5;
      const fog = fogAt(...xz(myWorld()));
      view.setShip(s.x, s.z, s.h, sh[6], sh[7] / 100, !!sh[8], dt, storm);
      view.setCannons(cn);
      view.setLeaks(lk);
      if (!hud.hidden && myId >= 0) {
        tickMe(dt);
        tickFishing(dt);
        if (t - lastSend > 0.05) {
          lastSend = t;
          send({ t: 'p', m: mode, x: me.x, y: me.y, z: me.z, yaw, pitch, sw: swing, an: anim }, true);
          if (station >= 1 && station <= 4) send({ t: 'aim', yaw: aimYaw, pitch: aimPitch }, true);
        }
        if (atkHeld && station >= 1 && station <= 4) click();
        // everyone to draw
        const list: ShownP[] = [];
        for (let i = 0; i < others.length; i += PS) {
          const id = others[i];
          if (id === myId) continue;
          const r = roster.get(id);
          if (!r) continue;
          list.push({ id, me: false, name: r.name, look: r.look, mode: others[i + 1], x: others[i + 2] / 100, y: others[i + 3] / 100, z: others[i + 4] / 100, yaw: others[i + 5] / 100, pitch: others[i + 6] / 100, hp: others[i + 7], station: others[i + 8], swing: others[i + 9], dead: !!others[i + 10], anim: others[i + 11] });
        }
        list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), mode, x: me.x, y: me.y, z: me.z, yaw: station === 0 ? Math.PI * 0 : yaw, pitch, hp, station, swing, dead, anim });
        if (station >= 0) { const st = STATIONS[station]; list[list.length - 1].yaw = st.side ? (st.side > 0 ? Math.PI / 2 : -Math.PI / 2) : 0; }
        view.setPeople(list, dt);
        view.setEnemies(es, dt);
        view.setBalls(pr);
        view.setFloats(fl);
        view.setRacers(rc, dt);
        const ng = race.ng[myId];
        view.setWorldState({ door: flags.door, rings, chests, courage: flags.courage, boss: flags.boss, finale: flags.finale, drops, nextGate: race.ph !== 'off' && ng !== undefined && ng <= GATES.length ? ng % GATES.length : -1, hostTime: ht });
        updateCamera(dt);
        const under = camPos.y < -0.5;
        view.frame(dt, { pos: camPos, look: camLook, fov: camFov }, { tod, storm, fog, under, t: ht });
        underEl.classList.toggle('on', under);
        setSea(storm, under, ht);
        if (t > lastCreak && mode === 0) { lastCreak = t + 5 + Math.random() * 8; sound('creak'); }
        // prompt
        const u = popOpen() ? null : useTarget();
        promptEl.hidden = !u;
        if (u) promptEl.innerHTML = `<b>${touchMode ? '✋' : 'E'}</b> ${esc(touchMode ? u.label.replace('Hold E', 'Hold') : u.label)}`;
        if (u?.hold && (keys.has('e') || touchHeld.has('use'))) { holdT -= dt; if (holdT <= 0) { holdT = 0.25; u.go(); } } else holdT = 0;
        void promptHold;
        // HUD
        if (t - lastHud > 0.15) { lastHud = t; drawHud(); drawCrew(); }
        crossEl.hidden = !(station >= 1 && station <= 4);
        drawMarker();
      } else {
        // the title screen: drift around Haven Rock
        const a = t * 0.04;
        camPos.set(Math.sin(a) * 90, 22, 40 + Math.cos(a) * 90);
        camLook.set(0, 4, 30);
        view.setEnemies([], dt);
        view.frame(dt, { pos: camPos, look: camLook }, { tod: 0.72, storm: 0, fog: 0, under: false, t });
      }
    }
    const xz = (p: [number, number, number]): [number, number] => [p[0], p[2]];

    function drawHud() {
      const q = currentQuest();
      if (touchMode) q.text = q.text.replace('hold E', 'hold ✋').replace('(📌 or L)', '(📌)');
      if (questEl.textContent !== q.text) { questEl.textContent = q.text; questEl.parentElement!.classList.remove('pop'); void questEl.offsetWidth; questEl.parentElement!.classList.add('pop'); }
      hpEl.querySelector('span')!.textContent = `❤️ ${Math.max(0, Math.round(hp))}`;
      hpEl.querySelector<HTMLElement>('i')!.style.width = `${Math.max(0, hp)}%`;
      const hull = sh[4], hmax = sh[5] || hullMax(ups);
      hullEl.querySelector('span')!.textContent = `🚢 ${Math.round(hull)} / ${hmax}${lk.length ? ` · 💧 ${lk.length / 4} leak${lk.length > 4 ? 's' : ''}!` : ''}`;
      hullEl.querySelector<HTMLElement>('i')!.style.width = `${(hull / hmax) * 100}%`;
      hullEl.classList.toggle('low', hull < hmax * 0.3 || lk.length > 0);
      // boss bar
      let boss = -1, bk = 0, bst = 0;
      for (let i = 0; i < es.length; i += ES) if ((es[i + 1] === EK.leviathan && bossOn) || isBeast(es[i + 1])) { boss = es[i + 6]; bk = es[i + 1]; bst = es[i + 7]; }
      bossEl.hidden = boss < 0;
      if (boss >= 0) {
        const b = isBeast(bk) ? BEASTS[bk - EK.fin] : null;
        const tip = !b ? '' : bk === EK.fin ? (bst === 1 ? '⚡ She is about to charge: full sails, cut across her path!' : bst === 2 ? '⚡ Charging!' : bst === 3 ? '💫 Dizzy! Fire everything!' : 'Circling… keep moving fast') : bk === EK.maw ? (bst === 1 ? '👁️ The eye is open: FIRE!' : 'Eye shut. Keep away from the middle') : bst === 1 ? '⚠️ Tail slam! Sail away!' : 'Hit the glowing crystals on his back';
        bossEl.querySelector('b')!.textContent = b ? b.name.toUpperCase() : 'THE DROWNED LANTERN';
        bossEl.querySelector('small')!.textContent = tip;
        bossEl.querySelector<HTMLElement>('i')!.style.width = `${boss}%`;
      }
      drawShots();
      // race
      if (race.ph !== 'off' && race.ng[myId] !== undefined) {
        raceEl.hidden = false;
        const ng = race.ng[myId];
        const left = race.t0 - hostTime();
        if (race.ph === 'count') raceEl.innerHTML = `<big>${Math.max(1, Math.ceil(left))}</big>Get ready…`;
        else if (race.ph === 'results') raceEl.innerHTML = `🏁 Results<ol>${race.order.map((n) => `<li>${esc(n)}</li>`).join('')}</ol>`;
        else if (ng > GATES.length) raceEl.innerHTML = `🏁 Finished!<small>Place ${race.order.indexOf(savedName) + 1}</small>`;
        else raceEl.innerHTML = `🛢️ Gate <b>${ng}</b> / ${GATES.length}<small>${ng === GATES.length ? 'Back to the finish!' : 'W paddle · A/D steer · Space hop over logs'}</small>`;
        if (race.ph === 'count' && Math.ceil(left) !== lastBeep) { lastBeep = Math.ceil(left); sound('beep'); }
      } else raceEl.hidden = true;
      // compass
      const tg = questTarget();
      if (tg) {
        const [wx, , wz] = myWorld();
        const ang = Math.atan2(tg[0] - wx, tg[2] - wz);
        const camA = Math.atan2(camLook.x - camPos.x, camLook.z - camPos.z);
        compassEl.style.transform = `rotate(${-(ang - camA) * 180 / Math.PI}deg)`;
        compassEl.parentElement!.dataset.d = `${Math.round(Math.hypot(tg[0] - wx, tg[2] - wz))}m`;
        compassEl.parentElement!.hidden = false;
      } else compassEl.parentElement!.hidden = true;
    }
    let lastBeep = 0;
    function drawMarker() {
      const tg = questTarget();
      if (!tg) { markerEl.hidden = true; return; }
      const p = view.toScreen(new THREE.Vector3(tg[0], tg[1], tg[2]));
      if (!p || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) { markerEl.hidden = true; return; }
      markerEl.hidden = false;
      markerEl.style.left = `${p.x * 100}%`; markerEl.style.top = `${p.y * 100}%`;
      const [wx, , wz] = myWorld();
      markerEl.querySelector('small')!.textContent = `${Math.round(Math.hypot(tg[0] - wx, tg[2] - wz))}m`;
    }

    raf = requestAnimationFrame(frame);
    // testing on a computer: window.__tb in the console (only in dev)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__tb = { host: () => host, take: (s2: number) => takeStation(s2), cam: (a: number, p: number) => { camYaw = a; camPitch = p; }, log: openLog, map: drawMap };

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('tide');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('tide');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that crew'); startOrLobby(); });
      screen.innerHTML = `<div class="tb-card">${title}<p class="tb-spin">Joining the crew…</p></div>`;
    } else startOrLobby();

    return () => {
      alive = false;
      writeSave();
      cancelAnimationFrame(raf);
      leaveSession();
      clearInterval(saveTimer);
      clearTimeout(sayTimer);
      clearInterval(storyTyping);
      stopSea();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('keyup', onKeyUp);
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

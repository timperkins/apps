// Smashtropolis: giant monsters smash the city while the army (tanks, helicopters, jets) fights back.
// Up to 6 players: people on this device's keyboard/touch screen, friends who join with a QR code or code,
// and bots in the empty places. Menus, lobby, HUD, controls and network links live here; the world is in game.ts.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { advanced, offerCards, resetPerks, setSetting } from '../../hub/mods/state';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { hubName } from '../../hub/name';
import { roundOver } from '../../hub/ocoins';
import { takeBoost } from '../../hub/boosts';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import {
  CARDS, CITIES, MAX_PLAYERS, PLAYER_COLORS, RESPAWN, ROLE_IDS, roleName, teamOf, World,
  type Input, type Slot, type Team, type Unit, type WorldEvent,
  GROW_AT,
} from './game';
import { MONSTERS, portrait } from './monsters';
import { VEHICLES, vehiclePortrait } from './vehicles';
import { duckMusic, isMuted, play, setMuted, startMusic, stopMusic, unlockAudio } from './audio';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink, type ToFriend, type ToHost } from './net';

const GAME_ID = 'smashtropolis';
const SAVE_KEY = 'smashtropolis-save-v1';
const BOT_NAMES = ['Rexy', 'Crusher', 'Zappo', 'Major Boom', 'Captain Clank', 'Gnasher', 'Rumble', 'Sgt. Bolt', 'Chomp', 'Blitz'];

interface Save { unlocked: number; best: Record<string, number>; monster: string; city: string; bots: number; name: string }

function load(): Save {
  const d: Save = { unlocked: 1, best: {}, monster: MONSTERS[0].id, city: CITIES[0].id, bots: 0, name: '' };
  try {
    const s = { ...d, ...(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>) };
    if (!ROLE_IDS.includes(s.monster)) s.monster = d.monster;
    return s;
  } catch {
    return d;
  }
}
function store(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
function tap(b: HTMLElement, fn: () => void) {
  b.addEventListener('click', (e) => {
    e.preventDefault();
    unlockAudio();
    play('tap');
    fn();
  });
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pic = (role: string) => (teamOf(role) === 'monster' ? portrait(role) : vehiclePortrait(role));
const roleColor = (role: string) => MONSTERS.find((m) => m.id === role)?.color ?? VEHICLES.find((v) => v.id === role)?.color ?? '#888';

const SPECIAL_KEY_HINT = 'L or Shift';

const mount: GameModule['mount'] = (root, { onExit }) => {
  if (!hasWebGL2()) return showNo3D(root, 'Smashtropolis', onExit);
  const save = load();
  if (!save.name) save.name = playerName() || '';
  const wrap = el('div', 'st');
  root.appendChild(wrap);
  const touch = matchMedia('(pointer: coarse)').matches;

  let world: World | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let hud: HTMLElement | null = null;
  let raf = 0;
  let last = 0;
  let paused = false;
  let endShown = false;
  const keys = new Set<string>();
  const edge = { punch: false, stomp: false, special: false, grab: false };
  /** Advanced mode for this round: the host decides for everyone. */
  let titans = false;
  const stick = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
  let dragTurn = 0;

  // ---------- who is playing ----------
  type Mode = 'solo' | 'host' | 'friend';
  let mode: Mode = 'solo';
  let phase: 'menu' | 'lobby' | 'play' = 'menu';
  let slots: Slot[] = [];
  let myId = 0;
  let cityId = save.city;
  let hostLink: HostLink | null = null;
  let friend: FriendLink | null = null;
  let stopListing: (() => void) | null = null;
  const keyToId = new Map<number, number>();
  const sendTo = new Map<number, (m: ToFriend, fast?: boolean) => void>();
  const friendInputs = new Map<number, Input>();
  let snapT = 0, sendT = 0;
  const friendEdge = { punch: false, stomp: false, special: false, grab: false };
  /** A tap goes in two packets in a row, so one lost packet doesn't lose it (the host's cooldowns stop a double hit). */
  const lastEdge = { punch: false, stomp: false, special: false, grab: false };
  let inputSeq = 0, lastSnapTime = -1;
  const friendSeq = new Map<number, number>();
  let lobbyMsg = '';

  const name = () => (partyName() || hubName() || save.name || 'Player').slice(0, 14);
  const freeId = () => { for (let i = 0; i < MAX_PLAYERS; i++) if (!slots.some((s) => s.id === i)) return i; return -1; };
  const mySlot = () => slots.find((s) => s.id === myId);

  function botRole(): string {
    const mons = slots.filter((s) => teamOf(s.role) === 'monster').length;
    const army = slots.length - mons;
    const team: Team = mons === 0 || mons <= army ? 'monster' : 'army';
    const opts = team === 'monster' ? MONSTERS.map((m) => m.id) : VEHICLES.map((v) => v.id);
    return opts[Math.floor(Math.random() * opts.length)];
  }
  function addBot() {
    const id = freeId();
    if (id < 0) return;
    const used = new Set(slots.map((s) => s.name));
    const nm = BOT_NAMES.find((n) => !used.has(`🤖 ${n}`)) ?? 'Bot';
    slots.push({ id, name: `🤖 ${nm}`, role: botRole(), bot: true });
  }
  function removeBot() {
    for (let i = slots.length - 1; i >= 0; i--) if (slots[i].bot) { slots.splice(i, 1); return; }
  }
  function cycleRole(s: Slot) {
    s.role = ROLE_IDS[(ROLE_IDS.indexOf(s.role) + 1) % ROLE_IDS.length];
  }

  // ---------- menu ----------
  const urlCode = new URLSearchParams(location.search).get('st');
  if (urlCode) {
    // came from a QR code: take the code out of the address so a refresh doesn't rejoin
    const u = new URL(location.href);
    u.searchParams.delete('st');
    history.replaceState(history.state, '', u.toString());
  }
  let autoJoin = urlCode ? cleanCode(urlCode) : '';
  /** Auto-join runs once, when the game first opens (not on every return to the menu). */
  let autoTried = false;

  function roleCards(sel: string) {
    const card = (id: string, nm: string, color: string) => `
      <button class="st-card ${id === sel ? 'on' : ''}" data-m="${id}" style="--c:${color}">
        <div class="st-pic">${pic(id)}</div><b>${nm}</b>
      </button>`;
    return `<div class="st-team-row"><span class="st-team mon">👹 Monsters</span><span class="st-team army">🪖 Army</span></div>
      <div class="st-monsters st-roles">${MONSTERS.map((d) => card(d.id, d.name, d.color)).join('')}${VEHICLES.map((v) => card(v.id, v.name, v.color)).join('')}</div>`;
  }
  function roleInfo(role: string) {
    const bar = (v: number) => `<span class="st-bar"><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i></span>`;
    const d = MONSTERS.find((x) => x.id === role);
    if (d) {
      return `<b>${d.name}</b> <em class="st-tag mon">MONSTER</em><p>${d.blurb}</p><p class="st-special">⭐ ${d.special}</p>
        <div class="st-stats"><span>Health</span>${bar(d.hp / 140)}<span>Speed</span>${bar(d.speed / 1.3)}<span>Power</span>${bar(d.power / 1.35)}</div>`;
    }
    const v = VEHICLES.find((x) => x.id === role)!;
    return `<b>${v.name}</b> <em class="st-tag army">ARMY</em><p>${v.blurb}</p><p>🔥 ${v.fire}</p><p class="st-special">⭐ ${v.special}</p>
      <div class="st-stats"><span>Health</span>${bar(v.hp / 90)}<span>Speed</span>${bar(v.speed / 1.4)}<span>Power</span>${bar(v.power / 1.3)}</div>`;
  }
  function cityCards(sel: string, canPick: boolean) {
    return `<div class="st-cities">${CITIES.map((c, i) => {
      const locked = i >= save.unlocked;
      return `<button class="st-city ${c.id === sel && !locked ? 'on' : ''} ${locked ? 'locked' : ''}" data-c="${c.id}" ${canPick ? '' : 'disabled'} style="--sky:${c.sky};--g:${c.ground}">
        <div class="st-skyline">${skyline(c.night)}</div>
        <b>${locked ? '🔒 ' : ''}${c.name}</b>
        <small>${locked ? `Smash ${CITIES[i - 1].name} first` : c.blurb}</small>
        ${save.best[c.id] ? `<em>Best: ${save.best[c.id].toLocaleString()}</em>` : ''}
      </button>`;
    }).join('')}</div>`;
  }
  function wireRoleCards(m: HTMLElement, onPick: (role: string) => void) {
    const info = m.querySelector<HTMLElement>('.st-info');
    m.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => tap(b, () => {
      save.monster = b.dataset.m!;
      store(save);
      m.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b));
      if (info) info.innerHTML = roleInfo(save.monster);
      onPick(save.monster);
    }));
  }
  function wireCityCards(m: HTMLElement, onPick: () => void) {
    m.querySelectorAll<HTMLElement>('[data-c]').forEach((b, i) => tap(b, () => {
      if (i >= save.unlocked) return;
      save.city = cityId = b.dataset.c!;
      store(save);
      m.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b));
      onPick();
    }));
  }

  function showMenu(msg = '') {
    leaveLinks();
    stopGame();
    phase = 'menu';
    mode = 'solo';
    wrap.innerHTML = '';
    cityId = CITIES.some((c, i) => c.id === save.city && i < save.unlocked) ? save.city : CITIES[0].id;
    const m = el('div', 'st-menu');
    m.innerHTML = `
      <div class="st-top"><button class="st-icon st-exit">← Games</button><button class="st-icon st-mute">${isMuted() ? '🔇' : '🔊'}</button></div>
      <h1 class="st-logo">SMASH<b>TROPOLIS</b><span>GIANT MONSTER RAMPAGE</span></h1>
      <p class="st-sub">Be a giant monster and flatten the city, or drive a tank, helicopter or jet and stop the monsters! Up to ${MAX_PLAYERS} players.</p>
      ${msg ? `<p class="st-msg bad">${esc(msg)}</p>` : ''}
      <h2>Pick who you are</h2>
      ${roleCards(save.monster)}
      <div class="st-info">${roleInfo(save.monster)}</div>
      <h2>Pick a city</h2>
      ${cityCards(cityId, true)}
      <div class="st-bots"><span>Bots</span><button class="st-icon" data-b="-">−</button><b class="st-bots-n">${save.bots}</b><button class="st-icon" data-b="+">+</button><small class="st-bots-hint"></small></div>
      <button class="st-go">SMASH!</button>
      <button class="st-titan"><b>🦀 TITAN MODE</b><small>Grab and throw anything, even skyscrapers! Beat a giant Titan and turn into ULTRA FORM.</small></button>
      <div class="st-friends">
        <h2>Play with friends</h2>
        <label class="st-name">Your name <input maxlength="14" value="${esc(save.name)}" placeholder="Name" autocomplete="off"></label>
        <button class="st-host">Host a game<small>Friends join with a QR code or a code</small></button>
        <label class="st-check"><input type="checkbox" class="st-public" checked> Show my game in the online list</label>
        <form class="st-join"><input class="st-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(autoJoin)}"><button type="submit">Join</button></form>
        <div class="st-online"><div class="st-online-head"><b>Online games</b><button type="button" class="st-refresh">↻</button></div><div class="st-online-list">Looking…</div></div>
        <p class="st-msg st-fmsg" hidden></p>
      </div>
      <div class="st-help">${touch
        ? '<b>Move</b> with the stick · <b>PUNCH / FIRE</b> · <b>STOMP / BOOST</b> · <b>SPECIAL</b> when the bar is full · drag the screen to turn the camera'
        : `<b>WASD / arrows</b> move · <b>J</b> or <b>click</b> punch / fire · <b>K</b> or <b>Space</b> stomp / boost · <b>${SPECIAL_KEY_HINT}</b> or <b>right-click</b> special · <b>Q / E</b> turn camera · <b>P</b> pause`}
        <br>Monsters: smash buildings to grow. Little buildings get squashed just by walking into them! Eat 🍩 donuts to heal. Smashed buildings grow back.
        <br>Army: blast the monsters before time runs out. Anyone knocked out is back in ${RESPAWN} seconds.</div>`;
    wrap.appendChild(m);
    const botsN = m.querySelector<HTMLElement>('.st-bots-n')!;
    const botsHint = m.querySelector<HTMLElement>('.st-bots-hint')!;
    const showBots = () => {
      botsN.textContent = String(save.bots);
      const meArmy = teamOf(save.monster) === 'army';
      botsHint.textContent = save.bots === 0 ? (meArmy ? 'You need monsters to fight! A bot monster will join.' : 'Just you against the army.') : 'Bots join both sides.';
    };
    showBots();
    wireRoleCards(m, showBots);
    wireCityCards(m, () => {});
    m.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => tap(b, () => {
      save.bots = Math.max(0, Math.min(MAX_PLAYERS - 1, save.bots + (b.dataset.b === '+' ? 1 : -1)));
      store(save);
      showBots();
    }));
    tap(m.querySelector('.st-exit')!, onExit);
    const mute = m.querySelector<HTMLElement>('.st-mute')!;
    tap(mute, () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔊'; });
    tap(m.querySelector('.st-go')!, startSolo);
    tap(m.querySelector('.st-titan')!, () => { setSetting('advanced', true); startSolo(); });

    // friends
    const nameIn = m.querySelector<HTMLInputElement>('.st-name input')!;
    const codeIn = m.querySelector<HTMLInputElement>('.st-code')!;
    const fmsg = m.querySelector<HTMLElement>('.st-fmsg')!;
    const say = (t: string, bad = false) => { fmsg.hidden = !t; fmsg.textContent = t; fmsg.classList.toggle('bad', bad); };
    nameIn.addEventListener('input', () => { save.name = nameIn.value.trim(); store(save); });
    codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
    let busy = false;
    const doJoin = async (c: string) => {
      if (busy) return;
      busy = true; say('Joining…');
      try { await startFriend(c); } catch (err) { busy = false; say((err as Error).message || "Couldn't join.", true); }
    };
    m.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); unlockAudio(); void doJoin(codeIn.value); });
    const hostNow = async () => {
      if (busy) return;
      busy = true; say('Making a code…');
      try { await startHost(m.querySelector<HTMLInputElement>('.st-public')!.checked); }
      catch (err) { busy = false; say(`Couldn't make a code (${(err as Error).message}). You can still play here with bots.`, true); }
    };
    tap(m.querySelector('.st-host')!, () => void hostNow());
    const list = m.querySelector<HTMLElement>('.st-online-list')!;
    const refresh = async () => {
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!m.isConnected) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button type="button" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players}/${MAX_PLAYERS} · ${esc(g.code)}</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
        list.querySelectorAll<HTMLElement>('[data-code]').forEach((b) => tap(b, () => void doJoin(b.dataset.code!)));
      } catch {
        if (m.isConnected) list.innerHTML = '<i>Couldn’t load the online list.</i>';
      }
    };
    tap(m.querySelector('.st-refresh')!, () => void refresh());
    void refresh();
    // Party: picked from a Party, host straight away; said Yes to an invite, join straight away
    const ticket = msg ? null : partyTicket('smashtropolis');
    if (ticket?.mode === 'join') autoJoin = cleanCode(ticket.code);
    else if (ticket?.mode === 'host') void hostNow();
    if (autoJoin) {
      const c = autoJoin;
      autoJoin = '';
      m.querySelector('.st-friends')!.scrollIntoView();
      void doJoin(c);
    } else if (!msg && !ticket && !autoTried && autoJoinOn()) {
      // Tim's setting on the game picker: auto-join an online game, or host one, instead of waiting in the menu.
      autoTried = true; busy = true;
      void autoJoinOrHost({
        list: listOnline,
        join: (c) => startFriend(c),
        host: () => startHost(true),
        say: (t) => say(t),
        cancelled: () => !m.isConnected,
      }).then((r) => { if (r === 'failed' && m.isConnected) { busy = false; say('Couldn’t find or host a game online. Pick an option here instead.', true); } });
    }
  }

  function skyline(night: boolean) {
    let s = '<svg viewBox="0 0 120 40" preserveAspectRatio="none">';
    let x = 0;
    while (x < 120) {
      const w = 8 + ((x * 7) % 9), h = 10 + ((x * 13) % 26);
      s += `<rect x="${x}" y="${40 - h}" width="${w}" height="${h}" fill="${night ? '#2a2f50' : 'rgba(0,0,0,.25)'}"/>`;
      if (night) for (let wy = 40 - h + 3; wy < 38; wy += 5) s += `<rect x="${x + 2}" y="${wy}" width="2" height="2" fill="#ffe39a"/>`;
      x += w + 1;
    }
    return s + '</svg>';
  }

  // ---------- solo (with bots) ----------
  function startSolo() {
    mode = 'solo';
    myId = 0;
    slots = [{ id: 0, name: name(), role: save.monster, bot: false }];
    for (let i = 0; i < save.bots; i++) addBot();
    if (!slots.some((s) => teamOf(s.role) === 'monster')) {
      if (slots.length < MAX_PLAYERS) addBot();
      const b = slots.find((s) => s.bot);
      if (b) b.role = MONSTERS[Math.floor(Math.random() * MONSTERS.length)].id;
    }
    titans = advanced();
    startGame(Math.floor(Math.random() * 1e9));
  }

  // ---------- hosting ----------
  async function startHost(pub: boolean) {
    const link = await hostRoom();
    hostLink = link;
    partyHosted('smashtropolis', link.code);
    mode = 'host';
    myId = 0;
    slots = [{ id: 0, name: name(), role: save.monster, bot: false }];
    link.onJoin((key, send) => {
      sendTo.set(key, send);
      if (slots.length >= MAX_PLAYERS) removeBot();
      const id = freeId();
      if (id < 0) { send({ t: 'full' }); return; }
      keyToId.set(key, id);
      slots.push({ id, name: 'Player', role: MONSTERS[0].id, bot: false });
      send({ t: 'you', id });
      if (phase === 'play') lobbyMsg = 'A friend joined. They play in the next round.';
      broadcastLobby();
    });
    link.onLeave((key) => {
      const id = keyToId.get(key);
      keyToId.delete(key); sendTo.delete(key);
      if (id == null) return;
      const s = slots.find((x) => x.id === id);
      slots = slots.filter((x) => x.id !== id);
      friendInputs.delete(id);
      // a friend who leaves in the middle of a round becomes a bot until it ends
      const u = world?.units.find((x) => x.id === id);
      if (u) { u.bot = true; u.name = `🤖 ${u.name}`; }
      if (s) toast(`${s.name} left.`);
      broadcastLobby();
    });
    link.onMessage((key, m) => {
      const id = keyToId.get(key);
      if (id == null) return;
      const s = slots.find((x) => x.id === id);
      if (m.t === 'hello' && s) {
        s.name = (m.name || 'Player').slice(0, 14);
        if (ROLE_IDS.includes(m.role)) s.role = m.role;
        broadcastLobby();
      } else if (m.t === 'pick' && s && ROLE_IDS.includes(m.role)) {
        s.role = m.role;
        broadcastLobby();
      } else if (m.t === 'i') {
        if (typeof m.n === 'number') {
          if (m.n <= (friendSeq.get(id) ?? 0)) return;
          friendSeq.set(id, m.n);
        }
        friendInputs.set(id, m.i);
      }
    });
    if (pub) stopListing = listMe(link.code, `${name()}'s game`, () => slots.filter((s) => !s.bot).length);
    showLobby();
  }

  function broadcastLobby() {
    if (mode !== 'host') return;
    for (const send of sendTo.values()) send({ t: 'lobby', slots, city: cityId, open: phase === 'lobby' });
    if (phase === 'lobby') renderLobby();
  }

  // ---------- joining ----------
  async function startFriend(c: string) {
    const link = await joinGame(c);
    friend = link;
    mode = 'friend';
    let gotId = false;
    link.onMessage((m) => {
      if (m.t === 'you') {
        myId = m.id; gotId = true;
        link.send({ t: 'hello', name: name(), role: save.monster });
        showLobby();
      } else if (m.t === 'lobby') {
        slots = m.slots; cityId = m.city;
        if (phase === 'lobby') renderLobby();
        else if (phase === 'play' && m.open) showLobby();
      } else if (m.t === 'start') {
        slots = m.slots; cityId = m.city; titans = !!m.titans;
        if (m.slots.some((s) => s.id === myId)) startGame(m.seed);
      } else if (m.t === 's') {
        // the fast lane can deliver out of order: an old snapshot is no use
        if (m.s.g[0] < lastSnapTime) return;
        lastSnapTime = m.s.g[0];
        world?.applySnap(m.s);
      } else if (m.t === 'fx') {
        world?.applyFxList(m.fx);
      }
    });
    link.onClose(() => {
      if (friend !== link) return;
      friend = null;
      showMenu(gotId ? 'The host closed the game.' : link.full ? 'That game is full.' : 'Lost the connection to the host.');
    });
    setTimeout(() => {
      if (friend === link && !gotId) { link.close(); friend = null; showMenu(link.full ? 'That game is full.' : 'The host didn’t answer.'); }
    }, 12000);
  }

  function leaveLinks() {
    stopListing?.(); stopListing = null;
    hostLink?.close(); hostLink = null;
    const f = friend; friend = null; f?.close();
    keyToId.clear(); sendTo.clear(); friendInputs.clear(); friendSeq.clear(); lastSnapTime = -1; inputSeq = 0;
  }

  // ---------- lobby ----------
  let lobbyEl: HTMLElement | null = null;
  function showLobby() {
    stopGame();
    phase = 'lobby';
    wrap.innerHTML = '';
    lobbyEl = el('div', 'st-menu st-lobby');
    wrap.appendChild(lobbyEl);
    renderLobby();
  }

  function renderLobby() {
    const m = lobbyEl;
    if (!m || phase !== 'lobby') return;
    const isHost = mode === 'host';
    const me = mySlot();
    const role = me?.role ?? save.monster;
    const mons = slots.filter((s) => teamOf(s.role) === 'monster').length;
    const code = hostLink?.code ?? friend?.code ?? '';
    const city = CITIES.find((c) => c.id === cityId) ?? CITIES[0];
    m.innerHTML = `
      <div class="st-top"><button class="st-icon st-leave">← Leave</button><button class="st-icon st-mute">${isMuted() ? '🔇' : '🔊'}</button></div>
      <h1 class="st-logo small">SMASH<b>TROPOLIS</b></h1>
      ${isHost ? `<div class="st-invite"><img class="st-qr" alt="QR code to join"><div><p>Friends scan this, or open Smashtropolis and type:</p><div class="st-bigcode">${esc(code)}</div></div></div>`
        : `<p class="st-sub">Joined game <b>${esc(code)}</b>. ${me ? 'Pick who you are, then wait for the host to start.' : 'A round is on. You’ll play in the next one!'}</p>`}
      ${lobbyMsg ? `<p class="st-msg">${esc(lobbyMsg)}</p>` : ''}
      <h2>Players ${slots.length}/${MAX_PLAYERS}</h2>
      <div class="st-slots">${slots.map((s) => `
        <div class="st-slot ${teamOf(s.role)} ${s.id === myId ? 'me' : ''}" style="--pc:${PLAYER_COLORS[s.id % PLAYER_COLORS.length]};--c:${roleColor(s.role)}">
          <div class="st-pic">${pic(s.role)}</div>
          <div class="st-slot-txt"><b>${esc(s.name)}${s.id === myId ? ' (you)' : ''}</b><span>${roleName(s.role)} · ${teamOf(s.role) === 'monster' ? 'Monster' : 'Army'}</span></div>
          ${isHost && s.bot ? `<button class="st-icon" data-cyc="${s.id}" title="Change">🔄</button><button class="st-icon" data-rm="${s.id}" title="Remove">✕</button>` : ''}
        </div>`).join('')}
        ${Array.from({ length: MAX_PLAYERS - slots.length }, () => '<div class="st-slot empty"><i>Empty</i></div>').join('')}
      </div>
      ${isHost ? `<div class="st-bots"><button class="st-icon st-addbot" ${slots.length >= MAX_PLAYERS ? 'disabled' : ''}>+ Add a bot</button></div>` : ''}
      ${me ? `<h2>Pick who you are</h2>${roleCards(role)}<div class="st-info">${roleInfo(role)}</div>` : ''}
      <h2>City${isHost ? '' : `: ${city.name}`}</h2>
      ${isHost ? cityCards(cityId, true) : ''}
      ${isHost ? `<button class="st-go" ${mons ? '' : 'disabled'}>${mons ? 'START!' : 'Someone must be a monster!'}</button>`
        : `<p class="st-wait">${mons ? 'Waiting for the host to start…' : 'Someone must be a monster before the host can start!'}</p>`}`;
    tap(m.querySelector('.st-leave')!, () => showMenu());
    const mute = m.querySelector<HTMLElement>('.st-mute')!;
    tap(mute, () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔊'; });
    if (me) wireRoleCards(m, (r) => {
      me.role = r;
      if (isHost) broadcastLobby();
      else { friend?.send({ t: 'pick', role: r }); renderLobby(); }
    });
    if (isHost) {
      wireCityCards(m, () => broadcastLobby());
      m.querySelectorAll<HTMLElement>('[data-cyc]').forEach((b) => tap(b, () => {
        const s = slots.find((x) => x.id === Number(b.dataset.cyc));
        if (s) { cycleRole(s); broadcastLobby(); }
      }));
      m.querySelectorAll<HTMLElement>('[data-rm]').forEach((b) => tap(b, () => {
        slots = slots.filter((x) => x.id !== Number(b.dataset.rm));
        broadcastLobby();
      }));
      const add = m.querySelector<HTMLElement>('.st-addbot');
      if (add) tap(add, () => { addBot(); broadcastLobby(); });
      tap(m.querySelector('.st-go')!, () => {
        if (!slots.some((s) => teamOf(s.role) === 'monster')) return;
        lobbyMsg = '';
        const seed = Math.floor(Math.random() * 1e9);
        for (const send of sendTo.values()) send({ t: 'start', slots, city: cityId, seed, titans: advanced() });
        titans = advanced();
        startGame(seed);
      });
      const url = `${location.origin}${location.pathname}?st=${code}#${GAME_ID}`;
      QRCode.toDataURL(url, { margin: 1, width: 220 }).then((src) => {
        const img = m.querySelector<HTMLImageElement>('.st-qr');
        if (img) img.src = src;
      }).catch(() => m.querySelector('.st-qr')?.remove());
    }
  }

  let toastT = 0;
  function toast(text: string) {
    const t = el('div', 'st-toast', esc(text));
    wrap.appendChild(t);
    clearTimeout(toastT);
    toastT = window.setTimeout(() => t.remove(), 2600);
  }

  // ---------- playing ----------
  function startGame(seed: number) {
    lastSnapTime = -1;
    stopGame();
    phase = 'play';
    wrap.innerHTML = '';
    unlockAudio();
    const city = CITIES.find((c) => c.id === cityId) ?? CITIES[0];
    canvas = el('canvas', 'st-canvas');
    wrap.appendChild(canvas);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', onCanvasDown);
    resetPerks();
    world = new World(canvas, { city, seed, slots, meId: myId, mirror: mode === 'friend', share: mode === 'host', titans, lowPower: touch });
    // handy for play-testing in a dev build
    if (import.meta.env.DEV) (window as unknown as { __st: World }).__st = world;
    const me = world.me;
    if (me?.monster && mode !== 'friend' && takeBoost('size')) me.xp = Math.max(me.xp, GROW_AT[1]);
    const army = me ? !me.monster : false;
    const fireIcon = me?.role === 'tank' ? '💥' : me?.role === 'heli' ? '🚀' : me?.role === 'jet' ? '💣' : '👊';
    hud = el('div', 'st-hud');
    hud.innerHTML = `
      <div class="st-left">
        <div class="st-meter"><span>❤️</span><div class="st-track"><i class="st-hp"></i></div></div>
        <div class="st-meter"><span>${army ? '⭐' : '🔥'}</span><div class="st-track rage"><i class="st-rage"></i></div></div>
        <div class="st-size">${army ? `<b>${roleName(me!.role).toUpperCase()}</b>` : 'SIZE <b>1</b>'}</div>
      </div>
      <div class="st-mid">
        <div class="st-city-name">${city.name}</div>
        <div class="st-track wide"><i class="st-dest"></i></div>
        <div class="st-dest-text"></div>
        <div class="st-alert"></div>
        <div class="st-boss" hidden><span>MEGA MECH</span><div class="st-track wide boss"><i class="st-boss-hp"></i></div></div>
      </div>
      <div class="st-right">
        <div class="st-score">0</div>
        <div class="st-combo"></div>
        <div class="st-btns"><button class="st-icon st-mute">${isMuted() ? '🔇' : '🔊'}</button><button class="st-icon st-pause">⏸</button></div>
        ${slots.length > 1 ? '<div class="st-board"></div>' : ''}
      </div>
      <div class="st-ready" hidden>⭐ SPECIAL READY! ${touch ? 'Tap SPECIAL' : `Press ${SPECIAL_KEY_HINT}`} ⭐</div>
      <div class="st-down" hidden></div>
      <div class="st-banner"></div>
      <div class="st-pops"></div>
      ${touch ? `<div class="st-stick"><div class="st-knob"></div></div>
        <div class="st-touch-btns">
          <button class="st-tb sp" data-b="special">⭐<small>SPECIAL</small></button>
          <button class="st-tb sm" data-b="stomp">${army ? '💨<small>BOOST</small>' : '🦶<small>STOMP</small>'}</button>
          ${titans && !army ? '<button class="st-tb gr" data-b="grab"><i>🫳</i><small>GRAB</small></button>' : ''}
          <button class="st-tb pu" data-b="punch">${fireIcon}<small>${army ? 'FIRE' : 'PUNCH'}</small></button>
        </div>` : ''}`;
    wrap.appendChild(hud);
    const mute = hud.querySelector<HTMLElement>('.st-mute')!;
    tap(mute, () => { setMuted(!isMuted()); mute.textContent = isMuted() ? '🔇' : '🔊'; });
    tap(hud.querySelector('.st-pause')!, () => setPaused(true));
    if (touch) setupTouch(hud);
    paused = false;
    endShown = false;
    if (titans && !army && !touch) hud.insertAdjacentHTML('beforeend', '<div class="st-keytip"><b>F</b> or <b>G</b>: grab and throw</div>');
    banner(army ? 'STOP THE MONSTERS!' : `SMASH ${city.name.toUpperCase()}!`, '#ffe066');
    onResize();
    last = performance.now();
    raf = requestAnimationFrame(frame);
    startMusic();
  }

  function stopGame() {
    stopMusic();
    cancelAnimationFrame(raf);
    raf = 0;
    world?.dispose();
    world = null;
    canvas = null;
    hud = null;
  }

  let bannerT = 0;
  function banner(text: string, color: string) {
    const b = hud?.querySelector<HTMLElement>('.st-banner');
    if (!b) return;
    b.textContent = text;
    b.style.color = color;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    bannerT = 2.2;
  }

  function popup(x: number, y: number, z: number, text: string, color: string, big?: boolean) {
    if (!world || !hud || !canvas) return;
    const pops = hud.querySelector<HTMLElement>('.st-pops')!;
    if (pops.childElementCount > 24) pops.firstElementChild?.remove();
    const p = world.project(x, y, z, canvas.clientWidth, canvas.clientHeight);
    if (!p) return;
    const d = el('div', `st-pop${big ? ' big' : ''}`, esc(text));
    d.style.left = `${p.x}px`;
    d.style.top = `${p.y}px`;
    d.style.color = color;
    pops.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }

  /** This device's controls, as a direction in the world plus buttons. */
  function localInput(): { inp: Input; turn: number } {
    let mx = 0, mz = 0, turn = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) mz -= 1;
    if (keys.has('KeyQ')) turn -= 1;
    if (keys.has('KeyE')) turn += 1;
    if (stick.id >= 0) { mx = stick.x; mz = -stick.y; }
    turn += dragTurn;
    dragTurn = 0;
    const w = world ? world.toWorld(mx, mz) : { x: 0, z: 0 };
    const inp: Input = {
      mx: Math.round(w.x * 100) / 100, mz: Math.round(w.z * 100) / 100,
      punch: edge.punch || keys.has('KeyJ'),
      stomp: edge.stomp || keys.has('KeyK') || keys.has('Space'),
      special: edge.special || keys.has('KeyL') || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      ...(edge.grab ? { grab: true } : {}),
    };
    edge.punch = edge.stomp = edge.special = edge.grab = false;
    return { inp, turn };
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!world) return;
    if (paused && mode === 'solo') return;
    const { inp, turn } = localInput();
    const mine = paused ? { mx: 0, mz: 0, punch: false, stomp: false, special: false } : inp;
    if (mode === 'friend') {
      // send what we're pressing about 20 times a second; a quick tap is kept until it is sent
      friendEdge.punch ||= mine.punch; friendEdge.stomp ||= mine.stomp; friendEdge.special ||= mine.special; friendEdge.grab ||= !!mine.grab;
      sendT -= dt;
      if (sendT <= 0) {
        sendT = 0.05;
        const e = { punch: friendEdge.punch || lastEdge.punch, stomp: friendEdge.stomp || lastEdge.stomp, special: friendEdge.special || lastEdge.special, grab: friendEdge.grab };
        friend?.sendFast({ t: 'i', i: { ...mine, ...e }, n: ++inputSeq });
        Object.assign(lastEdge, friendEdge);
        friendEdge.punch = friendEdge.stomp = friendEdge.special = friendEdge.grab = false;
      }
      world.update(dt, new Map(), turn);
    } else {
      const inputs = new Map<number, Input>(friendInputs);
      inputs.set(myId, mine);
      world.update(dt, inputs, turn);
      if (mode === 'host' && sendTo.size) {
        snapT -= dt;
        if (snapT <= 0) {
          snapT = 1 / 20;
          const s = world.takeSnap();
          const fx = s.fx;
          s.fx = [];
          for (const send of sendTo.values()) {
            send({ t: 's', s }, true);
            if (fx.length) send({ t: 'fx', fx });
          }
        }
      }
    }
    if (!world) return;
    for (const e of world.events) onEvent(e);
    world.events.length = 0;
    if (bannerT > 0) bannerT -= dt;
    drawHud();
  }

  function onEvent(e: WorldEvent) {
    if (e.who != null && e.who !== myId) return;
    if (e.k === 'pop') popup(e.x, e.y, e.z, e.text, e.color, e.big);
    else if (e.k === 'banner') banner(e.text, e.color);
    else if (e.k === 'card') { const t = e.title; setTimeout(() => { if (world && !world.over) offerCards(t, CARDS); }, 900); }
    else if (e.k === 'grow') banner(e.level >= 5 ? 'MAXIMUM SIZE!!!' : `MEGA GROWTH! SIZE ${e.level}`, '#7aff8a');
    else if (e.k === 'alert') banner(e.level === 2 ? '🚁 HELICOPTERS INCOMING!' : e.level === 4 ? '✈️ JETS INCOMING!' : `🚨 ARMY ALERT ${'★'.repeat(e.level)}`, '#ff8a6a');
    else if (e.k === 'end') setTimeout(() => showEnd(), 1800);
  }

  let boardT = 0;
  function drawHud() {
    if (!world || !hud) return;
    const w = world;
    const me = w.me;
    const q = <T extends HTMLElement>(s: string) => hud!.querySelector<T>(s)!;
    if (me) {
      q('.st-hp').style.width = `${(Math.max(0, me.hp) / me.maxHp) * 100}%`;
      q('.st-hp').classList.toggle('low', me.hp < me.maxHp * 0.3);
      q('.st-rage').style.width = `${me.rage}%`;
      q('.st-rage').classList.toggle('full', me.rage >= 100);
      q('.st-ready').hidden = me.rage < 100 || w.over || !me.up;
      if (me.monster) q('.st-size b').textContent = me.ultra > 0 ? `ULTRA ${Math.ceil(me.ultra)}` : String(me.level + 1);
      q('.st-score').textContent = me.score.toLocaleString();
      const mult = Math.min(10, 1 + Math.floor(me.combo / 4));
      q('.st-combo').textContent = me.monster && me.combo >= 3 ? `COMBO ${me.combo}${mult > 1 ? ` · ×${mult}` : ''}` : me.kos ? `💫 ${me.kos} KO${me.kos > 1 ? 's' : ''}` : '';
      const down = q('.st-down');
      down.hidden = me.up || w.over;
      if (!me.up) down.innerHTML = `${me.monster ? '💫 KNOCKED OUT!' : '💥 BLOWN UP!'}<small>Back in ${Math.ceil(me.downT)}…</small>`;
      if (touch) q('.st-tb.sp').classList.toggle('ready', me.rage >= 100);
    }
    const f = Math.min(1, w.smashed / w.target);
    q('.st-dest').style.width = `${f * 100}%`;
    q('.st-dest').classList.toggle('done', f >= 1);
    const left = w.timeLeft;
    const clock = Number.isFinite(left) ? ` · ⏱ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : '';
    q('.st-dest-text').textContent = `${Math.min(w.smashed, w.target)} / ${w.target} smashed${clock}${w.city.boss && f >= 1 && w.boss?.state !== 'dead' ? ' · beat the MECH!' : f >= 1 && w.titanUp ? ' · beat the TITAN!' : ''}`;
    q('.st-alert').textContent = '★'.repeat(w.alert) + '☆'.repeat(5 - w.alert);
    const boss = q('.st-boss');
    const foe = w.titanUp ? w.titan : w.boss && w.boss.state !== 'dead' ? w.boss : null;
    boss.hidden = !foe;
    if (foe) {
      q('.st-boss-hp').style.width = `${Math.max(0, foe.hp / foe.max) * 100}%`;
      const label = foe === w.titan ? `${w.titanKind.name}${w.titan!.state === 'dizzy' ? ' 💫 DIZZY!' : ''}` : 'MEGA MECH';
      if (q('.st-boss span').textContent !== label) q('.st-boss span').textContent = label;
    }
    const gr = hud.querySelector<HTMLElement>('.st-tb.gr');
    if (gr) {
      const icon = w.grabIcon(), i = gr.querySelector('i')!;
      if (i.textContent !== icon) { i.textContent = icon; gr.querySelector('small')!.textContent = icon === '🏈' ? 'THROW' : 'GRAB'; gr.classList.toggle('ready', icon === '🏈'); }
    }
    boardT -= 1;
    const board = hud.querySelector<HTMLElement>('.st-board');
    if (board && boardT <= 0) {
      boardT = 15;
      board.innerHTML = [...w.units].sort((a, b) => b.score - a.score).map((u) => `
        <div class="${u.id === myId ? 'me' : ''} ${u.up ? '' : 'out'}"><i style="background:${u.color}"></i>${u.monster ? '👹' : '🪖'} ${esc(u.name)} <b>${u.score.toLocaleString()}</b>${u.up ? '' : ' 💫'}</div>`).join('');
    }
  }

  function setPaused(p: boolean) {
    if (!world || world.over) return;
    paused = p;
    duckMusic(p);
    wrap.querySelector('.st-overlay')?.remove();
    if (!p) { last = performance.now(); return; }
    const solo = mode === 'solo';
    const o = el('div', 'st-overlay', `<div class="st-box"><h2>${solo ? 'Paused' : 'Menu'}</h2>
      ${solo ? '' : '<p>The game keeps going for everyone else!</p>'}
      <button data-a="go">▶ Keep playing</button>
      ${mode !== 'friend' ? '<button data-a="again">↻ Start over</button>' : ''}
      <button data-a="menu">${mode === 'solo' ? '☰ Menu' : '🚪 Leave the game'}</button></div>`);
    wrap.appendChild(o);
    tap(o.querySelector('[data-a=go]')!, () => setPaused(false));
    const again = o.querySelector<HTMLElement>('[data-a=again]');
    if (again) tap(again, () => (mode === 'host' ? backToLobby() : startSolo()));
    tap(o.querySelector('[data-a=menu]')!, () => showMenu());
  }

  function backToLobby() {
    if (mode !== 'host') return;
    // friends who left mid-round are gone, friends who joined mid-round are already in the list
    showLobby();
    broadcastLobby();
  }

  function showEnd() {
    if (!world || endShown || !world.winner) return;
    endShown = true;
    partyRoundOver('smashtropolis');
    wrap.querySelector('.st-overlay')?.remove();
    const w = world;
    const me = w.me as Unit;
    roundOver(w.winner === (me.monster ? 'monsters' : 'army'));
    const won = me.team === w.winner;
    const idx = CITIES.indexOf(w.city);
    const prevBest = save.best[w.city.id] ?? 0;
    const newBest = me.score > prevBest;
    if (newBest) save.best[w.city.id] = me.score;
    let unlockedNow = '';
    if (w.winner === 'monster' && me.monster && idx + 1 < CITIES.length && save.unlocked <= idx + 1) {
      save.unlocked = idx + 2;
      save.city = CITIES[idx + 1].id;
      unlockedNow = CITIES[idx + 1].name;
    }
    store(save);
    recordBest(GAME_ID, 'Best score', me.score);
    recordStat(GAME_ID, 'Buildings flattened', me.kills.buildings);
    recordStat(GAME_ID, 'Army smashed', me.kills.tanks + me.kills.helis);
    if (w.winner === 'monster' && me.monster) recordStat(GAME_ID, 'Cities smashed', 1);
    if (slots.length > 1) recordStat(GAME_ID, 'Knockouts', me.kos);
    const next = mode === 'solo' && w.winner === 'monster' && me.monster && idx + 1 < CITIES.length ? CITIES[idx + 1] : null;
    const title = w.winner === 'monster'
      ? (me.monster ? (idx === CITIES.length - 1 ? '👑 KING OF ALL MONSTERS! 👑' : `${w.city.name.toUpperCase()} SMASHED!`) : '😱 THE MONSTERS WON!')
      : (me.monster ? '⏱ TIME’S UP! THE ARMY WON!' : '🎖️ THE CITY IS SAVED!');
    const line = w.winner === 'monster'
      ? (me.monster ? 'The city is flat and the army ran away. ROAAAR!' : 'The monsters flattened the city. Get them next time!')
      : (me.monster ? 'The army held on until time ran out. Smash faster next time!' : 'You held off the monsters until time ran out. Great driving!');
    const board = slots.length > 1 ? `<div class="st-end-board">${[...w.units].sort((a, b) => b.score - a.score).map((u, i) => `
      <div class="${u.id === myId ? 'me' : ''}"><span>${i + 1}.</span><i style="background:${u.color}"></i>${u.monster ? '👹' : '🪖'} ${esc(u.name)} <small>${roleName(u.role)} · 💫${u.kos}</small><b>${u.score.toLocaleString()}</b></div>`).join('')}</div>` : '';
    const o = el('div', 'st-overlay', `<div class="st-box ${won ? 'win' : 'lose'}">
      <h2>${title}</h2>
      <p>${line}</p>
      <div class="st-end-score">${me.score.toLocaleString()}${newBest ? '<em>NEW BEST!</em>' : ''}</div>
      <div class="st-end-stats"><span>🏢 ${me.kills.buildings} buildings</span><span>🛡️ ${me.kills.tanks} tanks</span><span>🚁 ${me.kills.helis} helicopters</span><span>💫 ${me.kos} knockouts</span>${me.monster ? `<span>📏 size ${me.level + 1}</span>` : ''}<span>⏱ ${Math.floor(w.time / 60)}:${String(Math.floor(w.time % 60)).padStart(2, '0')}</span></div>
      ${board}
      ${unlockedNow ? `<p class="st-unlock">🔓 New city unlocked: <b>${unlockedNow}</b></p>` : ''}
      ${next ? '<button data-a="next">Next city ▶</button>' : ''}
      ${mode === 'solo' ? `<button data-a="again">↻ ${won ? 'Play it again' : 'Try again'}</button>` : ''}
      ${mode === 'host' ? '<button data-a="lobby">↻ Play again (back to the lobby)</button>' : ''}
      ${mode === 'friend' ? '<p class="st-wait">Waiting for the host to start the next round…</p>' : ''}
      <button data-a="menu">${mode === 'solo' ? '☰ Menu' : '🚪 Leave'}</button></div>`);
    wrap.appendChild(o);
    const nb = o.querySelector<HTMLElement>('[data-a=next]');
    if (nb) tap(nb, () => { save.city = cityId = next!.id; store(save); startSolo(); });
    const ab = o.querySelector<HTMLElement>('[data-a=again]');
    if (ab) tap(ab, startSolo);
    const lb = o.querySelector<HTMLElement>('[data-a=lobby]');
    if (lb) tap(lb, backToLobby);
    tap(o.querySelector('[data-a=menu]')!, () => showMenu());
  }

  // ---------- controls ----------
  function onKey(e: KeyboardEvent, down: boolean) {
    if (!world) return;
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (down && (e.code === 'KeyP' || e.code === 'Escape')) { setPaused(!paused); e.preventDefault(); return; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (down) {
      if (e.repeat) return;
      keys.add(e.code);
      if (e.code === 'KeyJ') edge.punch = true;
      if (e.code === 'KeyK' || e.code === 'Space') edge.stomp = true;
      if (e.code === 'KeyL' || e.code.startsWith('Shift')) edge.special = true;
      if (e.code === 'KeyF' || e.code === 'KeyG') edge.grab = true;
    } else keys.delete(e.code);
  }
  const kd = (e: KeyboardEvent) => onKey(e, true);
  const ku = (e: KeyboardEvent) => onKey(e, false);
  const blur = () => keys.clear();
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);

  function onCanvasDown(e: PointerEvent) {
    unlockAudio();
    if (e.pointerType === 'mouse') {
      if (e.button === 0) edge.punch = true;
      if (e.button === 2) edge.special = true;
      return;
    }
    // touch on the open screen: drag to turn the camera
    const id = e.pointerId;
    let lx = e.clientX;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      dragTurn -= (ev.clientX - lx) * 0.25;
      lx = ev.clientX;
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function setupTouch(h: HTMLElement) {
    const base = h.querySelector<HTMLElement>('.st-stick')!;
    const knob = h.querySelector<HTMLElement>('.st-knob')!;
    const R = 50;
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      stick.id = e.pointerId;
      const r = base.getBoundingClientRect();
      stick.ox = r.left + r.width / 2;
      stick.oy = r.top + r.height / 2;
      base.setPointerCapture(e.pointerId);
      moveStick(e);
    });
    const moveStick = (e: PointerEvent) => {
      if (e.pointerId !== stick.id) return;
      let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      stick.x = dx / R;
      stick.y = dy / R;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    base.addEventListener('pointermove', moveStick);
    const end = (e: PointerEvent) => {
      if (e.pointerId !== stick.id) return;
      stick.id = -1;
      stick.x = stick.y = 0;
      knob.style.transform = '';
    };
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    h.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        unlockAudio();
        const k = b.dataset.b as 'punch' | 'stomp' | 'special' | 'grab';
        edge[k] = true;
        b.classList.add('down');
      });
      const up = () => b.classList.remove('down');
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    });
  }

  function onResize() {
    if (!world || !canvas) return;
    world.resize(wrap.clientWidth, wrap.clientHeight);
  }
  const ro = new ResizeObserver(onResize);
  ro.observe(wrap);
  const vis = () => { if (document.hidden && world && !world.over && !paused && mode === 'solo') setPaused(true); };
  document.addEventListener('visibilitychange', vis);

  showMenu();

  return () => {
    leaveLinks();
    stopGame();
    ro.disconnect();
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
    document.removeEventListener('visibilitychange', vis);
    wrap.remove();
  };
};

const mod: GameModule = { mount };
export default mod;

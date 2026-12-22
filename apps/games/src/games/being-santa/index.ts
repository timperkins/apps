// Being Santa, from Tim's handwritten page. You're Santa at the North Pole: upgrade Santa, the workshop (toys)
// and the mines (coal), then hop in the sleigh, fly to a house and go down the chimney. Click the Christmas tree
// to leave presents for nice kids and coal for naughty ones, stay out of sight of kids who wake up (hide in
// closets, behind the couch...), grab the cookies in the kitchen (milk doubles them) and go back up the chimney
// to the next house or the North Pole. Seen: 3 seconds to get out of sight. Caught: lose 75% of your toys and
// coal (but the next house gives 1.25x cookies). Three wind-up Santas a house to fool the kids.
// Multiplayer: one Santa and up to 5 kids. Kids see only their flashlight, tap Space 30 times (or hold it
// 20 seconds) to wake up, catch Santa for 🧸 and spend them on upgrades and traps while Santa is away.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyName } from '../../party/link';
import {
  HAND_CLICKS, KID_UPGRADES, MAX_PLAYERS, SANTA_UPGRADES, STRATEGIES, TRAPS, TRAP_ICON, WAKE_HOLD, WAKE_TAPS, coalRate, kidCost, toyRate, upgradeCost,
  type KidUpgrade, type SantaUpgrade, type TrapKind,
} from './data';
import { HIDE_NAMES, buildHouse, moveBody, type House } from './house';
import { SAVE_KEY, Sim, canMoveKid, kidLight, kidSpeed, newEco, santaSpeed, type Act, type Eco, type Fx, type Snap, type ToFriend, type ToHost } from './sim';
import { drawFly, drawHouse, drawPole, type Cam, type DKid, type DrawState } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';

const GAME_ID = 'being-santa';
const NAME_KEY = 'being-santa-name';
const STEP = 1 / 30;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function loadEco(): Eco {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Partial<Eco> | null;
    if (!s) return newEco();
    const e = newEco();
    for (const k of ['cookies', 'toys', 'coal', 'houses', 'total', 'caught', 'best'] as const) if (Number.isFinite(s[k])) e[k] = Math.max(0, Math.floor(Number(s[k])));
    for (const k of Object.keys(e.u) as SantaUpgrade[]) if (Number.isFinite(s.u?.[k])) e.u[k] = Math.max(0, Math.floor(Number(s.u![k])));
    e.bonus = !!s.bonus;
    return e;
  } catch { return newEco(); }
}
const saveEco = (e: Eco) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(e)); } catch { /* full */ } };

const houses = new Map<number, House>();
const houseOf = (seed: number) => { let h = houses.get(seed); if (!h) { h = buildHouse(seed); houses.set(seed, h); if (houses.size > 8) houses.delete(houses.keys().next().value!); } return h; };

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Being Santa';
    root.innerHTML = `<div class="bs">
      <canvas class="bs-canvas"></canvas>
      <div class="bs-screen"></div>
      <div class="bs-play" hidden>
        <div class="bs-top"><div class="bs-hud"></div><div class="bs-btns"><button data-a="invite" hidden>📱 Invite</button><button data-a="menu">☰</button></div></div>
        <div class="bs-kidsbar"></div>
        <div class="bs-seen" hidden></div>
        <div class="bs-hint" hidden></div>
        <div class="bs-toasts"></div>
        <div class="bs-big" hidden></div>
        <div class="bs-panel" hidden></div>
        <div class="bs-sleep" hidden></div>
        <div class="bs-stick" hidden><div class="bs-knob"></div></div>
        <div class="bs-pad"></div>
        <div class="bs-pop bs-gifts" hidden></div>
        <div class="bs-pop bs-chimney" hidden></div>
        <div class="bs-pop bs-invite" hidden></div>
        <div class="bs-pop bs-menu" hidden><div class="bs-card"><h2>Menu</h2><button class="bs-go" data-a="resume">Keep playing</button><button class="bs-ghost" data-a="leave">Leave game</button></div></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.bs')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.bs-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.bs-screen'), play = $('.bs-play'), hud = $('.bs-hud'), kidsBar = $('.bs-kidsbar'), seenEl = $('.bs-seen');
    const hintEl = $('.bs-hint'), toastsEl = $('.bs-toasts'), bigEl = $('.bs-big'), panel = $('.bs-panel'), sleepEl = $('.bs-sleep');
    const stickEl = $('.bs-stick'), knob = $('.bs-knob'), pad = $('.bs-pad'), giftsEl = $('.bs-gifts'), chimneyEl = $('.bs-chimney');
    const inviteEl = $('.bs-invite'), menuEl = $('.bs-menu');
    const touch = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touch);

    // ---------- session ----------
    let sim: Sim | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    const keyToId = new Map<number, number>();
    const sendTo = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '', myId = -1, playing = false, solo = false;
    let roster: { list: { id: number; name: string }[]; santa: number; host: number } = { list: [], santa: -1, host: -1 };
    let snap: Snap | null = null;
    let lastPh = '';
    // my own Santa or kid, moved right here
    const me = { x: 0, y: 0, a: 0, sp: -1, moving: false };
    const shown = new Map<string, { x: number; y: number; a: number }>();
    const floaters: { x: number; y: number; text: string; color: string; life: number }[] = [];
    let flash = 0; // a light bomb going off

    const iAmSanta = () => !!snap && snap.santaId === myId;
    const myKid = () => snap?.k.find((k) => k[1] === myId) ?? null;
    const house = () => (snap ? houseOf(snap.seed) : null);

    // ---------- menu ----------
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get('santa');
    if (urlCode) { const u = new URL(location.href); u.searchParams.delete('santa'); history.replaceState(history.state, '', u.toString()); }
    let autoJoin = urlCode;

    /** Auto-join runs once, when the game first opens (not on every return to the lobby). */
    let autoTried = false;
    function showMenu(msg = '', bad = false) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      const e = loadEco();
      screen.innerHTML = `<div class="bs-card bs-menu-card">
        <button class="bs-back" data-a="exit">← Games</button>
        <h1>🎅 Being <em>Santa</em></h1>
        <p class="bs-sub">Fly to houses, sneak down the chimney, leave presents for nice kids and coal for naughty ones, and eat the cookies. Don't get caught!</p>
        <p class="bs-save">🍪 ${e.cookies} cookies · 🏠 ${e.houses} houses · 🎁 ${e.toys} toys · 🪨 ${e.coal} coal</p>
        <label class="bs-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <div class="bs-row"><button class="bs-go" data-a="solo">🎅 Play as Santa<small>Sneaky kids are bots</small></button><button class="bs-go alt" data-a="host">👨‍👩‍👧 Host a game<small>1 Santa + up to 5 kids, join by QR code</small></button></div>
        <label class="bs-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="bs-join"><input class="bs-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="bs-online"><div class="bs-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="bs-online-list">Looking…</div></div>
        <p class="bs-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="bs-how"><summary>How to play</summary>
          <p><b>North Pole:</b> spend 🍪 cookies to upgrade Santa, the workshop (makes 🎁 toys) and the mines (digs 🪨 coal). Then hop in the 🛷 sleigh.</p>
          <p><b>In a house:</b> click the 🎄 tree to leave a present for each 😇 nice kid and coal for each 😈 naughty one. Then sneak to the kitchen for the 🍪 cookies (🥛 milk doubles them) and go back up the chimney.</p>
          <p><b>Kids wake up!</b> Stay out of their flashlights. If one sees you, you have 3 seconds to get out of sight. Hide in closets, the pantry, behind the couch or the curtains (E). Let out a 🔧 wind-up Santa (Q) to fool them.</p>
          <p><b>Caught?</b> You lose 75% of your toys and coal, but the next house gives 1.25x cookies. On real Christmas every cookie counts 10x!</p>
          <p><b>Kids</b> (with friends): it's pitch black except your flashlight. Tap Space 30 times (or hold it 20 seconds) to wake up, then catch Santa for 🧸 toys to spend on upgrades and traps.</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.bs-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.bs-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.bs-msg')!;
      const say = (t: string, isBad = false) => { msgEl.hidden = !t; msgEl.textContent = t; msgEl.classList.toggle('bad', isBad); };
      nameIn.addEventListener('input', () => { savedName = nameIn.value.trim(); localStorage.setItem(NAME_KEY, savedName); });
      codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
      const name = () => savedName || 'Player';
      let busy = false;
      const doJoin = async (c: string) => {
        if (busy) return;
        busy = true; say('Joining…');
        try { await startFriend(c, name()); } catch (err) { busy = false; say((err as Error).message || "Couldn't join.", true); }
      };
      screen.querySelector('form')!.addEventListener('submit', (ev) => { ev.preventDefault(); void doJoin(codeIn.value); });
      screen.onclick = async (ev) => {
        const t = ev.target as HTMLElement;
        const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
        if (a === 'exit') onExit();
        else if (a === 'refresh') void refreshOnline();
        else if (a === 'solo' && !busy) { busy = true; void startHost(name(), false, true); }
        else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub, false); } catch (err) { busy = false; say(`Couldn't make a code (${(err as Error).message}). You can still play alone.`, true); }
        } else if (a === 'online') {
          const c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
          if (c) void doJoin(c);
        }
      };
      void refreshOnline();
      if (autoJoin && !msg) { const c = autoJoin; autoJoin = null; void doJoin(c); }
      else if (!msg && !autoTried && autoJoinOn()) {
        // Tim's setting on the game picker: auto-join an online game, or host one, instead of waiting in the lobby.
        autoTried = true; busy = true;
        void autoJoinOrHost({
          list: listOnline,
          join: (c) => startFriend(c, name()),
          host: () => startHost(name(), true, false),
          say: (t) => say(t),
          cancelled: () => !msgEl.isConnected,
        }).then((r) => { if (r === 'failed' && msgEl.isConnected) { busy = false; say('Couldn’t find or host a game online. Pick an option here instead.', true); } });
      }
    }

    async function refreshOnline() {
      const list = screen.querySelector<HTMLElement>('.bs-online-list');
      if (!list) return;
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!screen.contains(list)) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-a="online" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players}/${MAX_PLAYERS} · ${esc(g.code)}</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      } catch { list.innerHTML = '<i>Couldn’t load the online list.</i>'; }
    }

    // ---------- hosting ----------
    let saveT = 0;
    async function startHost(name: string, pub: boolean, offline: boolean) {
      if (!offline) hostLink = await hostRoom();
      solo = offline;
      const s = new Sim();
      sim = s;
      s.solo = offline;
      const p = s.add(name);
      myId = p.id;
      s.hostId = p.id;
      s.santaId = p.id;
      s.onEco = () => { if (sim && sim.santaId === sim.hostId) saveT = 0.01; };
      code = hostLink?.code ?? '';
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, send) => {
          if (!sim || sim.players.size >= MAX_PLAYERS) { send({ t: 'full' }); return; }
          const np = sim.add('Kid');
          keyToId.set(key, np.id);
          sendTo.set(key, send);
          send({ t: 'you', id: np.id });
          sendRoster();
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null && sim) { const pl = sim.players.get(id); sim.remove(id); if (pl) toast(`${pl.name} left.`); sendRoster(); }
        });
        hl.onMessage((key, m) => {
          const id = keyToId.get(key);
          if (id == null || !sim) return;
          if (m.t === 'hello') { sim.rename(id, String(m.name ?? '')); sendRoster(); toast(`${sim.players.get(id)?.name} joined!`); }
          else if (m.t === 'pos') sim.setPos(id, Number(m.x), Number(m.y), Number(m.a), Number(m.sp), !!m.m);
          else if (m.t === 'act' && m.a && typeof m.a === 'object') sim.act(id, m.a);
        });
        if (pub) stopListing = listMe(code, `${name}'s Christmas`, () => sim?.players.size ?? 1);
      }
      if (offline) { s.eco = loadEco(); s.start(); }
      enterPlay();
    }
    function sendRoster() {
      if (!sim) return;
      roster = sim.roster();
      for (const s of sendTo.values()) s({ t: 'roster', ...roster });
      if (lastPh === 'lobby') renderLobby();
    }

    // ---------- joining ----------
    async function startFriend(c: string, name: string) {
      const link = await joinGame(c);
      friend = link;
      code = link.code;
      solo = false;
      let gotId = false;
      link.onMessage((m) => {
        if (m.t === 'you') { myId = m.id; gotId = true; link.send({ t: 'hello', name }); }
        else if (m.t === 'roster') { roster = { list: m.list, santa: m.santa, host: m.host }; if (lastPh === 'lobby') renderLobby(); }
        else if (m.t === 's') gotSnap(m);
        else if (m.t === 'fx') for (const f of m.list) onFx(f);
      });
      link.onClose(() => {
        if (!playing && !gotId) return;
        leave(false);
        showMenu(gotId ? 'The host closed the game.' : 'That game is full.', true);
      });
      enterPlay();
    }

    function act(a: Act) {
      if (sim) sim.act(myId, a);
      else friend?.send({ t: 'act', a });
    }

    function gotSnap(s: Snap) {
      if (!sim && snap && s.time < snap.time && s.ph === snap.ph) return;
      snap = s;
      // a new spawn (new house, hiding, waking up): jump to where the host put me
      const mine = iAmSanta() ? (s.s ? { x: s.s[0], y: s.s[1], a: s.s[2], sp: s.s[4] } : null) : (() => { const k = s.k.find((q) => q[1] === myId); return k ? { x: k[2], y: k[3], a: k[4], sp: k[9] } : null; })();
      if (mine && mine.sp !== me.sp) { me.x = mine.x; me.y = mine.y; me.a = mine.a; me.sp = mine.sp; }
      if (s.ph !== lastPh) onPhase(lastPh, s.ph);
    }

    function enterPlay() {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      $('[data-a="invite"]').hidden = solo;
      lastPh = '';
      snap = null;
      if (sim) { roster = sim.roster(); gotSnap(sim.snap()); }
      else { lastPh = 'lobby'; renderLobby(); }
    }

    // ---------- phases ----------
    function onPhase(prev: string, ph: string) {
      lastPh = ph;
      giftsEl.hidden = true; chimneyEl.hidden = true;
      panel.hidden = true; panel.innerHTML = '';
      panelKey = '';
      if (ph === 'lobby') renderLobby();
      else if (ph === 'pole') { if (iAmSanta()) renderPole(); else renderKidShop(); }
      else if (ph === 'fly') { jingle(); if (!iAmSanta()) renderKidShop(); }
      else if (ph === 'house') { /* hud only */ }
    }

    function renderLobby() {
      if (lastPh !== 'lobby') return;
      panel.hidden = false;
      const isHost = !!sim;
      panel.innerHTML = `<div class="bs-card bs-lobby">
        <h2>🎄 Get ready!</h2>
        <p>One person is <b>Santa</b>; everyone else is a <b>kid</b> trying to catch him in the dark.</p>
        <div class="bs-plist">${roster.list.map((p) => `<div class="bs-p${p.id === roster.santa ? ' santa' : ''}"><span>${p.id === roster.santa ? '🎅' : '🧒'} ${esc(p.name)}${p.id === myId ? ' (you)' : ''}</span>${isHost && p.id !== roster.santa ? `<button data-a="mksanta" data-id="${p.id}">Make Santa</button>` : ''}</div>`).join('')}</div>
        ${code ? `<p class="bs-codeline">Code: <b>${esc(code)}</b> <button data-a="invite">📱 Invite</button></p>` : ''}
        ${isHost ? `<button class="bs-go" data-a="start">${roster.list.length < 2 ? 'Start (bots will be the kids)' : 'Start!'}</button>` : '<p><i>Waiting for the host to start…</i></p>'}
      </div>`;
    }

    // the North Pole: three places to upgrade, and the sleigh
    let panelKey = '';
    function renderPole() {
      panel.hidden = false;
      panel.innerHTML = `<div class="bs-card bs-pole">
        <div class="bs-eco" data-f="eco"></div>
        <div class="bs-banner" data-f="banner"></div>
        <div class="bs-places">
          <section><h3>🎅 Santa</h3><div data-up="santa"></div></section>
          <section><h3>🧝 Workshop</h3><p class="bs-rate" data-f="toyrate"></p><div data-up="workshop"></div><button class="bs-hand" data-a="hand" data-w="toy">🔨 Make a toy <small data-f="htoy"></small></button></section>
          <section><h3>⛏️ Mines</h3><p class="bs-rate" data-f="coalrate"></p><div data-up="mines"></div><button class="bs-hand" data-a="hand" data-w="coal">⛏️ Dig coal <small data-f="hcoal"></small></button></section>
        </div>
        <button class="bs-go bs-fly" data-a="sleigh">🛷 Fly to a house!</button>
        <p class="bs-tip">Nice kids need 🎁 toys and naughty kids need 🪨 coal. Without enough, kids wake up easier and leave fewer cookies.</p>
      </div>`;
      for (const u of SANTA_UPGRADES) {
        panel.querySelector(`[data-up="${u.place}"]`)!.insertAdjacentHTML('beforeend', `<button class="bs-up" data-a="upg" data-u="${u.k}"><span class="i">${u.icon}</span><span><b>${u.name}</b> <i data-lv="${u.k}"></i><small>${u.what}</small></span><span class="c" data-cost="${u.k}"></span></button>`);
      }
      updatePole();
    }
    function updatePole() {
      if (!snap || panel.hidden || !panel.querySelector('.bs-pole')) return;
      const e = snap.e;
      const key = JSON.stringify(e);
      if (key === panelKey) return;
      panelKey = key;
      const f = (k: string) => panel.querySelector<HTMLElement>(`[data-f="${k}"]`)!;
      f('eco').innerHTML = `<span>🍪 <b>${e.c}</b> cookies</span><span>🎁 <b>${e.t}</b> toys</span><span>🪨 <b>${e.o}</b> coal</span><span>🏠 ${e.hs} houses</span>`;
      const banners: string[] = [];
      if (e.x) banners.push('🎄 It’s Christmas! Every cookie counts 10x today!');
      if (e.b) banners.push('😤 You got caught, so the next house gives 1.25x cookies.');
      f('banner').innerHTML = banners.map((b) => `<p>${b}</p>`).join('');
      f('toyrate').textContent = `${(toyRate(e.u.workshop) * 60).toFixed(0)} toys a minute`;
      f('coalrate').textContent = `${(coalRate(e.u.mines) * 60).toFixed(0)} coal a minute`;
      f('htoy').textContent = `${e.h.toy}/${HAND_CLICKS}`;
      f('hcoal').textContent = `${e.h.coal}/${HAND_CLICKS}`;
      for (const u of SANTA_UPGRADES) {
        const lv = e.u[u.k], max = lv >= u.max, cost = upgradeCost(u.base, lv);
        panel.querySelector<HTMLElement>(`[data-lv="${u.k}"]`)!.textContent = `Lv ${lv}${max ? ' (max)' : ''}`;
        panel.querySelector<HTMLElement>(`[data-cost="${u.k}"]`)!.textContent = max ? '✓' : `🍪 ${cost}`;
        panel.querySelector<HTMLButtonElement>(`[data-u="${u.k}"]`)!.disabled = max || e.c < cost;
      }
    }

    // kids' shop: when Santa isn't in the house
    function renderKidShop() {
      panel.hidden = false;
      panel.innerHTML = `<div class="bs-card bs-shop">
        <h3 data-f="title"></h3>
        <p class="bs-eco" data-f="kt"></p>
        <div class="bs-shoplist">
          ${KID_UPGRADES.map((u) => `<button class="bs-up" data-a="kbuy" data-u="${u.k}"><span class="i">${u.icon}</span><span><b>${u.name}</b> <i data-lv="${u.k}"></i><small>${u.what}</small></span><span class="c" data-cost="${u.k}"></span></button>`).join('')}
          ${TRAPS.map((t) => `<button class="bs-up" data-a="tbuy" data-t="${t.k}"><span class="i">${t.icon}</span><span><b>${t.name}</b> <i data-have="${t.k}"></i><small>${t.what}</small></span><span class="c">🧸 ${t.cost}</span></button>`).join('')}
        </div>
        <p class="bs-tip">Walk around the dark house and press <b>T</b> ${touch ? '(🪤)' : ''} to set a trap where you stand.</p>
        <button class="bs-ghost" data-a="hideshop">Hide shop</button>
      </div>`;
      panelKey = '';
      updateKidShop();
    }
    function updateKidShop() {
      if (!snap || panel.hidden || !panel.querySelector('.bs-shop')) return;
      const pe = snap.pe.find((p) => p[0] === myId);
      if (!pe) return;
      const key = JSON.stringify(pe) + snap.ph;
      if (key === panelKey) return;
      panelKey = key;
      const [, kt, feet, light, sleep, bell, sticky, bombs] = pe;
      const lv: Record<KidUpgrade, number> = { feet, light, sleep };
      panel.querySelector<HTMLElement>('[data-f="title"]')!.textContent = snap.ph === 'fly' ? '🛷 Santa is coming! Back to bed…' : '🎅 Santa is at the North Pole. Get ready!';
      panel.querySelector<HTMLElement>('[data-f="kt"]')!.innerHTML = `🧸 <b>${kt}</b> toys to spend (catch Santa to get more)`;
      for (const u of KID_UPGRADES) {
        const l = lv[u.k], max = l >= u.max, cost = kidCost(u.base, l);
        panel.querySelector<HTMLElement>(`[data-lv="${u.k}"]`)!.textContent = `Lv ${l}${max ? ' (max)' : ''}`;
        panel.querySelector<HTMLElement>(`[data-cost="${u.k}"]`)!.textContent = max ? '✓' : `🧸 ${cost}`;
        panel.querySelector<HTMLButtonElement>(`[data-u="${u.k}"]`)!.disabled = max || kt < cost || snap.ph === 'house';
      }
      const have: Record<TrapKind, number> = { bell, sticky, light: bombs };
      for (const t of TRAPS) {
        panel.querySelector<HTMLElement>(`[data-have="${t.k}"]`)!.textContent = `(have ${have[t.k]})`;
        panel.querySelector<HTMLButtonElement>(`[data-t="${t.k}"]`)!.disabled = kt < t.cost || snap.ph === 'house';
      }
    }

    // ---------- gifts and the chimney ----------
    function openGifts() {
      if (!snap || !iAmSanta() || snap.ph !== 'house') return;
      giftsEl.hidden = false;
      chimneyEl.hidden = true;
      renderGifts();
    }
    let giftsKey = '';
    function renderGifts() {
      if (giftsEl.hidden || !snap) return;
      const key = JSON.stringify(snap.k.map((k) => [k[0], k[8], k[7]])) + snap.e.t + ',' + snap.e.o;
      if (key === giftsKey) return;
      giftsKey = key;
      const e = snap.e;
      giftsEl.innerHTML = `<div class="bs-card"><h2>🎄 The tree</h2>
        <p class="bs-eco"><span>🎁 ${e.t} toys</span><span>🪨 ${e.o} coal</span></p>
        <div class="bs-giftlist">${snap.k.map((k) => {
          const [id, , , , , , , nice, gift, , , name] = k;
          return `<div class="bs-gk"><span>${nice ? '😇' : '😈'} <b>${esc(name)}</b> <small>${nice ? 'nice' : 'naughty'}</small></span>${gift
            ? `<span class="bs-done">${gift === 1 ? '🎁 present' : '🪨 coal'} ✓</span>`
            : `<button data-a="gift" data-k="${id}" data-w="1" ${e.t < 1 ? 'disabled' : ''}>🎁 Present</button><button data-a="gift" data-k="${id}" data-w="2" ${e.o < 1 ? 'disabled' : ''}>🪨 Coal</button>`}</div>`;
        }).join('')}</div>
        <button class="bs-ghost" data-a="closegifts">Done</button></div>`;
    }
    function openChimney() {
      if (!snap || !iAmSanta()) return;
      giftsEl.hidden = true;
      chimneyEl.hidden = false;
      const left = snap.k.filter((k) => !k[8]).length;
      chimneyEl.innerHTML = `<div class="bs-card"><h2>⬆️ Up the chimney</h2>
        ${left ? `<p class="bs-warn">${left} kid${left > 1 ? 's' : ''} still ${left > 1 ? 'have' : 'has'} no gift! This house won't count.</p>` : '<p>All the gifts are under the tree. 🎄</p>'}
        ${snap.plate[0] ? '' : '<p class="bs-warn">You haven’t eaten the cookies yet! 🍪</p>'}
        <button class="bs-go" data-a="leave" data-to="next">🏠 Next house <small>(N)</small></button>
        <button class="bs-go alt" data-a="leave" data-to="pole">🎅 North Pole <small>(P)</small></button>
        <button class="bs-ghost" data-a="closechimney">Stay</button></div>`;
    }

    // what E does right now
    type Ctx = { k: 'unhide' | 'hide' | 'cookies' | 'chimney' | 'tree' | 'check'; text: string } | null;
    function context(): Ctx {
      const hs = house();
      if (!snap || !hs || snap.ph !== 'house') return null;
      const d = (x: number, y: number) => Math.hypot(x - me.x, y - me.y);
      if (iAmSanta()) {
        if (!snap.s) return null;
        if (snap.s[3] >= 0) return { k: 'unhide', text: 'E: come out of hiding' };
        if (d(hs.fire.x, hs.fire.y) < 1.8) return { k: 'chimney', text: 'E: go up the chimney' };
        if (!snap.plate[0] && d(hs.plate.x, hs.plate.y) < 2.2) return { k: 'cookies', text: `E: eat the cookies${snap.plate[1] ? ' and drink the milk (2x!)' : ''}` };
        if (d(hs.tree.x, hs.tree.y) < 3.3 && snap.k.some((k) => !k[8])) return { k: 'tree', text: touch ? 'Tap the tree (or ✋) to leave gifts' : 'Click the tree (or E) to leave gifts' };
        const h = hs.hides.find((q) => d(q.x + 0.5, q.y + 0.5) < 1.1);
        if (h) return { k: 'hide', text: `E: hide in ${HIDE_NAMES[h.kind]}` };
        return null;
      }
      const k = myKid();
      if (!k || k[5] !== 'awake') return null;
      const h = hs.hides.find((q) => d(q.x + 0.5, q.y + 0.5) < 1.4);
      if (h) return { k: 'check', text: `E: look in ${HIDE_NAMES[h.kind]}` };
      return null;
    }
    function doUse() {
      const c = context();
      if (!c) return;
      if (c.k === 'unhide' || c.k === 'hide') act({ k: 'hide' });
      else if (c.k === 'cookies') act({ k: 'cookies' });
      else if (c.k === 'chimney') openChimney();
      else if (c.k === 'tree') openGifts();
      else if (c.k === 'check') act({ k: 'check' });
    }

    // ---------- clicks ----------
    play.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      const btn = t.closest<HTMLElement>('[data-a]');
      const a = btn?.dataset.a;
      if (!a) return;
      if (a === 'menu') menuEl.hidden = false;
      else if (a === 'resume') menuEl.hidden = true;
      else if (a === 'leave' && btn!.closest('.bs-menu')) { leave(true); showMenu(); }
      else if (a === 'invite') void showInvite();
      else if (a === 'closeinvite') inviteEl.hidden = true;
      else if (a === 'start') { if (sim && sim.santaId === myId) sim.eco = loadEco(); act({ k: 'start' }); }
      else if (a === 'mksanta') { act({ k: 'santa', pid: Number(btn!.dataset.id) }); sendRoster(); }
      else if (a === 'sleigh') act({ k: 'sleigh' });
      else if (a === 'upg') { act({ k: 'upg', u: btn!.dataset.u as SantaUpgrade }); }
      else if (a === 'hand') { act({ k: 'hand', what: btn!.dataset.w === 'coal' ? 'coal' : 'toy' }); tone(btn!.dataset.w === 'coal' ? 220 : 660, 0.06, 'square'); }
      else if (a === 'kbuy') act({ k: 'kbuy', u: btn!.dataset.u as KidUpgrade });
      else if (a === 'tbuy') act({ k: 'tbuy', trap: btn!.dataset.t as TrapKind });
      else if (a === 'hideshop') { panel.hidden = true; toast('Press B to open the shop again.'); }
      else if (a === 'gift') { act({ k: 'gift', kid: Number(btn!.dataset.k), what: btn!.dataset.w === '2' ? 2 : 1 }); }
      else if (a === 'closegifts') giftsEl.hidden = true;
      else if (a === 'leave') { act({ k: 'leave', to: btn!.dataset.to === 'pole' ? 'pole' : 'next' }); chimneyEl.hidden = true; }
      else if (a === 'closechimney') chimneyEl.hidden = true;
      else if (a === 'use') doUse();
      else if (a === 'windup') act({ k: 'windup' });
      else if (a === 'trap') placeTrap();
      else if (a === 'seltrap') { selTrap = btn!.dataset.t as TrapKind; hudKey = ''; }
      else if (a === 'shop') { if (snap && snap.ph !== 'house') renderKidShop(); }
    });

    async function showInvite() {
      if (!code) return;
      const url = `${location.origin}${location.pathname}?santa=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="bs-card"><h2>Come catch Santa!</h2>
        <p>Scan this with a phone camera:</p><img class="bs-qr" alt="QR code to join">
        <p>Or open Being Santa and type the code:</p><div class="bs-bigcode">${esc(code)}</div>
        <button class="bs-go" data-a="closeinvite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.bs-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.bs-qr')?.remove(); }
    }

    let selTrap: TrapKind = 'light';
    const trapsHave = (pe: Snap['pe'][number]): Record<TrapKind, number> => ({ bell: pe[5], sticky: pe[6], light: pe[7] });
    function placeTrap() {
      if (!snap) return;
      const pe = snap.pe.find((p) => p[0] === myId);
      if (!pe) return;
      const k = myKid();
      if (!k || !canMoveKid(k[5])) { toast('Wake up first!'); return; }
      const have = trapsHave(pe);
      const pick = have[selTrap] > 0 ? selTrap : TRAPS.find((t) => have[t.k] > 0)?.k;
      if (pick) act({ k: 'trap', trap: pick });
      else toast('No traps! Buy some while Santa is away.');
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let spaceHeld = false, holdAcc = 0;
    let mouse: { x: number; y: number; t: number } | null = null;
    const onKey = (ev: KeyboardEvent) => {
      if (!playing || (ev.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = ev.key.toLowerCase();
      const down = ev.type === 'keydown';
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
      if (down) keys.add(k); else keys.delete(k);
      if (k === ' ') {
        if (down && !ev.repeat && kidAsleep()) { act({ k: 'tap' }); tick(); }
        spaceHeld = down;
      }
      if (!down || ev.repeat) return;
      if (k === 'e' || k === 'enter') { if (!giftsEl.hidden) giftsEl.hidden = true; else doUse(); }
      else if (k === 'q') act({ k: 'windup' });
      else if (k === 't') placeTrap();
      else if (k === 'b' && snap && snap.ph !== 'house' && !iAmSanta()) renderKidShop();
      else if (k === 'n' && !chimneyEl.hidden) { act({ k: 'leave', to: 'next' }); chimneyEl.hidden = true; }
      else if (k === 'p' && !chimneyEl.hidden) { act({ k: 'leave', to: 'pole' }); chimneyEl.hidden = true; }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const kidAsleep = () => { const k = myKid(); return !!k && k[5] === 'sleep' && snap?.ph === 'house'; };

    canvas.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse') mouse = { x: ev.offsetX, y: ev.offsetY, t: performance.now() }; });
    canvas.addEventListener('click', (ev) => {
      // clicking the tree leaves gifts (Tim's page: left click)
      const hs = house();
      if (!hs || !snap || !iAmSanta() || snap.ph !== 'house') return;
      const w = toWorld(ev.offsetX, ev.offsetY);
      if (Math.hypot(w.x - hs.tree.x, w.y - hs.tree.y) > 1.5) return;
      if (Math.hypot(me.x - hs.tree.x, me.y - hs.tree.y) > 3.3) { toast('Walk up to the tree first!'); return; }
      if (snap.s && snap.s[3] >= 0) { toast('Come out of hiding first (E).'); return; }
      openGifts();
    });

    // the stick: drag anywhere on the left half
    let stick: { id: number; ox: number; oy: number; dx: number; dy: number } | null = null;
    el.addEventListener('pointerdown', (ev) => {
      if (!touch || !playing || ev.pointerType === 'mouse') return;
      if ((ev.target as HTMLElement).closest('button, .bs-card, .bs-panel')) return;
      if (ev.clientX > innerWidth * 0.5) return;
      stick = { id: ev.pointerId, ox: ev.clientX, oy: ev.clientY, dx: 0, dy: 0 };
      stickEl.hidden = false;
      stickEl.style.left = `${ev.clientX - 55}px`; stickEl.style.top = `${ev.clientY - 55}px`;
      knob.style.transform = 'translate(0,0)';
    });
    el.addEventListener('pointermove', (ev) => {
      if (!stick || ev.pointerId !== stick.id) return;
      let dx = ev.clientX - stick.ox, dy = ev.clientY - stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > 45) { dx *= 45 / d; dy *= 45 / d; }
      stick.dx = dx / 45; stick.dy = dy / 45;
      knob.style.transform = `translate(${dx}px,${dy}px)`;
    });
    const endStick = (ev: PointerEvent) => { if (stick && ev.pointerId === stick.id) { stick = null; stickEl.hidden = true; } };
    el.addEventListener('pointerup', endStick);
    el.addEventListener('pointercancel', endStick);
    // the wake button: tap it, or hold it
    pad.addEventListener('pointerdown', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-hold]');
      if (!b) return;
      ev.preventDefault();
      if (kidAsleep()) { act({ k: 'tap' }); tick(); }
      spaceHeld = true;
    });
    const unhold = () => { if (!keys.has(' ')) spaceHeld = false; };
    pad.addEventListener('pointerup', unhold);
    pad.addEventListener('pointercancel', unhold);
    pad.addEventListener('pointerleave', unhold);
    let padKey = '';
    function updatePad() {
      if (!touch || !snap) { pad.innerHTML = ''; padKey = ''; return; }
      let k = '';
      if (snap.ph === 'house' && iAmSanta()) k = 'santa';
      else if (!iAmSanta()) { const kid = myKid(); k = kid && kid[5] === 'sleep' && snap.ph === 'house' ? 'sleep' : kid && canMoveKid(kid[5]) ? 'kid' : ''; }
      if (k === padKey) return;
      padKey = k;
      pad.innerHTML = k === 'santa' ? '<button data-a="windup" title="Wind-up Santa (Q)">🔧</button><button class="big" data-a="use" title="Use (E)">✋</button>'
        : k === 'kid' ? `<button data-a="trap" title="Set a trap (T)">🪤</button>${snap.ph !== 'house' ? '<button data-a="shop">🛒</button>' : ''}<button class="big" data-a="use" title="Look (E)">✋</button>`
        : k === 'sleep' ? '<button class="huge" data-hold="1">😴<small>Tap or hold to wake up</small></button>' : '';
    }

    // ---------- the camera ----------
    let cam: Cam | null = null;
    function toWorld(px: number, py: number) {
      if (!cam) return { x: -99, y: -99 };
      return { x: (px - cam.w / 2) / cam.S + cam.x, y: (py - cam.h / 2) / cam.S + cam.y };
    }

    // ---------- the loop ----------
    let raf = 0, last = performance.now(), acc = 0, sendAcc = 0, posAcc = 0, hudAcc = 0, stepN = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!playing) return;
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      moveMe(dt);

      // the host runs the world
      if (sim) {
        if (sim.ph === 'house' || (sim.ph === 'pole' && !iAmSanta())) sim.setPos(myId, me.x, me.y, me.a, me.sp, me.moving);
        acc += dt;
        while (acc >= STEP) { acc -= STEP; sim.step(STEP); stepN++; }
        const s = sim.snap();
        sendAcc += dt;
        if (sendAcc >= 1 / 15 && sendTo.size) {
          sendAcc = 0;
          for (const send of sendTo.values()) send(s, true);
        }
        if (sim.fx.length) {
          const list = sim.fx.splice(0);
          for (const send of sendTo.values()) send({ t: 'fx', list });
          for (const f of list) onFx(f);
        }
        gotSnap(s);
        if (saveT > 0 && (saveT -= dt) <= 0 && sim.santaId === sim.hostId) { saveT = 0; saveEco(sim.eco); }
      } else if (friend && snap) {
        posAcc += dt;
        if (posAcc >= 0.05) { posAcc = 0; if (canMove()) friend.sendFast({ t: 'pos', x: me.x, y: me.y, a: me.a, sp: me.sp, m: me.moving ? 1 : 0 }); }
      }
      if (spaceHeld && kidAsleep()) {
        holdAcc += dt;
        if (holdAcc >= 0.25) { act({ k: 'hold', s: holdAcc }); holdAcc = 0; }
      } else holdAcc = 0;

      draw(now / 1000, dt, w, h);
      hudAcc += dt;
      if (hudAcc > 0.1) { hudAcc = 0; updateHud(); }
    }

    function canMove() {
      if (!snap) return false;
      if (iAmSanta()) return snap.ph === 'house' && !!snap.s && snap.s[3] < 0;
      const k = myKid();
      return !!k && canMoveKid(k[5]) && (snap.ph === 'house' || snap.ph === 'pole');
    }

    function moveMe(dt: number) {
      const hs = house();
      me.moving = false;
      if (!snap || !hs || !canMove()) return;
      let dx = 0, dy = 0;
      if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
      if (keys.has('arrowright') || keys.has('d')) dx += 1;
      if (keys.has('arrowup') || keys.has('w')) dy -= 1;
      if (keys.has('arrowdown') || keys.has('s')) dy += 1;
      if (stick) { dx = stick.dx; dy = stick.dy; }
      const m = Math.hypot(dx, dy);
      let speed: number;
      if (iAmSanta()) speed = santaSpeed(snap.e.u.speed) * (snap.s && snap.s[6] > 0 ? 0.35 : 1);
      else speed = kidSpeed(snap.pe.find((p) => p[0] === myId)?.[2] ?? 0);
      if (m > 0.1) {
        const n = Math.min(1, m);
        moveBody(hs, me, (dx / m) * n * speed * dt, (dy / m) * n * speed * dt);
        me.moving = true;
        if (!(mouse && performance.now() - mouse.t < 1500 && !iAmSanta())) me.a = turn(me.a, Math.atan2(dy, dx), dt * 12);
      }
      // kids point their flashlight at the mouse
      if (!iAmSanta() && mouse && performance.now() - mouse.t < 1500 && cam) {
        const wpt = toWorld(mouse.x, mouse.y);
        me.a = Math.atan2(wpt.y - me.y, wpt.x - me.x);
      }
    }
    const turn = (a: number, to: number, max: number) => { let d = to - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + Math.max(-max, Math.min(max, d)); };

    function smooth(key: string, x: number, y: number, a: number, dt: number) {
      if (sim) return { x, y, a };
      let s = shown.get(key);
      if (!s || Math.hypot(s.x - x, s.y - y) > 3) { s = { x, y, a }; shown.set(key, s); return s; }
      const f = 1 - Math.exp(-dt * 14);
      s.x += (x - s.x) * f; s.y += (y - s.y) * f; s.a = turn(s.a, a, Math.PI * f * 2);
      return s;
    }

    function draw(t: number, dt: number, w: number, h: number) {
      if (!snap || snap.ph === 'lobby') { drawPole(ctx, w, h, t, 0); return; }
      if (snap.ph === 'fly') { drawFly(ctx, w, h, t, 1 - snap.ft / 2.8); return; }
      if (snap.ph === 'pole' && iAmSanta()) { drawPole(ctx, w, h, t, snap.e.u.workshop); return; }
      const hs = house()!;
      const santaView = iAmSanta();
      const mk = myKid();
      // camera: the whole house if it fits, otherwise follow me
      let S = Math.min(w / (hs.w + 0.5), (h - 50) / (hs.h + 0.5));
      const follow = S < 30;
      if (follow) S = Math.min(40, Math.max(30, Math.min(w, h) / 11));
      let cx = hs.w / 2, cy = hs.h / 2 - (follow ? 0 : 0.6);
      if (follow) {
        const fx = santaView || mk ? me.x : cx, fy = santaView || mk ? me.y : cy;
        const hw = w / 2 / S, hh = h / 2 / S;
        cx = hs.w <= hw * 2 ? hs.w / 2 : Math.max(hw, Math.min(hs.w - hw, fx));
        cy = hs.h <= hh * 2 ? hs.h / 2 : Math.max(hh - 1, Math.min(hs.h - hh + 1, fy));
      }
      cam = { x: cx, y: cy, S, w, h };
      const kids: DKid[] = snap.k.map((k) => {
        const [id, pid, x, y, a, st, , nice, gift, , color, name, , bed] = k;
        const mine = pid === myId && !santaView;
        const p = mine ? { x: me.x, y: me.y, a: me.a } : smooth('k' + id, x, y, a, dt);
        const pe = pid >= 0 ? snap!.pe.find((q) => q[0] === pid) : null;
        const L = pe ? kidLight(pe[3]) : { range: 5.5, half: 0.5 };
        return { id, pid, x: p.x, y: p.y, a: p.a, st, nice: !!nice, gift, color, name, bed, range: L.range, half: L.half };
      });
      let santa: DrawState['santa'] = null;
      if (snap.s && (snap.ph === 'house' || snap.ph === 'caught')) {
        const [x, y, a, hid, , seen, stuck, lit] = snap.s;
        const p = santaView && snap.ph === 'house' ? { x: me.x, y: me.y, a: me.a } : smooth('s', x, y, a, dt);
        santa = { x: p.x, y: p.y, a: p.a, hid, seen, stuck, lit };
      }
      const ds: DrawState = {
        hs, santa, kids, role: santaView ? 'santa' : 'kid', myKid: mk ? mk[0] : -1, myPid: myId, time: t,
        decoys: snap.d.map(([x, y, a], i) => smooth('d' + i, x, y, a, dt)),
        traps: snap.tr.map(([x, y, k, by]) => ({ x, y, k, by })),
        plate: { taken: !!snap.plate[0], milk: !!snap.plate[1] },
        extras: hs.extras.filter((_, i) => snap!.cx[i]),
        gifts: snap.k.filter((k) => k[8] === 1).length,
      };
      drawHouse(ctx, cam, ds);
      // floating words
      ctx.textAlign = 'center';
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life -= dt; f.y -= dt * 0.8;
        if (f.life <= 0) { floaters.splice(i, 1); continue; }
        ctx.globalAlpha = Math.min(1, f.life);
        ctx.font = `900 ${Math.round(S * 0.5)}px ui-rounded, system-ui, sans-serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)';
        const px = (f.x - cam.x) * S + w / 2, py = (f.y - cam.y) * S + h / 2;
        ctx.strokeText(f.text, px, py); ctx.fillStyle = f.color; ctx.fillText(f.text, px, py);
      }
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
      if (flash > 0) { ctx.fillStyle = `rgba(255,250,210,${flash * 0.7})`; ctx.fillRect(0, 0, w, h); flash = Math.max(0, flash - dt * 2); }
      // red edges while seen
      if (santaView && snap.s && snap.s[5] >= 0) {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
        g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,0,0,${0.35 + 0.15 * Math.sin(t * 12)})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
    }

    let hudKey = '';
    const setHud = (html: string) => { if (html !== hudKey) { hudKey = html; hud.innerHTML = html; } };
    function updateHud() {
      if (!snap) return;
      updatePad();
      const e = snap.e, ph = snap.ph;
      const santaView = iAmSanta();
      if (ph === 'pole' && santaView) updatePole();
      if (!santaView && ph !== 'house' && ph !== 'lobby') updateKidShop();
      renderGifts();
      if (!giftsEl.hidden) { const hs = house(); if (!hs || ph !== 'house' || Math.hypot(me.x - hs.tree.x, me.y - hs.tree.y) > 3.6) giftsEl.hidden = true; }
      if (ph !== 'house') chimneyEl.hidden = true;
      // top line
      if (ph === 'lobby') setHud('<b>🎅 Being Santa</b>');
      else if (santaView) {
        const badges: string[] = [];
        if (ph === 'house') {
          badges.push(`🏠 House ${snap.hn}`);
          if (snap.plate[1] && !snap.plate[0]) badges.push('🥛 Milk: 2x cookies');
          if (e.mult > 1) badges.push(`✨ ${e.mult}x cookies`);
          if (e.sh) badges.push('⚠️ Not enough gifts');
          if (snap.s && snap.s[7] > 0) badges.push(`💡 Lit up! ${Math.ceil(snap.s[7])}`);
          const left = snap.cx.filter((c) => c).length;
          if (left) badges.push(`🍪 ${left} stray cookie${left > 1 ? 's' : ''} to find`);
        }
        setHud(`<span>🍪 ${e.c}</span><span>🎁 ${e.t}</span><span>🪨 ${e.o}</span>${ph === 'house' ? `<span title="Wind-up Santas (Q)">🔧 ${e.w}</span>` : ''}${badges.map((b) => `<span class="badge">${b}</span>`).join('')}`);
      } else {
        const pe = snap.pe.find((p) => p[0] === myId);
        const k = myKid();
        const have = pe ? trapsHave(pe) : { bell: 0, sticky: 0, light: 0 };
        setHud(`<span>🧒 Kid${k ? ` · ${k[7] ? '😇 Nice' : '😈 Naughty'}` : ''}</span><span>🧸 ${pe?.[1] ?? 0}</span>${TRAPS.map((t) => `<button class="bs-chip${t.k === selTrap ? ' on' : ''}" data-a="seltrap" data-t="${t.k}" title="${t.name}: set with T">${TRAP_ICON[t.k]} ${have[t.k]}</button>`).join('')}${ph === 'house' ? `<span class="badge">🏠 House ${snap.hn}</span>` : ''}${snap.s && snap.s[7] > 0 ? `<span class="badge">💡 Santa lit up ${Math.ceil(snap.s[7])}</span>` : ''}`);
      }
      // the kids (for Santa)
      if (santaView && ph === 'house') {
        kidsBar.hidden = false;
        kidsBar.innerHTML = snap.k.map((k) => `<span class="${k[5] === 'sleep' ? 'zz' : 'up'}">${k[5] === 'sleep' ? '😴' : '👀'} ${esc(k[11])} ${k[7] ? '😇' : '😈'}${k[8] ? (k[8] === 1 ? '🎁' : '🪨') : ''}${k[1] < 0 && k[5] !== 'sleep' ? ` <small title="${STRATEGIES.find((q) => q.k === k[14])?.name}">${STRATEGIES.find((q) => q.k === k[14])?.icon}</small>` : ''}</span>`).join('');
      } else kidsBar.hidden = true;
      // seen
      const seen = santaView && snap.s && ph === 'house' ? snap.s[5] : -1;
      seenEl.hidden = seen < 0;
      if (seen >= 0) seenEl.innerHTML = `👀 SEEN! Get out of sight! <b>${seen.toFixed(1)}</b>`;
      // the hint
      const c = context();
      let hint = c?.text ?? '';
      if (!hint && santaView && ph === 'house') {
        if (snap.k.some((k) => !k[8])) hint = touch ? 'Go to the 🎄 tree and tap it to leave gifts' : 'Go to the 🎄 tree and click it to leave gifts · Q: wind-up Santa';
        else if (!snap.plate[0]) hint = 'The 🍪 cookies are in the kitchen! Then back up the chimney.';
        else hint = 'Go back up the chimney 🔥';
      }
      if (!hint && !santaView && ph === 'house') { const k = myKid(); if (k && k[5] === 'awake') hint = touch ? 'Find Santa and touch him! ✋ looks in hiding spots' : 'Find Santa and touch him! Mouse aims the flashlight · E looks in hiding spots · T sets the picked trap'; }
      if (!hint && !santaView && ph === 'pole') hint = 'Santa is away: buy upgrades and set traps (T)';
      hintEl.hidden = !hint; hintEl.textContent = hint;
      // asleep (kids)
      const k = myKid();
      if (!santaView && k && ph === 'house' && k[5] === 'sleep') {
        sleepEl.hidden = false;
        const pe = snap.pe.find((p) => p[0] === myId);
        const mult = (k[12] ? 0.6 : 1) * (e.sh ? 0.75 : 1) * (1 - 0.1 * (pe?.[4] ?? 0));
        sleepEl.innerHTML = `<div><h2>😴 You're fast asleep…</h2>
          <p>${snap.grace > 0 ? `Shh… you can wake up in ${Math.ceil(snap.grace)}` : touch ? `Tap the 😴 button ${Math.ceil(WAKE_TAPS * mult)} times or hold it ${Math.ceil(WAKE_HOLD * mult)} seconds to wake up!` : `Tap <b>Space</b> ${Math.ceil(WAKE_TAPS * mult)} times or hold it ${Math.ceil(WAKE_HOLD * mult)} seconds to wake up!`}</p>
          <div class="bs-bar"><i style="width:${Math.min(100, k[6])}%"></i></div>
          <p class="bs-small">You're on the ${k[7] ? '😇 Nice' : '😈 Naughty'} list${k[8] ? `, and Santa left you ${k[8] === 1 ? 'a 🎁 present' : '🪨 coal'}` : ''}.</p></div>`;
      } else if (!santaView && ph === 'fly') {
        sleepEl.hidden = false;
        sleepEl.innerHTML = '<div><h2>🛷 Santa is on his way!</h2><p>Everyone into bed…</p></div>';
      } else sleepEl.hidden = true;
    }

    // ---------- effects ----------
    function toast(text: string, cls = '') {
      const d = document.createElement('div');
      d.className = `bs-toast ${cls}`;
      d.textContent = text;
      toastsEl.appendChild(d);
      while (toastsEl.children.length > 4) toastsEl.firstChild!.remove();
      setTimeout(() => d.remove(), 3500);
    }
    let bigT = 0;
    function big(html: string, secs: number) {
      bigEl.innerHTML = html; bigEl.hidden = false;
      clearTimeout(bigT);
      bigT = window.setTimeout(() => (bigEl.hidden = true), secs * 1000);
    }
    const float = (x: number | undefined, y: number | undefined, text: string, color: string) => { if (x != null && y != null) floaters.push({ x, y, text, color, life: 1.6 }); };
    const mine = (f: Fx) => f.to == null || f.to === myId;

    function onFx(f: Fx) {
      if (!mine(f)) return;
      const santaView = iAmSanta();
      switch (f.k) {
        case 'toast': toast(f.text ?? ''); break;
        case 'warn': toast(f.text ?? '', 'bad'); tone(200, 0.2, 'square'); break;
        case 'buy': toast(f.text ?? ''); tone(880, 0.1); setTimeout(() => tone(1320, 0.12), 90); break;
        case 'made': tone(f.text === 'coal' ? 300 : 990, 0.12, 'triangle'); toast(f.text === 'coal' ? '🪨 +1 coal' : '🎁 +1 toy'); break;
        case 'stat': recordStat(GAME_ID, f.text ?? '', f.n ?? 1); break;
        case 'pole': if (santaView) big('<h1>🎅 North Pole</h1>', 1.4); break;
        case 'land':
          big(`<h1>🏠 House ${f.n}</h1><p>${santaView ? 'Down the chimney you go…' : 'Santa is here!'}</p>`, 1.8);
          tone(392, 0.15); setTimeout(() => tone(330, 0.2), 140);
          break;
        case 'gift':
          float(f.x, f.y, f.n === 1 ? '🎁' : '🪨', '#fff');
          if (f.text === 'right') { tone(784, 0.1); setTimeout(() => tone(1046, 0.15), 90); }
          else { toast(f.n === 1 ? 'Oops, a toy for a naughty kid! They\'ll wake up faster.' : 'Coal for a nice kid? Fewer cookies…', 'bad'); tone(220, 0.25, 'triangle'); }
          break;
        case 'cookies': {
          float(f.x, f.y, `+${f.n} 🍪`, '#ffd23f');
          toast(`🍪 +${f.n} cookies${f.text === 'milk' ? ' (🥛 milk: 2x!)' : ''}`);
          recordBest(GAME_ID, 'Most cookies from one house', f.n ?? 0);
          noise(0.15); setTimeout(() => noise(0.12), 160); setTimeout(() => noise(0.12), 320);
          break;
        }
        case 'windup': float(f.x, f.y, '🔧', '#e0c060'); sweep(300, 900, 0.3); break;
        case 'pop': float(f.x, f.y, '💥', '#fff'); tone(500, 0.08, 'square'); break;
        case 'woke':
          if (santaView) { toast(`⚠️ ${f.text} woke up!`, 'bad'); tone(330, 0.15, 'triangle'); setTimeout(() => tone(440, 0.2, 'triangle'), 140); }
          float(f.x, f.y, '❗', '#ff5050');
          break;
        case 'awake': toast('You\'re awake! Find Santa! 🔦'); tone(660, 0.2); break;
        case 'slept': toast(`😴 ${f.text} went back to sleep.`); break;
        case 'seen':
          if (santaView) { tone(880, 0.1, 'square'); setTimeout(() => tone(880, 0.1, 'square'), 150); if (navigator.vibrate) navigator.vibrate(80); }
          else toast(`👀 ${f.text} sees Santa!`);
          break;
        case 'escaped': toast('😮‍💨 Phew, out of sight!'); break;
        case 'hid': toast(`🤫 Hiding in ${f.text}`); break;
        case 'bell': float(f.x, f.y, '🔔', '#ffd23f'); jingle(); if (!santaView) toast('🔔 A jingle trap went off!'); else toast('🔔 You stepped on a jingle trap! Kids are waking!', 'bad'); break;
        case 'sticky': float(f.x, f.y, '🍯', '#d99a1a'); tone(150, 0.4, 'sawtooth'); break;
        case 'light': float(f.x, f.y, '💡', '#fff6a0'); flash = 1; sweep(200, 2400, 0.5); break;
        case 'crumb': float(f.x, f.y, `+${f.n} 🍪`, '#ffd23f'); noise(0.1); tone(1046, 0.08, 'triangle'); break;
        case 'up': sweep(300, 1200, 0.4); if (santaView && f.text === 'done') toast('🏠 House done!'); break;
        case 'fly': jingle(); break;
        case 'caught': {
          const lostT = Math.floor((f.n ?? 0) / 1000), lostC = (f.n ?? 0) % 1000;
          big(`<h1>${santaView ? '😱 CAUGHT!' : '🎉 Santa caught!'}</h1><p>${esc(f.text ?? '')}</p>${santaView ? `<p>Lost ${lostT} 🎁 and ${lostC} 🪨. The next house gives 1.25x cookies.</p>` : ''}`, 2.6);
          tone(santaView ? 160 : 660, 0.5, santaView ? 'sawtooth' : 'triangle');
          break;
        }
        case 'reward': toast(`🧸 +${f.n} toys!`); break;
      }
    }

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'sine') {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0.07, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }
    function sweep(from: number, to: number, len: number) {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.setValueAtTime(from, audio.currentTime);
        o.frequency.exponentialRampToValueAtTime(to, audio.currentTime + len);
        g.gain.setValueAtTime(0.05, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }
    function noise(len: number) {
      try {
        audio ??= new AudioContext();
        const n = Math.floor(audio.sampleRate * len), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
        const s = audio.createBufferSource(), g = audio.createGain();
        s.buffer = buf; g.gain.value = 0.08;
        s.connect(g).connect(audio.destination); s.start();
      } catch { /* no sound */ }
    }
    function jingle() { [1568, 1760, 1568, 1976, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle'), i * 70)); }
    function tick() { tone(1200 + Math.random() * 200, 0.03, 'square'); }

    // ---------- leaving ----------
    function leave(byMe: boolean) {
      playing = false;
      if (sim && sim.santaId === sim.hostId && sim.ph !== 'lobby') saveEco(sim.eco);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null;
      sim = null; snap = null; myId = -1; code = '';
      keyToId.clear(); sendTo.clear(); shown.clear();
      menuEl.hidden = true; inviteEl.hidden = true; giftsEl.hidden = true; chimneyEl.hidden = true; panel.hidden = true; bigEl.hidden = true;
      me.sp = -1;
    }
    const onHide = () => { if (sim && sim.santaId === sim.hostId && sim.ph !== 'lobby') saveEco(sim.eco); };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('games:save', onHide);

    if (import.meta.env.DEV) (window as unknown as { __bs: unknown }).__bs = { me, sim: () => sim, snap: () => snap };
    showMenu();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      leave(true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('games:save', onHide);
      clearTimeout(bigT);
      void audio?.close().catch(() => {});
    };
  },
};

export default game;

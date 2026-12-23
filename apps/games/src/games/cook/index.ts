// Cook, from Tim's handwritten pages: a blocky town in the Steal! look. Build a bakery on your 9 × 9 patch of
// gray wool, craft ovens and a menu board, bake crops into food, and sell it to the villagers for emeralds.
// Hire villagers with diplomas as farmers, chefs, cashiers and a boss, and sneak down the ladders of the
// stone, iron, gold, diamond and dragon bakeries to steal emeralds past their protectors. Up to 6 bakers:
// bots, or friends who join by QR code, code or the online list. The host's game runs the rules (sim.ts).
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoKeep, keepRun, keptNote, keptRun } from '../../hub/keep';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { playerName, recordStat } from '../../hub/account';
import { cleanCharacter, getCharacter } from '../../hub/character';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { SnapBuffer, lerp } from '../../net/smooth';
import { B, PLOTS, RIVAL_SPOTS, World, atTownShop, dirOf, inTownShop, rivalAt, isCrop, isDoor, overlaps, raycast, step, body as makeBody, type Body } from './world';
import {
  COLORS, CRAFTS, CROPS, FOODS, GOALS, ITEM, JOBS, JOB_IDS, RECIPES, RECIPE, SHOP, UPGRADES, WEAPONS, farmEvery, has, type Inv, type ItemId, type Job, type ShopTab,
} from './data';
import {
  HELD_IDS, Host, MAX_PLAYERS, NPC_KIND, REACH, STEP, customerBoost, type Act, type BoardRow, type MeState, type NSnap, type OSnap, type Phase, type Seeker, type ToFriend, type ToHost,
} from './sim';
import { Renderer, itemIcon, type PlayerView } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { isMuted, sfx, toggleMute } from './sound';

const GAME_ID = 'cook';
const NAME_KEY = 'cook-name';
type Kept = ReturnType<Host['keep']>;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const BOT_LEVELS = ['Easy', 'Normal', 'Hard', 'Super'];
type Snap = Extract<ToFriend, { t: 's' }>;

/** How long holding the mouse takes to break a block. */
function breakTime(b: number) {
  if (isCrop(b) || b === B.FLOWERS || b === B.LEAVES || b === B.GLASS) return 0.12;
  if (b === B.STONE || b === B.COBBLE || b === B.STONE_BRICK || b === B.BRICK || b === B.OVEN) return 0.55;
  if (b === B.LOG || b === B.PLANKS || b === B.CHEST || isDoor(b)) return 0.4;
  // the rival bakeries' tough blocks
  if (b === B.IRON_BLOCK) return 1;
  if (b === B.GOLD_BLOCK) return 1.2;
  if (b === B.DIAMOND_BLOCK) return 1.5;
  if (b === B.DRAGON_SCALE) return 1.7;
  if (b === B.OBSIDIAN) return 2;
  return 0.25;
}
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

const game: GameModule = {
  mount(root, { onExit }) {
    if (!hasWebGL2()) return showNo3D(root, 'Cook', onExit);
    document.title = 'Cook';
    root.innerHTML = `<div class="ck">
      <canvas class="ck-canvas"></canvas>
      <div class="ck-play" hidden>
        <div class="ck-cross"></div>
        <div class="ck-top"><div class="ck-me"></div><div class="ck-btns"><button data-a="invite">📱 Invite</button><button data-a="mute"></button><button data-a="menu">☰</button></div></div>
        <div class="ck-board"></div>
        <div class="ck-tip" hidden></div>
        <div class="ck-hint" hidden></div>
        <div class="ck-toasts"></div>
        <div class="ck-lobby"></div>
        <div class="ck-hotbar"></div>
        <div class="ck-touch">
          <div class="ck-stick"><i></i></div>
          <div class="ck-tbtns">
            <button data-t="jump">⬆<span>Jump</span></button>
            <button data-t="brk" class="big">⛏<span>Break</span></button>
            <button data-t="use">✋<span>Use / place</span></button>
            <button data-t="down">⬇<span>Down</span></button>
            <button data-t="craft">🛠️<span>Craft</span></button>
            <button data-t="shop">🛒<span>Shop</span></button>
            <button data-t="staff">👷<span>Staff</span></button>
            <button data-t="bag">🎒<span>Bag</span></button>
          </div>
        </div>
        <div class="ck-click" hidden><div><b>Click to play</b><small>Esc lets go of the mouse</small></div></div>
        <div class="ck-dim" hidden><div class="ck-panel"></div></div>
        <div class="ck-loading" hidden>Building the town…</div>
      </div>
      <div class="ck-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ck')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.ck-canvas');
    const screen = $('.ck-screen'), playEl = $('.ck-play'), meEl = $('.ck-me'), boardEl = $('.ck-board'), tipEl = $('.ck-tip'), hintEl = $('.ck-hint');
    const toastsEl = $('.ck-toasts'), lobbyEl = $('.ck-lobby'), hotbarEl = $('.ck-hotbar'), clickEl = $('.ck-click'), dim = $('.ck-dim'), panel = $('.ck-panel'), loadingEl = $('.ck-loading');
    const muteBtn = $('[data-a="mute"]');
    const touch = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touch);
    muteBtn.textContent = isMuted() ? '🔇' : '🔊';

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    let hostTimer = 0;
    /** Stops remembering the town (and saves it one last time). */
    let stopKeep: (() => void) | null = null;
    const keyToId = new Map<number, number>();
    const sendTo = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '';
    let myId = -1;
    let playing = false;
    let botLevel = 1;

    // ---------- what this player's game knows ----------
    let world: World | null = null;
    let ren: Renderer | null = null;
    let pb: Body | null = null;
    let yaw = 0, pitch = 0;
    let me: MeState | null = null;
    let board: BoardRow[] = [];
    let phase: Phase = 'lobby', goal = 500, winner = '';
    let seekers: Seeker[] = [];
    const chests = new Map<number, Inv>();
    const rchests = new Map<number, number>();
    let snaps = new SnapBuffer<Snap>();
    let ovens: OSnap[] = [];
    let latestNpcs: NSnap[] = [];
    let tpN = 0;
    const hotbar: (ItemId | null)[] = Array(9).fill(null);
    let sel = 0;

    function act(a: Act) {
      if (host) host.act(myId, a);
      else friend?.send({ t: 'a', a } satisfies ToHost);
    }

    // ---------- messages from the host ----------
    function onMsg(m: ToFriend) {
      switch (m.t) {
        case 'welcome': {
          myId = m.id;
          ren?.dispose(); ren = null;
          world = new World(m.seed);
          for (let i = 0; i < m.edits.length; i += 2) { const c = world.xyz(m.edits[i]); world.set(c.x, c.y, c.z, m.edits[i + 1]); }
          for (let i = 0; i < m.doors.length; i += 3) applyDoor(m.doors[i], m.doors[i + 1], m.doors[i + 2]);
          chests.clear(); for (const [i, inv] of m.chests) chests.set(i, inv);
          rchests.clear(); for (const [i, n] of m.rchests) rchests.set(i, n);
          ren = new Renderer(canvas, world);
          snaps = new SnapBuffer<Snap>();
          pb = null;
          loadingEl.hidden = true;
          return;
        }
        case 's': snaps.push(m.T, m); ovens = m.o; return;
        case 'b': {
          if (!world) return;
          for (let i = 0; i < m.e.length; i += 2) { const c = world.xyz(m.e[i]); world.set(c.x, c.y, c.z, m.e[i + 1]); }
          for (let i = 0; i < m.d.length; i += 3) applyDoor(m.d[i], m.d[i + 1], m.d[i + 2]);
          return;
        }
        case 'me': {
          const first = !me;
          me = m.me;
          if (first || !pb) spawnBody();
          fillHotbar();
          drawHud(); refreshPanel();
          return;
        }
        case 'board': {
          const was = phase;
          board = m.list; phase = m.phase; goal = m.goal; winner = m.winner; seekers = m.seekers;
          if (was !== phase && phase === 'end') showEnd();
          drawHud(); if (panelKind === 'diploma') refreshPanel();
          return;
        }
        case 'chest': chests.set(m.i, m.inv); if (panelKind === 'chest' && panelArg === m.i) refreshPanel(); return;
        case 'rchest': rchests.set(m.i, m.n); return;
        case 'toast': toast(m.text); if (m.snd) sfx(m.snd); return;
        case 'tp': if (pb) { pb.x = m.x; pb.y = m.y; pb.z = m.z; pb.vx = pb.vy = pb.vz = 0; } tpN = m.n; return;
        case 'stat': recordStat(GAME_ID, m.label, m.n); return;
        case 'full': return;
      }
    }
    function applyDoor(i: number, dir: number, open: number) {
      if (!world) return;
      if (dir < 0) { world.doors.delete(i); world.onDoor?.(i); }
      else world.setDoor(i, dir, !!open);
    }
    function spawnBody() {
      if (!me || !world) return;
      const s = PLOTS[me.plot].spawn;
      pb = makeBody(s.x, 16, s.z);
      yaw = PLOTS[me.plot].face === 1 ? 0 : Math.PI;
      pitch = -0.1;
    }

    // ---------- hosting ----------
    function startHost(name: string, pub: boolean, solo: boolean, kept: Kept | null = null): Promise<void> {
      return (async () => {
        if (!solo) hostLink = await hostRoom();
        const seed = kept?.seed ?? Math.floor(Math.random() * 1e9);
        host = new Host(seed);
        host.botLevel = botLevel;
        const h = host;
        h.out = (id, m, fast) => {
          if (id === myId) onMsg(m);
          else { const key = [...keyToId].find(([, v]) => v === id)?.[0]; if (key !== undefined) sendTo.get(key)?.(m, fast); }
        };
        h.onStat = (id, label, n) => { if (label === 'Games won') partyRoundOver('cook'); if (id === myId) recordStat(GAME_ID, label, n); else h.out(id, { t: 'stat', label, n }); };
        myId = 0;
        code = hostLink?.code ?? '';
        if (code) partyHosted('cook', code);
        enterPlay();
        if (kept) h.restore(kept); else h.addPlayer(0, name, false, 1, getCharacter());
        stopKeep = autoKeep(() => {
          const p = h.players.get(0);
          if (p && h.phase !== 'lobby') keepRun(GAME_ID, `💎 ${p.em} emeralds, ${p.served} sold`, h.keep());
        }, 10);
        if (hostLink) {
          const hl = hostLink;
          let nextId = 1;
          hl.onJoin((key, s) => { sendTo.set(key, s); });
          hl.onLeave((key) => {
            const id = keyToId.get(key);
            keyToId.delete(key); sendTo.delete(key);
            if (id !== undefined && host) { const pl = board.find((b) => b.id === id); host.removePlayer(id); if (pl) toastAllLocal(`${pl.name} left.`); }
          });
          hl.onMessage((key, m) => {
            if (!host) return;
            let id = keyToId.get(key);
            if (m.t === 'hi') {
              if (id !== undefined) return;
              // a friend joining a full town takes a bot's lot
              if (host.freePlot() < 0) { const bot = [...host.players.values()].reverse().find((p) => p.bot); if (bot) host.removePlayer(bot.id); }
              id = nextId++;
              keyToId.set(key, id);
              const p = host.addPlayer(id, String(m.name ?? 'Baker'), false, 1, cleanCharacter(m.look));
              if (!p) { sendTo.get(key)?.({ t: 'full' }); keyToId.delete(key); return; }
              toastAllLocal(`${p.name} joined!`);
              return;
            }
            if (id === undefined) return;
            if (m.t === 'p') host.setPos(id, m);
            else if (m.t === 'a') host.act(id, m.a);
          });
          if (pub) stopListing = listMe(code, `${name}'s town`, () => host?.players.size ?? 1);
        } else if (!kept) {
          // just you: a few computer bakers to race
          h.addBot(botLevel); h.addBot(botLevel); h.addBot(botLevel);
        }
        let last = performance.now();
        hostTimer = window.setInterval(() => {
          const now = performance.now();
          let dt = Math.min(0.5, (now - last) / 1000);
          last = now;
          while (dt > 0.001) { const d = Math.min(STEP, dt); h.step(d); dt -= d; }
        }, STEP * 1000);
      })();
    }
    function toastAllLocal(t: string) { toast(t); }

    // ---------- joining ----------
    async function startFriend(c: string, name: string) {
      const link = await joinGame(c);
      friend = link;
      code = link.code;
      let got = false;
      link.onMessage((m) => {
        if (m.t === 'full') { leave(false); showMenu('That town is full (6 bakers).', true); return; }
        if (m.t === 'welcome') got = true;
        onMsg(m);
      });
      link.onClose(() => {
        if (!playing) return;
        leave(false);
        showMenu(got ? 'The host closed the game.' : 'Could not join that game.', true);
      });
      enterPlay();
      link.send({ t: 'hi', name, look: getCharacter() } satisfies ToHost);
    }

    function enterPlay() {
      playing = true;
      screen.hidden = true;
      playEl.hidden = false;
      loadingEl.hidden = false;
      me = null; board = []; phase = 'lobby'; winner = ''; hotbar.fill(null); sel = 0; tpN = 0;
      drawHud();
    }
    function leave(sayBye: boolean) {
      void sayBye;
      playing = false;
      clearInterval(hostTimer);
      stopKeep?.(); stopKeep = null;
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); sendTo.clear();
      ren?.dispose(); ren = null; world = null; pb = null; me = null;
      closePanel();
      if (document.pointerLockElement) document.exitPointerLock();
      playEl.hidden = true;
    }

    // ---------- menu ----------
    let savedName = (() => { try { return partyName() || localStorage.getItem(NAME_KEY) || playerName() || ''; } catch { return ''; } })();
    const urlCode = new URLSearchParams(location.search).get('cook');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('cook');
      history.replaceState(history.state, '', u.toString());
    }
    let autoJoin = urlCode;

    /** Auto-join runs once, when the game first opens (not on every return to the lobby). */
    let autoTried = false;
    function showMenu(msg = '', bad = false) {
      playing = false;
      playEl.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ck-card ck-menu">
        <button class="ck-back" data-a="exit">← Games</button>
        <h1>🍞 Cook</h1>
        <p class="ck-sub">Build a bakery on your patch of gray wool, bake crops into food and sell it to the villagers for emeralds. Hire workers, and sneak into the rival bakeries to steal their emeralds!</p>
        <label class="ck-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <div class="ck-lvl"><span>Bots:</span>${BOT_LEVELS.map((l, i) => `<button data-lvl="${i}" class="${i === botLevel ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${keptNote(GAME_ID) ? `<button class="ck-go ck-keep" data-a="keep">▶ Back to my bakery<small>${esc(keptNote(GAME_ID))}</small></button>` : ''}
        <div class="ck-row"><button class="ck-go" data-a="host">Host a game<small>Friends join by QR code · up to ${MAX_PLAYERS}</small></button><button class="ck-go" data-a="bots">Play with bots<small>You and 3 computer bakers</small></button></div>
        <label class="ck-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="ck-join"><input class="ck-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="ck-online"><div class="ck-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="ck-online-list">Looking…</div></div>
        <p class="ck-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="ck-how"><summary>How to play</summary>
          <p>Your lot has a <b>9 × 9 patch of gray wool</b>. Build your bakery on it with any blocks, as tall as you like, with a real door. Dig down under it for a storage room.</p>
          <p>Craft (C) an 🔥 oven, a 📋 menu board, a 💰 cash register and 📦 storage chests. Put crops in the oven and in 1 to 3 seconds you get food. Put food in a storage chest, then stand by your register: villagers come in, order, and pay emeralds.</p>
          <p>Villagers with a 📜 have diplomas: talk to them to hire a farmer, chef, cashier or boss (up to 5 per job and 1 boss). Workers really work, and you pay them every 5 minutes.</p>
          <p>The stone, iron, gold, diamond and dragon bakeries keep emeralds in chests down a ladder. Sneak in and grab them, but don’t get caught by their protectors!</p>
          <p>${touch ? 'Drag on the right to look, the stick to walk. ⛏ breaks, ✋ uses or places.' : 'WASD to walk, mouse to look, Space jump, Shift climbs down ladders. Left click breaks, right click (or E) uses or places. 1-9 pick a block, C craft, B shop, J staff, I bag.'}</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.ck-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.ck-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.ck-msg')!;
      const say = (t: string, isBad = false) => { msgEl.hidden = !t; msgEl.textContent = t; msgEl.classList.toggle('bad', isBad); };
      nameIn.addEventListener('input', () => { savedName = nameIn.value.trim(); try { localStorage.setItem(NAME_KEY, savedName); } catch { /* ignore */ } });
      codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
      const name = () => savedName || 'Baker';
      let busy = false;
      const doJoin = async (c: string) => {
        if (busy) return;
        busy = true; say('Joining…');
        try { await startFriend(c, name()); } catch (err) { busy = false; leave(false); showMenu((err as Error).message || 'Couldn’t join.', true); }
      };
      screen.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); void doJoin(codeIn.value); });
      screen.onclick = async (e) => {
        const t = e.target as HTMLElement;
        const lv = t.closest<HTMLElement>('[data-lvl]')?.dataset.lvl;
        if (lv) { botLevel = Number(lv); screen.querySelectorAll('[data-lvl]').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.lvl === lv)); return; }
        const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
        if (a === 'exit') onExit();
        else if (a === 'refresh') void refreshOnline();
        else if (a === 'keep' && !busy) {
          const k = keptRun<Kept>(GAME_ID);
          if (k) { busy = true; await startHost(name(), false, true, k); } else showMenu('That bakery could not be opened. Start a new one!', true);
        } else if (a === 'bots' && !busy) { busy = true; await startHost(name(), false, true); }
        else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub, false); }
          catch (err) { busy = false; leave(false); showMenu(`Couldn’t make a code (${(err as Error).message}). You can still play with bots.`, true); }
        } else if (a === 'online') {
          const c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
          if (c) void doJoin(c);
        }
      };
      void refreshOnline();
      // Party: picked from a Party, host straight away; said Yes to an invite, join straight away
      const ticket = msg ? null : partyTicket('cook');
      if (ticket?.mode === 'join') void doJoin(ticket.code);
      else if (ticket?.mode === 'host') screen.querySelector<HTMLElement>('[data-a="host"]')!.click();
      else if (autoJoin && !msg) { const c = autoJoin; autoJoin = null; void doJoin(c); }
      else if (!msg && !autoTried && autoJoinOn() && !keptNote(GAME_ID)) {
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
      const list = screen.querySelector<HTMLElement>('.ck-online-list');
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

    // ---------- HUD ----------
    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'ck-toast';
      t.textContent = text;
      toastsEl.prepend(t);
      while (toastsEl.children.length > 5) toastsEl.lastElementChild?.remove();
      setTimeout(() => t.classList.add('out'), 3800);
      setTimeout(() => t.remove(), 4400);
    }
    function fillHotbar() {
      if (!me) return;
      for (let i = 0; i < 9; i++) { const id = hotbar[i]; if (id && !(me.inv[id] ?? 0)) hotbar[i] = null; }
      for (const id of Object.keys(me.inv) as ItemId[]) {
        const d = ITEM[id];
        if (!d || (d.kind !== 'block' && d.kind !== 'tool' && d.kind !== 'weapon') || hotbar.includes(id)) continue;
        const i = hotbar.indexOf(null);
        if (i < 0) break;
        hotbar[i] = id;
      }
    }
    const held = (): ItemId | null => hotbar[sel] ?? null;
    let hudKey = '';
    let tipText = '', tipT = 0;
    let sawShop = false;
    function drawHud() {
      if (!playing) return;
      const mine = board.find((b) => b.id === myId);
      const key = JSON.stringify([sawShop, me?.decor, me?.up, me?.em, me?.loot, me?.missing, me?.unreachable, me?.open, me?.sign, me?.flowers, phase, goal, winner, board, hotbar, sel, me?.inv, code, Math.floor((performance.now() - tipT) / 1000) < 12 ? Math.floor((performance.now() - tipT) / 1000) : 99]);
      if (key === hudKey) return;
      hudKey = key;
      const col = mine ? COLORS[mine.color].color : '#fff';
      meEl.innerHTML = me ? `
        <span class="ck-em" style="--c:${col}">💎 <b>${me.em}</b> emeralds${goal ? ` <small>/ ${goal} to win</small>` : ''}</span>
        ${me.loot ? `<span class="ck-loot">🟩 ${me.loot} stolen: get back to your lot!</span>` : ''}
        <span class="ck-sold">🧾 ${me.served} sold · 👥 ${customerBoost(me.flowers, me.sign, me.decor, me.up.sign)}% customers${me.sign && !me.open ? ' · <b>CLOSED</b>' : ''}</span>` : '';
      boardEl.innerHTML = [...board].sort((a, b) => b.em - a.em).map((b) => `<div class="${b.id === myId ? 'me' : ''}" style="--c:${COLORS[b.color].color}">${esc(b.name)}${b.bot ? ' 🤖' : ''}<b>💎${b.em}</b></div>`).join('');
      let tip = '';
      if (me && phase === 'play') {
        if (me.missing.length) tip = `To get customers, put ${me.missing.join(' and ')} on your gray patch. Press <kbd>C</kbd> to craft.`;
        else if (me.unreachable) tip = 'Customers can’t reach your cash register! Make sure there’s a door and a way in.';
        else if (!sawShop && me.served > 0) tip = 'The 🛒 Town Shop in the middle of the street sells furniture, upgrades and weapons. Walk in and talk to the shopkeeper.';
        else if (!board.length || (me.served === 0 && !FOODS.some((f) => (me!.inv[f] ?? 0) > 0) && ![...chests.values()].some((c) => FOODS.some((f) => (c[f] ?? 0) > 0)))) tip = 'Place a 📦 storage chest, then bake food in your 🔥 oven (right click it): it goes straight into the chest. Stand near your 💰 register to sell.';
      }
      // a tip shows for 10 seconds, then fades away (a new tip shows again)
      if (tip !== tipText) { tipText = tip; tipT = performance.now(); tipEl.classList.remove('out'); }
      const old = tip && performance.now() - tipT > 10000;
      if (old) tipEl.classList.add('out');
      tipEl.hidden = !tip || performance.now() - tipT > 11000; if (tipEl.innerHTML !== tip) tipEl.innerHTML = tip;
      hotbarEl.innerHTML = hotbar.map((id, i) => {
        const n = id ? me?.inv[id] ?? 0 : 0;
        const ic = id ? itemIcon(id) : '';
        return `<button class="${i === sel ? 'on' : ''}" data-slot="${i}">${id ? (ic ? `<img src="${ic}" alt="">` : `<span>${ITEM[id].icon}</span>`) : ''}${id && ITEM[id].kind === 'block' ? `<small>${n}</small>` : ''}<i>${i + 1}</i></button>`;
      }).join('') + `<div class="ck-held">${held() ? ITEM[held()!].name : 'Empty hand'}</div>`;
      drawLobby();
    }
    function drawLobby() {
      if (phase === 'lobby') {
        const n = board.length, bots = board.filter((b) => b.bot).length;
        lobbyEl.hidden = false;
        lobbyEl.innerHTML = `<div class="ck-card ck-lobbycard">
          <b>${host ? 'Your town is ready.' : 'Waiting for the host to start…'} Walk around while people join (${n}/${MAX_PLAYERS}).</b>
          ${host ? `<div class="ck-set">
            <div><span>Goal</span><button data-a="goal-">−</button><b>${goal ? `${goal} 💎` : 'No goal'}</b><button data-a="goal+">+</button></div>
            <div><span>Bots</span><button data-a="bot-">−</button><b>${bots}</b><button data-a="bot+">+</button></div>
          </div>
          ${code ? `<p class="ck-small">Friends join with code <b>${code}</b> or the 📱 Invite QR code.</p>` : ''}
          <button class="ck-go" data-a="start">Open the bakeries!</button>` : ''}
        </div>`;
      } else if (phase === 'end') {
        lobbyEl.hidden = false;
        lobbyEl.innerHTML = `<div class="ck-card ck-lobbycard"><b>🏆 ${esc(winner)} wins with ${goal} emeralds!</b>
          ${host ? '<button class="ck-go" data-a="keep">Keep playing (no goal)</button>' : '<p class="ck-small">The host can keep the game going.</p>'}
          <button class="ck-ghost" data-a="leave">Leave</button></div>`;
      } else { lobbyEl.hidden = true; lobbyEl.innerHTML = ''; }
    }
    function showEnd() { sfx('win'); if (document.pointerLockElement) document.exitPointerLock(); }

    // ---------- panels ----------
    type PanelKind = '' | 'craft' | 'shop' | 'chest' | 'rchest' | 'oven' | 'menu' | 'staff' | 'diploma' | 'bag' | 'pause' | 'invite';
    let panelKind: PanelKind = '';
    let shopTab: ShopTab = 'supplies';
    function openShop() { shopTab = pb && atTownShop(pb.x, pb.y, pb.z) ? (shopTab === 'supplies' ? 'furniture' : shopTab) : 'supplies'; openPanel('shop'); }
    let panelArg = -1;
    function openPanel(kind: PanelKind, arg = -1) {
      panelKind = kind; panelArg = arg;
      dim.hidden = false;
      if (document.pointerLockElement) document.exitPointerLock();
      lmb = false; rmb = false; keys.clear();
      refreshPanel();
    }
    function closePanel() { panelKind = ''; dim.hidden = true; panel.innerHTML = ''; }
    const panelOpen = () => panelKind !== '';
    const itemTag = (id: ItemId) => { const ic = itemIcon(id); return ic ? `<img class="ck-ic" src="${ic}" alt="">` : `<span class="ck-ic">${ITEM[id].icon}</span>`; };
    const needList = (need: [ItemId, number][]) => need.map(([it, n]) => `<i class="${me && has(me.inv, it, n) ? 'ok' : ''}">${n} ${ITEM[it].icon} ${ITEM[it].name}</i>`).join(' + ');
    function refreshPanel() {
      if (!panelKind || !me) { if (panelKind === 'invite' || panelKind === 'pause') { /* these don't need me */ } else return; }
      const inv = me?.inv ?? {};
      const close = '<button class="ck-x" data-p="close">✕</button>';
      let html = '';
      switch (panelKind) {
        case 'craft':
          html = `${close}<h2>🛠️ Craft</h2><p class="ck-small">Logs come from trees, cobblestone from digging under your patch. Buy more blocks in the 🛒 shop (B).</p>
            <div class="ck-list">${CRAFTS.map((c) => { const ok = c.need.every(([it, n]) => has(inv, it, n)); return `<div class="ck-li">${itemTag(c.out)}<div><b>${c.n > 1 ? `${c.n} × ` : ''}${ITEM[c.out].name}</b><small>${needList(c.need)}</small></div><button data-p="craft" data-id="${c.id}" ${ok ? '' : 'disabled'}>Craft</button></div>`; }).join('')}</div>`;
          break;
        case 'shop': {
          const here = !!pb && atTownShop(pb.x, pb.y, pb.z);
          if (here) sawShop = true;
          const tabs: [ShopTab, string][] = [['supplies', '📦 Supplies'], ['furniture', '🪑 Furniture'], ['upgrades', '⭐ Upgrades'], ['weapons', '🥖 Weapons']];
          const where = shopTab === 'supplies' ? 'Delivered to you anywhere in town.'
            : here ? 'Welcome to the Town Shop!' : '<b>Walk to the 🛒 Town Shop in the middle of the street to buy these.</b>';
          let list = '';
          if (shopTab === 'upgrades') {
            list = UPGRADES.map((u) => {
              const lvl = me!.up[u.id], cost = u.cost[lvl];
              return `<div class="ck-li"><span class="ck-ic">${u.icon}</span><div><b>${u.name}</b> <em>${'●'.repeat(lvl)}${'○'.repeat(3 - lvl)}</em><small>${u.what}</small></div>${lvl >= 3 ? '<button disabled>Max</button>' : `<button data-p="upgrade" data-id="${u.id}" ${here && me!.em >= cost ? '' : 'disabled'}>💎 ${cost}</button>`}</div>`;
            }).join('');
          } else {
            list = SHOP.filter((s) => (s.tab ?? 'supplies') === shopTab).map((s) => {
              const owned = s.max && (inv[s.out] ?? 0) >= s.max;
              const ok = me!.em >= s.cost && (!s.tab || here) && !owned;
              return `<div class="ck-li">${itemTag(s.out)}<div><b>${s.n > 1 ? `${s.n} × ` : ''}${ITEM[s.out].name}</b><small>${s.note}</small></div><button data-p="buy" data-id="${s.id}" ${ok ? '' : 'disabled'}>${owned ? 'Got it' : `💎 ${s.cost}`}</button></div>`;
            }).join('');
          }
          html = `${close}<h2>🛒 ${here ? 'Town Shop' : 'Shop'}</h2>
            <div class="ck-tabs">${tabs.map(([t, l]) => `<button data-p="tab" data-id="${t}" class="${t === shopTab ? 'on' : ''}">${l}</button>`).join('')}</div>
            <p class="ck-small">You have <b>💎 ${me!.em}</b> emeralds. ${where}</p>
            <div class="ck-list">${list}</div>`;
          break;
        }
        case 'bag': {
          const ids = (Object.keys(inv) as ItemId[]).filter((k) => (inv[k] ?? 0) > 0);
          html = `${close}<h2>🎒 Bag</h2><p class="ck-small">Tap a block or tool to put it in hotbar slot ${sel + 1}.</p>
            <div class="ck-grid">${ids.map((id) => `<button data-p="pin" data-id="${id}" ${ITEM[id].kind === 'block' || ITEM[id].kind === 'tool' || ITEM[id].kind === 'weapon' ? '' : 'class="nopin"'}>${itemTag(id)}<b>${inv[id]}</b><small>${ITEM[id].name}</small></button>`).join('') || '<i>Empty</i>'}</div>`;
          break;
        }
        case 'chest': {
          const c = chests.get(panelArg) ?? {};
          const mineIds = [...CROPS, ...FOODS].filter((k) => (inv[k] ?? 0) > 0);
          const inIds = (Object.keys(c) as ItemId[]).filter((k) => (c[k] ?? 0) > 0);
          html = `${close}<h2>📦 Storage chest</h2><p class="ck-small">Customers buy food from your storage chests. Chefs take their ingredients from here.</p>
            <button class="ck-go" data-p="putAll" ${mineIds.length ? '' : 'disabled'}>Put in all my crops and food</button>
            <div class="ck-two"><div><h3>In the chest</h3>${inIds.map((id) => `<div class="ck-li">${itemTag(id)}<div><b>${c[id]} ${ITEM[id].name}</b></div><button data-p="take" data-id="${id}" data-n="1">Take 1</button><button data-p="take" data-id="${id}" data-n="999">All</button></div>`).join('') || '<i>Empty</i>'}</div>
            <div><h3>In your bag</h3>${mineIds.map((id) => `<div class="ck-li">${itemTag(id)}<div><b>${inv[id]} ${ITEM[id].name}</b></div><button data-p="put" data-id="${id}" data-n="1">Put 1</button><button data-p="put" data-id="${id}" data-n="999">All</button></div>`).join('') || '<i>No crops or food</i>'}</div></div>`;
          break;
        }
        case 'oven': {
          const busy = ovens.find((o) => o[0] === panelArg);
          html = `${close}<h2>🔥 Oven</h2>${busy ? `<p class="ck-big">Cooking ${ITEM[RECIPES[busy[1]].id].icon} … ${Math.round(busy[2] * 100)}%</p>` : '<p class="ck-small">Pick something to bake. It takes 1 to 3 seconds and goes straight into your storage chest (or your bag if you have no chest).</p>'}
            <div class="ck-list">${RECIPES.map((r) => { const ok = r.need.every(([it, n]) => has(inv, it, n)) && !busy; return `<div class="ck-li">${itemTag(r.id)}<div><b>${ITEM[r.id].name}</b> <em>sells for 💎 ${r.price}</em><small>${needList(r.need)} · ${r.secs}s</small></div><button data-p="cook" data-id="${r.id}" ${ok ? '' : 'disabled'}>Bake</button></div>`; }).join('')}</div>`;
          break;
        }
        case 'menu':
          html = `${close}<h2>📋 Menu board</h2><p class="ck-small">Customers order what’s on your menu. Tick what you sell.</p>
            <div class="ck-list">${FOODS.map((f) => `<label class="ck-li">${itemTag(f)}<div><b>${ITEM[f].name}</b> <em>💎 ${RECIPE.get(f)!.price}</em></div><input type="checkbox" data-p="menu" data-id="${f}" ${me!.menu.includes(f) ? 'checked' : ''}></label>`).join('')}</div>`;
          break;
        case 'staff': {
          const ws = me!.workers;
          html = `${close}<h2>👷 Your staff</h2><p class="ck-small">Villagers with a 📜 near the plaza have diplomas. Walk up and press <kbd>E</kbd> (or tap ✋) to hire them. Up to 5 per job and 1 boss. Wages are paid every 5 minutes.</p>
            <div class="ck-list">${ws.map((w) => `<div class="ck-dip small">
              <div class="ck-dip-head">${JOBS[w.job].icon} <b>${esc(w.name)}</b> · ${JOBS[w.job].name} <span class="ck-stars">${stars(w.stars)}</span></div>
              <small>Used to be ${esc(w.past)} · 💎 ${w.wage} per 5 min (next in ${Math.floor(w.payIn / 60)}:${String(w.payIn % 60).padStart(2, '0')})</small>
              <div class="ck-status">${esc(w.status)}</div>
              <div class="ck-row2">
                ${w.job === 'farmer' ? `<span>Crops go to:</span><button data-p="mode" data-w="${w.id}" data-m="me" class="${w.mode === 'me' ? 'on' : ''}">Me</button><button data-p="mode" data-w="${w.id}" data-m="chest" class="${w.mode === 'chest' ? 'on' : ''}">Storage chest</button>` : ''}
                ${w.job === 'chef' ? `<span>Recipe:</span><select data-p="recipe" data-w="${w.id}"><option value="auto" ${w.recipe === 'auto' ? 'selected' : ''}>Whatever we need</option>${RECIPES.map((r) => `<option value="${r.id}" ${w.recipe === r.id ? 'selected' : ''}>${ITEM[r.id].icon} ${ITEM[r.id].name}</option>`).join('')}</select>` : ''}
                <button class="ck-fire" data-p="fire" data-w="${w.id}">Let go</button>
              </div></div>`).join('') || '<i>No workers yet.</i>'}</div>`;
          break;
        }
        case 'diploma': {
          const s = seekers.find((q) => q.id === panelArg);
          if (!s) { html = `${close}<h2>📜</h2><p>Someone else hired them first!</p>`; break; }
          const count = (j: Job) => me!.workers.filter((w) => w.job === j).length;
          html = `${close}<div class="ck-dip">
            <div class="ck-dip-title">🎓 DIPLOMA</div>
            <div class="ck-dip-name">${esc(s.name)}</div>
            <div class="ck-dip-row"><span>How good</span><b class="ck-stars">${stars(s.stars)}</b></div>
            <div class="ck-dip-row"><span>Costs</span><b>💎 ${s.wage} every 5 minutes</b></div>
            <div class="ck-dip-row"><span>Used to be</span><b>${esc(s.past)}</b></div>
            ${s.stars >= 1 ? `<div class="ck-dip-row"><span>As a farmer</span><b>a crop every ${Math.round(farmEvery(s.stars))}s</b></div>` : ''}
          </div><h3>Pick their job</h3>
          <div class="ck-list">${JOB_IDS.map((j) => `<div class="ck-li"><span class="ck-ic">${JOBS[j].icon}</span><div><b>${JOBS[j].name}</b> <em>${count(j)}/${JOBS[j].max}</em><small>${JOBS[j].what}</small></div><button data-p="hire" data-job="${j}" ${count(j) >= JOBS[j].max || phase !== 'play' ? 'disabled' : ''}>Hire</button></div>`).join('')}</div>`;
          break;
        }
        case 'pause':
          html = `<h2>☰ Paused</h2><p class="ck-small">The town keeps going for everyone else.</p>
            <button class="ck-go" data-p="close">Keep playing</button>
            <button class="ck-ghost" data-p="staff">👷 Staff</button>
            <button class="ck-ghost" data-p="leave">Leave game</button>`;
          break;
        case 'invite':
          return; // drawn by showInvite
      }
      panel.innerHTML = html;
    }
    panel.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-p]');
      if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
      const p = b.dataset.p!, id = b.dataset.id as ItemId;
      sfx('click');
      if (p === 'close') closePanel();
      else if (p === 'leave') { leave(true); showMenu(); }
      else if (p === 'staff') openPanel('staff');
      else if (p === 'craft') act({ k: 'craft', id: b.dataset.id! });
      else if (p === 'buy') act({ k: 'buy', id: b.dataset.id! });
      else if (p === 'upgrade') act({ k: 'upgrade', id: b.dataset.id as typeof UPGRADES[number]['id'] });
      else if (p === 'tab') { shopTab = b.dataset.id as ShopTab; refreshPanel(); }
      else if (p === 'cook') { act({ k: 'cook', i: panelArg, r: id }); closePanel(); }
      else if (p === 'putAll') act({ k: 'putAll', i: panelArg });
      else if (p === 'put') act({ k: 'put', i: panelArg, item: id, n: Number(b.dataset.n) });
      else if (p === 'take') act({ k: 'take', i: panelArg, item: id, n: Number(b.dataset.n) });
      else if (p === 'pin') { if (ITEM[id].kind === 'block' || ITEM[id].kind === 'tool' || ITEM[id].kind === 'weapon') { const was = hotbar.indexOf(id); if (was >= 0) hotbar[was] = null; hotbar[sel] = id; drawHud(); closePanel(); } }
      else if (p === 'mode') act({ k: 'mode', w: Number(b.dataset.w), mode: b.dataset.m as 'me' | 'chest' });
      else if (p === 'fire') act({ k: 'fire', w: Number(b.dataset.w) });
      else if (p === 'hire') { act({ k: 'hire', npc: panelArg, job: b.dataset.job as Job }); closePanel(); }
    });
    panel.addEventListener('change', (e) => {
      const t = e.target as HTMLInputElement | HTMLSelectElement;
      if (t.dataset.p === 'menu') act({ k: 'menu', food: t.dataset.id as ItemId, on: (t as HTMLInputElement).checked });
      if (t.dataset.p === 'recipe') act({ k: 'recipe', w: Number(t.dataset.w), r: t.value as ItemId | 'auto' });
    });
    dim.addEventListener('click', (e) => { if (e.target === dim) closePanel(); });

    async function showInvite() {
      if (!code) { toast('This game is just you and bots, so there is no code. Host a game to invite friends.'); return; }
      const url = `${location.origin}${location.pathname}?cook=${code}#${GAME_ID}`;
      openPanel('invite');
      panel.innerHTML = `<button class="ck-x" data-p="close">✕</button><h2>Come bake with me!</h2>
        <p>Scan this with a phone camera:</p><img class="ck-qr" alt="QR code to join">
        <p>Or open Cook and type the code:</p><div class="ck-bigcode">${code}</div>
        <p class="ck-small">${esc(url)}</p>`;
      try { panel.querySelector<HTMLImageElement>('.ck-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { panel.querySelector('.ck-qr')?.remove(); }
    }

    playEl.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      const slot = (e.target as HTMLElement).closest<HTMLElement>('[data-slot]')?.dataset.slot;
      if (slot !== undefined) { sel = Number(slot); drawHud(); return; }
      if (!a) return;
      if (a === 'invite') void showInvite();
      else if (a === 'mute') muteBtn.textContent = toggleMute() ? '🔇' : '🔊';
      else if (a === 'menu') openPanel('pause');
      else if (a === 'leave') { leave(true); showMenu(); }
      else if (a === 'start') act({ k: 'start' });
      else if (a === 'keep') act({ k: 'keep' });
      else if (a === 'goal+' || a === 'goal-') { const i = GOALS.indexOf(goal); act({ k: 'goal', g: Math.max(0, Math.min(GOALS.length - 1, (i < 0 ? 1 : i) + (a === 'goal+' ? 1 : -1))) }); }
      else if (a === 'bot+') act({ k: 'bot', add: true });
      else if (a === 'bot-') act({ k: 'bot', add: false });
    });

    // ---------- input ----------
    const keys = new Set<string>();
    let lmb = false, rmb = false, rmbT = 0;
    let breakT = 0, breakCell = '';
    let locked = false;
    const stick = { x: 0, y: 0 };
    let touchJump = false, touchDown = false;
    const lock = () => { if (!touch && !locked && !panelOpen() && playing) canvas.requestPointerLock?.(); };
    const onLock = () => { locked = document.pointerLockElement === canvas; if (!locked) { lmb = false; rmb = false; } };
    document.addEventListener('pointerlockchange', onLock);
    canvas.addEventListener('mousedown', (e) => {
      if (!locked) { lock(); return; }
      if (e.button === 0) { lmb = true; }
      if (e.button === 2) { rmb = true; rmbT = 0; use(); }
    });
    const onMouseUp = (e: MouseEvent) => { if (e.button === 0) { lmb = false; breakT = 0; } if (e.button === 2) rmb = false; };
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousemove', (e) => {
      if (!locked) return;
      yaw -= e.movementX * 0.0025; pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * 0.0025));
    });
    canvas.addEventListener('wheel', (e) => { if (locked) { sel = (sel + (e.deltaY > 0 ? 1 : 8)) % 9; drawHud(); } }, { passive: true });
    clickEl.addEventListener('click', () => lock());
    const onKey = (e: KeyboardEvent) => {
      if (!playing) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();
      const down = e.type === 'keydown';
      if (down && k === 'escape') { if (panelOpen()) { closePanel(); e.preventDefault(); } return; }
      if (down && !e.repeat) {
        if (k === 'c') { panelKind === 'craft' ? closePanel() : openPanel('craft'); return; }
        if (k === 'b') { panelKind === 'shop' ? closePanel() : openShop(); return; }
        if (k === 'j') { panelKind === 'staff' ? closePanel() : openPanel('staff'); return; }
        if (k === 'i') { panelKind === 'bag' ? closePanel() : openPanel('bag'); return; }
        if (panelOpen()) return;
        if (k === 'e') { use(); return; }
        if (/^[1-9]$/.test(k)) { sel = Number(k) - 1; drawHud(); return; }
      }
      if (panelOpen()) return;
      const map: Record<string, string> = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r', ' ': 'jump', shift: 'down' };
      const m = map[k];
      if (m) { if (down) keys.add(m); else keys.delete(m); if (k === ' ') e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);

    const cleanups: (() => void)[] = [];
    if (touch) {
      const stickEl = $('.ck-stick'), knob = stickEl.querySelector('i')!;
      let sid = -1, lookId = -1, lx = 0, ly = 0;
      const moveStick = (t: Touch) => {
        const r = stickEl.getBoundingClientRect();
        let x = (t.clientX - r.left - r.width / 2) / (r.width / 2), y = (t.clientY - r.top - r.height / 2) / (r.height / 2);
        const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
        stick.x = x; stick.y = y;
        knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
      };
      stickEl.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sid = t.identifier; e.preventDefault(); moveStick(t); }, { passive: false });
      // the HUD layer sits on top of the canvas, so drags anywhere that isn't a button turn the camera
      playEl.addEventListener('touchstart', (e) => {
        if (panelOpen()) return;
        const tg = e.target as HTMLElement;
        if (tg.closest('button, .ck-stick, .ck-card, input, select')) return;
        for (const t of Array.from(e.changedTouches)) if (lookId < 0) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
        e.preventDefault();
      }, { passive: false });
      const onMove = (e: TouchEvent) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === sid) moveStick(t);
          if (t.identifier === lookId) { yaw -= (t.clientX - lx) * 0.006; pitch = Math.max(-1.55, Math.min(1.55, pitch - (t.clientY - ly) * 0.006)); lx = t.clientX; ly = t.clientY; }
        }
      };
      const onEnd = (e: TouchEvent) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === sid) { sid = -1; stick.x = stick.y = 0; knob.style.transform = ''; }
          if (t.identifier === lookId) lookId = -1;
        }
      };
      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onEnd);
      window.addEventListener('touchcancel', onEnd);
      cleanups.push(() => { window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onEnd); window.removeEventListener('touchcancel', onEnd); });
      root.querySelectorAll<HTMLElement>('[data-t]').forEach((b) => {
        const k = b.dataset.t!;
        b.addEventListener('touchstart', (e) => {
          e.preventDefault(); e.stopPropagation();
          if (k === 'jump') touchJump = true;
          if (k === 'down') touchDown = true;
          if (k === 'brk') lmb = true;
          if (k === 'use') { rmb = true; rmbT = 0; use(); }
          if (k === 'craft') openPanel('craft');
          if (k === 'shop') openShop();
          if (k === 'staff') openPanel('staff');
          if (k === 'bag') openPanel('bag');
        }, { passive: false });
        b.addEventListener('touchend', (e) => {
          e.preventDefault();
          if (k === 'jump') touchJump = false;
          if (k === 'down') touchDown = false;
          if (k === 'brk') { lmb = false; breakT = 0; }
          if (k === 'use') rmb = false;
        });
      });
    }

    // ---------- looking at things ----------
    function eye() { return { x: pb!.x, y: pb!.y + 1.6, z: pb!.z }; }
    function aim() {
      if (!pb || !world || !ren) return null;
      const e = eye(), d = dirOf(yaw, pitch);
      const hit = raycast(world, e.x, e.y, e.z, d.x, d.y, d.z, REACH);
      const npc = ren.pickNpc(e.x, e.y, e.z, d.x, d.y, d.z, hit ? hit.t : REACH);
      return { hit, npc };
    }
    const myPlot = () => (me ? PLOTS[me.plot] : null);
    const inMyLot = (x: number, z: number) => { const p = myPlot(); return !!p && x >= p.lot.x0 && x <= p.lot.x1 && z >= p.lot.z0 && z <= p.lot.z1; };
    const isRivalChest = (x: number, y: number, z: number) => !!world && rchests.has(world.idx(x, y, z));

    /** Right click / E / ✋: talk, open, bake, harvest, hoe, or place the held block. */
    function use() {
      if (!pb || !world || panelOpen()) return;
      const a = aim();
      if (!a) return;
      ren!.swing = 1;
      if (a.npc >= 0) {
        if (seekers.some((s) => s.id === a.npc)) { openPanel('diploma', a.npc); return; }
        const n = latestNpcs.find((q) => q[0] === a.npc);
        if (n && n[1] === NPC_KIND.keeper) { openShop(); return; }
        if (n && n[8]) toast(n[8]);
        return;
      }
      const h = a.hit;
      if (!h) return;
      const { x, y, z, b } = h;
      const id = held();
      if (isDoor(b)) { act({ k: 'use', x, y, z, item: id }); return; }
      if (inTownShop(x, z) && y >= 16) { openShop(); return; }
      if (b === B.CHEST) {
        if (isRivalChest(x, y, z)) { act({ k: 'use', x, y, z, item: id }); return; }
        if (inMyLot(x, z)) { openPanel('chest', world.idx(x, y, z)); return; }
        toast('That’s not your chest.'); return;
      }
      if (b === B.OVEN && inMyLot(x, z)) { openPanel('oven', world.idx(x, y, z)); return; }
      if (b === B.MENU && inMyLot(x, z)) { openPanel('menu'); return; }
      if (b === B.OPEN_SIGN && inMyLot(x, z)) { act({ k: 'use', x, y, z, item: id }); return; }
      if (b === B.REGISTER && inMyLot(x, z)) { toast('Stand near your register to check customers out, or hire a cashier.'); return; }
      if (isCrop(b) && inMyLot(x, z)) { act({ k: 'use', x, y, z, item: id }); return; }
      if (id === 'hoe') {
        if ((b === B.GRASS || b === B.DIRT) && y === 15) { act({ k: 'use', x, y, z, item: id }); if (inMyLot(x, z)) world.set(x, y, z, B.FARMLAND); }
        return;
      }
      if (!id || ITEM[id].kind !== 'block' || !(me?.inv[id] ?? 0)) return;
      // place on the face we're looking at
      const px = x + h.nx, py = y + h.ny, pz = z + h.nz;
      const blk = ITEM[id].block!;
      if (blk !== B.FLOWERS && blk !== B.LADDER && overlaps(px, py, pz, pb.x, pb.y, pb.z)) return;
      const dir = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
      act({ k: 'place', x: px, y: py, z: pz, item: id, dir });
      // show it right away (the host puts it right if it says no)
      if (blk !== B.DOOR && world.get(px, py, pz) === B.AIR) world.set(px, py, pz, blk);
      sfx('place');
    }

    // ---------- the frame loop ----------
    let raf = 0, lastT = performance.now(), sendT = 0, hudT = 0, swingT = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (!playing || !world || !ren || !pb) { clickEl.hidden = true; return; }
      // walk
      const busy = panelOpen();
      let fwd = 0, side = 0;
      if (!busy) {
        fwd = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - stick.y;
        side = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + stick.x;
      }
      step(world, pb, dt, fwd, side, yaw, !busy && (keys.has('jump') || touchJump), !busy && (keys.has('down') || touchDown), 1 + 0.15 * (me?.up.shoes ?? 0));
      if (!sawShop && atTownShop(pb.x, pb.y, pb.z)) sawShop = true;
      if (pb.y < 0) { spawnBody(); }
      ren.setCamera(pb.x, pb.y, pb.z, yaw, pitch);
      ren.viewHeld = held();
      // tell the host where we are
      sendT -= dt;
      if (sendT <= 0) {
        sendT = 0.05;
        const hid = held(); const hi = hid ? HELD_IDS.indexOf(hid) : -1;
        const msg = { t: 'p' as const, x: pb.x, y: pb.y, z: pb.z, yaw, pitch, held: hi, n: tpN };
        if (host) host.setPos(myId, msg); else friend?.sendFast(msg);
      }
      // everyone else, a moment in the past
      const smp = snaps.sample();
      if (smp) {
        const { a, b, f, latest } = smp;
        const pa = new Map(a.p.map((p) => [p[0], p]));
        const names = new Map(board.map((r) => [r.id, r]));
        const ps: PlayerView[] = b.p.map((p) => {
          const o = pa.get(p[0]) ?? p;
          const r = names.get(p[0]);
          let dyaw = p[4] - o[4]; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
          return { id: p[0], x: lerp(o[1], p[1], f), y: lerp(o[2], p[2], f), z: lerp(o[3], p[3], f), yaw: o[4] + dyaw * f, pitch: lerp(o[5], p[5], f), held: p[6], loot: p[7], name: r?.name ?? '…', look: r?.look, color: r?.color ?? 0 };
        });
        ren.syncPlayers(ps, myId);
        const na = new Map(a.n.map((n) => [n[0], n]));
        latestNpcs = latest.n;
        ren.syncNpcs(b.n.map((n) => {
          const o = na.get(n[0]);
          if (!o) return n;
          let dyaw = n[5] - o[5]; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
          return [n[0], n[1], lerp(o[2], n[2], f), lerp(o[3], n[3], f), lerp(o[4], n[4], f), o[5] + dyaw * f, n[6], n[7], n[8]] as NSnap;
        }));
        ren.setOvens(latest.o);
      }
      // what we're looking at
      const a = busy ? null : aim();
      let hint = '';
      if (a?.npc !== undefined && a.npc >= 0) {
        const s = seekers.find((q) => q.id === a.npc);
        if (s) hint = `📜 ${esc(s.name)} ${stars(s.stars)}: ${touch ? 'tap ✋' : 'press <kbd>E</kbd>'} to see their diploma`;
        else if (latestNpcs.find((q) => q[0] === a.npc)?.[1] === NPC_KIND.keeper) hint = `🛒 Town Shop: ${touch ? 'tap ✋' : 'press <kbd>E</kbd>'} to buy furniture, upgrades and weapons`;
        else if (held() && WEAPONS[held()!]) hint = `${touch ? 'Tap ⛏' : 'Click'} to bonk with your ${ITEM[held()!].name}`;
      } else if (a?.hit) {
        const { x, y, z, b } = a.hit;
        if (inTownShop(x, z) && y >= 16 && !isDoor(b)) hint = `🛒 ${touch ? 'Tap ✋' : 'Press <kbd>E</kbd>'} to shop: furniture, upgrades and weapons`;
        else if (b === B.CHEST && isRivalChest(x, y, z)) hint = `💎 ${rchests.get(world.idx(x, y, z)) ?? 0} emeralds inside: ${touch ? 'tap ✋' : 'press <kbd>E</kbd>'} to grab them!`;
        else if (b === B.CHEST && inMyLot(x, z)) hint = `${touch ? 'Tap ✋' : '<kbd>E</kbd> or right click'} to open your storage chest`;
        else if (b === B.OVEN && inMyLot(x, z)) hint = `${touch ? 'Tap ✋' : '<kbd>E</kbd> or right click'} to bake`;
        else if (b === B.MENU && inMyLot(x, z)) hint = `${touch ? 'Tap ✋' : '<kbd>E</kbd>'} to choose what’s on the menu`;
        else if (isDoor(b)) hint = `${touch ? 'Tap ✋' : '<kbd>E</kbd> or right click'} to open or close the door`;
        else if (isCrop(b) && inMyLot(x, z)) hint = `${touch ? 'Tap ✋' : '<kbd>E</kbd>'} to pick it`;
        else if (b === B.LADDER) hint = 'Walk into a ladder to climb. Hold Shift (⬇) to climb down.';
        else if (held() === 'hoe' && (b === B.GRASS || b === B.DIRT) && inMyLot(x, z)) hint = `${touch ? 'Tap ✋' : 'Right click'} to make farmland`;
      }
      if (hintEl.innerHTML !== hint) { hintEl.innerHTML = hint; hintEl.hidden = !hint; }
      // swinging a weapon (no breaking blocks with it)
      const wpn = held() ? WEAPONS[held()!] : undefined;
      swingT -= dt;
      if (wpn && lmb && !busy) {
        ren.setTarget(null, 0);
        if (swingT <= 0) {
          swingT = wpn.cool;
          ren.swing = 1;
          sfx(wpn.thrown ? 'pie' : 'swing');
          act({ k: 'hit', item: held()!, yaw, pitch });
        }
      } else if (lmb && a?.hit) {
        const { x, y, z, b } = a.hit;
        const cell = `${x},${y},${z}`;
        if (cell !== breakCell) { breakCell = cell; breakT = 0; }
        breakT += dt;
        ren.swing = Math.max(ren.swing, 0.6);
        const need = breakTime(b);
        ren.setTarget(a.hit, Math.min(1, breakT / need));
        if (breakT >= need) {
          breakT = 0; breakCell = '';
          act({ k: 'break', x, y, z });
          // show it right away for your own blocks
          const tree = (b === B.LOG || b === B.LEAVES) && !PLOTS.some((p) => x >= p.lot.x0 && x <= p.lot.x1 && z >= p.lot.z0 && z <= p.lot.z1) && !RIVAL_SPOTS.some((r) => x >= r.box.x0 && x <= r.box.x1 && z >= r.box.z0 && z <= r.box.z1);
          if ((inMyLot(x, z) || tree || rivalAt(x, y, z) >= 0) && !isDoor(b) && b !== B.CHEST && b !== B.BEDROCK) { world.set(x, y, z, B.AIR); if (isCrop(world.get(x, y + 1, z))) world.set(x, y + 1, z, B.AIR); }
          sfx('break');
        }
      } else { ren.setTarget(a?.hit ?? null, 0); if (!lmb) breakT = 0; }
      // holding right click keeps placing
      if (rmb && !busy) { rmbT += dt; if (rmbT > 0.3) { rmbT = 0.1; const id = held(); if (id && ITEM[id].kind === 'block') use(); } }
      clickEl.hidden = touch || locked || busy || !playing || phase === 'end';
      hudT -= dt;
      if (hudT <= 0) { hudT = 0.25; drawHud(); if (panelKind === 'oven' || panelKind === 'staff') refreshPanel(); }
      ren.render(dt);
    }
    raf = requestAnimationFrame(frame);
    const onResize = () => ren?.resize();
    window.addEventListener('resize', onResize);

    showMenu();
    return () => {
      leave(true);
      cancelAnimationFrame(raf);
      document.removeEventListener('pointerlockchange', onLock);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('resize', onResize);
      for (const c of cleanups) c();
      root.innerHTML = '';
    };
  },
};
export default game;

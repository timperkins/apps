// Tanks 2 Never-Ending Destruction, from Tim's page: Tanks, but with a cooler map and fewer walls, an epic-looking tank,
// sprint boosts (Turbo or Dash, picked in Settings), Body damage, Grinder, way more super upgrades that each bring
// upgrades with weird effects, Multi-shot giving 2 bullets at a time, and in Normal mode picking a super upgrade again
// powers it up (you choose how). The shop shows a slowly turning gray picture of your tank with each super upgrade.
// Up to 10 players join by QR code, code or the online list; bots fill in. Space bar shoots, Shift sprints.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { aimAt } from '../../hub/mods/aim';
import { onMods } from '../../hub/mods/state';
import { onBoost } from '../../hub/boosts';
import { partyHosted, partyName, partyTicket } from '../../party/link';
import {
  BASE_STATS, DASH_DIST, DASH_TIME, DEFAULT_BOTS, FFA, FREE_SUPERS, LOBBY, MAX_BOTS, MAX_PLAYERS, MODES, PERM_MAX, SHAPES, SHOP, SPRINTS, STATS, SUPERS, SUPER_EVERY, SUPER_MAX_AGAIN,
  TANK_R, TEAMS, TEAM_COLORS, TEAM_NAMES, TURBO_MUL, TURBO_TIME, boostChoices, permCost, statsFor, superIndex, superOf,
  type BoostKey, type Mode, type PerkKey, type SprintMode, type StatKey, type SuperKey, type Zone,
} from './data';
import { SHAKY, extraAt, layerAt, layerName } from './layers';
import { crumble, type Crumble } from './crumble';
import { LOBBY_SPAWN, TEAMROOM_SPAWN, isArena, makeLobby, makeMap, move, type GameMap } from './map';
import { F_DEAD, Host, type Fx, type MeInfo, type ToFriend, type ToHost } from './sim';
import { draw, minimap, previewTank, scaleFor, tank as drawTank, type Beam, type Particle, type RBullet, type RTank } from './render';
import { HATS, PAINTS, PATTERNS, TREADS, loadLook, packLook, randomLook, saveLook, unpackLook, type Look } from './look';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';

const GAME_ID = 'tanks2';
const NAME_KEY = 'tanks2-name';
const SAVE_KEY = 'tanks2-v1';
/** The ?tanks2=CODE part of an invite link. */
const URL_KEY = 'tanks2';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const angTo = (a: number, b: number) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

interface Save {
  diamonds: number; owned: PerkKey[]; off: PerkKey[];
  /** Permanent upgrades bought in the shop (Tim's page), and super upgrades bought there. */
  perm: Partial<Record<StatKey, number>>; sup: SuperKey[];
  /** What the host picked last time. */
  mode: Mode; bots: number;
  /** Tim's page: sprint is Turbo (5× speed for half a second) or Dash, "you can choose on settings". */
  sprint: SprintMode;
}
function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>;
    return {
      diamonds: Math.max(0, Number(s.diamonds) || 0), owned: Array.isArray(s.owned) ? s.owned : [], off: Array.isArray(s.off) ? s.off : [],
      perm: s.perm && typeof s.perm === 'object' ? s.perm : {}, sup: Array.isArray(s.sup) ? s.sup : [],
      mode: s.mode === 'messed' ? 'messed' : 'good', bots: Number.isFinite(s.bots) ? Math.max(0, Math.min(MAX_BOTS, Number(s.bots))) : DEFAULT_BOTS,
      sprint: s.sprint === 'dash' ? 'dash' : 'turbo',
    };
  } catch { return { diamonds: 0, owned: [], off: [], perm: {}, sup: [], mode: 'good', bots: DEFAULT_BOTS, sprint: 'turbo' }; }
}
/** The normal upgrades you can buy for keeps: every one but the last (Bullet range). */
const PERM_STATS = BASE_STATS.slice(0, -1);

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Tanks 2 Never-Ending Destruction';
    root.innerHTML = `<div class="t2">
      <canvas class="t2-canvas"></canvas>
      <div class="t2-screen"></div>
      <div class="t2-play" hidden>
        <div class="t2-top"><div class="t2-info"></div><div class="t2-btns"><span class="t2-dia"></span><button data-a="invite">📱 Invite</button><button data-a="menu">☰</button></div></div>
        <div class="t2-board"></div>
        <div class="t2-toasts"></div>
        <div class="t2-banner" hidden></div>
        <div class="t2-supers" hidden></div>
        <div class="t2-ups"></div>
        <div class="t2-xp" hidden><div class="t2-xpbar"><i></i></div><span></span></div>
        <div class="t2-stick" hidden><i></i></div>
        <div class="t2-stick aim" hidden><i></i></div>
        <button class="t2-sprint" data-a="sprint" hidden><span></span><small></small></button>
        <div class="t2-dead" hidden></div>
        <div class="t2-pop t2-shop" hidden></div>
        <div class="t2-pop t2-invite" hidden></div>
        <div class="t2-pop t2-pause" hidden></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.t2')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.t2-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.t2-screen'), play = $('.t2-play');
    const infoEl = $('.t2-info'), diaEl = $('.t2-dia'), boardEl = $('.t2-board'), toastsEl = $('.t2-toasts'), bannerEl = $('.t2-banner');
    const supersEl = $('.t2-supers'), upsEl = $('.t2-ups'), xpEl = $('.t2-xp'), deadEl = $('.t2-dead');
    const shopEl = $('.t2-shop'), inviteEl = $('.t2-invite'), pauseEl = $('.t2-pause');
    const moveStick = el.querySelector<HTMLDivElement>('.t2-stick:not(.aim)')!, aimStick = $('.t2-stick.aim');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    let save = loadSave();
    const writeSave = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    const activePerks = () => save.owned.filter((k) => !save.off.includes(k));
    let look = loadLook();
    const loadout = () => ({ look: packLook(look), perks: activePerks(), perm: save.perm, sup: save.sup });

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    const keyToId = new Map<number, number>();
    const sendTo = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '', myId = -1, playing = false;

    // ---------- what this screen knows ----------
    const names = new Map<number, string>();
    const looks = new Map<number, number>();
    let zone: Zone = LOBBY, seed = 1, depth = 0, crack = 0;
    /** The old map breaking into pieces over the new one. */
    let falling: Crumble | null = null, rumbleAt = 0, snapTime = 0;
    let tanks: RTank[] = [];
    let bullets: RBullet[] = [];
    let bulletsAt = 0;
    const beams: Beam[] = [];
    let meInfo: MeInfo | null = null;
    let counts: number[] = [];
    const shown = new Map<number, { x: number; y: number; a: number; ta: number; tx: number; ty: number; tA: number; tTa: number; tp: number }>();
    const me = { x: LOBBY_SPAWN.x, y: LOBBY_SPAWN.y, a: 0, ta: 0, tp: -1 };
    const particles: Particle[] = [];
    const lobbyMap = makeLobby();
    const maps = new Map<Zone, GameMap>();

    const now = () => performance.now() / 1000;
    function mapFor(z: Zone, s: number, d = 0): GameMap {
      if (host) return host.map(z);
      if (z === LOBBY) return lobbyMap;
      let m = maps.get(z);
      if (!m || m.seed !== s) { m = makeMap(z, s, d); maps.set(z, m); }
      return m;
    }
    const curMap = () => mapFor(zone, seed, depth);

    function send(m: ToHost) {
      if (host) host.handle(myId, m);
      else friend?.send(m);
    }

    // ---------- menu ----------
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get(URL_KEY);
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete(URL_KEY);
      history.replaceState(history.state, '', u.toString());
    }

    /** Auto-join runs once, when the game first opens (not on every return to the lobby). */
    let autoTried = false;
    onBoost('cash', () => { save = loadSave(); save.diamonds += 100; writeSave(); document.querySelectorAll('.tk-wallet, .t2-wallet').forEach((e) => { e.textContent = `💎 ${save.diamonds} diamonds`; }); });
    function showMenu(msg = '', bad = false, auto = true) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="t2-card t2-menu">
        <button class="t2-back" data-a="exit">← Games</button>
        <h1>TANKS 2<small>Never-Ending Destruction</small></h1>
        <p class="t2-sub">Shoot shapes for XP, level up, pick wild super upgrades, sprint, grind and blast other tanks for 💎 diamonds!</p>
        <label class="t2-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <div class="t2-modes" role="radiogroup" aria-label="Mode">${MODES.map((m) => `<button role="radio" data-mode="${m.k}" aria-checked="${save.mode === m.k}"><b>${m.name}</b><small>${m.text}</small></button>`).join('')}</div>
        <label class="t2-bots">🤖 Bots: <b>${save.bots}</b><input type="range" min="0" max="${MAX_BOTS}" step="1" value="${save.bots}" aria-label="How many bots"></label>
        ${settingsHtml()}
        <button class="t2-go" data-a="host">Host a game<small>Friends join with a QR code or a code</small></button>
        <button class="t2-ghost" data-a="solo">Play with bots</button>
        <button class="t2-ghost t2-custom-btn" data-a="custom"><canvas width="96" height="96" aria-hidden="true"></canvas>🎨 Customize your tank</button>
        <label class="t2-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="t2-join"><input class="t2-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="t2-online"><div class="t2-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="t2-online-list">Looking…</div></div>
        <p class="t2-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="t2-wallet">💎 ${save.diamonds} diamonds</p>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.t2-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.t2-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.t2-msg')!;
      const say = (t: string, isBad = false) => { msgEl.hidden = !t; msgEl.textContent = t; msgEl.classList.toggle('bad', isBad); };
      nameIn.addEventListener('input', () => { savedName = nameIn.value.trim(); localStorage.setItem(NAME_KEY, savedName); });
      const botsIn = screen.querySelector<HTMLInputElement>('.t2-bots input')!;
      botsIn.addEventListener('input', () => {
        save = loadSave(); save.bots = Number(botsIn.value); writeSave();
        screen.querySelector('.t2-bots b')!.textContent = botsIn.value;
      });
      codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); });
      const name = () => savedName || 'Player';
      let busy = false;
      const doJoin = async (c: string) => {
        if (busy) return;
        busy = true; say('Joining…');
        try { await startFriend(c, name()); } catch (err) { busy = false; say((err as Error).message || "Couldn't join.", true); }
      };
      screen.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); void doJoin(codeIn.value); });
      screen.onclick = async (e) => {
        const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
        const md = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]')?.dataset.mode as Mode | undefined;
        const spr = (e.target as HTMLElement).closest<HTMLElement>('[data-sprint]')?.dataset.sprint as SprintMode | undefined;
        if (spr) { setSprint(spr); return; }
        if (md) {
          save = loadSave(); save.mode = md; writeSave();
          screen.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === md)));
          return;
        }
        if (a === 'exit') onExit();
        else if (a === 'custom' && !busy) showCustomize();
        else if (a === 'refresh') void refreshOnline();
        else if (a === 'solo' && !busy) { busy = true; void startHost(name(), false, true); }
        else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub); } catch (err) { busy = false; say(`Couldn't make a code (${(err as Error).message}). You can still play with bots.`, true); }
        } else if (a === 'online') {
          const c = (e.target as HTMLElement).closest<HTMLElement>('[data-code]')?.dataset.code;
          if (c) void doJoin(c);
        }
      };
      paintPreview(screen.querySelector<HTMLCanvasElement>('.t2-custom-btn canvas')!, 0);
      void refreshOnline();
      const ticket = msg || !auto ? null : partyTicket(GAME_ID);
      if (ticket?.mode === 'join') void doJoin(ticket.code);
      else if (ticket?.mode === 'host') screen.querySelector<HTMLElement>('[data-a="host"]')!.click();
      else if (urlCode && !msg && auto) void doJoin(urlCode);
      else if (!msg && !autoTried && autoJoinOn() && auto) {
        // Tim's setting on the game picker: auto-join an online game, or host one, instead of waiting in the lobby.
        autoTried = true; busy = true;
        void autoJoinOrHost({
          list: listOnline,
          join: (c) => startFriend(c, name()),
          host: () => startHost(name(), true),
          say: (t) => say(t),
          cancelled: () => !msgEl.isConnected,
        }).then((r) => { if (r === 'failed' && msgEl.isConnected) { busy = false; say('Couldn’t find or host a game online. Pick an option here instead.', true); } });
      }
      setTimeout(() => (urlCode || nameIn.value ? null : nameIn)?.focus(), 0);
    }

    // ---------- settings ----------
    function settingsHtml() {
      return `<div class="t2-settings"><b>⚙️ Settings · Sprint</b><div class="t2-modes" role="radiogroup" aria-label="Sprint">${SPRINTS.map((x) => `<button role="radio" data-sprint="${x.k}" aria-checked="${save.sprint === x.k}"><b>${x.name}</b><small>${x.text}</small></button>`).join('')}</div>
        <small>${touchMode ? 'Tap the ⚡ button to sprint.' : 'Press Shift (or E) to sprint.'} It recharges after a few seconds.</small></div>`;
    }
    function setSprint(k: SprintMode) {
      save = loadSave(); save.sprint = k; writeSave();
      el.querySelectorAll<HTMLElement>('[data-sprint]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.sprint === k)));
    }

    // ---------- customize (Tim's page: "add a thing so you can customize your tank's look") ----------
    function paintPreview(cv: HTMLCanvasElement, time: number) {
      const c = cv.getContext('2d');
      if (!c) return;
      const k = cv.width / (TANK_R * 3.6);
      c.clearRect(0, 0, cv.width, cv.height);
      c.save(); c.scale(k, k);
      const p = PAINTS[look.paint];
      const fake: RTank = { id: 3, x: TANK_R * 1.8, y: TANK_R * 1.9, a: -0.35, ta: -0.35, hp: 1, maxHp: 1, lv: 1, team: -1, bits: 0, count: 1, gun: 0, look: packLook(look), name: '' };
      drawTank(c, fake, p.c, p.d, time);
      c.restore();
    }

    function showCustomize() {
      let raf = 0;
      const row = (key: keyof Look, label: string, items: string[]) => `<div class="t2-cz-row"><b>${label}</b><div class="t2-cz-opts" data-k="${key}">${items.join('')}</div></div>`;
      const render = () => {
        cancelAnimationFrame(raf);
        screen.innerHTML = `<div class="t2-card t2-menu t2-cz">
          <button class="t2-back" data-a="done">← Back</button>
          <h2>🎨 Customize your tank</h2>
          <canvas class="t2-cz-preview" width="220" height="220" aria-label="Your tank"></canvas>
          <p class="t2-cz-note">Everyone sees your look! In battles your tank keeps its team color, with your pattern painted on in your color.</p>
          ${row('paint', 'Paint', PAINTS.map((p, i) => `<button data-v="${i}" aria-pressed="${look.paint === i}" title="${p.name}" class="t2-cz-swatch" style="background:${p.c};border-color:${p.d}"></button>`))}
          ${row('pattern', 'Pattern', PATTERNS.map((p, i) => `<button data-v="${i}" aria-pressed="${look.pattern === i}">${p}</button>`))}
          ${row('tread', 'Treads', TREADS.map((t, i) => `<button data-v="${i}" aria-pressed="${look.tread === i}" class="t2-cz-tread"><i style="background:${t.name === 'Rainbow' ? 'linear-gradient(90deg,#e8413c,#ffd23f,#2ecc71,#2f7df6,#9b59b6)' : t.c}"></i>${t.name}</button>`))}
          ${row('hat', 'Hat', HATS.map((h, i) => `<button data-v="${i}" aria-pressed="${look.hat === i}" title="${h.name}"><span>${h.icon}</span> ${h.name}</button>`))}
          <div class="t2-cz-btns"><button class="t2-ghost" data-a="random">🎲 Surprise me</button><button class="t2-go" data-a="done">Done</button></div>
        </div>`;
        const cv = screen.querySelector<HTMLCanvasElement>('.t2-cz-preview')!;
        const loop = () => { if (!cv.isConnected) return; paintPreview(cv, now()); raf = requestAnimationFrame(loop); };
        loop();
      };
      render();
      screen.onclick = (e) => {
        const tgt = e.target as HTMLElement;
        const a = tgt.closest<HTMLElement>('[data-a]')?.dataset.a;
        const opt = tgt.closest<HTMLElement>('[data-v]'), k = opt?.parentElement?.dataset.k as keyof Look | undefined;
        if (opt && k) {
          look = { ...look, [k]: Number(opt.dataset.v) }; saveLook(look);
          opt.parentElement!.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b === opt)));
        } else if (a === 'random') {
          look = unpackLook(randomLook()); saveLook(look); render();
        } else if (a === 'done') { cancelAnimationFrame(raf); showMenu('', false, false); }
      };
    }

    async function refreshOnline() {
      const list = screen.querySelector<HTMLElement>('.t2-online-list');
      if (!list) return;
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!screen.contains(list)) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-a="online" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing · ${esc(g.code)}</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      } catch { list.innerHTML = '<i>Couldn’t load the online list.</i>'; }
    }

    // ---------- hosting ----------
    async function startHost(name: string, pub: boolean, offline = false) {
      if (!offline) hostLink = await hostRoom();
      save = loadSave();
      host = new Host({ mode: save.mode, bots: save.bots });
      const p = host.add(name);
      myId = p.id;
      host.handle(myId, { t: 'hello', name, ...loadout() });
      code = hostLink?.code ?? '';
      if (code) partyHosted(GAME_ID, code);
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, s) => {
          if (!host) return;
          const humans = [...host.tanks.values()].filter((t) => !t.bot).length;
          if (humans >= MAX_PLAYERS) { s({ t: 'fx', list: [{ k: 'toast', text: 'That game is full.' }] }); return; }
          const np = host.add('Player');
          keyToId.set(key, np.id);
          sendTo.set(key, s);
          s({ t: 'you', id: np.id });
          s({ t: 'roster', list: host.roster() });
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null && host) { const t = host.tanks.get(id); host.remove(id); if (t) toast(`${t.name} left.`); }
        });
        hl.onMessage((key, m) => { const id = keyToId.get(key); if (id != null) host?.handle(id, m); });
        if (pub) stopListing = listMe(code, `${name}'s game`, () => host ? [...host.tanks.values()].filter((t) => !t.bot).length : 1);
      }
      enterPlay();
    }

    // ---------- joining ----------
    async function startFriend(c: string, name: string) {
      const link = await joinGame(c);
      friend = link;
      code = link.code;
      let gotId = false;
      link.onMessage((m) => {
        if (m.t === 'you') { myId = m.id; gotId = true; link.send({ t: 'hello', name, ...loadout() }); }
        else onFromHost(m);
      });
      link.onClose(() => {
        if (!playing && !gotId) return;
        leave(false);
        showMenu(gotId ? 'The host closed the game.' : 'That game is full.', true);
      });
      enterPlay();
    }

    function onFromHost(m: ToFriend) {
      if (m.t === 'roster') { names.clear(); looks.clear(); for (const [id, n, , lk] of m.list) { names.set(id, n); looks.set(id, lk ?? 0); } }
      else if (m.t === 's') applySnap(m);
      else if (m.t === 'blk') applyBlocks(m.z, m.seed, m.d, m.l);
      else if (m.t === 'fx') for (const f of m.list) onFx(f);
    }

    function applyBlocks(z: Zone, s: number, d: number, l: number[]) {
      if (host || !isArena(z)) return;
      const old = maps.get(z);
      if (old && old.seed !== s && old.depth > d) return; // news from the map that just broke
      const m = mapFor(z, s, d);
      for (let i = 0; i + 1 < l.length; i += 2) if (l[i] >= 0 && l[i] < m.bn) m.bhp[l[i]] = l[i + 1];
    }

    function applySnap(s: Extract<ToFriend, { t: 's' }>) {
      const prevZone = zone;
      const prevDepth = depth;
      if (!host && s.time < snapTime) return; // a late one, maybe from the map above
      snapTime = s.time;
      if (s.z === zone && isArena(zone) && s.d > prevDepth) { falling = crumble(canvas); particles.length = 0; beams.length = 0; }
      zone = s.z; seed = s.seed; depth = s.d; crack = s.cr; counts = s.cnt;
      if (zone !== prevZone) onZone(prevZone);
      const prevInfo = meInfo;
      meInfo = s.me;
      if (meInfo && meInfo.tp !== me.tp) { me.x = meInfo.x; me.y = meInfo.y; me.tp = meInfo.tp; me.a = zone === TEAMS && meInfo.team === 1 ? Math.PI : 0; me.ta = me.a; }
      if (meInfo && prevInfo && meInfo.alive !== prevInfo.alive && !meInfo.alive) onDied();
      if (meInfo && prevInfo && meInfo.pend > prevInfo.pend) superKey = '';
      tanks = s.T.map((a) => ({ id: a[0], x: a[1], y: a[2], a: a[3], ta: a[4], hp: a[5], maxHp: a[6], lv: a[7], team: a[8], bits: a[9], count: a[11], gun: a[12] ?? 0, tier: a[13] ?? 0, look: looks.get(a[0]) ?? 0, name: names.get(a[0]) ?? '…' }));
      const seen = new Set<number>();
      for (const a of s.T) {
        const id = a[0];
        seen.add(id);
        if (id === myId) continue;
        const d = shown.get(id);
        if (!d || d.tp !== a[10]) shown.set(id, { x: a[1], y: a[2], a: a[3], ta: a[4], tx: a[1], ty: a[2], tA: a[3], tTa: a[4], tp: a[10] });
        else { d.tx = a[1]; d.ty = a[2]; d.tA = a[3]; d.tTa = a[4]; }
      }
      for (const id of [...shown.keys()]) if (!seen.has(id)) shown.delete(id);
      bullets = s.B.map((b) => ({ x: b[0], y: b[1], vx: b[2], vy: b[3], r: b[4], team: b[5], owner: b[6], look: b[7] }));
      bulletsAt = now();
    }

    function onZone(prev: Zone) {
      shown.clear();
      particles.length = 0;
      beams.length = 0;
      deadEl.hidden = true;
      supersEl.hidden = true; superKey = ''; upsKey = '';
      // an arena map you leave goes stale, so make it fresh next time
      if (!host && isArena(prev)) maps.delete(prev);
      if (zone === FFA) banner('1 Player! Everyone for themselves', 2.5);
      else if (zone === TEAMS) banner(`Team ${TEAM_NAMES[meInfo?.team ?? 0]}! Go get them!`, 2.5);
      else if (isArena(prev)) banner('Back in space 🚀', 1.8);
      if (isArena(zone)) {
        toast(touchMode ? 'Left thumb drives. Right thumb aims and shoots. ⚡ sprints!' : 'WASD drive, mouse aims, Space or click shoots, Shift sprints!');
        toast('Shoot shapes for XP: the more sides, the more XP. Ram things for body damage!');
        if (meInfo?.mode === 'good') toast('Normal mode: pick 1 super upgrade, then power it up every 6 levels!');
      }
    }

    function onDied() {
      tone(140, 0.6, 'sawtooth');
      if (navigator.vibrate) navigator.vibrate(200);
    }

    // ---------- effects ----------
    function onFx(f: Fx) {
      if (f.to != null && f.to !== myId) return;
      if (f.z != null && f.z !== zone) return;
      const near = f.x == null || Math.hypot(f.x - me.x, (f.y ?? 0) - me.y) < 900;
      switch (f.k) {
        case 'toast': toast(f.text ?? ''); break;
        case 'kill': toast(`💥 ${f.text}`); break;
        case 'hit':
          if (!near) break;
          burst(f.x!, f.y!, '#ffcf4a', 5, 60);
          particles.push({ x: f.x! + (Math.random() - 0.5) * 16, y: f.y! - 26, vx: 0, vy: -40, life: 0.7, max: 0.7, color: '#fff', size: 13, text: `-${f.n}` });
          tone(240 + Math.random() * 60, 0.05, 'square');
          break;
        case 'blk': {
          if (!near) break;
          const k = SHAPES[f.n ?? 0] ?? SHAPES[0];
          burst(f.x!, f.y!, k.color, 10 + (f.n ?? 0), 140);
          tone(440 + (f.n ?? 0) * 40, 0.08, 'triangle');
          break;
        }
        case 'boom':
          if (!near) break;
          if (f.n) { burst(f.x!, f.y!, '#ffb21a', 18, f.n * 2.2); burst(f.x!, f.y!, '#ff5a1a', 10, f.n * 1.5); tone(120, 0.25, 'sawtooth'); break; }
          burst(f.x!, f.y!, '#ff7a1a', 26, 220); burst(f.x!, f.y!, '#555', 14, 120);
          tone(90, 0.5, 'sawtooth');
          break;
        case 'beam': case 'zap':
          if (!near) break;
          beams.push({ x: f.x!, y: f.y!, x2: f.x2 ?? f.x!, y2: f.y2 ?? f.y!, team: f.team ?? -1, owner: f.owner ?? -1, life: f.k === 'zap' ? 0.25 : 0.35, max: f.k === 'zap' ? 0.25 : 0.35, zap: f.k === 'zap' });
          if (beams.length > 60) beams.splice(0, beams.length - 60);
          tone(f.k === 'zap' ? 1400 : 1800, 0.12, 'sawtooth');
          break;
        case 'pop':
          if (!near) break;
          particles.push({ x: f.x!, y: f.y!, vx: 0, vy: -50, life: 0.8, max: 0.8, color: '#ffe14d', size: 15, text: f.text ?? '' });
          break;
        case 'lvl':
          particles.push({ x: me.x, y: me.y - 40, vx: 0, vy: -30, life: 1.4, max: 1.4, color: '#ffe066', size: 18, text: `LEVEL ${f.n}!` });
          tone(660, 0.15); setTimeout(() => tone(880, 0.2), 120);
          recordBest(GAME_ID, 'Highest level', f.n ?? 0);
          break;
        case 'quake':
          banner('THE GROUND IS BREAKING!', 1.6);
          rumble(1.6, 0.4);
          if (navigator.vibrate) navigator.vibrate([100, 60, 200, 60, 400]);
          break;
        case 'fall': {
          const n = f.n ?? 1, L = layerAt(n), more = extraAt(n);
          banner(`${L?.icon ?? ''} ${layerName(n)}`, 3);
          toast(`⬇️ ${n} deep! ${f.text ?? ''}`);
          if (more) toast(`${more.icon} And: ${more.text}`);
          fallSound();
          recordBest(GAME_ID, 'Deepest fall', n);
          break;
        }
        case 'super': banner('Super upgrade! Pick one 👇', 2); tone(990, 0.3); break;
        case 'dia': {
          const n = f.n ?? 0;
          save = loadSave(); save.diamonds += n; writeSave();
          toast(`+${n} 💎 for ${f.text?.startsWith('a ') ? 'breaking' : 'destroying'} ${f.text}!`);
          particles.push({ x: me.x, y: me.y - 50, vx: 0, vy: -30, life: 1.6, max: 1.6, color: '#7fe3ff', size: 18, text: `+${n} 💎` });
          if (!f.text?.startsWith('a ')) recordStat(GAME_ID, 'Tanks destroyed');
          recordStat(GAME_ID, 'Diamonds earned', n);
          tone(1200, 0.2, 'triangle');
          break;
        }
        case 'grind':
          if (!near) break;
          burst(f.x!, f.y!, Math.random() < 0.5 ? '#fff3b0' : '#ffb84d', 5, 200);
          if (Math.random() < 0.35) tone(1500 + Math.random() * 600, 0.04, 'sawtooth');
          break;
        case 'push': {
          const p = move(curMap(), me.x, me.y, f.dx ?? 0, f.dy ?? 0, TANK_R);
          me.x = p.x; me.y = p.y;
          break;
        }
      }
    }

    function burst(x: number, y: number, color: string, n: number, speed: number) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, max: 0.8, color, size: 2 + Math.random() * 3 });
      }
      if (particles.length > 400) particles.splice(0, particles.length - 400);
    }

    let audio: AudioContext | null = null;
    let lastTone = 0;
    function tone(freq: number, len: number, type: OscillatorType = 'sine') {
      const t = now();
      if (t - lastTone < 0.03) return;
      lastTone = t;
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0.08, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }

    // ---------- HUD ----------
    function toast(text: string) {
      if (!text) return;
      const t = document.createElement('div');
      t.className = 't2-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 3500);
      setTimeout(() => t.remove(), 4100);
    }
    /** The ground growling: low noise. */
    function rumble(len: number, loud: number) {
      try {
        audio ??= new AudioContext();
        const t = audio.currentTime, n = Math.floor(audio.sampleRate * len), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
        let v = 0;
        for (let i = 0; i < n; i++) { v = v * 0.98 + (Math.random() * 2 - 1) * 0.12; d[i] = v; }
        const s = audio.createBufferSource(), g = audio.createGain();
        s.buffer = buf; g.gain.setValueAtTime(loud * 0.4, t); g.gain.linearRampToValueAtTime(loud, t + len * 0.8); g.gain.linearRampToValueAtTime(0.001, t + len);
        s.connect(g).connect(audio.destination); s.start();
      } catch { /* no sound */ }
    }
    /** Wheee… thump! */
    function fallSound() {
      rumble(0.7, 0.5);
      try {
        audio ??= new AudioContext();
        const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(1100, t); o.frequency.exponentialRampToValueAtTime(140, t + 1.1);
        g.gain.setValueAtTime(0.12, t); g.gain.linearRampToValueAtTime(0.001, t + 1.15);
        o.connect(g).connect(audio.destination); o.start(); o.stop(t + 1.2);
      } catch { /* no sound */ }
      setTimeout(() => tone(70, 0.4, 'sawtooth'), 1100);
    }

    let bannerUntil = 0;
    function banner(text: string, secs: number) {
      bannerEl.textContent = text;
      bannerEl.hidden = false;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      bannerUntil = now() + secs;
    }

    let upsKey = '', superKey = '', boardKey = '', deadKey = '';
    function hud() {
      if (bannerUntil && now() > bannerUntil) { bannerEl.hidden = true; bannerUntil = 0; }
      diaEl.textContent = `💎 ${save.diamonds}`;
      const arena = isArena(zone), i = meInfo;
      infoEl.innerHTML = !arena
        ? `<b>🚀 Space</b>${code ? ` · Code <b class="t2-codetag">${code}</b>` : ''}<small>Drive into a portal</small>`
        : `<b>${zone === FFA ? '1 Player' : `Team <span style="color:${TEAM_COLORS[i?.team ?? 0]}">${TEAM_NAMES[i?.team ?? 0]}</span>`}</b>${code ? ` · <b class="t2-codetag">${code}</b>` : ''}<small>💥 ${i?.kills ?? 0} destroyed</small><small>${layerAt(depth)?.icon ?? '🌍'} ${layerName(depth)}${depth ? ` · ${depth} deep` : ''}</small><span class="t2-crack${crack >= SHAKY ? ' hot' : ''}" title="How cracked the ground is"><i style="width:${Math.round(crack * 100)}%"></i><em>${crack >= 1 ? 'BREAKING!' : 'Ground'}</em></span>`;
      xpEl.hidden = !arena || !i;
      if (arena && i) {
        xpEl.querySelector<HTMLElement>('i')!.style.width = `${Math.min(100, (i.xp / i.need) * 100)}%`;
        const toSuper = SUPER_EVERY - (i.lv % SUPER_EVERY);
        const sd = i.first ? superOf(i.first) : undefined;
        const tier = (i.bo?.p ?? 0) + (i.bo?.f ?? 0) + (i.bo?.x ?? 0);
        const tail = i.mode === 'good' && sd ? `${sd.icon} ${sd.name}${tier ? ` +${tier}` : ''} · power-up in ${toSuper}` : `super upgrade in ${toSuper} level${toSuper === 1 ? '' : 's'}`;
        xpEl.querySelector('span')!.textContent = `Level ${i.lv} · ${i.xp}/${i.need} XP · ${tail}`;
      }
      upgradesPanel();
      superPanel();
      leaderboard();
      deadPanel();
    }

    function upgradesPanel() {
      const i = meInfo;
      if (!i || !isArena(zone) || !i.alive) { if (upsEl.innerHTML) { upsEl.innerHTML = ''; upsKey = ''; } return; }
      const build = { ups: i.ups, supers: i.sup, perks: [] };
      const key = `${i.pts}|${JSON.stringify(i.ups)}|${JSON.stringify(i.sup)}|${upsOpen}`;
      if (key === upsKey) return;
      upsKey = key;
      const list = statsFor(build);
      const show = i.pts > 0 || upsOpen;
      upsEl.classList.toggle('open', show);
      upsEl.innerHTML = `<button class="t2-ups-head" data-a="ups">${i.pts > 0 ? `⬆️ <b>${i.pts}</b> upgrade point${i.pts === 1 ? '' : 's'}!` : '⬆️ Upgrades'}</button>
        ${show ? `<div class="t2-ups-list">${list.map((s) => {
          const n = i.ups[s.k] ?? 0, base = BASE_STATS.indexOf(s);
          const full = n >= s.max;
          return `<button data-up="${s.k}" ${full || i.pts <= 0 ? 'disabled' : ''} title="${esc(s.text)}" class="${s.need ? 'new' : ''}">
            <span class="t2-up-name">${base >= 0 && !touchMode ? `<kbd>${(base + 1) % 10}</kbd>` : ''}${s.icon} ${esc(s.name)}</span>
            <span class="t2-pips">${'<i class="f"></i>'.repeat(n)}${'<i></i>'.repeat(s.max - n)}</span>
          </button>`;
        }).join('')}</div>` : ''}`;
    }
    let upsOpen = false;

    function superPanel() {
      const i = meInfo;
      const want = !!i && isArena(zone) && i.alive && i.pend > 0;
      if (!want) { if (!supersEl.hidden) { supersEl.hidden = true; superKey = ''; } return; }
      const key = `${i.pend}|${JSON.stringify(i.sup)}|${JSON.stringify(i.bo)}|${i.first}|${save.sup.length}`;
      if (key === superKey) return;
      superKey = key;
      supersEl.hidden = false;
      const good = i.mode === 'good';
      if (good && i.first) {
        // Tim's page: in Normal mode a super upgrade you already have powers up, and you choose how
        const sd = superOf(i.first)!;
        const choices = boostChoices(i.first, i.bo?.x ?? 0);
        supersEl.innerHTML = `<div class="t2-supers-head">⭐ Power up your ${sd.name}!${i.pend > 1 ? ` (${i.pend} to pick)` : ''}</div>
          <div class="t2-boost"><canvas data-prev="${superIndex(sd.k)}" width="120" height="120" aria-hidden="true"></canvas>
          <div class="t2-supers-row t2-boost-row">${choices.map((c) => `<button data-boost="${c.key}" style="--c:${sd.color}">
            <span class="t2-super-icon">${c.boost.icon}</span><b>${esc(c.boost.name)}</b><small>${esc(c.boost.text)}</small>
            ${i.bo?.[c.key] ? `<em>Picked ${i.bo[c.key]}×</em>` : ''}</button>`).join('')}</div></div>`;
        watchPreviews();
        return;
      }
      // the free ones, then the ones bought in the shop
      const list = SUPERS.filter((s) => FREE_SUPERS.includes(s.k) || save.sup.includes(s.k));
      const locked = SUPERS.length - list.length;
      supersEl.innerHTML = `<div class="t2-supers-head">⭐ Pick a super upgrade${good ? ' (then power it up every 6 levels!)' : i.pend > 1 ? ` (${i.pend} to pick)` : ''}</div><div class="t2-supers-row">${list.map((s) => {
        const tier = i.sup[s.k] ?? 0;
        const maxed = tier > SUPER_MAX_AGAIN;
        const unlocks = STATS.filter((x) => x.need === s.k).map((x) => x.name);
        const more = s.k === 'multi' ? '+2 bullets' : s.k === 'rail' ? '+1 laser' : '+1 bullet';
        return `<button data-super="${s.k}" style="--c:${s.color}" ${maxed ? 'disabled' : ''}>
          <canvas data-prev="${superIndex(s.k)}" width="96" height="96" aria-hidden="true"></canvas><b>${s.name}${tier ? ` ${tier + 1}` : ''}</b>
          <small>${tier ? `Super upgrade again: <b>${more}</b> (${tier - 1}/${SUPER_MAX_AGAIN} times)` : esc(s.text)}</small>
          ${!tier && unlocks.length ? `<em>New upgrades: ${unlocks.map(esc).join(', ')}</em>` : ''}
        </button>`;
      }).join('')}</div>${locked ? `<div class="t2-supers-foot">🛒 ${locked} more super upgrades in the Shop (in space)</div>` : ''}`;
      watchPreviews();
    }

    // ---------- turning tank pictures (Tim's page) ----------
    const visiblePrev = new Set<HTMLCanvasElement>();
    const prevIO = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((list) => { for (const e of list) { const c = e.target as HTMLCanvasElement; if (e.isIntersecting) visiblePrev.add(c); else visiblePrev.delete(c); } })
      : null;
    function watchPreviews() {
      prevIO?.disconnect();
      visiblePrev.clear();
      el.querySelectorAll<HTMLCanvasElement>('canvas[data-prev]').forEach((c) => { if (prevIO) prevIO.observe(c); else visiblePrev.add(c); paintPrev(c, now()); });
    }
    const paintPrev = (c: HTMLCanvasElement, t: number) => previewTank(c, Number(c.dataset.prev), t);
    let prevTick = 0;
    function animatePreviews(t: number) {
      if (!visiblePrev.size || t - prevTick < 1 / 30) return;
      prevTick = t;
      for (const c of visiblePrev) { if (c.isConnected) paintPrev(c, t); else visiblePrev.delete(c); }
    }

    function leaderboard() {
      if (!isArena(zone)) { if (boardEl.innerHTML) { boardEl.innerHTML = ''; boardKey = ''; } return; }
      const list = [...tanks].sort((a, b) => b.lv - a.lv).slice(0, 6);
      const key = list.map((t) => `${t.id}:${t.lv}:${t.name}`).join('|');
      if (key === boardKey) return;
      boardKey = key;
      boardEl.innerHTML = `<b>🏆 Top tanks</b>${list.map((t, k) => {
        const c = t.team >= 0 ? TEAM_COLORS[t.team] : t.id === myId ? TEAM_COLORS[0] : TEAM_COLORS[1];
        return `<div class="${t.id === myId ? 'me' : ''}"><span>${k + 1}. <i style="background:${c}"></i>${esc(t.name)}</span><span>Lv ${t.lv}</span></div>`;
      }).join('')}`;
    }

    function deadPanel() {
      const i = meInfo;
      const dead = !!i && isArena(zone) && !i.alive;
      if (!dead) { if (!deadEl.hidden) { deadEl.hidden = true; deadKey = ''; } return; }
      const key = `${i.killer}|${i.lv}`;
      if (key === deadKey) return;
      deadKey = key;
      deadEl.hidden = false;
      deadEl.innerHTML = `<div class="t2-card"><h2>💥 Destroyed!</h2>
        <p>${i.killer === 'fire' ? 'You burned up!' : i.killer === 'poison' ? 'The poison got you!' : `<b>${esc(i.killer)}</b> got you.`} You made it to <b>level ${i.lv}</b>.</p>
        <p class="t2-small">Your diamonds are safe: 💎 ${save.diamonds}</p>
        <button class="t2-go" data-a="respawn">Drive again</button>
        <button class="t2-ghost" data-a="space">Back to space</button></div>`;
    }

    // ---------- shop ----------
    let shopTab: 'items' | 'perm' | 'super' = 'items';
    function showShop() {
      save = loadSave();
      shopEl.hidden = false;
      const tabs = [['items', '🛒 Items'], ['perm', '⬆️ Forever upgrades'], ['super', '⭐ Super upgrades']] as const;
      let body = '';
      if (shopTab === 'items') {
        body = SHOP.map((p) => {
          const own = save.owned.includes(p.k), on = own && !save.off.includes(p.k);
          return `<div class="t2-item${own ? ' own' : ''}"><span class="t2-item-icon">${p.icon}</span><div><b>${p.name}</b><small>${esc(p.text)}</small></div>
            ${own ? `<button data-perk="${p.k}" class="${on ? 'on' : ''}">${on ? 'On ✓' : 'Off'}</button>` : `<button data-buy="${p.k}" ${save.diamonds < p.cost ? 'disabled' : ''}>💎 ${p.cost}</button>`}</div>`;
        }).join('');
      } else if (shopTab === 'perm') {
        // Tim's page: in the shop these upgrades are permanent, except the last one
        body = `<p class="t2-small">Yours to keep: every battle starts with these, on top of the upgrades you pick while playing.</p>` + PERM_STATS.map((st) => {
          const n = save.perm[st.k] ?? 0, full = n >= PERM_MAX, cost = permCost(n);
          return `<div class="t2-item${n ? ' own' : ''}"><span class="t2-item-icon">${st.icon}</span><div><b>${st.name} ${n ? `+${n}` : ''}</b><small>${esc(st.text)} for keeps</small>
            <span class="t2-pips">${'<i class="f"></i>'.repeat(n)}${'<i></i>'.repeat(PERM_MAX - n)}</span></div>
            ${full ? '<button disabled>Max</button>' : `<button data-perm="${st.k}" ${save.diamonds < cost ? 'disabled' : ''}>💎 ${cost}</button>`}</div>`;
        }).join('');
      } else {
        const buy = SUPERS.filter((s) => s.cost);
        const have = buy.filter((s) => save.sup.includes(s.k)).length;
        body = `<p class="t2-small">Each picture is your tank with just that super upgrade. Bought ones show up when you pick a super upgrade. You have <b>${have} of ${buy.length}</b>.</p>` + buy.map((s) => {
          const own = save.sup.includes(s.k);
          const ups = STATS.filter((x) => x.need === s.k).map((x) => `${x.icon} ${esc(x.name)}`).join(' · ');
          return `<div class="t2-item${own ? ' own' : ''}"><canvas class="t2-item-prev" data-prev="${superIndex(s.k)}" width="80" height="80" aria-hidden="true"></canvas><div><b>${s.name}</b><small>${esc(s.text)}</small>${ups ? `<em>Weird upgrades: ${ups}</em>` : ''}</div>
            ${own ? '<button disabled class="on">Got it ✓</button>' : `<button data-bsup="${s.k}" ${save.diamonds < (s.cost ?? 0) ? 'disabled' : ''}>💎 ${s.cost}</button>`}</div>`;
        }).join('');
      }
      shopEl.innerHTML = `<div class="t2-card t2-shopcard"><h2>🛒 Shop</h2><p>Spend diamonds. You get <b>their level × 10</b> 💎 for every tank you destroy, and a few for big shapes. Everything here is yours to keep.</p>
        <div class="t2-wallet big">💎 ${save.diamonds}</div>
        <div class="t2-tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${shopTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="t2-shoplist">${body}</div>
        <button class="t2-go" data-a="close-shop">Done</button></div>`;
      watchPreviews();
    }
    const sendLoadout = () => send({ t: 'perks', ...loadout() });

    async function showInvite() {
      if (!code) { toast('This game is just you and bots, so there is no code.'); return; }
      const url = `${location.origin}${location.pathname}?${URL_KEY}=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="t2-card"><h2>Join my game!</h2>
        <p>Scan this with a phone camera:</p><img class="t2-qr" alt="QR code to join">
        <p>Or open Tanks 2 and type the code:</p><div class="t2-bigcode">${code}</div>
        <p class="t2-link">${esc(url)}</p>
        <button class="t2-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.t2-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); } catch { inviteEl.querySelector('.t2-qr')?.remove(); }
    }

    function showPause() {
      pauseEl.hidden = false;
      pauseEl.innerHTML = `<div class="t2-card"><h2>Menu</h2><p>The game keeps going for everyone else.</p>
        <button class="t2-go" data-a="resume">Keep playing</button>
        ${settingsHtml()}
        ${isArena(zone) ? '<button class="t2-ghost" data-a="space">Back to space</button>' : ''}
        <button class="t2-ghost" data-a="leave">Leave game</button></div>`;
    }

    play.addEventListener('click', (e) => {
      const tgt = e.target as HTMLElement;
      const up = tgt.closest<HTMLElement>('[data-up]')?.dataset.up;
      if (up) { send({ t: 'up', k: up as StatKey }); tone(760, 0.08, 'triangle'); return; }
      const sk = tgt.closest<HTMLElement>('[data-super]')?.dataset.super;
      if (sk) { send({ t: 'super', k: sk as SuperKey }); superKey = ''; tone(990, 0.2); return; }
      const bk = tgt.closest<HTMLElement>('[data-boost]')?.dataset.boost as BoostKey | undefined;
      if (bk) { send({ t: 'boost', k: bk }); superKey = ''; tone(990, 0.2); setTimeout(() => tone(1320, 0.2), 120); return; }
      const spr = tgt.closest<HTMLElement>('[data-sprint]')?.dataset.sprint as SprintMode | undefined;
      if (spr) { setSprint(spr); return; }
      const buy = tgt.closest<HTMLElement>('[data-buy]')?.dataset.buy as PerkKey | undefined;
      if (buy) {
        const p = SHOP.find((x) => x.k === buy)!;
        save = loadSave();
        if (save.diamonds >= p.cost && !save.owned.includes(buy)) {
          save.diamonds -= p.cost; save.owned.push(buy); writeSave();
          sendLoadout();
          recordStat(GAME_ID, 'Shop items bought');
          tone(1000, 0.25);
          toast(`${p.icon} ${p.name} bought!`);
        }
        showShop();
        return;
      }
      const tab = tgt.closest<HTMLElement>('[data-tab]')?.dataset.tab as typeof shopTab | undefined;
      if (tab) { shopTab = tab; showShop(); return; }
      const pk = tgt.closest<HTMLElement>('[data-perm]')?.dataset.perm as StatKey | undefined;
      if (pk) {
        save = loadSave();
        const n = save.perm[pk] ?? 0, cost = permCost(n);
        if (n < PERM_MAX && save.diamonds >= cost && PERM_STATS.some((x) => x.k === pk)) {
          save.diamonds -= cost; save.perm[pk] = n + 1; writeSave();
          sendLoadout();
          recordStat(GAME_ID, 'Shop items bought');
          tone(1000, 0.25);
        }
        showShop();
        return;
      }
      const bs = tgt.closest<HTMLElement>('[data-bsup]')?.dataset.bsup;
      if (bs) {
        save = loadSave();
        const d = superOf(bs);
        if (d?.cost && save.diamonds >= d.cost && !save.sup.includes(bs)) {
          save.diamonds -= d.cost; save.sup.push(bs); writeSave();
          sendLoadout();
          recordStat(GAME_ID, 'Shop items bought');
          tone(1100, 0.25);
          toast(`${d.icon} ${d.name} unlocked! Pick it at your next super upgrade.`);
        }
        showShop();
        return;
      }
      const perk = tgt.closest<HTMLElement>('[data-perk]')?.dataset.perk as PerkKey | undefined;
      if (perk) {
        save = loadSave();
        save.off = save.off.includes(perk) ? save.off.filter((k) => k !== perk) : [...save.off, perk];
        writeSave();
        sendLoadout();
        showShop();
        return;
      }
      const a = tgt.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'invite') void showInvite();
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'close-shop') shopEl.hidden = true;
      else if (a === 'menu') showPause();
      else if (a === 'sprint') trySprint();
      else if (a === 'resume') pauseEl.hidden = true;
      else if (a === 'ups') { upsOpen = !upsOpen; upsKey = ''; }
      else if (a === 'respawn') send({ t: 'respawn' });
      else if (a === 'space') { pauseEl.hidden = true; send({ t: 'go', z: LOBBY }); }
      else if (a === 'leave') { leave(true); showMenu(); }
    });

    // ---------- input ----------
    const keys = new Set<string>();
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    let mouseAt = -99, mouseDown = false;
    const mouse = { x: 0, y: 0 };
    const onKey = (e: KeyboardEvent) => {
      if (!playing || typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (k === 'escape') {
          if (!inviteEl.hidden) inviteEl.hidden = true;
          else if (!shopEl.hidden) shopEl.hidden = true;
          else if (!pauseEl.hidden) pauseEl.hidden = true;
          else showPause();
          return;
        }
        if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
        if ((k === 'shift' || k === 'e') && !e.repeat) trySprint();
        const n = k === '0' ? 10 : Number(k);
        if (!e.repeat && n >= 1 && n <= BASE_STATS.length && meInfo && meInfo.pts > 0) send({ t: 'up', k: BASE_STATS[n - 1].k });
        keys.add(k);
      } else keys.delete(k);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); mouseDown = false; };
    window.addEventListener('blur', onBlur);

    const joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    const aim = { id: -1, ox: 0, oy: 0, x: 0, y: 0, a: 0 };
    canvas.addEventListener('pointerdown', (e) => {
      if (!playing) return;
      if (e.pointerType === 'mouse') { mouseDown = e.button === 0; mouseAt = now(); mouse.x = e.offsetX; mouse.y = e.offsetY; return; }
      const right = e.clientX > canvas.clientWidth / 2;
      const s = right ? aim : joy;
      if (s.id !== -1) return;
      s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; s.x = 0; s.y = 0;
      const stick = right ? aimStick : moveStick;
      stick.hidden = false;
      stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`;
      stick.querySelector('i')!.style.transform = '';
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') { mouse.x = e.offsetX; mouse.y = e.offsetY; mouseAt = now(); return; }
      const s = e.pointerId === joy.id ? joy : e.pointerId === aim.id ? aim : null;
      if (!s) return;
      let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
      const d = Math.hypot(dx, dy), max = 55;
      if (d > max) { dx *= max / d; dy *= max / d; }
      s.x = dx / max; s.y = dy / max;
      if (s === aim && d > 8) aim.a = Math.atan2(dy, dx);
      (s === aim ? aimStick : moveStick).querySelector('i')!.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    const endTouch = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') { mouseDown = false; return; }
      if (e.pointerId === joy.id) { joy.id = -1; joy.x = joy.y = 0; moveStick.hidden = true; }
      if (e.pointerId === aim.id) { aim.id = -1; aim.x = aim.y = 0; aimStick.hidden = true; }
    };
    canvas.addEventListener('pointerup', endTouch);
    canvas.addEventListener('pointercancel', endTouch);

    // ---------- sprint (Tim's page: "a recharge, 5 times speed for half a second, or just dash forward") ----------
    const sprint = { ready: 0, until: 0, dashUntil: 0, dx: 1, dy: 0, cd: 1 };
    const sprintBtn = $<HTMLButtonElement>('.t2-sprint');
    function trySprint() {
      const i = meInfo, t = now();
      if (!playing || !i || (!i.alive && zone !== LOBBY) || t < sprint.ready || !shopEl.hidden || !pauseEl.hidden) return;
      sprint.cd = zone === LOBBY ? 1.5 : i.scd || 4;
      sprint.ready = t + sprint.cd;
      if (save.sprint === 'dash') {
        const mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
        const my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.y;
        const a = Math.hypot(mx, my) > 0.15 ? Math.atan2(my, mx) : me.a;
        sprint.dx = Math.cos(a); sprint.dy = Math.sin(a); sprint.dashUntil = t + DASH_TIME;
        tone(300, 0.15, 'sawtooth'); setTimeout(() => tone(700, 0.12, 'triangle'), 60);
      } else {
        sprint.until = t + TURBO_TIME;
        tone(220, 0.35, 'sawtooth'); setTimeout(() => tone(440, 0.25, 'sawtooth'), 80);
      }
      if (navigator.vibrate) navigator.vibrate(30);
    }
    function sprintHud(t: number) {
      const show = playing && (zone === LOBBY || (!!meInfo?.alive && isArena(zone)));
      sprintBtn.hidden = !show;
      if (!show) return;
      const left = Math.max(0, sprint.ready - t), p = 1 - Math.min(1, left / sprint.cd);
      sprintBtn.style.setProperty('--p', String(p));
      sprintBtn.classList.toggle('ready', left <= 0);
      const label = left > 0 ? `${left.toFixed(1)}s` : save.sprint === 'dash' ? 'Dash' : 'Turbo';
      const span = sprintBtn.querySelector('span')!, small = sprintBtn.querySelector('small')!;
      const icon = save.sprint === 'dash' ? '💨' : '⚡';
      if (span.textContent !== icon) span.textContent = icon;
      const txt = touchMode ? label : `${label} · Shift`;
      if (small.textContent !== txt) small.textContent = txt;
    }

    // ---------- play ----------
    function enterPlay() {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      pauseEl.hidden = true; inviteEl.hidden = true; shopEl.hidden = true; deadEl.hidden = true;
      zone = LOBBY; me.tp = -1; meInfo = null;
      sprint.ready = 0; sprint.until = 0; sprint.dashUntil = 0;
      upsKey = superKey = boardKey = deadKey = '';
      banner('Welcome to space! 🚀', 2);
      toast('Drive into a portal: 1 Player, Team, or the Shop.');
      toast(touchMode ? 'Tap ⚡ to sprint!' : 'Press Shift to sprint!');
      if (host && code) setTimeout(() => void showInvite(), 300);
    }

    function leave(byMe: boolean) {
      playing = false;
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null; host = null;
      names.clear(); looks.clear(); shown.clear(); keyToId.clear(); sendTo.clear(); maps.clear();
      tanks = []; bullets = []; meInfo = null; counts = []; depth = 0; crack = 0; falling = null; snapTime = 0;
      code = ''; myId = -1; zone = LOBBY;
    }

    const cam = { x: LOBBY_SPAWN.x, y: LOBBY_SPAWN.y };
    let lastFrame = now(), lastBroadcast = 0, lastSent = 0, raf = 0, portalCool = 0;
    let firing = false;

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!playing) {
        cam.x = LOBBY_SPAWN.x + 200 + Math.sin(t * 0.2) * 200; cam.y = LOBBY_SPAWN.y + Math.cos(t * 0.15) * 60;
        draw(ctx, W, H, { map: lobbyMap, cam, tanks: [], bullets: [], myId: -1, time: t, particles: [], counts: [] });
        return;
      }

      if (host) {
        host.tick(dt);
        const ht = host.tanks.get(myId);
        if (ht) host.handle(myId, { t: 'me', x: me.x, y: me.y, a: me.a, ta: me.ta, f: firing ? 1 : 0, tp: me.tp, s: t < sprint.until || t < sprint.dashUntil ? 1 : 0 });
        if (host.rosterDirty) {
          host.rosterDirty = false;
          const r = { t: 'roster', list: host.roster() } as const;
          onFromHost(r);
          for (const s of sendTo.values()) s(r);
        }
        applySnap(host.snapFor(myId));
        const fx = host.takeFx(), blocks = host.takeBlocks();
        for (const f of fx) onFx(f);
        if (sendTo.size) {
          const zoneOf = (id: number) => host!.tanks.get(id)?.zone;
          if (t - lastBroadcast > 1 / 20) {
            lastBroadcast = t;
            const cnt = host.counts();
            for (const [key, s] of sendTo) { const id = keyToId.get(key); if (id != null) s(host.snapFor(id, cnt), true); }
          }
          for (const [key, s] of sendTo) {
            const id = keyToId.get(key);
            if (id == null) continue;
            const z = zoneOf(id);
            if (host.needBlocks.has(id) && z != null && isArena(z)) s({ t: 'blk', z, seed: host.seedOf(z), d: host.depthOf(z), l: host.blockState(z) });
            else for (const b of blocks) if (b.z === z) s({ t: 'blk', z: b.z, seed: host.seedOf(b.z), d: host.depthOf(b.z), l: b.l });
            const mine = fx.filter((f) => (f.to == null || f.to === id) && (f.z == null || f.z === z));
            if (mine.length) s({ t: 'fx', list: mine });
          }
        }
        host.needBlocks.clear();
      }

      const m = curMap();
      const i = meInfo;
      const alive = !!i && (i.alive || zone === LOBBY);
      const blocked = !shopEl.hidden || !pauseEl.hidden;
      // drive
      let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
      let my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.y;
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      const dashing = t < sprint.dashUntil, turbo = t < sprint.until;
      if (alive && !blocked && dashing && i && i.sp > 0) {
        // Dash: zoom straight forward
        const sp = DASH_DIST / DASH_TIME;
        const n = move(m, me.x, me.y, sprint.dx * sp * dt, sprint.dy * sp * dt, TANK_R);
        me.x = n.x; me.y = n.y;
        me.a += angTo(me.a, Math.atan2(sprint.dy, sprint.dx)) * Math.min(1, dt * 20);
        particles.push({ x: me.x - sprint.dx * 18, y: me.y - sprint.dy * 18, vx: 0, vy: 0, life: 0.25, max: 0.25, color: 'rgba(200,240,255,.7)', size: 16 });
      } else if (alive && !blocked && len > 0.15 && i) {
        // Turbo: 5× speed for half a second
        const sp = (zone === LOBBY ? 220 : i.speed) * i.sp * (turbo ? TURBO_MUL : 1);
        const n = move(m, me.x, me.y, mx * sp * dt, my * sp * dt, TANK_R);
        me.x = n.x; me.y = n.y;
        me.a += angTo(me.a, Math.atan2(my, mx)) * Math.min(1, dt * 12);
        if (turbo) for (let q = 0; q < 2; q++) particles.push({ x: me.x - Math.cos(me.a) * 24 + (Math.random() - 0.5) * 14, y: me.y - Math.sin(me.a) * 24 + (Math.random() - 0.5) * 14, vx: -Math.cos(me.a) * 120, vy: -Math.sin(me.a) * 120, life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#ffb21a' : '#ff6a1a', size: 4 });
      }
      const sprinting = alive && (dashing || turbo);
      // aim: the mouse if it's been used lately, the right thumb on phones, otherwise the way you drive
      const S = scaleFor(W, H);
      if (aim.id !== -1 && Math.hypot(aim.x, aim.y) > 0.15) me.ta = aim.a;
      else if (!touchMode && t - mouseAt < 4) me.ta = Math.atan2((mouse.y - H / 2) / S + cam.y - me.y, (mouse.x - W / 2) / S + cam.x - me.x);
      else if (len > 0.15) me.ta += angTo(me.ta, me.a) * Math.min(1, dt * 10);
      firing = alive && !blocked && isArena(zone) && !i?.nogun && (keys.has(' ') || mouseDown || (aim.id !== -1 && Math.hypot(aim.x, aim.y) > 0.3));
      if (friend && t - lastSent > 0.05) {
        lastSent = t;
        friend.sendFast({ t: 'me', x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, a: Math.round(me.a * 100) / 100, ta: Math.round(me.ta * 100) / 100, f: firing ? 1 : 0, tp: me.tp, s: sprinting ? 1 : 0 });
      }

      // portals in space
      if (zone === LOBBY && t > portalCool && i) {
        for (const p of m.portals) {
          if (Math.hypot(p.x - me.x, p.y - me.y) > p.r + 6) continue;
          portalCool = t + 1;
          tone(500, 0.2); setTimeout(() => tone(800, 0.2), 100);
          if (p.k === 'shop') { showShop(); const back = move(m, me.x, me.y, 90, 0, TANK_R); me.x = back.x; me.y = back.y; }
          else if (p.k === 'team') { me.x = TEAMROOM_SPAWN.x; me.y = TEAMROOM_SPAWN.y; toast('Pick a team: Blue or Red!'); }
          else if (p.k === 'back') { me.x = LOBBY_SPAWN.x; me.y = LOBBY_SPAWN.y; }
          else if (p.k === 'ffa') send({ t: 'go', z: FFA });
          else send({ t: 'go', z: TEAMS, team: p.k === 'red' ? 1 : 0 });
          break;
        }
      }

      // smooth everyone else
      const k = Math.min(1, dt * 12);
      for (const d of shown.values()) {
        d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k;
        d.a += angTo(d.a, d.tA) * k; d.ta += angTo(d.ta, d.tTa) * k;
      }
      for (let b = beams.length - 1; b >= 0; b--) { beams[b].life -= dt; if (beams[b].life <= 0) beams.splice(b, 1); }
      for (let p = particles.length - 1; p >= 0; p--) {
        const q = particles[p];
        q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (!q.text) { q.vx *= 0.9; q.vy *= 0.9; }
        if (q.life <= 0) particles.splice(p, 1);
      }

      cam.x += (me.x - cam.x) * Math.min(1, dt * 10);
      cam.y += (me.y - cam.y) * Math.min(1, dt * 10);
      if (Math.hypot(cam.x - me.x, cam.y - me.y) > 600) { cam.x = me.x; cam.y = me.y; }
      if (zone === LOBBY) {
        const hw = W / 2 / S, hh = H / 2 / S, mw = m.w * 20, mh = m.h * 20;
        cam.x = mw > hw * 2 ? Math.max(hw, Math.min(mw - hw, cam.x)) : mw / 2;
        cam.y = mh > hh * 2 ? Math.max(hh, Math.min(mh - hh, cam.y)) : mh / 2;
      }

      const age = host ? 0 : t - bulletsAt;
      const drawn: RTank[] = tanks.map((tk) => {
        if (tk.id === myId) return { ...tk, x: me.x, y: me.y, a: me.a, ta: me.ta };
        const d = shown.get(tk.id);
        return d ? { ...tk, x: d.x, y: d.y, a: d.a, ta: d.ta } : tk;
      });
      if (i && !i.alive && isArena(zone)) for (const d of drawn) if (d.id === myId) d.bits |= F_DEAD;
      const view = {
        map: m, cam, tanks: drawn, myId, time: t, particles, counts, beams, tracker: activePerks().includes('tracker'), crack,
        bullets: age ? bullets.map((b) => ({ ...b, x: b.x + b.vx * age, y: b.y + b.vy * age })) : bullets,
      };
      ctx.save();
      // the ground shakes when it's about to give way, and you see the new map from high up while you fall onto it
      if (isArena(zone) && crack >= SHAKY && !falling) {
        const k = crack >= 1 ? 7 : ((crack - SHAKY) / (1 - SHAKY)) * 2.5;
        ctx.translate((Math.random() - 0.5) * k * 2, (Math.random() - 0.5) * k * 2);
        if (t > rumbleAt) { rumbleAt = t + 1.1; rumble(1, 0.08 + k * 0.02); }
      }
      if (falling) {
        const z = falling.zoom(t);
        ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, W, H);
        ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
      }
      draw(ctx, W, H, view);
      ctx.restore();
      if (falling && !falling.draw(ctx, W, H, t)) falling = null;
      if (isArena(zone)) {
        const size = touchMode ? 96 : 140;
        minimap(ctx, W - size - 12, touchMode ? 56 : H - size - 12, size, view, me, i?.team ?? -1);
      }
      hud();
      sprintHud(t);
      animatePreviews(t);
    }
    raf = requestAnimationFrame(frame);
    showMenu();
    // aim assist: enemy tanks on the screen
    const stopAim = aimAt(() => {
      const W = canvas.clientWidth, H = canvas.clientHeight, S = scaleFor(W, H), r = canvas.getBoundingClientRect();
      const mine = tanks.find((x) => x.id === myId);
      if (!isArena(zone)) return [];
      return tanks.filter((x) => x.id !== myId && !(x.bits & F_DEAD) && (!mine || mine.team < 0 || x.team !== mine.team)).map((x) => {
        const d = shown.get(x.id) ?? x;
        return { x: r.left + W / 2 + (d.x - cam.x) * S, y: r.top + H / 2 + (d.y - cam.y) * S };
      });
    });
    const stopMods = onMods(() => host?.retune());

    return () => {
      stopAim();
      stopMods();
      cancelAnimationFrame(raf);
      prevIO?.disconnect();
      leave(true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      void audio?.close();
      root.innerHTML = '';
    };
  },
};

export default game;

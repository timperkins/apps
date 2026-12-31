// War, from Tim's message: you and 1 to 4 opponents face each other. Buy extractors for gold, buy lines of
// soldiers that each send out a soldier every few seconds, grow your castle, build crossbow towers that turn into
// cannons and rail guns, and make your hero stronger (a horse, armor, damage, speed). Your castle is blue and
// everyone else's is red. Last castle standing wins. The host's game runs the war (sim.ts); friends send what
// they buy and where their hero goes, and draw the host's snapshots.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import { playerName, recordStat } from '../../hub/account';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import {
  ACHIEVEMENTS, ARMORS, BANNERS, ARMY_MAX_TEXT, BARRACKS_COST, BARRACKS_MAX, REINFORCE_N, SMITH_STEP, barracksSpeed, reinforceCost, smithCost, CASTLE_COST, CASTLE_MAX, CASTLE_NAMES, CRY_CD, DIFFS, DRILL_COST, DRILL_MAX, EMBLEMS, EXT_INCOME,
  HERO_MAX, HERO_STATS, LINE_MAX, LINE_SPEED, MAX_PLAYERS, MOUNTS, OVERTIME, SWORDS, THEMES, TOWERS, UNITS, short, spaceOf, type UnitDef, drillMult, extCost, extPrice, FLAGS,
  heroCost, kindOf, lineUpCost, BANNER_ROWS, RANK_MAX, rankName, rankOf, rankXp, repairCost, towerSlots,
} from './data';
import { Host, baseAngle, basePos, unpackP, type Details, type Fx, type Phase, type Snap, type ToFriend, type ToHost } from './sim';
import { Renderer, type Cam, type HeroV, type UnitV, type View } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';

const GAME_ID = 'war';
const NAME_KEY = 'war-name';
const SAVE_KEY = 'war-v1';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = short;
/** Minis get a small picture. */
const unitIcon = (d: UnitDef) => (d.mini ? `<span class="war-mini">${d.icon}</span>` : d.icon);
/** Seconds between soldiers: 2.5, but 0.08 for the really quick ones. */
const secs = (s: number) => (s < 1 ? s.toFixed(2) : s.toFixed(1));
const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

interface Save { xp: number; wins: number; games: number; ach: string[]; banner: number; bestWin: number }
function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>;
    return {
      xp: Math.max(0, Number(s.xp) || 0), wins: Math.max(0, Number(s.wins) || 0), games: Math.max(0, Number(s.games) || 0),
      ach: Array.isArray(s.ach) ? s.ach.filter((a) => typeof a === 'string') : [], banner: Number(s.banner) || 0, bestWin: Number(s.bestWin) || 0,
    };
  } catch { return { xp: 0, wins: 0, games: 0, ach: [], banner: 0, bestWin: 0 }; }
}

type Tab = 'gold' | 'army' | 'castle' | 'hero';

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'War';
    root.innerHTML = `<div class="war">
      <canvas class="war-canvas"></canvas>
      <div class="war-screen"></div>
      <div class="war-play" hidden>
        <div class="war-top">
          <div class="war-gold"></div>
          <div class="war-mid"></div>
          <div class="war-btns"><button data-a="invite" title="Invite">📱</button><button data-a="menu" title="Menu">☰</button></div>
        </div>
        <div class="war-board"></div>
        <div class="war-toasts"></div>
        <div class="war-big" hidden></div>
        <div class="war-side">
          <button data-a="charge" class="war-charge" title="Charge! (C)">⚔️<small></small></button>
          <button data-a="cry" class="war-cry" title="War cry (Q)">📯<small></small></button>
          <button data-a="raid" class="war-raidbtn" title="Send a raid (R)">🚩<small>R</small></button>
          <button data-a="home" title="Look at your castle (H)">🏰</button>
          <button data-a="follow" title="Follow your hero (Space)">🤴</button>
          <button data-a="zin">＋</button><button data-a="zout">－</button>
        </div>
        <div class="war-panel">
          <div class="war-tabs">
            <button data-tab="gold">⛏️<span>Gold</span></button><button data-tab="army">⚔️<span>Army</span></button>
            <button data-tab="castle">🏰<span>Castle</span></button><button data-tab="hero">🤴<span>Hero</span></button>
            <button data-a="fold" class="war-fold">▾</button>
          </div>
          <div class="war-body"></div>
        </div>
        <div class="war-lobby"></div>
        <div class="war-pop war-raid" hidden></div>
        <div class="war-pop war-invite" hidden></div>
        <div class="war-pop war-pause" hidden><div class="war-card"><h2>Menu</h2><p>The war keeps going while this is open.</p>
          <button class="war-go" data-a="resume">Keep playing</button><button class="war-ghost" data-a="leave">Leave the war</button></div></div>
        <div class="war-pop war-over" hidden></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.war')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.war-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.war-screen'), play = $('.war-play');
    const goldEl = $('.war-gold'), midEl = $('.war-mid'), boardEl = $('.war-board'), toastsEl = $('.war-toasts'), bigEl = $('.war-big');
    const panelEl = $('.war-panel'), bodyEl = $('.war-body'), lobbyEl = $('.war-lobby'), inviteEl = $('.war-invite'), raidEl = $('.war-raid'), pauseEl = $('.war-pause'), overEl = $('.war-over');
    const cryBtn = $<HTMLButtonElement>('.war-cry'), chargeBtn = $<HTMLButtonElement>('.war-charge');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);
    if (touchMode || innerWidth < 700) panelEl.classList.add('folded');

    let save = loadSave();
    const store = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    const rank = () => rankOf(save.xp);
    if (!BANNERS[save.banner] || BANNERS[save.banner].rank > rank()) save.banner = 0;
    /** A locked banner you tapped to read about. */
    let peek = -1;

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    const keyToId = new Map<number, number>();
    const sendTo = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '';
    let myId = -1;
    let playing = false;

    // ---------- what this screen knows ----------
    let det: Details | null = null;
    let snap: Snap | null = null;
    let phase: Phase = 'lobby';
    let prevU = new Map<number, [number, number]>(), prevH = new Map<number, [number, number]>();
    let snapAt = 0, snapGap = 0.1;
    const renderer = new Renderer();
    const cam: Cam = { x: 0, y: 0, z: 1 };
    let zoomMul = 1, follow = true, rot = 0;
    let goal: View['goal'] = null;
    let tab: Tab = 'army';

    const me = () => det?.players.find((p) => p.id === myId);
    const meS = () => { const a = snap?.P.find((x) => x[0] === myId); return a ? unpackP(a) : null; };

    function send(m: ToHost, fast = false) {
      if (host) {
        if (m.t === 'do') { const why = host.act(myId, m.a, m.n ?? 0); if (why && why !== 'Not now') { toast(why); tone(180, 0.12, 'square'); } else if (!why) tone(700, 0.08); }
        else if (m.t === 'raid') { const why = host.raid(myId, m.to, m.c); if (why) { toast(why); tone(180, 0.12, 'square'); } else tone(520, 0.25, 'square'); }
        else if (m.t === 'mv') host.move(myId, m.x / 100, m.y / 100);
        else if (m.t === 'go') host.goTo(myId, m.x, m.y);
      } else if (friend) {
        if (m.t === 'do' || m.t === 'raid') tone(700, 0.08);
        if (fast) friend.sendFast(m); else friend.send(m);
      }
    }

    // ---------- menu ----------
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get('war');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('war');
      history.replaceState(history.state, '', u.toString());
    }
    let autoJoin = urlCode;
    let autoTried = false;

    function showMenu(msg = '', bad = false) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      save = loadSave();
      const r = rank(), next = rankXp(r + 1), cur = rankXp(r);
      const pct = r >= RANK_MAX ? 100 : Math.round(((save.xp - cur) / (next - cur)) * 100);
      const shown = BANNERS[peek] ?? BANNERS[save.banner] ?? BANNERS[0];
      const bannerBtn = (i: number) => {
        const b = BANNERS[i], locked = b.rank > r;
        return `<button data-a="banner" data-n="${i}" class="${i === save.banner ? 'on' : ''}${locked ? ' locked' : ''}${b === shown ? ' shown' : ''}" title="${esc(`${b.name}: ${b.blurb}`)}" aria-label="${esc(b.name)}${locked ? ' (locked)' : ''}">${b.icon}</button>`;
      };
      screen.innerHTML = `<div class="war-card war-menu">
        <button class="war-back" data-a="exit">← Games</button>
        <h1>⚔️ WAR ⚔️</h1>
        <p class="war-sub">Build your castle, buy gold extractors and lines of soldiers, and crush the red castles. Last castle standing wins!</p>
        <div class="war-rank"><b>🎖️ ${rankName(r)}</b><span>${save.wins} wins · ${save.games} wars</span><div class="war-xp"><i style="width:${pct}%"></i></div>
          <small>${r >= RANK_MAX ? 'Top rank!' : `${Math.floor(save.xp - cur)} / ${next - cur} XP to ${rankName(r + 1)}`}</small></div>
        <label class="war-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <div class="war-banners"><div><span>Banner</span>${bannerBtn(0)}</div>
          <div class="war-bannerrows">${Array.from({ length: BANNER_ROWS }, (_, row) => `<div><span>${row + 1}${['st', 'nd', 'rd'][row] ?? 'th'}</span>${BANNERS.map((b, i) => (b.row === row + 1 ? bannerBtn(i) : '')).join('')}</div>`).join('')}</div>
          <small>${shown.icon} <b>${shown.name}:</b> ${shown.blurb}${shown.rank > r ? ` 🔒 Get to ${rankName(shown.rank)} to unlock it.` : ''}</small></div>
        <div class="war-row"><button class="war-go" data-a="bots">Play bots<small>You vs 1 to 4 bots</small></button><button class="war-go blue" data-a="host">Host online<small>Friends join by QR code</small></button></div>
        <label class="war-check"><input type="checkbox" data-a="public" checked> Show my war in the online list</label>
        <form class="war-join"><input class="war-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="war-online"><div class="war-online-head"><b>Online wars</b><button data-a="refresh">↻</button></div><div class="war-online-list">Looking…</div></div>
        <p class="war-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="war-how"><summary>🏅 Medals (${save.ach.length}/${ACHIEVEMENTS.length})</summary>
          <div class="war-achs">${ACHIEVEMENTS.map((a) => `<div class="${save.ach.includes(a.key) ? 'got' : ''}"><span>${save.ach.includes(a.key) ? a.icon : '❔'}</span><b>${a.name}</b><small>${a.blurb}</small></div>`).join('')}</div>
        </details>
        <details class="war-how"><summary>How to play</summary>
          <p>⛏️ <b>Extractors</b> dig gold. Buy as many as you like (each one costs 1% more).</p>
          <p>⚔️ <b>Soldier lines</b>: each line sends out a soldier every few seconds, forever. Dwarves come fast, giants take a while. Upgrade a line to make soldiers faster and stronger. Soldiers wait at your flag and ⚔️ <b>charge</b> together; charge early, or hold them home to defend.</p>
          <p>🚩 <b>Raids</b>: pick a castle, pick which soldiers go and how many, and send them. Everyone else stays home.</p>
          <p>🏰 Grow your <b>castle</b> to unlock mages, 💚 menders, knights, assassins, giants and dragons, more tower spots, and stronger towers: crossbow → ballista → cannon → tesla coil → rail gun.</p>
          <p>🤴 You're the <b>hero</b>. ${touchMode ? 'Tap the ground to walk there' : 'WASD or arrows to walk, or click the ground'}. You fight whatever is near. Buy a horse, armor, a better sword and training. 📯 War cry (Q) makes your soldiers nearby stronger.</p>
          <p>Watch out for 💰 gold rushes, 🎁 treasure chests, ☄️ meteors and the 👹 Ogre King!</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.war-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.war-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.war-msg')!;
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
      screen.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); void doJoin(codeIn.value); });
      screen.onclick = async (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
        const a = b?.dataset.a;
        if (a === 'exit') onExit();
        else if (a === 'refresh') void refreshOnline();
        else if (a === 'banner') {
          // a locked one just says what it does and when you get it
          const i = Number(b!.dataset.n) || 0, top = screen.scrollTop, card = screen.querySelector('.war-card')!.scrollTop;
          if (BANNERS[i].rank <= rank()) { save.banner = i; store(); peek = -1; } else peek = i;
          showMenu();
          screen.scrollTop = top; screen.querySelector('.war-card')!.scrollTop = card;
        }
        else if (a === 'bots' && !busy) void startHost(name(), false, true);
        else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub); }
          catch (err) { busy = false; say(`Couldn't make a code (${(err as Error).message}). You can still play bots.`, true); }
        } else if (a === 'online') {
          const c = b?.dataset.code;
          if (c) void doJoin(c);
        }
      };
      void refreshOnline();
      const ticket = msg ? null : partyTicket(GAME_ID);
      if (ticket?.mode === 'join') void doJoin(ticket.code);
      else if (ticket?.mode === 'host') screen.querySelector<HTMLElement>('[data-a="host"]')!.click();
      else if (autoJoin && !msg) { const c = autoJoin; autoJoin = null; void doJoin(c); }
      else if (!msg && !autoTried && autoJoinOn()) {
        // Tim's setting on the game picker: auto-join an online war, or host one with bots.
        autoTried = true; busy = true;
        void autoJoinOrHost({
          list: listOnline,
          join: (c) => startFriend(c, name()),
          host: () => startHost(name(), true),
          max: MAX_PLAYERS,
          say: (t) => say(t),
          cancelled: () => !msgEl.isConnected,
        }).then((r) => { if (r === 'failed' && msgEl.isConnected) { busy = false; say('Couldn’t find or host a war online. Play bots instead!', true); } });
      }
    }

    async function refreshOnline() {
      const list = screen.querySelector<HTMLElement>('.war-online-list');
      if (!list) return;
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!screen.contains(list)) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-a="online" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players}/${MAX_PLAYERS} · ${esc(g.code)}</span></button>`).join('')
          : '<i>No wars online right now. Host one!</i>';
      } catch { list.innerHTML = '<i>Couldn’t load the online list.</i>'; }
    }

    // ---------- hosting ----------
    async function startHost(name: string, pub: boolean, offline = false) {
      if (!offline) hostLink = await hostRoom();
      host = new Host();
      const p = host.addHuman(name, save.banner);
      myId = p.id;
      host.addBot(); host.addBot();
      code = hostLink?.code ?? '';
      if (code) partyHosted(GAME_ID, code);
      host.onWarEnd = () => partyRoundOver(GAME_ID);
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, s) => {
          if (!host) return;
          const humans = host.humans().length;
          if (humans >= MAX_PLAYERS) { s({ t: 'full' }); return; }
          // a person takes a bot's seat in the lobby
          if (host.phase === 'lobby' && host.players.size >= MAX_PLAYERS) host.removeBot();
          const np = host.addHuman('Player');
          keyToId.set(key, np.id);
          sendTo.set(key, s);
          s({ t: 'you', id: np.id });
          s(host.details());
          toast(`${np.name === 'Player' ? 'Someone' : np.name} joined!`);
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null && host) { const pl = host.players.get(id); host.remove(id); if (pl) toast(`${pl.name} left.`); }
        });
        hl.onMessage((key, m) => {
          const id = keyToId.get(key);
          if (id == null || !host) return;
          if (m.t === 'mv') host.move(id, Number(m.x) / 100 || 0, Number(m.y) / 100 || 0);
          else if (m.t === 'go') host.goTo(id, Number(m.x), Number(m.y));
          else if (m.t === 'do') host.act(id, String(m.a), Number(m.n) || 0);
          else if (m.t === 'raid') host.raid(id, Number(m.to), Array.isArray(m.c) ? m.c : []);
          else if (m.t === 'hello') host.rename(id, String(m.name ?? ''), Number(m.banner) || 0);
        });
        if (pub) stopListing = listMe(code, `${name}'s war`, () => host?.humans().length ?? 1);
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
        if (m.t === 'you') { myId = m.id; gotId = true; link.send({ t: 'hello', name, banner: save.banner }); }
        else if (m.t === 'full') { leave(false); showMenu('That war is full.', true); }
        else onFromHost(m);
      });
      link.onClose(() => {
        if (!playing && !gotId) return;
        leave(false);
        showMenu(gotId ? 'The host left the war.' : 'That war is full.', true);
      });
      enterPlay();
    }

    function onFromHost(m: ToFriend) {
      if (m.t === 'd') applyDet(m);
      else if (m.t === 's') applySnap(m, m.fx ?? []);
    }

    function applyDet(d: Details) {
      const was = det;
      det = d;
      const p = me();
      if (p && det.n && p.alive) rot = Math.PI / 2 - baseAngle(p.slot, det.n);
      if (!was || was.seed !== d.seed) { follow = true; centerHome(true); }
      checkLiveAch();
    }

    function applySnap(s: Snap, fx: Fx[]) {
      const now = performance.now() / 1000;
      if (snap && !host) {
        prevU = new Map();
        for (let i = 0; i + 6 < snap.U.length; i += 7) prevU.set(snap.U[i], [snap.U[i + 3], snap.U[i + 4]]);
        prevH = new Map(snap.P.map((a) => [a[0], [a[5], a[6]] as [number, number]]));
        snapGap = Math.max(0.05, Math.min(0.3, now - snapAt));
      }
      snapAt = now;
      const prevPh = phase;
      snap = s; phase = s.ph;
      renderer.addFx(fx, myId, now, (x, y) => { const p = me(); if (!p || !det) return false; const b = basePos(p.slot, det.n); return Math.hypot(x - b.x, y - b.y) < 600; });
      for (const f of fx) if (f[0] === 'm' && (f[2] === -1 || f[2] === myId)) {
        if (f[1].startsWith('ach:')) unlock(f[1].slice(4)); else toast(f[1]);
      }
      if (prevPh !== phase) onPhase(prevPh);
    }

    function onPhase(prev: Phase) {
      overEl.hidden = true;
      if (phase === 'count') { renderer.clear(); big('3', 0.9); tone(440, 0.2); follow = true; }
      if (phase === 'war' && prev === 'count') { big('⚔️ WAR! ⚔️', 1.4); tone(880, 0.35, 'square'); panelKey = ''; if (takeBoost('cash')) send({ t: 'do', a: 'boost' }); }
      if (phase === 'end' && prev === 'war') warOver();
      if (phase === 'lobby') { lobbyKey = ''; panelKey = ''; }
    }

    // ---------- the end of a war ----------
    function warOver() {
      const p = me();
      if (!p || !det || !snap) return;
      if (p.watching) return;
      const won = snap.win === myId;
      const n = det.players.filter((q) => !q.watching).length;
      const bots = det.players.some((q) => q.bot);
      const diffMul = bots ? [0.7, 1, 1.4][det.set.diff] ?? 1 : 1.2;
      const place = won ? 1 : p.place || n;
      const xp = Math.round((60 + Math.min(p.kills, 600) * 0.8 + p.castles * 120 + (won ? 300 + 70 * (n - 2) : (n - place) * 50)) * diffMul);
      const before = rank();
      save = loadSave();
      save.xp += xp; save.games++;
      if (won) save.wins++;
      store();
      recordStat(GAME_ID, 'Wars played');
      roundOver(won, bots ? det.set.diff : 0);
      if (won) recordStat(GAME_ID, 'Wars won');
      if (p.kills) recordStat(GAME_ID, 'Soldiers defeated', p.kills);
      if (p.castles) recordStat(GAME_ID, 'Castles destroyed', p.castles);
      if (won) {
        unlock('first-win');
        if (n >= 5) unlock('win-4');
        if (bots && det.set.diff === 2) unlock('win-hard');
        if (snap.c < 480) unlock('quick');
      }
      const after = rank();
      const order = [...det.players].filter((q) => !q.watching).sort((a, b) => (a.id === snap!.win ? -1 : b.id === snap!.win ? 1 : (a.place || 99) - (b.place || 99)));
      overEl.hidden = false;
      overEl.innerHTML = `<div class="war-card war-end">
        <h2>${won ? '👑 Victory! 👑' : `Defeated · ${place}${['st', 'nd', 'rd'][place - 1] ?? 'th'} place`}</h2>
        <div class="war-places">${order.map((q, i) => `<div class="${q.id === myId ? 'me' : ''}"><b>${i + 1}.</b> ${EMBLEMS[q.emblem]} ${esc(q.name)}<span>💀 ${q.kills} · 🏰 ${q.castles}</span></div>`).join('')}</div>
        <p class="war-xpgain">+${xp} XP${after > before ? ` · <b>Rank up: ${rankName(after)}!</b>` : ''}</p>
        ${after > before && BANNERS.some((b) => b.rank > before && b.rank <= after) ? `<p>New banner unlocked: ${BANNERS.filter((b) => b.rank > before && b.rank <= after).map((b) => `${b.icon} ${b.name}`).join(', ')}</p>` : ''}
        <p class="war-wait">${host ? 'Back to the lobby soon…' : 'Waiting for the host…'}</p>
        <button class="war-go" data-a="close-over">OK</button></div>`;
      tone(won ? 660 : 220, 0.6);
      if (won) setTimeout(() => tone(880, 0.5), 250);
    }

    const achUnlocked = new Set<string>();
    function unlock(key: string) {
      save = loadSave();
      if (save.ach.includes(key) || achUnlocked.has(key)) return;
      achUnlocked.add(key);
      const a = ACHIEVEMENTS.find((x) => x.key === key);
      if (!a) return;
      save.ach.push(key); save.xp += 100; store();
      toast(`🏅 Medal: ${a.icon} ${a.name}! +100 XP`);
      tone(990, 0.25);
    }
    function checkLiveAch() {
      const p = me();
      if (!p || !p.alive || phase !== 'war') return;
      if (p.ext >= 20) unlock('ext-20');
      if (p.ext >= 50) unlock('ext-50');
      if (p.towers.includes(4)) unlock('rail');
      if (p.lines.some(([k]) => kindOf(UNITS[k]) === 'dragon')) unlock('dragon');
      if (p.heroLv[2] >= 5) unlock('griffin');
      if (p.lvl >= 5) unlock('citadel');
      if (p.kills >= 500) unlock('kills-500');
      if (p.lines.length >= 10) unlock('lines-10');
      if (p.lines.some(([, l]) => l >= LINE_MAX)) unlock('max-line');
      if (p.castles >= 1) unlock('castle');
    }

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'sine') {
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
    function toast(t: string) {
      if (!t) return;
      const d = document.createElement('div');
      d.className = 'war-toast';
      d.textContent = t;
      toastsEl.appendChild(d);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => d.classList.add('out'), 3600);
      setTimeout(() => d.remove(), 4200);
    }
    let bigUntil = 0;
    function big(t: string, secs: number) {
      bigEl.textContent = t; bigEl.hidden = false;
      bigEl.classList.remove('pop'); void bigEl.offsetWidth; bigEl.classList.add('pop');
      bigUntil = performance.now() / 1000 + secs;
    }

    let topKey = '', boardKey = '';
    function hud(now: number) {
      const s = meS(), p = me();
      if (phase === 'count' && snap) { bigEl.textContent = String(Math.max(1, Math.ceil(snap.l))); bigEl.hidden = false; }
      else if (now > bigUntil) bigEl.hidden = true;
      if (!snap || !det) return;
      const ev = snap.ev;
      const evText = ev ? (ev[0] === 'rush' ? `💰 Gold Rush ${ev[1]}s` : ev[0] === 'meteor' ? '☄️ Meteors!' : '') : '';
      const ot = snap.c > OVERTIME;
      const k1 = `${s?.gold}|${s?.inc}|${s?.hp}|${Math.floor(snap.c)}|${evText}|${phase}|${p?.lvl}|${p?.watching}|${s?.dead}`;
      if (k1 !== topKey) {
        topKey = k1;
        goldEl.innerHTML = s && p && !p.watching ? `<b>🪙 ${fmt(s.gold)}</b><small>+${s.inc.toFixed(1)}/s</small>` : '<b>👀 Watching</b>';
        midEl.innerHTML = phase === 'lobby' ? `<b>Lobby</b>${code ? ` · <span class="war-codetag">${code}</span>` : ''}`
          : `<span class="${ot ? 'ot' : ''}">⏱️ ${clock(snap.c)}${ot ? ' Overtime' : ''}</span>${evText ? `<span class="ev">${evText}</span>` : ''}${s && s.alive && s.dead ? `<span class="dead">🤴 back in ${s.dead}</span>` : ''}`;
      }
      // the scoreboard: tap a red castle to send your army there
      const k2 = phase + '|' + det.players.map((q) => { const a = snap!.P.find((x) => x[0] === q.id); return `${q.id}:${q.name}:${q.alive}:${a ? Math.round(a[3] / 50) : 0}:${q.lvl}:${q.target}`; }).join('|') + `|${p?.target}`;
      if (k2 !== boardKey) {
        boardKey = k2;
        boardEl.innerHTML = phase === 'lobby' ? '' : det.players.filter((q) => !q.watching).map((q) => {
          const a = snap!.P.find((x) => x[0] === q.id);
          const hp = a ? a[3] / q.max : 0;
          const mine = q.id === myId, col = renderer.color(q.id, myId, det);
          const tgt = p && p.target === q.id;
          return `<button class="${mine ? 'me' : ''} ${q.alive ? '' : 'out'} ${tgt ? 'tgt' : ''}" data-a="target" data-n="${q.id}" style="--c:${col}">
            <span>${EMBLEMS[q.emblem]} ${esc(q.name)}${q.bot ? ' 🤖' : ''}${tgt ? ' ⚔️' : ''}</span>
            <i><em style="width:${Math.max(0, Math.min(100, hp * 100))}%"></em></i></button>`;
        }).join('') + (p && p.alive ? `<button class="auto ${p.target < 0 ? 'tgt' : ''}" data-a="target" data-n="-1"><span>${p.target < 0 ? '⚔️ ' : ''}Attack: nearest</span></button>` : '');
      }
      if (s) {
        cryBtn.disabled = !s.alive || !!s.dead || s.cryCd > 0;
        cryBtn.querySelector('small')!.textContent = s.cryCd > 0 ? String(s.cryCd) : 'Q';
        chargeBtn.disabled = !s.alive;
        chargeBtn.querySelector('small')!.textContent = s.wave < 0 ? '🛡️' : String(s.wave);
      }
      lobbyPanel();
      buildPanel();
      raidPanel();
    }

    // ---------- the build panel ----------
    let panelKey = '';
    function buildPanel() {
      const p = me(), s = meS();
      const show = phase === 'war' && !!p && p.alive && !p.watching;
      panelEl.hidden = !show;
      if (!show || !p || !s || !det) return;
      for (const b of panelEl.querySelectorAll<HTMLElement>('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
      const key = `${tab}|${JSON.stringify([p.ext, p.drill, p.lines, p.towers, p.heroLv, p.lvl, p.banner, s.repairCd > 0, s.hp >= p.max, p.barracks, p.reinforced, p.smithW, p.smithA, p.hold, s.reinforceCd > 0])}`;
      if (key !== panelKey) {
        panelKey = key;
        const it = (a: string, n: number, icon: string, title: string, sub: string, cost: number | null, extra = '', locked = '') =>
          `<button class="war-item${locked ? ' locked' : ''}" data-a="${a}" data-n="${n}" ${cost != null ? `data-cost="${cost}"` : ''} ${locked || cost == null ? 'disabled' : ''}>
            <span class="ic">${icon}</span><span class="tx"><b>${title}</b><small>${sub}</small>${extra}</span>
            <span class="cost">${locked ? `🔒 ${locked}` : cost == null ? (a === 'reinforce' || a === 'repair' ? '⏳' : 'MAX') : `🪙 ${fmt(cost)}`}</span></button>`;
        let h = '';
        if (tab === 'gold') {
          const per = EXT_INCOME * drillMult(p.drill);
          h += it('ext', 0, '⛏️', `Extractor <em>×${p.ext}</em>`, `+${per.toFixed(1)} gold a second each`, extPrice(p.ext, p.banner));
          h += it('ext', 10, '⛏️', '10 extractors', `+${(per * 10).toFixed(1)} gold a second`, extPrice(p.ext, p.banner, 10));
          h += it('drill', 0, '🔩', `Better drills <em>${p.drill}/${DRILL_MAX}</em>`, `Every extractor digs 35% more`, p.drill < DRILL_MAX ? DRILL_COST[p.drill] : null);
          h += `<p class="war-note">Gold: ${s.inc.toFixed(1)} a second. Extractors pay for themselves in about ${Math.round(extCost(p.ext) / per)} seconds.</p>`;
        } else if (tab === 'army') {
          h += `<div class="war-armysize">🪖 Army <b class="war-armycount"></b></div><div class="war-armybar"><button data-a="charge">⚔️ Charge now</button><button data-a="hold" class="${p.hold ? 'on' : ''}">${p.hold ? '🛡️ Holding home' : '🛡️ Hold'}</button></div>`;
          h += '<div class="war-armybar"><button data-a="raid" class="war-wide">🚩 Send a raid…</button><button data-a="recall">🏠 Call raiders back</button></div>';
          h += `<p class="war-note">Soldiers wait at your flag and charge together ${p.hold ? 'when you press Charge' : 'every 22 seconds'}. Hold keeps them home to defend. A raid sends just the soldiers you pick to the castle you pick.</p>`;
          h += '<div class="war-sec">Buy a new line</div>';
          h += UNITS.map((d, k) => it('line', k, unitIcon(d), d.name, `Every ${Number(d.every.toFixed(2))}s · ${d.blurb}`, d.cost, '', d.castle > p.lvl ? `Castle ${d.castle}` : '')).join('');
          h += '<div class="war-sec">Make the whole army better</div>';
          h += it('smithW', 0, '⚒️', `Blacksmith: weapons <em>lv ${p.smithW}</em>`, `Every soldier hits ${Math.round(SMITH_STEP * 100)}% harder`, smithCost(p.smithW));
          h += it('smithA', 0, '🛡️', `Blacksmith: armor <em>lv ${p.smithA}</em>`, `New soldiers get ${Math.round(SMITH_STEP * 100)}% more health`, smithCost(p.smithA));
          h += it('barracks', 0, '🏠', `Barracks <em>${p.barracks}/${BARRACKS_MAX}</em>`, `Every line trains soldiers ${Math.round((1 / barracksSpeed(p.barracks) - 1) * 100)}% faster${p.barracks < BARRACKS_MAX ? ` → ${Math.round((1 / barracksSpeed(p.barracks + 1) - 1) * 100)}%` : ''}`, p.barracks < BARRACKS_MAX ? BARRACKS_COST[p.barracks] : null);
          h += it('reinforce', 0, '📣', 'Reinforcements', s.reinforceCd > 0 ? `Ready in ${s.reinforceCd}s` : `${REINFORCE_N} of your best soldiers, right now`, s.reinforceCd > 0 ? null : reinforceCost(p.reinforced));
          if (p.lines.length) {
            h += `<div class="war-sec">Your lines (${p.lines.length})</div>`;
            h += p.lines.map(([k, l], i) => {
              const d = UNITS[k];
              return it('lineup', i, unitIcon(d), `${d.name} line <em>${'★'.repeat(l)}${'☆'.repeat(LINE_MAX - l)}</em>`, `One every ${secs(d.every * LINE_SPEED[l - 1])}s${l < LINE_MAX ? ` → ${secs(d.every * LINE_SPEED[l])}s, +20% strength` : ''}`, l < LINE_MAX ? lineUpCost(k, l) : null);
            }).join('');
          }
        } else if (tab === 'castle') {
          h += it('castle', 0, '🏰', `${CASTLE_NAMES[p.lvl - 1]} <em>level ${p.lvl}</em>`, p.lvl < CASTLE_MAX ? `Grow to ${CASTLE_NAMES[p.lvl]}: more health, a tower spot, new soldiers` : 'As big as it gets!', p.lvl < CASTLE_MAX ? CASTLE_COST[p.lvl - 1] : null);
          h += it('repair', 0, '🔨', 'Repair', s.repairCd > 0 ? `Builders rest ${s.repairCd}s` : snap && snap.c > OVERTIME ? 'No repairs in Overtime' : s.hp >= p.max ? 'Your castle is in one piece' : 'Fix 30% of the castle', s.hp < p.max && s.repairCd <= 0 && !(snap && snap.c > OVERTIME) ? repairCost(p.lvl) : null);
          h += `<div class="war-sec">Towers (${p.towers.filter((t) => t >= 0).length}/${towerSlots(p.lvl)} spots)</div>`;
          h += p.towers.map((t, j) => {
            if (t < 0) return it('tower', j, '🏗️', `Spot ${j + 1}: build a ${TOWERS[0].name}`, TOWERS[0].blurb, TOWERS[0].cost);
            const cur = TOWERS[t], nx = TOWERS[t + 1];
            return it('towerup', j, cur.icon, `${cur.name}`, nx ? `Turn into a ${nx.name}: ${nx.blurb}` : 'The strongest tower!', nx ? nx.cost : null, '', nx && nx.castle > p.lvl ? `Castle ${nx.castle}` : '');
          }).join('');
        } else {
          const names = [SWORDS, ARMORS, MOUNTS.map((m) => m.name), ['Rookie', 'Trained', 'Skilled', 'Expert', 'Master', 'Legend']];
          h += HERO_STATS.map((st, i) => {
            const l = p.heroLv[i];
            const icon = i === 2 ? (MOUNTS[l].icon || '🥾') : st.icon;
            return it('hero', i, icon, `${names[i][l]} <em>${l}/${HERO_MAX}</em>`, l < HERO_MAX ? `${st.blurb} → ${names[i][l + 1]}` : 'Maxed!', l < HERO_MAX ? heroCost(i, l) : null);
          }).join('');
          h += `<p class="war-note">📯 <b>War cry</b> (Q): your soldiers near your hero hit 50% harder and move faster for 6 seconds. Every ${CRY_CD}s.</p>`;
        }
        const sc = bodyEl.scrollTop;
        bodyEl.innerHTML = h;
        bodyEl.scrollTop = sc;
      }
      for (const b of bodyEl.querySelectorAll<HTMLElement>('[data-cost]')) b.classList.toggle('poor', Number(b.dataset.cost) > s.gold);
      const ac = bodyEl.querySelector<HTMLElement>('.war-armycount');
      if (ac && snap) {
        let n = 0;
        for (let i = 2; i + 4 < snap.U.length; i += 7) if (snap.U[i] === myId) n += spaceOf(snap.U[i - 1], Math.max(1, Math.floor(snap.U[i + 4] / FLAGS)));
        ac.textContent = `${Math.ceil(n - 1e-6).toLocaleString()} / ${ARMY_MAX_TEXT}`;
      }
    }
    panelEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.tab) { tab = b.dataset.tab as Tab; panelKey = ''; panelEl.classList.remove('folded'); return; }
      if (b.dataset.a === 'fold') { panelEl.classList.toggle('folded'); return; }
      if (b.dataset.a === 'raid') { openRaid(); return; }
      if (b.dataset.a) send({ t: 'do', a: b.dataset.a, n: Number(b.dataset.n) || 0 });
    });

    // ---------- raids: pick a castle, pick soldiers, send them ----------
    let raidTo = -1, raidKey = '';
    const raidPick = new Map<number, number>();
    /** Soldiers you could send (everyone who isn't on a raid), by kind. */
    function raidHave() {
      const have = UNITS.map(() => 0);
      if (snap) for (let i = 0; i + 6 < snap.U.length; i += 7) if (snap.U[i + 2] === myId && !(snap.U[i + 6] & 8)) have[snap.U[i + 1]] += Math.max(1, Math.floor(snap.U[i + 6] / FLAGS));
      return have;
    }
    function openRaid() {
      const p = me();
      if (phase !== 'war' || !p?.alive || p.watching) return;
      raidPick.clear();
      raidTo = p.target;
      raidKey = '';
      raidEl.hidden = false;
      raidPanel();
    }
    function closeRaid() { raidEl.hidden = true; raidEl.innerHTML = ''; }
    function raidPanel() {
      if (raidEl.hidden) return;
      const p = me();
      if (phase !== 'war' || !det || !snap || !p?.alive) { closeRaid(); return; }
      const foes = det.players.filter((q) => q.id !== myId && q.alive && !q.watching);
      if (!foes.some((q) => q.id === raidTo)) raidTo = foes.length === 1 ? foes[0].id : -1;
      const have = raidHave(), kinds = UNITS.map((_, k) => k).filter((k) => have[k] > 0 || raidPick.has(k));
      const key = JSON.stringify([foes.map((q) => [q.id, q.name]), kinds]);
      if (key !== raidKey) {
        raidKey = key;
        const top = raidEl.querySelector('.war-raidrows')?.scrollTop ?? 0;
        raidEl.innerHTML = `<div class="war-card war-raidcard"><h2>🚩 Send a raid</h2>
          <div class="war-sec">Which castle?</div>
          <div class="war-foes">${foes.map((q) => `<button data-foe="${q.id}">${EMBLEMS[q.emblem]} ${esc(q.name)}<i><em></em></i></button>`).join('')}</div>
          <div class="war-sec">Who goes?</div>
          <div class="war-raidrows">${kinds.length ? kinds.map((k) => `<div class="war-raidrow" data-k="${k}"><span class="ic">${unitIcon(UNITS[k])}</span><b>${UNITS[k].name}</b><small></small>
            <button data-step="-1" aria-label="Fewer">−</button><input type="range" min="0" step="1" aria-label="How many ${UNITS[k].name}s"><button data-step="1" aria-label="More">+</button><button data-step="all">All</button></div>`).join('') : '<p>You have no soldiers yet. Buy a line first!</p>'}</div>
          <button class="war-go" data-raid="send"></button>
          <p class="war-note">Everyone else stays home on Hold. Raiders come back when that castle falls.</p>
          <button class="war-ghost" data-raid="close">Cancel</button></div>`;
        raidEl.querySelector('.war-raidrows')!.scrollTop = top;
      }
      for (const b of raidEl.querySelectorAll<HTMLElement>('[data-foe]')) {
        const id = Number(b.dataset.foe), a = snap.P.find((x) => x[0] === id), q = foes.find((x) => x.id === id);
        b.classList.toggle('on', id === raidTo);
        b.querySelector('em')!.style.width = `${a && q ? Math.max(0, Math.min(100, (a[3] / q.max) * 100)) : 0}%`;
      }
      let total = 0;
      for (const r of raidEl.querySelectorAll<HTMLElement>('.war-raidrow')) {
        const k = Number(r.dataset.k), n = Math.min(raidPick.get(k) ?? 0, have[k]), inp = r.querySelector('input')!;
        total += n;
        inp.max = String(have[k]); inp.value = String(n);
        r.querySelector('small')!.textContent = `${short(n)} of ${short(have[k])}`;
      }
      const go = raidEl.querySelector<HTMLButtonElement>('[data-raid="send"]')!, foe = foes.find((q) => q.id === raidTo);
      go.disabled = !total || !foe;
      go.textContent = !foe ? 'Pick a castle' : !total ? 'Pick some soldiers' : `Send ${short(total)} to raid ${foe.name}`;
    }
    raidEl.addEventListener('input', (e) => {
      const inp = e.target as HTMLInputElement, k = Number(inp.closest<HTMLElement>('.war-raidrow')?.dataset.k);
      raidPick.set(k, Number(inp.value));
      raidPanel();
    });
    raidEl.addEventListener('click', (e) => {
      if (e.target === raidEl) { closeRaid(); return; }
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.foe) raidTo = Number(b.dataset.foe);
      else if (b.dataset.step) {
        const k = Number(b.closest<HTMLElement>('.war-raidrow')!.dataset.k), have = raidHave()[k], now = Math.min(raidPick.get(k) ?? 0, have);
        // tiny dwarfs go by the pack
        raidPick.set(k, b.dataset.step === 'all' ? have : Math.max(0, Math.min(have, now + Number(b.dataset.step) * (UNITS[k].pack ?? 1))));
      } else if (b.dataset.raid === 'send') {
        const have = raidHave();
        send({ t: 'raid', to: raidTo, c: have.map((h, k) => Math.min(h, raidPick.get(k) ?? 0)) });
        closeRaid();
        return;
      } else if (b.dataset.raid === 'close') { closeRaid(); return; }
      raidPanel();
    });

    // ---------- the lobby ----------
    let lobbyKey = '';
    function lobbyPanel() {
      if (phase !== 'lobby' || !det) { if (lobbyEl.innerHTML) { lobbyEl.innerHTML = ''; lobbyKey = ''; } return; }
      const key = JSON.stringify([det.players.map((p) => [p.id, p.name, p.bot, p.banner]), det.set, code]);
      if (key === lobbyKey) return;
      lobbyKey = key;
      const n = det.players.length, bots = det.players.filter((p) => p.bot).length;
      lobbyEl.innerHTML = `<div class="war-card war-lobbycard">
        <h2>⚔️ Get ready for war</h2>
        <div class="war-players">${det.players.map((p) => `<div class="${p.id === myId ? 'me' : ''}"><span>${EMBLEMS[p.emblem]}</span><b>${esc(p.name)}${p.id === myId ? ' (you)' : ''}</b><small>${p.bot ? `🤖 ${DIFFS[p.diff].name}` : `${BANNERS[p.banner]?.icon ?? ''} ${BANNERS[p.banner]?.name ?? ''}`}</small></div>`).join('')}</div>
        ${host ? `<div class="war-set">
          <div><span>Bots</span><button data-a="bot-">−</button><b>${bots}</b><button data-a="bot+" ${n >= MAX_PLAYERS ? 'disabled' : ''}>+</button></div>
          <div><span>Bots are</span><button data-a="diff-">−</button><b>${DIFFS[det.set.diff].name}</b><button data-a="diff+">+</button></div>
          <div><span>Map</span><button data-a="map-">−</button><b>${det.set.theme < 0 ? '🎲 Random' : THEMES[det.set.theme].name}</b><button data-a="map+">+</button></div>
        </div>
        <p class="war-note">${code ? `Friends join with the code <b>${code}</b> (📱 for a QR code). They take a bot’s place.` : 'Just you and bots.'} 1 to 4 opponents.</p>
        <button class="war-go" data-a="start" ${n >= 2 ? '' : 'disabled'}>${n >= 2 ? `Start the war! (${n - 1} opponent${n > 2 ? 's' : ''})` : 'Add a bot or wait for a friend'}</button>`
        : '<p class="war-note">Waiting for the host to start the war…</p>'}
      </div>`;
    }

    // ---------- invite ----------
    async function showInvite() {
      if (!code) { toast('This war is just you and bots, so there is no code.'); return; }
      const url = `${location.origin}${location.pathname}?war=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="war-card"><h2>Join my war!</h2>
        <p>Scan this with a phone camera:</p><img class="war-qr" alt="QR code to join">
        <p>Or open War and type the code:</p><div class="war-bigcode">${code}</div>
        <p class="war-link">${esc(url)}</p>
        <button class="war-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.war-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.war-qr')?.remove(); }
    }

    play.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      const a = b?.dataset.a;
      if (!a || b!.closest('.war-panel')) return;
      if (a === 'raid') { openRaid(); return; }
      if (a === 'invite') void showInvite();
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'close-over') overEl.hidden = true;
      else if (a === 'menu') pauseEl.hidden = false;
      else if (a === 'resume') pauseEl.hidden = true;
      else if (a === 'leave') { leave(true); showMenu(); }
      else if (a === 'cry') send({ t: 'do', a: 'cry' });
      else if (a === 'charge') send({ t: 'do', a: 'charge' });
      else if (a === 'home') { follow = false; centerHome(false); }
      else if (a === 'follow') follow = true;
      else if (a === 'zin') zoomMul = Math.min(2.2, zoomMul * 1.25);
      else if (a === 'zout') zoomMul = Math.max(0.35, zoomMul / 1.25);
      else if (a === 'target') {
        const n = Number(b!.dataset.n);
        if (n === myId) { follow = false; centerHome(false); }
        else send({ t: 'do', a: 'target', n });
      } else if (host) {
        if (a === 'bot+') host.addBot();
        else if (a === 'bot-') host.removeBot();
        else if (a === 'diff+' || a === 'diff-') host.setDiff(host.set.diff + (a === 'diff+' ? 1 : -1));
        else if (a === 'map+' || a === 'map-') host.setTheme(host.set.theme + (a === 'map+' ? 1 : -1));
        else if (a === 'start') host.start();
      }
    });

    // ---------- camera ----------
    const rotPt = (x: number, y: number) => ({ x: x * Math.cos(rot) - y * Math.sin(rot), y: x * Math.sin(rot) + y * Math.cos(rot) });
    function centerHome(snapNow: boolean) {
      const p = me();
      if (!p || !det) return;
      const b = basePos(p.slot, det.n);
      // a little in front of the castle, so you see what's coming
      const t = rotPt(b.x * 0.82, b.y * 0.82);
      camTarget = t;
      if (snapNow) { cam.x = t.x; cam.y = t.y; }
    }
    let camTarget: { x: number; y: number } | null = null;
    function screenToWorld(sx: number, sy: number) {
      const rx = (sx - canvas.clientWidth / 2) / cam.z + cam.x, ry = (sy - canvas.clientHeight / 2) / cam.z + cam.y;
      return { x: rx * Math.cos(rot) + ry * Math.sin(rot), y: -rx * Math.sin(rot) + ry * Math.cos(rot) };
    }

    // ---------- input ----------
    const keys = new Set<string>();
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const onKey = (e: KeyboardEvent) => {
      if (!playing || typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (k === 'escape') { if (!raidEl.hidden) closeRaid(); else if (!inviteEl.hidden) inviteEl.hidden = true; else pauseEl.hidden = !pauseEl.hidden; return; }
        if (!keys.has(k)) {
          if (k === 'q') send({ t: 'do', a: 'cry' });
          else if (k === 'c' && phase === 'war') send({ t: 'do', a: 'charge' });
          else if (k === 'r') { if (raidEl.hidden) openRaid(); else closeRaid(); }
          else if (k === ' ') follow = true;
          else if (k === 'h') { follow = false; centerHome(false); }
          else if (k === '1') { tab = 'gold'; panelKey = ''; }
          else if (k === '2') { tab = 'army'; panelKey = ''; }
          else if (k === '3') { tab = 'castle'; panelKey = ''; }
          else if (k === '4') { tab = 'hero'; panelKey = ''; }
          else if (k === 'e' && phase === 'war') send({ t: 'do', a: 'ext' });
          else if (k === '=' || k === '+') zoomMul = Math.min(2.2, zoomMul * 1.2);
          else if (k === '-') zoomMul = Math.max(0.35, zoomMul / 1.2);
        }
        keys.add(k);
        if (k.startsWith('arrow') || k === ' ') e.preventDefault();
      } else keys.delete(k);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => keys.clear();
    window.addEventListener('blur', onBlur);

    // tap/click: walk there. Drag: look around. Two fingers: zoom.
    const ptrs = new Map<number, { x: number; y: number; sx: number; sy: number }>();
    let dragged = false, pinch = 0;
    canvas.addEventListener('pointerdown', (e) => {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
      canvas.setPointerCapture?.(e.pointerId);
      dragged = false;
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) zoomMul = Math.max(0.35, Math.min(2.2, zoomMul * (d / pinch)));
        pinch = d; dragged = true;
        return;
      }
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 10) dragged = true;
      if (dragged) { follow = false; camTarget = null; cam.x -= dx / cam.z; cam.y -= dy / cam.z; }
    });
    const onUp = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId);
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = 0;
      if (!p || dragged || !playing || phase !== 'war') return;
      const r = canvas.getBoundingClientRect();
      // the minimap: look there
      const mm = miniBox();
      if (Math.hypot(e.clientX - r.left - mm.x, e.clientY - r.top - mm.y) < mm.r) return;
      const w = screenToWorld(e.clientX - r.left, e.clientY - r.top);
      goal = { x: w.x, y: w.y, t: performance.now() / 1000 };
      follow = true;
      send({ t: 'go', x: Math.round(w.x), y: Math.round(w.y) });
    };
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = 0; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomMul = Math.max(0.35, Math.min(2.2, zoomMul * (e.deltaY > 0 ? 0.9 : 1.1))); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    let lastMv = '', lastMvAt = 0;
    function steer(now: number) {
      if (!pauseEl.hidden || !inviteEl.hidden || !raidEl.hidden) { keys.clear(); }
      const h = (...ks: string[]) => ks.some((k) => keys.has(k));
      let sx = (h('d', 'arrowright') ? 1 : 0) - (h('a', 'arrowleft') ? 1 : 0), sy = (h('s', 'arrowdown') ? 1 : 0) - (h('w', 'arrowup') ? 1 : 0);
      const l = Math.hypot(sx, sy) || 1;
      sx /= l; sy /= l;
      // keys move on the screen, which is turned: turn it back to the map
      const wx = sx * Math.cos(rot) + sy * Math.sin(rot), wy = -sx * Math.sin(rot) + sy * Math.cos(rot);
      const m = `${Math.round(wx * 100)},${Math.round(wy * 100)}`;
      if (m !== lastMv || (m !== '0,0' && now - lastMvAt > 0.5)) {
        if (m !== '0,0') follow = true;
        lastMv = m; lastMvAt = now;
        send({ t: 'mv', x: Math.round(wx * 100), y: Math.round(wy * 100) }, true);
      }
    }

    // ---------- play ----------
    function enterPlay() {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      pauseEl.hidden = true; inviteEl.hidden = true; overEl.hidden = true; closeRaid();
      phase = 'lobby'; det = null; snap = null; detStr = ''; lastDet = 0; topKey = ''; boardKey = ''; lobbyKey = ''; panelKey = '';
      renderer.clear();
      if (host && code) setTimeout(() => void showInvite(), 300);
    }

    function leave(byMe: boolean) {
      playing = false;
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null;
      host = null;
      keyToId.clear(); sendTo.clear();
      code = ''; myId = -1; det = null; snap = null;
      lobbyEl.innerHTML = ''; boardEl.innerHTML = ''; bodyEl.innerHTML = '';
    }

    const miniBox = () => {
      const W = canvas.clientWidth, r = Math.min(78, Math.max(48, W * 0.09));
      return { x: W - r - 10, y: r + 60, r };
    };

    let lastFrame = performance.now() / 1000, lastBroadcast = 0, lastDet = 0, detStr = '', raf = 0;
    let pendingFx: Fx[] = [];
    // bots at war behind the menu
    let demo: Host | null = null, demoRot = 0;
    const demoR = new Renderer();

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = performance.now() / 1000;
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }

      if (host) {
        if (phase === 'war') steer(t);
        host.tick(dt);
        const s = host.snapshot();
        const fx = host.takeFx();
        if (t - lastDet > 0.25) {
          lastDet = t;
          const d = host.details(), str = JSON.stringify(d);
          if (str !== detStr) { detStr = str; applyDet(d); for (const snd of sendTo.values()) snd(d); }
        }
        applySnap(s, fx);
        if (sendTo.size) {
          pendingFx.push(...fx);
          if (t - lastBroadcast > 0.1) {
            lastBroadcast = t;
            const out = { ...s, fx: pendingFx.length > 160 ? pendingFx.filter((f) => f[0] !== 'a' && f[0] !== 'd').slice(-160) : pendingFx };
            pendingFx = [];
            for (const snd of sendTo.values()) snd(out, true);
          }
        } else pendingFx = [];
      } else if (friend && phase === 'war') steer(t);

      play.dataset.ph = phase;
      if (!playing || phase === 'lobby') {
        if (!demo || demo.phase === 'lobby') {
          demo = new Host();
          for (let i = 0; i < 4; i++) demo.addBot();
          demo.setDiff(2);
          demo.start();
          demo.tick(3.1);
          // skip ahead so there's a fight to see
          for (let i = 0; i < 50 * 20; i++) demo.tick(1 / 20);
        }
        demo.tick(dt * 1.5);
        const s = demo.snapshot(), d = demo.details();
        demoR.addFx(demo.takeFx().filter((f) => f[0] !== '$' && f[0] !== 'm'), -1, t, () => false);
        demoRot += dt * 0.03;
        const z = Math.min(W, H) / 1500;
        demoR.draw(ctx, W, H, dpr, viewFrom(d, s, -1, { x: 0, y: 0, z }, demoRot, t, 1));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(10,15,30,.35)'; ctx.fillRect(0, 0, W, H);
        if (playing) hud(t);
        return;
      }
      demo = null;

      if (!det || !snap) { hud(t); return; }
      // the camera follows your hero (or looks at home when it's down)
      const ms = meS();
      const baseZ = Math.max(0.45, Math.min(1.25, Math.min(W, H) / 820));
      cam.z += (baseZ * zoomMul - cam.z) * Math.min(1, dt * 8);
      const f = host ? 1 : Math.min(1, (t - snapAt) / snapGap);
      if (follow && ms && !ms.dead && ms.alive) {
        const ph = prevH.get(myId);
        const hx = ph ? ph[0] + (ms.hx - ph[0]) * f : ms.hx, hy = ph ? ph[1] + (ms.hy - ph[1]) * f : ms.hy;
        camTarget = rotPt(hx, hy - 0);
      } else if (follow && ms && ms.alive) { const p = me(); if (p) { const b = basePos(p.slot, det.n); camTarget = rotPt(b.x * 0.85, b.y * 0.85); } }
      // keep what you follow above the shop panel
      const lift = follow && phase === 'war' && !panelEl.hidden ? panelEl.offsetHeight * 0.45 / cam.z : 0;
      if (camTarget) { const k = Math.min(1, dt * 6); cam.x += (camTarget.x - cam.x) * k; cam.y += (camTarget.y + lift - cam.y) * k; }
      const v = viewFrom(det, snap, myId, cam, rot, t, f);
      v.goal = goal;
      renderer.draw(ctx, W, H, dpr, v);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      { const mm = miniBox(); renderer.minimap(ctx, mm.x, mm.y, mm.r, v, W, H); }
      hud(t);
    }

    /** Turns a snapshot into what to draw, sliding things between the last two snapshots. */
    function viewFrom(d: Details, s: Snap, who: number, c: Cam, r: number, time: number, f: number): View {
      const units: UnitV[] = [];
      for (let i = 0; i + 6 < s.U.length; i += 7) {
        const id = s.U[i], pv = f < 1 && who === myId ? prevU.get(id) : undefined;
        let x = s.U[i + 3], y = s.U[i + 4];
        if (pv && Math.abs(pv[0] - x) < 80 && Math.abs(pv[1] - y) < 80) { x = pv[0] + (x - pv[0]) * f; y = pv[1] + (y - pv[1]) * f; }
        units.push({ id, k: s.U[i + 1], owner: s.U[i + 2], x, y, hp: s.U[i + 5], flags: s.U[i + 6] });
      }
      const heroes: HeroV[] = s.P.map((a) => {
        const p = unpackP(a);
        let x = p.hx, y = p.hy;
        const pv = f < 1 && who === myId ? prevH.get(p.id) : undefined;
        if (pv && Math.hypot(pv[0] - x, pv[1] - y) < 120) { x = pv[0] + (x - pv[0]) * f; y = pv[1] + (y - pv[1]) * f; }
        return { owner: p.id, x, y, hp: p.hhp, dead: p.alive ? p.dead || (p.hhp <= 0 ? 1 : 0) : 1, cry: p.cry, face: p.face, atk: p.atk, sick: p.sick };
      });
      return { det: d, me: who, time, cam: c, rot: r, units, heroes, tw: s.TW, boss: s.bo, chest: s.ch, goal: null };
    }

    raf = requestAnimationFrame(frame);
    showMenu();
    // for testing on a computer: fast-forward the war from the console
    if (import.meta.env.DEV) (window as unknown as { __war: unknown }).__war = { host: () => host, myId: () => myId };

    return () => {
      cancelAnimationFrame(raf);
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

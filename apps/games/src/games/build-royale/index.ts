// Build Royale, from Tim's ask: a battle royale with all the guns and weapons, where you press 1, 2, 3, 4 or 5 (or
// click the slot) to switch to what's in it. Z, X, C, V and B build a wall, floor, ramp, cone or healing base, F edits a piece, G is the
// pickaxe, and jumping at a ledge climbs onto it. Shift sprints; Ctrl
// slides if you're sprinting and crouches if you aren't. Everyone starts on a surfboard, a
// huge wave throws them over one big island, and they float down, find weapons and fight until one is left. You play as your own My Character.
//
// Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), a lobby otherwise, codes and
// QR links, Party tickets, Shift+click to host. Bots fill the empty places.
import './style.css';
import QRCode from 'qrcode';
import { Color } from 'three';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import { takeBoost } from '../../hub/boosts';
import {
  AMMO_BOX, AMMO_MAX, HP_MAX, Host, LOOT, LS, MAX_PLAYERS, PLAYER_SPEED, PS, PICK_SLOT, BS, RARITY, SHIELD_MAX, SKILLS, SLOTS, START_SECS, WEAPONS, LEVEL, LEVELS, TEAM, BOSS_HP, CLOG_SECS, HUNT_BOTS, FRIEND_FAR, ASK_SECS, FS, REVIVE_SECS, REVIVE_REACH,
  clogs, maxHp, grounded, reloadTime, ringAt, wid, spare, type Item, type Level, type Phase, type Skill, type ToFriend, type ToHost, type Tsunami,
} from './sim';
import { FULL, KIND, MATS_START, PIECES, REACH, TILE, aim, baseAt, cellAt, costOf, gridAt, inBase, swipe, type Piece, type Spec } from './builds';
import { FLING_UP, GLIDE_AT, JUMP, LOW, LOW_H, MODE, SKY_FAST, SKY_SPEED, SLIDE_V, SURF_WIDE, chute, fall, island, isLow, ledgeAhead, slide as slideOn, step, surfOff, surfer, fly, type Body, type Slide, type Surf } from './world';
import { View, type ShownP } from './render';
import { landColor } from './models';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { sound } from './audio';

const GAME_ID = 'build-royale', TITLE = 'Build Royale';
const NAME_KEY = 'build-royale-name', FILL_KEY = 'build-royale-fill', SKILL_KEY = 'build-royale-skill', AIMBOT_KEY = 'build-royale-aimbot', LEVEL_KEY = 'build-royale-level', CONFIRM_KEY = 'build-royale-auto-confirm', HUNT_KEY = 'build-royale-hunt-best';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SOUNDS: Record<string, string> = { fists: 'swing', sword: 'swing', hammer: 'swing', smg: 'smg', rifle: 'gun', triple: 'gun', revolver: 'sniper', autoshot: 'shotgun', scout: 'pistol', minigun: 'smg', crossbow: 'twang', bouncer: 'thump', clogger: 'plop', bomb: 'swing', zap: 'laser' };
const soundOf = (w: number) => { const id = WEAPONS[w]?.id ?? 'fists'; return SOUNDS[id] ?? id; };
/** Little drawings of the five pieces, the edit tool and the pickaxe. */
const ICONS = [
  '<rect x="4" y="5" width="18" height="16"/><path d="M4 10h18M4 16h18M13 5v5M8 10v6M17 10v6M13 16v5"/>', '<path d="M2 15l11-6 11 6-11 6z"/><path d="M7.500 12l11 6"/>', '<path d="M3 21h20V6z"/>', '<path d="M13 5l10 14-10 3L3 19z"/><path d="M13 5v17"/>', '<path fill="#3fd06a" d="M10 3h6v7h7v6h-7v7h-6v-7H3v-6h7z"/>',
].map((p) => `<svg viewBox="0 0 26 26" fill="#e6c98e" stroke="#fff" stroke-width="1.600" stroke-linejoin="round">${p}</svg>`);
const PICK = wid('pickaxe'), ZAP = wid('zap');
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="ri">
      <canvas class="ri-canvas"></canvas>
      <div class="ri-hurt"></div>
      <div class="ri-hud" hidden>
        <div class="ri-box ri-top"></div>
        <div class="ri-side"><canvas class="ri-mini" width="336" height="336"></canvas><div class="ri-box ri-count"></div>
          <div class="ri-btns"><button data-a="map" title="Map">🗺️</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div><div class="ri-feed"></div></div>
        <div class="ri-life">${[['sh', '<path d="M12 2l9 3v7c0 5.200-3.800 8.600-9 10.500C6.800 20.600 3 17.200 3 12V5z"/><path class="hi" d="M12 5l-6 2v5c0 1.200.2 2.200.7 3.200z"/>'], ['hp', '<path d="M12 21.500C5 16.500 2 13 2 8.700 2 5.400 4.500 3 7.400 3 9.300 3 11 4 12 5.700 13 4 14.700 3 16.600 3 19.500 3 22 5.400 22 8.700c0 4.300-3 7.800-10 12.800z"/><path class="hi" d="M7.300 5.500c-1.700 0-3 1.400-3 3.200 0 .8.2 1.500.5 2.200 1-2.300 2.200-3.800 4.200-4.900-.5-.3-1-.5-1.700-.5z"/>']].map(([k, p]) => `<div class="ri-bar ${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg><div class="ri-track"><s></s><i></i><u></u></div><b></b></div>`).join('')}</div>
        <div class="ri-cross"><u></u><u></u><u></u><u></u></div><div class="ri-mark"></div>
        <div class="ri-toasts"></div>
        <div class="ri-banner" hidden></div>
        <div class="ri-clog" hidden>🪠 CLOGGED!<small>Don’t shoot, it hits you! <b></b></small></div>
        <div class="ri-out" hidden></div>
        <div class="ri-busy" hidden><b></b><div><i></i></div></div>
        <div class="ri-prompt" hidden></div>
        <div class="ri-ask" hidden></div>
        <div class="ri-ammo ri-box"></div>
        <div class="ri-touch"><div class="ri-stick"><i></i></div><button class="ri-tjump">⤒</button><button class="ri-tlow" title="Slide or crouch">🧎</button><button class="ri-tuse">✋</button><button class="ri-trel">🔄</button><button class="ri-tzoom">🔍</button><button class="ri-tatk">💥</button></div>
        <div class="ri-build"></div>
        <div class="ri-slots"></div>
        <div class="ri-bagtip" hidden>Click a slot to use it · drag it onto another to swap them, or out to drop it · Tab closes</div>
        <div class="ri-dragged" hidden></div>
        <div class="ri-hint"></div>
      </div>
      <div class="ri-map" hidden><canvas width="1000" height="1000"></canvas></div>
      <div class="ri-pop ri-invite" hidden></div>
      <div class="ri-pop ri-menu" hidden></div>
      <div class="ri-screen"><div class="ri-card"><h1>BUILD ROYALE</h1><p class="ri-spin">Building the island…</p></div></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.ri')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.ri-canvas'), mini = $<HTMLCanvasElement>('.ri-mini');
    const hud = $('.ri-hud'), screen = $('.ri-screen'), topEl = $('.ri-top'), countEl = $('.ri-count'), feedEl = $('.ri-feed'), lifeEl = $('.ri-life');
    const toastsEl = $('.ri-toasts'), bannerEl = $('.ri-banner'), outEl = $('.ri-out'), slotsEl = $('.ri-slots'), buildEl = $('.ri-build'), hintEl = $('.ri-hint'), hurtEl = $('.ri-hurt');
    const promptEl = $('.ri-prompt'), ammoEl = $('.ri-ammo'), inviteEl = $('.ri-invite'), menuEl = $('.ri-menu'), crossEl = $('.ri-cross'), markEl = $('.ri-mark'), busyEl = $('.ri-busy'), clogEl = $('.ri-clog'), mapEl = $('.ri-map'), bagTip = $('.ri-bagtip'), dragEl = $('.ri-dragged');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    let world = island();
    const view = new View(canvas, touchMode);
    let alive = true;
    /** Hunt has its own, bigger island. */
    function useWorld(big: boolean) { const w = island(big); if (w !== world) { world = w; view.setWorld(w); } }
    /** Gets Hunt's island ready while everyone is in the lobby, so the round starts without a wait. */
    let readying = 0;
    function readyHunt() { readying ||= window.setTimeout(() => { if (alive) { const w = island(true); view.prepare(w); paintMap(w); } }, 250); }

    // ---------- session ----------
    let host: Host | null = null, hostLink: HostLink | null = null, friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    let hostTimer = 0, snapTimer = 0;
    const keyToId = new Map<number, number>();
    const idToSend = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '', myId = -1;

    // ---------- what this screen knows ----------
    const roster = new Map<number, { name: string; look: Character; bot: boolean; team: number }>();
    const loot = new Map<number, number[]>();
    let others: number[] = [], pr: number[] = [];
    const openChests = new Set<number>();
    let phase: Phase = 'start', endAt = 0, round = 0, tsunami: Tsunami = [], surf: Surf = [0, 0, 0, 1, 0], aliveN = 0, winner = '', level: Level = LEVEL.royale;
    /** Until when each clogged gun is clogged, and whether you've been knocked out this round. */
    const clogged = new Map<number, number>();
    let wasOut = false;
    /** Hunt: when you started (this screen's clock), how long you lasted, your longest ever, who wants to be friends, and who not to ask again yet. */
    let huntFrom = 0, huntSecs = 0, huntBest = Number(localStorage.getItem(HUNT_KEY)) || 0;
    let asks: { id: number; until: number }[] = [];
    const askedUntil = new Map<number, number>();
    const hunting = () => level === LEVEL.hunt;
    const askEl = $('.ri-ask');
    const teamOf = (id: number) => roster.get(id)?.team ?? TEAM.none;
    const isMate = (id: number) => id !== myId && teamOf(id) > 0 && teamOf(id) === teamOf(myId);
    let slots: (Item | null)[] = Array(SLOTS).fill(null), ammo = 0, kills = 0, mats = MATS_START;
    /** What you're building (-1: nothing), and the piece you're cutting squares out of. */
    let building = -1, editing: { id: number; m: number; over: number; cut: boolean; at: [number, number] | null; from: [number, number] | null; changed: boolean } | null = null, gunSlot = 0, placeAt = 0, lastPlaced = '';
    let myHp = HP_MAX, myShield = 0, myDead = 0, watchId = -1;
    let drops: { x: number; z: number; until: number }[] = [];
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));

    let body: Body = { x: 0, y: 0, z: 0, vy: 0, ground: false }, mode: number = MODE.surf;
    /** On the wave: meters along it, how fast you're sliding, and a hop (height and speed). */
    let off = 0, slide = 0, hop = 0, hopV = 0;
    let yaw = 0, pitch = -0.1, slot: number = PICK_SLOT, cdUntil = 0, swing = 0, zoom = false, slowUntil = 0, lastPlace = '';
    let busy: { kind: 'reload' | 'heal' | 'revive'; slot: number; from: number; until: number } | null = null;
    let kbx = 0, kbz = 0, bag = false;
    /** Everyone who can still be revived, who you're reviving, and until when to ignore old news that you're out. */
    const fallen = new Map<number, { x: number; y: number; z: number; until: number; by: number }>();
    let reviving = -1, backUntil = 0;
    const nameOf = (id: number) => roster.get(id)?.name ?? 'your friend';
    /** Crouching or sliding, and how far the camera has come down with you. */
    let low: number = LOW.stand, sliding: (Slide & { /** It started in the air, so it keeps going without Ctrl. */ free?: boolean; /** Space is still down from the jump. */ held?: boolean }) | null = null, dip = 0, touchLow = false, seenY = 0;
    /** You left the ground sprinting, and pressed Ctrl before you landed: you'll land in a slide. */
    let airRun = false, slideNext = false, lowFresh = false;

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Islander ${Math.floor(Math.random() * 900 + 100)}`;
    const num = (k: string, d: number, lo: number, hi: number) => { const v = Number(localStorage.getItem(k) ?? d); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    let fill = num(FILL_KEY, 24, 2, 32), skill = num(SKILL_KEY, 1, 0, 2) as Skill, aimbot = false;
    /** Out of the round: on a cloud, or watching someone instead. */
    let watching = false, wasDead = false, aloft = false;
    const flying = () => !!myDead && !watching;
    const held = () => WEAPONS[myDead ? ZAP : slot === PICK_SLOT || building >= 0 || editing ? PICK : slots[slot]?.w ?? 0];
    /** Edits finish by themselves when you let go, instead of with F. */
    let autoConfirm = localStorage.getItem(CONFIRM_KEY) !== '0';

    const faceIsland = () => { yaw = surfer(surf, 0, 0).yaw; pitch = -0.22; };

    let outTimer = 0;
    const cloudKeys = touchMode ? 'Fly your cloud and zap people with 💥' : 'W A S D fly · Space up · Ctrl down · Shift faster · Click to zap';
    function drawOut() { const b = outEl.querySelector('[data-a="watch"]'); if (b) b.textContent = `${watching ? '☁️ Back to my cloud' : '👀 Watch someone'}${touchMode ? '' : ' (E)'}`; }
    function toggleWatch() { watching = !watching; if (watching) { watchId = -1; nextWatch(); } drawOut(); }

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': {
          const was = phase, wasRound = round;
          level = m.level;
          phase = m.phase; endAt = m.endAt; tsunami = m.tsunami; surf = m.surf; aliveN = m.alive; winner = m.winner; round = m.round; aimbot = !!m.aimbot;
          useWorld(hunting() && phase !== 'lobby');
          if (round !== wasRound || (phase === 'fight' && was === 'start')) huntFrom = now();
          if (round !== wasRound) { asks = []; askedUntil.clear(); huntSecs = 0; kills = 0; wasOut = false; clogged.clear(); clogEl.hidden = true; watchId = -1; watching = false; outEl.hidden = true; drops = []; busy = null; slot = PICK_SLOT; building = -1; editing = null; lastPlace = ''; if (mode === MODE.surf) faceIsland(); if (phase === 'start') { if (teamOf(myId) === TEAM.boss) { slot = gunSlot = 0; banner('👑 YOU’RE THE POWERFUL ONE!', `It’s you against 9! You have ${BOSS_HP} health and 5 weapons. Knock them all out.`, 7); sound('win'); } else if (teamOf(myId)) banner('⚔️ 9 vs 1!', `Team up against 👑 ${bossName()}, who has ${BOSS_HP} health and 5 weapons. Your team has green names.`, 7); else if (hunting()) banner('🏹 HUNT!', `Survive as long as you can and knock out as many as you can. There are always ${HUNT_BOTS} bots. Aim at someone and press ${touchMode ? '✋' : 'E'} to be friends.`, 7); else banner('🏄 Surf’s up!', 'A huge wave is coming to throw you over the island. Find weapons, build walls and ramps, and be the last one standing!', 5); } }
          if (phase === 'start' && round !== wasRound) for (const b of ['ammo', 'shield', 'heal', 'mats']) if (takeBoost(b)) send({ t: 'boost', b });
          if (phase === 'fight' && was === 'start' && round === wasRound) { banner('🌊 WHOOSH!', touchMode ? 'Drag to steer your parachute · tap ⤒ to drop, tap again to open it' : 'W A S D steers your parachute · Space lets go to drop, Space again opens it', 5); sound('wave'); sound('go'); }
          sync();
          break;
        }
        case 'roster':
          roster.clear();
          for (const [id, name, look, bot, team] of m.ps) roster.set(id, { name, look, bot: !!bot, team });
          asks = asks.filter((a) => roster.has(a.id) && !isMate(a.id));
          if (phase === 'lobby') sync();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : clockOffset * 0.9 + Math.max(off, clockOffset - 0.2) * 0.1;
          others = m.ps; pr = m.pr;
          for (let i = 0; i < m.ps.length; i += PS) {
            if (m.ps[i] !== myId) continue;
            const hp = m.ps[i + 6], sh = m.ps[i + 7];
            if (hp + sh < myHp + myShield && !myDead) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 60); }
            myHp = hp; myShield = sh; myDead = now() < backUntil ? 0 : m.ps[i + 11];
          }
          break;
        }
        case 'loot':
          if (m.all) { loot.clear(); view.clearLoot(); }
          for (let i = 0; i < m.ls.length; i += LS) loot.set(m.ls[i], m.ls.slice(i, i + LS));
          for (const id of m.gone) loot.delete(id);
          view.addLoot(m.ls); view.dropLoot(m.gone);
          break;
        case 'builds': // the host's own screen shares its world, so it's already up to date
          if (host) break;
          if (m.all) world.builds.clear();
          for (let i = 0; i < m.bs.length; i += BS) { const [id, k, ix, iz, d, y, cut, hp, owner] = m.bs.slice(i, i + BS); world.builds.put(id, { k, ix, iz, d, y: y / 100 }, cut, hp, owner); }
          for (const id of m.gone) world.builds.remove(id);
          break;
        case 'chests': openChests.clear(); for (const i of m.open) openChests.add(i); break;
        case 'me': {
          const count = slots.filter(Boolean).length;
          slots = Array.from({ length: SLOTS }, (_, i) => (m.slots[i * 3] < 0 ? null : { w: m.slots[i * 3], r: m.slots[i * 3 + 1], n: m.slots[i * 3 + 2] }));
          if (m.ammo > ammo || slots.filter(Boolean).length > count) sound('pick');
          ammo = m.ammo;
          mats = m.mats;
          if (m.slot !== undefined) { gunSlot = m.slot; if (building < 0 && !editing) slot = m.slot; }
          if (m.kills > kills) { recordStat(GAME_ID, 'Knockouts', m.kills - kills); recordBest(GAME_ID, hunting() ? 'Most knockouts in a hunt' : 'Most knockouts in a round', m.kills); }
          kills = m.kills;
          drawSlots();
          break;
        }
        case 'tp': body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: false }; mode = m.m; kbx = kbz = 0; off = m.off ?? 0; slide = hop = hopV = 0; if (mode === MODE.surf) faceIsland(); break;
        case 'fallen': {
          const before = new Set(fallen.keys());
          fallen.clear();
          for (let i = 0; i < m.fs.length; i += FS) {
            const [id, x, y, z, until, by] = m.fs.slice(i, i + FS);
            fallen.set(id, { x: x / 100, y: y / 100, z: z / 100, until, by });
            if (!before.has(id) && isMate(id) && !myDead) { toast(`💔 ${nameOf(id)} is down! Go to the ❤️ and hold ${touchMode ? '✋' : 'E'}`); sound('ko'); }
          }
          break;
        }
        case 'back': // an ally revived you
          body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: false }; mode = MODE.foot; seenY = m.y; kbx = kbz = 0;
          myDead = 0; backUntil = now() + 0.6; watching = false; outEl.hidden = true; zoom = false; busy = null; setSlot(PICK_SLOT); fallen.delete(myId);
          banner(`❤️ ${nameOf(m.by)} revived you!`, 'You’re back with half your health. Your things are on the ground.', 4);
          break;
        case 'kb': if (m.vy) { body.vy = Math.max(body.vy, m.vy); body.ground = false; } kbx += m.vx; kbz += m.vz; break;
        case 'slow': slowUntil = now() + m.s; break;
        case 'fx': {
          const d = Math.hypot(m.x - view.camera.position.x, m.z - view.camera.position.z), near = d < 45;
          if (m.k === 'boom') { if (d < 200) view.boom(m.x, m.y, m.z, m.r ?? 4); if (d < 120) sound('boom'); }
          else if (m.k === 'hit') {
            const mine = m.by === myId && m.c !== myId, head = !!((m.w ?? 0) & 1);
            if (mine || m.c === myId || m.by === watchId) view.text(m.x, m.y + 1.25, m.z, `${m.r}`, m.c === myId ? '#ff6a5a' : (m.w ?? 0) & 2 ? '#4ab4ff' : head ? '#ffd91f' : '#ffffff', head);
            if (near) view.puff(m.x, m.y, m.z, (m.w ?? 0) & 2 ? 0x4ab4ff : head ? 0xffd91f : 0xffffff, 1.5, 0.09);
            if (m.c === myId) { if ((m.r ?? 1) > 1) sound('hurt'); }
            else if (mine) { sound(head ? 'head' : 'hit'); markEl.className = `ri-mark${head ? ' head' : ''}`; void markEl.offsetWidth; markEl.classList.add('on'); }
          } else if (m.k === 'shot' && m.a) {
            if (d > 220) break;
            if (m.a.length) view.shot(view.muzzle(m.c ?? -1) ?? view.camera.position.clone().set(m.x, m.y - 0.25, m.z), m.a, m.w ?? 0);
            if (m.c !== myId && d < 90) sound(soundOf(m.w ?? 0));
          } else if (m.k === 'clog') {
            clogged.set(m.c ?? -1, hostTime() + (m.r ?? CLOG_SECS));
            if (near) for (let i = 0; i < 10; i++) view.puff(m.x, m.y, m.z, i % 2 ? 0x35b3a4 : 0x8fe0d6, 2.4, 0.13);
            // let go of the trigger for them, so they get a moment to notice
            if (m.c === myId) { atkHeld = atkFresh = false; sound('clog'); }
            else { if (m.by === myId || m.by === watchId) view.text(m.x, m.y + 1.25, m.z, 'Clogged!', '#5ff0dc', true); if (m.by === myId) { sound('clog'); markEl.className = 'ri-mark'; void markEl.offsetWidth; markEl.classList.add('on'); } }
          } else if (m.k === 'backfire') { if (near) { sound('clog'); for (let i = 0; i < 12; i++) view.puff(m.x, m.y, m.z, i % 3 ? 0x5a5550 : 0x35b3a4, 2.6, 0.16); } }
          else if (m.k === 'friend') {
            const yes = !!m.r, mine = m.c === myId || m.by === myId, who = roster.get((m.c === myId ? m.by : m.c) ?? -1)?.name ?? 'Someone';
            if (near && m.c !== myId) view.text(m.x, m.y + 1.25, m.z, yes ? 'YES!' : 'NO!', yes ? '#8dff9a' : '#ff6a5a', true);
            if (yes && near) view.sparkle(m.x, m.y, m.z, 0x8dff9a, 14);
            if (m.by === myId) askedUntil.set(m.c ?? -1, yes ? 0 : now() + 30);
            if (m.c === myId) asks = asks.filter((a) => a.id !== m.by);
            if (mine) { sound(yes ? 'chest' : 'empty'); if (yes) toast(`🤝 You and ${who} are friends! You share knockouts`); else if (m.by === myId) toast(`${who} said NO!`); }
          }
          else if (m.k === 'revive') { clogged.delete(m.c ?? -1); if (near) { view.sparkle(m.x, m.y, m.z, 0xff8fae, 22); sound('revive'); } if (m.by === myId) { toast(`❤️ You revived ${nameOf(m.c ?? -1)}!`); recordStat(GAME_ID, 'Allies revived'); } }
          else if (m.k === 'open') { view.sparkle(m.x, m.y, m.z); if (near) sound('chest'); }
          else if (m.k === 'pick') { if (near) view.sparkle(m.x, m.y, m.z, 0xffffff, 4); }
          else if (m.k === 'ko') {
            if (near) for (let i = 0; i < 18; i++) view.puff(m.x, m.y + 0.9, m.z, [0xffffff, 0xffd45a, 0x7fd0ff][i % 3], 3.5, 0.12);
            if (m.c === myId) sound('ko');
            else if (m.by === myId) { sound('out'); toast(`💫 You knocked out ${roster.get(m.c ?? -1)?.name ?? 'someone'}!`); }
          } else if (m.k === 'swing') { if (m.c !== myId && near) sound('swing'); }
          else if (m.k === 'heal') { view.sparkle(m.x, m.y + 0.4, m.z, m.r ? 0x5ab8ff : 0x6fe070, 14); if (m.c === myId) sound('heal'); }
          else if (m.k === 'boing') { if (near) sound('boing'); }
          else if (m.k === 'build') { if (near) { sound('place'); for (let i = 0; i < 4; i++) view.puff(m.x, m.y, m.z, 0xf0d9a8, 1.6, 0.08); } }
          else if (m.k === 'edit') { if (near) sound('edit'); }
          else if (m.k === 'break') { if (d < 110) for (let i = 0; i < 9; i++) view.puff(m.x + Math.random() * 2 - 1, m.y + Math.random() * 1.5 - 0.7, m.z + Math.random() * 2 - 1, [0xf0d9a8, 0xdfc083, 0x2f8f8a][i % 3], 2.6, 0.15); if (near) sound('crack'); }
          else if (m.k === 'chip') { if (near) { sound('whack'); for (let i = 0; i < 3; i++) view.puff(m.x, m.y, m.z, 0xe6c98e, 1.8, 0.07); } }
          else if (m.k === 'mats') { if (m.c === myId) view.text(m.x, m.y + 0.3, m.z, m.r ? `+${m.r} 🪵` : '🪵 Full', '#ffe07a'); }
          else if (m.k === 'drop') { view.crate(m.x, m.y, m.z, m.r ?? 12); drops.push({ x: m.x, z: m.z, until: hostTime() + 60 }); sound('chest'); }
          break;
        }
        case 'msg': toast(m.text); break;
        case 'ask': asks = [...asks.filter((a) => a.id !== m.id), { id: m.id, until: now() + ASK_SECS }]; sound('tick2'); drawAsk(); break;
        case 'feed': feed(m.text); break;
        case 'out': {
          outEl.hidden = false;
          const first = !wasOut; // you can go out again after someone revives you
          watchId = m.byId; wasOut = true;
          asks = [];
          if (hunting()) {
            huntSecs = m.secs ?? 0;
            recordBest(GAME_ID, 'Longest hunt (seconds)', huntSecs);
            if (huntSecs > huntBest) { huntBest = huntSecs; localStorage.setItem(HUNT_KEY, String(huntBest)); }
          }
          outEl.innerHTML = `<div class="big">${hunting() ? `You survived ${clock(huntSecs)}!` : teamOf(myId) ? 'You’re out!' : `You placed #${m.place}!`}<small>${m.by ? `${esc(m.by)} knocked you out. ` : ''}${kills} knockout${kills === 1 ? '' : 's'} this round.</small><small class="keys">☁️ ${cloudKeys}</small></div><small class="rev" hidden></small><button data-a="watch"></button><button class="go" data-a="next-now" hidden>▶ New round now</button>`;
          outEl.classList.remove('mini'); clearTimeout(outTimer); outTimer = window.setTimeout(() => outEl.classList.add('mini'), 6000);
          watching = false; drawOut();
          setBag(false); zoom = false; busy = null; building = -1; editing = null;
          if (first) recordStat(GAME_ID, 'Rounds played');
          break;
        }
        case 'over': {
          const mine = teamOf(myId), me = m.team ? mine === m.team : m.id === myId;
          if (hunting()) outEl.hidden = true; // the banner says it all
          if (hunting()) banner('🏹 The hunt is over!', `You survived ${clock(huntSecs)} and got ${kills} knockout${kills === 1 ? '' : 's'}.${huntSecs && huntSecs >= huntBest ? ' That’s your longest hunt ever!' : ''}${people().length > 1 ? ` 👑 ${m.winner} got the most.` : ''}`, 9);
          else if (m.team) banner(me ? mine === TEAM.boss ? '👑 YOU WIN!' : '🎉 YOUR TEAM WINS!' : m.team === TEAM.boss ? `👑 ${m.winner} wins!` : 'The team wins!', me ? mine === TEAM.boss ? 'You beat all 9 of them!' : `You beat 👑 ${bossName()}!` : mine === TEAM.boss ? 'All 9 together were too much this time.' : 'Nobody on the team is left.');
          else banner(me ? '👑 YOU WIN!' : m.winner ? `👑 ${m.winner} wins!` : 'Nobody wins!', me ? 'last one standing on the island!' : 'Next round soon…');
          sound(me ? 'win' : 'lose');
          if (hunting()) { if (m.id !== myId) watchId = m.id; }
          else if (me) { recordStat(GAME_ID, 'Wins'); if (!wasOut) recordStat(GAME_ID, 'Rounds played'); }
          else watchId = m.id;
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

    /** secs: the lobby starts the round by itself after that long (0: when the host says so). */
    async function startHosting(secs = 0) {
      leaveSession();
      const mine = (host = new Host());
      host.fill = fill; host.skill = skill; host.aimbot = localStorage.getItem(AIMBOT_KEY) === '1';
      host.level = num(LEVEL_KEY, 0, 0, 2) as Level;
      host.openLobby(secs);
      myId = host.join(savedName, getCharacter());
      host.tick(0);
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
      apply(host.snapshot());
      try {
        const link = await hostRoom();
        if (host !== mine || !alive) { link.close(); return; }
        hostLink = link;
        code = link.code;
        sync();
        link.onJoin((k, sendFn) => { keyToId.set(k, -1); idToSend.set(-1000 - k, sendFn); });
        link.onMessage((k, m) => {
          if (!host) return;
          let id = keyToId.get(k) ?? -1;
          if (id < 0 && m.t === 'hi') {
            if (host.humans() >= MAX_PLAYERS) { idToSend.get(-1000 - k)?.({ t: 'full' }); return; }
            const s = idToSend.get(-1000 - k)!;
            idToSend.delete(-1000 - k);
            flush();
            id = host.join(String(m.name ?? ''), m.look);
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
      } catch (err) {
        console.warn('Build Royale: could not open the game to friends', err);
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
      link.onMessage((m) => { if (friend === link) apply(m); });
      link.onClose(() => {
        if (friend !== link) return;
        friend = null;
        toast(autoJoinOn() ? 'The host left. Finding another game…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, look: getCharacter() });
      hud.hidden = true; screen.hidden = false;
      screen.innerHTML = `<div class="ri-card">${title}<p class="ri-spin">Joining…</p><button class="ri-ghost" data-a="exit">← Games</button></div>`;
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { friend = null; link.close(); if (autoJoinOn()) void autoStart(true); else showLobby('That game is full.'); } }, 1500);
    }

    function leaveSession() {
      clearInterval(hostTimer); clearInterval(snapTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      const f = friend; friend = null; f?.close();
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear(); openChests.clear(); loot.clear(); view.clearLoot();
      others = []; pr = []; code = ''; myId = -1; clockOffset = null; drops = []; busy = null;
      phase = 'start'; myDead = 0; slots = Array(SLOTS).fill(null); ammo = 0; slot = PICK_SLOT; building = -1; editing = null; mats = MATS_START; world.builds.clear(); useWorld(false); asks = []; round = 0; mode = MODE.surf; clogged.clear(); fallen.clear(); reviving = -1; backUntil = 0;
      screen.classList.remove('room');
      outEl.hidden = true;
    }

    function startOrLobby() { if (autoJoinOn()) void autoStart(); else showLobby(); }

    const title = `<h1>BUILD ROYALE<small>LAST ONE STANDING</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ri-card ri-lobby">${title}
        <label class="ri-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="ri-go" data-l="host">Host a game<small>Friends can join you, bots fill the rest</small></button>
        <button class="ri-ghost" data-l="auto">Join any game</button>
        <div class="ri-join"><input class="ri-codein" maxlength="12" placeholder="CODE"><button data-l="code">Join</button></div>
        <div class="ri-online"><b>Online games</b><div class="ri-online-list">Looking…</div></div>
        <p class="ri-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <button class="ri-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.ri-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.ri-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.ri-name input')!;
      nameIn.onchange = () => saveName(nameIn);
      let wait = false;
      const join = (c: string) => {
        if (wait || !c) return;
        wait = true; say('Joining…');
        startJoining(c).catch((err) => { wait = false; say(err instanceof Error ? err.message : 'Couldn’t join that game'); });
      };
      card.onclick = (e) => {
        const t = e.target as HTMLElement, c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (c) { join(c); return; }
        const a = t.closest<HTMLElement>('[data-l]')?.dataset.l;
        if (a === 'exit') onExit();
        else if (wait) return;
        else if (a === 'host') { wait = true; void startHosting(); }
        else if (a === 'auto') { wait = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.ri-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.ri-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} playing</span></button>`).join('') : '<i>No games online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.ri-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }
    function saveName(i: HTMLInputElement) { savedName = i.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="ri-card">${title}<p class="ri-spin">Looking for a game to join…</p>
        <button class="ri-ghost" data-s="host">Host my own game</button><button class="ri-ghost" data-s="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-s="host"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-s="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))])).filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.ri-spin')!.textContent = `Joining ${g.name}’s game…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Build Royale: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- the lobby: everyone waits together, and the host picks the level and starts ----------
    const people = () => [...roster].filter(([, r]) => !r.bot).sort((a, b) => a[0] - b[0]);
    const bossName = () => [...roster.values()].find((r) => r.team === TEAM.boss)?.name ?? 'the powerful one';
    /** Shows the lobby or the game, whichever the host is in. */
    function sync() {
      if (phase === 'lobby') drawRoom();
      else if (hud.hidden) showGame();
    }
    const lobbyClock = () => (endAt ? `Starts in ${Math.max(0, Math.ceil(endAt - hostTime()))}…` : host ? 'Start when everyone is ready' : 'Waiting for the host to start…');
    function drawRoom() {
      if (screen.hidden || !hud.hidden || !screen.classList.contains('room')) {
        document.exitPointerLock?.();
        setBag(false); atkHeld = atkFresh = false; mapEl.hidden = outEl.hidden = bannerEl.hidden = true; asks = [];
        hud.hidden = true; screen.hidden = false; screen.classList.add('room');
        delete screen.dataset.h;
      }
      if (hunting()) readyHunt();
      const l = people(), bots = hunting() ? HUNT_BOTS : level === LEVEL.nine ? Math.max(0, 10 - l.length) : Math.max(0, fill - l.length);
      const html = `<div class="ri-card ri-roomcard"><h2>🏝️ Lobby ${code ? `<b class="ri-code">${esc(code)}</b>` : ''}</h2>
        <div class="ri-levels">${LEVELS.map((v, i) => `<button data-level="${i}" class="${i === level ? 'on' : ''}"${host ? '' : ' disabled'}><b>${v.icon} ${v.name}</b><small>${v.about}</small></button>`).join('')}</div>
        ${host ? '<button class="ri-go" data-a="start">▶ Start</button>' : ''}
        <p class="ri-clock"></p>
        <h3>👥 ${l.length} ${l.length === 1 ? 'player' : 'players'}${host && bots ? ` + ${bots} bots` : ''}</h3>
        <div class="ri-who">${l.map(([id, r]) => `<span${id === myId ? ' class="me"' : ''}>${id === 0 ? '⭐ ' : ''}${esc(r.name)}</span>`).join('')}</div>
        <div class="ri-row">${host && l.length > 1 ? `<button class="ri-ghost" data-a="hold">${endAt ? '⏸ Wait' : '⏱ Start soon'}</button>` : ''}<button class="ri-ghost" data-a="invite">📱 Invite</button><button class="ri-ghost" data-a="menu">☰ More</button><button class="ri-ghost" data-a="exit">← Games</button></div></div>`;
      if (screen.dataset.h !== html) { screen.dataset.h = html; screen.innerHTML = html; }
      const c = screen.querySelector('.ri-clock')!, text = lobbyClock();
      if (c.textContent !== text) c.textContent = text;
    }
    /** Where everyone in the lobby stands: on a beach, in two rows, looking at the camera. */
    const STAGE = (() => {
      let best = { x: 0, z: 0, yaw: 0 }, score = Infinity;
      for (let i = 0; i < 180; i++) {
        const a = (i / 180) * Math.PI * 2;
        for (let r = world.edge; r > 90; r -= 3) {
          const x = Math.cos(a) * r, z = Math.sin(a) * r, h = world.height(x, z);
          if (h < 0.9) continue;
          // flat and empty, all the way from the camera to behind the people
          let bad = 0;
          for (let u = -8; u <= 8; u += 2) for (let v = -10; v <= 8; v += 2) { const px = x - Math.sin(a) * u + Math.cos(a) * v, pz = z + Math.cos(a) * u + Math.sin(a) * v; bad += Math.abs(world.height(px, pz) - h) * (Math.abs(v) < 4 ? 3 : 1); if (world.blocked(px, pz, world.height(px, pz), 0.6)) bad += 6; }
          if (bad < score) { score = bad; best = { x, z, yaw: Math.atan2(Math.cos(a), Math.sin(a)) }; }
          break;
        }
      }
      return best;
    })();
    function roomScene(dt: number) {
      const l = people(), fx = Math.sin(STAGE.yaw), fz = Math.cos(STAGE.yaw), wide = canvas.clientWidth > 760, n = Math.min(6, l.length);
      view.setPeople(l.map(([id, r], i): ShownP => {
        const row = Math.floor(i / 6), inRow = Math.min(6, l.length - row * 6), side = (i % 6 - (inRow - 1) / 2) * 1.5 + row * 0.75, x = STAGE.x - fz * side - fx * row * 1.6, z = STAGE.z + fx * side - fz * row * 1.6;
        return { id, me: false, name: r.name, look: r.look, x, y: world.floorAt(x, z, 60), z, yaw: STAGE.yaw, pitch: 0, hp: HP_MAX, shield: 0, weapon: 0, swing: 0, dead: false, mode: MODE.foot, low: 0, ghost: false, team: 0, mate: id === myId, clogged: false };
      }), dt);
      view.setChests(openChests); view.setFallen([]); view.setProjectiles([]); view.setBuilds(dt); view.setBases([]); view.setGhost(null); view.setSquares(null);
      view.setTsunami({ x: 0, z: 0, r: 330, nx: 0, nz: 0, nr: 0 }, 0, false);
      view.setWave(null, 0);
      view.fov = 50;
      // the card is on the left (or at the bottom of a phone), so the people stand in the space that's left
      const dist = (wide ? 6 : 8.5) + n * 0.8, off = wide ? dist * 0.24 : 0;
      view.frame(dt, { x: STAGE.x + fx * dist - fz * off, y: world.floorAt(STAGE.x, STAGE.z, 60) - 0.1, z: STAGE.z + fz * dist + fx * off, yaw: STAGE.yaw + Math.PI, pitch: wide ? -0.04 : -0.3, dist: 0.1, side: 0, up: wide ? 1.7 : 2.6 });
    }

    // ---------- the HUD ----------
    let hinted = false;
    function showGame() {
      screen.classList.remove('room'); delete screen.dataset.h;
      menuEl.hidden = inviteEl.hidden = true;
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawSlots();
      if (hinted) return;
      hinted = true;
      hintEl.textContent = touchMode
        ? 'Left: move · drag right: look · 💥 use or build · ⤒ at a ledge to climb'
        : 'Z wall · X floor · C ramp · V cone · B healing base (50 🪵) · F edit · G pickaxe · Shift sprint · Ctrl slide or crouch · Jump at a ledge to climb · 1 to 5 weapons · R reload · E open · H drop · Right-click zoom · M map';
      setTimeout(() => { hintEl.textContent = ''; }, 24000);
    }
    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'ri-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 3) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 3000);
      setTimeout(() => t.remove(), 3500);
    }
    function feed(text: string) {
      const t = document.createElement('div');
      t.textContent = text;
      if (text.startsWith(`${savedName} `) || text.endsWith(` ${savedName}`)) t.className = 'me';
      feedEl.prepend(t);
      while (feedEl.children.length > 5) feedEl.lastElementChild!.remove();
      setTimeout(() => t.remove(), 7000);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '', secs = 4) {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, secs * 1000);
    }

    let lastCount = 0;
    function drawTop() {
      const t = hostTime(), ring = ringAt(tsunami, t);
      let html = '', hot = false;
      if (phase === 'start') {
        const left = Math.max(0, Math.ceil(endAt - t));
        html = `🏄 Surf’s up!<small>The big wave hits in ${Math.min(left, START_SECS)}…</small>`;
        if (left !== lastCount && left > 0 && left <= 3) sound('tick');
        lastCount = left;
      } else if (hunting() && (phase === 'over' || myDead || mode === MODE.foot)) {
        html = phase === 'over' ? `🏹 Hunt over<small>Back to the lobby in ${Math.max(0, Math.ceil(endAt - t))}s</small>` : `🏹 ${clock(myDead ? huntSecs : now() - huntFrom)}<small>${huntBest ? `Your longest: ${clock(huntBest)}` : 'Survive as long as you can!'}</small>`;
      } else if (phase === 'fight') {
        hot = ring.closing && !ring.done;
        const air = mode !== MODE.foot && !myDead, key = touchMode ? '⤒' : 'Space';
        html = air ? mode === MODE.glide ? body.y - world.floorAt(body.x, body.z, body.y) > GLIDE_AT + 3 ? `🪂 Floating down<small>${key}: drop fast</small>` : '🪂 Floating down<small>Almost there!</small>' : mode === MODE.dive ? `💨 Dropping!<small>${key}: open your parachute</small>` : '🌊 Whoosh!<small>Here we go!</small>'
          : ring.done ? '🌊 Last wave!<small>Nowhere left to hide</small>' : `🌊 ${clock(ring.left)}<small>${ring.closing ? 'The tsunami is coming in!' : ring.i ? 'until the tsunami moves again' : 'until the tsunami hits the island'}</small>`;
      } else html = `${winner ? `👑 ${esc(winner)}` : 'Round over'}<small>Back to the lobby in ${Math.max(0, Math.ceil(endAt - t))}s</small>`;
      topEl.classList.toggle('hot', hot);
      if (topEl.innerHTML !== html) topEl.innerHTML = html;
      let c = `<span>👥 ${aliveN} left</span><span>💫 ${kills}</span>`;
      if (hunting()) c = `<span>💫 ${kills}</span><span>🤝 ${[...roster.keys()].filter(isMate).length}</span>`;
      else if (teamOf(myId)) {
        // the team against the powerful player, whose health everyone can see
        let hp = 0, n = 0;
        for (let i = 0; i < others.length; i += PS) if (!others[i + 11]) { if (teamOf(others[i]) === TEAM.boss) hp = others[i + 6]; else n++; }
        c = `<span>👥 ${n}</span><span>👑 ${hp}</span>${touchMode ? '' : `<span>💫 ${kills}</span>`}`;
      }
      if (countEl.innerHTML !== c) countEl.innerHTML = c;
    }

    /** The slot whose thing is being dragged. */
    let dragging = -1;
    function drawSlots() {
      let html = '';
      for (let i = 0; i < SLOTS; i++) {
        const it = slots[i], wp = it ? WEAPONS[it.w] : null, dry = !!wp?.mag && !it!.n && !spare(wp, ammo);
        html += `<button class="ri-slot${i === slot && building < 0 && !editing ? ' on' : ''}${wp ? '' : ' empty'}${dry ? ' dry' : ''}${i === dragging ? ' lifted' : ''}" data-slot="${i}"${it ? ` style="--c:${RARITY[it.r].color}"` : ''}><b>${i + 1}</b>${wp ? wp.icon : '✊'}<small>${wp ? esc(wp.name) : 'Empty'}</small>${wp && (wp.mag || wp.stack > 1) ? `<em>${wp.mag ? it!.n : `×${it!.n}`}</em>` : ''}</button>`;
      }
      if (slotsEl.innerHTML !== html) slotsEl.innerHTML = html;
      const it = slots[slot], wp = held(), boxes = `📦 ${Math.round((ammo / AMMO_BOX) * 10) / 10} / ${AMMO_MAX / AMMO_BOX}`;
      const a = wp.mag ? `${it!.n}<span> / ${spare(wp, ammo)}</span><small style="color:${RARITY[it!.r].color}">${RARITY[it!.r].name} ${esc(wp.name)}</small><small>${boxes}</small>` : wp.stack > 1 ? `×${it!.n}<small>${esc(wp.name)}</small><small>${boxes}</small>` : `${wp.icon}<small>${esc(wp.name)}</small><small>${boxes}</small>`;
      if (ammoEl.innerHTML !== a) ammoEl.innerHTML = a;
      crossEl.classList.toggle('dot', wp.kind === 'melee' || wp.kind === 'heal');
      crossEl.querySelectorAll<HTMLElement>('u').forEach((u) => u.style.setProperty('--g', `${Math.round(4 + wp.spread * 190)}px`));
    }

    function drawBuild() {
      const b = (id: string, key: string, name: string, icon: string, on: boolean) => `<button data-b="${id}" title="${name}"${on ? ' class="on"' : ''}><b>${key}</b>${icon}</button>`;
      const html = PIECES.map((p, i) => b(String(i), p.key, `${p.name}: ${costOf(i)} planks`, ICONS[i], building === i && !editing)).join('') + b('edit', 'F', 'Edit', '✏️', !!editing) + b('pick', 'G', 'Pickaxe', '⛏️', slot === PICK_SLOT && building < 0 && !editing) + `<span class="${mats < costOf(building) ? 'low' : ''}">🪵 ${mats}${building === KIND.base ? ` / ${costOf(building)}` : ''}</span>`;
      if (buildEl.dataset.h !== html) { buildEl.dataset.h = html; buildEl.innerHTML = html; }
    }

    // the map: the island painted once from above, then the tsunami and you on top
    const PX = 640, paintings = new Map<typeof world, HTMLCanvasElement>();
    function paintMap(world: ReturnType<typeof island>) {
      const old = paintings.get(world);
      if (old) return old;
      const painted = document.createElement('canvas'), EDGE = world.edge;
      painted.width = painted.height = PX;
      paintings.set(world, painted);
      const c = painted.getContext('2d')!, img = c.createImageData(PX, PX), col = new Color();
      for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
        const x = (i / PX - 0.5) * EDGE * 2, z = (j / PX - 0.5) * EDGE * 2, h = world.height(x, z), o = (j * PX + i) * 4;
        if (h < 0) col.set(h < -2 ? '#2b8fca' : '#58b9e4');
        else { landColor(world, x, z, col); col.multiplyScalar(Math.max(0.6, Math.min(1.35, 1 + (h - world.height(x - 3, z - 3)) * 0.11))); }
        col.convertLinearToSRGB();
        img.data[o] = col.r * 255; img.data[o + 1] = col.g * 255; img.data[o + 2] = col.b * 255; img.data[o + 3] = 255;
      }
      c.putImageData(img, 0, 0);
      const k = PX / (EDGE * 2);
      for (const b of world.boxes) { if (b.k === 'trunk') continue; c.fillStyle = b.k === 'rock' ? '#77736c' : b.c || '#ddd'; c.fillRect((b.x0 + EDGE) * k, (b.z0 + EDGE) * k, Math.max(1, (b.x1 - b.x0) * k), Math.max(1, (b.z1 - b.z0) * k)); }
      c.fillStyle = 'rgba(30,80,30,.55)';
      for (const t of world.trees) { c.beginPath(); c.arc((t.x + EDGE) * k, (t.z + EDGE) * k, world.S > 1 ? 1.2 : 2, 0, 7); c.fill(); }
      return painted;
    }
    paintMap(world);
    /** Draws the map with (cx, cz) in the middle, showing `span` meters across. */
    function drawMap(cv: HTMLCanvasElement, cx: number, cz: number, span: number, big: boolean) {
      const c = cv.getContext('2d')!, S = cv.width, k = S / span, X = (x: number) => (x - cx) * k + S / 2, Z = (z: number) => (z - cz) * k + S / 2;
      c.fillStyle = '#2b8fca'; c.fillRect(0, 0, S, S);
      const E = world.edge;
      c.drawImage(paintMap(world), X(-E), Z(-E), E * 2 * k, E * 2 * k);
      c.fillStyle = '#2f8f8a';
      for (const p of world.builds.all.values()) if (p.k !== KIND.wall) c.fillRect(X(p.ix * TILE), Z(p.iz * TILE), TILE * k, TILE * k);
      const ring = ringAt(tsunami, hostTime()), circ = (x: number, z: number, r: number) => c.arc(X(x), Z(z), Math.max(0, r * k), 0, 7);
      if (phase !== 'start' && ring.r < 900) {
        c.fillStyle = 'rgba(16,92,190,.5)'; c.beginPath(); c.rect(0, 0, S, S); circ(ring.x, ring.z, ring.r); c.fill('evenodd');
        c.lineWidth = big ? 4 : 3; c.strokeStyle = '#bdf0ff'; c.beginPath(); circ(ring.x, ring.z, ring.r); c.stroke();
        c.strokeStyle = '#fff'; c.beginPath(); circ(ring.nx, ring.nz, ring.nr); c.stroke();
      }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (big) {
        for (const p of world.places) { c.font = '800 25px system-ui, sans-serif'; c.lineWidth = 6; c.strokeStyle = 'rgba(12,24,44,.85)'; c.fillStyle = '#fff'; const s = `${p.icon} ${p.name}`; c.strokeText(s, X(p.x), Z(p.z)); c.fillText(s, X(p.x), Z(p.z)); }
      }
      c.font = `${big ? 34 : 24}px system-ui`;
      drops = drops.filter((d) => d.until > hostTime());
      for (const d of drops) c.fillText('🎈', X(d.x), Z(d.z));
      if (phase === 'start') {
        const s = surfer(surf, 0, hostTime()), half = SURF_WIDE * k, icon = big ? 34 : 24;
        c.save(); c.translate(X(s.x), Z(s.z)); c.rotate(-s.yaw); c.strokeStyle = '#fff'; c.lineWidth = big ? 7 : 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-half, -icon * 0.6); c.quadraticCurveTo(0, -icon * 0.2, half, -icon * 0.6); c.stroke(); c.restore();
        c.setLineDash([10, 8]); c.lineWidth = big ? 4 : 3; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(X(s.x), Z(s.z)); c.lineTo(X(surf[0] + surf[2] * 73), Z(surf[1] + surf[3] * 73)); c.stroke(); c.setLineDash([]);
      }
      for (const b of bases()) if (b.mine) c.fillText('💚', X(b.x), Z(b.z));
      // your team
      if (phase !== 'start') for (let i = 0; i < others.length; i += PS) {
        if (others[i + 11] || !isMate(others[i])) continue;
        c.beginPath(); c.arc(X(others[i + 1] / 100), Z(others[i + 3] / 100), big ? 9 : 7, 0, 7); c.fillStyle = '#6dff7c'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#0d3a18'; c.stroke();
      }
      // whoever can be revived, you too
      if (phase === 'fight') for (const [id, f] of fallen) if (id === myId || isMate(id)) c.fillText('❤️', X(f.x), Z(f.z));
      const w = myDead && watching ? shown(watchId) : null, mx = w ? w.x : body.x, mz = w ? w.z : body.z;
      c.save(); c.translate(X(mx), Z(mz)); c.rotate(Math.PI - (w ? w.yaw : yaw)); c.scale(big ? 1.5 : 1.35, big ? 1.5 : 1.35);
      c.fillStyle = '#ffe14a'; c.strokeStyle = '#1b2433'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(0, 4); c.lineTo(-8, 9); c.closePath(); c.fill(); c.stroke(); c.restore();
    }

    /** Every healing base, and whether it's yours or a teammate's. */
    const bases = () => [...world.builds.all.values()].filter((p) => p.k === KIND.base).map((p) => ({ ...baseAt(p), p, mine: p.owner === myId || isMate(p.owner) }));

    /** Who you could revive from here. */
    function nearAlly(): number {
      if (myDead || phase !== 'fight' || mode !== MODE.foot) return -1;
      let best = -1, bd = REVIVE_REACH - 0.2;
      for (const [id, f] of fallen) { const d = Math.hypot(f.x - body.x, f.z - body.z); if (isMate(id) && d < bd && Math.abs(f.y - body.y) < 1.8) { bd = d; best = id; } }
      return best;
    }
    function stopReviving() { if (reviving < 0) return; reviving = -1; if (busy?.kind === 'revive') busy = null; send({ t: 'revive', id: -1 }); }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?royale=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="ri-card"><h2>Join my island!</h2><img class="ri-qr" alt="QR code"><p>Scan it, or open Build Royale and type the code: <b class="ri-code">${esc(code)}</b></p><button class="ri-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.ri-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.ri-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="ri-card ri-menucard"><h2>🏝️ Build Royale</h2>
        <label class="ri-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="ri-go" data-a="close-menu">${phase === 'lobby' ? 'Done' : 'Keep playing'}</button>
        ${host ? `<div class="ri-set"><b>👥 Players in Battle Royale (bots fill the empty places)</b><span><button data-a="fill-" class="ri-mini-btn">−</button> <b>${fill}</b> <button data-a="fill+" class="ri-mini-btn">+</button></span>
        <b>🤖 Bots</b><span>${SKILLS.map((s, i) => `<button data-skill="${i}" class="ri-mini-btn${skill === i ? '' : ' off'}">${s}</button>`).join('')}</span><small>Changes start next round.</small>
        <b>🎯 Aimbot mod (for everyone in your game)</b><span><button data-a="aimbot" class="ri-mini-btn${host.aimbot ? '' : ' off'}">${host.aimbot ? 'On' : 'Off'}</button></span></div>
        ${phase === 'lobby' ? '' : '<button class="ri-ghost" data-a="to-lobby">🏝️ Back to the lobby (pick a level)</button><button class="ri-ghost" data-a="next-now">Start a new round now</button>'}` : `<p class="ri-small">🎯 Aimbot mod: ${aimbot ? 'on' : 'off'} (the host picks)</p>`}
        <div class="ri-set"><b>✏️ Auto confirm edits</b><span><button data-a="confirm" class="ri-mini-btn${autoConfirm ? '' : ' off'}">${autoConfirm ? 'On' : 'Off'}</button><small>${autoConfirm ? 'Edits finish when you let go' : `Press ${touchMode ? '✏️' : 'F'} again to finish an edit`}</small></span></div>
        ${touchMode ? '' : '<button class="ri-ghost" data-a="full">⛶ Full screen (best for Ctrl to crouch: Ctrl+W can’t close the game)</button>'}
        <button class="ri-ghost" data-a="invite">📱 Invite friends</button>
        ${friend ? '<button class="ri-ghost" data-a="host-own">Host my own game</button>' : '<button class="ri-ghost" data-a="find">Look for another game</button>'}
        ${autoJoinOn() ? '' : '<button class="ri-ghost" data-a="lobby">Leave this game</button>'}
        <div class="ri-join"><input class="ri-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <button class="ri-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.ri-name input')!;
      input.onchange = () => saveName(input);
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a],[data-skill],[data-level]');
      if (!b) return;
      if (b.dataset.level) { if (host) { host.setLevel(Number(b.dataset.level) as Level); localStorage.setItem(LEVEL_KEY, b.dataset.level); sound('tick2'); host.tick(0); flush(); } return; }
      if (b.dataset.skill) { skill = Number(b.dataset.skill) as Skill; localStorage.setItem(SKILL_KEY, String(skill)); if (host) host.skill = skill; showMenu(); return; }
      const a = b.dataset.a;
      if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'map') mapEl.hidden = !mapEl.hidden;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'start') { if (host && phase === 'lobby') { host.newRound(); host.tick(0); flush(); } }
      else if (a === 'hold') { if (host) { host.setHold(!!endAt); host.tick(0); flush(); } }
      else if (a === 'to-lobby') { menuEl.hidden = true; if (host) { host.openLobby(); host.tick(0); flush(); } }
      else if (a === 'aimbot') { if (host) { host.setAimbot(!host.aimbot); localStorage.setItem(AIMBOT_KEY, host.aimbot ? '1' : '0'); flush(); showMenu(); } }
      else if (a === 'confirm') { autoConfirm = !autoConfirm; localStorage.setItem(CONFIRM_KEY, autoConfirm ? '1' : '0'); showMenu(); }
      else if (a === 'full') void fullScreen();
      else if (a === 'yes' || a === 'no') answer(a === 'yes');
      else if (a === 'watch') toggleWatch();
      else if (a === 'fill-' || a === 'fill+') {
        fill = Math.max(2, Math.min(32, fill + (a === 'fill+' ? 2 : -2)));
        localStorage.setItem(FILL_KEY, String(fill));
        if (host) host.fill = fill;
        showMenu(); sync();
      } else if (a === 'next-now') { if (host) { host.newRound(); flush(); } menuEl.hidden = true; }
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.ri-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });
    mapEl.addEventListener('click', () => { mapEl.hidden = true; });

    // the five slots: click (or tap) one to use it, drag one onto another to swap them, or drag it out to drop it
    let dragFrom = -1;
    const slotAt = (e: PointerEvent) => { const s = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]'); return s && slotsEl.contains(s) ? Number(s.dataset.slot) : -1; };
    /** Well clear of the slots, so a shaky click doesn't throw anything away. */
    const outside = (e: PointerEvent) => { const r = slotsEl.getBoundingClientRect(), m = 26; return e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m; };
    const endDrag = () => { dragFrom = -1; dragging = -1; dragEl.hidden = true; drawSlots(); };
    slotsEl.addEventListener('pointerdown', (e) => {
      if (dragFrom >= 0) return;
      dragFrom = slotAt(e); dragId = e.pointerId; dragX = e.clientX; dragY = e.clientY;
      if (dragFrom >= 0) setSlot(dragFrom);
      e.preventDefault();
    });
    let dragId = -1, dragX = 0, dragY = 0;
    const onDrag = (e: PointerEvent) => {
      if (dragFrom < 0 || e.pointerId !== dragId) return;
      const it = slots[dragFrom];
      if (!it) { dragEl.hidden = true; return; }
      if (dragging < 0) {
        if (Math.hypot(e.clientX - dragX, e.clientY - dragY) < 8) return;
        dragging = dragFrom; drawSlots();
      }
      const r = el.getBoundingClientRect(), out = outside(e), html = `${WEAPONS[it.w].icon}${out ? '<small>Drop</small>' : ''}`;
      dragEl.hidden = false;
      dragEl.classList.toggle('out', out);
      dragEl.style.setProperty('--c', RARITY[it.r].color);
      dragEl.style.left = `${e.clientX - r.left}px`; dragEl.style.top = `${e.clientY - r.top}px`;
      if (dragEl.dataset.h !== html) { dragEl.dataset.h = html; dragEl.innerHTML = html; }
    };
    const onDrop = (e: PointerEvent) => {
      if (dragFrom < 0 || e.pointerId !== dragId) return;
      const to = slotAt(e), from = dragFrom, moved = dragging >= 0;
      endDrag();
      if (e.type === 'pointercancel') return;
      if (to >= 0 && to !== from) { [slots[from], slots[to]] = [slots[to], slots[from]]; send({ t: 'swap', a: from, b: to }); setSlot(to); drawSlots(); }
      else if (to < 0 && moved && slots[from] && outside(e)) {
        if (!canBuild()) { toast('You can drop things once you’ve landed'); return; }
        slots[from] = null; busy = null; send({ t: 'drop', slot: from }); sound('tick2'); drawSlots();
      } else if (to === from && !moved && bag) { setBag(false); if (!touchMode) canvas.requestPointerLock?.(); }
    };
    addEventListener('pointermove', onDrag);
    addEventListener('pointercancel', onDrop);
    addEventListener('pointerup', onDrop);
    buildEl.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      e.preventDefault();
      if (b === 'edit') edit(); else if (b === 'pick') setSlot(PICK_SLOT); else if (b) build(Number(b));
    });

    /** Tab: lets go of the mouse so the slots can be clicked. */
    function setBag(on: boolean) {
      bag = on;
      hud.classList.toggle('ri-bag', on);
      bagTip.hidden = !on;
      if (on) { atkHeld = false; zoom = false; document.exitPointerLock?.(); }
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false, atkFresh = false, jumpFresh = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !inviteEl.hidden || !menuEl.hidden;
    /** Ctrl+W closes a tab and Ctrl+1 changes it, and a page can't stop that. In full screen it can, in browsers that let it. */
    const guard = (e: BeforeUnloadEvent) => { if (keys.has('control') && !hud.hidden) { keys.clear(); e.preventDefault(); } };
    addEventListener('beforeunload', guard);
    async function fullScreen() {
      menuEl.hidden = true;
      try {
        if (document.fullscreenElement) { await document.exitFullscreen(); return; }
        await document.documentElement.requestFullscreen();
        await (navigator as unknown as { keyboard?: { lock?: (k: string[]) => Promise<void> } }).keyboard?.lock?.(['KeyW', 'KeyT', 'KeyN', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Tab']);
      } catch { toast('Full screen isn’t available here'); }
    }
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      // Ctrl is crouch here, so Ctrl+S, D, R, F and so on are just moving and building
      if (e.ctrlKey && !hud.hidden && !popOpen()) e.preventDefault();
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); if (k === 'e') stopReviving(); return; }
      if (hud.hidden) return;
      if (k === 'escape') {
        if (!mapEl.hidden) mapEl.hidden = true;
        else if (bag) setBag(false);
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      keys.add(k);
      if ([' ', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      // 1 to 5 switch slots, on the number row or the number pad, with Shift held or not
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1] ?? (/^[1-5]$/.test(k) ? k : null);
      if (k === 'control') lowFresh = true;
      if (digit) { setSlot(Number(digit) - 1); return; }
      if (k === 'q') cycle(1);
      else if (k === 'z') build(KIND.wall);
      else if (k === 'x') build(KIND.floor);
      else if (k === 'c') build(KIND.ramp);
      else if (k === 'v') build(KIND.cone);
      else if (k === 'b') build(KIND.base);
      else if (k === 'f') edit();
      else if (k === 'g') setSlot(PICK_SLOT);
      else if (k === 'e') { if (myDead) toggleWatch(); else use(); }
      else if (k === 'y' || k === 'n') answer(k === 'y');
      else if (k === 'r') reload();
      else if (k === 'h') { if (slots[slot] && building < 0 && !editing) send({ t: 'drop', slot }); }
      else if (k === 'm') mapEl.hidden = !mapEl.hidden;
      else if (k === 'tab') setBag(!bag);
      else if (k === ' ') jumpFresh = true;
      if (watching && myDead && (k === ' ' || k === 'arrowright')) nextWatch();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); stopReviving(); atkHeld = false; };
    addEventListener('blur', onBlur);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (document.pointerLockElement !== canvas) { setBag(false); canvas.requestPointerLock?.(); return; }
      if (e.button === 0) { atkHeld = atkFresh = true; if (myDead && watching) nextWatch(); }
      if (e.button === 2) { if (editing) { editing.m = startMask(editing.id); editing.changed = false; if (autoConfirm) edit(); } else if (building < 0) zoom = true; }
    });
    const onUp = (e: MouseEvent) => { if (touchMode) return; if (e.button === 0) atkHeld = false; if (e.button === 2) zoom = false; };
    addEventListener('mouseup', onUp);
    const look = (dx: number, dy: number, s: number) => { yaw -= dx * s; pitch = Math.max(-1.35, Math.min(1.15, pitch - dy * s)); };
    const onMouse = (e: MouseEvent) => { if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0026 * (view.fov / 70)); };
    addEventListener('mousemove', onMouse);
    let wheelAt = 0;
    const onWheel = (e: WheelEvent) => { if (popOpen() || hud.hidden || Math.abs(e.deltaY) < 2 || now() - wheelAt < 0.07) return; wheelAt = now(); cycle(e.deltaY > 0 ? 1 : -1); };
    canvas.addEventListener('wheel', onWheel, { passive: true });

    const stickEl = $('.ri-stick'), knob = stickEl.querySelector('i')!;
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
        } else if (t.identifier === lookId) { look(t.clientX - lx0, t.clientY - ly0, 0.0062 * (view.fov / 70)); lx0 = t.clientX; ly0 = t.clientY; }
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
    hold('.ri-tatk', () => { atkHeld = atkFresh = true; if (myDead && watching) nextWatch(); }, () => { atkHeld = false; });
    hold('.ri-tjump', () => { touchJump = jumpFresh = true; }, () => { touchJump = false; });
    hold('.ri-tlow', () => { touchLow = !touchLow; }, () => {});
    hold('.ri-tuse', () => use(), () => stopReviving());
    hold('.ri-trel', () => reload(), () => {});
    hold('.ri-tzoom', () => { zoom = !zoom; }, () => {});

    // ---------- actions ----------
    /** The next slot along; from the pickaxe or building, back to the weapon you had. */
    function cycle(by: number) { setSlot(slot === PICK_SLOT || building >= 0 || editing ? gunSlot : (slot + by + SLOTS) % SLOTS); }

    const canBuild = () => !myDead && phase === 'fight' && mode === MODE.foot;
    function build(k: number) {
      if (!canBuild()) return;
      editing = null; zoom = false; busy = null;
      if (building !== k) { building = k; lastPlaced = ''; sound('tick2'); }
      drawSlots(); drawBuild();
    }
    /** The piece you'd put up now. */
    const spec = (): Spec => aim(world.builds, building, body.x, body.y, body.z, yaw, pitch, (x, z) => world.height(x, z));
    const fits = (s: Spec) => grounded(world, s) || world.builds.neighbours(s).length > 0;
    let lastPoor = 0, healAt = 0;
    function place() {
      const t = now();
      if (t < placeAt || !canBuild()) return;
      if (building === KIND.base && !atkFresh) return; // one for each click, so holding the button doesn't use up your planks
      const s = spec(), key = `${s.k},${s.ix},${s.iz},${s.d},${s.y}`;
      if (world.builds.taken(s) || (key === lastPlaced && t < placeAt + 0.4) || !fits(s)) return;
      if (mats < costOf(s.k)) { if (t - lastPoor > 2) { lastPoor = t; sound('empty'); toast(s.k === KIND.base ? `A healing base costs ${costOf(s.k)} planks. Hit trees and rocks with your pickaxe (G)` : 'Out of planks! Hit trees and rocks with your pickaxe (G)'); } return; }
      placeAt = t + 0.08; lastPlaced = key;
      if (s.k === KIND.base) atkHeld = atkFresh = false;
      send({ t: 'build', ...s });
    }

    // editing: aim at squares and click or swipe to cut them out (or a ramp to turn it). It's done when you let go, or with F
    // again if auto confirm is off
    const eyeSkip = () => view.camera.position.distanceTo(view.camera.position.clone().set(body.x, body.y + 1.6, body.z)) * 0.8;
    const startMask = (id: number) => { const p = world.builds.all.get(id); return p?.k === KIND.ramp ? p.d : 0; };
    function edit() {
      if (!canBuild()) return;
      if (editing) {
        const p = world.builds.all.get(editing.id), m = editing.m;
        editing = null;
        if (p && m !== (p.k === KIND.ramp ? p.d : p.m)) { sent = { id: p.id, m, until: now() + 0.6 }; send({ t: 'edit', id: p.id, m }); }
      } else {
        const { o, d } = view.lookRay(eyeSkip()), hit = world.builds.look([o.x, o.y, o.z], [d.x, d.y, d.z], REACH, (p) => p.owner === myId && p.k !== KIND.base);
        if (!hit) { toast('Aim at something you built to edit it'); return; }
        editing = { id: hit.id, m: hit.k === KIND.ramp ? hit.d : hit.m, over: -1, cut: true, at: null, from: null, changed: false };
        zoom = false; busy = null; sound('tick2');
      }
      atkHeld = atkFresh = false; // a button that's still down doesn't cut, build or shoot
      drawSlots(); drawBuild();
    }
    /** An edit on its way to the host: it's already drawn, so nothing flickers. */
    let sent: { id: number; m: number; until: number } | null = null;
    /** Where on the grid of the piece you're editing you're looking. */
    function aimGrid(p: Piece) {
      const { o, d } = view.lookRay(eyeSkip()), e = editing!;
      e.at = gridAt(p, [o.x, o.y, o.z], [d.x, d.y, d.z], REACH + 4);
      e.over = e.at ? cellAt(p.k, e.at) : -1;
    }
    function editClick(p: Piece) {
      const e = editing!;
      if (p.k === KIND.ramp) { if (atkFresh) { e.m = (e.m + 1) % 4; e.changed = true; sound('tick2'); } atkFresh = false; return; }
      if (atkFresh) { e.from = null; if (e.over >= 0) e.cut = !(e.m & (1 << e.over)); } // then swiping does the same to every square you cross
      if (e.at) for (const c of swipe(p.k, e.from ?? e.at, e.at)) {
        const m = e.cut ? e.m | (1 << c) : e.m & ~(1 << c);
        if (m !== e.m && m !== FULL(p.k)) { e.m = m; e.changed = true; sound('tick2'); }
      }
      e.from = e.at;
      atkFresh = false;
    }

    function setSlot(n: number) { const was = building >= 0 || !!editing; building = -1; editing = null; if (n < SLOTS) gunSlot = n; if (was) { drawSlots(); drawBuild(); } if (slot !== n) { slot = n; zoom = false; busy = null; cdUntil = Math.max(cdUntil, now() + 0.15); drawSlots(); sound('tick2'); } }

    /** E: revive a fallen ally (hold it), open the chest in front of you, or swap for what's at your feet. */
    function use() {
      if (myDead || phase !== 'fight' || mode !== MODE.foot) return;
      const ally = nearAlly();
      if (ally >= 0) {
        building = -1; editing = null; zoom = false; reviving = ally;
        busy = { kind: 'revive', slot, from: now(), until: now() + REVIVE_SECS };
        send({ t: 'revive', id: ally }); sound('tick2'); drawSlots(); drawBuild();
        return;
      }
      const near = nearThing(), who = askable(!!near);
      if (who) { askedUntil.set(who.id, now() + ASK_SECS); send({ t: 'friend', id: who.id }); sound('tick2'); return; }
      if (near?.k === 'chest') send({ t: 'open' });
      else if (near) { busy = null; send({ t: 'grab', slot: gunSlot }); }
    }

    /** Hunt: who you're looking at and could ask to be friends. With something at your feet they have to be close, so E still picks things up. */
    function askable(busyHands: boolean): { id: number; name: string } | null {
      if (!hunting() || phase !== 'fight' || myDead || mode !== MODE.foot || building >= 0 || editing) return null;
      const c = view.camera.position, lx = Math.sin(yaw) * Math.cos(pitch), ly = Math.sin(pitch), lz = Math.cos(yaw) * Math.cos(pitch), ox = body.x, oy = body.y + 1.4, oz = body.z;
      let best: { id: number; name: string } | null = null, miss = Infinity;
      for (let i = 0; i < others.length; i += PS) {
        const id = others[i];
        if (id === myId || others[i + 11] || others[i + 12] !== MODE.foot || isMate(id) || (askedUntil.get(id) ?? 0) > now() || asks.some((a) => a.id === id)) continue;
        const x = others[i + 1] / 100, y = others[i + 2] / 100 + 1, z = others[i + 3] / 100, d = Math.hypot(x - ox, y - oy, z - oz);
        if (d > (busyHands ? 10 : FRIEND_FAR) || d < 0.1) continue;
        // how far the middle of the screen is from them
        const along = (x - c.x) * lx + (y - c.y) * ly + (z - c.z) * lz, off = Math.hypot(x - c.x - lx * along, y - c.y - ly * along, z - c.z - lz * along);
        if (along < 0 || off > 1.1 + d * 0.05 || off > miss || world.ray(ox, oy, oz, (x - ox) / d, (y - oy) / d, (z - oz) / d, d) < d - 0.4) continue;
        miss = off; best = { id, name: roster.get(id)?.name ?? 'them' };
      }
      return best;
    }
    /** Y or N to whoever asked first. */
    function answer(yes: boolean) {
      const a = asks.shift();
      if (!a) return;
      send({ t: 'answer', id: a.id, yes });
      if (!yes) sound('tick2');
      drawAsk();
    }
    function drawAsk() {
      asks = asks.filter((a) => a.until > now());
      const a = myDead ? undefined : asks[0], html = a ? `<span>🤝 <b>${esc(roster.get(a.id)?.name ?? 'Someone')}</b> wants to be friends</span><button class="yes" data-a="yes">${touchMode ? '' : '<b>Y</b>'}Yes</button><button class="no" data-a="no">${touchMode ? '' : '<b>N</b>'}No</button><i></i>` : '';
      askEl.hidden = !a;
      if (askEl.dataset.h !== html) { askEl.dataset.h = html; askEl.innerHTML = html; }
      if (a) askEl.querySelector('i')!.style.width = `${Math.max(0, (a.until - now()) / ASK_SECS) * 100}%`;
    }

    function nearThing(): { k: 'chest' } | { k: 'item'; w: number; r: number; swap: boolean } | null {
      if (myDead || mode !== MODE.foot) return null;
      for (let i = 0; i < world.chests.length; i++) {
        if (openChests.has(i)) continue;
        const [x, y, z] = world.chests[i];
        if (Math.hypot(x - body.x, z - body.z) < 2.4 && Math.abs(y - body.y) < 1.7) return { k: 'chest' };
      }
      let best: number[] | null = null, bd = 2.1;
      for (const l of loot.values()) {
        if (l[1] !== LOOT.weapon) continue;
        const d = Math.hypot(l[5] / 100 - body.x, l[7] / 100 - body.z);
        if (d < bd && Math.abs(l[6] / 100 - body.y) < 1.6) { bd = d; best = l; }
      }
      return best ? { k: 'item', w: best[2], r: best[3], swap: !slots.includes(null) } : null;
    }

    function reload() {
      const it = slots[slot], wp = held();
      if (!it || busy || !wp.mag || it.n >= wp.mag || !spare(wp, ammo) || myDead || mode !== MODE.foot) return;
      const t = now();
      busy = { kind: 'reload', slot, from: t, until: t + reloadTime(wp, it.r) };
      sound('reload');
      send({ t: 'reload', slot });
    }

    // aim assist: finds the person closest to the crosshair that you could hit from here. The Aimbot mod looks much wider.
    const moving = new Map<number, { x: number; z: number; vx: number; vz: number; t: number }>();
    let locked = -1;
    /** How fast everyone is going, to aim where they'll be. */
    function trackPeople(t: number) {
      for (let i = 0; i < others.length; i += PS) {
        const id = others[i], x = others[i + 1] / 100, z = others[i + 3] / 100, m = moving.get(id);
        if (!m) { moving.set(id, { x, z, vx: 0, vz: 0, t }); continue; }
        const dt = t - m.t;
        if (dt < 0.12) continue;
        const k = Math.hypot(x - m.x, z - m.z) > 15 * dt ? 0 : 1 / dt; // thrown or moved to another place
        m.vx += ((x - m.x) * k - m.vx) * 0.6; m.vz += ((z - m.z) * k - m.vz) * 0.6; m.x = x; m.z = z; m.t = t;
      }
    }
    function findTarget(): { id: number; x: number; y: number; z: number; d: number } | null {
      const wp = held();
      if (myDead ? !flying() || !aloft : mode !== MODE.foot || phase !== 'fight' || building >= 0 || editing || wp.kind === 'melee' || wp.kind === 'heal') { locked = -1; return null; }
      const cam = view.camera.position, ox = body.x, oy = body.y + (low ? 0.9 : 1.4), oz = body.z, lx = Math.sin(yaw) * Math.cos(pitch), ly = Math.sin(pitch), lz = Math.cos(yaw) * Math.cos(pitch);
      let best: ReturnType<typeof findTarget> = null, score = aimbot ? 0.72 : 0.982; // about 45 degrees round the crosshair, or 11
      for (let i = 0; i < others.length; i += PS) {
        const id = others[i], air = others[i + 12] !== MODE.foot, down = isLow(others[i + 13]);
        if (id === myId || others[i + 11] || others[i + 12] === MODE.surf || isMate(id)) continue;
        const x = others[i + 1] / 100, y = others[i + 2] / 100 + (air ? 0.9 : down ? 0.85 : 1.3), z = others[i + 3] / 100;
        const dx = x - ox, dy = y - oy, dz = z - oz, d = Math.hypot(dx, dy, dz);
        if (d < 0.5 || d > wp.range * 0.98) continue;
        const cx = x - cam.x, cy = y - cam.y, cz = z - cam.z, s = (cx * lx + cy * ly + cz * lz) / Math.hypot(cx, cy, cz) + (id === locked ? (aimbot ? 0.03 : 0.002) : 0); // stay on the same person
        if (s < score || world.ray(ox, oy, oz, dx / d, dy / d, dz / d, d) < d - 0.4) continue;
        score = s; best = { id, x, y, z, d };
      }
      locked = best?.id ?? -1;
      return best;
    }

    let lastDry = 0;
    function attack() {
      const t = now(), wp = held(), it = slots[slot];
      if (t < cdUntil || myDead || phase !== 'fight' || myId < 0 || mode !== MODE.foot) return;
      if (busy?.kind === 'heal') return;
      if (busy?.kind === 'revive') stopReviving();
      if (!wp.auto && !atkFresh && wp.kind !== 'melee') return;
      atkFresh = false;
      const ox = body.x - Math.cos(yaw) * 0.25, oy = body.y + (low ? 0.9 : 1.4), oz = body.z + Math.sin(yaw) * 0.25;
      let dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
      if (wp.kind === 'heal') {
        if ((wp.hp && myHp < maxHp(teamOf(myId))) || (wp.shield && myShield < SHIELD_MAX)) busy = { kind: 'heal', slot, from: t, until: t + wp.cd };
        cdUntil = t + 0.4;
        send({ t: 'atk', slot, ox, oy, oz, dx, dy, dz });
        return;
      }
      if (wp.mag) {
        if (!it!.n) { if (spare(wp, ammo)) reload(); else if (t - lastDry > 0.4) { lastDry = t; sound('empty'); send({ t: 'atk', slot, ox, oy, oz, dx, dy, dz }); } return; }
        if (busy) busy = null;
        it!.n--;
      }
      cdUntil = t + wp.cd;
      swing++;
      if (wp.kind !== 'melee' || slot === PICK_SLOT) {
        const p = view.aimPoint(myId, touchMode ? 2.2 : 1.6, eyeSkip());
        dx = p.x - ox; dy = p.y - oy; dz = p.z - oz;
        const at = aimbot ? findTarget() : null;
        if (at) {
          // straight at them, or for things that fly: at where they'll be, and high enough to drop onto them
          const v = moving.get(at.id), fly = wp.speed ? at.d / wp.speed : 0;
          dx = at.x + (v?.vx ?? 0) * fly - ox; dz = at.z + (v?.vz ?? 0) * fly - oz;
          dy = at.y - oy + (wp.id === 'crossbow' ? 0 : wp.id === 'rocket' ? -0.6 : wp.speed ? 10 * fly * fly - 0.22 * at.d : 0);
        }
      }
      if (!(clogs(wp) && (clogged.get(myId) ?? 0) > hostTime())) sound(soundOf(it?.w ?? 0));
      send({ t: 'atk', slot, ox, oy, oz, dx, dy, dz });
      if (!wp.auto || t % 0.3 < 0.1) drawSlots();
      if (wp.kind === 'hit') pitch = Math.min(1.15, pitch + Math.min(0.022, wp.dmg * wp.pellets * 0.00022) * (view.fov / 70)); // a little kick
    }

    /** From your cloud: tiny zaps at whoever is under the crosshair. */
    function zap() {
      const t = now();
      if (t < cdUntil || phase !== 'fight' || !aloft) return;
      const ox = body.x, oy = body.y + 1.4, oz = body.z, at = aimbot ? findTarget() : null, p = at ?? view.aimPoint(myId, touchMode ? 2.2 : 1.6, eyeSkip());
      cdUntil = t + WEAPONS[ZAP].cd; swing++;
      sound(soundOf(ZAP));
      send({ t: 'atk', slot, ox, oy, oz, dx: p.x - ox, dy: p.y - oy, dz: p.z - oz });
    }

    // who to watch while you're out
    function shown(id: number): ShownP | null {
      for (let i = 0; i < others.length; i += PS) if (others[i] === id) return row(i);
      return null;
    }
    function row(i: number): ShownP | null {
      const r = roster.get(others[i]), ghost = !!r && !r.bot && !!others[i + 11];
      return r ? {
        id: others[i], me: false, name: r.name, look: r.look, x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100, pitch: others[i + 5] / 100,
        hp: others[i + 6], shield: others[i + 7], weapon: others[i + 8], swing: others[i + 10], dead: !!others[i + 11], mode: ghost ? MODE.foot : others[i + 12], low: ghost ? 0 : others[i + 13], ghost,
        team: r.team, mate: isMate(others[i]), clogged: !others[i + 11] && (clogged.get(others[i]) ?? 0) > hostTime(),
      } : null;
    }
    function nextWatch() {
      if (!myDead) return;
      const ids: number[] = [];
      for (let i = 0; i < others.length; i += PS) if (!others[i + 11] && others[i] !== myId) ids.push(others[i]);
      watchId = ids.length ? ids[(ids.indexOf(watchId) + 1) % ids.length] : -1;
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, watchYaw = 0, roarAt = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now(), dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const ht = hostTime();
      const ring = ringAt(tsunami, ht);
      if (phase === 'lobby' && myId >= 0 && screen.classList.contains('room')) { if (t - lastHud > 0.2) { lastHud = t; drawRoom(); } roomScene(dt); return; }
      if (!hud.hidden) {
        // it rises out of the sea before it starts to move
        view.setTsunami(ring, phase === 'start' || ring.r > 900 ? 0 : ring.i > 0 || ring.closing ? 1 : Math.max(0, 1 - ring.left / 40), phase !== 'start' && ring.r < 900);
        view.setWave(ht < surf[4] + 5 ? surf : null, ht);
      }
      if (hud.hidden || myId < 0) {
        view.setPeople([], dt);
        view.setTsunami({ x: 0, z: 0, r: 212 + Math.sin(t * 0.3) * 6, nx: 0, nz: 0, nr: 0 }, 1, false);
        view.setWave(null, 0);
        view.frame(dt, { x: Math.sin(t * 0.04 + 2) * 60, y: 38, z: Math.cos(t * 0.04 + 2) * 60, yaw: t * 0.04 + 5, pitch: -0.3, dist: 30, side: 0 });
        return;
      }
      const blocked = popOpen();
      let fwd = 0, side = 0, jump = false;
      if (!blocked && (!myDead || flying())) {
        if (keys.has('w') || keys.has('arrowup')) fwd += 1;
        if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
        // only the mouse turns the camera: the arrow keys walk, like W A S D
        if (keys.has('d') || keys.has('arrowright')) side += 1;
        if (keys.has('a') || keys.has('arrowleft')) side -= 1;
        if (stickId >= 0) { fwd = -stickY; side = stickX; }
        jump = keys.has(' ') || touchJump;
      }
      const ducked = !blocked && (keys.has('control') || touchLow || lowFresh);
      lowFresh = false;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      let mx = fx * fwd - fz * side, mz = fz * fwd + fx * side;
      const ml = Math.hypot(mx, mz);
      if (ml > 1) { mx /= ml; mz /= ml; }
      if (!myDead) {
        if (mode === MODE.surf) {
          // steer along the wave, and Space for a little hop
          slide += (side * 11 - slide) * Math.min(1, dt * 4);
          off = Math.max(-SURF_WIDE, Math.min(SURF_WIDE, off + slide * dt));
          if (jump && !hop && phase === 'start') { hopV = JUMP; sound('jump'); }
          hopV -= 16 * dt; hop = Math.max(0, hop + hopV * dt); if (!hop) hopV = 0;
          const s = surfer(surf, off, Math.min(ht, surf[4]));
          body.x = s.x; body.y = s.y + hop; body.z = s.z; body.vy = 0;
          if (phase === 'fight') { mode = MODE.fling; body.vy = FLING_UP; hop = hopV = 0; }
        } else if (mode === MODE.fling) {
          mode = fall(world, body, mode, surf[2] + mx * 0.35, surf[3] + mz * 0.35, false, dt);
          if (mode === MODE.glide) sound('pop');
        } else if (mode !== MODE.foot) {
          const was = mode;
          if (keys.has('shift') || (stickId >= 0 && fwd > 0.95)) airRun = true;
          if (airRun && ducked) slideNext = true;
          if (jumpFresh && !blocked) mode = chute(world, body, mode);
          mode = fall(world, body, mode, mx, mz, fwd > 0 && pitch < -0.7, dt);
          if (was !== mode) sound(mode === MODE.glide ? 'pop' : mode === MODE.dive ? 'jump' : 'thump');
        } else {
          const sprint = keys.has('shift') && fwd > 0 && !zoom || (stickId >= 0 && fwd > 0.95);
          // Ctrl: slide out of a sprint, or crouch. You stay down while there's no room to stand up.
          const down = !blocked && (keys.has('control') || touchLow);
          if (body.climb) { low = LOW.stand; sliding = null; airRun = slideNext = false; }
          else if (!body.ground) { if (sprint) airRun = true; if (airRun && ducked) slideNext = true; }
          else {
            airRun = sprint || !!sliding;
            if (slideNext && t >= slowUntil) { sliding = { dx: ml > 0.1 ? mx : fx, dz: ml > 0.1 ? mz : fz, v: SLIDE_V, free: true, held: jump }; low = LOW.slide; sound('slide'); }
            slideNext = false;
          }
          if (body.climb || sliding?.free) { /* nothing to change */ }
          else if (!down) { if (sliding || !low || !world.blocked(body.x, body.z, body.y)) { sliding = null; low = world.blocked(body.x, body.z, body.y) && low ? LOW.crouch : LOW.stand; } }
          else if (!low && body.ground) {
            if (sprint && t >= slowUntil) { sliding = { dx: mx, dz: mz, v: SLIDE_V }; low = LOW.slide; sound('slide'); }
            else low = LOW.crouch;
          }
          body.low = low > 0;
          const sp = PLAYER_SPEED * (low ? 0.5 : sprint ? 1.38 : zoom ? 0.6 : 1) * (t < slowUntil ? 0.45 : 1) * (busy?.kind === 'heal' ? 0.6 : 1);
          const climbing = !!body.climb;
          if (sliding?.held) { if (jump) jump = false; else sliding.held = false; }
          if (sliding) { if (!slideOn(world, body, sliding, mx, mz, jump, dt)) { sliding = null; low = LOW.crouch; if (jump) { low = LOW.stand; touchLow = false; } } }
          else if (step(world, body, mx, mz, jump, sp, dt)) sound('boing');
          if (body.climb && !climbing) sound('climb');
          if (Math.abs(kbx) + Math.abs(kbz) > 0.05) {
            const nx = body.x + kbx * dt, nz = body.z + kbz * dt;
            if (!world.blocked(nx, nz, body.y, undefined, low ? LOW_H : undefined)) { body.x = nx; body.z = nz; } else kbx = kbz = 0;
            const k = Math.exp(-dt * (body.ground ? 9 : 1.5));
            kbx *= k; kbz *= k;
          }
        }
      }
      if (myDead && !wasDead) { body = { ...body, vy: 0, ground: false }; kbx = kbz = 0; if (outEl.hidden) banner('☁️ Up you go!', cloudKeys, 5); sound('pop'); }
      wasDead = !!myDead;
      hud.classList.toggle('ri-gone', !!myDead);
      if (flying()) aloft = fly(world, body, yaw, pitch, fwd, side, blocked ? 0 : (jump ? 1 : 0) - (keys.has('control') ? 1 : 0), keys.has('shift') || stickId >= 0 && fwd > 0.95 ? SKY_FAST : SKY_SPEED, dt);
      if (mode === MODE.surf || myDead) airRun = slideNext = false;
      if (mode !== MODE.foot || myDead) { low = LOW.stand; sliding = null; touchLow = false; body.low = false; }
      dip += ((low === LOW.slide ? 0.75 : low ? 0.55 : 0) - dip) * Math.min(1, dt * 14);
      // steps are half a meter each: glide up them instead of hopping
      seenY = mode === MODE.foot && body.ground && Math.abs(body.y - seenY) < 1.2 ? seenY + (body.y - seenY) * Math.min(1, dt * 15) : body.y;
      jumpFresh = false;
      if (busy && busy.kind !== 'revive' && t >= busy.until) busy = null;
      // it's done when the host says so, and it stops if you walk away or do something else
      if (reviving >= 0 && (busy?.kind !== 'revive' || nearAlly() < 0 || !fallen.has(reviving))) stopReviving();
      if (!canBuild()) { building = -1; editing = null; }
      // while you shoot or zoom, the camera is pulled toward them; with the Aimbot mod it swings right onto them
      trackPeople(t);
      const target = !blocked ? findTarget() : null;
      if (target && (atkHeld || atkFresh || zoom)) {
        const c = view.camera.position, x = target.x - c.x, y = target.y - c.y, z = target.z - c.z, k = Math.min(1, dt * (aimbot ? 14 : 6)), turn = Math.atan2(x, z) - yaw;
        yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
        pitch += (Math.max(-1.35, Math.min(1.15, Math.atan2(y, Math.hypot(x, z)))) - pitch) * k;
      }
      crossEl.classList.toggle('lock', !!target);
      const cutting = editing ? world.builds.all.get(editing.id) ?? null : null;
      if (editing && (!cutting || Math.hypot((cutting.ix + 0.5) * TILE - body.x, (cutting.iz + 0.5) * TILE - body.z) > REACH + 2)) editing = null;
      if (editing && cutting) aimGrid(cutting);
      if (!blocked && (atkHeld || atkFresh) && editing && cutting) editClick(cutting);
      else if (autoConfirm && editing?.changed && !atkHeld) edit();
      else if (!blocked && (atkHeld || atkFresh) && building >= 0) place();
      // a quick press right after switching slots still counts
      else if (!blocked && (atkHeld || atkFresh)) { if (flying()) zap(); else attack(); }
      if (!atkHeld && (blocked || t >= cdUntil || cdUntil - t > 0.2)) atkFresh = false;
      // an empty gun reloads by itself
      if (!busy && building < 0 && !editing && t > cdUntil + 0.1 && held().mag && slots[slot]!.n === 0) reload();
      if (t - lastSend > 0.05) { lastSend = t; send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, pitch, slot: building >= 0 || editing ? PICK_SLOT : slot, m: mode, low: body.climb ? LOW.climb : low }, true); }

      const list: ShownP[] = [];
      let watched: ShownP | null = null;
      for (let i = 0; i < others.length; i += PS) {
        if (others[i] === myId) continue;
        const s = row(i);
        if (!s) continue;
        list.push(s);
        if (watching && myDead && s.id === watchId && !s.dead) watched = s;
      }
      const zooming = zoom && (myDead ? flying() : mode === MODE.foot);
      const scoped = zoom && !myDead && mode === MODE.foot && held().zoom <= 28;
      if (!scoped) list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: seenY, z: body.z, yaw, pitch, hp: myHp, shield: myShield, weapon: WEAPONS.indexOf(held()), swing, dead: !!myDead, ghost: flying(), mode: myDead ? MODE.foot : mode, low: body.climb ? LOW.climb : low, team: teamOf(myId), mate: false, clogged: !myDead && (clogged.get(myId) ?? 0) > ht });
      if (myDead && watching && !watched) nextWatch();
      view.setPeople(list, dt);
      view.setBuilds(dt);
      if (editing && cutting) {
        const turn = cutting.k === KIND.ramp;
        view.setSquares(turn ? null : cutting, editing.m, editing.over);
        view.setGhost(turn ? { ...cutting, d: editing.m } : null);
        view.setPreview(cutting.id, editing.m);
      } else {
        view.setSquares(null);
        const p = sent && world.builds.all.get(sent.id);
        if (sent && (!p || t > sent.until || sent.m === (p.k === KIND.ramp ? p.d : p.m))) sent = null;
        view.setPreview(sent?.id ?? -1, sent?.m);
        const s = building >= 0 ? spec() : null;
        view.setGhost(s && !world.builds.taken(s) ? s : null, !!s && mats >= costOf(s.k) && fits(s));
      }
      const heals = bases(), plan = building === KIND.base && !editing ? spec() : null;
      view.setBases([...heals, ...(plan && !world.builds.taken(plan) ? [{ ...baseAt(plan), mine: true }] : [])]);
      // little green sparks on whoever is being healed, while they stay dry
      const healed = (id: number, hp: number, x: number, y: number, z: number) => hp < maxHp(teamOf(id)) && Math.hypot(x - ring.x, z - ring.z) <= ring.r && heals.some(({ p }) => (p.owner === id || (teamOf(id) > 0 && teamOf(id) === teamOf(p.owner))) && inBase(p, x, y, z));
      const healing = phase === 'fight' && !myDead && mode === MODE.foot && healed(myId, myHp, body.x, body.y, body.z);
      lifeEl.classList.toggle('healing', healing);
      if (heals.length && phase === 'fight' && t > healAt) {
        healAt = t + 0.5;
        for (const q of list) if (!q.dead && q.mode === MODE.foot && healed(q.id, q.hp, q.x, q.y, q.z)) for (let i = 0; i < 3; i++) view.puff(q.x + Math.random() * 0.8 - 0.4, q.y + 0.5 + Math.random(), q.z + Math.random() * 0.8 - 0.4, 0x6fe070, 1, 0.07);
      }
      view.setChests(openChests);
      view.setProjectiles(pr);
      view.setFallen(phase === 'fight' ? [...fallen].filter(([id]) => id === myId || isMate(id)).map(([id, f]) => ({ id, name: nameOf(id), x: f.x, y: f.y, z: f.z, busy: f.by >= 0 })) : []);
      view.fov = zooming ? held().zoom : flying() ? 76 : (mode === MODE.dive || mode === MODE.fling) && !myDead ? 82 : mode === MODE.surf ? 76 : sliding ? 78 : 70;
      crossEl.classList.toggle('scope', scoped);
      crossEl.hidden = myDead ? !flying() : mode !== MODE.foot;
      if (watched) {
        let d = watched.yaw - watchYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); watchYaw += d * Math.min(1, dt * 6);
        view.frame(dt, { x: watched.x, y: watched.y, z: watched.z, yaw: watchYaw, pitch: -0.12, dist: watched.mode === MODE.foot ? 4.6 : 9 });
      } else view.frame(dt, { x: body.x, y: seenY, z: body.z, yaw, pitch, dist: flying() ? (zoom ? 2 : 5) : mode === MODE.surf || mode === MODE.fling ? 11 : mode !== MODE.foot ? 9 : scoped ? 0.1 : zoom ? 1.7 : 3.5, side: (mode === MODE.foot || flying()) && !scoped ? 0.75 : 0, up: 1.6 - dip, wave: !myDead && mode === MODE.surf });

      busyEl.hidden = !busy || !!myDead;
      if (busy) { busyEl.querySelector('b')!.textContent = busy.kind === 'reload' ? 'Reloading…' : busy.kind === 'revive' ? `Reviving ${nameOf(reviving)}…` : `Using ${held().name}…`; busyEl.querySelector<HTMLElement>('i')!.style.width = `${Math.min(100, ((t - busy.from) / (busy.until - busy.from)) * 100)}%`; }
      const stuck = myDead ? 0 : (clogged.get(myId) ?? 0) - ht;
      clogEl.hidden = stuck <= 0;
      if (stuck > 0) { const s = `${Math.ceil(stuck)}`, b = clogEl.querySelector('b')!; if (b.textContent !== s) b.textContent = s; }
      if (t - lastHud < 0.1) return;
      lastHud = t;
      drawTop(); drawSlots(); drawBuild(); drawAsk();
      const revEl = outEl.querySelector<HTMLElement>('.rev'), mine = fallen.get(myId);
      if (revEl) {
        const s = mine && myDead ? mine.by >= 0 ? `❤️ ${nameOf(mine.by)} is reviving you!` : `❤️ An ally can revive you (${Math.max(0, Math.ceil(mine.until - ht))}s)` : '';
        revEl.hidden = !s;
        if (revEl.textContent !== s) revEl.textContent = s;
      }
      const ally = reviving < 0 ? nearAlly() : -1;
      const near = phase === 'fight' ? nearThing() : null, friendly = askable(!!near), E = `<b>${touchMode ? '✋' : 'E'}</b>`, F = touchMode ? '✏️' : 'F';
      const climbable = canBuild() && body.ground && building < 0 && !low && !!ledgeAhead(world, body, Math.sin(yaw), Math.cos(yaw));
      const say = editing ? `${autoConfirm ? '' : `<b>${F}</b>`}${cutting?.k === KIND.ramp ? 'Click to turn the ramp' : `${touchMode ? 'Hold 💥 and swipe' : 'Click or swipe'} the squares to cut out`}${autoConfirm ? '' : `, then ${F} to finish`}${touchMode || cutting?.k === KIND.ramp ? '' : ' · right-click fills it back in'}` : reviving >= 0 ? '' : ally >= 0 ? `${E}Hold to revive <span style="color:#ffb3c6">${esc(nameOf(ally))}</span>` : friendly ? `${E}Ask <span style="color:#8dff9a">${esc(friendly.name)}</span> to be friends` : !near ? climbable ? `<b>${touchMode ? '⤒' : 'Space'}</b>Climb up` : '' : near.k === 'chest' ? `${E}Open the chest` : `${E}${near.swap ? `Swap ${esc(WEAPONS[slots[gunSlot]?.w ?? 0].name)} for` : 'Take'} <span style="color:${RARITY[near.r].color}">${WEAPONS[near.w].icon} ${esc(WEAPONS[near.w].name)}</span>`;
      promptEl.hidden = !say;
      hintEl.hidden = !!editing; // they'd be on top of each other
      if (promptEl.dataset.t !== say) { promptEl.dataset.t = say; promptEl.innerHTML = say; }
      for (const [k, v, max] of [['sh', myShield, SHIELD_MAX], ['hp', Math.max(0, myHp), maxHp(teamOf(myId))]] as const) {
        const bar = lifeEl.querySelector<HTMLElement>(`.${k}`)!, was = Number(bar.dataset.v ?? v);
        if (bar.dataset.v === String(v) && bar.dataset.m === String(max)) continue;
        bar.dataset.m = String(max);
        bar.dataset.v = String(v);
        bar.style.setProperty('--v', `${(v / max) * 100}%`); // the pale strip behind catches up later, so you see what you lost
        bar.querySelector('b')!.textContent = String(v);
        bar.classList.toggle('none', !v);
        bar.classList.remove('up', 'down');
        void bar.offsetWidth;
        if (v !== was) bar.classList.add(v > was ? 'up' : 'down');
      }
      lifeEl.classList.toggle('low', myHp < maxHp(teamOf(myId)) * 0.3);
      const gap = ring.r - Math.hypot(body.x - ring.x, body.z - ring.z), wet = phase === 'fight' && !myDead && mode === MODE.foot && gap < 0;
      el.classList.toggle('in-water', wet);
      if (phase === 'fight' && !myDead && gap < 40 && ring.closing && t > roarAt) { roarAt = t + 1.1; sound(gap < 14 ? 'roar' : 'roarfar'); }
      el.classList.toggle('cold', t < slowUntil);
      if (mode === MODE.foot && !myDead) { const p = world.placeAt(body.x, body.z); if (p && p.name !== lastPlace) { lastPlace = p.name; banner(`${p.icon} ${p.name}`, '', 2); } }
      const next = outEl.querySelector<HTMLElement>('.go');
      if (next) next.hidden = !(host && phase === 'fight' && host.humansIn() === 0);
      if (mapEl.hidden) { const at = watched ?? body; drawMap(mini, at.x, at.z, world.S > 1 ? 230 : 150, false); } else drawMap(mapEl.querySelector('canvas')!, 0, 0, world.edge * 2, true);
    }
    raf = requestAnimationFrame(frame);

    // for testing by hand and in scripts
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('ritest')) {
      (window as unknown as { __ri: unknown }).__ri = {
        host: () => host, view, me: () => ({ ...body, mode, yaw, pitch, slot, slots, ammo, mats, building, editing, low, locked, aimbot, aloft, watching, hp: myHp, shield: myShield, dead: myDead, phase, myId, reviving, fallen: [...fallen] }),
        go: (x: number, z: number, y?: number, ya = yaw, pi = pitch) => { mode = MODE.foot; yaw = ya; pitch = pi; body = { x, y: y ?? world.floorAt(x, z, 60), z, vy: 0, ground: true }; },
        stop: () => cancelAnimationFrame(raf), frame,
      };
    }

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('royale');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('royale');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (ticket?.mode === 'host') void startHosting(20); // a party has already gathered
    else if (takeForceHost(GAME_ID)) void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      screen.innerHTML = `<div class="ri-card">${title}<p class="ri-spin">Joining…</p></div>`;
      startJoining(c).catch(() => { toast('Couldn’t join that game'); startOrLobby(); });
    } else startOrLobby();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      leaveSession();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('blur', onBlur);
      removeEventListener('beforeunload', guard);
      (navigator as unknown as { keyboard?: { unlock?: () => void } }).keyboard?.unlock?.();
      removeEventListener('mouseup', onUp);
      removeEventListener('pointerup', onDrop);
      removeEventListener('pointermove', onDrag);
      removeEventListener('pointercancel', onDrop);
      removeEventListener('mousemove', onMouse);
      removeEventListener('resize', onResize);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;

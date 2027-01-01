// Mythmash Academy, from Tim's idea page: "Learn every kind of hero. Then save the school." A floating academy
// where 8 towers each teach a kind of hero (knight, racer, beast tamer, builder, spellcaster, inventor, bard and
// ranger) and you can switch classes any time. Year One: your first day, a field trip to the Jade Ruins, the Grand
// Tourney, and Vesper's attack on the academy, with her sad story at the end.
//
// Up to 8 students (bot classmates fill the empty seats). Multiplayer is the hub's usual: auto-join or a lobby
// (⚙️ Settings), 📱 QR codes and room codes, Party tickets, Shift+click to host.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import {
  BEASTS, BEAT_LEN, CLASSES, CUP_GOAL, ENEMIES, HOUSES, LESSONS, MAX_LEVEL, NPC_LINES, QUIZ, ROBES, ROBE_LOCK, ROBE_NAMES, SCENES, STEP, STEPS,
  WIN_BONUS, Z, ZONE_ICONS, ZONE_NAMES, classOf, xpFor, type Line, type ZoneId,
} from './data';
import { Host, MAX_PLAYERS, PS, ES, type Progress, type ToFriend, type ToHost, type ZoneState } from './sim';
import { View, type Cine, type ShownP } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { isMuted, music, setMuted, sound } from './audio';
import { step, type Body } from './world';
import {
  BEAST_FORMS, BEAST_POWER, BOND_AT, BOONS, FLOOR_GOAL, FLOOR_ICON, MARKS, MAX_MASTERY, SKILL2, TALENTS, TALENT_AT, bondStage, cleanKit, floorKind, floorName,
  masteryLevel, type Kit,
} from './underhall';

const GAME_ID = 'mythmash';
const TITLE = 'Mythmash Academy';
const NAME_KEY = 'mythmash-name';
const SAVE_KEY = 'mythmash-v1';
const BOTS_KEY = 'mythmash-bots';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

interface Save { cls: number; lvl: number; xp: number; robe: number; beast: number; unlocked: number; story: Progress; quizAt: number; mast: number[]; tal: number[]; bond: number[]; petAt: number; prev: number; tips: Record<string, boolean> }
function loadSave(): Save {
  const d: Save = { cls: -1, lvl: 1, xp: 0, robe: 0, beast: -1, unlocked: 0, story: { step: 0, unlocked: 0 }, quizAt: 0, mast: Array(8).fill(0), tal: Array(16).fill(0), bond: Array(4).fill(0), petAt: 0, prev: -1, tips: {} };
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) return { ...d, ...(JSON.parse(raw) as Partial<Save>) }; } catch { /* start fresh */ }
  return d;
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="mm">
      <canvas class="mm-canvas"></canvas>
      <div class="mm-hurt"></div>
      <div class="mm-hud" hidden>
        <div class="mm-quest mm-box"></div>
        <div class="mm-top"><div class="mm-bossbar" hidden><b></b><div class="mm-bar"><i></i></div></div><div class="mm-race" hidden></div></div>
        <div class="mm-right"><div class="mm-btns"><button data-a="invite" title="Invite friends">📱</button><button data-a="mute" title="Sound">🔊</button><button data-a="menu" title="Menu">☰</button></div><div class="mm-party mm-box"></div><div class="mm-cup mm-box"></div></div>
        <div class="mm-me mm-box"><div class="mm-who"></div><div class="mm-bar mm-hpbar"><i></i><span></span></div><div class="mm-bar mm-xpbar"><i></i></div></div>
        <div class="mm-skills"></div>
        <div class="mm-cross"></div>
        <div class="mm-toasts"></div>
        <div class="mm-banner" hidden></div>
        <div class="mm-down" hidden></div>
        <div class="mm-prompt" hidden></div>
        <div class="mm-touch"><div class="mm-stick"><i></i></div><button class="mm-tjump">⤒</button><button class="mm-tuse">✋</button><button class="mm-tswap">🔄</button><button class="mm-tsp">✨</button><button class="mm-tsp2">🌟</button><button class="mm-tatk">⚔️</button></div>
        <div class="mm-hint"></div>
        <div class="mm-boons" hidden></div>
        <div class="mm-beat" hidden><div class="mm-lanes"></div><div class="mm-beatline"></div><div class="mm-beatscore"></div></div>
      </div>
      <div class="mm-talk" hidden><div class="mm-talkbox"><b class="mm-talkwho"></b><p class="mm-talktext"></p><div class="mm-talkbtns"><button data-a="skip">Skip ⏭</button><span>Click, E or Space ▶</span></div></div></div>
      <div class="mm-pop" hidden></div>
      <div class="mm-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.mm')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.mm-canvas');
    const hud = $('.mm-hud'), screen = $('.mm-screen'), questEl = $('.mm-quest'), partyEl = $('.mm-party'), meEl = $('.mm-me'), skillsEl = $('.mm-skills');
    const toastsEl = $('.mm-toasts'), bannerEl = $('.mm-banner'), downEl = $('.mm-down'), promptEl = $('.mm-prompt'), hintEl = $('.mm-hint'), hurtEl = $('.mm-hurt');
    const bossEl = $('.mm-bossbar'), raceEl = $('.mm-race'), popEl = $('.mm-pop'), talkEl = $('.mm-talk'), talkWho = $('.mm-talkwho'), talkText = $('.mm-talktext');
    const cupEl = $('.mm-cup'), beatEl = $('.mm-beat'), boonsEl = $('.mm-boons');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);
    $<HTMLButtonElement>('[data-a="mute"]').textContent = isMuted() ? '🔇' : '🔊';

    const view = new View(canvas, touchMode);
    view.setZone(Z.academy);
    let alive = true;
    const save = loadSave();
    const kit = (): Kit => cleanKit({ m: save.mast.map((x) => masteryLevel(x).level), t: save.tal, b: save.bond.map(bondStage) });
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };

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
    // Beat Keeper (the Bard tower's lesson): the song on this screen
    let beat: { notes: { t: number; lane: number; el: HTMLElement | null; done: boolean }[]; score: number; streak: number; sent: boolean; started: boolean; lastJudge: string } | null = null;
    const roster = new Map<number, { name: string; look: Character; bot: boolean; cls: number; robe: number; beast: number; lvl: number; house: number }>();
    let others: number[] = [], es: number[] = [], pr: number[] = [], bs: number[] = [], ts: number[] = [];
    let zs: ZoneState | null = null;
    let racePlaces: string[] = [];
    let myHp = 100, myMax = 100, myDown = 0, myFlags = 0, shownHp = NaN;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));

    let body: Body = { x: 0, y: 0, z: 9, vy: 0, ground: true };
    let yaw = Math.PI, pitch = -0.18, camDist = 5.4;
    let kbx = 0, kbz = 0, dashT = 0, dashX = 0, dashZ = 0;
    let atkCd = 0, spCd = 0, sp2Cd = 0, clsCd = 0, swing = 0;
    let myBoons: number[] = [], offer: number[] = [], offerLeft = 0;
    let myCls = save.cls >= 0 ? save.cls : 0;

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Student ${Math.floor(Math.random() * 900 + 100)}`;
    let botFill = Math.max(0, Math.min(7, Number(localStorage.getItem(BOTS_KEY) ?? 3)));

    // ---------- story dialogue ----------
    let talkQueue: Line[] = [];
    let talkScene = '';
    let talkHost = false;
    let typeT = 0;
    let cine: Cine | null = null;
    let cineT = 0;
    const talking = () => !talkEl.hidden;
    function playScene(id: string, fromHost: boolean) {
      const lines = SCENES[id] ?? NPC_LINES[id];
      if (!lines?.length) { if (fromHost) host?.sceneDone(); return; }
      if (talking()) {
        // already talking: add these lines after
        talkQueue.push(...lines);
        talkHost = talkHost || fromHost;
        return;
      }
      talkQueue = [...lines];
      talkScene = id;
      talkHost = fromHost;
      talkEl.hidden = false;
      document.exitPointerLock?.();
      send({ t: 'busy', on: true });
      cine = null;
      cineT = 0;
      nextLine();
    }
    function nextLine() {
      const l = talkQueue.shift();
      if (!l) { endTalk(); return; }
      talkWho.textContent = l.who;
      talkWho.style.color = l.color ?? '#fff';
      talkWho.hidden = !l.who;
      talkText.textContent = '';
      talkText.dataset.full = l.text;
      talkText.classList.toggle('narr', !l.who);
      typeT = 0;
      sound('talk');
    }
    function advanceTalk() {
      const full = talkText.dataset.full ?? '';
      if (talkText.textContent!.length < full.length) { talkText.textContent = full; return; }
      sound('click');
      nextLine();
    }
    function endTalk() {
      talkEl.hidden = true;
      cine = null;
      send({ t: 'busy', on: false });
      if (talkHost) host?.sceneDone();
      if (talkScene === 'intro' && host) host.begin();
      if (talkScene === 'vesperEnd') { recordStat(GAME_ID, 'Year One finished'); banner('🎓 End of Year One', 'Thanks for playing! Keep exploring the academy.'); sound('win'); }
      talkScene = '';
      talkHost = false;
    }

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': setState(m.z); break;
        case 'roster':
          roster.clear();
          for (const [id, name, look, bot, cls, robe, beast, lvl, house] of m.ps) roster.set(id, { name, look, bot: !!bot, cls, robe, beast, lvl, house: house ?? 0 });
          {
            const me = roster.get(myId);
            // in a lesson everyone plays that tower's class for a bit: don't save it as your own
            if (me && me.cls !== myCls) { myCls = me.cls; if (!zs || zs.lesson < 0) { save.cls = myCls; persist(); } drawSkills(); drawMe(); }
            if (me && me.beast !== save.beast && me.beast >= 0) { save.beast = me.beast; persist(); }
          }
          drawParty();
          break;
        case 's': {
          const off = m.time - now();
          clockOffset = clockOffset === null ? off : Math.max(clockOffset - 0.02, Math.min(off, clockOffset + 0.5) * 0.1 + clockOffset * 0.9);
          others = m.ps; es = m.es; pr = m.pr; bs = m.bs; ts = m.ts;
          for (let i = 0; i < m.ps.length; i += PS) {
            if (m.ps[i] !== myId) continue;
            const hp = m.ps[i + 5];
            if (hp < myHp - 0.5 && !myDown) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 90); }
            myHp = hp; myMax = m.ps[i + 6];
            const wasDown = myDown;
            myDown = m.ps[i + 8];
            myFlags = m.ps[i + 10];
            if (myDown && !wasDown) { sound('ko'); recordStat(GAME_ID, 'Times knocked out'); }
          }
          break;
        }
        case 'fx': onFx(m); break;
        case 'toast': toast(m.text); break;
        case 'scene': if (m.id !== 'intro') playScene(m.id, !!host); break;
        case 'say': playScene(m.id, false); break;
        case 'ui': openUi(m.k); break;
        case 'tp': body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: true }; kbx = kbz = 0; dashT = 0; yaw = m.yaw; break;
        case 'kb': body.vy = Math.max(body.vy, m.vy); body.ground = false; kbx += m.vx; kbz += m.vz; break;
        case 'cd': spCd = now() + m.q; sp2Cd = now() + m.r; drawSkills(); break;
        case 'boons': myBoons = m.have; offer = m.pick; offerLeft = m.left; drawBoons(); if (offer.length) showBoons(); break;
        case 'xp': gainXp(m.n); recordStat(GAME_ID, 'Enemies beaten'); break;
        case 'lessonEnd': showLessonEnd(m); break;
        case 'race': {
          racePlaces = m.places;
          drawRace();
          if (m.done) {
            const mine = racePlaces.indexOf(savedName);
            showRaceResults(mine);
            partyRoundOver(GAME_ID);
          }
          break;
        }
      }
    }

    function setState(s: ZoneState) {
      const was = zs;
      zs = s;
      if (!was || was.zone !== s.zone || was.lesson !== s.lesson || was.floor !== s.floor) {
        view.setZone(s.zone, s.lesson, s.floor);
        music(s.zone === Z.under ? 6 : s.zone);
        if (s.zone !== Z.under) { myBoons = []; offer = []; offerLeft = 0; }
        drawBoons();
        if (s.lesson >= 0) { const L = LESSONS[s.lesson]; banner(`${L.icon} ${L.name}`, L.about); toast(`📖 ${L.how}`); }
        else if (s.zone === Z.under) {
          const k = floorKind(s.floor);
          banner(`${FLOOR_ICON[k]} Floor ${s.floor}`, floorName(s.floor));
          recordBest(GAME_ID, 'Deepest Ember Hall floor', s.floor);
          if (!save.tips.combo) { save.tips.combo = true; persist(); toast(`🤝 **Combos:** hit an enemy, press ${touchMode ? '🔄' : 'X'} to switch class, then use a skill!`); }
        } else banner(`${ZONE_ICONS[s.zone]} ${ZONE_NAMES[s.zone]}`, s.zone === Z.siege && !s.replay ? 'Protect the Heartstone!' : s.zone === Z.tourney ? 'Race to the golden trophy!' : '');
        racePlaces = [];
        beat = null;
        beatEl.hidden = true;
        if (!was || was.lesson !== s.lesson || was.zone !== s.zone) closePop();
      }
      view.eggFrac = s.lesson === 3 && s.heartMax ? s.heart / s.heartMax : 1;
      view.runesLit = s.runes;
      view.doorOpen = !s.door;
      view.calm = s.calm;
      view.tamed = s.zone === Z.ruins && s.stage >= 3;
      view.heartFrac = s.heartMax ? s.heart / s.heartMax : 1;
      if (view.world) { if (s.door) view.world.flags.add('door'); else view.world.flags.delete('door'); }
      if (s.unlocked !== save.unlocked) { save.unlocked |= s.unlocked; persist(); }
      if (host) { save.story = { step: s.step, unlocked: s.unlocked, cup: [...s.cup], deep: s.deep }; persist(); }
      if (was && was.step !== s.step && s.step === STEP.free) recordBest(GAME_ID, 'Chapters finished', 4);
      if (was && was.step !== s.step && s.step === STEP.home) { recordBest(GAME_ID, 'Chapters finished', 6); recordStat(GAME_ID, 'Year Two finished'); }
      drawQuest();
    }

    function gainXp(n: number, study = false) {
      save.xp += n;
      if (!study) {
        // the class you're playing gets better at being itself, and your beast likes you more
        const i = myCls, was = masteryLevel(save.mast[i]).level, before = JSON.stringify(kit());
        save.mast[i] += n;
        const lv = masteryLevel(save.mast[i]).level;
        if (lv > was) {
          const c = CLASSES[i];
          sound('level');
          banner(`${'⭐'.repeat(lv)} ${c.name}`, TALENT_AT.includes(lv) ? `New talent! Press ${touchMode ? '🎓' : 'T'} to pick it.` : lv >= MAX_MASTERY ? 'Master! 10% more damage, and a golden robe is waiting in your wardrobe.' : 'Mastery star earned.');
          if (lv >= MAX_MASTERY) recordStat(GAME_ID, 'Classes mastered');
        }
        if (save.beast >= 0) growBeast(n);
        if (JSON.stringify(kit()) !== before) send({ t: 'kit', kit: kit() });
      }
      let leveled = false;
      while (save.lvl < MAX_LEVEL && save.xp >= xpFor(save.lvl)) { save.xp -= xpFor(save.lvl); save.lvl++; leveled = true; }
      if (leveled) {
        banner(`⭐ Level ${save.lvl}!`, 'More health and damage for every class.');
        sound('level');
        send({ t: 'lvl', lvl: save.lvl });
        recordBest(GAME_ID, 'Highest level', save.lvl);
        view.sparkle(body.x, body.y + 1, body.z, 0xffe066, 24);
      }
      persist();
      drawMe();
    }

    function growBeast(n: number) {
      const b = save.beast, was = bondStage(save.bond[b]);
      save.bond[b] += n;
      const s = bondStage(save.bond[b]);
      if (s <= was) return;
      const p = view.petPos(myId);
      if (p) { view.beam(p.x, p.y, p.z, 0xffe27a, 10); view.sparkle(p.x, p.y, p.z, 0xffe27a, 30); }
      banner(`${BEASTS[b].icon} ${BEAST_FORMS[b][s]}!`, `Your beast grew! ${BEAST_POWER[b]}.`);
      sound('tamed');
      recordStat(GAME_ID, 'Beasts grown');
    }

    const near = (x: number, z: number, r = 28) => Math.hypot(x - body.x, z - body.z) < r;
    const PROJ_SOUND = ['bolt', 'spark', 'note', 'arrow', 'bolt', 'whack', 'click', 'arrow'];
    function onFx(m: Extract<ToFriend, { t: 'fx' }>) {
      const { x, y, z } = m;
      switch (m.k) {
        case 'hit':
          view.puff(x, y, z, 0xffffff, 1.6, 0.08);
          view.text(x, y + 0.4, z, `${m.r}`, m.c === myId ? '#ffe066' : m.c === -2 ? '#7ae8ff' : '#ffffff', m.c === myId ? 0.62 : 0.45);
          if (m.c === myId || near(x, z, 10)) sound('whack');
          break;
        case 'hurt':
          view.text(x, y + 0.6, z, `-${m.r}`, '#ff6a5a', 0.5);
          if (m.c === myId) sound('hurt');
          break;
        case 'boom': view.boom(x, y, z, m.r ?? 3); if (near(x, z, 40)) sound('boom'); break;
        case 'nova': view.ring(x, y, z, m.r ?? 6, 0xff7a2a, 0.6); view.boom(x, y + 0.5, z, 1.5, 0xff8a3a); for (let i = 0; i < 20; i++) view.puff(x, y + 0.4, z, 0xffa040, 6, 0.12); sound('nova'); break;
        case 'heal': view.ring(x, y, z, m.r ?? 9, 0xff7ad0, 0.9); view.sparkle(x, y, z, 0x7aff9a, 26); sound('heal'); if (near(x, z, 9)) view.text(body.x, body.y + 2.2, body.z, '+45 💖', '#7aff9a', 0.6); break;
        case 'slam': view.ring(x, y, z, m.r ?? 7, 0x8a6a4a, 0.7); for (let i = 0; i < 30; i++) view.puff(x + (Math.random() - 0.5) * 8, y + 0.2, z + (Math.random() - 0.5) * 8, 0x9a8a7a, 4, 0.3); sound('slam'); shake(0.6); break;
        case 'warn': view.warn(x, y, z, m.r ?? 7, m.n ?? 1.5); sound('warn'); break;
        case 'ko':
          for (let i = 0; i < (m.r ?? 1) * 14; i++) view.puff(x, y, z, (m.n ?? -1) >= 0 ? (ENEMIES[m.n!]?.id === 'shade' ? 0x8a3aff : 0x9ad8c0) : 0xffffff, 3 + (m.r ?? 1), 0.12 * (m.r ?? 1));
          if ((m.n ?? -1) >= 0 && near(x, z, 30)) sound('enemyko');
          if ((m.r ?? 1) > 2) { shake(0.8); view.beam(x, 0, z, 0x7affe0, 20); }
          break;
        case 'swing': if (m.c !== myId && near(x, z, 14)) sound('swing'); view.ring(x, y - 1, z, 1.2, 0xffffff, 0.25, 1); break;
        case 'shoot': if (m.c !== myId && near(x, z, 18)) sound(PROJ_SOUND[m.n ?? 0] ?? 'bolt'); break;
        case 'dash': for (let i = 0; i < 14; i++) view.puff(x, y, z, 0xffe066, 3, 0.1); if (m.c !== myId) sound('dash'); break;
        case 'bash': view.ring(x, y, z, m.r ?? 3.8, 0x4a8cff, 0.5); for (let i = 0; i < 12; i++) view.puff(x, y + 0.3, z, 0xbcd8ff, 4, 0.12); sound('bash'); if (m.c === myId) shake(0.25); break;
        case 'pounce': view.sparkle(x, y, z, 0x7aff9a, 16); sound('pounce'); break;
        case 'build': view.sparkle(x, y, z, 0xff9a3a, 16); sound('build'); break;
        case 'rune': view.beam(x, 0, z, 0x40ffc0, 18); view.sparkle(x, y, z, 0x7affe0, 30); sound('rune'); break;
        case 'calm': view.text(x + (Math.random() - 0.5) * 2, y + 1.5, z, '💗', '#ff9ad8', 0.7); sound('calm'); break;
        case 'spawn': for (let i = 0; i < 10; i++) view.puff(x, y + 0.5, z, ENEMIES[m.n ?? 0]?.id === 'shade' || ENEMIES[m.n ?? 0]?.id === 'shadowknight' || ENEMIES[m.n ?? 0]?.id === 'vesper' ? 0x6a2aaa : 0x8ac0a0, 2.5, 0.18); break;
        case 'trophy': view.beam(x, y - 1, z, 0xffd040, 16); view.sparkle(x, y, z, 0xffd040, 40); sound('trophy'); break;
        case 'heart': for (let i = 0; i < 3; i++) setTimeout(() => view.text(x, y + i * 0.3, z, '💗', '#ff9ad8', 0.6), i * 150); sound('heart'); break;
        case 'combo': {
          const k = MARKS[m.n ?? 0], col = parseInt(k.color.slice(1), 16);
          view.ring(x, y - 0.6, z, 3, col, 0.5);
          view.flash(x, y, z, col, 50, 12, 0.35);
          for (let i = 0; i < 16; i++) view.puff(x, y, z, i % 2 ? col : 0xffffff, 5, 0.13);
          view.text(x, y + 1, z, `${k.icon} ${k.name.toUpperCase()}!`, k.color, 0.95);
          if (near(x, z, 34)) sound('combo');
          if (m.c === myId) {
            shake(0.35);
            recordStat(GAME_ID, 'Combos');
            if (!save.tips[`m${m.n}`]) { save.tips[`m${m.n}`] = true; persist(); toast(`🤝 **Combo!** ${k.icon} ${k.name}: ${k.about}.`); }
          }
          break;
        }
        case 'zap': view.zap(x, y, z, m.r ?? x, m.c ?? y, m.n ?? z); if (near(x, z, 24)) sound('zap'); break;
        case 'blast': view.boom(x, y + 0.4, z, m.r ?? 3, 0xff7a2a); if (near(x, z, 26)) sound('nova'); break;
        case 'wave': view.wave(x, y, z, m.r ?? 20, m.n ?? 3); sound('nova'); if (!save.tips.wave) { save.tips.wave = true; persist(); toast('🔥 **Jump** over the rings of fire!'); } break;
        case 'frost': view.ring(x, y, z, m.r ?? 5, 0x9ae0ff, 0.8); for (let i = 0; i < 26; i++) view.puff(x + (Math.random() - 0.5) * 8, y + Math.random() * 2, z + (Math.random() - 0.5) * 8, 0xd8f4ff, 1.5, 0.14); if (near(x, z)) sound('frost'); break;
        case 'well': view.well(x, y, z, m.n ?? 2); if (near(x, z)) sound('well'); break;
        case 'drum': for (const [d, r] of [[0, 5], [140, 8], [280, 12]]) setTimeout(() => { if (alive) view.ring(x, y, z, r, 0xff6fb0, 0.6); }, d); if (near(x, z)) sound('drum'); break;
        case 'spin': view.ring(x, y, z, m.r ?? 3, 0xffe066, 0.25); if (near(x, z, 18)) sound('swing'); break;
        case 'howl': view.ring(x, y, z, m.r ?? 5, 0x3fcf6a, 0.7); if (near(x, z)) sound('howl'); break;
        case 'guard': view.ring(x, y, z, (m.r ?? 1) + 1, 0xe8f0ff, 0.35); if (near(x, z, 20)) sound('guard'); break;
        case 'door': sound('door'); shake(1); break;
        case 'poof': for (let i = 0; i < 18; i++) view.puff(x, y, z, i % 2 ? 0xc08aff : 0xffffff, 3, 0.14 * (m.r ?? 1)); sound('poof'); break;
      }
    }

    let shakeT = 0;
    const shake = (s: number) => { shakeT = Math.max(shakeT, s); };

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

    const hiMsg = () => ({ name: savedName, look: getCharacter(), cls: myCls, lvl: save.lvl, robe: save.robe, beast: save.beast, kit: kit() });

    async function startHosting(fresh = false) {
      leaveSession();
      if (fresh) { save.story = { step: 0, unlocked: save.unlocked, deep: save.story.deep }; persist(); }
      host = new Host({ step: save.story.step, unlocked: save.story.unlocked | save.unlocked, cup: save.story.cup, deep: save.story.deep });
      host.botFill = botFill;
      host.onProgress = (p) => { save.story = p; save.unlocked |= p.unlocked; persist(); };
      const h = hiMsg();
      myId = host.join(h.name, h.look, h);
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
      if (host.s.step === 0) startIntro();
      else if (save.cls < 0) { save.cls = 0; persist(); }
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
            id = host.join(m.name, m.look, m);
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
        stopListing = listMe(code, `${savedName}'s class`, () => host?.humans() ?? 1);
        partyHosted(GAME_ID, code);
        drawParty();
      } catch (err) {
        console.warn('Mythmash: could not open the game to friends', err);
        toast('Playing with bot classmates (friends can’t join right now)');
      }
    }

    function startIntro() {
      // the airship drifts in through the clouds while the narrator talks
      playScene('intro', true);
      cine = { px: 30, py: 26, pz: 150, lx: 0, ly: 12, lz: 0 };
      cineT = 0;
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
        toast(autoJoinOn() ? 'The host left. Finding another class…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', ...hiMsg() });
      showGame();
      if (save.cls < 0) { save.cls = 0; persist(); }
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { link.close(); friend = null; if (autoJoinOn()) void autoStart(true); else showLobby('That class is full.'); } }, 1500);
    }

    function leaveSession() {
      clearInterval(hostTimer); clearInterval(snapTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear();
      others = []; es = []; pr = []; bs = []; ts = []; code = ''; myId = -1; clockOffset = null; zs = null;
      myDown = 0;
      talkEl.hidden = true; talkQueue = [];
      myBoons = []; offer = []; offerLeft = 0; boonsEl.hidden = true;
      closePop();
    }

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    const title = `<h1><span>MYTHMASH</span> ACADEMY<small>LEARN EVERY KIND OF HERO. THEN SAVE THE SCHOOL.</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      music(0);
      const st = STEPS[Math.max(0, Math.min(STEPS.length - 1, save.story.step))];
      screen.innerHTML = `<div class="mm-card mm-lobby">${title}
        <label class="mm-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="mm-go" data-l="host">${save.story.step > 0 ? 'Continue my school year' : 'Start my first day'}<small>${save.story.step > 0 ? esc(`${st.chapter}: ${st.goal}`) : 'Friends can join you; bot classmates fill the rest'}</small></button>
        <button class="mm-ghost" data-l="auto">Join any class that's playing</button>
        <div class="mm-join"><input class="mm-codein" maxlength="12" placeholder="ROOM CODE"><button data-l="code">Join</button></div>
        <div class="mm-online"><b>Classes playing online</b><div class="mm-online-list">Looking…</div></div>
        <p class="mm-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        ${save.story.step > 0 ? '<button class="mm-ghost mm-small" data-l="fresh">Start Year One over</button>' : ''}
        <p class="mm-tip">Up to 8 students. Tip: hold Shift when you click the game to host right away.</p>
        <button class="mm-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.mm-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.mm-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.mm-name input')!;
      nameIn.onchange = () => { savedName = nameIn.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
      let busy = false;
      const join = (c: string) => {
        if (busy || !c) return;
        busy = true; say('Joining…');
        startJoining(c).catch((err) => { busy = false; say(err instanceof Error ? err.message : 'Couldn’t join that class'); });
      };
      card.onclick = (e) => {
        const t = e.target as HTMLElement;
        const c = t.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (c) { join(c); return; }
        const a = t.closest<HTMLElement>('[data-l]')?.dataset.l;
        if (a === 'exit') onExit();
        else if (busy) return;
        else if (a === 'host') { busy = true; void startHosting(); }
        else if (a === 'fresh') { if (confirmFresh(card)) { busy = true; void startHosting(true); } }
        else if (a === 'auto') { busy = true; void autoStart(); }
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.mm-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.mm-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} / ${MAX_PLAYERS}</span></button>`).join('')
          : '<i>No classes online right now. Host one!</i>';
      }).catch(() => { const list = card.querySelector('.mm-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    // a second click on the same button confirms (no browser pop-ups)
    let freshArmed = 0;
    function confirmFresh(card: HTMLElement) {
      if (Date.now() - freshArmed < 4000) return true;
      freshArmed = Date.now();
      const b = card.querySelector<HTMLElement>('[data-l="fresh"]') ?? card.querySelector<HTMLElement>('[data-a="fresh"]');
      if (b) b.textContent = 'Click again to start over (your level and class stay)';
      return false;
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      music(0);
      screen.innerHTML = `<div class="mm-card">${title}<p class="mm-spin">Looking for a class to join…</p>
        <button class="mm-ghost" data-a="host-now">Start my own school year</button><button class="mm-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => { cancelled = true; onExit(); };
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.mm-spin')!.textContent = `Joining ${g.name}…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Mythmash: could not look for classes', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawSkills(); drawMe(); drawParty(); drawQuest();
      hintEl.textContent = touchMode
        ? 'Left: move · drag right: look · ⚔️ attack · ✨ 🌟 skills · ✋ talk / use · 🔄 swap class · 🎓 all classes'
        : 'Click to look around · Click attack · Q and R skills · X swap to your last class · C all classes · T talents · E talk / use · Space jump · Shift run';
      setTimeout(() => { hintEl.textContent = ''; }, 16000);
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'mm-toast';
      t.innerHTML = fmt(text);
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 4200);
      setTimeout(() => t.remove(), 4700);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 3800);
    }

    function goalText(): { chapter: string; goal: string; hint?: string } {
      if (!zs) return { chapter: 'Mythmash Academy', goal: '' };
      const st = STEPS[zs.step] ?? STEPS[0];
      if (zs.zone === Z.ruins) {
        const goals = ['guardians', 'runes', 'griffin', 'colossus', 'return'];
        const s = STEPS[STEP[goals[Math.min(4, zs.stage)]]];
        let goal = s.goal;
        if (zs.stage === 1) goal += ` (${[0, 1, 2].filter((k) => zs!.runes & (1 << k)).length}/3)`;
        if (zs.stage === 2) goal += ` (${Math.round(zs.calm * 100)}%)`;
        return { chapter: zs.replay ? '🌿 Field trip (again!)' : s.chapter, goal, hint: s.hint };
      }
      if (zs.zone === Z.grounds && zs.lesson >= 0) {
        const L = LESSONS[zs.lesson], z = zs;
        const goal = [
          `Smash the training golems (wave ${Math.max(1, z.wave)} of 3)`,
          `Be first through the glowing ring (${z.left} to go)`,
          `Catch the runaway critters (${z.left} left)`,
          `Guard the Golden Egg (wave ${Math.max(1, z.wave)} of 3)`,
          `Bonk students from other houses (first house to ${z.goal})`,
          `Grab Professor Pim's gears (${z.left} left)`,
          'Keep the beat!',
          `Pop the targets (${z.left} to go)`,
        ][zs.lesson];
        return { chapter: `${L.icon} Lesson: ${L.name}`, goal, hint: L.how };
      }
      if (zs.zone === Z.under) {
        const k = floorKind(zs.floor), z = zs;
        const goal = z.stage === 2 ? 'Take the glowing stairs down (or go back UP)' : k === 'lamps' ? `Light the lamps (${[0, 1, 2].filter((i) => z.runes & (1 << i)).length}/3)${z.left ? ` · ${z.left} monsters` : ''}`
          : k === 'horde' && z.stage === 1 ? `${FLOOR_GOAL.horde} (wave ${Math.max(1, z.wave)} of ${z.floor > 5 ? 3 : 2}, ${z.left} left)` : z.stage === 0 && k !== 'memory' ? `Walk in when you're ready. ${FLOOR_GOAL[k]}` : FLOOR_GOAL[k];
        return { chapter: `${FLOOR_ICON[k]} Floor ${z.floor}: ${floorName(z.floor)}`, goal, hint: k === 'boss' ? 'Boss: get out of red circles, jump over fire rings, and use combos on armor.' : 'Combo: hit with one class, then use a skill from another. Glowing cracks burn monsters too!' };
      }
      if (zs.zone === Z.tourney) return { chapter: zs.replay ? '🏆 The Grand Tourney' : STEPS[STEP.race].chapter, goal: STEPS[STEP.race].goal, hint: 'Jump over the spinning hammers! Blinking floors vanish!' };
      if (zs.zone === Z.siege) {
        const s = zs.wave >= 4 ? STEPS[STEP.vesper] : STEPS[STEP.siege];
        return { chapter: zs.replay ? '🔥 Battle practice' : s.chapter, goal: zs.wave >= 4 ? s.goal : `${s.goal} (wave ${Math.max(1, zs.wave)} of 3)`, hint: 'Shadows go for the Heartstone. Stop them first!' };
      }
      if (zs.zone === Z.academy && zs.step > STEP.class) return { ...st, hint: st.id === 'free' ? `${st.hint ?? ''} Lesson games are open at every tower door (E)!`.trim() : '🎯 Any time: press E at a tower circle to play its lesson game for the House Cup!' };
      return st;
    }
    function drawQuest() {
      const g = goalText();
      const html = `<small>${esc(g.chapter)}</small><b>📜 ${esc(g.goal)}</b>${g.hint ? `<i>${esc(g.hint)}</i>` : ''}`;
      if (questEl.innerHTML !== html) questEl.innerHTML = html;
    }

    function drawParty() {
      const downs = new Map<number, number>();
      for (let i = 0; i < others.length; i += PS) downs.set(others[i], others[i + 8]);
      const html = [...roster].map(([id, r]) => {
        const c = classOf(r.cls);
        const h = HOUSES[r.house] ?? HOUSES[0];
        return `<div class="${downs.get(id) ? 'down' : ''}"><span class="mm-house" title="House ${h.name}" style="background:${h.color}">${h.icon}</span><span style="color:${c.color}">${c.icon}</span> ${esc(r.name)}${id === myId ? ' (you)' : r.bot ? ' 🤖' : ''}<em>Lv ${r.lvl}</em></div>`;
      }).join('') + (code ? `<div class="mm-code-tag">${host ? 'Room' : 'Code'} ${esc(code)}</div>` : host ? '<div class="mm-code-tag">Offline</div>' : '');
      if (partyEl.innerHTML !== html) partyEl.innerHTML = html;
    }

    function drawMe() {
      const c = classOf(myCls), ms = masteryLevel(save.mast[myCls]);
      const who = `<span class="mm-clsicon" style="background:${c.color}">${c.icon}</span><b>${esc(savedName)}</b><small>${esc(c.name)} · Level ${save.lvl} <i class="mm-stars">${'★'.repeat(ms.level)}${'☆'.repeat(MAX_MASTERY - ms.level)}</i></small>`;
      const w = meEl.querySelector<HTMLElement>('.mm-who')!;
      if (w.innerHTML !== who) w.innerHTML = who;
      meEl.querySelector<HTMLElement>('.mm-xpbar i')!.style.width = `${save.lvl >= MAX_LEVEL ? 100 : (save.xp / xpFor(save.lvl)) * 100}%`;
    }

    function drawSkills() {
      const c = classOf(myCls);
      const t = now();
      const s2 = SKILL2[myCls], sp2Left = Math.max(0, sp2Cd - t), off2 = !skill2On();
      const prev = save.prev >= 0 && save.prev !== myCls ? CLASSES[save.prev] : null, fresh = freeTalents();
      const spLeft = Math.max(0, spCd - t), clsLeft = Math.max(0, clsCd - t);
      const html = `${touchMode ? '' : `<div class="mm-skill"><b>🖱️</b><span>${c.atk.kind === 'melee' ? 'Attack' : 'Shoot'}</span></div>`}
        <div class="mm-skill big ${spLeft > 0 ? 'cool' : 'ready'}" style="--c:${c.color}"><b>${c.special.icon}</b><span>${esc(c.special.name)}</span><em>${spLeft > 0 ? Math.ceil(spLeft) : touchMode ? '✨' : 'Q'}</em></div>
        ${off2 ? '' : `<div class="mm-skill big ${sp2Left > 0 ? 'cool' : 'ready'}" style="--c:${c.color}"><b>${s2.icon}</b><span>${esc(s2.name)}</span><em>${sp2Left > 0 ? Math.ceil(sp2Left) : touchMode ? '🌟' : 'R'}</em></div>`}
        ${prev && !touchMode ? `<div class="mm-skill ${clsLeft > 0 ? 'cool' : ''}" data-a="swap"><b>${prev.icon}</b><span>Swap</span><em>X</em></div>` : ''}
        <div class="mm-skill ${clsLeft > 0 ? 'cool' : ''}" data-a="classes"><b>🎓</b><span>${fresh ? 'Talent!' : 'Class'}</span><em>${fresh ? '!' : touchMode ? '' : 'C'}</em></div>`;
      if (skillsEl.innerHTML !== html) skillsEl.innerHTML = html;
    }

    function drawCup() {
      if (!zs || zs.zone === Z.under) { cupEl.hidden = true; return; }
      cupEl.hidden = false;
      const inPlay = new Set([...roster.values()].map((r) => r.house));
      const me = roster.get(myId);
      const lesson = zs.zone === Z.grounds && zs.lesson >= 0;
      const vals = lesson ? zs.lp : zs.cup;
      const top = Math.max(1, ...vals);
      const rows = HOUSES.map((h, i) => ({ h, i, v: vals[i] })).filter((r) => lesson ? inPlay.has(r.i) : true).sort((a, b) => b.v - a.v);
      const html = `<b class="mm-cuphead">${lesson ? `${LESSONS[zs.lesson].icon} This lesson` : `🏆 House Cup <small>first to ${CUP_GOAL}</small>`}</b>` + rows.map((r) =>
        `<div class="mm-cuprow${me && me.house === r.i ? ' mine' : ''}"><span>${r.h.icon} ${esc(r.h.name)}</span><i style="width:${(r.v / (lesson ? top : CUP_GOAL)) * 100}%;background:${r.h.color}"></i><em>${r.v}</em></div>`).join('');
      if (cupEl.innerHTML !== html) cupEl.innerHTML = html;
    }

    function drawRace() {
      drawCup();
      if (zs && zs.zone === Z.grounds && zs.lesson >= 0) {
        const left = zs.raceAt - hostTime();
        raceEl.hidden = left <= 0;
        const html = left > 0 ? `<b class="mm-count">${Math.ceil(left)}</b>` : '';
        if (raceEl.innerHTML !== html) raceEl.innerHTML = html;
        return;
      }
      if (!zs || zs.zone !== Z.tourney) { raceEl.hidden = true; return; }
      raceEl.hidden = false;
      const t = hostTime();
      const left = zs.raceAt - t;
      const timer = left > 0 ? `<b class="mm-count">${Math.ceil(left)}</b>` : `<b>⏱️ ${Math.floor(-left / 60)}:${String(Math.floor(-left % 60)).padStart(2, '0')}</b>`;
      const places = racePlaces.map((n, i) => `<div>${['🥇', '🥈', '🥉'][i] ?? `#${i + 1}`} ${esc(n)}</div>`).join('');
      const html = timer + places;
      if (raceEl.innerHTML !== html) raceEl.innerHTML = html;
    }

    function drawBoss() {
      const egg = zs && zs.zone === Z.grounds && zs.lesson === 3;
      if (!zs || zs.boss < 0) { bossEl.hidden = !zs || (zs.zone !== Z.siege && !egg); if (zs?.zone === Z.siege || egg) drawHeart(); return; }
      for (let i = 0; i < es.length; i += ES) {
        if (es[i] !== zs.boss) continue;
        const def = ENEMIES[es[i + 1]];
        bossEl.hidden = false;
        bossEl.classList.remove('heart');
        bossEl.querySelector('b')!.textContent = def.name;
        const frac = def.id === 'vesper' ? Math.max(0, (es[i + 6] - es[i + 7] * 0.25) / (es[i + 7] * 0.75)) : es[i + 6] / es[i + 7];
        bossEl.querySelector<HTMLElement>('i')!.style.width = `${Math.max(0, frac * 100)}%`;
        return;
      }
      bossEl.hidden = true;
    }
    function drawHeart() {
      if (!zs) return;
      bossEl.hidden = false;
      bossEl.classList.add('heart');
      bossEl.querySelector('b')!.textContent = zs.zone === Z.grounds ? '🥚 The Golden Egg' : '💎 The Heartstone';
      bossEl.querySelector<HTMLElement>('i')!.style.width = `${(zs.heart / Math.max(1, zs.heartMax)) * 100}%`;
    }

    // ---------- pop-up panels ----------
    function closePop() { popEl.hidden = true; popEl.innerHTML = ''; }
    function pop(html: string, cls = '') {
      popEl.hidden = false;
      document.exitPointerLock?.();
      popEl.innerHTML = `<div class="mm-card ${cls}">${html}</div>`;
    }

    function openUi(k: 'beast' | 'wardrobe' | 'library' | 'board' | 'under') {
      if (k === 'beast') showBeasts();
      else if (k === 'wardrobe') showWardrobe();
      else if (k === 'library') showLibrary();
      else if (k === 'under') showUnder();
      else showBoard();
    }

    const skill2On = () => !!zs && zs.zone !== Z.tourney && (zs.lesson < 0 || zs.lesson === 0 || zs.lesson === 3);
    const starsOf = (i: number) => masteryLevel(save.mast[i]).level;
    /** Talents earned but not picked yet (for one class, or all of them). */
    const freeTalents = (cls = -1) => CLASSES.reduce((n, _, i) => n + (cls >= 0 && cls !== i ? 0 : TALENT_AT.filter((at, k) => starsOf(i) >= at && !save.tal[i * 2 + k]).length), 0);

    function showTalents(i: number) {
      const c = CLASSES[i], ms = masteryLevel(save.mast[i]);
      const row = (k: 0 | 1) => {
        const open = ms.level >= TALENT_AT[k], on = save.tal[i * 2 + k];
        return `<p class="mm-small">${k ? 'Second' : 'First'} talent ${open ? (on ? '(change it any time)' : '<b>pick one!</b>') : `🔒 opens at ${'★'.repeat(TALENT_AT[k])}`}</p><div class="mm-talrow">${TALENTS[c.id][k].map((t, j) =>
          `<button data-tal="${i},${k},${j + 1}" class="${on === j + 1 ? 'on' : ''}" ${open ? '' : 'disabled'} style="--c:${c.color}"><span class="mm-ci">${t.icon}</span><b>${esc(t.name)}</b><small>${esc(t.about)}</small></button>`).join('')}</div>`;
      };
      pop(`<h2>${c.icon} ${esc(c.name)} <span class="mm-stars">${'★'.repeat(ms.level)}${'☆'.repeat(MAX_MASTERY - ms.level)}</span><button class="mm-x" data-a="close">✕</button></h2>
        <div class="mm-tabs">${CLASSES.map((q, j) => `<button data-tabcls="${j}" class="${j === i ? 'on' : ''}" title="${esc(q.name)}">${q.icon}${freeTalents(j) ? '<i>!</i>' : ''}</button>`).join('')}</div>
        <div class="mm-bar mm-xpbar"><i style="width:${ms.need ? (ms.into / ms.need) * 100 : 100}%"></i></div>
        <p class="mm-small">${ms.need ? `Beat enemies as a ${esc(c.name)}: ${ms.into} / ${ms.need} to the next star.` : 'Mastered! 10% more damage as this class.'}</p>
        ${row(0)}${row(1)}
        <p class="mm-small">${MARKS[i].icon} <b>Combo mark, ${esc(MARKS[i].name)}:</b> when another class's skill sets it off, it ${i === 2 ? 'does ' : i === 7 ? 'means ' : i === 3 ? 'means ' : ''}${esc(MARKS[i].about)}.</p>
        <button class="mm-ghost" data-a="classes">← All classes</button>`);
    }

    function showUnder() {
      const best = Math.max(zs?.deep ?? 0, 0), starts = Array.from({ length: Math.floor(best / 5) + 1 }, (_, i) => i * 5 + 1).slice(-4);
      pop(`<h2>🕯️ The Ember Hall <button class="mm-x" data-a="close">✕</button></h2>
        <p>Burned halls, hanging in the dark under the school. Every floor gets hotter. After each one, everybody picks a <b>blessing</b> that lasts until you go back up.</p>
        ${best ? `<p class="mm-small">Deepest floor beaten: <b>${best}</b></p>` : ''}
        ${starts.reverse().map((f) => `<button class="mm-go" data-under="${f}">Start at floor ${f}<small>${esc(floorName(f))}${f > 1 ? ` · ${Math.floor((f - 1) * 0.6)} blessings to catch up` : ''}</small></button>`).join('')}
        <p class="mm-small">Tip: nobody wins down there with one class. Hit with one, then use a skill from another.</p>`);
    }

    function showBoons() {
      if (!offer.length) return;
      pop(`<h2>🎁 Pick a blessing${offerLeft > 1 ? ` <small class="mm-small">(${offerLeft} to pick)</small>` : ''}</h2>
        <div class="mm-boonpick">${offer.map((i) => `<button data-boon="${i}"><span class="mm-ci">${BOONS[i].icon}</span><b>${esc(BOONS[i].name)}</b><small>${esc(BOONS[i].about)}</small>${myBoons[i] ? `<em>You have ${myBoons[i]}</em>` : ''}</button>`).join('')}</div>`, 'mm-wide');
    }
    function drawBoons() {
      const html = myBoons.map((n, i) => (n ? `<span title="${esc(BOONS[i].name)}: ${esc(BOONS[i].about)}">${BOONS[i].icon}${n > 1 ? `<i>${n}</i>` : ''}</span>` : '')).join('');
      boonsEl.hidden = !html;
      if (boonsEl.innerHTML !== html) boonsEl.innerHTML = html;
    }

    function showClasses() {
      if (!zs) return;
      if (zs.lesson >= 0) { toast(`Everyone is a ${CLASSES[zs.lesson].name} in this lesson!`); return; }
      const t = now();
      pop(`<h2>🎓 Switch class <button class="mm-x" data-a="close">✕</button></h2>
        <p class="mm-small">Skills keep cooling down while you play another class, so <b>swap often</b>${touchMode ? '' : ' (press 1 to 8)'}${clsCd > t ? ` (ready in ${Math.ceil(clsCd - t)}s)` : ''}!</p>
        <div class="mm-classes">${CLASSES.map((c, i) => `<button data-cls="${i}" class="${i === myCls ? 'on' : ''}" style="--c:${c.color}">
          <span class="mm-ci">${c.icon}</span><b>${esc(c.name)} <i class="mm-stars">${'★'.repeat(starsOf(i))}</i></b><small>${esc(c.tower)} · ${esc(c.teacher)}</small>
          <em>❤️ ${c.hp} · 👟 ${c.speed}</em><span class="mm-cs">${c.special.icon} <b>${esc(c.special.name)}</b>: ${esc(c.special.about)}</span><span class="mm-cs">${SKILL2[i].icon} <b>${esc(SKILL2[i].name)}</b>: ${esc(SKILL2[i].about)}</span><span class="mm-cs">${MARKS[i].icon} Mark: <b>${esc(MARKS[i].name)}</b></span>
          <span class="mm-talbtn" data-talents="${i}">🌳 Talents${freeTalents(i) ? ' <i>!</i>' : ''}</span></button>`).join('')}</div>`, 'mm-wide');
    }

    function showTower(i: number) {
      const c = CLASSES[i], L = LESSONS[i];
      const ready = !!zs && zs.step > STEP.class;
      pop(`<h2>${c.icon} ${esc(c.tower)} <button class="mm-x" data-a="close">✕</button></h2>
        <p class="mm-small">${esc(c.teacher)}'s tower.</p>
        <button class="mm-go mm-lessonbtn" data-lesson="${i}" ${ready ? '' : 'disabled'} style="--c:${c.color}">${L.icon} Play the lesson: ${esc(L.name)}<small>${esc(L.about)} Everyone comes along and plays as a ${esc(c.name)}. Points go to your house!</small></button>
        ${i === myCls ? `<p class="mm-small">You're already a ${esc(c.name)}.</p>` : `<button class="mm-ghost" data-cls="${i}">🎓 Become a ${esc(c.name)}<small>${c.special.icon} ${esc(c.special.name)}: ${esc(c.special.about)}</small></button>`}
        ${ready ? '' : '<p class="mm-small">Lessons open once you\'ve picked your first class.</p>'}`);
    }

    function showLessonEnd(m: Extract<ToFriend, { t: 'lessonEnd' }>) {
      const L = LESSONS[m.lesson];
      const inPlay = new Set([...roster.values()].map((r) => r.house));
      const me = roster.get(myId);
      const rows = HOUSES.map((h, i) => ({ h, i, v: m.lp[i] })).filter((r) => inPlay.has(r.i) || r.v > 0).sort((a, b) => b.v - a.v);
      const won = !!me && m.win.includes(me.house);
      recordStat(GAME_ID, 'Lessons played');
      if (won) recordStat(GAME_ID, 'Lessons won');
      sound(won ? 'win' : 'level');
      pop(`<h2>${L.icon} ${esc(L.name)}: class dismissed!</h2>
        <div class="mm-results">${rows.map((r, k) => `<div class="${m.win.includes(r.i) ? 'win' : ''}" style="--c:${r.h.color}"><b>${['🥇', '🥈', '🥉', '4th'][k]}</b> ${r.h.icon} House ${esc(r.h.name)} <em>${r.v}${m.win.includes(r.i) ? ` +${WIN_BONUS}` : ''}</em></div>`).join('')}</div>
        ${m.best ? `<p>⭐ Star student: <b>${esc(m.best)}</b></p>` : ''}
        <p class="mm-small">Back to the academy in a moment…</p>`);
      if (m.cupWon >= 0) {
        const h = HOUSES[m.cupWon];
        setTimeout(() => { banner(`🏆 House ${h.name} wins the House Cup!`, 'A new term starts. Every house back to 0!'); sound('win'); }, 1200);
        if (me && me.house === m.cupWon) recordStat(GAME_ID, 'House Cups won');
      }
    }

    // ---------- Beat Keeper (the Bard tower's lesson) ----------
    const LANE_COLORS = ['#ff6a8a', '#ffd23a', '#4ad06a', '#3aa8ff'];
    function makeSong(seed: number) {
      let s = seed >>> 0 || 1;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const notes: { t: number; lane: number; el: HTMLElement | null; done: boolean }[] = [];
      let lane = 0;
      for (let t = 2; t < BEAT_LEN - 1; t += 0.5) {
        const busy = t > BEAT_LEN * 0.45 ? 0.9 : 0.75;
        if (rnd() > busy) continue;
        lane = (lane + 1 + Math.floor(rnd() * 3)) % 4;
        notes.push({ t, lane, el: null, done: false });
        if (t > 10 && rnd() < 0.22) notes.push({ t: t + 0.25, lane: (lane + 2) % 4, el: null, done: false });
      }
      return notes;
    }
    function startBeat() {
      if (!zs) return;
      beat = { notes: makeSong(zs.seed), score: 0, streak: 0, sent: false, started: false, lastJudge: '' };
      const lanes = beatEl.querySelector<HTMLElement>('.mm-lanes')!;
      lanes.innerHTML = ['D', 'F', 'J', 'K'].map((k, i) => `<div class="mm-lane" data-lane="${i}" style="--c:${LANE_COLORS[i]}"><span>${touchMode ? '' : k}</span></div>`).join('');
      beatEl.hidden = false;
      document.exitPointerLock?.();
    }
    function hitLane(lane: number) {
      if (!beat || beat.sent || !zs) return;
      const st = hostTime() - zs.raceAt;
      let best: (typeof beat.notes)[number] | null = null, bd = 0.16;
      for (const n of beat.notes) { if (n.done || n.lane !== lane) continue; const d = Math.abs(n.t - st); if (d < bd) { bd = d; best = n; } }
      const laneEl = beatEl.querySelector<HTMLElement>(`.mm-lane[data-lane="${lane}"]`);
      laneEl?.classList.remove('hit'); void laneEl?.offsetWidth; laneEl?.classList.add('hit');
      if (!best) { beat.streak = 0; beat.lastJudge = 'Oops!'; sound('wrong'); return; }
      best.done = true;
      best.el?.remove();
      const perfect = bd < 0.06;
      beat.streak++;
      beat.score += (perfect ? 3 : 1) + (beat.streak >= 10 ? 1 : 0);
      beat.lastJudge = perfect ? 'Perfect!' : 'Good!';
      sound('note');
    }
    function tickBeat() {
      if (!zs) return;
      const st = hostTime() - zs.raceAt;
      if (!beat) { if (st > -0.5 && st < BEAT_LEN) startBeat(); else return; }
      if (!beat || beat.sent) return;
      if (!beat.started && st >= 0) { beat.started = true; music(5); }
      const lanes = beatEl.querySelectorAll<HTMLElement>('.mm-lane');
      const lineAt = 0.84, fall = 1.7;
      for (const n of beat.notes) {
        if (n.done) continue;
        const k = 1 - (n.t - st) / fall;
        if (st - n.t > 0.16) { n.done = true; n.el?.remove(); beat.streak = 0; beat.lastJudge = 'Miss'; continue; }
        if (k < -0.05) continue;
        if (!n.el) { n.el = document.createElement('i'); n.el.className = 'mm-note'; lanes[n.lane]?.appendChild(n.el); }
        n.el.style.top = `${k * lineAt * 100}%`;
      }
      const html = `<b>${beat.score}</b><small>${beat.lastJudge}${beat.streak >= 5 ? ` · ${beat.streak} in a row!` : ''}</small>`;
      const sc = beatEl.querySelector<HTMLElement>('.mm-beatscore')!;
      if (sc.innerHTML !== html) sc.innerHTML = html;
      if (st > BEAT_LEN + 0.3) {
        beat.sent = true;
        send({ t: 'beat', score: beat.score });
        music(4);
        beatEl.hidden = true;
        banner(`🎵 ${beat.score} points!`, 'Waiting for everyone else to finish the song…');
      }
    }
    beatEl.addEventListener('pointerdown', (e) => {
      const lane = (e.target as HTMLElement).closest<HTMLElement>('.mm-lane');
      if (lane) { e.preventDefault(); hitLane(Number(lane.dataset.lane)); }
    });

    function showBeasts() {
      pop(`<h2>🐾 Ms. Wren's beasts <button class="mm-x" data-a="close">✕</button></h2>
        <p class="mm-small">Your beast follows you everywhere and fights by your side. Fight together and pet it so it <b>grows</b>. Beast Tamers' beasts hit twice as hard.</p>
        <div class="mm-beasts">${BEASTS.map((b, i) => {
          const locked = !!b.locked && !((save.unlocked | (zs?.unlocked ?? 0)) & (1 << i));
          return `<button data-beast="${i}" class="${i === save.beast ? 'on' : ''}" ${locked ? 'disabled' : ''}><span class="mm-ci">${locked ? '🔒' : b.icon}</span><b>${esc(BEAST_FORMS[i][bondStage(save.bond[i])])}</b><small>${esc(b.about)}</small>
            ${locked ? '' : `<div class="mm-bar mm-xpbar"><i style="width:${bondStage(save.bond[i]) >= 2 ? 100 : (save.bond[i] / BOND_AT[bondStage(save.bond[i]) + 1]) * 100}%"></i></div><small>${bondStage(save.bond[i]) >= 2 ? '💛 Fully grown.' : `💛 ${save.bond[i]} / ${BOND_AT[bondStage(save.bond[i]) + 1]} until it grows.`} ${bondStage(save.bond[i]) ? '' : 'Then: '}${esc(BEAST_POWER[i])}.</small>`}</button>`;
        }).join('')}</div>
        ${save.beast >= 0 ? '<button class="mm-ghost" data-a="pet">💗 Pet your beast</button>' : ''}`, 'mm-wide');
    }

    const robeOpen = (i: number) => i < 8 || (i === 8 ? (save.story.deep ?? 0) >= 5 || (zs?.deep ?? 0) >= 5 : i === 9 ? (save.story.deep ?? 0) >= 10 || (zs?.deep ?? 0) >= 10 : CLASSES.some((_, k) => starsOf(k) >= MAX_MASTERY));
    function showWardrobe() {
      pop(`<h2>🛏️ Your dorm wardrobe <button class="mm-x" data-a="close">✕</button></h2>
        <p class="mm-small">Pick a school robe. Your class color shows on the shoulders.</p>
        <div class="mm-robes">${ROBES.map((r, i) => `<button data-robe="${i}" class="${i === save.robe ? 'on' : ''}" ${robeOpen(i) ? '' : 'disabled'}><i style="background:${r}"></i>${robeOpen(i) ? esc(ROBE_NAMES[i]) : `🔒 ${esc(ROBE_LOCK[i])}`}</button>`).join('')}</div>`);
    }

    let quiz: { qs: number[]; at: number; right: number } | null = null;
    function showLibrary() {
      const wait = save.quizAt + 4_000 - Date.now();
      if (wait > 0 && !quiz) { pop(`<h2>📚 The library <button class="mm-x" data-a="close">✕</button></h2><p>Librarian Quill: "You've studied enough for now! Come back in ${Math.ceil(wait / 1000)} seconds."</p><button class="mm-go" data-a="close">OK</button>`); return; }
      if (!quiz) {
        const order = QUIZ.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 3);
        quiz = { qs: order, at: 0, right: 0 };
      }
      if (quiz.at >= quiz.qs.length) {
        const xp = quiz.right * 20;
        pop(`<h2>📚 Study time is over!</h2><p>You got <b>${quiz.right} of 3</b> right. ${xp ? `+${xp} XP for studying!` : 'Better luck next time!'}</p><button class="mm-go" data-a="close">Thanks, Quill!</button>`);
        if (xp) gainXp(xp, true);
        recordStat(GAME_ID, 'Quiz answers right', quiz.right);
        save.quizAt = Date.now(); persist();
        quiz = null;
        return;
      }
      const q = QUIZ[quiz.qs[quiz.at]];
      pop(`<h2>📚 Question ${quiz.at + 1} of 3 <button class="mm-x" data-a="close">✕</button></h2><p class="mm-q">${esc(q.q)}</p>
        <div class="mm-answers">${q.a.map((a, i) => `<button data-ans="${i}">${esc(a)}</button>`).join('')}</div>`);
    }

    function showBoard() {
      pop(`<h2>📜 Notice board <button class="mm-x" data-a="close">✕</button></h2>
        <p class="mm-small">There's always more to do!</p>
        ${zs && zs.step >= STEP.under ? '<button class="mm-go" data-a="under">🕯️ The Ember Hall<small>Fight down through the burned halls, floor by floor</small></button>' : ''}
        <button class="mm-go" data-board="ruins">🌿 Field trip: the Jade Ruins<small>Guardians, runes, the griffin and the Colossus again</small></button>
        <button class="mm-go" data-board="tourney">🏆 The Grand Tourney<small>Race for the golden trophy</small></button>
        <button class="mm-go" data-board="siege">🔥 Battle practice: shadow siege<small>Defend the Heartstone from 3 waves and Vesper</small></button>
        ${zs && zs.step === STEP.free ? '<p class="mm-small">📌 A note in shaky handwriting: "Please come and see me in the courtyard. Hale."</p>' : ''}`);
    }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?mythmash=${code}#mythmash`;
      pop(`<h2>Join my class! <button class="mm-x" data-a="close">✕</button></h2><img class="mm-qr" alt="QR code"><p>Scan it with a phone, or open Mythmash Academy and type the room code: <b class="mm-code">${esc(code)}</b></p><p class="mm-small">Up to 8 students. Friends who join see the same story.</p><button class="mm-go" data-a="close">Done</button>`);
      try { popEl.querySelector<HTMLImageElement>('.mm-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { popEl.querySelector('.mm-qr')?.remove(); }
    }

    function showMenu() {
      pop(`<h2>🏰 ${TITLE} <button class="mm-x" data-a="close">✕</button></h2>
        <label class="mm-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="mm-go" data-a="close">Keep playing</button>
        ${host ? `<div class="mm-set"><b>🤖 Bot classmates</b><span><button data-a="bots-" class="mm-mini">−</button> <b>${botFill}</b> <button data-a="bots+" class="mm-mini">+</button></span><small>They fill empty seats and step aside when friends join.</small></div>` : ''}
        <button class="mm-ghost" data-a="invite">📱 Invite friends (QR code)</button>
        <button class="mm-ghost" data-a="classes">🎓 Switch class</button>
        <button class="mm-ghost" data-a="help">❓ How to play</button>
        ${friend ? '<button class="mm-ghost" data-a="host-own">Start my own school year</button>' : '<button class="mm-ghost" data-a="find">Look for another class</button>'}
        ${autoJoinOn() ? '' : '<button class="mm-ghost" data-a="lobby">Back to the lobby</button>'}
        ${host ? '<button class="mm-ghost mm-small" data-a="fresh">Start Year One over</button>' : ''}
        <div class="mm-join"><input class="mm-codein" maxlength="12" placeholder="ROOM CODE"><button data-a="join-code">Join</button></div>
        <button class="mm-ghost" data-a="exit">← Quit to games</button>`);
      const input = popEl.querySelector<HTMLInputElement>('.mm-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); drawMe(); };
    }

    function showHelp() {
      pop(`<h2>❓ How to play <button class="mm-x" data-a="close">✕</button></h2>
        <ul class="mm-help">
          <li><b>Follow the 📜 goal</b> at the top left. It tells you where to go next in the story.</li>
          <li><b>8 classes</b>: stand on a tower's glowing circle and press E, or press C anywhere to switch.</li>
          <li><b>Attack</b> with a click (or F). Two <b>skills</b>: Q (or right-click) and R. Each class has its own.</li>
          <li><b>Combos</b>: your hits leave your class's badge on an enemy. A skill from a <b>different</b> class sets it off! Do it with friends, or swap class yourself (X).</li>
          <li><b>Mastery</b>: every class earns stars as you play it. Stars open <b>talents</b> (T).</li>
          <li><b>Year Two</b>: after Vesper's attack, talk to Professor Hale, then go down into the <b>Ember Hall</b>.</li>
          <li><b>E</b> talks to people and uses things. <b>Space</b> jumps, <b>Shift</b> runs, the mouse wheel zooms.</li>
          <li><b>Beasts</b>: Ms. Wren at the stables gives you one. It fights with you, and it grows.</li>
          <li><b>Levels</b>: beating enemies gives everyone XP. Each level adds health and damage.</li>
          <li><b>Peace</b>: change your robe in the dorms, pet your beast, and study at the library for XP.</li>
          <li><b>Knocked out?</b> You're back in 3 seconds. Health comes back when you rest.</li>
        </ul><button class="mm-go" data-a="close">Got it!</button>`);
    }

    function showRaceResults(mine: number) {
      const medals = ['🥇', '🥈', '🥉'];
      pop(`<h2>🏆 Grand Tourney results</h2>
        <div class="mm-results">${racePlaces.map((n, i) => `<div class="${i === mine ? 'me' : ''}">${medals[i] ?? `#${i + 1}`} <b>${esc(n)}</b></div>`).join('') || '<i>Nobody reached the trophy!</i>'}</div>
        <p>${mine === 0 ? 'YOU WON THE GOLDEN TROPHY!' : mine > 0 ? `You came #${mine + 1}!` : 'You didn\'t reach the trophy this time.'}</p>
        <button class="mm-go" data-a="close">OK</button>`);
      if (mine === 0) { sound('win'); recordStat(GAME_ID, 'Tourney wins'); }
      recordStat(GAME_ID, 'Tourney races');
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (talking() && t.closest('.mm-talk')) {
        if (t.closest('[data-a="skip"]')) { talkQueue = []; endTalk(); } else advanceTalk();
        return;
      }
      const b = t.closest<HTMLElement>('[data-a],[data-cls],[data-lesson],[data-beast],[data-robe],[data-ans],[data-board],[data-tal],[data-talents],[data-tabcls],[data-boon],[data-under]');
      if (!b) return;
      sound('click');
      if (b.dataset.talents !== undefined) { showTalents(Number(b.dataset.talents)); return; }
      if (b.dataset.tabcls !== undefined) { showTalents(Number(b.dataset.tabcls)); return; }
      if (b.dataset.tal !== undefined) {
        const [i, k, j] = b.dataset.tal.split(',').map(Number);
        save.tal[i * 2 + k] = j; persist(); sound('level'); send({ t: 'kit', kit: kit() }); showTalents(i); drawSkills();
        return;
      }
      if (b.dataset.boon !== undefined) { const i = Number(b.dataset.boon); offer = []; closePop(); sound('right'); toast(`${BOONS[i].icon} ${BOONS[i].name}: ${BOONS[i].about}`); send({ t: 'boon', i }); return; }
      if (b.dataset.under !== undefined) { closePop(); send({ t: 'board', act: 'under', floor: Number(b.dataset.under) }); return; }
      if (b.dataset.cls !== undefined) { switchClass(Number(b.dataset.cls)); return; }
      if (b.dataset.lesson !== undefined) { send({ t: 'use', id: `lesson:${b.dataset.lesson}` }); closePop(); return; }
      if (b.dataset.beast !== undefined) { const i = Number(b.dataset.beast); save.beast = i; persist(); send({ t: 'beast', b: i }); toast(`${BEASTS[i].icon} ${BEASTS[i].name} is your beast now!`); closePop(); return; }
      if (b.dataset.robe !== undefined) { save.robe = Number(b.dataset.robe); persist(); send({ t: 'robe', r: save.robe }); showWardrobe(); return; }
      if (b.dataset.board !== undefined) { send({ t: 'board', act: b.dataset.board as 'ruins' }); closePop(); return; }
      if (b.dataset.ans !== undefined && quiz) {
        const q = QUIZ[quiz.qs[quiz.at]];
        const ok = Number(b.dataset.ans) === q.right;
        if (ok) quiz.right++;
        sound(ok ? 'right' : 'wrong');
        b.classList.add(ok ? 'right' : 'wrong');
        quiz.at++;
        setTimeout(showLibrary, 650);
        return;
      }
      const a = b.dataset.a;
      if (a === 'invite') void showInvite();
      else if (a === 'menu') showMenu();
      else if (a === 'close') closePop();
      else if (a === 'classes') showClasses();
      else if (a === 'help') showHelp();
      else if (a === 'under') showUnder();
      else if (a === 'swap') swap();
      else if (a === 'pet') { pet(); closePop(); }
      else if (a === 'mute') { setMuted(!isMuted()); b.textContent = isMuted() ? '🔇' : '🔊'; }
      else if (a === 'bots-' || a === 'bots+') {
        botFill = Math.max(0, Math.min(7, botFill + (a === 'bots+' ? 1 : -1)));
        localStorage.setItem(BOTS_KEY, String(botFill));
        if (host) { host.botFill = botFill; host.fillBots(); flush(); }
        showMenu();
      } else if (a === 'host-own') { closePop(); void startHosting(); }
      else if (a === 'fresh') { if (confirmFresh(popEl)) { closePop(); void startHosting(true); } }
      else if (a === 'find') { closePop(); leaveSession(); void autoStart(); }
      else if (a === 'lobby') { closePop(); showLobby(); }
      else if (a === 'join-code') {
        const c = popEl.querySelector<HTMLInputElement>('.mm-codein')!.value;
        closePop();
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that class'));
      } else if (a === 'exit') onExit();
    });

    function switchClass(i: number) {
      const t = now();
      if (t < clsCd) { toast(`You can switch again in ${Math.ceil(clsCd - t)}s`); return; }
      if (i === myCls) { closePop(); return; }
      if (zs && zs.lesson >= 0) { toast(`Everyone is a ${CLASSES[zs.lesson].name} in this lesson!`); return; }
      clsCd = t + 1.2;
      save.prev = myCls;
      myCls = i;
      save.cls = i; persist();
      spCd = sp2Cd = t; // the host sends this class's own timers right after
      send({ t: 'cls', cls: i });
      closePop();
      const c = CLASSES[i];
      // no big banner in the middle of a fight
      if (es.length) view.text(body.x, body.y + 2.4, body.z, `${c.icon} ${c.name}!`, c.color, 0.8);
      else banner(`${c.icon} ${c.name}`, `${c.special.icon} ${c.special.name} and ${SKILL2[i].icon} ${SKILL2[i].name}`);
      sound('poof');
      drawSkills(); drawMe();
    }

    /** Straight back to the class you had before (or the full list the first time). */
    function swap() {
      if (save.prev >= 0 && save.prev !== myCls) switchClass(save.prev); else showClasses();
    }
    function pet() {
      send({ t: 'pet' });
      if (save.beast < 0 || Date.now() - save.petAt < 20_000) return;
      save.petAt = Date.now();
      const before = JSON.stringify(kit());
      growBeast(5); persist();
      if (JSON.stringify(kit()) !== before) send({ t: 'kit', kit: kit() });
    }

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !popEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); return; }
      if (hud.hidden) return;
      if (talking()) {
        if (k === ' ' || k === 'e' || k === 'enter') { e.preventDefault(); advanceTalk(); }
        else if (k === 'escape') { talkQueue = []; endTalk(); }
        return;
      }
      if (k === 'escape') { if (popOpen() && !popEl.querySelector('.mm-boonpick')) closePop(); else if (popOpen()) return; else showMenu(); return; }
      if (popOpen()) {
        const n = Number(k);
        const card = n >= 1 ? popEl.querySelectorAll<HTMLElement>('.mm-classes > button, .mm-boonpick > button')[n - 1] : null;
        if (card) card.click();
        return;
      }
      if (beat && !beat.sent && ['d', 'f', 'j', 'k'].includes(k)) { if (!e.repeat) hitLane(['d', 'f', 'j', 'k'].indexOf(k)); return; }
      keys.add(k);
      if (k === 'e') use();
      else if (k === 'q') special();
      else if (k === 'f') attack();
      else if (k === 'r') special2();
      else if (k === 'x') swap();
      else if (k === 't') showTalents(myCls);
      else if (k === 'c') showClasses();
      else if (k >= '1' && k <= '8' && k.length === 1) switchClass(Number(k) - 1);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (talking()) { advanceTalk(); return; }
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) atkHeld = true;
      if (e.button === 2) special();
    });
    const onUp = (e: MouseEvent) => { if (!touchMode && e.button === 0) atkHeld = false; };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * 0.0026;
      pitch = Math.max(-1.0, Math.min(0.75, pitch - e.movementY * 0.0026));
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => { camDist = Math.max(2.6, Math.min(10, camDist + (e.deltaY > 0 ? 0.6 : -0.6))); }, { passive: true });

    const stickEl = $('.mm-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, stickX = 0, stickY = 0, sx0 = 0, sy0 = 0, lookId = -1, lx0 = 0, ly0 = 0, touchJump = false;
    canvas.addEventListener('touchstart', (e) => {
      if (talking()) { advanceTalk(); e.preventDefault(); return; }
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
          pitch = Math.max(-1.0, Math.min(0.75, pitch - (t.clientY - ly0) * 0.006));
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
      b.addEventListener('touchstart', (e) => { e.preventDefault(); on(); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); off(); });
      b.addEventListener('touchcancel', off);
    };
    hold('.mm-tatk', () => { atkHeld = true; }, () => { atkHeld = false; });
    hold('.mm-tjump', () => { touchJump = true; }, () => { touchJump = false; });
    hold('.mm-tuse', () => use(), () => {});
    hold('.mm-tsp', () => special(), () => {});
    hold('.mm-tsp2', () => special2(), () => {});
    hold('.mm-tswap', () => swap(), () => {});

    // ---------- actions ----------
    function nearUse() {
      const w = view.world;
      if (!w || myDown) return null;
      let best: (typeof w.uses)[number] | null = null, bd = Infinity;
      for (const u of w.uses) {
        const d = Math.hypot(u.x - body.x, u.z - body.z);
        if (d < u.r && d < bd && Math.abs(u.y - body.y) < 3.5) {
          if (u.id.startsWith('rune:') && zs && (zs.stage !== 1 || zs.runes & (1 << Number(u.id.slice(5))))) continue;
          if (u.id === 'griffin' && zs && zs.stage !== 2) continue;
          if (u.id.startsWith('lamp:') && zs && zs.runes & (1 << Number(u.id.slice(5)))) continue;
          if (u.id === 'memory' && zs && zs.stage === 2) continue;
          bd = d; best = u;
        }
      }
      return best;
    }
    function useLabel(u: { id: string; label: string }) {
      if (u.id.startsWith('class:')) { const i = Number(u.id.slice(6)), c = CLASSES[i]; return `${c.icon} ${c.tower}: ${i === myCls ? '' : `become a ${c.name}, or `}play ${LESSONS[i].icon} ${LESSONS[i].name}`; }
      if (u.id === 'stairs') return zs && zs.step >= STEP.under ? 'Go down to the Ember Hall' : '🔒 A locked door';
      if (u.id === 'down') return zs?.stage === 2 ? `Go down to floor ${zs.floor + 1}` : 'Clear this floor first';
      if (u.id === 'airship' && zs?.zone === Z.academy) return zs.step >= STEP.free ? 'Fly to the Jade Ruins' : u.label;
      return u.label;
    }
    function use() {
      if (myDown || myId < 0 || talking()) return;
      const u = nearUse();
      if (u && u.id.startsWith('class:')) showTower(Number(u.id.slice(6)));
      else if (u) send({ t: 'use', id: u.id });
      else {
        // pet your beast if it's close
        const p = view.petPos(myId);
        if (p && Math.hypot(p.x - body.x, p.z - body.z) < 3) pet();
      }
    }

    function attack() {
      const t = now();
      if (t < atkCd || myDown || myId < 0 || zs?.zone === Z.tourney || talking()) return;
      const c = classOf(myCls);
      atkCd = t + c.atk.cd;
      swing++;
      send({ t: 'atk', yaw, pitch: view.aimPitch() + 0.05 });
      sound(c.atk.kind === 'melee' ? 'swing' : c.atk.proj === 'spark' ? 'spark' : c.atk.proj === 'note' ? 'note' : c.atk.proj === 'arrow' ? 'arrow' : 'bolt');
    }

    function special() {
      const t = now();
      if (myDown || myId < 0 || talking() || popOpen()) return;
      const c = classOf(myCls);
      if (zs?.zone === Z.tourney && c.id !== 'racer') { toast('Only the Racer\'s dash works in the Tourney!'); return; }
      if (t < spCd) return;
      spCd = t + c.special.cd;
      swing++;
      if (c.id === 'racer') {
        // dash on this screen right away, then tell the host where we went
        dashT = 0.2; dashX = Math.sin(yaw); dashZ = Math.cos(yaw);
        const fx = body.x + dashX * 8, fz = body.z + dashZ * 8;
        send({ t: 'sp', yaw, pitch: view.aimPitch(), fx, fz });
        sound('dash');
      } else send({ t: 'sp', yaw, pitch: view.aimPitch() });
      drawSkills();
    }

    function special2() {
      const t = now();
      if (myDown || myId < 0 || talking() || popOpen() || t < sp2Cd) return;
      if (!skill2On()) { toast('This place is all about one trick. Second skills are for fights!'); return; }
      sp2Cd = t + SKILL2[myCls].cd; // the host sends the exact time back
      swing++;
      send({ t: 'sp2', yaw, pitch: view.aimPitch() });
      drawSkills();
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0, wasGround = true;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      view.clock = hostTime();
      const w = view.world;
      if (!hud.hidden && myId >= 0 && w && zs) {
        w.t = view.clock;
        const blocked = popOpen() || talking();
        const frozen = !!myDown || (zs.zone === Z.tourney && hostTime() < zs.raceAt) || (zs.lesson === 6 && !!beat && !beat.sent);
        if (zs.zone === Z.grounds && zs.lesson === 6) tickBeat();
        let fwd = 0, side = 0, jump = false;
        if (!blocked && !frozen) {
          if (keys.has('w') || keys.has('arrowup')) fwd += 1;
          if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
          if (keys.has('d') || keys.has('arrowright')) side += 1;
          if (keys.has('a') || keys.has('arrowleft')) side -= 1;
          if (stickId >= 0) { fwd = -stickY; side = stickX; }
          jump = keys.has(' ') || touchJump;
        }
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
        let mx = fx * fwd + rx * side, mz = fz * fwd + rz * side;
        const ml = Math.hypot(mx, mz);
        if (ml > 1) { mx /= ml; mz /= ml; }
        const c = classOf(myCls);
        const sprint = keys.has('shift') && fwd > 0;
        const speed = c.speed * (sprint ? 1.3 : 1) * (myFlags & 2 ? 1.35 : 1);
        if (!myDown) {
          const r = step(w, body, mx, mz, jump, speed, dt);
          if (r === 'pad') { sound('boing'); if (zs.zone === Z.tourney) kbz += 5; }
          if (jump && wasGround && !body.ground) sound('jump');
          wasGround = body.ground;
          if (dashT > 0) {
            dashT -= dt;
            const nx = body.x + dashX * 42 * dt, nz = body.z + dashZ * 42 * dt;
            if (!w.blocked(nx, nz, body.y)) { body.x = nx; body.z = nz; }
            else dashT = 0;
            view.puff(body.x, body.y + 1, body.z, 0xffe066, 1, 0.12);
          }
          if (Math.abs(kbx) + Math.abs(kbz) > 0.05) {
            const nx = body.x + kbx * dt, nz = body.z + kbz * dt;
            if (!w.blocked(nx, nz, body.y)) { body.x = nx; body.z = nz; } else kbx = kbz = 0;
            const k = Math.exp(-dt * (body.ground ? 7 : 1.2));
            kbx *= k; kbz *= k;
          }
          const hit = zs.zone === Z.tourney ? w.sweeperHit(body.x, body.y, body.z) : null;
          if (hit && Math.abs(kbx) + Math.abs(kbz) < 3) { kbx = hit[0]; kbz = hit[1]; body.vy = 6; body.ground = false; sound('whack'); shake(0.3); }
          // fell off an island: float back up
          if (body.y < w.fallY) {
            const cp = zs.zone === Z.tourney ? w.checkpointFor(body.z) : w.spawns[0];
            body = { x: cp[0] + (Math.random() - 0.5) * 3, y: cp[1] + 0.5, z: cp[2], vy: 0, ground: false };
            kbx = kbz = 0;
            toast(zs.zone === Z.tourney ? 'Splash into the clouds! Back to the checkpoint.' : 'Whoops! A friendly breeze floats you back up.');
            sound('poof');
          }
          // reached the trophy
          if (zs.zone === Z.tourney && w.points.trophy && Math.hypot(body.x - w.points.trophy[0], body.z - w.points.trophy[2]) < 2.4 && body.y > 9 && !racePlaces.includes(savedName)) send({ t: 'fin' });
        }
        if (!blocked && atkHeld) attack();
        if (t - lastSend > 0.05) { lastSend = t; send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw }, true); }
        // everyone to draw
        const list: ShownP[] = [];
        for (let i = 0; i < others.length; i += PS) {
          const id = others[i];
          if (id === myId) continue;
          const r = roster.get(id);
          if (!r) continue;
          list.push({ id, me: false, name: r.name, look: r.look, cls: others[i + 7], robe: r.robe, x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100, pitch: 0, hp: others[i + 5], max: others[i + 6], down: !!others[i + 8], swing: others[i + 9], flags: others[i + 10] });
        }
        const meR = roster.get(myId);
        list.push({ id: myId, me: true, name: savedName, look: meR?.look ?? getCharacter(), cls: myCls, robe: save.robe, x: body.x, y: body.y, z: body.z, yaw, pitch: view.aimPitch(), hp: myHp, max: myMax, down: !!myDown, swing, flags: myFlags });
        view.setPeople(list, dt);
        view.setEnemies(es, dt);
        view.setPets(bs, dt);
        view.setTurrets(ts);
        view.setProjectiles(pr);
        view.setNpcFocus(body.x, body.z);
        if (cine) {
          cineT += dt;
          // the intro: drift in from the clouds toward the academy, then down to the courtyard
          const k = Math.min(1, cineT / 22);
          cine = { px: 30 - 18 * k, py: 26 - 14 * k, pz: 150 - 118 * k, lx: 0, ly: 12 - 6 * k, lz: 0 };
        }
        const sh = shakeT > 0 ? shakeT : 0;
        shakeT = Math.max(0, shakeT - dt * 2);
        view.frame(dt, { x: body.x + (Math.random() - 0.5) * sh * 0.4, y: body.y + (Math.random() - 0.5) * sh * 0.3, z: body.z, yaw, pitch, dist: camDist }, cine);
        if (talking()) {
          typeT += dt;
          const full = talkText.dataset.full ?? '';
          const n = Math.min(full.length, Math.floor(typeT * 55));
          if (talkText.textContent!.length < n) { talkText.textContent = full.slice(0, n); if (n % 4 === 0) sound('talk'); }
        }
        // the HUD
        if (t - lastHud > 0.15) {
          lastHud = t;
          drawParty(); drawSkills(); drawBoss(); drawRace(); drawQuest();
          const u = blocked ? null : nearUse();
          promptEl.hidden = !u;
          if (u) promptEl.innerHTML = `<b>${touchMode ? '✋' : 'E'}</b> ${esc(useLabel(u))}`;
          downEl.hidden = !myDown;
          if (myDown) downEl.innerHTML = `💫 Knocked out!<small>Back in ${myDown}…</small>`;
        }
        if (myHp !== shownHp) {
          shownHp = myHp;
          meEl.querySelector<HTMLElement>('.mm-hpbar i')!.style.width = `${Math.max(0, (myHp / Math.max(1, myMax)) * 100)}%`;
          meEl.querySelector<HTMLElement>('.mm-hpbar span')!.textContent = `❤️ ${Math.max(0, myHp)} / ${myMax}`;
          meEl.classList.toggle('low', myHp < myMax * 0.3);
        }
      } else {
        // the title screen: a slow flight around the academy
        view.setPeople([], dt);
        const a = t * 0.05;
        view.frame(dt, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, dist: 1 }, { px: Math.sin(a) * 70, py: 22, pz: Math.cos(a) * 70, lx: 0, ly: 8, lz: 0 });
      }
    }
    raf = requestAnimationFrame(frame);

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('mythmash');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('mythmash');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that class'); startOrLobby(); });
      screen.innerHTML = `<div class="mm-card">${title}<p class="mm-spin">Joining…</p></div>`;
    } else startOrLobby();

    // in dev, a handle for testing in the console
    if (import.meta.env.DEV) (window as unknown as { __mm: unknown }).__mm = { get host() { return host; }, view, get body() { return body; }, set body(b: Body) { body = b; }, save, switchClass, playScene, showTalents, showUnder, showClasses, showBeasts, showWardrobe, look: (y: number, p: number) => { yaw = y; pitch = p; } };

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      leaveSession();
      music(-1);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('mouseup', onUp);
      removeEventListener('mousemove', onMouse);
      removeEventListener('resize', onResize);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      view.dispose();
      root.innerHTML = '';
    };
  },
};

export default game;

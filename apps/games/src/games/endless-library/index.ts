// The Endless Library, one of Tim's six mash-up ideas: "a tiny bit of every game". Every book on the shelves is a
// world you jump into (a wild-west gulch with a crashed starship, a snowy castle kingdom, a jungle of waterfalls).
// Professor Quill, an old owl librarian, sends up to 8 Inkwardens into books the Blank has drained to grey paper.
// What makes it different: before each book the team fills in the story's blanks (what you ride, what everyone is
// like, what the sky rains, what the villain is scared of), and the book becomes what you wrote. While you play,
// new blanks pop up ("Then, all of a sudden, ___!") every time you free someone and when the boss is half beaten,
// and the whole team picks what happens next. Quill reads your story back when the book is saved. You write your own
// spells too ("A Flaming Whale!", words.ts and magic.ts), bosses hide behind their own words until you spell a better
// one, and the Unwritten Book (pages.ts) goes on for as many pages as you can write. Peace in Hearthpage (flowers, rescued friends, the
// Bookbinder's shop), a party in Story Night (vote on a twist, then race or grab pages, no clocks), and a sad
// backstory: the Blank is the first story ever written, the one Quill never finished.
//
// Multiplayer is the hub's usual: auto-join an online game or host one (⚙️ Settings), the lobby otherwise, a room
// code or a QR code to scan, Party tickets, and Shift+click to host.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { getCharacter, type Character } from '../../hub/character';
import { autoJoinOn, takeForceHost } from '../../hub/joinmode';
import {
  AREAS, BURST, CHAPTER_END, ENDING, ENEMIES, FOLK, GROW_MS, HP_LEVELS, INTRO, MAX_PLAYERS, PARTY, PLAYER_SPEED, RESPAWN, SHOP_AT, BLANKS, FEAR_ABOUT, SUDDEN,
  SPLASHES, STEED_SPEED, SWORDS, TWISTS, checkpoint, hpCost, maxHp, plotPos, quillHint, ALL_CHAPTERS, CH, chaptersDone, type AreaId, type Line,
} from './data';
import { COCOON, ES, Host, PS, emptyWorld, type Save, type State, type ToFriend, type ToHost, type WorldSave } from './sim';
import { View, type ShownP } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';
import { heightAt, isBook, step, type Body } from './world';
import { sound } from './audio';
import { CART, LETTER, TH, WELL } from './magic';
import { ADJS, ELITE_ABOUT, FOLK_WORD, MARKS, NOUNS, PLACES, QUESTS, START_VOCAB, WEAK, adjBit, markBit, nounBit, spellName, vocabFor, wordName } from './words';

const GAME_ID = 'endless-library';
const TITLE = 'The Endless Library';
const NAME_KEY = 'endless-library-name';
const SAVE_KEY = 'endless-library-v1';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n: number) => Math.floor(n).toLocaleString('en-US');

interface MySave extends Save { chapters: number; intro: boolean; world: WorldSave; bestWave: number; tipWord?: boolean }
const countWords = (v: number) => v.toString(2).replace(/0/g, '').length - 1; // the full stop doesn't count
function loadSave(): MySave {
  const d: MySave = { ink: 0, sword: 0, splash: 0, hpLv: 0, steed: false, vocab: START_VOCAB, adj: 0, noun: 0, mark: 0, chapters: 0, intro: false, world: emptyWorld(), bestWave: 0 };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    if (s && typeof s === 'object') {
      const m: MySave = { ...d, ...s, world: { ...emptyWorld(), ...(s.world ?? {}) } };
      // a save from before word spells: you already know what your story friends would have taught you
      if (typeof s.vocab !== 'number') m.vocab = vocabFor(m.chapters | m.world.chapters, m.world.folk);
      return m;
    }
  } catch { /* start fresh */ }
  return d;
}

const FACES: Record<string, string> = { 'Professor Quill': '🦉', 'The Blank': '📄', Page: '🧒', Everyone: '📖' };

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = TITLE;
    if (!hasWebGL2()) return showNo3D(root, TITLE, onExit);
    root.innerHTML = `<div class="el">
      <canvas class="el-canvas"></canvas>
      <div class="el-hurt"></div>
      <div class="el-hud" hidden>
        <div class="el-box el-hp"><span></span><div class="el-bar"><i></i></div><div class="el-burst"><i></i></div><small class="el-bt"></small></div>
        <div class="el-box el-goal"></div>
        <div class="el-boss" hidden><span></span><div class="el-bar"><i></i></div></div>
        <div class="el-letters" hidden></div>
        <div class="el-right"><div class="el-box el-ink"></div><div class="el-btns"><button data-a="ride" title="Ride (R)" hidden>🐴</button><button data-a="words" title="My words (T)">🔤</button><button data-a="shop" title="Bookbinder (B)">📖</button><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div></div>
        <div class="el-box el-team"></div>
        <div class="el-box el-scores" hidden></div>
        <div class="el-cross"></div>
        <div class="el-arrow" hidden>➤<small></small></div>
        <div class="el-toasts"></div>
        <div class="el-banner" hidden></div>
        <div class="el-ko" hidden></div>
        <div class="el-prompt" hidden></div>
        <div class="el-vote" hidden></div>
        <div class="el-sudden" hidden></div>
        <div class="el-slots"></div>
        <div class="el-touch"><div class="el-stick"><i></i></div><button class="el-t el-tjump">⤒</button><button class="el-t el-tswap">🔁</button><button class="el-t el-tatk">✒️</button><button class="el-t el-tspell"><span>🎹</span><i></i></button><button class="el-t el-tburst">🌈</button><button class="el-t el-tuse">✋</button><button class="el-t el-tride">🐴</button></div>
        <div class="el-hint"></div>
      </div>
      <div class="el-talk" hidden><div class="face"></div><div class="who"></div><div class="say"></div><div class="more">Click, Space or Enter ▶</div><button class="skip" data-a="skip-talk">Skip ⏭</button></div>
      <div class="el-pop el-shop" hidden></div>
      <div class="el-pop el-words" hidden></div>
      <div class="el-pop el-invite" hidden></div>
      <div class="el-pop el-menu" hidden></div>
      <div class="el-screen"></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.el')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.el-canvas');
    const hud = $('.el-hud'), screen = $('.el-screen'), hpEl = $('.el-hp'), goalEl = $('.el-goal'), inkEl = $('.el-ink'), teamEl = $('.el-team');
    const toastsEl = $('.el-toasts'), bannerEl = $('.el-banner'), koEl = $('.el-ko'), slotsEl = $('.el-slots'), hintEl = $('.el-hint'), hurtEl = $('.el-hurt');
    const wordsEl = $('.el-words'), lettersEl = $('.el-letters'), castBtn = $('.el-tspell');
    const shopEl = $('.el-shop'), inviteEl = $('.el-invite'), menuEl = $('.el-menu'), talkEl = $('.el-talk'), promptEl = $('.el-prompt'), voteEl = $('.el-vote'), suddenEl = $('.el-sudden');
    const bossEl = $('.el-boss'), arrowEl = $('.el-arrow'), scoresEl = $('.el-scores'), rideBtn = $<HTMLButtonElement>('[data-a="ride"]');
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
    let others: number[] = [], es: number[] = [];
    let st: State | null = null;
    const save = loadSave();
    let ink = save.ink, sword = save.sword, splash = save.splash, hpLv = save.hpLv, steed = save.steed, burstV = 0;
    let vocab = save.vocab, adj = save.adj, noun = save.noun, mark = save.mark, stolen = -1, spellAt = 0, spellLen = 1, ths: number[] = [];
    let score = 0, lap = 0, cp = 1, done = 0;
    let myHp = maxHp(hpLv), myMax = maxHp(hpLv), myDead = false, deadUntil = 0;
    let clockOffset: number | null = null;
    const now = () => performance.now() / 1000;
    const hostTime = () => (host ? host.now() : now() + (clockOffset ?? 0));
    let area: AreaId = 'stacks';
    let body: Body = { x: 0, y: 0, z: 12, vy: 0, ground: true };
    let yaw = Math.PI, pitch = -0.18, held = 0, cdUntil = 0, swing = 0, riding = false;
    let myVote = -1;

    const writeSave = () => {
      if (host) save.world = { chapters: host.world.chapters, folk: [...host.world.folk], plots: host.world.plots.map((p) => [p[0], p[1]] as [number, number]), page: host.world.page };
      Object.assign(save, { ink, sword, splash, hpLv, steed, vocab, adj, noun, mark });
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ }
    };
    addEventListener('games:save', writeSave);
    addEventListener('pagehide', writeSave);

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }
    const mySave = (): Save => ({ ink, sword, splash, hpLv, steed, vocab, adj, noun, mark });

    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Inkwarden ${Math.floor(Math.random() * 900 + 100)}`;

    // ---------- story ----------
    let talkQueue: Line[] = [];
    let afterTalk: (() => void) | null = null;
    function talk(lines: Line[], then?: () => void) {
      talkQueue = [...lines];
      afterTalk = then ?? null;
      document.exitPointerLock?.();
      nextLine();
    }
    function nextLine() {
      const l = talkQueue.shift();
      if (!l) { talkEl.hidden = true; const f = afterTalk; afterTalk = null; f?.(); return; }
      talkEl.hidden = false;
      const folk = Object.values(FOLK).find((f) => f.name === l.who);
      talkEl.querySelector<HTMLElement>('.face')!.textContent = FACES[l.who] ?? (folk ? '💬' : '📖');
      talkEl.querySelector<HTMLElement>('.face')!.style.background = folk?.color ?? '#3a4a7a';
      talkEl.querySelector('.who')!.textContent = l.who;
      talkEl.querySelector('.say')!.textContent = l.text;
      sound('page');
    }
    talkEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-a="skip-talk"]')) { talkQueue = []; nextLine(); return; }
      nextLine();
    });

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      switch (m.t) {
        case 'welcome': myId = m.id; break;
        case 'full': break;
        case 'state': {
          const was = st;
          st = m.s;
          if (st.area !== shownArea) { arrived(st.area); drawInk(); }
          view.update(st);
          if (was && was.phase !== st.phase) phaseChanged(was, st);
          if ((st.phase === 'vote' && was?.phase !== 'vote') || (st.phase === 'words' && (was?.phase !== 'words' || was.wordI !== st.wordI)) || (st.phase === 'cards' && was?.phase !== 'cards')) myVote = -1;
          drawGoal(); drawVote();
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
          others = m.ps; es = m.es;
          view.setProjectiles(m.pr);
          view.setPickups(m.pk);
          view.setWarns(m.ws);
          ths = m.th;
          view.things.set(ths);
          for (let i = 0; i < m.ps.length; i += PS) {
            if (m.ps[i] !== myId) continue;
            const hp = m.ps[i + 5];
            if (hp < myHp - 0.5 && !myDead) { hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 60); }
            myHp = hp; myMax = m.ps[i + 6];
            const dead = !!m.ps[i + 9];
            if (dead && !myDead) { deadUntil = now() + RESPAWN; sound('ko'); riding = false; }
            myDead = dead;
          }
          break;
        }
        case 'me': {
          if (m.ink > ink) sound('coin');
          ink = m.ink; sword = m.sword; splash = m.splash; hpLv = m.hpLv; burstV = m.burst; score = m.score; lap = m.lap; cp = m.cp;
          if (m.steed && !steed) { toast('🐴 You have a clockwork steed! Press R (or 🐴) to ride.'); }
          steed = m.steed;
          vocab = m.vocab; adj = m.adj; noun = m.noun; mark = m.mark; stolen = m.stolen; spellAt = m.spellAt; spellLen = m.spellCd;
          if (m.done && !done) sound('win');
          done = m.done;
          writeSave();
          drawSlots(); drawShop(); drawWords(); drawInk();
          view.nextGate(cp);
          break;
        }
        case 'tp': body = { x: m.x, y: m.y, z: m.z, vy: 0, ground: true }; area = m.area; yaw = m.yaw; break;
        case 'fx': fx(m); break;
        case 'learn': {
          sound('free');
          const first = !save.tipWord;
          save.tipWord = true;
          toast(`🔤 New word: ${wordName(m.bit)}! ${touchMode ? 'Tap 🔤' : 'Press T'} to write it into your spell.`);
          if (first) writeSave();
          recordBest(GAME_ID, 'Words you know', countWords(vocab | m.bit));
          break;
        }
        case 'page':
          sound('win');
          banner(`Page ${m.ch} is written!`, `+${m.ink} ink`);
          recordBest(GAME_ID, 'Pages of the Unwritten Book', m.ch);
          break;
        case 'msg': if (m.big) banner(m.text.split('! ')[0] + (m.text.includes('! ') ? '!' : ''), m.text.includes('! ') ? m.text.slice(m.text.indexOf('! ') + 2) : ''); else toast(m.text); break;
        case 'story': {
          const told = st && st.story.length && m.key !== 'ending' ? [{ who: 'Professor Quill', text: `What a story! ${st.story.join(' ')}` }] : [];
          const lines = [...told, ...(m.key === 'ending' ? ENDING : CHAPTER_END[m.key])];
          sound('chapter');
          setTimeout(() => talk(lines), 1200);
          if (m.key === 'ending') { recordStat(GAME_ID, 'Times you finished the story'); partyRoundOver(GAME_ID); }
          break;
        }
        case 'chapter':
          if (!(save.chapters & m.bit)) { save.chapters |= m.bit; writeSave(); }
          recordBest(GAME_ID, 'Chapters saved', chaptersDone(save.chapters));
          break;
      }
    }

    function fx(m: Extract<ToFriend, { t: 'fx' }>) {
      const near = Math.hypot(m.x - body.x, m.z - body.z) < 30;
      switch (m.k) {
        case 'hit': view.puff(m.x, m.y, m.z, '#1a1a2a', 4, 3); view.text(m.x, m.y + 0.5, m.z, `${m.r}`); if (near) sound('hit'); break;
        case 'ko':
          if ((m.r ?? 0) < 0) { view.pages(m.x, m.y, m.z, 10); break; }
          view.puff(m.x, m.y, m.z, '#14141e', 10, 4, 0.18); view.rise(m.x, m.y, m.z, '#ffd23a');
          if (near) sound('pop');
          break;
        case 'boom': {
          const kind = m.s ?? 'slam';
          const c = kind === 'whale' ? '#5ac8ff' : kind === 'duck' ? '#ffd23a' : kind === 'ink' ? '#5a3aa0' : kind === 'ice' ? '#7ad8ff' : kind === 'erase' ? '#ffffff' : kind === 'rain' ? '#ffd23a' : '#ff7a3a';
          view.ring(m.x, m.y, m.z, m.r ?? 3, c);
          view.puff(m.x, m.y + 0.2, m.z, kind === 'ice' ? '#e8fcff' : kind === 'ink' ? '#14141e' : '#c8a878', 8, 5, 0.2);
          if (near) sound(kind === 'ice' ? 'ice' : kind === 'duck' ? 'quack' : kind === 'piano' ? 'piano' : 'boom');
          break;
        }
        case 'free': view.pages(m.x, m.y, m.z, 24); view.rise(m.x, m.y, m.z, '#ffd23a'); view.rise(m.x, m.y, m.z, '#ff6fb4'); sound('free'); recordStat(GAME_ID, 'Story friends freed'); break;
        case 'burst': view.burst(m.x, m.y, m.z, m.r ?? 7); sound('burst'); break;
        case 'heal': view.rise(m.x, m.y, m.z, '#5ad88a'); if (m.c === myId) sound('heal'); break;
        case 'hurt': if (m.c === myId) sound('hurt'); break;
        case 'pick': view.text(m.x, m.y + 0.5, m.z, m.s ?? '', '#8ac4ff'); if (m.c === myId || m.c === undefined) sound('coin'); break;
        case 'shoot': if (m.c !== myId && near) sound('shoot'); break;
        case 'splash': view.puff(m.x, m.y, m.z, SPLASHES[m.c ?? 0]?.color ?? '#4a7aff', m.r && m.r > 1 ? 14 : 5, 4); if (m.r && m.r > 1) view.ring(m.x, m.y - 0.5, m.z, m.r, SPLASHES[m.c ?? 0]?.color ?? '#4a7aff', 0.4); break;
        case 'swipe': if (m.c !== myId) { view.swipe(m.x, m.y, m.z, yawOf(m.c ?? -1), m.r ?? 0); if (near) sound('swing'); } break;
        case 'bossdown': view.pages(m.x, m.y, m.z, 40); view.burst(m.x, m.y - 2, m.z, 10); sound('win'); recordStat(GAME_ID, 'Bosses beaten'); break;
        case 'grow': view.rise(m.x, m.y, m.z, '#5ad88a'); sound('plant'); break;
        case 'cp': sound('cp'); break;
        case 'spell': view.text(m.x, m.y + 0.4, m.z, m.s ?? '', '#ffe066'); if (near) sound('spell'); if (m.c === myId) recordStat(GAME_ID, 'Word spells written'); break;
        case 'word': view.text(m.x, m.y + 0.3, m.z, m.s ?? '', m.r !== undefined ? ADJS[m.r].color : '#ff8a5a'); if (m.r !== undefined) { sound('cp'); view.rise(m.x, m.y, m.z, ADJS[m.r].color); } break;
        case 'letter': view.rise(m.x, m.y, m.z, '#ffd23a'); view.text(m.x, m.y + 0.6, m.z, m.s ?? ''); sound('cp'); break;
        case 'fixed': view.pages(m.x, m.y, m.z, 30); view.burst(m.x, m.y - 1.5, m.z, 9); view.text(m.x, m.y + 2, m.z, m.s ?? ''); sound('chapter'); break;
        case 'zap': { const from = view.things.at(m.r ?? -1); if (from) view.zap(from, m.x, m.y, m.z, m.s === 'bolt' ? '#ffe66a' : '#5a5a6a'); view.puff(m.x, m.y, m.z, m.s === 'bolt' ? '#fff4a0' : '#8a8a98', 4, 4); if (near) sound(m.s === 'bolt' ? 'zap' : 'pop'); break; }
      }
    }
    function yawOf(id: number) {
      for (let i = 0; i < others.length; i += PS) if (others[i] === id) return others[i + 4] / 100;
      return 0;
    }

    let shownArea: AreaId | '' = '';
    function arrived(a: AreaId) {
      area = a;
      if (!st) return;
      shownArea = a;
      view.setArea(a, st);
      const d = AREAS[a];
      banner(d.name, d.sub);
      sound('page');
      riding = false;
      if (a === 'stacks' && !save.intro) { save.intro = true; writeSave(); setTimeout(() => talk(INTRO), 800); }
    }

    function phaseChanged(was: State, s: State) {
      if (s.phase === 'boss') sound('boss');
      if (was.phase === 'words' && s.phase === 'explore' && !s.un && s.words.every((w) => w >= 0)) {
        sound('chapter');
        talk([
          { who: 'Professor Quill', text: `Here is the story you wrote: ${storyText(s)}` },
          { who: 'Professor Quill', text: `Now go and live it! Watch out: stories have surprises, and new blanks will pop up while you play. ${s.fear ? `And remember: ${FEAR_ABOUT[s.fear]}.` : ''}` },
        ]);
      }
      if ((s.phase === 'cleared' && !s.un) || s.phase === 'end') recordStat(GAME_ID, 'Stories written');
      if (s.phase === 'results') {
        const top = s.scores[0];
        if (top && top[0] === myId && s.scores.length > 1) recordStat(GAME_ID, 'Story Night wins');
      }
      void was;
    }

    // ---------- host side ----------
    function flush() {
      if (!host) return;
      if (host.worldDirty) { host.worldDirty = false; writeSave(); }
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
      host = new Host({ ...save.world, chapters: save.chapters | (save.world.chapters ?? 0) });
      stolen = -1; spellAt = 0;
      myId = host.join(savedName, getCharacter(), mySave());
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
        console.warn('Endless Library: could not open the game to friends', err);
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
        toast(autoJoinOn() ? 'The host closed their book. Finding another game…' : 'The host closed their book.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, look: getCharacter(), save: mySave() });
      showGame();
      setTimeout(() => { if ((link as unknown as { full?: boolean }).full && friend === link) { link.close(); friend = null; if (autoJoinOn()) void autoStart(true); else showLobby('That game is full (8 Inkwardens).'); } }, 1500);
    }

    function leaveSession() {
      clearInterval(hostTimer); clearInterval(snapTimer);
      if (host) writeSave();
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear();
      others = []; es = []; code = ''; myId = -1; clockOffset = null; st = null; myDead = false; shownArea = '';
    }

    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    const title = `<h1>The Endless Library<small>EVERY STORY EVER TOLD · UP TO 8 INKWARDENS</small></h1>`;
    function showLobby(msg = '') {
      leaveSession();
      hud.hidden = true;
      screen.hidden = false;
      const ch = chaptersDone(save.chapters);
      screen.innerHTML = `<div class="el-card el-lobby">${title}
        <p class="el-small" style="text-align:center">Chapters saved: ${ch} / ${chaptersDone(ALL_CHAPTERS)} · Ink: ${num(ink)}</p>
        <label class="el-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="el-go" data-l="host">Open the Library<small>Host a game. Friends join with the QR code or room code</small></button>
        <button class="el-ghost" data-l="auto">Join any game</button>
        <div class="el-join"><input class="el-codein" maxlength="12" placeholder="ROOM CODE"><button data-l="code">Join</button></div>
        <div class="el-online"><b>Libraries open right now</b><div class="el-online-list">Looking…</div></div>
        <p class="el-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <p class="el-tip">Tip: hold Shift when you click the game to host right away.</p>
        <button class="el-ghost" data-l="exit">← Games</button></div>`;
      const card = screen.querySelector<HTMLElement>('.el-lobby')!;
      const say = (t: string) => { const m = card.querySelector<HTMLElement>('.el-lmsg')!; m.hidden = !t; m.textContent = t; };
      const nameIn = card.querySelector<HTMLInputElement>('.el-name input')!;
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
        else if (a === 'code') join(card.querySelector<HTMLInputElement>('.el-codein')!.value);
      };
      void listOnline().then((games) => {
        const list = card.querySelector<HTMLElement>('.el-online-list');
        if (!list || !screen.contains(list)) return;
        const open = games.filter((g) => g.players < MAX_PLAYERS);
        list.innerHTML = open.length
          ? open.map((g) => `<button data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players} / ${MAX_PLAYERS}</span></button>`).join('')
          : '<i>No libraries open right now. Open one!</i>';
      }).catch(() => { const list = card.querySelector('.el-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function autoStart(skipJoin = false) {
      hud.hidden = true;
      screen.hidden = false;
      screen.innerHTML = `<div class="el-card">${title}<p class="el-spin">Looking for a library to join…</p>
        <button class="el-ghost" data-a="host-now">Open my own</button><button class="el-ghost" data-a="exit">← Games</button></div>`;
      let cancelled = false;
      screen.querySelector<HTMLElement>('[data-a="host-now"]')!.onclick = () => { cancelled = true; void startHosting(); };
      screen.querySelector<HTMLElement>('[data-a="exit"]')!.onclick = () => onExit();
      if (!skipJoin) {
        try {
          const games = (await Promise.race([listOnline(), new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), 6000))]))
            .filter((g) => g.players < MAX_PLAYERS && g.code !== code);
          for (const g of games.slice(0, 2)) {
            if (cancelled || !alive) return;
            screen.querySelector('.el-spin')!.textContent = `Joining ${g.name}’s library…`;
            try { await startJoining(g.code); return; } catch { /* try the next one, then host */ }
          }
        } catch (err) { console.warn('Endless Library: could not look for games', err); }
      }
      if (cancelled || !alive) return;
      await startHosting();
    }

    // ---------- screens ----------
    function showGame() {
      screen.hidden = true;
      screen.innerHTML = '';
      hud.hidden = false;
      drawSlots(); drawInk(); drawTeam();
      hintEl.textContent = touchMode ? 'Left side: move. Right side: look. ✒️ attacks, the round picture casts your spell, 🔤 changes its words.' : 'Click attacks · 1 sword, 2 ink · V or 3 casts your spell, T changes its words · F Color Burst · E use · R ride · B Bookbinder';
      setTimeout(() => { hintEl.textContent = ''; }, 16000);
    }

    function toast(text: string) {
      const t = document.createElement('div');
      t.className = 'el-toast';
      t.textContent = text;
      toastsEl.appendChild(t);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 4500);
      setTimeout(() => t.remove(), 5000);
    }
    let bannerTimer = 0;
    function banner(big: string, small = '') {
      bannerEl.hidden = false;
      bannerEl.classList.toggle('long', big.length > 24);
      bannerEl.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
      bannerEl.classList.remove('pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => { bannerEl.hidden = true; }, 4200);
    }

    function drawInk() { inkEl.textContent = `💧 ${num(ink)} ink`; rideBtn.hidden = !steed && !(st && isBook(st.area)); }

    function bossInfo(): { hp: number; max: number } | null {
      for (let i = 0; i < es.length; i += ES) {
        const k = es[i + 1];
        if (k >= 20 && k < 30) return { hp: es[i + 6], max: es[i + 7] };
      }
      return null;
    }

    const thingData = (k: number) => { const out: number[] = []; for (let i = 0; i < ths.length; i += TH) if (ths[i + 1] === k) out.push(ths[i + 8]); return out; };

    /** The word being spelled, letter by letter. */
    function drawLetters() {
      const w = st?.letters ?? '';
      lettersEl.hidden = !w;
      const html = [...w].map((c) => `<b class="${c === '_' ? '' : 'on'}">${c === '_' ? '?' : c}</b>`).join('') + '<small>Collect the letters</small>';
      if (w && lettersEl.innerHTML !== html) lettersEl.innerHTML = html;
    }

    function drawGoal() {
      if (!st) return;
      const s = st;
      const t = Math.max(0, s.endAt - hostTime());
      const a = AREAS[s.area];
      let big = a.name, small = '';
      if (s.travel) {
        const left = Math.max(0, Math.ceil(s.travel.at - hostTime()));
        big = `📖 ${s.travel.label} in ${left}…`;
        small = roster.size > 1 ? 'The whole party jumps in together!' : 'Step off the circle to stay here';
        if (host) small += '<br><button data-a="skip">Go now</button>';
      } else if (s.un && s.phase !== 'words') {
        const p = PLACES.find((q) => q.id === s.area);
        if (s.phase === 'cards') { big = '📖 What happens next?'; small = `Pick the next page · ${s.votes.reduce((x, y) => x + y, 0)} / ${roster.size} picked${host && roster.size > 1 ? ' <button data-a="skip">Pick now</button>' : ''}`; }
        else if (s.phase === 'cleared' || !s.quest) { big = `📖 Page ${s.un} is written!`; small = 'Turning the page…'; }
        else {
          big = `${p?.icon ?? '📖'} Page ${s.un}`;
          let more = '';
          if (s.quest === 'rescue') more = `${s.cocoons.filter((c) => c === 3).length} / ${s.cocoons.length}`;
          else if (s.quest === 'color') more = thingData(WELL).map((v) => (v >= 100 ? '✅' : `${v}%`)).join(' ');
          else if (s.quest === 'cart') more = `${thingData(CART)[0] ?? 0}%`;
          small = `${QUESTS[s.quest].icon} ${QUESTS[s.quest].goal} ${more}<br>${ADJS[s.trouble].icon} ${ADJS[s.trouble].name} monsters: each ${ELITE_ABOUT[s.trouble]}`;
        }
      } else if (s.area === 'stacks') {
        small = s.chapters & 8 ? 'Story finished! Try the Unwritten Book (by the door), or write any book again with new words' : 'Talk to Professor Quill (E), then step on a glowing book';
      } else if (s.area === 'hearth') {
        if (s.party) {
          const end = host ? ' <button data-a="skip">End round</button>' : '';
          if (s.phase === 'vote') { big = '🎭 Story Night'; small = `Vote for a twist! ${s.votes.reduce((x, y) => x + y, 0)} / ${roster.size} voted`; }
          else if (s.phase === 'pages') { big = '📄 Page Scramble'; small = `You have ${score} pages · it ends when every page is found${end}`; }
          else if (s.phase === 'race') { big = '🐴 Steed Race'; small = done ? `You finished #${done}!` : `Lap ${Math.min(PARTY.laps, lap + 1)} / ${PARTY.laps} · Gate ${((cp - 1) % PARTY.checkpoints) + 1} / ${PARTY.checkpoints}${end}`; }
          else if (s.phase === 'results') { big = '🏆 Results'; small = `Next round in ${Math.ceil(t)}s · walk to the door to leave`; }
          if (s.twist && (s.phase === 'pages' || s.phase === 'race')) small += ` · ${TWISTS[s.twist].icon} ${TWISTS[s.twist].name}`;
        } else small = `${s.folk.length ? `${s.folk.length} story friends live here · ` : ''}Plant flowers (E) · visit the 📖 Bookbinder`;
      } else if (s.phase === 'words') {
        big = '✏️ Write the story';
        small = `Blank ${s.wordI + 1} of ${BLANKS.length} · ${s.votes.reduce((x, y) => x + y, 0)} / ${roster.size} picked${host && roster.size > 1 ? ' <button data-a="skip">Pick now</button>' : ''}`;
      } else if (s.area === 'margin') {
        if (s.phase === 'explore') small = 'Walk toward the Blank...';
        else if (s.phase === 'read') { big = '📖 Read the last chapter'; small = `Stand in the glowing circle and hold E: ${s.readers} / ${s.readNeed}`; }
        else if (s.phase === 'end') { big = '✨ The End'; small = 'Walk back to the door to go home'; }
        else small = s.bossName;
      } else {
        const freed = s.cocoons.filter((c) => c === 3).length;
        if (s.phase === 'explore') small = `Free the trapped story folk: ${freed} / ${s.cocoons.length} · ${a.rescues.map((r, i) => `${s.cocoons[i] === 3 ? '✅' : '📄'} ${FOLK[r.who].name}`).join(' ')}`;
        else if (s.phase === 'boss') small = `Beat the boss to save the story!${s.fear ? ` (${FEAR_ABOUT[s.fear]})` : ''}`;
        else small = 'Story saved! Walk back to the open book to go home';
      }
      const html = `${esc(big)}<small>${small}</small>`;
      if (goalEl.innerHTML !== html) goalEl.innerHTML = html;
      // the scoreboard in Story Night
      const showScores = s.party && (s.phase === 'pages' || s.phase === 'race' || s.phase === 'results');
      scoresEl.hidden = !showScores;
      if (showScores) {
        const list = s.scores.length ? s.scores : [[myId, score] as [number, number]];
        const sh = list.map(([id, v], i) => `<div>${['🥇', '🥈', '🥉'][i] ?? '·'} ${esc(roster.get(id)?.name ?? '?')} <b>${s.game === 'race' ? (v > 90 ? `#${100 - v}` : '') : v}</b></div>`).join('');
        if (scoresEl.innerHTML !== sh) scoresEl.innerHTML = sh;
      }
    }

    function storyText(s: State, upTo = BLANKS.length, live = false) {
      return BLANKS.slice(0, upTo).map((b, i) => {
        const w = s.words[i];
        const word = w >= 0 ? b.opts[w].word : live && i === s.wordI ? '_____' : '___';
        return b.line.replace('___', live ? `<b>${esc(word)}</b>` : word);
      }).join(' ');
    }

    let mySudden = -1;
    function drawSudden() {
      const s = st;
      if (!s || !s.sudden.length) { suddenEl.hidden = true; mySudden = -1; return; }
      suddenEl.hidden = false;
      const keys = ['Z', 'X', 'C'];
      const html = `<h3>✏️ Then, all of a sudden, ___!<small>${s.sVotes.reduce((x, y) => x + y, 0)} / ${roster.size} picked</small></h3>`
        + s.sudden.map((o, i) => `<button data-sudden="${i}" class="${mySudden === i ? 'mine' : ''}"><kbd>${keys[i]}</kbd> ${SUDDEN[o].icon} ${esc(SUDDEN[o].word)} <em>${s.sVotes[i] ?? 0}</em></button>`).join('');
      if (suddenEl.innerHTML !== html) suddenEl.innerHTML = html;
    }
    function sudden(i: number) { if (!st?.sudden.length) return; mySudden = i; send({ t: 'sudden', i }); sound('cp'); drawSudden(); }

    function drawVote() {
      drawSudden(); drawLetters();
      el.classList.toggle('picking', st?.phase === 'cards' || st?.phase === 'words' || st?.phase === 'vote');
      if (st && st.phase === 'cards') {
        const s = st;
        voteEl.hidden = false;
        const starting = new Set(s.cards.map((c) => c.ch)).size > 1;
        const html = `<h2>${starting ? 'Where does the story start?' : `✏️ Write page ${s.cards[0].ch}!`}<small>${s.votes.reduce((x, y) => x + y, 0)} / ${roster.size} picked · ${touchMode ? 'tap one' : 'press 1, 2 or 3'}</small></h2><div class="opts pages">${s.cards.map((c, i) => {
          const p = PLACES.find((q) => q.id === c.place)!, q = QUESTS[c.quest], a = ADJS[c.trouble];
          return `<button data-vote="${i}" class="${myVote === i ? 'mine' : ''}"><span>${p.icon}${q.icon}</span><b>${starting ? `Page ${c.ch}: ` : ''}${p.says[0].toUpperCase()}${p.says.slice(1)}, our heroes ${q.says}…</b><small>…but the monsters were ${a.icon} <u>${a.name}</u>. (Each ${ELITE_ABOUT[c.trouble]})</small><em>${s.votes[i] ?? 0}</em></button>`;
        }).join('')}</div>`;
        if (voteEl.innerHTML !== html) voteEl.innerHTML = html;
        return;
      }
      if (st && st.phase === 'words') {
        const s = st;
        voteEl.hidden = false;
        const b = BLANKS[s.wordI];
        const html = `<h2>✏️ Fill in the story!<small>${s.votes.reduce((x, y) => x + y, 0)} / ${roster.size} picked · press 1, 2 or 3 · the most picks wins</small></h2>`
          + `<p class="el-story">${storyText(s, s.wordI + 1, true)}</p>`
          + `<div class="opts">${s.wordOpts.map((o, i) => `<button data-vote="${i}" class="${myVote === i ? 'mine' : ''}"><span>${b.opts[o].icon}</span><b>${esc(b.opts[o].word)}</b><em>${s.votes[i] ?? 0} picks</em></button>`).join('')}</div>`;
        if (voteEl.innerHTML !== html) voteEl.innerHTML = html;
        return;
      }
      if (!st || st.phase !== 'vote' || !st.party) { voteEl.hidden = true; return; }
      voteEl.hidden = false;
      const html = `<h2>Vote for tonight's twist!<small>${st.votes.reduce((a, b) => a + b, 0)} / ${roster.size} voted · press 1, 2 or 3</small></h2><div class="opts">${st.twistOpts.map((tw, i) => `<button data-vote="${i}" class="${myVote === i ? 'mine' : ''}"><span>${TWISTS[tw].icon}</span><b>${TWISTS[tw].name}</b><small>${TWISTS[tw].about}</small><em>${st!.votes[i] ?? 0} votes</em></button>`).join('')}</div>`;
      if (voteEl.innerHTML !== html) voteEl.innerHTML = html;
    }

    function drawTeam() {
      const dead = new Set<number>();
      for (let i = 0; i < others.length; i += PS) if (others[i + 9]) dead.add(others[i]);
      const html = `<div>📚 Inkwardens ${roster.size} / ${MAX_PLAYERS}</div>` + [...roster].map(([id, r]) => `<div class="${dead.has(id) ? 'dead' : ''}">${id === 1 ? '👑' : '✒️'} ${esc(r.name)}${id === myId ? ' (you)' : ''}</div>`).join('')
        + (code ? `<div class="el-code-tag">${host ? 'Room code' : 'Code'} ${esc(code)}</div>` : host ? '<div class="el-code-tag">Offline</div>' : '');
      if (teamEl.innerHTML !== html) teamEl.innerHTML = html;
    }

    function drawSlots() {
      const slot = (n: number, icon: string, label: string, on: boolean) => `<button class="el-slot${on ? ' on' : ''}" data-slot="${n}"><b>${n}</b>${icon}<small>${esc(label)}</small></button>`;
      slotsEl.innerHTML = slot(1, '✒️', SWORDS[sword].name, held === 0) + slot(2, '💧', SPLASHES[splash].name, held === 1)
        + `<button class="el-slot el-spell" data-a="words"><b>3</b><span>${ADJS[adj].icon}${NOUNS[noun].icon}</span><small>${esc(spellName(adj, noun, mark, stolen))}</small><i></i></button>`;
      castBtn.querySelector('span')!.textContent = NOUNS[noun].icon;
      castBtn.style.borderColor = ADJS[stolen >= 0 ? stolen : adj].color;
      castBtn.classList.toggle('plus', stolen >= 0);
    }
    /** How long until your spell is ready, on both of its buttons. */
    function drawCooldown() {
      const left = Math.max(0, Math.min(1, (spellAt - hostTime()) / Math.max(0.1, spellLen)));
      for (const i of [slotsEl.querySelector<HTMLElement>('.el-spell i'), castBtn.querySelector<HTMLElement>('i')]) if (i) i.style.height = `${left * 100}%`;
      castBtn.classList.toggle('ready', left <= 0);
      slotsEl.querySelector('.el-spell')?.classList.toggle('ready', left <= 0);
    }

    // ---------- writing a spell ----------
    function drawWords() {
      if (wordsEl.hidden) return;
      const from = (bit: number) => { const who = Object.keys(FOLK_WORD).find((w) => FOLK_WORD[w] === bit); return who ? `Free ${FOLK[who].name}` : 'Hidden somewhere'; };
      const btn = (kind: string, i: number, bit: number, on: boolean, icon: string, name: string, about: string, how: string) => (vocab & bit
        ? `<button data-write="${kind}:${i}" class="${on ? 'on' : ''}"><span>${icon}</span><b>${esc(name)}</b><small>${esc(about)}</small></button>`
        : `<button disabled><span>🔒</span><b>? ? ?</b><small>${esc(how)}</small></button>`);
      const foes = Object.entries(WEAK).filter(([, a]) => a === adj).map(([k]) => ENEMIES[Number(k)].name.split(',')[0]);
      const top = wordsEl.querySelector('.el-card')?.scrollTop ?? 0;
      wordsEl.innerHTML = `<div class="el-card el-wordcard"><h2>🔤 Write your spell <span class="el-cash">${countWords(vocab)} / 21 words</span></h2>
        <p class="el-line">A <b style="color:${ADJS[adj].color}">${ADJS[adj].name}</b> <b>${NOUNS[noun].name}</b><b class="mk">${MARKS[mark].sign.trim()}</b></p>
        <p class="el-small">${NOUNS[noun].about}. ${ADJS[adj].about}.${mark ? ` ${MARKS[mark].about}.` : ''} ${foes.length ? `Does double to: ${foes.join(', ')}.` : ''}</p>
        <h3>Describing word</h3><div class="el-wg">${ADJS.map((a, i) => btn('adj', i, adjBit(i), adj === i, a.icon, a.name, a.about, from(adjBit(i)))).join('')}</div>
        <h3>Thing</h3><div class="el-wg">${NOUNS.map((n, i) => btn('noun', i, nounBit(i), noun === i, n.icon, n.name, n.about, from(nounBit(i)))).join('')}</div>
        <h3>Mark</h3><div class="el-wg">${MARKS.map((m, i) => btn('mark', i, markBit(i), mark === i, m.sign.trim(), m.name, m.about, m.from)).join('')}</div>
        <p class="el-small">Monsters with a glowing ring have a describing word too. Beat one, and your next spell is ready at once and gets that word on top!</p>
        <button class="el-go" data-a="close-words">Done</button></div>`;
      wordsEl.querySelector('.el-card')!.scrollTop = top;
    }
    function openWords() { wordsEl.hidden = false; document.exitPointerLock?.(); drawWords(); }
    function write(what: string) {
      const [k, i] = what.split(':');
      if (k === 'adj') adj = Number(i); else if (k === 'noun') noun = Number(i); else mark = Number(i);
      send({ t: 'write', adj, noun, mark });
      sound('page');
      writeSave(); drawWords(); drawSlots();
    }
    let castWait = 0;
    function cast() {
      if (!st || myDead || myId < 0 || talking()) return;
      if (riding) { toast('Get off your steed to say a spell'); return; }
      if (st.phase !== 'explore' && st.phase !== 'boss') return;
      if (!isBook(st.area)) { toast('Spells only work inside a book'); return; }
      if (hostTime() < spellAt - 0.05 || now() < castWait) return;
      castWait = now() + 0.3;
      swing++;
      send({ t: 'spell', dx: Math.sin(yaw), dz: Math.cos(yaw) });
    }

    function drawShop() {
      if (shopEl.hidden) return;
      const path = (list: { name: string }[], at: number) => `<div class="el-path">${list.map((w, i) => `<span class="${i === at ? 'on' : i < at ? 'have' : ''}">${esc(w.name)}</span>`).join('')}</div>`;
      const ns = SWORDS[sword + 1], np = SPLASHES[splash + 1];
      const hpMax = hpLv >= HP_LEVELS;
      shopEl.innerHTML = `<div class="el-card el-shopcard"><h2>📖 The Bookbinder <span class="el-cash">💧 ${num(ink)}</span></h2>
        <p class="el-small">Knock out the Blank's monsters for ink drops, free story folk, beat bosses and pick flowers in Hearthpage. Your gear and ink are saved.</p>
        <div class="el-items">
          <button data-buy="sword" ${!ns || ink < ns.cost ? 'disabled' : ''} class="${ns ? '' : 'max'}"><span class="el-ic">✒️</span><b>${ns ? esc(ns.name) : 'Best Quill-sword!'}</b><small>${ns ? `${ns.dmg} damage, hits ${ns.hits} at once` : 'You have The First Pen'}</small>${path(SWORDS, sword)}<i>${ns ? `💧 ${num(ns.cost)}` : 'Max'}</i></button>
          <button data-buy="splash" ${!np || ink < np.cost ? 'disabled' : ''} class="${np ? '' : 'max'}"><span class="el-ic">💧</span><b>${np ? esc(np.name) : 'Best ink!'}</b><small>${np ? `${np.dmg} damage${np.shots > 1 ? ` x${np.shots}` : ''}${np.splash ? ', splashes' : ''}` : 'You have Comet Ink'}</small>${path(SPLASHES, splash)}<i>${np ? `💧 ${num(np.cost)}` : 'Max'}</i></button>
          <button data-buy="hp" ${hpMax || ink < hpCost(hpLv) ? 'disabled' : ''} class="${hpMax ? 'max' : ''}"><span class="el-ic">❤️</span><b>Paper Heart</b><small>+20 max health (up to ${maxHp(HP_LEVELS)})</small><div class="el-path"><span class="on">${maxHp(hpLv)} health</span></div><i>${hpMax ? 'Max' : `💧 ${num(hpCost(hpLv))}`}</i></button>
        </div>
        <button class="el-go" data-a="close-shop">Done</button></div>`;
    }
    function openShop() { shopEl.hidden = false; document.exitPointerLock?.(); drawShop(); }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?library=${code}#endless-library`;
      inviteEl.hidden = false;
      document.exitPointerLock?.();
      inviteEl.innerHTML = `<div class="el-card"><h2>Join my Library!</h2><img class="el-qr" alt="QR code"><p>Scan it with a phone or tablet, or open The Endless Library anywhere and type the room code: <b class="el-code">${esc(code)}</b></p><p class="el-small">Up to ${MAX_PLAYERS} Inkwardens. ${roster.size} here now.</p><button class="el-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.el-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.el-qr')?.remove(); }
    }

    function showMenu() {
      menuEl.hidden = false;
      document.exitPointerLock?.();
      menuEl.innerHTML = `<div class="el-card"><h2>📚 ${TITLE}</h2>
        <label class="el-name">Your name <input maxlength="14" value="${esc(savedName)}"></label>
        <button class="el-go" data-a="close-menu">Keep playing</button>
        <button class="el-ghost" data-a="invite">📱 Invite friends (QR code)</button>
        <button class="el-ghost" data-a="story">📜 Hear the beginning of the story again</button>
        ${friend ? '<button class="el-ghost" data-a="host-own">Open my own library</button>' : '<button class="el-ghost" data-a="find">Look for another library</button>'}
        ${autoJoinOn() ? '' : '<button class="el-ghost" data-a="lobby">Back to the lobby</button>'}
        <div class="el-join"><input class="el-codein" maxlength="12" placeholder="ROOM CODE"><button data-a="join-code">Join</button></div>
        <button class="el-ghost" data-a="exit">← Quit to games</button></div>`;
      const input = menuEl.querySelector<HTMLInputElement>('.el-name input')!;
      input.onchange = () => { savedName = input.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-a],[data-buy],[data-slot],[data-vote],[data-sudden],[data-write]');
      if (!b) return;
      if (b.dataset.buy) { send({ t: 'buy', what: b.dataset.buy as 'sword' | 'splash' | 'hp' }); sound('buy'); return; }
      if (b.dataset.write) { write(b.dataset.write); return; }
      if (b.dataset.slot) { setHeld(Number(b.dataset.slot) - 1); return; }
      if (b.dataset.vote !== undefined) { vote(Number(b.dataset.vote)); return; }
      if (b.dataset.sudden !== undefined) { sudden(Number(b.dataset.sudden)); return; }
      const a = b.dataset.a;
      if (a === 'shop') openShop();
      else if (a === 'close-shop') shopEl.hidden = true;
      else if (a === 'words') openWords();
      else if (a === 'close-words') wordsEl.hidden = true;
      else if (a === 'invite') { menuEl.hidden = true; void showInvite(); }
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') showMenu();
      else if (a === 'close-menu') menuEl.hidden = true;
      else if (a === 'story') { menuEl.hidden = true; talk(INTRO); }
      else if (a === 'ride') toggleRide();
      else if (a === 'skip') send({ t: 'skip' });
      else if (a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'find') { menuEl.hidden = true; leaveSession(); void autoStart(); }
      else if (a === 'lobby') { menuEl.hidden = true; showLobby(); }
      else if (a === 'join-code') {
        const c = menuEl.querySelector<HTMLInputElement>('.el-codein')!.value;
        menuEl.hidden = true;
        startJoining(c).catch((err) => toast(err instanceof Error ? err.message : 'Could not join that game'));
      } else if (a === 'exit') onExit();
    });

    // ---------- keys, mouse and touch ----------
    const keys = new Set<string>();
    let atkHeld = false, useHeld = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !shopEl.hidden || !wordsEl.hidden || !inviteEl.hidden || !menuEl.hidden;
    const talking = () => !talkEl.hidden;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keyup') { keys.delete(k); if (k === 'e') setUse(false); return; }
      if (hud.hidden) return;
      if (talking()) { if (k === ' ' || k === 'enter' || k === 'e') { e.preventDefault(); nextLine(); } else if (k === 'escape') { talkQueue = []; nextLine(); } return; }
      if (k === 'escape') {
        if (!shopEl.hidden) shopEl.hidden = true;
        else if (!wordsEl.hidden) wordsEl.hidden = true;
        else if (!inviteEl.hidden) inviteEl.hidden = true;
        else if (!menuEl.hidden) menuEl.hidden = true;
        else showMenu();
        return;
      }
      keys.add(k);
      if (k === 'b') { if (shopEl.hidden) openShop(); else shopEl.hidden = true; }
      else if (k === 't') { if (wordsEl.hidden) openWords(); else wordsEl.hidden = true; }
      else if ((st?.phase === 'vote' || st?.phase === 'words' || st?.phase === 'cards') && (k === '1' || k === '2' || k === '3')) vote(Number(k) - 1);
      else if (st?.sudden.length && (k === 'z' || k === 'x' || k === 'c')) sudden('zxc'.indexOf(k));
      else if (k === 'q') setHeld(held ? 0 : 1);
      else if (k === '1' || k === '2') setHeld(Number(k) - 1);
      else if (k === 'v' || k === '3') cast();
      else if (k === 'f') burst();
      else if (k === 'r') toggleRide();
      else if (k === 'e' && !e.repeat) setUse(true);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (touchMode || popOpen()) return;
      if (talking()) { nextLine(); return; }
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
      if (e.button === 0) atkHeld = true;
      if (e.button === 2) setHeld(held ? 0 : 1);
    });
    const onUp = (e: MouseEvent) => { if (!touchMode && e.button === 0) atkHeld = false; };
    addEventListener('mouseup', onUp);
    const onMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * 0.0026;
      pitch = Math.max(-1.1, Math.min(0.7, pitch - e.movementY * 0.0026));
    };
    addEventListener('mousemove', onMouse);
    canvas.addEventListener('wheel', (e) => { if (!popOpen()) setHeld(e.deltaY > 0 ? 1 : 0); }, { passive: true });

    const stickEl = $('.el-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, stickX = 0, stickY = 0, sx0 = 0, sy0 = 0, lookId = -1, lx0 = 0, ly0 = 0, touchJump = false;
    canvas.addEventListener('touchstart', (e) => {
      if (talking()) { nextLine(); e.preventDefault(); return; }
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
          pitch = Math.max(-1.1, Math.min(0.7, pitch - (t.clientY - ly0) * 0.006));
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
    hold('.el-tatk', () => { atkHeld = true; }, () => { atkHeld = false; });
    hold('.el-tjump', () => { touchJump = true; }, () => { touchJump = false; });
    hold('.el-tswap', () => setHeld(held ? 0 : 1), () => {});
    hold('.el-tspell', () => cast(), () => {});
    hold('.el-tburst', () => burst(), () => {});
    hold('.el-tuse', () => setUse(true), () => setUse(false));
    hold('.el-tride', () => toggleRide(), () => {});

    // ---------- actions ----------
    function setHeld(h: number) { if (held !== h) { held = h; drawSlots(); } }
    function vote(i: number) { if (st?.phase !== 'vote' && st?.phase !== 'words' && st?.phase !== 'cards') return; myVote = i; send({ t: 'vote', i }); sound('cp'); drawVote(); }
    function burst() {
      if (myDead || burstV < BURST.fill) { if (!myDead) toast('🌈 Color Burst fills up as you hit monsters'); return; }
      send({ t: 'burst' });
    }
    function toggleRide() {
      if (!steed && !(st && isBook(st.area))) { toast('Free Bolt the robot in Dustwater Gulch to get a clockwork steed to ride everywhere'); return; }
      if (myDead || st?.phase === 'race') return;
      riding = !riding;
      sound(riding ? 'neigh' : 'cp');
    }
    let readingOn = false;
    function setUse(on: boolean) {
      useHeld = on;
      if (!on) { if (readingOn) { readingOn = false; send({ t: 'read', on: false }); } return; }
      if (!st || myDead) return;
      const it = nearThing();
      if (!it) return;
      if (it.kind === 'quill') talk([{ who: 'Professor Quill', text: quillHint(st.chapters) }]);
      else if (it.kind === 'folk') { const f = FOLK[it.who!]; talk([{ who: f.name, text: f.home[Math.floor(Math.random() * f.home.length)] }]); }
      else if (it.kind === 'plot') send({ t: 'plot', i: it.i! });
      else if (it.kind === 'shop') openShop();
      else if (it.kind === 'read') { readingOn = true; send({ t: 'read', on: true }); }
    }
    function nearThing(): { kind: 'quill' | 'folk' | 'plot' | 'shop' | 'read'; who?: string; i?: number; label: string } | null {
      if (!st) return null;
      if (st.area === 'stacks') {
        const q = view.talkSpots.get('quill');
        if (q && Math.hypot(q.x - body.x, q.z - body.z) < 3.6) return { kind: 'quill', label: 'E: Talk to Professor Quill' };
      }
      if (st.area === 'hearth' && !st.party) {
        if (Math.hypot(SHOP_AT[0] - body.x, SHOP_AT[1] - body.z) < 3.2) return { kind: 'shop', label: 'E: Visit the Bookbinder' };
        for (let i = 0; i < st.plots.length; i++) {
          const [x, z] = plotPos(i);
          if (Math.hypot(x - body.x, z - body.z) > 2.4) continue;
          const [f, ready] = st.plots[i];
          if (f < 0) return { kind: 'plot', i, label: 'E: Plant a seed 🌱' };
          const left = ready - Date.now();
          return left > 0 ? { kind: 'plot', i, label: `🌱 Growing… ${Math.ceil(left / 1000)}s` } : { kind: 'plot', i, label: 'E: Pick the flowers 🌸 (+15 ink)' };
        }
        const who = view.folkNear(body.x, body.z, 2.6);
        if (who) return { kind: 'folk', who, label: `E: Talk to ${FOLK[who].name}` };
      }
      if (st.area === 'margin' && st.phase === 'read') {
        const [bx, bz] = AREAS.margin.bossAt!;
        if (Math.hypot(bx - body.x, bz + 8 - body.z) < 6) return { kind: 'read', label: readingOn ? `📖 Reading… ${st.readers} / ${st.readNeed}` : 'Hold E: Read the last chapter together' };
      }
      return null;
    }

    function attack() {
      const t = now();
      if (t < cdUntil || myDead || myId < 0 || riding || talking()) return;
      const w = held ? SPLASHES[splash] : SWORDS[sword];
      cdUntil = t + w.cd;
      swing++;
      const d = view.aimDir();
      if (held) sound('shoot');
      else { sound('swing'); view.swipe(body.x + Math.sin(yaw) * 1.2, body.y + 1.1, body.z + Math.cos(yaw) * 1.2, yaw, sword); }
      send({ t: 'atk', dx: d.x, dy: d.y, dz: d.z });
    }

    // ---------- the loop ----------
    let lastFrame = now(), lastSend = 0, raf = 0, lastHud = 0;
    const onResize = () => view.resize();
    addEventListener('resize', onResize);
    function frame() {
      raf = requestAnimationFrame(frame);
      const t = now();
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      if (!hud.hidden && myId >= 0 && st && view.area) {
        const blocked = popOpen() || talking();
        const race = st.phase === 'race' && !done;
        if (race) riding = true;
        else if (st.phase === 'results' || st.phase === 'vote') riding = false;
        let fwd = 0, side = 0, jump = false;
        if (!blocked && !myDead && st.phase !== 'vote') {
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
        const tw = st.party ? (st.phase === 'pages' || st.phase === 'race' ? st.twist : '') : st.twist;
        const sprint = keys.has('shift') && fwd > 0;
        let speed = riding ? STEED_SPEED : PLAYER_SPEED * (sprint ? 1.35 : 1);
        if (tw === 'fast') speed *= 1.6;
        if (tw === 'tiny') speed *= 0.85;
        if (!myDead) step(area, body, mx, mz, jump, speed, dt, tw === 'low' || area === 'moon' ? 8 : 22, tw === 'low' ? 10 : 8);
        if (!blocked && atkHeld) attack();
        if (t - lastSend > 0.05) {
          lastSend = t;
          send({ t: 'p', x: body.x, y: body.y, z: body.z, yaw, held, riding }, true);
        }
        // everyone to draw
        const list: ShownP[] = [];
        for (let i = 0; i < others.length; i += PS) {
          const id = others[i];
          if (id === myId) continue;
          const r = roster.get(id);
          if (!r) continue;
          list.push({
            id, me: false, name: r.name, look: r.look, x: others[i + 1] / 100, y: others[i + 2] / 100, z: others[i + 3] / 100, yaw: others[i + 4] / 100,
            hp: others[i + 5], max: others[i + 6], held: others[i + 7], swing: others[i + 8], dead: !!others[i + 9], sword: others[i + 10], splash: others[i + 11], riding: !!others[i + 12],
          });
        }
        list.push({ id: myId, me: true, name: savedName, look: roster.get(myId)?.look ?? getCharacter(), x: body.x, y: body.y, z: body.z, yaw, hp: myHp, max: myMax, held, swing, dead: myDead, sword, splash, riding });
        view.setPeople(list, dt);
        view.setEnemies(es, dt);
        view.frame(dt, { x: body.x, y: body.y, z: body.z, yaw, pitch, dist: riding ? 6.5 : 5.4 }, { x: body.x, z: body.z });
        // the HUD
        drawCooldown();
        if (t - lastHud > 0.2) {
          lastHud = t;
          drawGoal(); drawLetters(); drawTeam(); drawArrow();
          const it = nearThing();
          promptEl.hidden = !it || blocked;
          if (it) promptEl.textContent = it.label;
          const b = bossInfo();
          bossEl.hidden = !b;
          if (b) { bossEl.querySelector('span')!.textContent = st.bossName || 'Boss'; bossEl.querySelector<HTMLElement>('i')!.style.width = `${(b.hp / Math.max(1, b.max)) * 100}%`; }
          if (st.area === 'hearth') view.update(st);
        }
        if (useHeld && st.phase === 'read' && !readingOn) setUse(true);
        hpEl.querySelector<HTMLElement>('.el-bar i')!.style.width = `${Math.max(0, (myHp / myMax) * 100)}%`;
        hpEl.querySelector('span')!.textContent = `❤️ ${Math.ceil(myHp)} / ${myMax}`;
        hpEl.querySelector<HTMLElement>('.el-burst i')!.style.width = `${(burstV / BURST.fill) * 100}%`;
        hpEl.querySelector<HTMLElement>('.el-burst')!.classList.toggle('full', burstV >= BURST.fill);
        hpEl.querySelector('.el-bt')!.textContent = burstV >= BURST.fill ? (touchMode ? '🌈 Ready! Tap 🌈' : '🌈 Color Burst ready! Press F') : '🌈 Color Burst';
        hpEl.classList.toggle('low', myHp < myMax * 0.3);
        koEl.hidden = !myDead;
        if (myDead) koEl.textContent = `📄 You turned into paper! Back in ${Math.max(1, Math.ceil(deadUntil - t))}…`;
      } else {
        if (!view.area && st) view.setArea(st.area, st);
        view.frame(dt, { x: Math.sin(t * 0.06) * 10, y: 1, z: Math.cos(t * 0.06) * 10, yaw: t * 0.06 + Math.PI, pitch: -0.05, dist: 8 });
      }
    }
    if (!view.area) {
      // the Great Stacks turn slowly behind the lobby
      const s0: State = new Host().state;
      view.setArea('stacks', s0);
    }
    raf = requestAnimationFrame(frame);
    // testing on a computer: window.__el in the console (only in dev)
    if (import.meta.env.DEV) (window as unknown as { __el: unknown }).__el = { get host() { return host; }, get body() { return body; }, set body(b: Body) { body = b; }, apply, openWords, cast, setYaw: (y: number, p: number) => { yaw = y; pitch = p; }, view };

    /** An arrow at the top of the screen pointing to where to go next. */
    function drawArrow() {
      if (!st) return;
      let tx: number | null = null, tz = 0, label = '';
      const a = AREAS[st.area];
      const near = (k: number, name: string, ok: (v: number) => boolean = () => true) => {
        let best = Infinity;
        for (let i = 0; i < ths.length; i += TH) {
          if (ths[i + 1] !== k || !ok(ths[i + 8])) continue;
          const x = ths[i + 2] / 100, z = ths[i + 4] / 100, d = Math.hypot(x - body.x, z - body.z);
          if (d < best) { best = d; tx = x; tz = z; label = name; }
        }
        return best < Infinity;
      };
      if (st.travel) tx = null;
      else if (near(LETTER, 'Letter') || near(WELL, 'Grey circle', (v) => v < 100) || near(CART, 'Story cart')) { /* the arrow is set */ }
      else if (a.rescues.length && st.phase === 'explore') {
        let best = Infinity;
        for (let i = 0; i < es.length; i += ES) {
          if (es[i + 1] !== COCOON) continue;
          const x = es[i + 2] / 100, z = es[i + 4] / 100, d = Math.hypot(x - body.x, z - body.z);
          if (d < best) { best = d; tx = x; tz = z; label = 'Trapped friend'; }
        }
      } else if (st.un && st.phase === 'cleared') tx = null;
      else if (st.phase === 'cleared' || st.phase === 'end') { const p = a.pads[0]; tx = p.x; tz = p.z; label = 'Way home'; }
      else if (st.phase === 'boss' || (st.area === 'margin' && st.phase === 'explore')) {
        for (let i = 0; i < es.length; i += ES) if (es[i + 1] >= 20 && es[i + 1] < 30) { tx = es[i + 2] / 100; tz = es[i + 4] / 100; label = 'Boss'; }
      } else if (st.area === 'margin' && st.phase === 'read') { tx = a.bossAt![0]; tz = a.bossAt![1] + 8; label = 'Reading circle'; }
      else if (st.area === 'stacks' && st.phase === 'explore' && (st.chapters & ALL_CHAPTERS) !== ALL_CHAPTERS) {
        const next = a.pads.find((p) => p.kind === 'book' && (!p.need || (st!.chapters & p.need) === p.need) && !(st!.chapters & (CH as Record<string, number>)[p.to]));
        if (next) { tx = next.x; tz = next.z; label = next.label; }
      } else if (st.phase === 'race') { const [x, z] = checkpoint(cp % PARTY.checkpoints); tx = x; tz = z; label = 'Next gate'; }
      if (tx === null || !bannerEl.hidden || !voteEl.hidden) { arrowEl.hidden = true; return; }
      const d = Math.hypot(tx - body.x, tz - body.z);
      if (d < 4) { arrowEl.hidden = true; return; }
      arrowEl.hidden = false;
      const ang = Math.atan2(tx - body.x, tz - body.z) - yaw;
      arrowEl.style.transform = `rotate(${-ang - Math.PI / 2}rad)`;
      arrowEl.querySelector('small')!.textContent = `${label} · ${Math.round(d)}m`;
      (arrowEl.querySelector('small') as HTMLElement).style.transform = `translateX(-50%) rotate(${ang + Math.PI / 2}rad)`;
    }
    void heightAt; void GROW_MS; void ENEMIES;

    // ---------- start: Party, a link, Shift+click, or Tim's auto-join rule ----------
    const urlCode = new URLSearchParams(location.search).get('library');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('library');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (takeForceHost(GAME_ID) || ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      startJoining(c).catch(() => { toast('Couldn’t join that library'); startOrLobby(); });
      screen.innerHTML = `<div class="el-card">${title}<p class="el-spin">Joining…</p></div>`;
    } else startOrLobby();

    return () => {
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

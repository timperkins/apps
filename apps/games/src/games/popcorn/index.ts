// P.C. (Popcorn), from Tim's handwritten page:
// "make a game called P.C. (pop corn) where you are a kernel (pop corn seed) with one ability: shield, throw, and heal.
//  Shield is temporary (2 sec every 5 sec), abilities' cool down is 5 sec. Throw picks up projectiles, then when you click
//  space bar again throws it. Heal eats nearby bullets and eats it, healing 1/2 heart. You have 2 hearts. If you get hit by
//  a projectile you take 1 heart of damage; once defeated you 'pop'. There are 4 stages: butter, salt, fire, microwave
//  (easy, hard, super hard, nightmare). 1 min for the first round, each round done the next is +30 sec. Once 1 min is
//  past, the butter melts, sending dense waves of projectiles."
// And Tim's next message: "the butter is in the middle of a pan, shooting projectiles everywhere on the pan, and you
// play with real people too that will join, or you can also play with bots to fill in."
//
// The rules live in sim.ts and run on the host's device; friends join with a code, a QR link, the online list or a
// Party ticket (net.ts). Every screen draws the same snapshot.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordBest, recordStat } from '../../hub/account';
import { partyHosted, partyName, partyRoundOver, partyTicket } from '../../party/link';
import { gameEvent, modOn, offerCards, perk, resetPerks } from '../../hub/mods/state';
import { autoJoinOn, autoJoinOrHost } from '../../hub/joinmode';
import {
  ABILITY_LIST, CARDS, CX, CY, COLORS, COOLDOWN, EMR, H, Host, MAX_HP, MAX_PLAYERS, MELT_TIME, PAN, PR, PS, SHAPES, SPEED, SS, STAGES, W,
  keepOnPan, type Ability, type Phase, type Snap, type ToFriend, type ToHost,
} from './sim';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';

const GAME_ID = 'popcorn';
const SAVE_KEY = 'pc-popcorn-v1';
const NAME_KEY = 'popcorn-name';
const BOTS_KEY = 'popcorn-bots';

const ABILITIES: Record<Ability, { icon: string; name: string; text: string }> = {
  shield: { icon: '🛡️', name: 'Shield', text: 'A bubble that blocks everything for 2 seconds. Ready every 5 seconds.' },
  throw: { icon: '🤾', name: 'Throw', text: 'Grabs a projectile next to you. Use it again to throw it. Hit the middle to stun it!' },
  heal: { icon: '😋', name: 'Heal', text: 'Eats every projectile right next to you and heals ½ heart. Ready every 5 seconds.' },
};

interface Save { ability: Ability; best: number }
function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save> & { unlocked?: number };
    return { ability: s.ability && s.ability in ABILITIES ? s.ability : 'shield', best: Number(s.best ?? s.unlocked ?? 0) || 0 };
  } catch { return { ability: 'shield', best: 0 }; }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fmt = (s: number) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface Shown { id: number; x: number; y: number; hp: number; flags: number; cd: number; aim: number; popT: number; shieldT: number }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; color: string }

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'P.C.';
    const save = loadSave();
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };
    let savedName = partyName() || localStorage.getItem(NAME_KEY) || playerName() || `Kernel ${Math.floor(rnd(100, 999))}`;
    let botFill = clamp(Number(localStorage.getItem(BOTS_KEY) ?? 3), 0, MAX_PLAYERS - 1);
    let alive = true;

    root.innerHTML = `<div class="pc">
      <canvas></canvas>
      <div class="pc-tools" hidden><button data-a="invite" title="Invite friends">📱</button><button data-a="menu" title="Menu">☰</button></div>
      <div class="pc-panel pc-start">
        <button class="pc-back" data-a="exit">← Games</button>
        <h1>P.C.</h1>
        <p class="pc-sub">You're a popcorn kernel on a hot pan. Don't get hit, or you'll POP!</p>
        <label class="pc-name">Your name <input maxlength="14"></label>
        <h2>Pick your power</h2>
        <div class="pc-row pc-abilities">${ABILITY_LIST.map((a) => `
          <button class="pc-pick" data-ab="${a}"><i>${ABILITIES[a].icon}</i><b>${ABILITIES[a].name}</b><span>${ABILITIES[a].text}</span></button>`).join('')}
        </div>
        <button class="pc-go" data-a="play">Play ▶</button>
        <p class="pc-help">Everyone plays on the same pan: real people who join, and bots to fill in. The butter in the middle shoots everywhere.
          Survive the timer, then the meltdown, and the whole pan moves on to the next stage: Butter, Salt, Fire, then Microwave.
          <span class="for-keys">WASD or arrows to move, Space for your power (aim throws with the mouse).</span><span class="for-touch">Drag on the left to move. Tap the right side for your power.</span></p>
      </div>
      <div class="pc-panel pc-lobby" hidden></div>
      <div class="pc-panel pc-wait" hidden><h1>P.C.</h1><p class="pc-msg pc-spin">Looking for a pan to join…</p>
        <div class="pc-btns"><button data-a="host-now">Host my own pan</button><button data-a="exit">← Games</button></div></div>
      <div class="pc-pop pc-menu" hidden></div>
      <div class="pc-pop pc-invite" hidden></div>
      <div class="pc-toast" hidden></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.pc')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('canvas');
    const ctx = canvas.getContext('2d')!;
    const startEl = $('.pc-start'), lobbyEl = $('.pc-lobby'), waitEl = $('.pc-wait'), menuEl = $('.pc-menu'), inviteEl = $('.pc-invite');
    const toolsEl = $('.pc-tools'), toastEl = $('.pc-toast');
    const nameIn = startEl.querySelector<HTMLInputElement>('.pc-name input')!;
    nameIn.value = savedName;
    const saveName = () => { savedName = nameIn.value.trim().slice(0, 14) || savedName; localStorage.setItem(NAME_KEY, savedName); };
    nameIn.onchange = saveName;

    let toastTimer = 0;
    function toast(text: string) {
      toastEl.textContent = text;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => (toastEl.hidden = true), 3000);
    }

    function drawPicks() {
      el.querySelectorAll<HTMLButtonElement>('.pc-pick').forEach((b) => b.classList.toggle('on', b.dataset.ab === save.ability));
    }
    drawPicks();

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'triangle', vol = 0.12, slide = 0) {
      try {
        audio ??= new AudioContext();
        const t = audio.currentTime;
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + len);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + len);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + len);
      } catch { /* no sound */ }
    }
    function popSound(vol = 0.5) {
      try {
        audio ??= new AudioContext();
        const len = 0.25;
        const buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        const src = audio.createBufferSource();
        const g = audio.createGain();
        g.gain.value = vol;
        src.buffer = buf;
        src.connect(g).connect(audio.destination);
        src.start();
      } catch { /* no sound */ }
      tone(500, 0.2, 'square', 0.16 * vol, -300);
    }

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    let hostTimer = 0, snapTimer = 0, inTimer = 0;
    const keyToId = new Map<number, number>();
    const idToSend = new Map<number, (m: ToFriend, fast?: boolean) => void>();
    let code = '';
    let myId = -1;
    let playing = false;

    // what this screen knows
    const roster = new Map<number, { name: string; ability: Ability; bot: boolean }>();
    let snap: Snap | null = null;
    let snapAt = 0; // seconds (performance clock) when it came
    const shown = new Map<number, Shown>();
    let px = CX, py = CY + 200; // my kernel on a friend's screen (friends move their own)
    let aimX = 0, aimY = -1;
    let bits: Bit[] = [];
    let shake = 0;
    let banner = '', bannerSub = '', bannerT = 0;
    let lastPhase: Phase | '' = '', lastRound = -1, lastHp = MAX_HP, lastCd = 0, wasPopped = false;
    const popSeen = new Set<number>();

    function send(m: ToHost, fast = false) {
      if (host) host.handle(myId, m);
      else if (friend) (fast ? friend.sendFast(m) : friend.send(m));
    }

    function flushRoster() {
      if (!host) return;
      const m: ToFriend = { t: 'roster', ps: host.roster() };
      apply(m);
      for (const [id, f] of idToSend) if (id >= 0) f(m);
    }

    function startHosting(): Promise<void> {
      leaveSession();
      resetPerks();
      const h = new Host(botFill);
      host = h;
      myId = h.join(savedName, save.ability);
      let last = performance.now();
      hostTimer = window.setInterval(() => {
        if (host !== h) return;
        const now = performance.now();
        let dt = Math.min(0.25, (now - last) / 1000);
        last = now;
        const ids = [...h.players.keys()].join();
        while (dt > 0) { const d = Math.min(dt, 1 / 60); h.step(d); dt -= d; }
        if ([...h.players.keys()].join() !== ids) flushRoster();
      }, 1000 / 60);
      snapTimer = window.setInterval(() => {
        if (host !== h || !idToSend.size) return;
        const s = h.snapshot();
        for (const [id, f] of idToSend) if (id >= 0) f(s, true);
      }, 50);
      showGame();
      flushRoster();
      return (async () => {
        try {
          const link = await hostRoom();
          if (host !== h || !alive) { link.close(); return; }
          hostLink = link;
          code = link.code;
          link.onJoin((k, sendFn) => { keyToId.set(k, -1); idToSend.set(-1000 - k, sendFn); });
          link.onMessage((k, m) => {
            if (host !== h) return;
            let id = keyToId.get(k) ?? -1;
            if (id < 0 && m.t === 'hi') {
              const s = idToSend.get(-1000 - k);
              if (!s) return;
              if (h.humans() >= MAX_PLAYERS) { s({ t: 'full' }); return; }
              idToSend.delete(-1000 - k);
              id = h.join(String(m.name ?? 'Kernel'), ABILITY_LIST.includes(m.ability) ? m.ability : 'shield');
              keyToId.set(k, id);
              idToSend.set(id, s);
              s({ t: 'welcome', id });
              flushRoster();
              toast(`${h.players.get(id)?.name ?? 'Someone'} joined!`);
              return;
            }
            if (id >= 0) {
              h.handle(id, m);
              if (m.t === 'ability') flushRoster();
            }
          });
          link.onLeave((k) => {
            const id = keyToId.get(k);
            keyToId.delete(k);
            idToSend.delete(-1000 - k);
            if (id !== undefined && id >= 0) {
              const name = h.players.get(id)?.name;
              idToSend.delete(id);
              h.leave(id);
              flushRoster();
              if (name) toast(`${name} left`);
            }
          });
          stopListing = listMe(code, savedName, () => h.humans());
          partyHosted(GAME_ID, code);
        } catch (err) {
          console.warn('P.C.: could not open the pan to friends', err);
          toast('Playing with bots (friends can’t join right now)');
        }
      })();
    }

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
        toast(autoJoinOn() ? 'The host left. Finding another pan…' : 'The host left.');
        startOrLobby();
      });
      link.send({ t: 'hi', name: savedName, ability: save.ability });
      inTimer = window.setInterval(() => {
        if (friend === link && myId >= 0) link.sendFast({ t: 'in', x: Math.round(px), y: Math.round(py), ax: Math.round(aimX * 100) / 100, ay: Math.round(aimY * 100) / 100 });
      }, 50);
      showGame();
      setTimeout(() => {
        if ((link as unknown as { full?: boolean }).full && friend === link) {
          link.close(); friend = null;
          toast('That pan is full');
          if (autoJoinOn()) void autoStart(true); else showLobby('That pan is full.');
        }
      }, 1500);
    }

    function leaveSession() {
      clearInterval(hostTimer); clearInterval(snapTimer); clearInterval(inTimer);
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      friend?.close(); friend = null;
      host = null;
      keyToId.clear(); idToSend.clear(); roster.clear(); shown.clear(); popSeen.clear();
      snap = null; code = ''; myId = -1; playing = false; bits = [];
      lastPhase = ''; lastRound = -1; lastHp = MAX_HP; lastCd = 0; wasPopped = false;
    }

    // ---------- messages from the host ----------
    function apply(m: ToFriend) {
      if (m.t === 'welcome') { myId = m.id; return; }
      if (m.t === 'full') return;
      if (m.t === 'roster') {
        roster.clear();
        for (const [id, name, ability, bot] of m.ps) roster.set(id, { name, ability, bot: !!bot });
        return;
      }
      if (m.t === 's') { snap = m; snapAt = performance.now() / 1000; react(m); }
    }

    // sounds, banners and stats from what changed
    function react(s: Snap) {
      const st = STAGES[s.st];
      if (s.ph !== lastPhase || s.round !== lastRound) {
        if (s.ph === 'ready') {
          showBanner(`${st.name}: ${st.diff}`, `Survive ${fmt(st.time)}, then the meltdown!`, 3);
          tone(660, 0.12); setTimeout(() => tone(990, 0.18), 120);
          recordStat(GAME_ID, 'Rounds played');
          // a new round: everyone is back on the pan where the host put them
          if (!host) { const me = mine(s); if (me) { px = me.x; py = me.y; } }
        } else if (s.ph === 'play' && lastPhase === 'ready') {
          showBanner('GO!', '', 1);
        } else if (s.ph === 'melt') {
          showBanner(st.melt, 'Find the gap in each wave!', 2.5);
          shake = 0.5;
          tone(90, 0.8, 'sawtooth', 0.1, 60);
        } else if (s.ph === 'clear') {
          const me = mine(s);
          const survived = !!me && !(me.flags & 1);
          const next = STAGES[(s.st + 1) % STAGES.length];
          showBanner(s.st === 3 ? 'CHAMPIONS!' : 'CLEARED!', `${s.won} kernel${s.won === 1 ? '' : 's'} survived. Next: ${next.name} (${next.diff})`, 4.5);
          tone(523, 0.15); setTimeout(() => tone(659, 0.15), 140); setTimeout(() => tone(784, 0.3), 280);
          if (survived && lastPhase) gameEvent('win');
          if (host && lastPhase) offerCards(`${st.name} cleared!`, CARDS);
          if (survived && lastPhase) {
            recordStat(GAME_ID, 'Stages cleared');
            recordBest(GAME_ID, 'Best stage cleared', s.st + 1);
            if (s.st + 1 > save.best) { save.best = s.st + 1; persist(); }
          }
          partyRoundOver(GAME_ID);
        } else if (s.ph === 'fail') {
          showBanner('Everyone popped!', `Trying ${st.name} again…`, 4);
          partyRoundOver(GAME_ID);
        }
        lastPhase = s.ph;
        lastRound = s.round;
      }
      const me = mine(s);
      if (me && lastHp === MAX_HP && lastCd === 0 && !wasPopped && me.flags & 32 && bannerT <= 0) {
        showBanner('A round is going', 'You’ll join the pan when the next one starts', 3);
      }
      if (me) {
        const popped = !!(me.flags & 1);
        if (me.hp < lastHp && !popped) { shake = 0.35; tone(180, 0.25, 'square', 0.1, -100); }
        if (popped && !wasPopped && !(me.flags & 32)) { recordStat(GAME_ID, 'Times popped'); showBanner('POP!', 'Watch the others. Next round soon!', 2.5); }
        if (me.cd > lastCd + 1) {
          const ab = roster.get(myId)?.ability ?? save.ability;
          if (ab === 'shield') tone(520, 0.3, 'sine', 0.12, 400);
          else if (ab === 'heal') { tone(300, 0.08, 'square', 0.08); setTimeout(() => tone(380, 0.08, 'square', 0.08), 90); }
          else tone(330, 0.15, 'square', 0.07, 300);
        }
        lastHp = me.hp; lastCd = me.cd; wasPopped = popped;
      }
      // pops: a burst of popcorn bits
      for (let i = 0; i < s.ps.length; i += PS) {
        const id = s.ps[i], flags = s.ps[i + 4];
        if (flags & 1) {
          if (!popSeen.has(id) && !(flags & 32)) {
            popSeen.add(id);
            const x = s.ps[i + 1], y = s.ps[i + 2];
            popSound(id === myId ? 0.5 : 0.2);
            for (let k = 0; k < 22; k++) {
              const a = rnd(0, Math.PI * 2), v = rnd(80, 300);
              bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 1), max: 1, r: rnd(3, 7), color: Math.random() < 0.7 ? '#fffaf0' : '#ffd84a' });
            }
          }
        } else popSeen.delete(id);
      }
    }

    function mine(s: Snap): Shown | null {
      for (let i = 0; i < s.ps.length; i += PS) if (s.ps[i] === myId) return unpack(s.ps, i);
      return null;
    }
    function unpack(a: number[], i: number): Shown {
      return { id: a[i], x: a[i + 1], y: a[i + 2], hp: a[i + 3], flags: a[i + 4], cd: a[i + 5] / 10, aim: a[i + 6] / 100, popT: a[i + 7] / 100, shieldT: a[i + 8] / 10 };
    }

    function showBanner(text: string, sub: string, len: number) { banner = text; bannerSub = sub; bannerT = len; }

    // ---------- screens ----------
    function hideAll() { startEl.hidden = true; lobbyEl.hidden = true; waitEl.hidden = true; menuEl.hidden = true; inviteEl.hidden = true; }
    function showGame() {
      hideAll();
      toolsEl.hidden = false;
      playing = true;
    }
    function showStart() {
      leaveSession();
      hideAll();
      toolsEl.hidden = true;
      startEl.hidden = false;
      drawPicks();
    }
    function startOrLobby() {
      if (autoJoinOn()) void autoStart();
      else showLobby();
    }

    let autoCancel = false;
    async function autoStart(skipJoin = false) {
      leaveSession();
      hideAll();
      toolsEl.hidden = true;
      waitEl.hidden = false;
      autoCancel = false;
      const say = (t: string) => { waitEl.querySelector('.pc-spin')!.textContent = t; };
      if (skipJoin) { say('Hosting a pan…'); await startHosting(); return; }
      const how = await autoJoinOrHost({
        list: () => listOnline(),
        join: (c) => startJoining(c),
        host: () => startHosting(),
        max: MAX_PLAYERS,
        say,
        cancelled: () => autoCancel || !alive,
      });
      if (how === 'failed' && alive) showLobby('Couldn’t start a game. Try again.');
    }

    function showLobby(msg = '') {
      leaveSession();
      hideAll();
      toolsEl.hidden = true;
      lobbyEl.hidden = false;
      lobbyEl.innerHTML = `<h1>P.C.</h1>
        <div class="pc-btns pc-col">
          <button class="main" data-a="host">Host a pan<small>Friends can join you, bots fill the rest</small></button>
          <button data-a="auto">Join any pan</button>
        </div>
        <div class="pc-join"><input class="pc-codein" maxlength="12" placeholder="CODE"><button data-a="join-code">Join</button></div>
        <div class="pc-online"><b>Pans online</b><div class="pc-online-list">Looking…</div></div>
        <p class="pc-msg pc-lmsg" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <div class="pc-btns"><button data-a="start">← Back</button></div>`;
      void listOnline().then((games) => {
        const list = lobbyEl.querySelector<HTMLElement>('.pc-online-list');
        if (!list) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-join="${esc(g.code)}">${esc(g.name)}’s pan <small>${g.players} ${g.players === 1 ? 'person' : 'people'}</small></button>`).join('')
          : 'No pans online right now. Host one!';
      }).catch(() => { const list = lobbyEl.querySelector('.pc-online-list'); if (list) list.textContent = 'Couldn’t load the online list.'; });
    }

    async function showInvite() {
      if (!code) { toast(friend ? 'Ask the host to invite your friends' : 'Friends can’t join right now'); return; }
      const url = `${location.origin}/?popcorn=${code}#popcorn`;
      menuEl.hidden = true;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="pc-card"><h2>Join my pan!</h2><img class="pc-qr" alt="QR code"><p>Scan it, or open P.C. and type the code: <b class="pc-code">${esc(code)}</b></p><button class="pc-go" data-a="close-pop">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.pc-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 240 }); }
      catch { inviteEl.querySelector('.pc-qr')?.remove(); }
    }

    function showMenu() {
      inviteEl.hidden = true;
      menuEl.hidden = false;
      const st = host?.stage ?? snap?.st ?? 0;
      menuEl.innerHTML = `<div class="pc-card">
        <h2>🍿 P.C.</h2>
        <button class="pc-go" data-a="close-pop">Keep playing</button>
        <div class="pc-set"><b>Your power</b><div class="pc-row">${ABILITY_LIST.map((a) => `<button class="pc-mini${a === save.ability ? ' on' : ''}" data-ab="${a}">${ABILITIES[a].icon} ${ABILITIES[a].name}</button>`).join('')}</div></div>
        ${host ? `<div class="pc-set"><b>🤖 Bots</b><span>Fill up to <button data-a="bots-" class="pc-mini">−</button> <b>${botFill}</b> <button data-a="bots+" class="pc-mini">+</button> bots</span></div>
        <div class="pc-set"><b>Start over on</b><div class="pc-row">${STAGES.map((s, i) => `<button class="pc-mini pc-st-${s.id}${i === st ? ' on' : ''}" data-st="${i}">${s.name}<small>${s.diff}</small></button>`).join('')}</div></div>` : ''}
        <div class="pc-btns pc-col">
          <button data-a="invite">📱 Invite friends</button>
          ${friend ? '<button data-a="host-own">Host my own pan</button>' : '<button data-a="find">Look for another pan</button>'}
          ${autoJoinOn() ? '' : '<button data-a="lobby">Back to the lobby</button>'}
          <button data-a="exit">← Quit to games</button>
        </div></div>`;
    }

    function setAbility(a: Ability) {
      save.ability = a;
      persist();
      drawPicks();
      if (host || friend) send({ t: 'ability', a });
      if (host) flushRoster();
      tone(600, 0.08);
    }

    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.ab) { setAbility(b.dataset.ab as Ability); if (!menuEl.hidden) showMenu(); return; }
      if (b.dataset.st !== undefined) { host?.restart(Number(b.dataset.st)); menuEl.hidden = true; return; }
      if (b.dataset.join) { const c = b.dataset.join; startJoining(c).catch((err) => showLobby(err instanceof Error ? err.message : 'Couldn’t join that pan')); return; }
      const a = b.dataset.a;
      if (a === 'exit') onExit();
      else if (a === 'play') { saveName(); startOrLobby(); }
      else if (a === 'start') showStart();
      else if (a === 'host' || a === 'host-own') { menuEl.hidden = true; void startHosting(); }
      else if (a === 'host-now') { autoCancel = true; void startHosting(); }
      else if (a === 'auto' || a === 'find') { menuEl.hidden = true; void autoStart(); }
      else if (a === 'lobby') showLobby();
      else if (a === 'join-code') {
        const c = el.querySelector<HTMLInputElement>('.pc-codein')?.value ?? '';
        startJoining(c).catch((err) => showLobby(err instanceof Error ? err.message : 'Couldn’t join that pan'));
      } else if (a === 'invite') void showInvite();
      else if (a === 'menu') showMenu();
      else if (a === 'close-pop') { menuEl.hidden = true; inviteEl.hidden = true; }
      else if (a === 'bots-' || a === 'bots+') {
        botFill = clamp(botFill + (a === 'bots+' ? 1 : -1), 0, MAX_PLAYERS - 1);
        localStorage.setItem(BOTS_KEY, String(botFill));
        host?.setBots(botFill);
        flushRoster();
        showMenu();
      }
    });

    // ---------- input ----------
    const keys = new Set<string>();
    let mouse: { x: number; y: number } | null = null;
    let touchMode = false;
    let stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
    const BTN = { x: W - 78, y: H - 78, r: 52 };
    let view = { s: 1, ox: 0, oy: 0 };
    const toGame = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      return { x: (cx - r.left - view.ox) / view.s, y: (cy - r.top - view.oy) / view.s };
    };
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const popOpen = () => !menuEl.hidden || !inviteEl.hidden;

    function useAbility() {
      if (!playing || popOpen()) return;
      send({ t: 'use' });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.code === 'Space') {
        if (playing) { e.preventDefault(); if (!e.repeat) useAbility(); }
        return;
      }
      if (e.code === 'Enter' && !startEl.hidden) { saveName(); startOrLobby(); return; }
      if (e.code.startsWith('Arrow') && playing) e.preventDefault();
      keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onBlur = () => keys.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('mousemove', (e) => { mouse = toGame(e.clientX, e.clientY); });
    canvas.addEventListener('mousedown', (e) => { mouse = toGame(e.clientX, e.clientY); if (e.button === 0) useAbility(); });
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      touchMode = true;
      mouse = null;
      for (const tc of Array.from(e.changedTouches)) {
        const p = toGame(tc.clientX, tc.clientY);
        if (Math.hypot(p.x - BTN.x, p.y - BTN.y) < BTN.r + 20 || p.x > W * 0.6) useAbility();
        else if (!stick) stick = { id: tc.identifier, ox: p.x, oy: p.y, x: p.x, y: p.y };
      }
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const tc of Array.from(e.changedTouches)) {
        if (stick && tc.identifier === stick.id) { const p = toGame(tc.clientX, tc.clientY); stick.x = p.x; stick.y = p.y; }
      }
    }, { passive: false });
    const endTouch = (e: TouchEvent) => { for (const tc of Array.from(e.changedTouches)) if (stick && tc.identifier === stick.id) stick = null; };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);

    function readMove(): [number, number] {
      if (popOpen()) return [0, 0];
      let mx = 0, my = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
      if (stick) {
        const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy);
        if (d > 6) { mx = dx / Math.max(d, 50); my = dy / Math.max(d, 50); }
      }
      const ml = Math.hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }
      return [mx, my];
    }

    // ---------- drawing ----------
    const TINTS = [['#ffd860', '#f0a01e', '#c46a0c'], ['#ffe9a0', '#f5c542', '#b8860b'], ['#ffc08a', '#e8782a', '#a8460c'], ['#fff0b0', '#e8b830', '#9a6a10']];
    function drawKernel(x: number, y: number, k: number, ax: number, ay: number, hp: number, chomp: number, tint = 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(0, PR + 4, PR, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, PR + 5);
      ctx.bezierCurveTo(-PR * 1.1, PR * 0.4, -PR * 1.25, -PR * 0.9, 0, -PR * 1.05);
      ctx.bezierCurveTo(PR * 1.25, -PR * 0.9, PR * 1.1, PR * 0.4, 0, PR + 5);
      const g = ctx.createLinearGradient(-PR, -PR, PR, PR);
      const [c0, c1, c2] = TINTS[tint % TINTS.length];
      g.addColorStop(0, c0); g.addColorStop(0.6, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#6a3a08'; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, PR + 5);
      ctx.quadraticCurveTo(-6, PR - 2, -4, PR - 6);
      ctx.quadraticCurveTo(0, PR - 3, 4, PR - 6);
      ctx.quadraticCurveTo(6, PR - 2, 0, PR + 5);
      ctx.fillStyle = '#fff1c4';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.beginPath(); ctx.ellipse(-5, -6, 2.5, 4.5, -0.4, 0, Math.PI * 2); ctx.fill();
      const ex = ax * 2, ey = ay * 2 - 1;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-4.5, -2, 3.6, 0, Math.PI * 2); ctx.arc(4.5, -2, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1606';
      ctx.beginPath(); ctx.arc(-4.5 + ex, -2 + ey, 1.8, 0, Math.PI * 2); ctx.arc(4.5 + ex, -2 + ey, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a1606'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (chomp) { ctx.fillStyle = '#5a1a0a'; ctx.ellipse(0, 5, 4, 3, 0, 0, Math.PI * 2); ctx.fill(); }
      else if (hp <= 2) { ctx.arc(0, 8, 3, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      else { ctx.arc(0, 3, 3, 0.2, Math.PI - 0.2); ctx.stroke(); }
      ctx.restore();
    }

    function drawPopcorn(x: number, y: number, k: number) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      const puffs = [[0, 0, 12], [-10, -6, 9], [10, -7, 9], [-8, 8, 8], [9, 7, 8], [0, -13, 8], [0, 12, 7]];
      ctx.fillStyle = '#e8d8b0';
      for (const [a, b, r] of puffs) { ctx.beginPath(); ctx.arc(a, b + 1.5, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fffaf0';
      for (const [a, b, r] of puffs) { ctx.beginPath(); ctx.arc(a, b, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#f0a01e';
      ctx.beginPath(); ctx.ellipse(2, 3, 4, 3, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2a1606'; ctx.lineWidth = 1.6;
      for (const sx of [-5, 5]) { ctx.beginPath(); ctx.moveTo(sx - 2.5, -4); ctx.lineTo(sx + 2.5, 1); ctx.moveTo(sx + 2.5, -4); ctx.lineTo(sx - 2.5, 1); ctx.stroke(); }
      ctx.restore();
    }

    function drawPan(s: Snap, t: number) {
      const id = STAGES[s.st].id;
      const melting = s.ph === 'melt';
      const bg = id === 'butter' ? '#2a2624' : id === 'salt' ? '#2c3a4a' : id === 'fire' ? '#1c0d08' : '#232823';
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      if (id === 'microwave') {
        ctx.fillStyle = 'rgba(0,0,0,.22)';
        for (let y = 6; y < H; y += 14) for (let x = (y / 14) % 2 ? 6 : 13; x < W; x += 14) ctx.fillRect(x, y, 3, 3);
      }
      if (id === 'fire') {
        const g = ctx.createRadialGradient(CX, CY, PAN * 0.8, CX, CY, PAN + 80);
        g.addColorStop(0, 'rgba(255,90,20,0)'); g.addColorStop(1, `rgba(255,90,20,${melting ? 0.6 : 0.35})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      // the handle and the pan
      ctx.fillStyle = '#1a1410';
      ctx.beginPath(); ctx.roundRect(CX + PAN + 6, CY - 16, 150, 32, 14); ctx.fill();
      ctx.fillStyle = '#16120f';
      ctx.beginPath(); ctx.arc(CX, CY + 6, PAN + 12, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(CX - 60, CY - 80, 30, CX, CY, PAN);
      const inner = id === 'butter' ? ['#6a6560', '#3e3a36'] : id === 'salt' ? ['#5d6c7c', '#36414e'] : id === 'fire' ? ['#4a3028', '#24140e'] : ['#4a5550', '#2c3430'];
      g.addColorStop(0, inner[0]); g.addColorStop(1, inner[1]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(CX, CY, PAN, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a8480'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(CX, CY, PAN + 3, 0, Math.PI * 2); ctx.stroke();
      if (id === 'microwave') {
        // the glass turntable
        ctx.save();
        ctx.translate(CX, CY); ctx.rotate(t * 0.5);
        ctx.strokeStyle = 'rgba(200, 240, 255, .14)'; ctx.lineWidth = 3;
        for (let i = 0; i < 3; i++) { ctx.rotate((Math.PI * 2) / 3); ctx.beginPath(); ctx.moveTo(0, EMR); ctx.lineTo(0, PAN - 6); ctx.stroke(); }
        ctx.restore();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 2;
        for (let r = 70; r < PAN; r += 50) { ctx.beginPath(); ctx.arc(CX, CY, r, 0, Math.PI * 2); ctx.stroke(); }
      }
      if (id === 'salt') {
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        for (let i = 0; i < 70; i++) { const a = i * 2.4, r = ((i * 97) % 280) + 10; ctx.fillRect(CX + Math.cos(a) * r, CY + Math.sin(a) * r, 2, 2); }
      }
      // melted butter spreading over the pan
      if (id === 'butter' && (melting || s.ph === 'clear')) {
        const m = melting ? clamp(1 - s.tl / MELT_TIME, 0, 1) : 1;
        ctx.fillStyle = `rgba(255, 216, 74, ${0.12 + m * 0.16})`;
        ctx.beginPath(); ctx.arc(CX, CY, EMR + 30 + m * (PAN - EMR - 30), 0, Math.PI * 2); ctx.fill();
      }
      if (id === 'microwave' && melting) { ctx.fillStyle = `rgba(255, 60, 40, ${0.08 + 0.06 * Math.sin(t * 10)})`; ctx.fillRect(0, 0, W, H); }
    }

    function drawMiddle(s: Snap, t: number) {
      const id = STAGES[s.st].id;
      const melting = s.ph === 'melt';
      ctx.save();
      ctx.translate(CX, CY);
      if (s.stun > 0) ctx.rotate(Math.sin(t * 30) * 0.12);
      if (id === 'butter') {
        const m = melting ? clamp(1 - s.tl / MELT_TIME, 0, 1) : s.ph === 'clear' ? 1 : 0;
        ctx.fillStyle = '#ffd84a';
        ctx.beginPath(); ctx.ellipse(0, 12, EMR + 4 + m * 10, 14, 0, 0, Math.PI * 2); ctx.fill();
        const h = 40 * (1 - m * 0.8);
        ctx.fillStyle = '#e8b830'; ctx.fillRect(-36, 14 - h, 72, h + 2);
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(-36, 10 - h, 72, h);
        ctx.fillStyle = '#fff0a0'; ctx.fillRect(-36, 10 - h, 72, 7);
      } else if (id === 'salt') {
        ctx.fillStyle = 'rgba(220, 235, 255, .7)'; ctx.strokeStyle = '#cfe0f2'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-22, -30, 44, 46, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(-19, -8, 38, 22);
        ctx.fillStyle = '#b8c2cc'; ctx.beginPath(); ctx.roundRect(-24, -40, 48, 14, 5); ctx.fill();
        ctx.fillStyle = '#4a5560'; for (const hx of [-10, 0, 10]) { ctx.beginPath(); ctx.arc(hx, -33, 2, 0, Math.PI * 2); ctx.fill(); }
      } else if (id === 'fire') {
        const f = 1 + Math.sin(t * 14) * 0.08 + (melting ? 0.35 : 0);
        ctx.scale(f, f);
        for (const [col, w, h] of [['#ff3a10', 36, 60], ['#ff8a1a', 25, 45], ['#ffe066', 13, 28]] as const) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(-w, 20); ctx.quadraticCurveTo(-w, -h * 0.4, 0, -h); ctx.quadraticCurveTo(w, -h * 0.4, w, 20); ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = '#5a6470'; ctx.beginPath(); ctx.roundRect(-36, -26, 72, 50, 8); ctx.fill();
        ctx.fillStyle = melting ? '#ff6a4a' : s.spiral ? '#ffef7a' : '#7affb0';
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8);
        ctx.fillRect(-28, -16, 56, 14);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#2a3038'; for (let i = -24; i <= 24; i += 8) ctx.fillRect(i - 1, 4, 3, 12);
      }
      ctx.restore();
      if (s.stun > 0) {
        ctx.fillStyle = '#ffe066'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 3; i++) { const a = t * 4 + (i * Math.PI * 2) / 3; ctx.fillText('★', CX + Math.cos(a) * 40, CY - 52 + Math.sin(a) * 8); }
      }
    }

    function drawShot(x: number, y: number, vx: number, vy: number, r: number, shape: string, color: string, thrown: boolean, t: number) {
      ctx.save();
      ctx.translate(x, y);
      if (thrown) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 12; }
      ctx.fillStyle = color;
      if (shape === 'blob') {
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.9, Math.atan2(vy, vx), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.3, 0, Math.PI * 2); ctx.fill();
      } else if (shape === 'cube' || shape === 'grain') {
        ctx.rotate(t * 5 + x * 0.01);
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.strokeStyle = 'rgba(120,150,180,.8)'; ctx.lineWidth = 1.2; ctx.strokeRect(-r, -r, r * 2, r * 2);
      } else if (shape === 'fire') {
        ctx.rotate(Math.atan2(vy, vx));
        ctx.fillStyle = 'rgba(255,60,10,.45)'; ctx.beginPath(); ctx.ellipse(-r, 0, r * 2, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
      } else if (shape === 'ember') {
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.rotate(t * 8);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.45 : r * 1.2; const a = (i / 8) * Math.PI * 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    /** Advanced mode's golden corn cob. */
    function drawGold(x: number, y: number, t: number) {
      ctx.save();
      ctx.translate(x, y + Math.sin(t * 4) * 3);
      ctx.fillStyle = `rgba(255, 220, 80, ${0.22 + 0.1 * Math.sin(t * 6)})`;
      ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.sin(t * 3) * 0.2);
      ctx.fillStyle = '#4fae3a'; ctx.strokeStyle = '#256018'; ctx.lineWidth = 2;
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 7, 9, 5, 13, d * 0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#ffd21f'; ctx.strokeStyle = '#a86a00';
      ctx.beginPath(); ctx.ellipse(0, -3, 9, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff2a0';
      for (let r = -2; r < 2; r++) for (let c = -1; c <= 1; c++) { ctx.beginPath(); ctx.arc(c * 5, r * 6 + 1, 2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }

    function drawHeart(x: number, y: number, fill: number, size = 1) {
      ctx.save();
      ctx.translate(x, y); ctx.scale(size, size);
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(0, 9);
        ctx.bezierCurveTo(-16, -2, -9, -15, 0, -6);
        ctx.bezierCurveTo(9, -15, 16, -2, 0, 9);
      };
      path(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill();
      if (fill > 0) {
        ctx.save(); path(); ctx.clip();
        ctx.fillStyle = '#ff3b5c'; ctx.fillRect(-16, -16, fill >= 1 ? 32 : 16, 32);
        ctx.restore();
      }
      path(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }

    function drawHud(s: Snap, me: Shown | null, t: number) {
      const st = STAGES[s.st];
      ctx.textBaseline = 'middle';
      const hp = me?.hp ?? 0;
      const hearts = Math.max(2, Math.ceil(hp / 2));
      for (let i = 0; i < hearts; i++) drawHeart(30 + i * 36, 30, clamp((hp - i * 2) / 2, 0, 1));
      ctx.font = 'bold 16px ui-rounded, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
      ctx.fillText(`${st.name} · ${st.diff}`, 32 + hearts * 36, 30);
      // timer
      ctx.textAlign = 'center';
      ctx.font = 'bold 26px ui-rounded, sans-serif';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      const tl = Math.max(0, s.tl - (host ? 0 : t - snapAt));
      const text = s.ph === 'melt' ? `MELTDOWN ${fmt(tl)}` : s.ph === 'play' ? fmt(tl) : s.ph === 'ready' ? `Get ready… ${Math.ceil(tl)}` : s.ph === 'clear' ? 'Cleared!' : 'Popped!';
      ctx.strokeText(text, W / 2, 22);
      ctx.fillStyle = s.ph === 'melt' ? '#ff6a4a' : '#fff';
      ctx.fillText(text, W / 2, 22);
      // who's on the pan
      ctx.font = 'bold 13px ui-rounded, sans-serif';
      let y = 66;
      for (let i = 0; i < s.ps.length; i += PS) {
        const p = unpack(s.ps, i);
        const r = roster.get(p.id);
        const popped = !!(p.flags & 1);
        ctx.textAlign = 'left';
        ctx.globalAlpha = popped ? 0.55 : 1;
        ctx.fillStyle = p.id === myId ? '#ffd84a' : '#fff';
        const name = `${r?.bot ? '🤖 ' : ''}${r?.name ?? '…'}${p.id === myId ? ' (you)' : ''}`;
        ctx.fillText(`${r ? ABILITIES[r.ability].icon : ''} ${name}`, 12, y);
        if (popped) ctx.fillText(p.flags & 32 ? '⏳' : '🍿', 184, y);
        else for (let h = 0; h < 2; h++) drawHeart(190 + h * 16, y, clamp((p.hp - h * 2) / 2, 0, 1), 0.5);
        ctx.globalAlpha = 1;
        y += 20;
      }
      // power button
      const ability = roster.get(myId)?.ability ?? save.ability;
      const ab = ABILITIES[ability];
      const cd = me?.cd ?? 0;
      const holding = !!(me && me.flags & 16);
      const bx = touchMode ? BTN.x : W - 44, by = touchMode ? BTN.y : H - 44, br = touchMode ? BTN.r : 26;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      const ready = holding || cd <= 0;
      if (!ready) {
        ctx.fillStyle = 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.arc(bx, by, br, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cd / COOLDOWN)); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = ready ? '#ffd84a' : 'rgba(255,255,255,.4)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(br * 0.9)}px sans-serif`; ctx.fillStyle = '#fff';
      ctx.globalAlpha = ready ? 1 : 0.5;
      ctx.fillText(holding ? '🎯' : ab.icon, bx, by + 2);
      ctx.globalAlpha = 1;
      if (!touchMode) {
        ctx.font = 'bold 13px ui-rounded, sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.fillText(ready ? (holding ? 'Space: throw!' : `Space: ${ab.name}`) : `${cd.toFixed(1)}s`, W - 78, H - 44);
      }
      if (stick) {
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 50, 0, Math.PI * 2); ctx.stroke();
        const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy), k = d > 50 ? 50 / d : 1;
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(stick.ox + dx * k, stick.oy + dy * k, 20, 0, Math.PI * 2); ctx.fill();
      }
      if (bannerT > 0 && banner) {
        ctx.globalAlpha = clamp(bannerT * 2, 0, 1);
        ctx.textAlign = 'center';
        ctx.font = 'bold 36px ui-rounded, sans-serif';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.75)';
        ctx.strokeText(banner, W / 2, H * 0.3); ctx.fillStyle = '#ffe066'; ctx.fillText(banner, W / 2, H * 0.3);
        if (bannerSub) {
          ctx.font = 'bold 18px ui-rounded, sans-serif'; ctx.lineWidth = 4;
          ctx.strokeText(bannerSub, W / 2, H * 0.3 + 34); ctx.fillStyle = '#fff'; ctx.fillText(bannerSub, W / 2, H * 0.3 + 34);
        }
        ctx.globalAlpha = 1;
      }
    }

    function draw(t: number, dt: number) {
      const dpr = window.devicePixelRatio || 1;
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
      const s = Math.min(cw / W, ch / H);
      view = { s, ox: (cw - W * s) / 2, oy: (ch - H * s) / 2 };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#120a05';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const sn = snap;
      if (!playing || !sn) { drawIdle(t, cw, ch, dpr); return; }
      const sx = shake > 0 ? rnd(-6, 6) * shake * 2 : 0, sy = shake > 0 ? rnd(-6, 6) * shake * 2 : 0;
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (view.ox + sx * s), dpr * (view.oy + sy * s));
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      drawPan(sn, t);
      const age = host ? 0 : Math.min(0.25, t - snapAt);
      // fire jet warnings
      for (let i = 0; i < sn.wn.length; i += 4) {
        const horiz = sn.wn[i] === 1, pos = sn.wn[i + 1], fromStart = sn.wn[i + 3] === 1;
        ctx.fillStyle = `rgba(255, 60, 20, ${0.18 + 0.18 * Math.sin(t * 30)})`;
        if (horiz) ctx.fillRect(CX - PAN, pos - 12, PAN * 2, 24); else ctx.fillRect(pos - 12, CY - PAN, 24, PAN * 2);
        ctx.fillStyle = '#ffdd55'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (horiz) ctx.fillText('⚠', fromStart ? CX - PAN - 16 : CX + PAN + 16, pos); else ctx.fillText('⚠', pos, fromStart ? CY - PAN - 16 : CY + PAN + 16);
      }
      drawMiddle(sn, t);
      if (sn.gc) drawGold(sn.gc[0], sn.gc[1], t);
      for (let i = 0; i < sn.rg.length; i += 5) {
        const rad = sn.rg[i] + sn.rg[i + 1] * age, gap = sn.rg[i + 2] / 100, gapW = sn.rg[i + 3] / 100, n = sn.rg[i + 4] || 1;
        ctx.strokeStyle = 'rgba(160, 240, 255, .85)'; ctx.lineWidth = 10;
        ctx.shadowColor = '#7ae8ff'; ctx.shadowBlur = 10;
        const seg = (Math.PI * 2) / n;
        for (let k = 0; k < n; k++) {
          const g0 = gap + k * seg;
          ctx.beginPath(); ctx.arc(CX, CY, rad, g0 + gapW / 2, g0 + seg - gapW / 2); ctx.stroke();
        }
        ctx.shadowBlur = 0;
      }
      for (let i = 0; i < sn.sh.length; i += SS) {
        const vx = sn.sh[i + 2], vy = sn.sh[i + 3];
        drawShot(sn.sh[i] + vx * age, sn.sh[i + 1] + vy * age, vx, vy, sn.sh[i + 4], SHAPES[sn.sh[i + 5]] ?? 'blob', COLORS[sn.sh[i + 6]] ?? '#fff', sn.sh[i + 7] === 1, t);
      }
      // kernels
      const me = mine(sn);
      for (let i = 0; i < sn.ps.length; i += PS) {
        const p = unpack(sn.ps, i);
        let o = shown.get(p.id);
        if (!o) { o = { ...p }; shown.set(p.id, o); }
        const k = Math.min(1, dt * 14);
        if (p.id === myId && friend) { o.x = px; o.y = py; }
        else if (host || Math.hypot(p.x - o.x, p.y - o.y) > 120) { o.x = p.x; o.y = p.y; }
        else { o.x += (p.x - o.x) * k; o.y += (p.y - o.y) * k; }
        const x = o.x, y = o.y;
        const r = roster.get(p.id);
        if (p.flags & 1) {
          if (!(p.flags & 32)) drawPopcorn(x, y, Math.min(1.5, 0.6 + p.popT * 3));
          continue;
        }
        const ax = p.id === myId ? aimX : Math.cos(p.aim), ay = p.id === myId ? aimY : Math.sin(p.aim);
        if (!(p.flags & 8 && Math.floor(t * 12) % 2)) drawKernel(x, y, p.id === myId && host ? (modOn('tiny') ? 0.55 : 1) * 0.88 ** perk('small') : 1, ax, ay, p.hp, p.flags & 4, p.id);
        if (p.flags & 2) {
          ctx.strokeStyle = `rgba(120, 220, 255, ${p.shieldT < 0.5 ? 0.4 + 0.4 * Math.sin(t * 40) : 0.9})`; ctx.lineWidth = 4;
          ctx.fillStyle = 'rgba(120, 220, 255, .18)';
          ctx.beginPath(); ctx.arc(x, y, PR + 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        if (p.flags & 16) {
          // the projectile they're holding
          const hx = x + ax * (PR + 15), hy = y + ay * (PR + 15);
          ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
          if (p.id === myId) {
            ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ax * 160, y + ay * 160); ctx.stroke(); ctx.setLineDash([]);
          }
        }
        if (p.id === myId) {
          if (r?.ability === 'heal' && p.cd <= 0) { ctx.strokeStyle = 'rgba(120, 255, 140, .2)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 90, 0, Math.PI * 2); ctx.stroke(); }
          ctx.fillStyle = '#ffd84a';
          ctx.beginPath(); ctx.moveTo(x, y - PR - 10); ctx.lineTo(x - 6, y - PR - 18); ctx.lineTo(x + 6, y - PR - 18); ctx.closePath(); ctx.fill();
        } else if (r) {
          ctx.font = 'bold 11px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(r.name, x, y - PR - 12);
          ctx.fillStyle = r.bot ? '#d8d0c0' : '#fff'; ctx.fillText(r.name, x, y - PR - 12);
        }
      }
      for (const b of bits) {
        ctx.globalAlpha = clamp(b.life / b.max, 0, 1);
        ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      drawHud(sn, me, t);
    }

    // behind the menus: kernels bouncing around
    const idle = Array.from({ length: 14 }, () => ({ x: rnd(0, W), y: rnd(0, H), vx: rnd(-60, 60), vy: rnd(-60, 60), popped: Math.random() < 0.4 }));
    function drawIdle(t: number, cw: number, ch: number, dpr: number) {
      const s = Math.max(cw / W, ch / H);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, (dpr * (cw - W * s)) / 2, (dpr * (ch - H * s)) / 2);
      ctx.fillStyle = '#2a1a0e'; ctx.fillRect(0, 0, W, H);
      for (const k of idle) {
        k.x += k.vx / 60; k.y += k.vy / 60;
        if (k.x < 0 || k.x > W) k.vx = -k.vx;
        if (k.y < 0 || k.y > H) k.vy = -k.vy;
        if (k.popped) drawPopcorn(k.x, k.y, 1.2); else drawKernel(k.x, k.y, 1.4, Math.sin(t + k.x), 0, MAX_HP, 0);
      }
    }

    // ---------- loop ----------
    let raf = 0;
    let last = performance.now();
    function frame(nowMs: number) {
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      const t = nowMs / 1000;
      bannerT -= dt;
      shake = Math.max(0, shake - dt);
      for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.96; b.vy *= 0.96; b.life -= dt; }
      bits = bits.filter((b) => b.life > 0);
      if (playing) {
        const [mx, my] = readMove();
        // aim: the mouse, or the way you're going
        const cur = host ? host.players.get(myId) : null;
        const fx = cur ? cur.x : px, fy = cur ? cur.y : py;
        if (mouse && !touchMode) {
          const dx = mouse.x - fx, dy = mouse.y - fy, d = Math.hypot(dx, dy);
          if (d > 4) { aimX = dx / d; aimY = dy / d; }
        } else if (Math.hypot(mx, my) > 0.2) { const d = Math.hypot(mx, my); aimX = mx / d; aimY = my / d; }
        if (host) {
          host.steer(myId, mx, my, aimX, aimY);
          snap = host.snapshot();
          snapAt = t;
          react(snap);
        } else if (friend && snap) {
          const me = mine(snap);
          if (me && !(me.flags & 1)) [px, py] = keepOnPan(px + mx * SPEED * dt, py + my * SPEED * dt);
        }
      }
      draw(t, dt);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    // ---------- start: a Party ticket, a link, or the start screen (Play then auto-joins or shows the lobby) ----------
    const urlCode = new URLSearchParams(location.search).get('popcorn');
    if (urlCode) {
      const u = new URL(location.href);
      u.searchParams.delete('popcorn');
      history.replaceState(history.state, '', u.toString());
    }
    const ticket = partyTicket(GAME_ID);
    if (ticket?.mode === 'host') void startHosting();
    else if (ticket?.mode === 'join' || urlCode) {
      const c = ticket?.mode === 'join' ? ticket.code : urlCode!;
      hideAll(); waitEl.hidden = false;
      waitEl.querySelector('.pc-spin')!.textContent = 'Joining…';
      startJoining(c).catch(() => { toast('Couldn’t join that pan'); startOrLobby(); });
    }

    // dev test helpers
    if (import.meta.env.DEV) {
      (window as unknown as { __pc: unknown }).__pc = {
        get host() { return host; },
        get snap() { return snap; },
        get me() { return snap ? mine(snap) : null; },
        get myId() { return myId; },
        get code() { return code; },
        get friend() { return !!friend; },
        get roster() { return [...roster.values()]; },
        startHosting, startJoining, setAbility,
        use: useAbility,
        god() { const p = host?.players.get(myId); if (p) p.inv = 9999; },
      };
    }

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(toastTimer);
      leaveSession();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      void audio?.close();
    };
  },
};

export default game;

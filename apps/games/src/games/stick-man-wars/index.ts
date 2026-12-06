// Stick Man Wars, from Tim's message: stick men battle bots or real people (join by QR code, a code, or the
// online list), earn Stick Bucks and spend them on better weapons. Up to 6 players. The host's game runs the
// fight (sim.ts); friends send the buttons they're holding and draw the host's snapshots.
import './style.css';
import QRCode from 'qrcode';
import type { GameModule } from '../types';
import { playerName, recordStat } from '../../hub/account';
import {
  ATTACK, DOWN, FISTS, Host, JUMPB, LEFT, LIVES_CHOICES, MAPS, MAX_PLAYERS, PAY_KO, PAY_PLAY, PAY_WIN, PICK, RIGHT, SHOP, WEAPONS,
  unpackP, type Fx, type Phase, type Seen, type Settings, type ToFriend, type ToHost,
} from './sim';
import { aimCamera, draw, type Box, type Look, type Particle, type Shot, type View } from './render';
import { cleanCode, hostRoom, joinGame, listMe, listOnline, type FriendLink, type HostLink } from './net';

const GAME_ID = 'stick-man-wars';
const NAME_KEY = 'stick-man-wars-name';
const SAVE_KEY = 'stick-man-wars-v1';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface Save { bucks: number; owned: number[]; gear: number }
function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>;
    const owned = Array.isArray(s.owned) ? s.owned.filter((w) => Number.isInteger(w) && w > 0 && w < WEAPONS.length) : [];
    const gear = owned.includes(s.gear as number) ? s.gear as number : FISTS;
    return { bucks: Math.max(0, Math.floor(Number(s.bucks) || 0)), owned, gear };
  } catch { return { bucks: 0, owned: [], gear: FISTS }; }
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Stick Man Wars';
    root.innerHTML = `<div class="smw">
      <canvas class="smw-canvas"></canvas>
      <div class="smw-screen"></div>
      <div class="smw-play" hidden>
        <div class="smw-top"><div class="smw-phase"></div><div class="smw-btns"><button data-a="invite">📱 Invite</button><button data-a="menu">☰</button></div></div>
        <div class="smw-hud"></div>
        <div class="smw-score"></div>
        <div class="smw-toasts"></div>
        <div class="smw-banner" hidden></div>
        <div class="smw-big" hidden></div>
        <div class="smw-dead" hidden></div>
        <div class="smw-lobby"></div>
        <div class="smw-pad l"><button data-b="${LEFT}">◀</button><button data-b="${RIGHT}">▶</button></div>
        <div class="smw-pad r"><button class="small" data-b="${PICK}">✋</button><button class="small" data-b="${DOWN}">▼</button><button data-b="${JUMPB}">⤒</button><button data-b="${ATTACK}">👊</button></div>
        <div class="smw-pop smw-invite" hidden></div>
        <div class="smw-pop smw-pause" hidden><div class="smw-card"><h2>Paused</h2><p>The fight keeps going for everyone else.</p><button class="smw-go" data-a="resume">Keep playing</button><button class="smw-ghost" data-a="leave">Leave game</button></div></div>
      </div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.smw')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('.smw-canvas');
    const ctx = canvas.getContext('2d')!;
    const screen = $('.smw-screen'), play = $('.smw-play');
    const phaseEl = $('.smw-phase'), hudEl = $('.smw-hud'), scoreEl = $('.smw-score'), toastsEl = $('.smw-toasts'), bannerEl = $('.smw-banner');
    const bigEl = $('.smw-big'), deadEl = $('.smw-dead'), lobbyEl = $('.smw-lobby'), inviteEl = $('.smw-invite'), pauseEl = $('.smw-pause');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('touch', touchMode);

    let save = loadSave();
    const store = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    function earn(n: number, why: string) {
      save = loadSave();
      save.bucks += n;
      store();
      toast(`+${n} 💵 ${why}`);
    }

    // ---------- session ----------
    let host: Host | null = null;
    let hostLink: HostLink | null = null;
    let friend: FriendLink | null = null;
    let stopListing: (() => void) | null = null;
    const keyToId = new Map<number, number>();
    const sendTo = new Map<number, (m: ToFriend) => void>();
    let code = '';
    let myId = -1;
    let playing = false;

    // ---------- what this player's game knows ----------
    const seen = new Map<number, Seen>();
    const shownPos = new Map<number, { x: number; y: number }>();
    const looks = new Map<number, Look>();
    let shots: Shot[] = [];
    let boxes: Box[] = [];
    let phase: Phase = 'lobby', left = 0, win = '', set: Settings = { lives: 3, map: 0 };
    let myKo = 0;
    const particles: Particle[] = [];
    const cam = { x: 800, y: 450, z: 0 };
    const look = (id: number): Look => looks.get(id) ?? { name: '…', color: '#ccc', bot: false };

    // ---------- menu ----------
    let savedName = localStorage.getItem(NAME_KEY) || playerName() || '';
    const urlCode = new URLSearchParams(location.search).get('smw');
    if (urlCode) {
      // came from a QR code: take the code out of the address so a refresh doesn't rejoin
      const u = new URL(location.href);
      u.searchParams.delete('smw');
      history.replaceState(history.state, '', u.toString());
    }
    let autoJoin = urlCode;

    function showMenu(msg = '', bad = false) {
      playing = false;
      play.hidden = true;
      screen.hidden = false;
      save = loadSave();
      screen.innerHTML = `<div class="smw-card smw-menu">
        <button class="smw-back" data-a="exit">← Games</button>
        <h1>Stick Man <em>Wars</em></h1>
        <p class="smw-sub">Battle bots or real people! Grab weapon crates and knock the other stick men out.</p>
        <label class="smw-name">Your name <input maxlength="14" value="${esc(savedName)}" placeholder="Name" autocomplete="off"></label>
        <div class="smw-bucks"><span>💵 ${save.bucks} Stick Bucks · ${WEAPONS[save.gear].icon} ${WEAPONS[save.gear].name}</span><button data-a="shop">🛒 Shop</button></div>
        <div class="smw-row"><button class="smw-go" data-a="host">Host a game<small>Friends join by QR code</small></button><button class="smw-go" data-a="bots">Play bots<small>Just you vs 3 bots</small></button></div>
        <label class="smw-check"><input type="checkbox" data-a="public" checked> Show my game in the online list</label>
        <form class="smw-join"><input class="smw-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(cleanCode(urlCode ?? ''))}"><button type="submit">Join</button></form>
        <div class="smw-online"><div class="smw-online-head"><b>Online games</b><button data-a="refresh">↻</button></div><div class="smw-online-list">Looking…</div></div>
        <p class="smw-msg${bad ? ' bad' : ''}" ${msg ? '' : 'hidden'}>${esc(msg)}</p>
        <details class="smw-how"><summary>How to play</summary>
          <p>Up to ${MAX_PLAYERS} stick men in an arena. Get knocked out by losing all your health or by falling off the map. Everyone has the same number of lives; the last one standing wins.</p>
          <p>Crates fall from the sky: weapons, ❤️ health, 🎒 jetpacks and 🛡️ shields. The more hurt you are, the further hits send you flying!</p>
          <p>Earn 💵 Stick Bucks: ${PAY_KO} for each knockout, ${PAY_PLAY} for each match, ${PAY_WIN} more for a win. Spend them in the shop on a better weapon to start every life with.</p>
          <p>${touchMode ? '◀ ▶ to run, ⤒ to jump (twice to double jump), 👊 to attack, ▼ to drop through a platform, ✋ to pick up.' : 'A/D or arrows to run, W/Space/↑ to jump (twice to double jump), J or click to attack, S/↓ to drop through a platform, E to pick up.'}</p>
        </details>
      </div>`;
      const nameIn = screen.querySelector<HTMLInputElement>('.smw-name input')!;
      const codeIn = screen.querySelector<HTMLInputElement>('.smw-code')!;
      const msgEl = screen.querySelector<HTMLParagraphElement>('.smw-msg')!;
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
        const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
        if (a === 'exit') onExit();
        else if (a === 'shop') showShop();
        else if (a === 'refresh') void refreshOnline();
        else if (a === 'bots' && !busy) startHost(name(), false, true);
        else if (a === 'host' && !busy) {
          busy = true; say('Making a code…');
          const pub = screen.querySelector<HTMLInputElement>('[data-a="public"]')!.checked;
          try { await startHost(name(), pub); }
          catch (err) { busy = false; say(`Couldn't make a code (${(err as Error).message}). You can still play bots.`, true); }
        } else if (a === 'online') {
          const c = (e.target as HTMLElement).closest<HTMLElement>('[data-code]')?.dataset.code;
          if (c) void doJoin(c);
        }
      };
      void refreshOnline();
      if (autoJoin && !msg) { const c = autoJoin; autoJoin = null; void doJoin(c); }
    }

    async function refreshOnline() {
      const list = screen.querySelector<HTMLElement>('.smw-online-list');
      if (!list) return;
      list.textContent = 'Looking…';
      try {
        const games = await listOnline();
        if (!screen.contains(list)) return;
        list.innerHTML = games.length
          ? games.map((g) => `<button data-a="online" data-code="${esc(g.code)}"><b>${esc(g.name)}</b><span>${g.players}/${MAX_PLAYERS} · ${esc(g.code)}</span></button>`).join('')
          : '<i>No games online right now. Host one!</i>';
      } catch {
        list.innerHTML = '<i>Couldn’t load the online list.</i>';
      }
    }

    // ---------- shop ----------
    function showShop() {
      save = loadSave();
      screen.innerHTML = `<div class="smw-card smw-shop">
        <button class="smw-back" data-a="back">← Back</button>
        <h2>🛒 Weapon Shop</h2>
        <p style="text-align:center"><b>💵 ${save.bucks} Stick Bucks</b><br><small>You start every life with the weapon you pick. Weapons with shots go back to fists when they run out.</small></p>
        <div class="smw-items">
          ${[{ w: FISTS, price: 0, blurb: 'Free, fast and always there.' }, ...SHOP].map((it) => {
            const owned = it.w === FISTS || save.owned.includes(it.w), on = save.gear === it.w, wp = WEAPONS[it.w];
            const btn = on ? '<button disabled>Picked</button>'
              : owned ? `<button class="eq" data-a="equip" data-w="${it.w}">Pick</button>`
              : `<button data-a="buy" data-w="${it.w}" ${save.bucks >= it.price ? '' : 'disabled'}>💵 ${it.price}</button>`;
            return `<div class="smw-item${on ? ' on' : ''}"><span class="ic">${wp.icon}</span><div><b>${wp.name}</b><small>${it.blurb}${wp.ammo ? ` (${wp.ammo} shots)` : ''} · ${wp.dmg} damage</small></div>${btn}</div>`;
          }).join('')}
        </div>
      </div>`;
      screen.onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
        const a = b?.dataset.a, w = Number(b?.dataset.w);
        if (a === 'back') showMenu();
        else if (a === 'buy') {
          const it = SHOP.find((s) => s.w === w);
          save = loadSave();
          if (!it || save.bucks < it.price || save.owned.includes(w)) return;
          save.bucks -= it.price; save.owned.push(w); save.gear = w; store();
          recordStat(GAME_ID, 'Weapons bought');
          tone(880, 0.2); showShop();
        } else if (a === 'equip') { save = loadSave(); save.gear = w; store(); showShop(); }
      };
    }

    // ---------- hosting ----------
    async function startHost(name: string, pub: boolean, offline = false) {
      if (!offline) hostLink = await hostRoom();
      host = new Host();
      const p = host.add(name);
      myId = p.id;
      host.setGear(myId, save.gear);
      code = hostLink?.code ?? '';
      host.onMatchEnd = (id, won) => {
        const id2 = [...keyToId.entries()].find(([, v]) => v === id)?.[0];
        if (id2 != null) sendTo.get(id2)?.({ t: 'fx', list: [{ k: 'toast', text: won ? '🏆 You won!' : 'Match over!', to: id }] });
      };
      if (hostLink) {
        const hl = hostLink;
        hl.onJoin((key, s) => {
          if (!host || host.players.size >= MAX_PLAYERS) { s({ t: 'full' }); return; }
          const np = host.add('Player');
          keyToId.set(key, np.id);
          sendTo.set(key, s);
          s({ t: 'you', id: np.id });
          s({ t: 'roster', list: host.roster() });
        });
        hl.onLeave((key) => {
          const id = keyToId.get(key);
          keyToId.delete(key); sendTo.delete(key);
          if (id != null && host) { const pl = host.players.get(id); host.remove(id); if (pl) toast(`${pl.name} left.`); }
        });
        hl.onMessage((key, m) => {
          const id = keyToId.get(key);
          if (id == null || !host) return;
          if (m.t === 'in') host.input(id, m.b | 0);
          else if (m.t === 'hello') { host.rename(id, String(m.name ?? '')); host.setGear(id, Number(m.gear)); }
          else if (m.t === 'gear') host.setGear(id, Number(m.w));
        });
        if (pub) stopListing = listMe(code, `${name}'s battle`, () => host?.players.size ?? 1);
      } else { host.addBot(); host.addBot(); host.addBot(); }
      enterPlay();
    }

    // ---------- joining ----------
    async function startFriend(c: string, name: string) {
      const link = await joinGame(c);
      friend = link;
      code = link.code;
      let gotId = false;
      link.onMessage((m) => {
        if (m.t === 'you') {
          myId = m.id; gotId = true;
          link.send({ t: 'hello', name, gear: save.gear });
        } else onFromHost(m);
      });
      link.onClose(() => {
        if (!playing && !gotId) return;
        leave(false);
        showMenu(gotId ? 'The host closed the game.' : 'That game is full.', true);
      });
      enterPlay();
    }

    function onFromHost(m: ToFriend) {
      if (m.t === 'roster') {
        looks.clear();
        for (const r of m.list) looks.set(r.id, { name: r.name, color: r.color, bot: r.bot });
      } else if (m.t === 's') applySnap(m);
      else if (m.t === 'fx') for (const f of m.list) onFx(f);
    }

    function applySnap(s: Extract<ToFriend, { t: 's' }>) {
      const prev = phase;
      phase = s.ph; left = s.left; win = s.win; set = s.set;
      const ids = new Set<number>();
      for (const a of s.p) {
        const p = unpackP(a);
        ids.add(p.id);
        seen.set(p.id, p);
        const d = shownPos.get(p.id);
        if (!d || Math.hypot(d.x - p.x, d.y - p.y) > 220 || host) shownPos.set(p.id, { x: p.x, y: p.y });
        if (p.id === myId) {
          if (phase === 'fight' && p.ko > myKo) earn(PAY_KO * (p.ko - myKo), 'knockout!');
          myKo = p.ko;
        }
      }
      for (const id of [...seen.keys()]) if (!ids.has(id)) { seen.delete(id); shownPos.delete(id); }
      shots = s.b.map((b) => {
        const old = shots.find((o) => o.id === b[0]);
        // keep a bullet where it was drawn if it's close, so it doesn't jitter
        const x = old && Math.abs(old.x - b[1]) < 80 ? old.x + (b[1] - old.x) * 0.5 : b[1];
        return { id: b[0], x, y: b[2], kind: b[3], dir: b[4], vy: b[5] };
      });
      boxes = s.c.map((c) => ({ id: c[0], x: c[1], y: c[2], kind: c[3], blink: !!c[4] }));
      if (prev !== phase) onPhase(prev);
    }

    function onPhase(prev: Phase) {
      const me = seen.get(myId);
      if (phase === 'count') { myKo = 0; tone(440, 0.2); }
      if (phase === 'fight') { tone(880, 0.3, 'square'); }
      if (phase === 'end' && prev === 'fight' && me) {
        const won = !me.out && [...seen.values()].filter((p) => !p.out).length === 1;
        recordStat(GAME_ID, 'Matches played');
        earn(PAY_PLAY, 'for playing');
        if (won) { recordStat(GAME_ID, 'Matches won'); setTimeout(() => earn(PAY_WIN, 'for winning! 🏆'), 600); }
        if (myKo) recordStat(GAME_ID, 'Knockouts', myKo);
        tone(won ? 660 : 220, 0.5);
      }
    }

    function burst(x: number, y: number, color: string, n: number, speed = 260) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, max: 0.8, color, size: 3 + Math.random() * 4 });
      }
    }
    const text = (x: number, y: number, t: string, color: string, size = 22, life = 1) =>
      particles.push({ x, y, vx: 0, vy: -90, life, max: life, color, size, text: t });

    function onFx(f: Fx) {
      if (f.to != null && f.to !== myId) return;
      const near = f.x != null;
      switch (f.k) {
        case 'toast': if (f.text === 'FIGHT!') big('FIGHT!', 1); else toast(f.text ?? ''); break;
        case 'hit':
          burst(f.x!, f.y!, '#fff', 8);
          text(f.x!, f.y! - 30, f.text ?? '', '#ffd23f', 20, 0.8);
          tone(f.id === myId ? 160 : 280, 0.1, 'square');
          if (f.id === myId && navigator.vibrate) navigator.vibrate(60);
          break;
        case 'boom':
          burst(f.x!, f.y!, '#ff7a2a', 26, 420); burst(f.x!, f.y!, '#ffd23f', 14, 300);
          particles.push({ x: f.x!, y: f.y!, vx: 0, vy: 0, life: 0.45, max: 0.45, color: '#ffb02a', size: 120, ring: true });
          noise(0.35);
          break;
        case 'ko':
          burst(f.x!, f.y!, f.c ?? '#fff', 30, 380);
          particles.push({ x: f.x!, y: f.y!, vx: 0, vy: 0, life: 0.5, max: 0.5, color: f.c ?? '#fff', size: 90, ring: true });
          text(f.x!, f.y! - 20, 'KO!', '#fff', 40, 1.3);
          tone(120, 0.4, 'sawtooth');
          break;
        case 'pick': text(f.x!, f.y! - 40, f.text ?? '', '#8dff9a', 18, 1.2); if (f.id === myId) tone(760, 0.12); break;
        case 'shoot': if (near) tone(f.id === myId ? 620 : 520, 0.06, 'square'); break;
        case 'swing': if (f.id === myId) tone(330, 0.05, 'triangle'); break;
        case 'zap': burst(f.x!, f.y!, '#9fe8ff', 12, 300); tone(980, 0.12, 'sawtooth'); break;
        case 'jump': if (f.id === myId) tone(520, 0.05); break;
      }
    }

    // ---------- sound ----------
    let audio: AudioContext | null = null;
    function tone(freq: number, len: number, type: OscillatorType = 'sine') {
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0.1, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
        o.connect(g).connect(audio.destination);
        o.start(); o.stop(audio.currentTime + len);
      } catch { /* no sound */ }
    }
    function noise(len: number) {
      try {
        audio ??= new AudioContext();
        const buf = audio.createBuffer(1, Math.floor(audio.sampleRate * len), audio.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
        const s = audio.createBufferSource(), g = audio.createGain();
        g.gain.value = 0.25;
        s.buffer = buf; s.connect(g).connect(audio.destination); s.start();
      } catch { /* no sound */ }
    }

    // ---------- HUD ----------
    function toast(t: string) {
      if (!t) return;
      const d = document.createElement('div');
      d.className = 'smw-toast';
      d.textContent = t;
      toastsEl.appendChild(d);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild!.remove();
      setTimeout(() => d.classList.add('out'), 3000);
      setTimeout(() => d.remove(), 3600);
    }
    let bigUntil = 0;
    function big(t: string, secs: number) {
      bigEl.textContent = t; bigEl.hidden = false;
      bigEl.classList.remove('pop'); void bigEl.offsetWidth; bigEl.classList.add('pop');
      bigUntil = performance.now() / 1000 + secs;
    }

    let hudKey = '', scoreKey = '';
    function hud() {
      const me = seen.get(myId);
      const n = seen.size;
      phaseEl.innerHTML = phase === 'lobby' ? `<b>Warm up</b> · ${n}/${MAX_PLAYERS}${code ? ` · Code <b class="smw-codetag">${code}</b>` : ''}`
        : phase === 'count' ? `<b>Get ready…</b> · ${MAPS[set.map].name}`
        : phase === 'fight' ? `<b>Fight!</b> · ${MAPS[set.map].name}${code ? ` · <b class="smw-codetag">${code}</b>` : ''}`
        : `<b>Match over</b> · back to warm up in ${Math.ceil(left)}`;
      const nowS = performance.now() / 1000;
      if (phase === 'count') { bigEl.textContent = String(Math.max(1, Math.ceil(left))); bigEl.hidden = false; }
      else if (bigUntil && nowS < bigUntil) bigEl.hidden = false;
      else bigEl.hidden = true;
      bannerEl.hidden = phase !== 'end';
      if (phase === 'end') bannerEl.textContent = win;

      if (me) {
        const w = WEAPONS[me.weapon];
        const key = `${me.weapon}|${me.ammo}|${me.lives}|${me.ko}|${phase}|${me.jet}|${me.shield}|${save.bucks}`;
        if (key !== hudKey) {
          hudKey = key;
          hudEl.innerHTML = `<div class="smw-chip">${w.icon} ${w.name}${w.ammo ? ` · ${me.ammo}` : ''}</div>`
            + (phase === 'fight' || phase === 'count' ? `<div class="smw-chip">❤️ ${me.lives} ${me.lives === 1 ? 'life' : 'lives'} · 💥 ${me.ko} KO</div>` : '')
            + (me.jet ? '<div class="smw-chip">🎒 Jetpack: hold jump</div>' : '') + (me.shield ? '<div class="smw-chip">🛡️ Shield</div>' : '')
            + `<div class="smw-chip">💵 ${loadSave().bucks}</div>`;
        }
        deadEl.hidden = me.alive;
        if (!me.alive) deadEl.textContent = me.out ? (phase === 'fight' ? 'Out of lives! Watching…' : 'Next match you play!') : `Back in ${me.respawnIn}…`;
      }
      const sk = phase === 'lobby' ? '' : [...seen.values()].map((p) => `${p.id}:${p.lives}:${p.ko}:${p.out}`).join('|');
      if (sk !== scoreKey) {
        scoreKey = sk;
        scoreEl.innerHTML = phase === 'lobby' ? '' : [...seen.values()].sort((a, b) => b.lives - a.lives || b.ko - a.ko)
          .map((p) => `<div class="${p.out ? 'out' : ''}" style="--c:${look(p.id).color}">${esc(look(p.id).name)} · ${'❤️'.repeat(Math.min(p.lives, 5))}${p.lives > 5 ? '+' : ''} · ${p.ko} KO</div>`).join('');
      }
      lobbyPanel();
    }

    let lobbyKey = '';
    function lobbyPanel() {
      if (phase !== 'lobby') { if (lobbyEl.innerHTML) { lobbyEl.innerHTML = ''; lobbyKey = ''; } return; }
      const bots = host ? [...host.players.values()].filter((o) => o.bot).length : 0;
      const list = [...seen.keys()].map((id) => `${id}:${look(id).name}:${look(id).color}`).join('|');
      const key = `${list}#${set.lives}#${set.map}#${bots}`;
      if (key === lobbyKey) return;
      lobbyKey = key;
      const n = seen.size;
      lobbyEl.innerHTML = `<div class="smw-card smw-lobbycard">
        <div class="smw-players">${[...seen.keys()].map((id) => `<span style="--c:${look(id).color}">${esc(look(id).name)}${look(id).bot ? ' 🤖' : ''}${id === myId ? ' (you)' : ''}</span>`).join('')}</div>
        ${host ? `<div class="smw-set">
          <div><span>Map</span><button data-a="map-">−</button><b>${MAPS[set.map].name}</b><button data-a="map+">+</button></div>
          <div><span>Lives</span><button data-a="lives-">−</button><b>${set.lives}</b><button data-a="lives+">+</button></div>
          <div><span>Bots</span><button data-a="bot-">−</button><b>${bots}</b><button data-a="bot+">+</button></div>
        </div>
        <button class="smw-go" data-a="start" ${n >= 2 ? '' : 'disabled'}>${n >= 2 ? 'Start the battle!' : 'Need 2 players (invite or add a bot)'}</button>`
        : `<p class="smw-wait">Warm up while the host starts… (${MAPS[set.map].name}, ${set.lives} ${set.lives === 1 ? 'life' : 'lives'})</p>`}
      </div>`;
    }

    async function showInvite() {
      if (!code) { toast('This game is just you and bots, so there is no code.'); return; }
      const url = `${location.origin}${location.pathname}?smw=${code}#${GAME_ID}`;
      inviteEl.hidden = false;
      inviteEl.innerHTML = `<div class="smw-card"><h2>Join my battle!</h2>
        <p>Scan this with a phone camera:</p><img class="smw-qr" alt="QR code to join">
        <p>Or open Stick Man Wars and type the code:</p><div class="smw-bigcode">${code}</div>
        <p class="smw-link">${esc(url)}</p>
        <button class="smw-go" data-a="close-invite">Done</button></div>`;
      try { inviteEl.querySelector<HTMLImageElement>('.smw-qr')!.src = await QRCode.toDataURL(url, { margin: 1, width: 260 }); }
      catch { inviteEl.querySelector('.smw-qr')?.remove(); }
    }

    play.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'invite') void showInvite();
      else if (a === 'close-invite') inviteEl.hidden = true;
      else if (a === 'menu') pauseEl.hidden = false;
      else if (a === 'resume') pauseEl.hidden = true;
      else if (a === 'leave') { leave(true); showMenu(); }
      else if (host) {
        if (a === 'map+' || a === 'map-') host.setMap(host.set.map + (a === 'map+' ? 1 : -1));
        else if (a === 'lives+' || a === 'lives-') {
          const i = LIVES_CHOICES.indexOf(host.set.lives) + (a === 'lives+' ? 1 : -1);
          host.setLives(LIVES_CHOICES[Math.max(0, Math.min(LIVES_CHOICES.length - 1, i))]);
        } else if (a === 'bot+') host.addBot();
        else if (a === 'bot-') host.removeBot();
        else if (a === 'start') host.start();
      }
    });

    // ---------- input ----------
    const keys = new Set<string>();
    let touchBtns = 0, mouseAtk = false;
    const typing = (e: Event) => (e.target as HTMLElement)?.tagName === 'INPUT';
    const onKey = (e: KeyboardEvent) => {
      if (!playing || typing(e)) return;
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (k === 'escape') { if (!inviteEl.hidden) inviteEl.hidden = true; else pauseEl.hidden = !pauseEl.hidden; return; }
        keys.add(k);
        if (k.startsWith('arrow') || k === ' ') e.preventDefault();
      } else keys.delete(k);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); touchBtns = 0; mouseAtk = false; };
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) mouseAtk = true; });
    const onUp = (e: PointerEvent) => { if (e.pointerType === 'mouse') mouseAtk = false; };
    window.addEventListener('pointerup', onUp);
    for (const b of el.querySelectorAll<HTMLButtonElement>('.smw-pad button')) {
      const bit = Number(b.dataset.b);
      const on = (e: PointerEvent) => { e.preventDefault(); touchBtns |= bit; b.classList.add('on'); b.setPointerCapture?.(e.pointerId); };
      const off = (e: PointerEvent) => { e.preventDefault(); touchBtns &= ~bit; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    function buttons() {
      if (!pauseEl.hidden || !inviteEl.hidden) return 0;
      const h = (...ks: string[]) => ks.some((k) => keys.has(k));
      return (h('a', 'arrowleft') ? LEFT : 0) | (h('d', 'arrowright') ? RIGHT : 0) | (h('w', 'arrowup', ' ') ? JUMPB : 0)
        | (h('s', 'arrowdown') ? DOWN : 0) | (h('j', 'f', 'k') || mouseAtk ? ATTACK : 0) | (h('e') ? PICK : 0) | touchBtns;
    }

    // ---------- play ----------
    function enterPlay() {
      playing = true;
      screen.hidden = true;
      play.hidden = false;
      pauseEl.hidden = true; inviteEl.hidden = true;
      phase = 'lobby'; myKo = 0; hudKey = ''; lobbyKey = ''; scoreKey = ''; cam.z = 0;
      toast(touchMode ? 'Warm up! ◀ ▶ run, ⤒ jump, 👊 attack.' : 'Warm up! A/D run, W jump, J or click to attack.');
      if (host && code) setTimeout(() => void showInvite(), 300);
    }

    function leave(byMe: boolean) {
      playing = false;
      stopListing?.(); stopListing = null;
      hostLink?.close(); hostLink = null;
      if (friend && byMe) friend.close();
      friend = null;
      host = null;
      seen.clear(); shownPos.clear(); looks.clear(); keyToId.clear(); sendTo.clear();
      shots = []; boxes = []; code = ''; myId = -1;
      lobbyEl.innerHTML = ''; scoreEl.innerHTML = ''; hudEl.innerHTML = ''; deadEl.hidden = true; bigEl.hidden = true; bannerEl.hidden = true;
    }

    let lastFrame = performance.now() / 1000, lastBroadcast = 0, lastSent = 0, sentBtn = -1, raf = 0;
    const demo = { host: null as Host | null };

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = performance.now() / 1000;
      const dt = Math.min(0.05, t - lastFrame);
      lastFrame = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!playing) {
        // bots battling behind the menu
        if (!demo.host) {
          demo.host = new Host();
          demo.host.setMap(Math.floor(Math.random() * MAPS.length));
          for (let i = 0; i < 4; i++) demo.host.addBot();
        }
        const dh = demo.host;
        dh.tick(dt); dh.takeFx();
        const ps = dh.snapshot().p.map(unpackP);
        const dl = new Map(dh.roster().map((r) => [r.id, { name: r.name, color: r.color, bot: true }]));
        aimCamera(cam, ps, -1, W, H, dt);
        draw(ctx, W, H, { map: dh.map, players: ps, look: (id) => dl.get(id) ?? { name: '', color: '#ccc', bot: true }, me: -1, shots: [], boxes: [], particles: [], time: t, cam });
        return;
      }
      demo.host = null;

      const b = buttons();
      if (host) {
        host.input(myId, b);
        host.tick(dt);
        if (host.rosterDirty) {
          host.rosterDirty = false;
          const r = { t: 'roster', list: host.roster() } as const;
          onFromHost(r);
          for (const s of sendTo.values()) s(r);
        }
        const snap = host.snapshot();
        applySnap(snap);
        const fx = host.takeFx();
        for (const f of fx) onFx(f);
        if (sendTo.size) {
          if (t - lastBroadcast > 1 / 20) { lastBroadcast = t; for (const s of sendTo.values()) s(snap); }
          if (fx.length) for (const [key, s] of sendTo) { const id = keyToId.get(key); const mine = fx.filter((f) => f.to == null || f.to === id); if (mine.length) s({ t: 'fx', list: mine }); }
        }
      } else if (friend && (b !== sentBtn || t - lastSent > 0.25)) {
        sentBtn = b; lastSent = t;
        friend.send({ t: 'in', b } satisfies ToHost);
      }

      // friends smooth everyone between snapshots, moving bullets along by their speed
      const k = Math.min(1, dt * 16);
      const drawn: Seen[] = [];
      for (const p of seen.values()) {
        const d = shownPos.get(p.id) ?? { x: p.x, y: p.y };
        if (!host) { d.x += (p.x + p.vx * 0.03 - d.x) * k; d.y += (p.y - d.y) * k; shownPos.set(p.id, d); }
        drawn.push({ ...p, x: d.x, y: d.y });
      }
      if (!host) for (const s of shots) s.x += s.dir * WEAPONS[s.kind].reach * dt * 0.9;
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (!q.text && !q.ring) { q.vx *= 0.9; q.vy = q.vy * 0.9 + 400 * dt; }
        if (q.life <= 0) particles.splice(i, 1);
      }
      aimCamera(cam, drawn, myId, W, H, dt);
      const v: View = { map: MAPS[set.map], players: drawn, look, me: myId, shots, boxes, particles, time: t, cam };
      draw(ctx, W, H, v);
      hud();
    }
    raf = requestAnimationFrame(frame);
    showMenu();

    return () => {
      cancelAnimationFrame(raf);
      leave(true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onUp);
      void audio?.close();
      root.innerHTML = '';
    };
  },
};

export default game;

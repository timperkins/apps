import './style.css';
import { sfx, isMuted, setMuted } from './audio';
import { LEAGUE, FEED_COST, FEED_XP, MAX_LEVEL, SPECIES, SPECIES_ORDER, champOf, gainXp, loadSave, newBug, prize, statsFor, storeSave, toCard, xpToNext, type Save, type SpeciesId } from './bugs';
import { bugPortrait, drawScene, Fx, type Camera, type View, type ViewBug } from './draw';
import { cleanCode } from './net';
import { hostSession, joinSession, MAX_PLAYERS, soloSession, type LobbyPlayer, type Result, type Session, type ToPlayer } from './online';
import { ARENA_R, F_ALIVE, type FighterInfo, type Snap } from './sim';
import { Campaign, weather } from '../../../shared/levels';
import { realize, surfaces } from '../../../shared/icons';

surfaces({ wood: ['wood', '#7a5434'], grass: ['grass'], cloth: ['cloth', '#c8424a'] });

const app = document.querySelector<HTMLDivElement>('#app')!;
const params = new URLSearchParams(location.search);
let save: Save = loadSave();
const persist = () => storeSave(save);

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function el<T extends HTMLElement = HTMLElement>(sel: string): T {
  return app.querySelector<T>(sel)!;
}
function on(sel: string, fn: (e: Event) => void, ev = 'click'): void {
  app.querySelectorAll(sel).forEach((n) => n.addEventListener(ev, fn));
}

// Everything that runs while a screen is up (timers, animation frames) stops when it changes.
let cleanup: (() => void)[] = [];
function screen(html: string, cls = ''): void {
  for (const fn of cleanup.splice(0)) fn();
  document.body.className = cls;
  app.innerHTML = html;
}

function muteButton(): string {
  return `<button class="icon-btn mute" aria-label="Sound">${isMuted() ? '🔇' : '🔊'}</button>`;
}
function bindMute(): void {
  on('.mute', (e) => {
    setMuted(!isMuted());
    (e.currentTarget as HTMLElement).textContent = isMuted() ? '🔇' : '🔊';
  });
}

function toast(text: string): void {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 2200);
}

// ---------------------------------------------------------------------------
// Home: your colony
// ---------------------------------------------------------------------------
function statBar(label: string, value: number, max: number): string {
  return `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${Math.min(100, (value / max) * 100)}%"></i></div><b>${value}</b></div>`;
}

let league: Campaign;
/** The league battle being fought, or -1 against wild bugs or friends. */
let bout = -1;

function home(): void {
  bout = -1;
  const old = session;
  session = null;
  old?.close();
  const b = champOf(save);
  const sp = SPECIES[b.species];
  const st = statsFor(b.species, b.level);
  const maxed = b.level >= MAX_LEVEL;
  const need = xpToNext(b.level);
  const owned = new Set(save.bugs.map((x) => x.species));
  const shop = SPECIES_ORDER.filter((id) => !owned.has(id));
  screen(`
    <header class="top">
      <div class="sugar">🍬 <b>${save.sugar}</b></div>
      <h1 class="logo">Bug Battle</h1>
      ${muteButton()}
    </header>
    <section class="champ panel">
      <div class="portrait" id="champ-pic"></div>
      <div class="champ-info">
        <input id="bug-name" class="name-in" maxlength="14" value="${esc(b.name)}" aria-label="Bug name" />
        <div class="kind">${sp.emoji} ${sp.name} · Level ${b.level}${b.wins ? ` · 🏆 ${b.wins}` : ''}</div>
        <div class="xp"><i style="width:${maxed ? 100 : (b.xp / need) * 100}%"></i><span>${maxed ? 'Max level!' : `${b.xp} / ${need} XP`}</span></div>
        ${statBar('❤️', st.maxHp, 1100)}
        ${statBar('💪', st.atk, 36)}
        ${statBar('💨', st.spd, 250)}
        <div class="special">⭐ <b>${sp.special}:</b> ${sp.about}</div>
      </div>
    </section>
    <div class="actions">
      <button class="btn feed" ${maxed ? 'disabled' : ''}>🍓 Feed<small>${FEED_COST} 🍬 · +${FEED_XP} XP</small></button>
      <button class="btn forage">🌿 Find food<small>Tap the crumbs</small></button>
      <button class="btn big league">🏆 League battle<small>Win to open the next one</small></button>
      <button class="btn big solo">⚔️ Battle wild bugs<small>You vs 3 bugs. Last bug standing wins!</small></button>
      <button class="btn big friends">👥 Battle friends<small>Up to ${MAX_PLAYERS} players, each on their own phone</small></button>
    </div>
    <h2>Your bugs</h2>
    <p class="fine">Tap a bug to battle with it.</p>
    <div class="colony" id="colony"></div>
    ${shop.length ? `<h2>Bug eggs</h2><div class="colony" id="shop"></div>` : ''}
    <p class="fine help">Move with the left side of the screen (or arrow keys). Hold <b>BITE</b> (space) to chomp. Tap your <b>⭐ special</b> (E). The red zone closes in after 45 seconds.</p>
  `);
  el('#champ-pic').append(bugPortrait(b.species, 120, 0));
  const colony = el('#colony');
  for (const bug of save.bugs) {
    const card = document.createElement('button');
    card.className = `bug-card${bug.id === b.id ? ' on' : ''}`;
    card.append(bugPortrait(bug.species, 64));
    card.insertAdjacentHTML('beforeend', `<b>${esc(bug.name)}</b><small>${SPECIES[bug.species].name} · Lv ${bug.level}</small>`);
    card.onclick = () => {
      sfx.tap();
      save.champ = bug.id;
      persist();
      home();
    };
    colony.append(card);
  }
  if (shop.length) {
    const shopEl = el('#shop');
    for (const id of shop) {
      const s = SPECIES[id];
      const card = document.createElement('button');
      card.className = 'bug-card egg';
      card.disabled = save.sugar < s.cost;
      card.append(bugPortrait(id, 64));
      card.insertAdjacentHTML('beforeend', `<b>${s.name}</b><small>${s.special}</small><span class="cost">🥚 ${s.cost} 🍬</span>`);
      card.onclick = () => hatch(id);
      shopEl.append(card);
    }
  }
  bindMute();
  on('#bug-name', (e) => {
    const v = (e.target as HTMLInputElement).value.replace(/[<>]/g, '').trim().slice(0, 14);
    if (v) {
      b.name = v;
      persist();
    }
  }, 'change');
  on('.feed', () => {
    if (save.sugar < FEED_COST) {
      sfx.bad();
      toast('Not enough sugar. Find food first!');
      return;
    }
    save.sugar -= FEED_COST;
    const ups = gainXp(b, FEED_XP);
    persist();
    if (ups) {
      sfx.level();
      toast(`${b.name} grew to level ${b.level}!`);
    } else sfx.crunch();
    home();
  });
  on('.forage', forage);
  league = new Campaign('bug-battle', LEAGUE, el('.league'));
  on('.league', () => startSolo(league.pick));
  on('.solo', () => startSolo());
  on('.friends', friends);
}

function hatch(id: SpeciesId): void {
  const s = SPECIES[id];
  if (save.sugar < s.cost) return;
  save.sugar -= s.cost;
  const bug = newBug(id);
  save.bugs.push(bug);
  save.champ = bug.id;
  persist();
  let taps = 0;
  screen(`
    <div class="hatch">
      <h2>Tap the egg!</h2>
      <button class="egg-big" aria-label="Egg">🥚</button>
      <p class="fine">A ${s.name} is inside.</p>
    </div>`);
  on('.egg-big', (e) => {
    const egg = e.currentTarget as HTMLElement;
    taps++;
    sfx.tap();
    egg.classList.remove('wobble');
    void egg.offsetWidth;
    egg.classList.add('wobble');
    if (taps >= 6) {
      sfx.hatch();
      egg.replaceWith(bugPortrait(id, 160));
      el('.hatch h2').textContent = `${bug.name} the ${s.name} hatched!`;
      el('.hatch .fine').innerHTML = `<button class="btn big done">Yay!</button>`;
      on('.done', home);
    }
  });
}

// ---------------------------------------------------------------------------
// Find food: tap crumbs on the picnic blanket for 20 seconds.
// ---------------------------------------------------------------------------
function forage(): void {
  const FOOD = [
    { e: '🍬', v: 1, w: 6 },
    { e: '🍪', v: 2, w: 3 },
    { e: '🍓', v: 3, w: 2 },
    { e: '🍯', v: 6, w: 0.6 },
  ];
  const total = FOOD.reduce((a, f) => a + f.w, 0);
  let got = 0;
  let left = 20;
  screen(`
    <header class="top"><div class="sugar">🍬 <b id="got">+0</b></div><h2>Find food!</h2><div class="timer" id="left">20</div></header>
    <div class="blanket" id="blanket"></div>
    <p class="fine">Tap the food before it's gone. 🍯 honey is worth the most!</p>`);
  const blanket = el('#blanket');
  const spawn = () => {
    let r = Math.random() * total;
    const f = FOOD.find((x) => (r -= x.w) < 0) ?? FOOD[0];
    const b = document.createElement('button');
    b.className = 'crumb';
    b.textContent = f.e;
    b.style.left = `${5 + Math.random() * 80}%`;
    b.style.top = `${5 + Math.random() * 80}%`;
    b.onpointerdown = () => {
      got += f.v;
      sfx.crunch();
      el('#got').textContent = `+${got}`;
      b.textContent = `+${f.v}`;
      b.classList.add('got');
      b.onpointerdown = null;
      setTimeout(() => b.remove(), 300);
    };
    blanket.append(b);
    setTimeout(() => b.isConnected && !b.classList.contains('got') && b.remove(), 1500);
  };
  const spawner = setInterval(spawn, 420);
  const clock = setInterval(() => {
    left--;
    el('#left').textContent = String(left);
    if (left <= 0) done();
  }, 1000);
  const stop = () => {
    clearInterval(spawner);
    clearInterval(clock);
  };
  cleanup.push(stop);
  const done = () => {
    stop();
    save.sugar += got;
    persist();
    sfx.win();
    screen(`
      <div class="hatch">
        <h2>You found ${got} 🍬</h2>
        <p class="lead">You have ${save.sugar} 🍬 now.</p>
        <button class="btn big again">🌿 Again</button>
        <button class="btn home-btn">🏠 Back to my bugs</button>
      </div>`);
    on('.again', forage);
    on('.home-btn', home);
  };
}

// ---------------------------------------------------------------------------
// Friends: open or join an arena
// ---------------------------------------------------------------------------
let session: Session | null = null;

function friends(): void {
  screen(`
    <header class="top"><button class="icon-btn back" aria-label="Back">←</button><h2>Battle friends</h2>${muteButton()}</header>
    <div class="panel center">
      <p class="lead">One player opens an arena. Everyone else types its code.</p>
      <button class="btn big open">🏟️ Open an arena</button>
    </div>
    <div class="panel center">
      <p class="lead">Got a code?</p>
      <form class="join-row"><input id="code" class="code-in" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD" /><button class="btn join">Join</button></form>
      <p class="fine" id="msg"></p>
    </div>`);
  bindMute();
  on('.back', home);
  on('.open', async (e) => {
    (e.currentTarget as HTMLButtonElement).disabled = true;
    el('#msg').textContent = 'Opening…';
    try {
      enterSession(await hostSession());
    } catch (err) {
      el('#msg').textContent = `Couldn't open an arena: ${(err as Error).message}`;
      (e.currentTarget as HTMLButtonElement).disabled = false;
    }
  });
  on('form', (e) => {
    e.preventDefault();
    const code = cleanCode(el<HTMLInputElement>('#code').value);
    if (code.length === 4) void join(code);
  }, 'submit');
  if (params.get('join')) {
    el<HTMLInputElement>('#code').value = cleanCode(params.get('join')!);
    history.replaceState(null, '', location.pathname + (params.get('net') ? `?net=${params.get('net')}` : ''));
    params.delete('join');
    void join(el<HTMLInputElement>('#code').value);
  }
}

async function join(code: string): Promise<void> {
  el('#msg').textContent = `Joining ${code}…`;
  try {
    enterSession(await joinSession(code));
  } catch (err) {
    el('#msg').textContent = (err as Error).message;
  }
}

// Session state, shared by the lobby and the battle screens.
let me = 0;
let lobby: { players: LobbyPlayer[]; bots: number; playing: boolean } = { players: [], bots: 0, playing: false };
let info: FighterInfo[] = [];
let snaps: { at: number; s: Snap }[] = [];
let onSnap: ((s: Snap) => void) | null = null;
let onOver: ((r: Result[]) => void) | null = null;

function enterSession(s: Session, solo = false): void {
  session = s;
  me = 0;
  lobby = { players: [], bots: 0, playing: false };
  s.onMessage((m: ToPlayer) => {
    if (session !== s) return;
    switch (m.t) {
      case 'welcome':
        me = m.you;
        s.send({ t: 'hello', card: toCard(champOf(save)) });
        break;
      case 'full':
        toast('That arena is full (8 players).');
        friends();
        break;
      case 'lobby':
        lobby = m;
        if (!solo && document.body.className !== 'battling') showLobby();
        break;
      case 'start':
        info = m.info;
        snaps = [];
        battle(solo);
        break;
      case 'snap':
        snaps.push({ at: performance.now(), s: m.s });
        if (snaps.length > 30) snaps.splice(0, snaps.length - 30);
        onSnap?.(m.s);
        break;
      case 'over':
        onOver?.(m.results);
        break;
    }
  });
  s.onClose(() => {
    if (session !== s) return;
    session = null;
    toast('The arena closed.');
    home();
  });
  if (solo) {
    const arena = s.host!;
    arena.bots = 3;
    arena.botSkill = Math.min(0.9, 0.3 + save.best * 0.08);
    arena.bout = LEAGUE[bout] ?? null;
    arena.start();
  }
}

function startSolo(n = -1): void {
  bout = n;
  enterSession(soloSession(), true);
}

function showLobby(): void {
  const s = session;
  if (!s) return;
  const host = s.host;
  const link = `${location.origin}${location.pathname}?join=${s.code}${params.get('net') ? `&net=${params.get('net')}` : ''}`;
  const count = lobby.players.length + lobby.bots;
  screen(`
    <header class="top"><button class="icon-btn back" aria-label="Leave">←</button><h2>Arena</h2>${muteButton()}</header>
    <div class="panel center">
      <p class="fine">Arena code</p>
      <div class="big-code">${s.code}</div>
      ${'share' in navigator ? `<button class="btn share">📤 Share link</button>` : ''}
    </div>
    <div class="panel">
      <h3>Bugs in the arena (${lobby.players.length}/${MAX_PLAYERS})</h3>
      <ul class="roster" id="roster"></ul>
      ${host ? `<div class="bots"><span>🤖 Wild bugs</span><button class="icon-btn less">−</button><b>${lobby.bots}</b><button class="icon-btn more">+</button></div>` : ''}
    </div>
    ${
      lobby.playing
        ? `<p class="lead center">A battle is on. You'll join the next one.</p>`
        : host
          ? `<button class="btn big go" ${count < 2 ? 'disabled' : ''}>⚔️ Start the battle!</button>${count < 2 ? '<p class="fine">Wait for a friend, or add a wild bug.</p>' : ''}`
          : `<p class="lead center">Waiting for the host to start…</p>`
    }
    <h3>Battle with</h3>
    <div class="colony" id="pick"></div>`);
  bindMute();
  const roster = el('#roster');
  for (const p of lobby.players) {
    const li = document.createElement('li');
    li.style.setProperty('--c', p.color);
    li.append(bugPortrait(p.card.species, 44));
    li.insertAdjacentHTML('beforeend', `<b>${esc(p.card.name)}${p.id === me ? ' (you)' : ''}</b><small>${SPECIES[p.card.species].name} · Lv ${p.card.level}</small><span class="pnum">P${p.id}</span>`);
    roster.append(li);
  }
  const pick = el('#pick');
  for (const bug of save.bugs) {
    const card = document.createElement('button');
    card.className = `bug-card small${bug.id === save.champ ? ' on' : ''}`;
    card.append(bugPortrait(bug.species, 44));
    card.insertAdjacentHTML('beforeend', `<b>${esc(bug.name)}</b><small>Lv ${bug.level}</small>`);
    card.onclick = () => {
      save.champ = bug.id;
      persist();
      s.send({ t: 'card', card: toCard(bug) });
    };
    pick.append(card);
  }
  on('.back', () => {
    if (host && lobby.players.length > 1 && !confirmLeave()) return;
    home();
  });
  on('.share', () => void navigator.share?.({ title: 'Bug Battle', text: `Join my Bug Battle arena! Code ${s.code}`, url: link }).catch(() => {}));
  on('.less', () => host?.setBots(lobby.bots - 1));
  on('.more', () => host?.setBots(lobby.bots + 1));
  on('.go', () => host?.start());
}

// A second tap within 3 seconds confirms closing an arena that friends are in.
let leaveArmed = 0;
function confirmLeave(): boolean {
  if (Date.now() - leaveArmed < 3000) return true;
  leaveArmed = Date.now();
  toast('Tap again to close the arena for everyone.');
  return false;
}

// ---------------------------------------------------------------------------
// Battle
// ---------------------------------------------------------------------------
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/** Where everything is `delay` ms ago, blended between the two snapshots around then. */
function viewAt(now: number, delay: number): View | null {
  if (!snaps.length) return null;
  const t = now - delay;
  let a = snaps[0];
  let b = snaps[0];
  for (let i = snaps.length - 1; i >= 0; i--) {
    if (snaps[i].at <= t) {
      a = snaps[i];
      b = snaps[i + 1] ?? snaps[i];
      break;
    }
  }
  const k = b.at > a.at ? Math.min(1, (t - a.at) / (b.at - a.at)) : 1;
  const byId = new Map(info.map((f) => [f.id, f]));
  const prev = new Map(a.s.f.map((f) => [f[0], f]));
  const bugs: ViewBug[] = [];
  for (const f of b.s.f) {
    const fi = byId.get(f[0]);
    if (!fi) continue;
    const p = prev.get(f[0]) ?? f;
    bugs.push({
      id: f[0],
      name: fi.name,
      color: fi.color,
      species: fi.species,
      level: fi.level,
      x: lerp(p[1], f[1], k),
      y: lerp(p[2], f[2], k),
      face: lerpAngle(p[3] / 100, f[3] / 100, k),
      hp: f[4],
      maxHp: fi.maxHp,
      size: fi.size,
      flags: f[5],
      spCd: f[6] / 10,
      spMax: fi.spMax,
      kos: f[7],
      place: f[8],
    });
  }
  return {
    t: lerp(a.s.t, b.s.t, k),
    safeR: lerp(a.s.safeR, b.s.safeR, k),
    bugs,
    minions: b.s.m.map((m) => ({ x: m[1], y: m[2], face: m[3] / 100 })),
    shots: b.s.s.map((s) => ({ kind: s[0] ? 'stinger' : 'web', x: s[1], y: s[2], a: s[3] / 100 })),
  };
}

function battle(solo: boolean): void {
  const s = session!;
  const mine = info.find((f) => f.id === me);
  const sp = mine ? SPECIES[mine.species] : null;
  screen(
    `
    <canvas id="cv"></canvas>
    <div class="hud">
      <div class="hud-left"><button class="icon-btn quit" aria-label="Leave">✕</button><span id="alive"></span></div>
      <div id="clock" class="clock"></div>
      ${muteButton()}
    </div>
    <div id="banner" class="banner"></div>
    ${
      mine
        ? `<div class="pad" id="pad"><div class="stick-base" id="base"><div class="stick" id="knob"></div></div></div>
    <div class="buttons">
      <button class="act special" id="sp"><span>⭐</span><small>${sp!.special}</small><i id="spcd"></i></button>
      <button class="act bite" id="bite"><span>🦷</span><small>BITE</small></button>
    </div>`
        : `<div class="watching">Watching. You'll join the next battle.</div>`
    }
    <div id="over" class="over" hidden></div>`,
    'battling',
  );
  bindMute();
  const cv = el<HTMLCanvasElement>('#cv');
  const c = cv.getContext('2d')!;
  const fx = new Fx();
  const cam: Camera = { x: 0, y: 0, scale: 1 };
  let raf = 0;
  let lastFrame = performance.now();
  let lastCount = 99;
  let ended = false;

  // Input: a stick on the left, buttons on the right, or the keyboard.
  const input = { mx: 0, my: 0, bite: false, sp: 0 };
  let sentAt = 0;
  let sentKey = '';
  const sendInput = (force = false) => {
    if (!mine || ended) return;
    const key = `${input.mx.toFixed(2)},${input.my.toFixed(2)},${input.bite},${input.sp}`;
    const now = performance.now();
    if (!force && key === sentKey && now - sentAt < 250) return;
    // Over the network, stick moves go out at most about 20 times a second.
    if (!force && !s.host && now - sentAt < 45) return;
    sentKey = key;
    sentAt = now;
    s.send({ t: 'in', i: { ...input } });
  };
  const keys = new Set<string>();
  const keyStick = () => {
    const x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const y = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    input.mx = x;
    input.my = y;
  };
  const doSpecial = () => {
    input.sp++;
    sendInput(true);
  };
  const keydown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') {
      input.bite = true;
      e.preventDefault();
    } else if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Enter') doSpecial();
    else keyStick();
    sendInput(true);
  };
  const keyup = (e: KeyboardEvent) => {
    keys.delete(e.code);
    if (e.code === 'Space') input.bite = false;
    keyStick();
    sendInput(true);
  };
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  cleanup.push(() => {
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
  });

  if (mine) {
    const pad = el('#pad');
    const base = el('#base');
    const knob = el('#knob');
    let stickId: number | null = null;
    let ox = 0;
    let oy = 0;
    const R = 56;
    pad.addEventListener('pointerdown', (e) => {
      if (stickId !== null) return;
      stickId = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      const r = pad.getBoundingClientRect();
      ox = e.clientX;
      oy = e.clientY;
      base.style.left = `${e.clientX - r.left}px`;
      base.style.top = `${e.clientY - r.top}px`;
      base.classList.add('on');
      knob.style.transform = '';
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stickId) return;
      let dx = e.clientX - ox;
      let dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx *= R / d;
        dy *= R / d;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      input.mx = dx / R;
      input.my = dy / R;
      sendInput();
    });
    const release = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      base.classList.remove('on');
      knob.style.transform = '';
      input.mx = input.my = 0;
      sendInput(true);
    };
    pad.addEventListener('pointerup', release);
    pad.addEventListener('pointercancel', release);
    const biteBtn = el('#bite');
    biteBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      biteBtn.setPointerCapture(e.pointerId);
      input.bite = true;
      sendInput(true);
    });
    const biteUp = () => {
      input.bite = false;
      sendInput(true);
    };
    biteBtn.addEventListener('pointerup', biteUp);
    biteBtn.addEventListener('pointercancel', biteUp);
    el('#sp').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      doSpecial();
    });
  }
  // Keep the stick alive while held still.
  const heartbeat = setInterval(() => sendInput(), 250);
  cleanup.push(() => clearInterval(heartbeat));

  on('.quit', () => {
    if (s.host && !solo && lobby.players.length > 1 && !confirmLeave()) return;
    home();
  });

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr);
    cv.height = Math.round(innerHeight * dpr);
    cv.style.width = `${innerWidth}px`;
    cv.style.height = `${innerHeight}px`;
  };
  resize();
  window.addEventListener('resize', resize);
  cleanup.push(() => window.removeEventListener('resize', resize));

  onSnap = (snap) => {
    for (const ev of snap.ev) {
      fx.add(ev, me);
      if (ev.k === 'hit') (ev.big ? sfx.bigHit : sfx.hit)();
      else if (ev.k === 'ko') {
        sfx.ko();
        if (ev.id === me) banner('Knocked out!', 1500);
        else if (ev.by === me) banner(`You beat ${info.find((f) => f.id === ev.id)?.name ?? 'a bug'}!`, 1200);
      } else if (ev.k === 'sp') sfx.special();
      else if (ev.k === 'heal') sfx.heal();
      else if (ev.k === 'block') sfx.block();
    }
  };
  onOver = (results) => {
    ended = true;
    const overEl = el('#over');
    const shown = awardPrize(results, solo);
    setTimeout(() => overEl.isConnected && showResults(overEl, results, solo, shown), 900);
  };
  cleanup.push(() => {
    onSnap = null;
    onOver = null;
    cancelAnimationFrame(raf);
  });

  let bannerTimer: ReturnType<typeof setTimeout> | undefined;
  function banner(text: string, ms: number): void {
    const b = el('#banner');
    b.textContent = text;
    b.classList.add('on');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.remove('on'), ms);
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    fx.tick(dt);
    const v = viewAt(now, s.host ? 70 : 110);
    if (!v) return;
    const w = cv.width;
    const h = cv.height;
    const meBug = v.bugs.find((b) => b.id === me);
    const alive = meBug && meBug.flags & F_ALIVE;
    // Follow your bug up close; once you're out, show the whole stump.
    const target = alive ? { x: meBug.x, y: meBug.y, scale: (Math.min(w, h) / 470) * 1 } : { x: 0, y: 0, scale: Math.min(w, h) / (ARENA_R * 2 + 60) };
    const k = Math.min(1, dt * 6);
    cam.x = lerp(cam.x, target.x, k);
    cam.y = lerp(cam.y, target.y, k);
    cam.scale = lerp(cam.scale, target.scale, k);
    drawScene(c, w, h, v, cam, fx, me, now / 1000);
    if (bout >= 0) weather(c, w, h, now / 1000, LEAGUE[bout].mood, cam.x * cam.scale, 0.7);

    // HUD.
    const left = v.bugs.filter((b) => b.flags & F_ALIVE).length;
    el('#alive').textContent = `🐞 ${left} left`;
    if (v.t < 0) {
      const n = Math.ceil(-v.t);
      el('#clock').textContent = '';
      if (n !== lastCount) {
        lastCount = n;
        banner(String(n), 900);
        sfx.count();
      }
    } else {
      if (lastCount > 0) {
        lastCount = 0;
        banner('FIGHT!', 700);
        sfx.go();
      }
      const zoneIn = Math.ceil(45 - v.t);
      el('#clock').textContent = zoneIn > 0 ? `Zone in ${zoneIn}` : '🔥 Zone closing';
    }
    if (meBug && mine) {
      const cd = el('#spcd');
      const ready = meBug.spCd <= 0;
      cd.style.height = `${ready ? 0 : (meBug.spCd / meBug.spMax) * 100}%`;
      el('#sp').classList.toggle('ready', ready);
    }
  };
  raf = requestAnimationFrame(frame);
}

function placeText(n: number): string {
  return n === 1 ? '🥇 1st' : n === 2 ? '🥈 2nd' : n === 3 ? '🥉 3rd' : `${n}th`;
}

/** Gives your bug its prize as soon as the round ends; returns the words for the results card. */
function awardPrize(results: Result[], solo: boolean): string {
  const mineR = results.find((r) => r.id === me);
  if (!mineR) return `<h2>${esc(results[0]?.name ?? 'Nobody')} wins!</h2>`;
  const bug = champOf(save);
  const p = prize(mineR.place, results.length, mineR.kos);
  let next = '';
  if (bout >= 0 && mineR.place === 1) {
    const first = Number(localStorage.getItem('bug-battle-levels') || 0) <= bout;
    if (first) p.sugar += LEAGUE[bout].sugar;
    next = league.win(bout) ? `<p class="lead">Next: ${LEAGUE[bout + 1].name}. ${LEAGUE[bout + 1].note}</p>` : '<p class="lead">You are the champion of the Bug League! 👑</p>';
  }
  save.sugar += p.sugar;
  const ups = gainXp(bug, p.xp);
  if (mineR.place === 1) {
    bug.wins++;
    if (solo && bout < 0) save.best++;
    setTimeout(sfx.win, 900);
  } else {
    if (solo && bout < 0) save.best = Math.max(0, save.best - 1);
    setTimeout(sfx.lose, 900);
  }
  persist();
  if (ups) setTimeout(sfx.level, 1600);
  return `
    <h2>${mineR.place === 1 ? `${esc(bug.name)} wins! 🏆` : `You came ${placeText(mineR.place)}`}</h2>
    <p class="lead">+${p.sugar} 🍬 · +${p.xp} XP${mineR.kos ? ` · ${mineR.kos} knockout${mineR.kos > 1 ? 's' : ''}` : ''}</p>
    ${ups ? `<p class="lead level-up">⬆️ ${esc(bug.name)} is now level ${bug.level}!</p>` : ''}
    ${next}`;
}

function showResults(over: HTMLElement, results: Result[], solo: boolean, prizeHtml: string): void {
  const rows = results
    .map((r) => `<li style="--c:${r.color}"><span>${placeText(r.place)}</span><b>${esc(r.id === me ? 'You' : r.name)}</b><small>${SPECIES[r.species].emoji}${r.kos ? ` · 💥${r.kos}` : ''}</small></li>`)
    .join('');
  const host = session?.host;
  over.innerHTML = `
    <div class="over-card">
      ${prizeHtml}
      <ol class="places">${rows}</ol>
      ${
        solo
          ? `<button class="btn big again">${bout < 0 ? '⚔️ Battle again' : league.pick > bout ? '🏆 Next battle' : '🏆 Fight again'}</button><button class="btn home-btn">🏠 My bugs</button>`
          : `<button class="btn big lobby-btn">${host ? '🏟️ Back to the arena' : '👍 OK'}</button>`
      }
    </div>`;
  over.hidden = false;
  on('.again', () => startSolo(bout < 0 ? -1 : league.pick));
  on('.home-btn', home);
  on('.lobby-btn', () => {
    // Send your bug's new level to the arena.
    session?.send({ t: 'card', card: toCard(champOf(save)) });
    showLobby();
  });
}

// ---------------------------------------------------------------------------
if (params.has('test')) (window as unknown as { bugBattle: unknown }).bugBattle = { save: () => save, setSave: (s: Save) => ((save = s), persist(), home()) };
if (params.get('join')) friends();
else home();

// every emoji on the page becomes a painting
realize();

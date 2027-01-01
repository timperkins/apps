import './style.css';
import { drawEgg, drawMonster, fitCanvas, type Pose } from './art';
import { weather } from './levels';
import { FIGHTS, isBoss, LANDS, landOf, questCoins, questLevel, questMonster, QUESTS, type Land } from './quest';
import { isMuted, setMuted, sfx } from './audio';
import { ALL_MOVES, aiMove, canUse, fighterFromCard, moveInfo, playTurn, winner, type Fighter, type MoveId, type Side, type TurnEvent } from './battle';
import {
  addBonus,
  BATTLE_LEVEL,
  BIG_MOVE_LEVEL,
  bonusCap,
  cantBattle,
  DOUBLE_LEVEL,
  ELEMENT_INFO,
  ELEMENTS,
  gainXp,
  mood,
  mulberry,
  NAP_MS,
  napProgress,
  newMonster,
  randomLook,
  randomName,
  SLURP_LEVEL,
  stage,
  STAGE_NAMES,
  stats,
  tickCare,
  toCard,
  wildMonster,
  xpToNext,
  type Element,
  type Monster,
  type Stats,
} from './monster';
import { cleanCode } from './net';
import { hostPark, joinPark, MAX_PLAYERS, type BattleView, type PlayerInfo, type Session, type ToPlayer } from './online';
import { eggPrice, load, MAX_MONSTERS, store } from './save';

const app = document.querySelector<HTMLDivElement>('#app')!;
const save = load();
const persist = () => store(save);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
const now = () => Date.now();
const secs = () => performance.now() / 1000;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------
interface Screen {
  name: string;
  frame?: (t: number) => void;
  leave?: () => void;
  refresh?: () => void; // the park roster or the monster changed
}
let screen: Screen = { name: 'none' };
function go(s: () => Screen): void {
  screen.leave?.();
  closeSheet();
  screen = s();
}

function loop(): void {
  screen.frame?.(secs());
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Hunger and naps move on even while you're on another screen.
setInterval(() => {
  const m = save.monster;
  if (!m) return;
  for (const o of save.nest) tickCare(o);
  const wasNapping = !!m.napUntil;
  tickCare(m);
  persist();
  if (wasNapping && !m.napUntil) {
    toast(`${m.name} woke up full of energy!`);
    syncCard();
  }
  screen.refresh?.();
}, 1000);

// ---------------------------------------------------------------------------
// Toasts, sheets and popups
// ---------------------------------------------------------------------------
const toastBox = document.createElement('div');
toastBox.className = 'toasts';
document.body.append(toastBox);
function toast(text: string): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  toastBox.append(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

const sheet = document.createElement('div');
sheet.className = 'sheet-wrap';
sheet.hidden = true;
document.body.append(sheet);
sheet.addEventListener('click', (e) => {
  if (e.target === sheet) closeSheet();
});
function openSheet(html: string): HTMLElement {
  sheet.innerHTML = `<div class="sheet">${html}</div>`;
  sheet.hidden = false;
  return sheet.firstElementChild as HTMLElement;
}
// Level-up news waits until the sheet that's open now is closed.
const news: (() => void)[] = [];
function closeSheet(): void {
  sheet.hidden = true;
  sheet.innerHTML = '';
  const next = news.shift();
  if (next) setTimeout(next, 0);
}

function celebrate(title: string, lines: string[], then?: () => void): void {
  const el = openSheet(`
    <h2>${esc(title)}</h2>
    ${lines.map((l) => `<p>${esc(l)}</p>`).join('')}
    <button class="primary" data-ok>Yay!</button>`);
  el.querySelector('[data-ok]')!.addEventListener('click', () => {
    closeSheet();
    then?.();
  });
}

/** Gives XP and shows what levelling up brought. */
function reward(xp: number, coins: number, why: string): string {
  const m = save.monster!;
  const beforeStage = stage(m.level);
  const ups = gainXp(m, xp);
  save.coins += coins;
  persist();
  syncCard();
  const parts = [`+${Math.round(xp)} XP`];
  if (coins) parts.push(`+${coins} 🪙`);
  const line = `${why} ${parts.join(' ')}`;
  if (ups) {
    sfx.level();
    const lines = [`${m.name} is now level ${m.level}!`];
    const st = stage(m.level);
    if (st !== beforeStage) lines.push(`It grew into a ${STAGE_NAMES[st]}! Look how big it is.`);
    if (m.level >= BATTLE_LEVEL && m.level - ups < BATTLE_LEVEL) lines.push('It can battle now! Try a wild battle, or battle your friends.');
    if (m.level >= BIG_MOVE_LEVEL && m.level - ups < BIG_MOVE_LEVEL) lines.push('New move: Mega Stomp 💥');
    if (m.level >= DOUBLE_LEVEL && m.level - ups < DOUBLE_LEVEL) lines.push('New move: Double Whack 💫');
    if (m.level >= SLURP_LEVEL && m.level - ups < SLURP_LEVEL) lines.push('New move: Big Slurp 🥤');
    news.push(() => celebrate('Level up! ⭐', lines, () => screen.refresh?.()));
  }
  return line;
}

// ---------------------------------------------------------------------------
// Friends park (online)
// ---------------------------------------------------------------------------
interface Net {
  session: Session;
  me: number;
  players: PlayerInfo[];
  battle: BattleView | null;
}
let net: Net | null = null;
let pendingJoin = cleanCode(new URLSearchParams(location.search).get('join') ?? '');

let cardTimer: ReturnType<typeof setTimeout> | null = null;
function syncCard(): void {
  if (!net || !save.monster || cardTimer) return;
  cardTimer = setTimeout(() => {
    cardTimer = null;
    if (net && save.monster) net.session.send({ t: 'card', card: toCard(save.monster) });
  }, 300);
}

function attach(session: Session): void {
  const n: Net = { session, me: 0, players: [], battle: null };
  net = n;
  session.onMessage((m) => onNet(n, m));
  session.onClose(() => {
    if (net !== n) return;
    net = null;
    toast(session.host ? 'You closed the park.' : 'The park closed. Your friend left or lost the connection.');
    if (screen.name === 'battle-online') go(homeScreen);
    else screen.refresh?.();
  });
  session.send({ t: 'hello', card: toCard(save.monster!) });
}

function leavePark(): void {
  const n = net;
  if (!n) return;
  n.session.close();
  net = null;
}

function playerName(id: number): string {
  const p = net?.players.find((x) => x.id === id);
  return p ? `${p.card.name} (P${id})` : `P${id}`;
}

function onNet(n: Net, m: ToPlayer): void {
  if (net !== n) return;
  if (m.t === 'welcome') {
    n.me = m.you;
  } else if (m.t === 'full') {
    toast(`That park is full (${MAX_PLAYERS} players).`);
    leavePark();
    screen.refresh?.();
  } else if (m.t === 'roster') {
    const before = new Set(n.players.map((p) => p.id));
    n.players = m.players;
    for (const p of m.players) if (before.size && !before.has(p.id) && p.id !== n.me) toast(`${p.card.name} joined the park!`);
    screen.refresh?.();
  } else if (m.t === 'invite') {
    showInvite(n, m.from);
  } else if (m.t === 'declined') {
    toast(m.why);
    screen.refresh?.();
  } else if (m.t === 'battle') {
    const first = !n.battle || n.battle.id !== m.view.id;
    n.battle = m.view;
    if (first || screen.name !== 'battle-online') {
      closeSheet();
      go(() => battleScreen(onlineBattle(n)));
    }
    battleViews.forEach((cb) => cb(m.view));
  }
}

function showInvite(n: Net, from: number): void {
  const m = save.monster;
  const busy = screen.name.startsWith('battle');
  if (!m || busy || cantBattle(m)) {
    n.session.send({ t: 'reply', from, yes: false });
    return;
  }
  sfx.good();
  const el = openSheet(`
    <h2>⚔️ Battle?</h2>
    <p><b>${esc(playerName(from))}</b> wants to battle ${esc(m.name)}!</p>
    <div class="row"><button class="primary" data-yes>Let's go!</button><button data-no>Not now</button></div>`);
  let answered = false;
  const answer = (yes: boolean) => {
    if (answered) return;
    answered = true;
    n.session.send({ t: 'reply', from, yes });
    closeSheet();
  };
  el.querySelector('[data-yes]')!.addEventListener('click', () => answer(true));
  el.querySelector('[data-no]')!.addEventListener('click', () => answer(false));
  setTimeout(() => {
    if (!answered && sheet.contains(el)) {
      answered = true;
      closeSheet();
    }
  }, 19000);
}

// ---------------------------------------------------------------------------
// Egg screens
// ---------------------------------------------------------------------------
function eggsScreen(): Screen {
  const r = mulberry((Math.random() * 2 ** 32) >>> 0);
  const looks = ELEMENTS.map((e) => randomLook(e, r));
  app.innerHTML = `
    <div class="screen eggs">
      <h1 class="logo">Hatchlings</h1>
      <p class="lead">${save.hatched ? 'Pick a new egg.' : 'Pick an egg. Something is wiggling inside!'}</p>
      <div class="egg-grid">
        ${ELEMENTS.map(
          (e, i) => `
          <button class="egg-pick" data-i="${i}">
            <canvas></canvas>
            <span class="egg-hint">${esc(ELEMENT_INFO[e].egg)}</span>
          </button>`,
        ).join('')}
      </div>
      ${save.nest.length ? '<button data-keep>Back to my monsters</button>' : ''}
      <p class="fine">Hatch it, feed it, play with it and train it. At level ${BATTLE_LEVEL} it can battle wild monsters and your friends' monsters.</p>
    </div>`;
  app.querySelectorAll<HTMLButtonElement>('.egg-pick').forEach((b) =>
    b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      sfx.tap();
      save.egg = { element: ELEMENTS[i], look: looks[i], taps: 0 };
      persist();
      go(hatchScreen);
    }),
  );
  app.querySelector('[data-keep]')?.addEventListener('click', () => {
    save.coins += eggPrice(save.nest.length); // changed your mind: the egg goes back
    save.monster = save.nest.pop()!;
    persist();
    go(homeScreen);
  });
  const canvases = [...app.querySelectorAll<HTMLCanvasElement>('.egg-pick canvas')];
  return {
    name: 'eggs',
    frame: (t) => {
      canvases.forEach((c, i) => {
        const { ctx, w, h } = fitCanvas(c);
        const wob = Math.sin(t * 3 + i * 1.7) * 0.06 * (Math.sin(t * 0.9 + i) > 0.6 ? 1 : 0.2);
        drawEgg(ctx, w / 2, h * 0.92, Math.min(w, h) * 0.9, looks[i].hue, ELEMENTS[i], 0, wob);
      });
    },
  };
}

const TAPS_TO_HATCH = 14;

function hatchScreen(): Screen {
  const egg = save.egg!;
  app.innerHTML = `
    <div class="screen hatch">
      <p class="lead" id="msg">Tap the egg to keep it warm!</p>
      <canvas class="stage tappable"></canvas>
      <div class="bar"><i id="prog"></i></div>
    </div>`;
  const c = $<HTMLCanvasElement>('canvas');
  let shake = 0;
  let hatchedAt = 0;
  const born = newMonster(egg.element, egg.look, randomName(), Math.random);
  const prog = () => ($('#prog').style.width = `${(egg.taps / TAPS_TO_HATCH) * 100}%`);
  prog();
  c.addEventListener('pointerdown', () => {
    if (hatchedAt) return;
    egg.taps++;
    shake = 1;
    persist();
    prog();
    if (egg.taps >= TAPS_TO_HATCH) {
      hatchedAt = secs();
      sfx.hatch();
      $('#msg').textContent = 'It hatched!';
      setTimeout(() => go(() => nameScreen(born)), 1800);
    } else {
      sfx.crack();
      const left = TAPS_TO_HATCH - egg.taps;
      $('#msg').textContent = left < 4 ? 'Almost there!' : left < 9 ? 'It moved! Keep going!' : 'Tap the egg to keep it warm!';
    }
  });
  return {
    name: 'hatch',
    frame: (t) => {
      const { ctx, w, h } = fitCanvas(c);
      drawBackdrop(ctx, w, h, t);
      const size = Math.min(w, h) * 0.75;
      if (!hatchedAt) {
        shake *= 0.9;
        const wob = Math.sin(t * 30) * 0.15 * shake + Math.sin(t * 2) * 0.03 * (egg.taps / TAPS_TO_HATCH);
        drawEgg(ctx, w / 2, h * 0.86, size, egg.look.hue, egg.element, egg.taps / TAPS_TO_HATCH, wob);
      } else {
        const k = Math.min(1, (t - hatchedAt) / 0.6);
        // shell halves fly away, the baby pops up
        ctx.globalAlpha = 1 - k;
        drawEgg(ctx, w / 2 - k * w * 0.3, h * 0.86 + k * 40, size, egg.look.hue, egg.element, 1, -k);
        drawEgg(ctx, w / 2 + k * w * 0.3, h * 0.86 + k * 40, size, egg.look.hue, egg.element, 1, k);
        ctx.globalAlpha = 1;
        sparkles(ctx, w / 2, h * 0.55, t - hatchedAt, size);
        drawMonster(ctx, born.look, born.element, w / 2, h * 0.86, size * 1.1 * (0.6 + 0.4 * k), { t, stage: 0, mood: 'happy', squash: (1 - k) * 0.3 });
      }
    },
  };
}

function nameScreen(m: Monster): Screen {
  app.innerHTML = `
    <div class="screen name">
      <canvas class="stage small"></canvas>
      <h2>Say hi to your new ${esc(ELEMENT_INFO[m.element].name)} monster!</h2>
      <label class="lead" for="nm">What's its name?</label>
      <div class="row">
        <input id="nm" maxlength="12" autocomplete="off" value="${esc(m.name)}" />
        <button id="dice" aria-label="Random name">🎲</button>
      </div>
      <button class="primary big" id="ok">That's my monster!</button>
    </div>`;
  const c = $<HTMLCanvasElement>('canvas');
  const input = $<HTMLInputElement>('#nm');
  $('#dice').addEventListener('click', () => {
    sfx.tap();
    input.value = randomName();
  });
  $('#ok').addEventListener('click', () => {
    m.name = input.value.trim().slice(0, 12) || randomName();
    m.tick = now();
    save.monster = m;
    save.egg = null;
    save.hatched++;
    persist();
    sfx.hatch();
    go(homeScreen);
    if (pendingJoin) go(parkScreen);
  });
  return {
    name: 'name',
    frame: (t) => {
      const { ctx, w, h } = fitCanvas(c);
      drawBackdrop(ctx, w, h, t);
      drawMonster(ctx, m.look, m.element, w / 2, h * 0.9, Math.min(w, h) * 0.85, { t, stage: 0, mood: 'happy' });
    },
  };
}

// ---------------------------------------------------------------------------
// Scenery
// ---------------------------------------------------------------------------
function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, night = false, land?: Land): void {
  drawMeadow(ctx, w, h, t, night);
  if (!land) return;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = land.tint;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  weather(ctx, w, h, t, land.mood, 0, 0.6);
}

function drawMeadow(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, night = false): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, night ? '#2b2a5c' : '#8fd3ff');
  sky.addColorStop(1, night ? '#59509a' : '#dff4ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 3; i++) {
    const cx = ((t * 8 + i * 170) % (w + 160)) - 80;
    const cy = h * (0.12 + i * 0.08);
    if (night) {
      ctx.fillStyle = 'rgba(255,255,230,0.8)';
      ctx.beginPath();
      ctx.arc((i * 97 + 40) % w, h * (0.1 + i * 0.07), 1.6, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 22, cy - 8, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = night ? '#3d6b4a' : '#7cd36b';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.quadraticCurveTo(w * 0.3, h * 0.62, w * 0.6, h * 0.7);
  ctx.quadraticCurveTo(w * 0.85, h * 0.76, w, h * 0.68);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  ctx.fillStyle = night ? '#335c40' : '#5fbf55';
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
}

function sparkles(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, size: number): void {
  if (age > 1.5) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - age / 1.5);
  ctx.font = `${Math.round(size * 0.12)}px system-ui`;
  ctx.textAlign = 'center';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const d = age * size * 0.7;
    ctx.fillText(i % 2 ? '✨' : '⭐', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7);
  }
  ctx.restore();
}

function poseFor(m: Monster, t: number, extra: Partial<Pose> = {}): Pose {
  const md = mood(m);
  return { t, stage: stage(m.level), mood: md === 'ok' ? 'ok' : md, ...extra };
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------
interface Food {
  id: string;
  emoji: string;
  name: string;
  cost: number;
  hunger: number;
  joy: number;
  stat?: keyof Stats;
  says: string;
}
const FOODS: Food[] = [
  { id: 'berry', emoji: '🫐', name: 'Berries', cost: 0, hunger: 18, joy: 2, says: 'Free and yummy' },
  { id: 'pepper', emoji: '🌶️', name: 'Fire Pepper', cost: 8, hunger: 14, joy: 4, stat: 'atk', says: '+1 Power' },
  { id: 'nut', emoji: '🌰', name: 'Shell Nut', cost: 8, hunger: 14, joy: 4, stat: 'def', says: '+1 Shell' },
  { id: 'bean', emoji: '🫛', name: 'Zoom Bean', cost: 8, hunger: 14, joy: 4, stat: 'spd', says: '+1 Speed' },
  { id: 'cake', emoji: '🍰', name: 'Big Cake', cost: 15, hunger: 45, joy: 20, stat: 'hp', says: 'Very filling, +3 Health' },
];

function bars(m: Monster): string {
  const b = (label: string, v: number, cls: string) => `<div class="meter ${cls}"><span>${label}</span><div class="bar"><i style="width:${Math.round(v)}%"></i></div></div>`;
  return b('🍎 Full', m.hunger, m.hunger < 25 ? 'low' : '') + b('🎈 Happy', m.joy, m.joy < 25 ? 'low' : '') + b('⚡ Energy', m.energy, m.energy < 20 ? 'low' : '');
}

function homeScreen(): Screen {
  const m = save.monster!;
  tickCare(m);
  app.innerHTML = `
    <div class="screen home">
      <header class="top">
        <span class="coins" id="coins"></span>
        <span class="who" id="who"></span>
        <button class="icon-btn" id="menu" aria-label="Menu">⚙️</button>
      </header>
      <canvas class="stage tappable" id="stage"></canvas>
      <div class="xp"><div class="bar"><i id="xp"></i></div><span id="xpText"></span></div>
      <div id="bars" class="bars"></div>
      <div class="actions">
        <button data-act="feed">🍎<span>Feed</span></button>
        <button data-act="play">🎈<span>Play</span></button>
        <button data-act="train">💪<span>Train</span></button>
        <button data-act="nap">💤<span>Nap</span></button>
        <button data-act="battle" class="hot">⚔️<span>Battle</span></button>
        <button data-act="friends" class="hot">👥<span id="friendsLabel">Friends</span></button>
      </div>
    </div>`;
  const c = $<HTMLCanvasElement>('#stage');
  let jump = 0;
  let hearts: { x: number; y: number; at: number }[] = [];
  let food: { emoji: string; at: number } | null = null;
  let pets = 0;

  const refresh = () => {
    $('#coins').textContent = `🪙 ${save.coins}`;
    const st = stats(m);
    $('#who').innerHTML = `<b>${esc(m.name)}</b> <small>Lv ${m.level} ${ELEMENT_INFO[m.element].emoji} ${STAGE_NAMES[stage(m.level)]}</small>`;
    $('#who').title = `Health ${st.hp} · Power ${st.atk} · Shell ${st.def} · Speed ${st.spd}`;
    $('#xp').style.width = `${(m.xp / xpToNext(m.level)) * 100}%`;
    $('#xpText').textContent = `${m.xp}/${xpToNext(m.level)} XP`;
    $('#bars').innerHTML = bars(m);
    $('#friendsLabel').textContent = net ? `Park (${net.players.length})` : 'Friends';
    const locked = m.level < BATTLE_LEVEL;
    $('[data-act=battle]').classList.toggle('locked', locked);
    $('[data-act=battle] span').textContent = locked ? `Lv ${BATTLE_LEVEL}` : 'Battle';
  };
  refresh();

  c.addEventListener('pointerdown', (e) => {
    if (m.napUntil) {
      toast(`Shh, ${m.name} is napping.`);
      return;
    }
    const r = c.getBoundingClientRect();
    jump = 1;
    hearts.push({ x: e.clientX - r.left, y: e.clientY - r.top, at: secs() });
    sfx.tap();
    if (pets < 10) {
      pets++;
      m.joy = clamp(m.joy + 1.5);
      persist();
      refresh();
    }
  });

  const busy = (needEnergy: number): boolean => {
    if (m.napUntil) {
      toast(`${m.name} is napping. It wakes up soon.`);
      return true;
    }
    if (m.hunger < 10) {
      sfx.bad();
      toast(`${m.name} is too hungry. Feed it first!`);
      return true;
    }
    if (m.energy < needEnergy) {
      sfx.bad();
      toast(`${m.name} is too tired. Let it nap!`);
      return true;
    }
    return false;
  };

  const feed = () => {
    const el = openSheet(`
      <h2>Feed ${esc(m.name)}</h2>
      <p class="fine">You have 🪙 ${save.coins}. Treats make it stronger, up to +${bonusCap(m.level)} at this level.</p>
      <div class="foods">
        ${FOODS.map(
          (f) => `<button data-food="${f.id}" ${f.cost > save.coins ? 'disabled' : ''}>
            <span class="big-emoji">${f.emoji}</span><b>${f.name}</b><small>${f.says}</small><em>${f.cost ? `🪙 ${f.cost}` : 'Free'}</em></button>`,
        ).join('')}
      </div>
      <button data-close>Done</button>`);
    el.querySelector('[data-close]')!.addEventListener('click', closeSheet);
    el.querySelectorAll<HTMLButtonElement>('[data-food]').forEach((b) =>
      b.addEventListener('click', () => {
        const f = FOODS.find((x) => x.id === b.dataset.food)!;
        if (m.napUntil) return toast(`${m.name} is napping.`);
        if (m.hunger >= 96) {
          sfx.bad();
          return toast(`${m.name} is too full to eat!`);
        }
        if (f.cost > save.coins) return;
        save.coins -= f.cost;
        m.hunger = clamp(m.hunger + f.hunger);
        m.joy = clamp(m.joy + f.joy);
        let msg = `${m.name} ate the ${f.name.toLowerCase()}.`;
        if (f.stat) {
          const ok = addBonus(m, f.stat, f.stat === 'hp' ? 3 : 1);
          if (!ok) msg += ' It can\'t get any stronger from food until it levels up.';
        }
        msg = reward(2, 0, msg);
        sfx.eat();
        food = { emoji: f.emoji, at: secs() };
        toast(msg);
        closeSheet();
        refresh();
      }),
    );
  };

  app.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.tap();
      const act = b.dataset.act;
      if (act === 'feed') feed();
      else if (act === 'play') {
        if (!busy(8)) go(playScreen);
      } else if (act === 'train') {
        if (!busy(15)) trainPick();
      } else if (act === 'nap') {
        if (m.napUntil) return toast(`${m.name} is already napping.`);
        if (m.energy >= 95) return toast(`${m.name} isn't sleepy.`);
        m.napUntil = now() + NAP_MS;
        persist();
        syncCard();
        refresh();
      } else if (act === 'battle') {
        const why = cantBattle(m);
        if (why) {
          sfx.bad();
          return toast(why);
        }
        battlePick();
      } else if (act === 'friends') go(parkScreen);
    }),
  );
  $('#menu').addEventListener('click', menu);

  return {
    name: 'home',
    refresh,
    frame: (t) => {
      const { ctx, w, h } = fitCanvas(c);
      const md = mood(m);
      drawBackdrop(ctx, w, h, t, md === 'sleep');
      jump *= 0.88;
      const size = Math.min(w * 0.72, h * 0.76);
      const chewing = food && t - food.at < 1;
      drawMonster(ctx, m.look, m.element, w / 2, h * 0.92, size, poseFor(m, t, { squash: jump * 0.25, mood: chewing ? 'attack' : md === 'ok' && jump > 0.3 ? 'happy' : md }));
      if (food) {
        const k = (t - food.at) / 0.5;
        if (k < 1) {
          ctx.font = `${Math.round(size * 0.18)}px system-ui`;
          ctx.textAlign = 'center';
          ctx.fillText(food.emoji, w / 2 + size * 0.07, h * 0.1 + k * h * 0.45);
        } else if (k > 3) food = null;
      }
      hearts = hearts.filter((p) => t - p.at < 1);
      ctx.font = '24px system-ui';
      ctx.textAlign = 'center';
      for (const p of hearts) {
        ctx.globalAlpha = 1 - (t - p.at);
        ctx.fillText('💗', p.x, p.y - (t - p.at) * 60);
      }
      ctx.globalAlpha = 1;
      // a thought bubble says what it needs
      const need = md === 'sleep' ? `💤 ${Math.round(napProgress(m) * 100)}%` : md === 'hungry' ? '🍎?' : md === 'tired' ? '😴' : md === 'sad' ? '🎈?' : '';
      if (need) {
        const bx = w / 2 + size * 0.32;
        const by = h * 0.22;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.ellipse(bx, by, 38, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx - 26, by + 26, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#333';
        ctx.font = '18px system-ui';
        ctx.textBaseline = 'middle';
        ctx.fillText(need, bx, by + 1);
        ctx.textBaseline = 'alphabetic';
      }
    },
  };
}

/** Wild battles are quick practice; the adventure is the long way to Dragon Castle. */
function battlePick(): void {
  const n = save.quest;
  const all = n >= QUESTS;
  const land = LANDS[Math.min(LANDS.length - 1, Math.floor(n / FIGHTS))];
  const el = openSheet(`
    <h2>⚔️ Battle</h2>
    <button class="primary big" data-adv>🗺️ Adventure</button>
    <p class="fine">${all ? 'You beat every land! Battle any of them again.' : `${land.emoji} ${land.name}, battle ${(n % FIGHTS) + 1} of ${FIGHTS}`}</p>
    <button data-wild>🌿 Wild monster near level ${save.monster!.level}</button>
    <button data-close>Back</button>`);
  el.querySelector('[data-adv]')!.addEventListener('click', () => go(mapScreen));
  el.querySelector('[data-wild]')!.addEventListener('click', () => go(() => battleScreen(soloBattle())));
  el.querySelector('[data-close]')!.addEventListener('click', closeSheet);
}

// ---------------------------------------------------------------------------
// The adventure map
// ---------------------------------------------------------------------------
function mapScreen(): Screen {
  const m = save.monster!;
  app.innerHTML = `
    <div class="screen map">
      <header class="top"><button class="ghost small" id="back">← Home</button><span>🗺️ Adventure</span><span>${Math.min(save.quest, QUESTS)}/${QUESTS}</span></header>
      <div class="lands">
        ${LANDS.map((land, i) => {
          const open = save.quest >= i * FIGHTS;
          const won = Math.max(0, Math.min(FIGHTS, save.quest - i * FIGHTS));
          return `<section class="land ${open ? '' : 'shut'} ${won === FIGHTS ? 'won' : ''}">
            <h3>${open ? `${land.emoji} ${land.name}` : '🔒 ???'} ${won === FIGHTS ? '🏆' : ''}</h3>
            <div class="fights">${Array.from({ length: FIGHTS }, (_, k) => {
              const n = i * FIGHTS + k;
              const label = isBoss(n) ? '👑' : k + 1;
              return `<button data-n="${n}" class="${n < save.quest ? 'done' : n === save.quest ? 'next' : ''}" ${n > save.quest ? 'disabled' : ''}>${label}<small>Lv ${questLevel(n)}</small></button>`;
            }).join('')}</div>
          </section>`;
        }).join('')}
      </div>
    </div>`;
  $('#back').addEventListener('click', () => go(homeScreen));
  app.querySelectorAll<HTMLButtonElement>('[data-n]').forEach((b) =>
    b.addEventListener('click', () => {
      const n = Number(b.dataset.n);
      const foe = questMonster(n);
      const st = stats(foe);
      const land = landOf(n);
      sfx.tap();
      const el = openSheet(`
        <h2>${isBoss(n) ? '👑 ' : ''}${esc(foe.name)}</h2>
        <canvas class="foe"></canvas>
        <p>Level ${foe.level} ${ELEMENT_INFO[foe.element].emoji} ${ELEMENT_INFO[foe.element].name}${isBoss(n) ? `, the boss of ${land.name}` : ''}</p>
        <div class="statgrid">
          <span>❤️ Health <b>${st.hp}</b></span><span>👊 Power <b>${st.atk}</b></span>
          <span>🛡️ Shell <b>${st.def}</b></span><span>💨 Speed <b>${st.spd}</b></span>
        </div>
        <p class="fine">Win 🪙 ${questCoins(n, n >= save.quest)}</p>
        <div class="row"><button class="primary" data-go>Battle!</button><button data-close>Back</button></div>`);
      const { ctx, w, h } = fitCanvas(el.querySelector<HTMLCanvasElement>('.foe')!);
      drawBackdrop(ctx, w, h, 1, false, land);
      drawMonster(ctx, foe.look, foe.element, w / 2, h * 0.95, Math.min(w, h) * 0.95, { t: 1, stage: stage(foe.level), mood: 'attack' });
      el.querySelector('[data-close]')!.addEventListener('click', closeSheet);
      el.querySelector('[data-go]')!.addEventListener('click', () => {
        const why = cantBattle(m);
        if (why) {
          sfx.bad();
          return toast(why);
        }
        go(() => battleScreen(soloBattle(n)));
      });
    }),
  );
  app.querySelector('.fights .next')?.scrollIntoView({ block: 'center' });
  return { name: 'map' };
}

// ---------------------------------------------------------------------------
// The nest: every monster you look after
// ---------------------------------------------------------------------------
function nestSheet(): void {
  const m = save.monster!;
  const all = [m, ...save.nest];
  const cost = eggPrice(all.length);
  const el = openSheet(`
    <h2>🥚 My monsters</h2>
    <div class="foods nest">
      ${all
        .map((x, i) => `<button data-i="${i}" class="${i ? '' : 'on'}"><canvas></canvas><b>${esc(x.name)}</b><small>Lv ${x.level} ${ELEMENT_INFO[x.element].emoji}</small><em>${i ? 'Pick' : 'With you'}</em></button>`)
        .join('')}
    </div>
    ${all.length < MAX_MONSTERS ? `<button class="primary" data-new ${save.coins < cost ? 'disabled' : ''}>🥚 Another egg 🪙 ${cost}</button>` : '<p class="fine">Your nest is full!</p>'}
    <button data-close>Back</button>`);
  all.forEach((x, i) => {
    const { ctx, w, h } = fitCanvas(el.querySelectorAll('canvas')[i]);
    drawMonster(ctx, x.look, x.element, w / 2, h * 0.96, Math.min(w, h) * 0.95, { t: 1, stage: stage(x.level), mood: mood(x) });
  });
  el.querySelector('[data-close]')!.addEventListener('click', closeSheet);
  el.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) =>
    b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      if (!i) return closeSheet();
      save.nest[i - 1] = m;
      save.monster = all[i];
      persist();
      syncCard();
      sfx.good();
      go(homeScreen);
    }),
  );
  el.querySelector('[data-new]')?.addEventListener('click', () => {
    if (save.coins < cost) return;
    leavePark();
    save.coins -= cost;
    save.nest.push(m);
    save.monster = null;
    persist();
    go(eggsScreen);
  });
}

function menu(): void {
  const m = save.monster!;
  const st = stats(m);
  const el = openSheet(`
    <h2>${esc(m.name)}</h2>
    <p class="fine">${ELEMENT_INFO[m.element].emoji} ${ELEMENT_INFO[m.element].name} · Level ${m.level} ${STAGE_NAMES[stage(m.level)]} · ${m.wins} wins, ${m.losses} losses</p>
    <div class="statgrid">
      <span>❤️ Health <b>${st.hp}</b></span><span>👊 Power <b>${st.atk}</b></span>
      <span>🛡️ Shell <b>${st.def}</b></span><span>💨 Speed <b>${st.spd}</b></span>
    </div>
    <p class="fine">${ELEMENT_INFO[m.element].emoji} is strong against ${ELEMENT_INFO[ELEMENT_INFO[m.element].beats].emoji} ${ELEMENT_INFO[ELEMENT_INFO[m.element].beats].name}.
    The circle goes 🔥 → 🌿 → ⚡ → 💧 → 🔥.</p>
    <div class="row">
      <button data-mute>${isMuted() ? '🔇 Sound off' : '🔊 Sound on'}</button>
      <button data-rename>✏️ Rename</button>
    </div>
    <button data-nest class="primary">🥚 My monsters (${save.nest.length + 1})</button>
    ${save.nest.length ? `<button data-egg class="danger">👋 Say bye to ${esc(m.name)}</button>` : ''}
    <button data-close>Close</button>`);
  el.querySelector('[data-close]')!.addEventListener('click', closeSheet);
  el.querySelector('[data-mute]')!.addEventListener('click', (e) => {
    setMuted(!isMuted());
    (e.currentTarget as HTMLElement).textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on';
  });
  el.querySelector('[data-rename]')!.addEventListener('click', () => {
    const box = openSheet(`
      <h2>New name</h2>
      <div class="row"><input id="rn" maxlength="12" autocomplete="off" value="${esc(m.name)}" /><button data-dice aria-label="Random name">🎲</button></div>
      <button class="primary" data-ok>Save</button>`);
    const input = box.querySelector<HTMLInputElement>('#rn')!;
    box.querySelector('[data-dice]')!.addEventListener('click', () => (input.value = randomName()));
    box.querySelector('[data-ok]')!.addEventListener('click', () => {
      if (input.value.trim()) m.name = input.value.trim().slice(0, 12);
      persist();
      syncCard();
      closeSheet();
      screen.refresh?.();
    });
  });
  el.querySelector('[data-nest]')!.addEventListener('click', nestSheet);
  let armed = false;
  el.querySelector('[data-egg]')?.addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (!armed) {
      armed = true;
      b.textContent = `Tap again to say bye to ${m.name}`;
      return;
    }
    leavePark();
    save.monster = save.nest.pop()!;
    persist();
    go(homeScreen);
  });
}

// ---------------------------------------------------------------------------
// Play: pop the floating treats
// ---------------------------------------------------------------------------
function playScreen(): Screen {
  const m = save.monster!;
  m.energy = clamp(m.energy - 8);
  persist();
  app.innerHTML = `
    <div class="screen play">
      <header class="top"><span>🎈 Pop the bubbles!</span><span id="score">0</span><span id="time">20</span></header>
      <canvas class="stage tall tappable"></canvas>
    </div>`;
  const c = $<HTMLCanvasElement>('canvas');
  const start = secs();
  const LEN = 20;
  let score = 0;
  let done = false;
  let spawn = 0;
  let pops: { x: number; y: number; at: number }[] = [];
  const bubbles: { x: number; y: number; r: number; vy: number; emoji: string; gold: boolean }[] = [];
  let W = 300;
  let H = 400;
  c.addEventListener('pointerdown', (e) => {
    if (done) return;
    const rect = c.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (Math.hypot(b.x - x, b.y - y) < b.r + 12) {
        bubbles.splice(i, 1);
        score += b.gold ? 3 : 1;
        pops.push({ x: b.x, y: b.y, at: secs() });
        sfx.pop();
        $('#score').textContent = `⭐ ${score}`;
        return;
      }
    }
  });
  const finish = () => {
    done = true;
    m.joy = clamp(m.joy + 10 + score * 1.5);
    m.hunger = clamp(m.hunger - 4);
    const line = reward(4 + score, Math.floor(score / 3), `You popped ${score}! ${m.name} had fun.`);
    sfx.win();
    const el = openSheet(`<h2>Time's up!</h2><p>${esc(line)}</p><div class="row"><button class="primary" data-again>Again</button><button data-home>Home</button></div>`);
    el.querySelector('[data-again]')!.addEventListener('click', () => {
      closeSheet();
      if (m.energy < 8) {
        toast(`${m.name} is too tired. Let it nap!`);
        go(homeScreen);
      } else go(playScreen);
    });
    el.querySelector('[data-home]')!.addEventListener('click', () => go(homeScreen));
  };
  const treats = ['🫐', '🍓', '⭐', '🍬', '🍪', '🍉'];
  return {
    name: 'play',
    frame: (t) => {
      const { ctx, w, h } = fitCanvas(c);
      W = w;
      H = h;
      drawBackdrop(ctx, w, h, t);
      const left = Math.max(0, LEN - (t - start));
      if (!done) {
        $('#time').textContent = `⏱ ${Math.ceil(left)}`;
        spawn -= 1 / 60;
        if (spawn <= 0) {
          spawn = 0.45 - Math.min(0.25, (t - start) * 0.012);
          const gold = Math.random() < 0.1;
          bubbles.push({ x: 30 + Math.random() * (W - 60), y: H + 30, r: gold ? 22 : 28, vy: 60 + Math.random() * 60 + (t - start) * 3, emoji: gold ? '🌟' : treats[Math.floor(Math.random() * treats.length)], gold });
        }
        if (left <= 0) finish();
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.vy / 60;
        b.x += Math.sin(t * 2 + i) * 0.4;
        if (b.y < -40) bubbles.splice(i, 1);
      }
      // monster watches and bounces
      drawMonster(ctx, m.look, m.element, w / 2, h * 0.97, Math.min(w, h) * 0.45, { t, stage: stage(m.level), mood: 'happy' });
      for (const b of bubbles) {
        ctx.fillStyle = b.gold ? 'rgba(255,230,120,0.55)' : 'rgba(255,255,255,0.45)';
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = `${Math.round(b.r)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.emoji, b.x, b.y + 1);
      }
      pops = pops.filter((p) => t - p.at < 0.5);
      for (const p of pops) {
        const k = (t - p.at) / 0.5;
        ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 20 + k * 30, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.textBaseline = 'alphabetic';
    },
  };
}

// ---------------------------------------------------------------------------
// Train: tap when the marker is in the green
// ---------------------------------------------------------------------------
const TRAIN: { stat: keyof Stats; emoji: string; name: string; what: string }[] = [
  { stat: 'atk', emoji: '👊', name: 'Power', what: 'Punch the log' },
  { stat: 'def', emoji: '🛡️', name: 'Shell', what: 'Block the rocks' },
  { stat: 'spd', emoji: '💨', name: 'Speed', what: 'Dash the track' },
  { stat: 'hp', emoji: '❤️', name: 'Health', what: 'Jump rope' },
];

function trainPick(): void {
  const m = save.monster!;
  const st = stats(m);
  const el = openSheet(`
    <h2>Train ${esc(m.name)}</h2>
    <p class="fine">Tap when the marker is in the green zone. 5 tries.</p>
    <div class="foods">
      ${TRAIN.map((x) => `<button data-stat="${x.stat}"><span class="big-emoji">${x.emoji}</span><b>${x.name}</b><small>${x.what}</small><em>now ${st[x.stat]}</em></button>`).join('')}
    </div>
    <button data-close>Back</button>`);
  el.querySelector('[data-close]')!.addEventListener('click', closeSheet);
  el.querySelectorAll<HTMLButtonElement>('[data-stat]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.tap();
      const pick = TRAIN.find((x) => x.stat === b.dataset.stat)!;
      go(() => trainScreen(pick));
    }),
  );
}

function trainScreen(kind: (typeof TRAIN)[number]): Screen {
  const m = save.monster!;
  m.energy = clamp(m.energy - 15);
  m.hunger = clamp(m.hunger - 6);
  persist();
  app.innerHTML = `
    <div class="screen train">
      <header class="top"><span>${kind.emoji} ${kind.name} training</span><span id="tries"></span></header>
      <canvas class="stage tappable"></canvas>
      <div class="timing" id="timing"><div class="zone" id="zone"></div><div class="marker" id="marker"></div></div>
      <button class="primary big" id="go">TAP!</button>
    </div>`;
  const c = $<HTMLCanvasElement>('canvas');
  const ROUNDS = 5;
  let round = 0;
  let hits = 0;
  let pos = 0;
  let dir = 1;
  let flash: { good: boolean; at: number } | null = null;
  let paused = 0;
  const zoneW = () => 30 - round * 4; // percent
  const setZone = () => {
    const zw = zoneW();
    $('#zone').style.left = `${50 - zw / 2}%`;
    $('#zone').style.width = `${zw}%`;
    $('#tries').textContent = `${'🟢'.repeat(hits)}${'⚪'.repeat(round - hits)}${'▫️'.repeat(ROUNDS - round)}`;
  };
  setZone();
  const tap = () => {
    if (round >= ROUNDS || paused > secs()) return;
    const zw = zoneW();
    const good = Math.abs(pos - 50) <= zw / 2;
    if (good) {
      hits++;
      sfx.good();
    } else sfx.bad();
    flash = { good, at: secs() };
    round++;
    paused = secs() + 0.5;
    setZone();
    if (round >= ROUNDS) setTimeout(finish, 700);
  };
  $('#go').addEventListener('pointerdown', tap);
  c.addEventListener('pointerdown', tap);
  const finish = () => {
    const gain = hits >= 4 ? 2 : hits >= 2 ? 1 : 0;
    let msg = `${hits} of ${ROUNDS}!`;
    if (gain) {
      const ok = addBonus(m, kind.stat, kind.stat === 'hp' ? gain * 3 : gain);
      msg += ok ? ` ${kind.name} went up!` : ` ${m.name} is as strong as it can get at this level. Level up to train more.`;
    } else msg += ' Keep practicing!';
    const line = reward(5 + hits * 3, 0, msg);
    m.joy = clamp(m.joy + 3);
    persist();
    syncCard();
    const el = openSheet(`<h2>Training done</h2><p>${esc(line)}</p><button class="primary" data-home>Home</button>`);
    el.querySelector('[data-home]')!.addEventListener('click', () => go(homeScreen));
  };
  return {
    name: 'train',
    frame: (t) => {
      if (round < ROUNDS && paused < secs()) {
        pos += dir * (1.4 + round * 0.35);
        if (pos > 100) (pos = 100), (dir = -1);
        if (pos < 0) (pos = 0), (dir = 1);
      }
      $('#marker').style.left = `${pos}%`;
      const { ctx, w, h } = fitCanvas(c);
      drawBackdrop(ctx, w, h, t);
      const fresh = flash && t - flash.at < 0.6;
      drawMonster(ctx, m.look, m.element, w / 2, h * 0.92, Math.min(w, h) * 0.72, {
        t,
        stage: stage(m.level),
        mood: fresh ? (flash!.good ? 'attack' : 'hurt') : 'ok',
        squash: fresh && flash!.good ? 0.15 : 0,
      });
      if (fresh) {
        ctx.font = '42px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(flash!.good ? '💥' : '💨', w * 0.78, h * 0.4 - (t - flash!.at) * 40);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Battles (solo against wild monsters, or against a friend in the park)
// ---------------------------------------------------------------------------
interface BattleCtl {
  online: boolean;
  start: BattleView;
  pick(m: MoveId): void;
  run?(): void;
  land?: Land;
  again?(): void; // where to go after, if not home
  onView(cb: (v: BattleView) => void): void;
  done(v: BattleView): string; // gives rewards, returns what you got
}

const battleViews = new Set<(v: BattleView) => void>();

/** A battle on this device: a wild monster, or adventure battle `quest`. */
function soloBattle(quest?: number): BattleCtl {
  const m = save.monster!;
  m.energy = clamp(m.energy - 12);
  m.hunger = clamp(m.hunger - 5);
  persist();
  const r = Math.random;
  const wild = quest === undefined ? wildMonster(m.level, r) : questMonster(quest);
  const fs: Record<Side, Fighter> = { a: fighterFromCard(toCard(m)), b: fighterFromCard(toCard(wild)) };
  let turn = 1;
  const view = (events: TurnEvent[]): BattleView => ({
    id: 0,
    side: 'a',
    fighters: structuredClone(fs),
    turn,
    events,
    picked: false,
    secondsLeft: 0,
    winner: winner(fs),
  });
  let cb: ((v: BattleView) => void) | null = null;
  return {
    online: false,
    land: quest === undefined ? undefined : landOf(quest),
    again: quest === undefined ? undefined : () => go(mapScreen),
    start: view([]),
    onView: (f) => (cb = f),
    pick: (move) => {
      const events = playTurn(fs, { a: move, b: aiMove(fs.b, fs.a, r) }, r);
      turn++;
      cb?.(view(events));
    },
    run: () => {
      toast(`${m.name} ran home.`);
      go(homeScreen);
    },
    done: (v) => {
      const won = v.winner === 'a';
      won ? m.wins++ : m.losses++;
      const foe = v.fighters.b;
      if (won && quest !== undefined) {
        const first = quest >= save.quest;
        if (first) save.quest = quest + 1;
        if (first && isBoss(quest)) {
          const next = LANDS[Math.floor(quest / FIGHTS) + 1];
          news.push(() =>
            celebrate(`🏆 ${landOf(quest).name} is yours!`, [`${m.name} beat ${foe.name}!`, next ? `The way to ${next.emoji} ${next.name} is open.` : 'You beat every land. What an adventure!'], () => screen.refresh?.()),
          );
        }
        return reward((isBoss(quest) ? 40 : 22) + foe.level * 5, questCoins(quest, first), 'You won!');
      }
      return won ? reward(18 + foe.level * 4, 8 + foe.level * 2, 'You won!') : reward(6, 2, 'Good try!');
    },
  };
}

function onlineBattle(n: Net): BattleCtl {
  const start = n.battle!;
  return {
    online: true,
    start,
    onView: (f) => {
      battleViews.clear();
      battleViews.add((v) => v.id === start.id && f(v));
    },
    pick: (move) => n.session.send({ t: 'move', move }),
    done: (v) => {
      const m = save.monster!;
      m.energy = clamp(m.energy - 12);
      m.hunger = clamp(m.hunger - 5);
      const won = v.winner === v.side;
      won ? m.wins++ : m.losses++;
      const foe = v.fighters[v.side === 'a' ? 'b' : 'a'];
      if (v.forfeit) return reward(15, 8, `${foe.name}'s player left, so you win!`);
      return won ? reward(25 + foe.level * 4, 15, 'You won!') : reward(10, 5, 'Good try!');
    },
  };
}

function battleScreen(ctl: BattleCtl): Screen {
  const me = ctl.start.side;
  const them: Side = me === 'a' ? 'b' : 'a';
  let view = ctl.start;
  const shown = { a: view.fighters.a.hp, b: view.fighters.b.hp };
  const hpShown = { a: shown.a, b: shown.b };
  const queue: TurnEvent[] = [];
  let anim: { e: TurnEvent; at: number } | null = null;
  let floaters: { side: Side; text: string; at: number; color: string }[] = [];
  let ended = false;
  let deadline = performance.now() + view.secondsLeft * 1000;

  app.innerHTML = `
    <div class="screen battle">
      <div class="hud">
        <div class="hp-card" id="hp-them"></div>
        <div class="hp-card mine" id="hp-me"></div>
      </div>
      <canvas class="stage" id="arena"></canvas>
      <p class="log" id="log"></p>
      <div class="moves" id="moves"></div>
      <div class="battle-foot"><span id="timer"></span>${ctl.run ? '<button id="run" class="ghost small">🏃 Run home</button>' : ''}</div>
    </div>`;
  const c = $<HTMLCanvasElement>('#arena');
  const log = (s: string) => ($('#log').textContent = s);

  const hpCard = (side: Side) => {
    const f = view.fighters[side];
    const pct = (hpShown[side] / f.maxHp) * 100;
    return `<b>${esc(f.name)}</b> <small>Lv ${f.level} ${ELEMENT_INFO[f.element].emoji}${side === me ? ' (you)' : ''}</small>
      <div class="bar hp ${pct < 25 ? 'low' : pct < 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></div>
      <small>${Math.ceil(hpShown[side])}/${f.maxHp}</small>`;
  };
  const drawHud = () => {
    $('#hp-me').innerHTML = hpCard(me);
    $('#hp-them').innerHTML = hpCard(them);
  };

  const renderMoves = () => {
    const f = view.fighters[me];
    const box = $('#moves');
    const busy = !!anim || queue.length > 0;
    if (ended || view.winner) {
      box.innerHTML = '';
      return;
    }
    if (view.picked) {
      box.innerHTML = `<p class="fine">Waiting for ${esc(view.fighters[them].name)}'s player to pick...</p>`;
      return;
    }
    box.innerHTML = ALL_MOVES.map((id) => {
      const info = moveInfo(f, id);
      const ok = canUse(f, id);
      const why = id === 'double' && !ok ? `Lv ${DOUBLE_LEVEL}` : id === 'slurp' && f.level < SLURP_LEVEL ? `Lv ${SLURP_LEVEL}` : id === 'big' && !ok ? `Lv ${BIG_MOVE_LEVEL}` : (id === 'special' || (id === 'slurp' && f.level >= SLURP_LEVEL)) && !ok ? `Resting ${f.cooldown}` : id === 'snack' && !ok ? 'Eaten' : info.hint;
      return `<button data-move="${id}" ${!ok || busy ? 'disabled' : ''} class="${id === 'special' ? 'el-' + f.element : ''}">
        <span>${info.emoji} ${esc(info.name)}</span><small>${esc(why)}</small></button>`;
    }).join('');
    box.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.tap();
        box.querySelectorAll('button').forEach((x) => ((x as HTMLButtonElement).disabled = true));
        if (ctl.online) {
          view = { ...view, picked: true };
          renderMoves();
        }
        ctl.pick(b.dataset.move as MoveId);
      }),
    );
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    renderMoves();
    const won = view.winner === me;
    won ? sfx.win() : sfx.lose();
    const line = ctl.done(view);
    const title = won ? '🏆 You won!' : '😵 Out of puff';
    setTimeout(() => {
      const el = openSheet(`<h2>${title}</h2><p>${esc(line)}</p><button class="primary" data-ok>${ctl.online ? 'Back to the park' : ctl.again ? 'Back to the map' : 'Home'}</button>`);
      el.querySelector('[data-ok]')!.addEventListener('click', () => (ctl.again ? ctl.again() : go(ctl.online && net ? parkScreen : homeScreen)));
    }, 400);
  };

  const apply = (v: BattleView) => {
    view = v;
    deadline = performance.now() + v.secondsLeft * 1000;
    queue.push(...v.events);
    if (!v.events.length) {
      hpShown.a = v.fighters.a.hp;
      hpShown.b = v.fighters.b.hp;
      shown.a = v.fighters.a.hp;
      shown.b = v.fighters.b.hp;
      drawHud();
      if (v.forfeit) log(`${v.fighters[them].name}'s player left the park.`);
      if (v.winner) finish();
    }
    renderMoves();
  };
  ctl.onView(apply);
  if (ctl.run) $('#run').addEventListener('click', () => ctl.run!());

  drawHud();
  log(`${view.fighters[them].name} wants to battle! Pick a move.`);
  renderMoves();

  const EVENT_MS = 0.9;
  return {
    name: ctl.online ? 'battle-online' : 'battle',
    leave: () => battleViews.clear(),
    frame: (t) => {
      // play queued events one at a time
      if (!anim && queue.length) {
        const e = queue.shift()!;
        anim = { e, at: t };
        log(e.text);
        renderMoves();
        if (e.miss) sfx.miss();
        else if (e.heal !== undefined && !e.dmg) sfx.heal();
        else if (e.dmg) (e.crit || e.move === 'big' ? sfx.bigHit : sfx.hit)();
      }
      if (anim) {
        const k = (t - anim.at) / EVENT_MS;
        if (k > 0.3 && (shown.a !== anim.e.aHp || shown.b !== anim.e.bHp)) {
          const target: Side = anim.e.by === 'a' ? 'b' : 'a';
          if (anim.e.dmg) floaters.push({ side: target, text: `-${anim.e.dmg}`, at: t, color: anim.e.crit ? '#ffcf33' : '#ff5a5a' });
          if (anim.e.heal) floaters.push({ side: anim.e.by, text: `+${anim.e.heal}`, at: t, color: '#4fd16b' });
          shown.a = anim.e.aHp;
          shown.b = anim.e.bHp;
        }
        if (k >= 1) {
          anim = null;
          if (!queue.length) {
            renderMoves();
            if (view.winner) finish();
          }
        }
      }
      // ease the HP bars
      let moved = false;
      for (const s of ['a', 'b'] as Side[]) {
        if (Math.abs(hpShown[s] - shown[s]) > 0.3) {
          hpShown[s] += (shown[s] - hpShown[s]) * 0.15;
          moved = true;
        } else if (hpShown[s] !== shown[s]) {
          hpShown[s] = shown[s];
          moved = true;
        }
      }
      if (moved) drawHud();
      if (ctl.online && !view.winner && !ended) {
        const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
        $('#timer').textContent = `⏱ ${left}s`;
      } else $('#timer').textContent = '';

      const { ctx, w, h } = fitCanvas(c);
      drawBackdrop(ctx, w, h, t, false, ctl.land);
      const size = Math.min(w * 0.5, h * 0.95);
      const pos: Record<Side, { x: number; y: number; face: 1 | -1 }> = {
        [me]: { x: w * 0.27, y: h * 0.93, face: 1 },
        [them]: { x: w * 0.73, y: h * 0.8, face: -1 },
      } as Record<Side, { x: number; y: number; face: 1 | -1 }>;
      for (const s of [them, me]) {
        const f = view.fighters[s];
        let dx = 0;
        let md: Pose['mood'] = hpShown[s] <= 0 ? 'hurt' : hpShown[s] < f.maxHp * 0.25 ? 'tired' : 'ok';
        let squash = 0;
        if (anim) {
          const k = (t - anim.at) / EVENT_MS;
          const attacking = anim.e.by === s && anim.e.dmg !== undefined;
          const missing = anim.e.by === s && anim.e.miss;
          const hit = anim.e.by !== s && anim.e.dmg !== undefined && k > 0.3 && k < 0.7;
          if ((attacking || missing) && k < 0.5) {
            dx = Math.sin((k / 0.5) * Math.PI) * w * 0.18 * pos[s].face;
            md = 'attack';
          }
          if (hit) {
            dx = Math.sin(k * 80) * 6;
            md = 'hurt';
          }
          if (anim.e.by === s && anim.e.move === 'guard') squash = -0.15;
          if (anim.e.by === s && anim.e.heal !== undefined && anim.e.move === 'snack') md = 'happy';
        }
        if (hpShown[s] <= 0 && view.winner) squash = -0.35;
        drawMonster(ctx, f.look, f.element, pos[s].x + dx, pos[s].y, size * (s === me ? 1 : 0.85), { t, stage: stage(f.level), face: pos[s].face, mood: md, squash });
      }
      // effects
      if (anim && (anim.e.dmg || anim.e.move === 'guard' || anim.e.move === 'snack')) {
        const k = (t - anim.at) / EVENT_MS;
        const by = anim.e.by;
        const target = anim.e.dmg ? (by === 'a' ? 'b' : 'a') : by;
        const p = pos[target];
        const f = view.fighters[by];
        const icon = anim.e.move === 'special' ? ELEMENT_INFO[f.element].emoji : anim.e.move === 'big' ? '💥' : anim.e.move === 'double' ? '💫' : anim.e.move === 'slurp' ? '🥤' : anim.e.move === 'guard' ? '🛡️' : anim.e.move === 'snack' ? '🍪' : '💢';
        if (k > 0.2 && k < 0.9) {
          ctx.font = `${Math.round(size * (anim.e.move === 'special' || anim.e.move === 'big' ? 0.32 : 0.22))}px system-ui`;
          ctx.textAlign = 'center';
          ctx.globalAlpha = 1 - (k - 0.2) / 0.7;
          ctx.fillText(icon, p.x, p.y - size * 0.45);
          if (anim.e.move === 'special') {
            for (let i = 0; i < 5; i++) ctx.fillText(icon, p.x + Math.cos(i * 1.3 + k * 6) * size * 0.3 * k, p.y - size * 0.4 + Math.sin(i * 1.3 + k * 6) * size * 0.25 * k);
          }
          ctx.globalAlpha = 1;
        }
      }
      floaters = floaters.filter((f) => t - f.at < 1);
      for (const f of floaters) {
        const p = pos[f.side];
        ctx.font = 'bold 26px system-ui';
        ctx.textAlign = 'center';
        ctx.globalAlpha = 1 - (t - f.at);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#fff';
        ctx.strokeText(f.text, p.x, p.y - size * 0.7 - (t - f.at) * 40);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, p.x, p.y - size * 0.7 - (t - f.at) * 40);
        ctx.globalAlpha = 1;
      }
    },
  };
}

// ---------------------------------------------------------------------------
// The park: friends' monsters hang out here, tap one to battle it
// ---------------------------------------------------------------------------
function parkScreen(): Screen {
  const m = save.monster!;
  const walkers = new Map<number, { x: number; tx: number; face: 1 | -1; wait: number }>();
  app.innerHTML = `<div class="screen park"><div id="park"></div></div>`;
  let c: HTMLCanvasElement | null = null;
  let joining = false;

  const render = () => {
    const box = $('#park');
    if (!net) {
      box.innerHTML = `
        <header class="top"><button class="ghost small" id="back">← Home</button><span>👥 Friends</span><span></span></header>
        <h2>Battle your friends</h2>
        <p class="lead">Up to ${MAX_PLAYERS} friends, each with their own monster on their own phone or tablet.</p>
        <button class="primary big" id="host">🏕️ Open a park</button>
        <p class="fine">You get a code to share. Friends join with it.</p>
        <div class="join-box">
          <label for="code">Got a code?</label>
          <input id="code" class="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" value="${esc(pendingJoin)}" />
          <button id="join" class="primary">Join</button>
        </div>
        <p class="fine" id="msg"></p>`;
      $('#back').addEventListener('click', () => go(homeScreen));
      const code = $<HTMLInputElement>('#code');
      code.addEventListener('input', () => (code.value = cleanCode(code.value)));
      const busy = (b: boolean, text = '') => {
        joining = b;
        $<HTMLButtonElement>('#host').disabled = b;
        $<HTMLButtonElement>('#join').disabled = b;
        $('#msg').textContent = text;
      };
      $('#host').addEventListener('click', async () => {
        sfx.tap();
        busy(true, 'Opening the park...');
        try {
          attach(await hostPark());
          render();
        } catch (err) {
          busy(false, `Couldn't open the park: ${(err as Error).message}`);
        }
      });
      const join = async () => {
        const v = cleanCode(code.value);
        pendingJoin = '';
        if (v.length !== 4) return ($('#msg').textContent = 'Type the 4-letter code.');
        sfx.tap();
        busy(true, 'Joining...');
        try {
          attach(await joinPark(v));
          render();
        } catch (err) {
          busy(false, `Couldn't join: ${(err as Error).message}`);
        }
      };
      $('#join').addEventListener('click', join);
      code.addEventListener('keydown', (e) => e.key === 'Enter' && join());
      if (pendingJoin.length === 4 && !joining) void join();
      c = null;
      return;
    }
    const n = net;
    const link = `${location.origin}${location.pathname}?join=${n.session.code}`;
    const why = cantBattle(m);
    box.innerHTML = `
      <header class="top"><button class="ghost small" id="back">← Home</button><span>🏕️ Park <b class="code-chip">${n.session.code}</b></span><button class="ghost small" id="leave">Leave</button></header>
      <canvas class="stage park-stage"></canvas>
      <p class="fine center">${n.session.host ? `Friends type <b>${n.session.code}</b> on "Got a code?" in Hatchlings.` : 'Tap Battle next to a friend to challenge them.'}
      ${'share' in navigator ? '<button class="ghost small" id="share">Share link</button>' : ''}</p>
      ${why ? `<p class="warn">${esc(why)}</p>` : ''}
      <ul class="players">
        ${n.players
          .map((p) => {
            const mine = p.id === n.me;
            const st = p.card.stats;
            return `<li class="${mine ? 'mine' : ''}">
              <span class="pnum">P${p.id}</span>
              <span class="pinfo"><b>${esc(p.card.name)}</b> ${mine ? '(you)' : ''}<small>Lv ${p.card.level} ${ELEMENT_INFO[p.card.element].emoji} · ❤️${st.hp} 👊${st.atk} 🛡️${st.def} 💨${st.spd} · 🏆${p.card.wins}</small></span>
              ${mine ? '' : p.busy ? '<span class="tag">battling</span>' : !p.card.ready ? '<span class="tag">resting</span>' : `<button class="primary small" data-fight="${p.id}" ${why ? 'disabled' : ''}>⚔️ Battle</button>`}
            </li>`;
          })
          .join('')}
      </ul>
      ${n.players.length < 2 ? '<p class="fine center">Waiting for friends to join...</p>' : ''}`;
    $('#back').addEventListener('click', () => go(homeScreen));
    $('#leave').addEventListener('click', () => {
      leavePark();
      render();
    });
    app.querySelector('#share')?.addEventListener('click', () => {
      void navigator.share({ title: 'Hatchlings', text: `Battle my monster! Code ${n.session.code}`, url: link }).catch(() => {});
    });
    app.querySelectorAll<HTMLButtonElement>('[data-fight]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.tap();
        n.session.send({ t: 'challenge', to: Number(b.dataset.fight) });
        b.disabled = true;
        b.textContent = 'Asking...';
      }),
    );
    c = app.querySelector<HTMLCanvasElement>('.park-stage');
  };
  render();
  let lastKey = '';
  return {
    name: 'park',
    refresh: () => {
      // Only rebuild when something visible changed, so buttons don't flicker every second.
      const key = JSON.stringify([!!net, net?.players, net?.me, cantBattle(m)]);
      if (key !== lastKey) {
        lastKey = key;
        render();
      }
    },
    frame: (t) => {
      if (!c || !net) return;
      const { ctx, w, h } = fitCanvas(c);
      drawBackdrop(ctx, w, h, t);
      const ps = net.players;
      const size = Math.min(h * 0.75, (w / Math.max(3, ps.length)) * 1.4);
      ps.forEach((p, i) => {
        let wk = walkers.get(p.id);
        if (!wk) {
          const x = ((i + 0.5) / Math.max(1, ps.length)) * w;
          wk = { x, tx: x, face: 1, wait: 0 };
          walkers.set(p.id, wk);
        }
        if (wk.wait > 0) wk.wait -= 1 / 60;
        else if (Math.abs(wk.tx - wk.x) < 2) {
          wk.tx = size * 0.4 + Math.random() * (w - size * 0.8);
          wk.wait = 1 + Math.random() * 3;
        } else {
          const step = Math.sign(wk.tx - wk.x) * 0.8;
          wk.face = step > 0 ? 1 : -1;
          wk.x += step;
        }
        const y = h * (0.82 + (i % 3) * 0.06);
        drawMonster(ctx, p.card.look, p.card.element, wk.x, y, size, { t: t + i, stage: stage(p.card.level), face: wk.face, mood: p.busy ? 'attack' : 'ok' });
        ctx.font = 'bold 12px system-ui';
        ctx.textAlign = 'center';
        const label = `${p.id === net!.me ? 'YOU' : 'P' + p.id} ${p.card.name}`;
        const tw = ctx.measureText(label).width + 10;
        ctx.fillStyle = p.id === net!.me ? 'rgba(255,214,64,0.95)' : 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.roundRect(wk.x - tw / 2, y - size * [0.62, 0.82, 1][stage(p.card.level)] - 20, tw, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#222';
        ctx.fillText(label, wk.x, y - size * [0.62, 0.82, 1][stage(p.card.level)] - 7);
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
if (save.monster) {
  go(homeScreen);
  if (pendingJoin) go(parkScreen);
} else if (save.egg) go(hatchScreen);
else go(eggsScreen);
if (pendingJoin && !save.monster) toast('Hatch your monster first, then you can join your friend.');
// Drop ?join= from the address so a reload doesn't join again.
if (location.search) history.replaceState(null, '', location.pathname);

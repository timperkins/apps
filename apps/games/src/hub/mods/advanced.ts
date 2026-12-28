// Advanced mode (Tim: "add a mode for each game to be advanced, way better"). In every game it adds levels, missions
// and surprise events on top; many games also change their own rules (see special.ts and advanced() in the game).
import { advanced, currentGame, gameEvent, modOn, onGameEvent, onMods, setSetting, settings, type GameEventKind } from './state';
import { burst, setRush } from './effects';
import { isPaused, onFrame, realNow } from './clock';
import { isTouch } from './tap';
import { onKey, onPress } from './input';

interface Save { xp: number; done: number }
interface Mission { text: string; need: number; have: number; on: GameEventKind | 'press' | 'time' | 'catch'; pay: number }

const TITLES = ['Rookie', 'Explorer', 'Pro', 'Expert', 'Master', 'Champion', 'Hero', 'Legend', 'Mega Legend', 'Unstoppable'];
let hud: HTMLElement | null = null, save: Save = { xp: 0, done: 0 }, mission: Mission | null = null;
let said = '', openTill = 0;
let id = '', secs = 0, last = 0, nextEvent = 45, eventLeft = 0, double = false, seen = new Set<GameEventKind>(), dirty = false;

const need = (lv: number) => 60 + lv * 40;
export function levelOf(xp: number) { let lv = 1; while (xp >= need(lv)) { xp -= need(lv); lv++; } return { lv, into: xp, of: need(lv) }; }
export function advSave(game: string): Save {
  try { const s = JSON.parse(localStorage.getItem(`hub.adv.${game}`) || '{}') as Partial<Save>; return { xp: Number(s.xp) || 0, done: Number(s.done) || 0 }; } catch { return { xp: 0, done: 0 }; }
}
export const titleOf = (lv: number) => TITLES[Math.min(TITLES.length - 1, Math.floor((lv - 1) / 3))];
function store() { dirty = false; try { localStorage.setItem(`hub.adv.${id}`, JSON.stringify(save)); } catch { /* private mode */ } }

const layer = () => document.querySelector<HTMLElement>('.mods-layer');
function pop(title: string, sub = '') {
  const l = layer();
  if (!l) return;
  l.querySelector('.adv-pop')?.remove();
  const el = document.createElement('div');
  el.className = 'adv-pop';
  el.textContent = title;
  if (sub) el.appendChild(document.createElement('small')).textContent = sub;
  l.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

function newMission(): Mission {
  const k = 1 + Math.min(4, save.done * 0.12), half = modOn('easymissions') ? 0.5 : 1, n = (v: number) => Math.max(1, Math.round(v * k * half));
  const list: Mission[] = [
    { text: 'Play for {n} seconds', need: n(50), have: 0, on: 'time', pay: 30 },
    { text: 'Make {n} moves or clicks', need: n(45), have: 0, on: 'press', pay: 30 },
  ];
  // only ask for things this game has shown it has
  if (seen.has('ko')) list.push({ text: 'Beat {n} bad guys', need: n(6), have: 0, on: 'ko', pay: 55 }, { text: 'Beat {n} bad guys', need: n(12), have: 0, on: 'ko', pay: 95 });
  if (seen.has('coin')) list.push({ text: 'Collect loot {n} times', need: n(8), have: 0, on: 'coin', pay: 50 });
  if (seen.has('score')) list.push({ text: 'Score {n} points', need: n(8), have: 0, on: 'score', pay: 50 });
  if (seen.has('win')) list.push({ text: 'Win {n} times', need: Math.max(1, Math.floor((1 + Math.floor(k / 2)) * half)), have: 0, on: 'win', pay: 120 });
  const pool = list.length > 2 ? list.slice(2) : list;
  let m = pool[(Math.random() * pool.length) | 0];
  if (mission && m.text === mission.text && list.length > 1) m = list.find((x) => x.text !== mission!.text) ?? m;
  return m;
}

/** How many times over XP counts right now. */
const times = () => (double ? 2 : 1) * (modOn('xp2') ? 2 : 1);
function gain(xp: number) {
  const before = levelOf(save.xp).lv;
  save.xp += xp * times();
  const now = levelOf(save.xp).lv;
  dirty = true;
  if (now > before) {
    store();
    pop(`Level ${now}!`, titleOf(now));
    for (let i = 0; i < 4; i++) setTimeout(() => burst(innerWidth * (0.2 + 0.2 * i), innerHeight * 0.3, 30), i * 160);
  }
}
function progress(on: Mission['on'], n = 1) {
  if (!mission || mission.on !== on) return;
  mission.have = Math.min(mission.need, mission.have + n);
  if (mission.have >= mission.need) {
    save.done++;
    const pay = mission.pay;
    mission = newMission();
    pop('Mission done!', `+${pay * times()} XP`);
    gain(pay);
    store();
  }
}

// ---------- surprise events ----------
function startEvent() {
  nextEvent = (55 + Math.random() * 35) * (modOn('often') ? 0.5 : 1);
  const more = modOn('long') ? 2 : 1;
  const locked = !!document.pointerLockElement;
  const r = Math.random();
  if (r < 0.35) { double = true; eventLeft = 20 * more; pop('Double XP!', `${eventLeft} seconds`); }
  else if (r < 0.6 || locked) { setRush(1.18); eventLeft = 15 * more; double = true; pop('Speed rush!', `${eventLeft} seconds, and double XP`); }
  else gift();
}
/** A present floats across the game: tap it. */
function gift() {
  const l = layer();
  if (!l) return;
  const el = document.createElement('button');
  el.className = 'mods-tab adv-gift';
  el.textContent = ['🎁', '💎', '⭐', '🍀'][(Math.random() * 4) | 0];
  el.setAttribute('aria-label', 'Bonus');
  const y = innerHeight * (0.2 + Math.random() * 0.45);
  el.style.cssText = `pointer-events:auto;position:absolute;left:0;top:${y}px;width:58px;height:58px;border-radius:50%;font-size:34px;opacity:1;background:radial-gradient(#fff8,#ffd34d55)`;
  l.appendChild(el);
  const open = (x: number, y: number) => {
    if (!el.isConnected) return;
    burst(x, y, 40);
    el.remove();
    pop('Bonus!', `+${40 * times()} XP`);
    gain(40);
  };
  el.onpointerdown = (e) => { e.stopPropagation(); open(e.clientX, e.clientY); };
  if (modOn('catcher')) setTimeout(() => { const b = el.getBoundingClientRect(); open(b.left + 29, b.top + 29); }, 2500);
  el.animate([{ transform: 'translate(-70px,0)' }, { transform: `translate(${innerWidth / 2}px,-50px)` }, { transform: `translate(${innerWidth + 70}px,20px)` }], { duration: 8000 }).onfinish = () => el.remove();
}
function endEvent() { eventLeft = 0; double = false; setRush(1); }

// ---------- the strip by the 🧩 tab ----------
function draw() {
  if (!hud || !mission) return;
  const { lv, into, of } = levelOf(save.xp);
  const text = `${mission.text.replace('{n}', String(mission.need))} (${Math.floor(mission.have)}/${mission.need})${eventLeft ? ` ⚡${Math.ceil(eventLeft)}` : ''}`;
  hud.querySelector('.adv-lv')!.textContent = String(lv);
  hud.querySelector<HTMLElement>('.adv-xp i')!.style.width = `${(into / of) * 100}%`;
  const m = hud.querySelector('.adv-m')!;
  m.textContent = text;
  // the words fold away after a moment so they never cover the game; a new mission or event shows them again
  const what = mission.text + mission.need + (eventLeft > 0);
  if (what !== said) { said = what; openTill = realNow() + 6000; }
  hud.classList.toggle('shut', realNow() > openTill);
}
function sync() {
  const want = !!id && advanced();
  if (want && !hud) {
    const l = layer();
    if (!l) return;
    hud = document.createElement('div');
    hud.className = 'adv-hud';
    hud.innerHTML = '<span class="adv-lv"></span><span class="adv-xp"><i></i></span><span class="adv-m"></span>';
    l.appendChild(hud);
    mission = newMission(); said = '';
    nextEvent = 40; last = realNow();
    draw();
  } else if (!want && hud) { hud.remove(); hud = null; endEvent(); }
}

/** Games already report stats for profiles ("Zombies knocked out", "Wins"...): turn those into mission events too. */
function onStat(e: Event) {
  const d = (e as CustomEvent<{ gameId: string; label: string; by?: number }>).detail;
  if (d.gameId !== id || !d.by || d.by < 0) return; // a "best ever" has no `by`
  const l = d.label.toLowerCase();
  if (/lost|failed|played|times (caught|fainted|knocked|popped)|runs$|days lived/.test(l)) return;
  const kind: GameEventKind = /\bwins?\b|\bwon\b|finished|cleared|escaped|survived|full combo/.test(l) ? 'win'
    : /knock|beat|defeat|destroy|smash|sunk|popped|bonk|bopp|kill/.test(l) ? 'ko'
    : /coin|gold|loot|diamond|bolt|star|treasure|crumb|glimmer|collected|caught|harvest|bought|found/.test(l) ? 'coin' : 'score';
  gameEvent(kind, Math.min(50, d.by));
}

export function startAdvanced() {
  onMods(sync);
  window.addEventListener('games:stat', onStat);
  onGameEvent((k, n) => { seen.add(k); if (!hud) return; gain(k === 'win' ? 25 : Math.min(10, 2 * n)); progress(k, n); });
  onPress(() => { if (hud) progress('press'); });
  onKey(() => { if (hud) progress('press'); });
  let shown = 0;
  onFrame((t) => {
    if (!hud) return;
    const dt = Math.min(0.2, (t - last) / 1000);
    last = t;
    if (isPaused()) return;
    secs += dt;
    if (secs > 5) { secs = 0; gain(2); }
    progress('time', dt);
    if (eventLeft > 0 && (eventLeft -= dt) <= 0) endEvent();
    if (!eventLeft && (nextEvent -= dt) < 0) startEvent();
    if (t - shown > 250) { shown = t; draw(); }
  });
}
export function advancedFor(game: string) { id = game; save = advSave(game); seen = new Set(); mission = null; sync(); }
export function endAdvanced() { if (dirty) store(); hud?.remove(); hud = null; endEvent(); id = ''; }

export function setAdvanced(v: boolean) {
  if (v === settings().advanced) return;
  setSetting('advanced', v);
  if (v && settings().quality === 'pretty' && !isTouch()) setSetting('quality', 'ultra');
  if (v && currentGame()) pop('Advanced mode!', 'Missions, levels and surprises');
}

// Tiny Kingdoms: title screen, controls, menus, the HUD and playing together.
import './style.css';
import type { GameModule } from '../types';
import { coopBadge, coopMenu, every } from '../coop/ui';
import type { FriendSession, HostSession, Session } from '../coop/session';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import {
  ANY_COST, CRY, LEVEL_MAX, FARM_UPGRADE, TINY_CROWD, BUILD, BUILDABLE, BUILD_KINDS, CASTLE_AT, COLOR_NAMES, Game, TILE, UNIT, UNIT_KINDS, canPlace, costText, ghostSpot,
  type BuildKind, type Cost, type Difficulty, type GameOpts, type Input, type Order, type Res, type Snap, type UnitKind,
} from './game';
import { LETTERS, PLANS, recallText, type Mail } from './letters';
import { Renderer, artUrl, loadArt, type Overlay } from './render';
import { gameFinished, gameStarted } from '../../lab';
import { autoKeep, dropRun, keepRun, keptNote, keptRun } from '../../hub/keep';
import { onBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';

const COOP_PREFIX = 'trom-tiny-kingdoms-';
const KEEP_ID = 'tiny-kingdoms';
const ORDERS: Order[] = ['follow', 'defend', 'attack'];
const ORDER_TEXT: Record<Order, string> = { follow: 'Follow me', defend: 'Guard castle', attack: 'Attack!' };
const ORDER_ICON: Record<Order, string> = { follow: '🚩', defend: '🛡️', attack: '⚔️' };

type ToHost =
  | { t: 'in'; mx: number; my: number; atk: boolean; guard: boolean }
  | { t: 'build'; kind: BuildKind; tx: number; ty: number }
  | { t: 'train'; bid: number; kind: UnitKind }
  | { t: 'sell'; bid: number }
  | { t: 'upgrade'; bid: number }
  | { t: 'sellUnit'; bid: number; kind: UnitKind }
  | { t: 'order'; o: Order }
  | { t: 'eat' }
  | { t: 'cry' }
  | { t: 'mail'; n: number; i: number };
type ToFriend =
  | { t: 'init'; seed: number; diff: Difficulty; nodes: { trees: number[][]; golds: number[][] } }
  /** On the fast lane, without sounds and messages: those come in 'o' on the reliable channel. */
  | { t: 's'; s: Snap }
  | { t: 'o'; snd: Snap['snd']; msg: Snap['msg'] }
  | { t: 'err'; m: string };

const icon = (r: string) => `<img class="tk-ico" src="${artUrl(`ui/${r}`)}" alt="${r}">`;
const costHtml = (c: Cost) => (Object.keys(c) as Res[]).map(r => `<span class="tk-cost">${icon(r)}${c[r]}</span>`).join('');
const COLOR_FILES = ['blue', 'red', 'yellow', 'purple'];
/** A small picture of a building for the build menu. */
function buildPic(b: BuildKind, slot = 0) {
  const col = COLOR_FILES[slot] ?? 'blue';
  if (b === 'wall') return `<span class="tk-wallpic tk-wall-${col}"><i></i><i></i><i></i></span>`;
  if (b === 'sheepfarm' || b === 'sheepfarm2') return `<span class="tk-face tk-sheep${b === 'sheepfarm2' ? ' tk-gold' : ''}" style="background-image:url(${artUrl('terrain/sheep_idle')})"></span>`;
  if (b === 'tower2') return `<span class="tk-twin"><img src="${artUrl(`buildings/${col}/tower`)}" alt=""><img src="${artUrl(`buildings/${col}/tower`)}" alt=""></span>`;
  return `<img src="${artUrl(`buildings/${col}/${b === 'house' ? 'house1' : b === 'mansion' ? 'house3' : b === 'tinyhouse' ? 'house2' : b}`)}" alt="">`;
}
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const HELP = `
  <h2>How to play</h2>
  <p>You are the hero of a little kingdom. The <b>Black kingdom</b> in the middle of the island sends bigger and bigger attacks at your castle. Grow strong, then march in and knock down the Black castle to win.</p>
  <ul>
    <li>${icon('wood')} ${icon('gold')} ${icon('meat')} Your <b>pawns</b> chop trees, mine gold and catch sheep by themselves. You can chop, mine and catch sheep with your sword too.</li>
    <li>${icon('hammer')} Press <kbd>B</kbd> (or 🔨) to <b>build</b> anywhere there's open grass: houses (room for more units), a sheep farm (2 meat; makes a sheep every second for your pawns to herd, and upgrades to one every 0.0001 seconds), barracks, an archery range, towers and a monastery. Pick one, walk to where you want it (it goes right behind you, green means it fits) and press <kbd>E</kbd> or <kbd>Space</kbd> to put it down. <kbd>Esc</kbd> cancels.</li>
    <li>${icon('gold')} Walk up to any of your buildings and press <kbd>E</kbd> to <b>sell</b> it, or sell the units it trains, for half the price back.</li>
    <li>${icon('sword')} Walk up to a building and press <kbd>E</kbd> to <b>train</b>: pawns at the castle, fighters (cost just 1 of anything, but weak), warriors, lancers and giants (1000 times the health, almost no damage) at the barracks, archers at the archery range, monks (healers) at the monastery. A Tiny House trains a crowd of a million tiny warriors for 1 of anything; they barely hurt anyone.</li>
    <li>🚩 Tell your army what to do with <kbd>Q</kbd>: <b>Follow me</b>, <b>Guard castle</b> or <b>Attack!</b> (march on the Black castle).</li>
    <li>${icon('shield')} Hold <kbd>Shift</kbd> to block with your shield: you take a quarter of the damage.</li>
    <li>${icon('meat')} Press <kbd>1</kbd> to eat: 5 meat heals your hero a lot.</li>
    <li>⭐ Your hero <b>levels up</b> (up to ${LEVEL_MAX}) when you or your army knock down enemies and their buildings. Each level adds health and damage and heals you fully.</li>
    <li>📣 Press <kbd>R</kbd> (or 📣) for a <b>battle cry</b>: for ${CRY.time} seconds your hero and whole army hit twice as hard and run faster. It's ready again after ${CRY.every} seconds.</li>
    <li>✨ <b>Surprises</b> pop up every minute or so: a <b>treasure chest</b> somewhere on the island (the first hero to reach it gets gold, soldiers, a level or a full heal), a <b>gold rush</b> (everything your pawns bring home counts double) or a big herd of wild sheep.</li>
    <li>📜 The Black King sends you <b>rude letters</b>. Press <kbd>T</kbd> (or tap the letter) to read one and pick what to write back: your answer changes his next attack. Ignore him and he gets grumpy.</li>
    <li>👥 Playing together, heroes can hit each other and each other’s buildings (armies stay friends).</li>
    <li>🤖 <b>Computer kingdoms</b>: on the title screen pick how many (0 to 3) take the empty corners, and turn the Black castle off for everyone against everyone. With the Black castle off, armies and towers fight other players too, and the last kingdom standing wins. In the menu (<kbd>Esc</kbd>) you can add or take out a computer kingdom while you play, and a friend who joins takes over the one in their corner.</li>
  </ul>
  <h3>Keys</h3>
  <p><kbd>WASD</kbd>/arrows walk · <kbd>Space</kbd> or click swing · <kbd>Shift</kbd> block · <kbd>1</kbd> eat · <kbd>R</kbd> battle cry · <kbd>B</kbd> build · <kbd>E</kbd> train at a building · <kbd>Q</kbd> army order · <kbd>T</kbd> read a letter · <kbd>Esc</kbd> menu. Phones get a stick and buttons.</p>
  <p>👥 <b>Play together</b>: up to 4 players, each with their own kingdom in a corner of the island. Press <kbd>Esc</kbd> → Play with friends to get a code; friends pick Join a friend on the title screen.</p>
  <p class="tk-credit">Art: <a href="https://pixelfrog-assets.itch.io/tiny-swords" target="_blank" rel="noopener">Tiny Swords</a> by Pixel Frog.</p>`;

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="tk">
      <canvas class="tk-canvas"></canvas>
      <div class="tk-top">
        <div class="tk-res"></div>
        <div class="tk-wave"></div>
        <button class="tk-mail" data-b="mail" hidden>📜 The Black King wrote to you!</button>
      </div>
      <div class="tk-side">
        <canvas class="tk-mini" width="216" height="144"></canvas>
        <button class="tk-order" data-b="build">🔨 Build (B)</button>
        <button class="tk-order" data-b="order"></button>
      </div>
      <div class="tk-btns">
        <button data-b="mute" title="Sound"></button>
        <button data-b="menu" title="Menu (Esc)">☰</button>
      </div>
      <div class="tk-hero"></div>
      <div class="tk-toasts"></div>
      <div class="tk-hint" hidden></div>
      <div class="tk-touch">
        <div class="tk-stick"><i></i></div>
        <div class="tk-tbtns">
          <button data-t="atk" class="big">⚔️<span>Swing</span></button>
          <button data-t="use">✋<span>Use</span></button>
          <button data-t="guard">🛡️<span>Block</span></button>
          <button data-t="order">🚩<span>Army</span></button>
          <button data-t="build">🔨<span>Build</span></button>
          <button data-t="eat">🍖<span>Eat</span></button>
        </div>
        <button data-t="cry" class="tk-cryt">📣<span>Cry</span></button>
      </div>
      <div class="tk-dim tk-panel-wrap" hidden><div class="tk-panel"></div></div>
      <div class="tk-title"></div>
    </div>`;
    const $ = <E extends HTMLElement>(s: string) => root.querySelector<E>(s)!;
    const wrap = $('.tk');
    const canvas = $<HTMLCanvasElement>('.tk-canvas');
    const mini = $<HTMLCanvasElement>('.tk-mini');
    const resEl = $('.tk-res'), waveEl = $('.tk-wave'), heroEl = $('.tk-hero'), toastsEl = $('.tk-toasts'), hintEl = $('.tk-hint');
    const orderBtn = $('[data-b="order"]'), muteBtn = $('[data-b="mute"]');
    const panelWrap = $('.tk-panel-wrap'), panel = $('.tk-panel'), titleEl = $('.tk-title');
    const touchMode = matchMedia('(pointer: coarse)').matches;
    wrap.classList.toggle('touch', touchMode);

    let g: Game | null = null;
    let ren: Renderer | null = null;
    let me = 0;
    let playing = false, paused = false, stopped = false, ended = false;
    let raf = 0, last = performance.now();
    let net: Session | null = null;
    let lastSnap: Snap | null = null;
    let artReady = false;
    const artLoad = loadArt().then(() => { artReady = true; });

    // ---------- input ----------
    const keys = new Set<string>();
    let stick = { x: 0, y: 0 }, touchAtk = false, touchGuard = false, mouseAtk = false;
    const input = (): Input => {
      let mx = stick.x, my = stick.y;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) my -= 1;
      if (keys.has('s') || keys.has('arrowdown')) my += 1;
      const m = Math.hypot(mx, my);
      if (m > 1) { mx /= m; my /= m; }
      const blocking = keys.has('shift') || keys.has('k') || touchGuard;
      return { mx, my, atk: !panelOpen() && !placing && (keys.has(' ') || keys.has('j') || touchAtk || mouseAtk), guard: blocking };
    };
    const panelOpen = () => !panelWrap.hidden;

    const onKeyDown = (e: KeyboardEvent) => {
      if (!playing) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') { e.preventDefault(); if (panelOpen()) closePanel(); else if (placing) cancelPlace(); else openPause(); return; }
      if (panelOpen()) {
        // number keys pick from the open menu
        const n = k === '0' ? 10 : Number(k);
        if (n >= 1 && n <= 10) panel.querySelectorAll<HTMLButtonElement>('[data-pick]')[n - 1]?.click();
        if (k === 'e') closePanel();
        return;
      }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (placing && (k === ' ' || k === 'enter')) { e.preventDefault(); if (!e.repeat) place(); return; }
      if (k === 'b' && !e.repeat) { if (placing) cancelPlace(); else openBuild(); }
      if (k === 'e' && !e.repeat) use();
      if (k === 'q' && !e.repeat) cycleOrder();
      if (k === '1' && !e.repeat) eat();
      if (k === 'r' && !e.repeat) cry();
      if (k === 't' && !e.repeat) { openMail(); return; }
      keys.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const onBlur = () => { keys.clear(); mouseAtk = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', e => {
      unlockAudio();
      if (touchMode) return;
      if (placing) { if (e.button === 0) place(); else cancelPlace(); return; }
      if (e.button === 0) mouseAtk = true;
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    const onPointerUp = () => { mouseAtk = false; };
    window.addEventListener('pointerup', onPointerUp);

    // touch stick and buttons
    const stickEl = $('.tk-stick'), knob = stickEl.querySelector('i')!;
    let stickId = -1, sx0 = 0, sy0 = 0;
    stickEl.addEventListener('pointerdown', e => { stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId); const r = stickEl.getBoundingClientRect(); sx0 = r.left + r.width / 2; sy0 = r.top + r.height / 2; moveStick(e); unlockAudio(); });
    const moveStick = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      let dx = e.clientX - sx0, dy = e.clientY - sy0;
      const m = Math.hypot(dx, dy), max = 46;
      if (m > max) { dx *= max / m; dy *= max / m; }
      stick = { x: dx / max, y: dy / max };
      if (Math.hypot(stick.x, stick.y) < 0.15) stick = { x: 0, y: 0 };
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    stickEl.addEventListener('pointermove', moveStick);
    const endStick = (e: PointerEvent) => { if (e.pointerId !== stickId) return; stickId = -1; stick = { x: 0, y: 0 }; knob.style.transform = ''; };
    stickEl.addEventListener('pointerup', endStick);
    stickEl.addEventListener('pointercancel', endStick);
    root.querySelectorAll<HTMLButtonElement>('[data-t]').forEach(b => {
      const t = b.dataset.t;
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); unlockAudio();
        if (t === 'atk') touchAtk = true;
        if (t === 'guard') touchGuard = true;
        if (t === 'use') use();
        if (t === 'order') cycleOrder();
        if (t === 'build') { if (placing) cancelPlace(); else openBuild(); }
        if (t === 'eat') eat();
        if (t === 'cry') cry();
      });
      const up = () => { if (t === 'atk') touchAtk = false; if (t === 'guard') touchGuard = false; };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    });
    orderBtn.addEventListener('click', () => cycleOrder());
    muteBtn.addEventListener('click', () => { setMuted(!isMuted()); muteBtn.textContent = isMuted() ? '🔇' : '🔊'; });
    muteBtn.textContent = isMuted() ? '🔇' : '🔊';
    $('[data-b="menu"]').addEventListener('click', () => openPause());
    heroEl.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('.tk-crybtn')) { e.preventDefault(); unlockAudio(); cry(); } });
    $('[data-b="build"]').addEventListener('click', () => { if (placing) cancelPlace(); else openBuild(); });

    // ---------- toasts ----------
    const toast = (m: string) => {
      const el = document.createElement('div');
      el.className = 'tk-toast';
      el.textContent = m;
      toastsEl.appendChild(el);
      while (toastsEl.children.length > 4) toastsEl.firstElementChild?.remove();
      setTimeout(() => el.classList.add('out'), 3500);
      setTimeout(() => el.remove(), 4200);
    };

    // ---------- what's around me ----------
    const myKingdom = () => lastSnap?.k.find(k => k.s === me);
    const myHero = () => { const k = myKingdom(); return k && ren ? ren.ent(k.h) : undefined; };
    /** Your building close enough to train at, if any. */
    const nearBuilding = () => {
      const h = myHero();
      if (!h || !ren) return 0;
      let best = 0, bb = 230;
      for (const e of ren.ents()) {
        if (e.kind < 100 || e.team !== me) continue;
        const d = Math.hypot(h.x - e.x, h.y - (e.y - 20));
        if (d < bb) { bb = d; best = e.id; }
      }
      return best;
    };
    // putting down a building: it goes right behind the hero
    let placing: BuildKind | null = null;
    const ghost = () => {
      const h = myHero();
      if (!placing || !h || !ren) return null;
      const { tx, ty } = ghostSpot(placing, h.x, h.y);
      return { kind: placing, tx, ty, ok: canPlace(placing, tx, ty, (x, y) => ren!.tileCode(x, y)) };
    };
    const cancelPlace = () => { placing = null; };
    const place = () => {
      const gh = ghost();
      if (!gh) { placing = null; return; }
      if (!gh.ok) { fail('No room here. Find open grass, away from trees and water.'); return; }
      if (!stockOk(BUILD[gh.kind].cost)) { fail(`You need ${costText(BUILD[gh.kind].cost)}.`); placing = null; return; }
      doBuild(gh.kind, gh.tx, gh.ty);
      // walls: keep going, one block after another
      if (gh.kind !== 'wall') placing = null;
    };

    // ---------- commands (the host runs them, friends send them) ----------
    const sendHost = (m: ToHost) => { if (net?.role === 'friend') net.send(m); };
    const fail = (m: string | null) => { if (m) { toast(m); play('no'); } };
    const doBuild = (kind: BuildKind, tx: number, ty: number) => { if (net?.role === 'friend') sendHost({ t: 'build', kind, tx, ty }); else if (g) fail(g.build(me, kind, tx, ty)); };
    const eat = () => { if (!playing) return; if (net?.role === 'friend') sendHost({ t: 'eat' }); else if (g) fail(g.eat(me)); };
    const cry = () => { if (!playing || panelOpen()) return; if (net?.role === 'friend') sendHost({ t: 'cry' }); else if (g) fail(g.cry(me)); };
    const doUpgrade = (bid: number) => { if (net?.role === 'friend') sendHost({ t: 'upgrade', bid }); else if (g) fail(g.upgrade(me, bid)); };
    const doSell = (bid: number) => { if (net?.role === 'friend') sendHost({ t: 'sell', bid }); else if (g) fail(g.sell(me, bid)); };
    const doSellUnit = (bid: number, kind: UnitKind) => { if (net?.role === 'friend') sendHost({ t: 'sellUnit', bid, kind }); else if (g) fail(g.sellUnit(me, bid, kind)); };
    const doTrain = (bid: number, kind: UnitKind) => { if (net?.role === 'friend') sendHost({ t: 'train', bid, kind }); else if (g) fail(g.train(me, bid, kind)); };
    const setOrder = (o: Order) => {
      if (net?.role === 'friend') sendHost({ t: 'order', o }); else g?.setOrder(me, o);
      toast(`Army: ${ORDER_TEXT[o]}`);
      orderBtn.innerHTML = `${ORDER_ICON[o]} ${ORDER_TEXT[o]}`;
    };
    const cycleOrder = () => { const k = myKingdom(); if (!k) return; setOrder(ORDERS[(ORDERS.indexOf(k.o) + 1) % 3]); };

    // ---------- build and train menus ----------
    let panelKind: 'mail' | 'build' | 'train' | 'pause' | 'end' | 'help' | '' = '';
    let panelFor = 0;
    const closePanel = () => { panelWrap.hidden = true; panelKind = ''; if (!net) paused = false; };
    const showPanel = (html: string, kind: typeof panelKind) => {
      panel.innerHTML = html;
      panelWrap.hidden = false;
      panelKind = kind;
      keys.clear(); touchAtk = false; mouseAtk = false;
    };
    // ---------- the Black King's letters ----------
    const mailBtn = $<HTMLButtonElement>('[data-b="mail"]');
    let reading: Mail | null = null;
    const face = `<span class="tk-face tk-king" style="background-image:url(${artUrl('units/black/warrior_idle')})"><i>👑</i></span>`;
    const openMail = () => {
      const m = lastSnap?.mail;
      if (!playing || !m || panelOpen()) return;
      reading = m;
      cancelPlace();
      if (!net) paused = true; // take your time reading
      const L = LETTERS[m[1]], recall = recallText(m);
      showPanel(`<div class="tk-letter">${face}<p>${recall ? `<i>${recall}</i><br>` : ''}${L.text}</p><b>Yours rudely, the Black King</b></div>
        <p class="tk-sub">What do you write back? It changes his next attack.</p>
        ${L.answers.map(([a], i) => `<button class="tk-btn ghost tk-reply" data-pick="${i}">${i + 1}. “${a}”</button>`).join('')}
        <button class="tk-btn ghost tk-later" data-close>Read it later</button>`, 'mail');
      play('train');
    };
    const reply = (i: number) => {
      if (!reading) return;
      const m = reading, a = LETTERS[m[1]].answers[i];
      reading = null;
      if (net?.role === 'friend') sendHost({ t: 'mail', n: m[0], i });
      else { const err = g?.answerLetter(me, m[0], i); if (err) { closePanel(); fail(err); return; } }
      const p = PLANS[a[1]];
      showPanel(`<div class="tk-letter">${face}<p>${p.reads}</p></div><p class="tk-sub tk-means">${p.means}</p><button class="tk-btn" data-close>Back to the kingdom</button>`, 'mail');
    };
    mailBtn.addEventListener('click', openMail);

    const stockOk = (c: Cost) => { const k = myKingdom(); return !!k && (Object.keys(c) as Res[]).every(r => ({ gold: k.g, wood: k.w, meat: k.m })[r] >= (c[r] ?? 0)); };
    const use = () => {
      if (!playing || panelOpen()) return;
      if (placing) { place(); return; }
      const b = nearBuilding();
      if (b) openTrain(b);
      else openBuild();
    };
    const openBuild = () => {
      if (!playing || panelOpen() || !myHero()) return;
      showPanel(`<h2>${icon('hammer')} Build</h2><div class="tk-list">${BUILDABLE.map((b, i) => {
        const s = BUILD[b];
        return `<button class="tk-item" data-pick="${b}" ${stockOk(s.cost) ? '' : 'data-poor'}>
          ${buildPic(b, me)}
          <b>${(i + 1) % 10}. ${s.name}</b><small>${s.desc}</small><span class="tk-costs">${costHtml(s.cost)}</span></button>`;
      }).join('')}</div><button class="tk-btn ghost" data-close>Close</button>`, 'build');
    };
    const openTrain = (bid: number) => {
      const e = ren?.ent(bid);
      if (!e) return;
      panelFor = bid;
      const bk = BUILD_KINDS[e.kind - 100], s = BUILD[bk], k = myKingdom();
      const color = ['blue', 'red', 'yellow', 'purple'][me];
      const have = (u: UnitKind) => { let n = 0; for (const x of ren!.ents()) if (x.kind < 100 && x.team === me && UNIT_KINDS[x.kind] === u) n++; return n; };
      const sellUnits = s.trains.filter(u => have(u) > 0).map(u =>
        `<button class="tk-sell" data-sell-unit="${u}">${u === 'tiny' ? 'Send home a tiny crowd' : `Sell a ${UNIT[u].name.toLowerCase()}`} <span>${ANY_COST.includes(u) ? (u === 'tiny' ? '' : 'frees room') : `+${costHtml(Game.refund(UNIT[u].cost ?? {}))}`}</span><small>you have ${u === 'tiny' ? (have(u) * TINY_CROWD).toLocaleString() : have(u)}</small></button>`).join('');
      const sellMe = bk === 'castle' ? '' : `<button class="tk-btn red" data-sell-bldg>Sell this ${s.name.toLowerCase()} <small>get back ${costText(Game.refund(s.cost)) || 'nothing'}</small></button>`;
      const tinyNote = bk === 'tinyhouse' ? `<p class="tk-sub">Tiny warriors: ${(have('tiny') * TINY_CROWD).toLocaleString()} / 1,000,000,000,000,000</p>` : '';
      showPanel(`<h2>${s.name}</h2>${tinyNote ? tinyNote : s.trains.length ? `<p class="tk-sub">Room: ${k?.pop ?? 0} / ${k?.cap ?? 0}${(k?.pop ?? 0) >= (k?.cap ?? 0) ? ' · build a house for more' : ''}</p>` : `<p class="tk-sub">${s.desc}</p>`}
        <div class="tk-list">${s.trains.map((u, i) => {
          const st = UNIT[u];
          const file = u === 'monk' ? 'monk_idle' : u === 'fighter' || u === 'tiny' || u === 'giant' ? 'warrior_idle' : `${u}_idle`;
          return `<button class="tk-item" data-pick="${u}" ${(ANY_COST.includes(u) ? (k?.g ?? 0) + (k?.w ?? 0) + (k?.m ?? 0) > 0 : stockOk(st.cost ?? {})) ? '' : 'data-poor'}>
            <span class="tk-face${ANY_COST.includes(u) ? ' tk-small' : ''}" style="background-image:url(${artUrl(`units/${color}/${file}`)})"></span>
            <b>${i + 1}. ${st.name}</b><small>${st.desc}</small><span class="tk-costs">${ANY_COST.includes(u) ? `<span class="tk-cost tk-any">1 ${icon('wood')}${icon('meat')}${icon('gold')}</span>` : costHtml(st.cost ?? {})}</span></button>`;
        }).join('')}</div>${s.trains.length ? '<p class="tk-sub">Tap again to train more. Selling gives back half the price.</p>' : ''}
        ${sellUnits ? `<div class="tk-sells">${sellUnits}</div>` : ''}${bk === 'sheepfarm' ? `<button class="tk-btn" data-upgrade ${stockOk(FARM_UPGRADE) ? '' : 'data-poor'}>Upgrade: a sheep every 0.0001 seconds! <small>${costText(FARM_UPGRADE)}</small></button>` : ''}${sellMe}<button class="tk-btn ghost" data-close>Close</button>`, 'train');
    };
    panel.addEventListener('click', e => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-close]')) { closePanel(); return; }
      if (t.closest('[data-upgrade]') && panelKind === 'train') { doUpgrade(panelFor); closePanel(); return; }
      if (t.closest('[data-sell-bldg]') && panelKind === 'train') { doSell(panelFor); closePanel(); return; }
      const su = t.closest<HTMLElement>('[data-sell-unit]')?.dataset.sellUnit;
      if (su && panelKind === 'train') { doSellUnit(panelFor, su as UnitKind); setTimeout(() => panelKind === 'train' && openTrain(panelFor), 150); return; }
      const pick = t.closest<HTMLElement>('[data-pick]')?.dataset.pick;
      if (pick && panelKind === 'mail') { reply(Number(pick)); return; }
      if (pick && panelKind === 'build') {
        const kind = pick as BuildKind;
        closePanel();
        if (!stockOk(BUILD[kind].cost)) { fail(`You need ${costText(BUILD[kind].cost)}.`); return; }
        placing = kind;
        if (kind === 'wall') toast(touchMode ? 'Tap ✋ for each wall block as you walk. 🔨 when you’re done.' : 'Press E or Space (or click) for each wall block as you walk. Esc when you’re done.');
        else toast(touchMode ? 'Walk to open grass, then tap ✋ to put it down. 🔨 cancels.' : 'Walk to open grass, then press E or Space (or click) to put it down. Esc cancels.');
        return;
      }
      if (pick && panelKind === 'train') { doTrain(panelFor, pick as UnitKind); setTimeout(() => panelKind === 'train' && openTrain(panelFor), 120); return; }
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act) pauseAction(act);
    });

    // ---------- pause and end ----------
    const openPause = () => {
      if (!playing) return;
      if (!net) paused = true;
      const friend = net?.role === 'friend';
      showPanel(`<h2>Menu</h2>
        <button class="tk-btn" data-act="resume">Keep playing</button>
        ${friend ? '' : `<button class="tk-btn blue" data-act="friends">👥 Play with friends</button>`}
        ${friend || !g ? '' : `<div class="tk-bots">${g.freeSlots().length ? '<button class="tk-btn ghost" data-act="addbot">🤖 Add a computer kingdom</button>' : ''}${g.kingdoms.some(k => k.bot) ? '<button class="tk-btn ghost" data-act="rmbot">Take out a computer kingdom</button>' : ''}</div>`}
        <button class="tk-btn ghost" data-act="help">How to play</button>
        <button class="tk-btn red" data-act="quit">${friend ? 'Leave the game' : 'Quit to title'}</button>
        ${net ? '<p class="tk-sub">Playing together: the game keeps going while this menu is open.</p>' : ''}`, 'pause');
    };
    const pauseAction = (act: string) => {
      if (act === 'resume') closePanel();
      if (act === 'addbot' && g) { if (!g.addBot()) toast('Every corner is taken.'); closePanel(); }
      if (act === 'rmbot' && g) { g.removeBot(); closePanel(); }
      if (act === 'help') showPanel(`${HELP}<button class="tk-btn" data-act="resume">Got it</button>`, 'help');
      if (act === 'quit' || act === 'title') { closePanel(); toTitle(); }
      if (act === 'again') { const d = g?.diff ?? 'normal'; closePanel(); toTitle(); void start(d); }
      if (act === 'friends') {
        closePanel();
        coopMenu(wrap, { title: 'Tiny Kingdoms', prefix: COOP_PREFIX, canJoin: false, onHosted: startHosting });
      }
    };
    const showEnd = (s: Snap) => {
      if (ended) return;
      ended = true;
      const won = s.ffa ? s.win === me : s.state === 'won';
      gameFinished(won ? 'win' : 'loss');
      roundOver(won, { easy: 0, normal: 1, hard: 2 }[g?.diff ?? 'easy']);
      let best = '';
      if (won && g && !s.ffa) {
        const key = `tiny-kingdoms-best-${g.diff}`;
        try {
          const old = Number(localStorage.getItem(key) || 0);
          if (!old || s.t < old) { localStorage.setItem(key, String(Math.round(s.t))); best = ' A new best time!'; }
          else best = ` Best: ${fmtTime(old)}.`;
        } catch { /* ignore */ }
      }
      const head = s.ffa ? (won ? '🏆 Last kingdom standing!' : s.win !== undefined && s.win >= 0 ? `${COLOR_NAMES[s.win]} wins` : 'The castles have fallen') : won ? '🏆 Victory!' : 'The castles have fallen';
      const sub = s.ffa
        ? (won ? `You beat every other kingdom in ${fmtTime(s.t)}.` : `The game lasted ${fmtTime(s.t)}.`)
        : won ? `You knocked down the Black castle in ${fmtTime(s.t)}.${best}` : `You held out for ${s.wave} waves (${fmtTime(s.t)}).`;
      showPanel(`<h2>${head}</h2>
        <p class="tk-sub">${sub}</p>
        ${net?.role === 'friend' ? '' : '<button class="tk-btn" data-act="again">Play again</button>'}
        <button class="tk-btn ghost" data-act="title">Back to the title</button>`, 'end');
    };

    // ---------- playing together ----------
    // the code badge only shows while playing together
    let badge: ReturnType<typeof coopBadge> | null = null;
    const snapRate = every(12), inRate = every(20);
    // things that happen between two snapshots still reach friends
    const pend = { fx: [] as Snap['fx'], snd: [] as Snap['snd'], msg: [] as string[], n: [] as number[][] };
    const refreshBadge = () => {
      if (!net) { badge?.remove(); badge = null; return; }
      badge ??= coopBadge(wrap, { top: 'calc(max(8px, env(safe-area-inset-top)) + 52px)' });
      const slots = lastSnap ? lastSnap.k.map(k => k.s) : [0];
      badge.set(net.code, net.role === 'host' ? [0, ...net.friends()] : slots, me);
    };
    const startHosting = (s: HostSession) => {
      if (!g) return s.close();
      net = s;
      paused = false;
      s.onJoin(slot => {
        if (!g) return;
        g.addKingdom(slot);
        toast(`${COLOR_NAMES[slot]} joined! Their castle is in another corner.`);
        play('train');
        s.send(slot, { t: 'init', seed: g.seed, diff: g.diff, nodes: g.nodes() } satisfies ToFriend);
        refreshBadge();
      });
      s.onLeave(slot => {
        g?.inputs.delete(slot);
        toast(`${COLOR_NAMES[slot]} left. Their kingdom stays.`);
        refreshBadge();
      });
      s.onMessage((slot, raw) => {
        const m = raw as ToHost;
        if (!g || !m || net !== s) return;
        if (m.t === 'in') g.inputs.set(slot, { mx: Math.max(-1, Math.min(1, +m.mx || 0)), my: Math.max(-1, Math.min(1, +m.my || 0)), atk: !!m.atk, guard: !!m.guard });
        else if (m.t === 'build' && BUILDABLE.includes(m.kind)) { const err = g.build(slot, m.kind, m.tx | 0, m.ty | 0); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
        else if (m.t === 'upgrade') { const err = g.upgrade(slot, m.bid | 0); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
        else if (m.t === 'sell') { const err = g.sell(slot, m.bid | 0); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
        else if (m.t === 'sellUnit' && m.kind in UNIT) { const err = g.sellUnit(slot, m.bid | 0, m.kind); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
        else if (m.t === 'train' && m.kind in UNIT) { const err = g.train(slot, m.bid | 0, m.kind); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
        else if (m.t === 'order' && ORDERS.includes(m.o)) g.setOrder(slot, m.o);
        else if (m.t === 'eat') { const err = g.eat(slot); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
        else if (m.t === 'mail') { const err = g.answerLetter(slot, m.n | 0, m.i | 0); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
        else if (m.t === 'cry') { const err = g.cry(slot); if (err) s.send(slot, { t: 'err', m: err } satisfies ToFriend); }
      });
      refreshBadge();
      toast(`Friends can join with the code ${s.code}`);
    };
    const startFriend = (s: FriendSession) => {
      net = s;
      me = s.slot;
      titleEl.innerHTML = `<div class="tk-card"><h2>Joining…</h2><p class="tk-sub">Waiting for the host’s island.</p></div>`;
      s.onMessage(raw => {
        const m = raw as ToFriend;
        if (net !== s || !m) return;
        if (m.t === 'init') {
          ren = new Renderer(canvas, m.seed);
          ren.setNodes(m.nodes);
          ren.resize();
          beginPlay();
          refreshBadge();
        } else if (m.t === 'o') oneShots(m.snd, m.msg);
        else if (m.t === 's' && ren) {
          const now = performance.now();
          ren.push(m.s, now, true);
          gotSnap(m.s);
        } else if (m.t === 'err') fail(m.m);
      });
      s.onClose(() => {
        if (net !== s) return;
        net = null;
        toTitle();
        toast('The host left the game.');
      });
    };

    /** Sounds near the camera and messages: in the host's own snapshot, or sent to friends on their own. */
    const oneShots = (snd: Snap['snd'], msg: Snap['msg']) => {
      if (ren) for (const ev of snd) {
        const d = Math.hypot(ev.x - ren.camX, ev.y - ren.camY);
        const loud = ev.s === 'horn' || ev.s === 'win' || ev.s === 'lose';
        play(ev.s, loud ? 1 : Math.max(0, 1 - d / 900));
      }
      for (const m of msg) toast(m);
    };
    const gotSnap = (s: Snap) => {
      const firstMine = !lastSnap?.k.some(k => k.s === me) && s.k.some(k => k.s === me);
      lastSnap = s;
      oneShots(s.snd, s.msg);
      if (firstMine) { const k = s.k.find(k => k.s === me); if (k) orderBtn.innerHTML = `${ORDER_ICON[k.o]} ${ORDER_TEXT[k.o]}`; refreshBadge(); }
      if (s.state !== 'play') showEnd(s);
    };

    // ---------- title ----------
    const best = (d: Difficulty) => { try { const v = Number(localStorage.getItem(`tiny-kingdoms-best-${d}`) || 0); return v ? ` · best ${fmtTime(v)}` : ''; } catch { return ''; } };
    const setup: GameOpts = (() => {
      try { const v = JSON.parse(localStorage.getItem('tiny-kingdoms-setup') || '{}'); return { black: v.black !== false, bots: Math.max(0, Math.min(3, v.bots | 0)) }; } catch { return { black: true, bots: 0 }; }
    })();
    const showTitle = () => {
      titleEl.hidden = false;
      const kept = keptNote(KEEP_ID);
      titleEl.innerHTML = `<div class="tk-card">
        <div class="tk-logo"><span>Tiny Kingdoms</span></div>
        <p class="tk-sub">Grow your kingdom, train an army and knock down the Black castle. Up to 4 players.</p>
        ${kept ? `<button class="tk-btn" data-c="keep">▶ Keep playing<small>${kept}</small></button>` : ''}
        <div class="tk-setup">
          <button class="tk-btn ghost" data-c="black">🏰 Black castle: <b>${setup.black ? 'On' : 'Off'}</b><small>${setup.black ? 'Team up against it' : 'Everyone for themselves'}</small></button>
          <button class="tk-btn ghost" data-c="bots">🤖 Computer kingdoms: <b>${setup.bots}</b><small>${setup.bots ? 'They take the empty corners' : 'Tap for more'}</small></button>
        </div>
        <div class="tk-diffs">
          <button class="tk-btn" data-d="easy">Easy<small>Slow attacks${best('easy')}</small></button>
          <button class="tk-btn blue" data-d="normal">Normal<small>The real thing${best('normal')}</small></button>
          <button class="tk-btn red" data-d="hard">Hard<small>Big attacks, soon${best('hard')}</small></button>
        </div>
        <button class="tk-btn ghost" data-c="join">👥 Join a friend</button>
        <button class="tk-btn ghost" data-c="help">How to play</button>
        <button class="tk-btn ghost" data-c="exit">← Back to games</button>
        <p class="tk-credit">Art: <a href="https://pixelfrog-assets.itch.io/tiny-swords" target="_blank" rel="noopener">Tiny Swords</a> by Pixel Frog</p>
      </div>`;
    };
    titleEl.addEventListener('click', e => {
      const t = e.target as HTMLElement;
      unlockAudio();
      const d = t.closest<HTMLElement>('[data-d]')?.dataset.d as Difficulty | undefined;
      if (d) { start(d); return; }
      const c = t.closest<HTMLElement>('[data-c]')?.dataset.c;
      if (c === 'exit') onExit();
      if (c === 'help') titleEl.innerHTML = `<div class="tk-card tk-help">${HELP}<button class="tk-btn" data-c="back">Back</button></div>`;
      if (c === 'back') showTitle();
      if (c === 'keep') keepPlaying();
      if (c === 'black' || c === 'bots') {
        if (c === 'black') setup.black = !setup.black; else setup.bots = (setup.bots + 1) % 4;
        try { localStorage.setItem('tiny-kingdoms-setup', JSON.stringify(setup)); } catch { /* ignore */ }
        showTitle();
      }
      if (c === 'join') coopMenu(wrap, { title: 'Tiny Kingdoms', prefix: COOP_PREFIX, canHost: false, onJoined: s => { void artLoad.then(() => startFriend(s)); } });
    });

    /** Remembers a game you play without friends, or forgets it when it's over. */
    const remember = () => {
      if (!g || !playing || net) return;
      if (g.state !== 'play' || ended) dropRun(KEEP_ID);
      else keepRun(KEEP_ID, `${{ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[g.diff]}, wave ${g.wave}, ${fmtTime(g.time)}`, g.keep());
    };
    const keepPlaying = () => {
      const k = keptRun<ReturnType<Game['keep']>>(KEEP_ID);
      if (k) void start(k.diff, k); else showTitle();
    };
    const start = async (d: Difficulty, kept?: ReturnType<Game['keep']>) => {
      titleEl.innerHTML = `<div class="tk-card"><h2>Building the island…</h2></div>`;
      await artLoad;
      if (stopped) return;
      const seed = kept?.seed ?? (Math.random() * 1e9) | 0;
      me = 0;
      g = new Game(seed, d, kept ? { black: kept.black, bots: 0 } : setup);
      if (kept) g.restore(kept);
      else {
        g.addKingdom(0);
        for (let i = 0; i < setup.bots; i++) g.addBot();
      }
      if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __tk: Game }).__tk = g;
      ren = new Renderer(canvas, seed);
      ren.setNodes(g.nodes());
      ren.resize();
      beginPlay();
      if (kept) toast('Welcome back! Your kingdom is just how you left it.');
      else toast(setup.black ? 'Build, train an army, then knock down the Black castle in the middle! And watch for letters from the Black King.' : setup.bots ? 'No Black castle: beat the computer kingdoms in the other corners!' : 'No Black castle: invite friends (Esc) or add a computer kingdom to have someone to beat.');
      orderBtn.innerHTML = `${ORDER_ICON.follow} ${ORDER_TEXT.follow}`;
    };
    onBoost('cash', () => { const k = g?.kingdoms.find((x) => x.slot === me); if (!playing || !k || net?.role === 'friend') return false; k.stock.gold += 60; k.stock.wood += 60; k.stock.meat += 40; });
    const beginPlay = () => {
      playing = true; paused = false; ended = false; lastSnap = null;
      gameStarted();
      titleEl.hidden = true;
      wrap.classList.add('playing');
      last = performance.now();
    };
    const toTitle = () => {
      remember();
      net?.close();
      net = null;
      refreshBadge();
      playing = false; g = null; ren = null; lastSnap = null; placing = null;
      wrap.classList.remove('playing');
      panelWrap.hidden = true;
      showTitle();
    };

    // ---------- the loop ----------
    let hudKey = '';
    const frame = (now: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!playing || !ren || !artReady) return;
      const inp = input();
      if (g) {
        g.inputs.set(me, inp);
        const h = myHero();
        if (h) g.cameraHint = { x: h.x, y: h.y };
        if (!paused) g.update(dt);
        const s = g.snap();
        ren.push(s, now, false);
        if (net?.role === 'host') {
          pend.fx.push(...s.fx); pend.snd.push(...s.snd); pend.msg.push(...s.msg); pend.n.push(...s.n);
          if (snapRate(now)) {
            // the world on the fast lane (sparks and numbers are just for show if one goes missing);
            // sounds and messages on the reliable channel
            net.broadcastFast({ t: 's', s: { ...s, fx: pend.fx.splice(0), snd: [], msg: [], n: pend.n.splice(0) } } satisfies ToFriend);
            if (pend.snd.length || pend.msg.length) net.broadcast({ t: 'o', snd: pend.snd.splice(0), msg: pend.msg.splice(0) } satisfies ToFriend);
          }
        }
        gotSnap(s);
      } else if (net?.role === 'friend' && inRate(now)) {
        if (net.role === 'friend') net.sendFast({ t: 'in', mx: +inp.mx.toFixed(2), my: +inp.my.toFixed(2), atk: inp.atk, guard: inp.guard });
      }
      const k = myKingdom();
      const heroPos = k ? ren.pos(k.h, now) : null;
      const focus = heroPos ?? (k ? { x: CASTLE_AT[me][0] * TILE, y: CASTLE_AT[me][1] * TILE + 60 } : { x: CASTLE_AT[me][0] * TILE, y: CASTLE_AT[me][1] * TILE });
      // what's drawn over the map
      if (placing && !myHero()) placing = null;
      const gh = ghost();
      const nb = gh ? 0 : nearBuilding();
      const ov: Overlay = { me, ghost: gh, nearBuilding: nb, names: new Map() };
      if (lastSnap) for (const kk of lastSnap.k) if (net || kk.s !== me) ov.names.set(kk.h, kk.s === me ? 'You' : `P${kk.s + 1}`);
      ren.draw(now, ov, focus);
      if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) ren.minimap(mini, me);
      // hint over the hero
      if (heroPos && !panelOpen() && (gh || nb)) {
        const p = ren.toScreen(heroPos.x, heroPos.y - 130);
        hintEl.hidden = false;
        hintEl.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
        const key = touchMode ? '✋' : 'E';
        const nbKind = nb ? ren.ent(nb) : undefined;
        const trains = !!nbKind && BUILD[BUILD_KINDS[nbKind.kind - 100]].trains.length > 0;
        hintEl.textContent = gh ? (gh.ok ? `${key}: put the ${BUILD[gh.kind].name.toLowerCase()} here` : 'No room here') : trains ? `${key}: train or sell` : nbKind?.kind === 100 + BUILD_KINDS.indexOf('sheepfarm') ? `${key}: upgrade or sell` : `${key}: sell`;
        hintEl.classList.toggle('bad', !!gh && !gh.ok);
      } else hintEl.hidden = true;
      // the HUD, only when it changes
      const s = lastSnap;
      const hasMail = !!s?.mail && s.state === 'play' && !k?.out;
      if (mailBtn.hidden === hasMail) { mailBtn.hidden = !hasMail; if (hasMail && !touchMode) mailBtn.textContent = '📜 The Black King wrote to you! (T)'; }
      if (panelKind === 'mail' && reading && s?.mail?.[0] !== reading[0]) { reading = null; closePanel(); toast('Too late! Somebody already wrote back, or his army left.'); }
      if (s && k) {
        const hero = ren.ent(k.h);
        const key = `${k.g}|${k.w}|${k.m}|${k.pop}|${k.cap}|${s.wave}|${s.next}|${s.bhp}|${hero?.hp}|${k.r}|${k.o}|${s.k.filter(x => !x.out).length}|${k.lv}|${k.xp}|${k.cry}|${k.cd}|${s.rush}`;
        if (key !== hudKey) {
          hudKey = key;
          resEl.innerHTML = `<span>${icon('gold')}${k.g}</span><span>${icon('wood')}${k.w}</span><span>${icon('meat')}${k.m}</span><span class="tk-pop" title="Units / room">👥 ${k.pop}/${k.cap}</span>`;
          waveEl.innerHTML = s.ffa
            ? `<span>Everyone for themselves · <b>${s.k.filter(x => !x.out).length}</b> kingdoms left</span>`
            : `<span>${s.wave ? `Wave ${s.wave} · ` : ''}next attack in <b>${fmtTime(s.next)}</b></span><span class="tk-bhp" title="Black castle"><i style="width:${s.bhp}%"></i></span>`;
          if (s.rush) waveEl.innerHTML += `<span class="tk-rush">⛏️ Gold rush ×2 · ${s.rush}s</span>`;
          const lv = `<span class="tk-lv" title="Hero level">⭐ ${k.lv ?? 1}<span class="tk-xp"><i style="width:${k.xp ?? 0}%"></i></span></span>`;
          const cryEl = `<button class="tk-crybtn${k.cry ? ' on' : k.cd ? ' wait' : ''}" title="Battle cry (R)">📣 ${k.cry ? `${k.cry}s!` : k.cd ? `${k.cd}s` : 'Cry'}</button>`;
          heroEl.innerHTML = hero ? `${lv}<span class="tk-hp"><i style="width:${hero.hp}%"></i></span>${touchMode ? '' : cryEl}` : `<span class="tk-down">Back in ${Math.max(0, k.r)}…</span>`;
          const tc = root.querySelector<HTMLElement>('[data-t="cry"] span');
          if (tc) tc.textContent = k.cry ? `${k.cry}s!` : k.cd ? `${k.cd}s` : 'Cry';
          orderBtn.innerHTML = `${ORDER_ICON[k.o]} ${ORDER_TEXT[k.o]}`;
        }
      }
    };
    raf = requestAnimationFrame(frame);

    const onResize = () => ren?.resize();
    window.addEventListener('resize', onResize);
    showTitle();
    const stopKeep = autoKeep(remember);

    return () => {
      stopKeep();
      stopped = true;
      cancelAnimationFrame(raf);
      net?.close();
      badge?.remove();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      root.innerHTML = '';
    };
  },
};

export default game;

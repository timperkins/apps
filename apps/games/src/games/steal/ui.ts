// Steal! and Blocks: the screen, the controls and the glue to the network. Your own player walks on your own
// computer (so it feels quick); the host's Sim decides everything else. Looks and plays like Bed Wars.
// Blocks is Steal's survive version (match.mode 'blocks'): nobody fights, you last 5 nights together.
// Netcode (src/net/smooth.ts): snapshots and your position go on the fast lane, and friends draw everyone
// else a little in the past, sliding between the two snapshots around that moment.
import '../2p-games/style.css';
import './style.css';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { roundOver } from '../../hub/ocoins';
import { play, unlockAudio, isMuted, setMuted, type Sound } from '../2p-games/audio';
import { esc, type Match } from '../2p-games/match';
import { SnapBuffer, lerp, lerpById } from '../../net/smooth';
import { Renderer, itemIcon } from './render';
import {
  COLORS, DAY_LEN, FLAG, HOTBAR, MAX_HP, NIGHTS, REACH, SLOTS, START_HEARTS, Sim, WOLF_FOOD, dayNum, isNight,
  type Action, type Me, type MobView, type PlayerView, type Snap, type ToFriend,
} from './sim';
import { B, D, EYE, W, World, body, dirOf, liquid, overlaps, rayBody, step, type Body } from './world';
import { ITEM, RECIPES, breakTime, count, itemDef, type ItemId, type Recipe, type Slot, type Station } from './items';
import { gameFinished } from '../../lab';

const KEYS = (t: string) => `<kbd>WASD</kbd> walk · mouse look · <kbd>Space</kbd> jump or swim · <kbd>B</kbd> crouch · <b>left click</b> hit, or hold to mine · <b>right click</b> place a block, eat, feed a wolf, open a crafting table, or shoot your bow (hold and let go) · <kbd>1</kbd>–<kbd>0</kbd> or scroll to pick · <kbd>C</kbd> craft · <kbd>;</kbd> inventory · <kbd>E</kbd> eat · <kbd>N</kbd> map · <kbd>Q</kbd> drop · <kbd>M</kbd> shield · <kbd>T</kbd> ${t} · <kbd>J</kbd> auto jump on/off · <kbd>Esc</kbd> menu`;

const HELP = `
  <h2>💖 Steal!</h2>
  <p>A huge world, 300 blocks every way, for up to 6 players. Everyone starts with <b>${START_HEARTS} hearts 💖</b>. Beat someone and you <b>steal one of their hearts</b>. Run out of hearts and you’re out. Get all the hearts to win!</p>
  <ul>
    <li>⛏️ <b>Mine</b> anything and you get what you mined. Punch trees for logs, make planks, sticks and a <b>crafting table</b>, then tools. Stone needs a pickaxe, iron needs a stone pickaxe, gold and diamonds need an iron one.</li>
    <li>🔥 Build a <b>furnace</b> (8 stone) and <b>smelt</b> raw iron into ingots for better tools, swords and armor. Coal (or logs) is the fuel.</li>
    <li>🗺️ Make a <b>map</b> from 5 sugar cane, 1 feather and 2 stone at a crafting table, then press <kbd>N</kbd>.</li>
    <li>🐔 Beat chickens, cows and pigs for <b>feathers and food</b> (cook it in the furnace). Feed a <b>wolf</b> meat or a bone to <b>tame</b> it: it follows you and fights for you.</li>
    <li>🌙 <b>Monsters</b> come out at night and live in the caves. There are lakes, lava lakes, mountains, caves full of ores, and villages with chests to break open.</li>
    <li>💀 Die and come back: for <b>5 minutes you’re slower</b> (slower each time you die), and for <b>5 seconds a beam of light</b> shows everyone where you are. Everything you carried is left where you fell. Steal it back!</li>
    <li>🤫 Somebody in this game secretly does <b>double damage</b>. You’ll find out who at the end…</li>
  </ul>
  <p>${KEYS('taunt')}</p>`;

const BLOCKS_HELP = `
  <h2>🧱 Blocks</h2>
  <p>The same huge blocky world as Steal!, for up to 6 players, but <b>nobody fights</b>. You can’t hurt each other. Work together and <b>survive ${NIGHTS} nights</b>. Monsters get braver every night!</p>
  <ul>
    <li>⛏️ <b>Mine</b> anything and you get what you mined. Punch trees for logs, make planks, sticks and a <b>crafting table</b>, then tools. Stone needs a pickaxe, iron needs a stone pickaxe, gold and diamonds need an iron one.</li>
    <li>🔥 Build a <b>furnace</b> (8 stone), smelt iron for better tools and armor, and cook meat. Build a house before it gets dark!</li>
    <li>🌙 <b>Monsters</b> come out at night and live in the caves. Lava burns and big falls hurt.</li>
    <li>💥 Get destroyed and you come back right away at <b>full speed</b>, but you <b>drop 1 thing</b> from your bag where you fell. Go back and grab it!</li>
    <li>🐺 Tame wolves with meat or a bone. They follow you and fight monsters.</li>
    <li>☀️ When the sun comes up after night ${NIGHTS}, everyone wins. The best survivor got destroyed the fewest times.</li>
  </ul>
  <p>${KEYS('shout')}</p>`;

export function startGame(root: HTMLElement, match: Match): () => void {
  const survive = match.mode === 'blocks';
  const help = survive ? BLOCKS_HELP : HELP;
  if (!hasWebGL2()) return showNo3D(root, survive ? 'Blocks' : 'Steal!', () => match.quit());
  root.innerHTML = `
    <div class="bw st">
      <canvas class="bw-canvas"></canvas>
      <div class="bw-cross"></div>
      <div class="bw-charge" hidden><i></i></div>
      <div class="bw-top"><div class="st-me"></div><div class="bw-teams"></div></div>
      <div class="bw-btns"><button data-b="mute"></button><button data-b="menu">☰</button></div>
      <div class="bw-feed"></div>
      <div class="bw-hint" hidden></div>
      <div class="bw-banner" hidden></div>
      <div class="bw-bottom"><div class="bw-hearts"></div><div class="bw-hotbar"></div></div>
      <div class="bw-touch">
        <div class="bw-stick"><i></i></div>
        <div class="bw-tbtns">
          <button data-t="jump">⬆<span>Jump</span></button>
          <button data-t="use" class="big">⛏<span>Hit / mine</span></button>
          <button data-t="brk">🧱<span>Place</span></button>
          <button data-t="eat">🍗<span>Eat</span></button>
          <button data-t="craft">🛠️<span>Craft</span></button>
          <button data-t="inv">🎒<span>Bag</span></button>
          <button data-t="crouch">🧎<span>Crouch</span></button>
          <button data-t="map">🗺️<span>Map</span></button>
          <button data-t="shield">🛡️<span>Shield</span></button>
        </div>
      </div>
      <div class="bw-play" hidden><div><b>Click to play</b><small>Esc lets go of the mouse</small></div></div>
      <div class="bw-dim" hidden><div class="bw-panel"></div></div>
      <div class="bw-loading">Making the world…</div>
    </div>`;
  const $ = <E extends HTMLElement>(s: string) => root.querySelector<E>(s)!;
  const wrap = $('.bw'), canvas = $<HTMLCanvasElement>('.bw-canvas');
  const meEl = $('.st-me'), teamsEl = $('.bw-teams'), feedEl = $('.bw-feed'), hintEl = $('.bw-hint'), bannerEl = $('.bw-banner');
  const heartsEl = $('.bw-hearts'), hotbarEl = $('.bw-hotbar'), playEl = $('.bw-play');
  const dim = $('.bw-dim'), panel = $('.bw-panel'), muteBtn = $('[data-b="mute"]'), chargeEl = $('.bw-charge'), loadingEl = $('.bw-loading');
  const touch = matchMedia('(pointer: coarse)').matches;
  wrap.classList.toggle('touch', touch);

  const me = match.me;
  const names = new Map(match.players.map((p) => [p.slot, p.name]));
  let stopped = false;

  // ---------- the host runs the rules ----------
  const fromHost: ToFriend[] = [];
  const out = (slot: number, m: ToFriend) => {
    if (slot === -1) { match.broadcast(m); fromHost.push(m); }
    else if (slot === me) fromHost.push(m);
    else if (slot < 8) match.sendTo(slot, m);
  };
  const sim = match.host ? new Sim(match.seed, match.players, out, match.botLevel, survive) : null;
  const world = sim ? sim.w : new World(match.seed);
  const ren = new Renderer(canvas, world);
  ren.survive = survive;
  if (survive) root.querySelector('[data-t="use"] span')!.textContent = 'Mine';
  // friends: everyone else is drawn a little in the past, between the two snapshots around that moment
  const buf = new SnapBuffer<Snap>();
  for (const p of match.players) ren.setName(p.slot, p.name, p.look);

  const act = (a: Action) => { if (sim) sim.act(me, a); else match.send(a); };

  // ---------- my player ----------
  let pb: Body = body(W / 2, 120, D / 2);
  let yaw = 0, pitch = -0.1, life = 1, placed = false;
  let held = 0;
  let mine: Me = { t: 'me', inv: Array(SLOTS).fill(null), hp: MAX_HP, alive: true, out: false, respawn: 0, hearts: START_HEARTS, slow: 1, slowLeft: 0, beamLeft: 0, color: 0, fuel: 0 };
  let snap: Snap | null = null;
  let ended = false;

  // ---------- messages ----------
  function handle(m: ToFriend) {
    switch (m.t) {
      case 'S': {
        // the fast lane can bring them late or out of order: older ones are skipped
        if (!sim && !buf.push(m.time, m)) return;
        snap = m;
        ren.time = m.time;
        if (sim) { ren.syncPlayers(m.ps, me); ren.syncMobs(m.mobs, me); }
        ren.setDrops(m.drops); ren.setArrows(m.arrows);
        if (m.phase === 'over' && !ended) endScreen(m.winner, m.secret);
        else if (m.phase === 'play' && m.endless && ended && panelKind === 'end') { ended = false; panelKind = ''; dim.hidden = true; panel.innerHTML = ''; hudKey = ''; }
        return;
      }
      case 'me': {
        const was = mine;
        mine = m;
        if (was.alive && !m.alive && !m.out) { play('hurt'); closePanel(); }
        if (survive) { hudKey = ''; return; }
        if (!was.out && m.out) { play('lose'); banner('💔 No hearts left. You’re out!', 4000); feed('You can fly around and watch: WASD, Space to go up, B to go down.'); }
        if (was.hearts < m.hearts) banner(`💖 You stole a heart! You have ${m.hearts}.`, 2200);
        hudKey = '';
        return;
      }
      case 'B': if (!sim) for (const [x, y, z, b] of m.l) world.set(x, y, z, b); return;
      case 'tp': pb = body(m.x, m.y, m.z); life = m.life; placed = true; if (m.yaw !== undefined) { yaw = m.yaw; pitch = -0.15; } return;
      case 'kb': pb.kx += m.x; pb.kz += m.z; pb.vy = Math.max(pb.vy, m.y); pb.ground = false; return;
      case 'say': feed(m.m, m.c); return;
      case 'snd': {
        const global = !m.x && !m.y && !m.z;
        const d = global ? 0 : Math.hypot(m.x - pb.x, m.y - pb.y, m.z - pb.z);
        play(m.s as Sound, Math.max(0, 1 - d / 32));
        return;
      }
      case 'err': toast(m.m); play('no'); return;
      case 'names': for (const [sl, nm, look] of m.l) { names.set(sl, nm); ren.setName(sl, nm, look); } hudKey = ''; return;
      case 'bub': ren.bubble(m.slot, m.m); return;
    }
  }
  if (sim) {
    match.onMsg((from, m: Action) => { if (m && typeof m === 'object' && typeof m.t === 'string') sim.act(from, m); });
    match.onJoin((p) => { names.set(p.slot, p.name); ren.setName(p.slot, p.name, p.look); sim.addPlayer(p); });
    match.onLeave((slot) => sim.removePlayer(slot));
  } else {
    match.onMsg((_f, m: ToFriend) => handle(m));
    match.onLeave((slot) => { if (slot === 0 && !ended) { ended = true; showEnd('The host left', 'The game is over.'); } });
  }

  // ---------- little messages on screen ----------
  function feed(text: string, color?: number) {
    const el = document.createElement('div');
    el.className = 'bw-msg';
    el.innerHTML = esc(text);
    if (color !== undefined && color >= 0) el.style.borderLeftColor = COLORS[color].color;
    feedEl.prepend(el);
    while (feedEl.children.length > 6) feedEl.lastElementChild!.remove();
    setTimeout(() => el.remove(), 8000);
  }
  let toastT = 0;
  function toast(text: string) {
    hintEl.hidden = false; hintEl.textContent = text; hintEl.classList.add('warn');
    toastT = performance.now() + 2400;
  }
  let bannerT = 0;
  function banner(text: string, ms: number) { bannerEl.hidden = false; bannerEl.textContent = text; bannerT = performance.now() + ms; }

  // ---------- auto jump (a setting, remembered on this device) ----------
  let autoJump = false;
  try { autoJump = localStorage.getItem('steal-autojump') === '1'; } catch { /* ignore */ }
  const setAutoJump = (on: boolean) => {
    autoJump = on;
    try { localStorage.setItem('steal-autojump', on ? '1' : '0'); } catch { /* ignore */ }
    toast(on ? '🦘 Auto jump is on: walk into a step and you hop up it.' : 'Auto jump is off.');
    hintEl.classList.remove('warn');
  };
  const autoJumpBtn = () => `<button class="bw-btn ghost" data-a="autojump">🦘 Auto jump: <b>${autoJump ? 'On' : 'Off'}</b> <kbd>J</kbd></button>`;
  const bindAutoJump = () => {
    const b = panel.querySelector<HTMLElement>('[data-a="autojump"]');
    if (b) b.onclick = () => { setAutoJump(!autoJump); b.innerHTML = `🦘 Auto jump: <b>${autoJump ? 'On' : 'Off'}</b> <kbd>J</kbd>`; };
  };
  /** Is there a one-block step right where we're walking, with room to stand on top? */
  function stepAhead(fwd: number, side: number) {
    if (!pb.ground || pb.water || pb.lava || (!fwd && !side)) return false;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    let mx = -sin * fwd + cos * side, mz = -cos * fwd - sin * side;
    const m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m;
    const fy = Math.floor(pb.y + 0.01);
    if (world.solid(Math.floor(pb.x), fy + 2, Math.floor(pb.z))) return false; // no room to jump
    for (const off of [-0.25, 0, 0.25]) {
      const x = Math.floor(pb.x + mx * 0.6 - mz * off), z = Math.floor(pb.z + mz * 0.6 + mx * off);
      if (world.solid(x, fy, z) && !world.solid(x, fy + 1, z) && !world.solid(x, fy + 2, z)) return true;
    }
    return false;
  }

  // ---------- input ----------
  const keys = new Set<string>();
  let locked = false;
  let lmb = false, rmb = false, rmbRepeat = 0;
  let breakCell = '', breakT = 0;
  let bowT = -1;
  const stick = { x: 0, y: 0 };
  let touchJump = false, touchCrouch = false, touchShield = false;
  const crouching = () => keys.has('b') || touchCrouch;
  const hasShield = () => mine.inv.some((x) => x?.id === 'shield');
  const shielding = () => (keys.has('m') || touchShield) && hasShield() && playing();
  const panelOpen = () => !dim.hidden;

  function lock() { if (!touch && !locked && !ended) canvas.requestPointerLock?.(); }
  document.addEventListener('pointerlockchange', onLock);
  function onLock() {
    locked = document.pointerLockElement === canvas;
    if (!locked) { lmb = rmb = false; bowT = -1; keys.clear(); }
  }
  playEl.onclick = () => { unlockAudio(); lock(); };
  canvas.addEventListener('mousedown', (e) => {
    unlockAudio();
    if (!locked) { lock(); return; }
    if (e.button === 0) { lmb = true; leftClick(); }
    if (e.button === 2) { rmb = true; rmbRepeat = 0; if (heldId() === 'bow') bowT = 0; else rightClick(); }
  });
  window.addEventListener('mouseup', onMouseUp);
  function onMouseUp(e: MouseEvent) {
    if (e.button === 0) { lmb = false; breakT = 0; breakCell = ''; }
    if (e.button === 2) { rmb = false; releaseBow(); }
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousemove', (e) => {
    if (!locked) return;
    yaw -= e.movementX * 0.0025;
    pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * 0.0025));
  });
  canvas.addEventListener('wheel', (e) => { if (locked) { held = (held + (e.deltaY > 0 ? 1 : HOTBAR - 1)) % HOTBAR; hudKey = ''; } }, { passive: true });

  function onKey(e: KeyboardEvent) {
    if (stopped) return;
    const k = e.key.toLowerCase();
    if (e.type === 'keyup') { keys.delete(k); if (k === ' ' || k === 'z') keys.delete('jump'); return; }
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (k === 'escape') { if (panelOpen()) closePanel(); else openMenu(); return; }
    if (k === ';' || k === 'i') { e.preventDefault(); if (panelKind === 'inv') closePanel(); else openInventory(); return; }
    if (k === 'c') { if (panelKind === 'craft') closePanel(); else openCraft(); return; }
    if (k === 'n') { if (panelKind === 'map') closePanel(); else openMap(); return; }
    if (panelOpen()) return;
    if (k >= '0' && k <= '9') { held = k === '0' ? 9 : Number(k) - 1; hudKey = ''; return; }
    if (k === 'shift') { held = (held + 1) % HOTBAR; hudKey = ''; return; }
    if (k === 'e') { act({ t: 'eat' }); return; }
    if (k === 't') { act({ t: 'taunt' }); return; }
    if (k === 'j') { setAutoJump(!autoJump); return; }
    if (k === 'q') { if (heldSlot()) act({ t: 'toss', s: held }); return; }
    if (k === ' ' || k === 'z') { e.preventDefault(); keys.add('jump'); return; }
    keys.add(k);
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  const heldSlot = (): Slot => mine.inv[held] ?? null;
  const heldId = (): ItemId | null => heldSlot()?.id ?? null;
  const playing = () => snap?.phase === 'play' && mine.alive && !mine.out;
  const eye = () => ({ x: pb.x, y: pb.y + EYE, z: pb.z });

  function aim() {
    const d = dirOf(yaw, pitch), e = eye();
    const hit = world.raycast(e.x, e.y, e.z, d.x, d.y, d.z, REACH);
    const who = ren.pickPlayer(e.x, e.y, e.z, d.x, d.y, d.z, 3.6, rayBody);
    const closer = !hit || who.t < hit.t;
    return { d, e, hit, who: who.slot >= 0 && closer ? who.slot : -1, mob: who.mob >= 0 && closer ? who.mob : -1 };
  }

  /** Building at the edge: the empty spot in front of the block you stand on, when you aren't pointing at a block. */
  function edgeSpot() {
    const id = heldId();
    if (!id || itemDef(id).block === undefined || pitch > 0.15) return null;
    const m = Math.hypot(Math.sin(yaw), Math.cos(yaw));
    const dx = -Math.sin(yaw) / m, dz = -Math.cos(yaw) / m;
    const fy = Math.floor(pb.y + 0.01) - 1;
    for (const d of [0.7, 1.2]) {
      const x = Math.floor(pb.x + dx * d), z = Math.floor(pb.z + dz * d);
      const here = world.get(x, fy, z);
      if (here !== B.AIR && !liquid(here)) continue;
      const near = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].some(([a, b, c]) => world.solid(x + a, fy + b, z + c));
      if (near && !overlaps(x, fy, z, pb.x, pb.y, pb.z)) return { x, y: fy, z };
    }
    return null;
  }

  function leftClick() {
    if (panelOpen() || !playing() || shielding()) return;
    const a = aim();
    ren.swing = 1;
    if (a.who >= 0) { if (!survive) act({ t: 'hit', target: a.who }); play('swing', survive ? 0.3 : 0.6); return; }
    if (a.mob >= 0) { act({ t: 'hitMob', id: a.mob }); play('swing', 0.6); return; }
    // holding the button on a block mines it (in the game loop)
    if (!a.hit) play('swing', 0.4);
  }

  /** Right click: place a block, open a crafting table or furnace, feed a wolf, or eat. */
  function rightClick() {
    if (panelOpen() || !playing() || shielding()) return;
    const a = aim();
    const id = heldId();
    if (a.mob >= 0 && id && WOLF_FOOD.includes(id) && ren.mobKind(a.mob) === 'wolf') { ren.swing = 1; act({ t: 'hitMob', id: a.mob }); return; }
    if (a.hit && (a.hit.b === B.TABLE || a.hit.b === B.FURNACE) && !crouching()) { openCraft(); return; }
    if (a.who >= 0 || a.mob >= 0) return;
    ren.swing = 1;
    if (a.hit && id && itemDef(id).block !== undefined) { placeAt(a.hit.x + a.hit.nx, a.hit.y + a.hit.ny, a.hit.z + a.hit.nz); return; }
    const edge = edgeSpot();
    if (edge) { placeAt(edge.x, edge.y, edge.z); return; }
    if (id && itemDef(id).food) { act({ t: 'eat' }); return; }
    play('swing', 0.4);
  }

  function placeAt(x: number, y: number, z: number) {
    const cur = world.get(x, y, z);
    if (!(cur === B.AIR || liquid(cur)) || !world.in(x, y, z)) return;
    if (overlaps(x, y, z, pb.x, pb.y, pb.z)) return;
    const s = heldSlot();
    if (!s || itemDef(s.id).block === undefined) return;
    act({ t: 'place', x, y, z, s: held });
    if (!sim) { world.set(x, y, z, itemDef(s.id).block!); s.n--; if (s.n <= 0) mine.inv[held] = null; hudKey = ''; }
    play('place', 0.7);
  }

  function releaseBow() {
    if (bowT < 0) return;
    const pw = Math.min(1, bowT / 0.9);
    bowT = -1;
    chargeEl.hidden = true;
    if (!playing() || heldId() !== 'bow') return;
    const d = dirOf(yaw, pitch);
    act({ t: 'shoot', dx: d.x, dy: d.y, dz: d.z, pw });
  }

  /** Is a crafting table (or furnace) close enough? */
  function nearStation(at: Station) {
    if (at === 'hand') return true;
    const want = at === 'table' ? B.TABLE : B.FURNACE;
    const x0 = Math.floor(pb.x), y0 = Math.floor(pb.y), z0 = Math.floor(pb.z);
    for (let dx = -4; dx <= 4; dx++) for (let dy = -2; dy <= 3; dy++) for (let dz = -4; dz <= 4; dz++) if (world.get(x0 + dx, y0 + dy, z0 + dz) === want) return true;
    return false;
  }

  // ---------- touch ----------
  const cleanups: (() => void)[] = [];
  if (touch) {
    const stickEl = $('.bw-stick'), knob = stickEl.querySelector('i')!;
    let sid = -1, lookId = -1, lx = 0, ly = 0;
    stickEl.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sid = t.identifier; e.preventDefault(); moveStick(t); }, { passive: false });
    const moveStick = (t: Touch) => {
      const r = stickEl.getBoundingClientRect();
      let x = (t.clientX - r.left - r.width / 2) / (r.width / 2), y = (t.clientY - r.top - r.height / 2) / (r.height / 2);
      const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      stick.x = x; stick.y = y;
      knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
    };
    canvas.addEventListener('touchstart', (e) => { unlockAudio(); for (const t of Array.from(e.changedTouches)) if (lookId < 0) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; } e.preventDefault(); }, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    function onTouchMove(e: TouchEvent) {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === sid) moveStick(t);
        if (t.identifier === lookId) {
          yaw -= (t.clientX - lx) * 0.006; pitch = Math.max(-1.55, Math.min(1.55, pitch - (t.clientY - ly) * 0.006));
          lx = t.clientX; ly = t.clientY;
        }
      }
    }
    function onTouchEnd(e: TouchEvent) {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === sid) { sid = -1; stick.x = stick.y = 0; knob.style.transform = ''; }
        if (t.identifier === lookId) lookId = -1;
      }
    }
    cleanups.push(() => { window.removeEventListener('touchmove', onTouchMove); window.removeEventListener('touchend', onTouchEnd); window.removeEventListener('touchcancel', onTouchEnd); });
    root.querySelectorAll<HTMLElement>('[data-t]').forEach((b) => {
      const k = b.dataset.t!;
      b.addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation(); unlockAudio();
        if (k === 'jump') touchJump = true;
        if (k === 'crouch') { touchCrouch = !touchCrouch; b.classList.toggle('on', touchCrouch); }
        if (k === 'shield') touchShield = true;
        if (k === 'use') { lmb = true; leftClick(); }
        if (k === 'brk') { rmb = true; rmbRepeat = 0; if (heldId() === 'bow') bowT = 0; else rightClick(); }
        if (k === 'eat') act({ t: 'eat' });
        if (k === 'craft') openCraft();
        if (k === 'inv') openInventory();
        if (k === 'map') openMap();
      }, { passive: false });
      b.addEventListener('touchend', (e) => {
        e.preventDefault();
        if (k === 'jump') touchJump = false;
        if (k === 'shield') touchShield = false;
        if (k === 'use') { lmb = false; breakT = 0; breakCell = ''; }
        if (k === 'brk') { rmb = false; releaseBow(); }
      });
    });
  }

  // ---------- panels ----------
  let panelKind: '' | 'menu' | 'inv' | 'craft' | 'map' | 'end' = '';
  function openPanel(kind: typeof panelKind, html: string, bind: () => void) {
    panelKind = kind;
    dim.hidden = false;
    panel.innerHTML = html;
    panel.className = `bw-panel bw-p-${kind}`;
    if (locked) document.exitPointerLock();
    bind();
  }
  function closePanel() {
    if (panelKind === 'end') return;
    dim.hidden = true; panelKind = ''; panel.innerHTML = '';
    lock();
  }
  dim.onclick = (e) => { if (e.target === dim && panelKind !== 'end') closePanel(); };

  const nameHtml = () => `<label class="bw-name">Your name <input maxlength="16" value="${esc(names.get(me) ?? '')}"></label>`;
  function bindName() {
    const inp = panel.querySelector<HTMLInputElement>('.bw-name input');
    if (!inp) return;
    const save = () => {
      const nm = inp.value.replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!nm || nm === names.get(me)) return;
      try { localStorage.setItem('2p-name', nm); } catch { /* ignore */ }
      act({ t: 'name', name: nm });
    };
    inp.onchange = save;
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { save(); inp.blur(); } };
  }
  function openMenu() {
    openPanel('menu', `${nameHtml()}${autoJumpBtn()}${help}
      <button class="bw-btn" data-a="close">Keep playing</button>
      <button class="bw-btn ghost" data-a="leave">Leave the game</button>`, () => {
      bindName(); bindAutoJump();
      panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => { panel.querySelector<HTMLInputElement>('.bw-name input')?.dispatchEvent(new Event('change')); closePanel(); };
      panel.querySelector<HTMLElement>('[data-a="leave"]')!.onclick = () => match.quit();
    });
  }

  const iconHtml = (id: ItemId) => { const img = itemIcon(id); return img ? `<img src="${img}" alt="">` : `<span>${ITEM[id].icon}</span>`; };
  const slotHtml = (s: Slot, i: number, sel: boolean) => {
    if (!s) return `<button class="bw-slot${sel ? ' sel' : ''}" data-s="${i}">${i < HOTBAR ? `<kbd>${(i + 1) % 10}</kbd>` : ''}</button>`;
    return `<button class="bw-slot${sel ? ' sel' : ''}" data-s="${i}" title="${ITEM[s.id].name}">${i < HOTBAR ? `<kbd>${(i + 1) % 10}</kbd>` : ''}${iconHtml(s.id)}${s.n > 1 ? `<b>${s.n}</b>` : ''}</button>`;
  };

  let pickA = -1;
  let invKey = '';
  function openInventory() {
    pickA = -1;
    const draw = () => {
      invKey = JSON.stringify(mine.inv);
      openPanel('inv', `<h2>🎒 Inventory</h2><p class="bw-sub">Click a thing, then click where to put it. The bottom row is your hotbar.</p>
        <div class="bw-grid">${mine.inv.slice(HOTBAR).map((s, i) => slotHtml(s, i + HOTBAR, pickA === i + HOTBAR)).join('')}</div>
        <div class="bw-grid hb">${mine.inv.slice(0, HOTBAR).map((s, i) => slotHtml(s, i, pickA === i)).join('')}</div>
        <p class="bw-sub st-picked">${pickA >= 0 && mine.inv[pickA] ? `Moving: <b>${ITEM[mine.inv[pickA]!.id].name}</b>` : '&nbsp;'}</p>
        <div class="bw-row2"><button class="bw-btn" data-a="close">Done <kbd>;</kbd></button><button class="bw-btn ghost" data-a="craft">🛠️ Craft <kbd>C</kbd></button></div>`, () => {
        panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => closePanel();
        panel.querySelector<HTMLElement>('[data-a="craft"]')!.onclick = () => openCraft();
        panel.querySelectorAll<HTMLElement>('[data-s]').forEach((b) => b.onclick = () => {
          const i = Number(b.dataset.s);
          play('click');
          if (pickA < 0) { if (mine.inv[i]) pickA = i; }
          else {
            if (pickA !== i) { act({ t: 'swap', a: pickA, b: i }); const x = mine.inv[pickA]; mine.inv[pickA] = mine.inv[i]; mine.inv[i] = x; }
            pickA = -1;
          }
          draw();
        });
      });
    };
    draw();
  }

  let craftKey = '';
  function openCraft() {
    const draw = () => {
      const near = { hand: true, table: nearStation('table'), furnace: nearStation('furnace') };
      craftKey = JSON.stringify([mine.inv, near]);
      const groups = [...new Set(RECIPES.map((r) => r.group))];
      const has = (r: Recipe) => r.need.every(([id, n]) => count(mine.inv, id) >= n);
      // things you could make right now come first in each group
      const card = (r: Recipe) => {
        const ok = has(r), here = near[r.at];
        return `<button class="bw-offer st-rec${ok && here ? '' : ' no'}" data-r="${r.id}">
          <span class="bw-oic">${iconHtml(r.out)}</span>
          <b>${ITEM[r.out].name}${r.n > 1 ? ` ×${r.n}` : ''}</b>
          <small>${r.need.map(([id, n]) => `<i class="${count(mine.inv, id) >= n ? 'ok' : ''}">${n} ${ITEM[id].name.toLowerCase()}</i>`).join(', ')}</small>
          <em>${r.at === 'table' ? `🪵 Crafting table${here ? '' : ' (go to one)'}` : r.at === 'furnace' ? `🔥 Furnace + fuel${here ? '' : ' (go to one)'}` : '✋ By hand'}</em></button>`;
      };
      openPanel('craft', `<h2>🛠️ Crafting</h2>
        <p class="bw-sub">${near.table ? '🪵 You’re at a crafting table.' : 'Some things need a <b>crafting table</b> nearby (4 planks).'} ${near.furnace ? '🔥 You’re at a furnace.' : 'Smelting needs a <b>furnace</b> (8 stone).'} Shift-click to make as many as you can.</p>
        ${groups.map((g) => `<h3 class="st-h3">${g}</h3><div class="bw-offers">${RECIPES.filter((r) => r.group === g).sort((a, b) => Number(has(b) && near[b.at]) - Number(has(a) && near[a.at])).map(card).join('')}</div>`).join('')}
        <div class="bw-row2"><button class="bw-btn" data-a="close">Done <kbd>C</kbd></button><button class="bw-btn ghost" data-a="inv">🎒 Inventory</button></div>`, () => {
        panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => closePanel();
        panel.querySelector<HTMLElement>('[data-a="inv"]')!.onclick = () => openInventory();
        panel.querySelectorAll<HTMLElement>('[data-r]').forEach((b) => b.onclick = (e) => { act({ t: 'craft', id: b.dataset.r!, n: e.shiftKey ? 64 : 1 }); play('click'); });
      });
      panel.scrollTop = scroll;
    };
    let scroll = 0;
    craftRedraw = () => { scroll = panel.scrollTop; draw(); };
    draw();
  }
  let craftRedraw: (() => void) | null = null;

  // the map: drawn once from the shape of the land, with you and your wolves on top
  let mapImg: HTMLCanvasElement | null = null;
  function openMap() {
    if (!mine.inv.some((s) => s?.id === 'map')) { toast('You need a map! Craft one from 5 sugar cane, 1 feather and 2 stone at a crafting table.'); return; }
    if (!mapImg) {
      mapImg = document.createElement('canvas'); mapImg.width = W; mapImg.height = D;
      const c = mapImg.getContext('2d')!;
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { c.fillStyle = world.mapColor(x, z); c.fillRect(x, z, 1, 1); }
    }
    openPanel('map', `<h2>🗺️ Map</h2><canvas class="st-map" width="${W * 2}" height="${D * 2}"></canvas>
      <p class="bw-sub">▲ You · 🐺 your wolves · 🏠 villages${survive ? '' : ' · beams of light show people who just came back'}.</p>
      <button class="bw-btn" data-a="close">Done <kbd>N</kbd></button>`, () => {
      panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => closePanel();
      drawMap();
    });
  }
  function drawMap() {
    const cv = panel.querySelector<HTMLCanvasElement>('.st-map');
    if (!cv || !mapImg) return;
    const c = cv.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.drawImage(mapImg, 0, 0, W * 2, D * 2);
    c.font = '18px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const v of world.villages) c.fillText('🏠', v.x * 2, v.z * 2);
    for (const m of snap?.mobs ?? []) if (m[7] === me) c.fillText('🐺', m[2] * 2, m[4] * 2);
    for (const p of snap?.ps ?? []) if (p[0] !== me && p[8] & FLAG.beam) { c.fillStyle = COLORS[p[1]].color; c.fillRect(p[2] * 2 - 3, 0, 6, D * 2); }
    c.save(); c.translate(pb.x * 2, pb.z * 2); c.rotate(-yaw);
    c.fillStyle = COLORS[mine.color].color; c.strokeStyle = '#000'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 8); c.lineTo(-7, 8); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }

  function showEnd(title: string, text: string, more = false) {
    openPanel('end', `<h2>${title}</h2>${text}${more ? (sim ? '<button class="bw-btn" data-a="more">🌍 Keep playing in this world</button>' : '<p>The host can keep this world going.</p>') : ''}<button class="bw-btn" data-a="go">Back to 2p Games</button>`, () => {
      panel.querySelector<HTMLElement>('[data-a="more"]')?.addEventListener('click', () => act({ t: 'more' }));
      panel.querySelector<HTMLElement>('[data-a="go"]')!.onclick = () => match.quit();
    });
  }
  function endScreen(winner: number, secret: number) {
    ended = true;
    gameFinished(survive ? 'win' : winner === me ? 'win' : 'loss');
    roundOver(survive || winner === me, match.solo ? [0, 0, 1, 2][match.botLevel] : 0);
    if (survive) {
      play('win');
      const rows = (snap?.score ?? []).sort((a, b) => a[3] - b[3] || b[1] - a[1]).map(([slot, k, , d]) => `<tr><td>${esc(names.get(slot) ?? 'Player')}${slot === winner ? ' 🏅' : ''}</td><td>${d}</td><td>${k}</td></tr>`).join('');
      showEnd(`☀️ You survived ${NIGHTS} nights!`,
        `<p>${winner >= 0 ? `🏅 Best survivor: <b>${esc(names.get(winner) ?? 'Someone')}</b>${winner === me ? ' (that’s you!)' : ''}` : ''}</p>
        <table class="bw-score"><tr><th></th><th>💥 Destroyed</th><th>🧟 Monsters</th></tr>${rows}</table>`, true);
      return;
    }
    const won = winner === me;
    play(won ? 'win' : 'lose');
    const rows = (snap?.score ?? []).sort((a, b) => b[2] - a[2]).map(([slot, k, h, d]) => `<tr><td>${esc(names.get(slot) ?? 'Player')}${slot === secret ? ' 🤫' : ''}</td><td>${h}</td><td>${k}</td><td>${d}</td></tr>`).join('');
    showEnd(winner >= 0 ? `🏆 ${esc(names.get(winner) ?? 'Someone')} wins!${won ? ' That’s you!' : ''}` : 'Game over',
      `<table class="bw-score"><tr><th></th><th>💖 Hearts</th><th>Beat</th><th>Died</th></tr>${rows}</table>
      ${secret >= 0 ? `<p>🤫 The secret: <b>${esc(names.get(secret) ?? 'Someone')}</b> did double damage the whole game!</p>` : ''}`, true);
  }

  // ---------- the screen ----------
  let hudKey = '';
  function drawHud() {
    const s = snap;
    const night = s ? isNight(s.time) : false;
    const day = s ? dayNum(s.time) : 1;
    const key = JSON.stringify([mine.inv, mine.hp, mine.hearts, held, mine.slowLeft > 0 ? Math.ceil(mine.slowLeft / 5) : 0, mine.slow, mine.beamLeft, mine.out, night, day, s?.ps.map((p) => [p[0], p[10], p[8] & (FLAG.out | FLAG.beam)]), survive ? s?.score : 0]);
    if (key === hudKey) return;
    hudKey = key;
    let h = '';
    for (let i = 0; i < 10; i++) { const v = mine.hp - i * 2; h += `<i class="${v >= 2 ? 'f' : v >= 1 ? 'h' : 'e'}"></i>`; }
    heartsEl.innerHTML = h;
    hotbarEl.innerHTML = mine.inv.slice(0, HOTBAR).map((x, i) => slotHtml(x, i, i === held)).join('');
    hotbarEl.querySelectorAll<HTMLElement>('[data-s]').forEach((b) => b.onclick = () => { held = Number(b.dataset.s); hudKey = ''; });
    if (survive) {
      // night N is the end of day N; the game ends the morning after night NIGHTS
      const left = s ? Math.max(0, Math.ceil((NIGHTS * DAY_LEN - s.time) / 60)) : NIGHTS * DAY_LEN / 60;
      meEl.innerHTML = `<span class="st-hearts" style="--c:${COLORS[mine.color].color}">${s?.endless ? `${night ? '🌙 Night' : '☀️ Day'} ${day}` : night ? `🌙 Night ${Math.min(NIGHTS, day)} of ${NIGHTS}` : `☀️ Day ${Math.min(NIGHTS + 1, day)}`}</span>
        <span>${s?.endless ? '🌍 Playing on for fun' : `⏳ ${left} min till the sun comes up for good`}</span>`;
      if (s) {
        const sc = new Map(s.score.map((x) => [x[0], x]));
        teamsEl.innerHTML = s.ps.filter((p) => !(p[8] & FLAG.out)).map((p) => {
          const x = sc.get(p[0]);
          return `<span class="${p[0] === me ? 'mine' : ''}" style="--c:${COLORS[p[1]].color}"><b>${esc(names.get(p[0]) ?? 'Player')}</b> 💥${x?.[3] ?? 0} 🧟${x?.[1] ?? 0}</span>`;
        }).join('');
      }
      if (panelKind === 'inv') { const k = JSON.stringify(mine.inv); if (k !== invKey) { invKey = k; openInventory(); } }
      return;
    }
    const mm = Math.floor(mine.slowLeft / 60), ss = String(mine.slowLeft % 60).padStart(2, '0');
    meEl.innerHTML = `<span class="st-hearts" style="--c:${COLORS[mine.color].color}">💖 ${mine.hearts}</span>
      <span>${night ? '🌙 Night' : '☀️ Day'}</span>
      ${mine.slowLeft > 0 ? `<span class="st-slow">🐢 ${Math.round(mine.slow * 100)}% speed · ${mm}:${ss}</span>` : ''}
      ${mine.beamLeft > 0 ? '<span class="st-beam">🔦 Everyone can see you!</span>' : ''}`;
    if (s) {
      teamsEl.innerHTML = [...s.ps].sort((a, b) => b[10] - a[10]).map((p) => {
        const outP = (p[8] & FLAG.out) !== 0;
        return `<span class="${outP ? 'gone' : ''}${p[0] === me ? ' mine' : ''}" style="--c:${COLORS[p[1]].color}"><b>${esc(names.get(p[0]) ?? 'Player')}</b> 💖${p[10]}${p[8] & FLAG.beam ? ' 🔦' : ''}</span>`;
      }).join('');
    }
    if (panelKind === 'inv') { const k = JSON.stringify(mine.inv); if (k !== invKey) { invKey = k; openInventory(); } }
  }

  // ---------- the clock ----------
  let last = performance.now(), sendAcc = 0, snapAcc = 0, meAcc = 0, raf = 0, craftT = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__st = { sim, world, ren, look: (y: number, p: number) => { yaw = y; pitch = p; }, pos: () => ({ ...pb, yaw, pitch }), click: leftClick, mine: () => mine, hold: (i: number) => { held = i; }, lmb: (v: boolean) => { lmb = v; }, rmb: (v: boolean) => { rmb = v; }, right: () => rightClick(), tp: (x: number, y: number, z: number) => { pb = body(x, y, z); } };
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (sim) {
      sim.update(dt);
      sim.flushBlocks();
      snapAcc += dt; meAcc += dt;
      // snapshots go on the fast lane: the next one replaces a lost one
      if (snapAcc >= 0.05) { snapAcc = 0; const s = sim.snapshot(); match.broadcastFast(s); fromHost.push(s); }
      for (const p of sim.players.values()) {
        if (p.bot) continue;
        if (p.dirty || meAcc >= 0.5) { p.dirty = false; out(p.slot, sim.meFor(p)); }
      }
      if (meAcc >= 0.5) meAcc = 0;
    }
    for (const m of fromHost.splice(0)) handle(m);
    if (!sim) {
      const sm = buf.sample();
      if (sm) {
        ren.syncPlayers(lerpById(sm.a.ps, sm.b.ps, sm.f, (p) => p[0], mixPlayer), me);
        ren.syncMobs(lerpById(sm.a.mobs, sm.b.mobs, sm.f, (m) => m[0], mixMob), me);
      }
    }

    // walk, swim, or fly about if you're out
    const free = placed && (playing() || mine.out);
    const opts = { guard: crouching() && !mine.out ? 'crouch' as const : undefined, slow: (shielding() ? 0.45 : 1) * (mine.slowLeft > 0 ? mine.slow : 1), ghost: mine.out, fly: (keys.has('jump') || touchJump ? 1 : 0) - (crouching() ? 1 : 0) };
    if (free && !panelOpen()) {
      let fwd = stick.y ? -stick.y : 0, side = stick.x;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
      if (keys.has('a') || keys.has('arrowleft')) side -= 1;
      if (keys.has('d') || keys.has('arrowright')) side += 1;
      const hop = autoJump && !mine.out && !crouching() && stepAhead(fwd, side);
      step(world, pb, dt, fwd, side, yaw, keys.has('jump') || touchJump || hop, opts);
    } else if (free) step(world, pb, dt, 0, 0, yaw, false, { ...opts, fly: 0 });
    if (free && pb.landed > 3.5 && playing()) act({ t: 'fall', d: +pb.landed.toFixed(1) });
    sendAcc += dt;
    if (sendAcc >= 0.05 && free) {
      sendAcc = 0;
      // your position goes on the fast lane (the next one replaces it)
      const p: Action = { t: 'p', x: +pb.x.toFixed(3), y: +pb.y.toFixed(3), z: +pb.z.toFixed(3), yw: +yaw.toFixed(3), pt: +pitch.toFixed(3), h: held, l: life, sh: shielding() ? 1 : 0, c: crouching() ? 1 : 0 };
      if (sim) act(p); else match.sendFast(p);
    }

    // what you're looking at, mining, placing
    let target: { x: number; y: number; z: number } | null = null, crack = 0;
    if (playing() && !panelOpen()) {
      const a = aim();
      if (a.hit) target = a.hit;
      const id = heldId();
      const edge = !a.hit ? edgeSpot() : null;
      if (edge) target = edge;
      if (lmb && a.hit && a.who < 0 && a.mob < 0) {
        const need = breakTime(a.hit.b, id);
        if (need < Infinity) {
          const cell = `${a.hit.x},${a.hit.y},${a.hit.z}`;
          if (cell !== breakCell) { breakCell = cell; breakT = 0; }
          breakT += dt;
          crack = Math.min(1, breakT / need);
          if (breakT >= need) {
            act({ t: 'break', x: a.hit.x, y: a.hit.y, z: a.hit.z });
            if (!sim) world.set(a.hit.x, a.hit.y, a.hit.z, B.AIR);
            play('break', 0.8);
            breakT = 0; breakCell = '';
          }
          if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) ren.swing = 1;
        }
      } else if (!lmb) { breakT = 0; breakCell = ''; }
      // keep holding right click to keep building
      if (rmb && id !== 'bow') { rmbRepeat += dt; if (rmbRepeat > 0.25 && id && itemDef(id).block !== undefined) { rmbRepeat = 0; rightClick(); } }
      // keep swinging at people and animals while the button is held
      if (lmb && (a.who >= 0 || a.mob >= 0) && Math.floor(now / 400) !== Math.floor((now - dt * 1000) / 400)) leftClick();
      if (bowT >= 0) { bowT += dt; chargeEl.hidden = false; chargeEl.querySelector('i')!.style.width = `${Math.min(100, bowT / 0.9 * 100)}%`; }
      if (now > toastT) {
        hintEl.classList.remove('warn');
        const kind = a.mob >= 0 ? ren.mobKind(a.mob) : null;
        if (kind === 'wolf' && !ren.mobTamed(a.mob)) { hintEl.hidden = false; hintEl.innerHTML = id && WOLF_FOOD.includes(id) ? `${touch ? 'Tap 🧱' : 'Right click'} to feed the wolf and tame it` : `A wolf! Hold meat or a bone and ${touch ? 'tap 🧱' : 'right click'} to tame it`; }
        else if (a.hit && (a.hit.b === B.TABLE || a.hit.b === B.FURNACE)) { hintEl.hidden = false; hintEl.innerHTML = `${touch ? 'Tap 🛠️ or 🧱' : 'Press <kbd>C</kbd> or right click'} to ${a.hit.b === B.TABLE ? 'craft' : 'smelt'}`; }
        else if (a.hit && a.hit.b === B.CHEST) { hintEl.hidden = false; hintEl.innerHTML = `Hold ${touch ? '⛏' : 'left click'} to break the chest open`; }
        else if (a.hit && lmb && breakTime(a.hit.b, id) > 4) { hintEl.hidden = false; hintEl.innerHTML = 'That takes ages by hand. Craft a better tool!'; }
        else hintEl.hidden = true;
      }
    } else if (now > toastT) { hintEl.classList.remove('warn'); hintEl.hidden = true; }
    if (!playing()) chargeEl.hidden = true;

    if (snap?.phase === 'play' && !mine.alive && !mine.out) { bannerEl.hidden = false; bannerEl.textContent = survive ? `💥 You were destroyed! Back in ${mine.respawn}…` : `💀 You died! Back in ${mine.respawn}…`; bannerT = now + 300; }
    if (now > bannerT) bannerEl.hidden = true;
    if (panelKind === 'map') drawMap();
    craftT -= dt;
    if (panelKind === 'craft' && craftRedraw && craftT <= 0) {
      craftT = 0.3;
      const k = JSON.stringify([mine.inv, { hand: true, table: nearStation('table'), furnace: nearStation('furnace') }]);
      if (k !== craftKey) craftRedraw();
    }

    playEl.hidden = touch || locked || panelOpen() || ended;
    ren.showHand = playing();
    ren.viewHeld = ren.showHand ? heldId() : null;
    ren.viewShield = ren.showHand && shielding();
    ren.underwater = world.get(pb.x, pb.y + EYE, pb.z) === B.WATER;
    ren.setTarget(target, crack);
    ren.setCamera(pb.x, pb.y - (crouching() && free && !mine.out ? 0.3 : 0), pb.z, yaw, pitch);
    ren.render(dt);
    if (placed && loadingEl.isConnected) loadingEl.remove();
    drawHud();
    muteBtn.textContent = isMuted() ? '🔇' : '🔊';
  };
  raf = requestAnimationFrame(loop);

  muteBtn.onclick = () => { setMuted(!isMuted()); };
  $('[data-b="menu"]').onclick = () => openMenu();
  const onResize = () => ren.resize();
  window.addEventListener('resize', onResize);
  openPanel('menu', `${nameHtml()}${autoJumpBtn()}${help}<button class="bw-btn" data-a="close">Let’s go!</button>`, () => {
    bindName(); bindAutoJump();
    panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => { panel.querySelector<HTMLInputElement>('.bw-name input')?.dispatchEvent(new Event('change')); unlockAudio(); closePanel(); };
  });

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('pointerlockchange', onLock);
    if (document.pointerLockElement) document.exitPointerLock();
    cleanups.forEach((f) => f());
    ren.dispose();
    root.innerHTML = '';
  };
}

/** Turning the short way round. */
const lerpAngle = (a: number, b: number, f: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * f; };
function mixPlayer(a: PlayerView, b: PlayerView, f: number): PlayerView {
  // someone who just came back (or got teleported) jumps instead of sliding across the world
  if (Math.abs(a[2] - b[2]) + Math.abs(a[4] - b[4]) > 8) return b;
  const o = b.slice() as PlayerView;
  o[2] = lerp(a[2], b[2], f); o[3] = lerp(a[3], b[3], f); o[4] = lerp(a[4], b[4], f);
  o[5] = lerpAngle(a[5], b[5], f); o[6] = lerp(a[6], b[6], f);
  return o;
}
function mixMob(a: MobView, b: MobView, f: number): MobView {
  if (Math.abs(a[2] - b[2]) + Math.abs(a[4] - b[4]) > 8) return b;
  const o = b.slice() as MobView;
  o[2] = lerp(a[2], b[2], f); o[3] = lerp(a[3], b[3], f); o[4] = lerp(a[4], b[4], f);
  o[5] = lerpAngle(a[5], b[5], f);
  return o;
}

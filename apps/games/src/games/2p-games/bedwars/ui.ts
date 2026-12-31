// Bed Wars: the screen, the controls and the glue to the network. Your own player walks on your own
// computer (so it feels quick); the host's Sim decides everything else.
import { play, unlockAudio, isMuted, setMuted, type Sound } from '../audio';
import { esc, type Match } from '../match';
import { hasWebGL2, showNo3D } from '../../../hub/webgl';
import { roundOver } from '../../../hub/ocoins';
import { Renderer, itemIcon } from './render';
import { Parkour } from './parkour';
import {
  FLAG, HOTBAR, ITEM, LEATHER, MAX_HP, REACH, RES, SHOPS, SLOTS, Sim, blockOf,
  type Action, type ItemId, type Me, type Res, type Slot, type Snap, type ToFriend,
} from './sim';
import { B, D, EYE, NT, TEAMS, W, World, body, breakTime, dirOf, isBed, bedTeam, overlaps, rayBody, step, type Body } from './world';
import { gameFinished } from '../../../lab';

const HELP = `
  <h2>🛏️ Bed Wars</h2>
  <p>Six islands, up to six teams. Every team has a <b>bed</b>. While your bed is safe you come back 5 seconds after you die. If it gets broken, it’s <b>sudden death</b>: die again and you’re out. The last team left wins.</p>
  <ul>
    <li>⬜🟨 Your base has an <b>iron &amp; gold spawner</b> (1 iron a second, 1 gold every 5 seconds). Stand on it to pick them up.</li>
    <li>💎 The small islands between the bases make a <b>diamond</b> every 20 seconds, and the middle island makes an <b>emerald</b> every 40 seconds. Buy a <b>spawner capturer</b> (25 emeralds) and click a spawner with it so only your team can pick up from it; a <b>canceller</b> (10 emeralds) frees it again.</li>
    <li>🧑‍🌾 Two <b>shopkeepers</b> stand inside your shelter: one takes iron &amp; gold, the other diamonds &amp; emeralds. Walk up and press <kbd>F</kbd> (or click them).</li>
    <li>🍏 Behind your shelter is a <b>golden apple chest</b> that never runs out. But if another team opens it, it’s empty for the rest of the battle!</li>
    <li>🧱 Buy wool and place blocks to <b>bridge</b> to other islands, build towers, and cover your bed. Crouch at the edge and click the empty spot in front of you to keep building.</li>
    <li>⚔️ Beat someone and you get <b>one random thing</b> from their inventory. A <b>shield</b> (20 emeralds) blocks attacks from the front while you hold <kbd>M</kbd>.</li>
    <li>🧥 <b>Leather armor</b> (10 iron) comes in any colour, even another team’s, so you can blend in.</li>
    <li>🌙 Every 6 minutes <b>night</b> comes for a minute and a half. Wild <b>phantoms</b> with green eyes swoop down and bite anyone who isn’t in their own shelter (half a heart). Hit them back! Or press <kbd>F</kbd> next to one to <b>jump on</b> and fly it (look where you want to go). Land it on your own bed and it falls asleep; the next night it wakes up <b>tamed</b> and guards your base. If it gets hurt it rests in your bed for 3 minutes. Two tamed phantoms have a baby after a day, then another every 6 days.</li>
    <li>👻 Out of the game? You’re a ghost for 3 seconds, then you go to the <b>battle arena</b> and the never-ending <b>parkour</b> course (ladders, cobwebs, pressure plates and pistons).</li>
  </ul>
  <p><kbd>WASD</kbd> walk · mouse look · <kbd>Z</kbd> or <kbd>Space</kbd> jump · <kbd>B</kbd> crouch (slower, but you can’t fall off) · <b>left click</b> place a block or hit · <b>right click</b> break a block (hold) or shoot your bow (hold and let go) · <kbd>1</kbd>–<kbd>0</kbd> or <kbd>Shift</kbd> change what you’re holding · <kbd>M</kbd> hold up your shield · <kbd>E</kbd> eat a golden apple · <kbd>T</kbd> taunt · <kbd>;</kbd> inventory · <kbd>F</kbd> shop or chest · <kbd>Esc</kbd> menu</p>`;

const TEAM_LIST = Array.from({ length: NT }, (_, i) => i);

export function startGame(root: HTMLElement, match: Match): () => void {
  if (!hasWebGL2()) return showNo3D(root, 'Bed Wars', () => match.quit());
  root.innerHTML = `
    <div class="bw">
      <canvas class="bw-canvas"></canvas>
      <div class="bw-cross"></div>
      <div class="bw-charge" hidden><i></i></div>
      <div class="bw-top"><div class="bw-res"></div><div class="bw-teams"></div><div class="bw-clock" hidden></div></div>
      <div class="bw-btns"><button data-b="mute"></button><button data-b="menu">☰</button></div>
      <div class="bw-feed"></div>
      <div class="bw-hint" hidden></div>
      <div class="bw-banner" hidden></div>
      <div class="bw-start" hidden></div>
      <div class="bw-bottom"><div class="bw-hearts"></div><div class="bw-hotbar"></div></div>
      <div class="bw-touch">
        <div class="bw-stick"><i></i></div>
        <div class="bw-tbtns">
          <button data-t="jump">⬆<span>Jump</span></button>
          <button data-t="use" class="big">👊<span>Hit / place</span></button>
          <button data-t="brk">⛏<span>Break</span></button>
          <button data-t="eat">🍏<span>Eat</span></button>
          <button data-t="shop">🛒<span>Shop</span></button>
          <button data-t="inv">🎒<span>Bag</span></button>
          <button data-t="crouch">🧎<span>Crouch</span></button>
          <button data-t="shield">🛡️<span>Shield</span></button>
          <button data-t="taunt">😜<span>Taunt</span></button>
        </div>
      </div>
      <div class="bw-play" hidden><div><b>Click to play</b><small>Esc lets go of the mouse</small></div></div>
      <div class="bw-dim" hidden><div class="bw-panel"></div></div>
      <div class="bw-loading">Building the islands…</div>
    </div>`;
  const $ = <E extends HTMLElement>(s: string) => root.querySelector<E>(s)!;
  const wrap = $('.bw'), canvas = $<HTMLCanvasElement>('.bw-canvas');
  const resEl = $('.bw-res'), teamsEl = $('.bw-teams'), feedEl = $('.bw-feed'), hintEl = $('.bw-hint'), bannerEl = $('.bw-banner');
  const startEl = $('.bw-start'), heartsEl = $('.bw-hearts'), hotbarEl = $('.bw-hotbar'), playEl = $('.bw-play');
  const dim = $('.bw-dim'), panel = $('.bw-panel'), muteBtn = $('[data-b="mute"]'), chargeEl = $('.bw-charge');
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
  let sim: Sim | null, world: World, ren: Renderer;
  try {
    sim = match.host ? new Sim(match.seed, match.players, out, match.botLevel) : null;
    world = sim ? sim.w : new World(match.seed);
    ren = new Renderer(canvas, world);
  }
  catch (err) {
    console.error(err);
    const el = $('.bw-loading');
    el.classList.add('bad');
    el.innerHTML = `<div style="text-align:center;padding:20px;max-width:520px">😕 Bed Wars couldn’t start on this device.<br><small>Close other tabs or games, then reload the page and try again.</small><br><small class="bw-errtxt">${esc(String((err as Error)?.message ?? err))}</small><br><br><button class="bw-btn" data-a="reload">Reload</button> <button class="bw-btn ghost" data-a="back">Back</button></div>`;
    $('.bw-loading [data-a="reload"]').onclick = () => location.reload();
    $('.bw-loading [data-a="back"]').onclick = () => match.quit();
    return () => { root.innerHTML = ''; };
  }
  for (const p of match.players) ren.setName(p.slot, p.name, p.look);
  $('.bw-loading').remove();
  // the graphics card gave up (usually out of memory): say so instead of showing a blank blue screen
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (stopped) return;
    showError('The 3D picture stopped working (your device ran out of graphics memory). Close other tabs or games, then reload the page.');
  });
  let errShown = false;
  function showError(text: string) {
    if (errShown) return;
    errShown = true;
    const el = document.createElement('div');
    el.className = 'bw-crash';
    el.innerHTML = `<b>Oops!</b> ${esc(text)} <button class="bw-btn" data-a="reload">Reload</button>`;
    el.querySelector<HTMLElement>('[data-a="reload"]')!.onclick = () => location.reload();
    wrap.append(el);
  }

  const act = (a: Action) => { if (sim) sim.act(me, a); else match.send(a); };

  // ---------- my player ----------
  let pb: Body = body(world.lobbySpawn(0).x, world.lobbySpawn(0).y, world.lobbySpawn(0).z);
  let yaw = 0, pitch = -0.1, life = 1;
  let held = 0;
  let mine: Me = { t: 'me', inv: Array(SLOTS).fill(null), res: { iron: 0, gold: 0, diamond: 0, emerald: 0 }, hp: MAX_HP, armor: false, leather: -1, ride: -1, alive: true, out: false, park: false, respawn: 0, team: -1 };
  let parkour: Parkour | null = null;
  let parkHud = '';
  let snap: Snap | null = null;
  let lobbyCleared = false;
  let nightWas = 0;
  const clockEl = $('.bw-clock');
  let clockKey = '';
  function drawClock(m: Snap) {
    const [, left, night] = m.sky;
    const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const html = m.phase !== 'play' ? '' : night ? `🌙 Night · ${mmss} left` : `☀️ Night in ${mmss}`;
    if (html === clockKey) return;
    clockKey = html;
    clockEl.hidden = !html;
    clockEl.innerHTML = html;
    clockEl.classList.toggle('night', !!night);
    clockEl.classList.toggle('soon', !night && left <= 20);
  }
  const riding = () => mine.ride >= 0 && playing();
  /** A wild phantom close enough to jump on. */
  const mountable = () => snap?.sky?.[2] ? ren.nearestPhantom(pb.x, pb.y + 0.8, pb.z, 3.4, (st, team) => team < 0 && (st === 'fly' || st === 'swoop' || st === 'rise')) : -1;
  let ended = false;

  // ---------- messages ----------
  function handle(m: ToFriend) {
    switch (m.t) {
      case 'S': {
        const was = snap?.phase;
        snap = m;
        if (m.phase !== 'wait' && !lobbyCleared) { lobbyCleared = true; if (!sim) world.clearLobby(); }
        if (was === 'wait' && m.phase === 'play') { closePanel(); banner('Go! Protect your bed!', 2500); }
        ren.syncPlayers(m.ps, me, mine.park);
        ren.setOwners(m.owner); ren.setChests(m.chests, m.phase !== 'wait');
        ren.setDrops(m.drops); ren.setArrows(m.arrows); ren.setLit(m.lit); ren.setFire(m.fire);
        ren.setTimers(m.dia, m.em, m.phase === 'play'); ren.setBeds(m.beds, m.teams, m.phase !== 'wait');
        // (a host on an older version sends no night or phantoms)
        if (m.ph) ren.setPhantoms(m.ph);
        if (m.sky) {
          ren.setNight(m.sky[0]);
          if (m.phase === 'play' && was === 'play' && m.sky[2] !== nightWas) banner(m.sky[2] ? '🌙 Night! Get into your shelter!' : '☀️ Morning! The phantoms fly away.', 3000);
          nightWas = m.sky[2];
          drawClock(m);
        }
        if (m.phase === 'over' && !ended) endScreen(m.winner);
        return;
      }
      case 'me': {
        const was = mine.alive, rodeBefore = mine.ride;
        mine = m;
        ren.rideId = m.ride;
        if (rodeBefore < 0 && m.ride >= 0) banner('🦇 You’re riding a phantom! Fly it to your bed to tame it.', 3500);
        if (rodeBefore >= 0 && m.ride < 0) { pb.vx = pb.vy = pb.vz = 0; }
        ren.myTeam = Math.max(0, m.team);
        if (was && !m.alive && snap?.phase === 'play') { play('hurt'); closePanel(); }
        if (m.park && !parkour) {
          parkour = new Parkour(world, match.seed + me * 7919 + 1);
          banner('Welcome to the arena! Fight, or run the parkour →', 3500);
          feed('You’re out of the battle. Fight others who are out in the arena, or go out the door for the never-ending parkour!');
        }
        hudKey = '';
        return;
      }
      case 'B': if (!sim) for (const [x, y, z, b, p] of m.l) world.set(x, y, z, b, !!p); return;
      case 'tp': pb = body(m.x, m.y, m.z); life = m.life; if (m.yaw !== undefined) { yaw = m.yaw; pitch = -0.15; } return;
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
      case 'boom': ren.explode(m.x, m.y, m.z); return;
      case 'love': ren.love(m.x, m.y, m.z); play('love', Math.max(0.2, 1 - Math.hypot(m.x - pb.x, m.z - pb.z) / 40)); return;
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
  function feed(text: string, team?: number) {
    const el = document.createElement('div');
    el.className = 'bw-msg';
    el.innerHTML = esc(text);
    if (team !== undefined && team >= 0) el.style.borderLeftColor = TEAMS[team].color;
    feedEl.prepend(el);
    while (feedEl.children.length > 6) feedEl.lastElementChild!.remove();
    setTimeout(() => el.remove(), 7000);
  }
  let toastT = 0;
  function toast(text: string) {
    hintEl.hidden = false; hintEl.textContent = text; hintEl.classList.add('warn');
    toastT = performance.now() + 2200;
  }
  let bannerT = 0;
  function banner(text: string, ms: number) { bannerEl.hidden = false; bannerEl.textContent = text; bannerT = performance.now() + ms; }

  // ---------- input ----------
  const keys = new Set<string>();
  let locked = false;
  let lmb = false, rmb = false, lmbRepeat = 0;
  let breakCell = '', breakT = 0;
  let bowT = -1;
  const stick = { x: 0, y: 0 };
  let touchJump = false, touchCrouch = false, touchShield = false;
  const crouching = () => keys.has('b') || touchCrouch;
  const hasShield = () => mine.inv.some((x) => x?.id === 'shield');
  const shielding = () => (keys.has('m') || touchShield) && hasShield() && (playing() || mine.park);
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
    if (e.button === 0) { lmb = true; lmbRepeat = 0; leftClick(); }
    if (e.button === 2) { rmb = true; if (heldId() === 'bow') bowT = 0; }
  });
  window.addEventListener('mouseup', onMouseUp);
  function onMouseUp(e: MouseEvent) {
    if (e.button === 0) lmb = false;
    if (e.button === 2) { rmb = false; releaseBow(); breakT = 0; breakCell = ''; }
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
    if (k === ';') { e.preventDefault(); if (panelKind === 'inv') closePanel(); else openInventory(); return; }
    if (panelOpen()) return;
    if (k === 'enter' && sim && sim.phase === 'wait') { startNow(); return; }
    if (k >= '0' && k <= '9') { held = k === '0' ? 9 : Number(k) - 1; hudKey = ''; return; }
    if (k === 'shift') { held = (held + 1) % HOTBAR; hudKey = ''; return; }
    if (k === 'e') { act({ t: 'eat' }); return; }
    if (k === 't') { act({ t: 'taunt' }); return; }
    if (k === 'f') { useKey(); return; }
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
    const who = ren.pickPlayer(e.x, e.y, e.z, d.x, d.y, d.z, 3.6, (ox, oy, oz, dx, dy, dz, x, y, z) => rayBody(ox, oy, oz, dx, dy, dz, x, y, z, 0.15));
    let vill = -1, vt = 4.5;
    world.villagers.forEach((v, i) => { const t = rayBody(e.x, e.y, e.z, d.x, d.y, d.z, v.x, v.y, v.z, 0.1); if (t >= 0 && t < vt) { vt = t; vill = i; } });
    return { d, e, hit, who: who.slot >= 0 && (!hit || who.t < hit.t) ? who.slot : -1, vill: vill >= 0 && (!hit || vt < hit.t) ? vill : -1 };
  }

  function nearVillager() {
    let best = -1, bd = 4;
    world.villagers.forEach((v, i) => { const d = Math.hypot(v.x - pb.x, v.z - pb.z); if (d < bd && Math.abs(v.y - pb.y) < 3) { bd = d; best = i; } });
    return best;
  }

  function nearChest() {
    let best = -1, bd = 3;
    world.chests.forEach((c, i) => { const d = Math.hypot(c.x + 0.5 - pb.x, c.z + 0.5 - pb.z); if (d < bd && Math.abs(c.y - pb.y) < 2) { bd = d; best = i; } });
    return best;
  }
  /** A diamond or emerald spawner you're standing next to. */
  function nearSpawner() {
    let best = -1, bd = 3.5;
    world.spawners.forEach((sp, i) => { if (sp.kind === 'iron') return; const d = Math.hypot(sp.x - pb.x, sp.z - pb.z); if (d < bd && Math.abs(sp.y - pb.y) < 2) { bd = d; best = i; } });
    return best;
  }
  function useKey() {
    if (snap?.phase === 'wait' || !snap) {
      const t = world.padAt(pb.x, pb.z);
      if (t >= 0) act({ t: 'team', team: t });
      return;
    }
    if (!playing()) return;
    if (mine.ride >= 0) { act({ t: 'ride', id: -1 }); return; }
    const ph = mountable();
    if (ph >= 0) { act({ t: 'ride', id: ph }); return; }
    const v = nearVillager();
    if (v >= 0) { openShop(world.villagers[v].shop); return; }
    const c = nearChest();
    if (c >= 0) act({ t: 'chest', team: world.chests[c].team });
  }

  /** Building at the edge: the empty spot in front of the block you stand on, when you aren't pointing at a block. */
  function edgeSpot() {
    const id = heldId();
    if (!id || !ITEM[id].block || pitch > 0.15) return null;
    const m = Math.hypot(Math.sin(yaw), Math.cos(yaw));
    const dx = -Math.sin(yaw) / m, dz = -Math.cos(yaw) / m;
    const fy = Math.floor(pb.y + 0.01) - 1;
    for (const d of [0.7, 1.2]) {
      const x = Math.floor(pb.x + dx * d), z = Math.floor(pb.z + dz * d);
      if (world.get(x, fy, z) !== B.AIR) continue;
      const touch = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].some(([a, b, c]) => world.solid(x + a, fy + b, z + c));
      if (touch && !overlaps(x, fy, z, pb.x, pb.y, pb.z)) return { x, y: fy, z };
    }
    return null;
  }

  function leftClick() {
    if (panelOpen()) return;
    if (!snap || snap.phase === 'wait') { useKey(); ren.swing = 1; return; }
    if (mine.park) {
      // in the arena you can only hit
      const a = aim(); ren.swing = 1;
      if (a.who >= 0) { act({ t: 'hit', target: a.who }); play('swing', 0.6); }
      return;
    }
    if (!playing() || shielding() || riding()) return;
    const a = aim();
    ren.swing = 1;
    if (a.vill >= 0) { openShop(world.villagers[a.vill].shop); return; }
    const ph = ren.pickPhantom(a.e.x, a.e.y, a.e.z, a.d.x, a.d.y, a.d.z, REACH + 1);
    if (ph.id >= 0 && (!a.hit || ph.t < a.hit.t)) { act({ t: 'hitp', id: ph.id }); play('swing', 0.6); return; }
    if (a.who >= 0) { act({ t: 'hit', target: a.who }); play('swing', 0.6); return; }
    const id = heldId();
    if (a.hit && a.hit.b === B.CHEST) { const c = world.chests.find((q) => q.x === a.hit!.x && q.z === a.hit!.z); if (c) act({ t: 'chest', team: c.team }); return; }
    if ((id === 'capture' || id === 'cancel') && nearSpawner() >= 0) { act({ t: 'claim', i: nearSpawner() }); return; }
    if (a.hit && id === 'flint') { act({ t: 'light', x: a.hit.x, y: a.hit.y, z: a.hit.z }); return; }
    if (a.hit && id && ITEM[id].block) { placeAt(a.hit.x + a.hit.nx, a.hit.y + a.hit.ny, a.hit.z + a.hit.nz); return; }
    const edge = edgeSpot();
    if (edge) { placeAt(edge.x, edge.y, edge.z); return; }
    play('swing', 0.4);
  }

  function placeAt(x: number, y: number, z: number) {
    if (world.get(x, y, z) !== B.AIR || !world.in(x, y, z)) return;
    if (overlaps(x, y, z, pb.x, pb.y, pb.z)) return;
    const s = heldSlot();
    if (!s || !ITEM[s.id].block) return;
    act({ t: 'place', x, y, z, s: held });
    // show it straight away; the host will fix it if it said no
    if (!sim) { world.set(x, y, z, blockOf(s.id, mine.team), true); s.n--; if (s.n <= 0) mine.inv[held] = null; hudKey = ''; }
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

  function canBreak(x: number, y: number, z: number, b: number) {
    if (isBed(b)) return bedTeam(b) !== mine.team;
    return world.isPlaced(x, y, z);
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
        if (k === 'taunt') act({ t: 'taunt' });
        if (k === 'use') { lmb = true; lmbRepeat = 0; leftClick(); }
        if (k === 'brk') { rmb = true; if (heldId() === 'bow') bowT = 0; }
        if (k === 'eat') act({ t: 'eat' });
        if (k === 'shop') useKey();
        if (k === 'inv') openInventory();
      }, { passive: false });
      b.addEventListener('touchend', (e) => {
        e.preventDefault();
        if (k === 'jump') touchJump = false;
        if (k === 'shield') touchShield = false;
        if (k === 'use') lmb = false;
        if (k === 'brk') { rmb = false; releaseBow(); breakT = 0; breakCell = ''; }
      });
    });
  }

  // ---------- panels ----------
  let panelKind: '' | 'menu' | 'inv' | 'shop' | 'end' = '';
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
  function openMenu(focusName = false) {
    openPanel('menu', `${nameHtml()}${HELP}
      <button class="bw-btn" data-a="close">Keep playing</button>
      <button class="bw-btn ghost" data-a="leave">Leave the game</button>`, () => {
      bindName();
      panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => { panel.querySelector<HTMLInputElement>('.bw-name input')?.dispatchEvent(new Event('change')); closePanel(); };
      panel.querySelector<HTMLElement>('[data-a="leave"]')!.onclick = () => match.quit();
      if (focusName) panel.querySelector<HTMLInputElement>('.bw-name input')?.select();
    });
  }

  const slotHtml = (s: Slot, i: number, sel: boolean) => {
    if (!s) return `<button class="bw-slot${sel ? ' sel' : ''}" data-s="${i}">${i < HOTBAR ? `<kbd>${(i + 1) % 10}</kbd>` : ''}</button>`;
    const img = itemIcon(s.id, mine.team);
    const icon = img ? `<img src="${img}" alt="">` : `<span>${ITEM[s.id].icon}</span>`;
    return `<button class="bw-slot${sel ? ' sel' : ''}" data-s="${i}" title="${ITEM[s.id].name}">${i < HOTBAR ? `<kbd>${(i + 1) % 10}</kbd>` : ''}${icon}${s.n > 1 ? `<b>${s.n}</b>` : ''}</button>`;
  };

  let pickA = -1;
  function openInventory() {
    pickA = -1;
    const draw = () => {
      invKey = JSON.stringify(mine.inv);
      openPanel('inv', `<h2>🎒 Inventory</h2><p class="bw-sub">Click a thing, then click where to put it. The bottom row is your hotbar.</p>
        <div class="bw-grid">${mine.inv.slice(HOTBAR).map((s, i) => slotHtml(s, i + HOTBAR, pickA === i + HOTBAR)).join('')}</div>
        <div class="bw-grid hb">${mine.inv.slice(0, HOTBAR).map((s, i) => slotHtml(s, i, pickA === i)).join('')}</div>
        <div class="bw-resrow">${resHtml()}${mine.armor ? '<span>🛡️ Diamond armor</span>' : ''}${mine.leather >= 0 ? `<span>🧥 ${LEATHER[mine.leather].name} leather armor</span>` : ''}</div>
        <button class="bw-btn" data-a="close">Done <kbd>;</kbd></button>`, () => {
        panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => closePanel();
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
  let invKey = '';

  function openShop(kind: 'iron' | 'diamond') {
    const S = SHOPS[kind];
    const draw = () => {
      openPanel('shop', `<h2>${kind === 'iron' ? '🧑‍🌾' : '🧙'} ${S.title}</h2>
        <div class="bw-resrow">${resHtml()}</div>
        <div class="bw-offers">${S.offers.map((o) => {
          const can = mine.res[o.res] >= o.cost;
          if (o.leather) return `<div class="bw-offer bw-leather${can ? '' : ' no'}">
            <span class="bw-oic">${o.icon}</span>
            <b>${o.name}</b><small>${o.what}</small>
            <em class="r-${o.res}">${o.cost} ${o.res}</em>
            <span class="bw-swatches">${LEATHER.map((l, i) => `<button data-lc="${i}" title="${l.name}" style="--c:${l.color}"${mine.leather === i ? ' class="on"' : ''}></button>`).join('')}</span></div>`;
          const img = o.item ? itemIcon(o.item, mine.team) : '';
          return `<button class="bw-offer${can ? '' : ' no'}" data-o="${o.id}">
            <span class="bw-oic">${img ? `<img src="${img}" alt="">` : o.icon}</span>
            <b>${o.name}</b><small>${o.what}</small>
            <em class="r-${o.res}">${o.cost} ${o.res}</em></button>`;
        }).join('')}</div>
        <button class="bw-btn" data-a="close">Done</button>`, () => {
        panel.querySelector<HTMLElement>('[data-a="close"]')!.onclick = () => closePanel();
        panel.querySelectorAll<HTMLElement>('[data-o]').forEach((b) => b.onclick = () => { act({ t: 'buy', id: b.dataset.o! }); });
        panel.querySelectorAll<HTMLElement>('[data-lc]').forEach((b) => b.onclick = () => { act({ t: 'buy', id: 'leather', c: Number(b.dataset.lc) }); });
      });
    };
    draw();
    shopRedraw = draw;
  }
  let shopRedraw: (() => void) | null = null;

  const resIcon = (r: Res) => `<img class="bw-ri" src="${itemIcon(`res${RES.indexOf(r)}` as 'res0')}" alt="">`;
  const resHtml = () => RES.map((r) => `<span class="r-${r}">${resIcon(r)}<b>${mine.res[r]}</b></span>`).join('');

  function showEnd(title: string, text: string) {
    openPanel('end', `<h2>${title}</h2><p>${text}</p><button class="bw-btn" data-a="go">Back to 2p Games</button>`, () => {
      panel.querySelector<HTMLElement>('[data-a="go"]')!.onclick = () => match.quit();
    });
  }
  function endScreen(winner: number) {
    ended = true;
    const won = winner >= 0 && winner === mine.team;
    play(won ? 'win' : 'lose');
    gameFinished(won ? 'win' : 'loss');
    roundOver(won, match.solo ? [0, 0, 1, 2][match.botLevel] : 0);
    const rows = (snap?.score ?? []).map(([slot, k, f, b]) => `<tr><td>${esc(names.get(slot) ?? 'Player')}</td><td>${k}</td><td>${f}</td><td>${b}</td></tr>`).join('');
    showEnd(winner >= 0 ? `🏆 ${TEAMS[winner].name} team wins!${won ? ' You won!' : ''}` : 'Game over',
      `<table class="bw-score"><tr><th></th><th>Kills</th><th>Final kills</th><th>Beds</th></tr>${rows}</table>`);
  }

  function startNow() {
    if (!sim || sim.phase !== 'wait') return;
    sim.start();
  }

  // ---------- the screen ----------
  let hudKey = '';
  function drawHud() {
    const s = snap;
    const key = JSON.stringify([mine.inv, mine.res, mine.hp, mine.armor, mine.leather, held, mine.team, s?.phase, s?.beds, s?.teams, s?.ps.map((p) => [p[0], p[1], p[8]]), s?.ups]);
    if (key === hudKey) return;
    hudKey = key;
    // hearts
    let h = '';
    for (let i = 0; i < 10; i++) { const v = mine.hp - i * 2; h += `<i class="${v >= 2 ? 'f' : v >= 1 ? 'h' : 'e'}"></i>`; }
    heartsEl.innerHTML = (mine.armor ? '<span class="bw-arm">🛡️</span>' : mine.leather >= 0 ? `<span class="bw-arm" style="color:${LEATHER[mine.leather].color}">🧥</span>` : '') + h;
    hotbarEl.innerHTML = mine.inv.slice(0, HOTBAR).map((x, i) => slotHtml(x, i, i === held)).join('');
    hotbarEl.querySelectorAll<HTMLElement>('[data-s]').forEach((b) => b.onclick = () => { held = Number(b.dataset.s); hudKey = ''; });
    resEl.innerHTML = mine.park ? `<span>${parkHud}</span>` : s?.phase === 'wait' ? '' : resHtml();
    // teams and beds
    if (s && s.phase !== 'wait') {
      teamsEl.innerHTML = TEAM_LIST.filter((t) => s.teams[t]).map((t) => {
        const ps = s.ps.filter((p) => p[1] === t);
        const left = ps.filter((p) => !(p[8] & FLAG.out)).length;
        const ups = s.ups[t] ? ` ${s.ups[t] & 1 ? '🔰' : ''}${s.ups[t] & 2 ? '⚔️' : ''}${s.ups[t] & 4 ? '💥' : ''}` : '';
        return `<span class="${left ? '' : 'gone'}${t === mine.team ? ' mine' : ''}" style="--c:${TEAMS[t].color}"><b>${TEAMS[t].name}</b> ${s.beds[t] ? '🛏️' : left ? '❌' : '💀'} ${left}${ups}</span>`;
      }).join('');
    } else if (s) {
      teamsEl.innerHTML = TEAM_LIST.map((t) => {
        const ps = s.ps.filter((p) => p[1] === t).map((p) => esc(names.get(p[0]) ?? 'Player'));
        return `<span style="--c:${TEAMS[t].color}"${t === mine.team ? ' class="mine"' : ''}><b>${TEAMS[t].name}</b> ${ps.join(', ') || '–'}</span>`;
      }).join('');
    }
    // the waiting bar
    if (s?.phase === 'wait') {
      startEl.hidden = false;
      const bots = s.ps.filter((p) => p[8] & FLAG.bot).length;
      startEl.innerHTML = `<b>Pick your team!</b> Walk to a colour at the end of the platform and press <kbd>F</kbd> (or click). ${bots ? `${bots} bot${bots > 1 ? 's' : ''} will fill in.` : ''}
        <button class="bw-btn ghost" data-a="name">✏️ Change your name</button>
        ${sim ? `<button class="bw-btn" data-a="start">▶ Start${touch ? '' : ' <kbd>Enter</kbd>'}</button>` : '<i>Waiting for the host to start…</i>'}`;
      startEl.querySelector<HTMLElement>('[data-a="start"]')?.addEventListener('click', startNow);
      startEl.querySelector<HTMLElement>('[data-a="name"]')?.addEventListener('click', () => openMenu(true));
    } else startEl.hidden = true;
    if (panelKind === 'shop' && shopRedraw) shopRedraw();
    if (panelKind === 'inv') { const k = JSON.stringify(mine.inv); if (k !== invKey) { invKey = k; openInventory(); } }
  }

  // ---------- the clock ----------
  let last = performance.now(), sendAcc = 0, snapAcc = 0, meAcc = 0, raf = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    try { frame(now); } catch (err) {
      // keep drawing, and show what broke so it can be reported
      console.error(err);
      try { ren.render(0); } catch { /* ignore */ }
      showError(`Something went wrong (${(err as Error)?.message ?? err}). Try reloading the page.`);
    }
  };
  const frame = (now: number) => {
  // handy when testing locally
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__bw = { sim, world, ren, parkour: () => parkour, look: (y: number, p: number) => { yaw = y; pitch = p; }, pos: () => ({ ...pb, yaw, pitch }), shop: openShop, click: leftClick, mine: () => mine, hold: (i: number) => { held = i; }, rmb: (v: boolean) => { rmb = v; }, tp: (x: number, y: number, z: number) => { pb = body(x, y, z); } };
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    // the host runs the game
    if (sim) {
      sim.update(dt);
      sim.flushBlocks();
      snapAcc += dt; meAcc += dt;
      if (snapAcc >= 0.05) { snapAcc = 0; const s = sim.snapshot(); match.broadcastFast(s); fromHost.push(s); }
      for (const p of sim.players.values()) {
        if (p.bot) continue;
        if (p.dirty || (meAcc >= 0.5 && !p.alive)) { p.dirty = false; out(p.slot, sim.meFor(p)); }
      }
      if (meAcc >= 0.5) meAcc = 0;
    }
    // one bad message mustn't stop the game from drawing
    for (const m of fromHost.splice(0)) {
      try { handle(m); } catch (err) { console.error(err); }
    }

    // walk
    const free = snap?.phase === 'wait' || playing() || mine.park;
    const opts = { guard: crouching() ? 'crouch' as const : undefined, slow: shielding() ? 0.45 : 1 };
    if (riding()) {
      // flying a phantom: it goes where you look (W or the stick forward for faster)
      const d = dirOf(yaw, pitch);
      const fast = keys.has('w') || keys.has('arrowup') || stick.y < -0.4;
      const slow = keys.has('s') || keys.has('arrowdown') || stick.y > 0.4;
      const sp = panelOpen() ? 0 : fast ? 12 : slow ? 4 : 8;
      const nx = pb.x + d.x * sp * dt, ny = Math.max(2, Math.min(44, pb.y + d.y * sp * dt)), nz = pb.z + d.z * sp * dt;
      const clear = (x: number, y: number, z: number) => !world.solid(Math.floor(x), Math.floor(y), Math.floor(z)) && !world.solid(Math.floor(x), Math.floor(y + 1.2), Math.floor(z));
      const inside = nx > 1 && nx < W - 1 && nz > 1 && nz < D - 1;
      // slide along the ground or walls instead of getting stuck on them
      if (inside && clear(nx, ny, nz)) { pb.x = nx; pb.y = ny; pb.z = nz; }
      else if (inside && clear(nx, pb.y, nz)) { pb.x = nx; pb.z = nz; }
      else if (clear(pb.x, ny, pb.z)) pb.y = ny;
      pb.vx = pb.vy = pb.vz = 0; pb.kx = pb.kz = 0; pb.ground = false;
      ren.ridePos = { x: pb.x, y: pb.y, z: pb.z, yaw };
    } else if (free && !panelOpen()) {
      let fwd = stick.y ? -stick.y : 0, side = stick.x;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
      if (keys.has('a') || keys.has('arrowleft')) side -= 1;
      if (keys.has('d') || keys.has('arrowright')) side += 1;
      step(world, pb, dt, fwd, side, yaw, keys.has('jump') || touchJump, opts);
    } else if (free) step(world, pb, dt, 0, 0, yaw, false, opts);
    if (mine.park && parkour) {
      const back = parkour.update(pb, dt);
      if (back) { pb = body(back.x, back.y, back.z); toast('Oops! Back to your last checkpoint.'); }
      const h = `🏃 Parkour: ${parkour.score} (best ${parkour.best})`;
      if (h !== parkHud) { parkHud = h; hudKey = ''; }
    }
    sendAcc += dt;
    if (sendAcc >= 0.05 && free) {
      sendAcc = 0;
      // your position goes on the fast lane (the next one replaces it)
      (sim ? act : match.sendFast)({ t: 'p', x: +pb.x.toFixed(3), y: +pb.y.toFixed(3), z: +pb.z.toFixed(3), yw: +yaw.toFixed(3), pt: +pitch.toFixed(3), h: held, l: life, sh: shielding() ? 1 : 0, c: crouching() ? 1 : 0 });
    }

    // what you're looking at, breaking, placing
    let target: { x: number; y: number; z: number } | null = null, crack = 0;
    if (playing() && !panelOpen()) {
      const a = aim();
      if (a.hit) target = a.hit;
      const id = heldId();
      const edge = !a.hit ? edgeSpot() : null;
      if (edge) target = edge;
      if (rmb && id !== 'bow' && a.hit && canBreak(a.hit.x, a.hit.y, a.hit.z, a.hit.b)) {
        const cell = `${a.hit.x},${a.hit.y},${a.hit.z}`;
        if (cell !== breakCell) { breakCell = cell; breakT = 0; }
        breakT += dt;
        const need = breakTime(a.hit.b, mine.inv.some((s) => s?.id === 'axe'));
        crack = Math.min(1, breakT / need);
        if (breakT >= need) {
          act({ t: 'break', x: a.hit.x, y: a.hit.y, z: a.hit.z });
          if (!sim && !isBed(a.hit.b)) world.set(a.hit.x, a.hit.y, a.hit.z, B.AIR);
          play('break', 0.8);
          breakT = 0; breakCell = '';
        }
        if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) ren.swing = 1;
      } else if (!rmb) { breakT = 0; breakCell = ''; }
      if (lmb) { lmbRepeat += dt; if (lmbRepeat > 0.25 && id && ITEM[id].block) { lmbRepeat = 0; leftClick(); } }
      if (bowT >= 0) { bowT += dt; chargeEl.hidden = false; chargeEl.querySelector('i')!.style.width = `${Math.min(100, bowT / 0.9 * 100)}%`; }
      // hints
      if (now > toastT) {
        const v = nearVillager();
        hintEl.classList.remove('warn');
        const mph = mountable();
        if (mine.ride >= 0) { hintEl.hidden = false; hintEl.innerHTML = `🦇 Look where you want to fly${touch ? '' : ' (<kbd>W</kbd> faster, <kbd>S</kbd> slower)'}. Fly to your bed to tame it. ${touch ? 'Tap 🛒' : '<kbd>F</kbd>'} to jump off`; }
        else if (mph >= 0) { hintEl.hidden = false; hintEl.innerHTML = `${touch ? 'Tap 🛒' : 'Press <kbd>F</kbd>'} to jump on the phantom!`; }
        else if (a.vill >= 0 || v >= 0) { hintEl.hidden = false; hintEl.innerHTML = `${touch ? 'Tap 🛒' : 'Press <kbd>F</kbd> or click'} to open the ${world.villagers[a.vill >= 0 ? a.vill : v].shop === 'iron' ? 'Iron &amp; Gold' : 'Diamond &amp; Emerald'} Shop`; }
        else if (nearChest() >= 0 || a.hit?.b === B.CHEST) {
          const c = world.chests[nearChest() >= 0 ? nearChest() : world.chests.findIndex((q) => q.x === a.hit!.x && q.z === a.hit!.z)];
          const empty = snap?.chests[c.team];
          hintEl.hidden = false;
          hintEl.innerHTML = empty ? `${c.team === mine.team ? 'Your' : TEAMS[c.team].name + ' team’s'} golden apple chest is empty`
            : `${touch ? 'Tap 🛒' : 'Press <kbd>F</kbd> or click'} to ${c.team === mine.team ? 'take a golden apple from your chest' : `open ${TEAMS[c.team].name} team’s golden apple chest (it’ll be empty for them!)`}`;
        }
        else if ((id === 'capture' || id === 'cancel') && nearSpawner() >= 0) { hintEl.hidden = false; hintEl.innerHTML = `Click to ${id === 'capture' ? 'capture this spawner for your team' : 'free this spawner for everyone'}`; }
        else if (a.hit && isBed(a.hit.b) && bedTeam(a.hit.b) !== mine.team) { hintEl.hidden = false; hintEl.innerHTML = `${TEAMS[bedTeam(a.hit.b)].name} team’s bed! Hold ${touch ? '⛏' : 'right click'} to break it`; }
        else hintEl.hidden = true;
      }
    } else if (now > toastT) {
      hintEl.classList.remove('warn');
      const t = snap?.phase === 'wait' ? world.padAt(pb.x, pb.z) : -1;
      if (t >= 0) { hintEl.hidden = false; hintEl.innerHTML = `${touch ? 'Tap 🛒' : 'Press <kbd>F</kbd> or click'} to join <b style="color:${TEAMS[t].color}">${TEAMS[t].name}</b> team`; }
      else hintEl.hidden = true;
    }
    if (!playing()) chargeEl.hidden = true;

    // dead: count down
    if (snap?.phase === 'play' && !mine.alive && !mine.park) { bannerEl.hidden = false; bannerEl.textContent = mine.out ? '👻 You’re out! You’re a ghost for a moment…' : `👻 You died! Respawning in ${mine.respawn}…`; bannerT = now + 300; }
    if (now > bannerT) bannerEl.hidden = true;

    playEl.hidden = touch || locked || panelOpen() || ended;
    ren.showHand = playing() || snap?.phase === 'wait' || mine.park;
    ren.viewHeld = ren.showHand ? heldId() : null;
    ren.viewShield = ren.showHand && shielding();
    ren.setTarget(target, crack);
    ren.setCamera(pb.x, pb.y - (crouching() && free ? 0.3 : 0), pb.z, yaw, pitch);
    ren.render(dt);
    drawHud();
    muteBtn.textContent = isMuted() ? '🔇' : '🔊';
  };
  raf = requestAnimationFrame(loop);

  muteBtn.onclick = () => { setMuted(!isMuted()); };
  $('[data-b="menu"]').onclick = () => openMenu();
  const onResize = () => ren.resize();
  window.addEventListener('resize', onResize);
  // show how to play first
  openPanel('menu', `${nameHtml()}${HELP}<button class="bw-btn" data-a="close">Let’s go!</button>`, () => {
    bindName();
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


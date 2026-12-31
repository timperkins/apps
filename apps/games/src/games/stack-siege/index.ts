// Castle Wars (first called Stack & Siege): build your castle block by block, then fire cannons, catapults and fire mortars at
// rival kingdoms until their king falls. Wins pay gold for bigger land and stronger pieces.
// Real physics (planck.js): walls crumble, towers topple and kings get bonked.
import { gameEvent, modOn, offerCards, perk, resetPerks } from '../../hub/mods/state';
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { onBoost, pile } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { together } from '../../net/together';
import { closeAudio, isMuted, play, setMuted, unlockAudio } from './audio';
import {
  KINGDOMS, LAND, PIECES, PIECE_ORDER, PLAYER_COLOR, PLAYER_DARK, START_GOLD, STARTER, WEAPONS,
  buildBotCastle, canPlace, cellAt, cleanDesign, designCost, isWeapon, loseReward, removeAt, winReward,
  type Design, type PieceKind, type WeaponKind,
} from './data';
import { CARDS, Battle, arcPoints, type Part } from './sim';
import { Renderer, toWorld, type Camera } from './render';
import { DuelGuest, DuelHost, type Snap } from './duel';

const SAVE_KEY = 'stack-siege-save-v1';
const DUEL_FOE = '#e8344a'; // your friend's castle in a 2 player battle (yours stays blue)
const DT = 1 / 60;

interface Save {
  gold: number; // gold not spent on the castle
  land: number; // index into LAND
  design: Design;
  beaten: number; // how many kingdoms in a row you've beaten
  wins: number;
  /** Battles lost in a row: each one makes the next loss pay more, so you can catch up. */
  losses?: number;
  seed: number;
}

function freshSave(): Save {
  return { gold: START_GOLD - designCost(STARTER), land: 0, design: STARTER.map((c) => ({ ...c })), beaten: 0, wins: 0, seed: 1 };
}
function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Partial<Save> | null;
    if (!s || !Array.isArray(s.design)) return freshSave();
    const land = Math.max(0, Math.min(LAND.length - 1, Math.floor(s.land ?? 0)));
    return {
      gold: Math.max(0, Math.floor(s.gold ?? 0)),
      land,
      design: cleanDesign(s.design, LAND[land].w, LAND[land].h),
      beaten: Math.max(0, Math.min(KINGDOMS.length, Math.floor(s.beaten ?? 0))),
      wins: Math.max(0, Math.floor(s.wins ?? 0)),
      seed: Math.max(1, Math.floor(s.seed ?? 1)),
    };
  } catch {
    return freshSave();
  }
}

type Screen = 'title' | 'map' | 'build' | 'battle';

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="ss">
      <canvas class="ss-canvas"></canvas>
      <div class="ss-top">
        <div class="ss-gold" hidden>🪙 <b>0</b></div>
        <div class="ss-spacer"></div>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="ss-kings" hidden>
        <div class="ss-kbar you"><span class="ss-kname">Your King</span><i><em></em></i></div>
        <div class="ss-vs">VS</div>
        <div class="ss-kbar foe"><span class="ss-kname"></span><i><em></em></i></div>
      </div>
      <div class="ss-tip" hidden></div>
      <div class="ss-build" hidden>
        <div class="ss-info"></div>
        <div class="ss-pal"></div>
        <div class="ss-actions">
          <button data-b="back">🗺️<span class="lbl"> Map</span></button>
          <button data-b="land"></button>
          <button data-b="clear">🗑️<span class="lbl"> Clear</span></button>
          <button data-b="fight" class="go">⚔️ Fight!</button>
        </div>
      </div>
      <div class="ss-arms" hidden></div>
      <div class="ss-screen"></div>
    </div>`;
    const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
    const canvas = $<HTMLCanvasElement>('.ss-canvas');
    const ctx = canvas.getContext('2d')!;
    const goldEl = $('.ss-gold');
    const kingsEl = $('.ss-kings');
    const tipEl = $('.ss-tip');
    const buildEl = $('.ss-build');
    const infoEl = $('.ss-info');
    const palEl = $('.ss-pal');
    const armsEl = $('.ss-arms');
    const screenEl = $('.ss-screen');
    const btn = (b: string) => root.querySelector<HTMLButtonElement>(`[data-b="${b}"]`)!;
    const muteBtn = btn('mute');
    const R = new Renderer(ctx);

    let save = loadSave();
    let screen: Screen = 'title';
    let level = 0; // kingdom being fought
    let rival: Design = [];
    let foe: { id: number; name: string; w: number } | null = null; // the friend whose castle you attack, or null for a kingdom
    // 2 player: a live battle against a friend. The one who asked runs the physics ('host'), the other follows ('guest').
    let duel: { role: 'host' | 'guest'; id: number; friend: number; name: string; color: string; host?: DuelHost; guest?: DuelGuest; snapT: number } | null = null;
    let asking: { id: number; to: number; name: string } | null = null; // waiting for a friend to say yes
    let lastDuelFoe: { id: number; name: string } | null = null; // for Rematch
    let gaveUp = false;
    let battle: Battle | null = null;
    let demo: Battle | null = null;
    let tool: PieceKind | 'erase' = 'stone';
    let hover: { x: number; y: number } | null = null;
    let painting: 'place' | 'erase' | null = null;
    let selected: Part | null = null;
    let aiming: { sx: number; sy: number; cx: number; cy: number; part: Part } | null = null;
    let resultShown = false;
    let t = 0;
    let raf = 0;
    let lastT = performance.now();
    let acc = 0;
    let tipTimer = 0;
    const land = () => LAND[save.land];

    const persist = () => {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ }
    };
    const onSaveEvt = () => persist();
    window.addEventListener('games:save', onSaveEvt);

    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();
    muteBtn.onclick = () => { setMuted(!isMuted()); showMute(); };
    btn('exit').onclick = () => onExit();

    function tip(text: string, secs = 3) {
      tipEl.textContent = text;
      tipEl.hidden = false;
      tipTimer = secs;
    }

    // ---------- camera ----------
    const cam: Camera = { x0: 0, s: 30, groundY: 400, W: 800, H: 600, dpr: 1 };
    function fitCamera() {
      const W = cam.W, H = cam.H;
      if (screen === 'build') {
        const L = land();
        const bottom = buildEl.offsetHeight || 150;
        cam.groundY = H - bottom - 16;
        const top = 64;
        cam.s = Math.min((W - 20) / (L.w + 2), (cam.groundY - top) / (L.h + 1.2), 64);
        cam.x0 = L.w / 2 - W / cam.s / 2;
      } else {
        const b = screen === 'battle' ? battle : demo;
        const fieldW = b ? b.fieldW : 40;
        const tallest = b ? Math.max(4, ...b.parts.filter((p) => !p.dead).map((p) => p.body.getPosition().y + 1)) : 8;
        cam.groundY = H - (screen === 'battle' ? Math.max(70, Math.min(110, H * 0.14)) : H * 0.12);
        const want = Math.min((W - 10) / (fieldW + 3), (cam.groundY - 70) / (tallest + 3));
        // ease the zoom so it doesn't jump when towers fall
        cam.s = cam.s ? cam.s + (want - cam.s) * 0.08 : want;
        if (Math.abs(cam.s - want) > want * 0.5) cam.s = want;
        cam.x0 = fieldW / 2 - W / cam.s / 2;
      }
    }
    function resize() {
      cam.dpr = Math.min(2, window.devicePixelRatio || 1);
      cam.W = root.clientWidth || window.innerWidth;
      cam.H = root.clientHeight || window.innerHeight;
      canvas.width = Math.round(cam.W * cam.dpr);
      canvas.height = Math.round(cam.H * cam.dpr);
      cam.s = 0;
      fitCamera();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(root);

    // ---------- screens ----------
    function setScreen(s: Screen) {
      screen = s;
      buildEl.hidden = s !== 'build';
      kingsEl.hidden = s !== 'battle';
      armsEl.hidden = s !== 'battle';
      goldEl.hidden = s === 'title' || s === 'battle';
      tipEl.hidden = true;
      screenEl.innerHTML = '';
      aiming = null;
      painting = null;
      if (s !== 'battle') { battle = null; duel = null; }
      if (s === 'title' || s === 'map') startDemo();
      else demo = null;
      cam.s = 0;
      fitCamera();
      if (s === 'title') showTitle();
      if (s === 'map') showMap();
      if (s === 'build') showBuild();
      updateGold();
    }
    function updateGold() {
      goldEl.querySelector('b')!.textContent = String(save.gold);
    }

    function startDemo() {
      const lv = 2 + Math.floor(Math.random() * 5);
      const K = KINGDOMS[lv];
      demo = new Battle(buildBotCastle(lv, 1 + Math.floor(Math.random() * 99)), K.w, buildBotCastle(lv, 200 + Math.floor(Math.random() * 99)), K.w, lv, Math.floor(Math.random() * 1e6));
      demo.autoBoth = true;
    }

    // Friends: attack the castle a friend built. Their real castle is safe, you fight a copy of it.
    const friends = together<{ w: number; duel?: Snap }>(root, { game: 'stack-siege', unit: ' 🏆', mix: (_a, b) => b, onChange: () => { friends.playing(true); if (screen === 'map') friendRow(); checkDuelFriend(); } });
    friends.playing(true);
    friends.score(save.wins);
    friends.listen<{ to: number }>('look', (from, d) => { if (d?.to === friends.me) friends.send('castle', { to: from.id, land: save.land, d: save.design }); });
    friends.listen<{ to: number; land: number; d: Design }>('castle', (from, d) => {
      if (d?.to !== friends.me || screen !== 'map' || !Array.isArray(d.d)) return;
      const lot = LAND[Math.max(0, Math.min(LAND.length - 1, Math.floor(Number(d.land)) || 0))];
      const theirs = cleanDesign(d.d.slice(0, 600), lot.w, lot.h);
      if (!theirs.some((c) => c.k === 'king')) { friends.say(`${from.name}’s castle has no king yet!`); return; }
      level = Math.min(save.beaten, KINGDOMS.length - 1);
      save.seed++;
      rival = theirs;
      foe = { id: from.id, name: from.name, w: lot.w };
      setScreen('build');
    });
    friends.listen<{ to: number; won: boolean }>('fought', (from, d) => {
      if (d?.to === friends.me) friends.say(d.won ? `💥 ${from.name} knocked down a copy of your castle! Make it stronger!` : `🛡️ Your castle was too strong for ${from.name}!`);
    });
    function friendRow() {
      const row = screenEl.querySelector<HTMLElement>('.ss-friends');
      if (!row) return;
      const others = friends.others();
      const mk = (text: string, cls: string, f: () => void, color?: string) => {
        const b = document.createElement('button');
        b.className = cls;
        b.textContent = text;
        if (color) b.style.borderColor = color;
        b.onclick = () => { play('click'); f(); };
        return b;
      };
      if (!others.length) {
        row.replaceChildren(mk('👥 2 player: battle a friend', 'ss-go', () => friends.open()));
        return;
      }
      row.replaceChildren(...others.flatMap((f) => [
        mk(`⚔️ Battle ${f.name} live!`, 'ss-go', () => askDuel(f.id, f.name), f.color),
        mk(`🏰 Attack a copy of ${f.name}’s castle`, 'ss-small', () => friends.send('look', { to: f.id }), f.color),
      ]));
    }

    // ---------- 2 player: a live battle against a friend ----------
    const ready = () => save.design.some((c) => c.k === 'king') && save.design.some((c) => isWeapon(c.k));
    function askDuel(to: number, name: string) {
      if (!ready()) { tip('Put your 👑 King and a weapon in your castle first!', 2.5); if (screen !== 'build') { foe = null; rival = buildBotCastle(level, save.seed); setScreen('build'); } return; }
      asking = { id: Math.floor(Math.random() * 1e9), to, name };
      friends.send('duel-ask', { to, id: asking.id });
      tip(`Asking ${name} to battle… they need to say yes.`, 6);
    }
    let askEl: HTMLElement | null = null;
    let askTimer = 0;
    function closeAsk() { askEl?.remove(); askEl = null; clearTimeout(askTimer); }
    function showAsk(fromId: number, name: string, id: number) {
      closeAsk();
      askEl = document.createElement('div');
      askEl.className = 'ss-ask';
      askEl.innerHTML = `<div class="ss-panel"><div class="ss-big">⚔️</div><p><b></b> wants to battle you live, castle against castle!</p>
        <div class="ss-row"><button class="ss-go" data-a="yes">⚔️ Battle!</button><button class="ss-small" data-a="no">Not now</button></div></div>`;
      askEl.querySelector('b')!.textContent = name;
      askEl.querySelector<HTMLButtonElement>('[data-a="yes"]')!.onclick = () => {
        unlockAudio();
        closeAsk();
        if (!ready()) {
          friends.send('duel-no', { to: fromId, id, why: 'castle' });
          tip(`Put your 👑 King and a weapon in your castle, then ask ${name} to battle!`, 4);
          if (screen !== 'build') { foe = null; rival = buildBotCastle(level, save.seed); setScreen('build'); }
          return;
        }
        friends.send('duel-yes', { to: fromId, id, land: save.land, d: save.design });
        tip(`Getting the battle ready with ${name}…`, 4);
      };
      askEl.querySelector<HTMLButtonElement>('[data-a="no"]')!.onclick = () => { closeAsk(); friends.send('duel-no', { to: fromId, id }); };
      root.querySelector('.ss')!.appendChild(askEl);
      askTimer = window.setTimeout(closeAsk, 30000);
      play('fanfare');
    }
    friends.listen<{ to: number; id: number }>('duel-ask', (from, d) => {
      if (d?.to !== friends.me) return;
      if (screen === 'battle' && battle && !battle.over) { friends.send('duel-no', { to: from.id, id: d.id, why: 'busy' }); return; }
      showAsk(from.id, from.name, d.id);
    });
    friends.listen<{ to: number; id: number; why?: string }>('duel-no', (from, d) => {
      if (d?.to !== friends.me || asking?.id !== d.id) return;
      asking = null;
      tip(d.why === 'busy' ? `${from.name} is in the middle of a battle. Try again soon!` : d.why === 'castle' ? `${from.name} needs a king and a weapon first. Ask again in a moment!` : `${from.name} said not now.`, 4);
    });
    friends.listen<{ to: number; id: number; land: number; d: Design }>('duel-yes', (from, d) => {
      if (d?.to !== friends.me || asking?.id !== d.id || asking.to !== from.id || !Array.isArray(d.d)) return;
      asking = null;
      if (screen === 'battle' && battle && !battle.over) return;
      const lot = LAND[Math.max(0, Math.min(LAND.length - 1, Math.floor(Number(d.land)) || 0))];
      const theirs = cleanDesign(d.d.slice(0, 600), lot.w, lot.h);
      if (!theirs.some((c) => c.k === 'king') || !theirs.some((c) => isWeapon(c.k))) { tip(`${from.name}’s castle needs a king and a weapon first!`, 3); return; }
      const mine = cleanDesign(save.design, land().w, land().h);
      save.seed++;
      const id = d.id;
      const host = new DuelHost(id, mine, land().w, theirs, lot.w, save.seed);
      friends.send('duel-go', { to: from.id, id, a: mine, aw: land().w, b: theirs, bw: lot.w, seed: save.seed });
      duel = { role: 'host', id, friend: from.id, name: from.name, color: DUEL_FOE, host, snapT: 0 };
      startDuel(host.battle, lot.w);
    });
    friends.listen<{ to: number; id: number; a: Design; aw: number; b: Design; bw: number; seed: number }>('duel-go', (from, d) => {
      if (d?.to !== friends.me || !Array.isArray(d.a) || !Array.isArray(d.b)) return;
      if (screen === 'battle' && battle && !battle.over) return;
      const guest = new DuelGuest(d.id, d.b, Number(d.bw), d.a, Number(d.aw), Number(d.seed) || 1);
      guest.lastSnapAt = performance.now();
      duel = { role: 'guest', id: d.id, friend: from.id, name: from.name, color: DUEL_FOE, guest, snapT: 0 };
      startDuel(guest.battle, Number(d.aw));
    });
    friends.listen<{ to: number; id: number; i: number; a: number; pw: number }>('duel-fire', (from, d) => {
      if (d?.to !== friends.me || !duel?.host || duel.id !== d.id || from.id !== duel.friend) return;
      duel.host.friendFires(Number(d.i), Number(d.a), Number(d.pw)); // its sound plays with the battle's 'fire' event
    });
    friends.listen<{ to: number; id: number }>('duel-quit', (from, d) => {
      if (d?.to !== friends.me || !duel || duel.id !== d.id || from.id !== duel.friend || !battle || battle.over) return;
      tip(`🏳️ ${from.name} gave up!`, 3);
      if (duel.host) battle.end(0);
    });
    function checkDuelFriend() {
      if (!duel || !battle || battle.over || screen !== 'battle') return;
      if (friends.others().some((f) => f.id === duel!.friend)) return;
      tip(`${duel.name} left the battle, so you win!`, 4);
      battle.end(0);
    }
    function startDuel(b: Battle, foeW: number) {
      closeAsk();
      level = 0;
      foe = { id: duel!.friend, name: duel!.name, w: foeW };
      lastDuelFoe = { id: duel!.friend, name: duel!.name };
      battle = b;
      resultShown = false;
      gaveUp = false;
      selected = null;
      setScreen('battle');
      kingsEl.querySelector('.foe .ss-kname')!.textContent = `${duel!.name}’s King`;
      kingsEl.style.setProperty('--foe', duel!.color);
      buildArms();
      play('fanfare');
      tip(`⚔️ Live battle with ${duel!.name}! Drag back and let go to fire.`, 5);
    }

    function showTitle() {
      screenEl.innerHTML = `
        <div class="ss-title">
          <div class="ss-logo"><span>CASTLE</span> <span>WARS</span></div>
          <div class="ss-sub">Build a big castle. Knock theirs down.</div>
          <button class="ss-play">▶ Play</button>
          <div><button class="ss-small ss-2p">👥 2 player</button></div>
          ${save.wins || save.beaten ? `<div class="ss-note">👑 ${save.beaten} of ${KINGDOMS.length} kingdoms beaten</div>` : ''}
        </div>`;
      screenEl.querySelector<HTMLButtonElement>('.ss-play')!.onclick = () => { unlockAudio(); play('fanfare'); setScreen('map'); };
      screenEl.querySelector<HTMLButtonElement>('.ss-2p')!.onclick = () => { unlockAudio(); play('click'); setScreen('map'); if (!friends.others().length) friends.open(); };
    }

    function showMap() {
      const cards = KINGDOMS.map((K, i) => {
        const done = i < save.beaten;
        const next = i === save.beaten;
        const locked = i > save.beaten;
        return `<button class="ss-kcard ${done ? 'done' : ''} ${next ? 'next' : ''}" data-k="${i}" ${locked ? 'disabled' : ''} style="--c:${K.color};--d:${K.dark}">
          <span class="ss-knum">${i + 1}</span>
          <span class="ss-kflag"></span>
          <b>${K.name}</b>
          <small>${locked ? '🔒 Beat the one before' : K.ruler}</small>
          ${done ? '<span class="ss-kdone">✓ Beaten</span>' : next ? '<span class="ss-knext">Next!</span>' : ''}
        </button>`;
      }).join('');
      const all = save.beaten >= KINGDOMS.length;
      screenEl.innerHTML = `
        <div class="ss-panel ss-map">
          <h2>${all ? '👑 You rule every kingdom! 👑' : 'Pick a kingdom to attack'}</h2>
          <p>${all ? 'Fight any of them again for more gold, and keep making your castle bigger.' : 'Beat a kingdom to unlock the next one. Every battle pays gold, even if you lose.'}</p>
          <div class="ss-row ss-friends"></div>
          <div class="ss-kgrid">${cards}</div>
          <div class="ss-row"><button class="ss-small" data-a="title">⬅ Back</button><button class="ss-small" data-a="reset">Start over</button></div>
        </div>`;
      friendRow();
      screenEl.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => {
        b.onclick = () => { play('click'); level = Number(b.dataset.k); foe = null; save.seed++; rival = buildBotCastle(level, save.seed); setScreen('build'); };
      });
      screenEl.querySelector<HTMLButtonElement>('[data-a="title"]')!.onclick = () => setScreen('title');
      const reset = screenEl.querySelector<HTMLButtonElement>('[data-a="reset"]')!;
      let armed = false;
      reset.onclick = () => {
        if (!armed) { armed = true; reset.textContent = 'Tap again to erase everything'; return; }
        save = freshSave();
        persist();
        setScreen('map');
      };
    }

    // ---------- building ----------
    function showBuild() {
      const K = KINGDOMS[level];
      palEl.innerHTML = [...PIECE_ORDER, 'erase' as const].map((k) => {
        if (k === 'erase') return `<button class="ss-pc" data-p="erase"><span>🧽</span><b>Erase</b><small>refund</small></button>`;
        const info = PIECES[k];
        const locked = save.beaten < info.unlock;
        return `<button class="ss-pc" data-p="${k}" ${locked ? 'disabled' : ''}><span>${locked ? '🔒' : info.icon}</span><b>${info.name}</b><small>${locked ? `beat ${info.unlock}` : info.cost ? `🪙${info.cost}` : 'free'}</small></button>`;
      }).join('');
      palEl.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => {
        b.onclick = () => { play('click'); tool = b.dataset.p as PieceKind | 'erase'; refreshBuild(); };
      });
      if (tool !== 'erase' && save.beaten < PIECES[tool].unlock) tool = 'stone';
      infoEl.innerHTML = '';
      refreshBuild();
      tip(foe ? `Get your castle ready to attack ${foe.name}!` : `${K.ruler} of ${K.name}: "${K.taunt}"`, 5);
    }
    function refreshBuild() {
      palEl.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === tool));
      const next = LAND[save.land + 1];
      const landBtn = btn('land');
      landBtn.innerHTML = next ? `📏<span class="lbl"> Bigger land</span> <small>🪙${next.cost}</small>` : '📏<span class="lbl"> Biggest land!</span>';
      landBtn.disabled = !next || save.gold < next.cost;
      const hasKing = save.design.some((c) => c.k === 'king');
      const hasWeapon = save.design.some((c) => isWeapon(c.k));
      const K = KINGDOMS[level];
      const info = tool === 'erase' ? 'Tap a piece to take it away. You get all the gold back.' : `${PIECES[tool].icon} <b>${PIECES[tool].name}</b>: ${PIECES[tool].help}`;
      const warn = !hasKing ? '⚠️ Place your 👑 King first!' : !hasWeapon ? '⚠️ Add a weapon (💥 Cannon) so you can fight back!' : '';
      infoEl.innerHTML = `<div>${warn ? `<span class="warn">${warn}</span>` : info}</div><div class="ss-vsinfo">Land ${land().w}×${land().h} · Castle worth 🪙${designCost(save.design)} · Next: <b style="color:${K.color}">${K.name}</b></div>`;
      updateGold();
    }

    function cellFromPointer(px: number, py: number) {
      const w = toWorld(cam, px, py);
      return { x: Math.floor(w.x), y: Math.floor(w.y) };
    }

    function tryPlace(x: number, y: number, quiet = false) {
      const L = land();
      if (tool === 'erase') return tryErase(x, y, quiet);
      const err = canPlace(save.design, x, y, tool, L.w, L.h);
      if (err) {
        if (!quiet && err !== 'Something is already there') tip(err, 1.6);
        return false;
      }
      const cost = PIECES[tool].cost;
      if (cost > save.gold) { if (!quiet) tip('Not enough gold! Win battles to get more.', 2); return false; }
      save.gold -= cost;
      save.design.push({ x, y, k: tool });
      play('place');
      persist();
      refreshBuild();
      return true;
    }
    function tryErase(x: number, y: number, quiet = false) {
      if (!cellAt(save.design, x, y)) return false;
      const gone = removeAt(save.design, x, y);
      save.gold += gone.reduce((s, c) => s + PIECES[c.k].cost, 0);
      play('remove');
      if (!quiet && gone.length > 1) tip(`Took away ${gone.length} pieces (everything on top fell off too)`, 2);
      persist();
      refreshBuild();
      return true;
    }

    btn('back').onclick = () => { play('click'); setScreen('map'); };
    btn('clear').onclick = () => {
      play('remove');
      save.gold += designCost(save.design);
      save.design = [];
      persist();
      refreshBuild();
    };
    btn('land').onclick = () => {
      const next = LAND[save.land + 1];
      if (!next || save.gold < next.cost) return;
      save.gold -= next.cost;
      save.land++;
      play('coin');
      persist();
      cam.s = 0;
      fitCamera();
      refreshBuild();
      tip(`Your land is now ${next.w} wide and ${next.h} tall!`, 2.5);
    };
    btn('fight').onclick = () => {
      if (!save.design.some((c) => c.k === 'king')) { tip('Place your 👑 King first!', 2); return; }
      if (!save.design.some((c) => isWeapon(c.k))) { tip('You need at least one weapon to fight!', 2); return; }
      unlockAudio();
      startBattle();
    };

    // ---------- battle ----------
    function startBattle() {
      const K = KINGDOMS[level];
      const b = battle = new Battle(save.design, land().w, rival, foe?.w ?? K.w, level, save.seed);
      offerCards(`${foe?.name ?? K.name} awaits!`, CARDS, () => { for (const p of b.parts) p.hp = p.maxHp = PIECES[p.k].hp; b.startLive(); });
      b.startLive();
      resultShown = false;
      selected = null;
      setScreen('battle');
      kingsEl.querySelector('.foe .ss-kname')!.textContent = foe?.name ?? K.ruler;
      kingsEl.style.setProperty('--foe', K.color);
      buildArms();
      play('fanfare');
      tip(cam.H > cam.W * 1.2 ? '📱 Turn your phone sideways for a bigger view! Drag back and let go to fire.' : 'Drag back and let go to fire! Tap a weapon to pick it.', 5);
    }
    function myWeapons() {
      return battle ? battle.parts.filter((p) => p.side === 0 && isWeapon(p.k)) : [];
    }
    function buildArms() {
      const ws = myWeapons();
      armsEl.innerHTML = ws.map((p, i) => `<button class="ss-arm" data-w="${p.id}"><span>${PIECES[p.k].icon}</span><small>${i + 1}</small><i></i></button>`).join('') + `<button class="ss-arm flag" data-w="give" title="Give up">🏳️</button>`;
      armsEl.querySelectorAll<HTMLButtonElement>('[data-w]').forEach((b) => {
        b.onpointerdown = (e) => {
          e.stopPropagation();
          if (b.dataset.w === 'give') {
            if (!battle || battle.over) return;
            gaveUp = true;
            if (duel?.role === 'guest') friends.send('duel-quit', { to: duel.friend, id: duel.id });
            else battle.end(1);
            return;
          }
          const p = ws.find((q) => String(q.id) === b.dataset.w);
          if (p && !p.dead) { selected = p; play('click'); }
        };
      });
      if (!selected || selected.dead) selected = ws.find((p) => !p.dead) ?? null;
    }
    function updateArms() {
      if (!battle) return;
      const ws = myWeapons();
      armsEl.querySelectorAll<HTMLButtonElement>('[data-w]').forEach((b) => {
        const p = ws.find((q) => String(q.id) === b.dataset.w);
        if (!p) return;
        const W = WEAPONS[p.k as WeaponKind];
        const ready = p.dead ? 0 : 1 - Math.max(0, p.reload) / W.reload;
        b.classList.toggle('dead', p.dead);
        b.classList.toggle('sel', p === selected);
        b.classList.toggle('ready', !p.dead && battle!.canFire(p));
        b.querySelector('i')!.style.width = `${Math.round(ready * 100)}%`;
      });
      const k0 = battle.king(0), k1 = battle.king(1);
      const bar = (sel: string, k: Part | undefined) => { (kingsEl.querySelector(sel) as HTMLElement).style.width = `${k && !k.dead ? Math.max(0, (k.hp / k.maxHp) * 100) : 0}%`; };
      bar('.you em', k0);
      bar('.foe em', k1);
    }
    function pickNextWeapon() {
      const ws = myWeapons().filter((p) => !p.dead);
      if (!ws.length) { selected = null; return; }
      const ready = ws.filter((p) => battle!.canFire(p));
      const i = selected ? ws.indexOf(selected) : -1;
      const order = [...ws.slice(i + 1), ...ws.slice(0, i + 1)];
      selected = order.find((p) => ready.includes(p)) ?? order[0];
    }
    function aimFrom() {
      if (!aiming) return null;
      const pullX = aiming.sx - aiming.cx;
      const pullY = aiming.sy - aiming.cy;
      const len = Math.hypot(pullX, pullY);
      const maxPx = Math.max(110, Math.min(cam.W, cam.H) * 0.33);
      const power = Math.min(1, len / maxPx);
      const angle = Math.atan2(-pullY, pullX); // screen y goes down
      return { angle, power, len };
    }

    onBoost('cash', () => { save.gold += pile(100, save.gold * 5); persist(); updateGold(); if (screen === 'build') refreshBuild(); });
    function battleOver() {
      if (!battle || resultShown) return;
      if (duel) return duelOver();
      resultShown = true;
      const won = battle.winner === 0;
      const K = KINGDOMS[level];
      roundOver(won, foe ? 0 : Math.min(3, Math.floor((level / KINGDOMS.length) * 4)));
      const broke = battle.broken[1];
      const reward = Math.round((won ? winReward(level, broke) : loseReward(level, broke) * (1 + 0.5 * Math.min(4, save.losses ?? 0))) * (1 + perk('spoils') * 0.5) * (modOn('rich') ? 5 : 1));
      gameEvent('ko', broke);
      save.gold += reward;
      save.losses = won ? 0 : (save.losses ?? 0) + 1;
      if (foe) friends.send('fought', { to: foe.id, won });
      const firstWin = won && !foe && level === save.beaten;
      if (firstWin) save.beaten = Math.min(KINGDOMS.length, save.beaten + 1);
      if (won) {
        save.wins++;
        friends.score(save.wins);
        recordStat('stack-siege', 'Battles won');
        recordBest('stack-siege', 'Kingdoms beaten', save.beaten);
      }
      persist();
      const unlocks = firstWin ? PIECE_ORDER.filter((k) => PIECES[k].unlock === save.beaten).map((k) => `${PIECES[k].icon} ${PIECES[k].name}`) : [];
      setTimeout(() => {
        if (screen !== 'battle') return;
        play(won ? 'win' : 'lose');
        const hasNext = won && !foe && level + 1 < KINGDOMS.length;
        screenEl.innerHTML = `
          <div class="ss-panel ss-result ${won ? 'won' : 'lost'}">
            <div class="ss-big">${won ? '🏆 VICTORY!' : '💥 Your king fell!'}</div>
            <p>${foe ? (won ? `You knocked down ${foe.name}’s castle!` : `${foe.name}’s castle held. Make yours stronger and try again!`) : won ? `${K.ruler} has been bonked. ${K.name} is yours!` : `${K.ruler} wins this time. Make your castle stronger and try again!`}</p>
            <div class="ss-reward">+🪙${reward} <small>(${broke} of their pieces smashed)</small></div>
            ${unlocks.length ? `<div class="ss-unlock">New piece: ${unlocks.join(', ')}!</div>` : ''}
            ${won && !foe && level + 1 === KINGDOMS.length && firstWin ? '<div class="ss-unlock">👑 You beat every kingdom! 👑</div>' : ''}
            <div class="ss-row">
              <button class="ss-small" data-a="castle">🏰 Back to my castle</button>
              ${hasNext ? `<button class="ss-go" data-a="next">⚔️ Attack ${KINGDOMS[level + 1].name}</button>` : !won ? '<button class="ss-go" data-a="again">🔁 Try again</button>' : ''}
              <button class="ss-small" data-a="map">🗺️ Map</button>
            </div>
          </div>`;
        const on = (a: string, f: () => void) => { const b = screenEl.querySelector<HTMLButtonElement>(`[data-a="${a}"]`); if (b) b.onclick = () => { play('click'); f(); }; };
        on('castle', () => setScreen('build'));
        on('map', () => setScreen('map'));
        on('next', () => { level++; save.seed++; rival = buildBotCastle(level, save.seed); setScreen('build'); });
        on('again', () => setScreen('build'));
      }, 1400);
    }

    function duelOver() {
      if (!battle || !duel) return;
      resultShown = true;
      const d = duel;
      const won = battle.winner === 0;
      roundOver(won);
      const broke = battle.broken[1];
      const reward = won ? 150 + broke * 3 : 60 + broke * 2;
      save.gold += reward;
      if (won) {
        save.wins++;
        friends.score(save.wins);
        recordStat('stack-siege', 'Battles won');
        recordStat('stack-siege', '2 player wins');
      }
      persist();
      setTimeout(() => {
        if (screen !== 'battle') return;
        play(won ? 'win' : 'lose');
        screenEl.innerHTML = `
          <div class="ss-panel ss-result ${won ? 'won' : 'lost'}">
            <div class="ss-big">${won ? '🏆 YOU WIN!' : gaveUp ? '🏳️ You gave up' : '💥 Your king fell!'}</div>
            <p></p>
            <div class="ss-reward">+🪙${reward} <small>(${broke} of their pieces smashed)</small></div>
            <div class="ss-row">
              <button class="ss-go" data-a="again">🔁 Rematch</button>
              <button class="ss-small" data-a="castle">🏰 Make my castle stronger</button>
              <button class="ss-small" data-a="map">🗺️ Map</button>
            </div>
          </div>`;
        screenEl.querySelector('p')!.textContent = won ? `You beat ${d.name}!` : gaveUp ? `You gave up. ${d.name} wins this one!` : `${d.name} knocked down your king. Make your castle stronger and ask for a rematch!`;
        const on = (a: string, f: () => void) => { const b = screenEl.querySelector<HTMLButtonElement>(`[data-a="${a}"]`); if (b) b.onclick = () => { play('click'); f(); }; };
        on('castle', () => { foe = null; rival = buildBotCastle(level, save.seed); setScreen('build'); });
        on('map', () => setScreen('map'));
        on('again', () => { const f = lastDuelFoe; if (f && friends.others().some((o) => o.id === f.id)) askDuel(f.id, f.name); else tip('Your friend isn’t here any more.', 2.5); });
      }, 1400);
    }

    // ---------- input ----------
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      unlockAudio();
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      if (screen === 'build') {
        const c = cellFromPointer(px, py);
        const erase = e.button === 2 || tool === 'erase' || !!cellAt(save.design, c.x, c.y);
        painting = erase ? 'erase' : 'place';
        if (erase) {
          const was = tool;
          if (e.button === 2 || cellAt(save.design, c.x, c.y)) { tool = 'erase'; tryErase(c.x, c.y); tool = was; painting = was === 'erase' ? 'erase' : null; }
        } else tryPlace(c.x, c.y);
        canvas.setPointerCapture(e.pointerId);
        hover = c;
      } else if (screen === 'battle' && battle && !battle.over) {
        const w = toWorld(cam, px, py);
        // tapped one of your weapons? pick it
        let best: Part | null = null, bd = 1.3;
        for (const p of battle.weapons(0)) {
          const pos = p.body.getPosition();
          const d = Math.hypot(pos.x - w.x, pos.y - w.y);
          if (d < bd) { bd = d; best = p; }
        }
        if (best) selected = best;
        if (!selected || selected.dead) pickNextWeapon();
        if (!selected) return;
        aiming = { sx: px, sy: py, cx: px, cy: py, part: selected };
        canvas.setPointerCapture(e.pointerId);
      } else if (screen === 'title') {
        unlockAudio();
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      if (screen === 'build') {
        const c = cellFromPointer(px, py);
        const moved = !hover || hover.x !== c.x || hover.y !== c.y;
        hover = c;
        if (moved && painting === 'place') tryPlace(c.x, c.y, true);
        if (moved && painting === 'erase') { const was = tool; tool = 'erase'; tryErase(c.x, c.y, true); tool = was; }
      } else if (aiming) {
        aiming.cx = px;
        aiming.cy = py;
      }
    });
    const up = () => {
      painting = null;
      if (aiming && battle) {
        const a = aimFrom();
        const p = aiming.part;
        aiming = null;
        if (!a || a.len < 14) return; // a tap just picks the weapon
        if (p.dead) return;
        if (!battle.canFire(p)) { tip(p.reload > 0 ? 'Still loading…' : 'That weapon is tipped over!', 1.2); return; }
        if (duel?.guest) {
          // the friend's game runs the real battle: tell it, and show the shot leaving right away
          friends.send('duel-fire', { to: duel.friend, id: duel.id, i: duel.guest.hostIndex(battle.parts.indexOf(p)), a: a.angle, pw: a.power });
          p.reload = WEAPONS[p.k as WeaponKind].reload;
          p.aim = a.angle;
          const m = battle.muzzle(p);
          R.smoke(m.x, m.y, 0.5);
          play(p.k as WeaponKind);
          R.shake = Math.max(R.shake, 0.25);
          pickNextWeapon();
        } else if (battle.fire(p, a.angle, a.power)) {
          play(p.k as WeaponKind);
          R.shake = Math.max(R.shake, 0.25);
          pickNextWeapon();
        }
      }
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', () => { aiming = null; painting = null; });
    canvas.addEventListener('pointerleave', () => { if (screen === 'build' && !painting) hover = null; });

    const onKey = (e: KeyboardEvent) => {
      if (screen === 'battle' && battle) {
        const n = Number(e.key);
        if (n >= 1 && n <= 9) {
          const p = myWeapons()[n - 1];
          if (p && !p.dead) { selected = p; play('click'); }
        }
      } else if (screen === 'build') {
        const n = Number(e.key);
        if (n >= 1 && n <= 9) {
          const k = [...PIECE_ORDER, 'erase' as const][n - 1];
          if (k && (k === 'erase' || save.beaten >= PIECES[k].unlock)) { tool = k; refreshBuild(); }
        }
        if (e.key === 'e' || e.key === 'E') { tool = 'erase'; refreshBuild(); }
      }
    };
    window.addEventListener('keydown', onKey);

    // ---------- loop ----------
    function handleEvents(b: Battle, loud: boolean) {
      for (const ev of b.events.splice(0)) {
        if (ev.t === 'fire') { R.smoke(ev.x, ev.y, 0.5); R.smoke(ev.x, ev.y, 0.4); if (loud && ev.side === 1) play(ev.kind, 0.7); }
        else if (ev.t === 'hit') { R.sparks(ev.x, ev.y, Math.min(10, 2 + ev.power / 4)); if (ev.power > 25) R.shake = Math.max(R.shake, 0.35); if (loud) play(ev.k === 'ground' ? 'thud' : 'thud', Math.min(1, ev.power / 40)); }
        else if (ev.t === 'break') { R.burst(ev.x, ev.y, ev.k); if (loud) play('crack', 0.8); }
        else if (ev.t === 'boom') { R.explosion(ev.x, ev.y, ev.r); if (loud) play('boom'); }
        else if (ev.t === 'dragon') { if (loud) { play('boom', 0.5); tip(ev.side === 1 ? '🐉 A dragon! It is after your rival!' : '🐉 A dragon! It is after YOUR castle!', 3); } }
        else if (ev.t === 'king') { R.burst(ev.x, ev.y, 'king', 24); R.shake = 1; if (loud) play('king'); }
      }
    }

    function drawBattle(b: Battle, live: boolean) {
      const g = ctx;
      R.background(cam, t);
      R.world(cam);
      const K = KINGDOMS[Math.min(b.level, KINGDOMS.length - 1)];
      const colors = live ? [[PLAYER_COLOR, PLAYER_DARK], duel ? [duel.color, '#2a2a3a'] : [K.color, K.dark]] : [['#3a8ae8', '#123a7a'], [K.color, K.dark]];
      for (const p of b.parts) {
        if (p.gone) continue;
        const pos = p.body.getPosition();
        const [color, dark] = colors[p.side];
        const W = isWeapon(p.k) ? WEAPONS[p.k] : null;
        let aim = p.aim;
        if (live && aiming && aiming.part === p) { const a = aimFrom(); if (a && a.len > 4) aim = a.angle; }
        R.piece(p.k, pos.x, pos.y, p.body.getAngle(), {
          color, dark, facing: b.facing(p.side), hp: p.hp / p.maxHp, top: p.top, aim,
          ready: W ? 1 - Math.max(0, p.reload) / (W.reload * (p.side === 1 && !b.duel ? K.reload : 1)) : 1,
          hurt: p.hurtT, t, selected: live && p === selected,
        });
      }
      for (const s of b.shots) {
        const pos = s.body.getPosition();
        R.shot(s.kind, pos.x, pos.y, WEAPONS[s.kind].radius, s.body.getAngle(), s.trail, t);
      }
      if (live && aiming && !aiming.part.dead) {
        const a = aimFrom();
        if (a && a.len > 4) {
          const m = b.muzzle(aiming.part);
          const W = WEAPONS[aiming.part.k as WeaponKind];
          const speed = W.speed * Math.max(0.15, a.power);
          R.aimDots(arcPoints(m.x, m.y, a.angle, speed, modOn('aim') ? 9 : W.lob ? 0.9 : 0.55)); // aim assist shows the whole path
        }
      }
      b.dragonY = Math.max(6, (cam.groundY - 60) / cam.s - 1.6);
      if (b.dragon) R.dragon(b.dragon.x, b.dragonY, b.dragon.side === 0 ? -1 : 1, t);
      R.drawParticles();
      R.screen(cam);
      // the power bar while aiming
      if (live && aiming) {
        const a = aimFrom();
        if (a && a.len > 4) {
          g.strokeStyle = 'rgba(255,255,255,.5)';
          g.lineWidth = 3;
          g.setLineDash([6, 6]);
          g.beginPath(); g.moveTo(aiming.sx, aiming.sy); g.lineTo(aiming.cx, aiming.cy); g.stroke();
          g.setLineDash([]);
          g.fillStyle = 'rgba(10,14,30,.7)';
          g.fillRect(aiming.cx - 30, aiming.cy + 18, 60, 10);
          g.fillStyle = a.power > 0.85 ? '#ff6a3a' : '#ffd23a';
          g.fillRect(aiming.cx - 29, aiming.cy + 19, 58 * a.power, 8);
        }
      }
    }

    function drawBuild() {
      const L = land();
      R.background(cam, t);
      R.grid(cam, 0, L.w, L.h, hover && hover.x >= 0 && hover.x < L.w && hover.y >= 0 && hover.y < L.h
        ? { ...hover, ok: tool === 'erase' ? !!cellAt(save.design, hover.x, hover.y) : !canPlace(save.design, hover.x, hover.y, tool, L.w, L.h) && PIECES[tool].cost <= save.gold }
        : null);
      R.world(cam);
      const has = new Set(save.design.map((c) => `${c.x},${c.y}`));
      for (const c of save.design) {
        const y = c.k === 'king' ? c.y + 0.46 : c.k === 'flag' ? c.y + 0.48 : isWeapon(c.k) ? c.y + 0.4 : c.y + 0.5;
        R.piece(c.k, c.x + 0.5, y, 0, { color: PLAYER_COLOR, dark: PLAYER_DARK, facing: 1, hp: 1, top: !has.has(`${c.x},${c.y + 1}`), aim: 0.5, t });
      }
      // ghost of what you'd place
      if (hover && tool !== 'erase' && !painting && !canPlace(save.design, hover.x, hover.y, tool, L.w, L.h)) {
        const c = hover;
        const y = tool === 'king' ? c.y + 0.46 : tool === 'flag' ? c.y + 0.48 : isWeapon(tool) ? c.y + 0.4 : c.y + 0.5;
        R.piece(tool, c.x + 0.5, y, 0, { color: PLAYER_COLOR, dark: PLAYER_DARK, facing: 1, hp: 1, top: true, aim: 0.5, t, ghost: true });
      }
      // arrow showing which way the enemy is
      const g = ctx;
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.beginPath();
      g.moveTo(L.w + 0.3, 1.2); g.lineTo(L.w + 0.9, 1.6); g.lineTo(L.w + 0.3, 2.0); g.closePath(); g.fill();
      R.drawParticles();
      R.screen(cam);
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      t += dt;
      if (tipTimer > 0) { tipTimer -= dt; if (tipTimer <= 0) tipEl.hidden = true; }
      const b = screen === 'battle' ? battle : demo;
      if (b && duel?.guest && b === duel.guest.battle) {
        // 2 player, the friend's side: follow the battle the host is running
        const g = duel.guest;
        const view = friends.others().find((f) => f.id === duel!.friend)?.view?.duel;
        if (view) g.apply(view, now);
        g.ease(dt);
        if (!b.over && now - g.lastSnapAt > 8000) { tip(`Lost ${duel.name}. You win!`, 4); b.end(0); }
        handleEvents(b, true);
      } else if (b) {
        acc += dt;
        let n = 0;
        while (acc >= DT && n < 4) { b.step(DT); acc -= DT; n++; }
        if (n === 4) acc = 0;
        if (duel?.host && b === duel.host.battle) {
          duel.host.remember(b.events);
          // keep sending for a few seconds after the end so the friend sees it too
          if (now - duel.snapT > 60) { duel.snapT = now; friends.share({ w: land().w, duel: duel.host.snap() }); }
        }
        handleEvents(b, screen === 'battle');
      }
      R.particlesStep(dt);
      fitCamera();
      if (screen === 'build') drawBuild();
      else if (b) drawBattle(b, screen === 'battle');
      if (screen === 'battle' && battle) {
        updateArms();
        if (selected && selected.dead) pickNextWeapon();
        if (battle.over) battleOver();
      }
      if (demo && demo.over && demo.time > 0 && (screen === 'title' || screen === 'map')) {
        if (!(demo as Battle & { endT?: number }).endT) (demo as Battle & { endT?: number }).endT = demo.time;
        if (demo.time - (demo as Battle & { endT?: number }).endT! > 3) startDemo();
      }
    }

    resize();
    setScreen('title');
    raf = requestAnimationFrame(frame);

    // debug helpers for testing in dev or with ?sstest
    if (import.meta.env.DEV || location.search.includes('sstest')) {
      (window as unknown as { __ss: unknown }).__ss = {
        get save() { return save; },
        get battle() { return battle; },
        gold(n: number) { save.gold += n; persist(); updateGold(); if (screen === 'build') refreshBuild(); },
        beat(n: number) { save.beaten = n; persist(); },
        win() { battle?.end(0); },
        lose() { battle?.end(1); },
        go(s: Screen) { setScreen(s); },
        get duel() { return duel; },
        friends: () => friends.others().map((f) => ({ id: f.id, name: f.name })),
        ask(id: number) { const f = friends.others().find((o) => o.id === id) ?? friends.others()[0]; if (f) askDuel(f.id, f.name); },
      };
    }

    return () => {
      persist();
      closeAsk();
      friends.close();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('games:save', onSaveEvt);
      closeAudio();
      root.innerHTML = '';
    };
  },
};

export default game;

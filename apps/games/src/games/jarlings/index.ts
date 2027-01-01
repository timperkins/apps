// Jarlings: walk from Bramble Town up to Ember Peak, jar wild Jarlings in the tall grass, beat the Rangers
// and become the Jarling Champion. The map is in map.ts, the creatures in data.ts and battles in battle.ts.
import './style.css';
import type { GameModule } from '../types';
import {
  ELEMS, ITEMS, MOVES, SPECIES, SPECIES_BY_ID, ZONE_NAMES, healAll, makeMon, markCaught, newSave, pickWild, stats, xpFor,
  type Mon, type SaveData,
} from './data';
import { H, MAP_ROWS, NPCS, SIGNS, W, isSolid, tileAt, wildZone, zoneAt, type Npc } from './map';
import { creatureCanvas, drawPerson, drawTile } from './draw';
import { nameTag, together } from '../../net/together';
import { drawBlocky, lookOf, stride } from '../../hub/blocky';
import { onBoost } from '../../hub/boosts';
import { runBattle, trainerTeam, type BattleResult } from './battle';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import { recordResult } from '../../stats';

const SAVE_KEY = 'jarlings-save-v1';
const STEP_MS = 170;
const ENCOUNTER_CHANCE = 0.1;
const DIRS: [number, number][] = [[0, 1], [-1, 0], [1, 0], [0, -1]]; // down, left, right, up

function load(): SaveData {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as SaveData | null;
    if (s && s.v === 1) return { ...newSave(), ...s };
  } catch {
    /* bad save */
  }
  return newSave();
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

const nm = (m: Mon) => SPECIES_BY_ID[m.sp].name;
const STARTERS = ['mossling', 'cindrop', 'puddlepup'];

function mount(root: HTMLElement, { onExit }: { onExit: () => void }) {
  document.title = 'Jarlings';
  const save = load();
  const persist = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
      /* full or private */
    }
  };

  const wrap = el('div', 'jw');
  wrap.innerHTML = `
    <canvas class="jw-canvas"></canvas>
    <div class="jw-hud">
      <button class="jw-icon" data-b="exit" title="Back to games">✕</button>
      <div class="jw-place"></div>
      <div class="jw-coins"></div>
      <button class="jw-icon" data-b="team" title="Your team">🐾</button>
      <button class="jw-icon" data-b="bag" title="Bag">🎒</button>
      <button class="jw-icon" data-b="log" title="Jarlog">📖</button>
      <button class="jw-icon" data-b="mute" title="Sound"></button>
    </div>
    <div class="jw-pad">
      <button data-d="3">▲</button><button data-d="1">◀</button><button data-d="2">▶</button><button data-d="0">▼</button>
    </div>
    <button class="jw-a">A</button>
    <div class="jw-talk" hidden><div class="jw-talk-name"></div><div class="jw-talk-text"></div><div class="jw-talk-opts"></div></div>
    <div class="jw-flash"></div>`;
  root.appendChild(wrap);
  const canvas = wrap.querySelector<HTMLCanvasElement>('.jw-canvas')!;
  const ctx = canvas.getContext('2d')!;
  const placeEl = wrap.querySelector<HTMLDivElement>('.jw-place')!;
  const coinsEl = wrap.querySelector<HTMLDivElement>('.jw-coins')!;
  const talkEl = wrap.querySelector<HTMLDivElement>('.jw-talk')!;
  const flashEl = wrap.querySelector<HTMLDivElement>('.jw-flash')!;
  const muteBtn = wrap.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
  const cleanups: (() => void)[] = [];

  let busy = false; // a menu, talk or battle is open
  const held: number[] = []; // directions being held, newest last
  let battleCleanup: (() => void) | null = null;

  onBoost('cash', () => { save.coins += 120; persist(); hud(); });
  function hud() {
    coinsEl.innerHTML = `🪙 ${save.coins}`;
    const z = zoneAt(save.y);
    placeEl.textContent = z === 'town' ? 'Bramble Town' : ZONE_NAMES[z];
    muteBtn.textContent = isMuted() ? '🔇' : '🔊';
  }

  // ---------- talking ----------
  let talkDone: ((v: string) => void) | null = null;
  function talk(who: string, text: string, opts: string[] = []): Promise<string> {
    busy = true;
    held.length = 0;
    talkEl.hidden = false;
    talkEl.querySelector('.jw-talk-name')!.textContent = who;
    talkEl.querySelector('.jw-talk-text')!.textContent = text;
    const o = talkEl.querySelector<HTMLDivElement>('.jw-talk-opts')!;
    o.innerHTML = '';
    return new Promise((res) => {
      const finish = (v: string) => {
        talkDone = null;
        talkEl.hidden = true;
        busy = false;
        res(v);
      };
      for (const label of opts) {
        const b = el('button', 'jw-btn', label);
        b.addEventListener('click', (e) => { e.stopPropagation(); play('tap'); finish(label); });
        o.appendChild(b);
      }
      talkDone = opts.length ? null : () => finish('');
      if (!opts.length) o.innerHTML = '<span class="jw-more">▼</span>';
    });
  }
  talkEl.addEventListener('click', () => talkDone?.(''));

  // ---------- modal sheets ----------
  function sheet(title: string, onClose?: () => void) {
    busy = true;
    const ov = el('div', 'jw-sheet');
    ov.innerHTML = `<div class="jw-sheet-in"><div class="jw-sheet-top"><h2>${title}</h2><button class="jw-icon jw-close">✕</button></div><div class="jw-sheet-body"></div></div>`;
    wrap.appendChild(ov);
    const close = () => {
      ov.remove();
      busy = false;
      persist();
      hud();
      onClose?.();
    };
    ov.querySelector('.jw-close')!.addEventListener('click', () => { play('tap'); close(); });
    return { body: ov.querySelector<HTMLDivElement>('.jw-sheet-body')!, close, ov };
  }

  function hpBar(m: Mon) {
    const max = stats(m).maxHp;
    const f = Math.max(0, m.hp / max);
    return `<div class="jw-hp"><i style="width:${f * 100}%;background:${f > 0.5 ? '#3fd16b' : f > 0.2 ? '#ffc93a' : '#ff4a4a'}"></i></div><small>${Math.ceil(m.hp)} / ${max} HP</small>`;
  }

  function monCard(m: Mon, buttons: [string, () => void, boolean?][]) {
    const sp = SPECIES_BY_ID[m.sp];
    const c = el('div', `jw-mon${m.hp <= 0 ? ' fainted' : ''}`);
    const pic = el('div', 'jw-mon-pic');
    pic.style.setProperty('--el', ELEMS[sp.elem].color);
    pic.appendChild(creatureCanvas(sp.look, 72, true));
    c.appendChild(pic);
    const xpNow = m.xp - xpFor(m.lvl), xpNeed = xpFor(m.lvl + 1) - xpFor(m.lvl);
    const info = el('div', 'jw-mon-info', `
      <div><b>${sp.name}</b> <span class="jw-tag" style="background:${ELEMS[sp.elem].color}">${ELEMS[sp.elem].icon} ${ELEMS[sp.elem].name}</span> <em>Lv${m.lvl}</em></div>
      ${hpBar(m)}
      <div class="jw-moves">${m.moves.map((id) => `<span style="--el:${ELEMS[MOVES[id].elem].color}">${MOVES[id].name}</span>`).join('')}</div>
      <small class="jw-xp">${m.lvl >= 50 ? 'Max level' : `${xpNeed - xpNow} XP to next level`}${sp.evolve && m.lvl < sp.evolve.at ? ` · evolves at Lv${sp.evolve.at}` : ''}</small>`);
    c.appendChild(info);
    if (buttons.length) {
      const bs = el('div', 'jw-mon-btns');
      for (const [label, fn, off] of buttons) {
        const b = el('button', 'jw-btn small', label);
        b.disabled = !!off;
        b.addEventListener('click', () => { play('tap'); fn(); });
        bs.appendChild(b);
      }
      c.appendChild(bs);
    }
    return c;
  }

  function openTeam() {
    const { body } = sheet('🐾 Your Jarlings');
    const draw = () => {
      body.innerHTML = '';
      body.appendChild(el('p', 'jw-hint', 'The first Jarling goes out first in battle. Extra Jarlings rest in the Den.'));
      save.party.forEach((m, i) => {
        body.appendChild(monCard(m, [
          ['⭐ Lead', () => { save.party.splice(i, 1); save.party.unshift(m); draw(); }, i === 0],
          ['🏠 To Den', () => { save.party.splice(i, 1); save.den.push(m); draw(); }, save.party.length <= 1 || (m.hp > 0 && save.party.filter((x) => x.hp > 0).length <= 1)],
        ]));
      });
      body.appendChild(el('h3', '', `🏠 The Den (${save.den.length})`));
      if (!save.den.length) body.appendChild(el('p', 'jw-hint', 'Jarlings you jar when your team has 6 go here.'));
      save.den.forEach((m, i) => {
        body.appendChild(monCard(m, [['➕ To team', () => { save.den.splice(i, 1); save.party.push(m); draw(); }, save.party.length >= 6]]));
      });
    };
    draw();
  }

  function openBag() {
    const { body } = sheet('🎒 Bag');
    const draw = () => {
      body.innerHTML = '';
      const ids = Object.keys(ITEMS).filter((k) => (save.bag[k] ?? 0) > 0);
      if (!ids.length) body.appendChild(el('p', 'jw-hint', 'Your bag is empty. The shop in Bramble Town sells jars and berries.'));
      for (const id of ids) {
        const it = ITEMS[id];
        const row = el('div', 'jw-item', `<span class="jw-item-ic">${it.icon}</span><div><b>${it.name}</b> x${save.bag[id]}<small>${it.info}</small></div>`);
        if (it.kind !== 'jar') {
          const b = el('button', 'jw-btn small', 'Use');
          b.addEventListener('click', () => pickFor(id));
          row.appendChild(b);
        }
        body.appendChild(row);
      }
    };
    const pickFor = (id: string) => {
      const it = ITEMS[id];
      body.innerHTML = `<p class="jw-hint">Use ${it.icon} ${it.name} on who?</p>`;
      for (const m of save.party) {
        const ok = it.kind === 'revive' ? m.hp <= 0 : m.hp > 0 && m.hp < stats(m).maxHp;
        body.appendChild(monCard(m, [['Use', () => {
          save.bag[id]--;
          const max = stats(m).maxHp;
          m.hp = it.kind === 'revive' ? Math.ceil(max * it.amount) : Math.min(max, m.hp + it.amount);
          play('heal');
          draw();
        }, !ok]]));
      }
      const back = el('button', 'jw-btn', '◀ Back');
      back.addEventListener('click', draw);
      body.appendChild(back);
    };
    draw();
  }

  function openLog() {
    const { body } = sheet(`📖 Jarlog: ${save.caught.length} / ${SPECIES.length} jarred`);
    const grid = el('div', 'jw-log');
    const info = el('div', 'jw-log-info', '<p class="jw-hint">Tap a Jarling you have seen to read about it.</p>');
    SPECIES.forEach((sp, i) => {
      const seen = save.seen.includes(sp.id), got = save.caught.includes(sp.id);
      const b = el('button', `jw-log-cell${got ? ' got' : ''}`);
      b.appendChild(creatureCanvas(sp.look, 64, false, !seen));
      b.appendChild(el('span', '', `${String(i + 1).padStart(2, '0')} ${seen ? sp.name : '???'}`));
      b.addEventListener('click', () => {
        play('tap');
        if (!seen) { info.innerHTML = '<p class="jw-hint">You have not seen this one yet. Keep exploring!</p>'; return; }
        info.innerHTML = `<b>${sp.name}</b> <span class="jw-tag" style="background:${ELEMS[sp.elem].color}">${ELEMS[sp.elem].icon} ${ELEMS[sp.elem].name}</span> ${got ? '🫙 Jarred' : '👀 Seen'}<p>${sp.blurb}</p>${sp.evolve ? `<small>Evolves into ${save.seen.includes(sp.evolve.to) ? SPECIES_BY_ID[sp.evolve.to].name : '???'} at level ${sp.evolve.at}.</small>` : ''}`;
      });
      grid.appendChild(b);
    });
    body.appendChild(info);
    body.appendChild(grid);
  }

  function openShop() {
    const { body } = sheet('🛒 Jar & Berry Shop');
    const draw = () => {
      body.innerHTML = `<p class="jw-hint">You have <b>🪙 ${save.coins}</b>. Tip: hold <b>Shift</b> when you tap Buy to buy as many as you can!</p>`;
      for (const [id, it] of Object.entries(ITEMS)) {
        const row = el('div', 'jw-item', `<span class="jw-item-ic">${it.icon}</span><div><b>${it.name}</b> <span class="jw-price">🪙 ${it.price}</span><small>${it.info} You have ${save.bag[id] ?? 0}.</small></div>`);
        const buy = (n: number) => {
          n = Math.min(n, Math.floor(save.coins / it.price));
          if (n <= 0) { play('bump'); return; }
          save.coins -= n * it.price;
          save.bag[id] = (save.bag[id] ?? 0) + n;
          play('buy');
          persist();
          hud();
          draw();
        };
        const b = el('button', 'jw-btn small', 'Buy');
        b.title = 'Shift-click to buy as many as you can';
        b.disabled = save.coins < it.price;
        b.addEventListener('click', (e) => buy(e.shiftKey ? Infinity : 1));
        const mx = el('button', 'jw-btn small max', 'Max');
        mx.title = 'Buy as many as you can';
        mx.disabled = save.coins < it.price;
        mx.addEventListener('click', () => buy(Infinity));
        row.append(b, mx);
        body.appendChild(row);
      }
    };
    draw();
  }

  function chooseStarter() {
    const { body, ov, close } = sheet('🌱 Welcome to Jarlings!');
    ov.querySelector('.jw-close')!.remove();
    body.innerHTML = `<p class="jw-intro"><b>Grandpa Bramble:</b> Hello there! Wild Jarlings live in the tall grass all the way up to Ember Peak. Every Jarling keeper needs a first friend. Which one will you pick?</p>`;
    const row = el('div', 'jw-starters');
    for (const id of STARTERS) {
      const sp = SPECIES_BY_ID[id];
      const b = el('button', 'jw-starter');
      b.style.setProperty('--el', ELEMS[sp.elem].color);
      b.appendChild(creatureCanvas(sp.look, 110, true));
      b.appendChild(el('b', '', sp.name));
      b.appendChild(el('span', 'jw-tag', `${ELEMS[sp.elem].icon} ${ELEMS[sp.elem].name}`));
      b.appendChild(el('small', '', sp.blurb));
      b.addEventListener('click', () => {
        play('caught');
        save.party = [makeMon(id, 5)];
        markCaught(save, id);
        save.started = true;
        persist();
        close();
        void talk('Grandpa Bramble', `${sp.name} likes you already! Here are 5 Glow Jars and 3 Berries. Walk north through the meadow, and beat Ranger Pip to get into the woods!`);
      });
      row.appendChild(b);
    }
    body.appendChild(row);
    body.appendChild(el('p', 'jw-hint', '🍃 Leaf beats 💧 Splash · 💧 Splash beats 🔥 Ember · 🔥 Ember beats 🍃 Leaf'));
  }

  // ---------- the overworld ----------
  let px = save.x, py = save.y, dir = save.dir;
  let moving: { fx: number; fy: number; start: number } | null = null;
  let stepCount = 0;

  const npcAt = (x: number, y: number) => NPCS.find((n) => n.x === x && n.y === y && !(n.gate && save.beaten.includes(n.id)));

  function startBattle(enemies: Mon[], npc?: Npc) {
    busy = true;
    held.length = 0;
    play('encounter');
    flashEl.classList.remove('go');
    void flashEl.offsetWidth;
    flashEl.classList.add('go');
    setTimeout(() => {
      battleCleanup = runBattle(wrap, { enemies, npc, zone: zoneAt(py) }, save, (r) => endBattle(r, npc));
    }, 450);
  }

  function endBattle(r: BattleResult, npc?: Npc) {
    battleCleanup?.();
    battleCleanup = null;
    busy = false;
    for (const m of save.party) if (m.hp < 0) m.hp = 0;
    if (r === 'lose') {
      healAll(save);
      save.coins = Math.floor(save.coins / 2);
      px = 10; py = 54; dir = 3;
      save.x = px; save.y = py;
    }
    let champ = false;
    if (r === 'win' && npc) {
      if (!save.beaten.includes(npc.id)) save.beaten.push(npc.id);
      if (npc.boss && !save.champion) {
        save.champion = true;
        champ = true;
        recordResult({ game: 'jarlings', outcome: 'win', mode: 'champion' });
      }
    }
    persist();
    hud();
    if (champ) showChampion();
  }

  function showChampion() {
    const { body } = sheet('🏆 Jarling Champion!');
    body.innerHTML = `<div class="jw-champ">🏆</div><p class="jw-intro">You beat Keeper Vulka on top of Ember Peak. You are the <b>Jarling Champion</b>!</p>
      <p class="jw-hint">You have jarred ${save.caught.length} of ${SPECIES.length} Jarlings. Can you fill the whole Jarlog? Some say a shimmering Aurorix lives in the ash grass of Ember Peak...</p>`;
    play('win');
  }

  async function interact(x: number, y: number) {
    const npc = npcAt(x, y);
    if (npc) {
      const beaten = save.beaten.includes(npc.id);
      if (!npc.team) return talk(npc.name, npc.hello);
      if (!save.party.some((m) => m.hp > 0)) return talk(npc.name, 'Your Jarlings are all tired out! Go heal them at the Glow Well first.');
      if (!beaten) return startBattle(trainerTeam(npc, false), npc);
      const v = await talk(npc.name, `${npc.after ?? 'Good battle!'} Want a rematch? My team got stronger!`, ['Battle!', 'Not now']);
      if (v === 'Battle!') startBattle(trainerTeam(npc, true), npc);
      return;
    }
    const t = tileAt(x, y);
    if (t === 'W') {
      healAll(save);
      persist();
      play('heal');
      return talk('Glow Well', 'You splash your Jarlings with glowing water. They feel great!');
    }
    if (t === 'S') return openShop();
    if (t === 'D') {
      healAll(save);
      persist();
      play('heal');
      return talk('Mom', 'Welcome home! Have a snack and a nap... Your Jarlings are all rested! (Tap 🐾 any time to visit the Den.)');
    }
    if (t === 's') return talk('Sign', SIGNS[`${x},${y}`] ?? 'The sign is too faded to read.');
  }

  function tryMove(d: number) {
    dir = d;
    const [dx, dy] = DIRS[d];
    const nx = px + dx, ny = py + dy;
    if (isSolid(tileAt(nx, ny)) || npcAt(nx, ny)) {
      play('bump');
      void interact(nx, ny);
      return;
    }
    moving = { fx: px, fy: py, start: performance.now() };
    px = nx; py = ny;
    if (++stepCount % 2 === 0) play('step');
  }

  function arrived() {
    save.x = px; save.y = py; save.dir = dir;
    hud();
    persist();
    const zone = wildZone(tileAt(px, py));
    if (zone && save.party.some((m) => m.hp > 0) && Math.random() < ENCOUNTER_CHANCE) {
      startBattle([pickWild(zone)]);
    }
  }

  // ---------- input ----------
  const KEYS: Record<string, number> = { ArrowDown: 0, s: 0, S: 0, ArrowLeft: 1, a: 1, A: 1, ArrowRight: 2, d: 2, D: 2, ArrowUp: 3, w: 3, W: 3 };
  const press = (d: number) => { if (!held.includes(d)) held.push(d); };
  const release = (d: number) => { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); };
  function actionKey() {
    if (talkDone) return talkDone('');
    if (busy) return;
    const [dx, dy] = DIRS[dir];
    void interact(px + dx, py + dy);
  }
  const onDown = (e: KeyboardEvent) => {
    unlockAudio();
    if (battleCleanup) return;
    if (e.key in KEYS) { e.preventDefault(); press(KEYS[e.key]); }
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') { e.preventDefault(); actionKey(); }
    else if (e.key === 'Escape') {
      const close = wrap.querySelector<HTMLButtonElement>('.jw-sheet .jw-close');
      close?.click();
    }
  };
  const onUp = (e: KeyboardEvent) => { if (e.key in KEYS) release(KEYS[e.key]); };
  const onBlur = () => { held.length = 0; };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);
  cleanups.push(() => {
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('keyup', onUp);
    window.removeEventListener('blur', onBlur);
  });
  for (const b of wrap.querySelectorAll<HTMLButtonElement>('.jw-pad button')) {
    const d = Number(b.dataset.d);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); b.setPointerCapture(e.pointerId); press(d); });
    const up = () => release(d);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
  }
  wrap.querySelector('.jw-a')!.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); actionKey(); });
  wrap.querySelector('.jw-hud')!.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-b]');
    if (!b) return;
    unlockAudio();
    play('tap');
    const what = b.dataset.b;
    if (what === 'exit') { persist(); onExit(); return; }
    if (what === 'mute') { setMuted(!isMuted()); hud(); return; }
    if (busy || !save.started) return;
    if (what === 'team') openTeam();
    if (what === 'bag') openBag();
    if (what === 'log') openLog();
  });

  // ---------- friends ----------
  // friends climb the same mountain with their own teams
  interface Seen { x: number; y: number; dir: number; mov: boolean; fight: boolean }
  const friends = together<Seen>(wrap, {
    game: 'jarlings', unit: ' 🐾', onChange: () => { if (save.started) friends.playing(true); },
    mix: (a, b, f) => ({ ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
  });
  cleanups.push(() => friends.close());
  friends.listen('win', (from) => {
    if (!save.started) return;
    save.coins += 25;
    hud();
    friends.say(`${from.name} beat a trainer! You get 🪙 25.`);
  });
  let friendsOn = false, beaten = save.beaten.length;
  function withFriends(x: number, y: number) {
    if (!save.started) return;
    if (!friendsOn) { friendsOn = true; friends.playing(true); }
    if (save.beaten.length > beaten) friends.send('win');
    beaten = save.beaten.length;
    friends.score(save.party.length + save.den.length);
    friends.share({ x: +x.toFixed(2), y: +y.toFixed(2), dir, mov: !!moving, fight: !!battleCleanup });
  }

  // ---------- render loop ----------
  let cw = 0, ch = 0, dpr = 1;
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = r.width; ch = r.height;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  cleanups.push(() => ro.disconnect());
  resize();

  let raf = 0;
  const t0 = performance.now();
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const time = (now - t0) / 1000;
    // movement
    let fx = px, fy = py, phase = 0;
    if (moving) {
      const p = Math.min(1, (now - moving.start) / STEP_MS);
      fx = moving.fx + (px - moving.fx) * p;
      fy = moving.fy + (py - moving.fy) * p;
      phase = p;
      if (p >= 1) {
        moving = null;
        arrived();
      }
    }
    if (!moving && !busy && held.length && save.started) tryMove(held[held.length - 1]);
    withFriends(fx, fy);
    if (battleCleanup) return; // the battle screen covers the map

    const s = Math.max(28, Math.round(Math.min(cw, ch) / 10));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const viewW = cw / s, viewH = ch / s;
    let camX = fx + 0.5 - viewW / 2, camY = fy + 0.5 - viewH / 2;
    camX = W <= viewW ? (W - viewW) / 2 : Math.max(0, Math.min(W - viewW, camX));
    camY = H <= viewH ? (H - viewH) / 2 : Math.max(0, Math.min(H - viewH, camY));
    ctx.fillStyle = '#1b1530';
    ctx.fillRect(0, 0, cw, ch);
    const x0 = Math.floor(camX) - 1, y0 = Math.floor(camY) - 2;
    const x1 = Math.ceil(camX + viewW) + 1, y1 = Math.ceil(camY + viewH) + 1;
    for (const pass of [0, 1] as const) {
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
          const t = MAP_ROWS[ty][tx];
          drawTile(ctx, t, tx, ty, Math.floor((tx - camX) * s), Math.floor((ty - camY) * s), s, time, (dx, dy) => tileAt(tx + dx, ty + dy), pass);
        }
      }
      if (pass === 1) break;
      // people, sorted so lower ones draw on top
      const people: { y: number; draw: () => void }[] = [];
      for (const n of NPCS) {
        if (n.y < y0 || n.y > y1) continue;
        const aside = n.gate && save.beaten.includes(n.id);
        const nx = n.x + (aside ? 0.85 : 0);
        const face = Math.abs(n.x - px) + Math.abs(n.y - py) <= 1 ? (py < n.y ? 3 : py > n.y ? 0 : px < n.x ? 1 : 2) : 0;
        people.push({ y: n.y, draw: () => {
          drawPerson(ctx, (nx - camX) * s, (n.y - camY) * s, s, face, n.hat, n.shirt, 0);
          if (n.team && !save.beaten.includes(n.id)) {
            ctx.fillStyle = '#ffe066';
            ctx.font = `900 ${Math.round(s * 0.4)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('!', (nx + 0.5 - camX) * s, (n.y - camY) * s - s * 0.05 + Math.sin(time * 4) * 2);
          }
        } });
      }
      for (const o of friends.others()) {
        const v = o.view;
        if (!v) continue;
        people.push({ y: v.y, draw: () => {
          const x = (v.x + 0.5 - camX) * s, y = (v.y + 0.95 - camY) * s;
          drawBlocky(ctx, x, y, s * 0.92, lookOf(o.char), { look: v.dir === 1 ? -1 : v.dir === 2 ? 1 : 0, back: v.dir === 3, walk: stride(time * 11, !!v.mov, v.dir === 1 ? -1 : v.dir === 2 ? 1 : 0) });
          nameTag(ctx, o, x, y - s * 1.05, Math.max(11, s * 0.26));
          if (v.fight) { ctx.font = `${s * 0.4}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('⚔️', x, y - s * 1.35); }
        } });
      }
      people.push({ y: fy, draw: () => drawPerson(ctx, (fx - camX) * s, (fy - camY) * s - (moving ? Math.abs(Math.sin(phase * Math.PI)) * s * 0.06 : 0), s, dir, '#e8402a', '#2f6bd0', moving ? phase + (stepCount % 2) : 0) });
      people.sort((a, b) => a.y - b.y).forEach((p) => p.draw());
    }
    // tall grass covers your feet
    const here = tileAt(px, py);
    if (!moving && wildZone(here)) {
      ctx.fillStyle = here === ',' ? '#5aa844' : here === ';' ? '#3a7a34' : here === '^' ? '#8a3a2a' : '#4a7a5a';
      ctx.globalAlpha = 0.85;
      ctx.fillRect((px - camX) * s + s * 0.2, (py - camY) * s + s * 0.78, s * 0.6, s * 0.22);
      ctx.globalAlpha = 1;
    }
  }
  raf = requestAnimationFrame(frame);

  hud();
  if (!save.started) chooseStarter();

  return () => {
    cancelAnimationFrame(raf);
    battleCleanup?.();
    persist();
    for (const c of cleanups) c();
    wrap.remove();
  };
}

const mod: GameModule = { mount };
export default mod;

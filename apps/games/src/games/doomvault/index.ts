// Doomvault: an action roguelike. Pick a hero, fight down 12 random floors of the vault,
// grab loot and upgrades, and beat King Gloop, Rattlebones and Infernox the Ember Wyrm.
import { aimAt } from '../../hub/mods/aim';
import { resetPerks } from '../../hub/mods/state';
import './style.css';
import type { GameModule } from '../types';
import { HEROES, LAST_FLOOR, RARITY_COLOR, XP_FOR_LEVEL, type HeroId, type Upgrade, type BossDef } from './data';
import { Run, drawHeroSprite, drawMonsterSprite, type Delver, type Input } from './game';
import { together } from '../../net/together';
import { stride } from '../../hub/blocky';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import { recordBest, recordStat } from '../../hub/account';
import { dropRun, keepRun, keptNote, keptRun } from '../../hub/keep';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';

const BEST_KEY = 'doomvault-best';
const HERO_KEY = 'doomvault-hero';
const GAME_ID = 'doomvault';

function loadNum(k: string) {
  try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; }
}
function save(k: string, v: string) {
  try { localStorage.setItem(k, v); } catch { /* private mode */ }
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="dv">
      <canvas class="dv-canvas"></canvas>
      <div class="dv-hud" hidden>
        <div class="dv-stats">
          <div class="dv-bar dv-hp"><i></i><span></span></div>
          <div class="dv-bar dv-xp"><i></i><span></span></div>
          <div class="dv-row"><b class="dv-gold"></b><b class="dv-pots"></b><b class="dv-floor"></b></div>
        </div>
        <div class="dv-boss" hidden><div class="dv-boss-name"></div><div class="dv-bar"><i></i></div></div>
        <div class="dv-abil">
          <div class="dv-ab" data-ab="dash"><span>💨</span><i></i><small>Space</small></div>
          <div class="dv-ab" data-ab="special"><span></span><i></i><small>R-click/Q</small></div>
          <div class="dv-ab" data-ab="potion"><span>🧪</span><b></b><small>F</small></div>
        </div>
        <div class="dv-prompt" hidden></div>
        <div class="dv-banner" hidden><h2></h2><p></p></div>
        <div class="dv-toast" hidden></div>
      </div>
      <div class="dv-touch" hidden>
        <div class="dv-stick"><i></i></div>
        <button class="dv-tb dv-tb-atk" data-t="attack">⚔️</button>
        <button class="dv-tb dv-tb-dash" data-t="dash">💨</button>
        <button class="dv-tb dv-tb-sp" data-t="special">✨</button>
        <button class="dv-tb dv-tb-pot" data-t="potion">🧪</button>
        <button class="dv-tb dv-tb-use" data-t="use" hidden>USE</button>
      </div>
      <div class="dv-top">
        <button data-b="pause" title="Pause" hidden>II</button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="dv-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.dv')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.dv-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const dark = document.createElement('canvas');
    const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
    const hud = $('.dv-hud'), overlay = $('.dv-overlay'), touchUi = $('.dv-touch');
    const hpBar = $('.dv-hp i'), hpText = $('.dv-hp span'), xpBar = $('.dv-xp i'), xpText = $('.dv-xp span');
    const goldEl = $('.dv-gold'), potsEl = $('.dv-pots'), floorEl = $('.dv-floor');
    const bossBox = $('.dv-boss'), bossName = $('.dv-boss-name'), bossBar = $('.dv-boss .dv-bar i');
    const promptEl = $('.dv-prompt'), banner = $('.dv-banner'), toastEl = $('.dv-toast');
    const muteBtn = $<HTMLButtonElement>('[data-b="mute"]'), pauseBtn = $<HTMLButtonElement>('[data-b="pause"]');
    const abDash = $('[data-ab="dash"] i'), abSpecial = $('[data-ab="special"] i'), abSpecialIcon = $('[data-ab="special"] span'), abPots = $('[data-ab="potion"] b');
    const useBtn = $<HTMLButtonElement>('.dv-tb-use');

    let run: Run | null = null;
    let hero: HeroId = (localStorage.getItem(HERO_KEY) as HeroId) || 'knight';
    if (!HEROES.some((h) => h.id === hero)) hero = 'knight';
    let best = loadNum(BEST_KEY);
    let stopped = false;
    let touchMode = matchMedia('(pointer: coarse)').matches;
    if (touchMode) wrap.classList.add('dv-is-touch');
    let toastT = 0;
    let bannerT = 0;
    let titleAnim = 0;
    let keyPickNow: (e: KeyboardEvent) => void = () => {};

    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();

    // ---------- canvas size ----------
    let W = 0, H = 0, dpr = 1;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.width = Math.round(wrap.clientWidth * dpr);
      H = canvas.height = Math.round(wrap.clientHeight * dpr);
    }
    resize();
    addEventListener('resize', resize);

    // ---------- input ----------
    const keys = new Set<string>();
    const mouse = { x: 0, y: 0, down: false, right: false };
    const pressed = { dash: false, special: false, potion: false, use: false };
    const stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    const held = { attack: false };

    function onKey(e: KeyboardEvent) {
      const k = e.key.toLowerCase();
      if (e.type === 'keydown') {
        if (!run || overlay.childElementCount) {
          if (k === 'escape' && run && overlay.querySelector('.dv-pause')) resume();
          return;
        }
        if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
        if (e.repeat) return;
        keys.add(k);
        if (k === ' ' || k === 'shift') pressed.dash = true;
        if (k === 'q') pressed.special = true;
        if (k === 'f' || k === 'r') pressed.potion = true;
        if (k === 'e' || k === 'enter') pressed.use = true;
        if (k === 'p' || k === 'escape') pause();
      } else keys.delete(k);
    }
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    const blur = () => { keys.clear(); mouse.down = false; held.attack = false; };
    addEventListener('blur', blur);

    // any touch anywhere (menus too) switches on the touch buttons; a mouse click switches them off
    wrap.addEventListener('pointerdown', (e) => setTouch(e.pointerType === 'touch'), true);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      unlockAudio();
      if (e.pointerType === 'touch') return;
      mouse.x = e.offsetX * dpr; mouse.y = e.offsetY * dpr;
      if (e.button === 2) { pressed.special = true; mouse.right = true; } else mouse.down = true;
    });
    canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { mouse.x = e.offsetX * dpr; mouse.y = e.offsetY * dpr; } });
    const onUp = (e: PointerEvent) => { if (e.pointerType !== 'touch') { if (e.button === 2) mouse.right = false; else mouse.down = false; } };
    addEventListener('pointerup', onUp);

    function setTouch(on: boolean) {
      if (touchMode === on) return;
      touchMode = on;
      wrap.classList.toggle('dv-is-touch', on);
      touchUi.hidden = !on || !run;
    }
    // touch stick (left half) and buttons
    const stickEl = $('.dv-stick'), stickKnob = $('.dv-stick i');
    touchUi.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-t]');
      if (t) {
        const a = t.dataset.t!;
        if (a === 'attack') held.attack = true;
        else (pressed as Record<string, boolean>)[a] = true;
        t.classList.add('on');
        t.setPointerCapture(e.pointerId);
        return;
      }
      if (e.clientX < wrap.clientWidth * 0.55 && stick.id < 0) {
        stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = 0; stick.y = 0;
        stickEl.style.left = `${e.clientX}px`; stickEl.style.top = `${e.clientY}px`;
        stickEl.classList.add('on');
        touchUi.setPointerCapture(e.pointerId);
      }
    });
    touchUi.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stick.id) return;
      let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
      const l = Math.hypot(dx, dy), max = 50;
      if (l > max) { dx = (dx / l) * max; dy = (dy / l) * max; }
      stick.x = dx / max; stick.y = dy / max;
      stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    const endTouch = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-t]');
      if (t) { t.classList.remove('on'); if (t.dataset.t === 'attack') held.attack = false; }
      if (e.pointerId === stick.id) {
        stick.id = -1; stick.x = 0; stick.y = 0;
        stickKnob.style.transform = '';
        stickEl.classList.remove('on');
      }
    };
    touchUi.addEventListener('pointerup', endTouch);
    touchUi.addEventListener('pointercancel', endTouch);

    function readInput(): Input {
      let mx = 0, my = 0;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) my -= 1;
      if (keys.has('s') || keys.has('arrowdown')) my += 1;
      if (stick.id >= 0) { mx = stick.x; my = stick.y; }
      const aim = run ? run.screenToWorld(mouse.x, mouse.y, W, H) : { x: 0, y: 0 };
      const inp: Input = {
        mx, my, aimX: aim.x, aimY: aim.y, aimAuto: touchMode,
        attack: touchMode ? held.attack : mouse.down,
        dash: pressed.dash, special: pressed.special, potion: pressed.potion, use: pressed.use,
      };
      pressed.dash = pressed.special = pressed.potion = pressed.use = false;
      return inp;
    }

    // ---------- top buttons ----------
    root.querySelector('.dv-top')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      if (b === 'mute') { setMuted(!isMuted()); showMute(); }
      if (b === 'exit') onExit();
      if (b === 'pause') pause();
    });

    // ---------- screens ----------
    function clearOverlay() { overlay.innerHTML = ''; }

    // friends delve the same floors: everyone fights their own monsters, and hurts yours when they're next to you
    const friends = together<Delver>(root, {
      game: 'doomvault', unit: ' 🪜', onChange: () => { if (run && !run.over) friends.playing(true); },
      mix: (a, b, f) => ({ ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    let bosses = 0;
    friends.listen('boss', (from) => {
      if (!run || run.over) return;
      run.p.gold += 25;
      run.goldTotal += 25;
      run.heal(40);
      friends.say(`${from.name} beat a boss! You get 25 gold and some health.`);
    });
    function withFriends(dt: number, r: Run) {
      if (r.bossesBeaten === bosses + 1) friends.send('boss');
      bosses = r.bossesBeaten;
      friends.score(r.floor);
      if (!r.over) friends.share(r.delver());
      r.helped(dt, friends.others());
    }

    function showTitle() {
      const kept = keptNote(GAME_ID);
      run = null;
      friends.playing(false);
      hud.hidden = true;
      touchUi.hidden = true;
      pauseBtn.hidden = true;
      overlay.innerHTML = `
        <div class="dv-title">
          <h1 class="dv-logo">DOOMVAULT</h1>
          <p class="dv-sub">Delve 12 floors. Grab the loot. Beat 3 giant bosses. Don't get knocked out!</p>
          <div class="dv-heroes"></div>
          ${kept ? `<button class="dv-btn dv-keep">KEEP DELVING<br><small>${esc(kept)}</small></button>` : ''}
          <button class="dv-btn dv-go${kept ? ' dv-btn2' : ''}">ENTER THE VAULT</button>
          <p class="dv-best">${best ? `Deepest floor: <b>${best}</b>${best > LAST_FLOOR ? ' (endless!)' : ''}` : 'Every run is a brand new random dungeon.'}</p>
          <p class="dv-help">${touchMode ? 'Left side: move · ⚔️ hold to attack (aims by itself) · 💨 dash · ✨ special · 🧪 potion' : 'WASD move · mouse aim · click/hold attack · Space dash · right click or Q special · F potion · E use'}</p>
        </div>`;
      const box = overlay.querySelector('.dv-heroes')!;
      for (const h of HEROES) {
        const card = document.createElement('button');
        card.className = 'dv-hero' + (h.id === hero ? ' on' : '');
        card.innerHTML = `<canvas width="140" height="120"></canvas><b>${esc(h.name)}</b><em>${esc(h.title)}</em><p>${esc(h.blurb)}</p>
          <div class="dv-hero-stats"><span>❤️ ${h.hp}</span><span>⚔️ ${esc(h.attack)}</span><span>✨ ${esc(h.special)}</span></div>`;
        card.addEventListener('click', () => {
          unlockAudio(); play('click');
          hero = h.id; save(HERO_KEY, hero);
          box.querySelectorAll('.dv-hero').forEach((c) => c.classList.remove('on'));
          card.classList.add('on');
        });
        card.addEventListener('dblclick', () => start());
        box.appendChild(card);
      }
      overlay.querySelector('.dv-go')!.addEventListener('click', () => start());
      overlay.querySelector('.dv-keep')?.addEventListener('click', () => {
        const k = keptRun<ReturnType<Run['keep']>>(GAME_ID);
        if (k && HEROES.some((h) => h.id === k.hero)) start(k); else showTitle();
      });
    }

    function drawTitleHeroes(dt: number) {
      titleAnim += dt;
      overlay.querySelectorAll<HTMLCanvasElement>('.dv-hero canvas').forEach((c, i) => {
        const g = c.getContext('2d')!;
        g.clearRect(0, 0, c.width, c.height);
        const grd = g.createRadialGradient(70, 70, 5, 70, 70, 70);
        grd.addColorStop(0, 'rgba(255,190,110,.35)'); grd.addColorStop(1, 'rgba(255,190,110,0)');
        g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
        g.save(); g.translate(0, 8); g.scale(2, 2);
        const h = HEROES[i];
        const face = Math.sin(titleAnim * 1.3 + i) * 0.6;
        drawHeroSprite(g, h.id, 30, 40, face, stride(titleAnim * 6, true, Math.cos(face)), false, 0);
        const mons = ['slime', 'archer', 'imp'];
        g.save(); g.translate(56, 44); g.scale(0.8, 0.8);
        drawMonsterSprite(g, mons[i], 12, titleAnim, Math.PI, false);
        g.restore();
        g.restore();
      });
    }

    /** Each run gets one more try at the floor you were knocked out on. `counted` is what that floor's start already added to your stats. */
    let tryUsed = false, counted = { kills: 0, bosses: 0 };
    function start(kept?: ReturnType<Run['keep']>) {
      if (!kept) { tryUsed = false; }
      counted = { kills: 0, bosses: 0 };
      if (kept) hero = kept.hero;
      unlockAudio();
      play('stairs');
      clearOverlay();
      hud.hidden = false;
      pauseBtn.hidden = false;
      touchUi.hidden = !touchMode;
      bossBox.hidden = true;
      if (!kept) recordStat(GAME_ID, 'Runs');
      const h = HEROES.find((q) => q.id === hero)!;
      abSpecialIcon.textContent = h.id === 'knight' ? '🌪️' : h.id === 'ranger' ? '🏹' : '☄️';
      $('[data-ab="special"] small').textContent = touchMode ? '' : 'R-click/Q';
      if (!kept) { resetPerks(); dropRun(GAME_ID); }
      friends.playing(true);
      run = new Run(hero, {
        levelUp: (choices) => pickCards('LEVEL UP!', 'Pick one power:', choices, false),
        chest: (choices, big) => pickCards(big ? 'BOSS TREASURE!' : 'TREASURE CHEST!', 'Pick one:', choices, big),
        seed: () => friends.seed(),
        died: () => endScreen(false),
        won: () => endScreen(true),
        floor: (n, name, boss) => {
          showBanner(boss ? `FLOOR ${n} · BOSS` : `FLOOR ${n}`, name);
          if (n > best) { best = n; save(BEST_KEY, String(best)); }
          recordBest(GAME_ID, 'Deepest floor', n);
          bossBox.hidden = true;
          // each new floor is kept, so leaving in the middle of one only costs you that floor
          if (run && n > 1) keepRun(GAME_ID, `${run.hero.name}, floor ${n}, level ${run.p.level}`, run.keep());
        },
        boss: (b: BossDef) => { showBanner(b.name, b.title, true); bossName.textContent = b.name; bossBox.hidden = false; },
        toast: (msg) => toast(msg),
      });
      if (kept) run.restore(kept);
      else {
        if (takeBoost('cash')) run.p.gold += 60;
        if (takeBoost('potion')) run.p.potions = 3;
      }
      // handy for testing in the dev server only
      if (import.meta.env.DEV) (window as unknown as { __dv: Run }).__dv = run;
    }

    function showBanner(title: string, sub: string, boss = false) {
      banner.querySelector('h2')!.textContent = title;
      banner.querySelector('p')!.textContent = sub;
      banner.classList.toggle('boss', boss);
      banner.hidden = false;
      banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show');
      bannerT = boss ? 2.6 : 2.4;
    }

    function toast(msg: string) {
      toastEl.textContent = msg;
      toastEl.hidden = false;
      toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show');
      toastT = 2.2;
    }

    function pickCards(title: string, sub: string, choices: Upgrade[], big: boolean) {
      if (!run) return;
      const r = run;
      if (!choices.length) { r.paused = false; return; }
      overlay.innerHTML = `<div class="dv-pick ${big ? 'big' : ''}"><h2>${esc(title)}</h2><p>${esc(sub)}</p><div class="dv-cards"></div><small>${touchMode ? '' : 'Keys 1, 2, 3 work too'}</small></div>`;
      const box = overlay.querySelector('.dv-cards')!;
      let chosen = false;
      const choose = (u: Upgrade) => {
        if (chosen) return;
        chosen = true;
        play('pickup');
        r.take(u);
        clearOverlay();
        removeEventListener('keydown', keyPick);
        r.paused = false;
        keys.clear(); mouse.down = false;
        toast(`${u.icon} ${u.name}!`);
      };
      const keyPick = (e: KeyboardEvent) => { const i = Number(e.key) - 1; if (choices[i]) choose(choices[i]); };
      removeEventListener('keydown', keyPickNow);
      keyPickNow = keyPick;
      addEventListener('keydown', keyPick);
      choices.forEach((u, i) => {
        const c = document.createElement('button');
        c.className = 'dv-card';
        c.style.setProperty('--rc', RARITY_COLOR[u.rarity]);
        const have = r.taken[u.id] ?? 0;
        c.innerHTML = `<span class="dv-card-icon">${u.icon}</span><b>${esc(u.name)}</b><em>${u.rarity}${have ? ` · have ${have}` : ''}</em><p>${esc(u.desc)}</p>`;
        c.style.animationDelay = `${i * 0.08}s`;
        // a short delay so a held click doesn't pick a card by accident
        setTimeout(() => c.addEventListener('click', () => choose(u)), 350);
        box.appendChild(c);
      });
    }

    function pause() {
      if (!run || run.over || run.paused) return;
      run.paused = true;
      overlay.innerHTML = `<div class="dv-pause"><h2>PAUSED</h2>
        <div class="dv-owned">${run.takenList.map((u) => `<span title="${esc(u.name)}: ${esc(u.desc)}" style="--rc:${RARITY_COLOR[u.rarity]}">${u.icon}</span>`).join('') || '<em>No powers yet. Level up and open chests!</em>'}</div>
        <button class="dv-btn" data-p="resume">Keep going</button>
        <button class="dv-btn dv-btn2" data-p="quit">Give up</button></div>`;
      overlay.querySelector('[data-p="resume"]')!.addEventListener('click', resume);
      overlay.querySelector('[data-p="quit"]')!.addEventListener('click', () => { clearOverlay(); if (run) { run.paused = false; run.over = true; } endScreen(false); });
    }
    function resume() {
      if (!run) return;
      clearOverlay();
      run.paused = false;
      keys.clear(); mouse.down = false;
    }

    function endScreen(won: boolean) {
      if (!run) return;
      const r = run;
      friends.playing(false);
      roundOver(won);
      const floorStart = won || tryUsed ? null : keptRun<ReturnType<Run['keep']>>(GAME_ID);
      dropRun(GAME_ID);
      touchUi.hidden = true;
      if (won) { recordStat(GAME_ID, 'Wins'); }
      if (r.bossesBeaten > counted.bosses) recordStat(GAME_ID, 'Bosses beaten', r.bossesBeaten - counted.bosses);
      if (r.kills > counted.kills) recordStat(GAME_ID, 'Monsters beaten', r.kills - counted.kills);
      const mins = Math.floor(r.time / 60), secs = Math.floor(r.time % 60);
      overlay.innerHTML = `<div class="dv-end ${won ? 'won' : ''}">
        <h2>${won ? 'VICTORY!' : 'KNOCKED OUT!'}</h2>
        <p>${won ? `${esc(r.hero.name)} beat Infernox and conquered the DOOMVAULT!` : `${esc(r.hero.name)} made it to floor ${r.floor}.`}</p>
        <div class="dv-end-stats">
          <div><b>${r.floor}</b><small>floor</small></div>
          <div><b>${r.kills}</b><small>monsters</small></div>
          <div><b>${r.bossesBeaten}</b><small>bosses</small></div>
          <div><b>${r.goldTotal}</b><small>gold</small></div>
          <div><b>${r.p.level}</b><small>level</small></div>
          <div><b>${mins}:${String(secs).padStart(2, '0')}</b><small>time</small></div>
        </div>
        <div class="dv-owned">${r.takenList.map((u) => `<span title="${esc(u.name)}" style="--rc:${RARITY_COLOR[u.rarity]}">${u.icon}</span>`).join('')}</div>
        ${won ? '<button class="dv-btn" data-e="endless">Keep delving (endless mode)</button>' : ''}
        ${floorStart ? `<button class="dv-btn" data-e="retry">Try floor ${floorStart.floor} again (once per run)</button>` : ''}
        <button class="dv-btn ${won || floorStart ? 'dv-btn2' : ''}" data-e="again">Play again</button>
        <button class="dv-btn dv-btn2" data-e="title">Change hero</button>
      </div>`;
      overlay.querySelector('[data-e="again"]')!.addEventListener('click', () => start());
      overlay.querySelector('[data-e="title"]')!.addEventListener('click', () => showTitle());
      overlay.querySelector('[data-e="retry"]')?.addEventListener('click', () => {
        const k = floorStart!;
        k.p.hp = k.stats.maxHp;
        start(k);
        tryUsed = true;
        counted = { kills: k.kills, bosses: k.bossesBeaten };
      });
      overlay.querySelector('[data-e="endless"]')?.addEventListener('click', () => {
        clearOverlay();
        r.over = false; r.won = false; r.endless = true; r.stairsOpen = true;
        friends.playing(true);
        touchUi.hidden = !touchMode;
        toast('Endless mode! How deep can you go?');
      });
    }

    // ---------- HUD ----------
    function updateHud(dt: number) {
      if (!run) return;
      const r = run, p = r.p, s = r.stats;
      hpBar.style.width = `${(Math.max(0, p.hp) / s.maxHp) * 100}%`;
      hpText.textContent = `${Math.ceil(Math.max(0, p.hp))} / ${Math.round(s.maxHp)}`;
      const need = XP_FOR_LEVEL(p.level);
      xpBar.style.width = `${(p.xp / need) * 100}%`;
      xpText.textContent = `Level ${p.level}`;
      goldEl.textContent = `💰 ${p.gold}`;
      potsEl.textContent = `🧪 ${p.potions}`;
      floorEl.textContent = `Floor ${r.floor}`;
      abDash.style.height = `${Math.max(0, p.dashCd / s.dashCd) * 100}%`;
      abSpecial.style.height = `${Math.max(0, p.specialCd / (r.hero.specialCd * s.specialCd)) * 100}%`;
      abPots.textContent = String(p.potions);
      if (r.boss) bossBar.style.width = `${(Math.max(0, r.boss.hp) / r.boss.maxHp) * 100}%`;
      else if (!bossBox.hidden && !r.isBossFloor()) bossBox.hidden = true;
      else if (!r.boss && !bossBox.hidden) bossBar.style.width = '0%';
      promptEl.hidden = !r.prompt;
      if (r.prompt) promptEl.textContent = touchMode ? r.prompt.replace('  [E]', '') : r.prompt;
      useBtn.hidden = !r.prompt || !r.prompt.includes('[E]');
      if (toastT > 0 && (toastT -= dt) <= 0) toastEl.hidden = true;
      if (bannerT > 0 && (bannerT -= dt) <= 0) banner.hidden = true;
    }

    // ---------- loop ----------
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (run) {
        run.update(dt, readInput());
        withFriends(dt, run);
        run.draw(ctx, W, H, dark);
        updateHud(dt);
      } else {
        drawTitleBg(dt);
        drawTitleHeroes(dt);
      }
      raf = requestAnimationFrame(frame);
    };

    // A spooky moving background behind the title screen.
    const embers = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 2 + 1, v: Math.random() * 0.05 + 0.02 }));
    function drawTitleBg(dt: number) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#120814'); g.addColorStop(0.6, '#2a0f18'); g.addColorStop(1, '#4a1a10');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // the vault door arch
      ctx.save();
      ctx.translate(W / 2, H * 0.98);
      const s = Math.min(W, H) / 500;
      ctx.scale(s, s);
      ctx.fillStyle = '#1a0e14';
      ctx.beginPath(); ctx.moveTo(-260, 0); ctx.lineTo(-260, -300); ctx.arc(0, -300, 260, Math.PI, 0); ctx.lineTo(260, 0); ctx.fill();
      ctx.fillStyle = '#07040a';
      ctx.beginPath(); ctx.moveTo(-200, 0); ctx.lineTo(-200, -300); ctx.arc(0, -300, 200, Math.PI, 0); ctx.lineTo(200, 0); ctx.fill();
      const glow = ctx.createRadialGradient(0, -120, 10, 0, -120, 260);
      glow.addColorStop(0, `rgba(255,90,30,${0.35 + Math.sin(titleAnim * 2) * 0.08})`); glow.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = glow; ctx.fillRect(-260, -560, 520, 560);
      ctx.restore();
      for (const e of embers) {
        e.y -= e.v * dt; e.x += Math.sin(titleAnim + e.y * 10) * 0.0005;
        if (e.y < 0) { e.y = 1; e.x = Math.random(); }
        ctx.fillStyle = `rgba(255,${120 + e.s * 40},40,${0.4 + e.s * 0.15})`;
        ctx.fillRect(e.x * W, e.y * H, e.s * dpr, e.s * dpr);
      }
    }

    showTitle();
    raf = requestAnimationFrame(frame);

    const offAim = aimAt(() => {
      if (!run) return [];
      const g = run, r = canvas.getBoundingClientRect(), z = g.zoomFor(W, H);
      return g.monsters.filter((m) => !m.dead && m.spawnT <= 0).map((m) => ({ x: r.left + (W / 2 + (m.x - g.cam.x) * z) / dpr, y: r.top + (H / 2 + (m.y - g.cam.y) * z) / dpr }));
    });
    return () => {
      friends.close();
      offAim();
      stopped = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('resize', resize);
      removeEventListener('blur', blur);
      removeEventListener('pointerup', onUp);
      removeEventListener('keydown', keyPickNow);
      root.innerHTML = '';
    };
  },
};
export default game;

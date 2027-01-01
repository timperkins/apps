// Greatest Hits (Tim: "make a high quality game using things from the best games").
// The best bits of the hub's most-played games in one: drive a tank like Tanks, hold your base against
// Zombie Invasion's waves, grab Battle's weapons, fight Smashtropolis monsters (and turn into one),
// buy War's soldiers and towers, and click a Gold Mine like Cookies! Cookies!, Hoardfire and Starpoculeps.
import './style.css';
import type { GameModule } from '../types';
import { BOSSES, CORE, GAME_ID, LAST_WAVE, MINE_POS, SAVE_KEY, SHOP, TOWER_NAMES, UPGRADES, WAVE_NAMES, WEAPONS, type ShopId, type UpgradeId } from './data';
import { Sim, type SaveData } from './sim';
import { Renderer } from './render';
import { sfx, unlock, isMuted, setMuted, close as closeAudio } from './audio';
import { getCharacter, characterSvg } from '../../hub/character';
import { recordBest, recordStat } from '../../hub/account';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';
import { nameTag, together } from '../../net/together';

const BEST_KEY = 'greatest-hits-best';
const SIDE_NAMES = ['north', 'east', 'south', 'west'];
const FROM: [string, string][] = [
  ['🛞', 'Tanks'], ['🧟', 'Zombie Invasion'], ['🗡️', 'Battle'], ['🦖', 'Smashtropolis'], ['🏰', 'War'], ['🍪', 'Cookies! Cookies!'], ['🐉', 'Hoardfire'],
];

const esc = (s: string) => s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]!);

function loadSave(): SaveData | null {
  try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as SaveData | null; return d && d.v === 1 ? d : null; } catch { return null; }
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Greatest Hits';
    root.innerHTML = `<div class="gh">
      <canvas class="gh-canvas"></canvas>
      <div class="gh-buttons" hidden>
        <button class="gh-btn gh-shop" data-a="shop"><span>🛒</span><b>Shop</b><i>B</i></button>
        <button class="gh-btn gh-night" data-a="night"><span>🌙</span><b>Start night</b><i>N</i></button>
        <button class="gh-btn gh-mega" data-a="mega"><span>🦖</span><b>Mega</b><i>Space</i></button>
        <button class="gh-btn gh-mute" data-a="mute" aria-label="Sound"></button>
      </div>
      <div class="gh-stick gh-stick-l" hidden><div></div></div>
      <div class="gh-stick gh-stick-r" hidden><div></div></div>
      <div class="gh-first" hidden></div>
      <div class="gh-over" hidden></div>
    </div>`;
    const el = root.querySelector<HTMLDivElement>('.gh')!;
    const canvas = el.querySelector<HTMLCanvasElement>('canvas')!;
    const firstEl = el.querySelector<HTMLDivElement>('.gh-first')!;
    const over = el.querySelector<HTMLDivElement>('.gh-over')!;
    const buttons = el.querySelector<HTMLDivElement>('.gh-buttons')!;
    const stickL = el.querySelector<HTMLDivElement>('.gh-stick-l')!;
    const stickR = el.querySelector<HTMLDivElement>('.gh-stick-r')!;
    const muteBtn = el.querySelector<HTMLButtonElement>('[data-a="mute"]')!;
    const ren = new Renderer(canvas);

    // You drive your own character's colors, with your face in the hatch.
    const ch = getCharacter();
    const face = new Image();
    face.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(characterSvg(ch, { bg: false, size: 200 }).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
    ren.look = { body: ch.shirtColor === '#ffffff' || ch.shirtColor === '#1a1a1a' ? '#3c7be0' : ch.shirtColor, trim: '#263238', face, monster: ch.hairColor === '#2a1a10' || ch.hairColor === '#5a3618' ? '#3cb85a' : ch.hairColor };

    let sim: Sim | null = null;
    let screen: 'title' | 'play' | 'shop' | 'level' | 'over' | 'won' | 'help' = 'title';
    let raf = 0, lastT = performance.now();
    let touchMode = false;
    let killsSent = 0;
    let shopNote = '';
    const keys = new Set<string>();
    const mouse = { x: 0, y: 0, down: false, inside: false };
    const sticks = { l: null as null | { id: number; ox: number; oy: number; dx: number; dy: number }, r: null as null | { id: number; ox: number; oy: number; dx: number; dy: number; t: number; moved: boolean } };

    const resize = () => ren.resize(el.clientWidth, el.clientHeight);
    resize();
    window.addEventListener('resize', resize);

    const paused = () => screen !== 'play';
    const setMuteIcon = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    setMuteIcon();

    // ---------- screens ----------
    function showTitle() {
      friends.playing(false);
      screen = 'title';
      buttons.hidden = true;
      const save = loadSave();
      const best = Number(localStorage.getItem(BEST_KEY) || 0);
      over.hidden = false;
      over.innerHTML = `<div class="gh-card gh-title">
        <h1><span>GREATEST</span> <span>HITS</span></h1>
        <p class="gh-sub">The best bits of your most-played games, smashed into one.</p>
        <ul class="gh-from">${FROM.map(([i, n]) => `<li>${i} ${esc(n)}</li>`).join('')}</ul>
        <p class="gh-pitch">Drive your tank around the city, break blocks to level up and pick <b>super upgrades</b>. Grab weapons from chests, shoot the <b>Gold Mine</b> for gold, and spend it on turrets, soldiers and dragons. Every night the zombies come for your <b>Power Core</b>, and every 5th night a giant monster stomps the city. Fill your meter and become one yourself!</p>
        <div class="gh-row">
          ${save ? `<button class="gh-big" data-a="continue">▶ Continue · Day ${save.wave}</button>` : ''}
          <button class="gh-big ${save ? 'gh-alt' : ''}" data-a="new">${save ? '✨ New game' : '▶ Play'}</button>
        </div>
        <div class="gh-row">
          <button class="gh-small" data-a="help">📖 How to play</button>
          <button class="gh-small" data-a="exit">← Games</button>
        </div>
        ${best ? `<p class="gh-best">🏆 Best: survived ${best} night${best === 1 ? '' : 's'}</p>` : ''}
      </div>`;
    }

    function showHelp() {
      screen = 'help';
      over.hidden = false;
      over.innerHTML = `<div class="gh-card gh-help">
        <h2>How to play</h2>
        <ul>
          <li><b>Goal:</b> keep the glowing <b>Power Core</b> in your base alive for ${LAST_WAVE} nights and beat <b>The Monster King</b>.</li>
          <li><b>Day:</b> drive around, smash crates 📦, rocks 🪨 and crystals 💎 for XP gems. Shoot gold-trimmed chests for a weapon. Press <b>🌙 Start night</b> early for bonus gold.</li>
          <li><b>Night:</b> zombies come down the roads (red arrows show where from). Runners are fast, spitters shoot, brutes are tough, purple boomers explode.</li>
          <li><b>Level up:</b> pick 1 of 3 super upgrades: Multi-shot, Fire, Ice, Grinder saws, Rail Shot and more.</li>
          <li><b>Gold Mine:</b> shoot it or tap it for gold. Hire diggers and dragons in the 🛒 Shop and they mine for you.</li>
          <li><b>Shop:</b> turrets, barricades and bombs go where your tank is, inside the base ring. Knights and archers march out by themselves.</li>
          <li><b>Mega Mode:</b> knocking out zombies fills 🦖. When it's full, turn into a giant monster for 12 seconds and stomp everything, even buildings (they drop gold).</li>
          <li>If your tank gets smashed it's back at the base in 4 seconds. Standing near the core heals you.</li>
        </ul>
        <h3>Controls</h3>
        <ul>
          <li><b>Keyboard:</b> WASD or arrows drive, mouse aims, hold click to shoot, Space = Mega, B = Shop, N = Start night, 1 2 3 = pick an upgrade, M = sound.</li>
          <li><b>Phone:</b> drag on the left to drive, drag on the right to aim and shoot. Let go and your tank shoots the closest thing by itself.</li>
        </ul>
        <div class="gh-row"><button class="gh-big" data-a="back">OK!</button></div>
      </div>`;
    }

    // Friends run around in your city too, each guarding their own Power Core. They blast monsters that come near
    // them in your game, and when a friend survives a night you get gold.
    const friends = together<{ x: number; y: number; d: number; b: number; a: number }>(root, {
      game: GAME_ID, unit: ' 🌙',
      mix: (a, b, f) => (Math.hypot(b.x - a.x, b.y - a.y) > 500 ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    friends.listen<number>('dawn', (from, n) => {
      const night = Math.min(99, Math.max(1, Math.round(Number(n) || 1))), gold = 10 + night * 3;
      if (!sim || screen === 'title' || screen === 'help') return;
      sim.addGold(gold);
      sfx('coin');
      friends.say(`☀️ ${from.name} survived night ${night}! You get 🪙 ${gold}`);
    });
    friends.listen<string>('boss', (from, n) => { const b = BOSSES[n as keyof typeof BOSSES]; if (b) friends.say(`🏆 ${from.name} beat ${b.name}!`); });
    const shots = new Map<number, number>();
    function meetFriends(s: Sim, now: number, on: boolean) {
      const p = s.player;
      friends.score(s.wave - 1);
      if (screen !== 'title' && screen !== 'help') friends.share({ x: Math.round(p.x), y: Math.round(p.y), d: p.dead ? 1 : 0, b: Math.round(p.body * 100) / 100, a: Math.round(p.aim * 100) / 100 });
      const c = ren.ctx, z = ren.cam.zoom * ren.dpr;
      c.save();
      c.setTransform(z, 0, 0, z, (ren.w / 2) * ren.dpr - ren.cam.x * z, (ren.h / 2) * ren.dpr - ren.cam.y * z);
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.d) continue;
        if (on && now > (shots.get(o.id) ?? 0)) {
          let best = null, bd = 260 * 260;
          for (const e of s.enemies) { const d = (e.x - v.x) ** 2 + (e.y - v.y) ** 2; if (d < bd) { bd = d; best = e; } }
          if (best) {
            shots.set(o.id, now + 600);
            ren.beams.push({ x1: v.x, y1: v.y, x2: best.x, y2: best.y, c: o.color, life: 0.18 });
            s.hurtEnemy(best, 6 + s.wave * 2, o.color);
          }
        }
        c.globalAlpha = 0.9;
        ren.drawTank(v.x, v.y, v.b, v.a, 0, false, s.t, 0);
        c.globalAlpha = 1;
        nameTag(c, o, v.x, v.y - 40, 14);
      }
      c.restore();
    }

    function startGame(fromSave: SaveData | null) {
      friends.playing(true);
      unlock();
      sim = fromSave ? Sim.load(fromSave) : new Sim();
      if (!fromSave && takeBoost('cash')) sim.addGold(60);
      killsSent = sim.kills;
      ren.parts.length = 0; ren.beams.length = 0;
      ren.cam.x = sim.player.x; ren.cam.y = sim.player.y;
      ren.night = 0;
      recordStat(GAME_ID, 'Games played');
      screen = 'play';
      over.hidden = true; over.innerHTML = '';
      buttons.hidden = false;
      if (!fromSave) {
        localStorage.removeItem(SAVE_KEY);
        ren.flashBanner('Day 1', 'Break blocks, find chests, then start the night!', '#ffe082', 4);
      } else ren.flashBanner(`Day ${sim.wave}`, 'Welcome back!', '#ffe082', 3);
    }

    // A new player's first game: one thing to do at a time, instead of everything at once.
    const FIRST_KEY = 'greatest-hits-first';
    const FIRST: { text: string; done: (s: Sim) => boolean }[] = [
      { text: '📦 Drive into the city and break blocks', done: (s) => s.player.xp > 0 || s.player.level > 1 },
      { text: '⛏️ Shoot the Gold Mine until you have 60 gold', done: (s) => s.gold >= 60 || bought(s) },
      { text: '🛒 Buy one thing in the Shop', done: bought },
      { text: '🌙 Ready? Press Start night', done: (s) => s.phase !== 'day' || s.wave > 1 },
      { text: '🔆 Keep the zombies away from the Power Core', done: (s) => s.wave > 1 },
    ];
    function bought(s: Sim) { return Object.values(s.buys).some((n) => (n ?? 0) > 0); }
    let firstStep = localStorage.getItem(FIRST_KEY) || loadSave() ? FIRST.length : 0;
    function drawFirst(s: Sim) {
      while (firstStep < FIRST.length && FIRST[firstStep].done(s)) {
        firstStep++;
        if (firstStep === FIRST.length) localStorage.setItem(FIRST_KEY, '1');
      }
      const text = screen === 'play' && firstStep < FIRST.length ? `${firstStep + 1}/${FIRST.length} ${FIRST[firstStep].text}` : '';
      firstEl.hidden = !text;
      if (firstEl.textContent !== text) firstEl.textContent = text;
    }

    function showShop() {
      if (!sim) return;
      screen = 'shop';
      over.hidden = false;
      renderShop();
    }
    function renderShop() {
      if (!sim) return;
      const s = sim;
      const cards = SHOP.map((d, i) => {
        const sold = s.soldOut(d.id);
        const price = s.price(d.id);
        const owned = d.id === 'digger' ? s.diggers : d.id === 'pickaxe' ? s.pickaxe : d.id === 'dragon' ? s.dragons.length : d.id === 'turret' ? s.turrets.length
          : d.id === 'barricade' ? s.barricades.length : d.id === 'bomb' ? s.bombs.length : d.id === 'knights' ? s.soldiers.filter((x) => x.kind === 'knight').length
            : d.id === 'archers' ? s.soldiers.filter((x) => x.kind === 'archer').length : d.id === 'towers' ? s.towerTier : -1;
        const name = d.id === 'towers' ? (s.towerTier >= 2 ? 'Towers are maxed' : `Upgrade to ${TOWER_NAMES[s.towerTier + 1]}s`) : d.name;
        const can = !sold && s.gold >= price;
        return `<button class="gh-item ${can ? '' : 'gh-cant'}" data-buy="${d.id}">
          <span class="gh-ico">${d.icon}</span>
          <span class="gh-txt"><b>${esc(name)}</b><small>${esc(d.desc)}</small><em>from ${esc(d.from)}${owned >= 0 ? ` · you have ${owned}` : ''}</em></span>
          <span class="gh-price">${sold ? '✓' : `🪙 ${price}`}<kbd>${i < 9 ? i + 1 : 0}</kbd></span>
        </button>`;
      }).join('');
      const inBase = !s.player.dead && Math.hypot(s.player.x - CORE.x, s.player.y - CORE.y) <= 560;
      over.innerHTML = `<div class="gh-card gh-shopcard">
        <div class="gh-shophead"><h2>🛒 Shop</h2><span class="gh-gold">🪙 ${Math.floor(s.gold)}</span><button class="gh-x" data-a="close" aria-label="Close">✕</button></div>
        <p class="gh-tip">${inBase ? '📍 You\'re in the base: turrets, barricades and bombs go right where your tank is.' : '📍 Drive inside the base ring to place turrets, barricades and bombs.'}</p>
        <div class="gh-items">${cards}</div>
        <p class="gh-note" aria-live="polite">${esc(shopNote)}</p>
      </div>`;
    }
    function buy(id: ShopId) {
      if (!sim) return;
      const why = sim.buy(id);
      shopNote = why ?? `Bought ${SHOP.find((d) => d.id === id)!.name}!`;
      sfx(why ? 'nope' : 'buy');
      renderShop();
      if (!why && (id === 'turret' || id === 'barricade' || id === 'bomb')) {
        // close so they can see where it went and drive to the next spot
        window.setTimeout(() => { if (screen === 'shop') closeOverlay(); }, 350);
      }
    }

    let choices: UpgradeId[] = [];
    function showLevel() {
      if (!sim) return;
      screen = 'level';
      buttons.hidden = true;
      choices = sim.rollChoices();
      over.hidden = false;
      if (!choices.length) {
        over.innerHTML = `<div class="gh-card gh-level"><h2>⭐ Level ${sim.player.level}!</h2><p>Every super upgrade is maxed. Have full health and 25 gold instead!</p><div class="gh-row"><button class="gh-big" data-pick="-1">Thanks!</button></div></div>`;
        return;
      }
      over.innerHTML = `<div class="gh-card gh-level">
        <h2>⭐ Level ${sim.player.level - sim.pendingLevels + 1}! Pick a super upgrade</h2>
        <div class="gh-picks">${choices.map((id, i) => {
          const u = UPGRADES.find((x) => x.id === id)!;
          const lvl = sim!.player.upg[id];
          return `<button class="gh-pick" data-pick="${i}" style="--c:${u.color}">
            <span class="gh-pico">${u.icon}</span><b>${esc(u.name)}</b><small>${esc(u.desc(lvl))}</small>
            <span class="gh-pips">${Array.from({ length: u.max }, (_, k) => `<i class="${k < lvl ? 'on' : k === lvl ? 'new' : ''}"></i>`).join('')}</span><kbd>${i + 1}</kbd>
          </button>`;
        }).join('')}</div>
      </div>`;
    }
    function pick(i: number) {
      if (!sim || screen !== 'level') return;
      sim.choose(i < 0 ? null : choices[i] ?? null);
      sfx('click');
      if (sim.pendingLevels > 0) showLevel(); else closeOverlay();
    }

    function closeOverlay() {
      screen = 'play';
      over.hidden = true; over.innerHTML = '';
      buttons.hidden = false;
      shopNote = '';
      lastT = performance.now();
    }

    function showOver() {
      if (!sim) return;
      roundOver();
      friends.playing(false);
      screen = 'over';
      buttons.hidden = true;
      const save = loadSave();
      over.hidden = false;
      over.innerHTML = `<div class="gh-card gh-end">
        <h2>💥 The Power Core blew up!</h2>
        <p>You survived <b>${sim.wave - 1}</b> night${sim.wave === 2 ? '' : 's'}, reached level <b>${sim.player.level}</b> and knocked out <b>${sim.kills}</b> zombies.</p>
        <div class="gh-row">
          ${save ? `<button class="gh-big" data-a="continue">↻ Try Day ${save.wave} again</button>` : ''}
          <button class="gh-big ${save ? 'gh-alt' : ''}" data-a="new">✨ New game</button>
        </div>
        <div class="gh-row"><button class="gh-small" data-a="exit">← Games</button></div>
      </div>`;
    }

    function showWon() {
      if (!sim) return;
      screen = 'won';
      buttons.hidden = true;
      over.hidden = false;
      over.innerHTML = `<div class="gh-card gh-end gh-won">
        <h2>👑 You beat The Monster King!</h2>
        <p>All ${LAST_WAVE} nights survived. The city is safe! Level <b>${sim.player.level}</b>, <b>${sim.kills}</b> zombies knocked out.</p>
        <p>Want more? Keep going in <b>Endless Mode</b>: the nights keep getting harder and the monsters keep coming back stronger.</p>
        <div class="gh-row">
          <button class="gh-big" data-a="endless">♾️ Keep going</button>
          <button class="gh-big gh-alt" data-a="new">✨ New game</button>
        </div>
        <div class="gh-row"><button class="gh-small" data-a="exit">← Games</button></div>
      </div>`;
    }

    // ---------- clicks ----------
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
      const b = t.closest<HTMLElement>('[data-buy]')?.dataset.buy as ShopId | undefined;
      const p = t.closest<HTMLElement>('[data-pick]')?.dataset.pick;
      if (b) { buy(b); return; }
      if (p !== undefined) { pick(Number(p)); return; }
      if (!a) return;
      unlock();
      switch (a) {
        case 'new': startGame(null); break;
        case 'continue': { const s = loadSave(); if (s) startGame(s); break; }
        case 'help': showHelp(); break;
        case 'back': showTitle(); break;
        case 'exit': onExit(); break;
        case 'shop': if (screen === 'play') showShop(); break;
        case 'close': closeOverlay(); break;
        case 'night': if (screen === 'play' && sim?.phase === 'day') sim.startNight(); break;
        case 'mega': if (screen === 'play') sim?.activateMega(); break;
        case 'mute': setMuted(!isMuted()); setMuteIcon(); break;
        case 'endless': if (sim) { sim.endless = true; closeOverlay(); } break;
      }
    });

    // ---------- keyboard ----------
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat && e.type === 'keydown' && !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
      if (e.type === 'keyup') { keys.delete(e.code); return; }
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyM') { setMuted(!isMuted()); setMuteIcon(); }
      if (screen === 'level' && /^Digit[1-3]$/.test(e.code)) pick(Number(e.code.slice(5)) - 1);
      else if (screen === 'level' && (e.code === 'Enter' || e.code === 'Space') && !choices.length) pick(-1);
      else if (screen === 'shop') {
        if (e.code === 'KeyB') closeOverlay();
        const m = e.code.match(/^Digit(\d)$/);
        if (m) { const i = m[1] === '0' ? 9 : Number(m[1]) - 1; if (SHOP[i]) buy(SHOP[i].id); }
      } else if (screen === 'play') {
        if (e.code === 'KeyB') showShop();
        if (e.code === 'KeyN' && sim?.phase === 'day') sim.startNight();
        if (e.code === 'Space') sim?.activateMega();
      } else if (screen === 'title' && e.code === 'Enter') { const s = loadSave(); startGame(s); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); mouse.down = false; };
    window.addEventListener('blur', onBlur);

    // ---------- pointer: mouse aims and shoots; fingers get two sticks ----------
    const onMine = (x: number, y: number) => {
      if (!sim) return false;
      const w = ren.toWorld(x, y);
      return Math.hypot(w.x - MINE_POS.x, w.y - MINE_POS.y) < MINE_POS.r + 10;
    };
    const STICK = 60;
    const placeStick = (s: HTMLDivElement, ox: number, oy: number, dx: number, dy: number) => {
      s.hidden = false;
      s.style.transform = `translate(${ox - 55}px, ${oy - 55}px)`;
      (s.firstElementChild as HTMLDivElement).style.transform = `translate(${dx}px, ${dy}px)`;
    };
    canvas.addEventListener('pointerdown', (e) => {
      unlock();
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (e.pointerType === 'mouse') {
        touchMode = false; el.classList.remove('gh-touch');
        mouse.x = x; mouse.y = y;
        if (screen !== 'play') return;
        if (e.button === 0 && onMine(x, y)) { sim?.tapMine(); sfx('mine'); return; }
        if (e.button === 0) mouse.down = true;
        if (e.button === 2) sim?.activateMega();
        return;
      }
      if (!touchMode) { touchMode = true; el.classList.add('gh-touch'); }
      canvas.setPointerCapture(e.pointerId);
      if (screen !== 'play') return;
      if (x < ren.w / 2 && !sticks.l) { sticks.l = { id: e.pointerId, ox: x, oy: y, dx: 0, dy: 0 }; placeStick(stickL, x, y, 0, 0); }
      else if (!sticks.r) { sticks.r = { id: e.pointerId, ox: x, oy: y, dx: 0, dy: 0, t: performance.now(), moved: false }; placeStick(stickR, x, y, 0, 0); }
    });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (e.pointerType === 'mouse') { mouse.x = x; mouse.y = y; mouse.inside = true; return; }
      for (const [s, node] of [[sticks.l, stickL], [sticks.r, stickR]] as const) {
        if (!s || s.id !== e.pointerId) continue;
        let dx = x - s.ox, dy = y - s.oy;
        const d = Math.hypot(dx, dy);
        if (d > STICK) { dx = (dx / d) * STICK; dy = (dy / d) * STICK; }
        s.dx = dx; s.dy = dy;
        if (s === sticks.r && d > 12) sticks.r.moved = true;
        placeStick(node, s.ox, s.oy, dx, dy);
      }
    });
    const endPointer = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') { if (e.button === 0) mouse.down = false; return; }
      if (sticks.l?.id === e.pointerId) { sticks.l = null; stickL.hidden = true; }
      if (sticks.r?.id === e.pointerId) {
        const s = sticks.r;
        // a quick tap: tap the Gold Mine
        if (!s.moved && performance.now() - s.t < 300 && onMine(s.ox, s.oy)) { sim?.tapMine(); sfx('mine'); }
        sticks.r = null; stickR.hidden = true;
      }
    };
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') mouse.inside = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // ---------- save ----------
    const save = () => { if (sim && sim.phase === 'day' && screen !== 'over') localStorage.setItem(SAVE_KEY, JSON.stringify(sim.save())); };
    window.addEventListener('games:save', save);

    // ---------- events from the sim ----------
    function handleEvents() {
      if (!sim) return;
      const s = sim, p = s.player;
      for (const ev of s.events) {
        switch (ev.t) {
          case 'shot': {
            const mine = Math.abs(ev.x - p.x) < 1 && Math.abs(ev.y - p.y) < 1;
            if (!mine) { sfx(ev.w === 'rail' ? 'rail' : 'turret'); break; }
            sfx(ev.w === 'cannon' ? 'shot' : ev.w === 'flamer' ? 'flame' : ev.w);
            break;
          }
          case 'hit': sfx('hit'); break;
          case 'kill': sfx('kill'); break;
          case 'block': sfx('block'); break;
          case 'boom': sfx('boom'); break;
          case 'mine': break;
          case 'crumble': sfx('boom'); break;
          case 'stomp': sfx('stomp'); break;
          case 'hurt': sfx('hurt'); break;
          case 'pdead': sfx('dead'); break;
          case 'level': sfx('level'); break;
          case 'pickup': sfx(ev.kind === 'gold' ? 'coin' : ev.kind === 'weapon' ? 'weapon' : ev.kind === 'heart' ? 'buy' : 'xp'); break;
          case 'night': {
            sfx('night');
            const where = ev.sides.length >= 3 ? 'every side' : ev.sides.map((x) => `the ${SIDE_NAMES[x]}`).join(' and ');
            ren.flashBanner(`🌙 Night ${ev.wave}`, ev.boss ? `${BOSSES[ev.boss].name} is coming!` : WAVE_NAMES[ev.wave] ?? `Zombies from ${where}!`, '#b39ddb', 3.2);
            break;
          }
          case 'dawn': {
            sfx('dawn');
            ren.flashBanner(`☀️ You survived night ${ev.wave - 1}!`, `+${ev.bonus} gold. Spend it in the 🛒 Shop`, '#ffe082', 3.5);
            friends.send('dawn', ev.wave - 1);
            const best = Number(localStorage.getItem(BEST_KEY) || 0);
            if (ev.wave - 1 > best) localStorage.setItem(BEST_KEY, String(ev.wave - 1));
            recordBest(GAME_ID, 'Most nights survived', ev.wave - 1);
            recordBest(GAME_ID, 'Best level', p.level);
            if (s.kills > killsSent) { recordStat(GAME_ID, 'Zombies knocked out', s.kills - killsSent); killsSent = s.kills; }
            localStorage.setItem(SAVE_KEY, JSON.stringify(s.save()));
            break;
          }
          case 'boss': sfx('boss'); ren.flashBanner(`⚠️ ${BOSSES[ev.kind].name}!`, BOSSES[ev.kind].special, '#ff8a80', 3.2); break;
          case 'boss-dead': friends.send('boss', ev.kind); sfx('win'); ren.flashBanner(`🏆 You beat ${BOSSES[ev.kind].name}!`, 'It dropped a weapon!', '#ffd54f', 3.2); recordStat(GAME_ID, 'Giant monsters beaten'); break;
          case 'mega': sfx('mega'); ren.flashBanner('🦖 MEGA MODE!', 'Stomp everything! Click or drag to smash', '#ff9800', 2.4); break;
          case 'mega-end': sfx('click'); break;
          case 'over':
            sfx('lose');
            if (s.kills > killsSent) { recordStat(GAME_ID, 'Zombies knocked out', s.kills - killsSent); killsSent = s.kills; }
            window.setTimeout(() => { if (sim === s) showOver(); }, 1600);
            break;
          case 'won':
            recordStat(GAME_ID, 'Monster King beaten');
            window.setTimeout(() => { if (sim === s) showWon(); }, 1200);
            break;
        }
      }
      ren.takeEvents(s.events);
      s.events.length = 0;
    }

    // ---------- the loop ----------
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (!sim) {
        // the title screen: the city in the background, the camera drifting
        sim = new Sim(7);
        sim.player.dead = true; sim.player.respawnT = 1e9;
      }
      const s = sim;
      const p = s.player;
      drawFirst(s);
      if (screen === 'play') {
        // input
        let mx = 0, my = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
        if (sticks.l) { mx = sticks.l.dx / STICK; my = sticks.l.dy / STICK; }
        s.input.mx = mx; s.input.my = my;
        if (touchMode) {
          if (sticks.r && Math.hypot(sticks.r.dx, sticks.r.dy) > 12) {
            const a = Math.atan2(sticks.r.dy, sticks.r.dx);
            s.input.aimX = p.x + Math.cos(a) * 300; s.input.aimY = p.y + Math.sin(a) * 300;
            s.input.fire = true; s.input.autoAim = false;
          } else { s.input.fire = false; s.input.autoAim = true; }
        } else {
          const w = ren.toWorld(mouse.x, mouse.y);
          s.input.aimX = w.x; s.input.aimY = w.y;
          s.input.fire = mouse.down; s.input.autoAim = false;
        }
        s.update(dt);
        handleEvents();
        if (s.pendingLevels > 0 && screen === 'play' && !p.dead) showLevel();
        // buttons
        el.classList.toggle('gh-day', s.phase === 'day');
        el.classList.toggle('gh-megaready', p.mega >= 100 && p.megaT <= 0);
      } else if (screen === 'title' || screen === 'help') {
        ren.cam.x = CORE.x + Math.cos(now / 9000) * 700;
        ren.cam.y = CORE.y + Math.sin(now / 9000) * 500;
        s.player.x = ren.cam.x; s.player.y = ren.cam.y;
      }
      const aim = touchMode ? { x: 0, y: 0 } : ren.toWorld(mouse.x, mouse.y);
      ren.draw(s, screen === 'play' || screen === 'title' || screen === 'help' ? dt : 0, { aimX: aim.x, aimY: aim.y, showAim: screen === 'play' && !touchMode && mouse.inside, touch: touchMode, hud: screen !== 'title' && screen !== 'help' });
      if (screen !== 'title' && screen !== 'help') meetFriends(s, now, screen === 'play');
      if (screen === 'shop') {
        // keep the gold on the shop up to date (the mine keeps paying)
        const g = over.querySelector('.gh-gold');
        if (g) g.textContent = `🪙 ${Math.floor(s.gold)}`;
      }
    };
    showTitle();
    raf = requestAnimationFrame(frame);
    // test helpers in dev, or with ?ghtest
    if (import.meta.env.DEV || location.search.includes('ghtest')) (window as unknown as { __gh: unknown }).__gh = { sim: () => sim, start: () => startGame(null) };

    void WEAPONS; void paused;
    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      save();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('games:save', save);
      closeAudio();
    };
  },
};

export default game;

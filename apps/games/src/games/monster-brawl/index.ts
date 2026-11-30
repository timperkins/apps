// Blocky Monster Brawl: pick a blocky monster and knock the others off a floating island.
// The menus, HUD, keyboard and touch controls live here. The rules are in game.ts and the 3D in render.ts.
import './style.css';
import type { GameModule } from '../types';
import { Game, MONSTERS, type Difficulty, type GameEvent, type Input, type MonsterDef, type Theme } from './game';
import { Renderer, SLOT_COLORS, portrait } from './render';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import { recordBest, recordStat } from '../../hub/account';

const GAME_ID = 'monster-brawl';
const PREFS_KEY = 'monster-brawl-prefs';

type Mode = 'brawl' | 'duel';
type ArenaPick = Theme | 'random';
interface Prefs { monster: string; mode: Mode; difficulty: Difficulty; arena: ArenaPick; wins: number }

function loadPrefs(): Prefs {
  const d: Prefs = { monster: 'rocko', mode: 'brawl', difficulty: 'normal', arena: 'random', wins: 0 };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Partial<Prefs>) };
  } catch {
    return d;
  }
}
function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
function tap(b: HTMLElement, fn: () => void) {
  b.addEventListener('click', (e) => {
    e.preventDefault();
    unlockAudio();
    fn();
  });
}

const THEME_NAMES: Record<Theme, string> = { meadow: 'Sky Meadow', lava: 'Lava Pit', ice: 'Slippy Ice' };
const POWER_TEXT = { giant: 'GIANT!', speed: 'SPEED!', heal: 'HEALED!' };

const mount: GameModule['mount'] = (root, { onExit }) => {
  const prefs = loadPrefs();
  const wrap = el('div', 'mb');
  root.appendChild(wrap);
  const touch = matchMedia('(pointer: coarse)').matches;

  let game: Game | null = null;
  let view: Renderer | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let raf = 0;
  let last = 0;
  let paused = false;
  let ended = false;
  let lastCount = 4;
  let lastPicks: { def: MonsterDef; human: boolean }[] = [];
  const cleanups: (() => void)[] = [];

  // ---------- input ----------
  const keys = new Set<string>();
  const pressed = { jump: false, attack: false, special: false };
  const stick = { x: 0, z: 0 };
  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (!game) return;
    const k = e.key.toLowerCase();
    const known = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' ', 'j', 'k', 'z', 'x', 'f', 'g', 'l', 'escape', 'p'];
    if (!known.includes(k)) return;
    e.preventDefault();
    if (down && !keys.has(k)) {
      if (k === ' ' || k === 'l') pressed.jump = true;
      if (k === 'j' || k === 'z' || k === 'f') pressed.attack = true;
      if (k === 'k' || k === 'x' || k === 'g') pressed.special = true;
      if ((k === 'escape' || k === 'p') && !ended) togglePause();
    }
    if (down) keys.add(k);
    else keys.delete(k);
  };
  const kd = (e: KeyboardEvent) => onKey(e, true);
  const ku = (e: KeyboardEvent) => onKey(e, false);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  const blur = () => keys.clear();
  window.addEventListener('blur', blur);
  cleanups.push(() => {
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
  });

  function humanInput(): Input {
    let mx = stick.x, mz = stick.z;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) mz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    const inp = { mx, mz, ...pressed };
    pressed.jump = pressed.attack = pressed.special = false;
    return inp;
  }

  // ---------- menu ----------
  function showMenu() {
    stopGame();
    wrap.innerHTML = '';
    const menu = el('div', 'mb-menu');
    menu.innerHTML = `
      <div class="mb-menu-top">
        <button class="mb-icon mb-exit" type="button" aria-label="Back to games">✕</button>
        <button class="mb-icon mb-mute" type="button" aria-label="Sound">${isMuted() ? '🔇' : '🔊'}</button>
      </div>
      <h1 class="mb-logo"><span>BLOCKY</span> MONSTER <b>BRAWL</b></h1>
      <p class="mb-sub">Knock the other monsters off the island! More damage % = they fly further.</p>
      <div class="mb-grid"></div>
      <div class="mb-info"></div>
      <div class="mb-opts">
        <div class="mb-opt"><span>Mode</span><div class="mb-seg" data-k="mode"></div></div>
        <div class="mb-opt"><span>Bots</span><div class="mb-seg" data-k="difficulty"></div></div>
        <div class="mb-opt"><span>Arena</span><div class="mb-seg" data-k="arena"></div></div>
      </div>
      <button class="mb-go" type="button">BRAWL!</button>
      <p class="mb-help">${touch ? 'Left thumb: move. Buttons: jump, hit and special.' : '<b>WASD</b>/arrows move · <b>Space</b> jump · <b>J</b> hit · <b>K</b> special · <b>P</b> pause'}${prefs.wins ? ` · 🏆 ${prefs.wins} win${prefs.wins === 1 ? '' : 's'}` : ''}</p>`;
    wrap.appendChild(menu);
    tap(menu.querySelector('.mb-exit')!, onExit);
    const muteBtn = menu.querySelector<HTMLButtonElement>('.mb-mute')!;
    tap(muteBtn, () => { setMuted(!isMuted()); muteBtn.textContent = isMuted() ? '🔇' : '🔊'; });

    const grid = menu.querySelector('.mb-grid')!;
    const info = menu.querySelector('.mb-info')!;
    const bars = (v: number, lo: number, hi: number) => {
      const n = Math.max(1, Math.min(5, Math.round(1 + ((v - lo) / (hi - lo)) * 4)));
      return '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(5 - n);
    };
    const showInfo = (d: MonsterDef) => {
      info.innerHTML = `<div class="mb-info-pic" style="--c:${d.color}">${portrait(d)}</div>
        <div class="mb-info-text"><b>${d.name}</b> <em>Special: ${d.specialName}</em><p>${d.desc}</p>
        <div class="mb-stats"><span>Speed</span><div>${bars(d.speed, 4.6, 7.2)}</div><span>Power</span><div>${bars(d.power, 0.9, 1.2)}</div><span>Weight</span><div>${bars(d.weight, 0.8, 1.45)}</div><span>Jumps</span><div>${'<i class="on"></i>'.repeat(d.jumps)}</div></div></div>`;
    };
    for (const d of MONSTERS) {
      const b = el('button', 'mb-card' + (d.id === prefs.monster ? ' on' : ''), `<div class="mb-pic" style="--c:${d.color}">${portrait(d)}</div><span>${d.name}</span>`);
      b.type = 'button';
      tap(b, () => {
        prefs.monster = d.id;
        savePrefs(prefs);
        grid.querySelectorAll('.mb-card').forEach((c) => c.classList.toggle('on', c === b));
        showInfo(d);
        play('tap');
      });
      grid.appendChild(b);
    }
    showInfo(MONSTERS.find((m) => m.id === prefs.monster) ?? MONSTERS[0]);

    const segs: Record<string, [string, string][]> = {
      mode: [['brawl', 'Brawl (4)'], ['duel', 'Duel (1v1)']],
      difficulty: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']],
      arena: [['random', '🎲'], ['meadow', '🌿'], ['lava', '🌋'], ['ice', '❄️']],
    };
    menu.querySelectorAll<HTMLElement>('.mb-seg').forEach((seg) => {
      const k = seg.dataset.k as 'mode' | 'difficulty' | 'arena';
      for (const [v, label] of segs[k]) {
        const b = el('button', prefs[k] === v ? 'on' : '', label);
        b.type = 'button';
        if (k === 'arena') b.title = v === 'random' ? 'Random' : THEME_NAMES[v as Theme];
        tap(b, () => {
          (prefs as unknown as Record<string, string>)[k] = v;
          savePrefs(prefs);
          seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          play('tap');
        });
        seg.appendChild(b);
      }
    });
    tap(menu.querySelector('.mb-go')!, () => {
      const me = MONSTERS.find((m) => m.id === prefs.monster) ?? MONSTERS[0];
      const others = MONSTERS.filter((m) => m !== me).sort(() => Math.random() - 0.5);
      const n = prefs.mode === 'duel' ? 1 : 3;
      startGame([{ def: me, human: true }, ...others.slice(0, n).map((def) => ({ def, human: false }))]);
    });
  }

  // ---------- the match ----------
  let hud: HTMLElement, banner: HTMLElement, toast: HTMLElement, timerEl: HTMLElement;
  let cards: HTMLElement[] = [];
  let specialBtn: HTMLElement | null = null;
  let pauseEl: HTMLElement;
  let resize: ResizeObserver | null = null;

  function startGame(picks: { def: MonsterDef; human: boolean }[]) {
    stopGame();
    lastPicks = picks;
    const themes: Theme[] = ['meadow', 'lava', 'ice'];
    const theme = prefs.arena === 'random' ? themes[Math.floor(Math.random() * 3)] : prefs.arena;
    game = new Game(picks, prefs.difficulty, theme);
    ended = false;
    paused = false;
    lastCount = 4;
    keys.clear();
    stick.x = stick.z = 0;

    wrap.innerHTML = '';
    canvas = el('canvas', 'mb-canvas');
    wrap.appendChild(canvas);
    view = new Renderer(canvas, game);
    const fit = () => { if (view && canvas) view.resize(wrap.clientWidth, wrap.clientHeight); };
    resize = new ResizeObserver(fit);
    resize.observe(wrap);
    fit();

    hud = el('div', 'mb-hud');
    cards = game.fighters.map((f) => {
      const c = el('div', 'mb-pcard', `<div class="mb-ppic" style="--c:${f.def.color}">${portrait(f.def)}</div>
        <div class="mb-pinfo"><div class="mb-pname" style="color:${SLOT_COLORS[f.idx]}">${f.human ? 'YOU' : f.def.name}</div><div class="mb-pct">0%</div><div class="mb-lives"></div></div>`);
      hud.appendChild(c);
      return c;
    });
    wrap.appendChild(hud);

    const top = el('div', 'mb-top');
    top.innerHTML = `<button class="mb-icon" type="button" aria-label="Pause">❚❚</button>`;
    tap(top.querySelector('button')!, togglePause);
    wrap.appendChild(top);
    timerEl = el('div', 'mb-timer');
    wrap.appendChild(timerEl);
    banner = el('div', 'mb-banner');
    wrap.appendChild(banner);
    toast = el('div', 'mb-toast');
    wrap.appendChild(toast);

    pauseEl = el('div', 'mb-overlay');
    pauseEl.hidden = true;
    pauseEl.innerHTML = `<div class="mb-panel"><h2>Paused</h2><button class="mb-btn" data-a="resume" type="button">Resume</button><button class="mb-btn mb-btn2" data-a="menu" type="button">Quit to menu</button></div>`;
    tap(pauseEl.querySelector('[data-a=resume]')!, togglePause);
    tap(pauseEl.querySelector('[data-a=menu]')!, showMenu);
    wrap.appendChild(pauseEl);

    specialBtn = null;
    if (touch) buildTouch(picks[0].def);

    say('3', 'count');
    play('count');
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function buildTouch(me: MonsterDef) {
    const t = el('div', 'mb-touch');
    const pad = el('div', 'mb-pad');
    const knob = el('div', 'mb-knob');
    const base = el('div', 'mb-base');
    base.appendChild(knob);
    pad.appendChild(base);
    t.appendChild(pad);
    let id = -1, ox = 0, oy = 0;
    const R = 50;
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      id = e.pointerId;
      pad.setPointerCapture(id);
      const r = pad.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      base.style.left = ox - r.left + 'px';
      base.style.top = oy - r.top + 'px';
      base.classList.add('on');
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      stick.x = dx / R; stick.z = dy / R;
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      stick.x = stick.z = 0;
      knob.style.transform = '';
      base.classList.remove('on');
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);

    const btns = el('div', 'mb-btns');
    const mk = (cls: string, label: string, key: 'jump' | 'attack' | 'special') => {
      const b = el('button', 'mb-tb ' + cls, label);
      b.type = 'button';
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); pressed[key] = true; b.classList.add('down'); });
      const off = () => b.classList.remove('down');
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
      btns.appendChild(b);
      return b;
    };
    mk('mb-tb-hit', '👊', 'attack');
    specialBtn = mk('mb-tb-sp', `<span>${me.specialName}</span><i></i>`, 'special');
    mk('mb-tb-jump', '⬆', 'jump');
    t.appendChild(btns);
    wrap.appendChild(t);
  }

  function say(text: string, cls = '') {
    banner.textContent = text;
    banner.className = 'mb-banner show ' + cls;
    void banner.offsetWidth;
  }
  let toastT = 0;
  function showToast(text: string, color: string) {
    toast.textContent = text;
    toast.style.color = color;
    toast.classList.add('show');
    clearTimeout(toastT);
    toastT = window.setTimeout(() => toast.classList.remove('show'), 1400);
  }

  function togglePause() {
    if (!game || ended) return;
    paused = !paused;
    pauseEl.hidden = !paused;
    keys.clear();
    if (!paused) last = performance.now();
  }

  function stopGame() {
    cancelAnimationFrame(raf);
    resize?.disconnect();
    resize = null;
    view?.dispose();
    view = null;
    game = null;
    clearTimeout(toastT);
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    if (!game || !view) return;
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (paused) dt = 0;
    // fixed small steps keep the physics steady
    let left = dt;
    let first = true;
    while (left > 1e-6) {
      const step = Math.min(1 / 90, left);
      left -= step;
      const inputs = game.fighters.map((f) => (f.human ? (first ? humanInput() : { ...humanInput(), jump: false, attack: false, special: false }) : game!.botInput(f, step)));
      first = false;
      game.step(step, inputs);
      handleEvents(game.events);
      view.handle(game.events);
    }
    if (dt === 0) pressed.jump = pressed.attack = pressed.special = false;
    view.render(dt);
    updateHud();
  }

  function handleEvents(events: GameEvent[]) {
    if (!game) return;
    for (const e of events) {
      switch (e.type) {
        case 'hit': play(e.power > 14 ? 'bigHit' : 'punch'); break;
        case 'jump': play('jump'); break;
        case 'ko': {
          play('ko');
          const f = game.fighters[e.idx];
          const by = e.by >= 0 ? game.fighters[e.by] : null;
          const who = (x: typeof f) => (x.human ? 'You' : x.def.name);
          showToast(by ? `${who(by)} knocked out ${f.human ? 'you' : f.def.name}!` : `${who(f)} fell off!`, SLOT_COLORS[e.by >= 0 ? e.by : e.idx]);
          cards[e.idx].classList.add('ko');
          setTimeout(() => cards[e.idx]?.classList.remove('ko'), 500);
          break;
        }
        case 'special': {
          const k = e.kind;
          play(k === 'fireball' ? 'fire' : k === 'freeze' ? 'freeze' : k === 'blink' ? 'blink' : 'special');
          break;
        }
        case 'warn': play('warn'); say('The edge is crumbling!', 'warn'); break;
        case 'crumble': if (Math.random() < 0.15) play('crumble'); break;
        case 'pickup': {
          play('pickup');
          const f = game.fighters[e.idx];
          showToast(`${f.human ? 'You' : f.def.name}: ${POWER_TEXT[e.kind]}`, SLOT_COLORS[e.idx]);
          break;
        }
      }
    }
  }

  function updateHud() {
    if (!game) return;
    if (game.countdown > 0) {
      const n = Math.ceil(game.countdown - 0.2);
      if (n !== lastCount && n > 0) { lastCount = n; say(String(n), 'count'); play('count'); }
    } else if (lastCount > 0) {
      lastCount = 0;
      say('BRAWL!', 'go');
      play('go');
    }
    game.fighters.forEach((f, i) => {
      const c = cards[i];
      const pct = c.querySelector<HTMLElement>('.mb-pct')!;
      const v = `${Math.round(f.dmg)}%`;
      if (pct.textContent !== v) {
        pct.textContent = v;
        const heat = Math.min(1, f.dmg / 150);
        pct.style.color = `rgb(255, ${Math.round(255 - heat * 200)}, ${Math.round(255 - heat * 230)})`;
        pct.classList.remove('bump');
        void pct.offsetWidth;
        pct.classList.add('bump');
      }
      const lives = c.querySelector<HTMLElement>('.mb-lives')!;
      const lv = '❤'.repeat(Math.max(0, f.lives));
      if (lives.textContent !== lv) lives.textContent = lv;
      c.classList.toggle('out', f.out);
    });
    const ci = game.crumbleIn();
    const t = game.countdown > 0 ? '' : ci < 0 ? 'Final island!' : ci < 6 ? `Crumble in ${Math.ceil(ci)}` : '';
    if (timerEl.textContent !== t) { timerEl.textContent = t; timerEl.classList.toggle('hot', ci >= 0 && ci < 6); }
    if (specialBtn) {
      const me = game.fighters.find((f) => f.human);
      if (me) {
        const frac = Math.max(0, me.specialCd / me.def.cooldown);
        specialBtn.querySelector<HTMLElement>('i')!.style.height = frac * 100 + '%';
        specialBtn.classList.toggle('cool', frac > 0);
      }
    }
    if (game.over && !ended) {
      ended = true;
      setTimeout(showEnd, 1300);
      const me = game.fighters.find((f) => f.human);
      if (me) say(game.winner === me.idx ? 'YOU WIN!' : 'KNOCKED OUT!', game.winner === me.idx ? 'go' : 'warn');
    }
  }

  function showEnd() {
    if (!game) return;
    const g = game;
    const me = g.fighters.find((f) => f.human)!;
    const won = g.winner === me.idx;
    play(won ? 'win' : 'lose');
    recordStat(GAME_ID, 'Brawls played');
    if (won) { recordStat(GAME_ID, 'Wins'); prefs.wins++; savePrefs(prefs); }
    if (me.kos) recordStat(GAME_ID, 'Knockouts', me.kos);
    recordBest(GAME_ID, 'Most KOs in one brawl', me.kos);
    const w = g.fighters[g.winner] ?? me;
    const rows = [...g.fighters]
      .sort((a, b) => (b.idx === g.winner ? 1 : 0) - (a.idx === g.winner ? 1 : 0) || b.lives - a.lives || b.kos - a.kos)
      .map((f) => `<tr><td><span class="mb-dot" style="background:${SLOT_COLORS[f.idx]}"></span>${f.human ? 'You' : f.def.name}${f.idx === g.winner ? ' 👑' : ''}</td><td>${f.kos}</td><td>${f.falls}</td></tr>`)
      .join('');
    const o = el('div', 'mb-overlay');
    o.innerHTML = `<div class="mb-panel mb-end ${won ? 'won' : ''}">
      <div class="mb-end-pic" style="--c:${w.def.color}">${portrait(w.def)}</div>
      <h2>${won ? 'You win!' : `${w.def.name} wins!`}</h2>
      <p class="mb-dim">${won ? `${me.def.name} is the last monster standing. ${prefs.wins} win${prefs.wins === 1 ? '' : 's'} so far!` : 'Shake it off and try again.'}</p>
      <table class="mb-table"><tr><th></th><th>KOs</th><th>Falls</th></tr>${rows}</table>
      <button class="mb-btn" data-a="again" type="button">Rematch</button>
      <button class="mb-btn mb-btn2" data-a="menu" type="button">Pick a monster</button>
      <button class="mb-btn mb-btn3" data-a="exit" type="button">Back to games</button></div>`;
    tap(o.querySelector('[data-a=again]')!, () => startGame(lastPicks));
    tap(o.querySelector('[data-a=menu]')!, showMenu);
    tap(o.querySelector('[data-a=exit]')!, onExit);
    wrap.appendChild(o);
  }

  showMenu();
  if (import.meta.env.DEV) (window as unknown as { __mb: () => Game | null }).__mb = () => game;

  return () => {
    stopGame();
    for (const c of cleanups) c();
    wrap.remove();
  };
};

const mod: GameModule = { mount };
export default mod;

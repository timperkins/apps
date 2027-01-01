// Booty Man: Tim's handwritten page. Owen and Remy walk 250 tiles, with the Booty Man tagging along, to get his magical boot back from the Dark Wizard.
// Menus, cutscenes, the buff shop, changeable controls and the game loop live here. Rules: game.ts. Drawing: render.ts.
import './style.css';
import type { GameModule } from '../types';
import { ALL_GEAR, BOSSES, BUFFS, CHEST_GEAR, DOZEN, DOZEN_WAVE, GEAR, GOAL, GROUND_BUFFS, HERO_NAME, PLACES, SCENES, SECRETS, type Hero, type Line, type Speaker } from './data';
import { DOZEN_WAVES, Game, newSave, type PlayerInput, type Save } from './game';
import { Renderer, portrait, type RoadFriend, type RoadSeen } from './render';
import { together } from '../../net/together';
import { isMuted, play, setMuted, unlockAudio } from './audio';
import { addSparkles, getSparkles, SPARKLE_NAME, SPARKLE_SVG, spendSparkles } from './sparkles';
import { recordBest, recordStat } from '../../hub/account';
import { onBoost } from '../../hub/boosts';

const GAME_ID = 'booty-man';
const SAVE_KEY = 'booty-man-save-v1';
const CONTROLS_KEY = 'booty-man-controls-v1';

// ---------- saves ----------
function loadSave(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Partial<Save> | null;
    if (!raw) return newSave();
    const d = newSave();
    return {
      checkpoint: Math.min(PLACES.length - 1, Math.max(0, raw.checkpoint ?? 0)),
      bosses: BOSSES.map((_, i) => !!raw.bosses?.[i]),
      gear: Array.isArray(raw.gear) ? raw.gear.filter((g) => ALL_GEAR.some((x) => x.id === g)) : [],
      buffs: raw.buffs ?? d.buffs,
      wins: raw.wins ?? 0,
      best: Math.min(GOAL, raw.best ?? 0),
      dozen: Math.min(DOZEN_WAVES, Math.max(0, raw.dozen ?? 0)),
    };
  } catch {
    return newSave();
  }
}
function writeSave(s: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

// ---------- controls ----------
type Action = 'up' | 'down' | 'left' | 'right' | 'attack' | 'shoot' | 'special';
const ACTIONS: { id: Action; label: string }[] = [
  { id: 'up', label: 'Walk up' },
  { id: 'down', label: 'Walk down' },
  { id: 'left', label: 'Walk left' },
  { id: 'right', label: 'Walk right' },
  { id: 'attack', label: 'Wand attack' },
  { id: 'shoot', label: 'Shoot' },
  { id: 'special', label: 'Special wizard' },
];
type Binds = Record<Action, string>;
const DEFAULT_BINDS: Binds[] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', attack: 'Mouse0', shoot: 'Mouse2', special: 'ShiftLeft' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', attack: 'Period', shoot: 'Slash', special: 'ShiftRight' },
];
function loadBinds(): Binds[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CONTROLS_KEY) || 'null') as Binds[] | null;
    if (Array.isArray(raw) && raw.length === 2) return raw.map((b, i) => ({ ...DEFAULT_BINDS[i], ...b }));
  } catch {
    /* ignore */
  }
  return DEFAULT_BINDS.map((b) => ({ ...b }));
}
function keyName(code: string) {
  const names: Record<string, string> = {
    Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
    ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', ArrowUp: '↑', ArrowDown: '↓',
    ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', Period: '.', Comma: ',', Slash: '/', Semicolon: ';',
    Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Tab: 'Tab',
  };
  if (names[code]) return names[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

const SPEAKER_NAME: Record<Speaker, string> = {
  owen: 'Owen', remy: 'Remy', booty: 'The Booty Man', wizard: 'The Dark Wizard', mech: 'The Dark Mech', mayor: 'Mayor Pebblesworth', narrator: '',
  boss0: 'Big Bonk', boss1: 'Queen Scuttle', boss2: 'Grumble', boss3: 'Ember', dozen: `${DOZEN[0].name} of the Destruction Dozen`,
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

const mount: GameModule['mount'] = (root, { onExit }) => {
  let save = loadSave();
  let binds = loadBinds();
  const wrap = el('div', 'bm');
  root.appendChild(wrap);
  const canvas = el('canvas', 'bm-canvas');
  wrap.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  const view = new Renderer(ctx);
  const banner = el('div', 'bm-banner');
  const toasts = el('div', 'bm-toasts');
  const layer = el('div', 'bm-layer');
  const pauseBtn = el('button', 'bm-icon bm-pause', '⏸');
  pauseBtn.title = 'Pause (Esc)';
  wrap.append(banner, toasts, pauseBtn, layer);
  const touch = matchMedia('(pointer: coarse)').matches;

  let game: Game | null = null;
  let heroes: Hero[] = ['owen'];
  let running = false; // the game updates only while true
  onBoost('cash', () => { if (!running) return false; addSparkles(60); });
  let raf = 0;
  let last = performance.now();
  let saveT = 0;
  let wiping = false;
  const cleanups: (() => void)[] = [];
  const on = <T extends Event>(t: EventTarget, type: string, f: (e: T) => void, opts?: AddEventListenerOptions) => {
    t.addEventListener(type, f as EventListener, opts);
    cleanups.push(() => t.removeEventListener(type, f as EventListener, opts));
  };

  // ---------- sizing ----------
  let dpr = 1;
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = wrap.getBoundingClientRect();
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    view.resize(r.width, r.height);
  };
  resize();
  on(window, 'resize', resize);

  // ---------- input ----------
  const held = new Set<string>();
  const pressedNow = new Set<string>();
  let mouse: { x: number; y: number } | null = null;
  let listening: ((code: string) => void) | null = null;
  const down = (code: string) => {
    if (listening) {
      const f = listening;
      listening = null;
      f(code);
      return;
    }
    if (!held.has(code)) pressedNow.add(code);
    held.add(code);
  };
  const up = (code: string) => held.delete(code);
  const boundCodes = () => new Set(binds.flatMap((b) => Object.values(b)));
  on<KeyboardEvent>(window, 'keydown', (e) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    unlockAudio();
    if (e.code === 'Escape') {
      if (listening) {
        listening = null;
        drawControls();
        return;
      }
      if (running) pause();
      return;
    }
    if (listening) {
      e.preventDefault();
      down(e.code);
      return;
    }
    if (running && (boundCodes().has(e.code) || e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
    if (layer.dataset.screen === 'cutscene' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      advanceScene?.();
      return;
    }
    down(e.code);
  });
  on<KeyboardEvent>(window, 'keyup', (e) => up(e.code));
  on<MouseEvent>(canvas, 'mousedown', (e) => {
    unlockAudio();
    e.preventDefault();
    down(`Mouse${e.button}`);
  });
  on<MouseEvent>(window, 'mouseup', (e) => up(`Mouse${e.button}`));
  on<MouseEvent>(layer, 'mousedown', (e) => {
    if (listening) {
      e.preventDefault();
      e.stopPropagation();
      down(`Mouse${e.button}`);
    }
  });
  on<MouseEvent>(wrap, 'contextmenu', (e) => e.preventDefault());
  on<MouseEvent>(canvas, 'mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  on(window, 'blur', () => held.clear());

  // Touch: a joystick on the left and buttons on the right (one player).
  const stick = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
  const touchBtns = { attack: false, shoot: false, special: false };
  const touchUi = el('div', 'bm-touch');
  touchUi.innerHTML = `<div class="bm-stick"><div class="bm-knob"></div></div>
    <div class="bm-tbtns"><button data-b="special">🧙</button><button data-b="shoot">✨</button><button data-b="attack">🪄</button></div>`;
  if (touch) wrap.appendChild(touchUi);
  const stickEl = touchUi.querySelector<HTMLElement>('.bm-stick')!;
  const knob = touchUi.querySelector<HTMLElement>('.bm-knob')!;
  on<TouchEvent>(stickEl, 'touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    const t = e.changedTouches[0];
    const r = stickEl.getBoundingClientRect();
    stick.id = t.identifier;
    stick.ox = r.left + r.width / 2;
    stick.oy = r.top + r.height / 2;
    moveStick(t);
  }, { passive: false });
  const moveStick = (t: Touch) => {
    let dx = (t.clientX - stick.ox) / 45;
    let dy = (t.clientY - stick.oy) / 45;
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    stick.x = dx;
    stick.y = dy;
    knob.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
  };
  on<TouchEvent>(window, 'touchmove', (e) => {
    for (const t of Array.from(e.changedTouches)) if (t.identifier === stick.id) moveStick(t);
  });
  const endStick = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === stick.id) {
        stick.id = -1;
        stick.x = stick.y = 0;
        knob.style.transform = '';
      }
    }
  };
  on(window, 'touchend', endStick);
  on(window, 'touchcancel', endStick);
  touchUi.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => {
    const k = b.dataset.b as keyof typeof touchBtns;
    on<TouchEvent>(b, 'touchstart', (e) => {
      e.preventDefault();
      unlockAudio();
      touchBtns[k] = true;
      if (k === 'special') pressedNow.add('TouchSpecial');
    }, { passive: false });
    on<TouchEvent>(b, 'touchend', (e) => {
      e.preventDefault();
      touchBtns[k] = false;
    }, { passive: false });
  });

  function readInputs(): PlayerInput[] {
    return heroes.map((_, i) => {
      const b = binds[i];
      const h = (a: Action) => held.has(b[a]);
      let mx = (h('right') ? 1 : 0) - (h('left') ? 1 : 0);
      let my = (h('down') ? 1 : 0) - (h('up') ? 1 : 0);
      let attack = h('attack');
      let shoot = h('shoot');
      let special = pressedNow.has(b.special);
      let aim: PlayerInput['aim'] = null;
      const usesMouse = [b.attack, b.shoot].some((c) => c.startsWith('Mouse'));
      if (i === 0 && usesMouse && mouse && game) {
        const pl = game.players[0];
        const w = view.toWorld(mouse.x, mouse.y + 22 * view.view.z);
        if (Math.hypot(w.x - pl.x, w.p - pl.p) > 0.3) aim = w;
      }
      if (i === 0 && touch) {
        if (stick.id >= 0) {
          mx = stick.x;
          my = stick.y;
        }
        attack ||= touchBtns.attack;
        shoot ||= touchBtns.shoot;
        special ||= pressedNow.has('TouchSpecial');
        if (stick.id >= 0 || touchBtns.attack || touchBtns.shoot) aim = null;
      }
      return { mx, my, attack, shoot, special, aim };
    });
  }

  // ---------- messages ----------
  const toast = (text: string, kind = '') => {
    const t = el('div', `bm-toast ${kind}`, text);
    toasts.appendChild(t);
    setTimeout(() => t.remove(), kind === 'big' ? 4200 : 2600);
    while (toasts.children.length > 4) toasts.firstElementChild?.remove();
  };
  let bannerTimer = 0;
  const showBanner = (title: string, sub: string) => {
    banner.innerHTML = `<small>${sub}</small><b>${title}</b>`;
    banner.classList.remove('show');
    void banner.offsetWidth;
    banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => banner.classList.remove('show'), 3200);
  };

  // ---------- screens ----------
  const screen = (name: string, html: string) => {
    layer.dataset.screen = name;
    layer.innerHTML = html;
    layer.hidden = false;
    return layer;
  };
  const hideLayer = () => {
    layer.hidden = true;
    layer.innerHTML = '';
    layer.dataset.screen = '';
  };
  const btn = (sel: string, f: () => void) => {
    layer.querySelectorAll<HTMLElement>(sel).forEach((b) =>
      b.addEventListener('click', (e) => {
        e.preventDefault();
        unlockAudio();
        play('tap');
        f();
      }),
    );
  };
  const coinsHtml = () => `<span class="bm-coins">${SPARKLE_SVG}<b>${getSparkles()}</b> ${SPARKLE_NAME}</span>`;

  function title() {
    running = false;
    pauseBtn.hidden = true;
    touchUi.hidden = true;
    const started = save.checkpoint > 0 || save.bosses.some(Boolean);
    const found = save.gear.filter((g) => GEAR.some((x) => x.id === g)).length;
    screen('title', `
      <div class="bm-menu">
        <div class="bm-top">${coinsHtml()}<button class="bm-icon" data-a="mute">${isMuted() ? '🔇' : '🔊'}</button></div>
        <h1 class="bm-logo">BOOTY<span>MAN</span></h1>
        <div class="bm-heroes"><div data-p="owen"></div><div data-p="booty"></div><div data-p="wizard"></div><div data-p="remy"></div></div>
        <p class="bm-sub">The Dark Wizard stole the Booty Man's magical boot! Walk 250 tiles with Owen and Remy to find it. The Booty Man follows you, and kicks monsters when you call your wizard.</p>
        <div class="bm-buttons">
          ${started ? `<button class="bm-go" data-a="continue">Continue <small>${PLACES[save.checkpoint].name}</small></button>` : ''}
          <button class="bm-go ${started ? 'alt' : ''}" data-a="new">${started ? 'New adventure' : 'Play'}</button>
          <div class="bm-row">
            <button class="bm-btn" data-a="shop">🛒 Buff shop</button>
            <button class="bm-btn" data-a="controls">🎮 Controls</button>
          </div>
          <button class="bm-btn ghost" data-a="exit">← Back to games</button>
        </div>
        <p class="bm-note">Secret gear found: ${found} / ${GEAR.length}${save.dozen >= DOZEN_WAVES ? ' · Destruction Dozen beaten!' : ''}${save.wins ? ` · Dark Wizard beaten ${save.wins}×` : ''}${save.best ? ` · Farthest: tile ${save.best}` : ''}</p>
      </div>`);
    layer.querySelectorAll<HTMLElement>('[data-p]').forEach((d) => d.appendChild(portrait(d.dataset.p as Speaker, d.dataset.p === 'wizard' ? 110 : 96)));
    btn('[data-a="continue"]', () => pickPlayers(false));
    btn('[data-a="new"]', () => {
      if (started && !confirmNew()) return;
      pickPlayers(true);
    });
    btn('[data-a="shop"]', () => shop(title));
    btn('[data-a="controls"]', () => controls(title));
    btn('[data-a="exit"]', () => onExit());
    btn('[data-a="mute"]', () => {
      setMuted(!isMuted());
      title();
    });
  }
  // A soft check so New adventure doesn't wipe progress by accident (no browser dialogs).
  let newArmed = 0;
  function confirmNew() {
    if (performance.now() - newArmed < 4000) return true;
    newArmed = performance.now();
    toast('Press New adventure again to start over. Your secret gear and buffs stay.');
    return false;
  }

  function pickPlayers(fresh: boolean) {
    let count = heroes.length;
    let p1: Hero = heroes[0] ?? 'owen';
    const draw = () => {
      screen('select', `
        <div class="bm-menu">
          <h2>Who's playing?</h2>
          <div class="bm-seg"><button data-n="1" class="${count === 1 ? 'on' : ''}">1 player</button><button data-n="2" class="${count === 2 ? 'on' : ''}">2 players</button></div>
          <div class="bm-pick">
            ${(['owen', 'remy'] as Hero[]).map((h) => `
              <button class="bm-card ${count === 2 || p1 === h ? 'on' : ''}" data-h="${h}">
                <div class="bm-pic" data-p="${h}"></div>
                <b>${HERO_NAME[h]}</b>
                <small>${h === 'owen' ? 'A bit shorter, curly hair, shorts. Sparkle shots.' : 'Tall, black glasses, straight hair. Zap shots.'}</small>
                ${count === 2 ? `<em>${(h === p1 ? 'P1' : 'P2')}: ${h === p1 ? 'WASD + mouse' : 'Arrows + . /'}</em>` : ''}
              </button>`).join('')}
          </div>
          ${count === 2 ? '<button class="bm-btn small" data-a="swap">⇄ Swap who is P1</button>' : ''}
          <p class="bm-note">${count === 2 ? 'Two players on one keyboard. Change keys in Controls.' : touch ? 'Use the stick and buttons on screen.' : 'WASD to walk, left click to bonk, right click to shoot, Shift for the wizard.'}</p>
          <button class="bm-go" data-a="go">Go!</button>
          <button class="bm-btn ghost" data-a="back">← Back</button>
        </div>`);
      layer.querySelectorAll<HTMLElement>('[data-p]').forEach((d) => d.appendChild(portrait(d.dataset.p as Speaker, 110)));
      btn('[data-n]', () => {});
      layer.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => b.addEventListener('click', () => {
        count = Number(b.dataset.n);
        draw();
      }));
      layer.querySelectorAll<HTMLElement>('[data-h]').forEach((b) => b.addEventListener('click', () => {
        if (count === 1) p1 = b.dataset.h as Hero;
        play('tap');
        draw();
      }));
      btn('[data-a="swap"]', () => {
        p1 = p1 === 'owen' ? 'remy' : 'owen';
        draw();
      });
      btn('[data-a="go"]', () => {
        heroes = count === 2 ? [p1, p1 === 'owen' ? 'remy' : 'owen'] : [p1];
        if (fresh) {
          const keep = { gear: save.gear, buffs: save.buffs, wins: save.wins, best: save.best };
          // A new adventure means the Destruction Dozen are back (the chest weapons stay).
          save = { ...newSave(), ...keep };
          writeSave(save);
        }
        start(fresh);
      });
      btn('[data-a="back"]', title);
    };
    draw();
  }

  function start(fresh: boolean) {
    game = new Game(heroes, save, (n) => addSparkles(n));
    if (import.meta.env.DEV) (window as unknown as { bm: Game }).bm = game;
    view.follow(game, 0, true);
    wiping = false;
    const go = () => {
      hideLayer();
      running = true;
      pauseBtn.hidden = false;
      touchUi.hidden = heroes.length > 1;
      showBanner(PLACES[save.checkpoint].name, save.checkpoint === 0 ? 'Tile 0 of 250' : 'Checkpoint');
    };
    if (fresh) cutscene(SCENES.intro, go);
    else go();
  }

  function pause() {
    if (!game) return;
    running = false;
    writeSave(save);
    held.clear();
    screen('pause', `
      <div class="bm-menu small">
        <h2>Paused</h2>
        <div class="bm-top center">${coinsHtml()}</div>
        <div class="bm-buttons">
          <button class="bm-go" data-a="resume">Keep going</button>
          <div class="bm-row">
            <button class="bm-btn" data-a="shop">🛒 Buff shop</button>
            <button class="bm-btn" data-a="controls">🎮 Controls</button>
          </div>
          <div class="bm-row">
            <button class="bm-btn" data-a="gear">🎒 Gear</button>
            <button class="bm-btn" data-a="mute">${isMuted() ? '🔇 Sound off' : '🔊 Sound on'}</button>
          </div>
          <button class="bm-btn ghost" data-a="quit">Save and quit</button>
        </div>
        <p class="bm-note">Your progress saves at every named place.</p>
      </div>`);
    btn('[data-a="resume"]', resume);
    btn('[data-a="shop"]', () => shop(pause));
    btn('[data-a="controls"]', () => controls(pause));
    btn('[data-a="gear"]', () => gearScreen(pause));
    btn('[data-a="mute"]', () => {
      setMuted(!isMuted());
      pause();
    });
    btn('[data-a="quit"]', () => {
      writeSave(save);
      game = null;
      title();
    });
  }
  function resume() {
    hideLayer();
    running = true;
    last = performance.now();
  }
  on(pauseBtn, 'click', () => {
    unlockAudio();
    if (running) pause();
  });

  function gearScreen(back: () => void) {
    screen('gear', `
      <div class="bm-menu">
        <h2>🎒 Secret gear</h2>
        <p class="bm-sub">Find the red secret buttons hidden in pockets off the path. Each one has gear for Owen or Remy. Some say there is a blue one too...</p>
        <div class="bm-list">
          ${GEAR.map((g) => {
            const have = save.gear.includes(g.id);
            const s = SECRETS.find((x) => x.gear === g.id)!;
            return `<div class="bm-item ${have ? '' : 'locked'}"><span class="bm-ico">${have ? g.icon : '❓'}</span>
              <div><b>${have ? g.name : '???'}</b><small>${have ? g.desc : `Hidden somewhere near tile ${Math.round(s.p / 10) * 10}`}</small></div></div>`;
          }).join('')}
          ${CHEST_GEAR.map((g) => {
            const have = save.gear.includes(g.id);
            return `<div class="bm-item ${have ? '' : 'locked'}"><span class="bm-ico">${have ? g.icon : '🔒'}</span>
              <div><b>${have ? g.name : '??? (treasure chest)'}</b><small>${have ? g.desc : 'Somewhere up in the sky, guarded by twelve bosses...'}</small></div></div>`;
          }).join('')}
        </div>
        <button class="bm-btn ghost" data-a="back">← Back</button>
      </div>`);
    btn('[data-a="back"]', back);
  }

  function shop(back: () => void) {
    const draw = () => {
      screen('shop', `
        <div class="bm-menu">
          <div class="bm-top">${coinsHtml()}</div>
          <h2>🛒 Buff shop</h2>
          <p class="bm-sub">Spend Boot Sparkles on special buffs. They work for both heroes and stay forever.</p>
          <div class="bm-list">
            ${BUFFS.map((b) => {
              const lv = save.buffs[b.id] ?? 0;
              const max = lv >= b.prices.length;
              const price = b.prices[lv];
              return `<div class="bm-item"><span class="bm-ico">${b.icon}</span>
                <div><b>${b.name} <i>${b.prices.map((_, k) => (k < lv ? '●' : '○')).join('')}</i></b><small>${b.desc}</small></div>
                ${max ? '<span class="bm-max">MAX</span>' : `<button class="bm-buy ${getSparkles() >= price ? '' : 'poor'}" data-b="${b.id}">${SPARKLE_SVG}${price}</button>`}</div>`;
            }).join('')}
          </div>
          <button class="bm-btn ghost" data-a="back">← Back</button>
        </div>`);
      layer.querySelectorAll<HTMLElement>('[data-b]').forEach((el2) => el2.addEventListener('click', () => {
        const b = BUFFS.find((x) => x.id === el2.dataset.b)!;
        const lv = save.buffs[b.id] ?? 0;
        const price = b.prices[lv];
        if (price === undefined) return;
        if (!spendSparkles(price)) {
          play('no');
          toast(`You need ${price - getSparkles()} more Boot Sparkles. Beat monsters to get them!`);
          return;
        }
        save.buffs[b.id] = lv + 1;
        writeSave(save);
        play('buy');
        recordStat(GAME_ID, 'Buffs bought');
        if (game) {
          for (const h of game.players) {
            const m = game.maxHpOf(h.hero);
            h.hp += Math.max(0, m - h.maxHp);
            h.maxHp = m;
            if (b.id === 'shield') h.shield = true;
          }
        }
        draw();
      }));
      btn('[data-a="back"]', back);
    };
    draw();
  }

  function drawControls() {
    controlsDraw?.();
  }
  let controlsDraw: (() => void) | null = null;
  function controls(back: () => void) {
    let waiting: { p: number; a: Action } | null = null;
    const draw = () => {
      screen('controls', `
        <div class="bm-menu">
          <h2>🎮 Controls</h2>
          <p class="bm-sub">Click a key, then press the new key or mouse button. P2 is only used in 2-player games.</p>
          <div class="bm-binds">
            ${[0, 1].map((p) => `<div class="bm-bcol"><h3>Player ${p + 1}</h3>
              ${ACTIONS.map((a) => `<div class="bm-bind"><span>${a.label}</span><button data-p="${p}" data-k="${a.id}" class="${waiting?.p === p && waiting.a === a.id ? 'wait' : ''}">${waiting?.p === p && waiting.a === a.id ? 'Press a key…' : keyName(binds[p][a.id])}</button></div>`).join('')}
            </div>`).join('')}
          </div>
          <p class="bm-note">Player 1 aims with the mouse when a mouse button is used for attacks. Otherwise shots go where you face, with a little help aiming.</p>
          <div class="bm-row">
            <button class="bm-btn" data-a="reset">Reset keys</button>
            <button class="bm-btn ghost" data-a="back">← Back</button>
          </div>
        </div>`);
      layer.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => b.addEventListener('click', (e) => {
        e.stopPropagation();
        waiting = { p: Number(b.dataset.p), a: b.dataset.k as Action };
        draw();
        // Wait a moment so this click doesn't count as the new button.
        setTimeout(() => {
          listening = (code) => {
            const w = waiting!;
            // If another action already uses this key, swap them.
            for (let p = 0; p < 2; p++) for (const a of ACTIONS) if (binds[p][a.id] === code && !(p === w.p && a.id === w.a)) binds[p][a.id] = binds[w.p][w.a];
            binds[w.p][w.a] = code;
            localStorage.setItem(CONTROLS_KEY, JSON.stringify(binds));
            waiting = null;
            held.clear();
            play('tap');
            draw();
          };
        }, 60);
      }));
      btn('[data-a="reset"]', () => {
        binds = DEFAULT_BINDS.map((b) => ({ ...b }));
        localStorage.setItem(CONTROLS_KEY, JSON.stringify(binds));
        draw();
      });
      btn('[data-a="back"]', () => {
        listening = null;
        controlsDraw = null;
        back();
      });
    };
    controlsDraw = () => {
      waiting = null;
      draw();
    };
    draw();
  }

  // ---------- cutscenes ----------
  let advanceScene: (() => void) | null = null;
  function cutscene(lines: Line[], done: () => void, onLine?: (i: number) => void) {
    const wasRunning = running;
    running = false;
    held.clear();
    let i = 0;
    let shown = 0;
    let timer = 0;
    screen('cutscene', `<div class="bm-scene"><div class="bm-bars"></div>
      <div class="bm-dialog"><div class="bm-face"></div><div class="bm-words"><b></b><p></p><small><span class="for-keys">Click, Space or Enter ▶</span><span class="for-touch">Tap ▶</span></small></div></div>
      <button class="bm-btn small bm-skip">Skip ⏭</button></div>`);
    const face = layer.querySelector<HTMLElement>('.bm-face')!;
    const name = layer.querySelector<HTMLElement>('.bm-words b')!;
    const text = layer.querySelector<HTMLElement>('.bm-words p')!;
    const finish = () => {
      clearInterval(timer);
      advanceScene = null;
      hideLayer();
      void wasRunning;
      done();
    };
    const showLine = () => {
      const l = lines[i];
      onLine?.(i);
      face.innerHTML = '';
      face.appendChild(portrait(l.who, 110));
      face.dataset.who = l.who;
      name.textContent = SPEAKER_NAME[l.who];
      shown = 0;
      text.textContent = '';
      clearInterval(timer);
      timer = window.setInterval(() => {
        shown += 2;
        text.textContent = l.text.slice(0, shown);
        if (shown % 6 === 0) play('talk');
        if (shown >= l.text.length) clearInterval(timer);
      }, 30);
    };
    advanceScene = () => {
      const l = lines[i];
      if (shown < l.text.length) {
        shown = l.text.length;
        clearInterval(timer);
        text.textContent = l.text;
        return;
      }
      i++;
      if (i >= lines.length) finish();
      else showLine();
    };
    layer.querySelector('.bm-dialog')!.addEventListener('click', () => {
      unlockAudio();
      advanceScene?.();
    });
    layer.querySelector('.bm-skip')!.addEventListener('click', (e) => {
      e.stopPropagation();
      finish();
    });
    showLine();
  }

  function victory() {
    running = false;
    save.wins++;
    addSparkles(100);
    writeSave(save);
    recordStat(GAME_ID, 'Dark Wizard beaten');
    screen('win', `
      <div class="bm-menu">
        <h1 class="bm-logo">YOU<span>WIN!</span></h1>
        <div class="bm-heroes"><div data-p="owen"></div><div data-p="booty"></div><div data-p="remy"></div></div>
        <p class="bm-sub">The Booty Man has his magical boot back! He gave you 100 Boot Sparkles to say thank you.</p>
        <div class="bm-top center">${coinsHtml()}</div>
        <p class="bm-note">Spend Boot Sparkles in the buff shop, or go back and find the secret gear you missed (${save.gear.length} / ${GEAR.length}).</p>
        <div class="bm-buttons">
          <button class="bm-go" data-a="title">Back to the menu</button>
          <button class="bm-btn" data-a="shop">🛒 Buff shop</button>
        </div>
      </div>`);
    layer.querySelectorAll<HTMLElement>('[data-p]').forEach((d) => d.appendChild(portrait(d.dataset.p as Speaker, 96, true)));
    // Start over next time, keeping gear and buffs.
    const keep = { gear: save.gear, buffs: save.buffs, wins: save.wins, best: save.best };
    save = { ...newSave(), ...keep };
    writeSave(save);
    game = null;
    btn('[data-a="title"]', title);
    btn('[data-a="shop"]', () => shop(title));
  }

  // ---------- game events ----------
  function handleEvents(g: Game) {
    const evs = g.events;
    g.events = [];
    for (const ev of evs) {
      if (ev.e === 'sound') play(ev.s);
      else if (ev.e === 'toast') toast(ev.text);
      else if (ev.e === 'place') {
        const pl = PLACES[ev.i];
        play('place');
        showBanner(pl.name, `Tile ${pl.at} · Checkpoint saved`);
        writeSave(save);
        recordBest(GAME_ID, 'Farthest tile', Math.floor(g.maxP));
      } else if (ev.e === 'boss-intro') {
        const mech = ev.i === 4 && save.dozen >= DOZEN_WAVES;
        cutscene(SCENES[mech ? 'boss4mech' : `boss${ev.i}`], () => {
          g.startBoss();
          running = true;
          last = performance.now();
          const b = BOSSES[ev.i];
          if (mech) showBanner('The Dark Mech', '1.5× health · rockets');
          else showBanner(b.name, b.title);
        });
      } else if (ev.e === 'boss-won') {
        writeSave(save);
        friends.send('boss', { i: ev.i });
        recordStat(GAME_ID, `Beat ${BOSSES[ev.i].name}`);
        const mechEnd = save.dozen >= DOZEN_WAVES;
        if (ev.i === 4) setTimeout(() => cutscene(mechEnd ? [...SCENES.endingmech, ...SCENES.ending.slice(1)] : SCENES.ending, victory), 1200);
        else
          setTimeout(() => cutscene(SCENES[`boss${ev.i}won`], () => {
            running = true;
            last = performance.now();
            toast(`${BOSSES[ev.i].name} is beaten! The path is open.`, 'big');
          }), 900);
      } else if (ev.e === 'gear') {
        const gd = GEAR.find((x) => x.id === ev.id)!;
        toast(`<span>${gd.icon}</span> Secret found! <b>${gd.name}</b><small>${gd.desc}${heroes.includes(gd.hero) ? '' : ` (when you play as ${HERO_NAME[gd.hero]})`}</small>`, 'big');
        writeSave(save);
        recordStat(GAME_ID, 'Secret gear found');
      } else if (ev.e === 'buff') {
        const b = GROUND_BUFFS[ev.id];
        toast(`${b.icon} ${heroes.length > 1 ? `${HERO_NAME[ev.who]}: ` : ''}${b.name}! ${b.desc}${b.secs ? ` for ${b.secs} seconds` : ''}.`);
      } else if (ev.e === 'snap') {
        view.follow(g, 0, true);
      } else if (ev.e === 'cloud') {
        if (save.dozen >= DOZEN_WAVES) {
          showBanner('The Cloud Plateau', 'The Destruction Dozen are beaten');
          continue;
        }
        const go = () => {
          running = true;
          last = performance.now();
          g.startDozen();
          showBanner('The Destruction Dozen', `Wave ${save.dozen + 1} of ${DOZEN_WAVES}`);
        };
        if (ev.first) cutscene(SCENES.cloud, go);
        else go();
        recordStat(GAME_ID, 'Found the blue button');
      } else if (ev.e === 'down-again') {
        showBanner(PLACES[g.place].name, 'Back down from the cloud');
      } else if (ev.e === 'dozen-wave') {
        const names = DOZEN.slice(ev.wave * DOZEN_WAVE, (ev.wave + 1) * DOZEN_WAVE).map((d) => d.name).join(', ');
        showBanner(`Wave ${ev.wave + 1} of ${DOZEN_WAVES}`, names);
        writeSave(save);
      } else if (ev.e === 'dozen-won') {
        writeSave(save);
        recordStat(GAME_ID, 'Beat the Destruction Dozen');
        // The cutscene plays out on the cloud too: the Dark Wizard appears, climbs into his mech suit and blasts off.
        setTimeout(() => cutscene(SCENES.mech, () => {
          g.mechShow = null;
          running = true;
          last = performance.now();
          g.spawnChest();
          showBanner('Treasure chest!', 'Walk into it to open it');
        }, (i) => {
          const who = SCENES.mech[i].who;
          if (i >= 1 && !g.mechShow) {
            g.mechShow = { t: 0, suit: false, fly: -1 };
            play('teleport');
          }
          if (who === 'mech' && g.mechShow && !g.mechShow.suit) {
            g.mechShow.suit = true;
            play('thud');
          }
          if (i === SCENES.mech.length - 2 && g.mechShow && g.mechShow.fly < 0) {
            g.mechShow.fly = 0;
            play('fling');
          }
        }), 1000);
      } else if (ev.e === 'chest') {
        writeSave(save);
        const missing = CHEST_GEAR.filter((c) => !heroes.includes(c.hero));
        toast(`<span>🌙🗡️</span> Treasure! <b>Magical Scythes for Owen and a Magical Sword for Remy</b><small>${missing.length ? `${missing.map((c) => HERO_NAME[c.hero]).join(' and ')} isn't here, so you're keeping it for them: it's theirs next time they play.` : 'Bonk to swing them!'}</small>`, 'big');
        recordStat(GAME_ID, 'Opened the sky chest');
      } else if (ev.e === 'gear-old') {
        toast('Secret button! You already have this gear, so here are some Boot Sparkles.');
      } else if (ev.e === 'wipe' && !wiping) {
        wiping = true;
        toast(heroes.length > 1 ? 'Both heroes are knocked out! Back to the checkpoint.' : 'Knocked out! Back to the checkpoint.', 'big');
        setTimeout(() => {
          if (!game) return;
          game.respawn();
          view.follow(game, 0, true);
          wiping = false;
        }, 1400);
      }
    }
  }

  // ---------- friends on other devices ----------
  // Everyone walks the same road on their own device. Friends' hits hurt your monsters too, and they help you up.
  const friends = together<RoadSeen>(wrap, {
    game: 'booty-man', unit: ' 👣', onChange: () => { if (game) friends.playing(true); },
    mix: (a, b, f) => (Math.hypot(a.x - b.x, a.p - b.p) > 8 ? b : { ...b, x: a.x + (b.x - a.x) * f, p: a.p + (b.p - a.p) * f, x2: a.x2 + (b.x2 - a.x2) * f, p2: a.p2 + (b.p2 - a.p2) * f }),
  });
  friends.listen<{ i?: number }>('boss', (from, d) => {
    const b = BOSSES[Number(d?.i)];
    if (!game || !b) return;
    for (const pl of game.players) if (!pl.down) pl.hp = pl.maxHp;
    friends.say(`${from.name} beat ${b.name}! Your hearts are full again.`);
  });
  let friendsOn = false, helpT = 0;
  function withFriends(dt: number) {
    if (!!game !== friendsOn) { friendsOn = !!game; friends.playing(friendsOn); }
    view.friends = game ? friends.others().filter((o): o is RoadFriend => !!o.view) : [];
    if (!game) return;
    game.pals = view.friends.filter((f) => !f.view.down).map((f) => ({ x: f.view.x, p: f.view.p }));
    const [a, b] = game.players, r = (n: number) => +n.toFixed(2);
    friends.score(Math.max(0, Math.min(GOAL, game.maxP)));
    friends.share({
      x: r(a.x), p: r(a.p), fx: r(a.fx), fp: r(a.fp), mov: a.moving, atk: a.atkT > 0 || a.shotCd > 0 || (!!b && (b.atkT > 0 || b.shotCd > 0)), down: a.down, hero: a.hero,
      x2: r(b?.x ?? 0), p2: r(b?.p ?? 0), hero2: b?.hero ?? '', pow: game.power(),
    });
    if (!running) return;
    if ((helpT -= dt) <= 0) { helpT = 0.4; for (const f of view.friends) if (f.view.atk && !f.view.down) game.friendHit(f.view.x, f.view.p, 1.5 * Math.min(4, f.view.pow)); }
  }

  // ---------- loop ----------
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    withFriends(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!game) {
      ctx.fillStyle = '#1d1830';
      ctx.fillRect(0, 0, view.view.w, view.view.h);
      pressedNow.clear();
      return;
    }
    if (running && !wiping) {
      game.update(dt, readInputs());
      handleEvents(game);
      saveT += dt;
      if (saveT > 20) {
        saveT = 0;
        writeSave(save);
      }
    }
    pressedNow.clear();
    if (game?.mechShow) {
      game.mechShow.t += dt;
      if (game.mechShow.fly >= 0) game.mechShow.fly += dt;
    }
    if (game) {
      view.follow(game, dt);
      view.draw(game, { keys: heroes.map((_, i) => (touch && i === 0 ? '🧙' : keyName(binds[i].special))), sparkles: getSparkles() });
    }
  };
  raf = requestAnimationFrame(frame);

  // Don't let the hub's page scroll or the browser's own menus get in the way.
  on<KeyboardEvent>(document, 'keydown', (e) => {
    if (running && (e.code === 'Tab')) e.preventDefault();
  });

  title();

  return () => {
    friends.close();
    cancelAnimationFrame(raf);
    clearTimeout(bannerTimer);
    writeSave(save);
    cleanups.forEach((f) => f());
    wrap.remove();
  };
};

const mod: GameModule = { mount };
export default mod;

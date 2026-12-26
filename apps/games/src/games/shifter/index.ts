// Shifter: you have a magic wand that can turn you into any animal. Each one moves its own way and has two abilities
// (the second is earned with a little quest). Hunters come after you, so use what your animal can do. Find the 12
// gems, and beat Mixo, the rival shifter. All art and sound is made in code.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { together } from '../../net/together';
import { aimAt } from '../../hub/mods/aim';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, settings, type Card } from '../../hub/mods/state';
import { animal, ANIMALS, HUMAN, type Animal, type Group } from './animals';
import { makeAudio } from './audio';
import { drawJumper, myJumper } from '../boing-up/jumper';
import { thumb } from './draw';
import { createRenderer, type Seen } from './render';
import { createSim, GEMS_FOR_GATE, newSave, tuning, type Fx, type Hunter, type Save } from './sim';
import { ARENA, T } from './world';

const GAME_ID = 'shifter';
const SAVE_KEY = 'shifter-save-v1';

// Advanced mode: pick one of these with every gem
const CARDS: Card[] = [
  { id: 'heart', icon: '❤️', name: 'Two more hearts', note: 'Every animal has two more hearts.', max: 3 },
  { id: 'quick', icon: '⚡', name: 'Quick magic', note: 'Abilities are ready sooner.', max: 3 },
  { id: 'strong', icon: '💪', name: 'Strong magic', note: 'Your hits do half as much more.', max: 3 },
  { id: 'speed', icon: '👟', name: 'Fast paws', note: 'Every animal moves faster.', max: 3 },
  { id: 'magnet', icon: '🧲', name: 'Snack magnet', note: 'Snacks fly to you.', max: 1 },
];

function loadSave(): Save {
  const f = newSave();
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') as Partial<Save>;
    const v = { ...f, ...s };
    for (const k of ['gems', 'stars', 'tried', 'recent'] as const) if (!Array.isArray(v[k])) v[k] = f[k];
    if (typeof v.quests !== 'object' || !v.quests) v.quests = {};
    return v;
  } catch { return f; }
}

const GROUPS: [Group | 'all', string][] = [['all', '⭐ All'], ['land', '🌳 Land'], ['tiny', '🔍 Tiny'], ['sky', '☁️ Sky'], ['water', '🌊 Water']];

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="sf">
      <canvas class="sf-canvas"></canvas>
      <div class="sf-vig"></div>
      <div class="sf-hud" hidden>
        <div class="sf-me"><img class="sf-face" alt=""><div><b class="sf-name"></b><div class="sf-hearts"></div><div class="sf-air"><i></i></div></div></div>
        <div class="sf-quest"><span></span><div class="sf-qbar"><i></i></div></div>
      </div>
      <div class="sf-top">
        <button data-b="gems" class="sf-gembtn" title="Gem book (G)" hidden>💎 <b></b></button>
        <button data-b="home" title="Back to the campfire" hidden>🔥</button>
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="sf-danger" hidden><img alt=""><div><b></b><span></span></div></div>
      <div class="sf-arrow" hidden><i>➤</i></div>
      <div class="sf-way" hidden><i>➤</i><span></span><button data-b="noway" title="Stop showing the way">✕</button></div>
      <div class="sf-boss" hidden><b>Mixo</b><div><i></i></div></div>
      <div class="sf-toasts"></div>
      <div class="sf-place" hidden></div>
      <div class="sf-quick" hidden></div>
      <div class="sf-stick" hidden><i></i></div>
      <div class="sf-btns" hidden>
        <button data-a="shift" class="sf-shift"><span>🪄</span><em>Shift</em><kbd>F</kbd></button>
        <button data-a="0" class="sf-ab"><span></span><em></em><kbd>Q</kbd><i></i></button>
        <button data-a="1" class="sf-ab"><span></span><em></em><kbd>E</kbd><i></i></button>
        <button data-a="jump" class="sf-jump"><span>▲</span></button>
      </div>
      <div class="sf-overlay" hidden></div>
    </div>`;
    const $ = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s)!;
    const wrap = $('.sf'), canvas = $<HTMLCanvasElement>('.sf-canvas'), overlay = $('.sf-overlay'), hud = $('.sf-hud');
    const save = loadSave();
    const tune = tuning();
    // Friends explore the same world as any animal they like. A gem or a star one of you finds heals the others.
    const friends = together<Seen>(root, {
      game: GAME_ID, unit: ' 💎', onChange: () => friends.playing(true),
      mix: (a, b, f) => (Math.hypot(b.x - a.x, b.y - a.y) > 400 ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, s: a.s + (b.s - a.s) * f }),
    });
    friends.playing(true);
    friends.listen<string>('found', (from, what) => {
      if (screen !== 'play') return;
      sim.player.hp = Math.min(Math.max(sim.player.hp, sim.maxHp()), sim.player.hp + 2);
      friends.say(`${what === 'star' ? '⭐' : '💎'} ${from.name} found a ${what === 'star' ? 'star' : 'gem'}! You feel better.`);
    });
    const meetFriends = () => {
      const p = sim.player;
      friends.score(save.gems.length);
      if (screen !== 'title') friends.share({ id: p.form.id, x: Math.round(p.x), y: Math.round(p.y), f: p.face, s: Math.round(p.step), m: Math.abs(p.vx) > 14 || ((p.wet || p.flying) && Math.abs(p.vy) > 40) ? 1 : 0, g: p.ground || p.climbing ? 1 : 0, w: p.wet ? 1 : 0 });
      view.friends(screen === 'title' ? [] : friends.others().filter((o) => o.view));
    };
    const retune = () => {
      tune.god = modOn('god'); tune.dmg = (modOn('mega') ? 4 : 1) * (1 + perk('strong') * 0.5); tune.quick = (modOn('quick') ? 2.5 : 1) * (1 + perk('quick') * 0.25);
      tune.moon = modOn('moon'); tune.magnet = modOn('magnet') || perk('magnet') > 0; tune.sleepy = modOn('sleepy'); tune.pairs = advanced(); tune.hearts = perk('heart') * 2; tune.speed = 1 + perk('speed') * 0.12;
    };
    resetPerks(); retune();
    const sim = createSim(save, tune);
    const { player: p, input } = sim;
    const audio = makeAudio(() => save.muted);
    const view = createRenderer(canvas, sim, () => settings().quality !== 'basic');
    type Screen = 'title' | 'play' | 'shift' | 'gems' | 'win';
    let screen: Screen = 'title', tab: Group | 'all' = 'all', way: string | null = null, raf = 0, last = 0, acc = 0, stopped = false, clock = 0;
    const store = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };
    const touchy = matchMedia('(pointer: coarse)').matches;
    let showTouch = touchy;
    wrap.classList.toggle('touch', showTouch);

    // a picture of you, from My Character
    const youCv = document.createElement('canvas'); youCv.width = youCv.height = 132;
    { const c = youCv.getContext('2d')!; c.translate(66, 124); drawJumper(c, myJumper(), 112, { facing: 1 }); }
    const you = youCv.toDataURL();

    // ---------- little messages ----------
    const toasts = $('.sf-toasts');
    function toast(text: string, icon = '✨', big = false, img?: string) {
      const d = document.createElement('div'); d.className = `sf-toast${big ? ' big' : ''}${img ? ' pic' : ''}`;
      d.innerHTML = img ? `<img src="${img}" alt="">` : `<span>${icon}</span>`; const t = document.createElement('p'); t.innerHTML = text; d.append(t);
      if (img) toasts.replaceChildren();
      while (toasts.children.length > 1) toasts.firstElementChild!.remove();
      toasts.append(d); setTimeout(() => { d.classList.add('bye'); setTimeout(() => d.remove(), 400); }, big ? 5600 : 3400);
    }

    // ---------- the wand's animal list ----------
    function abilityLine(a: Animal, i: 0 | 1) {
      const ab = a.a[i], open = i === 0 || sim.hasSecond(a);
      return `<div class="sf-line${open ? '' : ' locked'}"><span>${open ? ab.icon : '🔒'}</span><div><b>${ab.name}</b><small>${open ? ab.note : `Quest: ${sim.questOf(a).text}`}</small></div></div>`;
    }
    function detail(a: Animal) {
      const box = overlay.querySelector<HTMLElement>('.sf-detail'); if (!box) return;
      const lock = sim.locked(a);
      box.innerHTML = `<img src="${thumb(a, 220)}" alt="" class="${lock ? 'dark' : ''}"><h3>${lock ? '???' : a.name}${save.stars.includes(a.id) ? ' ⭐' : ''}</h3><p>${lock ? 'A secret shape. Beat Mixo in his castle to learn it!' : a.about}</p>${lock ? '' : abilityLine(a, 0) + abilityLine(a, 1) + traits(a)}`;
    }
    function traits(a: Animal) {
      const t: string[] = [];
      if (a.fly) t.push('🪽 Flies'); if (a.breath === 0) t.push('🫧 Breathes in water'); if (a.climb) t.push('🧗 Climbs walls'); if (a.dig) t.push('⛏️ Digs dirt'); if (a.smash) t.push('💥 Breaks cracks'); if (a.eyes) t.push('👀 Sees in the dark'); if (a.storm) t.push('🌩️ Flies through storms'); if (a.w <= 28 && a.h <= 28) t.push('🔍 Fits in tiny holes'); if (a.dry > 0) t.push('💧 Needs water');
      return `<div class="sf-traits">${t.map((x) => `<span>${x}</span>`).join('')}</div>`;
    }
    let openedAt = 0;
    function openShift() {
      if (screen !== 'play') return;
      screen = 'shift'; openedAt = performance.now(); clearKeys(); audio.play('click'); drawShift(); layout();
    }
    function drawShift() {
      const list = ANIMALS.filter((a) => tab === 'all' || a.group === tab);
      overlay.innerHTML = `<div class="sf-panel sf-picker"><header><h2>🪄 Shift into…</h2><span class="sf-count">⭐ ${save.stars.length} of ${ANIMALS.length}</span><button data-o="close" class="sf-x">✕</button></header>
        <nav>${GROUPS.map(([g, n]) => `<button data-tab="${g}" class="${g === tab ? 'on' : ''}">${n}</button>`).join('')}</nav>
        <div class="sf-cols"><div class="sf-grid"><button data-id="human" class="sf-card${p.form === HUMAN ? ' on' : ''}"><img src="${you}" alt=""><b>You</b></button>${list.map((a) => { const l = sim.locked(a); return `<button data-id="${a.id}" class="sf-card${p.form === a ? ' on' : ''}${l ? ' locked' : ''}"><img src="${thumb(a)}" alt="" class="${l ? 'dark' : ''}"><b>${l ? '???' : a.name}</b>${save.stars.includes(a.id) ? '<i>⭐</i>' : save.tried.includes(a.id) || l ? '' : '<i class="new">new</i>'}</button>`; }).join('')}</div><aside class="sf-detail"></aside></div></div>`;
      detail(p.form === HUMAN ? list[0] : p.form);
    }
    function openGems() {
      if (screen !== 'play') return;
      screen = 'gems'; clearKeys(); audio.play('click');
      const left = GEMS_FOR_GATE - save.gems.length;
      overlay.innerHTML = `<div class="sf-panel sf-book"><header><h2>💎 Gem book</h2><span class="sf-count">${save.gems.length} of ${sim.world.gems.length}</span><button data-o="close" class="sf-x">✕</button></header>
        <p class="sf-note">${save.boss ? 'You beat Mixo! Can you find every gem and star?' : left > 0 ? `Find ${left} more gem${left === 1 ? '' : 's'} to open the gate of Mixo’s Castle, far to the east.` : 'The gate of Mixo’s Castle is open! Go far to the east.'}</p>
        <div class="sf-gems">${sim.world.gems.map((g, i) => { const got = save.gems.includes(g.id); return `<div class="sf-gem${got ? ' got' : ''}"><span style="--h:${((i * 360) / 12 + 180) % 360}"></span><div><b>${g.name}</b><small>${got ? 'Found!' : g.hint}</small></div>${got ? '✅' : `<button data-way="${g.id}">${way === g.id ? 'Showing' : 'Show the way'}</button>`}</div>`; }).join('')}
        <div class="sf-gem castle"><span class="c">🏰</span><div><b>Mixo’s Castle</b><small>${save.boss ? 'Beaten! Go back for a rematch any time.' : 'The rival shifter waits inside.'}</small></div><button data-way="castle">${way === 'castle' ? 'Showing' : 'Show the way'}</button></div></div></div>`;
      layout();
    }
    function showTitle() {
      screen = 'title';
      const again = save.tried.length > 0;
      overlay.innerHTML = `<div class="sf-title"><div class="sf-logo">${[...'SHIFTER'].map((l, i) => `<span style="--i:${i}">${l}</span>`).join('')}</div>
        <p>Your magic wand can turn you into <b>any animal</b>.<br>Learn what they can do, and watch out for hunters!</p>
        <div class="sf-parade">${['fish', 'eagle', 'mouse', 'lion', 'octopus', 'elephant'].map((id) => `<img src="${thumb(animal(id))}" alt="">`).join('')}</div>
        <button data-o="play" class="sf-go">${again ? 'Keep playing' : 'Play'}</button>
        <div class="sf-row"><button data-o="peace" class="sf-small">${save.peaceful ? '🌼 Peaceful: no hunters' : '🦈 Hunters: on'}</button>${again ? '<button data-o="fresh" class="sf-small">Start over</button>' : ''}</div>
        <p class="sf-keys">${touchy ? 'Drag on the left to move. Tap 🪄 to shift and the round buttons for abilities.' : '<kbd>← → ↑ ↓</kbd> or <kbd>WASD</kbd> move · <kbd>Space</kbd> jump or fly · <kbd>F</kbd> shift · <kbd>Q</kbd> <kbd>E</kbd> abilities · <kbd>G</kbd> gem book'}</p></div>`;
      layout();
    }
    function showWin() {
      screen = 'win'; clearKeys();
      overlay.innerHTML = `<div class="sf-panel sf-win"><img src="${thumb(animal('dragon'), 220)}" alt=""><h2>You beat Mixo!</h2><p>You are the greatest shifter of all, and your wand learned the secret <b>Dragon</b> shape.</p><p class="sf-note">💎 ${save.gems.length} of ${sim.world.gems.length} gems · ⭐ ${save.stars.length} of ${ANIMALS.length} animal stars</p><button data-o="dragon" class="sf-go">Be the Dragon! 🐉</button><button data-o="close" class="sf-small">Keep exploring</button></div>`;
      layout();
    }
    function close() { if (screen === 'title') return; screen = 'play'; layout(); last = 0; }
    let freshAsk = false;
    overlay.addEventListener('click', (e) => {
      // the tap that opened the list can end on top of it: that one doesn't count
      if (screen === 'shift' && performance.now() - openedAt < 350) return;
      audio.unlock();
      const el = e.target as HTMLElement;
      const b = el.closest<HTMLElement>('button');
      if (!b) { if (el === overlay && screen !== 'title') close(); return; }
      if (b.dataset.tab) { tab = b.dataset.tab as typeof tab; audio.play('click'); drawShift(); return; }
      if (b.dataset.id) {
        const a = animal(b.dataset.id);
        if (sim.locked(a)) { detail(a); audio.play('nope'); return; }
        close(); shiftTo(a.id); return;
      }
      if (b.dataset.way) { way = way === b.dataset.way ? null : b.dataset.way; audio.play('click'); close(); return; }
      switch (b.dataset.o) {
        case 'close': close(); break;
        case 'play': start(); break;
        case 'peace': save.peaceful = !save.peaceful; store(); showTitle(); break;
        case 'fresh':
          if (!freshAsk) { freshAsk = true; b.textContent = 'Erase everything? Tap again'; b.classList.add('warn'); break; }
          { const keep = { peaceful: save.peaceful, muted: save.muted }; localStorage.setItem(SAVE_KEY, JSON.stringify({ ...newSave(), ...keep })); stop(); inner = game.mount(root, { onExit }); }
          break;
        case 'dragon': close(); shiftTo('dragon'); break;
      }
    });
    overlay.addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('.sf-card'); if (b && b.dataset.id !== 'human' && screen === 'shift' && (e as PointerEvent).pointerType === 'mouse') detail(animal(b.dataset.id!)); });

    function start() {
      screen = 'play'; layout(); last = 0; audio.play('shift');
      if (!save.seen) { save.seen = true; store(); toast(`Wave your wand! ${showTouch ? 'Tap 🪄' : 'Press <kbd>F</kbd>'} to turn into an animal.`, '🪄', true); }
    }
    function shiftTo(id: string) {
      const first = !save.tried.includes(id) && id !== 'human';
      if (!sim.shift(id)) { flush(); return; }
      const a = p.form;
      if (first) {
        toast(`<b>You’re ${/^[aeiou]/i.test(a.name) ? 'an' : 'a'} ${a.name.toLowerCase()}!</b> ${a.about}<br>${a.a[0].icon} <b>${a.a[0].name}</b>${showTouch ? '' : ' <kbd>Q</kbd>'}: ${a.a[0].note}`, '', true, thumb(a));
        recordBest(GAME_ID, 'Animals tried', save.tried.length);
      }
      flush();
    }

    // ---------- keys ----------
    const held = new Set<string>();
    const KEY: Record<string, keyof typeof input> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'jump' };
    const stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 };
    let jumpBtn = false;
    function clearKeys() { held.clear(); stick.id = -1; stick.dx = stick.dy = 0; jumpBtn = false; $('.sf-stick').hidden = true; readInput(); }
    function readInput() {
      const on = (k: keyof typeof input) => { for (const c of held) if (KEY[c] === k) return true; return false; };
      input.left = on('left') || stick.dx < -0.35; input.right = on('right') || stick.dx > 0.35;
      input.up = on('up') || stick.dy < -0.45; input.down = on('down') || stick.dy > 0.5; input.jump = on('jump') || jumpBtn;
    }
    const onDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      audio.unlock();
      if (screen === 'title') { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) start(); } return; }
      if (screen !== 'play') { if (!e.repeat && (e.code === 'KeyF' || e.code === 'KeyG' || e.code === 'Escape')) { e.preventDefault(); close(); } return; }
      if (KEY[e.code]) { e.preventDefault(); if (!e.repeat && (KEY[e.code] === 'up' || KEY[e.code] === 'jump')) sim.pressJump(); held.add(e.code); readInput(); return; }
      if (e.repeat) return;
      if (e.code === 'KeyF') openShift(); else if (e.code === 'KeyG') openGems();
      else if (e.code === 'KeyQ' || e.code === 'KeyZ') use(0); else if (e.code === 'KeyE' || e.code === 'KeyX') use(1);
      else if (/^Digit[1-5]$/.test(e.code)) { const id = save.recent.filter((x) => x !== p.form.id)[+e.code[5] - 1]; if (id) shiftTo(id); }
    };
    const onUp = (e: KeyboardEvent) => { held.delete(e.code); readInput(); };
    const onBlur = () => clearKeys();
    addEventListener('keydown', onDown); addEventListener('keyup', onUp); addEventListener('blur', onBlur);

    function use(i: 0 | 1) { if (screen !== 'play') return; sim.ability(i); flush(); }

    // ---------- touch and mouse ----------
    const stickEl = $('.sf-stick'), knob = stickEl.querySelector('i')!;
    canvas.addEventListener('pointerdown', (e) => {
      audio.unlock();
      if (screen !== 'play') return;
      if (e.pointerType === 'mouse') { if (e.button === 0) use(0); return; }
      if (!showTouch) { showTouch = true; wrap.classList.add('touch'); }
      if (stick.id >= 0) return;
      const r = canvas.getBoundingClientRect();
      if (e.clientX - r.left > r.width * 0.62) return;
      stick.id = e.pointerId; stick.x = e.clientX; stick.y = e.clientY; canvas.setPointerCapture(e.pointerId);
      stickEl.hidden = false; stickEl.style.left = `${e.clientX - r.left}px`; stickEl.style.top = `${e.clientY - r.top}px`; knob.style.transform = '';
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stick.id) return;
      let dx = (e.clientX - stick.x) / 46, dy = (e.clientY - stick.y) / 46; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      if (dy < -0.45 && stick.dy >= -0.45) sim.pressJump();
      stick.dx = dx; stick.dy = dy; knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`; readInput();
    });
    const endStick = (e: PointerEvent) => { if (e.pointerId === stick.id) { stick.id = -1; stick.dx = stick.dy = 0; stickEl.hidden = true; readInput(); } };
    canvas.addEventListener('pointerup', endStick); canvas.addEventListener('pointercancel', endStick);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    root.querySelectorAll<HTMLButtonElement>('.sf-btns button').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); audio.unlock();
        const a = b.dataset.a!;
        if (a === 'shift') openShift(); else if (a === 'jump') { jumpBtn = true; sim.pressJump(); readInput(); b.setPointerCapture(e.pointerId); } else use(+a as 0 | 1);
      });
      const up = () => { if (b.dataset.a === 'jump') { jumpBtn = false; readInput(); } };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    const quickEl = $('.sf-quick');
    quickEl.addEventListener('pointerdown', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (b) { e.preventDefault(); audio.unlock(); shiftTo(b.dataset.id!); } });
    const muteBtn = $('[data-b="mute"]');
    const showMute = () => { muteBtn.textContent = save.muted ? '🔇' : '🔊'; };
    showMute();
    wrap.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]'); if (!b) return;
      audio.unlock(); b.blur();
      switch (b.dataset.b) {
        case 'exit': onExit(); break;
        case 'mute': save.muted = !save.muted; showMute(); store(); break;
        case 'gems': if (screen === 'gems') close(); else openGems(); break;
        case 'home': if (screen === 'play') { sim.goCamp(save.camp); toast('Back at the campfire.', '🔥'); flush(); } break;
        case 'noway': way = null; break;
      }
    });

    function layout() {
      const playing = screen === 'play';
      overlay.hidden = playing; overlay.className = `sf-overlay ${screen}`;
      const inGame = screen !== 'title';
      hud.hidden = !inGame; $('.sf-btns').hidden = !playing; quickEl.hidden = !playing; $('.sf-gembtn').hidden = !inGame; $('[data-b="home"]').hidden = !inGame;
      if (!playing) { $('.sf-danger').hidden = true; $('.sf-arrow').hidden = true; $('.sf-way').hidden = true; }
      shown = '';
    }

    // ---------- the screen's numbers ----------
    let shown = '', dangerFrom: Hunter | null = null, place = '';
    const abs = [...root.querySelectorAll<HTMLButtonElement>('.sf-ab')];
    function refresh() {
      const a = p.form, second = sim.hasSecond();
      const key = [a.id, p.hp, sim.maxHp(), save.gems.length, second, save.recent.join(), screen].join('|');
      if (key !== shown) {
        shown = key;
        const face = $<HTMLImageElement>('.sf-face'); face.src = a === HUMAN ? you : thumb(a);
        $('.sf-name').textContent = a.name;
        const m = sim.maxHp(); $('.sf-hearts').innerHTML = Array.from({ length: m }, (_, i) => `<i class="${i < p.hp ? 'on' : ''}">♥</i>`).join('');
        $('.sf-hearts').classList.toggle('many', m > 8);
        $('.sf-gembtn b').textContent = `${save.gems.length}/${sim.world.gems.length}`;
        abs.forEach((b, i) => { const ab = a.a[i as 0 | 1], ok = i === 0 || second; b.querySelector('span')!.textContent = ok ? ab.icon : '🔒'; b.querySelector('em')!.textContent = ab.name; b.classList.toggle('locked', !ok); });
        quickEl.innerHTML = save.recent.filter((x) => x !== a.id && !sim.locked(animal(x))).slice(0, showTouch ? 3 : 5).map((id, i) => `<button data-id="${id}" title="${animal(id).name}"><img src="${thumb(animal(id))}" alt="${animal(id).name}"><kbd>${i + 1}</kbd></button>`).join('') + (a === HUMAN ? '' : '<button data-id="human" title="Turn back into you"><img src="' + you + '" alt="You"></button>');
      }
      abs.forEach((b, i) => { const k = i as 0 | 1; b.style.setProperty('--cd', String(p.cd[k] / (p.cdMax[k] || 1))); b.classList.toggle('wait', p.cd[k] > 0); });
      const near = a === HUMAN && !!sim.nearWild(); abs[1].classList.toggle('glow', near);
      const air = $('.sf-air'); air.style.visibility = p.breath < 0.98 ? 'visible' : 'hidden'; (air.firstElementChild as HTMLElement).style.width = `${Math.max(0, p.breath) * 100}%`; air.classList.toggle('low', p.breath < 0.4);
      const qe = $('.sf-quest');
      if (a === HUMAN || second) qe.hidden = true;
      else { qe.hidden = false; const q = sim.questOf(a), had = Math.min(q.n, save.quests[a.id] ?? 0); qe.firstElementChild!.textContent = `🔒 ${a.a[1].name}: ${q.text}`; (qe.querySelector('.sf-qbar i') as HTMLElement).style.width = `${(had / q.n) * 100}%`; }
      // hunters
      const h = sim.hunters.find((x) => x.out === 'no') ?? null, d = $('.sf-danger');
      if (h !== dangerFrom) { dangerFrom = h; if (h) { d.querySelector('img')!.src = thumb(h.art); d.querySelector('b')!.textContent = `${/^[aeiou]/i.test(h.art.name) ? 'An' : 'A'} ${h.art.name.toLowerCase()} is hunting you!`; } }
      d.hidden = !h || screen !== 'play';
      if (h) d.querySelector('span')!.textContent = a === HUMAN ? 'Zap it, or shift into something fast!' : `Use ${a.a[0].icon} ${a.a[0].name}${showTouch ? '' : ' (Q)'}!`;
      const ar = $('.sf-arrow'), v = view.view();
      if (h && screen === 'play') { const s = view.onScreen(h.x, h.y - h.h / 2), off = s.x < 20 || s.x > v.w - 20 || s.y < 20 || s.y > v.h - 20; ar.hidden = !off; if (off) { const an = Math.atan2(s.y - v.h / 2, s.x - v.w / 2); ar.style.left = `${Math.min(v.w - 44, Math.max(44, s.x))}px`; ar.style.top = `${Math.min(v.h - 60, Math.max(70, s.y))}px`; ar.style.transform = `translate(-50%,-50%) rotate(${an}rad)`; } } else ar.hidden = true;
      wrap.classList.toggle('scared', !!h && screen === 'play');
      // the way to a gem
      const we = $('.sf-way'), g = way === 'castle' ? { id: 'castle', name: 'Mixo’s Castle', x: (ARENA.door + 3) * T, y: 55 * T } : sim.world.gems.find((x) => x.id === way);
      if (g && way && (save.gems.includes(g.id) || (way === 'castle' && sim.inArena()))) way = null;
      we.hidden = !way || !g || screen !== 'play';
      if (way && g) { const dx = g.x - p.x, dy = g.y - p.y + p.h / 2; (we.firstElementChild as HTMLElement).style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; we.querySelector('span')!.textContent = `${g.name} · ${Math.round(Math.hypot(dx, dy) / T)} steps`; }
      const be = $('.sf-boss'); be.hidden = !sim.boss.on || screen !== 'play'; if (sim.boss.on) { be.querySelector('b')!.textContent = `Mixo the ${sim.boss.art.name} · shape ${sim.boss.phase + 1} of 4`; (be.querySelector('i') as HTMLElement).style.width = `${Math.max(0, (sim.boss.hp / sim.boss.max) * 100)}%`; }
      const b = sim.biomeName();
      if (b && b !== place && screen === 'play') { place = b; const e = $('.sf-place'); e.textContent = b; e.hidden = false; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
      audio.setMood(screen === 'title' ? 'land' : sim.boss.on ? 'boss' : h ? 'danger' : p.wet ? 'sea' : p.y < 34 * T ? 'sky' : p.y > 66 * T ? 'cave' : 'land');
    }

    function flush() {
      const list = sim.fx.splice(0);
      for (const f of list) handle(f);
    }
    function handle(f: Fx) {
      switch (f.k) {
        case 'sound': audio.play(f.id); break;
        case 'toast': toast(f.text, f.icon, f.big); break;
        case 'save': store(); break;
        case 'gem': {
          const g = sim.world.gems.find((x) => x.id === f.id)!;
          toast(`<b>${g.name}!</b> ${save.gems.length === sim.world.gems.length ? 'You found every single gem!' : `That’s ${save.gems.length} of ${sim.world.gems.length}.`}`, '💎', true);
          friends.send('found', 'gem'); recordBest(GAME_ID, 'Gems found', save.gems.length); gameEvent('coin', 5);
          if (advanced()) offerCards('Pick a power card', CARDS, () => retune());
          break;
        }
        case 'star': { friends.send('found', 'star'); const a = animal(f.id); toast(`<b>${a.name} star!</b> New ability: ${a.a[1].icon} <b>${a.a[1].name}</b>${showTouch ? '' : ' <kbd>E</kbd>'}. ${a.a[1].note}`, '⭐', true); recordBest(GAME_ID, 'Animal stars', save.stars.length); gameEvent('score', 10); break; }
        case 'ko': gameEvent('ko'); break;
        case 'bossdown': gameEvent('win'); recordStat(GAME_ID, 'Mixo beaten'); setTimeout(() => { if (!stopped && screen === 'play') showWin(); }, 1700); break;
        case 'hunter': case 'shifted': case 'poofed': break;
        default: view.effect(f);
      }
    }

    // ---------- the clock ----------
    const STEP = 1 / 60;
    function loop(now: number) {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : STEP; last = now;
      if (screen === 'play' || screen === 'win') {
        clock += dt; acc += dt;
        if (Math.floor(clock * 2) !== Math.floor((clock - dt) * 2)) retune();
        while (acc >= STEP) { acc -= STEP; sim.step(STEP); }
        flush();
      } else if (screen === 'title') clock += dt;
      meetFriends();
      view.hints(screen === 'play');
      view.frame(screen === 'play' || screen === 'win' || screen === 'title' ? dt : 0.0001, clock);
      refresh();
    }
    const stopAim = aimAt(() => (screen === 'play' ? sim.hunters.filter((h) => h.out === 'no').map((h) => { const s = view.onScreen(h.x, h.y - h.h / 2), r = canvas.getBoundingClientRect(); return { x: s.x + r.left, y: s.y + r.top }; }) : []));
    let inner: (() => void) | null = null;
    function stop() {
      if (stopped) return;
      stopped = true; friends.close(); cancelAnimationFrame(raf); store(); stopAim(); audio.stop(); view.stop();
      removeEventListener('keydown', onDown); removeEventListener('keyup', onUp); removeEventListener('blur', onBlur);
      root.innerHTML = '';
    }
    if (import.meta.env.DEV || location.search.includes('shtest')) (window as unknown as { __sf: unknown }).__sf = { sim, view, start, shiftTo, save, T };
    showTitle();
    raf = requestAnimationFrame(loop);
    return () => { if (inner) inner(); else stop(); };
  },
};
export default game;

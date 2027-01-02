// Keyboard Escape ⚡: train on the treadmill, then run and jump over giant keyboard keys, past traps and boulders, to the
// ESC key. From Tim's handwritten page. The rules are in sim.ts, the course in world.ts, the 3D in render.ts and models.ts.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { onBoost, pile } from '../../hub/boosts';
import { getCharacter, onCharacterChange } from '../../hub/character';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { roundOver } from '../../hub/ocoins';
import { hasWebGL2, showNo3D } from '../../hub/webgl';
import { together } from '../../net/together';
import { makeAudio } from './audio';
import { Crew } from './bots';
import { Render, short, type Friend } from './render';
import { buy, clean, costOf, JUMP0, jumpHeight, LASER, mostOf, perBounce, needFor, perClick, RUN0, Sim, under, WALK, type Cause, type Many, type Ware } from './sim';
import { keyboardOf, PER } from './world';

const ID = 'keyboard-escape', SAVE = 'keyboard-escape-v1', MUTE = 'keyboard-escape-mute';
interface Seen { x: number; y: number; d: number; f: number; v: number; p: number; g: number }
const CARDS: Card[] = [
  { id: 'boots', icon: '👟', name: 'Fast laces', note: 'You run 8% faster.' }, { id: 'grip', icon: '🍯', name: 'Sticky soles', note: 'You stop 30% sooner.' }, { id: 'spring', icon: '🦘', name: 'Springs', note: 'You jump 6% harder.', max: 3 },
  { id: 'greed', icon: '🪙', name: 'Gold rush', note: '25% more gold.' }, { id: 'life', icon: '🫧', name: 'Bubble', note: 'Saves you from the next trap, right now.' },
];
const WHY: Record<Cause, [string, string]> = { lava: ['🔥 Hot hot hot!', 'You fell in the lava'], boulder: ['🪨 Squashed!', 'The boulder was faster. Train on the treadmill, or hold RUN'], crush: ['⌨️ Smashed!', 'Wait until the big keys go up'], spin: ['🌀 Bonk!', 'Jump over the spinning bar'], spike: ['📌 Ouch!', 'Go on the side where the spikes are down'] };

const game: GameModule = {
  mount(root, { onExit }) {
    if (!hasWebGL2()) return showNo3D(root, 'Keyboard Escape', onExit);
    root.innerHTML = `<div class="ke">
      <canvas></canvas><div class="ke-floats"></div>
      <div class="ke-hud" hidden>
        <div class="ke-stats"><b class="ke-speed"></b><small class="ke-jump"></small><small class="ke-sticky" hidden></small><span class="ke-caps"></span></div>
        <div class="ke-goal"></div><div class="ke-mirror" hidden></div>
        <div class="ke-room"><button data-a="shop">🛒 Shop</button><button data-a="speeds">🎚️ My speeds</button></div>
        <div class="ke-run" hidden><button data-a="less" aria-label="Slower">−</button><div class="ke-slots"></div><button data-a="more" aria-label="Faster">+</button></div>
        <div class="ke-acts for-touch"><button data-a="go"><i>🏃</i><span>RUN</span></button><button data-a="jump"><i>⬆️</i><span>JUMP</span></button></div>
      </div>
      <div class="ke-btns"><button data-a="home" title="Back to the training room" aria-label="Back to the training room" hidden>🏠</button><button data-a="mute" title="Sound" aria-label="Sound"></button><button data-a="exit" title="Back to games" aria-label="Back to games">✕</button></div>
      <div class="ke-stick" hidden><i></i></div>
      <div class="ke-title"><div><h1>KEYBOARD<br> ESCAPE ⚡</h1><p>Train. Run. Jump. Find the ESC key!</p></div><div><button class="ke-big" data-a="play">▶ Play</button><div class="ke-row"><button class="ke-big alt" data-a="how">How to play</button></div></div></div>
      <div class="ke-dim" hidden><div class="ke-card"></div></div>
    </div>`;
    const el = root.querySelector<HTMLElement>('.ke')!, $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const canvas = $<HTMLCanvasElement>('canvas'), floats = $('.ke-floats'), hud = $('.ke-hud'), title = $('.ke-title'), dim = $('.ke-dim'), card = $('.ke-card'), stick = $('.ke-stick'), speedEl = $('.ke-speed'), stickyEl = $('.ke-sticky'), jumpEl = $('.ke-jump'), capsEl = $('.ke-caps'), goal = $('.ke-goal'), mirror = $('.ke-mirror'), slotsEl = $('.ke-slots'), runEl = $('.ke-run'), room = $('.ke-room'), homeBtn = $('[data-a=home]'), goBtn = $('[data-a=go]'), jumpBtn = $('[data-a=jump]');
    let muted = localStorage.getItem(MUTE) === '1', playing = false, page: '' | 'how' | 'shop' | 'speeds' = '';
    const audio = makeAudio(() => muted);
    let old: unknown = null; try { old = JSON.parse(localStorage.getItem(SAVE) ?? 'null'); } catch { /* start fresh */ }
    const save = clean(old), sim = new Sim(save), gfx = new Render(canvas, getCharacter);
    const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* private mode */ } };
    gfx.onStep = () => audio.play('key');

    const friends = together<Seen>(root, { game: ID, format: (n) => (n ? `stage ${n}` : 'training'), mix: (a, b, f) => { if (Math.abs(a.d - b.d) > 70) return b; const o = { ...b }; for (const k of ['x', 'y', 'd'] as const) o[k] = a[k] + (b[k] - a[k]) * f; return o; } });
    // a friend who presses ESC shares a little gold with everybody
    friends.listen<number>('esc', (from, kb) => { const n = 20 * Math.max(1, Math.min(1000, Math.floor(Number(kb)) || 1)); save.caps += n; save.made += n; friends.say(`${from.name} pressed ESC! You get ${short(n)} gold`); audio.play('cap'); });
    // the 20 computer players: the host moves them, friends hear where they are
    const crew = new Crew(); let tellT = 0; const TELL = 0.2; friends.listen<unknown>('crew', (_, m) => { if (!friends.isHost) crew.hear(m, TELL); });
    onBoost('cash', () => { if (!playing) return false; const n = pile(120, save.made); save.caps += n; save.made += n; float(`+${short(n)} 🪙`, true); audio.play('buy'); });

    // ---------- words on the screen ----------
    function float(text: string, big = false, up = 2.2) {
      const p = gfx.screen(sim.x, sim.y + up, sim.d); if (!p || floats.childElementCount > 14) return;
      const s = document.createElement('span'); s.textContent = text; s.className = big ? 'big' : ''; s.style.left = `${p.x + (Math.random() - 0.5) * 80}px`; s.style.top = `${p.y}px`; s.addEventListener('animationend', () => s.remove()); floats.appendChild(s);
    }
    let sayT = 0;
    function say(text: string, sub = '', secs = 2) { el.querySelector('.ke-say')?.remove(); if (!playing) return; const s = document.createElement('div'); s.className = 'ke-say'; s.textContent = text; if (sub) { const m = document.createElement('small'); m.textContent = sub; s.append(m); } el.insertBefore(s, title); sayT = secs; }

    // ---------- pages ----------
    function open(p: typeof page) { page = p; dim.hidden = !p; release(); if (p) { paint(); card.scrollTop = 0; } }
    const head = (t: string) => `<button class="ke-x" data-a="close" aria-label="Close">✕</button><h2>${t}</h2>`;
    function ware(w: Ware, icon: string, name: string, note: string, have: string, many = false) {
      const one = (n: number, t: string) => { const c = costOf(save, w, n); return `<button data-buy="${w}" data-n="${n}" ${save.caps < c || n < 1 ? 'disabled' : ''}><b>${t}</b>🪙 ${short(c)}</button>`; }, most = many ? mostOf(save, w as Many) : 0;
      return `<div class="ke-ware"><i>${icon}</i><div><b>${name}</b><p>${note}</p>${have ? `<em>${have}</em>` : ''}</div><div class="ke-buy">${have === 'Yours!' ? '✅' : one(1, 'Buy') + (many && most >= 10 ? one(10, '×10') : '') + (many && most > 1 && most !== 10 ? one(most, `Max ×${short(most)}`) : '')}</div></div>`;
    }
    function paint() {
      if (page === 'how') card.innerHTML = `${head('How to play')}
        <p>⌨️ Go through the <b>START arch</b> and run over the giant keys. Every 10 stages there’s an <b>ESC key</b>. Press it with your feet to escape!</p>
        <p>📖 The <b>words on the ground</b> tell you what to do. <b>RUN</b> means a boulder is coming, and the farther you get, the faster it is.</p>
        <p>🪙 Every stage you finish gives <b>gold</b>. Higher stages give <b>more gold</b>!</p>
        <p>🏃 Walking is always 100. Running starts at 165. Buy the <b>treadmill</b> in the shop and stand on it to get faster. <b>Click</b> on it for a bonus!</p>
        <p>🤸 <b>Trampolines</b> bounce you up to the high keys. Press jump just before you land to go even <b>higher</b>.</p>
        <p>🦘 Bounce on the <b>trampoline in the training room</b> to train your jump. Press jump in time for more. Then <b>hold</b> jump to go all the way up, or tap it for a small jump.</p>
        <p>🎚️ Too fast to land? Pick one of your <b>4 speeds</b>. 🍯 <b>Sticky points</b> help you stop.</p>
        <p class="for-keys"><b>WASD or arrows</b> move. <b>Space</b> jumps. Hold <b>Shift, Q or E</b> to run. <b>1 to 4</b> pick a speed, <b>5</b> is MAX, <b>− and +</b> change it.</p>
        <p class="for-touch"><b>Drag</b> on the left to move. <b>🏃 RUN</b> turns running on and off, <b>⬆️ JUMP</b> jumps.</p><div class="ke-row"><button class="ke-big" data-a="close">OK</button></div>`;
      if (page === 'shop') card.innerHTML = `${head('Shop')}<p class="ke-have">🪙 <b>${short(save.caps)}</b> gold</p>${!save.has
        ? ware('mill', '🏃', 'Treadmill', 'Stand on it to get faster: 1 point of speed every second. Click for more!', '') + '<p>Treadmill upgrades come after you buy it. You get gold for every stage you finish, and higher stages give more.</p>'
        : ware('rate', '⚡', '+1 speed a second', 'As many as you want!', `Now ${short(save.rate)} a second`, true) + ware('click', '👆', '+25% per click', 'Each click on the treadmill gives more.', `Now ${short(perClick(save))} a click`, true) + ware('start', '🍯', 'Start sticky', 'The treadmill gives 0.1 sticky points a second too. They help you stop quickly.', save.start ? 'Yours!' : '')}${ware('bounce', '🦘', '+1 jump a bounce', 'Bounce on the trampoline in the training room to jump higher.', `Now ${short(perBounce(save, false))} a bounce`, true)}${ware('spring', '🤸', '+25% per timed jump', 'Press jump just before you land on the trampoline to get more.', `Now ${short(perBounce(save, true))} a timed jump`, true)}`;
      if (page === 'speeds') card.innerHTML = `${head('My speeds')}<p>Pick 4 speeds under your top speed (<b>${short(save.max)}</b>). Use them when you need to land on small keys.</p>${save.slots.map((v, i) => `<label class="ke-set"><b>${i + 1}</b><input type="range" min="0" max="1000" value="${Math.round(toBar(v))}" data-slot="${i}" aria-label="Speed ${i + 1}"><input type="number" inputmode="numeric" min="10" max="${Math.ceil(save.max) - 1}" value="${v}" data-slot="${i}" aria-label="Speed ${i + 1} in points"></label>`).join('')}<div class="ke-row"><button class="ke-big" data-a="close">Done</button></div>`;
    }
    // the bar is finer at the slow end, because top speeds get huge
    const LOW = 10, toBar = (v: number) => (Math.log(v / LOW) / Math.log((Math.ceil(save.max) - 1) / LOW)) * 1000, fromBar = (b: number) => LOW * ((Math.ceil(save.max) - 1) / LOW) ** (b / 1000);
    const onInput = (e: Event) => {
      const t = e.target as HTMLInputElement, i = Number(t.dataset.slot); if (!t.dataset.slot) return; const bar = t.type === 'range', n = bar ? fromBar(Number(t.value)) : Number(t.value); if (!bar && (!t.value || n < 10)) return;
      save.slots[i] = under(n, save.max); const other = t.parentElement!.querySelector<HTMLInputElement>(bar ? '[type=number]' : '[type=range]')!; other.value = String(bar ? save.slots[i] : Math.round(toBar(save.slots[i]))); if (!bar && e.type === 'change') t.value = String(save.slots[i]); slotsKey = '';
    };
    card.addEventListener('input', onInput); card.addEventListener('change', onInput);

    // ---------- playing ----------
    function play() { playing = true; title.hidden = true; hud.hidden = false; gfx.jump(); friends.playing(true); if (!save.made) say('Run through the arch!', 'Finish stages to get gold for a treadmill', 4); else say('Training room', save.has ? 'Stand on the treadmill, or go through the arch' : 'Get gold for a treadmill', 3); }
    function pick(i: number) { sim.slot = i; audio.play('tap'); slotsKey = ''; }
    function change(up: number) { if (sim.slot < 0) { say('That’s MAX', 'Pick speed 1, 2, 3 or 4 to change it', 1.5); return; } const v = save.slots[sim.slot]; save.slots[sim.slot] = under(up > 0 ? Math.max(v + 1, v * 1.08) : Math.min(v - 1, v / 1.08), save.max); audio.play('tap'); slotsKey = ''; }
    let lastNeed = 0;
    function react() {
      for (const e of sim.events.splice(0)) {
        if (e.k === 'jump') audio.play('jump');
        if (e.k === 'land') { audio.play('land'); if (sim.moving > 14) gfx.bump(0.12); }
        if (e.k === 'boing' && e.n) { float(`+${short(e.n)} 🦘`, e.timed, 1.2); gameEvent('score'); recordBest(ID, 'Highest jump (cm)', Math.round(jumpHeight(save.jump) * 100)); }
        if (e.k === 'boing') { audio.play('boing'); gfx.puff(sim.x, sim.y + 0.1, sim.d, '#ffe14a', 6, 4, 0.16); }
        if (e.k === 'cap') { audio.play('cap'); float(`+${short(e.n)}`); gfx.puff(sim.x, sim.y + 1, sim.d, '#ffd23f', 5, 4, 0.16); gameEvent('coin'); }
        if (e.k === 'stage') { audio.play('stage'); float(`Stage ${e.n} ✓  +${short(e.pay)} 🪙`, true); gameEvent('score'); recordStat(ID, 'Stages finished'); recordBest(ID, 'Farthest stage', e.n + 1); if (e.n % 5 === 0) offerCards('Checkpoint! Pick a card', CARDS, (id) => { if (id === 'life') sim.boost.lives++; }); }
        if (e.k === 'esc') { audio.play('esc'); gfx.bump(0.7); for (let i = 0; i < 4; i++) gfx.puff(sim.x + (i - 1.5) * 2, sim.y + 1, sim.d + i, ['#ff3d55', '#ffe14a', '#47c9ff', '#7df08a'][i], 16, 11, 0.4); say(`⚡ You escaped keyboard ${e.kb}!`, `+${short(e.pay)} gold. Keyboard ${e.kb + 1} is next, with faster boulders`, 4); recordStat(ID, 'Keyboards escaped'); gameEvent('win', 2); roundOver(true, Math.min(3, e.kb - 1)); friends.send('esc', e.kb); keep(); }
        if (e.k === 'out') { audio.play(e.by === 'lava' ? 'sizzle' : 'out'); gfx.bump(0.5); gfx.puff(e.x, Math.max(0, e.y + 0.6), e.d, e.by === 'lava' ? '#ffb02e' : '#ffffff', 22, 8, 0.3); const [a, b] = WHY[e.by]; say(a, e.by === 'boulder' && sim.in.run && sim.slot < 0 ? `Train up to about ${short(lastNeed)} speed to outrun it` : b, 2); }
        if (e.k === 'saved') { audio.play('saved'); gfx.puff(sim.x, 0.5, sim.d, '#9fe8ff', 14, 7, 0.25); }
        if (e.k === 'slam' && Math.abs(e.d - sim.d) < 22) { audio.play('slam'); if (Math.abs(e.d - sim.d) < 9) gfx.bump(0.16); }
        if (e.k === 'chase') { audio.play('chase'); lastNeed = needFor(sim.at, sim.boost.slow); say('🪨 RUN!', sim.in.run ? '' : 'Hold Shift, Q or E, or press 🏃', 1.4); }
        if (e.k === 'away') { audio.play('away'); say('You outran it!', '', 1.2); }
        if (e.k === 'start') { audio.play('start'); resetPerks(); sim.boost.lives = 0; say(`Keyboard ${e.kb}`, 'Run to the ESC key!', 1.8); recordStat(ID, 'Runs'); gfx.jump(); }
        if (e.k === 'home') { gfx.jump(); say('Training room', `${e.stages} ${e.stages === 1 ? 'stage' : 'stages'}, ${short(e.caps)} gold${!save.has && save.caps >= costOf(save, 'mill') ? '. You can buy the treadmill!' : ''}`, 3.5); if (e.stages >= 3 && !e.esc) roundOver(false); keep(); }
        if (e.k === 'mill') { if (e.on) { audio.play('land'); say('Training!', 'Click or tap for a bonus. Walk off when you’re done', 2.5); } keep(); }
        if (e.k === 'pad' && playing && !page && e.on) { audio.play('tap'); open(e.on); }
      }
    }

    const onClick = (e: Event) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (e.target === dim) { open(''); return; } if (!b) return;
      audio.unlock(); b.blur(); const a = b.dataset.a;
      if (b.dataset.buy) { if (buy(save, b.dataset.buy as Ware, Number(b.dataset.n))) { audio.play('buy'); if (b.dataset.buy === 'mill') { open(''); say('🏃 Your treadmill is ready!', 'Stand on it to get faster', 3.5); } else paint(); keep(); } else { audio.play('no'); paint(); } return; }
      if (b.dataset.pick) { pick(Number(b.dataset.pick)); return; }
      if (a !== 'mute' && a !== 'jump' && a !== 'go') audio.play('tap');
      if (a === 'play') play(); if (a === 'how' || a === 'shop' || a === 'speeds') open(a); if (a === 'close') { open(''); keep(); } if (a === 'home') sim.home(); if (a === 'less') change(-1); if (a === 'more') change(1); if (a === 'exit') onExit();
      if (a === 'mute') { muted = !muted; localStorage.setItem(MUTE, muted ? '1' : '0'); muteBtn(); audio.play('tap'); }
    };
    const muteBtn = () => { $('[data-a=mute]').textContent = muted ? '🔇' : '🔊'; }; muteBtn(); el.addEventListener('click', onClick);

    // ---------- controls ----------
    const keys = new Set<string>(), DIR: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }, RUN = ['ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE'];
    let drag: { id: number; x: number; y: number; dx: number; dy: number; at: number; far: boolean } | null = null, goOn = false;
    function release() { keys.clear(); sim.hold = false; drag = null; stick.hidden = true; }
    const train = () => { const n = sim.click(); if (n) { audio.play('click'); float(`+${short(n)}`, n >= 50, 2.4); gameEvent('score'); } return n > 0; };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.matches?.('input, textarea') || e.ctrlKey || e.metaKey) return;
      if (!playing) { if (!page && (e.code === 'Enter' || e.code === 'Space') && !e.repeat && !(e.target as HTMLElement).closest?.('button')) { e.preventDefault(); audio.unlock(); play(); } return; }
      if (page) return;
      if (DIR[e.code] || RUN.includes(e.code)) { keys.add(e.code); e.preventDefault(); audio.unlock(); }
      if (e.code === 'Space') { e.preventDefault(); audio.unlock(); if (!e.repeat) { sim.jump(); sim.hold = true; } }
      const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code); if (n && !e.repeat) pick(n[1] === '5' ? -1 : Number(n[1]) - 1);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') change(-1); if (e.code === 'Equal' || e.code === 'NumpadAdd') change(1);
    };
    const onUp = (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === 'Space') sim.hold = false; };
    const REACH = 46, knob = () => { (stick.firstElementChild as HTMLElement).style.transform = drag ? `translate(${drag.dx * REACH}px, ${drag.dy * REACH}px)` : ''; }, put = () => { if (!drag) return; const r = el.getBoundingClientRect(); stick.style.left = `${drag.x - r.left}px`; stick.style.top = `${drag.y - r.top}px`; };
    const onDown = (e: PointerEvent) => {
      audio.unlock(); if (!playing || page) return; if (train() && e.pointerType === 'mouse') return; if (drag || e.pointerType === 'mouse') return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, at: performance.now(), far: false }; try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ } put(); stick.hidden = false; knob();
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return; let x = (e.clientX - drag.x) / REACH, y = (e.clientY - drag.y) / REACH; const l = Math.hypot(x, y); if (!drag.far && l < 0.25) return; drag.far = true;
      if (l > 1.35) { drag.x += (x - (x / l) * 1.35) * REACH; drag.y += (y - (y / l) * 1.35) * REACH; put(); } if (l > 1) { x /= l; y /= l; } drag.dx = x; drag.dy = y; knob();
    };
    const onLift = (e: PointerEvent) => { if (drag?.id === e.pointerId) { drag = null; stick.hidden = true; } };
    const onJump = (e: PointerEvent) => { e.preventDefault(); audio.unlock(); if (page) return; sim.jump(); sim.hold = true; try { jumpBtn.setPointerCapture(e.pointerId); } catch { /* already gone */ } }, offJump = () => { sim.hold = false; }, onGo = (e: PointerEvent) => { e.preventDefault(); audio.unlock(); goOn = !goOn; goBtn.classList.toggle('on', goOn); audio.play('tap'); };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onUp); window.addEventListener('blur', release);
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onLift); canvas.addEventListener('pointercancel', onLift); jumpBtn.addEventListener('pointerdown', onJump); jumpBtn.addEventListener('pointerup', offJump); jumpBtn.addEventListener('pointercancel', offJump); goBtn.addEventListener('pointerdown', onGo);
    const noMenu = (e: Event) => e.preventDefault(); el.addEventListener('contextmenu', noMenu);
    const fit = () => gfx.resize(el.clientWidth || 1, el.clientHeight || 1), ro = new ResizeObserver(fit); ro.observe(el); fit();
    const offChar = onCharacterChange(() => gfx.dress()), onHide = () => { if (document.hidden) { release(); keep(); } }; document.addEventListener('visibilitychange', onHide);

    // ---------- every frame ----------
    let raf = 0, last = 0, hudT = 0, keepT = 0, slotsKey = '', signs = save.max;
    function frame(now: number) { raf = requestAnimationFrame(frame); const gap = last ? (now - last) / 1000 : 0; last = now; tick(gap); }
    function tick(gap: number, draw = true) {
      const dt = Math.min(0.1, gap), b = sim.boost;
      b.god = modOn('god'); b.magnet = modOn('magnet') ? 5 : 0; b.speed = (modOn('turbo') ? 1.4 : 1) * 1.08 ** perk('boots'); b.caps = (modOn('rich') ? 5 : 1) * (1 + 0.25 * perk('greed')); b.train = modOn('quick') ? 4 : 1; b.jump = (modOn('moon') ? 1.3 : 1) * 1.06 ** perk('spring'); b.grip = (modOn('grip') ? 6 : 1) * 1.3 ** perk('grip'); b.slow = (modOn('sleepy') ? 0.5 : 1) * (advanced() ? 1.2 : 1);
      let x = 0, d = 0; if (playing && !page) { for (const k of keys) { x += DIR[k]?.[0] ?? 0; d += DIR[k]?.[1] ?? 0; } if (drag) { x = drag.dx; d = -drag.dy; } } sim.in.x = x; sim.in.d = d; sim.in.run = playing && (goOn || RUN.some((k) => keys.has(k)) || sim.onMill);
      if (playing && !(page && friends.count < 2)) { for (let left = dt; left > 0.0001; left -= 1 / 60) sim.step(Math.min(left, 1 / 60)); crew.run(dt); }
      crew.walk(dt, sim.t); if (friends.isHost && friends.count > 1 && (tellT += dt) > TELL) { tellT = 0; friends.send('crew', crew.pack()); }
      react();
      if (!sim.inRun && save.max > signs * 1.15) { signs = save.max; gfx.refresh(); } // the boulder signs turn green when you're fast enough
      const p = sim.running ? (sim.onMill ? save.max : sim.points) : 0;
      friends.share({ x: +sim.x.toFixed(2), y: +sim.y.toFixed(2), d: +sim.d.toFixed(2), f: +sim.face.toFixed(2), v: +(sim.onMill ? 9 : sim.moving).toFixed(1), p: Math.round(p), g: sim.ground ? 1 : 0 });
      const seeIt = playing && !page && !!sim.boulder && !sim.boulder.fall; if (mirror.hidden === seeIt) { mirror.hidden = !seeIt; const q = mirror.getBoundingClientRect(), o = el.getBoundingClientRect(); gfx.mirror = seeIt ? [q.left - o.left + 4, q.top - o.top + 4, q.width - 8, q.height - 8] : null; }
      if (draw) { const list: Friend[] = []; for (const o of friends.others()) { const v = o.view; if (v && [v.x, v.y, v.d, v.f, v.v, v.p, v.g].every(Number.isFinite)) list.push({ id: o.id, name: o.name, color: o.color, char: o.char, ...v }); } for (const b of crew.seen(!friends.on || friends.isHost)) list.push({ ...b, color: '#ffffff', p: 0 }); gfx.draw(sim, dt, !playing, list); }
      const r = sim.boulder; audio.loops(playing && r && !r.fall ? Math.max(0, 1 - (sim.d - r.d) / 26) : 0, playing ? Math.min(1, sim.moving / 80) : 0);
      if (playing) showHud(dt); if (sayT > 0 && (sayT -= dt) <= 0) el.querySelector('.ke-say')?.remove();
      if ((keepT += dt) > 5) { keepT = 0; if (playing) keep(); }
    }
    function showHud(dt: number) {
      if ((hudT -= dt) > 0) return; hudT = 0.1;
      const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }, run = sim.inRun;
      set(speedEl, `⚡ ${short(save.max)}`); set(jumpEl, `🦘 ${short(save.jump)} jump`); stickyEl.hidden = !save.sticky; set(stickyEl, `🍯 ${save.sticky < 1000 ? save.sticky.toFixed(1) : short(save.sticky)} sticky`); set(capsEl, `🪙 ${short(save.caps)}`);
      room.hidden = run; runEl.hidden = !run; homeBtn.hidden = !run; friends.score(run ? sim.check : 0);
      const left = PER - ((sim.at - 1) % PER); set(goal, sim.y > 12 ? `☁️ ${short(Math.floor(sim.y))} m up!` : run ? `Keyboard ${keyboardOf(sim.at)} · Stage ${sim.at} · ${left === 1 ? 'ESC key ahead!' : `ESC in ${left}`}` : sim.onMill ? `+${short(save.rate * sim.boost.train)} a second · +${short(perClick(save) * sim.boost.train)} a click` : sim.onTramp ? `+${short(perBounce(save, false) * sim.boost.train)} a bounce · +${short(perBounce(save, true) * sim.boost.train)} if you jump in time` : !save.has ? `Treadmill: ${short(Math.min(save.caps, costOf(save, 'mill')))} of ${costOf(save, 'mill')} gold` : save.max < LASER ? `Farthest: stage ${save.best}` : 'Blue laser speed!');
      const key = `${save.slots.join()}|${sim.slot}|${short(save.max)}`; if (run && key !== slotsKey) { slotsKey = key; slotsEl.innerHTML = [...save.slots, save.max].map((v, i) => `<button data-pick="${i === 4 ? -1 : i}" class="${(i === 4 ? -1 : i) === sim.slot ? 'on' : ''}"><b>${i === 4 ? 'MAX' : i + 1}</b>${short(Math.floor(v))}</button>`).join(''); }
      if (page === 'shop' && sim.onMill) paint();
    }
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV || location.search.includes('ketest')) (window as unknown as { __ke: unknown }).__ke = { sim, gfx, play, friends, crew, tick, open, WALK, RUN0, JUMP0, hold() { cancelAnimationFrame(raf); } };

    return () => {
      cancelAnimationFrame(raf); keep(); if (sim.inRun && sim.paid % PER >= 3) roundOver(false);
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', onHide);
      ro.disconnect(); offChar(); friends.close(); audio.close(); gfx.dispose(); root.innerHTML = '';
    };
  },
};
export default game;

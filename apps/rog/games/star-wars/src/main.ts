import { realize } from '../../../shared/icons';
import './style.css';
import { drawHero, STAND } from './art';
import { isMuted, music, sfx, toggleMute, wake } from './audio';
import { clearInput, initInput, isTouch, readInput } from './input';
import { Renderer } from './render';
import { Battle, type GameEvent, type HeroId, LEVELS, NAME, TEAM } from './sim';

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

interface Info {
  can: string;
  attack: [icon: string, name: string];
  power: [icon: string, name: string];
}

const INFO: Record<HeroId, Info> = {
  roger: { can: 'Smash with a giant laser sword', attack: ['⚔️', 'Smash'], power: ['🍑', 'Butt slam'] },
  kasen: { can: 'Throw a spinning laser sword', attack: ['🌀', 'Throw'], power: ['🍑', 'Butt slam'] },
  derek: { can: 'Shoot from the sky', attack: ['🔫', 'Shoot'], power: ['🌟', 'Star rocket'] },
  hendrix: { can: 'Throw bombs', attack: ['💣', 'Bomb'], power: ['💥', 'Mega bomb'] },
};

const canvas = $<HTMLCanvasElement>('#game');
const screen = $('#screen');
let battle: Battle | null = null;
let renderer: Renderer | null = null;
let paused = false;
let endTimer = 0;
let shoutTimer = 0;

// ---- Which planet each side is up to ----

const saveKey = (id: HeroId): string => `star-wars-planet-${TEAM[id]}`;
const reached = (id: HeroId): number => Math.min(LEVELS.length - 1, Number(localStorage.getItem(saveKey(id))) || 0);

// ---- Screens ----

function show(html: string, cls = ''): void {
  screen.innerHTML = html;
  screen.className = `on ${cls}`;
}

function click(sel: string, fn: () => void): void {
  $(sel).addEventListener('click', () => {
    wake();
    sfx.pick();
    fn();
  });
}

function hideScreen(): void {
  screen.className = '';
  screen.innerHTML = '';
}

function playing(): boolean {
  return !!battle && !paused && !screen.classList.contains('on');
}

function setPlayUi(on: boolean): void {
  $('#hud').hidden = !on;
  $('#pads').hidden = !on;
  $('#keys').hidden = !on;
}

function pickScreen(): void {
  battle = null;
  renderer = null;
  paused = false;
  setPlayUi(false);
  music(false);
  const card = (id: HeroId): string => `
    <button class="hero ${TEAM[id]}" data-id="${id}">
      <canvas width="260" height="230"></canvas>
      <b>${NAME[id]}</b>
      <small>${INFO[id].can}</small>
    </button>`;
  show(
    `<div class="pick">
      <h1><span>STAR</span><span>WARS</span></h1>
      <h2>Who do you want to be?</h2>
      <div class="sides">
        <section class="bad"><h3>Bad guys</h3><p>Destroy the buildings!</p><div>${card('roger')}${card('kasen')}</div></section>
        <section class="good"><h3>Good guys</h3><p>Stop the bad guys!</p><div>${card('derek')}${card('hendrix')}</div></section>
      </div>
    </div>`,
    'stars',
  );
  screen.querySelectorAll<HTMLElement>('.hero').forEach((el) => {
    el.addEventListener('click', () => {
      wake();
      sfx.pick();
      planetScreen(el.dataset.id as HeroId);
    });
  });
}

function planetScreen(id: HeroId, level = reached(id)): void {
  const max = reached(id);
  const bad = TEAM[id] === 'bad';
  const info = INFO[id];
  const move = id === 'derek' ? 'Fly' : 'Run';
  const how = isTouch()
    ? `<li><b>Left thumb</b> ${move}</li><li><b>${info.attack[0]}</b> ${info.attack[1]}</li>
       ${id === 'derek' ? '' : '<li><b>⬆</b> Jump</li>'}<li><b>${info.power[0]}</b> ${info.power[1]}</li>`
    : `<li><kbd>←</kbd><kbd>→</kbd>${id === 'derek' ? '<kbd>↑</kbd><kbd>↓</kbd>' : ''} ${move}</li><li><kbd>Space</kbd> ${info.attack[1]}</li>
       ${id === 'derek' ? '' : '<li><kbd>↑</kbd> Jump</li>'}<li><kbd>E</kbd> ${info.power[1]}</li>`;
  show(
    `<div class="panel">
      <p class="over">Planet ${level + 1}</p>
      <h2>${LEVELS[level].name}</h2>
      <div class="planets">${LEVELS.map((l, i) => `<button class="planet p${l.look} ${i === level ? 'sel' : ''}" data-i="${i}" ${i > max ? 'disabled' : ''} aria-label="${l.name}">${i > max ? '🔒' : i + 1}</button>`).join('')}</div>
      <p class="job">${bad ? 'Destroy the city! Smash blocks to get the <em>butt slam</em> upgrade.' : 'Save the city! Knock out Roger and Kasen, and watch out for their <em>butt slam</em>.'}</p>
      <ul class="how">${how}</ul>
      <button class="big" id="go">Play as ${NAME[id]}</button>
      <button class="link" id="back">Pick someone else</button>
    </div>`,
    'stars',
  );
  screen.querySelectorAll<HTMLButtonElement>('.planet').forEach((el) => {
    el.addEventListener('click', () => {
      sfx.pick();
      planetScreen(id, Number(el.dataset.i));
    });
  });
  click('#go', () => start(id, level));
  click('#back', pickScreen);
  $('#go').focus({ preventScroll: true });
}

function start(id: HeroId, level: number): void {
  clearInput();
  hideScreen();
  paused = false;
  battle = new Battle(level, id);
  renderer = new Renderer(canvas, battle, isTouch);
  endTimer = 0;
  const info = INFO[id];
  $('#attack-icon').textContent = info.attack[0];
  $('#attack-name').textContent = info.attack[1];
  $('#power-icon').textContent = info.power[0];
  $('#power-name').textContent = info.power[1];
  $('#b-jump').hidden = id === 'derek';
  $('#me-name').textContent = NAME[id];
  $('#keys').innerHTML = `<kbd>←</kbd><kbd>→</kbd>${id === 'derek' ? '<kbd>↑</kbd><kbd>↓</kbd> fly' : ' run <kbd>↑</kbd> jump'} <kbd>Space</kbd> ${info.attack[1].toLowerCase()} <kbd>E</kbd> ${info.power[1].toLowerCase()}`;
  setPlayUi(true);
  music(true);
  shout(TEAM[id] === 'bad' ? 'Destroy the city!' : 'Save the city!', TEAM[id]);
}

function pause(): void {
  if (!playing()) return;
  paused = true;
  clearInput();
  show(
    `<div class="panel small">
      <h2>Paused</h2>
      <button class="big" id="resume">Keep playing</button>
      <button class="mid" id="sound">${isMuted() ? 'Turn sound on' : 'Turn sound off'}</button>
      <button class="link" id="quit">Pick someone else</button>
    </div>`,
  );
  click('#resume', resume);
  $('#sound').addEventListener('click', () => {
    wake();
    toggleMute();
    $('#sound').textContent = isMuted() ? 'Turn sound on' : 'Turn sound off';
  });
  click('#quit', pickScreen);
}

function resume(): void {
  hideScreen();
  paused = false;
}

function endScreen(b: Battle): void {
  const id = b.player;
  const won = b.winner === TEAM[id];
  const bad = TEAM[id] === 'bad';
  const last = b.levelIndex === LEVELS.length - 1;
  const next = b.levelIndex + 1;
  if (won && !last && next > reached(id)) localStorage.setItem(saveKey(id), String(next));
  setPlayUi(false);
  music(false);
  const title = won ? (last ? 'You won the Star Wars!' : 'You win!') : 'Oh no!';
  const text = won
    ? bad
      ? `${LEVELS[b.levelIndex].name} is flat as a pancake.`
      : `${LEVELS[b.levelIndex].name} is safe. Roger and Kasen ran away!`
    : bad
      ? 'Derek and Hendrix stopped you.'
      : 'Roger and Kasen destroyed the city.';
  show(
    `<div class="panel small">
      <canvas id="end-art" width="360" height="260" data-id="${id}"></canvas>
      <h2>${title}</h2>
      <p class="job">${text}</p>
      <button class="big" id="go">${won ? (last ? 'Play again' : `Next: ${LEVELS[next].name}`) : 'Try again'}</button>
      <button class="link" id="back">Pick someone else</button>
    </div>`,
    won ? 'won' : 'lost',
  );
  click('#go', () => start(id, won && !last ? next : b.levelIndex));
  click('#back', pickScreen);
}

function shout(text: string, cls: string): void {
  const el = $('#shout');
  el.textContent = text;
  el.className = '';
  void el.offsetWidth;
  el.className = `on ${cls}`;
  clearTimeout(shoutTimer);
  shoutTimer = window.setTimeout(() => (el.className = ''), 2300);
}

// ---- Battle events: sounds and big messages ----

function onEvent(b: Battle, e: GameEvent): void {
  if (e.type === 'end') {
    (e.winner === TEAM[b.player] ? sfx.win : sfx.lose)();
    shout(e.winner === 'bad' ? 'The city is destroyed!' : 'The city is saved!', e.winner);
    return;
  }
  if (e.type !== 'roof' && e.type !== 'spark') sfx[e.type]();
  // Clear the message so it doesn't cover the slam.
  if (e.type === 'boing' && e.hero === b.player) $('#shout').className = '';
  if (e.type === 'upgrade') {
    const mine = e.hero === b.player;
    const size = ['Butt slam', 'Bigger butt slam', 'Mega butt slam'][e.level - 1];
    if (mine) shout(`${size}! ${isTouch() ? 'Tap 🍑' : 'Press E'}`, 'up');
    else shout(`${NAME[e.hero]} got the ${size.toLowerCase()}!`, 'up');
  } else if (e.type === 'ko' && e.hero === b.player) shout('Hang on, you’re coming back!', TEAM[b.player]);
}

function updateHud(b: Battle): void {
  const me = b.me;
  $('#city-fill').style.width = `${b.cityHealth * 100}%`;
  $('#lives').textContent = String(Math.max(0, b.lives));
  $('#me-fill').style.width = `${(me.hp / me.maxHp) * 100}%`;
  const bad = me.team === 'bad';
  const cool = bad ? 7 : 6;
  const locked = bad && me.butt === 0;
  const ready = !locked && me.powerCd <= 0;
  const pad = $('#b-power');
  pad.classList.toggle('ready', ready);
  pad.classList.toggle('locked', locked);
  const from = me.butt === 0 ? 0 : [0, 14, 50][Math.min(2, me.butt)];
  const upgrade = me.butt >= 3 ? 1 : (me.smashed - from) / (b.upgradeAt(me) - from);
  const charge = 1 - Math.min(1, me.powerCd / cool);
  pad.style.setProperty('--fill', `${(locked ? upgrade : charge) * 100}%`);
  // Bad guys see how close the next upgrade is; good guys see their big weapon charge up.
  const name = INFO[me.id].power[1];
  $('#up-label').textContent = bad ? (me.butt >= 3 ? 'Mega butt' : me.butt ? 'Bigger butt' : name) : name;
  $('#up-fill').style.width = `${(bad ? upgrade : charge) * 100}%`;
  $('#up-bar').classList.toggle('ready', ready);
}

// ---- The loop ----

const STEP = 1 / 60;
let last = performance.now();
let bank = 0;

function drawPortraits(t: number): void {
  screen.querySelectorAll<HTMLCanvasElement>('canvas').forEach((cv) => {
    const id = (cv.dataset.id ?? cv.closest<HTMLElement>('.hero')?.dataset.id) as HeroId;
    const c = cv.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    const flying = id === 'derek';
    const ending = cv.id === 'end-art';
    c.translate(cv.width / 2 - (flying ? 0 : 14), flying ? cv.height * 0.56 + Math.sin(t * 2) * 8 : cv.height - 16);
    c.scale(1.75, 1.75);
    const won = screen.classList.contains('won');
    const hop = (t + (id === 'kasen' ? 1.3 : id === 'hendrix' ? 0.6 : 0)) % 2.6;
    drawHero(c, id, {
      ...STAND,
      t,
      dance: ending && won,
      dizzy: ending && !won,
      butt: ending && TEAM[id] === 'bad' ? 2 : 0,
      attack: !ending && hop < 0.35 ? hop / 0.35 : -1,
    });
  });
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (screen.classList.contains('on')) drawPortraits(now / 1000);
  const b = battle;
  if (!b || !renderer) return;
  if (!paused) {
    bank += dt;
    while (bank >= STEP) {
      bank -= STEP;
      if (playing()) b.me.input = readInput(b.player === 'derek');
      b.step(STEP);
      for (const e of b.events) {
        renderer.onEvent(e);
        onEvent(b, e);
      }
      b.events.length = 0;
    }
    if (!screen.classList.contains('on')) updateHud(b);
    if (b.winner && endTimer >= 0) {
      endTimer += dt;
      if (endTimer > 2.8) {
        endTimer = -1;
        endScreen(b);
      }
    }
  }
  renderer.draw(paused ? 0 : dt);
}

initInput(playing);
window.addEventListener('resize', () => renderer?.resize());
document.addEventListener('visibilitychange', () => document.hidden && pause());
document.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' && e.code !== 'KeyP') return;
  if (paused) resume();
  else pause();
});
$('#pause').addEventListener('click', () => {
  wake();
  pause();
});
pickScreen();
requestAnimationFrame(frame);

realize();

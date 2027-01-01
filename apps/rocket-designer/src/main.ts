import './style.css';
import { sfx, unlockAudio } from './audio';
import { closeCamera, fallbackFaces, makeVariants, openCamera, snap } from './face';
import qrcode from 'qrcode-generator';
import { crew, type Member } from './crew';
import { LANDS, landAt, startDragons } from './dragons';
import { cleanCode, MAX_PLAYERS } from './net';
import { FAR, chestCoins, startFlight } from './flight';
import { gameFinished, gameStarted } from './lab';
import {
  COLORS,
  PATTERNS,
  batteryShape,
  engineShape,
  padSvg,
  remoteSvg,
  rocketSvg,
  type Design,
  type Kind,
} from './rocket';
import { blend } from './flat';

// Rocket Designer: a game designed by a kid. You start on a green field with
// 10 R. Design a rocket (wings or not, name, color, power or engine, your face),
// print it on the 3D printer, buy an engine (5 R) or batteries (2 R) at the shop,
// put it on the launch pad, step back and press the remote. Big boom, lights,
// and 10 R. Then design another one, over and over.

type Stage = 'design' | 'print' | 'shop' | 'launch';

interface Save {
  coins: number;
  engines: number;
  batteries: number;
  launches: number;
  /** The next place to go on the field. */
  stage: Stage;
  /** The rocket being made (or last made, as a starting point for the next one). */
  design: Design;
  /** The planet you build and launch on. */
  base: string;
  /** Planets whose treasure chest you opened (you can build there). */
  unlocked: string[];
  /** The black hole has appeared (you landed on every planet in one flight). */
  blackHole: boolean;
  /** Upgrade levels, 0 to MAX_LEVEL. */
  speed: number;
  strength: number;
  life: number;
  boots: number;
  /** Dragon lands beaten. */
  wins: number;
  /** Star coins caught in space. */
  stars: number;
  /** Launches with batteries. */
  power: number;
  /** Places landed on, counting every time. */
  landings: number;
  /** The mission you're on (MISSIONS). */
  mission: number;
}

interface Theme {
  sky: [string, string];
  ground: [string, string];
  edge: string;
  stars?: boolean;
}

const THEMES: Record<string, Theme> = {
  Earth: { sky: ['#5db6ff', '#bfe6ff'], ground: ['#4cb84a', '#55c353'], edge: '#3a9a39' },
  'the Sun': { sky: ['#ff9d2e', '#ffe08a'], ground: ['#ffb02e', '#ffc246'], edge: '#e07a12' },
  Mercury: { sky: ['#0b0f26', '#2b2f45'], ground: ['#a39b90', '#b2aa9f'], edge: '#7d756b', stars: true },
  Venus: { sky: ['#e0a85a', '#f5d9a0'], ground: ['#d9a560', '#e2b06c'], edge: '#b07a3a' },
  'the Moon': { sky: ['#05070f', '#1b2033'], ground: ['#c9c9c9', '#d6d6d6'], edge: '#9a9a9a', stars: true },
  Mars: { sky: ['#e8a07a', '#f5cdb0'], ground: ['#c8562f', '#d4623a'], edge: '#9c3a1d' },
  Jupiter: { sky: ['#5a3a22', '#b08058'], ground: ['#d9ae80', '#e3bb8e'], edge: '#a87444' },
  Saturn: { sky: ['#1a1a33', '#5a5070'], ground: ['#e8d29a', '#efdba8'], edge: '#c0a060', stars: true },
  Uranus: { sky: ['#5fb6c4', '#c4f2f7'], ground: ['#8fdbe5', '#9fe3eb'], edge: '#5fb6c4' },
  Neptune: { sky: ['#14246a', '#3d64e0'], ground: ['#3a5fd6', '#4a6ee0'], edge: '#26409a' },
};

/** The far places: the sky and the ground take the planet's own colors. */
FAR.forEach((p, i) => {
  THEMES[p.name] = {
    sky: i < 7 ? ['#05070f', blend(p.dark, '#05070f', 0.45)] : [blend(p.dark, '#0a1030', 0.4), blend(p.color, '#ffffff', 0.45)],
    ground: [p.color, blend(p.color, '#ffffff', 0.15)],
    edge: p.dark,
    stars: i < 7,
  };
});

function applyTheme(): void {
  const t = THEMES[save.base] ?? THEMES.Earth;
  const b = document.body.style;
  b.setProperty('--sky1', t.sky[0]);
  b.setProperty('--sky2', t.sky[1]);
  b.setProperty('--g1', t.ground[0]);
  b.setProperty('--g2', t.ground[1]);
  b.setProperty('--edge', t.edge);
  document.body.classList.toggle('starry', !!t.stars);
}

const ENGINE_PRICE = 5;
const BATTERY_PRICE = 2;
const PRIZE = 10;
/** Beating the Dragon King. */
const bigPrize = (land: number) => 50 + land * 25;
const MAX_LEVEL = 8;
/** Cost of the next upgrade level. */
const UPGRADE_PRICES = [8, 15, 25, 40, 60, 85, 115, 150];

type Up = 'speed' | 'strength' | 'life' | 'boots';
const UPGRADES: { key: Up; icon: string; name: string; got: string }[] = [
  { key: 'speed', icon: '⚡', name: 'Faster rocket', got: 'Your rocket is faster! ⚡' },
  { key: 'strength', icon: '💪', name: 'Stronger pilot', got: 'Your pilot is stronger! 💪' },
  { key: 'life', icon: '❤️', name: 'More hearts', got: 'Two more hearts! ❤️' },
  { key: 'boots', icon: '👟', name: 'Space boots', got: 'Your pilot runs faster! 👟' },
];
const PRINT_SECONDS = 10;
const KEY = 'rocket-designer.v1';

const freshDesign = (): Design => ({
  wings: true,
  name: '',
  color: COLORS[0],
  pattern: 'plain',
  kind: 'engine',
  face: null,
});

function load(): Save {
  const fresh: Save = {
    coins: 10,
    engines: 0,
    batteries: 0,
    launches: 0,
    stage: 'design',
    design: freshDesign(),
    base: 'Earth',
    unlocked: ['Earth'],
    blackHole: false,
    speed: 0,
    strength: 0,
    life: 0,
    boots: 0,
    wins: 0,
    stars: 0,
    power: 0,
    landings: 0,
    mission: 0,
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh;
    const s = JSON.parse(raw) as Partial<Save>;
    return { ...fresh, ...s, design: { ...fresh.design, ...(s.design ?? {}) } };
  } catch {
    return fresh;
  }
}

const save = load();
function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // A full storage just means progress isn't kept.
  }
}

const app = document.querySelector<HTMLDivElement>('#app')!;
const coinsEl = document.querySelector<HTMLElement>('#coins')!;
const partsEl = document.querySelector<HTMLElement>('#parts')!;
const toastEl = document.querySelector<HTMLDivElement>('#toast')!;
const flashEl = document.querySelector<HTMLDivElement>('#flash')!;

interface Mission {
  text: string;
  pay: number;
  goal: number;
  have: () => number;
}
const far = () => save.unlocked.filter((n) => FAR.some((p) => p.name === n)).length;
const ups = () => save.speed + save.strength + save.life + save.boots;
/** One after the other, each pays coins. */
const MISSIONS: Mission[] = [
  { text: 'Launch your first rocket', pay: 5, goal: 1, have: () => save.launches },
  { text: 'Open a treasure chest on 3 planets', pay: 10, goal: 4, have: () => save.unlocked.length },
  { text: 'Catch 10 star coins in space', pay: 10, goal: 10, have: () => save.stars },
  { text: 'Buy an upgrade', pay: 10, goal: 1, have: ups },
  { text: 'Launch a power rocket', pay: 10, goal: 1, have: () => save.power },
  { text: 'Open every chest near the Sun', pay: 25, goal: 10, have: () => save.unlocked.length - far() },
  { text: 'Find the black hole', pay: 25, goal: 1, have: () => (save.blackHole ? 1 : 0) },
  { text: `Beat ${LANDS[0].name}`, pay: 30, goal: 1, have: () => save.wins },
  { text: 'Open the chests on Io and Europa', pay: 25, goal: 2, have: far },
  { text: 'Launch 10 rockets', pay: 30, goal: 10, have: () => save.launches },
  { text: 'Buy 6 upgrades', pay: 30, goal: 6, have: ups },
  { text: `Beat ${LANDS[1].name}`, pay: 40, goal: 2, have: () => save.wins },
  { text: 'Catch 50 star coins', pay: 40, goal: 50, have: () => save.stars },
  { text: `Beat ${LANDS[2].name}`, pay: 50, goal: 3, have: () => save.wins },
  { text: 'Open the chest on Pluto', pay: 50, goal: 1, have: () => (save.unlocked.includes('Pluto') ? 1 : 0) },
  { text: 'Launch 6 power rockets', pay: 40, goal: 6, have: () => save.power },
  { text: `Beat ${LANDS[3].name}`, pay: 60, goal: 4, have: () => save.wins },
  { text: 'Land 60 times', pay: 50, goal: 60, have: () => save.landings },
  { text: 'Buy 14 upgrades', pay: 60, goal: 14, have: ups },
  { text: `Beat ${LANDS[4].name}`, pay: 70, goal: 5, have: () => save.wins },
  { text: 'Launch 25 rockets', pay: 70, goal: 25, have: () => save.launches },
  { text: `Beat ${LANDS[5].name}`, pay: 80, goal: 6, have: () => save.wins },
  { text: 'Catch 150 star coins', pay: 80, goal: 150, have: () => save.stars },
  { text: `Beat ${LANDS[6].name}`, pay: 90, goal: 7, have: () => save.wins },
  { text: 'Find Planet Gold', pay: 100, goal: 1, have: () => (save.unlocked.includes('Planet Gold') ? 1 : 0) },
  { text: `Beat ${LANDS[7].name}`, pay: 150, goal: 8, have: () => save.wins },
];
/** After the list: always one more dragon land. */
const missionAt = (i: number): Mission =>
  MISSIONS[i] ?? { text: `Beat ${landAt(save.wins).name} again`, pay: 100, goal: LANDS.length + 1 + i - MISSIONS.length, have: () => save.wins };

/** Pays for a finished mission, one each time you come back to the field. */
function checkMission(): void {
  const m = missionAt(save.mission);
  if (m.have() < m.goal) return;
  save.mission++;
  save.coins += m.pay;
  persist();
  hud();
  sfx.ready();
  toast(`🎯 Mission done: ${m.text}! +${m.pay} R`);
}

const COIN = '<span class="r">R</span>';
const ENGINE_ICON = `<svg class="icon" viewBox="-22 -16 44 40">${engineShape()}</svg>`;
const BATTERY_ICON = `<svg class="icon" viewBox="-12 -19 24 38">${batteryShape()}</svg>`;

/** Whatever needs stopping when we leave the current screen (camera, timers). */
let cleanup: (() => void) | null = null;

function hud(): void {
  coinsEl.textContent = String(save.coins);
  partsEl.innerHTML = `${ENGINE_ICON}<b>${save.engines}</b>${BATTERY_ICON}<b>${save.batteries}</b>`;
}

let toastTimer = 0;
function toast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function show(html: string, cls: string): void {
  cleanup?.();
  cleanup = null;
  crew.setLook(save.design);
  crew.set({ where: 'field', strength: save.strength, ko: false });
  app.className = cls;
  app.innerHTML = html;
  applyTheme();
  hud();
}

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => [...app.querySelectorAll<T>(sel)];

function onTap(el: HTMLElement, fn: (e: Event) => void): void {
  el.addEventListener('click', (e) => {
    unlockAudio();
    fn(e);
  });
}

// ---------------------------------------------------------------- the field

const STATIONS: { stage: Stage; label: string; art: () => string }[] = [
  {
    stage: 'design',
    label: 'Design',
    art: () => `<svg viewBox="0 0 120 110"><rect x="10" y="10" width="100" height="72" rx="6" fill="#fff" stroke="#2c3038" stroke-width="4"/>
      <path d="M60 20 C70 30 72 44 72 54 L72 70 L48 70 L48 54 C48 44 50 30 60 20 Z" fill="none" stroke="#2f7fe0" stroke-width="3"/>
      <circle cx="60" cy="48" r="6" fill="none" stroke="#2f7fe0" stroke-width="3"/>
      <path d="M48 58 L38 72 M72 58 L82 72" stroke="#2f7fe0" stroke-width="3"/>
      <path d="M30 82 L22 106 M90 82 L98 106" stroke="#8a5a2b" stroke-width="6" stroke-linecap="round"/>
      <rect x="86" y="30" width="6" height="34" rx="2" fill="#f7c531" stroke="#2c3038" stroke-width="2" transform="rotate(25 89 47)"/></svg>`,
  },
  {
    stage: 'print',
    label: '3D printer',
    art: () => `<svg viewBox="0 0 120 110"><rect x="12" y="8" width="96" height="96" rx="8" fill="#e9edf2" stroke="#2c3038" stroke-width="4"/>
      <rect x="22" y="18" width="76" height="62" rx="4" fill="#bfe6ff" stroke="#2c3038" stroke-width="3"/>
      <rect x="22" y="30" width="76" height="6" fill="#7d8591"/><rect x="50" y="28" width="16" height="14" rx="2" fill="#f4802a" stroke="#2c3038" stroke-width="2"/>
      <path d="M58 42 L58 48" stroke="#2c3038" stroke-width="3"/><rect x="34" y="72" width="52" height="6" fill="#7d8591"/>
      <circle cx="94" cy="92" r="5" fill="#3fa34d"/><rect x="24" y="88" width="40" height="8" rx="3" fill="#2c3038"/></svg>`,
  },
  {
    stage: 'shop',
    label: 'Shop',
    art: () => `<svg viewBox="0 0 120 110"><rect x="16" y="40" width="88" height="64" fill="#ffe3b3" stroke="#2c3038" stroke-width="4"/>
      <path d="M8 40 L18 12 L102 12 L112 40 Z" fill="#fff" stroke="#2c3038" stroke-width="4" stroke-linejoin="round"/>
      <path d="M30 12 L26 40 M54 12 L52 40 M66 12 L68 40 M90 12 L94 40" stroke="#e63946" stroke-width="10"/>
      <path d="M8 40 L18 12 L102 12 L112 40 Z" fill="none" stroke="#2c3038" stroke-width="4" stroke-linejoin="round"/>
      <rect x="16" y="74" width="88" height="10" fill="#8a5a2b"/>
      <g transform="translate(44 64) scale(0.7)">${engineShape()}</g><g transform="translate(78 62) scale(0.6)">${batteryShape()}</g></svg>`,
  },
  {
    stage: 'launch',
    label: 'Launch pad',
    art: () => `<div class="mini-pad">${padSvg()}</div>`,
  },
];

const ORDER: Stage[] = ['design', 'print', 'shop', 'launch'];
const NOT_YET: Record<Stage, string> = {
  design: 'Design your rocket first!',
  print: 'Print your rocket first!',
  shop: 'Go to the shop first!',
  launch: 'Get your rocket ready first!',
};

function showField(): void {
  crew.land = save.wins;
  const html = STATIONS.map((s, i) => {
    const isNext = s.stage === save.stage;
    const done = ORDER.indexOf(s.stage) < ORDER.indexOf(save.stage);
    return `<button class="station s-${s.stage} ${isNext ? 'next' : ''} ${done ? 'done' : ''}" data-stage="${s.stage}">
      ${isNext ? '<span class="arrow">⬇</span>' : ''}
      <span class="art">${s.art()}</span>
      <span class="label"><i>${i + 1}</i>${s.label}${done ? ' ✓' : ''}</span>
    </button>`;
  }).join('');
  const carry =
    save.stage === 'design'
      ? ''
      : `<div class="carry">${rocketSvg(save.design)}</div>`;
  const where = save.base === 'Earth' ? '' : `You’re building on ${save.base}! `;
  const msg =
    save.launches === 0 && save.stage === 'design'
      ? 'You start on a green field with 10 R. Let’s make a rocket!'
      : where + {
          design: 'Make another rocket!',
          print: 'Now print it on the 3D printer.',
          shop: 'Go to the shop for an engine or batteries.',
          launch: 'Take it to the launch pad!',
        }[save.stage];
  show(
    `<div class="sky"><div class="sun"></div><div class="cloud c1"></div><div class="cloud c2"></div></div>
     <div class="grass"></div>
     <div class="bubble">${carry}<p>${msg.replace(' R', ' ' + COIN)}</p></div>
     <div class="stations">${html}</div>
     <div class="mission" id="mission"></div>`,
    'field',
  );
  checkMission();
  const mission = missionAt(save.mission);
  $('#mission').innerHTML = `<span>🎯 ${mission.text}</span><b>${Math.min(mission.have(), mission.goal)}/${mission.goal}</b><em>+${mission.pay} ${COIN}</em>`;
  $$('.station').forEach((b) =>
    onTap(b, () => {
      const st = b.dataset.stage as Stage;
      if (st !== save.stage) {
        sfx.sad();
        toast(ORDER.indexOf(st) < ORDER.indexOf(save.stage) ? 'You already did that one!' : NOT_YET[save.stage]);
        return;
      }
      sfx.tap();
      if (st === 'design') startDesign();
      else if (st === 'print') showPrint();
      else if (st === 'shop') showShop();
      else showLaunch();
    }),
  );
}

// ---------------------------------------------------------------- designing

let draft: Design = freshDesign();

function startDesign(): void {
  draft = { ...save.design, face: save.design.face };
  gameStarted();
  showWings();
}

function steps(n: number): string {
  return `<div class="steps">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
}

function showWings(): void {
  const card = (wings: boolean) => `<button class="choice ${draft.wings === wings ? 'picked' : ''}" data-w="${wings}">
      ${rocketSvg({ ...draft, wings, face: null, name: '', color: '#ffffff', pattern: 'plain' }, {}, 'sketch')}
      <span>${wings ? 'Wings' : 'No wings'}</span></button>`;
  show(
    `<div class="panel">${steps(1)}<h2>Design your rocket</h2><p>Do you want wings?</p>
       <div class="choices two">${card(true)}${card(false)}</div>
       <button class="go" id="enter">Enter ⏎</button>
       <button class="back" id="back">✕ Back to the field</button></div>`,
    'screen',
  );
  $$('.choice').forEach((b) =>
    onTap(b, () => {
      sfx.tap();
      draft.wings = b.dataset.w === 'true';
      $$('.choice').forEach((c) => c.classList.toggle('picked', c === b));
    }),
  );
  onTap($('#enter'), () => {
    sfx.click();
    showLook();
  });
  onTap($('#back'), showField);
}

function showLook(): void {
  show(
    `<div class="panel">${steps(2)}<h2>Name and color</h2>
       <div class="look">
         <div class="preview" id="preview"></div>
         <div class="opts">
           <label class="line">Name<input id="name" maxlength="12" autocomplete="off" placeholder="________" value=""/></label>
           <p class="sub">Color</p>
           <div class="swatches">${COLORS.map((c) => `<button class="sw ${c === draft.color ? 'picked' : ''}" data-c="${c}" style="--c:${c}" aria-label="color"></button>`).join('')}</div>
           <p class="sub">Type</p>
           <div class="patterns">${PATTERNS.map((p) => `<button class="pat ${p.id === draft.pattern ? 'picked' : ''}" data-p="${p.id}">${p.label}</button>`).join('')}</div>
         </div>
       </div>
       <button class="go" id="next">Next ▶</button>
       <button class="back" id="back">◀ Back</button></div>`,
    'screen',
  );
  const name = $<HTMLInputElement>('#name');
  name.value = draft.name;
  const redraw = () => ($('#preview').innerHTML = rocketSvg(draft));
  redraw();
  name.addEventListener('input', () => {
    draft.name = name.value;
    redraw();
  });
  $$('.sw').forEach((b) =>
    onTap(b, () => {
      sfx.tap();
      draft.color = b.dataset.c!;
      $$('.sw').forEach((c) => c.classList.toggle('picked', c === b));
      redraw();
    }),
  );
  $$('.pat').forEach((b) =>
    onTap(b, () => {
      sfx.tap();
      draft.pattern = b.dataset.p as Design['pattern'];
      $$('.pat').forEach((c) => c.classList.toggle('picked', c === b));
      redraw();
    }),
  );
  onTap($('#next'), () => {
    sfx.click();
    showKind();
  });
  onTap($('#back'), showWings);
}

function showKind(): void {
  const card = (k: Kind) => `<button class="choice ${draft.kind === k ? 'picked' : ''}" data-k="${k}">
      ${rocketSvg({ ...draft, kind: k }, { engineIn: true, batteries: 2 })}
      <span>${k === 'power' ? 'Power rocket' : 'Engine rocket'}</span>
      <small>${k === 'power' ? `Uses 2 batteries ${BATTERY_ICON}${BATTERY_ICON}` : `Uses 1 engine ${ENGINE_ICON}`}</small></button>`;
  show(
    `<div class="panel">${steps(3)}<h2>Power or engine?</h2><p>Do you want a power rocket or an engine rocket?</p>
       <div class="choices two">${card('power')}${card('engine')}</div>
       <button class="go" id="next">Next ▶</button>
       <button class="back" id="back">◀ Back</button></div>`,
    'screen',
  );
  $$('.choice').forEach((b) =>
    onTap(b, () => {
      sfx.tap();
      draft.kind = b.dataset.k as Kind;
      $$('.choice').forEach((c) => c.classList.toggle('picked', c === b));
    }),
  );
  onTap($('#next'), () => {
    sfx.click();
    showCamera();
  });
  onTap($('#back'), showLook);
}

function showCamera(): void {
  show(
    `<div class="panel">${steps(4)}<h2>Your face!</h2><p id="camMsg">Press the button to take a picture of your face.</p>
       <div class="cam"><video id="video" playsinline muted></video><div class="cam-ring"></div></div>
       <button class="go snap" id="snap" disabled>📸 Take picture</button>
       <button class="back" id="nocam">No camera? Pick a face</button>
       <button class="back" id="back">◀ Back</button></div>`,
    'screen',
  );
  const video = $<HTMLVideoElement>('#video');
  let stream: MediaStream | null = null;
  let gone = false;
  cleanup = () => {
    gone = true;
    closeCamera(stream);
  };
  void openCamera(video).then((s) => {
    if (gone) {
      closeCamera(s);
      return;
    }
    stream = s;
    if (s) {
      $<HTMLButtonElement>('#snap').disabled = false;
    } else {
      $('#camMsg').textContent = 'The camera isn’t working, so pick a face instead.';
      $('.cam').classList.add('off');
      $('#snap').hidden = true;
    }
  });
  onTap($('#snap'), () => {
    sfx.snap();
    flashEl.className = 'snap';
    void flashEl.offsetWidth;
    flashEl.className = 'snap go';
    const variants = makeVariants(snap(video));
    showFacePick(variants, true);
  });
  onTap($('#nocam'), () => showFacePick(fallbackFaces(), false));
  onTap($('#back'), showKind);
}

function showFacePick(faces: { name: string; url: string }[], fromCamera: boolean): void {
  let picked = -1;
  show(
    `<div class="panel">${steps(4)}<h2>Pick your favorite</h2><p>Click the one you like best.</p>
       <div class="faces">${faces.map((f, i) => `<button class="face" data-i="${i}"><img src="${f.url}" alt=""/><span>${f.name}</span></button>`).join('')}</div>
       <div class="preview small" id="preview"></div>
       <button class="go" id="done" disabled>Done ✓</button>
       <button class="back" id="again">${fromCamera ? '📸 Take it again' : '◀ Back'}</button></div>`,
    'screen',
  );
  const redraw = () => ($('#preview').innerHTML = rocketSvg({ ...draft, face: picked >= 0 ? faces[picked].url : null }));
  redraw();
  $$('.face').forEach((b) =>
    onTap(b, () => {
      sfx.tap();
      picked = Number(b.dataset.i);
      $$('.face').forEach((c) => c.classList.toggle('picked', c === b));
      $<HTMLButtonElement>('#done').disabled = false;
      redraw();
    }),
  );
  onTap($('#done'), () => {
    sfx.ready();
    draft.face = faces[picked].url;
    save.design = { ...draft };
    save.stage = 'print';
    persist();
    showField();
  });
  onTap($('#again'), showCamera);
}

// ---------------------------------------------------------------- printing

function showPrint(): void {
  show(
    `<div class="panel">
       <h2>3D printer</h2><p id="pmsg">Press Print to make your rocket.</p>
       <div class="printer">
         <div class="frame">
           <div class="head" id="head"><i></i></div>
           <div class="bed"></div>
           <div class="build" id="build">${rocketSvg(save.design)}</div>
         </div>
         <div class="screen-lcd" id="lcd">READY TO PRINT</div>
       </div>
       <button class="go" id="print">🖨️ Print</button>
       <button class="back" id="back">✕ Back to the field</button></div>`,
    'screen',
  );
  const build = $('#build');
  build.style.setProperty('--p', '0');
  let timer = 0;
  cleanup = () => clearInterval(timer);
  onTap($('#back'), showField);
  onTap($('#print'), () => {
    sfx.click();
    const btn = $<HTMLButtonElement>('#print');
    btn.disabled = true;
    $('#back').hidden = true;
    $('.printer').classList.add('printing');
    $('#pmsg').textContent = 'Printing…';
    const start = performance.now();
    timer = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / (PRINT_SECONDS * 1000));
      build.style.setProperty('--p', t.toFixed(3));
      $('#head').style.setProperty('--y', t.toFixed(3));
      const left = Math.ceil(PRINT_SECONDS * (1 - t));
      $('#lcd').textContent = t < 1 ? `PRINTING… ${left}` : 'READY!';
      if (Math.random() < 0.5) sfx.whir();
      if (t >= 1) {
        clearInterval(timer);
        sfx.ready();
        $('.printer').classList.remove('printing');
        $('.printer').classList.add('ready');
        $('#pmsg').innerHTML = '<b class="ready-text">Ready!</b>';
        save.stage = 'shop';
        persist();
        btn.textContent = 'Take it to the shop ▶';
        btn.disabled = false;
        btn.onclick = () => {
          sfx.tap();
          showField();
        };
      }
    }, 100);
  });
}

// ---------------------------------------------------------------- the shop

function needs(): { engines: number; batteries: number } {
  return save.design.kind === 'engine' ? { engines: 1, batteries: 0 } : { engines: 0, batteries: 2 };
}

function hasParts(): boolean {
  const n = needs();
  return save.engines >= n.engines && save.batteries >= n.batteries;
}

function showShop(): void {
  const n = needs();
  const needText =
    save.design.kind === 'engine' ? `Your rocket needs 1 engine ${ENGINE_ICON}` : `Your rocket needs 2 batteries ${BATTERY_ICON}${BATTERY_ICON}`;
  show(
    `<div class="panel shop">
       <h2>Shop</h2><p>${needText}</p>
       <div class="items">
         <div class="item"><svg viewBox="-24 -18 48 42">${engineShape()}</svg><b>Engine</b><span>${ENGINE_PRICE} ${COIN}</span>
           <button class="buy" data-buy="engine">Buy</button></div>
         <div class="item"><svg viewBox="-14 -20 28 40">${batteryShape()}</svg><b>Battery</b><span>${BATTERY_PRICE} ${COIN}</span>
           <button class="buy" data-buy="battery">Buy</button></div>
       </div>
       <h3>Upgrades</h3>
       <div class="items upgrades">
${UPGRADES.map(
  (u) => `<div class="item"><span class="big">${u.icon}</span><b>${u.name}</b><span class="lvl" data-lvl="${u.key}"></span>
           <button class="buy" data-up="${u.key}"></button></div>`,
).join('')}
       </div>
       <p class="hint">Hearts, boots and a strong pilot help in the dragon lands. A fast rocket gets you to the far planets.</p>
       <button class="grass-coins" id="grass" hidden>🍀 Look in the grass for coins</button>
       <button class="go" id="leave">Go to the launch pad ▶</button>
       <button class="back" id="back">✕ Back to the field</button></div>`,
    'screen',
  );
  const refresh = () => {
    hud();
    $$<HTMLButtonElement>('[data-buy]').forEach((b) => {
      const price = b.dataset.buy === 'engine' ? ENGINE_PRICE : BATTERY_PRICE;
      b.disabled = save.coins < price;
    });
    $$<HTMLButtonElement>('[data-up]').forEach((b) => {
      const key = b.dataset.up as Up;
      const lvl = save[key];
      $(`[data-lvl="${key}"]`).textContent = `Level ${lvl} of ${MAX_LEVEL}`;
      if (lvl >= MAX_LEVEL) {
        b.textContent = 'Max!';
        b.disabled = true;
      } else {
        b.innerHTML = `${UPGRADE_PRICES[lvl]} ${COIN}`;
        b.disabled = save.coins < UPGRADE_PRICES[lvl];
      }
    });
    const ok = hasParts();
    $<HTMLButtonElement>('#leave').disabled = !ok;
    // If you spent your coins on the wrong things, the grass has a few more.
    const cost =
      (save.engines < n.engines ? ENGINE_PRICE : 0) + Math.max(0, n.batteries - save.batteries) * BATTERY_PRICE;
    $('#grass').hidden = ok || save.coins >= cost;
  };
  refresh();
  $$<HTMLButtonElement>('[data-up]').forEach((b) =>
    onTap(b, () => {
      const key = b.dataset.up as Up;
      const lvl = save[key];
      if (lvl >= MAX_LEVEL || save.coins < UPGRADE_PRICES[lvl]) return;
      save.coins -= UPGRADE_PRICES[lvl];
      save[key]++;
      sfx.ready();
      toast(UPGRADES.find((u) => u.key === key)!.got);
      persist();
      refresh();
    }),
  );
  $$<HTMLButtonElement>('[data-buy]').forEach((b) =>
    onTap(b, () => {
      const engine = b.dataset.buy === 'engine';
      const price = engine ? ENGINE_PRICE : BATTERY_PRICE;
      if (save.coins < price) return;
      save.coins -= price;
      if (engine) save.engines++;
      else save.batteries++;
      sfx.coin();
      toast(engine ? 'You got an engine!' : 'You got a battery!');
      persist();
      refresh();
    }),
  );
  onTap($('#grass'), () => {
    save.coins += 5;
    sfx.coin();
    toast('You found 5 R in the grass!');
    persist();
    refresh();
  });
  onTap($('#leave'), () => {
    if (!hasParts()) return;
    sfx.tap();
    save.stage = 'launch';
    persist();
    showLaunch();
  });
  onTap($('#back'), showField);
}

// ---------------------------------------------------------------- launching

function showLaunch(): void {
  const d = save.design;
  const state = { engineIn: false, batteries: 0 };
  const ready = () => (d.kind === 'engine' ? state.engineIn : state.batteries >= 2);
  show(
    `<div class="sky"><div class="sun"></div><div class="cloud c1"></div><div class="cloud c2"></div><div class="stars"></div></div>
     <div class="grass"></div>
     <div class="world" id="world">
       <div class="on-pad"><div class="ship" id="ship"></div>${padSvg()}</div>
     </div>
     <p class="bubble" id="say"></p>
     <div class="tray" id="tray"></div>
     <button class="go step-back" id="stepBack" hidden>👣 Go back a little</button>
     <button class="remote" id="remote" hidden aria-label="Launch button">${remoteSvg()}</button>`,
    'launch',
  );
  const ship = $('#ship');
  const say = $('#say');
  const tray = $('#tray');
  const drawShip = (flame = false) => (ship.innerHTML = rocketSvg(d, { ...state, flame, glow: !ready() }));
  const drawTray = () => {
    if (ready()) {
      tray.innerHTML = '';
      say.textContent = 'All set! Now go back a little.';
      $('#stepBack').hidden = false;
      return;
    }
    if (d.kind === 'engine') {
      say.textContent = 'Put the engine in the hole!';
      tray.innerHTML = `<button class="part" id="part"><svg viewBox="-24 -18 48 42">${engineShape()}</svg><span>Engine</span></button>`;
    } else {
      say.textContent = `Put the batteries in! (${state.batteries} of 2)`;
      tray.innerHTML = `<button class="part" id="part"><svg viewBox="-14 -20 28 40">${batteryShape()}</svg><span>Battery</span></button>`;
    }
    onTap($('#part'), () => {
      sfx.plug();
      if (d.kind === 'engine') state.engineIn = true;
      else state.batteries++;
      drawShip();
      ship.classList.remove('thunk');
      void ship.offsetWidth;
      ship.classList.add('thunk');
      drawTray();
    });
  };
  drawShip();
  drawTray();

  onTap($('#stepBack'), () => {
    sfx.tap();
    $('#stepBack').hidden = true;
    $('#world').classList.add('far');
    say.textContent = 'Press the button on the remote!';
    window.setTimeout(() => ($('#remote').hidden = false), 600);
  });

  let launched = false;
  onTap($('#remote'), () => {
    if (launched || !ready()) return;
    launched = true;
    $('#remote').classList.add('pressed');
    sfx.beep();
    say.textContent = '3…';
    let n = 3;
    const count = window.setInterval(() => {
      n--;
      if (n > 0) {
        sfx.beep();
        say.textContent = `${n}…`;
        return;
      }
      clearInterval(count);
      liftOff();
    }, 600);
    cleanup = () => clearInterval(count);
  });

  function liftOff(): void {
    say.textContent = 'BOOM!';
    // The parts are used up now (not when they go in, so a reload never loses them).
    const n = needs();
    save.engines -= n.engines;
    save.batteries -= n.batteries;
    persist();
    hud();
    sfx.boom();
    drawShip(true);
    flashEl.className = 'boom';
    void flashEl.offsetWidth;
    flashEl.className = 'boom go';
    app.classList.add('shake', 'lifting');
    smoke();
    fireworks(4500);
    window.setTimeout(() => app.classList.remove('shake'), 900);
    window.setTimeout(() => app.classList.add('space'), 1200);
    window.setTimeout(reward, 3600);
  }

  function reward(): void {
    // A little more for every place you can build on.
    const prize = PRIZE + Math.floor(save.unlocked.length / 2);
    save.coins += prize;
    save.launches++;
    if (d.kind === 'power') save.power++;
    save.stage = 'design';
    persist();
    hud();
    sfx.coin();
    gameFinished('win', prize);
    const panel = document.createElement('div');
    panel.className = 'win';
    panel.innerHTML = `<div class="win-card"><h2>Blast off!</h2>
      <p class="prize">+${prize} ${COIN}</p>
      <p>${d.name.trim() ? `${escapeHtml(d.name.trim())} is` : 'Your rocket is'} flying! Now you steer it.</p>
      <button class="go" id="steer">Steer it! 🕹️</button></div>`;
    app.append(panel);
    onTap(panel.querySelector<HTMLElement>('#steer')!, () => {
      sfx.tap();
      showFlight();
    });
  }
}

function showFlight(): void {
  show('', 'flight');
  const unlocked = new Set(save.unlocked);
  cleanup = startFlight(app, save.design, {
    base: save.base,
    unlocked,
    onUnlock: (name) => {
      unlocked.add(name);
      if (!save.unlocked.includes(name)) save.unlocked.push(name);
      save.coins += chestCoins(name);
      persist();
      hud();
    },
    onBuildHere: (name) => {
      save.base = name;
      persist();
      toast(`Now you build rockets on ${name}!`);
      showField();
    },
    onExit: showField,
    blackHole: save.blackHole,
    speed: save.speed,
    wins: save.wins,
    land: landAt(save.wins).name,
    onStar: () => {
      save.coins++;
      save.stars++;
      persist();
      hud();
    },
    onLand: () => {
      save.landings++;
      persist();
    },
    onAllPlanets: () => {
      save.blackHole = true;
      persist();
    },
    onBlackHole: showDragons,
  });
}

function showDragons(): void {
  crew.land = save.wins;
  show('', 'flight dragons');
  cleanup = startDragons(app, save.design, {
    strength: save.strength,
    life: save.life,
    boots: save.boots,
    onExit: showField,
    onWin: () => {
      const beaten = landAt(crew.land);
      const prize = bigPrize(save.wins);
      const places = FAR.slice(save.wins * 2, save.wins * 2 + 2).map((p) => p.name);
      const last = save.wins === LANDS.length - 1;
      save.coins += prize;
      save.wins++;
      crew.land = save.wins;
      persist();
      show('', 'flight dragons');
      sfx.ready();
      sfx.coin();
      fireworks(8000);
      gameFinished('win', prize);
      const panel = document.createElement('div');
      panel.className = 'win';
      panel.innerHTML = `<div class="win-card"><h2>${last ? 'YOU BEAT THE GAME! 🏆' : `${beaten.name} is beaten! 🏆`}</h2>
        <p>${last ? 'You beat every dragon king in all eight lands! 🐉👑' : `You beat the ${beaten.king}! 👑 Land ${Math.min(save.wins, LANDS.length)} of ${LANDS.length}.`}</p>
        <p class="prize">+${prize} ${COIN}</p>
        ${places.length ? `<p>🪐 New places to find in space: <b>${places.join(' and ')}</b>!</p>` : ''}
        <p>Next the black hole goes to <b>${landAt(save.wins).name}</b>.</p>
        <button class="go" id="next">Next dragon land ▶</button>
        <button class="back" id="home">Fly home 🚀</button></div>`;
      app.append(panel);
      onTap(panel.querySelector<HTMLElement>('#next')!, () => {
        sfx.boom();
        showDragons();
      });
      onTap(panel.querySelector<HTMLElement>('#home')!, () => {
        sfx.tap();
        showField();
      });
    },
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function smoke(): void {
  const world = app.querySelector('.on-pad');
  if (!world) return;
  for (let i = 0; i < 18; i++) {
    const p = document.createElement('i');
    p.className = 'puff';
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 360}px`);
    p.style.setProperty('--dy', `${-Math.random() * 60}px`);
    p.style.setProperty('--s', `${0.6 + Math.random() * 1.2}`);
    p.style.animationDelay = `${Math.random() * 0.3}s`;
    world.append(p);
  }
}

// ---------------------------------------------------------------- lights (fireworks)

const fx = document.querySelector<HTMLCanvasElement>('#fx')!;
const g = fx.getContext('2d')!;
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
let sparks: Spark[] = [];
let fxUntil = 0;
let fxRunning = false;

function fireworks(ms: number): void {
  fxUntil = performance.now() + ms;
  if (!fxRunning) {
    fxRunning = true;
    requestAnimationFrame(tick);
  }
}

function burst(): void {
  const w = fx.width;
  const h = fx.height;
  const x = w * (0.15 + Math.random() * 0.7);
  const y = h * (0.1 + Math.random() * 0.4);
  const hue = Math.floor(Math.random() * 360);
  const n = 50;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const sp = (2 + Math.random() * 3) * devicePixelRatio;
    sparks.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 1,
      color: `hsl(${hue + Math.random() * 40},100%,${55 + Math.random() * 20}%)`,
    });
  }
  sfx.pop();
}

let lastBurst = 0;
function tick(now: number): void {
  const dpr = devicePixelRatio || 1;
  if (fx.width !== innerWidth * dpr || fx.height !== innerHeight * dpr) {
    fx.width = innerWidth * dpr;
    fx.height = innerHeight * dpr;
  }
  if (now < fxUntil && now - lastBurst > 320) {
    lastBurst = now;
    burst();
  }
  g.clearRect(0, 0, fx.width, fx.height);
  g.globalCompositeOperation = 'lighter';
  sparks = sparks.filter((s) => s.life > 0);
  for (const s of sparks) {
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.05 * dpr;
    s.vx *= 0.985;
    s.life -= 0.013;
    g.globalAlpha = Math.max(0, s.life);
    g.fillStyle = s.color;
    g.beginPath();
    g.arc(s.x, s.y, 2.6 * dpr, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  if (sparks.length || now < fxUntil) requestAnimationFrame(tick);
  else {
    fxRunning = false;
    g.clearRect(0, 0, fx.width, fx.height);
  }
}

// ---------------------------------------------------------------- playing together

const friendsBtn = document.querySelector<HTMLButtonElement>('#friends')!;
let crewPanel: HTMLDivElement | null = null;
let crewBusy = '';
let crewErr = '';

const WHERE_ICON: Record<Member['where'], string> = { field: '🏗️', sky: '☁️', space: '🌌', dragons: '🐉' };

function friendsPill(): void {
  friendsBtn.innerHTML = crew.mode === 'solo' ? '👥' : `👥<b>${crew.count}</b>`;
  friendsBtn.classList.toggle('on', crew.mode !== 'solo');
}

function joinUrl(): string {
  const url = new URL(location.href);
  const peer = new URLSearchParams(location.search).get('peer');
  url.search = `?join=${crew.code}${peer ? `&peer=${peer}` : ''}`;
  url.hash = '';
  return url.toString();
}

function drawCrew(): void {
  if (!crewPanel) return;
  const people = [{ ...crew.me, you: true }, ...[...crew.others.values()].map((o) => ({ ...o, you: false }))];
  const roster = `<ul class="roster">${people
    .map(
      (m) =>
        `<li><i style="background:${m.look.color}"></i>${m.look.name.trim() ? escapeHtml(m.look.name.trim()) + (m.you ? ' <small>(you)</small>' : '') : m.you ? 'You' : 'Friend'}<span>${WHERE_ICON[m.where]}</span></li>`,
    )
    .join('')}</ul>`;
  let body = '';
  if (crew.mode === 'solo') {
    body = `<p>Up to ${MAX_PLAYERS} players, each on their own phone or tablet. Everyone keeps their own rockets and coins. You fly in space together and fight the dragons as a team!</p>
      <button class="go" id="crewHost" ${crewBusy ? 'disabled' : ''}>${crewBusy === 'host' ? 'Making a code…' : '🏠 Host a game'}</button>
      <p class="or">or join a friend’s game</p>
      <div class="join-row"><input id="crewCode" placeholder="CODE" maxlength="12" autocomplete="off" autocapitalize="characters" />
        <button class="go" id="crewJoin" ${crewBusy ? 'disabled' : ''}>${crewBusy === 'join' ? 'Joining…' : 'Join'}</button></div>`;
  } else if (crew.mode === 'host') {
    const qr = qrcode(0, 'M');
    qr.addData(joinUrl());
    qr.make();
    body = `<p>Friends scan this, or type the code:</p>
      <div class="code">${crew.code}</div>
      <div class="qr">${qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>
      <h3>${crew.count}/${MAX_PLAYERS} players</h3>${roster}
      <button class="go no" id="crewLeave">Stop playing together</button>`;
  } else {
    body = `<p>You’re in game <b>${crew.code}</b>.</p>
      <h3>${crew.count}/${MAX_PLAYERS} players</h3>${roster}
      <button class="go no" id="crewLeave">Leave the game</button>`;
  }
  crewPanel.innerHTML = `<div class="ask-card crew-card"><h2>👥 Play with friends</h2>${body}
    ${crewErr ? `<p class="err">${escapeHtml(crewErr)}</p>` : ''}
    <button class="back" id="crewClose">✕ Close</button></div>`;
  const q = <T extends HTMLElement>(id: string) => crewPanel!.querySelector<T>(`#${id}`);
  q('crewClose')?.addEventListener('click', closeCrew);
  q('crewHost')?.addEventListener('click', () => {
    unlockAudio();
    sfx.tap();
    void startCrew('host');
  });
  const join = () => {
    const code = cleanCode(q<HTMLInputElement>('crewCode')?.value ?? '');
    if (!code) return;
    unlockAudio();
    sfx.tap();
    void startCrew('join', code);
  };
  q('crewJoin')?.addEventListener('click', join);
  q<HTMLInputElement>('crewCode')?.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') join();
  });
  q('crewLeave')?.addEventListener('click', () => {
    sfx.tap();
    crew.leave();
    toast('You’re playing solo now.');
  });
}

async function startCrew(how: 'host' | 'join', code = ''): Promise<void> {
  if (crewBusy) return;
  crewBusy = how;
  crewErr = '';
  drawCrew();
  try {
    if (how === 'host') await crew.host();
    else await crew.join(code);
    if (how === 'join') toast(`You joined game ${code}! 👋`);
  } catch (err) {
    crewErr = (err as Error).message || 'That didn’t work. Try again.';
  }
  crewBusy = '';
  drawCrew();
}

function openCrew(): void {
  if (!crewPanel) {
    crewPanel = document.createElement('div');
    crewPanel.className = 'ask crew';
    crewPanel.addEventListener('click', (e) => {
      if (e.target === crewPanel) closeCrew();
    });
    document.body.append(crewPanel);
  }
  crewErr = '';
  drawCrew();
}
function closeCrew(): void {
  sfx.tap();
  crewPanel?.remove();
  crewPanel = null;
}

friendsBtn.addEventListener('click', () => {
  unlockAudio();
  sfx.tap();
  openCrew();
});
crew.onChange(() => {
  friendsPill();
  drawCrew();
});
crew.onNote(toast);
friendsPill();

// A QR code or link with ?join=CODE joins that game right away.
{
  const params = new URLSearchParams(location.search);
  const code = cleanCode(params.get('join') ?? '');
  if (code) {
    params.delete('join');
    const rest = params.toString();
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : ''));
    crew.setLook(save.design);
    openCrew();
    void startCrew('join', code);
  }
}

// ---------------------------------------------------------------- start

showField();

if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __rd: { shop: showShop, dragons: showDragons, flight: showFlight } });

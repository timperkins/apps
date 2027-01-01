import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';
import { Sfx } from './audio';
import { CampScene } from './camp';
import { ARMOR, bossReward, GEM_EVERY, LOOT, LOOT_IDS, PLANETS, SHOP, SLOTS, type LootId, type Slot } from './data';
import { Hunt, type Ctx, type Mode } from './hunt';
import { Input } from './input';
import { gameFinished, gameStarted } from './lab';
import { Photos } from './photo';
import { Post } from './post';
import { bagValue, buy, fresh, load, nextItem, sell, store, unlocked } from './save';
import { jewelerLight, setGemLight } from './treasure';
import { el, ICON, Ui } from './ui';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const sfx = new Sfx();
const ui = new Ui(sfx);
const input = new Input(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const post = new Post(renderer);
const pm = new THREE.PMREMGenerator(renderer);
const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
setGemLight(pm.fromScene(jewelerLight(), 0.01).texture);

const ctx: Ctx = { input, sfx, ui, save: load(), env };
let mode: Mode;
let paused = true;
/** Menus over the camp keep it moving; a pause does not. */
let still = false;
let ratio = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.6 : 2);

function size() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  post.size(innerWidth, innerHeight, ratio);
  mode?.resize(innerWidth, innerHeight);
}
addEventListener('resize', size);
const photos = new Photos(renderer, env, size);

function use(m: Mode) {
  mode?.dispose();
  mode = m;
  m.resize(innerWidth, innerHeight);
}
function freeze() {
  input.enabled = false;
  input.reset();
  paused = true;
  sfx.hum(0);
}
const money = (n: number) => n.toLocaleString('en-US');

// ---------- camp ----------

let camp: CampScene;
async function toCamp(then: () => void) {
  await ui.fade(true);
  ui.hud(false);
  ui.cinema(false);
  ui.hush();
  freeze();
  camp = new CampScene(ctx);
  use(camp);
  still = false;
  paused = false;
  sfx.music('camp');
  then();
  await ui.fade(false);
}

function purse(): HTMLElement {
  const d = el('div', 'purse');
  d.append(el('i', 'coin'), el('b', '', money(ctx.save.coins)));
  d.setAttribute('aria-label', `${ctx.save.coins} coins`);
  return d;
}

async function title() {
  camp.look('title');
  const s = ctx.save;
  const pick = await ui.ask({
    title: 'Bounty Hunter', cls: 'title', keys: true,
    choices: s.story ? [{ id: 'go', label: 'Keep playing' }, { id: 'new', label: 'New game', cls: 'alt' }] : [{ id: 'go', label: 'Play' }],
  });
  if (pick === 'new') {
    const sure = await ui.ask({ title: 'Start over?', text: 'Your coins, armor and treasure will be gone.', choices: [{ id: 'no', label: 'No, keep them' }, { id: 'yes', label: 'Yes, start over', cls: 'red' }] });
    if (sure === 'no') return void title();
    ctx.save = fresh();
    store(ctx.save);
    camp.dress();
    camp.restock();
  }
  gameStarted();
  if (!ctx.save.story) {
    const skip = ui.panel('story');
    skip.append(ui.button('Skip', 'alt', () => camp.skip()));
    await camp.playStory();
    ctx.save.story = true;
    store(ctx.save);
    return board();
  }
  home();
}

/** The camp's front page: hunt, sell or shop. */
function home() {
  camp.look('home');
  const box = ui.panel('home');
  box.append(purse());
  const s = ctx.save;
  const row = el('div', 'doors');
  const door = (name: string, note: string, img: string, cls: string, go: () => void) => {
    const b = ui.button('', `door ${cls}`, go);
    const i = el('img') as HTMLImageElement;
    i.src = img;
    i.alt = '';
    b.append(i, el('b', '', name), el('span', '', note));
    row.append(b);
  };
  const next = PLANETS.findIndex((_, i) => unlocked(s, i) && !s.wins[i]);
  const target = PLANETS[next < 0 ? PLANETS.length - 1 : next];
  const worth = bagValue(s);
  const can = SLOTS.some((k) => (nextItem(s, k)?.price ?? Infinity) <= s.coins);
  door('Hunt', next < 0 ? 'Hunt any boss again' : `Catch ${target.boss.name}`, photos.boss(target.boss), worth ? '' : 'main', board);
  door('Sell', worth ? `Your treasure is worth ${money(worth)}` : 'Your bag is empty', photos.loot(s.bag.gem || !worth ? 'gem' : LOOT_IDS.find((k) => s.bag[k])!), worth ? 'main' : '', market);
  door('Shop', can ? 'You can buy something new!' : 'Armor, blasters and jetpacks', photos.item('armor', Math.min(s.gear.armor + 1, ARMOR.length - 1)), can && !worth ? 'main' : '', shop);
  box.append(row);
}

function head(box: HTMLElement, name: string) {
  const h = el('div', 'head');
  h.append(ui.button('Back', 'alt small', home), el('h2', '', name), purse());
  box.append(h);
}

function market() {
  camp.look('sell');
  const box = ui.panel('side');
  head(box, 'Sell');
  const s = ctx.save;
  const list = el('div', 'list');
  box.append(list);
  const done = (ids: LootId[]) => {
    const gem = ids.includes('gem') && s.bag.gem > 0;
    const got = ids.reduce((a, id) => a + sell(s, id), 0);
    store(s);
    for (let i = 0; i < Math.min(9, 2 + got / 60); i++) setTimeout(() => sfx.coin(i), i * 65);
    if (gem) sfx.gem();
    camp.paid(gem);
    camp.restock();
    market();
    ui.float(innerWidth / 2, innerHeight * 0.3, `+${money(got)}`, 'big coin');
  };
  const has = LOOT_IDS.filter((id) => s.bag[id]).reverse();
  for (const id of has) {
    const n = s.bag[id];
    const r = el('div', `item ${id}`);
    const i = el('img') as HTMLImageElement;
    i.src = photos.loot(id);
    i.alt = '';
    const t = el('div', 'what');
    t.append(el('b', '', `${n} ${n === 1 ? LOOT[id].name : LOOT[id].many}`), el('span', '', `${LOOT[id].price} coins each`));
    r.append(i, t, ui.button(`+${money(n * LOOT[id].price)}`, 'gold small', () => done([id])));
    list.append(r);
  }
  if (!has.length) {
    list.append(el('p', '', `Nothing to sell yet. Bad guys drop treasure when you beat them, and every ${GEM_EVERY}th one drops a special gem worth ${LOOT.gem.price} coins.`));
    box.append(ui.button('Go hunting', '', board));
  } else if (has.length > 1) box.append(ui.button(`Sell all for ${money(bagValue(s))}`, 'gold', () => done(has)));
  else box.append(ui.button('Go to the shop', 'alt', shop));
}

const KIND: Record<Slot, string> = { gun: 'Blaster', armor: 'Armor', pack: 'Jetpack', rocket: 'Rockets' };
function shop() {
  camp.look('shop');
  const box = ui.panel('side');
  head(box, 'Shop');
  const s = ctx.save;
  const list = el('div', 'list');
  box.append(list);
  for (const slot of SLOTS) {
    const it = nextItem(s, slot);
    const r = el('div', 'item');
    const i = el('img') as HTMLImageElement;
    const n = Math.min(s.gear[slot] + 1, SHOP[slot].length - 1);
    i.src = photos.item(slot, n);
    i.alt = '';
    const t = el('div', 'what');
    r.append(i, t);
    if (!it) {
      t.append(el('b', '', SHOP[slot][n].name), el('span', '', `You have the best ${KIND[slot].toLowerCase()}`));
      r.classList.add('best');
    } else {
      t.append(el('b', '', it.name), el('span', '', 'hearts' in it ? `${it.hearts} hearts` : it.text));
      const b = ui.button(money(it.price), 'gold small', () => {
        if (!buy(s, slot)) return;
        store(s);
        sfx.fanfare();
        camp.dress(true);
        shop();
      });
      b.disabled = s.coins < it.price;
      if (b.disabled) b.append(el('small', '', `${money(it.price - s.coins)} more`));
      r.append(b);
    }
    list.append(r);
  }
}

/** Wanted posters, one for each planet. */
function board() {
  camp.look('map');
  const box = ui.panel('board');
  head(box, 'Wanted');
  const s = ctx.save;
  const row = el('div', 'posters');
  box.append(row);
  let now: HTMLElement | undefined;
  PLANETS.forEach((p, i) => {
    const open = unlocked(s, i);
    const star = s.wins[i];
    const b = ui.button('', `poster ${open ? '' : 'locked'} ${star ? 'caught' : ''}`, () => void hunt(i));
    (b as HTMLButtonElement).disabled = !open;
    const pic = el('div', 'pic');
    const img = el('img') as HTMLImageElement;
    img.src = photos.boss(p.boss);
    img.alt = '';
    pic.append(img);
    if (!open) pic.insertAdjacentHTML('beforeend', ICON.lock);
    b.append(el('em', '', star ? 'Caught' : 'Wanted'), pic, el('b', '', p.second?.body === 'zak' ? 'Zik and Zak' : p.boss.name), el('span', '', p.name));
    const pay = el('strong', '', money(bossReward(i, star)));
    pay.prepend(el('i', 'coin'));
    b.append(pay);
    if (star) {
      const st = el('div', 'stars');
      st.innerHTML = ICON.star.repeat(Math.min(5, star));
      st.setAttribute('aria-label', `Caught ${star} times`);
      b.append(st);
    }
    row.append(b);
    if (open && !star) now = b;
  });
  now?.classList.add('next');
  now?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

// ---------- hunting ----------

async function hunt(i: number) {
  ui.close();
  await ui.fade(true);
  freeze();
  const h = new Hunt(ctx, i, ctx.save.wins[i]);
  h.onDone = () => void caught(h);
  h.onDead = async () => {
    freeze();
    still = true;
    const b = h.foes.find((f) => f.boss && f.state !== 'dead');
    const pick = await ui.ask({
      title: 'Knocked down!',
      text: b ? `Get back up! ${b.boss!.name} is still hurt. Fly over the rings and roll out of the red circles.` : 'Get back up! Keep moving, and roll when they shoot.',
      choices: [{ id: 'up', label: 'Get up' }, { id: 'camp', label: 'Back to camp', cls: 'alt' }],
    });
    if (pick === 'camp') return void toCamp(home);
    h.revive();
    play();
  };
  use(h);
  play();
  h.start();
  await ui.fade(false);
}
function play() {
  input.reset();
  input.enabled = true;
  paused = still = false;
  ui.hud(true);
}

async function caught(h: Hunt) {
  const s = ctx.save;
  const first = !s.wins[h.index];
  s.wins[h.index]++;
  store(s);
  gameFinished('win', h.index + 1);
  const last = h.index === PLANETS.length - 1;
  freeze();
  still = true;
  const got = el('div', 'haul');
  const cell = (img: string | null, text: string) => {
    const d = el('div');
    if (img) {
      const i = el('img') as HTMLImageElement;
      i.src = img;
      i.alt = '';
      d.append(i);
    } else d.append(el('i', 'coin'));
    d.append(el('b', '', text));
    got.append(d);
  };
  cell(null, `+${money(h.earned)}`);
  for (const id of [...LOOT_IDS].reverse()) if (h.found[id]) cell(photos.loot(id), `x${h.found[id]}`);
  await ui.ask({
    title: last && first ? 'You saved Pip!' : `You caught ${PLANETS[h.index].second?.body === 'zak' ? 'Zik and Zak' : PLANETS[h.index].boss.name}!`,
    text: last && first ? 'Big Glub is beaten. You are the greatest bounty hunter in the galaxy. Every boss is ready for a tougher rematch, for more treasure.' : first ? `Next one: ${PLANETS[h.index + 1]?.boss.name ?? ''}. First, sell your treasure!` : 'The next fight here will be tougher, with more treasure.',
    body: got,
    choices: [{ id: 'go', label: 'Back to camp' }],
  });
  void toCamp(() => {
    home();
    if (last && first) ui.say('Pip', 'Home at last! Thank you!', 5);
  });
}

const pauseBtn = document.querySelector<HTMLButtonElement>('#pause')!;
async function pause() {
  if (paused || !input.enabled || !(mode instanceof Hunt)) return;
  freeze();
  still = true;
  pauseBtn.blur();
  const pick = await ui.ask({ title: 'Paused', keys: true, choices: [{ id: 'go', label: 'Keep playing' }, { id: 'camp', label: 'Back to camp', cls: 'alt' }] });
  if (pick === 'camp') return void toCamp(home);
  input.enabled = true;
  paused = still = false;
}
pauseBtn.addEventListener('click', () => void pause());
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') void pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void pause();
});

const muteBtn = document.querySelector<HTMLButtonElement>('#mute')!;
const showMute = () => (muteBtn.innerHTML = sfx.muted ? ICON.mute : ICON.sound);
showMute();
muteBtn.addEventListener('click', () => {
  sfx.setMuted(!sfx.muted);
  showMute();
  muteBtn.blur();
});
addEventListener('pointerdown', () => sfx.unlock());
addEventListener('keydown', () => sfx.unlock());

// ---------- loop ----------

function draw() {
  post.mood(...mode.mood);
  post.render(mode.scene, mode.camera);
}

let last = 0;
let slow = 0;
function step(dt: number) {
  if (!paused && !still) mode.update(dt);
  input.endFrame();
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  step(Math.min(0.05, raw));
  draw();
  // on a slow phone, draw fewer pixels, then skip the glow
  slow = raw > 0.028 && raw < 0.3 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > 70 && (ratio > 1 || post.on)) {
    if (ratio > 1) ratio = Math.max(1, ratio - 0.35);
    else post.on = false;
    slow = 0;
    size();
  }
}

camp = new CampScene(ctx);
use(camp);
size();
paused = false;
sfx.music('camp');
void title();
if (import.meta.env.DEV && location.search.includes('step')) {
  // play-testing: the test script moves time itself
  Object.assign(window, { game: { ctx, step, input, store, hunt, home, market, shop, board, toCamp, get mode() { return mode; }, get paused() { return paused || still; }, renderer, draw } });
} else requestAnimationFrame(frame);

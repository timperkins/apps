import './style.css';
import { pizzaPicture } from './art';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import {
  CITIES, Kitchen, RECIPES, RUSH_SECONDS, TOPPINGS, UPGRADES, VEHICLES, load, money, newSave, recipe, store,
  type Event, type Order, type Topping,
} from './game';
import { gameFinished, gameStarted } from './lab';
import { cleanCode, joinRoom, openRoom, type Link, type Room } from './net';
import { realize, surfaces } from '../../../shared/icons';

surfaces({ wood: ['wood', '#a87646'], dark: ['wood', '#5a3420'], marble: ['snow', '#e9e4da'], brick: ['brick', '#a65a42'], steel: ['metal', '#c9ced1'], paper: ['snow', '#f6efdf'], road: ['asphalt'] });

const kitchen = new Kitchen(load());

const NAME_KEY = 'pizza-rush:name';
function savedName(): string {
  try {
    const n = localStorage.getItem(NAME_KEY);
    if (n) return n;
  } catch {
    // no storage
  }
  const words = ['Cheesy', 'Speedy', 'Saucy', 'Happy', 'Mega', 'Tasty', 'Super', 'Hot'];
  return `${words[Math.floor(Math.random() * words.length)]} Pizza`;
}
let myName = savedName();
function setName(n: string) {
  myName = n.trim().slice(0, 20) || myName;
  $('#shop-name').textContent = myName;
  try {
    localStorage.setItem(NAME_KEY, myName);
  } catch {
    // fine
  }
}

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
document.querySelector('#app')!.innerHTML = `
  <header class="bar">
    <a class="sq home" href="../" aria-label="Back to ROG games">🏠</a>
    <div class="count">
      <button class="shop-name" id="shop-name" type="button" aria-label="Rename your shop"></button>
      <div><b id="money">$0</b></div>
      <small id="shop-size"></small>
    </div>
    <button class="sq rush-btn" id="rush-btn" type="button" aria-label="Start a Pizza Rush">⏱️</button>
    <button class="sq up-btn" id="up-btn" type="button" aria-label="Upgrades">🛒<span class="dot" hidden></span></button>
    <button class="sq friends-btn" type="button" aria-label="Play with friends">👥<span id="friend-count"></span></button>
  </header>
  <div class="rush-bar" id="rush-bar" hidden></div>
  <div class="quest" id="quest"></div>
  <section class="board" id="board" hidden></section>
  <main class="kitchen">
    <section class="orders-wrap">
      <div class="orders" id="orders"></div>
    </section>
    <section class="make">
      <div class="table-pizza" id="table-pizza"></div>
      <div class="make-side">
        <p class="guide" id="guide"></p>
        <div class="toppings" id="toppings"></div>
        <div class="actions">
          <button class="trash" id="trash" type="button" aria-label="Start over">🗑️</button>
          <button class="primary bake" id="bake" type="button">🔥 Bake</button>
        </div>
      </div>
    </section>
    <section class="ovens-wrap">
      <div class="ovens" id="ovens"></div>
    </section>
    <section class="road-wrap">
      <h2>Deliveries <small id="road-info"></small></h2>
      <div class="road" id="road"><span class="house start">🍕</span><span class="house end" id="town">🏘️</span></div>
    </section>
  </main>
  <div class="toasts" id="toasts"></div>`;

function toast(text: string) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  $('#toasts').append(el);
  while ($('#toasts').children.length > 3) $('#toasts').firstElementChild!.remove();
  setTimeout(() => el.remove(), 3200);
}

function popAt(el: Element, text: string, cls = '') {
  const r = el.getBoundingClientRect();
  const p = document.createElement('div');
  p.className = `pop ${cls}`;
  p.textContent = text;
  p.style.left = `${r.left + r.width / 2}px`;
  p.style.top = `${r.top + r.height / 2}px`;
  document.body.append(p);
  setTimeout(() => p.remove(), 1000);
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
let selected: number | null = null;

function pickSelected() {
  const sel = kitchen.orders.find((o) => o.id === selected);
  if (!sel || sel.state !== 'waiting') selected = kitchen.orders.find((o) => o.state === 'waiting')?.id ?? null;
}

const STATE_LABEL: Record<Order['state'], string> = { waiting: '', oven: '🔥 Baking', box: '📦 Boxed', road: '🛵 On the way' };

let ordersKey = '';
function renderOrders() {
  pickSelected();
  const box = $('#orders');
  const key = kitchen.orders.map((o) => `${o.id}${o.state}`).join() + `|${selected}`;
  if (key !== ordersKey) {
    ordersKey = key;
    if (!kitchen.orders.length) {
      box.innerHTML = `<p class="empty">Waiting for hungry customers…</p>`;
    } else {
      box.innerHTML = kitchen.orders
        .map((o) => {
          const r = recipe(o.recipe);
          return `<button type="button" class="ticket ${o.state} ${o.critic ? 'critic' : ''} ${o.id === selected ? 'sel' : ''}" data-id="${o.id}">
            <span class="who"><span class="face">${o.face}</span><span class="nm">${o.critic ? '⭐ Food critic' : esc(o.name)}</span><span class="kind">${o.delivery ? '📞' : '🚶'}</span></span>
            <span class="mini">${pizzaPicture(r.toppings)}</span>
            <span class="rname">${esc(r.name)}</span>
            <span class="pay">${money(kitchen.priceOf(o))}</span>
            ${o.state === 'waiting' ? `<span class="patience"><i></i></span>` : `<span class="status">${STATE_LABEL[o.state]}</span>`}
          </button>`;
        })
        .join('');
    }
  }
  for (const o of kitchen.orders) {
    if (o.state !== 'waiting') continue;
    const bar = box.querySelector<HTMLElement>(`[data-id="${o.id}"] .patience i`);
    if (!bar) continue;
    const f = Math.max(0, o.patience / o.maxPatience);
    bar.style.width = `${f * 100}%`;
    bar.style.background = f > 0.5 ? '#3fb27f' : f > 0.25 ? '#f2b233' : '#e0493a';
  }
}

$('#orders').addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('.ticket');
  if (!t) return;
  const o = kitchen.orders.find((x) => x.id === Number(t.dataset.id));
  if (o?.state === 'waiting') {
    selected = o.id;
    renderAll();
  }
});

// ---------------------------------------------------------------------------
// Make table
// ---------------------------------------------------------------------------
let toppingsKey = '';
function renderToppings() {
  const have = kitchen.toppings();
  const key = have.join();
  const box = $('#toppings');
  if (key !== toppingsKey) {
    toppingsKey = key;
    box.innerHTML = have
      .map((id) => {
        const t = TOPPINGS.find((x) => x.id === id)!;
        return `<button type="button" class="top" data-t="${t.id}" title="${t.name}" aria-label="${t.name}"><span>${t.icon}</span></button>`;
      })
      .join('');
  }
  const want = new Set(selectedOrder() ? recipe(selectedOrder()!.recipe).toppings : []);
  box.querySelectorAll<HTMLButtonElement>('.top').forEach((b) => {
    const t = b.dataset.t as Topping;
    const on = kitchen.table.includes(t);
    b.classList.toggle('on', on);
    b.classList.toggle('want', !on && want.has(t));
    b.classList.toggle('wrong', on && want.size > 0 && !want.has(t));
  });
}

const selectedOrder = () => kitchen.orders.find((o) => o.id === selected && o.state === 'waiting') ?? null;

let tableKey = 'none yet';
function renderTable() {
  const key = kitchen.table.join();
  if (key !== tableKey) {
    tableKey = key;
    $('#table-pizza').innerHTML = pizzaPicture(kitchen.table, { bake: 0 });
  }
  renderToppings();
  const sel = selectedOrder();
  const match = kitchen.matchTable(selected ?? undefined);
  const slot = kitchen.freeSlot();
  const bake = $<HTMLButtonElement>('#bake');
  bake.disabled = !match || slot < 0;
  bake.textContent = match ? `🔥 Bake for ${match.name}` : '🔥 Bake';
  const guide = $('#guide');
  if (match && slot < 0) guide.textContent = 'The oven is full! Take out a pizza or get a bigger oven.';
  else if (match) guide.textContent = `Perfect ${recipe(match.recipe).name}! Into the oven!`;
  else if (sel) {
    const r = recipe(sel.recipe);
    const icons = r.toppings.map((t) => TOPPINGS.find((x) => x.id === t)!.icon).join(' ');
    const wrong = kitchen.table.some((t) => !r.toppings.includes(t));
    guide.innerHTML = wrong
      ? `Oops, ${esc(sel.name)} doesn't want that! Tap it again to take it off.`
      : `<b>${esc(sel.name)}</b> wants <b>${esc(r.name)}</b>: ${icons}`;
  } else guide.textContent = kitchen.orders.length ? 'All orders are being made. Nice!' : 'Get ready, customers are coming!';
}

$('#toppings').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.top');
  if (!b) return;
  kitchen.toggleTopping(b.dataset.t as Topping);
  sfx.plop();
  const p = $('#table-pizza');
  p.classList.remove('bump');
  void p.offsetWidth;
  p.classList.add('bump');
  renderTable();
});
$('#trash').addEventListener('click', () => {
  kitchen.clearTable();
  renderTable();
});
$('#bake').addEventListener('click', () => {
  if (kitchen.bake(selected ?? undefined)) {
    sfx.oven();
    renderAll();
  }
});

// ---------------------------------------------------------------------------
// Ovens and the road
// ---------------------------------------------------------------------------
function renderOvens() {
  const box = $('#ovens');
  while (box.children.length < kitchen.ovens.length) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'slot';
    b.dataset.i = String(box.children.length);
    b.innerHTML = `<span class="pz"></span><span class="prog"><i></i></span><span class="lbl"></span>`;
    b.dataset.key = '';
    box.append(b);
  }
  kitchen.ovens.forEach((s, i) => {
    const b = box.children[i] as HTMLButtonElement;
    const ready = !!s && kitchen.isReady(s);
    const f = s && !s.burnt ? Math.min(1, s.t / kitchen.bakeTime) : 0;
    const key = !s ? 'empty' : s.burnt ? 'burnt' : `${s.order}${ready ? 'r' : 'b'}`;
    if (b.dataset.key !== key) {
      b.dataset.key = key;
      $('.pz', b).innerHTML = s ? pizzaPicture(recipe(s.recipe).toppings, { bake: ready ? 1 : 0, burnt: s.burnt }) : '';
    }
    const smoking = ready && !kitchen.level.timer && s!.t > kitchen.bakeTime + 4;
    b.className = `slot ${!s ? 'empty' : s.burnt ? 'burnt' : ready ? 'ready' : 'baking'} ${smoking ? 'smoking' : ''}`;
    $<HTMLElement>('.prog i', b).style.width = `${f * 100}%`;
    $('.lbl', b).textContent = !s ? 'Empty' : s.burnt ? 'Burnt!' : ready ? (smoking ? 'Hurry!' : 'Tap me!') : `${Math.ceil(kitchen.bakeTime - s.t)}s`;
  });
}

$('#ovens').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.slot');
  if (!b) return;
  const i = Number(b.dataset.i);
  const events = kitchen.takeOut(i);
  if (kitchen.ovens[i] === null) sfx.plop();
  handle(events);
  renderAll();
});

function renderRoad() {
  const road = $('#road');
  const v = kitchen.vehicle;
  const trip = v.trip;
  let cars = road.querySelectorAll<HTMLElement>('.car');
  while (cars.length < kitchen.drivers.length) {
    const c = document.createElement('span');
    c.className = 'car';
    road.append(c);
    cars = road.querySelectorAll<HTMLElement>('.car');
  }
  kitchen.drivers.forEach((d, i) => {
    const c = cars[i];
    if (c.textContent !== v.icon) c.textContent = v.icon;
    const lane = kitchen.drivers.length > 1 ? (i / (kitchen.drivers.length - 1)) * 60 + 20 : 50;
    c.style.top = `${lane}%`;
    let x = 0;
    let back = false;
    if (d.order !== null) {
      const f = d.t / trip;
      back = f > 0.5;
      x = back ? (1 - f) * 2 : f * 2;
    }
    c.style.left = `calc(32px + ${x} * (100% - 84px))`;
    // Emoji vehicles face left, so flip them on the way out.
    c.style.transform = `translate(-50%, -50%) scaleX(${d.order !== null && !back ? -1 : 1})`;
    c.classList.toggle('parked', d.order === null);
  });
  const boxes = kitchen.orders.filter((o) => o.state === 'box').length;
  $('#road-info').textContent = `${kitchen.drivers.length} × ${v.name}${boxes ? ` · ${boxes} 📦 waiting` : ''}`;
}

// ---------------------------------------------------------------------------
// Upgrades
// ---------------------------------------------------------------------------
function affordable(): boolean {
  if (kitchen.nextCity && kitchen.nextCity.move <= kitchen.save.money) return true;
  if (UPGRADES.some((u) => (kitchen.upgradeCost(u.id) ?? Infinity) <= kitchen.save.money)) return true;
  return RECIPES.some((r) => !kitchen.save.menu.includes(r.id) && kitchen.recipeCost(r) <= kitchen.save.money);
}

/** Takes away the old ovens and cars, before a new kitchen is drawn. */
function clearRoom() {
  $('#ovens').replaceChildren();
  $('#road').querySelectorAll('.car').forEach((c) => c.remove());
}

let questKey = '';
function renderQuest() {
  const q = kitchen.save.quest ?? kitchen.newQuest();
  const key = `${JSON.stringify(q)}${kitchen.rushing}`;
  if (key === questKey) return;
  questKey = key;
  const what =
    q.kind === 'recipe' ? `Sell ${q.need} ${recipe(q.recipe!).name} pizzas` : q.kind === 'deliver' ? `Deliver ${q.need} pizzas` : q.kind === 'happy' ? `Serve ${q.need} people before they get grumpy` : `Serve ${q.need} pizzas`;
  $('#quest').hidden = kitchen.rushing;
  $('#quest').innerHTML = `<span>🎯 ${esc(what)} <b>${q.have}/${q.need}</b></span><span>+${money(q.pay)}</span><i style="width:${(q.have / q.need) * 100}%"></i>`;
}

let upCard: { el: HTMLElement; draw: () => void } | null = null;
function upgradesCard() {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  const close = () => {
    wrap.remove();
    upCard = null;
  };
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  wrap.innerHTML = `<div class="card wide">
    <button class="x" type="button" aria-label="Close">✕</button>
    <h2>Upgrades <span class="cash"></span></h2>
    <div class="list"></div>
    <div class="foot"><button class="ghost sound" type="button"></button><button class="ghost reset" type="button">Start a new pizza shop</button></div>
  </div>`;
  const list = $('.list', wrap);
  let lastKey = '';
  const draw = () => {
    $('.cash', wrap).textContent = money(kitchen.save.money);
    const rows: string[] = [];
    const n = kitchen.nextCity;
    if (n)
      rows.push(`<button type="button" class="item move" data-move="1" ${n.move > kitchen.save.money ? 'disabled' : ''}>
        <span class="icon">${n.icon}</span>
        <span class="text"><b>Open a shop in ${n.name}</b><small>${n.note} You start with an empty kitchen there, but every pizza sells for 4 times as much.</small></span>
        <span class="price">${money(n.move)}</span>
      </button>`);
    for (const u of UPGRADES) {
      const lvl = kitchen.level[u.id];
      const cost = kitchen.upgradeCost(u.id);
      const icon = u.id === 'vehicle' ? VEHICLES[Math.min(lvl + 1, VEHICLES.length - 1)].icon : u.icon;
      rows.push(`<button type="button" class="item" data-u="${u.id}" ${cost === null || cost > kitchen.save.money ? 'disabled' : ''}>
        <span class="icon">${icon}</span>
        <span class="text"><b>${u.name}${u.costs.length > 1 ? ` <em>${lvl}/${u.costs.length}</em>` : ''}</b><small>${cost === null ? 'All done!' : esc(u.next(lvl))}</small></span>
        <span class="price">${cost === null ? '✅' : money(cost)}</span>
      </button>`);
    }
    rows.push(`<h3>New pizzas <small>more toppings, more money</small></h3>`);
    for (const r of RECIPES) {
      if (kitchen.save.menu.includes(r.id)) continue;
      rows.push(`<button type="button" class="item" data-r="${r.id}" ${kitchen.recipeCost(r) > kitchen.save.money ? 'disabled' : ''}>
        <span class="icon">${pizzaPicture(r.toppings)}</span>
        <span class="text"><b>${esc(r.name)}</b><small>Sells for ${money(r.price * kitchen.priceBoost)}</small></span>
        <span class="price">${money(kitchen.recipeCost(r))}</span>
      </button>`);
    }
    if (kitchen.save.menu.length === RECIPES.length) rows.push(`<p class="small">Every pizza is on your menu! 🎉</p>`);
    const html = rows.join('');
    if (html !== lastKey) {
      lastKey = html;
      list.innerHTML = html;
    }
  };
  list.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.item');
    if (!b || b.disabled) return;
    let ok = false;
    if (b.dataset.move) {
      const n = kitchen.nextCity!;
      if (!confirm(`Move to ${n.name}? You leave this kitchen behind and start a bigger business there.`)) return;
      ok = kitchen.moveOn();
      if (ok) {
        selected = null;
        clearRoom();
        close();
        toast(`${n.icon} Welcome to ${n.name}! Shop ${kitchen.save.city + 1} of ${CITIES.length}.`);
      }
    } else if (b.dataset.u) {
      const u = UPGRADES.find((x) => x.id === b.dataset.u)!;
      ok = kitchen.buyUpgrade(u.id);
      if (ok) toast(`${u.icon} ${u.name}!`);
    } else if (b.dataset.r) {
      ok = kitchen.buyRecipe(b.dataset.r);
      if (ok) toast(`🍕 ${recipe(b.dataset.r).name} pizza is on the menu!`);
    }
    if (ok) {
      sfx.buy();
      store(kitchen.save);
      renderAll();
    }
  });
  $('.reset', wrap).addEventListener('click', () => {
    if (!confirm('Start a brand new pizza shop? All your money and upgrades will be gone.')) return;
    Object.assign(kitchen.save, newSave());
    kitchen.ovens = [];
    kitchen.drivers = [];
    kitchen.orders = [];
    kitchen.clearTable();
    kitchen.sync();
    clearRoom();
    store(kitchen.save);
    close();
    renderAll();
  });
  const sound = $('.sound', wrap);
  const drawSound = () => (sound.textContent = isMuted() ? '🔇 Sound is off' : '🔊 Sound is on');
  drawSound();
  sound.addEventListener('click', () => {
    setMuted(!isMuted());
    drawSound();
    drawMute();
  });
  $('.x', wrap).addEventListener('click', close);
  draw();
  document.body.append(wrap);
  upCard = { el: wrap, draw };
}
$('#up-btn').addEventListener('click', upgradesCard);

// ---------------------------------------------------------------------------
// Events from the kitchen
// ---------------------------------------------------------------------------
function handle(events: Event[]) {
  for (const ev of events) {
    if (ev.k === 'paid') {
      sfx.cash();
      const t = document.querySelector(`.ticket[data-id="${ev.order.id}"]`) ?? $('#money');
      popAt(t, `+${money(ev.coins)}${ev.tip ? ' 😋' : ''}`, 'coin');
      if (ev.order.delivery) popAt($('#road .end'), '😋');
    } else if (ev.k === 'quest') {
      sfx.buy();
      toast(`🎯 Goal reached! +${money(ev.pay)}`);
    } else if (ev.k === 'left') {
      sfx.sad();
      toast(`😢 ${ev.order.name} got tired of waiting and left.`);
    } else if (ev.k === 'burnt') {
      sfx.burnt();
      toast('🔥 A pizza burned! Make it again.');
    } else if (ev.k === 'ready') {
      sfx.ding();
    } else if (ev.k === 'new') {
      if (ev.order.critic) toast('⭐ A food critic is here! They pay 5 times as much, so be quick!');
      if (kitchen.orders.length === 1 || ev.order.critic) sfx.beep();
    }
  }
}

function renderAll() {
  $('#money').textContent = money(kitchen.save.money);
  $('#shop-size').textContent = `${kitchen.shopName}, ${kitchen.city.name} · ${kitchen.save.served.toLocaleString('en-US')} pizzas served`;
  ($('#up-btn .dot') as HTMLElement).hidden = !affordable();
  if ($('#town').textContent !== kitchen.city.icon) $('#town').textContent = kitchen.city.icon;
  renderQuest();
  renderOrders();
  renderTable();
  renderOvens();
  renderRoad();
  renderRush();
  upCard?.draw();
}

// ---------------------------------------------------------------------------
// Pizza Rush: 2 minutes, customers come twice as fast. Most pizzas served wins.
// ---------------------------------------------------------------------------
function renderRush() {
  const bar = $('#rush-bar');
  const btn = $<HTMLButtonElement>('#rush-btn');
  btn.hidden = !!guestLink;
  if (!kitchen.rushing) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const s = Math.ceil(kitchen.rushLeft);
  bar.innerHTML = `⏱️ PIZZA RUSH <b>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b> · 🍕 ${kitchen.rushServed} served`;
  bar.classList.toggle('hurry', s <= 10);
}

let rushTicks = -1;
function startRush(seconds = RUSH_SECONDS) {
  kitchen.startRush(seconds);
  rushTicks = Math.ceil(seconds);
  gameStarted();
  toast('⏱️ PIZZA RUSH! Serve as many pizzas as you can!');
  sfx.beep(true);
  document.querySelector('.modal.results')?.remove();
  renderAll();
}

$('#rush-btn').addEventListener('click', () => {
  if (guestLink) return;
  if (kitchen.rushing) {
    toast('A rush is already going!');
    return;
  }
  if (room) {
    startRush();
    for (const { link } of hostLinks.values()) link.send({ t: 'rush', seconds: RUSH_SECONDS } satisfies ToGuest);
    return;
  }
  const card = modal(`<h2>⏱️ Pizza Rush</h2>
    <p>For 2 minutes, customers come twice as fast. Serve as many pizzas as you can!</p>
    ${kitchen.save.bestRush ? `<p>Your best: <b>${kitchen.save.bestRush}</b> pizzas</p>` : ''}
    <button class="primary go" type="button">Go!</button>
    <p class="small">Playing with friends? Everyone in the room races together.</p>`);
  $('.go', card).addEventListener('click', () => {
    card.remove();
    startRush();
  });
});

function rushEnded() {
  const mine = kitchen.rushServed;
  const best = kitchen.save.bestRush;
  if (mine > best) kitchen.save.bestRush = mine;
  store(kitchen.save);
  sfx.beep(true);
  if (room) {
    // Give everyone's last count a moment to arrive, then share the results.
    setTimeout(() => {
      const results = hostBoard().sort((a, b) => b.rush - a.rush);
      for (const { link } of hostLinks.values()) link.send({ t: 'rushEnd', results } satisfies ToGuest);
      showResults(results);
    }, 1500);
  } else if (guestLink) {
    sendMe();
    guestWait = setTimeout(() => showResults([myScore()]), 6000);
  } else {
    showResults(null, best);
  }
}
let guestWait: ReturnType<typeof setTimeout> | undefined;

function showResults(results: Score[] | null, oldBest = 0) {
  clearTimeout(guestWait);
  document.querySelector('.modal.results')?.remove();
  const mine = kitchen.rushServed;
  let body: string;
  if (!results) {
    gameFinished(undefined, mine);
    body = `<p class="big">🍕 ${mine}</p><p>pizzas served!</p>${mine > oldBest && oldBest > 0 ? '<p><b>🎉 New best!</b></p>' : oldBest ? `<p class="small">Your best: ${oldBest}</p>` : ''}`;
  } else {
    const top = results[0]?.rush ?? 0;
    const winners = results.filter((r) => r.rush === top);
    const iWon = winners.some((w) => w.id === myId);
    gameFinished(results.length < 2 ? undefined : iWon ? (winners.length > 1 ? 'draw' : 'win') : 'loss', mine);
    const medals = ['🥇', '🥈', '🥉'];
    body = `<p class="big">${iWon ? '🏆' : '🍕'}</p><p><b>${winners.map((w) => esc(w.name)).join(' & ')}</b> ${winners.length > 1 ? 'win' : 'wins'}!</p>
      <ol class="results-list">${results
        .map((r, i) => `<li class="${r.id === myId ? 'me' : ''}"><span>${medals[i] ?? i + 1}</span><span class="who">${esc(r.name)}</span><span>🍕 ${r.rush}</span></li>`)
        .join('')}</ol>`;
  }
  const card = modal(`<h2>Rush over!</h2>${body}<button class="primary ok" type="button">Keep cooking</button>`, 'results');
  $('.ok', card).addEventListener('click', () => card.remove());
}

function modal(inner: string, cls = ''): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = `modal ${cls}`;
  wrap.innerHTML = `<div class="card"><button class="x" type="button" aria-label="Close">✕</button>${inner}</div>`;
  $('.x', wrap).addEventListener('click', () => wrap.remove());
  wrap.addEventListener('click', (e) => e.target === wrap && wrap.remove());
  document.body.append(wrap);
  return wrap;
}

// ---------------------------------------------------------------------------
// Shop name
// ---------------------------------------------------------------------------
function renameCard() {
  const card = modal(`<h2>Name your pizza shop</h2>
    <form class="rename"><input maxlength="20" autocomplete="off" aria-label="Shop name" /><button type="submit">Save</button></form>`);
  const input = $<HTMLInputElement>('input', card);
  input.value = myName;
  $('form', card).addEventListener('submit', (e) => {
    e.preventDefault();
    setName(input.value);
    sendMe();
    card.remove();
  });
  input.focus();
}
$('#shop-name').addEventListener('click', renameCard);

// ---------------------------------------------------------------------------
// Friends: one device hosts a room, up to 7 more join with its code. Everyone runs
// their own shop; the host shares a scoreboard and starts Pizza Rushes for everyone.
// ---------------------------------------------------------------------------
const MAX_PLAYERS = 8;

interface Score {
  id: string;
  name: string;
  earned: number;
  rush: number;
}
type ToHost = { t: 'me'; name: string; earned: number; rush: number };
type ToGuest =
  | { t: 'board'; you: string; code: string; players: Score[]; rushLeft: number }
  | { t: 'rush'; seconds: number }
  | { t: 'rushEnd'; results: Score[] }
  | { t: 'full' }
  | { t: 'bye' };

let room: Room | null = null;
let hostLinks = new Map<string, { link: Link; score: Score; named: boolean }>();
let guestLink: Link | null = null;
let roomCode = '';
let myId = 'host';
let board: Score[] = [];

const myScore = (): Score => ({ id: myId, name: myName, earned: kitchen.save.earned, rush: kitchen.rushServed });
const hostBoard = (): Score[] => [myScore(), ...[...hostLinks.values()].map((p) => p.score)];

async function hostRoom() {
  if (room || guestLink) return;
  room = await openRoom();
  roomCode = room.code;
  let next = 2;
  room.onLink((link) => {
    if (hostLinks.size + 1 >= MAX_PLAYERS) {
      link.send({ t: 'full' } satisfies ToGuest);
      setTimeout(() => link.close(), 500);
      return;
    }
    const id = `p${next++}`;
    const entry = { link, score: { id, name: 'Friend', earned: 0, rush: 0 }, named: false };
    hostLinks.set(id, entry);
    link.onMessage((raw) => {
      const m = raw as ToHost;
      if (m?.t !== 'me') return;
      entry.score = { id, name: String(m.name).slice(0, 20), earned: Number(m.earned) || 0, rush: Number(m.rush) || 0 };
      if (!entry.named) {
        entry.named = true;
        toast(`👋 ${entry.score.name} joined!`);
        sendBoard();
      }
    });
    link.onClose(() => {
      if (!hostLinks.delete(id)) return;
      toast(`${entry.score.name} left.`);
      sendBoard();
    });
    sendBoard();
  });
  sendBoard();
}

function sendBoard() {
  if (!room) return;
  board = hostBoard();
  for (const [id, { link }] of hostLinks)
    link.send({ t: 'board', you: id, code: roomCode, players: board, rushLeft: kitchen.rushLeft } satisfies ToGuest);
  renderBoard();
}

async function joinGame(code: string) {
  leaveRoom(false);
  const link = await joinRoom(code);
  guestLink = link;
  roomCode = code;
  link.onMessage((raw) => {
    const m = raw as ToGuest;
    if (m.t === 'board') {
      myId = m.you;
      board = m.players;
      // Joined in the middle of a rush: jump in.
      if (m.rushLeft > 3 && !kitchen.rushing && rushTicks < 0) startRush(m.rushLeft);
      renderBoard();
    } else if (m.t === 'rush') {
      startRush(m.seconds);
    } else if (m.t === 'rushEnd') {
      showResults(m.results);
    } else if (m.t === 'full') {
      toast(`That game already has ${MAX_PLAYERS} players.`);
      leaveRoom(false);
    } else if (m.t === 'bye') {
      link.close();
    }
  });
  link.onClose(() => {
    if (guestLink !== link) return;
    guestLink = null;
    toast("Your friends' game ended. Your shop is still here!");
    leaveRoom(false);
  });
  sendMe();
  renderAll();
}

function sendMe() {
  guestLink?.send({ t: 'me', name: myName, earned: kitchen.save.earned, rush: kitchen.rushServed } satisfies ToHost);
}

function leaveRoom(say = true) {
  for (const { link } of hostLinks.values()) {
    link.send({ t: 'bye' } satisfies ToGuest);
    link.close();
  }
  hostLinks = new Map();
  room?.close();
  room = null;
  const g = guestLink;
  guestLink = null;
  g?.close();
  roomCode = '';
  myId = 'host';
  board = [];
  renderBoard();
  renderRush();
  if (say) toast("You left. You're cooking solo now.");
}

addEventListener('pagehide', () => {
  for (const { link } of hostLinks.values()) link.send({ t: 'bye' } satisfies ToGuest);
});

const inRoom = () => !!room || !!guestLink;

function renderBoard() {
  const el = $('#board');
  $('#friend-count').textContent = inRoom() ? String(Math.max(1, board.length)) : '';
  if (!inRoom()) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const rushing = kitchen.rushing;
  const rows = board
    .map((s) => (s.id === myId ? myScore() : s))
    .sort((a, b) => (rushing ? b.rush - a.rush : b.earned - a.earned));
  const medals = ['🥇', '🥈', '🥉'];
  el.innerHTML = `<div class="room">Room <b>${esc(roomCode)}</b> · ${rows.length}/${MAX_PLAYERS}${rushing ? ' · rush scores' : ' · money earned'}</div><ol>${rows
    .map(
      (s, i) =>
        `<li class="${s.id === myId ? 'me' : ''}"><span class="rank">${medals[i] ?? i + 1}</span><span class="who">${esc(s.name)}${s.id === myId ? ' (you)' : ''}</span><span class="score">${rushing ? `🍕 ${s.rush}` : money(s.earned)}</span></li>`,
    )
    .join('')}</ol>`;
}

const joinUrl = (code: string) => `${location.origin}${location.pathname}?join=${code}`;

function friendsCard() {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  const draw = () => {
    if (inRoom()) {
      wrap.innerHTML = `<div class="card">
        <button class="x" type="button" aria-label="Close">✕</button>
        <h2>Playing with friends</h2>
        <p>Friends open <b>${esc(location.host)}</b> on their own phone or computer, tap <b>Join a friend</b>, and type:</p>
        <p class="bigcode">${esc(roomCode)}</p>
        <button class="secondary share" type="button">Share link</button>
        ${room ? `<button class="primary rush" type="button">⏱️ Start a Pizza Rush for everyone</button>` : `<p class="small">The host can start a Pizza Rush for everyone.</p>`}
        <p class="small">Up to ${MAX_PLAYERS} pizza shops. Everyone runs their own shop; the scoreboard shows who has earned the most.</p>
        <button class="ghost leave" type="button">Leave and play solo</button>
      </div>`;
      $('.share', wrap).addEventListener('click', async () => {
        const url = joinUrl(roomCode);
        try {
          if (navigator.share) await navigator.share({ title: 'Pizza Rush', text: `Make pizzas with me! Code ${roomCode}`, url });
          else {
            await navigator.clipboard.writeText(url);
            toast('Link copied!');
          }
        } catch {
          // share sheet closed
        }
      });
      wrap.querySelector('.rush')?.addEventListener('click', () => {
        close();
        $('#rush-btn').click();
      });
      $('.leave', wrap).addEventListener('click', () => {
        leaveRoom();
        close();
      });
    } else {
      wrap.innerHTML = `<div class="card">
        <button class="x" type="button" aria-label="Close">✕</button>
        <h2>Play with friends</h2>
        <p>Up to ${MAX_PLAYERS} players, each on their own device. Race in a Pizza Rush!</p>
        <button class="primary host" type="button">Make a room</button>
        <form class="join"><input maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Room code" /><button type="submit">Join</button></form>
        <p class="err" hidden></p>
      </div>`;
      const err = $('.err', wrap);
      const fail = (e: unknown) => {
        err.hidden = false;
        err.textContent = `${(e as Error).message || 'Could not connect'}. Check the internet and try again.`;
      };
      $('.host', wrap).addEventListener('click', async (e) => {
        (e.currentTarget as HTMLButtonElement).disabled = true;
        (e.currentTarget as HTMLButtonElement).textContent = 'Making a room…';
        try {
          await hostRoom();
          draw();
        } catch (x) {
          fail(x);
        }
      });
      wireJoinForm($('form', wrap), fail, draw);
    }
    $('.x', wrap).addEventListener('click', close);
  };
  draw();
  document.body.append(wrap);
}

function wireJoinForm(form: HTMLFormElement, fail: (e: unknown) => void, done: () => void) {
  const input = $<HTMLInputElement>('input', form);
  const btn = $<HTMLButtonElement>('button', form);
  input.addEventListener('input', () => (input.value = cleanCode(input.value)));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = cleanCode(input.value);
    if (code.length !== 4) return;
    btn.disabled = true;
    btn.textContent = '…';
    try {
      await joinGame(code);
      done();
    } catch (x) {
      fail(x);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Join';
    }
  });
}

$('.friends-btn').addEventListener('click', friendsCard);

// ---------------------------------------------------------------------------
// Title screen
// ---------------------------------------------------------------------------
const title = document.createElement('div');
title.id = 'title';
title.className = 'title';
title.innerHTML = `
  <div class="logo">${pizzaPicture(['sauce', 'cheese', 'pepperoni', 'mushroom', 'pepper'])}<span class="scoot">🛵</span></div>
  <h1>Pizza<br/>Rush</h1>
  <p class="tag">Make pizzas, bake them, deliver them. Get a bigger oven and a fleet of scooters!</p>
  <label class="name">Name your pizza shop <input maxlength="20" autocomplete="off" /></label>
  <button class="primary solo" type="button">🍕 Play</button>
  <button class="secondary withfriends" type="button">👥 Play with friends</button>
  <form class="join"><input maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Friend's room code" /><button type="submit">Join a friend</button></form>
  <p class="err" hidden></p>`;
document.body.append(title);
const nameInput = $<HTMLInputElement>('.name input', title);
nameInput.value = myName;
const titleErr = $('.err', title);

let started = false;
function startGame() {
  unlockAudio();
  setName(nameInput.value);
  title.hidden = true;
  if (started) return;
  started = true;
  gameStarted();
  if (!kitchen.save.served) toast('👆 Tap the toppings a customer wants, then bake!');
}

$('.solo', title).addEventListener('click', startGame);
$('.withfriends', title).addEventListener('click', async (e) => {
  const b = e.currentTarget as HTMLButtonElement;
  b.disabled = true;
  b.textContent = 'Making a room…';
  try {
    startGame();
    await hostRoom();
    friendsCard();
  } catch (x) {
    title.hidden = false;
    titleErr.hidden = false;
    titleErr.textContent = `${(x as Error).message || 'Could not make a room'}. Check the internet and try again.`;
  } finally {
    b.disabled = false;
    b.textContent = '👥 Play with friends';
  }
});
const titleJoin = $<HTMLFormElement>('form', title);
titleJoin.addEventListener('submit', () => setName(nameInput.value), { capture: true });
wireJoinForm(
  titleJoin,
  (x) => {
    titleErr.hidden = false;
    titleErr.textContent = `${(x as Error).message || 'Could not join'}. Check the code and try again.`;
  },
  () => {
    startGame();
    history.replaceState(null, '', location.pathname + location.search.replace(/([?&])join=[^&]*&?/, '$1').replace(/[?&]$/, ''));
  },
);
const linkCode = cleanCode(new URLSearchParams(location.search).get('join') ?? '');
if (linkCode.length === 4) $<HTMLInputElement>('input', titleJoin).value = linkCode;

// Sound on/off, in the bottom corner.
const mute = document.createElement('button');
mute.type = 'button';
mute.className = 'mute';
const drawMute = () => (mute.textContent = isMuted() ? '🔇' : '🔊');
drawMute();
mute.addEventListener('click', () => {
  setMuted(!isMuted());
  drawMute();
});
title.append(mute);

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
setName(myName);
renderAll();
let last = performance.now();
let lastUi = 0;
let lastNet = 0;
function tick(dt: number) {
  const was = kitchen.rushing;
  handle(kitchen.step(dt));
  if (kitchen.rushing) {
    const s = Math.ceil(kitchen.rushLeft);
    if (s !== rushTicks) {
      rushTicks = s;
      if (s <= 5) sfx.beep();
    }
  }
  if (was && !kitchen.rushing) {
    rushTicks = -1;
    rushEnded();
  }
}
function frame(now: number) {
  const dt = Math.min(0.5, (now - last) / 1000);
  last = now;
  if (started) tick(dt);
  if (now - lastUi > 100) {
    lastUi = now;
    renderAll();
    if (inRoom()) renderBoard();
  }
  if (now - lastNet > 1000) {
    lastNet = now;
    if (room) sendBoard();
    sendMe();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Keep the kitchen going in a background tab (requestAnimationFrame stops there), so a rush
// still ends on time and friends still see your score.
setInterval(() => {
  if (document.hidden && started) {
    tick(1);
    last = performance.now();
    if (room) sendBoard();
    sendMe();
  }
}, 1000);

const persist = () => store(kitchen.save);
setInterval(persist, 2000);
addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', persist);

// For checking the game from a script.
(window as unknown as { __kitchen: Kitchen }).__kitchen = kitchen;

// every emoji on the page becomes a painting
realize();

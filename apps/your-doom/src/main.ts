import './style.css';
import { Game, type UpgradeId } from './game';
import { LANDS, landAt } from './lands';
import { MODES, type Mode, type OutfitId } from './modes';
import { Input } from './input';
import { gameStarted } from './lab';
import { realize, surfaces } from './icons';
import { isValidCode, normalizeCode } from './net/codes';
import type { Guest, OnlineHost } from './net/online';
import type { InviteCard } from './ui/invite';

// Opened from a friend's QR code (or the join form): this device joins their game instead.
const joinCode = normalizeCode(new URLSearchParams(location.search).get('join') ?? '');
const joining = isValidCode(joinCode);

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const hint = document.querySelector<HTMLDivElement>('#hint')!;
const moneyEl = document.querySelector<HTMLDivElement>('#money')!;
const moneyNum = document.querySelector<HTMLSpanElement>('#moneyNum')!;

const goalEl = document.querySelector<HTMLDivElement>('#goal')!;
const goalLabel = document.querySelector<HTMLSpanElement>('#goalLabel')!;
const goalReward = document.querySelector<HTMLSpanElement>('#goalReward')!;
const goalBar = document.querySelector<HTMLElement>('#goalBar')!;
const toast = document.querySelector<HTMLDivElement>('#toast')!;
let toastTimer = 0;
function showToast(text: string) {
  toast.textContent = text;
  toast.classList.remove('show');
  void toast.offsetWidth;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
}

const touchFirst = matchMedia('(pointer: coarse)').matches;
hint.textContent = touchFirst ? 'Drag anywhere to walk' : 'WASD or arrow keys to walk';

/** The land is on the chip next to the mode once the page is set up. */
let landReady = false;

const input = new Input(canvas);
const game = new Game(canvas, input, {
  moneyTarget: () => {
    const r = moneyEl.querySelector('.coin')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  },
  onMoney: (value, bump) => {
    moneyNum.textContent = value.toLocaleString();
    if (bump) {
      moneyEl.classList.remove('bump');
      void moneyEl.offsetWidth;
      moneyEl.classList.add('bump');
      setTimeout(() => moneyEl.classList.remove('bump'), 120);
    }
  },
  onFirstMove: () => hint.classList.add('hide'),
  onGoal: (text, cur, target, reward) => {
    goalLabel.textContent = target > 1 ? `${text}  ${cur.toLocaleString()}/${target.toLocaleString()}` : text;
    goalReward.textContent = reward ? `+${reward.toLocaleString()}` : 'GO!';
    goalEl.classList.toggle('ready', !reward);
    goalBar.style.width = `${(cur / target) * 100}%`;
  },
  onToast: (text) => showToast(text),
  onLand: () => {
    if (landReady && game.mode) showMode(game.mode);
  },
}, { guest: joining });

// Upgrades menu.
const menu = document.querySelector<HTMLDivElement>('#menu')!;
const upList = document.querySelector<HTMLUListElement>('#upList')!;
const resetBtn = document.querySelector<HTMLButtonElement>('#resetBtn')!;
const icons: Partial<Record<UpgradeId, string>> = {
  belt: '⚙️',
  bag: '🎒',
  axe: '🪓',
  worker: '🧑‍🌾',
  boots: '🥾',
  price: '✨',
  crowd: '🪧',
  grow: '🌱',
  bigtree: '🌲',
  beltspeed: '⚡',
  sled: '🛷',
  chainsaw: '🪚',
  crew: '💪',
  skates: '⛸️',
  royal: '👑',
  market: '🏪',
  seeds: '🪄',
  megatree: '🌳',
  cart: '🛒',
  laser: '⚡',
  robots: '🤖',
  rocketboots: '🚀',
  diamond: '💎',
  lantern: '🏮',
  firebox: '📦',
  lake: '🎣',
  rod: '🪝',
  fisher: '🐟',
  wall: '🛡️',
  guard: '💂',
  dog: '🐶',
  reindeer: '🦌',
};
const extra = document.querySelector<HTMLDivElement>('#extra')!;

/** Mode-specific sections at the top of the menu: outfits and rebirth. */
function renderExtra() {
  extra.innerHTML = '';
  if (game.role === 'guest') return; // travel, outfits and rebirth belong to the host's save
  const here = landAt(game.land);
  const next = landAt(game.land + 1);
  const trip = document.createElement('div');
  trip.className = 'rebirth travel';
  trip.innerHTML = `
    <div class="rtitle">${here.emoji} ${here.name} <small>land ${(game.land % LANDS.length) + 1} of ${LANDS.length}</small></div>
    <div class="desc">${
      game.canTravel
        ? `All goals done! Move your camp to ${next.emoji} ${next.name}. You keep everything you bought, and wood sells for more there.`
        : `Finish the goals and beat the ${here.guardian.name} to move on to ${next.emoji} ${next.name}.`
    }</div>`;
  if (game.canTravel) {
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'buy';
    go.textContent = `Travel to ${next.name}`;
    go.addEventListener('click', () => {
      if (game.travel()) menu.hidden = true;
    });
    trip.appendChild(go);
  }
  extra.appendChild(trip);
  if (game.mode === 'outfits') {
    const money = game.eeeddd;
    const h = document.createElement('h3');
    h.textContent = 'Outfits';
    extra.appendChild(h);
    const grid = document.createElement('div');
    grid.className = 'outfits';
    for (const o of game.outfitList()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'outfit' + (o.worn ? ' worn' : '');
      b.innerHTML = `<span class="swatch" style="background:${o.color}">${o.icon}</span><span class="oname">${o.name}</span><span class="oprice">${o.worn ? 'Wearing' : o.owned ? 'Wear' : `${o.price} eeeddd`}</span>`;
      b.disabled = !o.owned && money < o.price;
      b.addEventListener('click', () => {
        if (game.useOutfit(o.id as OutfitId)) renderMenu();
      });
      grid.appendChild(b);
    }
    extra.appendChild(grid);
    const h2 = document.createElement('h3');
    h2.textContent = 'Upgrades';
    extra.appendChild(h2);
  }
  if (game.mode === 'rebirth') {
    const r = game.rebirthInfo();
    const card = document.createElement('div');
    card.className = 'rebirth';
    card.innerHTML = `
      <div class="rtitle">🌟 Rebirth</div>
      <div class="desc">Start over and keep your stars. Each ★ gives +25% eeeddd and makes you a bit faster. You have ★${r.stars}.</div>
      <button class="buy" type="button">${r.gain > 0 ? `Rebirth for ★${r.gain}` : `Earn ${r.step} first (${Math.min(r.earned, r.step)}/${r.step})`}</button>`;
    const btn = card.querySelector<HTMLButtonElement>('.buy')!;
    btn.disabled = r.gain < 1;
    btn.addEventListener('click', () => {
      if (game.rebirth()) location.reload();
    });
    extra.appendChild(card);
  }
}

function renderMenu() {
  renderExtra();
  const money = game.eeeddd;
  upList.innerHTML = '';
  for (const u of game.upgradeList()) {
    const li = document.createElement('li');
    const maxed = u.cost === null;
    const lvl = u.maxLevel === 0 ? `Lv ${u.level + 1}` : u.maxLevel > 1 ? `${u.level}/${u.maxLevel}` : maxed ? 'built' : '';
    const base = u.id.replace('gold-', '') as UpgradeId;
    li.innerHTML = `
      <div class="icon">${icons[u.id] ?? `<span class="goldicon">${icons[base] ?? '✨'}</span>`}</div>
      <div class="info">
        <div class="name">${u.name}<span class="lvl">${lvl}</span>${u.isNew && !maxed ? '<span class="new">NEW</span>' : ''}</div>
        <div class="desc">${maxed ? 'All done!' : u.text}</div>
      </div>
      <button class="buy" type="button">${maxed ? 'Max' : `${u.cost} eeeddd`}</button>`;
    const btn = li.querySelector<HTMLButtonElement>('.buy')!;
    btn.disabled = maxed || money < (u.cost ?? Infinity);
    btn.addEventListener('click', () => {
      if (game.buy(u.id)) renderMenu();
    });
    upList.appendChild(li);
  }
}

function openMenu() {
  resetBtn.hidden = game.role === 'guest';
  resetBtn.classList.remove('confirm');
  resetBtn.textContent = 'Start over';
  renderMenu();
  menu.hidden = false;
}

// Keep buy buttons in step with eeeddd earned while the menu is open.
setInterval(() => {
  if (!menu.hidden) renderMenu();
}, 600);

document.querySelector('#menuBtn')!.addEventListener('click', openMenu);
goalEl.addEventListener('click', () => {
  if (game.canTravel) openMenu();
});
document.querySelector('#menuClose')!.addEventListener('click', () => (menu.hidden = true));
menu.addEventListener('click', (e) => {
  if (e.target === menu) menu.hidden = true;
});
resetBtn.addEventListener('click', () => {
  if (!resetBtn.classList.contains('confirm')) {
    resetBtn.classList.add('confirm');
    resetBtn.textContent = 'Tap again to lose everything';
    return;
  }
  game.resetSave();
  location.reload();
});

// Restart button with a confirm dialog.
const confirmEl = document.querySelector<HTMLDivElement>('#confirm')!;
const restartBtn = document.querySelector<HTMLButtonElement>('#restartBtn')!;
restartBtn.addEventListener('click', () => {
  if (game.role === 'guest') leaveGame();
  else confirmEl.hidden = false;
});
document.querySelector('#confirmNo')!.addEventListener('click', () => (confirmEl.hidden = true));
confirmEl.addEventListener('click', (e) => {
  if (e.target === confirmEl) confirmEl.hidden = true;
});
document.querySelector('#confirmYes')!.addEventListener('click', () => {
  game.resetSave();
  location.reload();
});

// Start screen: pick one of eight ways to play.
const start = document.querySelector<HTMLDivElement>('#start')!;
const modeGrid = document.querySelector<HTMLDivElement>('#modeGrid')!;
const modeChip = document.querySelector<HTMLDivElement>('#modeChip')!;
const starsEl = document.querySelector<HTMLDivElement>('#stars')!;
const menuBtn = document.querySelector<HTMLButtonElement>('#menuBtn')!;

function showMode(m: Mode) {
  const info = MODES.find((x) => x.id === m)!;
  landReady = true;
  modeChip.textContent = `${landAt(game.land).emoji} ${landAt(game.land).name} · ${info.name}`;
  modeChip.hidden = false;
  menuBtn.textContent = m === 'outfits' ? '🎩 Shop' : '⬆ Upgrades';
  starsEl.hidden = m !== 'rebirth';
  starsEl.textContent = `★ ${game.stars}`;
}

MODES.forEach((m, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'mode';
  b.innerHTML = `<span class="num">${i + 1}</span><span class="memoji">${m.emoji}</span><span class="mname">${m.name}</span><span class="mtext">${m.text}</span>`;
  b.addEventListener('click', () => {
    start.hidden = true;
    game.paused = false;
    game.setMode(m.id);
    showMode(m.id);
    gameStarted();
  });
  modeGrid.appendChild(b);
});

// Joining a friend by code from the start screen: reopen the page as a joining device.
const joinForm = document.querySelector<HTMLFormElement>('#joinForm')!;
const joinInput = document.querySelector<HTMLInputElement>('#joinCode')!;
joinInput.addEventListener('input', () => (joinInput.value = normalizeCode(joinInput.value)));
joinForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const code = normalizeCode(joinInput.value);
  if (isValidCode(code)) location.assign(`${location.pathname}?join=${code}`);
});

// --- Playing together -----------------------------------------------------------

const friendsBtn = document.querySelector<HTMLButtonElement>('#friendsBtn')!;
let online: OnlineHost | null = null;
let invite: InviteCard | null = null;
let guest: Guest | null = null;

/** A message card with an optional button, used while joining and when the link drops. */
function notice(title: string, body: string, button?: { label: string; onClick: () => void }) {
  const el = document.createElement('div');
  el.className = 'notice';
  el.innerHTML = `<div class="card"><h2></h2><p></p></div>`;
  el.querySelector('h2')!.textContent = title;
  el.querySelector('p')!.textContent = body;
  if (button) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = button.label;
    b.addEventListener('click', () => {
      el.remove();
      button.onClick();
    });
    el.querySelector('.card')!.appendChild(b);
  }
  document.body.appendChild(el);
  return el;
}

/** Back to this device's own game. */
function leaveGame() {
  guest?.close();
  location.replace(location.pathname);
}

friendsBtn.addEventListener('click', async () => {
  if (!invite) {
    // The online code (Firebase, QR codes) only loads once someone wants to play together.
    const [{ OnlineHost }, { InviteCard }] = await Promise.all([import('./net/online'), import('./ui/invite')]);
    online = new OnlineHost(game, {
      onJoined: (n) => {
        showToast(`👋 Player ${n} joined!`);
        invite?.refresh();
      },
      onLeft: (n) => {
        showToast(`Player ${n} left`);
        invite?.refresh();
      },
    });
    invite = new InviteCard(online);
    addEventListener('pagehide', () => online?.close());
  }
  await invite.show();
});

function joinGame(code: string) {
  game.meId = ''; // known once connected
  start.hidden = true;
  friendsBtn.hidden = true;
  restartBtn.textContent = '✕ Leave';
  hint.classList.add('hide');
  const wait = notice(`Joining ${code}…`, 'Connecting to your friend\'s game.');
  let begun = false;
  const fail = (title: string, body: string) => {
    wait.remove();
    guest?.close();
    notice(title, body, { label: 'OK', onClick: () => location.replace(location.pathname) });
  };
  import('./net/online')
    .then(({ joinOnline }) =>
      joinOnline(
        code,
        (s) => {
          game.applySnapshot(s);
          if (!begun && game.mode) {
            begun = true;
            wait.remove();
            showMode(game.mode);
            showToast(`You're player ${game.myNumber}! 🪓`);
            gameStarted();
          }
        },
        (reason) =>
          reason === 'full'
            ? fail('Camp is full', 'That game already has 8 players. Ask someone to leave, then try again.')
            : fail('Disconnected', 'Your friend closed the game or lost the connection.'),
      ),
    )
    .then((g) => {
      guest = g;
      game.meId = g.id;
      game.onBuy = (id) => g.buy(id);
    })
    .catch((err) => {
      console.error(err);
      fail("Couldn't join", `Make sure your friend has the 👥 Play with friends card open with the code ${code}, and you're both online (ideally on the same Wi-Fi).`);
    });
}

if (joining) {
  joinGame(joinCode);
} else if (game.mode) {
  start.hidden = true;
  showMode(game.mode);
  gameStarted(); // back to a saved game
} else {
  start.hidden = false;
  game.paused = true;
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.paused) game.update(dt);
  online?.update(now);
  const pose = guest && game.pose();
  if (pose) guest!.sendPose(pose);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV || new URLSearchParams(location.search).has("debug")) (window as unknown as { game: Game }).game = game;

surfaces({ wood: ['wood', '#7d5534'], plank: ['wood', '#b98d5c'], paper: ['snow', '#e9dfca'], snow: ['snow', '#eef4fa'] });
realize();
